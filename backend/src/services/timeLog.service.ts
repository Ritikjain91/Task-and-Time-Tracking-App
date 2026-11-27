import { query, withTransaction } from '../db/pool';
import { AppError } from '../utils/AppError';
import { assertTaskOwnership } from './task.service';
import { TaskStatus } from '../validators/task.schemas';

export interface TimeLogDTO {
  id: string;
  userId: string;
  taskId: string;
  taskTitle: string;
  taskStatus: TaskStatus;
  startTime: string;
  endTime: string | null;
  durationSeconds: number | null;
  notes: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

interface TimeLogRow {
  id: string;
  user_id: string;
  task_id: string;
  task_title: string;
  task_status: TaskStatus;
  start_time: Date;
  end_time: Date | null;
  duration_seconds: number | null;
  notes: string;
  created_at: Date;
  updated_at: Date;
}

function mapTimeLogRow(row: TimeLogRow): TimeLogDTO {
  return {
    id: row.id,
    userId: row.user_id,
    taskId: row.task_id,
    taskTitle: row.task_title,
    taskStatus: row.task_status,
    startTime: row.start_time.toISOString(),
    endTime: row.end_time ? row.end_time.toISOString() : null,
    durationSeconds: row.duration_seconds !== null ? Number(row.duration_seconds) : null,
    notes: row.notes,
    isActive: row.end_time === null,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString()
  };
}

async function assertTimeLogOwnership(timeLogId: string, userId: string): Promise<TimeLogRow> {
  const result = await query<TimeLogRow>(
    `SELECT tl.*, t.title AS task_title, t.status AS task_status
     FROM time_logs tl
     JOIN tasks t ON t.id = tl.task_id
     WHERE tl.id = $1`,
    [timeLogId]
  );

  if (!result.rowCount || result.rowCount === 0) {
    throw new AppError(404, 'Time log entry not found', 'TIME_LOG_NOT_FOUND');
  }

  const row = result.rows[0];
  if (row.user_id !== userId) {
    throw new AppError(403, 'You do not have permission to access this time log', 'FORBIDDEN');
  }
  return row;
}

async function fetchTimeLogById(timeLogId: string): Promise<TimeLogDTO> {
  const result = await query<TimeLogRow>(
    `SELECT tl.*, t.title AS task_title, t.status AS task_status
     FROM time_logs tl
     JOIN tasks t ON t.id = tl.task_id
     WHERE tl.id = $1`,
    [timeLogId]
  );
  return mapTimeLogRow(result.rows[0]);
}

export async function getActiveTimer(userId: string): Promise<TimeLogDTO | null> {
  const result = await query<TimeLogRow>(
    `SELECT tl.*, t.title AS task_title, t.status AS task_status
     FROM time_logs tl
     JOIN tasks t ON t.id = tl.task_id
     WHERE tl.user_id = $1 AND tl.end_time IS NULL
     LIMIT 1`,
    [userId]
  );
  if (!result.rowCount || result.rowCount === 0) {
    return null;
  }
  return mapTimeLogRow(result.rows[0]);
}

export async function startTimer(
  userId: string,
  input: { taskId: string; notes?: string }
): Promise<{ timeLog: TimeLogDTO; stoppedTimeLog: TimeLogDTO | null }> {
  const createdIds = await withTransaction(async (client) => {
    const task = await assertTaskOwnership(input.taskId, userId, client);

    const activeResult = await client.query<{ id: string; task_id: string }>(
      'SELECT id, task_id FROM time_logs WHERE user_id = $1 AND end_time IS NULL FOR UPDATE',
      [userId]
    );

    let stoppedId: string | null = null;
    if (activeResult.rowCount && activeResult.rowCount > 0) {
      const active = activeResult.rows[0];
      if (active.task_id === input.taskId) {
        throw new AppError(409, 'Timer is already running for this task', 'TIMER_ALREADY_RUNNING');
      }

      await client.query(
        `UPDATE time_logs
         SET end_time = NOW(),
             duration_seconds = GREATEST(0, FLOOR(EXTRACT(EPOCH FROM (NOW() - start_time))))::int,
             updated_at = NOW()
         WHERE id = $1`,
        [active.id]
      );
      stoppedId = active.id;
    }

    const inserted = await client.query<{ id: string }>(
      `INSERT INTO time_logs (user_id, task_id, start_time, notes)
       VALUES ($1, $2, NOW(), $3)
       RETURNING id`,
      [userId, input.taskId, input.notes?.trim() ?? '']
    );

    if (task.status === 'Pending') {
      await client.query(
        `UPDATE tasks SET status = 'In Progress', updated_at = NOW() WHERE id = $1`,
        [input.taskId]
      );
    }

    return { newId: inserted.rows[0].id, stoppedId };
  });

  const timeLog = await fetchTimeLogById(createdIds.newId);
  const stoppedTimeLog = createdIds.stoppedId ? await fetchTimeLogById(createdIds.stoppedId) : null;
  return { timeLog, stoppedTimeLog };
}

export async function stopTimer(
  userId: string,
  input: { timeLogId?: string; taskId?: string; notes?: string }
): Promise<TimeLogDTO> {
  const stoppedId = await withTransaction(async (client) => {
    let targetId: string | null = null;

    if (input.timeLogId) {
      const logCheck = await client.query<{ id: string; user_id: string; end_time: Date | null }>(
        'SELECT id, user_id, end_time FROM time_logs WHERE id = $1 FOR UPDATE',
        [input.timeLogId]
      );
      if (!logCheck.rowCount || logCheck.rowCount === 0) {
        throw new AppError(404, 'Time log entry not found', 'TIME_LOG_NOT_FOUND');
      }
      if (logCheck.rows[0].user_id !== userId) {
        throw new AppError(403, 'You do not have permission to stop this timer', 'FORBIDDEN');
      }
      if (logCheck.rows[0].end_time !== null) {
        throw new AppError(409, 'This timer session has already been stopped', 'TIMER_NOT_ACTIVE');
      }
      targetId = logCheck.rows[0].id;
    } else if (input.taskId) {
      await assertTaskOwnership(input.taskId, userId, client);
      const taskActive = await client.query<{ id: string }>(
        'SELECT id FROM time_logs WHERE user_id = $1 AND task_id = $2 AND end_time IS NULL FOR UPDATE',
        [userId, input.taskId]
      );
      if (!taskActive.rowCount || taskActive.rowCount === 0) {
        throw new AppError(404, 'No active timer running for this task', 'NO_ACTIVE_TIMER');
      }
      targetId = taskActive.rows[0].id;
    } else {
      const userActive = await client.query<{ id: string }>(
        'SELECT id FROM time_logs WHERE user_id = $1 AND end_time IS NULL FOR UPDATE',
        [userId]
      );
      if (!userActive.rowCount || userActive.rowCount === 0) {
        throw new AppError(404, 'No active timer is currently running', 'NO_ACTIVE_TIMER');
      }
      targetId = userActive.rows[0].id;
    }

    if (input.notes !== undefined) {
      await client.query(
        `UPDATE time_logs
         SET end_time = NOW(),
             duration_seconds = GREATEST(0, FLOOR(EXTRACT(EPOCH FROM (NOW() - start_time))))::int,
             notes = $2,
             updated_at = NOW()
         WHERE id = $1`,
        [targetId, input.notes.trim()]
      );
    } else {
      await client.query(
        `UPDATE time_logs
         SET end_time = NOW(),
             duration_seconds = GREATEST(0, FLOOR(EXTRACT(EPOCH FROM (NOW() - start_time))))::int,
             updated_at = NOW()
         WHERE id = $1`,
        [targetId]
      );
    }

    return targetId;
  });

  return fetchTimeLogById(stoppedId);
}

export async function listTimeLogs(
  userId: string,
  filters: {
    taskId?: string;
    from?: string;
    to?: string;
    limit: number;
    offset: number;
  }
): Promise<{
  timeLogs: TimeLogDTO[];
  pagination: { total: number; limit: number; offset: number };
  summary: {
    totalTrackedSeconds: number;
    byTask: Array<{
      taskId: string;
      taskTitle: string;
      taskStatus: TaskStatus;
      totalTrackedSeconds: number;
      sessionsCount: number;
    }>;
  };
}> {
  if (filters.taskId) {
    await assertTaskOwnership(filters.taskId, userId);
  }

  const params: unknown[] = [userId];
  const conditions = ['tl.user_id = $1'];

  if (filters.taskId) {
    params.push(filters.taskId);
    conditions.push(`tl.task_id = $${params.length}`);
  }
  if (filters.from) {
    params.push(new Date(filters.from));
    conditions.push(`COALESCE(tl.end_time, NOW()) >= $${params.length}`);
  }
  if (filters.to) {
    params.push(new Date(filters.to));
    conditions.push(`tl.start_time <= $${params.length}`);
  }

  const whereClause = conditions.join(' AND ');

  const countResult = await query<{ total: string }>(
    `SELECT COUNT(*)::text AS total FROM time_logs tl WHERE ${whereClause}`,
    params
  );

  const listParams = [...params, filters.limit, filters.offset];
  const listResult = await query<TimeLogRow>(
    `SELECT tl.*, t.title AS task_title, t.status AS task_status
     FROM time_logs tl
     JOIN tasks t ON t.id = tl.task_id
     WHERE ${whereClause}
     ORDER BY tl.start_time DESC
     LIMIT $${listParams.length - 1} OFFSET $${listParams.length}`,
    listParams
  );

  const breakdownResult = await query<{
    task_id: string;
    task_title: string;
    task_status: TaskStatus;
    total_tracked_seconds: number;
    sessions_count: number;
  }>(
    `SELECT
       t.id AS task_id,
       t.title AS task_title,
       t.status AS task_status,
       COALESCE(SUM(COALESCE(tl.duration_seconds, GREATEST(0, FLOOR(EXTRACT(EPOCH FROM (NOW() - tl.start_time)))))), 0)::int AS total_tracked_seconds,
       COUNT(tl.id)::int AS sessions_count
     FROM time_logs tl
     JOIN tasks t ON t.id = tl.task_id
     WHERE ${whereClause}
     GROUP BY t.id, t.title, t.status
     ORDER BY total_tracked_seconds DESC`,
    params
  );

  const byTask = breakdownResult.rows.map((r) => ({
    taskId: r.task_id,
    taskTitle: r.task_title,
    taskStatus: r.task_status,
    totalTrackedSeconds: Number(r.total_tracked_seconds),
    sessionsCount: Number(r.sessions_count)
  }));

  const totalTrackedSeconds = byTask.reduce((acc, item) => acc + item.totalTrackedSeconds, 0);

  return {
    timeLogs: listResult.rows.map(mapTimeLogRow),
    pagination: {
      total: Number(countResult.rows[0]?.total ?? 0),
      limit: filters.limit,
      offset: filters.offset
    },
    summary: {
      totalTrackedSeconds,
      byTask
    }
  };
}

export async function createManualTimeLog(
  userId: string,
  input: { taskId: string; startTime: string; endTime: string; notes?: string }
): Promise<TimeLogDTO> {
  await assertTaskOwnership(input.taskId, userId);

  const start = new Date(input.startTime);
  const end = new Date(input.endTime);
  const durationSeconds = Math.max(0, Math.floor((end.getTime() - start.getTime()) / 1000));

  const inserted = await query<{ id: string }>(
    `INSERT INTO time_logs (user_id, task_id, start_time, end_time, duration_seconds, notes)
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING id`,
    [userId, input.taskId, start, end, durationSeconds, input.notes?.trim() ?? '']
  );

  return fetchTimeLogById(inserted.rows[0].id);
}

export async function updateTimeLog(
  timeLogId: string,
  userId: string,
  updates: { startTime?: string; endTime?: string; notes?: string }
): Promise<TimeLogDTO> {
  const existing = await assertTimeLogOwnership(timeLogId, userId);

  const newStart = updates.startTime ? new Date(updates.startTime) : existing.start_time;
  const newEnd = updates.endTime ? new Date(updates.endTime) : existing.end_time;

  if (newEnd && newEnd.getTime() < newStart.getTime()) {
    throw new AppError(400, 'End time cannot be earlier than start time', 'INVALID_TIME_RANGE');
  }

  const newDuration = newEnd
    ? Math.max(0, Math.floor((newEnd.getTime() - newStart.getTime()) / 1000))
    : null;

  const newNotes = updates.notes !== undefined ? updates.notes.trim() : existing.notes;

  await query(
    `UPDATE time_logs
     SET start_time = $1,
         end_time = $2,
         duration_seconds = $3,
         notes = $4,
         updated_at = NOW()
     WHERE id = $5 AND user_id = $6`,
    [newStart, newEnd, newDuration, newNotes, timeLogId, userId]
  );

  return fetchTimeLogById(timeLogId);
}

export async function deleteTimeLog(timeLogId: string, userId: string): Promise<void> {
  await assertTimeLogOwnership(timeLogId, userId);
  await query('DELETE FROM time_logs WHERE id = $1 AND user_id = $2', [timeLogId, userId]);
}

import { PoolClient } from 'pg';
import { query } from '../db/pool';
import { AppError } from '../utils/AppError';
import { isValidTimeZone } from '../validators/summary.schemas';
import { TaskStatus } from '../validators/task.schemas';
import { enhanceTaskInput } from './ai.service';

export interface ActiveTimerSummary {
  id: string;
  taskId: string;
  startTime: string;
  notes: string;
}

export interface TaskDTO {
  id: string;
  userId: string;
  rawInput: string | null;
  title: string;
  description: string;
  status: TaskStatus;
  aiGenerated: boolean;
  reminderAt: string | null;
  createdAt: string;
  updatedAt: string;
  completedAt: string | null;
  completedTrackedSeconds: number;
  totalTrackedSeconds: number;
  todayTrackedSeconds: number;
  activeTimeLog: ActiveTimerSummary | null;
}

interface TaskRow {
  id: string;
  user_id: string;
  raw_input: string | null;
  title: string;
  description: string;
  status: TaskStatus;
  ai_generated: boolean;
  reminder_at: Date | null;
  created_at: Date;
  updated_at: Date;
  completed_at: Date | null;
  completed_tracked_seconds?: number;
  total_tracked_seconds?: number;
  today_tracked_seconds?: number;
  active_log_id?: string | null;
  active_log_start_time?: Date | null;
  active_log_notes?: string | null;
}

function mapTaskRow(row: TaskRow): TaskDTO {
  return {
    id: row.id,
    userId: row.user_id,
    rawInput: row.raw_input,
    title: row.title,
    description: row.description,
    status: row.status,
    aiGenerated: row.ai_generated,
    reminderAt: row.reminder_at ? row.reminder_at.toISOString() : null,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
    completedAt: row.completed_at ? row.completed_at.toISOString() : null,
    completedTrackedSeconds: Number(row.completed_tracked_seconds ?? 0),
    totalTrackedSeconds: Number(row.total_tracked_seconds ?? 0),
    todayTrackedSeconds: Number(row.today_tracked_seconds ?? 0),
    activeTimeLog:
      row.active_log_id && row.active_log_start_time
        ? {
            id: row.active_log_id,
            taskId: row.id,
            startTime: row.active_log_start_time.toISOString(),
            notes: row.active_log_notes ?? ''
          }
        : null
  };
}

export async function assertTaskOwnership(
  taskId: string,
  userId: string,
  client?: PoolClient
): Promise<{ id: string; user_id: string; status: TaskStatus; title: string; completed_at: Date | null }> {
  type OwnershipRow = {
    id: string;
    user_id: string;
    status: TaskStatus;
    title: string;
    completed_at: Date | null;
  };
  const sql = 'SELECT id, user_id, status, title, completed_at FROM tasks WHERE id = $1';
  const result = client
    ? await client.query<OwnershipRow>(sql, [taskId])
    : await query<OwnershipRow>(sql, [taskId]);

  if (!result.rowCount || result.rowCount === 0) {
    throw new AppError(404, 'Task not found', 'TASK_NOT_FOUND');
  }

  const task = result.rows[0];
  if (task.user_id !== userId) {
    throw new AppError(403, 'You do not have permission to access this task', 'FORBIDDEN');
  }

  return task;
}

const ENRICHED_TASK_SELECT = `
  WITH day_bounds AS (
    SELECT
      ((NOW() AT TIME ZONE $2)::date::timestamp AT TIME ZONE $2) AS day_start,
      (((NOW() AT TIME ZONE $2)::date + 1)::timestamp AT TIME ZONE $2) AS day_end
  )
  SELECT
    t.id,
    t.user_id,
    t.raw_input,
    t.title,
    t.description,
    t.status,
    t.ai_generated,
    t.reminder_at,
    t.created_at,
    t.updated_at,
    t.completed_at,
    COALESCE((
      SELECT SUM(tl.duration_seconds)
      FROM time_logs tl
      WHERE tl.task_id = t.id AND tl.end_time IS NOT NULL
    ), 0)::int AS completed_tracked_seconds,
    COALESCE((
      SELECT SUM(
        COALESCE(tl.duration_seconds, GREATEST(0, FLOOR(EXTRACT(EPOCH FROM (NOW() - tl.start_time)))))
      )
      FROM time_logs tl
      WHERE tl.task_id = t.id
    ), 0)::int AS total_tracked_seconds,
    COALESCE((
      SELECT SUM(
        GREATEST(
          0,
          FLOOR(
            EXTRACT(
              EPOCH FROM (
                LEAST(COALESCE(tl.end_time, NOW()), db.day_end) - GREATEST(tl.start_time, db.day_start)
              )
            )
          )
        )
      )
      FROM time_logs tl, day_bounds db
      WHERE tl.task_id = t.id
        AND tl.start_time < db.day_end
        AND COALESCE(tl.end_time, NOW()) > db.day_start
    ), 0)::int AS today_tracked_seconds,
    active.id AS active_log_id,
    active.start_time AS active_log_start_time,
    active.notes AS active_log_notes
  FROM tasks t
  LEFT JOIN LATERAL (
    SELECT tl.id, tl.start_time, tl.notes
    FROM time_logs tl
    WHERE tl.task_id = t.id AND tl.end_time IS NULL
    LIMIT 1
  ) active ON TRUE
`;

export async function listTasks(
  userId: string,
  filters: { status?: TaskStatus; search?: string; tz?: string }
): Promise<TaskDTO[]> {
  const safeTz = filters.tz && isValidTimeZone(filters.tz) ? filters.tz : 'UTC';
  const params: unknown[] = [userId, safeTz];
  const conditions = ['t.user_id = $1'];

  if (filters.status) {
    params.push(filters.status);
    conditions.push(`t.status = $${params.length}`);
  }

  if (filters.search && filters.search.trim().length > 0) {
    params.push(`%${filters.search.trim()}%`);
    const idx = params.length;
    conditions.push(
      `(t.title ILIKE $${idx} OR t.description ILIKE $${idx} OR COALESCE(t.raw_input, '') ILIKE $${idx})`
    );
  }

  const sql = `
    ${ENRICHED_TASK_SELECT}
    WHERE ${conditions.join(' AND ')}
    ORDER BY
      (active.id IS NOT NULL) DESC,
      CASE t.status
        WHEN 'In Progress' THEN 1
        WHEN 'Pending' THEN 2
        ELSE 3
      END,
      t.created_at DESC
  `;

  const result = await query<TaskRow>(sql, params);
  return result.rows.map(mapTaskRow);
}

export async function getTaskById(taskId: string, userId: string, tz = 'UTC'): Promise<TaskDTO> {
  await assertTaskOwnership(taskId, userId);
  return getEnrichedTaskForUser(taskId, userId, tz);
}

export async function getEnrichedTaskForUser(
  taskId: string,
  userId: string,
  tz = 'UTC'
): Promise<TaskDTO> {
  const safeTz = isValidTimeZone(tz) ? tz : 'UTC';
  const result = await query<TaskRow>(
    `${ENRICHED_TASK_SELECT} WHERE t.user_id = $1 AND t.id = $3`,
    [userId, safeTz, taskId]
  );
  if (!result.rowCount || result.rowCount === 0) {
    throw new AppError(404, 'Task not found', 'TASK_NOT_FOUND');
  }
  return mapTaskRow(result.rows[0]);
}

export async function createTask(
  userId: string,
  input: {
    rawInput?: string;
    title?: string;
    description?: string;
    status?: TaskStatus;
    autoEnhance?: boolean;
    aiGenerated?: boolean;
    reminderAt?: string | null;
  }
): Promise<TaskDTO> {
  let finalTitle = input.title?.trim() ?? '';
  let finalDescription = input.description?.trim() ?? '';
  let isAiGenerated = Boolean(input.aiGenerated);
  const rawInput = input.rawInput?.trim() || null;

  if (rawInput && (input.autoEnhance || !finalTitle)) {
    const enhanced = await enhanceTaskInput(rawInput);
    finalTitle = finalTitle || enhanced.title;
    finalDescription = finalDescription || enhanced.description;
    isAiGenerated = true;
  }

  if (!finalTitle) {
    throw new AppError(400, 'Task title is required', 'VALIDATION_ERROR');
  }

  const status: TaskStatus = input.status ?? 'Pending';
  const completedAt = status === 'Completed' ? new Date() : null;
  const reminderAt = input.reminderAt ? new Date(input.reminderAt) : null;

  const inserted = await query<{ id: string }>(
    `INSERT INTO tasks (user_id, raw_input, title, description, status, ai_generated, reminder_at, completed_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     RETURNING id`,
    [userId, rawInput, finalTitle, finalDescription, status, isAiGenerated, reminderAt, completedAt]
  );

  return getEnrichedTaskForUser(inserted.rows[0].id, userId);
}

export async function updateTask(
  taskId: string,
  userId: string,
  updates: {
    title?: string;
    description?: string;
    status?: TaskStatus;
    reminderAt?: string | null;
  }
): Promise<TaskDTO> {
  const existing = await assertTaskOwnership(taskId, userId);

  const fields: string[] = [];
  const params: unknown[] = [];

  if (updates.title !== undefined) {
    params.push(updates.title.trim());
    fields.push(`title = $${params.length}`);
  }
  if (updates.description !== undefined) {
    params.push(updates.description.trim());
    fields.push(`description = $${params.length}`);
  }
  if (updates.reminderAt !== undefined) {
    params.push(updates.reminderAt ? new Date(updates.reminderAt) : null);
    fields.push(`reminder_at = $${params.length}`);
  }
  if (updates.status !== undefined) {
    params.push(updates.status);
    fields.push(`status = $${params.length}`);

    if (updates.status === 'Completed' && existing.status !== 'Completed') {
      fields.push('completed_at = NOW()');
    } else if (updates.status !== 'Completed' && existing.status === 'Completed') {
      fields.push('completed_at = NULL');
    }
  }

  fields.push('updated_at = NOW()');
  params.push(taskId, userId);

  await query(
    `UPDATE tasks SET ${fields.join(', ')} WHERE id = $${params.length - 1} AND user_id = $${params.length}`,
    params
  );

  return getEnrichedTaskForUser(taskId, userId);
}

export async function deleteTask(taskId: string, userId: string): Promise<void> {
  await assertTaskOwnership(taskId, userId);
  await query('DELETE FROM tasks WHERE id = $1 AND user_id = $2', [taskId, userId]);
}

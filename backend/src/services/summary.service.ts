import { query } from '../db/pool';
import { TaskStatus } from '../validators/task.schemas';
import { getActiveTimer, TimeLogDTO } from './timeLog.service';

export interface SummaryTaskItem {
  id: string;
  title: string;
  description: string;
  status: TaskStatus;
  completedAt: string | null;
  reminderAt: string | null;
  completedToday: boolean;
  todayTrackedSeconds: number;
  totalTrackedSeconds: number;
  sessionsTodayCount: number;
}

export interface DailySummaryResponse {
  date: string;
  timezone: string;
  dayStart: string;
  dayEnd: string;
  stats: {
    totalTrackedSeconds: number;
    tasksWorkedOnCount: number;
    completedTodayCount: number;
    totalCompletedCount: number;
    inProgressCount: number;
    pendingCount: number;
    sessionsCount: number;
    activeTimerRunning: boolean;
  };
  tasksWorkedOn: SummaryTaskItem[];
  completedTasks: SummaryTaskItem[];
  inProgressTasks: SummaryTaskItem[];
  pendingTasks: SummaryTaskItem[];
  timeLogs: Array<TimeLogDTO & { todayDurationSeconds: number }>;
  activeTimeLog: TimeLogDTO | null;
}

export interface WeeklySummaryResponse {
  timezone: string;
  totalWeekSeconds: number;
  totalSessions: number;
  totalCompletedInWeek: number;
  days: Array<{
    date: string;
    label: string;
    totalTrackedSeconds: number;
    sessionsCount: number;
    completedTasksCount: number;
  }>;
  topTasks: Array<{
    taskId: string;
    title: string;
    status: TaskStatus;
    weekTrackedSeconds: number;
  }>;
}

interface DayBoundsRow {
  target_date: string;
  day_start: Date;
  day_end: Date;
}

async function resolveDayBounds(dateStr: string | undefined, tz: string): Promise<DayBoundsRow> {
  if (dateStr) {
    const result = await query<DayBoundsRow>(
      `SELECT
         $1::text AS target_date,
         ($1::date::timestamp AT TIME ZONE $2) AS day_start,
         (($1::date + 1)::timestamp AT TIME ZONE $2) AS day_end`,
      [dateStr, tz]
    );
    return result.rows[0];
  }

  const result = await query<DayBoundsRow>(
    `SELECT
       to_char((NOW() AT TIME ZONE $1)::date, 'YYYY-MM-DD') AS target_date,
       ((NOW() AT TIME ZONE $1)::date::timestamp AT TIME ZONE $1) AS day_start,
       (((NOW() AT TIME ZONE $1)::date + 1)::timestamp AT TIME ZONE $1) AS day_end`,
    [tz]
  );
  return result.rows[0];
}

export async function getDailySummary(
  userId: string,
  options: { date?: string; tz: string }
): Promise<DailySummaryResponse> {
  const bounds = await resolveDayBounds(options.date, options.tz);
  const { day_start: dayStart, day_end: dayEnd, target_date: targetDate } = bounds;

  const tasksResult = await query<{
    id: string;
    title: string;
    description: string;
    status: TaskStatus;
    completed_at: Date | null;
    reminder_at: Date | null;
    completed_today: boolean;
    today_tracked_seconds: number;
    total_tracked_seconds: number;
    sessions_today_count: number;
  }>(
    `SELECT
       t.id,
       t.title,
       t.description,
       t.status,
       t.completed_at,
       t.reminder_at,
       (t.status = 'Completed' AND t.completed_at IS NOT NULL AND t.completed_at >= $2 AND t.completed_at < $3) AS completed_today,
       COALESCE((
         SELECT SUM(
           GREATEST(
             0,
             FLOOR(EXTRACT(EPOCH FROM (LEAST(COALESCE(tl.end_time, NOW()), $3) - GREATEST(tl.start_time, $2))))
           )
         )
         FROM time_logs tl
         WHERE tl.task_id = t.id
           AND tl.start_time < $3
           AND COALESCE(tl.end_time, NOW()) > $2
       ), 0)::int AS today_tracked_seconds,
       COALESCE((
         SELECT SUM(
           COALESCE(tl.duration_seconds, GREATEST(0, FLOOR(EXTRACT(EPOCH FROM (NOW() - tl.start_time)))))
         )
         FROM time_logs tl
         WHERE tl.task_id = t.id
       ), 0)::int AS total_tracked_seconds,
       COALESCE((
         SELECT COUNT(*)
         FROM time_logs tl
         WHERE tl.task_id = t.id
           AND tl.start_time < $3
           AND COALESCE(tl.end_time, NOW()) > $2
       ), 0)::int AS sessions_today_count
     FROM tasks t
     WHERE t.user_id = $1
     ORDER BY today_tracked_seconds DESC, t.updated_at DESC`,
    [userId, dayStart, dayEnd]
  );

  const logsResult = await query<{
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
    today_duration_seconds: number;
  }>(
    `SELECT
       tl.*,
       t.title AS task_title,
       t.status AS task_status,
       GREATEST(
         0,
         FLOOR(EXTRACT(EPOCH FROM (LEAST(COALESCE(tl.end_time, NOW()), $3) - GREATEST(tl.start_time, $2))))
       )::int AS today_duration_seconds
     FROM time_logs tl
     JOIN tasks t ON t.id = tl.task_id
     WHERE tl.user_id = $1
       AND tl.start_time < $3
       AND COALESCE(tl.end_time, NOW()) > $2
     ORDER BY tl.start_time DESC`,
    [userId, dayStart, dayEnd]
  );

  const tasks: SummaryTaskItem[] = tasksResult.rows.map((r) => ({
    id: r.id,
    title: r.title,
    description: r.description,
    status: r.status,
    completedAt: r.completed_at ? r.completed_at.toISOString() : null,
    reminderAt: r.reminder_at ? r.reminder_at.toISOString() : null,
    completedToday: Boolean(r.completed_today),
    todayTrackedSeconds: Number(r.today_tracked_seconds),
    totalTrackedSeconds: Number(r.total_tracked_seconds),
    sessionsTodayCount: Number(r.sessions_today_count)
  }));

  const tasksWorkedOn = tasks.filter((t) => t.sessionsTodayCount > 0 || t.todayTrackedSeconds > 0);
  const completedTasks = tasks.filter((t) => t.status === 'Completed');
  const inProgressTasks = tasks.filter((t) => t.status === 'In Progress');
  const pendingTasks = tasks.filter((t) => t.status === 'Pending');

  const timeLogs = logsResult.rows.map((r) => ({
    id: r.id,
    userId: r.user_id,
    taskId: r.task_id,
    taskTitle: r.task_title,
    taskStatus: r.task_status,
    startTime: r.start_time.toISOString(),
    endTime: r.end_time ? r.end_time.toISOString() : null,
    durationSeconds: r.duration_seconds !== null ? Number(r.duration_seconds) : null,
    notes: r.notes,
    isActive: r.end_time === null,
    createdAt: r.created_at.toISOString(),
    updatedAt: r.updated_at.toISOString(),
    todayDurationSeconds: Number(r.today_duration_seconds)
  }));

  const totalTrackedSeconds = timeLogs.reduce((sum, log) => sum + log.todayDurationSeconds, 0);
  const activeTimeLog = await getActiveTimer(userId);

  return {
    date: targetDate,
    timezone: options.tz,
    dayStart: dayStart.toISOString(),
    dayEnd: dayEnd.toISOString(),
    stats: {
      totalTrackedSeconds,
      tasksWorkedOnCount: tasksWorkedOn.length,
      completedTodayCount: completedTasks.filter((t) => t.completedToday).length,
      totalCompletedCount: completedTasks.length,
      inProgressCount: inProgressTasks.length,
      pendingCount: pendingTasks.length,
      sessionsCount: timeLogs.length,
      activeTimerRunning: activeTimeLog !== null
    },
    tasksWorkedOn,
    completedTasks,
    inProgressTasks,
    pendingTasks,
    timeLogs,
    activeTimeLog
  };
}

export async function getWeeklySummary(
  userId: string,
  options: { tz: string }
): Promise<WeeklySummaryResponse> {
  const daysResult = await query<{
    day_date: string;
    day_label: string;
    total_tracked_seconds: number;
    sessions_count: number;
    completed_tasks_count: number;
  }>(
    `WITH day_series AS (
       SELECT
         d::date AS day_date,
         to_char(d::date, 'Dy') AS day_label,
         (d::date::timestamp AT TIME ZONE $2) AS day_start,
         ((d::date + 1)::timestamp AT TIME ZONE $2) AS day_end
       FROM generate_series(
         ((NOW() AT TIME ZONE $2)::date - 6),
         (NOW() AT TIME ZONE $2)::date,
         interval '1 day'
       ) AS d
     )
     SELECT
       to_char(ds.day_date, 'YYYY-MM-DD') AS day_date,
       TRIM(ds.day_label) AS day_label,
       COALESCE((
         SELECT SUM(
           GREATEST(
             0,
             FLOOR(EXTRACT(EPOCH FROM (LEAST(COALESCE(tl.end_time, NOW()), ds.day_end) - GREATEST(tl.start_time, ds.day_start))))
           )
         )
         FROM time_logs tl
         WHERE tl.user_id = $1
           AND tl.start_time < ds.day_end
           AND COALESCE(tl.end_time, NOW()) > ds.day_start
       ), 0)::int AS total_tracked_seconds,
       COALESCE((
         SELECT COUNT(*)
         FROM time_logs tl
         WHERE tl.user_id = $1
           AND tl.start_time < ds.day_end
           AND COALESCE(tl.end_time, NOW()) > ds.day_start
       ), 0)::int AS sessions_count,
       COALESCE((
         SELECT COUNT(*)
         FROM tasks t
         WHERE t.user_id = $1
           AND t.status = 'Completed'
           AND t.completed_at >= ds.day_start
           AND t.completed_at < ds.day_end
       ), 0)::int AS completed_tasks_count
     FROM day_series ds
     ORDER BY ds.day_date ASC`,
    [userId, options.tz]
  );

  const topTasksResult = await query<{
    task_id: string;
    title: string;
    status: TaskStatus;
    week_tracked_seconds: number;
  }>(
    `WITH week_bounds AS (
       SELECT
         (((NOW() AT TIME ZONE $1)::date - 6)::timestamp AT TIME ZONE $1) AS week_start,
         (((NOW() AT TIME ZONE $1)::date + 1)::timestamp AT TIME ZONE $1) AS week_end
     )
     SELECT
       t.id AS task_id,
       t.title,
       t.status,
       COALESCE(SUM(
         GREATEST(
           0,
           FLOOR(EXTRACT(EPOCH FROM (LEAST(COALESCE(tl.end_time, NOW()), wb.week_end) - GREATEST(tl.start_time, wb.week_start))))
         )
       ), 0)::int AS week_tracked_seconds
     FROM time_logs tl
     JOIN tasks t ON t.id = tl.task_id
     CROSS JOIN week_bounds wb
     WHERE tl.user_id = $2
       AND tl.start_time < wb.week_end
       AND COALESCE(tl.end_time, NOW()) > wb.week_start
     GROUP BY t.id, t.title, t.status
     HAVING SUM(
       GREATEST(
         0,
         FLOOR(EXTRACT(EPOCH FROM (LEAST(COALESCE(tl.end_time, NOW()), wb.week_end) - GREATEST(tl.start_time, wb.week_start))))
       )
     ) > 0
     ORDER BY week_tracked_seconds DESC
     LIMIT 6`,
    [options.tz, userId]
  );

  const days = daysResult.rows.map((r) => ({
    date: r.day_date,
    label: r.day_label,
    totalTrackedSeconds: Number(r.total_tracked_seconds),
    sessionsCount: Number(r.sessions_count),
    completedTasksCount: Number(r.completed_tasks_count)
  }));

  return {
    timezone: options.tz,
    totalWeekSeconds: days.reduce((s, d) => s + d.totalTrackedSeconds, 0),
    totalSessions: days.reduce((s, d) => s + d.sessionsCount, 0),
    totalCompletedInWeek: days.reduce((s, d) => s + d.completedTasksCount, 0),
    days,
    topTasks: topTasksResult.rows.map((r) => ({
      taskId: r.task_id,
      title: r.title,
      status: r.status,
      weekTrackedSeconds: Number(r.week_tracked_seconds)
    }))
  };
}

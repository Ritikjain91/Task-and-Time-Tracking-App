export type TaskStatus = 'Pending' | 'In Progress' | 'Completed';

export interface User {
  id: string;
  name: string;
  email: string;
  createdAt: string;
}

export interface ActiveTimerSummary {
  id: string;
  taskId: string;
  startTime: string;
  notes: string;
}

export interface Task {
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

export interface EnhancedTaskSuggestion {
  title: string;
  description: string;
  source: 'gemini' | 'openai' | 'smart-parser';
  rawInput: string;
}

export interface TimeLog {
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

export interface TimeLogsResponse {
  timeLogs: TimeLog[];
  pagination: {
    total: number;
    limit: number;
    offset: number;
  };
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
}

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
  timeLogs: Array<TimeLog & { todayDurationSeconds: number }>;
  activeTimeLog: TimeLog | null;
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

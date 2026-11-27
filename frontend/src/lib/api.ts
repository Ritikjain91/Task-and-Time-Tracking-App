import type {
  DailySummaryResponse,
  EnhancedTaskSuggestion,
  Task,
  TaskStatus,
  TimeLog,
  TimeLogsResponse,
  User,
  WeeklySummaryResponse
} from '@/types';

const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api';
const TOKEN_STORAGE_KEY = 'taskpulse_auth_token';

export class ApiError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly details?: unknown;

  constructor(status: number, message: string, code = 'API_ERROR', details?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function getStoredToken(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token: string | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (token) {
      window.localStorage.setItem(TOKEN_STORAGE_KEY, token);
    } else {
      window.localStorage.removeItem(TOKEN_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors in restricted contexts
  }
}

async function apiFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
  const headers = new Headers(options.headers);
  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
    credentials: 'include'
  });

  const text = await response.text();
  let json: Record<string, unknown> = {};
  if (text) {
    try {
      json = JSON.parse(text) as Record<string, unknown>;
    } catch {
      json = {};
    }
  }

  if (!response.ok) {
    const errObj = json.error as
      | { message?: string; code?: string; details?: unknown }
      | undefined;
    throw new ApiError(
      response.status,
      errObj?.message || `Request failed (${response.status})`,
      errObj?.code || 'REQUEST_FAILED',
      errObj?.details
    );
  }

  return json as T;
}

export const authApi = {
  async signup(input: { name: string; email: string; password: string }) {
    const data = await apiFetch<{ user: User; token: string }>('/auth/signup', {
      method: 'POST',
      body: JSON.stringify(input)
    });
    setStoredToken(data.token);
    return data;
  },

  async login(input: { email: string; password: string }) {
    const data = await apiFetch<{ user: User; token: string }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify(input)
    });
    setStoredToken(data.token);
    return data;
  },

  async logout() {
    try {
      await apiFetch<{ message: string }>('/auth/logout', { method: 'POST' });
    } finally {
      setStoredToken(null);
    }
  },

  async me() {
    return apiFetch<{ user: User }>('/auth/me');
  }
};

export const tasksApi = {
  async enhance(input: string) {
    return apiFetch<EnhancedTaskSuggestion>('/tasks/enhance', {
      method: 'POST',
      body: JSON.stringify({ input })
    });
  },

  async list(params?: { status?: TaskStatus; search?: string; tz?: string }) {
    const qs = new URLSearchParams();
    if (params?.status) qs.set('status', params.status);
    if (params?.search) qs.set('search', params.search);
    if (params?.tz) qs.set('tz', params.tz);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiFetch<{ tasks: Task[] }>(`/tasks${suffix}`);
  },

  async create(input: {
    rawInput?: string;
    title?: string;
    description?: string;
    status?: TaskStatus;
    autoEnhance?: boolean;
    aiGenerated?: boolean;
    reminderAt?: string | null;
  }) {
    return apiFetch<{ task: Task }>('/tasks', {
      method: 'POST',
      body: JSON.stringify(input)
    });
  },

  async update(
    id: string,
    updates: {
      title?: string;
      description?: string;
      status?: TaskStatus;
      reminderAt?: string | null;
    }
  ) {
    return apiFetch<{ task: Task }>(`/tasks/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(updates)
    });
  },

  async remove(id: string) {
    return apiFetch<{ message: string; deletedId: string }>(`/tasks/${id}`, {
      method: 'DELETE'
    });
  }
};

export const timeLogsApi = {
  async list(params?: {
    taskId?: string;
    from?: string;
    to?: string;
    limit?: number;
    offset?: number;
  }) {
    const qs = new URLSearchParams();
    if (params?.taskId) qs.set('taskId', params.taskId);
    if (params?.from) qs.set('from', params.from);
    if (params?.to) qs.set('to', params.to);
    if (params?.limit !== undefined) qs.set('limit', String(params.limit));
    if (params?.offset !== undefined) qs.set('offset', String(params.offset));
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiFetch<TimeLogsResponse>(`/time-logs${suffix}`);
  },

  async getActive() {
    return apiFetch<{ activeTimeLog: TimeLog | null }>('/time-logs/active');
  },

  async start(taskId: string, notes = '') {
    return apiFetch<{ timeLog: TimeLog; stoppedTimeLog: TimeLog | null }>('/time-logs/start', {
      method: 'POST',
      body: JSON.stringify({ taskId, notes })
    });
  },

  async stop(payload: { timeLogId?: string; taskId?: string; notes?: string } = {}) {
    return apiFetch<{ timeLog: TimeLog }>('/time-logs/stop', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  },

  async createManual(input: {
    taskId: string;
    startTime: string;
    endTime: string;
    notes?: string;
  }) {
    return apiFetch<{ timeLog: TimeLog }>('/time-logs', {
      method: 'POST',
      body: JSON.stringify(input)
    });
  },

  async update(
    id: string,
    updates: { startTime?: string; endTime?: string; notes?: string }
  ) {
    return apiFetch<{ timeLog: TimeLog }>(`/time-logs/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(updates)
    });
  },

  async remove(id: string) {
    return apiFetch<{ message: string; deletedId: string }>(`/time-logs/${id}`, {
      method: 'DELETE'
    });
  }
};

export const summaryApi = {
  async daily(params: { date?: string; tz: string }) {
    const qs = new URLSearchParams({ tz: params.tz });
    if (params.date) qs.set('date', params.date);
    return apiFetch<DailySummaryResponse>(`/summary/daily?${qs.toString()}`);
  },

  async weekly(tz: string) {
    const qs = new URLSearchParams({ tz });
    return apiFetch<WeeklySummaryResponse>(`/summary/weekly?${qs.toString()}`);
  }
};

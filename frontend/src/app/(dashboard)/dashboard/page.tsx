'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Clock, ListTodo, Loader2, Search, Timer } from 'lucide-react';
import { emitTimerChanged, TIMER_CHANGED_EVENT } from '@/components/ActiveTimerBanner';
import { TaskCard } from '@/components/TaskCard';
import { TaskComposer } from '@/components/TaskComposer';
import { TaskEditModal } from '@/components/TaskEditModal';
import { useAuth } from '@/hooks/useAuth';
import { useElapsedSeconds } from '@/hooks/useElapsedTime';
import { tasksApi, timeLogsApi } from '@/lib/api';
import { formatClock, formatHumanDuration, getBrowserTimeZone } from '@/lib/format';
import type { Task, TaskStatus } from '@/types';

const STATUS_FILTERS: Array<'All' | TaskStatus> = ['All', 'In Progress', 'Pending', 'Completed'];

export default function DashboardPage() {
  const { activeTimer, setActiveTimer } = useAuth();
  const liveElapsed = useElapsedSeconds(activeTimer?.startTime);

  const [tasks, setTasks] = useState<Task[]>([]);
  const [fetchedAtMs, setFetchedAtMs] = useState<number>(Date.now());
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<'All' | TaskStatus>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadTasks = useCallback(async () => {
    try {
      setError(null);
      const { tasks: fetched } = await tasksApi.list({ tz: getBrowserTimeZone() });
      setTasks(fetched);
      setFetchedAtMs(Date.now());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load tasks.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadTasks();
    const handler = () => void loadTasks();
    window.addEventListener(TIMER_CHANGED_EVENT, handler);
    return () => window.removeEventListener(TIMER_CHANGED_EVENT, handler);
  }, [loadTasks]);

  const filteredTasks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return tasks.filter((t) => {
      if (statusFilter !== 'All' && t.status !== statusFilter) return false;
      if (!q) return true;
      return (
        t.title.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q) ||
        (t.rawInput || '').toLowerCase().includes(q)
      );
    });
  }, [tasks, statusFilter, searchQuery]);

  // Compute live Today Tracked seconds without double-counting server snapshot
  const activeDeltaSinceFetch = useMemo(() => {
    if (!activeTimer) return 0;
    const activeAtFetch = Math.max(
      0,
      Math.floor((fetchedAtMs - new Date(activeTimer.startTime).getTime()) / 1000)
    );
    return Math.max(0, liveElapsed - activeAtFetch);
  }, [activeTimer, fetchedAtMs, liveElapsed]);

  const baseTodayTotal = useMemo(
    () => tasks.reduce((sum, t) => sum + t.todayTrackedSeconds, 0),
    [tasks]
  );
  const liveTodayTotal = baseTodayTotal + activeDeltaSinceFetch;

  const counts = useMemo(
    () => ({
      total: tasks.length,
      inProgress: tasks.filter((t) => t.status === 'In Progress').length,
      pending: tasks.filter((t) => t.status === 'Pending').length,
      completed: tasks.filter((t) => t.status === 'Completed').length
    }),
    [tasks]
  );

  async function handleStartTimer(task: Task) {
    try {
      setError(null);
      const { timeLog, stoppedTimeLog } = await timeLogsApi.start(task.id);
      setActiveTimer(timeLog);
      if (stoppedTimeLog) {
        setNotice(`Stopped timer on "${stoppedTimeLog.taskTitle}" and started "${task.title}".`);
      } else {
        setNotice(`Started tracking "${task.title}".`);
      }
      emitTimerChanged();
      await loadTasks();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to start timer.');
    }
  }

  async function handleStopTimer(task: Task) {
    try {
      setError(null);
      await timeLogsApi.stop({ taskId: task.id });
      setActiveTimer(null);
      setNotice(`Saved time session for "${task.title}".`);
      emitTimerChanged();
      await loadTasks();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to stop timer.');
    }
  }

  async function handleStatusChange(task: Task, status: TaskStatus) {
    try {
      setError(null);
      const { task: updated } = await tasksApi.update(task.id, { status });
      setTasks((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update status.');
    }
  }

  async function handleDelete(task: Task) {
    try {
      setError(null);
      await tasksApi.remove(task.id);
      if (activeTimer?.taskId === task.id) {
        setActiveTimer(null);
      }
      setTasks((prev) => prev.filter((t) => t.id !== task.id));
      setNotice(`Deleted "${task.title}".`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete task.');
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Tasks &amp; Focus Timer</h1>
          <p className="text-sm text-slate-600">
            Capture work naturally, start real-time timers, and keep progress up to date.
          </p>
        </div>
      </div>

      {/* Live Metrics Strip */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Tracked Today</span>
            <Clock className="h-4 w-4 text-indigo-500" />
          </div>
          <p className="font-mono-tabular mt-2 text-2xl font-bold text-slate-900">
            {formatHumanDuration(liveTodayTotal)}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Active Session</span>
            <Timer className={`h-4 w-4 ${activeTimer ? 'text-emerald-500' : 'text-slate-400'}`} />
          </div>
          <p className="font-mono-tabular mt-2 text-2xl font-bold text-slate-900">
            {activeTimer ? formatClock(liveElapsed) : 'Idle'}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">In Progress / Pending</span>
            <ListTodo className="h-4 w-4 text-amber-500" />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900">
            {counts.inProgress}{' '}
            <span className="text-sm font-medium text-slate-400">/ {counts.pending} pending</span>
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Completed</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-500" />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900">
            {counts.completed}{' '}
            <span className="text-sm font-medium text-slate-400">of {counts.total}</span>
          </p>
        </div>
      </div>

      <TaskComposer
        onTaskCreated={(newTask) => {
          setTasks((prev) => [newTask, ...prev]);
          setNotice(`Added "${newTask.title}".`);
        }}
      />

      {notice && (
        <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-800">
          <span>{notice}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="text-xs font-semibold text-emerald-700 hover:underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm text-rose-700"
        >
          {error}
        </div>
      )}

      {/* Filter and Search Controls */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-1.5">
          {STATUS_FILTERS.map((tab) => {
            const active = statusFilter === tab;
            return (
              <button
                key={tab}
                type="button"
                onClick={() => setStatusFilter(tab)}
                className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold transition ${
                  active
                    ? 'bg-slate-900 text-white shadow-xs'
                    : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                {tab}
              </button>
            );
          })}
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search tasks..."
            aria-label="Search tasks"
            className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          />
        </div>
      </div>

      {/* Task List */}
      {loading ? (
        <div className="flex items-center justify-center rounded-2xl border border-slate-200 bg-white py-16 text-sm text-slate-500">
          <Loader2 className="mr-2 h-5 w-5 animate-spin text-indigo-600" />
          Loading tasks...
        </div>
      ) : filteredTasks.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
          <p className="text-base font-semibold text-slate-800">
            {tasks.length === 0 ? 'No tasks yet' : 'No matching tasks found'}
          </p>
          <p className="mt-1 text-sm text-slate-500">
            {tasks.length === 0
              ? 'Use the quick task capture box above to create your first task.'
              : 'Try clearing your search or switching the status filter.'}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredTasks.map((task) => (
            <TaskCard
              key={task.id}
              task={task}
              onStartTimer={handleStartTimer}
              onStopTimer={handleStopTimer}
              onStatusChange={handleStatusChange}
              onEdit={(t) => setEditingTask(t)}
              onDelete={handleDelete}
            />
          ))}
        </div>
      )}

      {editingTask && (
        <TaskEditModal
          task={editingTask}
          onClose={() => setEditingTask(null)}
          onSaved={(updated) => {
            setTasks((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
            setNotice(`Updated "${updated.title}".`);
          }}
        />
      )}
    </div>
  );
}

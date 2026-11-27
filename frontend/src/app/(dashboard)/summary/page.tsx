'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Calendar,
  CheckCircle2,
  Clock,
  Hourglass,
  Loader2,
  Play,
  Square
} from 'lucide-react';
import { emitTimerChanged, TIMER_CHANGED_EVENT } from '@/components/ActiveTimerBanner';
import { ProductivityCharts } from '@/components/ProductivityCharts';
import { StatusBadge } from '@/components/StatusBadge';
import { useAuth } from '@/hooks/useAuth';
import { useElapsedSeconds } from '@/hooks/useElapsedTime';
import { summaryApi, tasksApi, timeLogsApi } from '@/lib/api';
import {
  formatHumanDuration,
  formatShortTime,
  getBrowserTimeZone,
  getTodayLocalDateStr
} from '@/lib/format';
import type { DailySummaryResponse, WeeklySummaryResponse } from '@/types';

export default function DailySummaryPage() {
  const { activeTimer, setActiveTimer } = useAuth();
  const liveElapsed = useElapsedSeconds(activeTimer?.startTime);

  const [selectedDate, setSelectedDate] = useState<string>(getTodayLocalDateStr);
  const [daily, setDaily] = useState<DailySummaryResponse | null>(null);
  const [weekly, setWeekly] = useState<WeeklySummaryResponse | null>(null);
  const [fetchedAtMs, setFetchedAtMs] = useState<number>(Date.now());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const todayDateStr = getTodayLocalDateStr();
  const isViewingToday = selectedDate === todayDateStr;

  const loadSummaries = useCallback(async () => {
    try {
      setError(null);
      const tz = getBrowserTimeZone();
      const [dailyRes, weeklyRes] = await Promise.all([
        summaryApi.daily({ date: selectedDate, tz }),
        summaryApi.weekly(tz)
      ]);
      setDaily(dailyRes);
      setWeekly(weeklyRes);
      setFetchedAtMs(Date.now());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load daily summary.');
    } finally {
      setLoading(false);
    }
  }, [selectedDate]);

  useEffect(() => {
    void loadSummaries();
    const onChange = () => void loadSummaries();
    window.addEventListener(TIMER_CHANGED_EVENT, onChange);
    return () => window.removeEventListener(TIMER_CHANGED_EVENT, onChange);
  }, [loadSummaries]);

  const liveDelta = useMemo(() => {
    if (!activeTimer || !isViewingToday) return 0;
    const activeAtFetch = Math.max(
      0,
      Math.floor((fetchedAtMs - new Date(activeTimer.startTime).getTime()) / 1000)
    );
    return Math.max(0, liveElapsed - activeAtFetch);
  }, [activeTimer, fetchedAtMs, isViewingToday, liveElapsed]);

  async function handleStartTask(taskId: string) {
    try {
      setError(null);
      const { timeLog } = await timeLogsApi.start(taskId);
      setActiveTimer(timeLog);
      emitTimerChanged();
      await loadSummaries();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to start timer.');
    }
  }

  async function handleStopTask(taskId: string) {
    try {
      setError(null);
      await timeLogsApi.stop({ taskId });
      setActiveTimer(null);
      emitTimerChanged();
      await loadSummaries();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to stop timer.');
    }
  }

  async function handleMarkCompleted(taskId: string) {
    try {
      setError(null);
      await tasksApi.update(taskId, { status: 'Completed' });
      await loadSummaries();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to mark task completed.');
    }
  }

  const totalTrackedToday = (daily?.stats.totalTrackedSeconds ?? 0) + liveDelta;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Daily Productivity Summary
          </h1>
          <p className="text-sm text-slate-600">
            {daily
              ? `Showing activity for ${daily.date} (${daily.timezone})`
              : 'Review tasks worked on, focus time, completed wins, and remaining items.'}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="relative flex items-center">
            <Calendar className="pointer-events-none absolute left-3 h-4 w-4 text-slate-400" />
            <input
              type="date"
              aria-label="Summary date"
              value={selectedDate}
              onChange={(e) => e.target.value && setSelectedDate(e.target.value)}
              className="rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm text-slate-700 focus:border-indigo-500 focus:outline-none"
            />
          </div>
          {!isViewingToday && (
            <button
              type="button"
              onClick={() => setSelectedDate(todayDateStr)}
              className="rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
            >
              Back to Today
            </button>
          )}
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm text-rose-700"
        >
          {error}
        </div>
      )}

      {loading || !daily ? (
        <div className="flex items-center justify-center rounded-2xl border border-slate-200 bg-white py-16 text-sm text-slate-500">
          <Loader2 className="mr-2 h-5 w-5 animate-spin text-indigo-600" />
          Loading productivity summary...
        </div>
      ) : (
        <>
          {/* 4 Summary Stat Cards */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-500">Total Time Tracked</span>
                <Clock className="h-4 w-4 text-indigo-500" />
              </div>
              <p className="font-mono-tabular mt-2 text-2xl font-bold text-slate-900">
                {formatHumanDuration(totalTrackedToday)}
              </p>
              <p className="mt-1 text-xs text-slate-400">
                Across {daily.stats.sessionsCount}{' '}
                {daily.stats.sessionsCount === 1 ? 'session' : 'sessions'}
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-500">Tasks Worked On</span>
                <Activity className="h-4 w-4 text-emerald-500" />
              </div>
              <p className="mt-2 text-2xl font-bold text-slate-900">
                {daily.stats.tasksWorkedOnCount}
              </p>
              <p className="mt-1 text-xs text-slate-400">Tasks with logged focus time</p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-500">Completed Tasks</span>
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              </div>
              <p className="mt-2 text-2xl font-bold text-slate-900">
                {daily.stats.completedTodayCount}
                <span className="ml-1.5 text-sm font-medium text-slate-400">
                  today ({daily.stats.totalCompletedCount} total)
                </span>
              </p>
              <p className="mt-1 text-xs text-slate-400">Marked completed on {daily.date}</p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-500">Still Open</span>
                <Hourglass className="h-4 w-4 text-amber-500" />
              </div>
              <p className="mt-2 text-2xl font-bold text-slate-900">
                {daily.stats.inProgressCount + daily.stats.pendingCount}
              </p>
              <p className="mt-1 text-xs text-slate-400">
                {daily.stats.inProgressCount} in progress · {daily.stats.pendingCount} pending
              </p>
            </div>
          </div>

          {/* Tasks Worked On + Completed Tasks */}
          <div className="grid gap-6 lg:grid-cols-2">
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
              <h2 className="text-base font-semibold text-slate-900">Tasks Worked On</h2>
              <p className="text-xs text-slate-500">
                Tasks with tracked time sessions on {daily.date}
              </p>

              {daily.tasksWorkedOn.length === 0 ? (
                <p className="mt-6 rounded-xl border border-dashed border-slate-200 py-8 text-center text-sm text-slate-400">
                  No time tracked on this date yet.
                </p>
              ) : (
                <ul className="mt-4 divide-y divide-slate-100">
                  {daily.tasksWorkedOn.map((task) => {
                    const isRunning = activeTimer?.taskId === task.id;
                    const taskToday = task.todayTrackedSeconds + (isRunning ? liveDelta : 0);
                    return (
                      <li key={task.id} className="flex items-center justify-between gap-3 py-3">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-slate-900">
                            {task.title}
                          </p>
                          <div className="mt-1 flex items-center gap-2 text-xs text-slate-500">
                            <StatusBadge status={task.status} />
                            <span>
                              {task.sessionsTodayCount}{' '}
                              {task.sessionsTodayCount === 1 ? 'session' : 'sessions'}
                            </span>
                          </div>
                        </div>
                        <span className="font-mono-tabular shrink-0 rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-800">
                          {formatHumanDuration(taskToday)}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>

            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
              <h2 className="text-base font-semibold text-slate-900">Completed Tasks</h2>
              <p className="text-xs text-slate-500">
                Tasks finished today and overall completed backlog
              </p>

              {daily.completedTasks.length === 0 ? (
                <p className="mt-6 rounded-xl border border-dashed border-slate-200 py-8 text-center text-sm text-slate-400">
                  No completed tasks yet. Mark a task Completed when you wrap it up!
                </p>
              ) : (
                <ul className="mt-4 divide-y divide-slate-100">
                  {daily.completedTasks.map((task) => (
                    <li key={task.id} className="flex items-center justify-between gap-3 py-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                          <p className="truncate text-sm font-medium text-slate-900">{task.title}</p>
                        </div>
                        <p className="mt-0.5 pl-6 text-xs text-slate-400">
                          {task.completedToday ? 'Completed on this day' : 'Completed earlier'} ·
                          Total {formatHumanDuration(task.totalTrackedSeconds)}
                        </p>
                      </div>
                      {task.completedToday && (
                        <span className="shrink-0 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-200">
                          Today
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>

          {/* Remaining Work: In Progress & Pending */}
          <div className="grid gap-6 lg:grid-cols-2">
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">Still In Progress</h2>
                  <p className="text-xs text-slate-500">Active tasks you can resume or complete</p>
                </div>
                <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-700">
                  {daily.inProgressTasks.length}
                </span>
              </div>

              {daily.inProgressTasks.length === 0 ? (
                <p className="mt-5 text-sm text-slate-400">No tasks currently in progress.</p>
              ) : (
                <ul className="mt-4 divide-y divide-slate-100">
                  {daily.inProgressTasks.map((task) => {
                    const isRunning = activeTimer?.taskId === task.id;
                    return (
                      <li key={task.id} className="flex items-center justify-between gap-3 py-3">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-slate-800">
                            {task.title}
                          </p>
                          <p className="text-xs text-slate-400">
                            Total tracked: {formatHumanDuration(task.totalTrackedSeconds)}
                          </p>
                        </div>
                        <div className="flex shrink-0 items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              void (isRunning ? handleStopTask(task.id) : handleStartTask(task.id))
                            }
                            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-white ${
                              isRunning
                                ? 'bg-rose-600 hover:bg-rose-700'
                                : 'bg-emerald-600 hover:bg-emerald-700'
                            }`}
                          >
                            {isRunning ? (
                              <>
                                <Square className="h-3 w-3 fill-current" />
                                Stop
                              </>
                            ) : (
                              <>
                                <Play className="h-3 w-3 fill-current" />
                                Start
                              </>
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleMarkCompleted(task.id)}
                            className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                          >
                            Done
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>

            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">Pending Queue</h2>
                  <p className="text-xs text-slate-500">Queued tasks waiting to be started</p>
                </div>
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                  {daily.pendingTasks.length}
                </span>
              </div>

              {daily.pendingTasks.length === 0 ? (
                <p className="mt-5 text-sm text-slate-400">Your pending queue is clear.</p>
              ) : (
                <ul className="mt-4 divide-y divide-slate-100">
                  {daily.pendingTasks.map((task) => (
                    <li key={task.id} className="flex items-center justify-between gap-3 py-3">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-slate-800">{task.title}</p>
                        {task.description && (
                          <p className="truncate text-xs text-slate-400">{task.description}</p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleStartTask(task.id)}
                        className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                      >
                        <Play className="h-3 w-3 fill-current" />
                        Start
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>

          {/* Bonus: Weekly Charts */}
          {weekly && <ProductivityCharts weekly={weekly} />}

          {/* Today's Time Log Timeline */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
            <h2 className="text-base font-semibold text-slate-900">
              Sessions Logged on {daily.date}
            </h2>
            {daily.timeLogs.length === 0 ? (
              <p className="mt-3 text-sm text-slate-400">No sessions recorded on this date.</p>
            ) : (
              <div className="mt-4 space-y-2.5">
                {daily.timeLogs.map((log) => (
                  <div
                    key={log.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-slate-50/50 px-4 py-3 text-sm"
                  >
                    <div className="min-w-0">
                      <p className="font-medium text-slate-900">{log.taskTitle}</p>
                      <p className="text-xs text-slate-500">
                        {formatShortTime(log.startTime)} –{' '}
                        {log.endTime ? formatShortTime(log.endTime) : 'Active now'}
                        {log.notes ? ` · ${log.notes}` : ''}
                      </p>
                    </div>
                    <span className="font-mono-tabular text-xs font-bold text-slate-800">
                      {formatHumanDuration(log.todayDurationSeconds)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}

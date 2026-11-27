'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Clock, Edit3, Loader2, Plus, Square, Trash2 } from 'lucide-react';
import { emitTimerChanged, TIMER_CHANGED_EVENT } from '@/components/ActiveTimerBanner';
import { StatusBadge } from '@/components/StatusBadge';
import { TimeLogModal } from '@/components/TimeLogModal';
import { useAuth } from '@/hooks/useAuth';
import { useElapsedSeconds } from '@/hooks/useElapsedTime';
import { tasksApi, timeLogsApi } from '@/lib/api';
import { formatClock, formatDateTime, formatHumanDuration, getBrowserTimeZone } from '@/lib/format';
import type { Task, TimeLog, TimeLogsResponse } from '@/types';

function ActiveLogDuration({ startTime }: { startTime: string }) {
  const elapsed = useElapsedSeconds(startTime);
  return <span className="font-mono-tabular font-semibold text-emerald-700">{formatClock(elapsed)}</span>;
}

export default function TimeLogsPage() {
  const { activeTimer, setActiveTimer } = useAuth();
  const [data, setData] = useState<TimeLogsResponse | null>(null);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [selectedTaskId, setSelectedTaskId] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showModal, setShowModal] = useState(false);
  const [editingLog, setEditingLog] = useState<TimeLog | null>(null);

  const loadData = useCallback(async () => {
    try {
      setError(null);
      const [logsRes, tasksRes] = await Promise.all([
        timeLogsApi.list({
          taskId: selectedTaskId || undefined,
          limit: 100
        }),
        tasksApi.list({ tz: getBrowserTimeZone() })
      ]);
      setData(logsRes);
      setTasks(tasksRes.tasks);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load time logs.');
    } finally {
      setLoading(false);
    }
  }, [selectedTaskId]);

  useEffect(() => {
    void loadData();
    const onChange = () => void loadData();
    window.addEventListener(TIMER_CHANGED_EVENT, onChange);
    return () => window.removeEventListener(TIMER_CHANGED_EVENT, onChange);
  }, [loadData]);

  async function handleStop(logId: string) {
    try {
      await timeLogsApi.stop({ timeLogId: logId });
      setActiveTimer(null);
      emitTimerChanged();
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to stop timer.');
    }
  }

  async function handleDelete(logId: string) {
    try {
      await timeLogsApi.remove(logId);
      if (activeTimer?.id === logId) {
        setActiveTimer(null);
      }
      emitTimerChanged();
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete time log.');
    }
  }

  const maxTaskSeconds = Math.max(
    ...(data?.summary.byTask.map((item) => item.totalTrackedSeconds) ?? [1]),
    1
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Time Logs</h1>
          <p className="text-sm text-slate-600">
            Review every tracked session and total time invested per task.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            aria-label="Filter time logs by task"
            value={selectedTaskId}
            onChange={(e) => setSelectedTaskId(e.target.value)}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-indigo-500 focus:outline-none"
          >
            <option value="">All tasks</option>
            {tasks.map((t) => (
              <option key={t.id} value={t.id}>
                {t.title}
              </option>
            ))}
          </select>

          <button
            type="button"
            disabled={tasks.length === 0}
            onClick={() => {
              setEditingLog(null);
              setShowModal(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-xs transition hover:bg-indigo-700 disabled:opacity-50"
          >
            <Plus className="h-4 w-4" />
            Add Manual Entry
          </button>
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

      {loading ? (
        <div className="flex items-center justify-center rounded-2xl border border-slate-200 bg-white py-16 text-sm text-slate-500">
          <Loader2 className="mr-2 h-5 w-5 animate-spin text-indigo-600" />
          Loading time logs...
        </div>
      ) : (
        <>
          {/* Total Time Spent per Task */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Total Time Spent per Task
                </h2>
                <p className="text-xs text-slate-500">
                  Combined across {data?.pagination.total ?? 0} logged sessions
                </p>
              </div>
              <div className="inline-flex items-center gap-2 rounded-xl bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700">
                <Clock className="h-4 w-4" />
                Total: {formatHumanDuration(data?.summary.totalTrackedSeconds ?? 0)}
              </div>
            </div>

            {!data || data.summary.byTask.length === 0 ? (
              <p className="mt-4 text-sm text-slate-500">
                No time logs recorded yet. Start a timer on any task from the Dashboard.
              </p>
            ) : (
              <div className="mt-5 grid gap-3 sm:grid-cols-2">
                {data.summary.byTask.map((item) => {
                  const pct = Math.max(
                    6,
                    Math.round((item.totalTrackedSeconds / maxTaskSeconds) * 100)
                  );
                  return (
                    <div
                      key={item.taskId}
                      className="rounded-xl border border-slate-200/80 bg-slate-50/50 p-3.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-sm font-semibold text-slate-800">
                          {item.taskTitle}
                        </span>
                        <span className="font-mono-tabular shrink-0 text-sm font-bold text-slate-900">
                          {formatHumanDuration(item.totalTrackedSeconds)}
                        </span>
                      </div>
                      <div className="mt-2 flex items-center justify-between text-xs text-slate-500">
                        <StatusBadge status={item.taskStatus} />
                        <span>
                          {item.sessionsCount} {item.sessionsCount === 1 ? 'session' : 'sessions'}
                        </span>
                      </div>
                      <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                        <div
                          style={{ width: `${pct}%` }}
                          className="h-full rounded-full bg-indigo-500"
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Session History Table */}
          <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
            <div className="border-b border-slate-200 px-5 py-4 sm:px-6">
              <h2 className="text-base font-semibold text-slate-900">Session History</h2>
            </div>

            {!data || data.timeLogs.length === 0 ? (
              <div className="p-10 text-center text-sm text-slate-500">
                No time log entries match this filter.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="px-5 py-3">Task</th>
                      <th className="px-5 py-3">Started</th>
                      <th className="px-5 py-3">Ended</th>
                      <th className="px-5 py-3">Duration</th>
                      <th className="px-5 py-3">Notes</th>
                      <th className="px-5 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.timeLogs.map((log) => (
                      <tr
                        key={log.id}
                        className={log.isActive ? 'bg-emerald-50/40' : 'hover:bg-slate-50/70'}
                      >
                        <td className="px-5 py-3.5">
                          <div className="font-medium text-slate-900">{log.taskTitle}</div>
                          <div className="mt-1">
                            <StatusBadge status={log.taskStatus} />
                          </div>
                        </td>
                        <td className="whitespace-nowrap px-5 py-3.5 text-xs text-slate-600">
                          {formatDateTime(log.startTime)}
                        </td>
                        <td className="whitespace-nowrap px-5 py-3.5 text-xs text-slate-600">
                          {log.endTime ? (
                            formatDateTime(log.endTime)
                          ) : (
                            <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-700">
                              <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-500" />
                              Running
                            </span>
                          )}
                        </td>
                        <td className="whitespace-nowrap px-5 py-3.5 text-sm">
                          {log.isActive ? (
                            <ActiveLogDuration startTime={log.startTime} />
                          ) : (
                            <span className="font-mono-tabular font-semibold text-slate-800">
                              {formatHumanDuration(log.durationSeconds ?? 0)}
                            </span>
                          )}
                        </td>
                        <td className="max-w-xs truncate px-5 py-3.5 text-xs text-slate-600">
                          {log.notes || <span className="text-slate-400">—</span>}
                        </td>
                        <td className="whitespace-nowrap px-5 py-3.5 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            {log.isActive && (
                              <button
                                type="button"
                                onClick={() => void handleStop(log.id)}
                                className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-rose-700"
                              >
                                <Square className="h-3 w-3 fill-current" />
                                Stop
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                setEditingLog(log);
                                setShowModal(true);
                              }}
                              aria-label="Edit time log"
                              className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDelete(log.id)}
                              aria-label="Delete time log"
                              className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}

      {showModal && (
        <TimeLogModal
          tasks={tasks}
          existingLog={editingLog}
          onClose={() => setShowModal(false)}
          onSaved={loadData}
        />
      )}
    </div>
  );
}

'use client';

import React, { useState } from 'react';
import { Bell, Clock, Edit3, Play, Sparkles, Square, Trash2 } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { useElapsedSeconds } from '@/hooks/useElapsedTime';
import { formatClock, formatDateTime, formatHumanDuration } from '@/lib/format';
import type { Task, TaskStatus } from '@/types';
import { StatusBadge } from './StatusBadge';

interface TaskCardProps {
  task: Task;
  onStartTimer: (task: Task) => Promise<void>;
  onStopTimer: (task: Task) => Promise<void>;
  onStatusChange: (task: Task, status: TaskStatus) => Promise<void>;
  onEdit: (task: Task) => void;
  onDelete: (task: Task) => Promise<void>;
}

export function TaskCard({
  task,
  onStartTimer,
  onStopTimer,
  onStatusChange,
  onEdit,
  onDelete
}: TaskCardProps) {
  const { activeTimer } = useAuth();
  const isRunning = activeTimer?.taskId === task.id;
  const activeStartTime = isRunning ? activeTimer?.startTime : task.activeTimeLog?.startTime;
  const liveElapsed = useElapsedSeconds(activeStartTime);

  const [busyTimer, setBusyTimer] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  // Total time spent = completed sessions + current active session elapsed seconds
  const liveTotalSeconds = isRunning
    ? task.completedTrackedSeconds + liveElapsed
    : task.totalTrackedSeconds;

  async function handleTimerClick() {
    setBusyTimer(true);
    try {
      if (isRunning) {
        await onStopTimer(task);
      } else {
        await onStartTimer(task);
      }
    } finally {
      setBusyTimer(false);
    }
  }

  async function handleDelete() {
    setDeleting(true);
    try {
      await onDelete(task);
    } finally {
      setDeleting(false);
      setConfirmDelete(false);
    }
  }

  return (
    <article
      className={`rounded-2xl border bg-white p-5 transition ${
        isRunning
          ? 'border-emerald-300 ring-2 ring-emerald-500/15 shadow-sm'
          : 'border-slate-200 hover:border-slate-300 shadow-xs'
      }`}
    >
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={task.status} />
            {task.aiGenerated && (
              <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2 py-0.5 text-[11px] font-medium text-indigo-700 ring-1 ring-inset ring-indigo-200">
                <Sparkles className="h-3 w-3" />
                AI Structured
              </span>
            )}
            {task.reminderAt && task.status !== 'Completed' && (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-700 ring-1 ring-inset ring-amber-200">
                <Bell className="h-3 w-3" />
                {formatDateTime(task.reminderAt)}
              </span>
            )}
          </div>

          <h3
            className={`text-base font-semibold ${
              task.status === 'Completed' ? 'text-slate-500 line-through' : 'text-slate-900'
            }`}
          >
            {task.title}
          </h3>

          {task.description && (
            <p className="text-sm leading-relaxed text-slate-600">{task.description}</p>
          )}

          {task.rawInput && task.rawInput.toLowerCase() !== task.title.toLowerCase() && (
            <p className="text-xs text-slate-400">Prompt: &ldquo;{task.rawInput}&rdquo;</p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5 lg:shrink-0 lg:justify-end">
          <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5">
            <Clock className={`h-4 w-4 ${isRunning ? 'text-emerald-600' : 'text-slate-400'}`} />
            <div className="text-left">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                {isRunning ? 'Active / Total' : 'Total Tracked'}
              </p>
              <p className="font-mono-tabular text-xs font-bold text-slate-800">
                {isRunning
                  ? `${formatClock(liveElapsed)} · ${formatHumanDuration(liveTotalSeconds)}`
                  : formatHumanDuration(liveTotalSeconds)}
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={busyTimer}
            onClick={handleTimerClick}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold shadow-xs transition disabled:opacity-60 ${
              isRunning
                ? 'bg-rose-600 text-white hover:bg-rose-700'
                : 'bg-emerald-600 text-white hover:bg-emerald-700'
            }`}
          >
            {isRunning ? (
              <>
                <Square className="h-3.5 w-3.5 fill-current" />
                Stop
              </>
            ) : (
              <>
                <Play className="h-3.5 w-3.5 fill-current" />
                Start
              </>
            )}
          </button>

          <select
            aria-label={`Status for ${task.title}`}
            value={task.status}
            onChange={(e) => void onStatusChange(task, e.target.value as TaskStatus)}
            className="rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium text-slate-700 focus:border-indigo-500 focus:outline-none"
          >
            <option value="Pending">Pending</option>
            <option value="In Progress">In Progress</option>
            <option value="Completed">Completed</option>
          </select>

          <button
            type="button"
            onClick={() => onEdit(task)}
            aria-label={`Edit ${task.title}`}
            className="rounded-xl border border-slate-200 p-2 text-slate-500 transition hover:bg-slate-50 hover:text-slate-800"
          >
            <Edit3 className="h-4 w-4" />
          </button>

          {confirmDelete ? (
            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={deleting}
                onClick={() => void handleDelete()}
                className="rounded-lg bg-rose-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-rose-700"
              >
                {deleting ? '...' : 'Confirm'}
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="rounded-lg border border-slate-200 px-2 py-1.5 text-xs text-slate-600 hover:bg-slate-50"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              aria-label={`Delete ${task.title}`}
              className="rounded-xl border border-slate-200 p-2 text-slate-500 transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>
    </article>
  );
}

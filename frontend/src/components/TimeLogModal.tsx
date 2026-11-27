'use client';

import React, { useState } from 'react';
import { Loader2, X } from 'lucide-react';
import { timeLogsApi } from '@/lib/api';
import { fromDateTimeLocalValue, toDateTimeLocalValue } from '@/lib/format';
import type { Task, TimeLog } from '@/types';

interface TimeLogModalProps {
  tasks: Task[];
  existingLog?: TimeLog | null;
  onClose: () => void;
  onSaved: () => Promise<void> | void;
}

export function TimeLogModal({ tasks, existingLog, onClose, onSaved }: TimeLogModalProps) {
  const defaultEnd = new Date();
  const defaultStart = new Date(defaultEnd.getTime() - 30 * 60 * 1000);

  const [taskId, setTaskId] = useState(existingLog?.taskId || tasks[0]?.id || '');
  const [startLocal, setStartLocal] = useState(
    existingLog ? toDateTimeLocalValue(existingLog.startTime) : toDateTimeLocalValue(defaultStart.toISOString())
  );
  const [endLocal, setEndLocal] = useState(
    existingLog?.endTime
      ? toDateTimeLocalValue(existingLog.endTime)
      : toDateTimeLocalValue(defaultEnd.toISOString())
  );
  const [notes, setNotes] = useState(existingLog?.notes || '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const startIso = fromDateTimeLocalValue(startLocal);
    const endIso = existingLog?.isActive ? undefined : fromDateTimeLocalValue(endLocal);

    if (!startIso) {
      setError('Valid start time is required.');
      return;
    }
    if (!existingLog?.isActive && (!endIso || new Date(endIso) <= new Date(startIso))) {
      setError('End time must be after start time.');
      return;
    }

    setSaving(true);
    try {
      if (existingLog) {
        await timeLogsApi.update(existingLog.id, {
          startTime: startIso,
          ...(endIso ? { endTime: endIso } : {}),
          notes
        });
      } else {
        if (!taskId) {
          setError('Please select a task.');
          setSaving(false);
          return;
        }
        await timeLogsApi.createManual({
          taskId,
          startTime: startIso,
          endTime: endIso!,
          notes
        });
      }
      await onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save time log.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-xs">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="timelog-modal-title"
        className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl"
      >
        <div className="flex items-center justify-between">
          <h2 id="timelog-modal-title" className="text-lg font-semibold text-slate-900">
            {existingLog ? 'Edit Time Log' : 'Add Manual Time Entry'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {error && (
          <div className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          {!existingLog && (
            <div>
              <label htmlFor="log-task" className="block text-sm font-medium text-slate-700">
                Task
              </label>
              <select
                id="log-task"
                value={taskId}
                onChange={(e) => setTaskId(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
              >
                {tasks.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.title}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label htmlFor="log-start" className="block text-sm font-medium text-slate-700">
              Start Time
            </label>
            <input
              id="log-start"
              type="datetime-local"
              required
              value={startLocal}
              onChange={(e) => setStartLocal(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
            />
          </div>

          {!existingLog?.isActive && (
            <div>
              <label htmlFor="log-end" className="block text-sm font-medium text-slate-700">
                End Time
              </label>
              <input
                id="log-end"
                type="datetime-local"
                required
                value={endLocal}
                onChange={(e) => setEndLocal(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
              />
            </div>
          )}

          <div>
            <label htmlFor="log-notes" className="block text-sm font-medium text-slate-700">
              Session Notes
            </label>
            <textarea
              id="log-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="What did you accomplish in this session?"
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div className="flex justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
            >
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              {existingLog ? 'Update Log' : 'Add Entry'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

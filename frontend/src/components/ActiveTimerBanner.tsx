'use client';

import React, { useState } from 'react';
import { Square, Timer } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { useElapsedSeconds } from '@/hooks/useElapsedTime';
import { timeLogsApi } from '@/lib/api';
import { formatClock } from '@/lib/format';

export const TIMER_CHANGED_EVENT = 'taskpulse:timer-changed';

export function emitTimerChanged() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(TIMER_CHANGED_EVENT));
  }
}

export function ActiveTimerBanner() {
  const { activeTimer, setActiveTimer } = useAuth();
  const elapsed = useElapsedSeconds(activeTimer?.startTime);
  const [stopping, setStopping] = useState(false);

  if (!activeTimer) return null;

  async function handleStop() {
    if (!activeTimer || stopping) return;
    setStopping(true);
    try {
      await timeLogsApi.stop({ timeLogId: activeTimer.id });
      setActiveTimer(null);
      emitTimerChanged();
    } finally {
      setStopping(false);
    }
  }

  return (
    <div className="border-b border-emerald-200 bg-emerald-50/90 backdrop-blur">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <span className="relative flex h-2.5 w-2.5 shrink-0">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-500 opacity-75" />
            <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-emerald-600" />
          </span>
          <Timer className="h-4 w-4 shrink-0 text-emerald-700" />
          <div className="min-w-0">
            <span className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
              Tracking Now
            </span>
            <p className="truncate text-sm font-semibold text-slate-900">
              {activeTimer.taskTitle}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <span
            data-testid="global-timer-elapsed"
            className="font-mono-tabular rounded-lg bg-white px-3 py-1 text-sm font-bold text-emerald-700 ring-1 ring-emerald-200"
          >
            {formatClock(elapsed)}
          </span>
          <button
            type="button"
            disabled={stopping}
            onClick={handleStop}
            className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-rose-700 disabled:opacity-60"
          >
            <Square className="h-3.5 w-3.5 fill-current" />
            {stopping ? 'Stopping...' : 'Stop'}
          </button>
        </div>
      </div>
    </div>
  );
}

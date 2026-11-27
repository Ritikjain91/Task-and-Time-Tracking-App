'use client';

import React from 'react';
import { formatHumanDuration } from '@/lib/format';
import type { WeeklySummaryResponse } from '@/types';
import { StatusBadge } from './StatusBadge';

export function ProductivityCharts({ weekly }: { weekly: WeeklySummaryResponse }) {
  const maxSeconds = Math.max(...weekly.days.map((d) => d.totalTrackedSeconds), 1800);
  const maxTaskSeconds = Math.max(...weekly.topTasks.map((t) => t.weekTrackedSeconds), 1);

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      {/* 7-Day Focus Trend */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h3 className="text-base font-semibold text-slate-900">7-Day Focus Trend</h3>
            <p className="text-xs text-slate-500">
              {formatHumanDuration(weekly.totalWeekSeconds)} tracked across {weekly.totalSessions}{' '}
              sessions
            </p>
          </div>
          <span className="rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700">
            {weekly.totalCompletedInWeek} completed
          </span>
        </div>

        <div className="mt-6 flex h-44 items-end gap-2 sm:gap-3">
          {weekly.days.map((day, index) => {
            const pct = Math.round((day.totalTrackedSeconds / maxSeconds) * 100);
            const isToday = index === weekly.days.length - 1;
            return (
              <div
                key={day.date}
                className="group flex flex-1 flex-col items-center gap-2"
                title={`${day.date}: ${formatHumanDuration(day.totalTrackedSeconds)} (${day.sessionsCount} sessions)`}
              >
                <span className="font-mono-tabular text-[10px] font-medium text-slate-500 opacity-0 transition group-hover:opacity-100">
                  {formatHumanDuration(day.totalTrackedSeconds)}
                </span>
                <div className="flex h-32 w-full items-end rounded-lg bg-slate-100/80 p-1">
                  <div
                    style={{ height: `${day.totalTrackedSeconds > 0 ? Math.max(pct, 8) : 0}%` }}
                    className={`w-full rounded-md transition-all duration-300 ${
                      isToday
                        ? 'bg-indigo-600 group-hover:bg-indigo-700'
                        : 'bg-indigo-400/80 group-hover:bg-indigo-500'
                    }`}
                  />
                </div>
                <span
                  className={`text-xs font-medium ${
                    isToday ? 'font-semibold text-indigo-700' : 'text-slate-500'
                  }`}
                >
                  {isToday ? 'Today' : day.label}
                </span>
              </div>
            );
          })}
        </div>
      </section>

      {/* Top Tasks Breakdown */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
        <div>
          <h3 className="text-base font-semibold text-slate-900">Weekly Time by Task</h3>
          <p className="text-xs text-slate-500">Where your focus went over the last 7 days</p>
        </div>

        {weekly.topTasks.length === 0 ? (
          <div className="mt-8 flex h-32 items-center justify-center rounded-xl border border-dashed border-slate-200 text-sm text-slate-400">
            Start a timer on a task to see your weekly breakdown.
          </div>
        ) : (
          <div className="mt-5 space-y-3.5">
            {weekly.topTasks.map((item) => {
              const widthPct = Math.max(
                6,
                Math.round((item.weekTrackedSeconds / maxTaskSeconds) * 100)
              );
              return (
                <div key={item.taskId} className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="truncate font-medium text-slate-800">{item.title}</span>
                      <StatusBadge status={item.status} />
                    </div>
                    <span className="font-mono-tabular shrink-0 font-semibold text-slate-700">
                      {formatHumanDuration(item.weekTrackedSeconds)}
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      style={{ width: `${widthPct}%` }}
                      className="h-full rounded-full bg-emerald-500 transition-all duration-300"
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

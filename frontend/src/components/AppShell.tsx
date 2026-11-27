'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import React, { useEffect, useState } from 'react';
import {
  BarChart3,
  Bell,
  CheckSquare,
  Clock,
  History,
  Loader2,
  LogOut,
  X
} from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { tasksApi } from '@/lib/api';
import { formatDateTime, getBrowserTimeZone } from '@/lib/format';
import type { Task } from '@/types';
import { ActiveTimerBanner, TIMER_CHANGED_EVENT } from './ActiveTimerBanner';

const NAV_ITEMS = [
  { href: '/dashboard', label: 'Tasks & Timer', icon: CheckSquare },
  { href: '/time-logs', label: 'Time Logs', icon: History },
  { href: '/summary', label: 'Daily Summary', icon: BarChart3 }
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, loading, logout } = useAuth();
  const [dueReminders, setDueReminders] = useState<Task[]>([]);
  const [dismissedIds, setDismissedIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (!loading && !user) {
      router.replace('/login');
    }
  }, [loading, user, router]);

  useEffect(() => {
    if (!user) return;
    let active = true;

    async function checkReminders() {
      try {
        const { tasks } = await tasksApi.list({ tz: getBrowserTimeZone() });
        if (!active) return;
        const horizon = Date.now() + 60 * 60 * 1000; // due or within next 60 mins
        const upcoming = tasks.filter(
          (t) =>
            t.status !== 'Completed' &&
            t.reminderAt &&
            new Date(t.reminderAt).getTime() <= horizon
        );
        setDueReminders(upcoming);
      } catch {
        // Ignore reminder polling failures
      }
    }

    void checkReminders();
    const interval = window.setInterval(() => void checkReminders(), 60000);
    const onTimerChanged = () => void checkReminders();
    window.addEventListener(TIMER_CHANGED_EVENT, onTimerChanged);

    return () => {
      active = false;
      window.clearInterval(interval);
      window.removeEventListener(TIMER_CHANGED_EVENT, onTimerChanged);
    };
  }, [user]);

  if (loading || !user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <div className="flex items-center gap-2.5 text-sm font-medium text-slate-600">
          <Loader2 className="h-5 w-5 animate-spin text-indigo-600" />
          Loading your workspace...
        </div>
      </div>
    );
  }

  const visibleReminders = dueReminders.filter((r) => !dismissedIds.has(r.id));

  async function handleLogout() {
    await logout();
    router.push('/login');
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-6">
            <Link href="/dashboard" className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-white shadow-xs">
                <Clock className="h-4 w-4" />
              </span>
              <span className="text-lg font-bold tracking-tight text-slate-900">TaskPulse</span>
            </Link>

            <nav className="hidden items-center gap-1 md:flex" aria-label="Primary navigation">
              {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
                const isActive = pathname === href;
                return (
                  <Link
                    key={href}
                    href={href}
                    className={`inline-flex items-center gap-2 rounded-lg px-3 py-1.5 text-sm font-medium transition ${
                      isActive
                        ? 'bg-indigo-50 text-indigo-700'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    {label}
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="flex items-center gap-3">
            <div className="hidden text-right sm:block">
              <p className="text-sm font-medium text-slate-900">{user.name}</p>
              <p className="text-xs text-slate-500">{user.email}</p>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
            >
              <LogOut className="h-3.5 w-3.5" />
              Log out
            </button>
          </div>
        </div>

        {/* Mobile navigation */}
        <nav
          className="flex items-center gap-1 overflow-x-auto border-t border-slate-100 px-4 py-2 md:hidden"
          aria-label="Mobile navigation"
        >
          {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
            const isActive = pathname === href;
            return (
              <Link
                key={href}
                href={href}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                  isActive
                    ? 'bg-indigo-50 text-indigo-700'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {label}
              </Link>
            );
          })}
        </nav>

        <ActiveTimerBanner />
      </header>

      {visibleReminders.length > 0 && (
        <div className="border-b border-amber-200 bg-amber-50/90">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-2 text-xs text-amber-900 sm:px-6">
            <div className="flex items-center gap-2">
              <Bell className="h-4 w-4 shrink-0 text-amber-600" />
              <span>
                <strong>Reminder:</strong>{' '}
                {visibleReminders
                  .map(
                    (r) =>
                      `"${r.title}" (${
                        r.reminderAt && new Date(r.reminderAt).getTime() <= Date.now()
                          ? 'due now'
                          : `at ${formatDateTime(r.reminderAt!)}`
                      })`
                  )
                  .join(' • ')}
              </span>
            </div>
            <button
              type="button"
              onClick={() =>
                setDismissedIds(new Set(visibleReminders.map((r) => r.id)))
              }
              className="rounded p-1 text-amber-700 hover:bg-amber-100"
              aria-label="Dismiss reminders"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8">{children}</main>
    </div>
  );
}

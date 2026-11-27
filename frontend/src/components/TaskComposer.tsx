'use client';

import React, { useState } from 'react';
import { Bell, Loader2, Plus, Sparkles, Wand2 } from 'lucide-react';
import { tasksApi } from '@/lib/api';
import { fromDateTimeLocalValue } from '@/lib/format';
import type { Task, TaskStatus } from '@/types';

interface TaskComposerProps {
  onTaskCreated: (task: Task) => void;
}

const SAMPLE_PROMPTS = [
  'follow up with designer',
  'fix login token refresh bug',
  'prepare sprint demo slides'
];

export function TaskComposer({ onTaskCreated }: TaskComposerProps) {
  const [rawInput, setRawInput] = useState('');
  const [showDetails, setShowDetails] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [status, setStatus] = useState<TaskStatus>('Pending');
  const [reminderLocal, setReminderLocal] = useState('');
  const [aiSource, setAiSource] = useState<string | null>(null);
  const [enhancing, setEnhancing] = useState(false);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleEnhance(inputOverride?: string) {
    const text = (inputOverride ?? rawInput).trim();
    if (text.length < 2) {
      setError('Enter a short phrase like "follow up with designer" first.');
      return;
    }

    setError(null);
    setEnhancing(true);
    try {
      const suggestion = await tasksApi.enhance(text);
      setTitle(suggestion.title);
      setDescription(suggestion.description);
      setAiSource(suggestion.source);
      setShowDetails(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate AI suggestion.');
    } finally {
      setEnhancing(false);
    }
  }

  async function handleQuickAdd(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const trimmedRaw = rawInput.trim();
    const trimmedTitle = title.trim();

    if (!showDetails && trimmedRaw.length < 2) {
      setError('Please describe the task you want to create.');
      return;
    }
    if (showDetails && !trimmedTitle && !trimmedRaw) {
      setError('Task title is required.');
      return;
    }

    setCreating(true);
    try {
      const payload = showDetails
        ? {
            rawInput: trimmedRaw || undefined,
            title: trimmedTitle || trimmedRaw,
            description: description.trim(),
            status,
            aiGenerated: Boolean(aiSource),
            reminderAt: fromDateTimeLocalValue(reminderLocal)
          }
        : {
            rawInput: trimmedRaw,
            autoEnhance: true,
            status
          };

      const { task } = await tasksApi.create(payload);
      onTaskCreated(task);

      // Reset composer cleanly
      setRawInput('');
      setTitle('');
      setDescription('');
      setStatus('Pending');
      setReminderLocal('');
      setAiSource(null);
      setShowDetails(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create task.');
    } finally {
      setCreating(false);
    }
  }

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold text-slate-900">Quick Task Capture</h2>
          <p className="text-xs text-slate-500">
            Type naturally (e.g. &ldquo;follow up with designer&rdquo;) and let AI structure a clear title and description.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setShowDetails((prev) => !prev);
            setError(null);
          }}
          className="text-xs font-medium text-indigo-600 hover:text-indigo-700"
        >
          {showDetails ? 'Hide details' : 'Manual fields & reminder'}
        </button>
      </div>

      <form onSubmit={handleQuickAdd} className="mt-4 space-y-4">
        <div className="flex flex-col gap-2.5 sm:flex-row">
          <input
            type="text"
            value={rawInput}
            onChange={(e) => setRawInput(e.target.value)}
            placeholder='Describe your task in plain English, e.g. "follow up with designer"'
            aria-label="Natural language task input"
            className="flex-1 rounded-xl border border-slate-300 bg-slate-50/50 px-4 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          />

          <div className="flex gap-2">
            <button
              type="button"
              disabled={enhancing || creating}
              onClick={() => void handleEnhance()}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-2.5 text-sm font-medium text-indigo-700 transition hover:bg-indigo-100 disabled:opacity-60"
            >
              {enhancing ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Wand2 className="h-4 w-4" />
              )}
              AI Enhance
            </button>

            <button
              type="submit"
              disabled={creating || enhancing}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-indigo-700 disabled:opacity-60"
            >
              {creating ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Plus className="h-4 w-4" />
              )}
              {showDetails ? 'Save Task' : 'Smart Add'}
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="text-slate-400">Try:</span>
          {SAMPLE_PROMPTS.map((sample) => (
            <button
              key={sample}
              type="button"
              onClick={() => {
                setRawInput(sample);
                void handleEnhance(sample);
              }}
              className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-slate-600 transition hover:border-indigo-200 hover:bg-indigo-50 hover:text-indigo-700"
            >
              &ldquo;{sample}&rdquo;
            </button>
          ))}
        </div>

        {showDetails && (
          <div className="space-y-3 rounded-xl border border-indigo-100 bg-indigo-50/30 p-4">
            {aiSource && (
              <div className="flex items-center gap-1.5 text-xs font-medium text-indigo-700">
                <Sparkles className="h-3.5 w-3.5" />
                <span>
                  Structured suggestion ready ({aiSource === 'smart-parser' ? 'Smart NLP' : aiSource}) — edit anything before saving
                </span>
              </div>
            )}

            <div>
              <label htmlFor="composer-title" className="block text-xs font-medium text-slate-700">
                Task Title
              </label>
              <input
                id="composer-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Clear, actionable task title"
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>

            <div>
              <label
                htmlFor="composer-description"
                className="block text-xs font-medium text-slate-700"
              >
                Description
              </label>
              <textarea
                id="composer-description"
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Actionable context or steps..."
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="composer-status" className="block text-xs font-medium text-slate-700">
                  Initial Status
                </label>
                <select
                  id="composer-status"
                  value={status}
                  onChange={(e) => setStatus(e.target.value as TaskStatus)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
                >
                  <option value="Pending">Pending</option>
                  <option value="In Progress">In Progress</option>
                  <option value="Completed">Completed</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="composer-reminder"
                  className="flex items-center gap-1 text-xs font-medium text-slate-700"
                >
                  <Bell className="h-3.5 w-3.5 text-slate-400" />
                  Reminder (optional)
                </label>
                <input
                  id="composer-reminder"
                  type="datetime-local"
                  value={reminderLocal}
                  onChange={(e) => setReminderLocal(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
                />
              </div>
            </div>
          </div>
        )}

        {error && (
          <p role="alert" className="text-xs font-medium text-rose-600">
            {error}
          </p>
        )}
      </form>
    </section>
  );
}

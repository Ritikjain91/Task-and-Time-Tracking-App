import { z } from 'zod';

export const TASK_STATUSES = ['Pending', 'In Progress', 'Completed'] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];

export const taskIdParamSchema = z.object({
  id: z.string().uuid('Invalid task ID format')
});

export const enhanceTaskSchema = z.object({
  input: z.string().trim().min(2, 'Please enter a short description of your task').max(500)
});

export const listTasksQuerySchema = z.object({
  status: z.enum(TASK_STATUSES).optional(),
  search: z.string().trim().max(150).optional(),
  tz: z.string().trim().max(64).optional()
});

export const createTaskSchema = z
  .object({
    rawInput: z.string().trim().max(500).optional(),
    title: z.string().trim().min(1).max(200).optional(),
    description: z.string().trim().max(2000).optional().default(''),
    status: z.enum(TASK_STATUSES).optional().default('Pending'),
    autoEnhance: z.boolean().optional().default(false),
    aiGenerated: z.boolean().optional().default(false),
    reminderAt: z.string().datetime({ offset: true }).nullable().optional()
  })
  .refine((data) => Boolean(data.title || data.rawInput), {
    message: 'Either title or rawInput is required',
    path: ['title']
  });

export const updateTaskSchema = z
  .object({
    title: z.string().trim().min(1, 'Title cannot be empty').max(200).optional(),
    description: z.string().trim().max(2000).optional(),
    status: z.enum(TASK_STATUSES).optional(),
    reminderAt: z.string().datetime({ offset: true }).nullable().optional()
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided to update'
  });

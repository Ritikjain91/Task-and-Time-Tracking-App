import { z } from 'zod';

export const timeLogIdParamSchema = z.object({
  id: z.string().uuid('Invalid time log ID format')
});

export const startTimerSchema = z.object({
  taskId: z.string().uuid('Invalid task ID format'),
  notes: z.string().trim().max(500).optional().default('')
});

export const stopTimerSchema = z.object({
  timeLogId: z.string().uuid('Invalid time log ID format').optional(),
  taskId: z.string().uuid('Invalid task ID format').optional(),
  notes: z.string().trim().max(500).optional()
});

export const listTimeLogsQuerySchema = z.object({
  taskId: z.string().uuid('Invalid task ID format').optional(),
  from: z.string().datetime({ offset: true }).optional(),
  to: z.string().datetime({ offset: true }).optional(),
  limit: z.coerce.number().int().min(1).max(200).optional().default(50),
  offset: z.coerce.number().int().min(0).optional().default(0)
});

export const createManualTimeLogSchema = z
  .object({
    taskId: z.string().uuid('Invalid task ID format'),
    startTime: z.string().datetime({ offset: true }),
    endTime: z.string().datetime({ offset: true }),
    notes: z.string().trim().max(500).optional().default('')
  })
  .refine((data) => new Date(data.endTime).getTime() > new Date(data.startTime).getTime(), {
    message: 'End time must be after start time',
    path: ['endTime']
  });

export const updateTimeLogSchema = z
  .object({
    startTime: z.string().datetime({ offset: true }).optional(),
    endTime: z.string().datetime({ offset: true }).optional(),
    notes: z.string().trim().max(500).optional()
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided to update'
  });

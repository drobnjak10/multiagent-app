import { z } from 'zod';

export const TASK_STATUSES = ['todo', 'in_progress', 'done'] as const;
export const TASK_PRIORITIES = ['low', 'medium', 'high'] as const;

export const taskStatusSchema = z.enum(TASK_STATUSES);
export const taskPrioritySchema = z.enum(TASK_PRIORITIES);

export const TITLE_MAX = 200;
export const DESCRIPTION_MAX = 2000;

export const taskSchema = z.object({
  id: z.string(),
  title: z.string(),
  description: z.string(),
  status: taskStatusSchema,
  priority: taskPrioritySchema,
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const createTaskSchema = z.object({
  title: z.string().trim().min(1, 'Title is required').max(TITLE_MAX),
  description: z.string().trim().max(DESCRIPTION_MAX).default(''),
  status: taskStatusSchema.default('todo'),
  priority: taskPrioritySchema.default('medium'),
});

export const updateTaskSchema = z
  .object({
    title: z.string().trim().min(1, 'Title is required').max(TITLE_MAX),
    description: z.string().trim().max(DESCRIPTION_MAX),
    status: taskStatusSchema,
    priority: taskPrioritySchema,
  })
  .partial()
  .strict()
  .refine((value) => Object.keys(value).length > 0, {
    message: 'At least one field must be provided',
  });

export const SEARCH_MAX = 100;
export const PAGE_SIZE_DEFAULT = 10;
export const PAGE_SIZE_MAX = 100;

export const listTasksQuerySchema = z.object({
  status: taskStatusSchema.optional(),
  search: z
    .string()
    .trim()
    .max(SEARCH_MAX)
    .optional()
    .transform((s) => (s ? s : undefined)), // '' / '   ' -> no filter
  page: z.coerce.number<number>().int().min(1).default(1),
  limit: z.coerce.number<number>().int().min(1).max(PAGE_SIZE_MAX).default(PAGE_SIZE_DEFAULT),
});

export type TaskStatus = z.infer<typeof taskStatusSchema>;
export type TaskPriority = z.infer<typeof taskPrioritySchema>;
export type Task = z.infer<typeof taskSchema>;
/** What the client sends. Defaults are optional on input. */
export type CreateTaskInput = z.input<typeof createTaskSchema>;
/** What the server works with after parsing (defaults applied). */
export type CreateTaskData = z.output<typeof createTaskSchema>;
export type UpdateTaskInput = z.input<typeof updateTaskSchema>;

/** What the client sends for GET /api/tasks. */
export type ListTasksQuery = z.input<typeof listTasksQuerySchema>;
/** What the server works with after parsing (defaults applied). */
export type ListTasksParams = z.output<typeof listTasksQuerySchema>;

export interface TaskStats {
  total: number;
  byStatus: Record<TaskStatus, number>;
  byPriority: Record<TaskPriority, number>;
  /** Share of tasks with status `done`, 0–1. 0 when there are no tasks. */
  completionRate: number;
}

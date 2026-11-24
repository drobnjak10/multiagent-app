import type { CreateTaskInput, Task, TaskStats, UpdateTaskInput } from '@app/shared';
import { request } from './client';

export const tasksApi = {
  list: () => request<Task[]>('/tasks'),
  stats: () => request<TaskStats>('/tasks/stats'),
  create: (input: CreateTaskInput) =>
    request<Task>('/tasks', { method: 'POST', body: JSON.stringify(input) }),
  update: (id: string, input: UpdateTaskInput) =>
    request<Task>(`/tasks/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    }),
  remove: (id: string) => request<void>(`/tasks/${encodeURIComponent(id)}`, { method: 'DELETE' }),
};

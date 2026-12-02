import type {
  CreateTaskInput,
  ListTasksQuery,
  Task,
  TaskListResponse,
  TaskStats,
  UpdateTaskInput,
} from '@app/shared';
import { request } from './client';

function toSearchParams(query: ListTasksQuery): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === null || value === '') continue;
    params.set(key, String(value));
  }
  const qs = params.toString();
  return qs ? `?${qs}` : '';
}

export const tasksApi = {
  list: (query: ListTasksQuery = {}) => request<TaskListResponse>(`/tasks${toSearchParams(query)}`),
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

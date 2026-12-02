import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { CreateTaskInput, ListTasksQuery, UpdateTaskInput } from '@app/shared';
import { tasksApi } from '../api/tasks';

/** Query keys: everything task-related lives under ['tasks'] so one invalidation refreshes it all. */
export const taskKeys = {
  all: ['tasks'] as const,
  list: (query: ListTasksQuery) => [...taskKeys.all, 'list', query] as const,
  stats: () => [...taskKeys.all, 'stats'] as const,
};

export function useTasks(query: ListTasksQuery) {
  return useQuery({
    queryKey: taskKeys.list(query),
    queryFn: () => tasksApi.list(query),
    placeholderData: keepPreviousData,
  });
}

export function useTaskStats() {
  return useQuery({ queryKey: taskKeys.stats(), queryFn: tasksApi.stats });
}

function useInvalidateTasks() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: taskKeys.all });
}

export function useCreateTask() {
  const invalidate = useInvalidateTasks();
  return useMutation({
    mutationFn: (input: CreateTaskInput) => tasksApi.create(input),
    onSuccess: invalidate,
  });
}

export function useUpdateTask() {
  const invalidate = useInvalidateTasks();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: UpdateTaskInput }) =>
      tasksApi.update(id, input),
    onSuccess: invalidate,
  });
}

export function useDeleteTask() {
  const invalidate = useInvalidateTasks();
  return useMutation({
    mutationFn: (id: string) => tasksApi.remove(id),
    onSuccess: invalidate,
  });
}

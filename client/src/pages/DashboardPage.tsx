import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import { SEARCH_MAX, TASK_STATUSES, type Task, type TaskStatus } from '@app/shared';
import { Button } from '../components/Button';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { Modal } from '../components/Modal';
import { ErrorState, LoadingState } from '../components/QueryState';
import { StatsCards } from '../components/StatsCards';
import { Pagination } from '../components/Pagination';
import { TaskFilters } from '../components/TaskFilters';
import { TaskForm } from '../components/TaskForm';
import { TaskList } from '../components/TaskList';
import {
  useCreateTask,
  useDeleteTask,
  useTasks,
  useTaskStats,
  useUpdateTask,
} from '../hooks/useTasks';

type DialogState =
  { kind: 'create' } | { kind: 'edit'; task: Task } | { kind: 'delete'; task: Task } | null;

function parseStatus(value: string | null): TaskStatus | undefined {
  return TASK_STATUSES.find((s) => s === value);
}

function parsePage(value: string | null): number {
  if (value === null || !/^\d+$/.test(value)) return 1;
  const n = Number(value);
  return Number.isSafeInteger(n) && n >= 1 ? n : 1;
}

interface FilterState {
  status?: TaskStatus;
  search?: string;
  page?: number;
}

/** Builds URL params from filter state; defaults (All, empty search, page 1) are omitted. */
function buildParams({ status, search, page }: FilterState): URLSearchParams {
  const params = new URLSearchParams();
  if (status) params.set('status', status);
  if (search) params.set('search', search);
  if (page && page > 1) params.set('page', String(page));
  return params;
}

export function DashboardPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const status = parseStatus(searchParams.get('status'));
  const search = (searchParams.get('search') ?? '').slice(0, SEARCH_MAX);
  const page = parsePage(searchParams.get('page'));
  const filtersActive = status !== undefined || search.trim() !== '';
  const updateParams = (next: FilterState, replace: boolean) =>
    setSearchParams(buildParams(next), { replace });

  const tasks = useTasks({ status, search: search.trim() || undefined, page });

  // Only real data may trigger the clamp: placeholder data belongs to the previous query.
  const totalPages = tasks.data?.totalPages;
  const outOfRange =
    !!tasks.data &&
    !tasks.isPlaceholderData &&
    tasks.data.items.length === 0 &&
    page > tasks.data.totalPages;
  useEffect(() => {
    if (outOfRange && totalPages) {
      setSearchParams(buildParams({ status, search, page: totalPages }), { replace: true });
    }
  }, [outOfRange, totalPages, status, search, setSearchParams]);

  const stats = useTaskStats();
  const createTask = useCreateTask();
  const updateTask = useUpdateTask();
  const deleteTask = useDeleteTask();
  const [dialog, setDialog] = useState<DialogState>(null);

  const closeDialog = () => {
    setDialog(null);
    createTask.reset();
    updateTask.reset();
    deleteTask.reset();
  };

  return (
    <div className="space-y-8">
      <section aria-labelledby="overview-heading" className="space-y-3">
        <h1 id="overview-heading" className="text-2xl font-semibold">
          Dashboard
        </h1>
        {stats.isPending && <LoadingState label="Loading statistics…" />}
        {stats.isError && (
          <ErrorState message={`Could not load statistics: ${stats.error.message}`} />
        )}
        {stats.data && <StatsCards stats={stats.data} />}
      </section>

      <section aria-labelledby="tasks-heading" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="tasks-heading" className="text-xl font-semibold">
            Tasks
          </h2>
          <Button onClick={() => setDialog({ kind: 'create' })}>+ New task</Button>
        </div>
        <TaskFilters
          active={filtersActive}
          status={status}
          search={search}
          onStatusChange={(next) => updateParams({ status: next, search }, false)}
          onSearchChange={(next) => updateParams({ status, search: next }, true)}
          onClear={() => updateParams({}, false)}
        />
        {tasks.isPending && <LoadingState label="Loading tasks…" />}
        {tasks.isError && <ErrorState message={`Could not load tasks: ${tasks.error.message}`} />}
        {tasks.data && (
          <TaskList
            tasks={tasks.data.items}
            emptyMessage={filtersActive ? 'No tasks match your filters.' : undefined}
            onEdit={(task) => setDialog({ kind: 'edit', task })}
            onDelete={(task) => setDialog({ kind: 'delete', task })}
          />
        )}
        {tasks.data && (
          <Pagination
            page={tasks.data.page}
            totalPages={tasks.data.totalPages}
            onPageChange={(next) => updateParams({ status, search, page: next }, false)}
          />
        )}
      </section>

      {dialog?.kind === 'create' && (
        <Modal title="New task" onClose={closeDialog}>
          <TaskForm
            submitLabel="Create task"
            isSubmitting={createTask.isPending}
            serverError={createTask.error?.message}
            onSubmit={(data) => createTask.mutate(data, { onSuccess: closeDialog })}
            onCancel={closeDialog}
          />
        </Modal>
      )}

      {dialog?.kind === 'edit' && (
        <Modal title="Edit task" onClose={closeDialog}>
          <TaskForm
            initial={dialog.task}
            submitLabel="Save changes"
            isSubmitting={updateTask.isPending}
            serverError={updateTask.error?.message}
            onSubmit={(input) =>
              updateTask.mutate({ id: dialog.task.id, input }, { onSuccess: closeDialog })
            }
            onCancel={closeDialog}
          />
        </Modal>
      )}

      {dialog?.kind === 'delete' && (
        <ConfirmDialog
          title="Delete task?"
          message={`"${dialog.task.title}" will be permanently deleted.`}
          confirmLabel="Delete"
          isPending={deleteTask.isPending}
          error={deleteTask.error?.message}
          onConfirm={() => deleteTask.mutate(dialog.task.id, { onSuccess: closeDialog })}
          onCancel={closeDialog}
        />
      )}
    </div>
  );
}

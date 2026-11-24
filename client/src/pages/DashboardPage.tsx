import { useState } from 'react';
import type { Task } from '@app/shared';
import { Button } from '../components/Button';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { Modal } from '../components/Modal';
import { ErrorState, LoadingState } from '../components/QueryState';
import { StatsCards } from '../components/StatsCards';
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

export function DashboardPage() {
  const tasks = useTasks();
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
        {tasks.isPending && <LoadingState label="Loading tasks…" />}
        {tasks.isError && <ErrorState message={`Could not load tasks: ${tasks.error.message}`} />}
        {tasks.data && (
          <TaskList
            tasks={tasks.data}
            onEdit={(task) => setDialog({ kind: 'edit', task })}
            onDelete={(task) => setDialog({ kind: 'delete', task })}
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

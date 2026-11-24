import { useId } from 'react';
import type { Task } from '@app/shared';
import { formatDate } from '../lib/labels';
import { PriorityBadge, StatusBadge } from './Badges';
import { Button } from './Button';

interface TaskCardProps {
  task: Task;
  onEdit: (task: Task) => void;
  onDelete: (task: Task) => void;
}

export function TaskCard({ task, onEdit, onDelete }: TaskCardProps) {
  const titleId = useId();
  return (
    <article
      aria-labelledby={titleId}
      className="flex w-full flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
    >
      <div className="flex items-start justify-between gap-3">
        <h3 id={titleId} className="font-medium break-words text-slate-900">
          {task.title}
        </h3>
        <PriorityBadge priority={task.priority} />
      </div>
      {task.description && <p className="text-sm break-words text-slate-600">{task.description}</p>}
      <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-1">
        <StatusBadge status={task.status} />
        <div className="flex gap-1">
          <Button
            variant="ghost"
            size="sm"
            aria-label={`Edit ${task.title}`}
            onClick={() => onEdit(task)}
          >
            Edit
          </Button>
          <Button
            variant="ghost"
            size="sm"
            aria-label={`Delete ${task.title}`}
            onClick={() => onDelete(task)}
          >
            Delete
          </Button>
        </div>
      </div>
      <p className="text-xs text-slate-400">
        Updated <time dateTime={task.updatedAt}>{formatDate(task.updatedAt)}</time>
      </p>
    </article>
  );
}

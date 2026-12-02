import type { TaskPriority, TaskStatus } from '@app/shared';
import { PRIORITY_LABELS, STATUS_LABELS } from '../lib/labels';

const statusStyles: Record<TaskStatus, string> = {
  todo: 'bg-slate-100 text-slate-700',
  in_progress: 'bg-amber-100 text-amber-800',
  done: 'bg-emerald-100 text-emerald-800',
};

const priorityStyles: Record<TaskPriority, string> = {
  low: 'text-slate-500 ring-slate-200',
  medium: 'text-sky-700 ring-sky-200',
  high: 'text-rose-700 ring-rose-200',
};

export function StatusBadge({ status }: { status: TaskStatus }) {
  return (
    <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${statusStyles[status]}`}>
      {STATUS_LABELS[status]}
    </span>
  );
}

export function PriorityBadge({ priority }: { priority: TaskPriority }) {
  return (
    <span
      className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${priorityStyles[priority]}`}
    >
      {PRIORITY_LABELS[priority]} priority
    </span>
  );
}

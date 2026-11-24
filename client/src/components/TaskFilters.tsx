import { SEARCH_MAX, TASK_STATUSES, type TaskStatus } from '@app/shared';
import { STATUS_LABELS } from '../lib/labels';
import { Button } from './Button';

interface TaskFiltersProps {
  /** Whether any filter is applied; decided by the page so there is one definition. */
  active: boolean;
  status: TaskStatus | undefined;
  search: string;
  onStatusChange: (status: TaskStatus | undefined) => void;
  onSearchChange: (search: string) => void;
  onClear: () => void;
}

const controlClass =
  'mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm shadow-sm focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200 focus:outline-none';

export function TaskFilters({
  active,
  status,
  search,
  onStatusChange,
  onSearchChange,
  onClear,
}: TaskFiltersProps) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
      <div className="sm:w-48">
        <label htmlFor="task-filter-status" className="block text-sm font-medium text-slate-700">
          Filter by status
        </label>
        <select
          id="task-filter-status"
          className={controlClass}
          value={status ?? ''}
          onChange={(e) =>
            onStatusChange(e.target.value === '' ? undefined : (e.target.value as TaskStatus))
          }
        >
          <option value="">All</option>
          {TASK_STATUSES.map((s) => (
            <option key={s} value={s}>
              {STATUS_LABELS[s]}
            </option>
          ))}
        </select>
      </div>
      <div className="min-w-0 flex-1">
        <label htmlFor="task-filter-search" className="block text-sm font-medium text-slate-700">
          Search tasks
        </label>
        <input
          id="task-filter-search"
          type="search"
          className={controlClass}
          value={search}
          maxLength={SEARCH_MAX}
          placeholder="Search by title"
          onChange={(e) => onSearchChange(e.target.value)}
        />
      </div>
      {active && (
        <Button variant="secondary" onClick={onClear}>
          Clear filters
        </Button>
      )}
    </div>
  );
}

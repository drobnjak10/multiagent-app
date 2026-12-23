import { useId, useState, type FormEvent } from 'react';
import {
  createTaskSchema,
  DESCRIPTION_MAX,
  TASK_PRIORITIES,
  TASK_STATUSES,
  TITLE_MAX,
  type CreateTaskData,
  type Task,
  type TaskPriority,
  type TaskStatus,
} from '@app/shared';
import { PRIORITY_LABELS, STATUS_LABELS } from '../lib/labels';
import { Button } from './Button';

interface FormValues {
  title: string;
  description: string;
  status: TaskStatus;
  priority: TaskPriority;
}

type FieldErrors = Partial<Record<keyof FormValues, string>>;

export interface TaskFormProps {
  initial?: Task;
  submitLabel: string;
  isSubmitting: boolean;
  serverError?: string;
  onSubmit: (data: CreateTaskData) => void;
  onCancel: () => void;
}

const inputClass =
  'mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm shadow-sm focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200 focus:outline-none';

export function TaskForm({
  initial,
  submitLabel,
  isSubmitting,
  serverError,
  onSubmit,
  onCancel,
}: TaskFormProps) {
  const ids = { title: useId(), description: useId(), status: useId(), priority: useId() };
  const [values, setValues] = useState<FormValues>({
    title: initial?.title ?? '',
    description: initial?.description ?? '',
    status: initial?.status ?? 'todo',
    priority: initial?.priority ?? 'medium',
  });
  const [errors, setErrors] = useState<FieldErrors>({});

  const set = <K extends keyof FormValues>(key: K, value: FormValues[K]) =>
    setValues((current) => ({ ...current, [key]: value }));

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    // Same schema the server uses, so client and server validation cannot drift apart.
    const result = createTaskSchema.safeParse(values);
    if (!result.success) {
      const fieldErrors: FieldErrors = {};
      for (const issue of result.error.issues) {
        const key = issue.path[0] as keyof FormValues;
        fieldErrors[key] ??= issue.message;
      }
      setErrors(fieldErrors);
      return;
    }
    setErrors({});
    onSubmit(result.data);
  };

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-4">
      <div>
        <label htmlFor={ids.title} className="block text-sm font-medium text-slate-700">
          Title
        </label>
        <input
          id={ids.title}
          className={inputClass}
          value={values.title}
          maxLength={TITLE_MAX}
          autoFocus
          aria-invalid={Boolean(errors.title)}
          aria-describedby={errors.title ? `${ids.title}-error` : undefined}
          onChange={(e) => set('title', e.target.value)}
        />
        {errors.title && (
          <p id={`${ids.title}-error`} className="mt-1 text-sm text-rose-600">
            {errors.title}
          </p>
        )}
      </div>

      <div>
        <label htmlFor={ids.description} className="block text-sm font-medium text-slate-700">
          Description
        </label>
        <textarea
          id={ids.description}
          className={inputClass}
          rows={3}
          value={values.description}
          maxLength={DESCRIPTION_MAX}
          onChange={(e) => set('description', e.target.value)}
        />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor={ids.status} className="block text-sm font-medium text-slate-700">
            Status
          </label>
          <select
            id={ids.status}
            className={inputClass}
            value={values.status}
            onChange={(e) => set('status', e.target.value as TaskStatus)}
          >
            {TASK_STATUSES.map((s) => (
              <option key={s} value={s}>
                {STATUS_LABELS[s]}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor={ids.priority} className="block text-sm font-medium text-slate-700">
            Priority
          </label>
          <select
            id={ids.priority}
            className={inputClass}
            value={values.priority}
            onChange={(e) => set('priority', e.target.value as TaskPriority)}
          >
            {TASK_PRIORITIES.map((p) => (
              <option key={p} value={p}>
                {PRIORITY_LABELS[p]}
              </option>
            ))}
          </select>
        </div>
      </div>

      {serverError && (
        <p role="alert" className="text-sm text-rose-600">
          {serverError}
        </p>
      )}

      <div className="flex justify-end gap-2 pt-2">
        <Button variant="secondary" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? 'Saving…' : submitLabel}
        </Button>
      </div>
    </form>
  );
}

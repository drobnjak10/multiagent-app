import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { makeTask } from '../test/fakeApi';
import { TaskForm } from './TaskForm';

function setup(props: Partial<Parameters<typeof TaskForm>[0]> = {}) {
  const onSubmit = vi.fn();
  const onCancel = vi.fn();
  render(
    <TaskForm
      submitLabel="Save"
      isSubmitting={false}
      onSubmit={onSubmit}
      onCancel={onCancel}
      {...props}
    />,
  );
  return { onSubmit, onCancel, user: userEvent.setup() };
}

describe('TaskForm', () => {
  it('shows a validation error and does not submit an empty title', async () => {
    const { onSubmit, user } = setup();
    await user.type(screen.getByLabelText('Title'), '   ');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(screen.getByText('Title is required')).toBeInTheDocument();
    expect(screen.getByLabelText('Title')).toHaveAttribute('aria-invalid', 'true');
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('submits parsed values with defaults and trimming', async () => {
    const { onSubmit, user } = setup();
    await user.type(screen.getByLabelText('Title'), '  Ship it  ');
    await user.selectOptions(screen.getByLabelText('Priority'), 'high');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(onSubmit).toHaveBeenCalledWith({
      title: 'Ship it',
      description: '',
      status: 'todo',
      priority: 'high',
    });
  });

  it('prefills values when editing', () => {
    setup({ initial: makeTask({ title: 'Existing', status: 'done' }) });
    expect(screen.getByLabelText('Title')).toHaveValue('Existing');
    expect(screen.getByLabelText('Status')).toHaveValue('done');
  });

  it('shows server errors and disables submit while saving', () => {
    setup({ serverError: 'Server exploded', isSubmitting: true });
    expect(screen.getByRole('alert')).toHaveTextContent('Server exploded');
    expect(screen.getByRole('button', { name: 'Saving…' })).toBeDisabled();
  });

  it('calls onCancel', async () => {
    const { onCancel, user } = setup();
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onCancel).toHaveBeenCalled();
  });
});

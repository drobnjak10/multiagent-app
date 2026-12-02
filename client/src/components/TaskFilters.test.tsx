import { screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { SEARCH_MAX } from '@app/shared';
import { renderWithProviders } from '../test/render';
import { TaskFilters } from './TaskFilters';

function setup(props: Partial<React.ComponentProps<typeof TaskFilters>> = {}) {
  const handlers = {
    onStatusChange: vi.fn(),
    onSearchChange: vi.fn(),
    onClear: vi.fn(),
  };
  const result = renderWithProviders(
    <TaskFilters status={undefined} search="" active={false} {...handlers} {...props} />,
  );
  return { ...result, ...handlers };
}

describe('TaskFilters', () => {
  it('AC10: offers All plus every status label', () => {
    setup();
    const options = screen.getByLabelText('Filter by status').querySelectorAll('option');
    expect([...options].map((o) => o.textContent)).toEqual(['All', 'To do', 'In progress', 'Done']);
    expect(screen.getByLabelText('Filter by status')).toHaveValue('');
  });

  it('AC10: selecting a status calls onStatusChange with the value; All gives undefined', async () => {
    const { user, onStatusChange } = setup({ status: 'done' });
    expect(screen.getByLabelText('Filter by status')).toHaveValue('done');
    await user.selectOptions(screen.getByLabelText('Filter by status'), 'in_progress');
    expect(onStatusChange).toHaveBeenLastCalledWith('in_progress');
    await user.selectOptions(screen.getByLabelText('Filter by status'), 'All');
    expect(onStatusChange).toHaveBeenLastCalledWith(undefined);
  });

  it('AC11: typing calls onSearchChange per keystroke', async () => {
    const { user, onSearchChange } = setup();
    await user.type(screen.getByLabelText('Search tasks'), 'ab');
    expect(onSearchChange).toHaveBeenCalledTimes(2);
    expect(onSearchChange).toHaveBeenLastCalledWith('b');
  });

  it('AC11: shows the controlled search value and limits its length', () => {
    setup({ search: 'dash' });
    const input = screen.getByLabelText('Search tasks');
    expect(input).toHaveValue('dash');
    expect(input).toHaveAttribute('maxlength', String(SEARCH_MAX));
  });

  it('AC16: Clear filters is hidden when active is false, even with a search value', () => {
    setup({ search: '   ', active: false });
    expect(screen.queryByRole('button', { name: 'Clear filters' })).not.toBeInTheDocument();
  });

  it('AC16: Clear filters is hidden when nothing is active', () => {
    setup();
    expect(screen.queryByRole('button', { name: 'Clear filters' })).not.toBeInTheDocument();
  });

  it.each([
    ['status', { status: 'todo' as const, active: true }],
    ['search', { search: 'x', active: true }],
  ])('AC16: Clear filters appears when %s is active and calls onClear', async (_n, props) => {
    const { user, onClear } = setup(props);
    await user.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(onClear).toHaveBeenCalledTimes(1);
  });
});

import { screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { renderWithProviders } from '../test/render';
import { Pagination } from './Pagination';

function setup(page: number, totalPages: number) {
  const onPageChange = vi.fn();
  const result = renderWithProviders(
    <Pagination page={page} totalPages={totalPages} onPageChange={onPageChange} />,
  );
  return { ...result, onPageChange };
}

describe('Pagination', () => {
  it.each([1, 0])('AC13: renders nothing when totalPages is %i', (total) => {
    setup(1, total);
    expect(screen.queryByRole('navigation', { name: 'Pagination' })).not.toBeInTheDocument();
  });

  it('AC12: first page disables Previous and enables Next', async () => {
    const { user, onPageChange } = setup(1, 3);
    expect(screen.getByText('Page 1 of 3')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Previous' })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Previous' }));
    expect(onPageChange).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Next' }));
    expect(onPageChange).toHaveBeenCalledWith(2);
  });

  it('AC12: middle page enables both and navigates by one', async () => {
    const { user, onPageChange } = setup(2, 3);
    await user.click(screen.getByRole('button', { name: 'Previous' }));
    expect(onPageChange).toHaveBeenLastCalledWith(1);
    await user.click(screen.getByRole('button', { name: 'Next' }));
    expect(onPageChange).toHaveBeenLastCalledWith(3);
  });

  it('AC12: last page disables Next', async () => {
    const { user, onPageChange } = setup(3, 3);
    expect(screen.getByText('Page 3 of 3')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Next' }));
    expect(onPageChange).not.toHaveBeenCalled();
  });

  it('AC12: page beyond the end disables Next but Previous still works', () => {
    setup(5, 2);
    expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Previous' })).toBeEnabled();
  });
});

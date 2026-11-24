import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { installFakeApi, makeTask } from '../test/fakeApi';
import { renderApp } from '../test/render';

const seed = [
  makeTask({ id: 'a', title: 'Alpha', status: 'todo', priority: 'high' }),
  makeTask({ id: 'b', title: 'Beta', status: 'done', priority: 'low' }),
];

const statValue = (label: string) =>
  within(screen.getByLabelText('Task statistics')).getByText(label).nextElementSibling?.textContent;

describe('DashboardPage', () => {
  it('shows statistics and the task list', async () => {
    installFakeApi(seed);
    renderApp();
    expect(await screen.findByRole('heading', { name: 'Alpha' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Beta' })).toBeInTheDocument();
    expect(statValue('Total tasks')).toBe('2');
    expect(statValue('Completion')).toBe('50%');
  });

  it('shows an empty state', async () => {
    installFakeApi([]);
    renderApp();
    expect(await screen.findByText(/No tasks yet/)).toBeInTheDocument();
  });

  it('creates a task and refreshes list and stats', async () => {
    installFakeApi(seed);
    const { user } = renderApp();
    await screen.findByRole('heading', { name: 'Alpha' });

    await user.click(screen.getByRole('button', { name: '+ New task' }));
    const dialog = screen.getByRole('dialog', { name: 'New task' });
    await user.type(within(dialog).getByLabelText('Title'), 'Gamma');
    await user.click(within(dialog).getByRole('button', { name: 'Create task' }));

    expect(await screen.findByRole('heading', { name: 'Gamma' })).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await waitFor(() => expect(statValue('Total tasks')).toBe('3'));
  });

  it('edits a task', async () => {
    installFakeApi(seed);
    const { user } = renderApp();
    await user.click(await screen.findByRole('button', { name: 'Edit Alpha' }));
    const dialog = screen.getByRole('dialog', { name: 'Edit task' });
    const title = within(dialog).getByLabelText('Title');
    await user.clear(title);
    await user.type(title, 'Alpha v2');
    await user.selectOptions(within(dialog).getByLabelText('Status'), 'done');
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));

    expect(await screen.findByRole('heading', { name: 'Alpha v2' })).toBeInTheDocument();
    await waitFor(() => expect(statValue('Done')).toBe('2'));
  });

  it('deletes a task after confirmation', async () => {
    installFakeApi(seed);
    const { user } = renderApp();
    await user.click(await screen.findByRole('button', { name: 'Delete Beta' }));
    const dialog = screen.getByRole('dialog', { name: 'Delete task?' });
    expect(dialog).toHaveTextContent('"Beta" will be permanently deleted.');
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    await waitFor(() =>
      expect(screen.queryByRole('heading', { name: 'Beta' })).not.toBeInTheDocument(),
    );
    expect(screen.getByRole('heading', { name: 'Alpha' })).toBeInTheDocument();
  });

  it('closes a dialog with Escape without saving', async () => {
    const { fetchMock } = installFakeApi(seed);
    const { user } = renderApp();
    await user.click(await screen.findByRole('button', { name: '+ New task' }));
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'POST')).toBe(false);
  });

  it('shows a server error inside the dialog', async () => {
    const { fetchMock } = installFakeApi(seed);
    const { user } = renderApp();
    await user.click(await screen.findByRole('button', { name: 'Edit Alpha' }));
    fetchMock.mockImplementationOnce(
      async () =>
        new Response(
          JSON.stringify({ error: { code: 'NOT_FOUND', message: 'Task a not found' } }),
          { status: 404 },
        ),
    );
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Task a not found');
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('shows an error when tasks cannot be loaded', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('down', { status: 500 })),
    );
    renderApp();
    expect(await screen.findByText(/Could not load tasks/)).toBeInTheDocument();
  });
});

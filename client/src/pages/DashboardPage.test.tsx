import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useLocation, useNavigate } from 'react-router';
import { AppRoutes } from '../App';
import { installFakeApi, makeTask } from '../test/fakeApi';
import { renderApp, renderWithProviders } from '../test/render';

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

// ---- Filtering, search and pagination (AC10-AC18) ----

function Probe() {
  const location = useLocation();
  const navigate = useNavigate();
  return (
    <>
      <output aria-label="url">{location.pathname + location.search}</output>
      <button onClick={() => navigate(-1)}>history back</button>
    </>
  );
}

function renderWithUrl(route = '/') {
  return renderWithProviders(
    <>
      <AppRoutes />
      <Probe />
    </>,
    { route },
  );
}

const url = () => screen.getByLabelText('url').textContent;

/** n tasks, newest first by index (Task 01 is newest). Distinct createdAt keeps order stable. */
function makeMany(
  n: number,
  overrides: (i: number) => Partial<Parameters<typeof makeTask>[0]> = () => ({}),
) {
  return Array.from({ length: n }, (_, k) => {
    const i = k + 1;
    const label = String(i).padStart(2, '0');
    return makeTask({
      id: `m-${label}`,
      title: `Task ${label}`,
      createdAt: new Date(Date.UTC(2026, 10, 1, 12, 0, 0) - i * 3600_000).toISOString(),
      ...overrides(i),
    });
  });
}

const requestUrls = (fetchMock: ReturnType<typeof installFakeApi>['fetchMock']) =>
  fetchMock.mock.calls.map(([u]) => String(u)).filter((u) => u.startsWith('/api/tasks?'));

const taskHeadings = () =>
  within(screen.getByRole('list', { name: 'Tasks' }))
    .getAllByRole('heading')
    .map((h) => h.textContent);

const mixed = [
  makeTask({ id: 'a', title: 'Alpha', status: 'todo', createdAt: '2026-11-01T09:00:00.000Z' }),
  makeTask({ id: 'b', title: 'Beta', status: 'done', createdAt: '2026-11-01T08:00:00.000Z' }),
  makeTask({ id: 'c', title: 'Gamma', status: 'done', createdAt: '2026-11-01T07:00:00.000Z' }),
  makeTask({
    id: 'd',
    title: 'Dashboard polish',
    status: 'in_progress',
    createdAt: '2026-11-01T06:00:00.000Z',
  }),
];

describe('DashboardPage filtering, search and pagination', () => {
  it('AC10: choosing Done shows only done tasks, updates the URL and sends status=done', async () => {
    const { fetchMock } = installFakeApi(mixed);
    const { user } = renderWithUrl();
    await screen.findByRole('heading', { name: 'Alpha' });

    await user.selectOptions(screen.getByLabelText('Filter by status'), 'done');

    await waitFor(() => expect(taskHeadings()).toEqual(['Beta', 'Gamma']));
    expect(url()).toBe('/?status=done');
    expect(requestUrls(fetchMock)).toContainEqual(expect.stringContaining('status=done'));
    expect(requestUrls(fetchMock)[0]).not.toContain('status=');
  });

  it('AC10: choosing All again removes status from the URL and request', async () => {
    const { fetchMock } = installFakeApi(mixed);
    const { user } = renderWithUrl('/?status=done');
    await waitFor(() => expect(taskHeadings()).toEqual(['Beta', 'Gamma']));
    await user.selectOptions(screen.getByLabelText('Filter by status'), 'All');
    await waitFor(() => expect(taskHeadings()).toHaveLength(4));
    expect(url()).toBe('/');
    expect(requestUrls(fetchMock).at(-1)).not.toContain('status=');
  });

  it('AC11: typing in search filters by title (case-insensitive) and sends search=', async () => {
    const { fetchMock } = installFakeApi(mixed);
    const { user } = renderWithUrl();
    await screen.findByRole('heading', { name: 'Alpha' });

    await user.type(screen.getByLabelText('Search tasks'), 'DASH');

    await waitFor(() => expect(taskHeadings()).toEqual(['Dashboard polish']));
    expect(url()).toBe('/?search=DASH');
    expect(requestUrls(fetchMock)).toContainEqual(expect.stringContaining('search=DASH'));
  });

  it('AC11: rapid typing ends with the final query shown and in the URL', async () => {
    installFakeApi(mixed);
    const { user } = renderWithUrl();
    await screen.findByRole('heading', { name: 'Alpha' });
    const input = screen.getByLabelText('Search tasks');
    await user.type(input, 'gamma');
    expect(input).toHaveValue('gamma');
    await waitFor(() => expect(taskHeadings()).toEqual(['Gamma']));
    expect(url()).toBe('/?search=gamma');
  });

  it('AC11: search typing does not add history entries (replace)', async () => {
    installFakeApi(mixed);
    const { user } = renderWithUrl();
    await screen.findByRole('heading', { name: 'Alpha' });
    await user.type(screen.getByLabelText('Search tasks'), 'abc');
    await user.click(screen.getByRole('button', { name: 'history back' }));
    // Only one entry exists, so Back is a no-op: the search is still there.
    expect(url()).toBe('/?search=abc');
  });

  it('AC11: whitespace-only search is not sent as a filter and shows everything', async () => {
    const { fetchMock } = installFakeApi(mixed);
    const { user } = renderWithUrl();
    await screen.findByRole('heading', { name: 'Alpha' });
    await user.type(screen.getByLabelText('Search tasks'), '   ');
    await waitFor(() => expect(taskHeadings()).toHaveLength(4));
    expect(requestUrls(fetchMock).every((u) => !u.includes('search='))).toBe(true);
    expect(screen.queryByRole('button', { name: 'Clear filters' })).not.toBeInTheDocument();
  });

  it('AC12: with 12 tasks shows Page 1 of 2, pages forward and back', async () => {
    const { fetchMock } = installFakeApi(makeMany(12));
    const { user } = renderWithUrl();
    await screen.findByRole('heading', { name: 'Task 01' });
    const nav = screen.getByRole('navigation', { name: 'Pagination' });
    expect(within(nav).getByText('Page 1 of 2')).toBeInTheDocument();
    expect(taskHeadings()).toHaveLength(10);
    expect(within(nav).getByRole('button', { name: 'Previous' })).toBeDisabled();
    expect(within(nav).getByRole('button', { name: 'Next' })).toBeEnabled();

    await user.click(within(nav).getByRole('button', { name: 'Next' }));
    await waitFor(() => expect(taskHeadings()).toEqual(['Task 11', 'Task 12']));
    expect(url()).toBe('/?page=2');
    expect(within(nav).getByText('Page 2 of 2')).toBeInTheDocument();
    expect(within(nav).getByRole('button', { name: 'Next' })).toBeDisabled();
    expect(within(nav).getByRole('button', { name: 'Previous' })).toBeEnabled();
    expect(requestUrls(fetchMock)).toContainEqual(expect.stringContaining('page=2'));

    await user.click(within(nav).getByRole('button', { name: 'Previous' }));
    await waitFor(() => expect(taskHeadings()).toHaveLength(10));
    expect(url()).toBe('/');
    expect(screen.getByText('Page 1 of 2')).toBeInTheDocument();
  });

  it('AC12: browser Back after paging returns to page 1', async () => {
    installFakeApi(makeMany(12));
    const { user } = renderWithUrl();
    await screen.findByRole('heading', { name: 'Task 01' });
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await waitFor(() => expect(url()).toBe('/?page=2'));
    await user.click(screen.getByRole('button', { name: 'history back' }));
    await waitFor(() => expect(url()).toBe('/'));
    await waitFor(() => expect(taskHeadings()).toHaveLength(10));
    expect(screen.getByText('Page 1 of 2')).toBeInTheDocument();
  });

  it('AC13: exactly 10 tasks renders no pagination nav', async () => {
    installFakeApi(makeMany(10));
    renderWithUrl();
    await screen.findByRole('heading', { name: 'Task 01' });
    expect(screen.queryByRole('navigation', { name: 'Pagination' })).not.toBeInTheDocument();
  });

  it('AC13: 11 tasks renders the nav (boundary)', async () => {
    installFakeApi(makeMany(11));
    renderWithUrl();
    await screen.findByRole('heading', { name: 'Task 01' });
    expect(screen.getByText('Page 1 of 2')).toBeInTheDocument();
  });

  it('AC13: a filter that leaves 10 or fewer results hides the nav', async () => {
    installFakeApi(makeMany(12, (i) => ({ status: i <= 3 ? 'done' : 'todo' })));
    const { user } = renderWithUrl();
    await screen.findByRole('navigation', { name: 'Pagination' });
    await user.selectOptions(screen.getByLabelText('Filter by status'), 'done');
    await waitFor(() => expect(taskHeadings()).toHaveLength(3));
    expect(screen.queryByRole('navigation', { name: 'Pagination' })).not.toBeInTheDocument();
  });

  it('AC14: changing status on page 2 resets to page 1', async () => {
    installFakeApi(makeMany(25, (i) => ({ status: i % 2 ? 'done' : 'todo' })));
    const { user } = renderWithUrl('/?page=2');
    await screen.findByText('Page 2 of 3');
    await user.selectOptions(screen.getByLabelText('Filter by status'), 'done');
    await waitFor(() => expect(url()).toBe('/?status=done'));
    expect(await screen.findByText('Page 1 of 2')).toBeInTheDocument();
  });

  it('AC14: typing search on page 2 resets to page 1', async () => {
    installFakeApi(makeMany(25));
    const { user } = renderWithUrl('/?page=2');
    await screen.findByText('Page 2 of 3');
    await user.type(screen.getByLabelText('Search tasks'), 'Task 1');
    await waitFor(() => expect(url()).toBe('/?search=Task+1'));
    expect(url()).not.toContain('page=');
  });

  it('AC14: changing status keeps the search and vice versa', async () => {
    installFakeApi(makeMany(5, (i) => ({ status: i <= 2 ? 'done' : 'todo' })));
    const { user } = renderWithUrl('/?search=task');
    await screen.findByRole('heading', { name: 'Task 01' });
    await user.selectOptions(screen.getByLabelText('Filter by status'), 'done');
    await waitFor(() => expect(url()).toBe('/?status=done&search=task'));
    await user.type(screen.getByLabelText('Search tasks'), 's');
    await waitFor(() => expect(url()).toBe('/?status=done&search=tasks'));
  });

  it('AC15: seeds controls and the request from the URL on first load', async () => {
    const { fetchMock } = installFakeApi(mixed);
    renderWithUrl('/?status=in_progress&search=dash&page=1');
    expect(await screen.findByRole('heading', { name: 'Dashboard polish' })).toBeInTheDocument();
    expect(screen.getByLabelText('Filter by status')).toHaveValue('in_progress');
    expect(screen.getByLabelText('Search tasks')).toHaveValue('dash');
    expect(taskHeadings()).toEqual(['Dashboard polish']);
    const first = requestUrls(fetchMock)[0]!;
    expect(first).toContain('status=in_progress');
    expect(first).toContain('search=dash');
  });

  it('AC15: filter and page in the URL on first load are applied together', async () => {
    installFakeApi(makeMany(25, (i) => ({ status: i <= 12 ? 'done' : 'todo' })));
    renderWithUrl('/?status=done&page=2');
    expect(await screen.findByText('Page 2 of 2')).toBeInTheDocument();
    expect(taskHeadings()).toEqual(['Task 11', 'Task 12']);
    expect(screen.getByLabelText('Filter by status')).toHaveValue('done');
  });

  it('AC15: invalid URL values behave like the default view with no error', async () => {
    const { fetchMock } = installFakeApi(mixed);
    renderWithUrl('/?status=bogus&page=abc');
    expect(await screen.findByRole('heading', { name: 'Alpha' })).toBeInTheDocument();
    expect(screen.getByLabelText('Filter by status')).toHaveValue('');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.queryByText(/Could not load/)).not.toBeInTheDocument();
    const first = requestUrls(fetchMock)[0]!;
    expect(first).not.toContain('status=');
    expect(first).not.toContain('bogus');
    expect(first).not.toContain('abc');
  });

  it.each(['0', '-1', '1.5', ''])('AC15: page=%j in the URL is treated as page 1', async (bad) => {
    installFakeApi(makeMany(12));
    renderWithUrl(`/?page=${bad}`);
    expect(await screen.findByText('Page 1 of 2')).toBeInTheDocument();
    expect(taskHeadings()[0]).toBe('Task 01');
  });

  it('AC16: no matches shows the filtered empty text; Clear filters restores the list', async () => {
    installFakeApi(mixed);
    const { user } = renderWithUrl();
    await screen.findByRole('heading', { name: 'Alpha' });
    expect(screen.queryByRole('button', { name: 'Clear filters' })).not.toBeInTheDocument();

    await user.type(screen.getByLabelText('Search tasks'), 'zzz-nothing');
    expect(await screen.findByText('No tasks match your filters.')).toBeInTheDocument();
    expect(screen.queryByText(/No tasks yet/)).not.toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: 'Pagination' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(await screen.findByRole('heading', { name: 'Alpha' })).toBeInTheDocument();
    expect(taskHeadings()).toHaveLength(4);
    expect(url()).toBe('/');
    expect(screen.getByLabelText('Search tasks')).toHaveValue('');
    expect(screen.getByLabelText('Filter by status')).toHaveValue('');
    expect(screen.queryByRole('button', { name: 'Clear filters' })).not.toBeInTheDocument();
  });

  it('AC16: status filter with no matching tasks shows the filtered empty text', async () => {
    installFakeApi([makeTask({ id: 'a', title: 'Alpha', status: 'todo' })]);
    renderWithUrl('/?status=done');
    expect(await screen.findByText('No tasks match your filters.')).toBeInTheDocument();
  });

  it('AC16: no tasks and no filters still shows "No tasks yet"', async () => {
    installFakeApi([]);
    renderWithUrl();
    expect(await screen.findByText(/No tasks yet/)).toBeInTheDocument();
    expect(screen.queryByText('No tasks match your filters.')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Clear filters' })).not.toBeInTheDocument();
  });

  it('AC17: stats stay global while filters are active', async () => {
    installFakeApi(mixed);
    const { user } = renderWithUrl('/?status=done');
    await waitFor(() => expect(taskHeadings()).toEqual(['Beta', 'Gamma']));
    expect(statValue('Total tasks')).toBe('4');
    await user.type(screen.getByLabelText('Search tasks'), 'gamma');
    await waitFor(() => expect(taskHeadings()).toEqual(['Gamma']));
    expect(statValue('Total tasks')).toBe('4');
    expect(statValue('Done')).toBe('2');
  });

  it('AC17: creating a task while filtered refreshes the stats', async () => {
    installFakeApi(mixed);
    const { user } = renderWithUrl('/?status=done');
    await waitFor(() => expect(taskHeadings()).toEqual(['Beta', 'Gamma']));
    await user.click(screen.getByRole('button', { name: '+ New task' }));
    const dialog = screen.getByRole('dialog', { name: 'New task' });
    await user.type(within(dialog).getByLabelText('Title'), 'Delta');
    await user.click(within(dialog).getByRole('button', { name: 'Create task' }));
    await waitFor(() => expect(statValue('Total tasks')).toBe('5'));
  });

  it('AC18: deleting the only task on the last page moves to the previous page', async () => {
    installFakeApi(makeMany(11));
    const { user } = renderWithUrl('/?page=2');
    await screen.findByRole('heading', { name: 'Task 11' });
    expect(taskHeadings()).toEqual(['Task 11']);

    await user.click(screen.getByRole('button', { name: 'Delete Task 11' }));
    await user.click(
      within(screen.getByRole('dialog', { name: 'Delete task?' })).getByRole('button', {
        name: 'Delete',
      }),
    );

    await waitFor(() => expect(url()).toBe('/'));
    await waitFor(() => expect(taskHeadings()).toHaveLength(10));
    expect(screen.getByRole('heading', { name: 'Task 10' })).toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: 'Pagination' })).not.toBeInTheDocument();
    expect(screen.queryByText('No tasks match your filters.')).not.toBeInTheDocument();
  });

  it('AC18: a page beyond the end in the URL is clamped to the last page', async () => {
    installFakeApi(makeMany(12));
    renderWithUrl('/?page=99');
    expect(await screen.findByText('Page 2 of 2')).toBeInTheDocument();
    await waitFor(() => expect(url()).toBe('/?page=2'));
    expect(taskHeadings()).toEqual(['Task 11', 'Task 12']);
  });

  it('AC18: clamping keeps the active filters', async () => {
    installFakeApi(makeMany(30, (i) => ({ status: i <= 11 ? 'done' : 'todo' })));
    renderWithUrl('/?status=done&page=9');
    await waitFor(() => expect(url()).toBe('/?status=done&page=2'));
    expect(await screen.findByText('Page 2 of 2')).toBeInTheDocument();
  });

  it('AC18: an out-of-range page with filters matching nothing ends on page 1 with the empty text', async () => {
    installFakeApi(makeMany(3));
    renderWithUrl('/?search=nomatch&page=4');
    expect(await screen.findByText('No tasks match your filters.')).toBeInTheDocument();
    await waitFor(() => expect(url()).toBe('/?search=nomatch'));
  });

  it('does not clamp the URL page from placeholder data of the previous query', async () => {
    const { fetchMock } = installFakeApi(makeMany(12));
    const fake = fetchMock.getMockImplementation()!;
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => (release = resolve));
    fetchMock.mockImplementation(async (input, init) => {
      if (String(input).includes('page=2')) await gate;
      return fake(input, init);
    });

    function GoToPageTwo() {
      const navigate = useNavigate();
      return <button onClick={() => navigate('/?page=2')}>go page 2</button>;
    }
    const { user } = renderWithProviders(
      <>
        <AppRoutes />
        <Probe />
        <GoToPageTwo />
      </>,
      { route: '/?search=nomatch' },
    );
    // The previous query resolves to no items with totalPages 1 (page 2 > 1 if misread as real data).
    expect(await screen.findByText('No tasks match your filters.')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'go page 2' }));
    await waitFor(() =>
      expect(requestUrls(fetchMock).some((u) => u.includes('page=2'))).toBe(true),
    );
    await new Promise((r) => setTimeout(r, 50));
    expect(url()).toBe('/?page=2');

    release();
    expect(await screen.findByText('Page 2 of 2')).toBeInTheDocument();
    expect(url()).toBe('/?page=2');
  });
});

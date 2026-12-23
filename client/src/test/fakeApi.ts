import { vi } from 'vitest';
import { TASK_PRIORITIES, TASK_STATUSES, type Task, type TaskStats } from '@app/shared';

/** Small in-memory stand-in for the Express API, installed as global fetch. */
export function makeTask(overrides: Partial<Task> = {}): Task {
  return {
    id: 't1',
    title: 'Write tests',
    description: 'Cover the dashboard',
    status: 'todo',
    priority: 'medium',
    createdAt: '2026-11-01T09:00:00.000Z',
    updatedAt: '2026-11-01T09:00:00.000Z',
    ...overrides,
  };
}

function json(body: unknown, status = 200) {
  return new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function computeStats(tasks: Task[]): TaskStats {
  const byStatus = Object.fromEntries(TASK_STATUSES.map((s) => [s, 0])) as TaskStats['byStatus'];
  const byPriority = Object.fromEntries(
    TASK_PRIORITIES.map((p) => [p, 0]),
  ) as TaskStats['byPriority'];
  for (const t of tasks) {
    byStatus[t.status] += 1;
    byPriority[t.priority] += 1;
  }
  return {
    total: tasks.length,
    byStatus,
    byPriority,
    completionRate: tasks.length ? Math.round((byStatus.done / tasks.length) * 100) / 100 : 0,
  };
}

/** Mirrors the server: filter, search (title, trimmed, case-insensitive), sort, then page. */
function listTasks(all: Task[], url: URL) {
  const status = url.searchParams.get('status');
  const search = (url.searchParams.get('search') ?? '').trim().toLowerCase();
  const page = Number(url.searchParams.get('page') ?? 1);
  const limit = Number(url.searchParams.get('limit') ?? 10);
  const matches = all
    .filter((t) => !status || t.status === status)
    .filter((t) => !search || t.title.toLowerCase().includes(search))
    .sort((a, b) =>
      a.createdAt !== b.createdAt
        ? a.createdAt < b.createdAt
          ? 1
          : -1
        : a.id < b.id
          ? 1
          : a.id > b.id
            ? -1
            : 0,
    );
  const offset = (page - 1) * limit;
  return {
    items: matches.slice(offset, offset + limit),
    total: matches.length,
    page,
    limit,
    totalPages: Math.max(1, Math.ceil(matches.length / limit)),
  };
}

export function installFakeApi(initial: Task[] = []) {
  const state = { tasks: [...initial], nextId: 1 };
  const notFound = () => json({ error: { code: 'NOT_FOUND', message: 'Task not found' } }, 404);

  const fetchMock = vi.fn(async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const url = new URL(String(input), 'http://localhost');
    const method = (init.method ?? 'GET').toUpperCase();
    const body = init.body ? JSON.parse(String(init.body)) : undefined;
    const id = url.pathname.match(/^\/api\/tasks\/([^/]+)$/)?.[1];

    if (method === 'GET' && url.pathname === '/api/tasks') return json(listTasks(state.tasks, url));
    if (method === 'GET' && url.pathname === '/api/tasks/stats')
      return json(computeStats(state.tasks));
    if (method === 'POST' && url.pathname === '/api/tasks') {
      const now = new Date().toISOString();
      const task: Task = makeTask({
        ...body,
        id: `new-${state.nextId++}`,
        createdAt: now,
        updatedAt: now,
      });
      state.tasks.unshift(task);
      return json(task, 201);
    }
    if (id && method === 'PATCH') {
      const index = state.tasks.findIndex((t) => t.id === id);
      if (index === -1) return notFound();
      const updated = { ...state.tasks[index]!, ...body, updatedAt: new Date().toISOString() };
      state.tasks[index] = updated;
      return json(updated);
    }
    if (id && method === 'DELETE') {
      const before = state.tasks.length;
      state.tasks = state.tasks.filter((t) => t.id !== id);
      return state.tasks.length < before ? json(undefined, 204) : notFound();
    }
    return notFound();
  });

  vi.stubGlobal('fetch', fetchMock);
  return { state, fetchMock };
}

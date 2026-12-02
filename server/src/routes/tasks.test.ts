import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { InMemoryTaskRepository } from '../repositories/inMemoryTaskRepository.js';
import { createSeedTasks } from '../repositories/seed.js';

let app: ReturnType<typeof createApp>;

beforeEach(() => {
  app = createApp({ repository: new InMemoryTaskRepository({ initial: createSeedTasks() }) });
});

describe('GET /api/tasks', () => {
  it('lists all seed tasks newest first', async () => {
    const res = await request(app).get('/api/tasks');
    expect(res.status).toBe(200);
    expect(res.body.items).toHaveLength(10);
    expect(res.body.total).toBe(12);
    expect(res.body.items[0].id).toBe('seed-12');
  });
});

const ids = (body: { items: Array<{ id: string }> }) => body.items.map((t) => t.id);
const seedIds = (nums: number[]) => nums.map((n) => `seed-${String(n).padStart(2, '0')}`);
const paths = (body: { error: { details: Array<{ path: string }> } }) =>
  body.error.details.map((d) => d.path);

describe('GET /api/tasks list query', () => {
  it('AC1: returns the default first page envelope', async () => {
    const res = await request(app).get('/api/tasks');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ total: 12, page: 1, limit: 10, totalPages: 2 });
    expect(res.body.items).toHaveLength(10);
    expect(res.body.items[0].id).toBe('seed-12');
    expect(res.body.items[9].id).toBe('seed-03');
  });

  it('AC2: page=2 returns the remaining tasks', async () => {
    const res = await request(app).get('/api/tasks?page=2');
    expect(res.status).toBe(200);
    expect(ids(res.body)).toEqual(['seed-02', 'seed-01']);
    expect(res.body.page).toBe(2);
  });

  it('AC2: limit=5&page=3 returns the last two with totalPages 3', async () => {
    const res = await request(app).get('/api/tasks?limit=5&page=3');
    expect(ids(res.body)).toEqual(['seed-02', 'seed-01']);
    expect(res.body).toMatchObject({ total: 12, page: 3, limit: 5, totalPages: 3 });
  });

  it('AC2: no id appears on two pages and all 12 are covered (limit=5)', async () => {
    const all: string[] = [];
    for (const page of [1, 2, 3]) {
      const res = await request(app).get(`/api/tasks?limit=5&page=${page}`);
      all.push(...ids(res.body));
    }
    expect(all).toHaveLength(12);
    expect(new Set(all).size).toBe(12);
    expect(all).toEqual(seedIds([12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1]));
  });

  it('AC3: status=done returns done tasks newest first', async () => {
    const res = await request(app).get('/api/tasks?status=done');
    expect(ids(res.body)).toEqual(['seed-03', 'seed-02', 'seed-01']);
    expect(res.body.total).toBe(3);
  });

  it('AC3: status=todo has total 6', async () => {
    const res = await request(app).get('/api/tasks?status=todo');
    expect(res.body.total).toBe(6);
    expect(res.body.items).toHaveLength(6);
  });

  it('AC3: status=in_progress returns seed-06..04', async () => {
    const res = await request(app).get('/api/tasks?status=in_progress');
    expect(ids(res.body)).toEqual(['seed-06', 'seed-05', 'seed-04']);
  });

  it('AC4: search is case-insensitive', async () => {
    const res = await request(app).get('/api/tasks?search=ADD');
    expect(ids(res.body)).toEqual(['seed-07', 'seed-04']);
    expect(res.body.total).toBe(2);
  });

  it('AC4: search is trimmed', async () => {
    const res = await request(app).get('/api/tasks?search=%20%20task%20');
    expect(ids(res.body)).toEqual(['seed-04', 'seed-02']);
    expect(res.body.total).toBe(2);
  });

  it('AC4: empty search returns everything', async () => {
    const res = await request(app).get('/api/tasks?search=');
    expect(res.status).toBe(200);
    expect(res.body.total).toBe(12);
  });

  it('AC4: whitespace-only search returns everything', async () => {
    const res = await request(app).get('/api/tasks?search=%20%20%20');
    expect(res.status).toBe(200);
    expect(res.body.total).toBe(12);
  });

  it('AC5: status and search combine', async () => {
    const res = await request(app).get('/api/tasks?status=todo&search=add');
    expect(ids(res.body)).toEqual(['seed-07']);
    expect(res.body.total).toBe(1);
    expect(res.body.items[0].title).toBe('Add Playwright smoke test');
  });

  it('AC5: status + search + page totals reflect the filters', async () => {
    const res = await request(app).get('/api/tasks?status=todo&limit=4&page=2');
    expect(ids(res.body)).toEqual(['seed-08', 'seed-07']);
    expect(res.body).toMatchObject({ total: 6, totalPages: 2, page: 2, limit: 4 });
  });

  it('AC6: no matches gives an empty envelope', async () => {
    const res = await request(app).get('/api/tasks?search=zzzz-nothing');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ items: [], total: 0, totalPages: 1, page: 1 });
  });

  it('AC7: page beyond the end returns 200 with no items', async () => {
    const res = await request(app).get('/api/tasks?page=3');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ items: [], total: 12, totalPages: 2, page: 3 });
  });

  it('AC7: huge page is still 200 and empty', async () => {
    const res = await request(app).get('/api/tasks?page=999999999');
    expect(res.status).toBe(200);
    expect(res.body.items).toEqual([]);
    expect(res.body.total).toBe(12);
  });

  it.each([
    ['status=blocked', 'status'],
    ['status=todo&status=done', 'status'],
    ['status=DONE', 'status'],
    ['status=', 'status'],
    ['page=0', 'page'],
    ['page=-1', 'page'],
    ['page=1.5', 'page'],
    ['page=abc', 'page'],
    ['limit=0', 'limit'],
    ['limit=101', 'limit'],
    ['limit=1000', 'limit'],
    ['limit=abc', 'limit'],
    ['limit=2.5', 'limit'],
    [`search=${'x'.repeat(101)}`, 'search'],
  ])('AC8: rejects ?%s with 400 naming %s', async (query, field) => {
    const res = await request(app).get(`/api/tasks?${query}`);
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(paths(res.body)).toContain(field);
  });

  it('AC8: search of exactly 100 characters is accepted', async () => {
    const res = await request(app).get(`/api/tasks?search=${'x'.repeat(100)}`);
    expect(res.status).toBe(200);
    expect(res.body.total).toBe(0);
  });

  it('AC8: padded 100-char search is trimmed before the length check', async () => {
    const res = await request(app).get(`/api/tasks?search=%20${'x'.repeat(100)}%20`);
    expect(res.status).toBe(200);
  });

  it('edge: limit=100 (max) is accepted', async () => {
    const res = await request(app).get('/api/tasks?limit=100');
    expect(res.status).toBe(200);
    expect(res.body.items).toHaveLength(12);
    expect(res.body).toMatchObject({ limit: 100, totalPages: 1 });
  });

  it('edge: limit=1 pages one task at a time', async () => {
    const res = await request(app).get('/api/tasks?limit=1&page=12');
    expect(ids(res.body)).toEqual(['seed-01']);
    expect(res.body.totalPages).toBe(12);
  });

  it('edge: search does not match descriptions', async () => {
    // "Counts by status" only appears in seed-04's description.
    const res = await request(app).get('/api/tasks?search=counts%20by');
    expect(res.body).toMatchObject({ items: [], total: 0 });
  });

  it('edge: search is a literal substring, not a regex or wildcard', async () => {
    for (const q of ['.*', '%25', '(']) {
      const res = await request(app).get(`/api/tasks?search=${encodeURIComponent(q)}`);
      expect(res.status).toBe(200);
      expect(res.body.total).toBe(0);
    }
  });

  it('edge: unknown query keys are ignored', async () => {
    const res = await request(app).get('/api/tasks?foo=bar&sort=asc');
    expect(res.status).toBe(200);
    expect(res.body.total).toBe(12);
  });

  it('edge: numeric strings with whitespace or exponent forms', async () => {
    expect((await request(app).get('/api/tasks?page=2.0')).status).toBe(200);
    expect((await request(app).get('/api/tasks?page=1e0')).status).toBe(200);
  });

  it('edge: empty page and limit values are rejected, not silently defaulted', async () => {
    // z.coerce.number() turns '' into 0, which violates min(1).
    expect((await request(app).get('/api/tasks?page=')).status).toBe(400);
    expect((await request(app).get('/api/tasks?limit=')).status).toBe(400);
  });
});

describe('GET /api/tasks/stats', () => {
  it('returns statistics for the seed data', async () => {
    const res = await request(app).get('/api/tasks/stats');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      total: 12,
      byStatus: { todo: 6, in_progress: 3, done: 3 },
      byPriority: { low: 3, medium: 5, high: 4 },
      completionRate: 0.25,
    });
  });
});

describe('GET /api/tasks/:id', () => {
  it('returns a task', async () => {
    const res = await request(app).get('/api/tasks/seed-01');
    expect(res.status).toBe(200);
    expect(res.body.title).toBe('Set up CI pipeline');
  });

  it('returns 404 for an unknown id', async () => {
    const res = await request(app).get('/api/tasks/missing');
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });
});

describe('POST /api/tasks', () => {
  it('creates a task with defaults and trimmed title', async () => {
    const res = await request(app).post('/api/tasks').send({ title: '  New task  ' });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      title: 'New task',
      description: '',
      status: 'todo',
      priority: 'medium',
    });
    expect(typeof res.body.id).toBe('string');

    const list = await request(app).get('/api/tasks');
    expect(list.body.total).toBe(13);
  });

  it('AC9: a created task is items[0] and total becomes 13', async () => {
    const created = await request(app).post('/api/tasks').send({ title: 'Brand new' });
    const list = await request(app).get('/api/tasks');
    expect(list.body.items[0].id).toBe(created.body.id);
    expect(list.body.total).toBe(13);
    expect(list.body.totalPages).toBe(2);
  });

  it('AC9: a created task is found by search and status filter', async () => {
    await request(app).post('/api/tasks').send({ title: 'Zebra quest', status: 'done' });
    const res = await request(app).get('/api/tasks?status=done&search=zebra');
    expect(res.body.total).toBe(1);
  });

  it('AC9: stats stay global and ignore query params', async () => {
    const plain = await request(app).get('/api/tasks/stats');
    const filtered = await request(app).get(
      '/api/tasks/stats?status=done&search=zzz&page=5&limit=1',
    );
    expect(filtered.status).toBe(200);
    expect(filtered.body).toEqual(plain.body);
    expect(filtered.body.total).toBe(12);
  });

  it('AC9: stats reflect a deletion while the list total drops too', async () => {
    await request(app).delete('/api/tasks/seed-12');
    expect((await request(app).get('/api/tasks/stats')).body.total).toBe(11);
    expect((await request(app).get('/api/tasks')).body.total).toBe(11);
  });

  it.each([
    [{}, 'title'],
    [{ title: '   ' }, 'title'],
    [{ title: 'x'.repeat(201) }, 'title'],
    [{ title: 'ok', status: 'blocked' }, 'status'],
    [{ title: 'ok', priority: 'urgent' }, 'priority'],
  ])('rejects invalid body %j', async (body, field) => {
    const res = await request(app).post('/api/tasks').send(body);
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.details.map((d: { path: string }) => d.path)).toContain(field);
  });

  it('rejects malformed JSON', async () => {
    const res = await request(app)
      .post('/api/tasks')
      .set('Content-Type', 'application/json')
      .send('{"title":');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('BAD_REQUEST');
  });
});

describe('PATCH /api/tasks/:id', () => {
  it('updates selected fields only', async () => {
    const res = await request(app).patch('/api/tasks/seed-07').send({ status: 'done' });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      id: 'seed-07',
      status: 'done',
      title: 'Add Playwright smoke test',
    });
  });

  it('rejects an empty body', async () => {
    const res = await request(app).patch('/api/tasks/seed-07').send({});
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('rejects unknown fields', async () => {
    const res = await request(app).patch('/api/tasks/seed-07').send({ id: 'hijack' });
    expect(res.status).toBe(400);
  });

  it('returns 404 for an unknown id', async () => {
    const res = await request(app).patch('/api/tasks/missing').send({ title: 'x' });
    expect(res.status).toBe(404);
  });
});

describe('DELETE /api/tasks/:id', () => {
  it('deletes a task', async () => {
    const res = await request(app).delete('/api/tasks/seed-01');
    expect(res.status).toBe(204);
    expect((await request(app).get('/api/tasks/seed-01')).status).toBe(404);
  });

  it('returns 404 for an unknown id', async () => {
    expect((await request(app).delete('/api/tasks/missing')).status).toBe(404);
  });
});

describe('unknown routes', () => {
  it('return a JSON 404', async () => {
    const res = await request(app).get('/api/nope');
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });
});

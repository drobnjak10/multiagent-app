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
    expect(res.body).toHaveLength(12);
    expect(res.body[0].id).toBe('seed-12');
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
    expect(list.body).toHaveLength(13);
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

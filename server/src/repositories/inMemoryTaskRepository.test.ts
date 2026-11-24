import { describe, expect, it } from 'vitest';
import { InMemoryTaskRepository } from './inMemoryTaskRepository.js';
import { createSeedTasks } from './seed.js';

function clock(start = '2026-11-24T10:00:00.000Z') {
  let t = new Date(start).getTime();
  return () => new Date((t += 1000));
}

const newTask = { title: 'A', description: '', status: 'todo', priority: 'low' } as const;

describe('InMemoryTaskRepository', () => {
  it('creates tasks with id and timestamps', async () => {
    const repo = new InMemoryTaskRepository({ now: clock(), generateId: () => 'id-1' });
    const task = await repo.create(newTask);
    expect(task).toMatchObject({ ...newTask, id: 'id-1' });
    expect(task.createdAt).toBe(task.updatedAt);
  });

  it('returns tasks newest first', async () => {
    const repo = new InMemoryTaskRepository({ now: clock() });
    const first = await repo.create({ ...newTask, title: 'first' });
    const second = await repo.create({ ...newTask, title: 'second' });
    expect((await repo.findAll()).map((t) => t.id)).toEqual([second.id, first.id]);
  });

  it('returns copies so callers cannot mutate stored state', async () => {
    const repo = new InMemoryTaskRepository({ initial: createSeedTasks() });
    const [task] = await repo.findAll();
    task!.title = 'mutated';
    expect((await repo.findById(task!.id))?.title).not.toBe('mutated');
  });

  it('updates fields and bumps updatedAt', async () => {
    const repo = new InMemoryTaskRepository({ now: clock() });
    const task = await repo.create(newTask);
    const updated = await repo.update(task.id, { status: 'done' });
    expect(updated?.status).toBe('done');
    expect(updated?.createdAt).toBe(task.createdAt);
    expect(updated!.updatedAt > task.updatedAt).toBe(true);
  });

  it('returns undefined / false for unknown ids', async () => {
    const repo = new InMemoryTaskRepository();
    expect(await repo.findById('nope')).toBeUndefined();
    expect(await repo.update('nope', { title: 'x' })).toBeUndefined();
    expect(await repo.delete('nope')).toBe(false);
  });

  it('deletes tasks', async () => {
    const repo = new InMemoryTaskRepository();
    const task = await repo.create(newTask);
    expect(await repo.delete(task.id)).toBe(true);
    expect(await repo.findAll()).toEqual([]);
  });

  describe('findMany', () => {
    const seeded = () => new InMemoryTaskRepository({ initial: createSeedTasks() });
    const idsOf = (r: { items: Array<{ id: string }> }) => r.items.map((t) => t.id);

    it('returns all tasks newest first with the total', async () => {
      const r = await seeded().findMany({ offset: 0, limit: 100 });
      expect(r.total).toBe(12);
      expect(idsOf(r)[0]).toBe('seed-12');
      expect(idsOf(r)[11]).toBe('seed-01');
    });

    it('slices by offset and limit while total ignores paging', async () => {
      const r = await seeded().findMany({ offset: 2, limit: 3 });
      expect(idsOf(r)).toEqual(['seed-10', 'seed-09', 'seed-08']);
      expect(r.total).toBe(12);
    });

    it('returns no items when offset is past the end', async () => {
      const r = await seeded().findMany({ offset: 50, limit: 10 });
      expect(r).toEqual({ items: [], total: 12 });
    });

    it('filters by status before counting', async () => {
      const r = await seeded().findMany({ status: 'in_progress', offset: 0, limit: 2 });
      expect(idsOf(r)).toEqual(['seed-06', 'seed-05']);
      expect(r.total).toBe(3);
    });

    it('searches titles case-insensitively', async () => {
      const r = await seeded().findMany({ search: 'PLAYWRIGHT', offset: 0, limit: 10 });
      expect(idsOf(r)).toEqual(['seed-07']);
    });

    it('does not search descriptions', async () => {
      const r = await seeded().findMany({ search: 'contrast', offset: 0, limit: 10 });
      expect(r).toEqual({ items: [], total: 0 });
    });

    it('treats an empty search as no filter', async () => {
      const r = await seeded().findMany({ search: '', offset: 0, limit: 100 });
      expect(r.total).toBe(12);
    });

    it('combines status and search', async () => {
      const r = await seeded().findMany({ status: 'todo', search: 'add', offset: 0, limit: 10 });
      expect(idsOf(r)).toEqual(['seed-07']);
      expect(r.total).toBe(1);
    });

    it('breaks createdAt ties by id descending', async () => {
      const repo = new InMemoryTaskRepository({
        now: () => new Date('2026-11-24T10:00:00.000Z'),
        generateId: (() => {
          const queue = ['b', 'c', 'a'];
          return () => queue.shift()!;
        })(),
      });
      for (const title of ['one', 'two', 'three']) await repo.create({ ...newTask, title });
      const r = await repo.findMany({ offset: 0, limit: 10 });
      expect(idsOf(r)).toEqual(['c', 'b', 'a']);
      const paged = [
        ...idsOf(await repo.findMany({ offset: 0, limit: 1 })),
        ...idsOf(await repo.findMany({ offset: 1, limit: 1 })),
        ...idsOf(await repo.findMany({ offset: 2, limit: 1 })),
      ];
      expect(paged).toEqual(['c', 'b', 'a']);
    });

    it('findAll uses the same tie-breaker', async () => {
      const ts = '2026-11-24T10:00:00.000Z';
      const mk = (id: string) => ({ ...newTask, id, createdAt: ts, updatedAt: ts });
      const repo = new InMemoryTaskRepository({ initial: [mk('a'), mk('c'), mk('b')] });
      expect((await repo.findAll()).map((t) => t.id)).toEqual(['c', 'b', 'a']);
    });

    it('returns copies so callers cannot mutate stored state', async () => {
      const repo = seeded();
      const { items } = await repo.findMany({ offset: 0, limit: 1 });
      items[0]!.title = 'mutated';
      const again = await repo.findMany({ offset: 0, limit: 1 });
      expect(again.items[0]!.title).toBe('Fix date formatting bug');
    });
  });
});

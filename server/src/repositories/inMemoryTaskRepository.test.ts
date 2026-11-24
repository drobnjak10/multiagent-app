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
});

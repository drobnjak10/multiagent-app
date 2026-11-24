import { describe, expect, it, vi } from 'vitest';
import { createSeedTasks } from '../repositories/seed.js';
import { NotFoundError } from '../errors.js';
import { InMemoryTaskRepository } from '../repositories/inMemoryTaskRepository.js';
import { TaskService } from './taskService.js';

describe('TaskService', () => {
  it('computes stats for an empty store', async () => {
    const service = new TaskService(new InMemoryTaskRepository());
    expect(await service.stats()).toEqual({
      total: 0,
      byStatus: { todo: 0, in_progress: 0, done: 0 },
      byPriority: { low: 0, medium: 0, high: 0 },
      completionRate: 0,
    });
  });

  it('computes counts and a rounded completion rate', async () => {
    const service = new TaskService(new InMemoryTaskRepository());
    await service.create({ title: 'a', description: '', status: 'done', priority: 'high' });
    await service.create({ title: 'b', description: '', status: 'todo', priority: 'high' });
    await service.create({ title: 'c', description: '', status: 'in_progress', priority: 'low' });
    const stats = await service.stats();
    expect(stats.total).toBe(3);
    expect(stats.byStatus).toEqual({ todo: 1, in_progress: 1, done: 1 });
    expect(stats.byPriority).toEqual({ low: 1, medium: 0, high: 2 });
    expect(stats.completionRate).toBe(0.33);
  });

  it('throws NotFoundError for unknown ids', async () => {
    const service = new TaskService(new InMemoryTaskRepository());
    await expect(service.get('x')).rejects.toBeInstanceOf(NotFoundError);
    await expect(service.update('x', { title: 'y' })).rejects.toBeInstanceOf(NotFoundError);
    await expect(service.remove('x')).rejects.toBeInstanceOf(NotFoundError);
  });

  describe('list', () => {
    const seeded = () =>
      new TaskService(new InMemoryTaskRepository({ initial: createSeedTasks() }));

    it('passes offset = (page - 1) * limit to the repository', async () => {
      const repo = new InMemoryTaskRepository();
      const spy = vi.spyOn(repo, 'findMany');
      await new TaskService(repo).list({ page: 3, limit: 5, status: 'done', search: 'x' });
      expect(spy).toHaveBeenCalledWith({ status: 'done', search: 'x', offset: 10, limit: 5 });
    });

    it('uses offset 0 for page 1', async () => {
      const repo = new InMemoryTaskRepository();
      const spy = vi.spyOn(repo, 'findMany');
      await new TaskService(repo).list({ page: 1, limit: 10, search: undefined });
      expect(spy.mock.calls[0]![0].offset).toBe(0);
    });

    it('totalPages is 1 when there are no tasks', async () => {
      const res = await new TaskService(new InMemoryTaskRepository()).list({
        page: 1,
        limit: 10,
        search: undefined,
      });
      expect(res).toEqual({ items: [], total: 0, page: 1, limit: 10, totalPages: 1 });
    });

    it('totalPages is exact for a multiple of limit', async () => {
      const res = await seeded().list({ page: 1, limit: 6, search: undefined });
      expect(res.totalPages).toBe(2);
      expect(res.items).toHaveLength(6);
      const res4 = await seeded().list({ page: 1, limit: 4, search: undefined });
      expect(res4.totalPages).toBe(3);
    });

    it('totalPages rounds up for a remainder', async () => {
      expect((await seeded().list({ page: 1, limit: 5, search: undefined })).totalPages).toBe(3);
      expect((await seeded().list({ page: 1, limit: 11, search: undefined })).totalPages).toBe(2);
    });

    it('echoes page and limit and keeps the real total past the end', async () => {
      const res = await seeded().list({ page: 9, limit: 10, search: undefined });
      expect(res).toMatchObject({ items: [], total: 12, page: 9, limit: 10, totalPages: 2 });
    });

    it('totalPages is 1 when filters match nothing', async () => {
      const res = await seeded().list({ page: 1, limit: 10, search: 'nope' });
      expect(res).toMatchObject({ total: 0, totalPages: 1 });
    });
  });
});

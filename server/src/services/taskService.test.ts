import { describe, expect, it } from 'vitest';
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
});

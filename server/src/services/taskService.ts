import {
  TASK_PRIORITIES,
  TASK_STATUSES,
  type CreateTaskData,
  type ListTasksParams,
  type Task,
  type TaskListResponse,
  type TaskStats,
} from '@app/shared';
import { NotFoundError } from '../errors.js';
import type { TaskChanges, TaskRepository } from '../repositories/taskRepository.js';

export class TaskService {
  constructor(private readonly repository: TaskRepository) {}

  async list({ status, search, page, limit }: ListTasksParams): Promise<TaskListResponse> {
    const { items, total } = await this.repository.findMany({
      status,
      search,
      offset: (page - 1) * limit,
      limit,
    });
    return { items, total, page, limit, totalPages: Math.max(1, Math.ceil(total / limit)) };
  }

  async get(id: string): Promise<Task> {
    const task = await this.repository.findById(id);
    if (!task) throw new NotFoundError(`Task ${id} not found`);
    return task;
  }

  create(data: CreateTaskData): Promise<Task> {
    return this.repository.create(data);
  }

  async update(id: string, changes: TaskChanges): Promise<Task> {
    const task = await this.repository.update(id, changes);
    if (!task) throw new NotFoundError(`Task ${id} not found`);
    return task;
  }

  async remove(id: string): Promise<void> {
    const deleted = await this.repository.delete(id);
    if (!deleted) throw new NotFoundError(`Task ${id} not found`);
  }

  async stats(): Promise<TaskStats> {
    const tasks = await this.repository.findAll();
    const byStatus = Object.fromEntries(TASK_STATUSES.map((s) => [s, 0])) as TaskStats['byStatus'];
    const byPriority = Object.fromEntries(
      TASK_PRIORITIES.map((p) => [p, 0]),
    ) as TaskStats['byPriority'];
    for (const task of tasks) {
      byStatus[task.status] += 1;
      byPriority[task.priority] += 1;
    }
    const total = tasks.length;
    return {
      total,
      byStatus,
      byPriority,
      completionRate: total === 0 ? 0 : Math.round((byStatus.done / total) * 100) / 100,
    };
  }
}

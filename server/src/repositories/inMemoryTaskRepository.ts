import { randomUUID } from 'node:crypto';
import type { Task } from '@app/shared';
import type { NewTask, TaskChanges, TaskRepository } from './taskRepository.js';

export interface InMemoryTaskRepositoryOptions {
  initial?: Task[];
  now?: () => Date;
  generateId?: () => string;
}

export class InMemoryTaskRepository implements TaskRepository {
  private readonly tasks = new Map<string, Task>();
  private readonly now: () => Date;
  private readonly generateId: () => string;

  constructor({
    initial = [],
    now = () => new Date(),
    generateId = randomUUID,
  }: InMemoryTaskRepositoryOptions = {}) {
    this.now = now;
    this.generateId = generateId;
    for (const task of initial) this.tasks.set(task.id, { ...task });
  }

  async findAll(): Promise<Task[]> {
    // Newest first; copies so callers cannot mutate stored state.
    return [...this.tasks.values()]
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((task) => ({ ...task }));
  }

  async findById(id: string): Promise<Task | undefined> {
    const task = this.tasks.get(id);
    return task ? { ...task } : undefined;
  }

  async create(data: NewTask): Promise<Task> {
    const timestamp = this.now().toISOString();
    const task: Task = {
      ...data,
      id: this.generateId(),
      createdAt: timestamp,
      updatedAt: timestamp,
    };
    this.tasks.set(task.id, task);
    return { ...task };
  }

  async update(id: string, changes: TaskChanges): Promise<Task | undefined> {
    const existing = this.tasks.get(id);
    if (!existing) return undefined;
    const updated: Task = { ...existing, ...changes, updatedAt: this.now().toISOString() };
    this.tasks.set(id, updated);
    return { ...updated };
  }

  async delete(id: string): Promise<boolean> {
    return this.tasks.delete(id);
  }
}

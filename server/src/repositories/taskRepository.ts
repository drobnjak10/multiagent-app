import type { Task } from '@app/shared';

export type NewTask = Omit<Task, 'id' | 'createdAt' | 'updatedAt'>;
export type TaskChanges = Partial<NewTask>;

/** Storage abstraction. Swap the in-memory implementation for MongoDB without touching services. */
export interface TaskRepository {
  findAll(): Promise<Task[]>;
  findById(id: string): Promise<Task | undefined>;
  create(data: NewTask): Promise<Task>;
  update(id: string, changes: TaskChanges): Promise<Task | undefined>;
  delete(id: string): Promise<boolean>;
}

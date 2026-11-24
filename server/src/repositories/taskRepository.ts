import type { Task, TaskStatus } from '@app/shared';

export type NewTask = Omit<Task, 'id' | 'createdAt' | 'updatedAt'>;
export type TaskChanges = Partial<NewTask>;

export interface FindManyOptions {
  status?: TaskStatus;
  /** Case-insensitive substring match on title. Empty/undefined means no filter. */
  search?: string;
  offset: number;
  limit: number;
}

export interface FindManyResult {
  items: Task[];
  /** Matches after filter and search, before paging. */
  total: number;
}

/** Storage abstraction. Swap the in-memory implementation for MongoDB without touching services. */
export interface TaskRepository {
  findAll(): Promise<Task[]>;
  findMany(options: FindManyOptions): Promise<FindManyResult>;
  findById(id: string): Promise<Task | undefined>;
  create(data: NewTask): Promise<Task>;
  update(id: string, changes: TaskChanges): Promise<Task | undefined>;
  delete(id: string): Promise<boolean>;
}

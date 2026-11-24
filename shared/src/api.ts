import type { Task } from './task';

export const API_PREFIX = '/api' as const;

export interface HealthResponse {
  status: 'ok';
}

export type ApiErrorCode = 'VALIDATION_ERROR' | 'NOT_FOUND' | 'BAD_REQUEST' | 'INTERNAL_ERROR';

export interface ApiErrorDetail {
  path: string;
  message: string;
}

export interface ApiErrorBody {
  error: {
    code: ApiErrorCode;
    message: string;
    details?: ApiErrorDetail[];
  };
}

export interface Paginated<T> {
  items: T[];
  /** Matches after filter and search, before paging. */
  total: number;
  /** Echoed, after defaults. */
  page: number;
  /** Echoed, after defaults. */
  limit: number;
  /** max(1, ceil(total / limit)), so an empty list is "page 1 of 1". */
  totalPages: number;
}

export type TaskListResponse = Paginated<Task>;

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

import type { ErrorRequestHandler, RequestHandler } from 'express';
import type { ApiErrorBody } from '@app/shared';
import { AppError, NotFoundError } from '../errors.js';

export const notFoundHandler: RequestHandler = (req, _res, next) => {
  next(new NotFoundError(`Route ${req.method} ${req.path} not found`));
};

function isBodyParseError(err: unknown): boolean {
  return (
    typeof err === 'object' &&
    err !== null &&
    (err as { type?: unknown }).type === 'entity.parse.failed'
  );
}

export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  let status = 500;
  let body: ApiErrorBody = { error: { code: 'INTERNAL_ERROR', message: 'Internal server error' } };

  if (err instanceof AppError) {
    status = err.status;
    body = {
      error: { code: err.code, message: err.message, ...(err.details && { details: err.details }) },
    };
  } else if (isBodyParseError(err)) {
    status = 400;
    body = { error: { code: 'BAD_REQUEST', message: 'Malformed JSON body' } };
  } else {
    // Unknown errors: log the details server-side, never leak them to the client.
    console.error(err);
  }

  res.status(status).json(body);
};

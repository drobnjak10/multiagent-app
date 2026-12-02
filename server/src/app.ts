import express from 'express';
import { API_PREFIX, type HealthResponse } from '@app/shared';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { InMemoryTaskRepository } from './repositories/inMemoryTaskRepository.js';
import { createSeedTasks } from './repositories/seed.js';
import type { TaskRepository } from './repositories/taskRepository.js';
import { createTaskRouter } from './routes/tasks.js';
import { TaskService } from './services/taskService.js';

export interface AppOptions {
  /** Defaults to an in-memory repository filled with demo seed data. */
  repository?: TaskRepository;
}

export function createApp({ repository }: AppOptions = {}) {
  const repo = repository ?? new InMemoryTaskRepository({ initial: createSeedTasks() });
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '100kb' }));

  app.get(`${API_PREFIX}/health`, (_req, res) => {
    const body: HealthResponse = { status: 'ok' };
    res.json(body);
  });
  app.use(`${API_PREFIX}/tasks`, createTaskRouter(new TaskService(repo)));

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}

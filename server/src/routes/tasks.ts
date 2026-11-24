import { Router } from 'express';
import { createTaskSchema, listTasksQuerySchema, updateTaskSchema } from '@app/shared';
import type { TaskService } from '../services/taskService.js';
import { parseOrThrow } from '../validation.js';

/** Thin HTTP layer: parse input, call the service, send the result. Express 5 forwards async errors. */
export function createTaskRouter(service: TaskService): Router {
  const router = Router();

  router.get('/', async (req, res) => {
    const params = parseOrThrow(listTasksQuerySchema, req.query);
    res.json(await service.list(params));
  });

  // Registered before '/:id' so "stats" is not treated as an id.
  router.get('/stats', async (_req, res) => {
    res.json(await service.stats());
  });

  router.get('/:id', async (req, res) => {
    res.json(await service.get(req.params.id));
  });

  router.post('/', async (req, res) => {
    const data = parseOrThrow(createTaskSchema, req.body);
    res.status(201).json(await service.create(data));
  });

  router.patch('/:id', async (req, res) => {
    const changes = parseOrThrow(updateTaskSchema, req.body);
    res.json(await service.update(req.params.id, changes));
  });

  router.delete('/:id', async (req, res) => {
    await service.remove(req.params.id);
    res.status(204).end();
  });

  return router;
}

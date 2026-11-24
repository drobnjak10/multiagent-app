---
name: api-development
description: Conventions and patterns for building Express + TypeScript API endpoints in this repo, covering the shared Zod contract, routes/services/repositories layering, query and body validation, error handling, list endpoints with filtering/search/pagination, and Supertest tests. Use when adding or changing any server endpoint.
---

# API development

## Architecture (follow it, don't reinvent it)

```
shared/src/*.ts          Zod schemas + inferred types (contract)
server/src/routes/       thin HTTP layer: parse → call service → respond
server/src/services/     business logic, throws AppError subclasses
server/src/repositories/ storage behind the TaskRepository interface (in-memory today)
server/src/middleware/   errorHandler + notFoundHandler (one error format)
server/src/validation.ts parseOrThrow(schema, input) → typed data or ValidationError (400)
```

## Checklist for a new or changed endpoint

1. **Contract** in `shared/src`: request schema (body or query), response type. Export both.
2. **Repository** (if storage access changes): extend the `TaskRepository` interface first, then the
   implementation. Keep it storage-shaped (find, count, …), not HTTP-shaped.
3. **Service**: business rules, not-found handling (`throw new NotFoundError(...)`).
4. **Route**: `parseOrThrow(schema, req.body | req.query)`. No business logic in routes.
   Register static paths (`/stats`) **before** `/:id`.
5. **Tests** with Supertest against `createApp({ repository })` using fresh seed data per test.
6. Status codes: 200 read/update, 201 create, 204 delete, 400 validation, 404 missing.

## Validating query strings

Query values arrive as strings (or arrays, if a key repeats). Coerce and bound them in the schema:

```ts
export const listTasksQuerySchema = z.object({
  status: taskStatusSchema.optional(),
  search: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(10),
});
```

- Always set **upper bounds** (for example on `limit`) so one request can't ask for unbounded work.
- Treat an empty `search` (`?search=`) as "no filter". Trim it, then ignore it when empty.
- Reject unknown enum values with 400; never silently ignore them.

## List endpoints: filtering, search, pagination

Return an envelope, not a bare array, once pagination exists:

```ts
export interface Paginated<T> {
  items: T[];
  total: number; // matches after filtering, before paging
  page: number;
  limit: number;
  totalPages: number; // at least 1 if you want "page 1 of 1" for an empty list; document the choice
}
```

Order of operations: **filter → search → sort → count total → slice page**. Sort must be
deterministic (createdAt desc, then id) so pages don't overlap or skip items.

Search: case-insensitive substring on the title. Escape the user's input if you build a RegExp from
it, or use `toLowerCase().includes()`.

Out-of-range page (page > totalPages): return 200 with `items: []` and the real `total`. Don't 404.
Document this in the plan.

## Error handling

- Throw `NotFoundError` or `ValidationError` (see `server/src/errors.ts`). Never `res.status(...).json`
  for errors inside routes.
- Unknown errors become 500 `INTERNAL_ERROR`. The real error is logged on the server and never sent
  to the client.
- Express 5 forwards rejected promises from async handlers; don't wrap them in try/catch.

## Testing pattern

```ts
let app: ReturnType<typeof createApp>;
beforeEach(() => {
  app = createApp({ repository: new InMemoryTaskRepository({ initial: createSeedTasks() }) });
});

it('rejects limit above the maximum', async () => {
  const res = await request(app).get('/api/tasks?limit=1000');
  expect(res.status).toBe(400);
  expect(res.body.error.details.map((d: { path: string }) => d.path)).toContain('limit');
});
```

The seed data (`server/src/repositories/seed.ts`) is deterministic: 12 tasks, ids `seed-01…12`,
6 todo / 3 in_progress / 3 done. Use it for exact assertions.

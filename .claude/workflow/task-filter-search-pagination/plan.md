# Plan: Task filtering, title search and pagination

- **Slug:** task-filter-search-pagination
- **Request:** "Implement task filtering by status, searching by title, and pagination."
- **Base commit:** 130e685

## Summary

`GET /api/tasks` gets validated query params `status`, `search`, `page`, `limit` and returns a
`Paginated<Task>` envelope instead of a bare array. The server does all filtering and paging. The dashboard gets a
status filter, a title search box and Previous/Next pagination, with all three stored in the URL.

## Assumptions

- **Stats stay global.** `GET /api/tasks/stats` is unchanged and ignores filters. It is the dashboard
  "overview" of the whole board. Filter-aware stats are out of scope.
- **One status at a time** (`?status=todo`). A repeated key (`?status=a&status=b`) is an array, so it is a 400.
- **Search** is a case-insensitive substring match on `title` only (not description). It is trimmed, and an empty value means no filter.
- **Page size** is 10 by default and the maximum is 100. The client always uses the default and has no page-size picker.
- **Out-of-range page** returns 200 with `items: []` and the real `total`/`totalPages`, never 404.
- **totalPages** is `max(1, ceil(total / limit))`, so an empty result reads "Page 1 of 1".
- **Sort order** is `createdAt` desc, then `id` desc, so pages never overlap or skip items.
- **Client state lives in URL search params** (`?status=&search=&page=`), because filters then survive reload, can be shared as a link and work with Back. React Router is already installed and `MemoryRouter` lets tests seed routes.
- The client drops invalid URL values: an unknown status counts as "All", and a page that is not an integer ≥ 1 counts as 1. Default values are left out of the URL.
- Changing status or search resets the page to 1. Search updates the URL on each keystroke (`replace: true`), with no debounce.
- If a response comes back with `items: []` and `page > totalPages` (for example, after deleting the last task on the last page), the client moves to `totalPages`.

## Current state

- `shared/src/task.ts` has the task schemas and `TaskStats`. `shared/src/api.ts` has the error types. There is no list query schema or paginated type.
- `server/src/routes/tasks.ts`: `GET /` returns `service.list()` as `Task[]` and ignores the query. `/stats` is registered before `/:id`.
- `server/src/services/taskService.ts`: `list()` returns `repository.findAll()`. `stats()` also uses `findAll()`.
- `server/src/repositories/inMemoryTaskRepository.ts`: `findAll()` sorts by `createdAt` desc only, with no tie-breaker.
- Client: `api/tasks.ts` `list()` returns `request<Task[]>('/tasks')`. `hooks/useTasks.ts` uses the key `['tasks','list']`. `pages/DashboardPage.tsx` passes `tasks.data` to `components/TaskList.tsx`, whose empty text is "No tasks yet…".
- These tests depend on the `Task[]` shape: `server/src/routes/tasks.test.ts` (`toHaveLength(12)`, `[0].id`, `toHaveLength(13)` after a POST), `client/src/test/fakeApi.ts` (returns the array) and `DashboardPage.test.tsx` through the fake. `e2e/tasks.spec.ts` only checks the UI.
- Seed data: 12 tasks, `seed-01..12`, one hour apart. Statuses: done 01–03, in_progress 04–06, todo 07–12.

## Contract changes (`shared/src`)

```ts
// shared/src/task.ts
export const SEARCH_MAX = 100;
export const PAGE_SIZE_DEFAULT = 10;
export const PAGE_SIZE_MAX = 100;
export const listTasksQuerySchema = z.object({
  status: taskStatusSchema.optional(),
  search: z
    .string()
    .trim()
    .max(SEARCH_MAX)
    .optional()
    .transform((s) => (s ? s : undefined)), // '' / '   ' -> no filter
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(PAGE_SIZE_MAX).default(PAGE_SIZE_DEFAULT),
});
export type ListTasksQuery = z.input<typeof listTasksQuerySchema>; // client sends
export type ListTasksParams = z.output<typeof listTasksQuerySchema>; // server uses

// shared/src/api.ts
export interface Paginated<T> {
  items: T[];
  total: number; // matches after filter+search, before paging
  page: number; // echoed (after defaults)
  limit: number; // echoed (after defaults)
  totalPages: number; // max(1, ceil(total / limit))
}
export type TaskListResponse = Paginated<Task>; // import type Task from './task'
```

`GET /api/tasks?status&search&page&limit` returns 200 with `TaskListResponse`. Invalid
`status`/`page`/`limit`, or `search` longer than 100 characters, returns 400 `VALIDATION_ERROR` with
`details[].path` set to the field name. Unknown query keys are ignored. **Breaking change:** the response changes from `Task[]` to an envelope.
`GET /api/tasks/stats` does not change.

## Subtasks

| ID  | Owner              | Description                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | Files                                                                                                                                                                                                                              | Depends on |
| --- | ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| B1  | backend-developer  | Add the contract above and export it from the index                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `shared/src/task.ts`, `shared/src/api.ts` (`shared/src/index.ts` only if needed)                                                                                                                                                   | –          |
| B2  | backend-developer  | Repo: add `findMany({status?, search?, offset, limit}): Promise<{items, total}>` to the interface and the in-memory implementation, in this order: filter → search (`toLowerCase().includes`) → sort (createdAt desc, id desc) → count → slice. Use the same sort in `findAll`. Service: `list(params: ListTasksParams): Promise<TaskListResponse>`, which computes the offset and `totalPages`. Route: `parseOrThrow(listTasksQuerySchema, req.query)`                                                                                                                                                                                                                                                                                                                                                                                | `server/src/repositories/taskRepository.ts`, `server/src/repositories/inMemoryTaskRepository.ts`, `server/src/services/taskService.ts`, `server/src/routes/tasks.ts`                                                               | B1         |
| F1  | frontend-developer | `tasksApi.list(query: ListTasksQuery)` builds a `URLSearchParams` and leaves out empty values, then returns `TaskListResponse`. `useTasks(query)` uses the key `taskKeys.list(query)` = `['tasks','list',query]` and `placeholderData: keepPreviousData`. New `TaskFilters` (labelled status `<select>` "Filter by status" with "All" + `STATUS_LABELS`, search input "Search tasks", "Clear filters" button shown when filters are active). New `Pagination` (`<nav aria-label="Pagination">`, "Previous"/"Next" buttons disabled at the ends, "Page X of Y" text, hidden when `totalPages <= 1`). `TaskList` gets an optional `emptyMessage` prop. `DashboardPage` reads and writes `useSearchParams`, sanitises values, resets the page, clamps out-of-range pages and shows "No tasks match your filters." when filters are active | `client/src/api/tasks.ts`, `client/src/hooks/useTasks.ts`, `client/src/components/TaskFilters.tsx` (new), `client/src/components/Pagination.tsx` (new), `client/src/components/TaskList.tsx`, `client/src/pages/DashboardPage.tsx` | B1         |
| T1  | testing            | Server tests: update the existing list assertions to the envelope, add AC1–AC9, and add repo and service unit tests for `findMany`/`list`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | `server/src/routes/tasks.test.ts`, `server/src/services/taskService.test.ts`, `server/src/repositories/inMemoryTaskRepository.test.ts`                                                                                             | B2         |
| T2  | testing            | Client and e2e: make `fakeApi.ts` honour status/search/page/limit and return the envelope. Add AC10–AC17 to the Dashboard tests. Add component tests and e2e specs                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | `client/src/test/fakeApi.ts`, `client/src/pages/DashboardPage.test.tsx`, `client/src/components/TaskFilters.test.tsx` (new), `client/src/components/Pagination.test.tsx` (new), `e2e/tasks.spec.ts`                                | F1, B2     |

**Execution waves:** [B1] → [B2 ∥ F1] → [T1 ∥ T2] → review

Server tests are expected to fail after B2 and client tests after F1, until T1 and T2 update them. The developers should run `typecheck` and `lint`, not the full test suite, before handing off.

## Acceptance criteria

API (Supertest, seed data):

- [ ] AC1 `GET /api/tasks` returns `{items: 10 tasks, total: 12, page: 1, limit: 10, totalPages: 2}`, with `items[0].id === 'seed-12'` and `items[9].id === 'seed-03'`.
- [ ] AC2 `?page=2` returns `seed-02` and `seed-01`. `?limit=5&page=3` returns `seed-02` and `seed-01` with `totalPages: 3`. No id shows up on two pages.
- [ ] AC3 `?status=done` returns ids `[seed-03, seed-02, seed-01]` with `total: 3`. `?status=todo` returns `total: 6`.
- [ ] AC4 `?search=ADD` (case-insensitive) returns the 2 titles that contain "add". `?search=%20%20task%20` is trimmed and matches the 2 "task" titles. `?search=` returns all 12.
- [ ] AC5 `?status=todo&search=add` returns only `seed-07` ("Add Playwright smoke test").
- [ ] AC6 A search with no matches returns `{items: [], total: 0, totalPages: 1}`.
- [ ] AC7 `?page=3` (out of range) returns 200 with `items: []`, `total: 12` and `totalPages: 2`.
- [ ] AC8 Each of these returns 400 `VALIDATION_ERROR` with the field in `details[].path`: `status=blocked`, `status=todo&status=done`, `page=0`, `page=-1`, `page=1.5`, `page=abc`, `limit=0`, `limit=101`, `limit=1000`, and `search` of 101 characters.
- [ ] AC9 After a POST, the new task is `items[0]` and `total` is 13. `/stats` still returns the global totals and ignores any query params.

Client (RTL plus fakeApi; e2e where noted):

- [ ] AC10 Choosing "Done" in "Filter by status" shows only done tasks, puts `status=done` in the URL and sends `status=done` to the API.
- [ ] AC11 Typing in "Search tasks" shows only tasks whose titles match, and the request includes `search=…`.
- [ ] AC12 With more than 10 matching tasks, "Page 1 of 2" is shown and Previous is disabled. Next shows page 2 (URL `page=2`) and disables Next. Previous goes back to page 1.
- [ ] AC13 With 10 or fewer matching tasks, no Pagination nav is rendered.
- [ ] AC14 Changing the status or search while on page 2 resets the page to 1 (no `page` param in the URL).
- [ ] AC15 Rendering at `/?status=in_progress&search=dash&page=1` starts with those values in the controls. Rendering at `/?status=bogus&page=abc` behaves like `/` and shows no error.
- [ ] AC16 With filters and no results, the page shows "No tasks match your filters." and "Clear filters", and clicking it restores the full list. With no tasks and no filters, it still shows "No tasks yet…".
- [ ] AC17 Stats cards show global totals whatever the filters are. Create, edit and delete still refresh both the list and the stats (existing tests pass against the envelope).
- [ ] AC18 Deleting the only task on the last page moves the view to the previous page.
- [ ] AC19 (e2e) Searching for a newly created unique title shows exactly one card. The status filter shows only matching badges. Next and Previous work on the seeded data.

## Risks & approvals needed

- **Breaking API change:** the `GET /api/tasks` response changes from `Task[]` to `Paginated<Task>`. The only consumer is this client, which is updated in the same change.
- No new dependencies. No deleted files. No data migration (storage is in memory).

## Out of scope

- Filter-aware stats, filtering on more than one status, filtering by priority, searching descriptions, sort options, a page-size selector, debounced search, server-side full-text search and infinite scroll.

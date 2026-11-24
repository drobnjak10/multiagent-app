---
name: test-generation
description: How to write and run tests in this repo with Vitest, Supertest, React Testing Library and Playwright, covering what to test, file placement, helpers (fake API, renderApp, seed data), acceptance-criteria mapping and reporting. Use when creating tests, validating a feature, or hunting edge cases.
---

# Test generation

## Where tests go

| Kind                              | Location                                                  | Tooling                                |
| --------------------------------- | --------------------------------------------------------- | -------------------------------------- |
| Server unit (service, repository) | next to the file: `server/src/**/x.test.ts`               | Vitest                                 |
| Server HTTP integration           | `server/src/routes/*.test.ts`                             | Vitest + Supertest                     |
| Client component                  | next to the component: `client/src/components/X.test.tsx` | Vitest + RTL                           |
| Client page integration           | `client/src/pages/*.test.tsx`                             | RTL + fake API                         |
| End to end                        | `e2e/*.spec.ts`                                           | Playwright (desktop + mobile projects) |

## Helpers that already exist (reuse them)

- `server/src/repositories/seed.ts` provides `createSeedTasks()`: 12 deterministic tasks.
- `client/src/test/fakeApi.ts` provides `installFakeApi(tasks)`, which stubs `fetch` with an in-memory
  API and returns `{ state, fetchMock }`, and `makeTask(overrides)`. **If the API contract changes,
  the fake API must change first** (the frontend-developer does this during implementation; verify
  it), or every page test will be testing the old contract.
- `client/src/test/render.tsx` provides `renderApp(route)` (full routes, fresh QueryClient, retries
  off) and `renderWithProviders(ui)`. Both return `user` from `userEvent.setup()`.

## What to cover for every feature

1. Every acceptance criterion, with at least one test named after it (`it('AC2: …')` is fine).
2. **Boundaries**: first and last page, page beyond the end, limit 1 and the maximum, empty strings,
   whitespace-only input, maximum length + 1.
3. **Invalid input** returns 400 with the field name in `error.details[].path`.
4. **Combinations**: filters combined (status + search + page) and totals that reflect the filters.
5. **UI states**: loading, empty (including "no results for this filter" vs "no tasks at all"),
   error, and disabled controls (Prev on page 1, Next on the last page).
6. **Interaction**: changing a filter resets to page 1; URL or query-key state stays in sync.

## RTL conventions

- Query by role and name (`getByRole('button', { name: 'Next page' })`), not by test ids or classes.
- Use `await screen.findBy…` for anything async; `waitFor` for assertions on changing values.
- Scope with `within(dialog)` when names repeat.
- Assert on what the user sees, and on the request sent, when the request **is** the behaviour:
  ```ts
  const urls = fetchMock.mock.calls.map(([u]) => String(u));
  expect(urls).toContainEqual(expect.stringContaining('status=done'));
  ```

## Playwright conventions

- The API is in-memory and shared by all tests, which run serially (`workers: 1`). Create data with
  unique titles (`Date.now()`), clean up, and don't assert absolute totals.
- Use `exact: true` for names that might appear inside other text. Seed task titles contain words
  like "dashboard" and "statistics".

## Running

```bash
npm test                                   # all unit + integration
npx vitest run --coverage                  # inside server/ or client/
npx playwright test                        # e2e, starts both servers itself
npx playwright test --project=desktop -g "pagination"
```

## Reporting bugs

Don't "fix" app code. Write the failing test, then report:
`[backend-developer] server/src/services/taskService.ts:42, page=0 returns 500, expected 400 (test: "rejects page 0")`.

# Review: task-filter-search-pagination

## Round 1 (code-reviewer, base 130e685, 120 s)

## Verdict: APPROVE

No blocker or major findings. Typecheck and lint are clean. One request was traced end to end: URL → parse → `useTasks` key →
`toSearchParams` → `parseOrThrow(listTasksQuerySchema)` → `TaskService.list` → `findMany` → envelope → UI.
Param names, defaults and response shape match the plan on both sides.

## Findings

| #   | Severity | Owner              | File:line                                  | Issue                                                                                                                                                                                                                                                                                              | Suggested fix                                                                      |
| --- | -------- | ------------------ | ------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| 1   | minor    | backend-developer  | shared/src/task.ts:54-55, :68              | With zod 4.6.7, `z.coerce.number()` is `ZodCoercedNumber<unknown>`, so `z.input` makes `ListTasksQuery.page`/`limit` `unknown`. `tasksApi.list({ page: {} })` typechecks and would send `page=%5Bobject+Object%5D`. No current caller does this, so it is a type hole, not a live bug.             | `z.coerce.number<number>()`, or define `ListTasksQuery` explicitly                 |
| 2   | minor    | frontend-developer | client/src/pages/DashboardPage.tsx:56-62   | The clamp effect also runs on `keepPreviousData` placeholder data. Example: `/?page=2` → filter to an empty status → Back after the page-2 cache is garbage-collected. While the request is in flight the placeholder is the empty result, so `2 > 1` and the URL is wrongly replaced with page 1. | Gate on `!tasks.isPlaceholderData`                                                 |
| 3   | nit      | frontend-developer | client/src/pages/DashboardPage.tsx:42-62   | The eslint-disable exists only because `updateParams`/`status`/`search` are left out of the deps. Not a stale closure and cannot loop.                                                                                                                                                             | Pure `buildParams()` outside the component plus real deps, then remove the disable |
| 4   | nit      | frontend-developer | TaskFilters.tsx:23 vs DashboardPage.tsx:39 | "Filters active" is defined twice (`search !== ''` vs `search.trim() !== ''`). A whitespace-only search shows "Clear filters" while the empty text says "No tasks yet…".                                                                                                                           | Pass `filtersActive` down as a prop                                                |
| 5   | nit      | frontend-developer | DashboardPage.tsx:28-32                    | `?page=2.0` / `1e0` mean page 1 on the client but 2 / 1 on the server. Harmless (the client sends its parsed integer), but the URL isn't normalised.                                                                                                                                               | Optional; documenting it is enough                                                 |

## Answers to the orchestrator's questions

1. **Clamp effect:** correct for AC18 and `?page=99`. No stale closure and no loop. The one weakness is the placeholder data (#2); a cleaner form is optional (#3).
2. **No debounce:** acceptable for the PoC; the plan accepts it explicitly. The trimmed search shares a cache key, `replace: true` keeps history clean, TanStack shows only the current key's data and `keepPreviousData` avoids flicker. Debounce (~250 ms) before this goes against a real database.
3. **URL sanitising vs the server schema:** consistent wherever it matters, because the client never forwards raw URL strings. The only divergence is #5.

## What's good

The contract matches the plan exactly, with types derived from Zod. Order is deterministic with an id tie-breaker shared with
`findAll`. The repository returns copies. Search uses `includes`, not a RegExp, so there is no ReDoS risk. Layering is respected,
and `findMany` is on the interface, ready for MongoDB. The query key contains the full query, and the `['tasks']` invalidation still
refreshes everything. Defaults stay out of the URL; resets and history behave sensibly. Accessibility (labels, nav,
disabled states) is in place. Every acceptance criterion has a test, including boundaries.

## Orchestrator decision (fix round 1)

The verdict is APPROVE, so no fix round is required. Per `/implement-feature` step 7, cheap minor findings in areas the owner
is already touching are fixed:

- #1 → backend-developer. The orchestrator verified it: an object assigned to `page` typechecks.
- #2, #3, #4 → frontend-developer (all in files it wrote in F1)
- #5 → documented as accepted behaviour, not fixed

## Round 2 (re-review, resumed code-reviewer)

## Verdict: APPROVE

| #   | Status   | Note                                                                                                                                                                                                                                                    |
| --- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | fixed    | `z.coerce.number<number>()`; `ListTasksQuery.page/limit` typed `number \| undefined`; runtime coercion unchanged                                                                                                                                        |
| 2   | fixed    | `!tasks.isPlaceholderData` guard; regression test (DashboardPage.test.tsx:464-499) holds the page-2 fetch behind a gate, so it exercises exactly the round-1 race                                                                                       |
| 3   | fixed    | pure `buildParams`; eslint-disable gone; deps complete. `setSearchParams` isn't stable in react-router, so the effect re-runs per URL change, but the body is a no-op unless out of range: one clamp gives exactly one replace navigation, with no loop |
| 4   | fixed    | single trimmed `filtersActive` shared by the button and the empty text                                                                                                                                                                                  |
| 5   | accepted | harmless; documented                                                                                                                                                                                                                                    |

New: **#6 nit (owner: testing)**, DashboardPage.test.tsx:230-237. The #4 behaviour change (whitespace-only search no longer
shows "Clear filters") is untested; TaskFilters.test.tsx:17 derives `active` with the old untrimmed rule.
Fix: assert the button is absent in the whitespace-only search test.

Orchestrator decision: route #6 to the testing agent (a one-line, test-only change). This is the final fix round (limit 2).

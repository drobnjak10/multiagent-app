---
name: feature-planning
description: Turn a feature request into an executable multi-agent implementation plan with subtasks, owner agents, affected files, dependencies, contract changes and testable acceptance criteria. Use when planning any feature or change before writing code.
---

# Feature planning

A good plan lets several agents work **without talking to each other** and without editing the same
files at the same time. Every rule below serves that goal.

## Process

1. **Restate the request** in 1–3 sentences. List any assumptions you had to make.
2. **Inspect, don't guess.** Open the files the feature touches. Note the current behaviour,
   including the response shapes the client relies on and the tests that assert it.
3. **Design the contract first.** If request or response shapes change, write the exact new
   types and schemas (field names, defaults, limits) in the plan. Both developer agents code against
   this, so it must be precise.
4. **Split into subtasks** by owner:
   | Owner                | Area                        |
   | -------------------- | --------------------------- |
   | `backend-developer`  | `shared/**`, `server/**`    |
   | `frontend-developer` | `client/**`                 |
   | `testing`            | `**/*.test.ts(x)`, `e2e/**` |
5. **Order them.** Mark each subtask `depends on: [...]`. Then group them into execution waves:
   - Wave 1 is usually the contract change in `shared/` (backend-developer).
   - Wave 2 is server and client in parallel. This is safe because their files don't overlap.
   - Wave 3 is testing; review follows.
6. **Write acceptance criteria** as observable, testable statements (Given/When/Then or a checklist).
   Each one should map to at least one automated test.
7. **List risks** that need human approval: new dependencies, breaking API changes, deleted files,
   data migrations, security-sensitive changes.

## Rules of thumb

- Smallest change that satisfies the request. Put nice-to-haves under "Out of scope".
- Name files concretely (`server/src/services/taskService.ts`), not vaguely ("the service").
- If two subtasks must touch the same file, give both to the same owner or order them sequentially.
- Prefer server-side work for anything that affects correctness (filtering, paging, validation). The
  client should not re-implement it.
- Keep the plan under ~150 lines. It is a work order, not an essay.

## Output

Use [plan-template.md](plan-template.md). Save to `.claude/workflow/<slug>/plan.md`.

## Example (abbreviated)

> Request: "Allow marking a task as archived"

```markdown
## Contract changes (shared/src/task.ts)

- `taskSchema` gets `archived: boolean` (default false)
- `updateTaskSchema` accepts `archived?: boolean`
- `GET /api/tasks` excludes archived unless `?includeArchived=true`

## Subtasks

| ID | Owner | Files | Depends on |
| B1 | backend-developer | shared/src/task.ts | – |
| B2 | backend-developer | server/src/repositories/*, services/taskService.ts, routes/tasks.ts | B1 |
| F1 | frontend-developer | client/src/api/tasks.ts, hooks/useTasks.ts, components/TaskCard.tsx | B1 |
| T1 | testing | server/src/routes/tasks.test.ts, client/src/pages/DashboardPage.test.tsx, e2e/ | B2, F1 |

Waves: [B1] → [B2 ∥ F1] → [T1] → review

## Acceptance criteria

- [ ] AC1 PATCH `{archived:true}` returns the task with `archived: true`
- [ ] AC2 Archived tasks are absent from `GET /api/tasks` by default
- [ ] AC3 The task card has an "Archive" action; the task disappears from the list after it
```

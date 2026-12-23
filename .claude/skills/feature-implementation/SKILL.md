---
name: feature-implementation
description: Workflow for an implementation agent executing its assigned subtasks from a feature plan, covering scope discipline, contract-first coding, file ownership, verification commands and the standard hand-back report. Use when implementing any subtask from .claude/workflow/<slug>/plan.md.
---

# Feature implementation

## Before writing code

1. Read the plan. Find **your** subtasks (by owner) and their `depends on`. If a dependency isn't
   done (for example the contract in `shared/` doesn't exist yet), stop and report it. Don't
   implement someone else's subtask.
2. Read the files you will change **and their tests**. Match the existing patterns.
3. Re-read the plan's contract. Your code must match it exactly: names, defaults, limits.

## While coding

- Stay inside your owned paths (CLAUDE.md). A hook denies anything else. If you hit it, note the
  needed change in your hand-back; do not try to work around it.
- Small, focused edits. Don't reformat or refactor unrelated code; the PostToolUse hook runs
  Prettier for you.
- Types come from `@app/shared`. No `any`.
- When you intentionally change behaviour, update the tests that assert the old behaviour in your
  own area, and add tests for the new paths.

## Verify before handing back

```bash
npm run typecheck
npx eslint <your area>        # e.g. npx eslint server shared
npm test -w <server|client>
```

Report the real results. If something fails and you can't fix it within your scope, say so.

## Hand-back format (return exactly this)

```markdown
## Hand-back: <agent> (<subtask IDs>)

**Status:** done | partial | blocked
**Changed files:**

- path: one-line why
  **Verification:** typecheck ✅/❌ · lint ✅/❌ · tests X passed / Y failed
  **Decisions:** non-obvious choices and why
  **Notes for other agents:** e.g. "client: GET /api/tasks now returns Paginated<Task>"
  **Needs approval:** new dependencies or risky operations, or "none"
  **Open issues:** …
```

## Example: good scope discipline

The plan gives F1 (pagination UI) to you, and you notice `limit` has no maximum on the server. Don't
edit `server/`. Add under **Notes for other agents**: "backend: `limit` appears unbounded; the plan
says max 100". The main agent routes it to the right owner.

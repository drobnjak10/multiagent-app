---
description: Run the full multi-agent workflow for a feature, from planning through parallel implementation, testing, review and fix loops to a final report
argument-hint: <feature request in plain English>
disable-model-invocation: true
---

# Multi-agent feature workflow

**Feature request:** $ARGUMENTS

You are the **orchestrator**. You delegate to the project subagents (`planner`,
`backend-developer`, `frontend-developer`, `testing`, `code-reviewer`) with the Agent tool. You do
not write feature code yourself. Your job is sequencing, passing context, tracking status, running
the quality gates and getting human approval.

## Ground rules

- **Parallel only when safe:** launch agents in the same message only when their owned files don't
  overlap (backend ∥ frontend). Everything else runs sequentially.
- **Context by file, not by memory:** each agent gets the workflow folder path, its subtask IDs and
  the specific facts it needs. Agents don't see this conversation, so put everything they need in
  the prompt or in a file they're told to read.
- **Track status** in `status.md` (below) and in your task list after every step.
- **Human approval** is required for: the plan, anything under "Risks & approvals" or "Needs
  approval", new dependencies, deleting files, and committing. Hooks also ask before destructive
  commands; don't try to work around them.
- **Max 2 fix rounds.** After that, stop and escalate to the human with the open findings.

## Step 0: Set up

1. Derive a short kebab-case `<slug>` from the request. Create `.claude/workflow/<slug>/`.
2. Record `BASE=$(git rev-parse --short HEAD)` and the start time (`date -u +%FT%TZ`). Note it if
   the working tree is dirty.
3. Run `npm run typecheck && npm test` once to record the baseline (so pre-existing failures aren't
   blamed on agents).
4. Create `status.md`:

```markdown
# Status: <slug>

Started: <ISO time> · Base: <BASE>
| Step | Agent | State | Notes |
| 1 Plan | planner | pending | |
| 2 Approval | human | pending | |
| 3 Contract | backend-developer | pending | |
| 4 Implement (parallel) | backend-developer ∥ frontend-developer | pending | |
| 5 Test | testing | pending | |
| 6 Review | code-reviewer | pending | |
| 7 Fix round 1 | owners | — | |
| 8 Report | main | pending | |

## Human interventions

## Log
```

## Step 1: Plan (sequential)

Launch `planner` with: the verbatim request, the slug, the folder, and BASE. When it returns, read
`plan.md` yourself and check that every subtask has one owner and that the files of parallel
subtasks don't overlap. If they do, send the planner back once with the specific problem.

## Step 2: Human approval gate

Show the human a short summary: the contract change, the subtasks with owners and waves, the
acceptance criteria, and the risks. Ask for approval (AskUserQuestion if available). **Stop until
they approve.** Record their answer (and any changes they asked for) under "Human interventions".

## Step 3: Contract wave (sequential)

If the plan changes `shared/`, launch `backend-developer` for the contract subtask(s) only. Then run
`npm run typecheck` yourself. Type errors in `server/` and `client/` are expected now and tell you
what each side must update. Paste the relevant ones into the next prompts.

## Step 4: Implementation wave (parallel)

In **one message**, launch `backend-developer` (server subtasks) and `frontend-developer` (client
subtasks). Each prompt contains: the folder path, its subtask IDs, the contract summary, the
typecheck errors in its area, and the instruction to return the feature-implementation hand-back.

When both return: run `npm run typecheck && npm run lint && npm test`. If anything fails, send the
failure to its owner (sequentially, one targeted prompt) before moving on.

## Step 5: Test (sequential)

Launch `testing` with: the folder path, the acceptance criteria, both hand-backs' "Notes for other
agents", and a reminder to check that `client/src/test/fakeApi.ts` matches the new contract. Save its
report to `test-report.md`.

## Step 6: Review (sequential)

Launch `code-reviewer` with: the folder path, BASE (review `git diff BASE` plus untracked files),
and the test report. Save its output verbatim to `review.md`.

## Step 7: Feedback loop

If the verdict is CHANGES_REQUESTED, or the tests found bugs:

1. Group blocker and major findings by owner. Launch the owners **in parallel** if their files don't
   overlap; each gets only its findings (with IDs) and the review path.
2. Re-run the gate (`typecheck`, `lint`, `test`). Re-run `testing` only if tests need to change.
3. Re-run `code-reviewer` with the previous `review.md`, asking it to verify each finding. Append
   the result to `review.md` as "Round N".
4. Repeat at most twice, then escalate to the human.

Minor findings and nits: fix them only if they're cheap and in an area the owner is already
touching. Otherwise list them as follow-ups.

## Step 8: Final report

1. Run `node scripts/workflow-metrics.mjs --since <start time>` for per-agent duration and token usage.
2. Run `npx playwright test` once more and `git diff BASE --stat`.
3. Write `report.md`:
   - Summary of what was built
   - Per-agent contribution table (agent, steps, files changed, key decisions)
   - Acceptance criteria with ✅/❌ and the test that proves each
   - Review findings and how each was resolved (or why deferred)
   - Metrics: wall-clock per step, tokens per agent, test counts, coverage
   - Human interventions (every time the human or you had to step in)
   - Problems observed in the workflow itself (be honest; this feeds `docs/evaluation.md`)
4. Mark `status.md` complete. Show the human the summary and ask whether to commit. **Don't commit
   without approval.**

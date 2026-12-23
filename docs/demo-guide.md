# Demo guide

A presentation script for showing Claude Code as a multi-agent development environment.
**Length:** ~25 min (a 10-min short version is at the end). **Audience:** developers and tech leads.

## Before the session (10 min, once)

```bash
npm install
```

```bash
npx playwright install chromium
```

```bash
npm test && npm run test:e2e
```

Expected: server 89, client 65, hooks 26, e2e 14, all green.

**Choose a demo mode:**

| Mode                          | What you show                                                                                                   | Risk                                                                                    |
| ----------------------------- | --------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| **A. Recorded** (recommended) | Walk through the real run's artifacts in `.claude/workflow/task-filter-search-pagination/` and the finished app | None                                                                                    |
| **B. Live re-run**            | Run `/implement-feature` from the pre-feature commit in a fresh session                                         | ~16–20 min of agent time; results will differ from the recorded run (non-deterministic) |

For mode B, prepare a branch at the pre-feature commit:

```bash
git switch -c demo-live 130e685
```

Then open a **new** Claude Code session in the project folder (fresh context keeps the orchestrator cheap; see
[evaluation.md §6](evaluation.md#6-token-consumption-and-cost)).

Keep these open in tabs: `CLAUDE.md`, `.claude/agents/code-reviewer.md`, `.claude/commands/implement-feature.md`,
`.claude/workflow/task-filter-search-pagination/report.md`, `review.md`, and the app at http://localhost:5173.

## Script

### 1. The problem (2 min)

> "AI coding assistants are good at single tasks. Real features cut across backend, frontend, tests and review, and need
> coordination, guardrails and a paper trail. Can we get that from Claude Code alone, without building an agent framework?"

### 2. The app (2 min)

```bash
npm run dev
```

Open http://localhost:5173: stats cards, task list, create/edit/delete. Then point out the feature the agents built:

- the status filter and the search box
- `?status=done&page=2` in the URL survives a reload
- pagination on the 12 seeded tasks

> "Everything you see in this toolbar was built, tested and reviewed by five agents in about 16 minutes."

### 3. The Claude Code layer (5 min)

Walk through the folder tree:

```
CLAUDE.md                        ← rules every agent reads (ownership table!)
.claude/agents/                  ← 5 roles: planner, backend, frontend, testing, code-reviewer
.claude/skills/                  ← team know-how, preloaded into agents
.claude/commands/                ← /implement-feature = the orchestration playbook
.claude/hooks/ + settings.json   ← deterministic guardrails + telemetry
```

Show **`code-reviewer.md`** frontmatter. Points to make:

- It has no edit tools.
- Its own hook allows only read-only Bash.
- It uses opus.
- The `code-review` skill is preloaded.

> "Three layers of guardrails: instructions, tool restrictions, hooks. In our smoke test the planner refused to write outside
> its folder on its own, and when we made it try, the hook blocked it."

Optional live proof (30 s). Run this **in your own terminal**: it shows the JSON decision the hook returns to Claude Code.

```bash
echo '{"tool_input":{"command":"git push --force"}}' | node .claude/hooks/guard-bash.mjs
```

Bonus moment: ask Claude to run that same line and the guard blocks it, because the command text itself contains
`git push --force` ([experiments.md E3](experiments.md#e3-do-hook-guards-produce-false-positives)).

### 4. The workflow (3 min)

Show the flowchart in [orchestration.md](orchestration.md). Points to make:

- **Contract first** in `shared/`, so backend and frontend can then run **in parallel**.
- A **human approval gate** after planning.
- A **review → fix → re-review** loop, at most 2 rounds.
- **Files are the shared memory:** plan, status, test report, review, report.

### 5. The run (8 min)

**Mode A (recorded).** Open the files in this order:

1. `plan.md`: point at the contract block, the subtask table with owners and **waves**, and the ACs with exact seed ids.
2. `status.md`: the timeline, including the human approval and the "red between waves" trade-off the human accepted.
3. `test-report.md`: 19/19 ACs mapped to named tests; 89 + 65 + 14 tests.
4. `review.md`: **the highlight.** Finding #2 is a race condition that every test had missed (`keepPreviousData`
   placeholder data could rewrite the URL page). Then round 2, where each fix was verified.
5. `report.md`: the per-agent table and the metrics.

Then run the metrics live:

```bash
npm run workflow:metrics -- --since 2026-11-24T08:38:05Z
```

**Mode B (live).** In the fresh session, start the run:

```
/implement-feature Implement task filtering by status, searching by title, and pagination.
```

Narrate while it works:

1. The planner runs, and `plan.md` appears.
2. You approve the plan.
3. Backend ∥ frontend run at the same time (two agents in the task list).
4. The testing agents run, then the reviewer. While they work, run `tail -f .claude/workflow/events.jsonl`.

If time runs short, switch to mode A for the review part.

### 6. Results (3 min)

Present [evaluation.md](evaluation.md) §1–§6:

- **~16 min** end to end, **19/19 ACs**, tests 54 → 168.
- **2 human decisions** (plan, commit), and **no hand-written code**.
- **The honest bit:** the testing agents found 0 bugs; the reviewer found the real one.
- **The orchestrator's long context was ~81% of cache reads**, so start workflows in a fresh session.

### 7. Lessons and Q&A (2 min)

Read the seven lessons in [evaluation.md §10](evaluation.md#10-lessons-learned).

## Short version (10 min)

1. App with filters (1 min).
2. `CLAUDE.md` ownership table + `code-reviewer.md` (2 min).
3. Flowchart (1 min).
4. `plan.md` waves → `review.md` finding #2 → `report.md` metrics (4 min).
5. Three lessons: contract first, hooks as guarantees, review complements tests (2 min).

## Likely questions

| Question                                           | Answer                                                                                                                                 |
| -------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| Is this a custom framework?                        | No. Markdown agent files, skills, one slash command and small Node hook scripts. All native Claude Code.                               |
| What stops two agents editing the same file?       | The plan assigns disjoint files, and the `enforce-ownership` hook denies writes outside an agent's area based on `agent_type`.         |
| What if an agent wants to run something dangerous? | `guard-bash` denies some commands outright (sudo, force-push, `curl \| sh`) and asks a human for others (push, commit, deps, `rm -r`). |
| How much did it cost?                              | Token counts are in the evaluation; dollar cost depends on current pricing. Biggest lever: a fresh orchestrator session.               |
| Would it work on a big legacy codebase?            | Not tested here. The planner and skills would need to carry much more codebase knowledge; worktree isolation would help.               |
| Can it run unattended?                             | Technically yes, but the design deliberately keeps a human gate on the plan and on commits.                                            |

## Reset after the demo

- **App data:** restart `npm run dev`. The data is in memory and resets to the 12 seed tasks.
- **Mode B branch:**

```bash
git switch poc/multi-agent
```

```bash
git branch -D demo-live
```

(The bash guard asks for confirmation before `branch -D`, which you can also show as a demo moment.)

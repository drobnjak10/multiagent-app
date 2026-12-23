# Multi-agent orchestration

The workflow is a **custom slash command**, [`/implement-feature`](../.claude/commands/implement-feature.md),
executed by the main Claude Code session acting as **orchestrator**. It uses only native Claude Code features:
subagents (the Agent tool), resuming agents (`SendMessage`), hooks and files. There is no custom agent framework.

```
/implement-feature Implement task filtering by status, searching by title, and pagination.
```

## Flow

```mermaid
flowchart TD
  U([Human: /implement-feature request]) --> S0[0. Setup<br/>slug, base commit, baseline checks, status.md]
  S0 --> P[1. planner<br/>plan.md]
  P --> H{{2. Human approval gate}}
  H -- changes --> P
  H -- approve --> C[3. backend-developer<br/>contract in shared/]
  C --> G1[orchestrator: typecheck]
  G1 --> B[4a. backend-developer<br/>server/]
  G1 --> F[4b. frontend-developer<br/>client/]
  B --> G2[orchestrator gate<br/>typecheck · lint · tests]
  F --> G2
  G2 --> T[5. testing<br/>may run as parallel instances]
  T --> R[6. code-reviewer<br/>review.md]
  R -- "blockers / majors<br/>(or cheap minors)" --> FX[7. owners fix in parallel<br/>max 2 rounds]
  FX --> G3[gate] --> R
  R -- APPROVE --> RP[8. report.md<br/>metrics, ACs, findings]
  RP --> HC{{Human: commit?}}
```

## Design rules

| Requirement                            | How it's met                                                                                                                                                                   |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Native subagents                       | Agent tool with `subagent_type` = project agent; no framework code                                                                                                             |
| Parallel when safe                     | Agents start in the **same message** only if their owned files don't overlap (backend ∥ frontend, test ∥ test, fix ∥ fix)                                                      |
| Sequential when dependent              | Contract → implementation → tests → review, from the plan's waves                                                                                                              |
| No simultaneous edits to the same file | Ownership table in `CLAUDE.md` + the `enforce-ownership` PreToolUse hook (deny)                                                                                                |
| Share context                          | Files (`plan.md`, `review.md`, `test-report.md`), structured hand-backs, "Notes for other agents" pasted into the next prompts, and resumed agents that keep their own context |
| Track status                           | `status.md` table + log updated after every step; the session's task list; `events.jsonl` from hooks                                                                           |
| Review & feedback loop                 | Reviewer → findings routed by owner → fixes → gate → re-review that verifies each finding; max 2 rounds, then escalate                                                         |
| Human approval for risky ops           | Plan gate (incl. breaking changes), "Needs approval" in hand-backs, `guard-bash` hook asks before destructive commands, commit only after approval                             |

## Why the main agent orchestrates

- Subagents can't see the conversation, so someone has to hold the overall state. The main session already does.
- Keeping specialists from starting agents (`disallowedTools: Agent`) keeps the call graph flat and auditable.
- The orchestrator also runs **cheap deterministic checks itself** (typecheck, lint, tests, a live browser check)
  between waves. They cost seconds and catch integration problems no single agent can see.

## Context sharing in practice

1. **Prompt = pointer + facts.** Each prompt names the plan file, the subtask IDs, the owned files, and _only_ the facts
   the agent can't easily rediscover (e.g. "exactly these 2 tests are expected to fail", "the other agent is working in
   client/ right now").
2. **Files are the shared memory.** Agents read `plan.md` themselves; the orchestrator saves the reviewer's output to
   `review.md` verbatim so fixers and the re-reviewer see the same text.
3. **Resume instead of restart** for follow-ups. The backend agent did contract → server → fix as one resumed agent;
   the fix round needed 3 tool calls. The reviewer's re-review verified 5 findings in 65 s.
4. **Hand-back notes become the next prompt.** The backend's note about `search` typing and the frontend's list of
   accessible names ("Filter by status", "Search tasks", …) were passed to the testing agents.

## Human approval points

| When                             | What the human decides                                              | In the demo                                                            |
| -------------------------------- | ------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| After planning                   | Approve / change the plan, including flagged risks                  | Approved as written (breaking API change, red-between-waves trade-off) |
| During the run                   | Any `ask` from `guard-bash` (push, commit, deps, recursive delete…) | None triggered by agents                                               |
| Agent hand-back "Needs approval" | New dependencies, risky operations                                  | None requested                                                         |
| End                              | Commit                                                              | Approved after the report                                              |

## Demo run: what actually happened

Feature: _"Implement task filtering by status, searching by title, and pagination."_
Run: 2026-11-24 08:38:05Z → 08:54:00Z. Full trace in
[`.claude/workflow/task-filter-search-pagination/`](../.claude/workflow/task-filter-search-pagination/).

| Time (UTC) | Step        | Agents                       | Duration     | Outcome                                                                        |
| ---------- | ----------- | ---------------------------- | ------------ | ------------------------------------------------------------------------------ |
| 08:38:05   | Setup       | main                         | —            | Base `130e685`; baseline green (28/20/26/6)                                    |
| 08:38:23   | Plan        | planner                      | 114 s        | 5 subtasks, 19 ACs, waves `[B1] → [B2 ∥ F1] → [T1 ∥ T2]`                       |
| ~08:40     | Approval    | **human**                    | ~2.5 min     | "Approve as written"                                                           |
| 08:42:55   | Contract    | backend                      | 23 s         | Schema + `Paginated<T>`; typecheck green                                       |
| 08:43:49   | Implement   | backend ∥ frontend           | 45 s ∥ 56 s  | Only the plan-predicted tests fail (2 server, 6 client); live browser check OK |
| 08:45:42   | Test        | testing ∥ testing            | 66 s ∥ 114 s | 89 server, 63 client, 14 e2e; 0 bugs                                           |
| 08:48:18   | Review      | code-reviewer                | 120 s        | APPROVE; 2 minor (type hole, placeholder race) + 3 nits                        |
| 08:50:59   | Fix round 1 | backend ∥ frontend (resumed) | 21 s ∥ 52 s  | All 4 routed findings fixed + regression test                                  |
| 08:52:22   | Re-review   | code-reviewer (resumed)      | 65 s         | All fixed; 1 new nit (missing assertion)                                       |
| 08:53:40   | Fix round 2 | testing (resumed)            | 15 s         | Assertion added (65 client tests)                                              |
| 08:54:00   | Report      | main                         | —            | Final gate green: 89 / 65 / 26 / 14                                            |

**Contribution of each agent:** see [agents.md](agents.md) ("Observed" sections) and the run's
[report.md](../.claude/workflow/task-filter-search-pagination/report.md).

## Limitations of this workflow

- **The orchestrator's context is the main cost driver.** Run `/implement-feature` in a **fresh session**
  (see [evaluation.md](evaluation.md)).
- **A plan that defers test updates leaves a weak mid-run gate.** With "tests are red by design between waves" the gate could
  only compare against an expected-failure list. It worked here because the plan named the exact failures.
- **The workflow lives in prompts, not code.** `/implement-feature` is Markdown instructions; the orchestrator follows it
  well but not mechanically. The hooks are what make the critical rules hard guarantees.
- **One feature at a time.** Running two features concurrently would need worktrees (`isolation: worktree`) or
  feature-scoped ownership; not attempted.

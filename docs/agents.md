# Agents

Five project subagents live in [`.claude/agents/`](../.claude/agents/). Each is a Markdown file: YAML frontmatter
(configuration) plus a body that becomes the agent's system prompt. The main Claude Code session acts as the
**orchestrator**; the subagents never start other agents (`disallowedTools: Agent`), so the topology stays flat and
predictable.

## Summary

| Agent                | Model  | Tools                               | Preloaded skills                        | Can write                                    | Guardrails                                       |
| -------------------- | ------ | ----------------------------------- | --------------------------------------- | -------------------------------------------- | ------------------------------------------------ |
| `planner`            | opus   | Read, Grep, Glob, Write             | feature-planning                        | `.claude/workflow/**`                        | no Edit; ownership hook                          |
| `backend-developer`  | sonnet | Read, Grep, Glob, Edit, Write, Bash | api-development, feature-implementation | `shared/**`, `server/**`                     | ownership hook; bash guard                       |
| `frontend-developer` | sonnet | Read, Grep, Glob, Edit, Write, Bash | feature-implementation                  | `client/**`                                  | ownership hook; bash guard                       |
| `testing`            | sonnet | Read, Grep, Glob, Edit, Write, Bash | test-generation                         | `**/*.test.ts(x)`, `e2e/**`, `*/src/test/**` | never edits app source (ownership hook)          |
| `code-reviewer`      | opus   | Read, Grep, Glob, Bash              | code-review                             | nothing                                      | no edit tools + agent-scoped read-only Bash hook |

**Why these models:** planning and review are judgement-heavy and run once or twice per feature, so they use opus.
Implementation and testing are high-volume, well-specified work, so they use sonnet. In the demo the opus agents
produced 35% of subagent output tokens (25k of 70.5k) in 3 of 11 runs.

## Frontmatter example

```yaml
---
name: code-reviewer
description: Reviews a change set for correctness bugs, … Strictly read-only; never modifies code.
tools: Read, Grep, Glob, Bash
disallowedTools: Agent, Edit, Write, NotebookEdit
model: opus
color: red
skills:
  - code-review
hooks:
  PreToolUse:
    - matcher: 'Bash'
      hooks:
        - type: command
          command: 'node "$CLAUDE_PROJECT_DIR/.claude/hooks/reviewer-readonly.mjs"'
---
```

- `description` is what the orchestrator reads when deciding to delegate, so it says **when** to use the agent.
- `skills` injects the full skill content at startup (verified in the smoke test: each agent quoted its skill's heading).
- `hooks` in frontmatter apply **only to this agent**. This is how the reviewer gets a Bash allowlist that other agents don't.

## The agents

### Planner

**Role:** turn a request into a plan that other agents can execute without guessing.
**Inputs:** request, slug, workflow folder, base commit. **Output:** `plan.md` (template in the feature-planning skill).

The plan must give each subtask **one owner** and a file list, group subtasks into **execution waves**, define the
**contract change exactly**, write **testable acceptance criteria**, and list **risks needing human approval**.

_Observed in the demo:_ 114 s, 33 tool calls, 12k output tokens. It read the real code and tests, produced 19 ACs with
exact seed ids (spot-checked by the orchestrator: all correct), flagged the breaking API change, and made a non-obvious
trade-off explicit (tests reassigned to the testing agent, so the suite would be red between waves).

### Backend developer

**Role:** `shared/` contract and `server/` implementation, following the api-development skill.

_Observed:_ ran three times as one **resumed** agent (contract 23 s → server 45 s → fix 21 s). It kept context across
resumes; the fix round took 3 tool calls. It ran a throwaway Supertest script to check ACs manually before handing back,
and listed exactly which existing tests failed and why.

### Frontend developer

**Role:** `client/` (including the client's own tests and the `fakeApi` helper), following the feature-implementation skill.

_Observed:_ 56 s for F1 (6 files, 2 new components), then 52 s for fix round 1. In the fix round it wrote a regression
test for a race condition and **validated the test by temporarily reverting the fix** (the test failed, then passed).
It introduced one `eslint-disable` for effect dependencies in F1; the reviewer flagged it and it was removed.

### Testing

**Role:** prove the acceptance criteria and hunt edge cases. Never edits app source; bugs are reported, not fixed.

_Observed:_ two parallel instances (server T1 66 s; client + e2e T2 114 s) added 61 server tests, 44 client tests and
4 e2e specs (8 runs across desktop + mobile). Both named tests after ACs (`AC7: …`) and listed **gaps they did not test**. They found **0 bugs**. The one
real bug in the run was found by the reviewer (see [evaluation.md](evaluation.md)).

### Code reviewer

**Role:** read-only review against the plan and a checklist; severity-ranked findings routed to owners.

_Observed:_ 120 s first review: APPROVE with 2 minor and 3 nit findings, each with file:line and a concrete fix.
One minor (#2) was a genuine race condition (`keepPreviousData` placeholder data triggering a URL clamp) that no test
covered. On re-review (resumed, 65 s) it verified every fix individually, explained why the new effect can't loop
(it read react-router's source to check whether `setSearchParams` is stable), and found one more gap.

## Guardrails: three layers

| Layer                | Mechanism                       | Example from this project                                                                       |
| -------------------- | ------------------------------- | ----------------------------------------------------------------------------------------------- |
| 1. Instructions      | Agent body + `CLAUDE.md`        | The planner **refused** an out-of-scope write in the smoke test on its own                      |
| 2. Tool restrictions | `tools` / `disallowedTools`     | The reviewer has no Edit/Write tools; nobody can start other agents                             |
| 3. Hooks             | Deterministic PreToolUse checks | `enforce-ownership` denied the planner's write to `server/`; `reviewer-readonly` denied `touch` |

Layer 1 handles the normal case; layers 2–3 make the important rules **guaranteed** rather than likely.

## File ownership

Ownership is what makes parallel work safe. The same table appears in `CLAUDE.md` (for the models) and in
`enforce-ownership.mjs` (for enforcement):

| Agent                       | Allowed paths                                |
| --------------------------- | -------------------------------------------- |
| planner                     | `.claude/workflow/**`                        |
| backend-developer           | `shared/**`, `server/**`                     |
| frontend-developer          | `client/**`                                  |
| testing                     | `**/*.test.ts(x)`, `e2e/**`, `*/src/test/**` |
| code-reviewer               | none                                         |
| main agent, built-in agents | unrestricted (no rule)                       |

Testing and the developers overlap on test files **by design**. That is safe because they never run in the same wave.
The hook prevents collisions between agents that do run in parallel (backend ∥ frontend).

## Hand-back contract

Implementation agents return a fixed structure (defined in the feature-implementation skill): status, changed files,
verification results, decisions, notes for other agents, needs approval, open issues. The orchestrator relies on
**"Notes for other agents"** to pass context between waves. For example, the backend's note "`search` is `string | undefined`
after parsing" went straight into the frontend and testing prompts.

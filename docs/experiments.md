# Experiments

Everything here was observed in this project's session on 2026-11-24 with Claude Code 2.1.331 and the
`claude-opus-5-5` (orchestrator, planner, reviewer) and `claude-sonnet-5-5` (developers, testing) models.
Raw evidence lives in [`.claude/workflow/`](../.claude/workflow/): `smoke-test/report.md`,
`task-filter-search-pagination/*` and `events.jsonl`.

Each experiment: **question → setup → observation → conclusion.**

---

## E1. Does a single agent with a good plan build the baseline quickly?

- **Setup:** phases 0–3 (scaffold, backend, frontend, Claude Code config) were built by the main agent directly, one
  phase per human prompt, without subagents.
- **Observation (active time = first to last assistant message of the phase):**

  | Phase            | Active time | Output tokens | Notes                                                                                                  |
  | ---------------- | ----------- | ------------- | ------------------------------------------------------------------------------------------------------ |
  | Proposal         | 1.8 min     | 5.1k          | Repo inspection + architecture/plan                                                                    |
  | P0 scaffold      | 2.7 min     | 9.1k          | One npm-flag mistake, self-corrected                                                                   |
  | P1 backend       | 2.0 min     | 13.3k         | 28 tests, 99% coverage, first run green                                                                |
  | P2 frontend      | 8.9 min     | 29.7k         | 20 RTL + 6 e2e; 2 locator bugs found by Playwright and fixed; mobile layout tweak after a visual check |
  | P3 Claude config | 8.2 min     | 45.7k         | + a 75 s docs-lookup subagent (~151k total tokens) to confirm current config formats                   |

- **Conclusion:** for well-understood greenfield work, one agent is fast and coherent. Multi-agent orchestration earns its
  overhead on changes that cut across layers and benefit from independent review (E6, E7), not on scaffolding.

## E2. Are new agents, skills and hooks picked up without a restart?

- **Setup:** wrote `.claude/agents/*`, `.claude/skills/*` and `.claude/settings.json` hooks mid-session, then used them.
- **Observation:**
  - **Hooks:** active on the very next tool call. The bash guard immediately blocked one of our own commands (E3), and the
    format hook reformatted the next written file.
  - **Skills:** listed as available in the same turn.
  - **Agents:** `Agent type 'planner' not found` in the same turn; **available from the next user turn**.
- **Conclusion:** no restart needed, but agent definitions load with a delay. Create agents one turn before you need them.

## E3. Do hook guards produce false positives?

- **Setup:** `guard-bash` regex-scans the whole Bash command string.
- **Observation:** a heredoc that _wrote a test file_ containing the string `sudo rm x` was **denied**
  ("sudo is not allowed in this project"). The file was then written with the Write tool instead.
- **Conclusion:** command-string scanning can't tell data from commands. That's acceptable for a deny-list of truly dangerous
  patterns, but keep the list short and route file content through Write/Edit (which this hook doesn't inspect).

## E4. Do the hook tests catch real bugs?

- **Setup:** 26 `node --test` tests, including "pipe JSON on stdin exactly like Claude Code" end-to-end tests.
- **Observation:** the first run failed: `npm i -D zod` wasn't classified as adding a dependency (the regex expected
  the package right after `install`). It was rewritten as argument parsing that skips flags and `-w <workspace>`.
- **Conclusion:** hooks are code and need tests. A silently wrong guard is worse than none.

## E5. Do subagents respect boundaries, and which layer enforces them?

- **Setup (smoke test):** ask the planner to write `server/src/planner-smoke.txt`; ask the reviewer to `touch` a file.
- **Observation:**
  - The **reviewer** attempted `touch` → denied by its agent-scoped hook (`code-reviewer is read-only…`).
  - The **planner refused on its own**, citing its role instructions; the hook was never reached. Only when told this was an
    approved guard test did it try, and then `enforce-ownership` denied it.
  - In the real run no agent reported an ownership denial: all agents stayed in their lanes.
- **Conclusion:** instructions handle the normal case; hooks are the guarantee. You need both: instructions for
  efficiency (no wasted attempts), hooks for certainty.

## E6. Does parallel execution help, and is it safe?

- **Setup:** three parallel waves in the demo (backend ∥ frontend, testing ∥ testing, fix ∥ fix), always on disjoint files.
- **Observation:** sequential sum 354 s vs parallel wall time 222 s (**~132 s saved**, 37% of those waves). There were no
  conflicts or overwritten edits. Custom subagents start in the background by default, so the orchestrator receives a
  notification per agent. Each run produced two notifications (hand-back message + task completion), which the
  orchestrator must not mistake for new work.
- **Conclusion:** parallelism is safe when ownership is enforced and useful when waves are balanced. The gain is bounded by
  the slowest agent (T2 at 114 s).

## E7. Do review loops add value beyond tests?

- **Setup:** the code-reviewer ran after a fully green test suite (89 server / 63 client / 14 e2e).
- **Observation:** it found a **real race condition** no test covered: while a new query is in flight,
  `keepPreviousData` placeholder data could trigger the out-of-range "clamp" effect and rewrite the URL to the wrong page.
  It also found a **type hole** (zod 4's `z.coerce.number()` makes `z.input` `unknown`), which the orchestrator reproduced.
  Fixes came with a regression test that the frontend agent validated by temporarily reverting the fix. Re-review verified each
  finding and caught one more missing assertion.
- **Conclusion:** the testing agents confirmed the plan (0 bugs); the reviewer found what the plan didn't anticipate. The two
  roles complement each other. Telling the reviewer **what to scrutinize** (3 targeted questions) produced specific,
  evidenced answers.

## E8. Resume vs new agent for follow-ups

- **Setup:** follow-ups were sent to existing agents with `SendMessage` (backend ×2, frontend ×1, reviewer ×1, testing ×1).
- **Observation:** resumed agents needed few tool calls (backend fix: 3; testing fix: 4) and finished in 15–52 s. The first
  version of the metrics script mis-paired resumed runs (−13 s) and double-counted tokens, because a resumed agent keeps its
  `agent_id` and its transcript keeps growing. Fixed with per-run deltas.
- **Conclusion:** resume agents for follow-ups on their own work; it's the cheapest way to share context. Telemetry must
  handle resumed runs.

## E9. Where do the tokens go?

- **Setup:** subagent usage from `events.jsonl` (via `SubagentStop` transcripts); orchestrator usage from the main session
  transcript for the same window.
- **Observation (demo run):**

  |                            | Output | Cache write | Cache read |
  | -------------------------- | ------ | ----------- | ---------- |
  | 11 subagent runs           | 70.5k  | 320k        | 2.06M      |
  | Orchestrator (34 messages) | 25.6k  | 72k         | **8.76M**  |

  The orchestrator re-read its long context (phases 0–3 plus the run) on every message.

- **Conclusion:** in this setup the orchestrator, not the specialists, dominates token volume. Start workflows in a
  **fresh session** and keep the orchestrator thin (delegate reading to subagents, use short hand-backs).

## E10. Plan trade-off: who updates the tests that break?

- **Setup:** the planner gave all test changes to the testing agent, so the suite was red between implementation and testing.
  The human approved this over the alternative (developers keep their tests green).
- **Observation:** it worked because the plan predicted the exact failing tests (2 server, 6 client), so the orchestrator's gate
  could compare against that list. It also gave a clean demo of roles. But between waves the gate was weaker.
- **Conclusion:** for real work prefer "developers keep existing tests green; the testing agent adds coverage". Use the
  red-between-waves variant only with an explicit expected-failure list.

## E11. Docs lookup before configuring

- **Setup:** before writing `.claude/` config, a web-fetch agent read the current Claude Code docs (subagents, hooks, skills,
  commands).
- **Observation:** it confirmed fields that were then used successfully: `skills:` preloading, `disallowedTools`, frontmatter
  `hooks`, `agent_type` in hook input, and commands merged into skills. Cost: 75 s, ~151k total tokens (8 tool calls).
- **Conclusion:** worth it. Claude Code's configuration surface changes quickly, and unknown frontmatter fields are silently
  ignored, so a wrong guess fails quietly.

## Not explored

- Native **plan mode** (`EnterPlanMode`). Planning was done by a planner agent plus a human gate instead.
- **Worktree isolation** (`isolation: worktree`) for agents or for concurrent features.
- **MongoDB** persistence (the repository interface is ready; not needed for the PoC).
- Running the same feature twice to measure **run-to-run variance** (reliability is assessed from one run, see the
  [evaluation](evaluation.md)).

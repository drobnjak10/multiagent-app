# Evaluation

**Scope:** one multi-agent feature run (filtering + search + pagination), plus single-agent phases 0–3 for context.
**Rule:** only measured observations are reported. Where a measurement doesn't exist, this document says so. In particular
**no human developer was timed**, so the comparison with traditional development is qualitative (see §7).

Sources: `.claude/workflow/task-filter-search-pagination/` (`report.md`, `status.md`, `review.md`, `test-report.md`),
`.claude/workflow/events.jsonl` via `npm run workflow:metrics`, and the session transcript for orchestrator usage.

## 1. Development time

| What                                                                 | Measured                                                     |
| -------------------------------------------------------------------- | ------------------------------------------------------------ |
| Feature, end to end (request → approved, tested, reviewed, reported) | **~16 min wall-clock** (08:38:05 → 08:54:00 UTC)             |
| …of which waiting on the human approval gate                         | ~2.5 min                                                     |
| Sum of subagent run time                                             | 691 s (11.5 min); parallel waves overlap                     |
| Time saved by parallel waves                                         | ~132 s (354 s sequential → 222 s)                            |
| Slowest single step                                                  | Review (120 s), then planner and client testing (114 s each) |

For context, the single-agent phases took 2–9 min of active time each (see [experiments.md E1](experiments.md)).

## 2. Code quality

| Signal             | Result                                                                                                                  |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------- |
| Final gate         | typecheck ✅ · ESLint ✅ (incl. React hooks rules, the `eslint-disable` removed) · Prettier ✅                          |
| Review verdict     | APPROVE (round 1 and round 2)                                                                                           |
| Contract adherence | Reviewer traced one request end to end: names, defaults and shape match the plan on both sides                          |
| Architecture       | Layering preserved (routes → services → repositories; api → hooks → components); new repository method on the interface |
| TypeScript         | One type hole found and fixed (#1); no `any`, `@ts-ignore` or unsafe casts introduced                                   |
| Security           | Bounded `limit` (≤100), bounded `search` (≤100 chars), no RegExp from user input, no internal errors leaked             |

## 3. Issues identified

| Found by                | Issue                                                        | Severity | Status                               |
| ----------------------- | ------------------------------------------------------------ | -------- | ------------------------------------ |
| code-reviewer           | `ListTasksQuery.page/limit` typed `unknown`                  | minor    | fixed                                |
| code-reviewer           | URL page clamp fires on placeholder data (**real race bug**) | minor    | fixed + regression test              |
| code-reviewer           | `eslint-disable` for effect deps                             | nit      | fixed                                |
| code-reviewer           | Two definitions of "filters active"                          | nit      | fixed                                |
| code-reviewer           | `page=2.0` parsed differently by client and server           | nit      | accepted (harmless)                  |
| code-reviewer (round 2) | Behaviour change from the fix untested                       | nit      | fixed                                |
| testing ×2              | —                                                            | —        | 0 bugs found; gaps listed explicitly |
| orchestrator            | Browser integration check, type-hole reproduction            | —        | no new issues                        |

No blocker or major issues were found. The most valuable finding (the race) came from review, not testing.

## 4. Test coverage

|                                       | Before | After       |
| ------------------------------------- | ------ | ----------- |
| Server tests                          | 28     | **89**      |
| Client tests                          | 20     | **65**      |
| e2e tests (desktop + mobile)          | 6      | **14**      |
| Server line coverage                  | 98.97% | 99.04%      |
| Client line coverage                  | 97.36% | 98.06%      |
| Acceptance criteria with a named test | —      | **19 / 19** |

Test code grew ~1,010 lines against ~300 lines of source (about 3.4×). Boundaries tested include: page 0, −1, 1.5, `abc`,
999999999; limit 0, 101, 1000, 100; 101-char search; repeated `status` key; 10 vs 11 tasks for pagination visibility.

## 5. Manual developer intervention

| Intervention                            | Who          | Necessary?                                                  |
| --------------------------------------- | ------------ | ----------------------------------------------------------- |
| Approve the plan                        | human        | Yes, by design (gate)                                       |
| Approve the commit                      | human        | Yes, by design                                              |
| Live browser check after implementation | orchestrator | Useful: no agent had run client + server together           |
| Reproduce review finding #1             | orchestrator | Optional: confirmed before routing                          |
| Format `status.md`                      | orchestrator | Self-inflicted (written via script, so the hook didn't run) |
| Fix agent code by hand                  | —            | **Never needed**                                            |

During phases 0–3 the human made 6 decisions (approve plan, start each phase, commit). No code was written by the human.

## 6. Token consumption and cost

| Scope                                                                                        | Output  | Cache write | Cache read | Uncached input |
| -------------------------------------------------------------------------------------------- | ------- | ----------- | ---------- | -------------- |
| Demo run: 11 subagent runs                                                                   | 70,516  | 320,441     | 2,057,167  | 156            |
| Demo run: orchestrator (34 messages)                                                         | 25,588  | 72,431      | 8,757,779  | 92             |
| Whole session, main agent only (proposal → Phase 4 commit, 120 messages; excludes subagents) | 148,809 | 506,388     | 22,472,227 | 286            |

By agent (demo, output tokens): testing 25.5k · code-reviewer 13.0k · planner 12.0k · frontend 11.1k · backend 8.9k.

**Cost in dollars isn't reported.** Model prices were not verified in this environment, and cache reads and writes are
priced differently from input and output. Apply current pricing to the table above, or read `/cost` / the console.

**Key finding:** cache reads dominate, and the orchestrator accounts for ~81% of them in the demo, because it re-reads a
long session context on each message. A fresh session for `/implement-feature` is the main cost optimization.

## 7. Comparison with traditional development (qualitative)

No human baseline was measured, so this section compares **process characteristics**, not durations.

| Dimension                     | Traditional (one developer)          | This AI-assisted workflow (observed)                                         |
| ----------------------------- | ------------------------------------ | ---------------------------------------------------------------------------- |
| Planning artefact             | Often implicit or a ticket           | Written plan with exact contract and 19 testable ACs, approved before coding |
| Backend/frontend coordination | Same person, or handoff via API docs | Typed shared contract first; two agents in parallel against it               |
| Tests                         | Written to the developer's judgement | Every AC mapped to a named test; boundaries enumerated; gaps listed          |
| Review                        | Separate person, later, asynchronous | Immediate, evidenced, severity-ranked; verified on re-review                 |
| Audit trail                   | Commits + PR discussion              | Plan, status log, hand-backs, test report, review rounds, per-agent metrics  |
| Human effort                  | Writing all the code                 | Two decisions (plan, commit) + reading the report                            |

**To make this quantitative**, time a developer implementing the same request from the base commit `130e685` and
record: time to green tests, tests written, issues found in a peer review, and rework. Fill in the table below:

| Metric                               | Human (to measure) | AI workflow (measured)            |
| ------------------------------------ | ------------------ | --------------------------------- |
| Wall-clock to reviewed, green change | —                  | ~16 min                           |
| Tests added                          | —                  | 61 server, 45 client, 4 e2e specs |
| Issues found in review               | —                  | 6 (0 blocker/major)               |
| Rework rounds                        | —                  | 2 (both < 1 min)                  |

## 8. Reliability and consistency

Observed in one run:

- **Instructions were followed precisely.** Agents stayed in their file areas, hand-backs used the required format, the testing agents
  named tests after ACs, and the reviewer used the required table and verdict.
- **The plan predicted reality.** The exact failing tests after implementation matched the plan (2 server, 6 client).
- **Agents reported honestly.** The frontend said "I did not inspect the individual error messages"; the testing agents listed
  untested areas; the backend noted which ACs it had _not_ checked manually.
- **Self-verification.** The backend sanity-checked the schema with throwaway scripts; the frontend proved its regression test
  fails without the fix.

**Not measured:** run-to-run variance. Reliability claims are from a single run of one feature. Re-running the same
request from `130e685` (ideally in a fresh session) is the obvious next experiment.

## 9. Limitations of this evaluation

- One feature, one run, one codebase built for the demo (small, clean, well-tested).
- Skills already described the list-endpoint pattern, which made planning easier (see [skills.md](skills.md)).
- The orchestrator was the same session that built phases 0–3, which inflated orchestrator tokens and gave it unusual
  familiarity with the code.
- Durations depend on API latency at the time of the run.

## 10. Lessons learned

1. **Contract first, then parallel.** A typed shared contract is what let two agents implement both sides at once
   without talking to each other.
2. **Make ownership a hook, not a hope.** Instructions keep agents in their lanes most of the time; the hook makes it
   always.
3. **Review finds what tests confirm away.** Plan-driven tests check the plan; an independent reviewer checks the code.
4. **Resume agents for follow-ups.** It's the cheapest form of context sharing.
5. **Keep the orchestrator thin and fresh.** Its context, not the specialists', dominates cost.
6. **Write skills from the real codebase** (helper names, seed facts, formats). Generic advice has little effect.
7. **Test your hooks.** Two hook bugs (a missed dependency pattern, mis-paired metrics) were caught only because they were tested
   or checked.

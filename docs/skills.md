# Skills

Skills are reusable, file-based know-how in [`.claude/skills/<name>/SKILL.md`](../.claude/skills/). A skill has YAML
frontmatter (`name`, `description`) and Markdown instructions. It may include supporting files (templates, checklists)
that the instructions link to.

**Agents vs skills:** an _agent_ is a **role** (who does the work, with which tools and limits). A _skill_ is
**knowledge** (how this team does a kind of work). One skill can serve several agents, and one agent can use several skills.

## Skills in this project

| Skill                    | Preloaded by                          | Supporting files   | What it encodes                                                                                                                               |
| ------------------------ | ------------------------------------- | ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `feature-planning`       | planner                               | `plan-template.md` | Contract-first planning, one owner per subtask, execution waves, testable ACs, risk list                                                      |
| `api-development`        | backend-developer                     | —                  | Layering, query validation with bounds, list-endpoint pattern (filter → search → sort → count → slice), error format, Supertest pattern       |
| `test-generation`        | testing                               | —                  | Where tests go, existing helpers (seed, `installFakeApi`, `renderApp`), coverage checklist, RTL and Playwright conventions, bug-report format |
| `code-review`            | code-reviewer                         | `checklist.md`     | Review process, severity scale, routing by ownership, good vs bad findings                                                                    |
| `feature-implementation` | backend-developer, frontend-developer | —                  | Scope discipline, contract-first coding, verification commands, the standard **hand-back** format                                             |

## How skills are loaded

1. **Preloaded into a subagent** via `skills:` in the agent's frontmatter. The full content is injected when the
   agent starts. This is the main mechanism in this project, because the orchestrator never has to remember to
   pass conventions along.
2. **Model-invoked**: Claude reads each skill's `description` and loads the skill when a task matches.
   The description is therefore written as _what + when_ ("Use when adding or changing any server endpoint").
3. **User-invoked**: every skill also appears as `/name` (unless `user-invocable: false`).

`.claude/commands/*.md` files are also exposed as skills. `/implement-feature` uses `disable-model-invocation: true`,
so only a human can start the full workflow. Claude can't trigger it by itself.

## Observations

- **Hot reload:** new skills appeared in the running session right after the files were written. No restart needed.
- **Name clash with a built-in:** the project's `code-review` skill has the same name as Claude Code's bundled
  `/code-review`. In the smoke test the reviewer agent quoted the **project** skill (`# Code review`, mentions
  `checklist.md`), so the preload resolved to the project skill. As a belt-and-braces measure, the reviewer agent's prompt
  also points directly to `.claude/skills/code-review/checklist.md`. Prefer unique names for new skills.
- **Skills shape outcomes, which is the point and also a caveat.** `api-development` describes the paginated-envelope
  pattern and bounded query validation. The planner's contract in the demo followed it closely. That gives the
  consistency you want from a team convention, but the plan was not designed "from scratch". This is noted in the
  [evaluation](evaluation.md).
- **Skills carried the codebase knowledge that saved the most time:** the testing skill's note "update the fake API first
  when the contract changes" and the seed-data facts (12 tasks, ids `seed-01…12`) let the testing agents write exact
  assertions without exploring.

## Writing a good skill (lessons from this project)

1. **Lead with the process, then the rules, then one concrete example from the real codebase.** Generic advice
   ("write good tests") changes nothing; "the seed has 6 todo / 3 in_progress / 3 done" changes the tests.
2. **Name the existing helpers and files.** Agents reuse what they're told exists and reinvent what they aren't.
3. **Write the description as a trigger:** _what it does_ plus _"Use when …"_.
4. **Put templates and checklists in supporting files** and link them; keep `SKILL.md` short.
5. **Encode output formats** (plan template, hand-back, review table). Structured outputs are what make
   orchestration reliable: the orchestrator can parse them, route findings and paste notes into the next prompt.
6. **Don't duplicate `CLAUDE.md`.** `CLAUDE.md` holds the rules everyone needs; skills hold the how-to for a kind of work.

## Example: the hand-back format (from `feature-implementation`)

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

Every implementation hand-back in the demo followed this format, including "Needs approval: none" lines that the
orchestrator could check mechanically.

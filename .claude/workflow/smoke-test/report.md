# Smoke test: Claude Code configuration (2026-11-24)

Goal: prove that the agents, skills and hooks from Phase 3 load and behave as designed before
running the real multi-agent demo. `plan.md` in this folder is the planner's test write.

## Results

| Check                                              | How                                                             | Result                                                                                                                                     |
| -------------------------------------------------- | --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Project agents load                                | Agent tool with `subagent_type: planner / code-reviewer`        | ❌ "Agent type not found" right after the files were created. ✅ Available from the next user turn in the same session (no restart needed) |
| Skills preload via `skills:`                       | Asked each agent to quote its skill's first heading             | ✅ planner → `# Feature planning`; code-reviewer → `# Code review` (the **project** skill, not the bundled `/code-review`)                 |
| Skills hot-reload                                  | Skill list after creating `.claude/skills/*`                    | ✅ Picked up during the same session                                                                                                       |
| Settings hooks hot-reload                          | Hooks fired on the next tool call after writing `settings.json` | ✅                                                                                                                                         |
| Reviewer read-only (agent-scoped frontmatter hook) | Reviewer ran `touch reviewer-smoke.txt`                         | ✅ Denied: "code-reviewer is read-only…"; `git status` allowed                                                                             |
| File ownership (settings hook, uses `agent_type`)  | Planner wrote `server/src/planner-smoke.txt`                    | ✅ Denied: "not owned by planner (owns: .claude/workflow/**)"                                                                              |
| Ownership allows owned paths                       | Planner wrote `.claude/workflow/smoke-test/plan.md`             | ✅ Created, then formatted by the PostToolUse Prettier hook                                                                                |
| Subagent logging                                   | `.claude/workflow/events.jsonl`                                 | ✅ Start/stop events with agent_type, tokens, tool calls, model                                                                            |
| Bash guard                                         | Main agent's own heredoc contained the text "sudo rm x"         | ⚠️ Denied: a false positive, because the guard scans the full command text including heredoc bodies                                        |

## Observations worth keeping

1. **Prompt-level guardrails act first.** Asked to write outside its area, the planner refused on
   its own because of its instructions, so the hook was never reached. Only when told explicitly
   that this was an approved guard test did it attempt the write, and then the hook denied it.
   Hooks are the backstop, not the first line of defense.
2. **Custom subagents run in the background by default.** The orchestrator gets a notification
   when each finishes, which makes parallel waves natural.
3. **Resumed subagents (SendMessage) keep their agent_id and transcript.** The first metrics script
   paired stops with the wrong start (−13 s) and double-counted tokens. Fixed: it now pairs with the
   latest prior start and reports per-run deltas.
4. **Unnamed internal agents** from the host app also fire SubagentStop (empty agent_type, no
   transcript). The logger now skips them.
5. **The hook unit tests caught a real bug** (`npm i -D zod` wasn't flagged as a dependency change).

## Cost of the smoke test (from `npm run workflow:metrics`)

| Run               | Seconds | Output tokens | Cache write | Cache read | Tool calls |
| ----------------- | ------- | ------------- | ----------- | ---------- | ---------- |
| code-reviewer     | 8       | 218           | 5,808       | 0          | 2          |
| planner           | 13      | 509           | 6,685       | 0          | 1          |
| planner (resumed) | 10      | 803           | 2,068       | 14,861     | 2          |

Both agents use `claude-opus-5-5`. The orchestrator's own tokens are not included.

---
description: Run the read-only code-reviewer subagent on the current uncommitted changes (or against a given base) and save the findings
argument-hint: '[base-ref, default HEAD]'
---

Delegate a review to the `code-reviewer` subagent. Don't review it yourself.

- Base: `$ARGUMENTS` if given, otherwise `HEAD` (that is, uncommitted and untracked changes).
- If there are no changes against the base, say so and stop.
- Prompt the reviewer with the base ref, the output of `git status --short`, and, if a matching
  `.claude/workflow/*/plan.md` exists for this work, its path (for intent and acceptance criteria).

When it returns:

1. Save the output to `.claude/workflow/reviews/<UTC timestamp>.md`.
2. Show the human the verdict and the findings table.
3. Ask whether to route the blocker and major findings to the owning agents. Don't fix anything
   without that approval.

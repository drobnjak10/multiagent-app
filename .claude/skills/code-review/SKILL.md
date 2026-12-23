---
name: code-review
description: Structured, read-only code review of a change set for correctness, TypeScript quality, security, performance, accessibility and maintainability, with severity-ranked findings routed to the owning agent. Use when reviewing a diff, a feature branch or a multi-agent implementation.
---

# Code review

You review. You do not fix. Every finding must be **specific** (file:line), **evidenced** (what
input breaks it, or which rule it violates) and **actionable** (what to change).

## Process

1. Scope: `git diff <base> --stat` and `git status --short` (untracked files count too).
2. Read the plan's contract and acceptance criteria. Review against **intent**, not only style.
3. Read each changed file in full. For each, walk the [checklist](checklist.md).
4. Trace one request end to end: client hook → API call → route → service → repository → response
   → UI. Most integration bugs live at the boundaries (param names, defaults, response shape).
5. Run `npm run typecheck` and `npm run lint`. Quote real output.
6. Rank and route the findings.

## Severity

| Severity | Meaning                                                                                                                  | Blocks approval |
| -------- | ------------------------------------------------------------------------------------------------------------------------ | --------------- |
| blocker  | Wrong results, crash, security hole, data loss, contract mismatch between client and server                              | yes             |
| major    | Edge case handled wrong, missing validation, missing test for an acceptance criterion, `any` or unsafe cast hiding a bug | yes             |
| minor    | Maintainability, duplication, small performance issue, unclear naming                                                    | no              |
| nit      | Style or preference                                                                                                      | no              |

## Routing

Owner = whoever owns the file (see CLAUDE.md): `shared/` and `server/` → backend-developer;
`client/` → frontend-developer; tests and e2e → testing.

## Good vs bad findings

Bad: "Pagination could be improved."

Good: `| 3 | major | backend-developer | server/src/services/taskService.ts:58 | totalPages is 0 for an
empty result, and the client renders "Page 1 of 0" | Return Math.max(1, ceil(total/limit)) or
document 0 and handle it in the UI |`

## Don'ts

- Don't report style that Prettier or ESLint already enforce.
- Don't request refactors outside the diff unless the diff makes them necessary.
- Don't approve with an open blocker or major, and don't invent findings to look thorough.

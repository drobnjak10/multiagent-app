# CLAUDE.md

Project rules for Claude Code and all subagents. Keep this file short; detailed how-tos live in `.claude/skills/`.

## What this is

This is a proof of concept for multi-agent software development with Claude Code. The demo app is a Task Management app. It is meant for demonstration and learning, not production, so prefer simple, readable code over clever abstractions.

## Layout (npm workspaces)

| Path       | What                                                         | Owner agent        |
| ---------- | ------------------------------------------------------------ | ------------------ |
| `shared/`  | Zod schemas + inferred types: the API contract               | backend-developer  |
| `server/`  | Express + TypeScript API (routes → services → repositories)  | backend-developer  |
| `client/`  | React + Vite + TS + Tailwind + React Router + TanStack Query | frontend-developer |
| `e2e/`     | Playwright end-to-end tests                                  | testing            |
| `docs/`    | Architecture, agents, skills, orchestration, evaluation docs | main agent         |
| `.claude/` | Agents, skills, commands, hooks, workflow run artifacts      | main agent         |

Test files (`*.test.ts`, `*.test.tsx`) sit next to the code they test. The **testing** agent owns them.

## Commands

```bash
npm run dev          # API on :3001 + web on :5173 (Vite proxies /api)
npm test             # Vitest in every workspace
npm run typecheck    # tsc --noEmit in every workspace
npm run lint         # ESLint (flat config at repo root)
npm run format       # Prettier
```

Run one workspace with `-w`, for example `npm test -w server`.

## Conventions

- **Contract first.** Change request and response shapes in `shared/src` before changing server or client. Never duplicate API types on the client; import them from `@app/shared`.
- **Validation:** parse every request body and query on the server with the shared Zod schemas. Errors use the shape `{ error: { code, message, details? } }`.
- **Server layering:** routes are thin (parse, call the service, respond). Services hold the business logic. Repositories hide storage, and the current storage is in memory.
- **Client:** all server state goes through TanStack Query hooks in `client/src/hooks`. Fetch calls live only in `client/src/api`. Components stay presentational where practical.
- **TypeScript:** `strict` is on. Don't use `any`, `@ts-ignore` or non-null assertions, except for the root element in `main.tsx`.
- Imports inside `server/` use `.js` extensions (ESM).
- Keep diffs focused. Don't reformat files you didn't otherwise change.

## Definition of done

1. `npm run typecheck`, `npm run lint` and `npm test` pass.
2. New behaviour has tests.
3. Acceptance criteria in the feature plan are checked off.

## Safety

- Never run destructive commands (`rm -rf`, `git reset --hard`, `git push --force`, dropping data) without explicit human approval.
- Don't add dependencies without saying why in your report.
- Agents only edit files in their own area (table above). If a change is needed elsewhere, report it to the main agent instead of making it.

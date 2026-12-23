# Multi-agent development with Claude Code: a proof of concept

Five specialized Claude Code subagents (planner, backend developer, frontend developer, testing, code reviewer) plan,
build, test and review features in a small React + Express Task Management app. The orchestration uses only native
Claude Code features: subagents, skills, a slash command, hooks and `CLAUDE.md`.

**Headline result:** the feature _"task filtering by status, searching by title, and pagination"_ was planned, implemented in
parallel, tested (19/19 acceptance criteria), reviewed and fixed in **~16 minutes**, with **two human decisions** (approve the
plan, approve the commit). See the [evaluation](docs/evaluation.md).

## Quick start

Requires Node 22+.

```bash
npm install
```

```bash
npm run dev
```

Open http://localhost:5173 (the API runs on :3001; data is in memory and resets on restart).

```bash
npm test
```

```bash
npm run test:e2e
```

`npm test` runs server, client and hook tests; `npm run test:e2e` runs Playwright (first time: `npx playwright install chromium`).

## Run the multi-agent workflow

In Claude Code, in this folder (preferably a fresh session):

```
/implement-feature <your feature request>
```

The orchestrator runs: planner → **your approval** → contract → backend ∥ frontend → testing → review → fix loop → report.
Artifacts land in `.claude/workflow/<slug>/`. Per-agent time and tokens:

```bash
npm run workflow:metrics
```

Review uncommitted changes with the read-only reviewer: `/review-changes`.

## Layout

```
shared/   Zod API contract (types + validation)      client/  React 19 · Vite · Tailwind · TanStack Query
server/   Express 5 API, in-memory repository         e2e/     Playwright (desktop + mobile)
CLAUDE.md project rules for every agent               .claude/ agents · skills · commands · hooks · workflow runs
docs/     documentation (below)                       scripts/ workflow-metrics.mjs
```

## Documentation

| Doc                                       | What's inside                                                                                   |
| ----------------------------------------- | ----------------------------------------------------------------------------------------------- |
| [architecture.md](docs/architecture.md)   | App and Claude Code layers, hooks, capability map (what each feature is for and when to use it) |
| [agents.md](docs/agents.md)               | The five agents: config, models, ownership, guardrails, observed behaviour                      |
| [skills.md](docs/skills.md)               | The five skills, how they load, how to write good ones                                          |
| [orchestration.md](docs/orchestration.md) | The `/implement-feature` workflow and the demo run timeline                                     |
| [experiments.md](docs/experiments.md)     | 11 experiments: what we tried, what happened, what we concluded                                 |
| [evaluation.md](docs/evaluation.md)       | Time, quality, issues, coverage, intervention, tokens, reliability, lessons                     |
| [demo-guide.md](docs/demo-guide.md)       | Presentation script (25 and 10 min versions)                                                    |

## Scripts

| Command                                                 | Purpose                                            |
| ------------------------------------------------------- | -------------------------------------------------- |
| `npm run dev`                                           | API + web with hot reload                          |
| `npm test`                                              | All unit/integration tests (server, client, hooks) |
| `npm run test:e2e`                                      | Playwright end-to-end tests                        |
| `npm run typecheck` / `npm run lint` / `npm run format` | Quality checks                                     |
| `npm run workflow:metrics -- --since <ISO>`             | Per-subagent duration, tokens and tool calls       |

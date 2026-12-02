# Architecture

This repository has two layers:

1. **The demo application**: a small Task Management app (React + Vite frontend, Express backend).
2. **The AI development environment**: Claude Code configuration (`CLAUDE.md`, `.claude/`) that lets
   specialized agents build features in the app.

The app is deliberately simple. It exists so the agent workflow has realistic work to do.

```mermaid
flowchart LR
  subgraph App["Demo application (npm workspaces)"]
    C["client/<br/>React 19 · Vite · Tailwind 4<br/>React Router · TanStack Query"]
    S["server/<br/>Express 5 · TypeScript"]
    SH["shared/<br/>Zod schemas + types<br/>(API contract)"]
    C -- "HTTP /api (Vite proxy)" --> S
    C -. imports types .-> SH
    S -. validates with .-> SH
  end
  subgraph CC["Claude Code layer"]
    MD["CLAUDE.md<br/>project rules"]
    AG[".claude/agents/<br/>5 subagents"]
    SK[".claude/skills/<br/>5 skills"]
    CMD[".claude/commands/<br/>/implement-feature<br/>/review-changes"]
    HK[".claude/hooks/ + settings.json<br/>guards · ownership · format · metrics"]
    WF[".claude/workflow/&lt;slug&gt;/<br/>plan · status · review · report"]
  end
  CC -->|"builds & reviews"| App
```

## 1. Application

### Repository layout

| Path       | Contents                                                 | Owner agent        |
| ---------- | -------------------------------------------------------- | ------------------ |
| `shared/`  | Zod schemas and inferred types: the single API contract  | backend-developer  |
| `server/`  | Express API: routes → services → repositories            | backend-developer  |
| `client/`  | React SPA: api → hooks → components → pages              | frontend-developer |
| `e2e/`     | Playwright tests (desktop + mobile projects)             | testing            |
| `scripts/` | `workflow-metrics.mjs` (per-agent time and token report) | main agent         |
| `docs/`    | This documentation                                       | main agent         |

npm workspaces give one install, one `npm test`, and direct TypeScript imports of `@app/shared` from both sides
without a build step (Vite and `tsx` read the `.ts` sources directly).

### Contract first: `shared/`

The core design choice is that **the API contract is code, not documentation**:

- `createTaskSchema`, `updateTaskSchema` and `listTasksQuerySchema` validate requests **on the server**
  (`parseOrThrow` in `server/src/validation.ts`) and type requests **on the client** (`z.input<…>`).
- Response types (`Task`, `TaskStats`, `Paginated<T>`) are shared, so a contract change shows up as type errors
  on both sides.

This matters most for multi-agent work: once the contract wave is done, the backend and frontend agents can
work in parallel against a fixed, typed interface without talking to each other.

### Server

```
routes/        thin HTTP layer: parse → call service → respond (Express 5 forwards async errors)
services/      business rules, NotFoundError
repositories/  TaskRepository interface + InMemoryTaskRepository (+ deterministic seed data)
middleware/    errorHandler / notFoundHandler: one error format for everything
```

- **Endpoints:** `GET /api/tasks?status&search&page&limit` (paginated envelope), `GET /api/tasks/stats`,
  `GET|PATCH|DELETE /api/tasks/:id`, `POST /api/tasks`, `GET /api/health`.
- **Error format:** `{ error: { code, message, details? } }` with codes `VALIDATION_ERROR` (400), `BAD_REQUEST`
  (malformed JSON), `NOT_FOUND` (404) and `INTERNAL_ERROR` (500, details logged on the server and never sent to the client).
- **Persistence:** in memory by design (the PoC doesn't need durability, and tests stay fast and isolated). MongoDB
  can be added by implementing `TaskRepository` (`findAll`, `findMany`, `findById`, `create`, `update`, `delete`).
  Services and routes would not change.
- **Seed data:** 12 tasks with ids `seed-01…12`, one hour apart, so tests can assert exact ids and pages.

### Client

```
api/         fetch wrapper (ApiError) + tasksApi; the only place that knows URLs
hooks/       TanStack Query hooks; query keys under ['tasks'] so one invalidation refreshes list + stats
components/  presentational: StatsCards, TaskCard/List, TaskForm, TaskFilters, Pagination, Modal, Button
pages/       DashboardPage wires hooks, URL state and dialogs; NotFoundPage
lib/         labels, date formatting, QueryClient factory
```

- **Server state** lives only in TanStack Query. **UI state** (filters, search, page) lives in **URL search params**,
  so it survives reload, can be shared as a link and works with Back. Dialog state is local `useState`.
- The form validates with the **same Zod schema** as the server, so the two can't drift apart.
- `keepPreviousData` avoids flicker while paging or filtering.

### Testing architecture

| Level                 | Tool                           | Where                         | Notes                                                                                                  |
| --------------------- | ------------------------------ | ----------------------------- | ------------------------------------------------------------------------------------------------------ |
| Server unit           | Vitest                         | next to repositories/services | in-memory repo with injectable clock and id generator                                                  |
| Server HTTP           | Vitest + Supertest             | `server/src/routes/*.test.ts` | fresh app + seed data per test                                                                         |
| Client component/page | Vitest + React Testing Library | next to components/pages      | `installFakeApi()` stubs `fetch` with an in-memory API that implements the contract                    |
| End to end            | Playwright                     | `e2e/`                        | starts both servers; desktop + Pixel 7 projects; serial (`workers: 1`) because the API state is shared |
| Hooks                 | `node --test`                  | `.claude/hooks/tests/`        | unit tests plus "pipe JSON on stdin like Claude Code" tests                                            |

Current totals: server 89, client 65, hooks 26, e2e 14 (7 specs × 2 projects). Line coverage: server 99.0%, client 98.1%.

## 2. Claude Code layer

| Piece                | Location                                        | Role                                                                                                                                                                    |
| -------------------- | ----------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Project instructions | `CLAUDE.md`                                     | Layout, file ownership table, conventions, definition of done and safety rules. Loaded by the main agent and every subagent.                                            |
| Subagents            | `.claude/agents/*.md`                           | planner, backend-developer, frontend-developer, testing and code-reviewer, each with its own tools, model, preloaded skills and guardrails. See [agents.md](agents.md). |
| Skills               | `.claude/skills/*/SKILL.md`                     | Reusable know-how (planning, API patterns, tests, review, implementation workflow). See [skills.md](skills.md).                                                         |
| Commands             | `.claude/commands/*.md`                         | `/implement-feature` (the orchestration playbook), `/review-changes`. See [orchestration.md](orchestration.md).                                                         |
| Hooks                | `.claude/settings.json` + `.claude/hooks/*.mjs` | Deterministic guardrails and telemetry (below).                                                                                                                         |
| Workflow artifacts   | `.claude/workflow/<slug>/`                      | The run's shared memory: `plan.md`, `status.md`, `test-report.md`, `review.md`, `report.md`, plus `events.jsonl`.                                                       |

### Hooks

| Event                                              | Script                  | Purpose                                                                                                                                                                        |
| -------------------------------------------------- | ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| PreToolUse `Bash`                                  | `guard-bash.mjs`        | **Deny** `sudo`, force-push and `curl \| sh`. **Ask a human** before recursive `rm`, push, commit, hard reset, `git clean`, adding or removing dependencies, or dropping data. |
| PreToolUse `Edit\|Write\|MultiEdit\|NotebookEdit`  | `enforce-ownership.mjs` | Uses `agent_type` to stop a subagent writing outside its owned paths. This is what makes parallel agents safe.                                                                 |
| PreToolUse `Bash` (code-reviewer frontmatter only) | `reviewer-readonly.mjs` | Allowlist of read-only commands for the reviewer.                                                                                                                              |
| PostToolUse `Edit\|Write\|MultiEdit`               | `format-on-edit.mjs`    | Runs Prettier on the edited file. Agents never spend turns on formatting.                                                                                                      |
| SubagentStart / SubagentStop                       | `log-subagent.mjs`      | Appends to `.claude/workflow/events.jsonl` with the agent, timestamps, and on stop the token usage and tool calls read from the subagent transcript.                           |

All hook scripts are dependency-free Node, read JSON on stdin, and fail open (the normal permission system still applies)
if their input is unreadable. `settings.json` also pre-approves only test, lint, typecheck and read-only git commands,
and denies reading `.env*`.

## 3. Claude Code capabilities: practical value and when to use them

| Capability                | How it's used here                                                                                              | Practical value                                                                                                 | Use it when…                                                                                                            |
| ------------------------- | --------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| **CLAUDE.md**             | Ownership table, conventions, definition of done, safety rules                                                  | Every agent starts with the same ground rules at near-zero prompt cost                                          | Always. Keep it short; move detailed how-tos into skills                                                                |
| **Custom subagents**      | 5 role agents with restricted tools, models and skills                                                          | Focused context per role, cheaper models for routine work, isolation of large reads from the orchestrator       | A task has a clear role boundary or benefits from a fresh, isolated context                                             |
| **Skills**                | 5 skills, preloaded per agent via `skills:`                                                                     | Team conventions written once, applied consistently by every agent                                              | Knowledge is reused across tasks or agents (patterns, checklists, templates)                                            |
| **Custom slash commands** | `/implement-feature`, `/review-changes`                                                                         | A repeatable, reviewable playbook started by one line                                                           | The same multi-step procedure runs again and again                                                                      |
| **Hooks**                 | Guards, ownership, formatting, telemetry                                                                        | Deterministic enforcement that doesn't depend on the model "remembering" a rule                                 | A rule must _always_ hold (safety, ownership), or you need side effects (format, logging)                               |
| **Planning**              | Planner subagent + human approval gate; the project itself started with "inspect → propose → wait for approval" | Catches wrong assumptions before code is written                                                                | Changes span several files or owners, or are risky. _Native plan mode (`EnterPlanMode`) was not exercised in this PoC._ |
| **Agent delegation**      | The orchestrator delegates every implementation step                                                            | The orchestrator keeps a small role: sequencing, gates, decisions                                               | Work splits into independent, well-specified units                                                                      |
| **Parallel execution**    | `backend ∥ frontend`, `testing ∥ testing`, `fix ∥ fix`                                                          | ~132 s saved in the demo run                                                                                    | Units touch disjoint files (enforced by the ownership hook)                                                             |
| **Context management**    | File handoffs (`plan.md`, `review.md`), resuming agents with `SendMessage`, short structured hand-backs         | Subagents read large amounts of code without filling the orchestrator's context; resumed agents skip re-reading | Always: but see the [evaluation](evaluation.md) note on orchestrator cost in long sessions                              |

#!/usr/bin/env node
// Summarize .claude/workflow/events.jsonl: per-subagent runs, wall-clock duration, tokens, tool calls.
// Usage: node scripts/workflow-metrics.mjs [--since ISO] [--until ISO] [--json]
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const opt = (name) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};
const since = opt('--since');
const until = opt('--until');
const file = path.resolve('.claude/workflow/events.jsonl');

if (!existsSync(file)) {
  console.error(`No events yet (${file}). Run a workflow first.`);
  process.exit(1);
}

const events = readFileSync(file, 'utf8')
  .split('\n')
  .filter(Boolean)
  .map((l) => JSON.parse(l))
  .sort((a, b) => a.ts.localeCompare(b.ts));

// A resumed subagent (SendMessage) keeps its agent_id and its transcript keeps growing, so:
// - pair each stop with the latest start before it;
// - its usage is cumulative, so report the delta since the previous stop of the same agent.
// Computed over ALL events, then filtered by --since/--until, so deltas stay correct.
const KEYS = [
  'input_tokens',
  'cache_creation_input_tokens',
  'cache_read_input_tokens',
  'output_tokens',
  'tool_calls',
];
const lastStart = new Map();
const lastUsage = new Map();
const allRuns = [];
for (const e of events) {
  if (e.event === 'SubagentStart') {
    lastStart.set(e.agent_id, e);
    continue;
  }
  if (e.event !== 'SubagentStop') continue;
  const start = lastStart.get(e.agent_id);
  const total = e.usage ?? {};
  const prev = lastUsage.get(e.agent_id) ?? {};
  const delta = Object.fromEntries(KEYS.map((k) => [k, (total[k] ?? 0) - (prev[k] ?? 0)]));
  if (e.usage) lastUsage.set(e.agent_id, total);
  allRuns.push({
    agent: e.agent_type ?? '?',
    agent_id: e.agent_id,
    resumed: prev.output_tokens !== undefined,
    started: start?.ts ?? null,
    stopped: e.ts,
    seconds: start ? Math.round((Date.parse(e.ts) - Date.parse(start.ts)) / 1000) : null,
    input: delta.input_tokens,
    cache_write: delta.cache_creation_input_tokens,
    cache_read: delta.cache_read_input_tokens,
    output: delta.output_tokens,
    tool_calls: delta.tool_calls,
    models: (total.models ?? []).join(','),
  });
}
const runs = allRuns.filter(
  (r) => (!since || r.stopped >= since) && (!until || r.stopped <= until),
);

if (args.includes('--json')) {
  console.log(JSON.stringify(runs, null, 2));
  process.exit(0);
}

const fmt = (n) => (n === null ? '–' : n.toLocaleString('en-US'));
const header = [
  'agent',
  'started',
  'sec',
  'input',
  'cache_write',
  'cache_read',
  'output',
  'tools',
  'model',
];
const rows = runs.map((r) => [
  r.resumed ? `${r.agent} (resumed)` : r.agent,
  r.started ?? '–',
  fmt(r.seconds),
  fmt(r.input),
  fmt(r.cache_write),
  fmt(r.cache_read),
  fmt(r.output),
  fmt(r.tool_calls),
  r.models,
]);
const totals = runs.reduce(
  (t, r) => ({
    ...t,
    seconds: t.seconds + (r.seconds ?? 0),
    input: t.input + r.input,
    cache_write: t.cache_write + r.cache_write,
    cache_read: t.cache_read + r.cache_read,
    output: t.output + r.output,
    tool_calls: t.tool_calls + r.tool_calls,
  }),
  { seconds: 0, input: 0, cache_write: 0, cache_read: 0, output: 0, tool_calls: 0 },
);
rows.push([
  'TOTAL',
  '',
  fmt(totals.seconds),
  fmt(totals.input),
  fmt(totals.cache_write),
  fmt(totals.cache_read),
  fmt(totals.output),
  fmt(totals.tool_calls),
  '',
]);

console.log(`| ${header.join(' | ')} |`);
console.log(`| ${header.map(() => '---').join(' | ')} |`);
for (const r of rows) console.log(`| ${r.join(' | ')} |`);
console.log(
  '\nSeconds are per subagent run; parallel runs overlap, so TOTAL sec is agent-time, not wall-clock.',
);
console.log(
  'Tokens cover subagents only; the orchestrator (main session) is not included — see /cost.',
);

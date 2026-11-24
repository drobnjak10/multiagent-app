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
  .filter((e) => (!since || e.ts >= since) && (!until || e.ts <= until));

const starts = new Map(
  events.filter((e) => e.event === 'SubagentStart').map((e) => [e.agent_id, e]),
);
const runs = events
  .filter((e) => e.event === 'SubagentStop')
  .map((stop) => {
    const start = starts.get(stop.agent_id);
    const u = stop.usage ?? {};
    return {
      agent: stop.agent_type ?? '?',
      started: start?.ts ?? null,
      seconds: start ? Math.round((Date.parse(stop.ts) - Date.parse(start.ts)) / 1000) : null,
      input: u.input_tokens ?? 0,
      cache_write: u.cache_creation_input_tokens ?? 0,
      cache_read: u.cache_read_input_tokens ?? 0,
      output: u.output_tokens ?? 0,
      tool_calls: u.tool_calls ?? 0,
      models: (u.models ?? []).join(','),
    };
  });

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
  r.agent,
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

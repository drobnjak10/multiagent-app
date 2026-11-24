#!/usr/bin/env node
// SubagentStart / SubagentStop: append an event line to .claude/workflow/events.jsonl.
// On stop, also sum token usage and tool calls from the subagent's own transcript.
// This is the raw data behind scripts/workflow-metrics.mjs and docs/evaluation.md.
import { appendFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { isMain, projectDir, readInput } from './lib.mjs';

export function summarizeTranscript(file) {
  const usage = {
    input_tokens: 0,
    output_tokens: 0,
    cache_creation_input_tokens: 0,
    cache_read_input_tokens: 0,
  };
  const byMessage = new Map();
  const toolUseIds = new Set();
  const models = new Set();
  if (!file || !existsSync(file)) return null;
  for (const line of readFileSync(file, 'utf8').split('\n')) {
    if (!line.trim()) continue;
    let entry;
    try {
      entry = JSON.parse(line);
    } catch {
      continue;
    }
    const message = entry?.message;
    if (entry?.type !== 'assistant' || !message) continue;
    if (message.model) models.add(message.model);
    // A streamed message can be logged on several lines; keep the last usage per message id.
    if (message.usage) byMessage.set(message.id ?? `${byMessage.size}`, message.usage);
    for (const block of Array.isArray(message.content) ? message.content : []) {
      if (block?.type === 'tool_use' && block.id) toolUseIds.add(block.id);
    }
  }
  for (const u of byMessage.values())
    for (const key of Object.keys(usage)) usage[key] += Number(u[key] ?? 0);
  return {
    ...usage,
    assistant_messages: byMessage.size,
    tool_calls: toolUseIds.size,
    models: [...models],
  };
}

if (isMain(import.meta.url)) {
  const input = await readInput();
  // Unnamed agents are internal helpers of the host app (no agent_type, no transcript): not workflow data.
  if (!input?.agent_type) process.exit(0);
  const event = {
    ts: new Date().toISOString(),
    event: input.hook_event_name,
    agent_type: input.agent_type ?? null,
    agent_id: input.agent_id ?? null,
    session_id: input.session_id ?? null,
  };
  if (input.hook_event_name === 'SubagentStop') {
    event.usage = summarizeTranscript(input.agent_transcript_path);
  }
  const dir = path.join(projectDir(input), '.claude', 'workflow');
  mkdirSync(dir, { recursive: true });
  appendFileSync(path.join(dir, 'events.jsonl'), `${JSON.stringify(event)}\n`);
}

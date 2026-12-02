#!/usr/bin/env node
// PreToolUse(Bash): hard-deny dangerous commands; ask a human before destructive or
// outward-facing ones. Applies to the main agent and every subagent.
// Fails open (exit 0, no decision) on unreadable input: the normal permission system still applies.
import { decide, isMain, readInput } from './lib.mjs';

export const DENY = [
  [/\bsudo\b/, 'sudo is not allowed in this project'],
  [/\brm\s+-[a-z]*r[a-z]*f?[a-z]*\s+(\/|~|\$HOME)(\s|$)/i, 'Recursive delete of / or home'],
  [/\bgit\s+push\b.*\s(--force\b|-f\b|--force-with-lease\b)/, 'Force push is not allowed'],
  [/\b(curl|wget)\b[^|]*\|\s*(ba|z)?sh\b/, 'Piping a download into a shell is not allowed'],
];

export const ASK = [
  [/\brm\s+-[a-z]*r/i, 'Recursive delete'],
  [/\bgit\s+push\b/, 'Pushes to a remote'],
  [/\bgit\s+commit\b/, 'Creates a commit (commits need human approval)'],
  [/\bgit\s+reset\s+--hard\b/, 'Discards local changes'],
  [/\bgit\s+clean\s+-[a-z]*f/, 'Deletes untracked files'],
  [/\bgit\s+(checkout|restore)\s+(--\s|\.)/, 'Discards working tree changes'],
  [/\bgit\s+branch\s+-D\b/, 'Force-deletes a branch'],
  [/\bgit\s+rebase\b/, 'Rewrites history'],
  [/\bnpm\s+(uninstall|remove|rm|un)\b/, 'Removes a dependency'],
  [/\b(dropDatabase|DROP\s+(TABLE|DATABASE))\b/i, 'Drops data'],
];

// Flags that take a value, so the value isn't mistaken for a package name.
const NPM_FLAGS_WITH_VALUE = new Set(['-w', '--workspace', '--prefix', '--registry', '--tag']);

/** `npm install` alone (from the lockfile) is fine; `npm i -D zod` or `npm install -w server x` adds a dependency. */
export function addsDependency(command) {
  for (const segment of command.split(/&&|\|\||;|\|/)) {
    const tokens = segment.trim().split(/\s+/);
    const npm = tokens.indexOf('npm');
    if (npm === -1 || !['i', 'install', 'add'].includes(tokens[npm + 1])) continue;
    const rest = tokens.slice(npm + 2);
    for (let i = 0; i < rest.length; i++) {
      if (NPM_FLAGS_WITH_VALUE.has(rest[i])) i++;
      else if (!rest[i].startsWith('-')) return true;
    }
  }
  return false;
}

export function classify(command) {
  for (const [re, reason] of DENY) if (re.test(command)) return ['deny', reason];
  for (const [re, reason] of ASK) if (re.test(command)) return ['ask', reason];
  if (addsDependency(command)) return ['ask', 'Adds a dependency'];
  return null;
}

if (isMain(import.meta.url)) {
  const input = await readInput();
  const command = input?.tool_input?.command;
  if (typeof command !== 'string') process.exit(0);
  const result = classify(command);
  if (!result) process.exit(0);
  const [decision, reason] = result;
  const who = input.agent_type ? ` (requested by subagent "${input.agent_type}")` : '';
  decide(decision, `${reason}${who}: ${command.slice(0, 200)}`);
}

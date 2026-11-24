#!/usr/bin/env node
// Agent-scoped PreToolUse(Bash) hook, declared in code-reviewer.md frontmatter.
// Allows only read-only commands so the reviewer can gather evidence but never change the tree.
import { decide, isMain, readInput } from './lib.mjs';

const ALLOWED = [
  /^git (diff|log|show|status|blame|rev-parse|ls-files)\b/,
  /^(ls|cat|head|tail|wc|grep|rg|pwd|echo|sort|uniq|diff)\b/,
  /^find\b(?!.*\s-(delete|exec|execdir|ok)\b)/,
  /^npm (test|run (typecheck|lint|test|format:check))\b/,
  /^npm (test|run [\w:-]+) -w (server|client|shared)\b/,
  /^npx (vitest run|tsc\b|playwright test)\b/,
  /^npx eslint\b(?!.*--fix)/,
  /^node --test\b/,
  /^cd [\w./-]+$/,
];

export function isReadOnly(command) {
  // Harmless stderr redirect; anything else that writes a file is rejected below.
  const cleaned = command.replace(/\s2>&1/g, '').replace(/\s2>\/dev\/null/g, '');
  if (/[^|]>|>>|\btee\b|\$\(|`/.test(cleaned)) return false;
  const segments = cleaned
    .split(/&&|\|\||;|\|/)
    .map((s) => s.trim())
    .filter(Boolean);
  return segments.length > 0 && segments.every((s) => ALLOWED.some((re) => re.test(s)));
}

if (isMain(import.meta.url)) {
  const input = await readInput();
  const command = input?.tool_input?.command;
  if (typeof command !== 'string') process.exit(0);
  if (!isReadOnly(command)) {
    decide(
      'deny',
      `code-reviewer is read-only. Allowed: git diff/log/show/status, grep/cat/ls/find, tests, typecheck, lint (no --fix). Blocked: ${command.slice(0, 200)}`,
    );
  }
}

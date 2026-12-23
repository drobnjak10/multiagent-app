#!/usr/bin/env node
// PostToolUse(Edit|Write|MultiEdit): run Prettier on the edited file so agents never
// spend turns (or tokens) on formatting. Silent on success; never blocks.
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { projectDir, readInput, relativeToProject } from './lib.mjs';

const FORMATTABLE = /\.(ts|tsx|js|mjs|cjs|json|css|md|html)$/;

const input = await readInput();
const filePath = input?.tool_input?.file_path;
if (typeof filePath !== 'string' || !FORMATTABLE.test(filePath)) process.exit(0);
const rel = relativeToProject(input, filePath);
if (rel === null || rel.includes('node_modules/')) process.exit(0);

const prettier = path.join(projectDir(input), 'node_modules', '.bin', 'prettier');
if (!existsSync(prettier)) process.exit(0);
try {
  execFileSync(prettier, ['--write', '--log-level', 'warn', filePath], {
    cwd: projectDir(input),
    stdio: ['ignore', 'ignore', 'pipe'],
    timeout: 20_000,
  });
} catch (error) {
  // Syntax errors etc.: tell Claude, but don't block. The file is already written.
  process.stderr.write(
    `prettier could not format ${rel}: ${String(error.stderr ?? error.message).slice(0, 500)}`,
  );
}

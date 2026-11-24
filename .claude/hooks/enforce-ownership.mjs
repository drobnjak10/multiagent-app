#!/usr/bin/env node
// PreToolUse(Edit|Write|MultiEdit|NotebookEdit): each project subagent may only write the files
// it owns, so parallel agents can never edit the same file. The main agent and built-in
// subagents (no matching rule) are not restricted.
import { decide, isMain, readInput, relativeToProject } from './lib.mjs';

const isTestFile = (p) => /\.test\.(ts|tsx)$/.test(p);
const isTestSupport = (p) => /^(client|server)\/src\/test\//.test(p) || p.startsWith('e2e/');

export const OWNERSHIP = {
  planner: { describe: '.claude/workflow/**', allows: (p) => p.startsWith('.claude/workflow/') },
  'backend-developer': {
    describe: 'shared/**, server/**',
    allows: (p) => p.startsWith('shared/') || p.startsWith('server/'),
  },
  'frontend-developer': { describe: 'client/**', allows: (p) => p.startsWith('client/') },
  testing: {
    describe: '**/*.test.ts(x), e2e/**, */src/test/**',
    allows: (p) => isTestFile(p) || isTestSupport(p),
  },
  'code-reviewer': { describe: 'nothing (read-only)', allows: () => false },
};

export function check(agentType, relPath) {
  const rule = OWNERSHIP[agentType];
  if (!rule) return null; // main agent or a non-project subagent
  if (relPath === null) return `outside the project directory`;
  if (relPath.startsWith('node_modules/') || relPath.includes('/node_modules/'))
    return 'node_modules is never edited';
  return rule.allows(relPath) ? null : `not owned by ${agentType} (owns: ${rule.describe})`;
}

if (isMain(import.meta.url)) {
  const input = await readInput();
  const agentType = input?.agent_type;
  const filePath = input?.tool_input?.file_path ?? input?.tool_input?.notebook_path;
  if (!agentType || typeof filePath !== 'string') process.exit(0);
  const problem = check(agentType, relativeToProject(input, filePath));
  if (problem) {
    decide(
      'deny',
      `File ownership: ${filePath} is ${problem}. Do not work around this; describe the needed change in your hand-back so the orchestrator can route it.`,
    );
  }
}

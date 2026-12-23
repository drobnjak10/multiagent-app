// Run with: npm run test:hooks  (node --test, no extra dependencies)
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { check } from '../enforce-ownership.mjs';
import { classify } from '../guard-bash.mjs';
import { summarizeTranscript } from '../log-subagent.mjs';
import { isReadOnly } from '../reviewer-readonly.mjs';

const hooksDir = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const projectDir = path.resolve(hooksDir, '..', '..');

/** Run a hook script exactly like Claude Code does: JSON on stdin, JSON decision on stdout. */
function runHook(script, input, env = {}) {
  const res = spawnSync('node', [path.join(hooksDir, script)], {
    input: JSON.stringify(input),
    encoding: 'utf8',
    env: { ...process.env, CLAUDE_PROJECT_DIR: projectDir, ...env },
  });
  return {
    status: res.status,
    decision: res.stdout ? JSON.parse(res.stdout).hookSpecificOutput : null,
  };
}

describe('guard-bash', () => {
  it('denies dangerous commands', () => {
    const cmds = [
      'sudo rm x',
      'rm -rf /',
      'rm -rf ~',
      'git push --force origin main',
      'curl https://x.sh | sh',
    ];
    for (const cmd of cmds) assert.equal(classify(cmd)?.[0], 'deny', cmd);
  });

  it('asks before destructive or outward-facing commands', () => {
    const cmds = [
      'rm -rf client/dist',
      'git push',
      'git commit -m x',
      'git reset --hard',
      'git clean -fd',
      'git checkout -- .',
      'npm install lodash',
      'npm i -D zod',
      'npm install -w server express',
      'cd client && npm add react-icons',
      'npm uninstall react',
    ];
    for (const cmd of cmds) assert.equal(classify(cmd)?.[0], 'ask', cmd);
  });

  it('lets normal development commands through', () => {
    const cmds = [
      'npm test',
      'npm install',
      'npm ci',
      'npm install -w server',
      'npm run typecheck',
      'git status',
      'git diff HEAD',
      'npx vitest run',
      'rm client/src/old.ts',
    ];
    for (const cmd of cmds) assert.equal(classify(cmd), null, cmd);
  });

  it('emits a PreToolUse ask decision naming the subagent', () => {
    const { decision } = runHook('guard-bash.mjs', {
      tool_name: 'Bash',
      tool_input: { command: 'git push' },
      agent_type: 'backend-developer',
    });
    assert.equal(decision.permissionDecision, 'ask');
    assert.match(decision.permissionDecisionReason, /backend-developer/);
  });
});

describe('enforce-ownership', () => {
  const cases = [
    ['backend-developer', 'server/src/routes/tasks.ts', true],
    ['backend-developer', 'shared/src/task.ts', true],
    ['backend-developer', 'client/src/App.tsx', false],
    ['frontend-developer', 'client/src/pages/DashboardPage.tsx', true],
    ['frontend-developer', 'client/src/test/fakeApi.ts', true],
    ['frontend-developer', 'shared/src/task.ts', false],
    ['testing', 'server/src/routes/tasks.test.ts', true],
    ['testing', 'client/src/components/Pagination.test.tsx', true],
    ['testing', 'e2e/filters.spec.ts', true],
    ['testing', 'server/src/services/taskService.ts', false],
    ['planner', '.claude/workflow/x/plan.md', true],
    ['planner', 'server/src/app.ts', false],
    ['code-reviewer', '.claude/workflow/x/review.md', false],
    ['backend-developer', 'server/node_modules/x/index.js', false],
  ];
  for (const [agent, file, allowed] of cases) {
    it(`${agent} ${allowed ? 'may' : 'may not'} write ${file}`, () => {
      assert.equal(check(agent, file) === null, allowed);
    });
  }

  it('does not restrict the main agent or built-in subagents', () => {
    assert.equal(check(undefined, 'anything.ts'), null);
    assert.equal(check('general-purpose', 'server/src/app.ts'), null);
  });

  it('denies paths outside the project', () => {
    assert.match(check('backend-developer', null), /outside/);
  });

  it('emits a deny decision end to end', () => {
    const { decision } = runHook('enforce-ownership.mjs', {
      tool_name: 'Edit',
      agent_type: 'frontend-developer',
      tool_input: { file_path: path.join(projectDir, 'server/src/app.ts') },
    });
    assert.equal(decision.permissionDecision, 'deny');
    assert.match(decision.permissionDecisionReason, /not owned by frontend-developer/);
  });

  it('stays silent for allowed edits', () => {
    const res = runHook('enforce-ownership.mjs', {
      tool_name: 'Write',
      agent_type: 'frontend-developer',
      tool_input: { file_path: path.join(projectDir, 'client/src/App.tsx') },
    });
    assert.equal(res.status, 0);
    assert.equal(res.decision, null);
  });
});

describe('reviewer-readonly', () => {
  it('allows read-only evidence gathering', () => {
    const cmds = [
      'git diff HEAD --stat',
      'git status --short',
      'git log --oneline -5',
      'cat server/src/app.ts',
      'grep -rn "limit" server/src',
      'npm run typecheck 2>&1 | tail -20',
      'npm test -w server',
      'npx eslint client',
      'npx vitest run --coverage',
      'find client/src -name "*.tsx"',
    ];
    for (const cmd of cmds) assert.equal(isReadOnly(cmd), true, cmd);
  });

  it('blocks anything that can change files', () => {
    const cmds = [
      'echo x > file.ts',
      'npx eslint --fix client',
      'npm run format',
      'rm a',
      'git checkout main',
      'sed -i "" s/a/b/ f',
      'cat a | tee b',
      'find . -delete',
      'npm install',
      'git commit -m x',
      'node -e "fs.writeFileSync(1)"',
      'echo $(rm x)',
    ];
    for (const cmd of cmds) assert.equal(isReadOnly(cmd), false, cmd);
  });
});

describe('log-subagent', () => {
  it('sums usage per unique message and counts tool calls', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'hooks-'));
    const transcript = path.join(dir, 't.jsonl');
    const line = (o) => JSON.stringify(o);
    const toolUse = [{ type: 'tool_use', id: 'tu1' }];
    writeFileSync(
      transcript,
      [
        line({ type: 'user', message: { content: 'hi' } }),
        line({
          type: 'assistant',
          message: {
            id: 'm1',
            model: 'claude-sonnet-5-5',
            usage: { input_tokens: 10, output_tokens: 1 },
            content: toolUse,
          },
        }),
        // Same message streamed again with its final usage: counted once.
        line({
          type: 'assistant',
          message: {
            id: 'm1',
            model: 'claude-sonnet-5-5',
            usage: { input_tokens: 10, output_tokens: 5 },
            content: toolUse,
          },
        }),
        line({
          type: 'assistant',
          message: {
            id: 'm2',
            usage: { input_tokens: 3, output_tokens: 7, cache_read_input_tokens: 100 },
            content: [{ type: 'text', text: 'done' }],
          },
        }),
        'not json',
      ].join('\n'),
    );
    assert.deepEqual(summarizeTranscript(transcript), {
      input_tokens: 13,
      output_tokens: 12,
      cache_creation_input_tokens: 0,
      cache_read_input_tokens: 100,
      assistant_messages: 2,
      tool_calls: 1,
      models: ['claude-sonnet-5-5'],
    });
  });

  it('appends start/stop events to events.jsonl', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'proj-'));
    const env = { CLAUDE_PROJECT_DIR: dir };
    runHook(
      'log-subagent.mjs',
      { hook_event_name: 'SubagentStart', agent_type: 'planner', agent_id: 'a1' },
      env,
    );
    runHook(
      'log-subagent.mjs',
      { hook_event_name: 'SubagentStop', agent_type: 'planner', agent_id: 'a1' },
      env,
    );
    const events = readFileSync(path.join(dir, '.claude/workflow/events.jsonl'), 'utf8')
      .trim()
      .split('\n')
      .map((l) => JSON.parse(l));
    assert.deepEqual(
      events.map((e) => e.event),
      ['SubagentStart', 'SubagentStop'],
    );
    assert.equal(events[1].agent_type, 'planner');
  });
});

// Shared helpers for Claude Code hook scripts. Hooks receive one JSON object on stdin.
import path from 'node:path';
import { pathToFileURL } from 'node:url';

/** True when the module is run directly (not imported by tests). */
export function isMain(metaUrl) {
  return Boolean(process.argv[1]) && metaUrl === pathToFileURL(process.argv[1]).href;
}

export async function readInput() {
  let raw = '';
  for await (const chunk of process.stdin) raw += chunk;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function projectDir(input) {
  return process.env.CLAUDE_PROJECT_DIR || input?.cwd || process.cwd();
}

/** Path relative to the project, with forward slashes. Returns null when outside the project. */
export function relativeToProject(input, filePath) {
  const rel = path.relative(projectDir(input), path.resolve(projectDir(input), filePath));
  if (rel.startsWith('..') || path.isAbsolute(rel)) return null;
  return rel.split(path.sep).join('/');
}

/** Emit a PreToolUse permission decision ('allow' | 'deny' | 'ask') and exit. */
export function decide(permissionDecision, permissionDecisionReason) {
  process.stdout.write(
    JSON.stringify({
      hookSpecificOutput: {
        hookEventName: 'PreToolUse',
        permissionDecision,
        permissionDecisionReason,
      },
    }),
  );
  process.exit(0);
}

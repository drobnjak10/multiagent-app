import type { Task, TaskPriority, TaskStatus } from '@app/shared';

const rows: Array<[string, string, TaskStatus, TaskPriority]> = [
  ['Set up CI pipeline', 'Run typecheck, lint and tests on every push.', 'done', 'high'],
  ['Design task card component', 'Card shows title, status badge and priority.', 'done', 'medium'],
  ['Write API error handling', 'Consistent error body for all endpoints.', 'done', 'high'],
  ['Add task statistics endpoint', 'Counts by status and priority.', 'in_progress', 'medium'],
  [
    'Build responsive dashboard',
    'Works from 360px phones to wide desktops.',
    'in_progress',
    'high',
  ],
  [
    'Document agent workflow',
    'Explain planner → devs → tests → review loop.',
    'in_progress',
    'low',
  ],
  ['Add Playwright smoke test', 'Create, edit and delete a task end to end.', 'todo', 'medium'],
  ['Evaluate token usage', 'Extract usage from session transcripts.', 'todo', 'low'],
  ['Prepare demo script', 'Step-by-step guide for the presentation.', 'todo', 'medium'],
  ['Review accessibility', 'Labels, focus order and contrast.', 'todo', 'medium'],
  ['Refactor form validation', 'Reuse shared Zod schemas on the client.', 'todo', 'low'],
  ['Fix date formatting bug', 'Dates show in UTC instead of local time.', 'todo', 'high'],
];

/** Deterministic demo data: ids `seed-01`…, createdAt one hour apart. */
export function createSeedTasks(base = new Date('2026-11-01T09:00:00.000Z')): Task[] {
  return rows.map(([title, description, status, priority], index) => {
    const timestamp = new Date(base.getTime() + index * 3_600_000).toISOString();
    return {
      id: `seed-${String(index + 1).padStart(2, '0')}`,
      title,
      description,
      status,
      priority,
      createdAt: timestamp,
      updatedAt: timestamp,
    };
  });
}

import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { StatsCards } from './StatsCards';

describe('StatsCards', () => {
  it('renders counts and completion percentage', () => {
    render(
      <StatsCards
        stats={{
          total: 8,
          byStatus: { todo: 3, in_progress: 2, done: 3 },
          byPriority: { low: 1, medium: 4, high: 3 },
          completionRate: 0.38,
        }}
      />,
    );
    const stats = screen.getByLabelText('Task statistics');
    const valueOf = (label: string) =>
      within(stats).getByText(label).nextElementSibling?.textContent;
    expect(valueOf('Total tasks')).toBe('8');
    expect(valueOf('To do')).toBe('3');
    expect(valueOf('In progress')).toBe('2');
    expect(valueOf('Done')).toBe('3');
    expect(valueOf('Completion')).toBe('38%');
  });
});

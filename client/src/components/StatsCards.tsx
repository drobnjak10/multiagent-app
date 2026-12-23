import type { TaskStats } from '@app/shared';

interface StatCardProps {
  label: string;
  value: string | number;
  accent: string;
  className?: string;
}

function StatCard({ label, value, accent, className = '' }: StatCardProps) {
  return (
    <div className={`rounded-xl border border-slate-200 bg-white p-4 shadow-sm ${className}`}>
      <dt className="text-sm text-slate-500">{label}</dt>
      <dd className={`mt-1 text-2xl font-semibold ${accent}`}>{value}</dd>
    </div>
  );
}

export function StatsCards({ stats }: { stats: TaskStats }) {
  return (
    <dl
      className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5"
      aria-label="Task statistics"
    >
      <StatCard label="Total tasks" value={stats.total} accent="text-slate-900" />
      <StatCard label="To do" value={stats.byStatus.todo} accent="text-slate-700" />
      <StatCard label="In progress" value={stats.byStatus.in_progress} accent="text-amber-600" />
      <StatCard label="Done" value={stats.byStatus.done} accent="text-emerald-600" />
      <StatCard
        label="Completion"
        value={`${Math.round(stats.completionRate * 100)}%`}
        accent="text-indigo-600"
        className="col-span-2 sm:col-span-1"
      />
    </dl>
  );
}

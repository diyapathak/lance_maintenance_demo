import type { WorkOrderStatus } from '../data/api';

export function StatusPill({ status }: { status: WorkOrderStatus }) {
  if (status === 'completed') return <span className="pill pill--accent">Done</span>;
  if (status === 'in_progress') return <span className="pill pill--info">In progress</span>;
  return <span className="pill pill--neutral">Open</span>;
}

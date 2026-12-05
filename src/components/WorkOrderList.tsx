import { Link } from 'react-router';
import type { WorkOrderListItem } from '../data/api';
import { shortDate } from '../lib/format';
import { StatusPill } from './StatusPill';

/**
 * Compact timeline of work orders, used for a room's timeline and an asset's
 * service history. Completed rows show who did it and the write-up, if any.
 */
export function WorkOrderList({ rows, empty }: { rows: WorkOrderListItem[]; empty: string }) {
  if (rows.length === 0) return <p className="muted">{empty}</p>;
  return (
    <ul className="plain-list history">
      {rows.map((wo) => (
        <li key={wo.id} className="history__item">
          <div className="history__head">
            <StatusPill status={wo.status} />
            <span className="muted small">
              {wo.completed_at ? shortDate(wo.completed_at) : shortDate(wo.created_at)}
              {wo.task_type ? ` · ${wo.task_type.name}` : ''}
            </span>
          </div>
          <Link to={`/work-orders/${wo.id}`} className="history__title">
            {wo.request_text}
          </Link>
          {wo.status === 'completed' && (
            <p className="small">
              <strong>{wo.completer?.display_name}</strong>
              {wo.asset ? ` · ${wo.asset.label}` : ''}
              {': '}
              <span className={wo.resolution ? '' : 'muted'}>{wo.resolution ?? 'No write-up recorded.'}</span>
            </p>
          )}
        </li>
      ))}
    </ul>
  );
}

import { Link } from 'react-router';
import type { MatchKind, SimilarWork } from '../../data/api';
import { shortDate, timeAgo } from '../../lib/format';

/** Why each result is shown. Order matches the database ranking. */
const MATCH_LABEL: Record<MatchKind, string> = {
  exact_asset: 'Same unit',
  same_model: 'Same model',
  same_task_type: 'Same task',
};

/**
 * "Who's done this before": the most relevant coworker(s) from recorded
 * completions. Names come only from completed work orders, never a manual
 * "expert" field. One entry per person, at their best-ranked job.
 */
export function WhoHasDoneThis({ rows, currentUserId }: { rows: SimilarWork[]; currentUserId: string }) {
  const seen = new Set<string>();
  const people = rows.filter((r) => {
    if (r.completed_by === currentUserId || seen.has(r.completed_by)) return false;
    seen.add(r.completed_by);
    return true;
  });

  if (people.length === 0) {
    return <p className="muted">Nobody else has completed this task here yet.</p>;
  }

  const [top, ...others] = people;
  return (
    <div className="stack-sm">
      <div className="who">
        <p className="who__name">
          {top.completed_by_name} <span className="muted">did this {timeAgo(top.completed_at)}</span>
        </p>
        <p className="muted small">
          {MATCH_LABEL[top.match_kind as MatchKind]} · Room {top.room_number}
          {top.asset_label ? ` · ${top.asset_label}` : ''}
        </p>
        {top.resolution ? (
          <blockquote className="who__quote">{top.resolution}</blockquote>
        ) : (
          <p className="muted small">No write-up recorded. Ask them directly.</p>
        )}
      </div>
      {others.length > 0 && (
        <p className="muted small">
          Also:{' '}
          {others
            .slice(0, 2)
            .map((p) => `${p.completed_by_name} (${MATCH_LABEL[p.match_kind as MatchKind].toLowerCase()}, ${shortDate(p.completed_at)})`)
            .join(' · ')}
        </p>
      )}
    </div>
  );
}

/** Full ranked list of comparable completed jobs. */
export function SimilarWorkList({ rows }: { rows: SimilarWork[] }) {
  if (rows.length === 0) return <p className="muted">No completed jobs of this type at this property yet.</p>;
  return (
    <ul className="plain-list history">
      {rows.map((r) => (
        <li key={r.work_order_id} className="history__item">
          <div className="history__head">
            <span className={`pill pill--match-${r.match_kind}`}>{MATCH_LABEL[r.match_kind as MatchKind]}</span>
            <span className="muted small">
              Room {r.room_number} · {shortDate(r.completed_at)}
            </span>
          </div>
          <p>
            <strong>{r.completed_by_name}</strong>: {r.request_text}
          </p>
          <p className={r.resolution ? 'small' : 'muted small'}>{r.resolution ?? 'No resolution recorded.'}</p>
          <Link to={`/work-orders/${r.work_order_id}`} className="text-link small">
            Open job
          </Link>
        </li>
      ))}
    </ul>
  );
}

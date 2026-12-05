import { Link } from 'react-router';
import type { WorkOrderListItem } from '../data/api';
import { AlertIcon, CalendarIcon, CheckIcon, ChevronRightIcon, ClockIcon, SparkleIcon, WrenchIcon } from './Icons';
import { dueLabel, timeAgo } from '../lib/format';

/**
 * Ticket card: big room number, status chips, time. Shared by every list.
 * `newToMe` controls the onboarding signal: 'chip' (in Learn) shows a labeled
 * chip; 'icon' (day-to-day lists) shows only a small ✦ next to the title.
 */
export function QueueCard({ wo, newToMe }: { wo: WorkOrderListItem; newToMe?: 'chip' | 'icon' }) {
  const isDone = wo.status === 'completed';
  const when = isDone
    ? `${wo.completer?.display_name ?? 'Unknown'} · ${timeAgo(wo.completed_at!)}`
    : wo.source === 'scheduled' && wo.scheduled_for
      ? dueLabel(wo.scheduled_for)
      : timeAgo(wo.created_at);

  return (
    <Link to={`/work-orders/${wo.id}`} className={`qcard${wo.status === 'in_progress' ? ' qcard--active' : ''}`}>
      <span className="qcard__room">{wo.room.number}</span>
      <span className="qcard__body">
        <span className="qcard__title">
          {wo.request_text}
          {newToMe === 'icon' && (
            <span className="qcard__new" title="New to you: equipment you haven’t worked on here">
              <SparkleIcon size={14} />
            </span>
          )}
        </span>
        <span className="chips-row">
          {isDone ? (
            <span className="chip-s chip-s--green"><CheckIcon size={14} />Done</span>
          ) : wo.status === 'in_progress' ? (
            <span className="chip-s chip-s--amber"><WrenchIcon size={14} />In progress</span>
          ) : wo.source === 'scheduled' ? (
            <span className="chip-s chip-s--neutral">To do</span>
          ) : null /* unstarted requests need no status chip */}
          {wo.urgency === 'urgent' && !isDone && <span className="chip-s chip-s--red"><AlertIcon size={14} />Urgent</span>}
          {newToMe === 'chip' && <span className="chip-s chip-s--green"><SparkleIcon size={14} />New to you</span>}
          {(wo.asset || wo.task_type) && (
            <span className="chip-s chip-s--lavender">{wo.asset?.label ?? wo.task_type?.name}</span>
          )}
        </span>
        <span className="qcard__meta">
          {wo.source === 'scheduled' && !isDone ? <CalendarIcon size={14} /> : <ClockIcon size={14} />}
          {when}
        </span>
      </span>
      <ChevronRightIcon size={20} className="qcard__chevron" />
    </Link>
  );
}

/** Room number prefix, or any word in the request, equipment, or task type. */
export function matchesSearch(wo: WorkOrderListItem, query: string) {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  if (wo.room.number.startsWith(q)) return true;
  return [wo.request_text, wo.asset?.label, wo.task_type?.name].some((s) => s?.toLowerCase().includes(q));
}

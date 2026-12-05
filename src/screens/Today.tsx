import { useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { useMember } from '../auth/SessionProvider';
import { useMyCompletedTaskTypes, useQueue } from '../data/hooks';
import type { WorkOrderListItem } from '../data/api';
import { ErrorState, Loading } from '../components/States';
import {
  AlertIcon,
  CalendarIcon,
  CheckIcon,
  ChevronRightIcon,
  ClockIcon,
  PlusIcon,
  SearchIcon,
  SparkleIcon,
  WrenchIcon,
} from '../components/Icons';
import { dueLabel, timeAgo } from '../lib/format';

type Tab = 'open' | 'scheduled' | 'done';
const TABS: { id: Tab; label: string; heading: string; sortNote: string; empty: string }[] = [
  { id: 'open', label: 'Open', heading: 'Open requests', sortNote: 'Urgent first', empty: 'No open requests. New guest requests show up here.' },
  { id: 'scheduled', label: 'Scheduled', heading: 'Scheduled maintenance', sortNote: 'By due date', empty: 'No scheduled work due.' },
  { id: 'done', label: 'Done', heading: 'Done this week', sortNote: 'Newest first', empty: 'Nothing completed in the last 7 days.' },
];

/**
 * Maintenance queue (and the front desk's read-only "Requests" view).
 * Styled after Lance's mobile housekeeping list: big room numbers, status chips.
 */
export function Today() {
  const { propertyId, role, userId } = useMember();
  const isMaintenance = role === 'maintenance';
  const queue = useQueue(propertyId);
  const myTaskTypes = useMyCompletedTaskTypes(propertyId, userId, isMaintenance);
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState('');
  const tab = TABS.find((t) => t.id === params.get('tab')) ?? TABS[0];

  if (queue.isPending) return <Loading />;
  if (queue.isError) return <ErrorState error={queue.error} onRetry={() => queue.refetch()} />;

  const groups = splitQueue(queue.data);
  const items = groups[tab.id].filter((wo) => matchesSearch(wo, search));

  // "New to you" is only known once a task type is set: scheduled PMs right away,
  // guest requests after maintenance confirms the equipment.
  const isNewToMe = (wo: WorkOrderListItem) =>
    isMaintenance && !!myTaskTypes.data && !!wo.task_type && wo.status !== 'completed' && !myTaskTypes.data.has(wo.task_type.id);

  return (
    <section className="screen queue">
      <header className="queue__hero">
        <div>
          <p className="eyebrow">{isMaintenance ? 'Maintenance' : 'Front desk'}</p>
          <h1 className="hero-title">{isMaintenance ? 'Your work for today' : 'Requests today'}</h1>
          <p className="hero-sub">
            {groups.open.length} open · {groups.scheduled.length} scheduled
          </p>
        </div>
        <Link to="/requests/new" className="fab" aria-label="New request">
          <PlusIcon size={24} />
        </Link>
      </header>

      <div className="pill-tabs" role="tablist">
        {TABS.map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={tab.id === t.id}
            className={`pill-tab${tab.id === t.id ? ' is-active' : ''}`}
            onClick={() => setParams(t.id === 'open' ? {} : { tab: t.id }, { replace: true })}
          >
            {t.label} <span className="pill-tab__count">{groups[t.id].length}</span>
          </button>
        ))}
      </div>

      <label className="search">
        <SearchIcon size={20} />
        <input
          type="search"
          placeholder="Search room or issue"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          aria-label="Search room or issue"
        />
      </label>

      <div className="queue__heading">
        <h2>{tab.heading}</h2>
        <span className="muted small">{queue.isFetching ? 'Updating…' : tab.sortNote}</span>
      </div>

      {items.length === 0 ? (
        <p className="queue__empty">{search ? `Nothing matches “${search}”.` : tab.empty}</p>
      ) : (
        <ul className="cards">
          {items.map((wo) => (
            <li key={wo.id}>
              <QueueCard wo={wo} isNewToMe={isNewToMe(wo)} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function QueueCard({ wo, isNewToMe }: { wo: WorkOrderListItem; isNewToMe: boolean }) {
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
        <span className="qcard__title">{wo.request_text}</span>
        <span className="chips-row">
          {isDone ? (
            <span className="chip-s chip-s--green"><CheckIcon size={14} />Done</span>
          ) : wo.status === 'in_progress' ? (
            <span className="chip-s chip-s--amber"><WrenchIcon size={14} />In progress</span>
          ) : wo.source === 'scheduled' ? (
            <span className="chip-s chip-s--neutral">To do</span>
          ) : (
            // Nobody has picked it up yet (status is still 'open').
            <span className="chip-s chip-s--blue"><span className="dot" />New</span>
          )}
          {wo.urgency === 'urgent' && !isDone && <span className="chip-s chip-s--red"><AlertIcon size={14} />Urgent</span>}
          {isNewToMe && <span className="chip-s chip-s--green"><SparkleIcon size={14} />New to you</span>}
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
function matchesSearch(wo: WorkOrderListItem, query: string) {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  if (wo.room.number.startsWith(q)) return true;
  return [wo.request_text, wo.asset?.label, wo.task_type?.name].some((s) => s?.toLowerCase().includes(q));
}

/** Open = reactive work not yet done (urgent first, newest first); Scheduled = PMs by due date. */
function splitQueue(rows: WorkOrderListItem[]) {
  const active = rows.filter((r) => r.status !== 'completed');
  return {
    open: active
      .filter((r) => r.source !== 'scheduled')
      .sort((a, b) => urgencyRank(b) - urgencyRank(a) || b.created_at.localeCompare(a.created_at)),
    scheduled: active
      .filter((r) => r.source === 'scheduled')
      .sort((a, b) => (a.scheduled_for ?? '').localeCompare(b.scheduled_for ?? '')),
    done: rows
      .filter((r) => r.status === 'completed')
      .sort((a, b) => (b.completed_at ?? '').localeCompare(a.completed_at ?? '')),
  };
}
const urgencyRank = (r: WorkOrderListItem) => (r.urgency === 'urgent' ? 1 : 0);

import { useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { useMember } from '../auth/SessionProvider';
import { useMyCompletedTaskTypes, useQueue, useReadingPoints } from '../data/hooks';
import type { WorkOrderListItem } from '../data/api';
import { ErrorState, Loading } from '../components/States';
import {
  AlertIcon,
  CalendarIcon,
  CheckIcon,
  ChevronRightIcon,
  ClockIcon,
  GaugeIcon,
  PlusIcon,
  SearchIcon,
  SparkleIcon,
  WrenchIcon,
} from '../components/Icons';
import { recordedToday } from './Readings';
import { dueLabel, isToday, timeAgo } from '../lib/format';

/**
 * "My work": one scrolling page in the order of a technician's day, styled
 * after Lance's mobile list. To-Dos first, then Readings (maintenance only),
 * then preventive maintenance, then a collapsible "Done today".
 * Front desk sees the same page without Readings and with no actions.
 */
export function Today() {
  const { propertyId, role, userId } = useMember();
  const isMaintenance = role === 'maintenance';
  const queue = useQueue(propertyId);
  const myTaskTypes = useMyCompletedTaskTypes(propertyId, userId, isMaintenance);
  const readingPoints = useReadingPoints(propertyId, isMaintenance);
  const [search, setSearch] = useState('');

  if (queue.isPending) return <Loading />;
  if (queue.isError) return <ErrorState error={queue.error} onRetry={() => queue.refetch()} />;

  const visible = queue.data.filter((wo) => matchesSearch(wo, search));
  const { todos, pms, doneToday } = splitQueue(visible);

  // "New to you" is only known once a task type is set: PMs right away,
  // guest requests after maintenance confirms the equipment.
  const isNewToMe = (wo: WorkOrderListItem) =>
    isMaintenance && !!myTaskTypes.data && !!wo.task_type && wo.status !== 'completed' && !myTaskTypes.data.has(wo.task_type.id);

  const readings = readingPoints.data;
  const readingsDone = readings?.filter(recordedToday).length ?? 0;
  const showReadings = isMaintenance && !!readings?.length && (!search || 'daily readings'.includes(search.trim().toLowerCase()));

  return (
    <section className="screen queue">
      <header className="queue__hero">
        <div>
          <p className="eyebrow">{isMaintenance ? 'Maintenance' : 'Front desk'}</p>
          <h1 className="hero-title">{isMaintenance ? 'Your work for today' : 'Requests today'}</h1>
          <p className="hero-sub">
            {todos.length} to-do{todos.length === 1 ? '' : 's'} · {pms.length} PM{pms.length === 1 ? '' : 's'}
            {queue.isFetching ? ' · updating…' : ''}
          </p>
        </div>
        <Link to="/requests/new" className="fab" aria-label="New request">
          <PlusIcon size={24} />
        </Link>
      </header>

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

      <QueueSection title="To-Dos" count={todos.length} note="Urgent first" empty="No open requests.">
        {todos.map((wo) => <QueueCard key={wo.id} wo={wo} isNewToMe={isNewToMe(wo)} />)}
      </QueueSection>

      {showReadings && (
        <QueueSection title="Readings" count={readings!.length - readingsDone} note="Daily">
          <Link to="/readings" className={`qcard${readingsDone === readings!.length ? '' : ' qcard--todo'}`}>
            <span className="qcard__room qcard__room--icon"><GaugeIcon size={26} /></span>
            <span className="qcard__body">
              <span className="qcard__title">Daily readings</span>
              <span className="chips-row">
                {readingsDone === readings!.length ? (
                  <span className="chip-s chip-s--green"><CheckIcon size={14} />Done</span>
                ) : (
                  <span className="chip-s chip-s--neutral">{readingsDone}/{readings!.length} recorded</span>
                )}
              </span>
              <span className="qcard__meta"><CalendarIcon size={14} />Due today</span>
            </span>
            <ChevronRightIcon size={20} className="qcard__chevron" />
          </Link>
        </QueueSection>
      )}

      <QueueSection title="Preventive maintenance" count={pms.length} note="By due date" empty="No PMs due.">
        {pms.map((wo) => <QueueCard key={wo.id} wo={wo} isNewToMe={isNewToMe(wo)} />)}
      </QueueSection>

      <details className="done-section">
        <summary>
          <span className="done-section__title">Done today</span>
          <span className="count-badge">{doneToday.length}</span>
        </summary>
        {doneToday.length === 0 ? (
          <p className="queue__empty">Nothing completed yet today.</p>
        ) : (
          <ul className="cards">
            {doneToday.map((wo) => (
              <li key={wo.id}><QueueCard wo={wo} isNewToMe={false} /></li>
            ))}
          </ul>
        )}
      </details>
    </section>
  );
}

function QueueSection({
  title,
  count,
  note,
  empty,
  children,
}: {
  title: string;
  count: number;
  note: string;
  empty?: string;
  children: ReactNode;
}) {
  const items = Array.isArray(children) ? children : [children];
  return (
    <section className="queue__section">
      <div className="queue__heading">
        <h2>
          {title} <span className="count-badge">{count}</span>
        </h2>
        <span className="muted small">{note}</span>
      </div>
      {items.length === 0 && empty ? (
        <p className="queue__empty">{empty}</p>
      ) : (
        <ul className="cards">
          {items.map((child, i) => <li key={i}>{child}</li>)}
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

/** To-Dos: reactive work (urgent first, newest first). PMs: scheduled work by due date. */
function splitQueue(rows: WorkOrderListItem[]) {
  const active = rows.filter((r) => r.status !== 'completed');
  return {
    todos: active
      .filter((r) => r.source !== 'scheduled')
      .sort((a, b) => urgencyRank(b) - urgencyRank(a) || b.created_at.localeCompare(a.created_at)),
    pms: active
      .filter((r) => r.source === 'scheduled')
      .sort((a, b) => (a.scheduled_for ?? '').localeCompare(b.scheduled_for ?? '')),
    doneToday: rows
      .filter((r) => r.status === 'completed' && r.completed_at && isToday(r.completed_at))
      .sort((a, b) => (b.completed_at ?? '').localeCompare(a.completed_at ?? '')),
  };
}
const urgencyRank = (r: WorkOrderListItem) => (r.urgency === 'urgent' ? 1 : 0);

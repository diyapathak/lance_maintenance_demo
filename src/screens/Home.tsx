import { Link } from 'react-router';
import { useMember } from '../auth/SessionProvider';
import { useNewToMe, useQueue, useReadingPoints } from '../data/hooks';
import { ErrorState, Loading } from '../components/States';
import { CalendarIcon, CheckIcon, ChevronRightIcon, GaugeIcon } from '../components/Icons';
import { QueueCard } from '../components/QueueCard';
import { PageHeader, SectionHeading, Stats } from '../components/Page';
import { recordedToday } from './Readings';
import { isToday } from '../lib/format';

/**
 * Maintenance Home: a summary of the day. Stats first (like Lance's Readings
 * header), then To-Dos and what's due today in one column. Onboarding lives in
 * Learn; Home only shows the "New to you" count and a small ✦ on cards.
 */
export function Home() {
  const { propertyId, propertyName, displayName } = useMember();
  const queue = useQueue(propertyId);
  const newToMe = useNewToMe(propertyId, true);
  const readings = useReadingPoints(propertyId);

  if (queue.isPending) return <Loading />;
  if (queue.isError) return <ErrorState error={queue.error} onRetry={() => queue.refetch()} />;

  const active = queue.data.filter((wo) => wo.status !== 'completed');
  const todos = active
    .filter((wo) => wo.source !== 'scheduled')
    .sort((a, b) => Number(b.urgency === 'urgent') - Number(a.urgency === 'urgent') || b.created_at.localeCompare(a.created_at));
  const pms = active
    .filter((wo) => wo.source === 'scheduled')
    .sort((a, b) => (a.scheduled_for ?? '').localeCompare(b.scheduled_for ?? ''));
  const newJobs = active.filter((wo) => newToMe.data?.has(wo.id));
  const doneToday = queue.data.filter((wo) => wo.completed_at && isToday(wo.completed_at)).length;
  const points = readings.data ?? [];
  const readingsDone = points.filter(recordedToday).length;

  const today = new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' });

  return (
    <section className="page">
      <PageHeader title={`Good ${greeting()}, ${displayName.split(' ')[0]}`} subtitle={`${propertyName} · ${today}`} />

      <Stats
        items={[
          { label: 'Open to-dos', value: todos.length },
          { label: 'New to you', value: <Link to="/learn?tab=upcoming" className="stat-link">{newJobs.length}</Link>, tone: newJobs.length ? 'green' : undefined },
          { label: 'PMs due', value: pms.length },
          { label: 'Readings today', value: `${readingsDone}/${points.length}` },
          { label: 'Done today', value: doneToday },
        ]}
      />

      <div className="stack-lg">
        <div className="home-section">
          <SectionHeading title="To-Dos" count={todos.length} aside={<Link to="/todos" className="text-link small">View all</Link>} />
          {todos.length === 0 ? (
            <p className="queue__empty">No open requests.</p>
          ) : (
            <ul className="cards">
              {todos.slice(0, 3).map((wo) => (
                <li key={wo.id}><QueueCard wo={wo} newToMe={newToMe.data?.has(wo.id) ? 'icon' : undefined} /></li>
              ))}
            </ul>
          )}
        </div>

        <div className="home-section">
          <SectionHeading title="Due today" aside={<Link to="/pm" className="text-link small">All PMs</Link>} />
          <ul className="cards">
            {points.length > 0 && (
              <li>
                <Link to="/readings" className="qcard">
                  <span className="qcard__room qcard__room--icon"><GaugeIcon size={26} /></span>
                  <span className="qcard__body">
                    <span className="qcard__title">Daily readings</span>
                    <span className="chips-row">
                      {readingsDone === points.length ? (
                        <span className="chip-s chip-s--green"><CheckIcon size={14} />Done</span>
                      ) : (
                        <span className="chip-s chip-s--neutral">{readingsDone}/{points.length} recorded</span>
                      )}
                    </span>
                    <span className="qcard__meta"><CalendarIcon size={14} />Due today</span>
                  </span>
                  <ChevronRightIcon size={20} className="qcard__chevron" />
                </Link>
              </li>
            )}
            {pms.slice(0, 3).map((wo) => (
              <li key={wo.id}><QueueCard wo={wo} newToMe={newToMe.data?.has(wo.id) ? 'icon' : undefined} /></li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? 'morning' : h < 17 ? 'afternoon' : 'evening';
}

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
 * header), then the onboarding highlight ("New to you"), then what's next in
 * To-Dos, PM, and Readings. Each section links to its full page.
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
          { label: 'New to you', value: newJobs.length, tone: newJobs.length ? 'green' : undefined },
          { label: 'PMs due', value: pms.length },
          { label: 'Readings today', value: `${readingsDone}/${points.length}` },
          { label: 'Done today', value: doneToday },
        ]}
      />

      {newJobs.length > 0 && (
        <div className="home-section">
          <SectionHeading title="New to you" count={newJobs.length} />
          <p className="muted small">Equipment you haven’t worked on here yet. The team’s reference opens up front on these jobs.</p>
          <ul className="cards">
            {newJobs.map((wo) => (
              <li key={wo.id}><QueueCard wo={wo} isNewToMe /></li>
            ))}
          </ul>
        </div>
      )}

      <div className="home-grid">
        <div className="home-section">
          <SectionHeading title="To-Dos" count={todos.length} aside={<Link to="/todos" className="text-link small">View all</Link>} />
          {todos.length === 0 ? (
            <p className="queue__empty">No open requests.</p>
          ) : (
            <ul className="cards">
              {todos.slice(0, 3).map((wo) => (
                <li key={wo.id}><QueueCard wo={wo} isNewToMe={!!newToMe.data?.has(wo.id)} /></li>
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
              <li key={wo.id}><QueueCard wo={wo} isNewToMe={!!newToMe.data?.has(wo.id)} /></li>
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

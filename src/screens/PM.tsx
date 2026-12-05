import { useSearchParams } from 'react-router';
import { useMember } from '../auth/SessionProvider';
import { useNewToMe, useQueue } from '../data/hooks';
import { ErrorState, Loading } from '../components/States';
import { QueueCard } from '../components/QueueCard';
import { FilterPills, PageHeader } from '../components/Page';

type Filter = 'due' | 'done';

/** Preventive maintenance (Facilities): scheduled jobs by due date, plus recently completed. */
export function PM() {
  const { propertyId } = useMember();
  const queue = useQueue(propertyId);
  const newToMe = useNewToMe(propertyId, true);
  const [params, setParams] = useSearchParams();
  const filter: Filter = params.get('filter') === 'done' ? 'done' : 'due';

  if (queue.isPending) return <Loading />;
  if (queue.isError) return <ErrorState error={queue.error} onRetry={() => queue.refetch()} />;

  const scheduled = queue.data.filter((wo) => wo.source === 'scheduled');
  const due = scheduled
    .filter((wo) => wo.status !== 'completed')
    .sort((a, b) => (a.scheduled_for ?? '').localeCompare(b.scheduled_for ?? ''));
  const done = scheduled
    .filter((wo) => wo.status === 'completed')
    .sort((a, b) => (b.completed_at ?? '').localeCompare(a.completed_at ?? ''));
  const items = filter === 'due' ? due : done;

  return (
    <section className="page">
      <PageHeader title="Preventive Maintenance" subtitle="Scheduled tasks with their checklist" />
      <div className="toolbar">
        <FilterPills
          options={[
            { id: 'due', label: 'Upcoming', count: due.length },
            { id: 'done', label: 'Done · 7 days', count: done.length },
          ]}
          value={filter}
          onChange={(f) => setParams(f === 'due' ? {} : { filter: f }, { replace: true })}
        />
      </div>
      {items.length === 0 ? (
        <p className="queue__empty">{filter === 'due' ? 'No PMs due.' : 'No PMs completed in the last 7 days.'}</p>
      ) : (
        <ul className="cards">
          {items.map((wo) => (
            <li key={wo.id}>
              <QueueCard wo={wo} newToMe={newToMe.data?.has(wo.id) ? 'icon' : undefined} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

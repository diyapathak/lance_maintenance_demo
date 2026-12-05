import { useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { useMember } from '../auth/SessionProvider';
import { useNewToMe, useQueue } from '../data/hooks';
import { ErrorState, Loading } from '../components/States';
import { PlusIcon, SearchIcon } from '../components/Icons';
import { QueueCard, matchesSearch } from '../components/QueueCard';
import { FilterPills, PageHeader } from '../components/Page';

type Filter = 'open' | 'done';

/**
 * To-Dos (Operations): guest and maintenance requests. Same page for both
 * roles; maintenance also sees "New to you". Scheduled work lives under PM.
 */
export function Todos() {
  const { propertyId, role } = useMember();
  const isMaintenance = role === 'maintenance';
  const queue = useQueue(propertyId);
  const newToMe = useNewToMe(propertyId, isMaintenance);
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState('');
  const filter: Filter = params.get('filter') === 'done' ? 'done' : 'open';

  if (queue.isPending) return <Loading />;
  if (queue.isError) return <ErrorState error={queue.error} onRetry={() => queue.refetch()} />;

  const requests = queue.data.filter((wo) => wo.source !== 'scheduled');
  const open = requests
    .filter((wo) => wo.status !== 'completed')
    .sort((a, b) => Number(b.urgency === 'urgent') - Number(a.urgency === 'urgent') || b.created_at.localeCompare(a.created_at));
  const done = requests
    .filter((wo) => wo.status === 'completed')
    .sort((a, b) => (b.completed_at ?? '').localeCompare(a.completed_at ?? ''));
  const items = (filter === 'open' ? open : done).filter((wo) => matchesSearch(wo, search));

  return (
    <section className="page">
      <PageHeader
        title="To-Dos"
        subtitle={isMaintenance ? 'Guest and maintenance requests' : 'Guest requests sent to maintenance'}
        actions={
          <Link to="/requests/new" className="btn btn--primary btn--sm">
            <PlusIcon size={16} /> New request
          </Link>
        }
      />

      <div className="toolbar">
        <FilterPills
          options={[
            { id: 'open', label: 'Open', count: open.length },
            { id: 'done', label: 'Done · 7 days', count: done.length },
          ]}
          value={filter}
          onChange={(f) => setParams(f === 'open' ? {} : { filter: f }, { replace: true })}
        />
        <label className="search search--sm">
          <SearchIcon size={18} />
          <input
            type="search"
            placeholder="Search room or issue"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="Search room or issue"
          />
        </label>
      </div>

      {items.length === 0 ? (
        <p className="queue__empty">
          {search ? `Nothing matches “${search}”.` : filter === 'open' ? 'No open requests.' : 'Nothing completed in the last 7 days.'}
        </p>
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

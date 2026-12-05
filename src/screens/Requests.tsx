import { useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { useMember } from '../auth/SessionProvider';
import { useQueue } from '../data/hooks';
import { ErrorState, Loading } from '../components/States';
import { PlusIcon, SearchIcon } from '../components/Icons';
import { QueueCard, matchesSearch } from '../components/QueueCard';

type Tab = 'open' | 'closed';

/**
 * Front desk home: the tickets they track for guests, Open or Closed, plus a
 * button to create one. PMs and readings are maintenance's day, so they're not here.
 */
export function Requests() {
  const { propertyId } = useMember();
  const queue = useQueue(propertyId);
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState('');
  const tab: Tab = params.get('tab') === 'closed' ? 'closed' : 'open';

  if (queue.isPending) return <Loading />;
  if (queue.isError) return <ErrorState error={queue.error} onRetry={() => queue.refetch()} />;

  // Requests only: scheduled maintenance never comes from the front desk.
  const requests = queue.data.filter((wo) => wo.source !== 'scheduled');
  const open = requests
    .filter((wo) => wo.status !== 'completed')
    .sort((a, b) => Number(b.urgency === 'urgent') - Number(a.urgency === 'urgent') || b.created_at.localeCompare(a.created_at));
  const closed = requests
    .filter((wo) => wo.status === 'completed')
    .sort((a, b) => (b.completed_at ?? '').localeCompare(a.completed_at ?? ''));
  const items = (tab === 'open' ? open : closed).filter((wo) => matchesSearch(wo, search));

  return (
    <section className="screen queue">
      <header className="queue__hero">
        <div>
          <p className="eyebrow">Front desk</p>
          <h1 className="hero-title">Guest requests</h1>
          <p className="hero-sub">
            {open.length} open{queue.isFetching ? ' · updating…' : ''}
          </p>
        </div>
        <Link to="/requests/new" className="fab" aria-label="New request">
          <PlusIcon size={24} />
        </Link>
      </header>

      <div className="pill-tabs" role="tablist">
        {(['open', 'closed'] as const).map((t) => (
          <button
            key={t}
            role="tab"
            aria-selected={tab === t}
            className={`pill-tab${tab === t ? ' is-active' : ''}`}
            onClick={() => setParams(t === 'open' ? {} : { tab: t }, { replace: true })}
          >
            {t === 'open' ? 'Open' : 'Closed'}{' '}
            <span className="pill-tab__count">{t === 'open' ? open.length : closed.length}</span>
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

      {items.length === 0 ? (
        <p className="queue__empty">
          {search
            ? `Nothing matches “${search}”.`
            : tab === 'open'
              ? 'No open requests. Tap + when a guest calls.'
              : 'No requests closed in the last 7 days.'}
        </p>
      ) : (
        <ul className="cards">
          {items.map((wo) => (
            <li key={wo.id}>
              <QueueCard wo={wo} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

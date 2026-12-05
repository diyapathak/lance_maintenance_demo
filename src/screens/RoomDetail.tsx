import { Link, useParams } from 'react-router';
import { useMember } from '../auth/SessionProvider';
import { useRoom, useRoomWork } from '../data/hooks';
import type { Asset } from '../data/api';
import { Empty, ErrorState, Loading } from '../components/States';
import { WorkOrderList } from '../components/WorkOrderList';
import { shortDate } from '../lib/format';

const CATEGORY_ORDER = ['HVAC', 'Appliances', 'Technology'];

/** Room 225-style detail: quick stats, equipment grouped by category, and a timeline. */
export function RoomDetail() {
  const { number = '' } = useParams();
  const { propertyId } = useMember();
  const room = useRoom(propertyId, number);
  const work = useRoomWork(room.data?.id);

  if (room.isPending) return <Loading />;
  if (room.isError) return <ErrorState error={room.error} onRetry={() => room.refetch()} />;
  if (!room.data) return <Empty>Room {number} isn’t at this property.</Empty>;

  const openCount = work.data?.filter((w) => w.status !== 'completed').length;
  const lastVisit = work.data?.find((w) => w.completed_at)?.completed_at;

  return (
    <section className="screen">
      <Link to="/registry" className="back-link">‹ Asset Registry</Link>
      <div className="screen__header">
        <h1 className="screen__title">Room {room.data.number}</h1>
        <Link to={`/requests/new?room=${room.data.number}`} className="btn btn--secondary btn--sm">
          New request
        </Link>
      </div>

      <dl className="stats">
        <Stat label="Type" value={room.data.room_type ?? '—'} />
        <Stat label="Open items" value={openCount ?? '…'} />
        <Stat label="Assets" value={room.data.assets.length} />
        <Stat label="Last visit" value={lastVisit ? shortDate(lastVisit) : '—'} />
      </dl>

      <h2 className="section-title">In this room</h2>
      {groupByCategory(room.data.assets).map(([category, assets]) => (
        <div key={category} className="group">
          <h3 className="group__label">{category}</h3>
          <ul className="list">
            {assets.map((a) => (
              <li key={a.id}>
                <Link to={`/registry/assets/${a.id}`} className="list-row list-row--link">
                  <span className="list-row__title">{a.label}</span>
                  <span className="list-row__meta">
                    {a.model?.manufacturer} {a.model?.model_number}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ))}

      <h2 className="section-title">Timeline</h2>
      {work.isPending ? <Loading /> : work.isError ? (
        <ErrorState error={work.error} onRetry={() => work.refetch()} />
      ) : (
        <WorkOrderList rows={work.data} empty="No work recorded in this room yet." />
      )}
    </section>
  );
}

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="stats__item">
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}

function groupByCategory(assets: Asset[]) {
  const groups = new Map<string, Asset[]>();
  for (const a of assets) {
    const c = a.model?.category ?? 'Other';
    groups.set(c, [...(groups.get(c) ?? []), a]);
  }
  const rank = (c: string) => (CATEGORY_ORDER.indexOf(c) + 1 || 99);
  return [...groups.entries()].sort(([a], [b]) => rank(a) - rank(b));
}

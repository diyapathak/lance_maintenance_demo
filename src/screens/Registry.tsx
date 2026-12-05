import { Link } from 'react-router';
import { useMember } from '../auth/SessionProvider';
import { useQueue, useRooms } from '../data/hooks';
import { ErrorState, Loading } from '../components/States';

/**
 * Room grid by floor, modeled on the Asset Registry in the field recording.
 * Rooms with open work are highlighted (reuses the cached queue; no extra query).
 */
export function Registry() {
  const { propertyId } = useMember();
  const rooms = useRooms(propertyId);
  const queue = useQueue(propertyId);

  if (rooms.isPending) return <Loading />;
  if (rooms.isError) return <ErrorState error={rooms.error} onRetry={() => rooms.refetch()} />;

  const openByRoom = new Map<string, number>();
  for (const wo of queue.data ?? []) {
    if (wo.status !== 'completed') openByRoom.set(wo.room.number, (openByRoom.get(wo.room.number) ?? 0) + 1);
  }
  const floors = [...new Set(rooms.data.map((r) => r.floor))].sort((a, b) => a - b);

  return (
    <section className="screen">
      <h1 className="screen__title">Asset Registry</h1>
      <p className="muted small">
        <span className="legend-dot" aria-hidden /> Open work
      </p>
      {floors.map((floor) => (
        <div key={floor} className="group">
          <h3 className="group__label">Floor {floor}</h3>
          <div className="room-grid">
            {rooms.data
              .filter((r) => r.floor === floor)
              .map((r) => {
                const open = openByRoom.get(r.number) ?? 0;
                return (
                  <Link
                    key={r.id}
                    to={`/registry/rooms/${r.number}`}
                    className={`room-tile${open ? ' room-tile--open' : ''}`}
                    aria-label={`Room ${r.number}${open ? `, ${open} open` : ''}`}
                  >
                    {r.number}
                  </Link>
                );
              })}
          </div>
        </div>
      ))}
    </section>
  );
}

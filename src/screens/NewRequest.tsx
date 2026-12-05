import { useMemo, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router';
import { useMember } from '../auth/SessionProvider';
import { useCreateWorkOrder, useRooms } from '../data/hooks';
import type { Urgency } from '../data/api';
import { ErrorState, Loading } from '../components/States';

/**
 * Front desk captures only what a guest can tell them: room + symptom.
 * Maintenance identifies the equipment and task type later.
 */
export function NewRequest() {
  const { propertyId, role } = useMember();
  const rooms = useRooms(propertyId);
  const create = useCreateWorkOrder();
  const [params] = useSearchParams();

  const [roomInput, setRoomInput] = useState(params.get('room') ?? '');
  const [requestText, setRequestText] = useState('');
  const [urgency, setUrgency] = useState<Urgency>('standard');

  const query = roomInput.trim();
  const selectedRoom = rooms.data?.find((r) => r.number === query);
  const suggestions = useMemo(
    () => (query && !selectedRoom ? (rooms.data ?? []).filter((r) => r.number.startsWith(query)).slice(0, 8) : []),
    [rooms.data, query, selectedRoom],
  );

  const canSubmit = !!selectedRoom && requestText.trim().length > 0 && !create.isPending;

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!selectedRoom || !canSubmit) return;
    create.mutate({ roomId: selectedRoom.id, requestText, urgency, createdByRole: role });
  }

  function reset() {
    create.reset();
    setRoomInput('');
    setRequestText('');
    setUrgency('standard');
  }

  if (rooms.isPending) return <Loading />;
  if (rooms.isError) return <ErrorState error={rooms.error} onRetry={() => rooms.refetch()} />;

  if (create.isSuccess) {
    const wo = create.data;
    return (
      <section className="screen">
        <div className="confirm-card" role="status">
          <span className="confirm-card__check" aria-hidden>✓</span>
          <h1 className="screen__title">Sent to maintenance</h1>
          <p>
            <span className="room-badge">{wo.room?.number}</span> {wo.request_text}
          </p>
          {wo.urgency === 'urgent' && <span className="pill pill--warn">Urgent</span>}
        </div>
        <Link to={`/work-orders/${wo.id}`} className="btn btn--secondary">
          View request
        </Link>
        <button className="btn btn--primary" onClick={reset}>
          New request
        </button>
      </section>
    );
  }

  return (
    <section className="screen">
      <Link to={role === 'front_desk' ? '/requests' : '/today'} className="back-link">
        ‹ {role === 'front_desk' ? 'Requests' : 'My work'}
      </Link>
      <h1 className="screen__title">New request</h1>
      <p className="muted">Room and what the guest said.</p>

      <form className="form" onSubmit={onSubmit} noValidate>
        <div className="field">
          <label htmlFor="room" className="field__label">Room</label>
          <input
            id="room"
            className="input input--room"
            inputMode="numeric"
            autoComplete="off"
            placeholder="e.g. 225"
            value={roomInput}
            onChange={(e) => setRoomInput(e.target.value.replace(/\D/g, '').slice(0, 4))}
            aria-describedby="room-hint"
          />
          <div id="room-hint" className="field__hint">
            {selectedRoom ? (
              <span className="ok-text">
                Room {selectedRoom.number} · Floor {selectedRoom.floor} · {selectedRoom.room_type}
              </span>
            ) : query && suggestions.length === 0 ? (
              <span className="error-text">No room {query} at this property.</span>
            ) : null}
          </div>
          {suggestions.length > 0 && (
            <div className="chips" aria-label="Matching rooms">
              {suggestions.map((r) => (
                <button type="button" key={r.id} className="chip" onClick={() => setRoomInput(r.number)}>
                  {r.number}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="field">
          <label htmlFor="request" className="field__label">What did the guest say?</label>
          <textarea
            id="request"
            className="input"
            rows={3}
            maxLength={280}
            placeholder="e.g. AC isn't working"
            value={requestText}
            onChange={(e) => setRequestText(e.target.value)}
          />
        </div>

        <fieldset className="field">
          <legend className="field__label">Urgency</legend>
          <div className="segmented" role="radiogroup">
            {(['standard', 'urgent'] as const).map((u) => (
              <label key={u} className={`segmented__option${urgency === u ? ' is-selected' : ''}`}>
                <input
                  type="radio"
                  name="urgency"
                  value={u}
                  checked={urgency === u}
                  onChange={() => setUrgency(u)}
                />
                {u === 'standard' ? 'Standard' : 'Urgent'}
              </label>
            ))}
          </div>
        </fieldset>

        {create.isError && (
          <p className="error-text" role="alert">
            Couldn’t send the request. {create.error.message} Your entry is kept. Try again.
          </p>
        )}

        <button type="submit" className="btn btn--primary btn--block" disabled={!canSubmit}>
          {create.isPending ? 'Sending…' : 'Send to maintenance'}
        </button>
      </form>
    </section>
  );
}

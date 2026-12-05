import { useState } from 'react';
import { useMember } from '../../auth/SessionProvider';
import { useAddTeamNote, useDeleteTeamNote, useTeamNotes } from '../../data/hooks';
import { ErrorState, Loading } from '../States';
import { timeAgo } from '../../lib/format';

/**
 * Signed, shared tips about an equipment model at this hotel. Separate from the
 * official settings note, so a tip never overwrites the hotel's settings.
 * Maintenance can add; authors can delete their own; everyone can read.
 */
export function TeamNotes({ modelId, compact = false }: { modelId: string; compact?: boolean }) {
  const { propertyId, role, userId } = useMember();
  const notes = useTeamNotes(propertyId, modelId);
  const add = useAddTeamNote();
  const remove = useDeleteTeamNote(propertyId, modelId);
  const [draft, setDraft] = useState('');
  const canAdd = role === 'maintenance';

  if (notes.isPending) return <Loading />;
  if (notes.isError) return <ErrorState error={notes.error} onRetry={() => notes.refetch()} />;

  const shown = compact ? notes.data.slice(0, 3) : notes.data;

  return (
    <div className="stack-sm">
      {notes.data.length === 0 && <p className="muted">No team notes yet.</p>}
      <ul className="plain-list team-notes">
        {shown.map((n) => (
          <li key={n.id} className="team-note">
            <p>{n.body}</p>
            <p className="muted small">
              {n.author?.display_name} · {timeAgo(n.created_at)}
              {n.author_id === userId && (
                <>
                  {' · '}
                  <button className="text-link text-link--button small" onClick={() => remove.mutate(n.id)} disabled={remove.isPending}>
                    Delete
                  </button>
                </>
              )}
            </p>
          </li>
        ))}
      </ul>
      {compact && notes.data.length > shown.length && (
        <p className="muted small">+{notes.data.length - shown.length} more in Learn</p>
      )}

      {canAdd && (
        <form
          className="team-note-form"
          onSubmit={(e) => {
            e.preventDefault();
            if (!draft.trim()) return;
            add.mutate({ propertyId, modelId, body: draft }, { onSuccess: () => setDraft('') });
          }}
        >
          <textarea
            className="input"
            rows={2}
            maxLength={1000}
            placeholder="Add a tip for the team (shared, with your name)"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            aria-label="Add a team note"
          />
          <button className="btn btn--secondary btn--sm" disabled={!draft.trim() || add.isPending}>
            {add.isPending ? 'Adding…' : 'Add note'}
          </button>
        </form>
      )}
      {(add.isError || remove.isError) && (
        <p className="error-text" role="alert">{(add.error ?? remove.error)?.message}</p>
      )}
    </div>
  );
}

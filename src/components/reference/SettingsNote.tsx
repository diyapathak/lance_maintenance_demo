import { Link } from 'react-router';
import type { Note } from '../../data/api';
import { timeAgo } from '../../lib/format';

/**
 * Read-only view of the hotel's settings for one equipment model.
 * There is exactly one note per (property, model); editing happens in the registry.
 */
export function SettingsNoteView({
  note,
  scope,
  editHref,
}: {
  note: Note | null;
  /** e.g. "Every Resideo TH6320U2008 at Harborview Suites" so readers know the reach. */
  scope: string;
  /** Shown to maintenance only. */
  editHref?: string;
}) {
  if (!note) {
    return (
      <div className="stack-sm">
        <p className="muted">No hotel settings saved for this model yet.</p>
        {editHref && (
          <Link to={editHref} className="text-link">
            Add settings in the Registry
          </Link>
        )}
      </div>
    );
  }

  return (
    <div className="stack-sm">
      <p className="scope">Applies to: {scope}</p>
      {note.settings.length > 0 && (
        <dl className="settings">
          {note.settings.map((s, i) => (
            <div key={`${s.name}-${i}`} className="settings__row">
              <dt>{s.name}</dt>
              <dd>{s.value}</dd>
            </div>
          ))}
        </dl>
      )}
      {note.body && <p className="note-body">{note.body}</p>}
      <p className="muted small">
        Updated {timeAgo(note.updated_at)}
        {note.editor ? ` by ${note.editor.display_name}` : ''}
        {editHref && (
          <>
            {' · '}
            <Link to={editHref} className="text-link">
              Edit in Registry
            </Link>
          </>
        )}
      </p>
    </div>
  );
}

/** One-line preview for a collapsed section, e.g. "Recovery 64 · Max setpoint 76 · …". */
export function settingsPreview(note: Note | null | undefined): string {
  if (!note) return 'None saved';
  const parts = note.settings.slice(0, 2).map((s) => `${s.name} ${s.value}`);
  return parts.length ? parts.join(' · ') + (note.settings.length > 2 ? ' · …' : '') : note.title;
}

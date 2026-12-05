import { useState } from 'react';
import type { Note, Setting } from '../../data/api';
import { useSaveNote } from '../../data/hooks';

/**
 * Edits the single shared settings note for (property, model).
 * The scope line is shown on purpose: one edit changes what every technician
 * sees on every unit of this model at this hotel.
 */
export function NoteEditor({
  note,
  propertyId,
  modelId,
  scope,
  onDone,
}: {
  note: Note | null;
  propertyId: string;
  modelId: string;
  scope: string;
  onDone: () => void;
}) {
  const save = useSaveNote();
  const [title, setTitle] = useState(note?.title ?? 'Settings');
  const [settings, setSettings] = useState<Setting[]>(
    note?.settings.length ? note.settings : [{ name: '', value: '' }],
  );
  const [body, setBody] = useState(note?.body ?? '');

  const update = (i: number, patch: Partial<Setting>) =>
    setSettings((rows) => rows.map((r, j) => (j === i ? { ...r, ...patch } : r)));

  function onSave() {
    save.mutate({ propertyId, modelId, title, settings, body }, { onSuccess: onDone });
  }

  return (
    <div className="stack">
      <p className="scope scope--warn">Changes apply to {scope}.</p>

      <div className="field">
        <label htmlFor="note-title" className="field__label">Title</label>
        <input id="note-title" className="input" value={title} onChange={(e) => setTitle(e.target.value)} />
      </div>

      <fieldset className="field">
        <legend className="field__label">Settings</legend>
        {settings.map((s, i) => (
          <div key={i} className="setting-edit">
            <input
              className="input"
              aria-label={`Setting ${i + 1} name`}
              placeholder="Name, e.g. Max setpoint"
              value={s.name}
              onChange={(e) => update(i, { name: e.target.value })}
            />
            <input
              className="input setting-edit__value"
              aria-label={`Setting ${i + 1} value`}
              placeholder="Value"
              value={s.value}
              onChange={(e) => update(i, { value: e.target.value })}
            />
            <button
              type="button"
              className="icon-btn"
              aria-label={`Remove ${s.name || `setting ${i + 1}`}`}
              onClick={() => setSettings((rows) => rows.filter((_, j) => j !== i))}
            >
              ×
            </button>
          </div>
        ))}
        <button
          type="button"
          className="text-link text-link--button"
          onClick={() => setSettings((rows) => [...rows, { name: '', value: '' }])}
        >
          + Add setting
        </button>
      </fieldset>

      <div className="field">
        <label htmlFor="note-body" className="field__label">Notes</label>
        <textarea id="note-body" className="input" rows={4} value={body} onChange={(e) => setBody(e.target.value)} />
      </div>

      {save.isError && <p className="error-text" role="alert">Couldn’t save. {save.error.message}</p>}

      <div className="row">
        <button className="btn btn--secondary" onClick={onDone} disabled={save.isPending}>
          Cancel
        </button>
        <button className="btn btn--primary btn--grow" onClick={onSave} disabled={save.isPending}>
          {save.isPending ? 'Saving…' : 'Save for all units'}
        </button>
      </div>
    </div>
  );
}

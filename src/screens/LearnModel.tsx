import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { useMember } from '../auth/SessionProvider';
import { useCompletedWork, useDocuments, useNote, usePropertyEquipment } from '../data/hooks';
import { Empty, ErrorState, Loading } from '../components/States';
import { PageHeader, SectionHeading } from '../components/Page';
import { SettingsNoteView } from '../components/reference/SettingsNote';
import { NoteEditor } from '../components/reference/NoteEditor';
import { GuideList } from '../components/reference/GuideList';
import { ResourceSearch } from '../components/reference/ResourceSearch';
import { TeamResources } from '../components/reference/TeamResources';
import { TeamNotes } from '../components/reference/TeamNotes';
import { groupByModel, peopleForModel } from '../lib/equipment';
import { shortDate, timeAgo } from '../lib/format';

/**
 * One equipment type at this hotel: where the units are, who on the team has
 * worked on it, the official settings and manual, team notes, and recent jobs.
 */
export function LearnModel() {
  const { modelId = '' } = useParams();
  const { propertyId, propertyName, role, userId } = useMember();
  const equipment = usePropertyEquipment(propertyId);
  const completed = useCompletedWork(propertyId);
  const note = useNote(propertyId, modelId);
  const documents = useDocuments(modelId);
  const [editing, setEditing] = useState(false);
  const isMaintenance = role === 'maintenance';

  if (equipment.isPending || completed.isPending) return <Loading />;
  if (equipment.isError) return <ErrorState error={equipment.error} onRetry={() => equipment.refetch()} />;
  if (completed.isError) return <ErrorState error={completed.error} onRetry={() => completed.refetch()} />;

  const type = groupByModel(equipment.data).find((t) => t.model.id === modelId);
  if (!type) return <Empty>This equipment isn’t at your property.</Empty>;

  const { model, units } = type;
  const people = peopleForModel(completed.data, model.id);
  const jobs = completed.data.filter((w) => w.asset?.model_id === model.id).slice(0, 5);
  const mineCount = people.find((p) => p.id === userId)?.jobs ?? 0;
  const scope = `every ${model.manufacturer} ${model.model_number} at ${propertyName} (${units.length} unit${units.length === 1 ? '' : 's'})`;

  return (
    <section className="page">
      <Link to="/learn" className="back-link">‹ Learn</Link>
      <PageHeader
        title={model.display_name}
        subtitle={`${model.manufacturer} ${model.model_number} · ${model.category}`}
        actions={
          <span className={`chip-s ${mineCount ? 'chip-s--green' : 'chip-s--neutral'}`}>
            {mineCount ? `You’ve done ${mineCount} job${mineCount === 1 ? '' : 's'}` : 'New to you'}
          </span>
        }
      />

      <div className="learn-layout">
        <div className="stack">
          <div className="card stack">
            <div className="card__head">
              <h2 className="card__title">{note.data?.title ?? 'Hotel settings'}</h2>
              {isMaintenance && !editing && note.isSuccess && (
                <button className="btn btn--secondary btn--sm" onClick={() => setEditing(true)}>
                  {note.data ? 'Edit' : 'Add'}
                </button>
              )}
            </div>
            {note.isPending ? <Loading /> : note.isError ? (
              <ErrorState error={note.error} onRetry={() => note.refetch()} />
            ) : editing ? (
              <NoteEditor note={note.data} propertyId={propertyId} modelId={model.id} scope={scope} onDone={() => setEditing(false)} />
            ) : (
              <SettingsNoteView note={note.data} scope={scope} />
            )}
          </div>

          <div className="card stack">
            <h2 className="card__title">Team notes</h2>
            <TeamNotes modelId={model.id} />
          </div>

          <div className="card stack" id="search">
            <h2 className="card__title">Manuals & videos</h2>
            <h3 className="group__label">Verified manual</h3>
            {documents.isPending ? <Loading /> : documents.isError ? (
              <ErrorState error={documents.error} onRetry={() => documents.refetch()} />
            ) : (
              <GuideList documents={documents.data} />
            )}
            <h3 className="group__label">Pinned by the team</h3>
            <TeamResources modelId={model.id} />
            <h3 className="group__label">Search</h3>
            <ResourceSearch model={model} />
          </div>
        </div>

        <aside className="stack">
          <div className="card stack">
            <SectionHeading title="Who’s worked on it" />
            {people.length === 0 ? (
              <p className="muted">No completed jobs on this model yet.</p>
            ) : (
              <ul className="plain-list">
                {people.map((p) => (
                  <li key={p.id} className="person">
                    <span className="user__avatar" aria-hidden>{p.name.charAt(0)}</span>
                    <span>
                      <strong>{p.name}</strong>
                      <span className="muted small"> · {p.jobs} job{p.jobs === 1 ? '' : 's'} · last {timeAgo(p.lastAt)}</span>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="card stack">
            <SectionHeading title="Where" count={units.length} />
            <div className="chips-row">
              {units.map((u) => (
                <Link key={u.id} to={`/registry/assets/${u.id}`} className="chip-s chip-s--neutral chip-link">
                  {u.room}
                </Link>
              ))}
            </div>
          </div>

          <div className="card stack">
            <SectionHeading title="Recent jobs" />
            {jobs.length === 0 ? (
              <p className="muted">No completed jobs yet.</p>
            ) : (
              <ul className="plain-list history">
                {jobs.map((w) => (
                  <li key={w.id} className="history__item">
                    <Link to={`/work-orders/${w.id}`} className="history__title">{w.request_text}</Link>
                    <p className="muted small">
                      Room {w.room.number} · {w.completer?.display_name} · {w.completed_at && shortDate(w.completed_at)}
                    </p>
                    {w.resolution && <p className="small">{w.resolution}</p>}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </aside>
      </div>
    </section>
  );
}

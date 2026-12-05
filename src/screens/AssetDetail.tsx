import { useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router';
import { useMember } from '../auth/SessionProvider';
import { useAsset, useAssetHistory, useDocuments, useModelAssetCount, useNote } from '../data/hooks';
import { Empty, ErrorState, Loading } from '../components/States';
import { SettingsNoteView } from '../components/reference/SettingsNote';
import { NoteEditor } from '../components/reference/NoteEditor';
import { GuideList } from '../components/reference/GuideList';
import { WorkOrderList } from '../components/WorkOrderList';

/**
 * One piece of equipment: identity, the shared hotel settings for its model
 * (editable by maintenance), the manufacturer guide, and its service history
 * derived from completed work orders.
 */
export function AssetDetail() {
  const { id = '' } = useParams();
  const member = useMember();
  const asset = useAsset(id);
  const model = asset.data?.model ?? undefined;
  const note = useNote(member.propertyId, model?.id);
  const documents = useDocuments(model?.id);
  const history = useAssetHistory(id);
  const sameModelCount = useModelAssetCount(member.propertyId, model?.id);
  const [editing, setEditing] = useState(false);
  const isMaintenance = member.role === 'maintenance';

  useScrollToHash(!asset.isPending && !note.isPending);

  if (asset.isPending) return <Loading />;
  if (asset.isError) return <ErrorState error={asset.error} onRetry={() => asset.refetch()} />;
  if (!asset.data || !model) return <Empty>This equipment isn’t at your property.</Empty>;

  const count = sameModelCount.data;
  const scope = `every ${model.manufacturer} ${model.model_number} at ${member.propertyName}${
    count ? ` (${count} unit${count === 1 ? '' : 's'})` : ''
  }`;

  return (
    <section className="screen">
      <Link to={`/registry/rooms/${asset.data.room?.number}`} className="back-link">
        ‹ Room {asset.data.room?.number}
      </Link>
      <div>
        <p className="muted small">{model.category}</p>
        <h1 className="screen__title">{asset.data.label}</h1>
        <p className="muted">
          {model.manufacturer} {model.model_number} · {model.display_name}
        </p>
      </div>

      <div className="card stack" id="settings">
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
          <NoteEditor
            note={note.data}
            propertyId={member.propertyId}
            modelId={model.id}
            scope={scope}
            onDone={() => setEditing(false)}
          />
        ) : (
          <SettingsNoteView note={note.data} scope={scope} />
        )}
      </div>

      <div className="card stack" id="guide">
        <h2 className="card__title">Manufacturer guide</h2>
        {documents.isPending ? <Loading /> : documents.isError ? (
          <ErrorState error={documents.error} onRetry={() => documents.refetch()} />
        ) : (
          <GuideList
            documents={documents.data}
            emptyAction={<Link to={`/learn/${model.id}#search`} className="text-link">Search manuals & videos</Link>}
          />
        )}
      </div>

      <h2 className="section-title">Service history</h2>
      {history.isPending ? <Loading /> : history.isError ? (
        <ErrorState error={history.error} onRetry={() => history.refetch()} />
      ) : (
        <WorkOrderList rows={history.data} empty="No completed work on this unit yet." />
      )}
    </section>
  );
}

/** Links like /registry/assets/:id#settings scroll to that card once content has loaded. */
function useScrollToHash(ready: boolean) {
  const { hash } = useLocation();
  useEffect(() => {
    if (ready && hash) document.getElementById(hash.slice(1))?.scrollIntoView({ block: 'start' });
  }, [ready, hash]);
}

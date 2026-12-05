import { useMember } from '../../auth/SessionProvider';
import { useDeleteTeamResource, useTeamResources } from '../../data/hooks';
import { ErrorState, Loading } from '../States';
import { timeAgo } from '../../lib/format';

/** Videos and links the team pinned for this model. Signed and marked unverified. */
export function TeamResources({ modelId, empty = 'Nothing pinned yet.' }: { modelId: string; empty?: string }) {
  const { propertyId, userId } = useMember();
  const resources = useTeamResources(propertyId, modelId);
  const remove = useDeleteTeamResource(propertyId, modelId);

  if (resources.isPending) return <Loading />;
  if (resources.isError) return <ErrorState error={resources.error} onRetry={() => resources.refetch()} />;
  if (resources.data.length === 0) return <p className="muted small">{empty}</p>;

  return (
    <ul className="plain-list">
      {resources.data.map((r) => (
        <li key={r.id} className="saved-resource">
          {r.kind === 'video' && (
            <a href={r.url} target="_blank" rel="noopener noreferrer" className="gresult__thumb gresult__thumb--sm">
              {r.thumbnail_url ? <img src={r.thumbnail_url} alt="" loading="lazy" /> : <span>▶</span>}
            </a>
          )}
          <div className="stack-sm">
            <a href={r.url} target="_blank" rel="noopener noreferrer" className="gresult__title">
              {r.kind === 'pdf' ? '📄 ' : ''}
              {r.title}
            </a>
            <span className="muted small">
              {r.source} · pinned by {r.saver?.display_name} {timeAgo(r.created_at)} · unverified
              {r.saved_by === userId && (
                <>
                  {' · '}
                  <button className="text-link text-link--button small" onClick={() => remove.mutate(r.id)}>
                    Remove
                  </button>
                </>
              )}
            </span>
          </div>
        </li>
      ))}
    </ul>
  );
}

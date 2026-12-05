import { useState, type FormEvent } from 'react';
import { useMember } from '../../auth/SessionProvider';
import type { EquipmentModel, SearchResult } from '../../data/api';
import { useAttachDocument, useManufacturerDomains, useSaveTeamResource, useSearchResources } from '../../data/hooks';
import { SearchIcon } from '../Icons';
import { GoogleSearchResults, type GoogleHit, type PinnedAs } from './GoogleSearchResults';

/**
 * One search box for an equipment model, two sources:
 *   - Manuals & web: Google's search widget, limited to the sites in our
 *     Programmable Search Engine (manufacturer domains + manual libraries).
 *   - Videos: YouTube Data API via the search-resources Edge Function (key stays server-side).
 *
 * Every result has a 📌 Pin button. Pinning a result from the manufacturer's
 * own site makes it the verified manual for every unit of this model (the
 * database re-checks the domain). Anything else is pinned for the team:
 * signed with the technician's name and marked unverified.
 */
export function ResourceSearch({ model }: { model: EquipmentModel }) {
  const { propertyId, role } = useMember();
  const videos = useSearchResources();
  const domains = useManufacturerDomains(model.manufacturer);
  const attach = useAttachDocument();
  const save = useSaveTeamResource();
  const [query, setQuery] = useState(`${model.manufacturer} ${model.model_number}`);
  const [runKey, setRunKey] = useState(0);
  const canPin = role === 'maintenance';

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!query.trim()) return;
    setRunKey((k) => k + 1);
    videos.mutate({ modelId: model.id, query });
  }

  /** Official site → verified manual; anything else → pinned for the team. */
  async function pin(hit: GoogleHit | SearchResult): Promise<PinnedAs> {
    const host = new URL(hit.url).hostname.replace(/^www\./, '');
    const official = (domains.data ?? []).some((d) => host === d || host.endsWith(`.${d}`));
    if (official) {
      await attach.mutateAsync({
        modelId: model.id,
        title: hit.title,
        url: hit.url,
        coverageNote: 'Pinned from search by a technician.',
      });
      return 'manual';
    }
    const kind: SearchResult['kind'] =
      'kind' in hit ? hit.kind : /\.pdf($|\?)/i.test(hit.url) ? 'pdf' : /youtube\.com|youtu\.be/.test(host) ? 'video' : 'web';
    await save.mutateAsync({
      propertyId,
      modelId: model.id,
      result: { kind, title: hit.title, url: hit.url, snippet: '', host, official: false, ...('thumbnail' in hit ? { thumbnail: hit.thumbnail, channel: hit.channel } : {}) },
    });
    return 'team';
  }

  const res = videos.data;

  return (
    <div className="stack">
      <form className="gsearch" onSubmit={onSubmit} role="search">
        <SearchIcon size={18} />
        <input value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search manuals and videos" />
        <button className="btn btn--primary btn--sm" disabled={videos.isPending || !query.trim()}>
          {videos.isPending ? 'Searching…' : 'Search'}
        </button>
      </form>
      {canPin && (
        <p className="muted small">
          📌 Pin a result to keep it. Pins from {model.manufacturer}’s own site become the manual; others are pinned for the team.
        </p>
      )}

      {runKey > 0 && (
        <>
          <section className="stack-sm">
            <h3 className="group__label">Manuals & web · Google</h3>
            <GoogleSearchResults query={`${query} manual`} runKey={runKey} onPin={canPin ? pin : undefined} />
          </section>

          <section className="stack-sm">
            <h3 className="group__label">Videos · YouTube</h3>
            {videos.isError && <p className="error-text small">{videos.error.message}</p>}
            {res?.status === 'unavailable' && <p className="muted small">{res.message}</p>}
            {res?.status === 'ok' &&
              (res.videos.length === 0 ? (
                <p className="muted small">
                  No videos found for “{res.query}”. Try a broader search, like the type of equipment and the problem
                  (e.g. “hotel TV no signal”).
                </p>
              ) : (
                <ul className="plain-list">
                  {res.videos.map((r) => (
                    <VideoResult key={r.url} r={r} onPin={canPin ? pin : undefined} />
                  ))}
                </ul>
              ))}
          </section>
        </>
      )}
    </div>
  );
}

function VideoResult({ r, onPin }: { r: SearchResult; onPin?: (r: SearchResult) => Promise<PinnedAs> }) {
  const [state, setState] = useState<'idle' | 'pinning' | 'pinned' | 'error'>('idle');
  return (
    <li className="gresult gresult--video">
      <a href={r.url} target="_blank" rel="noopener noreferrer" className="gresult__thumb">
        {r.thumbnail ? <img src={r.thumbnail} alt="" loading="lazy" /> : <span>▶</span>}
        {r.duration && <span className="gresult__duration">{r.duration}</span>}
      </a>
      <div className="stack-sm">
        <div className="gresult__text">
          <span className="gresult__source">{r.channel}</span>
          <a href={r.url} target="_blank" rel="noopener noreferrer" className="gresult__title">{r.title}</a>
          {r.snippet && <p className="gresult__snippet">{r.snippet}</p>}
        </div>
        {onPin && (
          <button
            type="button"
            className={`pin-btn${state === 'pinned' ? ' is-pinned' : ''}`}
            disabled={state === 'pinning' || state === 'pinned'}
            onClick={async () => {
              setState('pinning');
              try {
                await onPin(r);
                setState('pinned');
              } catch {
                setState('error');
              }
            }}
          >
            {state === 'pinned' ? '📌 Pinned for team' : state === 'pinning' ? 'Pinning…' : '📌 Pin'}
          </button>
        )}
        {state === 'error' && <p className="error-text small">Couldn’t pin that video. Try again.</p>}
      </div>
    </li>
  );
}

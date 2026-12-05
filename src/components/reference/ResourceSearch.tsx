import { useState, type FormEvent } from 'react';
import { useMember } from '../../auth/SessionProvider';
import type { EquipmentModel, SearchResult } from '../../data/api';
import { useAttachDocument, useSaveTeamResource, useSearchResources } from '../../data/hooks';
import { CheckIcon, SearchIcon } from '../Icons';
import { GoogleSearchResults } from './GoogleSearchResults';

/**
 * One search box for an equipment model, two sources:
 *   - Manuals & web: Google's search widget, limited to the sites in our
 *     Programmable Search Engine (manufacturer domains + manual libraries).
 *   - Videos: YouTube Data API via the search-resources Edge Function (key stays server-side).
 * Anything useful can be kept: official PDFs become the verified manual (the
 * database checks the domain); everything else is saved for the team, signed and unverified.
 */
export function ResourceSearch({ model }: { model: EquipmentModel }) {
  const { role } = useMember();
  const videos = useSearchResources();
  const [query, setQuery] = useState(`${model.manufacturer} ${model.model_number}`);
  const [runKey, setRunKey] = useState(0);
  const canAct = role === 'maintenance';

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!query.trim()) return;
    setRunKey((k) => k + 1);
    videos.mutate({ modelId: model.id, query });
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

      {runKey > 0 && (
        <>
          <section className="stack-sm">
            <h3 className="group__label">Manuals & web · Google</h3>
            <GoogleSearchResults query={`${query} manual`} runKey={runKey} />
            {canAct && <AddLink model={model} />}
          </section>

          <section className="stack-sm">
            <h3 className="group__label">Videos · YouTube</h3>
            {videos.isError && <p className="error-text small">{videos.error.message}</p>}
            {res?.status === 'unavailable' && <p className="muted small">{res.message}</p>}
            {res?.status === 'ok' &&
              (res.videos.length === 0 ? (
                <p className="muted small">No videos found.</p>
              ) : (
                <ul className="plain-list">
                  {res.videos.map((r) => (
                    <VideoResult key={r.url} r={r} model={model} canAct={canAct} />
                  ))}
                </ul>
              ))}
          </section>
        </>
      )}
    </div>
  );
}

function VideoResult({ r, model, canAct }: { r: SearchResult; model: EquipmentModel; canAct: boolean }) {
  const { propertyId } = useMember();
  const save = useSaveTeamResource();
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
        {canAct &&
          (save.isSuccess ? (
            <span className="chip-s chip-s--green"><CheckIcon size={14} />Saved</span>
          ) : (
            <button
              className="btn btn--secondary btn--sm"
              disabled={save.isPending}
              onClick={() => save.mutate({ propertyId, modelId: model.id, result: r })}
            >
              Save for team
            </button>
          ))}
        {save.isError && <p className="error-text small">{save.error.message}</p>}
      </div>
    </li>
  );
}

/**
 * Keep something found in the Google results: paste its link. "Attach as manual"
 * only succeeds for the manufacturer's own sites (checked in the database).
 */
function AddLink({ model }: { model: EquipmentModel }) {
  const { propertyId } = useMember();
  const attach = useAttachDocument();
  const save = useSaveTeamResource();
  const [url, setUrl] = useState('');
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState<string | null>(null);

  const valid = /^https:\/\/\S+\.\S+/.test(url.trim());
  const kind: SearchResult['kind'] = /\.pdf($|\?)/i.test(url) ? 'pdf' : /youtube\.com|youtu\.be/.test(url) ? 'video' : 'web';
  const label = title.trim() || url.trim();
  const reset = (msg: string) => {
    setMessage(msg);
    setUrl('');
    setTitle('');
  };

  function attachManual() {
    attach.mutate(
      { modelId: model.id, title: label, url: url.trim(), coverageNote: 'Found with Google search and confirmed by a technician.' },
      { onSuccess: () => reset('Attached as the manual for every unit of this model.') },
    );
  }

  function saveForTeam() {
    let host = '';
    try { host = new URL(url.trim()).hostname.replace(/^www\./, ''); } catch { /* validated above */ }
    save.mutate(
      { propertyId, modelId: model.id, result: { kind, title: label, url: url.trim(), snippet: '', host, official: false } },
      { onSuccess: () => reset('Saved for the team.') },
    );
  }

  return (
    <div className="add-link">
      <p className="small"><strong>Found something useful?</strong> Paste its link to keep it.</p>
      <div className="add-link__fields">
        <input className="input" placeholder="https://…" value={url} onChange={(e) => { setUrl(e.target.value); setMessage(null); }} aria-label="Link" />
        <input className="input" placeholder="Title (optional)" value={title} onChange={(e) => setTitle(e.target.value)} aria-label="Title" />
      </div>
      <div className="row row--wrap-start">
        <button className="btn btn--primary btn--sm" disabled={!valid || attach.isPending} onClick={attachManual}>
          Attach as manual
        </button>
        <button className="btn btn--secondary btn--sm" disabled={!valid || save.isPending} onClick={saveForTeam}>
          Save for team
        </button>
      </div>
      {message && <p className="ok-text small">{message}</p>}
      {(attach.isError || save.isError) && <p className="error-text small">{(attach.error ?? save.error)?.message}</p>}
    </div>
  );
}

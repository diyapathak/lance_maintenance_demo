import { useState, type FormEvent } from 'react';
import { useMember } from '../../auth/SessionProvider';
import type { EquipmentModel, SearchResult } from '../../data/api';
import { useAttachDocument, useSaveTeamResource, useSearchResources } from '../../data/hooks';
import { CheckIcon, SearchIcon } from '../Icons';

/**
 * Google-style search for an equipment model: manuals & PDFs, videos, and web
 * pages, run server-side (Google Custom Search + YouTube). Results from the manufacturer's own
 * domains are marked Official; only those can become the verified manual.
 * Anything useful can be saved for the team as a signed, unverified link.
 */
export function ResourceSearch({ model }: { model: EquipmentModel }) {
  const { propertyId, role } = useMember();
  const search = useSearchResources();
  const attach = useAttachDocument();
  const save = useSaveTeamResource();
  const [query, setQuery] = useState(`${model.manufacturer} ${model.model_number}`);
  const [done, setDone] = useState<Record<string, 'attached' | 'saved'>>({});
  const canAct = role === 'maintenance';
  const res = search.data;

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    search.mutate({ modelId: model.id, query });
  }

  function attachManual(r: SearchResult) {
    attach.mutate(
      { modelId: model.id, title: r.title, url: r.url, coverageNote: `Found by search for “${query}”. ${r.snippet}`.slice(0, 300) },
      { onSuccess: () => setDone((d) => ({ ...d, [r.url]: 'attached' })) },
    );
  }

  function saveForTeam(r: SearchResult) {
    save.mutate({ propertyId, modelId: model.id, result: r }, { onSuccess: () => setDone((d) => ({ ...d, [r.url]: 'saved' })) });
  }

  const actions = (r: SearchResult) =>
    !canAct ? null : done[r.url] ? (
      <span className="chip-s chip-s--green"><CheckIcon size={14} />{done[r.url] === 'attached' ? 'Attached' : 'Saved'}</span>
    ) : (
      <span className="row">
        {r.kind === 'pdf' && r.official && (
          <button className="btn btn--primary btn--sm" onClick={() => attachManual(r)} disabled={attach.isPending}>
            Attach as manual
          </button>
        )}
        <button className="btn btn--secondary btn--sm" onClick={() => saveForTeam(r)} disabled={save.isPending}>
          Save for team
        </button>
      </span>
    );

  return (
    <div className="stack">
      <form className="gsearch" onSubmit={onSubmit} role="search">
        <SearchIcon size={18} />
        <input value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search manuals and videos" />
        <button className="btn btn--primary btn--sm" disabled={search.isPending || !query.trim()}>
          {search.isPending ? 'Searching…' : 'Search'}
        </button>
      </form>

      {search.isError && <p className="error-text" role="alert">{search.error.message}</p>}
      {res?.status === 'unavailable' && <p className="muted">{res.message}</p>}
      {(attach.isError || save.isError) && (
        <p className="error-text" role="alert">{(attach.error ?? save.error)?.message}</p>
      )}

      {res?.status === 'ok' && (
        <>
          <ResultGroup title="Manuals & PDFs" empty="No PDFs found.">
            {res.pdfs.map((r) => (
              <li key={r.url} className="gresult">
                <ResultLine r={r} badge="PDF" />
                {actions(r)}
              </li>
            ))}
          </ResultGroup>

          <ResultGroup title="Videos" empty="No videos found.">
            {res.videos.map((r) => (
              <li key={r.url} className="gresult gresult--video">
                <a href={r.url} target="_blank" rel="noopener noreferrer" className="gresult__thumb">
                  {r.thumbnail ? <img src={r.thumbnail} alt="" loading="lazy" /> : <span>▶</span>}
                  {r.duration && <span className="gresult__duration">{r.duration}</span>}
                </a>
                <div className="stack-sm">
                  <ResultLine r={r} />
                  {actions(r)}
                </div>
              </li>
            ))}
          </ResultGroup>

          <ResultGroup title="Web" empty="No pages found.">
            {res.web.map((r) => (
              <li key={r.url} className="gresult">
                <ResultLine r={r} />
                {actions(r)}
              </li>
            ))}
          </ResultGroup>
        </>
      )}
    </div>
  );
}

function ResultGroup({ title, empty, children }: { title: string; empty: string; children: React.ReactNode[] }) {
  return (
    <section className="stack-sm">
      <h3 className="group__label">{title}</h3>
      {children.length === 0 ? <p className="muted small">{empty}</p> : <ul className="plain-list">{children}</ul>}
    </section>
  );
}

function ResultLine({ r, badge }: { r: SearchResult; badge?: string }) {
  return (
    <div className="gresult__text">
      <span className="gresult__source">
        {r.channel ?? r.host}
        {r.official && <span className="chip-s chip-s--green gresult__chip">Official</span>}
        {badge && <span className="chip-s chip-s--neutral gresult__chip">{badge}</span>}
      </span>
      <a href={r.url} target="_blank" rel="noopener noreferrer" className="gresult__title">
        {r.title}
      </a>
      {r.snippet && <p className="gresult__snippet">{r.snippet}</p>}
    </div>
  );
}

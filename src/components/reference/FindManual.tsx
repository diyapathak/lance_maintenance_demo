import type { EquipmentModel } from '../../data/api';
import { useAttachDocument, useFindManual } from '../../data/hooks';

/**
 * Optional live discovery. Search runs server-side on manufacturer-owned sites;
 * the technician reviews the evidence and confirms before anything is saved.
 * If the exact model can't be confirmed, we show the support page and attach nothing.
 */
export function FindManual({ model }: { model: EquipmentModel }) {
  const search = useFindManual();
  const attach = useAttachDocument();
  const result = search.data;

  return (
    <div className="stack-sm">
      <button
        className="btn btn--secondary"
        onClick={() => search.mutate(model.id)}
        disabled={search.isPending}
      >
        {search.isPending ? 'Searching manufacturer sites…' : `Find manual for ${model.model_number}`}
      </button>

      {search.isError && <p className="error-text" role="alert">{search.error.message}</p>}

      {result && result.status !== 'ok' && (
        <p className="muted small">
          {result.message}{' '}
          {result.supportUrl && (
            <a href={result.supportUrl} target="_blank" rel="noopener noreferrer" className="text-link">
              Open {model.manufacturer} support ↗
            </a>
          )}
        </p>
      )}

      {result?.status === 'ok' && result.candidates.length === 0 && (
        <p className="muted small">
          No guide confirmed for {model.model_number}.{' '}
          <a href={result.supportUrl} target="_blank" rel="noopener noreferrer" className="text-link">
            Open {model.manufacturer} support ↗
          </a>
        </p>
      )}

      {result?.status === 'ok' && result.candidates.length > 0 && (
        <ul className="plain-list">
          {result.candidates.map((c) => (
            <li key={c.url} className="candidate">
              <a href={c.url} target="_blank" rel="noopener noreferrer" className="guide__link">
                {c.title} <span aria-hidden>↗</span>
              </a>
              <span className="muted small">{new URL(c.url).hostname}</span>
              <p className="small">
                {c.modelConfirmed ? '✓ ' : '⚠︎ Model not confirmed. '}
                {c.evidence || 'No evidence returned.'}
              </p>
              <button
                className="btn btn--primary btn--sm"
                disabled={!c.modelConfirmed || attach.isPending}
                onClick={() =>
                  attach.mutate({ modelId: model.id, title: c.title, url: c.url, coverageNote: c.evidence })
                }
              >
                Attach guide
              </button>
            </li>
          ))}
        </ul>
      )}

      {attach.isError && <p className="error-text" role="alert">{attach.error.message}</p>}
    </div>
  );
}

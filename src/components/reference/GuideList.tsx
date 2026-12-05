import type { ReactNode } from 'react';
import type { ModelDocument } from '../../data/api';

/** Confirmed manufacturer documents for a model. Links open the official source. */
export function GuideList({ documents, emptyAction }: { documents: ModelDocument[]; emptyAction?: ReactNode }) {
  if (documents.length === 0) {
    return (
      <div className="stack-sm">
        <p className="muted">No verified manufacturer guide for this model yet.</p>
        {emptyAction}
      </div>
    );
  }
  return (
    <ul className="plain-list">
      {documents.map((d) => (
        <li key={d.id} className="guide">
          <a href={d.url} target="_blank" rel="noopener noreferrer" className="guide__link">
            {d.title} <span aria-hidden>↗</span>
          </a>
          <span className="muted small">
            {new URL(d.url).hostname}
            {d.coverage_note ? ` · ${d.coverage_note}` : ''}
          </span>
        </li>
      ))}
    </ul>
  );
}

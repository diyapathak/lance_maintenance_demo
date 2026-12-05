import type { ReactNode } from 'react';

/**
 * Collapsible card built on <details>, so it is keyboard-accessible without JS.
 * Work orders open these by default for first-time work and collapse them on
 * repeat work. Same content either way; only the prominence changes.
 */
export function Section({
  title,
  summary,
  open,
  children,
}: {
  title: string;
  /** One-line preview shown next to the title, useful when collapsed. */
  summary?: ReactNode;
  open: boolean;
  children: ReactNode;
}) {
  return (
    <details className="section" open={open}>
      <summary className="section__summary">
        <span className="section__title">{title}</span>
        {summary && <span className="section__preview">{summary}</span>}
      </summary>
      <div className="section__body">{children}</div>
    </details>
  );
}

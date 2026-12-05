import type { ReactNode } from 'react';

/** Page title row, like Lance's: title and subtitle on the left, actions on the right. */
export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    <header className="page-header">
      <div>
        <h1 className="page-title">{title}</h1>
        {subtitle && <p className="page-subtitle">{subtitle}</p>}
      </div>
      {actions && <div className="page-actions">{actions}</div>}
    </header>
  );
}

/** Lance-style stats strip: small label above a large value. */
export function Stats({ items }: { items: { label: string; value: ReactNode; tone?: 'green' | 'red' | 'amber' }[] }) {
  return (
    <dl className="stat-strip">
      {items.map((s) => (
        <div key={s.label} className="stat-strip__item">
          <dt>{s.label}</dt>
          <dd className={s.tone ? `tone-${s.tone}` : undefined}>{s.value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Lance-style filter pills ("Out of Range 0 · All 10"). */
export function FilterPills<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { id: T; label: string; count?: number }[];
  value: T;
  onChange: (id: T) => void;
}) {
  return (
    <div className="filter-pills" role="tablist">
      {options.map((o) => (
        <button
          key={o.id}
          role="tab"
          aria-selected={value === o.id}
          className={`filter-pill${value === o.id ? ' is-active' : ''}`}
          onClick={() => onChange(o.id)}
        >
          {o.label}
          {o.count !== undefined && <span className="filter-pill__count">{o.count}</span>}
        </button>
      ))}
    </div>
  );
}

/** Section heading inside a page, with an optional count and link/action on the right. */
export function SectionHeading({ title, count, aside }: { title: string; count?: number; aside?: ReactNode }) {
  return (
    <div className="section-heading">
      <h2>
        {title}
        {count !== undefined && <span className="count-badge">{count}</span>}
      </h2>
      {aside}
    </div>
  );
}

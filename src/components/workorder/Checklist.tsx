import { useState } from 'react';

/**
 * PM steps from the task type (e.g. AC filter change). Ticks are a memory aid
 * on this screen only and are not saved; persisting step completion is a
 * possible next step once we confirm technicians want it.
 */
export function Checklist({ steps }: { steps: string[] }) {
  const [done, setDone] = useState<boolean[]>(() => steps.map(() => false));
  const count = done.filter(Boolean).length;

  return (
    <div className="stack-sm">
      <ol className="checklist">
        {steps.map((step, i) => (
          <li key={i}>
            <label className={`checklist__item${done[i] ? ' is-done' : ''}`}>
              <input
                type="checkbox"
                checked={done[i]}
                onChange={() => setDone((d) => d.map((v, j) => (j === i ? !v : v)))}
              />
              <span>{step}</span>
            </label>
          </li>
        ))}
      </ol>
      <p className="muted small">
        {count}/{steps.length} checked · not saved
      </p>
    </div>
  );
}

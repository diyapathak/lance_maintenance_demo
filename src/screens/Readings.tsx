import { useState } from 'react';
import { useMember } from '../auth/SessionProvider';
import { useReadingPoints, useSaveReadings } from '../data/hooks';
import type { ReadingPoint } from '../data/api';
import { ErrorState, Loading } from '../components/States';
import { CheckIcon } from '../components/Icons';
import { PageHeader, Stats } from '../components/Page';
import { isToday, timeAgo } from '../lib/format';

/**
 * Simple daily readings form, a stand-in for Lance's Readings so the demo
 * shows a technician's whole day. One input per point; the last value is shown as a
 * reference. Not part of the onboarding module.
 */
export function Readings() {
  const { propertyId, role } = useMember();
  const points = useReadingPoints(propertyId);
  const save = useSaveReadings(propertyId);
  const [values, setValues] = useState<Record<string, string>>({});
  const canRecord = role === 'maintenance';

  if (points.isPending) return <Loading />;
  if (points.isError) return <ErrorState error={points.error} onRetry={() => points.refetch()} />;

  const entries = Object.entries(values)
    .filter(([, v]) => v.trim() !== '' && !Number.isNaN(Number(v)))
    .map(([pointId, v]) => ({ pointId, value: Number(v) }));
  const doneCount = points.data.filter(recordedToday).length;

  function onSave() {
    save.mutate(entries, { onSuccess: () => setValues({}) });
  }

  return (
    <section className="page page--narrow">
      <PageHeader title="Readings" subtitle="Daily readings for boiler and pool" />
      <Stats
        items={[
          { label: 'Recorded today', value: `${doneCount}/${points.data.length}`, tone: doneCount === points.data.length ? 'green' : undefined },
          { label: 'Sources', value: new Set(points.data.map((p) => p.location)).size },
        ]}
      />

      <ul className="cards">
        {points.data.map((p) => {
          const last = p.readings[0];
          const done = recordedToday(p);
          return (
            <li key={p.id} className="reading">
              <div className="reading__head">
                <div>
                  <p className="reading__name">{p.name}</p>
                  <p className="muted small">{p.location}</p>
                </div>
                {done && (
                  <span className="chip-s chip-s--green">
                    <CheckIcon size={14} />
                    {last.value} {p.unit}
                  </span>
                )}
              </div>
              {canRecord && !done && (
                <label className="reading__input">
                  <input
                    className="input"
                    inputMode="decimal"
                    placeholder="Enter value"
                    value={values[p.id] ?? ''}
                    onChange={(e) => setValues((v) => ({ ...v, [p.id]: e.target.value.replace(/[^0-9.-]/g, '') }))}
                    aria-label={`${p.name} in ${p.unit}`}
                  />
                  <span className="reading__unit">{p.unit}</span>
                </label>
              )}
              {last && (
                <p className="muted small">
                  Last: {last.value} {p.unit} · {last.recorder?.display_name} · {timeAgo(last.recorded_at)}
                </p>
              )}
            </li>
          );
        })}
      </ul>

      {save.isError && <p className="error-text" role="alert">Couldn’t save. {save.error.message}</p>}
      {canRecord && doneCount < points.data.length && (
        <button className="btn btn--primary btn--block" disabled={entries.length === 0 || save.isPending} onClick={onSave}>
          {save.isPending ? 'Saving…' : entries.length ? `Save ${entries.length} reading${entries.length === 1 ? '' : 's'}` : 'Save readings'}
        </button>
      )}
    </section>
  );
}

export const recordedToday = (p: ReadingPoint) => !!p.readings[0] && isToday(p.readings[0].recorded_at);

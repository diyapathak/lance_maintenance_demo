// Pure helpers for the Learn section: group units into equipment types and
// summarize who has worked on each type, from completed work orders.
import type { CompletedWork, EquipmentModel, PropertyAsset } from '../data/api';

export type EquipmentType = {
  model: EquipmentModel;
  units: { id: string; label: string; room: string }[];
};

/** One entry per equipment model at the property, sorted by category then name. */
export function groupByModel(assets: PropertyAsset[]): EquipmentType[] {
  const byModel = new Map<string, EquipmentType>();
  for (const a of assets) {
    if (!a.model) continue;
    const entry = byModel.get(a.model.id) ?? { model: a.model, units: [] };
    entry.units.push({ id: a.id, label: a.label, room: a.room.number });
    byModel.set(a.model.id, entry);
  }
  return [...byModel.values()]
    .map((e) => ({ ...e, units: e.units.sort((x, y) => x.room.localeCompare(y.room)) }))
    .sort((a, b) => a.model.category.localeCompare(b.model.category) || a.model.display_name.localeCompare(b.model.display_name));
}

export type Person = { id: string; name: string; jobs: number; lastAt: string };

/** People who completed work on a model, most jobs first. Names come only from recorded completions. */
export function peopleForModel(completed: CompletedWork[], modelId: string): Person[] {
  const people = new Map<string, Person>();
  for (const w of completed) {
    if (w.asset?.model_id !== modelId || !w.completed_by || !w.completed_at) continue;
    const p = people.get(w.completed_by) ?? { id: w.completed_by, name: w.completer?.display_name ?? 'Unknown', jobs: 0, lastAt: w.completed_at };
    p.jobs += 1;
    if (w.completed_at > p.lastAt) p.lastAt = w.completed_at;
    people.set(w.completed_by, p);
  }
  return [...people.values()].sort((a, b) => b.jobs - a.jobs || b.lastAt.localeCompare(a.lastAt));
}

/** Models the given user has completed work on at the property. */
export function modelsWorkedOn(completed: CompletedWork[], userId: string): Set<string> {
  return new Set(completed.flatMap((w) => (w.completed_by === userId && w.asset?.model_id ? [w.asset.model_id] : [])));
}

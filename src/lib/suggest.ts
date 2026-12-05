// Suggests which equipment in a room a guest's description is about.
//
// Deliberately simple and explainable: each equipment model has a list of
// symptom keywords (seeded in the database). An asset is "suggested" when any
// of its keywords appears in the request text. The technician always confirms;
// "AC isn't working" legitimately matches both the PTAC and the thermostat.
import type { Asset, TaskType } from '../data/api';

/** Lowercase words, keeping "a/c" intact. "AC isn't working!" → ["ac", "isn't", "working"] */
function words(text: string): Set<string> {
  return new Set(text.toLowerCase().match(/[a-z0-9/']+/g) ?? []);
}

export function suggestAssets(requestText: string, assets: Asset[]) {
  const tokens = words(requestText);
  const scored = assets.map((asset) => ({
    asset,
    score: (asset.model?.symptom_keywords ?? []).filter((k) => tokens.has(k)).length,
  }));
  const suggested = scored
    .filter((s) => s.score > 0)
    .sort((a, b) => b.score - a.score || a.asset.label.localeCompare(b.asset.label))
    .map((s) => s.asset);
  const others = assets
    .filter((a) => !suggested.includes(a))
    .sort((a, b) => a.label.localeCompare(b.label));
  return { suggested, others };
}

/**
 * Task types that fit the chosen equipment come first. For a guest request we
 * default to the reactive task (no checklist) rather than a PM like a filter change.
 */
export function rankTaskTypes(taskTypes: TaskType[], equipmentType: string | undefined) {
  const matching = taskTypes.filter((t) => t.equipment_type === equipmentType);
  const rest = taskTypes.filter((t) => t.equipment_type !== equipmentType);
  const defaultId = (matching.find((t) => t.checklist.length === 0) ?? matching[0])?.id;
  return { matching, rest, defaultId };
}

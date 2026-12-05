import { useMemo, useState } from 'react';
import type { Asset, WorkOrderDetail } from '../../data/api';
import { useLinkWorkOrder, useTaskTypes } from '../../data/hooks';
import { rankTaskTypes, suggestAssets } from '../../lib/suggest';

/**
 * Step 1 of a work order for maintenance: pick the equipment in this room and
 * confirm the task type, or tap "No equipment" when none is involved (one tap,
 * defaults to General repair; the task type can be changed afterwards). Suggestions come from the guest's words, but the
 * technician always confirms. A wrong automatic match would show the wrong
 * settings and file history against the wrong unit.
 */
export function EquipmentPicker({
  workOrder,
  onCancel,
}: {
  workOrder: WorkOrderDetail;
  /** Present when changing an existing link. */
  onCancel?: () => void;
}) {
  const taskTypes = useTaskTypes();
  const link = useLinkWorkOrder();
  const assets = workOrder.room?.assets ?? [];

  const { suggested, others } = useMemo(
    () => suggestAssets(workOrder.request_text, assets),
    [workOrder.request_text, assets],
  );

  // Preselect: the current link, or the only suggestion when there is exactly one.
  const [assetId, setAssetId] = useState<string | undefined>(
    workOrder.asset?.id ?? (suggested.length === 1 ? suggested[0].id : undefined),
  );
  const asset = assets.find((a) => a.id === assetId);

  // Task type follows the equipment unless the tech picks one explicitly.
  const ranked = rankTaskTypes(taskTypes.data ?? [], asset?.model?.equipment_type);
  const [pickedTaskTypeId, setPickedTaskTypeId] = useState<string | undefined>(workOrder.task_type?.id);
  const taskTypeId = pickedTaskTypeId ?? ranked.defaultId;

  function chooseAsset(a: Asset) {
    setAssetId(a.id);
    setPickedTaskTypeId(undefined); // re-derive the default for the new equipment
  }

  function confirm() {
    if (!assetId || !taskTypeId) return;
    link.mutate({ workOrderId: workOrder.id, assetId, taskTypeId }, { onSuccess: () => onCancel?.() });
  }

  const generalRepair = (taskTypes.data ?? []).find((t) => t.name === 'General repair') ?? (taskTypes.data ?? []).find((t) => !t.equipment_type);
  function skipEquipment() {
    if (!generalRepair) return;
    link.mutate({ workOrderId: workOrder.id, assetId: null, taskTypeId: generalRepair.id }, { onSuccess: () => onCancel?.() });
  }

  return (
    <div className="card stack">
      <div className="card__head">
        <h2 className="card__title">Which equipment?</h2>
        <button
          type="button"
          className="btn btn--secondary btn--sm"
          onClick={skipEquipment}
          disabled={!generalRepair || link.isPending}
        >
          No equipment
        </button>
      </div>

      {suggested.length > 0 && (
        <AssetChoices label="Suggested from the request" assets={suggested} selectedId={assetId} onPick={chooseAsset} />
      )}
      <AssetChoices
        label={suggested.length > 0 ? 'Other equipment in this room' : 'Equipment in this room'}
        assets={others}
        selectedId={assetId}
        onPick={chooseAsset}
      />

      <div className="field">
        <label htmlFor="task-type" className="field__label">Task type</label>
        <select
          id="task-type"
          className="input"
          value={taskTypeId ?? ''}
          onChange={(e) => setPickedTaskTypeId(e.target.value)}
          disabled={!asset || taskTypes.isPending}
        >
          {!taskTypeId && <option value="">Choose equipment first</option>}
          {ranked.matching.length > 0 && (
            <optgroup label={`For ${asset?.label ?? 'this equipment'}`}>
              {ranked.matching.map((t) => (
                <option key={t.id} value={t.id}>{t.name}</option>
              ))}
            </optgroup>
          )}
          <optgroup label="Other">
            {ranked.rest.map((t) => (
              <option key={t.id} value={t.id}>{t.name}</option>
            ))}
          </optgroup>
        </select>
      </div>

      {link.isError && <p className="error-text" role="alert">{link.error.message}</p>}

      <div className="row">
        {onCancel && (
          <button className="btn btn--secondary" onClick={onCancel} disabled={link.isPending}>
            Cancel
          </button>
        )}
        <button className="btn btn--primary btn--grow" onClick={confirm} disabled={!assetId || !taskTypeId || link.isPending}>
          {link.isPending ? 'Saving…' : 'Confirm equipment'}
        </button>
      </div>
    </div>
  );
}

function AssetChoices({
  label,
  assets,
  selectedId,
  onPick,
}: {
  label: string;
  assets: Asset[];
  selectedId: string | undefined;
  onPick: (a: Asset) => void;
}) {
  if (assets.length === 0) return null;
  return (
    <fieldset className="field">
      <legend className="field__label">{label}</legend>
      <div className="choices">
        {assets.map((a) => (
          <label key={a.id} className={`choice${a.id === selectedId ? ' is-selected' : ''}`}>
            <input type="radio" name="asset" checked={a.id === selectedId} onChange={() => onPick(a)} />
            <span className="choice__title">{a.label}</span>
            <span className="choice__meta">
              {a.model?.manufacturer} {a.model?.model_number}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

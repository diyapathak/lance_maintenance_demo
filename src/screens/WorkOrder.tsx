import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { useMember } from '../auth/SessionProvider';
import { useDocuments, useIsFirstTime, useLinkWorkOrder, useNote, useRoomWork, useSimilarWork, useTaskTypes, useWorkOrder } from '../data/hooks';
import type { WorkOrderDetail } from '../data/api';
import { Empty, ErrorState, Loading } from '../components/States';
import { StatusPill } from '../components/StatusPill';
import { EquipmentPicker } from '../components/workorder/EquipmentPicker';
import { Checklist } from '../components/workorder/Checklist';
import { CompleteForm } from '../components/workorder/CompleteForm';
import { Section } from '../components/reference/Section';
import { SettingsNoteView, settingsPreview } from '../components/reference/SettingsNote';
import { GuideList } from '../components/reference/GuideList';
import { SimilarWorkList, WhoHasDoneThis } from '../components/reference/SimilarWork';
import { TeamNotes } from '../components/reference/TeamNotes';
import { TeamResources } from '../components/reference/TeamResources';
import { SparkleIcon } from '../components/Icons';
import { dueLabel, timeAgo } from '../lib/format';

/**
 * One job from request to completion, laid out like Lance's To-Do detail:
 * the job on the left, and on the right (where Lance shows Activity) the
 * onboarding module's "Learn this equipment" panel. Stacks on phones.
 *   1. Read the guest's symptom (kept separate from the maintenance task type).
 *   2. Maintenance links equipment from this room and confirms the task type.
 *   3. The linked equipment brings in: who's done this, hotel settings,
 *      team notes, the manufacturer guide, and ranked similar work.
 *   4. Complete with an optional write-up, or leave it open.
 */
export function WorkOrder() {
  const { id = '' } = useParams();
  const member = useMember();
  const query = useWorkOrder(id);
  const [changingEquipment, setChangingEquipment] = useState(false);

  if (query.isPending) return <Loading />;
  if (query.isError) return <ErrorState error={query.error} onRetry={() => query.refetch()} />;
  if (!query.data) return <Empty>This work order doesn’t exist or isn’t at your property.</Empty>;

  const wo = query.data;
  const isMaintenance = member.role === 'maintenance';
  const isCompleted = wo.status === 'completed';
  // Linked once a task type is confirmed; equipment is optional ("No equipment" jobs).
  const isLinked = !!wo.task_type;
  const showPicker = isMaintenance && !isCompleted && (!isLinked || changingEquipment);

  const checklist = wo.task_type?.checklist ?? [];
  const showLearn = isLinked && !showPicker;

  return (
    <section className="page">
      <Link to={wo.source === 'scheduled' ? '/pm' : '/todos'} className="back-link">
        ‹ {wo.source === 'scheduled' ? 'Preventive Maintenance' : 'To-Dos'}
      </Link>

      <div className={`wo-layout${showLearn ? ' wo-layout--learn' : ''}`}>
        <div className="wo-main stack">
          <RequestHeader wo={wo} />
          {isCompleted && <CompletedCard wo={wo} />}
          {showPicker ? (
            <>
              <EquipmentPicker
                workOrder={wo}
                onCancel={changingEquipment ? () => setChangingEquipment(false) : undefined}
              />
              <RoomLastWork roomId={wo.room?.id} roomNumber={wo.room?.number} excludeId={wo.id} />
            </>
          ) : isLinked ? (
            <LinkedEquipment
              wo={wo}
              onChange={isMaintenance && !isCompleted ? () => setChangingEquipment(true) : undefined}
            />
          ) : null}
          {showLearn && checklist.length > 0 && !isCompleted && (
            <div className="card stack">
              <h2 className="card__title">Steps</h2>
              <Checklist steps={checklist} />
            </div>
          )}
        </div>

        {showLearn && (
          <aside className="wo-learn" aria-label="Learn this equipment">
            <h2 className="wo-learn__title">
              <SparkleIcon size={16} /> Learn this equipment
            </h2>
            {wo.asset ? <Reference wo={wo} /> : <TaskReference wo={wo} />}
          </aside>
        )}

        {showLearn && isMaintenance && !isCompleted && (
          <div className="wo-complete">
            <CompleteForm workOrderId={wo.id} />
          </div>
        )}
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------
// Header and status
// ---------------------------------------------------------------------------
function RequestHeader({ wo }: { wo: WorkOrderDetail }) {
  const origin =
    wo.source === 'scheduled'
      ? `Scheduled maintenance${wo.scheduled_for ? ` · ${dueLabel(wo.scheduled_for)}` : ''}`
      : `${wo.source === 'front_desk' ? 'Front desk' : 'Maintenance'}${wo.creator ? ` · ${wo.creator.display_name}` : ''} · ${timeAgo(wo.created_at)}`;

  return (
    <header className="wo-header">
      <div className="wo-header__top">
        <Link to={`/registry/rooms/${wo.room?.number}`} className="room-badge room-badge--lg">
          {wo.room?.number}
        </Link>
        <div className="row row--wrap">
          {wo.urgency === 'urgent' && !wo.completed_at && <span className="pill pill--warn">Urgent</span>}
          <StatusPill status={wo.status} />
        </div>
      </div>
      <h1 className="screen__title">{wo.request_text}</h1>
      <p className="muted small">{origin}</p>
    </header>
  );
}

function CompletedCard({ wo }: { wo: WorkOrderDetail }) {
  return (
    <div className="confirm-card">
      <p>
        <strong>Completed by {wo.completer?.display_name ?? 'unknown'}</strong>{' '}
        <span className="muted">{wo.completed_at && timeAgo(wo.completed_at)}</span>
      </p>
      <p className={wo.resolution ? '' : 'muted'}>{wo.resolution ?? 'No write-up recorded.'}</p>
    </div>
  );
}

function LinkedEquipment({ wo, onChange }: { wo: WorkOrderDetail; onChange?: () => void }) {
  const model = wo.asset?.model;
  if (!wo.asset) return <NoEquipment wo={wo} onChange={onChange} />;
  return (
    <div className="card linked">
      <div>
        <p className="muted small">{wo.task_type?.name}</p>
        <Link to={`/registry/assets/${wo.asset?.id}`} className="linked__title">
          {wo.asset?.label}
        </Link>
        <p className="muted small">
          {model?.manufacturer} {model?.model_number} · {model?.display_name}
        </p>
      </div>
      {onChange && (
        <button className="btn btn--secondary btn--sm" onClick={onChange}>
          Change
        </button>
      )}
    </div>
  );
}

/**
 * A job with no equipment: show the task type, switchable in place among
 * non-equipment types, plus a way back to picking equipment.
 */
function NoEquipment({ wo, onChange }: { wo: WorkOrderDetail; onChange?: () => void }) {
  const taskTypes = useTaskTypes();
  const link = useLinkWorkOrder();
  const general = (taskTypes.data ?? []).filter((t) => !t.equipment_type);
  return (
    <div className="card linked">
      <div className="stack-sm">
        <p className="muted small">No equipment</p>
        {onChange ? (
          <select
            className="input input--inline"
            value={wo.task_type?.id ?? ''}
            disabled={link.isPending}
            aria-label="Task type"
            onChange={(e) => link.mutate({ workOrderId: wo.id, assetId: null, taskTypeId: e.target.value })}
          >
            {general.map((t) => (
              <option key={t.id} value={t.id}>{t.name}</option>
            ))}
          </select>
        ) : (
          <p className="linked__title">{wo.task_type?.name}</p>
        )}
        {link.isError && <p className="error-text small">{link.error.message}</p>}
      </div>
      {onChange && (
        <button className="btn btn--secondary btn--sm" onClick={onChange}>
          Pick equipment
        </button>
      )}
    </div>
  );
}

/** Before equipment is confirmed: who last worked in this room (may be unrelated equipment). */
function RoomLastWork({ roomId, roomNumber, excludeId }: { roomId?: string; roomNumber?: string; excludeId: string }) {
  const work = useRoomWork(roomId);
  const last = work.data?.find((w) => w.status === 'completed' && w.id !== excludeId);
  if (!last) return null;
  return (
    <p className="hint">
      Last work in Room {roomNumber}: <strong>{last.completer?.display_name}</strong>, {timeAgo(last.completed_at!)}
      {' · '}
      {last.asset?.label ?? 'no equipment'}
      {last.task_type ? ` (${last.task_type.name})` : ''}
    </p>
  );
}

// ---------------------------------------------------------------------------
// Reference: what the hotel expects, what the manufacturer says, what the team did
// ---------------------------------------------------------------------------
function Reference({ wo }: { wo: WorkOrderDetail }) {
  const member = useMember();
  const model = wo.asset!.model!;
  const isMaintenance = member.role === 'maintenance';
  const isActive = wo.status !== 'completed';

  const firstTime = useIsFirstTime(wo.id, isMaintenance && isActive);
  const similar = useSimilarWork(wo.id, true);
  const note = useNote(member.propertyId, model.id);
  const documents = useDocuments(model.id);

  // First-time work: everything open. Repeat work: same content, collapsed.
  const expanded = isMaintenance && isActive && firstTime.data === true;
  const assetHref = `/registry/assets/${wo.asset!.id}`;
  const topPerson = similar.data?.find((r) => r.completed_by !== member.userId);

  return (
    <div className="stack">
      {isMaintenance && isActive && firstTime.data !== undefined && (
        <div className={`banner${expanded ? ' banner--first' : ''}`}>
          {expanded ? (
            <>
              <strong>First time doing {wo.task_type?.name.toLowerCase()} at {member.propertyName}.</strong> Here’s what
              the team already knows.
            </>
          ) : (
            <>You’ve done this before. Reference is below if you need it.</>
          )}
        </div>
      )}

      <Section
        title="Who’s done this"
        summary={topPerson ? `${topPerson.completed_by_name} · ${timeAgo(topPerson.completed_at)}` : 'Nobody yet'}
        open={expanded}
      >
        {similar.isPending ? <Loading /> : similar.isError ? (
          <ErrorState error={similar.error} onRetry={() => similar.refetch()} />
        ) : (
          <WhoHasDoneThis rows={similar.data} currentUserId={member.userId} />
        )}
      </Section>

      <Section title="Hotel settings" summary={settingsPreview(note.data)} open={expanded}>
        {note.isPending ? <Loading /> : note.isError ? (
          <ErrorState error={note.error} onRetry={() => note.refetch()} />
        ) : (
          <SettingsNoteView
            note={note.data}
            scope={`every ${model.manufacturer} ${model.model_number} at ${member.propertyName}`}
            editHref={isMaintenance ? `${assetHref}#settings` : undefined}
          />
        )}
      </Section>

      <Section title="Team notes" open={expanded}>
        <TeamNotes modelId={model.id} compact />
      </Section>

      <Section
        title="Manufacturer guide"
        summary={documents.data ? (documents.data.length ? 'Official guide' : 'None yet') : undefined}
        open={expanded}
      >
        {documents.isPending ? <Loading /> : documents.isError ? (
          <ErrorState error={documents.error} onRetry={() => documents.refetch()} />
        ) : (
          <GuideList
            documents={documents.data}
            emptyAction={<Link to={`/learn/${model.id}#search`} className="text-link">Search manuals & videos</Link>}
          />
        )}
      </Section>

      <Section title="Videos & links" open={expanded}>
        <TeamResources modelId={model.id} empty="Nothing pinned yet. Search from the equipment page." />
      </Section>

      <Section
        title="Similar past work"
        summary={similar.data ? `${similar.data.length} job${similar.data.length === 1 ? '' : 's'}` : undefined}
        open={expanded}
      >
        {similar.isPending ? <Loading /> : similar.isError ? (
          <ErrorState error={similar.error} onRetry={() => similar.refetch()} />
        ) : (
          <SimilarWorkList rows={similar.data} />
        )}
      </Section>

      <Link to={`/learn/${model.id}`} className="text-link small">
        Everything about the {model.display_name} →
      </Link>
    </div>
  );
}

/**
 * Learning panel for a job with no equipment: the same "who's done this" and
 * similar-work ranking, matched by task type at this hotel.
 */
function TaskReference({ wo }: { wo: WorkOrderDetail }) {
  const member = useMember();
  const similar = useSimilarWork(wo.id, true);
  if (similar.isPending) return <Loading />;
  if (similar.isError) return <ErrorState error={similar.error} onRetry={() => similar.refetch()} />;
  return (
    <div className="stack">
      <Section title="Who’s done this" open>
        <WhoHasDoneThis rows={similar.data} currentUserId={member.userId} />
      </Section>
      <Section title={`Past ${wo.task_type?.name.toLowerCase()} jobs`} open={similar.data.length > 0}>
        <SimilarWorkList rows={similar.data} />
      </Section>
    </div>
  );
}

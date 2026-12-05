// All database reads and writes live here. Screens never call Supabase directly;
// they use the hooks in ./hooks.ts, which wrap these functions with caching.
//
// Access rules are NOT enforced here. Row-level security and the database
// functions (link_work_order, complete_work_order) are the source of truth;
// this module only shapes requests and responses for the UI.
import { supabase } from '../lib/supabase';
import type { Database, Json } from '../lib/database.types';

type Enums = Database['public']['Enums'];
export type MemberRole = Enums['member_role'];
export type Urgency = Enums['work_order_urgency'];
export type WorkOrderStatus = Enums['work_order_status'];

// ---------------------------------------------------------------------------
// Error handling
// ---------------------------------------------------------------------------
type PgError = { message: string; code?: string };

/** Turns database errors into messages a technician can act on. */
function friendlyMessage(error: PgError): string {
  if (error.code === '23503' && error.message.includes('asset_id_room_id')) {
    return 'That equipment is not in this room.';
  }
  if (error.code === '42501') return 'You don’t have permission to do that.';
  return error.message;
}

/** Throws Supabase errors so TanStack Query shows them as error states. */
function unwrap<T>({ data, error }: { data: T; error: PgError | null }): T {
  if (error) throw new Error(friendlyMessage(error));
  return data;
}

// ---------------------------------------------------------------------------
// Session / membership
// ---------------------------------------------------------------------------
export type Membership = {
  role: MemberRole;
  propertyId: string;
  propertyName: string;
  displayName: string;
};

/** The demo assumes one property per user; a real app would let users pick. */
export async function fetchMembership(userId: string): Promise<Membership | null> {
  const row = unwrap(
    await supabase
      .from('property_members')
      .select('role, property:properties(id, name), profile:profiles(display_name)')
      .eq('user_id', userId)
      .maybeSingle(),
  );
  if (!row || !row.property || !row.profile) return null;
  return {
    role: row.role,
    propertyId: row.property.id,
    propertyName: row.property.name,
    displayName: row.profile.display_name,
  };
}

// ---------------------------------------------------------------------------
// Rooms, equipment, task types
// ---------------------------------------------------------------------------
export type Room = { id: string; number: string; floor: number; room_type: string | null };

export async function fetchRooms(propertyId: string): Promise<Room[]> {
  const rows = unwrap(
    await supabase
      .from('rooms')
      .select('id, number, floor, room_type')
      .eq('property_id', propertyId)
      .order('number'),
  );
  return rows ?? [];
}

const modelSelect = 'id, manufacturer, model_number, display_name, equipment_type, category, symptom_keywords';
const assetSelect = `id, label, room_id, model:equipment_models(${modelSelect})`;

export async function fetchRoomByNumber(propertyId: string, number: string) {
  return unwrap(
    await supabase
      .from('rooms')
      .select(`id, number, floor, room_type, assets(${assetSelect})`)
      .eq('property_id', propertyId)
      .eq('number', number)
      .maybeSingle(),
  );
}
export type RoomWithAssets = NonNullable<Awaited<ReturnType<typeof fetchRoomByNumber>>>;
export type Asset = RoomWithAssets['assets'][number];
export type EquipmentModel = NonNullable<Asset['model']>;

export async function fetchAsset(assetId: string) {
  return unwrap(
    await supabase
      .from('assets')
      .select(`${assetSelect}, room:rooms(id, number, floor, property_id)`)
      .eq('id', assetId)
      .maybeSingle(),
  );
}

/** How many assets of this model exist at the property: the reach of a note edit. */
export async function fetchModelAssetCount(propertyId: string, modelId: string): Promise<number> {
  const { count, error } = await supabase
    .from('assets')
    .select('id, room:rooms!inner(property_id)', { count: 'exact', head: true })
    .eq('model_id', modelId)
    .eq('room.property_id', propertyId);
  if (error) throw new Error(friendlyMessage(error));
  return count ?? 0;
}

export async function fetchTaskTypes() {
  const rows = unwrap(await supabase.from('task_types').select('id, name, equipment_type, checklist').order('name'));
  return rows ?? [];
}
export type TaskType = Awaited<ReturnType<typeof fetchTaskTypes>>[number];

// ---------------------------------------------------------------------------
// Work orders: lists
// ---------------------------------------------------------------------------
// The asset embed names its FK because work_orders → assets is a composite key.
const listSelect = `
  id, request_text, status, urgency, source, created_at, scheduled_for, completed_at, resolution,
  room:rooms!inner(id, number, property_id),
  asset:assets!work_orders_asset_id_room_id_fkey(id, label),
  task_type:task_types(id, name),
  completer:profiles!work_orders_completed_by_fkey(display_name)
`;

/**
 * Task types this technician has completed at the property. Used to flag
 * "New to you" in the queue: the same rule as is_first_time(), done in one
 * query for the whole list instead of one call per row.
 */
export async function fetchMyCompletedTaskTypes(propertyId: string, userId: string): Promise<Set<string>> {
  const rows = unwrap(
    await supabase
      .from('work_orders')
      .select('task_type_id, room:rooms!inner(property_id)')
      .eq('room.property_id', propertyId)
      .eq('completed_by', userId)
      .eq('status', 'completed'),
  );
  return new Set((rows ?? []).flatMap((r) => (r.task_type_id ? [r.task_type_id] : [])));
}

/** Today queue: everything not completed, plus work completed in the last `doneDays` days. */
export async function fetchQueue(propertyId: string, doneDays = 7) {
  const since = new Date(Date.now() - doneDays * 86_400_000).toISOString();
  const rows = unwrap(
    await supabase
      .from('work_orders')
      .select(listSelect)
      .eq('room.property_id', propertyId)
      .or(`status.neq.completed,completed_at.gte.${since}`)
      .order('created_at', { ascending: false }),
  );
  return rows ?? [];
}
export type WorkOrderListItem = Awaited<ReturnType<typeof fetchQueue>>[number];

/** Recent work in one room (room timeline + "last work in this room"). */
export async function fetchRoomWork(roomId: string, limit = 20) {
  const rows = unwrap(
    await supabase
      .from('work_orders')
      .select(listSelect)
      .eq('room_id', roomId)
      .order('created_at', { ascending: false })
      .limit(limit),
  );
  return rows ?? [];
}

/** Asset service history is derived from completed work orders; nothing is copied. */
export async function fetchAssetHistory(assetId: string) {
  const rows = unwrap(
    await supabase
      .from('work_orders')
      .select(listSelect)
      .eq('asset_id', assetId)
      .eq('status', 'completed')
      .order('completed_at', { ascending: false }),
  );
  return rows ?? [];
}

// ---------------------------------------------------------------------------
// Work orders: detail and state changes
// ---------------------------------------------------------------------------
export async function fetchWorkOrder(id: string) {
  return unwrap(
    await supabase
      .from('work_orders')
      .select(
        `id, request_text, status, urgency, source, created_at, scheduled_for, started_at, completed_at, resolution,
         room:rooms(id, number, floor, property_id, assets(${assetSelect})),
         asset:assets!work_orders_asset_id_room_id_fkey(${assetSelect}),
         task_type:task_types(id, name, equipment_type, checklist),
         creator:profiles!work_orders_created_by_fkey(display_name),
         completer:profiles!work_orders_completed_by_fkey(display_name)`,
      )
      .eq('id', id)
      .maybeSingle(),
  );
}
export type WorkOrderDetail = NonNullable<Awaited<ReturnType<typeof fetchWorkOrder>>>;

export type NewWorkOrder = {
  roomId: string;
  requestText: string;
  urgency: Urgency;
  createdByRole: MemberRole;
};

/** Creates an open request. The database sets created_by and status and blocks forged completion. */
export async function createWorkOrder(input: NewWorkOrder) {
  const row = unwrap(
    await supabase
      .from('work_orders')
      .insert({
        room_id: input.roomId,
        request_text: input.requestText.trim(),
        urgency: input.urgency,
        source: input.createdByRole === 'front_desk' ? 'front_desk' : 'maintenance',
      })
      .select('id, request_text, urgency, room:rooms(number)')
      .single(),
  );
  if (!row) throw new Error('The request was not saved.');
  return row;
}

/** Maintenance links equipment from the order's room and confirms the task type. */
export async function linkWorkOrder(args: { workOrderId: string; assetId: string; taskTypeId: string }) {
  return unwrap(
    await supabase.rpc('link_work_order', {
      p_work_order_id: args.workOrderId,
      p_asset_id: args.assetId,
      p_task_type_id: args.taskTypeId,
    }),
  );
}

/** Completes once. A retry returns the original completion instead of overwriting it. */
export async function completeWorkOrder(args: { workOrderId: string; resolution: string }) {
  return unwrap(
    await supabase.rpc('complete_work_order', {
      p_work_order_id: args.workOrderId,
      p_resolution: args.resolution,
    }),
  );
}

// ---------------------------------------------------------------------------
// Reference shown on a linked work order
// ---------------------------------------------------------------------------
/** True when the signed-in tech has never completed this task type at this property. */
export async function fetchIsFirstTime(workOrderId: string): Promise<boolean> {
  return unwrap(await supabase.rpc('is_first_time', { p_work_order_id: workOrderId })) ?? true;
}

/** Completed work ranked exact asset → same model → same task type, newest first in each. */
export async function fetchSimilarWork(workOrderId: string) {
  const rows = unwrap(await supabase.rpc('similar_work', { p_work_order_id: workOrderId }));
  return rows ?? [];
}
export type SimilarWork = Awaited<ReturnType<typeof fetchSimilarWork>>[number];
export type MatchKind = 'exact_asset' | 'same_model' | 'same_task_type';

// ---------------------------------------------------------------------------
// Shared settings note (one per property + model)
// ---------------------------------------------------------------------------
export type Setting = { name: string; value: string };

export async function fetchNote(propertyId: string, modelId: string) {
  const row = unwrap(
    await supabase
      .from('property_model_notes')
      .select('id, title, settings, body, updated_at, editor:profiles!property_model_notes_updated_by_fkey(display_name)')
      .eq('property_id', propertyId)
      .eq('model_id', modelId)
      .maybeSingle(),
  );
  return row ? { ...row, settings: parseSettings(row.settings) } : null;
}
export type Note = NonNullable<Awaited<ReturnType<typeof fetchNote>>>;

function parseSettings(json: Json): Setting[] {
  if (!Array.isArray(json)) return [];
  return json.flatMap((s) =>
    s && typeof s === 'object' && !Array.isArray(s) && typeof s.name === 'string'
      ? [{ name: s.name, value: String(s.value ?? '') }]
      : [],
  );
}

/** Creates or updates the note. The database stamps the editor and time. Last write wins. */
export async function saveNote(args: {
  propertyId: string;
  modelId: string;
  title: string;
  settings: Setting[];
  body: string;
}) {
  return unwrap(
    await supabase
      .from('property_model_notes')
      .upsert(
        {
          property_id: args.propertyId,
          model_id: args.modelId,
          title: args.title.trim() || 'Settings',
          settings: args.settings
            .map((s) => ({ name: s.name.trim(), value: s.value.trim() }))
            .filter((s) => s.name),
          body: args.body.trim(),
        },
        { onConflict: 'property_id,model_id' },
      )
      .select('id')
      .single(),
  );
}

// ---------------------------------------------------------------------------
// Manufacturer documents (attached to the model, so every property reuses them)
// ---------------------------------------------------------------------------
export async function fetchDocuments(modelId: string) {
  const rows = unwrap(
    await supabase
      .from('model_documents')
      .select('id, title, url, doc_type, coverage_note, confirmed_at')
      .eq('model_id', modelId)
      .order('confirmed_at'),
  );
  return rows ?? [];
}
export type ModelDocument = Awaited<ReturnType<typeof fetchDocuments>>[number];

/** Response from the find-manual Edge Function (supabase/functions/find-manual). */
export type ManualCandidate = { title: string; url: string; evidence: string; modelConfirmed: boolean };
export type ManualSearchResult =
  | { status: 'ok'; candidates: ManualCandidate[]; supportUrl: string }
  | { status: 'unavailable' | 'unsupported'; message: string; supportUrl?: string };

/** Server-side search of manufacturer-owned sites. Never attaches anything by itself. */
export async function findManual(modelId: string): Promise<ManualSearchResult> {
  const { data, error } = await supabase.functions.invoke<ManualSearchResult>('find-manual', { body: { modelId } });
  if (error || !data) throw new Error('Manual search is unavailable right now.');
  return data;
}

/** Saves a confirmed guide on the model. The database rejects non-manufacturer domains. */
export async function attachDocument(args: { modelId: string; title: string; url: string; coverageNote: string }) {
  return unwrap(
    await supabase.rpc('attach_model_document', {
      p_model_id: args.modelId,
      p_title: args.title,
      p_url: args.url,
      p_coverage_note: args.coverageNote,
    }),
  );
}

// ---------------------------------------------------------------------------
// Daily readings (stand-in for Lance's existing Readings routine)
// ---------------------------------------------------------------------------
/** Reading points with their two most recent readings (to show "last value" and "done today"). */
export async function fetchReadingPoints(propertyId: string) {
  const rows = unwrap(
    await supabase
      .from('reading_points')
      .select('id, name, location, unit, readings(value, recorded_at, recorder:profiles(display_name))')
      .eq('property_id', propertyId)
      .order('sort')
      .order('recorded_at', { referencedTable: 'readings', ascending: false })
      .limit(2, { referencedTable: 'readings' }),
  );
  return rows ?? [];
}
export type ReadingPoint = Awaited<ReturnType<typeof fetchReadingPoints>>[number];

/** Records today's values. The database stamps the technician and time. */
export async function saveReadings(entries: { pointId: string; value: number }[]) {
  unwrap(await supabase.from('readings').insert(entries.map((e) => ({ point_id: e.pointId, value: e.value }))));
}

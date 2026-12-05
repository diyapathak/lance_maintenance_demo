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
  if (error.code === '23503') return 'This page is out of date. Refresh and try again.';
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
 * Open work orders that involve equipment the signed-in tech has never worked
 * on here. Decided in the database (new_to_me_work_orders) from the linked
 * asset or, before linking, from keywords in the request, so a brand-new tech
 * sees "New to you" before opening anything.
 */
export async function fetchNewToMe(propertyId: string): Promise<Set<string>> {
  const ids = unwrap(await supabase.rpc('new_to_me_work_orders', { p_property_id: propertyId }));
  return new Set(ids ?? []);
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

/**
 * Maintenance links equipment from the order's room and confirms the task type.
 * `assetId: null` means the job involves no equipment (e.g. a loose towel bar).
 */
export async function linkWorkOrder(args: { workOrderId: string; assetId: string | null; taskTypeId: string }) {
  return unwrap(
    await supabase.rpc('link_work_order', {
      p_work_order_id: args.workOrderId,
      p_task_type_id: args.taskTypeId,
      ...(args.assetId ? { p_asset_id: args.assetId } : {}),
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

/** One result from the search-resources Edge Function (supabase/functions/search-resources). */
export type SearchResult = {
  kind: 'pdf' | 'video' | 'web';
  title: string;
  url: string;
  snippet: string;
  host: string;
  official: boolean;
  thumbnail?: string;
  duration?: string;
  channel?: string;
};
export type SearchResponse =
  | { status: 'ok'; query: string; videos: SearchResult[] }
  | { status: 'unavailable'; query: string; message: string };

/** YouTube videos about a model (server-side, so the API key stays private). Manuals use Google's widget in the browser. */
export async function searchResources(args: { modelId: string; query?: string }): Promise<SearchResponse> {
  const { data, error } = await supabase.functions.invoke<SearchResponse>('search-resources', { body: args });
  if (error || !data) throw new Error('Search is unavailable right now. If you just reset the demo, refresh the page.');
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

// ---------------------------------------------------------------------------
// Learn (onboarding module): equipment at the property, who has worked on it,
// and team notes. Everything is derived from assets and completed work orders.
// ---------------------------------------------------------------------------
/** Every unit at the property with its model and room; grouped into equipment types by the Learn page. */
export async function fetchPropertyEquipment(propertyId: string) {
  const rows = unwrap(
    await supabase
      .from('assets')
      .select(`id, label, room:rooms!inner(number, property_id), model:equipment_models(${modelSelect})`)
      .eq('room.property_id', propertyId),
  );
  return rows ?? [];
}
export type PropertyAsset = Awaited<ReturnType<typeof fetchPropertyEquipment>>[number];

/** Completed work at the property with the equipment model each job was on. */
export async function fetchCompletedWork(propertyId: string) {
  const rows = unwrap(
    await supabase
      .from('work_orders')
      .select(
        `id, request_text, resolution, completed_at, completed_by,
         room:rooms!inner(number, property_id),
         asset:assets!work_orders_asset_id_room_id_fkey(label, model_id),
         task_type:task_types(name),
         completer:profiles!work_orders_completed_by_fkey(display_name)`,
      )
      .eq('room.property_id', propertyId)
      .eq('status', 'completed')
      .order('completed_at', { ascending: false }),
  );
  return rows ?? [];
}
export type CompletedWork = Awaited<ReturnType<typeof fetchCompletedWork>>[number];

export async function fetchTeamNotes(propertyId: string, modelId: string) {
  const rows = unwrap(
    await supabase
      .from('team_notes')
      .select('id, body, created_at, author_id, author:profiles(display_name)')
      .eq('property_id', propertyId)
      .eq('model_id', modelId)
      .order('created_at', { ascending: false }),
  );
  return rows ?? [];
}
export type TeamNote = Awaited<ReturnType<typeof fetchTeamNotes>>[number];

/** Adds a signed note. The database records the author; front desk can't add. */
export async function addTeamNote(args: { propertyId: string; modelId: string; body: string }) {
  unwrap(
    await supabase
      .from('team_notes')
      .insert({ property_id: args.propertyId, model_id: args.modelId, body: args.body.trim() }),
  );
}

/** Authors can delete only their own notes (enforced by RLS). */
export async function deleteTeamNote(id: string) {
  unwrap(await supabase.from('team_notes').delete().eq('id', id));
}

// ---------------------------------------------------------------------------
// Saved team resources (videos and links; shared, signed, unverified)
// ---------------------------------------------------------------------------
export async function fetchTeamResources(propertyId: string, modelId: string) {
  const rows = unwrap(
    await supabase
      .from('team_resources')
      .select('id, kind, title, url, thumbnail_url, source, created_at, saved_by, saver:profiles(display_name)')
      .eq('property_id', propertyId)
      .eq('model_id', modelId)
      .order('created_at', { ascending: false }),
  );
  return rows ?? [];
}
export type TeamResource = Awaited<ReturnType<typeof fetchTeamResources>>[number];

export async function saveTeamResource(args: { propertyId: string; modelId: string; result: SearchResult }) {
  const { result } = args;
  unwrap(
    await supabase.from('team_resources').upsert(
      {
        property_id: args.propertyId,
        model_id: args.modelId,
        kind: result.kind,
        title: result.title.slice(0, 300),
        url: result.url,
        thumbnail_url: result.thumbnail?.startsWith('https://') ? result.thumbnail : null,
        source: result.channel ?? result.host,
      },
      { onConflict: 'property_id,model_id,url', ignoreDuplicates: true },
    ),
  );
}

export async function deleteTeamResource(id: string) {
  unwrap(await supabase.from('team_resources').delete().eq('id', id));
}

/** Manufacturer-owned domains for a manufacturer (used to decide where a pin goes; the database re-checks). */
export async function fetchManufacturerDomains(manufacturer: string): Promise<string[]> {
  const row = unwrap(
    await supabase.from('manufacturer_sources').select('domains').eq('manufacturer', manufacturer).maybeSingle(),
  );
  return row?.domains ?? [];
}

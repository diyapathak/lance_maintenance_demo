// TanStack Query wrappers around ./api.ts.
//
// Cache keys are grouped so a save refreshes everything that shows that data:
//   - every work-order read starts with ['workOrders'], so linking or completing
//     a job refreshes the queue, room timelines, asset history, similar work and
//     first-time status in one invalidation;
//   - the shared note is keyed by (property, model), so an edit made in the
//     registry appears on every open work order for that model.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as api from './api';

export const keys = {
  membership: (userId: string) => ['membership', userId] as const,
  rooms: (propertyId: string) => ['rooms', propertyId] as const,
  room: (propertyId: string, number: string) => ['room', propertyId, number] as const,
  asset: (assetId: string) => ['asset', assetId] as const,
  modelAssetCount: (propertyId: string, modelId: string) => ['modelAssetCount', propertyId, modelId] as const,
  taskTypes: () => ['taskTypes'] as const,
  note: (propertyId: string, modelId: string) => ['note', propertyId, modelId] as const,
  documents: (modelId: string) => ['documents', modelId] as const,
  readings: (propertyId: string) => ['readings', propertyId] as const,
  equipment: (propertyId: string) => ['equipment', propertyId] as const,
  teamNotes: (propertyId: string, modelId: string) => ['teamNotes', propertyId, modelId] as const,
  teamResources: (propertyId: string, modelId: string) => ['teamResources', propertyId, modelId] as const,

  workOrders: () => ['workOrders'] as const,
  queue: (propertyId: string) => ['workOrders', 'queue', propertyId] as const,
  workOrder: (id: string) => ['workOrders', 'detail', id] as const,
  roomWork: (roomId: string) => ['workOrders', 'room', roomId] as const,
  assetHistory: (assetId: string) => ['workOrders', 'assetHistory', assetId] as const,
  firstTime: (id: string) => ['workOrders', 'firstTime', id] as const,
  similar: (id: string) => ['workOrders', 'similar', id] as const,
};

// ---------------------------------------------------------------------------
// Session
// ---------------------------------------------------------------------------
export function useMembership(userId: string | undefined) {
  return useQuery({
    queryKey: keys.membership(userId ?? ''),
    queryFn: () => api.fetchMembership(userId!),
    enabled: !!userId,
    staleTime: Infinity,
  });
}

// ---------------------------------------------------------------------------
// Rooms, equipment, task types
// ---------------------------------------------------------------------------
export function useRooms(propertyId: string) {
  return useQuery({ queryKey: keys.rooms(propertyId), queryFn: () => api.fetchRooms(propertyId) });
}

export function useRoom(propertyId: string, number: string) {
  return useQuery({
    queryKey: keys.room(propertyId, number),
    queryFn: () => api.fetchRoomByNumber(propertyId, number),
  });
}

export function useAsset(assetId: string) {
  return useQuery({ queryKey: keys.asset(assetId), queryFn: () => api.fetchAsset(assetId) });
}

export function useModelAssetCount(propertyId: string, modelId: string | undefined) {
  return useQuery({
    queryKey: keys.modelAssetCount(propertyId, modelId ?? ''),
    queryFn: () => api.fetchModelAssetCount(propertyId, modelId!),
    enabled: !!modelId,
  });
}

export function useTaskTypes() {
  return useQuery({ queryKey: keys.taskTypes(), queryFn: api.fetchTaskTypes, staleTime: Infinity });
}

// ---------------------------------------------------------------------------
// Work orders
// ---------------------------------------------------------------------------
export function useQueue(propertyId: string) {
  return useQuery({
    queryKey: keys.queue(propertyId),
    queryFn: () => api.fetchQueue(propertyId),
    refetchInterval: 30_000, // new front desk requests appear without a manual refresh
  });
}

/** Under the workOrders prefix, so linking or completing a job refreshes it. */
export function useNewToMe(propertyId: string, enabled: boolean) {
  return useQuery({
    queryKey: [...keys.workOrders(), 'newToMe', propertyId],
    queryFn: () => api.fetchNewToMe(propertyId),
    enabled,
  });
}

export function useWorkOrder(id: string) {
  return useQuery({ queryKey: keys.workOrder(id), queryFn: () => api.fetchWorkOrder(id) });
}

export function useRoomWork(roomId: string | undefined) {
  return useQuery({
    queryKey: keys.roomWork(roomId ?? ''),
    queryFn: () => api.fetchRoomWork(roomId!),
    enabled: !!roomId,
  });
}

export function useAssetHistory(assetId: string) {
  return useQuery({ queryKey: keys.assetHistory(assetId), queryFn: () => api.fetchAssetHistory(assetId) });
}

/** Only meaningful once the order has a task type, so callers pass `enabled`. */
export function useIsFirstTime(workOrderId: string, enabled: boolean) {
  return useQuery({
    queryKey: keys.firstTime(workOrderId),
    queryFn: () => api.fetchIsFirstTime(workOrderId),
    enabled,
  });
}

export function useSimilarWork(workOrderId: string, enabled: boolean) {
  return useQuery({
    queryKey: keys.similar(workOrderId),
    queryFn: () => api.fetchSimilarWork(workOrderId),
    enabled,
  });
}

export function useCreateWorkOrder() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: api.createWorkOrder,
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.workOrders() }),
  });
}

export function useLinkWorkOrder() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: api.linkWorkOrder,
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.workOrders() }),
  });
}

export function useCompleteWorkOrder() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: api.completeWorkOrder,
    // Refetch rather than trusting local state, so the UI always shows the saved
    // completion (which may be an earlier one if this was a retry).
    onSettled: () => qc.invalidateQueries({ queryKey: keys.workOrders() }),
  });
}

// ---------------------------------------------------------------------------
// Shared reference
// ---------------------------------------------------------------------------
export function useNote(propertyId: string, modelId: string | undefined) {
  return useQuery({
    queryKey: keys.note(propertyId, modelId ?? ''),
    queryFn: () => api.fetchNote(propertyId, modelId!),
    enabled: !!modelId,
  });
}

export function useSaveNote() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: api.saveNote,
    onSuccess: (_data, vars) => qc.invalidateQueries({ queryKey: keys.note(vars.propertyId, vars.modelId) }),
  });
}

export function useSearchResources() {
  return useMutation({ mutationFn: api.searchResources });
}

export function useAttachDocument() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: api.attachDocument,
    onSuccess: (_data, vars) => qc.invalidateQueries({ queryKey: keys.documents(vars.modelId) }),
  });
}

export function useDocuments(modelId: string | undefined) {
  return useQuery({
    queryKey: keys.documents(modelId ?? ''),
    queryFn: () => api.fetchDocuments(modelId!),
    enabled: !!modelId,
  });
}

// ---------------------------------------------------------------------------
// Daily readings
// ---------------------------------------------------------------------------
export function useReadingPoints(propertyId: string, enabled = true) {
  return useQuery({
    queryKey: keys.readings(propertyId),
    queryFn: () => api.fetchReadingPoints(propertyId),
    enabled,
  });
}

export function useSaveReadings(propertyId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: api.saveReadings,
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.readings(propertyId) }),
  });
}

// ---------------------------------------------------------------------------
// Learn (onboarding module)
// ---------------------------------------------------------------------------
export function usePropertyEquipment(propertyId: string) {
  return useQuery({ queryKey: keys.equipment(propertyId), queryFn: () => api.fetchPropertyEquipment(propertyId) });
}

/** Under the workOrders prefix so a new completion updates experience and "who's worked on it". */
export function useCompletedWork(propertyId: string) {
  return useQuery({
    queryKey: [...keys.workOrders(), 'completed', propertyId],
    queryFn: () => api.fetchCompletedWork(propertyId),
  });
}

export function useTeamNotes(propertyId: string, modelId: string | undefined) {
  return useQuery({
    queryKey: keys.teamNotes(propertyId, modelId ?? ''),
    queryFn: () => api.fetchTeamNotes(propertyId, modelId!),
    enabled: !!modelId,
  });
}

export function useAddTeamNote() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: api.addTeamNote,
    onSuccess: (_d, v) => qc.invalidateQueries({ queryKey: keys.teamNotes(v.propertyId, v.modelId) }),
  });
}

export function useDeleteTeamNote(propertyId: string, modelId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: api.deleteTeamNote,
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.teamNotes(propertyId, modelId) }),
  });
}

export function useTeamResources(propertyId: string, modelId: string | undefined) {
  return useQuery({
    queryKey: keys.teamResources(propertyId, modelId ?? ''),
    queryFn: () => api.fetchTeamResources(propertyId, modelId!),
    enabled: !!modelId,
  });
}

export function useSaveTeamResource() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: api.saveTeamResource,
    onSuccess: (_d, v) => qc.invalidateQueries({ queryKey: keys.teamResources(v.propertyId, v.modelId) }),
  });
}

export function useDeleteTeamResource(propertyId: string, modelId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: api.deleteTeamResource,
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.teamResources(propertyId, modelId) }),
  });
}

export function useManufacturerDomains(manufacturer: string) {
  return useQuery({
    queryKey: ['manufacturerDomains', manufacturer],
    queryFn: () => api.fetchManufacturerDomains(manufacturer),
    staleTime: Infinity,
  });
}

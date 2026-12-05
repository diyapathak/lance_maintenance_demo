-- Not every job involves equipment (a loose towel bar, a paint touch-up).
-- Equipment becomes optional; a task type is still required to complete, so
-- the job still feeds "who's done this" and similar work by task type.

alter table public.work_orders drop constraint completed_requires_asset_and_task;
alter table public.work_orders add constraint completed_requires_task
  check (status <> 'completed' or task_type_id is not null);

-- link_work_order: p_asset_id is now optional (null = "no equipment").
-- Named parameters, so callers are unaffected by the new order.
drop function public.link_work_order(uuid, uuid, uuid);
create function public.link_work_order(p_work_order_id uuid, p_task_type_id uuid, p_asset_id uuid default null)
returns public.work_orders
language plpgsql security definer set search_path = '' as $$
declare
  v_room uuid;
  r public.work_orders;
begin
  select room_id into v_room from public.work_orders where id = p_work_order_id;
  if v_room is null or not public.is_member(public.room_property(v_room), array['maintenance']::public.member_role[]) then
    raise exception 'Work order not found or not allowed' using errcode = '42501';
  end if;

  update public.work_orders
     set asset_id     = p_asset_id,           -- same-room rule still enforced by the composite FK
         task_type_id = p_task_type_id,
         status       = 'in_progress',
         started_at   = coalesce(started_at, now())
   where id = p_work_order_id
     and status <> 'completed'
  returning * into r;

  if not found then
    raise exception 'Work order is already completed' using errcode = 'P0001';
  end if;
  return r;
end $$;

revoke execute on function public.link_work_order(uuid, uuid, uuid) from anon, public;
grant execute on function public.link_work_order(uuid, uuid, uuid) to authenticated;

-- complete_work_order: only the task type is required now.
create or replace function public.complete_work_order(p_work_order_id uuid, p_resolution text default null)
returns public.work_orders
language plpgsql security definer set search_path = '' as $$
declare
  v_room uuid;
  r public.work_orders;
begin
  select room_id into v_room from public.work_orders where id = p_work_order_id;
  if v_room is null or not public.is_member(public.room_property(v_room), array['maintenance']::public.member_role[]) then
    raise exception 'Work order not found or not allowed' using errcode = '42501';
  end if;

  -- Single guarded update; a retry or competing completion matches zero rows.
  update public.work_orders
     set status       = 'completed',
         completed_at = now(),
         completed_by = auth.uid(),
         started_at   = coalesce(started_at, now()),
         resolution   = nullif(trim(p_resolution), '')
   where id = p_work_order_id
     and status <> 'completed'
     and task_type_id is not null
  returning * into r;

  if found then
    return r;
  end if;

  select * into r from public.work_orders where id = p_work_order_id;
  if r.status = 'completed' then
    return r;  -- idempotent: first successful completion wins
  end if;
  raise exception 'Choose the equipment (or "No equipment") before completing' using errcode = 'P0001';
end $$;

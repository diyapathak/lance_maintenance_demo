-- Core schema for the hotel maintenance demo.
-- Design rules (enforced here, not in the UI):
--   * A work order's property is derived from its room (no property_id column).
--   * A linked asset must be in the work order's room (composite FK).
--   * Clients never UPDATE work_orders directly; status changes go through
--     link_work_order() and complete_work_order(), which check membership/role.
--   * The first successful completion is final (guarded UPDATE + freeze trigger).
--   * One shared settings note per (property, equipment model).
--   * Asset history, "similar work", and first-time status are derived from
--     completed work orders, never stored.

-- ---------------------------------------------------------------------------
-- Types
-- ---------------------------------------------------------------------------
create type public.member_role as enum ('front_desk', 'maintenance');
create type public.work_order_status as enum ('open', 'in_progress', 'completed');
create type public.work_order_source as enum ('front_desk', 'maintenance', 'scheduled');
create type public.work_order_urgency as enum ('standard', 'urgent');

-- ---------------------------------------------------------------------------
-- People and properties
-- ---------------------------------------------------------------------------
create table public.properties (
  id   uuid primary key default gen_random_uuid(),
  name text not null
);

-- Public display info for auth users (auth.users is not exposed via the API).
create table public.profiles (
  id           uuid primary key references auth.users (id) on delete cascade,
  display_name text not null
);

create table public.property_members (
  property_id uuid not null references public.properties (id) on delete cascade,
  user_id     uuid not null references public.profiles (id) on delete cascade,
  role        public.member_role not null,
  primary key (property_id, user_id)
);
create index on public.property_members (user_id);

-- Create a profile whenever an auth user is created.
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'display_name', split_part(new.email, '@', 1)));
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- Rooms, equipment catalog, assets
-- ---------------------------------------------------------------------------
create table public.rooms (
  id          uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.properties (id) on delete cascade,
  number      text not null,
  floor       int  not null,
  room_type   text,
  unique (property_id, number)
);

-- Global catalog: the same manufacturer model can exist at many properties.
create table public.equipment_models (
  id               uuid primary key default gen_random_uuid(),
  manufacturer     text not null,
  model_number     text not null,
  display_name     text not null,
  equipment_type   text not null,               -- e.g. 'thermostat', 'ptac'
  category         text not null,               -- UI grouping: 'HVAC', 'Appliances', 'Technology'
  symptom_keywords text[] not null default '{}', -- used to suggest equipment from a guest's words
  unique (manufacturer, model_number)
);

create table public.assets (
  id       uuid primary key default gen_random_uuid(),
  room_id  uuid not null references public.rooms (id) on delete cascade,
  model_id uuid not null references public.equipment_models (id),
  label    text not null,
  unique (id, room_id)  -- target for the work_orders (asset_id, room_id) FK
);
create index on public.assets (room_id);
create index on public.assets (model_id);

-- ---------------------------------------------------------------------------
-- Task types (maintenance work categories, separate from the guest symptom)
-- ---------------------------------------------------------------------------
create table public.task_types (
  id             uuid primary key default gen_random_uuid(),
  name           text not null unique,
  equipment_type text,                         -- which equipment this usually applies to
  checklist      text[] not null default '{}'  -- PM steps; empty for reactive work
);

-- ---------------------------------------------------------------------------
-- Work orders
-- ---------------------------------------------------------------------------
create table public.work_orders (
  id            uuid primary key default gen_random_uuid(),
  room_id       uuid not null references public.rooms (id),
  asset_id      uuid,
  task_type_id  uuid references public.task_types (id),
  request_text  text not null check (length(trim(request_text)) > 0),
  source        public.work_order_source not null,
  urgency       public.work_order_urgency not null default 'standard',
  status        public.work_order_status not null default 'open',
  scheduled_for date,
  created_by    uuid references public.profiles (id),
  created_at    timestamptz not null default now(),
  started_at    timestamptz,
  completed_at  timestamptz,
  completed_by  uuid references public.profiles (id),
  resolution    text,

  -- Linked asset must belong to this order's room. (MATCH SIMPLE: skipped while asset_id is null.)
  foreign key (asset_id, room_id) references public.assets (id, room_id),

  -- Completion fields are present exactly when status is completed.
  constraint completion_fields_match_status check (
    (status = 'completed') = (completed_at is not null and completed_by is not null)
  ),
  -- Equipment jobs need an asset and task type before they can be closed.
  constraint completed_requires_asset_and_task check (
    status <> 'completed' or (asset_id is not null and task_type_id is not null)
  )
);
create index on public.work_orders (room_id);
create index on public.work_orders (asset_id) where asset_id is not null;
create index on public.work_orders (task_type_id, status);
create index on public.work_orders (completed_by) where completed_by is not null;

-- Completed orders are immutable. Applies to everyone, including security definer functions.
create function public.freeze_completed_work_orders() returns trigger
language plpgsql as $$
begin
  if old.status = 'completed' then
    raise exception 'Work order % is already completed', old.id using errcode = 'P0001';
  end if;
  return new;
end $$;

create trigger freeze_completed
  before update on public.work_orders
  for each row execute function public.freeze_completed_work_orders();

-- API inserts always start open, attributed to the caller, with no completion data.
-- (Seed scripts run without a JWT, so auth.uid() is null and they can insert history.)
create function public.normalize_new_work_order() returns trigger
language plpgsql as $$
begin
  if auth.uid() is not null then
    new.created_by   := auth.uid();
    new.status       := 'open';
    new.started_at   := null;
    new.completed_at := null;
    new.completed_by := null;
    new.resolution   := null;
    if new.source = 'scheduled' then
      new.source := 'maintenance';
    end if;
  end if;
  return new;
end $$;

create trigger normalize_new
  before insert on public.work_orders
  for each row execute function public.normalize_new_work_order();

-- ---------------------------------------------------------------------------
-- Shared knowledge: property settings note + manufacturer documents
-- ---------------------------------------------------------------------------
create table public.property_model_notes (
  id          uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.properties (id) on delete cascade,
  model_id    uuid not null references public.equipment_models (id),
  title       text not null,
  settings    jsonb not null default '[]'  -- [{ "name": "Max setpoint", "value": "76" }, ...]
              check (jsonb_typeof(settings) = 'array'),
  body        text not null default '',
  updated_at  timestamptz not null default now(),
  updated_by  uuid references public.profiles (id),
  unique (property_id, model_id)
);

create function public.touch_note() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  if auth.uid() is not null then
    new.updated_by := auth.uid();
  end if;
  return new;
end $$;

create trigger touch_note
  before insert or update on public.property_model_notes
  for each row execute function public.touch_note();

create table public.model_documents (
  id            uuid primary key default gen_random_uuid(),
  model_id      uuid not null references public.equipment_models (id) on delete cascade,
  title         text not null,
  url           text not null check (url like 'https://%'),
  doc_type      text not null default 'user_guide',
  coverage_note text,              -- e.g. "Model listed on p.1 among covered models"
  confirmed_by  uuid references public.profiles (id),
  confirmed_at  timestamptz not null default now(),
  unique (model_id, url)
);

-- ---------------------------------------------------------------------------
-- Access helpers (security definer so policies don't recurse through RLS)
-- ---------------------------------------------------------------------------
create function public.is_member(p_property_id uuid, p_roles public.member_role[] default null)
returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.property_members m
    where m.property_id = p_property_id
      and m.user_id = auth.uid()
      and (p_roles is null or m.role = any (p_roles))
  )
$$;

create function public.room_property(p_room_id uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select property_id from public.rooms where id = p_room_id
$$;

create function public.shares_property(p_user_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from public.property_members mine
    join public.property_members theirs on theirs.property_id = mine.property_id
    where mine.user_id = auth.uid() and theirs.user_id = p_user_id
  )
$$;

-- ---------------------------------------------------------------------------
-- Row-level security
-- ---------------------------------------------------------------------------
alter table public.properties           enable row level security;
alter table public.profiles             enable row level security;
alter table public.property_members     enable row level security;
alter table public.rooms                enable row level security;
alter table public.equipment_models     enable row level security;
alter table public.assets               enable row level security;
alter table public.task_types           enable row level security;
alter table public.work_orders          enable row level security;
alter table public.property_model_notes enable row level security;
alter table public.model_documents      enable row level security;

-- Property-scoped reads
create policy "members read their properties" on public.properties
  for select to authenticated using (public.is_member(id));

create policy "read self and coworkers" on public.profiles
  for select to authenticated using (id = auth.uid() or public.shares_property(id));

create policy "members read memberships" on public.property_members
  for select to authenticated using (public.is_member(property_id));

create policy "members read rooms" on public.rooms
  for select to authenticated using (public.is_member(property_id));

create policy "members read assets" on public.assets
  for select to authenticated using (public.is_member(public.room_property(room_id)));

create policy "members read work orders" on public.work_orders
  for select to authenticated using (public.is_member(public.room_property(room_id)));

create policy "members read notes" on public.property_model_notes
  for select to authenticated using (public.is_member(property_id));

-- Global catalog reads (manufacturer info isn't property-specific)
create policy "read equipment models" on public.equipment_models
  for select to authenticated using (true);
create policy "read task types" on public.task_types
  for select to authenticated using (true);
create policy "read model documents" on public.model_documents
  for select to authenticated using (true);

-- Writes
-- Any member (front desk or maintenance) can create a request for a room at their property.
create policy "members create work orders" on public.work_orders
  for insert to authenticated
  with check (public.is_member(public.room_property(room_id)));
-- No UPDATE/DELETE policy on work_orders: changes go through the functions below.

-- Only maintenance edits the shared settings note.
create policy "maintenance creates notes" on public.property_model_notes
  for insert to authenticated
  with check (public.is_member(property_id, array['maintenance']::public.member_role[]));
create policy "maintenance edits notes" on public.property_model_notes
  for update to authenticated
  using (public.is_member(property_id, array['maintenance']::public.member_role[]))
  with check (public.is_member(property_id, array['maintenance']::public.member_role[]));

-- Belt and braces: clients have no direct UPDATE/DELETE on work orders.
revoke update, delete on public.work_orders from anon, authenticated;
revoke all on all tables in schema public from anon;

-- ---------------------------------------------------------------------------
-- Work-order state transitions
-- ---------------------------------------------------------------------------

-- Maintenance links an asset (must be in the order's room) and confirms the task type.
-- Moves open -> in_progress. Can be re-run to correct the link until completion.
create function public.link_work_order(p_work_order_id uuid, p_asset_id uuid, p_task_type_id uuid)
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
     set asset_id     = p_asset_id,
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

-- Completes an order exactly once. The caller is recorded as the technician.
-- A retry or competing completion returns the original completion unchanged.
create function public.complete_work_order(p_work_order_id uuid, p_resolution text default null)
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

  -- Single guarded update. Under concurrency, the second transaction re-checks
  -- the WHERE clause after the first commits and matches zero rows.
  update public.work_orders
     set status       = 'completed',
         completed_at = now(),
         completed_by = auth.uid(),
         started_at   = coalesce(started_at, now()),
         resolution   = nullif(trim(p_resolution), '')
   where id = p_work_order_id
     and status <> 'completed'
     and asset_id is not null
     and task_type_id is not null
  returning * into r;

  if found then
    return r;
  end if;

  select * into r from public.work_orders where id = p_work_order_id;
  if r.status = 'completed' then
    return r;  -- idempotent: first successful completion wins
  end if;
  raise exception 'Link equipment and confirm the task type before completing' using errcode = 'P0001';
end $$;

-- ---------------------------------------------------------------------------
-- Derived reads (security invoker: RLS still applies)
-- ---------------------------------------------------------------------------

-- Completed work at the same property and task type, ranked:
--   1 exact_asset  2 same_model  3 same_task_type; newest first within each group.
create function public.similar_work(p_work_order_id uuid)
returns table (
  work_order_id        uuid,
  match_kind           text,
  match_rank           int,
  room_number          text,
  asset_label          text,
  request_text         text,
  resolution           text,
  completed_at         timestamptz,
  completed_by         uuid,
  completed_by_name    text
)
language sql stable as $$
  with cur as (
    select wo.id, wo.asset_id, wo.task_type_id, r.property_id, a.model_id
    from public.work_orders wo
    join public.rooms r on r.id = wo.room_id
    left join public.assets a on a.id = wo.asset_id
    where wo.id = p_work_order_id
  )
  select
    wo.id,
    case when wo.asset_id = cur.asset_id then 'exact_asset'
         when a.model_id = cur.model_id then 'same_model'
         else 'same_task_type' end,
    case when wo.asset_id = cur.asset_id then 1
         when a.model_id = cur.model_id then 2
         else 3 end as match_rank,
    r.number,
    a.label,
    wo.request_text,
    wo.resolution,
    wo.completed_at,
    wo.completed_by,
    p.display_name
  from cur
  join public.work_orders wo
    on wo.task_type_id = cur.task_type_id
   and wo.status = 'completed'
   and wo.id <> cur.id
  join public.rooms r on r.id = wo.room_id and r.property_id = cur.property_id
  left join public.assets a on a.id = wo.asset_id
  left join public.profiles p on p.id = wo.completed_by
  order by match_rank, wo.completed_at desc
$$;

-- True when the current user has no completed order of this task type at this property.
-- A signal for showing help up front; not a certification.
create function public.is_first_time(p_work_order_id uuid) returns boolean
language sql stable as $$
  select not exists (
    select 1
    from public.work_orders cur
    join public.rooms cr on cr.id = cur.room_id
    join public.work_orders prior on prior.task_type_id = cur.task_type_id
                                 and prior.status = 'completed'
                                 and prior.completed_by = auth.uid()
                                 and prior.id <> cur.id
    join public.rooms pr on pr.id = prior.room_id and pr.property_id = cr.property_id
    where cur.id = p_work_order_id
  )
$$;

revoke execute on function public.link_work_order(uuid, uuid, uuid) from anon, public;
revoke execute on function public.complete_work_order(uuid, text) from anon, public;
revoke execute on function public.similar_work(uuid) from anon, public;
revoke execute on function public.is_first_time(uuid) from anon, public;
grant execute on function public.link_work_order(uuid, uuid, uuid) to authenticated;
grant execute on function public.complete_work_order(uuid, text) to authenticated;
grant execute on function public.similar_work(uuid) to authenticated;
grant execute on function public.is_first_time(uuid) to authenticated;

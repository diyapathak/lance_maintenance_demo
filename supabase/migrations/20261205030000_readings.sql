-- Daily readings: a minimal stand-in for Lance's existing Readings routine,
-- so "My work" shows a technician's whole day. Not part of the onboarding module.

create table public.reading_points (
  id          uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.properties (id) on delete cascade,
  name        text not null,              -- e.g. "Boiler supply temp"
  location    text,                       -- e.g. "Boiler room"
  unit        text not null,              -- e.g. "°F", "ppm"
  sort        int  not null default 0,
  unique (property_id, name)
);

create table public.readings (
  id          uuid primary key default gen_random_uuid(),
  point_id    uuid not null references public.reading_points (id) on delete cascade,
  value       numeric not null,
  recorded_by uuid not null references public.profiles (id) default auth.uid(),
  recorded_at timestamptz not null default now()
);
create index on public.readings (point_id, recorded_at desc);

create function public.reading_point_property(p_point_id uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select property_id from public.reading_points where id = p_point_id
$$;

alter table public.reading_points enable row level security;
alter table public.readings enable row level security;

create policy "members read reading points" on public.reading_points
  for select to authenticated using (public.is_member(property_id));

create policy "members read readings" on public.readings
  for select to authenticated using (public.is_member(public.reading_point_property(point_id)));

-- Maintenance records readings as themselves.
create policy "maintenance records readings" on public.readings
  for insert to authenticated
  with check (
    recorded_by = auth.uid()
    and public.is_member(public.reading_point_property(point_id), array['maintenance']::public.member_role[])
  );

revoke all on public.reading_points, public.readings from anon;

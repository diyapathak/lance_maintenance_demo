-- Saved resources: videos and links a technician found useful for an equipment
-- model ("How to program the T6 Pro" on YouTube). Shared with the team, signed,
-- and shown as unverified. Official manuals still go through
-- attach_model_document(), which only accepts manufacturer domains.

create table public.team_resources (
  id            uuid primary key default gen_random_uuid(),
  property_id   uuid not null references public.properties (id) on delete cascade,
  model_id      uuid not null references public.equipment_models (id),
  kind          text not null check (kind in ('video', 'pdf', 'web')),
  title         text not null check (length(trim(title)) between 1 and 300),
  url           text not null check (url like 'https://%'),
  thumbnail_url text check (thumbnail_url is null or thumbnail_url like 'https://%'),
  source        text,                       -- hostname or channel, for display
  saved_by      uuid not null references public.profiles (id) default auth.uid(),
  created_at    timestamptz not null default now(),
  unique (property_id, model_id, url)
);
create index on public.team_resources (property_id, model_id, created_at desc);

alter table public.team_resources enable row level security;

create policy "members read team resources" on public.team_resources
  for select to authenticated using (public.is_member(property_id));

create policy "maintenance saves resources as themselves" on public.team_resources
  for insert to authenticated
  with check (saved_by = auth.uid() and public.is_member(property_id, array['maintenance']::public.member_role[]));

create policy "savers remove their own resources" on public.team_resources
  for delete to authenticated using (saved_by = auth.uid());

revoke all on public.team_resources from anon;

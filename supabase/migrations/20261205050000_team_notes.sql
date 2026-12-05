-- Team notes: short, signed tips about an equipment model at a property
-- ("the reset button sticks on floor 2 units"). Always shared with the team,
-- shown with author and date, and kept separate from the official settings
-- note so an unverified tip never overwrites the hotel's settings.

create table public.team_notes (
  id          uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.properties (id) on delete cascade,
  model_id    uuid not null references public.equipment_models (id),
  body        text not null check (length(trim(body)) between 1 and 1000),
  author_id   uuid not null references public.profiles (id) default auth.uid(),
  created_at  timestamptz not null default now()
);
create index on public.team_notes (property_id, model_id, created_at desc);

alter table public.team_notes enable row level security;

create policy "members read team notes" on public.team_notes
  for select to authenticated using (public.is_member(property_id));

create policy "maintenance adds team notes as themselves" on public.team_notes
  for insert to authenticated
  with check (author_id = auth.uid() and public.is_member(property_id, array['maintenance']::public.member_role[]));

create policy "authors delete their own notes" on public.team_notes
  for delete to authenticated using (author_id = auth.uid());

revoke all on public.team_notes from anon;

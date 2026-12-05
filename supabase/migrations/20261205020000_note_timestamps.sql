-- Only stamp updated_at/updated_by for API edits (a signed-in user).
-- Seed scripts run without a JWT and may set a historical updated_at, so the
-- demo can show "updated 2 weeks ago by Marcus" before a live edit.
create or replace function public.touch_note() returns trigger
language plpgsql as $$
begin
  if auth.uid() is not null then
    new.updated_at := now();
    new.updated_by := auth.uid();
  end if;
  return new;
end $$;

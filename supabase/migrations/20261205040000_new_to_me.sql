-- "New to you" for the queue, known before any equipment is picked.
--
-- For each open work order at the property:
--   1. Likely equipment models:
--        - linked asset → its model
--        - otherwise → models of equipment in that room whose symptom keywords
--          appear in the request text ("AC isn't working" → PTAC + thermostat)
--   2. Models the signed-in tech has worked on = models on jobs they completed here.
--   3. New to you when ANY likely model is one they've never worked on.
--      If nothing in the text matches, it's new only if they've completed nothing here.
--
-- Security invoker: RLS still applies, and auth.uid() is the signed-in tech.
create function public.new_to_me_work_orders(p_property_id uuid)
returns setof uuid
language sql stable as $$
  with my_models as (
    select distinct a.model_id
    from public.work_orders w
    join public.assets a on a.id = w.asset_id
    join public.rooms r on r.id = w.room_id
    where w.status = 'completed' and w.completed_by = auth.uid() and r.property_id = p_property_id
  ),
  open_orders as (
    select w.id, w.asset_id, w.room_id,
           regexp_split_to_array(lower(w.request_text), '[^a-z0-9/'']+') as words
    from public.work_orders w
    join public.rooms r on r.id = w.room_id
    where r.property_id = p_property_id and w.status <> 'completed'
  ),
  likely_models as (
    select o.id, a.model_id
    from open_orders o join public.assets a on a.id = o.asset_id
    union
    select o.id, a.model_id
    from open_orders o
    join public.assets a on a.room_id = o.room_id
    join public.equipment_models m on m.id = a.model_id
    where o.asset_id is null and m.symptom_keywords && o.words
  )
  select o.id
  from open_orders o
  where exists (
          select 1 from likely_models l
          where l.id = o.id and l.model_id not in (select model_id from my_models)
        )
     or (
          not exists (select 1 from likely_models l where l.id = o.id)
          and not exists (select 1 from my_models)
        )
$$;

revoke execute on function public.new_to_me_work_orders(uuid) from anon, public;
grant execute on function public.new_to_me_work_orders(uuid) to authenticated;

-- Live manual discovery (optional feature).
-- The find-manual Edge Function searches only manufacturer-owned domains listed
-- here, and attach_model_document refuses links from any other domain. Keeping
-- the allow-list in one table means the search and the save use the same rule.

create table public.manufacturer_sources (
  manufacturer text primary key,          -- matches equipment_models.manufacturer
  domains      text[] not null,           -- manufacturer-owned domains (subdomains allowed)
  support_url  text not null check (support_url like 'https://%')  -- fallback when nothing is confirmed
);

alter table public.manufacturer_sources enable row level security;
create policy "read manufacturer sources" on public.manufacturer_sources
  for select to authenticated using (true);
revoke all on public.manufacturer_sources from anon;

insert into public.manufacturer_sources (manufacturer, domains, support_url) values
  ('Resideo', '{resideo.com,honeywellhome.com}', 'https://www.resideo.com/'),
  ('Amana',   '{amana-ptac.com}',                'https://www.amana-ptac.com/');

-- True when the URL is https and its host is one of the manufacturer's domains or a subdomain.
create function public.is_manufacturer_url(p_manufacturer text, p_url text) returns boolean
language sql stable security definer set search_path = '' as $$
  with host as (select lower(substring(p_url from '^https://([^/:?#]+)')) as h)
  select exists (
    select 1
    from public.manufacturer_sources s, host, unnest(s.domains) d
    where s.manufacturer = p_manufacturer
      and host.h is not null
      and (host.h = d or host.h like '%.' || d)
  )
$$;

-- Maintenance confirms a candidate guide once; every property with this model reuses it.
-- Saving the same model + URL twice returns the existing row.
create function public.attach_model_document(
  p_model_id uuid,
  p_title text,
  p_url text,
  p_coverage_note text default null
) returns public.model_documents
language plpgsql security definer set search_path = '' as $$
declare
  v_manufacturer text;
  r public.model_documents;
begin
  if not exists (select 1 from public.property_members where user_id = auth.uid() and role = 'maintenance') then
    raise exception 'Only maintenance can attach manuals' using errcode = '42501';
  end if;

  select manufacturer into v_manufacturer from public.equipment_models where id = p_model_id;
  if v_manufacturer is null then
    raise exception 'Unknown equipment model' using errcode = 'P0001';
  end if;
  if not public.is_manufacturer_url(v_manufacturer, p_url) then
    raise exception 'Only official % links can be attached', v_manufacturer using errcode = 'P0001';
  end if;

  insert into public.model_documents (model_id, title, url, doc_type, coverage_note, confirmed_by)
  values (p_model_id, left(trim(p_title), 200), p_url, 'user_guide', nullif(trim(p_coverage_note), ''), auth.uid())
  on conflict (model_id, url) do nothing
  returning * into r;

  if r.id is null then
    select * into r from public.model_documents where model_id = p_model_id and url = p_url;
  end if;
  return r;
end $$;

revoke execute on function public.attach_model_document(uuid, text, text, text) from anon, public;
grant execute on function public.attach_model_document(uuid, text, text, text) to authenticated;
revoke execute on function public.is_manufacturer_url(text, text) from anon, public;
grant execute on function public.is_manufacturer_url(text, text) to authenticated;

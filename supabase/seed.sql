-- Fictional demo data. Re-run with: npm run db:reset
-- All people, properties, rooms and settings values are fictional.
-- The only real-world reference is the official Resideo T6 Pro user guide URL.
--
-- Demo logins (password for all: lance-demo-2026)
--   maya@example.com    Maya Ortiz     front desk   Harborview Suites
--   jordan@example.com  Jordan Lee     maintenance  Harborview Suites  (new hire)
--   marcus@example.com  Marcus Reed    maintenance  Harborview Suites  (senior tech)
--   dana@example.com    Dana Kim       maintenance  Harborview Suites
--   sam@example.com     Sam Patel      maintenance  Ridgeline Inn      (other property: RLS check)

-- ---------------------------------------------------------------------------
-- Users (auth.users + auth.identities; profiles are created by trigger)
-- ---------------------------------------------------------------------------
insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change_token_new, email_change,
  email_change_token_current, phone_change, phone_change_token, reauthentication_token
)
select
  '00000000-0000-0000-0000-000000000000', u.id, 'authenticated', 'authenticated', u.email,
  extensions.crypt('lance-demo-2026', extensions.gen_salt('bf')), now(),
  '{"provider":"email","providers":["email"]}', jsonb_build_object('display_name', u.name), now(), now(),
  '', '', '', '', '', '', '', ''
from (values
  ('00000000-0000-0000-0000-0000000000a1'::uuid, 'maya@example.com',   'Maya Ortiz'),
  ('00000000-0000-0000-0000-0000000000a2'::uuid, 'jordan@example.com', 'Jordan Lee'),
  ('00000000-0000-0000-0000-0000000000a3'::uuid, 'marcus@example.com', 'Marcus Reed'),
  ('00000000-0000-0000-0000-0000000000a4'::uuid, 'dana@example.com',   'Dana Kim'),
  ('00000000-0000-0000-0000-0000000000b1'::uuid, 'sam@example.com',    'Sam Patel')
) as u(id, email, name);

insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
select gen_random_uuid(), u.id, u.id::text,
       jsonb_build_object('sub', u.id::text, 'email', u.email, 'email_verified', true),
       'email', now(), now(), now()
from auth.users u
where u.email like '%@example.com';

-- ---------------------------------------------------------------------------
-- Properties and membership
-- ---------------------------------------------------------------------------
insert into public.properties (id, name) values
  ('10000000-0000-0000-0000-000000000001', 'Harborview Suites'),
  ('10000000-0000-0000-0000-000000000002', 'Ridgeline Inn');

insert into public.property_members (property_id, user_id, role) values
  ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000a1', 'front_desk'),
  ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000a2', 'maintenance'),
  ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000a3', 'maintenance'),
  ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000a4', 'maintenance'),
  ('10000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000000b1', 'maintenance');

-- ---------------------------------------------------------------------------
-- Rooms
-- ---------------------------------------------------------------------------
-- IDs are derived from stable names (md5 → uuid) so links and open pages
-- survive `npm run db:reset`.
insert into public.rooms (id, property_id, number, floor, room_type)
select md5('room:harborview:' || n)::uuid, '10000000-0000-0000-0000-000000000001', n::text, n / 100,
       case when n % 2 = 0 then 'King' else 'Double Queen' end
from unnest(array[221,222,223,224,225,226, 310,311,312,313,314, 410,411,412,413]) as n;

insert into public.rooms (id, property_id, number, floor, room_type) values
  (md5('room:ridgeline:101')::uuid, '10000000-0000-0000-0000-000000000002', '101', 1, 'King'),
  (md5('room:ridgeline:102')::uuid, '10000000-0000-0000-0000-000000000002', '102', 1, 'Double Queen');

-- ---------------------------------------------------------------------------
-- Equipment catalog
-- Resideo T6 Pro TH6320U2008 is a real model used as a fictional fixture; its
-- guide is attached below. Other models have no verified document (yet).
-- ---------------------------------------------------------------------------
insert into public.equipment_models (id, manufacturer, model_number, display_name, equipment_type, category, symptom_keywords) values
  (md5('model:TH6320U2008')::uuid, 'Resideo', 'TH6320U2008', 'T6 Pro Programmable Thermostat', 'thermostat', 'HVAC',
   '{ac,a/c,air,cool,cold,hot,heat,warm,temp,temperature,thermostat,setpoint,display}'),
  (md5('model:TH4110U2005')::uuid, 'Resideo', 'TH4110U2005', 'T4 Pro Programmable Thermostat', 'thermostat', 'HVAC',
   '{ac,a/c,air,cool,cold,hot,heat,warm,temp,temperature,thermostat,setpoint,display}'),
  (md5('model:PTH123G35AXXX')::uuid, 'Amana', 'PTH123G35AXXX', 'PTAC 12k BTU Heat Pump', 'ptac', 'HVAC',
   '{ac,a/c,air,cool,cold,hot,heat,warm,noise,loud,rattle,leak,water,drip,smell,filter,blowing}'),
  (md5('model:CR-32S')::uuid, 'Coastline Appliance', 'CR-32S', 'Compact Refrigerator 3.2 cu ft', 'refrigerator', 'Appliances',
   '{fridge,refrigerator,minibar,cold,warm,leak,water,noise}'),
  (md5('model:HT-43')::uuid, 'Vistaline', 'HT-43', 'Hospitality TV 43"', 'television', 'Technology',
   '{tv,television,remote,channel,screen,cable,hdmi}');

-- Every Harborview room: PTAC, wall thermostat (T6 Pro on floors 2-3, T4 Pro on floor 4),
-- kitchenette refrigerator, bedroom television.
insert into public.assets (id, room_id, model_id, label)
select md5('asset:' || r.id || ':' || x.label)::uuid, r.id, m.id, x.label
from public.rooms r
cross join (values
  ('PTAC',                     'PTH123G35AXXX'),
  ('Wall thermostat',          null),
  ('Kitchenette refrigerator', 'CR-32S'),
  ('Bedroom television',       'HT-43')
) as x(label, model_number)
join public.equipment_models m
  on m.model_number = coalesce(x.model_number, case when r.floor = 4 then 'TH4110U2005' else 'TH6320U2008' end)
where r.property_id = '10000000-0000-0000-0000-000000000001';

-- Ridgeline: one thermostat of the same model (same model, different property).
insert into public.assets (id, room_id, model_id, label)
select md5('asset:' || r.id || ':Wall thermostat')::uuid, r.id, m.id, 'Wall thermostat'
from public.rooms r, public.equipment_models m
where r.property_id = '10000000-0000-0000-0000-000000000002' and r.number = '101'
  and m.model_number = 'TH6320U2008';

-- ---------------------------------------------------------------------------
-- Task types
-- ---------------------------------------------------------------------------
insert into public.task_types (id, name, equipment_type, checklist)
select md5('task:' || v.name)::uuid, v.name, v.equipment_type, v.checklist
from (values
  ('Thermostat troubleshooting', 'thermostat', '{}'),
  ('PTAC repair',                'ptac',       '{}'),
  ('AC filter change',           'ptac', array[
     'Knock, announce, and confirm the room is vacant',
     'Switch the PTAC off at the control panel',
     'Remove the front cover and pull both filters',
     'Rinse or vacuum filters; replace if torn',
     'Check the coil and drain pan for dirt or standing water',
     'Reinstall filters and cover, power on, and confirm airflow'
  ]),
  ('Appliance repair',           'refrigerator', '{}'),
  ('TV / technology issue',      'television',   '{}'),
  -- Work with no equipment record
  ('General repair',             null,           '{}'),
  ('Plumbing fixture',           null,           '{}'),
  ('Paint / drywall',            null,           '{}'),
  ('Furniture / fixtures',       null,           '{}')
) as v(name, equipment_type, checklist);

-- ---------------------------------------------------------------------------
-- Shared knowledge
-- ---------------------------------------------------------------------------
-- Settings format mirrors the technician's notebook; values are fictional.
insert into public.property_model_notes (property_id, model_id, title, settings, body, updated_by, updated_at)
select '10000000-0000-0000-0000-000000000001', m.id, 'Guestroom thermostat settings',
  '[{"name":"Recovery","value":"64"},
    {"name":"Max setpoint","value":"76"},
    {"name":"Min setpoint","value":"65"},
    {"name":"Setback","value":"79"},
    {"name":"Min setback","value":"65"},
    {"name":"Calibration","value":"73"}]'::jsonb,
  'Guests cannot set the room below the Min setpoint. If a guest says the room will not get colder, check that value first. Settings can reset after a power outage. For installer options, see the manufacturer guide.',
  '00000000-0000-0000-0000-0000000000a3', now() - interval '16 days'
from public.equipment_models m where m.model_number = 'TH6320U2008';

-- PTAC note used by the scheduled filter-change demo. Fictional values.
insert into public.property_model_notes (property_id, model_id, title, settings, body, updated_by, updated_at)
select '10000000-0000-0000-0000-000000000001', m.id, 'Guestroom PTAC notes',
  '[{"name":"Filters per unit","value":"2 (left + right)"},
    {"name":"Filter type","value":"Washable mesh"},
    {"name":"Spare filters","value":"Engineering closet, shelf B"},
    {"name":"Cleaning cadence","value":"Monthly"}]'::jsonb,
  'If the drain pan has standing water, clear the drain before reinstalling the filters and log it in the write-up.',
  '00000000-0000-0000-0000-0000000000a4', now() - interval '40 days'
from public.equipment_models m where m.model_number = 'PTH123G35AXXX';

-- Same model, different property, different values (shows the note is property-scoped).
insert into public.property_model_notes (property_id, model_id, title, settings, body, updated_by)
select '10000000-0000-0000-0000-000000000002', m.id, 'Thermostat settings',
  '[{"name":"Max setpoint","value":"78"},{"name":"Min setpoint","value":"64"}]'::jsonb,
  'Ridgeline-only values.', '00000000-0000-0000-0000-0000000000b1'
from public.equipment_models m where m.model_number = 'TH6320U2008';

insert into public.model_documents (model_id, title, url, doc_type, coverage_note, confirmed_by)
-- Verified: the PDF's first page lists TH6320U2008, TH6220U2000, TH6210U2001.
-- The URL 301-redirects to digitalassets.resideo.com (same official file).
select m.id, 'T6 Pro Programmable Thermostat — User Manual',
  'https://customer.resideo.com/resources/Techlit/TechLitDocuments/33-00000s/33-00182EFS.pdf',
  'user_guide', 'Official Resideo manual. Page 1 lists TH6320U2008, TH6220U2000, TH6210U2001.',
  '00000000-0000-0000-0000-0000000000a3'
from public.equipment_models m where m.model_number = 'TH6320U2008';

-- ---------------------------------------------------------------------------
-- Work order history (relative dates keep the demo fresh)
-- Covers: exact-asset match, same-model match (other tech, no resolution),
-- same-task-type other model, an unrelated task type, filter-change history,
-- and a different property's job that must never appear at Harborview.
-- ---------------------------------------------------------------------------
insert into public.work_orders (
  room_id, asset_id, task_type_id, request_text, source, status,
  created_by, created_at, started_at, completed_at, completed_by, resolution
)
select r.id, a.id, t.id, v.request, v.source::public.work_order_source, 'completed',
       case when v.source = 'front_desk' then '00000000-0000-0000-0000-0000000000a1'::uuid else v.tech end,
       now() - v.ago - interval '2 hours',
       now() - v.ago - interval '1 hour',
       now() - v.ago,
       v.tech,
       v.resolution
from (values
  -- Exact asset: Room 225 thermostat, Marcus, with resolution
  ('225', 'Wall thermostat', 'Thermostat troubleshooting', 'Guest says the room will not cool below 72', 'front_desk',
   '00000000-0000-0000-0000-0000000000a3'::uuid, interval '5 days',
   'Min setpoint had reset to 72 after the power outage. Re-entered the values from the settings note and confirmed it cools.'),
  -- Same model, different room: Dana, no resolution written (resolution is optional)
  ('312', 'Wall thermostat', 'Thermostat troubleshooting', 'Thermostat screen is blank', 'front_desk',
   '00000000-0000-0000-0000-0000000000a4'::uuid, interval '52 days', null),
  -- Same task type, different model (T4 Pro on floor 4)
  ('411', 'Wall thermostat', 'Thermostat troubleshooting', 'Room too warm, thermostat not responding', 'front_desk',
   '00000000-0000-0000-0000-0000000000a3'::uuid, interval '95 days',
   'Replaced batteries; the display had gone blank.'),
  -- Unrelated task type on the same room (must not appear in thermostat similar work)
  ('225', 'PTAC', 'PTAC repair', 'AC unit is rattling', 'front_desk',
   '00000000-0000-0000-0000-0000000000a3'::uuid, interval '107 days',
   'Tightened the blower wheel set screw.'),
  -- Filter-change history (Jordan has done one, so the PM is a repeat for them)
  ('221', 'PTAC', 'AC filter change', 'Monthly AC filter change', 'scheduled',
   '00000000-0000-0000-0000-0000000000a2'::uuid, interval '30 days', null),
  ('224', 'PTAC', 'AC filter change', 'Monthly AC filter change', 'scheduled',
   '00000000-0000-0000-0000-0000000000a3'::uuid, interval '30 days',
   'Right filter was torn; replaced it. Drain pan was clear.'),
  ('224', 'PTAC', 'AC filter change', 'Monthly AC filter change', 'scheduled',
   '00000000-0000-0000-0000-0000000000a4'::uuid, interval '61 days', null)
) as v(room, asset_label, task, request, source, tech, ago, resolution)
join public.rooms r on r.number = v.room and r.property_id = '10000000-0000-0000-0000-000000000001'
join public.assets a on a.room_id = r.id and a.label = v.asset_label
join public.task_types t on t.name = v.task;

-- Open work: today's scheduled PM (asset already linked) and an unrelated guest request.
insert into public.work_orders (room_id, asset_id, task_type_id, request_text, source, status, scheduled_for, created_at)
select r.id, a.id, t.id, 'Monthly AC filter change', 'scheduled', 'open', current_date, now() - interval '6 hours'
from public.rooms r
join public.assets a on a.room_id = r.id and a.label = 'PTAC'
join public.task_types t on t.name = 'AC filter change'
where r.property_id = '10000000-0000-0000-0000-000000000001' and r.number = '224';

-- A request with no equipment involved (uses the "No equipment" path).
insert into public.work_orders (room_id, request_text, source, status, created_by, created_at)
select r.id, 'Towel bar in the bathroom is loose', 'front_desk', 'open', '00000000-0000-0000-0000-0000000000a1', now() - interval '25 minutes'
from public.rooms r
where r.property_id = '10000000-0000-0000-0000-000000000001' and r.number = '226';

insert into public.work_orders (room_id, request_text, source, status, created_by, created_at)
select r.id, 'TV remote is not working', 'front_desk', 'open', '00000000-0000-0000-0000-0000000000a1', now() - interval '40 minutes'
from public.rooms r
where r.property_id = '10000000-0000-0000-0000-000000000001' and r.number = '312';

-- Ridgeline Inn (other property): Harborview users must never see these.
insert into public.work_orders (room_id, asset_id, task_type_id, request_text, source, status,
                                created_by, created_at, started_at, completed_at, completed_by, resolution)
select r.id, a.id, t.id, 'Guest says thermostat is stuck', 'maintenance', 'completed',
       '00000000-0000-0000-0000-0000000000b1', now() - interval '3 days 2 hours', now() - interval '3 days 1 hour',
       now() - interval '3 days', '00000000-0000-0000-0000-0000000000b1', 'Ridgeline-only fix.'
from public.rooms r
join public.assets a on a.room_id = r.id
join public.task_types t on t.name = 'Thermostat troubleshooting'
where r.property_id = '10000000-0000-0000-0000-000000000002' and r.number = '101';

insert into public.work_orders (room_id, request_text, source, status, created_by)
select r.id, 'Bathroom faucet is leaking', 'front_desk', 'open', '00000000-0000-0000-0000-0000000000b1'
from public.rooms r
where r.property_id = '10000000-0000-0000-0000-000000000002' and r.number = '102';

-- ---------------------------------------------------------------------------
-- Daily readings (stand-in for Lance's Readings). Fictional points and values.
-- Yesterday's readings exist; today's are left for the demo.
-- ---------------------------------------------------------------------------
insert into public.reading_points (id, property_id, name, location, unit, sort)
select md5('point:' || v.name)::uuid, v.property_id::uuid, v.name, v.location, v.unit, v.sort
from (values
  ('10000000-0000-0000-0000-000000000001', 'Boiler supply temp',   'Boiler room',     '°F',  1),
  ('10000000-0000-0000-0000-000000000001', 'Boiler return temp',   'Boiler room',     '°F',  2),
  ('10000000-0000-0000-0000-000000000001', 'Domestic hot water',   'Boiler room',     '°F',  3),
  ('10000000-0000-0000-0000-000000000001', 'Pool chlorine',        'Pool',            'ppm', 4),
  ('10000000-0000-0000-0000-000000000001', 'Pool pH',              'Pool',            'pH',  5)
) as v(property_id, name, location, unit, sort);

insert into public.readings (point_id, value, recorded_by, recorded_at)
select p.id, v.value, '00000000-0000-0000-0000-0000000000a3', now() - interval '1 day'
from public.reading_points p
join (values
  ('Boiler supply temp', 142), ('Boiler return temp', 121), ('Domestic hot water', 124),
  ('Pool chlorine', 2.4), ('Pool pH', 7.4)
) as v(name, value) on v.name = p.name
where p.property_id = '10000000-0000-0000-0000-000000000001';

-- ---------------------------------------------------------------------------
-- Team notes (fictional tips, signed by the person who wrote them)
-- ---------------------------------------------------------------------------
insert into public.team_notes (property_id, model_id, body, author_id, created_at)
select '10000000-0000-0000-0000-000000000001', m.id, v.body, v.author, now() - v.ago
from (values
  ('TH6320U2008', 'Blank screen? Check the 2 AA batteries before anything else. Spares are in the engineering closet, shelf A.',
   '00000000-0000-0000-0000-0000000000a3'::uuid, interval '20 days'),
  ('TH6320U2008', 'Guests on floor 3 often think the fan is broken when it''s set to Auto. Show them the fan button before opening a ticket.',
   '00000000-0000-0000-0000-0000000000a4'::uuid, interval '9 days'),
  ('PTH123G35AXXX', 'Floor 2 units near the pool exhaust clog faster. Check those filters even mid-month.',
   '00000000-0000-0000-0000-0000000000a4'::uuid, interval '33 days')
) as v(model_number, body, author, ago)
join public.equipment_models m on m.model_number = v.model_number;

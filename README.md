# Harborview Maintenance (Lance work-trial MVP)

A phone-first maintenance app that helps technicians learn a hotel's equipment while doing their normal work.
When a technician links equipment to a work order, the job shows the reference the team already has:

1. **Who's done this:** coworkers who completed similar jobs, with their write-up if they left one.
2. **Hotel settings:** one editable note per hotel and equipment model (the digital version of the notebook page).
3. **Manufacturer guide:** a verified official document attached to the model.
4. **Similar past work:** ranked so you can see why each job is shown.

All hotels, staff, rooms, and settings values are **fictional**. The one real-world reference is the official
Resideo T6 Pro (TH6320U2008) user guide, attached to fictional thermostats.

---

## Run it

Requires **Node 22** (`nvm use` reads `.nvmrc`) and a Supabase project.

```bash
nvm use
npm install
cp .env.example .env.local   # fill in your project URL + publishable key
npm run dev                  # http://localhost:5173
```

| Command | What it does |
|---|---|
| `npm run dev` | Start the app locally |
| `npm run build` | Typecheck + production build into `dist/` |
| `npm run db:push` | Apply new migrations (and seed) to the linked Supabase project |
| `npm run db:reset` | **Wipe** the linked database, re-run all migrations, and re-seed. Use before a demo. |
| `npm run db:types` | Regenerate `src/lib/database.types.ts` from the live schema |
| `npm run db:verify` | 25 API-level checks of access rules, ranking, and completion (changes data, so reset afterwards) |
| `npm run test:e2e` | Browser walkthrough of the whole demo at 390 px (needs `npm run dev` running; reset afterwards) |

### First-time Supabase setup
1. Create a project at [supabase.com](https://supabase.com/dashboard) and note its **project ref** (the ID in the dashboard URL).
2. `npx supabase login`, then `npx supabase link --project-ref <ref>` (asks for the database password).
3. `npm run db:push` creates the tables and loads the demo data.
4. Put the project URL and **publishable** key in `.env.local` (Dashboard → Project Settings → API Keys). Never put the secret key in the frontend.
5. Recommended: Dashboard → Authentication → Sign In / Providers → turn off **Allow new users to sign up**.

### Deploy (Vercel)
`vercel.json` already sets the Vite build and routes every path to `index.html`, so refreshing deep links works.
1. Push to GitHub, then go to [vercel.com/new](https://vercel.com/new) and import the repo.
2. Add environment variables (same values as `.env.local`): `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `VITE_DEMO_PASSWORD`, `VITE_GOOGLE_CSE_ID`.
3. Deploy. Later pushes redeploy automatically.

The database is hosted on Supabase, so the deployed app and your local `npm run dev` share the same data.

### Demo logins
The header switcher signs in as real (fictional) accounts, so database rules and attribution are genuine.
Password for all: `lance-demo-2026` (set by `VITE_DEMO_PASSWORD`).

| Person | Role | Purpose in the demo |
|---|---|---|
| Maya Ortiz | Front desk | Creates the guest request |
| Jordan Lee | Maintenance (new) | First time on thermostat work; has done a filter change before |
| Marcus Reed | Maintenance (senior) | Owns most of the past history |
| Dana Kim | Maintenance | Same-model history with no write-up |
| Sam Patel | Maintenance, other hotel | Proves one hotel can't read another's data |

---

## Demo sequence (about 5 minutes)

1. **The observation.** "A technician showed me thermostat settings written in his notebook. When something is unfamiliar, the team calls a coworker, sometimes one who's off shift."
2. **Front desk.** Sign in as **Maya**, then New request: room **225**, "AC isn't working", then *Send to maintenance*.
3. **Learning during work.** Switch to **Jordan** (sidebar footer). Home already flags the request **New to you**. Open it. The app suggests the **PTAC and the wall thermostat** (the guest's words fit both), and Jordan picks the thermostat.
   It's a first time, so everything is expanded: **Marcus did this 5 days ago** with his fix, the hotel's settings, the official Resideo guide, and ranked similar jobs.
4. **The reference is shared.** Tap *Edit in Registry*, change *Calibration* to 74, and save. The editor says it applies to all 11 units of that model.
   Go back to the job and it shows 74 ("Updated just now by Jordan"). Room 312's thermostat shows it too.
5. **Close the loop.** Add an optional write-up, then *Complete job*. Open the thermostat in the Registry: the job is in its service history.
6. **Preventive work.** *Facilities → PM → Monthly AC filter change (Room 224)*. Equipment is already linked, the checklist is up top,
   and because Jordan has done this before, the reference is collapsed but one tap away.
7. **No equipment.** Open *"Towel bar in the bathroom is loose"* (Room 226), tap **No equipment**, then complete. One tap, no equipment check.
8. **Optional.** Learn → T4 Pro thermostat (no manual yet) → Search → 📌 Pin the Honeywell Home result (becomes the manual) and a YouTube video (pinned for the team).

Run `npm run db:reset` before presenting so the history and dates are fresh.

---

## How it's built

```
React screens  ──►  src/data (api.ts + hooks.ts)  ──►  Supabase Auth + Data API  ──►  Postgres (tables, RLS, functions)
                                       └──────────────►  Edge Function search-resources ──► YouTube (optional; manuals via Google's search widget)
```

```
src/
  data/api.ts            Every database read/write. Screens never call Supabase directly.
  data/hooks.ts          TanStack Query hooks and cache keys (saves refresh every screen that shows the data)
  lib/suggest.ts         Equipment suggestion from the guest's words (keyword match; the tech confirms)
  auth/                  Session, property membership, demo user switcher
  components/AppShell    Lance-style left sidebar (Home · Onboarding → Learn · Operations → To-Dos ·
                         Facilities → Asset Registry, PM, Readings); a slide-out menu on phones
  screens/               Home, Learn, LearnModel, Todos, PM, Readings, NewRequest, WorkOrder, Registry, RoomDetail, AssetDetail
  lib/equipment.ts       Groups units into equipment types; who has worked on each (from completed jobs)
  components/reference/  Settings note (view + editor), team notes, manual & video search, saved resources, who's-done-this, similar work
  components/workorder/  Equipment picker, PM checklist, completion form
supabase/
  migrations/            Schema, access rules, and database functions
  seed.sql               All demo data (edit here)
  functions/search-resources/  Optional manual & video search
```

### What's a stand-in vs. the onboarding module
The sidebar layout, request form, To-Dos, PM, daily Readings, PM checklist, and registry grid stand in for screens Lance
already has, so the demo runs on its own. Front desk sees only To-Dos and Asset Registry.
The proposal is the **onboarding module**, visible in two places:
- **Learn** (sidebar): the hotel's equipment as a reference library: settings, manual, where the units are, who has worked
  on them, signed team notes, recent jobs, plus "Your upcoming jobs" on equipment new to you.
- **Learn this equipment** (right panel on a job, where Lance shows Activity): who's done this, hotel settings, team notes,
  the manufacturer guide, and ranked similar work, expanded on first-time jobs and collapsed on familiar ones.
Day-to-day lists only carry a small ✦ on jobs new to you.

### Data model

| Table | What it holds |
|---|---|
| `properties`, `property_members` | Hotels, and which user belongs to which hotel with which role (`front_desk` / `maintenance`) |
| `profiles` | Display names (created automatically for each auth user) |
| `rooms` | Room number and floor; unique per hotel |
| `equipment_models` | Global catalog: manufacturer + exact model number (unique together), category, symptom keywords |
| `assets` | A physical unit in a room (room + model + label) |
| `task_types` | Maintenance work categories, plus checklist steps for PMs |
| `work_orders` | One row follows a job from request to completion: room, optional asset, guest's words, task type, status, completion |
| `property_model_notes` | **One** shared settings note per (hotel, model) |
| `model_documents` | Verified manufacturer documents per model, deduplicated by URL |
| `manufacturer_sources` | Manufacturer-owned domains: search results there are "Official", and only those can be attached as the manual |
| `team_resources` | Videos and links saved for the team per (hotel, model). Signed and unverified; savers remove their own |
| `team_notes` | Signed tips per (hotel, model). Shared with the team, separate from the official settings note; authors delete their own |
| `reading_points`, `readings` | Stand-in for Lance's daily Readings: what to read, and recorded values with who and when |

**Derived, never stored:** a work order's hotel (from its room), asset service history, similar work, and first-time
status are all computed from completed work orders, so nothing can go stale.

### Rules enforced by the database (not the UI)
- **Same-room equipment:** `work_orders (asset_id, room_id)` references `assets (id, room_id)`, so a Room 225 job can't link Room 312's thermostat.
- **Hotel isolation:** row-level security scopes every read to the user's hotel memberships.
- **Roles:** anyone at the hotel can create requests and browse. Only maintenance can link equipment, complete jobs, edit settings notes, or attach manuals.
- **No direct edits to work orders.** Clients can't `UPDATE` them. Changes go through `link_work_order()` and `complete_work_order()`.
- **Completion happens once.** `complete_work_order()` is a single guarded update that records the signed-in technician. A retry or a competing completion returns the original result unchanged, and a trigger makes completed jobs read-only.
- **Forged inserts are neutralized:** new requests always start `open` and are attributed to the caller.

### Matching rules
- **Similar past work** (`similar_work()`): completed jobs at the same hotel with the same task type, ranked
  **same unit → same model → same task type**, newest first within each group. Each result is labeled with why it's shown.
- **Who's done this:** the top people from that ranking, one entry each, excluding you. Names come only from recorded completions.
- **New to you** (`new_to_me_work_orders()`): shown before a job is opened. Likely equipment comes from the linked unit or, before linking, from room equipment whose keywords match the request. It's new to you if you've never completed work on one of those models here.
- **First time** (`is_first_time()`): you have no completed job of this task type at this hotel. It decides whether the reference starts expanded or collapsed. It is not a certification.
- **Equipment suggestion** (`src/lib/suggest.ts`): equipment whose model keywords appear in the guest's words. Always confirmed by the tech.

### Changing the demo data
Everything lives in `supabase/seed.sql`: people, rooms, equipment, settings values, history, and the scheduled PM.
Edit it, then run `npm run db:reset`.

---

## Manual & video search (optional)
Each equipment page in **Learn** has one search box with two sources:
- **Manuals & web:** Google's Programmable Search **widget**, limited to the sites in your search engine (manufacturer
  domains plus manual libraries). Google's Custom Search *JSON API* is closed to new projects (2026), so Google renders
  the results in the page, and its `rendered` callback lets us add a **📌 Pin** button to each one.
- **Pin:** a result from the manufacturer's own site becomes the **verified manual** for every unit of the model
  (`manufacturer_sources`, re-checked in the database). Anything else (manual libraries, videos, forums) is pinned for the
  team as a signed, unverified resource (`team_resources`). No copy-pasting links.
- **Videos:** YouTube Data API via `supabase/functions/search-resources` (key stays server-side), with thumbnails,
  durations, and 📌 Pin.

Setup:
1. Google Cloud console: create a project, enable **YouTube Data API v3**, create an **API key** restricted to it.
2. [programmablesearchengine.google.com](https://programmablesearchengine.google.com): create a search engine for the sites
   to search (e.g. `resideo.com`, `honeywellhome.com`, `amana-ptac.com`, `manualslib.com`) and copy its **Search engine ID**.
3. Configure and deploy:
```bash
npx supabase secrets set GOOGLE_API_KEY=...           # server-side, for YouTube
echo "VITE_GOOGLE_CSE_ID=..." >> .env.local           # public engine ID, for the Google widget (also add it in Vercel)
npx supabase functions deploy search-resources --use-api
```
The free Google widget may show ads above results. Without either setting, the panel says so and the app keeps working.

## Tradeoffs
- **The technician confirms the equipment.** "AC isn't working" fits both the PTAC and the thermostat. A wrong automatic match would show the wrong settings and file history against the wrong unit.
- **Matching is rules-based and explainable** (hotel + equipment + task type), and works with structured history from day one.
- **A guide is confirmed once per model**, which handles guides that cover several models, and then every shift and hotel reuses it.
- **The write-up is optional.** A completed job still says who to ask, even if nothing was written.
- **The demo password ships in the frontend** so the one-tap switcher works. Data is fictional. A real deployment would use individual logins.
- **Settings notes are last-write-wins** and keep only the latest editor. Checklist ticks aren't saved.

## Next week
- Watch a technician use it on an unfamiliar job: time to find the right reference, and when they still call someone.
- Validate who maintains the settings notes, and whether notes need history or review.
- Expand the equipment catalog and manufacturer coverage to what the hotel actually has.
- Revisit priority triage with front desk and maintenance once the existing rules are confirmed.

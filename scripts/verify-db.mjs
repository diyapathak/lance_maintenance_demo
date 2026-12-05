// Verifies the database rules through the public API, signed in as each demo user.
// Usage: npm run db:verify   (then `npm run db:reset` to restore the clean seed)
import { readFileSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';

const env = Object.fromEntries(
  readFileSync(new URL('../.env.local', import.meta.url), 'utf8')
    .split('\n').filter((l) => l.includes('=')).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).trim()])
);
const URL_ = env.VITE_SUPABASE_URL;
const KEY = env.VITE_SUPABASE_PUBLISHABLE_KEY;
const PASSWORD = 'lance-demo-2026';

let failures = 0;
const check = (name, ok, detail = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${!ok && detail ? `\n      ${detail}` : ''}`);
  if (!ok) failures++;
};

async function signIn(email) {
  const c = createClient(URL_, KEY, { auth: { persistSession: false } });
  const { data, error } = await c.auth.signInWithPassword({ email, password: PASSWORD });
  if (error) throw new Error(`${email}: ${error.message}`);
  return { c, uid: data.user.id };
}

const maya = await signIn('maya@example.com');
const jordan = await signIn('jordan@example.com');
const marcus = await signIn('marcus@example.com');
const sam = await signIn('sam@example.com');
console.log('Signed in as Maya, Jordan, Marcus, Sam\n');

// --- Property-scoped reads -------------------------------------------------
const { data: rooms } = await jordan.c.from('rooms').select('id, number, property_id');
check('Jordan sees 15 Harborview rooms only', rooms?.length === 15, `got ${rooms?.length}`);
const room = (n) => rooms.find((r) => r.number === n);

const { data: jordanOrders } = await jordan.c.from('work_orders').select('request_text');
check('Jordan cannot read Ridgeline work orders',
  !jordanOrders.some((o) => /Ridgeline|faucet|stuck/.test(o.request_text)));
const { data: samOrders } = await sam.c.from('work_orders').select('request_text');
check('Sam (Ridgeline) sees only Ridgeline orders', samOrders.length === 2, `got ${samOrders.length}`);
const { data: samNotes } = await sam.c.from('property_model_notes').select('title');
check('Sam cannot read the Harborview settings note',
  samNotes.length === 1 && samNotes[0].title === 'Thermostat settings');

// --- Front desk creates a request (cannot forge status/completion) ---------
const { data: created, error: createErr } = await maya.c.from('work_orders')
  .insert({
    room_id: room('225').id, request_text: "AC isn't working", source: 'front_desk',
    status: 'completed', completed_by: marcus.uid, completed_at: new Date().toISOString(), // forged on purpose
  })
  .select().single();
check('Front desk creates "AC isn\'t working" for Room 225', !createErr, createErr?.message);
check('Forged completion is ignored: order starts open, attributed to Maya',
  created?.status === 'open' && created?.completed_by === null && created?.created_by === maya.uid,
  JSON.stringify(created));
const orderId = created.id;

// --- "New to you" before any equipment is linked -----------------------------
const harborview = rooms[0].property_id;
const { data: jordanNew } = await jordan.c.rpc('new_to_me_work_orders', { p_property_id: harborview });
const { data: marcusNew } = await marcus.c.rpc('new_to_me_work_orders', { p_property_id: harborview });
const { data: tvOrder } = await jordan.c.from('work_orders').select('id').eq('request_text', 'TV remote is not working').single();
const { data: pmOrder } = await jordan.c.from('work_orders').select('id').eq('source', 'scheduled').eq('status', 'open').single();
check('New to you (Jordan): AC request, from keywords, before linking', jordanNew.includes(orderId));
check('New to you (Jordan): TV remote request', jordanNew.includes(tvOrder.id));
check('Not new (Jordan): filter-change PM on a PTAC he has serviced', !jordanNew.includes(pmOrder.id));
check('Not new (Marcus): AC request (he has worked on PTACs and T6 thermostats)', !marcusNew.includes(orderId));

// --- Front desk cannot do maintenance actions ------------------------------
const { data: assets225 } = await jordan.c.from('assets').select('id, label, model_id').eq('room_id', room('225').id);
const thermostat225 = assets225.find((a) => a.label === 'Wall thermostat');
const { data: taskTypes } = await jordan.c.from('task_types').select('id, name');
const tt = (n) => taskTypes.find((t) => t.name === n).id;

const { error: mayaLink } = await maya.c.rpc('link_work_order', {
  p_work_order_id: orderId, p_asset_id: thermostat225.id, p_task_type_id: tt('Thermostat troubleshooting'),
});
check('Front desk cannot link equipment', !!mayaLink);
const { data: mayaUpd } = await maya.c.from('work_orders').update({ status: 'completed' }).eq('id', orderId).select();
check('Direct UPDATE on work_orders is blocked', !mayaUpd || mayaUpd.length === 0);

// --- Same-room asset rule --------------------------------------------------
const { data: assets312 } = await jordan.c.from('assets').select('id, label').eq('room_id', room('312').id);
const { error: wrongRoom } = await jordan.c.rpc('link_work_order', {
  p_work_order_id: orderId, p_asset_id: assets312[0].id, p_task_type_id: tt('Thermostat troubleshooting'),
});
check('Cannot link an asset from another room (312 → 225 order)', wrongRoom?.code === '23503', wrongRoom?.message);

// --- Link, first-time, similar work, references -----------------------------
const { error: completeEarly } = await jordan.c.rpc('complete_work_order', { p_work_order_id: orderId });
check('Cannot complete before equipment + task type are linked', !!completeEarly);

const { data: linked, error: linkErr } = await jordan.c.rpc('link_work_order', {
  p_work_order_id: orderId, p_asset_id: thermostat225.id, p_task_type_id: tt('Thermostat troubleshooting'),
});
check('Jordan links Room 225 thermostat → in_progress', !linkErr && linked?.status === 'in_progress', linkErr?.message);

const { data: firstTime } = await jordan.c.rpc('is_first_time', { p_work_order_id: orderId });
check('Thermostat troubleshooting is first-time for Jordan', firstTime === true);
const { data: firstTimeMarcus } = await marcus.c.rpc('is_first_time', { p_work_order_id: orderId });
check('…but not for Marcus', firstTimeMarcus === false);

const { data: similar } = await jordan.c.rpc('similar_work', { p_work_order_id: orderId });
const summary = similar.map((s) => `${s.match_kind}:${s.room_number}:${s.completed_by_name}`);
check('Similar work ranked exact → same model → same task type',
  JSON.stringify(summary) === JSON.stringify([
    'exact_asset:225:Marcus Reed', 'same_model:312:Dana Kim', 'same_task_type:411:Marcus Reed',
  ]), JSON.stringify(summary));
check('Similar work excludes PTAC repair and other properties',
  !similar.some((s) => /rattling|stuck/.test(s.request_text)));

const { data: note } = await jordan.c.from('property_model_notes').select('settings')
  .eq('model_id', thermostat225.model_id).single();
check('Shared settings note loads (6 settings)', note?.settings?.length === 6);
const { data: docs } = await jordan.c.from('model_documents').select('url').eq('model_id', thermostat225.model_id);
check('Official Resideo guide is attached to the model', docs?.[0]?.url?.includes('33-00182EFS.pdf'));

// --- Note editing: maintenance yes, front desk no --------------------------
const edited = note.settings.map((s) => (s.name === 'Calibration' ? { ...s, value: '74' } : s));
const { data: mayaNote } = await maya.c.from('property_model_notes').update({ settings: edited })
  .eq('model_id', thermostat225.model_id).select();
check('Front desk cannot edit the settings note', !mayaNote || mayaNote.length === 0);
const { data: jordanNote, error: noteErr } = await jordan.c.from('property_model_notes').update({ settings: edited })
  .eq('model_id', thermostat225.model_id).select().single();
check('Maintenance edits the note; editor + timestamp recorded',
  !noteErr && jordanNote.updated_by === jordan.uid, noteErr?.message);
const thermostat312 = (await jordan.c.from('assets').select('model_id').eq('room_id', room('312').id).eq('label', 'Wall thermostat').single()).data;
const { data: note312 } = await jordan.c.from('property_model_notes').select('settings')
  .eq('model_id', thermostat312.model_id).single();
check('Same-model asset in another room sees the edit',
  note312.settings.find((s) => s.name === 'Calibration').value === '74');

// --- Completion is single and final ----------------------------------------
const { data: done, error: doneErr } = await jordan.c.rpc('complete_work_order', {
  p_work_order_id: orderId, p_resolution: 'Calibration was off; reset from the settings note.',
});
check('Jordan completes the order', !doneErr && done.status === 'completed' && done.completed_by === jordan.uid, doneErr?.message);

const { data: retry } = await jordan.c.rpc('complete_work_order', { p_work_order_id: orderId, p_resolution: 'retry' });
const { data: competing } = await marcus.c.rpc('complete_work_order', { p_work_order_id: orderId, p_resolution: 'competing' });
check('Retry and competing completion keep the first result',
  [retry, competing].every((r) => r.completed_by === jordan.uid && r.completed_at === done.completed_at && r.resolution === done.resolution),
  JSON.stringify({ retry, competing }));
const { error: relink } = await marcus.c.rpc('link_work_order', {
  p_work_order_id: orderId, p_asset_id: thermostat225.id, p_task_type_id: tt('PTAC repair'),
});
check('A completed order cannot be re-linked', !!relink);

const { data: history } = await jordan.c.from('work_orders').select('id')
  .eq('asset_id', thermostat225.id).eq('status', 'completed');
check('Asset history for the 225 thermostat includes the new completion', history.some((h) => h.id === orderId));

// --- Jobs with no equipment --------------------------------------------------
const { data: towel } = await jordan.c.from('work_orders').select('id').eq('request_text', 'Towel bar in the bathroom is loose').single();
const { error: towelEarly } = await jordan.c.rpc('complete_work_order', { p_work_order_id: towel.id });
check('No-equipment job still needs a task type before completing', !!towelEarly);
const { data: towelLinked, error: towelLinkErr } = await jordan.c.rpc('link_work_order', {
  p_work_order_id: towel.id, p_task_type_id: tt('General repair'),
});
check('"No equipment" links with only a task type', !towelLinkErr && towelLinked.asset_id === null, towelLinkErr?.message);
const { data: towelDone, error: towelDoneErr } = await jordan.c.rpc('complete_work_order', { p_work_order_id: towel.id });
check('No-equipment job can be completed', !towelDoneErr && towelDone.status === 'completed', towelDoneErr?.message);

// --- Repeat work ------------------------------------------------------------
const { data: pm } = await jordan.c.from('work_orders').select('id').eq('source', 'scheduled').eq('status', 'open').single();
const { data: pmFirst } = await jordan.c.rpc('is_first_time', { p_work_order_id: pm.id });
check('AC filter change PM is a repeat for Jordan (not first-time)', pmFirst === false);

console.log(`\n${failures === 0 ? 'All checks passed.' : `${failures} check(s) failed.`}`);
console.log('This script changed data. Run `npm run db:reset` to restore the clean seed.');
process.exit(failures ? 1 : 0);

// Browser walkthrough of the presentation flow at phone width (390px).
// Usage: npm run db:reset && npm run dev, then in another terminal: npm run test:e2e
// Screenshots land in test-results/. Run npm run db:reset afterwards for a clean demo.
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';

const BASE = process.env.BASE_URL ?? 'http://localhost:5173';
const OUT = new URL('../test-results/', import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
const errors = [];
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
page.on('pageerror', (e) => errors.push(String(e)));

let step = 0;
const shot = async (name) => page.screenshot({ path: `${OUT}${String(++step).padStart(2, '0')}-${name}.png`, fullPage: true });
const ok = (msg) => console.log('PASS', msg);
const expectText = async (text, msg) => { await page.getByText(text).first().waitFor({ timeout: 15000 }); ok(msg ?? text); };
const switchTo = async (email) => {
  // On phones the user switcher lives in the slide-out menu.
  const menu = page.getByRole('button', { name: 'Open menu' });
  if (await menu.isVisible()) await menu.click();
  await page.getByLabel('Signed in as').selectOption(email);
  await page.waitForTimeout(1500);
};

try {
  // 1. Front desk creates the request
  await page.goto(BASE);
  await page.getByRole('button', { name: /Maya Ortiz/ }).click();
  await expectText('Guest requests sent to maintenance', 'Maya lands on To-Dos');
  await page.getByRole('link', { name: 'New request' }).click();
  await expectText('What did the guest say?', 'New request form opens from +');
  await page.getByLabel('Room').fill('225');
  await expectText('Room 225 · Floor 2', 'room confirmed');
  await page.getByLabel('What did the guest say?').fill("AC isn't working");
  await shot('frontdesk-form');
  await page.getByRole('button', { name: 'Send to maintenance' }).click();
  await expectText('Sent to maintenance');
  await shot('frontdesk-sent');

  // 2. Maintenance queue
  await switchTo('jordan@example.com');
  await expectText("AC isn't working", 'Jordan sees the new request on Home');
  await page.goto(`${BASE}/learn`);
  await expectText('equipment types here', 'Learn opens on the equipment library');
  await page.getByRole('tab', { name: /Your upcoming jobs/ }).click();
  await page.locator('.qcard', { hasText: 'New to you' }).first().waitFor(); ok('New to you shown before opening (Learn)');
  await shot('today');

  // 3. Work order: suggested equipment, link thermostat
  await page.getByText("AC isn't working").first().click();
  await expectText('Suggested from the request');
  await expectText('Last work in Room 225', 'room-level last work hint before confirming');
  await shot('picker');
  await page.locator('label.choice', { hasText: 'Wall thermostat' }).click();
  await page.getByRole('button', { name: 'Confirm equipment' }).click();
  await expectText('First time doing thermostat troubleshooting', 'first-time banner');
  await page.locator('.who__name', { hasText: 'Marcus Reed' }).waitFor(); ok("who's done this shows Marcus");
  await expectText('Min setpoint had reset to 72', 'resolution quote shown');
  await expectText('T6 Pro Programmable Thermostat — User Manual', 'official guide attached');
  await expectText('Blank screen? Check the 2 AA batteries', 'team notes shown on the job');
  await page.getByLabel('Add a team note').fill('Room 225 thermostat: hold the fan button 3s to reset the display.');
  await page.getByRole('button', { name: 'Add note' }).click();
  await expectText('hold the fan button 3s', 'team note added with author');
  await shot('workorder-first-time');
  const woUrl = page.url();

  // 4. Edit shared note in the registry, then return
  await page.getByRole('link', { name: 'Edit in Registry' }).click();
  await page.getByRole('button', { name: 'Edit' }).click();
  await expectText('Changes apply to every Resideo TH6320U2008', 'note scope shown in editor');
  await page.getByLabel('Setting 6 value').fill('74');
  await shot('note-edit');
  await page.getByRole('button', { name: 'Save for all units' }).click();
  await page.getByRole('button', { name: 'Edit' }).waitFor();
  ok('note saved');
  await page.goto(woUrl);
  await page.reload();
  const calib = await page.locator('.settings__row', { hasText: 'Calibration' }).first().innerText();
  if (!calib.includes('74')) throw new Error(`Calibration not updated on work order: ${calib}`);
  ok('work order shows edited note after refresh');

  // 5. Complete
  await page.getByLabel(/What fixed it/).fill('Calibration was off; reset from the hotel settings.');
  await page.getByRole('button', { name: 'Complete job' }).click();
  await expectText('Completed by Jordan Lee', 'completed state');
  await page.reload();
  await expectText('Completed by Jordan Lee', 'completion persists after refresh');
  await shot('workorder-completed');

  // 6. Asset history in the registry
  await page.getByRole('link', { name: 'Wall thermostat' }).click();
  await expectText('Service history');
  await expectText("AC isn't working", 'new completion appears in asset service history');
  await shot('asset-history');

  // 7. Same model in another room sees the edit
  await page.goto(`${BASE}/registry/rooms/312`);
  await page.getByRole('link', { name: /Wall thermostat/ }).click();
  const calib312 = await page.locator('.settings__row', { hasText: 'Calibration' }).first().innerText();
  if (!calib312.includes('74')) throw new Error('Room 312 thermostat did not get the edit');
  ok('Room 312 thermostat (same model) shows edited note');

  // 8. Scheduled PM is a repeat for Jordan
  await page.goto(`${BASE}/pm`);
  await page.getByText('Monthly AC filter change').first().click();
  await expectText('You’ve done this before', 'repeat banner on filter change');
  await expectText('Knock, announce', 'checklist steps');
  await expectText('Filters per unit', 'PTAC note preview on PM');
  await shot('pm-repeat');

  // 8b. Daily readings (stand-in for Lance's Readings)
  await page.goto(`${BASE}/readings`);
  await page.getByLabel('Boiler supply temp in °F').fill('141');
  await page.getByRole('button', { name: /Save 1 reading/ }).click();
  await page.locator('.reading', { hasText: 'Boiler supply temp' }).getByText('141').first().waitFor(); ok('reading saved');
  await shot('readings');

  // 9. Registry grid and Find manual on a T4 Pro (no guide yet)
  await page.goto(`${BASE}/registry`);
  await expectText('Floor 2', 'registry grid');
  await shot('registry');
  await page.goto(`${BASE}/registry/rooms/410`);
  await page.getByRole('link', { name: /Wall thermostat/ }).click();
  await page.getByRole('link', { name: 'Search manuals & videos' }).click();
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  await page.locator('#search').getByText(/isn’t connected|Manuals & PDFs|Search failed/).first().waitFor({ timeout: 60000 });
  ok('resource search responded');
  await shot('search');

  // 9b. A job with no equipment: one tap, then complete
  await page.goto(`${BASE}/todos`);
  await page.getByText('Towel bar in the bathroom is loose').click();
  await page.getByRole('button', { name: 'No equipment' }).click();
  await page.getByLabel('Task type').waitFor(); ok('No equipment: one tap to General repair');
  await page.getByRole('button', { name: 'Complete job' }).click();
  await expectText('Completed by Jordan Lee', 'no-equipment job completed');

  // 10. Front desk view is read-only
  await switchTo('maya@example.com');
  await page.goto(woUrl);
  await expectText('Completed by Jordan Lee', 'Maya can view the completed job');
  if (await page.getByRole('button', { name: 'Complete job' }).count()) throw new Error('Maya sees Complete');
  ok('Maya has no maintenance actions');
} catch (e) {
  console.log('FAIL', e.message);
  await shot('failure');
  process.exitCode = 1;
} finally {
  console.log(errors.length ? `Console errors:\n${errors.join('\n')}` : 'No console errors');
  await browser.close();
}

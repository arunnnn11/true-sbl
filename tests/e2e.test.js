/* End-to-end tests: real Chrome, phone viewport, served over HTTP. */
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { spawn } = require('child_process');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..');
const PORT = 8765;
const URL0 = 'http://127.0.0.1:' + PORT + '/index.html';
const FIX = path.join(__dirname, 'fixtures');
let server, browser;

const AI_REPLY = JSON.stringify({
  dish_summary: 'Rajma chawal with roti', cuisine_region: 'North Indian',
  items: [
    { name: 'Rajma', portion_desc: '1 katori', grams: 150, kcal: 220, protein_g: 9, carbs_g: 28, fat_g: 8, fiber_g: 7, cooking_fat_note: '1 tsp oil', confidence: 0.8 },
    { name: 'Steamed rice', portion_desc: '1 katori', grams: 150, kcal: 195, protein_g: 4, carbs_g: 43, fat_g: 0.4, fiber_g: 0.6, cooking_fat_note: '', confidence: 0.85 },
    { name: 'Roti with ghee', portion_desc: '2 medium', grams: 80, kcal: 240, protein_g: 6, carbs_g: 34, fat_g: 9, fiber_g: 5, cooking_fat_note: 'ghee brushed', confidence: 0.7 }
  ],
  hidden_fats_note: 'Ghee on rotis, oil in rajma tadka', assumptions: ['Steel katori of 150 ml'], follow_up_question: 'How many rotis did you eat?', error: ''
});

// A fake Claude viewer runtime: db + user + sample, persisted in sessionStorage so reloads keep it.
const FAKE_CLAUDE = `
(() => {
  const KEY = '__fakedb';
  const load = () => { try { return JSON.parse(sessionStorage.getItem(KEY) || '{}'); } catch (e) { return {}; } };
  const save = (m) => sessionStorage.setItem(KEY, JSON.stringify(m));
  window.__sampleCalls = [];
  const db = {
    collection(p) {
      return {
        async get() {
          const m = load();
          const docs = Object.keys(m).filter((k) => k.startsWith(p + '/')).map((k) => ({ id: k.slice(p.length + 1), exists: true, data: () => m[k] }));
          return { docs, size: docs.length, empty: !docs.length };
        },
        doc(id) { return { async set(body) { const m = load(); m[p + '/' + id] = body; save(m); window.__dbWrites = (window.__dbWrites || 0) + 1; } }; }
      };
    }
  };
  const user = { async id() { return 'u_test'; } };
  const sample = async (prompt, opts) => {
    window.__sampleCalls.push({ prompt, images: (opts.images || []).length, types: (opts.images || []).map((b) => b.type), model: opts.model });
    await new Promise((r) => setTimeout(r, 150));
    if (window.__sampleFail) throw { code: window.__sampleFail, message: 'x' };
    return { text: window.__sampleReply, truncated: false };
  };
  sample.limits = async () => ({ maxPromptBytes: 262144, images: { maxCount: 5, maxInputBytes: 20e6, mediaTypes: ['image/jpeg', 'image/png'] } });
  window.claude = { use: async (n) => ({ db, user, sample }[n] || null) };
})();`;

async function newPage(opts) {
  opts = opts || {};
  const ctx = await browser.newContext({ viewport: { width: opts.width || 390, height: 844 }, deviceScaleFactor: 1, hasTouch: true, colorScheme: opts.dark ? 'dark' : 'light' });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/fonts\.(googleapis|gstatic)|ERR_|Failed to load resource/.test(m.text())) errors.push('console: ' + m.text()); });
  if (opts.claude) await ctx.addInitScript({ content: FAKE_CLAUDE + ';window.__sampleReply=' + JSON.stringify(AI_REPLY) + ';' });
  // Block external fonts so tests are hermetic.
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  await page.goto(URL0 + (opts.hash || ''));
  await page.waitForSelector('#tabs a');
  return { ctx, page, errors };
}
const text = (page, sel) => page.locator(sel).first().innerText();
async function noOverflow(page) {
  const o = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  assert.ok(o <= 1, 'horizontal overflow of ' + o + 'px');
}
async function tab(page, v) {
  await page.click('#tabs a[href="#' + v + '"]');
  await page.waitForFunction((h) => document.querySelector('#tabs a[aria-current=page]') && document.querySelector('#tabs a[aria-current=page]').getAttribute('href') === h, '#' + v);
}
async function confirmOk(page) { await page.click('#confirm-ok'); }

test.before(async () => {
  server = spawn('python3', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore' });
  await new Promise((r) => setTimeout(r, 800));
  browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
});
test.after(async () => { if (browser) await browser.close(); if (server) server.kill(); });

test('home loads cleanly on a phone and every tab renders without overflow', async () => {
  const { ctx, page, errors } = await newPage({ width: 360 });
  assert.match(await text(page, 'h1'), /bench|chest/i);
  assert.match(await text(page, 'main'), /Sub5/);
  for (const v of ['lift', 'cardio', 'fuel', 'progress', 'home']) {
    await page.click('#tabs a[href="#' + v + '"]');
    await page.waitForTimeout(80);
    assert.equal(await page.locator('#tabs a[aria-current=page]').getAttribute('href'), '#' + v);
    await noOverflow(page);
  }
  await page.click('#settings-btn');
  await page.waitForSelector('.modal');
  await noOverflow(page);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('full workout: log sets, rest timer, pause freezes timer, survives reload, finish, PRs', async () => {
  const { ctx, page, errors } = await newPage({ hash: '#lift' });
  await page.click('[data-act="start-routine"][data-id="sbl-upper-a"]');
  await page.waitForSelector('.wk-head');
  assert.equal(await page.locator('.ex-card').count(), 6);
  assert.match(await text(page, '.ex-card h3'), /Machine Chest Press/);
  // first set
  const w = page.locator('.ex-card').first().locator('input[data-sf="weight"]').first();
  const r = page.locator('.ex-card').first().locator('input[data-sf="reps"]').first();
  await w.fill('60'); await r.fill('8');
  await page.locator('.ex-card').first().locator('[data-act="set-done"]').first().click();
  await page.waitForSelector('.rest');
  assert.equal(await page.locator('.ex-card').first().locator('tr.done').count(), 1);
  // tick without reps on a set with no history => blocked
  await page.locator('.ex-card').nth(1).locator('[data-act="set-done"]').first().click();
  assert.match(await text(page, '#toast'), /reps/i);
  assert.equal(await page.locator('.ex-card').nth(1).locator('tr.done').count(), 0);
  // pause
  await page.waitForTimeout(1100);
  await page.click('[data-act="pause-workout"]');
  await page.waitForSelector('.paused-note');
  const c1 = await text(page, '.wk-stats [data-clock="workout"]');
  const r1 = await text(page, '[data-clock="rest"]');
  await page.waitForTimeout(2200);
  assert.equal(await text(page, '.wk-stats [data-clock="workout"]'), c1, 'workout clock frozen while paused');
  assert.equal(await text(page, '[data-clock="rest"]'), r1, 'rest timer frozen while paused');
  // reload while paused keeps state
  await page.reload();
  await page.waitForSelector('.paused-note');
  assert.equal(await text(page, '.wk-stats [data-clock="workout"]'), c1);
  assert.equal(await page.locator('.ex-card').first().locator('tr.done').count(), 1);
  assert.equal(await page.locator('.ex-card').first().locator('input[data-sf="weight"]').first().inputValue(), '60');
  // resume, clock moves again
  await page.click('[data-act="resume-workout"]');
  await page.waitForTimeout(2200);
  assert.notEqual(await text(page, '.wk-stats [data-clock="workout"]'), c1);
  // skip rest, add set, toggle warm-up, delete a set
  await page.click('[data-act="rest-skip"]');
  assert.equal(await page.locator('.rest').count(), 0);
  const card0 = page.locator('.ex-card').first();
  await card0.locator('[data-act="set-add"]').click();
  assert.equal(await card0.locator('tbody tr').count(), 4);
  await card0.locator('.setno').first().click();
  await page.click('.modal [data-act="set-type"]');
  await page.waitForSelector('.modal-wrap', { state: 'detached' });
  assert.equal(await card0.locator('.setno').first().innerText(), 'W');
  assert.equal(await card0.locator('.setno').nth(1).innerText(), '1', 'work set numbering skips warm-ups');
  await card0.locator('.setno').first().click();
  await page.click('.modal [data-act="set-type"]');
  await card0.locator('.setno').last().click();
  await page.click('.modal [data-act="set-del"]');
  assert.equal(await card0.locator('tbody tr').count(), 3);
  // add an exercise via picker with search + SBL filter
  await page.click('[data-act="open-picker"][data-mode="active"]');
  await page.fill('[data-pk="q"]', 'neck ext');
  await page.waitForTimeout(50);
  assert.equal(await page.locator('#pk-list li').count(), 1);
  await page.click('#pk-list [data-act="pick-ex"]');
  assert.equal(await page.locator('.ex-card').count(), 7);
  assert.match(await page.locator('.ex-card').last().locator('h3').innerText(), /Neck Extension/);
  // move last exercise up
  await page.locator('.ex-card').last().locator('[data-act="ex-menu"]').click();
  await page.click('.modal [data-act="ex-up"]');
  assert.match(await page.locator('.ex-card').nth(5).locator('h3').innerText(), /Neck Extension/);
  // remove it
  await page.locator('.ex-card').nth(5).locator('[data-act="ex-menu"]').click();
  await page.click('.modal [data-act="ex-remove"]');
  assert.equal(await page.locator('.ex-card').count(), 6);
  // second set of first exercise: weight is prefilled? (no history yet) fill and tick
  await card0.locator('input[data-sf="weight"]').nth(1).fill('62.5');
  await card0.locator('input[data-sf="reps"]').nth(1).fill('6');
  await card0.locator('.setno').nth(1).click();
  await page.click('.modal [data-act="set-rir"][data-v="1"]');
  assert.match(await card0.locator('.setno').nth(1).innerText(), /@1/);
  // rest chip, note chip, live stats in the header
  await card0.locator('[data-act="ex-rest"]').click();
  await page.click('.modal [data-act="ex-rest-set"][data-v="120"]');
  assert.match(await card0.locator('[data-act="ex-rest"]').innerText(), /Rest: 2:00/);
  assert.equal(await card0.locator('input.ex-note').count(), 0);
  await card0.locator('[data-act="ex-note"]').click();
  await card0.locator('input.ex-note').fill('seat 4');
  await card0.locator('[data-act="ex-note"]').click();
  assert.equal(await card0.locator('input.ex-note').count(), 1, 'note with text stays visible');
  assert.equal(await text(page, '[data-wk="sets"]'), '1');
  await card0.locator('[data-act="set-done"]').nth(1).click();
  // finish: confirm unfinished sets
  await page.click('[data-act="finish-workout"]');
  await page.waitForSelector('#confirm-ok');
  assert.match(await text(page, '.modal'), /not ticked/);
  await confirmOk(page);
  await page.waitForSelector('.modal:has-text("Session locked in")');
  assert.match(await text(page, '.modal'), /Machine Chest Press\s*Ranked up to \w+/);
  assert.match(await text(page, '.modal'), /855 kg/, 'volume = 60*8 + 62.5*6');
  await ctx.close();
  assert.deepEqual(errors, []);
});

test('PRs are detected on the next session and history, details, repeat and delete work', async () => {
  const { ctx, page, errors } = await newPage({ hash: '#lift' });
  async function session(weight, reps) {
    await page.click('[data-act="start-routine"][data-id="sbl-lower-a"]');
    await page.waitForSelector('.wk-head');
    const card = page.locator('.ex-card').first();
    await card.locator('input[data-sf="weight"]').first().fill(String(weight));
    await card.locator('input[data-sf="reps"]').first().fill(String(reps));
    await card.locator('[data-act="set-done"]').first().click();
    await page.click('[data-act="finish-workout"]');
    await confirmOk(page);
    await page.waitForSelector('.modal:has-text("Session locked in")');
    const t = await text(page, '.modal');
    await page.click('.modal [data-act="close-modal"]:has-text("Done")');
    return t;
  }
  const first = await session(100, 6);
  assert.doesNotMatch(first, /PR/);
  // previous column shows last time
  await page.click('[data-act="start-routine"][data-id="sbl-lower-a"]');
  assert.equal(await page.locator('.ex-card').first().locator('.prev').first().innerText(), '100 x 6');
  assert.equal(await page.locator('.ex-card').first().locator('input[data-sf="weight"]').first().inputValue(), '100', 'weight prefilled from last time');
  assert.equal(await page.locator('.ex-card').first().locator('input[data-sf="reps"]').first().getAttribute('placeholder'), '6');
  // tick with empty reps uses previous reps
  await page.locator('.ex-card').first().locator('[data-act="set-done"]').first().click();
  assert.equal(await page.locator('.ex-card').first().locator('input[data-sf="reps"]').first().inputValue(), '6');
  await page.click('[data-act="discard-workout"]');
  await confirmOk(page);
  await page.waitForSelector('[data-act="start-routine"]');
  const second = await session(110, 6);
  assert.match(second, /2 PRs/);
  assert.match(second, /Hack Squat/);
  // history
  await tab(page, 'progress');
  assert.equal(await page.locator('[data-act="view-workout"]').count(), 2);
  assert.match(await text(page, 'main'), /2 PRs/);
  await page.locator('[data-act="view-workout"]').first().click();
  assert.match(await text(page, '.modal'), /110 kg x 6 reps/);
  await page.click('.modal [data-act="del-workout"]');
  await confirmOk(page);
  assert.equal(await page.locator('[data-act="view-workout"]').count(), 1);
  // exercises tab with chart
  await page.click('[data-act="prog-tab"][data-v="exercises"]');
  await page.waitForSelector('[data-chart="ex"] svg');
  assert.match(await text(page, 'main'), /Personal records/i);
  // repeat
  await page.click('[data-act="prog-tab"][data-v="history"]');
  await page.locator('[data-act="repeat-workout"]').first().click();
  await page.waitForSelector('.wk-head');
  assert.equal(await page.locator('.ex-card').count(), 1);
  // starting another while one runs asks first
  await tab(page, 'home');
  assert.match(await text(page, '.banner'), /in progress/);
  await ctx.close();
  assert.deepEqual(errors, []);
});

test('finishing with no ticked sets offers discard; save-as-routine and routine editor CRUD', async () => {
  const { ctx, page, errors } = await newPage({ hash: '#lift' });
  await page.click('[data-act="start-empty"]');
  await page.click('[data-act="finish-workout"]');
  assert.match(await text(page, '.modal'), /No sets completed/);
  await confirmOk(page);
  await page.waitForSelector('[data-act="new-routine"]');
  // create routine
  await page.click('[data-act="new-routine"]');
  await page.fill('[data-rn="name"]', 'Jawline Day');
  await page.click('.modal [data-act="routine-save"]');
  assert.match(await text(page, '#toast'), /exercise/);
  await page.click('.modal [data-act="open-picker"]');
  await page.fill('[data-pk="q"]', 'neck flex');
  await page.click('#pk-list [data-act="pick-ex"]');
  assert.equal(await page.locator('[data-rn="name"]').inputValue(), 'Jawline Day', 'name kept across picker');
  await page.click('.modal [data-act="open-picker"]');
  await page.click('.modal [data-act="close-modal"]');
  await page.waitForSelector('[data-rn="name"]');
  await page.fill('[data-re="sets"]', '4');
  await page.fill('[data-re="reps"]', '10-15');
  await page.click('.modal [data-act="routine-save"]');
  await page.waitForSelector('h3:has-text("Jawline Day")');
  // custom exercise from library
  await page.click('[data-act="open-library"]');
  await page.click('[data-act="custom-ex"]');
  await page.fill('#cx-name', 'Mewing Hold');
  await page.click('[data-act="cx-save"]');
  await page.fill('[data-pk="q"]', 'mewing');
  assert.equal(await page.locator('#pk-list li').count(), 1);
  await page.click('.modal [data-act="close-modal"]');
  // edit + delete routine
  const card = page.locator('section.card:has(h3:has-text("Jawline Day"))');
  assert.match(await card.innerText(), /1 exercises, 4 sets/);
  await card.locator('[data-act="edit-routine"]').click();
  await page.click('.modal [data-act="routine-delete"]');
  await confirmOk(page);
  assert.equal(await page.locator('h3:has-text("Jawline Day")').count(), 0);
  assert.equal(await page.locator('[data-act="start-routine"]').count(), 6);
  await ctx.close();
  assert.deepEqual(errors, []);
});

test('cardio: live session pauses, finish fills duration, distance drives calories and pace; edit and delete', async () => {
  const { ctx, page, errors } = await newPage({ hash: '#cardio' });
  await page.selectOption('#cardio-type', 'run');
  await page.click('[data-act="cardio-start"]');
  await page.waitForTimeout(1300);
  await page.click('[data-act="cardio-pause"]');
  const c = await text(page, '[data-clock="cardio"]');
  await page.waitForTimeout(1500);
  assert.equal(await text(page, '[data-clock="cardio"]'), c);
  await tab(page, 'home');
  assert.match(await text(page, 'main'), /Run \(paused\)/);
  await tab(page, 'cardio');
  await page.click('[data-act="cardio-resume"]');
  await page.click('[data-act="cardio-finish"]');
  await page.waitForSelector('#cf-dur');
  assert.match(await page.inputValue('#cf-dur'), /^0:00:0[1-3]$/);
  await page.fill('#cf-dur', '30:00');
  await page.fill('#cf-dist', '5');
  await page.waitForTimeout(50);
  assert.equal(await page.inputValue('#cf-kcal'), String(Math.round(11 * 70 * 0.5)));
  assert.match(await text(page, '#cf-pace'), /Pace 6:00 per km, speed 10 km\/h/);
  await page.click('[data-act="cardio-save"]');
  assert.equal(await page.locator('[data-clock="cardio"]').count(), 0, 'live session cleared after save');
  assert.match(await text(page, 'main'), /30m · 5 km · 6:00 \/km · 385 kcal/);
  // manual log with bad duration
  await page.click('[data-act="cardio-log"]');
  await page.selectOption('#cf-type', 'hiit');
  await page.fill('#cf-dur', 'abc');
  await page.click('[data-act="cardio-save"]');
  assert.match(await text(page, '#toast'), /duration/i);
  await page.fill('#cf-dur', '20');
  await page.fill('#cf-kcal', '300');
  assert.equal(await page.isChecked('#cf-auto'), false, 'typing calories turns off auto');
  await page.click('[data-act="cardio-save"]');
  assert.equal(await page.locator('[data-act="cardio-edit"]').count(), 2);
  assert.match(await text(page, 'main'), /300 kcal/);
  // edit then delete
  await page.locator('li:has-text("HIIT") [data-act="cardio-edit"]').click();
  await page.fill('#cf-notes', 'Finisher');
  await page.click('[data-act="cardio-save"]');
  assert.match(await text(page, 'main'), /Finisher/);
  await page.locator('li:has-text("HIIT") [data-act="cardio-edit"]').click();
  await page.click('.modal [data-act="cardio-del"]');
  await confirmOk(page);
  assert.equal(await page.locator('[data-act="cardio-edit"]').count(), 1);
  // miles
  await page.click('#settings-btn');
  await page.click('[data-act="set-dist"][data-v="mi"]');
  await page.click('.modal [data-act="close-modal"]');
  assert.match(await text(page, 'main'), /3\.11 mi/);
  await ctx.close();
  assert.deepEqual(errors, []);
});

test('fuel: quick add Indian foods with portion multiplier, manual item, edit, delete, day navigation', async () => {
  const { ctx, page, errors } = await newPage({ hash: '#fuel' });
  await page.click('[data-act="open-quick"]');
  await page.fill('#ed-q', 'phulka');
  await page.click('#ed-foods [data-act="add-food"]');
  await page.click('[data-act="mult"][data-d="0.25"]');
  await page.click('[data-act="mult"][data-d="0.25"]');
  await page.click('[data-act="mult"][data-d="0.25"]');
  await page.click('[data-act="mult"][data-d="0.25"]'); // 2x
  assert.equal(await text(page, '[data-mult="0"]'), '2x');
  await page.click('summary:has-text("Indian food list")').catch(() => {});
  await page.fill('#ed-q', 'dal tadka');
  await page.click('#ed-foods [data-act="add-food"]');
  await page.click('[data-act="item-manual"]');
  await page.locator('[data-ef="name"]').last().fill('Achaar');
  await page.locator('[data-ef="kcal"]').last().fill('30');
  await page.locator('[data-ef="fat"]').last().fill('3');
  assert.equal(await text(page, '#ed-total'), '370 kcal · P 14 · C 54 · F 10');
  await page.selectOption('#ed-meal', 'lunch');
  await page.click('[data-act="food-save"]');
  assert.match(await text(page, 'main'), /370 \/ 2200/);
  // edit: delete an item
  await page.click('[data-act="food-edit"]');
  await page.locator('[data-act="item-del"]').last().click();
  await page.click('[data-act="food-save"]');
  assert.match(await text(page, 'main'), /340 \/ 2200/);
  // previous day is empty, next is disabled on today
  assert.equal(await page.locator('[data-act="day-next"]').isDisabled(), true);
  await page.click('[data-act="day-prev"]');
  assert.match(await text(page, 'main h2'), /Yesterday/);
  assert.match(await text(page, 'main'), /0 \/ 2200/);
  await page.click('[data-act="day-next"]');
  // home reflects totals
  await tab(page, 'home');
  assert.match(await text(page, '.ring'), /1860/);
  await tab(page, 'fuel');
  await page.click('[data-act="food-edit"]');
  await page.click('.modal [data-act="food-del"]');
  await confirmOk(page);
  assert.match(await text(page, 'main'), /0 \/ 2200/);
  await ctx.close();
  assert.deepEqual(errors, []);
});

test('AI scan inside Claude: photo -> estimate -> correct -> save, and data syncs to the per-user database', async () => {
  const { ctx, page, errors } = await newPage({ hash: '#fuel', claude: true });
  await page.waitForFunction(() => document.querySelector('#sync').textContent === 'Saved to your account');
  await page.click('[data-act="open-scan"]');
  assert.equal(await page.locator('#scan-go').isDisabled(), false);
  await page.setInputFiles('#scan-photo', path.join(FIX, 'thali.jpg'));
  assert.match(await text(page, '#scan-picked'), /1 photo ready/);
  await page.selectOption('#scan-style', 'restaurant');
  await page.fill('#scan-note', 'ate 2 rotis');
  await page.click('#scan-go');
  await page.waitForSelector('.modal:has-text("Check the estimate")');
  const call = await page.evaluate(() => window.__sampleCalls[0]);
  assert.equal(call.images, 1);
  assert.deepEqual(call.types, ['image/jpeg']);
  assert.equal(call.model, 'claude-opus-5-5');
  assert.match(call.prompt, /restaurant/);
  assert.match(call.prompt, /ate 2 rotis/);
  assert.equal(await page.locator('.item-ed').count(), 3);
  assert.equal(await text(page, '#ed-total'), '655 kcal · P 19 · C 105 · F 17');
  assert.match(await text(page, '.modal'), /Ghee on rotis/);
  // correct: rice was half
  await page.locator('[data-act="mult"][data-i="1"][data-d="-0.25"]').click();
  await page.locator('[data-act="mult"][data-i="1"][data-d="-0.25"]').click();
  await page.locator('[data-ef="kcal"][data-i="0"]').fill('250');
  assert.equal(await text(page, '#ed-total'), '588 kcal · P 17 · C 84 · F 17');
  await page.click('[data-act="food-save"]');
  assert.match(await text(page, 'main'), /588 \/ 2200/);
  assert.match(await text(page, 'main'), /Rajma chawal with roti/);
  // sync happens after a short debounce
  await page.waitForFunction(() => (window.__dbWrites || 0) > 0, null, { timeout: 5000 });
  await page.waitForTimeout(1200);
  const keys = await page.evaluate(() => Object.keys(JSON.parse(sessionStorage.getItem('__fakedb'))));
  assert.ok(keys.includes('data/users/u_test/core'));
  assert.ok(keys.some((k) => /data\/users\/u_test\/f-\d{4}-\d{2}/.test(k)));
  // wipe local storage: the app restores from the database
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.waitForFunction(() => /588 \/ 2200/.test(document.querySelector('main').innerText), null, { timeout: 5000 });
  await ctx.close();
  assert.deepEqual(errors, []);
});

test('AI scan from a video samples frames; failures show a clear message; re-estimate uses the answer', async () => {
  const { ctx, page, errors } = await newPage({ hash: '#fuel', claude: true });
  await page.waitForFunction(() => document.querySelector('#sync').textContent === 'Saved to your account');
  await page.click('[data-act="open-scan"]');
  await page.setInputFiles('#scan-video', path.join(FIX, 'meal.mp4'));
  assert.match(await text(page, '#scan-picked'), /up to 5 frames/);
  await page.click('#scan-go');
  await page.waitForSelector('.modal:has-text("Check the estimate")', { timeout: 20000 });
  const call = await page.evaluate(() => window.__sampleCalls[0]);
  assert.equal(call.images, 5, 'video sampled into as many frames as allowed');
  assert.match(call.prompt, /5 frames sampled in order from one short video/);
  assert.match(call.prompt, /SAME meal/);
  // follow-up question flow
  await page.fill('#ai-answer', '3 rotis');
  await page.click('[data-act="rescan"]');
  await page.waitForFunction(() => window.__sampleCalls.length === 2);
  await page.waitForSelector('.modal:has-text("Check the estimate")');
  const call2 = await page.evaluate(() => window.__sampleCalls[1]);
  assert.match(call2.prompt, /How many rotis did you eat\?': 3 rotis/);
  assert.equal(call2.images, 5);
  await page.click('.modal [data-act="close-modal"]');
  // webm too
  await page.click('[data-act="open-scan"]');
  await page.setInputFiles('#scan-video', path.join(FIX, 'meal.webm'));
  await page.evaluate(() => { window.__sampleFail = 'rate_limited'; });
  await page.click('#scan-go');
  await page.waitForFunction(() => /Too many scans/.test(document.querySelector('#scan-status').innerText), null, { timeout: 20000 });
  assert.equal(await page.locator('#scan-go').isDisabled(), false, 'can retry');
  // invalid reply
  await page.evaluate(() => { window.__sampleFail = null; window.__sampleReply = 'Sorry, cannot see food.'; });
  await page.click('#scan-go');
  await page.waitForFunction(() => /not valid JSON/.test(document.querySelector('#scan-status').innerText), null, { timeout: 20000 });
  // no-food reply
  await page.evaluate(() => { window.__sampleReply = JSON.stringify({ items: [], error: 'No food in the picture' }); });
  await page.click('#scan-go');
  await page.waitForFunction(() => /No food in the picture/.test(document.querySelector('#scan-status').innerText), null, { timeout: 20000 });
  // scanning with nothing picked
  await page.click('.modal [data-act="close-modal"]');
  await page.click('[data-act="open-scan"]');
  await page.click('#scan-go');
  assert.match(await text(page, '#scan-status'), /Pick a photo/);
  await ctx.close();
  assert.deepEqual(errors, []);
});

test('standalone mode: scan needs a key; with a key it calls the Claude API correctly', async () => {
  const { ctx, page, errors } = await newPage({ hash: '#fuel' });
  await page.click('[data-act="open-scan"]');
  assert.match(await text(page, '.modal'), /add your Claude API key in Settings/);
  assert.equal(await page.locator('#scan-go').isDisabled(), true);
  await page.click('.modal [data-act="close-modal"]');
  await page.click('#settings-btn');
  await page.fill('#st-key', 'sk-ant-test-123');
  await page.click('[data-act="save-settings"]');
  let captured = null;
  await ctx.route('https://api.anthropic.com/v1/messages', async (route) => {
    captured = { headers: route.request().headers(), body: JSON.parse(route.request().postData()) };
    await route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' },
      body: JSON.stringify({ stop_reason: 'end_turn', content: [{ type: 'thinking', thinking: '' }, { type: 'text', text: AI_REPLY }] }) });
  });
  await page.click('[data-act="open-scan"]');
  await page.setInputFiles('#scan-photo', [path.join(FIX, 'thali.jpg'), path.join(FIX, 'thali.jpg')]);
  await page.click('#scan-go');
  await page.waitForSelector('.modal:has-text("Check the estimate")');
  assert.equal(captured.headers['x-api-key'], 'sk-ant-test-123');
  assert.equal(captured.headers['anthropic-version'], '2026-10-21');
  assert.equal(captured.headers['anthropic-dangerous-direct-browser-access'], 'true');
  assert.equal(captured.body.model, 'claude-opus-5-5');
  assert.deepEqual(captured.body.thinking, { type: 'adaptive' });
  assert.equal(captured.body.temperature, undefined);
  const content = captured.body.messages[0].content;
  assert.equal(content.filter((c) => c.type === 'image').length, 2);
  assert.equal(content[0].source.media_type, 'image/jpeg');
  assert.ok(content[0].source.data.length > 1000);
  assert.equal(content[content.length - 1].type, 'text');
  // bad key
  await page.click('.modal [data-act="close-modal"]');
  await ctx.unroute('https://api.anthropic.com/v1/messages');
  await ctx.route('https://api.anthropic.com/v1/messages', (route) => route.fulfill({ status: 401, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '{"type":"error","error":{"type":"authentication_error","message":"invalid x-api-key"}}' }));
  await page.click('[data-act="open-scan"]');
  await page.setInputFiles('#scan-photo', path.join(FIX, 'thali.jpg'));
  await page.click('#scan-go');
  await page.waitForFunction(() => /API key was rejected/.test(document.querySelector('#scan-status').innerText));
  // key is never in the export
  await page.click('.modal [data-act="close-modal"]');
  await page.click('#settings-btn');
  await page.click('[data-act="export"]');
  assert.doesNotMatch(await page.inputValue('#ex-json'), /sk-ant/);
  await ctx.close();
  assert.deepEqual(errors, []);
});

test('settings: lb units convert everywhere, target calculator, import/export, restore and reset', async () => {
  const { ctx, page, errors } = await newPage({ hash: '#lift' });
  await page.click('[data-act="start-routine"][data-id="sbl-full-body"]');
  const card = page.locator('.ex-card').first();
  await card.locator('input[data-sf="weight"]').first().fill('100');
  await card.locator('input[data-sf="reps"]').first().fill('5');
  await card.locator('[data-act="set-done"]').first().click();
  await page.click('#settings-btn');
  await page.click('[data-act="set-unit"][data-v="lb"]');
  await page.click('.modal [data-act="close-modal"]');
  assert.equal(await page.locator('.ex-card').first().locator('input[data-sf="weight"]').first().inputValue(), '220.5');
  assert.match(await text(page, '.sets thead'), /lb/i);
  // calculator
  await page.click('#settings-btn');
  await page.click('summary:has-text("Calculate")');
  await page.selectOption('#pf-goal', 'cut');
  await page.click('[data-act="calc-targets"]');
  assert.match(await text(page, '#calc-out'), /Maintenance is about \d+ kcal/);
  const kcal = await page.inputValue('#tg-kcal');
  await page.click('[data-act="save-settings"]');
  await tab(page, 'fuel');
  assert.match(await text(page, 'main'), new RegExp('0 / ' + kcal));
  // export then reset then import restores
  await page.click('#settings-btn');
  await page.click('[data-act="export"]');
  const json = await page.inputValue('#ex-json');
  assert.ok(JSON.parse(json).active, 'active workout included');
  await page.click('.modal [data-act="close-modal"]');
  await page.click('#settings-btn');
  await page.click('[data-act="reset-all"]');
  await confirmOk(page);
  await page.waitForFunction(() => /Sub5/.test(document.querySelector('main').innerText));
  assert.equal(await page.locator('.banner').count(), 0);
  await page.click('#settings-btn');
  await page.click('[data-act="import"]');
  await page.fill('#im-json', '{bad');
  await page.click('[data-act="do-import"]');
  assert.match(await text(page, '#im-err'), /not valid JSON/);
  await page.fill('#im-json', '{"hello":1}');
  await page.click('[data-act="do-import"]');
  assert.match(await text(page, '#im-err'), /does not look like/);
  await page.fill('#im-json', json);
  await page.click('[data-act="do-import"]');
  await confirmOk(page);
  await tab(page, 'lift');
  assert.equal(await page.locator('.ex-card').first().locator('input[data-sf="weight"]').first().inputValue(), '220.5');
  // delete routines then restore
  await page.click('[data-act="discard-workout"]');
  await confirmOk(page);
  await page.locator('[data-act="edit-routine"]').first().click();
  await page.click('.modal [data-act="routine-delete"]');
  await confirmOk(page);
  assert.equal(await page.locator('[data-act="start-routine"]').count(), 5);
  await page.click('#settings-btn');
  await page.click('[data-act="restore-routines"]');
  await confirmOk(page);
  assert.equal(await page.locator('[data-act="start-routine"]').count(), 6);
  await ctx.close();
  assert.deepEqual(errors, []);
});

test('body weight log feeds cardio estimates; dark mode and 320px width render', async () => {
  const { ctx, page, errors } = await newPage({ hash: '#progress', dark: true, width: 320 });
  await page.click('[data-act="prog-tab"][data-v="body"]');
  await page.fill('#bw-input', '10');
  await page.click('[data-act="bw-add"]');
  assert.match(await text(page, '#toast'), /realistic/);
  await page.fill('#bw-input', '80');
  await page.press('#bw-input', 'Enter');
  await page.fill('#bw-input', '79');
  await page.click('[data-act="bw-add"]');
  await page.waitForSelector('[data-chart="bw"] svg path');
  assert.equal(await page.locator('[data-act="bw-del"]').count(), 2);
  await noOverflow(page);
  await tab(page, 'cardio');
  await page.click('[data-act="cardio-log"]');
  await page.fill('#cf-dur', '60');
  assert.equal(await page.inputValue('#cf-kcal'), String(Math.round(9.8 * 79)));
  await page.click('.modal [data-act="close-modal"]');
  const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  assert.equal(bg, 'rgb(0, 0, 0)');
  for (const v of ['home', 'lift', 'fuel']) { await page.click('#tabs a[href="#' + v + '"]'); await noOverflow(page); }
  await tab(page, 'lift');
  await page.click('[data-act="start-empty"]');
  await page.click('[data-act="open-picker"][data-mode="active"]');
  await page.click('#pk-list [data-act="pick-ex"]');
  await noOverflow(page);
  await page.screenshot({ path: path.join(__dirname, 'shots', 'dark-320-workout.png'), fullPage: false });
  await ctx.close();
  assert.deepEqual(errors, []);
});

test('installed PWA works fully offline after the first visit', async () => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'allow' });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(URL0 + '#home');
  await page.waitForFunction(async () => { const r = await navigator.serviceWorker.ready; return !!r.active; });
  await page.reload();
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await page.waitForTimeout(500);
  await ctx.setOffline(true);
  await page.reload();
  await page.waitForSelector('#tabs a');
  assert.match(await text(page, '#sync'), /Offline/);
  // log a workout offline
  await tab(page, 'lift');
  await page.click('[data-act="start-routine"][data-id="sbl-upper-a"]');
  const card = page.locator('.ex-card').first();
  await card.locator('input[data-sf="weight"]').first().fill('50');
  await card.locator('input[data-sf="reps"]').first().fill('8');
  await card.locator('[data-act="set-done"]').first().click();
  await page.click('[data-act="finish-workout"]');
  await confirmOk(page);
  await page.waitForSelector('.modal:has-text("Session locked in")');
  await page.click('.modal [data-act="close-modal"]:has-text("Done")');
  // AI scan explains it needs internet
  await tab(page, 'fuel');
  await page.click('[data-act="open-scan"]');
  assert.match(await text(page, '.modal'), /You are offline/);
  await page.click('.modal [data-act="close-modal"]');
  // quick add works offline
  await page.click('[data-act="open-quick"]');
  await page.fill('#ed-q', 'idli');
  await page.click('#ed-foods [data-act="add-food"]');
  await page.click('[data-act="food-save"]');
  assert.match(await text(page, 'main'), /58 \/ 2200/);
  // cold start offline in a fresh tab still has the data
  const p2 = await ctx.newPage();
  await p2.goto(URL0 + '#progress');
  await p2.waitForSelector('[data-act="view-workout"]');
  assert.equal(await p2.locator('[data-act="view-workout"]').count(), 1);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('bench press drives the rank: bench day, rank up, bench PR, ladder', async () => {
  const { ctx, page, errors } = await newPage({ hash: '#home' });
  assert.match(await text(page, '.lede'), /Sub5.*what do you bench/i);
  assert.match(await text(page, 'main'), /Bench unranked/);
  await tab(page, 'lift');
  assert.match(await text(page, 'section.card h3'), /SBL Bench Day/);
  async function bench(weight, reps) {
    await page.click('[data-act="start-routine"][data-id="sbl-bench-day"]');
    await page.waitForSelector('.wk-head');
    const card = page.locator('.ex-card').first();
    assert.match(await card.locator('h3').innerText(), /Barbell Bench Press/);
    await card.locator('input[data-sf="weight"]').first().fill(String(weight));
    await card.locator('input[data-sf="reps"]').first().fill(String(reps));
    await card.locator('[data-act="set-done"]').first().click();
    await page.click('[data-act="finish-workout"]');
    await confirmOk(page);
    await page.waitForSelector('.modal:has-text("Session locked in")');
    const t = await text(page, '.modal');
    await page.click('.modal [data-act="close-modal"]:has-text("Done")');
    return t;
  }
  const t1 = await bench(60, 5); // e1RM 70
  assert.match(t1, /RANKED UP: MTN/);
  const t2 = await bench(65, 4); // e1RM 73.7, PR but same rank
  assert.match(t2, /NEW BENCH PR: 73\.7 kg e1RM/);
  assert.doesNotMatch(t2, /RANKED UP/);
  const t3 = await bench(90, 4); // e1RM 102 -> Chadlite
  assert.match(t3, /RANKED UP: Chadlite/);
  await tab(page, 'home');
  assert.match(await text(page, '.lede'), /Chadlite.*Bench 102 kg e1RM \(1\.46x body weight\).*18 kg more to Chad at 120 kg/);
  await tab(page, 'progress');
  assert.match(await text(page, 'main'), /Bench press rank/);
  assert.match(await page.locator('.rank-path svg').first().getAttribute('aria-label'), /you are Chadlite, next is Chad at 120 kg/);
  assert.equal(await page.locator('.rank-path .rp-node.you').count(), 1);
  // every exercise has its own rank
  await page.click('[data-act="prog-tab"][data-v="exercises"]');
  await page.selectOption('[data-act-change="chart-ex"]', 'barbell-bench');
  assert.match(await text(page, 'main'), /Barbell Bench Press rank/);
  assert.match(await text(page, 'main'), /Rank: Chadlite \(Almost Chad\)/);
  assert.match(await page.locator('.rank-path svg').first().getAttribute('aria-label'), /you are Chadlite/);
  // lb users get the 45 lb plate ladder
  await page.click('#settings-btn');
  await page.click('[data-act="set-unit"][data-v="lb"]');
  await page.click('.modal [data-act="close-modal"]');
  await tab(page, 'home');
  assert.match(await text(page, '.lede'), /HTN.*224\.9 lb e1RM.*0\.1 lb more to Chadlite at 225 lb/);
  await ctx.close();
  assert.deepEqual(errors, []);
});

test('lock-screen workout card: shows the current set, ticks from the card, clears on finish', async () => {
  const { ctx, page, errors } = await newPage({ hash: '#lift' });
  await ctx.grantPermissions(['notifications'], { origin: 'http://127.0.0.1:' + PORT });
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.click('[data-act="open-settings"]');
  assert.match(await text(page, '.modal'), /Lock-screen workout card/);
  await page.click('[data-act="lockcard-toggle"]');
  await page.waitForFunction(() => /Turn off/.test(document.querySelector('[data-act="lockcard-toggle"]').innerText));
  await page.click('[data-act="close-modal"]');
  await page.click('[data-act="start-routine"][data-id="sbl-upper-a"]');
  const card = page.locator('.ex-card').first();
  await card.locator('input[data-sf="weight"]').first().fill('45');
  await card.locator('input[data-sf="reps"]').first().fill('7');
  const c = await page.evaluate(() => window.__TSL_TEST__.lockCardContent());
  assert.match(c.title, /^Workout · 0 min$/);
  assert.match(c.body, /Machine Chest Press\nSet 1 of 3\n45 kg x 7 reps/);
  assert.equal(c.data.canTick, true);
  assert.equal(await page.evaluate(() => window.__TSL_TEST__.showLockCard()), true);
  const shown = await page.evaluate(async () => (await (await navigator.serviceWorker.ready).getNotifications({ tag: 'truesbl-workout' })).map((n) => n.title + '|' + n.body));
  assert.equal(shown.length, 1);
  assert.match(shown[0], /Set 1 of 3/);
  // the real service worker click handler: "Done set" posts to the open app instead of opening a new window
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
  await sw.evaluate(async () => {
    const [n] = await self.registration.getNotifications({ tag: 'truesbl-workout' });
    const ev = new NotificationEvent('notificationclick', { notification: n, action: 'tick' });
    Object.defineProperty(ev, 'waitUntil', { value: (p) => p });
    self.dispatchEvent(ev);
  });
  await page.waitForFunction(() => document.querySelectorAll('.ex-card')[0].querySelectorAll('tr.done').length === 1 && /ticked from your lock screen/.test(document.getElementById('toast').innerText));
  const c2 = await page.evaluate(() => window.__TSL_TEST__.lockCardContent());
  assert.match(c2.body, /Set 2 of 3/);
  // ticking the same set twice from a stale card does not untick it
  await page.evaluate((d) => window.__TSL_TEST__.lockTickFromCard(d), c.data);
  assert.equal(await card.locator('tr.done').count(), 1);
  // opened cold from the card: ?tick= is applied once and stripped from the URL
  const st2 = await page.evaluate(() => window.__TSL_TEST__.lockCardContent().data);
  await card.locator('input[data-sf="reps"]').nth(1).fill('6');
  await page.goto(URL0 + '?tick=' + encodeURIComponent(st2.exUid + '~' + st2.setId) + '#lift');
  await page.waitForFunction(() => document.querySelectorAll('.ex-card')[0].querySelectorAll('tr.done').length === 2);
  assert.equal(new URL(page.url()).search, '');
  // discard clears the card
  await page.evaluate(() => window.__TSL_TEST__.showLockCard());
  await page.click('[data-act="discard-workout"]');
  await confirmOk(page);
  await page.waitForFunction(async () => (await (await navigator.serviceWorker.ready).getNotifications({ tag: 'truesbl-workout' })).length === 0, null, { timeout: 3000 });
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('profile, statistics, calendar and monthly report', async () => {
  const { ctx, page, errors } = await newPage({ hash: '#progress' });
  await page.evaluate(() => {
    const now = new Date();
    const at = (monthsBack, day) => new Date(now.getFullYear(), now.getMonth() - monthsBack, day, 18).getTime();
    const W = (t, exId, w, r, prs) => ({ id: 'w' + t, name: 'Session', startedAt: t, endedAt: t + 3600000, durationSec: 3600, prs: prs || 0, exercises: [{ exId, sets: [{ weight: w, reps: r, done: true, type: 'normal' }, { weight: w, reps: r, done: true, type: 'normal' }] }] });
    window.__TSL_TEST__.store.commit((s) => {
      s.workouts = [W(at(2, 3), 'barbell-bench', 60, 5), W(at(1, 2), 'barbell-bench', 70, 5, 1), W(at(1, 9), 'leg-press', 150, 8), W(at(1, 16), 'barbell-bench', 80, 5, 1), W(at(0, 1), 'lat-pulldown', 60, 10)];
    });
    window.__TSL_TEST__.render();
  });
  assert.match(await text(page, '#tabs a[href="#progress"]'), /Profile/i);
  assert.match(await text(page, '.pname'), /Lifter/);
  assert.match(await text(page, '.pstats'), /5\s*Workouts/i);
  assert.match(await text(page, 'main'), /Dashboard/i);
  // weekly chart metric toggle
  await page.click('[data-act="prof-metric"][data-v="volume"]');
  assert.equal(await page.getAttribute('[data-act="prof-metric"][data-v="volume"]', 'aria-pressed'), 'true');
  // name from settings
  await page.click('[data-act="open-settings"]');
  await page.fill('#st-name', 'Arun');
  await page.click('[data-act="save-settings"]');
  await page.waitForFunction(() => /Arun/.test(document.querySelector('.pname').innerText));
  // statistics
  await page.click('[data-act="open-stats"]');
  assert.match(await text(page, '.modal'), /Sets per muscle/i);
  await page.click('.modal [data-act="close-modal"]');
  // calendar
  await page.click('[data-act="open-calendar"]');
  assert.ok(await page.locator('.modal .cal .day').count() >= 28);
  await page.click('.modal [data-act="close-modal"]');
  // monthly report for last month (navigate from whatever month opens by default)
  await page.click('[data-act="open-report"]');
  await page.waitForSelector('.modal .sumgrid');
  const now = new Date();
  const lastName = new Date(now.getFullYear(), now.getMonth() - 1, 1).toLocaleString('en', { month: 'long' });
  if (!(await text(page, '.modal h2')).includes(lastName)) await page.click('.modal [data-act="report-nav"][data-d="-1"]');
  assert.match(await text(page, '.modal h2'), new RegExp(lastName));
  const rep = await text(page, '.modal');
  assert.match(rep, /3\s*workouts/);
  assert.match(rep, /Workouts\s*3\s*↑ 2/);
  assert.match(rep, /Personal records/i);
  assert.match(rep, /Barbell Bench Press/);
  assert.match(rep, /Top exercises/i);
  assert.match(rep, /Barbell Bench Press\s*2 times/);
  assert.equal(await page.locator('.modal .cal .day.on').count(), 3);
  assert.match(rep, /Arun/);
  await page.click('.modal [data-act="rep-metric"][data-v="volume"]');
  assert.equal(await page.getAttribute('.modal [data-act="rep-metric"][data-v="volume"]', 'aria-pressed'), 'true');
  await noOverflow(page);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('theme switch: Monochrome and Navy & Ice, remembered after reload', async () => {
  const { ctx, page, errors } = await newPage({ hash: '#home' });
  const bg = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  assert.equal(await bg(), 'rgb(0, 0, 0)');
  await page.click('#settings-btn');
  await page.click('[data-act="set-theme"][data-v="ice"]');
  assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), 'ice');
  assert.equal(await bg(), 'rgb(6, 10, 19)');
  assert.equal(await page.getAttribute('[data-act="set-theme"][data-v="ice"]', 'aria-pressed'), 'true');
  await page.reload(); await page.waitForSelector('#tabs a');
  assert.equal(await bg(), 'rgb(6, 10, 19)');
  await page.click('#settings-btn');
  await page.click('[data-act="set-theme"][data-v="mono"]');
  assert.equal(await bg(), 'rgb(0, 0, 0)');
  assert.deepEqual(errors, []);
  await ctx.close();
});

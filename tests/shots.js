const { chromium } = require('playwright');
const path = require('path');
const AI_REPLY = JSON.stringify({ dish_summary: 'Gujarati thali', cuisine_region: 'Gujarati', items: [
  { name: 'Dal (Gujarati, sweet-sour)', portion_desc: '1 katori', grams: 150, kcal: 160, protein_g: 7, carbs_g: 22, fat_g: 5, fiber_g: 4, cooking_fat_note: 'ghee tadka', confidence: 0.75 },
  { name: 'Phulka', portion_desc: '3 pieces', grams: 100, kcal: 255, protein_g: 9, carbs_g: 51, fat_g: 1.5, fiber_g: 7, cooking_fat_note: '', confidence: 0.85 }],
  hidden_fats_note: 'Ghee on rotis and in dal tadka', assumptions: ['Standard steel katori'], follow_up_question: 'Did the rotis have ghee?', error: '' });
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
  for (const dark of [false, true]) {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, colorScheme: dark ? 'dark' : 'light' });
    const p = await ctx.newPage();
    await p.goto('http://127.0.0.1:8766/index.html#home');
    await p.evaluate(() => localStorage.clear()); await p.reload();
    await p.waitForTimeout(600);
    // seed history
    await p.evaluate(() => {
      const t = window.__TSL_TEST__; const now = Date.now();
      t.store.commit((s) => {
        for (let i = 6; i >= 1; i--) {
          const st = now - i * 3 * 86400000;
          s.workouts.push({ id: 'w' + i, name: i % 2 ? 'SBL Upper A' : 'SBL Lower A', routineId: i % 2 ? 'sbl-upper-a' : 'sbl-lower-a', startedAt: st, endedAt: st + 3600e3, durationSec: 3300 + i * 60, prs: i === 1 ? 2 : 0,
            exercises: [{ exId: 'machine-chest-press', sets: [{ weight: 60 + (6 - i) * 2.5, reps: 7, rir: 1, type: 'normal', done: true }, { weight: 60 + (6 - i) * 2.5, reps: 6, rir: 0, type: 'normal', done: true }] },
              { exId: 'lat-pulldown', sets: [{ weight: 55 + (6 - i) * 2, reps: 8, type: 'normal', done: true }] }] });
        }
        s.cardio.push({ id: 'c1', type: 'run', startedAt: now - 86400000, durationSec: 1860, km: 5.2, kcal: 400, kcalAuto: true });
        const d = window.TSL.dateKey(now);
        s.foods.push({ id: 'f1', day: d, t: now, meal: 'breakfast', title: 'Poha and chai', source: 'quick', items: [{ name: 'Poha', kcal: 270, protein: 5, carbs: 45, fat: 8, mult: 1 }, { name: 'Masala chai', kcal: 90, protein: 3, carbs: 13, fat: 3, mult: 1 }] });
        s.foods.push({ id: 'f2', day: d, t: now, meal: 'lunch', title: 'Rajma chawal', source: 'ai', items: [{ name: 'Rajma', kcal: 220, protein: 9, carbs: 28, fat: 8, mult: 1 }, { name: 'Rice', kcal: 195, protein: 4, carbs: 43, fat: 0.4, mult: 1.5 }] });
        s.weights.push({ id: 'b1', t: now - 20 * 86400000, kg: 72.4 }, { id: 'b2', t: now - 10 * 86400000, kg: 71.6 }, { id: 'b3', t: now - 86400000, kg: 71.1 });
      });
      t.render();
    });
    const sfx = dark ? '-dark' : '';
    await p.screenshot({ path: `tests/shots/home${sfx}.png`, fullPage: true });
    await p.goto('http://127.0.0.1:8766/index.html#lift'); await p.waitForTimeout(300);
    await p.screenshot({ path: `tests/shots/lift${sfx}.png` });
    await p.click('[data-act="start-routine"][data-id="sbl-upper-a"]');
    await p.locator('.ex-card').first().locator('input[data-sf="reps"]').first().fill('8');
    await p.locator('.ex-card').first().locator('[data-act="set-done"]').first().click();
    await p.waitForTimeout(300);
    await p.screenshot({ path: `tests/shots/workout${sfx}.png` });
    await p.click('[data-act="pause-workout"]'); await p.waitForTimeout(300);
    await p.screenshot({ path: `tests/shots/paused${sfx}.png` });
    await p.goto('http://127.0.0.1:8766/index.html#fuel'); await p.waitForTimeout(300);
    await p.screenshot({ path: `tests/shots/fuel${sfx}.png`, fullPage: true });
    await p.evaluate((reply) => { window.__TSL_TEST__.setSample(async () => ({ text: reply }), { images: { maxCount: 5 } }); }, AI_REPLY);
    await p.click('[data-act="open-scan"]');
    await p.screenshot({ path: `tests/shots/scan${sfx}.png` });
    await p.setInputFiles('#scan-photo', path.join(__dirname, 'fixtures/thali.jpg'));
    await p.click('#scan-go'); await p.waitForSelector('.modal:has-text("Check the estimate")');
    await p.screenshot({ path: `tests/shots/estimate${sfx}.png` });
    await p.goto('http://127.0.0.1:8766/index.html#progress'); await p.waitForTimeout(300);
    await p.screenshot({ path: `tests/shots/progress${sfx}.png`, fullPage: true });
    await p.click('[data-act="prog-tab"][data-v="exercises"]'); await p.waitForTimeout(300);
    await p.screenshot({ path: `tests/shots/exercises${sfx}.png` });
    await p.goto('http://127.0.0.1:8766/index.html#cardio'); await p.waitForTimeout(300);
    await p.screenshot({ path: `tests/shots/cardio${sfx}.png` });
    await ctx.close();
  }
  await b.close();
})();

const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
  const p = await b.newPage({ viewport: { width: 390, height: 844 } });
  await p.goto('http://127.0.0.1:8766/index.html#home'); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(400);
  await p.evaluate(() => { const t = window.__TSL_TEST__; t.store.commit((s) => { s.workouts.push({ id: 'a', name: 'SBL Bench Day', startedAt: Date.now() - 86400000, durationSec: 3000, exercises: [{ exId: 'barbell-bench', sets: [{ weight: 75, reps: 5, done: true }] }] }); }); t.render(); });
  await p.screenshot({ path: 'tests/shots/bench-home.png' });
  await p.goto('http://127.0.0.1:8766/index.html#progress'); await p.waitForTimeout(300);
  await p.click('summary:has-text("bench ladder")');
  await p.screenshot({ path: 'tests/shots/bench-ladder.png', fullPage: true });
  await b.close();
})();

const test = require('node:test');
const assert = require('node:assert/strict');
const T = require('../js/logic.js');
const D = require('../js/data.js');
const ST = require('../js/store.js');
const AI = require('../js/ai.js');

test('pausable clock freezes while paused and resumes correctly', () => {
  let c = T.newClock(1000);
  assert.equal(T.elapsedMs(c, 61000), 60000);
  c = T.pauseClock(c, 61000);
  assert.equal(T.isPaused(c), true);
  assert.equal(T.elapsedMs(c, 500000), 60000, 'time does not move while paused');
  const again = T.pauseClock(c, 999999);
  assert.equal(again.pausedAt, 61000, 'double pause keeps the first pause time');
  c = T.resumeClock(c, 121000); // paused for 60s
  assert.equal(T.isPaused(c), false);
  assert.equal(T.elapsedMs(c, 131000), 70000);
  assert.equal(T.resumeClock(c, 200000), c, 'resume when running is a no-op');
  c = T.resumeClock(T.pauseClock(c, 141000), 151000);
  assert.equal(T.elapsedMs(c, 161000), 90000, 'multiple pauses accumulate');
  assert.equal(T.elapsedMs(null, 5), 0);
});

test('rest timer pauses and resumes', () => {
  let r = { endsAt: 100000, total: 90000, pausedLeft: null };
  assert.equal(T.restLeftMs(r, 40000), 60000);
  r = T.pauseRest(r, 40000);
  assert.equal(T.restLeftMs(r, 90000), 60000);
  r = T.resumeRest(r, 90000);
  assert.equal(r.endsAt, 150000);
  assert.equal(T.restLeftMs(r, 160000), 0);
  assert.equal(T.pauseRest(null, 1), null);
});

test('clock and duration formatting / parsing', () => {
  assert.equal(T.fmtClock(0), '0:00');
  assert.equal(T.fmtClock(65000), '1:05');
  assert.equal(T.fmtClock(3723000), '1:02:03');
  assert.equal(T.fmtClock(-5), '0:00');
  assert.equal(T.parseDuration('30'), 1800);
  assert.equal(T.parseDuration('1.5'), 90);
  assert.equal(T.parseDuration('25:30'), 1530);
  assert.equal(T.parseDuration('1:02:03'), 3723);
  assert.ok(Number.isNaN(T.parseDuration('')));
  assert.ok(Number.isNaN(T.parseDuration('1:75')));
  assert.ok(Number.isNaN(T.parseDuration('abc')));
  assert.ok(Number.isNaN(T.parseDuration('1:2:3:4')));
  assert.equal(T.secToHms(3723), '1:02:03');
  assert.equal(T.fmtDurationWords(3600 + 25 * 60), '1h 25m');
  assert.equal(T.fmtDurationWords(45), '45s');
});

test('unit conversions round-trip', () => {
  assert.equal(T.toDisplayWeight(100, 'kg'), 100);
  assert.equal(T.toDisplayWeight(T.fromDisplayWeight(225, 'lb'), 'lb'), 225);
  assert.equal(T.toDisplayWeight(T.fromDisplayWeight(62.5, 'lb'), 'lb'), 62.5);
  assert.equal(T.toDisplayDistance(T.fromDisplayDistance(3.1, 'mi'), 'mi'), 3.1);
  assert.equal(T.fromDisplayWeight('abc', 'kg'), 0);
  assert.equal(T.num('12,5'), 12.5);
});

test('strength math: e1RM, volume, PRs, previous sets', () => {
  assert.equal(T.e1rm(100, 1), 100);
  assert.equal(Math.round(T.e1rm(100, 5)), 117);
  assert.equal(T.e1rm(0, 5), 0);
  assert.equal(T.e1rm(100, 0), 0);
  const w1 = { id: 'a', startedAt: 1, exercises: [{ exId: 'x', sets: [
    { weight: 20, reps: 10, type: 'warmup', done: true },
    { weight: 100, reps: 5, type: 'normal', done: true },
    { weight: 100, reps: 4, type: 'normal', done: false }
  ] }] };
  assert.equal(T.workoutVolume(w1), 500, 'warm-ups and unticked sets excluded');
  assert.equal(T.workoutSetCount(w1), 1);
  const w2 = { id: 'b', startedAt: 2, exercises: [{ exId: 'x', sets: [{ weight: 105, reps: 5, type: 'normal', done: true }] }, { exId: 'new', sets: [{ weight: 50, reps: 8, done: true }] }] };
  const prs = T.findPRs(w2, [w1]);
  assert.deepEqual(prs.map((p) => p.kind).sort(), ['e1rm', 'weight']);
  assert.equal(prs.every((p) => p.exId === 'x'), true, 'first time on an exercise is not a PR');
  assert.deepEqual(T.findPRs(w1, []), []);
  const bw = { id: 'c', startedAt: 3, exercises: [{ exId: 'pu', sets: [{ weight: 0, reps: 8, done: true }] }] };
  const bw2 = { id: 'd', startedAt: 4, exercises: [{ exId: 'pu', sets: [{ weight: 0, reps: 10, done: true }] }] };
  assert.deepEqual(T.findPRs(bw2, [bw]).map((p) => p.kind), ['reps']);
  assert.deepEqual(T.previousSets([w1, w2], 'x'), [{ weight: 105, reps: 5 }]);
  assert.deepEqual(T.previousSets([w1], 'x'), [{ weight: 20, reps: 10 }, { weight: 100, reps: 5 }]);
  assert.deepEqual(T.previousSets([], 'x'), []);
  assert.equal(T.exerciseSeries([w2, w1], 'x').length, 2);
  assert.equal(T.exerciseSeries([w2, w1], 'x')[0].t, 1, 'series sorted by time');
});

test('dates, weeks and streaks use local time', () => {
  const d = new Date(2026, 0, 7, 23, 30).getTime(); // Wednesday
  assert.equal(T.dateKey(d), '2026-01-07');
  assert.equal(T.monthKey(d), '2026-01');
  assert.equal(new Date(T.startOfWeek(d)).getDay(), 1);
  assert.equal(T.dateKey(T.startOfWeek(d)), '2026-01-05');
  const sunday = new Date(2026, 0, 11, 10).getTime();
  assert.equal(T.dateKey(T.startOfWeek(sunday)), '2026-01-05', 'Sunday belongs to the week that started Monday');
  assert.equal(T.parseDateKey('2026-01-07'), new Date(2026, 0, 7).getTime());
  assert.ok(Number.isNaN(T.parseDateKey('nope')));
  const now = new Date(2026, 0, 10, 12).getTime();
  const day = (n) => T.addDays(now, -n);
  assert.equal(T.streakDays([day(0), day(1), day(2), day(4)], now), 3);
  assert.equal(T.streakDays([day(1), day(2)], now), 2, 'streak survives if today is not logged yet');
  assert.equal(T.streakDays([day(2)], now), 0);
  const b = T.weeklyBuckets([{ t: now, v: 5 }, { t: T.addDays(now, -7), v: 3 }, { t: T.addDays(now, -100), v: 9 }], (x) => x.t, (x) => x.v, 4, now);
  assert.equal(b.length, 4);
  assert.equal(b[3].value, 5);
  assert.equal(b[2].value, 3);
  assert.equal(b[0].value + b[1].value, 0);
});

test('cardio calories, MET by speed and pace', () => {
  assert.equal(T.cardioCalories('run', 1800, 5, 70), Math.round(11.0 * 70 * 0.5), '10 km/h run uses the 11.0 MET band');
  assert.equal(T.fmtDurationWords(3599), '1h');
  assert.equal(T.cardioMet('run', 3600, 13), 12.8);
  assert.equal(T.cardioMet('walk', 3600, 5), 4.3);
  assert.equal(T.cardioMet('cycle', 3600, 30), 12);
  assert.equal(T.cardioMet('hiit', 600, 0), 8);
  assert.equal(T.cardioCalories('run', 0, 5, 70), 0);
  assert.equal(T.cardioCalories('run', 1800, 0, 0), Math.round(9.8 * 70 * 0.5), 'missing weight falls back to 70 kg');
  assert.equal(T.fmtPace(T.paceSec(1500, 5)), '5:00');
  assert.equal(T.fmtPace(299.6), '5:00', 'rounding never shows :60');
  assert.equal(T.fmtPace(0), '-');
  assert.equal(T.cardioType('nope').id, 'other');
});

test('nutrition sums and targets', () => {
  const items = [{ kcal: 100, protein: 5, carbs: 10, fat: 2, mult: 2 }, { kcal: 50, protein: 1, carbs: 1, fat: 1 }];
  const s = T.sumItems(items);
  assert.equal(s.kcal, 250);
  assert.equal(s.protein, 11);
  const foods = [{ day: '2026-01-01', items }, { day: '2026-01-02', items: [{ kcal: 999 }] }];
  assert.equal(T.dayTotals(foods, '2026-01-01').kcal, 250);
  assert.equal(T.dayTotals(foods, '2026-01-03').kcal, 0);
  const t = T.targets({ sex: 'male', kg: 70, cm: 175, age: 22, activity: 'moderate', goal: 'cut' });
  assert.ok(t.kcal > 1500 && t.kcal < 3000);
  assert.equal(t.protein, 154);
  assert.ok(Math.abs(t.protein * 4 + t.carbs * 4 + t.fat * 9 - t.kcal) < 15, 'macros add up to calories');
  assert.ok(T.bmr('female', 60, 165, 30) < T.bmr('male', 60, 165, 30));
});

test('AI reply parsing is tolerant and safe', () => {
  const good = '{"dish_summary":"Thali","cuisine_region":"Gujarati","items":[{"name":"Roti","portion_desc":"2 medium","grams":70,"kcal":170,"protein_g":6,"carbs_g":34,"fat_g":1,"fiber_g":5,"cooking_fat_note":"","confidence":0.8},{"name":"Dal","protein_g":8,"carbs_g":20,"fat_g":7}],"hidden_fats_note":"ghee tadka","assumptions":["katori 150 ml"],"follow_up_question":"How many rotis?","error":""}';
  const r = T.normalizeAI(good);
  assert.equal(r.title, 'Thali');
  assert.equal(r.items.length, 2);
  assert.equal(r.items[1].kcal, Math.round(8 * 4 + 20 * 4 + 7 * 9), 'missing kcal computed from macros');
  assert.equal(r.items[0].mult, 1);
  assert.equal(r.question, 'How many rotis?');
  const fenced = 'Here you go:\n```json\n' + good + '\n```';
  assert.equal(T.normalizeAI(fenced).items.length, 2);
  const prose = 'Sure! ' + good + ' Hope it helps';
  assert.equal(T.normalizeAI(prose).items.length, 2);
  assert.throws(() => T.normalizeAI('no json at all'), /not valid JSON/);
  assert.throws(() => T.normalizeAI('{"items":[],"error":"No food visible"}'), /No food visible/);
  const neg = T.normalizeAI('{"items":[{"name":"<img src=x>","kcal":-50,"protein_g":"abc","confidence":7}]}');
  assert.equal(neg.items[0].kcal, 0);
  assert.equal(neg.items[0].protein, 0);
  assert.equal(neg.items[0].confidence, 1);
  assert.equal(neg.items[0].name, '<img src=x>', 'kept as text, escaped at render time');
  assert.equal(T.escapeHtml('<b a="1">&\''), '&lt;b a=&quot;1&quot;&gt;&amp;&#39;');
});

test('ranks come from best bench press e1RM on plate milestones', () => {
  assert.equal(T.benchRank(0, 'kg').name, 'Sub5');
  assert.equal(T.benchRank(39.9, 'kg').name, 'Sub5');
  assert.equal(T.benchRank(40, 'kg').name, 'LTN');
  assert.equal(T.benchRank(60, 'kg').name, 'MTN');
  assert.equal(T.benchRank(100, 'kg').name, 'Chadlite');
  assert.equal(T.benchRank(120, 'kg').name, 'Chad');
  assert.equal(T.benchRank(180, 'kg').name, 'True Adam');
  assert.equal(T.benchRank(140, 'kg').name, 'Gigachad');
  assert.equal(T.benchRank(200, 'kg').name, 'True Adam');
  assert.equal(T.benchRank(200, 'kg').next, null);
  const r = T.benchRank(92.5, 'kg');
  assert.equal(r.name, 'HTN'); assert.equal(r.next, 'Chadlite'); assert.equal(r.toNext, 7.5); assert.equal(r.nextAt, 100);
  assert.equal(T.benchRank(225 * T.KG_PER_LB, 'lb').name, 'Chadlite', '225 lb = two 45 lb plates');
  assert.equal(T.benchRank(100, 'lb').name, 'HTN', '100 kg = 220.5 lb, under 225');
  assert.equal(T.benchRank(102, 'lb').toNext, 0.1);
  const ws = [
    { startedAt: 1, exercises: [{ exId: 'barbell-bench', sets: [{ weight: 80, reps: 5, done: true }, { weight: 40, reps: 20, done: true }, { weight: 120, reps: 1, done: false }, { weight: 90, reps: 1, type: 'warmup', done: true }] }] },
    { startedAt: 2, exercises: [{ exId: 'paused-bench', sets: [{ weight: 85, reps: 2, done: true }] }, { exId: 'machine-chest-press', sets: [{ weight: 200, reps: 5, done: true }] }] }
  ];
  const b = T.benchBest(ws);
  assert.equal(Math.round(b.e1rm * 10) / 10, 93.3, '80x5 is the best; machine press, warm-ups, unticked and 20-rep sets ignored');
  assert.equal(b.t, 1);
  assert.equal(T.benchBest([]).e1rm, 0);
});

test('built-in data is consistent', () => {
  const ids = new Set();
  D.EXERCISES.forEach((e) => {
    assert.ok(!ids.has(e.id), 'duplicate exercise id ' + e.id);
    ids.add(e.id);
    assert.ok(e.name && e.muscle && e.equip, e.id);
  });
  assert.ok(D.EXERCISES.filter((e) => e.sbl).length >= 30);
  D.ROUTINES.forEach((r) => r.exercises.forEach((x) => {
    assert.ok(ids.has(x.exId), r.id + ' references unknown ' + x.exId);
    assert.ok(x.sets >= 1 && x.sets <= 4);
  }));
  assert.equal(D.ROUTINES[0].exercises[0].exId, 'barbell-bench');
  D.ROUTINES.forEach((r) => r.exercises.forEach(() => {
  }));
  const fids = new Set();
  D.FOODS.forEach((f) => {
    assert.ok(!fids.has(f.id)); fids.add(f.id);
    const calc = 4 * f.protein + 4 * f.carbs + 9 * f.fat;
    assert.ok(Math.abs(calc - f.kcal) / f.kcal < 0.2, f.name + ': kcal ' + f.kcal + ' vs macros ' + calc.toFixed(0));
  });
});

test('store splits state into monthly docs and back', () => {
  const s = ST.defaults();
  s.updatedAt = 5;
  s.workouts.push({ id: 'w1', startedAt: new Date(2026, 0, 3).getTime(), exercises: [] });
  s.workouts.push({ id: 'w2', startedAt: new Date(2026, 1, 3).getTime(), exercises: [] });
  s.cardio.push({ id: 'c1', startedAt: new Date(2026, 1, 9).getTime() });
  s.foods.push({ id: 'f1', day: '2026-01-31', items: [] });
  const docs = ST.toDocs(s);
  assert.deepEqual(Object.keys(docs).sort(), ['c-2026-02', 'core', 'f-2026-01', 'w-2026-01', 'w-2026-02']);
  assert.equal(docs.core.workouts, undefined, 'history is not in the core doc');
  const back = ST.fromDocs(JSON.parse(JSON.stringify(docs)));
  assert.equal(back.workouts.length, 2);
  assert.equal(back.cardio.length, 1);
  assert.equal(back.foods.length, 1);
  assert.equal(back.updatedAt, 5);
  assert.equal(ST.fromDocs({}), null);
  assert.ok(JSON.stringify(docs.core).length < 256 * 1024);
});

test('existing users get the Bench Day routine once (v2 migration)', () => {
  const old = ST.sanitize({ v: 1, routines: [{ id: 'mine', name: 'Mine', exercises: [] }] });
  assert.equal(old.v, 2);
  assert.deepEqual(old.routines.map((r) => r.id), ['sbl-bench-day', 'mine']);
  const deleted = ST.sanitize({ v: 2, routines: [{ id: 'mine', name: 'Mine', exercises: [] }] });
  assert.deepEqual(deleted.routines.map((r) => r.id), ['mine'], 'not re-added after the user deletes it');
});

test('sanitize repairs broken saved data', () => {
  const s = ST.sanitize({ settings: { unit: 'lb' }, workouts: [null, { id: 'x' }, { id: 'y', exercises: [] }], foods: 'bad', active: { name: 'broken' } });
  assert.equal(s.settings.unit, 'lb');
  assert.equal(s.settings.targets.kcal, 2200);
  assert.equal(s.workouts.length, 1);
  assert.deepEqual(s.foods, []);
  assert.equal(s.active, null);
  assert.equal(ST.sanitize(null).v, 2);
});

test('AI prompt covers Indian cuisine specifics and video handling', () => {
  const p = AI.buildPrompt({ frameCount: 6, fromVideo: true, note: 'had 3 "rotis"', style: 'restaurant', region: 'South Indian' });
  ['katori', 'thali', 'ghee', 'roti', 'SAME meal', 'South Indian', 'restaurant', '3 \'rotis\'', 'JSON'].forEach((w) => assert.ok(p.includes(w), 'prompt mentions ' + w));
  assert.ok(!AI.buildPrompt({}).includes('SAME meal'));
  assert.deepEqual(AI.frameTimes(12, 4), [1.5, 4.5, 7.5, 10.5]);
  assert.deepEqual(AI.frameTimes(NaN, 4), [0]);
  assert.equal(AI.MODEL, 'claude-opus-5-5');
});

test('nextSet finds the first unticked set for the lock-screen card', () => {
  assert.equal(T.nextSet(null), null);
  const a = { exercises: [
    { uid: 'e1', exId: 'x', sets: [{ id: 's1', done: true }, { id: 's2', done: true }] },
    { uid: 'e2', exId: 'y', sets: [{ id: 's3', done: true }, { id: 's4', done: false }, { id: 's5', done: false }] }
  ] };
  const n = T.nextSet(a);
  assert.equal(n.exUid, 'e2'); assert.equal(n.setId, 's4'); assert.equal(n.setNo, 2); assert.equal(n.setCount, 3); assert.equal(n.exIndex, 1);
  a.exercises[1].sets.forEach((x) => { x.done = true; });
  assert.equal(T.nextSet(a), null);
});

test('every exercise has its own rank ladder', () => {
  const ex = (id) => D.EXERCISES.find((e) => e.id === id);
  // every built-in exercise gets a sensible model
  D.EXERCISES.forEach((e) => {
    const m = T.rankModel(e);
    assert.ok(['load', 'bw', 'reps'].includes(m.type), e.id);
    const lad = T.rankLadder(m, 'kg').at;
    assert.equal(lad.length, 8, e.id);
    for (let i = 1; i < lad.length; i++) assert.ok(lad[i] > lad[i - 1], e.id + ' ladder rises');
  });
  // bench ladder matches the main bench ranks exactly
  assert.deepEqual(T.rankLadder(T.rankModel(ex('barbell-bench')), 'kg').at, [0, 40, 60, 80, 100, 120, 140, 180]);
  assert.deepEqual(T.rankLadder(T.rankModel(ex('barbell-bench')), 'lb').at, [0, 95, 135, 185, 225, 275, 315, 405]);
  // deadlift is scaled up, laterals scaled down
  assert.equal(T.rankLadder(T.rankModel(ex('deadlift')), 'kg').at[4], 180);
  const dl = T.exerciseRank(ex('deadlift'), 185, 'kg');
  assert.equal(dl.name, 'Chadlite'); assert.equal(dl.next, 'Chad'); assert.equal(dl.nextAt, 215); assert.equal(dl.toNext, 30);
  assert.equal(T.exerciseRank(ex('cable-lateral-raise'), 13, 'kg').name, 'Chadlite');
  // bodyweight moves rank on reps
  const hl = T.exerciseRank(ex('hanging-leg-raise'), 12, 'kg');
  assert.equal(hl.unit, 'reps'); assert.equal(hl.name, 'MTN'); assert.equal(hl.toNext, 3);
  // pull-ups include body weight
  const ws = [{ startedAt: 5, exercises: [{ exId: 'pull-up', sets: [{ weight: 0, reps: 10, done: true }, { weight: 20, reps: 5, done: true }] }] }];
  const pb = T.exerciseBest(ws, ex('pull-up'), 70);
  assert.equal(Math.round(pb.value * 10) / 10, 105); // (70+20) x (1 + 5/30)
  assert.equal(T.exerciseRank(ex('pull-up'), pb.value, 'kg').name, 'Chadlite');
  // nothing logged is Sub5; custom exercises fall back on equipment
  assert.equal(T.exerciseRank(ex('leg-press'), 0, 'kg').name, 'Sub5');
  assert.equal(T.rankModel({ id: 'c-x', equip: 'Cable' }).scale, 0.45);
  assert.equal(T.rankModel({ id: 'c-y', equip: 'Bodyweight' }).type, 'reps');
});

test('profile and monthly report helpers', () => {
  const t = (y, m, d) => new Date(y, m, d, 18).getTime();
  const W = (ts, sets, ex, dur) => ({ id: 'w' + ts, startedAt: ts, durationSec: dur || 3600, exercises: [{ exId: ex || 'barbell-bench', sets }] });
  const s1 = [{ weight: 60, reps: 5, done: true }, { weight: 60, reps: 5, done: true }];
  const ws = [
    W(t(2026, 10, 3), s1), W(t(2026, 10, 10), [{ weight: 70, reps: 5, done: true }]),
    W(t(2026, 10, 17), s1, 'leg-press', 1800), W(t(2026, 11, 1), [{ weight: 75, reps: 3, done: true }]), W(t(2026, 11, 2), s1, 'lat-pulldown')
  ];
  const nov = T.monthSummary(ws, 2026, 10);
  assert.equal(nov.workouts, 3); assert.equal(nov.sets, 5); assert.equal(nov.durationSec, 9000); assert.equal(nov.volume, 600 + 350 + 600); assert.equal(nov.reps, 25);
  const ser = T.monthlySeries(ws, 'workouts', 2026, 11, 12);
  assert.equal(ser.length, 12); assert.equal(ser[11].value, 2); assert.equal(ser[10].value, 3); assert.equal(ser[0].m, 0);
  const mus = T.setsPerMuscle(ws, (id) => D.EXERCISES.find((e) => e.id === id).muscle, 0, Infinity);
  assert.deepEqual(mus[0], { muscle: 'Chest', sets: 4 });
  const top = T.topExercises(ws, 0, Infinity);
  assert.deepEqual(top[0], { exId: 'barbell-bench', times: 3 });
  const prs = T.monthPRs(ws, 2026, 10);
  assert.ok(prs.some((p) => p.kind === 'weight' && p.value === 70));
  assert.equal(T.monthPRs(ws, 2026, 11).filter((p) => p.kind === 'weight').length, 1);
  assert.deepEqual(T.trainingDays(ws, 2026, 10), [3, 10, 17]);
  assert.equal(T.weekStreak(ws, t(2026, 11, 3)), 1);
  assert.equal(T.weekStreak([W(t(2026, 10, 24), s1), W(t(2026, 11, 1), s1)], t(2026, 11, 3)), 2);
  assert.equal(T.weekStreak([W(t(2026, 10, 24), s1)], t(2026, 11, 3)), 1, 'nothing yet this week: count from last week');
  assert.equal(T.pctChange(150, 100), 50); assert.equal(T.pctChange(5, 0), null);
});

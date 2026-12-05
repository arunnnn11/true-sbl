/* True SBL: pure logic. No DOM access here so it can be unit tested in Node. */
(function (root) {
  'use strict';

  const KG_PER_LB = 0.45359237;
  const KM_PER_MI = 1.609344;

  function uid() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }

  function num(v, fallback) {
    if (v === null || v === undefined || v === '') return fallback === undefined ? 0 : fallback;
    const n = typeof v === 'number' ? v : parseFloat(String(v).replace(',', '.'));
    return Number.isFinite(n) ? n : (fallback === undefined ? 0 : fallback);
  }

  function clamp(n, lo, hi) { return Math.min(hi, Math.max(lo, n)); }

  function round(n, step) {
    step = step || 1;
    return Math.round(n / step) * step;
  }

  // ---- units: canonical storage is kg and km ----
  function toDisplayWeight(kg, unit) {
    if (unit === 'lb') return round(kg / KG_PER_LB, 0.1);
    return round(kg, 0.01);
  }
  function fromDisplayWeight(v, unit) {
    const n = num(v, 0);
    return unit === 'lb' ? n * KG_PER_LB : n;
  }
  function toDisplayDistance(km, unit) {
    if (unit === 'mi') return round(km / KM_PER_MI, 0.01);
    return round(km, 0.01);
  }
  function fromDisplayDistance(v, unit) {
    const n = num(v, 0);
    return unit === 'mi' ? n * KM_PER_MI : n;
  }
  function fmtNum(n, maxDp) {
    if (!Number.isFinite(n)) return '0';
    const dp = maxDp === undefined ? 1 : maxDp;
    const f = Math.pow(10, dp);
    const r = Math.round(n * f) / f;
    return String(r);
  }

  // ---- pausable stopwatch ----
  // session: { startedAt:number, pausedAt:number|null, pausedMs:number }
  function newClock(now) {
    return { startedAt: now, pausedAt: null, pausedMs: 0 };
  }
  function elapsedMs(clock, now) {
    if (!clock || !clock.startedAt) return 0;
    const end = clock.pausedAt != null ? clock.pausedAt : now;
    return Math.max(0, end - clock.startedAt - (clock.pausedMs || 0));
  }
  function pauseClock(clock, now) {
    if (clock.pausedAt != null) return clock;
    return Object.assign({}, clock, { pausedAt: now });
  }
  function resumeClock(clock, now) {
    if (clock.pausedAt == null) return clock;
    const extra = Math.max(0, now - clock.pausedAt);
    return Object.assign({}, clock, { pausedAt: null, pausedMs: (clock.pausedMs || 0) + extra });
  }
  function isPaused(clock) { return !!clock && clock.pausedAt != null; }

  // Countdown rest timer that also respects pause.
  // rest: { endsAt:number, total:number, pausedLeft:number|null }
  function restLeftMs(rest, now) {
    if (!rest) return 0;
    if (rest.pausedLeft != null) return Math.max(0, rest.pausedLeft);
    return Math.max(0, rest.endsAt - now);
  }
  function pauseRest(rest, now) {
    if (!rest || rest.pausedLeft != null) return rest;
    return Object.assign({}, rest, { pausedLeft: restLeftMs(rest, now) });
  }
  function resumeRest(rest, now) {
    if (!rest || rest.pausedLeft == null) return rest;
    return Object.assign({}, rest, { endsAt: now + rest.pausedLeft, pausedLeft: null });
  }

  function fmtClock(ms) {
    const total = Math.max(0, Math.floor(ms / 1000));
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = total % 60;
    const pad = (x) => String(x).padStart(2, '0');
    return h > 0 ? h + ':' + pad(m) + ':' + pad(s) : m + ':' + pad(s);
  }
  function fmtDurationWords(sec) {
    sec = Math.max(0, Math.round(num(sec)));
    if (sec < 60) return sec + 's';
    const totalMin = Math.round(sec / 60);
    const h = Math.floor(totalMin / 60);
    const m = totalMin % 60;
    if (h && m) return h + 'h ' + m + 'm';
    if (h) return h + 'h';
    return m + 'm';
  }
  // Accepts "hh:mm:ss", "mm:ss" or a plain number of minutes. Returns seconds or NaN.
  function parseDuration(str) {
    if (str === null || str === undefined) return NaN;
    const s = String(str).trim();
    if (!s) return NaN;
    if (/^\d+(\.\d+)?$/.test(s)) return Math.round(parseFloat(s) * 60);
    const parts = s.split(':');
    if (parts.length < 2 || parts.length > 3) return NaN;
    if (!parts.every((p) => /^\d+$/.test(p))) return NaN;
    const nums = parts.map(Number);
    if (parts.length === 2) {
      if (nums[1] > 59) return NaN;
      return nums[0] * 60 + nums[1];
    }
    if (nums[1] > 59 || nums[2] > 59) return NaN;
    return nums[0] * 3600 + nums[1] * 60 + nums[2];
  }
  function secToHms(sec) {
    sec = Math.max(0, Math.round(sec || 0));
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = sec % 60;
    const pad = (x) => String(x).padStart(2, '0');
    return h + ':' + pad(m) + ':' + pad(s);
  }

  // ---- strength math ----
  function e1rm(weight, reps) {
    weight = num(weight); reps = Math.floor(num(reps));
    if (weight <= 0 || reps <= 0) return 0;
    if (reps === 1) return weight;
    return weight * (1 + Math.min(reps, 30) / 30);
  }
  function doneSets(ex) {
    return (ex.sets || []).filter((s) => s.done && num(s.reps) > 0);
  }
  function workSets(ex) {
    return doneSets(ex).filter((s) => s.type !== 'warmup');
  }
  function workoutVolume(w) {
    let v = 0;
    (w.exercises || []).forEach((ex) => {
      workSets(ex).forEach((s) => { v += num(s.weight) * num(s.reps); });
    });
    return v;
  }
  function workoutSetCount(w) {
    return (w.exercises || []).reduce((a, ex) => a + workSets(ex).length, 0);
  }
  function bestOfExercise(workouts, exId) {
    const best = { weight: 0, e1rm: 0, reps: 0, volume: 0 };
    (workouts || []).forEach((w) => {
      (w.exercises || []).forEach((ex) => {
        if (ex.exId !== exId) return;
        workSets(ex).forEach((s) => {
          const wt = num(s.weight), r = num(s.reps);
          best.weight = Math.max(best.weight, wt);
          best.e1rm = Math.max(best.e1rm, e1rm(wt, r));
          best.reps = Math.max(best.reps, r);
          best.volume = Math.max(best.volume, wt * r);
        });
      });
    });
    return best;
  }
  // Records broken by `w` compared to everything in `prior` (which must not include w).
  function findPRs(w, prior) {
    const prs = [];
    (w.exercises || []).forEach((ex) => {
      const sets = workSets(ex);
      if (!sets.length) return;
      const before = bestOfExercise(prior, ex.exId);
      const hadHistory = (prior || []).some((p) => (p.exercises || []).some((e) => e.exId === ex.exId && workSets(e).length));
      if (!hadHistory) return;
      let bw = 0, be = 0, br = 0;
      sets.forEach((s) => {
        bw = Math.max(bw, num(s.weight));
        be = Math.max(be, e1rm(s.weight, s.reps));
        br = Math.max(br, num(s.reps));
      });
      if (bw > before.weight && bw > 0) prs.push({ exId: ex.exId, kind: 'weight', value: bw });
      if (be > before.e1rm + 0.01 && be > 0) prs.push({ exId: ex.exId, kind: 'e1rm', value: be });
      if (before.weight === 0 && bw === 0 && br > before.reps) prs.push({ exId: ex.exId, kind: 'reps', value: br });
    });
    return prs;
  }
  // Last logged sets of an exercise, for the "previous" column.
  function previousSets(workouts, exId) {
    const sorted = (workouts || []).slice().sort((a, b) => b.startedAt - a.startedAt);
    for (const w of sorted) {
      const ex = (w.exercises || []).find((e) => e.exId === exId && doneSets(e).length);
      if (ex) return doneSets(ex).map((s) => ({ weight: num(s.weight), reps: num(s.reps) }));
    }
    return [];
  }
  // e1RM history per workout for one exercise (for charts)
  function exerciseSeries(workouts, exId) {
    const out = [];
    (workouts || []).slice().sort((a, b) => a.startedAt - b.startedAt).forEach((w) => {
      let best = 0;
      (w.exercises || []).forEach((ex) => {
        if (ex.exId !== exId) return;
        workSets(ex).forEach((s) => { best = Math.max(best, e1rm(s.weight, s.reps)); });
      });
      if (best > 0) out.push({ t: w.startedAt, v: best });
    });
    return out;
  }

  // ---- dates (local) ----
  function pad2(n) { return String(n).padStart(2, '0'); }
  function dateKey(ts) {
    const d = new Date(ts);
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }
  function monthKey(ts) {
    const d = new Date(ts);
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1);
  }
  function parseDateKey(key) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key || '');
    if (!m) return NaN;
    return new Date(+m[1], +m[2] - 1, +m[3]).getTime();
  }
  function startOfDay(ts) {
    const d = new Date(ts); d.setHours(0, 0, 0, 0); return d.getTime();
  }
  function startOfWeek(ts) { // Monday
    const d = new Date(startOfDay(ts));
    const day = (d.getDay() + 6) % 7;
    d.setDate(d.getDate() - day);
    return d.getTime();
  }
  function addDays(ts, n) {
    const d = new Date(ts); d.setDate(d.getDate() + n); return d.getTime();
  }
  // Streak of consecutive days (ending today or yesterday) with any activity.
  function streakDays(timestamps, now) {
    const days = new Set((timestamps || []).map(dateKey));
    let cur = startOfDay(now);
    if (!days.has(dateKey(cur))) cur = addDays(cur, -1);
    let n = 0;
    while (days.has(dateKey(cur))) { n++; cur = addDays(cur, -1); }
    return n;
  }
  function weeklyBuckets(items, getTs, getVal, weeks, now) {
    const start = startOfWeek(now);
    const out = [];
    for (let i = weeks - 1; i >= 0; i--) {
      const ws = addDays(start, -7 * i);
      out.push({ start: ws, value: 0 });
    }
    (items || []).forEach((it) => {
      const ws = startOfWeek(getTs(it));
      const b = out.find((o) => o.start === ws);
      if (b) b.value += getVal(it);
    });
    return out;
  }

  // ---- cardio ----
  const CARDIO_TYPES = [
    { id: 'run', name: 'Run', met: 9.8, distance: true },
    { id: 'walk', name: 'Walk', met: 3.5, distance: true },
    { id: 'cycle', name: 'Cycling', met: 7.5, distance: true },
    { id: 'swim', name: 'Swim', met: 7.0, distance: true },
    { id: 'row', name: 'Rowing', met: 7.0, distance: true },
    { id: 'elliptical', name: 'Elliptical', met: 5.0, distance: true },
    { id: 'stairs', name: 'Stair climber', met: 9.0, distance: false },
    { id: 'hiit', name: 'HIIT', met: 8.0, distance: false },
    { id: 'skip', name: 'Skipping rope', met: 11.0, distance: false },
    { id: 'sport', name: 'Sport (cricket, football...)', met: 7.0, distance: false },
    { id: 'other', name: 'Other', met: 5.0, distance: false }
  ];
  function cardioType(id) {
    return CARDIO_TYPES.find((t) => t.id === id) || CARDIO_TYPES[CARDIO_TYPES.length - 1];
  }
  // Speed-aware MET for run / walk / cycle when distance is known (Compendium of Physical Activities, approx.)
  function cardioMet(typeId, sec, km) {
    const t = cardioType(typeId);
    const hours = sec / 3600;
    if (!(hours > 0) || !(km > 0)) return t.met;
    const kmh = km / hours;
    if (typeId === 'run') {
      if (kmh < 8) return 8.3; if (kmh < 9.7) return 9.8; if (kmh < 11.3) return 11.0;
      if (kmh < 12.9) return 11.8; if (kmh < 14.5) return 12.8; return 14.5;
    }
    if (typeId === 'walk') {
      if (kmh < 3.2) return 2.8; if (kmh < 4.8) return 3.5; if (kmh < 5.6) return 4.3; if (kmh < 6.4) return 5.0; return 7.0;
    }
    if (typeId === 'cycle') {
      if (kmh < 16) return 4.0; if (kmh < 19) return 6.8; if (kmh < 22.5) return 8.0; if (kmh < 25.7) return 10.0; return 12.0;
    }
    return t.met;
  }
  function cardioCalories(typeId, sec, km, bodyKg) {
    const kg = num(bodyKg, 70) > 0 ? num(bodyKg, 70) : 70;
    if (!(sec > 0)) return 0;
    return Math.round(cardioMet(typeId, sec, km) * kg * (sec / 3600));
  }
  // pace in sec per unit distance
  function paceSec(sec, dist) {
    if (!(sec > 0) || !(dist > 0)) return 0;
    return sec / dist;
  }
  function fmtPace(secPerUnit) {
    if (!(secPerUnit > 0) || !Number.isFinite(secPerUnit)) return '-';
    let m = Math.floor(secPerUnit / 60);
    let s = Math.round(secPerUnit % 60);
    if (s === 60) { m += 1; s = 0; }
    return m + ':' + pad2(s);
  }

  // ---- nutrition ----
  function macroKcal(p, c, f) { return 4 * num(p) + 4 * num(c) + 9 * num(f); }
  function scaleItem(it) {
    const k = num(it.mult, 1) > 0 ? num(it.mult, 1) : 1;
    return {
      kcal: num(it.kcal) * k, protein: num(it.protein) * k, carbs: num(it.carbs) * k,
      fat: num(it.fat) * k, fiber: num(it.fiber) * k, grams: num(it.grams) * k
    };
  }
  function sumItems(items) {
    const t = { kcal: 0, protein: 0, carbs: 0, fat: 0, fiber: 0, grams: 0 };
    (items || []).forEach((it) => {
      const s = scaleItem(it);
      Object.keys(t).forEach((k) => { t[k] += s[k]; });
    });
    return t;
  }
  function dayTotals(foods, key) {
    const t = { kcal: 0, protein: 0, carbs: 0, fat: 0, fiber: 0 };
    (foods || []).filter((f) => f.day === key).forEach((f) => {
      const s = sumItems(f.items);
      t.kcal += s.kcal; t.protein += s.protein; t.carbs += s.carbs; t.fat += s.fat; t.fiber += s.fiber;
    });
    return t;
  }
  // Mifflin-St Jeor
  function bmr(sex, kg, cm, age) {
    const base = 10 * num(kg) + 6.25 * num(cm) - 5 * num(age);
    return sex === 'female' ? base - 161 : base + 5;
  }
  const ACTIVITY = { sedentary: 1.2, light: 1.375, moderate: 1.55, active: 1.725, athlete: 1.9 };
  function targets(p) {
    const b = bmr(p.sex, p.kg, p.cm, p.age);
    const tdee = b * (ACTIVITY[p.activity] || 1.55);
    const adj = p.goal === 'cut' ? -0.2 : p.goal === 'bulk' ? 0.1 : 0;
    const kcal = Math.round(tdee * (1 + adj) / 10) * 10;
    const protein = Math.round(num(p.kg) * (p.goal === 'cut' ? 2.2 : 1.8));
    const fat = Math.round((kcal * 0.25) / 9);
    const carbs = Math.max(0, Math.round((kcal - protein * 4 - fat * 9) / 4));
    return { kcal, protein, carbs, fat, tdee: Math.round(tdee) };
  }

  // ---- AI result parsing ----
  function extractJson(text) {
    if (text && typeof text === 'object') return text;
    const s = String(text || '');
    try { return JSON.parse(s); } catch (e) { /* fall through */ }
    const fence = /```(?:json)?\s*([\s\S]*?)```/i.exec(s);
    if (fence) { try { return JSON.parse(fence[1]); } catch (e) { /* fall through */ } }
    const a = s.indexOf('{'), b = s.lastIndexOf('}');
    if (a >= 0 && b > a) { try { return JSON.parse(s.slice(a, b + 1)); } catch (e) { /* fall through */ } }
    return null;
  }
  function cleanStr(v, max) {
    return String(v == null ? '' : v).replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, max || 120);
  }
  function normalizeAI(raw) {
    const j = extractJson(raw);
    if (!j || typeof j !== 'object') throw new Error('The AI reply was not valid JSON.');
    const list = Array.isArray(j.items) ? j.items : Array.isArray(j) ? j : [];
    const items = list.map((it) => {
      const p = Math.max(0, num(it.protein_g != null ? it.protein_g : it.protein));
      const c = Math.max(0, num(it.carbs_g != null ? it.carbs_g : it.carbs));
      const f = Math.max(0, num(it.fat_g != null ? it.fat_g : it.fat));
      let kcal = Math.max(0, num(it.kcal != null ? it.kcal : it.calories));
      const fromMacros = macroKcal(p, c, f);
      if (!(kcal > 0) && fromMacros > 0) kcal = fromMacros;
      return {
        id: uid(),
        name: cleanStr(it.name, 80) || 'Unknown item',
        portion: cleanStr(it.portion_desc != null ? it.portion_desc : it.portion, 80),
        grams: Math.max(0, Math.round(num(it.grams))),
        kcal: Math.round(kcal),
        protein: Math.round(p * 10) / 10,
        carbs: Math.round(c * 10) / 10,
        fat: Math.round(f * 10) / 10,
        fiber: Math.round(Math.max(0, num(it.fiber_g != null ? it.fiber_g : it.fiber)) * 10) / 10,
        note: cleanStr(it.cooking_fat_note || it.note, 140),
        confidence: clamp(num(it.confidence, 0.6), 0, 1),
        mult: 1
      };
    }).filter((it) => it.name);
    if (!items.length) throw new Error(j.error ? cleanStr(j.error, 200) : 'No food was recognised. Try a clearer photo.');
    return {
      title: cleanStr(j.dish_summary || j.title, 100) || items.map((i) => i.name).join(', ').slice(0, 100),
      region: cleanStr(j.cuisine_region, 60),
      notes: cleanStr(j.hidden_fats_note, 300),
      assumptions: (Array.isArray(j.assumptions) ? j.assumptions : []).slice(0, 6).map((a) => cleanStr(a, 200)).filter(Boolean),
      question: cleanStr(j.follow_up_question, 200),
      items
    };
  }

  // ---- slang / ranks ----
  // ---- bench press ranks (plate milestones: 20 kg plates / 45 lb plates) ----
  const BENCH_IDS = ['barbell-bench', 'paused-bench'];
  // PSL-style tiers, ranked purely on bench e1RM, pinned to plate milestones.
  const BENCH_RANKS = [
    { kg: 0, lb: 0, name: 'Sub5', line: 'No bench logged yet (or under the bar plus a bit). Everyone asks "what do you bench?" Time to have an answer.' },
    { kg: 40, lb: 95, name: 'LTN', line: 'Low tier normie. The bar is moving. Every bench god started here.' },
    { kg: 60, lb: 135, name: 'MTN', line: 'Mid tier normie. One plate a side. You are officially a bencher.' },
    { kg: 80, lb: 185, name: 'HTN', line: 'High tier normie. Chest is filling the shirt and the bench queue is noticing.' },
    { kg: 100, lb: 225, name: 'Chadlite', line: 'Two plates. Chadlite bench. You are mogging most of the gym.' },
    { kg: 120, lb: 275, name: 'Chad', line: 'Two and a half plates. Full Chad. People ask you for a spot, not the other way round.' },
    { kg: 140, lb: 315, name: 'Gigachad', line: 'Three plates. The gym goes quiet when you unrack.' },
    { kg: 180, lb: 405, name: 'True Adam', line: 'Four plates. Peak of the PSL scale. Bench god status, nothing left to ascend to.' }
  ];
  // Best bench estimated 1RM from work sets of 12 reps or fewer (higher reps overestimate).
  function benchBest(workouts) {
    const best = { e1rm: 0, weight: 0, reps: 0, t: 0 };
    (workouts || []).forEach((w) => {
      (w.exercises || []).forEach((ex) => {
        if (BENCH_IDS.indexOf(ex.exId) < 0) return;
        workSets(ex).forEach((st) => {
          const r = num(st.reps), wt = num(st.weight);
          if (r > 12 || wt <= 0) return;
          const e = e1rm(wt, r);
          if (e > best.e1rm) { best.e1rm = e; best.weight = wt; best.reps = r; best.t = w.startedAt; }
        });
      });
    });
    return best;
  }
  // unit decides which plate ladder is used (kg: 60/100/140, lb: 135/225/315)
  function benchRank(e1rmKg, unit) {
    const useLb = unit === 'lb';
    const v = useLb ? e1rmKg / KG_PER_LB : e1rmKg;
    const key = useLb ? 'lb' : 'kg';
    let idx = 0;
    BENCH_RANKS.forEach((r, i) => { if (v + 1e-9 >= r[key] && (i === 0 || v > 0)) idx = i; });
    const r = BENCH_RANKS[idx], next = BENCH_RANKS[idx + 1] || null;
    return {
      name: r.name, line: r.line, index: idx,
      next: next ? next.name : null,
      nextAt: next ? next[key] : 0,
      toNext: next ? Math.max(0.1, Math.round((next[key] - v) * 10) / 10) : 0,
      unit: key
    };
  }
  // ---- ranks for every exercise ----
  // Each lift gets the same eight tiers. Its ladder is the bench ladder times a strength
  // scale (how heavy that lift typically is next to a bench press), rounded to 2.5 kg / 5 lb.
  // Weighted dips and pull-ups count body weight plus added load. Pure bodyweight moves rank on reps.
  const TIER_TAGS = ['Starting out', 'Low tier normie', 'Mid tier normie', 'High tier normie', 'Almost Chad', 'Chad', 'Gigachad', 'Top of the PSL scale'];
  const RANK_SCALE = {
    'barbell-bench': 1, 'paused-bench': 1, 'machine-chest-press': 1, 'incline-smith-press': 0.85, 'cable-fly-low-high': 0.35, 'pec-deck': 0.8,
    'db-incline-press': 0.38, 'lat-pulldown': 0.85, 'single-arm-pulldown': 0.4, 'chest-supported-tbar': 0.9, 'seated-cable-row': 0.9,
    'lat-pullover': 0.45, 'kelso-shrug': 1, 'barbell-row': 0.9, 'deadlift': 1.8, 'cable-lateral-raise': 0.12, 'machine-lateral-raise': 0.4,
    'lean-away-lateral': 0.15, 'reverse-pec-deck': 0.5, 'machine-shoulder-press': 0.7, 'ohp': 0.65, 'bayesian-curl': 0.2, 'preacher-curl': 0.4,
    'incline-db-curl': 0.18, 'hammer-curl': 0.25, 'reverse-curl': 0.4, 'overhead-cable-ext': 0.4, 'jm-press': 0.7, 'triceps-pushdown': 0.45,
    'hack-squat': 1.4, 'smith-squat': 1.3, 'leg-press': 2.5, 'bulgarian-split-squat': 0.35, 'leg-extension': 0.8, 'seated-leg-curl': 0.6,
    'lying-leg-curl': 0.5, 'sldl': 1.2, 'rdl': 1.3, 'hip-thrust': 1.8, 'hip-adduction': 0.8, 'standing-calf-raise': 1.2, 'seated-calf-raise': 0.8,
    'back-squat': 1.4, 'cable-crunch': 0.6, 'neck-flexion': 0.2, 'neck-extension': 0.25
  };
  const BW_SCALE = { 'weighted-dip': 1.2, 'pull-up': 1 };
  const EQUIP_SCALE = { Barbell: 0.9, 'Smith machine': 0.9, Machine: 0.8, Cable: 0.45, Dumbbell: 0.3, Plate: 0.2, Kettlebell: 0.3 };
  const REP_LADDER = [0, 5, 10, 15, 20, 25, 35, 50];
  // How an exercise is ranked: { type: 'load' | 'bw' | 'reps', scale }
  function rankModel(e) {
    e = e || {};
    if (BW_SCALE[e.id]) return { type: 'bw', scale: BW_SCALE[e.id] };
    if (RANK_SCALE[e.id]) return { type: 'load', scale: RANK_SCALE[e.id] };
    if (e.equip === 'Bodyweight' || e.equip === 'Other' && !EQUIP_SCALE[e.equip]) return { type: 'reps', scale: 1 };
    return { type: 'load', scale: EQUIP_SCALE[e.equip] || 0.5 };
  }
  function roundStep(v, step) { return Math.round(v / step) * step; }
  // The ladder thresholds in display units (kg, lb or reps).
  function rankLadder(model, unit) {
    if (model.type === 'reps') return { unit: 'reps', at: REP_LADDER.slice() };
    const key = unit === 'lb' ? 'lb' : 'kg';
    const step = key === 'lb' ? 5 : 2.5;
    return { unit: key, at: BENCH_RANKS.map((r, i) => (i === 0 ? 0 : Math.max(step * i, roundStep(r[key] * model.scale, step)))) };
  }
  // Best ranked value: e1RM in kg (load, or body weight + load for 'bw'), or most reps for 'reps'.
  // Sets over 15 reps are left out of e1RM because the formula overestimates them.
  function exerciseBest(workouts, e, bodyKg) {
    const m = rankModel(e);
    const best = { value: 0, weight: 0, reps: 0, t: 0 };
    (workouts || []).forEach((w) => {
      (w.exercises || []).forEach((ex) => {
        if (ex.exId !== e.id) return;
        workSets(ex).forEach((st) => {
          const r = num(st.reps), wt = num(st.weight);
          let v = 0;
          if (m.type === 'reps') v = r;
          else if (m.type === 'bw') v = r > 0 && r <= 15 ? e1rm(num(bodyKg, 70) + wt, r) : 0;
          else v = r <= 15 && wt > 0 ? e1rm(wt, r) : 0;
          if (v > best.value) { best.value = v; best.weight = wt; best.reps = r; best.t = w.startedAt; }
        });
      });
    });
    return best;
  }
  function exerciseRank(e, bestValue, unit) {
    const m = rankModel(e);
    const lad = rankLadder(m, unit);
    const v = m.type === 'reps' ? num(bestValue) : (lad.unit === 'lb' ? num(bestValue) / KG_PER_LB : num(bestValue));
    let idx = 0;
    lad.at.forEach((a, i) => { if (v + 1e-9 >= a && (i === 0 || v > 0)) idx = i; });
    const next = idx + 1 < lad.at.length ? idx + 1 : -1;
    return {
      name: BENCH_RANKS[idx].name, tag: TIER_TAGS[idx], index: idx, type: m.type,
      next: next > 0 ? BENCH_RANKS[next].name : null,
      nextAt: next > 0 ? lad.at[next] : 0,
      toNext: next > 0 ? (m.type === 'reps' ? Math.max(1, Math.ceil(lad.at[next] - v)) : Math.max(0.1, Math.round((lad.at[next] - v) * 10) / 10)) : 0,
      unit: lad.unit, ladder: lad.at
    };
  }

  // Kept for older callers: rank by bench using kg ladder.
  function rankFor(e1rmKg) { return benchRank(num(e1rmKg), 'kg'); }

  // ---- profile & reports ----
  const workoutReps = (w) => (w.exercises || []).reduce((a, ex) => a + workSets(ex).reduce((b, st) => b + num(st.reps), 0), 0);
  // metric: 'duration' (hours), 'volume' (kg), 'reps', 'workouts', 'sets'
  function workoutMetric(w, metric) {
    if (metric === 'duration') return num(w.durationSec) / 3600;
    if (metric === 'volume') return workoutVolume(w);
    if (metric === 'reps') return workoutReps(w);
    if (metric === 'sets') return workoutSetCount(w);
    return 1;
  }
  function monthStart(y, m) { return new Date(y, m, 1).getTime(); }
  function inMonth(ts, y, m) { const d = new Date(ts); return d.getFullYear() === y && d.getMonth() === m; }
  function monthSummary(workouts, y, m) {
    const list = (workouts || []).filter((w) => inMonth(w.startedAt, y, m));
    return {
      workouts: list.length,
      durationSec: list.reduce((a, w) => a + num(w.durationSec), 0),
      volume: list.reduce((a, w) => a + workoutVolume(w), 0),
      sets: list.reduce((a, w) => a + workoutSetCount(w), 0),
      reps: list.reduce((a, w) => a + workoutReps(w), 0),
      list
    };
  }
  // Last `months` calendar months ending with (y, m), oldest first.
  function monthlySeries(workouts, metric, y, m, months) {
    const out = [];
    for (let i = months - 1; i >= 0; i--) {
      const d = new Date(y, m - i, 1);
      const yy = d.getFullYear(), mm = d.getMonth();
      out.push({ y: yy, m: mm, value: (workouts || []).filter((w) => inMonth(w.startedAt, yy, mm)).reduce((a, w) => a + workoutMetric(w, metric), 0) });
    }
    return out;
  }
  // Work sets per muscle group. muscleOf(exId) gives the muscle name.
  function setsPerMuscle(workouts, muscleOf, from, to) {
    const out = {};
    (workouts || []).forEach((w) => {
      if (w.startedAt < from || w.startedAt >= to) return;
      (w.exercises || []).forEach((ex) => {
        const n = workSets(ex).length; if (!n) return;
        const mu = muscleOf(ex.exId) || 'Other';
        out[mu] = (out[mu] || 0) + n;
      });
    });
    return Object.keys(out).map((k) => ({ muscle: k, sets: out[k] })).sort((a, b) => b.sets - a.sets || a.muscle.localeCompare(b.muscle));
  }
  // Exercises by number of sessions they appeared in.
  function topExercises(workouts, from, to) {
    const out = {};
    (workouts || []).forEach((w) => {
      if (w.startedAt < from || w.startedAt >= to) return;
      const seen = {};
      (w.exercises || []).forEach((ex) => { if (workSets(ex).length && !seen[ex.exId]) { seen[ex.exId] = 1; out[ex.exId] = (out[ex.exId] || 0) + 1; } });
    });
    return Object.keys(out).map((k) => ({ exId: k, times: out[k] })).sort((a, b) => b.times - a.times || a.exId.localeCompare(b.exId));
  }
  // PRs set during a month, checked against everything logged before each session.
  function monthPRs(workouts, y, m) {
    const sorted = (workouts || []).slice().sort((a, b) => a.startedAt - b.startedAt);
    const out = [];
    sorted.forEach((w, i) => { if (inMonth(w.startedAt, y, m)) findPRs(w, sorted.slice(0, i)).forEach((p) => out.push(Object.assign({ t: w.startedAt }, p))); });
    return out;
  }
  function trainingDays(workouts, y, m) {
    const days = {};
    (workouts || []).forEach((w) => { if (inMonth(w.startedAt, y, m)) days[new Date(w.startedAt).getDate()] = true; });
    return Object.keys(days).map(Number).sort((a, b) => a - b);
  }
  // Consecutive weeks (Mon-Sun) with at least one workout, counting back from this week
  // (or from last week if nothing is logged yet this week).
  function weekStreak(workouts, now) {
    const weeks = {};
    (workouts || []).forEach((w) => { weeks[startOfWeek(w.startedAt)] = true; });
    let ws = startOfWeek(now);
    if (!weeks[ws]) ws = addDays(ws, -7);
    let n = 0;
    while (weeks[ws]) { n++; ws = addDays(ws, -7); }
    return n;
  }
  function pctChange(now, before) { return before > 0 ? Math.round(((now - before) / before) * 100) : null; }

  // The next set to do in an active workout: first unticked set, in exercise order.
  // Returns { exIndex, exUid, setId, setNo, setCount, set } or null when everything is ticked.
  function nextSet(active) {
    if (!active || !Array.isArray(active.exercises)) return null;
    for (let i = 0; i < active.exercises.length; i++) {
      const ex = active.exercises[i];
      const sets = ex.sets || [];
      const j = sets.findIndex((x) => !x.done);
      if (j >= 0) return { exIndex: i, exUid: ex.uid, exId: ex.exId, setId: sets[j].id, setNo: j + 1, setCount: sets.length, set: sets[j] };
    }
    return null;
  }

  function escapeHtml(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  const api = {
    KG_PER_LB, KM_PER_MI, uid, num, clamp, round,
    toDisplayWeight, fromDisplayWeight, toDisplayDistance, fromDisplayDistance, fmtNum,
    newClock, elapsedMs, pauseClock, resumeClock, isPaused,
    restLeftMs, pauseRest, resumeRest,
    fmtClock, fmtDurationWords, parseDuration, secToHms,
    e1rm, doneSets, workSets, workoutVolume, workoutSetCount, bestOfExercise, findPRs, previousSets, exerciseSeries,
    dateKey, monthKey, parseDateKey, startOfDay, startOfWeek, addDays, streakDays, weeklyBuckets,
    CARDIO_TYPES, cardioType, cardioMet, cardioCalories, paceSec, fmtPace,
    macroKcal, scaleItem, sumItems, dayTotals, bmr, targets, ACTIVITY,
    extractJson, normalizeAI, BENCH_IDS, BENCH_RANKS, benchBest, benchRank, rankFor, nextSet, escapeHtml,
    workoutReps, workoutMetric, monthStart, monthSummary, monthlySeries, setsPerMuscle, topExercises, monthPRs, trainingDays, weekStreak, pctChange,
    TIER_TAGS, RANK_SCALE, rankModel, rankLadder, exerciseBest, exerciseRank
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.TSL = api;
})(typeof self !== 'undefined' ? self : this);

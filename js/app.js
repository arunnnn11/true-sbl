/* True SBL: UI. */
(function () {
  'use strict';
  const T = window.TSL, D = window.TSL_DATA, AI = window.TSL_AI;
  const store = window.TSL_STORE.createStore();
  const S = () => store.get();
  const esc = T.escapeHtml;
  const $ = (sel, el) => (el || document).querySelector(sel);
  const $$ = (sel, el) => Array.from((el || document).querySelectorAll(sel));
  const app = $('#app');
  const modalRoot = $('#modal-root');
  const VIEWS = ['home', 'lift', 'cardio', 'fuel', 'progress'];
  const MEALS = [['breakfast', 'Breakfast'], ['lunch', 'Lunch'], ['snacks', 'Snacks'], ['dinner', 'Dinner']];
  const REGIONS = [['any', 'Any / mixed'], ['North Indian', 'North Indian'], ['South Indian', 'South Indian'], ['West Indian (Gujarati, Maharashtrian)', 'West Indian'], ['East Indian (Bengali, Odia, Bihari)', 'East Indian'], ['North-East Indian', 'North-East Indian']];

  const APP_VERSION = '13 (5 Dec)';
  const inClaude = !!(window.claude && typeof window.claude.use === 'function');
  let sampleFn = null, sampleLimits = null;
  let view = 'home';
  const ui = {
    fuelDay: T.dateKey(Date.now()),
    progTab: 'history',
    chartEx: null,
    picker: null,     // {mode, q, muscle, sbl}
    routineEdit: null,
    edit: null,       // food editor
    scan: null,       // {files:[], kind, note, style, region, busy, ctl, progress}
    cardioEdit: null
  };
  let observers = [];

  // ---------- icons ----------
  const IC = {
    home: '<path d="M4 10.5 12 4l8 6.5V20h-5.5v-5h-5v5H4z"/>',
    lift: '<rect x="2.5" y="9.5" width="2.5" height="5" rx=".8"/><rect x="5" y="7" width="3" height="10" rx=".9"/><rect x="16" y="7" width="3" height="10" rx=".9"/><rect x="19" y="9.5" width="2.5" height="5" rx=".8"/><path d="M8 12h8"/>',
    cardio: '<path d="M2.5 12.5h4l2-5 3.5 10 2.5-6.5 1.5 1.5h5.5"/>',
    fuel: '<path d="M3.5 12.5h17a8.5 8.5 0 0 1-17 0z"/><path d="M9 3.5c-1 1.5 1 2.5 0 4.5M13 3.5c-1 1.5 1 2.5 0 4.5"/><path d="M8 21h8"/>',
    progress: '<path d="M3.5 19.5h17"/><path d="M5 15.5l4.5-4.5 3.5 3 6.5-7"/><path d="M15.5 7h4v4"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
    play: '<path d="M7 4l13 8-13 8z"/>',
    pause: '<path d="M7 4v16M17 4v16"/>',
    check: '<path d="M4 12l5 5L20 6"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    x: '<path d="M6 6l12 12M18 6L6 18"/>',
    trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
    camera: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
    video: '<rect x="3" y="6" width="13" height="12" rx="2"/><path d="M16 10l5-3v10l-5-3"/>',
    up: '<path d="M6 15l6-6 6 6"/>',
    down: '<path d="M6 9l6 6 6-6"/>',
    left: '<path d="M15 6l-6 6 6 6"/>',
    right: '<path d="M9 6l6 6-6 6"/>',
    edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/>',
    list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
    flag: '<path d="M5 21V4h11l-2 4 2 4H5"/>',
    clock: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2 2M9 2h6"/>',
    report: '<path d="M6 3.5h9l3.5 3.5v13.5H6z"/><path d="M15 3.5V7h3.5M9 12h6M9 15.5h6M9 8.5h3"/>',
    stats: '<path d="M4 20V11M9.5 20V5M15 20v-6.5M20.5 20V8.5"/>',
    scale: '<rect x="3.5" y="3.5" width="17" height="17" rx="4"/><path d="M8.5 9.5a5 5 0 0 1 7 0l-2.2 2.6"/>',
    calendar: '<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
    share: '<path d="M12 15V3.5M7.5 8 12 3.5 16.5 8"/><path d="M5 12.5V20h14v-7.5"/>',
    user: '<circle cx="12" cy="8.5" r="4"/><path d="M4.5 20.5c1.3-4 4.2-6 7.5-6s6.2 2 7.5 6"/>',
    dots: '<circle cx="12" cy="5" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="12" cy="19" r="1.3"/>'
  };
  const icon = (n) => '<svg class="i" viewBox="0 0 24 24" aria-hidden="true">' + (IC[n] || '') + '</svg>';

  // ---------- helpers ----------
  const unit = () => S().settings.unit;
  const dunit = () => S().settings.dist;
  const wDisp = (kg) => T.fmtNum(T.toDisplayWeight(kg, unit()), 1);
  const wLabel = (kg) => wDisp(kg) + ' ' + unit();
  const dDisp = (km) => T.fmtNum(T.toDisplayDistance(km, dunit()), 2);
  const volLabel = (kg) => {
    const v = T.toDisplayWeight(kg, unit());
    return (v >= 10000 ? T.fmtNum(v / 1000, 1) + 'k' : String(Math.round(v))) + ' ' + unit();
  };
  const r0 = (n) => String(Math.round(T.num(n)));
  function allExercises() { return D.EXERCISES.concat(S().customExercises || []); }
  function exById(id) {
    return allExercises().find((e) => e.id === id) || { id, name: 'Removed exercise', muscle: 'Other', equip: '', sbl: false, cue: '' };
  }
  function fmtDate(ts, withTime) {
    const d = new Date(ts);
    const opts = { weekday: 'short', day: 'numeric', month: 'short' };
    if (d.getFullYear() !== new Date().getFullYear()) opts.year = 'numeric';
    let s = d.toLocaleDateString(undefined, opts);
    if (withTime) s += ', ' + d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
    return s;
  }
  function dayLabel(key) {
    const today = T.dateKey(Date.now());
    if (key === today) return 'Today';
    if (key === T.dateKey(T.addDays(Date.now(), -1))) return 'Yesterday';
    return fmtDate(T.parseDateKey(key));
  }
  function localInputValue(ts) {
    const d = new Date(ts);
    const p = (n) => String(n).padStart(2, '0');
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + 'T' + p(d.getHours()) + ':' + p(d.getMinutes());
  }
  function parseLocalInput(v) {
    const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(v || '');
    if (!m) return NaN;
    return new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]).getTime();
  }

  let toastTimer = null;
  function toast(msg) {
    const t = $('#toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), 2800);
  }
  function buzz(ms) { try { if (navigator.vibrate && (!navigator.userActivation || navigator.userActivation.hasBeenActive)) navigator.vibrate(ms); } catch (e) { /* ignore */ } }
  let audioCtx = null;
  function beep() {
    try {
      audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
      const o = audioCtx.createOscillator(), g = audioCtx.createGain();
      o.frequency.value = 880; g.gain.value = 0.08;
      o.connect(g); g.connect(audioCtx.destination);
      o.start(); o.stop(audioCtx.currentTime + 0.25);
    } catch (e) { /* audio not allowed */ }
  }

  // ---------- modal ----------
  let modalOnClose = null;
  function openModal(html, opts) {
    opts = opts || {};
    modalRoot.innerHTML = '<div class="modal-wrap" data-act="modal-backdrop"><div class="modal" role="dialog" aria-modal="true" aria-label="' + esc(opts.label || 'Dialog') + '">' + html + '</div></div>';
    modalOnClose = opts.onClose || null;
    const first = $('.modal [autofocus]', modalRoot) || $('.modal input, .modal button', modalRoot);
    if (first && !opts.noFocus) setTimeout(() => { try { first.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }, 30);
    return $('.modal', modalRoot);
  }
  function closeModal() {
    const cb = modalOnClose; modalOnClose = null;
    modalRoot.innerHTML = '';
    if (cb) cb();
  }
  function modalOpen() { return !!modalRoot.firstChild; }
  function head(title) {
    return '<div class="modal-head"><h2>' + esc(title) + '</h2><button class="icon-btn" data-act="close-modal" aria-label="Close">' + icon('x') + '</button></div>';
  }
  function confirmBox(title, msg, okLabel, danger) {
    return new Promise((resolve) => {
      let done = false;
      const finish = (v) => { if (done) return; done = true; resolve(v); };
      openModal(head(title) + '<p>' + esc(msg) + '</p><div class="row end" style="margin-top:16px"><button class="btn" data-act="close-modal">Cancel</button><button class="btn ' + (danger ? 'primary' : 'steel') + '" id="confirm-ok">' + esc(okLabel || 'OK') + '</button></div>', {
        label: title, onClose: () => finish(false)
      });
      $('#confirm-ok').addEventListener('click', () => { modalOnClose = null; closeModal(); finish(true); });
    });
  }

  // ---------- routing ----------
  function route() {
    const h = (location.hash || '').replace('#', '');
    view = VIEWS.indexOf(h) >= 0 ? h : 'home';
    render();
  }
  function go(v) {
    if (location.hash === '#' + v) route();
    else location.hash = v;
  }

  function renderTabs() {
    const labels = { home: 'Home', lift: 'Lift', cardio: 'Cardio', fuel: 'Fuel', progress: 'Profile' };
    $('#tabs').innerHTML = VIEWS.map((v) => {
      const live = (v === 'lift' && S().active) || (v === 'cardio' && S().cardioActive);
      return '<a href="#' + v + '"' + (v === view ? ' aria-current="page"' : '') + '>' + icon(v === 'progress' ? 'user' : v) + '<span>' + labels[v] + '</span>' + (live ? '<i class="dot" aria-label="in progress"></i>' : '') + '</a>';
    }).join('');
  }

  function render() {
    applyTheme();
    observers.forEach((o) => o.disconnect());
    observers = [];
    renderTabs();
    const fn = { home: renderHome, lift: renderLift, cardio: renderCardio, fuel: renderFuel, progress: renderProgress }[view];
    app.innerHTML = fn();
    afterRender();
    tick();
  }
  function afterRender() {
    $$('[data-chart]', app).forEach((el) => drawChart(el));
  }

  // ---------- HOME ----------
  function greeting() {
    const d = new Date(), h = d.getHours();
    if (d.getDay() === 1 && h >= 5) return 'Monday. International Chest Day. Bench.';
    if (h < 5) return 'Late-night bench thoughts. Respect.';
    if (h < 12) return 'Morning. Bench before breakfast?';
    if (h < 17) return 'Afternoon. It is bench o\'clock.';
    if (h < 21) return 'Evening. Every day is chest day.';
    return 'Night. Sleep builds bench.';
  }
  function weekStats() {
    const ws = T.startOfWeek(Date.now());
    const wk = S().workouts.filter((w) => w.startedAt >= ws);
    const cd = S().cardio.filter((c) => c.startedAt >= ws);
    return {
      sessions: wk.length,
      volume: wk.reduce((a, w) => a + T.workoutVolume(w), 0),
      cardioMin: Math.round(cd.reduce((a, c) => a + T.num(c.durationSec), 0) / 60)
    };
  }
  function benchInfo() {
    const best = T.benchBest(S().workouts);
    return { best, rank: T.benchRank(best.e1rm, unit()) };
  }
  function benchLede(b) {
    const bw = S().settings.bodyKg;
    if (!b.best.e1rm) return 'Rank: <b>Sub5</b>. No bench logged yet. Log a Barbell Bench Press set (12 reps or fewer) to get ranked. First question in any gym: what do you bench?';
    return 'Rank: <b>' + esc(b.rank.name) + '</b>. ' + esc(b.rank.line) + ' Bench ' + esc(wDisp(b.best.e1rm)) + ' ' + esc(unit()) + ' e1RM (' + T.fmtNum(b.best.e1rm / bw, 2) + 'x body weight).' +
      (b.rank.next ? ' ' + esc(T.fmtNum(b.rank.toNext, 1)) + ' ' + esc(unit()) + ' more to ' + esc(b.rank.next) + ' at ' + b.rank.nextAt + ' ' + esc(unit()) + '.' : '');
  }
  // Rank info for any exercise: best ranked value and its tier.
  function exRankInfo(exId) {
    const e = exById(exId);
    const best = T.exerciseBest(S().workouts, e, S().settings.bodyKg);
    const rank = T.exerciseRank(e, best.value, unit());
    const shown = rank.unit === 'reps' ? best.value : T.toDisplayWeight(best.value, rank.unit);
    return { e, best, rank, shown };
  }
  const rankUnitLabel = (r) => (r.unit === 'reps' ? 'reps' : r.unit);
  function rankLine(info) {
    const r = info.rank, u = rankUnitLabel(r);
    if (!info.best.value) return 'Not ranked yet. Log a work set to get placed.';
    const what = r.type === 'reps' ? 'Best ' + info.best.value + ' reps' : r.type === 'bw' ? 'e1RM ' + T.fmtNum(info.shown, 1) + ' ' + u + ' incl. body weight' : 'e1RM ' + T.fmtNum(info.shown, 1) + ' ' + u;
    return what + '. ' + (r.next ? T.fmtNum(r.toNext, 1) + ' ' + u + ' more to ' + r.next + ' at ' + r.nextAt + ' ' + u + '.' : 'Top of the ladder. Nothing left to mog.');
  }
  // The climb, drawn over the mountain art: Sub5 at the foot of the trail, True Adam at the castle.
  // Coordinates are in the art's own pixels (1438 x 2576); TRAIL follows the lit path in the picture.
  const TRAIL = [[1050, 2520], [850, 2430], [550, 2350], [800, 2260], [470, 2160], [660, 2095], [960, 1990], [860, 1955], [600, 1895], [750, 1830], [1100, 1700], [1400, 1500], [1210, 1380], [1000, 1290], [800, 1250], [560, 1180], [650, 1140], [870, 1050], [680, 990], [550, 945], [680, 910], [780, 870], [700, 760], [720, 650]];
  const TIER_AT = [1, 4, 6, 12, 14, 17, 19, 23];
  const TIER_RIGHT = [false, true, false, false, false, true, false, true];
  function trailD(from, to) {
    const p = TRAIL.slice(from, to + 1);
    let d = 'M' + p[0][0] + ' ' + p[0][1];
    for (let i = 0; i < p.length - 1; i++) {
      const p0 = p[i - 1] || p[i], p1 = p[i], p2 = p[i + 1], p3 = p[i + 2] || p2;
      d += ' C' + Math.round(p1[0] + (p2[0] - p0[0]) / 6) + ' ' + Math.round(p1[1] + (p2[1] - p0[1]) / 6) + ' ' + Math.round(p2[0] - (p3[0] - p1[0]) / 6) + ' ' + Math.round(p2[1] - (p3[1] - p1[1]) / 6) + ' ' + p2[0] + ' ' + p2[1];
    }
    return d;
  }
  function rankPath(index, ladder, value, unitLabel) {
    const n = Math.min(ladder.length, TIER_AT.length), W = 1438, H = 2576;
    const next = index + 1 < n ? index + 1 : -1;
    const pct = next > 0 ? Math.max(0, Math.min(1, (value - ladder[index]) / (ladder[next] - ladder[index]))) : 1;
    let paths = '', nodes = '', glow = '';
    if (index > 0) paths += '<path d="' + trailD(TIER_AT[0], TIER_AT[index]) + '" class="rp-done"/>';
    if (next > 0) {
      paths += '<path d="' + trailD(TIER_AT[index], TIER_AT[next]) + '" class="rp-track"/>';
      if (pct > 0) paths += '<path d="' + trailD(TIER_AT[index], TIER_AT[next]) + '" class="rp-done" pathLength="100" stroke-dasharray="' + (pct * 100).toFixed(1) + ' 100"/>';
      const q = TRAIL[TIER_AT[next]];
      glow = '<circle cx="' + q[0] + '" cy="' + q[1] + '" r="190" fill="url(#rpGlow)"/>';
    }
    T.BENCH_RANKS.slice(0, n).forEach((r, i) => {
      const [x, y] = TRAIL[TIER_AT[i]];
      const right = TIER_RIGHT[i];
      const tx = right ? x + 80 : x - 80, anchor = right ? 'start' : 'end';
      const cls = i < index ? 'done' : i === index ? 'you' : i === next ? 'next' : 'future';
      const at = i === 0 ? 'base camp' : T.fmtNum(ladder[i], 1) + ' ' + unitLabel;
      nodes += '<g class="rp-node ' + cls + '">' +
        (i === index ? '<circle cx="' + x + '" cy="' + y + '" r="62" class="rp-ring"/><text x="' + x + '" y="' + (y + 14) + '" text-anchor="middle" class="rp-you">YOU</text>' : '<circle cx="' + x + '" cy="' + y + '" r="' + (i === next ? 40 : 30) + '"/>') +
        '<text x="' + tx + '" y="' + (y - 6) + '" text-anchor="' + anchor + '" class="rp-name">' + esc(r.name) + '</text>' +
        '<text x="' + tx + '" y="' + (y + 56) + '" text-anchor="' + anchor + '" class="rp-at">' + esc(at) + (i === next ? ' · ' + esc(T.fmtNum(Math.max(0, ladder[i] - value), 1)) + ' ' + esc(unitLabel) + ' to go' : '') + '</text></g>';
    });
    const label = 'Rank path: you are ' + T.BENCH_RANKS[index].name + (next > 0 ? ', next is ' + T.BENCH_RANKS[next].name + ' at ' + T.fmtNum(ladder[next], 1) + ' ' + unitLabel : ', top tier');
    return '<div class="rank-path"><svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(label) + '"><defs>' +
      '<radialGradient id="rpGlow"><stop offset="0" stop-color="#e3edff" stop-opacity=".55"/><stop offset="1" stop-color="#e3edff" stop-opacity="0"/></radialGradient></defs>' +
      '<image href="img/rank-mountain.jpg" x="0" y="0" width="' + W + '" height="' + H + '" preserveAspectRatio="xMidYMid slice"/>' +
      glow + paths + nodes + '</svg></div>';
  }
  function benchPath(b) {
    const key = b.rank.unit;
    const ladder = T.BENCH_RANKS.map((r) => r[key]);
    return rankPath(b.rank.index, ladder, key === 'lb' ? b.best.e1rm / T.KG_PER_LB : b.best.e1rm, key);
  }
  function ring(value, target) {
    const pct = target > 0 ? Math.min(1, value / target) : 0;
    const over = target > 0 && value > target;
    const C = 2 * Math.PI * 52;
    return '<svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="52" fill="none" stroke="var(--line)" stroke-width="8"/>' +
      (pct > 0 ? '<circle cx="60" cy="60" r="52" fill="none" stroke="' + (over ? 'var(--danger)' : 'var(--accent)') + '" stroke-width="8" stroke-linecap="round" stroke-dasharray="' + (C * pct).toFixed(1) + ' ' + C.toFixed(1) + '"/>' : '') + '</svg>';
  }
  function renderHome() {
    const s = S();
    const tot = T.dayTotals(s.foods, T.dateKey(Date.now()));
    const tg = s.settings.targets;
    const b = benchInfo();
    const streak = T.streakDays(s.workouts.map((w) => w.startedAt).concat(s.cardio.map((c) => c.startedAt)), Date.now());
    const wk = weekStats();
    const left = Math.round(tg.kcal - tot.kcal);
    const nextR = nextRoutine();
    let html = '';
    if (s.active) html += activeBanner();
    if (s.cardioActive) html += '<a class="banner" href="#cardio" style="background:var(--steel);margin-top:10px">' + icon('cardio') + '<span>' + esc(T.cardioType(s.cardioActive.type).name) + (T.isPaused(s.cardioActive.clock) ? ' (paused)' : ' in progress') + '</span><span class="num" data-clock="cardio">0:00</span></a>';
    html += '<section class="card" style="margin-top:' + (s.active || s.cardioActive ? '14px' : '0') + '"><div class="hero"><div>' +
      '<h1>' + esc(greeting()) + '</h1>' +
      '<p class="lede">' + benchLede(b) + '</p>' +
      '<div class="row"><span class="badge">Bench ' + (b.best.e1rm ? esc(wLabel(b.best.e1rm)) : 'unranked') + '</span><span class="badge steel">' + streak + ' day streak</span><span class="badge steel">' + s.workouts.length + ' session' + (s.workouts.length === 1 ? '' : 's') + '</span></div></div>' +
      '<div class="ring">' + ring(tot.kcal, tg.kcal) + '<div class="center"><b>' + Math.round(Math.abs(left)) + '</b><span class="tiny muted">' + (left >= 0 ? 'kcal left' : 'kcal over') + '</span></div></div></div></section>';
    html += '<section class="card"><h2>Today\'s fuel</h2>' + macroBars(tot, tg) + '<p class="small muted" style="margin:10px 0 0">' + esc(fuelLine(tot, tg)) + '</p></section>';
    html += '<div class="section-title"><h2>Quick start</h2></div><div class="quick">' +
      (s.active ? '<a class="btn primary" href="#lift">' + icon('play') + 'Resume workout</a>' :
        (nextR ? '<button class="btn primary" data-act="start-routine" data-id="' + esc(nextR.id) + '">' + icon('play') + 'Start ' + esc(nextR.name) + '</button>' : '') +
        '<button class="btn" data-act="start-empty">' + icon('lift') + 'Empty workout</button>') +
      '<button class="btn" data-act="open-scan">' + icon('camera') + 'Scan food with AI</button>' +
      '<a class="btn" href="#cardio">' + icon('cardio') + 'Log cardio</a></div>';
    html += '<div class="section-title"><h2>This week</h2></div><div class="stats">' +
      '<div class="stat"><b>' + wk.sessions + '</b><span>lift sessions</span></div>' +
      '<div class="stat"><b>' + esc(volLabel(wk.volume)) + '</b><span>volume moved</span></div>' +
      '<div class="stat"><b>' + wk.cardioMin + '</b><span>cardio minutes</span></div></div>';
    const last = s.workouts.slice().sort((a, b) => b.startedAt - a.startedAt)[0];
    if (last) {
      html += '<div class="section-title"><h2>Last session</h2><a href="#progress" class="small">History</a></div>' + workoutRow(last, true);
    } else {
      html += '<div class="card empty" style="margin-top:14px"><b>It\'s never over.</b>Start SBL Bench Day, log your bench and get ranked.</div>';
    }
    return html;
  }
  function activeBanner() {
    const a = S().active;
    return '<a class="banner" href="#lift">' + icon(T.isPaused(a.clock) ? 'pause' : 'lift') + '<span>' + esc(a.name) + (T.isPaused(a.clock) ? ' (paused)' : ' in progress') + '</span><span class="num" data-clock="workout">0:00</span></a>';
  }
  function macroBars(tot, tg) {
    const row = (label, v, t, u) => {
      const pct = t > 0 ? Math.min(100, (v / t) * 100) : 0;
      return '<div class="macro"><span>' + label + '</span><div class="bar' + (v > t && t > 0 ? ' over' : '') + '"><i style="width:' + pct.toFixed(1) + '%"></i></div><span class="num">' + Math.round(v) + ' / ' + Math.round(t) + u + '</span></div>';
    };
    return row('Calories', tot.kcal, tg.kcal, '') + row('Protein', tot.protein, tg.protein, 'g') + row('Carbs', tot.carbs, tg.carbs, 'g') + row('Fat', tot.fat, tg.fat, 'g');
  }
  function fuelLine(tot, tg) {
    if (tot.kcal === 0) return 'Nothing logged yet. Scan your first plate.';
    if (tot.protein < tg.protein * 0.8) return 'Protein maxxing needed: ' + Math.round(tg.protein - tot.protein) + ' g to go. Your bench is built in the kitchen: paneer, dal, eggs, chicken, whey.';
    if (tot.kcal > tg.kcal * 1.08) return 'Over target today. Call it a bench bulk. Tomorrow we are so back.';
    return 'Macros locked in. Your bench says thank you.';
  }
  function nextRoutine() {
    const rs = S().routines;
    if (!rs.length) return null;
    const last = S().workouts.filter((w) => w.routineId).sort((a, b) => b.startedAt - a.startedAt)[0];
    if (!last) return rs[0];
    const i = rs.findIndex((r) => r.id === last.routineId);
    return i < 0 ? rs[0] : rs[(i + 1) % rs.length];
  }

  // ---------- LIFT ----------
  function renderLift() {
    if (S().active) return renderActive();
    const s = S();
    let html = '<h1>Lift</h1><p class="muted">Science-based lifting: low volume, stretch-focused, 4-8 reps at 0-2 reps in reserve. Your rank comes from your bench press, so log it.</p>';
    html += '<div class="quick" style="margin-top:12px"><button class="btn primary" data-act="start-empty">' + icon('plus') + 'Empty workout</button><button class="btn" data-act="open-library">' + icon('list') + 'Exercise library</button></div>';
    html += '<div class="section-title"><h2>Routines</h2><button class="btn sm" data-act="new-routine">' + icon('plus') + 'New</button></div>';
    if (!s.routines.length) html += '<div class="card empty"><b>No routines</b>Create one, or restore the SBL presets in Settings.</div>';
    s.routines.forEach((r) => {
      const names = r.exercises.map((e) => exById(e.exId).name);
      const sets = r.exercises.reduce((a, e) => a + T.num(e.sets), 0);
      html += '<section class="card"><div class="row between" style="align-items:flex-start"><div class="grow"><h3>' + esc(r.name) + '</h3>' +
        '<p class="small muted" style="margin:4px 0 0">' + r.exercises.length + ' exercises, ' + sets + ' sets' + (r.builtin ? ' &middot; SBL preset' : '') + '</p></div>' +
        '<button class="icon-btn" data-act="edit-routine" data-id="' + esc(r.id) + '" aria-label="Edit ' + esc(r.name) + '">' + icon('edit') + '</button></div>' +
        '<p class="small" style="margin:8px 0 12px">' + esc(names.join(', ')) + '</p>' +
        '<button class="btn primary block" data-act="start-routine" data-id="' + esc(r.id) + '">' + icon('play') + 'Start routine</button></section>';
    });
    return html;
  }

  function newSet(prev) {
    return { id: T.uid(), weight: prev ? prev.weight : '', reps: '', rir: '', type: 'normal', done: false, prevReps: prev ? prev.reps : '' };
  }
  function makeExercise(exId, nSets, reps, rest) {
    const prev = T.previousSets(S().workouts, exId);
    const sets = [];
    for (let i = 0; i < Math.max(1, nSets || 1); i++) sets.push(newSet(prev[i] || prev[prev.length - 1] || null));
    return { uid: T.uid(), exId, notes: '', target: reps || '', restSec: rest || S().settings.restSec, sets };
  }
  async function startWorkout(routine) {
    if (S().active) {
      const ok = await confirmBox('Workout already running', 'You have a session in progress. Discard it and start a new one?', 'Discard and start', true);
      if (!ok) return;
    }
    const now = Date.now();
    store.commit((s) => {
      s.active = {
        id: T.uid(), name: routine ? routine.name : 'Workout ' + fmtDate(now), routineId: routine ? routine.id : null,
        clock: T.newClock(now), rest: null,
        exercises: routine ? routine.exercises.map((e) => makeExercise(e.exId, e.sets, e.reps, e.rest)) : []
      };
    });
    const hasBench = routine && routine.exercises.some((e) => T.BENCH_IDS.indexOf(e.exId) >= 0);
    toast(hasBench ? 'Bench day. Unrack with aura.' : routine ? 'Session started. Time to ascend.' : 'Empty session started. Add exercises.');
    go('lift');
  }

  function wkStats(a) {
    let vol = 0, sets = 0;
    a.exercises.forEach((ex) => { T.workSets(ex).forEach((st) => { vol += T.num(st.weight) * T.num(st.reps); sets++; }); });
    return { vol, sets };
  }
  function fmtLive(ms) {
    const t = Math.max(0, Math.floor(ms / 1000));
    const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), sec = t % 60;
    if (h) return h + 'h ' + String(m).padStart(2, '0') + 'min';
    return (m ? m + 'min ' : '') + sec + 's';
  }
  function restLabel(sec) {
    sec = T.num(sec);
    if (!sec) return 'OFF';
    return Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0');
  }
  function renderActive() {
    const a = S().active;
    const paused = T.isPaused(a.clock);
    const st = wkStats(a);
    let html = '<div class="wk-head' + (paused ? ' paused' : '') + '">' +
      '<div class="wk-bar"><button class="icon-btn round" data-act="wk-collapse" aria-label="Minimise workout">' + icon('down') + '</button>' +
      '<span class="wk-title">Log Workout</span>' +
      (paused ? '<button class="icon-btn round accent" data-act="resume-workout" aria-label="Resume workout">' + icon('play') + '</button>' : '<button class="icon-btn round" data-act="pause-workout" aria-label="Pause workout">' + icon('pause') + '</button>') +
      '<button class="icon-btn round" data-act="rest-menu" aria-label="Rest timer">' + icon('clock') + '</button>' +
      '<button class="btn primary pill" data-act="finish-workout">Finish</button></div>' +
      '<div class="wk-stats"><div><span>Duration</span><b class="accent-ink" data-clock="workout">0s</b></div><div><span>Volume</span><b data-wk="vol">' + esc(volLabel(st.vol)) + '</b></div><div><span>Sets</span><b data-wk="sets">' + st.sets + '</b></div></div>' +
      (paused ? '<div class="paused-note">' + icon('pause') + 'Paused. Timer and rest are frozen. Aura preserved.</div>' : '') +
      (a.rest ? '<div class="rest"><span>Rest</span><span class="num" data-clock="rest">0:00</span><button class="btn sm" data-act="rest-adj" data-d="-15">-15s</button><button class="btn sm" data-act="rest-adj" data-d="15">+15s</button><button class="btn sm" data-act="rest-skip">Skip</button></div>' : '') +
      '</div>';
    html += '<input class="wk-name" type="text" value="' + esc(a.name) + '" data-wk="name" aria-label="Workout name">';
    if (!a.exercises.length) html += '<div class="card empty"><b>Empty session</b>Add your first exercise. SBL picks are marked.</div>';
    a.exercises.forEach((ex, i) => { html += exerciseCard(ex, i, a.exercises.length); });
    html += '<button class="btn primary block tall" style="margin-top:18px" data-act="open-picker" data-mode="active">' + icon('plus') + 'Add Exercise</button>';
    html += '<div class="grid2" style="margin-top:10px"><button class="btn block tall" data-act="open-settings">' + icon('gear') + 'Settings</button><button class="btn danger block tall" data-act="discard-workout">Discard Workout</button></div>';
    return html;
  }
  function exerciseCard(ex, i, n) {
    const e = exById(ex.exId);
    const ids = 'data-ex="' + esc(ex.uid) + '"';
    let html = '<section class="ex-card ex-block" ' + ids + '><div class="ex-top"><span class="ex-avatar" aria-hidden="true">' + esc((e.name || '?').slice(0, 1)) + '</span>' +
      '<div class="grow"><h3 class="ex-name">' + esc(e.name) + '</h3>' +
      '<div class="row tiny muted" style="gap:6px">' + (e.sbl ? '<span class="badge">SBL</span>' : '') + rankBadge(ex.exId) + '<span>' + esc(e.muscle) + '</span>' + (ex.target ? '<span>&middot; target ' + esc(ex.target) + ' reps</span>' : '') + '</div></div>' +
      '<button class="icon-btn ghost-btn" data-act="ex-menu" data-i="' + i + '" aria-label="Exercise options">' + icon('dots') + '</button></div>' +
      '<div class="row ex-chips"><button class="chip" data-act="ex-rest" ' + ids + '>' + icon('clock') + 'Rest: ' + restLabel(ex.restSec) + '</button>' +
      '<button class="chip" data-act="ex-note" ' + ids + '>' + icon('edit') + 'Note</button></div>';
    if (ex.showNote || ex.notes) html += '<input type="text" class="ex-note" placeholder="Seat height, grip, cues..." value="' + esc(ex.notes) + '" data-exn="' + esc(ex.uid) + '" aria-label="Exercise notes">';
    html += '<table class="sets"><thead><tr><th class="col-set">SET</th><th class="col-prev">PREVIOUS</th><th>' + esc(unit().toUpperCase()) + '</th><th>REPS</th><th class="col-chk">' + icon('check') + '</th></tr></thead><tbody>';
    let workNo = 0;
    ex.sets.forEach((st, j) => {
      const warm = st.type === 'warmup';
      if (!warm) workNo++;
      const sid = ids + ' data-set="' + esc(st.id) + '"';
      const prev = T.previousSets(S().workouts, ex.exId);
      const p = prev[j] || null;
      html += '<tr class="' + (st.done ? 'done' : '') + '" data-set="' + esc(st.id) + '">' +
        '<td><button class="setno' + (warm ? ' warm' : '') + '" data-act="set-menu" ' + sid + ' aria-label="Set options">' + (warm ? 'W' : workNo) + (st.rir !== '' && st.rir != null ? '<small>@' + esc(st.rir) + '</small>' : '') + '</button></td>' +
        '<td class="prev">' + esc(prevText(ex.exId, j)) + '</td>' +
        '<td><input type="number" inputmode="decimal" step="any" min="0" placeholder="' + esc(p && p.weight ? wDisp(p.weight) : '0') + '" value="' + esc(st.weight === '' ? '' : wDisp(st.weight)) + '" data-sf="weight" ' + sid + ' aria-label="Weight in ' + esc(unit()) + '"></td>' +
        '<td><input type="number" inputmode="numeric" step="1" min="0" placeholder="' + esc(st.prevReps || String(ex.target || '').split('-')[0] || '') + '" value="' + esc(st.reps) + '" data-sf="reps" ' + sid + ' aria-label="Reps"></td>' +
        '<td><button class="chk" data-act="set-done" ' + sid + ' aria-pressed="' + (st.done ? 'true' : 'false') + '" aria-label="Mark set done">' + icon('check') + '</button></td></tr>';
    });
    html += '</tbody></table><button class="btn block addset" data-act="set-add" ' + ids + '>' + icon('plus') + 'Add Set</button></section>';
    return html;
  }
  function rankBadge(exId) {
    const info = exRankInfo(exId);
    return info.best.value ? '<span class="badge rank" title="' + esc(info.rank.tag) + '">' + esc(info.rank.name) + '</span>' : '';
  }
  function updateWkStats() {
    const a = S().active; if (!a) return;
    const st = wkStats(a);
    const v = $('[data-wk="vol"]'), n = $('[data-wk="sets"]');
    if (v) v.textContent = volLabel(st.vol);
    if (n) n.textContent = String(st.sets);
  }
  function sheet(title, items) {
    openModal(head(title) + '<div class="sheet">' + items.map((it) => it.html || ('<button class="btn block sheet-btn' + (it.danger ? ' danger' : '') + (it.on ? ' on' : '') + '" ' + it.attrs + '>' + (it.icon ? icon(it.icon) : '') + esc(it.label) + '</button>')).join('') + '</div>', { label: title, noFocus: true });
  }
  function prevText(exId, j) {
    const p = T.previousSets(S().workouts, exId)[j];
    if (!p) return '-';
    return (p.weight ? wDisp(p.weight) + ' x ' : '') + p.reps;
  }
  function findSet(exUid, setId) {
    const a = S().active; if (!a) return {};
    const ex = a.exercises.find((e) => e.uid === exUid);
    const st = ex ? ex.sets.find((x) => x.id === setId) : null;
    return { ex, st };
  }

  // Tick or untick a set. onlyTick: never untick (used by the lock-screen card).
  function toggleSet(exUid, setId, onlyTick) {
    const { ex, st } = findSet(exUid, setId); if (!st) return false;
    if (st.done && onlyTick) return false;
    if (!st.done) {
      if (st.reps === '' || st.reps == null) {
        const fallback = T.num(st.prevReps, 0);
        if (fallback > 0) st.reps = fallback;
        else { toast('Enter reps first.'); return false; }
      }
      if (T.num(st.reps) <= 0) { toast('Reps must be above 0.'); return false; }
      if (st.weight === '') st.weight = 0;
    }
    const nowDone = !st.done;
    store.commit(() => { st.done = nowDone; });
    refreshExercise(ex.uid);
    if (nowDone) {
      const rest = st.type === 'warmup' ? Math.min(60, ex.restSec) : ex.restSec;
      if (rest > 0) { startRest(rest); refreshActiveHead(); }
      buzz(30);
    }
    return true;
  }

  // ---------- lock-screen workout card (system notification) ----------
  const LOCK_KEY = 'truesbl:lockcard';
  const LOCK_TAG = 'truesbl-workout';
  const lockSupported = () => !inClaude && 'Notification' in window && 'serviceWorker' in navigator && window.top === window;
  const lockOn = () => { try { return lockSupported() && localStorage.getItem(LOCK_KEY) === '1' && Notification.permission === 'granted'; } catch (e) { return false; } };
  let lockLast = 0;
  function lockCardContent() {
    const a = S().active; if (!a) return null;
    const now = Date.now();
    const mins = Math.floor(T.elapsedMs(a.clock, now) / 60000);
    const paused = T.isPaused(a.clock);
    const n = T.nextSet(a);
    const title = (paused ? 'Paused' : 'Workout') + ' \u00b7 ' + mins + ' min';
    if (!n) return { title, body: 'Every set is ticked. Open the app and hit Finish.', data: null };
    const e = exById(n.exId);
    const st = n.set;
    const reps = st.reps !== '' && st.reps != null ? st.reps : (st.prevReps || '');
    const load = (st.weight !== '' && st.weight != null ? wLabel(st.weight) : '- ' + unit()) + ' x ' + (reps === '' ? '?' : reps) + ' reps';
    return { title, body: e.name + '\nSet ' + n.setNo + ' of ' + n.setCount + (st.type === 'warmup' ? ' (warm-up)' : '') + '\n' + load, data: { exUid: n.exUid, setId: n.setId, canTick: reps !== '' && T.num(reps) > 0 } };
  }
  async function showLockCard() {
    if (!lockOn() || !S().active) return false;
    const c = lockCardContent(); if (!c) return false;
    try {
      const reg = await navigator.serviceWorker.ready;
      const opts = { tag: LOCK_TAG, body: c.body, icon: 'icon-512.png', badge: 'icon-512.png', silent: true, renotify: false, timestamp: S().active.clock.startedAt, data: c.data || {} };
      if (c.data && c.data.canTick && (Notification.maxActions || 0) > 0) opts.actions = [{ action: 'tick', title: 'Done set \u2713' }];
      await reg.showNotification(c.title, opts);
      lockLast = Date.now();
      return true;
    } catch (e) { return false; }
  }
  async function hideLockCard() {
    if (!lockSupported()) return;
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      if (!reg) return;
      (await reg.getNotifications({ tag: LOCK_TAG })).forEach((n) => n.close());
    } catch (e) { /* ignore */ }
  }
  function lockTickFromCard(d) {
    if (!d || !S().active) return;
    if (toggleSet(d.exUid, d.setId, true)) toast('Set ticked from your lock screen.');
    if (document.hidden) showLockCard(); else hideLockCard();
  }
  async function toggleLockCard() {
    if (!lockSupported()) { toast('This needs the installed app (Add to Home Screen), not a browser tab inside Claude.'); return; }
    let on = false; try { on = localStorage.getItem(LOCK_KEY) === '1'; } catch (e) { /* ignore */ }
    if (on) { try { localStorage.removeItem(LOCK_KEY); } catch (e) { /* ignore */ } hideLockCard(); toast('Lock-screen card off.'); openSettings(); return; }
    let perm = Notification.permission;
    if (perm === 'default') { try { perm = await Notification.requestPermission(); } catch (e) { perm = 'denied'; } }
    if (perm !== 'granted') { toast('Notifications are blocked. Allow them for True SBL in your phone settings.'); return; }
    try { localStorage.setItem(LOCK_KEY, '1'); } catch (e) { /* ignore */ }
    toast('Lock-screen card on. It shows up when you leave the app mid-workout.');
    openSettings();
  }

  function pauseWorkout() {
    const now = Date.now();
    store.commit((s) => { s.active.clock = T.pauseClock(s.active.clock, now); s.active.rest = T.pauseRest(s.active.rest, now); });
    toast('Paused. Timer frozen.');
    render();
  }
  function resumeWorkout() {
    const now = Date.now();
    store.commit((s) => { s.active.clock = T.resumeClock(s.active.clock, now); s.active.rest = T.resumeRest(s.active.rest, now); });
    toast('Resumed. We are so back.');
    render();
  }
  function startRest(sec) {
    const now = Date.now();
    const paused = T.isPaused(S().active.clock);
    store.commit((s) => {
      s.active.rest = { endsAt: now + sec * 1000, total: sec * 1000, pausedLeft: paused ? sec * 1000 : null };
    });
  }
  async function finishWorkout() {
    const a = S().active;
    const done = a.exercises.reduce((n, ex) => n + T.doneSets(ex).length, 0);
    if (!done) {
      const ok = await confirmBox('No sets completed', 'Tick at least one set to save this session. Discard it instead?', 'Discard session', true);
      if (ok) { store.commit((s) => { s.active = null; }); toast('Session discarded.'); render(); }
      return;
    }
    const unfinished = a.exercises.reduce((n, ex) => n + ex.sets.filter((x) => !x.done).length, 0);
    if (unfinished) {
      const ok = await confirmBox('Finish session?', unfinished + ' set' + (unfinished === 1 ? ' is' : 's are') + ' not ticked and will not be saved.', 'Finish', false);
      if (!ok) return;
    }
    const now = Date.now();
    const durationSec = Math.round(T.elapsedMs(a.clock, now) / 1000);
    const w = {
      id: a.id, name: (a.name || '').trim() || 'Workout', routineId: a.routineId || null,
      startedAt: a.clock.startedAt, endedAt: now, durationSec,
      exercises: a.exercises.map((ex) => ({
        exId: ex.exId, notes: ex.notes || '',
        sets: T.doneSets(ex).map((x) => ({ weight: T.num(x.weight), reps: Math.round(T.num(x.reps)), rir: x.rir === '' ? null : T.num(x.rir), type: x.type, done: true }))
      })).filter((ex) => ex.sets.length)
    };
    const prior = S().workouts.slice();
    const prs = T.findPRs(w, prior);
    const benchBefore = T.benchBest(prior).e1rm;
    w.prs = prs.length;
    store.commit((s) => { s.workouts.push(w); s.active = null; });
    render();
    showSummary(w, prs, benchBefore, prior);
  }
  function showSummary(w, prs, benchBefore, prior) {
    const bw = S().settings.bodyKg;
    const ups = (prior ? w.exercises : []).filter((ex) => T.BENCH_IDS.indexOf(ex.exId) < 0).map((ex) => {
      const e = exById(ex.exId);
      const before = T.exerciseRank(e, T.exerciseBest(prior, e, bw).value, unit());
      const after = T.exerciseRank(e, T.exerciseBest(prior.concat([w]), e, bw).value, unit());
      return after.index > before.index ? { e, after } : null;
    }).filter(Boolean);
    const upList = ups.map((u) => '<li><div class="meta"><b>' + esc(u.e.name) + '</b><span class="small muted">Ranked up to ' + esc(u.after.name) + ' (' + esc(u.after.tag) + ')</span></div><span class="badge rank">' + esc(u.after.name) + '</span></li>').join('');
    const rankBefore = T.benchRank(benchBefore || 0, unit());
    const b = benchInfo();
    const rank = b.rank;
    const benchPR = b.best.e1rm > (benchBefore || 0) + 0.01;
    const rankUp = rank.index > rankBefore.index;
    const benchLine = rankUp ? '<div class="paused-note">RANKED UP: ' + esc(rank.name) + '. ' + esc(rank.line) + '</div>' :
      benchPR ? '<div class="paused-note">NEW BENCH PR: ' + esc(wLabel(b.best.e1rm)) + ' e1RM. You mog.</div>' : '';
    const prList = prs.map((p) => '<li><div class="meta"><b>' + esc(exById(p.exId).name) + '</b><span class="small muted">' +
      (p.kind === 'weight' ? 'Heaviest weight: ' + esc(wLabel(p.value)) : p.kind === 'e1rm' ? 'Best estimated 1RM: ' + esc(wLabel(p.value)) : 'Most reps: ' + p.value) + '</span></div><span class="badge">PR</span></li>').join('');
    openModal(head('Session locked in') +
      '<p>' + (prs.length ? 'You mogged your past self with ' + prs.length + ' PR' + (prs.length === 1 ? '' : 's') + '. Gains maxxing confirmed.' : 'Solid work. Consistency is how you ascend.') + '</p>' +
      '<div class="stats" style="margin:12px 0"><div class="stat"><b>' + esc(T.fmtDurationWords(w.durationSec)) + '</b><span>time</span></div><div class="stat"><b>' + esc(volLabel(T.workoutVolume(w))) + '</b><span>volume</span></div><div class="stat"><b>' + T.workoutSetCount(w) + '</b><span>work sets</span></div></div>' +
      benchLine + (upList ? '<ul class="list">' + upList + '</ul>' : '') + (prList ? '<ul class="list">' + prList + '</ul>' : '') +
      '<p class="small muted" style="margin-top:10px">' + benchLede(b) + '</p>' +
      '<div class="row end" style="margin-top:12px"><button class="btn" data-act="save-as-routine" data-id="' + esc(w.id) + '">Save as routine</button><button class="btn primary" data-act="close-modal">Done</button></div>', { label: 'Workout summary' });
  }

  // ---------- exercise picker / library ----------
  function openPicker(mode) {
    ui.picker = { mode, q: '', muscle: 'All', sbl: S().settings.sblOnly };
    openModal(head(mode === 'browse' ? 'Exercise library' : 'Add exercise') +
      '<input type="search" placeholder="Search exercises" data-pk="q" aria-label="Search exercises" autofocus>' +
      '<div class="row between" style="margin:10px 0"><label class="row small" style="gap:6px"><input type="checkbox" data-pk="sbl"' + (ui.picker.sbl ? ' checked' : '') + '> SBL set only</label>' +
      '<button class="btn sm" data-act="custom-ex">' + icon('plus') + 'Custom exercise</button></div>' +
      '<div class="chips" id="pk-chips"></div><ul class="list" id="pk-list" style="margin-top:8px"></ul>', {
      label: 'Exercises', onClose: mode === 'routine' ? () => { if (ui.routineEdit) showRoutineEditor(); } : null });
    renderPicker();
  }
  function renderPicker() {
    const p = ui.picker; if (!p) return;
    const muscles = ['All'].concat(Array.from(new Set(allExercises().map((e) => e.muscle))));
    const chips = $('#pk-chips'); if (!chips) return;
    chips.innerHTML = muscles.map((m) => '<button data-act="pk-muscle" data-m="' + esc(m) + '" aria-pressed="' + (p.muscle === m) + '">' + esc(m) + '</button>').join('');
    const q = p.q.trim().toLowerCase();
    const list = allExercises().filter((e) => (p.muscle === 'All' || e.muscle === p.muscle) && (!p.sbl || e.sbl) && (!q || (e.name + ' ' + e.muscle + ' ' + e.equip).toLowerCase().indexOf(q) >= 0));
    $('#pk-list').innerHTML = list.length ? list.map((e) => '<li><div class="meta"><b>' + esc(e.name) + '</b><span class="small muted">' + esc(e.muscle) + ' &middot; ' + esc(e.equip) + (e.custom ? ' &middot; custom' : '') + '</span>' + (e.cue ? '<div class="tiny muted">' + esc(e.cue) + '</div>' : '') + '</div>' +
      (e.sbl ? '<span class="badge">SBL</span>' : '') +
      (p.mode === 'browse' ? (e.custom ? '<button class="icon-btn" data-act="del-custom-ex" data-id="' + esc(e.id) + '" aria-label="Delete custom exercise">' + icon('trash') + '</button>' : '') :
        '<button class="icon-btn" data-act="pick-ex" data-id="' + esc(e.id) + '" aria-label="Add ' + esc(e.name) + '">' + icon('plus') + '</button>') + '</li>').join('') :
      '<li class="muted">No match. Add it as a custom exercise.</li>';
  }
  function pickExercise(id) {
    const mode = ui.picker && ui.picker.mode;
    if (mode === 'active') {
      store.commit((s) => { if (s.active) s.active.exercises.push(makeExercise(id, 3, '4-8', s.settings.restSec)); });
      closeModal(); ui.picker = null;
      toast(exById(id).name + ' added.');
      render();
    } else if (mode === 'routine' && ui.routineEdit) {
      ui.routineEdit.exercises.push({ exId: id, sets: 3, reps: '4-8', rest: S().settings.restSec });
      ui.picker = null;
      showRoutineEditor();
    }
  }
  function customExerciseForm() {
    const back = ui.picker ? ui.picker.mode : 'browse';
    const muscles = Array.from(new Set(D.EXERCISES.map((e) => e.muscle))).concat(['Other']);
    openModal(head('Custom exercise') +
      '<div class="stack"><label class="f">Name<input type="text" id="cx-name" maxlength="60" autofocus></label>' +
      '<div class="grid2"><label class="f">Muscle<select id="cx-muscle">' + muscles.map((m) => '<option>' + esc(m) + '</option>').join('') + '</select></label>' +
      '<label class="f">Equipment<select id="cx-equip">' + ['Machine', 'Cable', 'Barbell', 'Dumbbell', 'Smith machine', 'Bodyweight', 'Plate', 'Other'].map((m) => '<option>' + m + '</option>').join('') + '</select></label></div>' +
      '<label class="row small" style="gap:6px"><input type="checkbox" id="cx-sbl"> Counts as SBL (stretch-focused, stable)</label></div>' +
      '<div class="row end" style="margin-top:16px"><button class="btn" data-act="cx-cancel" data-back="' + esc(back) + '">Back</button><button class="btn primary" data-act="cx-save" data-back="' + esc(back) + '">Save exercise</button></div>', { label: 'Custom exercise', onClose: () => backFromCustom(back) });
  }

  // ---------- routine editor ----------
  function editRoutine(id) {
    const r = id ? S().routines.find((x) => x.id === id) : null;
    ui.routineEdit = r ? JSON.parse(JSON.stringify(r)) : { id: null, name: '', note: '', exercises: [] };
    showRoutineEditor();
  }
  function showRoutineEditor() {
    const r = ui.routineEdit;
    const rows = r.exercises.map((e, i) => '<li style="display:block"><div class="row between"><b>' + esc(exById(e.exId).name) + '</b><span class="row" style="gap:4px">' +
      '<button class="icon-btn" data-act="re-up" data-i="' + i + '" aria-label="Move up"' + (i === 0 ? ' disabled' : '') + '>' + icon('up') + '</button>' +
      '<button class="icon-btn" data-act="re-down" data-i="' + i + '" aria-label="Move down"' + (i === r.exercises.length - 1 ? ' disabled' : '') + '>' + icon('down') + '</button>' +
      '<button class="icon-btn" data-act="re-del" data-i="' + i + '" aria-label="Remove">' + icon('trash') + '</button></span></div>' +
      '<div class="grid3" style="margin-top:6px"><label class="f">Sets<input type="number" min="1" max="10" step="1" inputmode="numeric" value="' + esc(e.sets) + '" data-re="sets" data-i="' + i + '"></label>' +
      '<label class="f">Reps<input type="text" value="' + esc(e.reps) + '" data-re="reps" data-i="' + i + '" maxlength="10"></label>' +
      '<label class="f">Rest (s)<input type="number" min="0" max="900" step="15" inputmode="numeric" value="' + esc(e.rest) + '" data-re="rest" data-i="' + i + '"></label></div></li>').join('');
    openModal(head(r.id ? 'Edit routine' : 'New routine') +
      '<div class="stack"><label class="f">Name<input type="text" data-rn="name" value="' + esc(r.name) + '" maxlength="60" placeholder="e.g. Push day"></label>' +
      '<label class="f">Note<input type="text" data-rn="note" value="' + esc(r.note || '') + '" maxlength="140"></label></div>' +
      '<ul class="list" style="margin-top:10px">' + (rows || '<li class="muted">No exercises yet.</li>') + '</ul>' +
      '<button class="btn block" data-act="open-picker" data-mode="routine" style="margin-top:10px">' + icon('plus') + 'Add exercise</button>' +
      '<div class="row between" style="margin-top:16px">' + (r.id ? '<button class="btn danger" data-act="routine-delete">' + icon('trash') + 'Delete</button>' : '<span></span>') +
      '<div class="row"><button class="btn" data-act="close-modal">Cancel</button><button class="btn primary" data-act="routine-save">Save routine</button></div></div>', { label: 'Routine editor', noFocus: true });
  }

  // ---------- CARDIO ----------
  function renderCardio() {
    const s = S();
    const ca = s.cardioActive;
    let html = '<h1>Cardio</h1><p class="muted">Cardiomaxxing: runs, rides, swims and more. Relax, it will not kill your bench.</p>';
    if (ca) {
      const paused = T.isPaused(ca.clock);
      html += '<section class="card' + (paused ? ' paused' : '') + '"><div class="row between"><h2 style="margin:0">' + esc(T.cardioType(ca.type).name) + '</h2>' + (paused ? '<span class="badge">Paused</span>' : '<span class="badge ok">Live</span>') + '</div>' +
        '<div class="wk-clock" data-clock="cardio" style="margin:8px 0 12px">0:00</div><div class="row">' +
        (paused ? '<button class="btn steel grow" data-act="cardio-resume">' + icon('play') + 'Resume</button>' : '<button class="btn grow" data-act="cardio-pause">' + icon('pause') + 'Pause</button>') +
        '<button class="btn primary grow" data-act="cardio-finish">' + icon('flag') + 'Finish and log</button><button class="btn danger" data-act="cardio-discard" aria-label="Discard session">' + icon('trash') + '</button></div></section>';
    } else {
      html += '<section class="card"><h2>Live session</h2><div class="row"><select id="cardio-type" class="grow" aria-label="Cardio type">' + T.CARDIO_TYPES.map((t) => '<option value="' + t.id + '">' + esc(t.name) + '</option>').join('') + '</select>' +
        '<button class="btn primary" data-act="cardio-start">' + icon('play') + 'Start</button></div><p class="small muted" style="margin:8px 0 0">A stopwatch you can pause. When you finish, add distance and we estimate calories.</p></section>';
    }
    html += '<button class="btn block" style="margin-top:14px" data-act="cardio-log">' + icon('plus') + 'Log a past session</button>';
    const ws = T.startOfWeek(Date.now());
    const week = s.cardio.filter((c) => c.startedAt >= ws);
    html += '<div class="section-title"><h2>This week</h2></div><div class="stats">' +
      '<div class="stat"><b>' + week.length + '</b><span>sessions</span></div>' +
      '<div class="stat"><b>' + dDisp(week.reduce((a, c) => a + T.num(c.km), 0)) + '</b><span>' + esc(dunit()) + '</span></div>' +
      '<div class="stat"><b>' + Math.round(week.reduce((a, c) => a + T.num(c.kcal), 0)) + '</b><span>kcal burned</span></div></div>';
    const list = s.cardio.slice().sort((a, b) => b.startedAt - a.startedAt);
    html += '<div class="section-title"><h2>History</h2></div>';
    if (!list.length) html += '<div class="card empty"><b>No cardio yet</b>Even a 20 minute walk counts. Start ascending.</div>';
    else html += '<section class="card"><ul class="list">' + list.slice(0, 60).map(cardioRow).join('') + '</ul></section>';
    return html;
  }
  function cardioRow(c) {
    const t = T.cardioType(c.type);
    const dist = T.toDisplayDistance(T.num(c.km), dunit());
    const bits = [esc(T.fmtDurationWords(c.durationSec))];
    if (dist > 0) bits.push(T.fmtNum(dist, 2) + ' ' + esc(dunit()));
    if (dist > 0 && c.type !== 'swim') bits.push(T.fmtPace(T.paceSec(c.durationSec, dist)) + ' /' + esc(dunit()));
    bits.push(Math.round(T.num(c.kcal)) + ' kcal');
    if (c.hr) bits.push(Math.round(c.hr) + ' bpm');
    return '<li><div class="meta"><b>' + esc(t.name) + '</b><span class="small muted">' + esc(fmtDate(c.startedAt, true)) + '</span><div class="small">' + bits.join(' &middot; ') + '</div>' + (c.notes ? '<div class="tiny muted">' + esc(c.notes) + '</div>' : '') + '</div>' +
      '<button class="icon-btn" data-act="cardio-edit" data-id="' + esc(c.id) + '" aria-label="Edit">' + icon('edit') + '</button></li>';
  }
  function openCardioForm(entry, fromLive) {
    const s = S();
    const e = entry ? Object.assign({}, entry) : { id: null, type: 'run', startedAt: Date.now() - 30 * 60000, durationSec: 1800, km: 0, kcal: 0, kcalAuto: true, hr: '', notes: '' };
    ui.cardioEdit = { e, fromLive: !!fromLive };
    const t = T.cardioType(e.type);
    openModal(head(e.id ? 'Edit cardio' : 'Log cardio') +
      '<div class="stack"><label class="f">Type<select id="cf-type">' + T.CARDIO_TYPES.map((x) => '<option value="' + x.id + '"' + (x.id === e.type ? ' selected' : '') + '>' + esc(x.name) + '</option>').join('') + '</select></label>' +
      '<div class="grid2"><label class="f">Start<input type="datetime-local" id="cf-start" value="' + esc(localInputValue(e.startedAt)) + '"></label>' +
      '<label class="f">Duration (h:mm:ss)<input type="text" id="cf-dur" inputmode="numeric" value="' + esc(T.secToHms(e.durationSec)) + '" placeholder="0:30:00"></label></div>' +
      '<div class="grid2"><label class="f" id="cf-dist-wrap">Distance (' + esc(dunit()) + ')<input type="number" id="cf-dist" inputmode="decimal" min="0" step="any" value="' + (T.num(e.km) > 0 ? esc(dDisp(e.km)) : '') + '" placeholder="0"></label>' +
      '<label class="f">Avg heart rate<input type="number" id="cf-hr" inputmode="numeric" min="0" max="250" value="' + esc(e.hr || '') + '" placeholder="optional"></label></div>' +
      '<div class="grid2"><label class="f">Calories<input type="number" id="cf-kcal" inputmode="numeric" min="0" value="' + (e.kcal ? Math.round(e.kcal) : '') + '"></label>' +
      '<label class="row small" style="gap:6px;align-self:end;min-height:44px"><input type="checkbox" id="cf-auto"' + (e.kcalAuto !== false ? ' checked' : '') + '> Auto-estimate</label></div>' +
      '<p class="tiny muted" id="cf-pace" style="margin:0"></p>' +
      '<label class="f">Notes<input type="text" id="cf-notes" maxlength="140" value="' + esc(e.notes || '') + '"></label></div>' +
      '<p class="tiny muted">Calories use your body weight (' + esc(wLabel(s.settings.bodyKg)) + ') and the activity\'s MET value, adjusted for speed on runs, walks and rides.</p>' +
      '<div class="row between" style="margin-top:12px">' + (e.id ? '<button class="btn danger" data-act="cardio-del" data-id="' + esc(e.id) + '">' + icon('trash') + 'Delete</button>' : '<span></span>') +
      '<div class="row"><button class="btn" data-act="close-modal">Cancel</button><button class="btn primary" data-act="cardio-save">Save</button></div></div>', { label: 'Cardio form', noFocus: true });
    $('#cf-dist-wrap').classList.toggle('hidden', !t.distance && !(T.num(e.km) > 0));
    updateCardioCalc();
  }
  function readCardioForm() {
    const type = $('#cf-type').value;
    const sec = T.parseDuration($('#cf-dur').value);
    const km = T.fromDisplayDistance($('#cf-dist').value, dunit());
    return { type, sec, km: km > 0 ? km : 0 };
  }
  function updateCardioCalc() {
    if (!$('#cf-type')) return;
    const f = readCardioForm();
    const t = T.cardioType(f.type);
    $('#cf-dist-wrap').classList.toggle('hidden', !t.distance && !(f.km > 0));
    if ($('#cf-auto').checked) {
      $('#cf-kcal').value = f.sec > 0 ? T.cardioCalories(f.type, f.sec, f.km, S().settings.bodyKg) : '';
    }
    const dist = T.toDisplayDistance(f.km, dunit());
    $('#cf-pace').textContent = f.sec > 0 && dist > 0 ? 'Pace ' + T.fmtPace(T.paceSec(f.sec, dist)) + ' per ' + dunit() + ', speed ' + T.fmtNum(dist / (f.sec / 3600), 1) + ' ' + dunit() + '/h' : (isNaN(f.sec) ? 'Duration format: h:mm:ss, mm:ss, or minutes.' : '');
  }

  // ---------- FUEL ----------
  function renderFuel() {
    const s = S();
    const key = ui.fuelDay;
    const tot = T.dayTotals(s.foods, key);
    const tg = s.settings.targets;
    const isToday = key === T.dateKey(Date.now());
    let html = '<h1>Fuel</h1><p class="muted">Foodmaxxing with an AI scanner tuned for Indian food: thalis, rotis, ghee, the lot. Bench is built in the kitchen.</p>';
    html += '<div class="row between" style="margin:12px 0"><button class="icon-btn" data-act="day-prev" aria-label="Previous day">' + icon('left') + '</button><h2 style="margin:0">' + esc(dayLabel(key)) + '</h2>' +
      '<button class="icon-btn" data-act="day-next" aria-label="Next day"' + (isToday ? ' disabled' : '') + '>' + icon('right') + '</button></div>';
    html += '<section class="card">' + macroBars(tot, tg) + '<p class="small muted" style="margin:10px 0 0">' + esc(fuelLine(tot, tg)) + ' Fibre ' + Math.round(tot.fiber) + ' g.</p></section>';
    html += '<div class="quick" style="margin-top:14px"><button class="btn primary" data-act="open-scan">' + icon('camera') + 'AI scan (photo or video)</button><button class="btn" data-act="open-quick">' + icon('list') + 'Quick add / manual</button></div>';
    MEALS.forEach(([id, label]) => {
      const entries = s.foods.filter((f) => f.day === key && f.meal === id).sort((a, b) => a.t - b.t);
      const kc = entries.reduce((a, f) => a + T.sumItems(f.items).kcal, 0);
      html += '<div class="section-title"><h2>' + label + '</h2><span class="num muted">' + Math.round(kc) + ' kcal</span></div>';
      if (!entries.length) html += '<div class="card small muted">Nothing logged.</div>';
      else html += '<section class="card"><ul class="list">' + entries.map(foodRow).join('') + '</ul></section>';
    });
    return html;
  }
  function foodRow(f) {
    const t = T.sumItems(f.items);
    return '<li><div class="meta"><b>' + esc(f.title || f.items.map((i) => i.name).join(', ')) + '</b><span class="small muted">' + Math.round(t.kcal) + ' kcal &middot; P ' + Math.round(t.protein) + ' &middot; C ' + Math.round(t.carbs) + ' &middot; F ' + Math.round(t.fat) + (f.source === 'ai' ? ' &middot; AI' : '') + '</span>' +
      '<div class="tiny muted">' + esc(f.items.map((i) => i.name + (T.num(i.mult, 1) !== 1 ? ' x' + T.fmtNum(T.num(i.mult, 1), 2) : '')).join(', ')) + '</div></div>' +
      '<button class="icon-btn" data-act="food-edit" data-id="' + esc(f.id) + '" aria-label="Edit">' + icon('edit') + '</button></li>';
  }
  function defaultMeal() {
    const h = new Date().getHours();
    if (h < 11) return 'breakfast';
    if (h < 16) return 'lunch';
    if (h < 19) return 'snacks';
    return 'dinner';
  }

  // AI scan
  function aiAvailable() {
    if (sampleFn && sampleLimits && sampleLimits.images) return 'claude';
    if (!inClaude && store.getApiKey()) return 'key';
    return 'none';
  }
  function maxImages() {
    if (aiAvailable() === 'claude') return Math.max(1, Math.min(8, sampleLimits.images.maxCount || 1));
    return 8;
  }
  function openScan() {
    const mode = aiAvailable();
    const s = S();
    if (ui.scan && ui.scan.thumbs) ui.scan.thumbs.forEach((u) => URL.revokeObjectURL(u));
    ui.scan = { files: [], kind: null, note: '', style: s.settings.style, region: s.settings.region, busy: false, ctl: null, thumbs: [] };
    let notice = '';
    if (!navigator.onLine) {
      notice = '<div class="card small" style="background:var(--soft)">You are offline. AI scans need internet, but quick add and manual entry work offline.</div>';
    } else if (mode === 'none') {
      notice = inClaude
        ? '<div class="card small" style="background:var(--soft)">AI scanning needs Claude access in this view. If you declined the prompt earlier, reload the page and allow it. You can still log food with quick add.</div>'
        : '<div class="card small" style="background:var(--soft)">To scan food here, add your Claude API key in Settings. It stays on this device only. Quick add works without it.</div>';
    }
    openModal(head('AI food scan') + notice +
      '<p class="small muted">Snap your plate or record a short slow pan around the thali. We pull frames from the video so every katori is seen once.</p>' +
      '<div class="grid2"><label class="btn block" for="scan-photo">' + icon('camera') + 'Photo(s)</label><label class="btn block" for="scan-video">' + icon('video') + 'Video</label></div>' +
      '<input type="file" id="scan-photo" accept="image/*" multiple class="hidden" data-scan="photo">' +
      '<input type="file" id="scan-video" accept="video/*" class="hidden" data-scan="video">' +
      '<div id="scan-picked" class="small muted" style="margin:10px 0">No file chosen yet.</div><div class="thumbs" id="scan-thumbs"></div>' +
      '<div class="stack" style="margin-top:10px"><label class="f">Anything we cannot see? (optional)<textarea id="scan-note" maxlength="500" placeholder="e.g. 3 rotis with ghee, dal is homemade, chai had 2 tsp sugar"></textarea></label>' +
      '<div class="grid2"><label class="f">Cooked<select id="scan-style"><option value="home">At home</option><option value="restaurant">Restaurant / dhaba / street</option></select></label>' +
      '<label class="f">Usual cuisine<select id="scan-region">' + REGIONS.map(([v, l]) => '<option value="' + esc(v) + '">' + esc(l) + '</option>').join('') + '</select></label></div></div>' +
      '<div id="scan-status" class="row small" style="margin-top:12px;min-height:24px"></div>' +
      '<div class="row end" style="margin-top:8px"><button class="btn hidden" data-act="scan-stop" id="scan-stop">Stop</button><button class="btn primary" data-act="scan-go" id="scan-go"' + (mode === 'none' ? ' disabled' : '') + '>Scan meal</button></div>',
    { label: 'AI food scan', noFocus: true, onClose: () => { if (ui.scan && ui.scan.ctl) ui.scan.ctl.abort(); } });
    $('#scan-style').value = ui.scan.style;
    $('#scan-region').value = ui.scan.region;
  }
  function onScanFiles(input, kind) {
    const files = Array.from(input.files || []);
    if (!files.length) return;
    const sc = ui.scan;
    sc.thumbs.forEach((u) => URL.revokeObjectURL(u));
    sc.thumbs = [];
    if (kind === 'video') {
      sc.files = [files[0]]; sc.kind = 'video';
      $('#scan-picked').textContent = 'Video: ' + files[0].name + ' (' + T.fmtNum(files[0].size / 1048576, 1) + ' MB). We will sample up to ' + Math.min(6, maxImages()) + ' frames.';
      $('#scan-thumbs').innerHTML = '';
    } else {
      const max = maxImages();
      sc.files = files.slice(0, max); sc.kind = 'photo';
      $('#scan-picked').textContent = sc.files.length + ' photo' + (sc.files.length === 1 ? '' : 's') + ' ready' + (files.length > max ? ' (only the first ' + max + ' are used)' : '') + '.';
      sc.thumbs = sc.files.map((f) => URL.createObjectURL(f));
      $('#scan-thumbs').innerHTML = sc.thumbs.map((u) => '<img alt="" src="' + esc(u) + '">').join('');
    }
    input.value = '';
  }
  function scanStatus(text, spin) {
    const el = $('#scan-status'); if (!el) return;
    el.innerHTML = (spin ? '<span class="spinner" aria-hidden="true"></span>' : '') + '<span></span>';
    el.lastChild.textContent = text;
  }
  async function runScan(extraNote) {
    const sc = ui.scan;
    if (!sc || sc.busy) return;
    if (!sc.files.length) { scanStatus('Pick a photo or a video first.'); return; }
    const mode = aiAvailable();
    if (!navigator.onLine) { scanStatus('You are offline. Connect to the internet to scan, or use quick add.'); return; }
    if (mode === 'none') { scanStatus('AI is not available. See the note above.'); return; }
    sc.note = ($('#scan-note') ? $('#scan-note').value : sc.note) + (extraNote ? '\n' + extraNote : '');
    sc.style = $('#scan-style') ? $('#scan-style').value : sc.style;
    sc.region = $('#scan-region') ? $('#scan-region').value : sc.region;
    store.commit((s) => { s.settings.style = sc.style; s.settings.region = sc.region; });
    sc.busy = true; sc.ctl = new AbortController();
    const go = $('#scan-go'), stop = $('#scan-stop');
    if (go) go.disabled = true; if (stop) stop.classList.remove('hidden');
    try {
      let blobs;
      if (sc.kind === 'video') {
        scanStatus('Sampling frames from your video...', true);
        blobs = await AI.sampleVideoFrames(sc.files[0], Math.min(6, maxImages()));
      } else {
        scanStatus('Preparing photos...', true);
        blobs = [];
        for (const f of sc.files) blobs.push(await AI.prepareImage(f));
      }
      sc.blobs = blobs;
      if (sc.ctl.signal.aborted) throw Object.assign(new Error('Scan cancelled.'), { code: 'cancelled' });
      scanStatus('Claude is checking portions, rotis and ghee levels. This can take up to a minute...', true);
      const prompt = AI.buildPrompt({ frameCount: blobs.length, fromVideo: sc.kind === 'video', note: sc.note.trim(), style: sc.style, region: sc.region });
      const text = mode === 'claude' ? await AI.callSample(sampleFn, prompt, blobs, sc.ctl.signal) : await AI.callApi(store.getApiKey(), prompt, blobs, sc.ctl.signal);
      const res = T.normalizeAI(text);
      sc.busy = false;
      openEditor({ id: null, day: ui.fuelDay, meal: defaultMeal(), title: res.title, items: res.items, notes: res.notes, assumptions: res.assumptions, question: res.question, source: 'ai', region: res.region });
    } catch (e) {
      sc.busy = false;
      if (!$('#scan-status')) return;
      if (go) go.disabled = false; if (stop) stop.classList.add('hidden');
      if (e && (e.code === 'cancelled' || e.name === 'AbortError')) scanStatus('Scan cancelled.');
      else scanStatus((e && e.message) || 'The scan failed. Try again.');
    }
  }

  // Food editor (AI results, quick add, manual, edit)
  function openEditor(entry) {
    ui.edit = JSON.parse(JSON.stringify(entry));
    ui.edit.items = (ui.edit.items || []).map((it) => Object.assign({ id: T.uid(), mult: 1, grams: 0, fiber: 0, portion: '' }, it));
    ui.edit.q = '';
    showEditor();
  }
  function showEditor() {
    const e = ui.edit;
    const items = e.items.map((it, i) => '<div class="item-ed" data-item="' + i + '"><div class="row"><input type="text" class="grow" value="' + esc(it.name) + '" data-ef="name" data-i="' + i + '" aria-label="Item name" maxlength="80">' +
      '<button class="icon-btn" data-act="item-del" data-i="' + i + '" aria-label="Remove item">' + icon('trash') + '</button></div>' +
      '<div class="row small muted" style="margin:6px 0">' + (it.portion ? '<span>' + esc(it.portion) + '</span>' : '') + (it.grams ? '<span>about ' + Math.round(it.grams) + ' g</span>' : '') +
      (it.confidence != null && e.source === 'ai' ? '<span class="row" style="gap:6px">confidence <span class="conf"><i style="width:' + Math.round(it.confidence * 100) + '%"></i></span></span>' : '') + '</div>' +
      (it.note ? '<div class="tiny muted" style="margin-bottom:6px">' + esc(it.note) + '</div>' : '') +
      '<div class="grid4"><label class="f">kcal<input type="number" inputmode="decimal" min="0" step="any" value="' + esc(r0(it.kcal)) + '" data-ef="kcal" data-i="' + i + '"></label>' +
      '<label class="f">Protein g<input type="number" inputmode="decimal" min="0" step="any" value="' + esc(T.fmtNum(it.protein, 1)) + '" data-ef="protein" data-i="' + i + '"></label>' +
      '<label class="f">Carbs g<input type="number" inputmode="decimal" min="0" step="any" value="' + esc(T.fmtNum(it.carbs, 1)) + '" data-ef="carbs" data-i="' + i + '"></label>' +
      '<label class="f">Fat g<input type="number" inputmode="decimal" min="0" step="any" value="' + esc(T.fmtNum(it.fat, 1)) + '" data-ef="fat" data-i="' + i + '"></label></div>' +
      '<div class="row between" style="margin-top:8px"><span class="small muted">Portion</span><div class="mult"><button class="btn sm" data-act="mult" data-i="' + i + '" data-d="-0.25" aria-label="Less">-</button><b class="num" data-mult="' + i + '">' + T.fmtNum(T.num(it.mult, 1), 2) + 'x</b><button class="btn sm" data-act="mult" data-i="' + i + '" data-d="0.25" aria-label="More">+</button></div></div></div>').join('');
    const aiInfo = e.source === 'ai' ? (
      (e.notes ? '<p class="small"><b>Hidden fats:</b> ' + esc(e.notes) + '</p>' : '') +
      (e.assumptions && e.assumptions.length ? '<details><summary class="small">What the AI assumed</summary><ul class="small">' + e.assumptions.map((a) => '<li>' + esc(a) + '</li>').join('') + '</ul></details>' : '') +
      (e.question && ui.scan && ui.scan.blobs ? '<div class="card small" style="margin:10px 0"><b>Make it more accurate:</b> ' + esc(e.question) + '<div class="row" style="margin-top:8px"><input type="text" class="grow" id="ai-answer" placeholder="Your answer" maxlength="200"><button class="btn sm steel" data-act="rescan">Re-estimate</button></div></div>' : '')
    ) : '';
    openModal(head(e.id ? 'Edit meal' : e.source === 'ai' ? 'Check the estimate' : 'Add food') +
      (e.source === 'ai' ? '<p class="small muted">AI estimates can be off. Fix any item, change the portion, or remove what you did not eat.</p>' : '') +
      '<div class="grid2"><label class="f">Meal<select id="ed-meal">' + MEALS.map(([v, l]) => '<option value="' + v + '"' + (v === e.meal ? ' selected' : '') + '>' + l + '</option>').join('') + '</select></label>' +
      '<label class="f">Title<input type="text" id="ed-title" value="' + esc(e.title || '') + '" maxlength="100" placeholder="e.g. Rajma chawal"></label></div>' +
      aiInfo +
      '<div style="margin-top:12px">' + (items || '<p class="small muted">No items yet. Add from the Indian food list or enter one manually.</p>') + '</div>' +
      '<details style="margin-top:12px"' + (e.items.length ? '' : ' open') + '><summary>Add from Indian food list</summary><input type="search" id="ed-q" placeholder="Search roti, dal, idli, biryani..." value="' + esc(e.q) + '" style="margin-top:8px"><ul class="list" id="ed-foods"></ul></details>' +
      '<button class="btn block" data-act="item-manual" style="margin-top:10px">' + icon('plus') + 'Add custom item</button>' +
      '<div class="totals"><div class="row between"><b>Total</b><span class="num" id="ed-total"></span></div>' +
      '<div class="row between" style="margin-top:10px">' + (e.id ? '<button class="btn danger" data-act="food-del">' + icon('trash') + 'Delete</button>' : '<span></span>') +
      '<div class="row"><button class="btn" data-act="close-modal">Cancel</button><button class="btn primary" data-act="food-save">Save to ' + esc(dayLabel(e.day)) + '</button></div></div></div>', { label: 'Food editor', noFocus: true });
    renderFoodSearch();
    updateEditorTotal();
  }
  function renderFoodSearch() {
    const ul = $('#ed-foods'); if (!ul) return;
    const q = (ui.edit.q || '').trim().toLowerCase();
    const list = D.FOODS.filter((f) => !q || f.name.toLowerCase().indexOf(q) >= 0).slice(0, q ? 30 : 12);
    ul.innerHTML = list.map((f) => '<li><div class="meta"><b>' + esc(f.name) + '</b><span class="small muted">' + esc(f.serving) + ' &middot; ' + f.kcal + ' kcal &middot; P ' + f.protein + '</span></div><button class="icon-btn" data-act="add-food" data-id="' + esc(f.id) + '" aria-label="Add ' + esc(f.name) + '">' + icon('plus') + '</button></li>').join('') || '<li class="muted small">No match. Use "Add custom item".</li>';
  }
  function updateEditorTotal() {
    const el = $('#ed-total'); if (!el || !ui.edit) return;
    const t = T.sumItems(ui.edit.items);
    el.textContent = Math.round(t.kcal) + ' kcal · P ' + Math.round(t.protein) + ' · C ' + Math.round(t.carbs) + ' · F ' + Math.round(t.fat);
  }
  function captureEditorFields() {
    if (!ui.edit) return;
    if ($('#ed-meal')) ui.edit.meal = $('#ed-meal').value;
    if ($('#ed-title')) ui.edit.title = $('#ed-title').value;
  }

  // ---------- PROGRESS ----------
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const muscleOf = (id) => exById(id).muscle;
  function renderProgress() {
    const tabs = [['history', 'Overview'], ['exercises', 'Exercises'], ['body', 'Body weight']];
    let html = profileHeader() + '<div class="seg full" role="group" aria-label="Profile view" style="margin:14px 0">' +
      tabs.map(([v, l]) => '<button data-act="prog-tab" data-v="' + v + '" aria-pressed="' + (ui.progTab === v) + '">' + l + '</button>').join('') + '</div>';
    if (ui.progTab === 'history') html += progHistory();
    else if (ui.progTab === 'exercises') html += progExercises();
    else html += progBody();
    return html;
  }
  function profileName() { return (S().settings.name || '').trim() || 'Lifter'; }
  function profileHeader() {
    const s = S();
    const prs = s.workouts.reduce((a, w) => a + T.num(w.prs), 0);
    const b = benchInfo();
    return '<section class="profile"><div class="avatar" aria-hidden="true">' + esc(profileName().slice(0, 1).toUpperCase()) + '</div>' +
      '<div class="grow"><h1 class="pname">' + esc(profileName()) + '</h1><p class="small muted" style="margin:0">' + esc(b.rank.name) + ' bench &middot; ' + esc(T.TIER_TAGS[b.rank.index] || '') + '</p></div>' +
      '<button class="icon-btn" data-act="open-settings" aria-label="Edit profile">' + icon('edit') + '</button></section>' +
      '<div class="pstats"><div><b class="num">' + s.workouts.length + '</b><span>Workouts</span></div><div><b class="num">' + prs + '</b><span>PRs</span></div><div><b class="num">' + T.weekStreak(s.workouts, Date.now()) + '</b><span>Week streak</span></div></div>';
  }
  const metricLabel = { duration: 'Duration', volume: 'Volume', reps: 'Reps', workouts: 'Workouts', sets: 'Sets' };
  function fmtMetric(metric, v, short) {
    if (metric === 'duration') return short ? T.fmtNum(v, v < 10 ? 1 : 0) + 'h' : T.fmtDurationWords(Math.round(v * 3600));
    if (metric === 'volume') return volLabel(v).replace(short ? ' ' + unit() : '\u0000', '');
    return String(Math.round(v));
  }
  function barChart(items, metric, label) {
    const max = Math.max(...items.map((x) => x.value), 0);
    const maxI = items.findIndex((x) => x.value === max);
    return '<div class="vbars" role="img" aria-label="' + esc(label) + '">' + items.map((x, i) =>
      '<div class="' + (i === items.length - 1 ? 'now' : '') + '"><span class="num">' + (x.value && (i === items.length - 1 || i === maxI) ? esc(fmtMetric(metric, x.value, true)) : '') + '</span><i style="height:' + (max ? (x.value / max) * 100 : 0).toFixed(1) + '%"></i><span>' + esc(x.label) + '</span></div>').join('') + '</div>';
  }
  function progHistory() {
    const s = S();
    const b = benchInfo();
    const metric = ui.profMetric || 'duration';
    const buckets = T.weeklyBuckets(s.workouts, (w) => w.startedAt, (w) => T.workoutMetric(w, metric), 12, Date.now())
      .map((x) => { const d = new Date(x.start); return { value: x.value, label: d.getDate() + '/' + (d.getMonth() + 1) }; });
    const thisWeek = buckets[buckets.length - 1].value;
    let html = '<section class="card"><div class="row between"><h2 style="margin:0">' + esc(fmtMetric(metric, thisWeek)) + ' <span class="muted small" style="font-family:var(--f-num)">this week</span></h2><span class="tiny muted">Last 12 weeks</span></div>' +
      barChart(buckets.map((x, i) => ({ value: x.value, label: i % 2 === 1 ? x.label : '' })), metric, metricLabel[metric] + ' per week for the last 12 weeks') +
      '<div class="seg full" role="group" aria-label="Chart metric" style="margin-top:12px">' + ['duration', 'volume', 'reps'].map((m) => '<button data-act="prof-metric" data-v="' + m + '" aria-pressed="' + (metric === m) + '">' + metricLabel[m] + '</button>').join('') + '</div></section>';
    html += '<div class="section-title"><h2>Dashboard</h2></div><div class="dash">' +
      '<button class="tile wide" data-act="open-report">' + icon('report') + '<span><b>Monthly report</b><small>' + esc(MONTHS[reportDefault().m]) + ' recap, PRs and streak</small></span>' + icon('right') + '</button>' +
      '<button class="tile" data-act="open-stats">' + icon('stats') + '<b>Statistics</b></button>' +
      '<button class="tile" data-act="prog-tab" data-v="exercises">' + icon('lift') + '<b>Exercises</b></button>' +
      '<button class="tile" data-act="prog-tab" data-v="body">' + icon('scale') + '<b>Measures</b></button>' +
      '<button class="tile" data-act="open-calendar">' + icon('calendar') + '<b>Calendar</b></button></div>';
    html += '<section class="card" style="margin-top:14px"><h2>Bench press rank</h2><p class="small">' + benchLede(b) + '</p>' +
      (b.best.e1rm ? '<p class="small muted">Best set: ' + esc(wLabel(b.best.weight)) + ' x ' + b.best.reps + ' on ' + esc(fmtDate(b.best.t)) + '. Ranks use estimated 1RM from Barbell or Paused Bench Press sets of 12 reps or fewer.</p>' : '') +
      benchPath(b) + '</section>';
    const list = s.workouts.slice().sort((a, b2) => b2.startedAt - a.startedAt);
    html += '<div class="section-title"><h2>Workouts</h2><span class="small muted">' + list.length + ' total</span></div>';
    if (!list.length) html += '<div class="card empty"><b>No sessions yet</b>Your history shows up here after your first workout.</div>';
    list.forEach((w) => { html += workoutRow(w, false); });
    return html;
  }
  function reportDefault() {
    const d = new Date();
    if (d.getDate() <= 7) { const p = new Date(d.getFullYear(), d.getMonth() - 1, 1); return { y: p.getFullYear(), m: p.getMonth() }; }
    return { y: d.getFullYear(), m: d.getMonth() };
  }
  function delta(now, before, fmt) {
    const diff = now - before;
    if (!before && !now) return '';
    const up = diff >= 0;
    return '<small class="delta ' + (up ? 'up' : 'down') + '">' + (up ? '↑ ' : '↓ ') + esc(fmt(Math.abs(diff))) + '</small>';
  }
  function calendarGrid(y, m, days) {
    const first = new Date(y, m, 1), dim = new Date(y, m + 1, 0).getDate();
    const lead = (first.getDay() + 6) % 7; // Monday first
    const today = new Date();
    let h = '<div class="cal" role="grid" aria-label="Workout days in ' + MONTHS[m] + ' ' + y + '">' + ['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d) => '<span class="dow">' + d + '</span>').join('');
    for (let i = 0; i < lead; i++) h += '<span></span>';
    for (let d = 1; d <= dim; d++) {
      const on = days.indexOf(d) >= 0, isToday = today.getFullYear() === y && today.getMonth() === m && today.getDate() === d;
      h += '<span class="day' + (on ? ' on' : '') + (isToday ? ' today' : '') + '"' + (on ? ' aria-label="' + d + ', trained"' : '') + '>' + d + '</span>';
    }
    return h + '</div>';
  }
  function muscleBars(rows) {
    const max = Math.max(1, ...rows.map((r) => r.sets));
    return '<ul class="mbars">' + rows.map((r) => '<li><span>' + esc(r.muscle) + '</span><i><b style="width:' + ((r.sets / max) * 100).toFixed(1) + '%"></b></i><em class="num">' + r.sets + '</em></li>').join('') + '</ul>';
  }
  function openReport(y, m) {
    if (y == null) { const d = reportDefault(); y = d.y; m = d.m; }
    ui.report = { y, m };
    const s = S();
    const cur = T.monthSummary(s.workouts, y, m);
    const pd = new Date(y, m - 1, 1), prev = T.monthSummary(s.workouts, pd.getFullYear(), pd.getMonth());
    const metric = ui.repMetric || 'workouts';
    const series = T.monthlySeries(s.workouts, metric, y, m, 12).map((x) => ({ value: x.value, label: MONTHS[x.m].slice(0, 1) }));
    const from = T.monthStart(y, m), to = T.monthStart(y, m + 1);
    // best PR per exercise this month
    const prMap = {};
    T.monthPRs(s.workouts, y, m).filter((p) => p.kind !== 'weight').forEach((p) => { const k = p.exId + p.kind; if (!prMap[k] || p.value >= prMap[k].value) prMap[k] = p; });
    const prs = Object.keys(prMap).map((k) => prMap[k]).sort((a, b) => b.t - a.t);
    const mus = T.setsPerMuscle(s.workouts, muscleOf, from, to);
    const top = T.topExercises(s.workouts, from, to);
    const days = T.trainingDays(s.workouts, y, m);
    const now = new Date(), isFuture = new Date(y, m, 1) > now;
    const nextOk = new Date(y, m + 1, 1) <= now;
    const n = (v) => String(Math.round(v));
    let h = '<div class="modal-head"><button class="icon-btn" data-act="report-nav" data-d="-1" aria-label="Previous month">' + icon('left') + '</button><h2 style="text-align:center">' + esc(MONTHS[m]) + ' report</h2>' +
      '<button class="icon-btn" data-act="report-nav" data-d="1" aria-label="Next month"' + (nextOk ? '' : ' disabled') + '>' + icon('right') + '</button><button class="icon-btn" data-act="close-modal" aria-label="Close">' + icon('x') + '</button></div>';
    h += '<p class="eyebrow">' + esc(MONTHS[m] + ' ' + y) + '</p><p class="bigstat"><b class="num">' + cur.workouts + '</b> workout' + (cur.workouts === 1 ? '' : 's') + ' ' + delta(cur.workouts, prev.workouts, n) + '</p>';
    if (!cur.workouts) h += '<div class="card empty"><b>' + (isFuture ? 'Not here yet' : 'No workouts this month') + '</b>Log a session and this report fills itself in.</div>';
    h += '<section class="card">' + barChart(series, metric, metricLabel[metric] + ' per month for the last 12 months') +
      '<div class="seg full" role="group" aria-label="Report chart metric" style="margin-top:12px">' + ['workouts', 'duration', 'volume', 'sets'].map((k) => '<button data-act="rep-metric" data-v="' + k + '" aria-pressed="' + (metric === k) + '">' + metricLabel[k] + '</button>').join('') + '</div></section>';
    h += '<h3 class="sub">Summary</h3><div class="sumgrid">' +
      '<div class="stat"><span>Workouts</span><b>' + cur.workouts + '</b>' + delta(cur.workouts, prev.workouts, n) + '</div>' +
      '<div class="stat"><span>Duration</span><b>' + esc(T.fmtDurationWords(cur.durationSec)) + '</b>' + delta(cur.durationSec, prev.durationSec, (v) => T.fmtDurationWords(v)) + '</div>' +
      '<div class="stat"><span>Volume</span><b>' + esc(volLabel(cur.volume)) + '</b>' + delta(cur.volume, prev.volume, (v) => volLabel(v)) + '</div>' +
      '<div class="stat"><span>Sets</span><b>' + cur.sets + '</b>' + delta(cur.sets, prev.sets, n) + '</div></div>';
    if (prs.length) {
      h += '<h3 class="sub">Personal records <span class="badge">' + prs.length + '</span></h3><section class="card"><ul class="list">' + prs.slice(0, 6).map((p) => '<li><div class="meta"><b>' + esc(exById(p.exId).name) + '</b><span class="small muted">' +
        (p.kind === 'e1rm' ? 'Best e1RM ' + esc(wLabel(p.value)) : 'Most reps ' + p.value) + ' &middot; ' + esc(fmtDate(p.t)) + '</span></div><span class="badge">PR</span></li>').join('') + '</ul>' +
        (prs.length > 6 ? '<p class="tiny muted" style="margin:6px 0 0">and ' + (prs.length - 6) + ' more</p>' : '') + '</section>';
    }
    if (mus.length) h += '<h3 class="sub">Muscle split <span class="tiny muted">(work sets)</span></h3><section class="card">' + muscleBars(mus.slice(0, 8)) + '</section>';
    if (top.length) h += '<h3 class="sub">Top exercises</h3><section class="card"><ul class="list">' + top.slice(0, 5).map((t) => '<li><span class="ex-avatar sm" aria-hidden="true">' + esc(exById(t.exId).name.slice(0, 1)) + '</span><div class="meta"><b>' + esc(exById(t.exId).name) + '</b><span class="small muted">' + t.times + ' time' + (t.times === 1 ? '' : 's') + '</span></div></li>').join('') + '</ul></section>';
    h += '<h3 class="sub">Workout days</h3><section class="card"><p class="streak"><b class="num">' + T.weekStreak(s.workouts, Math.min(Date.now(), to - 1)) + '</b> week streak</p>' + calendarGrid(y, m, days) + '</section>';
    if (cur.workouts) h += '<p class="congrats">' + esc(cur.workouts >= 12 ? 'Elite month, ' + profileName() + '. You mogged ' + MONTHS[m] + '.' : cur.workouts >= 6 ? 'Solid month, ' + profileName() + '. Keep stacking.' : 'Every session counts, ' + profileName() + '. Next month we ascend.') + '</p>';
    h += '<div class="row end" style="margin-top:12px"><button class="btn primary block" data-act="share-report"' + (cur.workouts ? '' : ' disabled') + '>' + icon('share') + 'Share</button></div>';
    openModal(h, { label: MONTHS[m] + ' report', noFocus: true });
  }
  async function shareReport() {
    const r = ui.report; if (!r) return;
    const cur = T.monthSummary(S().workouts, r.y, r.m);
    const text = 'True SBL · ' + MONTHS[r.m] + ' ' + r.y + '\n' + cur.workouts + ' workouts · ' + T.fmtDurationWords(cur.durationSec) + ' · ' + volLabel(cur.volume) + ' · ' + cur.sets + ' sets\nBench rank: ' + benchInfo().rank.name;
    try {
      if (navigator.share) { await navigator.share({ title: MONTHS[r.m] + ' report', text }); return; }
      await navigator.clipboard.writeText(text); toast('Report copied. Paste it anywhere.');
    } catch (e) { if (!e || e.name !== 'AbortError') toast('Could not share from this browser.'); }
  }
  function openStats() {
    const s = S(), now = Date.now();
    const ws = T.startOfWeek(now);
    const wkDays = [0, 1, 2, 3, 4, 5, 6].map((i) => { const st = T.addDays(ws, i); return { st, on: s.workouts.some((w) => w.startedAt >= st && w.startedAt < T.addDays(st, 1)) }; });
    const from = now - 30 * 864e5;
    const mus = T.setsPerMuscle(s.workouts, muscleOf, from, now + 1);
    const top = T.topExercises(s.workouts, from, now + 1);
    let h = head('Statistics') + '<h3 class="sub">This week</h3><div class="week7">' + wkDays.map((d) => { const dt = new Date(d.st); return '<span class="' + (d.on ? 'on' : '') + (dt.toDateString() === new Date().toDateString() ? ' today' : '') + '"><small>' + 'MTWTFSS'[(dt.getDay() + 6) % 7] + '</small><b>' + dt.getDate() + '</b></span>'; }).join('') + '</div>';
    h += '<h3 class="sub">Sets per muscle <span class="tiny muted">(last 30 days)</span></h3><section class="card">' + (mus.length ? muscleBars(mus) : '<p class="small muted" style="margin:0">No work sets in the last 30 days.</p>') + '</section>';
    h += '<h3 class="sub">Main exercises <span class="tiny muted">(last 30 days)</span></h3><section class="card">' + (top.length ? '<ul class="list">' + top.slice(0, 8).map((t) => { const ri = exRankInfo(t.exId); return '<li><div class="meta"><b>' + esc(exById(t.exId).name) + '</b><span class="small muted">' + t.times + ' session' + (t.times === 1 ? '' : 's') + '</span></div><span class="badge rank">' + esc(ri.rank.name) + '</span></li>'; }).join('') + '</ul>' : '<p class="small muted" style="margin:0">Nothing logged yet.</p>') + '</section>';
    h += '<button class="btn steel block" style="margin-top:14px" data-act="open-report">' + icon('report') + 'Open monthly report</button>';
    openModal(h, { label: 'Statistics', noFocus: true });
  }
  function openCalendar(y, m) {
    const d = new Date();
    if (y == null) { y = d.getFullYear(); m = d.getMonth(); }
    ui.cal = { y, m };
    const days = T.trainingDays(S().workouts, y, m);
    const nextOk = new Date(y, m + 1, 1) <= d;
    openModal('<div class="modal-head"><button class="icon-btn" data-act="cal-nav" data-d="-1" aria-label="Previous month">' + icon('left') + '</button><h2 style="text-align:center">' + esc(MONTHS[m] + ' ' + y) + '</h2><button class="icon-btn" data-act="cal-nav" data-d="1" aria-label="Next month"' + (nextOk ? '' : ' disabled') + '>' + icon('right') + '</button><button class="icon-btn" data-act="close-modal" aria-label="Close">' + icon('x') + '</button></div>' +
      '<p class="streak"><b class="num">' + days.length + '</b> training day' + (days.length === 1 ? '' : 's') + ' &middot; <b class="num">' + T.weekStreak(S().workouts, Date.now()) + '</b> week streak</p>' + calendarGrid(y, m, days), { label: 'Calendar', noFocus: true });
  }
  function workoutRow(w, compact) {
    const names = w.exercises.map((e) => exById(e.exId).name);
    return '<section class="card"><div class="row between" style="align-items:flex-start"><div class="grow"><h3>' + esc(w.name) + '</h3><p class="small muted" style="margin:2px 0 6px">' + esc(fmtDate(w.startedAt, true)) + '</p></div>' +
      (w.prs ? '<span class="badge">' + w.prs + ' PR' + (w.prs === 1 ? '' : 's') + '</span>' : '') + '</div>' +
      '<div class="row small" style="gap:14px"><span><b class="num">' + esc(T.fmtDurationWords(w.durationSec)) + '</b> time</span><span><b class="num">' + esc(volLabel(T.workoutVolume(w))) + '</b></span><span><b class="num">' + T.workoutSetCount(w) + '</b> sets</span></div>' +
      '<p class="small muted" style="margin:6px 0 10px">' + esc(names.slice(0, compact ? 4 : 99).join(', ')) + (compact && names.length > 4 ? '...' : '') + '</p>' +
      '<div class="row"><button class="btn sm" data-act="view-workout" data-id="' + esc(w.id) + '">Details</button><button class="btn sm" data-act="repeat-workout" data-id="' + esc(w.id) + '">' + icon('play') + 'Repeat</button></div></section>';
  }
  function viewWorkout(id) {
    const w = S().workouts.find((x) => x.id === id); if (!w) return;
    const body = w.exercises.map((ex) => {
      const e = exById(ex.exId);
      let n = 0;
      return '<section class="card"><h3>' + esc(e.name) + '</h3>' + (ex.notes ? '<p class="tiny muted">' + esc(ex.notes) + '</p>' : '') + '<ul class="list small">' + ex.sets.map((st) => {
        const warm = st.type === 'warmup'; if (!warm) n++;
        return '<li><span class="num" style="width:28px">' + (warm ? 'W' : n) + '</span><span class="meta">' + (st.weight ? esc(wLabel(st.weight)) + ' x ' : '') + st.reps + ' reps' + (st.rir != null ? ' @ ' + st.rir + ' RIR' : '') + '</span><span class="muted">e1RM ' + esc(st.weight ? wLabel(T.e1rm(st.weight, st.reps)) : '-') + '</span></li>';
      }).join('') + '</ul></section>';
    }).join('');
    openModal(head(w.name) + '<p class="small muted">' + esc(fmtDate(w.startedAt, true)) + ' &middot; ' + esc(T.fmtDurationWords(w.durationSec)) + ' &middot; ' + esc(volLabel(T.workoutVolume(w))) + '</p>' + body +
      '<div class="row between" style="margin-top:14px"><button class="btn danger" data-act="del-workout" data-id="' + esc(w.id) + '">' + icon('trash') + 'Delete</button><div class="row"><button class="btn" data-act="save-as-routine" data-id="' + esc(w.id) + '">Save as routine</button><button class="btn primary" data-act="close-modal">Close</button></div></div>', { label: 'Workout details' });
  }
  function progExercises() {
    const s = S();
    const ids = Array.from(new Set(s.workouts.flatMap((w) => w.exercises.filter((e) => T.workSets(e).length).map((e) => e.exId))));
    if (!ids.length) return '<div class="card empty"><b>No lifts logged</b>Finish a workout to see your strength curve.</div>';
    if (!ui.chartEx || ids.indexOf(ui.chartEx) < 0) ui.chartEx = ids[0];
    const best = T.bestOfExercise(s.workouts, ui.chartEx);
    const series = T.exerciseSeries(s.workouts, ui.chartEx);
    let html = '<section class="card"><label class="f">Exercise<select data-act-change="chart-ex">' + ids.map((id) => '<option value="' + esc(id) + '"' + (id === ui.chartEx ? ' selected' : '') + '>' + esc(exById(id).name) + '</option>').join('') + '</select></label>' +
      '<div class="stats" style="margin:12px 0"><div class="stat"><b>' + esc(wDisp(best.e1rm)) + '</b><span>best e1RM (' + esc(unit()) + ')</span></div><div class="stat"><b>' + esc(wDisp(best.weight)) + '</b><span>heaviest (' + esc(unit()) + ')</span></div><div class="stat"><b>' + best.reps + '</b><span>most reps</span></div></div>' +
      '</section>' + exRankCard(ui.chartEx) + '<section class="card"><h3>Strength curve</h3>' +
      '<div class="fig" data-chart="ex" role="img" aria-label="Estimated one rep max over time"></div><p class="tiny muted" style="margin:6px 0 0">Estimated 1RM per session (Epley formula) from work sets.</p></section>';
    html += '<div class="section-title"><h2>Personal records</h2></div><section class="card"><ul class="list">' + ids.map((id) => {
      const b = T.bestOfExercise(s.workouts, id);
      const ri = exRankInfo(id);
      return '<li><div class="meta"><b>' + esc(exById(id).name) + '</b><span class="small muted">' + (b.weight ? 'Heaviest ' + esc(wLabel(b.weight)) + ' &middot; e1RM ' + esc(wLabel(b.e1rm)) : 'Most reps ' + b.reps) + '</span></div><span class="badge' + (ri.best.value ? ' rank' : ' steel') + '">' + esc(ri.rank.name) + '</span></li>';
    }).join('') + '</ul></section>';
    ui._series = series;
    return html;
  }
  function exRankCard(exId) {
    const info = exRankInfo(exId);
    return '<section class="card"><h2>' + esc(info.e.name) + ' rank</h2><p class="small">Rank: <b>' + esc(info.rank.name) + '</b> (' + esc(info.rank.tag) + '). ' + esc(rankLine(info)) + '</p>' +
      rankPath(info.rank.index, info.rank.ladder, info.shown, rankUnitLabel(info.rank)) +
      '<p class="tiny muted" style="margin:6px 0 0">' + (info.rank.type === 'reps' ? 'Bodyweight move, ranked on your best reps in one set.' : 'Ladder scaled to this lift' + (info.rank.type === 'bw' ? ', counting your body weight plus added load' : '') + '. Uses estimated 1RM from work sets of 15 reps or fewer.') + '</p></section>';
  }
  function progBody() {
    const s = S();
    const list = s.weights.slice().sort((a, b) => b.t - a.t);
    let html = '<section class="card"><h2>Log body weight</h2><div class="row"><input type="number" id="bw-input" inputmode="decimal" min="0" step="any" class="grow" placeholder="Weight in ' + esc(unit()) + '" aria-label="Body weight in ' + esc(unit()) + '"><button class="btn primary" data-act="bw-add">Add</button></div>' +
      '<p class="tiny muted" style="margin:8px 0 0">Your latest weight also powers cardio calorie estimates.</p></section>';
    if (list.length > 1) html += '<section class="card"><h2>Trend</h2><div class="fig" data-chart="bw" role="img" aria-label="Body weight over time"></div></section>';
    html += '<div class="section-title"><h2>Entries</h2></div>';
    if (!list.length) html += '<div class="card empty"><b>No entries</b>Weigh in on the same scale, same time of day.</div>';
    else html += '<section class="card"><ul class="list">' + list.map((w) => '<li><div class="meta"><b class="num">' + esc(wLabel(w.kg)) + '</b><span class="small muted">' + esc(fmtDate(w.t, true)) + '</span></div><button class="icon-btn" data-act="bw-del" data-id="' + esc(w.id) + '" aria-label="Delete entry">' + icon('trash') + '</button></li>').join('') + '</ul></section>';
    return html;
  }
  function drawChart(el) {
    const kind = el.dataset.chart;
    let pts;
    if (kind === 'ex') pts = (ui._series || []).map((p) => ({ t: p.t, v: T.toDisplayWeight(p.v, unit()) }));
    else pts = S().weights.slice().sort((a, b) => a.t - b.t).map((w) => ({ t: w.t, v: T.toDisplayWeight(w.kg, unit()) }));
    const draw = () => {
      const W = el.clientWidth, H = el.clientHeight;
      if (!W || !H) return;
      if (!pts.length) { el.innerHTML = ''; return; }
      const pad = { l: 44, r: 14, t: 14, b: 26 };
      let lo = Math.min(...pts.map((p) => p.v)), hi = Math.max(...pts.map((p) => p.v));
      if (hi - lo < 1) { lo -= 1; hi += 1; }
      const span = hi - lo; lo -= span * 0.1; hi += span * 0.1;
      const t0 = pts[0].t, t1 = pts[pts.length - 1].t;
      const x = (t) => pad.l + (t1 === t0 ? (W - pad.l - pad.r) / 2 : ((t - t0) / (t1 - t0)) * (W - pad.l - pad.r));
      const y = (v) => pad.t + (1 - (v - lo) / (hi - lo)) * (H - pad.t - pad.b);
      const ticks = [lo + (hi - lo) * 0.15, (lo + hi) / 2, hi - (hi - lo) * 0.15];
      let svg = '<svg viewBox="0 0 ' + W + ' ' + H + '" xmlns="http://www.w3.org/2000/svg">';
      ticks.forEach((tv) => {
        svg += '<line x1="' + pad.l + '" x2="' + (W - pad.r) + '" y1="' + y(tv).toFixed(1) + '" y2="' + y(tv).toFixed(1) + '" stroke="var(--line)"/>' +
          '<text x="' + (pad.l - 6) + '" y="' + (y(tv) + 4).toFixed(1) + '" text-anchor="end" font-size="12" fill="var(--muted)">' + esc(T.fmtNum(tv, 0)) + '</text>';
      });
      const path = pts.map((p, i) => (i ? 'L' : 'M') + x(p.t).toFixed(1) + ' ' + y(p.v).toFixed(1)).join(' ');
      svg += '<path d="' + path + '" fill="none" stroke="var(--accent)" stroke-width="2.5" stroke-linejoin="round"/>';
      pts.forEach((p) => { svg += '<circle cx="' + x(p.t).toFixed(1) + '" cy="' + y(p.v).toFixed(1) + '" r="3.5" fill="var(--accent)"/>'; });
      const f = (t) => { const d = new Date(t); return d.getDate() + '/' + (d.getMonth() + 1); };
      if (W > 300 || pts.length === 1) {
        svg += '<text x="' + pad.l + '" y="' + (H - 6) + '" font-size="12" fill="var(--muted)">' + esc(f(t0)) + '</text>';
        if (t1 !== t0) svg += '<text x="' + (W - pad.r) + '" y="' + (H - 6) + '" text-anchor="end" font-size="12" fill="var(--muted)">' + esc(f(t1)) + '</text>';
      }
      svg += '</svg>';
      el.innerHTML = svg;
    };
    draw();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(draw); ro.observe(el); observers.push(ro);
    }
  }

  // ---------- SETTINGS ----------
  function openSettings() {
    const s = S().settings;
    const tg = s.targets, p = s.profile;
    const key = store.getApiKey();
    const statusText = { synced: 'Saved to your Claude account (private to you) and this device.', local: 'Saved on this device.', memory: 'Not saved: this browser blocks storage. Export your data before closing.', error: 'Cloud sync had a problem; saved on this device.' }[store.status()] || 'Saved on this device.';
    openModal(head('Settings') +
      '<section class="card"><h3>Profile</h3><label class="f" style="margin-top:10px">Your name<input type="text" id="st-name" maxlength="40" placeholder="Lifter" value="' + esc(s.name || '') + '"></label></section>' +
      '<section class="card"><h3>Units</h3><div class="row" style="margin-top:10px"><div class="seg" role="group" aria-label="Weight unit"><button data-act="set-unit" data-v="kg" aria-pressed="' + (s.unit === 'kg') + '">kg</button><button data-act="set-unit" data-v="lb" aria-pressed="' + (s.unit === 'lb') + '">lb</button></div>' +
      '<div class="seg" role="group" aria-label="Distance unit"><button data-act="set-dist" data-v="km" aria-pressed="' + (s.dist === 'km') + '">km</button><button data-act="set-dist" data-v="mi" aria-pressed="' + (s.dist === 'mi') + '">mi</button></div></div>' +
      '<div class="grid2" style="margin-top:12px"><label class="f">Body weight (' + esc(s.unit) + ')<input type="number" id="st-bw" inputmode="decimal" min="20" step="any" value="' + esc(wDisp(s.bodyKg)) + '"></label>' +
      '<label class="f">Default rest (s)<input type="number" id="st-rest" inputmode="numeric" min="0" max="900" step="15" value="' + esc(s.restSec) + '"></label></div>' +
      '<label class="row small" style="gap:6px;margin-top:10px"><input type="checkbox" id="st-sbl"' + (s.sblOnly ? ' checked' : '') + '> Show only the SBL set in the exercise picker by default</label></section>' +
      themeSection() + lockSection() +
      '<section class="card"><h3>Nutrition targets</h3><div class="grid4" style="margin-top:10px"><label class="f">kcal<input type="number" id="tg-kcal" min="0" value="' + esc(tg.kcal) + '"></label><label class="f">Protein g<input type="number" id="tg-p" min="0" value="' + esc(tg.protein) + '"></label><label class="f">Carbs g<input type="number" id="tg-c" min="0" value="' + esc(tg.carbs) + '"></label><label class="f">Fat g<input type="number" id="tg-f" min="0" value="' + esc(tg.fat) + '"></label></div>' +
      '<details style="margin-top:10px"><summary>Calculate from my stats</summary><div class="grid3" style="margin-top:8px"><label class="f">Sex<select id="pf-sex"><option value="male">Male</option><option value="female">Female</option></select></label><label class="f">Age<input type="number" id="pf-age" min="10" max="100" value="' + esc(p.age) + '"></label><label class="f">Height cm<input type="number" id="pf-cm" min="100" max="250" value="' + esc(p.cm) + '"></label></div>' +
      '<div class="grid2" style="margin-top:8px"><label class="f">Activity<select id="pf-act"><option value="sedentary">Desk job, no training</option><option value="light">Light (1-2 sessions)</option><option value="moderate">Moderate (3-4 sessions)</option><option value="active">Active (5-6 sessions)</option><option value="athlete">Athlete (2x a day)</option></select></label>' +
      '<label class="f">Goal<select id="pf-goal"><option value="cut">Cut (lean out, get the jawline)</option><option value="recomp">Recomp (maintain)</option><option value="bulk">Lean bulk (gains maxxing)</option></select></label></div>' +
      '<button class="btn steel" style="margin-top:10px" data-act="calc-targets">Calculate targets</button><p class="tiny muted" id="calc-out"></p></details></section>' +
      '<section class="card"><h3>AI food scan</h3>' + (inClaude ?
        '<p class="small">' + (aiAvailable() === 'claude' ? 'Ready. Scans run on Claude through your Claude account, no key needed.' : 'Not available in this view. Allow Claude access when asked, then reload.') + '</p>' :
        '<p class="small">Scans call the Claude API (' + esc(AI.MODEL) + ') straight from this device with your own key. Get one at console.anthropic.com. The key is stored only in this browser.</p><div class="row"><input type="password" id="st-key" class="grow" placeholder="sk-ant-..." value="' + esc(key) + '" autocomplete="off" aria-label="Claude API key"><button class="btn sm" data-act="clear-key">Clear</button></div>') +
      '<label class="f" style="margin-top:10px">Usual cuisine<select id="st-region">' + REGIONS.map(([v, l]) => '<option value="' + esc(v) + '"' + (v === s.region ? ' selected' : '') + '>' + esc(l) + '</option>').join('') + '</select></label></section>' +
      '<section class="card"><h3>Your data</h3><p class="small muted">' + esc(statusText) + '</p><div class="row"><button class="btn sm" data-act="export">Export</button><button class="btn sm" data-act="import">Import</button><button class="btn sm" data-act="restore-routines">Restore SBL routines</button><button class="btn sm danger" data-act="reset-all">Reset everything</button></div></section>' +
      '<p class="tiny muted" style="margin-top:10px">App version ' + APP_VERSION + '</p>' +
      '<div class="row end" style="margin-top:14px"><button class="btn" data-act="close-modal">Cancel</button><button class="btn primary" data-act="save-settings">Save settings</button></div>', { label: 'Settings', noFocus: true });
    $('#pf-sex').value = p.sex; $('#pf-act').value = p.activity; $('#pf-goal').value = p.goal;
  }
  function applyTheme() {
    const t = S().settings.theme === 'ice' ? 'ice' : 'mono';
    if (t === 'ice') document.documentElement.dataset.theme = 'ice'; else delete document.documentElement.dataset.theme;
    try { localStorage.setItem('truesbl:theme', t); } catch (e) { /* ignore */ }
    const m = document.querySelector('meta[name=theme-color]'); if (m) m.setAttribute('content', t === 'ice' ? '#060a13' : '#000000');
  }
  function themeSection() {
    const t = S().settings.theme === 'ice' ? 'ice' : 'mono';
    const opt = (v, name, cols) => '<button class="theme-opt" data-act="set-theme" data-v="' + v + '" aria-pressed="' + (t === v) + '"><i aria-hidden="true">' + cols.map((c) => '<b style="background:' + c + '"></b>').join('') + '</i>' + name + '</button>';
    return '<section class="card"><h3>Theme</h3><div class="themes">' + opt('mono', 'Monochrome', ['#000', '#1a1a1a', '#8a8a8a', '#fff']) + opt('ice', 'Navy & Ice', ['#060a13', '#1a2436', '#4a7ca9', '#9cd3ff']) + '</div></section>';
  }
  function lockSection() {
    let on = false; try { on = localStorage.getItem(LOCK_KEY) === '1'; } catch (e) { /* ignore */ }
    const perm = lockSupported() ? Notification.permission : 'unsupported';
    const state = !lockSupported() ? 'Works in the installed app only (Add to Home Screen).' : perm === 'denied' ? 'Notifications are blocked for True SBL. Allow them in your phone settings.' : on && perm === 'granted' ? 'On. Leave the app mid-workout and your current set shows on the lock screen.' : 'Off.';
    return '<section class="card"><h3>Lock-screen workout card</h3><p class="small muted">Shows the exercise, set X of Y and weight x reps as a notification while you train. On Android you can tick the set right from it.</p>' +
      '<div class="row between"><span class="small" id="lock-state">' + esc(state) + '</span><button class="btn sm' + (on && perm === 'granted' ? '' : ' steel') + '" data-act="lockcard-toggle"' + (lockSupported() ? '' : ' disabled') + '>' + (on && perm === 'granted' ? 'Turn off' : 'Turn on') + '</button></div></section>';
  }
  function readProfile() {
    return { sex: $('#pf-sex').value, age: T.num($('#pf-age').value, 22), cm: T.num($('#pf-cm').value, 175), activity: $('#pf-act').value, goal: $('#pf-goal').value };
  }
  function saveSettings() {
    const bw = T.fromDisplayWeight($('#st-bw').value, S().settings.unit);
    const rest = Math.round(T.num($('#st-rest').value, 150));
    const nums = ['#tg-kcal', '#tg-p', '#tg-c', '#tg-f'].map((id) => T.num($(id).value, -1));
    if (!(bw >= 20 && bw <= 400)) { toast('Body weight looks off. Check it.'); return; }
    if (nums.some((n) => n < 0)) { toast('Targets must be numbers.'); return; }
    const profile = readProfile();
    store.commit((st) => {
      st.settings.bodyKg = bw;
      st.settings.restSec = T.clamp(rest, 0, 900);
      st.settings.sblOnly = $('#st-sbl').checked;
      st.settings.name = ($('#st-name').value || '').trim().slice(0, 40);
      st.settings.region = $('#st-region').value;
      st.settings.targets = { kcal: Math.round(nums[0]), protein: Math.round(nums[1]), carbs: Math.round(nums[2]), fat: Math.round(nums[3]) };
      st.settings.profile = profile;
    });
    if ($('#st-key')) {
      const k = $('#st-key').value.trim();
      store.setApiKey(k);
    }
    closeModal();
    toast('Settings saved.');
    render();
  }
  function exportData() {
    const json = JSON.stringify(S(), null, 2);
    openModal(head('Export') + '<p class="small muted">Copy this and keep it somewhere safe. Import it on any device. Your API key is not included.</p><textarea id="ex-json" readonly style="min-height:200px;font-size:13px">' + esc(json) + '</textarea>' +
      '<div class="row end" style="margin-top:10px">' + (inClaude ? '' : '<button class="btn" data-act="download-json">Download file</button>') + '<button class="btn primary" data-act="copy-json">Copy</button></div>', { label: 'Export data', noFocus: true });
  }
  function importData() {
    openModal(head('Import') + '<p class="small muted">Paste a True SBL export. This replaces everything currently saved.</p><textarea id="im-json" style="min-height:200px;font-size:13px" placeholder="{ ... }"></textarea>' +
      (inClaude ? '' : '<input type="file" id="im-file" accept="application/json,.json" style="margin-top:8px">') +
      '<p class="small" id="im-err" style="color:var(--danger)"></p><div class="row end"><button class="btn" data-act="close-modal">Cancel</button><button class="btn primary" data-act="do-import">Import</button></div>', { label: 'Import data', noFocus: true });
  }

  // ---------- timers ----------
  function tick() {
    const now = Date.now();
    const s = S();
    if (lockLast) {
      if (!s.active) { lockLast = 0; hideLockCard(); }
      else if (document.hidden && now - lockLast > 60000) showLockCard();
    }
    if (s.active) {
      const ms = T.elapsedMs(s.active.clock, now);
      $$('[data-clock="workout"]').forEach((el) => { const t = el.closest('.wk-stats') ? fmtLive(ms) : T.fmtClock(ms); if (el.textContent !== t) el.textContent = t; });
      if (s.active.rest) {
        const left = T.restLeftMs(s.active.rest, now);
        $$('[data-clock="rest"]').forEach((el) => { el.textContent = T.fmtClock(left + 999); });
        if (left <= 0 && s.active.rest.pausedLeft == null) {
          store.commit((st) => { st.active.rest = null; });
          buzz([200, 100, 200]); beep();
          toast('Rest over. Back under the bar.');
          if (view === 'lift' && !modalOpen()) refreshActiveHead();
        }
      }
    }
    if (s.cardioActive) {
      const t = T.fmtClock(T.elapsedMs(s.cardioActive.clock, now));
      $$('[data-clock="cardio"]').forEach((el) => { if (el.textContent !== t) el.textContent = t; });
    }
  }
  // Re-render only the header of the active workout so inputs keep focus.
  function refreshActiveHead() {
    const headEl = $('.wk-head', app);
    if (!headEl || !S().active) return;
    const tmp = document.createElement('div');
    tmp.innerHTML = renderActive();
    headEl.replaceWith($('.wk-head', tmp));
    tick();
  }
  function refreshExercise(exUid) {
    const card = $('[data-ex="' + CSS.escape(exUid) + '"].ex-card', app);
    const a = S().active; if (!card || !a) return render();
    const i = a.exercises.findIndex((e) => e.uid === exUid);
    if (i < 0) return render();
    const tmp = document.createElement('div');
    tmp.innerHTML = exerciseCard(a.exercises[i], i, a.exercises.length);
    card.replaceWith(tmp.firstChild);
    updateWkStats();
  }

  // ---------- events ----------
  const actions = {
    'close-modal': () => closeModal(),
    'modal-backdrop': (el, ev) => { if (ev.target === el) closeModal(); },
    'open-settings': () => openSettings(),
    'lockcard-toggle': () => toggleLockCard(),
    'start-empty': () => startWorkout(null),
    'start-routine': (el) => { const r = S().routines.find((x) => x.id === el.dataset.id); if (r) startWorkout(r); },
    'pause-workout': () => pauseWorkout(),
    'resume-workout': () => resumeWorkout(),
    'finish-workout': () => finishWorkout(),
    'discard-workout': async () => {
      const ok = await confirmBox('Discard workout?', 'Jestermaxxing? This deletes the whole session and cannot be undone.', 'Discard', true);
      if (ok) { store.commit((s) => { s.active = null; }); toast('Session discarded.'); render(); }
    },
    'rest-adj': (el) => {
      const d = T.num(el.dataset.d) * 1000, now = Date.now();
      store.commit((s) => {
        const r = s.active && s.active.rest; if (!r) return;
        if (r.pausedLeft != null) r.pausedLeft = Math.max(0, r.pausedLeft + d);
        else r.endsAt = Math.max(now, r.endsAt + d);
      });
      tick();
    },
    'rest-skip': () => { if (modalOpen()) closeModal(); store.commit((s) => { if (s.active) s.active.rest = null; }); refreshActiveHead(); },
    'set-done': (el) => { toggleSet(el.dataset.ex, el.dataset.set); },
    'set-type': (el) => {
      if (modalOpen()) closeModal();
      const { ex, st } = findSet(el.dataset.ex, el.dataset.set); if (!st) return;
      store.commit(() => { st.type = st.type === 'warmup' ? 'normal' : 'warmup'; });
      refreshExercise(ex.uid);
    },
    'set-add': (el) => {
      const a = S().active; const ex = a && a.exercises.find((e) => e.uid === el.dataset.ex); if (!ex) return;
      const last = ex.sets[ex.sets.length - 1];
      store.commit(() => { ex.sets.push(newSet(last ? { weight: last.weight, reps: last.reps || last.prevReps } : null)); });
      refreshExercise(ex.uid);
    },
    'set-del': (el) => {
      if (modalOpen()) closeModal();
      const { ex, st } = findSet(el.dataset.ex, el.dataset.set); if (!st) return;
      store.commit(() => { ex.sets = ex.sets.filter((x) => x.id !== st.id); });
      refreshExercise(ex.uid);
    },
    'wk-collapse': () => go('home'),
    'ex-menu': (el) => {
      const i = +el.dataset.i; const a = S().active; const ex = a && a.exercises[i]; if (!ex) return;
      const e = exById(ex.exId);
      sheet(e.name, [
        { html: e.cue ? '<p class="small muted">' + esc(e.cue) + '</p>' : '' },
        { label: 'Move up', icon: 'up', attrs: 'data-act="ex-up" data-i="' + i + '"' + (i === 0 ? ' disabled' : '') },
        { label: 'Move down', icon: 'down', attrs: 'data-act="ex-down" data-i="' + i + '"' + (i === a.exercises.length - 1 ? ' disabled' : '') },
        { label: 'Remove exercise', icon: 'trash', danger: true, attrs: 'data-act="ex-remove" data-i="' + i + '"' }
      ]);
    },
    'ex-rest': (el) => {
      const ex = S().active.exercises.find((x) => x.uid === el.dataset.ex); if (!ex) return;
      sheet('Rest timer', [0, 30, 60, 90, 120, 150, 180, 240, 300].map((v) => ({ label: v ? restLabel(v) : 'Off', on: T.num(ex.restSec) === v, attrs: 'data-act="ex-rest-set" data-ex="' + esc(ex.uid) + '" data-v="' + v + '"' })));
    },
    'ex-rest-set': (el) => {
      const ex = S().active.exercises.find((x) => x.uid === el.dataset.ex); if (!ex) return;
      store.commit(() => { ex.restSec = +el.dataset.v; });
      closeModal(); refreshExercise(ex.uid);
    },
    'ex-note': (el) => {
      const ex = S().active.exercises.find((x) => x.uid === el.dataset.ex); if (!ex) return;
      ex.showNote = ex.notes ? true : !ex.showNote;
      refreshExercise(ex.uid);
      const inp = $('[data-exn="' + CSS.escape(ex.uid) + '"]'); if (inp) inp.focus();
    },
    'set-menu': (el) => {
      const { ex, st } = findSet(el.dataset.ex, el.dataset.set); if (!st) return;
      const ids = 'data-ex="' + esc(ex.uid) + '" data-set="' + esc(st.id) + '"';
      sheet('Set options', [
        { label: st.type === 'warmup' ? 'Make it a working set' : 'Mark as warm-up', icon: 'flag', attrs: 'data-act="set-type" ' + ids },
        { html: '<p class="small muted" style="margin:10px 0 6px">Reps in reserve (how many more you could do)</p><div class="seg" role="group" aria-label="Reps in reserve">' + ['', 0, 1, 2, 3, 4].map((v) => '<button data-act="set-rir" ' + ids + ' data-v="' + v + '" aria-pressed="' + (String(st.rir) === String(v)) + '">' + (v === '' ? '-' : v) + '</button>').join('') + '</div>' },
        { label: 'Delete set', icon: 'trash', danger: true, attrs: 'data-act="set-del" ' + ids }
      ]);
    },
    'set-rir': (el) => {
      const { ex, st } = findSet(el.dataset.ex, el.dataset.set); if (!st) return;
      store.commit(() => { st.rir = el.dataset.v === '' ? '' : +el.dataset.v; });
      closeModal(); refreshExercise(ex.uid);
    },
    'rest-menu': () => {
      const a = S().active;
      sheet('Rest timer', (a.rest ? [{ label: 'Stop rest timer', icon: 'x', attrs: 'data-act="rest-skip"' }] : []).concat([60, 90, 120, 180, 240].map((v) => ({ label: 'Start ' + restLabel(v), icon: 'clock', attrs: 'data-act="rest-start" data-v="' + v + '"' }))));
    },
    'rest-start': (el) => { closeModal(); startRest(+el.dataset.v); refreshActiveHead(); },
    'ex-up': (el) => { if (modalOpen()) closeModal(); moveEx(+el.dataset.i, -1); },
    'ex-down': (el) => { if (modalOpen()) closeModal(); moveEx(+el.dataset.i, 1); },
    'ex-remove': async (el) => {
      if (modalOpen()) closeModal();
      const i = +el.dataset.i; const ex = S().active.exercises[i]; if (!ex) return;
      if (T.doneSets(ex).length) {
        const ok = await confirmBox('Remove exercise?', 'This exercise has completed sets. Remove it anyway?', 'Remove', true);
        if (!ok) return;
      }
      store.commit((s) => { s.active.exercises.splice(i, 1); });
      render();
    },
    'open-picker': (el) => { if (el.dataset.mode === 'routine') captureRoutineName(); openPicker(el.dataset.mode); },
    'open-library': () => openPicker('browse'),
    'pk-muscle': (el) => { ui.picker.muscle = el.dataset.m; renderPicker(); },
    'pick-ex': (el) => pickExercise(el.dataset.id),
    'custom-ex': () => customExerciseForm(),
    'cx-cancel': (el) => backFromCustom(el.dataset.back),
    'cx-save': (el) => {
      const name = $('#cx-name').value.trim();
      if (!name) { toast('Give it a name.'); return; }
      if (allExercises().some((e) => e.name.toLowerCase() === name.toLowerCase())) { toast('That exercise already exists.'); return; }
      const ex = { id: 'custom-' + T.uid(), name, muscle: $('#cx-muscle').value, equip: $('#cx-equip').value, sbl: $('#cx-sbl').checked, cue: '', custom: true };
      store.commit((s) => { s.customExercises.push(ex); });
      toast(name + ' created.');
      backFromCustom(el.dataset.back, ex.id);
    },
    'del-custom-ex': async (el) => {
      const id = el.dataset.id;
      const used = S().workouts.some((w) => w.exercises.some((e) => e.exId === id)) || S().routines.some((r) => r.exercises.some((e) => e.exId === id));
      const ok = await confirmBox('Delete custom exercise?', used ? 'It appears in your history or routines; those entries will show as "Removed exercise".' : 'This cannot be undone.', 'Delete', true);
      if (ok) store.commit((s) => { s.customExercises = s.customExercises.filter((e) => e.id !== id); });
      openPicker('browse');
    },
    'new-routine': () => editRoutine(null),
    'edit-routine': (el) => editRoutine(el.dataset.id),
    're-up': (el) => { const i = +el.dataset.i; const a = ui.routineEdit.exercises; if (i > 0) { [a[i - 1], a[i]] = [a[i], a[i - 1]]; } captureRoutineName(); showRoutineEditor(); },
    're-down': (el) => { const i = +el.dataset.i; const a = ui.routineEdit.exercises; if (i < a.length - 1) { [a[i + 1], a[i]] = [a[i], a[i + 1]]; } captureRoutineName(); showRoutineEditor(); },
    're-del': (el) => { ui.routineEdit.exercises.splice(+el.dataset.i, 1); captureRoutineName(); showRoutineEditor(); },
    'routine-save': () => {
      captureRoutineName();
      const r = ui.routineEdit;
      if (!r.name.trim()) { toast('Name your routine.'); return; }
      if (!r.exercises.length) { toast('Add at least one exercise.'); return; }
      r.exercises.forEach((e) => { e.sets = T.clamp(Math.round(T.num(e.sets, 3)), 1, 10); e.rest = T.clamp(Math.round(T.num(e.rest, 150)), 0, 900); e.reps = String(e.reps || '').trim().slice(0, 10) || '4-8'; });
      r.name = r.name.trim();
      store.commit((s) => {
        if (r.id) { const i = s.routines.findIndex((x) => x.id === r.id); if (i >= 0) s.routines[i] = r; else s.routines.push(r); }
        else { r.id = 'r-' + T.uid(); s.routines.push(r); }
      });
      ui.routineEdit = null; closeModal(); toast('Routine saved.'); render();
    },
    'routine-delete': async () => {
      captureRoutineName();
      const r = ui.routineEdit;
      const ok = await confirmBox('Delete routine?', 'Delete "' + r.name + '"? Past workouts stay in your history.', 'Delete', true);
      if (ok) { store.commit((s) => { s.routines = s.routines.filter((x) => x.id !== r.id); }); ui.routineEdit = null; toast('Routine deleted.'); render(); }
      else showRoutineEditor();
    },
    'save-as-routine': (el) => {
      const w = S().workouts.find((x) => x.id === el.dataset.id); if (!w) return;
      const r = { id: 'r-' + T.uid(), name: w.name + ' (copy)', note: '', exercises: w.exercises.map((e) => ({ exId: e.exId, sets: T.workSets(e).length || e.sets.length, reps: '4-8', rest: S().settings.restSec })) };
      store.commit((s) => { s.routines.push(r); });
      closeModal(); toast('Saved as routine "' + r.name + '".'); render();
    },
    'view-workout': (el) => viewWorkout(el.dataset.id),
    'repeat-workout': (el) => {
      const w = S().workouts.find((x) => x.id === el.dataset.id); if (!w) return;
      startWorkout({ id: w.routineId || null, name: w.name, exercises: w.exercises.map((e) => ({ exId: e.exId, sets: e.sets.length, reps: '', rest: S().settings.restSec })) });
    },
    'del-workout': async (el) => {
      const id = el.dataset.id;
      const ok = await confirmBox('Delete session?', 'This removes it from your history and stats.', 'Delete', true);
      if (ok) { store.commit((s) => { s.workouts = s.workouts.filter((w) => w.id !== id); }); toast('Session deleted.'); render(); }
    },
    'prog-tab': (el) => { if (modalOpen()) closeModal(); ui.progTab = el.dataset.v; render(); },
    'prof-metric': (el) => { ui.profMetric = el.dataset.v; render(); },
    'open-report': () => { if (modalOpen()) closeModal(); openReport(); },
    'report-nav': (el) => { const r = ui.report; const d = new Date(r.y, r.m + +el.dataset.d, 1); openReport(d.getFullYear(), d.getMonth()); },
    'rep-metric': (el) => { ui.repMetric = el.dataset.v; openReport(ui.report.y, ui.report.m); },
    'share-report': () => shareReport(),
    'open-stats': () => openStats(),
    'open-calendar': () => openCalendar(),
    'cal-nav': (el) => { const c = ui.cal; const d = new Date(c.y, c.m + +el.dataset.d, 1); openCalendar(d.getFullYear(), d.getMonth()); },
    'bw-add': () => {
      const v = T.fromDisplayWeight($('#bw-input').value, unit());
      if (!(v >= 20 && v <= 400)) { toast('Enter a realistic body weight.'); return; }
      store.commit((s) => { s.weights.push({ id: T.uid(), t: Date.now(), kg: v }); s.settings.bodyKg = v; });
      toast('Weigh-in logged.'); render();
    },
    'bw-del': (el) => { store.commit((s) => { s.weights = s.weights.filter((w) => w.id !== el.dataset.id); }); render(); },
    // cardio
    'cardio-start': () => {
      const type = $('#cardio-type').value;
      store.commit((s) => { s.cardioActive = { type, clock: T.newClock(Date.now()) }; });
      toast('Cardiomaxxing started.'); render();
    },
    'cardio-pause': () => { store.commit((s) => { s.cardioActive.clock = T.pauseClock(s.cardioActive.clock, Date.now()); }); render(); },
    'cardio-resume': () => { store.commit((s) => { s.cardioActive.clock = T.resumeClock(s.cardioActive.clock, Date.now()); }); render(); },
    'cardio-finish': () => {
      const ca = S().cardioActive; if (!ca) return;
      store.commit((s) => { s.cardioActive.clock = T.pauseClock(s.cardioActive.clock, Date.now()); });
      render();
      const sec = Math.max(1, Math.round(T.elapsedMs(S().cardioActive.clock, Date.now()) / 1000));
      openCardioForm({ id: null, type: ca.type, startedAt: ca.clock.startedAt, durationSec: sec, km: 0, kcal: 0, kcalAuto: true, hr: '', notes: '' }, true);
    },
    'cardio-discard': async () => {
      const ok = await confirmBox('Discard cardio session?', 'The timer will be lost.', 'Discard', true);
      if (ok) { store.commit((s) => { s.cardioActive = null; }); render(); }
    },
    'cardio-log': () => openCardioForm(null, false),
    'cardio-edit': (el) => { const c = S().cardio.find((x) => x.id === el.dataset.id); if (c) openCardioForm(c, false); },
    'cardio-save': () => {
      const f = readCardioForm();
      const start = parseLocalInput($('#cf-start').value);
      if (!(f.sec > 0)) { toast('Enter a duration like 0:30:00 or 30.'); return; }
      if (f.sec > 24 * 3600) { toast('Duration is over 24 hours. Check it.'); return; }
      if (!Number.isFinite(start)) { toast('Pick a start date and time.'); return; }
      const kcal = Math.max(0, Math.round(T.num($('#cf-kcal').value, 0)));
      const hr = Math.round(T.num($('#cf-hr').value, 0));
      const e = ui.cardioEdit.e;
      const rec = { id: e.id || T.uid(), type: f.type, startedAt: start, durationSec: f.sec, km: f.km, kcal, kcalAuto: $('#cf-auto').checked, hr: hr > 0 ? hr : null, notes: $('#cf-notes').value.trim().slice(0, 140) };
      const fromLive = ui.cardioEdit.fromLive;
      store.commit((s) => {
        const i = s.cardio.findIndex((c) => c.id === rec.id);
        if (i >= 0) s.cardio[i] = rec; else s.cardio.push(rec);
        if (fromLive) s.cardioActive = null;
      });
      ui.cardioEdit = null; closeModal(); toast('Cardio logged. Lean mode on.'); render();
    },
    'cardio-del': async (el) => {
      const id = el.dataset.id;
      const ok = await confirmBox('Delete cardio session?', 'This cannot be undone.', 'Delete', true);
      if (ok) { store.commit((s) => { s.cardio = s.cardio.filter((c) => c.id !== id); }); render(); }
    },
    // fuel
    'day-prev': () => { ui.fuelDay = T.dateKey(T.addDays(T.parseDateKey(ui.fuelDay), -1)); render(); },
    'day-next': () => { const n = T.dateKey(T.addDays(T.parseDateKey(ui.fuelDay), 1)); if (T.parseDateKey(n) <= T.startOfDay(Date.now())) { ui.fuelDay = n; render(); } },
    'open-scan': () => { if (view !== 'fuel') ui.fuelDay = T.dateKey(Date.now()); openScan(); },
    'scan-go': () => runScan(''),
    'scan-stop': () => { if (ui.scan && ui.scan.ctl) ui.scan.ctl.abort(); },
    'rescan': () => {
      const ans = ($('#ai-answer') ? $('#ai-answer').value : '').trim();
      if (!ans) { toast('Type an answer first.'); return; }
      const q = ui.edit && ui.edit.question;
      reScan('Answer to "' + q + '": ' + ans);
    },
    'open-quick': () => openEditor({ id: null, day: ui.fuelDay, meal: defaultMeal(), title: '', items: [], source: 'quick' }),
    'food-edit': (el) => { const f = S().foods.find((x) => x.id === el.dataset.id); if (f) openEditor(Object.assign({}, f, { source: f.source })); },
    'add-food': (el) => {
      const f = D.FOODS.find((x) => x.id === el.dataset.id); if (!f) return;
      captureEditorFields();
      ui.edit.items.push({ id: T.uid(), name: f.name, portion: f.serving, grams: f.grams, kcal: f.kcal, protein: f.protein, carbs: f.carbs, fat: f.fat, fiber: f.fiber, mult: 1 });
      if (!ui.edit.title) ui.edit.title = f.name;
      showEditor(); toast(f.name + ' added.');
    },
    'item-manual': () => {
      captureEditorFields();
      ui.edit.items.push({ id: T.uid(), name: 'Custom item', portion: '', grams: 0, kcal: 0, protein: 0, carbs: 0, fat: 0, fiber: 0, mult: 1 });
      showEditor();
      const inputs = $$('[data-ef="name"]');
      const last = inputs[inputs.length - 1];
      if (last) { last.focus(); last.select(); }
    },
    'item-del': (el) => { captureEditorFields(); ui.edit.items.splice(+el.dataset.i, 1); showEditor(); },
    'mult': (el) => {
      const it = ui.edit.items[+el.dataset.i]; if (!it) return;
      it.mult = T.clamp(Math.round((T.num(it.mult, 1) + T.num(el.dataset.d)) * 100) / 100, 0.25, 10);
      const b = $('[data-mult="' + el.dataset.i + '"]'); if (b) b.textContent = T.fmtNum(it.mult, 2) + 'x';
      updateEditorTotal();
    },
    'food-save': () => {
      captureEditorFields();
      const e = ui.edit;
      const items = e.items.filter((it) => String(it.name).trim());
      if (!items.length) { toast('Add at least one item.'); return; }
      if (items.some((it) => !(T.num(it.kcal) >= 0))) { toast('Check the calorie values.'); return; }
      const rec = {
        id: e.id || T.uid(), day: e.day, t: e.t || Date.now(), meal: e.meal, title: String(e.title || '').trim().slice(0, 100) || items.map((i) => i.name).join(', ').slice(0, 100),
        source: e.source === 'ai' ? 'ai' : (e.source || 'quick'), notes: e.notes || '',
        items: items.map((it) => ({ id: it.id || T.uid(), name: String(it.name).trim().slice(0, 80), portion: it.portion || '', grams: T.num(it.grams), kcal: T.num(it.kcal), protein: T.num(it.protein), carbs: T.num(it.carbs), fat: T.num(it.fat), fiber: T.num(it.fiber), mult: T.num(it.mult, 1) }))
      };
      store.commit((s) => { const i = s.foods.findIndex((f) => f.id === rec.id); if (i >= 0) s.foods[i] = rec; else s.foods.push(rec); });
      const kc = Math.round(T.sumItems(rec.items).kcal);
      ui.edit = null; closeModal();
      ui.fuelDay = rec.day;
      toast('Logged ' + kc + ' kcal. Foodmaxxing.');
      if (view !== 'fuel') go('fuel'); else render();
    },
    'food-del': async () => {
      captureEditorFields();
      const id = ui.edit.id;
      const ok = await confirmBox('Delete this meal?', 'This cannot be undone.', 'Delete', true);
      if (ok) { store.commit((s) => { s.foods = s.foods.filter((f) => f.id !== id); }); ui.edit = null; render(); }
      else showEditor();
    },
    // settings
    'set-theme': (el) => { store.commit((s2) => { s2.settings.theme = el.dataset.v; }); applyTheme(); render(); openSettings(); },
    'set-unit': (el) => { store.commit((s) => { s.settings.unit = el.dataset.v; }); render(); openSettings(); },
    'set-dist': (el) => { store.commit((s) => { s.settings.dist = el.dataset.v; }); render(); openSettings(); },
    'calc-targets': () => {
      const p = readProfile();
      const bw = T.fromDisplayWeight($('#st-bw').value, S().settings.unit);
      if (!(bw >= 20) || !(p.cm >= 100) || !(p.age >= 10)) { $('#calc-out').textContent = 'Fill in weight, height and age first.'; return; }
      const t = T.targets(Object.assign({ kg: bw }, p));
      $('#tg-kcal').value = t.kcal; $('#tg-p').value = t.protein; $('#tg-c').value = t.carbs; $('#tg-f').value = t.fat;
      $('#calc-out').textContent = 'Maintenance is about ' + t.tdee + ' kcal. Targets filled in, press Save settings to keep them.';
    },
    'clear-key': () => { const k = $('#st-key'); if (k) k.value = ''; store.setApiKey(''); toast('API key removed.'); },
    'save-settings': () => saveSettings(),
    'export': () => exportData(),
    'import': () => importData(),
    'copy-json': async () => {
      const ta = $('#ex-json');
      try { await navigator.clipboard.writeText(ta.value); toast('Copied.'); }
      catch (e) { ta.focus(); ta.select(); toast('Copy blocked. Text selected, copy it manually.'); }
    },
    'download-json': () => {
      try {
        const blob = new Blob([$('#ex-json').value], { type: 'application/json' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob); a.download = 'true-sbl-' + T.dateKey(Date.now()) + '.json';
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 2000);
      } catch (e) { toast('Download not allowed here. Use Copy.'); }
    },
    'do-import': async () => {
      const raw = $('#im-json').value.trim();
      let data;
      try { data = JSON.parse(raw); } catch (e) { $('#im-err').textContent = 'That is not valid JSON.'; return; }
      if (!data || typeof data !== 'object' || !data.settings || !Array.isArray(data.workouts)) { $('#im-err').textContent = 'This does not look like a True SBL export.'; return; }
      const ok = await confirmBox('Replace all data?', 'Everything currently saved will be replaced by the import.', 'Import', true);
      if (!ok) return;
      store.replaceAll(data);
      toast('Data imported.'); render();
    },
    'restore-routines': async () => {
      const ok = await confirmBox('Restore SBL routines?', 'Adds back any missing SBL preset routines. Your own routines stay.', 'Restore', false);
      if (!ok) return;
      store.commit((s) => {
        D.ROUTINES.forEach((r) => { if (!s.routines.some((x) => x.id === r.id)) s.routines.push(Object.assign(JSON.parse(JSON.stringify(r)), { builtin: true })); });
      });
      toast('SBL routines restored.'); render();
    },
    'reset-all': async () => {
      const ok = await confirmBox('Reset everything?', 'Deletes all workouts, cardio, food logs, routines and settings. Export first if you want a backup.', 'Delete everything', true);
      if (!ok) return;
      store.replaceAll(window.TSL_STORE.defaults());
      toast('Fresh start. Sub5 arc begins again. Go bench.'); go('home');
    }
  };
  function captureRoutineName() {
    const n = $('[data-rn="name"]'), no = $('[data-rn="note"]');
    if (n) ui.routineEdit.name = n.value;
    if (no) ui.routineEdit.note = no.value;
  }
  function backFromCustom(mode, newId) {
    if (mode === 'routine' && ui.routineEdit) {
      if (newId) { ui.routineEdit.exercises.push({ exId: newId, sets: 3, reps: '4-8', rest: S().settings.restSec }); showRoutineEditor(); }
      else openPicker('routine');
    } else if (mode === 'active' && S().active) {
      if (newId) { ui.picker = { mode: 'active' }; pickExercise(newId); }
      else openPicker('active');
    } else openPicker('browse');
  }
  function moveEx(i, d) {
    const a = S().active; const j = i + d;
    if (!a || j < 0 || j >= a.exercises.length) return;
    store.commit(() => { [a.exercises[i], a.exercises[j]] = [a.exercises[j], a.exercises[i]]; });
    render();
  }
  async function reScan(extra) {
    // Re-run the AI with the user's answer, from the stored frames.
    const sc = ui.scan; if (!sc || !sc.blobs) return;
    captureEditorFields();
    const btn = $('[data-act="rescan"]'); if (btn) { btn.disabled = true; btn.textContent = 'Thinking...'; }
    const mode = aiAvailable();
    try {
      sc.note = (sc.note ? sc.note + '\n' : '') + extra;
      sc.ctl = new AbortController();
      const prompt = AI.buildPrompt({ frameCount: sc.blobs.length, fromVideo: sc.kind === 'video', note: sc.note, style: sc.style, region: sc.region });
      const text = mode === 'claude' ? await AI.callSample(sampleFn, prompt, sc.blobs, sc.ctl.signal) : await AI.callApi(store.getApiKey(), prompt, sc.blobs, sc.ctl.signal);
      const res = T.normalizeAI(text);
      const keep = { meal: ui.edit.meal, day: ui.edit.day };
      openEditor({ id: null, day: keep.day, meal: keep.meal, title: res.title, items: res.items, notes: res.notes, assumptions: res.assumptions, question: res.question, source: 'ai' });
      toast('Estimate updated.');
    } catch (e) {
      toast((e && e.message) || 'Re-estimate failed.');
      if (btn) { btn.disabled = false; btn.textContent = 'Re-estimate'; }
    }
  }

  function onClick(ev) {
    const el = ev.target.closest('[data-act]');
    if (!el || el.disabled) return;
    const fn = actions[el.dataset.act];
    if (!fn) return;
    if (el.tagName === 'A') ev.preventDefault();
    Promise.resolve(fn(el, ev)).catch((e) => { console.error(e); toast('Something went wrong: ' + (e && e.message ? e.message : e)); });
  }
  document.addEventListener('click', onClick);

  document.addEventListener('input', (ev) => {
    const el = ev.target;
    if (el.dataset.sf) {
      const { st } = findSet(el.dataset.ex, el.dataset.set); if (!st) return;
      const v = el.value;
      store.commit(() => {
        if (el.dataset.sf === 'weight') st.weight = v === '' ? '' : Math.max(0, T.fromDisplayWeight(v, unit()));
        else if (el.dataset.sf === 'reps') st.reps = v === '' ? '' : Math.max(0, Math.round(T.num(v)));
        else st.rir = v === '' ? '' : T.clamp(Math.round(T.num(v)), 0, 10);
      });
      if (st.done) updateWkStats();
      return;
    }
    if (el.dataset.wk === 'name') { store.commit((s) => { s.active.name = el.value.slice(0, 80); }); return; }
    if (el.dataset.exn) { const ex = S().active && S().active.exercises.find((e) => e.uid === el.dataset.exn); if (ex) store.commit(() => { ex.notes = el.value.slice(0, 200); }); return; }
    if (el.dataset.pk === 'q') { ui.picker.q = el.value; renderPicker(); return; }
    if (el.dataset.re) { const e = ui.routineEdit.exercises[+el.dataset.i]; if (e) e[el.dataset.re] = el.value; return; }
    if (el.dataset.ef && ui.edit) {
      const it = ui.edit.items[+el.dataset.i]; if (!it) return;
      if (el.dataset.ef === 'name') it.name = el.value;
      else it[el.dataset.ef] = Math.max(0, T.num(el.value, 0));
      updateEditorTotal();
      return;
    }
    if (el.id === 'ed-q' && ui.edit) { ui.edit.q = el.value; renderFoodSearch(); return; }
    if (['cf-dur', 'cf-dist'].indexOf(el.id) >= 0) { updateCardioCalc(); return; }
    if (el.id === 'cf-kcal') { const a = $('#cf-auto'); if (a) a.checked = false; }
  });
  document.addEventListener('change', (ev) => {
    const el = ev.target;
    if (el.dataset.pk === 'sbl') { ui.picker.sbl = el.checked; renderPicker(); return; }
    if (el.dataset.scan) { onScanFiles(el, el.dataset.scan); return; }
    if (el.dataset.actChange === 'chart-ex') { ui.chartEx = el.value; render(); return; }
    if (el.id === 'cf-type' || el.id === 'cf-auto') { updateCardioCalc(); return; }
    if (el.id === 'im-file' && el.files && el.files[0]) {
      const r = new FileReader();
      r.onload = () => { $('#im-json').value = String(r.result || ''); };
      r.readAsText(el.files[0]);
    }
  });
  document.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape' && modalOpen()) closeModal();
    if (ev.key === 'Enter' && ev.target.id === 'bw-input') actions['bw-add']();
  });
  // Pressing Enter in a set row moves to the next input instead of submitting anything.
  document.addEventListener('keydown', (ev) => {
    if (ev.key !== 'Enter' || !ev.target.dataset || !ev.target.dataset.sf) return;
    ev.preventDefault();
    const inputs = $$('input[data-sf]', app);
    const i = inputs.indexOf(ev.target);
    if (inputs[i + 1]) inputs[i + 1].focus(); else ev.target.blur();
  });

  // ---------- boot ----------
  $('#settings-btn').innerHTML = icon('gear');
  store.onStatus((st, msg) => {
    const el = $('#sync');
    el.textContent = st === 'synced' ? 'Saved to your account' : st === 'error' ? 'Sync issue' : st === 'memory' ? 'Not saved' : 'Saved on device';
    if (msg) toast(msg);
  });
  function showNet() {
    const el = $('#sync');
    if (!navigator.onLine) el.textContent = 'Offline, saved on phone';
    else el.textContent = store.status() === 'synced' ? 'Saved to your account' : store.status() === 'memory' ? 'Not saved' : 'Saved on device';
  }
  showNet();
  window.addEventListener('online', () => { showNet(); store.sync(); });
  window.addEventListener('offline', showNet);
  window.addEventListener('hashchange', () => { if (modalOpen()) closeModal(); route(); });
  setInterval(tick, 250);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) { tick(); hideLockCard(); }
    else if (S().active) showLockCard();
  });
  window.addEventListener('pagehide', () => { if (S().active) showLockCard(); });
  if (lockSupported()) {
    navigator.serviceWorker.addEventListener('message', (ev) => {
      const m = ev.data || {};
      if (m.type === 'tsl-tick') lockTickFromCard(m.data);
    });
    // Opened from the card's tick button while the app was closed.
    const q = new URLSearchParams(location.search);
    if (q.get('tick')) {
      const [exUid, setId] = q.get('tick').split('~');
      history.replaceState(null, '', location.pathname + (location.hash || '#home'));
      setTimeout(() => lockTickFromCard({ exUid, setId }), 0);
    }
  }
  route();

  async function connectClaude() {
    if (!inClaude) return;
    try {
      const [dbNs, user, sample] = await Promise.all([
        window.claude.use('db').catch(() => null),
        window.claude.use('user').catch(() => null),
        window.claude.use('sample').catch(() => null)
      ]);
      if (sample) {
        sampleFn = sample;
        try { sampleLimits = await sample.limits(); } catch (e) { sampleLimits = null; }
      }
      if (dbNs && user) {
        const id = await user.id();
        if (id) {
          const changed = await store.attachDb(dbNs, id);
          if (changed && !modalOpen()) render();
        }
      }
    } catch (e) { /* keep local mode */ }
  }
  connectClaude();

  // Offline install for the standalone PWA (not inside the Claude viewer, which forbids service workers).
  if (!inClaude && 'serviceWorker' in navigator && window.top === window && /^https?:$/.test(location.protocol)) {
    // When a new version takes over, reload once so the new files run (data is already saved).
    const hadController = !!navigator.serviceWorker.controller;
    let reloading = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadController || reloading || modalOpen()) return;
      reloading = true; location.reload();
    });
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then((reg) => {
        // Check for a new version each time the app comes back to the front.
        document.addEventListener('visibilitychange', () => { if (!document.hidden) reg.update().catch(() => {}); });
      }).catch(() => {});
    });
  }

  // Test hook (used by the automated test suite only).
  window.__TSL_TEST__ = { store, actions, ui, render, showLockCard, hideLockCard, lockCardContent, lockTickFromCard, setSample: (fn, limits) => { sampleFn = fn; sampleLimits = limits; } };
})();

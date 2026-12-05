/* True SBL: state + persistence.
 * Inside claude.ai the artifact's per-user database keeps data across devices (private to each person).
 * Everywhere, localStorage keeps a fast local copy. The API key only ever lives in localStorage. */
(function (root) {
  'use strict';
  const isNode = typeof module !== 'undefined' && module.exports && typeof require === 'function';
  const T = root.TSL || (isNode ? require('./logic.js') : null);
  const D = root.TSL_DATA || (isNode ? require('./data.js') : null);
  const LS_KEY = 'truesbl:v1';
  const LS_APIKEY = 'truesbl:apikey';

  function defaults() {
    return {
      v: 2,
      updatedAt: 0,
      settings: {
        unit: 'kg', dist: 'km', restSec: 150, bodyKg: 70, region: 'any', style: 'home', sblOnly: false,
        targets: { kcal: 2200, protein: 140, carbs: 250, fat: 70 },
        profile: { sex: 'male', age: 22, cm: 175, activity: 'moderate', goal: 'recomp' }
      },
      routines: JSON.parse(JSON.stringify(D.ROUTINES)).map((r) => Object.assign(r, { builtin: true })),
      customExercises: [],
      active: null,
      cardioActive: null,
      weights: [],
      workouts: [],
      cardio: [],
      foods: []
    };
  }

  // Fill gaps so older or partial saved data never crashes the UI.
  function sanitize(s) {
    const d = defaults();
    if (!s || typeof s !== 'object') return d;
    const out = Object.assign({}, d, s);
    out.settings = Object.assign({}, d.settings, s.settings || {});
    out.settings.targets = Object.assign({}, d.settings.targets, (s.settings || {}).targets || {});
    out.settings.profile = Object.assign({}, d.settings.profile, (s.settings || {}).profile || {});
    ['routines', 'customExercises', 'weights', 'workouts', 'cardio', 'foods'].forEach((k) => {
      if (!Array.isArray(out[k])) out[k] = d[k];
    });
    out.workouts = out.workouts.filter((w) => w && w.id && Array.isArray(w.exercises));
    out.cardio = out.cardio.filter((c) => c && c.id);
    out.foods = out.foods.filter((f) => f && f.id && Array.isArray(f.items));
    out.routines = out.routines.filter((r) => r && r.id && Array.isArray(r.exercises));
    if (out.active && (!out.active.clock || !Array.isArray(out.active.exercises))) out.active = null;
    if (out.cardioActive && !out.cardioActive.clock) out.cardioActive = null;
    // v2: bench press ranks arrived; give existing users the Bench Day routine once.
    if ((out.v || 1) < 2) {
      const bench = D.ROUTINES.find((r) => r.id === 'sbl-bench-day');
      if (bench && !out.routines.some((r) => r.id === bench.id)) out.routines.unshift(Object.assign(JSON.parse(JSON.stringify(bench)), { builtin: true }));
      out.v = 2;
    }
    return out;
  }

  function safeLocal() {
    try { const k = '__t'; localStorage.setItem(k, '1'); localStorage.removeItem(k); return localStorage; } catch (e) { return null; }
  }

  // Split state into documents of bounded size (one per month for history).
  function toDocs(s) {
    const docs = {};
    docs.core = {
      v: s.v, updatedAt: s.updatedAt, settings: s.settings, routines: s.routines,
      customExercises: s.customExercises, active: s.active, cardioActive: s.cardioActive, weights: s.weights
    };
    const put = (prefix, list) => list.forEach((it) => {
      const ts = prefix === 'f' ? (T.parseDateKey(it.day) || it.t) : (it.startedAt || it.t);
      const key = prefix + '-' + T.monthKey(ts);
      (docs[key] = docs[key] || { items: [] }).items.push(it);
    });
    put('w', s.workouts); put('c', s.cardio); put('f', s.foods);
    return docs;
  }
  function fromDocs(map) {
    if (!map.core) return null;
    const s = Object.assign({}, map.core, { workouts: [], cardio: [], foods: [] });
    Object.keys(map).forEach((k) => {
      const m = /^([wcf])-\d{4}-\d{2}$/.exec(k);
      if (!m) return;
      const items = Array.isArray(map[k].items) ? map[k].items : [];
      const target = m[1] === 'w' ? 'workouts' : m[1] === 'c' ? 'cardio' : 'foods';
      s[target] = s[target].concat(items);
    });
    return sanitize(s);
  }

  function createStore(opts) {
    opts = opts || {};
    const ls = safeLocal();
    let state = defaults();
    let db = null, uid = null;
    const lastWritten = {};
    let syncTimer = null, syncing = false, syncAgain = false;
    const listeners = [];
    let status = ls ? 'local' : 'memory';

    function emitStatus(s, msg) { status = s; listeners.forEach((fn) => fn(s, msg)); }

    function loadLocal() {
      if (!ls) return null;
      try { const raw = ls.getItem(LS_KEY); return raw ? sanitize(JSON.parse(raw)) : null; } catch (e) { return null; }
    }
    function saveLocal() {
      if (!ls) return;
      try { ls.setItem(LS_KEY, JSON.stringify(state)); } catch (e) { /* storage full or blocked */ }
    }

    const local = loadLocal();
    if (local) state = local;

    function get() { return state; }

    // Every mutation goes through here.
    function commit(mutator) {
      if (typeof mutator === 'function') mutator(state);
      state.updatedAt = Date.now();
      saveLocal();
      scheduleSync();
    }

    function replaceAll(next) {
      state = sanitize(next);
      state.updatedAt = Date.now();
      saveLocal();
      scheduleSync();
    }

    function scheduleSync() {
      if (!db || !uid) return;
      clearTimeout(syncTimer);
      syncTimer = setTimeout(sync, opts.syncDelay == null ? 900 : opts.syncDelay);
    }

    async function sync() {
      if (!db || !uid) return;
      if (syncing) { syncAgain = true; return; }
      syncing = true;
      try {
        const docs = toDocs(state);
        const keys = new Set(Object.keys(docs).concat(Object.keys(lastWritten)));
        for (const k of keys) {
          const body = docs[k] || { items: [] };
          const str = JSON.stringify(body);
          if (lastWritten[k] === str) continue;
          await db.collection('data/users/' + uid).doc(k).set(JSON.parse(str));
          lastWritten[k] = str;
        }
        emitStatus('synced');
      } catch (e) {
        const code = e && e.code;
        if (code === 'quota_exceeded') emitStatus('error', 'Cloud storage is full. Your data is still saved on this device.');
        else if (code === 'invalid_argument') { emitStatus('local', 'Cloud save is not available for your access level. Saving on this device.'); db = null; }
        else emitStatus('error', 'Cloud sync failed. Will retry on your next change.');
      } finally {
        syncing = false;
        if (syncAgain) { syncAgain = false; scheduleSync(); }
      }
    }

    // Connect the artifact database (if any) and reconcile with the local copy.
    async function attachDb(dbNs, userId) {
      if (!dbNs || !userId) return false;
      try {
        const snap = await Promise.race([
          dbNs.collection('data/users/' + userId).get(),
          new Promise((_, rej) => setTimeout(() => rej({ code: 'timeout' }), 10000))
        ]);
        const map = {};
        snap.docs.forEach((d) => { if (d.exists) map[d.id] = d.data(); });
        db = dbNs; uid = userId;
        const remote = fromDocs(map);
        Object.keys(map).forEach((k) => { lastWritten[k] = JSON.stringify(map[k]); });
        let changed = false;
        if (remote && (remote.updatedAt || 0) > (state.updatedAt || 0)) {
          state = remote; saveLocal(); changed = true;
        } else if (!remote || (state.updatedAt || 0) > (remote.updatedAt || 0)) {
          await sync();
        }
        emitStatus('synced');
        return changed;
      } catch (e) {
        emitStatus('local', 'Could not reach cloud storage. Saving on this device.');
        return false;
      }
    }

    function getApiKey() { try { return (ls && ls.getItem(LS_APIKEY)) || ''; } catch (e) { return ''; } }
    function setApiKey(k) { try { if (!ls) return; if (k) ls.setItem(LS_APIKEY, k); else ls.removeItem(LS_APIKEY); } catch (e) { /* ignore */ } }

    return {
      get, commit, replaceAll, attachDb, sync, getApiKey, setApiKey,
      onStatus: (fn) => listeners.push(fn),
      status: () => status,
      hasLocal: !!ls
    };
  }

  const api = { createStore, defaults, sanitize, toDocs, fromDocs, LS_KEY };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.TSL_STORE = api;
})(typeof self !== 'undefined' ? self : this);

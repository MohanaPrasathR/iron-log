/* LastSet core: storage, exercise grouping, progress analytics, charts. */
(function () {
  'use strict';
  const P = window.GymParser;

  /* ---------- tiny helpers ---------- */
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const num = (n) => (n == null || isNaN(n) ? '' : String(Math.round(n * 100) / 100));
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const parseISO = (iso) => { const [y, m, d] = iso.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)); };
  const fmtDate = (iso, withYear = true) => { const d = parseISO(iso); return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}${withYear ? ' ' + d.getUTCFullYear() : ''}`; };
  const fmtDay = (iso) => { const d = parseISO(iso); return `${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d.getUTCDay()]} ${fmtDate(iso)}`; };
  const isoOf = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; // the day on this phone's clock
  const todayISO = () => isoOf(new Date());
  const daysBetween = (a, b) => Math.round((parseISO(b) - parseISO(a)) / 86400000);
  const addDays = (iso, n) => { const d = parseISO(iso); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

  const UNIT_SHORT = { kg: 'kg', db: 'db', kb: 'kb', bb: 'bb', plate: ' plate', stack: ' stack', lb: 'lb', bw: 'bw' };
  const wStr = (s) => (s.w == null ? '' : num(s.w) + (UNIT_SHORT[s.u] != null ? UNIT_SHORT[s.u] : s.u ? ' ' + s.u : ''));
  const repStr = (s) => `${s.r == null ? '?' : num(s.r)}${s.r2 != null ? '/' + num(s.r2) : ''}${s.f ? 'f' : ''}${s.rpe ? ' @' + num(s.rpe) : ''}`;
  function fmtSets(sets, ex) {
    if (!sets.length) return ex && ex.minutes != null ? `${num(ex.minutes)} min` : '';
    // when straps / wraps differ between sets, each run of sets gets its own small tag
    const mixed = !!ex && ex.sets === sets && supMixed(ex);
    const groups = [];
    sets.forEach((s) => {
      const sk = mixed ? supKey(s.sup) : '';
      const k = wStr(s) + (s.warm ? '|w' : '') + (s.drop ? '|d' : '') + '|' + sk;
      const g = groups[groups.length - 1];
      if (g && g.k === k) g.sets.push(s); else groups.push({ k, w: wStr(s), warm: !!s.warm, drop: !!s.drop, sup: mixed && Array.isArray(s.sup) ? s.sup : [], sets: [s] });
    });
    return groups.map((g) => `<span class="${g.warm ? 'warm' : ''}">${g.w ? esc(g.w) + ' × ' : ''}${g.sets.map((s) => esc(repStr(s))).join(', ')}${g.warm ? ' (warm-up)' : ''}${g.drop ? ' (drop set)' : ''}${g.sup.length ? ` <span class="sup-tag">${g.sup.map((k) => esc(SUPPORT_LABEL[k] || k)).join(' + ')}</span>` : ''}</span>`).join('  ·  ');
  }
  function setsToText(sets) {
    const out = []; let lastW = null;
    sets.forEach((s) => {
      const w = wStr(s);
      if (w && w !== lastW) { out.push(w); lastW = w; }
      out.push(repStr(s));
    });
    return out.join(' ').replace(/ (?=\d)/g, ' ').replace(/(\d+f?) (\d)/g, '$1, $2');
  }

  /* ---------- storage ---------- */
  const mem = {};
  let idb = null;
  let dbName = 'iron-log';
  function openDB(name) {
    return new Promise((resolve) => {
      try {
        const req = indexedDB.open(name, 1);
        req.onupgradeneeded = () => req.result.createObjectStore('kv');
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
      } catch (e) { resolve(null); }
    });
  }
  const DB = {
    async init(name) { dbName = name || 'iron-log'; idb = await openDB(dbName); },
    name: () => dbName,
    /* removes this device's copy of the data (used on sign-out / account deletion) */
    wipe() {
      // also the copy kept in localStorage when this browser has no IndexedDB, and what is in memory
      try { Object.keys(localStorage).filter((k) => k.startsWith(dbName + ':')).forEach((k) => localStorage.removeItem(k)); } catch (e) { /* storage blocked */ }
      Object.keys(mem).forEach((k) => { delete mem[k]; });
      try { indexedDB.deleteDatabase(dbName + '-photos'); } catch (e) { /* no IndexedDB: there are no photos either */ } // progress photos (measure.js)
      return new Promise((resolve) => {
        try { if (idb) idb.close(); idb = null; const r = indexedDB.deleteDatabase(dbName); r.onsuccess = r.onerror = r.onblocked = () => resolve(); } catch (e) { resolve(); }
      });
    },
    async get(k) {
      if (!idb) { try { const v = localStorage.getItem(dbName + ':' + k); return v ? JSON.parse(v) : mem[k] || null; } catch (e) { return mem[k] || null; } }
      return withStore('readonly', (st) => st.get(k)).then((v) => (v == null ? null : v), () => null);
    },
    /* resolves true once it is safely on this device; false (and hooks.unsaved) when the phone refused, e.g. it is full */
    async set(k, v) {
      mem[k] = v;
      let ok = true;
      if (!idb) { try { localStorage.setItem(dbName + ':' + k, JSON.stringify(v)); } catch (e) { ok = false; } }
      else ok = await withStore('readwrite', (st) => st.put(v, k)).then(() => true, () => false);
      if (!ok && hooks.unsaved) hooks.unsaved();
      return ok;
    },
  };
  /* one read or write. Phones may close the database while the app sleeps, so a failed start opens it again and tries once more */
  function withStore(mode, run) {
    const go = () => new Promise((resolve, reject) => {
      const tx = idb.transaction('kv', mode), req = run(tx.objectStore('kv'));
      tx.oncomplete = () => resolve(req.result);
      tx.onabort = tx.onerror = () => reject(tx.error || new Error('storage'));
    });
    return go().catch(async (e) => {
      if (e && e.name === 'QuotaExceededError') throw e;
      const again = await openDB(dbName); if (!again) throw e;
      idb = again; return go();
    });
  }

  /* ---------- state ---------- */
  const S = { sessions: [], aliases: {}, names: {}, deleted: {}, metaTime: 0, food: {}, body: {}, prefs: { always: ['Wrist curls'], support: { straps: false, wraps: false } }, G: new Map(), byDate: new Map(), fromSeed: false };
  const hooks = { changed: null, unsaved: null }; // cloud sync listens to changed; app.js warns on unsaved

  const clone = (o) => JSON.parse(JSON.stringify(o));
  const sigOf = (s) => JSON.stringify(s, (k, v) => (k === 'mtime' ? undefined : v));
  const sigs = new Map(); // date -> signature of the session as last saved
  function primeSigs() { sigs.clear(); S.sessions.forEach((s) => sigs.set(s.date, sigOf(s))); }

  async function load(name) {
    await DB.init(name);
    let sessions = await DB.get('sessions');
    if (!sessions || !sessions.length) {
      sessions = clone((window.GYM_SEED && window.GYM_SEED.sessions) || []);
      S.fromSeed = sessions.length > 0;
      await DB.set('sessions', sessions);
    }
    S.sessions = sessions;
    S.aliases = (await DB.get('aliases')) || {};
    S.names = (await DB.get('names')) || {};
    S.deleted = (await DB.get('deleted')) || {};
    S.metaTime = (await DB.get('metaTime')) || 0;
    const pr = await DB.get('prefs'); if (pr) S.prefs = Object.assign(S.prefs, pr);
    for (const k of DAYMAPS) S[k] = (await DB.get(k)) || {};
    primeSigs();
    rebuild();
  }
  const notify = () => { try { if (hooks.changed) hooks.changed(); } catch (e) { /* sync must never break saving */ } };
  /* every save stamps what changed, so two devices can tell which copy is newer */
  async function saveSessions() {
    const now = Date.now(), seen = new Set();
    S.sessions.forEach((s) => {
      seen.add(s.date);
      const g = sigOf(s);
      if (sigs.get(s.date) !== g) { s.mtime = now; sigs.set(s.date, g); delete S.deleted[s.date]; }
    });
    [...sigs.keys()].forEach((d) => { if (!seen.has(d)) { sigs.delete(d); S.deleted[d] = now; } });
    await Promise.all([DB.set('sessions', S.sessions), DB.set('deleted', S.deleted)]);
    rebuild();
    notify();
  }
  async function saveMeta() {
    S.metaTime = Date.now();
    await Promise.all([DB.set('aliases', S.aliases), DB.set('names', S.names), DB.set('prefs', S.prefs), DB.set('metaTime', S.metaTime)]);
  }
  const savePrefs = async () => { await saveMeta(); notify(); };
  const saveAliases = async () => { await saveMeta(); rebuild(); notify(); };
  /* day records kept apart from the workouts: what you ate (food) and your body measurements (body), one record per day.
     Like a workout day, the newest edit of a day wins when two phones meet; an emptied day is kept (empty) so it wins too. */
  const DAYMAPS = ['food', 'body'];
  async function saveDay(kind, date, rec) {
    if (!DAYMAPS.includes(kind) || !/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error('bad day record');
    S[kind][date] = Object.assign({}, rec, { mtime: Date.now() });
    await DB.set(kind, S[kind]);
    notify();
  }

  /* ---------- cloud merge (used by cloud.js) ---------- */
  const snapshot = () => ({ v: 1, sessions: S.sessions, deleted: S.deleted, aliases: S.aliases, names: S.names, prefs: S.prefs, metaTime: S.metaTime, food: S.food, body: S.body });
  /* data from outside this phone (the cloud copy, a backup file) is checked before it is used: days need a real date, and
     the fields the screens show as they are (units, straps and wraps, minutes, numbers) may only hold what the app itself
     writes. So a doctored copy can never put its own markup (a fake "sign in again" link) into the app. */
  const UNITS = new Set(['kg', 'lb', 'db', 'bb', 'kb', 'stack', 'plate', 'bw']);
  const SUPS = new Set(['straps', 'wraps']);
  const isNum = (v) => typeof v === 'number' && isFinite(v);
  const toNum = (v) => (isNum(v) ? v : typeof v === 'string' && v.trim() !== '' && isFinite(+v) ? +v : null);
  const MEALS = ['breakfast', 'lunch', 'dinner', 'snacks'];
  const BODY_KEYS = ['kg', 'fat', 'waist', 'chest', 'arm', 'thigh', 'hips', 'neck'];
  const str = (v, n) => (typeof v === 'string' ? v.slice(0, n) : '');
  const amt = (v) => { const x = toNum(v); return x != null && x >= 0 && x < 100000 ? Math.round(x * 10) / 10 : 0; };
  function cleanFood(x) { // a food of your own: per serving
    if (!x || typeof x !== 'object' || !str(x.name, 80).trim()) return null;
    return { id: str(x.id, 40) || 'own-' + Math.random().toString(36).slice(2, 9), name: str(x.name, 80).trim(), serving: str(x.serving, 40), g: amt(x.g), kcal: amt(x.kcal), p: amt(x.p), c: amt(x.c), f: amt(x.f) };
  }
  function cleanRoutine(x) { // a saved workout to start again: { id, name, folder, items: [{ name, sets, ss }] }
    if (!x || typeof x !== 'object' || !str(x.name, 60).trim() || !Array.isArray(x.items)) return null;
    const items = x.items.filter((i) => i && str(i.name, 80).trim()).slice(0, 40).map((i) => {
      const n = toNum(i.sets), o = { name: str(i.name, 80).trim(), sets: n != null && n >= 1 && n <= 20 ? Math.round(n) : 3 };
      if (typeof i.ss === 'string' && /^[A-Z]$/.test(i.ss)) o.ss = i.ss;
      return o;
    });
    return items.length ? { id: str(x.id, 40) || 'r-' + Math.random().toString(36).slice(2, 9), name: str(x.name, 60).trim(), folder: str(x.folder, 40).trim(), items } : null;
  }
  function cleanEntry(x) { // one food eaten: the amounts are already worked out for what was eaten
    if (!x || typeof x !== 'object' || !str(x.name, 80).trim()) return null;
    return { id: str(x.id, 40), food: str(x.food, 40), meal: MEALS.includes(x.meal) ? x.meal : 'snacks', name: str(x.name, 80).trim(), qty: amt(x.qty), unit: str(x.unit, 40), g: amt(x.g), kcal: amt(x.kcal), p: amt(x.p), c: amt(x.c), f: amt(x.f) };
  }
  function cleanBlob(b) {
    if (!b || typeof b !== 'object') return b;
    const out = clone(b);
    if (Array.isArray(out.sessions)) {
      out.sessions = out.sessions.filter((s) => s && typeof s.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s.date) && Array.isArray(s.exercises));
      out.sessions.forEach((s) => {
        if ('mins' in s && !isNum(s.mins)) delete s.mins;
        if (!isNum(s.mtime)) s.mtime = 0;
        s.exercises = s.exercises.filter((e) => e && typeof e.name === 'string' && Array.isArray(e.sets));
        s.exercises.forEach((e) => {
          if (e.unit != null && !UNITS.has(e.unit)) delete e.unit;
          if ('minutes' in e && e.minutes != null && !isNum(e.minutes)) e.minutes = toNum(e.minutes);
          if ('ss' in e && !(typeof e.ss === 'string' && /^[A-Z]$/.test(e.ss))) delete e.ss;
          e.sets = e.sets.filter((x) => x && typeof x === 'object');
          e.sets.forEach((x) => {
            if (x.u != null && !UNITS.has(x.u)) x.u = null;
            if ('w' in x && x.w != null && !isNum(x.w)) x.w = toNum(x.w);
            if ('r' in x && x.r != null && !isNum(x.r)) x.r = toNum(x.r);
            if ('sup' in x) { if (Array.isArray(x.sup)) x.sup = x.sup.filter((k) => SUPS.has(k)); else delete x.sup; }
            if ('rpe' in x) { x.rpe = toNum(x.rpe); if (x.rpe == null || x.rpe < 1 || x.rpe > 10) delete x.rpe; }
            if ('drop' in x && x.drop !== true) delete x.drop;
          });
        });
      });
    }
    if (out.deleted && typeof out.deleted === 'object') Object.keys(out.deleted).forEach((d) => { if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || !isNum(out.deleted[d])) delete out.deleted[d]; });
    else out.deleted = {};
    const pf = out.prefs && out.prefs.profile;
    if (pf && typeof pf === 'object') {
      ['age', 'kg', 'cm', 'days', 'minutes'].forEach((k) => { if (pf[k] != null && !isNum(pf[k])) pf[k] = toNum(pf[k]); });
      if (pf.wUnit != null && pf.wUnit !== 'kg' && pf.wUnit !== 'lb') pf.wUnit = 'kg';
      if (pf.hUnit != null && pf.hUnit !== 'cm' && pf.hUnit !== 'ft') pf.hUnit = 'cm';
      if (pf.name != null && typeof pf.name !== 'string') pf.name = '';
    }
    if (out.prefs && out.prefs.defaultUnit != null && !UNITS.has(out.prefs.defaultUnit)) out.prefs.defaultUnit = 'kg';
    if (pf && typeof pf === 'object' && pf.sex != null && pf.sex !== 'm' && pf.sex !== 'f') delete pf.sex;
    const dt = out.prefs && out.prefs.diet;
    if (dt != null) {
      if (typeof dt !== 'object') delete out.prefs.diet;
      else {
        if (!['lose', 'keep', 'gain'].includes(dt.goal)) dt.goal = 'keep';
        ['pace', 'kcal', 'protein'].forEach((k) => { if (dt[k] != null) { dt[k] = toNum(dt[k]); if (dt[k] != null && (dt[k] < 0 || dt[k] > 20000)) dt[k] = null; } });
      }
    }
    if (out.prefs && out.prefs.rest != null) { const r = out.prefs.rest; out.prefs.rest = {}; if (r && typeof r === 'object') Object.keys(r).slice(0, 1000).forEach((k) => { const v = toNum(r[k]); if (v != null && v >= 10 && v <= 900) out.prefs.rest[k] = Math.round(v); }); }
    if (out.prefs && out.prefs.bar != null) { const v = toNum(out.prefs.bar); if (v == null || v < 5 || v > 30) delete out.prefs.bar; else out.prefs.bar = v; }
    if (out.prefs && out.prefs.routines != null) out.prefs.routines = Array.isArray(out.prefs.routines) ? out.prefs.routines.map(cleanRoutine).filter(Boolean).slice(0, 300) : [];
    if (out.prefs && out.prefs.folders != null) out.prefs.folders = Array.isArray(out.prefs.folders) ? out.prefs.folders.filter((f) => typeof f === 'string' && f.trim()).map((f) => f.trim().slice(0, 40)).slice(0, 50) : [];
    if (out.prefs && out.prefs.foods != null) out.prefs.foods = Array.isArray(out.prefs.foods) ? out.prefs.foods.map(cleanFood).filter(Boolean).slice(0, 2000) : [];
    // food: { day: { items: [{ id, meal, name, g, qty, unit, kcal, p, c, f }], mtime } }; body: { day: { kg, waist, ..., mtime } }
    const days = (m, each) => {
      if (!m || typeof m !== 'object' || Array.isArray(m)) return {};
      const o = {};
      Object.keys(m).forEach((d) => { const r = m[d]; if (/^\d{4}-\d{2}-\d{2}$/.test(d) && r && typeof r === 'object' && isNum(r.mtime)) { const c = each(r); if (c) o[d] = Object.assign(c, { mtime: r.mtime }); } });
      return o;
    };
    if ('food' in out) out.food = days(out.food, (r) => ({ items: (Array.isArray(r.items) ? r.items : []).map(cleanEntry).filter(Boolean).slice(0, 200) }));
    if ('body' in out) out.body = days(out.body, (r) => { const o = {}; BODY_KEYS.forEach((k) => { const v = toNum(r[k]); if (v != null && v > 0 && v < 1000) o[k] = v; }); return o; });
    return out;
  }
  /* combine this device's data with the cloud copy: newest edit of each day wins, deletions are remembered */
  function mergeBlob(cloud) {
    if (!cloud || !Array.isArray(cloud.sessions)) return clone(snapshot());
    cloud = cleanBlob(cloud);
    const local = new Map(S.sessions.map((s) => [s.date, s]));
    const remote = new Map(cloud.sessions.map((s) => [s.date, s]));
    const deleted = Object.assign({}, cloud.deleted || {});
    Object.keys(S.deleted).forEach((d) => { deleted[d] = Math.max(deleted[d] || 0, S.deleted[d]); });
    const sessions = [];
    new Set([...local.keys(), ...remote.keys()]).forEach((d) => {
      const a = local.get(d), b = remote.get(d);
      const pick = a && b ? ((b.mtime || 0) > (a.mtime || 0) ? b : a) : (a || b);
      if ((deleted[d] || 0) > (pick.mtime || 0)) return; // deleted after its last edit
      sessions.push(pick);
    });
    const useLocalMeta = (S.metaTime || 0) >= (cloud.metaTime || 0);
    const dayMaps = {};
    DAYMAPS.forEach((k) => {
      const a = S[k] || {}, b = cloud[k] || {}, m = {};
      new Set([...Object.keys(a), ...Object.keys(b)]).forEach((d) => { m[d] = !b[d] || (a[d] && (a[d].mtime || 0) >= (b[d].mtime || 0)) ? a[d] : b[d]; });
      dayMaps[k] = m;
    });
    return clone({
      v: 1, sessions, deleted, ...dayMaps,
      aliases: useLocalMeta ? S.aliases : (cloud.aliases || {}),
      names: useLocalMeta ? S.names : (cloud.names || {}),
      prefs: useLocalMeta ? S.prefs : Object.assign({}, S.prefs, cloud.prefs || {}),
      metaTime: Math.max(S.metaTime || 0, cloud.metaTime || 0),
    });
  }
  async function applyBlob(b) {
    S.sessions = b.sessions; S.deleted = b.deleted || {}; S.aliases = b.aliases || {}; S.names = b.names || {};
    S.prefs = Object.assign(S.prefs, b.prefs || {}); S.metaTime = b.metaTime || 0;
    DAYMAPS.forEach((k) => { S[k] = b[k] || {}; });
    primeSigs();
    await Promise.all([DB.set('sessions', S.sessions), DB.set('deleted', S.deleted), DB.set('aliases', S.aliases), DB.set('names', S.names), DB.set('prefs', S.prefs), DB.set('metaTime', S.metaTime), ...DAYMAPS.map((k) => DB.set(k, S[k]))]);
    rebuild();
  }

  const canon = (key) => { let k = key, n = 0; while (S.aliases[k] && S.aliases[k] !== k && n++ < 20) k = S.aliases[k]; return k; };
  const keyOf = (name) => canon(P.nameKey(name));

  /* ---------- grouping + analytics ---------- */
  function rebuild() {
    S.sessions.sort((a, b) => a.date.localeCompare(b.date));
    S.byDate = new Map(S.sessions.map((s) => [s.date, s]));
    const G = new Map();
    S.sessions.forEach((s) => {
      s.exercises.forEach((ex, idx) => {
        const base = P.nameKey(ex.name);
        const key = canon(base);
        let g = G.get(key);
        if (!g) { g = { key, entries: [], variants: new Map() }; G.set(key, g); }
        const st = P.exerciseStats(ex);
        g.entries.push({ date: s.date, ex, idx, st, session: s });
        const nm = P.tidyName(ex.name);
        g.variants.set(nm, (g.variants.get(nm) || 0) + 1);
      });
    });
    G.forEach((g) => {
      const top = [...g.variants.entries()].sort((a, b) => b[1] - a[1])[0];
      g.name = S.names[g.key] || (top ? top[0] : 'Unknown');
      g.hasWeight = g.entries.some((e) => e.st.top > 0);
      g.hasReps = g.entries.some((e) => e.st.reps > 0);
      g.hasMinutes = g.entries.some((e) => e.ex.minutes != null);
      // one point per date
      const byDate = new Map();
      g.entries.forEach((e) => {
        const p = byDate.get(e.date) || { date: e.date, top: 0, topUnit: null, best1: 0, vol: 0, reps: 0, sets: 0, bestReps: 0, minutes: 0, entries: [] };
        if (e.st.top > p.top) { p.top = e.st.top; p.topUnit = e.st.topUnit; }
        p.best1 = Math.max(p.best1, e.st.best1);
        p.bestReps = Math.max(p.bestReps, e.st.bestReps);
        p.vol += e.st.vol; p.reps += e.st.reps; p.sets += e.st.sets;
        if (e.ex.minutes != null) p.minutes += e.ex.minutes;
        p.entries.push(e);
        byDate.set(e.date, p);
      });
      g.series = [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
      g.metric = g.hasWeight ? 'best1' : g.hasReps ? 'bestReps' : 'minutes';
      let prev = 0;
      g.series.forEach((p, i) => {
        const v = p[g.metric];
        p.pr = v > prev && i > 0 && prev > 0;
        p.prevBest = prev;
        if (v > prev) prev = v;
      });
      g.first = g.series[0] ? g.series[0].date : null;
      g.last = g.series.length ? g.series[g.series.length - 1].date : null;
      g.count = g.series.length;
    });
    S.G = G;
  }

  const groupsSorted = () => [...S.G.values()].filter((g) => g.key !== 'unknown').sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));

  function lastPerformance(key, beforeDate) {
    const g = S.G.get(key);
    if (!g) return null;
    const pts = g.series.filter((p) => !beforeDate || p.date < beforeDate);
    const p = pts[pts.length - 1];
    if (!p) return null;
    const e = p.entries.find((x) => x.ex.sets.length) || p.entries[0];
    return { date: p.date, ex: e.ex, session: e.session };
  }

  /* ---------- merge suggestions ---------- */
  function lev(a, b, max) {
    if (Math.abs(a.length - b.length) > max) return max + 1;
    const dp = Array.from({ length: a.length + 1 }, (_, i) => [i]);
    for (let j = 1; j <= b.length; j++) dp[0][j] = j;
    for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    return dp[a.length][b.length];
  }
  function mergeSuggestions() {
    const gs = groupsSorted();
    const out = [];
    gs.forEach((small) => {
      if (small.count > 3) return;
      let best = null;
      gs.forEach((big) => {
        if (big === small || big.count <= small.count) return;
        const a = small.key, b = big.key;
        // only near-identical spellings: a different first letters (mid/wide, front/rear) means a different exercise
        const d = lev(a, b, 2);
        const score = d <= 1 && a.length >= 7 && a.slice(0, 2) === b.slice(0, 2) ? 1 : d === 2 && a.length >= 12 && a.slice(0, 3) === b.slice(0, 3) ? 2 : 99;
        if (score < 99 && (!best || score < best.score || (score === best.score && big.count > best.big.count))) best = { score, big };
      });
      if (best) out.push({ from: small, to: best.big });
    });
    return out;
  }

  /* ---------- dashboard numbers ---------- */
  function weekStart(iso) { const d = parseISO(iso); const wd = (d.getUTCDay() + 6) % 7; d.setUTCDate(d.getUTCDate() - wd); return d.toISOString().slice(0, 10); }
  function dashboard() {
    const sessions = S.sessions.filter((s) => s.exercises.some((e) => e.sets.length || e.minutes != null));
    const today = todayISO();
    const monthKey = (iso) => iso.slice(0, 7);
    const perMonth = new Map();
    sessions.forEach((s) => perMonth.set(monthKey(s.date), (perMonth.get(monthKey(s.date)) || 0) + 1));
    const thisM = today.slice(0, 7);
    const lastM = addDays(thisM + '-01', -1).slice(0, 7);
    // weekly consistency over last 12 weeks
    const weeks = new Set(sessions.map((s) => weekStart(s.date)));
    let streak = 0;
    let w = weekStart(today);
    if (!weeks.has(w)) w = addDays(w, -7);
    while (weeks.has(w)) { streak++; w = addDays(w, -7); }
    let sets = 0, vol = 0;
    S.G.forEach((g) => g.entries.forEach((e) => { sets += e.st.sets; vol += e.st.vol; }));

    // PRs in the last 60 days, most recent first
    const prs = [];
    S.G.forEach((g) => {
      if (g.key === 'unknown') return;
      g.series.forEach((p) => {
        if (p.pr && daysBetween(p.date, today) <= 60 && g.count >= 4) prs.push({ g, p });
      });
    });
    prs.sort((a, b) => b.p.date.localeCompare(a.p.date) || b.g.count - a.g.count);

    // most improved: estimated 1RM, early average vs recent best
    const improved = [];
    S.G.forEach((g) => {
      if (!g.hasWeight || g.key === 'unknown') return;
      const pts = g.series.filter((p) => p.best1 > 0);
      if (pts.length < 6 || daysBetween(pts[0].date, pts[pts.length - 1].date) < 60) return;
      const start = pts.slice(0, 2).reduce((a, p) => a + p.best1, 0) / 2;
      const now = Math.max(...pts.slice(-3).map((p) => p.best1));
      improved.push({ g, start, now, pct: (now - start) / start, pts });
    });
    improved.sort((a, b) => b.pct - a.pct);

    return { sessions, perMonth, thisM, lastM, streak, sets, vol, prs, improved, today };
  }

  /* ---------- charts (SVG) ---------- */
  const niceTicks = (min, max, n = 4) => {
    if (min === max) { min -= 1; max += 1; }
    const span = max - min, step0 = span / n, mag = Math.pow(10, Math.floor(Math.log10(step0)));
    const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= step0) || step0;
    const lo = Math.floor(min / step) * step, hi = Math.ceil(max / step) * step;
    const t = []; for (let v = lo; v <= hi + 1e-9; v += step) t.push(Math.round(v * 1000) / 1000);
    return t;
  };

  /* points: [{date, y, label, pr}] */
  function lineChart(el, points, opts = {}) {
    if (!points.length) { el.innerHTML = '<div class="empty">No data in this range.</div>'; return; }
    const W = 720, H = opts.height || 260, m = { l: 44, r: 14, t: 14, b: 28 };
    const xs = points.map((p) => parseISO(p.date).getTime());
    // optional trend overlay: { fit: [{date, y}, ...], proj: [{date, y}, ...] } drawn as a faint line and a dashed projection
    const ov = opts.overlay || null, ovPts = ov ? [...(ov.fit || []), ...(ov.proj || [])] : [];
    const ovX = ovPts.map((p) => parseISO(p.date).getTime());
    let x0 = Math.min(...xs, ...ovX), x1 = Math.max(...xs, ...ovX);
    if (x0 === x1) { x0 -= 86400000 * 15; x1 += 86400000 * 15; }
    const ys = points.map((p) => p.y).concat(ovPts.map((p) => p.y));
    const ticks = niceTicks(Math.min(...ys, opts.zero ? 0 : Infinity), Math.max(...ys));
    const y0 = ticks[0], y1 = ticks[ticks.length - 1];
    const X = (t) => m.l + ((t - x0) / (x1 - x0)) * (W - m.l - m.r);
    const Y = (v) => H - m.b - ((v - y0) / (y1 - y0 || 1)) * (H - m.t - m.b);
    const color = opts.color || 'var(--chart1)';
    let svg = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(opts.label || 'chart')}">`;
    ticks.forEach((t) => { svg += `<line class="grid-line" x1="${m.l}" x2="${W - m.r}" y1="${Y(t)}" y2="${Y(t)}"/><g class="axis"><text x="${m.l - 6}" y="${Y(t) + 4}" text-anchor="end">${num(t)}</text></g>`; });
    // x ticks: up to 6 evenly spaced
    const nx = Math.min(6, Math.max(2, Math.floor((W - m.l - m.r) / 110)));
    for (let i = 0; i <= nx; i++) {
      const t = x0 + ((x1 - x0) * i) / nx, d = new Date(t);
      svg += `<g class="axis"><text x="${X(t)}" y="${H - 8}" text-anchor="${i === 0 ? 'start' : i === nx ? 'end' : 'middle'}">${MONTHS[d.getUTCMonth()]} ${String(d.getUTCFullYear()).slice(2)}</text></g>`;
    }
    const path = points.map((p, i) => `${i ? 'L' : 'M'}${X(xs[i]).toFixed(1)},${Y(p.y).toFixed(1)}`).join('');
    svg += `<path d="${path}" fill="none" stroke="${color}" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round" opacity=".9"/>`;
    if (ov) {
      const seg = (pp, cls) => (pp && pp.length > 1 ? `<path class="${cls}" fill="none" stroke-linecap="round" d="${pp.map((p, i) => `${i ? 'L' : 'M'}${X(parseISO(p.date).getTime()).toFixed(1)},${Y(p.y).toFixed(1)}`).join('')}"/>` : '');
      svg += seg(ov.fit, 'trend-fit') + seg(ov.proj, 'trend-proj');
    }
    const show = points.length <= 90;
    points.forEach((p, i) => {
      if (show || p.pr) svg += `<circle cx="${X(xs[i]).toFixed(1)}" cy="${Y(p.y).toFixed(1)}" r="${p.pr ? 4.5 : 3}" fill="${p.pr ? color : 'var(--surface)'}" stroke="${color}" stroke-width="2"/>`;
    });
    svg += '<line class="hover-line" y1="' + m.t + '" y2="' + (H - m.b) + '" stroke="var(--muted)" stroke-dasharray="3 3" style="display:none"/></svg><div class="tip" hidden></div>';
    el.classList.add('chart');
    el.innerHTML = svg;
    const svgEl = el.querySelector('svg'), tip = el.querySelector('.tip'), hl = el.querySelector('.hover-line');
    const move = (ev) => {
      const r = svgEl.getBoundingClientRect();
      const cx = ((ev.clientX - r.left) / r.width) * W;
      let bi = 0, bd = Infinity;
      xs.forEach((x, i) => { const d = Math.abs(X(x) - cx); if (d < bd) { bd = d; bi = i; } });
      const p = points[bi];
      tip.hidden = false;
      tip.innerHTML = `<b>${esc(fmtDate(p.date))}</b><br>${p.label}`;
      const px = (X(xs[bi]) / W) * r.width;
      tip.style.left = Math.min(Math.max(px, 60), r.width - 60) + 'px';
      tip.style.top = (Y(p.y) / H) * r.height + 'px';
      hl.setAttribute('x1', X(xs[bi])); hl.setAttribute('x2', X(xs[bi])); hl.style.display = '';
    };
    const leave = () => { tip.hidden = true; hl.style.display = 'none'; };
    svgEl.addEventListener('pointermove', move);
    svgEl.addEventListener('pointerdown', move);
    svgEl.addEventListener('pointerleave', leave);
  }

  function barChart(el, bars, opts = {}) {
    // bars: [{label, value, sub}]
    const W = 720, H = opts.height || 180, m = { l: 30, r: 6, t: 10, b: 24 };
    const max = Math.max(1, ...bars.map((b) => b.value));
    const ticks = niceTicks(0, max, 3), top = ticks[ticks.length - 1];
    const bw = (W - m.l - m.r) / bars.length;
    let svg = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(opts.label || 'bar chart')}">`;
    ticks.forEach((t) => { const y = H - m.b - (t / top) * (H - m.t - m.b); svg += `<line class="grid-line" x1="${m.l}" x2="${W - m.r}" y1="${y}" y2="${y}"/><g class="axis"><text x="${m.l - 5}" y="${y + 4}" text-anchor="end">${t}</text></g>`; });
    const every = Math.ceil(bars.length / 10);
    bars.forEach((b, i) => {
      const h = (b.value / top) * (H - m.t - m.b), x = m.l + i * bw;
      svg += `<rect x="${x + bw * 0.12}" y="${H - m.b - h}" width="${bw * 0.76}" height="${Math.max(h, b.value ? 1 : 0)}" rx="2" fill="var(--chart1)"><title>${esc(b.sub || b.label)}: ${b.value}</title></rect>`;
      if (i % every === 0) svg += `<g class="axis"><text x="${x + bw / 2}" y="${H - 8}" text-anchor="middle">${esc(b.label)}</text></g>`;
    });
    el.classList.add('chart');
    el.innerHTML = svg + '</svg>';
  }

  function heatmap(el, counts, today, weeks = 53) {
    // counts: Map iso -> intensity (number). That many weeks, ending this week.
    const cell = 12, gap = 3;
    const start = addDays(weekStart(today), -7 * (weeks - 1));
    const vals = [...counts.values()].filter((v) => v > 0).sort((a, b) => a - b);
    const q = (p) => vals[Math.floor((vals.length - 1) * p)] || 0;
    const t1 = q(0.33), t2 = q(0.66);
    const lvl = (v) => (!v ? 0 : v <= t1 ? 1 : v <= t2 ? 2 : v <= q(0.95) ? 3 : 4);
    const W = weeks * (cell + gap) + 28, H = 7 * (cell + gap) + 18;
    let svg = `<svg class="heat" viewBox="0 0 ${W} ${H}" role="img" aria-label="Workout calendar for the last ${weeks} weeks">`;
    let lastMonth = -1;
    for (let w = 0; w < weeks; w++) {
      const wd = addDays(start, w * 7), mo = parseISO(wd).getUTCMonth();
      if (mo !== lastMonth) { svg += `<g class="axis"><text x="${28 + w * (cell + gap)}" y="10">${MONTHS[mo]}</text></g>`; lastMonth = mo; }
      for (let d = 0; d < 7; d++) {
        const iso = addDays(wd, d);
        if (iso > today) continue;
        const v = counts.get(iso) || 0;
        svg += `<rect x="${28 + w * (cell + gap)}" y="${16 + d * (cell + gap)}" width="${cell}" height="${cell}" fill="var(--heat${lvl(v)})"><title>${esc(fmtDay(iso))}${v ? ' · ' + v + ' sets' : ''}</title></rect>`;
      }
    }
    ['Mon', 'Wed', 'Fri'].forEach((n, i) => { svg += `<g class="axis"><text x="0" y="${16 + i * 2 * (cell + gap) + 10}">${n}</text></g>`; });
    el.innerHTML = svg + '</svg>';
  }

  function sparkline(values, w = 90, h = 26) {
    if (values.length < 2) return '';
    const mn = Math.min(...values), mx = Math.max(...values), span = mx - mn || 1;
    const pts = values.map((v, i) => `${((i / (values.length - 1)) * (w - 4) + 2).toFixed(1)},${(h - 3 - ((v - mn) / span) * (h - 6)).toFixed(1)}`).join(' ');
    return `<svg class="spark" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true"><polyline points="${pts}" fill="none" stroke="var(--chart1)" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"/></svg>`;
  }

  /* ---------- zip reader (for Google Takeout .zip) ---------- */
  async function readZipJson(file) {
    const buf = await file.arrayBuffer();
    const dv = new DataView(buf), u8 = new Uint8Array(buf);
    let e = u8.length - 22;
    while (e >= 0 && dv.getUint32(e, true) !== 0x06054b50) e--;
    if (e < 0) throw new Error('Not a zip file');
    const count = dv.getUint16(e + 10, true);
    let p = dv.getUint32(e + 16, true);
    const out = [];
    for (let i = 0; i < count; i++) {
      if (dv.getUint32(p, true) !== 0x02014b50) break;
      const method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true);
      const nlen = dv.getUint16(p + 28, true), elen = dv.getUint16(p + 30, true), clen = dv.getUint16(p + 32, true);
      const off = dv.getUint32(p + 42, true);
      const name = new TextDecoder().decode(u8.subarray(p + 46, p + 46 + nlen));
      p += 46 + nlen + elen + clen;
      if (!/\/Keep\/[^/]+\.json$/i.test(name) && !/^Keep\/[^/]+\.json$/i.test(name)) continue;
      const ln = dv.getUint16(off + 26, true), le = dv.getUint16(off + 28, true);
      const data = u8.subarray(off + 30 + ln + le, off + 30 + ln + le + csize);
      let bytes = data;
      if (method === 8) {
        const ds = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
        bytes = new Uint8Array(await new Response(ds).arrayBuffer());
      }
      out.push({ name, text: new TextDecoder().decode(bytes) });
    }
    return out;
  }

  /* ---------- import ---------- */
  async function importKeepTexts(items) {
    // items: [{name, text}] of Keep JSON files
    const report = { notes: 0, skipped: 0, days: 0, added: 0, replaced: 0, kept: 0, warnings: [] };
    const found = new Map();
    items.forEach((it) => {
      let j; try { j = JSON.parse(it.text); } catch (e) { report.skipped++; return; }
      const text = j.textContent || (j.listContent || []).map((x) => x.text).join('\n');
      const r = P.parseNote(text || '', { title: j.title || it.name });
      if (!r.days.length) { report.skipped++; return; }
      report.notes++;
      r.warnings.forEach((w) => report.warnings.push(`${j.title || it.name}: ${w}`));
      r.days.forEach((d) => { const old = found.get(d.date); if (!old || d.rawText.length > old.rawText.length) found.set(d.date, d); });
    });
    found.forEach((d) => {
      report.days++;
      const cur = S.byDate.get(d.date);
      if (!cur) { S.sessions.push(d); report.added++; }
      else if (cur.src === 'keep' && !cur.edited) { S.sessions[S.sessions.indexOf(cur)] = d; report.replaced++; }
      else report.kept++;
    });
    await saveSessions();
    return report;
  }

  /* ---------- straps / wrist wraps ---------- */
  function supportFromText(text) {
    const t = (text || '').toLowerCase(), out = [];
    const noStraps = /\b(wos|w\/o|without straps?|no straps?|not (using )?straps?)\b/.test(t);
    if (!noStraps && /\b(ws|w ?straps?|with straps?|straps?|wstraps?)\b/.test(t)) out.push('straps');
    const noWraps = /\b(not|no|without|wo) (the )?wrist (supports?|wraps?)\b/.test(t);
    if (!noWraps && /\bwrist (supports?|wraps?)\b|\bwraps?\b/.test(t)) out.push('wraps');
    return out;
  }
  const GRIP_LIFT = /\b(rows?|pull ?downs?|pulldowns?|pull ?ups?|shrugs?|rdl|deadlift\w*|lat|t ?bar|tbar|pullovers?)\b/i;
  /* what you used for this exercise: set explicitly in the app, else read from the note text */
  function supportOf(ex, session) {
    if (Array.isArray(ex.support)) return ex.support;
    const own = supportFromText([ex.raw, ex.name, ex.note].join(' '));
    if (own.length) return own;
    if (/\b(wos|without straps?|no straps?)\b/i.test([ex.raw, ex.name].join(' '))) return [];
    if (session) {
      const head = (session.rawText || '').split('\n')[0] || '';
      const dayText = [head, session.label, session.note].join(' ');
      const day = supportFromText(dayText);
      if (/\bw(ith)?\s*str\b/i.test(dayText) && !day.includes('straps')) day.push('straps');
      return day.filter((x) => x !== 'straps' || muscleOf(ex.name) === 'Back' || GRIP_LIFT.test(ex.name));
    }
    return [];
  }
  const SUPPORT_LABEL = { straps: 'Straps', wraps: 'Wrist wraps' };
  /* per set: a set saved by the app carries sup: ['straps', 'wraps'] (only when used).
     If any set of an exercise has it, sets without it used nothing. Older entries
     have one choice for the whole exercise, which then counts for every set. */
  const SUP_ORDER = ['straps', 'wraps'];
  const supKey = (a) => SUP_ORDER.filter((k) => Array.isArray(a) && a.includes(k)).join('+');
  const hasSetSup = (ex) => !!ex && Array.isArray(ex.sets) && ex.sets.some((s) => Array.isArray(s.sup));
  function setSupport(s, ex, session) {
    if (Array.isArray(s.sup)) return s.sup;
    return hasSetSup(ex) ? [] : supportOf(ex, session);
  }
  function supMixed(ex) {
    if (!hasSetSup(ex)) return false;
    return new Set(ex.sets.map((s) => supKey(s.sup))).size > 1;
  }
  /* chips beside the exercise name only when every set used the same thing; otherwise fmtSets tags each run of sets */
  const supportChips = (ex, session) => (supMixed(ex) ? [] : supportOf(ex, session)).map((k) => `<span class="chip sup">${SUPPORT_LABEL[k]}</span>`).join('');

/* ---------- muscle groups (guessed from the exercise name) ---------- */
  const MUSCLE_RULES = [
    ['Cardio', /\b(cardio|bike|cycl\w*|cycle|air ?dyne|ar dyne|fan bike|treadmill|run\w*|jog\w*|swim\w*|walk|stair\w*|rowing machine)\b/],
    ['Neck', /\bneck\b/],
    ['Abs', /\b(abs?|crunch\w*|leg raise\w*|raise leg|oblique\w*|plank|roller|hanging|twist|sit ?ups?|v ups?|knee raise\w*|cable rotation|woodchop\w*)\b/],
    ['Shoulders', /\b(shoulder|sh press|ohp|arnold|lateral\w*|front raise\w*|rear (delt|fly|flies|flye\w*|pec)|face ?pulls?|upright|shrug\w*|y t raise|lu raise\w*|delt\w*|military|stn v|standing v|rev(erse)? (db )?(fly|flies|flyew*)|internal|external|rotator)\b/],
    ['Legs', /\b(legs?|squat\w*|lunge\w*|calf|calves|calve|adductor\w*|abductor\w*|hip thrust\w*|rdl|deadlift\w*|glute\w*|hamstring\w*|hack\w*|step ups?|sumo|quad\w*|goblet|pendulum|farmers?|kb swing\w*|kettlebell swing\w*|leg press\w*)\b/],
    ['Arms', /\b(curl\w*|curls?|tri\w*|bi|skull\w*|pushdown\w*|push ?downs?|rope|ohe|preacher|hammer|kick ?bags?|kickbacks?|extensors?|flexors?|wrist|forearm\w*|biceps?|triceps?|concentration|spider|zottman|zotmann|bar push|brachiow*|close (grip )?press|ez|reverse (bb|ez|barbell)|rev (bb|ez))\b/],
    ['Back', /\b(rows?|pull ?ups?|chin ?ups?|pull ?downs?|pulldowns?|lat|lats|t ?bar|tbar|hyper\w*|pullovers?|pull overs?|back|seated row\w*|straight arm|scapula\w*|inverted)\b/],
    ['Chest', /\b(press\w*|pec|pecs|fl(y|ies|yes|ye)|chest|push ?ups?|dips?|svend|crossover\w*|smith)\b/],
  ];
  const MUSCLES = ['Chest', 'Back', 'Shoulders', 'Arms', 'Legs', 'Abs', 'Neck', 'Cardio'];
  const SMALL_MUSCLES = new Set(['Abs', 'Neck', 'Cardio']);
  const muscleCache = new Map();
  function muscleOf(name) {
    const s = String(name || '').toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
    if (muscleCache.has(s)) return muscleCache.get(s);
    let res = 'Other';
    for (const [m, re] of MUSCLE_RULES) if (re.test(s)) { res = m; break; }
    if (res === 'Other') res = LIB_GROUP.get(P.nameKey(name)) || res; // body-map exercises the name rules miss
    muscleCache.set(s, res);
    return res;
  }
  const hasWork = (e) => e.sets.length > 0 || e.minutes != null;
  /* last date each muscle was properly trained (2+ exercises, or any for abs/neck/cardio) */
  function muscleLast() {
    const out = {};
    S.sessions.forEach((s) => {
      const c = {};
      s.exercises.forEach((e) => { if (hasWork(e)) { const m = muscleOf(e.name); c[m] = (c[m] || 0) + 1; } });
      Object.keys(c).forEach((m) => { if (c[m] >= (SMALL_MUSCLES.has(m) ? 1 : 2)) out[m] = s.date; });
    });
    return out;
  }
  /* Starter exercises so a brand-new account still has something to train: [name, unit] */
  const LIBRARY = {
    Chest: [['Flat bench press', 'bb'], ['Incline dumbbell press', 'db'], ['Incline machine press', 'kg'], ['Pec fly machine', 'kg'], ['Cable crossover', 'kg'], ['Decline press', 'kg'], ['Dips', 'bw'], ['Push ups', 'bw']],
    Back: [['Pull ups', 'bw'], ['Lat pulldown', 'kg'], ['Seated cable row', 'kg'], ['Barbell row', 'bb'], ['One-arm dumbbell row', 'db'], ['T-bar row', 'kg'], ['Straight-arm pulldown', 'kg'], ['Hyperextension', 'kg']],
    Shoulders: [['Shoulder press', 'db'], ['Lateral raises', 'db'], ['Front raises', 'db'], ['Rear delt fly', 'db'], ['Face pulls', 'kg'], ['Shrugs', 'db'], ['Arnold press', 'db'], ['Upright row', 'bb']],
    Arms: [['Barbell curl', 'bb'], ['Dumbbell curl', 'db'], ['Hammer curl', 'db'], ['Incline dumbbell curl', 'db'], ['Preacher curl', 'bb'], ['Triceps pushdown', 'kg'], ['Skull crushers', 'bb'], ['Overhead triceps extension', 'db'], ['Wrist curls', 'db'], ['Reverse curl', 'bb']],
    Legs: [['Squat', 'bb'], ['Leg press', 'kg'], ['Romanian deadlift', 'bb'], ['Leg extension', 'kg'], ['Leg curl', 'kg'], ['Hip thrust', 'bb'], ['Calf raises', 'kg'], ['Lunges', 'db'], ['Adductor machine', 'kg'], ['Abductor machine', 'kg']],
    Abs: [['Crunches', 'bw'], ['Hanging leg raises', 'bw'], ['Cable crunch', 'kg'], ['Ab roller', 'bw'], ['Russian twist', 'kg']],
    Neck: [['Neck crunches', 'kg'], ['Neck extension', 'kg']],
    Cardio: [['Cycling', 'min'], ['Treadmill', 'min'], ['Rowing machine', 'min'], ['Air bike', 'min'], ['Swimming', 'min']],
  };
  const LIB_UNIT = new Map(), LIB_GROUP = new Map();
  Object.keys(LIBRARY).forEach((m) => LIBRARY[m].forEach(([n, u]) => LIB_UNIT.set(P.nameKey(n), u)));
  /* more starter exercises (the body map's per-muscle lists): [{ name, unit, group }] */
  function addLibrary(list) {
    list.forEach(({ name, unit, group }) => {
      const k = P.nameKey(name);
      if (!LIB_UNIT.has(k)) LIB_UNIT.set(k, unit);
      if (!LIB_GROUP.has(k)) LIB_GROUP.set(k, group);
    });
    muscleCache.clear();
  }
  /* a good weight unit for an exercise you have never logged */
  function defaultUnitFor(name) {
    let u = LIB_UNIT.get(P.nameKey(name)) || 'kg';
    if (u === 'bw') u = 'kg';
    if ((S.prefs.defaultUnit || 'kg') === 'lb' && ['kg', 'db', 'bb'].includes(u)) u = 'lb';
    return u;
  }
  /* the exercises you did the last time you trained this muscle, in order; starter ones for new accounts */
  function exercisesFor(muscle, beforeDate) {
    const need = SMALL_MUSCLES.has(muscle) ? 1 : 3;
    for (let i = S.sessions.length - 1; i >= 0; i--) {
      const s = S.sessions[i];
      if (s.date >= beforeDate) continue;
      const all = s.exercises.filter(hasWork);
      const mine = all.filter((e) => muscleOf(e.name) === muscle);
      if (mine.length >= need || (mine.length >= 1 && mine.length / all.length >= 0.5)) {
        const seen = new Set(), names = [];
        mine.forEach((e) => { const k = keyOf(e.name); if (!seen.has(k)) { seen.add(k); names.push(S.G.has(k) ? S.G.get(k).name : P.tidyName(e.name)); } });
        return names;
      }
    }
    const own = groupsSorted().filter((g) => muscleOf(g.name) === muscle).slice(0, 6).map((g) => g.name);
    if (own.length >= 3) return own;
    const have = new Set(own.map((n) => keyOf(n)));
    const starter = (LIBRARY[muscle] || []).map(([n]) => n).filter((n) => !have.has(keyOf(n))).slice(0, 5 - own.length);
    return own.concat(starter);
  }
  /* "also common" shortcuts: your own frequent exercises, topped up with starter ones */
  function suggestFor(muscles, exclude) {
    const cutoff = addDays(todayISO(), -200);
    const own = groupsSorted().filter((g) => muscles.includes(muscleOf(g.name)) && g.last >= cutoff && !exclude.has(g.key)).slice(0, 10);
    if (own.length >= 6) return own;
    const seen = new Set([...exclude, ...own.map((g) => g.key)]);
    const extra = [];
    muscles.forEach((m) => (LIBRARY[m] || []).forEach(([n]) => { const k = keyOf(n); if (!seen.has(k)) { seen.add(k); extra.push({ name: n, key: k }); } }));
    return own.concat(extra).slice(0, 10);
  }

  /* ---------- next-day soreness check-in ---------- */
  const SORE_LEVELS = [
    { v: 0, label: 'Not sore', note: 'Could push harder next time.' },
    { v: 1, label: 'Mild', note: 'A light stimulus.' },
    { v: 2, label: 'Good sore', note: 'Good session: you hit it properly.' },
    { v: 3, label: 'Very sore', note: 'Great session, but recover well.' },
  ];
  /* muscles a workout actually trained (2+ exercises, or any for abs/neck) */
  function sessionMuscles(s) {
    const c = {};
    s.exercises.forEach((e) => { if (hasWork(e)) { const m = muscleOf(e.name); c[m] = (c[m] || 0) + 1; } });
    return MUSCLES.filter((m) => m !== 'Cardio' && c[m] >= (SMALL_MUSCLES.has(m) ? 1 : 2));
  }
  /* the most recent workout from the last 3 days that has not had its check-in yet */
  function pendingSoreness() {
    const today = todayISO();
    for (let i = S.sessions.length - 1; i >= 0; i--) {
      const s = S.sessions[i];
      if (s.date >= today) continue;
      if (daysBetween(s.date, today) > 3) return null;
      const ms = sessionMuscles(s);
      if (!ms.length || s.soreSkipped) continue;
      const open = ms.filter((m) => !s.soreness || s.soreness[m] == null);
      if (open.length) return { session: s, muscles: ms, open };
    }
    return null;
  }
  async function setSoreness(date, muscle, level) {
    const s = S.byDate.get(date); if (!s) return;
    s.soreness = Object.assign({}, s.soreness || {});
    if (level == null) delete s.soreness[muscle]; else s.soreness[muscle] = level;
    s.edited = true;
    await saveSessions();
  }

  /* ---------- what's next: learns your split ----------
     Groups recent workouts into "day types" (Legs, Back, ...) by the exercises they share,
     learns the order you rotate through them, and spots A/B versions of the same day
     (week 1 one set of exercises, week 2 another). Works for any split, nothing hard-coded. */
  // SPLIT_DECAY: each older workout counts 10% less, so a change of routine shows up within 1-2 weeks
  // (back-test on 181 workouts: same day-type accuracy as 0.97, and quicker to learn a new day type)
  const SPLIT_DAYS = 240, SPLIT_JOIN = 0.34, SPLIT_GAP_OTHER = 0.3, SPLIT_DECAY = 0.9;
  function dayProfile(s) {
    const work = s.exercises.filter(hasWork);
    const keys = new Set(), mv = {};
    work.forEach((e) => { keys.add(keyOf(e.name)); const m = muscleOf(e.name); if (m !== 'Other') mv[m] = (mv[m] || 0) + 1; });
    return { s, keys, mv };
  }
  /* names in notes vary ("W Pullups" / "Pull upsW ws", "In Adductor" / "Adductor in"), so compare loosely */
  const matchCache = new Map();
  function exMatch(a, b) {
    if (a === b) return true;
    const ck = a < b ? a + '|' + b : b + '|' + a;
    if (matchCache.has(ck)) return matchCache.get(ck);
    const short = a.length <= b.length ? a : b, long = short === a ? b : a;
    let ok = false;
    if (short.length >= 4) {
      let lcs = 0; // longest common substring
      for (let i = 0; i < short.length && lcs < short.length - i; i++) for (let j = short.length; j > i + lcs; j--) if (long.includes(short.slice(i, j))) { lcs = j - i; break; }
      if (lcs / short.length >= 0.7 && lcs >= 4) ok = true;
      if (!ok) {
        const bg = (s) => { const m = new Map(); for (let i = 0; i < s.length - 1; i++) { const g = s.slice(i, i + 2); m.set(g, (m.get(g) || 0) + 1); } return m; };
        const x = bg(a), y = bg(b); let n = 0; x.forEach((c, g) => { n += Math.min(c, y.get(g) || 0); });
        ok = (2 * n) / (a.length + b.length - 2) >= 0.7;
      }
    }
    matchCache.set(ck, ok);
    return ok;
  }
  const jacc = (a, b) => {
    if (!a.size || !b.size) return 0;
    let m = 0, n = 0;
    a.forEach((k) => { if (b.has(k) || [...b].some((x) => exMatch(k, x))) m++; });
    b.forEach((k) => { if (a.has(k) || [...a].some((x) => exMatch(k, x))) n++; });
    const inter = (m + n) / 2;
    return inter / (a.size + b.size - inter);
  };
  const cosMv = (a, b) => { let d = 0, x = 0, y = 0; Object.keys(a).forEach((k) => { x += a[k] * a[k]; if (b[k]) d += a[k] * b[k]; }); Object.keys(b).forEach((k) => { y += b[k] * b[k]; }); return x && y ? d / Math.sqrt(x * y) : 0; };
  const daySim = (a, b) => 0.6 * jacc(a.keys, b.keys) + 0.4 * cosMv(a.mv, b.mv);
  function splitModel(beforeDate) {
    const from = addDays(beforeDate, -SPLIT_DAYS);
    const items = S.sessions.filter((s) => s.date < beforeDate && s.date >= from && s.exercises.filter(hasWork).length >= 3).map(dayProfile);
    const clusters = [];
    items.forEach((it) => {
      let best = null, bs = 0;
      clusters.forEach((c) => {
        const rec = c.members.slice(-4);
        const v = rec.reduce((a, m) => a + daySim(it, m), 0) / rec.length;
        if (v > bs) { bs = v; best = c; }
      });
      if (best && bs >= SPLIT_JOIN) { best.members.push(it); it.c = best; } else { const c = { id: clusters.length, members: [it] }; clusters.push(c); it.c = c; }
    });
    clusters.forEach((c) => {
      const mv = {};
      c.members.forEach((m) => Object.keys(m.mv).forEach((k) => { mv[k] = (mv[k] || 0) + m.mv[k]; }));
      const tot = Object.values(mv).reduce((a, b) => a + b, 0) || 1;
      const top = Object.keys(mv).sort((a, b) => mv[b] - mv[a]).filter((k, i) => i === 0 || mv[k] / tot >= 0.22).slice(0, 3);
      c.name = top.length ? top.join(' + ') : 'Mixed';
      c.last = c.members[c.members.length - 1].s.date;
    });
    return { items, clusters };
  }
  /* which version of a day type comes next: the one from 2 times ago if you alternate, else the last one */
  function dayVersion(c) {
    const m = c.members.slice(-6).reverse(); // m[0] = most recent
    if (m.length < 2) return { base: m[0], alt: null, alternating: false };
    const avg = (pairs) => { const v = pairs.filter(([a, b]) => a && b).map(([a, b]) => jacc(a.keys, b.keys)); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
    const lag1 = avg([[m[0], m[1]], [m[1], m[2]], [m[2], m[3]]]);
    const lag2 = avg([[m[0], m[2]], [m[1], m[3]]]);
    const alternating = lag2 != null && lag1 != null && lag2 - lag1 >= 0.12;
    return alternating ? { base: m[1], alt: m[0], alternating } : { base: m[0], alt: jacc(m[0].keys, m[1].keys) < 0.6 ? m[1] : null, alternating };
  }
  function dayNames(item) {
    const seen = new Set(), out = [];
    item.s.exercises.filter(hasWork).forEach((e) => { const k = keyOf(e.name); if (!seen.has(k)) { seen.add(k); out.push(S.G.has(k) ? S.G.get(k).name : P.tidyName(e.name)); } });
    return out;
  }
  /* cached until the data changes (rebuild() makes a new S.G) */
  let predMemo = { d: '', g: null, v: null };
  function predictDay(beforeDate) {
    if (predMemo.d === beforeDate && predMemo.g === S.G) return predMemo.v;
    const v = predictDayRaw(beforeDate);
    predMemo = { d: beforeDate, g: S.G, v };
    return v;
  }
  function predictDayRaw(beforeDate) {
    const { items, clusters } = splitModel(beforeDate);
    if (items.length < 6) return null;
    const n = items.length, last = items[n - 1].c;
    const active = clusters.filter((c) => c.members.length >= 2 && daysBetween(c.last, beforeDate) <= 60);
    if (!active.length) return null;
    // how many workouts ago each day type was last done
    const since = new Map();
    for (let i = n - 1; i >= 0; i--) if (!since.has(items[i].c)) since.set(items[i].c, n - 1 - i);
    // what usually follows the type you did last (recent history counts more). A rest day changes it:
    // e.g. Arms then Neck + Abs the next day, but Arms, a day off, then Legs. So past steps with the
    // same kind of gap (next day / after a rest) as today count fully, the others much less.
    const gapNow = daysBetween(items[n - 1].s.date, beforeDate);
    const rested = (g) => g >= 2;
    const votes = new Map(); let vt = 0;
    for (let i = 1; i < n; i++) if (items[i - 1].c === last) {
      const sameGap = rested(daysBetween(items[i - 1].s.date, items[i].s.date)) === rested(gapNow);
      const w = Math.pow(SPLIT_DECAY, n - 1 - i) * (sameGap ? 1 : SPLIT_GAP_OTHER);
      votes.set(items[i].c, (votes.get(items[i].c) || 0) + w); vt += w;
    }
    const maxSince = Math.max(1, ...active.map((c) => since.get(c) || 0));
    const score = (c) => (vt ? (votes.get(c) || 0) / vt : 0) + 0.45 * ((since.get(c) || 0) / maxSince) - (c === last ? 0.6 : 0);
    const ranked = active.slice().sort((a, b) => score(b) - score(a));
    const pick = ranked[0];
    const vote = vt ? (votes.get(pick) || 0) / vt : 0;
    const describe = (c) => {
      const v = dayVersion(c);
      return { id: c.id, name: c.name, last: c.last, count: c.members.length, alternating: v.alternating,
        base: { date: v.base.s.date, names: dayNames(v.base) },
        alt: v.alt ? { date: v.alt.s.date, names: dayNames(v.alt) } : null };
    };
    return {
      pick: describe(pick),
      after: last.name, afterDate: items[n - 1].s.date,
      reason: vote >= 0.4 ? 'after' : 'due',
      sure: vote >= 0.6 ? 'high' : vote >= 0.35 ? 'medium' : 'low',
      others: ranked.slice(1).map(describe),
    };
  }

  /* ---------- progression model: today's target weight and reps ----------
     Per exercise: a recency-weighted linear trend of estimated 1RM over recent sessions,
     your usual rep range and weight step read from history, and double progression
     (add a rep until the top of your range, then add weight). Runs on the device. */
  const PROG = { window: 8, maxAge: 180, halfLife: 42, minSessions: 3, minSpan: 14 };
  const UNIT_FAMILY = (u) => (!u || u === 'kg' || u === 'db' || u === 'bb' || u === 'kb' ? 'kg' : u);
  const UNIT_STEP = { kg: 2.5, db: 2.5, bb: 2.5, kb: 2, lb: 5, stack: 1, plate: 1 };
  const r2 = (n) => Math.round(n * 100) / 100;
  const median = (a) => { const b = a.slice().sort((x, y) => x - y); return b.length ? b[Math.floor(b.length / 2)] : 0; };

  /* one row per session: working sets with both weight and reps, in the unit family used last */
  function liftHistory(g, beforeDate) {
    const rows = [];
    g.series.forEach((p) => {
      if (beforeDate && p.date >= beforeDate) return;
      const sets = [];
      p.entries.forEach((e) => e.ex.sets.forEach((s) => { if (!s.warm && s.w > 0 && s.r > 0) sets.push(s); }));
      if (!sets.length) return;
      const top = sets.reduce((a, s) => (P.est1RM(s.w, s.r) > P.est1RM(a.w, a.r) ? s : a));
      rows.push({ date: p.date, sets, top, e: P.est1RM(top.w, top.r), fam: UNIT_FAMILY(top.u), unit: top.u || 'kg' });
    });
    if (!rows.length) return rows;
    const fam = rows[rows.length - 1].fam;
    return rows.filter((r) => r.fam === fam);
  }

  /* weighted least squares of est. 1RM against days; older sessions count less (half-life in days) */
  function liftTrend(rows, atDate, halfLife = PROG.halfLife) {
    const x = (d) => daysBetween(rows[0].date, d);
    let sw = 0, sx = 0, sy = 0, sxx = 0, sxy = 0;
    rows.forEach((r) => {
      const w = Math.pow(0.5, Math.max(0, daysBetween(r.date, atDate)) / halfLife), xi = x(r.date);
      sw += w; sx += w * xi; sy += w * r.e; sxx += w * xi * xi; sxy += w * xi * r.e;
    });
    const den = sw * sxx - sx * sx;
    let b = den > 1e-9 ? (sw * sxy - sx * sy) / den : 0;
    const mean = sy / sw;
    b = Math.max(-0.1 * mean / 30, Math.min(0.1 * mean / 30, b)); // never extrapolate more than ±10% a month
    const a = (sy - b * sx) / sw;
    return { a, b, from: rows[0].date, at: (d) => a + b * x(d) };
  }

  /* the jump you usually make between weights on this exercise */
  function liftStep(rows, unit) {
    const ws = [...new Set(rows.flatMap((r) => r.sets.map((s) => s.w)))].sort((a, b) => a - b);
    const cnt = new Map();
    for (let i = 1; i < ws.length; i++) { const d = Math.round((ws[i] - ws[i - 1]) * 4) / 4; if (d > 0 && d <= 10) cnt.set(d, (cnt.get(d) || 0) + 1); }
    const best = [...cnt.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0];
    return best ? best[0] : (UNIT_STEP[unit] || 2.5);
  }

  function liftTarget(key, date, opt = {}) {
    const g = S.G.get(key);
    if (!g || !g.hasWeight) return null;
    date = date || todayISO();
    const rows = liftHistory(g, date).filter((r) => daysBetween(r.date, date) <= 365);
    if (!rows.length) return null;
    const last = rows[rows.length - 1];
    const recent = rows.filter((r) => daysBetween(r.date, date) <= PROG.maxAge).slice(-(opt.window || PROG.window));
    const unit = last.unit, step = liftStep(rows.slice(-15), unit), gap = daysBetween(last.date, date);
    const est = (w, r) => P.est1RM(w, r);

    // your rep range: the middle half of reps on your heaviest sets lately
    const heavy = (recent.length ? recent : [last]).flatMap((r) => r.sets.filter((s) => s.w >= r.top.w).map((s) => s.r)).sort((a, b) => a - b);
    const q = (f) => heavy[Math.min(heavy.length - 1, Math.floor(f * heavy.length))];
    let rHi = Math.round(q(0.75)), rLo = Math.round(q(0.25));
    if (rHi - rLo < 2) rLo = Math.max(1, rHi - 2);

    const W0 = last.top.w, R0 = last.top.r, atTop = last.sets.filter((s) => s.w === W0), minAtTop = Math.min(...atTop.map((s) => s.r));
    // trend: only for the slope (shown as "+x a month" and used for plateaus); back-tests showed extrapolating it adds noise
    const trend = recent.length >= PROG.minSessions && daysBetween(recent[0].date, last.date) >= PROG.minSpan ? liftTrend(recent, date, opt.halfLife) : null;
    // today's strength: half the median of the last 3 sessions, half the last one (most accurate in back-tests)
    const med3 = median(rows.slice(-3).map((x) => x.e));
    const eNow = 0.5 * med3 + 0.5 * last.e;
    // a break is relative to how often you usually do this exercise
    const gaps = recent.slice(1).map((x, i) => daysBetween(recent[i].date, x.date));
    const usual = gaps.length >= 2 ? median(gaps) : 10;
    const easeAt = Math.max(28, Math.round(usual * 2.5)), lighterAt = Math.max(56, easeAt * 2);

    let w = W0, r = R0, kind, why;
    if (gap > lighterAt) {
      const down = Math.max(step, Math.round((W0 * 0.1) / step) * step);
      w = r2(Math.max(step, W0 - down)); r = Math.max(rLo, R0);
      kind = 'back'; why = `First time in ${Math.round(gap / 7)} weeks, so start about 10% lighter and build back up.`;
    } else if (gap > easeAt) {
      r = Math.max(1, R0 - 2);
      kind = 'back'; why = `It has been ${Math.round(gap / 7)} weeks, so ease back in at the same weight.`;
    } else if (rows.length < 2) {
      r = R0 + 1; kind = 'rep'; why = 'Same weight as last time, one more rep.';
    } else if (minAtTop >= rHi || R0 >= rHi + 2) {
      w = r2(W0 + step);
      r = Math.max(rLo, Math.min(rHi, Math.round(30 * (last.e / w - 1))));
      kind = 'weight'; why = `You reached ${R0} reps last time, the top of your ${rLo}–${rHi} range, so add ${num(step)}.`;
    } else if (R0 >= rHi && atTop.length > 1) {
      r = rHi; kind = 'sets'; why = `Get every set to ${rHi} reps (last time ${atTop.map((s) => s.r).join(', ')}), then add weight.`;
    } else {
      r = Math.min(rHi, R0 + 1);
      kind = 'rep'; why = `Same weight, aim for ${r} reps (last time ${R0}). Add weight once you reach ${rHi}.`;
    }
    // a target far above your current strength is not useful
    const tooMuch = () => est(w, r) > Math.max(eNow, last.e) * 1.08;
    if (kind === 'weight' && tooMuch()) { w = W0; r = R0 + 1; kind = 'rep'; why = `Going up ${num(step)} is a big jump here, so add a rep at this weight instead.`; }
    if (kind !== 'back' && tooMuch()) { w = W0; r = R0; kind = 'match'; why = 'Your last session was above your usual level, so match it first.'; }

    // plateau: no new best in the last 5 sessions and a flat trend
    let plateau = false;
    if (trend && recent.length >= 6) {
      const best5 = Math.max(...recent.slice(-5).map((x) => x.e)), before = Math.max(...recent.slice(0, -5).map((x) => x.e));
      plateau = best5 <= before && trend.b * 30 <= eNow * 0.005;
    }
    return {
      key, name: g.name, w, r, unit, step, kind, why, rLo, rHi, plateau, gap,
      last: { date: last.date, w: W0, r: R0, e: last.e },
      e: est(w, r), n: recent.length, level: eNow, usual,
      trend: trend ? { perMonth: trend.b * 30, pct: eNow ? (trend.b * 30) / eNow : 0, at: trend.at, from: recent[0].date } : null,
    };
  }

  window.Core = {
    predictDay, splitModel, _jacc: jacc,
    liftTarget, liftHistory, liftTrend,
    SORE_LEVELS, sessionMuscles, pendingSoreness, setSoreness,
    supportOf, supportFromText, supportChips, SUPPORT_LABEL, setSupport, supMixed, savePrefs,
    MUSCLES, SMALL_MUSCLES, muscleOf, muscleLast, exercisesFor, suggestFor, LIBRARY, defaultUnitFor, addLibrary,
    P, esc, num, fmtDate, fmtDay, parseISO, isoOf, todayISO, daysBetween, addDays, weekStart, MONTHS,
    wStr, repStr, fmtSets, setsToText,
    S, DB, hooks, snapshot, cleanBlob, mergeBlob, applyBlob, load, saveSessions, saveDay, MEALS, BODY_KEYS, cleanFood, cleanRoutine, saveAliases, rebuild, canon, keyOf, groupsSorted, lastPerformance, mergeSuggestions,
    dashboard, lineChart, barChart, heatmap, sparkline, readZipJson, importKeepTexts, clone,
  };
})();

/* LastSet cloud: Google sign-in (via Supabase) and automatic backup / sync.
   Without config.js this module stays off and the app runs local-only. Only the public
   project URL and publishable key live in the browser; the database rules (row level
   security) make sure each person can only read and write their own row. */
(function () {
  'use strict';
  const cfg = window.LASTSET_CLOUD;
  const C = window.Core;
  const enabled = !!(cfg && cfg.url && cfg.key);
  const KEY = 'lastset:auth';
  let auth = null;
  const status = { state: 'idle', at: 0, msg: '' };
  const listeners = new Set();

  const setStatus = (state, msg) => { status.state = state; status.msg = msg || ''; if (state === 'ok') status.at = Date.now(); listeners.forEach((f) => { try { f(status); } catch (e) { /* ignore */ } }); };
  const jwt = (t) => { try { return JSON.parse(atob(t.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))); } catch (e) { return null; } };

  function readAuth() { try { auth = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { auth = null; } return auth; }
  function writeAuth(a) { auth = a; try { if (a) localStorage.setItem(KEY, JSON.stringify(a)); else localStorage.removeItem(KEY); } catch (e) { /* ignore */ } }
  function setSession(j) {
    const p = jwt(j.access_token) || {};
    const md = p.user_metadata || {};
    writeAuth({
      access: j.access_token, refresh: j.refresh_token,
      exp: j.expires_at || Math.floor(Date.now() / 1000) + (j.expires_in || 3600),
      user: { id: p.sub, email: p.email || md.email || '', name: md.full_name || md.name || '', avatar: md.avatar_url || md.picture || '' },
    });
  }

  /* after Google sends the person back, the tokens arrive in the address bar */
  function consumeRedirect() {
    const raw = (location.hash + '&' + location.search.replace(/^\?/, '')).replace(/^#\/?/, '');
    if (!/(^|&)(access_token|error)=/.test(raw) && !/access_token=|error=/.test(raw)) return null;
    const i = Math.min(...['access_token=', 'error='].map((k) => { const x = raw.indexOf(k); return x < 0 ? 1e9 : x; }));
    const q = new URLSearchParams(raw.slice(i));
    let out = null;
    if (q.get('access_token')) { setSession({ access_token: q.get('access_token'), refresh_token: q.get('refresh_token'), expires_at: +q.get('expires_at') || 0, expires_in: +q.get('expires_in') || 3600 }); out = { ok: true }; }
    else if (q.get('error')) out = { error: (q.get('error_description') || q.get('error')).replace(/\+/g, ' ') };
    try { history.replaceState(null, '', location.pathname + '#/today'); } catch (e) { /* ignore */ }
    return out;
  }

  function signIn() {
    const back = location.origin + location.pathname;
    location.href = `${cfg.url}/auth/v1/authorize?provider=google&redirect_to=${encodeURIComponent(back)}`;
  }

  async function freshToken() {
    if (!auth) throw new Error('signed out');
    if (auth.exp - Date.now() / 1000 > 60) return auth.access;
    const r = await fetch(`${cfg.url}/auth/v1/token?grant_type=refresh_token`, { method: 'POST', headers: { apikey: cfg.key, 'Content-Type': 'application/json' }, body: JSON.stringify({ refresh_token: auth.refresh }) });
    if (!r.ok) {
      if (r.status === 400 || r.status === 401 || r.status === 403) { writeAuth(null); location.reload(); }
      throw new Error('could not refresh sign-in');
    }
    const j = await r.json();
    setSession(j);
    return auth.access;
  }
  async function api(path, opts) {
    const token = await freshToken();
    const r = await fetch(cfg.url + path, Object.assign({}, opts, { headers: Object.assign({ apikey: cfg.key, Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, (opts && opts.headers) || {}) }));
    if (!r.ok) { const t = await r.text().catch(() => ''); throw new Error(`cloud ${r.status} ${t.slice(0, 120)}`); }
    const txt = await r.text();
    return txt ? JSON.parse(txt) : null;
  }

  /* pull -> merge -> push. Safe to run any time; runs one at a time. */
  let running = false, again = false, timer = null;
  async function sync() {
    if (!enabled || !auth) return;
    if (!navigator.onLine) { setStatus('offline'); return; }
    if (running) { again = true; return; }
    running = true; setStatus('syncing');
    try {
      const rows = await api(`/rest/v1/user_data?select=data&user_id=eq.${auth.user.id}`);
      const merged = C.mergeBlob(rows && rows[0] ? rows[0].data : null);
      await C.applyBlob(merged);
      await api('/rest/v1/user_data?on_conflict=user_id', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify({ user_id: auth.user.id, data: merged, updated_at: new Date().toISOString() }) });
      setStatus('ok');
      if (window.LastSetUI && window.LastSetUI.refresh) window.LastSetUI.refresh();
    } catch (e) { setStatus(navigator.onLine ? 'error' : 'offline', e.message); }
    finally { running = false; if (again) { again = false; schedule(); } }
  }
  function schedule() { if (!enabled || !auth) return; clearTimeout(timer); setStatus(navigator.onLine ? 'pending' : 'offline'); timer = setTimeout(sync, 1500); }

  function start() {
    if (!enabled || !auth) return;
    C.hooks.changed = schedule;
    window.addEventListener('online', sync);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') sync(); });
    sync();
  }

  async function wipeLocal() {
    clearTimeout(timer); C.hooks.changed = null;
    await C.DB.wipe();
    try { ['plan', 'draft'].forEach((k) => localStorage.removeItem('iron-log:' + k)); } catch (e) { /* ignore */ }
  }
  async function signOut() {
    try { const t = await freshToken(); await fetch(`${cfg.url}/auth/v1/logout`, { method: 'POST', headers: { apikey: cfg.key, Authorization: 'Bearer ' + t } }); } catch (e) { /* best effort */ }
    await wipeLocal(); writeAuth(null);
    location.hash = '#/today'; location.reload();
  }
  async function deleteAccount() {
    await api('/rest/v1/rpc/delete_my_account', { method: 'POST', body: '{}' });
    await wipeLocal(); writeAuth(null);
    location.hash = '#/today'; location.reload();
  }

  window.Cloud = {
    enabled, status, consumeRedirect, signIn, signOut, deleteAccount, sync, start, readAuth,
    session: () => auth,
    dbName: () => (auth ? 'lastset-' + auth.user.id : null),
    onStatus: (f) => { listeners.add(f); return () => listeners.delete(f); },
  };
})();

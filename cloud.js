/* LastSet cloud: sign-in (mobile number + texted code, or Google, both via Supabase) and automatic backup / sync.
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
      user: { id: p.sub, email: p.email || md.email || '', phone: p.phone || '', name: md.full_name || md.name || '', avatar: md.avatar_url || md.picture || '' },
    });
  }

  /* after Google sends the person back, the tokens arrive in the address bar. They count only when this browser started
     a Google sign-in a moment ago (signIn) and nobody is signed in: otherwise a link with someone else's tokens in it,
     sent in a chat or passed to the Android app, would quietly sign the phone into that person's account. */
  const ASKED = 'lastset:google-asked';
  function consumeRedirect() {
    const raw = (location.hash + '&' + location.search.replace(/^\?/, '')).replace(/^#\/?/, '');
    if (!/(^|&)(access_token|error)=/.test(raw) && !/access_token=|error=/.test(raw)) return null;
    const i = Math.min(...['access_token=', 'error='].map((k) => { const x = raw.indexOf(k); return x < 0 ? 1e9 : x; }));
    const q = new URLSearchParams(raw.slice(i));
    let asked = 0;
    try { asked = +localStorage.getItem(ASKED) || 0; localStorage.removeItem(ASKED); } catch (e) { /* storage blocked */ }
    const ours = Date.now() - asked < 15 * 60e3 && !auth;
    let out = null;
    if (ours && q.get('access_token')) { setSession({ access_token: q.get('access_token'), refresh_token: q.get('refresh_token'), expires_at: +q.get('expires_at') || 0, expires_in: +q.get('expires_in') || 3600 }); out = { ok: true }; }
    else if (ours && q.get('error')) out = { error: 'Google sign-in did not finish. Please try again.' }; // not the text from the address: anyone can write that
    try { history.replaceState(null, '', location.pathname + '#/today'); } catch (e) { /* ignore */ }
    return out;
  }

  function signIn() {
    try { localStorage.setItem(ASKED, String(Date.now())); } catch (e) { /* storage blocked: the answer cannot be checked, so it will not count */ }
    const back = location.origin + location.pathname;
    location.href = `${cfg.url}/auth/v1/authorize?provider=google&redirect_to=${encodeURIComponent(back)}`;
  }

  /* Mobile number sign-in: Supabase texts a 6-digit code through the SMS service set up in its dashboard
     (Authentication > Sign In / Providers > Phone). The number is used only to send that code and to sign in. */
  async function authPost(path, body) {
    let r;
    try { r = await fetch(cfg.url + path, { method: 'POST', headers: { apikey: cfg.key, 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); }
    catch (e) { throw new Error('Failed to fetch'); }
    const j = await r.json().catch(() => null);
    if (!r.ok) throw new Error([r.status, j && j.error_code, j && (j.msg || j.message || j.error_description || j.error)].filter(Boolean).join(' '));
    return j;
  }
  const sendCode = (phone) => authPost('/auth/v1/otp', { phone, create_user: true });
  async function verifyCode(phone, token) { setSession(await authPost('/auth/v1/verify', { type: 'sms', phone, token })); }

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
      const rows = await api(`/rest/v1/user_data?select=data&user_id=eq.${encodeURIComponent(auth.user.id)}`);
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
    try { ['iron-log:plan', 'iron-log:draft', 'lastset:rest'].forEach((k) => localStorage.removeItem(k)); sessionStorage.removeItem('lastset:wel'); } catch (e) { /* ignore */ } // lastset:wel: half-filled welcome answers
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
    enabled, status, consumeRedirect, signIn, sendCode, verifyCode, signOut, deleteAccount, sync, start, readAuth,
    session: () => auth,
    dbName: () => (auth ? 'lastset-' + auth.user.id : null),
    onStatus: (f) => { listeners.add(f); return () => listeners.delete(f); },
  };
})();

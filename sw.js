/* Offline support. The app always opens from the copy saved on this device: at once, with no signal, and with gym wifi
   that connects but never answers. Right after opening, this looks for a newer version in the background. When every
   file of it has arrived they are saved together, so old and new parts never mix, and the app is told (it reloads, or
   offers to). Only the app's own files are kept here; sign-in and cloud data (Supabase, Google) never are. */
const CACHE = 'lastset-v27';
const FILES = ['./', 'theme.js', 'install.js', 'intro.js', 'styles.css', 'app.js', 'diet.js', 'measure.js', 'routines.js', 'foods.json', 'core.js', 'body.js', 'body3d.js', 'launch3d.js', 'form3d.js', 'vendor/three.module.min.js', 'models/body.bin', 'models/skin.bin', 'models/muscles.bin', 'fonts/manrope-latin.woff2', 'fonts/manrope-latin-ext.woff2', 'fonts/space-grotesk-latin.woff2', 'fonts/space-grotesk-latin-ext.woff2', 'cloud.js', 'config.js', 'privacy.html', 'credits.html', 'get.html', 'get.js', 'icons/qr-get.svg', 'icons/qr-get-netlify.svg', 'icons/qr-get-vercel.svg', 'parser.js', 'icon.svg', 'manifest.webmanifest'];
const EVERY = 60 * 1000; // look for a newer version at most this often

/* Hosts answer /index.html or /get.html with a redirect to the short address. A browser will not open a page from a
   redirected answer, so keep a plain copy of what it led to. */
async function plain(r) {
  if (!r.redirected) return r;
  const h = new Headers(r.headers); h.delete('content-encoding'); h.delete('content-length');
  return new Response(await r.blob(), { status: r.status, statusText: r.statusText, headers: h });
}
async function fetchFile(f, cache) {
  const r = await fetch(f, { cache, signal: AbortSignal.timeout ? AbortSignal.timeout(90000) : undefined }); // a dead connection must not keep this busy for ever
  if (!r.ok) throw new Error(f + ' ' + r.status);
  return plain(r);
}
self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const all = await Promise.all(FILES.map((f) => fetchFile(f, 'reload')));
    const c = await caches.open(CACHE);
    await Promise.all(FILES.map((f, i) => c.put(f, all[i])));
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

/* ---------- a newer version ---------- */
async function sameFile(a, b) {
  if (!b || a.headers.get('content-security-policy') !== b.headers.get('content-security-policy')) return false;
  const ta = a.headers.get('etag'), tb = b.headers.get('etag');
  if (ta && ta === tb) return true;
  const [x, y] = (await Promise.all([a.clone().arrayBuffer(), b.arrayBuffer()])).map((q) => new Uint8Array(q));
  return x.length === y.length && x.every((v, i) => v === y[i]);
}
let checked = 0, checking = null;
function update() {
  if (checking || Date.now() - checked < EVERY) return checking || Promise.resolve();
  checking = (async () => {
    const c = await caches.open(CACHE);
    const all = await Promise.all(FILES.map((f) => fetchFile(f, 'no-cache'))); // one missing file: keep the old version, all of it
    checked = Date.now();
    const news = [];
    for (let i = 0; i < FILES.length; i++) if (!(await sameFile(all[i], await c.match(FILES[i])))) news.push(i);
    if (!news.length) return;
    const old = await Promise.all(news.map((i) => c.match(FILES[i])));
    try { await Promise.all(news.map((i) => c.put(FILES[i], all[i]))); } catch (e) { // e.g. the phone is full: put the old ones back
      await Promise.all(news.map((i, k) => (old[k] ? c.put(FILES[i], old[k]) : c.delete(FILES[i])))).catch(() => {});
      throw e;
    }
    (await self.clients.matchAll({ type: 'window' })).forEach((w) => w.postMessage({ lastset: 'new-version' }));
  })().catch(() => { /* no connection, or a file did not arrive: try again next time */ }).finally(() => { checking = null; });
  return checking;
}

/* ---------- answering: the saved copy first; anything else (pictures of the download page...) from the internet ---------- */
async function answer(req) {
  const c = await caches.open(CACHE), hit = await c.match(req, { ignoreSearch: true });
  if (hit) return hit;
  const page = req.mode === 'navigate', path = new URL(req.url).pathname.replace(/\/$/, '');
  if (page) { // /get is get.html here, and /index.html is the app itself
    const own = (await c.match(path + '.html')) || (/\/index\.html$/.test(path) && await c.match('./'));
    if (own) return own;
  }
  try { return await fetch(req); } catch (err) { const app = page && await c.match('./'); if (app) return app; throw err; }
}
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  e.respondWith(answer(req));
  // let the page load first, then look for a newer version
  if (req.mode === 'navigate') e.waitUntil(new Promise((r) => { setTimeout(r, 1500); }).then(update));
});

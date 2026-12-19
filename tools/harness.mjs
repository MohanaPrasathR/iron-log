// Shared by tools/shots.mjs (pictures) and tools/smoke.mjs (tests): runs a private copy of the site with made-up
// workouts (sample-seed.mjs), sign-in off and the clock fixed to a Wednesday, and drives headless Edge over the
// DevTools protocol. Set BROWSER to use another Chromium .exe. The app's own files are never changed.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { sampleSeed } from './sample-seed.mjs';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
export const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// cloud: true keeps the real sign-in switched on, so the sign-in screen shows (nothing is sent unless a button is pressed)
// sw: true keeps offline support on, for tests that cut the connection
// flags: extra browser switches, for example ['--disable-3d-apis'] for a phone without 3D graphics
// gpu: true draws with this computer's graphics chip (to time the launch animation); otherwise everything is drawn in software
export async function launch({ today = '2026-12-16', time = '18:30:00', port = 5377, debug = 9377, weeks = 20, cloud = false, sw = false, gpu = false, flags = [] } = {}) {
  const BROWSER = process.env.BROWSER || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'lastset-site-'));
  const site = path.join(tmp, 'site');
  fs.mkdirSync(site);
  // the site, minus what would reach the network or cache between runs
  for (const f of fs.readdirSync(root)) {
    if (/^(\.git|\.claude|node_modules|data|my-private|tools|store|config\.js)$/.test(f) || (f === 'sw.js' && !sw)) continue;
    fs.cpSync(path.join(root, f), path.join(site, f), { recursive: true });
  }
  if (cloud) fs.copyFileSync(path.join(root, 'config.js'), path.join(site, 'config.js'));
  else fs.writeFileSync(path.join(site, 'config.js'), '/* tests and pictures: sign-in and cloud backup are off */\n');
  fs.writeFileSync(path.join(site, 'seed.js'), weeks ? `window.GYM_SEED = ${JSON.stringify(sampleSeed(today, weeks))};\n` : '/* a brand new user: no workouts */\n');
  fs.writeFileSync(path.join(site, 'clock.js'), `(() => { const D = Date, off = new D('${today}T${time}').getTime() - D.now();
  class FD extends D { constructor(...a) { if (a.length) super(...a); else super(D.now() + off); } static now() { return D.now() + off; } }
  window.Date = FD; })();\n`);
  const idx = path.join(site, 'index.html');
  fs.writeFileSync(idx, fs.readFileSync(idx, 'utf8').replace('<script src="theme.js"></script>', '<script src="clock.js"></script>\n<script src="seed.js"></script>\n<script src="theme.js"></script>'));

  // the two test files above must be in the offline copy too, or a dead connection would hold the page up
  if (sw) { const f = path.join(site, 'sw.js'); fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replace("const FILES = ['./', ", "const FILES = ['./', 'clock.js', 'seed.js', ")); }
  let server = null;
  const net = {
    async up() { await net.down(); server = spawn(process.execPath, [path.join(site, 'serve.js')], { env: { ...process.env, PORT: port }, stdio: 'ignore' }); await wait(600); },
    down() { if (server) server.kill(); server = null; return wait(300); },
    // like gym wifi with no internet behind it: connects, then never answers
    async hang() { await net.down(); server = spawn(process.execPath, ['-e', `require('http').createServer(() => {}).listen(${port})`], { stdio: 'ignore' }); await wait(600); },
  };
  await net.up();
  const edge = spawn(BROWSER, ['--headless=new', ...(gpu ? [] : ['--disable-gpu', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']), '--no-first-run', '--hide-scrollbars', '--disable-extensions', ...flags, `--remote-debugging-port=${debug}`, '--user-data-dir=' + path.join(tmp, 'profile'), 'about:blank'], { stdio: 'ignore' });

  let ws = null, id = 0;
  const pending = new Map(), events = new Map();
  for (let i = 0; i < 60 && !ws; i++) {
    await wait(250);
    try {
      const t = (await (await fetch(`http://127.0.0.1:${debug}/json`)).json()).find((x) => x.type === 'page');
      if (t) { ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; }); }
    } catch (e) { ws = null; }
  }
  if (!ws) throw new Error('could not reach the browser');
  const send = (method, params = {}) => new Promise((res, rej) => { const i = ++id; pending.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method, params })); });
  const errors = [];
  ws.onmessage = (m) => {
    const d = JSON.parse(m.data), p = pending.get(d.id);
    if (d.method && events.has(d.method)) { const f = events.get(d.method); events.delete(d.method); f(d.params); }
    if (d.method === 'Log.entryAdded' && d.params.entry.level === 'error' && !/sw\.js|favicon|fetching the script/.test(`${d.params.entry.url} ${d.params.entry.text}`)) errors.push(`${d.params.entry.source}: ${d.params.entry.text} ${d.params.entry.url || ''}`);
    if (d.method === 'Runtime.exceptionThrown') { const x = d.params.exceptionDetails, o = x.exception || {}; errors.push(`${o.description && o.description !== 'Object' ? o.description : x.text + ' ' + JSON.stringify((o.preview && o.preview.properties) || o.value || '')} ${((x.stackTrace && x.stackTrace.callFrames) || []).slice(0, 3).map((f) => f.functionName + ':' + f.lineNumber).join(' < ')}`); }
    if (!p) return;
    pending.delete(d.id); if (d.error) p.rej(new Error(d.error.message)); else p.res(d.result);
  };
  const once = (method) => new Promise((r) => events.set(method, r));
  const js = async (expr) => {
    const r = await send('Runtime.evaluate', { expression: `(async () => { ${expr} })()`, awaitPromise: true, returnByValue: true, userGesture: true });
    if (r.exceptionDetails) throw new Error((r.exceptionDetails.exception && r.exceptionDetails.exception.description) || JSON.stringify(r.exceptionDetails).slice(0, 300));
    return r.result.value;
  };
  const until = async (expr, ms = 8000) => { for (let t = 0; t < ms; t += 150) { if (await js(`return !!(${expr})`).catch(() => false)) return true; await wait(150); } return false; };
  const size = (width, height, dpr = 1, mobile = true) => send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: dpr, mobile });
  const url = (p) => `http://localhost:${port}/${p}`;
  const motion = (on) => send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: on ? 'no-preference' : 'reduce' }] });
  const ready = 'window.Core && document.querySelector("#app") && document.querySelector("#app").children.length && !/Loading/.test(document.querySelector("#app").innerText)'; // the data is in and the first screen is drawn
  /* a fresh start on a page: no workout in progress, the launch animation already played */
  async function open(p, mode = 'light', prefs = {}) {
    await send('Page.navigate', { url: url('index.html#/today') }); await until(ready);
    await js(`Object.assign(Core.S.prefs, ${JSON.stringify({ appearance: mode, ...prefs })}); ${weeks ? "if (!Core.S.prefs.profile) Core.S.prefs.profile = { done: 1, skipped: true };" : ''} await Core.savePrefs();
      localStorage.setItem('lastset:theme', '${mode}'); localStorage.removeItem('iron-log:plan'); localStorage.removeItem('lastset:rest'); localStorage.removeItem('lastset:install-no'); sessionStorage.setItem('lastset:intro', '1');`);
    await send('Page.navigate', { url: 'about:blank' }); await send('Page.navigate', { url: url(p) });
    await until(ready); await js('await document.fonts.ready;'); await wait(500);
  }
  async function close() {
    try { await send('Browser.close').catch(() => {}); ws.close(); } catch (e) { /* ignore */ }
    await net.down(); edge.kill(); await wait(500);
    try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* the browser may still be closing */ }
  }
  await send('Page.enable'); await send('Runtime.enable'); await send('Log.enable'); await motion(false);
  return { send, js, until, size, url, open, once, motion, close, errors, today, net, site };
}

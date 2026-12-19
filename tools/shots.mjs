// node tools/shots.mjs [outDir] [scene ...]
// Takes the app pictures used by the install sheet, the download page and the store listing (today, workout,
// progress, wide, share), the Play Store set (store -> store/), or runs a check (ui, get) that only
// saves pictures to look at. Made-up workouts only.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch as start, wait } from './harness.mjs';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const [outArg, ...only] = process.argv.slice(2);
const out = path.resolve(outArg || path.join(root, 'shots'));
fs.mkdirSync(out, { recursive: true });
const { send, js, until, size, url, open, motion, close } = await start({ cloud: process.env.CLOUD === '1' }); // CLOUD=1: the sign-in screen
const shot = async (name, opt = {}) => {
  const fmt = path.extname(name).slice(1);
  const r = await send('Page.captureScreenshot', { format: fmt, quality: fmt === 'webp' ? (opt.quality || 86) : undefined, captureBeyondViewport: false });
  const file = path.resolve(out, name); // a full path (the store set) goes where it says
  fs.writeFileSync(file, Buffer.from(r.data, 'base64'));
  console.log(path.basename(name), Math.round(fs.statSync(file).size / 1024) + ' KB');
};
const mapReady = async () => { await until(`!document.querySelector('#mq3d') || document.querySelector('#mq3d.ready')`, 9000); await wait(600); };
const LOGO = '<svg viewBox="0 0 24 24" width="62%" height="62%"><path d="M3 9v6M6 6v12M18 6v12M21 9v6M6 12h12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
const grab = async () => 'data:image/png;base64,' + (await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })).data;
/* a poster drawn with the app's own fonts and colours */
async function page(html, w, h) {
  await size(w, h, 1, false); await send('Page.navigate', { url: url('get') }); await wait(500);
  const { frameTree } = await send('Page.getFrameTree');
  await send('Page.setDocumentContent', { frameId: frameTree.frame.id, html: `<!doctype html><html data-theme="dark"><head><link rel="stylesheet" href="styles.css"><style>html,body{margin:0;background:#12131c}body::before{display:none}</style></head><body style="position:relative;width:${w}px;height:${h}px;overflow:hidden">${html}</body></html>` });
  await js('await document.fonts.load("700 40px \'Space Grotesk\'"); await document.fonts.load("600 20px Manrope"); await document.fonts.ready; await Promise.all([...document.images].map((i) => i.decode().catch(() => {})));'); await wait(300);
}
const startDay = `const b = document.querySelector('[data-act="usepred"]'); if (!b) throw new Error('no suggested workout'); b.click(); await new Promise((r) => setTimeout(r, 500));`;

const scenes = {
  async today() { await size(360, 720, 2); await open('index.html#/today', 'light'); await mapReady(); await shot('app-today.webp'); },
  async workout() {
    await size(360, 720, 2); await open('index.html#/today', 'dark'); await js(startDay);
    await js(`const tick = (i, j) => document.querySelector('.item[data-i="' + i + '"] [data-s="' + j + '"] input[type=checkbox]').click(); tick(0, 0); await new Promise((r) => setTimeout(r, 200)); tick(0, 1); await new Promise((r) => setTimeout(r, 300)); const sw = JSON.parse(localStorage.getItem('lastset:rest') || '{}'); sw.run = true; sw.acc = 0; sw.t0 = Date.now() - 74000; localStorage.setItem('lastset:rest', JSON.stringify(sw)); const p = JSON.parse(localStorage.getItem('iron-log:plan')); p.t0 = Date.now() - 9 * 60000; localStorage.setItem('iron-log:plan', JSON.stringify(p));`);
    await send('Page.reload', {}); await wait(1600); await js(`window.scrollTo(0, 0);`); await wait(300); await shot('app-workout.webp');
  },
  async progress() { await size(360, 720, 2); await open('index.html#/today', 'light'); await js(`const g = Core.groupsSorted().find((x) => /bench/i.test(x.name)); location.hash = '#/exercise/' + g.key;`); await wait(1200); await js(`const c = document.querySelector('#ex-chart').closest('.card'); window.scrollTo(0, c.getBoundingClientRect().top + scrollY - 74);`); await wait(300); await shot('app-progress.webp'); },
  async wide() { await size(1280, 800, 1, false); await open('index.html#/today', 'light'); await mapReady(); await shot('app-wide.webp'); },
  // the picture WhatsApp, Instagram and others show beside a shared link (og:image)
  async share() {
    await size(360, 720, 3); await open('index.html#/today', 'light'); await mapReady();
    const home = await grab();
    await page(`<div style="position:absolute;inset:0;display:grid;grid-template-columns:1fr 420px;align-items:center;padding:0 0 0 72px;background:radial-gradient(90% 120% at 92% 10%,rgba(255,92,122,.34),transparent 60%),#12131c;color:#f3f4f8">
      <div><div style="display:flex;align-items:center;gap:16px;font:italic 700 34px var(--display);letter-spacing:-.02em"><span style="display:grid;place-items:center;width:64px;height:64px;border-radius:19px;background:#ff5c7a;color:#1a0a0f">${LOGO}</span>LASTSET</div>
        <div style="font:700 104px/.92 var(--display);letter-spacing:-.04em;margin:34px 0 26px">BEAT YOUR<br><span style="color:#ff5c7a">LAST SET.</span></div>
        <div style="font:600 30px/1.35 var(--font);color:#c9cdda">Free gym tracker. Remembers every set,<br>shows what to train and lift next.</div></div>
      <div style="align-self:end;justify-self:center;margin-bottom:-160px;padding:11px;border-radius:52px;background:#2a2d3e;box-shadow:0 30px 80px rgba(0,0,0,.5);transform:rotate(6deg)"><img src="${home}" style="display:block;width:330px;border-radius:42px"></div></div>`, 1200, 630);
    await shot('share.png');
  },
  // Play Store: five phone screenshots, the feature graphic and the icon
  async store() {
    const dir = path.join(root, 'store'), H = {};
    await size(360, 780, 3);
    await open('index.html#/today', 'light'); await mapReady(); H.home = await grab();
    await js(startDay); await js(`const t = (j) => document.querySelector('.item.is-cur [data-s="' + j + '"] input[type=checkbox]').click(); t(0); await new Promise((r) => setTimeout(r, 250)); t(1); await new Promise((r) => setTimeout(r, 250)); const sw = JSON.parse(localStorage.getItem('lastset:rest')); sw.t0 = Date.now() - 74000; localStorage.setItem('lastset:rest', JSON.stringify(sw)); const p = JSON.parse(localStorage.getItem('iron-log:plan')); p.t0 = Date.now() - 12 * 60000; localStorage.setItem('iron-log:plan', JSON.stringify(p)); Core.S.prefs.appearance = 'dark'; await Core.savePrefs(); localStorage.setItem('lastset:theme', 'dark');`);
    await send('Page.reload', {}); await wait(1700); H.workout = await grab();
    await js(`document.querySelector('[data-act="focus"]').click(); await new Promise((r) => setTimeout(r, 400));`); H.focus = await grab();
    await open('index.html#/today', 'light'); await js(`const g = Core.groupsSorted().find((x) => /flat bench/i.test(x.name)); location.hash = '#/exercise/' + g.key;`); await wait(1200); await js(`const c = document.querySelector('#ex-chart').closest('.card'); window.scrollTo(0, c.getBoundingClientRect().top + scrollY - 74);`); await wait(300); H.chart = await grab();
    await open('index.html#/today', 'light', { profile: null });
    await js(`sessionStorage.setItem('lastset:wel', JSON.stringify({ name: 'Arjun', age: 27, kg: 74, cm: 176, wUnit: 'kg', hUnit: 'cm', type: 'meso', level: 'intermediate', days: 5, minutes: 60 })); location.hash = '#/welcome/4?edit=1'; await new Promise((r) => setTimeout(r, 900));`); H.plan = await grab();
    const frame = async (name, img, title, hl, sub) => {
      await page(`<div style="position:absolute;inset:0;background:radial-gradient(90% 34% at 50% 0%,rgba(255,92,122,.4),transparent 72%),#12131c;color:#f3f4f8;text-align:center">
        <div style="position:absolute;left:60px;right:60px;top:104px;font:700 92px/1 var(--display);letter-spacing:-.035em;text-transform:uppercase">${title} <span style="color:#ff5c7a">${hl}</span></div>
        <div style="position:absolute;left:80px;right:80px;top:328px;font:600 38px/1.35 var(--font);color:#c9cdda">${sub}</div>
        <div style="position:absolute;left:50%;top:470px;width:632px;transform:translateX(-50%);padding:15px;border-radius:80px;background:#2a2d3e;box-shadow:0 40px 120px rgba(0,0,0,.55)"><img src="${img}" style="display:block;width:100%;border-radius:66px"></div></div>`, 1080, 1920);
      await shot(path.join(dir, name));
    };
    await frame('screenshot-1-today.png', H.home, 'Know what', 'to train', 'Your recovery, muscle by muscle, from your own workouts');
    await frame('screenshot-2-workout.png', H.workout, 'Beat your', 'last set', 'Last time’s weights are filled in, with a target to aim for');
    await frame('screenshot-3-focus.png', H.focus, 'One set', 'at a time', 'Big numbers for busy hands, and a rest timer that waits for you');
    await frame('screenshot-4-progress.png', H.chart, 'Watch every', 'lift climb', 'Charts and personal records for every exercise');
    await frame('screenshot-5-plan.png', H.plan, 'A plan for', 'your week', 'Built from your days, your time and your experience');
    await page(`<div style="position:absolute;inset:0;overflow:hidden;background:radial-gradient(80% 140% at 85% 20%,rgba(255,92,122,.42),transparent 62%),#12131c;color:#f3f4f8">
      <div style="position:absolute;left:56px;top:108px"><div style="display:flex;align-items:center;gap:14px;font:italic 700 30px var(--display)"><span style="display:grid;place-items:center;width:56px;height:56px;border-radius:17px;background:#ff5c7a;color:#1a0a0f">${LOGO}</span>LASTSET</div>
        <div style="font:700 78px/.95 var(--display);letter-spacing:-.04em;margin:26px 0 18px">BEAT YOUR<br><span style="color:#ff5c7a">LAST SET.</span></div><div style="font:600 23px var(--font);color:#c9cdda">Know what to train. Know what to lift.</div></div>
      <div style="position:absolute;right:196px;top:46px;width:210px;padding:7px;border-radius:34px;background:#2a2d3e;transform:rotate(-7deg)"><img src="${H.workout}" style="display:block;width:100%;border-radius:27px"></div>
      <div style="position:absolute;right:34px;top:88px;width:210px;padding:7px;border-radius:34px;background:#2a2d3e;transform:rotate(6deg);box-shadow:0 24px 60px rgba(0,0,0,.5)"><img src="${H.home}" style="display:block;width:100%;border-radius:27px"></div></div>`, 1024, 500);
    await shot(path.join(dir, 'feature-graphic-1024x500.png'));
    fs.copyFileSync(path.join(root, 'icons', 'icon-maskable-512.png'), path.join(dir, 'play-icon-512.png')); // Play rounds the corners itself
  },
  // check: the main screens, in MODE=light|dark at WIDTH (default 390)
  async ui() {
    const m = process.env.MODE || 'light', W = +(process.env.WIDTH || 390), H = +(process.env.HEIGHT || 844);
    const snap = async (n) => { await wait(350); await shot(`check-ui-${m}-${W}-${n}.png`); };
    const click = (sel) => js(`const e = document.querySelector(${JSON.stringify(sel)}); if (!e) throw new Error('missing ' + ${JSON.stringify(sel)}); e.click(); await new Promise((r) => setTimeout(r, 450));`);
    await size(W, H, 1, W < 860); await open('index.html#/today', m);
    await until(`!document.querySelector('#mq3d') || document.querySelector('#mq3d.ready')`, 9000); await wait(500);
    await snap('1-home');
    await js('window.scrollTo(0, 620)'); await snap('2-home-more');
    await js('window.scrollTo(0, 0)'); await click('.mrow[data-m="Back"]'); await click('.mrow[data-m="Arms"]'); await snap('3-home-pick'); await click('[data-act="selclear"]');
    await js(startDay); await snap('4-workout');
    await js(`const t = (j) => document.querySelector('.item.is-cur [data-s="' + j + '"] input[type=checkbox]').click(); t(0); await new Promise((r) => setTimeout(r, 300)); t(1); await new Promise((r) => setTimeout(r, 300)); const sw = JSON.parse(localStorage.getItem('lastset:rest')); sw.t0 = Date.now() - 41000; localStorage.setItem('lastset:rest', JSON.stringify(sw));`);
    await send('Page.reload', {}); await wait(1500); await snap('5-workout-resting');
    await click('[data-act="focus"]'); await snap('6-focus'); await click('#focus [data-act="fx"]');
    await click('.item.is-cur [data-act="itemmenu"]'); await snap('7-menu'); await js(`document.querySelector('#modal').click()`);
    await click('[data-act="addx"]'); await snap('8-add'); await click('.add-head [data-x]');
    await js(`for (let i = 0; i < 30; i++) { const b = document.querySelector('.item.is-cur [data-act="alldone"]'); if (!b) break; b.click(); await new Promise((r) => setTimeout(r, 60)); }`); await snap('9-all-done');
    await click('[data-act="finish"]'); await wait(500); await snap('10-saved'); await js(`const x = document.querySelector('.sum .primary'); if (x) x.click();`); await snap('11-home-after');
    await js(`location.hash = '#/manage/settings'`); await wait(700); await snap('12-settings'); await js('window.scrollTo(0, 560)'); await snap('13-settings-more');
  },
  // check: the other pages, in MODE=light|dark at WIDTH
  async pages() {
    const m = process.env.MODE || 'light', W = +(process.env.WIDTH || 390), H = +(process.env.HEIGHT || 844);
    await size(W, H, 1, W < 860); await open('index.html#/today', m);
    const bench = await js(`return Core.groupsSorted().find((x) => /flat bench/i.test(x.name)).key`), day = await js(`return Core.S.sessions[Core.S.sessions.length - 3].date`);
    for (const [n, h] of [['progress', '#/home'], ['exercises', '#/exercises'], ['exercise', '#/exercise/' + bench], ['log', '#/log'], ['day', '#/day/' + day], ['account', '#/manage/settings'], ['tidy', '#/manage/tidy'], ['review', '#/manage/review'], ['data', '#/manage/data'], ['body', '#/body'], ['plan1', '#/welcome/1?edit=1'], ['plan2', '#/welcome/2?edit=1']]) {
      await js(`location.hash = ${JSON.stringify(h)}; await new Promise((r) => setTimeout(r, 700));`);
      await shot(`check-page-${m}-${W}-${n}.png`);
    }
  },
  // checks, not pictures for the site: the download page as each device sees it
  async get() {
    const UA = {
      desktop: '',
      ios: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1',
      android: 'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36',
      instagram: 'Mozilla/5.0 (Linux; Android 15; Pixel 9; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/140.0.0.0 Mobile Safari/537.36 Instagram 390.0.0.0 Android',
    };
    for (const k of Object.keys(UA)) {
      // real iPhones and in-app browsers never make an install offer; stop the test browser's one
      const block = k === 'ios' || k === 'instagram' ? (await send('Page.addScriptToEvaluateOnNewDocument', { source: `addEventListener('beforeinstallprompt', (e) => e.stopImmediatePropagation(), true);` })).identifier : null;
      await send('Emulation.setUserAgentOverride', { userAgent: UA[k] || (await js('return navigator.userAgent')) });
      await size(k === 'desktop' ? 1280 : 390, k === 'desktop' ? 1000 : 844, k === 'desktop' ? 1 : 2, k !== 'desktop');
      await send('Page.navigate', { url: url('get') }); await wait(2200);
      console.log(k, await js(`return document.querySelector('#go').textContent + ' | ' + document.querySelector('#go-note').textContent + ' | ' + [...document.querySelectorAll('#steps li span:last-child')].map((x) => x.textContent).join(' > ')`));
      if (k !== 'desktop') { await js(`document.querySelector('#how').scrollIntoView(); await new Promise((r) => setTimeout(r, 500));`); }
      await shot(`check-get-${k}.png`);
      if (block) await send('Page.removeScriptToEvaluateOnNewDocument', { identifier: block });
    }
    await send('Emulation.setUserAgentOverride', { userAgent: '' });
  },
};

try {
  for (const s of only.length ? only : ['today', 'workout', 'progress', 'wide', 'share']) { if (!scenes[s]) { console.log('no scene', s); continue; } await scenes[s](); }
} finally { await close(); }

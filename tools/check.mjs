// node tools/check.mjs            opens every screen, light and dark, on a small phone, a phone and a computer, and looks for:
//   text that is hard to read (contrast), anything running off the side, buttons too small to tap, boxes without a
//   label, pictures without a description, repeated ids, and errors in the console. Exits with 1 if it finds any.
import { launch, wait } from './harness.mjs';

const only = process.argv[2] ? process.argv[2].split(',') : null;
const found = new Map();
const note = (kind, what, where) => { const k = `${kind}: ${what}`; if (!found.has(k)) found.set(k, new Set()); found.get(k).add(where); };

const audit = `
  const out = [], W = innerWidth, seen = new Set();
  const parse = (c) => { const m = c.match(/rgba?\\(([^)]+)\\)/); if (!m) return null; const p = m[1].split(/[ ,\\/]+/).filter(Boolean).map(Number); return { r: p[0], g: p[1], b: p[2], a: p[3] === undefined ? 1 : p[3] }; };
  const over = (a, b) => ({ r: a.r * a.a + b.r * (1 - a.a), g: a.g * a.a + b.g * (1 - a.a), b: a.b * a.a + b.b * (1 - a.a), a: 1 });
  const lum = (c) => { const f = (v) => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }; return .2126 * f(c.r) + .7152 * f(c.g) + .0722 * f(c.b); };
  const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
  const visible = (e) => { const s = getComputedStyle(e), r = e.getBoundingClientRect(); let o = 1, x = e; while (x) { o *= +getComputedStyle(x).opacity; x = x.parentElement; } const shut = e.closest('details:not([open])'); return s.visibility !== 'hidden' && s.display !== 'none' && o > .05 && r.width > 1 && r.height > 1 && !(shut && !e.closest('summary')); };
  const bgOf = (e) => { const stack = []; let x = e, op = 1; while (x) { const s = getComputedStyle(x); if (s.backgroundImage && s.backgroundImage !== 'none' && s.backgroundImage.includes('gradient') && x !== document.body && x.id !== 'app') return null; const c = parse(s.backgroundColor); if (c && c.a > 0) stack.push(c); x = x.parentElement; } let b = { r: 255, g: 255, b: 255, a: 1 }; const root = parse(getComputedStyle(document.documentElement).backgroundColor); if (root && root.a) b = over(root, b); for (let i = stack.length - 1; i >= 0; i--) b = over(stack[i], b); return b; };
  const label = (e) => (e.className && typeof e.className === 'string' ? e.tagName.toLowerCase() + '.' + e.className.trim().split(/\\s+/).slice(0, 2).join('.') : e.tagName.toLowerCase() + (e.id ? '#' + e.id : ''));
  // text contrast
  const tw = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (tw.nextNode()) {
    const t = tw.currentNode.nodeValue.trim(); if (!t) continue;
    const e = tw.currentNode.parentElement; if (!e || ['SCRIPT', 'STYLE', 'OPTION', 'NOSCRIPT'].includes(e.tagName) || !visible(e) || e.closest('svg')) continue;
    let o = 1, x = e; while (x) { o *= +getComputedStyle(x).opacity; x = x.parentElement; }
    if (e.closest('[disabled]')) continue;
    const s = getComputedStyle(e), c = parse(s.color), b = bgOf(e); if (!c || !b || c.a < .05) continue;
    c.a *= o; const px = parseFloat(s.fontSize), big = px >= 24 || (px >= 18.66 && +s.fontWeight >= 700);
    const r = ratio(over(c, b), b); if (r < (big ? 3 : 4.5) - .02) out.push(['contrast', label(e) + ' "' + t.slice(0, 28) + '" ' + r.toFixed(1) + ':1']);
  }
  // running off the side
  const scroller = (e) => { let x = e.parentElement; while (x) { const s = getComputedStyle(x); if (/auto|scroll|hidden/.test(s.overflowX)) return true; x = x.parentElement; } return false; };
  document.querySelectorAll('body *').forEach((e) => { if (!visible(e) || e.closest('svg') || getComputedStyle(e).position === 'fixed') return; const r = e.getBoundingClientRect(); if ((r.right > W + 1 || r.left < -1) && !scroller(e) && !seen.has(label(e))) { seen.add(label(e)); out.push(['off the side', label(e) + ' ' + Math.round(r.left) + '..' + Math.round(r.right) + ' of ' + W]); } });
  if (document.documentElement.scrollWidth > W + 1) out.push(['page scrolls sideways', document.documentElement.scrollWidth + ' of ' + W]);
  // tap targets on phones
  if (W < 860) document.querySelectorAll('button, a[href], select, input:not([type=checkbox]):not([type=radio]):not([type=file]), summary').forEach((e) => { if (!visible(e)) return; const r = e.getBoundingClientRect(), inText = e.tagName === 'A' && e.closest('p, small, h2, summary, .muted, .chip'); if ((r.height < 30 || r.width < 30) && !inText) out.push(['small button', label(e) + ' "' + (e.innerText || e.getAttribute('aria-label') || '').trim().slice(0, 20) + '" ' + Math.round(r.width) + 'x' + Math.round(r.height)]); });
  // labels and ids
  document.querySelectorAll('input:not([type=hidden]), select, textarea').forEach((e) => { if (!visible(e) && e.type !== 'checkbox') return; if (!(e.getAttribute('aria-label') || e.labels && e.labels.length || e.placeholder && e.type === 'search' || e.getAttribute('aria-labelledby'))) out.push(['no label', label(e)]); });
  document.querySelectorAll('button, a[href]').forEach((e) => { if (visible(e) && !(e.textContent.trim() || e.getAttribute('aria-label') || e.title || e.querySelector('img[alt]:not([alt=""])'))) out.push(['button without a name', label(e)]); });
  document.querySelectorAll('img').forEach((e) => { if (e.getAttribute('alt') === null) out.push(['picture without alt', e.src.slice(-40)]); });
  const ids = {}; document.querySelectorAll('[id]').forEach((e) => { ids[e.id] = (ids[e.id] || 0) + 1; }); Object.keys(ids).filter((k) => ids[k] > 1).forEach((k) => out.push(['repeated id', k]));
  return out;`;

const sizes = [[360, 740], [390, 844], [1280, 900]];
const b = await launch({ port: 5383, debug: 9383 });
try {
  for (const mode of ['light', 'dark']) {
    for (const [w, h] of sizes) {
      await b.size(w, h, 1, w < 860); await b.open('index.html#/today', mode);
      const bench = await b.js(`return Core.groupsSorted().find((x) => /flat bench/i.test(x.name)).key`), day = await b.js(`return Core.S.sessions[Core.S.sessions.length - 3].date`);
      const go = (hash, ms = 650) => b.js(`location.hash = ${JSON.stringify(hash)}; await new Promise((r) => setTimeout(r, ${ms}));`);
      const tap = (sel) => b.js(`const e = document.querySelector(${JSON.stringify(sel)}); if (e) e.click(); await new Promise((r) => setTimeout(r, 400));`);
      const pages = {
        home: () => go('#/today'),
        workout: async () => { await go('#/today'); await tap('[data-act="usepred"]'); await b.js(`const t = document.querySelector('.item.is-cur [data-s="0"] .chk input'); if (t) t.click(); await new Promise((r) => setTimeout(r, 300));`); },
        focus: () => tap('[data-act="focus"]'),
        menu: async () => { await tap('#focus [data-act="fx"]'); await tap('.item.is-cur [data-act="itemmenu"]'); },
        add: async () => { await b.js(`document.querySelector('#modal').click(); await new Promise((r) => setTimeout(r, 200));`); await tap('[data-act="addx"]'); },
        running: async () => { await b.js(`document.querySelector('#modal').click(); await new Promise((r) => setTimeout(r, 200));`); await tap('[data-act="home"]'); },
        progress: () => go('#/home'), exercises: () => go('#/exercises'), exercise: () => go('#/exercise/' + bench), log: () => go('#/log'), day: () => go('#/day/' + day),
        diet: async () => { await b.js(`await Core.saveDay('food', Core.todayISO(), { items: [{ id: 'c1', food: 'usda:171287', meal: 'breakfast', name: 'Egg, whole', qty: 3, unit: '1 large', g: 150, kcal: 214.5, p: 18.9, c: 1, f: 14.3 }] });`); await go('#/diet'); },
        dietadd: async () => { await tap('[data-act="add"][data-meal="lunch"]'); await b.until(`document.querySelectorAll('#d-res .d-food').length > 20`, 8000); },
        diettarget: async () => { await b.js(`document.querySelector('#modal').click(); await new Promise((r) => setTimeout(r, 200));`); await tap('.diet [data-act="target"]'); },
        dietdone: () => b.js(`document.querySelector('#modal').click(); await new Promise((r) => setTimeout(r, 200));`),
        body: async () => { await b.js(`for (const [d, kg] of [[Core.addDays(Core.todayISO(), -21), 77.2], [Core.todayISO(), 75.1]]) await Core.saveDay('body', d, { kg, waist: 84 });`); await go('#/measure'); },
        bodylog: () => tap('[data-act="log"]'),
        bodydone: () => b.js(`document.querySelector('#modal').click(); await new Promise((r) => setTimeout(r, 200));`),
        routines: async () => { await b.js(`Core.S.prefs.routines = [{ id: 'r1', name: 'Push A', folder: 'PPL', items: [{ name: 'Bench press', sets: 4 }, { name: 'Lateral raises', sets: 3 }] }, { id: 'r2', name: 'Legs', folder: '', items: [{ name: 'Squat', sets: 5 }] }]; await Core.savePrefs();`); await go('#/log'); await go('#/today'); await tap('[data-act="routines"]'); },
        routinemenu: () => tap('#modal [data-menu]'),
        routinesdone: () => b.js(`document.querySelector('#modal').click(); await new Promise((r) => setTimeout(r, 200));`),
        settings: () => go('#/manage/settings'), tidy: () => go('#/manage/tidy'), review: () => go('#/manage/review'), data: () => go('#/manage/data'), guide: () => go('#/body'),
        muscle: () => tap('[data-pick="chest"]'), about: () => go('#/welcome/1?edit=1'), training: () => go('#/welcome/2?edit=1'), bodytype: () => go('#/welcome/3?edit=1', 1500),
        get: async () => { await b.send('Page.navigate', { url: b.url('get') }); await wait(900); }, privacy: async () => { await b.send('Page.navigate', { url: b.url('privacy') }); await wait(600); },
      };
      for (const [name, show] of Object.entries(pages)) {
        if (only && !only.includes(name)) continue;
        const before = b.errors.length;
        await show(); await wait(150);
        (await b.js(audit)).forEach(([k, v]) => note(k, v, `${name} ${mode} ${w}`));
        b.errors.slice(before).forEach((e) => note('error', e.split('\n')[0].slice(0, 160), `${name} ${mode} ${w}`));
      }
      console.log(`checked ${mode} ${w}x${h}`);
    }
  }
} finally { await b.close(); }
const rows = [...found.entries()].sort();
console.log(rows.length ? `\n${rows.length} things to look at:` : '\nNothing found. Every screen is clean.');
rows.forEach(([k, at]) => console.log(`- ${k}   [${[...at].slice(0, 4).join('; ')}${at.size > 4 ? ` +${at.size - 4}` : ''}]`));
if (rows.length) process.exit(1);

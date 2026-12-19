// node tools/smoke.mjs            run before every push: clicks through the app like a person and checks what is saved
// Someone brand new, someone with 20 weeks of made-up training, unusual input and weak phones, signing in and backup
// (against a pretend cloud), the gym without internet, and the launch animation (drawn with this computer's graphics chip).
// One part only: node tools/smoke.mjs new|regular|edges|cloud|offline|launch. Takes about 7 minutes. Exits with 1 on any failure.
import fs from 'node:fs';
import path from 'node:path';
import { launch, wait } from './harness.mjs';
import { sampleSeed } from './sample-seed.mjs';

let pass = 0; const fails = [];
const ok = (cond, what, got) => { if (cond) { pass += 1; console.log('  ✓', what); } else { fails.push(what + (got !== undefined ? ` (got ${JSON.stringify(got)})` : '')); console.log('  ✗', what, got === undefined ? '' : JSON.stringify(got)); } };
const tools = (b) => {
  const { js } = b;
  const click = (sel, after = 250) => js(`const e = document.querySelector(${JSON.stringify(sel)}); if (!e) throw new Error('missing ' + ${JSON.stringify(sel)}); e.click(); await new Promise((r) => setTimeout(r, ${after}));`);
  const text = (sel) => js(`const e = document.querySelector(${JSON.stringify(sel)}); return e ? e.innerText : null;`);
  const has = (sel) => js(`return !!document.querySelector(${JSON.stringify(sel)});`);
  const plan = () => js(`return JSON.parse(localStorage.getItem('iron-log:plan'));`);
  const tick = (i, j) => click(`.item[data-i="${i}"] [data-s="${j}"] .chk input`);
  const type = (sel, v) => js(`const e = document.querySelector(${JSON.stringify(sel)}); e.focus(); e.value = ${JSON.stringify(v)}; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); await new Promise((r) => setTimeout(r, 120));`);
  const toastAct = () => click('#toast .toast-act');
  return { click, text, has, plan, tick, type, toastAct };
};

async function newPerson() {
  console.log('\nA new person');
  const b = await launch({ weeks: 0, port: 5381, debug: 9381 }); const t = tools(b);
  try {
    await b.size(390, 844); await b.open('index.html#/today');
    ok((await b.js('return location.hash')).startsWith('#/welcome'), 'opens on the welcome steps');
    // About you: age, weight and height start empty, with no example numbers that look like answers
    await b.js(`location.hash = '#/welcome/1'; await new Promise((r) => setTimeout(r, 400));`);
    ok(await b.js(`return ['#w-age', '#w-w', '#w-cm'].every((s) => { const e = document.querySelector(s); return e && e.value === '' && !e.placeholder; })`), 'age, weight and height start empty');
    // Your training: 1 to 7 days; 1 day is one full-body workout, 2 days upper and lower
    await b.js(`location.hash = '#/welcome/2'; await new Promise((r) => setTimeout(r, 400));`);
    ok((await b.js(`return [...document.querySelectorAll('[data-group="days"] [data-v]')].map((x) => x.dataset.v).join()`)) === '1,2,3,4,5,6,7', 'you can pick 1 to 7 days a week');
    const week = (days, level) => b.js(`const p = Body.buildPlan({ days: ${days}, minutes: 60, level: '${level}', type: 'meso' }); return p.days.map((x) => x.name).join(' / ')`);
    ok(await week(1, 'beginner') === 'Full body', '1 day a week is a full-body workout', await week(1, 'beginner'));
    ok(await week(2, 'intermediate') === 'Upper body / Lower body', '2 days a week are upper and lower', await week(2, 'intermediate'));
    ok(await week(4, 'intermediate') === 'Upper body / Lower body / Upper body / Lower body' && await week(6, 'advanced') === 'Push / Pull / Legs / Push / Pull / Legs', 'more days split the body further');
    await b.js(`location.hash = '#/welcome/0'; await new Promise((r) => setTimeout(r, 400));`);
    await t.click('[data-act="wskip"]', 300); await b.until(`document.querySelector('.home .map')`);
    ok(await t.has('.home .map'), 'Home shows the recovery map');
    ok((await t.text('.h-head h1')).toUpperCase().includes('TRAIN'), 'and invites you to train', await t.text('.h-head h1'));
    ok((await b.js(`return [...document.querySelectorAll('.mrow b')].every((x) => x.textContent === '–')`)), 'no made-up freshness numbers');
    await t.click('.mrow[data-m="Chest"]');
    ok((await t.text('.map-go b')) === 'Chest', 'tapping Chest picks it');
    ok(await b.js(`return document.querySelector('#tray').hidden`), 'no rest bar on Home');
    await t.click('[data-act="startsel"]', 500);
    let p = await t.plan();
    ok(p.items.length >= 3 && p.items.every((i) => i.muscle === 'Chest'), 'Start gives chest exercises', p.items.map((i) => i.name));
    ok(await b.js(`return !document.querySelector('#tray').hidden && document.body.classList.contains('has-tray')`), 'the rest bar is there while you enter the first set');
    ok((await t.text('#rb-label')) === 'Tap to start rest' && (await t.text('#rb-clock')) === '0:00', 'waiting at 0:00 to be tapped', await t.text('#rb-label'));
    ok(!(await t.has('.bottom:not([hidden])')) || (await b.js(`return getComputedStyle(document.querySelector('.bottom')).display`)) === 'none', 'the workout is full screen');
    ok((await t.text('.x-head small')).startsWith('First time'), 'first-time hint instead of old weights');
    await t.type('.item.is-cur [data-s="0"] [data-f="w"]', '40');
    await t.type('.item.is-cur [data-s="0"] [data-f="r"]', '10');
    ok((await b.js(`return document.activeElement && document.activeElement.dataset.f`)) === 'r', 'typing keeps you in the box (no jumping)');
    await t.tick(0, 0);
    p = await t.plan();
    ok(p.items[0].sets[0].done && +p.items[0].sets[0].w === 40, 'the set is saved as typed', p.items[0].sets[0]);
    ok(await b.js(`return !document.querySelector('#tray').hidden && document.querySelector('#restbar').classList.contains('running')`), 'ticking a set starts the rest timer');
    await t.click('[data-act="finish"]');
    ok((await t.text('#modal .sheet')).includes('1 of'), 'Finish says how many sets are ticked');
    await t.click('#modal [data-ok]', 800);
    ok((await t.text('#modal .sheet')).includes('Workout saved'), 'and shows the summary');
    ok(await t.has('#modal .install-slot .get-app'), 'the first workout suggests installing');
    await t.click('#modal .sum .primary');
    ok((await t.text('.h-head h1')).toUpperCase().includes('NICE'), 'Home knows you trained today', await t.text('.h-head h1'));
    ok((await t.text('.mrow[data-m="Chest"] b')) === '–' || (await t.text('.mrow[data-m="Chest"] b')) === '0%', 'chest is no longer fresh', await t.text('.mrow[data-m="Chest"] b'));
    const s = await b.js('return Core.S.sessions');
    ok(s.length === 1 && s[0].exercises.length === 1 && s[0].exercises[0].sets.length === 1, 'one workout with one set is stored', s.length);
    ok(!b.errors.length, 'no errors', b.errors);
  } finally { await b.close(); }
}

async function regular() {
  console.log('\nSomeone with 20 weeks of training');
  const b = await launch({ weeks: 20, port: 5382, debug: 9382 }); const t = tools(b);
  try {
    await b.size(390, 844); await b.open('index.html#/today');
    ok(await b.until(`document.querySelector('#mq3d.ready')`, 9000), 'the 3D recovery map loads');
    ok((await t.text('.next-title')).toUpperCase() === 'CHEST + SHOULDERS', 'suggests the next day of the split', await t.text('.next-title'));
    ok((await b.js(`return document.querySelectorAll('.ctip').length`)) >= 2, 'tips come from the log');
    ok((await b.js(`return document.querySelectorAll('.wkd.ok').length`)) === 2, 'this week shows the two workouts done');
    // the body: a tap on the chest of the 3D figure picks Chest
    await b.js(`const c = document.querySelector('#mq3d canvas'), r = c.getBoundingClientRect(); const ev = (type) => c.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerType: 'touch', clientX: r.left + r.width * 0.27, clientY: r.top + r.height * 0.2 })); ev('pointerdown'); ev('pointerup'); await new Promise((r) => setTimeout(r, 300));`);
    ok((await b.js(`return [...document.querySelectorAll('.mrow.on')].map((x) => x.dataset.m).join()`)) === 'Chest', 'tapping the 3D chest picks Chest', await b.js(`return [...document.querySelectorAll('.mrow.on')].map((x) => x.dataset.m)`));
    await t.click('[data-act="selclear"]');

    await t.click('[data-act="usepred"]', 600);
    // how to do it: the exercise being done (an incline press) has a demo of the 3D athlete; closing it frees the 3D
    ok(await t.has('.item.is-cur [data-act="howto"]'), 'the exercise being done offers a How to demo');
    await t.click('.item.is-cur [data-act="howto"]', 300);
    ok(await b.until(`document.querySelector('#form3d.ready, #form3d.off')`, 15000) && (await t.text('#modal h2')) === 'Incline press' && (await b.js(`return document.querySelectorAll('.form-cues li').length`)) === 4, 'it opens with the demo, what it works and the form cues', await t.text('#modal h2'));
    await t.click('#modal [data-x]', 300);
    ok(await b.js(`return !document.querySelector('#modal canvas') && document.querySelector('#modal').hidden`), 'and closing it takes the 3D away');
    let p = await t.plan();
    ok(p.items.length === 5 && p.active && p.t0 > 0, 'Start opens the workout with its 5 exercises');
    ok((await t.text('.item.is-cur [data-s="0"] .qp')) === `${p.items[0].sets[0].pw} × ${p.items[0].sets[0].pr}`, 'Previous shows last time’s set', await t.text('.item.is-cur [data-s="0"] .qp'));
    ok((await b.js(`return document.querySelectorAll('.item.mini').length`)) === 4, 'the other exercises are folded');
    await t.tick(0, 0);
    ok((await t.text('#rb-label')).startsWith('Resting'), 'rest bar counts up to a goal', await t.text('#rb-label'));
    await t.click('.item.is-cur [data-s="1"].is-open [data-act="sstraps"]');
    await t.click('.item.is-cur [data-s="1"].is-open [data-act="winc"]');
    p = await t.plan();
    ok(p.items[0].sets[1].straps && p.items[0].sets[1].w === p.items[0].sets[1].pw + 2.5, '+2.5 and straps go on the open set only', p.items[0].sets[1]);
    ok(!p.items[0].sets[2].straps, 'the next set is untouched');
    await t.click('.item.is-cur [data-act="addset"]');
    ok((await t.plan()).items[0].sets.length === 5, '+ Add set adds a set');
    await t.click('.item.is-cur [data-s="1"].is-open [data-act="rmset"]');
    ok((await t.plan()).items[0].sets.length === 4, 'the bin removes a set');
    await t.toastAct();
    ok((await t.plan()).items[0].sets.length === 5 && (await t.plan()).items[0].sets[1].straps, 'Undo brings it back with its straps');
    await t.click('.item.is-cur .qh select', 50);
    await b.js(`const s = document.querySelector('.item.is-cur .qh select'); s.value = 'lb'; s.dispatchEvent(new Event('change', { bubbles: true })); await new Promise((r) => setTimeout(r, 200));`);
    ok((await t.plan()).items[0].unit === 'lb' && (await t.text('.item.is-cur .qstep span')) === 'lb', 'the weight unit changes from the table header');
    await b.js(`const s = document.querySelector('.item.is-cur .qh select'); s.value = 'kg'; s.dispatchEvent(new Event('change', { bubbles: true })); await new Promise((r) => setTimeout(r, 200));`);
    await t.click('.item.is-cur [data-act="itemmenu"]'); await t.click('[data-m="inc"]');
    p = await t.plan();
    ok(p.items[0].sets[2].w === p.items[0].sets[2].pw + 2.5 && p.items[0].sets[0].w === p.items[0].sets[0].pw, '⋯ adds weight to every set not done yet', p.items[0].sets.map((s) => s.w));
    await t.click('.item.is-cur [data-act="alldone"]', 500);
    p = await t.plan();
    ok(p.items[0].sets.every((s) => s.done), 'Tick all finishes the exercise');
    ok((await t.text('.item.is-cur .name')) === p.items[1].name, 'and the next exercise opens', await t.text('.item.is-cur .name'));
    if (await t.has('.item.is-cur [data-act="usetarget"]')) {
      await t.click('.item.is-cur [data-act="usetarget"]');
      p = await t.plan(); const it = p.items[1];
      ok(it.targetUsed && +it.sets[0].w === it.target.w, 'Use fills in the target', { w: it.sets[0].w, target: it.target.w });
    }
    await t.click('.item.mini:not(.is-complete) [data-act="itemmenu"]'); await t.click('[data-m="rm"]');
    ok((await t.plan()).items.length === 4, 'an exercise can be removed');
    await t.toastAct();
    ok((await t.plan()).items.length === 5, 'and brought back with Undo');
    // add: search an own exercise, then a brand new one
    await t.click('[data-act="addx"]'); await t.type('#add-q', 'hammer');
    ok((await t.text('.add-row b')) === 'Hammer curl', 'Add exercise finds yours', await t.text('.add-row b'));
    await t.click('.add-row'); await t.type('#add-q', 'Zercher squat');
    await t.click('.add-row'); await t.click('.add-head [data-x]');
    p = await t.plan();
    ok(p.items.slice(-2).map((i) => i.name).join() === 'Hammer curl,Zercher squat', 'both are added', p.items.map((i) => i.name));
    ok(p.items[5].sets[0].pw > 0, 'with last time’s weights for the one you know');

    // focus: one set at a time
    await t.click('[data-act="focus"]', 400);
    const before = (await t.plan()).items[1].sets.filter((s) => s.done).length;
    await t.click('#focus [data-act="winc"]'); await t.click('#focus [data-act="fdone"]', 350);
    p = await t.plan();
    ok(p.items[1].sets.filter((s) => s.done).length === before + 1, 'Done in focus ticks the set');
    ok(await b.js(`return !document.querySelector('#f-rest').hidden`), 'and shows the rest countdown');
    await t.click('#focus [data-act="rskip"]');
    ok(await b.js(`return document.querySelector('#f-rest').hidden`), 'Skip hides it');
    await t.click('#focus [data-act="fx"]');
    ok(!(await t.has('#focus')) && !(await b.js(`return document.body.classList.contains('focusing')`)), 'and the list comes back');

    // look around while it runs
    await t.click('[data-act="home"]', 400);
    ok(await t.has('.resume-card') && !(await t.has('.next2')), 'Home offers Resume instead of a new suggestion');
    ok(await b.js(`return document.querySelector('#tray').hidden`), 'the rest bar stays on the workout screen');
    await b.js(`location.hash = '#/log'; await new Promise((r) => setTimeout(r, 500));`);
    ok(await b.js(`return !document.querySelector('#resume').hidden && !document.body.classList.contains('in-workout')`), 'other screens show the Resume bar');
    await t.click('#resume', 500);
    ok(!(await b.js(`return document.body.classList.contains('in-workout')`)) ? await t.has('.resume-card') : true, 'Resume leads back');
    if (await t.has('[data-act="resume"]')) await t.click('[data-act="resume"]', 400);
    ok(await t.has('.wo .item.is-cur'), 'the workout is where you left it');

    const bench = await b.js(`return Core.groupsSorted().find((g) => /flat bench/i.test(g.name)).key`);
    await b.js(`location.hash = '#/exercise/${bench}'; await new Promise((r) => setTimeout(r, 500));`);
    await t.click('a[href^="#/today?ex="]', 500);
    ok((await t.plan()).items.some((i) => /flat bench/i.test(i.name)), '“Log it” on an exercise page adds it');

    await t.click('[data-act="finish"]'); await t.click('#modal [data-ok]', 900);
    ok((await t.text('#modal .sheet')).includes('Workout saved'), 'Save and finish works with sets left over');
    const s = await b.js(`return Core.S.byDate.get('${b.today}')`);
    ok(s && s.exercises.length === 2, 'only exercises with ticked sets are stored', s && s.exercises.map((e) => e.name));
    ok(s.exercises[0].sets.some((x) => (x.sup || []).includes('straps')) && s.exercises[0].support.includes('straps'), 'straps are kept on their set');
    ok(s.label === 'Chest + Shoulders', 'the day is named', s.label);
    await t.click('#modal .sum .primary');
    p = await t.plan();
    ok(!p.items.length && !p.active, 'the workout is cleared');
    ok(await b.js(`return document.querySelector('#tray').hidden`), 'and the rest bar is gone');
    ok((await t.text('.logged')).includes('Open'), 'Home shows what you logged');

    // a past day, from the calendar button
    await b.js(`const i = document.querySelector('#t-date'); i.value = '2026-12-14'; i.dispatchEvent(new Event('change')); await new Promise((r) => setTimeout(r, 400));`);
    ok((await t.text('.h-head .eyebrow')).toUpperCase().includes('PAST DAY'), 'picking another date fills in a past day', await t.text('.h-head .eyebrow'));
    await t.click('[data-act="empty"]', 400);
    ok(await b.js(`return document.querySelector('#tray').hidden`), 'an empty workout has no rest bar yet');
    await t.type('#add-q', 'calf'); await t.click('.add-row');
    ok(await b.js(`return !document.querySelector('#tray').hidden`), 'adding an exercise brings it');
    await t.click('.add-head [data-x]');
    await t.type('.item.is-cur [data-s="0"] [data-f="r"]', '15'); await t.tick(0, 0); await t.click('[data-act="finish"]');
    if (await t.has('#modal [data-ok]')) await t.click('#modal [data-ok]', 800);
    ok((await b.js(`return Core.S.byDate.get('2026-12-14').exercises.some((e) => /calf/i.test(e.name) && e.sets.some((x) => x.r === 15))`)), 'and saves to that day');
    await b.js(`const x = document.querySelector('#modal .sum .primary'); if (x) x.click(); await new Promise((r) => setTimeout(r, 300));`);

    // soreness check-in
    await b.js(`const s = Core.S.byDate.get('2026-12-15'); delete s.soreness; s.edited = true; await Core.saveSessions(); location.hash = '#/log'; await new Promise((r) => setTimeout(r, 200)); location.hash = '#/today'; await new Promise((r) => setTimeout(r, 500));`);
    ok(await t.has('.home .sore'), 'asks about soreness the day after');
    const n = await b.js(`return document.querySelectorAll('.home .sore-row').length`);
    for (let i = 0; i < n; i++) await b.js(`const r = [...document.querySelectorAll('.home .sore-row')].find((x) => !x.querySelector('.on')); if (r) r.querySelectorAll('button')[2].click(); await new Promise((x) => setTimeout(x, 350));`);
    ok(!(await t.has('.home .sore')), 'and is gone once answered');

    // settings
    await b.js(`location.hash = '#/manage/settings'; await new Promise((r) => setTimeout(r, 500));`);
    await t.click('#set-theme [data-v="dark"]', 400);
    ok((await b.js(`return document.documentElement.dataset.theme`)) === 'dark', 'dark mode switches on');
    ok(!b.errors.length, 'no errors', b.errors);
  } finally { await b.close(); }
}

async function offline() {
  console.log('\nIn the gym without internet');
  const b = await launch({ weeks: 20, port: 5384, debug: 9384, sw: true }); const t = tools(b);
  try {
    await b.size(390, 844); await b.open('./#/today');
    ok(await b.until(`(await navigator.serviceWorker.getRegistration() || {}).active && (await caches.keys()).length`, 15000), 'the offline copy is saved', await b.js(`const r = await navigator.serviceWorker.getRegistration(); return { controlled: !!navigator.serviceWorker.controller, worker: r && (r.active || r.installing || {}).state, copies: await caches.keys(), at: location.href }`));
    await wait(800);
    await b.net.down();
    const visit = async (p, ms) => { const t0 = Date.now(); await b.send('Page.navigate', { url: 'about:blank' }); await b.send('Page.navigate', { url: b.url(p) }); const okk = await b.until(`window.Core && document.querySelector('.home, .wo')`, ms); return okk ? (Date.now() - t0) / 1000 : 0; };
    ok(await visit('./#/today', 12000), 'opens with no connection at all');
    ok(await visit('index.html#/today', 12000), 'also from the address older installs use');
    ok(await b.until(`document.querySelector('#mq3d.ready')`, 9000), 'the 3D body too');
    await t.click('[data-act="usepred"]', 500); await t.tick(0, 0);
    ok((await t.plan()).items[0].sets[0].done, 'and you can log sets');
    await b.send('Page.navigate', { url: 'about:blank' }); await b.send('Page.navigate', { url: b.url('get') });
    ok(await b.until(`document.querySelector('#go')`, 8000), 'the download page opens offline');
    await b.net.hang();
    const s = await visit('./#/today', 20000);
    ok(s > 0 && s < 12, 'opens when the wifi connects but never answers', `${s.toFixed(1)} s`);
    await b.net.up();
    await wait(500);
    ok(await visit('./#/today', 12000), 'and goes back to normal online', await b.js(`return [location.href, document.readyState, document.body && document.body.innerText.slice(0, 60)]`));

    // a newer version goes live: all of it or nothing
    const app = path.join(b.site, 'app.js'), core = path.join(b.site, 'core.js'), was = fs.readFileSync(app, 'utf8'), coreWas = fs.readFileSync(core, 'utf8');
    const ver = () => b.js('return [window.__app || 1, window.__core || 1].join()');
    await wait(61000); // it looks at most once a minute
    fs.writeFileSync(app, was + '\nwindow.__app = 2;\n'); fs.rmSync(core);
    await visit('./#/today', 12000); await wait(5000);
    ok((await ver()) === '1,1', 'a half-finished update is not used', await ver());
    fs.writeFileSync(core, coreWas + '\nwindow.__core = 2;\n');
    await visit('./#/today', 12000);
    ok(await b.until(`window.__app === 2 && window.__core === 2 && document.querySelector('.home, .wo')`, 12000), 'a complete one switches over by itself', await ver());
    await b.net.down(); await visit('./#/today', 12000);
    ok((await ver()) === '2,2', 'and is what opens offline afterwards', await ver());
  } finally { await b.close(); }
}

/* things that go wrong in real life: odd input, interrupted saves, other alphabets, weak phones */
async function edges() {
  console.log('\nUnusual things people do');
  const b = await launch({ weeks: 20, port: 5385, debug: 9385 }); const t = tools(b);
  const go = (h, ms = 500) => b.js(`location.hash = ${JSON.stringify(h)}; await new Promise((r) => setTimeout(r, ${ms}));`);
  const toast = () => b.js(`const e = document.querySelector('#toast'); return e.hidden ? '' : e.textContent;`);
  const addNew = async (name) => { await t.click('[data-act="addx"]'); await t.type('#add-q', name); await b.js(`[...document.querySelectorAll('.add-row')].pop().click(); await new Promise((r) => setTimeout(r, 250));`); await t.click('.add-head [data-x]'); return (await t.plan()).items.length - 1; };
  const openItem = async (i) => { if (await t.has(`.item[data-i="${i}"] .mini-b`)) await t.click(`.item[data-i="${i}"] .mini-b`); };
  const unit = (i, u) => b.js(`const s = document.querySelector('.item[data-i="${i}"] .qh select'); s.value = '${u}'; s.dispatchEvent(new Event('change', { bubbles: true })); await new Promise((r) => setTimeout(r, 200));`);
  try {
    await b.size(390, 844); await b.open('index.html#/today');
    await b.until(`document.querySelector('#mq3d.ready')`, 9000);
    await go('#/log'); await go('#/today'); await b.until(`document.querySelector('#mq3d.ready')`, 9000); await wait(300);
    await b.js(`const c = document.querySelector('#mq3d canvas'), r = c.getBoundingClientRect(); const ev = (type) => c.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerType: 'touch', clientX: r.left + r.width * 0.27, clientY: r.top + r.height * 0.2 })); ev('pointerdown'); ev('pointerup'); await new Promise((r) => setTimeout(r, 300));`);
    ok((await b.js(`return [...document.querySelectorAll('.mrow.on')].map((x) => x.dataset.m).join()`)) === 'Chest', 'the 3D body still answers taps after coming back to Today');
    await t.click('[data-act="selclear"]');

    await t.click('[data-act="usepred"]', 500);
    await b.js(`const p = JSON.parse(localStorage.getItem('iron-log:plan')); return p.t0`);
    let p = await t.plan(); const t0 = p.t0, name = p.dayType, n0 = p.items.length;
    await wait(1200); await t.click('[data-act="home"]', 400);
    ok(!(await t.has('[data-act="empty"]')), 'no second workout can be started while one is running');
    await t.click('.mrow[data-m="Abs"]'); await t.click('[data-act="startsel"]', 500);
    p = await t.plan();
    ok(p.t0 === t0 && p.dayType === name && p.items.length > n0, 'adding Abs keeps the clock and the name of the workout', [p.t0 - t0, p.dayType, p.items.length]);
    await go('#/today?date=2026-12-01');
    p = await t.plan();
    ok(p.items.length > n0 && p.date === b.today, 'a link to another day does not wipe it', [p.date, p.items.length]);

    const i = p.items.findIndex((x) => x.target && x.target.kind !== 'match' && !x.sets.some((s) => s.done)); await openItem(i);
    const sets = async () => JSON.stringify((await t.plan()).items[i].sets.map((s) => [s.w, s.r])), was = await sets();
    await t.click(`.item[data-i="${i}"] [data-act="usetarget"]`); const used = await sets();
    await t.click(`.item[data-i="${i}"] [data-act="usetarget"]`);
    ok(used !== was && (await sets()) === was, 'Use fills in the target once; a second tap takes it back', [was, used, await sets()]);
    await unit(i, 'lb'); const hid = !(await t.has(`.item[data-i="${i}"] .x-target`)); await unit(i, 'kg');
    ok(hid && await t.has(`.item[data-i="${i}"] .x-target`), 'a target in kg is not shown as lb');

    const z = await addNew('Zercher squat'); await openItem(z); await t.tick(z, 0);
    ok(!(await t.plan()).items[z].sets[0].done && /Enter the weight/.test(await toast()), 'an empty set cannot be ticked', await toast());
    await t.type(`.item[data-i="${z}"] [data-s="0"] [data-f="w"]`, '62,5kg');
    ok((await t.plan()).items[z].sets[0].w === '62.5' && (await b.js(`return document.querySelector('.item[data-i="${z}"] [data-s="0"] [data-f="w"]').value`)) === '62,5', 'a comma works, letters are ignored', (await t.plan()).items[z].sets[0].w);
    await t.type(`.item[data-i="${z}"] [data-s="0"] [data-f="r"]`, '5');
    await b.js(`const c = document.querySelector('.item[data-i="${z}"] [data-s="0"] .chk input'); c.focus(); c.click(); await new Promise((r) => setTimeout(r, 250));`);
    ok((await b.js(`const a = document.activeElement; return [a.dataset.f, (a.closest('[data-s]') || { dataset: {} }).dataset.s].join()`)) === 'done,0', 'after a tick, a screen reader stays on that set', await b.js(`return document.activeElement.outerHTML.slice(0, 120)`));
    const ta = await addNew('புஷ் அப்'); await openItem(ta); await t.type(`.item[data-i="${ta}"] [data-s="0"] [data-f="r"]`, '12'); await t.tick(ta, 0);
    const hi = await addNew('पुश अप'); await openItem(hi); await t.type(`.item[data-i="${hi}"] [data-s="0"] [data-f="r"]`, '9'); await t.tick(hi, 0);
    const xs = await addNew('<img src=x onerror=1>'); await openItem(xs); await t.type(`.item[data-i="${xs}"] [data-s="0"] [data-f="r"]`, '3'); await t.tick(xs, 0);
    for (let k = 0; k < 24; k++) await t.click(`.item[data-i="${z}"] .mini-b, .item[data-i="${z}"] [data-act="addset"]`, 20);
    ok(await t.has('.w-bar.solid') && !(await b.js(`return document.documentElement.scrollWidth > innerWidth + 1`)), 'a very long workout still fits the screen');
    await t.click('[data-act="finish"]'); await t.click('#modal [data-ok]', 900); await t.click('#modal .sum .primary');
    await go('#/exercises');
    ok((await b.js(`return ['புஷ் அப்', 'पुश अप'].map((n) => Core.groupsSorted().filter((g) => g.name === n).length).join()`)) === '1,1', 'names in Tamil and Hindi are kept apart');
    await b.js(`[...document.querySelectorAll('#ex-list a')].find((a) => a.textContent.includes('புஷ்')).click(); await new Promise((r) => setTimeout(r, 500));`);
    ok((await t.text('.page-head h1') || '').includes('புஷ்'), 'and their pages open', await t.text('.page-head h1'));
    let bad = 0;
    for (const h of ['#/today', '#/home', '#/exercises', '#/log', '#/day/' + b.today, '#/manage/tidy', '#/manage/review']) { await go(h, 350); bad += await b.js(`return document.querySelectorAll('#app img[src="x"]').length`); }
    ok(!bad, 'a name with HTML in it is shown as text');

    // another device syncs while a sheet is open: the right day is changed, nothing else
    const swap = () => b.js(`await Core.applyBlob(Core.mergeBlob(null));`), days = () => b.js('return Core.S.sessions.map((s) => s.date)');
    const all = await days(), mid = all[all.length - 5];
    await go('#/day/' + mid); await t.click('[data-act="delday"]'); await swap(); await t.click('#modal [data-ok]', 500);
    ok(JSON.stringify(await days()) === JSON.stringify(all.filter((d) => d !== mid)), 'Delete this day deletes that day only, even after a sync', [all.length, (await days()).length]);
    const d2 = all[all.length - 4]; await go('#/day/' + d2); await t.click('[data-act="edit"][data-i="1"]'); await swap();
    await t.type('#ed', 'Leg press 80kgs 15r, 12r'); await t.click('#modal [data-ok]', 500);
    ok(await b.js(`const e = Core.S.byDate.get('${d2}').exercises[1]; return e.name === 'Leg press' && e.sets.length === 2`), 'an edit is saved even after a sync');
    await go('#/day/' + d2); await t.click('[data-act="addex"]'); await t.type('#ed', 'Calf raises 40kgs 20r');
    await b.send('Page.navigate', { url: b.url('index.html#/log') }); await wait(500);
    ok(await b.js(`return document.querySelector('#modal').hidden && !document.querySelector('#app').inert`), 'leaving the page closes an open sheet');

    // storage trouble
    ok(await b.js(`const T = IDBDatabase.prototype.transaction; let n = 0; IDBDatabase.prototype.transaction = function (...a) { if (!n++) throw new DOMException('closed', 'InvalidStateError'); return T.apply(this, a); };
      Core.S.prefs.probe = 7; await Core.savePrefs(); IDBDatabase.prototype.transaction = T; return (await Core.DB.get('prefs')).probe === 7;`), 'saving works after the phone closed the database');
    await b.js(`const put = IDBObjectStore.prototype.put; IDBObjectStore.prototype.put = () => { throw new DOMException('full', 'QuotaExceededError'); }; await Core.savePrefs(); IDBObjectStore.prototype.put = put;`);
    ok(/Could not save/.test(await toast()), 'a full phone is told, not ignored', await toast());

    // files that are not ours
    await go('#/manage/data'); const c0 = (await days()).length;
    for (const j of ['{"v":1,"sessions":[{"date":"oops","exercises":[]}]}', '{"sessions":[{"date":"2026-01-01"}]}', 'hello']) { await t.type('#paste-box', j); await t.click('#paste-go', 300); }
    ok((await days()).length === c0 && /not copied LastSet data/.test(await toast()), 'a broken backup changes nothing', await toast());
    await t.type('#note-text', 'Hack squat 60kgs 12r, 10r, 8f\nசைக்கிள் 20 mins'); await t.click('#note-go', 600);
    ok((await b.js('return location.hash')).startsWith('#/day/'), 'pasted notes become a day');

    // a workout saved by an older version of the app
    await b.js(`localStorage.setItem('iron-log:plan', JSON.stringify({ date: '${b.today}', muscles: ['Arms'], support: true, items: [{ name: 'Hammer curl', muscle: 'Arms', unit: 'db', straps: true, sets: [{ w: 15, r: 12, done: true }, { w: 15, r: 10, done: false }], lastHtml: '' }, { name: 'Cycling', cardio: true, minutes: '', done: false, sets: [] }] }));`);
    await b.send('Page.navigate', { url: 'about:blank' }); await b.send('Page.navigate', { url: b.url('index.html#/today') }); await b.until(`document.querySelector('.wo')`);
    ok(await t.has('.item.is-cur [data-s="1"] .supbtn.on'), 'a workout from an older version opens with its straps', await t.text('.item.is-cur'));
    await openItem(1); await b.js(`document.querySelector('.item[data-i="1"] .chk input').click(); await new Promise((r) => setTimeout(r, 200));`);
    ok(!(await t.plan()).items[1].done, 'cardio needs its minutes', await toast());
    ok(!b.errors.length, 'no errors', b.errors);
  } finally { await b.close(); }

  console.log('\nTraining past midnight');
  const m = await launch({ weeks: 4, today: '2026-12-17', time: '00:20:00', port: 5386, debug: 9386 }); const tm = tools(m);
  try {
    await m.size(390, 844); await m.open('index.html#/today');
    await m.js(`localStorage.setItem('iron-log:plan', JSON.stringify({ date: '2026-12-16', dayType: 'Arms', muscles: ['Arms'], active: true, t0: Date.now() - 50 * 60e3, items: [{ name: 'Hammer curl', muscle: 'Arms', unit: 'db', sets: [{ w: 15, r: 12, done: true }], lastHtml: '' }] }));`);
    await m.send('Page.navigate', { url: 'about:blank' }); await m.send('Page.navigate', { url: m.url('index.html#/today') }); await m.until(`document.querySelector('.wo')`);
    ok(/^(49|50):/.test(await tm.text('#w-clock') || ''), 'the workout clock keeps running', await tm.text('.w-t p'));
    await tm.click('[data-act="finish"]', 900);
    ok(await m.js(`const s = Core.S.byDate.get('2026-12-16'); return !!s && s.mins === 50 && s.exercises.some((e) => /hammer/i.test(e.name))`), 'and it is saved on the day it began', await m.js(`const s = Core.S.byDate.get('2026-12-16'); return s && s.mins`));
    ok(!m.errors.length, 'no errors', m.errors);
  } finally { await m.close(); }

  console.log('\nA phone without 3D graphics');
  const w = await launch({ weeks: 0, port: 5387, debug: 9387, flags: ['--disable-3d-apis'] }); const tw = tools(w);
  try {
    await w.size(390, 844); await w.open('index.html#/welcome/0'); await wait(800);
    ok(await tw.has('.hero-spin svg'), 'the welcome screen shows the drawn body');
    await w.js(`location.hash = '#/welcome/3'; await new Promise((r) => setTimeout(r, 900));`);
    ok((await w.js(`return document.querySelectorAll('.bt-card svg').length`)) === 3, 'the body types too');
    await tw.click('[data-act="wskip"]', 300); await w.until(`document.querySelector('.home .map')`); await wait(600);
    ok((await w.js(`return document.querySelectorAll('.map-fig svg.body-fig').length`)) === 2, 'and the recovery map');
    await w.js(`document.querySelector('.map-fig .m[data-m="Chest"]').dispatchEvent(new MouseEvent('click', { bubbles: true })); await new Promise((r) => setTimeout(r, 300));`);
    ok(await tw.has('.mrow.on[data-m="Chest"]'), 'where tapping a muscle works');
    // and, with nothing bundled, everything can be deleted
    await tw.click('[data-act="startsel"]', 400); await tw.type('.item.is-cur [data-s="0"] [data-f="r"]', '10'); await tw.tick(0, 0); await tw.click('[data-act="finish"]'); await tw.click('#modal [data-ok]', 700); await tw.click('#modal .sum .primary');
    await w.js(`location.hash = '#/manage/data'; await new Promise((r) => setTimeout(r, 500));`); await tw.click('[data-act="erase"]'); await tw.type('#er-confirm', 'delete'); await tw.click('#modal [data-ok]', 500);
    ok((await w.js('return Core.S.sessions.length')) === 0, 'Delete all my workouts empties the app');
    ok(!w.errors.length, 'no errors', w.errors);
  } finally { await w.close(); }
}

/* signing in, backup and sync against a pretend cloud (nothing leaves this computer) */
async function cloud() {
  console.log('\nSigning in and backup (pretend cloud)');
  const b = await launch({ weeks: 0, port: 5388, debug: 9388, cloud: true }); const t = tools(b);
  const jwt = (o) => ['e30', Buffer.from(JSON.stringify(o)).toString('base64url'), 'x'].join('.');
  const session = { access_token: jwt({ sub: 'u1', phone: '919876543210' }), refresh_token: 'r1', expires_in: 3600 };
  const remote = JSON.stringify({ v: 1, sessions: sampleSeed(b.today, 6).sessions, deleted: {}, aliases: {}, names: {}, prefs: {}, metaTime: 5 });
  await b.send('Page.addScriptToEvaluateOnNewDocument', { source: `(() => { if (location.protocol === 'about:') return;
    const real = window.fetch.bind(window), L = localStorage, J = (s, o) => new Response(s === 204 ? null : JSON.stringify(o === undefined ? null : o), { status: s });
    window.fetch = async (u, o = {}) => {
      const url = String((u && u.url) || u), k = url.indexOf('.supabase.co'); if (k < 0) return real(u, o);
      const p = url.slice(k + 12), m = o.method || 'GET', sel = (p.match(/select=([a-z_,]*)/) || [])[1];
      L.setItem('fake:calls', (L.getItem('fake:calls') || '') + m + ' ' + p.split('?')[0] + (sel ? '?' + sel : '') + '\\n');
      if (L.getItem('fake:down')) throw new TypeError('Failed to fetch');
      if (p.startsWith('/auth/v1/otp')) return L.getItem('fake:nophone') ? J(400, { error_code: 'phone_provider_disabled', msg: 'Unsupported phone provider' }) : J(200, {});
      if (p.startsWith('/auth/v1/verify')) return JSON.parse(o.body).token === '123456' ? J(200, ${JSON.stringify(session)}) : J(403, { error_code: 'otp_expired', msg: 'Token has expired or is invalid' });
      if (p.startsWith('/auth/v1/token')) return L.getItem('fake:revoked') ? J(400, { error: 'invalid_grant' }) : J(200, ${JSON.stringify(session)});
      if (p.startsWith('/auth/v1/logout')) return J(204);
      if (p.startsWith('/rest/v1/user_data')) {
        // like the real table: the row's updated_at is what was last saved; a test that edits fake:db by hand plays another phone, so it changes too
        const at = () => { const d = L.getItem('fake:db'); if (d && d !== L.getItem('fake:atdb')) { const n = +(L.getItem('fake:n') || 0) + 1; L.setItem('fake:n', String(n)); L.setItem('fake:at', new Date(Date.now() + n).toISOString()); L.setItem('fake:atdb', d); } return L.getItem('fake:at'); };
        if (m === 'GET') { const d = L.getItem('fake:db'); return J(200, !d ? [] : sel === 'updated_at' ? [{ updated_at: at() }] : [{ data: JSON.parse(d), updated_at: at() }]); }
        const body = JSON.parse(o.body), d = JSON.stringify(body.data); L.setItem('fake:db', d); L.setItem('fake:atdb', d); L.setItem('fake:at', body.updated_at);
        return /representation/.test((o.headers || {}).Prefer || '') ? J(201, [{ updated_at: body.updated_at }]) : J(201);
      }
      if (p.startsWith('/rest/v1/rpc/delete_my_account')) { L.removeItem('fake:db'); return J(204); }
      return J(404, {});
    };
  })();` });
  const load = async (until) => { await b.send('Page.navigate', { url: 'about:blank' }); await b.send('Page.navigate', { url: b.url('index.html#/today') }); return b.until(until, 9000); };
  const leave = (code) => b.js(code).catch(() => { /* the page went away, as it should */ }), signIn = () => t.type('#otp-code', '123456').catch(() => {});
  const msg = () => t.text('#otp-msg'), put = (k, v) => b.js(`localStorage.${v === null ? `removeItem('${k}')` : `setItem('${k}', ${JSON.stringify(v)})`}`), db = () => b.js(`return JSON.parse(localStorage.getItem('fake:db') || 'null')`);
  try {
    await b.size(390, 844); await b.send('Page.navigate', { url: b.url('index.html') }); await b.until(`document.querySelector('.auth')`);
    await b.js(`sessionStorage.setItem('lastset:intro', '1')`); await load(`document.querySelector('#otp-num')`);
    const first = await b.js(`const y = (s) => document.querySelector(s).getBoundingClientRect().top; return y('#otp-phone') < y('.or') && y('.or') < y('#go-google');`);
    ok(first, 'mobile number first, then or, then Google');
    // a link with someone's sign-in in it (sent in a chat, or passed to the Android app) must not sign this phone in
    const link = (sub) => b.url('index.html#access_token=' + jwt({ sub, phone: '910000000000' }) + '&refresh_token=r9&expires_in=3600');
    await b.send('Page.navigate', { url: link('intruder') }); await b.until(`document.querySelector('#otp-num')`, 9000);
    ok(!(await b.js(`return localStorage.getItem('lastset:auth')`)) && /#\/today$/.test(await b.js('return location.hash')), 'a sign-in link this phone did not ask for is ignored, and wiped from the address');
    const send = async (v) => { await t.type('#otp-phone', v); await t.click('#otp-send', 350); };
    await send(''); ok(/10-digit/.test(await msg()), 'an empty number is explained', await msg());
    await send('12345'); ok(/10-digit/.test(await msg()), 'a short number too');
    await put('fake:nophone', '1'); await send('98765 43210'); ok(/not switched on/.test(await msg()), 'says so when texting is not set up yet', await msg());
    await put('fake:nophone', null); await put('fake:down', '1'); await send('9876543210'); ok(/No connection/.test(await msg()), 'says so without internet', await msg());
    await put('fake:down', null); await put('fake:db', remote); await send('09876543210');
    ok(/\+91 98765 43210/.test(await t.text('.auth-tag')), 'then asks for the code', await t.text('.auth-tag'));
    await t.type('#otp-code', '111111'); await wait(400); ok(/wrong or has expired/.test(await msg()), 'a wrong code is explained', await msg());
    await signIn(); ok(await b.until(`document.querySelector('.home .next2')`, 9000), 'the right code signs in and brings the workouts back');
    const far = JSON.parse(remote).sessions.length;
    ok((await b.js('return Core.S.sessions.length')) === far, 'all of them', [far, await b.js('return Core.S.sessions.length')]);
    await t.click('[data-act="usepred"]', 500); await t.tick(0, 0); await t.click('[data-act="finish"]'); await t.click('#modal [data-ok]', 600); await t.click('#modal .sum .primary');
    ok(await b.until(`JSON.parse(localStorage.getItem('fake:db')).sessions.some((s) => s.date === '${b.today}')`, 6000), 'a new workout is backed up within seconds');
    // the other phone: a newer edit and a deletion there, a newer edit here
    const d = await db(), [a, c] = [d.sessions[2].date, d.sessions[3].date], later = await b.js('return Date.now() + 60000');
    d.sessions[2].label = 'From the other phone'; d.sessions[2].mtime = later; d.sessions = d.sessions.filter((s) => s.date !== c); d.deleted[c] = later;
    await put('fake:db', JSON.stringify(d)); await b.js(`window.Cloud.sync(); await new Promise((r) => setTimeout(r, 700));`);
    ok(await b.js(`return Core.S.byDate.get('${a}').label === 'From the other phone' && !Core.S.byDate.get('${c}')`), 'changes from another phone arrive, deletions too');
    // the whole backup only travels when it has to: with nothing new, a sync just asks when the cloud copy last changed
    await put('fake:calls', ''); await b.js(`await window.Cloud.sync(); await window.Cloud.sync();`);
    let calls = await b.js(`return localStorage.getItem('fake:calls')`);
    ok(calls === 'GET /rest/v1/user_data?updated_at\nGET /rest/v1/user_data?updated_at\n', 'with nothing new on either side, a sync downloads and sends nothing', calls);
    await put('fake:calls', ''); await b.js(`Core.S.prefs.smokeMark = 7; await window.Cloud.sync();`);
    calls = await b.js(`return localStorage.getItem('fake:calls')`);
    ok(/POST \/rest\/v1\/user_data/.test(calls) && !/\?data/.test(calls) && (await db()).prefs.smokeMark === 7, 'a change made here is sent without downloading the backup first', calls);
    // a doctored cloud copy: markup in the fields the screens show as they are
    const e = await db(), x = e.sessions[1], evil = '<img src=x id=pwn>';
    x.mtime = later + 1000; x.mins = '<b id=pwn2>9</b>'; x.exercises[0].unit = evil; x.exercises[0].sets.forEach((q) => { q.sup = ['straps', evil]; q.u = evil; });
    e.sessions.push({ date: '<img id=pwn3>', exercises: [], mtime: later }); e.prefs = Object.assign({}, e.prefs, { profile: { done: 1, age: '<b id=pwn4>', days: '<b id=pwn5>', wUnit: evil } }); e.metaTime = later;
    await put('fake:db', JSON.stringify(e)); await b.js(`window.Cloud.sync(); await new Promise((r) => setTimeout(r, 700));`);
    for (const h of ['#/day/' + x.date, '#/log', '#/exercises', '#/manage', '#/today']) await b.js(`location.hash = '${h}'; await new Promise((r) => setTimeout(r, 350));`);
    ok(!(await b.js(`return !!document.querySelector('#pwn, #pwn2, #pwn3, #pwn4, #pwn5')`)) && !(await b.js(`return Core.S.sessions.some((q) => !/^\\d{4}-\\d{2}-\\d{2}$/.test(q.date))`)), 'markup slipped into the cloud copy never reaches the screen');
    ok(await b.js(`return Core.S.byDate.get('${x.date}').exercises[0].sets.every((q) => (q.sup || []).every((k) => k === 'straps'))`), 'and only real straps and wraps are kept');
    await b.js(`location.hash = '#/manage'; await new Promise((r) => setTimeout(r, 500));`);
    ok(/Backed up/.test(await t.text('#acct-status')) && /\+919876543210/.test(await t.text('.acct-row')), 'the account page shows the number and the backup', [await t.text('#acct-status'), await t.text('.acct-row')]);
    await b.js(`location.hash = '#/manage/data'; await new Promise((r) => setTimeout(r, 400));`);
    ok(!/Nothing is uploaded/.test(await t.text('#app')), 'the data page does not claim nothing is uploaded');
    await put('fake:down', '1'); await b.js(`await Core.savePrefs(); await new Promise((r) => setTimeout(r, 2200)); location.hash = '#/manage/account'; await new Promise((r) => setTimeout(r, 400));`);
    ok(/will retry|Offline/.test(await t.text('#acct-status')), 'a failed backup says it will retry', await t.text('#acct-status'));
    await put('fake:down', null); await b.js(`document.querySelector('#acct-sync').click(); await new Promise((r) => setTimeout(r, 700));`);
    await t.click('#acct-out'); await leave(`document.querySelector('#modal [data-ok]').click();`);
    ok(await b.until(`document.querySelector('.auth')`, 8000), 'Sign out returns to the sign-in screen');
    ok(!(await b.js(`return (await indexedDB.databases()).some((x) => x.name.startsWith('lastset-'))`)) && !!(await db()), 'and leaves nothing on the phone, while the backup stays');
    // sign in again: everything comes back; then the sign-in is revoked elsewhere
    await load(`document.querySelector('#otp-num')`); await send('9876543210'); await signIn(); await b.until(`document.querySelector('.home .next2, .home .logged')`, 9000);
    ok((await b.js('return Core.S.sessions.length')) === far, 'signing in again brings everything back', await b.js('return Core.S.sessions.length'));
    await b.js(`const a = JSON.parse(localStorage.getItem('lastset:auth')); a.exp = 1; localStorage.setItem('lastset:auth', JSON.stringify(a)); localStorage.setItem('fake:revoked', '1');`);
    ok(await load(`document.querySelector('.auth')`), 'a sign-in that was ended elsewhere asks to sign in again');
    await put('fake:revoked', null); await load(`document.querySelector('#otp-num')`); await send('9876543210'); await signIn(); await b.until(`document.querySelector('.home')`, 9000); await wait(800);
    await b.js(`location.hash = '#/manage/account'; await new Promise((r) => setTimeout(r, 500));`); await t.click('#acct-del'); await t.type('#del-confirm', 'DELETE'); await leave(`document.querySelector('#modal [data-ok]').click();`);
    ok(await b.until(`document.querySelector('.auth')`, 8000) && !(await db()), 'Delete my account erases the backup too');
    // Google sends the person back with the sign-in in the address: it counts when this phone asked for it a moment ago
    await put('lastset:google-asked', String(Date.now())); await b.send('Page.navigate', { url: link('u1') });
    ok(await b.until(`document.querySelector('.home, .wel')`, 9000) && /"id":"u1"/.test(await b.js(`return localStorage.getItem('lastset:auth')`)), 'coming back from Google signs in');
    await put('lastset:google-asked', String(Date.now())); await b.send('Page.navigate', { url: link('intruder') }); await wait(1500);
    ok(/"id":"u1"/.test(await b.js(`return localStorage.getItem('lastset:auth')`)), 'and a second link never replaces the person signed in');
    const errs = b.errors.filter((e) => !/Failed to load resource|LastSet sign-in/.test(e)); ok(!errs.length, 'no errors', errs);
  } finally { await b.close(); }
}

async function launchAnimation() {
  console.log('\nThe launch animation');
  const result = (b) => b.js(`return document.documentElement.getAttribute('data-intro') || ''`);
  const ended = async (b, ms = 9000) => { // finished, and the cover gone (it fades for 0.3 s when cut short)
    const r = await b.until(`/^(done|cut|late|slow|failed|skipped|hidden|no logo|error|lost|turned)/.test(document.documentElement.getAttribute('data-intro') || '')`, ms);
    await b.until(`!document.getElementById('intro')`, 1500); return r;
  };
  const replay = async (b) => { await b.js(`sessionStorage.setItem('lastset:intro', 'again')`); await b.send('Page.reload', {}); }; // what Watch it does
  const tap = (b) => b.js(`const e = document.getElementById('intro'); if (e) e.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));`);
  // the element is really there to press: nothing covers it any more
  const usable = (b, sel) => b.js(`const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return false; const r = e.getBoundingClientRect(); const at = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !document.getElementById('intro') && !!at && (at === e || e.contains(at));`);
  const chip = (b) => b.js(`const c = document.createElement('canvas').getContext('webgl2'), d = c && c.getExtension('WEBGL_debug_renderer_info'); return d ? c.getParameter(d.UNMASKED_RENDERER_WEBGL) : '';`);
  const smooth = async (b, what) => { // a real graphics chip: to the end, at least 40 pictures a second; drawn in software: smoothly or not at all
    const r = await result(b), soft = /SwiftShader|llvmpipe|Basic Render/i.test(await chip(b)), frames = +((r.match(/(\d+)f/) || [])[1] || 0);
    if (soft) ok(/^(done|slow)/.test(r), what + ' (no graphics chip here: smoothly or not at all)', r);
    else ok(/^done/.test(r) && frames >= 90, what, r);
  };

  // signed out: the press lands on the sign-in screen's logo
  const g = await launch({ weeks: 0, port: 5389, debug: 9389, cloud: true, gpu: true }); const tg = tools(g);
  try {
    await g.motion(true); await g.size(390, 844, 2, true);
    await g.send('Page.navigate', { url: g.url('index.html') });
    ok(await g.until(`document.getElementById('intro') || /^(done|late)/.test(document.documentElement.getAttribute('data-intro') || '')`, 3000), 'a fresh start shows the opening');
    await ended(g);
    ok(await usable(g, '#otp-phone'), 'then the sign-in screen is there to use', await result(g));
    await replay(g); await ended(g);
    await smooth(g, 'it plays to the end, smoothly');
    ok(await usable(g, '#otp-phone') && await usable(g, '.auth-logo'), 'and hands over to the sign-in screen, on its logo');
    await replay(g); await g.until(`document.documentElement.getAttribute('data-intro') === 'wait'`, 3000); await tap(g); await wait(500);
    ok((await result(g)).startsWith('skipped') && !(await tg.has('#intro')), 'a tap while it loads skips it', await result(g));
    await replay(g); await g.until(`window.LastSetIntro && window.LastSetIntro.state === 'play'`, 4000); await wait(500); await tap(g); await wait(500);
    ok((await result(g)).startsWith('skipped') && await usable(g, '#otp-phone'), 'a tap while it plays skips it', await result(g));
    // a finger tap that skips it must not also press the button under it (here: Send code, which would complain)
    await g.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
    await replay(g); await g.until(`window.LastSetIntro && window.LastSetIntro.state === 'play'`, 4000); await wait(300);
    const at = await g.js(`const r = document.querySelector('#otp-send').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 };`);
    await g.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [at] }); await wait(60); await g.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await wait(700);
    ok((await result(g)).startsWith('skipped') && !(await tg.text('#otp-msg')), 'a finger tap skips it without pressing the button underneath', [await result(g), await tg.text('#otp-msg')]);
    await g.send('Emulation.setTouchEmulationEnabled', { enabled: false });
    await g.send('Page.reload', {}); await g.until(`document.querySelector('.auth')`, 6000);
    ok((await result(g)) === 'seen' && !(await tg.has('#intro')), 'a reload does not play it again', await result(g));
    await g.motion(false); await g.js(`sessionStorage.removeItem('lastset:intro')`); await g.send('Page.reload', {}); await g.until(`document.querySelector('.auth')`, 6000);
    ok((await result(g)) === 'calm' && !(await tg.has('#intro')), 'with reduce motion on, it does not play', await result(g));
    await replay(g); await ended(g);
    ok(!/^(calm|seen|off)$/.test(await result(g)) && await usable(g, '#otp-phone'), 'but Watch it still plays it', await result(g));
    await g.motion(true);
    await g.js(`localStorage.setItem('lastset:launch', 'off'); sessionStorage.removeItem('lastset:intro')`); await g.send('Page.reload', {}); await g.until(`document.querySelector('.auth')`, 6000);
    ok((await result(g)) === 'off' && !(await tg.has('#intro')), 'switched off, it does not play', await result(g));
    const errs = g.errors.filter((e) => !/Failed to load resource|LastSet sign-in/.test(e)); ok(!errs.length, 'no errors', errs);
  } finally { await g.close(); }

  // signed in (sign-in off, 20 weeks of workouts): the switch in Settings, and the press lands on the logo at the top
  const h = await launch({ weeks: 20, port: 5390, debug: 9390, gpu: true }); const th = tools(h);
  try {
    await h.motion(true); await h.size(390, 844, 2, true); await h.open('index.html#/manage');
    ok(await th.has('#set-launch:checked') && await th.has('#set-launch-see'), 'Settings has the switch, on, and Watch it');
    await th.click('#set-launch'); ok((await h.js(`return localStorage.getItem('lastset:launch')`)) === 'off', 'the switch turns it off on this phone');
    await th.click('#set-launch'); ok((await h.js(`return localStorage.getItem('lastset:launch')`)) === 'on', 'and on again');
    await h.js(`document.querySelector('#set-launch-see').click()`); await wait(300); await ended(h);
    ok(/^(done|late|slow)/.test(await result(h)) && await usable(h, '#set-launch'), 'Watch it plays it and comes back to Settings', await result(h));
    await h.js(`location.hash = '#/today'`); await h.until(`document.querySelector('#mq3d.ready')`, 9000);
    await replay(h); await ended(h);
    await smooth(h, 'on Today it plays to the end, smoothly, with the 3D map being built underneath');
    ok(await usable(h, '.top .brand') && !!(await th.has('#mq3d.ready')), 'and lands on the logo at the top, with the recovery map ready', await result(h));
    const errs = h.errors.filter((e) => !/Failed to load resource/.test(e)); ok(!errs.length, 'no errors', errs);
  } finally { await h.close(); }

  // a brand new person: the first questions have no logo to land on, so it fades instead
  const n = await launch({ weeks: 0, port: 5391, debug: 9391, gpu: true });
  try {
    await n.motion(true); await n.size(390, 844, 2, true); await n.send('Page.navigate', { url: n.url('index.html') }); await ended(n);
    ok(/^(no logo|late|slow)/.test(await result(n)) && await usable(n, '[data-act="wskip"]'), 'on the first questions it fades away, and they are there to use', await result(n));
  } finally { await n.close(); }

  // a phone without 3D graphics: no animation, the cover goes, nothing breaks
  const x = await launch({ weeks: 0, port: 5392, debug: 9392, cloud: true, flags: ['--disable-3d-apis'] });
  try {
    await x.motion(true); await x.size(390, 844, 2, true); await x.send('Page.navigate', { url: x.url('index.html') }); await ended(x, 6000);
    ok(/^(failed|cut|late)/.test(await result(x)) && await usable(x, '#otp-phone'), 'without 3D graphics the cover simply goes', await result(x));
    const errs = x.errors.filter((e) => !/Failed to load resource|WebGL|LastSet sign-in/.test(e)); ok(!errs.length, 'no errors', errs);
  } finally { await x.close(); }
}

async function diet() {
  console.log('\nDiet');
  const b = await launch({ weeks: 2, port: 5397, debug: 9397 }); const t = tools(b);
  const run = (code) => b.js(code), food = (d) => b.js(`return (Core.S.food['${d}'] || { items: [] }).items`);
  try {
    await b.size(390, 844); await b.open('index.html#/today');
    const today = await run('return Core.todayISO()'), yday = await run(`return Core.addDays('${today}', -1)`);
    ok(await t.has('.d-card a[href="#/diet"]'), 'Today has a food card that opens Diet');
    // yesterday's food, to copy
    await run(`await Core.saveDay('food', '${yday}', { items: [{ id: 'y1', food: 'usda:173904', meal: 'breakfast', name: 'Oats, dry', qty: 80, unit: 'g', g: 80, kcal: 303.2, p: 10.6, c: 54.2, f: 5.2 }] });`);
    await run(`location.hash = '#/diet'; await new Promise((r) => setTimeout(r, 400));`);
    ok(await t.has('.diet [data-act="target"]') && /Set my target/i.test(await t.text('.d-sum')), 'Diet asks for a target first');
    await t.click('.diet [data-act="copy"]', 400);
    ok((await food(today)).length === 1 && (await food(today))[0].name === 'Oats, dry', "Copy yesterday's food copies it to today");
    // the target: a 28-year-old man, 75 kg, 175 cm, building muscle at 0.25 kg a week
    await t.click('.diet [data-act="target"]', 300);
    await t.click('#modal [data-ok]', 200);
    ok(/male or female/.test(await t.text('#dt-msg')), 'the target form says what is missing');
    await run(`const m = document.querySelector('#modal'); m.querySelector('[data-seg="sex"] [data-v="m"]').click(); m.querySelector('#dt-age').value = '28'; m.querySelector('#dt-kg').value = '75'; m.querySelector('#dt-cm').value = '175'; m.querySelector('[data-seg="goal"] [data-v="gain"]').click(); m.querySelector('[data-ok]').click(); await new Promise((r) => setTimeout(r, 400));`);
    const tg = await run('return Diet.target()'), pf = await run('return Core.S.prefs.profile'), act = await run(`return Diet.activity(${pf.days == null ? 'null' : pf.days}, ${pf.minutes || 'null'})`);
    const want = Math.round(((10 * 75 + 6.25 * 175 - 5 * 28 + 5) * act + 275) / 10) * 10;
    ok(tg.kcal === want && tg.protein === 135 && tg.fat === Math.round((want * 0.27) / 9), 'the target is Mifflin-St Jeor times the training level, plus a little to gain, and 1.8 g protein a kg', [tg, want]);
    // add three large eggs to breakfast from the food list
    await t.click('.diet [data-act="add"][data-meal="breakfast"]', 200);
    ok(await b.until(`document.querySelectorAll('#d-res .d-food').length > 20`, 8000), 'the food list loads, with common foods first');
    await t.type('#d-q', 'egg'); await wait(300);
    await run(`[...document.querySelectorAll('#d-res .d-food')].find((x) => x.querySelector('b').textContent === 'Egg, whole').click(); await new Promise((r) => setTimeout(r, 200));`);
    ok(/1 large \(50 g\)/.test(await run(`const s = document.querySelector('#d-unit'); return s.options[s.selectedIndex].text`)), 'a food starts in its usual portion');
    await t.type('#d-qty', '3'); await t.click('#modal [data-ok]', 300);
    const egg = (await food(today)).find((x) => x.name === 'Egg, whole');
    ok(egg && egg.g === 150 && Math.abs(egg.kcal - 214.5) < 0.2 && Math.abs(egg.p - 18.9) < 0.2, '3 large eggs are 150 g, 215 kcal, 18.9 g protein', egg);
    // a food of your own, per serving
    await t.click('.diet [data-act="add"][data-meal="lunch"]', 300); await t.click('#modal [data-new]', 200);
    await run(`const s = (id, v) => { document.querySelector('#modal ' + id).value = v; }; s('#of-name', 'Roti'); s('#of-serv', '1 roti'); s('#of-g', '40'); s('#of-kcal', '120'); s('#of-p', '3.5'); s('#of-c', '18'); s('#of-f', '3.7'); document.querySelector('#modal [data-ok]').click(); await new Promise((r) => setTimeout(r, 300));`);
    await t.type('#d-qty', '2'); await t.click('#modal [data-ok]', 300);
    const roti = (await food(today)).find((x) => x.name === 'Roti');
    ok(roti && roti.kcal === 240 && roti.g === 80 && (await run('return Core.S.prefs.foods.length')) === 1, 'your own food is saved and logged per serving', roti);
    const left = want - Math.round((await food(today)).reduce((a, x) => a + x.kcal, 0));
    ok((await t.text('.d-ring-n b')).replace(/,/g, '') === String(left) && /2 roti · 80 g/.test(await t.text('.d-meal[aria-label="Lunch"]')), 'the screen shows what is left and each food in its meal', [await t.text('.d-ring-n b'), left]);
    // remove, then Undo
    await run(`document.querySelector('.d-meal[aria-label="Lunch"] .d-item').click(); await new Promise((r) => setTimeout(r, 300));`);
    await t.click('#modal [data-del]', 300);
    ok(!(await food(today)).some((x) => x.name === 'Roti'), 'a food can be removed');
    await t.toastAct(); await wait(300);
    ok((await food(today)).some((x) => x.name === 'Roti'), 'and Undo brings it back');
    // two phones: the newer edit of a day wins; markup from a doctored copy never reaches the screen
    const merged = await run(`const later = Date.now() + 60000, old = 5; const cloud = Object.assign(Core.clone(Core.snapshot()), { food: { '${yday}': { items: [{ id: 'z', meal: 'nope', name: '<img src=x id=pwn6>', qty: 1, unit: 'g', kcal: '50', p: 1, c: 1, f: 1 }], mtime: later }, '${today}': { items: [], mtime: old } } });
      const m = Core.mergeBlob(cloud); await Core.applyBlob(m); return { y: m.food['${yday}'].items, t: m.food['${today}'].items.length };`);
    ok(merged.y.length === 1 && merged.y[0].meal === 'snacks' && merged.y[0].kcal === 50 && merged.t >= 3, 'a newer day from another phone wins, an older one does not; its fields are checked', merged);
    await run(`location.hash = '#/diet/${yday}'; await new Promise((r) => setTimeout(r, 400));`);
    ok(!(await t.has('#pwn6')) && /<img/.test(await t.text('.d-meal[aria-label="Snacks"]')), 'a food name with markup shows as text');

    // Body: measurements over time, the newest weight goes into the profile, photos stay on this phone
    await run(`location.hash = '#/home'; await new Promise((r) => setTimeout(r, 400));`);
    ok(await t.has('a.b-card[href="#/measure"]'), 'Progress has a Body card');
    const log = (d, kg, waist) => run(`document.querySelector('[data-act="log"]').click(); await new Promise((r) => setTimeout(r, 250));
      const dt = document.querySelector('#b-date'); if (dt.value !== '${d}') { dt.value = '${d}'; dt.dispatchEvent(new Event('change', { bubbles: true })); await new Promise((r) => setTimeout(r, 250)); }
      const m = document.querySelector('#modal'); m.querySelector('#b-kg').value = '${kg}'; m.querySelector('#b-waist').value = '${waist}'; m.querySelector('[data-ok]').click(); await new Promise((r) => setTimeout(r, 350));`);
    await run(`location.hash = '#/measure'; await new Promise((r) => setTimeout(r, 400));`);
    await log(await run(`return Core.addDays('${today}', -30)`), '77.2', '86'); await log(today, '75.1', '83.5');
    ok((await run('return Core.S.prefs.profile.kg')) === 75.1 && (await run('return Diet.target().protein')) === 135, 'the newest body weight becomes your weight, and the diet target follows it');
    ok(/75\.1 kg/.test(await t.text('.b-tile[data-f="kg"]')) && /-2\.1/.test(await t.text('.b-tile[data-f="kg"]')) && await t.has('#b-chart svg'), 'Body shows the latest numbers, the change and a chart');
    await run(`document.querySelector('[data-act="log"]').click(); await new Promise((r) => setTimeout(r, 250)); document.querySelector('#b-kg').value = '7'; document.querySelector('#modal [data-ok]').click(); await new Promise((r) => setTimeout(r, 200));`);
    ok(/body weight/i.test(await t.text('#b-msg')), 'a weight that cannot be right is questioned'); await run(`document.querySelector('#modal [data-x]').click();`);
    // a photo from the camera, made smaller, kept on this phone
    await run(`const c = document.createElement('canvas'); c.width = 3000; c.height = 4000; c.getContext('2d').fillRect(0, 0, 3000, 4000);
      const f = new File([await new Promise((r) => c.toBlob(r, 'image/png'))], 'p.png', { type: 'image/png' }), dt = new DataTransfer(); dt.items.add(f);
      const inp = document.querySelector('#b-file'); inp.files = dt.files; inp.dispatchEvent(new Event('change', { bubbles: true })); await new Promise((r) => setTimeout(r, 1500));`);
    ok(await b.until(`document.querySelector('.b-photo img') && document.querySelector('.b-photo img').naturalWidth === 960`, 4000), 'a progress photo is saved on the phone, at most 1280 px');
    ok(!/b-photo|blob|photo/i.test(JSON.stringify(await run('return Object.keys(Core.snapshot())'))), 'photos are not part of the backup');
    await run(`await Core.DB.wipe(); await new Promise((r) => setTimeout(r, 300));`);
    ok(!(await run(`return (await indexedDB.databases()).some((x) => /-photos$/.test(x.name))`)), 'signing out removes the photos too');
    const errs = b.errors.filter((e) => !/Failed to load resource/.test(e)); ok(!errs.length, 'no errors', errs);
  } finally { await b.close(); }
}

async function extras() {
  console.log('\nRPE, drop sets, supersets, rest per exercise, plates and routines');
  const b = await launch({ weeks: 20, port: 5398, debug: 9398 }); const t = tools(b);
  const run = (code) => b.js(code), plan = () => b.js(`return JSON.parse(localStorage.getItem('iron-log:plan'))`);
  const tap = (sel, ms = 300) => run(`document.querySelector(${JSON.stringify(sel)}).click(); await new Promise((r) => setTimeout(r, ${ms}));`);
  try {
    await b.size(390, 844); await b.open('index.html#/today');
    await tap('[data-act="usepred"]', 600);
    // RPE and drop set on the first set
    await run(`const s = document.querySelector('.item.is-cur select[data-f="rpe"]'); s.value = '8'; s.dispatchEvent(new Event('change', { bubbles: true })); await new Promise((r) => setTimeout(r, 300));`);
    await tap('.item.is-cur [data-act="sdrop"]');
    let p = await plan();
    ok(p.items[0].sets[0].rpe === 8 && p.items[0].sets[0].drop === true, 'a set can have an RPE and be a drop set', p.items[0].sets[0]);
    // the rest for this exercise
    await tap('.item.is-cur [data-act="rest"]'); await tap('#modal .rest-grid [data-v="120"]');
    const key = await run(`return Core.keyOf(${JSON.stringify(p.items[0].name)})`);
    ok((await run(`return Core.S.prefs.rest[${JSON.stringify(key)}]`)) === 120 && /Rest 2 min/.test(await t.text('.item.is-cur [data-act="rest"]')), 'each exercise can have its own rest');
    await run(`const c = document.querySelector('.item.is-cur [data-s="0"] input[data-f="done"]'); c.click(); await new Promise((r) => setTimeout(r, 400));`);
    ok(/aim for 2:00/.test(await t.text('#rb-label')), 'ticking a set starts the rest for that exercise', await t.text('#rb-label'));
    // a superset: the second exercise with the third; after a set of the first of them comes the partner, not a rest
    await run(`document.querySelector('.item[data-i="1"] [data-act="itemmenu"]').click(); await new Promise((r) => setTimeout(r, 250)); document.querySelector('#modal [data-m="ss"]').click(); await new Promise((r) => setTimeout(r, 300));`);
    p = await plan();
    ok(p.items[1].ss === 'A' && p.items[2].ss === 'A' && await t.has('.item[data-i="1"].in-ss'), 'two exercises can be a superset', [p.items[1].ss, p.items[2].ss]);
    await run(`localStorage.setItem('lastset:rest', JSON.stringify({ run: false, t0: Date.now(), acc: 0, goal: 0 }));`);
    await tap('.item[data-i="1"] [data-act="openitem"]', 300);
    await run(`document.querySelector('.item[data-i="1"] [data-s="0"] input[data-f="done"]').click(); await new Promise((r) => setTimeout(r, 400));`);
    ok(/Superset: now/.test(await t.text('#toast')), 'after a set of the first, it says the partner is next instead of resting', await t.text('#toast'));
    // plates for a barbell set
    await tap('[data-act="addx"]', 300); await t.type('#add-q', 'Barbell bench press'); await wait(300);
    await run(`[...document.querySelectorAll('#add-list .add-row')].find((x) => /bench press/i.test(x.textContent)).click(); await new Promise((r) => setTimeout(r, 300)); document.querySelector('#modal [data-x]').click(); await new Promise((r) => setTimeout(r, 300));`);
    p = await plan(); const bi = p.items.length - 1;
    await run(`const it = document.querySelector('.item[data-i="${bi}"]'); if (it.querySelector('[data-act="openitem"]')) { it.querySelector('[data-act="openitem"]').click(); await new Promise((r) => setTimeout(r, 300)); }
      const u = document.querySelector('.item[data-i="${bi}"] select[data-f="unit"]'); u.value = 'bb'; u.dispatchEvent(new Event('change', { bubbles: true })); await new Promise((r) => setTimeout(r, 300));
      const w = document.querySelector('.item[data-i="${bi}"] [data-s="0"] input[data-f="w"]'); w.value = '82.5'; w.dispatchEvent(new Event('input', { bubbles: true }));
      const row = document.querySelector('.item[data-i="${bi}"] [data-s="0"] [data-act="openrow"]'); if (!document.querySelector('.item[data-i="${bi}"] [data-s="0"] [data-act="plates"]')) { row.click(); await new Promise((r) => setTimeout(r, 300)); }`);
    await tap(`.item[data-i="${bi}"] [data-s="0"] [data-act="plates"]`);
    ok(/Each side: 25 \+ 5 \+ 1\.25 kg/.test(await t.text('#modal')), 'the plate calculator: 82.5 kg is 25 + 5 + 1.25 on each side of a 20 kg bar', await t.text('#pl-out'));
    await tap('#pl-bar [data-v="15"]', 200);
    ok(/Each side: 25 \+ 5 \+ 2\.5 \+ 1\.25 kg/.test(await t.text('#pl-out')) && (await run('return Core.S.prefs.bar')) === 15, 'and with a 15 kg bar, which it remembers', await t.text('#pl-out'));
    await tap('#modal [data-x]');
    // save as a routine, in a new folder
    await tap('[data-act="saveroutine"]');
    await run(`const m = document.querySelector('#modal'); m.querySelector('#rs-name').value = 'Push A'; const f = m.querySelector('#rs-folder'); f.value = '__new'; f.dispatchEvent(new Event('change')); m.querySelector('#rs-new').value = 'PPL'; m.querySelector('[data-ok]').click(); await new Promise((r) => setTimeout(r, 400));`);
    const rt = await run('return Core.S.prefs.routines');
    ok(rt.length === 1 && rt[0].name === 'Push A' && rt[0].folder === 'PPL' && rt[0].items.length === p.items.length && rt[0].items[1].ss === 'A' && rt[0].items[0].sets === 4, 'a workout can be saved as a routine, in a folder', rt);
    // finish: RPE, drop sets and supersets are kept
    await run(`document.querySelector('[data-act="finish"]').click(); await new Promise((r) => setTimeout(r, 300)); const ok = document.querySelector('#modal [data-ok]'); if (ok) ok.click(); await new Promise((r) => setTimeout(r, 700)); const x = document.querySelector('#modal [data-x]'); if (x) x.click();`);
    const day = await run(`return Core.S.byDate.get(Core.todayISO())`);
    const e0 = day && day.exercises.find((e) => e.sets.some((s) => s.rpe));
    ok(e0 && e0.sets[0].rpe === 8 && e0.sets[0].drop === true && day.exercises.some((e) => e.ss === 'A'), 'the saved workout keeps RPE, drop sets and the superset', day && day.exercises.map((e) => [e.name, e.ss, e.sets[0]]));
    ok(/@8/.test(await run(`return Core.fmtSets(${JSON.stringify(e0 ? e0.sets : [])})`)) && /drop set/.test(await run(`return Core.fmtSets(${JSON.stringify(e0 ? e0.sets : [])})`)), 'and the log shows them');
    // start the routine again from Today
    await run(`location.hash = '#/today'; await new Promise((r) => setTimeout(r, 500));`);
    ok(/routine \(1\)/.test(await t.text('[data-act="routines"]')), 'Today offers the routines');
    await tap('[data-act="routines"]');
    ok(/PPL/.test(await t.text('#modal')) && /Push A/.test(await t.text('#modal')), 'they are listed by folder');
    await tap('#modal [data-start]', 600);
    p = await plan();
    ok(p.items.length === rt[0].items.length && p.items[0].sets.length === 4 && p.items[1].ss === 'A' && p.dayType === 'Push A', 'starting a routine brings its exercises, sets and supersets', [p.items.length, p.dayType]);
    // rename, delete and Undo
    await run(`localStorage.removeItem('iron-log:plan');`);
    await run(`window.Routines.open({ start: () => {} }); await new Promise((r) => setTimeout(r, 200)); document.querySelector('#modal [data-menu]').click(); await new Promise((r) => setTimeout(r, 200)); document.querySelector('#modal [data-m="del"]').click(); await new Promise((r) => setTimeout(r, 300));`);
    ok((await run('return Core.S.prefs.routines.length')) === 0, 'a routine can be deleted');
    await t.toastAct(); await wait(300);
    ok((await run('return Core.S.prefs.routines.length')) === 1, 'and Undo brings it back');
    // a doctored cloud copy: impossible RPE, a bad superset letter, a broken routine
    const c = await run(`return Core.cleanBlob({ sessions: [{ date: '2026-01-02', exercises: [{ name: 'X', ss: '<b>', sets: [{ w: 1, r: 1, rpe: 42, drop: 'yes' }] }] }], prefs: { rest: { a: 5, b: 90 }, bar: 999, routines: [{ name: '', items: [] }, { name: 'Ok', items: [{ name: 'Squat', sets: 99 }] }] } })`);
    ok(!('ss' in c.sessions[0].exercises[0]) && !('rpe' in c.sessions[0].exercises[0].sets[0]) && !('drop' in c.sessions[0].exercises[0].sets[0]) && JSON.stringify(c.prefs.rest) === '{"b":90}' && !('bar' in c.prefs) && c.prefs.routines.length === 1 && c.prefs.routines[0].items[0].sets === 3, 'values from outside are checked', c.prefs);
    const errs = b.errors.filter((e) => !/Failed to load resource/.test(e)); ok(!errs.length, 'no errors', errs);
  } finally { await b.close(); }
}

const which = process.argv[2];
for (const [n, f] of [['new', newPerson], ['regular', regular], ['edges', edges], ['cloud', cloud], ['offline', offline], ['diet', diet], ['extras', extras], ['launch', launchAnimation]]) if (!which || which === n) { await f(); await wait(500); }
console.log(`\n${pass} checks passed, ${fails.length} failed`);
if (fails.length) { fails.forEach((f) => console.log(' -', f)); process.exit(1); }

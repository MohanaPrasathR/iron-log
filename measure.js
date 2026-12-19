/* LastSet body: measurements over time and progress photos.
   - Measurements: one record a day in Core.S.body (backed up and synced like workouts): body weight, body fat, waist,
     chest, arm, thigh, hips, neck. Kept in kg and cm, shown in your units (lb and inches when your profile uses them).
     A new body weight also goes into your profile, so the diet target follows it.
   - Photos: kept only on this phone, in their own small database (never uploaded, gone when you sign out), made smaller
     first so a year of them fits easily. */
(function () {
  'use strict';
  const C = window.Core;
  const { S, esc } = C;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const ui = () => window.LastSetUI;
  const KG_LB = 2.20462, CM_IN = 2.54;
  const FIELDS = [['kg', 'Body weight', 'w'], ['fat', 'Body fat', '%'], ['waist', 'Waist', 'l'], ['chest', 'Chest', 'l'], ['arm', 'Arm', 'l'], ['thigh', 'Thigh', 'l'], ['hips', 'Hips', 'l'], ['neck', 'Neck', 'l']];
  const r1 = (v) => Math.round(v * 10) / 10;
  const pf = () => S.prefs.profile || {};
  const lb = () => pf().wUnit === 'lb', inch = () => pf().hUnit === 'ft';
  const unitOf = (kind) => (kind === 'w' ? (lb() ? 'lb' : 'kg') : kind === '%' ? '%' : inch() ? 'in' : 'cm');
  const show = (kind, v) => (v == null ? null : kind === 'w' ? r1(lb() ? v * KG_LB : v) : kind === 'l' ? r1(inch() ? v / CM_IN : v) : r1(v));
  const store = (kind, v) => (kind === 'w' ? (lb() ? v / KG_LB : v) : kind === 'l' ? (inch() ? v * CM_IN : v) : v);
  const days = () => Object.keys(S.body).filter((d) => FIELDS.some(([k]) => S.body[d][k] != null)).sort();
  const latest = (k) => { const d = days().filter((x) => S.body[x][k] != null).pop(); return d ? { date: d, v: S.body[d][k] } : null; };

  /* ---------- photos: their own database on this phone ---------- */
  let pdb = null;
  function photoDB() {
    if (pdb) return pdb;
    pdb = new Promise((resolve, reject) => {
      try {
        const req = indexedDB.open(C.DB.name() + '-photos', 1);
        req.onupgradeneeded = () => req.result.createObjectStore('p', { keyPath: 'id' });
        req.onsuccess = () => { const db = req.result; db.onversionchange = () => { db.close(); pdb = null; }; resolve(db); }; // let sign-out delete it
        req.onerror = () => reject(req.error);
      } catch (e) { reject(e); }
    });
    pdb.catch(() => { pdb = null; });
    return pdb;
  }
  const tx = async (mode, run) => { const db = await photoDB(); return new Promise((resolve, reject) => { const t = db.transaction('p', mode), r = run(t.objectStore('p')); t.oncomplete = () => resolve(r && r.result); t.onerror = t.onabort = () => reject(t.error); }); };
  const allPhotos = () => tx('readonly', (st) => st.getAll()).then((x) => (x || []).sort((a, b) => b.date.localeCompare(a.date) || b.at - a.at), () => []);
  async function shrink(file) { // longest side 1280 px, JPEG
    const bmp = await createImageBitmap(file);
    const k = Math.min(1, 1280 / Math.max(bmp.width, bmp.height)), w = Math.round(bmp.width * k), h = Math.round(bmp.height * k);
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h; cv.getContext('2d').drawImage(bmp, 0, 0, w, h); bmp.close && bmp.close();
    return new Promise((resolve, reject) => cv.toBlob((b) => (b ? resolve(b) : reject(new Error('picture'))), 'image/jpeg', 0.82));
  }
  let urls = [];
  const urlOf = (blob) => { const u = URL.createObjectURL(blob); urls.push(u); return u; };
  const freeUrls = () => { urls.forEach((u) => URL.revokeObjectURL(u)); urls = []; };

  /* ---------- the Body screen ---------- */
  let field = 'kg';
  function page() { return { custom: draw }; }
  async function draw() {
    freeUrls();
    const app = $('#app'), ds = days();
    const f = FIELDS.find(([k]) => k === field) || FIELDS[0];
    const tiles = FIELDS.map(([k, label, kind]) => {
      const l = latest(k); if (!l) return '';
      const first = ds.find((d) => S.body[d][k] != null), ch = first && first !== l.date ? show(kind, l.v) - show(kind, S.body[first][k]) : null;
      return `<button type="button" class="b-tile ${k === field ? 'on' : ''}" data-f="${k}" aria-pressed="${k === field}"><span>${label}</span><b>${show(kind, l.v)} <small>${unitOf(kind)}</small></b>${ch ? `<small class="b-ch ${ch > 0 ? 'up' : 'down'}">${ch > 0 ? '+' : ''}${r1(ch)} since ${esc(C.fmtDate(first, false))}</small>` : `<small class="muted">${esc(C.fmtDate(l.date, false))}</small>`}</button>`;
    }).join('');
    app.innerHTML = `<div class="measure">
      <div class="page-head"><div><h1>Body</h1><div class="muted small">Measurements and progress photos</div></div><button class="btn primary" data-act="log">Log today</button></div>
      ${ds.length ? `<section class="card"><div class="b-tiles">${tiles}</div><div id="b-chart" class="b-chart"></div></section>`
        : '<section class="card"><h2>Your measurements</h2><p class="small muted" style="margin:0">Log your weight and a few tape measurements every week or two: the scale alone hides muscle you gain while fat goes.</p></section>'}
      <section class="card"><div class="b-ph-h"><h2>Progress photos</h2><label class="btn sm"><input type="file" accept="image/*" capture="environment" id="b-file" hidden>Add photo</label></div>
        <p class="small muted" style="margin:0 0 10px">Kept only on this phone, never uploaded. Signing out removes them.</p><div id="b-photos" class="b-photos"></div></section>
      ${ds.length ? `<section class="card"><h2>History</h2><ul class="b-hist">${ds.slice().reverse().slice(0, 60).map((d) => `<li><button type="button" class="b-row" data-act="edit" data-d="${d}"><span>${esc(C.fmtDay(d))}</span><span class="muted small">${FIELDS.filter(([k]) => S.body[d][k] != null).map(([k, label, kind]) => `${k === 'kg' ? 'Weight' : label} ${show(kind, S.body[d][k])}${unitOf(kind) === '%' ? '%' : ' ' + unitOf(kind)}`).join(' · ')}</span></button></li>`).join('')}</ul></section>` : ''}
    </div>`;
    const pts = ds.filter((d) => S.body[d][f[0]] != null).map((d) => ({ date: d, y: show(f[2], S.body[d][f[0]]), label: `${esc(f[1])}: <b>${show(f[2], S.body[d][f[0]])} ${unitOf(f[2])}</b>` }));
    if ($('#b-chart')) { if (pts.length > 1) C.lineChart($('#b-chart'), pts, { label: f[1], height: 220 }); else $('#b-chart').innerHTML = '<p class="small muted" style="margin:10px 0 0">The chart starts with your second entry.</p>'; }
    app.onclick = onTap;
    $('#b-file').onchange = addPhoto;
    paintPhotos();
  }
  async function paintPhotos() {
    const box = $('#b-photos'); if (!box) return;
    const list = await allPhotos(); if (!box.isConnected) return;
    box.innerHTML = list.length ? list.map((p) => `<button type="button" class="b-photo" data-act="photo" data-id="${esc(p.id)}"><img src="${urlOf(p.blob)}" alt="Progress photo, ${esc(C.fmtDate(p.date))}" loading="lazy"><span>${esc(C.fmtDate(p.date, false))}</span></button>`).join('')
      + (list.length > 1 ? '<button type="button" class="btn sm b-cmp" data-act="compare">Compare first and latest</button>' : '')
      : '<p class="small muted" style="margin:0">Same light, same spot, every few weeks: the change shows here.</p>';
  }
  async function onTap(e) {
    const b = e.target.closest('[data-act], [data-f]'); if (!b) return;
    if (b.dataset.f) { field = b.dataset.f; draw(); return; }
    const act = b.dataset.act;
    if (act === 'log') logSheet(C.todayISO());
    else if (act === 'edit') logSheet(b.dataset.d);
    else if (act === 'photo') viewPhoto(b.dataset.id);
    else if (act === 'compare') compare();
  }
  async function addPhoto(e) {
    const file = e.target.files && e.target.files[0]; e.target.value = '';
    if (!file) return;
    try {
      const blob = await shrink(file);
      await tx('readwrite', (st) => st.put({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), date: C.todayISO(), at: Date.now(), blob }));
      ui().h.toast('Photo saved on this phone'); paintPhotos();
    } catch (er) { ui().h.toast('Could not save that photo: ' + (er && er.message || 'unknown')); }
  }
  async function viewPhoto(id) {
    const p = (await allPhotos()).find((x) => x.id === id); if (!p) return;
    ui().h.openModal(`<h2>${esc(C.fmtDay(p.date))}</h2><img class="b-big" src="${urlOf(p.blob)}" alt="Progress photo"><div class="actions"><button class="btn danger" data-del>Delete</button><button class="btn" data-x>Close</button></div>`, (m) => {
      $('[data-x]', m).onclick = () => ui().h.closeModal();
      $('[data-del]', m).onclick = async () => { await tx('readwrite', (st) => st.delete(id)); ui().h.closeModal(); ui().h.toast('Photo deleted'); paintPhotos(); };
    }, { focus: false });
  }
  async function compare() {
    const list = await allPhotos(); if (list.length < 2) return;
    const a = list[list.length - 1], b = list[0];
    ui().h.openModal(`<h2>Then and now</h2><div class="b-cmp-row"><figure><img src="${urlOf(a.blob)}" alt="First photo"><figcaption>${esc(C.fmtDate(a.date))}</figcaption></figure><figure><img src="${urlOf(b.blob)}" alt="Latest photo"><figcaption>${esc(C.fmtDate(b.date))}</figcaption></figure></div><div class="actions"><button class="btn" data-x>Close</button></div>`, (m) => { $('[data-x]', m).onclick = () => ui().h.closeModal(); }, { focus: false });
  }

  /* ---------- logging a day ---------- */
  function logSheet(date) {
    const rec = S.body[date] || {};
    ui().h.openModal(`<h2>Measurements</h2>
      <label class="field" style="margin-bottom:12px"><span>Date</span><input type="date" id="b-date" value="${esc(date)}" max="${C.todayISO()}"></label>
      <div class="b-form">${FIELDS.map(([k, label, kind]) => `<label class="field"><span>${label} (${unitOf(kind)})</span><input id="b-${k}" inputmode="decimal" value="${rec[k] != null ? show(kind, rec[k]) : ''}" autocomplete="off"></label>`).join('')}</div>
      <p class="small muted" style="margin:8px 0 0">Fill in what you measured; leave the rest empty. Measure in the morning, before eating, for numbers you can compare.</p>
      <p class="wmsg" id="b-msg" role="alert"></p>
      <div class="actions">${S.body[date] ? '<button class="btn danger" data-del>Delete day</button>' : ''}<button class="btn" data-x>Cancel</button><button class="btn primary" data-ok>Save</button></div>`, (m) => {
      $('[data-x]', m).onclick = () => ui().h.closeModal();
      const del = $('[data-del]', m);
      if (del) del.onclick = async () => { await C.saveDay('body', date, {}); ui().h.closeModal(); draw(); ui().h.toast('Deleted'); };
      $('#b-date', m).onchange = (e) => { if (e.target.value && e.target.value !== date) logSheet(e.target.value); };
      $('[data-ok]', m).onclick = async () => {
        const out = {}; let bad = '';
        FIELDS.forEach(([k, label, kind]) => {
          const raw = $('#b-' + k, m).value.trim(); if (!raw) return;
          const v = parseFloat(raw.replace(',', '.'));
          if (!(v > 0) || (kind === '%' && v >= 75)) { bad = bad || label; return; }
          out[k] = r1(store(kind, v));
        });
        if (out.kg != null && (out.kg < 25 || out.kg > 350)) bad = bad || 'Body weight';
        if (bad) { $('#b-msg', m).textContent = `Check ${bad.toLowerCase()}.`; return; }
        if (!Object.keys(out).length) { $('#b-msg', m).textContent = 'Fill in at least one measurement.'; return; }
        await C.saveDay('body', date, out);
        // the newest body weight is your weight: the diet target uses it
        if (out.kg != null && (latest('kg') || {}).date === date) { S.prefs.profile = Object.assign({}, pf(), { kg: out.kg }); await C.savePrefs(); }
        ui().h.closeModal(); draw(); ui().h.toast('Saved');
      };
    });
  }

  /* ---------- the card on Progress ---------- */
  function progressCard() {
    const w = latest('kg'), ds = days();
    let ch = '';
    if (w) { const back = ds.filter((d) => S.body[d].kg != null && d <= C.addDays(w.date, -28)).pop(); if (back) { const v = show('w', w.v) - show('w', S.body[back].kg); ch = `${v > 0 ? '+' : ''}${r1(v)} ${unitOf('w')} in 4 weeks`; } }
    return `<a class="card b-card" href="#/measure"><span class="b-card-t"><b>Body</b><small>${w ? `${show('w', w.v)} ${unitOf('w')}${ch ? ' · ' + esc(ch) : ''}` : 'Weight, measurements and progress photos'}</small></span><span class="b-card-go">${w ? 'Open' : 'Start'}</span></a>`;
  }

  window.Measure = { page, progressCard };
})();

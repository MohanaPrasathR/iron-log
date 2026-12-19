/* LastSet routines: workouts you save to start again in one tap, kept in folders ("Push / Pull / Legs", "Home gym").
   Stored in prefs.routines ([{ id, name, folder, items: [{ name, sets, ss }] }]) and prefs.folders (empty folders too),
   so they are backed up and synced. app.js starts a routine (its exercises, how many sets, its supersets) and offers
   "Save as routine" on the workout screen. */
(function () {
  'use strict';
  const C = window.Core;
  const { S, esc } = C;
  const $ = (s, r = document) => r.querySelector(s);
  const ui = () => window.LastSetUI.h;
  const list = () => S.prefs.routines || [];
  const folders = () => [...new Set([...(S.prefs.folders || []), ...list().map((r) => r.folder).filter(Boolean)])].sort((a, b) => a.localeCompare(b));
  const uid = () => 'r' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
  async function store(routines, fl) { S.prefs.routines = routines.map(C.cleanRoutine).filter(Boolean); if (fl) S.prefs.folders = fl; await C.savePrefs(); }
  const summary = (r) => `${r.items.length} exercise${r.items.length === 1 ? '' : 's'} · ${r.items.slice(0, 4).map((i) => i.name).join(', ')}${r.items.length > 4 ? '…' : ''}`;

  /* ---------- the list: folders, then routines; tap to start ---------- */
  let opts = {};
  function open(o) {
    if (o) opts = o;
    const fl = folders(), loose = list().filter((r) => !r.folder);
    const row = (r) => `<li class="rt-row"><button type="button" class="rt-start" data-start="${esc(r.id)}"><span class="rt-t"><b>${esc(r.name)}</b><small>${esc(summary(r))}</small></span><span class="rt-go">Start</span></button><button type="button" class="x-menu" data-menu="${esc(r.id)}" aria-label="Options for ${esc(r.name)}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h.01M12 12h.01M19 12h.01"/></svg></button></li>`;
    ui().openModal(`<div class="add-head"><h2>Routines</h2><button class="btn sm" data-x>Close</button></div>
      ${!list().length ? '<p class="muted">No routines yet. During a workout, tap <b>Save as routine</b> at the bottom; it shows up here to start again in one tap.</p>' : ''}
      ${loose.length ? `<ul class="rt-list">${loose.map(row).join('')}</ul>` : ''}
      ${fl.map((f) => { const rs = list().filter((r) => r.folder === f); return `<div class="rt-folder"><div class="rt-fh"><span class="eyebrow">${esc(f)}</span><button type="button" class="linkbtn" data-folder="${esc(f)}">Rename</button></div>${rs.length ? `<ul class="rt-list">${rs.map(row).join('')}</ul>` : '<p class="small muted" style="margin:0 0 8px">Empty. Move a routine here from its ⋯ menu.</p>'}</div>`; }).join('')}
      <div class="actions"><button class="btn" data-newfolder>New folder</button></div>`, (m) => {
      $('.sheet', m).addEventListener('click', (e) => {
        const b = e.target.closest('button'); if (!b) return;
        if (b.dataset.x !== undefined) ui().closeModal();
        else if (b.dataset.start) { const r = list().find((x) => x.id === b.dataset.start); if (r && opts.start) { ui().closeModal(); opts.start(r); } }
        else if (b.dataset.menu) menu(b.dataset.menu);
        else if (b.dataset.newfolder !== undefined) nameSheet('New folder', '', async (v) => { if (!folders().includes(v)) await store(list(), [...(S.prefs.folders || []), v]); open(); });
        else if (b.dataset.folder) renameFolder(b.dataset.folder);
      });
    }, { focus: false });
  }
  function nameSheet(title, value, done, extra) {
    ui().openModal(`<h2>${esc(title)}</h2><input id="rt-name" maxlength="${extra === 'routine' ? 60 : 40}" value="${esc(value)}" style="width:100%" aria-label="Name"><p class="wmsg" id="rt-msg" role="alert"></p>
      <div class="actions"><button class="btn" data-x>Cancel</button><button class="btn primary" data-ok>Save</button></div>`, (m) => {
      const go = () => { const v = $('#rt-name', m).value.trim(); if (!v) { $('#rt-msg', m).textContent = 'Give it a name.'; return; } done(v); };
      $('[data-x]', m).onclick = () => open();
      $('[data-ok]', m).onclick = go;
      $('#rt-name', m).onkeydown = (e) => { if (e.key === 'Enter') go(); };
    });
  }
  function renameFolder(f) {
    nameSheet('Rename folder', f, async (v) => {
      await store(list().map((r) => (r.folder === f ? Object.assign({}, r, { folder: v }) : r)), [...new Set((S.prefs.folders || []).map((x) => (x === f ? v : x)))]);
      open();
    });
  }
  function menu(id) {
    const r = list().find((x) => x.id === id); if (!r) return;
    const fl = folders();
    ui().openModal(`<h2>${esc(r.name)}</h2><p class="small muted" style="margin:-4px 0 12px">${esc(summary(r))}</p><div class="menu-list">
      <button class="btn" data-m="start">Start this routine</button>
      <button class="btn" data-m="rename">Rename</button>
      <label class="field"><span>Folder</span><select id="rt-folder"><option value="">No folder</option>${fl.map((f) => `<option ${f === r.folder ? 'selected' : ''}>${esc(f)}</option>`).join('')}</select></label>
      <button class="btn danger" data-m="del">Delete</button></div>
      <div class="actions"><button class="btn" data-m="back">Back</button></div>`, (m) => {
      $('#rt-folder', m).onchange = async (e) => { await store(list().map((x) => (x.id === id ? Object.assign({}, x, { folder: e.target.value }) : x))); ui().toast(e.target.value ? `Moved to ${e.target.value}` : 'Moved out of its folder'); };
      $('.menu-list', m).parentNode.addEventListener('click', async (e) => {
        const b = e.target.closest('[data-m]'); if (!b) return;
        const a = b.dataset.m;
        if (a === 'back') open();
        else if (a === 'start') { ui().closeModal(); if (opts.start) opts.start(r); }
        else if (a === 'rename') nameSheet('Rename routine', r.name, async (v) => { await store(list().map((x) => (x.id === id ? Object.assign({}, x, { name: v }) : x))); open(); }, 'routine');
        else if (a === 'del') {
          const before = list().slice();
          await store(list().filter((x) => x.id !== id)); open();
          ui().toast(`${r.name} deleted`, { label: 'Undo', run: async () => { await store(before); open(); } });
        }
      });
    }, { focus: false });
  }

  /* ---------- save a workout as a routine ---------- */
  function saveFrom(items, name) {
    const its = items.filter((i) => i && i.name).map((i) => ({ name: i.name, sets: Math.max(1, Math.min(20, i.sets || 3)), ...(i.ss ? { ss: i.ss } : {}) }));
    if (!its.length) { ui().toast('Add an exercise first'); return; }
    const fl = folders();
    ui().openModal(`<h2>Save as routine</h2><p class="small muted" style="margin:-4px 0 12px">${its.length} exercise${its.length === 1 ? '' : 's'}: ${esc(its.map((i) => `${i.name} (${i.sets})`).join(', '))}</p>
      <label class="field" style="margin-bottom:12px"><span>Name</span><input id="rs-name" maxlength="60" value="${esc(name || '')}" placeholder="Push day, Legs A…"></label>
      <label class="field" style="margin-bottom:12px"><span>Folder</span><select id="rs-folder"><option value="">No folder</option>${fl.map((f) => `<option>${esc(f)}</option>`).join('')}<option value="__new">New folder…</option></select></label>
      <label class="field" id="rs-new-l" hidden style="margin-bottom:12px"><span>New folder</span><input id="rs-new" maxlength="40" placeholder="Push / Pull / Legs"></label>
      <p class="wmsg" id="rs-msg" role="alert"></p>
      <div class="actions"><button class="btn" data-x>Cancel</button><button class="btn primary" data-ok>Save</button></div>`, (m) => {
      $('#rs-folder', m).onchange = (e) => { $('#rs-new-l', m).hidden = e.target.value !== '__new'; };
      $('[data-x]', m).onclick = () => ui().closeModal();
      $('[data-ok]', m).onclick = async () => {
        const nm = $('#rs-name', m).value.trim(); let f = $('#rs-folder', m).value;
        if (!nm) { $('#rs-msg', m).textContent = 'Give it a name.'; return; }
        if (f === '__new') { f = $('#rs-new', m).value.trim(); if (!f) { $('#rs-msg', m).textContent = 'Name the new folder.'; return; } }
        const same = list().find((r) => r.name.toLowerCase() === nm.toLowerCase() && r.folder === f);
        const rec = { id: same ? same.id : uid(), name: nm, folder: f, items: its };
        await store(same ? list().map((r) => (r.id === same.id ? rec : r)) : [...list(), rec]);
        ui().closeModal(); ui().toast(same ? `Routine "${nm}" updated` : `Saved: start "${nm}" from Today any time`);
      };
    });
  }

  window.Routines = { open, saveFrom, list };
})();

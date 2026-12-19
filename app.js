/* LastSet UI */
(function () {
  'use strict';
  const C = window.Core;
  const { P, S, esc, num, fmtDate, fmtDay, fmtSets, wStr } = C;
  const app = document.getElementById('app');
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];

  /* ---------- helpers ---------- */
  let toastT;
  /* action: optional { label, run } shown as a button in the toast (e.g. Undo) */
  function toast(msg, action) {
    const t = $('#toast'); t.textContent = msg; t.hidden = false;
    if (action) {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'toast-act'; b.textContent = action.label;
      b.onclick = () => { t.hidden = true; clearTimeout(toastT); action.run(); };
      t.append(b);
    }
    clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, action ? 6000 : 3200);
  }
  /* Android's Back button (and Esc) closes what is open on top instead of leaving the page, where the browser can */
  const backCloses = (fn) => { try { const w = new window.CloseWatcher(); w.onclose = fn; return () => w.destroy(); } catch (e) { return () => {}; } };
  let unwatch = null, cameFrom = null;
  const behind = (off) => $$('#app, .top, .bottom, #tray, #resume').forEach((el) => { el.inert = off; });
  function openModal(html, mount, opts) {
    const m = $('#modal');
    if (m.hidden) cameFrom = document.activeElement;
    m.innerHTML = `<div class="sheet" role="dialog" aria-modal="true" tabindex="-1">${html}</div>`;
    m.hidden = false; behind(true);
    const h = $('h2', m); if (h) { h.id = 'sheet-h'; m.firstChild.setAttribute('aria-labelledby', 'sheet-h'); }
    if (!unwatch) unwatch = backCloses(closeModal);
    m.onclick = (e) => { if (e.target === m) closeModal(); };
    if (mount) mount(m);
    const f = !(opts && opts.focus === false) && $('input,textarea,select', m); (f || m.firstChild).focus({ preventScroll: true });
  }
  function closeModal() {
    const m = $('#modal'); if (m.hidden) return;
    m.hidden = true; m.innerHTML = ''; behind(false);
    if (unwatch) { const u = unwatch; unwatch = null; u(); }
    if (cameFrom && cameFrom.isConnected && /^(BUTTON|A)$/.test(cameFrom.tagName)) cameFrom.focus({ preventScroll: true });
    cameFrom = null;
  }
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('#modal').hidden) closeModal(); });

  /* ---------- how to do an exercise: the 3D athlete does it on a loop (form3d.js, loaded only now) ---------- */
  const PLAY = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M10 8.5v7l6-3.5z"/></svg>';
  const howBtn = (name, cls) => (window.Body && window.Body.formOf(name) ? `<button type="button" class="${cls || 'x-how'}" data-act="howto" aria-label="How to do ${esc(name)}">${PLAY}${cls ? ' How to' : ''}</button>` : '');
  function openForm(name) {
    const f = window.Body && window.Body.formOf(name); if (!f) return;
    openModal(`<h2>${esc(f.title)}</h2><p class="small muted form-for">${esc(name)}</p>
      <div class="form3d" id="form3d"><p class="form-wait small muted">Loading the demo…</p></div>
      <p class="small form-works"><b>Works</b> ${esc(f.works)}</p>
      <ol class="form-cues">${f.cues.map((c) => `<li>${esc(c)}</li>`).join('')}</ol>
      <div class="actions"><span class="small muted form-hint">Drag the figure to turn it.</span><button class="btn primary" data-x>Got it</button></div>`, (m) => {
      $('[data-x]', m).onclick = closeModal;
      const box = $('#form3d', m);
      import('./form3d.js').then((mod) => mod.mountForm(box, f.key, { still: calm() })).then((h) => {
        if (h && box.isConnected) { const w = $('.form-wait', box); if (w) w.remove(); box.classList.add('ready'); }
      }).catch((e) => {
        console.warn('LastSet demo off:', e && e.message);
        if (box.isConnected) { box.classList.add('off'); box.innerHTML = '<p class="small muted form-wait">The 3D demo needs graphics this browser does not offer. The steps below still apply.</p>'; const hint = $('.form-hint', m); if (hint) hint.remove(); }
      });
    }, { focus: false });
  }

  /* ---------- install from the web (install.js): offered on sign-in, on Today and in Settings ----------
     One tap where the browser can install (Android, Chrome and Edge on computers); on iPhone the two share-menu
     steps. Installed already, or running as the app: nothing to offer. */
  const Inst = window.LastSetInstall || null; // not there in the single-file builds, which cannot be installed
  const IC = {
    down: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v11M7.5 10.5 12 15l4.5-4.5M5 20h14"/></svg>',
    ok: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5 9.5 17 19 7.5"/></svg>',
  };
  const installHidden = () => { try { return localStorage.getItem('lastset:install-no') === '1'; } catch (e) { return false; } };
  function installCard(where) {
    if (!Inst) return '';
    const s = Inst.state(), pc = Inst.platform === 'desktop';
    if (s === 'app' || (where === 'today' && (s === 'installed' || installHidden()))) return '';
    if (s === 'installed') return `<div class="get-app done"><span class="ga-ic">${IC.ok}</span><span class="ga-t"><b>LastSet is installed</b><small>Open it from ${pc ? 'your Start menu or Dock' : 'your home screen'}.</small></span></div>`;
    const t = {
      offer: [pc ? 'Install on this computer' : 'Install LastSet', pc ? 'Opens in its own window and works offline.' : 'Full screen, works offline. No app store needed.', 'Install'],
      ios: [where === 'login' ? 'Add LastSet to your home screen first' : 'Add LastSet to your home screen', where === 'login' ? 'Then open the new icon and sign in there.' : 'Opens full screen, like an app from the App Store.', 'Add'],
      android: ['Install LastSet', 'Full screen, works offline. No app store needed.', 'Install'],
      inapp: ['Install LastSet', 'Open it in your phone’s browser first. We show you how.', 'How'],
      desktop: ['Get LastSet on your phone', 'Scan a code with your phone camera. No app store needed.', 'Get it'],
    }[s];
    return `<div class="get-app"><button type="button" class="ga-main" data-install><span class="ga-ic">${IC.down}</span><span class="ga-t"><b>${t[0]}</b><small>${t[1]}</small></span><span class="ga-go">${t[2]}</span></button>${where === 'today' ? '<button type="button" class="ga-x" data-install-no aria-label="Not now">✕</button>' : ''}</div>${s === 'offer' && pc && where !== 'today' ? '<p class="small muted ga-more"><a href="get">Put it on your phone instead</a></p>' : ''}`;
  }
  const installSlot = (where) => (Inst ? `<div class="install-slot" data-install-slot="${where}">${installCard(where)}</div>` : '');
  function installHelp(s) {
    openModal(`<h2>Install LastSet</h2><p class="small muted" style="margin:4px 0 16px">${s === 'ios' ? 'On iPhone and iPad, apps from the web are added from the share menu.' : s === 'inapp' ? 'You opened this inside another app, and its browser can’t install apps.' : 'Your browser installs it from its menu.'}</p>
      <ol class="steps">${Inst.steps(s).map(([ic, t]) => `<li><span class="ic">${ic}</span><span>${t}</span></li>`).join('')}</ol>
      <div class="actions"><button class="btn" data-x>Close</button>${s === 'inapp' ? '<button class="btn primary" data-copy>Copy the link</button>' : ''}</div>`, (m) => {
      m.querySelector('[data-x]').onclick = closeModal;
      const c = m.querySelector('[data-copy]');
      if (c) c.onclick = () => navigator.clipboard.writeText(Inst.link()).then(() => toast('Link copied. Paste it in Chrome or Safari.'), () => toast(Inst.link()));
    });
  }
  function installNow() {
    const s = Inst.state();
    if (s === 'offer') Inst.install().then((yes) => { if (yes) toast(`Installing LastSet. Look for it ${Inst.platform === 'desktop' ? 'in your Start menu or Dock' : 'on your home screen'}.`); });
    else if (s === 'desktop') location.href = 'get';
    else installHelp(s);
  }
  if (Inst) {
    Inst.onChange(() => $$('[data-install-slot]').forEach((el) => { el.innerHTML = installCard(el.dataset.installSlot); }));
    document.addEventListener('click', (e) => {
      const t = e.target; if (!t || !t.closest) return;
      if (t.closest('[data-install]')) installNow();
      else if (t.closest('[data-install-no]')) {
        try { localStorage.setItem('lastset:install-no', '1'); } catch (er) { /* ignore */ }
        const slot = t.closest('[data-install-slot]'); if (slot) slot.innerHTML = '';
        toast('OK. You can install it later from Manage → Settings.');
      } else if (t.closest('[data-share]')) Inst.share().then((r) => { if (r === 'copied') toast('Message copied. Paste it to your friend.'); else if (r === 'failed') toast(Inst.link()); });
    });
  }

  const METRICS = {
    best1: { label: 'Est. 1RM', unit: '' },
    top: { label: 'Top weight', unit: '' },
    vol: { label: 'Volume', unit: '' },
    bestReps: { label: 'Best reps', unit: '' },
    minutes: { label: 'Minutes', unit: ' min' },
  };
  function bestSetText(p) {
    let best = null, score = -1;
    p.entries.forEach((e) => e.ex.sets.forEach((s) => {
      if (s.warm) return;
      const sc = s.w > 0 && s.r ? P.est1RM(s.w, s.r) : (s.r || 0) / 1000;
      if (sc > score) { score = sc; best = s; }
    }));
    return best ? `${wStr(best) ? wStr(best) + ' × ' : ''}${C.repStr(best)}` : '';
  }
  const metricNow = (g, p) => num(p[g.metric]) + (g.metric === 'minutes' ? ' min' : '');

  /* ---------- HOME ---------- */
  function home() {
    if (!S.sessions.length) return { html: `<div class="empty"><h1>No workouts yet</h1><p>Your progress shows up here after your first workout.</p><a class="btn primary" href="#/today">Start a workout</a></div>` };
    const d = C.dashboard();
    const last = d.sessions[d.sessions.length - 1];
    const days30 = d.sessions.filter((s) => C.daysBetween(s.date, d.today) <= 30).length;
    const prev30 = d.sessions.filter((s) => { const n = C.daysBetween(s.date, d.today); return n > 30 && n <= 60; }).length;
    const delta = days30 - prev30;
    const first = d.sessions[0];
    const years = (C.daysBetween(first.date, d.today) / 365).toFixed(1);
    const prRows = d.prs.slice(0, 8).map(({ g, p }) => `<li><a class="row" href="#/exercise/${encodeURIComponent(g.key)}"><span><span class="name">${esc(g.name)}</span><br><span class="muted small">${esc(bestSetText(p))} · ${esc(fmtDate(p.date, false))}</span></span><span class="meta"><b class="pr-star">${num(p[g.metric])}${g.metric === 'minutes' ? ' min' : g.metric === 'bestReps' ? ' reps' : ''}</b><br>was ${num(p.prevBest)}</span></a></li>`).join('');
    const impRows = d.improved.slice(0, 8).map((r) => `<li><a class="row" href="#/exercise/${encodeURIComponent(r.g.key)}"><span><span class="name">${esc(r.g.name)}</span><br><span class="muted small">est 1RM ${num(r.start)} → ${num(r.now)} · ${r.g.count} sessions</span></span><span class="meta">${C.sparkline(r.pts.map((p) => p.best1))}<br><b class="up">+${Math.round(r.pct * 100)}%</b></span></a></li>`).join('');
    // the last 8 weeks, for the little bars beside the big number
    const wk0 = C.weekStart(d.today), weekBars = Array.from({ length: 8 }, (_, i) => { const w = C.addDays(wk0, -7 * (7 - i)), e = C.addDays(w, 6); return { w, n: d.sessions.filter((s) => s.date >= w && s.date <= e).length }; });
    const goal = profile() && profile().days ? +profile().days : 0, top = Math.max(goal, ...weekBars.map((x) => x.n), 1);
    const html = `
      <div class="page-head"><div><h1>Progress</h1><div class="muted small">${d.sessions.length} workout${d.sessions.length === 1 ? '' : 's'} since ${esc(fmtDate(first.date))}${years >= 1 ? ` · ${years} years` : ''}</div></div></div>
      <section class="card ph" aria-label="Last 30 days"><div class="ph-n"><b>${days30}</b><span>workout${days30 === 1 ? '' : 's'} in 30 days</span>${prev30 ? `<span class="ph-d ${delta >= 0 ? 'up' : 'down'}">${delta > 0 ? `${delta} more` : delta < 0 ? `${-delta} fewer` : 'Same'} than the 30 days before</span>` : ''}</div>
        <div class="ph-b" role="img" aria-label="Workouts a week: ${weekBars.map((x) => x.n).join(', ')}">${weekBars.map((x, i) => `<span class="${i === 7 ? 'now' : ''}" title="${esc(fmtDate(x.w, false))}: ${x.n}"><i style="height:${Math.round((x.n / top) * 100)}%"></i><small>${i === 7 ? 'Now' : ''}</small></span>`).join('')}</div></section>
      <div class="stats four">
        <div class="card stat"><div class="v">${d.streak}</div><div class="l">week${d.streak === 1 ? '' : 's'} in a row</div></div>
        <div class="card stat"><div class="v">${d.prs.length}</div><div class="l">records in 60 days</div></div>
        <div class="card stat"><div class="v">${d.sets.toLocaleString()}</div><div class="l">sets logged</div></div>
        <div class="card stat"><div class="v">${C.groupsSorted().length}</div><div class="l">exercises</div></div>
      </div>
      ${window.Measure ? window.Measure.progressCard() : ''}
      <div class="grid g2" style="margin-bottom:12px">
        <div class="card"><h2>New records <span class="muted small">last 60 days</span></h2>${prRows ? `<ul class="list">${prRows}</ul>` : '<div class="empty">No new records in the last 60 days. Next one is yours.</div>'}</div>
        <div class="card"><h2>Most improved <span class="muted small">est. 1RM, start to now</span></h2>${impRows ? `<ul class="list">${impRows}</ul>` : '<div class="empty">Shows up after a few weeks on the same exercise.</div>'}</div>
      </div>
      <div class="card" style="margin-bottom:12px"><h2>Consistency <span class="muted small" id="heat-l"></span></h2><div id="heat"></div></div>
      <div class="card"><h2>Workouts a month <span class="muted small">last 24 months</span></h2><div id="months"></div></div>`;
    return {
      html,
      mount() {
        const counts = new Map();
        d.sessions.forEach((s) => counts.set(s.date, s.exercises.reduce((a, e) => a + Math.max(e.sets.length, 1), 0)));
        // a phone fits about five months with squares big enough to read; a wide screen the whole year
        const weeks = $('#heat').clientWidth < 560 ? 22 : 53;
        $('#heat-l').textContent = weeks === 53 ? 'last 12 months' : 'last 5 months';
        C.heatmap($('#heat'), counts, d.today, weeks);
        const bars = [];
        let ym = d.thisM;
        for (let i = 0; i < 24; i++) {
          const [y, m] = ym.split('-').map(Number);
          bars.unshift({ label: C.MONTHS[m - 1] + (m === 1 ? " '" + String(y).slice(2) : ''), sub: `${C.MONTHS[m - 1]} ${y}`, value: d.perMonth.get(ym) || 0 });
          ym = C.addDays(ym + '-01', -1).slice(0, 7);
        }
        C.barChart($('#months'), bars, { label: 'Workouts per month' });
      },
    };
  }

  /* ---------- EXERCISES ---------- */
  function exercises() {
    const all = C.groupsSorted(), today = C.todayISO();
    const ms = ['Chest', 'Back', 'Shoulders', 'Arms', 'Legs', 'Abs', 'Cardio', 'Neck'].filter((m) => all.some((g) => C.muscleOf(g.name) === m));
    const html = `
      <div class="page-head"><h1>Exercises</h1><span class="muted small" id="ex-count"></span></div>
      <input class="search wide" id="ex-q" type="search" placeholder="Search your exercises" aria-label="Search your exercises" autocomplete="off">
      <div class="add-filter" id="ex-m" role="group" aria-label="Muscle">${['', ...ms].map((m) => `<button class="pchip${m ? '' : ' on'}" data-g="${m}" aria-pressed="${!m}">${m || 'All'}</button>`).join('')}</div>
      <div class="card ex-card-l"><ul class="list" id="ex-list"></ul></div>
      ${all.some((g) => g.count === 1) ? '<label class="set-row-l small muted" style="margin:8px 4px"><input type="checkbox" id="ex-once"> Hide exercises you did once</label>' : ''}`;
    return {
      html,
      mount() {
        let mus = '';
        const agoN = (iso) => { const n = C.daysBetween(iso, today); return n <= 0 ? 'today' : n === 1 ? 'yesterday' : n < 60 ? `${n} days ago` : fmtDate(iso, n > 300); };
        const draw = () => {
          const q = $('#ex-q').value.trim().toLowerCase(), once = $('#ex-once') && $('#ex-once').checked;
          const rows = all.filter((g) => (!q || g.name.toLowerCase().includes(q) || [...g.variants.keys()].some((v) => v.toLowerCase().includes(q))) && (!once || g.count > 1) && (!mus || C.muscleOf(g.name) === mus));
          $('#ex-count').textContent = rows.length === all.length ? `${all.length}` : `${rows.length} of ${all.length}`;
          $('#ex-list').innerHTML = rows.slice(0, 400).map((g) => {
            const best = g.series.reduce((a, p) => Math.max(a, p[g.metric] || 0), 0), m = C.muscleOf(g.name);
            const unit = g.metric === 'best1' ? 'est. 1RM' : g.metric === 'bestReps' ? 'best reps' : 'minutes';
            const vals = g.series.map((p) => p[g.metric]).filter((v) => v > 0).slice(-12);
            return `<li><a class="row ex-row" href="#/exercise/${encodeURIComponent(g.key)}"><span class="ex-m"><span class="name">${esc(g.name)}</span><small>${m === 'Other' ? '' : esc(m) + ' · '}${g.count}×, ${esc(agoN(g.last))}</small></span>${vals.length > 2 ? `<span class="ex-s">${C.sparkline(vals, 70, 28)}</span>` : ''}${best ? `<span class="ex-b"><b>${num(best)}</b><small>${unit}</small></span>` : ''}</a></li>`;
          }).join('') || '<li class="empty">Nothing matches.</li>';
        };
        $('#ex-q').addEventListener('input', draw); if ($('#ex-once')) $('#ex-once').addEventListener('change', draw);
        $('#ex-m').onclick = (e) => { const b = e.target.closest('[data-g]'); if (!b) return; mus = b.dataset.g; $$('#ex-m .pchip').forEach((x) => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', x === b); }); draw(); };
        draw();
      },
    };
  }

  function exercisePage(key) {
    const g = S.G.get(key);
    if (!g) return { html: `<div class="empty">That exercise was not found. <a href="#/exercises">Back to exercises</a></div>` };
    const pts = g.series;
    const mets = [];
    if (g.hasWeight) mets.push('best1', 'top', 'vol');
    if (g.hasReps && (!g.hasWeight || true)) mets.push('bestReps');
    if (g.hasMinutes && !g.hasWeight) mets.push('minutes');
    const uniq = [...new Set(mets)];
    let metric = g.metric, range = 'all';
    const best = pts.reduce((a, p) => (p[g.metric] > (a ? a[g.metric] : -1) ? p : a), null);
    const firstP = pts.filter((p) => p[g.metric] > 0)[0];
    const startVal = g.metric === 'best1' || g.metric === 'bestReps' ? (pts.filter((p) => p[g.metric] > 0).slice(0, 2).reduce((a, p) => a + p[g.metric], 0) / Math.max(1, Math.min(2, pts.filter((p) => p[g.metric] > 0).length))) : null;
    const nowVal = Math.max(0, ...pts.slice(-3).map((p) => p[g.metric]));
    const change = startVal ? (nowVal - startVal) / startVal : null;
    const aliases = Object.keys(S.aliases).filter((a) => C.canon(a) === key && a !== key);
    const variants = [...g.variants.entries()].sort((a, b) => b[1] - a[1]);
    // next target and recent trend from the progression model
    const tg = g.hasWeight ? C.liftTarget(key) : null;
    const tgBox = tg ? targetBox({ w: tg.w, r: tg.r, kind: tg.kind, why: tg.why, plateau: tg.plateau, perMonth: tg.trend ? Math.round(tg.trend.perMonth * 10) / 10 : null }, tg.unit, false) : '';
    const html = `
      <div class="back-row"><a class="icon-btn" href="#/exercises" aria-label="All exercises">${BACK}</a><span class="muted small">${C.muscleOf(g.name) === 'Other' ? 'Exercises' : esc(C.muscleOf(g.name))}</span></div>
      <div class="page-head"><div><h1>${esc(g.name)}</h1><div class="muted small">${g.count === 1 ? `Done once, on ${esc(fmtDate(g.first))}` : `${g.count} sessions · ${esc(fmtDate(g.first))} → ${esc(fmtDate(g.last))}`}</div></div>
        <div class="actions-inline">${howBtn(g.name, 'btn sm x-how-b')}<button class="btn sm" data-act="rename">Rename</button><a class="btn sm primary" href="#/today?ex=${encodeURIComponent(key)}">Log it</a></div></div>
      <div class="stats">
        <div class="card stat"><div class="v">${best ? esc(metricNow(g, best)) : '–'}</div><div class="l">best ${g.metric === 'best1' ? 'est. 1RM' : g.metric === 'bestReps' ? 'reps' : 'minutes'}</div><div class="d muted">${best ? esc(fmtDate(best.date)) : ''}</div></div>
        <div class="card stat"><div class="v">${firstP ? esc(num(firstP[g.metric])) : '–'}</div><div class="l">first logged</div><div class="d muted">${firstP ? esc(fmtDate(firstP.date)) : ''}</div></div>
        <div class="card stat"><div class="v ${change > 0 ? 'up' : change < 0 ? 'down' : ''}">${change == null ? '–' : (change >= 0 ? '+' : '') + Math.round(change * 100) + '%'}</div><div class="l">early → recent</div></div>
        <div class="card stat"><div class="v">${pts.filter((p) => p.pr).length}</div><div class="l">personal records</div></div>
      </div>
      ${tgBox ? `<div class="card target-card" style="margin-bottom:12px">${tgBox}</div>` : ''}
      <div class="card" style="margin-bottom:12px">
        <div class="chart-ctl">
          <div class="seg scroll" id="metric-seg">${uniq.map((m) => `<button data-m="${m}" class="${m === metric ? 'on' : ''}">${METRICS[m].label}</button>`).join('')}</div>
          <div class="seg" id="range-seg">${[['3m', '3M'], ['6m', '6M'], ['1y', '1Y'], ['all', 'All']].map(([r, l]) => `<button data-r="${r}" class="${r === range ? 'on' : ''}">${l}</button>`).join('')}</div>
        </div>
        <div id="ex-chart"></div>
        <div class="muted small" style="margin-top:6px">Filled dots are new personal records. ${g.metric === 'best1' ? 'Est. 1RM = weight × (1 + reps/30), highest set of the day (warm-ups excluded).' : ''}<span id="trend-note"></span></div>
      </div>
      <div class="card"><h2>History <span class="muted small">newest first</span></h2>
        <table class="table"><thead><tr><th>Date</th><th>Sets</th></tr></thead><tbody>
        ${pts.slice().reverse().map((p) => p.entries.map((e, i) => `<tr><td class="num">${i === 0 ? `<a href="#/day/${p.date}">${esc(fmtDate(p.date))}</a>${p.pr ? ' <span class="pr-star" title="Personal record">★</span>' : ''}` : ''}</td><td>${fmtSets(e.ex.sets, e.ex) || '<span class="muted">—</span>'} ${C.supportChips(e.ex, e.session)}${e.ex.note ? `<div class="muted small">${esc(e.ex.note)}</div>` : ''}${e.ex.check ? ' <span class="flag">check</span>' : ''}</td></tr>`).join('')).join('')}
        </tbody></table></div>
      <div class="card" style="margin-top:12px"><h2>Written as <span class="muted small">names in your notes that are grouped here</span></h2>
        <div class="chips">${variants.map(([n, c]) => `<span class="chip">${esc(n)} · ${c}</span>`).join('')}</div>
        ${aliases.length ? `<p class="small muted">Merged by you: ${aliases.map((a) => `<span class="chip">${esc(a)} <a href="#" data-act="unmerge" data-k="${esc(a)}">undo</a></span>`).join(' ')}</p>` : ''}</div>`;
    return {
      html,
      mount() {
        const draw = () => {
          const cutoff = range === 'all' ? null : C.addDays(C.todayISO(), -{ '3m': 92, '6m': 183, '1y': 366 }[range]);
          const rows = pts.filter((p) => p[metric] > 0 && (!cutoff || p.date >= cutoff));
          // est. 1RM chart: your recent trend line, carried 4 weeks past today (dashed)
          let overlay = null;
          if (metric === 'best1' && tg && tg.trend && tg.gap <= 60 && rows.length) {
            const from = cutoff && tg.trend.from < cutoff ? cutoff : tg.trend.from, lastD = tg.last.date, ahead = C.addDays(C.todayISO(), 28);
            overlay = { fit: [{ date: from, y: tg.trend.at(from) }, { date: lastD, y: tg.trend.at(lastD) }], proj: [{ date: lastD, y: tg.trend.at(lastD) }, { date: ahead, y: tg.trend.at(ahead) }] };
          }
          $('#trend-note').textContent = overlay ? ' Dashed line: your recent trend, carried 4 weeks ahead.' : '';
          C.lineChart($('#ex-chart'), rows.map((p) => ({
            date: p.date, y: p[metric], pr: p.pr,
            label: `${METRICS[metric].label}: <b>${num(p[metric])}${metric === 'minutes' ? ' min' : metric === 'top' && p.topUnit ? ' ' + esc(p.topUnit) : ''}</b>${bestSetText(p) ? '<br>' + esc(bestSetText(p)) : ''}${p.pr ? '<br>★ personal record' : ''}`,
          })), { label: g.name + ' ' + METRICS[metric].label, overlay });
        };
        $('#metric-seg').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; metric = b.dataset.m; $$('#metric-seg button').forEach((x) => x.classList.toggle('on', x === b)); draw(); };
        $('#range-seg').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; range = b.dataset.r; $$('#range-seg button').forEach((x) => x.classList.toggle('on', x === b)); draw(); };
        draw();
        const how = app.querySelector('[data-act="howto"]'); if (how) how.onclick = () => openForm(g.name);
        app.querySelector('[data-act="rename"]').onclick = () => {
          openModal(`<h2>Rename exercise</h2><p class="muted small">Only changes how it is displayed here.</p><input id="rn" value="${esc(g.name)}" style="width:100%"><div class="actions"><button class="btn" data-x>Cancel</button><button class="btn primary" data-ok>Save</button></div>`, (m) => {
            m.querySelector('[data-x]').onclick = closeModal;
            m.querySelector('[data-ok]').onclick = async () => { const v = $('#rn').value.trim(); if (v) { S.names[key] = v; await C.saveAliases(); } closeModal(); route(); };
          });
        };
        $$('[data-act="unmerge"]').forEach((a) => a.onclick = async (e) => { e.preventDefault(); delete S.aliases[a.dataset.k]; await C.saveAliases(); toast('Merge undone'); route(); });
      },
    };
  }

  /* ---------- LOG ---------- */
  function logPage() {
    return {
      html: `<div class="page-head"><h1>Log</h1><span class="muted small" id="log-count"></span></div>
        <input class="search wide" id="log-q" type="search" placeholder="Search days, exercises, notes" aria-label="Search the log" autocomplete="off">
        <div id="log-list"></div>`,
      mount() {
        const draw = () => {
          const q = $('#log-q').value.trim().toLowerCase();
          const rows = S.sessions.filter((s) => !q || s.exercises.some((e) => e.name.toLowerCase().includes(q) || (e.raw || '').toLowerCase().includes(q)) || (s.label || '').toLowerCase().includes(q) || (s.note || '').toLowerCase().includes(q) || s.date.includes(q)).slice().reverse();
          $('#log-count').textContent = `${rows.length} day${rows.length === 1 ? '' : 's'}`;
          const perMonth = new Map(); rows.forEach((s) => perMonth.set(s.date.slice(0, 7), (perMonth.get(s.date.slice(0, 7)) || 0) + 1));
          let html = '', cur = '';
          rows.slice(0, 500).forEach((s) => {
            const mk = s.date.slice(0, 7), dt = C.parseISO(s.date), sets = s.exercises.reduce((a, e) => a + e.sets.length, 0), n = perMonth.get(mk);
            if (mk !== cur) { cur = mk; html += `${html ? '</ul></div>' : ''}<div class="month"><span>${C.MONTHS[+mk.slice(5) - 1]} ${mk.slice(0, 4)}</span><small>${n} workout${n === 1 ? '' : 's'}</small></div><div class="card"><ul class="list">`; }
            const names = s.exercises.map((e) => P.tidyName(e.name)), tags = soreTag(s);
            html += `<li><a class="row lrow" href="#/day/${s.date}"><span class="ld"><b>${dt.getUTCDate()}</b><small>${WD[dt.getUTCDay()].slice(0, 3)}</small></span><span class="lm"><span class="name">${esc(s.label || (names[0] || 'Workout'))}</span><small>${esc(names.slice(0, 4).join(', '))}${names.length > 4 ? ` +${names.length - 4}` : ''}</small>${tags ? `<span class="ltags">${tags}</span>` : ''}</span><span class="lx"><b>${sets || s.exercises.length}</b><small>${sets ? 'sets' : 'items'}</small>${s.mins ? `<small>${esc(s.mins)} min</small>` : ''}</span></a></li>`;
          });
          $('#log-list').innerHTML = html ? html + '</ul></div>' : '<div class="empty">No days match.</div>';
        };
        $('#log-q').addEventListener('input', draw);
        draw();
      },
    };
  }

  /* ---------- DAY ---------- */
  function exerciseEditor(date, idx) {
    const ex = idx == null ? null : S.byDate.get(date).exercises[idx];
    const start = ex ? (ex.raw || `${ex.name} ${C.setsToText(ex.sets)}`) : '';
    openModal(`<h2>${ex ? 'Edit exercise' : 'Add exercise'}</h2>
      <p class="muted small">Type it any way you like — e.g. <code>Leg press 80-100kgs 15r, 12r, 10f</code>. The preview shows how it is understood.</p>
      <textarea id="ed" rows="6" spellcheck="false">${esc(start)}</textarea>
      <div id="prev" style="margin-top:10px"></div>
      <div class="actions">${ex ? '<button class="btn danger" data-del style="margin-right:auto">Delete</button>' : ''}<button class="btn" data-x>Cancel</button><button class="btn primary" data-ok>Save</button></div>`, (m) => {
      const parse = () => {
        const day = P.parseDayBody($('#ed').value.split('\n'));
        if (!day.exercises.length && day.label) day.exercises.push({ name: day.label, sets: [], raw: day.label });
        return day.exercises;
      };
      const prev = () => {
        const exs = parse();
        $('#prev').innerHTML = exs.length ? exs.map((e) => `<div class="ex-card"><b>${esc(P.tidyName(e.name))}</b>${e.check ? ' <span class="flag">check</span>' : ''}<div class="sets">${fmtSets(e.sets, e) || '<span class="muted">no sets understood</span>'}</div></div>`).join('') : '<span class="muted">Nothing yet.</span>';
      };
      $('#ed').addEventListener('input', prev); prev();
      m.querySelector('[data-x]').onclick = closeModal;
      const del = m.querySelector('[data-del]');
      // a backup sync may have swapped the data while this was open: find the same day and exercise again
      const now = () => { const s = S.byDate.get(date), same = (e) => !!(e && ex && e.name === ex.name && e.raw === ex.raw); if (!s || !ex) return { s, at: -1 }; return { s, at: same(s.exercises[idx]) ? idx : s.exercises.findIndex(same) }; };
      const gone = () => { closeModal(); toast('This day changed on another device. Nothing was saved.'); route(); };
      if (del) del.onclick = async () => { const { s, at } = now(); if (!s || at < 0) { gone(); return; } s.exercises.splice(at, 1); s.edited = true; await C.saveSessions(); closeModal(); toast('Exercise deleted'); route(); };
      m.querySelector('[data-ok]').onclick = async () => {
        const exs = parse(), { s, at } = now();
        if (!exs.length) { closeModal(); return; }
        if (!s || (ex && at < 0)) { gone(); return; }
        exs.forEach((e) => { delete e.check; });
        // the text has no straps / wraps words for what the app logged, so carry them over set by set
        const nu = exs[0];
        if (ex && exs.length === 1 && !C.supportFromText([nu.raw, nu.name, nu.note].join(' ')).length) {
          if (ex.sets.some((x) => Array.isArray(x.sup))) {
            nu.sets.forEach((x, j) => { const o = ex.sets[j]; if (o && Array.isArray(o.sup)) x.sup = o.sup.slice(); });
            nu.support = ['straps', 'wraps'].filter((k) => nu.sets.some((x) => x.sup && x.sup.includes(k)));
          } else if (Array.isArray(ex.support)) nu.support = ex.support.slice();
        }
        if (!ex) s.exercises.push(...exs); else s.exercises.splice(at, 1, ...exs);
        s.edited = true;
        await C.saveSessions(); closeModal(); toast('Saved'); route();
      };
    });
  }

  function dayPage(date) {
    const s = S.byDate.get(date);
    if (!s) return { html: `<div class="empty">No workout on ${esc(date)}. <a class="btn primary" href="#/today?date=${esc(date)}">Add one</a></div>` };
    const idx = S.sessions.indexOf(s);
    const prevS = S.sessions[idx - 1], nextS = S.sessions[idx + 1];
    const html = `
      <div class="back-row"><a class="icon-btn" href="#/log" aria-label="Back to the log">${BACK}</a><span></span>${prevS ? `<a class="btn sm" href="#/day/${prevS.date}">‹ ${esc(fmtDate(prevS.date, false))}</a>` : ''}${nextS ? `<a class="btn sm" href="#/day/${nextS.date}">${esc(fmtDate(nextS.date, false))} ›</a>` : ''}</div>
      <div class="page-head"><div><h1>${esc(fmtDay(s.date))}</h1><div class="muted small">${s.label ? esc(s.label) + ' · ' : ''}${s.exercises.length} exercise${s.exercises.length === 1 ? '' : 's'}${s.mins ? ` · ${esc(s.mins)} min` : ''}${s.srcNote ? ' · from note “' + esc(s.srcNote.replace(/\.json$/, '')) + '”' : ''}</div></div>
        <div class="actions-inline"><button class="btn sm" data-act="meta">Edit date / label</button><button class="btn sm primary" data-act="addex">+ Exercise</button></div></div>
      ${s.dateFixed ? `<div class="notice" style="margin-bottom:10px">This day was written as <b>${esc(s.rawDate)}</b> in your note, which looked like a typo, so it was filed under ${esc(fmtDate(s.date))}. Use “Edit date / label” if that is wrong.</div>` : ''}
      ${s.note ? `<div class="muted small" style="margin-bottom:8px">Note: ${esc(s.note)}</div>` : ''}
      ${C.sessionMuscles(s).length ? `<div class="card" style="margin-bottom:12px"><h2>Soreness next day</h2><p class="small muted" style="margin:0 0 10px">Feeling a muscle the day after means that session did its job.</p>${C.sessionMuscles(s).map((m) => soreRow(s, m)).join('')}</div>` : ''}
      <div class="card">${s.exercises.length ? s.exercises.map((e, i) => {
        const g = S.G.get(C.keyOf(e.name));
        const pr = g && g.series.find((p) => p.date === date && p.pr);
        return `<div class="ex-card"><div class="head"><a href="#/exercise/${g ? encodeURIComponent(g.key) : ''}">${esc(P.tidyName(e.name))}</a>${pr ? '<span class="chip pr">★ PR</span>' : ''}${C.supportChips(e, s)}<button class="btn sm" data-act="edit" data-i="${i}">Edit</button></div>
          <div class="sets">${fmtSets(e.sets, e) || '<span class="muted">no sets recorded</span>'}</div>${e.note ? `<div class="muted small">${esc(e.note)}</div>` : ''}${e.check ? '<div class="flag">Couldn’t fully read this line — tap Edit to fix.</div>' : ''}
          ${e.raw && s.src !== 'app' ? `<details><summary class="muted small" style="cursor:pointer">original text</summary><div class="raw">${esc(e.raw)}</div></details>` : ''}</div>`;
      }).join('') : '<div class="empty">No exercises. Tap “+ Exercise”.</div>'}</div>
      ${s.rawText ? `<details style="margin-top:12px"><summary class="muted small" style="cursor:pointer">Whole day as written in Keep</summary><div class="raw card">${esc(s.rawText)}</div></details>` : ''}
      <p style="margin-top:14px"><button class="btn sm danger" data-act="delday">Delete this day</button></p>`;
    return {
      html,
      mount() {
        app.onclick = async (e) => {
          const b = e.target.closest('[data-act]'); if (!b) return;
          const act = b.dataset.act;
          if (act === 'sore') { await handleSore(b); route(); }
          else if (act === 'edit') exerciseEditor(date, +b.dataset.i);
          else if (act === 'addex') exerciseEditor(date, null);
          else if (act === 'delday') {
            openModal(`<h2>Delete ${esc(fmtDay(date))}?</h2><p class="muted">This removes the day and ${s.exercises.length === 1 ? 'its exercise' : `its ${s.exercises.length} exercises`} from the app.${s.src === 'keep' ? ' Your Keep notes are untouched.' : ''}</p><div class="actions"><button class="btn" data-x>Cancel</button><button class="btn danger" data-ok>Delete</button></div>`, (m) => {
              m.querySelector('[data-x]').onclick = closeModal;
              m.querySelector('[data-ok]').onclick = async () => { S.sessions = S.sessions.filter((x) => x.date !== date); await C.saveSessions(); closeModal(); toast('Day deleted'); location.hash = '#/log'; };
            });
          } else if (act === 'meta') {
            openModal(`<h2>Date & label</h2><div class="form-row"><label class="field"><span>Date</span><input type="date" id="md" value="${esc(s.date)}"></label><label class="field"><span>Label (e.g. Legs)</span><input id="ml" value="${esc(s.label || '')}"></label></div><div class="actions"><button class="btn" data-x>Cancel</button><button class="btn primary" data-ok>Save</button></div>`, (m) => {
              m.querySelector('[data-x]').onclick = closeModal;
              m.querySelector('[data-ok]').onclick = async () => {
                const s = S.byDate.get(date), nd = $('#md').value; // looked up again: a sync may have swapped the data
                if (!s) { closeModal(); route(); return; }
                if (nd && nd !== s.date && S.byDate.has(nd)) { toast('There is already a workout on that date'); return; }
                if (nd) { s.date = nd; s.dateFixed = null; }
                s.label = $('#ml').value.trim(); s.edited = true;
                await C.saveSessions(); closeModal(); location.hash = '#/day/' + s.date; route();
              };
            });
          }
        };
      },
    };
  }

  /* Rest stopwatch: a bar that is always on screen while you train. One tap starts it, it
     starts by itself when you tick a set, and it keeps time even if the phone locks or the
     page reloads (the start time is saved, not a counter). */
  const SW_KEY = 'lastset:rest';
  const SW = (() => { try { const v = JSON.parse(localStorage.getItem(SW_KEY) || 'null'); if (v && typeof v.t0 === 'number') return { run: !!v.run, t0: v.t0, acc: +v.acc || 0, goal: +v.goal || 0 }; } catch (e) { /* ignore */ } return { run: false, t0: 0, acc: 0, goal: 0 }; })();
  const swSave = () => { try { localStorage.setItem(SW_KEY, JSON.stringify(SW)); } catch (e) { /* ignore */ } };
  const swMs = () => Math.max(0, SW.acc + (SW.run ? Date.now() - SW.t0 : 0));
  const fmtSW = (ms) => { const s = Math.floor(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
  // a rest left running for hours (forgot to stop it) is not a rest any more
  if (SW.run && swMs() > 3 * 3600 * 1000) { SW.run = false; SW.acc = 0; swSave(); }
  let swTick = null, restBuzz = true;
  function paintRest() {
    const bar = $('#restbar'); if (!bar) return;
    const ms = swMs(), goal = (SW.goal || restGoal()) * 1000, full = ms >= goal; // the rest of the exercise you just did
    bar.classList.toggle('running', SW.run);
    bar.classList.toggle('rested', full);
    $('#rb-clock').textContent = fmtSW(ms);
    $('#rb-label').textContent = !ms && !SW.run ? 'Tap to start rest' : !SW.run ? 'Paused · tap to go on' : full ? 'Rested. Next set!' : `Resting · aim for ${fmtSW(goal)}`;
    $('#rb-ring').style.strokeDashoffset = String(Math.round(94.2 * (1 - Math.min(1, ms / goal)) * 10) / 10);
    ['#rb-again', '#rb-skip'].forEach((b) => { $(b).hidden = !ms && !SW.run; });
    $('#rb-toggle').setAttribute('aria-pressed', String(SW.run));
    // a short buzz when the goal is reached, if the phone is in your hand
    if (SW.run && full && !restBuzz && ms - goal < 4000) { if (navigator.vibrate && document.visibilityState === 'visible') navigator.vibrate([90, 60, 90]); }
    restBuzz = full;
    paintFocusRest();
  }
  function swLoop() { clearInterval(swTick); swTick = SW.run ? setInterval(paintRest, 250) : null; paintRest(); }
  function swStart(fresh, goal) { if (fresh || !SW.run) { SW.acc = fresh ? 0 : swMs(); SW.t0 = Date.now(); } if (goal) SW.goal = goal; SW.run = true; swSave(); swLoop(); showTray(trayOn); }
  function swPause() { SW.acc = swMs(); SW.run = false; swSave(); swLoop(); showTray(trayOn); }
  function swReset() { SW.acc = 0; SW.t0 = Date.now(); SW.run = false; swSave(); swLoop(); showTray(trayOn); }
  const autoRest = () => S.prefs.autoRest !== false;
  function initRestBar() {
    const t = $('#rb-toggle'); if (!t) return;
    t.onclick = () => { if (SW.run) swPause(); else swStart(false); };
    $('#rb-again').onclick = () => swStart(true);
    $('#rb-skip').onclick = () => swReset();
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') swLoop(); });
    swLoop();
  }
  /* the rest bar is on the workout screen as soon as it has an exercise to enter, ready to tap (ticking a set
     starts it by itself), and on no other screen; it keeps timing in the background. */
  let trayOn = false;
  function showTray(on) {
    trayOn = on;
    const tray = $('#tray'); if (!tray) return;
    const vis = on && (SW.run || swMs() > 0 || !!(plan && plan.items.length));
    tray.hidden = !vis; document.body.classList.toggle('has-tray', vis);
  }

/* ---------- soreness check-in (next day) ---------- */
  function soreRow(s, m) {
    const cur = s.soreness && s.soreness[m];
    const lvl = C.SORE_LEVELS.find((l) => l.v === cur);
    return `<div class="sore-row"><div class="sore-name">${esc(m)}</div>
      <div class="sore-opts" role="group" aria-label="${esc(m)} soreness">${C.SORE_LEVELS.map((l) => `<button class="${cur === l.v ? 'on' : ''}" data-act="sore" data-d="${esc(s.date)}" data-m="${esc(m)}" data-v="${l.v}" aria-pressed="${cur === l.v}">${l.label}</button>`).join('')}</div>
      ${lvl ? `<div class="sore-note ${lvl.v >= 2 ? 'good' : ''}">${esc(lvl.note)}</div>` : ''}</div>`;
  }
  const soreTag = (s) => Object.entries(s.soreness || {}).filter(([, v]) => v >= 1).map(([m, v]) => `<span class="sore-tag v${v}">${esc(m)} ${esc(C.SORE_LEVELS[v].label.toLowerCase())}</span>`).join('');
  async function handleSore(b) {
    const d = b.dataset.d, m = b.dataset.m, v = +b.dataset.v;
    const s = S.byDate.get(d); if (!s) return;
    const same = s.soreness && s.soreness[m] === v;
    await C.setSoreness(d, m, same ? null : v);
    if (!same) toast(`${m}: ${C.SORE_LEVELS[v].label.toLowerCase()}. ${C.SORE_LEVELS[v].note}`);
  }

  /* ---------- TODAY: the workout plan for a day, kept on this device until it is finished ---------- */
  let plan = null;
  // what the Today screen was drawn from, so a sync that brings new data can redraw it
  let todaySig = '';
  const dataSig = () => { const l = S.sessions[S.sessions.length - 1]; return `${S.sessions.length}|${S.metaTime || 0}|${l ? l.date + ':' + (l.mtime || 0) : ''}`; };
  const STEP = { kg: 2.5, db: 2.5, bb: 2.5, kb: 2, lb: 5, stack: 1, plate: 1 };
  const stepOf = (u) => STEP[u] || 2.5;
  const r2 = (n) => Math.round(n * 100) / 100;
  const savePlan = () => { try { localStorage.setItem('iron-log:plan', JSON.stringify(plan)); } catch (e) { /* ignore */ } };
  function loadPlan() {
    const t = C.todayISO();
    if (!plan) { try { plan = JSON.parse(localStorage.getItem('iron-log:plan') || 'null'); } catch (e) { plan = null; } }
    const started = plan && plan.items && (plan.items.some((i) => i.done || i.sets.some((s) => s.done)) || (plan.active && plan.t0 && Date.now() - plan.t0 < 12 * 3600e3));
    if (!plan || !plan.items || (plan.date < t && !started)) plan = { date: t, muscles: [], items: [] };
    if (!plan.dismissed) plan.dismissed = [];
    // straps / wrist wraps used to be one switch per exercise (plus one for the whole workout); they now live on each set
    plan.items.forEach((it) => {
      if (it.straps === undefined && it.wraps === undefined) return;
      if (!it.cardio) it.sets.forEach((s) => { if (s.straps === undefined) s.straps = !!it.straps; if (s.wraps === undefined) s.wraps = !!it.wraps; });
      delete it.straps; delete it.wraps;
    });
    delete plan.support;
    return plan;
  }

  const blankSet = () => ({ w: '', r: '', f: false, done: false, base: null, straps: false, wraps: false });
  const setSupList = (s) => [...(s.straps ? ['straps'] : []), ...(s.wraps ? ['wraps'] : [])];

  function buildItem(name, date, muscle, always) {
    const key = C.keyOf(name), g = S.G.get(key), lp = g ? C.lastPerformance(key, date) : null;
    const it = { name: g ? g.name : name, muscle: muscle || C.muscleOf(name), unit: 'kg', sets: [], lastDate: lp ? lp.date : null, lastHtml: lp ? fmtSets(lp.ex.sets, lp.ex) : '', hint: '', always: !!always };
    if (!lp) it.unit = C.defaultUnitFor(name);
    if ((g && g.hasMinutes && !g.hasWeight && !g.hasReps) || (!g && C.muscleOf(name) === 'Cardio')) {
      it.cardio = true; it.minutes = lp && lp.ex.minutes != null ? lp.ex.minutes : ''; it.done = false;
      return it;
    }
    if (lp) {
      const work = lp.ex.sets.filter((s) => !s.warm), src = work.length ? work : lp.ex.sets;
      const u = (src.find((s) => s.u) || {}).u; if (u && STEP[u]) it.unit = u;
      // each set starts with the straps / wraps you used on that set last time
      it.sets = src.filter((s) => s.r != null || s.w != null).map((s) => {
        const sup = C.setSupport(s, lp.ex, lp.session);
        return { w: s.w == null ? '' : s.w, r: s.r == null ? '' : s.r, f: !!s.f, done: false, base: s.w == null ? null : s.w, pw: s.w == null ? null : s.w, pr: s.r == null ? null : s.r, straps: sup.includes('straps'), wraps: sup.includes('wraps') };
      });
      // today's target from the progression model (core.js liftTarget)
      const tg = C.liftTarget(key, date);
      if (tg) it.target = { u: it.unit, w: tg.w, r: tg.r, lastW: tg.last.w, rHi: tg.rHi, kind: tg.kind, why: tg.why, plateau: tg.plateau, perMonth: tg.trend ? r2(tg.trend.perMonth) : null };
    }
    if (!it.sets.length) it.sets = [0, 1, 2].map(blankSet);
    const tp = typePlan(), wp = myPlan();
    if (!lp && tp) it.hint = `New exercise: start light. Aim for ${wp ? wp.sets : tp.plan.sets} sets of ${tp.plan.reps} reps with ${tp.plan.rest} rest.`;
    return it;
  }

  /* the target box shown on an exercise (Today) or on its progress page */
  function targetBox(t, unit, withButton, used) {
    const pm = t.perMonth == null ? null : Math.round(Math.abs(t.perMonth) * 10) / 10;
    const tu = ['db', 'bb', 'kb'].includes(unit) ? 'kg' : unit; // dumbbell / barbell / kettlebell weights are kg
    const trend = pm == null ? '' : pm < 0.5 ? 'Est. 1RM is holding steady lately.' : `Est. 1RM ${t.perMonth > 0 ? 'up' : 'down'} about ${num(pm)} ${tu} a month lately.`;
    return `<div class="target${t.plateau ? ' is-plateau' : ''}">
      <div class="t-top"><span class="t-lbl">${withButton ? 'Today’s target' : 'Next target'}</span><b class="t-val">${esc(num(t.w))} ${esc(unit)} × ${t.r}${t.kind === 'sets' ? ' <small>every set</small>' : ''}</b>
        ${withButton && t.kind !== 'match' ? `<button class="btn sm${used ? ' on' : ''}" data-act="usetarget">${used ? '✓ Filled in' : 'Use'}</button>` : ''}</div>
      <div class="t-why">${esc(t.why)}${trend ? ' ' + esc(trend) : ''}</div>
      ${t.plateau ? '<div class="t-plateau">No new best in your last 5 sessions. A lighter week, about 10% less, often gets progress going again.</div>' : ''}
    </div>`;
  }

  /* Muscle freshness: how recovered each group is, from the days since you last trained it against a usual
     recovery time (big groups 3 days, smaller ones 2), held back a little if you said it was very sore. */
  const RECOVERY = { Chest: 3, Back: 3, Legs: 3, Shoulders: 2, Arms: 2, Abs: 1.5, Neck: 1.5 };
  function freshness(m, last, today) {
    if (!RECOVERY[m] || !last[m]) return null; // never trained: nothing to measure yet
    let f = Math.min(1, Math.max(0, C.daysBetween(last[m], today)) / RECOVERY[m]);
    const s = S.byDate.get(last[m]), sore = s && s.soreness ? s.soreness[m] : null;
    if (f < 1 && sore >= 2) f *= sore >= 3 ? 0.75 : 0.9;
    return Math.round(f * 100);
  }
  const freshCls = (p) => (p >= 80 ? 'ok' : p >= 50 ? 'mid' : 'low');

  const wide = window.matchMedia('(min-width: 860px)'); // two columns on Home
  wide.addEventListener('change', () => { if (todayRender && $('.home')) todayRender(); });

  /* Two screens share #/today.
     Home: how recovered each muscle is, what to train, tips from your own numbers, your week.
     Workout: the sets you are logging, full screen, from Start until Finish (it keeps going while you look elsewhere). */
  let homeOpen = false;       // looking at Home while a workout is running
  const homeSel = new Set();  // muscles tapped on the recovery map, for a workout of your own choice
  let focusOn = false;        // one set at a time, full screen
  let todayRender = null;     // redraws whichever of the two is showing
  const WD = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const dayWord = (iso, today) => { const n = C.daysBetween(today, iso); return n === 0 ? 'today' : n === 1 ? 'tomorrow' : n === -1 ? 'yesterday' : Math.abs(n) < 7 ? WD[C.parseISO(iso).getUTCDay()] : fmtDate(iso, false); };
  const inWorkout = () => !!plan && (plan.items.length > 0 || !!plan.active);
  const setsDone = () => plan.items.reduce((a, i) => a + (i.cardio ? (i.done ? 1 : 0) : i.sets.filter((s) => s.done).length), 0);
  const setsAll = () => plan.items.reduce((a, i) => a + (i.cardio ? 1 : i.sets.length), 0);
  const workoutName = () => plan.dayType || plan.muscles.join(' + ') || 'Workout';
  const doneItem = (it) => (it.cardio ? it.done : it.sets.length > 0 && it.sets.every((s) => s.done));
  const started = (it) => (it.cardio ? it.done : it.sets.some((s) => s.done));
  /* the exercise you are on: the first one part-done, else the first not started */
  const curIndex = () => { const a = plan.items.findIndex((it) => started(it) && !doneItem(it)); return a >= 0 ? a : plan.items.findIndex((it) => !doneItem(it)); };
  const fmtClock = (ms) => { const s = Math.max(0, Math.floor(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60; return `${h ? h + ':' + String(m).padStart(2, '0') : m}:${String(s % 60).padStart(2, '0')}`; };
  /* time since Start (also past midnight); not for a day being filled in later, or a workout left open for hours */
  const clockMs = () => (plan.t0 && plan.date === C.isoOf(new Date(plan.t0)) && Date.now() - plan.t0 < 6 * 3600e3 ? Date.now() - plan.t0 : 0);
  /* the rest to aim for, in seconds: the middle of your plan's range ("60–90 s", "2–3 min"), else 90 s */
  function restGoal() {
    const r = (myPlan() || {}).rest || (typePlan() ? typePlan().plan.rest : ''), n = (String(r).match(/\d+(\.\d+)?/g) || []).map(Number);
    return n.length ? Math.round((n.reduce((a, b) => a + b, 0) / n.length) * (/min/.test(r) ? 60 : 1)) : 90;
  }
  /* the rest you aim for after a set of this exercise, in seconds: your own choice for it, else the plan's */
  const restOf = (it) => { const r = S.prefs.rest && S.prefs.rest[C.keyOf(it.name)]; return r > 0 ? r : restGoal(); };
  const fmtRest = (sec) => (sec % 60 ? `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}` : `${sec / 60} min`);
  /* supersets: exercises that share a letter are done back to back; the rest comes after the last of them */
  const ssNext = (it) => { if (!it.ss) return null; const i = plan.items.indexOf(it); return plan.items.slice(i + 1).find((x) => x.ss === it.ss && !doneItem(x)) || null; };
  /* after a set is ticked: rest (the exercise's own rest), unless a superset partner comes next */
  function afterSet(it) {
    const nx = ssNext(it);
    if (nx) { toast(`Superset: now ${nx.name}`); return; }
    if (autoRest()) swStart(true, restOf(it));
  }
  const prevTxt = (s) => {
    const w = 'pw' in s ? s.pw : s.base, r = 'pr' in s ? s.pr : null;
    return w == null && r == null ? '—' : `${w == null ? '' : num(w)}${r == null ? '' : ' × ' + num(r)}`.trim();
  };
  const unitName = (u) => ({ db: 'db', bb: 'bb', kb: 'kb', stack: 'stack', plate: 'plate', lb: 'lb' }[u] || 'kg');
  const TICK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5 9.5 17 19 7.5"/></svg>';
  const CHEV = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>';
  const BACK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>';
  const DOTS = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h.01M12 12h.01M19 12h.01"/></svg>';
  const PLUS = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>';
  const FOCUS = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9V5.5A1.5 1.5 0 0 1 5.5 4H9M15 4h3.5A1.5 1.5 0 0 1 20 5.5V9M20 15v3.5a1.5 1.5 0 0 1-1.5 1.5H15M9 20H5.5A1.5 1.5 0 0 1 4 18.5V15"/><circle cx="12" cy="12" r="3"/></svg>';
  const BIN = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V4.5h6V7M6.5 7l1 12.5h9l1-12.5M10 11v5.5M14 11v5.5"/></svg>';
  const CAL = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M9 3v4M15 3v4"/></svg>';

  /* keeps the screen on while you lift (Settings can switch it off). The browser drops it when you leave the app. */
  let wake = null;
  const wantAwake = () => S.prefs.awake !== false && inWorkout() && !homeOpen && document.body.classList.contains('in-workout');
  async function keepAwake() {
    try {
      if (!('wakeLock' in navigator)) return;
      if (wantAwake() && document.visibilityState === 'visible') { if (!wake || wake.released) wake = await navigator.wakeLock.request('screen'); }
      else if (wake) { const w = wake; wake = null; await w.release(); }
    } catch (e) { /* not allowed right now (battery saver): the workout still works */ }
  }
  document.addEventListener('visibilitychange', () => keepAwake());

  /* the mini bar on other screens while a workout is running */
  function paintResume(path) {
    const el = $('#resume'); if (!el) return;
    if (!plan) loadPlan();
    const on = !['', 'today', 'add', 'welcome', 'body'].includes(path || '') && inWorkout() && (plan.date === C.todayISO() || clockMs() > 0);
    el.hidden = !on; document.body.classList.toggle('has-resume', on);
    if (on) el.innerHTML = `<span class="rs-dot" aria-hidden="true"></span><span class="rs-t"><b>${esc(workoutName())}</b><small>${setsDone()} of ${setsAll()} sets${clockMs() ? ' · ' + fmtClock(clockMs()) : ''}</small></span><span class="rs-go">Resume</span>`;
  }

  function todayPage(query) {
    loadPlan();
    // deep links: #/today?ex=<exercise key>&date=YYYY-MM-DD
    const qs = new URLSearchParams(query || '');
    const qd = qs.get('date');
    if (qd && /^\d{4}-\d{2}-\d{2}$/.test(qd) && qd !== plan.date) {
      if (inWorkout()) toast('Finish the workout in progress first'); // never thrown away by a link
      else Object.assign(plan, { date: qd, items: [], muscles: [], dayType: '', active: false });
    }
    if (qs.get('ex')) {
      const g = S.G.get(qs.get('ex'));
      if (g && !plan.items.some((i) => C.keyOf(i.name) === g.key)) { plan.items.push(buildItem(g.name, plan.date)); plan.t0 = plan.t0 || Date.now(); }
      homeOpen = false;
    }
    if (query) { savePlan(); try { history.replaceState(null, '', '#/today'); } catch (e) { /* ignore */ } }
    let finishing = false;
    let predSel = null; // { id, alt } when you pick another day type or version on the Up next card
    let planSel = null; // a day of your weekly plan picked instead of the suggested one
    let scrollNext = false; // after finishing an exercise, bring the next one into view

    const agoDays = (d) => { const n = C.daysBetween(d, C.todayISO()); return n <= 0 ? 'today' : n === 1 ? 'yesterday' : n + ' days ago'; };
    const lastShort = (name) => {
      const lp = C.lastPerformance(C.keyOf(name), plan.date);
      if (!lp) return 'new';
      if (lp.ex.minutes != null && !lp.ex.sets.length) return lp.ex.minutes + ' min';
      const work = lp.ex.sets.filter((s) => !s.warm);
      const top = (work.length ? work : lp.ex.sets).reduce((a, s) => (!a || (s.w || 0) > (a.w || 0) ? s : a), null);
      if (!top) return '';
      const w = wStr(top), r = /\d/.test(C.repStr(top) || '') ? C.repStr(top) : '';
      return `${w ? w + (r ? ' × ' : '') : ''}${r || ''}`;
    };

    const render = () => { if (inWorkout() && !homeOpen) workoutScreen(); else homeScreen(); };
    todayRender = render;

    /* ================= HOME ================= */
    /* what to train: learned from your history, else the next day of your weekly plan */
    function suggestion() {
      const pr = C.predictDay(plan.date);
      if (!pr) {
        const wp = myPlan(); if (!wp) return null;
        const nd = wp.days.length, pf = profile();
        const doneSince = S.sessions.filter((x) => x.exercises.length && x.date >= (pf.start || '0000') && x.date < plan.date).length;
        const due = wp.days[doneSince % nd], day = (planSel && wp.days.find((x) => x.n === planSel)) || due;
        return {
          eyebrow: `Your plan · day ${day.n} of ${nd}`, title: day.name, groups: day.groups, names: day.exercises,
          why: `${esc(day.groups.join(', '))}. ${wp.sets} sets of ${wp.reps} reps, ${wp.rest} rest.${day.cardio ? ' Cardio at the end.' : ''}`,
          start: `data-act="useplan" data-n="${day.n}"`,
          others: wp.days.filter((x) => x.n !== day.n).map((x) => `<button class="pchip" data-act="planpick" data-n="${x.n}">Day ${x.n}<small>${esc(x.name)}</small></button>`),
        };
      }
      const all = [pr.pick, ...pr.others];
      const day = (predSel && all.find((x) => x.id === predSel.id)) || pr.pick;
      const useAlt = !!(predSel && predSel.id === day.id && predSel.alt && day.alt);
      const ver = useAlt ? day.alt : day.base, other = useAlt ? day.base : day.alt, isPick = day.id === pr.pick.id;
      const why = isPick
        ? (pr.reason === 'after' ? `You usually train ${esc(day.name)} after ${esc(pr.after)}.` : `${esc(day.name)} is the day you have gone longest without.`)
        : `Last done ${esc(agoDays(day.last))}.`;
      const note = day.alternating && !useAlt ? `You switch between two versions. This is the one from ${esc(dayWord(ver.date, C.todayISO()))}.` : '';
      return {
        eyebrow: isPick ? 'Up next' : 'Your pick', title: day.name, groups: day.name.split(' + '), names: ver.names, why, note,
        start: `data-act="usepred" data-id="${day.id}" data-alt="${useAlt ? 1 : 0}"`,
        others: [
          ...(other ? [`<button class="pchip" data-act="predalt" data-id="${day.id}" data-alt="${useAlt ? 0 : 1}">Other version<small>${esc(fmtDate(other.date, false))}</small></button>`] : []),
          ...all.filter((x) => x.id !== day.id).map((x) => `<button class="pchip" data-act="predpick" data-id="${x.id}">${esc(x.name)}<small>${esc(agoDays(x.last))}</small></button>`),
        ],
      };
    }

    /* short tips worked out from your own log, most useful first */
    function coachTips(sug, last, today) {
      const tips = [], used = new Set();
      const D = (iso) => dayWord(iso, today);
      if (sug) {
        const lift = sug.names.map((n) => C.keyOf(n)).map((k) => ({ k, g: S.G.get(k), t: C.liftTarget(k) })).filter((x) => x.g && x.t && x.t.kind !== 'back');
        const main = lift.find((x) => x.t.kind === 'weight') || lift[0];
        if (main) {
          const t = main.t, u = ['db', 'bb', 'kb'].includes(t.unit) ? 'kg' : t.unit;
          tips.push({ ic: 'aim', html: `<b>${esc(main.g.name)}</b><span>Last time ${esc(num(t.last.w))} ${esc(u)} × ${esc(t.last.r)}. Aim for <b class="hl">${esc(num(t.w))} ${esc(u)} × ${esc(t.r)}</b>.</span>`, spark: C.sparkline(main.g.series.slice(-10).map((p) => p.best1), 84, 30) });
          used.add(main.k);
        }
        const stuck = lift.find((x) => x.t.plateau && !used.has(x.k));
        if (stuck) tips.push({ ic: 'flat', html: `<b>${esc(stuck.g.name)} has stalled</b><span>No new best in 5 sessions. Go about 10% lighter today, then build back up.</span>` });
      }
      const tired = B.MAJOR.map((m) => [m, freshness(m, last, today)]).filter(([m, p]) => p != null && p < 60 && !(sug && sug.groups.includes(m))).sort((a, b) => a[1] - b[1]);
      if (tired.length) {
        const [m, p] = tired[0], ready = C.addDays(last[m], Math.ceil((RECOVERY[m] || 3) * 0.8));
        tips.push({ ic: 'rest', html: `<b>${esc(m)} is still recovering (${p}%)</b><span>Give it until ${esc(D(ready))}.</span>` });
      }
      const missed = B.MAJOR.filter((m) => last[m] && C.daysBetween(last[m], today) >= 12 && !(sug && sug.groups.includes(m)))[0];
      if (missed) tips.push({ ic: 'gap', html: `<b>${esc(missed)} needs a day</b><span>You last trained it ${C.daysBetween(last[missed], today)} days ago.</span>` });
      if (tips.length < 3) {
        let best = null;
        S.G.forEach((g) => { const p = g.series[g.series.length - 1]; if (p && p.pr && C.daysBetween(p.date, today) <= 2 && (!best || g.count > best.g.count)) best = { g, p }; });
        if (best) tips.push({ ic: 'star', html: `<b>New best: ${esc(best.g.name)}</b><span>${esc(bestSetText(best.p))} ${esc(D(best.p.date))}.</span>` });
      }
      return tips.slice(0, 3);
    }
    const TIP_IC = {
      aim: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/>', rest: '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>',
      flat: '<path d="M3 8c3 0 3 4 6 4s3-2 6-2 3 2 6 2"/><path d="M3 17h18"/>', gap: '<circle cx="12" cy="12" r="8"/><path d="M12 7.5V12l3 2"/>',
      star: '<path d="m12 4 2.4 5 5.6.7-4.1 3.8 1.1 5.5L12 16.3 7 19l1.1-5.5L4 9.7 9.6 9z"/>',
    };

    function weekCard(today) {
      const start = C.weekStart(today), days = Array.from({ length: 7 }, (_, i) => C.addDays(start, i));
      const has = new Set(S.sessions.filter((s) => s.exercises.length).map((s) => s.date)), done = days.filter((d) => has.has(d)).length;
      const goal = profile() && profile().days ? +profile().days : 0;
      let streak = 0, w = has.size && [...has].some((d) => d >= start) ? start : C.addDays(start, -7);
      const weeks = new Set([...has].map((d) => C.weekStart(d)));
      while (weeks.has(w)) { streak++; w = C.addDays(w, -7); }
      return `<section class="card week-card" aria-label="This week"><div class="wk-h"><h2>This week</h2><span class="small muted">${goal ? `${done} of ${goal} workouts` : `${done} workout${done === 1 ? '' : 's'}`}${streak > 1 ? ` · ${streak}-week streak` : ''}</span></div>
        <div class="wk7">${days.map((d) => {
          const ok = has.has(d), now = d === today, name = WD[C.parseISO(d).getUTCDay()];
          const dot = ok ? TICK : now ? '<i></i>' : '';
          const cell = `<span>${name[0]}</span><span class="wkd ${ok ? 'ok' : now ? 'now' : d > today ? 'next' : ''}">${dot}</span>`;
          return ok ? `<a href="#/day/${d}" aria-label="${name}: trained. Open it">${cell}</a>` : `<span class="wkc" aria-label="${name}: ${now ? 'today' : d > today ? 'coming up' : 'no workout'}">${cell}</span>`;
        }).join('')}</div></section>`;
    }

    function homeScreen() {
      workoutMode(false);
      const last = C.muscleLast(), today = C.todayISO(), running = inWorkout(), sess = S.byDate.get(plan.date);
      const isToday = plan.date === today || (running && clockMs() > 0); // a workout that runs past midnight is still now
      const fr = B.MAJOR.map((m) => [m, freshness(m, last, today)]);
      const known = fr.some(([, p]) => p != null), heat = Object.fromEntries(fr.filter(([, p]) => p != null).map(([m, p]) => [m, freshCls(p)]));
      const ago = (m) => { if (!last[m]) return 'not trained yet'; const d = C.daysBetween(last[m], today); return d === 0 ? 'trained today' : d === 1 ? 'trained yesterday' : `trained ${d} days ago`; };
      const sug = running || (sess && sess.exercises.length) ? null : suggestion();
      const sf = sug ? sug.groups.map((g) => freshness(g, last, today)).filter((p) => p != null) : [];
      const ready = sf.length ? sf.reduce((a, b) => a + b, 0) / sf.length : 100;
      const h1 = !isToday ? esc(fmtDay(plan.date)) : sess && sess.exercises.length ? 'Nice work today' : !known ? 'Let’s train' : ready >= 80 ? 'Ready to train' : ready >= 50 ? 'Train light' : 'Maybe rest';
      const d = C.parseISO(isToday ? today : plan.date);
      homeSel.forEach((m) => { if (!B.MAJOR.includes(m)) homeSel.delete(m); });

      const pend = C.pendingSoreness();
      const sore = !pend ? '' : (() => {
        const when = C.daysBetween(pend.session.date, today) === 1 ? 'yesterday' : WD[C.parseISO(pend.session.date).getUTCDay()];
        return `<section class="card sore"><h2>Sore after ${esc(when)}’s ${esc(pend.muscles.join(' + '))}?</h2>
          ${pend.muscles.map((m) => soreRow(pend.session, m)).join('')}
          <button class="linkbtn" data-act="soreskip" data-d="${esc(pend.session.date)}">Skip this time</button></section>`;
      })();
      const tips = isToday ? coachTips(sug, last, today) : [];

      app.innerHTML = `<div class="home">
        <header class="h-head"><div><div class="eyebrow">${isToday ? `${WD[d.getUTCDay()]} ${d.getUTCDate()} ${C.MONTHS[d.getUTCMonth()]}` : 'Filling in a past day'}</div><h1>${h1}</h1></div>
          <div class="h-act">${isToday || running ? '' : '<button class="btn sm" data-act="totoday">Back to today</button>'}<label class="icon-btn date-btn" title="Log another day">${CAL}<input type="date" id="t-date" value="${esc(plan.date)}" max="${today}" aria-label="Log another day"></label></div></header>
        ${running ? `<button class="card resume-card" data-act="resume"><span class="rs-dot" aria-hidden="true"></span><span class="rs-t"><b>${esc(workoutName())} in progress</b><small>${setsDone()} of ${setsAll()} sets done${clockMs() ? ' · ' + fmtClock(clockMs()) : ''}</small></span><span class="rs-go">Resume</span></button>` : ''}
        <section class="card map" aria-label="Recovery map">
          <div class="map-row">
            <div class="map-fig ${use3d ? 'is3d' : ''}" id="mq3d">${use3d ? '' : ['front', 'back'].map((v) => B.figure(v, { groups: homeSel, heat })).join('')}<span class="map-side l">Front</span><span class="map-side r">Back</span></div>
            <div class="map-list">${fr.map(([m, p]) => `<button type="button" class="mrow ${homeSel.has(m) ? 'on' : ''}" data-act="pickm" data-m="${m}" aria-pressed="${homeSel.has(m)}" aria-label="${m}: ${p == null ? 'no data yet' : p + '% fresh'}, ${ago(m)}"><span class="mr-t"><span>${m}</span><b>${p == null ? '–' : p + '%'}</b></span><span class="fbar ${p == null ? '' : freshCls(p)}"><i style="width:${p == null ? 0 : Math.max(4, p)}%"></i></span></button>`).join('')}</div>
          </div>
          <div class="map-foot">${mapFoot()}</div>
        </section>
        ${sug ? `<section class="card next2" aria-label="What to train">
          <div class="eyebrow hl">${sug.eyebrow}</div><h2 class="next-title">${esc(sug.title)}</h2>
          <p class="small muted next-why">${sug.why}</p>
          <button class="btn primary big" ${sug.start}>Start ${esc(sug.title)}</button>
          <details class="next-more"><summary>${sug.names.length} exercise${sug.names.length === 1 ? '' : 's'}<span class="muted">${esc(sug.names.join(', '))}</span></summary>
            ${sug.note ? `<p class="small muted">${sug.note}</p>` : ''}<ol class="next-list">${sug.names.slice(0, 14).map((n) => `<li><span class="nm">${esc(n)}</span><span class="lw">${esc(lastShort(n))}</span></li>`).join('')}</ol></details>
          ${sug.others.length ? `<div class="n-others" aria-label="Train something else">${sug.others.join('')}</div>` : ''}
        </section>` : ''}
        ${!hasWorkouts() && !myPlan() ? '<section class="card welcome"><h2>Welcome to LastSet</h2><p class="small" style="margin:0 0 12px">Tap the muscles you want to train on the body above, then Start. Or answer a few questions and get a weekly plan.</p><a class="btn sm primary" href="#/welcome/1">Build my weekly plan</a></section>' : ''}
        ${sess && sess.exercises.length ? loggedCard(sess, today) : ''}
        ${sore}
        ${tips.length ? `<section class="card coach" aria-label="Tips from your log"><h2>From your log</h2>${tips.map((t) => `<div class="ctip"><span class="tip-ic ${t.ic}"><svg viewBox="0 0 24 24" aria-hidden="true">${TIP_IC[t.ic]}</svg></span><div class="tip-t">${t.html}</div>${t.spark ? `<span class="tip-sp">${t.spark}</span>` : ''}</div>`).join('')}</section>` : ''}
        ${isToday && window.Diet ? window.Diet.todayCard(today) : ''}
        ${isToday ? weekCard(today) : ''}
        ${hasWorkouts() && !running ? installSlot('today') : ''}
        ${running ? '' : `<button class="btn dashed" data-act="empty">${PLUS} Start an empty workout</button>`}
        ${running || !window.Routines ? '' : `<button class="btn dashed" data-act="routines">Start from a routine${window.Routines.list().length ? ` (${window.Routines.list().length})` : ''}</button>`}
      </div>`;
      sideBySide();
      $('#t-date').onchange = (e) => { const v = e.target.value; if (!v || v > today) return; if (running && v !== plan.date) { toast('Finish the workout in progress first'); e.target.value = plan.date; return; } Object.assign(plan, { date: v, items: [], muscles: [], dayType: '', active: false }); savePlan(); render(); };
      app.onclick = onHomeTap;
      app.oninput = app.onchange = null;
      if (use3d) mountPicker3D(heat);
      todaySig = dataSig();
    }
    /* computers and tablets: two columns that each fill up on their own, the body on the left, what to do on the right */
    function sideBySide() {
      const h = $('.home'); if (!h || !wide.matches) return;
      const [a, b] = ['', ''].map(() => { const d = document.createElement('div'); d.className = 'h-col'; return d; });
      [...h.children].forEach((c) => { if (c.matches('.map, .coach, .logged')) a.append(c); else if (c.matches('.next2, .welcome, .sore, .week-card')) b.append(c); });
      (h.querySelector(':scope > .resume-card') || h.querySelector(':scope > .h-head')).after(a, b); // under the header, and under Resume when a workout runs
    }
    function loggedCard(sess, today) {
      const sets = sess.exercises.reduce((a, e) => a + e.sets.length, 0);
      return `<section class="card logged"><h2>Logged ${plan.date === today ? 'today' : 'this day'} <a class="small" href="#/day/${plan.date}">Open</a></h2>
        <p class="small muted" style="margin:-6px 0 8px">${sess.exercises.length} exercise${sess.exercises.length === 1 ? '' : 's'} · ${sets} set${sets === 1 ? '' : 's'}</p>
        ${sess.exercises.slice(0, 8).map((e) => { const g = S.G.get(C.keyOf(e.name)), pr = g && g.series.find((p) => p.date === plan.date && p.pr); return `<div class="lg-row"><span><b>${esc(P.tidyName(e.name))}</b>${pr ? ' <span class="chip pr">★ PR</span>' : ''}</span><span class="small muted">${fmtSets(e.sets, e) || 'no sets'}</span></div>`; }).join('')}</section>`;
    }
    // the 3D recovery map; falls back to the drawn figures without WebGL
    function mountPicker3D(heat) {
      const box = $('#mq3d'); if (!box) return;
      body3d().then((m) => m.mountPicker(box, { selected: homeSel, heat, onPick: (g) => { toggleSel(g); } }))
        .then((h) => { if (!h) return; if (!box.isConnected) { h.dispose(); return; } if (pickerHandle) pickerHandle.dispose(); pickerHandle = h; box.classList.add('ready'); })
        .catch((e) => { console.warn('LastSet 3D off:', e && e.message); use3d = false; if (box.isConnected) render(); });
    }
    function toggleSel(m) {
      if (homeSel.has(m)) homeSel.delete(m); else homeSel.add(m);
      if (!use3d || !pickerHandle || !$('.map-foot')) { const y = window.scrollY; homeScreen(); window.scrollTo(0, y); return; }
      pickerHandle.setSelected(homeSel);
      $$('.mrow').forEach((r) => { const on = homeSel.has(r.dataset.m); r.classList.toggle('on', on); r.setAttribute('aria-pressed', on); });
      $('.map-foot').innerHTML = mapFoot();
    }
    function mapFoot() {
      const last = C.muscleLast(), today = C.todayISO();
      if (!homeSel.size) {
        const known = B.MAJOR.some((m) => freshness(m, last, today) != null);
        return `<p class="map-key small muted">${known ? '<span class="k ok">Fresh</span><span class="k mid">Recovering</span><span class="k low">Tired</span>' : ''}<span>Tap muscles to pick your own workout</span></p>`;
      }
      const ago = (m) => (last[m] ? `${m} ${C.daysBetween(last[m], today) === 0 ? 'today' : agoDays(last[m])}` : `${m} not yet`);
      return `<div class="map-go"><span><b>${esc([...homeSel].join(' + '))}</b><small>Last trained: ${esc([...homeSel].map(ago).join(', '))}</small></span><button class="icon-btn" data-act="selclear" aria-label="Clear the picked muscles">✕</button><button class="btn primary" data-act="startsel">${inWorkout() ? 'Add' : 'Start'}</button></div>`;
    }
    function begin(name, muscles, names) {
      const going = inWorkout(); // adding to the workout in progress: its clock and name stay
      if (!going) Object.assign(plan, { muscles: [], dayType: '' });
      (muscles || []).forEach((m) => { if (!plan.muscles.includes(m)) plan.muscles.push(m); });
      (names || []).forEach((n) => { if (!plan.items.some((i) => C.keyOf(i.name) === C.keyOf(n))) plan.items.push(buildItem(n, plan.date)); });
      if (name && !(going && plan.dayType)) plan.dayType = name;
      if (!going || !plan.t0) plan.t0 = Date.now();
      plan.active = true; homeOpen = false; predSel = planSel = null; homeSel.clear();
      savePlan(); render(); window.scrollTo(0, 0);
    }
    /* a saved routine (routines.js): its exercises, as many sets as it had, and its supersets */
    function startRoutine(r) {
      begin(r.name, [...new Set(r.items.map((x) => C.muscleOf(x.name)).filter((m) => B.MAJOR.includes(m)))], r.items.map((x) => x.name));
      r.items.forEach((x) => {
        const it = plan.items.find((i) => C.keyOf(i.name) === C.keyOf(x.name)); if (!it || it.cardio || it.sets.some((q) => q.done)) return;
        while (it.sets.length < x.sets) { const l = it.sets[it.sets.length - 1]; it.sets.push(l ? { w: l.w, r: l.r, f: false, done: false, base: null, pw: null, pr: null, straps: !!l.straps, wraps: !!l.wraps } : blankSet()); }
        if (it.sets.length > x.sets) it.sets = it.sets.slice(0, x.sets);
        if (x.ss) it.ss = x.ss;
      });
      savePlan(); render();
    }
    function onHomeTap(e) {
      const b = e.target.closest('[data-act]'); if (!b) return;
      const act = b.dataset.act;
      if (act === 'pickm' || act === 'muscle') { toggleSel(b.dataset.m); return; }
      if (act === 'selclear') { const ms = [...homeSel]; ms.forEach(toggleSel); return; }
      if (act === 'startsel') { const ms = [...homeSel], going = inWorkout(); begin(ms.join(' + '), ms, ms.flatMap((m) => C.exercisesFor(m, plan.date)), ms); if (going) toast('Added to your workout'); return; }
      if (act === 'resume') { homeOpen = false; render(); window.scrollTo(0, 0); return; }
      if (act === 'empty') { begin('', []); addSheet(); return; }
      if (act === 'routines') { window.Routines.open({ start: startRoutine }); return; }
      if (act === 'totoday') { Object.assign(plan, { date: C.todayISO(), items: [], muscles: [], dayType: '', active: false }); savePlan(); render(); return; }
      if (act === 'predpick') { predSel = { id: +b.dataset.id, alt: false }; homeScreen(); return; }
      if (act === 'predalt') { predSel = { id: +b.dataset.id, alt: b.dataset.alt === '1' }; homeScreen(); return; }
      if (act === 'planpick') { planSel = +b.dataset.n; homeScreen(); return; }
      if (act === 'usepred') {
        const pr = C.predictDay(plan.date); if (!pr) return;
        const day = [pr.pick, ...pr.others].find((x) => x.id === +b.dataset.id); if (!day) return;
        const ver = b.dataset.alt === '1' && day.alt ? day.alt : day.base;
        begin(day.name, day.name.split(' + ').filter((m) => C.MUSCLES.includes(m)), ver.names);
      } else if (act === 'useplan') {
        const wp = myPlan(), day = wp && wp.days.find((x) => x.n === +b.dataset.n); if (!day) return;
        begin(day.name, day.groups.filter((m) => C.MUSCLES.includes(m)), [...day.exercises, ...(day.cardio ? ['Cycling'] : [])]);
      } else if (act === 'sore') handleSore(b).then(homeScreen);
      else if (act === 'soreskip') { const ss = S.byDate.get(b.dataset.d); if (ss) { ss.soreSkipped = true; ss.edited = true; C.saveSessions().then(homeScreen); } }
    }

    /* ================= WORKOUT ================= */
    function setRow(it, i, s, j, cur) {
      const auto = i === cur && j === it.sets.findIndex((x) => !x.done), open = it.openSet === undefined ? auto : it.openSet === j;
      const step = stepOf(it.unit), u = unitName(it.unit), w0 = 'pw' in s ? s.pw : s.base, sup = setSupList(s);
      const dlt = w0 != null && s.w !== '' && +s.w !== w0 ? r2(+s.w - w0) : 0;
      return `<div class="qr ${s.done ? 'is-done' : ''} ${auto ? 'is-next' : ''} ${open ? 'is-open' : ''}" data-s="${j}">
        <button type="button" class="qn" data-act="openrow" aria-expanded="${open}" aria-label="Set ${j + 1}. ${open ? 'Hide' : 'Show'} plus, minus, straps and delete">${j + 1}</button>
        <span class="qp">${prevTxt(s)}</span>
        <input class="qi" data-f="w" inputmode="decimal" maxlength="6" autocomplete="off" value="${esc(s.w)}" placeholder="–" aria-label="Set ${j + 1} weight, ${u}">
        <input class="qi" data-f="r" inputmode="numeric" maxlength="4" autocomplete="off" value="${esc(s.r)}" placeholder="–" aria-label="Set ${j + 1} reps">
        <label class="chk"><input type="checkbox" data-f="done" ${s.done ? 'checked' : ''} aria-label="Set ${j + 1} done"><span>${TICK}</span></label>
        ${open ? `<div class="qx"><div class="qsteps">
            <div class="qstep"><button type="button" data-act="wdec" aria-label="${step} less">−${step}</button><span>${u}</span><button type="button" data-act="winc" aria-label="${step} more">+${step}</button></div>
            <div class="qstep"><button type="button" data-act="rdec" aria-label="One rep less">−1</button><span>reps</span><button type="button" data-act="rinc" aria-label="One rep more">+1</button></div></div>
          <div class="qmore"><button type="button" class="supbtn mini ${s.straps ? 'on' : ''}" data-act="sstraps" aria-pressed="${!!s.straps}">Straps</button><button type="button" class="supbtn mini ${s.wraps ? 'on' : ''}" data-act="swraps" aria-pressed="${!!s.wraps}">Wrist wraps</button><button type="button" class="supbtn mini ${s.drop ? 'on' : ''}" data-act="sdrop" aria-pressed="${!!s.drop}">Drop set</button><label class="rpe-pick"><span>RPE</span><select data-f="rpe" aria-label="Set ${j + 1} effort, RPE 6 to 10"><option value="">–</option>${[6, 6.5, 7, 7.5, 8, 8.5, 9, 9.5, 10].map((v) => `<option value="${v}" ${+s.rpe === v ? 'selected' : ''}>${v}</option>`).join('')}</select></label>${it.unit === 'bb' ? '<button type="button" class="supbtn mini" data-act="plates">Plates</button>' : ''}${dlt ? `<span class="delta ${dlt > 0 ? 'up' : 'down'}">${dlt > 0 ? '+' : ''}${dlt} ${u}</span>` : ''}${it.sets.length > 1 ? `<button type="button" class="setx" data-act="rmset" aria-label="Remove set ${j + 1}">${BIN}</button>` : ''}</div></div>`
          : sup.length || s.drop || s.rpe ? `<div class="qtags">${sup.map((k) => `<span class="sup-tag">${C.SUPPORT_LABEL[k]}</span>`).join('')}${s.drop ? '<span class="sup-tag drop">Drop set</span>' : ''}${s.rpe ? `<span class="sup-tag rpe">RPE ${esc(s.rpe)}</span>` : ''}</div>` : ''}
      </div>`;
    }
    function itemCard(it, i, cur) {
      const key = C.keyOf(it.name), done = doneItem(it), n = it.sets.filter((s) => s.done).length;
      const menu = `<button type="button" class="x-menu" data-act="itemmenu" aria-label="Options for ${esc(it.name)}">${DOTS}</button>`;
      const name = S.G.has(key) ? `<a class="name" href="#/exercise/${encodeURIComponent(key)}">${esc(it.name)}</a>` : `<span class="name">${esc(it.name)}</span>`;
      if (it.cardio) {
        return `<section class="card item ${it.done ? 'is-complete' : ''}" data-i="${i}"><div class="x-head"><div>${name}<small>${it.lastDate ? `Last ${esc(fmtDate(it.lastDate, false))}: ${it.lastHtml}` : 'Minutes of cardio'}</small></div>${menu}</div>
          <div class="qr cardio"><span class="qp">Minutes</span><input class="qi" data-f="minutes" inputmode="decimal" maxlength="5" autocomplete="off" value="${esc(it.minutes)}" placeholder="20" aria-label="Minutes"><label class="chk"><input type="checkbox" data-f="cdone" ${it.done ? 'checked' : ''} aria-label="Done"><span>${TICK}</span></label></div></section>`;
      }
      if (done && !it.open) {
        return `<section class="card item is-complete mini" data-i="${i}"><button type="button" class="mini-b" data-act="openitem" aria-label="${esc(it.name)}, done. Open its sets"><span class="mini-n ok">${TICK}</span><span class="mini-t"><b>${esc(it.name)}</b><small>${it.sets.map((s) => `${esc(s.w === '' ? '' : s.w)}${s.w !== '' && s.r !== '' ? ' × ' : ''}${esc(s.r)}`).join(', ')}</small></span></button>${menu}</section>`;
      }
      if (!done && i !== cur && !it.open) {
        const t = it.sets[0], plan1 = `${it.sets.length} set${it.sets.length === 1 ? '' : 's'}${n ? `, ${n} done` : ''}${t && t.w !== '' ? ` · ${t.w} ${unitName(it.unit)}${t.r !== '' ? ' × ' + t.r : ''}` : ''}`;
        return `<section class="card item mini${it.ss ? ' in-ss' : ''}" data-i="${i}"><button type="button" class="mini-b" data-act="openitem" aria-label="${esc(it.name)}, ${esc(plan1)}. Open its sets"><span class="mini-n">${it.ss ? esc(it.ss) : i + 1}</span><span class="mini-t"><b>${esc(it.name)}</b><small>${esc(plan1)}</small></span></button>${menu}</section>`;
      }
      const t = !done && targetOf(it), tu = unitName(it.unit);
      const units = ['kg', 'db', 'kb', 'bb', 'stack', 'plate', 'lb'];
      return `<section class="card item ${done ? 'is-complete' : i === cur ? 'is-cur' : ''}${it.ss ? ' in-ss' : ''}" data-i="${i}">
        ${it.ss ? `<div class="ss-tag">Superset ${esc(it.ss)}</div>` : ''}<div class="x-head"><div>${name}<small>${it.lastDate ? `Last ${esc(fmtDate(it.lastDate, false))}: ${it.lastHtml}` : 'First time: enter a weight you can control'}</small></div>${howBtn(it.name)}${menu}</div>
        ${t ? `<div class="x-target${t.plateau ? ' is-plateau' : ''}"><div><span>Target</span><b>${esc(num(t.w))} ${esc(tu)} × ${t.r}${t.kind === 'sets' ? ' every set' : ''}</b><small>${esc(t.why)}${t.plateau ? ' Stalled for 5 sessions: a lighter week often helps.' : ''}</small></div>${t.kind !== 'match' ? `<button type="button" class="btn sm${it.targetUsed ? ' on' : ''}" data-act="usetarget" aria-pressed="${!!it.targetUsed}">${it.targetUsed ? 'Filled in' : 'Use'}</button>` : ''}</div>` : it.hint && !done ? `<div class="hint">${esc(it.hint)}</div>` : ''}
        <div class="qt"><div class="qr qh"><span>Set</span><span>Previous</span><select class="q-unit" data-f="unit" aria-label="Weight unit">${units.map((x) => `<option ${it.unit === x ? 'selected' : ''}>${x}</option>`).join('')}</select><span>Reps</span><span>${TICK}</span></div>
          ${it.sets.map((s, j) => setRow(it, i, s, j, cur)).join('')}</div>
        <div class="x-foot"><button type="button" class="btn sm" data-act="addset">+ Add set</button><button type="button" class="btn sm" data-act="rest" aria-label="Rest after each set: ${fmtRest(restOf(it))}. Change">Rest ${fmtRest(restOf(it))}</button>${done ? '<button type="button" class="btn sm" data-act="closeitem">Fold up</button>' : `<button type="button" class="btn sm" data-act="alldone">Tick all${n ? ` (${n}/${it.sets.length})` : ''}</button>`}</div>
      </section>`;
    }
    const famOf = (u) => (['kg', 'db', 'bb', 'kb'].includes(u) ? 'kg' : u);
    /* the target, unless you switched the weights to another kind of unit (kg to lb): the number would be wrong there */
    const targetOf = (it) => (it.target && (!it.target.u || famOf(it.target.u) === famOf(it.unit)) ? it.target : null);
    function segBar() {
      const n = setsAll(), d = setsDone();
      if (!n) return '';
      if (n > 36) return `<div class="w-bar solid" role="img" aria-label="${d} of ${n} sets done"><i style="width:${Math.round((d / n) * 100)}%"></i></div>`;
      const cur = curIndex(); let html = '';
      plan.items.forEach((it, i) => { (it.cardio ? [it] : it.sets).forEach((s, j) => { const next = i === cur && (it.cardio || j === it.sets.findIndex((x) => !x.done)); html += `<i class="${s.done ? 'ok' : next ? 'now' : ''}"></i>`; }); });
      return `<div class="w-bar" role="img" aria-label="${d} of ${n} sets done">${html}</div>`;
    }
    /* redrawing replaces every button; put the keyboard or screen reader back on the one that was used */
    const spot = () => {
      const a = document.activeElement; if (!a || !app.contains(a) || /^(text|search)$/.test(a.type || '')) return null;
      const me = a.dataset.act ? `[data-act="${a.dataset.act}"]` : a.dataset.f ? `[data-f="${a.dataset.f}"]` : ''; if (!me) return null;
      const i = a.closest('[data-i]'), s = a.closest('[data-s]');
      return `${i ? `.item[data-i="${i.dataset.i}"] ` : ''}${s ? `[data-s="${s.dataset.s}"] ` : ''}${me}`;
    };
    function workoutScreen() {
      const back = spot();
      workoutMode(true);
      const cur = curIndex(), last = C.muscleLast(), today = C.todayISO(), all = setsAll(), d = setsDone();
      const chips = plan.muscles.filter((m) => B.MAJOR.includes(m)).map((m) => [m, freshness(m, last, today)]);
      app.innerHTML = `<div class="wo">
        <header class="w-head"><button class="icon-btn" data-act="home" aria-label="Home. Your workout keeps going">${BACK}</button>
          <div class="w-t"><h1>${esc(workoutName())}</h1><p>${plan.date === today || clockMs() ? `<span id="w-clock">${clockMs() ? fmtClock(clockMs()) : ''}</span>` : esc(fmtDay(plan.date))}${all ? `${plan.date !== today || clockMs() ? ' · ' : ''}${d} of ${all} sets` : ''}</p></div>
          ${plan.items.length ? `<button class="icon-btn" data-act="focus" aria-label="Focus: one set at a time">${FOCUS}</button>` : ''}
          <button class="btn primary w-fin" data-act="finish">Finish</button>${segBar()}</header>
        ${chips.length ? `<div class="w-chips">${chips.map(([m, p]) => `<span class="fchip ${p == null ? '' : freshCls(p)}"><i aria-hidden="true"></i>${esc(m)}${p == null ? '' : ` ${p}%`}</span>`).join('')}</div>` : ''}
        ${plan.items.map((it, i) => itemCard(it, i, cur)).join('') || '<div class="empty">Add your first exercise and your last weights are filled in for you.</div>'}
        <button class="btn dashed" data-act="addx">${PLUS} Add exercise</button>
        <div class="w-links">${plan.items.length && window.Routines ? '<button class="linkbtn" data-act="saveroutine">Save as routine</button>' : ''}<button class="linkbtn w-discard" data-act="discard">Discard workout</button></div>
      </div>`;
      app.onclick = onWorkoutTap;
      app.oninput = onType;
      app.onchange = onChange;
      todaySig = dataSig();
      tickClock(); keepAwake();
      const bk = back && app.querySelector(back); if (bk) bk.focus({ preventScroll: true });
      if (scrollNext) {
        scrollNext = false;
        const el = cur >= 0 && app.querySelector(`.item[data-i="${cur}"]`);
        if (el) { const top = el.getBoundingClientRect().top; if (top < 90 || top > window.innerHeight * 0.45) window.scrollBy({ top: top - 130, behavior: calm() ? 'auto' : 'smooth' }); }
      }
      if (focusOn) focusScreen();
    }
    const itemOf = (el) => { const x = el.closest('[data-i]'); return x ? plan.items[+x.dataset.i] : null; };
    const setOf = (el) => { const it = itemOf(el), x = el.closest('[data-s]'); return it && x && it.sets ? it.sets[+x.dataset.s] : null; };
    function onType(e) {
      const it = itemOf(e.target), f = e.target.dataset.f; if (!it || !['minutes', 'w', 'r'].includes(f)) return;
      const typed = e.target.value, clean = typed.replace(/[^\d.,]/g, ''), v = clean.replace(',', '.');
      if (clean !== typed) e.target.value = clean;
      if (f === 'minutes') it.minutes = v;
      else { const s = setOf(e.target); if (s) s[f] = v; }
      savePlan();
    }
    function onChange(e) {
      const it = itemOf(e.target), f = e.target.dataset.f; if (!it) return;
      if (f === 'done') {
        const s = setOf(e.target), was = doneItem(it);
        if (e.target.checked && s.w === '' && s.r === '') { e.target.checked = false; toast('Enter the weight or reps first'); return; }
        s.done = e.target.checked; it.openSet = undefined;
        if (e.target.checked) { plan.t0 = plan.t0 || Date.now(); afterSet(it); if (!was && doneItem(it)) scrollNext = true; }
        else if (was) it.open = true;
      } else if (f === 'cdone') {
        if (e.target.checked && !(+it.minutes > 0)) { e.target.checked = false; toast('Enter the minutes first'); return; }
        it.done = e.target.checked; scrollNext = it.done; if (it.done) plan.t0 = plan.t0 || Date.now();
      }
      else if (f === 'unit') it.unit = e.target.value;
      else if (f === 'rpe') { const st = setOf(e.target); if (st) st.rpe = e.target.value ? +e.target.value : null; }
      else return; // weight and reps were saved while typing; a redraw here would swallow the tap on the next box
      savePlan(); workoutScreen();
    }
    /* the target, filled into the sets that are not done: same step on every set keeps your pyramid */
    function fillTarget(it) {
      const t = it.target, dw = r2(t.w - t.lastW);
      if (it.targetUsed) { // a second tap takes it back
        it.sets.forEach((x) => { if (!x.done && x.was) { x.w = x.was[0]; x.r = x.was[1]; } delete x.was; });
        it.targetUsed = false; return;
      }
      it.sets.forEach((x) => {
        if (x.done) return;
        x.was = [x.w, x.r];
        const atTop = x.w === '' || +x.w === t.lastW;
        if (x.w !== '' && dw) x.w = r2(Math.max(0, +x.w + dw));
        else if (x.w === '') x.w = t.w;
        if (!atTop) return; // lighter warm-up / back-off sets keep their reps
        if (t.kind === 'weight' || t.kind === 'back') x.r = x.r === '' ? t.r : Math.min(+x.r, t.r); // heavier: no more reps than last time
        else if (t.kind === 'sets') x.r = Math.max(+x.r || 0, t.r);
        else if (t.kind === 'rep') x.r = Math.min(t.rHi, (x.r === '' ? t.r - 1 : +x.r) + 1);
      });
      it.targetUsed = true;
    }
    function nudge(act, it, s) {
      const step = stepOf(it.unit);
      if (act === 'winc') s.w = r2((s.w === '' ? 0 : +s.w) + step);
      else if (act === 'wdec') { const n = r2((s.w === '' ? 0 : +s.w) - step); s.w = n > 0 ? n : ''; }
      else if (act === 'rinc') s.r = (s.r === '' ? 0 : +s.r) + 1;
      else if (act === 'rdec') { const n = (s.r === '' ? 0 : +s.r) - 1; s.r = n > 0 ? n : ''; }
      else return false;
      return true;
    }
    function tickAll(it) {
      const filled = it.sets.filter((x) => x.w !== '' || x.r !== '');
      if (!filled.length) { toast('Enter a weight or reps first'); return false; }
      it.sets = filled; // empty extra rows are dropped so the exercise counts as finished
      it.sets.forEach((x) => { x.done = true; });
      it.open = false; it.openSet = undefined;
      plan.t0 = plan.t0 || Date.now();
      afterSet(it);
      return true;
    }
    function dropItem(i) {
      const gone = plan.items.splice(i, 1)[0], t0 = plan.t0;
      savePlan(); workoutScreen();
      toast(`${gone.name} removed`, { label: 'Undo', run: () => { if (plan.t0 !== t0 || (!t0 && !inWorkout())) return; /* finished meanwhile */ plan.items.splice(Math.min(i, plan.items.length), 0, gone); plan.active = true; savePlan(); if (todayRender) todayRender(); } });
    }
    function itemMenu(i) {
      const it = plan.items[i]; if (!it) return;
      const step = stepOf(it.unit), part = it.sets && it.sets.some((s) => s.done);
      openModal(`<h2>${esc(it.name)}</h2><div class="menu-list">
        ${it.cardio ? '' : `<button class="btn" data-m="inc">+${step} ${esc(unitName(it.unit))} on every set</button><button class="btn" data-m="dec">−${step} ${esc(unitName(it.unit))} on every set</button>${part ? '<button class="btn" data-m="undo">Untick all sets</button>' : ''}`}
        ${S.G.has(C.keyOf(it.name)) ? `<a class="btn" href="#/exercise/${encodeURIComponent(C.keyOf(it.name))}" data-m="go">See my progress</a>` : ''}
        ${i > 0 ? '<button class="btn" data-m="up">Move up</button>' : ''}
        ${plan.items[i + 1] && !(it.ss && plan.items[i + 1].ss === it.ss) && !it.cardio && !plan.items[i + 1].cardio ? `<button class="btn" data-m="ss">Superset with ${esc(plan.items[i + 1].name)}</button>` : ''}
        ${it.ss ? '<button class="btn" data-m="unss">Take out of the superset</button>' : ''}
        <button class="btn danger" data-m="rm">Remove from this workout</button></div>`, (m) => {
        m.querySelector('.menu-list').onclick = (e) => {
          const b = e.target.closest('[data-m]'); if (!b) return;
          const a = b.dataset.m; closeModal();
          if (a === 'go') return;
          if (a === 'inc' || a === 'dec') it.sets.forEach((x) => { if (!x.done) x.w = Math.max(0, r2((x.w === '' ? 0 : +x.w) + (a === 'inc' ? step : -step))) || ''; });
          else if (a === 'undo') { it.sets.forEach((x) => { x.done = false; }); it.open = true; it.openSet = undefined; }
          else if (a === 'up') { plan.items.splice(i - 1, 0, plan.items.splice(i, 1)[0]); }
          else if (a === 'ss') { const nx = plan.items[i + 1], used = new Set(plan.items.map((x) => x.ss).filter(Boolean)); const L = it.ss || nx.ss || 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').find((c) => !used.has(c)) || 'Z'; it.ss = L; nx.ss = L; toast(`Superset ${L}: ${it.name} + ${nx.name}`); }
          else if (a === 'unss') { const L = it.ss; delete it.ss; const left = plan.items.filter((x) => x.ss === L); if (left.length < 2) left.forEach((x) => { delete x.ss; }); }
          else if (a === 'rm') { dropItem(i); return; }
          savePlan(); workoutScreen();
        };
      }, { focus: false });
    }
    /* ---- the rest after each set of this exercise ---- */
    function restSheet(it) {
      const key = C.keyOf(it.name), cur = restOf(it), own = S.prefs.rest && S.prefs.rest[key];
      openModal(`<h2>Rest after each set</h2><p class="small muted" style="margin:-4px 0 12px">${esc(it.name)}. The stopwatch counts to this after you tick a set. Heavy compound lifts: 2–3 min; small muscles: 60–90 s.</p>
        <div class="rest-grid">${[30, 45, 60, 75, 90, 120, 150, 180, 240, 300].map((v) => `<button type="button" class="pchip${v === cur ? ' on' : ''}" data-v="${v}" aria-pressed="${v === cur}">${fmtRest(v)}</button>`).join('')}</div>
        <div class="actions">${own ? '<button class="btn" data-reset>Use the plan\'s rest</button>' : ''}<button class="btn" data-x>Close</button></div>`, (m) => {
        const save = async (v) => { S.prefs.rest = Object.assign({}, S.prefs.rest || {}); if (v) S.prefs.rest[key] = v; else delete S.prefs.rest[key]; await C.savePrefs(); closeModal(); workoutScreen(); toast(`Rest for ${it.name}: ${fmtRest(restOf(it))}`); };
        $('.rest-grid', m).onclick = (e) => { const b = e.target.closest('[data-v]'); if (b) save(+b.dataset.v); };
        const rs = $('[data-reset]', m); if (rs) rs.onclick = () => save(0);
        $('[data-x]', m).onclick = closeModal;
      }, { focus: false });
    }
    /* ---- plate calculator: what to put on each side of the bar for this set ---- */
    const PLATES = [[25, '#e5484d'], [20, '#3b82f6'], [15, '#eab308'], [10, '#22a55a'], [5, '#f4f5f8'], [2.5, '#26272e'], [1.25, '#9ca3af']];
    function platesFor(total, bar) {
      let side = r2((total - bar) / 2); const out = [];
      if (side < 0) return null;
      PLATES.forEach(([p]) => { while (side >= p - 1e-9) { out.push(p); side = r2(side - p); } });
      return { plates: out, left: side, loaded: r2(bar + 2 * out.reduce((a, b) => a + b, 0)) };
    }
    function plateSheet(s) {
      let bar = +(S.prefs.bar || 20);
      const total = +String(s.w).replace(',', '.') || 0;
      const draw = (m) => {
        const r = platesFor(total, bar);
        $('#pl-out', m).innerHTML = !total ? '<p class="muted">Enter the weight for this set first.</p>'
          : !r ? `<p class="muted">${num(total)} kg is less than the empty bar (${bar} kg).</p>`
          : `<div class="pl-bar" role="img" aria-label="Each side: ${r.plates.length ? r.plates.join(', ') + ' kg' : 'no plates'}"><span class="pl-sleeve"></span>${r.plates.map((p) => { const c = PLATES.find(([x]) => x === p)[1]; return `<span class="pl-plate" style="--h:${Math.round(38 + p * 2.4)}px;--c:${c}"><b>${num(p)}</b></span>`; }).join('')}<span class="pl-collar"></span></div>
            <p class="pl-txt"><b>Each side:</b> ${r.plates.length ? r.plates.map((p) => num(p)).join(' + ') + ' kg' : 'nothing, just the bar'}</p>
            ${r.left > 0 ? `<p class="small muted">${num(total)} kg cannot be loaded exactly with standard plates; this is ${num(r.loaded)} kg.</p>` : ''}`;
      };
      openModal(`<h2>Plates for ${num(total)} kg</h2><p class="small muted" style="margin:-4px 0 10px">Total on the bar, bar included.</p>
        <div class="field" style="margin-bottom:12px"><span>Bar</span><div class="seg" id="pl-bar">${[20, 15, 10].map((v) => `<button type="button" data-v="${v}" class="${v === bar ? 'on' : ''}" aria-pressed="${v === bar}">${v} kg</button>`).join('')}</div></div>
        <div id="pl-out"></div><div class="actions"><button class="btn" data-x>Close</button></div>`, (m) => {
        draw(m);
        $('#pl-bar', m).onclick = async (e) => { const b = e.target.closest('[data-v]'); if (!b) return; bar = +b.dataset.v; $$('#pl-bar button', m).forEach((x) => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', String(x === b)); }); draw(m); S.prefs.bar = bar; await C.savePrefs(); };
        $('[data-x]', m).onclick = closeModal;
      }, { focus: false });
    }
    function onWorkoutTap(e) {
      const b = e.target.closest('[data-act]'); if (!b) return;
      const act = b.dataset.act, it = itemOf(b), s = setOf(b), i = it ? plan.items.indexOf(it) : -1;
      if (act === 'home') { homeOpen = true; render(); window.scrollTo(0, 0); return; }
      if (act === 'finish') { askFinish(); return; }
      if (act === 'focus') { focusOn = true; focusScreen(); return; }
      if (act === 'addx') { addSheet(); return; }
      if (act === 'discard') { askDiscard(); return; }
      if (act === 'saveroutine') { window.Routines.saveFrom(plan.items.map((x) => ({ name: x.name, sets: x.cardio ? 1 : x.sets.length, ss: x.ss })), workoutName()); return; }
      if (act === 'itemmenu') { itemMenu(i); return; }
      if (act === 'howto') { if (it) openForm(it.name); return; }
      if (!it) return;
      if (act === 'openitem') { it.open = true; }
      else if (act === 'closeitem') { it.open = false; }
      else if (act === 'openrow') { const j = it.sets.indexOf(s), auto = i === curIndex() && j === it.sets.findIndex((x) => !x.done), open = it.openSet === undefined ? auto : it.openSet === j; it.openSet = open ? -1 : j; }
      else if (act === 'sstraps') s.straps = !s.straps;
      else if (act === 'swraps') s.wraps = !s.wraps;
      else if (act === 'sdrop') s.drop = !s.drop;
      else if (act === 'plates') { plateSheet(s); return; }
      else if (act === 'rest') { restSheet(it); return; }
      else if (act === 'rmset') {
        if (it.sets.length < 2) return; // the ⋯ menu removes the whole exercise
        const j = it.sets.indexOf(s), gone = it.sets.splice(j, 1)[0]; it.openSet = undefined;
        toast(`Set ${j + 1} removed`, { label: 'Undo', run: () => {
          if (!plan.items.includes(it)) return; // already saved or removed
          it.sets.splice(Math.min(j, it.sets.length), 0, gone); savePlan(); if (todayRender) todayRender();
        } });
      }
      else if (act === 'addset') { const l = it.sets[it.sets.length - 1]; it.sets.push(l ? { w: l.w, r: l.r, f: l.f, done: false, base: null, pw: null, pr: null, straps: !!l.straps, wraps: !!l.wraps } : blankSet()); it.open = true; it.openSet = undefined; }
      else if (act === 'alldone') { if (!tickAll(it)) return; scrollNext = true; }
      else if (act === 'usetarget' && targetOf(it)) fillTarget(it);
      else if (!nudge(act, it, s)) return;
      savePlan(); workoutScreen();
    }

    /* ---- add exercises: search, or browse by muscle; stays open so you can add several ---- */
    function addSheet() {
      const own = C.groupsSorted().map((g) => g.name), have = new Set(own.map((n) => C.keyOf(n)));
      const lib = Object.keys(C.LIBRARY).flatMap((g) => C.LIBRARY[g].map(([n]) => n)).concat(B.library().map((x) => x.name)).filter((n) => { const k = C.keyOf(n); if (have.has(k)) return false; have.add(k); return true; });
      const all = own.concat(lib).map((n) => ({ n, k: C.keyOf(n), m: C.muscleOf(n) }));
      let mus = plan.muscles.find((m) => B.MAJOR.includes(m)) || '', added = 0;
      openModal(`<div class="add-head"><h2>Add exercise</h2><button class="btn sm primary" data-x>Done</button></div>
        <input class="search" id="add-q" type="search" placeholder="Search, or type a new one" autocomplete="off" maxlength="60" aria-label="Search exercises">
        <div class="add-filter" id="add-f">${['', ...B.MAJOR, 'Cardio'].map((g) => `<button class="pchip${g === mus ? ' on' : ''}" data-g="${g}">${g || 'All'}</button>`).join('')}</div>
        <ul class="list add-list" id="add-list"></ul>`, (m) => {
        const draw = () => {
          const q = $('#add-q').value.trim(), ql = q.toLowerCase(), inPlan = new Set(plan.items.map((i) => C.keyOf(i.name)));
          const rows = all.filter((x) => (q ? x.n.toLowerCase().includes(ql) : !mus || x.m === mus)).slice(0, 60);
          const exact = q && all.some((x) => x.n.toLowerCase() === ql);
          // your own exercises first; a brand new one at the end, for names the list does not know
          const fresh = q && !exact ? `<li><button class="add-row" data-n="${esc(P.tidyName(q))}"><span><b>Add “${esc(q)}”</b><small>A new exercise</small></span><span class="add-ic">+</span></button></li>` : '';
          $('#add-list').innerHTML = `${rows.map((x) => { const on = inPlan.has(x.k); return `<li><button class="add-row ${on ? 'on' : ''}" data-n="${esc(x.n)}" ${on ? 'disabled' : ''}><span><b>${esc(x.n)}</b><small>${esc(x.m === 'Other' ? '' : x.m)}${C.lastPerformance(x.k, plan.date) ? ` · last ${esc(lastShort(x.n))}` : ''}</small></span><span class="add-ic">${on ? TICK : '+'}</span></button></li>`; }).join('')}${fresh}` || '<li class="empty">Nothing found.</li>';
        };
        m.querySelector('[data-x]').onclick = () => { closeModal(); if (plan.items.length) render(); };
        $('#add-q').oninput = draw;
        $('#add-f').onclick = (e) => { const b = e.target.closest('[data-g]'); if (!b) return; mus = b.dataset.g; $('#add-q').value = ''; $$('#add-f .pchip').forEach((x) => x.classList.toggle('on', x === b)); draw(); };
        $('#add-list').onclick = (e) => {
          const b = e.target.closest('.add-row'); if (!b || b.disabled) return;
          plan.items.push(buildItem(b.dataset.n, plan.date)); plan.t0 = plan.t0 || Date.now(); plan.active = true;
          const mm = C.muscleOf(b.dataset.n); if (B.MAJOR.includes(mm) && !plan.muscles.includes(mm)) plan.muscles.push(mm);
          added += 1; savePlan(); draw(); workoutScreen();
        };
        draw();
      }, { focus: false });
    }

    /* ---- finish, discard ---- */
    function askDiscard() {
      openModal(`<h2>Discard this workout?</h2><p class="muted">${setsDone() ? `The ${setsDone()} sets you ticked will not be saved.` : 'Nothing has been ticked, so nothing is lost.'}</p><div class="actions"><button class="btn" data-x>Keep it</button><button class="btn danger" data-ok>Discard</button></div>`, (m) => {
        m.querySelector('[data-x]').onclick = closeModal;
        m.querySelector('[data-ok]').onclick = () => { closeModal(); clearWorkout(); swReset(); render(); window.scrollTo(0, 0); toast('Workout discarded'); };
      });
    }
    function clearWorkout() {
      Object.assign(plan, { date: C.todayISO(), muscles: [], items: [], dayType: '', active: false, t0: 0 });
      homeOpen = focusOn = false; homeSel.clear(); savePlan(); closeFocus();
    }
    function askFinish() {
      const d = setsDone(), all = setsAll();
      if (!d) { askDiscard(); return; }
      if (d === all) { finish(); return; }
      openModal(`<h2>Finish now?</h2><p class="muted">${d} of ${all} sets are ticked. The ones you did not tick are left out.</p><div class="actions"><button class="btn" data-x>Keep going</button><button class="btn primary" data-ok>Save and finish</button></div>`, (m) => {
        m.querySelector('[data-x]').onclick = closeModal;
        m.querySelector('[data-ok]').onclick = () => { closeModal(); finish(); };
      });
    }
    async function finish() {
      if (finishing) return;
      finishing = true;
      try { await doFinish(); } finally { finishing = false; }
    }
    async function doFinish() {
      const exs = [];
      plan.items.forEach((it) => {
        if (it.cardio) { if (it.done && +it.minutes > 0) exs.push({ name: it.name, sets: [], minutes: +it.minutes, raw: `${it.name} ${it.minutes} mins`, note: '', support: [] }); return; }
        const sets = it.sets.filter((s) => s.done && (s.w !== '' || s.r !== '')).map((s) => {
          const w = s.w === '' ? null : parseFloat(s.w), sup = setSupList(s);
          const r = s.r === '' ? null : parseFloat(s.r);
          return { w: isNaN(w) ? null : w, u: w == null || isNaN(w) ? null : it.unit, r: isNaN(r) ? null : r, ...(s.f ? { f: true } : {}), ...(sup.length ? { sup } : {}), ...(s.drop ? { drop: true } : {}), ...(s.rpe ? { rpe: +s.rpe } : {}) };
        });
        // the exercise keeps the combined list too, so older screens and exports still see it
        const support = ['straps', 'wraps'].filter((k) => sets.some((x) => x.sup && x.sup.includes(k)));
        if (sets.length) exs.push({ name: it.name, sets, raw: `${it.name} ${C.setsToText(sets)}`, note: '', support, ...(it.ss ? { ss: it.ss } : {}) });
      });
      if (!exs.length) { toast('The ticked sets have no weight or reps yet'); return; }
      const name = workoutName(), date = plan.date, secs = Math.round(clockMs() / 1000);
      let s = S.byDate.get(date);
      if (!s) { s = { date, label: plan.dayType || plan.muscles.join(' + '), note: '', exercises: [], rawText: '', src: 'app', srcNote: '' }; S.sessions.push(s); }
      else if (!s.label && (plan.dayType || plan.muscles.length)) s.label = plan.dayType || plan.muscles.join(' + ');
      s.exercises.push(...exs); s.edited = true;
      if (secs >= 60) s.mins = Math.max(s.mins || 0, Math.round(secs / 60)); // how long it took
      await C.saveSessions();
      const prs = [];
      exs.forEach((e) => { const g = S.G.get(C.keyOf(e.name)), p = g && g.series.find((x) => x.date === date && x.pr); if (p && !prs.some((x) => x.n === g.name)) prs.push({ n: g.name, t: bestSetText(p) }); });
      const nsets = exs.reduce((a, e) => a + e.sets.length, 0), kg = exs.reduce((a, e) => a + e.sets.reduce((b, x) => b + (x.u !== 'lb' && x.u !== 'stack' && x.u !== 'plate' ? (x.w || 0) * (x.r || 0) : 0), 0), 0);
      const firstEver = S.sessions.filter((x) => x.exercises.length).length <= 1;
      clearWorkout(); swReset(); render(); window.scrollTo(0, 0);
      openModal(`<div class="sum"><div class="sum-ic">${IC.ok}</div><h2>Workout saved</h2><p class="muted">${esc(name)}${date === C.todayISO() ? '' : ' · ' + esc(fmtDay(date))}</p>
        <div class="sum-st"><div><b>${exs.length}</b><span>exercises</span></div><div><b>${nsets}</b><span>sets</span></div>${kg >= 1 ? `<div><b>${Math.round(kg).toLocaleString()}</b><span>kg lifted</span></div>` : ''}${secs >= 60 ? `<div><b>${Math.round(secs / 60)}</b><span>minutes</span></div>` : ''}</div>
        ${prs.length ? `<div class="sum-prs"><b>★ ${prs.length} new personal record${prs.length === 1 ? '' : 's'}</b>${prs.slice(0, 5).map((p) => `<span>${esc(p.n)} <i>${esc(p.t)}</i></span>`).join('')}</div>` : ''}
        ${firstEver ? installSlot('settings') : ''}
        <div class="actions"><a class="btn" href="#/day/${date}" data-x>See it</a><button class="btn primary" data-x>Done</button></div></div>`, (m) => {
        m.querySelectorAll('[data-x]').forEach((b) => { b.onclick = closeModal; });
      }, { focus: false });
    }

    /* ---- focus: one set fills the screen, big enough to use mid-workout ---- */
    function focusScreen() {
      let el = $('#focus');
      if (!focusOn || !plan.items.length) { closeFocus(); return; }
      if (!el) {
        el = document.createElement('div'); el.id = 'focus'; el.className = 'focus';
        el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'One set at a time');
        document.body.append(el); document.body.classList.add('focusing');
        el.onclick = onFocusTap;
        focusOff = backCloses(() => { focusOff = null; closeFocus(); if (todayRender) todayRender(); });
      }
      const i = curIndex(), it = plan.items[i], all = setsAll(), d = setsDone();
      const top = `<header class="f-top"><button class="icon-btn" data-act="fx" aria-label="Back to the list">✕</button><span id="f-clock">${i >= 0 ? `Exercise ${i + 1} of ${plan.items.length}` : 'All done'}</span><button class="icon-btn" data-act="flist" aria-label="Show all exercises">${'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01"/></svg>'}</button></header>${segBar()}`;
      if (i < 0) {
        el.innerHTML = `${top}<div class="f-end"><div class="sum-ic">${IC.ok}</div><h2>Every set is done</h2><p class="muted">${d} of ${all} sets. Save it when you are ready.</p></div><div class="f-foot"><button class="btn primary f-done" data-act="ffinish">Finish</button></div>`;
        return;
      }
      if (it.cardio) {
        el.innerHTML = `${top}<div class="f-name"><span class="eyebrow hl">Cardio</span><h2>${esc(it.name)}</h2></div>
          <div class="f-num"><button data-act="mdec" aria-label="5 minutes less">−5</button><div><b>${esc(it.minutes === '' ? 20 : it.minutes)}</b><span>minutes</span></div><button data-act="minc" aria-label="5 minutes more">+5</button></div>
          <div class="f-foot"><button class="btn primary f-done" data-act="fdone">${TICK} Done</button></div>`;
        return;
      }
      const j = it.sets.findIndex((x) => !x.done), s = it.sets[j], u = unitName(it.unit), step = stepOf(it.unit);
      const tg = targetOf(it), w = s.w === '' ? (tg ? tg.w : '') : s.w, r = s.r === '' ? (tg ? tg.r : '') : s.r;
      const after = it.sets.slice(j + 1).find((x) => !x.done), nextIt = after ? it : plan.items.slice(i + 1).concat(plan.items.slice(0, i)).find((x) => !doneItem(x));
      const nextS = after || (nextIt && nextIt.sets && nextIt.sets.find((x) => !x.done));
      const pw = 'pw' in s ? s.pw : s.base;
      const beat = pw == null || w === '' ? '' : +w > pw ? 'Heavier than last time.' : +w === pw && s.pr != null && +r > s.pr ? 'One more rep than last time.' : '';
      el.innerHTML = `${top}<div class="f-name"><span class="eyebrow hl">Set ${j + 1} of ${it.sets.length}</span><h2>${esc(it.name)}</h2></div>
        <div class="f-num"><button data-act="wdec" aria-label="${step} ${u} less">−${step}</button><div><b>${w === '' ? '0' : esc(w)}</b><span>${esc(u)}</span></div><button data-act="winc" aria-label="${step} ${u} more">+${step}</button></div>
        <div class="f-num sm"><button data-act="rdec" aria-label="One rep less">−1</button><div><b>${r === '' ? '0' : esc(r)}</b><span>reps</span></div><button data-act="rinc" aria-label="One rep more">+1</button></div>
        <p class="f-last">${prevTxt(s) === '—' ? 'First time at this set.' : `Last time <b>${prevTxt(s).replace(' × ', ` ${esc(u)} × `)}</b>. ${beat}`}</p>
        <div class="f-sup"><button class="supbtn ${s.straps ? 'on' : ''}" data-act="sstraps" aria-pressed="${!!s.straps}">Straps</button><button class="supbtn ${s.wraps ? 'on' : ''}" data-act="swraps" aria-pressed="${!!s.wraps}">Wrist wraps</button></div>
        <div class="f-foot"><div class="f-rest" id="f-rest"></div>
          ${nextIt ? `<div class="f-next"><span>Next</span><b>${nextIt === it ? `Set ${j + 2}` : esc(nextIt.name)}</b><i>${nextS && nextS.w !== '' ? `${esc(nextS.w)}${nextS.r !== '' ? ' × ' + esc(nextS.r) : ''}` : nextIt.cardio ? 'cardio' : ''}</i></div>` : ''}
          <button class="btn primary f-done" data-act="fdone">${TICK} Done</button></div>`;
      paintFocusRest();
    }
    function onFocusTap(e) {
      const b = e.target.closest('[data-act]'); if (!b) return;
      const act = b.dataset.act, it = plan.items[curIndex()];
      if (act === 'fx' || act === 'flist') { focusOn = false; closeFocus(); workoutScreen(); return; }
      if (act === 'ffinish') { finish(); return; }
      if (act === 'rskip') { swReset(); paintFocusRest(); return; }
      if (!it) return;
      if (it.cardio) {
        if (act === 'minc' || act === 'mdec') it.minutes = Math.max(5, (it.minutes === '' ? 20 : +it.minutes) + (act === 'minc' ? 5 : -5));
        else if (act === 'fdone') { if (it.minutes === '') it.minutes = 20; it.done = true; plan.t0 = plan.t0 || Date.now(); }
      } else {
        const s = it.sets.find((x) => !x.done); if (!s) return;
        const tg = targetOf(it);
        if (s.w === '' && tg) s.w = tg.w;
        if (s.r === '' && tg) s.r = tg.r;
        if (act === 'sstraps') s.straps = !s.straps;
        else if (act === 'swraps') s.wraps = !s.wraps;
        else if (act === 'fdone') {
          if (s.w === '' && s.r === '') { toast('Set the weight and reps first'); return; }
          s.done = true; it.openSet = undefined; plan.t0 = plan.t0 || Date.now();
          if (navigator.vibrate) navigator.vibrate(30);
          afterSet(it);
        } else if (!nudge(act, it, s)) return;
      }
      savePlan(); focusScreen();
      if (act === 'fdone') workoutScreen(); // the list underneath stays in step
    }
    return { html: '', custom: render };
  }
  let focusOff = null;
  function closeFocus() { focusOn = false; const el = $('#focus'); if (el) el.remove(); document.body.classList.remove('focusing'); if (focusOff) { const f = focusOff; focusOff = null; f(); } }
  /* workout on = full screen, without the top bar and the tabs */
  function workoutMode(on) {
    document.body.classList.toggle('in-workout', on);
    if (!on) { closeFocus(); clearInterval(clockTick); clockTick = null; keepAwake(); }
    showTray(on);
  }
  let clockTick = null;
  function tickClock() {
    clearInterval(clockTick);
    const paint = () => { const ms = clockMs(), el = $('#w-clock'); if (el && ms) el.textContent = fmtClock(ms); };
    paint(); clockTick = setInterval(paint, 1000);
  }
  /* the rest strip inside focus mode */
  function paintFocusRest() {
    const el = $('#f-rest'); if (!el) return;
    const ms = swMs(), goal = (SW.goal || restGoal()) * 1000, on = SW.run && ms < 15 * 60e3;
    el.hidden = !on; if (!on) return;
    const left = goal - ms, pct = Math.min(100, Math.round((ms / goal) * 100));
    el.innerHTML = `<div class="fr-t"><span>${left > 0 ? 'Rest' : 'Rested'}</span><b>${fmtSW(left > 0 ? left : ms)}</b><button data-act="rskip">${left > 0 ? 'Skip' : 'Hide'}</button></div><div class="fbar ${left > 0 ? 'mid' : ''}"><i style="width:${pct}%"></i></div>`;
  }

  /* ---------- MANAGE ---------- */
  function managePage(tab) {
    tab = tab || 'settings';
    const cloudTabs = window.Cloud && window.Cloud.enabled && window.Cloud.session();
    if (tab === 'settings' && cloudTabs && !location.hash.includes('/settings')) tab = 'account';
    const tabs = [...(cloudTabs ? [['account', 'Account']] : []), ['settings', 'Settings'], ['tidy', 'Tidy names'], ['review', 'Needs review'], ['data', 'Data & import']];
    const head = `<div class="page-head"><h1>Manage</h1><nav class="seg scroll" aria-label="Manage sections">${tabs.map(([k, l]) => `<a href="#/manage/${k}" class="${k === tab ? 'on' : ''}">${l}</a>`).join('')}</nav></div>`;
    if (tab === 'account' && cloudTabs) return accountTab(head);
    if (tab === 'tidy') return tidyTab(head);
    if (tab === 'review') return reviewTab(head);
    if (tab === 'data') return dataTab(head);
    return settingsTab(head);
  }

  // Appearance: Light (the default, white), Dark (navy) or System (follows the phone). Saved as prefs.appearance so it
  // syncs with your account; the old black-and-gold "theme" setting is ignored. theme.js keeps a copy on this device
  // so the next launch paints in the right colours straight away.
  const themePref = () => (['light', 'dark', 'system'].includes(S.prefs.appearance) ? S.prefs.appearance : 'light');
  function applyTheme() { if (window.LastSetTheme) window.LastSetTheme.set(themePref()); }

  function settingsTab(head) {
    const unit = S.prefs.defaultUnit || 'kg', theme = themePref();
    const seg = (id, opts, cur) => `<div class="seg" id="${id}" role="group">${opts.map(([v, l]) => `<button data-v="${v}" class="${cur === v ? 'on' : ''}" aria-pressed="${cur === v}">${l}</button>`).join('')}</div>`;
    // the launch animation (intro.js) is a setting of this phone, not of the account: how well it plays depends on the phone
    const launch = !!document.querySelector('script[src="intro.js"]'); // single-file pages have none
    let launchOn = true; try { launchOn = localStorage.getItem('lastset:launch') !== 'off'; } catch (e) { /* storage blocked */ }
    const pf = profile(), tp = typePlan(), wp = myPlan();
    const facts = pf && !pf.skipped ? [pf.name ? esc(pf.name) : '', pf.age ? esc(pf.age) + ' years' : '', pf.kg ? fmtWeight(pf.kg, pf.wUnit) : '', pf.cm ? fmtHeight(pf.cm, pf.hUnit) : '', tp ? esc(tp.name) : '', wp ? esc(wp.level.name) : ''].filter(Boolean) : [];
    return {
      html: head + `
        <div class="card" style="margin-bottom:12px"><h2>Your profile</h2>
          ${facts.length ? `<p class="small" style="margin:0 0 4px">${facts.join(' · ')}</p>${wp ? `<p class="small muted" style="margin:0 0 10px">Plan: ${esc(pf.days)} ${pf.days === 1 ? 'day' : 'days'} a week, ${esc((B.TIMES.find(([m]) => m === pf.minutes) || [0, ''])[1])} each (${esc([...new Set(wp.days.map((x) => x.name))].join(', '))}). ${wp.sets} sets of ${wp.reps} reps, ${wp.rest} rest.</p>` : tp ? `<p class="small muted" style="margin:0 0 10px">Starting plan: ${tp.plan.sets} sets of ${tp.plan.reps} reps, ${tp.plan.rest} rest.</p>` : ''}` : '<p class="small muted" style="margin:0 0 10px">Answer a few questions (experience, days a week, time, body type) to get a weekly plan.</p>'}
          <div class="actions-inline"><a class="btn sm" href="#/welcome/1?edit=1">${facts.length ? 'Edit profile' : 'Set up profile'}</a><a class="btn sm" href="#/body">Muscle guide</a></div></div>
        <div class="card" style="margin-bottom:12px"><h2>Preferences</h2>
          <div class="form-row">
            <div class="field"><span>Weight unit for new exercises</span>${seg('set-unit', [['kg', 'kg'], ['lb', 'lb']], unit)}</div>
            <div class="field"><span>Appearance</span>${seg('set-theme', [['light', 'Light'], ['dark', 'Dark'], ['system', 'System']], theme)}</div>
          </div>
          <label class="set-row-l"><input type="checkbox" id="set-auto" ${autoRest() ? 'checked' : ''}> Start the rest timer when I tick a set</label>
          <label class="set-row-l"><input type="checkbox" id="set-awake" ${S.prefs.awake !== false ? 'checked' : ''}> Keep the screen on during a workout</label>
          ${launch ? `<div class="set-launch"><label class="set-row-l"><input type="checkbox" id="set-launch" ${launchOn ? 'checked' : ''}> Play the opening animation when LastSet starts</label><button class="linkbtn" type="button" id="set-launch-see">Watch it</button>${calm() ? '<p class="small muted">Your phone is set to reduce motion, so it only plays when you tap Watch it.</p>' : ''}</div>` : ''}
        </div>
        ${Inst ? `<div class="card" style="margin-bottom:12px"><h2>App and sharing</h2>${installSlot('settings')}
          <div class="actions-inline" style="margin-top:12px"><button class="btn" type="button" data-share>Send LastSet to a friend</button><a class="btn" href="get">Download page</a></div></div>` : ''}
        <div class="card" style="margin-bottom:12px"><h2>Soreness check-ins</h2><p class="small muted" style="margin:0">The day after a workout, the Today screen asks how each muscle feels. Feeling it means the session did its job. You can also set it from any day in the Log.</p></div>
        <div class="card"><h2>Your data</h2><p class="small muted" style="margin:0 0 10px">${cloudOn && window.Cloud.session()
          ? 'Your workouts and profile are backed up to your own account and work offline on this phone. Only you can see them. You can also <a href="#/manage/data">download a backup</a> any time.'
          : 'Your workouts are stored only in this browser on this device. Nothing is uploaded and nobody else can see them. They do not sync between devices, so use <a href="#/manage/data">Download backup</a> now and then, especially before clearing your browser data.'}</p></div>`,
      mount() {
        $('#set-unit').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; S.prefs.defaultUnit = b.dataset.v; C.savePrefs(); route(); };
        $('#set-theme').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; S.prefs.appearance = b.dataset.v; C.savePrefs(); applyTheme(); route(); };
        $('#set-auto').onchange = (e) => { S.prefs.autoRest = e.target.checked; C.savePrefs(); };
        $('#set-awake').onchange = (e) => { S.prefs.awake = e.target.checked; C.savePrefs(); };
        const lc = $('#set-launch'), see = $('#set-launch-see');
        if (lc) lc.onchange = () => { try { localStorage.setItem('lastset:launch', lc.checked ? 'on' : 'off'); } catch (e) { toast('Could not save this setting on this phone'); } };
        if (see) see.onclick = () => { try { sessionStorage.setItem('lastset:intro', 'again'); } catch (e) { /* storage blocked: it plays anyway */ } location.reload(); }; // plays once more, even when switched off
      },
    };
  }

  function tidyTab(head) {
    const sug = C.mergeSuggestions();
    const merges = Object.keys(S.aliases).filter((a) => S.aliases[a] !== a);
    const html = head + `
      <div class="card" style="margin-bottom:12px"><h2>Possible duplicates <span class="muted small">${sug.length} found</span></h2>
        <p class="muted small">Your notes spell the same exercise in different ways. Merging groups their history together (the original text is never changed).</p>
        ${sug.length ? `<p><button class="btn primary sm" data-act="mergeall">Merge all ${sug.length}</button></p><ul class="list">${sug.slice(0, 150).map((s, i) => `<li><div class="row"><span><span class="name">${esc(s.from.name)}</span> <span class="muted">(${s.from.count}×)</span><br><span class="muted small">→ ${esc(s.to.name)} (${s.to.count}×)</span></span><button class="btn sm" data-act="merge" data-i="${i}">Merge</button></div></li>`).join('')}</ul>` : '<div class="empty">No obvious duplicates left.</div>'}</div>
      <div class="card" style="margin-bottom:12px"><h2>Merge two exercises yourself</h2>
        <div class="form-row"><label class="field"><span>This exercise…</span><input id="mf" list="mlist" placeholder="e.g. Hammer simultaneous"></label><label class="field"><span>…is the same as</span><input id="mt" list="mlist" placeholder="e.g. Hammer sim"></label></div>
        <button class="btn primary" data-act="manual">Merge</button>
        <datalist id="mlist">${C.groupsSorted().map((g) => `<option value="${esc(g.name)}">`).join('')}</datalist></div>
      ${merges.length ? `<div class="card"><h2>Your merges <span class="muted small">${merges.length}</span></h2><ul class="list">${merges.map((a) => `<li><div class="row"><span class="small"><b>${esc(a)}</b> → ${esc((S.G.get(C.canon(a)) || {}).name || C.canon(a))}</span><button class="btn sm" data-act="unmerge" data-k="${esc(a)}">Undo</button></div></li>`).join('')}</ul></div>` : ''}`;
    return {
      html,
      mount() {
        app.onclick = async (e) => {
          const b = e.target.closest('[data-act]'); if (!b) return;
          const act = b.dataset.act;
          if (act === 'merge') { const s = sug[+b.dataset.i]; S.aliases[s.from.key] = s.to.key; await C.saveAliases(); toast(`Merged into ${s.to.name}`); route(); }
          else if (act === 'mergeall') { sug.forEach((s) => { S.aliases[s.from.key] = s.to.key; }); await C.saveAliases(); toast(`Merged ${sug.length} exercises`); route(); }
          else if (act === 'unmerge') { delete S.aliases[b.dataset.k]; await C.saveAliases(); route(); }
          else if (act === 'manual') {
            const f = C.groupsSorted().find((g) => g.name.toLowerCase() === $('#mf').value.trim().toLowerCase());
            const t = C.groupsSorted().find((g) => g.name.toLowerCase() === $('#mt').value.trim().toLowerCase());
            if (!f || !t || f === t) { toast('Pick two different exercises from the list'); return; }
            S.aliases[f.key] = t.key; await C.saveAliases(); toast(`Merged into ${t.name}`); route();
          }
        };
      },
    };
  }

  function reviewTab(head) {
    const flagged = [];
    S.sessions.forEach((s) => s.exercises.forEach((e, i) => { if (e.check || (!e.sets.length && e.minutes == null)) flagged.push({ s, e, i }); }));
    const fixed = S.sessions.filter((s) => s.dateFixed);
    const html = head + `
      ${fixed.length ? `<div class="card" style="margin-bottom:12px"><h2>Dates that were auto-corrected <span class="muted small">${fixed.length}</span></h2><p class="muted small">These looked like typos (wrong year or month) and were placed in order using the days around them.</p><ul class="list">${fixed.map((s) => `<li><a class="row" href="#/day/${s.date}"><span>written <b>${esc(s.rawDate)}</b></span><span class="meta">filed as ${esc(fmtDate(s.date))}</span></a></li>`).join('')}</ul></div>` : ''}
      <div class="card"><h2>Lines to double-check <span class="muted small">${flagged.length}</span></h2>
        <p class="muted small">Everything is saved, but these lines had something unusual, so their sets may be incomplete. Tap one to fix it (this does not affect the rest).</p>
        <ul class="list">${flagged.slice(0, 300).map((f, n) => `<li><div class="row" style="align-items:flex-start"><span><a class="name" href="#/day/${f.s.date}" style="text-decoration:none">${esc(fmtDate(f.s.date))}</a><div class="raw">${esc((f.e.raw || f.e.name).slice(0, 220))}</div><div class="sets small">${fmtSets(f.e.sets, f.e) || '<span class="muted">no sets understood</span>'}</div></span><button class="btn sm" data-act="fix" data-n="${n}">Fix</button></div></li>`).join('') || '<li class="empty">Nothing to review 🎉</li>'}</ul></div>`;
    return {
      html,
      mount() {
        app.onclick = (e) => { const b = e.target.closest('[data-act="fix"]'); if (!b) return; const f = flagged[+b.dataset.n]; exerciseEditor(f.s.date, f.i); };
      },
    };
  }

  function csvCell(v) { v = v == null ? '' : String(v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }
  async function download(name, text, type) {
    // inside a claude.ai page the viewer offers the save itself; elsewhere use a normal download link
    try {
      const d = window.claude && window.claude.use ? await window.claude.use('downloads') : null;
      if (d) { await d.save({ filename: name, data: text }); return; }
    } catch (err) { if (err && err.code === 'declined') return; }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }

  function dataTab(head) {
    const html = head + `
      <div class="card" style="margin-bottom:12px"><h2>Your data</h2>
        <p>${S.sessions.length} workout days · ${C.groupsSorted().length} exercises · ${S.sessions.reduce((a, s) => a + s.exercises.reduce((b, e) => b + e.sets.length, 0), 0).toLocaleString()} sets.${S.fromSeed ? ' Loaded from your Google Keep export.' : ''}</p>
        <p class="muted small">${cloudOn && window.Cloud.session() ? 'Stored on this device and backed up to your own account. Only you can see it.' : 'Everything is stored privately in this browser. Nothing is uploaded anywhere.'}</p>
        <div class="actions-inline"><button class="btn" data-act="backup">Download backup (.json)</button><label class="btn">Restore backup<input type="file" id="restore" accept=".json" hidden></label><button class="btn" data-act="csv">Export sets (.csv)</button></div></div>
      <div class="card" style="margin-bottom:12px"><h2>Add a day from your notes</h2>
        <p class="muted small">Copy the lines of one workout from Google Keep (or any notes app), choose the date, and paste. Write them the way you always do, for example <code>Hammer curls 15db 12r, 10r</code>.</p>
        <div class="form-row"><label class="field"><span>Date of the workout</span><input type="date" id="note-date" value="${esc(C.addDays(C.todayISO(), -1))}"></label><label class="field"><span>Label (optional)</span><input id="note-label" placeholder="Legs, Push…"></label></div>
        <label class="field"><span>Paste the workout lines here</span><textarea id="note-text" rows="6" placeholder="Hyperextension 25kgs 15r,12r,12r&#10;Neck crunches 5kgs 25r,25r" aria-label="Workout lines"></textarea></label>
        <div id="note-prev" style="margin-top:8px"></div>
        <button class="btn primary" id="note-go" style="margin-top:8px">Add this day</button></div>
      <div class="card" style="margin-bottom:12px"><h2>Move workouts from another device</h2>
        <p class="muted small">Easiest way to bring your latest workouts across, with no files. On the old one tap <b>Copy</b>; on the new one paste below and tap <b>Import</b>.</p>
        <button class="btn" id="copy-recent">Copy my recent workouts</button>
        <textarea id="copy-out" rows="3" readonly hidden aria-label="Copied workouts" style="margin-top:10px"></textarea>
        <label class="field" style="margin-top:14px"><span>Paste workouts copied from another device</span><textarea id="paste-box" rows="3" placeholder="Paste here" aria-label="Paste workouts here"></textarea></label>
        <button class="btn primary" id="paste-go" style="margin-top:8px">Import pasted workouts</button></div>
      <div class="card" style="margin-bottom:12px"><h2>Import from Google Keep</h2>
        <p class="muted small">Export Keep at <b>takeout.google.com</b>, then pick the downloaded <b>.zip</b> (or the unzipped <b>.json</b> files) here. Days you have already edited in the app are left alone; other days are refreshed.</p>
        <label class="btn primary">Choose Takeout zip / JSON files<input type="file" id="imp" accept=".zip,.json" multiple hidden></label>
        <div id="imp-out" style="margin-top:10px"></div></div>
      <div class="card"><h2>Start over</h2>${window.GYM_SEED
    ? '<p class="muted small">Replace everything in the app with the data bundled from your original export. Your merges and edits will be lost.</p><button class="btn danger" data-act="reset">Reset to bundled data</button>'
    : `<p class="muted small">Delete every workout${cloudOn ? ', here and in your backup' : ''}. Your profile and settings stay. Download a backup first if you may want them again.</p><button class="btn danger" data-act="erase">Delete all my workouts</button>`}</div>`;
    return {
      html,
      mount() {
        app.onclick = async (e) => {
          const b = e.target.closest('[data-act]'); if (!b) return;
          const act = b.dataset.act;
          if (act === 'backup') download(`lastset-backup-${C.todayISO()}.json`, JSON.stringify({ v: 1, sessions: S.sessions, aliases: S.aliases, names: S.names, prefs: S.prefs }), 'application/json');
          else if (act === 'csv') {
            const rows = [['date', 'label', 'exercise', 'set', 'weight', 'unit', 'reps', 'reps_other_side', 'to_failure', 'warmup', 'note', 'rpe', 'drop_set', 'superset']];
            S.sessions.forEach((s) => s.exercises.forEach((ex) => {
              const g = S.G.get(C.keyOf(ex.name));
              if (!ex.sets.length) rows.push([s.date, s.label, g ? g.name : ex.name, '', '', '', '', '', '', '', ex.minutes != null ? ex.minutes + ' min' : ex.note]);
              ex.sets.forEach((st, i) => rows.push([s.date, s.label, g ? g.name : ex.name, i + 1, st.w, st.u, st.r, st.r2, st.f ? 1 : 0, st.warm ? 1 : 0, st.note || ex.note || '', st.rpe || '', st.drop ? 1 : 0, ex.ss || '']));
            }));
            download(`lastset-sets-${C.todayISO()}.csv`, rows.map((r) => r.map(csvCell).join(',')).join('\n'), 'text/csv');
          } else if (act === 'erase') {
            if (!S.sessions.length) { toast('There are no workouts to delete'); return; }
            openModal(`<h2>Delete all ${S.sessions.length} workout${S.sessions.length === 1 ? '' : 's'}?</h2><p class="muted">This cannot be undone. Type <b>DELETE</b> to confirm.</p><input id="er-confirm" autocomplete="off" autocapitalize="characters" style="width:100%" aria-label="Type DELETE to confirm"><div class="actions"><button class="btn" data-x>Cancel</button><button class="btn danger" data-ok disabled>Delete all</button></div>`, (m) => {
              const ok = m.querySelector('[data-ok]');
              $('#er-confirm').oninput = (ev) => { ok.disabled = ev.target.value.trim().toUpperCase() !== 'DELETE'; };
              m.querySelector('[data-x]').onclick = closeModal;
              ok.onclick = async () => { ok.disabled = true; S.sessions = []; S.fromSeed = false; await C.saveSessions(); closeModal(); toast('All workouts deleted'); route(); };
            });
          } else if (act === 'reset') {
            openModal(`<h2>Reset to bundled data?</h2><p class="muted">All edits, merges and workouts you added in the app will be replaced.</p><div class="actions"><button class="btn" data-x>Cancel</button><button class="btn danger" data-ok>Reset</button></div>`, (m) => {
              m.querySelector('[data-x]').onclick = closeModal;
              m.querySelector('[data-ok]').onclick = async () => { S.sessions = C.clone((window.GYM_SEED || { sessions: [] }).sessions); S.aliases = {}; S.names = {}; S.fromSeed = true; await C.DB.set('aliases', {}); await C.DB.set('names', {}); await C.saveSessions(); closeModal(); toast('Reset done'); route(); };
            });
          }
        };
        /* merge a backup into what is here. Days only in the backup are added; for a day in both the fuller
           version wins (more sets logged), so nothing is ever lost. Restoring also brings back deleted days. */
        const totalSets = (s) => s.exercises.reduce((n, e) => n + e.sets.length + (e.minutes != null ? 1 : 0), 0);
        async function importBackup(j) {
          j = C.cleanBlob(j);
          const good = (s) => s && /^\d{4}-\d{2}-\d{2}$/.test(s.date) && Array.isArray(s.exercises) && s.exercises.every((e) => e && typeof e.name === 'string' && Array.isArray(e.sets));
          if (!j || !Array.isArray(j.sessions) || !j.sessions.every(good)) throw new Error('bad data');
          const have = new Map(S.sessions.map((s) => [s.date, s]));
          j.sessions.forEach((s) => { delete S.deleted[s.date]; });
          const merged = C.mergeBlob({ v: 1, sessions: j.sessions, deleted: {}, aliases: j.aliases || {}, names: j.names || {}, prefs: j.prefs || {}, metaTime: 0 });
          merged.aliases = Object.assign({}, j.aliases || {}, merged.aliases);
          merged.names = Object.assign({}, j.names || {}, merged.names);
          const now = Date.now();
          let added = 0, updated = 0;
          merged.sessions = merged.sessions.map((s) => {
            const mine = have.get(s.date), theirs = j.sessions.find((x) => x.date === s.date);
            if (!mine) { s.mtime = now; added++; return s; }
            if (theirs && totalSets(theirs) > totalSets(mine)) { const c = C.clone(theirs); c.mtime = now; updated++; return c; }
            return s;
          });
          await C.applyBlob(merged);
          S.fromSeed = false;
          await C.saveAliases(); // also tells cloud sync there is something new to back up
          return { added, updated };
        }
        const say = (r) => (r.added || r.updated ? `Imported ${r.added} new day${r.added === 1 ? '' : 's'}${r.updated ? ` and updated ${r.updated}` : ''}` : 'Nothing new: everything was already here');
        $('#restore').onchange = async (e) => {
          try { toast(say(await importBackup(JSON.parse(await e.target.files[0].text())))); route(); } catch (er) { toast('That file is not a LastSet backup'); }
        };
        /* paste one workout straight from a notes app: understood the same way as your Keep notes */
        const notePreview = () => {
          const day = P.parseDayBody($('#note-text').value.split('\n'));
          if (!day.exercises.length && day.label) day.exercises.push({ name: day.label, sets: [], raw: day.label });
          $('#note-prev').innerHTML = day.exercises.length ? day.exercises.map((e) => `<div class="ex-card"><b>${esc(P.tidyName(e.name))}</b>${e.check ? ' <span class="flag">check</span>' : ''}<div class="sets">${fmtSets(e.sets, e) || '<span class="muted">no sets understood</span>'}</div></div>`).join('') : '';
          return day;
        };
        $('#note-text').oninput = notePreview;
        $('#note-go').onclick = async () => {
          const date = $('#note-date').value;
          if (!date) { toast('Choose the date of the workout'); return; }
          const day = notePreview();
          const exs = day.exercises.filter((e) => e.sets.length || e.minutes != null);
          if (!exs.length) { toast('Paste the workout lines first'); return; }
          exs.forEach((e) => { delete e.check; });
          delete S.deleted[date];
          let s = S.byDate.get(date);
          if (!s) { s = { date, label: $('#note-label').value.trim() || day.label || '', note: day.note || '', exercises: [], rawText: '', src: 'app', srcNote: 'pasted' }; S.sessions.push(s); }
          else if (!s.label) s.label = $('#note-label').value.trim() || day.label || '';
          s.exercises.push(...exs); s.edited = true;
          await C.saveSessions();
          toast(`Added ${exs.length} exercise${exs.length === 1 ? '' : 's'} to ${fmtDate(date)}`);
          location.hash = '#/day/' + date;
        };
        $('#paste-go').onclick = async () => {
          const raw = $('#paste-box').value.trim();
          if (!raw) { toast('Paste the copied workouts first'); return; }
          try { const r = await importBackup(JSON.parse(raw)); toast(say(r)); route(); } catch (er) { toast('That text is not copied LastSet data. Copy it again from the other device.'); }
        };
        $('#copy-recent').onclick = async () => {
          const days = S.sessions.filter((s) => s.src === 'app' || s.edited || s.date >= C.addDays(C.todayISO(), -14));
          const text = JSON.stringify({ v: 1, sessions: days, aliases: {}, names: {} });
          const box = $('#copy-out');
          box.hidden = false; box.value = text; box.focus(); box.select();
          let ok = false;
          try { await navigator.clipboard.writeText(text); ok = true; } catch (er) { try { ok = document.execCommand('copy'); } catch (e2) { ok = false; } }
          toast(ok ? `Copied ${days.length} recent workout day${days.length === 1 ? '' : 's'}. Now paste them in the new app.` : `Select the box and copy it (${days.length} day${days.length === 1 ? '' : 's'})`);
        };
        $('#imp').onchange = async (e) => {
          const out = $('#imp-out'); out.innerHTML = '<span class="muted">Reading…</span>';
          try {
            let items = [];
            for (const f of e.target.files) {
              if (/\.zip$/i.test(f.name)) items.push(...(await C.readZipJson(f)));
              else items.push({ name: f.name, text: await f.text() });
            }
            if (!items.length) { out.innerHTML = '<div class="notice">No Keep notes found in that selection.</div>'; return; }
            const r = await C.importKeepTexts(items);
            S.fromSeed = false;
            out.innerHTML = `<div class="notice"><b>${r.days}</b> workout days found in <b>${r.notes}</b> notes (${r.skipped} other notes ignored). Added ${r.added}, refreshed ${r.replaced}, left ${r.kept} you had edited.${r.warnings.length ? `<details><summary>${r.warnings.length} date fixes</summary><div class="small">${r.warnings.map(esc).join('<br>')}</div></details>` : ''}</div>`;
          } catch (er) { out.innerHTML = `<div class="notice">Could not read that file: ${esc(er.message)}</div>`; }
        };
      },
    };
  }

  /* ---------- welcome flow (new accounts) and body map ---------- */
  const B = window.Body;
  // the 3D body (three.js + the MakeHuman model) loads only when a screen needs it
  let body3dP = null, use3d = true, pickerHandle = null, typeImgs = null;
  const body3d = () => body3dP || (body3dP = import('./body3d.js').then((m) => { if (!m.supported()) throw new Error('no WebGL'); return m; }));
  const KG_LB = 2.20462;
  const profile = () => S.prefs.profile || null;
  const hasWorkouts = () => S.sessions.some((x) => x.exercises.length);
  // a new account sees the welcome steps once; with cloud backup, only after the first sync shows there is nothing to bring back
  const needsWelcome = () => !(profile() && profile().done) && !hasWorkouts() && (!cloudOn || window.Cloud.status.at > 0);
  const typePlan = () => { const p = profile(); return p && B.TYPES[p.type] ? B.TYPES[p.type] : null; };
  const myPlan = () => B.buildPlan(profile()); // the weekly plan from the welcome answers, or null
  const calm = () => !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  const fmtHeight = (cm, u) => {
    if (u !== 'ft') return Math.round(cm) + ' cm';
    const t = cm / 2.54; let ft = Math.floor(t / 12), inch = Math.round(t - ft * 12);
    if (inch === 12) { ft += 1; inch = 0; }
    return `${ft} ft ${inch} in`;
  };
  const fmtWeight = (kg, u) => (u === 'lb' ? Math.round(kg * KG_LB) + ' lb' : Math.round(kg * 10) / 10 + ' kg');
  const easeIO = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);

  let wel = null, welStep = 0;
  // the half-filled answers survive a reload (or the phone closing the app) until you finish
  const keepDraft = () => { try { sessionStorage.setItem('lastset:wel', JSON.stringify(wel)); } catch (e) { /* ignore */ } };
  const dropDraft = () => { wel = null; try { sessionStorage.removeItem('lastset:wel'); } catch (e) { /* ignore */ } };
  function welDraft() {
    if (wel) return wel;
    try { wel = JSON.parse(sessionStorage.getItem('lastset:wel') || 'null'); } catch (e) { wel = null; }
    if (wel) return wel;
    const p = profile() || {}, u = cloudOn && window.Cloud.session() ? window.Cloud.session().user : null;
    wel = { name: p.name || (u && u.name ? u.name.split(' ')[0] : ''), age: p.age || '', kg: p.kg || '', cm: p.cm || '', wUnit: p.wUnit || S.prefs.defaultUnit || 'kg', hUnit: p.hUnit || 'cm', type: p.type || '', level: p.level || '', days: p.days || '', minutes: p.minutes || '' };
    return wel;
  }
  async function saveProfile() {
    const d = welDraft();
    S.prefs.profile = Object.assign({}, profile() || {}, { name: d.name.trim(), age: +d.age || null, kg: +d.kg || null, cm: +d.cm || null, wUnit: d.wUnit, hUnit: d.hUnit, type: d.type || null, level: d.level || null, days: +d.days || null, minutes: +d.minutes || null, start: (profile() && profile().start) || C.todayISO(), done: Date.now(), skipped: false });
    if (!hasWorkouts()) S.prefs.defaultUnit = d.wUnit === 'lb' ? 'lb' : 'kg';
    await C.savePrefs();
    dropDraft();
  }
  function welcomePage(stepArg, query) {
    const edit = new URLSearchParams(query || '').get('edit') === '1';
    const step = Math.max(edit ? 1 : 0, Math.min(4, parseInt(stepArg, 10) || 0));
    return { custom() { renderWelcome(step, edit); } };
  }
  function renderWelcome(step, edit, still) {
    const d = welDraft(), dir = still ? '' : step >= welStep ? 'fwd' : 'back';
    welStep = step;
    const q = edit ? '?edit=1' : '';
    const go = (n) => { location.hash = `#/welcome/${n}${q}`; };
    const T = B.TYPES, keys = ['ecto', 'meso', 'endo'];
    const top = `<div class="wel-top">${step > (edit ? 1 : 0) ? '<button class="wel-back" data-act="wback" aria-label="Back"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg></button>' : '<span></span>'}
      ${step > 0 ? `<div class="wel-dots" role="img" aria-label="Step ${step} of 4">${[1, 2, 3, 4].map((i) => `<i class="${i <= step ? 'on' : ''}"></i>`).join('')}</div>` : '<span></span>'}
      ${edit ? '<a class="wel-skip" href="#/manage/settings">Cancel</a>' : '<button class="wel-skip" data-act="wskip">Skip</button>'}</div>`;
    let body = '';
    if (step === 0) {
      body = `<div class="wel-hero">
        ${use3d ? '<div class="hero-stage is3d" aria-hidden="true"><div class="hero-3d" id="hero3d"></div><div class="hero-floor"></div></div>'
          : `<div class="hero-stage" aria-hidden="true"><div class="hero-spin"><div class="face fr">${B.figure('front')}</div><div class="face bk">${B.figure('back')}</div></div><div class="hero-floor"></div></div>`}
        <div class="eyebrow">Welcome to LastSet</div>
        <h1 class="wel-title">Know what to train <span class="hl">today.</span></h1>
        <p class="muted wel-sub">LastSet reads your workouts and shows which muscles are fresh and what to lift. A few quick questions and we build your weekly plan.</p>
        <button class="btn primary big wel-cta" data-act="wnext">Build my plan</button>
      </div>`;
    } else if (step === 1) {
      const wv = d.kg === '' ? '' : d.wUnit === 'lb' ? Math.round(d.kg * KG_LB) : Math.round(d.kg * 10) / 10;
      let hh;
      if (d.hUnit === 'ft') {
        let ft = '', inch = '';
        if (d.cm !== '') { const t = d.cm / 2.54; ft = Math.floor(t / 12); inch = Math.round(t - ft * 12); if (inch === 12) { ft += 1; inch = 0; } }
        hh = `<div class="wnum two"><input id="w-ft" inputmode="numeric" value="${ft}" aria-label="Height, feet"><span>ft</span><input id="w-in" inputmode="numeric" value="${inch}" aria-label="Height, inches"><span>in</span></div>`;
      } else hh = `<div class="wnum"><button data-act="wstep" data-k="cm" data-d="-1" aria-label="Shorter">−</button><input id="w-cm" inputmode="numeric" value="${d.cm === '' ? '' : Math.round(d.cm)}" aria-label="Height in centimetres"><button data-act="wstep" data-k="cm" data-d="1" aria-label="Taller">+</button></div>`;
      const seg = (k, opts, cur) => `<div class="seg mini" data-unit="${k}">${opts.map((o) => `<button data-act="wunit" data-v="${o}" class="${cur === o ? 'on' : ''}" aria-pressed="${cur === o}">${o}</button>`).join('')}</div>`;
      body = `<h1 class="wel-h">About you</h1><p class="muted wel-sub">This tailors your starting plan. Only you can see it.</p>
        <label class="wfield"><span>Name</span><input id="w-name" autocomplete="given-name" maxlength="40" value="${esc(d.name)}" placeholder="Your first name"></label>
        <div class="wfield"><span>Age</span><div class="wnum"><button data-act="wstep" data-k="age" data-d="-1" aria-label="Younger">−</button><input id="w-age" inputmode="numeric" value="${esc(d.age)}" aria-label="Age in years"><button data-act="wstep" data-k="age" data-d="1" aria-label="Older">+</button></div></div>
        <div class="wfield"><span class="wf-row">Body weight ${seg('w', ['kg', 'lb'], d.wUnit)}</span><div class="wnum"><button data-act="wstep" data-k="w" data-d="-1" aria-label="Less">−</button><input id="w-w" inputmode="decimal" value="${wv}" aria-label="Body weight in ${d.wUnit === 'lb' ? 'lb' : 'kg'}"><button data-act="wstep" data-k="w" data-d="1" aria-label="More">+</button></div></div>
        <div class="wfield"><span class="wf-row">Height ${seg('h', ['cm', 'ft'], d.hUnit)}</span>${hh}</div>
        <p class="wmsg" id="w-msg" role="alert"></p>
        <button class="btn primary big wel-cta" data-act="wnext">Continue</button>`;
    } else if (step === 2) {
      const pick = (k, v, cls, inner) => `<button class="opt ${cls}${String(d[k]) === String(v) ? ' on' : ''}" data-act="wpick" data-k="${k}" data-v="${v}" aria-pressed="${String(d[k]) === String(v)}">${inner}</button>`;
      body = `<h1 class="wel-h">Your training</h1><p class="muted wel-sub">So your plan fits your week.</p>
        <div class="wq"><div class="wq-l">Have you trained in a gym before?</div>
          <div class="opt-list" data-group="level">${Object.keys(B.LEVELS).map((k) => pick('level', k, '', `<b>${B.LEVELS[k].name}</b><small>${B.LEVELS[k].years}${k === 'beginner' ? ', or never' : ''}</small>`)).join('')}</div></div>
        <div class="wq"><div class="wq-l">How many days a week can you work out?</div>
          <div class="opt-row" data-group="days">${[1, 2, 3, 4, 5, 6, 7].map((n) => pick('days', n, 'sq', n)).join('')}</div></div>
        <div class="wq"><div class="wq-l">How much time can you give each workout?</div>
          <div class="opt-row wrap" data-group="minutes">${B.TIMES.map(([m, l]) => pick('minutes', m, 'pill', l)).join('')}</div></div>
        <p class="wmsg" id="w-msg" role="alert"></p>
        <button class="btn primary big wel-cta" data-act="wnext">Continue</button>`;
    } else if (step === 3) {
      body = `<h1 class="wel-h">Your body type</h1><p class="muted wel-sub">Pick the one closest to you. It sets your starting reps and rest.</p>
        <div class="bt-stage"><div class="bt-big" id="bt-big"></div><div class="bt-name" id="bt-name">${d.type ? esc(T[d.type].name) : 'Which one are you?'}</div></div>
        <div class="bt-cards" role="radiogroup" aria-label="Body type">${keys.map((k) => `<button class="bt-card ${d.type === k ? 'on' : ''}" role="radio" aria-checked="${d.type === k}" data-act="wtype" data-k="${k}"><span class="bt-fig">${use3d ? '' : B.typeFigure(T[k].shape)}</span><b>${T[k].name}</b><small>${esc(T[k].short)}</small></button>`).join('')}</div>
        <div class="bt-info" id="bt-info"></div>
        <button class="btn primary big wel-cta" data-act="wnext" id="bt-next" ${d.type ? '' : 'disabled'}>See my plan</button>`;
    } else {
      const pl = B.buildPlan(d), tl = (B.TIMES.find(([m]) => m === +d.minutes) || [0, ''])[1];
      body = pl ? `<h1 class="wel-h">${d.name ? esc(d.name) + ', here is your' : 'Your'} plan</h1>
        <p class="muted wel-sub">${esc(d.days)} ${+d.days === 1 ? 'day' : 'days'} a week · ${esc(tl)} a workout · ${esc(pl.level.name)} · ${esc(pl.type.name)}</p>
        <div class="bt-stats"><div><b>${pl.sets}</b><span>sets</span></div><div><b>${pl.reps}</b><span>reps</span></div><div><b>${pl.rest}</b><span>rest</span></div></div>
        <ol class="week">${pl.days.map((x, i) => `<li style="--d:${i}"><span class="wk-n">Day ${x.n}</span><span class="wk-b"><b>${esc(x.name)}</b><small>${esc(x.groups.join(' · '))} · ${x.exercises.length} exercises${x.cardio ? ' + cardio' : ''}</small></span></li>`).join('')}</ol>
        <ul class="plan-notes">${[...pl.notes, pl.cardio + '.', pl.food + '.'].map((n) => `<li>${esc(n)}</li>`).join('')}</ul>
        ${edit ? '<button class="btn primary big wel-cta" data-act="wsave">Save</button>'
          : '<button class="btn primary big wel-cta" data-act="wstart">Start my first workout</button><button class="btn wel-alt" data-act="wnotes">I have old workout notes to import</button>'}`
        : '<h1 class="wel-h">Almost there</h1><p class="muted wel-sub">A few answers are missing. Go back and fill them in.</p><button class="btn primary big wel-cta" data-act="wback">Back</button>';
    }
    app.innerHTML = `<div class="wel step-${step}">${top}<div class="wel-step ${dir}">${body}</div></div>`;

    // step 2: the big figure morphs between the three types until you pick one, then into your pick
    let cur = Object.assign({}, (T[d.type] || T.ecto).shape), anim = 0, fig3d = null;
    const big = $('#bt-big');
    const paint = (s) => { if (big && !fig3d && !use3d) big.innerHTML = B.typeFigure(s, { cls: 'big' }); };
    const morphTo = (k, ms) => {
      if (fig3d) { fig3d.morphTo(k, ms); return; }
      const from = cur, to = T[k].shape, t0 = performance.now(), my = ++anim;
      if (calm()) { cur = Object.assign({}, to); paint(cur); return; }
      const f = (t) => {
        if (my !== anim || !big || !big.isConnected) return;
        const x = Math.min(1, (t - t0) / ms);
        cur = B.mixShape(from, to, easeIO(x)); paint(cur);
        if (x < 1) requestAnimationFrame(f);
      };
      requestAnimationFrame(f);
    };
    const showInfo = (k) => {
      const box = $('#bt-info'); if (!box) return;
      if (!k) { box.innerHTML = '<p class="small muted bt-hint">Not sure? Most people are a mix of two, so pick the closest. You can change it later in Manage.</p>'; return; }
      const t = T[k], p = t.plan;
      box.innerHTML = `<div class="bt-plan"><ul class="bt-traits">${t.traits.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
        <div class="eyebrow">Your starting plan</div>
        <div class="bt-stats"><div><b>${p.sets}</b><span>sets</span></div><div><b>${p.reps}</b><span>reps</span></div><div><b>${p.rest}</b><span>rest</span></div></div>
        <p class="small muted" style="margin:10px 0 0">${esc(p.days)} · ${esc(p.cardio)}. ${esc(p.food)}. Once you log sets, your own numbers take over.</p></div>`;
    };
    if (step === 0 && use3d) {
      const el = $('#hero3d');
      body3d().then((m) => m.mountFigure(el, { spin: !calm(), speed: 0.5, startAngle: 0 }))
        .catch((e) => { console.warn('LastSet 3D off:', e && e.message); use3d = false; if (el && el.isConnected) renderWelcome(step, edit, true); });
    }
    if (step === 3 && use3d && big) {
      big.classList.add('is3d');
      body3d().then(async (m) => {
        if (!typeImgs) typeImgs = await m.typeImages(200, 236);
        $$('.bt-card').forEach((c) => { const fg = c.querySelector('.bt-fig'); if (fg) fg.innerHTML = `<img src="${typeImgs[c.dataset.k]}" alt="">`; });
        if (!big.isConnected) return;
        fig3d = await m.mountFigure(big, { mode: 'type', shape: d.type || 'ecto', sway: calm() ? 0 : 0.5, speed: 0.6, spin: !calm() });
      }).catch((e) => { console.warn('LastSet 3D off:', e && e.message); use3d = false; if (big.isConnected) renderWelcome(step, edit, true); });
    }
    if (step === 3) {
      paint(cur); showInfo(d.type);
      if (!d.type && !calm()) {
        let i = 0;
        const peek = () => $$('.bt-card').forEach((c, j) => c.classList.toggle('peek', j === i));
        peek();
        const loop = setInterval(() => {
          if (!big.isConnected || d.type) { clearInterval(loop); $$('.bt-card').forEach((c) => c.classList.remove('peek')); return; }
          i = (i + 1) % 3; morphTo(keys[i], 900); peek();
          const nm = $('#bt-name'); if (nm) nm.textContent = T[keys[i]].name + '?';
        }, 1800);
      }
    }

    const readAbout = () => {
      if (!$('#w-name')) return;
      d.name = $('#w-name').value;
      const a = parseInt($('#w-age').value, 10); d.age = isNaN(a) ? '' : a;
      const w = parseFloat(String($('#w-w').value).replace(',', '.'));
      d.kg = isNaN(w) ? '' : Math.round((d.wUnit === 'lb' ? w / KG_LB : w) * 10) / 10;
      if (d.hUnit === 'ft') {
        const ft = parseInt($('#w-ft').value, 10), inch = parseInt($('#w-in').value, 10) || 0;
        d.cm = isNaN(ft) ? '' : Math.round((ft * 12 + inch) * 2.54);
      } else { const c = parseInt($('#w-cm').value, 10); d.cm = isNaN(c) ? '' : c; }
    };
    app.oninput = () => { if (step === 1) { readAbout(); keepDraft(); const m = $('#w-msg'); if (m) m.textContent = ''; } };
    app.onclick = async (e) => {
      const b = e.target.closest('[data-act]'); if (!b) return;
      const act = b.dataset.act;
      if (act === 'wback') go(step - 1);
      else if (act === 'wskip') {
        S.prefs.profile = Object.assign({}, profile() || {}, { done: Date.now(), skipped: true });
        await C.savePrefs(); dropDraft(); location.hash = '#/today';
      } else if (act === 'wunit') {
        readAbout();
        const k = b.closest('[data-unit]').dataset.unit;
        if (k === 'w') d.wUnit = b.dataset.v; else d.hUnit = b.dataset.v;
        keepDraft();
        renderWelcome(step, edit, true);
      } else if (act === 'wstep') {
        readAbout();
        // the boxes start empty: the first − or + fills in a typical value, the next ones step from there
        const k = b.dataset.k, dd = +b.dataset.d;
        if (k === 'age') d.age = d.age === '' ? 25 : Math.max(13, Math.min(100, +d.age + dd));
        else if (k === 'cm') d.cm = d.cm === '' ? 170 : Math.max(120, Math.min(230, +d.cm + dd));
        else {
          const cur2 = d.kg === '' ? null : d.wUnit === 'lb' ? Math.round(d.kg * KG_LB) : Math.round(d.kg);
          const nv = cur2 === null ? (d.wUnit === 'lb' ? 160 : 72) : Math.max(d.wUnit === 'lb' ? 66 : 30, Math.min(d.wUnit === 'lb' ? 660 : 300, cur2 + dd));
          d.kg = Math.round((d.wUnit === 'lb' ? nv / KG_LB : nv) * 10) / 10;
        }
        const inp = { age: '#w-age', cm: '#w-cm', w: '#w-w' }[k];
        keepDraft();
        $(inp).value = k === 'age' ? d.age : k === 'cm' ? d.cm : d.wUnit === 'lb' ? Math.round(d.kg * KG_LB) : Math.round(d.kg * 10) / 10;
      } else if (act === 'wtype') {
        d.type = b.dataset.k; keepDraft();
        $$('.bt-card').forEach((c) => { const on = c.dataset.k === d.type; c.classList.toggle('on', on); c.classList.remove('peek'); c.setAttribute('aria-checked', on); });
        morphTo(d.type, 650);
        const nm = $('#bt-name'); if (nm) { nm.textContent = T[d.type].name; nm.classList.remove('pop'); void nm.offsetWidth; nm.classList.add('pop'); }
        showInfo(d.type);
        $('#bt-next').disabled = false;
      } else if (act === 'wnext') {
        if (step === 1) {
          readAbout();
          const msg = !d.name.trim() ? 'Add your name.' : !(d.age >= 13 && d.age <= 100) ? 'Age must be between 13 and 100.'
            : !(d.kg >= 30 && d.kg <= 300) ? 'Check your body weight.' : !(d.cm >= 120 && d.cm <= 230) ? 'Check your height.' : '';
          if (msg) { $('#w-msg').textContent = msg; return; }
        }
        if (step === 2 && !(d.level && d.days && d.minutes)) { $('#w-msg').textContent = !d.level ? 'Pick your gym experience.' : !d.days ? 'Pick how many days a week.' : 'Pick how long each workout can be.'; return; }
        go(step + 1);
      } else if (act === 'wpick') {
        const k = b.dataset.k; d[k] = k === 'level' ? b.dataset.v : +b.dataset.v; keepDraft();
        $$(`[data-group="${k}"] .opt`).forEach((o) => { const on = o === b; o.classList.toggle('on', on); o.setAttribute('aria-pressed', on); });
        const m = $('#w-msg'); if (m) m.textContent = '';
      } else if (act === 'wstart') { await saveProfile(); location.hash = '#/today'; }
      else if (act === 'wsave') { await saveProfile(); toast('Profile saved'); location.hash = '#/manage/settings'; }
      else if (act === 'wnotes') { await saveProfile(); location.hash = '#/manage/data'; }
    };
  }

  /* body map: tap a muscle, zoom into it, pick exercises for today */
  function bodyPage(query) {
    const qs = new URLSearchParams(query || '');
    return { custom() { renderBody(qs.get('view') === 'back' ? 'back' : 'front', qs.get('first') === '1'); } };
  }
  function renderBody(view, first) {
    loadPlan();
    const FULL = [0, 0, 200, 460];
    let sel = null;
    const inPlanKeys = () => new Set(plan.items.map((i) => C.keyOf(i.name)));
    const pickedSet = () => { const have = inPlanKeys(); return new Set(Object.keys(B.MUSCLES).filter((m) => B.MUSCLES[m].ex.some(([n]) => have.has(C.keyOf(n))))); };
    const groups = ['Chest', 'Back', 'Shoulders', 'Arms', 'Legs', 'Abs', 'Neck'];
    const tp = typePlan(), p = profile();
    app.innerHTML = `<div class="bm">
      <div class="bm-head"><div><div class="eyebrow">${first && p && p.name ? 'Hi ' + esc(p.name) + ' · muscle guide' : 'Muscle guide'}</div><h1>Pick a muscle</h1></div>
        <div class="seg" id="bm-view" role="group" aria-label="Side">${['front', 'back'].map((v) => `<button data-v="${v}" class="${view === v ? 'on' : ''}" aria-pressed="${view === v}">${v === 'front' ? 'Front' : 'Back'}</button>`).join('')}</div></div>
      <div class="bm-stage" id="bm-stage"><div class="bm-flip" id="bm-flip">${B.figure(view, { done: pickedSet() })}</div>
        <div class="bm-tip" id="bm-tip" aria-live="polite">${first ? 'Tap any muscle to see exercises for it' : 'Tap a muscle'}</div></div>
      <div class="bm-panel" id="bm-panel" hidden></div>
      <div class="card bm-list" id="bm-list"><h2>All muscles</h2>${groups.map((g) => `<div class="bm-grp"><span class="bm-gl">${g}</span><div class="chips">${Object.keys(B.MUSCLES).filter((m) => B.MUSCLES[m].group === g).map((m) => `<button class="pchip" data-pick="${m}">${esc(B.MUSCLES[m].label)}</button>`).join('')}</div></div>`).join('')}
        <div class="bm-grp"><span class="bm-gl">Cardio</span><div class="chips"><button class="pchip" data-pick="cardio">Cardio</button></div></div></div>
      ${tp ? `<p class="small muted bm-plan">${esc(tp.name)} plan: ${tp.plan.sets} sets of ${tp.plan.reps} reps, ${tp.plan.rest} rest.</p>` : ''}
      <div class="bm-go" id="bm-go"></div>
    </div>`;
    const stage = $('#bm-stage'), flip = $('#bm-flip'), panel = $('#bm-panel'), tip = $('#bm-tip');
    const svg = () => flip.querySelector('svg');
    const paintGo = () => {
      const n = plan.items.length, el = $('#bm-go');
      el.innerHTML = n ? `<a class="btn primary big" href="#/today">Go to today · ${n} exercise${n === 1 ? '' : 's'}</a>` : '';
      el.classList.toggle('on', n > 0 && panel.hidden); // hidden while a muscle's list (with its own Add button) is open
      $('.bm').classList.toggle('has-go', n > 0);
    };
    paintGo();
    const viewBoxTo = (to, ms) => new Promise((res) => {
      const s = svg(); if (!s) return res();
      const from = s.getAttribute('viewBox').split(/\s+/).map(Number);
      if (calm()) { s.setAttribute('viewBox', to.join(' ')); return res(); }
      const t0 = performance.now();
      let fin = false;
      const done = () => { if (fin) return; fin = true; s.setAttribute('viewBox', to.join(' ')); res(); };
      const f = (t) => {
        if (fin) return;
        const x = Math.min(1, (t - t0) / ms), e = easeIO(x);
        s.setAttribute('viewBox', from.map((v, i) => (v + (to[i] - v) * e).toFixed(2)).join(' '));
        if (x < 1 && s.isConnected) requestAnimationFrame(f); else done();
      };
      requestAnimationFrame(f);
      setTimeout(done, ms + 150); // finishes even if the browser skips animation frames (app in the background)
    });
    const cropFor = (m) => {
      const g = svg().querySelector(`[data-m="${m}"]`); if (!g) return FULL;
      const bb = g.getBBox(), aspect = 1.35;
      let w = Math.max(bb.width * 1.5, 70), h = Math.max(bb.height * 1.5, 60);
      if (w / h < aspect) w = h * aspect; else h = w / aspect;
      return [bb.x + bb.width / 2 - w / 2, bb.y + bb.height / 2 - h / 2, w, h];
    };
    const setView = async (v) => {
      if (v === view) return;
      view = v;
      $$('#bm-view button').forEach((b) => { b.classList.toggle('on', b.dataset.v === v); b.setAttribute('aria-pressed', b.dataset.v === v); });
      if (!calm()) { flip.classList.add('turn-out'); await new Promise((r) => setTimeout(r, 180)); }
      flip.innerHTML = B.figure(v, { done: pickedSet(), sel });
      flip.classList.remove('turn-out'); flip.classList.add('turn-in');
      setTimeout(() => flip.classList.remove('turn-in'), 260);
    };
    const lastLine = (name) => {
      const lp = C.lastPerformance(C.keyOf(name), plan.date);
      if (!lp) return 'new';
      const work = lp.ex.sets.filter((s) => !s.warm);
      const top = (work.length ? work : lp.ex.sets).reduce((a, s) => (!a || (s.w || 0) > (a.w || 0) ? s : a), null);
      return top ? (wStr(top) || '') + (top.r ? ' × ' + top.r : '') : fmtDate(lp.date, false);
    };
    const openPanel = (m) => {
      const isCardio = m === 'cardio';
      const info = isCardio ? { label: 'Cardio', sci: 'Heart and lungs', group: 'Cardio', ex: C.LIBRARY.Cardio } : B.MUSCLES[m];
      const have = inPlanKeys();
      const names = info.ex.map(([n]) => n);
      const lib = new Set(names.map((n) => C.keyOf(n)));
      const own = C.groupsSorted().filter((g) => C.muscleOf(g.name) === info.group && !lib.has(g.key)).slice(0, 4).map((g) => g.name);
      let pre = 0;
      const row = (n) => {
        const k = C.keyOf(n), on = have.has(k), chk = !on && pre < 3 && !isCardio ? (pre++, true) : false;
        return `<label class="bm-ex ${on ? 'is-in' : ''}"><input type="checkbox" data-n="${esc(n)}" ${on ? 'checked disabled' : chk ? 'checked' : ''}><span class="bm-box" aria-hidden="true">✓</span><span class="nm">${esc(n)}</span><span class="lw">${on ? 'in today' : esc(lastLine(n))}</span></label>`;
      };
      panel.innerHTML = `<div class="bm-ph"><button class="icon-btn" data-act="bmback" aria-label="Back to the body map"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg></button>
          <div><div class="eyebrow">${esc(info.group)}</div><h2>${esc(info.label)}</h2><div class="small muted">${esc(info.sci)}</div></div></div>
        <div class="bm-exs">${names.map(row).join('')}${own.length ? `<div class="bm-sub">From your log</div>${own.map(row).join('')}` : ''}</div>
        <button class="btn primary big" data-act="bmadd" id="bm-add"></button>`;
      panel.hidden = false;
      panel.classList.remove('show'); void panel.offsetWidth; panel.classList.add('show');
      $('#bm-list').hidden = true;
      paintAdd(); paintGo();
    };
    const paintAdd = () => {
      const n = $$('#bm-panel input[type=checkbox]:checked:not(:disabled)').length, b = $('#bm-add'); if (!b) return;
      b.textContent = n ? `Add ${n} to today` : 'Pick exercises above'; b.disabled = !n;
    };
    const select = async (m) => {
      if (m === 'cardio') { sel = null; tip.textContent = 'Cardio'; openPanel('cardio'); panel.scrollIntoView({ behavior: calm() ? 'auto' : 'smooth', block: 'start' }); return; }
      const views = B.VIEWS;
      if (!views[view].includes(m)) await setView(view === 'front' ? 'back' : 'front');
      sel = m;
      $$('#bm-flip .m').forEach((g) => g.classList.toggle('sel', g.dataset.m === m));
      tip.innerHTML = `<b>${esc(B.MUSCLES[m].label)}</b> · ${esc(B.MUSCLES[m].sci)}`;
      stage.classList.add('zoomed');
      await viewBoxTo(cropFor(m), 520);
      openPanel(m);
      window.scrollTo({ top: 0, behavior: calm() ? 'auto' : 'smooth' }); // the zoomed muscle stays in view above its exercises
    };
    const back = async () => {
      sel = null;
      panel.hidden = true; $('#bm-list').hidden = false; paintGo();
      $$('#bm-flip .m').forEach((g) => g.classList.remove('sel'));
      stage.classList.remove('zoomed');
      tip.textContent = 'Tap a muscle';
      await viewBoxTo(FULL, 420);
    };
    app.onclick = async (e) => {
      const vb = e.target.closest('#bm-view button'); if (vb) { if (sel) await back(); setView(vb.dataset.v); return; }
      const g = e.target.closest('#bm-flip .m'); if (g) { if (sel === g.dataset.m) return; if (sel) { await back(); } select(g.dataset.m); return; }
      const pk = e.target.closest('[data-pick]'); if (pk) { window.scrollTo({ top: 0, behavior: calm() ? 'auto' : 'smooth' }); select(pk.dataset.pick); return; }
      const b = e.target.closest('[data-act]'); if (!b) return;
      if (b.dataset.act === 'bmback') { await back(); window.scrollTo({ top: 0, behavior: calm() ? 'auto' : 'smooth' }); }
      else if (b.dataset.act === 'bmadd') {
        const m = sel, grp = m ? B.MUSCLES[m].group : 'Cardio';
        const chosen = $$('#bm-panel input[type=checkbox]:checked:not(:disabled)').map((x) => x.dataset.n);
        const have = inPlanKeys();
        chosen.forEach((n) => { if (!have.has(C.keyOf(n))) { plan.items.push(buildItem(n, plan.date, grp)); have.add(C.keyOf(n)); } });
        if (!plan.muscles.includes(grp)) plan.muscles.push(grp);
        plan.t0 = plan.t0 || Date.now(); homeOpen = false;
        savePlan();
        toast(`Added ${chosen.length} to today`, { label: 'Open', run: () => { location.hash = '#/today'; } });
        await back();
        $$('#bm-flip .m').forEach((x) => { x.classList.toggle('picked', pickedSet().has(x.dataset.m)); });
        paintGo();
        window.scrollTo({ top: 0, behavior: calm() ? 'auto' : 'smooth' });
      }
    };
    app.onchange = (e) => { if (e.target.closest('#bm-panel')) paintAdd(); };
    app.onkeydown = (e) => { const g = e.target.closest && e.target.closest('#bm-flip .m'); if (g && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); g.dispatchEvent(new MouseEvent('click', { bubbles: true })); } };
  }

  /* ---------- router ---------- */
  let current = null;
  function route() {
    if (!window.Diet) $$('[data-r="diet"]').forEach((x) => { x.hidden = true; }); // the single-file pages have no diet.js
    const raw = location.hash.replace(/^#\/?/, '');
    const [pathStr, query] = raw.split('?');
    const [path, a0] = pathStr.split('/');
    let a = a0; try { a = a0 && decodeURIComponent(a0); } catch (e) { /* a stray % in the address */ }
    $$('#tabs a, #bottom a').forEach((x) => x.classList.toggle('on', x.dataset.r === ({ '': 'today', exercise: 'exercises', day: 'log', add: 'today', body: 'today' }[path] || path)));
    if ((!path || path === 'today') && needsWelcome()) { location.replace('#/welcome'); return; }
    document.body.classList.toggle('onboarding', path === 'welcome');
    let v;
    closeModal(); showTray(false); workoutMode(false); todayRender = null;
    if (pickerHandle) { pickerHandle.dispose(); pickerHandle = null; } // its taps must not reach the figures on other screens
    try {
      if (!path || path === 'today') v = todayPage(query);
      else if (path === 'welcome') v = welcomePage(a, query);
      else if (path === 'body') v = bodyPage(query);
      else if (path === 'home') v = home();
      else if (path === 'exercises') v = exercises();
      else if (path === 'exercise') v = exercisePage(a);
      else if (path === 'log') v = logPage();
      else if (path === 'day') v = dayPage(a);
      else if (path === 'add') v = todayPage(query);
      else if (path === 'manage') v = managePage(a);
      else if (path === 'diet' && window.Diet) v = window.Diet.page(a, query); // diet.js
      else if (path === 'measure' && window.Measure) v = window.Measure.page(a); // measure.js
      else v = todayPage();
    } catch (err) {
      console.error(err);
      v = { html: `<div class="empty"><h2>Something went wrong</h2><p class="muted">${esc(err.message)}</p><a class="btn" href="#/">Home</a></div>` };
    }
    app.onclick = app.oninput = app.onchange = app.onkeydown = null;
    app.classList.toggle('today-main', !path || path === 'today' || path === 'add');
    if (v.custom) v.custom(); else { app.innerHTML = v.html; if (v.mount) v.mount(); }
    // gentle page-in animation on navigation only (not on every tap inside a page)
    app.classList.remove('enter'); void app.offsetWidth; app.classList.add('enter');
    clearTimeout(route.t); route.t = setTimeout(() => app.classList.remove('enter'), 450);
    window.scrollTo(0, 0);
    paintResume(path);
  }

  /* ---------- sign-in screen + account ---------- */
  const cloudOn = !!(window.Cloud && window.Cloud.enabled);
  /* ---------- sign-in: mobile number and a texted code first, Google below ---------- */
  const COUNTRY_CODES = [['+91', 'India'], ['+1', 'US, Canada'], ['+44', 'UK'], ['+971', 'UAE'], ['+966', 'Saudi Arabia'], ['+974', 'Qatar'], ['+965', 'Kuwait'], ['+968', 'Oman'], ['+65', 'Singapore'], ['+60', 'Malaysia'], ['+61', 'Australia'], ['+64', 'New Zealand'], ['+94', 'Sri Lanka'], ['+977', 'Nepal'], ['+880', 'Bangladesh']];
  // the number as typed -> +<country code><number>. A typed "+code" wins over the list; a leading 0 is dropped.
  function toE164(cc, raw) {
    const t = String(raw || '').trim(), d = t.replace(/\D/g, '');
    return t.startsWith('+') ? '+' + d : cc + d.replace(/^0+/, '');
  }
  const phoneOk = (p) => (p.startsWith('+91') ? /^\+91[6-9]\d{9}$/.test(p) : /^\+[1-9]\d{6,14}$/.test(p));
  const prettyPhone = (p) => (/^\+91\d{10}$/.test(p) ? `+91 ${p.slice(3, 8)} ${p.slice(8)}` : p);
  function signInError(err, verifying) {
    const m = String((err && err.message) || '');
    console.warn('LastSet sign-in:', m);
    if (/failed to fetch|networkerror|load failed/i.test(m)) return 'No connection. Check your internet and try again.';
    if (verifying && /expired|invalid|otp_/i.test(m)) return 'That code is wrong or has expired. Check it, or tap Resend code.';
    if (/^429|rate limit|too many|security purposes/i.test(m)) return 'Too many tries. Wait a minute, then try again.';
    if (/captcha/i.test(m)) return 'Sign-in by mobile number needs a security check that is not set up yet. Please use Google for now.';
    if (/provider|disabled|not enabled|not allowed|sms_send_failed|error sending/i.test(m)) return 'Sign-in by mobile number is not switched on yet. Please use Google for now.';
    return verifying ? 'Could not check the code. Please try again.' : 'Could not send the code. Check the number and try again.';
  }
  function showLogin(error) {
    document.body.classList.add('logged-out');
    app.className = '';
    let cc = '+91', typed = '', phone = '', resendAt = 0, tick = null;
    const draw = (step, msg) => {
      clearInterval(tick);
      app.innerHTML = `<div class="auth">
        <div class="auth-logo"><svg viewBox="0 0 24 24" width="40" height="40" aria-hidden="true"><path d="M3 9v6M6 6v12M18 6v12M21 9v6M6 12h12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></div>
        <div class="auth-word">LastSet</div>
        ${step === 'number' ? `
        ${Inst && Inst.platform === 'ios' ? installSlot('login') : ''}
        <h1>Know what to train <span class="hl">today.</span></h1>
        <p class="auth-tag">LastSet reads your workouts, shows which muscles are fresh and what you lifted last time, so you can beat your last set.</p>
        <form class="otp" id="otp-num" novalidate>
          <label class="otp-l" for="otp-phone">Mobile number</label>
          <div class="phone-row">
            <select id="otp-cc" aria-label="Country code">${COUNTRY_CODES.map(([c, n]) => `<option value="${c}" ${c === cc ? 'selected' : ''}>${c} ${n}</option>`).join('')}</select>
            <input id="otp-phone" type="tel" inputmode="tel" autocomplete="tel-national" placeholder="${cc === '+91' ? '98765 43210' : 'Mobile number'}" value="${esc(typed)}" maxlength="20">
          </div>
          <button class="btn primary big" type="submit" id="otp-send">Send code</button>
          <p class="small muted otp-note">We text you a 6-digit code to sign in. No password needed.</p>
          <div class="notice" role="alert" id="otp-msg"${msg ? '' : ' hidden'}>${esc(msg || '')}</div>
        </form>
        <div class="or" role="separator"><span>or</span></div>
        <button class="btn google" id="go-google" type="button"><svg viewBox="0 0 48 48" width="20" height="20" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.1C12.4 13.6 17.7 9.5 24 9.5z"/><path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.6 5.9c4.4-4.1 7-10.1 7-17.6z"/><path fill="#FBBC05" d="M10.5 28.7c-.5-1.4-.8-3-.8-4.7s.3-3.2.8-4.7l-7.9-6.1C.9 16.4 0 20.1 0 24s.9 7.6 2.6 10.8l7.9-6.1z"/><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.6-5.9c-2.1 1.4-4.9 2.3-8.3 2.3-6.3 0-11.6-4.1-13.5-9.8l-7.9 6.1C6.5 42.6 14.6 48 24 48z"/></svg>Continue with Google</button>` : `
        <h1>Enter the <span class="hl">code</span></h1>
        <p class="auth-tag">We sent a 6-digit code by SMS to <b>${esc(prettyPhone(phone))}</b>. <button type="button" class="linkbtn" id="otp-change">Change number</button></p>
        <form class="otp" id="otp-ver" novalidate>
          <input id="otp-code" class="otp-code" type="text" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]*" maxlength="6" placeholder="······" aria-label="6-digit code from the SMS">
          <button class="btn primary big" type="submit" id="otp-go">Verify and sign in</button>
          <div class="notice" role="alert" id="otp-msg"${msg ? '' : ' hidden'}>${esc(msg || '')}</div>
        </form>
        <button type="button" class="linkbtn otp-resend" id="otp-resend" disabled></button>`}
        <p class="small muted auth-foot">Your workouts are saved to your own account, so they follow you to a new phone. Only you can see them. <a href="privacy">Privacy</a></p>
        ${step === 'number' && !(Inst && Inst.platform === 'ios') ? installSlot('login') : ''}
      </div>`;
      const say = (t) => { const el = $('#otp-msg'); el.textContent = t; el.hidden = !t; };
      if (step === 'number') {
        const sel = $('#otp-cc'), inp = $('#otp-phone'), btn = $('#otp-send');
        sel.onchange = () => { cc = sel.value; inp.placeholder = cc === '+91' ? '98765 43210' : 'Mobile number'; inp.focus(); };
        $('#go-google').onclick = () => { if (navigator.onLine) window.Cloud.signIn(); else say('No connection. Check your internet and try again.'); };
        $('#otp-num').onsubmit = async (e) => {
          e.preventDefault();
          if (btn.disabled) return;
          typed = inp.value; cc = sel.value;
          const p = toE164(cc, typed);
          if (!phoneOk(p)) { say(p.startsWith('+91') ? 'Enter your 10-digit mobile number.' : 'Enter your mobile number with its country code.'); inp.focus(); return; }
          btn.disabled = true; btn.textContent = 'Sending…'; say('');
          try { await window.Cloud.sendCode(p); phone = p; resendAt = Date.now() + 30000; draw('code'); }
          catch (err) { btn.disabled = false; btn.textContent = 'Send code'; say(signInError(err, false)); }
        };
      } else {
        const code = $('#otp-code'), go = $('#otp-go'), rb = $('#otp-resend');
        const paint = () => {
          const s = Math.ceil((resendAt - Date.now()) / 1000);
          rb.disabled = s > 0; rb.textContent = s > 0 ? `Resend code in 0:${String(s).padStart(2, '0')}` : 'Resend code';
          if (s <= 0) clearInterval(tick);
        };
        tick = setInterval(paint, 500); paint();
        $('#otp-change').onclick = () => draw('number');
        rb.onclick = async () => {
          rb.disabled = true;
          try { await window.Cloud.sendCode(phone); resendAt = Date.now() + 30000; clearInterval(tick); tick = setInterval(paint, 500); paint(); say('New code sent.'); }
          catch (err) { paint(); say(signInError(err, false)); }
        };
        const submit = async () => {
          if (go.disabled) return;
          const t = code.value.replace(/\D/g, '');
          if (t.length !== 6) { say('Enter the 6-digit code from the SMS.'); code.focus(); return; }
          go.disabled = true; go.textContent = 'Checking…'; say('');
          try { await window.Cloud.verifyCode(phone, t); clearInterval(tick); location.hash = '#/today'; location.reload(); }
          catch (err) { go.disabled = false; go.textContent = 'Verify and sign in'; say(signInError(err, true)); code.select(); }
        };
        code.oninput = () => { const v = code.value.replace(/\D/g, '').slice(0, 6); if (v !== code.value) code.value = v; if (v.length === 6) submit(); };
        $('#otp-ver').onsubmit = (e) => { e.preventDefault(); submit(); };
        code.focus();
      }
    };
    draw('number', error);
  }

  const syncText = (st) => ({ ok: 'Backed up', syncing: 'Syncing…', pending: 'Saving…', offline: 'Offline · will sync', error: 'Sync problem · will retry', idle: '' }[st.state] || '');
  function paintPill() {
    const el = $('#sync-pill'); if (!el || !cloudOn) return;
    const st = window.Cloud.status;
    el.hidden = !window.Cloud.session();
    el.textContent = (st.state === 'ok' ? '☁ ' : st.state === 'error' ? '⚠ ' : '☁ ') + (syncText(st) || 'Account');
    el.classList.toggle('bad', st.state === 'error');
    const live = $('#acct-status'); if (live) live.textContent = syncText(st) + (st.state === 'ok' && st.at ? ' · ' + new Date(st.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '') + (st.state === 'error' && st.msg ? ' (' + st.msg + ')' : '');
  }
  window.LastSetUI = {
    h: { toast, openModal, closeModal }, // for diet.js
    refresh() {
      paintPill();
      applyTheme(); // the look may have been changed on another device
      const p = location.hash.replace(/^#\/?/, '').split(/[/?]/)[0];
      if (['', 'today'].includes(p) && needsWelcome()) { route(); return; } // first sync found nothing: new account
      // Today with nothing in progress: redraw, so workouts that just arrived (first sign-in on a new phone) show at once.
      // Not while you are typing or have exercises open, so a sync never jumps the screen mid-workout.
      const typing = document.activeElement && /^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement.tagName);
      if (['', 'today'].includes(p) && $('#modal').hidden && !typing && !inWorkout() && dataSig() !== todaySig) { route(); return; }
      if (!['', 'today', 'add', 'manage', 'welcome', 'body'].includes(p) && $('#modal').hidden) route();
    },
  };

  function accountTab(head) {
    const u = window.Cloud.session().user;
    return {
      html: head + `
        <div class="card" style="margin-bottom:12px"><h2>Your account</h2>
          <div class="acct-row">${u.avatar ? `<img class="avatar" src="${esc(u.avatar)}" alt="" referrerpolicy="no-referrer">` : '<span class="avatar ph" aria-hidden="true"></span>'}<div><div><b>${esc(u.name || 'Signed in')}</b></div><div class="muted small">${esc(u.email || (u.phone ? '+' + String(u.phone).replace(/^\+/, '') : ''))}</div></div></div>
          <p class="small" style="margin:12px 0 4px"><b>Backup:</b> <span id="acct-status"></span></p>
          <p class="small muted" style="margin:0 0 12px">Every change is saved to your account automatically, and also works offline. Sign in on a new phone and everything comes back.</p>
          <div class="actions-inline"><button class="btn" id="acct-sync">Sync now</button><button class="btn" id="acct-out">Sign out</button></div>
        </div>
        <div class="card"><h2>Delete my account</h2>
          <p class="small muted" style="margin:0 0 10px">Permanently erases your account and every workout stored for you, here and in the cloud. This cannot be undone.</p>
          <button class="btn danger" id="acct-del">Delete my account and data</button>
          <p class="small muted" style="margin:12px 0 0"><a href="privacy">Privacy policy</a></p>
        </div>`,
      mount() {
        paintPill();
        $('#acct-sync').onclick = () => { window.Cloud.sync(); toast('Syncing…'); };
        $('#acct-out').onclick = () => {
          const st = window.Cloud.status.state;
          openModal(`<h2>Sign out?</h2><p class="muted">${st === 'ok' ? 'Your workouts are backed up. They will be removed from this phone and come back when you sign in again.' : 'Your latest changes may not be backed up yet. If you sign out now they could be lost.'}</p><div class="actions"><button class="btn" data-x>Cancel</button>${st === 'ok' ? '' : '<button class="btn" data-sync>Sync first</button>'}<button class="btn danger" data-ok>Sign out</button></div>`, (m) => {
            m.querySelector('[data-x]').onclick = closeModal;
            const s = m.querySelector('[data-sync]'); if (s) s.onclick = () => { window.Cloud.sync(); closeModal(); toast('Syncing… try again in a moment'); };
            m.querySelector('[data-ok]').onclick = () => window.Cloud.signOut();
          });
        };
        $('#acct-del').onclick = () => {
          openModal(`<h2>Delete your account?</h2><p class="muted">This erases your account and all your workouts permanently. Type <b>DELETE</b> to confirm.</p><input id="del-confirm" autocomplete="off" style="width:100%" aria-label="Type DELETE to confirm"><div class="actions"><button class="btn" data-x>Cancel</button><button class="btn danger" data-ok disabled>Delete everything</button></div>`, (m) => {
            const ok = m.querySelector('[data-ok]');
            $('#del-confirm').oninput = (e) => { ok.disabled = e.target.value.trim() !== 'DELETE'; };
            m.querySelector('[data-x]').onclick = closeModal;
            ok.onclick = async () => { ok.disabled = true; ok.textContent = 'Deleting…'; try { await window.Cloud.deleteAccount(); } catch (e) { ok.textContent = 'Delete everything'; ok.disabled = false; toast('Could not delete: ' + e.message); } };
          });
        };
      },
    };
  }

  /* a newer version of the app was saved (sw.js). Just opened and not touched yet: switch to it straight away.
     Otherwise offer it; nothing is lost either way, the workout in progress is saved all the time. */
  let touched = false, told = false;
  ['pointerdown', 'keydown'].forEach((k) => document.addEventListener(k, () => { touched = true; }, { once: true, capture: true }));
  function newVersion() {
    if (told) return;
    if (window.LastSetIntro) { setTimeout(newVersion, 400); return; } // the launch animation is still on: let it finish
    told = true;
    let before = 0; try { before = +sessionStorage.getItem('lastset:switched') || 0; sessionStorage.setItem('lastset:switched', String(performance.timeOrigin + performance.now())); } catch (e) { before = Infinity; }
    const recent = performance.timeOrigin + performance.now() - before < 10 * 60e3; // never reload over and over
    if (!touched && !recent) location.reload();
    else toast('LastSet has been updated', { label: 'Reload', run: () => location.reload() });
  }

  async function boot() {
    // register first, so the app also works offline (and installs) before anyone signs in
    if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
      const sw = navigator.serviceWorker;
      if (sw.controller) { // not on the very first visit, where everything is new anyway
        sw.addEventListener('controllerchange', newVersion);
        sw.addEventListener('message', (e) => { if (e.data && e.data.lastset === 'new-version') newVersion(); });
      }
      sw.register('sw.js').catch(() => {});
    }
    if (cloudOn) {
      window.Cloud.readAuth();
      const r = window.Cloud.consumeRedirect();
      if (!window.Cloud.session()) { showLogin(r && r.error); return; }
    }
    try {
      await C.load(cloudOn ? window.Cloud.dbName() : undefined);
      C.addLibrary(B.library());
      let warned = 0;
      C.hooks.unsaved = () => { if (Date.now() - warned > 60000) { warned = Date.now(); toast('Could not save on this phone. Free up some storage, then try again.'); } };
      applyTheme();
      try { navigator.storage && navigator.storage.persist && navigator.storage.persist(); } catch (e) { /* ignore */ }
      window.addEventListener('hashchange', route);
      if (cloudOn) { window.Cloud.onStatus(paintPill); paintPill(); }
      initRestBar();
      route();
      if (cloudOn) window.Cloud.start();
    } catch (e) { app.innerHTML = `<div class="empty"><h2>Could not start</h2><p class="muted">${esc(e.message)}</p></div>`; console.error(e); }
  }
  boot();
})();

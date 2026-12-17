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
  function openModal(html, mount) {
    const m = $('#modal');
    m.innerHTML = `<div class="sheet" role="dialog" aria-modal="true">${html}</div>`;
    m.hidden = false;
    m.onclick = (e) => { if (e.target === m) closeModal(); };
    if (mount) mount(m);
    const f = $('input,textarea,select', m); if (f) f.focus();
  }
  function closeModal() { const m = $('#modal'); m.hidden = true; m.innerHTML = ''; }
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('#modal').hidden) closeModal(); });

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
    const prRows = d.prs.slice(0, 8).map(({ g, p }) => `<li><a class="row" href="#/exercise/${g.key}"><span><span class="name">${esc(g.name)}</span><br><span class="muted small">${esc(bestSetText(p))} · ${esc(fmtDate(p.date, false))}</span></span><span class="meta"><b class="pr-star">${g.metric === 'best1' ? 'est 1RM ' : ''}${num(p[g.metric])}</b><br>from ${num(p.prevBest)}</span></a></li>`).join('');
    const impRows = d.improved.slice(0, 8).map((r) => `<li><a class="row" href="#/exercise/${r.g.key}"><span><span class="name">${esc(r.g.name)}</span><br><span class="muted small">est 1RM ${num(r.start)} → ${num(r.now)} · ${r.g.count} sessions</span></span><span class="meta">${C.sparkline(r.pts.map((p) => p.best1))}<br><b class="up">+${Math.round(r.pct * 100)}%</b></span></a></li>`).join('');
    const html = `
      <div class="page-head"><div><h1>Your training</h1><div class="muted small">${d.sessions.length} workout day${d.sessions.length === 1 ? '' : 's'}${years >= 0.2 ? ` over ${years} years` : ''} · ${esc(fmtDate(first.date))}${first.date === last.date ? '' : ' → ' + esc(fmtDate(last.date))}</div></div>
        <a class="btn primary" href="#/today">Start today's workout</a></div>
      <div class="stats">
        <div class="card stat"><div class="v">${days30}</div><div class="l">workouts, last 30 days</div><div class="d ${delta >= 0 ? 'up' : 'down'}">${delta >= 0 ? '▲' : '▼'} ${Math.abs(delta)} vs previous 30</div></div>
        <div class="card stat"><div class="v">${d.streak}</div><div class="l">week${d.streak === 1 ? '' : 's'} streak</div><div class="d muted">weeks in a row with a workout</div></div>
        <div class="card stat"><div class="v">${d.sessions.length}</div><div class="l">workout days logged</div></div>
        <div class="card stat"><div class="v">${d.sets.toLocaleString()}</div><div class="l">sets logged</div></div>
        <div class="card stat"><div class="v">${C.groupsSorted().length}</div><div class="l">different exercises</div></div>
      </div>
      <div class="card" style="margin-bottom:12px"><h2>Last workout <a class="small" href="#/day/${last.date}">${esc(fmtDay(last.date))}${last.label ? ' · ' + esc(last.label) : ''} →</a></h2>
        <div class="chips">${last.exercises.slice(0, 14).map((e) => `<span class="chip">${esc(P.tidyName(e.name))}</span>`).join('')}</div></div>
      <div class="card" style="margin-bottom:12px"><h2>Consistency <span class="muted small">last 12 months</span></h2><div id="heat"></div></div>
      <div class="card" style="margin-bottom:12px"><h2>Workouts per month <span class="muted small">last 24 months</span></h2><div id="months"></div></div>
      <div class="grid g2">
        <div class="card"><h2>Recent personal records <span class="muted small">last 60 days</span></h2>${prRows ? `<ul class="list">${prRows}</ul>` : '<div class="empty">No new records in the last 60 days — go get one.</div>'}</div>
        <div class="card"><h2>Most improved <span class="muted small">est. 1RM, early → now</span></h2>${impRows ? `<ul class="list">${impRows}</ul>` : '<div class="empty">Needs a few more sessions per exercise.</div>'}</div>
      </div>`;
    return {
      html,
      mount() {
        const counts = new Map();
        d.sessions.forEach((s) => counts.set(s.date, s.exercises.reduce((a, e) => a + Math.max(e.sets.length, 1), 0)));
        C.heatmap($('#heat'), counts, d.today);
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
    const html = `
      <div class="page-head"><h1>Exercises</h1><span class="muted small" id="ex-count"></span></div>
      <div class="actions-inline" style="margin-bottom:12px">
        <input class="search" id="ex-q" type="search" placeholder="Search all exercises…" aria-label="Search exercises" autocomplete="off">
        <label class="small muted"><input type="checkbox" id="ex-once"> hide one-offs</label>
      </div>
      <div class="card"><ul class="list" id="ex-list"></ul></div>`;
    return {
      html,
      mount() {
        const all = C.groupsSorted();
        const draw = () => {
          const q = $('#ex-q').value.trim().toLowerCase(), once = $('#ex-once').checked;
          const rows = all.filter((g) => (!q || g.name.toLowerCase().includes(q) || [...g.variants.keys()].some((v) => v.toLowerCase().includes(q))) && (!once || g.count > 1));
          $('#ex-count').textContent = `${rows.length} of ${all.length}`;
          $('#ex-list').innerHTML = rows.slice(0, 400).map((g) => {
            const best = g.series.reduce((a, p) => Math.max(a, p[g.metric] || 0), 0);
            return `<li><a class="row" href="#/exercise/${g.key}"><span class="name">${esc(g.name)}</span><span class="meta">${g.count}× · last ${esc(fmtDate(g.last, false))}${best ? `<br>best ${num(best)}${g.metric === 'best1' ? ' est 1RM' : g.metric === 'bestReps' ? ' reps' : ' min'}` : ''}</span></a></li>`;
          }).join('') || '<li class="empty">Nothing matches.</li>';
        };
        $('#ex-q').addEventListener('input', draw); $('#ex-once').addEventListener('change', draw);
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
      <p class="small"><a href="#/exercises">← Exercises</a></p>
      <div class="page-head"><div><h1>${esc(g.name)}</h1><div class="muted small">${g.count} sessions · ${esc(fmtDate(g.first))} → ${esc(fmtDate(g.last))}</div></div>
        <div class="actions-inline"><button class="btn sm" data-act="rename">Rename</button><a class="btn sm primary" href="#/today?ex=${key}">Log it</a></div></div>
      <div class="stats">
        <div class="card stat"><div class="v">${best ? esc(metricNow(g, best)) : '–'}</div><div class="l">best ${g.metric === 'best1' ? 'est. 1RM' : g.metric === 'bestReps' ? 'reps' : 'minutes'}</div><div class="d muted">${best ? esc(fmtDate(best.date)) : ''}</div></div>
        <div class="card stat"><div class="v">${firstP ? esc(num(firstP[g.metric])) : '–'}</div><div class="l">first logged</div><div class="d muted">${firstP ? esc(fmtDate(firstP.date)) : ''}</div></div>
        <div class="card stat"><div class="v ${change > 0 ? 'up' : change < 0 ? 'down' : ''}">${change == null ? '–' : (change >= 0 ? '+' : '') + Math.round(change * 100) + '%'}</div><div class="l">early → recent</div></div>
        <div class="card stat"><div class="v">${pts.filter((p) => p.pr).length}</div><div class="l">personal records</div></div>
      </div>
      ${tgBox ? `<div class="card target-card" style="margin-bottom:12px">${tgBox}</div>` : ''}
      <div class="card" style="margin-bottom:12px">
        <div class="actions-inline" style="justify-content:space-between;margin-bottom:8px">
          <div class="seg" id="metric-seg">${uniq.map((m) => `<button data-m="${m}" class="${m === metric ? 'on' : ''}">${METRICS[m].label}</button>`).join('')}</div>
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
            label: `${METRICS[metric].label}: <b>${num(p[metric])}${metric === 'minutes' ? ' min' : metric === 'top' && p.topUnit ? ' ' + p.topUnit : ''}</b>${bestSetText(p) ? '<br>' + esc(bestSetText(p)) : ''}${p.pr ? '<br>★ personal record' : ''}`,
          })), { label: g.name + ' ' + METRICS[metric].label, overlay });
        };
        $('#metric-seg').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; metric = b.dataset.m; $$('#metric-seg button').forEach((x) => x.classList.toggle('on', x === b)); draw(); };
        $('#range-seg').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; range = b.dataset.r; $$('#range-seg button').forEach((x) => x.classList.toggle('on', x === b)); draw(); };
        draw();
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
      html: `<div class="page-head"><h1>Workout log</h1><span class="muted small" id="log-count"></span></div>
        <input class="search" id="log-q" type="search" placeholder="Search days, exercises, notes…" aria-label="Search the log" autocomplete="off" style="margin-bottom:8px">
        <div id="log-list"></div>`,
      mount() {
        const draw = () => {
          const q = $('#log-q').value.trim().toLowerCase();
          const rows = S.sessions.filter((s) => !q || s.exercises.some((e) => e.name.toLowerCase().includes(q) || (e.raw || '').toLowerCase().includes(q)) || (s.label || '').toLowerCase().includes(q) || (s.note || '').toLowerCase().includes(q) || s.date.includes(q)).slice().reverse();
          $('#log-count').textContent = `${rows.length} days`;
          let html = '', cur = '';
          rows.slice(0, 500).forEach((s) => {
            const mk = s.date.slice(0, 7);
            if (mk !== cur) { cur = mk; html += `${html ? '</ul></div>' : ''}<div class="month">${C.MONTHS[+mk.slice(5) - 1]} ${mk.slice(0, 4)}</div><div class="card"><ul class="list">`; }
            const sets = s.exercises.reduce((a, e) => a + e.sets.length, 0);
            html += `<li><a class="row" href="#/day/${s.date}"><span><span class="name">${esc(fmtDay(s.date))}${s.label ? ' · ' + esc(s.label) : ''}</span><br><span class="muted small">${esc(s.exercises.slice(0, 5).map((e) => P.tidyName(e.name)).join(', '))}${s.exercises.length > 5 ? '…' : ''}</span>${soreTag(s) ? `<br>${soreTag(s)}` : ''}</span><span class="meta">${s.exercises.length} exercises<br>${sets} sets</span></a></li>`;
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
    const s = S.byDate.get(date);
    const ex = idx == null ? null : s.exercises[idx];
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
      if (del) del.onclick = async () => { s.exercises.splice(idx, 1); s.edited = true; await C.saveSessions(); closeModal(); toast('Exercise deleted'); route(); };
      m.querySelector('[data-ok]').onclick = async () => {
        const exs = parse();
        if (!exs.length) { closeModal(); return; }
        exs.forEach((e) => { delete e.check; });
        // the text has no straps / wraps words for what the app logged, so carry them over set by set
        const nu = exs[0];
        if (ex && exs.length === 1 && !C.supportFromText([nu.raw, nu.name, nu.note].join(' ')).length) {
          if (ex.sets.some((x) => Array.isArray(x.sup))) {
            nu.sets.forEach((x, j) => { const o = ex.sets[j]; if (o && Array.isArray(o.sup)) x.sup = o.sup.slice(); });
            nu.support = ['straps', 'wraps'].filter((k) => nu.sets.some((x) => x.sup && x.sup.includes(k)));
          } else if (Array.isArray(ex.support)) nu.support = ex.support.slice();
        }
        if (idx == null) s.exercises.push(...exs); else s.exercises.splice(idx, 1, ...exs);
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
      <p class="small actions-inline" style="justify-content:space-between"><a href="#/log">← Log</a><span>${prevS ? `<a href="#/day/${prevS.date}">‹ ${esc(fmtDate(prevS.date, false))}</a>` : ''} ${nextS ? ` &nbsp; <a href="#/day/${nextS.date}">${esc(fmtDate(nextS.date, false))} ›</a>` : ''}</span></p>
      <div class="page-head"><div><h1>${esc(fmtDay(s.date))}</h1><div class="muted small">${s.label ? esc(s.label) + ' · ' : ''}${s.exercises.length} exercises${s.srcNote ? ' · from note “' + esc(s.srcNote.replace(/\.json$/, '')) + '”' : ''}</div></div>
        <div class="actions-inline"><button class="btn sm" data-act="meta">Edit date / label</button><button class="btn sm primary" data-act="addex">+ Exercise</button></div></div>
      ${s.dateFixed ? `<div class="notice" style="margin-bottom:10px">This day was written as <b>${esc(s.rawDate)}</b> in your note, which looked like a typo, so it was filed under ${esc(fmtDate(s.date))}. Use “Edit date / label” if that is wrong.</div>` : ''}
      ${s.note ? `<div class="muted small" style="margin-bottom:8px">Note: ${esc(s.note)}</div>` : ''}
      ${C.sessionMuscles(s).length ? `<div class="card" style="margin-bottom:12px"><h2>Soreness next day</h2><p class="small muted" style="margin:0 0 10px">Feeling a muscle the day after means that session did its job.</p>${C.sessionMuscles(s).map((m) => soreRow(s, m)).join('')}</div>` : ''}
      <div class="card">${s.exercises.length ? s.exercises.map((e, i) => {
        const g = S.G.get(C.keyOf(e.name));
        const pr = g && g.series.find((p) => p.date === date && p.pr);
        return `<div class="ex-card"><div class="head"><a href="#/exercise/${g ? g.key : ''}">${esc(P.tidyName(e.name))}</a>${pr ? '<span class="chip pr">★ PR</span>' : ''}${C.supportChips(e, s)}<button class="btn sm" data-act="edit" data-i="${i}">Edit</button></div>
          <div class="sets">${fmtSets(e.sets, e) || '<span class="muted">no sets recorded</span>'}</div>${e.note ? `<div class="muted small">${esc(e.note)}</div>` : ''}${e.check ? '<div class="flag">Couldn’t fully read this line — tap Edit to fix.</div>' : ''}
          ${e.raw ? `<details><summary class="muted small" style="cursor:pointer">original text</summary><div class="raw">${esc(e.raw)}</div></details>` : ''}</div>`;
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
            openModal(`<h2>Delete ${esc(fmtDay(date))}?</h2><p class="muted">This removes the day and its ${s.exercises.length} exercises from the app (your Keep notes are untouched).</p><div class="actions"><button class="btn" data-x>Cancel</button><button class="btn danger" data-ok>Delete</button></div>`, (m) => {
              m.querySelector('[data-x]').onclick = closeModal;
              m.querySelector('[data-ok]').onclick = async () => { S.sessions.splice(S.sessions.indexOf(s), 1); await C.saveSessions(); closeModal(); toast('Day deleted'); location.hash = '#/log'; };
            });
          } else if (act === 'meta') {
            openModal(`<h2>Date & label</h2><div class="form-row"><label class="field"><span>Date</span><input type="date" id="md" value="${esc(s.date)}"></label><label class="field"><span>Label (e.g. Legs)</span><input id="ml" value="${esc(s.label || '')}"></label></div><div class="actions"><button class="btn" data-x>Cancel</button><button class="btn primary" data-ok>Save</button></div>`, (m) => {
              m.querySelector('[data-x]').onclick = closeModal;
              m.querySelector('[data-ok]').onclick = async () => {
                const nd = $('#md').value;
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
  const SW = (() => { try { const v = JSON.parse(localStorage.getItem(SW_KEY) || 'null'); if (v && typeof v.t0 === 'number') return { run: !!v.run, t0: v.t0, acc: +v.acc || 0 }; } catch (e) { /* ignore */ } return { run: false, t0: 0, acc: 0 }; })();
  const swSave = () => { try { localStorage.setItem(SW_KEY, JSON.stringify(SW)); } catch (e) { /* ignore */ } };
  const swMs = () => Math.max(0, SW.acc + (SW.run ? Date.now() - SW.t0 : 0));
  const fmtSW = (ms) => { const s = Math.floor(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
  // a rest left running for hours (forgot to stop it) is not a rest any more
  if (SW.run && swMs() > 3 * 3600 * 1000) { SW.run = false; SW.acc = 0; swSave(); }
  let swTick = null;
  function paintRest() {
    const bar = $('#restbar'); if (!bar) return;
    const ms = swMs();
    bar.classList.toggle('running', SW.run);
    bar.classList.toggle('paused', !SW.run && ms > 0);
    $('#rb-clock').textContent = fmtSW(ms);
    $('#rb-label').textContent = SW.run ? 'Resting · tap to pause' : ms ? 'Paused · tap to go' : 'Tap to start rest';
    $('#rb-reset').hidden = !ms;
    $('#rb-toggle').setAttribute('aria-pressed', String(SW.run));
  }
  function swLoop() { clearInterval(swTick); swTick = SW.run ? setInterval(paintRest, 250) : null; paintRest(); }
  function swStart(fresh) { if (fresh || !SW.run) { SW.acc = fresh ? 0 : swMs(); SW.t0 = Date.now(); } SW.run = true; swSave(); swLoop(); showTray(trayOn); }
  function swPause() { SW.acc = swMs(); SW.run = false; swSave(); swLoop(); showTray(trayOn); }
  function swReset() { SW.acc = 0; SW.t0 = Date.now(); SW.run = false; swSave(); swLoop(); showTray(trayOn); }
  const autoRest = () => S.prefs.autoRest !== false;
  function initRestBar() {
    const t = $('#rb-toggle'), r = $('#rb-reset'); if (!t) return;
    t.onclick = () => { if (SW.run) swPause(); else swStart(false); };
    r.onclick = (e) => { e.stopPropagation(); swReset(); };
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') swLoop(); });
    swLoop();
  }
  /* the rest stopwatch only appears on the workout screen once you start a set (tick one), never before
     and on no other screen (it keeps timing in the background). The tray holds it and the Save button. */
  let trayOn = false;
  const setsStarted = () => !!(plan && plan.items.some((i) => (i.cardio ? i.done : i.sets.some((x) => x.done))));
  function showTray(on) {
    trayOn = on;
    const tray = $('#tray'), bar = $('#restbar'), f = $('#tray-finish'); if (!tray) return;
    if (!on && f) f.hidden = true;
    const rest = on && (SW.run || swMs() > 0 || setsStarted());
    if (bar) bar.hidden = !rest;
    const vis = rest || !!(on && f && !f.hidden);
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
  const soreTag = (s) => Object.entries(s.soreness || {}).filter(([, v]) => v >= 1).map(([m, v]) => `<span class="chip sup">${esc(m)}: ${esc(C.SORE_LEVELS[v].label.toLowerCase())}</span>`).join(' ');
  async function handleSore(b) {
    const d = b.dataset.d, m = b.dataset.m, v = +b.dataset.v;
    const s = S.byDate.get(d); if (!s) return;
    const same = s.soreness && s.soreness[m] === v;
    await C.setSoreness(d, m, same ? null : v);
    if (!same) toast(`${m}: ${C.SORE_LEVELS[v].label.toLowerCase()}. ${C.SORE_LEVELS[v].note}`);
  }

  /* ---------- TODAY (plan + log in one place) ---------- */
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
    const started = plan && plan.items && plan.items.some((i) => i.done || i.sets.some((s) => s.done));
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
        return { w: s.w == null ? '' : s.w, r: s.r == null ? '' : s.r, f: !!s.f, done: false, base: s.w == null ? null : s.w, straps: sup.includes('straps'), wraps: sup.includes('wraps') };
      });
      // today's target from the progression model (core.js liftTarget)
      const tg = C.liftTarget(key, date);
      if (tg) it.target = { w: tg.w, r: tg.r, lastW: tg.last.w, rHi: tg.rHi, kind: tg.kind, why: tg.why, plateau: tg.plateau, perMonth: tg.trend ? r2(tg.trend.perMonth) : null };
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

  function todayPage(query) {
    loadPlan();
    // deep links: #/today?ex=<exercise key>&date=YYYY-MM-DD
    const qs = new URLSearchParams(query || '');
    if (qs.get('date') && /^\d{4}-\d{2}-\d{2}$/.test(qs.get('date'))) { plan.date = qs.get('date'); plan.items = []; plan.muscles = []; }
    if (qs.get('ex')) {
      const g = S.G.get(qs.get('ex'));
      if (g && !plan.items.some((i) => C.keyOf(i.name) === g.key)) plan.items.push(buildItem(g.name, plan.date));
    }
    if (query) { savePlan(); try { history.replaceState(null, '', '#/today'); } catch (e) { /* ignore */ } }
    let finishing = false;
    let predSel = null; // { id, alt } when you pick another day type or version on the Up next card
    let planSel = null; // a day of your weekly plan picked instead of the suggested one
    let pickOpen = false, jumpTo = null, justPicked = null; // mannequin picker: open while choosing; then jump to the new exercises
    const agoDays = (d) => { const n = C.daysBetween(d, C.todayISO()); return n <= 0 ? 'today' : n === 1 ? 'yesterday' : n + ' days ago'; };
    const lastShort = (name) => {
      const lp = C.lastPerformance(C.keyOf(name), plan.date);
      if (!lp) return 'new';
      if (lp.ex.minutes != null && !lp.ex.sets.length) return lp.ex.minutes + ' min';
      const work = lp.ex.sets.filter((s) => !s.warm);
      const top = (work.length ? work : lp.ex.sets).reduce((a, s) => (!a || (s.w || 0) > (a.w || 0) ? s : a), null);
      if (!top) return '';
      const w = wStr(top), r = /\d/.test(C.repStr(top) || '') ? C.repStr(top) : '';
      return `${w ? w + (r ? ' × ' : '') : ''}${r || ''}${lp.ex.sets.length > 1 ? ` · ${lp.ex.sets.length} sets` : ''}`;
    };
    showTray(true);
    const names = C.groupsSorted().map((g) => g.name);
    const finishCount = () => plan.items.reduce((a, i) => a + (i.cardio ? (i.done ? 1 : 0) : i.sets.filter((s) => s.done).length), 0);

    const render = () => {
      const last = C.muscleLast(), today = C.todayISO();
      const ago = (m) => { if (!last[m]) return 'never'; const d = C.daysBetween(last[m], today); return d === 0 ? 'today' : d === 1 ? 'yesterday' : d + 'd ago'; };
      const main = ['Chest', 'Back', 'Shoulders', 'Arms', 'Legs'];
      const sug = main.slice().sort((a, b) => (last[a] ? C.daysBetween(last[a], today) : 999) - (last[b] ? C.daysBetween(last[b], today) : 999)).pop();
      const d = C.parseISO(plan.date);
      const dateTitle = `${['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][d.getUTCDay()]}, ${d.getUTCDate()} ${C.MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
      const sess = S.byDate.get(plan.date);
      const inPlan = new Set(plan.items.map((i) => C.keyOf(i.name)));
      const sugEx = plan.muscles.length ? C.suggestFor(plan.muscles, inPlan) : [];

      const logged = sess && sess.exercises.length ? `<div class="card" style="margin-bottom:12px"><h2>Logged ${plan.date === today ? 'today' : 'this day'} <a class="small" href="#/day/${plan.date}">Open →</a></h2>
        ${sess.exercises.map((e) => { const g = S.G.get(C.keyOf(e.name)); const pr = g && g.series.find((p) => p.date === plan.date && p.pr); return `<div class="ex-card"><div class="head"><b>${esc(P.tidyName(e.name))}</b>${pr ? '<span class="chip pr">★ PR</span>' : ''}${C.supportChips(e, sess)}</div><div class="sets">${fmtSets(e.sets, e) || '<span class="muted">no sets</span>'}</div></div>`; }).join('')}</div>` : '';

      const items = plan.items.map((it, i) => {
        const key = C.keyOf(it.name);
        const step = stepOf(it.unit);
        const allDone = !it.cardio && it.sets.length > 0 && it.sets.every((s) => s.done);
        const doneCount = it.cardio ? 0 : it.sets.filter((s) => s.done).length;
        const head = `<div class="head"><a class="name" href="#/exercise/${esc(key)}">${esc(it.name)}</a><span class="actions-inline">${allDone ? '<span class="done-badge">✓ Done</span>' : ''}${it.cardio || allDone ? '' : `<select data-f="unit" aria-label="Weight unit">${['kg', 'db', 'kb', 'bb', 'stack', 'plate', 'lb'].map((u) => `<option ${it.unit === u ? 'selected' : ''}>${u}</option>`).join('')}</select>`}<button class="btn sm" data-act="rmitem" aria-label="Remove ${esc(it.name)}">✕</button></span></div>`;
        const info = `<div class="muted small">${it.lastDate ? `Last time (${esc(fmtDate(it.lastDate, false))}): ${it.lastHtml}` : 'Not done before — enter your first weight.'}</div>${it.target && !allDone ? targetBox(it.target, it.unit, true, it.targetUsed) : it.hint ? `<div class="hint">${esc(it.hint)}</div>` : ''}`;
        if (it.cardio) return `<div class="card item ${it.done ? 'is-complete' : ''}" data-i="${i}">${head}${info}<div class="tset cardio"><span class="n"></span><div class="step"><input data-f="minutes" inputmode="decimal" value="${esc(it.minutes)}" aria-label="Minutes"></div><span class="u">min</span><label class="chk"><input type="checkbox" data-f="cdone" ${it.done ? 'checked' : ''} aria-label="Done"><span>✓</span></label></div></div>`;
        // every set ticked: fold the exercise down to a one-line summary so the next one is easy to reach
        if (allDone && !it.open) {
          return `<div class="card item is-complete" data-i="${i}">${head}
            <div class="done-sum">${it.sets.map((s, j) => `<span><b>${j + 1}</b> ${esc(s.w === '' ? '' : s.w + ' ' + it.unit)}${s.w !== '' && s.r !== '' ? ' × ' : ''}${esc(s.r === '' ? '' : s.r + ' reps')}${setSupList(s).length ? ` <i class="sup-tag">${setSupList(s).map((k) => C.SUPPORT_LABEL[k]).join(' + ')}</i>` : ''}</span>`).join('')}</div>
            <div class="actions-inline" style="margin-top:10px"><button class="btn sm" data-act="openitem">Edit sets</button><button class="btn sm" data-act="undoall">Untick all</button></div></div>`;
        }
        return `<div class="card item ${allDone ? 'is-complete' : ''}" data-i="${i}">${head}${info}
          <div class="tsets"><div class="tset thead" aria-hidden="true"><span>Set</span><span>Weight · ${esc(it.unit)}</span><span>Reps</span><span>Done</span></div>${it.sets.map((s, j) => {
            const dlt = s.base != null && s.w !== '' && +s.w !== s.base ? r2(+s.w - s.base) : 0;
            return `<div class="tset ${s.done ? 'is-done' : ''}" data-s="${j}"><span class="n">${j + 1}</span>
              <div class="step"><button data-act="wdec" aria-label="Less weight">−</button><input data-f="w" inputmode="decimal" value="${esc(s.w)}" placeholder="${esc(it.unit)}" aria-label="Weight"><button data-act="winc" aria-label="More weight">+</button></div>
              <div class="step"><button data-act="rdec" aria-label="Fewer reps">−</button><input data-f="r" inputmode="numeric" value="${esc(s.r)}" placeholder="reps" aria-label="Reps"><button data-act="rinc" aria-label="More reps">+</button></div>
              <label class="chk"><input type="checkbox" data-f="done" ${s.done ? 'checked' : ''} aria-label="Set done"><span>✓</span></label>
              <div class="set-foot"><button class="supbtn mini ${s.straps ? 'on' : ''}" data-act="sstraps" aria-pressed="${!!s.straps}" aria-label="Straps on set ${j + 1}">Straps</button><button class="supbtn mini ${s.wraps ? 'on' : ''}" data-act="swraps" aria-pressed="${!!s.wraps}" aria-label="Wrist wraps on set ${j + 1}">Wrist wraps</button>${dlt ? `<span class="delta ${dlt > 0 ? 'up' : 'down'}">${dlt > 0 ? '+' : ''}${dlt}</span>` : ''}${it.sets.length > 1 ? `<button class="setx" data-act="rmset" aria-label="Remove set ${j + 1}" title="Remove set"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V4.5h6V7M6.5 7l1 12.5h9l1-12.5M10 11v5.5M14 11v5.5"/></svg></button>` : ''}</div></div>`;
          }).join('')}</div>
          <div class="item-actions">${allDone
            ? '<button class="btn sm tickall on" data-act="closeitem">✓ Done · fold up</button>'
            : `<button class="btn sm tickall" data-act="alldone">✓ Tick all sets${doneCount ? ` (${doneCount}/${it.sets.length})` : ''}</button>`}<button class="btn sm" data-act="addset">+ Set</button><button class="btn sm" data-act="incall">+${step} all</button></div></div>`;
      }).join('');

      const nextCard = (() => {
        if (plan.items.length || (sess && sess.exercises.length)) return '';
        const pr = C.predictDay(plan.date);
        if (!pr) {
          const wp = myPlan(); if (!wp) return '';
          const nd = wp.days.length, pf = profile();
          const doneSince = S.sessions.filter((x) => x.exercises.length && x.date >= (pf.start || '0000') && x.date < plan.date).length;
          const due = wp.days[doneSince % nd], day = (planSel && wp.days.find((x) => x.n === planSel)) || due;
          return `<section class="card next" aria-label="Today from your plan">
            <div class="eyebrow">Your plan · day ${day.n} of ${nd}${day === due ? '' : ' (picked)'}</div>
            <h2 class="next-title">${esc(day.name)}</h2>
            <p class="small muted next-why">${esc(day.groups.join(' · '))}. ${wp.sets} sets of ${wp.reps} reps, ${wp.rest} rest.</p>
            <ol class="next-list">${day.exercises.map((n) => `<li><span class="nm">${esc(n)}</span><span class="lw">${esc(lastShort(n))}</span></li>`).join('')}${day.cardio ? '<li><span class="nm">Cycling</span><span class="lw">cardio</span></li>' : ''}</ol>
            <div class="next-actions"><button class="btn primary big" data-act="useplan" data-n="${day.n}">Start ${esc(day.name)}</button></div>
            ${nd > 1 ? `<div class="next-others"><span class="small muted">Another day?</span><div class="chips">${wp.days.filter((x) => x.n !== day.n).map((x) => `<button class="pchip" data-act="planpick" data-n="${x.n}">Day ${x.n}<small>${esc(x.name)}</small></button>`).join('')}</div></div>` : ''}
          </section>`;
        }
        const all = [pr.pick, ...pr.others];
        const day = (predSel && all.find((x) => x.id === predSel.id)) || pr.pick;
        const useAlt = !!(predSel && predSel.id === day.id && predSel.alt && day.alt);
        const ver = useAlt ? day.alt : day.base;
        const other = useAlt ? day.base : day.alt;
        const isPick = day.id === pr.pick.id;
        const why = isPick
          ? (pr.reason === 'after' ? `You usually train ${esc(day.name)} after ${esc(pr.after)} (your last workout, ${esc(fmtDate(pr.afterDate, false))}).` : `${esc(day.name)} is the day you have gone longest without.`)
          : `Last done ${esc(agoDays(day.last))}.`;
        const verTxt = day.alternating && !useAlt
          ? `You switch between two versions of this day. Today is the other one, like <b>${esc(fmtDay(ver.date))}</b>.`
          : `Same exercises as <b>${esc(fmtDay(ver.date))}</b>.`;
        return `<section class="card next" aria-label="Predicted workout">
          <div class="eyebrow">${isPick ? 'Up next · predicted from your history' : 'Your ' + esc(day.name) + ' day'}</div>
          <h2 class="next-title">${esc(day.name)} day</h2>
          <p class="small muted next-why">${why} ${verTxt}</p>
          <ol class="next-list">${ver.names.slice(0, 12).map((n) => `<li><span class="nm">${esc(n)}</span><span class="lw">${esc(lastShort(n))}</span></li>`).join('')}</ol>
          <div class="next-actions"><button class="btn primary big" data-act="usepred" data-id="${day.id}" data-alt="${useAlt ? 1 : 0}">Start ${esc(day.name)}</button>${other ? `<button class="btn" data-act="predalt" data-id="${day.id}" data-alt="${useAlt ? 0 : 1}">Other version · ${esc(fmtDate(other.date, false))}</button>` : ''}</div>
          ${all.length > 1 ? `<div class="next-others"><span class="small muted">Training something else?</span><div class="chips">${all.filter((x) => x.id !== day.id).map((x) => `<button class="pchip" data-act="predpick" data-id="${x.id}">${esc(x.name)}<small>${esc(agoDays(x.last))}</small></button>`).join('')}</div></div>` : ''}
        </section>`;
      })();
      app.innerHTML = `
        <div class="today-head"><div><div class="eyebrow">${plan.date === today ? 'Today' : 'Workout day'}</div><h1>${esc(dateTitle)}</h1></div><label class="date-pill" title="Change date"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M9 3v4M15 3v4"/></svg><span>Date</span><input type="date" id="t-date" value="${esc(plan.date)}" aria-label="Change date"></label></div>
        ${nextCard}
        ${!hasWorkouts() && !myPlan() ? `<div class="card welcome" style="margin-bottom:12px"><h2>Welcome to LastSet</h2><p class="small" style="margin:0 0 10px">Tap a muscle group on the body below and your exercises appear. Enter your weights and reps, tick each set, then save. Next time the app shows what you lifted so you can add weight.</p><div class="actions-inline"><a class="btn sm primary" href="#/welcome/1">Build my weekly plan</a></div></div>` : ''}
        ${(() => {
          const pend = C.pendingSoreness();
          if (!pend) return '';
          const dn = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][C.parseISO(pend.session.date).getUTCDay()];
          const when = C.daysBetween(pend.session.date, today) === 1 ? 'yesterday' : dn;
          return `<div class="card sore" style="margin-bottom:12px"><h2>How do you feel after ${esc(when)}'s ${esc(pend.muscles.join(' + '))}?</h2>
            <p class="small muted" style="margin:0 0 10px">Feeling it the next day means the session did its job. Tap how each muscle feels.</p>
            ${pend.muscles.map((m) => soreRow(pend.session, m)).join('')}
            <div class="actions-inline" style="margin-top:6px"><button class="btn sm" data-act="soreskip" data-d="${esc(pend.session.date)}">Skip</button></div></div>`;
        })()}
        ${(() => {
          // tap a muscle group on the body to start; once exercises are in, it folds to one line
          const on = new Set(plan.muscles), open = pickOpen || !plan.items.length;
          if (!open) return `<div class="card pick folded" style="margin-bottom:12px"><div class="pick-row"><div><div class="eyebrow">Training</div><b>${esc(plan.muscles.join(' + ') || 'Your exercises')}</b></div><button class="btn sm" data-act="pickopen">+ Muscle</button></div></div>`;
          return `<div class="card pick" style="margin-bottom:12px"><h2>${nextCard ? 'Or tap what you are training' : 'What are you training?'}${plan.items.length ? ' <button class="btn sm pick-done" data-act="pickclose">Done</button>' : ''}</h2>
            <p class="small muted" style="margin:0 0 4px">Tap a muscle group on the body.</p>
            <div class="mq">${['front', 'back'].map((v) => `<div class="mq-side">${B.figure(v, { groups: on, just: justPicked })}<span>${v === 'front' ? 'Front' : 'Back'}</span></div>`).join('')}</div>
            <div class="mchips major">${B.MAJOR.map((m) => `<button class="mchip ${on.has(m) ? 'on' : ''}" data-act="muscle" data-m="${m}" aria-pressed="${on.has(m)}">${m}<small>${ago(m)}</small></button>`).join('')}</div>
            <div class="mq-more small muted">Also: <button class="linkbtn ${on.has('Cardio') ? 'on' : ''}" data-act="muscle" data-m="Cardio" aria-pressed="${on.has('Cardio')}">Cardio</button></div>
            ${!plan.muscles.length && sug && !nextCard ? `<p class="small muted" style="margin:10px 0 0">Suggested: <button class="btn sm" data-act="muscle" data-m="${sug}">${sug}</button> (${last[sug] ? 'last trained ' + ago(sug) : 'not trained yet'})</p>` : ''}</div>`;
        })()}
        ${logged}
        ${items || (plan.muscles.length ? '' : '<div class="empty">Tap a muscle group on the body above and your exercises appear here, with the weights you used last time.</div>')}
        ${sugEx.length ? `<div class="card" style="margin-bottom:12px"><h2>Also common for ${esc(plan.muscles.join(' + '))}</h2><div class="chips">${sugEx.map((g) => `<button class="btn sm" data-act="sugadd" data-n="${esc(g.name)}">+ ${esc(g.name)}</button>`).join('')}</div></div>` : ''}
        <div class="card"><div class="form-row" style="margin:0;align-items:end"><label class="field"><span>Add another exercise</span><input id="t-add" list="tex" placeholder="Type to search…" autocomplete="off"></label><button class="btn" data-act="addx" style="flex:none">Add</button></div></div>
        <datalist id="tex">${names.slice(0, 600).map((n) => `<option value="${esc(n)}">`).join('')}</datalist>`;
      const fb = $('#tray-finish'), fc = finishCount();
      if (fb) { fb.hidden = !fc; showTray(true); fb.innerHTML = `Save<small>${fc} set${fc === 1 ? '' : 's'}</small>`; fb.setAttribute('aria-label', `Finish and save ${fc} ticked set${fc === 1 ? '' : 's'}`); fb.onclick = finish; }
      wire();
      todaySig = dataSig();
      justPicked = null;
      if (jumpTo) {
        const m = jumpTo; jumpTo = null;
        const idx = plan.items.findIndex((i) => i.muscle === m), el = idx >= 0 && app.querySelector(`.item[data-i="${idx}"]`);
        if (el) { el.scrollIntoView({ behavior: calm() ? 'auto' : 'smooth', block: 'start' }); el.classList.add('flash'); }
      }
    };

    function addNames(muscle) {
      const have = new Set(plan.items.map((i) => C.keyOf(i.name)));
      C.exercisesFor(muscle, plan.date).forEach((n) => { if (!have.has(C.keyOf(n))) plan.items.push(buildItem(n, plan.date, muscle)); });
    }

    async function finish() {
      if (finishing) return;
      finishing = true;
      try { await doFinish(); } finally { finishing = false; }
    }
    async function doFinish() {
      const exs = [];
      plan.items.forEach((it) => {
        if (it.cardio) { if (it.done && it.minutes !== '') exs.push({ name: it.name, sets: [], minutes: +it.minutes, raw: `${it.name} ${it.minutes} mins`, note: '', support: [] }); return; }
        const sets = it.sets.filter((s) => s.done && (s.w !== '' || s.r !== '')).map((s) => {
          const w = s.w === '' ? null : parseFloat(s.w), sup = setSupList(s);
          return { w: isNaN(w) ? null : w, u: w == null || isNaN(w) ? null : it.unit, r: s.r === '' ? null : parseFloat(s.r), ...(s.f ? { f: true } : {}), ...(sup.length ? { sup } : {}) };
        });
        // the exercise keeps the combined list too, so older screens and exports still see it
        const support = ['straps', 'wraps'].filter((k) => sets.some((x) => x.sup && x.sup.includes(k)));
        if (sets.length) exs.push({ name: it.name, sets, raw: `${it.name} ${C.setsToText(sets)}`, note: '', support });
      });
      if (!exs.length) return;
      let s = S.byDate.get(plan.date);
      if (!s) { s = { date: plan.date, label: plan.muscles.join(' + '), note: '', exercises: [], rawText: '', src: 'app', srcNote: '' }; S.sessions.push(s); }
      else if (!s.label && plan.muscles.length) s.label = plan.muscles.join(' + ');
      s.exercises.push(...exs); s.edited = true;
      await C.saveSessions();
      const prs = [];
      exs.forEach((e) => { const g = S.G.get(C.keyOf(e.name)); if (g && g.series.find((p) => p.date === plan.date && p.pr)) prs.push(g.name); });
      plan.items = plan.items.filter((it) => { if (it.cardio) return !it.done; it.sets = it.sets.filter((x) => !x.done); return it.sets.length > 0; });
      savePlan();
      if (!plan.items.some((it) => (it.cardio ? it.done : it.sets.some((x) => x.done)))) swReset(); // workout saved: no rest to time
      toast(prs.length ? `Saved ★ new PR: ${[...new Set(prs)].slice(0, 3).join(', ')}` : `Saved ${exs.length} exercise${exs.length > 1 ? 's' : ''}`);
      render();
    }

    function wire() {
      $('#t-date').onchange = (e) => { if (e.target.value) { plan.date = e.target.value; plan.items = []; plan.muscles.forEach(addNames); savePlan(); render(); } };
      app.onclick = (e) => {
        const b = e.target.closest('[data-act]'); if (!b) return;
        const act = b.dataset.act;
        const itEl = b.closest('[data-i]'), it = itEl ? plan.items[+itEl.dataset.i] : null;
        const sEl = b.closest('[data-s]'), s = it && sEl ? it.sets[+sEl.dataset.s] : null;
        if (act === 'predpick') { predSel = { id: +b.dataset.id, alt: false }; render(); return; }
        if (act === 'predalt') { predSel = { id: +b.dataset.id, alt: b.dataset.alt === '1' }; render(); return; }
        if (act === 'usepred') {
          const pr = C.predictDay(plan.date); if (!pr) return;
          const day = [pr.pick, ...pr.others].find((x) => x.id === +b.dataset.id); if (!day) return;
          const ver = b.dataset.alt === '1' && day.alt ? day.alt : day.base;
          plan.muscles = day.name.split(' + ').filter((m) => C.MUSCLES.includes(m));
          plan.dayType = day.name;
          ver.names.forEach((n) => { if (!plan.items.some((i) => C.keyOf(i.name) === C.keyOf(n))) plan.items.push(buildItem(n, plan.date)); });
          predSel = null;
          savePlan(); render(); window.scrollTo({ top: 0, behavior: 'smooth' });
          return;
        }
        if (act === 'planpick') { planSel = +b.dataset.n; render(); return; }
        if (act === 'pickopen') { pickOpen = true; render(); const pc = $('.card.pick'); if (pc) pc.scrollIntoView({ behavior: calm() ? 'auto' : 'smooth', block: 'start' }); return; }
        if (act === 'pickclose') { pickOpen = false; render(); return; }
        if (act === 'useplan') {
          const wp = myPlan(), day = wp && wp.days.find((x) => x.n === +b.dataset.n); if (!day) return;
          plan.muscles = day.groups.filter((m) => C.MUSCLES.includes(m));
          plan.dayType = day.name;
          [...day.exercises, ...(day.cardio ? ['Cycling'] : [])].forEach((n) => { if (!plan.items.some((i) => C.keyOf(i.name) === C.keyOf(n))) plan.items.push(buildItem(n, plan.date)); });
          planSel = null; pickOpen = false;
          savePlan(); render(); window.scrollTo({ top: 0, behavior: 'smooth' });
          return;
        }
        if (act === 'sore') { handleSore(b).then(render); return; }
        if (act === 'soreskip') { const ss = S.byDate.get(b.dataset.d); if (ss) { ss.soreSkipped = true; ss.edited = true; C.saveSessions().then(render); } return; }
        if (act === 'muscle') {
          const m = b.dataset.m;
          if (plan.muscles.includes(m)) {
            plan.muscles = plan.muscles.filter((x) => x !== m);
            plan.items = plan.items.filter((i) => i.muscle !== m || i.done || i.sets.some((x) => x.done));
          } else { plan.muscles.push(m); addNames(m); pickOpen = false; jumpTo = m; justPicked = m; }
        }
        else if (act === 'finish') { finish(); return; }
        else if (act === 'sugadd') { plan.items.push(buildItem(b.dataset.n, plan.date)); }
        else if (act === 'addx') {
          const v = $('#t-add').value.trim(); if (!v) return;
          plan.items.push(buildItem(v, plan.date)); $('#t-add').value = '';
        }
        else if (act === 'rmitem') plan.items.splice(+itEl.dataset.i, 1);
        else if (act === 'alldone') {
          const filled = it.sets.filter((x) => x.w !== '' || x.r !== '');
          if (!filled.length) { toast('Enter a weight or reps first'); return; }
          it.sets = filled; // empty extra rows are dropped so the exercise counts as finished
          it.sets.forEach((x) => { x.done = true; });
          it.open = false;
          if (autoRest()) swStart(true);
        }
        else if (act === 'undoall') { it.sets.forEach((x) => { x.done = false; }); it.open = false; }
        else if (act === 'usetarget' && it.target) {
          const t = it.target, dw = r2(t.w - t.lastW);
          it.sets.forEach((x) => {
            if (x.done) return;
            const atTop = x.w === '' || +x.w === t.lastW;
            if (x.w !== '' && dw) x.w = r2(Math.max(0, +x.w + dw)); // same step on every set keeps your pyramid
            if (!atTop) return; // lighter warm-up / back-off sets keep their reps
            if (t.kind === 'weight' || t.kind === 'back') x.r = x.r === '' ? t.r : Math.min(+x.r, t.r); // heavier: no more reps than last time
            else if (t.kind === 'sets') x.r = Math.max(+x.r || 0, t.r);
            else if (t.kind === 'rep') x.r = Math.min(t.rHi, (x.r === '' ? t.r - 1 : +x.r) + 1);
          });
          it.targetUsed = true;
        }
        else if (act === 'openitem') it.open = true;
        else if (act === 'closeitem') it.open = false;
        else if (act === 'sstraps') s.straps = !s.straps;
        else if (act === 'swraps') s.wraps = !s.wraps;
        else if (act === 'rmset') {
          if (it.sets.length < 2) return; // the ✕ by the name removes the whole exercise
          const j = +sEl.dataset.s, gone = it.sets.splice(j, 1)[0];
          toast(`Set ${j + 1} removed`, { label: 'Undo', run: () => {
            if (!plan.items.includes(it)) return; // already saved or removed
            it.sets.splice(Math.min(j, it.sets.length), 0, gone); savePlan();
            if ((location.hash || '#/today').startsWith('#/today')) render();
          } });
        }
        else if (act === 'addset') { const l = it.sets[it.sets.length - 1]; it.sets.push(l ? { w: l.w, r: l.r, f: l.f, done: false, base: l.base, straps: !!l.straps, wraps: !!l.wraps } : blankSet()); }
        else if (act === 'incall') it.sets.forEach((x) => { x.w = r2((x.w === '' ? 0 : +x.w) + stepOf(it.unit)); });
        else if (act === 'winc') s.w = r2((s.w === '' ? 0 : +s.w) + stepOf(it.unit));
        else if (act === 'wdec') { const n = r2((s.w === '' ? 0 : +s.w) - stepOf(it.unit)); s.w = n > 0 ? n : ''; }
        else if (act === 'rinc') s.r = (s.r === '' ? 0 : +s.r) + 1;
        else if (act === 'rdec') { const n = (s.r === '' ? 0 : +s.r) - 1; s.r = n > 0 ? n : ''; }
        savePlan(); render();
      };
      app.oninput = (e) => {
        const itEl = e.target.closest('[data-i]'); if (!itEl) return;
        const it = plan.items[+itEl.dataset.i], f = e.target.dataset.f;
        if (f === 'minutes') it.minutes = e.target.value;
        else if (f === 'unit') it.unit = e.target.value;
        else if (f === 'w' || f === 'r') it.sets[+e.target.closest('[data-s]').dataset.s][f] = e.target.value;
        savePlan();
      };
      app.onchange = (e) => {
        const itEl = e.target.closest('[data-i]'); if (!itEl) return;
        const it = plan.items[+itEl.dataset.i], f = e.target.dataset.f;
        if (f === 'done') { it.sets[+e.target.closest('[data-s]').dataset.s].done = e.target.checked; if (e.target.checked && autoRest()) swStart(true); }
        else if (f === 'cdone') it.done = e.target.checked;
        else if (f === 'unit' || f === 'w' || f === 'r') { /* values already stored on input */ }
        else return;
        savePlan(); render();
      };
    }
    return { html: '', custom: render };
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

  function applyTheme() {
    // black and gold is the default look; "light" is the only alternative
    if (S.prefs.theme === 'light') document.documentElement.setAttribute('data-theme', 'light'); else document.documentElement.removeAttribute('data-theme');
  }

  function settingsTab(head) {
    const unit = S.prefs.defaultUnit || 'kg', theme = S.prefs.theme === 'light' ? 'light' : 'dark';
    const seg = (id, opts, cur) => `<div class="seg" id="${id}" role="group">${opts.map(([v, l]) => `<button data-v="${v}" class="${cur === v ? 'on' : ''}" aria-pressed="${cur === v}">${l}</button>`).join('')}</div>`;
    const pf = profile(), tp = typePlan(), wp = myPlan();
    const facts = pf && !pf.skipped ? [pf.name ? esc(pf.name) : '', pf.age ? pf.age + ' years' : '', pf.kg ? fmtWeight(pf.kg, pf.wUnit) : '', pf.cm ? fmtHeight(pf.cm, pf.hUnit) : '', tp ? esc(tp.name) : '', wp ? esc(wp.level.name) : ''].filter(Boolean) : [];
    return {
      html: head + `
        <div class="card" style="margin-bottom:12px"><h2>Your profile</h2>
          ${facts.length ? `<p class="small" style="margin:0 0 4px">${facts.join(' · ')}</p>${wp ? `<p class="small muted" style="margin:0 0 10px">Plan: ${pf.days} days a week, ${esc((B.TIMES.find(([m]) => m === pf.minutes) || [0, ''])[1])} each (${esc([...new Set(wp.days.map((x) => x.name))].join(', '))}). ${wp.sets} sets of ${wp.reps} reps, ${wp.rest} rest.</p>` : tp ? `<p class="small muted" style="margin:0 0 10px">Starting plan: ${tp.plan.sets} sets of ${tp.plan.reps} reps, ${tp.plan.rest} rest.</p>` : ''}` : '<p class="small muted" style="margin:0 0 10px">Answer a few questions (experience, days a week, time, body type) to get a weekly plan.</p>'}
          <div class="actions-inline"><a class="btn sm" href="#/welcome/1?edit=1">${facts.length ? 'Edit profile' : 'Set up profile'}</a><a class="btn sm" href="#/body">Muscle guide</a></div></div>
        <div class="card" style="margin-bottom:12px"><h2>Preferences</h2>
          <div class="form-row">
            <div class="field"><span>Weight unit for new exercises</span>${seg('set-unit', [['kg', 'kg'], ['lb', 'lb']], unit)}</div>
            <div class="field"><span>Appearance</span>${seg('set-theme', [['dark', 'Black &amp; gold'], ['light', 'Light']], theme)}</div>
          </div>
          <label class="small" style="display:flex;gap:8px;align-items:center"><input type="checkbox" id="set-auto" ${autoRest() ? 'checked' : ''}> Start the rest stopwatch when I tick a set</label>
        </div>
        <div class="card" style="margin-bottom:12px"><h2>Soreness check-ins</h2><p class="small muted" style="margin:0">The day after a workout, the Today screen asks how each muscle feels. Feeling it means the session did its job. You can also set it from any day in the Log.</p></div>
        <div class="card"><h2>Your data</h2><p class="small muted" style="margin:0 0 10px">${cloudOn && window.Cloud.session()
          ? 'Your workouts and profile are backed up to your own account and work offline on this phone. Only you can see them. You can also <a href="#/manage/data">download a backup</a> any time.'
          : 'Your workouts are stored only in this browser on this device. Nothing is uploaded and nobody else can see them. They do not sync between devices, so use <a href="#/manage/data">Download backup</a> now and then, especially before clearing your browser data.'}</p></div>`,
      mount() {
        $('#set-unit').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; S.prefs.defaultUnit = b.dataset.v; C.savePrefs(); route(); };
        $('#set-theme').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; S.prefs.theme = b.dataset.v; C.savePrefs(); applyTheme(); route(); };
        $('#set-auto').onchange = (e) => { S.prefs.autoRest = e.target.checked; C.savePrefs(); };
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
        <p class="muted small">Everything is stored privately in this browser. Nothing is uploaded anywhere.</p>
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
      <div class="card"><h2>Start over</h2><p class="muted small">Replace everything in the app with the data bundled from your original export. Your merges and edits will be lost.</p><button class="btn danger" data-act="reset">Reset to bundled data</button></div>`;
    return {
      html,
      mount() {
        app.onclick = async (e) => {
          const b = e.target.closest('[data-act]'); if (!b) return;
          const act = b.dataset.act;
          if (act === 'backup') download(`lastset-backup-${C.todayISO()}.json`, JSON.stringify({ v: 1, sessions: S.sessions, aliases: S.aliases, names: S.names, prefs: S.prefs }), 'application/json');
          else if (act === 'csv') {
            const rows = [['date', 'label', 'exercise', 'set', 'weight', 'unit', 'reps', 'reps_other_side', 'to_failure', 'warmup', 'note']];
            S.sessions.forEach((s) => s.exercises.forEach((ex) => {
              const g = S.G.get(C.keyOf(ex.name));
              if (!ex.sets.length) rows.push([s.date, s.label, g ? g.name : ex.name, '', '', '', '', '', '', '', ex.minutes != null ? ex.minutes + ' min' : ex.note]);
              ex.sets.forEach((st, i) => rows.push([s.date, s.label, g ? g.name : ex.name, i + 1, st.w, st.u, st.r, st.r2, st.f ? 1 : 0, st.warm ? 1 : 0, st.note || ex.note || '']));
            }));
            download(`lastset-sets-${C.todayISO()}.csv`, rows.map((r) => r.map(csvCell).join(',')).join('\n'), 'text/csv');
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
          if (!j || !Array.isArray(j.sessions)) throw new Error('bad data');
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
        <div class="hero-stage" aria-hidden="true"><div class="hero-spin"><div class="face fr">${B.figure('front')}</div><div class="face bk">${B.figure('back')}</div></div><div class="hero-floor"></div></div>
        <div class="eyebrow">Welcome to LastSet</div>
        <h1 class="wel-title">Train every muscle.<br><span class="gold">Beat your last set.</span></h1>
        <p class="muted wel-sub">A few quick questions and we build your weekly plan. Then tap a muscle on the body to start.</p>
        <button class="btn primary big wel-cta" data-act="wnext">Let’s go</button>
      </div>`;
    } else if (step === 1) {
      const wv = d.kg === '' ? '' : d.wUnit === 'lb' ? Math.round(d.kg * KG_LB) : Math.round(d.kg * 10) / 10;
      let hh;
      if (d.hUnit === 'ft') {
        let ft = '', inch = '';
        if (d.cm !== '') { const t = d.cm / 2.54; ft = Math.floor(t / 12); inch = Math.round(t - ft * 12); if (inch === 12) { ft += 1; inch = 0; } }
        hh = `<div class="wnum two"><input id="w-ft" inputmode="numeric" value="${ft}" placeholder="5" aria-label="Height, feet"><span>ft</span><input id="w-in" inputmode="numeric" value="${inch}" placeholder="9" aria-label="Height, inches"><span>in</span></div>`;
      } else hh = `<div class="wnum"><button data-act="wstep" data-k="cm" data-d="-1" aria-label="Shorter">−</button><input id="w-cm" inputmode="numeric" value="${d.cm === '' ? '' : Math.round(d.cm)}" placeholder="175" aria-label="Height in centimetres"><button data-act="wstep" data-k="cm" data-d="1" aria-label="Taller">+</button></div>`;
      const seg = (k, opts, cur) => `<div class="seg mini" data-unit="${k}">${opts.map((o) => `<button data-act="wunit" data-v="${o}" class="${cur === o ? 'on' : ''}" aria-pressed="${cur === o}">${o}</button>`).join('')}</div>`;
      body = `<h1 class="wel-h">About you</h1><p class="muted wel-sub">This tailors your starting plan. Only you can see it.</p>
        <label class="wfield"><span>Name</span><input id="w-name" autocomplete="given-name" maxlength="40" value="${esc(d.name)}" placeholder="Your first name"></label>
        <div class="wfield"><span>Age</span><div class="wnum"><button data-act="wstep" data-k="age" data-d="-1" aria-label="Younger">−</button><input id="w-age" inputmode="numeric" value="${esc(d.age)}" placeholder="25" aria-label="Age in years"><button data-act="wstep" data-k="age" data-d="1" aria-label="Older">+</button></div></div>
        <div class="wfield"><span class="wf-row">Body weight ${seg('w', ['kg', 'lb'], d.wUnit)}</span><div class="wnum"><button data-act="wstep" data-k="w" data-d="-1" aria-label="Less">−</button><input id="w-w" inputmode="decimal" value="${wv}" placeholder="${d.wUnit === 'lb' ? '160' : '72'}" aria-label="Body weight in ${d.wUnit}"><button data-act="wstep" data-k="w" data-d="1" aria-label="More">+</button></div></div>
        <div class="wfield"><span class="wf-row">Height ${seg('h', ['cm', 'ft'], d.hUnit)}</span>${hh}</div>
        <p class="wmsg" id="w-msg" role="alert"></p>
        <button class="btn primary big wel-cta" data-act="wnext">Continue</button>`;
    } else if (step === 2) {
      const pick = (k, v, cls, inner) => `<button class="opt ${cls}${String(d[k]) === String(v) ? ' on' : ''}" data-act="wpick" data-k="${k}" data-v="${v}" aria-pressed="${String(d[k]) === String(v)}">${inner}</button>`;
      body = `<h1 class="wel-h">Your training</h1><p class="muted wel-sub">So your plan fits your week.</p>
        <div class="wq"><div class="wq-l">Have you trained in a gym before?</div>
          <div class="opt-list" data-group="level">${Object.keys(B.LEVELS).map((k) => pick('level', k, '', `<b>${B.LEVELS[k].name}</b><small>${B.LEVELS[k].years}${k === 'beginner' ? ', or never' : ''}</small>`)).join('')}</div></div>
        <div class="wq"><div class="wq-l">How many days a week can you work out?</div>
          <div class="opt-row" data-group="days">${[2, 3, 4, 5, 6, 7].map((n) => pick('days', n, 'sq', n)).join('')}</div></div>
        <div class="wq"><div class="wq-l">How much time can you give each workout?</div>
          <div class="opt-row wrap" data-group="minutes">${B.TIMES.map(([m, l]) => pick('minutes', m, 'pill', l)).join('')}</div></div>
        <p class="wmsg" id="w-msg" role="alert"></p>
        <button class="btn primary big wel-cta" data-act="wnext">Continue</button>`;
    } else if (step === 3) {
      body = `<h1 class="wel-h">Your body type</h1><p class="muted wel-sub">Pick the one closest to you. It sets your starting reps and rest.</p>
        <div class="bt-stage"><div class="bt-big" id="bt-big"></div><div class="bt-name" id="bt-name">${d.type ? esc(T[d.type].name) : 'Which one are you?'}</div></div>
        <div class="bt-cards" role="radiogroup" aria-label="Body type">${keys.map((k) => `<button class="bt-card ${d.type === k ? 'on' : ''}" role="radio" aria-checked="${d.type === k}" data-act="wtype" data-k="${k}"><span class="bt-fig">${B.typeFigure(T[k].shape)}</span><b>${T[k].name}</b><small>${esc(T[k].short)}</small></button>`).join('')}</div>
        <div class="bt-info" id="bt-info"></div>
        <button class="btn primary big wel-cta" data-act="wnext" id="bt-next" ${d.type ? '' : 'disabled'}>See my plan</button>`;
    } else {
      const pl = B.buildPlan(d), tl = (B.TIMES.find(([m]) => m === +d.minutes) || [0, ''])[1];
      body = pl ? `<h1 class="wel-h">${d.name ? esc(d.name) + ', here is your' : 'Your'} plan</h1>
        <p class="muted wel-sub">${d.days} days a week · ${esc(tl)} a workout · ${esc(pl.level.name)} · ${esc(pl.type.name)}</p>
        <div class="bt-stats"><div><b>${pl.sets}</b><span>sets</span></div><div><b>${pl.reps}</b><span>reps</span></div><div><b>${pl.rest}</b><span>rest</span></div></div>
        <ol class="week">${pl.days.map((x, i) => `<li style="--d:${i}"><span class="wk-n">Day ${x.n}</span><span class="wk-b"><b>${esc(x.name)}</b><small>${esc(x.groups.join(' · '))} · ${x.exercises.length} exercises${x.cardio ? ' + cardio' : ''}</small></span></li>`).join('')}</ol>
        <ul class="plan-notes">${[...pl.notes, pl.cardio + '.', pl.food + '.'].map((n) => `<li>${esc(n)}</li>`).join('')}</ul>
        ${edit ? '<button class="btn primary big wel-cta" data-act="wsave">Save</button>'
          : '<button class="btn primary big wel-cta" data-act="wstart">Start my first workout</button><button class="btn wel-alt" data-act="wnotes">I have old workout notes to import</button>'}`
        : '<h1 class="wel-h">Almost there</h1><p class="muted wel-sub">A few answers are missing. Go back and fill them in.</p><button class="btn primary big wel-cta" data-act="wback">Back</button>';
    }
    app.innerHTML = `<div class="wel step-${step}">${top}<div class="wel-step ${dir}">${body}</div></div>`;

    // step 2: the big figure morphs between the three types until you pick one, then into your pick
    let cur = Object.assign({}, (T[d.type] || T.ecto).shape), anim = 0;
    const big = $('#bt-big');
    const paint = (s) => { if (big) big.innerHTML = B.typeFigure(s, { cls: 'big' }); };
    const morphTo = (k, ms) => {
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
        const k = b.dataset.k, dd = +b.dataset.d;
        if (k === 'age') d.age = Math.max(13, Math.min(100, (d.age === '' ? 25 : +d.age) + dd));
        else if (k === 'cm') d.cm = Math.max(120, Math.min(230, (d.cm === '' ? 170 : +d.cm) + dd));
        else {
          const cur2 = d.kg === '' ? (d.wUnit === 'lb' ? 160 : 72) : d.wUnit === 'lb' ? Math.round(d.kg * KG_LB) : Math.round(d.kg);
          const nv = Math.max(d.wUnit === 'lb' ? 66 : 30, Math.min(d.wUnit === 'lb' ? 660 : 300, cur2 + dd));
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
    const raw = location.hash.replace(/^#\/?/, '');
    const [pathStr, query] = raw.split('?');
    const [path, a] = pathStr.split('/');
    $$('#tabs a, #bottom a').forEach((x) => x.classList.toggle('on', x.dataset.r === ({ '': 'today', exercise: 'exercises', day: 'log', add: 'today', body: 'today' }[path] || path)));
    if ((!path || path === 'today') && needsWelcome()) { location.replace('#/welcome'); return; }
    document.body.classList.toggle('onboarding', path === 'welcome');
    let v;
    showTray(false);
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
  }

  /* ---------- sign-in screen + account ---------- */
  const cloudOn = !!(window.Cloud && window.Cloud.enabled);
  function showLogin(error) {
    document.body.classList.add('logged-out');
    app.className = '';
    app.innerHTML = `<div class="auth">
      <div class="auth-logo"><svg viewBox="0 0 24 24" width="40" height="40" aria-hidden="true"><path d="M3 9v6M6 6v12M18 6v12M21 9v6M6 12h12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></div>
      <h1>LastSet</h1>
      <p class="auth-tag">Beat your last set. See what you lifted last time, add weight, and watch your progress.</p>
      <button class="btn google" id="go-google"><svg viewBox="0 0 48 48" width="20" height="20" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.1C12.4 13.6 17.7 9.5 24 9.5z"/><path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.6 5.9c4.4-4.1 7-10.1 7-17.6z"/><path fill="#FBBC05" d="M10.5 28.7c-.5-1.4-.8-3-.8-4.7s.3-3.2.8-4.7l-7.9-6.1C.9 16.4 0 20.1 0 24s.9 7.6 2.6 10.8l7.9-6.1z"/><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.6-5.9c-2.1 1.4-4.9 2.3-8.3 2.3-6.3 0-11.6-4.1-13.5-9.8l-7.9 6.1C6.5 42.6 14.6 48 24 48z"/></svg>Continue with Google</button>
      ${error ? `<div class="notice" role="alert" style="margin-top:14px">${esc(error)}</div>` : ''}
      <p class="small muted" style="margin-top:18px">Your workouts are saved to your own account, so they follow you to a new phone. Only you can see them. <a href="privacy.html">Privacy</a></p>
    </div>`;
    $('#go-google').onclick = () => window.Cloud.signIn();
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
    refresh() {
      paintPill();
      const p = location.hash.replace(/^#\/?/, '').split(/[/?]/)[0];
      if (['', 'today'].includes(p) && needsWelcome()) { route(); return; } // first sync found nothing: new account
      // Today with nothing in progress: redraw, so workouts that just arrived (first sign-in on a new phone) show at once.
      // Not while you are typing or have exercises open, so a sync never jumps the screen mid-workout.
      const typing = document.activeElement && /^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement.tagName);
      if (['', 'today'].includes(p) && $('#modal').hidden && !typing && !(plan && plan.items.length) && dataSig() !== todaySig) { route(); return; }
      if (!['', 'today', 'add', 'manage', 'welcome', 'body'].includes(p) && $('#modal').hidden) route();
    },
  };

  function accountTab(head) {
    const u = window.Cloud.session().user;
    return {
      html: head + `
        <div class="card" style="margin-bottom:12px"><h2>Your account</h2>
          <div class="acct-row">${u.avatar ? `<img class="avatar" src="${esc(u.avatar)}" alt="" referrerpolicy="no-referrer">` : '<span class="avatar ph" aria-hidden="true"></span>'}<div><div><b>${esc(u.name || 'Signed in')}</b></div><div class="muted small">${esc(u.email)}</div></div></div>
          <p class="small" style="margin:12px 0 4px"><b>Backup:</b> <span id="acct-status"></span></p>
          <p class="small muted" style="margin:0 0 12px">Every change is saved to your account automatically, and also works offline. Sign in on a new phone and everything comes back.</p>
          <div class="actions-inline"><button class="btn" id="acct-sync">Sync now</button><button class="btn" id="acct-out">Sign out</button></div>
        </div>
        <div class="card"><h2>Delete my account</h2>
          <p class="small muted" style="margin:0 0 10px">Permanently erases your account and every workout stored for you, here and in the cloud. This cannot be undone.</p>
          <button class="btn danger" id="acct-del">Delete my account and data</button>
          <p class="small muted" style="margin:12px 0 0"><a href="privacy.html">Privacy policy</a></p>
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

  async function boot() {
    // register first, so the app also works offline (and installs) before anyone signs in
    if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
    if (cloudOn) {
      window.Cloud.readAuth();
      const r = window.Cloud.consumeRedirect();
      if (!window.Cloud.session()) { showLogin(r && r.error); return; }
    }
    try {
      await C.load(cloudOn ? window.Cloud.dbName() : undefined);
      C.addLibrary(B.library());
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

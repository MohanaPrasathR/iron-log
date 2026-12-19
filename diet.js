/* LastSet diet: what you eat, against a daily target worked out from your body and your training.
   - Target: calories from the Mifflin-St Jeor formula (age, weight, height, sex) times an activity level from your training
     days, then a little less to lose weight or a little more to gain it; protein from your body weight; fat about a
     quarter of the calories; carbs the rest. Your own numbers win when you set them.
   - Diary: what you ate, by meal, one record per day (Core.saveDay('food', ...)), backed up and synced like workouts.
   - Foods: the USDA FoodData Central list in foods.json (public domain; loaded the first time you add food) and foods of
     your own (prefs.foods, per serving), so home cooking like roti or dal can be added once and picked from then on. */
(function () {
  'use strict';
  const C = window.Core;
  const { S, esc } = C;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const ui = () => window.LastSetUI;
  const MEALS = [['breakfast', 'Breakfast'], ['lunch', 'Lunch'], ['dinner', 'Dinner'], ['snacks', 'Snacks']];
  const KG_LB = 2.20462;
  const r1 = (v) => Math.round(v * 10) / 10;
  const n0 = (v) => Math.round(v).toLocaleString('en-IN');
  const g1 = (v) => (Math.round(v * 10) / 10).toString();

  /* ---------- the daily target ---------- */
  // the usual activity levels, from how many days a week you train (and a little for very short or long workouts)
  function activity(days, minutes) {
    const d = days == null ? 3 : +days, m = +minutes || 60;
    let a = d <= 0 ? 1.2 : d <= 2 ? 1.375 : d <= 4 ? 1.465 : d === 5 ? 1.55 : 1.725;
    if (d > 0 && m <= 30) a -= 0.05;
    if (d > 0 && m >= 90) a += 0.05;
    return a;
  }
  const PACES = { lose: [0.25, 0.5, 0.75], gain: [0.25, 0.5] }; // kg a week
  function target() {
    const pf = S.prefs.profile || {}, dt = S.prefs.diet || {};
    const need = [];
    if (!pf.sex) need.push('sex'); if (!pf.age) need.push('age'); if (!pf.kg) need.push('weight'); if (!pf.cm) need.push('height');
    const goal = dt.goal || 'keep', pace = goal === 'keep' ? 0 : dt.pace || PACES[goal][goal === 'lose' ? 1 : 0];
    let bmr = null, tdee = null, kcal = null;
    if (!need.length) {
      bmr = 10 * pf.kg + 6.25 * pf.cm - 5 * pf.age + (pf.sex === 'm' ? 5 : -161);
      tdee = bmr * activity(pf.days, pf.minutes);
      const perDay = (pace * 7700) / 7; // about 7,700 kcal in a kilogram of body fat
      kcal = tdee + (goal === 'lose' ? -perDay : goal === 'gain' ? perDay : 0);
      kcal = Math.max(kcal, pf.sex === 'm' ? 1500 : 1200, bmr); // never a crash diet
      kcal = Math.round(kcal / 10) * 10;
    }
    if (dt.kcal) kcal = dt.kcal;
    const protein = dt.protein || (pf.kg ? Math.round((pf.kg * (goal === 'lose' ? 2.0 : 1.8)) / 5) * 5 : null);
    const fat = kcal ? Math.round((kcal * 0.27) / 9) : null;
    const carbs = kcal && protein ? Math.max(0, Math.round((kcal - protein * 4 - fat * 9) / 4)) : null;
    return { need, goal, pace, bmr, tdee, kcal, protein, fat, carbs, own: !!dt.kcal };
  }

  /* ---------- what was eaten ---------- */
  const dayOf = (date) => (S.food[date] && S.food[date].items) || [];
  const sum = (items) => items.reduce((a, x) => ({ kcal: a.kcal + (x.kcal || 0), p: a.p + (x.p || 0), c: a.c + (x.c || 0), f: a.f + (x.f || 0) }), { kcal: 0, p: 0, c: 0, f: 0 });
  async function saveItems(date, items) { await C.saveDay('food', date, { items }); }
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

  /* ---------- the food list (loaded the first time it is needed) ---------- */
  let FOODS = null, foodsP = null;
  function loadFoods() {
    if (FOODS) return Promise.resolve(FOODS);
    if (!foodsP) {
      foodsP = fetch('foods.json').then((r) => { if (!r.ok) throw new Error('foods ' + r.status); return r.json(); }).then((j) => {
        const common = new Map(j.common.map(([id, name], i) => [String(id), { name, rank: i }]));
        const all = Object.entries(j.foods).map(([id, f]) => {
          const cm = common.get(id);
          return { id: 'usda:' + id, name: cm ? cm.name : f[0], full: f[0], per: 100, kcal: f[1], p: f[2], c: f[3], f: f[4], fib: f[5], portions: f[6] || [], common: cm ? cm.rank : null, words: (cm ? cm.name + ' ' : '') + f[0].toLowerCase() };
        });
        all.forEach((x) => { x.words = x.words.toLowerCase(); });
        FOODS = { all, byId: new Map(all.map((x) => [x.id, x])), common: all.filter((x) => x.common != null).sort((a, b) => a.common - b.common) };
        return FOODS;
      });
      foodsP.catch(() => { foodsP = null; });
    }
    return foodsP;
  }
  // your own foods are per serving; the list's are per 100 g
  const ownFoods = () => (S.prefs.foods || []).map((x) => ({ id: 'own:' + x.id, own: x, name: x.name, per: null, serving: x.serving || '1 serving', g: x.g || 0, kcal: x.kcal, p: x.p, c: x.c, f: x.f, portions: [], words: x.name.toLowerCase() }));
  function search(q, F) {
    const own = ownFoods(), words = q.toLowerCase().split(/[\s,]+/).filter(Boolean);
    if (!words.length) return null;
    const hit = (x) => words.every((w) => x.words.includes(w));
    const score = (x) => (x.own ? 0 : x.common != null ? 1 : 3) + (x.name.toLowerCase().startsWith(words[0]) ? 0 : 1) + x.name.length / 400;
    return [...own.filter(hit), ...(F ? F.all.filter(hit) : [])].sort((a, b) => score(a) - score(b)).slice(0, 40);
  }
  function recent(F) { // what you logged lately, newest first, once each
    const seen = new Set(), out = [];
    Object.keys(S.food).sort().reverse().slice(0, 21).forEach((d) => dayOf(d).slice().reverse().forEach((x) => {
      if (!x.food || seen.has(x.food)) return; seen.add(x.food);
      const f = x.food.startsWith('own:') ? ownFoods().find((o) => o.id === x.food) : F && F.byId.get(x.food);
      if (f) out.push(f);
    }));
    return out.slice(0, 12);
  }
  // the units you can pick for a food: grams, its portions, or a serving for foods of your own
  function unitsOf(f) {
    if (f.own) return [[f.serving, 'serv']].concat(f.g ? [['g', 'g']] : []);
    return [['g', 'g'], ...f.portions.map(([label, g], i) => [label + ` (${g1(g)} g)`, 'p' + i])];
  }
  function amountsFor(f, qty, unit) {
    let g = 0, k = 0;
    if (f.own) { if (unit === 'g') { g = qty; k = f.g ? qty / f.g : 0; } else { k = qty; g = f.g ? f.g * qty : 0; } return { g, kcal: f.kcal * k, p: f.p * k, c: f.c * k, f: f.f * k }; }
    g = unit === 'g' ? qty : unit[0] === 'p' ? (f.portions[+unit.slice(1)] || [0, 0])[1] * qty : qty;
    k = g / 100;
    return { g, kcal: f.kcal * k, p: f.p * k, c: f.c * k, f: f.f * k };
  }
  // how an amount reads: "3 large", "2 roti", "150 g", "1.5 × 0.33 cup"
  const amountText = (x) => (x.unit === 'g' ? `${g1(x.qty)} g` : /^1 /.test(x.unit) ? `${g1(x.qty)} ${x.unit.slice(2)}` : `${g1(x.qty)} × ${x.unit}`);
  const unitLabel = (f, unit) => (unit === 'g' ? 'g' : unit === 'serv' ? f.serving : (f.portions[+unit.slice(1)] || [''])[0]);

  /* ---------- the Diet screen ---------- */
  let shown = null; // the day on screen
  function page(arg) {
    const today = C.todayISO();
    shown = /^\d{4}-\d{2}-\d{2}$/.test(arg || '') && arg <= today ? arg : today;
    return { custom: draw };
  }
  function ring(eaten, goal) {
    const k = goal ? Math.min(1, eaten / goal) : 0, over = goal && eaten > goal, R = 52, L = 2 * Math.PI * R;
    return `<svg class="d-ring ${over ? 'over' : ''}" viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="${R}" class="d-ring-bg"/><circle cx="60" cy="60" r="${R}" class="d-ring-fg" stroke-dasharray="${L.toFixed(1)}" stroke-dashoffset="${(L * (1 - k)).toFixed(1)}"/></svg>`;
  }
  const bar = (label, have, want, cls) => `<div class="d-mac ${cls}"><div class="d-mac-t"><span>${label}</span><b>${n0(have)}${want ? ` <small>/ ${n0(want)} g</small>` : ' g'}</b></div><span class="d-bar"><i style="width:${want ? Math.min(100, Math.round((have / want) * 100)) : 0}%"></i></span></div>`;
  function draw() {
    const app = $('#app'), today = C.todayISO(), date = shown, items = dayOf(date), t = target(), tot = sum(items);
    const left = t.kcal ? t.kcal - tot.kcal : null, prev = C.addDays(date, -1), next = C.addDays(date, 1);
    const dayName = date === today ? 'Today' : date === C.addDays(today, -1) ? 'Yesterday' : C.fmtDay(date);
    const yItems = dayOf(prev);
    app.innerHTML = `<div class="diet">
      <div class="page-head"><div><h1>Diet</h1><div class="muted small">${esc(dayName)}</div></div>
        <div class="d-nav"><a class="icon-btn" href="#/diet/${prev}" aria-label="The day before"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg></a>${date < today ? `<a class="icon-btn" href="#/diet/${next}" aria-label="The day after"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg></a>` : ''}</div></div>
      <section class="card d-sum" aria-label="Calories and protein">
        ${t.kcal ? `<div class="d-top"><div class="d-ring-box">${ring(tot.kcal, t.kcal)}<div class="d-ring-n"><b>${n0(Math.abs(left))}</b><small>${left >= 0 ? 'kcal left' : 'kcal over'}</small></div></div>
          <div class="d-nums"><div><span>Target</span><b>${n0(t.kcal)}</b></div><div><span>Eaten</span><b>${n0(tot.kcal)}</b></div><button class="btn sm" data-act="target">${t.own ? 'Your target' : 'Change target'}</button></div></div>
          <div class="d-macs">${bar('Protein', tot.p, t.protein, 'pro')}${bar('Carbs', tot.c, t.carbs, 'carb')}${bar('Fat', tot.f, t.fat, 'fat')}</div>`
        : `<h2>Your daily target</h2><p class="small muted" style="margin:0 0 12px">Calories and protein worked out from your age, weight, height and training, to lose weight, keep it or gain muscle.</p>
          <div class="d-nums"><div><span>Eaten</span><b>${n0(tot.kcal)} kcal</b></div><div><span>Protein</span><b>${n0(tot.p)} g</b></div></div>
          <button class="btn primary" data-act="target">Set my target</button>`}
      </section>
      ${MEALS.map(([m, label]) => { const list = items.filter((x) => x.meal === m), s = sum(list); return `<section class="card d-meal" aria-label="${label}">
        <div class="d-meal-h"><h2>${label}</h2><span class="muted small">${list.length ? n0(s.kcal) + ' kcal · ' + n0(s.p) + ' g protein' : ''}</span></div>
        ${list.length ? `<ul class="d-items">${list.map((x) => `<li><button type="button" class="d-item" data-act="edit" data-id="${esc(x.id)}"><span class="d-it-t"><b>${esc(x.name)}</b><small>${esc(amountText(x))}${x.g && x.unit !== 'g' ? ` · ${esc(g1(x.g))} g` : ''}</small></span><span class="d-it-k">${n0(x.kcal)}<small>kcal</small></span></button></li>`).join('')}</ul>` : ''}
        <button class="btn sm d-add" data-act="add" data-meal="${m}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>Add food</button>
      </section>`; }).join('')}
      ${!items.length && yItems.length ? `<button class="btn dashed" data-act="copy">Copy ${date === today ? "yesterday's" : 'the day before'} food (${yItems.length} item${yItems.length === 1 ? '' : 's'})</button>` : ''}
      <p class="small muted d-foot">Food values from USDA FoodData Central, and the foods you add yourself. <button class="linkbtn" data-act="own">Your foods (${(S.prefs.foods || []).length})</button>${window.Measure ? ' · <a class="linkbtn" href="#/measure">Body weight</a>' : ''}</p>
    </div>`;
    app.onclick = onTap;
  }
  async function onTap(e) {
    const b = e.target.closest('[data-act]'); if (!b) return;
    const act = b.dataset.act;
    if (act === 'target') targetSheet();
    else if (act === 'add') addSheet(b.dataset.meal);
    else if (act === 'edit') { const x = dayOf(shown).find((i) => i.id === b.dataset.id); if (x) editSheet(x); }
    else if (act === 'copy') {
      const y = dayOf(C.addDays(shown, -1)).map((x) => Object.assign({}, x, { id: uid() }));
      await saveItems(shown, y); draw(); ui().h.toast(`Copied ${y.length} item${y.length === 1 ? '' : 's'}`);
    } else if (act === 'own') ownSheet();
  }

  /* ---------- the target: sex, age, weight, height, goal, pace, or your own numbers ---------- */
  function targetSheet() {
    const pf = Object.assign({}, S.prefs.profile || {}), dt = Object.assign({ goal: 'keep' }, S.prefs.diet || {}), lb = pf.wUnit === 'lb';
    const seg = (name, opts, cur) => `<div class="seg" data-seg="${name}">${opts.map(([v, l]) => `<button type="button" data-v="${v}" class="${String(cur) === String(v) ? 'on' : ''}" aria-pressed="${String(cur) === String(v)}">${l}</button>`).join('')}</div>`;
    const paceSeg = (g, cur) => (g === 'keep' ? '<p class="small muted" style="margin:0">Eat about what you burn.</p>' : seg('pace', PACES[g].map((p) => [p, `${p} kg a week`]), cur || PACES[g][g === 'lose' ? 1 : 0]));
    ui().h.openModal(`<h2>Your daily target</h2>
      <div class="form-row"><div class="field"><span>Sex (the formula needs it)</span>${seg('sex', [['m', 'Male'], ['f', 'Female']], pf.sex)}</div>
        <label class="field"><span>Age</span><input id="dt-age" inputmode="numeric" value="${pf.age || ''}" aria-label="Age in years"></label></div>
      <div class="form-row"><label class="field"><span>Body weight (${lb ? 'lb' : 'kg'})</span><input id="dt-kg" inputmode="decimal" value="${pf.kg ? (lb ? Math.round(pf.kg * KG_LB) : r1(pf.kg)) : ''}"></label>
        <label class="field"><span>Height (cm)</span><input id="dt-cm" inputmode="numeric" value="${pf.cm ? Math.round(pf.cm) : ''}"></label></div>
      <div class="field" style="margin-bottom:12px"><span>Goal</span>${seg('goal', [['lose', 'Lose fat'], ['keep', 'Keep weight'], ['gain', 'Build muscle']], dt.goal)}</div>
      <div class="field" style="margin-bottom:12px" id="dt-pace"><span>How fast</span>${paceSeg(dt.goal, dt.pace)}</div>
      <details class="d-own"><summary>Use my own numbers</summary><div class="form-row" style="margin-top:10px"><label class="field"><span>Calories a day</span><input id="dt-kcal" inputmode="numeric" value="${dt.kcal || ''}" placeholder="worked out"></label><label class="field"><span>Protein a day (g)</span><input id="dt-pro" inputmode="numeric" value="${dt.protein || ''}" placeholder="worked out"></label></div></details>
      <p class="wmsg" id="dt-msg" role="alert"></p>
      <div class="actions"><button class="btn" data-x>Cancel</button><button class="btn primary" data-ok>Save</button></div>`, (m) => {
      const st = { sex: pf.sex || '', goal: dt.goal, pace: dt.pace || null };
      $('.sheet', m).addEventListener('click', (e) => {
        const b = e.target.closest('[data-seg] button'); if (!b) return;
        const name = b.parentNode.dataset.seg; st[name] = name === 'pace' ? +b.dataset.v : b.dataset.v;
        $$('button', b.parentNode).forEach((x) => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', String(x === b)); });
        if (name === 'goal') { st.pace = null; $('#dt-pace', m).innerHTML = `<span>How fast</span>${paceSeg(st.goal, null)}`; }
      });
      $('[data-x]', m).onclick = () => ui().h.closeModal();
      $('[data-ok]', m).onclick = async () => {
        const num = (id) => { const v = parseFloat(String($(id, m).value).replace(',', '.')); return isNaN(v) ? null : v; };
        const age = num('#dt-age'), w = num('#dt-kg'), cm = num('#dt-cm'), kc = num('#dt-kcal'), pr = num('#dt-pro');
        const msg = $('#dt-msg', m), own = kc != null;
        if (!own && !st.sex) { msg.textContent = 'Pick male or female, or use your own numbers.'; return; }
        if (!own && !(age >= 13 && age <= 100)) { msg.textContent = 'Enter your age (13 to 100).'; return; }
        const kg = w == null ? null : lb ? w / KG_LB : w;
        if (!own && !(kg >= 30 && kg <= 300)) { msg.textContent = 'Enter your body weight.'; return; }
        if (!own && !(cm >= 120 && cm <= 230)) { msg.textContent = 'Enter your height in centimetres (120 to 230).'; return; }
        if (own && !(kc >= 800 && kc <= 8000)) { msg.textContent = 'Calories a day should be between 800 and 8,000.'; return; }
        const p = Object.assign({}, S.prefs.profile || {});
        if (st.sex) p.sex = st.sex; if (age) p.age = Math.round(age); if (kg) p.kg = r1(kg); if (cm) p.cm = Math.round(cm);
        if (!p.wUnit) p.wUnit = 'kg'; if (!p.hUnit) p.hUnit = 'cm';
        S.prefs.profile = p;
        S.prefs.diet = { goal: st.goal, pace: st.goal === 'keep' ? null : st.pace || PACES[st.goal][st.goal === 'lose' ? 1 : 0], kcal: own ? Math.round(kc) : null, protein: pr ? Math.round(pr) : null };
        await C.savePrefs(); ui().h.closeModal(); draw();
        const t = target(); ui().h.toast(t.kcal ? `Your target: ${n0(t.kcal)} kcal and ${n0(t.protein)} g protein a day` : 'Saved');
      };
    });
  }

  /* ---------- adding food: search, then how much ---------- */
  function listHtml(list, empty) {
    if (!list || !list.length) return `<p class="small muted d-none">${empty}</p>`;
    return `<ul class="d-found">${list.map((f) => `<li><button type="button" class="d-food" data-id="${esc(f.id)}"><span class="d-it-t"><b>${esc(f.name)}</b><small>${f.own ? `${esc(f.serving)} · ${n0(f.kcal)} kcal · ${g1(f.p)} g protein · yours` : `100 g · ${n0(f.kcal)} kcal · ${g1(f.p)} g protein`}</small></span></button></li>`).join('')}</ul>`;
  }
  function addSheet(meal, pre) {
    const label = (MEALS.find(([m]) => m === meal) || [0, 'Snacks'])[1];
    ui().h.openModal(`<h2>Add to ${label}</h2>
      <div class="d-search"><input id="d-q" type="search" placeholder="Search foods: rice, egg, chicken, dal…" autocomplete="off" aria-label="Search foods" enterkeyhint="search"></div>
      <div id="d-res" class="d-res" aria-live="polite"><p class="small muted d-none">Loading foods…</p></div>
      <div class="actions"><button class="btn" data-x>Close</button><button class="btn" data-new>Create a food</button></div>`, (m) => {
      const res = $('#d-res', m), q = $('#d-q', m);
      let F = null;
      const show = () => {
        const found = search(q.value, F);
        if (found) res.innerHTML = listHtml(found, F ? 'Nothing found. Try another word, or Create a food.' : 'Loading foods…');
        else res.innerHTML = `${recent(F).length ? `<div class="eyebrow">Recent</div>${listHtml(recent(F))}` : ''}${ownFoods().length ? `<div class="eyebrow">Your foods</div>${listHtml(ownFoods())}` : ''}<div class="eyebrow">Common foods</div>${F ? listHtml(F.common) : '<p class="small muted d-none">Loading foods…</p>'}`;
      };
      show();
      loadFoods().then((x) => { F = x; if (m.isConnected && !m.hidden) show(); }).catch(() => { if (!F) res.insertAdjacentHTML('afterbegin', '<p class="notice">The food list could not load (no connection?). Your own foods still work.</p>'); });
      let timer = null;
      q.oninput = () => { clearTimeout(timer); timer = setTimeout(show, 120); };
      res.onclick = (e) => {
        const b = e.target.closest('.d-food'); if (!b) return;
        const id = b.dataset.id, f = id.startsWith('own:') ? ownFoods().find((o) => o.id === id) : F && F.byId.get(id);
        if (f) amountSheet(meal, f);
      };
      $('[data-x]', m).onclick = () => ui().h.closeModal();
      $('[data-new]', m).onclick = () => foodForm(null, (f) => amountSheet(meal, f), q.value);
      if (pre) q.value = pre;
    });
  }
  function amountSheet(meal, f, entry) {
    const units = unitsOf(f), label = (MEALS.find(([m]) => m === meal) || [0, 'Snacks'])[1];
    let unit = entry ? (units.find(([l]) => l === entry.unit || l.startsWith(entry.unit + ' (')) || units[0])[1] : units.length > 1 && !f.own ? units[1][1] : units[0][1];
    let qty = entry ? entry.qty : unit === 'g' ? 100 : 1;
    ui().h.openModal(`<h2>${esc(f.name)}</h2>${f.full && f.full !== f.name ? `<p class="small muted" style="margin:-6px 0 10px">${esc(f.full)}</p>` : ''}
      <div class="form-row"><label class="field"><span>How much</span><input id="d-qty" inputmode="decimal" value="${qty}"></label>
        <label class="field"><span>Unit</span><select id="d-unit">${units.map(([l, v]) => `<option value="${v}" ${v === unit ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label></div>
      <div class="d-calc" id="d-calc"></div>
      ${entry ? '' : `<div class="field" style="margin:10px 0 0"><span>Meal</span><select id="d-meal">${MEALS.map(([m, l]) => `<option value="${m}" ${m === meal ? 'selected' : ''}>${l}</option>`).join('')}</select></div>`}
      <div class="actions">${entry ? '<button class="btn danger" data-del>Remove</button>' : '<button class="btn" data-back>Back</button>'}<button class="btn primary" data-ok>${entry ? 'Save' : 'Add to ' + label}</button></div>`, (m) => {
      const calc = () => {
        qty = parseFloat(String($('#d-qty', m).value).replace(',', '.')) || 0; unit = $('#d-unit', m).value;
        const a = amountsFor(f, qty, unit);
        $('#d-calc', m).innerHTML = `<div><b>${n0(a.kcal)}</b><span>kcal</span></div><div><b>${g1(a.p)}</b><span>protein g</span></div><div><b>${g1(a.c)}</b><span>carbs g</span></div><div><b>${g1(a.f)}</b><span>fat g</span></div>`;
        return a;
      };
      calc();
      $('#d-qty', m).oninput = calc; $('#d-unit', m).onchange = calc;
      const back = $('[data-back]', m); if (back) back.onclick = () => addSheet(meal);
      const del = $('[data-del]', m);
      if (del) del.onclick = async () => {
        const date = shown, before = dayOf(date);
        await saveItems(date, before.filter((x) => x.id !== entry.id)); ui().h.closeModal(); draw();
        ui().h.toast('Removed', { label: 'Undo', run: async () => { await saveItems(date, before); draw(); } });
      };
      $('[data-ok]', m).onclick = async () => {
        const a = calc(); if (!(qty > 0)) { $('#d-qty', m).focus(); return; }
        const ml = entry ? entry.meal : $('#d-meal', m).value;
        const rec = { id: entry ? entry.id : uid(), food: f.id, meal: ml, name: f.name, qty: r1(qty), unit: unitLabel(f, unit), g: r1(a.g), kcal: r1(a.kcal), p: r1(a.p), c: r1(a.c), f: r1(a.f) };
        const items = dayOf(shown).filter((x) => x.id !== rec.id).concat(entry ? [] : [rec]);
        if (entry) items.splice(dayOf(shown).findIndex((x) => x.id === rec.id), 0, rec);
        await saveItems(shown, items); ui().h.closeModal(); draw();
        if (!entry) ui().h.toast(`Added ${f.name} · ${n0(a.kcal)} kcal`);
      };
    });
  }
  function editSheet(x) {
    const f = x.food && x.food.startsWith('own:') ? ownFoods().find((o) => o.id === x.food) : FOODS && FOODS.byId.get(x.food);
    if (f) { amountSheet(x.meal, f, x); return; }
    loadFoods().then((F) => { const g = F.byId.get(x.food); if (g) amountSheet(x.meal, g, x); else gone(x); }, () => gone(x));
  }
  function gone(x) { // a food that is no longer in the list: it can still be removed
    ui().h.openModal(`<h2>${esc(x.name)}</h2><p class="muted">${esc(amountText(x))} · ${n0(x.kcal)} kcal</p><div class="actions"><button class="btn" data-x>Close</button><button class="btn danger" data-del>Remove</button></div>`, (m) => {
      $('[data-x]', m).onclick = () => ui().h.closeModal();
      $('[data-del]', m).onclick = async () => { await saveItems(shown, dayOf(shown).filter((i) => i.id !== x.id)); ui().h.closeModal(); draw(); };
    });
  }

  /* ---------- foods of your own ---------- */
  function foodForm(own, then, name) {
    const o = own || { name: name || '', serving: '1 serving', g: '', kcal: '', p: '', c: '', f: '' };
    ui().h.openModal(`<h2>${own ? 'Edit food' : 'Create a food'}</h2>
      <p class="small muted" style="margin:-4px 0 12px">For one serving, as on the pack or your recipe.</p>
      <label class="field" style="margin-bottom:12px"><span>Name</span><input id="of-name" maxlength="80" value="${esc(o.name)}" placeholder="Roti, dal, paneer curry…"></label>
      <div class="form-row"><label class="field"><span>Serving</span><input id="of-serv" maxlength="40" value="${esc(o.serving)}" placeholder="1 roti"></label><label class="field"><span>Grams in it (optional)</span><input id="of-g" inputmode="decimal" value="${o.g || ''}"></label></div>
      <div class="form-row"><label class="field"><span>Calories</span><input id="of-kcal" inputmode="decimal" value="${o.kcal === '' ? '' : o.kcal}"></label><label class="field"><span>Protein g</span><input id="of-p" inputmode="decimal" value="${o.p === '' ? '' : o.p}"></label></div>
      <div class="form-row"><label class="field"><span>Carbs g</span><input id="of-c" inputmode="decimal" value="${o.c === '' ? '' : o.c}"></label><label class="field"><span>Fat g</span><input id="of-f" inputmode="decimal" value="${o.f === '' ? '' : o.f}"></label></div>
      <p class="wmsg" id="of-msg" role="alert"></p>
      <div class="actions">${own ? '<button class="btn danger" data-del>Delete</button>' : ''}<button class="btn" data-x>Cancel</button><button class="btn primary" data-ok>Save</button></div>`, (m) => {
      $('[data-x]', m).onclick = () => (own ? ownSheet() : ui().h.closeModal());
      const del = $('[data-del]', m);
      if (del) del.onclick = async () => { S.prefs.foods = (S.prefs.foods || []).filter((x) => x.id !== own.id); await C.savePrefs(); ownSheet(); ui().h.toast('Food deleted'); };
      $('[data-ok]', m).onclick = async () => {
        const v = (id) => { const x = parseFloat(String($(id, m).value).replace(',', '.')); return isNaN(x) ? 0 : x; };
        const nm = $('#of-name', m).value.trim(), kc = v('#of-kcal');
        if (!nm) { $('#of-msg', m).textContent = 'Give it a name.'; return; }
        if (!(kc >= 0 && kc < 10000)) { $('#of-msg', m).textContent = 'Enter the calories in one serving.'; return; }
        const rec = C.cleanFood({ id: own ? own.id : uid(), name: nm, serving: $('#of-serv', m).value.trim() || '1 serving', g: v('#of-g'), kcal: kc, p: v('#of-p'), c: v('#of-c'), f: v('#of-f') });
        S.prefs.foods = (S.prefs.foods || []).filter((x) => x.id !== rec.id).concat([rec]);
        await C.savePrefs();
        const f = ownFoods().find((x) => x.id === 'own:' + rec.id);
        if (then) then(f); else ownSheet();
      };
    });
  }
  function ownSheet() {
    const own = ownFoods();
    ui().h.openModal(`<h2>Your foods</h2>${own.length ? `<ul class="d-found">${own.map((f) => `<li><button type="button" class="d-food" data-id="${esc(f.own.id)}"><span class="d-it-t"><b>${esc(f.name)}</b><small>${esc(f.serving)} · ${n0(f.kcal)} kcal · ${g1(f.p)} g protein</small></span></button></li>`).join('')}</ul>` : '<p class="muted">Foods you create appear here, so home cooking can be picked in one tap.</p>'}
      <div class="actions"><button class="btn" data-x>Close</button><button class="btn primary" data-new>Create a food</button></div>`, (m) => {
      $('[data-x]', m).onclick = () => ui().h.closeModal();
      $('[data-new]', m).onclick = () => foodForm(null, null);
      m.querySelector('.sheet').addEventListener('click', (e) => { const b = e.target.closest('.d-food'); if (b) foodForm((S.prefs.foods || []).find((x) => x.id === b.dataset.id), null); });
    });
  }

  /* ---------- the card on Today ---------- */
  function todayCard(date) {
    const t = target(), tot = sum(dayOf(date));
    const k = t.kcal ? Math.min(100, Math.round((tot.kcal / t.kcal) * 100)) : 0;
    return `<section class="card d-card" aria-label="Food today"><div class="d-card-h"><h2>Food today</h2><a class="btn sm" href="#/diet">${tot.kcal ? 'Log food' : 'Add food'}</a></div>
      ${t.kcal ? `<p class="small" style="margin:0 0 8px"><b>${n0(tot.kcal)}</b> of ${n0(t.kcal)} kcal · protein <b>${n0(tot.p)}</b> of ${n0(t.protein)} g</p><span class="d-bar"><i style="width:${k}%"></i></span>`
        : `<p class="small muted" style="margin:0">${tot.kcal ? `${n0(tot.kcal)} kcal and ${n0(tot.p)} g protein so far. ` : ''}Track calories and protein against a target that fits your training.</p>`}
    </section>`;
  }

  window.Diet = { page, todayCard, target, activity, loadFoods, amountsFor };
})();

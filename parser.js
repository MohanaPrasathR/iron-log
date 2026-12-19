/* Gym note parser: turns free-form Google Keep workout text into structured sessions.
   Nothing is ever dropped: every line is kept in `raw`, and lines that cannot be
   understood are flagged with `check` so they show up for review. */
(function (root) {
  'use strict';

  const NUM = '\\d+(?:\\.\\d+)?';
  const SUF = '(?:fail|rf|lf|bf|br|fl|r|f|l)';
  const UNITS = '(?:kgs?|db|kb|bb|bw|plates?|stacks?|lbs?)';

  const TOKEN_RE = new RegExp([
    // weight list: 10-15*2kgs, 7.5db, 5/2.5db, 5to2.5db
    `(?<![\\w.])(?<w>${NUM}(?:\\s*(?:-|to|\\/)\\s*${NUM}|\\s*\\*\\s*${NUM})*)\\s*(?<wu>${UNITS})(?![a-z])`,
    // unit-less ramp: 15-17.5*2
    `(?<![\\w.])(?<ramp>${NUM}(?:\\s*-\\s*${NUM})+(?:\\s*\\*\\s*${NUM})?)(?=\\s+\\d)`,
    // pair reps: 11/10f, 2*16/20f
    `(?<![\\w.*/])(?:(?<p_n>\\d+)\\s*\\*\\s*)?(?<p_a>${NUM})\\s*\\/\\s*(?<p_b>${NUM})\\s*(?<p_s>${SUF})(?![a-z])`,
    // reps with suffix: 12r, 3*25f, 13f*3, 25r/30l
    `(?:(?<![\\w.*/])|(?<=kgs|kg|db|bb|kb))(?:(?<r_n>\\d+)\\s*\\*\\s*)?(?<r_a>${NUM})\\s*(?<r_s>${SUF})(?:(?![a-z])|(?<=f)(?=[a-z]))(?:\\s*\\/\\s*(?<r_b>${NUM})\\s*(?<r_s2>${SUF})?(?![a-z]))?(?:\\s*\\*\\s*(?<r_m>\\d+)(?![\\w.]))?`,
    // 8 reps
    `(?<![\\w.])(?<n_a>${NUM})\\s*reps?(?![a-z])`,
    // bare 20*2
    `(?:(?<![\\w.])|(?<=kgs|kg|db|bb|kb))(?<b_a>\\d+)\\s*\\*\\s*(?<b_b>\\d+)(?![\\w.])`,
    // 4 sets
    `(?<![\\w.])(?<s_n>\\d+)\\s*sets?(?![a-z])`,
    // minutes
    `(?<![\\w.])(?<m_n>${NUM})\\s*(?:mins?|minutes)(?![a-z])`,
  ].join('|'), 'gi');

  const HEADER_RE = /^[\s\-\*_=•>]*(\d{1,2})\s*[.\/]\s*(\d{1,2})\s*[.\/]\s*(\d{1,4})(?![\d.]|\s*(?:kgs?|db|r\b|f\b))(.*)$/i;
  const SET_LINE_RE = /^set\s*\d+\s*[:.\-]?\s*(.*)$/i;
  const WEIGHT_LINE_RE = /^(\d+(?:\.\d+)?)\s*(kgs?|stacks?|plates?|lbs?|db|kb)\b\.?(.*)$/i;

  const unitName = (u) => {
    u = (u || '').toLowerCase();
    if (/^kg/.test(u)) return 'kg';
    if (/^plate/.test(u)) return 'plate';
    if (/^stack/.test(u)) return 'stack';
    if (/^lb/.test(u)) return 'lb';
    return u || null;
  };

  const pad = (n) => String(n).padStart(2, '0');
  function isoDate(d, m, y) {
    d = +d; m = +m; y = +y;
    if (y < 10) y += 2020; else if (y < 100) y += 2000;
    if (m < 1 || m > 12 || d < 1 || d > 31) return null;
    const t = new Date(Date.UTC(y, m - 1, d));
    if (t.getUTCMonth() !== m - 1) return null;
    return `${y}-${pad(m)}-${pad(d)}`;
  }

  function expandWeights(src) {
    const out = [];
    src.split(/\s*(?:-|to|\/)\s*/i).forEach((part) => {
      const m = part.match(new RegExp(`^(${NUM})\\s*\\*\\s*(${NUM})$`));
      if (m) {
        const n = Math.min(Math.round(+m[2]), 8);
        for (let i = 0; i < Math.max(n, 1); i++) out.push(+m[1]);
      } else if (!isNaN(+part)) out.push(+part);
    });
    return out;
  }

  const isFail = (s) => !!s && /f/i.test(s);
  const sideOf = (s) => (s && /^b/i.test(s) ? 'both' : s && /^[rl]/i.test(s) && s.length > 1 ? 'uni' : null);

  /* Parse one line that contains name + inline sets. */
  function parseInline(line) {
    let text = line.replace(/\b(\d)(inc|dec)\b/gi, '$2');
    // "3*10,11,10" is three sets written out: 10, 11, 10
    text = text.replace(/(?<![\w.])(\d)\s*\*\s*(\d+(?:\.\d+)?(?:\s*,\s*\d+(?:\.\d+)?)+)/, (m, a, list) => (list.split(',').length === +a ? list : m));
    const notes = [];
    // cardio details (rpm, distance, level) are kept as notes, not sets
    text = text.replace(/(?<![\w.])(?:(?:lvl|level|distance)\s*\d+(?:\.\d+)?|\d+(?:\.\d+)?(?:[-,]\d+(?:\.\d+)?)*\s*(?:rpm|kms?|lvl|sec|secs|s)\b)/gi, (c) => { notes.push(c.trim()); return ' '; });
    text = text.replace(/\(([^)]*)\)/g, (_, c) => { notes.push(c.trim()); return ' '; });
    text = text.replace(/\/\/(.*)$/, (_, c) => { notes.push(c.trim()); return ''; });

    const toks = [...text.matchAll(TOKEN_RE)];
    let name = '';
    let firstTok = 0;
    if (toks.length) {
      const first = toks[0];
      if (first.index === 0) {
        const end = first.index + first[0].length;
        const next = toks[1] ? toks[1].index : text.length;
        name = text.slice(end, next);
        firstTok = 0;
      } else {
        name = text.slice(0, first.index);
      }
    } else {
      name = text;
    }
    let bodyweight = false;
    name = name.replace(/\s+\d.*$/, (m) => { notes.push(m.trim()); return ''; });
    name = name.replace(/[\s\-:,.;*+]+$/, '').replace(/^[\s\-:,.;*+]+/, '');
    if (/\b(bw|bodyweight)$/i.test(name)) { bodyweight = true; name = name.replace(/\s*\b(bw|bodyweight)$/i, ''); }

    const sets = [];
    let cardio = null;
    let wl = [];
    let wi = 0;
    let unit = null;
    let check = false;
    // sets typed right after the word "warm up" (and before the next weight) are warm-up sets
    const wm0 = text.match(/warm\s*-?\s*ups?|\bwup?\b|\bwu\b/i);
    const warmIdx = wm0 ? wm0.index : -1;
    let warmOn = false;
    let warmSeen = false;

    const pushSet = (reps, opts = {}) => {
      const w = wl.length ? wl[Math.min(wi, wl.length - 1)] : null;
      wi++;
      const s = { w, u: w == null ? (bodyweight ? 'bw' : null) : unit, r: reps };
      if (opts.r2 != null) s.r2 = opts.r2;
      if (opts.f) s.f = true;
      if (opts.side) s.side = opts.side;
      if (warmOn) s.warm = true;
      sets.push(s);
    };
    // a run of plain numbers after a weight ("18kgs 12,14,15" or "10,10,5f") is a list of reps
    const bareList = (gap, isTail) => {
      const bm = gap.match(/^\s*,?\s*((?:\d+(?:\.\d+)?\s*,\s*)*\d+(?:\.\d+)?)\s*,?\s*(full\s*fail|fail|f)?\s*$/i);
      if (!bm) return false;
      const nums = bm[1].split(',').map((x) => +x);
      nums.forEach((x, i) => pushSet(x, { f: !!bm[2] && i === nums.length - 1 }));
      return true;
    };

    let prevEnd = null;
    toks.forEach((m, idx) => {
      const g = m.groups;
      const start = m.index;
      const end = start + m[0].length;
      if (prevEnd != null) {
        const gap = text.slice(prevEnd, start);
        if (!bareList(gap)) {
          if (/\d/.test(gap)) check = true;
          const words = gap.replace(/[,;|]+/g, ' ').trim();
          if (words) notes.push(words);
        }
      }
      prevEnd = end;
      if (!warmSeen && warmIdx >= 0 && start > warmIdx) {
        warmSeen = true;
        if (g.w === undefined && g.ramp === undefined) warmOn = true;
      }
      if (g.w !== undefined || g.ramp !== undefined) warmOn = false;
      if (g.w !== undefined) {
        wl = expandWeights(g.w); wi = 0; unit = unitName(g.wu);
        if (unit === 'bw') { wl = []; bodyweight = true; }
      } else if (g.ramp !== undefined) {
        wl = expandWeights(g.ramp); wi = 0; unit = 'kg';
      } else if (g.p_a !== undefined) {
        const n = g.p_n ? +g.p_n : 1;
        for (let i = 0; i < n; i++) pushSet(+g.p_a, { r2: +g.p_b, f: isFail(g.p_s), side: 'uni' });
      } else if (g.r_a !== undefined) {
        const n = g.r_n ? +g.r_n : g.r_m ? +g.r_m : 1;
        for (let i = 0; i < Math.min(n, 12); i++) {
          pushSet(+g.r_a, { r2: g.r_b ? +g.r_b : undefined, f: isFail(g.r_s) || isFail(g.r_s2), side: g.r_b ? 'uni' : sideOf(g.r_s) });
        }
      } else if (g.n_a !== undefined) {
        pushSet(+g.n_a);
      } else if (g.b_a !== undefined) {
        const a = +g.b_a, b = +g.b_b;
        const reps = a >= b ? a : b;
        const n = a >= b ? b : a;
        for (let i = 0; i < Math.min(n, 12); i++) pushSet(reps);
      } else if (g.s_n !== undefined) {
        for (let i = 0; i < Math.min(+g.s_n, 12); i++) pushSet(null);
      } else if (g.m_n !== undefined) {
        cardio = (cardio || 0) + +g.m_n;
      }
    });
    if (prevEnd != null) {
      const rawTail = text.slice(prevEnd);
      if (!bareList(rawTail, true)) {
        const tail = rawTail.replace(/[,;|]+/g, ' ').trim();
        if (tail) { notes.push(tail); if (/\d/.test(tail)) check = true; }
      }
    }

    if (!sets.length && !cardio && !toks.length) {
      // "Pull ups 7", "Dips 9,8.5,7", "Pullups 11 fail", "Pushups 17 slow reps"
      const lm = text.match(/^(.*?[a-z)])\s+((?:\d+(?:\.\d+)?\s*,\s*)*\d+(?:\.\d+)?)\s*(full\s*fail|fail)?\s*([a-z][a-z ]{0,24})?$/i);
      if (lm) {
        name = lm[1].trim().replace(/[\s\-:,.;*+]+$/, '');
        const nums = lm[2].split(',').map((x) => +x);
        nums.forEach((x, i) => pushSet(x, { f: !!lm[3] && i === nums.length - 1 }));
        if (lm[4]) notes.push(lm[4].trim());
      } else {
        // glued reps like "Pull ups6"
        const m = name.match(/^(.*?[a-z])(\d{1,2})$/i);
        if (m) { name = m[1].trim(); pushSet(+m[2]); }
      }
    }
    const lastW = toks.reduce((acc, t) => (t.groups.w !== undefined && !/^bw$/i.test(t.groups.wu) ? { w: expandWeights(t.groups.w)[0], u: unitName(t.groups.wu) } : acc), null);
    return { name, sets, cardio, notes, check, bodyweight, hadTokens: toks.length > 0, lastW };
  }

  const EMOJI_RE = /[\p{Extended_Pictographic}\u200d\ufe0f]/gu;
  function cleanLine(l) {
    return l.replace(EMOJI_RE, ' ').replace(/^[\s+*•\-–]+/, '').replace(/^\d{1,2}\s*[.)]\s+(?=[a-z])/i, '').replace(/\s+/g, ' ').trim();
  }

  const DESCR_RE = /^(from|left|right|both|wide|close|short|high|low|v|alternate|simultaneous|horizontal|vertical|single|one)\b/i;
  const REPS_LINE_RE = new RegExp(`^(${NUM})\s*reps?\b(.*)$`, 'i');
  const MONTHS = 'jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec';
  const MONTH_HEADER_RE = /^[\s\-*_=•>]*(\d{1,2})\s*(?:st|nd|rd|th)?\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s*(\d{2,4})?\s*(.*)$/i;

  function setFromRest(rest, curW) {
    const set = { w: curW ? curW.w : null, u: curW ? curW.u : null, r: null };
    if (curW && curW.note) set.note = curW.note;
    const wm = rest.match(new RegExp(`(${NUM})\s*(kgs?|db|kb)\b`, 'i'));
    let body = rest;
    if (wm) { set.w = +wm[1]; set.u = unitName(wm[2]); body = rest.replace(wm[0], ' '); }
    const pm = body.match(/(\d+)\s*partials?/i);
    if (pm) { set.p = +pm[1]; body = body.replace(pm[0], ' '); }
    let mult = 1;
    const mm = body.match(/\*\s*(\d+)\s*$/) || body.match(/fail\s*\*\s*(\d+)/i);
    if (mm && /fail|reps?/i.test(body)) { mult = Math.min(+mm[1], 8); body = body.replace(mm[0], ' '); }
    const nums = [...body.matchAll(new RegExp(`(?<![\w.])${NUM}`, 'g'))].map((x) => +x[0]);
    if (nums.length) set.r = nums[0];
    if (nums.length > 1 && /[,&\/]/.test(body)) set.r2 = nums[1];
    if (/fail|\bf\b|\dfail/i.test(rest)) set.f = true;
    const extra = body.replace(new RegExp(NUM, 'g'), ' ').replace(/[*,&\/.]|\b(reps?|full|fail|till|touch|to)\b/gi, ' ').replace(/\s+/g, ' ').trim();
    if (extra) set.note = (set.note ? set.note + ' · ' : '') + extra;
    return { set, mult };
  }

  /* Parse the body of one workout day. */
  function parseDayBody(lines, headerText) {
    const day = { label: '', note: '', exercises: [] };
    const notes = [];
    if (headerText) day.label = headerText;
    let cur = null;
    let curW = null; // {w,u,note} from a separate weight line

    const startEx = (name) => {
      cur = { name, sets: [], raw: '', note: '' };
      day.exercises.push(cur);
      curW = null;
      return cur;
    };
    const attachRaw = (l) => { if (cur) cur.raw += (cur.raw ? '\n' : '') + l; };

    let content = [];
    lines.forEach((raw) => {
      const l = cleanLine(raw);
      if (!l) return;
      const cm = l.match(new RegExp(`^(${NUM}\s*(?:kgs?|stacks?|db|kb|plates?))\s+(set\s*\d+.*)$`, 'i'));
      if (cm) { content.push({ raw: cm[1], l: cm[1] }); content.push({ raw: cm[2], l: cm[2] }); }
      else content.push({ raw, l });
    });

    for (let i = 0; i < content.length; i++) {
      const { raw, l } = content[i];
      const next = content[i + 1] ? content[i + 1].l : '';
      const nextIsSetish = SET_LINE_RE.test(next) || REPS_LINE_RE.test(next);

      // a comment on its own line: "(left shoulder pain)", "drop"
      if (/^\(.*\)$/.test(l) || /^drop\b/i.test(l)) {
        if (cur) cur.note = [cur.note, l.replace(/^\(|\)$/g, '')].filter(Boolean).join(' · ');
        else notes.push(l);
        attachRaw(raw.trim());
        continue;
      }

      // warm-up line
      if (/^warm\s*-?\s*up|^warmup|^stretch|^streches|^mobility/i.test(l)) {
        const inl = parseInline(l.replace(/^warm\s*-?\s*up\s*(done)?/i, '').trim());
        if (cur && inl.sets.length) {
          inl.sets.forEach((s) => { s.warm = true; if (s.w == null && curW) { s.w = curW.w; s.u = curW.u; } cur.sets.push(s); });
          attachRaw(raw.trim());
        } else notes.push(l);
        continue;
      }

      // "Set 1 11 reps fail ..." lines
      let m = l.match(SET_LINE_RE);
      if (m) {
        if (!cur) startEx('Unknown');
        const { set, mult } = setFromRest(m[1], curW);
        if (set.r == null) cur.check = true;
        for (let k = 0; k < mult; k++) cur.sets.push(Object.assign({}, set));
        attachRaw(raw.trim());
        continue;
      }

      // "11 reps fail*3" lines under an exercise
      m = cur && l.match(REPS_LINE_RE);
      if (m) {
        const { set, mult } = setFromRest(m[1] + ' reps ' + m[2], curW);
        for (let k = 0; k < mult; k++) cur.sets.push(Object.assign({}, set));
        attachRaw(raw.trim());
        continue;
      }

      // separate weight line ("30 kgs", "20 kgs *10", "3 stacks right and left")
      m = l.match(WEIGHT_LINE_RE);
      if (m) {
        const rem = m[3];
        const leftover = rem.replace(/warm\s*ups?|reps?|\*/gi, ' ').replace(/\s+/g, ' ').trim();
        const simple = leftover === '' || /^\d+$/.test(leftover) || /^(to|-)\s*\d/.test(leftover);
        if (simple || nextIsSetish) {
          if (!cur) startEx('Unknown');
          curW = { w: +m[1], u: unitName(m[2]) };
          if (!simple) curW.note = rem.replace(/[()]/g, '').trim();
          if (simple && /^\d+$/.test(leftover)) cur.sets.push({ w: curW.w, u: curW.u, r: +leftover, warm: true });
          attachRaw(raw.trim());
          continue;
        }
      }

      const inl = parseInline(l);
      const hasSignal = inl.sets.length || inl.cardio != null;
      if (hasSignal) {
        const ex = startEx(inl.name || 'Unknown');
        ex.sets = inl.sets;
        if (inl.cardio != null) ex.minutes = inl.cardio;
        if (inl.bodyweight) ex.bodyweight = true;
        ex.note = inl.notes.join(' · ');
        if (inl.check) ex.check = true;
        ex.raw = raw.trim();
        continue;
      }

      // supplements, spending etc. are not exercises
      if (/creatine|scoop|protein|supplement|\brs\b/i.test(l)) { notes.push(l); continue; }

      // pure number line: a weight for the exercise above ("40")
      if (cur && /^\d+(\.\d+)?$/.test(l)) { curW = { w: +l, u: 'kg' }; attachRaw(raw.trim()); continue; }

      // bare list of reps under an exercise ("15,15,15")
      if (cur && /^\d+(\.\d+)?(\s*,\s*\d+(\.\d+)?)+$/.test(l)) {
        const base = curW || (cur.sets.length ? { w: cur.sets[cur.sets.length - 1].w, u: cur.sets[cur.sets.length - 1].u } : null);
        l.split(',').forEach((x) => cur.sets.push({ w: base ? base.w : null, u: base ? base.u : null, r: +x }));
        attachRaw(raw.trim());
        continue;
      }

      // name + weight but no reps ("Lying leg curls 25 kgs", "3 stacks right and left")
      if (inl.hadTokens && inl.lastW) {
        if (!inl.name || DESCR_RE.test(inl.name)) {
          if (!cur) startEx(inl.name || 'Unknown');
          curW = { w: inl.lastW.w, u: inl.lastW.u, note: inl.name || undefined };
        } else {
          startEx(inl.name);
          curW = { w: inl.lastW.w, u: inl.lastW.u };
          cur.w0 = Object.assign({}, curW);
        }
        if (inl.check) cur.check = true;
        attachRaw(raw.trim());
        continue;
      }

      // bare reps: "Pull ups 7", "8 pull ups", "9 pull ups full fail"
      if (!inl.hadTokens) {
        let bm = l.match(/^(.*?[a-z])\s+(\d{1,3})$/i);
        if (bm) { const ex = startEx(bm[1].trim()); ex.sets.push({ w: null, u: null, r: +bm[2] }); ex.raw = raw.trim(); continue; }
        bm = l.match(/^(\d{1,3})\s+([a-z][a-z \-]*?)(\s+(?:full\s+)?fail)?$/i);
        if (bm) { const ex = startEx(bm[2].trim()); ex.sets.push({ w: null, u: null, r: +bm[1], f: !!bm[3] }); ex.raw = raw.trim(); continue; }
      }

      // name only -> exercise header or day label
      if (!/\d/.test(l)) {
        if (nextIsSetish || WEIGHT_LINE_RE.test(next)) { startEx(l).raw = raw.trim(); continue; }
        if (!day.exercises.length && !day.label && l.length <= 40) { day.label = l; continue; }
        startEx(l).raw = raw.trim();
        continue;
      }
      const ex = startEx(inl.name || l);
      ex.raw = raw.trim();
      ex.check = true;
    }
    day.exercises.forEach((e) => {
      if (!e.sets.length && e.w0) e.sets.push({ w: e.w0.w, u: e.w0.u, r: null });
      delete e.w0;
    });
    day.note = notes.join(' · ');
    return day;
  }

  /* Split a note's text into dated blocks, fix typo'd dates using the surrounding order. */
  function parseNote(text, meta) {
    meta = meta || {};
    const lines = text.split(/\r?\n/);
    const heads = [];
    lines.forEach((ln, i) => {
      const m = ln.match(HEADER_RE);
      if (m && m[4].length <= 70) {
        const iso = isoDate(m[1], m[2], m[3]);
        if (iso) heads.push({ i, iso, rawDate: `${m[1]}.${m[2]}.${m[3]}`, hdr: m[4], yy: +m[3] < 10 ? 2020 + +m[3] : +m[3] < 100 ? 2000 + +m[3] : +m[3] });
        return;
      }
      // "1 April" style headers: year borrowed from the previous header
      const mn = ln.match(MONTH_HEADER_RE);
      if (mn && heads.length && mn[4].length <= 40) {
        const mi = MONTHS.split('|').indexOf(mn[2].toLowerCase()) + 1;
        const prevY = heads[heads.length - 1].yy;
        const y = mn[3] ? (+mn[3] < 100 ? 2000 + +mn[3] : +mn[3]) : prevY;
        const iso = isoDate(mn[1], mi, y);
        if (iso) heads.push({ i, iso, rawDate: `${mn[1]} ${mn[2]}`, hdr: mn[4], yy: y });
      }
    });
    const warnings = [];
    if (heads.length < 3) return { days: [], warnings, headers: heads.length };

    // Resolve each written date to the most plausible real date. Per header the candidates are:
    // as written, other year, neighbouring month. A path that keeps the dates in order with the
    // fewest changes wins, so a mistyped year or month is repaired from the surrounding entries.
    const DAY = 86400000;
    const toT = (iso) => Date.parse(iso + 'T00:00:00Z');
    const n = heads.length;
    const cands = heads.map((h) => {
      const out = [{ iso: h.iso, cost: 0 }];
      const add = (iso, cost) => { if (iso && !out.some((o) => o.iso === iso)) out.push({ iso, cost }); };
      const m = /^(\d+)\.(\d+)\./.exec(h.rawDate);
      if (m) {
        const dd = +m[1], mm = +m[2];
        [-1, 1].forEach((dy) => add(isoDate(dd, mm, h.yy + dy), 1));
        for (let m2 = 1; m2 <= 12; m2++) if (m2 !== mm) add(isoDate(dd, m2, h.yy), 2);
      }
      return out;
    });
    const best = cands.map((cs) => cs.map(() => ({ c: Infinity, from: -1 })));
    cands[0].forEach((c, ci) => { best[0][ci] = { c: c.cost, from: -1 }; });
    for (let i = 1; i < n; i++) {
      cands[i].forEach((c, ci) => {
        cands[i - 1].forEach((p, pi) => {
          let t = best[i - 1][pi].c + c.cost;
          if (c.iso < p.iso) t += 1000;
          else if ((toT(c.iso) - toT(p.iso)) / DAY > 120) t += 40;
          if (t < best[i][ci].c) best[i][ci] = { c: t, from: pi };
        });
      });
    }
    let bi = 0;
    best[n - 1].forEach((b2, ci) => { if (b2.c < best[n - 1][bi].c) bi = ci; });
    for (let i = n - 1; i >= 0; i--) {
      const pick = cands[i][bi];
      if (pick.iso !== heads[i].iso) {
        warnings.push(`date ${heads[i].rawDate} (${heads[i].iso}) corrected to ${pick.iso}`);
        heads[i].fixed = heads[i].iso;
        heads[i].iso = pick.iso;
      }
      bi = best[i][bi].from;
    }

    const days = heads.map((h, k) => {
      const end = k + 1 < n ? heads[k + 1].i : lines.length;
      const body = lines.slice(h.i + 1, end);
      const hdr = h.hdr.replace(/^[\s\-–:()]+/, '').replace(/[()]+$/, '').trim();
      const parsed = parseDayBody(body, hdr);
      return Object.assign(parsed, {
        date: h.iso, rawDate: h.rawDate, dateFixed: h.fixed || null, suspect: !!h.suspect,
        rawText: lines.slice(h.i, end).join('\n').trim(), src: 'keep', srcNote: meta.title || '',
      });
    });
    const merged = [];
    days.forEach((d) => {
      const last = merged.find((x) => x.date === d.date);
      if (last) {
        last.exercises.push(...d.exercises);
        last.rawText += '\n' + d.rawText;
        last.note = [last.note, d.note].filter(Boolean).join(' · ');
        warnings.push(`two entries for ${d.date} in this note were combined`);
      } else merged.push(d);
    });
    return { days: merged, warnings, headers: n };
  }

  /* ---- exercise names ---- */
  const ABBR = {
    inc: 'incline', dec: 'decline', sh: 'shoulder', db: 'dumbbell', dbs: 'dumbbell', bb: 'barbell', ma: 'machine',
    mac: 'machine', rev: 'reverse', uni: 'unilateral', alt: 'alternate', ex: 'extension', ext: 'extension',
    ohe: 'overhead extension', hyperxtension: 'hyperextension', pressmac: 'press machine', stn: 'standing', stnd: 'standing',
    pre: 'preacher', conc: 'concentration', con: 'concentration', hammersim: 'hammer sim', ez: 'ez', lu: 'lu',
    cu: 'curl', cr: 'curl', lat: 'lateral', lats: 'lateral', tri: 'triceps', bi: 'biceps', kb: 'kettlebell',
  };
  const QUALIFIERS = new Set(['ltr', 'rtl', 'ws', 'wos', 'slow', 'drop', 'ww', 'wup', 'bw']);

  function nameKey(raw) {
    // letters of every script count (Tamil, Hindi, Russian...); accents on Latin letters are dropped, so "Élévation" = "elevation"
    let s = (raw || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').normalize('NFC').replace(/\(.*?\)/g, ' ').replace(/[^\p{L}\p{M}\p{Nd}\s]|[ªº]/gu, ' ');
    const toks = s.split(/\s+/).filter(Boolean).map((t) => ABBR[t] || t).join(' ').split(/\s+/).filter((t) => t && !QUALIFIERS.has(t));
    let key = toks.join('').replace(/flyes|flies|flys/g, 'fly');
    key = key.replace(/(es|s)$/, '');
    return key || 'unknown';
  }

  function tidyName(raw) {
    const s = (raw || '').replace(/\s+/g, ' ').trim();
    return s ? s[0].toUpperCase() + s.slice(1) : 'Unknown';
  }

  /* ---- metrics ---- */
  const est1RM = (w, r) => (w > 0 && r > 0 ? w * (1 + Math.min(r, 30) / 30) : 0);

  function exerciseStats(ex) {
    const work = ex.sets.filter((s) => !s.warm);
    const sets = work.length ? work : ex.sets;
    let top = 0, vol = 0, reps = 0, best1 = 0, bestReps = 0, topUnit = null;
    sets.forEach((s) => {
      if (s.r != null) { reps += s.r; bestReps = Math.max(bestReps, s.r); }
      if (s.w != null && s.w > top) { top = s.w; topUnit = s.u; }
      if (s.w != null && s.r != null) { vol += s.w * s.r; best1 = Math.max(best1, est1RM(s.w, s.r)); }
    });
    return { sets: sets.length, top, topUnit, vol, reps, best1, bestReps };
  }

  const api = { parseNote, parseDayBody, parseInline, isoDate, nameKey, tidyName, exerciseStats, est1RM };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.GymParser = api;
})(typeof window !== 'undefined' ? window : globalThis);

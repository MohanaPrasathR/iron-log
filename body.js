/* LastSet body: the muscle-map mannequin (front and back), the three body-type figures,
   and a starter exercise list for every muscle. Drawing and data only; app.js builds the screens. */
(function () {
  'use strict';

  /* ---------- muscles: what each tappable area is, which app group it belongs to, and starter exercises ---------- */
  // ex: [name, unit]; units as in the app (bb barbell, db dumbbell, kg machine/cable, bw bodyweight, min minutes)
  const MUSCLES = {
    neck: { label: 'Neck', sci: 'Sternocleidomastoid', group: 'Neck', ex: [['Neck crunches', 'kg'], ['Neck extension', 'kg'], ['Neck side raise', 'kg']] },
    traps: { label: 'Upper traps', sci: 'Trapezius', group: 'Shoulders', ex: [['Dumbbell shrugs', 'db'], ['Barbell shrugs', 'bb'], ['Upright row', 'bb'], ['Face pulls', 'kg']] },
    frontDelts: { label: 'Front delts', sci: 'Anterior deltoid', group: 'Shoulders', ex: [['Shoulder press', 'db'], ['Military press', 'bb'], ['Arnold press', 'db'], ['Front raises', 'db']] },
    sideDelts: { label: 'Side delts', sci: 'Lateral deltoid', group: 'Shoulders', ex: [['Lateral raises', 'db'], ['Cable lateral raise', 'kg'], ['Machine lateral raise', 'kg'], ['Upright row', 'bb']] },
    rearDelts: { label: 'Rear delts', sci: 'Posterior deltoid', group: 'Shoulders', ex: [['Rear delt fly', 'db'], ['Reverse fly machine', 'kg'], ['Face pulls', 'kg']] },
    rotatorCuff: { label: 'Rotator cuff', sci: 'Infraspinatus & teres minor', group: 'Shoulders', ex: [['Cable external rotation', 'kg'], ['Side-lying external rotation', 'db'], ['Face pulls', 'kg']] },
    upperChest: { label: 'Upper chest', sci: 'Clavicular pectoralis', group: 'Chest', ex: [['Incline bench press', 'bb'], ['Incline dumbbell press', 'db'], ['Incline machine press', 'kg'], ['Low-to-high cable fly', 'kg']] },
    chest: { label: 'Chest', sci: 'Pectoralis major', group: 'Chest', ex: [['Flat bench press', 'bb'], ['Dumbbell bench press', 'db'], ['Pec fly machine', 'kg'], ['Cable crossover', 'kg'], ['Dips', 'bw'], ['Push ups', 'bw']] },
    serratus: { label: 'Serratus', sci: 'Serratus anterior', group: 'Chest', ex: [['Serratus push ups', 'bw'], ['Cable serratus press', 'kg'], ['Landmine press', 'bb']] },
    abs: { label: 'Abs', sci: 'Rectus abdominis', group: 'Abs', ex: [['Crunches', 'bw'], ['Hanging leg raises', 'bw'], ['Cable crunch', 'kg'], ['Ab roller', 'bw'], ['Reverse crunches', 'bw']] },
    obliques: { label: 'Obliques', sci: 'External obliques', group: 'Abs', ex: [['Russian twist', 'kg'], ['Cable woodchop', 'kg'], ['Side plank', 'bw'], ['Oblique crunches', 'bw']] },
    biceps: { label: 'Biceps', sci: 'Biceps brachii', group: 'Arms', ex: [['Barbell curl', 'bb'], ['Dumbbell curl', 'db'], ['Incline dumbbell curl', 'db'], ['Preacher curl', 'bb'], ['Hammer curl', 'db'], ['Cable curl', 'kg']] },
    triceps: { label: 'Triceps', sci: 'Triceps brachii', group: 'Arms', ex: [['Triceps pushdown', 'kg'], ['Skull crushers', 'bb'], ['Overhead triceps extension', 'db'], ['Close grip press', 'bb'], ['Triceps kickbacks', 'db']] },
    forearmFlex: { label: 'Forearm flexors', sci: 'Wrist & finger flexors', group: 'Arms', ex: [['Wrist curls', 'db'], ['Behind the back wrist curls', 'bb'], ['Dead hang', 'bw'], ['Plate pinch', 'kg']] },
    forearmExt: { label: 'Forearm extensors', sci: 'Brachioradialis & wrist extensors', group: 'Arms', ex: [['Reverse wrist curls', 'db'], ['Reverse curl', 'bb'], ['Hammer curl', 'db']] },
    lats: { label: 'Lats', sci: 'Latissimus dorsi', group: 'Back', ex: [['Pull ups', 'bw'], ['Lat pulldown', 'kg'], ['Straight-arm pulldown', 'kg'], ['One-arm dumbbell row', 'db'], ['Seated cable row', 'kg']] },
    teres: { label: 'Teres major', sci: 'Teres major', group: 'Back', ex: [['Straight-arm pulldown', 'kg'], ['Lat pulldown', 'kg'], ['Dumbbell pullover', 'db']] },
    midBack: { label: 'Mid back', sci: 'Rhomboids & mid traps', group: 'Back', ex: [['Seated cable row', 'kg'], ['Barbell row', 'bb'], ['T-bar row', 'kg'], ['Chest-supported row', 'db']] },
    erectors: { label: 'Lower back', sci: 'Erector spinae', group: 'Back', ex: [['Hyperextension', 'kg'], ['Back extension', 'bw'], ['Good mornings', 'bb'], ['Deadlift', 'bb']] },
    glutes: { label: 'Glutes', sci: 'Gluteus maximus', group: 'Legs', ex: [['Hip thrust', 'bb'], ['Glute bridge', 'bb'], ['Bulgarian split squat', 'db'], ['Cable glute kickback', 'kg'], ['Romanian deadlift', 'bb']] },
    gluteMed: { label: 'Side glutes', sci: 'Gluteus medius', group: 'Legs', ex: [['Abductor machine', 'kg'], ['Cable hip abduction', 'kg'], ['Side-lying hip abduction', 'bw']] },
    quads: { label: 'Quads', sci: 'Quadriceps', group: 'Legs', ex: [['Squat', 'bb'], ['Leg press', 'kg'], ['Leg extension', 'kg'], ['Hack squat', 'kg'], ['Walking lunges', 'db']] },
    adductors: { label: 'Inner thigh', sci: 'Adductors', group: 'Legs', ex: [['Adductor machine', 'kg'], ['Sumo squat', 'db'], ['Cable hip adduction', 'kg']] },
    hamstrings: { label: 'Hamstrings', sci: 'Biceps femoris & semitendinosus', group: 'Legs', ex: [['Leg curl', 'kg'], ['Seated leg curl', 'kg'], ['Romanian deadlift', 'bb'], ['Nordic hamstring curl', 'bw']] },
    calves: { label: 'Calves', sci: 'Gastrocnemius & soleus', group: 'Legs', ex: [['Standing calf raises', 'kg'], ['Seated calf raises', 'kg'], ['Leg press calf raises', 'kg']] },
    tibialis: { label: 'Shins', sci: 'Tibialis anterior', group: 'Legs', ex: [['Tibialis raises', 'bw'], ['Seated toe raises', 'kg']] },
  };

  /* ---------- the mannequin: 200 x 460, drawn as the left half and mirrored ---------- */
  // outline of the left half; points on the centre line sit at x 101 so the two halves overlap (no seam)
  const SKIN = 'M101,8 C89,8 82,18 82,33 C82,45 85,54 89,60 L87,70 C80,74 70,77 60,79 C44,81 33,90 31,105 C30,116 31,124 33,130 ' +
    'C31,140 28,155 27,170 C25,182 22,200 19,222 C18,232 17,240 17,246 C14,258 11,272 12,286 C13,294 20,296 22,290 C24,278 25,266 27,256 ' +
    'C30,238 36,214 41,196 C42,190 43,186 44,182 C47,170 50,152 53,140 C55,136 57,134 59,133 C59,146 61,160 64,176 C66,188 68,198 68,206 ' +
    'C68,216 66,226 63,236 C60,252 59,272 61,292 C63,310 66,324 69,336 C69,344 67,352 67,360 C67,372 70,386 73,398 C75,408 77,416 78,424 ' +
    'C74,432 70,440 72,446 L96,446 C96,438 94,430 93,424 C93,410 96,394 96,378 C96,364 93,352 93,344 C95,320 98,292 99,268 L101,254 Z';

  // [muscle id, path] for the left half; each is drawn twice (mirrored)
  const FRONT = [
    ['neck', 'M89,56 C92,64 95,72 98,81 L94,82 C90,75 87,67 85,60 Z'],
    ['traps', 'M86,65 C81,71 71,75 61,79 C70,82 81,82 90,80 Z'],
    ['sideDelts', 'M60,80 C45,82 33,91 31,105 C30,116 31,124 33,131 C37,124 40,114 44,104 C48,95 54,87 60,81 Z'],
    ['frontDelts', 'M62,82 C55,88 49,97 46,107 C43,116 42,126 43,134 C48,129 53,120 57,110 C60,101 63,92 65,85 Z'],
    ['upperChest', 'M66,84 C77,82 88,82 98,84 L98,104 C87,104 74,107 60,113 C61,103 63,93 66,84 Z'],
    ['chest', 'M60,114 C74,108 87,105 98,105 L98,137 C89,143 76,143 66,138 C60,134 56,129 54,125 C56,120 58,117 60,114 Z'],
    ['serratus', 'M59,137 C64,139 68,142 71,146 C67,148 62,146 59,143 Z M60,148 C64,150 68,153 71,157 C67,158 63,157 60,154 Z M61,159 C65,161 68,164 70,168 C67,169 63,167 61,164 Z'],
    ['obliques', 'M73,145 C78,149 83,152 87,154 L87,216 C81,222 74,228 67,233 C68,218 69,204 68,192 C67,176 68,160 73,145 Z'],
    ['abs', 'M88.5,144 h10.3 v18 h-10.3 Z M88.5,165 h10.3 v18 h-10.3 Z M88.5,186 h10.3 v18 h-10.3 Z M88.5,207 h10.3 v36 C94,241 90,235 88.5,227 Z'],
    ['biceps', 'M45,126 C51,136 51,156 46,172 C44,177 41,180 38,181 C34,174 33,160 35,147 C37,136 40,129 45,126 Z'],
    ['triceps', 'M36,132 C33,142 31,152 30,162 C29,167 28,171 28,174 C27,160 29,144 33,134 Z'],
    ['forearmExt', 'M28,177 C26,192 23,210 20,228 C19,236 18,242 18,246 C22,232 27,214 31,199 C33,191 35,185 37,182 Z'],
    ['forearmFlex', 'M39,183 C44,188 43,200 39,214 C35,228 30,241 27,252 C24,250 22,246 22,242 C25,226 30,208 34,194 C35,189 37,186 39,183 Z'],
    ['adductors', 'M99,256 C94,262 90,272 88,284 C87,294 88,302 89,308 C92,298 96,282 99,268 Z'],
    ['quads', 'M63,240 C60,262 60,292 65,320 C66,327 68,332 70,336 C73,322 74,302 73,282 C72,264 68,250 63,240 Z ' +
      'M75,242 C82,250 86,265 86,287 C86,305 84,319 81,329 C78,321 76,305 75,287 C74,271 73,255 75,242 Z ' +
      'M88,294 C94,304 95,318 92,330 C89,336 84,338 80,336 C81,326 84,310 88,294 Z'],
    ['tibialis', 'M76,348 C80,362 81,382 79,402 C78,410 77,416 76,420 C74,406 73,386 73,368 C73,360 74,352 76,348 Z'],
    ['calves', 'M88,346 C94,354 96,368 95,382 C94,390 92,396 90,400 C88,388 86,372 86,360 C86,354 87,349 88,346 Z ' +
      'M70,350 C68,360 68,372 70,384 C71,376 72,364 72,354 Z'],
  ];
  const BACK = [
    ['traps', 'M99.5,62 C97,68 92,73 85,76 C77,79 68,80 60,81 C71,84 83,86 92,90 C96,92 99,96 99.5,100 Z'],
    ['midBack', 'M99.5,99 C95,96 88,95 80,97 C82,112 86,128 91,144 C95,158 98,170 99.5,180 Z'],
    ['rearDelts', 'M60,82 C45,84 33,92 31,106 C30,117 31,125 33,131 C38,121 44,110 51,101 C56,94 62,89 70,86 Z'],
    ['rotatorCuff', 'M78,95 C73,101 70,110 70,119 C72,124 78,128 86,130 C88,118 85,105 78,95 Z'],
    ['teres', 'M69,123 C67,130 64,135 62,139 C69,141 77,139 86,134 C79,131 73,128 69,123 Z'],
    ['lats', 'M60,139 C61,152 63,168 66,186 C70,198 79,206 89,211 C91,198 93,187 95,179 C92,163 89,149 87,137 C78,143 69,143 60,139 Z'],
    ['erectors', 'M88,186 C91,180 95,177 99,176 L99,244 C95,244 91,240 90,234 C89,220 88,202 88,186 Z'],
    ['triceps', 'M35,132 C32,146 29,160 28,173 C33,180 40,182 45,178 C48,164 51,150 53,140 C47,137 41,134 35,132 Z'],
    ['forearmExt', 'M28,180 C26,196 22,216 19,236 C20,242 23,248 26,252 C30,234 35,214 40,193 C37,186 33,182 28,180 Z'],
    ['gluteMed', 'M64,218 C71,213 80,213 88,217 C86,226 79,232 70,236 C66,231 64,225 64,218 Z'],
    ['glutes', 'M67,237 C76,230 87,226 99,228 L99,264 C91,274 78,276 67,270 C63,261 63,248 67,237 Z'],
    ['hamstrings', 'M64,276 C66,272 76,272 81,275 C81,293 81,311 79,329 C78,334 75,335 74,331 C72,313 68,293 64,276 Z ' +
      'M84,274 C89,271 95,271 98,273 C97,291 95,313 91,331 C89,335 85,335 84,330 C84,312 84,292 84,274 Z'],
    ['calves', 'M70,346 C75,341 83,343 85,351 L85,394 C80,398 75,396 73,390 C69,378 68,360 70,346 Z ' +
      'M87,351 C89,343 94,343 95,349 C97,364 96,380 92,396 C89,398 87,396 87,392 Z ' +
      'M73,395 C77,401 84,403 90,399 C88,409 86,417 84,423 L80,423 C78,415 75,405 73,395 Z'],
  ];
  const MIRROR = 'matrix(-1 0 0 1 200 0)';

  let uid = 0;
  /* the mannequin; opts.sel = selected muscle id, opts.done = Set of ids already picked.
     opts.groups = Set of picked major groups: then whole groups (Chest, Back, ...) are the tap targets
     (data-act="muscle"), small ones like the neck are drawn but not tappable, and opts.just glows once */
  const MAJOR = ['Chest', 'Back', 'Shoulders', 'Arms', 'Legs', 'Abs'];
  /* light from the top left, worked out per pixel: the flat shapes read as rounded, sculpted muscle */
  const clay = (id, blur, depth, shine) => `<filter id="${id}" filterUnits="userSpaceOnUse" x="-10" y="-10" width="220" height="490" color-interpolation-filters="sRGB">
      <feGaussianBlur in="SourceAlpha" stdDeviation="${blur}" result="h"/>
      <feDiffuseLighting in="h" surfaceScale="${depth}" diffuseConstant="1.28" lighting-color="#fff" result="d"><feDistantLight azimuth="225" elevation="37"/></feDiffuseLighting>
      <feSpecularLighting in="h" surfaceScale="${depth}" specularConstant="${shine}" specularExponent="26" lighting-color="#fff" result="s"><feDistantLight azimuth="225" elevation="50"/></feSpecularLighting>
      <feComposite in="s" in2="SourceAlpha" operator="in" result="s2"/>
      <feComposite in="SourceGraphic" in2="d" operator="arithmetic" k1="1" k2=".14" k3="0" k4="0" result="lit"/>
      <feComposite in="lit" in2="s2" operator="arithmetic" k1="0" k2="1" k3=".4" k4="0"/>
    </filter>`;
  function figure(view, opts) {
    const o = opts || {}, id = 'bf' + (++uid);
    const parts = view === 'back' ? BACK : FRONT;
    const byId = new Map();
    parts.forEach(([m, d]) => { if (!byId.has(m)) byId.set(m, []); byId.get(m).push(d); });
    const muscles = [...byId.entries()].map(([m, ds], i) => {
      const ps = ds.map((d) => `<path d="${d}"/><path d="${d}" transform="${MIRROR}"/>`).join('');
      if (o.groups) {
        const g = MUSCLES[m].group, tap = MAJOR.includes(g);
        const gc = ['m', 'grp', tap ? '' : 'off', o.groups.has(g) ? 'sel' : '', o.just === g ? 'just' : '', o.heat && o.heat[g] ? 'h-' + o.heat[g] : ''].filter(Boolean).join(' ');
        return `<g class="${gc}" ${tap ? `data-act="muscle" data-m="${g}"` : ''} style="--i:${i}">${ps}</g>`;
      }
      const cls = ['m', o.sel === m ? 'sel' : '', o.done && o.done.has(m) ? 'picked' : ''].filter(Boolean).join(' ');
      return `<g class="${cls}" data-m="${m}" style="--i:${i}" role="button" tabindex="0" aria-label="${MUSCLES[m].label}">${ps}</g>`;
    }).join('');
    return `<svg class="body-fig ${view}${o.groups ? ' groups' : ''}" ${o.groups ? 'aria-hidden="true" ' : ''}viewBox="0 0 200 460" xmlns="http://www.w3.org/2000/svg">
      <defs>
        ${clay(id + 'k', 6, 6, .2)}
        ${clay(id + 'f', 2.4, 3.6, .4)}
        <radialGradient id="${id}sh" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#000" stop-opacity=".55"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient>
      </defs>
      <ellipse class="floor" cx="100" cy="448" rx="62" ry="9" fill="url(#${id}sh)"/>
      <g class="skin" filter="url(#${id}k)"><path d="${SKIN}"/><path d="${SKIN}" transform="${MIRROR}"/></g>
      <g class="muscles" filter="url(#${id}f)">${muscles}</g>
    </svg>`;
  }
  /* centre of a muscle on the drawing (for zooming into it) */
  function centerOf(svg, m) {
    const g = svg.querySelector(`[data-m="${m}"]`); if (!g) return { x: 100, y: 230 };
    const b = g.getBBox(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
  }

  /* ---------- body types: one figure drawn from a few widths, so the three types can morph into each other ---------- */
  const TYPES = {
    ecto: {
      name: 'Ectomorph', short: 'Lean and long, finds it hard to gain',
      traits: ['Narrow shoulders and hips', 'Long, thin arms and legs', 'Fast metabolism, stays lean'],
      shape: { sh: 25, ch: 19, wa: 15, hp: 17, arm: 4.2, fore: 3.4, th: 7.5, calf: 4.6, neck: 5, belly: 0 },
      plan: { reps: '6–10', repLo: 6, repHi: 10, sets: '3–4', rest: '2–3 min', days: '3–4 days a week', cardio: 'Keep cardio light', food: 'Eat in a calorie surplus with plenty of protein' },
    },
    meso: {
      name: 'Mesomorph', short: 'Athletic, builds muscle easily',
      traits: ['Broad shoulders, narrow waist', 'Naturally muscular', 'Gains and loses weight easily'],
      shape: { sh: 33, ch: 26, wa: 18, hp: 20, arm: 6.4, fore: 4.8, th: 10.5, calf: 6.2, neck: 7, belly: 0 },
      plan: { reps: '8–12', repLo: 8, repHi: 12, sets: '3–4', rest: '60–90 s', days: '4–5 days a week', cardio: 'Two cardio sessions a week', food: 'Eat around maintenance, high protein' },
    },
    endo: {
      name: 'Endomorph', short: 'Solid build, gains strength easily',
      traits: ['Wider waist and hips', 'Thick arms and legs', 'Stores fat more easily'],
      shape: { sh: 31, ch: 27, wa: 27, hp: 27, arm: 7, fore: 5.2, th: 12.5, calf: 6.8, neck: 7.5, belly: 1 },
      plan: { reps: '10–15', repLo: 10, repHi: 15, sets: '3–4', rest: '45–60 s', days: '4–5 days a week', cardio: 'Three cardio sessions a week', food: 'A small calorie deficit with high protein' },
    },
  };
  const lerp = (a, b, t) => a + (b - a) * t;
  function mixShape(a, b, t) { const o = {}; Object.keys(a).forEach((k) => { o[k] = lerp(a[k], b[k], t); }); return o; }

  /* Catmull-Rom spline through points -> smooth path */
  function spline(pts, closed) {
    const n = pts.length, P = (i) => pts[closed ? (i + n) % n : Math.max(0, Math.min(n - 1, i))];
    let d = `M${pts[0][0].toFixed(1)},${pts[0][1].toFixed(1)}`;
    for (let i = 0; i < (closed ? n : n - 1); i++) {
      const p0 = P(i - 1), p1 = P(i), p2 = P(i + 1), p3 = P(i + 2);
      const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6], c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
      d += ` C${c1[0].toFixed(1)},${c1[1].toFixed(1)} ${c2[0].toFixed(1)},${c2[1].toFixed(1)} ${p2[0].toFixed(1)},${p2[1].toFixed(1)}`;
    }
    return d + (closed ? ' Z' : '');
  }
  /* a tapered limb from (x1,y1) radius r1 to (x2,y2) radius r2 */
  function limb(x1, y1, r1, x2, y2, r2) {
    const dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L, nx = -uy, ny = ux;
    const mid = 0.35, bx = x1 + dx * mid, by = y1 + dy * mid, br = lerp(r1, r2, mid) * 1.12; // a little belly on the muscle
    const pts = [[x1 + nx * r1, y1 + ny * r1], [bx + nx * br, by + ny * br], [x2 + nx * r2, y2 + ny * r2], [x2 + ux * r2 * 0.9, y2 + uy * r2 * 0.9],
      [x2 - nx * r2, y2 - ny * r2], [bx - nx * br, by - ny * br], [x1 - nx * r1, y1 - ny * r1], [x1 - ux * r1 * 0.9, y1 - uy * r1 * 0.9]];
    return spline(pts, true);
  }
  /* 120 x 300 figure for a body-type shape */
  function typeFigure(s, opts) {
    const o = opts || {}, c = 60, id = 'tf' + (++uid);
    const y = { neck: 38, sh: 52, arm: 66, ch: 78, wa: 120, hp: 142, crotch: 156, knee: 216, ankle: 282 };
    const L = (w) => c - w;
    // torso: shoulders -> chest -> waist -> hips, both sides
    const left = [[L(s.neck), y.neck - 2], [L(s.sh * 0.62), y.sh - 7], [L(s.sh), y.sh + 2], [L(s.ch + 1), y.ch], [L(s.wa + s.belly * 4), y.wa - 12], [L(s.wa), y.wa], [L(s.hp), y.hp], [L(s.hp - 3), y.crotch]];
    const right = left.slice().reverse().map(([x, yy]) => [2 * c - x, yy]);
    const torso = spline([...left, [c, y.crotch + 4], ...right, [c, y.neck - 4]], true);
    const shX = L(s.sh) + s.arm * 0.4, elbow = [shX - 5 - s.arm * 0.3, 112], wrist = [elbow[0] - 3, 156];
    const armL = limb(shX, y.sh + 6, s.arm + 1.5, elbow[0], elbow[1], s.arm * 0.72) + limb(elbow[0], elbow[1], s.fore, wrist[0], wrist[1], s.fore * 0.62);
    const hand = `<ellipse cx="${(wrist[0] - 1).toFixed(1)}" cy="${(wrist[1] + 8).toFixed(1)}" rx="${(s.fore * 0.75).toFixed(1)}" ry="7"/>`;
    const hipX = c - s.hp * 0.52, kneeX = c - 9 - s.th * 0.15, ankX = c - 10;
    const legL = limb(hipX, y.hp + 4, s.th + 1, kneeX, y.knee, s.th * 0.5) + limb(kneeX, y.knee, s.calf, ankX, y.ankle, s.calf * 0.5);
    const foot = `<ellipse cx="${(ankX - 2).toFixed(1)}" cy="${y.ankle + 6}" rx="7" ry="4"/>`;
    // a smooth shoulder cap (no ball joint): it melts into the arm because the whole body is lit as one shape
    const deltR = s.arm * 1.08 + 1;
    const delt = `<ellipse cx="${(L(s.sh) + 2.5).toFixed(1)}" cy="${y.sh + 6}" rx="${deltR.toFixed(1)}" ry="${(deltR * 1.25).toFixed(1)}"/>`;
    const mir = (inner) => `<g>${inner}</g><g transform="matrix(-1 0 0 1 ${2 * c} 0)">${inner}</g>`;
    // a plain dress-form mannequin: one smooth grey body, no muscle lines, lit from the top left
    return `<svg class="type-fig${o.cls ? " " + o.cls : ""}" viewBox="0 0 120 300" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <defs>${clay(id, 3.4, 6, .3)}
        <radialGradient id="${id}sh" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#000" stop-opacity=".5"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient></defs>
      <ellipse cx="${c}" cy="${y.ankle + 11}" rx="${(16 + s.hp * 0.5).toFixed(1)}" ry="5" fill="url(#${id}sh)"/>
      <g class="tf-body" filter="url(#${id})">
        <ellipse cx="${c}" cy="22" rx="11" ry="14"/>
        <rect x="${(c - s.neck).toFixed(1)}" y="30" width="${(s.neck * 2).toFixed(1)}" height="14" rx="3"/>
        ${mir(`<path d="${legL}"/>${foot}<path d="${armL}"/>${hand}${delt}`)}
        <path d="${torso}"/>
      </g>
    </svg>`;
  }

  /* everything in the starter list, for the app's unit and muscle guesses */
  function library() {
    const out = [];
    Object.keys(MUSCLES).forEach((m) => MUSCLES[m].ex.forEach(([name, unit]) => out.push({ name, unit, group: MUSCLES[m].group })));
    return out;
  }

  /* ---------- weekly plan: days a week, time per workout, gym experience and body type ---------- */
  const LEVELS = {
    beginner: { name: 'Beginner', years: '0–1 year', sets: '2–3', note: 'Learn each movement with a light weight first. Add weight once every set reaches the top of your rep range.' },
    intermediate: { name: 'Intermediate', years: '2–5 years', sets: '3–4', note: 'Add a little weight or one rep each week, and swap some exercises every 6–8 weeks.' },
    advanced: { name: 'Advanced', years: '5+ years', sets: '3–5', note: 'Push the main lifts hard and take a lighter week every 5–6 weeks.' },
  };
  // a day = the muscles it works, in the order exercises are picked (a muscle listed twice gets a second exercise)
  const DAYS = {
    full: { name: 'Full body', parts: ['quads', 'chest', 'lats', 'hamstrings', 'sideDelts', 'midBack', 'triceps', 'biceps', 'abs'] },
    fullA: { name: 'Full body A', parts: ['quads', 'chest', 'lats', 'sideDelts', 'biceps', 'abs', 'hamstrings'] },
    fullB: { name: 'Full body B', parts: ['hamstrings', 'upperChest', 'midBack', 'frontDelts', 'triceps', 'obliques', 'quads'] },
    upper: { name: 'Upper body', parts: ['chest', 'lats', 'frontDelts', 'midBack', 'sideDelts', 'biceps', 'triceps'] },
    lower: { name: 'Lower body', parts: ['quads', 'hamstrings', 'glutes', 'calves', 'abs', 'adductors', 'obliques'] },
    push: { name: 'Push', parts: ['chest', 'frontDelts', 'upperChest', 'sideDelts', 'triceps', 'chest', 'triceps'] },
    pull: { name: 'Pull', parts: ['lats', 'midBack', 'rearDelts', 'biceps', 'lats', 'traps', 'biceps'] },
    legs: { name: 'Legs', parts: ['quads', 'hamstrings', 'glutes', 'calves', 'quads', 'abs', 'adductors'] },
    chest: { name: 'Chest & triceps', parts: ['chest', 'upperChest', 'triceps', 'chest', 'triceps', 'serratus', 'upperChest'] },
    back: { name: 'Back & biceps', parts: ['lats', 'midBack', 'biceps', 'erectors', 'lats', 'biceps', 'teres'] },
    shoulders: { name: 'Shoulders & abs', parts: ['frontDelts', 'sideDelts', 'rearDelts', 'traps', 'abs', 'sideDelts', 'obliques'] },
    arms: { name: 'Arms', parts: ['biceps', 'triceps', 'forearmFlex', 'biceps', 'triceps', 'forearmExt', 'abs'] },
    active: { name: 'Cardio & core', parts: ['abs', 'obliques', 'abs'], cardio: true },
  };
  /* the split for each number of days, as the usual advice has it (e.g. the ACSM position stand on progression models in
     resistance training): few days, whole-body workouts; more days, the body is split so each part gets its own day.
     1 full body, 2 upper / lower, 3 full body (beginners) or push / pull / legs, 4 upper / lower twice (advanced: one
     body part a day), 5 a mix, 6 push / pull / legs twice, 7 the same with a light day */
  const SPLITS = {
    1: { all: ['full'] },
    2: { all: ['upper', 'lower'] },
    3: { beginner: ['fullA', 'fullB', 'fullA'], other: ['push', 'pull', 'legs'] },
    4: { advanced: ['chest', 'back', 'legs', 'shoulders'], other: ['upper', 'lower', 'upper', 'lower'] },
    5: { beginner: ['upper', 'lower', 'push', 'pull', 'legs'], intermediate: ['push', 'pull', 'legs', 'upper', 'lower'], advanced: ['chest', 'back', 'legs', 'shoulders', 'arms'] },
    6: { all: ['push', 'pull', 'legs', 'push', 'pull', 'legs'] },
    7: { all: ['push', 'pull', 'legs', 'push', 'pull', 'legs', 'active'] },
  };
  const TIMES = [[30, '30 min'], [45, '45 min'], [60, '1 hour'], [90, '1½ hours'], [120, '2 hours']];
  const PER_SESSION = { 30: 3, 45: 4, 60: 5, 90: 6, 120: 7 }; // exercises that fit in the time, with rests
  function pickExercises(parts, n, skip) {
    const ptr = {}, out = [], seen = new Set();
    if (skip) parts.forEach((m) => { ptr[m] = Math.min(skip, MUSCLES[m].ex.length - 1); }); // the second Push day of a week gets different exercises
    for (let pass = 0; out.length < n && pass < 4; pass++) {
      for (const m of parts) {
        if (out.length >= n) break;
        const list = MUSCLES[m].ex; let j = ptr[m] || 0;
        while (j < list.length && seen.has(list[j][0])) j++;
        if (j < list.length) { out.push(list[j][0]); seen.add(list[j][0]); ptr[m] = j + 1; }
      }
    }
    return out;
  }
  /* p = profile: { days, minutes, level, type } -> the week, or null until those are answered */
  function buildPlan(p) {
    if (!p || !p.days || !p.minutes || !LEVELS[p.level]) return null;
    const sp = SPLITS[p.days] || SPLITS[3];
    const keys = sp[p.level] || sp.other || sp.all;
    const lv = LEVELS[p.level], ty = TYPES[p.type] || TYPES.meso, per = PER_SESSION[p.minutes] || 5;
    const days = keys.map((k, i) => {
      const d = DAYS[k], again = keys.slice(0, i).includes(k) && !/^full/.test(k);
      return { n: i + 1, key: k, name: d.name, cardio: !!d.cardio, groups: [...new Set(d.parts.map((m) => MUSCLES[m].group))], exercises: pickExercises(d.parts, d.cardio ? 3 : per, again ? 1 : 0) };
    });
    const notes = [lv.note];
    if (p.days === 1) notes.push('One workout a week trains every muscle once. A second day, even a short one, adds a lot more.');
    if (p.days === 2) notes.push('Leave at least a day between upper and lower, and do both every week.');
    if (p.days >= 7) notes.push('Day 7 is light on purpose: muscles grow while you rest.');
    if (p.minutes <= 30) notes.push('Short on time: keep rests at the low end and get straight to your working sets.');
    if (p.minutes >= 120) notes.push('With two hours, do the hardest exercises first while you are fresh.');
    return { days, per, sets: lv.sets, reps: ty.plan.reps, rest: ty.plan.rest, cardio: ty.plan.cardio, food: ty.plan.food, level: lv, type: ty, notes };
  }

  // which muscles each side of the mannequin shows
  const VIEWS = { front: [...new Set(FRONT.map(([m]) => m))], back: [...new Set(BACK.map(([m]) => m))] };

  /* ---------- how-to demos: which exercise names have one (form3d.js draws it), what it works, and the form cues ----------
     The first pattern that fits a name wins; a name that fits none simply has no demo. */
  const FORMS = [
    ['incline', 'Incline press', (n) => /incline/.test(n) && /press/.test(n), 'Upper chest, front shoulders, triceps',
      ['Set the bench to about 30 to 45 degrees.', 'Shoulder blades back and down, feet flat on the floor.', 'Lower the bar to the upper chest, just under the collarbones.', 'Press straight up over the shoulders.']],
    ['bench', 'Bench press', (n) => /bench press|chest press|floor press/.test(n) && !/incline|decline/.test(n), 'Chest, triceps, front shoulders',
      ['Lie with your eyes under the bar, feet flat on the floor.', 'Squeeze the shoulder blades together and keep them down.', 'Lower the bar to the middle of the chest, elbows about 45 degrees from your body.', 'Press up and slightly back, over the shoulders.']],
    ['rdl', 'Romanian deadlift', (n) => /romanian|\brdl\b|stiff.?leg/.test(n), 'Hamstrings, glutes, lower back',
      ['Stand tall with the bar at your thighs, knees soft.', 'Push the hips back and slide the bar down your legs.', 'Keep the back flat; stop when the hamstrings are stretched.', 'Squeeze the glutes to stand up.']],
    ['deadlift', 'Deadlift', (n) => /deadlift/.test(n) && !/single|one.?leg/.test(n), 'Glutes, hamstrings, back, grip',
      ['Bar over the middle of your foot, shins close to it.', 'Grip just outside the legs, chest up, back flat.', 'Push the floor away; keep the bar against your legs.', 'Finish by squeezing the glutes. Do not lean back.']],
    ['squat', 'Squat', (n) => /squat/.test(n) && !/split|bulgarian|hack|pistol|jump|sissy/.test(n), 'Quads, glutes, hamstrings, core',
      ['Feet about shoulder width, toes turned out a little.', 'Brace your core, then sit the hips back and down.', 'Knees follow your toes; keep the chest up.', 'Go down to at least thighs level, then drive up through the whole foot.']],
    ['press', 'Shoulder press', (n) => /shoulder press|military press|overhead press|\bohp\b|arnold press|push press/.test(n), 'Shoulders, triceps',
      ['Start with the weights at ear height, palms forward.', 'Brace your core; do not arch the lower back.', 'Press up until the arms are straight, the weights close together.', 'Lower slowly back to ear height.']],
    ['lateral', 'Lateral raise', (n) => /lateral raise|side raise|lateral raises/.test(n), 'Side shoulders',
      ['Stand tall with a slight bend in the elbows.', 'Lift out to the sides, leading with the elbows.', 'Stop at shoulder height and keep the shoulders down.', 'Lower slowly, under control.']],
    ['front', 'Front raise', (n) => /front raise/.test(n), 'Front shoulders',
      ['Hold the weights in front of the thighs, palms down.', 'Lift straight ahead to shoulder height.', 'Keep the body still; no swinging.', 'Lower slowly.']],
    ['curl', 'Biceps curl', (n) => /curl/.test(n) && !/leg curl|hamstring|wrist|nordic|lying curl|seated curl/.test(n), 'Biceps, forearms',
      ['Keep the elbows pinned to your sides.', 'Curl the weight up, palms turning to face you.', 'Squeeze at the top; the shoulders stay still.', 'Lower all the way down, slowly.']],
    ['row', 'Bent-over row', (n) => /bent.?over|barbell row|pendlay|t.?bar row|dumbbell row|one.?arm.*row/.test(n), 'Back, rear shoulders, biceps',
      ['Hinge forward with a flat back, knees soft.', 'Let the bar hang under your shoulders.', 'Pull it to your lower ribs, elbows close to the body.', 'Squeeze the shoulder blades, then lower with control.']],
    ['shrug', 'Shrug', (n) => /shrug/.test(n), 'Upper traps',
      ['Stand tall with the weights at your sides.', 'Lift the shoulders straight up towards the ears.', 'Hold for a second at the top.', 'Lower slowly; do not roll the shoulders.']],
    ['pushup', 'Push-up', (n) => /push.?ups?\b|press.?ups?\b/.test(n), 'Chest, triceps, shoulders, core',
      ['Hands a little wider than the shoulders.', 'Keep a straight line from head to heels.', 'Lower until the chest is near the floor, elbows about 45 degrees out.', 'Push the floor away until the arms are straight.']],
    ['pullup', 'Pull-up', (n) => /pull.?ups?\b|chin.?ups?\b/.test(n), 'Lats, upper back, biceps',
      ['Hang with the hands a little wider than the shoulders.', 'Pull the shoulder blades down, then pull your chest to the bar.', 'Get your chin over the bar.', 'Lower all the way down with control.']],
  ];
  function formOf(name) {
    const n = String(name || '').toLowerCase();
    const f = FORMS.find((x) => x[2](n));
    return f ? { key: f[0], title: f[1], works: f[3], cues: f[4] } : null;
  }

  window.Body = { MUSCLES, MAJOR, VIEWS, figure, centerOf, TYPES, typeFigure, mixShape, library, LEVELS, TIMES, buildPlan, formOf };
})();

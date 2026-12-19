// node tools/build-body.mjs <makehuman-data-dir>
// Builds models/body.bin: the 3D body used by the recovery map, the welcome figure and the body-type step,
// and models/skin.bin: its bones, so the launch animation (launch3d.js) can move it.
//
// Source: the MakeHuman base mesh, its shape targets and its default skeleton weights, all released
// as CC0 (public domain) by the MakeHuman project, https://github.com/makehumancommunity/makehuman :
//   makehuman/data/3dobjs/base.obj, makehuman/data/rigs/default_weights.mhw,
//   makehuman/data/targets/{macrodetails,macrodetails/proportions,torso,armslegs}/<name>.target
// The data dir needs base.obj, default_weights.mhw and targets/<name>.target for every name used below.
// The mesh comes standing with its arms stretched out; here it is put in a relaxed pose (POSE) with the skeleton.
//
// Output (little endian):
//   'LSB3', u32 vertexCount, u32 indexCount, u32 shapeCount, f32 scale, f32 0
//   shapeCount x (vertexCount x 3 x i16)  positions, quantised: value = i16 * scale (feet at y = 0)
//   indexCount x u16                      triangles
//   vertexCount x u8                      what a tap picks: muscle group (see GROUPS), 255 = nothing
//   vertexCount x u8                      paint: 0 skin, 1 shorts, 2 eye
//   vertexCount x 4 x i8                  limb map for the muscle shading: segment, t, cos, sin (see below)
//   vertexCount x u8                      definition weight 0..255 (0 near the edges of a map, so shading never shows a seam)
//   vertexCount x 2 x i16                 torso map: x, y of the muscular shape before posing (same scale), so the lines stick to the skin on every shape
//   vertexCount x 6 x u8                  how much each muscle group covers this point (soft, so the borders are smooth curves)
//   u32 length + JSON                     landmarks of the muscular shape before posing (heights, widths)
// models/skin.bin, the same points in the same order (its triangles and maps are the ones in body.bin):
//   'LSK1', u32 vertexCount, u32 boneCount, u32 0, f32 scale, f32 0
//   vertexCount x 3 x i16                 the muscular shape as built, arms stretched out (the pose the bones start in)
//   vertexCount x 4 x u8                  the four bones that move each point (index into bones)
//   vertexCount x 4 x u8                  how much each of them moves it, 0..255
//   u32 length + JSON                     { bones: [{ name, parent, at: [x, y, z] }], left: 1 or -1, the side of +x }
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const src = process.argv[2];
if (!src) { console.error('usage: node tools/build-body.mjs <makehuman-data-dir>'); process.exit(1); }
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const rd = (f) => fs.readFileSync(path.join(src, f), 'utf8');

export const GROUPS = ['Chest', 'Back', 'Shoulders', 'Arms', 'Legs', 'Abs'];
// shapes on top of the base mesh, a young male with MakeHuman's default even mix of ethnicities
const ETHNIC = { 'african-male-young': 1 / 3, 'asian-male-young': 1 / 3, 'caucasian-male-young': 1 / 3 };
const LIMBS = (w) => Object.fromEntries(['upperarm-muscle', 'lowerarm-muscle', 'upperarm-shoulder-muscle', 'upperleg-muscle', 'lowerleg-muscle']
  .flatMap((m) => [[`l-${m}-incr`, w], [`r-${m}-incr`, w]]));
const SHAPES = [
  // the muscle picker: lean and athletic (muscular, very little fat), ideal proportions
  ['muscular', Object.assign({ 'universal-male-young-maxmuscle-minweight': 1, 'male-young-maxmuscle-minweight-idealproportions': 1,
    'torso-vshape-incr': 0.35, 'torso-muscle-pectoral-incr': 0.35, 'torso-muscle-dorsi-incr': 0.35 }, LIMBS(0.35))],
  ['ecto', { 'universal-male-young-averagemuscle-minweight': 0.9, 'universal-male-young-minmuscle-minweight': 0.35, 'male-young-averagemuscle-minweight-idealproportions': 0.4 }],
  ['meso', Object.assign({ 'universal-male-young-maxmuscle-averageweight': 0.9, 'male-young-maxmuscle-averageweight-idealproportions': 0.8,
    'torso-vshape-incr': 0.35, 'torso-muscle-pectoral-incr': 0.3 }, LIMBS(0.3))],
  ['endo', { 'universal-male-young-averagemuscle-maxweight': 0.9, 'universal-male-young-minmuscle-maxweight': 0.25, 'male-young-averagemuscle-maxweight-idealproportions': 0.4 }],
];

/* ---------------- base mesh ---------------- */
const V = []; const facesBy = {}; const groupVerts = {}; let g = '';
for (const l of rd('base.obj').split(/\r?\n/)) {
  if (l.startsWith('v ')) { const p = l.split(/\s+/); V.push([+p[1], +p[2], +p[3]]); }
  else if (l.startsWith('g ')) g = l.slice(2).trim();
  else if (l.startsWith('f ')) {
    const f = l.slice(2).trim().split(/\s+/).map((t) => parseInt(t, 10) - 1);
    (facesBy[g] = facesBy[g] || []).push(f);
    const s = (groupVerts[g] = groupVerts[g] || new Set()); f.forEach((i) => s.add(i));
  }
}
// shorts: MakeHuman's fitted tights helper, with a little too much at both ends; body3d.js cuts the clean edges
const SHORTS_TOP = 1.75, SHORTS_BOTTOM = -3.0;
facesBy.shorts = (facesBy['helper-tights'] || []).filter((f) => {
  const cy = f.reduce((a, i) => a + V[i][1], 0) / f.length, cx = f.reduce((a, i) => a + Math.abs(V[i][0]), 0) / f.length;
  return cy < SHORTS_TOP && cy > SHORTS_BOTTOM && cx < 2.35;
});
const KEEP = [['body', 0], ['helper-l-eye', 2], ['helper-r-eye', 2], ['shorts', 1]];
const remap = new Map(), keepIdx = [], paint = [], tris = [];
KEEP.forEach(([grp, pt]) => (facesBy[grp] || []).forEach((f) => {
  const ids = f.map((i) => { if (!remap.has(i)) { remap.set(i, keepIdx.length); keepIdx.push(i); paint.push(pt); } return remap.get(i); });
  for (let k = 1; k + 1 < ids.length; k++) tris.push(ids[0], ids[k], ids[k + 1]);
}));
const n = keepIdx.length;

/* ---------------- shapes (applied to every vertex, so the joint helpers move too) ---------------- */
const targetCache = new Map();
function target(name) {
  if (!targetCache.has(name)) {
    const d = [];
    for (const l of rd(`targets/${name}.target`).split(/\r?\n/)) {
      if (!l || l.startsWith('#')) continue;
      const p = l.trim().split(/\s+/); d.push([+p[0], +p[1], +p[2], +p[3]]);
    }
    targetCache.set(name, d);
  }
  return targetCache.get(name);
}
function fullShape(mix) {
  const all = Object.assign({}, ETHNIC, mix), out = V.map((p) => p.slice());
  Object.entries(all).forEach(([name, w]) => target(name).forEach(([vi, x, y, z]) => { out[vi][0] += x * w; out[vi][1] += y * w; out[vi][2] += z * w; }));
  return out;
}
const full = SHAPES.map(([, mix]) => fullShape(mix));
const shapes = full.map((F) => keepIdx.map((i) => F[i].slice()));
const joint = (F, name) => { const s = groupVerts['joint-' + name]; const c = [0, 0, 0]; s.forEach((i) => { for (let k = 0; k < 3; k++) c[k] += F[i][k]; }); return c.map((v) => v / s.size); };

function normalsOf(S) {
  const out = S.map(() => [0, 0, 0]);
  for (let t = 0; t < tris.length; t += 3) {
    const [a, b, c] = [S[tris[t]], S[tris[t + 1]], S[tris[t + 2]]];
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const nn = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    [tris[t], tris[t + 1], tris[t + 2]].forEach((i) => { for (let k = 0; k < 3; k++) out[i][k] += nn[k]; });
  }
  return out.map((m) => { const l = Math.hypot(m[0], m[1], m[2]) || 1; return [m[0] / l, m[1] / l, m[2] / l]; });
}

/* the shorts ride on the skin: some muscle targets move the skin but not the garment helper,
   so each shorts point follows its nearest skin point, sitting a hair above it */
{
  const skin = []; for (let j = 0; j < n; j++) if (paint[j] === 0) skin.push(j);
  const anchor = [];
  for (let j = 0; j < n; j++) {
    if (paint[j] !== 1) continue;
    const p = V[keepIdx[j]]; let bi = -1, bd = 1e9;
    for (const s of skin) { const q = V[keepIdx[s]], d = (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2; if (d < bd) { bd = d; bi = s; } }
    anchor.push([j, bi, [p[0] - V[keepIdx[bi]][0], p[1] - V[keepIdx[bi]][1], p[2] - V[keepIdx[bi]][2]]]);
  }
  shapes.forEach((S) => {
    const NS = normalsOf(S);
    anchor.forEach(([j, b, off]) => {
      const nb = NS[b], along = off[0] * nb[0] + off[1] * nb[1] + off[2] * nb[2], lift = Math.max(0.045, along);
      for (let k = 0; k < 3; k++) S[j][k] = S[b][k] + (off[k] - along * nb[k]) + lift * nb[k];
    });
  });
}

/* ---------------- muscle groups from the skeleton weights ---------------- */
const P = shapes[0], N = normalsOf(P), F0 = full[0];
const W = JSON.parse(rd('default_weights.mhw')).weights;
const best = new Array(n).fill(null).map(() => ({ bone: '', w: 0 }));
Object.entries(W).forEach(([bone, list]) => list.forEach(([vi, w]) => { const j = remap.get(vi); if (j != null && w > best[j].w) best[j] = { bone, w }; }));
const boneKind = (b) => {
  if (/^breast/.test(b)) return 'pec';
  if (/^(shoulder01|clavicle)/.test(b)) return 'shoulder';
  if (/^upperarm0[12]/.test(b)) return 'upperarm';
  if (/^lowerarm0[12]/.test(b)) return 'forearm';
  if (/^(wrist|metacarpal|finger)/.test(b)) return 'hand';
  if (/^upperleg0[12]/.test(b)) return 'thigh';
  if (/^lowerleg0[12]/.test(b)) return 'shin';
  if (/^(foot|toe)/.test(b)) return 'foot';
  if (/^pelvis/.test(b)) return 'hip';
  if (/^spine0[1-5]/.test(b)) return 'torso';
  return 'head';
};
const kinds = best.map((b) => boneKind(b.bone));
const pecIdx = [...Array(n).keys()].filter((i) => kinds[i] === 'pec' && paint[i] === 0);
const pecLow = Math.min(...pecIdx.map((i) => P[i][1])), pecHigh = Math.max(...pecIdx.map((i) => P[i][1]));
const group = new Uint8Array(n).fill(255);
for (let i = 0; i < n; i++) {
  if (paint[i] === 2) continue;
  if (paint[i] === 1) { group[i] = 4; continue; } // shorts: hips and glutes are legs
  const k = kinds[i], p = P[i], front = N[i][2] > 0;
  if (k === 'forearm' || k === 'hand') group[i] = 3;
  else if (k === 'upperarm') group[i] = /^upperarm01/.test(best[i].bone) && p[1] > pecHigh - 0.55 ? 2 : 3; // the deltoid caps the upper arm
  else if (k === 'shoulder') group[i] = 2;
  else if (k === 'thigh' || k === 'shin' || k === 'foot' || k === 'hip') group[i] = 4;
  else if (k === 'pec') group[i] = front ? 0 : 1;
  else if (k === 'torso') group[i] = front ? (p[1] >= pecLow - 0.05 ? 0 : 5) : 1;
}

/* ---------------- limb maps for the definition shading ----------------
   every arm and leg point gets: which segment (1 upper arm, 2 forearm, 3 thigh, 4 shin, 0 = torso map),
   t = how far along the bone (0 at the upper joint, 1 at the lower), and the angle around the bone
   (0 = front, +90deg = outer side, 180deg = back, -90deg = inner side), mirrored so both sides read the same. */
const J = (name) => joint(F0, name);
const sideOf = (x) => (x >= 0 ? 'l' : 'r');
const lSign = Math.sign(J('l-shoulder')[0]) || 1; // which way the model's left points
const SEG = {
  upperarm: [1, (s) => [J(`${s}-shoulder`), J(`${s}-elbow`)]],
  forearm: [2, (s) => [J(`${s}-elbow`), J(`${s}-hand`)]],
  thigh: [3, (s) => [J(`${s}-upper-leg`), J(`${s}-knee`)]],
  shin: [4, (s) => [J(`${s}-knee`), J(`${s}-ankle`)]],
};
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const limb = new Int8Array(n * 4); // seg, t*100, cos*127, sin*127
const segOf = new Uint8Array(n);
for (let i = 0; i < n; i++) {
  if (paint[i] !== 0) continue;
  const def = SEG[kinds[i]]; if (!def) continue;
  const p = P[i], sideName = Math.sign(p[0]) === lSign ? 'l' : 'r';
  const [a, b] = def[1](sideName), axis = sub(b, a), len = Math.hypot(...axis), ax = norm(axis);
  const rel = sub(p, a), t = dot(rel, ax) / len;
  const r = sub(rel, ax.map((v) => v * dot(rel, ax)));
  const fwd = norm(sub([0, 0, 1], ax.map((v) => v * ax[2])));
  let lat = norm(cross(ax, fwd)); const outward = [Math.sign(p[0]) || 1, 0, 0];
  if (dot(lat, outward) < 0) lat = lat.map((v) => -v);
  const ang = Math.atan2(dot(r, lat), dot(r, fwd));
  segOf[i] = def[0];
  limb[i * 4] = def[0]; limb[i * 4 + 1] = Math.max(-127, Math.min(127, Math.round(t * 100)));
  limb[i * 4 + 2] = Math.round(Math.cos(ang) * 127); limb[i * 4 + 3] = Math.round(Math.sin(ang) * 127);
}
// definition weight: 1 inside a map, fading to 0 where it meets another map, the shorts, the head, hands or feet
const chart = new Int16Array(n);
for (let i = 0; i < n; i++) {
  if (paint[i] !== 0 || ['head', 'hand', 'foot'].includes(kinds[i])) chart[i] = -1;
  else chart[i] = segOf[i];
}
const nbrs = Array.from({ length: n }, () => new Set());
for (let t = 0; t < tris.length; t += 3) { const [a, b, c] = [tris[t], tris[t + 1], tris[t + 2]]; nbrs[a].add(b).add(c); nbrs[b].add(a).add(c); nbrs[c].add(a).add(b); }
let ring = new Float32Array(n).fill(1);
for (let i = 0; i < n; i++) if (chart[i] < 0) ring[i] = 0;
for (let i = 0; i < n; i++) if (chart[i] >= 0) for (const j of nbrs[i]) if (chart[j] !== chart[i]) { ring[i] = 0; break; }
for (let pass = 0; pass < 3; pass++) { // soften: three rings of fade, then smoothed (the border itself stays at 0)
  const next = ring.slice();
  for (let i = 0; i < n; i++) if (ring[i] > 0) { let m = 1; for (const j of nbrs[i]) m = Math.min(m, ring[j] + 0.36); next[i] = Math.min(ring[i], m); }
  ring = next;
}
for (let pass = 0; pass < 2; pass++) ring = ring.map((v, i) => { if (!v) return 0; let t = v, c = 1; for (const j of nbrs[i]) { t += ring[j]; c++; } return t / c; });
const defW = new Uint8Array(n); for (let i = 0; i < n; i++) defW[i] = Math.round(Math.max(0, Math.min(1, ring[i])) * 255);

/* ---------------- landmarks of the muscular shape (torso map: object x, y) ---------------- */
const torsoFront = [...Array(n).keys()].filter((i) => chart[i] === 0 && N[i][2] > 0.5 && paint[i] === 0);
const mid = torsoFront.filter((i) => Math.abs(P[i][0]) < 0.12);
const shortsTop = Math.max(...[...Array(n).keys()].filter((i) => paint[i] === 1 && N[i][2] > 0.3).map((i) => P[i][1]));
// navel: the deepest point along the front midline between the chest and the shorts
const navelCand = mid.filter((i) => P[i][1] < pecLow - 0.6 && P[i][1] > shortsTop + 0.2);
const navel = navelCand.reduce((m, i) => (P[i][2] < P[m][2] ? i : m), navelCand[0]);
const widthAt = (y, band = 0.12) => Math.max(...[...Array(n).keys()].filter((i) => chart[i] === 0 && Math.abs(P[i][1] - y) < band && ['torso', 'pec', 'hip'].includes(kinds[i])).map((i) => Math.abs(P[i][0])));
const L = {
  pecLow, pecHigh,
  pecOuter: Math.max(...pecIdx.map((i) => Math.abs(P[i][0]))),
  navelY: P[navel][1], shortsTop,
  neckY: J('neck')[1], clavY: J('l-clavicle')[1], shoulderY: J('l-shoulder')[1], shoulderX: Math.abs(J('l-shoulder')[0]),
  scapY: J('l-scapula')[1], scapX: Math.abs(J('l-scapula')[0]),
  spine: [1, 2, 3, 4].map((k) => J(`spine-${k}`)[1]), pelvisY: J('pelvis')[1],
  waistW: widthAt(P[navel][1]), chestW: widthAt(pecLow + 0.2), hipW: widthAt(shortsTop - 0.2),
  // where the shorts can be cut all the way round: under the lowest point of their upper edge, above the highest of the lower one
  ...(() => {
    const top = new Array(24).fill(-1e9), low = new Array(24).fill(1e9), cx = { '-1': 0, 1: 0 };
    for (let i = 0; i < n; i++) if (paint[i] === 1) { const a = Math.floor(((Math.atan2(P[i][2], P[i][0]) / Math.PI + 1) / 2) * 23.99); top[a] = Math.max(top[a], P[i][1]); }
    for (const q of [-1, 1]) { const leg = [...Array(n).keys()].filter((i) => paint[i] === 1 && Math.sign(P[i][0]) === q && P[i][1] < -1.2); cx[q] = leg.reduce((m, i) => m + P[i][0], 0) / leg.length; const cz = leg.reduce((m, i) => m + P[i][2], 0) / leg.length; leg.forEach((i) => { const a = Math.floor(((Math.atan2(P[i][2] - cz, P[i][0] - cx[q]) / Math.PI + 1) / 2) * 11.99) + (q > 0 ? 12 : 0); low[a] = Math.min(low[a], P[i][1]); }); }
    return { waist: Math.min(...top), hem: Math.max(...low) };
  })(),
  segLen: Object.fromEntries(Object.entries(SEG).map(([k, [id, f]]) => { const [a, b] = f('l'); return [id, Math.hypot(...sub(b, a))]; })),
};

/* ---------------- soft muscle groups: how much each group covers a point ----------------
   Only real muscle is coloured: hands, feet, knees, elbows, neck and head stay plain. The labels are then smoothed over
   the skin, so the shader can draw the border between two groups as a clean curve. */
const ramp = (v, w) => Math.max(0, Math.min(1, 0.5 + v / (2 * w))); // 0 on one side of a border, 1 on the other
const along = (x, y, [x0, y0], [x1, y1]) => { const l = Math.hypot(x1 - x0, y1 - y0); return ((x - x0) * (y1 - y0) - (y - y0) * (x1 - x0)) / l; }; // signed distance from a line
const clav = J('l-clavicle')[1], neckJ = J('neck')[1], shX = Math.abs(J('l-shoulder')[0]);
let soft = Array.from({ length: n }, (_, i) => {
  const a = [0, 0, 0, 0, 0, 0], k = kinds[i], p = P[i], x = Math.abs(p[0]), y = p[1], nz = N[i][2], t = limb[i * 4 + 1] / 100, th = Math.atan2(limb[i * 4 + 3], limb[i * 4 + 2]);
  if (paint[i] === 2) return a;
  if (paint[i] === 1) { a[4] = 1; return a; }
  if (k === 'forearm') { a[3] = ramp(t - 0.05, 0.05) * ramp(0.88 - t, 0.05); return a; }
  if (k === 'thigh' || k === 'hip') { a[4] = k === 'hip' ? 1 : ramp(0.94 - t, 0.03); return a; }
  if (k === 'shin') { a[4] = ramp(t - 0.045, 0.03) * ramp(0.83 - t, 0.05); return a; }
  if (k === 'hand' || k === 'foot') return a;
  if (k === 'upperarm') { // the deltoid: a cap that ends in a V on the outer side
    const d = ramp(0.44 - 0.27 * Math.abs(th - Math.PI / 2) / (Math.PI / 2) - t, 0.05); a[2] = d; a[3] = (1 - d) * ramp(0.95 - t, 0.04);
    if (t > 0.2) return a;
  }
  // torso, shoulders and the foot of the neck: front and back, then the borders of each side
  const up = k === 'head' ? ramp(neckJ - 0.28 - y, 0.12) : 1;
  const front = ramp(nz + 0.12 + 0.3 * Math.max(0, 1 - Math.abs(y - (pecLow - 1.3)) / 1.3), 0.35);
  const neckF = ramp(clav + 0.02 + 0.10 * x - y, 0.10);                                              // collarbone
  const capF = ramp(along(x, y, [shX - 0.42, pecLow + 0.35], [shX - 0.80, clav + 0.15]), 0.16);      // chest | front shoulder
  const capB = ramp(along(x, y, [shX - 0.28, pecLow + 0.45], [shX - 0.62, clav + 0.10]), 0.16);      // back | rear shoulder
  const trap = ramp(y - (clav - 0.10 + 0.04 * x), 0.14);                                             // back | upper traps
  const ab = ramp(pecLow - 0.05 + 0.30 * Math.max(0, x - 0.85) - y, 0.07);                           // chest | abs
  const chestW = (1 - ab) * (1 - capF) * neckF, absW = ab * (1 - capF);
  const b = [front * chestW, (1 - front) * (1 - trap) * (1 - capB), front * capF * ramp(clav + 0.45 - y, 0.12) + (1 - front) * Math.max(trap, capB) * ramp(neckJ - 0.15 - y, 0.12), 0, 0, front * absW].map((v) => v * up);
  if (k !== 'upperarm') return b;
  const m = ramp(0.1 - t, 0.1); return a.map((v, q) => v * (1 - m) + b[q] * m); // the top of the arm joins the two descriptions
});
for (let pass = 0; pass < 3; pass++) soft = soft.map((a, i) => { if (paint[i] !== 0) return a; const m = a.slice(); let c = 1; for (const j of nbrs[i]) { for (let q = 0; q < 6; q++) m[q] += soft[j][q]; c++; } return m.map((v) => v / c); });

/* ---------------- skeleton: MakeHuman's bones, joined into the ones a pose needs ---------------- */
const HEAD = { hips: 'pelvis', belly: 'spine-3', chest: 'spine-2', neck: 'neck', head: 'head' };
const PARENT = { hips: null, belly: 'hips', chest: 'belly', neck: 'chest', head: 'neck' };
const ORDER = ['hips', 'belly', 'chest', 'neck', 'head'];
for (const c of ['l', 'r']) {
  const add = (name, jointName, parent) => { const b = `${name}.${c}`; HEAD[b] = `${c}-${jointName}`; PARENT[b] = parent.includes('.') || !parent.endsWith('*') ? parent : parent.slice(0, -1) + '.' + c; ORDER.push(b); };
  add('clav', 'clavicle', 'chest'); add('uarm', 'shoulder', 'clav*'); add('farm', 'elbow', 'uarm*'); add('fore', 'fore', 'farm*'); add('hand', 'hand', 'fore*');
  for (let f = 1; f <= 5; f++) for (let k = 1; k <= 3; k++) add(`f${f}${k}`, `finger-${f}-${k}`, k === 1 ? 'hand*' : `f${f}${k - 1}*`);
  add('thigh', 'upper-leg', 'hips'); add('shin', 'knee', 'thigh*'); add('foot', 'ankle', 'shin*');
}
const boneOf = (b) => {
  const c = /\.L$/.test(b) ? 'l' : 'r', m = b.replace(/\.[LR]$/, '');
  if (/^(root|spine05|pelvis)/.test(m)) return 'hips';
  if (/^spine0[34]/.test(m)) return 'belly';
  if (/^(spine0[12]|breast)/.test(m)) return 'chest';
  if (/^neck/.test(m)) return 'neck';
  if (/^(clavicle|shoulder01)/.test(m)) return 'clav.' + c;
  if (/^upperarm/.test(m)) return 'uarm.' + c;
  if (/^lowerarm01/.test(m)) return 'farm.' + c;
  if (/^lowerarm02/.test(m)) return 'fore.' + c;
  if (/^(wrist|metacarpal)/.test(m)) return 'hand.' + c;
  const f = m.match(/^finger(\d)-(\d)/); if (f) return `f${f[1]}${f[2]}.${c}`;
  if (/^upperleg/.test(m)) return 'thigh.' + c;
  if (/^lowerleg/.test(m)) return 'shin.' + c;
  if (/^(foot|toe)/.test(m)) return 'foot.' + c;
  return 'head';
};
const skinW = Array.from({ length: n }, () => ({}));
Object.entries(W).forEach(([bone, list]) => { const b = boneOf(bone); list.forEach(([vi, w]) => { const j = remap.get(vi); if (j != null) skinW[j][b] = (skinW[j][b] || 0) + w; }); });
skinW.forEach((m) => { const t = Object.values(m).reduce((a, b) => a + b, 0) || 1; Object.keys(m).forEach((k) => { m[k] /= t; }); });

const jointAt = (F, name) => (/-fore$/.test(name) ? (() => { const a = joint(F, name[0] + '-elbow'), b = joint(F, name[0] + '-hand'); return a.map((v, k) => (v + b[k]) / 2); })() : joint(F, name));

/* a pose: where each limb points (x = away from the body, y = up, z = to the viewer), which way the palm faces, how far the
   fingers close (degrees), and how far the toes turn out. Children follow their parent; both sides mirror each other. */
const mul = (A, B) => A.map((r) => [0, 1, 2].map((k) => r[0] * B[0][k] + r[1] * B[1][k] + r[2] * B[2][k]));
const app = (A, v) => A.map((r) => r[0] * v[0] + r[1] * v[1] + r[2] * v[2]);
const I3 = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
const about = (u, a) => { const [x, y, z] = norm(u), c = Math.cos(a), q = Math.sin(a), k = 1 - c; return [[c + x * x * k, x * y * k - z * q, x * z * k + y * q], [y * x * k + z * q, c + y * y * k, y * z * k - x * q], [z * x * k - y * q, z * y * k + x * q, c + z * z * k]]; };
const swing = (from, to) => { const a = norm(from), b = norm(to), u = cross(a, b), l = Math.hypot(...u); return l < 1e-6 ? I3 : about(u, Math.atan2(l, dot(a, b))); };
const NEXT = { uarm: 'farm', farm: 'hand', hand: 'f31', thigh: 'shin', shin: 'foot' }; // the joint a limb points at
function posed(F, S, pose) {
  const H = Object.fromEntries(ORDER.map((b) => [b, jointAt(F, HEAD[b])])), M = {}, deg = Math.PI / 180;
  ORDER.forEach((b) => {
    const [name, c] = b.split('.'), side = (c === 'l' ? 1 : -1) * lSign, pa = PARENT[b] ? M[PARENT[b]] : { R: I3, o: [0, 0, 0] };
    let R = pa.R;
    const to = pose[name] && Array.isArray(pose[name]) ? [pose[name][0] * side, pose[name][1], pose[name][2]] : null;
    if (to && NEXT[name]) R = mul(swing(app(R, sub(H[`${NEXT[name]}.${c}`], H[b])), to), R);
    else if (name === 'foot') R = about([0, 1, 0], side * pose.toes * deg); // flat on the floor, toes a little out
    if (c && /^(farm|fore|hand)$/.test(name)) {
      // how far the palm still has to turn, shared along the forearm
      const palm = palmOf(H, c), d = norm(to || app(R, sub(H['hand.' + c], H['farm.' + c]))), flat = (v) => norm(sub(v, d.map((x) => x * dot(v, d))));
      const now = flat(app(R, palm)), want = flat([pose.palm[0] * side, pose.palm[1], pose.palm[2]]);
      R = mul(about(d, Math.atan2(dot(cross(now, want), d), dot(now, want)) * { farm: 0.2, fore: 0.6, hand: 1 }[name]), R);
    }
    const f = name.match(/^f(\d)(\d)$/);
    if (f) { const palm = palmOf(H, c), tip = H[`f${f[1]}${Math.min(3, +f[2] + 1)}.${c}`], dir = f[2] < 3 ? sub(tip, H[b]) : sub(H[b], H[`f${f[1]}2.${c}`]), bend = pose.grip[+f[1] - 1][+f[2] - 1]; R = mul(R, about(cross(dir, palm), bend * deg)); if (name === 'f11') R = mul(R, about(cross(dir, sub(H['f31.' + c], H[b])), pose.thumb * deg)); } // the thumb also comes in beside the fingers
    const j = app(pa.R, H[b]).map((v, k) => v + pa.o[k]), r = app(R, H[b]);
    M[b] = { R, o: j.map((v, k) => v - r[k]) };
  });
  return S.map((p, i) => { const q = [0, 0, 0]; for (const [b, w] of Object.entries(skinW[i])) { const m = M[b], v = app(m.R, p); for (let k = 0; k < 3; k++) q[k] += w * (v[k] + m.o[k]); } return q; });
}
// the side of the hand the thumb is on
function palmOf(H, c) { const w = H['hand.' + c], a = sub(H['f31.' + c], w), b = sub(H['f51.' + c], H['f21.' + c]), q = norm(cross(a, b)); return dot(sub(H['f13.' + c], w), q) > 0 ? q : q.map((v) => -v); }
/* relaxed and proud: arms beside the body with a little air, elbows soft, hands half closed, feet under the hips */
const POSE = {
  uarm: [0.25, -0.96, -0.05], farm: [0.13, -0.97, 0.20], hand: [0.02, -0.97, 0.20], palm: [-1, 0, -0.25],
  thigh: [0.085, -0.995, 0.02], shin: [0.035, -0.998, -0.05], toes: 9,
  grip: [[4, 10, 12], [8, 14, 10], [12, 18, 12], [15, 21, 13], [18, 23, 14]], thumb: 22,
};

/* ---------------- pack ---------------- */
const minRest = Math.min(...P.map((p) => p[1])); // the torso map keeps the heights of the body before posing
const standing = shapes.map((S, k) => { const Q = posed(full[k], S, POSE), m = Math.min(...Q.map((p) => p[1])); return Q.map((p) => [p[0], p[1] - m, p[2]]); });
['pecLow', 'pecHigh', 'navelY', 'shortsTop', 'neckY', 'clavY', 'shoulderY', 'scapY', 'pelvisY', 'waist', 'hem'].forEach((k) => { L[k] -= minRest; });
L.spine = L.spine.map((v) => v - minRest);
const rest = P.map((p) => [p[0], p[1] - minRest, p[2]]);
let maxAbs = 0; [...standing, rest].forEach((S) => S.forEach((p) => p.forEach((v) => { maxAbs = Math.max(maxAbs, Math.abs(v)); })));
const scale = maxAbs / 32000;
const i16 = (rows) => { const b = Buffer.alloc(rows.length * rows[0].length * 2); let o = 0; rows.forEach((r) => r.forEach((v) => { b.writeInt16LE(Math.round(v / scale), o); o += 2; })); return b; };
const u16 = (a) => { const b = Buffer.alloc(a.length * 2); a.forEach((v, k) => b.writeUInt16LE(v, k * 2)); return b; };
const u32 = (...v) => { const b = Buffer.alloc(v.length * 4); v.forEach((x, k) => b.writeUInt32LE(x, k * 4)); return b; };
const f32 = (...v) => { const b = Buffer.alloc(v.length * 4); v.forEach((x, k) => b.writeFloatLE(x, k * 4)); return b; };
const json = (o) => { const b = Buffer.from(JSON.stringify(o)); return Buffer.concat([u32(b.length), b]); };
const maps = [Buffer.from(group), Buffer.from(Uint8Array.from(paint)), Buffer.from(limb.buffer), Buffer.from(defW), i16(rest.map((p) => [p[0], p[1]])), Buffer.from(soft.flatMap((a) => a.map((v) => Math.round(v * 255))))];
const out = Buffer.concat([Buffer.from('LSB3'), u32(n, tris.length, shapes.length), f32(scale, 0), ...standing.map(i16), u16(tris), ...maps, json(L)]);
fs.mkdirSync(path.join(root, 'models'), { recursive: true });
fs.writeFileSync(path.join(root, 'models', 'body.bin'), out);
console.log(`body.bin: ${n} vertices, ${tris.length / 3} triangles, ${shapes.length} shapes, ${(out.length / 1024).toFixed(0)} KB`);
// the bones: the muscular shape as built (arms out), with the four strongest bones for every point
const top = skinW.map((m) => { const e = Object.entries(m).sort((a, b) => b[1] - a[1]).slice(0, 4), t = e.reduce((a, x) => a + x[1], 0); while (e.length < 4) e.push(['hips', 0]); const q = e.map(([b, w]) => [ORDER.indexOf(b), Math.round((w / (t || 1)) * 255)]); q[0][1] += 255 - q.reduce((a, x) => a + x[1], 0); return q; }); // sum exactly 255: three.js does not re-normalise
const bones = ORDER.map((b) => ({ name: b, parent: PARENT[b] ? ORDER.indexOf(PARENT[b]) : -1, at: jointAt(F0, HEAD[b]).map((v, k) => +(k === 1 ? v - minRest : v).toFixed(4)) }));
const skin = Buffer.concat([Buffer.from('LSK1'), u32(n, ORDER.length, 0), f32(scale, 0), i16(rest), Buffer.from(top.flatMap((t) => t.map((x) => x[0]))), Buffer.from(top.flatMap((t) => t.map((x) => x[1]))), json({ bones, left: lSign })]);
fs.writeFileSync(path.join(root, 'models', 'skin.bin'), skin);
console.log(`skin.bin: ${ORDER.length} bones, ${(skin.length / 1024).toFixed(0)} KB`);
console.log('shorts:', L.waist.toFixed(2), L.hem.toFixed(2), 'navel', L.navelY.toFixed(2));
console.log('groups:', GROUPS.map((gn, gi) => `${gn} ${group.filter((x) => x === gi).length}`).join(', '));
console.log('segments:', [1, 2, 3, 4].map((k) => `${k}:${[...segOf].filter((x) => x === k).length}`).join(' '), 'left sign', lSign);
console.log('width:', standing.map((S) => (2 * Math.max(...S.map((p) => Math.abs(p[0])))).toFixed(2)).join(' '), 'height:', standing.map((S) => Math.max(...S.map((p) => p[1])).toFixed(2)).join(' '));

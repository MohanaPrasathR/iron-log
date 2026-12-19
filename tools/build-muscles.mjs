// node tools/build-muscles.mjs <MuscularSystem100.fbx> <deps-dir> [--report]
// Builds models/muscles.bin: the anatomical figure (every muscle you can see) used by the muscle picker.
//
// Source: the Z-Anatomy human model, muscular and skeletal systems, as shared in the Z-Anatomy app repository:
//   https://github.com/LluisV/Z-Anatomy/blob/4ef7d59f4a2cc002f65ebd2bbb395ae4df3a5faf/Resources/Models/FBX/MuscularSystem100.fbx
//   https://github.com/LluisV/Z-Anatomy/blob/4ef7d59f4a2cc002f65ebd2bbb395ae4df3a5faf/Resources/Models/FBX/SkeletalSystem100.fbx
//   3D models and anatomy by Kousaku Okubo and Gauthier Kervyn. "Z-Anatomy", CC BY-SA 4.0, derived from
//   "BodyParts3D", The Database Center for Life Science, CC BY 4.0.
// models/muscles.bin is an adaptation of it (parts left out, simplified, re-scaled, labelled with the app's muscle
// groups) and is shared under CC BY-SA 4.0 too; see models/LICENSE-muscles.md.
//
// deps-dir: a folder with three 0.170.0 (for its FBX loader) and meshoptimizer 0.22.0 (to simplify):
//   npm i --prefix <deps-dir> three@0.170.0 meshoptimizer@0.22.0
//
// Steps: load every mesh in world space (cm) and weld its corners; leave out what is not a muscle you would see on
// an anatomy figure (bursae, tendon sheaths, fasciae, the scalp, the throat, the eye, the floor of the pelvis, section planes);
// look at the figure from 96 directions with a small software z-buffer and keep only the parts that show; simplify
// each part with meshoptimizer; label each part with the muscle in body.js and its group; write.
//
// Output (little endian):
//   'LSM1', u32 vertexCount, u32 indexCount, u32 partCount, f32 scale, u32 flags (1 = indices are u32)
//   vertexCount x 3 x i16   positions, value = i16 * scale, in body.bin's units (dm; feet at y = 0, centred on x and z)
//   indexCount x u16|u32    triangles (each part's triangles are together, parts in order)
//   vertexCount x u8        the part each point belongs to (index into parts)
//   u32 length + JSON       { parts: [{ name, muscle, group, tendon }], credit }
//                           muscle: an id in body.js MUSCLES or null; group: Chest, Back, Shoulders, Arms, Legs, Abs, Neck,
//                           Bone (all the bones, one part), Eye, or null (the face and scalp)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const args = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const [src, bones, deps] = args.length >= 3 ? args : [args[0], null, args[1]];
const REPORT = process.argv.includes('--report');
if (!src || !deps) { console.error('usage: node tools/build-muscles.mjs <MuscularSystem100.fbx> [<SkeletalSystem100.fbx>] <deps-dir> [--report]'); process.exit(1); }
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const dep = (p) => import(pathToFileURL(path.join(deps, 'node_modules', p)).href);
globalThis.self = globalThis; globalThis.window = globalThis; // the FBX loader looks for these
const { FBXLoader } = await dep('three/examples/jsm/loaders/FBXLoader.js');
const { MeshoptSimplifier } = await dep('meshoptimizer/index.module.js');
await MeshoptSimplifier.ready;

const CREDIT = 'Anatomy: Z-Anatomy (Kousaku Okubo, Gauthier Kervyn), CC BY-SA 4.0, from BodyParts3D (DBCLS), CC BY 4.0. Simplified for LastSet; CC BY-SA 4.0.';
const CM = 0.1; // cm -> body.bin units

/* ---------- what each part is ---------- */
// left out: not muscle, or not something an anatomy figure shows on the outside (or it would cover the muscles)
// (the scalp, Epicranius, too: a thin sheet with gaps that makes the skull under it look patchy)
const LEAVE_PARENT = /^(Epicranius_muscle|Bursae_|Fasciae_|.*tendon_sheath|Tendon_sheaths|Palmar_carpal|Dorsal_carpal|Pharyngeal|Laryngeal|Muscles_of_soft_palate|Muscles_of_tongue|Extra-ocular|Levator_ani|Perineal|Pelvic_diaphragm|Endo-abdominal|Cervical_fasciae|Thoracolumbar_fascia)/i;
const LEAVE_NAME = /bursa|sheath|cross_section|diaphragm|innermost_intercostal|internal_intercostal|transversus_thoracis|antebrachial_fascia|^(?!tensor_).*fascia/i;
// [pattern, muscle id in body.js, group]; the first that matches wins
const MAP = [
  // in this model the 'ascending' part is the top of the trapezius (up the neck) and the 'descending' part its lowest
  [/ascending_part_of_trapezius/i, 'traps', 'Shoulders'],
  [/trapezius/i, 'midBack', 'Back'],
  [/sternocleidomastoid|platysma|scalen|splenius|levator_scapulae|colli|capitis|hyoid|digastric|stylo|mylo|genio/i, 'neck', 'Neck'],
  [/clavicular_part_of_deltoid/i, 'frontDelts', 'Shoulders'],
  [/acromial_part_of_deltoid/i, 'sideDelts', 'Shoulders'],
  [/spinal_part_of_deltoid/i, 'rearDelts', 'Shoulders'],
  [/infraspinatus|teres_minor|supraspinatus|subscapularis/i, 'rotatorCuff', 'Shoulders'],
  [/teres_major/i, 'teres', 'Back'],
  [/clavicular_head_of_pectoralis/i, 'upperChest', 'Chest'],
  [/pectoralis|subclavius/i, 'chest', 'Chest'],
  [/serratus_anterior/i, 'serratus', 'Chest'],
  [/rectus_abdominis|pyramidalis|linea_alba|transversus_abdominis/i, 'abs', 'Abs'],
  [/abdominal_oblique|inguinal/i, 'obliques', 'Abs'],
  [/latissimus/i, 'lats', 'Back'],
  [/rhomboid|serratus_posterior/i, 'midBack', 'Back'],
  [/iliocostalis|longissimus|spinalis|multifidus|rotatores|interspinales|intertransversarii|quadratus_lumborum|levatores/i, 'erectors', 'Back'],
  [/biceps_brachii|brachialis_muscle|coracobrachialis/i, 'biceps', 'Arms'],
  [/triceps|anconeus/i, 'triceps', 'Arms'],
  [/brachioradialis|extensor_carpi|extensor_digitorum(?!_(longus|brevis))|extensor_digiti_minimi|extensor_pollicis|extensor_indicis|abductor_pollicis_longus|supinator|extensor_retinaculum_of_wrist/i, 'forearmExt', 'Arms'],
  [/flexor_carpi|flexor_digitorum_(superficialis|profundus)|palmaris|pronator|pollicis|of_hand/i, 'forearmFlex', 'Arms'],
  [/gluteus_maximus/i, 'glutes', 'Legs'],
  [/gluteus_(medius|minimus)|tensor_fasciae|iliotibial|piriformis|gemellus|obturator_internus|quadratus_femoris/i, 'gluteMed', 'Legs'],
  [/vastus|rectus_femoris|sartorius|patellar|iliacus|psoas/i, 'quads', 'Legs'],
  [/adductor_(longus|brevis|magnus|minimus)|gracilis|pectineus|obturator_externus/i, 'adductors', 'Legs'],
  [/biceps_femoris|semitendinosus|semimembranosus/i, 'hamstrings', 'Legs'],
  [/gastrocnemius|soleus|plantaris|calcaneal|popliteus|tibialis_posterior|flexor_digitorum_longus|flexor_hallucis_longus/i, 'calves', 'Legs'],
  [/tibialis_anterior|extensor_digitorum_longus|extensor_hallucis_longus|fibularis/i, 'tibialis', 'Legs'],
  [/of_foot|hallucis|plantae|flexor_digitorum_brevis|extensor_digitorum_brevis/i, null, 'Legs'],
];
const TENDON = /tendon|aponeurosis|linea_alba|retinaculum|iliotibial|inguinal|calcaneal/i;
const label = (name) => { for (const [re, m, g] of MAP) if (re.test(name)) return { muscle: m, group: g }; return { muscle: null, group: null }; };
const pretty = (s) => s.replace(/_/g, ' ').replace(/\s+muscles?$/i, '').replace(/^\w/, (c) => c.toUpperCase());

/* ---------- load ---------- */
function load(file) {
  const buf = fs.readFileSync(file);
  const scene = new FBXLoader().parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), '');
  scene.updateMatrixWorld(true);
  const meshes = [];
  scene.traverse((o) => { if (o.isMesh) meshes.push(o); });
  return meshes;
}
// world-space points (cm), welded: the loader gives three corners per triangle
function weld(o) {
  const p = o.geometry.attributes.position, m = o.matrixWorld.elements;
  const key = new Map(), pos = [], idx = new Uint32Array(p.count);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const wx = m[0] * x + m[4] * y + m[8] * z + m[12], wy = m[1] * x + m[5] * y + m[9] * z + m[13], wz = m[2] * x + m[6] * y + m[10] * z + m[14];
    const k = `${Math.round(wx * 1e4)},${Math.round(wy * 1e4)},${Math.round(wz * 1e4)}`;
    let v = key.get(k);
    if (v === undefined) { v = pos.length / 3; key.set(k, v); pos.push(wx, wy, wz); }
    idx[i] = v;
  }
  const tri = []; // without the triangles that collapsed in the weld
  for (let t = 0; t < idx.length; t += 3) { const a = idx[t], b = idx[t + 1], c = idx[t + 2]; if (a !== b && b !== c && a !== c) tri.push(a, b, c); }
  return { pos: new Float32Array(pos), idx: new Uint32Array(tri) };
}
// the side is the last letter when both sides are there ("..._musclel" and "..._muscler")
function sided(name, names) {
  const last = name.slice(-1);
  if ((last === 'l' || last === 'r') && names.has(name.slice(0, -1) + (last === 'l' ? 'r' : 'l'))) return { base: name.slice(0, -1), side: last };
  return { base: name, side: '' };
}
const parts = [];
const muscleMeshes = load(src);
{
  const names = new Set(muscleMeshes.map((m) => m.name));
  for (const o of muscleMeshes) {
    const parent = (o.parent && o.parent.name) || '';
    if (LEAVE_PARENT.test(parent) || LEAVE_NAME.test(o.name)) continue;
    const { base, side } = sided(o.name, names), w = weld(o);
    if (w.idx.length) parts.push({ name: o.name, base, side, ...w, ...label(base), tendon: TENDON.test(base) });
  }
}
// the bones that show between and around the muscles (skull, collarbones, ribs, kneecaps, hands, feet...). Each bone has
// child meshes in this file (landmarks, text labels) and its group has a label line ('...j'): only the bones are kept.
const LEAVE_BONE = /^(Anterior_teeth|Posterior_teeth|Auditory_ossicles|Laryngeal_cartilages)/i;
if (bones) {
  const boneMeshes = load(bones), names = new Set(boneMeshes.map((m) => m.name));
  for (const o of boneMeshes) {
    const parent = (o.parent && o.parent.name) || '';
    if (o.parent && o.parent.isMesh) continue;
    if (o.name.slice(0, -1) === parent.slice(0, -1) || LEAVE_BONE.test(parent) || /teeth|tooth/i.test(o.name)) continue;
    const { base, side } = sided(o.name, names), w = weld(o);
    if (w.idx.length) parts.push({ name: o.name, base, side, ...w, muscle: null, group: 'Bone', tendon: false });
  }
  // eyes: plain balls in the sockets, behind the eyelids (Z-Anatomy keeps them with the sense organs)
  for (const side of ['l', 'r']) {
    const lid = parts.find((q) => q.base === 'Palpebral_part_of_orbicularis_oculi' && q.side === side);
    if (!lid) continue;
    const c = [0, 0, 0], k = lid.pos.length / 3;
    let front = -Infinity;
    for (let i = 0; i < k; i++) { c[0] += lid.pos[i * 3] / k; c[1] += lid.pos[i * 3 + 1] / k; front = Math.max(front, lid.pos[i * 3 + 2]); }
    const R = 1.2, cz = front - R - 0.15, pos = [], idx = [], U = 24, V = 16;
    for (let j = 0; j <= V; j++) for (let i = 0; i <= U; i++) {
      const th = (j / V) * Math.PI, ph = (i / U) * Math.PI * 2;
      pos.push(c[0] + R * Math.sin(th) * Math.cos(ph), c[1] + R * Math.cos(th), cz + R * Math.sin(th) * Math.sin(ph));
    }
    for (let j = 0; j < V; j++) for (let i = 0; i < U; i++) { const a = j * (U + 1) + i, b = a + U + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
    const w = weld({ geometry: { attributes: { position: { count: idx.length, getX: (n) => pos[idx[n] * 3], getY: (n) => pos[idx[n] * 3 + 1], getZ: (n) => pos[idx[n] * 3 + 2] } } }, matrixWorld: { elements: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1] } });
    parts.push({ name: 'Eyeball' + side, base: 'Eyeball', side, ...w, muscle: null, group: 'Eye', tendon: false });
  }
}
console.log(`${parts.length} parts kept by name, ${parts.reduce((s, q) => s + q.idx.length / 3, 0)} triangles`);

/* ---------- what shows: a z-buffer from 96 directions ---------- */
// a rough copy of every part is enough to see what is in front
const rough = parts.map((q) => {
  const [ix] = MeshoptSimplifier.simplify(q.idx, q.pos, 3, Math.max(24, Math.floor(q.idx.length * 0.25 / 3) * 3), 0.05, ['ErrorAbsolute']);
  return ix;
});
const PX = 0.3; // cm per pixel
const seen = new Float64Array(parts.length), best = new Float64Array(parts.length);
const dirs = [];
for (const el of [-20, 0, 20, 40]) for (let az = 0; az < 360; az += 15) {
  const e = el * Math.PI / 180, a = az * Math.PI / 180;
  dirs.push([Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)]);
}
const t0 = Date.now();
for (const d of dirs) {
  const up = [0, 1, 0];
  let u = [up[1] * d[2] - up[2] * d[1], up[2] * d[0] - up[0] * d[2], up[0] * d[1] - up[1] * d[0]];
  const ul = Math.hypot(...u); u = u.map((x) => x / ul);
  const v = [d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0]];
  const proj = parts.map((q) => {
    const n = q.pos.length / 3, P = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const x = q.pos[i * 3], y = q.pos[i * 3 + 1], z = q.pos[i * 3 + 2];
      P[i * 3] = x * u[0] + y * u[1] + z * u[2]; P[i * 3 + 1] = x * v[0] + y * v[1] + z * v[2]; P[i * 3 + 2] = -(x * d[0] + y * d[1] + z * d[2]); // smaller = nearer
    }
    return P;
  });
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const P of proj) for (let i = 0; i < P.length; i += 3) { x0 = Math.min(x0, P[i]); x1 = Math.max(x1, P[i]); y0 = Math.min(y0, P[i + 1]); y1 = Math.max(y1, P[i + 1]); }
  const W = Math.ceil((x1 - x0) / PX) + 2, H = Math.ceil((y1 - y0) / PX) + 2;
  const zb = new Float32Array(W * H).fill(Infinity), ib = new Int16Array(W * H).fill(-1);
  for (let pi = 0; pi < parts.length; pi++) {
    const P = proj[pi], ix = rough[pi];
    for (let t = 0; t < ix.length; t += 3) {
      const a = ix[t] * 3, b = ix[t + 1] * 3, c = ix[t + 2] * 3;
      const ax = (P[a] - x0) / PX, ay = (P[a + 1] - y0) / PX, bx = (P[b] - x0) / PX, by = (P[b + 1] - y0) / PX, cx = (P[c] - x0) / PX, cy = (P[c + 1] - y0) / PX;
      const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
      if (Math.abs(area) < 1e-9) continue;
      const minX = Math.max(0, Math.ceil(Math.min(ax, bx, cx) - 0.5)), maxX = Math.min(W - 1, Math.floor(Math.max(ax, bx, cx) - 0.5));
      const minY = Math.max(0, Math.ceil(Math.min(ay, by, cy) - 0.5)), maxY = Math.min(H - 1, Math.floor(Math.max(ay, by, cy) - 0.5));
      for (let py = minY; py <= maxY; py++) {
        const sy = py + 0.5;
        for (let px = minX; px <= maxX; px++) {
          const sx = px + 0.5;
          const w0 = ((bx - sx) * (cy - sy) - (by - sy) * (cx - sx)) / area, w1 = ((cx - sx) * (ay - sy) - (cy - sy) * (ax - sx)) / area, w2 = 1 - w0 - w1;
          if (w0 < 0 || w1 < 0 || w2 < 0) continue;
          const z = w0 * P[a + 2] + w1 * P[b + 2] + w2 * P[c + 2], k = py * W + px;
          if (z < zb[k]) { zb[k] = z; ib[k] = pi; }
        }
      }
    }
  }
  const view = new Float64Array(parts.length);
  for (let k = 0; k < ib.length; k++) if (ib[k] >= 0) view[ib[k]]++;
  for (let i = 0; i < parts.length; i++) { seen[i] += view[i]; best[i] = Math.max(best[i], view[i]); }
}
console.log(`looked from ${dirs.length} directions in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
const MIN_PX = 12; // at least ~1 cm² of it shows from some direction
const shown = parts.map((q, i) => ({ q, i, best: best[i], seen: seen[i] })).filter((r) => r.best >= MIN_PX);
if (REPORT) {
  const hid = parts.map((q, i) => [q.name, best[i]]).filter((r) => r[1] < MIN_PX).sort((a, b) => b[1] - a[1]);
  console.log('left out as hidden:', hid.map((r) => `${r[0]} (${r[1]})`).join(', '));
}

/* ---------- simplify and write ---------- */
const ERR = +(process.env.LS_ERR || 0.12); // cm
const outPos = [], outIdx = [], outPart = [], table = [], partId = new Map();
for (const { q } of shown) {
  // left and right are the same part in the table (the picker colours by part)
  // the bones are one part: they are only there to fill the figure, never picked
  const key = q.group === 'Bone' ? 'Bone' : q.base;
  if (!partId.has(key)) { partId.set(key, table.length); table.push({ name: q.group === 'Bone' ? 'Bones' : pretty(q.base), muscle: q.muscle, group: q.group, tendon: q.tendon ? 1 : 0 }); }
  const id = partId.get(key);
  let [ix] = MeshoptSimplifier.simplify(q.idx, q.pos, 3, 0, ERR, ['ErrorAbsolute']);
  if (ix.length < 3) continue;
  // compact: only the points this part still uses
  const remap = new Map(), base = outPos.length / 3;
  for (let t = 0; t < ix.length; t++) {
    const vi = ix[t];
    let ni = remap.get(vi);
    if (ni === undefined) { ni = base + remap.size; remap.set(vi, ni); outPos.push(q.pos[vi * 3], q.pos[vi * 3 + 1], q.pos[vi * 3 + 2]); outPart.push(id); }
    outIdx.push(ni);
  }
}
if (table.length > 255) throw new Error('too many parts for a byte: ' + table.length);
const n = outPos.length / 3;
let mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], outPos[i * 3 + k]); mx[k] = Math.max(mx[k], outPos[i * 3 + k]); }
const off = [-(mn[0] + mx[0]) / 2, -mn[1], -(mn[2] + mx[2]) / 2];
let most = 0;
for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) most = Math.max(most, Math.abs((outPos[i * 3 + k] + off[k]) * CM));
const scale = most / 32767, wide = n > 65535;
const json = Buffer.from(JSON.stringify({ parts: table, credit: CREDIT }));
const head = Buffer.alloc(24);
head.write('LSM1', 0, 'ascii'); head.writeUInt32LE(n, 4); head.writeUInt32LE(outIdx.length, 8); head.writeUInt32LE(table.length, 12); head.writeFloatLE(scale, 16); head.writeUInt32LE(wide ? 1 : 0, 20);
const P16 = new Int16Array(n * 3);
for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) P16[i * 3 + k] = Math.round(((outPos[i * 3 + k] + off[k]) * CM) / scale);
const I = wide ? new Uint32Array(outIdx) : new Uint16Array(outIdx);
const lenB = Buffer.alloc(4); lenB.writeUInt32LE(json.length, 0);
const out = Buffer.concat([head, Buffer.from(P16.buffer), Buffer.from(I.buffer), Buffer.from(new Uint8Array(outPart).buffer), lenB, json]);
fs.writeFileSync(path.join(root, 'models', 'muscles.bin'), out);
const groups = {};
table.forEach((t) => { groups[t.group || '-'] = (groups[t.group || '-'] || 0) + 1; });
console.log(`muscles.bin: ${shown.length} meshes in ${table.length} parts, ${n} points, ${outIdx.length / 3} triangles, ${(out.length / 1024).toFixed(0)} KB; height ${((mx[1] - mn[1]) * CM).toFixed(2)}`);
console.log('parts per group', groups);
if (REPORT) console.log('not labelled:', table.filter((t) => !t.group).map((t) => t.name).join(', '));

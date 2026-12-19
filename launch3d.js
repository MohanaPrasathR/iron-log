/* LastSet launch animation: an athlete presses the bar overhead, it locks out where the logo belongs and becomes it, and
   the app opens from the logo. An ES module that intro.js loads; intro.js decides whether it plays at all.
   Every picture is a pure function of time (press(t)), so a slow phone skips ahead and the animation never takes longer.
   Before it starts it times a few pictures, and draws with fewer pixels, or not at all, where it would stutter.
   The athlete is the app's own 3D body (models/body.bin) moved by its bones (models/skin.bin), both made by
   tools/build-body.mjs from MakeHuman (CC0). The barbell is drawn in code. Rendering: three.js (MIT). */
import * as THREE from './vendor/three.module.min.js';
import { GROUPS, loadBody, bodyMaterial, bodyMaps } from './body3d.js';

const CORAL = '#ff5c7a', GREY = new THREE.Color('#b4b5bb'), RED = new THREE.Color(CORAL), INK = new THREE.Color('#1a0a0f');
const TOP = 19.45; // the height where the bar locks out, in body units (the body is 17.35 tall)
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const seg = (t, a, b) => clamp((t - a) / (b - a));
const lerp = (a, b, k) => a + (b - a) * k;
const bump = (t, a, b) => Math.sin(seg(t, a, b) * Math.PI);
const E = {
  io: (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2),
  out: (x) => 1 - Math.pow(1 - x, 3),
  inQ: (x) => x * x,
  back: (x) => 1 + 2.2 * Math.pow(x - 1, 3) + 1.2 * Math.pow(x - 1, 2),
  sine: (x) => 0.5 - Math.cos(Math.PI * x) / 2,
};
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const px = (v) => v.toFixed(2) + 'px';
const sleep = (ms) => new Promise((r) => { setTimeout(r, ms); });
const nextFrame = () => new Promise((r) => { requestAnimationFrame(r); });

/* ---------- the bones (models/skin.bin, see tools/build-body.mjs) ---------- */
export async function loadSkin() {
  const res = await fetch(new URL('models/skin.bin', document.baseURI));
  if (!res.ok) throw new Error('bones ' + res.status);
  const ab = await res.arrayBuffer(), dv = new DataView(ab);
  if (String.fromCharCode(dv.getUint8(0), dv.getUint8(1), dv.getUint8(2), dv.getUint8(3)) !== 'LSK1') throw new Error('not a bones file');
  const n = dv.getUint32(4, true), scale = dv.getFloat32(16, true);
  let o = 24;
  const take = (bytes) => { const b = ab.slice(o, o + bytes); o += bytes; return b; };
  const q = new Int16Array(take(n * 6)), pos = new Float32Array(n * 3);
  for (let i = 0; i < n * 3; i++) pos[i] = q[i] * scale;
  const bi = new Uint8Array(take(n * 4)), bw = new Uint8Array(take(n * 4));
  const jl = new DataView(take(4)).getUint32(0, true), J = JSON.parse(new TextDecoder().decode(take(jl)));
  return { n, pos, bi, bw, bones: J.bones, left: J.left };
}

/* ---------- the athlete: the app's body with its bones ---------- */
export class Athlete {
  constructor(body, skin) {
    if (skin.n !== body.n) throw new Error('the bones do not fit the body');
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(skin.pos, 3)); g.setIndex(new THREE.BufferAttribute(body.index, 1)); bodyMaps(g, body);
    g.setAttribute('skinIndex', new THREE.BufferAttribute(skin.bi, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(skin.bw, 4, true)); g.computeVertexNormals();
    this.mat = bodyMaterial(body, 1); this.tones = this.mat.userData.uTone.value;
    this.mesh = new THREE.SkinnedMesh(g, this.mat); this.mesh.frustumCulled = false;
    const B = skin.bones; this.names = B.map((b) => b.name); this.parent = B.map((b) => b.parent); this.H = Object.fromEntries(B.map((b) => [b.name, V(...b.at)])); this.left = skin.left;
    this.bones = B.map((b) => { const o = new THREE.Bone(); o.position.set(...b.at); this.mesh.add(o); return o; });
    this.mesh.updateMatrixWorld(true);
    this.mesh.bind(new THREE.Skeleton(this.bones, this.bones.map((b) => new THREE.Matrix4().makeTranslation(-b.position.x, -b.position.y, -b.position.z))), new THREE.Matrix4());
    // the resting hand: which way it points and which way the palm looks
    this.hand0 = {};
    for (const c of ['l', 'r']) { const w = this.H['hand.' + c], a = this.H['f31.' + c].clone().sub(w), k = this.H['f51.' + c].clone().sub(this.H['f21.' + c]), p = a.clone().cross(k).normalize(); if (this.H['f13.' + c].clone().sub(w).dot(p) < 0) p.negate(); this.hand0[c] = { dir: a.normalize(), palm: p }; }
    this.len = { a: this.H['farm.l'].distanceTo(this.H['uarm.l']), b: this.H['hand.l'].distanceTo(this.H['farm.l']), c: this.H['shin.l'].distanceTo(this.H['thigh.l']), d: this.H['foot.l'].distanceTo(this.H['shin.l']), k: this.H['f31.l'].distanceTo(this.H['hand.l']) };
  }
  // how coral each muscle group is, 0 (grey) .. 1
  tone(k) { GROUPS.forEach((g, i) => this.tones[i].copy(GREY).lerp(RED, k[g] || 0)); }
  /* pose: hips [y, z], tilt (the whole body, degrees: -90 lies on its back, head away), lean (chest, degrees), neck, shrug;
     hands at [x, y, z] (per side, x outwards) with the elbows towards pole; handDir, palm; fist 0..1;
     feet: stance (ankle x) on the floor, or foot [x, y, z] anywhere (or { l: [..], r: [..] } for each side) with the knees
     towards knee; toe tips the feet forward (degrees) */
  pose(p) {
    const J = {}, R = {}, deg = Math.PI / 180, q = () => new THREE.Quaternion(), from = (a, b) => q().setFromUnitVectors(a.clone().normalize(), b.clone().normalize());
    const turn = (axis, a) => q().setFromAxisAngle(axis.clone().normalize(), a * deg), X = V(1, 0, 0), Z = V(0, 0, 1);
    const ik = (S, T, l1, l2, pole) => { const u = T.clone().sub(S); const d = clamp(u.length(), 0.2, (l1 + l2) * 0.9995); u.normalize(); const ca = clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1), pp = pole.clone().addScaledVector(u, -pole.dot(u)).normalize(); return S.clone().addScaledVector(u, l1 * ca).addScaledVector(pp, l1 * Math.sqrt(1 - ca * ca)); };
    const basis = (d, n) => { const y = d.clone().normalize(), z = n.clone().addScaledVector(y, -n.dot(y)).normalize(), x = y.clone().cross(z); return new THREE.Matrix4().makeBasis(x, y, z); };
    const G = this;
    this.names.forEach((b, i) => {
      const [name, c] = b.split('.'), side = (c === 'r' ? -1 : 1) * G.left, pa = G.parent[i] < 0 ? null : G.names[G.parent[i]];
      const out = (v) => V(v[0] * side, v[1], v[2]);
      const j = pa ? G.H[b].clone().sub(G.H[pa]).applyQuaternion(R[pa]).add(J[pa]) : G.H[b].clone().add(V(0, p.hips ? p.hips[0] : 0, p.hips ? p.hips[1] : 0));
      let r = pa ? R[pa].clone() : turn(X, p.tilt || 0);
      const aim = (to, nextName) => { const d = G.H[nextName].clone().sub(G.H[b]).applyQuaternion(r); r = from(d, to).multiply(r); };
      if (name === 'chest' || name === 'belly') r.multiply(turn(X, (p.lean || 0) / 2));
      else if (name === 'neck' || name === 'head') r.multiply(turn(X, (p.neck || 0) / 2));
      else if (name === 'clav') r.multiply(turn(Z, side * (p.shrug || 0)));
      else if (name === 'uarm') { const dir = out(p.handDir), n = out(p.palm); if (p.hand) { const W = V(p.hand[0] * side, p.hand[1], p.hand[2]).addScaledVector(dir.clone().normalize(), -G.len.k * 0.92).addScaledVector(n.clone().normalize(), -0.30); G['e' + c] = ik(j, W, G.len.a, G.len.b, out(p.pole)); G['w' + c] = W; aim(G['e' + c].clone().sub(j), 'farm.' + c); } else aim(out(p.uarm), 'farm.' + c); }
      else if (name === 'farm') aim(p.hand ? G['w' + c].clone().sub(j) : out(p.farm), 'hand.' + c);
      else if (name === 'hand' || name === 'fore') {
        const h = G.hand0[c], full = q().setFromRotationMatrix(basis(out(p.handDir), out(p.palm)).multiply(basis(h.dir, h.palm).transpose()));
        if (name === 'hand') r = full; // exactly as asked
        else { // half of the turn of the palm happens along the forearm
          const ax = G.H['hand.' + c].clone().sub(G.H['farm.' + c]).applyQuaternion(r).normalize(), flat = (v) => v.addScaledVector(ax, -v.dot(ax)).normalize();
          const a = flat(h.palm.clone().applyQuaternion(r)), z = flat(h.palm.clone().applyQuaternion(full)); r = q().setFromAxisAngle(ax, Math.atan2(a.clone().cross(z).dot(ax), a.dot(z)) * 0.55).multiply(r);
        }
      } else if (/^f\d\d$/.test(name)) {
        const f = +name[1], k = +name[2], h = G.hand0[c], a0 = G.H[`f${f}${Math.min(k + 1, 3)}.${c}`], d = k < 3 ? a0.clone().sub(G.H[b]) : G.H[b].clone().sub(G.H[`f${f}2.${c}`]), u = p.fist == null ? 0 : p.fist;
        const open = [[4, 10, 12], [8, 14, 10], [12, 18, 12], [15, 21, 13], [18, 23, 14]][f - 1][k - 1], shut = [[30, 38, 46], [66, 92, 52], [70, 94, 54], [72, 94, 54], [74, 92, 52]][f - 1][k - 1];
        r.multiply(turn(d.clone().cross(h.palm), lerp(open, shut, u)));
        if (name === 'f11') r.multiply(turn(d.clone().cross(G.H['f31.' + c].clone().sub(G.H[b])), lerp(22, -8, u)));
      } else if (name === 'thigh') {
        const fp = p.foot ? (p.foot[c] || p.foot) : null;
        const F = fp ? V(fp[0] * side, fp[1], fp[2]) : V((p.stance || 1.35) * side, G.H['foot.' + c].y - 0.02, p.footZ || 0.05);
        G['k' + c] = ik(j, F, G.len.c, G.len.d, p.knee ? out(p.knee) : V(0.28 * side, 0, 1)); G['f' + c] = F; aim(G['k' + c].clone().sub(j), 'shin.' + c);
      } else if (name === 'shin') aim(G['f' + c].clone().sub(j), 'foot.' + c);
      else if (name === 'foot') { r = turn(V(0, 1, 0), side * 12); if (p.toe) r = turn(X, p.toe).multiply(r); }
      J[b] = j; R[b] = r; G.bones[i].position.copy(j); G.bones[i].quaternion.copy(r);
    });
  }
}

/* ---------- the barbell: a 20 kg coral plate and a 5 kg white one on each side ---------- */
const PLATE = (() => { // half of a bumper plate's outline, radius 1, half thickness 1: rim, recessed face, raised hub
  const p = [[0.11, 0.62], [0.30, 0.62], [0.33, 0.80], [0.36, 0.80], [0.40, 0.52], [0.70, 0.52], [0.76, 0.90], [0.80, 1.0], [0.95, 1.0], [0.985, 0.9], [1.0, 0.66]];
  return [...p.map(([r, h]) => new THREE.Vector2(r, h)), ...p.slice().reverse().map(([r, h]) => new THREE.Vector2(r, -h))];
})();
function ringText(text, ink) { // the lettering around a plate's face
  const S = 512, k = S / 1024, c = document.createElement('canvas'); c.width = c.height = S;
  const x = c.getContext('2d'); x.translate(S / 2, S / 2); x.fillStyle = ink; x.font = `700 ${92 * k}px "Space Grotesk", sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle';
  const all = [...(text + text)], w = all.map((ch) => x.measureText(ch).width + 13 * k), sum = w.reduce((a, b) => a + b, 0); let a = -Math.PI / 2;
  all.forEach((ch, i) => { const s = (w[i] / sum) * Math.PI * 2; a += s / 2; x.save(); x.rotate(a + Math.PI / 2); x.fillText(ch, 0, -283 * k); x.restore(); a += s / 2; });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
/* polished steel, painted on a ball (a "matcap"): a bright sky above, the horizon, the dark floor below and a soft box
   light. Much quicker to set up on a phone than a reflected 3D room, which took seconds the first time. */
export function steel(light) {
  const S = 128, c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d');
  x.beginPath(); x.arc(S / 2, S / 2, S / 2, 0, Math.PI * 2); x.clip();
  let g = x.createLinearGradient(0, 0, 0, S);
  (light ? [[0, '#fbfcfe'], [0.42, '#cfd4de'], [0.5, '#7c8392'], [0.6, '#b4bac6'], [1, '#454a56']] : [[0, '#e9edf6'], [0.42, '#a9b0c2'], [0.5, '#4d5466'], [0.6, '#7d8598'], [1, '#22252f']]).forEach(([k, v]) => g.addColorStop(k, v));
  x.fillStyle = g; x.fillRect(0, 0, S, S);
  g = x.createRadialGradient(S * 0.34, S * 0.28, 0, S * 0.34, S * 0.28, S * 0.34); g.addColorStop(0, 'rgba(255,255,255,.95)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, S, S);
  g = x.createRadialGradient(S / 2, S / 2, S * 0.3, S / 2, S / 2, S / 2); g.addColorStop(0, 'rgba(8,10,18,0)'); g.addColorStop(1, 'rgba(8,10,18,.4)'); x.fillStyle = g; x.fillRect(0, 0, S, S);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
export class Barbell {
  constructor(light) {
    this.group = new THREE.Group(); const std = (o) => new THREE.MeshStandardMaterial(o), cap = steel(light), metal = (color) => new THREE.MeshMatcapMaterial({ matcap: cap, color });
    this.m = {
      steel: metal('#ffffff'), grip: metal('#c3c8d2'),
      coral: std({ color: CORAL, roughness: 0.5 }), white: std({ color: '#f4f5f8', roughness: 0.45 }), clamp: std({ color: '#20222f', roughness: 0.4, metalness: 0.2 }),
    };
    this.base = Object.fromEntries(Object.entries(this.m).map(([n, m]) => [n, { c: m.color.clone(), r: m.roughness, me: m.metalness }]));
    const add = (geo, mat) => { const x = new THREE.Mesh(geo, mat); this.group.add(x); return x; };
    const cyl = (r, l, s = 40) => { const g = new THREE.CylinderGeometry(r, r, l, s); g.rotateZ(Math.PI / 2); return g; };
    const unit = cyl(1, 1); // every part of the bar is this cylinder, scaled
    this.shaft = add(unit, this.m.steel); this.grips = [1, -1].map(() => add(unit, this.m.grip));
    this.shoulders = [1, -1].map(() => add(unit, this.m.steel)); this.sleeves = [1, -1].map(() => add(unit, this.m.steel)); this.caps = [1, -1].map(() => add(unit, this.m.clamp)); this.clamps = [1, -1].map(() => add(unit, this.m.clamp));
    const pg = new THREE.LatheGeometry(PLATE, 72); pg.rotateZ(-Math.PI / 2); pg.computeVertexNormals(); // axis along x
    const disc = new THREE.CircleGeometry(1, 72), hub = cyl(0.12, 1.3, 36);
    const kinds = { big: ['coral', 'LASTSET · 20 KG · ', '#ffffff'], small: ['white', 'LASTSET · 5 KG · ', '#2a2d3e'] };
    this.plates = {}; this.faces = [];
    Object.entries(kinds).forEach(([n, [mat, text, ink]]) => {
      const fm = new THREE.MeshBasicMaterial({ map: ringText(text, ink), transparent: true, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2 }); this.faces.push(fm);
      this.plates[n] = [1, -1].map((s) => { const p = add(pg, this.m[mat]); p.add(new THREE.Mesh(hub, this.m.steel)); const f = new THREE.Mesh(disc, fm); f.rotation.y = (s * Math.PI) / 2; f.position.x = s * 0.56; p.add(f); return p; });
    });
  }
  /* o: inner (x of the first plate), sleeve, clamp, plates [{n, x, r, w, logo: 'in' | 'out'}],
     morph 0 (a real bar) .. 1 (the logo's shape), ink 0 (real colours) .. 1 (the logo's one dark ink) */
  set(o) {
    const k = o.morph || 0, U = 2.15 / 7, shaft = lerp(o.inner, 6 * U, k), rad = lerp(0.15, 1 * U, k);
    this.shaft.scale.set(shaft * 2, rad, rad);
    [1, -1].forEach((s, i) => {
      this.grips[i].scale.set(1.5 * (1 - k) + 0.001, 0.153, 0.153); this.grips[i].position.x = s * lerp(2.2, 0.8, k); this.grips[i].visible = k < 0.5;
      this.shoulders[i].scale.set(lerp(0.26, 0.001, k), lerp(0.44, 0.1, k), lerp(0.44, 0.1, k)); this.shoulders[i].position.x = s * (shaft - lerp(0.13, 0, k)); this.shoulders[i].visible = k < 0.95;
      const sl = lerp(o.sleeve, 0.001, k); this.sleeves[i].scale.set(sl, 0.25, 0.25); this.sleeves[i].position.x = s * (shaft + sl / 2); this.sleeves[i].visible = k < 0.98;
      this.caps[i].scale.set(0.05, 0.2, 0.2); this.caps[i].position.x = s * (shaft + sl + 0.02); this.caps[i].visible = k < 0.2;
      this.clamps[i].scale.set(0.26, 0.42 * (1 - k), 0.42 * (1 - k)); this.clamps[i].position.x = s * o.clamp; this.clamps[i].visible = k < 0.6;
    });
    const want = Object.fromEntries(o.plates.map((p) => [p.n, p]));
    Object.keys(this.plates).forEach((n) => this.plates[n].forEach((m, i) => {
      const p = want[n], s = i ? -1 : 1; m.visible = !!p; if (!p) return;
      const to = p.logo === 'in' ? [6 * U, 7 * U, U] : [9 * U, 4 * U, U]; // the logo's inner and outer strokes
      m.position.x = s * lerp(p.x, to[0], k); m.scale.set(lerp(p.w / 2, to[2], k), lerp(p.r, to[1], k), lerp(p.r, to[1], k));
    }));
    const c = E.inQ(clamp(o.ink || 0));
    Object.entries(this.m).forEach(([n, m]) => { const b = this.base[n]; m.color.copy(b.c).lerp(INK, c); if (m.isMeshStandardMaterial) { m.roughness = lerp(b.r, 1, c); m.metalness = lerp(b.me, 0, c); } });
    this.faces.forEach((f) => { f.opacity = clamp(1 - k * 3); f.visible = f.opacity > 0.01; });
  }
}

/* ---------- the world ---------- */
export function floorShadow(light) { // a soft shadow under the feet: much cheaper for a phone than real shadows
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), q = g.createRadialGradient(64, 64, 2, 64, 64, 64);
  q.addColorStop(0, 'rgba(8,10,18,.6)'); q.addColorStop(0.45, 'rgba(8,10,18,.26)'); q.addColorStop(1, 'rgba(8,10,18,0)'); g.fillStyle = q; g.fillRect(0, 0, 128, 128);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(8.5, 5.2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, toneMapped: false, opacity: light ? 0.75 : 1 }));
  m.rotation.x = -Math.PI / 2; m.position.set(0.3, 0.02, 0.2); m.renderOrder = -1; return m;
}
class World {
  constructor(body, skin, light) {
    const gl = this.gl = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    try {
      gl.setClearColor(0, 0); gl.toneMapping = THREE.ACESFilmicToneMapping; gl.toneMappingExposure = 1.05;
      this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(30, 0.5, 1, 400); this.turn = new THREE.Group(); this.scene.add(this.turn);
      const dir = (c, i, x, y, z) => { const l = new THREE.DirectionalLight(c, i); l.position.set(x, y, z); return l; }; // the recovery map's lights (body3d.js)
      this.scene.add(new THREE.HemisphereLight(0xf2f4fa, 0x3a3b46, 1.05), dir(0xfffaf4, 2.5, -7, 13, 11), dir(0xdfe6ff, 0.55, 10, 3, 9), dir(0xd6deff, 1.9, 8, 12, -13), dir(0xffe3e8, 0.9, -10, 8, -12));
      this.man = new Athlete(body, skin); this.bar = new Barbell(light);
      this.turn.add(this.man.mesh, this.bar.group, floorShadow(light));
    } catch (e) { gl.dispose(); gl.forceContextLoss(); throw e; }
  }
  /* a long lens: s = pixels per unit at the subject, y0 = the height of the world that sits at screen row sy */
  lens(W, H, s, y0, sy, dist = 62) { const vh = H / s; this.s = s; this.W = W; this.Hh = H; this.cam.fov = (2 * Math.atan(vh / 2 / dist) * 180) / Math.PI; this.cam.aspect = W / H; this.cy = y0 - (H / 2 - sy) / s; this.cam.position.set(0, this.cy, dist); this.cam.rotation.set(0, 0, 0); this.cam.updateProjectionMatrix(); }
  at(sx, sy) { return V((sx - this.W / 2) / this.s, this.cy + (this.Hh / 2 - sy) / this.s, 0); } // a point on the screen, in the world
  render(w, h, dpr) { const r = this.gl; if (r.getPixelRatio() !== dpr) r.setPixelRatio(dpr); const c = r.domElement; if (c.width !== Math.floor(w * dpr) || c.height !== Math.floor(h * dpr)) r.setSize(w, h, false); r.render(this.scene, this.cam); }
  sync() { const g = this.gl.getContext(); g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, new Uint8Array(4)); } // waits until the picture is really drawn
  dispose() {
    this.scene.traverse((o) => { if (o.geometry) o.geometry.dispose(); [].concat(o.material || []).forEach((m) => { Object.values(m).forEach((v) => { if (v && v.isTexture) v.dispose(); }); m.dispose(); }); });
    this.man.mesh.skeleton.dispose(); this.gl.dispose(); this.gl.forceContextLoss(); this.gl.domElement.remove();
  }
}

/* ---------- the press, as a function of time ---------- */
/* the bar flies from the lockout to the logo and takes its shape. k: 0..1 */
function intoLogo(w, L, k, from) {
  const e = E.io(k), to = w.at(L.cx, L.cy), U = 2.15 / 7, b = w.bar.group;
  b.position.set(lerp(from.x, to.x, e), lerp(from.y, to.y, e), lerp(from.z, 0, e));
  b.scale.setScalar(lerp(1, L.u / (w.s * U), e));
  b.rotation.set(0, lerp(0, Math.atan2(b.position.x, 62 - b.position.z), e), 0); // turn to the lens, so the plates stay edge-on
  return { morph: E.io(clamp(k * 1.15)), ink: seg(k, 0.45, 0.92) };
}
/* L: where the logo is on the screen (or null); look: the framing, fixed for the whole animation */
function press(w, t, L, look) {
  w.lens(look.W, look.H, look.s, TOP, look.ly, 62);
  const dip = bump(t, 0.16, 0.56), up = E.io(seg(t, 0.44, 0.96)), lock = bump(t, 0.96, 1.14);
  const y = lerp(14.25, TOP, up) - dip * 0.8 + lock * 0.10, z = lerp(1.34, 0.12, E.sine(seg(up, 0.42, 1)));
  const off = seg(t, 1.10, 1.44), flex = E.io(seg(t, 1.22, 1.62)), man = w.man;
  w.turn.rotation.y = lerp(-0.30, 0, E.io(seg(t, 0.05, 1.0)));
  const hx = 2.62, hand = flex ? [lerp(hx, 2.95, flex), lerp(TOP, 16.1, flex), lerp(0.12, 0.35, flex)] : [hx, y, z];
  man.pose({ hips: [-dip * 0.8 - flex * 0.1, -dip * 0.15], lean: -3 * bump(t, 0.4, 0.95), neck: lerp(-2, 2, up) - 7 * bump(t, 0.45, 0.9), shrug: lerp(1, 21, up) * (1 - flex * 0.65), hand,
    handDir: [lerp(0.02, -0.35, flex), 1, lerp(-0.42, 0.10, up)], palm: [lerp(0, -0.75, flex), lerp(0.42, 0, up), 1 - flex * 0.6], pole: [lerp(0.35, 1, Math.max(up * 0.6, flex)), lerp(-1, -0.15, Math.max(up, flex)), lerp(0.55, 0.1, up)], fist: 1, stance: 1.75 });
  const hot = seg(t, 0.42, 0.9); // the working muscles warm up to coral
  man.tone({ Shoulders: hot, Arms: 0.92 * hot, Chest: 0.7 * hot, Back: 0.8 * hot, Abs: 0.25 * hot, Legs: 0.5 * bump(t, 0.2, 0.8) });
  const b = w.bar.group; let m = { morph: 0, ink: 0 };
  if (off > 0 && L) m = intoLogo(w, L, off, V(0, TOP, 0.12)); else { b.position.set(0, y, z); b.rotation.set(0, 0, 0); b.scale.setScalar(1); }
  const wob = t > 0.96 ? Math.sin((t - 0.96) * 60) * Math.exp(-(t - 0.96) * 12) * 0.05 : 0; // the plates ring at lockout
  w.bar.set({ inner: 3.35, sleeve: 1.25, clamp: 4.45, morph: m.morph, ink: m.ink, plates: [{ n: 'big', x: 3.66 + wob, r: 1.95, w: 0.54, logo: 'in' }, { n: 'small', x: 4.15 + wob * 1.4, r: 1.3, w: 0.34, logo: 'out' }] });
  return { in: seg(t, 0, 0.14), tile: seg(t, 1.24, 1.46), land: seg(t, 1.46, 1.56), open: seg(t, 1.52, 2.16), done: t >= 2.2 };
}

/* where the logo is: the sign-in screen's big one, or the one at the top of every other screen */
function logoBox() {
  const auth = document.querySelector('body.logged-out .auth-logo'), el = auth || document.querySelector('.top .brand svg');
  if (!el) return null;
  const r = el.getBoundingClientRect();
  if (r.width < 8 || r.bottom < 0 || r.top > window.innerHeight) return null;
  const cs = getComputedStyle(el), svg = auth ? auth.querySelector('svg') : el, glyph = auth ? svg.getBoundingClientRect().width : r.width - 2 * (parseFloat(cs.paddingLeft) || 0);
  return { x: r.left, y: r.top, w: r.width, h: r.height, cx: r.left + r.width / 2, cy: r.top + r.height / 2, r: cs.borderTopLeftRadius, u: glyph / 24, login: !!auth };
}

/* ---------- playing it: called by intro.js with its shared state (see there) ---------- */
export async function play(ctl) {
  const el = ctl.el, stage = el.querySelector('.intro-stage'), words = el.querySelector('.intro-words'), tile = el.querySelector('.intro-tile'), logo = el.querySelector('.intro-logo');
  const going = () => ctl.state === 'wait';
  await Promise.race([document.fonts.load('700 46px "Space Grotesk"'), sleep(600)]).catch(() => {}); // the lettering on the plates
  const [body, skin] = await Promise.all([loadBody(), loadSkin()]);
  if (!going()) return;
  const size = () => ({ W: el.clientWidth || window.innerWidth, H: el.clientHeight || window.innerHeight });
  let { W, H } = size();
  const W0 = W, w = new World(body, skin, document.documentElement.getAttribute('data-theme') === 'light'), cv = w.gl.domElement;
  let raf = 0, stopped = false, compiled = Promise.resolve();
  const onResize = () => { if (Math.abs(size().W - W0) > 1) ctl.end('turned'); }; // turned sideways: just let the app show
  ctl.stop = () => { stopped = true; cancelAnimationFrame(raf); window.removeEventListener('resize', onResize); };
  ctl.free = () => { const bye = () => w.dispose(); compiled.then(bye, bye); }; // never while three.js still builds shaders (its check would fail)
  window.addEventListener('resize', onResize); // also while loading: the framing is measured once
  cv.setAttribute('aria-hidden', 'true');
  cv.addEventListener('webglcontextlost', () => ctl.end('lost'));
  stage.appendChild(cv);

  // the framing: the bar locks out at the sign-in logo's height, or a little below the top of the other screens
  const lookAt = (L) => { const ly = L && L.login ? L.cy : clamp(H * 0.145, 90, 150), col = Math.min(W, H * 0.4621); return { W, H, ly, s: Math.max(6, (H - 54 - ly) / TOP), drift: (14 * col) / 390 }; };
  // build the shaders without holding up the page where the browser can (any picture will do for that)
  press(w, 0, null, lookAt(null));
  compiled = w.gl.compileAsync(w.scene, w.cam);
  await compiled;
  // the app is still setting up underneath (loading the workouts, building its own 3D map): let it finish first
  const settled = () => {
    if (document.querySelector('#app > p.pad')) return false; // "Loading your workouts…"
    const map = document.getElementById('mq3d');
    return !(map && map.classList.contains('is3d') && !map.classList.contains('ready'));
  };
  while (going() && !settled() && performance.now() < ctl.until - 250) await nextFrame();
  if (!going()) return;
  const L0 = logoBox(), look = lookAt(L0); // measured now that the first screen is drawn (a new person's first questions have no logo)
  // draw once (everything gets uploaded), then time two pictures from the middle of the press
  const most = Math.min(window.devicePixelRatio || 1, 2);
  w.render(W, H, most); w.sync();
  press(w, 0.8, L0, look);
  let ms = Infinity;
  for (let i = 0; i < 2; i++) { const a = performance.now(); w.render(W, H, most); w.sync(); ms = Math.min(ms, performance.now() - a); }
  let dpr = ms > 12 ? Math.max(1, most * Math.sqrt(12 / ms)) : most;
  ctl.stats = [ms.toFixed(1) + 'ms', dpr.toFixed(2) + 'x', '0f'];
  if (ms / (most * most) > 40) { ctl.end('slow'); return; } // too slow even with one pixel per point: no animation on this phone
  if (performance.now() > ctl.until + 400) { ctl.end('late'); return; } // the first picture took too long: the cover's own safety net (styles.css) is near

  ctl.state = 'play'; el.classList.add('playing');
  let start = 0, last = 0, frames = 0, L = L0, placed = '';
  const gaps = [];
  const paint = (r, t) => {
    cv.style.opacity = r.in.toFixed(3);
    words.style.opacity = (1 - seg(t, 1.15, 1.4)).toFixed(3);
    words.style.transform = `translateY(${px(-look.drift * E.out(seg(t, 0, 1.2)))})`;
    if (!L) return;
    const key = [L.x, L.y, L.w, L.h, L.r, L.u].join();
    if (key !== placed) { // the coral tile grows where the logo is, then the real logo takes over
      placed = key;
      [tile, logo].forEach((e) => { const s = e.style; s.left = px(L.x); s.top = px(L.y); s.width = px(L.w); s.height = px(L.h); s.borderRadius = L.r; });
      logo.style.padding = px((L.w - L.u * 24) / 2);
    }
    tile.style.opacity = r.tile > 0 ? '1' : '0';
    tile.style.transform = `scale(${(r.tile > 0 ? lerp(0.3, 1, E.back(r.tile)) : 0).toFixed(4)})`;
    logo.style.opacity = r.land.toFixed(3);
    logo.style.transform = `scale(${(1 + 0.1 * Math.sin(Math.PI * seg(r.land + r.open * 2, 0, 2))).toFixed(4)})`;
    if (r.open > 0) { // the app opens in a circle from the logo
      const R = E.io(r.open) * Math.hypot(W, H) * 1.02;
      let c = '';
      for (let i = 0; i <= 64; i++) { const a = (i / 64) * Math.PI * 2; c += `,${px(L.cx + Math.cos(a) * R)} ${px(L.cy + Math.sin(a) * R)}`; }
      stage.style.clipPath = `polygon(evenodd,0px 0px,${W}px 0px,${W}px ${H}px,0px ${H}px,0px 0px${c},0px 0px)`;
    }
  };
  const frame = (now) => {
    raf = 0;
    if (stopped) return;
    try {
      if (!start) start = now;
      const t = (now - start) / 1000;
      if (last) { gaps.push(now - last); if (gaps.length > 8) gaps.shift(); }
      last = now;
      if (gaps.length === 8 && dpr > 1 && gaps.slice().sort((a, b) => a - b)[4] > 40) { dpr = Math.max(1, dpr * 0.75); gaps.length = 0; ctl.stats[1] = dpr.toFixed(2) + 'x'; } // slower than 25 a second: fewer pixels
      L = logoBox(); // where it is now; never an old place: the screen may have changed to one without it
      if (t >= 1.1 && !L) { ctl.end('no logo'); return; } // a screen without the logo (the first questions): nowhere to land, so fade
      ({ W, H } = size()); look.W = W; look.H = H;
      const r = press(w, t, L, look);
      w.render(W, H, dpr);
      paint(r, t);
      ctl.stats[2] = ++frames + 'f';
      if (r.done) { ctl.done(); return; }
      raf = requestAnimationFrame(frame);
    } catch (err) { console.warn('LastSet launch animation:', err && err.message); ctl.end('error'); }
  };
  raf = requestAnimationFrame(frame);
}

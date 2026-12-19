/* LastSet exercise demos: the app's own 3D athlete does the lift on a loop, the muscles it works lit in coral, and you can
   turn it with a finger to see it from any side. An ES module the app loads only when a demo is opened.
   The athlete is the body and bones of the opening animation (launch3d.js: MakeHuman, CC0); the bar, dumbbells, bench
   and pull-up bar are drawn in code. Every picture is a pure function of time in the rep (0..1), like the opening.
   Which exercise names have a demo, their titles and form cues: body.js (Body.formOf), so the app can show the button
   without loading any of this. */
import * as THREE from './vendor/three.module.min.js';
import { loadBody } from './body3d.js';
import { loadSkin, Athlete, Barbell, steel, floorShadow } from './launch3d.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, k) => a + (b - a) * k;
const L3 = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
const sine = (x) => 0.5 - Math.cos(Math.PI * clamp(x)) / 2;
const DEG = Math.PI / 180;
/* one rep: 0 at the start, eases to 1, holds a moment, eases back */
const rep = (t, down = 0.4, hold = 0.08) => { const a = 0.06, b = a + down, c = b + hold; return t < a ? 0 : t < b ? sine((t - a) / down) : t < c ? 1 : sine(1 - (t - c) / (0.94 - c)); };
const PERIOD = 2.6; // seconds a rep

/* ---------- props ---------- */
function dumbbell(cap) {
  const g = new THREE.Group(), metal = new THREE.MeshMatcapMaterial({ matcap: cap, color: '#ffffff' }), iron = new THREE.MeshStandardMaterial({ color: '#2b2e3a', roughness: 0.55 });
  const cyl = (r, l, m, x) => { const c = new THREE.Mesh(new THREE.CylinderGeometry(r, r, l, 28), m); c.rotation.z = Math.PI / 2; c.position.x = x; g.add(c); };
  cyl(0.17, 1.5, metal, 0); // the handle, across the fist (along x)
  [-1, 1].forEach((s) => { cyl(0.66, 0.42, iron, s * 0.98); cyl(0.5, 0.12, iron, s * 1.25); cyl(0.25, 0.1, metal, s * 0.72); });
  return g;
}
function bench(incline) {
  const g = new THREE.Group(), pad = new THREE.MeshStandardMaterial({ color: '#30333f', roughness: 0.7 }), frame = new THREE.MeshStandardMaterial({ color: '#8d93a1', roughness: 0.35, metalness: 0.5 });
  const box = (w, h, d, m, x, y, z, rx = 0) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); b.rotation.x = rx; g.add(b); return b; };
  if (!incline) {
    box(2.7, 0.7, 11.4, pad, 0, 4.05, -2.4); // the pad, top at 4.4, from z -8.1 to 3.3
    box(0.5, 3.7, 0.5, frame, 0, 1.85, 1.9); box(0.5, 3.7, 0.5, frame, 0, 1.85, -6.6);
    box(3.6, 0.4, 0.6, frame, 0, 0.2, 1.9); box(3.6, 0.4, 0.6, frame, 0, 0.2, -6.6); box(0.4, 0.4, 8.5, frame, 0, 0.2, -2.35);
  } else {
    box(2.7, 0.7, 3.4, pad, 0, 4.05, 1.6); // the seat
    const a = incline * DEG, back = box(2.7, 0.7, 8.6, pad, 0, 0, 0, a); // the back rises from the seat's back edge, its face towards the athlete
    back.position.set(0, 4.4 + Math.sin(a) * 4.3 - Math.cos(a) * 0.35, -0.1 - Math.cos(a) * 4.3 - Math.sin(a) * 0.35);
    box(0.5, 3.7, 0.5, frame, 0, 1.85, 1.6); box(0.5, 5.5, 0.5, frame, 0, 2.6, -3.4, -0.35);
    box(3.6, 0.4, 0.6, frame, 0, 0.2, 1.9); box(3.6, 0.4, 0.6, frame, 0, 0.2, -4.6); box(0.4, 0.4, 6.4, frame, 0, 0.2, -1.35);
  }
  return g;
}
function pullupBar(cap, y) {
  const g = new THREE.Group(), metal = new THREE.MeshMatcapMaterial({ matcap: cap, color: '#ffffff' }), post = new THREE.MeshStandardMaterial({ color: '#30333f', roughness: 0.5 });
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 12, 28), metal); bar.rotation.z = Math.PI / 2; bar.position.y = y; g.add(bar);
  [-1, 1].forEach((s) => { const p = new THREE.Mesh(new THREE.BoxGeometry(0.5, y + 0.4, 0.5), post); p.position.set(s * 6.1, (y + 0.4) / 2, 0); g.add(p); const f = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.3, 4), post); f.position.set(s * 6.1, 0.15, 0); g.add(f); });
  return g;
}
const BAR = { inner: 6.3, sleeve: 2.2, clamp: 6.95, plates: [{ n: 'big', x: 7.3, r: 2.25, w: 0.54, logo: 'in' }, { n: 'small', x: 7.85, r: 1.5, w: 0.34, logo: 'out' }] };

/* ---------- where the body is after a pose (model space) ---------- */
const at = (m, name) => m.bones[m.names.indexOf(name)].position.clone();
const dirOf = (m, name, v) => v.clone().applyQuaternion(m.bones[m.names.indexOf(name)].quaternion);

/* ---------- the exercises: setup (props), view (camera), frame(t) -> pose, props ----------
   pose: see Athlete.pose in launch3d.js. hand = the grip point. Mirrored: x is outwards on both sides. */
const HANG = 5.05; // shoulder to grip with the arm hanging straight
const FORMS = {
  squat: {
    props: ['bar'], view: { yaw: 55, pitch: 8, cy: 10, h: 22 }, muscles: { Legs: 1, Back: 0.45, Abs: 0.35 },
    frame(t, man) {
      const k = rep(t, 0.42, 0.06), base = { hips: [-3.6 * k, -2.0 * k], lean: 6 + 34 * k, neck: -6 * k, stance: 1.8, fist: 1, knee: [0.45, 0, 1] };
      man.pose(Object.assign({ hand: [3.3, 14, -1], handDir: [0, 1, 0], palm: [0, 0, 1], pole: [0.5, -1, -0.6] }, base));
      const neck = at(man, 'neck'), back = dirOf(man, 'chest', V(0, 0, -1)), up = dirOf(man, 'chest', V(0, 1, 0));
      const bar = neck.clone().addScaledVector(up, -0.75).addScaledVector(back, 1.05);
      return { pose: Object.assign(base, { hand: [3.35, bar.y + 0.05, bar.z + 0.15], handDir: [0.1, 0.55, 0.85], palm: [0, -0.6, -0.8], pole: [0.55, -1, -0.7] }), bar: { pos: bar } };
    },
  },
  rdl: {
    props: ['bar'], view: { yaw: 75, pitch: 6, cy: 9.5, h: 21 }, muscles: { Legs: 1, Back: 0.8, Arms: 0.25 },
    frame(t, man) {
      const k = rep(t, 0.44, 0.06), base = { tilt: 70 * k, hips: [-1.0 * k, -2.85 * k], lean: -4 * k, neck: -6 * k, stance: 1.3, fist: 1, knee: [0.25, 0, 1] };
      man.pose(Object.assign({ hand: [2.4, 9, 0.5], handDir: [0, -1, 0], palm: [0, 0, -1], pole: [0.6, 0, -1] }, base));
      const s = at(man, 'uarm.l'), hand = [Math.abs(s.x) + 0.15, s.y - HANG, s.z + 0.2];
      return { pose: Object.assign(base, { hand, handDir: [0, -1, 0.2], palm: [0, 0.15, -1], pole: [0.7, 0.2, -1] }), bar: { pos: V(0, hand[1], hand[2]) } };
    },
  },
  deadlift: {
    props: ['bar'], view: { yaw: 75, pitch: 6, cy: 9, h: 22.5 }, muscles: { Legs: 1, Back: 1, Arms: 0.3, Abs: 0.3 },
    frame(t, man) {
      const k = 1 - rep(1 - t, 0.44, 0.06); // starts on the floor, stands up, back down
      const d = 1 - k, base = { tilt: 60 * d, hips: [-3.85 * d, -3.05 * d], lean: -3 * d, neck: -12 * d, stance: 1.4, fist: 1, knee: [0.5, 0, 1] };
      man.pose(Object.assign({ hand: [2.4, 9, 0.5], handDir: [0, -1, 0], palm: [0, 0, -1], pole: [0.6, 0, -1] }, base));
      const s = at(man, 'uarm.l'), hand = [Math.abs(s.x) + 0.3, Math.max(2.3, s.y - HANG), Math.max(s.z + 0.15, 0.85)];
      return { pose: Object.assign(base, { hand, handDir: [0, -1, 0.2], palm: [0, 0.15, -1], pole: [0.7, 0.2, -1] }), bar: { pos: V(0, hand[1], hand[2]) } };
    },
  },
  bench: {
    props: ['bar', 'bench'], view: { yaw: 40, pitch: 22, cy: 6.2, cz: -1.5, h: 14, w: 17 }, muscles: { Chest: 1, Arms: 0.6, Shoulders: 0.5 },
    frame(t) {
      const k = rep(t, 0.42, 0.06); // 0 arms locked out, 1 the bar on the chest
      const hand = L3([3.25, 10.55, -2.25], [3.25, 7.0, -1.15], k);
      return {
        pose: { tilt: -90, hips: [-3.95, 1.95], lean: -6, neck: 8, hand, handDir: [0, lerp(0.95, 0.75, k), -0.3], palm: [0, 0.1, 1], pole: [0.9, -0.55, 0.45], fist: 1, foot: [2.3, 0.7, 6.9], knee: [0.25, 1, 0.5] },
        bar: { pos: V(0, hand[1], hand[2]) },
      };
    },
  },
  incline: {
    props: ['bar', 'incline'], view: { yaw: 45, pitch: 16, cy: 7.6, cz: -1, h: 16, w: 17 }, muscles: { Chest: 1, Shoulders: 0.6, Arms: 0.55 },
    frame(t) {
      const k = rep(t, 0.42, 0.06), hand = L3([3.25, 12.8, -2.5], [3.25, 8.65, -1.45], k);
      return {
        pose: { tilt: -56, hips: [-4.15, 0.75], lean: -4, neck: 6, hand, handDir: [0, 0.9, -0.35], palm: [0, 0.25, 1], pole: [0.9, -0.55, 0.45], fist: 1, foot: [2.3, 0.7, 6.2], knee: [0.25, 1, 0.5] },
        bar: { pos: V(0, hand[1], hand[2]) },
      };
    },
  },
  press: {
    props: ['dumbbells'], view: { yaw: 25, pitch: 6, cy: 12, h: 23 }, muscles: { Shoulders: 1, Arms: 0.6, Chest: 0.3 },
    frame(t) {
      const k = rep(t, 0.4, 0.08); // 0 at the shoulders, 1 overhead
      const hand = L3([3.45, 15.35, 0.8], [2.4, 19.5, 0.3], k);
      return { pose: { hand, handDir: [0, 1, 0.1], palm: [0, 0.1, 1], pole: [1, -0.55, 0.15], fist: 1, shrug: 8 * k, stance: 1.45 }, bells: { pos: hand, along: 'x' } };
    },
  },
  lateral: {
    props: ['dumbbells'], view: { yaw: 12, pitch: 6, cy: 11, h: 23 }, muscles: { Shoulders: 1, Back: 0.3 },
    frame(t) {
      const k = rep(t, 0.38, 0.1), th = lerp(10, 86, k) * DEG, d = [Math.sin(th), -Math.cos(th), 0.16];
      const hand = [2.17 + 4.95 * d[0], 13.75 + 4.95 * d[1], 0.4 + 4.95 * d[2] * 0.4];
      return { pose: { hand, handDir: d, palm: [-Math.cos(th), -Math.sin(th), 0.05], pole: [0.15, 1, -0.35], fist: 1, stance: 1.4 }, bells: { pos: hand, along: 'z' } };
    },
  },
  front: {
    props: ['dumbbells'], view: { yaw: 55, pitch: 6, cy: 11, h: 23 }, muscles: { Shoulders: 1, Chest: 0.3 },
    frame(t) {
      const k = rep(t, 0.38, 0.1), th = lerp(12, 88, k) * DEG, d = [0.06, -Math.cos(th), Math.sin(th)];
      const hand = [2.3 + 4.95 * d[0], 13.75 + 4.95 * d[1], 0.3 + 4.95 * d[2]];
      return { pose: { hand, handDir: d, palm: [0, -Math.sin(th), -Math.cos(th)], pole: [1, 0.2, -0.2], fist: 1, stance: 1.4 }, bells: { pos: hand, along: 'x' } };
    },
  },
  curl: {
    props: ['dumbbells'], view: { yaw: 40, pitch: 6, cy: 11, h: 22 }, muscles: { Arms: 1, Shoulders: 0.2 },
    frame(t) {
      const k = rep(t, 0.4, 0.08), ph = lerp(14, 138, k) * DEG, d = [0, -Math.cos(ph), Math.sin(ph)];
      const E = [2.4, 11.2, 0.35], hand = [E[0] + 0.15, E[1] + 3.45 * d[1], E[2] + 3.45 * d[2]];
      return { pose: { hand, handDir: d, palm: [0, Math.sin(ph), Math.cos(ph)], pole: [0.2, -0.35, -1], fist: 1, stance: 1.4 }, bells: { pos: hand, along: 'x' } };
    },
  },
  row: {
    props: ['bar'], view: { yaw: 78, pitch: 6, cy: 9.5, h: 21 }, muscles: { Back: 1, Arms: 0.6, Shoulders: 0.4 },
    frame(t, man) {
      const k = rep(t, 0.36, 0.1), base = { tilt: 52, hips: [-1.35, -2.25], lean: -2, neck: -8, stance: 1.4, fist: 1, knee: [0.3, 0, 1] };
      man.pose(Object.assign({ hand: [2.4, 9, 0.5], handDir: [0, -1, 0], palm: [0, 0, -1], pole: [0.6, 0, -1] }, base));
      const s = at(man, 'uarm.l'), b = at(man, 'belly'), f = dirOf(man, 'belly', V(0, 0, 1));
      const low = [Math.abs(s.x) + 0.35, s.y - HANG, s.z + 0.3], high = [2.75, b.y + f.y * 1.75 + 0.2, b.z + f.z * 1.75];
      const hand = L3(low, high, k);
      return { pose: Object.assign(base, { hand, handDir: [0, -1, 0.25], palm: [0, 0.2, -1], pole: [0.45, 0.75, -1] }), bar: { pos: V(0, hand[1], hand[2]) } };
    },
  },
  shrug: {
    props: ['dumbbells'], view: { yaw: 30, pitch: 6, cy: 11, h: 22 }, muscles: { Shoulders: 1, Back: 0.6, Arms: 0.2 },
    frame(t) {
      const k = rep(t, 0.3, 0.16), hand = [2.6, 8.55 + 0.75 * k, 0.5];
      return { pose: { hand, shrug: 26 * k, handDir: [0, -1, 0.05], palm: [-1, 0, 0], pole: [0.3, 0, -1], fist: 1, stance: 1.4 }, bells: { pos: hand, along: 'z' } };
    },
  },
  pushup: {
    props: [], view: { yaw: 70, pitch: 12, cy: 3.6, cz: 2, h: 9, w: 20 }, muscles: { Chest: 1, Arms: 0.6, Shoulders: 0.5, Abs: 0.4 },
    frame(t) {
      // the body is a plank turning around the toes; the hands stay on the floor
      const k = rep(t, 0.4, 0.06), th = lerp(71, 84.5, k) * DEG, zf = -6.2, L = 8.75;
      const hip = V(0, 0.75 + L * Math.cos(th), zf + L * Math.sin(th));
      const sh = (a) => V(2.17, hip.y + 4.34 * Math.cos(a) - 0.11 * Math.sin(a), hip.z + 4.34 * Math.sin(a) + 0.11 * Math.cos(a));
      const mid = sh(78 * DEG), hand = [3.05, 0.42, mid.z - 0.25];
      return { pose: { tilt: th / DEG, hips: [hip.y - 9.47, hip.z - 0.07], neck: -10, hand, handDir: [0, 0.05, 1], palm: [0, -1, 0.05], pole: [0.7, 0.25, -1], fist: 0.15, foot: [0.95, 0.8, zf], knee: [0, -1, 0.2], toe: 64 } };
    },
  },
  pullup: {
    props: ['pullup'], view: { yaw: 160, pitch: 4, cy: 13.5, h: 25 }, muscles: { Back: 1, Arms: 0.7, Shoulders: 0.3 },
    frame(t) {
      const k = rep(t, 0.4, 0.08), hip = V(0, lerp(12.2, 15.4, k), lerp(-0.45, -0.9, k));
      return { pose: { hips: [hip.y - 9.47, hip.z - 0.07], lean: lerp(-4, -12, k), neck: lerp(0, -14, k), hand: [3.35, 21.6, 0], handDir: [0, 1, 0.15], palm: [0, 0.05, 1], pole: [1, -0.9, -0.15], fist: 1, foot: [0.85, hip.y - 8.1, hip.z - 1.5], knee: [0.15, 0, 1], toe: 35 } };
    },
  },
};
export const KEYS = Object.keys(FORMS);

/* ---------- the player ---------- */
export async function mountForm(el, key, opts = {}) {
  const F = FORMS[key]; if (!F) throw new Error('no demo for ' + key);
  const [body, skin] = await Promise.all([loadBody(), loadSkin()]);
  if (!el.isConnected) return null;
  const light = document.documentElement.getAttribute('data-theme') !== 'dark';
  const gl = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  gl.setClearColor(0, 0); gl.toneMapping = THREE.ACESFilmicToneMapping; gl.toneMappingExposure = 1.05;
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(28, 1, 1, 400);
  const dl = (c, i, x, y, z) => { const l = new THREE.DirectionalLight(c, i); l.position.set(x, y, z); return l; }; // the recovery map's lights
  scene.add(new THREE.HemisphereLight(0xf2f4fa, 0x3a3b46, 1.05), dl(0xfffaf4, 2.5, -7, 13, 11), dl(0xdfe6ff, 0.55, 10, 3, 9), dl(0xd6deff, 1.9, 8, 12, -13), dl(0xffe3e8, 0.9, -10, 8, -12));
  const man = new Athlete(body, skin), cap = steel(light);
  scene.add(man.mesh, floorShadow(light));
  let bar = null, bells = null;
  if (F.props.includes('bar')) { bar = new Barbell(light); bar.set(BAR); scene.add(bar.group); }
  if (F.props.includes('dumbbells')) { bells = [dumbbell(cap), dumbbell(cap)]; scene.add(...bells); }
  if (F.props.includes('bench')) scene.add(bench(0));
  if (F.props.includes('incline')) scene.add(bench(34));
  if (F.props.includes('pullup')) scene.add(pullupBar(cap, 21.6));
  const tones = {}; Object.keys(F.muscles).forEach((g) => { tones[g] = F.muscles[g]; });
  el.appendChild(gl.domElement); gl.domElement.className = 'form3d-canvas';

  let yaw = F.view.yaw, pitch = F.view.pitch, t0 = performance.now(), fixed = null, live = true, spin = !opts.still;
  const draw = (t) => {
    const f = F.frame(t, man);
    man.pose(f.pose);
    const effort = 0.78 + 0.22 * Math.sin(Math.PI * clamp(t / 0.94)); // the working muscles glow a little more mid-rep
    const k = {}; Object.keys(tones).forEach((g) => { k[g] = tones[g] * effort; }); man.tone(k);
    if (bar && f.bar) bar.group.position.copy(f.bar.pos);
    if (bells && f.bells) bells.forEach((b, i) => { const s = i ? -1 : 1, p = f.bells.pos; b.position.set(s * p[0], p[1], p[2]); b.rotation.set(0, f.bells.along === 'z' ? Math.PI / 2 : 0, 0); });
    const r = el.getBoundingClientRect(), w = Math.max(80, Math.round(r.width)), h = Math.max(80, Math.round(r.height));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (gl.getPixelRatio() !== dpr) gl.setPixelRatio(dpr);
    if (gl.domElement.width !== Math.floor(w * dpr) || gl.domElement.height !== Math.floor(h * dpr)) gl.setSize(w, h, false);
    // frame the movement: its height fills the picture (or its width, on a narrow one)
    cam.aspect = w / h; const half = Math.max(F.view.h / 2, (F.view.w || F.view.h * 0.78) / 2 / cam.aspect), dist = half / Math.tan((cam.fov / 2) * DEG);
    const cx = Math.sin(yaw * DEG) * Math.cos(pitch * DEG), cz = Math.cos(yaw * DEG) * Math.cos(pitch * DEG);
    const target = V(0, F.view.cy, F.view.cz || 0);
    cam.position.set(target.x + cx * dist, target.y + Math.sin(pitch * DEG) * dist, target.z + cz * dist); cam.lookAt(target); cam.updateProjectionMatrix();
    gl.render(scene, cam);
  };
  const loop = (now) => {
    if (!live) return;
    if (!el.isConnected) { dispose(); return; } // the sheet was closed
    if (spin && !dragging) yaw += 0.06;
    draw(fixed != null ? fixed : (((now - t0) / 1000) / PERIOD) % 1);
    requestAnimationFrame(loop);
  };
  // turn it with a finger or the mouse
  let dragging = null;
  const cv = gl.domElement;
  cv.style.touchAction = 'none';
  const on = {
    pointerdown: (e) => { dragging = { x: e.clientX, y: e.clientY, yaw, pitch }; spin = false; cv.setPointerCapture(e.pointerId); },
    pointermove: (e) => { if (!dragging) return; yaw = dragging.yaw - (e.clientX - dragging.x) * 0.5; pitch = clamp(dragging.pitch + (e.clientY - dragging.y) * 0.3, -8, 45); },
    pointerup: () => { dragging = null; },
    pointercancel: () => { dragging = null; },
  };
  Object.keys(on).forEach((n) => cv.addEventListener(n, on[n]));
  function dispose() {
    if (!live) return; live = false;
    Object.keys(on).forEach((n) => cv.removeEventListener(n, on[n]));
    scene.traverse((o) => { if (o.geometry) o.geometry.dispose(); [].concat(o.material || []).forEach((m) => { Object.values(m).forEach((v) => { if (v && v.isTexture) v.dispose(); }); m.dispose(); }); });
    man.mesh.skeleton.dispose(); gl.dispose(); gl.forceContextLoss(); cv.remove();
  }
  requestAnimationFrame(loop);
  return {
    dispose,
    // for pictures and tests: hold one moment of the rep (0..1), from a chosen side
    seek(t, y, p) { fixed = t; spin = false; if (y != null) yaw = y; if (p != null) pitch = p; draw(t); },
  };
}

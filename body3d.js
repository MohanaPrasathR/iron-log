/* LastSet 3D body (ES module, loaded on demand): the muscle picker, the turning intro figure and the
   body-type mannequins. The body comes from models/body.bin, built by tools/build-body.mjs from the
   MakeHuman base mesh, shape targets and skeleton weights (CC0). Rendering: three.js (MIT), one shared canvas.
   The muscles (abs, chest, deltoids, quads...) are modelled per pixel as a height field on the body map, and the colour
   of each muscle group, the shorts and their hems are drawn per pixel too, so every edge stays clean at any size. */
import * as THREE from './vendor/three.module.min.js';

export const GROUPS = ['Chest', 'Back', 'Shoulders', 'Arms', 'Legs', 'Abs'];
const SHAPE = { muscular: 0, ecto: 1, meso: 2, endo: 3 };
const DEF_AMOUNT = { muscular: 1, ecto: 0.45, meso: 0.85, endo: 0.28 }; // how much definition shows through
const COLORS = { skin: '#b4b5bb', shorts: '#26272e', pick: '#ff5c7a', hover: '#ff9db0' }; // picked = the app's coral
// recovery map: teal = fresh, amber = recovering, coral = tired (the same order as the bars beside it)
const HEAT = { ok: '#1fc4ae', mid: '#f4a93f', low: '#f2496f' };

/* ---------- the body file ---------- */
let bodyPromise = null;
export function loadBody() {
  if (!bodyPromise) {
    bodyPromise = fetch(new URL('models/body.bin', document.baseURI)).then((r) => {
      if (!r.ok) throw new Error('body model ' + r.status);
      return r.arrayBuffer();
    }).then(parse);
    bodyPromise.catch(() => { bodyPromise = null; });
  }
  return bodyPromise;
}
function parse(ab) {
  const dv = new DataView(ab);
  if (String.fromCharCode(dv.getUint8(0), dv.getUint8(1), dv.getUint8(2), dv.getUint8(3)) !== 'LSB3') throw new Error('not a body file');
  const n = dv.getUint32(4, true), ni = dv.getUint32(8, true), ns = dv.getUint32(12, true), scale = dv.getFloat32(16, true);
  let o = 24;
  const take = (bytes) => { const b = ab.slice(o, o + bytes); o += bytes; return b; }; // aligned copies
  const shapes = [];
  for (let s = 0; s < ns; s++) {
    const q = new Int16Array(take(n * 6)), p = new Float32Array(n * 3);
    for (let i = 0; i < n * 3; i++) p[i] = q[i] * scale;
    shapes.push(p);
  }
  const index = new Uint16Array(take(ni * 2));
  const group = new Uint8Array(take(n)), paint = new Uint8Array(take(n));
  const lq = new Int8Array(take(n * 4)), limb = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) { limb[i * 4] = lq[i * 4]; limb[i * 4 + 1] = lq[i * 4 + 1] / 100; limb[i * 4 + 2] = lq[i * 4 + 2] / 127; limb[i * 4 + 3] = lq[i * 4 + 3] / 127; }
  const dq = new Uint8Array(take(n)), defW = new Float32Array(n);
  for (let i = 0; i < n; i++) defW[i] = dq[i] / 255;
  const cq = new Int16Array(take(n * 4)), chart = new Float32Array(n * 2);
  for (let i = 0; i < n * 2; i++) chart[i] = cq[i] * scale;
  const mus = new Uint8Array(take(n * 6)), musA = new Uint8Array(n * 3), musB = new Uint8Array(n * 3); // how much each group covers a point
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { musA[i * 3 + k] = mus[i * 6 + k]; musB[i * 3 + k] = mus[i * 6 + 3 + k]; }
  const jl = new DataView(take(4)).getUint32(0, true);
  const L = JSON.parse(new TextDecoder().decode(take(jl)));
  return { n, index, shapes, group, paint, limb, defW, chart, musA, musB, L };
}

/* ---------- one renderer, moved into whichever view is showing ---------- */
let R = null;
export function supported() {
  try { const c = document.createElement('canvas'); return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl'))); } catch (e) { return false; }
}
function renderer() {
  if (!R) {
    R = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    R.toneMapping = THREE.ACESFilmicToneMapping;
    R.toneMappingExposure = 1.05;
    R.setClearColor(0x000000, 0);
    R.domElement.className = 'body3d-canvas';
  }
  return R;
}
/* sharpness: still pictures may use every pixel of the screen, moving figures at most two per point. CSS keeps the canvas
   at 100% of its box. */
function resize(R0, w, h, most) {
  const r = Math.min(window.devicePixelRatio || 1, most);
  if (R0.getPixelRatio() !== r) R0.setPixelRatio(r);
  if (R0.domElement.width !== Math.floor(w * r) || R0.domElement.height !== Math.floor(h * r)) R0.setSize(w, h, false);
}
/* a soft shadow on the floor, so the figures stand somewhere */
let shade = null;
function shadowAt(x, w) {
  if (!shade) {
    const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), q = g.createRadialGradient(64, 64, 4, 64, 64, 64);
    q.addColorStop(0, 'rgba(10,12,20,.62)'); q.addColorStop(0.45, 'rgba(10,12,20,.28)'); q.addColorStop(1, 'rgba(10,12,20,0)');
    g.fillStyle = q; g.fillRect(0, 0, 128, 128); shade = new THREE.CanvasTexture(c);
  }
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, w * 0.8), new THREE.MeshBasicMaterial({ map: shade, transparent: true, depthWrite: false, toneMapped: false }));
  m.rotation.x = -Math.PI / 2; m.position.set(x, 0.01, 0); m.renderOrder = -1;
  return m;
}
function studio(scene) {
  scene.add(new THREE.HemisphereLight(0xf2f4fa, 0x3a3b46, 1.05));
  const key = new THREE.DirectionalLight(0xfffaf4, 2.5); key.position.set(-7, 13, 11); scene.add(key);
  const fill = new THREE.DirectionalLight(0xdfe6ff, 0.55); fill.position.set(10, 3, 9); scene.add(fill);
  const rim = new THREE.DirectionalLight(0xd6deff, 1.9); rim.position.set(8, 12, -13); scene.add(rim);
  const rim2 = new THREE.DirectionalLight(0xffe3e8, 0.9); rim2.position.set(-10, 8, -12); scene.add(rim2);
}

/* ---------- the muscles: a height field (world units) on the body map ----------
   Every muscle is a low dome; where two domes meet a crease forms by itself, the way it does on a lean body.
   Torso: p = (|x|, y) of the body map. Limbs: t = along the bone (0..1), th = around it (0 front, +1.57 outer, 3.14 back). */
const f = (v) => (Math.round(v * 1000) / 1000).toFixed(3);
function definitionGLSL(L) {
  return `
uniform float uDef; uniform vec3 uTone[6]; uniform vec3 uSkin; uniform vec3 uShorts;
varying vec4 vLimb; varying float vDefW; varying vec2 vChart; varying vec3 vObjN; varying vec3 vMusA; varying vec3 vMusB; varying float vPaint;
#define LS_PL ${f(L.pecLow)}
#define LS_NV ${f(L.navelY)}
#define LS_ST ${f(L.shortsTop)}
#define LS_CL ${f(L.clavY)}
#define LS_WA ${f(L.waist)}
#define LS_HE ${f(L.hem)}
float gv(float d, float w) { return exp(-(d * d) / (w * w)); }
float sdg(vec2 p, vec2 a, vec2 b) { vec2 pa = p - a, ba = b - a; return length(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0)); }
float win(float v, float a, float b, float s) { return smoothstep(a - s, a + s, v) * (1.0 - smoothstep(b - s, b + s, v)); }
float adiff(float a, float b) { return atan(sin(a - b), cos(a - b)); }
float umk(float a, float b, float k) { float h = max(k - abs(a - b), 0.0) / k; return max(a, b) + h * h * k * 0.25; } // two muscles side by side, k = how much they melt together
float um(float a, float b) { return umk(a, b, 0.014); }
// a muscle belly: centre, half sizes, turned by a (radians)
float dome(vec2 p, vec2 c, vec2 r, float a, float H) { vec2 q = p - c; float s = sin(a), o = cos(a); q = vec2(o * q.x + s * q.y, -s * q.x + o * q.y) / r; float d = min(1.0, dot(q, q)); return H * (1.0 - d * d); }
// a squarer belly (the six-pack)
float slab(vec2 p, vec2 c, vec2 r, float H) { vec2 q = abs((p - c) / r); float d = min(1.0, q.x * q.x * q.x + q.y * q.y * q.y); return H * (1.0 - d * d); }
// a belly on a limb
float belly(float t, float th, float tc, float tr, float c, float cr, float H) { return dome(vec2(adiff(th, c) / cr, (t - tc) / tr), vec2(0.0), vec2(1.0), 0.0, H); }

float torsoFront(vec2 p) {
  float h = 0.0;
  // chest: the big lower part and the upper part that runs to the collarbone
  h = um(h, dome(p, vec2(0.95, LS_PL + 0.52), vec2(1.00, 0.66), 0.16, 0.100));
  h = umk(h, dome(p, vec2(1.02, LS_PL + 1.04), vec2(1.12, 0.54), -0.08, 0.084), 0.05);
  // collarbone
  h = um(h, 0.045 * gv(sdg(p, vec2(0.14, LS_CL - 0.06), vec2(1.55, LS_CL + 0.12)), 0.09));
  // six-pack: the tendons between the rows curve up to the outside; one long pair below the navel
  vec2 a = vec2(p.x, p.y - 0.10 * p.x * p.x);
  h = um(h, slab(a, vec2(0.36, LS_PL - 0.37), vec2(0.41, 0.31), 0.066));
  h = um(h, slab(a, vec2(0.36, LS_PL - 0.89), vec2(0.41, 0.31), 0.068));
  h = um(h, slab(a, vec2(0.35, LS_PL - 1.42), vec2(0.40, 0.32), 0.064));
  h = um(h, slab(a, vec2(0.32, LS_PL - 2.22), vec2(0.36, 0.62), 0.050));
  // ribs: the fingers of the serratus, then the slabs of the oblique
  for (int k = 0; k < 4; k++) { float y = LS_PL + 0.04 - float(k) * 0.36; h = um(h, dome(p, vec2(1.50 - 0.06 * float(k), y), vec2(0.40, 0.19), 0.50, 0.052)); }
  h = um(h, dome(p, vec2(1.05, LS_PL - 0.95), vec2(0.40, 0.80), -0.16, 0.046));
  h = um(h, dome(p, vec2(1.06, LS_NV + 0.10), vec2(0.46, 0.66), -0.42, 0.060));
  // the V down to the waistband
  h -= 0.045 * gv(sdg(p, vec2(1.20, LS_NV + 0.02), vec2(0.50, LS_WA - 0.35)), 0.08);
  return h;
}
float torsoBack(vec2 p) {
  float h = 0.0;
  // trapezius: a kite from the neck to the shoulder blades and down the spine
  h = um(h, dome(p, vec2(0.62, LS_CL + 0.05), vec2(1.10, 0.36), -0.16, 0.060));
  h = um(h, dome(p, vec2(0.34, LS_CL - 0.98), vec2(0.40, 1.05), 0.22, 0.052));
  // shoulder blade: infraspinatus and teres
  h = um(h, dome(p, vec2(1.24, LS_CL - 0.66), vec2(0.56, 0.33), -0.42, 0.066));
  h = um(h, dome(p, vec2(1.46, LS_CL - 1.12), vec2(0.46, 0.21), -0.62, 0.052));
  // lats: the wing from the armpit to the waist
  h = um(h, dome(p, vec2(1.16, LS_PL - 0.18), vec2(0.62, 1.22), -0.34, 0.072));
  // the two columns of the lower back
  h = um(h, dome(p, vec2(0.30, LS_NV + 0.42), vec2(0.27, 1.45), 0.02, 0.062));
  h = um(h, dome(p, vec2(0.96, LS_NV + 0.02), vec2(0.42, 0.50), -0.35, 0.036));
  h -= 0.040 * gv(p.x, 0.085) * win(p.y, LS_ST - 0.3, LS_CL + 0.2, 0.2); // spine
  return h;
}
float upperArm(float t, float th) {
  float h = 0.0;
  // the three heads of the deltoid, meeting in a point on the outer side
  h = um(h, belly(t, th, 0.06, 0.40, 1.50, 0.62, 0.078));
  h = um(h, belly(t, th, 0.05, 0.31, 0.42, 0.62, 0.066));
  h = um(h, belly(t, th, 0.05, 0.31, 2.60, 0.62, 0.066));
  // biceps in two heads, the brachialis beside them
  h = um(h, belly(t, th, 0.60, 0.33, 0.12, 0.46, 0.078));
  h = um(h, belly(t, th, 0.60, 0.32, -0.62, 0.42, 0.070));
  h = um(h, belly(t, th, 0.70, 0.25, 1.05, 0.40, 0.045));
  // triceps: outer and long head, the flat tendon between them above the elbow
  h = um(h, belly(t, th, 0.50, 0.31, 2.12, 0.50, 0.072));
  h = um(h, belly(t, th, 0.54, 0.36, -2.62, 0.62, 0.070));
  h = um(h, belly(t, th, 0.74, 0.20, -1.85, 0.40, 0.045));
  return h;
}
float foreArm(float t, float th) {
  float h = 0.0;
  h = um(h, belly(t, th, 0.20, 0.36, 0.72, 0.50, 0.064));   // brachioradialis
  h = um(h, belly(t, th, 0.30, 0.36, 1.72, 0.52, 0.054));   // extensors
  h = um(h, belly(t, th, 0.32, 0.32, 2.62, 0.42, 0.040));
  h = um(h, belly(t, th, 0.26, 0.36, -0.55, 0.62, 0.060));  // flexors
  h = um(h, belly(t, th, 0.30, 0.36, -1.75, 0.58, 0.050));
  return h;
}
float thigh(float t, float th) {
  float h = 0.0;
  h = um(h, belly(t, th, 0.48, 0.36, 0.12, 0.36, 0.085));   // rectus femoris
  h = um(h, belly(t, th, 0.56, 0.36, 0.98, 0.56, 0.090));   // outer quad
  h = um(h, belly(t, th, 0.78, 0.15, -0.58, 0.44, 0.082));  // teardrop above the knee
  h = um(h, belly(t, th, 0.40, 0.32, -0.95, 0.46, 0.050));  // inner thigh
  h = um(h, belly(t, th, 0.62, 0.34, 2.45, 0.50, 0.078));   // hamstrings, outer and inner
  h = um(h, belly(t, th, 0.62, 0.34, -2.55, 0.52, 0.074));
  h = um(h, belly(t, th, 1.00, 0.075, 0.0, 0.50, 0.050));   // kneecap
  h -= 0.020 * gv(adiff(th, 1.62), 0.11) * win(t, 0.4, 0.92, 0.08); // the tendon down the outer side
  return h;
}
float shin(float t, float th) {
  float h = 0.0;
  h = um(h, belly(t, th, 0.27, 0.215, 2.58, 0.60, 0.100));  // the two heads of the calf
  h = um(h, belly(t, th, 0.29, 0.235, -2.58, 0.60, 0.106));
  h = um(h, belly(t, th, 0.46, 0.24, 1.75, 0.34, 0.050));   // soleus, both sides
  h = um(h, belly(t, th, 0.46, 0.24, -1.75, 0.34, 0.050));
  h = um(h, belly(t, th, 0.32, 0.30, 0.62, 0.40, 0.056));   // shin muscle
  h = um(h, belly(t, th, 0.0, 0.075, 0.0, 0.50, 0.050));    // kneecap
  return h;
}
float defHeight() {
  if (vDefW < 0.004 || uDef < 0.001 || vPaint > 0.5) return 0.0;
  float seg = floor(vLimb.x + 0.5), h = 0.0;
  if (seg < 0.5) {
    vec3 nn = normalize(vObjN); vec2 p = vec2(abs(vChart.x), vChart.y); float b = smoothstep(-0.22, 0.22, nn.z);
    if (b > 0.0) h += torsoFront(p) * b;
    if (b < 1.0) h += torsoBack(p) * (1.0 - b);
  } else {
    float th = atan(vLimb.w, vLimb.z), t = vLimb.y;
    h = seg < 1.5 ? upperArm(t, th) : seg < 2.5 ? foreArm(t, th) : seg < 3.5 ? thigh(t, th) : shin(t, th);
  }
  return h * vDefW;
}
/* the shorts: where they begin and end, and a soft waistband */
float waistY() { return LS_WA - 0.05 - 0.07 * smoothstep(-0.5, 0.5, normalize(vObjN).z); }
float hemY() { return LS_HE + 0.05 + 0.05 * abs(vChart.x); }
vec3 bodyColor(float h, float slope) {
  if (vPaint > 0.5 && vPaint < 1.5) {
    float top = waistY() - vChart.y, low = vChart.y - hemY();
    vec3 c = uShorts;
    c = mix(c, uShorts * 1.9 + 0.012, 1.0 - smoothstep(0.23, 0.25, top));          // waistband
    c = mix(c, uShorts * 0.45, gv(top - 0.25, 0.022) + gv(low - 0.14, 0.018));     // its seam, and the stitched hem
    return c;
  }
  // the group with the most say wins; raised to a power so the border is crisp but not jagged
  vec3 a = vMusA, b = vMusB; float none = max(0.0, 1.0 - dot(a, vec3(1.0)) - dot(b, vec3(1.0)));
  a = pow(a, vec3(14.0)); b = pow(b, vec3(14.0)); none = pow(none, 14.0);
  float sum = dot(a, vec3(1.0)) + dot(b, vec3(1.0)) + none + 1e-7;
  vec3 c = (uTone[0] * a.x + uTone[1] * a.y + uTone[2] * a.z + uTone[3] * b.x + uTone[4] * b.y + uTone[5] * b.z + uSkin * none) / sum;
  // the tops of the muscles catch a little light, the steep sides between them sit in shadow
  c *= 0.94 + 0.10 * smoothstep(0.0, 0.07, h) * uDef - 0.34 * smoothstep(0.16, 0.85, slope) * uDef;
  // the skin darkens where the shorts touch it
  float seg = floor(vLimb.x + 0.5), up = vChart.y - waistY(), dn = hemY() - vChart.y;
  if (seg < 0.5) c *= 1.0 - 0.45 * gv(up, 0.06) * step(0.0, up);
  if (seg > 2.5) c *= 1.0 - 0.40 * gv(dn, 0.07) * step(0.0, dn);
  return c;
}
// how the height changes along the skin (Mikkelsen, "Bump mapping unparametrized surfaces on the GPU")
vec3 heightGrad(vec3 surfPos, vec3 surfNorm, float h) {
  vec3 sx = dFdx(surfPos), sy = dFdy(surfPos);
  vec3 r1 = cross(sy, surfNorm), r2 = cross(surfNorm, sx);
  float det = dot(sx, r1);
  return sign(det) * (dFdx(h) * r1 + dFdy(h) * r2) / max(abs(det), 1e-9);
}
`;
}
export function bodyMaterial(body, defAmount) {
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.52, metalness: 0 });
  const u = { uDef: { value: defAmount }, uTone: { value: GROUPS.map(() => new THREE.Color(COLORS.skin)) }, uSkin: { value: new THREE.Color(COLORS.skin) }, uShorts: { value: new THREE.Color(COLORS.shorts) } };
  mat.userData = u;
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aLimb; attribute float aDefW; attribute vec2 aChart; attribute vec3 aMusA; attribute vec3 aMusB; attribute float aPaint;\nvarying vec4 vLimb; varying float vDefW; varying vec2 vChart; varying vec3 vObjN; varying vec3 vMusA; varying vec3 vMusB; varying float vPaint;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLimb = aLimb; vDefW = aDefW; vChart = aChart; vObjN = normal; vMusA = aMusA; vMusB = aMusB; vPaint = aPaint;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\n' + definitionGLSL(body.L))
      .replace('#include <color_fragment>', `#include <color_fragment>
        if (vPaint > 0.5 && vPaint < 1.5 && (vChart.y > waistY() || vChart.y < hemY())) discard; // clean edges for the shorts
        float defH = defHeight();
        vec3 defN = normalize(vNormal), defG = heightGrad(-vViewPosition, defN, defH) * smoothstep(0.06, 0.42, abs(defN.z)); // fades where the skin turns away
        float defS = length(defG); defG *= min(1.0, 1.4 / max(defS, 1e-4));
        diffuseColor.rgb = bodyColor(defH, defS);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nif (vPaint > 0.5 && vPaint < 1.5) roughnessFactor = 0.78;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(normal - defG * uDef);');
  };
  mat.customProgramCacheKey = () => 'lastset-body-3';
  return mat;
}

function geometryFor(body, shapeIndex) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(body.shapes[shapeIndex].slice(), 3));
  g.setIndex(new THREE.BufferAttribute(body.index, 1));
  bodyMaps(g, body);
  g.computeVertexNormals();
  return g;
}
export function bodyMaps(g, body) {
  g.setAttribute('aLimb', new THREE.BufferAttribute(body.limb, 4));
  g.setAttribute('aDefW', new THREE.BufferAttribute(body.defW, 1));
  g.setAttribute('aChart', new THREE.BufferAttribute(body.chart, 2));
  g.setAttribute('aMusA', new THREE.BufferAttribute(body.musA, 3, true));
  g.setAttribute('aMusB', new THREE.BufferAttribute(body.musB, 3, true));
  g.setAttribute('aPaint', new THREE.BufferAttribute(body.paint, 1));
}
/* heat: { Chest: 'ok' | 'mid' | 'low' } colours every muscle by recovery; then a picked muscle keeps its colour and the
   others fade to grey, instead of turning coral (coral means tired there) */
function paintTones(mat, selected, hover, heat) {
  const skin = new THREE.Color(COLORS.skin), white = new THREE.Color('#ffffff'), some = !!(selected && selected.size);
  GROUPS.forEach((g, i) => {
    const on = !!(selected && selected.has(g)), out = mat.userData.uTone.value[i];
    if (heat) {
      const base = new THREE.Color(HEAT[heat[g]] || COLORS.skin);
      out.copy(on ? base.lerp(white, 0.06) : hover === g ? base.lerp(white, 0.22) : some ? base.lerp(skin, 0.78) : base);
    } else out.set(on ? COLORS.pick : hover === g ? COLORS.hover : COLORS.skin);
  });
}
// the body stands on y = 0; turn it around its own centre
function figure(geometry, material) {
  geometry.computeBoundingBox();
  const bb = geometry.boundingBox, mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(-(bb.min.x + bb.max.x) / 2, 0, -(bb.min.z + bb.max.z) / 2);
  const holder = new THREE.Group(); holder.add(mesh);
  return { holder, mesh, height: bb.max.y - bb.min.y, width: bb.max.x - bb.min.x };
}
function fit(camera, w, h, halfW, halfH, cy) {
  camera.aspect = w / h;
  const t = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const dist = Math.max(halfH / t, halfW / (t * camera.aspect)) * 1.04;
  camera.position.set(0, cy, dist);
  camera.lookAt(0, cy, 0);
  camera.updateProjectionMatrix();
}
function sizeTo(el) {
  const r = el.getBoundingClientRect();
  return { w: Math.max(80, Math.round(r.width)), h: Math.max(80, Math.round(r.height)) };
}

/* ---------- the anatomy figure: every muscle you can see, from Z-Anatomy (CC BY-SA 4.0) ----------
   models/muscles.bin, built by tools/build-muscles.mjs. Each point knows its part (a muscle, a head of one, or a tendon);
   each part knows its muscle in body.js and its group, so a tap picks the group and the colours follow the groups. */
let musclesPromise = null;
export function loadMuscles() {
  if (!musclesPromise) {
    musclesPromise = fetch(new URL('models/muscles.bin', document.baseURI)).then((r) => {
      if (!r.ok) throw new Error('muscle model ' + r.status);
      return r.arrayBuffer();
    }).then(parseMuscles);
    musclesPromise.catch(() => { musclesPromise = null; });
  }
  return musclesPromise;
}
function parseMuscles(ab) {
  const dv = new DataView(ab);
  if (String.fromCharCode(dv.getUint8(0), dv.getUint8(1), dv.getUint8(2), dv.getUint8(3)) !== 'LSM1') throw new Error('not a muscle file');
  const n = dv.getUint32(4, true), ni = dv.getUint32(8, true), scale = dv.getFloat32(16, true), wide = dv.getUint32(20, true) & 1;
  let o = 24;
  const take = (bytes) => { const b = ab.slice(o, o + bytes); o += bytes; return b; };
  const q = new Int16Array(take(n * 6)), pos = new Float32Array(n * 3);
  for (let i = 0; i < n * 3; i++) pos[i] = q[i] * scale;
  const index = wide ? new Uint32Array(take(ni * 4)) : new Uint16Array(take(ni * 2));
  const part = new Uint8Array(take(n));
  const jl = new DataView(take(4)).getUint32(0, true);
  const J = JSON.parse(new TextDecoder().decode(take(jl)));
  return { n, pos, index, part, parts: J.parts, credit: J.credit };
}
const MUSCLE = { base: '#b9b9c0', tendon: '#dcd9d2', head: '#a9a9b1', bone: '#e4dfd3', eye: '#eef0f3' };
function anatomyGeometry(A) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(A.pos, 3));
  g.setIndex(new THREE.BufferAttribute(A.index, 1));
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(A.n * 3), 3));
  g.computeVertexNormals();
  return g;
}
// one colour per part: its group's colour (picked, hovered, recovery), else a grey that differs a little from part to
// part, so neighbouring muscles read apart; tendons are paler
function paintAnatomy(g, A, selected, hover, heat) {
  const skin = new THREE.Color(MUSCLE.base), white = new THREE.Color('#ffffff'), some = !!(selected && selected.size);
  const per = A.parts.map((p, i) => {
    if (p.group === 'Bone' || p.group === 'Eye') return new THREE.Color(p.group === 'Bone' ? MUSCLE.bone : MUSCLE.eye);
    const grey = new THREE.Color(p.tendon ? MUSCLE.tendon : p.group ? MUSCLE.base : MUSCLE.head).multiplyScalar(0.96 + 0.08 * (((i * 2654435761) >>> 0) % 1000) / 1000);
    const gi = GROUPS.indexOf(p.group);
    if (gi < 0) return grey;
    const on = !!(selected && selected.has(p.group));
    let c;
    if (heat) {
      const base = new THREE.Color(HEAT[heat[p.group]] || MUSCLE.base);
      c = on ? base.lerp(white, 0.06) : hover === p.group ? base.lerp(white, 0.22) : some ? base.lerp(skin, 0.78) : base;
    } else c = on ? new THREE.Color(COLORS.pick) : hover === p.group ? new THREE.Color(COLORS.hover) : grey;
    return p.tendon ? c.lerp(white, 0.35) : c;
  });
  const col = g.attributes.color.array;
  for (let i = 0; i < A.n; i++) { const c = per[A.part[i]]; col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
  g.attributes.color.needsUpdate = true;
}
async function mountAnatomyPicker(el, opts, A) {
  const R0 = renderer(), scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(24, 1, 1, 200);
  studio(scene);
  let selected = new Set(opts.selected || []), hover = null, heat = opts.heat || null;
  // both sides: a few thin parts (tendons, the scalp) are open shells, and their inside would show as a hole
  const geo = anatomyGeometry(A), mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.58, metalness: 0, side: THREE.DoubleSide });
  paintAnatomy(geo, A, selected, hover, heat);
  const front = figure(geo, mat), back = figure(geo, mat);
  const gap = front.width * 0.53;
  front.holder.position.x = -gap; back.holder.position.x = gap; back.holder.rotation.y = Math.PI;
  scene.add(front.holder, back.holder, shadowAt(-gap, front.width * 0.82), shadowAt(gap, front.width * 0.82));
  el.appendChild(R0.domElement);
  // the figure is Z-Anatomy's work, shared on condition that it is credited (CC BY-SA 4.0): a small link to the credits
  const credit = document.createElement('a');
  credit.className = 'anat-credit'; credit.href = 'credits'; credit.textContent = 'Z-Anatomy';
  credit.setAttribute('aria-label', 'Anatomy figure by Z-Anatomy, CC BY-SA 4.0. Open the credits');
  el.appendChild(credit);
  const draw = () => {
    if (!el.isConnected || R0.domElement.parentNode !== el) return;
    const { w, h } = sizeTo(el);
    resize(R0, w, h, 3);
    const foot = heat ? 1.75 : 0.3, top = front.height + 0.35;
    fit(camera, w, h, gap + front.width / 2 + 0.2, (top + foot) / 2, (top - foot) / 2);
    R0.render(scene, camera);
  };
  const recolor = () => { paintAnatomy(geo, A, selected, hover, heat); draw(); };
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), inv = new THREE.Matrix4(), at = new THREE.Vector3();
  // the points that belong to a muscle group, and which group, for a tap that lands on a bone or a tendon
  const near = [], nearG = [];
  for (let i = 0; i < A.n; i++) { const gi = GROUPS.indexOf(A.parts[A.part[i]].group); if (gi >= 0) { near.push(i); nearG.push(gi); } }
  const groupAt = (ev) => {
    const r = R0.domElement.getBoundingClientRect();
    ndc.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObjects([front.mesh, back.mesh], false)[0];
    if (!hit) return null;
    const p = A.parts[A.part[hit.face.a]];
    if (p && GROUPS.includes(p.group)) return p.group;
    // the breastbone, a kneecap, the shin bone: the nearest muscle within 4.5 cm of the finger
    at.copy(hit.point).applyMatrix4(inv.copy(hit.object.matrixWorld).invert());
    let best = -1, bd = 0.45 * 0.45;
    for (let k = 0; k < near.length; k++) {
      const i = near[k] * 3, dx = A.pos[i] - at.x, dy = A.pos[i + 1] - at.y, dz = A.pos[i + 2] - at.z, d = dx * dx + dy * dy + dz * dz;
      if (d < bd) { bd = d; best = nearG[k]; }
    }
    return best < 0 ? null : GROUPS[best];
  };
  let down = null;
  const cv = R0.domElement;
  const on = {
    pointerdown: (e) => { down = { x: e.clientX, y: e.clientY }; },
    pointerup: (e) => {
      if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 10) { down = null; return; }
      down = null;
      const gname = groupAt(e);
      if (gname && opts.onPick) opts.onPick(gname);
    },
    pointermove: (e) => {
      if (e.pointerType !== 'mouse') return;
      const gname = groupAt(e);
      if (gname !== hover) { hover = gname; cv.style.cursor = gname ? 'pointer' : ''; recolor(); }
    },
    pointerleave: () => { if (hover) { hover = null; recolor(); } },
    webglcontextrestored: () => setTimeout(draw, 0),
  };
  Object.keys(on).forEach((k) => cv.addEventListener(k, on[k]));
  const ro = new ResizeObserver(() => draw()); ro.observe(el);
  draw();
  return {
    setSelected(s) { selected = new Set(s); recolor(); },
    setHeat(h) { heat = h || null; recolor(); },
    dispose() { ro.disconnect(); geo.dispose(); mat.dispose(); credit.remove(); Object.keys(on).forEach((k) => cv.removeEventListener(k, on[k])); cv.style.cursor = ''; },
  };
}

/* ---------- the muscle picker: front and back side by side; tap a muscle group ---------- */
export async function mountPicker(el, opts) {
  // the anatomy figure when it loads; the drawn body if it does not
  const A = await loadMuscles().catch(() => null);
  if (!el.isConnected) return null;
  if (A) return mountAnatomyPicker(el, opts, A);
  const body = await loadBody();
  if (!el.isConnected) return null;
  const R0 = renderer(), scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(24, 1, 1, 200);
  studio(scene);
  let selected = new Set(opts.selected || []), hover = null, heat = opts.heat || null;
  const geo = geometryFor(body, SHAPE.muscular), mat = bodyMaterial(body, DEF_AMOUNT.muscular);
  paintTones(mat, selected, hover, heat);
  const front = figure(geo, mat), back = figure(geo, mat);
  const gap = front.width * 0.53;
  front.holder.position.x = -gap; back.holder.position.x = gap; back.holder.rotation.y = Math.PI;
  scene.add(front.holder, back.holder, shadowAt(-gap, front.width * 0.82), shadowAt(gap, front.width * 0.82));
  el.appendChild(R0.domElement);
  const draw = () => {
    if (!el.isConnected || R0.domElement.parentNode !== el) return;
    const { w, h } = sizeTo(el);
    resize(R0, w, h, 3);
    const foot = heat ? 1.75 : 0.3, top = front.height + 0.35; // room under the feet for the Front and Back labels
    fit(camera, w, h, gap + front.width / 2 + 0.2, (top + foot) / 2, (top - foot) / 2);
    R0.render(scene, camera);
  };
  const recolor = () => { paintTones(mat, selected, hover, heat); draw(); };
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  const groupAt = (ev) => {
    const r = R0.domElement.getBoundingClientRect();
    ndc.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObjects([front.mesh, back.mesh], false)[0];
    if (!hit) return null;
    const fc = hit.face, votes = [fc.a, fc.b, fc.c].map((i) => body.group[i]).filter((gi) => gi !== 255);
    if (!votes.length) return null;
    const count = (v) => votes.filter((x) => x === v).length;
    return GROUPS[votes.sort((a, b) => count(b) - count(a))[0]] || null;
  };
  let down = null;
  const cv = R0.domElement;
  // every view shares this one canvas, so each view adds its own listeners and takes away only those
  const on = {
    pointerdown: (e) => { down = { x: e.clientX, y: e.clientY }; },
    pointerup: (e) => {
      if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 10) { down = null; return; }
      down = null;
      const gname = groupAt(e);
      if (gname && opts.onPick) opts.onPick(gname);
    },
    pointermove: (e) => {
      if (e.pointerType !== 'mouse') return;
      const gname = groupAt(e);
      if (gname !== hover) { hover = gname; cv.style.cursor = gname ? 'pointer' : ''; recolor(); }
    },
    pointerleave: () => { if (hover) { hover = null; recolor(); } },
    // a phone may take the graphics memory back while the app sleeps; three.js sets itself up again, then we redraw
    webglcontextrestored: () => setTimeout(draw, 0),
  };
  Object.keys(on).forEach((k) => cv.addEventListener(k, on[k]));
  const ro = new ResizeObserver(() => draw()); ro.observe(el);
  draw();
  return {
    setSelected(s) { selected = new Set(s); recolor(); },
    setHeat(h) { heat = h || null; recolor(); },
    dispose() { ro.disconnect(); geo.dispose(); mat.dispose(); Object.keys(on).forEach((k) => cv.removeEventListener(k, on[k])); cv.style.cursor = ''; },
  };
}

/* ---------- a single figure that turns slowly (intro), or morphs between body types ---------- */
function morphGeometry(body) {
  // base = mesomorph; two morph targets: ectomorph and endomorph (same mesh, different shape)
  const g = geometryFor(body, SHAPE.meso);
  const base = g.attributes.position.array, baseN = g.attributes.normal.array;
  const tgt = [SHAPE.ecto, SHAPE.endo].map((si) => {
    const tg = geometryFor(body, si), p = tg.attributes.position.array, nn = tg.attributes.normal.array;
    const dp = new Float32Array(p.length), dn = new Float32Array(p.length);
    for (let i = 0; i < p.length; i++) { dp[i] = p[i] - base[i]; dn[i] = nn[i] - baseN[i]; }
    tg.dispose();
    return { dp, dn };
  });
  g.morphAttributes.position = tgt.map((t) => new THREE.BufferAttribute(t.dp, 3));
  g.morphAttributes.normal = tgt.map((t) => new THREE.BufferAttribute(t.dn, 3));
  g.morphTargetsRelative = true;
  return g;
}
const influences = (key) => (key === 'ecto' ? [1, 0] : key === 'endo' ? [0, 1] : [0, 0]);
const defFor = (inf) => DEF_AMOUNT.meso + (DEF_AMOUNT.ecto - DEF_AMOUNT.meso) * inf[0] + (DEF_AMOUNT.endo - DEF_AMOUNT.meso) * inf[1];

export async function mountFigure(el, opts) {
  const body = await loadBody();
  if (!el.isConnected) return null;
  const o = opts || {}, R0 = renderer(), scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(22, 1, 1, 200);
  studio(scene);
  const mannequin = o.mode === 'type';
  const geo = mannequin ? morphGeometry(body) : geometryFor(body, SHAPE.muscular);
  const startInf = influences(o.shape || 'meso');
  const mat = bodyMaterial(body, mannequin ? defFor(startInf) : DEF_AMOUNT.muscular);
  const fig = figure(geo, mat);
  scene.add(fig.holder, shadowAt(0, fig.width * 0.85));
  if (mannequin) fig.mesh.morphTargetInfluences = startInf.slice();
  el.appendChild(R0.domElement);
  let angle = o.startAngle || 0, last = performance.now(), live = true, anim = null;
  const frame = (t) => {
    if (!live || !el.isConnected || R0.domElement.parentNode !== el) { live = false; geo.dispose(); mat.dispose(); return; } // left the screen: free its memory
    const dt = Math.min(0.05, (t - last) / 1000); last = t;
    if (o.spin !== false) angle += dt * (o.speed || 0.45);
    fig.holder.rotation.y = o.sway ? Math.sin(angle) * o.sway : angle;
    if (anim) {
      const k = Math.min(1, (t - anim.t0) / anim.ms), e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
      fig.mesh.morphTargetInfluences = anim.from.map((v, i) => v + (anim.to[i] - v) * e);
      mat.userData.uDef.value = defFor(fig.mesh.morphTargetInfluences);
      if (k >= 1) anim = null;
    }
    const { w, h } = sizeTo(el);
    resize(R0, w, h, 2);
    fit(camera, w, h, fig.width / 2 + 0.2, fig.height / 2 + 0.25, fig.height / 2);
    R0.render(scene, camera);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
  return {
    morphTo(key, ms) { if (!mannequin) return; anim = { from: fig.mesh.morphTargetInfluences.slice(), to: influences(key), t0: performance.now(), ms: ms || 600 }; },
    dispose() { live = false; }, // the next frame frees the memory
  };
}

/* ---------- still pictures of the three body types, for the choice cards ---------- */
export async function typeImages(w, h) {
  const body = await loadBody();
  const R0 = renderer(), scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(22, 1, 1, 200);
  studio(scene);
  const out = {};
  for (const key of ['ecto', 'meso', 'endo']) {
    const geo = geometryFor(body, SHAPE[key]), mat = bodyMaterial(body, DEF_AMOUNT[key]);
    const fig = figure(geo, mat);
    fig.holder.rotation.y = -0.35;
    scene.add(fig.holder);
    resize(R0, w, h, 2);
    fit(camera, w, h, fig.width / 2 * 0.86, fig.height / 2 + 0.15, fig.height / 2);
    R0.render(scene, camera);
    out[key] = R0.domElement.toDataURL('image/png');
    scene.remove(fig.holder); geo.dispose(); mat.dispose();
  }
  return out;
}

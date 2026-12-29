import * as THREE from 'three';
import { clamp, lerp, smoothstep, type Rgb } from '../core/math';
import { bone, egg, sdfMesh, smin, table } from './life-mesh';
import { patchLit, type LitUniforms } from './lit';
import { Sprig } from './sprig';

/**
 * Long things that swim: one skin modelled straight, along z with the nose at the far end, and bent on the card round a line of
 * points that go wherever the front of it went. The same bones do for an eel in a hole and for the other one.
 */
type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
type Tab = readonly (readonly [number, number])[];
export interface SerpentShape {
  name: string; len: number;
  /** Half width and half height by distance from the nose, metres. */ wide: Tab; high: Tab;
  /** Nose to the corner of the mouth; how deep the head is; how far down the lower jaw hangs as modelled. */ gape: number; skull: number; chin: number;
  back: Rgb; belly: Rgb; mark: Rgb; light: Rgb; teeth: number; tooth: number; cell: number;
  /** Things that stick out. */ fins(k: Sprig, s: SerpentShape): void;
  eyes: readonly (readonly [number, number, number, number])[];
}
export const NODES = 26;
/** How far the lower jaw is open in the model. */
const REST = 0.5;

const quilt = (c: Rgb, k: number): Rgb => [c[0] * k, c[1] * k, c[2] * k];
const EEL: SerpentShape = {
  name: 'eel', len: 7.6, gape: 0.8, skull: 0.44, chin: 0.2, cell: 0.066, teeth: 11, tooth: 0.12,
  wide: [[0, 0.1], [0.35, 0.21], [0.8, 0.29], [1.3, 0.33], [2.6, 0.3], [5.2, 0.19], [7.6, 0.03]], high: [[0, 0.1], [0.4, 0.24], [1, 0.42], [1.6, 0.46], [2.8, 0.39], [5.2, 0.25], [7.6, 0.05]],
  back: [0.2, 0.19, 0.06], belly: [0.46, 0.4, 0.17], mark: [0.035, 0.03, 0.015], light: [0.95, 0.85, 0.3],
  eyes: [[0.175, 0.2, 0.44, 0.05]],
  fins(k, s) { ribbon(k, s, 1.2, s.len - 0.03, 1, (f) => 0.23 * Math.sin(Math.PI * Math.min(1, f * 1.1 + 0.05)) + 0.04, [0.3, 0.26, 0.07], 0.07); ribbon(k, s, 3, s.len - 0.03, -1, (f) => 0.16 * Math.sin(Math.PI * Math.min(1, f * 1.1 + 0.05)) + 0.03, [0.3, 0.26, 0.07], 0.07); },
};
const LEVIATHAN: SerpentShape = {
  name: 'leviathan', len: 47, gape: 5.6, skull: 2.1, chin: 0.95, cell: 0.42, teeth: 19, tooth: 0.95,
  wide: [[0, 0.75], [2, 1.55], [5, 2.2], [8, 1.85], [14, 2.35], [22, 2], [33, 1.05], [41, 0.42], [47, 0.1]], high: [[0, 0.55], [2, 1.25], [5, 2.05], [8, 1.9], [14, 2.6], [22, 2.2], [33, 1.2], [41, 0.6], [47, 0.2]],
  back: [0.05, 0.07, 0.085], belly: [0.28, 0.27, 0.24], mark: [0.015, 0.02, 0.028], light: [0.22, 0.85, 1],
  eyes: [[1.42, 0.62, 3.1, 0.21], [1.68, 0.62, 3.95, 0.16], [1.82, 0.52, 4.65, 0.12]],
  fins(k, s) {
    // A sail down the back on spines, two pairs of wings, and a tail to push it all along.
    ribbon(k, s, 9, 40, 1, (f) => (2.3 * Math.sin(Math.PI * Math.min(1, f * 1.05 + 0.03)) ** 0.8 + 0.25) * (0.78 + 0.22 * Math.abs(Math.cos(f * 60))), [0.07, 0.1, 0.12], 0.35, 120);
    for (const [at, span, w, sweep] of [[10.5, 8.6, 3.4, 5.2], [25, 5, 2.1, 3.6]] as const) for (const side of [-1, 1]) wing(k, s, at, side, span, w, sweep);
    for (const up of [-1, 1]) k.sheet(8, 6, (i, j) => { const f = j / 6, u = i / 8, c = (2.9 - 1.7 * f) * (1 - 0.12 * Math.sin(u * 28) * f), z = 0.35 - u * c + f * f * -0.5 + 3 * (1 - f) * 0.8 - 2.2 * f; return { p: [0.02 * up, up * (0.15 + 4.2 * f), z], c: quilt([0.07, 0.1, 0.12], 0.7 + 0.6 * u), glow: 0.35 * smoothstep(0.75, 1, u), sway: 0.25 * f }; });
    // Whiskers. They are the first of it that anybody sees.
    for (const side of [-1, 1]) for (let i = 0; i < 3; i++) { const z = s.len - 1.2 - i * 0.9, p = Array.from({ length: 7 }, (_, j): [number, number, number] => { const f = j / 6; return [side * (0.7 + 0.35 * i + 2.1 * f), -0.5 - 1.6 * f * f, z - 2.6 * f * f]; }); k.stem(p, p.map((_, j) => 0.085 - j * 0.012), (f) => [0.08 + 0.1 * f, 0.12 + 0.4 * f, 0.14 + 0.5 * f], { n: 5, sway: 0.4, glow: (f) => f ** 4 * 2.4 }); }
  },
};
export const SHAPES = { eel: EEL, leviathan: LEVIATHAN } as const;

const zOf = (s: SerpentShape, d: number) => s.len - d;
function ribbon(k: Sprig, s: SerpentShape, from: number, to: number, up: 1 | -1, h: (f: number) => number, c: Rgb, sway: number, n = 60) {
  k.sheet(n, 3, (i, j) => { const f = i / n, d = lerp(from, to, f), g = j / 3, y0 = table(s.high, d) * 0.9; return { p: [0, up * (y0 + h(f) * g), zOf(s, d) - h(f) * g * 0.55], c: quilt(c, (0.6 + 0.7 * g) * (0.75 + 0.35 * Math.abs(Math.sin(i * 1.57)))), glow: 0.3 * g ** 5, sway: sway * g }; });
}
function wing(k: Sprig, s: SerpentShape, at: number, side: number, span: number, w: number, sweep: number) {
  const y0 = -table(s.high, at) * 0.35, x0 = table(s.wide, at) * 0.75;
  k.sheet(7, 12, (i, j) => { const f = j / 12, u = i / 7, chord = w * (1 - f ** 2.4 * 0.86) + 0.05, thick = 0.24 * (1 - f) * Math.sin(Math.PI * Math.min(1, u + 0.12)); return { p: [side * (x0 + span * f * (1 - 0.1 * f)), y0 - 1.5 * f * f * (span / 8) + thick, zOf(s, at) + w * 0.4 - u * chord - sweep * f * f], c: quilt([0.06, 0.085, 0.1], 0.7 + 0.7 * u * (0.7 + 0.3 * Math.sin(f * 40))), glow: 0.4 * smoothstep(0.85, 1, u) * f, sway: -1.25 * f * f * (span / 8) - 0.0001 }; });
}

const cache = new Map<string, THREE.BufferGeometry>();
/** Models one, in slices. Kept, since they are all alike. */
export function* serpentGeo(s: SerpentShape): Generator<void, THREE.BufferGeometry> {
  const have = cache.get(s.name); if (have) return have;
  const L = s.len, hz = zOf(s, s.gape), my = -s.skull * 0.1, C = Math.cos(REST), S = Math.sin(REST), K = s.skull;
  const trunk = (x: number, y: number, z: number) => { const d = L - z, w = table(s.wide, d), h = table(s.high, d), q = Math.hypot(x / w, y / h); return Math.max((q - 1) * Math.min(w, h) * 0.85, z - L, -z); };
  // Whichever way the lower jaw is hanging, ask in its own axes, where it is shut.
  const jawAxes = (y: number, z: number): [number, number] => { const a = y - my, b = z - hz; return [my + a * C + b * S, hz + b * C - a * S]; };
  const jaw = (x: number, y: number, z: number) => { const [q, r] = jawAxes(y, z), d = L - r, w = table(s.wide, d) * 0.9; const u = (r - hz) / s.gape, depth = s.chin * (0.5 + 0.7 * Math.sin(Math.PI * clamp(1 - u * 0.85, 0, 1))); const e = Math.max((Math.hypot(x / w, Math.min(0, q - my + 0.02 * K) / depth) - 1) * Math.min(w, depth) * 0.75, q - my + 0.03 * K - 0.12 * K * (Math.abs(x) / w) ** 2, r - L + s.gape * 0.05, hz - s.gape * 0.35 - r); return e; };
  const skull = (x: number, y: number, z: number) => { const brow = Math.min(...[-1, 1].map((q) => egg(x - q * table(s.wide, s.gape * 0.6) * 0.62, y - K * 0.52, z - (L - s.gape * 0.62), K * 0.3, K * 0.24, s.gape * 0.34))); return smin(trunk(x, y, z), brow, K * 0.25); };
  const upper = (x: number, y: number, z: number) => { let d = skull(x, y, z); if (z > hz - s.gape * 0.3) { const [q] = jawAxes(y, z); const roof = my + 0.1 * K * Math.max(0, 1 - Math.abs(x) / (table(s.wide, L - z) + 0.01)) - y; d = z > hz ? Math.max(d, roof) : Math.max(d, Math.min(roof, my - q + 0.0) - (hz - z) * 0.7); } return d; };
  const all = (x: number, y: number, z: number) => { const a = upper(x, y, z); return z < hz - s.gape * 0.5 ? a : smin(a, jaw(x, y, z), z < hz + s.gape * 0.08 ? K * 0.16 : K * 0.02); };
  const W = Math.max(...s.wide.map((q) => q[1])) * 1.15 + 0.1 * K, H = Math.max(...s.high.map((q) => q[1])) * 1.15, c = s.cell;
  const g = yield* sdfMesh({
    sdf: all, min: [-W, -Math.max(H, s.gape * 0.62 + s.chin * 1.4), -c * 2], max: [W, H, L + c * 2], cell: [c, c, c * 1.35],
    attrs: {
      color: { size: 3, at: (x, y, z, out) => { const d = L - z, h = table(s.high, d), f = smoothstep(-0.75, 0.25, y / h), m = Math.sin(d * (30 / L) * 2 + Math.sin(y * (5 / h)) * 1.1) * 0.5 + 0.5, [q, r] = jawAxes(y, z), mouth = z > hz - s.gape * 0.1 && ((upper(x, y, z) < jaw(x, y, z) ? y < my + 0.13 * K && z > hz : q > my - 0.09 * K && r > hz - 0.1) ) && Math.abs(x) < table(s.wide, d) * 0.86; for (let i = 0; i < 3; i++) out[i] = mouth ? [0.3, 0.05, 0.06][i]! : lerp(lerp(s.belly[i]!, s.back[i]!, f), s.mark[i]!, m * m * 0.75 * f); } },
      aG: { size: 2, at: (_x, _y, _z, out) => { out[0] = 0; out[1] = 0; } },
      aJaw: { size: 1, at: (x, y, z, out) => { const low = jaw(x, y, z) < upper(x, y, z) ? 1 : 0; out[0] = low * smoothstep(hz - s.gape * 0.3, hz + s.gape * 0.05, z); } },
    },
  });
  yield;
  const k = new Sprig(), jaws: [number, number][] = [];
  s.fins(k, s); jaws.push([k.count, 0]);
  for (const [x, y, d, r] of s.eyes) for (const q of [-1, 1]) k.blob(q * x, y, zOf(s, d), r, quilt(s.light, 1), { n: 10, glow: 3 });
  // Teeth, which lean in, so that things go one way.
  const tooth = (x: number, y: number, z: number, dir: number, l: number) => k.stem([[x, y, z], [x * 0.97, y + dir * l * 0.6, z - l * 0.1], [x * 0.9, y + dir * l, z - l * 0.32]], [l * 0.17, l * 0.11, 0.002], (f) => quilt([0.75, 0.7, 0.56], 0.55 + 0.5 * f), { n: 5 });
  for (let i = 0; i < s.teeth; i++) for (const q of [-1, 1]) { const f = (i + 0.4) / s.teeth, d = s.gape * (0.05 + 0.8 * f), w = table(s.wide, d) * 0.84, l = s.tooth * (0.55 + 0.45 * Math.abs(Math.sin(i * 2.1 + 0.6))) * (1 - 0.45 * f); tooth(q * w, my + 0.05 * K, zOf(s, d), -1, l); }
  jaws.push([k.count, 0]);
  for (let i = 0; i < s.teeth - 2; i++) for (const q of [-1, 1]) { const f = (i + 0.7) / s.teeth, d = s.gape * (0.09 + 0.78 * f), w = table(s.wide, d) * 0.74, l = s.tooth * (0.55 + 0.4 * Math.abs(Math.cos(i * 1.7))) * (1 - 0.45 * f), a = -0.02 * K, b = zOf(s, d) - hz; tooth(q * w, my + a * C - b * S, hz + b * C + a * S, 1, l); }
  jaws.push([k.count, 1]);
  const f = k.build(), jw = new Float32Array(k.count); let at = 0; for (const [to, w] of jaws) { jw.fill(w, at, to); at = to; } f.setAttribute('aJaw', new THREE.BufferAttribute(jw, 1));
  const out = join(g, f); g.dispose(); f.dispose(); cache.set(s.name, out);
  return out;
}
export function join(...gs: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const out = new THREE.BufferGeometry(), n = gs.reduce((t, g) => t + g.getAttribute('position').count, 0);
  for (const key of Object.keys(gs[0]!.attributes)) { const size = gs[0]!.getAttribute(key).itemSize, a = new Float32Array(n * size); let at = 0; for (const g of gs) { a.set(g.getAttribute(key).array as Float32Array, at); at += g.getAttribute(key).array.length; } out.setAttribute(key, new THREE.BufferAttribute(a, size)); }
  const idx: number[] = []; let base = 0; for (const g of gs) { const i = g.index!.array; for (let q = 0; q < i.length; q++) idx.push(i[q]! + base); base += g.getAttribute('position').count; }
  out.setIndex(idx); return out;
}

/** One of them. Tell `lead` where its nose is every frame and the rest of it follows. */
export class Serpent {
  readonly mesh: THREE.Mesh; readonly spine: V3[] = Array.from({ length: NODES }, () => V()); private ups: V3[] = Array.from({ length: NODES }, () => V(0, 1, 0));
  private u: Record<string, THREE.IUniform>; private mat: THREE.MeshStandardMaterial; private trail: V3[] = []; readonly step: number;
  /** 0 shut to 1 as wide as it goes. */ jaw = 0; /** How bright its lights are, and where along it a pulse has got to (0 tail, 1 nose; under 0 none). */ glow = 0.3; pulse = -1; /** How hard it is swimming. */ effort = 0.5; /** Flash of being hit. */ hurt = 0;
  private phase = 0;
  constructor(lit: LitUniforms, detail: THREE.Texture, geo: THREE.BufferGeometry, readonly s: SerpentShape, parent: THREE.Object3D) {
    this.step = s.len / (NODES - 1);
    this.u = { uDetail: { value: detail }, uTime: { value: 0 }, uSpine: { value: this.spine }, uUps: { value: this.ups }, uLen: { value: s.len }, uJaw: { value: 0 }, uHinge: { value: new THREE.Vector2(-s.skull * 0.1, s.len - s.gape) }, uGlow: { value: 0.3 }, uPulse: { value: -1 }, uLight: { value: new THREE.Color(...s.light) }, uSize: { value: s.skull }, uHurt: { value: 0 } };
    this.mat = patchLit(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, side: THREE.DoubleSide }), lit, {
      key: 'serpent', uniforms: this.u,
      vertPars: /* glsl */ `attribute vec2 aG; attribute float aJaw; uniform vec3 uSpine[${NODES}], uUps[${NODES}]; uniform float uLen, uJaw, uTime, uSize; uniform vec2 uHinge; varying vec2 vG; varying vec3 vAt; mat3 snF; vec3 snP;
        void bend(float d) { float f = clamp(d / uLen, 0.0, 0.9999) * ${NODES - 1}.0; int i = int(f); float t = f - float(i); int a = max(i - 1, 0), b = min(i + 1, ${NODES - 1}), c = min(i + 2, ${NODES - 1});
          vec3 p0 = uSpine[a], p1 = uSpine[i], p2 = uSpine[b], p3 = uSpine[c], m1 = (p2 - p0) * 0.5, m2 = (p3 - p1) * 0.5; float t2 = t * t, t3 = t2 * t;
          snP = p1 * (2.0 * t3 - 3.0 * t2 + 1.0) + m1 * (t3 - 2.0 * t2 + t) + p2 * (3.0 * t2 - 2.0 * t3) + m2 * (t3 - t2);
          vec3 T = -normalize(p1 * (6.0 * t2 - 6.0 * t) + m1 * (3.0 * t2 - 4.0 * t + 1.0) + p2 * (6.0 * t - 6.0 * t2) + m2 * (3.0 * t2 - 2.0 * t)), U = normalize(mix(uUps[i], uUps[b], t)); vec3 X = normalize(cross(U, T)); snF = mat3(X, cross(T, X), T); }
        void hang(inout vec3 p, inout vec3 n, float k) { float a = uJaw * k, c = cos(a), s = sin(a); vec2 q = p.yz - uHinge; p.yz = uHinge + vec2(q.x * c - q.y * s, q.y * c + q.x * s); n.yz = vec2(n.y * c - n.z * s, n.z * c + n.y * s); }`,
      vertNormal: 'vec3 snV = position; hang(snV, objectNormal, aJaw); bend(uLen - snV.z); objectNormal = snF * objectNormal;',
      vertBegin: `vG = aG; vAt = position; { float w = sin(uTime * 2.1 - (uLen - position.z) * 3.2 / uSize * 0.35); vec3 o = vec3(aG.y >= 0.0 ? aG.y * w : 0.0, aG.y < 0.0 ? aG.y * sin(uTime * 1.25 - abs(snV.x) * 0.22) : 0.0, 0.0); transformed = snP + snF * (vec3(snV.xy, 0.0) + o + vec3(0.0, 0.0, max(snV.z - uLen, 0.0))); }`,
      fragPars: 'varying vec2 vG; varying vec3 vAt; uniform sampler2D uDetail; uniform float uTime, uGlow, uPulse, uLen, uSize, uHurt; uniform vec3 uLight; float snH;',
      color: /* glsl */ `{ vec2 q = vec2(atan(vAt.x, vAt.y) * uSize * 0.8, vAt.z); vec3 a = texture2D(uDetail, q / uSize * 0.32).rgb, b = texture2D(uDetail, q / uSize * vec2(2.4, 1.7)).rgb; float old = smoothstep(0.62, 0.7, texture2D(uDetail, q / uSize * vec2(0.9, 0.13)).g); snH = a.r * 0.7 + b.r * 0.5 - old * 0.3; diffuseColor.rgb *= 0.55 + 0.6 * a.g + 0.4 * b.r; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.32, 0.33, 0.32), old * 0.35 * step(vG.x, 0.01)); }`,
      normal: `{ vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), q1 = cross(sy, normal), q2 = cross(normal, sx); float det = dot(sx, q1); vec2 dh = vec2(dFdx(snH), dFdy(snH)) * 0.09 * uSize * smoothstep(60.0, 5.0, length(vViewPosition)); normal = normalize(abs(det) * normal - sign(det) * (dh.x * q1 + dh.y * q2)); }`,
      emissive: /* glsl */ `{ float d = (uLen - vAt.z) / uLen, run = uPulse < 0.0 ? 0.0 : exp(-pow((1.0 - d - uPulse) / 0.09, 2.0));
        // Portholes, in a row down each side and a finer one above. They are not portholes.
        float a = atan(vAt.y, abs(vAt.x)), c1 = (vAt.z) / uSize * 1.35, c2 = vAt.z / uSize * 2.9; vec2 p1 = vec2(fract(c1) - 0.5, (a + 0.32) * 1.7), p2 = vec2(fract(c2) - 0.5, (a - 0.42 - 0.12 * sin(vAt.z / uSize)) * 3.8); float on = step(0.12, d) * step(d, 0.93) * step(vG.x, 0.01) * step(-0.01, vG.x);
        float l = (smoothstep(0.24, 0.1, length(p1)) + 0.5 * smoothstep(0.26, 0.08, length(p2))) * on; float beat = 0.55 + 0.45 * sin(uTime * 0.9 - d * 9.0);
        totalEmissiveRadiance += uLight * (l * (uGlow * beat + run * 5.0) + vG.x * (0.35 + uGlow + run * 3.0) + run * 0.12) + vec3(0.9, 0.12, 0.05) * uHurt * 0.35; }`,
    });
    this.mesh = new THREE.Mesh(geo, this.mat); this.mesh.frustumCulled = false; this.mesh.castShadow = false; this.mesh.receiveShadow = true; parent.add(this.mesh);
  }
  /** Straightens it out behind a nose at `p` going `d`. */
  lay(p: V3, d: V3) { this.trail = []; const n = Math.ceil(this.s.len / (this.step * 0.4)) + 4; for (let i = 0; i < n; i++) this.trail.push(p.clone().addScaledVector(d, -i * this.step * 0.4)); this.follow(0, p); }
  /** Lies along a line of points, nose first. */
  along(pts: readonly V3[]) { this.trail = pts.map((p) => p.clone()); this.follow(0, pts[0]!); }
  /** The nose is at `p` now. Going backwards is allowed: what is behind it gives way. */
  follow(dt: number, p: V3, slack = false) {
    const T = this.trail, gap = this.step * 0.4; if (!T.length) return this.lay(p, V(0, 0, 1));
    this.phase += dt * (0.8 + 2.4 * this.effort);
    if (p.distanceTo(T[0]!) > gap) T.unshift(p.clone());
    let len = 0; for (let i = 1; i < T.length && !slack; i++) { len += T[i]!.distanceTo(T[i - 1]!); if (len > this.s.len + gap * 4) { T.length = i + 1; break; } }
    // Walk back along where it has been, a node every so often, with a wave going down it.
    let seg = 0; this.spine[0]!.copy(p);
    for (let n = 1; n < NODES; n++) {
      let want = this.step; let q = this.spine[n - 1]!.clone();
      while (seg < T.length) { const d = q.distanceTo(T[seg]!); if (d >= want) { q.lerp(T[seg]!, want / d); want = 0; break; } want -= d; q = T[seg]!.clone(); seg++; }
      if (want > 0) q.addScaledVector(V().copy(q).sub(this.spine[Math.max(0, n - 2)]!).normalize(), want);
      this.spine[n]!.copy(q);
    }
    this.sway();
  }
  /** For one that lives in a hole: what came out goes back in the way it came. Give it more line to lie along than it has length. */
  haul(dt: number, p: V3) {
    const T = this.trail; while (T.length > 3 && p.distanceTo(T[1]!) < T[0]!.distanceTo(T[1]!) + 1e-3) T.shift();
    this.follow(dt, p, true);
  }
  private base: V3[] = Array.from({ length: NODES }, () => V());
  private sway() {
    const amp = this.s.skull * (0.25 + 0.75 * this.effort), t = V(), side = V(), up = V(0, 1, 0);
    this.spine.forEach((p, i) => this.base[i]!.copy(p));
    let lastUp: V3 | null = null;
    for (let i = 0; i < NODES; i++) {
      t.copy(this.base[Math.max(0, i - 1)]!).sub(this.base[Math.min(NODES - 1, i + 1)]!).normalize();
      const U = this.ups[i]!; U.copy(up).addScaledVector(t, -up.dot(t)); const k = U.length(); if (k < 0.35 && lastUp) { U.copy(lastUp).addScaledVector(t, -lastUp.dot(t)); } U.normalize(); if (lastUp) U.lerp(lastUp, 0.35).addScaledVector(t, -U.dot(t)).normalize(); lastUp = U;
      side.crossVectors(U, t); const f = i / (NODES - 1); this.spine[i]!.addScaledVector(side, Math.sin(this.phase - f * 7.5) * amp * f ** 1.3);
    }
  }
  update(time: number, dt: number) {
    const u = this.u; u.uTime!.value = time % 3600; (u.uJaw as { value: number }).value += (lerp(-REST, 0.36, this.jaw) - u.uJaw!.value) * (1 - Math.exp(-dt * 11)); u.uGlow!.value += (this.glow - u.uGlow!.value) * (1 - Math.exp(-dt * 3)); u.uPulse!.value = this.pulse; this.hurt *= Math.exp(-dt * 6); u.uHurt!.value = this.hurt;
  }
  /** Which way the head points. */
  get nose() { return V().copy(this.spine[0]!).sub(this.spine[1]!).normalize(); }
  /** Distance from a point to the skin of it, and which bone that was. */
  near(p: V3): { d: number; i: number } { let d = 1e9, at = 0; for (let i = 0; i < NODES - 1; i++) { const a = this.spine[i]!, b = this.spine[i + 1]!, r = Math.max(table(this.s.wide, i * this.step), table(this.s.high, i * this.step)), r2 = Math.max(table(this.s.wide, (i + 1) * this.step), table(this.s.high, (i + 1) * this.step)), q = bone(p.x, p.y, p.z, [a.x, a.y, a.z], [b.x, b.y, b.z], r, r2); if (q < d) { d = q; at = i; } } return { d, i: at }; }
  /** Where a line meets it. */
  ray(o: V3, d: V3, max: number): { t: number; i: number } | null { const p = V(); for (let t = 0, k = 0; t < max && k < 90; k++) { p.copy(o).addScaledVector(d, t); const q = this.near(p); if (q.d < 0.05 * this.s.skull) return { t, i: q.i }; t += Math.max(q.d * 0.9, 0.03); } return null; }
  dispose() { this.mesh.removeFromParent(); this.mat.dispose(); }
}

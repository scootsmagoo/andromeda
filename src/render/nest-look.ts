import * as THREE from 'three';
import { TAU, clamp, lerp, saturate, smoothstep, type Rgb } from '../core/math';
import { Noise } from '../core/noise';
import { Rng, hash32 } from '../core/rng';
import { grown, join, paint, shape } from './cave-shapes';
import { bone, egg, smin, type Sdf } from './life-mesh';
import { patchLit } from './lit';
import type { Seat } from './seat';
import type { World } from './world';

/**
 * What they build when nobody stops them: burrows of spat and dried earth with a light on inside, ribs of it standing round
 * whatever they have dragged home, and roots of it running between, over the ground, whatever the ground is doing. Seat metres.
 */
type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), len = Math.hypot;
const mix3 = (a: Rgb, b: Rgb, t: number): Rgb => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)], mul = (c: Rgb, k: number): Rgb => [c[0] * k, c[1] * k, c[2] * k];
/** `y` of the ground at 0, and how it leans; turned so that its mouth looks away from the middle. */
export interface Burrow { id: string; pos: V3; turn: number; size: number; make: number; /** Where they come out, and which way. */ hole: V3; out: V3; r: number }
export interface NestPlan { burrows: Burrow[]; eggs: { id: string; pos: V3; size: number; den: number }[]; larder: V3; ring: number; posts: { x: number; z: number; r: number }[]; body: { pos: V3; turn: number } | null }

/** Heights round the seat, a metre and a bit apart. */
export class Lie {
  readonly W = 58; readonly step = 1.45; readonly n = Math.round((this.W * 2) / this.step) + 1; private H = new Float32Array(this.n * this.n);
  constructor(private seat: Seat) {}
  *fill(): Generator<void, void> { for (let j = 0; j < this.n; j++) { for (let i = 0; i < this.n; i++) this.H[i + j * this.n] = this.seat.ground(i * this.step - this.W, j * this.step - this.W); if (j % 2) yield; } }
  at = (x: number, z: number): number => { const { n, W, step, H } = this, u = clamp((x + W) / step, 0, n - 1.001), v = clamp((z + W) / step, 0, n - 1.001), i = u | 0, j = v | 0, p = u - i, q = v - j, o = i + j * n; return lerp(lerp(H[o]!, H[o + 1]!, p), lerp(H[o + n]!, H[o + n + 1]!, p), q); };
  normal<T extends { x: number; y: number; z: number }>(x: number, z: number, out: T): T { const e = 0.7, a = this.at(x - e, z) - this.at(x + e, z), b = this.at(x, z - e) - this.at(x, z + e), l = Math.hypot(a, 2 * e, b); out.x = a / l; out.y = (2 * e) / l; out.z = b / l; return out; }
}

/** Where everything is. The same for the same seed, whoever asks. */
export function planNest(seed: number, tier: 1 | 2 | 3, lie: Lie): NestPlan {
  const r = new Rng(hash32(seed, 0x4e57)), n = 2 + tier + (r.chance(0.35) ? 1 : 0), burrows: Burrow[] = [], eggs: NestPlan['eggs'] = [], ring = r.range(3.6, 4.4), posts: NestPlan['posts'] = [], w0 = r.next() * TAU, at = (x: number, z: number) => V(x, lie.at(x, z), z);
  for (let i = 0; i < n; i++) {
    const a = w0 + (i / n) * TAU + r.range(-0.25, 0.25), q = r.range(12, 22), size = r.range(0.85, 1.2), p = at(Math.cos(a) * q, Math.sin(a) * q); p.y = Math.min(p.y, ...[0, 1, 2, 3].map((k) => lie.at(p.x + Math.cos(k * 1.57) * 1.3, p.z + Math.sin(k * 1.57) * 1.3) + 0.25));
    const turn = Math.atan2(p.x, p.z) + r.range(-0.6, 0.6), out = V(Math.sin(turn), 0, Math.cos(turn)); burrows.push({ id: `burrow-${i}`, pos: p, turn, size, make: i % 2, hole: p.clone().addScaledVector(out, 1.5 * size).setY(p.y + 1.05 * size), out, r: 1.75 * size });
  }
  const clear = (x: number, z: number, q: number) => burrows.every((b) => len(b.pos.x - x, b.pos.z - z) > b.r + q);
  for (let i = 0; i < 7 + tier * 3; i++) for (let k = 0; k < 9; k++) { const b = burrows[i % n]!, near = i < n * 2, a = r.next() * TAU, q = near ? b.r + r.range(0.9, 2.6) : r.range(1.4, 9), x = (near ? b.pos.x : 0) + Math.cos(a) * q, z = (near ? b.pos.z : 0) + Math.sin(a) * q; if (!clear(x, z, 0.7) || eggs.some((e) => len(e.pos.x - x, e.pos.z - z) < 1.1) || Math.abs(len(x, z) - ring) < 0.8 || len(x, z) < 1.4) continue; const s = r.range(0.8, 1.45); eggs.push({ id: `eggs-${i}`, pos: at(x, z).setY(lie.at(x, z) + 0.02), size: s, den: 0 }); break; }
  const spines = 8; for (let i = 0; i < spines; i++) { const a = w0 + ((i + 0.5) / spines) * TAU; if (i !== 0) posts.push({ x: Math.cos(a) * ring, z: Math.sin(a) * ring, r: 0.42 }); }
  let body: NestPlan['body'] = null; if (r.chance(0.7)) { const p = r.pick(posts), k = (ring - 0.72) / ring, x = p.x * k, z = p.z * k; body = { pos: at(x, z), turn: Math.atan2(p.x, p.z) }; }
  return { burrows, eggs, larder: at(0, 0), ring, posts, body };
}

const N = new Noise(0x4e57);
/** A burrow, its middle on the ground at 0, looking along +Z. */
const burrowSdf = (make: number): Sdf => {
  const r = new Rng(hash32(make, 0xb1)), roots = Array.from({ length: 7 }, (_, i) => { const a = 0.75 + (i / 6) * (TAU - 1.5) + Math.PI / 2, q = r.range(2.3, 3); return { a: [Math.cos(a) * 0.8, r.range(1, 1.7), Math.sin(a) * 0.8] as const, b: [Math.cos(a) * q, -0.15, Math.sin(a) * q] as const }; }), flues = Array.from({ length: 3 }, (_, i) => { const a = i * 2.2 + r.range(0, 1) - 2.4; return [Math.cos(a) * 0.55, Math.sin(a) * 0.55 - 0.2, r.range(2.3, 3.3), r.range(0.2, 0.3)] as const; });
  return (x, y, z) => {
    const a = Math.atan2(z, x), coil = 0.09 * Math.sin(y * 7.5 + a + Math.sin(a * 2) * 0.6) + 0.12 * N.get(x * 1.3, y * 1.3, z * 1.3);
    let d = egg(x, y - 0.55, z, 1.55, 1.75, 1.45) - coil * 0.8; d = smin(d, egg(x, y - 0.2, z, 2.1, 0.5, 2), 0.5);
    for (const f of flues) d = smin(d, bone(x, y, z, [f[0] * 0.8, 1.2, f[1] * 0.8], [f[0] * 1.3, f[2], f[1] * 1.3], f[3] * 1.7, f[3]) - coil * 0.3, 0.25);
    for (const q of roots) d = smin(d, bone(x, y, z, q.a as never, q.b as never, 0.3, 0.1), 0.25);
    // A lip, and the way in, which goes down.
    const m = len(x, (y - 0.95) * 1.05), lip = len(m - 0.78, z - 1.42) - 0.2; d = smin(d, lip, 0.22);
    d = Math.max(d, -(bone(x, y, z, [0, 0.98, 2.2], [0, 0.85, 0.7], 0.72, 0.66)), -(egg(x, y - 0.55, z - 0.1, 0.95, 0.85, 0.95))); for (const f of flues) d = Math.max(d, -(bone(x, y, z, [f[0] * 1.32, f[2] + 0.3, f[1] * 1.32], [f[0], 1.4, f[1]], f[3] * 0.62, f[3] * 0.5)));
    // Teeth, or something doing the work of teeth.
    for (let i = 0; i < 9; i++) { const t = (i / 9) * TAU + 0.2, s = Math.sin(t), c = Math.cos(t); d = Math.min(d, bone(x, y, z, [c * 0.76, 0.95 + s * 0.74, 1.46], [c * 0.42, 0.95 + s * 0.42, 1.78], 0.13, 0.03)); }
    return d;
  };
};
const ruinSdf: Sdf = (x, y, z) => { const a = Math.atan2(z, x), rim = 0.5 + 0.55 * Math.abs(Math.sin(a * 3.5 + 0.7)) * (0.6 + 0.8 * N.get(a * 1.2, 3, 1)); let d = len(len(x, z) - 1.35, Math.max(0, y - rim) + Math.min(0, y)) - 0.3 + 0.16 * N.get(x * 2.4, y * 2.4, z * 2.4); for (let i = 0; i < 9; i++) { const t = i * 2.4, q = 0.5 + i * 0.27; d = smin(d, egg(x - Math.cos(t) * q, y - 0.05, z - Math.sin(t) * q, 0.34, 0.24, 0.28) + 0.1 * N.get(x * 3, y * 3, z * 3), 0.1); } return d; };

const DRY: Rgb = [0.13, 0.075, 0.045], WET: Rgb = [0.045, 0.02, 0.016], PALE: Rgb = [0.32, 0.22, 0.13];
const resin = (sdf: Sdf, cell: number, hue: Rgb, soil: Rgb, lit: (x: number, y: number, z: number) => number) => (x: number, y: number, z: number, n: V3) => {
  let k = 0; for (const h of [2, 5]) { const l = h * cell; k += saturate(1 - sdf(x + n.x * l, y + n.y * l, z + n.z * l) / l); } const ao = 1 - 0.85 * saturate(k * 0.7), a = Math.atan2(z, x), band = smoothstep(-0.2, 0.9, Math.sin(y * 7.5 + a + Math.sin(a * 2) * 0.6)), m = 0.5 + 0.5 * N.get(x * 3, y * 3, z * 3), low = smoothstep(0.7, 0, y + (m - 0.5) * 0.6), e = lit(x, y, z), thin = smoothstep(0.62, 0.8, m) * smoothstep(0.4, 1.2, y) * 0.05;
  return { c: mul(mix3(mix3(mix3(WET, DRY, band), PALE, band * m * 0.55), mul(soil, 0.8), low * 0.65), ao * (0.7 + 0.6 * m)), rough: lerp(0.24, 0.75, band * 0.7 + low * 0.3), e: [hue[0] * (e + thin), hue[1] * (e + thin), hue[2] * (e + thin)] as Rgb };
};

/** Something round and tapering along a line of places, its underside wherever they put it. */
function sweep(at: readonly V3[], radius: (t: number) => number, seg: number, look: (t: number, up: number) => { c: Rgb; rough: number; e?: Rgb }, ridge = 0): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(at as V3[]), n = Math.max(6, at.length * 4), pos: number[] = [], idx: number[] = [], C: number[] = [], E: number[] = [], t0 = V(), p = V(), side = V(), up = V(), was = V(0, 1, 0);
  for (let i = 0; i <= n; i++) { const t = i / n; curve.getPoint(t, p); curve.getTangent(t, t0); side.copy(t0).cross(was).normalize(); up.copy(side).cross(t0).normalize(); was.copy(up); const r = radius(t) * (1 + 0.14 * Math.sin(t * n * 1.9)); for (let j = 0; j <= seg; j++) { const a = (j / seg) * TAU, c = Math.cos(a), s = Math.sin(a), q = r * (1 + ridge * Math.cos(a * 3)); pos.push(p.x + (side.x * c + up.x * s) * q, p.y + (side.y * c + up.y * s) * q, p.z + (side.z * c + up.z * s) * q); const l = look(t, s), k = 0.75 + 0.5 * (0.5 + 0.5 * N.get(p.x * 2 + c, p.y * 2, p.z * 2 + s)); C.push(l.c[0] * k, l.c[1] * k, l.c[2] * k, l.rough); E.push(...(l.e ?? [0, 0, 0]), 0); } }
  for (let i = 0; i < n; i++) for (let j = 0; j < seg; j++) { const a = i * (seg + 1) + j, b = a + seg + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); g.setAttribute('aC', new THREE.Float32BufferAttribute(C, 4)); g.setAttribute('aE', new THREE.Float32BufferAttribute(E, 4)); return g;
}
/** The stuff they walk on: a skin of it over the ground, thick in the middle. */
function creep(x0: number, z0: number, R: number, lie: Lie, seed: number): THREE.BufferGeometry {
  const A = 30, B = 9, pos: number[] = [], idx: number[] = [], rag = (a: number) => R * (0.72 + 0.4 * N.get(Math.cos(a) * 1.4 + seed, Math.sin(a) * 1.4, seed) + 0.16 * Math.abs(Math.sin(a * 4.5 + seed)));
  for (let j = 0; j <= B; j++) for (let i = 0; i <= A; i++) { const a = (i / A) * TAU, t = j / B, q = rag(i === A ? 0 : a) * t, x = x0 + Math.cos(a) * q, z = z0 + Math.sin(a) * q; pos.push(x, lie.at(x, z) + 0.13 * (1 - t ** 6) - 0.1 * t ** 6 + 0.05 * N.get(x * 1.6, 0, z * 1.6) * (1 - t), z); }
  for (let j = 0; j < B; j++) for (let i = 0; i < A; i++) { const a = j * (A + 1) + i, b = a + A + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  return paint(g, (x, _y, z) => { const v = smoothstep(0.1, 0, Math.abs(N.get(x * 1.1, 5, z * 1.1))), m = 0.5 + 0.5 * N.get(x * 2.6, 1, z * 2.6); return { c: mul(mix3(WET, DRY, v * 0.8), 0.6 + 0.7 * m), rough: lerp(0.16, 0.5, v) }; });
}

export interface NestBuild { plan: NestPlan; group: THREE.Group; burrows: THREE.Mesh[]; eggs: THREE.InstancedMesh; lid: THREE.Mesh; mat: THREE.MeshStandardMaterial; ruin: THREE.BufferGeometry; time: { value: number }; charge: THREE.BufferGeometry; dispose(): void }
/** Builds it, a little at a time. */
export function* buildNest(world: World, seat: Seat, seed: number, tier: 1 | 2 | 3, lie: Lie, hue: Rgb, soil: Rgb, gone: (id: string) => boolean): Generator<void, NestBuild> {
  const plan = planNest(seed, tier, lie), r = new Rng(hash32(seed, 0x1e57)), time = { value: 0 }, group = new THREE.Group(), own: { dispose(): void }[] = []; group.quaternion.copy(seat.quat); group.position.copy(seat.origin);
  const mat = patchLit(new THREE.MeshStandardMaterial({ roughness: 0.6, metalness: 0 }), seat.body.lit, {
    key: 'nest', uniforms: { uDetail: { value: world.tex.detail }, uTime: time }, vertPars: 'attribute vec4 aC, aE; varying vec4 vC; varying vec3 vE, vLQ; uniform float uTime;',
    vertBegin: `vC = aC; vLQ = position; float ph = 0.0;
      #ifdef USE_INSTANCING
        ph = instanceMatrix[3].x + instanceMatrix[3].z * 1.7;
      #endif
      vE = aE.rgb * (0.78 + 0.22 * sin(uTime * 1.4 + ph));`,
    fragPars: 'uniform sampler2D uDetail; varying vec4 vC; varying vec3 vE, vLQ;',
    color: 'vec4 dt = texture2D(uDetail, vLQ.xz * 0.55 + vLQ.y * 0.31), dt2 = texture2D(uDetail, vLQ.zy * 1.9 + vLQ.x * 0.8); diffuseColor.rgb = vC.rgb * mix(0.55, 1.35, smoothstep(0.35, 0.65, dt.r)) * mix(0.75, 1.25, dt2.r);',
    normal: 'normal = normalize(normal + vec3((dt.gb - 0.5) * 0.7 + (dt2.gb - 0.5) * 0.6, 0.0));', rough: 'roughnessFactor = clamp(vC.a + (dt2.r - 0.5) * 0.25, 0.08, 1.0);', gloss: '0.8',
    emissive: 'totalEmissiveRadiance += vE + diffuseColor.rgb * 0.12 * pow(1.0 - max(dot(normal, normalize(vViewPosition)), 0.0), 3.0);',
  }); own.push(mat);
  const add = (g: THREE.BufferGeometry, keep = false) => { const m = new THREE.Mesh(g, mat); m.castShadow = m.receiveShadow = true; group.add(m); if (!keep) own.push(g); return m; };
  const makes: THREE.BufferGeometry[] = []; for (const k of [0, 1]) { const sdf = burrowSdf(hash32(seed, k)), cell = 0.115; makes.push(yield* grown(sdf, [-3.2, -0.7, -3.2], [3.2, 3.8, 3.2], cell, resin(sdf, cell, hue, soil, (x, y, z) => { const inn = len(x, (y - 0.7) * 1.1, z - 0.2); const vein = smoothstep(0.22, 0.02, Math.abs(N.get(x * 2.1, y * 2.1, z * 1.3))), deep = smoothstep(1.3, -0.5, z); return smoothstep(1.3, 0.8, inn) * (0.03 + 0.1 * deep + 0.75 * vein * (0.25 + 0.75 * deep)) + smoothstep(0.3, 0.1, Math.abs(len(x, y - 0.95) - 0.6)) * smoothstep(1.2, 1.4, z) * 0.05; }))); own.push(makes[k]!); yield; }
  const ruin = yield* grown(ruinSdf, [-3.2, -0.5, -3.2], [3.2, 1.8, 3.2], 0.13, resin(ruinSdf, 0.13, hue, soil, () => 0)); own.push(ruin); yield;
  const burrows = plan.burrows.map((b) => { const m = add(gone(b.id) ? ruin : makes[b.make]!, true); m.position.copy(b.pos); m.rotation.y = b.turn; m.scale.setScalar(b.size); return m; });
  // The ribs round the larder, and everything that runs along the ground.
  const list: THREE.BufferGeometry[] = [creep(0, 0, plan.ring + 3.4, lie, 1)]; for (const [i, b] of plan.burrows.entries()) list.push(creep(b.pos.x, b.pos.z, b.r + 2.6, lie, 2 + i));
  yield;
  for (const p of plan.posts) { const g = lie.at(p.x, p.z), h = r.range(3.4, 5), lean = r.range(0.3, 0.62), tw = r.range(-0.8, 0.8), k = 1 / plan.ring, tx = -p.z * k * tw, tz = p.x * k * tw; list.push(sweep([V(p.x * 1.18, g - 0.4, p.z * 1.18), V(p.x * 1.2, g + h * 0.35, p.z * 1.2), V(p.x * (1.08 - lean * 0.25) + tx * 0.5, g + h * 0.75, p.z * (1.08 - lean * 0.25) + tz * 0.5), V(p.x * (1 - lean) + tx, g + h, p.z * (1 - lean) + tz)], (t) => lerp(0.44, 0.025, Math.pow(t, 0.8)), 9, (t, up) => ({ c: mix3(mix3(DRY, PALE, t * 0.9), WET, up < 0 ? 0.4 : 0), rough: 0.35, e: mul(hue, 0.05 * smoothstep(0.3, 0, t) * (up < 0 ? 1 : 0)) }), 0.1)); }
  yield;
  for (const b of plan.burrows) for (let i = 0; i < 4; i++) {
    // The first goes home. The others are only looking.
    const pts: V3[] = [], a0 = i ? r.next() * TAU : Math.atan2(-b.pos.z, -b.pos.x), l = i ? r.range(5, 10) : len(b.pos.x, b.pos.z) - plan.ring, n = 7; let a = a0; let x = b.pos.x + Math.cos(a) * b.r * 0.8, z = b.pos.z + Math.sin(a) * b.r * 0.8;
    for (let k = 0; k <= n; k++) { pts.push(V(x, lie.at(x, z) + (k === n ? -0.12 : 0.02 + 0.1 * Math.sin(k * 2.3 + i)), z)); a = i ? a + r.range(-0.5, 0.5) : Math.atan2(-z, -x) + r.range(-0.5, 0.5); x += Math.cos(a) * (l / n); z += Math.sin(a) * (l / n); }
    list.push(sweep(pts, (t) => (i ? 0.2 : 0.27) * (1 - t * (i ? 0.85 : 0.4)), 7, (t, up) => ({ c: mix3(DRY, up > 0.3 ? PALE : WET, 0.45), rough: 0.35, e: i ? undefined : mul(hue, 0.06 * smoothstep(0.75, 1, Math.sin(t * 22))) }), 0.08)); if (i === 1) yield;
  }
  // What is left of visitors.
  for (let i = 0; i < 9; i++) { const g = (yield* shape(r.pick(['ribs', 'bones', 'skull', 'bones']))).clone(), a = r.next() * TAU, q = i < 5 ? r.range(1.3, plan.ring - 0.9) : r.range(6, 14), x = Math.cos(a) * q, z = Math.sin(a) * q; if (plan.burrows.some((b) => len(b.pos.x - x, b.pos.z - z) < b.r + 0.6)) { g.dispose(); continue; } const s = r.range(0.8, 1.3); g.applyMatrix4(new THREE.Matrix4().compose(V(x, lie.at(x, z) + 0.05, z), new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), r.next() * TAU), V(s, s, s))); list.push(g); }
  const set = (g: THREE.BufferGeometry, p: V3, turn: number, s = 1) => { const c = g.clone(); c.applyMatrix4(new THREE.Matrix4().compose(p, new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), turn), V(s, s, s))); return c; };
  if (plan.body) list.push(set(yield* shape('sitter'), plan.body.pos, plan.body.turn)); list.push(set(yield* shape('chest'), plan.larder.clone().setY(plan.larder.y + 0.08), 0, 1.15)); yield;
  add(join(list)); yield;
  const lid = add(yield* shape('lid'), true), eg = yield* shape('clutch'), eggs = new THREE.InstancedMesh(eg, mat, Math.max(1, plan.eggs.length)); eggs.castShadow = eggs.receiveShadow = true; eggs.count = 0; group.add(eggs);
  // The size of a loaf, and it knows what it is for.
  const box = new THREE.CylinderGeometry(0.15, 0.17, 0.2, 10, 1), cap = new THREE.CylinderGeometry(0.05, 0.05, 0.06, 8); cap.translate(0, 0.13, 0); const charge = join([paint(box, (_x, y) => ({ c: Math.abs(y) < 0.05 ? [0.5, 0.1, 0.03] : [0.08, 0.08, 0.09], rough: 0.4 })), paint(cap, () => ({ c: [0.1, 0.02, 0.02], rough: 0.3, e: [4, 0.25, 0.1] }))]); own.push(charge);
  return { plan, group, burrows, eggs, lid, mat, ruin, time, charge, dispose: () => { for (const o of own) o.dispose(); eggs.dispose(); } };
}

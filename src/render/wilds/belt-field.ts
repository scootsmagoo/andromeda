import * as THREE from 'three';
import { TAU, clamp, lerp, smoothstep } from '../../core/math';
import { Noise } from '../../core/noise';
import { Rng, hash32 } from '../../core/rng';
import { spend } from '../../core/spare';
import { Glints } from '../stationkit';
import type { World } from '../world';
import { RIVER, SHADES, gritMesh, hazeMesh, rockMaterial, rockUniforms, streakMesh } from './belt-look';
import { LOOKS, Shape, chip, grow, plan, type BeltKind } from './belt-shape';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** How much rock there is at a point, 0 to 1: own axes, kilometres. The shader has the same sum. */
export function river(x: number, y: number, z: number) { const a = Math.hypot(x - RIVER.bend, z) - RIVER.bend, r = Math.hypot(x, y, z); return Math.exp((-a * a) / RIVER.wide ** 2 - (y * y) / RIVER.thick ** 2) * smoothstep(RIVER.ends[0], RIVER.ends[1], r); }
/** The other way about: so far along it, across it and above it, metres, to own axes. */
export function along(s: number, u: number, h: number, out: THREE.Vector3) { const B = RIVER.bend * 1000, f = s / B; return out.set(B - (B + u) * Math.cos(f), h, (B + u) * Math.sin(f)); }

export interface Rock {
  x: number; y: number; z: number; r: number; /** Which shape: 0 to 3 a boulder, 4 to 7 a mountain. */ shape: number;
  ax: number; ay: number; az: number; /** Radians a second. */ w: number; /** 0 to 1: where in its turn it starts, and its shade of grey. */ ph: number;
  /** Has ore in it. */ rich: number; /** 0 whole to 1 about to go. */ crack: number; hp: number; dead: boolean; key: number; /** Not drawn past here, or 0. */ fade: number;
}
export interface Loose extends Rock { vx: number; vy: number; vz: number; t: number; life: number; full: number; /** Worth bumping into. */ solid: boolean; /** Part of a storm. */ storm: boolean }
const blank = (): Rock => ({ x: 0, y: 0, z: 0, r: 0, shape: 0, ax: 0, ay: 1, az: 0, w: 0, ph: 0, rich: 0, crack: 0, hp: 1, dead: true, key: 0, fade: 0 });

class Batch {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry>; private bufs: THREE.InstancedBufferAttribute[]; n = 0;
  constructor(src: THREE.BufferGeometry, mat: THREE.Material, private cap: number, name: string) {
    const g = new THREE.InstancedBufferGeometry(); g.index = src.index; for (const k of ['position', 'normal', 'aInfo']) g.setAttribute(k, src.getAttribute(k));
    this.bufs = ['aP', 'aS', 'aM'].map((k) => { const b = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, b); return b; });
    this.mesh = new THREE.Mesh(g, mat); this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.name = name; g.instanceCount = 0;
  }
  add(q: Rock, k = 1) {
    if (this.n >= this.cap) return; const o = this.n++ * 4, [p, s, m] = this.bufs.map((b) => b.array) as [Float32Array, Float32Array, Float32Array];
    p[o] = q.x; p[o + 1] = q.y; p[o + 2] = q.z; p[o + 3] = q.r * k; s[o] = q.ax; s[o + 1] = q.ay; s[o + 2] = q.az; s[o + 3] = q.w; m[o] = q.ph; m[o + 1] = q.rich; m[o + 2] = q.crack; m[o + 3] = q.fade;
  }
  flush() { this.mesh.geometry.instanceCount = this.n; this.mesh.visible = this.n > 0; if (this.n) for (const b of this.bufs) { b.clearUpdateRanges(); b.addUpdateRange(0, this.n * 4); b.needsUpdate = true; } this.n = 0; }
  dispose() { this.mesh.geometry.dispose(); }
}
/** Stones too many to keep a list of: one to a cell, and only the cells about the ship are filled in. */
class Layer {
  slots: Rock[]; private at: Int32Array; cx = 1e9; cy = 0; cz = 0;
  constructor(readonly cell: number, readonly n: number, private id: number) { this.slots = Array.from({ length: n ** 3 }, blank); this.at = new Int32Array(n ** 3 * 3).fill(1 << 30); }
  private idx(i: number, j: number, k: number) { const n = this.n, m = (v: number) => ((v % n) + n) % n; return m(i) + (m(j) + m(k) * n) * n; }
  /** Whoever lives in a cell, if it is near enough to be known. */
  get(i: number, j: number, k: number): Rock | null { const o = this.idx(i, j, k), a = this.at; if (a[o * 3] !== i || a[o * 3 + 1] !== j || a[o * 3 + 2] !== k) return null; const r = this.slots[o]!; return r.dead ? null : r; }
  follow(x: number, y: number, z: number, make: (q: Rock, i: number, j: number, k: number, h: number) => void, clear = false) {
    const c = this.cell, i0 = Math.floor(x / c), j0 = Math.floor(y / c), k0 = Math.floor(z / c); if (!clear && i0 === this.cx && j0 === this.cy && k0 === this.cz) return false;
    this.cx = i0; this.cy = j0; this.cz = k0; const m = (this.n - 1) / 2, a = this.at;
    for (let k = k0 - m; k <= k0 + m; k++) for (let j = j0 - m; j <= j0 + m; j++) for (let i = i0 - m; i <= i0 + m; i++) {
      const o = this.idx(i, j, k); if (!clear && a[o * 3] === i && a[o * 3 + 1] === j && a[o * 3 + 2] === k) continue;
      a[o * 3] = i; a[o * 3 + 1] = j; a[o * 3 + 2] = k; const q = this.slots[o]!; q.dead = true; make(q, i, j, k, hash32(this.id, i, j, k));
    }
    return true;
  }
}

export interface Hit { t: number; rock: Rock | null }
/** All the rock there is, but for the hollow one. Points are metres from the middle of the belt, system axes. */
export class BeltField {
  readonly shapes: Shape[] = []; readonly u; readonly mat: THREE.MeshStandardMaterial; readonly plain: boolean;
  /** Mountains, the first of them with somebody living on it, and pairs that keep running into each other. */ readonly big: Rock[] = []; readonly pairs: { a: Rock; b: Rock; o: THREE.Vector3; d: THREE.Vector3; f: number; ph: number; was: number }[] = [];
  readonly hills: Rock[] = []; private hash = new Map<number, Rock[]>(); readonly loose: Loose[] = [];
  /** Own axes from system axes, and back. */ readonly own = new THREE.Quaternion(); readonly out = new THREE.Quaternion();
  /** Seconds since it was made: what everything turns by. */ clock = 0;
  readonly scene: THREE.Group; readonly fx: THREE.Group; private batches: Batch[][] = []; private chips!: Batch; private live: Batch[] = []; private trash: { dispose(): void }[] = []; private work: Generator<void>;
  private near = new Layer(250, 17, 1); private wide = new Layer(760, 15, 2); private lanes: Noise; private gone = new Set<number>(); private beat = 0; private dirty = true;
  /** For the shaders: where the eye is among the grit, how fast it all goes by. */
  private gu; private hu; private su; private sparkle: Glints; /** 0 in the open to 1 deep in the hollow one: no sun, no dust. */ dark = 0; ready = false;
  /** Drawn from here, metres from the middle, and what the ship is doing. */ readonly eye = V(); readonly ship = V(); readonly shipV = V(); readonly nose = V(0, 0, -1); shipR = 10; head = 1.1;
  readonly fire = { at: V(), size: 300, c: new THREE.Color(0, 0, 0) };
  /** Kept clear of rock: the hollow one and its doorsteps. */ readonly keep: { p: THREE.Vector3; r: number }[] = [];
  private much = 0; private shades: { p: THREE.Vector3; r: number; k: number }[] = Array.from({ length: SHADES }, () => ({ p: V(), r: 0, k: 0 })); readonly loom: { p: THREE.Vector3; r: number }[] = [];

  constructor(readonly w: World, readonly at: THREE.Vector3, readonly kind: BeltKind, readonly seed: number) {
    const L = LOOKS[kind], r = new Rng(seed), me = this; this.lanes = new Noise(seed ^ 0x77); this.plain = w.lean < 1 || w.quality === 'low';
    this.own.setFromEuler(new THREE.Euler(r.range(-0.5, 0.5), r.range(0, TAU), r.range(-0.6, 0.6))); this.out.copy(this.own).invert();
    this.u = rockUniforms(w, L); this.mat = rockMaterial(w.lit, this.u, this.plain); this.trash.push(this.mat);
    class Drift extends THREE.Group { override updateMatrixWorld(force?: boolean) { me.frame(); this.position.copy(me.at).sub(me.w.camPos); super.updateMatrixWorld(force); } }
    this.scene = new Drift(); this.fx = new Drift(); this.scene.visible = this.fx.visible = false; w.scene.add(this.scene); w.fx.add(this.fx);
    this.gu = { uAt: { value: V() }, uMuch: { value: 0 }, uShip: { value: new THREE.Vector4(0, 0, 0, 10) }, uClock: this.u.uClock, uShade: this.u.uShade };
    this.su = { uAt: this.gu.uAt, uShip: this.gu.uShip, uMuch: this.gu.uMuch, uRun: { value: V() }, uTint: { value: new THREE.Color(...L.dust) } };
    this.hu = { uBack: { value: new THREE.Matrix3() }, uTan: { value: new THREE.Vector2() }, uEye: { value: V() }, uSunL: { value: V(0, 1, 0) }, uSunC: { value: new THREE.Color() }, uDust: { value: new THREE.Color(...L.dust) }, uWarm: { value: new THREE.Color(0.02, 0.008, 0.004) }, uCast: { value: Array.from({ length: SHADES }, () => new THREE.Vector4()) }, uMuch: { value: 1 }, uIn: { value: 0 }, uFlow: { value: (seed % 97) / 97 }, uPow: { value: 1 } };
    const lean = this.plain ? (w.lean < 1 ? 0.45 : 0.7) : 1;
    // These three go with the eye and not with the belt.
    class Here extends THREE.Group { override updateMatrixWorld() { this.matrixWorld.identity(); for (const c of this.children) { c.matrixWorld.identity(); } } }
    const grit = new Here(), glow = new Here(), g = gritMesh(w, L, Math.round(2000 * lean), this.gu), s = streakMesh(w, Math.round(620 * lean), this.su), h = hazeMesh(w, this.plain ? (w.lean < 1 ? 7 : 10) : w.quality === 'high' ? 20 : 15, this.hu);
    grit.add(g); glow.add(h, s); this.scene.add(grit); this.fx.add(glow); for (const m of [g, s, h]) this.trash.push(m.geometry, m.material as THREE.Material);
    this.sparkle = new Glints(420, w.pipe.depthUniforms, this.u.uClock); this.fx.add(this.sparkle.mesh); this.trash.push(this.sparkle);
    this.lay(r); this.work = this.build();
  }
  /** Where the big things are. */
  private lay(r: Rng) {
    const put = (q: Rock, p: THREE.Vector3) => { q.x = p.x; q.y = p.y; q.z = p.z; }, p = V(), turn = (q: Rock, w: number) => { const z = r.range(-1, 1), a = r.range(0, TAU), k = Math.sqrt(1 - z * z); q.ax = Math.cos(a) * k; q.ay = z; q.az = Math.sin(a) * k; q.w = w * (r.chance(0.5) ? 1 : -1); q.ph = r.next(); q.dead = false; };
    const side = r.chance(0.5) ? 1 : -1; along(side * r.range(21e3, 25e3), r.range(-3e3, 3e3), r.range(-900, 900), p).applyQuaternion(this.out); this.keep.push({ p: p.clone(), r: 5600 });
    const hows = [4, 6, 7, 5, 4, 6, 5, 7, 6, 4, 5, 7, 6];
    hows.forEach((shape, i) => {
      const q = blank(); for (let k = 0; k < 40; k++) { if (i === 0) along(-side * r.range(5e3, 9e3), r.range(-3e3, 3e3), r.range(-500, 900), p); else along(r.range(-50e3, 50e3), r.gauss() * 8500, r.gauss() * 1900, p); p.applyQuaternion(this.out); if (this.keep.every((z) => z.p.distanceTo(p) > 11e3) && this.big.every((z) => Math.hypot(z.x - p.x, z.y - p.y, z.z - p.z) > 6500)) break; }
      put(q, p); q.r = i === 0 ? 1150 : r.range(700, 1650); q.shape = shape; turn(q, r.range(0.0012, 0.004)); if (i === 0) q.w = 0.0012; q.hp = 1e9; q.key = -1 - i; this.big.push(q);
    });
    // Three pairs that cannot leave each other alone.
    for (let i = 0; i < 3; i++) { const m = this.big[i * 2]!, o = V(r.gauss(), r.gauss() * 0.5, r.gauss()).setLength(m.r + r.range(1700, 2600)).add(V(m.x, m.y, m.z)), d = V(r.gauss(), r.gauss(), r.gauss()).normalize(), make = () => { const q = blank(); q.r = r.range(230, 380); q.shape = r.int(0, 3); turn(q, r.range(0.01, 0.03)); q.hp = 1e9; q.key = -50 - this.big.length; q.crack = 0.12; this.big.push(q); return q; }; this.pairs.push({ a: make(), b: make(), o, d, f: TAU / r.range(34, 52), ph: r.range(0, 3), was: 1 }); }
    for (let n = 0, i = 0; n < 820 && i < 5000; i++) {
      const s = r.range(-64e3, 64e3), u = r.gauss() * 9500, h = r.gauss() * 2700; along(s, u, h, p); if (r.next() > river(p.x / 1e3, p.y / 1e3, p.z / 1e3) * 1.6) continue; if (r.next() > 0.45 + 0.9 * this.lanes.get(p.x * 1.4e-4, p.y * 3e-4, p.z * 1.4e-4)) continue; p.applyQuaternion(this.out);
      const q = blank(), rich = r.chance(0.3); q.r = rich ? r.range(70, 165) : 75 + 360 * r.next() ** 2.4; if (this.keep.some((z) => z.p.distanceTo(p) < z.r + q.r + 300) || this.big.some((z) => Math.hypot(z.x - p.x, z.y - p.y, z.z - p.z) < z.r * 1.15 + q.r)) continue;
      put(q, p); q.shape = q.r > 210 ? r.int(4, 7) : r.int(0, 3); turn(q, r.range(0.006, 0.05) * (120 / (q.r + 60))); q.rich = rich ? 1 : 0; q.hp = rich ? 110 + q.r * 1.7 : 1e9; q.key = 1e6 + n; this.hills.push(q); n++;
      const k = this.hkey(Math.floor(q.x / 3000), Math.floor(q.y / 3000), Math.floor(q.z / 3000)); const l = this.hash.get(k); if (l) l.push(q); else this.hash.set(k, [q]);
    }
  }
  private hkey(i: number, j: number, k: number) { return i + 64 + (j + 64) * 128 + (k + 64) * 16384; }
  private *build(): Generator<void> {
    const base = hash32(this.seed & 3, this.kind.charCodeAt(0), this.kind.length), c = chip(); this.trash.push(c); this.chips = new Batch(c, this.mat, 5200, 'chips'); this.scene.add(this.chips.mesh);
    const caps = [[60, 420, 1500], [20, 90, 500]] as const;
    const add = (i: number, s: Shape, from: number) => { this.shapes[i] = s; this.trash.push(...s.lods.map((g) => ({ dispose: () => g.dispose() }))); this.batches[i] = s.lods.map((g, k) => { const b = new Batch(g, this.mat, caps[i < 4 ? 0 : 1][from + k]!, `rock${i}.${from + k}`); this.scene.add(b.mesh); return b; }); };
    for (let i = 0; i < 4; i++) add(i, yield* grow(plan(this.kind, hash32(base, i), 0), false, [0.085, 0.17, 0.4]), 0);
    for (let i = 0; i < 4; i++) { this.live[i] = new Batch(this.shapes[i]!.lods[1]!, this.mat, 90, `loose${i}`); this.scene.add(this.live[i]!.mesh); }
    // Good enough to be seen by now. The mountains stand in as lumps until they have been carved.
    this.scene.visible = this.fx.visible = true; this.ready = true; yield; const fine = this.plain ? 0.055 : 0.038;
    for (let i = 4; i < 8; i++) add(i, yield* grow(plan(this.kind, hash32(base, i), i - 3), true, [fine, 0.1, 0.26]), 0);
    this.whole = true;
  }
  /** Every shape is there. */ whole = false;
  private fill = (q: Rock, i: number, j: number, k: number, h: number) => {
    const L = this.filling, c = L.cell, near = L === this.near, key = h % 0x7fffffff + (near ? 0 : 0x80000000); if (this.gone.has(key)) return; let s = h;
    const nx = () => { s = (Math.imul(s ^ (s >>> 15), 0x2c1b3c6d) + 0x9e3779b9) >>> 0; s = (s ^ (s >>> 13)) >>> 0; return s / 4294967296; };
    const big = nx(), r = near ? 3.5 + 22 * big ** 3.2 : 24 + 52 * big ** 2.2, m = r * 1.3, x = i * c + m + nx() * (c - 2 * m), y = j * c + m + nx() * (c - 2 * m), z = k * c + m + nx() * (c - 2 * m), p = this.tmp.set(x, y, z).applyQuaternion(this.own), d = river(p.x / 1e3, p.y / 1e3, p.z / 1e3); if (d < 0.01) return;
    if (nx() > d * (near ? 1.25 : 1.05) * (0.42 + 1.5 * Math.max(0, this.lanes.get(p.x * 3.1e-4, p.y * 6e-4, p.z * 3.1e-4) + 0.28))) return;
    for (const b of this.big) if ((b.x - x) ** 2 + (b.y - y) ** 2 + (b.z - z) ** 2 < (b.r * 0.62) ** 2) return; for (const b of this.keep) if ((b.p.x - x) ** 2 + (b.p.y - y) ** 2 + (b.p.z - z) ** 2 < b.r ** 2) return;
    q.x = x; q.y = y; q.z = z; q.r = r; q.shape = (nx() * 4) | 0; const zz = nx() * 2 - 1, a = nx() * TAU, kk = Math.sqrt(1 - zz * zz); q.ax = Math.cos(a) * kk; q.ay = zz; q.az = Math.sin(a) * kk; q.w = (0.06 + 0.5 * nx()) * (r < 26 ? 1 : 0.35); q.ph = nx(); q.rich = nx() < 0.02 ? 1 : 0; q.crack = 0; q.hp = near ? 6 + r * 2.2 : 40 + r * 3; q.dead = false; q.key = key; q.fade = near ? 2050 : 5400;
  };
  private filling = this.near; private tmp = V();

  // ------------------------------------------------------------ what is where

  /** Metres from a point to one rock, less than nothing inside. */
  to(q: Rock, x: number, y: number, z: number) {
    const dx = x - q.x, dy = y - q.y, dz = z - q.z, l = Math.sqrt(dx * dx + dy * dy + dz * dz), s = this.shapes[q.shape]; if (l > q.r * 1.9 || !s) return l - q.r * (s?.reach ?? 1.2);
    // Turned back by however far it has turned.
    const a = -(q.ph * TAU + this.clock * q.w), c = Math.cos(a), n = Math.sin(a), k = (q.ax * dx + q.ay * dy + q.az * dz) * (1 - c), i = 1 / q.r;
    return s.at((dx * c + (q.ay * dz - q.az * dy) * n + q.ax * k) * i, (dy * c + (q.az * dx - q.ax * dz) * n + q.ay * k) * i, (dz * c + (q.ax * dy - q.ay * dx) * n + q.az * k) * i) * q.r;
  }
  /** Everything within reach of a point that is at least so big. */
  private each(x: number, y: number, z: number, least: number, f: (q: Rock) => void) {
    for (const q of this.big) f(q);
    { const c = 3000, i = Math.floor(x / c), j = Math.floor(y / c), k = Math.floor(z / c); for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (let d = -1; d < 2; d++) { const l = this.hash.get(this.hkey(i + a, j + b, k + d)); if (l) for (const q of l) if (!q.dead) f(q); } }
    for (const L of least < 26 ? [this.near, this.wide] : [this.wide]) { const i = Math.floor(x / L.cell), j = Math.floor(y / L.cell), k = Math.floor(z / L.cell); for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (let d = -1; d < 2; d++) { const q = L.get(i + a, j + b, k + d); if (q && q.r >= least) f(q); } }
    for (const q of this.loose) if (q.solid && q.r >= least) f(q);
  }
  /** The nearest, and how far. `big` leaves out everything under a hill. */
  closest = { far: Infinity, rock: null as Rock | null, big: Infinity }; private asked = V(1e18, 0, 0); private askedAt = -1;
  about(x: number, y: number, z: number) {
    const C = this.closest; if (this.asked.x === x && this.asked.y === y && this.asked.z === z && this.askedAt === this.clock) return C;
    this.asked.set(x, y, z); this.askedAt = this.clock; C.far = C.big = 1e5; C.rock = null;
    this.each(x, y, z, 0, (q) => { const rough = Math.sqrt((x - q.x) ** 2 + (y - q.y) ** 2 + (z - q.z) ** 2) - q.r * 1.5; if (rough > C.far && (q.r < 70 || rough > C.big)) return; const d = this.to(q, x, y, z); if (d < C.far) { C.far = d; C.rock = q; } if (q.r >= 70 && d < C.big) C.big = d; });
    return C;
  }
  /** What will stop a ship: pebbles and small boulders do not. */
  gap(x: number, y: number, z: number, least = 20) { let g = 1e5; this.each(x, y, z, least, (q) => { const l = Math.sqrt((x - q.x) ** 2 + (y - q.y) ** 2 + (z - q.z) ** 2) - q.r * 1.5; if (l < g) g = Math.min(g, this.to(q, x, y, z)); }); return g; }
  /** The same, but only things flying loose. */
  looseGap(x: number, y: number, z: number) { let g = 1e5; for (const q of this.loose) if (q.solid && q.r >= 20) { const l = Math.sqrt((x - q.x) ** 2 + (y - q.y) ** 2 + (z - q.z) ** 2) - q.r * 1.5; if (l < g) g = Math.min(g, this.to(q, x, y, z)); } return g; }
  private few: Rock[] = [];
  /** The little ones in the cells round a point. The same list every time. */
  solids(x: number, y: number, z: number): readonly Rock[] { const o = this.few, L = this.near, c = L.cell, i = Math.floor(x / c), j = Math.floor(y / c), k = Math.floor(z / c); o.length = 0; for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (let d = -1; d < 2; d++) { const q = L.get(i + a, j + b, k + d); if (q) o.push(q); } return o; }
  private hitT = { t: Infinity, rock: null as Rock | null };
  private strike(q: Rock, o: THREE.Vector3, d: THREE.Vector3, range: number) {
    const H = this.hitT, dx = q.x - o.x, dy = q.y - o.y, dz = q.z - o.z, b = dx * d.x + dy * d.y + dz * d.z, R = q.r * (this.shapes[q.shape]?.reach ?? 1.2), c = dx * dx + dy * dy + dz * dz - R * R, e = b * b - c; if (e < 0 || (b < 0 && c > 0)) return;
    const s = Math.sqrt(e); let t = Math.max(0, b - s); const end = Math.min(b + s, range, H.t); for (let i = 0; i < 40 && t < end; i++) { const g = this.to(q, o.x + d.x * t, o.y + d.y * t, o.z + d.z * t); if (g < 0.25 + q.r * 0.004) { H.t = t; H.rock = q; return; } t += Math.max(g * 0.8, 0.2); }
  }
  /** How far along a line the first rock is. */
  ray(o: THREE.Vector3, d: THREE.Vector3, range: number): Hit {
    const H = this.hitT; H.t = Infinity; H.rock = null; for (const q of this.big) this.strike(q, o, d, range); for (const q of this.loose) if (q.r > 4) this.strike(q, o, d, range);
    // Along the line, a cell at a time. Nothing small ever sticks out of its own.
    for (const L of [this.near, this.wide]) { const c = L.cell; let i = Math.floor(o.x / c), j = Math.floor(o.y / c), k = Math.floor(o.z / c), t = 0; const si = d.x > 0 ? 1 : -1, sj = d.y > 0 ? 1 : -1, sk = d.z > 0 ? 1 : -1, ix = 1 / (Math.abs(d.x) || 1e-9), iy = 1 / (Math.abs(d.y) || 1e-9), iz = 1 / (Math.abs(d.z) || 1e-9); let tx = (d.x > 0 ? (i + 1) * c - o.x : o.x - i * c) * ix, ty = (d.y > 0 ? (j + 1) * c - o.y : o.y - j * c) * iy, tz = (d.z > 0 ? (k + 1) * c - o.z : o.z - k * c) * iz;
      for (let n = 0; n < 60 && t < Math.min(range, H.t); n++) { const q = L.get(i, j, k); if (q) this.strike(q, o, d, range); if (tx < ty && tx < tz) { t = tx; tx += c * ix; i += si; } else if (ty < tz) { t = ty; ty += c * iy; j += sj; } else { t = tz; tz += c * iz; k += sk; } } }
    const m = 520, seen = this.hills; for (let i = 0; i < seen.length; i++) { const q = seen[i]!; if (q.dead) continue; const dx = q.x - o.x, dy = q.y - o.y, dz = q.z - o.z; if (Math.abs(dx) > range + m || Math.abs(dy) > range + m || Math.abs(dz) > range + m) continue; this.strike(q, o, d, range); }
    return H;
  }
  /** Everything small enough to be picked up, within so far. */
  nearby(x: number, y: number, z: number, far: number, f: (q: Rock) => void) { const f2 = far * far; for (const l of [this.near.slots, this.wide.slots, this.loose]) for (const q of l) if (!q.dead && (q.x - x) ** 2 + (q.y - y) ** 2 + (q.z - z) ** 2 < f2) f(q); }
  /** Rich ones about, nearest first, for somebody looking for one. */
  lode(p: THREE.Vector3): Rock | null { let b: Rock | null = null, bd = Infinity; for (const q of this.hills) if (q.rich && !q.dead) { const d = (q.x - p.x) ** 2 + (q.y - p.y) ** 2 + (q.z - p.z) ** 2; if (d < bd) { bd = d; b = q; } } return b; }
  touch() { this.dirty = true; }
  /** Takes a rock away for as long as the player is about. */
  lose(q: Rock) { q.dead = true; if (q.key >= 0) this.gone.add(q.key); const i = this.loose.indexOf(q as Loose); if (i >= 0) this.loose.splice(i, 1); this.dirty = true; }
  throw(x: number, y: number, z: number, vx: number, vy: number, vz: number, r: number, life: number, o: { solid?: boolean; storm?: boolean; rich?: number; crack?: number } = {}): Loose {
    if (this.loose.length > 300) this.loose.shift(); const a = V().randomDirection(), q: Loose = { x, y, z, r, shape: (Math.random() * 4) | 0, ax: a.x, ay: a.y, az: a.z, w: (0.3 + Math.random() * 1.6) * Math.min(1, 26 / r), ph: Math.random(), rich: o.rich ?? 0, crack: o.crack ?? 0, hp: 5 + r * 2, dead: false, key: -1000, fade: 0, vx, vy, vz, t: 0, life, full: r, solid: !!o.solid, storm: !!o.storm };
    this.loose.push(q); return q;
  }

  // ------------------------------------------------------------ every frame

  /** `p` is where the player is and `v` how fast, `eye` where they look from. */
  update(dt: number, onKnock: (p: THREE.Vector3, r: number) => void) {
    if (!this.whole) { spend(this.shipV.lengthSq() < 1 ? 24 : 4, () => !!this.work.next().done || this.whole); if (!this.ready) return; }
    this.clock += dt; this.u.uClock.value = this.clock; const S = this.ship; this.eye.copy(this.w.camPos).sub(this.at);
    this.filling = this.near; if (this.near.follow(S.x, S.y, S.z, this.fill)) this.dirty = true; this.filling = this.wide; if (this.wide.follow(S.x, S.y, S.z, this.fill)) this.dirty = true;
    for (const p of this.pairs) {
      const s = Math.abs(Math.sin(this.clock * p.f + p.ph)), touch = (p.a.r + p.b.r) * 0.93, d = touch + 420 * s, k = p.a.r / (p.a.r + p.b.r); p.a.x = p.o.x + p.d.x * d * (1 - k); p.a.y = p.o.y + p.d.y * d * (1 - k); p.a.z = p.o.z + p.d.z * d * (1 - k); p.b.x = p.o.x - p.d.x * d * k; p.b.y = p.o.y - p.d.y * d * k; p.b.z = p.o.z - p.d.z * d * k;
      const c = Math.sin(this.clock * p.f + p.ph) >= 0 ? 1 : -1; if (c !== p.was) { p.was = c; onKnock(V(p.a.x - p.d.x * p.a.r * 0.95, p.a.y - p.d.y * p.a.r * 0.95, p.a.z - p.d.z * p.a.r * 0.95), (p.a.r + p.b.r) / 2); }
    }
    for (let i = this.loose.length - 1; i >= 0; i--) { const q = this.loose[i]!; q.t += dt; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; if (q.t > q.life) { this.loose.splice(i, 1); continue; } q.r = q.full * smoothstep(q.life, q.life * 0.8, q.t); q.crack = Math.max(0, q.crack - dt * 0.12); if (!q.storm) { const k = Math.exp(-dt * 0.12); q.vx *= k; q.vy *= k; q.vz *= k; } }
    if (--this.beat <= 0 || this.dirty) { this.beat = 6; this.dirty = false; this.sort(); }
    for (const q of this.loose) this.live[q.shape]!.add(q); for (const b of this.live) b.flush();
    const o = this.tmp.copy(S).applyQuaternion(this.own); this.much += (clamp(river(o.x / 1e3, o.y / 1e3, o.z / 1e3) * 1.3, 0, 1) * (1 - this.dark) - this.much) * Math.min(1, dt * 2);
  }
  /** Which mesh each of them gets, and which of them get none. */
  private sort() {
    const e = this.eye, n = this.nose, C = this.chips, fine = this.plain ? 0.6 : 1;
    const put = (q: Rock) => {
      const dx = q.x - e.x, dy = q.y - e.y, dz = q.z - e.z, d2 = dx * dx + dy * dy + dz * dz, d = Math.sqrt(d2); if (q.fade && d > q.fade) return; const f = dx * n.x + dy * n.y + dz * n.z; if (f < -0.1 * d - q.r * 2 && d > 260 + q.r * 2) return;
      const k = (d / q.r) / fine, b = this.batches[q.shape]; if (!b) { C.add(q); return; }
      if (q.shape < 4) { if (k > 46) C.add(q); else b[k < 7 ? 0 : k < 19 ? 1 : 2]!.add(q); } else if (k > 90) C.add(q); else b[k < 5.5 ? 0 : k < 17 ? 1 : 2]!.add(q);
    };
    // The nearest first, so that if anything has to be left out it is dust in the distance.
    for (const q of this.big) if (this.dark < 0.99) put(q); if (this.dark < 0.99) { for (const q of this.hills) if (!q.dead) put(q); for (const q of this.wide.slots) if (!q.dead) put(q); for (const q of this.near.slots) if (!q.dead) put(q); }
    for (const l of this.batches) for (const b of l) b.flush(); C.flush();
    const G = this.sparkle, D = this.su.uTint.value; G.reset(); if (this.dark < 0.5) for (const q of this.hills) { const d = Math.hypot(q.x - e.x, q.y - e.y, q.z - e.z); if (d < 9000 || q.dead) continue; const k = smoothstep(9000, 26e3, d) * 0.55; if (q.rich) { const c = this.u.uOre.value; G.add(q.x, q.y, q.z, q.r * 0.9, c.r * k, c.g * k, c.b * k, 1 + q.ph * 0.999); } else G.add(q.x, q.y, q.z, q.r * 0.8, D.r * k * 1.4, D.g * k * 1.4, D.b * k * 1.4, 1 + q.ph * 0.999); } G.flush();
    // Whatever looms largest throws the shadows.
    for (const s of this.shades) s.r = s.k = 0; const offer = (x: number, y: number, z: number, r: number) => { const k = r / (Math.hypot(x - e.x, y - e.y, z - e.z) + r * 0.5); let w = this.shades[0]!; for (const s of this.shades) if (s.k < w.k) w = s; if (k > w.k) { w.p.set(x, y, z); w.r = r; w.k = k; } };
    for (const l of this.loom) offer(l.p.x, l.p.y, l.p.z, l.r); for (const q of this.big) offer(q.x, q.y, q.z, q.r * 0.86); for (const q of this.hills) if (!q.dead && q.r > 110) offer(q.x, q.y, q.z, q.r * 0.8); this.shades.sort((a, b) => b.k - a.k);
  }
  private m3 = new THREE.Matrix4(); private q = new THREE.Quaternion();
  /** Last thing before a picture: everything that is measured from the eye. */
  private frame() {
    const w = this.w, cam = w.camera, eye = this.eye.copy(w.camPos).sub(this.at), rot = cam.matrixWorldInverse, H = this.hu, own = this.own, G = this.gu;
    this.u.uShade.value.forEach((v, i) => { const s = this.shades[i]!; const p = this.tmp.copy(s.p).sub(eye).applyMatrix4(rot); v.set(p.x, p.y, p.z, s.r); this.tmp.copy(s.p).applyQuaternion(own).multiplyScalar(0.001); H.uCast.value[i]!.set(this.tmp.x, this.tmp.y, this.tmp.z, s.r * 0.001); });
    { const p = this.tmp.copy(this.ship).sub(eye); G.uShip.value.set(p.x, p.y, p.z, this.shipR); p.applyMatrix4(rot); this.u.uHead.value.set(p.x, p.y, p.z, this.head); this.u.uHeadD.value.copy(this.nose).transformDirection(rot); }
    this.u.uFill.value.copy(this.su.uTint.value).multiply(w.lit.uSunE.value).multiplyScalar(0.036 * (0.35 + 0.65 * this.much) * (1 - this.dark));
    { const p = this.tmp.copy(this.fire.at).sub(eye).applyMatrix4(rot); this.u.uFire.value.set(p.x, p.y, p.z, this.fire.size); this.u.uFireC.value.copy(this.fire.c); }
    const m = (v: number) => ((v / 620) % 1 + 1) % 1; G.uAt.value.set(m(eye.x), m(eye.y), m(eye.z)); G.uMuch.value = this.much; this.su.uRun.value.copy(this.shipV).multiplyScalar(0.03).clampLength(0, 60);
    const t = Math.tan((cam.fov * Math.PI) / 360); H.uTan.value.set(t * cam.aspect, t); this.m3.makeRotationFromQuaternion(this.q.copy(own).multiply(cam.quaternion)); H.uBack.value.setFromMatrix4(this.m3); H.uEye.value.copy(eye).multiplyScalar(0.001).applyQuaternion(own);
    const sun = this.tmp.copy(w.nearest.sunDir); H.uSunL.value.copy(sun.applyQuaternion(own)); H.uSunC.value.copy(w.lit.uSunE.value).multiplyScalar(0.075); H.uIn.value = this.dark; H.uPow.value = lerp(2.1, 1, smoothstep(45, 90, H.uEye.value.length()));
    // Nothing of the sun gets to a ship inside a mountain, or behind one.
    if (this.dark > 0) { w.self.uSunE.value.copy(w.lit.uSunE.value).multiplyScalar(1 - this.dark); w.self.uStarAmb.value.copy(w.lit.uStarAmb.value).lerp(this.lamp, this.dark); }
    else { let k = 1; const d = this.ship, S = w.nearest.sunDir; for (const s of this.shades) { if (!s.r) continue; const x = s.p.x - d.x, y = s.p.y - d.y, z = s.p.z - d.z, t2 = x * S.x + y * S.y + z * S.z; if (t2 < s.r) continue; k *= 1 - (1 - smoothstep(s.r * 0.72, s.r + t2 * 0.012, Math.hypot(x - S.x * t2, y - S.y * t2, z - S.z * t2))); } w.self.uSunE.value.copy(w.lit.uSunE.value).multiplyScalar(k); }
  }
  readonly lamp = new THREE.Color(0.5, 0.32, 0.2);
  dispose() { this.w.scene.remove(this.scene); this.w.fx.remove(this.fx); for (const l of this.batches) for (const b of l) b.dispose(); for (const b of this.live) b.dispose(); this.chips?.dispose(); for (const t of this.trash) t.dispose(); }
}

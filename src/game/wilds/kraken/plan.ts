import * as THREE from 'three';
import { TAU, clamp, lerp, smoothstep } from '../../../core/math';
import { Rng, hash32 } from '../../../core/rng';

/**
 * How the Tangle lies: fifty-six strands wound into a ball round something warm, and a thousand wrecks held against them. No drawing here.
 * Everything is in metres from the middle, along the axes of the system. It can lie three ways: wound up, opened out like a flower, or let go.
 */
type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const OUTER = 20e3, HOLLOW = 7200, STRANDS = 56, NODES = 48, WARM = 330;
export type Lie = 'tangle' | 'flower' | 'loose';
/** One strand in four comes all the way in to the warm thing. The rest have their roots among the wrecks. */
export const spoke = (i: number) => i % 4 === 0;
/** Kinds of wreck, in the order they are drawn. */
export const KIND = ['capital', 'broken', 'hauler', 'barge', 'freighter', 'courier', 'ribs', 'wheel', 'hulk'] as const;
export type Kind = (typeof KIND)[number];
/** Half length and half width of each, metres, before scaling. The hulk is a pipe one can fly down. */
export const SIZE: Record<Kind, readonly [number, number]> = { capital: [430, 72], broken: [250, 74], hauler: [145, 24], barge: [112, 18], freighter: [80, 15], courier: [16, 5], ribs: [520, 26], wheel: [150, 700], hulk: [640, 150] };
export interface Wreck { kind: Kind; strand: number; u: number; off: V3; pos: V3; quat: THREE.Quaternion; s: number; seed: number; /** Cabin lights still on, 0 to 1. */ lit: number; /** Not where the plan says any more: something has it. */ loose: boolean; gone: boolean }
interface Curve { a: V3; b: V3; c: V3; R: number; turns: number; ph: number; thick: number; swell: number }

const out = (rng: Rng) => { const z = rng.range(-1, 1), t = rng.range(0, TAU), r = Math.sqrt(1 - z * z); return V(Math.cos(t) * r, z, Math.sin(t) * r); };
const q = V(), t0 = V(), t1 = V();

export class Plan {
  readonly curves: Curve[] = []; readonly wrecks: Wreck[] = []; readonly mouths: V3[] = [];
  /** Which way it faces when it opens. */ readonly face: V3; private fa = V(); private fb = V();
  constructor(readonly seed: number, face: V3) {
    const rng = new Rng(seed); this.face = face.clone().normalize();
    this.fa.set(0, 1, 0); if (Math.abs(this.face.y) > 0.9) this.fa.set(1, 0, 0); this.fa.cross(this.face).normalize(); this.fb.crossVectors(this.face, this.fa);
    // Six ways in, one of them never far round from wherever somebody turns up.
    const tw = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), out(rng)); for (const m of [V(1, 0, 0), V(-1, 0, 0), V(0, 1, 0), V(0, -1, 0), V(0, 0, 1), V(0, 0, -1)]) this.mouths.push(m.applyQuaternion(tw));
    for (let i = 0; i < STRANDS; i++) {
      const a = out(rng), b = out(rng); b.addScaledVector(a, -a.dot(b)).normalize();
      this.curves.push({ a, b, c: V().crossVectors(a, b), R: rng.range(11.5e3, 18e3), turns: rng.range(0.75, 1.3), ph: rng.range(0, TAU), thick: 48 + 150 * rng.next() ** 2.2, swell: rng.range(0.16, 0.46) });
    }
    const W: readonly [Kind, number, number, number][] = [['capital', 9, 1.2, 2.4], ['broken', 10, 1.3, 2.6], ['hauler', 20, 1.8, 4.2], ['barge', 17, 2, 4.6], ['freighter', 20, 2.2, 5.5], ['courier', 8, 3, 7], ['ribs', 9, 1, 2.1], ['wheel', 1.6, 1, 1.7]], all = W.reduce((n, w) => n + w[1], 0);
    const pick = () => { let k = rng.range(0, all); for (const w of W) if ((k -= w[1]) < 0) return w; return W[4]!; };
    for (let i = 0; i < STRANDS; i++) for (let n = 0; n < 10; n++) {
      const u = 0.17 + (0.8 * (n + rng.range(0.1, 0.9))) / 10, crowd = 1 + (rng.next() * rng.next() * 6 | 0);
      for (let k = 0; k < crowd; k++) { const w = pick(); this.wind(rng, i, clamp(u + k * rng.range(0.003, 0.008), 0, 0.98), w[0], rng.range(w[2], w[3])); }
    }
    // Hulks one can hide in, hanging round the hollow in the middle, each lying across the way to it.
    for (let i = 0; i < 6; i++) { const m = this.mouths[i]!, side = V().crossVectors(m, out(rng)).normalize(), d = m.clone().multiplyScalar(0.8).addScaledVector(side, 0.6).normalize(); this.wrecks.push({ kind: 'hulk', strand: -1, u: 0, off: d.multiplyScalar(rng.range(5200, 6400)), pos: V(), quat: new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), V().crossVectors(d, m).normalize()), s: 1, seed: rng.next(), lit: 0.6, loose: false, gone: false }); }
    // What the nest is lined with.
    for (let i = 0; i < 46; i++) { const w = pick(), d = out(rng), kind = w[0] === 'wheel' || w[0] === 'capital' ? 'ribs' : w[0]; this.wrecks.push({ kind, strand: -1, u: 0, off: d.multiplyScalar(rng.range(1000, 1900)), pos: V(), quat: new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), V().crossVectors(d, out(rng)).normalize()), s: kind === 'ribs' ? 0.8 : rng.range(1.2, 2.4), seed: rng.next(), lit: 0, loose: false, gone: false }); }
    // The biggest of them, caught on the outside where anybody coming can see what they were. More of them on the sunny side.
    const big = new Rng(seed ^ 0xb16), HERO: readonly [Kind, number][] = [['capital', 4.6], ['broken', 5], ['wheel', 2.9], ['capital', 3.8], ['ribs', 3.6], ['barge', 11], ['broken', 4], ['hauler', 8.5]];
    for (let i = 0, n = 0; i < 400 && n < 26; i++) {
      const way = out(big); if (n < 17 && way.dot(this.face) < 0.15) continue; if (this.mouths.some((m) => m.dot(way) > 0.9)) continue; const [kind, s] = HERO[n % HERO.length]!, p = way.clone().multiplyScalar(big.range(16.6e3, 19.4e3)); if (this.wrecks.some((w) => w.strand < 0 && w.s > 2.5 && w.pos.distanceTo(p) < 5200)) continue;
      const lie = V().crossVectors(way, out(big)).normalize().addScaledVector(way, big.range(-0.5, 0.9)).normalize(); this.wrecks.push({ kind, strand: -1, u: 0, off: p, pos: p.clone(), quat: new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), lie).multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), big.range(0, TAU))), s, seed: big.next(), lit: n % 3 ? 0.12 : 0.5, loose: false, gone: false }); n++;
    }
    for (const w of this.wrecks) this.where(w, 'tangle', w.pos);
  }
  private wind(rng: Rng, i: number, u: number, kind: Kind, s: number) {
    const [hz, r] = SIZE[kind], along = this.tangent(i, u, 'tangle', V()), side = V().crossVectors(along, out(rng)).normalize(), wild = kind === 'wheel' ? 0.3 : 0.55;
    const to = along.clone().addScaledVector(out(rng), wild).normalize(), quat = new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), to).multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), rng.range(0, TAU)));
    // Held against the strand, a little squeezed.
    const off = this.thick(i, u) + (kind === 'wheel' ? 120 : r * s * 0.9) + hz * s * Math.abs(Math.sin(along.angleTo(to))) * 0.45 + (kind === 'hulk' ? 60 : 0);
    this.wrecks.push({ kind, strand: i, u, off: side.multiplyScalar(off), pos: V(), quat, s, seed: rng.next(), lit: rng.chance(0.3) ? rng.range(0.3, 1) : 0, loose: false, gone: false });
  }
  /** How thick a strand is, metres from the middle of it. */
  thick(i: number, u: number) { return this.curves[i]!.thick * (0.72 + 0.4 * Math.sin(u * 3.1)) * (1 - 0.86 * smoothstep(0.78, 1, u)) * (spoke(i) ? 1 : 0.25 + 0.75 * smoothstep(0, 0.07, u)); }
  strand(i: number, u: number, lie: Lie, o: V3): V3 {
    const c = this.curves[i]!;
    if (lie === 'flower') {
      const ring = i % 3, L = [25e3, 21e3, 15e3][ring]!, az = ((i + ring * 0.33) / STRANDS) * TAU * 1, tilt = [0.16, 0.62, 1.05][ring]!, w = Math.sin(u * 7 + c.ph) * 0.05 * u, x = Math.cos(az + w), y = Math.sin(az + w);
      // Up out of the middle, over, and out, with the tips turned back.
      const bend = u * u, rho = WARM * 1.3 + L * u * Math.cos(tilt * (1 - 0.55 * bend)), h = L * (Math.sin(tilt) * u * (1 - 0.62 * bend) - 0.05 * bend) - 500 * Math.sin(Math.min(u * 12, Math.PI));
      return o.copy(this.face).multiplyScalar(h).addScaledVector(this.fa, x * rho).addScaledVector(this.fb, y * rho);
    }
    const inn = spoke(i), r = lerp(inn ? WARM * 1.32 : 8600, c.R + 1500 * Math.sin(u * 15 + c.ph), smoothstep(0, inn ? 0.21 : 0.16, u)), th = Math.max(0, u - (inn ? 0.05 : 0)) * c.turns * TAU, lat = (0.62 * Math.sin(th * 1.6 + c.ph) + 0.25 * Math.sin(th * 3.7 + c.ph * 2)) * smoothstep(0.05, 0.3, u);
    const k = Math.cos(lat); o.set(0, 0, 0).addScaledVector(c.a, Math.cos(th) * k).addScaledVector(c.b, Math.sin(th) * k).addScaledVector(c.c, Math.sin(lat));
    // They keep out of the ways in.
    if (u > 0.1) for (const m of this.mouths) { const d = o.dot(m), A = 0.36; if (d < Math.cos(A)) continue; const a = Math.acos(clamp(d, -1, 1)), side = t1.copy(o).addScaledVector(m, -d); if (side.lengthSq() < 1e-8) side.copy(c.c); side.normalize(); const b = A * (0.62 + 0.38 * (a / A)); o.copy(m).multiplyScalar(Math.cos(b)).addScaledVector(side, Math.sin(b)); break; }
    return o.multiplyScalar(lie === 'loose' ? r * 1.25 : r);
  }
  tangent(i: number, u: number, lie: Lie, o: V3): V3 { this.strand(i, Math.max(0, u - 0.004), lie, t0); this.strand(i, Math.min(1, u + 0.004), lie, o).sub(t0); return o.normalize(); }
  /** Where a wreck lies. */
  where(w: Wreck, lie: Lie, o: V3): V3 {
    if (w.strand < 0) return o.copy(w.off).multiplyScalar(lie === 'tangle' ? 1 : lie === 'flower' ? 1.5 : 3.4);
    this.strand(w.strand, w.u, lie, o);
    if (lie !== 'loose') return o.add(w.off);
    const h = hash32(w.seed * 1e9, 7) >>> 0; return o.multiplyScalar(0.92 + ((h & 255) / 255) * 0.5).addScaledVector(w.off, 3 + (h >> 8 & 255) / 60);
  }
}

// ------------------------------------------------------------ what is solid

/** Something solid: a rod from a to b, `r` thick; `hole` is a pipe with that much room in it, and `ring` a wheel of that radius about the line. */
interface Solid { ax: number; ay: number; az: number; dx: number; dy: number; dz: number; l2: number; r: number; hole: number; ring: number; w: Wreck | null }
const CELL = 1000, HALF = 40, EDGE = 420, key = (x: number, y: number, z: number) => ((x + HALF) * 96 + (y + HALF)) * 96 + (z + HALF);
/** Metres from a point to one of them. */
export function apart(s: Solid, x: number, y: number, z: number): number {
  const px = x - s.ax, py = y - s.ay, pz = z - s.az, f = (px * s.dx + py * s.dy + pz * s.dz) / s.l2;
  if (s.ring) { const h = f - 0.5, L = Math.sqrt(s.l2), ex = px - f * s.dx, ey = py - f * s.dy, ez = pz - f * s.dz, rho = Math.hypot(ex, ey, ez); return Math.min(Math.hypot(rho - s.ring, h * L) - s.r, Math.hypot(rho, Math.max(0, Math.abs(h * L) - 120)) - s.r); }
  if (s.hole) { const L = Math.sqrt(s.l2), rho = Math.hypot(px - f * s.dx, py - f * s.dy, pz - f * s.dz), over = Math.max(0, Math.abs(f - 0.5) - 0.5) * L; return Math.hypot(Math.abs(rho - (s.r + s.hole) / 2), over) - (s.r - s.hole) / 2; }
  const k = clamp(f, 0, 1); return Math.hypot(px - k * s.dx, py - k * s.dy, pz - k * s.dz) - s.r;
}
/** Everything solid, sorted into boxes a kilometre across so that asking is quick. */
export class Solids {
  private cells = new Map<number, Solid[]>(); count = 0;
  /** Files it all, a little at a time. */
  *fill(p: Plan, lie: Lie): Generator<void> {
    this.cells.clear(); this.count = 0; const a = V(), b = V(), d = V(); let n = 0;
    if (lie !== 'loose') for (let i = 0; i < STRANDS; i++) { const N = 150; p.strand(i, 0, lie, a); for (let k = 1; k <= N; k++) { p.strand(i, k / N, lie, b); if (!spoke(i) || lie !== 'tangle' || b.lengthSq() > 7000 ** 2) this.rod(a, b, p.thick(i, (k - 0.5) / N), 0, 0, null); a.copy(b); } if (i % 3 === 2) yield; }
    for (const w of p.wrecks) if (!w.loose && !w.gone) { this.wreck(w, a, b, d); if (++n % 40 === 0) yield; }
  }
  private wreck(w: Wreck, a: V3, b: V3, d: V3) {
    const [hz, r] = SIZE[w.kind], s = w.s, ring = w.kind === 'wheel', hulk = w.kind === 'hulk', half = ring ? 60 * s : Math.max(1, hz * s - (hulk ? 0 : r * s)); d.set(0, 0, half).applyQuaternion(w.quat); a.copy(w.pos).sub(d); b.copy(w.pos).add(d);
    this.rod(a, b, ring ? 62 * s : r * s, hulk ? r * s * 0.86 : 0, ring ? r * s : 0, w);
  }
  private rod(a: V3, b: V3, r: number, hole: number, ring: number, w: Wreck | null) {
    const s: Solid = { ax: a.x, ay: a.y, az: a.z, dx: b.x - a.x, dy: b.y - a.y, dz: b.z - a.z, l2: Math.max(1, a.distanceToSquared(b)), r, hole, ring, w }, e = r + ring + EDGE, lo = (p: number, d: number) => Math.max(-HALF, Math.floor((Math.min(p, p + d) - e) / CELL)), hi = (p: number, d: number) => Math.min(HALF, Math.floor((Math.max(p, p + d) + e) / CELL)); this.count++;
    for (let x = lo(s.ax, s.dx); x <= hi(s.ax, s.dx); x++) for (let y = lo(s.ay, s.dy); y <= hi(s.ay, s.dy); y++) for (let z = lo(s.az, s.dz); z <= hi(s.az, s.dz); z++) { const k = key(x, y, z), l = this.cells.get(k); if (l) l.push(s); else this.cells.set(k, [s]); }
  }
  /** Metres to the nearest thing, as far as it can see, which is `EDGE`. */
  gap(p: V3): number { return this.near(p.x, p.y, p.z); }
  /** What was nearest the last time it was asked. */ last: Wreck | null = null;
  near(x: number, y: number, z: number): number {
    const l = this.cells.get(key(Math.floor(x / CELL), Math.floor(y / CELL), Math.floor(z / CELL))); let g = EDGE; this.last = null; if (!l) return g;
    for (let i = 0; i < l.length; i++) { const s = l[i]!; if (s.w && (s.w.loose || s.w.gone)) continue; const d = apart(s, x, y, z); if (d < g) { g = d; this.last = s.w; } }
    return g;
  }
  /** Metres along a line to something solid, or Infinity. */
  ray(p: V3, dir: V3, range: number): number {
    if (p.dot(dir) > 0 && p.lengthSq() > 27e3 ** 2) return Infinity;
    for (let t = 0, i = 0; t < range && i < 60; i++) { q.copy(p).addScaledVector(dir, t); const g = this.near(q.x, q.y, q.z); if (g < 2) return t; t += Math.max(g * 0.95, 4); }
    return Infinity;
  }
  /** The pipe a point is inside, if it is inside one. */
  hulk(p: V3): Wreck | null { const l = this.cells.get(key(Math.floor(p.x / CELL), Math.floor(p.y / CELL), Math.floor(p.z / CELL))); if (l) for (const s of l) if (s.hole && s.w && !s.w.loose && !s.w.gone) { q.copy(p).sub(s.w.pos); const f = (q.x * s.dx + q.y * s.dy + q.z * s.dz) / s.l2; if (Math.abs(f) < 0.5 && q.lengthSq() - f * f * s.l2 < s.hole * s.hole) return s.w; } return null; }
}

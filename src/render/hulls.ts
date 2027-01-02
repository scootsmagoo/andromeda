import * as THREE from 'three';
import { TAU, lerp, type Rgb } from '../core/math';
import { Rng, hash32 } from '../core/rng';
import { FACTIONS } from '../universe/civ';
import type { LitUniforms } from './lit';
import { K, Kit, hullMaterial, livery, oval, type HullUniforms, type Livery, type Prof, type Ring } from './stationkit';

/** Other people's ships. Nose toward -Z, up +Y, metres, centred on their middle. Drawn by the material in stationkit.ts. */

export type ShipClass = 'shuttle' | 'courier' | 'freighter' | 'capital' | 'hauler' | 'barge' | 'interceptor' | 'gunship';
/** People who fly under no flag anyone would admit to. */
export const PIRATES = 100;
const BLACK: Livery = { style: 'patched', main: [0.15, 0.142, 0.145], alt: [0.2, 0.165, 0.14], trim: [0.36, 0.02, 0.012], dark: [0.03, 0.03, 0.034], steel: [0.2, 0.19, 0.185], light: [1, 0.13, 0.06], patch: 0.85 };
/** Paint for a side, pirates included. */
export const colours = (faction: number): Livery => (faction === PIRATES ? BLACK : livery(FACTIONS[faction] ?? null));
export interface Hull {
  geo: Kit;
  /** Bounding radius and half length. */
  radius: number;
  /** Lowest point below the centre with the gear down, for parking. */
  feet: number;
  /** Nozzles: position and radius. */
  engines: [x: number, y: number, z: number, r: number][];
  navs: { p: [number, number, number]; c: Rgb; blink: number; size: number }[];
  /** Gun muzzles and the way each mounting faces. */
  guns: { p: [number, number, number]; n: [number, number, number] }[];
  /** Mouths of the big ones. */
  lances: [number, number, number][];
  /** Half extents of a shield that fits, leaving out masts. */
  half: [number, number, number];
  /** Outline in slices along the keel, six numbers each: x, y and z, from and to. */
  slabs: Float32Array;
  /** Turret rings left empty, for whoever wants to fit guns that move: height is that of the skin, `s` metres across, `up` -1 if it hangs. */
  seats: { p: [number, number, number]; s: number; up: number; aim: number }[];
}

const RED: Rgb = [1, 0.06, 0.03], GREEN: Rgb = [0.05, 1, 0.3], WHITE: Rgb = [1, 0.95, 0.85];
/** Weathered container paints. */
export const CARGO: readonly Rgb[] = [[0.24, 0.085, 0.05], [0.075, 0.115, 0.15], [0.26, 0.21, 0.12], [0.12, 0.15, 0.12], [0.27, 0.265, 0.25], [0.15, 0.08, 0.055], [0.09, 0.095, 0.1]];
const M = (sx: number, sy = 1, sz = 1) => new THREE.Matrix4().makeScale(sx, sy, sz);

type Sec = readonly [z: number, w: number, h: number, y: number, e: number];
/** Fair curves through a few control sections. */
function fair(secs: readonly Sec[], sub: number): Sec[] {
  const out: Sec[] = [];
  for (let i = 0; i < secs.length - 1; i++) {
    const a = secs[Math.max(0, i - 1)]!, b = secs[i]!, c = secs[i + 1]!, d = secs[Math.min(secs.length - 1, i + 2)]!;
    for (let s = 0; s < sub; s++) {
      const t = s / sub;
      out.push([0, 1, 2, 3, 4].map((k) => {
        if (k === 0) return lerp(b[0], c[0], t);
        const m0 = ((c[k]! - a[k]!) / Math.max(c[0] - a[0], 1e-3)) * (c[0] - b[0]), m1 = ((d[k]! - b[k]!) / Math.max(d[0] - b[0], 1e-3)) * (c[0] - b[0]), t2 = t * t, t3 = t2 * t;
        const v = (2 * t3 - 3 * t2 + 1) * b[k]! + (t3 - 2 * t2 + t) * m0 + (3 * t2 - 2 * t3) * c[k]! + (t3 - t2) * m1;
        return k === 3 ? v : Math.max(v, 0.01);
      }) as unknown as Sec);
    }
  }
  out.push(secs[secs.length - 1]!);
  return out;
}

/** Height of the skin over a point, from above or, with `s` -1, from below. */
export function skinAt({ pos, idx, ni }: Kit, x: number, z: number, s = 1): number | null {
  let best: number | null = null;
  for (let i = 0; i < ni; i += 3) {
    const a = idx[i]! * 3, b = idx[i + 1]! * 3, c = idx[i + 2]! * 3, ax = pos[a]! - x, az = pos[a + 2]! - z, bx = pos[b]! - x, bz = pos[b + 2]! - z, cx = pos[c]! - x, cz = pos[c + 2]! - z;
    const u = bx * cz - bz * cx, v = cx * az - cz * ax, w = ax * bz - az * bx, t = u + v + w;
    if (Math.abs(t) < 1e-9 || u / t < 0 || v / t < 0 || w / t < 0) continue;
    const h = (u * pos[a + 1]! + v * pos[b + 1]! + w * pos[c + 1]!) / t;
    if (best === null || h * s > best * s) best = h;
  }
  return best;
}

class Yard {
  readonly k = new Kit();
  readonly engines: Hull['engines'] = [];
  readonly navs: Hull['navs'] = [];
  readonly guns: Hull['guns'] = [];
  readonly lances: Hull['lances'] = [];
  readonly seats: Hull['seats'] = [];
  /** `bare` leaves every so many turret rings empty; 0 fills them all. */
  constructor(readonly L: Livery, readonly rng: Rng, readonly hi: boolean, private bare = 0) {}
  get pirate() { return this.L === BLACK; }
  body(secs: readonly Sec[], n: number, sub: number, paint: (z: number, side: number, up: number) => void, o: { crease?: number; x?: number; turn?: number } = {}) {
    const S = sub > 1 ? fair(secs, sub) : secs;
    const rings: Ring[] = S.map((s) => oval(s[0], s[1], s[2], s[3], s[4], n, o.x ?? 0, o.turn ?? 0));
    // End plates are bare metal, whatever was being painted before.
    this.k.mat([this.L.steel[0] * 0.55, this.L.steel[1] * 0.55, this.L.steel[2] * 0.55], K.metal);
    this.k.loft(rings, { crease: o.crease ?? 0.7, paint: (i, j) => { const a = ((j + 0.5 + (o.turn ?? 0)) / n) * TAU; paint((S[i]![0] + S[i + 1]![0]) / 2, Math.cos(a), Math.sin(a)); } });
  }
  /** Same thing on both sides. */
  pair(fn: () => void) {
    fn();
    this.k.in(M(-1), fn);
  }
  /** Flat aerofoil from root to tip: x, y, leading z, trailing z, half thickness. */
  wing(a: readonly [number, number, number, number, number], b: readonly [number, number, number, number, number], steps = 2) {
    const up = new THREE.Vector3(-(b[1] - a[1]), b[0] - a[0], 0).normalize();
    this.k.loft(Array.from({ length: steps + 1 }, (_, i) => {
      const t = i / steps, x = lerp(a[0], b[0], t), y = lerp(a[1], b[1], t), z0 = lerp(a[2], b[2], t), z1 = lerp(a[3], b[3], t), h = lerp(a[4], b[4], t);
      return ([[0, 0], [0.12, 0.8], [0.45, 1], [1, 0.12], [0.45, -1], [0.12, -0.8]] as const).map(([c, s]) => [x + up.x * s * h, y + up.y * s * h, lerp(z0, z1, c)] as Ring[0]);
    }), { crease: 0.5 });
  }
  nozzle(x: number, y: number, z: number, r: number, square = 0) {
    const { k, L, hi } = this, hot: Rgb = L.hot ? L.hot : L.style === 'organic' ? [0.7, 1, 0.75] : L.style === 'crystal' ? [0.8, 0.6, 1] : L.style === 'brass' ? [1, 0.72, 0.4] : this.pirate ? [1, 0.3, 0.12] : L.style === 'patched' ? [1, 0.6, 0.3] : [0.55, 0.78, 1];
    this.engines.push([x, y, z + r * 0.4, r]);
    k.at(x, y, z, () => k.in(square ? M(square, 1, 1) : M(1), () => {
      const n = hi ? 20 : 10, g: Prof[] = [[r * 0.62, -r * 1.5], [r * 0.9, -r * 0.9], [r, -r * 0.55], [r, -r * 0.4], [r * 0.93, -r * 0.36], [r * 0.93, -r * 0.2], [r, -r * 0.1], [r * 0.9, r * 0.55], [r * 0.83, r * 0.55], [r * 0.7, r * 0.05]];
      k.mat(L.steel, K.metal).lathe(g, n);
      k.glow(hot, 26, K.engine).lathe([[r * 0.7, r * 0.05], [r * 0.28, -r * 0.05]], n);
      k.glow([1, 0.96, 0.92], 38, K.engine).lathe([[r * 0.28, -r * 0.05], [0, r * 0.12]], n);
    }), 0, Math.PI / 2);
  }
  nav(x: number, y: number, z: number, c: Rgb, blink = 0, size = 1) {
    this.navs.push({ p: [x, y, z], c, blink, size });
  }
  wingLights(x: number, y: number, z: number, s = 1) {
    this.nav(-x, y, z, RED, 0, s);
    this.nav(x, y, z, GREEN, 0, s);
  }
  skin(x: number, z: number, s = 1): number | null { return skinAt(this.k, x, z, s); }
  /** Twin guns on a turntable, `s` metres across, standing on the skin or hanging from it. */
  turret(x: number, z: number, s: number, up = 1, aim = 0, barrels = 2) {
    const h = this.skin(x, z, up);
    if (h === null) return;
    const { k, L, hi } = this, nth = this.guns.length;
    this.guns.push({ p: [x - Math.sin(aim) * s * 1.8, h + up * s * 0.55, z - Math.cos(aim) * s * 1.8], n: [0, up, 0] });
    if (this.bare && nth % this.bare === 0) { this.seats.push({ p: [x, h, z], s, up, aim }); return; }
    k.at(x, h, z, () => k.in(new THREE.Matrix4().makeScale(1, up, 1).multiply(new THREE.Matrix4().makeRotationY(aim)), () => {
      k.mat(L.steel, K.metal).lathe([[s * 0.62, -s * 0.4], [s * 0.62, s * 0.12], [s * 0.5, s * 0.2]], hi ? 18 : 8);
      k.mat(L.alt, K.hull, 4);
      this.body([[-s * 0.62, s * 0.3, s * 0.14, s * 0.4, 5], [-s * 0.3, s * 0.46, s * 0.27, s * 0.45, 6], [s * 0.4, s * 0.46, s * 0.27, s * 0.45, 6], [s * 0.6, s * 0.36, s * 0.18, s * 0.4, 6]], hi ? 16 : 8, 1, (_z, _s, u) => void k.mat(u > 0.7 ? L.trim : L.alt, K.hull, 4));
      for (let i = 0; i < barrels; i++) {
        const q = (i - (barrels - 1) / 2) * s * 0.36;
        k.mat(L.steel, K.metal).rod([q, s * 0.47, -s * 0.5], [q, s * 0.52, -s * 1.75], s * 0.075, hi ? 9 : 5);
        if (hi) { k.mat(L.dark, K.metal).rod([q, s * 0.517, -s * 1.6], [q, s * 0.53, -s * 1.86], s * 0.115, 9); k.rod([q, s * 0.475, -s * 0.62], [q, s * 0.49, -s * 0.95], s * 0.12, 9); }
      }
    }));
  }
  /** Loose boxes, pipes and vents over a flat patch: origin, two spans, sizes from-to. */
  clutter(n: number, o: Ring[0], u: Ring[0], v: Ring[0], lo: number, hi: number, tall = 0.6) {
    if (!this.hi) return;
    const { k, L, rng } = this, U = new THREE.Vector3(...u), V = new THREE.Vector3(...v), N = U.clone().cross(V).normalize(), m = new THREE.Matrix4().makeBasis(U.clone().normalize(), N, U.clone().normalize().cross(N));
    for (let i = 0; i < n; i++) {
      const a = rng.next(), b = rng.next(), s = rng.range(lo, hi), c = rng.pick([L.steel, L.dark, L.alt, L.main]);
      m.setPosition(o[0] + u[0] * a + v[0] * b, o[1] + u[1] * a + v[1] * b, o[2] + u[2] * a + v[2] * b);
      k.in(m, () => {
        const r = rng.next();
        k.mat(c, r < 0.3 ? K.hull : K.metal, i);
        if (r < 0.72) k.box(0, -s * 0.1, 0, s * rng.range(0.5, 1.6), s * tall * rng.range(0.3, 1), s * rng.range(0.4, 1.2), s * 0.06);
        else if (r < 0.88) k.lathe([[s * 0.3, 0], [s * 0.3, s * tall], [0, s * tall * 1.15]], 10);
        else { k.lathe([[s * 0.09, 0], [s * 0.05, s * 2.4]], 5); }
      });
    }
  }
}

const seg = (hi: boolean, a: number, b: number) => (hi ? a : b);

function shuttle(y: Yard, variant: number) {
  const { k, L, hi } = y, st = L.style;
  k.fine = 4;
  const n = st === 'crystal' ? 6 : seg(hi, 24, 12), sub = st === 'crystal' ? 1 : seg(hi, 4, 2), crease = st === 'crystal' ? 0.05 : 0.7;
  const S: Record<string, Sec[]> = {
    brass: [[-8.2, 0.7, 0.6, -0.1, 2], [-7.2, 1.5, 1.4, 0, 2.2], [-4, 2.1, 2.1, 0.1, 2.4], [1, 2.3, 2.3, 0.1, 2.4], [5, 1.9, 1.9, 0.2, 2.3], [7.6, 1.2, 1.2, 0.3, 2.2]],
    clean: [[-9.4, 0.35, 0.16, -0.45, 2.4], [-7, 1.2, 0.72, -0.2, 2.8], [-3, 1.9, 1.5, 0.1, 3], [2, 2.1, 1.6, 0.1, 3], [6, 1.9, 1.2, 0.2, 3.2], [7.8, 1.5, 0.8, 0.25, 3.4]],
    patched: [[-7.6, 1.2, 0.8, -0.3, 5], [-7, 1.7, 1.3, -0.1, 6], [-4.5, 1.9, 1.9, 0.1, 7], [3.8, 1.9, 1.9, 0.1, 7], [4.2, 1.6, 1.5, 0, 6], [7, 1.5, 1.4, 0, 6]],
    crystal: [[-11, 0.05, 0.05, -0.2, 2], [-3, 1.9, 1.3, 0, 2], [1.5, 2.3, 1.7, 0.1, 2], [6, 1.3, 1.1, 0.3, 2], [8.5, 0.5, 0.5, 0.5, 2]],
    organic: [[-8.8, 0.15, 0.1, -0.5, 2], [-7.2, 1.3, 0.9, -0.2, 2], [-3, 2.4, 1.9, 0.1, 2.1], [1.5, 2.2, 1.7, 0.2, 2], [5, 1.2, 1.1, 0.3, 2], [8, 0.55, 0.6, 0.5, 2]],
  };
  const roof = st === 'clean' ? -5.6 : st === 'patched' ? -7 : -6.6, back = st === 'patched' ? -5 : -3.4;
  y.body(S[st]!, n, sub, (z, side, up) => {
    if (z > roof && z < back && up > 0.12 && up < 0.94 && Math.abs(side) < 0.995) return k.mat(L.dark, K.glass);
    if (st === 'brass' && (Math.abs(z + 2.6) < 0.5 || Math.abs(z - 4.4) < 0.5)) return k.mat(L.alt, K.metal);
    if (st === 'clean' && Math.abs(up) < 0.24) return k.mat(L.trim, K.hull);
    if (up < -0.55) return k.mat(L.dark, K.hull);
    if (st === 'organic' && up > 0.8) return k.mat(L.alt, K.hull);
    k.mat(z < -7.4 && st !== 'organic' ? L.alt : L.main, K.hull, 3);
  }, { crease, turn: st === 'crystal' ? 0 : 0.5 });
  if (st === 'brass') {
    y.pair(() => {
      k.at(3.1, -0.1, 1.4, () => { k.mat(L.main, K.hull).lathe([[0.1, -3.4], [0.75, -3], [0.95, -2], [0.95, 3.6], [0.8, 4.4]], seg(hi, 18, 9)); k.mat(L.alt).lathe([[1.0, -1.2], [1.0, -0.7]], 18); k.lathe([[1.0, 2.2], [1.0, 2.7]], 18); }, 0, Math.PI / 2);
      k.mat(L.alt, K.hull);
      y.wing([1.6, 0, -1.5, 4.5, 0.25], [5.6, 0.8, 2.6, 5.6, 0.06]);
    });
    y.nozzle(3.1, -0.1, 6.3, 0.85); y.nozzle(-3.1, -0.1, 6.3, 0.85);
    k.mat(L.steel).rod([0, 2, -1], [0, 3.6, -1], 0.06, 6);
    k.glow(L.light, 14).ball(0, 3.75, -1, 0.24, 10);
    y.nav(0, 3.75, -1, L.light, 0, 1.4);
    y.wingLights(5.7, 0.8, 4.2);
  } else if (st === 'clean') {
    y.pair(() => {
      k.mat(L.main, K.hull);
      y.wing([1.7, -0.1, -2.5, 6.4, 0.28], [6.8, -0.7, 3.8, 6.6, 0.05], 3);
      k.mat(L.trim, K.hull);
      y.wing([6.8, -0.75, 3.6, 6.7, 0.06], [7.1, 1.0, 5.4, 7.2, 0.03]);
      y.body([[0, 0.6, 0.5, -0.2, 3], [1, 0.95, 0.8, -0.2, 3.4], [6.6, 0.9, 0.75, -0.1, 3.4]], seg(hi, 16, 8), 1, () => k.mat(L.alt, K.hull), { x: 2.6 });
    });
    y.nozzle(2.6, -0.1, 7.2, 0.7); y.nozzle(-2.6, -0.1, 7.2, 0.7);
    y.wingLights(7.1, 0.9, 6.6);
  } else if (st === 'patched') {
    k.mat(L.steel, K.metal);
    for (const s of [-1, 1]) for (const v of [-0.9, 0.9]) k.bar([s * 1.8, v, -3], [s * 3.3, v * 0.4, -0.6], 0.16);
    k.mat(L.alt, K.hull, 5).box(3.4, -0.9, 1.6, 1.7, 1.9, 6.4, 0.2);
    k.mat([0.5, 0.46, 0.38], K.hull, 9).at(-3.3, 0, 1.2, () => k.lathe([[0.2, -3.4], [0.95, -3], [0.95, 2.8], [0.6, 3.2]], 14), 0, Math.PI / 2);
    k.mat(L.trim, K.metal).box(0.4, 1.9, 1.2, 1.5, 0.9, 2.6, 0.1);
    k.mat(L.steel).rod([-1.2, 1.8, 2], [-1.4, 4.6, 2.6], 0.05, 5);
    y.nozzle(3.4, 0.05, 5.6, 0.85); y.nozzle(-3.3, 0, 5.2, 0.8); y.nozzle(0, 0, 7.9, 0.6);
    y.wingLights(4.3, 0.2, 1);
  } else if (st === 'crystal') {
    y.pair(() => {
      k.mat(L.alt, K.hull);
      y.wing([1.5, 0.1, -1, 5, 0.4], [5.8, -0.9, 6, 8.4, 0.04], 1);
      y.wing([0.8, 0.8, 1.5, 5.4, 0.25], [2.6, 3.2, 6.4, 8.2, 0.03], 1);
      k.glow(L.light, 5).bar([1.7, 0.33, -1], [5.4, -0.68, 6.2], 0.05);
    });
    y.nozzle(0, 0.4, 8.6, 0.55);
    y.wingLights(5.8, -0.9, 8);
  } else {
    y.pair(() => {
      for (const [r, s] of [[0, 1], [0.7, 0.75]] as const) k.at(1.4, 0.2, 1.2 + r * 3, () => {
        k.mat(L.alt, K.hull);
        y.wing([0, 0, -1.4, 2.8, 0.22], [2.4 * s, 0.55 + r, -0.6, 3.6, 0.12], 3);
        y.wing([2.4 * s, 0.55 + r, -0.6, 3.6, 0.12], [4.8 * s, 0.1 + r, 2.6, 4.4, 0.03], 3);
      }, 0, 0, r * 0.6);
    });
    y.nozzle(0, 0.5, 8.1, 0.6);
    for (let i = 0; i < 5; i++) k.glow(L.light, 3).ball(0, 2 - Math.abs(i - 1.5) * 0.25, -1.6 + i * 1.4, 0.16, 8);
    y.wingLights(6, 0.3, 4.4);
  }
  if (variant > 0) { k.mat(L.trim, K.metal).box(0, -2.25, 0.6, 1.4, 0.7, 4.2, 0.15); }
  y.clutter(14, [-1.2, st === 'crystal' ? 1.1 : 1.7, 0], [0, 0, 5], [2.4, 0, 0], 0.25, 0.7, 0.5);
  // Gear.
  for (const [x, z] of [[0, -5], [1.8, 3], [-1.8, 3]] as const) {
    k.mat(L.steel).rod([x, -0.9, z], [x * 1.12, -2.75, z], 0.12, 8);
    k.mat(L.dark).at(x * 1.12, -2.9, z, () => k.lathe([[0.42, 0], [0.42, 0.1], [0.15, 0.22]], 10));
  }
  k.glow(WHITE, 9).box(0, -1.2, -6.6, 0.8, 0.12, 0.1);
  y.nav(0, -1.6, 0, RED, 1.3, 0.8);
}

function courier(y: Yard, variant: number) {
  const { k, L, hi, rng } = y, st = L.style, n = st === 'crystal' ? 6 : seg(hi, 24, 12), sub = st === 'crystal' ? 1 : seg(hi, 4, 2);
  k.fine = 2.2;
  const S: Record<string, Sec[]> = {
    brass: [[-19, 1, 0.9, 0, 2], [-16.5, 2.6, 2.4, 0, 2.2], [-9, 3.6, 3.6, 0.2, 2.6], [6, 3.7, 3.6, 0.2, 2.6], [14, 2.6, 2.6, 0.2, 2.4], [18, 1.7, 1.7, 0.2, 2.2]],
    clean: [[-22, 0.5, 0.25, -0.8, 2.4], [-16, 2, 1.3, -0.4, 2.8], [-6, 3.2, 2.7, 0.1, 3.2], [8, 3.4, 2.7, 0.1, 3.4], [16, 2.7, 1.8, 0.3, 3.6]],
    patched: [[-17, 1.9, 1.5, 0.6, 6], [-15.5, 2.7, 2.4, 0.8, 7], [-9, 2.8, 2.9, 0.9, 7], [-8.4, 1.6, 1.6, 0, 6], [10, 1.6, 1.6, 0, 6], [10.6, 3.2, 2.8, 0, 7], [16, 3, 2.6, 0, 7]],
    crystal: [[-26, 0.08, 0.08, -0.3, 2], [-8, 2.6, 2.2, 0, 2], [3, 3.6, 3, 0.1, 2], [13, 2.2, 2, 0.4, 2], [19, 0.7, 0.7, 0.7, 2]],
    organic: [[-20, 0.3, 0.2, -1, 2], [-16, 2.4, 1.6, -0.5, 2], [-7, 4.2, 3.1, 0.1, 2.1], [2, 3.6, 2.8, 0.3, 2], [11, 2, 1.9, 0.6, 2], [18, 0.9, 1, 1, 2]],
  };
  y.body(S[st]!, n, sub, (z, side, up) => {
    if (z < -12 && z > (st === 'crystal' ? -17 : -16.5) && up > 0.3 && up < 0.9 && Math.abs(side) > 0.2) return k.mat(L.dark, K.glass);
    if (st === 'clean' && Math.abs(up) < 0.2) return k.mat(L.trim, K.hull);
    if (up < -0.6) return k.mat(L.dark, K.hull);
    if (Math.abs(up) < 0.45 && z > -8 && z < 5 && st !== 'crystal') return k.mat(L.main, K.windows, 4);
    if (st === 'brass' && ((z + 40) % 6) < 1) return k.mat(L.alt, K.metal);
    k.mat(st === 'patched' && z > 10 ? L.alt : L.main, K.hull, 2 + (z > 0 ? 1 : 0));
  }, { crease: st === 'crystal' ? 0.05 : 0.7, turn: st === 'crystal' ? 0 : 0.5 });
  const cargo = CARGO;
  if (st === 'patched') {
    for (let i = 0; i < 5; i++) for (const s of [-1, 1]) if (rng.chance(0.88)) k.mat(rng.pick(cargo), K.box, i).box(s * 3.1, rng.range(-1.6, -1.2), -6.4 + i * 3.7, 2.7, 2.7, 3.4, 0.08);
    k.mat(L.steel).truss([0, 2.3, -8], [0, 2.3, 10], 1.2, 0.18);
  } else y.pair(() => {
    if (st === 'brass') {
      k.at(5.4, -0.4, 0, () => { k.mat(L.main, K.hull, 6).lathe([[0, -9], [1, -8.6], [1.7, -7], [1.7, 8], [1.3, 10]], seg(hi, 20, 10)); k.mat(L.alt).lathe([[1.8, -4], [1.8, -3]], 20); k.lathe([[1.8, 4], [1.8, 5]], 20); }, 0, Math.PI / 2);
      k.mat(L.alt, K.hull); y.wing([3, 0, -4, 8, 0.5], [6, -0.3, -2, 7, 0.4]); y.wing([6.8, -0.2, 1, 9, 0.3], [11, 1.4, 7, 11, 0.06]);
    } else if (st === 'clean') {
      k.mat(L.main, K.hull); y.wing([3, -0.2, -4, 13, 0.6], [12, -1.4, 9, 14.5, 0.08], 3);
      k.mat(L.trim, K.hull); y.wing([2.2, 1.8, 7, 15, 0.35], [4.6, 6.4, 13.4, 17.4, 0.06]);
      y.body([[2, 0.8, 0.8, -0.4, 3], [4, 1.5, 1.3, -0.4, 3.4], [15, 1.4, 1.2, -0.3, 3.4]], 12, 1, () => k.mat(L.alt, K.hull), { x: 5 });
    } else if (st === 'crystal') {
      for (let i = 0; i < 4; i++) { const a = i * 0.5 - 0.5; k.mat(i % 2 ? L.alt : L.main, K.hull, i); y.wing([2 + Math.cos(a), Math.sin(a) * 2, -3 + i, 7 + i, 0.8], [6 + Math.cos(a) * 3, Math.sin(a) * 6.5, 9 + i * 1.4, 14 + i * 1.6, 0.06], 1); }
      k.glow(L.light, 6).bar([2.2, 1.3, -8], [2.9, 1.7, 3], 0.1);
    } else {
      for (let i = 0; i < 3; i++) k.at(2.4 - i * 0.5, 0.4 + i * 0.6, -3 + i * 5, () => { k.mat(i % 2 ? L.main : L.alt, K.hull, i); y.wing([0, 0, -2.4, 5, 0.4], [5, 1.4, -0.4, 6.6, 0.22], 4); y.wing([5, 1.4, -0.4, 6.6, 0.22], [10 - i * 2, 0.4, 5.4, 8.6, 0.04], 4); }, 0, 0, i * 0.32);
    }
  });
  const ez = { brass: 11, clean: 16, patched: 17.4, crystal: 20, organic: 18.6 }[st];
  if (st === 'brass' || st === 'clean') { const x = st === 'brass' ? 5.4 : 5, r = st === 'brass' ? 1.4 : 1.2; y.nozzle(x, st === 'brass' ? -0.4 : -0.3, ez, r); y.nozzle(-x, st === 'brass' ? -0.4 : -0.3, ez, r); y.nozzle(0, 0.2, st === 'brass' ? 19.5 : 17, 1.1); }
  else if (st === 'patched') for (const s of [-1, 1]) { y.nozzle(s * 1.6, 0.9, ez, 1.05); y.nozzle(s * 1.6, -1.3, ez, 1.05); }
  else y.nozzle(0, st === 'crystal' ? 0.6 : 1, ez, 1.1);
  y.clutter(34, [-1.6, st === 'patched' ? 1.7 : 3.1, -6], [0, 0, 16], [3.2, 0, 0], 0.4, 1.3, 0.5);
  k.mat(L.steel).rod([0.8, 2.6, -8], [0.9, 7.6, -7], 0.08, 5, 0.03);
  if (variant) k.mat(L.trim, K.hull, 8).box(0, -5, -1, 3.4, 2, 11, 0.4);
  y.wingLights({ brass: 11, clean: 12, patched: 4.6, crystal: 8, organic: 12 }[st], { brass: 1.4, clean: -1.4, patched: 0, crystal: 0, organic: 1 }[st], 10, 1.6);
  y.nav(0.9, 7.6, -7, WHITE, 0.4, 2);
  y.nav(0, -3.6, 2, RED, 1.2, 1.6);
}

function freighter(y: Yard, variant: number) {
  const { k, L, hi, rng } = y, st = L.style, R = seg(hi, 28, 14);
  k.fine = 1.5;
  const cargo = CARGO;
  const drive = (z: number, w: number, h: number, cols: number, rows: number, r: number) => {
    k.mat(L.alt, K.hull, 7).box(0, -h / 2, z, w, h, 20, 2);
    k.mat(L.main, K.hull, 8).box(0, -h / 2 - 1, z - 6, w + 3, h + 2, 5, 1);
    for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) y.nozzle((i - (cols - 1) / 2) * r * 2.5, (j - (rows - 1) / 2) * r * 2.5, z + 13, r);
    y.clutter(26, [-w / 2, h / 2, z + 9], [w, 0, 0], [0, 0, -18], 1, 4);
    y.pair(() => { k.mat([0.5, 0.5, 0.5], K.radiator); y.wing([w / 2, h * 0.2, z - 8, z + 7, 0.4], [w / 2 + 16, h * 0.2 + 7, z - 4, z + 9, 0.2], 1); });
  };
  const bridge = (x: number, yy: number, z: number, s: number) => {
    k.mat(L.main, K.windows, 12).box(x, yy, z, 12 * s, 9 * s, 11 * s, 1.4);
    k.mat(L.dark, K.glass).box(x, yy + 9 * s, z - 1, 9 * s, 2.4 * s, 7 * s, 0.8);
    k.mat(L.main, K.hull).box(x, yy + 11.4 * s, z, 10.5 * s, 1.2 * s, 9 * s, 0.4);
    k.mat(L.steel).rod([x + 2, yy + 12 * s, z + 2], [x + 2, yy + 24 * s, z + 3], 0.25, 5, 0.1);
    y.nav(x + 2, yy + 24 * s, z + 3, WHITE, 0.3, 6);
    if (hi) k.at(x - 3, yy + 12.6 * s, z + 2, () => k.mat(L.steel).lathe([[0.3, 0], [0.3, 1.4], [2.4, 2.4], [2.6, 3], [2.4, 2.7], [0, 1.8]], 14), 0.6, -0.5);
  };
  if (st === 'patched') {
    k.mat(L.steel, K.metal).truss([0, 0, -58], [0, 0, 56], 7, 0.8);
    for (let i = 0; i < 8; i++) for (const [cx, cy] of [[-9, -5], [9, -5], [-9, 4.5], [9, 4.5], [0, 8], [0, -10]] as const) for (const s of [-1, 1]) {
      if (!rng.chance(0.86)) continue;
      k.mat(rng.pick(cargo), K.box, i).box(cx + s * 2.35 * (cx ? 0.98 : 1), cy - 1.2, -46 + i * 12.6, 4.5, i % 3 ? 4.6 : 2.6 + rng.next() * 2, 11.8, 0.15);
    }
    for (let i = 0; i < 9; i++) { k.mat(L.dark, K.metal).box(0, -13, -52.4 + i * 12.6, 29, 1.1, 0.8); k.box(0, 13.4, -52.4 + i * 12.6, 14, 0.9, 0.8); k.box(0, -13, -52.4 + i * 12.6, 0.8, 27, 0.7); for (const s of [-1, 1]) k.box(s * 14.2, -13, -52.4 + i * 12.6, 0.8, 23, 0.8); }
    bridge(variant ? 6 : -5, -3, -66, 1.1);
    k.mat(L.alt, K.hull, 3).box(0, -7, -60, 20, 13, 8, 1.2);
    drive(66, 24, 17, 3, 2, 3.2);
  } else if (st === 'brass') {
    k.mat(L.steel).truss([0, 0, -60], [0, 0, 56], 8, 0.9);
    for (let i = 0; i < 4; i++) k.at(0, 0, -39 + i * 26, () => {
      const r = 14.5;
      k.mat(L.main, K.hull, i).lathe(Array.from({ length: 13 }, (_, j) => { const a = (j / 12) * Math.PI; return [Math.sin(a) * r * 1.0, -Math.cos(a) * r * 0.86] as Prof; }), R);
      k.mat(L.alt, K.metal); for (const h of [-6.5, 0, 6.5]) { const q = Math.sqrt(1 - (h / (r * 0.86)) ** 2) * r; k.lathe([[q + 0.1, h - 0.9], [q + 0.8, h - 0.7], [q + 0.8, h + 0.7], [q + 0.1, h + 0.9]], R); }
      if (hi) for (let a = 0; a < 6; a++) k.at(0, 0, 0, () => k.mat(L.steel).rod([r + 0.6, -7, 0], [r + 0.6, 7, 0], 0.3, 5), (a / 6) * TAU);
      k.glow(L.light, 10).ball(0, 0, r + 1.4, 0.7, 8);
    }, 0, Math.PI / 2);
    y.body([[-84, 3, 2.4, 0, 2.2], [-79, 9, 7, 0, 2.4], [-68, 12, 10, 0.5, 2.6], [-58, 10, 9, 0, 2.6]], R, seg(hi, 4, 2), (z, _, up) => void (Math.abs(up) < 0.5 && z > -80 ? k.mat(L.main, K.windows, 5) : ((z + 200) % 7) < 1.4 ? k.mat(L.alt, K.metal) : k.mat(L.main, K.hull, 5)));
    k.at(0, 9, -68, () => { k.mat(L.dark, K.glass).lathe([[5, 0], [4.6, 2.6], [2.8, 4.6], [0, 5.4]], R); k.mat(L.alt).lathe([[5.6, -0.4], [5.6, 0.6], [5, 0.7]], R); });
    y.nav(0, 16, -68, L.light, 0, 9);
    drive(64, 21, 17, 2, 2, 4);
  } else if (st === 'clean') {
    y.body([[-84, 5, 1.6, -3, 3], [-74, 12, 6, -1.5, 3.4], [-52, 14, 10.5, 0, 4], [50, 14, 10.5, 0, 4], [64, 12, 9, 0, 4], [72, 10, 7, 0, 4]], R, seg(hi, 3, 1), (z, side, up) => {
      if (z > -44 && z < 46 && Math.abs(side) > 0.6 && Math.abs(up) < 0.62) return ((z + 100) % 15) < 1.3 ? k.mat(L.dark, K.metal) : k.mat(Math.floor((z + 100) / 15) % 3 ? L.alt : L.steel, K.hull, Math.floor((z + 100) / 15));
      if (up > 0.7 && up < 0.8) return k.mat(L.trim, K.hull);
      if (z < -52 && Math.abs(up) < 0.4 && z > -72) return k.mat(L.main, K.windows, 3);
      k.mat(up < -0.7 ? L.alt : L.main, K.hull, 1);
    });
    for (let i = 0; i < 6; i++) y.pair(() => k.mat(L.main, K.hull, i).box(14, -8, -37 + i * 15 - (i ? 0.7 : 0.7), 1.6, 16, 1.4, 0.3));
    bridge(0, 9, -44, 1.1);
    y.pair(() => { k.mat(L.trim, K.hull); y.wing([13, 0, 40, 66, 1.4], [27, -3, 56, 70, 0.3]); });
    y.nozzle(-6, 0, 76, 4.4); y.nozzle(6, 0, 76, 4.4);
    y.clutter(40, [-6, 10.4, 40], [12, 0, 0], [0, 0, -70], 1, 3.6, 0.4);
  } else if (st === 'crystal') {
    y.body([[-100, 0.2, 0.2, -2, 2], [-50, 9, 7, 0, 2], [0, 14, 11, 0, 2], [48, 10, 9, 1, 2], [80, 3, 3, 3, 2]], 6, 1, (z, _, up) => void (z < 0 && up > 0 && up < 0.9 ? k.mat(L.main, K.windows, 4) : k.mat(L.main, K.hull, 2)), { crease: 0.05 });
    for (let i = 0; i < 14; i++) {
      const a = i * 2.4, r = 9 + (i % 3) * 2.4, z = -42 + i * 7.4, l = rng.range(16, 34), w = rng.range(2.4, 5);
      k.at(Math.cos(a) * r, Math.sin(a) * r * 0.8, z, () => k.mat(i % 3 ? L.alt : L.main, K.hull, i).lathe([[0.1, -l * 0.55], [w, -l * 0.1], [w * 0.8, l * 0.25], [0.1, l * 0.7]], 5, { flat: true }), a, Math.PI / 2 - 0.16, Math.cos(a) * 0.2);
      if (i % 3 === 0) k.glow(L.light, 7).ball(Math.cos(a) * (r + 1), Math.sin(a) * (r + 1) * 0.8, z, 0.9, 6);
    }
    y.nozzle(0, 3, 82, 3.2);
  } else {
    for (let i = 0; i < 5; i++) {
      const z = -50 + i * 25, s = 1 - Math.abs(i - 1.6) * 0.13;
      y.body([[z - 15, 2.4, 2.2, 0, 2], [z - 9, 9 * s, 8 * s, 0, 2], [z, 13.5 * s, 11.5 * s, 0.5, 2], [z + 9, 9 * s, 8.4 * s, 0.6, 2], [z + 15, 2.6, 2.4, 0, 2]], R, seg(hi, 5, 2), (q, side, up) => void (Math.abs(up) < 0.35 && Math.abs(side) > 0.5 && Math.abs(q - z) < 7 ? k.mat(L.main, K.windows, i) : Math.floor(((Math.atan2(up, side) / TAU + 1) * 12) % 2) ? k.mat(L.main, K.hull, i) : k.mat(L.alt, K.hull, i)));
      for (let j = 0; j < 5; j++) { const a = (j / 5) * TAU + i; k.at(0, 0, z, () => { k.mat(L.trim, K.metal); y.wing([12 * s, 0, -3, 9, 0.5], [18 * s, 0, 8, 16, 0.1], 2); }, 0, 0, a); }
    }
    y.body([[-84, 0.6, 0.4, -2, 2], [-76, 6, 4.4, -1, 2], [-66, 7, 5.6, 0, 2], [-58, 3, 3, 0, 2]], R, seg(hi, 4, 2), (z, _, up) => void (up > 0.2 && z < -66 && z > -76 ? k.mat(L.dark, K.glass) : k.mat(L.alt, K.hull)));
    k.at(0, 11, -22, () => { k.mat([0.035, 0.07, 0.022], K.leaf); for (let i = 0; i < seg(hi, 40, 10); i++) { const a = i * 2.4, q = Math.sqrt(i / 40) * 7; k.ball(Math.cos(a) * q, rng.range(0, 1.2), Math.sin(a) * q, rng.range(0.8, 1.9), 6); } });
    y.nozzle(0, 0, 70, 3.6);
    for (const s of [-1, 1]) y.nozzle(s * 7, 1, 60, 2);
  }
  y.wingLights(st === 'clean' ? 27 : 16, 0, st === 'clean' ? 66 : 20, 5);
  y.nav(0, -15, 0, RED, 1.4, 6);
  y.nav(0, 15, 40, WHITE, 0.7, 6);
}

/** Liners and colony ships; with `variant` 1, the same yards' idea of a warship. */
function capital(y: Yard, variant: number) {
  const { k, L, hi, rng } = y, st = L.style, R = seg(hi, 32, 16), H = 450;
  /** Rows of superstructure with lit decks. */
  const city = (z0: number, z1: number, w: number, top: (z: number) => number, n: number, tall: number) => {
    for (let i = 0; i < n; i++) {
      const z = rng.range(z0, z1), a = rng.range(14, 46), h = tall * rng.range(0.25, 1) * (1 - Math.abs((z - (z0 + z1) / 2) / (z1 - z0)) * 1.2), x = rng.range(-w, w);
      k.mat(rng.chance(0.75) ? L.main : L.alt, rng.chance(0.7) ? K.windows : K.hull, i).box(x, top(z) - 6, z, a, h + 6, a * rng.range(0.8, 2.4), 2.4);
      if (hi && rng.chance(0.5)) k.mat(L.steel).rod([x, top(z) + h, z], [x, top(z) + h + rng.range(10, 40), z], 0.7, 5, 0.2);
    }
  };
  if (st === 'clean') {
    y.body([[-H, 22, 5, -14, 3], [-H + 60, 52, 18, -8, 3.4], [-200, 84, 40, 0, 4], [60, 92, 50, 0, 4.4], [300, 84, 48, 0, 4.4], [H - 30, 66, 38, 0, 4]], R, seg(hi, 4, 2), (z, _side, up) => {
      if (up > 0.18 && up < 0.32) return k.mat(L.trim, K.hull);
      if (Math.abs(up) < 0.62 && ((z + 900) % 130) > 16) return k.mat(L.main, K.windows, Math.floor((z + 900) / 130));
      k.mat(up < -0.72 ? L.alt : L.main, K.hull, up > 0 ? 1 : 2);
    });
    city(-40, 260, 34, () => 47, 26, 60);
    k.mat(L.main, K.windows, 3).box(0, 44, 210, 52, 78, 90, 6); k.mat(L.dark, K.glass).box(0, 108, 196, 70, 9, 46, 2); k.mat(L.main, K.hull).box(0, 117, 200, 74, 5, 60, 2);
    y.pair(() => { k.mat(L.trim, K.hull); y.wing([84, 0, 140, 380, 9], [200, -26, 330, 420, 2], 2); y.body([[180, 10, 10, -24, 3], [200, 20, 18, -24, 3.4], [420, 19, 17, -24, 3.4]], 16, 1, () => k.mat(L.alt, K.hull), { x: 196 }); });
    for (const x of [-196, 196]) y.nozzle(x, -24, 430, 15);
    for (const x of [-38, 0, 38]) y.nozzle(x, 0, 440, 17);
  } else if (st === 'brass') {
    y.body([[-H, 8, 8, 0, 2], [-H + 40, 40, 38, 0, 2.2], [-260, 66, 62, 0, 2.4], [40, 74, 70, 0, 2.4], [300, 62, 58, 0, 2.4], [H - 40, 44, 42, 0, 2.2]], R, seg(hi, 6, 3), (z, _s, up) => {
      if (((z + 900) % 75) < 12) return k.mat(L.alt, K.metal);
      if (Math.abs(up) < 0.72) return k.mat(L.main, K.windows, Math.floor((z + 900) / 75));
      k.mat(L.main, K.hull, 3);
    });
    for (let i = 0; i < 6; i++) k.at(0, 60 - Math.abs(i - 2.4) * 3, -250 + i * 92, () => { const r = 26 - Math.abs(i - 2.5) * 3; k.mat(L.alt, K.metal).lathe([[r + 4, -6], [r + 4, 5], [r, 6]], R); k.mat(L.main, K.windows, i).lathe([[r, 5], [r, 18], [r * 0.9, 24]], R); k.mat(L.dark, K.glass).lathe([[r * 0.9, 24], [r * 0.62, 36], [0, 42]], R); k.mat(L.steel).rod([0, 41, 0], [0, 70, 0], 0.8, 6); k.glow(L.light, 12).ball(0, 72, 0, 3, 10); y.nav(0, 132 - Math.abs(i - 2.4) * 3, -250 + i * 92, L.light, 0, 26); });
    for (let i = 0; i < 3; i++) k.at(0, 0, 80 + i * 120, () => { k.mat(L.alt, K.hull).lathe([[104, -8], [110, -6], [110, 6], [104, 8], [102, 0], [104, -8]], hi ? 48 : 24); for (let a = 0; a < 6; a++) k.at(0, 0, 0, () => k.mat(L.steel).bar([64, 0, 0], [104, 0, 0], 5), (a / 6) * TAU); }, 0, Math.PI / 2);
    for (const [x, q] of [[-22, 14], [22, 14], [-22, -18], [22, -18]] as const) y.nozzle(x, q, 432, 14);
  } else if (st === 'patched') {
    k.mat(L.steel).truss([0, 0, -400], [0, 0, 380], 46, 5);
    const lumps: [number, number, number, number, number, number][] = [[-74, 10, -210, 70, 74, 300], [70, -18, -60, 78, 66, 380], [-66, -34, 140, 88, 58, 330], [20, 58, 60, 96, 56, 420], [74, 44, 250, 54, 60, 190], [0, -70, -150, 60, 44, 340]];
    lumps.forEach(([x, q, z, w, h, l], i) => {
      y.body([[z - l / 2, w * 0.3, h * 0.3, q, 4], [z - l / 2 + 24, w / 2, h / 2, q, 6], [z + l / 2 - 14, w / 2, h / 2, q, 6], [z + l / 2, w * 0.38, h * 0.38, q, 5]], 20, 1, (_z, side, up) => void (Math.abs(up) < 0.5 && Math.abs(side) > 0.5 ? k.mat(i % 2 ? L.main : L.alt, K.windows, i) : k.mat(i % 2 ? L.main : i === 2 ? [0.4, 0.38, 0.33] : L.alt, K.hull, i)), { x });
      y.clutter(30, [x - w * 0.4, q + h / 2, z + l * 0.42], [w * 0.8, 0, 0], [0, 0, -l * 0.8], 4, 15);
    });
    for (let i = 0; i < 60; i++) k.mat(rng.pick(CARGO), K.box, i).box(-20 + (i % 5) * 9, -46 - Math.floor(i / 30) * 9, 60 + (Math.floor(i / 5) % 6) * 26, 8.4, 8.6, 24.5);
    k.mat(L.main, K.windows, 9).box(20, 84, -110, 44, 46, 50, 4); k.mat(L.dark, K.glass).box(20, 130, -114, 56, 8, 34, 2);
    for (const [x, q, r] of [[-60, -34, 17], [-24, -30, 12], [70, -18, 19], [20, 58, 21], [74, 44, 12]] as const) y.nozzle(x, q, Math.max(330, 350 + r), r);
  } else if (st === 'crystal') {
    y.body([[-H - 60, 1, 1, -8, 2], [-220, 46, 38, 0, 2], [20, 78, 62, 0, 2], [250, 50, 44, 6, 2], [H, 8, 8, 14, 2]], 6, seg(hi, 2, 1), (_z, _s, up) => void (Math.abs(up) < 0.95 ? k.mat(L.main, K.windows, 2) : k.mat(L.main, K.hull, 2)), { crease: 0.05 });
    for (let i = 0; i < 26; i++) {
      const a = i * 2.39996, z = -190 + i * 19, r = 48 - Math.abs(z) * 0.07, l = rng.range(90, 230), w = rng.range(10, 26);
      k.at(Math.cos(a) * r, Math.sin(a) * r * 0.8, z, () => k.mat(i % 3 ? L.main : L.alt, i % 2 ? K.windows : K.hull, i).lathe([[0.5, -l * 0.3], [w, 0], [w * 0.8, l * 0.35], [0.5, l * 0.85]], i % 2 ? 6 : 5, { flat: true }), -a + Math.PI / 2, Math.PI / 2 - 0.45);
    }
    for (let i = 0; i < 3; i++) k.at(0, 4, -60 + i * 110, () => k.glow(L.light, 3).lathe([[118 - i * 14, -1], [120 - i * 14, 0], [118 - i * 14, 1], [117 - i * 14, 0], [118 - i * 14, -1]], 60), 0, Math.PI / 2);
    y.nozzle(0, 14, H + 4, 12);
  } else {
    y.body([[-H, 6, 3, -20, 2], [-H + 70, 60, 30, -8, 2], [-160, 108, 56, 0, 2.1], [80, 96, 52, 4, 2], [300, 50, 34, 8, 2], [H, 12, 14, 16, 2]], R, seg(hi, 7, 3), (z, side, up) => {
      if (Math.abs(up) < 0.3 && z > -380 && z < 330) return k.mat(L.main, K.windows, Math.floor((z + 900) / 90));
      k.mat(Math.floor((Math.atan2(up, side) / TAU + 1) * 32) % 4 === 0 ? L.trim : up > 0 ? L.alt : L.main, K.hull, 2);
    });
    for (let i = 0; i < 5; i++) k.at(0, 50 - i * 2, -210 + i * 92, () => {
      const r = 34 - Math.abs(i - 1.5) * 4;
      k.mat([0.032, 0.066, 0.02], K.leaf).lathe([[r, 0], [r * 0.9, 4], [r * 0.5, 9], [0, 11]], 18);
      for (let j = 0; j < seg(hi, 30, 6); j++) { const a = j * 2.4, q = Math.sqrt(j / 30) * r * 0.85; k.mat(j % 3 ? [0.032, 0.066, 0.02] : [0.07, 0.085, 0.028], K.leaf).ball(Math.cos(a) * q, 7, Math.sin(a) * q, rng.range(3, 6), 7); }
      k.mat(L.trim, K.metal).lathe([[r + 5, -8], [r + 6, 0], [r + 3, 4], [r, 2]], R);
      for (let j = 0; j < 6; j++) k.at(0, 0, 0, () => k.lathe(Array.from({ length: 9 }, (_, q) => [Math.cos((q / 8) * 1.5708) * (r + 3), Math.sin((q / 8) * 1.5708) * 26] as Prof), 1, { a0: -0.03, a1: 0.03 }), (j / 6) * TAU);
    });
    y.pair(() => { for (let i = 0; i < 4; i++) { k.mat(i % 2 ? L.alt : L.main, K.hull, i); const z = -180 + i * 130; y.wing([90 - i * 14, 0, z, z + 130, 9], [190 - i * 22, 26 - i * 6, z + 60, z + 210, 5], 4); y.wing([190 - i * 22, 26 - i * 6, z + 60, z + 210, 5], [290 - i * 46, 4 - i * 6, z + 200, z + 270, 0.6], 4); } });
    y.nozzle(0, 16, H + 6, 13);
    for (const s of [-1, 1]) y.nozzle(s * 34, 10, 372, 9);
  }
  if (variant) {
    const w = { clean: 62, brass: 24, patched: 58, crystal: 30, organic: 66 }[st];
    for (let i = 0; i < 6; i++) for (const s of [-1, 1]) { const z = -270 + i * 92; y.turret(s * w * (i ? 1 : 0.6), z, i % 3 === 1 ? 25 : 17, 1, s * (i > 3 ? -2.2 : -0.35)); if (i % 2 === 0) y.turret(s * w * 0.8, z + 30, 19, -1, s * -0.5); }
    // Two mouths under the bow, each as wide as a house.
    for (const s of [-1, 1]) {
      const x = s * 26, z = -330, h = y.skin(x, z, -1) ?? -20;
      k.at(x, h - 7, z, () => {
        k.mat(L.dark, K.metal).lathe([[0, -50], [7, -52], [9.5, -70], [13, -70], [13, -56], [10, -52], [12, -40], [12, 50], [9, 74], [0, 78]], hi ? 24 : 12);
        k.mat(L.trim, K.hull); for (const q of [-30, -8, 14]) k.lathe([[12, q - 3], [14, q - 2], [14, q + 2], [12, q + 3]], hi ? 24 : 12);
        k.glow(L.light, 7).lathe([[0, -52.5], [7, -53]], 16);
      }, 0, Math.PI / 2);
      y.lances.push([x, h - 7, z - 72]);
    }
  }
  if (y.pirate) scrap(y, 40, 0);
  y.clutter(110, [-30, st === 'crystal' ? 40 : 46, 180], [60, 0, 0], [0, 0, -360], 3, 13, 0.6);
  y.wingLights(st === 'clean' ? 214 : 90, 0, 150, 24);
  for (let i = 0; i < 6; i++) y.nav(0, i % 2 ? 90 : -90, -300 + i * 120, i % 2 ? WHITE : RED, i % 2 ? 0.1 + i * 0.13 : 1.1 + i * 0.1, 22);
}

/** Fresh paint for big boxes, by house: loud enough that a stack reads as cargo from kilometres off. */
const BOXES: Record<Livery['style'], readonly Rgb[]> = {
  brass: [[0.42, 0.1, 0.045], [0.5, 0.3, 0.07], [0.52, 0.46, 0.34], [0.05, 0.19, 0.19], [0.3, 0.15, 0.06]],
  clean: [[0.6, 0.61, 0.62], [0.07, 0.2, 0.46], [0.56, 0.24, 0.05], [0.28, 0.32, 0.37], [0.6, 0.61, 0.62]],
  patched: [[0.46, 0.1, 0.04], [0.06, 0.2, 0.3], [0.5, 0.33, 0.05], [0.09, 0.23, 0.11], [0.45, 0.43, 0.38], [0.24, 0.07, 0.05]],
  crystal: [[0.24, 0.12, 0.46], [0.08, 0.1, 0.34], [0.48, 0.44, 0.6], [0.4, 0.1, 0.32], [0.1, 0.24, 0.38]],
  organic: [[0.12, 0.27, 0.08], [0.46, 0.36, 0.18], [0.4, 0.14, 0.05], [0.24, 0.34, 0.12], [0.5, 0.46, 0.34]],
};

/** The crew end of a working ship: about 40 m of bow whose back plate sits at z. */
function bow(y: Yard, z: number, s = 1) {
  const { k, L, hi } = y, st = L.style, R = seg(hi, 24, 10);
  if (st === 'patched') {
    k.mat(L.alt, K.hull, 3).box(0, -9 * s, z - 9, 22 * s, 17 * s, 16, 1.2);
    k.mat(L.main, K.windows, 12).box(-5 * s, 8 * s, z - 11, 12 * s, 13 * s, 11, 1);
    k.mat(L.dark, K.glass).box(-5 * s, 21 * s, z - 13, 13 * s, 3, 9, 0.8);
    k.mat(L.trim, K.hull, 5).box(8 * s, 8 * s, z - 9, 6 * s, 5 * s, 9, 0.6);
    k.mat(L.main, K.hull, 6).box(0, -6 * s, z - 21, 13 * s, 10 * s, 10, 1.5);
  } else if (st === 'crystal') {
    y.body([[z - 58, 0.2, 0.2, -2, 2], [z - 26, 9 * s, 7 * s, 0, 2], [z - 6, 13 * s, 11 * s, 0, 2], [z, 8 * s, 7 * s, 0, 2]], 6, 1, (q, _, up) => void (up > 0 && up < 0.9 && q < z - 8 ? k.mat(L.main, K.windows, 4) : k.mat(L.main, K.hull, 2)), { crease: 0.05 });
    y.pair(() => { k.mat(L.alt, K.hull); y.wing([8 * s, 2, z - 20, z - 4, 1.4], [22 * s, 13 * s, z - 4, z + 8, 0.2], 1); });
    k.glow(L.light, 6).ball(0, 11 * s, z - 14, 1.3, 8);
  } else {
    const w = 11.5 * s, h = (st === 'clean' ? 9 : 11) * s, nose: Sec[] = st === 'clean' ? [[z - 46, 3, 0.8, -4, 3], [z - 34, 9 * s, 4.5 * s, -2, 3.4], [z - 15, w, h, 0, 4], [z, w, h, 0, 4]] : st === 'brass' ? [[z - 40, 2, 2, 0, 2], [z - 34, 8 * s, 7 * s, 0, 2.3], [z - 20, w, h, 0, 2.6], [z, w * 0.94, h * 0.94, 0, 2.6]] : [[z - 44, 0.6, 0.4, -3, 2], [z - 34, 8 * s, 6 * s, -1, 2], [z - 17, w * 1.15, h, 0.5, 2.1], [z, w * 0.7, h * 0.7, 0, 2]];
    y.body(nose, R, seg(hi, 4, 2), (q, side, up) => {
      if (st === 'brass' && ((q + 400) % 8) < 1.5) return k.mat(L.alt, K.metal);
      if (st === 'clean' && up > 0.62 && up < 0.8) return k.mat(L.trim, K.hull);
      if (up > 0.25 && up < 0.9 && q < z - 24 && q > z - 34 && Math.abs(side) > 0.12) return k.mat(L.dark, K.glass);
      if (Math.abs(up) < 0.42 && q > z - 26) return k.mat(L.main, K.windows, 5);
      k.mat(up < -0.65 ? L.alt : L.main, K.hull, 2);
    });
    if (st === 'brass') k.at(0, h * 0.86, z - 13, () => { k.mat(L.dark, K.glass).lathe([[4.6, 0], [4.2, 2.6], [2.6, 4.4], [0, 5.2]], R); k.mat(L.alt).lathe([[5.2, -1.4], [5.2, 0.5], [4.6, 0.6]], R); });
    if (st === 'clean') { k.mat(L.main, K.windows, 12).box(0, h - 1, z - 10, 10, 8, 12, 1.2); k.mat(L.dark, K.glass).box(0, h + 7, z - 11, 8, 2, 8, 0.6); }
    if (st === 'organic') { k.mat([0.035, 0.07, 0.022], K.leaf); for (let i = 0; i < seg(hi, 16, 5); i++) { const a = i * 2.4, q = Math.sqrt(i / 16) * 5; k.ball(Math.cos(a) * q, h * 0.82, z - 9 + Math.sin(a) * q, 1.7, 6); } }
  }
  k.mat(L.steel).rod([3, 9 * s, z - 6], [3, 34 * s, z - 5], 0.28, 5, 0.1);
  y.nav(3, 34 * s, z - 5, WHITE, 0.3, 6);
}
/** The engine room: a block whose front plate sits at z, with a grid of nozzles behind. */
function stern(y: Yard, z: number, w: number, h: number, cols: number, rows: number, r: number) {
  const { k, L, hi } = y, st = L.style, R = seg(hi, 24, 10), l = 26;
  if (st === 'patched') { k.mat(L.alt, K.hull, 7).box(0, -h / 2, z + l / 2, w, h, l, 1.6); k.mat(L.main, K.hull, 8).box(0, -h / 2 - 1.2, z + 7, w + 3, h + 2.4, 6, 0.8); }
  else y.body([[z, w * 0.4, h * 0.4, 0, st === 'crystal' ? 2 : 3], [z + 6, w * 0.56, h * 0.56, 0, st === 'crystal' ? 2 : 3.4], [z + l, w * 0.48, h * 0.48, 0, st === 'crystal' ? 2 : 3.4]], st === 'crystal' ? 6 : R, 1, (q, _s, up) => void k.mat(q < z + 6 ? L.trim : Math.abs(up) < 0.3 ? L.alt : L.main, K.hull, 7), { crease: st === 'crystal' ? 0.05 : 0.7 });
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) y.nozzle((i - (cols - 1) / 2) * r * 2.5, (j - (rows - 1) / 2) * r * 2.5, z + l + r * 1.1, r);
  y.clutter(22, [-w * 0.35, h * 0.5, z + l - 2], [w * 0.7, 0, 0], [0, 0, -l + 4], 0.9, 3);
  y.pair(() => { k.mat([0.5, 0.5, 0.5], K.radiator); y.wing([w / 2 - 1, h * 0.15, z + 5, z + 22, 0.4], [w / 2 + 18, h * 0.15 + (st === 'organic' ? -7 : 7), z + 9, z + 25, 0.2], 1); });
}

/** Boxes on a spine: three decks of them, in whatever order they came. */
function hauler(y: Yard, variant: number) {
  const { k, L, hi, rng } = y, st = L.style, paint = L.boxes ?? BOXES[st], bays = variant ? 7 : 9, pitch = 25.5, z0 = -(bays * pitch) / 2, W = 10.6;
  k.fine = 0.8;
  k.mat(L.steel, K.metal).truss([0, 0, z0 - 4], [0, 0, -z0 + 4], 7, hi ? 0.9 : 1.6);
  const crate = (x: number, yy: number, z: number, c: Rgb, i: number) => {
    if (st === 'crystal') k.at(x, yy + W / 2, z, () => k.mat(c, K.hull, i).lathe(hi ? [[0, -11.6], [4.4, -11.6], [5.9, -9], [5.9, 9], [4.4, 11.6], [0, 11.6]] : [[0, -11.6], [5.9, -10], [5.9, 10], [0, 11.6]], 6, { flat: true }), 0, Math.PI / 2);
    else if (st === 'organic') k.at(x, yy + W / 2, z, () => k.mat(c, K.hull, i).lathe(hi ? [[0, -12], [3.4, -11], [5.4, -6.5], [5.7, 0], [5.4, 6.5], [3.4, 11], [0, 12]] : [[0, -12], [5.2, -7], [5.2, 7], [0, 12]], seg(hi, 14, 6)), 0, Math.PI / 2);
    else k.mat(c, K.box, i).box(x, yy, z, W, W, 23.4, hi ? 0.25 : 0);
  };
  let n = 0;
  for (let i = 0; i < bays; i++) {
    const z = z0 + (i + 0.5) * pitch, same = rng.pick(paint);
    // Ports load in blocks, so neighbours tend to match; only the tops run ragged.
    for (const [row, full] of [[4.2, 0.97], [4.2 + W + 0.3, st === 'clean' ? 0.94 : 0.72], [-4.2 - W, 0.95], [-4.5 - W * 2, variant ? 0 : 0.6]] as const) for (const x of [-1.5, -0.5, 0.5, 1.5]) {
      if (!rng.chance(Math.abs(x) > 1 ? full * 0.92 : full)) continue;
      crate(x * (W + 0.35), row, z, rng.chance(st === 'clean' ? 0.85 : 0.45) ? same : rng.pick(paint), n++);
    }
  }
  for (let i = 0; i <= bays; i++) {
    const z = z0 + i * pitch;
    k.mat(i % 3 ? L.steel : L.trim, K.metal).box(0, -1.4, z, W * 4 + 5, 2.8, 1.3);
    for (const s of [-1, 1]) k.box(s * (W * 2 + 2), -W - 4, z, 1.1, W * 2 + 8, 1.1);
    if (i % 2 === 0) for (const s of [-1, 1]) k.glow(L.light, 9).box(s * (W * 2 + 2.7), -1, z, 0.5, 1.6, 1.6);
  }
  bow(y, z0 - 3, 1.15);
  stern(y, -z0 + 3, 32, 24, 3, 2, 3.7);
  y.wingLights(W * 2 + 3, W, z0 + 4, 5);
  y.wingLights(W * 2 + 3, W, -z0 - 4, 5);
  y.nav(0, 28, 0, WHITE, 0.6, 5);
  y.nav(0, -26, 0, RED, 1.4, 6);
}

/** Bulk cargo: open hoppers of rock, or pressure tanks. */
function barge(y: Yard, variant: number) {
  const { k, L, hi, rng } = y, st = L.style, n = 4, pitch = 41, z0 = -(n * pitch) / 2, R = seg(hi, 24, 12);
  k.fine = 0.9;
  k.mat(L.alt, K.hull, 2).box(0, -15, 0, 17, 9, n * pitch + 8, 1.2);
  k.mat(L.steel, K.metal);
  for (const s of [-1, 1]) k.bar([s * 11, -7, z0 - 3], [s * 11, -7, -z0 + 3], 1.6);
  if (!variant) {
    const ore: Rgb = rng.pick([[0.2, 0.085, 0.045], [0.15, 0.14, 0.135], [0.3, 0.2, 0.06], [0.26, 0.34, 0.4]] as Rgb[]);
    for (let i = 0; i < n; i++) k.at(0, 0, z0 + (i + 0.5) * pitch, () => {
      // Splayed sides, a rim, and a heap that never quite fills it.
      const w0 = 11, w1 = 20.5, l0 = 14, l1 = 19, y0 = -9, y1 = 9;
      k.mat(i % 2 ? L.main : L.alt, K.hull, i);
      k.quad([w0, y0, l0], [w0, y0, -l0], [w1, y1, -l1], [w1, y1, l1]); k.quad([-w0, y0, -l0], [-w0, y0, l0], [-w1, y1, l1], [-w1, y1, -l1]);
      k.quad([-w0, y0, l0], [w0, y0, l0], [w1, y1, l1], [-w1, y1, l1]); k.quad([w0, y0, -l0], [-w0, y0, -l0], [-w1, y1, -l1], [w1, y1, -l1]);
      k.quad([-w0, y0, -l0], [w0, y0, -l0], [w0, y0, l0], [-w0, y0, l0]);
      k.mat(L.trim, K.metal); for (const s of [-1, 1]) { k.bar([s * w1, y1, -l1 - 0.7], [s * w1, y1, l1 + 0.7], 1.5); k.bar([-w1, y1, s * l1], [w1, y1, s * l1], 1.5); }
      k.mat(L.steel, K.metal); if (hi) for (const s of [-1, 1]) for (const z of [-9, 0, 9]) k.bar([s * 11.4, y0, z], [s * 21, y1, z * 1.3], 1.1);
      k.mat(ore, K.metal, i);
      k.at(0, 5.6, 0, () => k.lathe([[25, 0], [18, 3.4 + rng.next() * 2], [9, 7 + rng.next() * 2.4], [0, 10 + rng.next() * 3]], seg(hi, 13, 8), { flat: true }), 0.4, 0, 0, 0.8);
      if (hi) for (let q = 0; q < 16; q++) k.mat([ore[0] * rng.range(0.7, 1.4), ore[1] * rng.range(0.7, 1.4), ore[2] * rng.range(0.7, 1.4)], K.metal).ball(rng.range(-13, 13), 8 + rng.next() * 3, rng.range(-13, 13), rng.range(1.2, 3.2), 5);
    });
  } else {
    const skin = st === 'patched' ? ([0.46, 0.44, 0.4] as Rgb) : L.main, band = BOXES[st][1]!;
    for (let i = 0; i < n; i++) k.at(0, 4, z0 + (i + 0.5) * pitch, () => {
      const r = 16.4, q = 11.5;
      k.mat(skin, K.hull, i).lathe([[0, -q - 8], [7, -q - 7], [13, -q - 3.6], [r, -q], [r, q], [13, q + 3.6], [7, q + 7], [0, q + 8]], R);
      k.mat(band, K.hull); k.lathe([[r, -4], [r + 0.4, -3.8], [r + 0.4, 3.8], [r, 4]], R);
      k.mat(L.steel, K.metal); for (const h of [-q, q]) k.lathe([[r, h - 0.9], [r + 0.9, h - 0.7], [r + 0.9, h + 0.7], [r, h + 0.9]], R);
    }, 0, Math.PI / 2);
    k.mat(L.steel, K.metal).rod([0, 21.6, z0 + 6], [0, 21.6, -z0 - 6], 0.8, 6);
  }
  bow(y, z0 - 2, 1);
  stern(y, -z0 + 2, 30, 22, 2, 2, 4.3);
  y.wingLights(22, 6, z0 + 12, 5);
  y.nav(0, 24, 30, WHITE, 0.5, 5);
  y.nav(0, -21, 0, RED, 1.3, 5);
}

/** Police: narrow, swept, over-engined. */
function interceptor(y: Yard, _variant: number) {
  const { k, L, hi } = y, st = L.style, cry = st === 'crystal', n = cry ? 6 : seg(hi, 20, 10);
  k.fine = 3.5;
  const f = { brass: 1.15, clean: 0.92, patched: 1.1, crystal: 0.95, organic: 1.05 }[st], e = st === 'patched' ? 5 : 2.3;
  y.body([[-15, 0.12, 0.12, -0.5, 2], [-11, 0.95 * f, 0.6 * f, -0.3, e], [-5, 1.55 * f, 1.25 * f, 0, e], [3, 1.75 * f, 1.35 * f, 0.1, e], [9, 1.25 * f, 1.05 * f, 0.2, e]], n, cry ? 1 : seg(hi, 4, 2), (z, side, up) => {
    if (z > -8.6 && z < -3 && up > 0.3) return k.mat(L.dark, K.glass);
    if (up < -0.5) return k.mat(L.dark, K.hull);
    if (z < -10 || (z > 4.6 && z < 6.2)) return k.mat(L.trim, K.hull);
    k.mat(Math.abs(side) > 0.9 ? L.alt : L.main, K.hull, 3);
  }, { crease: cry ? 0.05 : 0.7, turn: cry ? 0 : 0.5 });
  const drop = { brass: 0.6, clean: -1.2, patched: 0, crystal: 2.6, organic: 1.6 }[st];
  y.pair(() => {
    k.mat(L.main, K.hull, 2); y.wing([1.4, 0, -4, 6.5, 0.3], [6.2, drop * 0.5, 2.6, 8.4, 0.14], 2);
    k.mat(L.trim, K.hull); y.wing([6.2, drop * 0.5, 2.6, 8.4, 0.14], [9.2, drop, 7.2, 10.4, 0.03], 1);
    k.mat(L.alt, K.hull); y.wing([0.9, 0.9, 4, 9, 0.2], [2.7, 3.7, 8.4, 11, 0.04], 1);
    y.body([[-2, 0.3, 0.3, -0.5, 2.6], [0, 0.85, 0.8, -0.5, 3], [9.4, 0.8, 0.75, -0.3, 3]], seg(hi, 14, 8), 1, () => k.mat(L.alt, K.hull), { x: 2.4 });
    // House light along the wing root says who is asking.
    k.glow(L.light, 7).bar([1.9, 0.42, -2.6], [2.6, 0.5, 5.6], 0.12);
  });
  y.nozzle(2.4, -0.3, 10, 0.78); y.nozzle(-2.4, -0.3, 10, 0.78);
  y.guns.push({ p: [2.6, -0.6, -5], n: [0, 0, -1] }, { p: [-2.6, -0.6, -5], n: [0, 0, -1] });
  k.mat(L.steel, K.metal); for (const s of [-1, 1]) k.rod([s * 2.5, -0.62, -1], [s * 2.5, -0.62, -5], 0.15, 7);
  if (y.pirate) {
    // One wing came off something larger, one gun off something else again.
    k.mat(L.alt, K.hull, 7); y.wing([-1.3, 0.3, -5.5, 5, 0.34], [-8.4, 1.7, 1.5, 6.4, 0.2], 1);
    k.mat(L.main, K.hull, 5).box(5.6, 0.2, 4.4, 2.7, 0.42, 5.4, 0.1);
    k.mat(L.steel, K.metal).rod([-4.4, 0.5, 3], [-4.4, 0.35, -8.5], 0.3, 8); k.mat(L.dark, K.metal).rod([-4.4, 0.36, -7.4], [-4.4, 0.34, -9], 0.44, 8);
    k.mat(L.trim, K.hull); for (let i = 0; i < 4; i++) k.at(0, 1.2 - i * 0.05, 1.5 + i * 2.1, () => k.lathe([[0.3, -0.2], [0.03, 1.7 - i * 0.2]], 5, { flat: true }), 0, 0.5);
    k.glow(L.light, 9).bar([-0.75, 0.32, -11.3], [0.75, 0.32, -11.3], 0.12);
    k.mat([0.5, 0.48, 0.44], K.hull, 2).box(-1.5, 0.9, 1.4, 0.9, 0.5, 3.2, 0.08);
  }
  y.clutter(10, [-0.9, 1.5, 1], [0, 0, 6], [1.8, 0, 0], 0.2, 0.5, 0.4);
  y.wingLights(9.2, drop, 9, 1.1);
  y.nav(0, 1.7, 3, RED, 0.2, 1.8);
  y.nav(0, -1.6, 3, [0.2, 0.45, 1], 0.68, 1.8);
}

/** Ironmongery bolted on by people in a hurry: plates that match nothing, spikes, and a stripe of red. */
function scrap(y: Yard, s: number, z0: number) {
  const { k, L, rng } = y;
  for (let i = 0; i < 9; i++) {
    const x = rng.range(-1.4, 1.4) * s, z = z0 + rng.range(-5, 4) * s, h = y.skin(x, z);
    if (h === null) continue;
    k.mat(rng.pick([L.trim, L.alt, L.steel, [0.42, 0.4, 0.35] as Rgb]), K.hull, i).box(x, h - s * 0.06, z, s * rng.range(0.5, 1.2), s * 0.16, s * rng.range(0.7, 2), s * 0.02);
    if (i % 2) k.mat(L.steel, K.metal).at(x, h, z, () => k.lathe([[s * 0.12, 0], [s * 0.01, s * rng.range(0.7, 1.3)]], 5, { flat: true }), 0, rng.range(-0.5, 0.5));
  }
}

/** Between a patrol boat and a warship: thick, wide, and mostly gun. */
function gunship(y: Yard, _variant: number) {
  const { k, L, hi } = y, st = L.style, cry = st === 'crystal', n = cry ? 6 : seg(hi, 26, 12), sub = cry ? 1 : seg(hi, 4, 2);
  k.fine = 2;
  const S: Record<string, Sec[]> = {
    brass: [[-23, 1.6, 1.4, -0.4, 2.2], [-19, 4.2, 3, -0.2, 2.6], [-8, 5.8, 4, 0.2, 2.8], [8, 6, 4.2, 0.3, 2.8], [18, 4.2, 3.2, 0.3, 2.6]],
    clean: [[-26, 1, 0.4, -1.2, 3], [-17, 4, 2, -0.5, 3.4], [-6, 5.8, 3.5, 0, 4], [9, 6, 3.7, 0.2, 4], [18, 4.6, 2.8, 0.3, 4]],
    patched: [[-23.5, 1.5, 0.7, -1.1, 5], [-20, 3.9, 2.3, -0.6, 6], [-7, 5.6, 3.6, 0, 7], [9, 6.2, 4, 0, 7], [11, 5, 3.4, 0, 6], [18, 4.6, 3, 0, 6]],
    crystal: [[-32, 0.1, 0.1, -0.6, 2], [-10, 6, 3.4, 0, 2], [5, 7.4, 4.6, 0.2, 2], [15, 4.4, 3.2, 0.5, 2], [21, 1.6, 1.4, 0.8, 2]],
    organic: [[-25, 0.4, 0.3, -1.4, 2], [-18, 4.4, 2.6, -0.6, 2], [-6, 7, 4.2, 0.1, 2.1], [7, 5.8, 3.8, 0.4, 2], [18, 2.4, 2.2, 0.8, 2]],
  };
  y.body(S[st]!, n, sub, (z, side, up) => {
    if (z > -18 && z < -11.5 && up > 0.35 && up < 0.92) return k.mat(L.dark, K.glass);
    if (z > -6 && z < 10 && Math.abs(up) < 0.16 && Math.abs(side) > 0.9) return k.mat(L.main, K.windows, 4);
    if (st === 'brass' && ((z + 60) % 9) < 1.3) return k.mat(L.alt, K.metal);
    if (up < -0.6) return k.mat(L.dark, K.hull);
    k.mat(z > 9 ? L.alt : Math.abs(z + 8.5) < 1.2 ? L.trim : L.main, K.hull, 2 + (up > 0 ? 1 : 0));
  }, { crease: cry ? 0.05 : 0.7, turn: cry ? 0 : 0.5 });
  y.pair(() => {
    // Armoured cheeks, a short thick wing, and an engine as long as a shuttle.
    k.mat(L.main, K.hull, 6); y.wing([4.6, 0.2, -13, 5, 1.1], [11.5, st === 'organic' ? 2 : -0.8, -3, 9, 0.7], cry ? 1 : 3);
    k.mat(L.trim, K.hull); y.wing([12.4, -0.8, -5, 10, 0.5], [15.6, st === 'clean' ? -3.4 : 2.6, 4, 13, 0.1], cry ? 1 : 2);
    y.body([[-10, 0.5, 0.5, -0.6, 2.4], [-7, 2, 1.9, -0.6, 3], [2, 2.4, 2.3, -0.5, 3], [17, 2, 2, -0.4, 3]], seg(hi, 18, 9), cry ? 1 : seg(hi, 3, 1), (z) => void k.mat(z < -6 ? L.dark : z > 10 ? L.trim : L.alt, z < -6 ? K.metal : K.hull, 5), { x: 11 });
    k.mat(L.steel, K.metal).rod([3.1, -2.4, -9], [3.1, -2.7, -24.5], 0.42, seg(hi, 12, 6));
    k.mat(L.dark, K.metal).rod([3.1, -2.67, -23], [3.1, -2.72, -26], 0.66, seg(hi, 12, 6)); k.rod([3.1, -2.3, -6], [3.1, -2.45, -13], 0.85, seg(hi, 12, 6));
    k.glow(L.light, 6).bar([13.2, -0.1, -7.4], [13.4, -0.1, 6], 0.16);
  });
  y.guns.push({ p: [3.1, -2.7, -26.5], n: [0, 0, -1] }, { p: [-3.1, -2.7, -26.5], n: [0, 0, -1] });
  y.turret(0, 1.5, 4.4); y.turret(0, 3, 4, -1);
  for (const s of [-1, 1]) { y.nozzle(s * 11, -0.4, 19.2, 1.75); y.nozzle(s * 2.4, 0.3, cry ? 17 : 19.2, 1.35); }
  y.clutter(30, [-2.6, st === 'clean' ? 3.5 : 3.8, 6], [0, 0, 9], [5.2, 0, 0], 0.4, 1.3, 0.5);
  if (y.pirate) { scrap(y, 3.4, 0); k.glow(L.light, 10).bar([-2.2, 0.6, -20.4], [2.2, 0.6, -20.4], 0.24); }
  y.wingLights(15.6, 1, 9, 1.8);
  y.nav(0, 6.6, 9, WHITE, 0.4, 2.4);
  y.nav(0, -5.4, 0, RED, 1.2, 2);
}

/** Stand-ins for ships a dozen pixels long: right outline, right colours, about a hundred triangles. */
export function buildMini(cls: ShipClass, faction: number): Kit {
  const L = colours(faction), k = new Kit(), rng = new Rng(hash32(faction + 7, cls.length, 0x311)), paint = L.boxes ?? BOXES[L.style];
  const tube = (secs: readonly Sec[], n: number) => { const rings: Ring[] = secs.map((s) => oval(s[0], s[1], s[2], s[3], s[4], n, 0, 0.5)); k.loft(rings, { crease: 0.6 }); };
  const slab = (x: number, yy: number, z: number, w: number, h: number, l: number) => k.box(x, yy - h / 2, z, w, h, l);
  switch (cls) {
    case 'hauler':
      for (let i = 0; i < 6; i++) { k.mat(rng.pick(paint), K.box, i); slab(0, i % 2 ? 14 : 11, -95 + i * 38, 44, i % 2 ? 22 : 15, 36); k.mat(rng.pick(paint), K.box, i + 9); slab(0, -13, -95 + i * 38, 44, 21, 36); }
      k.mat(L.main, K.windows, 3); slab(0, 1, -136, 24, 24, 32); k.mat(L.alt, K.hull); slab(0, 0, 131, 32, 24, 28);
      break;
    case 'barge':
      for (let i = 0; i < 4; i++) { k.mat(i % 2 ? L.main : L.alt, K.hull, i); slab(0, 2, -61.5 + i * 41, 36, 24, 36); }
      k.mat(L.alt, K.hull); slab(0, -13, 0, 17, 9, 170); k.mat(L.main, K.windows, 3); slab(0, 0, -104, 22, 20, 32); k.mat(L.alt, K.hull); slab(0, 0, 97, 30, 22, 26);
      break;
    case 'freighter':
      k.mat(L.main, K.hull, 2); tube([[-84, 3, 2, 0, 2.4], [-66, 12, 9, 0, 3], [50, 14, 11, 0, 3.4], [76, 9, 7, 0, 3]], 8);
      for (let i = 0; i < 4; i++) { k.mat(paint[i % paint.length]!, K.hull, i); slab(0, 0, -40 + i * 26, 31, 18, 20); }
      break;
    case 'capital':
      k.mat(L.main, K.windows, 2); tube([[-450, 12, 8, 0, 2.4], [-260, 66, 42, 0, 3], [120, 86, 56, 0, 3], [440, 46, 36, 0, 3]], 8);
      k.mat(L.alt, K.windows, 5); slab(0, 70, 140, 60, 70, 190); k.mat(L.trim, K.hull); slab(0, 0, 280, 250, 9, 170);
      break;
    case 'gunship':
      k.mat(L.main, K.hull, 2); tube([[-24, 1.5, 1, -0.4, 2.6], [-8, 5.8, 3.8, 0, 3], [9, 6, 4, 0, 3], [18, 4.4, 3, 0, 3]], 6);
      k.mat(L.alt, K.hull); slab(0, -0.4, 2, 27, 2.4, 18);
      break;
    default: {
      const s = cls === 'courier' ? 2 : cls === 'interceptor' ? 1.3 : 1;
      k.mat(L.main, K.hull, 2); tube([[-9 * s, 0.3, 0.3, 0, 2.4], [-3 * s, 1.9 * s, 1.5 * s, 0, 2.6], [8 * s, 1.5 * s, 1.2 * s, 0, 2.6]], 6);
      k.mat(L.alt, K.hull); slab(0, 0, 4 * s, 11 * s, 0.4 * s, 4 * s);
    }
  }
  return k;
}

/** What a shot can strike, cut from the finished mesh. */
function outline(k: Kit, r: number): Pick<Hull, 'half' | 'slabs'> {
  const { pos, idx } = k, N = 14, slabs = new Float32Array(N * 6), xs: number[] = [], ys: number[] = [], step = (r * 2) / N;
  for (let i = 0; i < N; i++) slabs.set([Infinity, -Infinity, Infinity, -Infinity, -r + i * step, -r + (i + 1) * step], i * 6);
  let z0 = Infinity, z1 = -Infinity;
  for (let i = 0; i < k.ni; i += 3) {
    const a = idx[i]! * 3, b = idx[i + 1]! * 3, c = idx[i + 2]! * 3, ax = pos[a]!, ay = pos[a + 1]!, az = pos[a + 2]!, bx = pos[b]!, by = pos[b + 1]!, bz = pos[b + 2]!, cx = pos[c]!, cy = pos[c + 1]!, cz = pos[c + 2]!;
    const ab = Math.hypot(ax - bx, ay - by, az - bz), bc = Math.hypot(bx - cx, by - cy, bz - cz), ca = Math.hypot(cx - ax, cy - ay, cz - az), s = (ab + bc + ca) / 2, area = Math.sqrt(Math.max(0, s * (s - ab) * (s - bc) * (s - ca)));
    // Masts and wires are not worth hitting.
    if ((2 * area) / Math.max(ab, bc, ca, 1e-6) < r * 0.004) continue;
    const lo = Math.min(az, bz, cz), up = Math.max(az, bz, cz), x0 = Math.min(ax, bx, cx), x1 = Math.max(ax, bx, cx), y0 = Math.min(ay, by, cy), y1 = Math.max(ay, by, cy);
    z0 = Math.min(z0, lo); z1 = Math.max(z1, up);
    xs.push(Math.max(-x0, x1)); ys.push(Math.max(-y0, y1));
    for (let j = Math.max(0, Math.floor((lo + r) / step)); j < N && -r + j * step < up; j++) {
      const o = j * 6;
      if (x0 < slabs[o]!) slabs[o] = x0; if (x1 > slabs[o + 1]!) slabs[o + 1] = x1; if (y0 < slabs[o + 2]!) slabs[o + 2] = y0; if (y1 > slabs[o + 3]!) slabs[o + 3] = y1;
    }
  }
  const most = (q: number[]) => { q.sort((a, b) => a - b); return q[Math.floor(q.length * 0.97)] ?? r; };
  return { half: [most(xs) * 1.22 + 1, most(ys) * 1.35 + 1, Math.max(z1, -z0) * 1.06 + 1], slabs };
}

const cache = new Map<string, Hull>();
/** Builds (once) one class of ship in a faction's house style; `faction` -1 is an unaligned salvage build. `bare` leaves turret rings empty: 1 all of them, 2 every other. */
export function buildHull(cls: ShipClass, faction: number, variant = 0, hi = true, bare = 0): Hull {
  const key = `${cls}/${faction}/${variant}/${hi ? 1 : 0}/${bare}`, have = cache.get(key);
  if (have) return have;
  const y = new Yard(colours(faction), new Rng(hash32(faction + 7, cls === 'capital' ? 0 : variant, cls === 'hauler' ? 41 : cls === 'barge' ? 42 : cls === 'gunship' ? 43 : cls.length, 0x5419)), hi, bare);
  ({ shuttle, courier, freighter, capital, hauler, barge, interceptor, gunship })[cls](y, variant);
  let r = 0;
  for (let i = 0; i < y.k.nv; i++) r = Math.max(r, Math.hypot(y.k.pos[i * 3]!, y.k.pos[i * 3 + 1]!, y.k.pos[i * 3 + 2]!));
  const h: Hull = { geo: y.k, radius: r, feet: 2.9, engines: y.engines, navs: y.navs, guns: y.guns, lances: y.lances, seats: y.seats, ...outline(y.k, r) };
  cache.set(key, h);
  return h;
}
/** Forget the cached shapes: geometry already uploaded is unaffected. */
export const dropHulls = () => cache.clear();

/** The hull material for instanced craft, which chars as they are shot up: `aInst` is engines, windows, seed and damage. */
export function shipSkin(lit: LitUniforms, u: HullUniforms): THREE.MeshStandardMaterial {
  const mat = hullMaterial(lit, u, 'ship'), base = mat.onBeforeCompile.bind(mat);
  mat.onBeforeCompile = (s, r) => {
    base(s, r);
    s.fragmentShader = s.fragmentShader.replace('#include <lights_physical_fragment>', /* glsl */ `
      // From the pilot's seat of a small one, nothing of the nose: below -500 the damage is where the seat is, less 1000.
      if (vInst.w < -500.0 && vLP.z < vInst.w + 1000.0) discard;
      if (vInst.w > 0.3 && gKind != 3.0 && gKind != 14.0) {
        // Soot in patches, holed plates in the worst of it, and a few edges still glowing.
        float hurt = smoothstep(0.3, 0.95, vInst.w), n = texture2D(uDetail, vLP.zy / 31.0 + vInst.z).r * 0.6 + texture2D(uDetail, vLP.xz / 13.0 + vInst.z).r * 0.4, edge = 0.72 - 0.3 * hurt;
        vec4 fine = texture2D(uDetail, vM / 17.0);
        float burn = smoothstep(edge, edge + 0.09, n), hole = smoothstep(edge + 0.13, edge + 0.15, n + (fine.r - 0.5) * 0.06);
        diffuseColor.rgb *= (1.0 - 0.85 * burn) * (1.0 - 0.8 * hole);
        totalEmissiveRadiance *= 1.0 - burn;
        roughnessFactor = mix(roughnessFactor, 0.95, burn);
        totalEmissiveRadiance += vec3(1.0, 0.2, 0.03) * hole * hurt * smoothstep(0.5, 0.66, fine.g) * 1.6;
      }
      #include <lights_physical_fragment>`);
  };
  mat.customProgramCacheKey = () => 'ship-skin';
  return mat;
}

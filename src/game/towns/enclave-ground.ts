import * as THREE from 'three';
import { Rng, hash32 } from '../../core/rng';
import type { Rgb } from '../../core/math';
import type { PlanetBody } from '../../render/planet';
import { Seat } from '../../render/seat';
import { K, type Kit } from '../../render/stationkit';
import type { Block, CityLayout } from '../../universe/citylayout';
import type { Resident } from '../../universe/enclave-life';
import type { PeopleDef } from '../../universe/peoples';
import { ashore } from '../../universe/enclave/homeware';
import { streetPlan, type Fit } from '../../universe/streetplan';

/** Where there is room in a block that somebody else has built. Asked of the plan, not of the drawing, so it is the same every time. */

const V = () => new THREE.Vector3(), a = V(), d: [number, number, number] = [0, 0, 0];
/** Things on the plan that are flat and still no place to stand. */
const WET = /pool|canal|water|basin|fire|pit|pond|bed|lawn|coal|hearth|forge|jet/, POST = /(stall|counter|seat|shrine|grill|stage)$/;
export interface Spot { x: number; z: number; /** Unit, the way they look. */ fx: number; fz: number; /** Metres in front where a customer stands. */ gap: number; fit: Fit | null }

export class Ground {
  readonly fits: readonly Fit[];
  readonly taken: { x: number; z: number; r: number }[] = [];
  private posts: Fit[]; /** Not in the water. */ private dry: (x: number, z: number) => boolean;
  constructor(readonly L: CityLayout, readonly o: Block, readonly body: PlanetBody) {
    this.dry = ashore(o); this.fits = streetPlan(o, L.look(o), L.style);
    this.posts = this.fits.filter((f) => f.k.startsWith('x:') && POST.test(f.k)).sort((p, q) => Math.hypot(p.x, p.z) - Math.hypot(q.x, q.z));
  }
  /** Height over the datum of whatever is underfoot at a spot. */
  high(x: number, z: number) { this.L.at(this.o, x, z, d); return Math.max(this.body.heightAt(a.set(d[0], d[1], d[2])), this.L.roof(d[0], d[1], d[2])); }
  /** Planet axes, on the ground there. */
  point(x: number, z: number, up = 0) { const h = this.high(x, z); return V().set(d[0], d[1], d[2]).normalize().multiplyScalar(this.body.def.radius + h + up); }
  /** A direction in the block, planet axes, level at a point. */
  way(x: number, z: number, at: THREE.Vector3) { const o = this.o, v = V().set(o.eu[0] * x + o.ev[0] * z, o.eu[1] * x + o.ev[1] * z, o.eu[2] * x + o.ev[2] * z), u = a.copy(at).normalize(); return v.addScaledVector(u, -v.dot(u)).normalize(); }
  /** A patch laid square to a direction in the block, its z along it. */
  seat(x: number, z: number, fx: number, fz: number): Seat {
    const p = this.point(x, z), h = p.length() - this.body.def.radius, up = p.clone().normalize(), f = this.way(fx, fz, p), x0 = V().set(0, 1, 0);
    if (Math.abs(up.y) > 0.9) x0.set(1, 0, 0);
    x0.cross(up).normalize();
    // Along x is front turned a quarter: y up, z to the front.
    const right = up.clone().cross(f).normalize();
    return new Seat(this.body, up, h, Math.atan2(x0.clone().cross(right).dot(up), x0.dot(right)));
  }
  /** Nothing within `r` that a body would mind. */
  clear(x: number, z: number, r: number, mind = true): boolean {
    if (!this.dry(x, z)) return false;
    for (const v of this.o.vols) if (v.b < 2.4 && v.t > 0.45 && Math.abs(x - v.x) < v.hx + r && Math.abs(z - v.z) < v.hz + r) return false;
    for (const f of this.fits) {
      if (!f.solid && !WET.test(f.k) && !(f.t > 0.4 && f.k !== 'string' && f.k !== 'sail')) continue;
      const c = Math.abs(Math.cos(f.a)), s = Math.abs(Math.sin(f.a));
      if (Math.abs(x - f.x) < c * f.hx + s * f.hz + r && Math.abs(z - f.z) < s * f.hx + c * f.hz + r) return false;
    }
    return !mind || !this.taken.some((q) => Math.hypot(q.x - x, q.z - z) < q.r + r);
  }
  /** As level as a floor, over so many metres. */
  level(x: number, z: number, r: number, slack = 0.3) { const h = this.high(x, z); return [[r, 0], [-r, 0], [0, r], [0, -r]].every(([u, v]) => Math.abs(this.high(x + u!, z + v!) - h) < slack); }
  take(x: number, z: number, r: number) { this.taken.push({ x, z, r }); }

  /** Room for something `r` across to be put down, as near the middle as there is. A generator: it may have to look for a while. */
  *room(r: number, rng: Rng, edge = 0): Generator<void, { x: number; z: number } | null> {
    const [x0, x1, z0, z1] = this.o.lot, mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, W = (x1 - x0) / 2 + edge - r, D = (z1 - z0) / 2 + edge - r;
    let best: { x: number; z: number } | null = null, bd = Infinity;
    for (let i = 0; i < 900; i++) {
      // Out from the middle on a spiral, so the first that will do is about the best.
      const t = i * 2.39996, k = Math.sqrt((i + 0.5) / 900) * 1.42, x = mx + Math.cos(t) * k * W + rng.range(-0.5, 0.5), z = mz + Math.sin(t) * k * D + rng.range(-0.5, 0.5);
      if (i % 60 === 59) yield;
      if (Math.abs(x - mx) > W || Math.abs(z - mz) > D || !this.clear(x, z, r)) continue;
      const q = Math.hypot(x - mx, z - mz);
      if (q < bd && this.level(x, z, r * 0.8)) { bd = q; best = { x, z }; break; }
    }
    return best;
  }
  /** Somewhere for each of them: at the sort of fixture they like, or else at an open spot with something behind them. */
  *places(list: readonly Resident[], rng: Rng): Generator<void, Map<string, Spot>> {
    const out = new Map<string, Spot>(), used = new Set<Fit>();
    for (const q of list) {
      yield;
      for (const end of q.at) {
        const got = this.posts.find((f) => !used.has(f) && f.k.endsWith(end) && this.by(f, rng) !== null);
        if (!got) continue;
        const s = this.by(got, rng)!;
        used.add(got); this.take(s.x, s.z, 0.7); this.take(s.x + s.fx * s.gap, s.z + s.fz * s.gap, 0.6);
        out.set(q.id, s); break;
      }
    }
    const [x0, x1, z0, z1] = this.o.lot, mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
    for (const q of list) {
      if (out.has(q.id)) continue;
      let best: Spot | null = null, bs = Infinity;
      for (let i = 0; i < 700; i++) {
        if (i % 40 === 39) yield;
        // The shop's own counter goes in front of them, if they have one to stand behind.
        const wide = q.shop ? 1.5 : 0.6, x = rng.range(x0 - 2, x1 + 2), z = rng.range(z0 - 2, z1 + 2);
        if (!this.clear(x, z, wide)) continue;
        const near = [...out.values()].reduce((m, s) => Math.min(m, Math.hypot(s.x - x, s.z - z)), 99);
        if (near < 5) continue;
        const k = rng.int(0, 3) * (Math.PI / 2), l = Math.hypot(mx - x, mz - z) || 1, fx = Math.sin(k), fz = Math.cos(k), into = ((mx - x) * fx + (mz - z) * fz) / l, wall = !this.clear(x - fx * 2, z - fz * 2, 0.3, false);
        if (!this.clear(x + fx * 2.4, z + fz * 2.4, 1.1) || !this.level(x, z, 1.4, 0.25)) continue;
        const score = l * 0.06 - into * 1.2 - (wall ? 1.4 : 0) + Math.max(0, 12 - near) * 0.12;
        if (score < bs) { bs = score; best = { x, z, fx, fz, gap: q.shop ? 1.7 : 1.4, fit: null }; }
      }
      if (best) { out.set(q.id, best); this.take(best.x, best.z, 1.7); this.take(best.x + best.fx * 2.2, best.z + best.fz * 2.2, 0.8); }
    }
    return out;
  }
  /** Behind a counter if there is room, else beside it. */
  private by(f: Fit, _rng: Rng): Spot | null {
    const fx = -Math.sin(f.a), fz = Math.cos(f.a), sx = fz, sz = -fx, low = /(seat|stage|shrine)$/.test(f.k);
    // Beside a bench or a shrine, looking out from it. Behind anything that things are sold over.
    const tries: [number, number][] = low ? [[f.hx + 0.6, 0], [-f.hx - 0.6, 0], [0, f.hz + 0.6]] : [[0, -f.hz - 0.5], [f.hx + 0.6, 0.1], [-f.hx - 0.6, 0.1], [0, -f.hz * 0.3]];
    for (const [u, v] of tries) {
      const x = f.x + sx * u + fx * v, z = f.z + sz * u + fz * v, inside = !low && u === 0 && v > -f.hz, gap = u === 0 && !low ? f.hz - v + 0.7 : 1.4;
      // No use to anybody if there is nowhere to stand and talk to them: a wall, somebody else's stall, or the water.
      if (!this.clear(x + fx * gap, z + fz * gap, 0.4) || Math.abs(this.high(x + fx * gap, z + fz * gap) - this.high(x, z)) > 0.7) continue;
      if ((inside && !f.solid) || (!inside && this.clear(x, z, 0.32))) return { x, z, fx, fz, gap, fit: f };
    }
    return null;
  }
}

/** For those who found no counter waiting for them: a plain one of their own, in their people's colours, with what they sell laid out on it. Drawn with the keeper at nothing, looking along z. */
export function pitch(k: Kit, P: PeopleDef, q: Resident, seed: number) {
  const r = new Rng(hash32(seed, q.id.length, q.id.charCodeAt(0))), cloth = P.cloth[q.cloth % P.cloth.length]!, trim = P.cloth[(q.cloth + 1) % P.cloth.length]!, wall = P.walls[r.int(0, P.walls.length - 1)]!, light = P.light[0]!, dark = ((c: Rgb): Rgb => [c[0] * 0.45, c[1] * 0.45, c[2] * 0.45])(wall);
  if (!q.shop) return;
  const w = 1.15, y = 2.35;
  k.mat(wall, K.wall, seed).box(0, 0, 0.72, w * 2, 0.86, 0.5, 0.03);
  k.mat(dark, K.paint).box(0, 0.86, 0.72, w * 2 + 0.16, 0.06, 0.62, 0.02);
  k.mat(cloth, K.leaf).box(0, 0.3, 0.985, w * 2 - 0.1, 0.52, 0.02);
  k.mat(trim, K.leaf).box(0, 0.38, 0.998, w * 2 - 0.1, 0.05, 0.012);
  k.mat(dark, K.metal); for (const s of [-1, 1]) { k.rod([s * w, 0, 0.95], [s * w, y - 0.22, 0.95], 0.035, 6); k.rod([s * w, 0, -0.55], [s * w, y + 0.12, -0.55], 0.035, 6); k.rod([s * w, y - 0.22, 0.95], [s * w, y + 0.12, -0.55], 0.025, 5); }
  // The awning sags between its poles, in stripes.
  const N = 6, at = (i: number, j: number): [number, number, number] => { const u = i / N, v = j / 3; return [-w - 0.18 + u * (w * 2 + 0.36), y - 0.2 + 0.36 * (1 - v) - Math.sin(u * Math.PI) * 0.07 - Math.sin(v * Math.PI) * 0.05, -0.65 + v * 1.9]; };
  for (let i = 0; i < N; i++) { k.mat(i % 2 ? cloth : trim, K.leaf, i); for (let j = 0; j < 3; j++) { k.quad(at(i, j + 1), at(i + 1, j + 1), at(i + 1, j), at(i, j)); k.quad(at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)); } const [x, yy, z] = at(i, 3), [x1] = at(i + 1, 3); k.quad([x, yy - 0.16, z], [x1, yy - 0.16, z], [x1, yy, z], [x, yy, z]); k.quad([x1, yy - 0.16, z], [x, yy - 0.16, z], [x, yy, z], [x1, yy, z]); }
  k.glow(light, 5).ball(-w + 0.3, y - 0.42, 0.86, 0.075, 8, 0.1); k.glow(light, 5).ball(w - 0.3, y - 0.42, 0.86, 0.075, 8, 0.1);
  goods(k, q, r, cloth, trim, light);
}
/** Enough of what somebody sells to tell what it is from across the square. */
function goods(k: Kit, q: Resident, r: Rng, cloth: Rgb, trim: Rgb, light: Rgb) {
  const W = q.wares ?? [], y = 0.92, food = W.some((w) => w.boost || w.heal), wear = W.some((w) => w.scarf || w.coat), metal = W.some((w) => w.suit || w.arm || w.rounds);
  if (food) {
    k.mat([0.05, 0.05, 0.055], K.metal).at(-0.55, y, 0.72, () => k.lathe([[0.02, 0], [0.22, 0.01], [0.26, 0.2], [0.235, 0.2], [0.2, 0.05], [0, 0.04]], 18)); k.glow(light, 2.2).at(-0.55, y + 0.14, 0.72, () => k.lathe([[0.215, 0], [0, 0.012]], 16));
    for (let i = 0; i < 4; i++) k.mat(i % 2 ? cloth : [0.52, 0.47, 0.38], K.tile, i).at(0.05 + i * 0.24, y, 0.62 + (i % 2) * 0.18, () => k.lathe([[0.04, 0], [0.09, 0.05], [0.1, 0.075], [0.085, 0.07], [0, 0.03]], 12));
  } else if (wear) for (let i = 0; i < 5; i++) { const w = W[i % W.length]!, c = w.scarf ?? w.coat ?? cloth; k.mat([c[0], c[1], c[2]], K.leaf, i).box(-0.8 + i * 0.4, y, 0.72, 0.32, 0.07 + r.next() * 0.16, 0.36, 0.03); }
  else if (metal) for (let i = 0; i < 5; i++) k.mat(i % 2 ? [0.3, 0.3, 0.32] : [0.2, 0.13, 0.08], K.metal, i).at(-0.8 + i * 0.4, y, 0.72, () => (i % 2 ? k.lathe([[0.12, 0], [0.14, 0.05], [0.05, 0.1], [0, 0.1]], 12) : k.box(0, 0, 0, 0.3, 0.05, 0.18, 0.015)), r.range(-0.5, 0.5));
  else for (let i = 0; i < 6; i++) { const c = i % 3 === 0 ? trim : i % 3 === 1 ? cloth : ([0.35, 0.27, 0.17] as Rgb); k.mat(c, i % 2 ? K.tile : K.wall, i); if (i % 2) k.ball(-0.85 + i * 0.34, y + 0.08, 0.72, 0.085, 10); else k.box(-0.85 + i * 0.34, y, 0.72, 0.22, 0.12 + r.next() * 0.14, 0.24, 0.02); }
}

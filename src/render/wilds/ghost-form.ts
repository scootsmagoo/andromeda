import { TAU, type Rgb } from '../../core/math';
import { Rng } from '../../core/rng';
import { Kit, type Prof } from '../stationkit';
import { BAY, BAYS, BELL, BORE, BOW, BREACH, BREAK, BRIDGES, COLUMNS, FALLEN, GATES, HALF, HALL, HEART, SPIRE, STERN, TOWERS, TRENCH, TURRETS, WAY, girth, outline, wayAt, type Box } from './ghost-plan';

/** The body of the Long Patience, the parts of her that move, the parts that are only there in the green light, and the wrecks of both fleets. */

/** What the skin makes of a surface. */
export const S = { armour: 0, frame: 1, rooms: 2, wall: 3, lamp: 4, works: 5, hazard: 6, belt: 7, floor: 8 } as const;
/** Which parts turn by themselves. */
export const P = { fore: 0, aft: 1, yaw: 2, gun: 10, pylon: 18, leaf: 26, cap: 34, block: 36, ring: 37, clamp: 40, bell: 44, count: 45 } as const;
/** Added to a part's number by things that never see the sun. */
const INSIDE = 64;
type V3 = [number, number, number];
const IRON: Rgb = [0.2, 0.215, 0.21], IRON2: Rgb = [0.14, 0.155, 0.155], DARK: Rgb = [0.045, 0.05, 0.05], BONE: Rgb = [0.42, 0.39, 0.32], BRASS: Rgb = [0.34, 0.25, 0.12], RUST: Rgb = [0.22, 0.12, 0.07], STONE: Rgb = [0.3, 0.3, 0.27];
export const GREEN: Rgb = [0.3, 1, 0.58], WARM: Rgb = [1, 0.62, 0.28], RED: Rgb = [1, 0.12, 0.05];
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = (a: V3): V3 => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, mix = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/** A quad facing `n`, whichever way round its corners come. */
function quad(k: Kit, a: V3, b: V3, c: V3, d: V3, n: V3) { if (dot(cross(sub(b, a), sub(d, a)), n) >= 0) k.quad(a, b, c, d); else k.quad(b, a, d, c); }
/** A raised plate on four corners. */
function slab(k: Kit, a: V3, b: V3, c: V3, d: V3, n: V3, h: number, bev: number) {
  const m = mix(mix(a, c, 0.5), mix(b, d, 0.5), 0.5), top = [a, b, c, d].map((p) => { const w = sub(m, p), l = Math.hypot(...w) || 1; return add(add(p, w, Math.min(0.3, (bev * 1.4) / l)), n, h); }) as [V3, V3, V3, V3], low = [a, b, c, d];
  quad(k, ...top, n);
  for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; quad(k, low[i]!, low[j]!, top[j]!, top[i]!, add(n, unit(sub(mix(low[i]!, low[j]!, 0.5), m)), 1.5)); }
}
const crate = (k: Kit, b: Box, bev = 4) => k.box(b.x, b.y - b.hy, b.z, b.hx * 2, b.hy * 2, b.hz * 2, bev);

const STRAKES = [{ a: 0, b: 1, n: 3 }, { a: 1, b: 2, n: 5 }, { a: 3, b: 4, n: 5 }, { a: 4, b: 5, n: 3 }, { a: 5, b: 6, n: 2 }] as const;
const trenchAt = (z: number) => z > TRENCH.z0 && z < TRENCH.z1;
/** A point on her outline: `s` which side, along one strake, `h` metres off it. */
function skin(z: number, s: number, i: number, t: number, h: number): V3 {
  const [k, y0] = girth(z), A = HALF[STRAKES[i]!.a]!, B = HALF[STRAKES[i]!.b]!, ax = i === 0 && trenchAt(z) ? TRENCH.x / k : A[0], x = ax + (B[0] - ax) * t, y = A[1] + (B[1] - A[1]) * t, n = facing(1, i); return [s * (x * k + n[0] * h), y * k + y0 + n[1] * h, z];
}
const facing = (s: number, i: number): V3 => { const A = HALF[STRAKES[i]!.a]!, B = HALF[STRAKES[i]!.b]!, dx = B[0] - A[0], dy = B[1] - A[1], l = Math.hypot(dx, dy); return [(-dy / l) * s, dx / l, 0]; };
/** 0 whole to 1 gone. She has been like this for two hundred years. */
function ruin(z: number, s: number, i: number): number {
  const w = Math.sin(z * 0.0031 + s * 2.1 + i) * 0.5 + Math.sin(z * 0.0073 + i * 1.7 - s) * 0.3 + Math.sin(z * 0.0171 + i * 3.1 + s * 5) * 0.2; let g = w > 0.62 ? 0.9 : w > 0.42 ? 0.4 : 0.035;
  if (s > 0) g = Math.max(g, 1.25 - Math.hypot((z - BREACH.z) / 420, (i === 1 ? 0.75 : i === 2 ? 0.75 : 2)));
  if (haunted(z, s, i)) g = 0.93;
  return g;
}
/** Where her side is only there in the green light. */
export const haunted = (z: number, s: number, i: number) => (s > 0 && z > -2150 && z < -1350 && i < 2) || (s < 0 && z > 1700 && z < 2900 && i > 0 && i < 4) || (z > 3850 && z < 4350 && i < 3) || (s > 0 && z > 100 && z < 900 && i < 2) || (s < 0 && z > -3900 && z < -3100 && i < 3);
const gap = (p: V3, s: number) => (s > 0 && Math.hypot((p[2] - BREACH.z) / (BREACH.rz + 26), (p[1] - BREACH.y) / (BREACH.ry + 24)) < 1) || BAYS.some((b) => b.s === s && Math.abs(p[2] - b.z) < BAY.hz + 8 && Math.abs(p[1] - b.y) < BAY.hy + 14);

export class Form {
  /** The hull; the small stuff on it; her insides; what is only there now and then. */
  readonly main = new Kit(); readonly fine = new Kit(); readonly inner = new Kit(); readonly phantom = new Kit();
  readonly lamps: { p: V3; c: Rgb; reach: number }[] = [];
  /** Places for running lights, and for the crew's lamps in the hall. */
  readonly edge: V3[] = []; readonly crew: V3[] = [];
  private r = new Rng(0x10e9);
  constructor(private lean = 1) {}

  /** Stamps a part's number on what a kit has made since `from`. */
  private mark(k: Kit, from: number, part: number) { for (let i = from; i < k.nv; i++) k.nor[i * 4 + 3] = part; }
  /** The same, by which half of her it is in. */
  private split(k: Kit, from: number, z: number, inside = false) { this.mark(k, from, (z < BREAK ? P.fore : P.aft) + (inside ? INSIDE : 0)); }

  *build(): Generator<void, void> {
    yield* this.shell(); yield* this.plates(); yield* this.works(); yield* this.ends(); this.parts(); yield; yield* this.wound(); yield* this.way(); yield* this.hall(); this.heart(); yield; yield* this.barrel(); yield* this.bake();
  }

  /** What is under the armour: frames, decks and dark. */
  private *shell() {
    const k = this.main, dz = 75;
    for (let z = BOW; z < STERN - 1; z += dz) {
      const from = k.nv, mid = z + dz / 2;
      for (const s of [-1, 1]) {
        for (let i = 0; i < STRAKES.length; i++) {
          const n = facing(s, i), parts = i === 1 || i === 2 ? 4 : 2;
          for (let j = 0; j < parts; j++) {
            const t0 = j / parts, t1 = (j + 1) / parts; if (gap(skin(mid, s, i, (t0 + t1) / 2, 0), s)) continue;
            k.mat(DARK, S.frame, j + i); quad(k, skin(z, s, i, t0, -26), skin(z + dz, s, i, t0, -26), skin(z + dz, s, i, t1, -26), skin(z, s, i, t1, -26), n);
            if (Math.round((z - BOW) / dz) % 2 === 0) { k.mat(IRON2, S.works, 3); const c = [skin(z - 7, s, i, t0, -3), skin(z + 7, s, i, t0, -3), skin(z + 7, s, i, t1, -3), skin(z - 7, s, i, t1, -3)] as const; quad(k, ...c, n); quad(k, c[0], skin(z - 7, s, i, t0, -26), skin(z - 7, s, i, t1, -26), c[3], [0, 0, -1]); quad(k, c[1], skin(z + 7, s, i, t0, -26), skin(z + 7, s, i, t1, -26), c[2], [0, 0, 1]); }
          }
        }
        // The gallery along her middle, set back, with a lip above and below.
        const [k0, y0] = girth(z), [k1, y1] = girth(z + dz), up = HALF[2]!, lo = HALF[3]!, X = (kk: number, d: number) => s * (up[0] * kk - d), at = (y: number, kk: number, yy: number) => y * kk + yy;
        const c = [[X(k0, 34), at(up[1], k0, y0) - 7, z], [X(k1, 34), at(up[1], k1, y1) - 7, z + dz], [X(k1, 34), at(lo[1], k1, y1) + 7, z + dz], [X(k0, 34), at(lo[1], k0, y0) + 7, z]] as [V3, V3, V3, V3];
        if (!gap([X(1, 0), (c[0][1] + c[2][1]) / 2, mid], s)) { k.mat(IRON2, S.belt, 1); quad(k, ...c, [s, 0, 0]); }
        k.mat(IRON2, S.works, 2);
        for (const [e, d] of [[0, -1], [1, 1]] as const) { const Y = e ? lo : up, i0: V3 = e ? c[3] : c[0], i1: V3 = e ? c[2] : c[1], o0: V3 = [X(k0, 0), at(Y[1], k0, y0), z], o1: V3 = [X(k1, 0), at(Y[1], k1, y1), z + dz]; if (!gap(mix(o0, o1, 0.5), s)) quad(k, i0, i1, o1, o0, [0, d, 0]); }
      }
      if (trenchAt(mid)) {
        // The trench: a floor full of pipes and walls full of windows.
        const y = (q: number) => { const [a, b] = girth(q); return 330 * a + b; };
        for (const s of [-1, 1]) { k.mat(IRON2, S.rooms, 5 + s); quad(k, [s * TRENCH.x, TRENCH.floor, z], [s * TRENCH.x, TRENCH.floor, z + dz], [s * TRENCH.x, y(z + dz) + 5, z + dz], [s * TRENCH.x, y(z) + 5, z], [-s, 0, 0]); }
        k.mat(DARK, S.works, 1); quad(k, [-TRENCH.x, TRENCH.floor, z], [TRENCH.x, TRENCH.floor, z], [TRENCH.x, TRENCH.floor, z + dz], [-TRENCH.x, TRENCH.floor, z + dz], [0, 1, 0]);
        k.mat(IRON2, S.works, 4); for (const x of [-74, -20, 18, 72]) k.box(x, TRENCH.floor, mid, 9, 8 + (x & 3), dz + 1);
      }
      this.split(k, from, mid); if (Math.round(z / dz) % 6 === 0) yield;
    }
    const from = k.nv; k.mat(IRON2, S.works, 2);
    for (const z of [TRENCH.z0, TRENCH.z1]) { const [a, b] = girth(z), n: V3 = [0, 0, z < 0 ? 1 : -1]; quad(k, [-TRENCH.x, TRENCH.floor, z], [TRENCH.x, TRENCH.floor, z], [TRENCH.x, 330 * a + b, z], [-TRENCH.x, 330 * a + b, z], n); }
    this.split(k, from, 1);
    const f2 = k.nv; k.mat(IRON2, S.works, 2); { const z = TRENCH.z0, [a, b] = girth(z); quad(k, [-TRENCH.x, TRENCH.floor, z], [TRENCH.x, TRENCH.floor, z], [TRENCH.x, 330 * a + b, z], [-TRENCH.x, 330 * a + b, z], [0, 0, 1]); } this.split(k, f2, TRENCH.z0);
  }

  /** Armour, a plate at a time, with a good many gone. */
  private *plates() {
    const r = this.r;
    for (const s of [-1, 1]) for (let i = 0; i < STRAKES.length; i++) {
      const rows = STRAKES[i]!.n, n = facing(s, i);
      for (let j = 0; j < rows; j++) for (let z = BOW + 4; z < STERN - 20;) {
        const l = Math.min(75 * r.weighted([[1, 3], [2, 3], [3, 2], [4, i > 2 ? 2 : 0.6]] as const) / this.lean, STERN - z), z1 = z + l - 2, mid = (z + z1) / 2, g = ruin(mid, s, i), ghost = haunted(mid, s, i), p0 = skin(mid, s, i, (j + 0.5) / rows, 0);
        const cuts = z < TRENCH.z0 && z1 > TRENCH.z0 || z < TRENCH.z1 && z1 > TRENCH.z1 || z < BREAK && z1 > BREAK + 40; z += l;
        if (gap(p0, s) || cuts && i === 0 || BAYS.some((b) => b.s === s && Math.abs(mid - b.z) < BAY.hz + 40 && Math.abs(p0[1] - b.y) < BAY.hy + 20)) continue;
        const lost = r.next() < g; if (lost && !ghost) continue;
        const k = lost ? this.phantom : this.main, from = k.nv, t0 = j / rows + 0.007, t1 = (j + 1) / rows - 0.007, h = r.weighted([[4, 7], [7, 3], [13, 1], [21, 0.5]] as const), burnt = r.chance(0.02 + g * 0.6), tone = r.range(0.93, 1.06) * (burnt ? 0.42 : 1), col: Rgb = r.chance(0.025) ? RUST : r.chance(0.02) ? BONE : IRON;
        k.mat([col[0] * tone, col[1] * tone, col[2] * tone], S.armour, r.next() * 97); const lo = g > 0.3 && r.chance(0.4) ? r.range(-14, 0) : 0;
        slab(k, skin(z - l, s, i, t0, -6 + lo), skin(z1, s, i, t0, -6), skin(z1, s, i, t1, -6), skin(z - l, s, i, t1, -6 + lo), n, 6 + h, 5); this.split(k, from, mid);
        if (!lost && r.next() < 0.5 * this.lean && l > 60) this.bolted(z - l, z1, s, i, t0, t1, h, n);
      }
      yield;
    }
    // Where there is no trench the deck closes over.
    for (let z = BOW; z < STERN - 1;) {
      if (z >= TRENCH.z0 && z < TRENCH.z1) { z = TRENCH.z1; continue; }
      const l = Math.min(r.range(90, 160), (z < 0 ? TRENCH.z0 : STERN) - z), z1 = z + l - 3, k = this.main, from = k.nv, [a, b] = girth(z), [c, d] = girth(z1), x = 34; k.mat(IRON2, S.armour, r.next() * 90);
      quad(k, [-x, 330 * a + b + 9, z], [x, 330 * a + b + 9, z], [x, 330 * c + d + 9, z1], [-x, 330 * c + d + 9, z1], [0, 1, 0]); this.split(k, from, z + l / 2); z += l;
    }
  }
  /** Hatches, lockers, pipes: the third size of thing. */
  private bolted(z0: number, z1: number, s: number, i: number, t0: number, t1: number, h: number, n: V3) {
    const k = this.fine, r = this.r, from = k.nv, w = add([0, 0, 0], cross(n, [0, 0, 1])); let m = r.int(1, 5);
    while (m--) {
      const l = r.range(5, 26), b = r.range(4, 12), up = r.range(2, 9), z = r.range(z0 + 16, z1 - 16), c = skin(z, s, i, t0 + (t1 - t0) * r.range(0.25, 0.75), h); k.mat(r.chance(0.12) ? BRASS : r.chance(0.5) ? IRON2 : IRON, r.chance(0.3) ? S.works : S.armour, r.next() * 50);
      const q = (u: number, v: number, o: number): V3 => add(add([c[0], c[1], c[2] + u * l], w, v * b), n, o); const A = q(-1, -1, 0), B = q(1, -1, 0), C = q(1, 1, 0), D = q(-1, 1, 0); slab(k, A, B, C, D, n, up, 0.6);
    }
    this.split(k, from, (z0 + z1) / 2);
  }

  private *works() {
    const k = this.main, r = this.r;
    for (const [i, b] of TOWERS.entries()) {
      const from = k.nv, big = i < 7; k.mat(big ? IRON : r.chance(0.2) ? BONE : IRON2, S.rooms, 11 + i); crate(k, b, big ? 14 : 5);
      if (b.hx > 20 && !big) { k.mat(IRON2, S.armour, i); k.box(b.x, b.y + b.hy, b.z, b.hx * 1.2, r.range(4, 14), b.hz * 1.3, 2); if (r.chance(0.35)) { const f = this.fine, g = f.nv; f.mat(IRON2, S.works, 1); f.rod([b.x, b.y + b.hy, b.z], [b.x, b.y + b.hy + r.range(30, 90), b.z], 1.6, 5, 0.6); this.split(f, g, b.z); this.edge.push([b.x, b.y + b.hy + 92, b.z]); } }
      this.split(k, from, b.z); if (i % 16 === 0) yield;
    }
    // Ledges round the citadel, one to every few decks, and what is left of its top.
    { const from = k.nv; for (const i of [0, 1, 2]) { const b = TOWERS[i]!; k.mat(IRON2, S.armour, 7); for (let y = b.y - b.hy + 34; y < b.y + b.hy; y += 38) k.box(b.x, y, b.z, b.hx * 2 + 13, 4, b.hz * 2 + 13); } for (let i = 0; i < 26; i++) { k.mat(r.chance(0.3) ? RUST : IRON2, S.works, i); const x = r.range(-80, 80), z = 3470 + r.range(-160, 160), h = r.range(14, 74); k.box(x, 716, z, r.range(4, 26), h, r.range(4, 26)); } this.split(k, from, 3500); }
    { const p = this.phantom, from = p.nv; for (const [i, b] of SPIRE.entries()) { p.mat(IRON, S.rooms, i); crate(p, b, 6); } this.split(p, from, 3500); }
    // The broadside: a gun every seventy metres, both sides.
    const f = this.fine; for (const s of [-1, 1]) for (let z = -4000; z < 4200; z += 68) { const [a, y0] = girth(z); if (gap([430 * s, 5, z], s) || r.chance(0.12)) continue; const g = f.nv, x = s * (430 * a - 30), y = 5 * a + y0; f.mat(IRON2, S.works, 1); f.box(x, y - 8, z, 18, 16, 20, 2); f.rod([x, y, z], [x + s * (r.chance(0.15) ? 18 : 46), y + (r.chance(0.2) ? -9 : 0), z], 3.4, 7, 2.7, true); this.split(f, g, z); }
    yield;
    for (const s of [-1, 1]) for (let z = -4400; z < 4400; z += 210) { const a = skin(z, s, 1, 1, 6), b = skin(z, s, 2, 0, 6), c = skin(z, s, 3, 1, 8); this.edge.push(a, b); if (Math.round(z / 210) % 2) this.edge.push(c, skin(z, s, 0, 1, 10)); }
    // Bridges over the trench.
    for (const b of BRIDGES) { const g = k.nv; k.mat(IRON2, S.works, 3); crate(k, b, 2); k.mat([0.02, 0.02, 0.02], S.hazard, 1); k.box(0, b.y - b.hy + 4, b.z - b.hz - 0.6, 168, 6, 1); k.box(0, b.y - b.hy + 4, b.z + b.hz + 0.6, 168, 6, 1); this.split(k, g, b.z); }
    // Bays to send things out of: lit once, and lit again.
    for (const b of BAYS) { const g = k.nv, x1 = b.s * 400, x0 = b.s * (430 - BAY.deep); k.mat(IRON2, S.wall, 4); quad(k, [x0, b.y - BAY.hy, b.z - BAY.hz], [x0, b.y - BAY.hy, b.z + BAY.hz], [x0, b.y + BAY.hy, b.z + BAY.hz], [x0, b.y + BAY.hy, b.z - BAY.hz], [b.s, 0, 0]);
      for (const e of [-1, 1]) { quad(k, [x0, b.y + e * BAY.hy, b.z - BAY.hz], [x0, b.y + e * BAY.hy, b.z + BAY.hz], [x1 + b.s * 22, b.y + e * BAY.hy, b.z + BAY.hz], [x1 + b.s * 22, b.y + e * BAY.hy, b.z - BAY.hz], [0, -e, 0]); quad(k, [x0, b.y - BAY.hy, b.z + e * BAY.hz], [x0, b.y + BAY.hy, b.z + e * BAY.hz], [x1 + b.s * 22, b.y + BAY.hy, b.z + e * BAY.hz], [x1 + b.s * 22, b.y - BAY.hy, b.z + e * BAY.hz], [0, 0, -e]); }
      k.mat(BONE, S.armour, 9); for (const e of [-1, 1]) { k.box(b.s * 422, b.y + e * (BAY.hy + 8) - 8, b.z, 30, 16, BAY.hz * 2 + 40, 3); k.box(b.s * 422, b.y - BAY.hy, b.z + e * (BAY.hz + 9), 30, BAY.hy * 2, 18, 3); }
      k.glow(GREEN, 7, S.lamp); for (let i = -3; i <= 3; i++) for (const e of [-1, 1]) k.box(b.s * 380, b.y + e * (BAY.hy - 2) - 1, b.z + i * 28, 60, 2, 2.4); this.split(k, g, b.z); }
    yield;
  }

  /** Bow and stern. */
  private *ends() {
    const k = this.main; let from = k.nv;
    const ring = (z: number) => { const [a, b] = girth(z), h = HALF.map(([x, y]) => [x * a, y * a + b] as [number, number]); return [...h, ...h.slice(1, -1).reverse().map(([x, y]) => [-x, y] as [number, number])]; };
    // A blunt nose with a hole in it a small moon could be put out with.
    { const o = ring(BOW), n = o.length, cap = (a: number, r: number): V3 => [Math.sin(a) * r, BORE.y + Math.cos(a) * r, BOW]; k.mat(IRON, S.armour, 5); for (let i = 0; i < n; i++) { const p = o[i]!, q = o[(i + 1) % n]!, a0 = Math.atan2(p[0], p[1] - BORE.y); let a1 = Math.atan2(q[0], q[1] - BORE.y); if (a1 < a0 - 1e-4) a1 += TAU; const m = 5; for (let j = 0; j < m; j++) { const t0 = j / m, t1 = (j + 1) / m; quad(k, [p[0] + (q[0] - p[0]) * t0, p[1] + (q[1] - p[1]) * t0, BOW], [p[0] + (q[0] - p[0]) * t1, p[1] + (q[1] - p[1]) * t1, BOW], cap(a0 + (a1 - a0) * t1, 100), cap(a0 + (a1 - a0) * t0, 100), [0, 0, -1]); } } }
    const lathe = (z: number, dir: number, prof: Prof[], n: number, x = 0, y: number = BORE.y) => k.at(x, y, z, () => k.lathe(prof, n), 0, (dir * Math.PI) / 2);
    k.mat(BRASS, S.armour, 2); lathe(BOW + 30, -1, [[95, -40], [95, 120], [104, 126], [128, 118], [136, 92], [132, 10], [160, 0], [160, -30]], 40);
    k.glow(GREEN, 6, S.lamp); lathe(BOW - 60, -1, [[95.5, 0], [97, 1.5], [94, 3]], 40);
    this.mark(k, from, P.fore); from = k.nv; yield;
    { const o = ring(STERN); k.mat(DARK, S.frame, 3); for (let i = 0; i < o.length; i++) { const p = o[i]!, q = o[(i + 1) % o.length]!; quad(k, [0, 20, STERN], [p[0], p[1], STERN], [q[0], q[1], STERN], [0, 20, STERN], [0, 0, 1]); } }
    for (const [x, y, r] of [[0, -110, 118], [-165, 60, 84], [165, 60, 84], [0, 150, 66]] as const) { k.mat(IRON2, S.armour, r); lathe(STERN - 70, 1, [[r * 0.7, 0], [r * 0.78, 60], [r, 150], [r * 1.06, 235], [r * 0.99, 240], [r * 0.9, 150], [r * 0.62, 72], [r * 0.3, 66], [0, 66]], 28, x, y); k.mat(DARK, S.works, 2); for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU, c = Math.cos(a), s = Math.sin(a); k.bar([x + c * r * 0.95, y + s * r * 0.95, STERN - 60], [x + c * r * 1.08, y + s * r * 1.08, STERN + 150], 6, 10); } }
    this.mark(k, from, P.aft); yield;
  }

  /** Whatever moves by itself, each made round its own middle. */
  private parts() {
    const put = (k: Kit, part: number, make: () => void) => { const from = k.nv; make(); this.mark(k, from, part); };
    TURRETS.forEach((t, i) => {
      const k = t.ghost ? this.phantom : this.main;
      put(k, P.yaw + i, () => { k.mat(IRON2, S.works, 3).lathe([[62, -30], [62, 6], [54, 14]], 28); k.mat(IRON, S.armour, i + 20); k.box(0, 10, 8, 104, 36, 96, 12); k.box(0, 14, -44, 84, 26, 30, 10); k.mat(IRON2, S.rooms, i); k.box(0, 44, 26, 52, 13, 40, 4); k.mat(BRASS, S.works, 1); for (const s of [-1, 1]) { k.box(s * 57, 16, 6, 12, 20, 62, 3); k.rod([s * 40, 46, 40], [s * 40, 84, 44], 1.4, 5); } k.glow(GREEN, 9, S.lamp); k.box(0, 50, 4.6, 34, 4, 2); });
      put(k, P.gun + i, () => { for (const x of [-26, 0, 26]) { k.mat(IRON2, S.armour, 4); k.rod([x, 0, 30], [x, 0, -40], 9.5, 12, 8.5, true); k.rod([x, 0, -40], [x, 0, -150], 6.6, 12, 5.2); k.mat(BRASS, S.works, 1); k.rod([x, 0, -146], [x, 0, -166], 7.6, 12, 7.6, true); k.rod([x, 0, -78], [x, 0, -86], 8, 12, 8, true); } });
    });
    const k = this.main;
    for (let i = 0; i < 8; i++) put(k, P.pylon + i, () => { k.mat(IRON2, S.works, 2).lathe([[17, 0], [15, 7], [8, 12], [6, 58], [10, 66]], 12); k.mat(BRASS, S.armour, 1); for (const y of [20, 32, 44]) k.lathe([[7, y], [12, y + 2], [12, y + 5], [7, y + 7]], 14); k.glow(GREEN, 5, S.lamp); k.ball(0, 76, 0, 11, 22); k.mat(BRASS, S.works, 1); for (let j = 0; j < 4; j++) { const a = (j / 4) * TAU; k.bar([Math.cos(a) * 10, 62, Math.sin(a) * 10], [Math.cos(a) * 15, 92, Math.sin(a) * 15], 2, 3); } });
    // The ship's bell, as tall as a house, in its frame on the stump of the bridge. It hangs from its own middle, and swings.
    { const from = k.nv, { x, y, z } = BELL; k.mat(IRON2, S.works, 2); for (const s of [-1, 1]) { k.bar([x + s * 30, y - 132, z - 16], [x + s * 25, y + 4, z], 6, 6); k.bar([x + s * 30, y - 132, z + 16], [x + s * 25, y + 4, z], 6, 6); } k.mat(IRON, S.works, 1); k.box(x, y, z, 64, 7, 9, 1.5); this.mark(k, from, P.aft); }
    put(k, P.bell, () => { const at = k.nv * 2; k.mat([0.7, 0.47, 0.18], S.floor, 1); k.lathe([[0, -3], [5, -3], [5, -8], [11, -10], [13.5, -16], [15, -30], [18, -40], [24, -48], [24, -51], [21, -51]], 28); k.lathe([[21, -51], [14, -38], [12, -16], [0, -12]], 28); /* Cast in one piece: no plates. */ for (let i = at; i < k.nv * 2; i++) k.uv[i] = 7.1; k.mat(BRASS, S.works, 1); k.rod([0, -12, 0], [0, -48, 0], 1.6, 8); k.ball(0, -50, 0, 5, 12); });
    const n = this.inner;
    for (let i = 0; i < 8; i++) { const flat = Math.floor(i / 2) % 2 === 1, side = i % 2 ? 1 : -1; put(n, P.leaf + i + INSIDE, () => { n.mat(IRON, S.wall, i); if (flat) n.box(0, -46, 0, 178, 92, 18, 3); else n.box(0, -90, 0, 92, 180, 18, 3); n.mat([0.02, 0.02, 0.02], S.hazard, 2); if (flat) n.box(0, side > 0 ? -46 : 38, 0, 176, 8, 19.4); else n.box(side > 0 ? -42 : 42, -89, 0, 8, 178, 19.4); }); }
    for (const s of [0, 1]) put(k, P.cap + s, () => { k.mat(IRON2, S.armour, 3); k.lathe([[0, -14], [97, -14], [97, 14], [0, 14]], 24, { flat: true, a0: s * Math.PI, a1: (s + 1) * Math.PI }); k.mat(IRON, S.works, 1); k.box(s ? 0 : 0, 14, s ? -40 : 40, 150, 10, 12, 2); });
    put(n, P.block + INSIDE, () => { n.mat(IRON2, S.wall, 5); n.lathe([[0, -20], [97, -20], [97, 20], [0, 20]], 24); n.mat(BRASS, S.works, 1); n.lathe([[40, 20], [40, 32], [62, 32], [62, 20]], 24); for (let i = 0; i < 6; i++) n.at(0, 0, 0, () => n.box(72, 18, 0, 34, 14, 16, 2), (i / 6) * TAU); });
    for (let i = 0; i < 3; i++) put(n, P.ring + i + INSIDE, () => { const R = 140 + i * 22, w = 13 - i * 2; n.mat(i === 1 ? BRASS : IRON2, S.works, i); for (let j = 0; j < 3; j++) n.lathe([[R, -w], [R + 9, -w], [R + 9, w], [R, w], [R, -w]], 14, { a0: (j / 3) * TAU, a1: (j / 3) * TAU + 1.55, crease: 0.2 }); n.glow(GREEN, 5, S.lamp); for (let j = 0; j < 9; j++) n.at(0, 0, 0, () => n.box(R + 4, w, 0, 3, 2, 14), (j / 9) * TAU + 0.15); });
    for (let i = 0; i < 4; i++) put(n, P.clamp + i + INSIDE, () => { n.mat(IRON, S.wall, i); n.box(0, -26, -24, 62, 52, 74, 8); n.mat(BRASS, S.works, 1); n.rod([0, 0, 12], [0, 0, 74], 15, 12, 9, true); n.mat(IRON2, S.works, 1); for (const s of [-1, 1]) n.rod([s * 20, 14, -60], [s * 20, 14, 26], 5, 8); n.glow(WARM, 12, S.lamp); for (const s of [-1, 1]) n.box(s * 32, -8, -20, 2, 5, 40); });
  }

  /** The edge of the hole in her side, and what her middle looks like broken across. */
  private *wound() {
    const k = this.main, r = this.r; let from = k.nv;
    for (let i = 0; i < 64; i++) { const a = r.range(0, TAU), l = r.range(24, 92), p: V3 = [r.range(392, 430), BREACH.y + Math.sin(a) * (BREACH.ry + 14), BREACH.z + Math.cos(a) * (BREACH.rz + 18)], q: V3 = [p[0] + r.range(-10, 62), p[1] - Math.sin(a) * l * r.range(-0.4, 0.5), p[2] - Math.cos(a) * l * r.range(-0.4, 0.5)]; k.mat(r.chance(0.5) ? RUST : DARK, S.works, i); k.bar(p, q, r.range(3, 22), r.range(2, 6)); }
    for (let y = BREACH.y - BREACH.ry + 8; y < BREACH.y + BREACH.ry; y += 27) for (const s of [-1, 1]) { const w = Math.sqrt(Math.max(0, 1 - ((y - BREACH.y) / (BREACH.ry + 24)) ** 2)) * (BREACH.rz + 24); k.mat(IRON2, S.floor, 1); k.box(356, y, BREACH.z + s * (w + 16), 118, 3.4, 90 * r.range(0.7, 1.25)); }
    this.mark(k, from, P.fore); yield;
    for (const s of [-1, 1]) {
      from = k.nv; const holes = [[0, BORE.y, BORE.r + 12], [...wayAt(BREAK), 98]] as const, clear = (x: number, y: number) => holes.every(([a, b, c]) => Math.hypot(x - a!, y - b!) > c!);
      for (let y = -440; y < 330; y += 35) for (let x = -400; x < 400; x += 57) {
        const c = x + 28; if (outline(c, y, BREAK) > -22 || !clear(c, y + 10) || (Math.abs(c) < 100 && y > 150)) continue;
        const d = r.range(16, 150); k.mat(r.chance(0.2) ? RUST : IRON2, S.floor, r.next() * 9); k.box(c, y, BREAK + s * (170 - d / 2), 57, 3.6, d);
        if (r.chance(0.34)) { k.mat(IRON2, S.rooms, y + x); const q = r.range(0, 110); k.box(x, y + 3, BREAK + s * (170 - (150 - q) / 2), 3, 32, 150 - q); }
        k.mat(DARK, S.rooms, y * 3 + x); quad(k, [x, y, BREAK + s * 168], [x + 57, y, BREAK + s * 168], [x + 57, y + 35, BREAK + s * 168], [x, y + 35, BREAK + s * 168], [0, 0, -s]);
      }
      this.mark(k, from, s < 0 ? P.fore : P.aft); yield;
    }
  }

  // ------------------------------------------------------------ inside

  private lamp(p: V3, c: Rgb, reach: number, size: V3, power = 14) { this.inner.glow(c, power, S.lamp); this.inner.box(p[0], p[1] - size[1] / 2, p[2], ...size); this.lamps.push({ p, c, reach }); }
  /** A passage: rings of wall along a line, facing in. */
  private *tube(pts: readonly (readonly number[])[], step: number, n: number, o: { rough: number; rib: number; col: Rgb; kind: number; skip?: (p: V3) => boolean }) {
    const k = this.inner, r = this.r, stations: { c: V3; r: number }[] = [];
    for (let i = 0; i < pts.length - 1; i++) { const a = pts[i]!, b = pts[i + 1]!, l = Math.hypot(b[0]! - a[0]!, b[1]! - a[1]!, b[2]! - a[2]!), m = Math.max(1, Math.round(l / step)); for (let j = i ? 1 : 0; j <= m; j++) { const t = j / m; stations.push({ c: mix(a as unknown as V3, b as unknown as V3, t), r: a[3]! + (b[3]! - a[3]!) * t }); } }
    const rings = stations.map((s, i) => { const p = stations[Math.max(0, i - 1)]!.c, q = stations[Math.min(stations.length - 1, i + 1)]!.c, d = unit(sub(q, p)), x = unit(cross([0, 1, 0], d)), y = cross(d, x); return { d, at: Array.from({ length: n }, (_, j) => { const a = ((j + 0.5) / n) * TAU, h = s.r * (1 + r.range(0, o.rough)) + 5; return add(add(s.c, x, Math.cos(a) * h), y, Math.sin(a) * h); }), rib: Array.from({ length: n }, (_, j) => { const a = ((j + 0.5) / n) * TAU; return [add(add(s.c, x, Math.cos(a) * (s.r + 10)), y, Math.sin(a) * (s.r + 10)), add(add(s.c, x, Math.cos(a) * (s.r - 3)), y, Math.sin(a) * (s.r - 3))] as const; }), c: s.c }; });
    for (let i = 0; i < rings.length - 1; i++) {
      const A = rings[i]!, B = rings[i + 1]!, from = k.nv, c = mix(A.c, B.c, 0.5);
      for (let j = 0; j < n; j++) { const e = (j + 1) % n, m = mix(mix(A.at[j]!, A.at[e]!, 0.5), mix(B.at[j]!, B.at[e]!, 0.5), 0.5); if (o.skip?.(m) || r.chance(o.rough * 0.25)) continue; const t = r.range(0.75, 1.15); k.mat([o.col[0] * t, o.col[1] * t, o.col[2] * t], o.kind, j + i * 0.37); quad(k, A.at[j]!, A.at[e]!, B.at[e]!, B.at[j]!, sub(c, m)); }
      if (i % o.rib === 0) { k.mat(IRON2, S.works, i); for (let j = 0; j < n; j++) { const e = (j + 1) % n, w = 5, [a0, a1] = A.rib[j]!, [b0, b1] = A.rib[e]!; if (o.skip?.(a1) || r.chance(o.rough * 0.4)) continue; const f = add(a1, A.d, w), g = add(b1, A.d, w), h = add(a1, A.d, -w), q = add(b1, A.d, -w); quad(k, f, g, q, h, sub(A.c, a1)); quad(k, f, g, add(b0, A.d, w), add(a0, A.d, w), A.d); quad(k, h, q, add(b0, A.d, -w), add(a0, A.d, -w), [-A.d[0], -A.d[1], -A.d[2]]); } }
      this.split(k, from, c[2], true); if (i % 14 === 0) yield;
    }
  }
  private *way() {
    const k = this.inner, r = this.r; yield* this.tube([[392, -80, -866, 116], ...WAY.slice(1)], 34, 12, { rough: 0.16, rib: 2, col: IRON2, kind: S.wall });
    let from = k.nv; const seal = (z: number) => { this.split(k, from, z, true); from = k.nv; };
    for (const b of FALLEN) { k.mat(IRON2, S.floor, b.z); const wide = b.hx > b.hy; k.at(b.x, b.y, b.z, () => k.box(0, -b.hy, 0, b.hx * 2, b.hy * 2, b.hz * 2, 2), 0, wide ? 0.04 : 0, wide ? 0.03 : 0); k.mat([0.02, 0.02, 0.02], S.hazard, 1); const [cx, cy] = wayAt(b.z), dx = Math.sign(Math.round((cx - b.x) / 8)), dy = Math.sign(Math.round((cy - b.y) / 8)); if (wide) k.box(b.x, b.y + dy * (b.hy - 2) - 2, b.z - b.hz - 0.8, b.hx * 1.8, 4, 1.2); else k.box(b.x + dx * (b.hx - 2), b.y - b.hy * 0.9, b.z - b.hz - 0.8, 4, b.hy * 1.8, 1.2);
      for (let i = 0; i < 7; i++) { k.mat(r.chance(0.4) ? RUST : DARK, S.works, i); const p: V3 = [b.x + r.range(-0.9, 0.9) * b.hx, b.y + r.range(-0.9, 0.9) * b.hy, b.z + r.range(-1, 1) * b.hz]; k.bar(p, add(p, [r.range(-20, 20), r.range(-20, 20), r.range(-34, 34)]), 2, 3); } seal(b.z); }
    for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU + 0.3; this.lamp([372, BREACH.y + Math.sin(a) * 104, BREACH.z + 16 + Math.cos(a) * 120], i % 3 ? GREEN : WARM, 120, [3, 3, 14], 10); }
    // Loose ends hanging into the way: too thin to matter, thick enough to duck.
    for (let z = -760; z < 1700; z += 30) { const [x, y] = wayAt(z), a = r.range(0, TAU), c = Math.cos(a), s = Math.sin(a), R = 84; k.mat(r.pick([RUST, DARK, IRON2, BRASS]), S.works, z); k.bar([x + c * R, y + s * R, z], [x + c * (R - r.range(6, 26)) + r.range(-12, 12), y + s * (R - r.range(6, 26)), z + r.range(-24, 24)], r.range(1.2, 5), 3);
      if (Math.round(z / 30) % 4 === 0) this.lamp([x + c * -78, y + s * -78, z], r.chance(0.2) ? WARM : GREEN, 120, [5, 5, 12]); seal(z); }
    for (const [i, z] of [850, 1080, 1310, 1540].entries()) { k.mat(IRON, S.works, i); for (const e of [-1, 1]) for (const s of [-1, 1]) { k.box(s * 88, -290, z + e * 17, 14, 180, 12, 2); k.box(0, e * 90 - 207, z + s * 17, 180, 14, 12, 2); } for (const s of [-1, 1]) this.lamp([s * 66, -136, z - 26], WARM, 130, [12, 6, 3], 18); seal(z); }
    yield;
  }

  private *hall() {
    const k = this.inner, r = this.r, { x: X, y0, y1, z0, z1 } = HALL, h = y1 - y0; let from = k.nv; const seal = () => { this.mark(k, from, P.aft + INSIDE); from = k.nv; };
    // Long walls with galleries, a floor, and a vault.
    for (const s of [-1, 1]) { for (let i = 0; i < 6; i++) { const y = y0 + (i / 6) * h, back = i % 2 ? 0 : 13; k.mat(i % 2 ? STONE : IRON2, i % 2 ? S.wall : S.rooms, i + s); for (let z = z0; z < z1; z += 60) quad(k, [s * (X + back), y, z], [s * (X + back), y, z + 60], [s * (X + back), y + h / 6, z + 60], [s * (X + back), y + h / 6, z], [-s, 0, 0]); if (!(i % 2)) { k.mat(BRASS, S.works, 1); k.box(s * (X + 6), y, (z0 + z1) / 2, 14, 2.6, z1 - z0); k.box(s * (X + 6), y + h / 6 - 2.6, (z0 + z1) / 2, 14, 2.6, z1 - z0); k.box(s * X, y + 6, (z0 + z1) / 2, 0.8, 0.8, z1 - z0); } seal(); } yield; }
    k.mat(STONE, S.floor, 1); k.sheet([-X - 13, y0, z1], [X * 2 + 26, 0, 0], [0, 0, z0 - z1], 40); k.mat(IRON2, S.wall, 2); k.sheet([-X - 13, y1, z0], [X * 2 + 26, 0, 0], [0, 0, z1 - z0], 60); seal();
    for (const c of COLUMNS) { k.mat(STONE, S.wall, c.z); k.at(c.x, y0, c.z, () => k.lathe([[26, 0], [26, 10], [18, 18], [14.5, 40], [14.5, h - 70], [20, h - 50], [34, h - 22], [52, h]], 14)); k.mat(BRASS, S.works, 1); for (const y of [60, 150, 230]) k.at(c.x, y0 + y, c.z, () => k.lathe([[14.5, 0], [17.5, 1.5], [17.5, 5], [14.5, 6.5]], 14)); for (const s of [-1, 1]) this.lamp([c.x + s * 19, y0 + 74, c.z], WARM, 150, [4, 10, 4], 20); seal(); }
    // Ribs over the nave.
    for (let z = 1840; z <= 2800; z += 95) { k.mat(IRON2, S.works, z); for (const s of [-1, 1]) for (let i = 0; i < 5; i++) { const f = (q: number): V3 => [s * 122 * Math.cos((q * Math.PI) / 2), y1 - 62 + Math.sin((q * Math.PI) / 2) * 58, z]; k.bar(f(i / 5), f((i + 1) / 5), 7, 10); } seal(); }
    yield;
    // Tables, still laid out, in rows a kilometre long. Nobody has sat down since.
    for (const x of [-178, -72, -36, 0, 36, 72, 178]) for (let z = 1800; z < 2860; z += 46) { if (r.chance(0.13)) continue; k.mat(BRASS, S.works, x); k.at(x, y0, z, () => { k.box(0, 3, 0, 7, 0.9, 34); for (const s of [-1, 1]) { k.box(0, 0, s * 13, 3, 3, 1.2); k.box(s * 6.4, 1.6, 0, 2, 0.6, 32); } }, r.chance(0.1) ? r.range(-0.6, 0.6) : 0); if (r.chance(0.32)) this.crew.push([x + r.range(-3, 3), y0 + 8, z + r.range(-14, 14)]); if (Math.round(z) % 3 === 0) seal(); }
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) for (let z = 1760; z < 2880; z += 34) if (r.chance(0.55)) this.crew.push([s * (X + 2), y0 + (i * 2 / 6) * h + 6, z + r.range(-9, 9)]);
    seal(); this.end(z0, 0, -200, 86, 1); this.end(z1, 0, -188, 94, -1); this.lamp([0, y1 - 40, 1800], GREEN, 260, [30, 4, 30], 7); this.lamp([0, y1 - 40, 2360], GREEN, 300, [30, 4, 30], 7); this.lamp([0, y1 - 40, 2800], GREEN, 260, [30, 4, 30], 7); seal();
    yield* this.tube([[0, -188, 2915, 94], [0, -140, 3110, 92]], 28, 14, { rough: 0.02, rib: 1, col: BRASS, kind: S.wall });
  }
  /** The end wall of the hall, with a round hole in it. */
  private end(z: number, cx: number, cy: number, r: number, face: number) {
    const k = this.inner, x = HALL.x + 13, y0 = HALL.y0, y1 = HALL.y1, on = (a: number): V3 => { const c = Math.cos(a), s = Math.sin(a), t = Math.min(c > 0 ? (x - cx) / c : c < 0 ? (-x - cx) / c : Infinity, s > 0 ? (y1 - cy) / s : s < 0 ? (y0 - cy) / s : Infinity); return [cx + c * t, cy + s * t, z]; };
    const as = [...Array.from({ length: 32 }, (_, i) => (i / 32) * TAU), ...[[x, y1], [-x, y1], [-x, y0], [x, y0]].map(([a, b]) => (Math.atan2(b! - cy, a! - cx) + TAU) % TAU)].sort((a, b) => a - b);
    k.mat(STONE, S.wall, z); as.forEach((a, i) => { const b = i + 1 < as.length ? as[i + 1]! : as[0]! + TAU, p: V3 = [cx + Math.cos(a) * r, cy + Math.sin(a) * r, z], q: V3 = [cx + Math.cos(b) * r, cy + Math.sin(b) * r, z]; if (b - a > 1e-3) quad(k, p, q, on(b), on(a), [0, 0, face]); });
    k.mat(BRASS, S.works, 1); k.at(cx, cy, z, () => k.lathe([[r - 2, -8], [r + 12, -8], [r + 12, 8], [r - 2, 8]], 32), 0, Math.PI / 2);
  }

  private heart() {
    const k = this.inner, from = k.nv, { x, y, z, room: R } = HEART, n = 40, m = 20, mouth = (p: V3) => (Math.hypot(p[0], p[1] + 140) < 98 && p[2] < z - 180) || (Math.hypot(p[0], p[1] - BORE.y) < 101 && p[2] < z - 180), at = (i: number, j: number, q: number = R): V3 => { const a = (i / n) * TAU, b = (j / m) * Math.PI; return [x + Math.sin(b) * Math.cos(a) * q, y + Math.cos(b) * q, z + Math.sin(b) * Math.sin(a) * q]; };
    const face = (a: V3, b: V3, c: V3, d: V3, depth: number, i: number, j: number) => { const w = mix(mix(a, c, 0.5), mix(b, d, 0.5), 0.5); if (depth < 3 && [a, b, c, d].some(mouth)) { if (!mouth(w) || depth < 2) { const ab = mix(a, b, 0.5), bc = mix(b, c, 0.5), cd = mix(c, d, 0.5), da = mix(d, a, 0.5); face(a, ab, w, da, depth + 1, i, j); face(ab, b, bc, w, depth + 1, i, j); face(w, bc, c, cd, depth + 1, i, j); face(da, w, cd, d, depth + 1, i, j); } return; } if (mouth(w)) return; k.mat((i + j) % 5 ? IRON2 : STONE, S.wall, i * 7 + j); quad(k, a, b, c, d, [x - w[0], y - w[1], z - w[2]]); };
    for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) face(at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1), 0, i, j);
    k.mat(BRASS, S.works, 1); for (let i = 0; i < 20; i++) for (let j = 2; j < m - 2; j++) { const p = at(i * 2, j, R - 4), q = at(i * 2, j + 1, R - 4); if (!mouth(p) && !mouth(q)) k.bar(p, q, 7, 11); }
    // Conduits from every side to the middle, and a gallery to have stood on.
    for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + 0.78, d: V3 = [Math.cos(a), 0, Math.sin(a)], p: V3 = add([x, y, z], d, 244), q: V3 = add([x, y, z], d, R); k.mat(IRON, S.works, i); k.rod(p, q, 22, 12, 30); k.mat(BRASS, S.works, 1); for (const t of [0.25, 0.5, 0.75]) { const c = mix(p, q, t); k.rod(c, add(c, d, 8), 32, 12, 32, true); } }
    for (const s of [-1, 1]) { k.mat(IRON2, S.works, 2); k.rod([x, y + s * 178, z], [x, y + s * R, z], 30, 14, 60); }
    k.mat(IRON2, S.floor, 1); k.at(x, y - 120, z, () => k.lathe([[250, 0], [294, 0], [294, 5], [250, 5], [250, 0]], 40, { crease: 0.1, a0: -1.1, a1: 4.24 })); for (let i = 0; i < 16; i++) { const a = -1.0 + (i / 16) * 5.2; this.crew.push([x + Math.cos(a) * 262, y - 110, z + Math.sin(a) * 262]); }
    for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; this.lamp([x + Math.cos(a) * 296, y + 60, z + Math.sin(a) * 296], WARM, 200, [6, 14, 6], 16); }
    this.mark(k, from, P.aft + INSIDE);
  }

  private *barrel() {
    const k = this.inner; yield* this.tube([[0, BORE.y, 3080, BORE.r], [0, BORE.y, BREAK + 1, BORE.r]], 60, 16, { rough: 0, rib: 2, col: IRON2, kind: S.wall }); yield* this.tube([[0, BORE.y, BREAK - 1, BORE.r], [0, BORE.y, BOW - 50, BORE.r]], 60, 16, { rough: 0, rib: 2, col: IRON2, kind: S.wall });
    let from = k.nv;
    for (let z = 2900; z > -4400; z -= 240) { if (Math.abs(z - BREAK) < 30) continue; k.mat(BRASS, S.works, z); k.at(0, BORE.y, z, () => k.lathe([[BORE.r + 2, -16], [BORE.r - 6, -12], [BORE.r - 6, 12], [BORE.r + 2, 16]], 24), 0, Math.PI / 2); k.glow(GREEN, 5, S.lamp); k.at(0, BORE.y, z, () => k.lathe([[BORE.r - 7, -2], [BORE.r - 7, 2]], 24), 0, Math.PI / 2); this.lamps.push({ p: [0, BORE.y, z], c: GREEN, reach: 170 }); this.split(k, from, z, true); from = k.nv; }
    yield;
    for (const b of GATES) { k.mat(IRON, S.wall, b.z); crate(k, b, 3); k.mat([0.02, 0.02, 0.02], S.hazard, 3); const wide = b.hx > b.hy, s = wide ? Math.sign(BORE.y - b.y) : Math.sign(-b.x), e = wide ? b.hy : b.hx; for (const f of [-1, 1]) if (wide) k.box(b.x, b.y + s * (e - 7) - 6, b.z + f * (b.hz + 0.6), 176, 12, 1); else k.box(b.x + s * (e - 7), b.y - 88, b.z + f * (b.hz + 0.6), 12, 176, 1); this.split(k, from, b.z, true); from = k.nv; }
  }

  /** Lamplight, worked out once and kept in the corners of things. */
  private *bake() {
    const k = this.inner, B = 100, near = new Map<number, typeof this.lamps>(); for (const l of this.lamps) for (let b = Math.floor((l.p[2] - l.reach) / B); b <= Math.floor((l.p[2] + l.reach) / B); b++) { const a = near.get(b); if (a) a.push(l); else near.set(b, [l]); }
    for (let from = 0; from < k.nv; from += 9000) {
      for (let i = from; i < Math.min(k.nv, from + 9000); i++) {
        if ((k.nor[i * 4 + 3]! & 63) > 1) continue; const kind = k.col[i * 4 + 3]!; if (kind === S.lamp) continue; const x = k.pos[i * 3]!, y = k.pos[i * 3 + 1]!, z = k.pos[i * 3 + 2]!, nx = k.nor[i * 4]! / 127, ny = k.nor[i * 4 + 1]! / 127, nz = k.nor[i * 4 + 2]! / 127; let r = 0, g = 0, b = 0;
        for (const l of near.get(Math.floor(z / B)) ?? []) { const dx = l.p[0] - x, dy = l.p[1] - y, dz = l.p[2] - z, d = Math.hypot(dx, dy, dz); if (d > l.reach) continue; const f = (1 - d / l.reach) ** 2 * (0.3 + 0.7 * Math.max(0, (nx * dx + ny * dy + nz * dz) / Math.max(d, 1))) / (0.35 + (d * d) / 3600); r += l.c[0] * f; g += l.c[1] * f; b += l.c[2] * f; }
        const e = (v: number) => Math.round(Math.sqrt(Math.min(1, v / 40)) * 255); k.lit[i * 4] = e(r); k.lit[i * 4 + 1] = e(g); k.lit[i * 4 + 2] = e(b);
      }
      yield;
    }
  }
}

/** A warship of two hundred years ago, half a kilometre long, whole or in two halves. His side built them heavy, the other side built them thin. */
export function warship(theirs: boolean, half: -1 | 0 | 1, seed: number): Kit {
  const k = new Kit(), r = new Rng(seed), L = theirs ? 300 : 260, col = theirs ? BONE : IRON, prof: [number, number, number, number][] = theirs ? [[-1, 0.06, 0.1, 0], [-0.7, 0.13, 0.2, 0], [-0.2, 0.2, 0.3, 0.02], [0.25, 0.26, 0.24, 0], [0.62, 0.2, 0.34, 0.03], [1, 0.12, 0.2, 0.05]] : [[-1, 0.13, 0.12, 0.02], [-0.8, 0.2, 0.17, 0.01], [-0.3, 0.27, 0.24, 0], [0.3, 0.28, 0.25, 0], [0.8, 0.24, 0.24, 0], [1, 0.17, 0.2, 0.02]];
  const at = (t: number) => { let i = 0; while (i < prof.length - 2 && t > prof[i + 1]![0]) i++; const a = prof[i]!, b = prof[i + 1]!, u = (t - a[0]) / (b[0] - a[0]); return [1, 2, 3].map((j) => (a[j]! + (b[j]! - a[j]!) * u) * L) as [number, number, number]; };
  const shape = theirs ? [[0, 1], [0.7, 0.6], [1, 0.05], [0.6, -0.55], [0, -1]] : [[0, 1], [0.6, 1], [1, 0.35], [1, -0.2], [0.55, -1], [0, -1]], p = (t: number, s: number, i: number, u: number, h: number): V3 => { const [w, q, y] = at(t), a = shape[i]!, b = shape[i + 1]!; return [s * (a[0]! + (b[0]! - a[0]!) * u) * (w + h), y + (a[1]! + (b[1]! - a[1]!) * u) * (q + h), t * L]; };
  const t0 = half > 0 ? 0.02 : -1, t1 = half < 0 ? -0.02 : 1, cut = (t: number) => (half < 0 ? t1 - t : half > 0 ? t - t0 : 9);
  for (const s of [-1, 1]) for (let i = 0; i < shape.length - 1; i++) for (let t = t0; t < t1 - 0.01;) {
    const l = Math.min(r.range(0.1, 0.24), t1 - t), e = t + l, near = cut(t + l / 2); t = e; const m = p(e - l / 2, s, i, 0.5, 0), n = unit(sub(m, [0, at(e - l / 2)[2], m[2]])), a = r.range(0.75, 1.15) * (near < 0.25 ? 0.5 : 1);
    k.mat(DARK, S.frame, i); quad(k, p(e - l, s, i, 0, -7), p(e, s, i, 0, -7), p(e, s, i, 1, -7), p(e - l, s, i, 1, -7), n);
    if (r.next() < (half ? 0.17 + Math.max(0, 0.3 - near) * 1.8 : 0)) continue; k.mat([col[0] * a, col[1] * a, col[2] * a], S.armour, r.next() * 90); slab(k, p(e - l, s, i, 0.02, -3), p(e - 0.006, s, i, 0.02, -3), p(e - 0.006, s, i, 0.98, -3), p(e - l, s, i, 0.98, -3), n, r.range(4, 11), 2);
  }
  const top = (t: number) => { const q = at(t); return q[1] + q[2]; }, deck = (t: number) => t > t0 + 0.05 && t < t1 - 0.05;
  for (const [t, w, h, l] of theirs ? [[0.5, 24, 60, 90], [0.52, 14, 100, 34], [0.1, 18, 22, 60]] : [[0.35, 46, 36, 120], [0.4, 32, 78, 70], [0.42, 58, 9, 24], [0.02, 30, 18, 60]]) if (deck(t!)) { k.mat(col, S.rooms, t! * 9); k.box(0, top(t!) - 6, t! * L, w!, h! + 6, l!, 3); }
  for (const t of theirs ? [-0.5, -0.15] : [-0.72, -0.45, -0.2, 0.7]) if (deck(t)) { k.mat(IRON2, S.works, t * 9); const y = top(t) + 8; k.box(0, y - 14, t * L, 32, 24, 36, 5); for (const x of [-8, 8]) k.rod([x, y, t * L - 12], [x, y + r.range(-3, 12), t * L - 64], 2.6, 7, 2.1, true); }
  if (half >= 0) for (const s of [-1, 1]) { k.mat(DARK, S.works, 2); k.at(s * L * 0.07, at(0.95)[2], L - 4, () => k.lathe([[14, 0], [20, 26], [18, 26], [9, 4], [0, 4]], 14), 0, Math.PI / 2); }
  // Decks and ribs hanging out of the broken end.
  if (half) { const e = half < 0 ? t1 : t0, [w, h, y] = at(e); for (let j = -h + 8; j < h - 5; j += 13) for (let x = -w; x < w; x += 22) if (r.chance(0.7) && Math.abs(x) / w + Math.abs(j) / h < 1.25) { k.mat(r.chance(0.4) ? RUST : IRON2, S.floor, j); const d = r.range(10, 62); k.box(x + 11, y + j, e * L + half * (30 - d / 2), 22, 1.8, d); } for (let i = 0; i < 12; i++) { const a = r.range(0, TAU), q: V3 = [Math.cos(a) * w * 0.9, y + Math.sin(a) * h * 0.85, e * L]; k.mat(DARK, S.works, i); k.bar(add(q, [0, 0, half * 26]), add(q, [r.range(-9, 9), r.range(-9, 9), -half * r.range(10, 46)]), 3, 4); } }
  return k;
}
/** A bent bit of somebody's armour. */
export function shard(): Kit { const k = new Kit(); k.mat(IRON2, S.armour, 3); slab(k, [-1, 0, -0.7], [0.9, 0.1, -0.8], [1.1, 0.25, 0.5], [-0.8, -0.1, 0.8], [0, 1, 0], 0.08, 0.1); k.mat(DARK, S.works, 1); quad(k, [-1, 0, -0.7], [0.9, 0.1, -0.8], [1.1, 0.25, 0.5], [-0.8, -0.1, 0.8], [0, -1, 0]); k.bar([-0.7, -0.05, -0.5], [0.8, 0.02, 0.4], 0.1, 0.14); return k; }

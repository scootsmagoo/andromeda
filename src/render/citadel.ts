import { TAU, type Rgb } from '../core/math';
import { Rng } from '../core/rng';
import type { KeeperRole } from '../universe/keepers';
import type { ShipId } from '../universe/arms';
import { Room, type P3 } from './flagship-rooms';
import { SIDES, corners, trooper, type Cohort, type Muster, type Stand } from './legion';
import { K, type Livery } from './stationkit';

/**
 * The city inside a death star. Two halls, each the size of a small town: the citadel, where the legions
 * stand and the throne looks down on them, and the armada, where the ships are kept. Feet at y = 0, throne toward -Z.
 */
export const EVIL: Livery = { style: 'clean', main: [0.095, 0.098, 0.112], alt: [0.045, 0.047, 0.055], trim: [0.3, 0.012, 0.01], dark: [0.014, 0.014, 0.017], steel: [0.13, 0.135, 0.15], light: [1, 0.11, 0.06], patch: 0 };
const COLD: Rgb = [0.78, 0.9, 1], RED: Rgb = [1, 0.07, 0.035], GREEN: Rgb = [0.2, 1, 0.42], AMBER: Rgb = [1, 0.55, 0.22], CLOTH: Rgb = [0.24, 0.008, 0.01], BLACK: Rgb = [0.022, 0.023, 0.027], STONE: Rgb = [0.082, 0.085, 0.1];

interface Glow { x: number; y: number; z: number; c: Rgb; p: number; r: number }
/** A counter with somebody behind it. */
export interface Counter { role: KeeperRole; x: number; z: number; dx: number; dz: number; fx: number; fz: number }

/** A room too big for lamps: light comes in pools, from any distance. */
export abstract class Vast extends Room {
  readonly posts: Counter[] = [];
  /** Lamps to be seen themselves: place, size, colour times power, and how they blink. */
  readonly stars: { p: P3; s: number; c: Rgb; blink: number }[] = [];
  /** Lamps hung high enough for their light to be seen on the way down. */
  readonly beams: P3[] = [];
  abstract readonly muster: Muster;
  protected amb: { up: Rgb; side: Rgb; down: Rgb } = { up: [0.8, 0.86, 1.05], side: [0.6, 0.64, 0.82], down: [0.9, 0.16, 0.12] };
  private pools: Glow[] = [];
  private rows: Glow[][] = [];
  constructor(signs: ConstructorParameters<typeof Room>[1], protected seed: number) { super(EVIL, signs, seed); }
  pool(x: number, y: number, z: number, c: Rgb, p: number, r: number) { this.pools.push({ x, y, z, c, p, r }); }

  override *bake(): Generator<void, void> {
    for (const l of [...this.pools, ...this.lamps.map((l) => ({ ...l, p: l.p * 0.6 }))]) for (let i = Math.floor((l.z - l.r) / 24); i <= Math.floor((l.z + l.r) / 24); i++) (this.rows[i + 40] ??= []).push(l);
    const none: Glow[] = [], { up, side, down } = this.amb;
    for (let v = 0; v < this.k.nv; v += 6000) {
      this.k.bake((x, y, z, nx, ny, nz, o) => {
        const a = Math.max(0, ny), b = Math.max(0, -ny), c = 1 - a - b, foot = 0.55 + 0.45 * Math.min(1, y / 14 + a);
        let r = (up[0] * a + down[0] * b + side[0] * c) * foot, g = (up[1] * a + down[1] * b + side[1] * c) * foot, l = (up[2] * a + down[2] * b + side[2] * c) * foot;
        for (const q of this.rows[Math.floor(z / 24) + 40] ?? none) {
          const dx = q.x - x, dy = q.y - y, dz = q.z - z, d2 = dx * dx + dy * dy + dz * dz;
          if (d2 > q.r * q.r) continue;
          const d = Math.sqrt(d2) + 0.01, f = 1 - d / q.r, e = Math.max(0, ((dx * nx + dy * ny + dz * nz) / d) * 0.9 + 0.1) * q.p * f * f;
          r += e * q.c[0]; g += e * q.c[1]; l += e * q.c[2];
        }
        o[0] = r; o[1] = g; o[2] = l;
      }, v, Math.min(this.k.nv, v + 6000));
      yield;
    }
  }

  // ------------------------------------------------------------ building

  /** A great block standing on y, its faces cut up so that light can run over them. */
  mass(x: number, y: number, z: number, w: number, h: number, d: number, o: { col?: Rgb; kind?: number; step?: number; top?: boolean; solid?: boolean; seed?: number } = {}) {
    const { k } = this, st = o.step ?? 9, X = w / 2, Z = d / 2;
    k.mat(o.col ?? STONE, o.kind ?? K.hull, o.seed ?? x * 0.37 + z);
    k.sheet([x - X, y, z + Z], [w, 0, 0], [0, h, 0], st); k.sheet([x + X, y, z - Z], [-w, 0, 0], [0, h, 0], st);
    k.sheet([x + X, y, z + Z], [0, 0, -d], [0, h, 0], st); k.sheet([x - X, y, z - Z], [0, 0, d], [0, h, 0], st);
    k.mat(BLACK, K.hull, 5);
    if (o.top !== false) k.sheet([x - X, y + h, z + Z], [w, 0, 0], [0, 0, -d], st);
    if (y > 0.5) k.sheet([x - X, y, z - Z], [w, 0, 0], [0, 0, d], st);
    if (o.solid !== false) this.blocks.push({ x0: x - X, x1: x + X, z0: z - Z, z1: z + Z, y0: y, y1: y + h });
  }
  /** A thin line of light along an edge, all the way round. */
  hem(x: number, y: number, z: number, w: number, d: number, c: Rgb = RED, p = 5, t = 0.35) {
    const { k } = this; k.glow(c, p);
    for (const s of [-1, 1]) { k.box(x, y, z + s * (d / 2 + 0.08), w + 0.3, t, 0.2); k.box(x + s * (w / 2 + 0.08), y, z, 0.2, t, d + 0.3); }
  }
  /** Long cloth with a device on it that needs no words. `ry` 0 hangs it facing +Z. */
  banner(x: number, y: number, z: number, w: number, h: number, ry: number) {
    const { k } = this;
    k.at(x, y, z, () => {
      k.mat([0.016, 0.014, 0.017], K.leaf, x).sheet([-w / 2, -h, 0], [w, 0, 0], [0, h, 0], 4); k.tri([-w / 2, -h, 0], [0, -h - w * 0.42, 0], [w / 2, -h, 0]);
      k.glow([1, 0.05, 0.03], 1.1); const e = w * 0.05, f = w * 0.09; for (const s of [-1, 1]) { const x0 = s * (w / 2 - f), x1 = x0 + s * e; k.quad([Math.min(x0, x1), -h, 0.04], [Math.max(x0, x1), -h, 0.04], [Math.max(x0, x1), 0, 0.04], [Math.min(x0, x1), 0, 0.04]); }
      k.mat([0.42, 0.4, 0.36], K.metal).box(0, -0.2, 0.05, w + 1.2, 0.5, 0.5, 0.1);
      const r = w * 0.32, cy = -h * 0.36, ring = (a: number, b: number, z0: number) => { for (let i = 0; i < 28; i++) { const p = (i / 28) * TAU, q = ((i + 1) / 28) * TAU, at = (t: number, u: number): P3 => [Math.sin(t) * u, cy + Math.cos(t) * u, z0]; k.quad(at(p, a), at(q, a), at(q, b), at(p, b)); } };
      // A disc with a groove round its middle and one round hollow in it. Everybody knows whose that is.
      const dot = (x: number, y: number, a: number, z0: number) => { for (let i = 0; i < 20; i++) { const p = (i / 20) * TAU, q = ((i + 1) / 20) * TAU; k.tri([x, cy + y, z0], [x + Math.sin(q) * a, cy + y + Math.cos(q) * a, z0], [x + Math.sin(p) * a, cy + y + Math.cos(p) * a, z0]); } };
      k.mat([0.01, 0.008, 0.009], K.leaf); ring(0.001, r * 1.16, 0.05); k.glow([1, 0.05, 0.03], 1.3); ring(0.001, r, 0.09); k.mat([0.01, 0.008, 0.009], K.leaf).quad([-r, cy - r * 0.05, 0.12], [r, cy - r * 0.05, 0.12], [r, cy + r * 0.05, 0.12], [-r, cy + r * 0.05, 0.12]); dot(r * 0.36, r * 0.46, r * 0.26, 0.13); k.glow(RED, 5); dot(r * 0.36, r * 0.46, r * 0.09, 0.15);
    }, ry);
  }
  /** A soldier the size of a building, with nothing behind the visor. */
  colossus(x: number, y: number, z: number, h: number, ry: number) {
    const { k } = this, s = h / 1.9, paint: [Rgb, number][] = [[[0.06, 0.062, 0.072], K.hull], [BLACK, K.metal], [CLOTH, K.metal], [RED, K.lamp], [[0.1, 0.1, 0.11], K.metal]];
    k.at(x, y, z, () => {
      for (const q of trooper(true)) {
        const c = corners(q).map((p) => [p[0] * s, p[1] * s, p[2] * s] as P3), [col, kind] = paint[q.tone]!;
        if (kind === K.lamp) k.glow(RED, 13); else k.mat(col, kind, q.y);
        for (const f of SIDES) k.quad(c[f[0]]!, c[f[1]]!, c[f[2]]!, c[f[3]]!);
      }
    }, ry);
  }
  /** A lift let into a wall anywhere but on the ground. */
  liftAt(name: string | null, x: number, y: number, z: number, ry: number, label: string, to?: string) {
    const b = this.blocks.length, c = this.calls.length, l = this.lifts.length;
    this.k.at(0, y, 0, () => this.lift(name, x, z, ry, label, to));
    for (const q of this.blocks.slice(b)) { q.y0 += y; q.y1 += y; }
    this.calls[c]!.p[1] = y; if (name) this.lifts[l]!.p[1] = y;
    this.pool(x + Math.sin(ry) * 3, y + 4, z + Math.cos(ry) * 3, COLD, 3, 14);
  }
  stand(x: number, z: number, dx: number, dz: number, y = 0) { this.walks.push({ x, z, dx, dz, len: 0, y }); }
  star(x: number, y: number, z: number, s: number, c: Rgb, p: number, blink = 0) { this.stars.push({ p: [x, y, z], s, c: [c[0] * p, c[1] * p, c[2] * p], blink }); }
  /** A counter, and whoever keeps it. They look along (0, dz). */
  counter(role: KeeperRole, x: number, z: number, dx: number, dz: number, w = 7) {
    const { k } = this, X = dx !== 0;
    k.mat(BLACK, K.metal).box(x, 0, z, X ? 1 : w, 1.05, X ? w : 1, 0.06); k.glow(RED, 4).box(x + dx * 0.52, 0.86, z + dz * 0.52, X ? 0.04 : w - 0.4, 0.07, X ? w - 0.4 : 0.04); k.mat(EVIL.steel, K.metal).box(x, 1.05, z, X ? 1.3 : w + 0.3, 0.07, X ? w + 0.3 : 1.3, 0.03);
    this.solid(x, z, X ? 1.2 : w, X ? w : 1.2, 1.1);
    this.posts.push({ role, x: x - dx * 1.15, z: z - dz * 1.15, dx, dz, fx: x + dx * 1.5, fz: z + dz * 1.5 });
    this.pool(x + dx, 4, z + dz, COLD, 3.4, 9);
  }
}

// ---------------------------------------------------------------- the citadel

export const CITY = { w: 250, z: 350, h: 190, ave: 52, throne: 46, dais: 12 } as const;
const LOTS = [[-225, -157], [-143, -57], [-43, 43], [57, 143], [157, 225]] as const, SHOPS = ['ARMOURY', 'CELLS', 'MESS', 'BARRACKS', 'STORES', 'SIGNALS', 'BLACK MARKET', 'INFIRMARY', 'BARRACKS', 'FOUNDRY'] as const;
/** Depth of the ground-floor rooms, the front of them, and half their width. */
const BAY = { x: 56, deep: 15, half: 12, h: 7 } as const;
const PLAZA = { z: -209, x: 22 } as const;

export function cityMuster(): Muster {
  const cohorts: Cohort[] = [], sentries: Stand[] = [];
  for (let i = 0; i < 11; i++) for (const s of [-1, 1]) for (const x of [15.5, 31]) cohorts.push({ x: s * x, z: -170 + i * 34, files: 12, ranks: 7, ry: (s * Math.PI) / 2 });
  for (const s of [-1, 1]) {
    for (let i = 0; i < 9; i++) sentries.push({ x: s * (PLAZA.x - 1.1), y: 0.4 * (i * 3 + 2), z: PLAZA.z - 0.45 - 0.9 * (i * 3 + 1), ry: -s * Math.PI / 2 }, { x: s * (5 + i * 4.4), y: CITY.dais, z: -268, ry: Math.PI });
    for (let i = 0; i < 5; i++) sentries.push({ x: s * (18 + i * 6.5), y: CITY.throne, z: -271.6, ry: Math.PI });
    for (const [z, y] of [[-100, 40], [0, 62], [100, 40]] as const) for (let i = 0; i < 8; i++) sentries.push({ x: s * (4 + i * 6), y, z: z + 3.2, ry: Math.PI });
    for (const [a, b] of LOTS) for (const e of [-1, 1]) sentries.push({ x: s * 54.6, y: 0, z: (a + b) / 2 + e * (BAY.half + 1.6), ry: s * Math.PI / 2 });
    for (let i = 0; i < 14; i++) sentries.push({ x: s * 204, y: 60, z: -240 + i * 36, ry: s * Math.PI / 2 });
  }
  return { cohorts, sentries, round: { x0: -44.5, x1: 44.5, z0: -192, z1: 214, columns: 8, files: 4, ranks: 11 } };
}

export class Citadel extends Vast {
  readonly muster = cityMuster();
  /** Where the throne is, where to stand to sit on it, and the war table's near side. */
  readonly throne: P3 = [0, CITY.throne, -280.6];
  readonly seat: P3 = [0, CITY.throne, -278.4];
  readonly map: P3 = [0, CITY.throne, -270.2];

  *build(): Generator<void, void> {
    const { k } = this, { w: W, z: Z, h: H, ave: A } = CITY;
    this.floor(-W + 50, W - 50, -Z + 4, Z - 4, H);
    k.mat([0.05, 0.051, 0.058], K.tile).sheet([-A, 0, Z], [A * 2, 0, 0], [0, 0, -2 * Z], 5);
    for (const s of [-1, 1]) {
      k.mat([0.06, 0.06, 0.066], K.deck).sheet([s > 0 ? A : -W, 0, Z], [W - A, 0, 0], [0, 0, -2 * Z], 9);
      k.glow(RED, 3.2); for (const x of [7.2, 40.6]) k.quad([s * x - 0.12, 0.015, 226], [s * x + 0.12, 0.015, 226], [s * x + 0.12, 0.015, -204], [s * x - 0.12, 0.015, -204]);
      k.glow(COLD, 2.4).quad([s * 51.4 - 0.1, 0.015, 226], [s * 51.4 + 0.1, 0.015, 226], [s * 51.4 + 0.1, 0.015, -224], [s * 51.4 - 0.1, 0.015, -224]);
    }
    yield;
    this.sky();
    yield;
    yield* this.sides();
    for (let i = 0; i < 10; i++) { this.lot(i < 5 ? -1 : 1, LOTS[i % 5]!, i); yield; }
    this.tower();
    yield;
    this.gate();
    this.bridges();
    this.people();
    yield;
    yield* this.bake();
  }

  /** Ribs, lamps on long chains, and the dark over them. */
  private sky() {
    const { k } = this, { w: W, z: Z, h: H } = CITY;
    k.mat([0.02, 0.021, 0.025], K.hull, 3).sheet([-W, H, -Z], [W * 2, 0, 0], [0, 0, Z * 2], 25);
    for (let i = 0; i < 11; i++) {
      const z = -340 + i * 68;
      k.mat(EVIL.main, K.hull, i).box(0, H - 13, z, W * 1.76, 13, 7, 1);
      for (const s of [-1, 1]) {
        k.mat(EVIL.alt, K.hull, i + 4).toward([s * 196, H - 62, z], [s * 104, H - 9, z], (l) => k.box(0, 0, 0, 7, l, 6, 0.6));
        k.glow(RED, 6).toward([s * 192.5, H - 63, z], [s * 101, H - 13, z], (l) => k.box(0, l * 0.1, 0, 0.4, l * 0.8, 0.5));
      }
    }
    for (const s of [-1, 1]) for (let i = 0; i < 11; i++) {
      const z = -170 + i * 34;
      for (const q of [-1, 1]) { k.mat(EVIL.steel, K.metal).rod([s * 23, 96, z + q * 9], [s * 23, H - 8, z + q * 9], 0.14, 4); }
      k.mat(EVIL.alt, K.metal, i).box(s * 23, 94.4, z, 5, 1.7, 25, 0.4); k.glow(COLD, 15).box(s * 23, 94.2, z, 3.6, 0.25, 23);
      this.pool(s * 23, 94, z, COLD, 24, 128); this.beams.push([s * 23, 94, z]); this.star(s * 23, 93.6, z, 7, COLD, 2.6);
    }
  }

  /** The walls of the cavern: barracks in tiers, and the big guns on the shelf over them. */
  private *sides(): Generator<void, void> {
    const { w: W, z: Z, h: H } = CITY, { k } = this;
    for (const s of [-1, 1]) {
      this.mass(s * 225, 0, 0, 50, 60, 2 * Z, { kind: K.windows, step: 15, seed: 2.2 + s }); this.mass(s * 237, 60, 0, 26, 60, 2 * Z, { kind: K.windows, step: 16, seed: 7.3 + s }); this.mass(s * 244, 120, 0, 12, H - 120, 2 * Z, { kind: K.hull, step: 20, seed: 4 + s });
      this.hem(s * 225, 59.4, 0, 50, 2 * Z, RED, 6, 0.6); this.hem(s * 237, 119.2, 0, 26, 2 * Z, COLD, 4, 0.5); this.hem(s * 225, 29.6, 0, 50, 2 * Z, COLD, 2.4, 0.3);
      this.rail(s * 200.6, -Z + 8, s * 200.6, Z - 8, 60, false);
      yield;
      for (let i = 0; i < 9; i++) {
        const z = -290 + i * 72;
        k.mat(EVIL.main, K.hull, i).box(s * 201, 0, z + 36, 9, 122, 11, 1.4); k.glow(RED, 7).box(s * 196.3, 8, z + 36, 0.4, 104, 1.1);
        // Breech this side, muzzle in the open sky on the other.
        k.at(s * 224, 71, z, () => {
          k.mat([0.075, 0.077, 0.086], K.metal, i).lathe([[0, -21], [5.4, -21], [6.6, -18], [6.6, -8], [5, -7], [5, 4], [4, 5], [4, 16]], 18);
          k.mat(EVIL.alt, K.metal); for (const y of [-17, -13, -9]) k.lathe([[6.6, y], [7.5, y + 0.2], [7.5, y + 1.6], [6.6, y + 1.8]], 18); k.glow(RED, 9).lathe([[5.04, -5], [5.3, -4.8], [5.3, -4], [5.04, -3.8]], 18); k.glow(AMBER, 6).lathe([[0, -21.1], [2.4, -21.1]], 14);
        }, 0, 0, s > 0 ? -Math.PI / 2 : Math.PI / 2);
        k.mat(EVIL.alt, K.hull, i).box(s * 216, 60, z, 13, 6, 9, 0.8); this.pool(s * 203, 84, z, RED, 9, 60);
        if (i % 2) this.star(s * 201, 124, z + 36, 3, RED, 8, 1 + i / 9);
      }
      yield;
    }
    for (const e of [-1, 1]) { this.mass(0, 0, e * (Z + 3), 2 * W, H, 14, { kind: K.windows, step: 22, seed: 9 + e }); }
  }

  /** One block of the town: rooms on the ground at the front, a wall of windows, towers, and another row behind. */
  private lot(s: number, [z0, z1]: readonly [number, number], i: number) {
    const { k } = this, rng = new Rng(this.seed + i * 31), D = z1 - z0, zc = (z0 + z1) / 2, B = BAY, h = rng.range(27, 37), back = B.x + 48, inner = B.x + B.deep;
    // Ground floor: solid but for the room in the middle of it.
    this.mass(s * (inner + back) / 2, 0, zc, back - inner, B.h, D, { kind: K.hull, top: false });
    for (const e of [-1, 1]) { const len = D / 2 - B.half; this.mass(s * (B.x + inner) / 2, 0, zc + e * (B.half + len / 2), B.deep, B.h, len, { kind: K.hull, top: false }); }
    this.mass(s * (B.x + back) / 2, B.h, zc, 48, h - B.h, D, { kind: K.windows, seed: i * 1.7 }); this.hem(s * (B.x + back) / 2, h - 0.5, zc, 48, D);
    k.mat(EVIL.alt, K.metal, i).box(s * (B.x - 0.4), B.h, zc, 2, 1.1, D + 1, 0.2); k.glow(COLD, 7).box(s * (B.x - 1.1), B.h - 0.12, zc, 0.6, 0.14, B.half * 2);
    // Towers, no two alike.
    for (const e of D > 75 ? [-1, 1] : [rng.chance(0.5) ? 0.5 : -0.5]) {
      const w = rng.range(20, 32), d = rng.range(20, 30), hh = rng.range(24, 64), x = s * (B.x + 26 + rng.range(-3, 6)), z = zc + e * D * 0.24;
      this.mass(x, h, z, w, hh, d, { kind: K.windows, seed: i + e }); this.hem(x, h + hh - 0.8, z, w, d, e > 0 ? RED : COLD, 5);
      this.mass(x, h + hh, z, w * 0.55, hh * 0.35, d * 0.55, { kind: K.hull, seed: i }); k.mat(EVIL.steel, K.metal).rod([x, h + hh * 1.35, z], [x, h + hh * 1.35 + 16, z], 0.35, 5, 0.08); this.star(x, h + hh * 1.35 + 16, z, 2.4, RED, 8, 1 + ((i * 0.13) % 1));
      for (const q of [-1, 1]) k.mat(BLACK, K.hull, q).box(x - s * (w / 2 + 0.7), h, z + q * d * 0.3, 1.8, hh * 0.9, 2.2, 0.4);
    }
    for (let n = 0; n < 16; n++) { const w = rng.range(2, 8), hh = rng.range(1.5, 6); k.mat(rng.pick([EVIL.main, EVIL.alt, BLACK]), K.hull, n).box(s * rng.range(B.x + 5, back - 5), h, rng.range(z0 + 5, z1 - 5), w, hh, rng.range(2, 8), 0.3); }
    // Pilasters and pipes down the front.
    for (let z = z0 + 3; z < z1; z += 9.5) if (Math.abs(z - zc) > B.half + 2) { k.mat(EVIL.main, K.hull, z).box(s * (B.x - 0.7), 0, z, 2, h + 1.5, 2.4, 0.3); this.blocks.push({ x0: s * B.x - 1.8, x1: s * B.x + 1.8, z0: z - 1.2, z1: z + 1.2, y0: 0, y1: 20 }); }
    for (const e of [-1, 1]) if (D > 60) this.banner(s * (B.x - 1.9), h - 2, zc + e * (B.half + 8.5), 6.4, 17, -s * Math.PI / 2);
    this.room(s, zc, i);
    // The street behind, and the row the other side of it.
    for (const e of [-1, 1]) this.pool(s * 111, 16, zc + e * D * 0.28, i % 2 ? RED : COLD, 13, 52);
    const hb = rng.range(44, 78); this.mass(s * 152, 0, zc, 68, hb, D, { kind: K.windows, step: 12, seed: i + 0.6 }); this.hem(s * 152, hb - 0.8, zc, 68, D, i % 3 ? RED : COLD, 5, 0.5);
    this.mass(s * rng.range(146, 160), hb, zc + rng.range(-10, 10), 40, rng.range(20, 50), D * 0.5, { kind: K.windows, step: 12, seed: i + 0.2 });
    // Foundries smoke at the back: a stack or two with fire in it.
    if (i % 2 === 0) for (const e of [-1, 1]) { k.mat(EVIL.main, K.hull, i).at(s * 131, hb, zc + e * D * 0.36, () => k.lathe([[5, 0], [3.4, 18], [3.9, 19], [3.9, 22], [3, 22], [3, 19]], 16)); k.glow([1, 0.32, 0.07], 11).at(s * 131, hb + 20, zc + e * D * 0.36, () => k.lathe([[3, 0], [0, 0.2]], 16)); this.star(s * 131, hb + 23, zc + e * D * 0.36, 9, [1, 0.35, 0.08], 5); }
  }

  /** What is behind the doors on the avenue. */
  private room(s: number, z: number, i: number) {
    const { k, rng } = this, B = BAY, name = SHOPS[i]!, back = s * (B.x + B.deep), x = (d: number) => s * (B.x + d), c = name === 'CELLS' || name === 'BLACK MARKET' ? RED : name === 'MESS' || name === 'FOUNDRY' ? AMBER : COLD;
    this.sign(name, [s * (B.x - 1.75), B.h + 0.62, z], -s * Math.PI / 2, 0.95, name === 'CELLS' ? RED : COLD, 8);
    k.mat([0.07, 0.072, 0.08], K.tile).sheet([Math.min(x(0), back), 0.012, z + B.half], [B.deep, 0, 0], [0, 0, -B.half * 2], 2.5);
    k.mat([0.03, 0.031, 0.035], K.wall, i).sheet([Math.min(x(0), back), B.h - 0.02, z - B.half], [B.deep, 0, 0], [0, 0, B.half * 2], 3);
    k.mat([0.075, 0.077, 0.088], K.wall, i);
    if (s > 0) k.sheet([back - 0.05, 0, z - B.half], [0, 0, B.half * 2], [0, B.h, 0], 2.5); else k.sheet([back + 0.05, 0, z + B.half], [0, 0, -B.half * 2], [0, B.h, 0], 2.5);
    k.sheet([Math.min(x(0), back), 0, z - B.half + 0.05], [B.deep, 0, 0], [0, B.h, 0], 2.5); k.sheet([Math.max(x(0), back), 0, z + B.half - 0.05], [-B.deep, 0, 0], [0, B.h, 0], 2.5);
    for (const e of [-0.55, 0, 0.55]) { k.glow(c, 7).box(x(B.deep / 2), B.h - 0.2, z + e * B.half * 1.1, B.deep * 0.7, 0.12, 0.4); this.pool(x(B.deep / 2), B.h - 1, z + e * B.half * 1.1, c, 7, 13); }
    const rack = (d: number, zz: number, w: number) => { k.mat(BLACK, K.metal).box(x(d), 0, zz, 0.7, 2.6, w, 0.05); for (let n = 0; n < w / 0.42; n++) { const q = zz - w / 2 + 0.3 + n * 0.42; k.mat(EVIL.steel, K.metal).box(x(d) - s * 0.42, 0.7, q, 0.08, 1.25, 0.09); k.mat([0.03, 0.03, 0.03]).box(x(d) - s * 0.46, 0.95, q, 0.1, 0.35, 0.16); } k.glow(RED, 3).box(x(d) - s * 0.38, 2.45, zz, 0.05, 0.06, w - 0.2); this.solid(x(d), zz, 1.1, w, 2.6); };
    const bunk = (d: number, zz: number) => { for (const y of [0.4, 1.5, 2.6]) { k.mat(EVIL.steel, K.metal).box(x(d), y, zz, 2.1, 0.08, 0.95); k.mat([0.05, 0.05, 0.06], K.leaf).box(x(d), y + 0.08, zz, 2, 0.14, 0.88, 0.04); k.mat([0.2, 0.02, 0.02], K.leaf).box(x(d) - s * 0.4, y + 0.2, zz, 1.1, 0.05, 0.9, 0.02); } k.mat(BLACK, K.metal); for (const a of [-1, 1]) for (const b of [-1, 1]) k.box(x(d) + a * 1.05, 0, zz + b * 0.48, 0.07, 3.3, 0.07); this.solid(x(d), zz, 2.2, 1, 3.3); };
    if (name === 'ARMOURY') { this.counter('arms', x(8), z, -s, 0, 9); for (const e of [-1, 0, 1]) rack(14.3, z + e * 7.5, 6.6); for (const e of [-1, 1]) for (let n = 0; n < 3; n++) { k.mat([0.05, 0.055, 0.045], K.box, n).box(x(3 + n * 1.7), 0, z + e * 10.6, 1.5, 1, 1.6, 0.06); this.solid(x(3 + n * 1.7), z + e * 10.6, 1.5, 1.6, 1); } }
    else if (name === 'STORES' || name === 'BLACK MARKET') {
      this.counter(name === 'STORES' ? 'market' : 'hunt', x(8), z, -s, 0, 7);
      for (let n = 0; n < 9; n++) { const h = rng.range(0.9, 2.4), d = 12 + (n % 2) * 1.8, zz = z - 10 + n * 2.5; k.mat(rng.pick([[0.16, 0.05, 0.03], [0.05, 0.07, 0.09], [0.1, 0.09, 0.05]] as Rgb[]), K.box, n).box(x(d), 0, zz, 1.7, h, 2, 0.08); this.solid(x(d), zz, 1.7, 2, h); }
    } else if (name === 'MESS') { for (const e of [-1, 0, 1]) for (const d of [4, 10.5]) { this.table(x(d), z + e * 7, 4.2, 1.1, [0.06, 0.06, 0.07], 0.6); for (const q of [-1, 1]) { this.bench(x(d), z + e * 7 + q * 1.05, 4, true, [0.045, 0.045, 0.05]); this.stand(x(d - 1), z + e * 7 + q * 1.75, 0, -q); } } }
    else if (name === 'CELLS') {
      for (let n = 0; n < 5; n++) { const zz = z - 9.6 + n * 4.8; k.mat(EVIL.steel, K.metal); for (let b = 0; b <= 9; b++) k.rod([x(10), 0, zz - 2.2 + b * 0.49], [x(10), 4, zz - 2.2 + b * 0.49], 0.045, 5); k.box(x(10), 4, zz, 0.2, 0.2, 4.6); k.box(x(10), 1.1, zz, 0.16, 0.12, 4.6); k.mat(BLACK, K.hull, n).box(x(12.5), 0, zz + 2.4, 5, 4.4, 0.3); k.mat([0.05, 0.05, 0.055], K.metal).box(x(14.1), 0.5, zz, 1, 0.12, 3); k.glow(RED, 5).box(x(9.8), 4.3, zz, 0.1, 0.14, 1); }
      this.solid(x(12.4), z, 5, B.half * 2, 5, 0, 0); this.desk(x(4), z - 5, s);
    } else if (name === 'BARRACKS') for (let n = 0; n < 7; n++) { bunk(13.2, z - 9.9 + n * 3.3); if (n !== 3) bunk(6, z - 9.9 + n * 3.3); }
    else if (name === 'SIGNALS') { for (const e of [-1, 0, 1]) { this.console(x(13), 0, z + e * 7, -s * Math.PI / 2, 5.4, RED, true); this.console(x(7), 0, z + e * 7, -s * Math.PI / 2, 5.4, COLD, false); } }
    else if (name === 'INFIRMARY') for (const e of [-1, 1]) for (let n = 0; n < 4; n++) { const zz = z + e * (3 + n * 2.6); k.mat([0.3, 0.32, 0.34], K.leaf).box(x(11.5), 0.7, zz, 2.2, 0.2, 1, 0.06); k.mat(EVIL.steel, K.metal).box(x(11.5), 0, zz, 1.6, 0.7, 0.7, 0.05); k.mat(EVIL.steel, K.metal).rod([x(13.4), 0, zz], [x(13.4), 2.4, zz], 0.04, 5); k.glow(GREEN, 4).box(x(13.4), 1.8, zz, 0.1, 0.3, 0.5); this.solid(x(11.5), zz, 2.2, 1, 1); }
    else for (const e of [-1, 1]) { k.mat(EVIL.main, K.hull, 3).box(x(11), 0, z + e * 6, 5, 4.2, 6, 0.4); k.glow([1, 0.34, 0.08], 14).box(x(8.4), 1, z + e * 6, 0.2, 1.7, 3.2); this.pool(x(6), 2, z + e * 6, [1, 0.34, 0.08], 9, 11); this.solid(x(11), z + e * 6, 5, 6, 4.2); k.mat(BLACK, K.metal).box(x(4), 0, z + e * 6, 1.2, 0.9, 1.8, 0.1); k.glow([1, 0.4, 0.1], 7).box(x(4), 0.9, z + e * 6, 0.12, 0.05, 1.3); this.solid(x(4), z + e * 6, 1.2, 1.8, 1); }
  }
  private desk(x: number, z: number, s: number) { this.k.mat(BLACK, K.metal).box(x, 0, z, 1.1, 1, 3.4, 0.05); this.k.glow(RED, 3).box(x - s * 0.56, 0.8, z, 0.03, 0.06, 3); this.solid(x, z, 1.1, 3.4, 1); }

  /** The steps, the dais, the balcony, the throne, and everything piled on top of it up to the roof. */
  private tower() {
    const { k } = this, { h: H, dais: D, throne: T } = CITY, n = 30, rise = D / n, run = 0.9, zd = PLAZA.z - n * run;
    for (let i = 0; i < n; i++) {
      const z = PLAZA.z - i * run, y = (i + 1) * rise, deep = z - zd;
      k.mat(i % 2 ? [0.052, 0.053, 0.06] : [0.062, 0.063, 0.071], K.tile, i); k.sheet([-PLAZA.x, y - rise, z], [PLAZA.x * 2, 0, 0], [0, rise, 0], 6); k.sheet([-PLAZA.x, y, z], [PLAZA.x * 2, 0, 0], [0, 0, -run - 0.02], 6);
      if (i % 5 === 4) k.glow(RED, 4).box(0, y - 0.07, z + 0.01, PLAZA.x * 2, 0.06, 0.04);
      this.blocks.push({ x0: -PLAZA.x, x1: PLAZA.x, z0: z - deep, z1: z, y0: 0, y1: y });
    }
    for (const s of [-1, 1]) { for (let i = 0; i < 4; i++) this.mass(s * (PLAZA.x + 2.5), 0, PLAZA.z + 1 - i * 7.6 - 3.8, 5, 3.6 + i * 3.4, 7.6, { col: EVIL.main, seed: i }); }
    this.mass(0, 0, (zd - 270) / 2, 100, D, zd + 270, { col: EVIL.main, seed: 4 }); this.hem(0, D - 0.4, (zd - 270) / 2, 100, zd + 270);
    k.mat([0.05, 0.051, 0.058], K.tile).sheet([-50, D + 0.012, zd], [100, 0, 0], [0, 0, -270 - zd], 4);
    for (const s of [-1, 1]) { this.rail(s * 28, zd + 0.3, s * 49.6, zd + 0.3, D); this.rail(s * 49.6, zd + 0.3, s * 49.6, -270, D); }
    // The first storey carries the balcony; the rest only gets narrower.
    this.mass(0, 0, -302, 100, T, 64, { kind: K.windows, seed: 1.4, top: false }); k.mat([0.05, 0.051, 0.058], K.tile).sheet([-50, T, -270], [100, 0, 0], [0, 0, -64], 4);
    this.hem(0, T - 1.2, -302, 100, 64, RED, 9, 0.8);
    const tiers: [y: number, h: number, w: number, d: number][] = [[T, 34, 72, 46], [T + 34, 38, 50, 38], [T + 72, 38, 34, 30], [T + 110, H - T - 110, 20, 20]];
    for (const [y, h, w, d] of tiers) {
      const z = -287 - d / 2; this.mass(0, y, z, w, h, d, { kind: y > T ? K.windows : K.hull, seed: y, col: y > T ? STONE : EVIL.alt }); this.hem(0, y + h - 0.8, z, w, d, RED, 8, 0.7);
      for (const s of [-1, 1]) for (const q of [0.3, 0.44]) k.mat(BLACK, K.hull, q).box(s * w * q, y, -286.2, 2.2, h + 4, 3, 0.5);
    }
    // One red line, straight down the middle, from the roof to the crown of the throne.
    k.glow(RED, 16).box(0, T + 20, -286.7, 1.3, H - T - 22, 0.6); this.pool(0, T + 60, -250, RED, 20, 130); this.star(0, T + 34, -285, 22, RED, 2.4);
    // Fins either side, as if the tower had shoulders.
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const x = s * (56 + i * 9), h = 104 - i * 22; this.mass(x, 0, -300 + i * 5, 5, h, 44 - i * 8, { col: EVIL.main, seed: i }); k.glow(i % 2 ? COLD : RED, 5).box(x, 3, -277.8 + i * 1, 0.6, h - 6, 0.3); }
    // The door under the balcony. It is shut. It is for effect.
    k.mat(BLACK, K.hull).box(0, D, -270, 20, 20, 1.4, 0.3); k.glow(RED, 10).box(0, D + 0.4, -269.2, 0.3, 19, 0.1); for (const s of [-1, 1]) { k.mat(EVIL.steel, K.metal).box(s * 10.6, D, -269.6, 1.6, 21.5, 2.4, 0.3); this.banner(s * 27, T - 3, -269.6, 13, 24, 0); }
    k.mat(EVIL.steel, K.metal).box(0, D + 20, -269.6, 23, 1.6, 2.4, 0.3); this.blocks.push({ x0: -11.6, x1: 11.6, z0: -271, z1: -268.4, y0: D, y1: D + 21 });
    this.liftAt(null, 40, D, -269.9, 0, 'THRONE', 'Throne');
    this.balcony();
    for (const s of [-1, 1]) { this.mass(s * 40.5, 0, -223, 21, 7, 22, { col: EVIL.main, seed: s }); this.hem(s * 40.5, 6.4, -223, 21, 22, RED, 7); this.colossus(s * 40.5, 7, -223, 58, Math.PI); this.pool(s * 30, 26, -188, COLD, 20, 70); this.pool(s * 46, 9, -204, RED, 20, 60); }
  }

  private balcony() {
    const { k } = this, T = CITY.throne, F = -254;
    this.floor(-49.8, 49.8, -287, -270.4, CITY.h - T, T); this.floor(-14, 14, -271, F, CITY.h - T, T);
    // A prow over the parade ground, with nothing under it but the drop.
    k.mat([0.05, 0.051, 0.058], K.tile).sheet([-14.4, T, F - 0.4 + 0.8], [28.8, 0, 0], [0, 0, -(270 + F) - 0.4], 3); k.mat(EVIL.main, K.hull).box(0, T - 2.4, (F - 270) / 2 + 0.2, 28.8, 2.38, F + 270.4, 0);
    for (const s of [-1, 1]) k.mat(EVIL.alt, K.hull, s).toward([s * 10, T - 16, -270], [s * 10, T - 2, F + 1.5], (l) => k.box(0, 0, 0, 2, l, 2.4, 0.3));
    this.blocks.push({ x0: -14.4, x1: 14.4, z0: -270, z1: F + 0.4, y0: T - 2.4, y1: T });
    this.hem(0, T - 1.3, (F - 270) / 2, 28.8, F + 271, RED, 9, 0.6);
    this.rail(-14, F - 0.1, 14, F - 0.1, T); for (const s of [-1, 1]) { this.rail(s * 14, F, s * 14, -270.6, T); this.rail(s * 14, -270.6, s * 49.6, -270.6, T); this.rail(s * 49.6, -270.6, s * 49.6, -287, T); }
    this.blocks.push({ x0: -36, x1: 36, z0: -334, z1: -286.4, y0: T, y1: T + 34 });
    // The throne: black, much too big, and not comfortable.
    const z = this.throne[2];
    for (let i = 0; i < 3; i++) { k.mat(i % 2 ? EVIL.main : BLACK, K.tile, i).box(0, T + i * 0.2, z - 1.6 - i * 0.1, 11 - i * 2.2, 0.2, 7.4 - i * 1.4, 0.04); this.blocks.push({ x0: -5.5 + i * 1.1, x1: 5.5 - i * 1.1, z0: z - 5.3, z1: z + 2.1 - i * 0.7, y0: T, y1: T + 0.2 * (i + 1) }); }
    k.at(0, T + 0.6, z - 1.8, () => {
      k.mat(BLACK, K.metal).box(0, 0, 0, 1.7, 0.52, 1.5, 0.06); k.mat(CLOTH, K.leaf).box(0, 0.52, 0.06, 1.3, 0.1, 1.2, 0.04); k.mat(BLACK, K.metal).box(0, 0, -0.95, 2.2, 4.4, 0.5, 0.1); k.mat(CLOTH, K.leaf).box(0, 0.7, -0.68, 1.1, 1.7, 0.08, 0.03);
      for (const s of [-1, 1]) {
        k.mat(EVIL.main, K.metal).box(s * 1, 0, 0.05, 0.42, 1.02, 1.7, 0.08); k.glow(RED, 7).box(s * 1, 1.03, 0.5, 0.12, 0.03, 0.4);
        for (let i = 0; i < 6; i++) { const a = s * (0.16 + i * 0.2), l = 7.4 - i * 0.85; k.mat(i % 2 ? EVIL.steel : BLACK, K.metal, i).at(s * (0.4 + i * 0.24), 1.2, -1.1 - i * 0.05, () => { k.box(0, 0, 0, 0.42, l, 0.3, 0.05); k.lathe([[0.26, l], [0, l + 1.5]], 4, { flat: true }); }, 0, -0.12, -a); }
      }
      k.glow(RED, 14).box(0, 2.6, -0.66, 0.14, 1.9, 0.06);
    });
    this.blocks.push({ x0: -1.3, x1: 1.3, z0: z - 3.3, z1: z - 0.95, y0: T, y1: T + 4 }); this.pool(0, T + 9, z + 5, RED, 9, 28); this.pool(6, T + 16, z + 14, COLD, 12, 40);
    // The war table, with a small world on it that has seen better days.
    const t = this.map[2] + 4.4;
    k.mat(BLACK, K.metal).at(0, T, t, () => k.lathe([[1.4, 0], [1.1, 0.5], [2.5, 0.86], [2.6, 1.02], [2.4, 1.05], [0, 1.03]], 8, { flat: true })); k.glow(RED, 3.4).at(0, T + 1.05, t, () => { k.lathe([[2.3, 0], [2.2, 0.03]], 40); k.lathe([[1.5, 0], [1.45, 0.02]], 40); });
    k.glow([1, 0.24, 0.1], 2.4).ball(0, T + 2.1, t, 0.62, 20); k.glow(RED, 5); for (const a of [0.2, 1.3, 2.5]) for (let i = 0; i < 26; i++) { const p = (i / 26) * TAU, q = p + TAU / 40, r = 0.95 + a * 0.16, at = (v: number): P3 => [Math.cos(v) * r, T + 2.1 + Math.sin(v) * r * Math.sin(a) * 0.5, t + Math.sin(v) * r * Math.cos(a)]; k.rod(at(p), at(q), 0.014, 4); }
    this.solid(0, t, 5, 5, 1.1, T, 0); this.pool(0, T + 3, t, RED, 4, 9);
    this.liftAt('Throne', -42, T, -286.9, 0, 'LIFT');
    for (const s of [-1, 1]) { this.console(s * 20, T, -284.6, 0, 6, RED, false); this.console(s * 29, T, -284.6, 0, 6, COLD, true); }
  }

  /** The other end: the shaft that feeds the great gun, and the lifts in front of it. */
  private gate() {
    const { k } = this, H = CITY.h, z = 292;
    k.mat(EVIL.main, K.hull).at(0, 0, z, () => k.lathe([[44, 0], [44, 4], [40, 5], [40, 1], [27, 1], [27, 9], [22, 11]], 48)); k.glow(GREEN, 4).at(0, 1.2, z, () => k.lathe([[39.6, 0], [27.2, 0.1]], 48));
    k.glow(GREEN, 9, K.engine).at(0, 8, z, () => k.lathe([[11, 0], [11, H - 8]], 28)); k.glow([0.7, 1, 0.8], 24, K.engine).at(0, 8, z, () => k.lathe([[5, 0], [5, H - 8]], 14));
    for (let y = 22; y < H - 6; y += 21) { k.mat(BLACK, K.hull, y).at(0, y, z, () => k.lathe([[13.5, 0], [19, 0], [20, 1.2], [20, 4], [19, 5], [13.5, 5], [13.5, 0]], 28)); k.glow(GREEN, 9).at(0, y + 2, z, () => k.lathe([[20.05, 0], [20.2, 0.2], [20.2, 0.8], [20.05, 1]], 28)); }
    for (let i = 0; i < 8; i++) { const a = ((i + 0.5) / 8) * TAU, x = Math.sin(a) * 24, q = z + Math.cos(a) * 24; k.mat(EVIL.alt, K.hull, i).box(x, 0, q, 4, H, 4, 0.6); k.glow(GREEN, 5).box(x - Math.sin(a) * 2.2, 10, q - Math.cos(a) * 2.2, 0.5, H - 20, 0.5); }
    for (let i = 0; i < 9; i++) this.pool(0, 12 + i * 21, z - 14, GREEN, 6, 100);
    this.pool(0, 20, 250, GREEN, 3, 80); this.blocks.push({ x0: -31, x1: 31, z0: z - 44, z1: z + 44, y0: 0, y1: 30 }, { x0: -44, x1: 44, z0: z - 31, z1: z + 31, y0: 0, y1: 30 });
    // Lift house, facing down the avenue.
    this.mass(0, 0, 241, 26, 9, 8, { col: EVIL.main, seed: 2 }); this.hem(0, 8.4, 241, 26, 8, RED, 7);
    this.lift('Citadel', 0, 236.9, Math.PI); this.lift(null, 8, 236.9, Math.PI, 'ARMADA', 'Armada'); this.lift(null, -8, 236.9, Math.PI, 'BRIDGE', 'Bridge');
    this.pool(0, 10, 228, COLD, 5, 30);
    for (const s of [-1, 1]) { this.mass(s * 66, 0, 262, 40, 40, 34, { kind: K.windows, seed: s }); this.hem(s * 66, 39.4, 262, 40, 34); this.mass(s * 140, 0, 290, 90, 74, 70, { kind: K.windows, seed: s + 3, step: 12 }); this.hem(s * 140, 73, 290, 90, 70, COLD); this.mass(s * 140, 0, -290, 96, 88, 90, { kind: K.windows, seed: s + 6, step: 12 }); this.hem(s * 140, 87, -290, 96, 90); this.pool(s * 111, 20, 238, COLD, 12, 80); this.pool(s * 111, 20, -236, RED, 14, 90); }
  }

  private bridges() {
    const { k } = this;
    for (const [z, y] of [[-100, 40], [0, 62], [100, 40]] as const) {
      const w = 116; k.mat(EVIL.main, K.hull, z).box(0, y - 2.2, z, w + 44, 2.2, 9, 0.4); k.mat(EVIL.steel, K.metal).truss([-w / 2, y - 5.4, z], [w / 2, y - 5.4, z], 3.4, 0.24, 6); k.glow(RED, 7).box(0, y - 2.4, z, w, 0.3, 0.8);
      for (const s of [-1, 1]) { k.glow(COLD, 5).box(0, y - 1.3, z + s * 4.6, w + 40, 0.25, 0.1); this.rail(-w / 2, z + s * 4.3, w / 2, z + s * 4.3, y, false); this.star(s * 30, y - 3, z, 3, RED, 5); }
      this.blocks.push({ x0: -w / 2, x1: w / 2, z0: z - 4.5, z1: z + 4.5, y0: y - 6, y1: y }); this.banner(0, y - 3, z + 5, 10, 14, 0); this.banner(0, y - 3, z - 5, 10, 14, Math.PI);
    }
  }

  private people() {
    // An officer at the head of every cohort; the rest of the town goes about its business.
    for (const c of this.muster.cohorts) if (Math.abs(c.x) < 20) this.stand(Math.sign(c.x) * 8.6, c.z, -Math.sign(c.x), 0);
    for (const s of [-1, 1]) {
      this.walk(s * 53.2, 224, 0, -1, 440); this.walk(s * 53.2, 224, 0, -1, 440); this.walk(s * 111, 215, 0, -1, 430); this.walk(s * 108, 215, 0, -1, 430); this.walk(s * 194.5, 240, 0, -1, 480);
      for (const z of [-150, -50, 50, 150]) this.walk(s * 56, z, s, 0, 138);
      for (const [a, b] of LOTS) { const z = (a + b) / 2; this.stand(s * 60.3, z - 2.6, -s, 0); this.walk(s * 57.1, z - 9, 0, 1, 18); }
      this.walk(s * 30, 222, -s, 0, 24); this.stand(s * 9.5, -284, 0, 1, CITY.throne); this.stand(s * 4.6, this.map[2] + 4.4, -s, 0, CITY.throne); this.stand(s * 3.4, this.map[2] + 7.6, -s * 0.4, -1, CITY.throne); this.stand(s * 20, -282.9, 0, -1, CITY.throne);
      this.stand(s * 12, -262, 0, 1, CITY.dais); this.walks.push({ x: s * 15, z: -254, dx: s, dz: 0, len: 30, y: CITY.dais });
      this.stand(s * 4, 231, 0, -1); this.stand(s * 24, 232, 0, -1);
    }
  }
}

// ---------------------------------------------------------------- the armada

export const YARD = { w: 190, z0: -235, z1: 255, h: 84, door: 112, lintel: 60, lane: 26 } as const;
/** What a ship needs to know to be parked: metres from its middle to the nose, the tail and either side, and how low and high it hangs with the gear down. */
export interface Berth { model: ShipId; nose: number; tail: number; half: number; belly: number; stand: number }
/** Measured off the drawings, so that the floor plan can be made without them. */
export const BERTHS: readonly Berth[] = [
  { model: 'needle', nose: 8.1, tail: 6.3, half: 4.6, belly: 1.4, stand: 2.05 }, { model: 'wayfarer', nose: 9.3, tail: 8, half: 7.4, belly: 1.5, stand: 2.65 }, { model: 'corsair', nose: 14, tail: 13.4, half: 12.5, belly: 2.7, stand: 3.7 },
  { model: 'bulwark', nose: 18.3, tail: 17.3, half: 13.5, belly: 4.2, stand: 6.2 }, { model: 'drayhorse', nose: 31.2, tail: 28.7, half: 13, belly: 4.6, stand: 6.4 }, { model: 'palatine', nose: 45, tail: 41.5, half: 17.5, belly: 8.2, stand: 9.6 },
];
export interface Parked { model: ShipId; x: number; y: number; z: number; /** Way the nose points: 1 or -1 along x. */ dx: number }
/** Two of everything, noses to the lane, the biggest nearest the doors. `y` is where the ship's own middle goes. */
export function berths(): Parked[] {
  const out: Parked[] = [];
  for (const s of [-1, 1]) { let z = -196; for (const b of BERTHS) { z += b.half; out.push({ model: b.model, x: s * (YARD.lane + 9 + b.nose), y: b.stand, z, dx: -s }); z += b.half + 44; } }
  return out;
}
export const RACK = { x: 163, tiers: [3, 18, 33, 48], z0: -205, step: 21, n: 21 } as const;
/** Fighters in their racks: middles, and which way they look. */
export function racks(): { x: number; y: number; z: number; ry: number }[] {
  const out = []; for (const s of [-1, 1]) for (const y of RACK.tiers) for (let i = 0; i < RACK.n; i++) out.push({ x: s * RACK.x, y: y + 5, z: RACK.z0 + i * RACK.step, ry: (s * Math.PI) / 2 }); return out;
}

export function yardMuster(): Muster {
  const cohorts: Cohort[] = [], sentries: Stand[] = [];
  for (const s of [-1, 1]) {
    for (const x of [48, 72, 96]) cohorts.push({ x: s * x, z: 226, files: 12, ranks: 8, ry: 0 });
    for (const b of berths().filter((q) => q.dx === -s)) sentries.push({ x: s * (YARD.lane + 3), y: 0, z: b.z - 3.4, ry: s * Math.PI / 2 }, { x: s * (YARD.lane + 3), y: 0, z: b.z + 3.4, ry: s * Math.PI / 2 });
    for (const y of RACK.tiers) for (let i = 0; i < 7; i++) sentries.push({ x: s * 149, y, z: RACK.z0 + 10 + i * 63, ry: s * Math.PI / 2 });
  }
  return { cohorts, sentries, round: { x0: -19, x1: 19, z0: -190, z1: 236, columns: 5, files: 4, ranks: 9 } };
}

export class Armada extends Vast {
  readonly muster = yardMuster();
  protected override amb = { up: [0.9, 0.98, 1.15] as Rgb, side: [0.66, 0.72, 0.88] as Rgb, down: [0.5, 0.2, 0.2] as Rgb };
  *build(): Generator<void, void> {
    const { k } = this, { w: W, z0, z1, h: H, door: A, lintel: O, lane } = YARD, D = z1 - z0;
    this.floor(-W + 2, W - 2, z0 + 2, z1 - 1, H);
    k.mat([0.075, 0.077, 0.084], K.deck).sheet([-W, 0, z1], [W * 2, 0, 0], [0, 0, -D], 6);
    k.mat([0.02, 0.021, 0.025], K.hull, 2).sheet([-W, H, z0], [W * 2, 0, 0], [0, 0, D], 24);
    for (const s of [-1, 1]) { k.mat(EVIL.main, K.hull, s + 2); if (s > 0) k.sheet([W, 0, z0], [0, 0, D], [0, H, 0], 14); else k.sheet([-W, 0, z1], [0, 0, -D], [0, H, 0], 14); }
    k.mat(STONE, K.windows, 7).sheet([-W, 0, z0], [W * 2, 0, 0], [0, H, 0], 14);
    yield;
    // The doors: two leaves as thick as a house, run back into the walls.
    for (const s of [-1, 1]) {
      this.mass(s * (A + (W - A) / 2), 0, z1 + 4, W - A, H, 16, { col: EVIL.main, step: 12, seed: s }); k.mat([0.4, 0.3, 0.05], K.hazard).box(s * (A + 1), 0, z1 - 4.3, 3, O, 0.6); k.glow(RED, 9).box(s * (A + 0.2), 0, z1 - 4.2, 0.5, O, 0.5);
      for (let i = 0; i < 5; i++) { k.mat(EVIL.alt, K.hull, i).box(s * (A + 38), 6 + i * 13, z1 - 5, 62, 5, 3, 0.8); k.glow(RED, 4).box(s * (A + 38), 8 + i * 13, z1 - 6.6, 58, 0.3, 0.2); }
      k.glow(COLD, 6); for (let i = 0; i < 24; i++) k.quad([s * (lane - 1) - 0.4, 0.02, z1 - 14 - i * 18], [s * (lane - 1) + 0.4, 0.02, z1 - 14 - i * 18], [s * (lane - 1) + 0.4, 0.02, z1 - 24 - i * 18], [s * (lane - 1) - 0.4, 0.02, z1 - 24 - i * 18]);
      k.glow(RED, 3).quad([s * 3.2 - 0.12, 0.02, z1 - 8], [s * 3.2 + 0.12, 0.02, z1 - 8], [s * 3.2 + 0.12, 0.02, z0 + 30], [s * 3.2 - 0.12, 0.02, z0 + 30]);
      for (let i = 0; i < 12; i++) this.star(s * (lane - 1), 0.3, z1 - 6 - i * 20, 2, COLD, 4, 2 + i / 12);
    }
    this.mass(0, O, z1 + 4, A * 2, H - O, 16, { col: EVIL.main, step: 12, seed: 5 }); k.glow(RED, 9).box(0, O - 0.6, z1 - 4.2, A * 2, 0.6, 0.6); k.mat([0.4, 0.3, 0.05], K.hazard).box(0, O, z1 - 4.4, A * 2, 2.4, 0.6);
    k.mat([0.4, 0.3, 0.05], K.hazard).box(0, 0, z1 - 1, A * 2, 0.2, 1.6);
    yield;
    for (let i = 0; i < 12; i++) {
      const z = z0 + 18 + i * 41; k.mat(EVIL.main, K.hull, i).box(0, H - 8, z, W * 2, 8, 4, 0.6);
      for (const x of [-84, 0, 84]) { k.glow(COLD, 15).box(x, H - 9, z + 20, 24, 0.4, 3); this.pool(x, H - 9, z + 20, COLD, 17, 100); this.star(x, H - 9.4, z + 20, 6, COLD, 2.2); }
    }
    yield;
    yield* this.shelves();
    this.berthing();
    yield;
    this.back();
    yield;
    yield* this.bake();
  }

  /** Four tiers of fighters down each wall, and the catwalks to get at them. */
  private *shelves(): Generator<void, void> {
    const { k } = this, R = RACK, z1 = R.z0 + (R.n - 1) * R.step, len = z1 - R.z0 + R.step, zc = (R.z0 + z1) / 2;
    for (const s of [-1, 1]) {
      for (const [i, y] of R.tiers.entries()) {
        k.mat(EVIL.main, K.hull, i).box(s * (R.x + 5), y - 1.4, zc, 40, 1.2, len + 4, 0.2); k.glow(i % 2 ? COLD : RED, 5).box(s * (R.x - 15.2), y - 1, zc, 0.2, 0.3, len + 4); this.rail(s * (R.x - 14.6), R.z0 - 10, s * (R.x - 14.6), z1 + 10, y - 0.2, false);
        for (let j = 0; j < R.n; j++) if (j % 3 === i % 3) this.pool(s * (R.x - 12), y + 11, R.z0 + j * R.step, i % 2 ? COLD : RED, 16, 30);
      }
      for (let j = 0; j <= R.n; j++) { const z = R.z0 + (j - 0.5) * R.step; k.mat(EVIL.alt, K.hull, j).box(s * (R.x - 13), 0, z, 2.4, YARD.h - 8, 2.4, 0.3); if (j % 2) k.glow(RED, 6).box(s * (R.x - 14.3), 1.4, z, 0.15, 60, 0.4); }
      this.blocks.push({ x0: s > 0 ? R.x - 14.4 : -YARD.w, x1: s > 0 ? YARD.w : -R.x + 14.4, z0: R.z0 - 12, z1: z1 + 12, y0: 0, y1: 70 });
      yield;
    }
  }

  private berthing() {
    const { k } = this;
    for (const p of berths()) {
      const b = BERTHS.find((q) => q.model === p.model)!, s = -p.dx, len = b.nose + b.tail, xm = p.x + s * (b.tail - b.nose) / 2, z = p.z;
      // A painted box to stand in, lamps at the corners, a hose cart and a rack of tools.
      k.glow(RED, 2.6); for (const e of [-1, 1]) { k.quad([xm - len / 2 - 3, 0.02, z + e * (b.half + 3) + 0.12], [xm + len / 2 + 3, 0.02, z + e * (b.half + 3) + 0.12], [xm + len / 2 + 3, 0.02, z + e * (b.half + 3) - 0.12], [xm - len / 2 - 3, 0.02, z + e * (b.half + 3) - 0.12]); for (const q of [-1, 1]) { const x = xm + q * (len / 2 + 3), zz = z + e * (b.half + 3); k.mat(EVIL.alt, K.metal).box(x, 0, zz, 0.7, 1.2, 0.7, 0.1); k.glow(q * e > 0 ? RED : COLD, 9).box(x, 1.2, zz, 0.4, 0.3, 0.4); this.solid(x, zz, 0.7, 0.7, 1.4); } }
      this.pool(xm, 30, z, COLD, 11, 48 + len * 0.3);
      this.blobs.push({ x: xm, z, w: len * 0.4, d: b.half * 0.45, soft: b.half * 0.7, a: 0.7 });
      const lo = p.y - b.belly; this.blocks.push({ x0: xm - len / 2 + 1, x1: xm + len / 2 - 1, z0: z - b.half * 0.42, z1: z + b.half * 0.42, y0: lo, y1: lo + b.half });
      // The name of the thing, on a post by its nose.
      const px = s * (YARD.lane + 5), pz = z - Math.min(b.half + 1, 9); k.mat(BLACK, K.metal).box(px, 0, pz, 0.3, 2.7, 0.3, 0.05); k.box(px, 1.9, pz, 0.24, 0.9, 3.4, 0.05); this.sign(MODEL_NAMES[p.model]!, [px - s * 0.14, 2.35, pz], -s * Math.PI / 2, 0.42, COLD, 6, 3.1); this.solid(px, pz, 0.4, 3.4, 2.8);
      const cx = p.x + s * b.tail * 0.5, cz = z + b.half + 6.5; k.mat([0.2, 0.03, 0.02], K.box).box(cx, 0.4, cz, 4.4, 1.7, 2, 0.15); k.mat(BLACK, K.metal).box(cx, 0, cz, 3.6, 0.5, 1.7, 0.1); this.solid(cx, cz, 4.4, 2, 2.1);
      this.stand(p.x - s * b.nose * 0.2, z - b.half - 2, 0, 1); this.stand(cx - s * 3.4, cz, -s, 0); this.walk(xm - len / 2, z + b.half + 11, 1, 0, len);
    }
  }

  /** Where you come in: the lifts, the shipwright, and freight. */
  private back() {
    const { k, rng } = this, { z0, lane } = YARD;
    this.mass(0, 0, z0 + 9, 44, 11, 14, { col: EVIL.main, seed: 1 }); this.hem(0, 10.4, z0 + 9, 44, 14, RED, 7); this.lift('Armada', 0, z0 + 16.1, 0); this.lift(null, 9, z0 + 16.1, 0, 'CITADEL', 'Citadel'); this.lift(null, -9, z0 + 16.1, 0, 'BRIDGE', 'Bridge'); this.pool(0, 14, z0 + 26, COLD, 5, 34);
    this.counter('yard', 32, z0 + 22, 0, 1, 8); this.mass(32, 0, z0 + 12, 18, 6, 12, { col: EVIL.alt, seed: 3 }); this.sign('SHIPWRIGHT', [32, 4.6, z0 + 18.15], 0, 0.9, COLD, 8);
    this.counter('work', -32, z0 + 22, 0, 1, 8); this.mass(-32, 0, z0 + 12, 18, 6, 12, { col: EVIL.alt, seed: 4 }); this.sign('FREIGHT', [-32, 4.6, z0 + 18.15], 0, 0.9, COLD, 8);
    for (const s of [-1, 1]) {
      for (let i = 0; i < 14; i++) { const x = s * (62 + (i % 7) * 12), z = z0 + 9 + Math.floor(i / 7) * 9, h = rng.int(1, 4); for (let q = 0; q < h; q++) k.mat(rng.pick([[0.12, 0.03, 0.025], [0.05, 0.055, 0.065], [0.09, 0.085, 0.06], [0.03, 0.032, 0.04]] as Rgb[]), K.box, i + q).box(x, q * 2.7, z, 8, 2.6, 5, 0.1); this.solid(x, z, 8, 5, h * 2.7); }
      this.walk(s * (lane + 1), 214, 0, -1, 400); this.walk(s * (lane - 8), 214, 0, -1, 400); this.walk(s * 128, 200, 0, -1, 390); for (let i = 0; i < 4; i++) this.stand(s * (30 + i * 24), 217.4, 0, -1); this.stand(s * 5, z0 + 22, 0, 1);
    }
  }
}
export const MODEL_NAMES: Partial<Record<ShipId, string>> = { needle: 'NEEDLE', wayfarer: 'WAYFARER', corsair: 'CORSAIR', bulwark: 'BULWARK', drayhorse: 'DRAYHORSE', palatine: 'PALATINE' };

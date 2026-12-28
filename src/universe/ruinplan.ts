import { clamp } from '../core/math';
import { Noise } from '../core/noise';
import { Rng, hash32 } from '../core/rng';
import { Masonry, type Solid } from './masonry';
import { BeamLock, OrderLock, PUZZLES, PitchLock, RingLock, WeightLock, makePuzzle, type Puzzle, type PuzzleKind } from './ruinpuzzle';

/** How the surveyors built. Everything is said twice: once in `stone`, to walk on, and once in `pieces`, to be drawn by render/ruinstone.ts. */

/** What a piece is made of. */
export const S = { pale: 0, dark: 1, slab: 2, brass: 3, earth: 4, pave: 5, light: 6, void: 7 } as const;
export type Art = 'script' | 'chart' | 'dot' | 'circle' | 'eye' | 'key' | 'beam' | `e${number}` | `n${number}` | `w${number}`;
interface Base { x: number; y: number; z: number; r: number; k: number }
export type Piece =
  /** Standing on `y`. `wear` 0 new to 1 hardly a block any more. */
  | (Base & { t: 'block'; sx: number; sy: number; sz: number; wear: number; rx?: number; rz?: number; /** Bevel, metres. */ b?: number })
  /** Steps going down along +Z from (x, z), which is the middle of the top edge. */
  | (Base & { t: 'steps'; w: number; drop: number; run: number; lo: number })
  | (Base & { t: 'drum'; r0: number; r1: number; h: number; n: number; wear: number; broken: boolean; rx?: number; rz?: number })
  | (Base & { t: 'arc'; R: number; w: number; d: number; a0: number; a1: number; rx: number; rz: number; ch?: number })
  /** A wall with one round-headed opening. `os` is where the round part begins. */
  | (Base & { t: 'arch'; w: number; h: number; d: number; ow: number; os: number; wear: number })
  /** Something cut into a face looking along +Z, leant back by `rx`. */
  | (Base & { t: 'mark'; w: number; h: number; art: Art; ch: number; rx?: number });
export interface Lamp { x: number; y: number; z: number; p: number; r: number; /** Cold, in the colour of the script, instead of warm. */ cold?: boolean; ch?: number }
export interface Spot { x: number; y: number; z: number; r: number }
export interface Mound { x: number; z: number; r: number; a: number; b: number; h: number; y: number }

/** Channels of light: whatever shares one goes on and off together. Channel 0 is the script that nobody ever switched off. */
export const CH = { script: 0, door: 1, relief: 2, lamp: 3, first: 4 } as const;

export class Draft {
  readonly stone = new Masonry();
  readonly pieces: Piece[] = [];
  readonly lamps: Lamp[] = [];
  readonly mounds: Mound[] = [];
  channels: number = CH.first;
  protected n: Noise;
  constructor(readonly rng: Rng, readonly ground: (x: number, z: number) => number) { this.n = new Noise(rng.seed()); }

  /** Lowest and highest ground under a turned rectangle. */
  under(x: number, z: number, w: number, d: number, r = 0): [number, number] {
    let lo = Infinity, hi = -Infinity;
    const c = Math.cos(r), s = Math.sin(r), nu = Math.max(1, Math.ceil(w / 5)), nv = Math.max(1, Math.ceil(d / 5));
    for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { const u = (i / nu - 0.5) * w, v = (j / nv - 0.5) * d, g = this.ground(x + u * c + v * s, z - u * s + v * c); lo = Math.min(lo, g); hi = Math.max(hi, g); }
    return [lo, hi];
  }
  /** A block from wherever the ground is up to `y1`. */
  mass(x: number, z: number, w: number, d: number, y1: number, k: number = S.pale, o: { r?: number; wear?: number; y0?: number; b?: number } = {}): Solid {
    const y0 = Math.min(o.y0 ?? this.under(x, z, w, d, o.r)[0] - 1.2, y1 - 0.2);
    this.pieces.push({ t: 'block', x, y: y0, z, r: o.r ?? 0, sx: w, sy: y1 - y0, sz: d, k, wear: o.wear ?? 0.4, b: o.b });
    return this.stone.add({ x, z, r: o.r, hw: w / 2, hd: d / 2, y0, y1 });
  }
  /** Something up in the air, held by whatever it lies on, or by nothing. */
  slab(x: number, y: number, z: number, w: number, h: number, d: number, k: number = S.pale, o: { r?: number; wear?: number; rx?: number; rz?: number; b?: number } = {}): Solid {
    this.pieces.push({ t: 'block', x, y, z, r: o.r ?? 0, sx: w, sy: h, sz: d, k, wear: o.wear ?? 0.45, rx: o.rx, rz: o.rz, b: o.b });
    return this.stone.add({ x, z, r: o.r, hw: w / 2, hd: d / 2, y0: y, y1: y + h, g: o.rx ? -Math.tan(o.rx) : 0 });
  }
  /** Steps from the top edge down to `to`, or until they meet the ground. */
  flight(x: number, z: number, r: number, w: number, y: number, o: { to?: number; slope?: number; k?: number } = {}) {
    const sl = o.slope ?? 0.55, s = Math.sin(r), c = Math.cos(r);
    let run = 0.6;
    if (o.to !== undefined) run = (y - o.to) / sl; else while (run < 46 && y - run * sl > this.ground(x + s * run, z + c * run) - 0.15) run += 0.4;
    if (run < 0.7) return 0;
    const drop = run * sl, mx = x + s * run / 2, mz = z + c * run / 2, lo = o.to !== undefined ? o.to - 0.3 : Math.min(this.under(mx, mz, w, run, r)[0] - 1, y - drop - 0.5);
    this.pieces.push({ t: 'steps', x, y, z, r, k: o.k ?? S.pale, w, drop, run, lo });
    this.stone.add({ x: mx, z: mz, r, hw: w / 2, hd: run / 2, y0: lo, y1: y - drop / 2, g: -sl });
    return run;
  }
  column(x: number, z: number, y: number, h: number, rad: number, o: { broken?: number; k?: number; n?: number; cap?: boolean } = {}): number {
    const rng = this.rng, br = o.broken !== undefined && o.broken < 1, H = br ? Math.max(0.8, h * o.broken!) : h, y0 = Math.min(y, this.ground(x, z)) - 0.8, n = o.n ?? 12;
    this.pieces.push({ t: 'drum', x, y: y0, z, r: rng.range(0, 6), k: o.k ?? S.pale, r0: rad, r1: rad * (br ? 1 - 0.16 * o.broken! : 0.84), h: y + H - y0, n, wear: br ? 0.8 : 0.4, broken: br });
    this.stone.add({ x, z, hw: rad * 0.95, y0, y1: y + H, round: true });
    this.slab(x, y - 0.2, z, rad * 2.7, 0.55, rad * 2.7, S.dark, { wear: 0.5 });
    if (!br && o.cap !== false) this.slab(x, y + H - 0.1, z, rad * 2.6, 0.8, rad * 2.6, S.pale, { wear: 0.5 });
    if (br && H < h * 0.8) {
      // What is missing is not far away.
      const a = rng.range(0, 6.28);
      let d = rad + 1.6;
      for (let i = 0, m = rng.int(1, 3); i < m; i++) { const l = rng.range(1.2, 2.8), q = d + l / 2; this.fallen(x + Math.cos(a) * q, z + Math.sin(a) * q, rad * 0.88, l, a + rng.range(-0.3, 0.3), y); d += l + rng.range(0.2, 0.9); }
    }
    return y + H + (br || o.cap === false ? 0 : 0.7);
  }
  /** Whether a spot is kept clear, for things that have to work. */
  keep: (x: number, z: number, r: number) => boolean = () => false;
  private open: [number, number, number][] = [];
  /** Nothing is to fall here from now on. */
  leave(x: number, z: number, r: number) { this.open.push([x, z, r]); }
  private kept(x: number, z: number, r: number) { return this.keep(x, z, r) || this.open.some((o) => Math.hypot(o[0] - x, o[1] - z) < o[2] + r); }
  /** A length of column on its side. */
  fallen(x: number, z: number, rad: number, l: number, a: number, y: number) {
    if (this.kept(x, z, Math.max(rad, l / 2))) return;
    const g = Math.max(this.stone.floor(x, y + 0.2, z), this.ground(x, z)) - rad * 0.3;
    this.pieces.push({ t: 'drum', x: x - Math.cos(a) * l / 2, y: g + rad, z: z - Math.sin(a) * l / 2, r: -a, k: S.pale, r0: rad, r1: rad * 0.97, h: l, n: 12, wear: 0.8, broken: false, rz: -Math.PI / 2 });
    this.stone.add({ x, z, r: -a, hw: l / 2, hd: rad * 0.75, y0: g, y1: g + rad * 1.9 });
  }
  /** A wall that has had a hard time: bays of different heights, a block at a time. Returns the tops. */
  wall(x0: number, z0: number, x1: number, z1: number, y: number, h: number, o: { d?: number; ruin?: number; k?: number; deep?: boolean; least?: number } = {}) {
    const dx = x1 - x0, dz = z1 - z0, L = Math.hypot(dx, dz), r = Math.atan2(-dz, dx), n = Math.max(1, Math.round(L / 2)), d = o.d ?? 1.4, ruin = o.ruin ?? 0.5, sd = this.rng.range(0, 99), least = o.least ?? 0.8;
    const hs = Array.from({ length: n }, (_, i) => { const q = clamp(0.5 + this.n.get(i * 0.23 + sd, 0.5, 0.2) * 1.1 + this.n.get(i * 0.8, sd, 0.7) * 0.35, 0, 1); return Math.max(least, Math.round((h * (1 - ruin * q * 1.25)) / 0.8) * 0.8); });
    for (let i = 0; i < n; ) {
      let j = i + 1;
      while (j < n && hs[j] === hs[i] && j - i < 8) j++;
      const m = (i + j) / 2 / n, w = ((j - i) / n) * L, x = x0 + dx * m, z = z0 + dz * m;
      this.mass(x, z, w, d, y + hs[i]!, o.k ?? S.pale, { r, y0: o.deep === false ? y - 0.3 : undefined, wear: 0.55 });
      i = j;
    }
    return hs;
  }
  arch(x: number, z: number, r: number, y: number, w: number, h: number, d: number, ow: number, os: number, o: { k?: number; wear?: number } = {}) {
    const lo = Math.min(y, this.under(x, z, w, d, r)[0]) - 0.8, c = Math.cos(r), s = Math.sin(r), side = (w - ow) / 2, R = ow / 2;
    this.pieces.push({ t: 'arch', x, y: lo, z, r, k: o.k ?? S.pale, w, h: y + h - lo, d, ow, os: y + os - lo, wear: o.wear ?? 0.4 });
    const add = (u: number, hw: number, y0: number, y1: number) => this.stone.add({ x: x + u * c, z: z - u * s, r, hw, hd: d / 2, y0, y1 });
    for (const e of [-1, 1]) {
      add(e * (R + side / 2), side / 2, lo, y + h);
      // The round part, in three bites.
      for (const [a, b] of [[0.72, 1], [0.38, 0.72]] as const) add(e * R * (a + b) / 2, (R * (b - a)) / 2, y + os + Math.sqrt(1 - ((a + b) / 2) ** 2) * R, y + h);
    }
    add(0, R * 0.38, y + os + R * 0.96, y + h);
  }
  arc(x: number, y: number, z: number, R: number, w: number, d: number, a0: number, a1: number, r: number, rx: number, rz: number, k: number = S.dark, solid = true) {
    this.pieces.push({ t: 'arc', x, y, z, r, k, R, w, d, a0, a1, rx, rz });
    if (!solid) return;
    // Near enough to stand on: short blocks along it.
    const n = Math.max(2, Math.ceil(((a1 - a0) * R) / 1.6));
    for (let i = 0; i < n; i++) {
      const a = a0 + ((a1 - a0) * (i + 0.5)) / n, p = turnYXZ(Math.cos(a) * R, Math.sin(a) * R, 0, r, rx, rz);
      this.stone.add({ x: x + p[0], z: z + p[2], r, hw: Math.max(0.5, (Math.abs(Math.sin(a)) * 1.6 + w * Math.abs(Math.cos(a))) / 2), hd: d / 2, y0: y + p[1] - 0.8, y1: y + p[1] + (Math.abs(Math.sin(a)) * w + Math.abs(Math.cos(a)) * 1.6) / 2 });
    }
  }
  mark(x: number, y: number, z: number, r: number, w: number, h: number, art: Art, ch: number = CH.script, rx = 0) { this.pieces.push({ t: 'mark', x, y, z, r, k: S.slab, w, h, art, ch, rx }); }
  /** Earth, sand or snow that has blown up against something. */
  mound(x: number, z: number, a: number, b: number, h: number, r = 0) {
    a *= 1.3; b *= 1.3; h *= 0.72;
    if (this.kept(x, z, Math.max(a, b))) return;
    const y = Math.max(this.stone.floor(x, this.ground(x, z) + 0.8, z, 0.6), this.ground(x, z)) - 0.25;
    this.mounds.push({ x, z, r, a, b, h, y });
  }
  /** Loose blocks on the ground. */
  rubble(x: number, z: number, n: number, spread: number, big = 1.5, y = 1e9) {
    const rng = this.rng;
    for (let i = 0; i < n; i++) {
      const a = rng.range(0, 6.28), d = Math.sqrt(rng.next()) * spread, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d, s = rng.range(0.35, 1) ** 1.6 * big;
      if (this.kept(px, pz, s)) continue;
      const g = Math.max(this.stone.floor(px, Math.min(y, this.ground(px, pz)) + 0.5, pz), this.ground(px, pz)), r = rng.range(0, 3.1), sx = s * rng.range(0.9, 1.7), sy = s * rng.range(0.5, 0.9), sz = s * rng.range(0.7, 1.1);
      this.pieces.push({ t: 'block', x: px, y: g - sy * 0.3, z: pz, r, k: rng.chance(0.2) ? S.dark : S.pale, sx, sy, sz, wear: 0.9, rx: rng.range(-0.35, 0.35), rz: rng.range(-0.35, 0.35) });
      if (sy > 0.45) this.stone.add({ x: px, z: pz, r, hw: sx * 0.46, hd: sz * 0.46, y0: g - 0.5, y1: g + sy * 0.72 });
    }
  }
  /** Rooms that have kept the weather out. */
  readonly dry: { x: number; z: number; r: number; hw: number; hd: number }[] = [];
  indoors(x: number, z: number) { return this.dry.some((q) => { const c = Math.cos(q.r), s = Math.sin(q.r), a = x - q.x, b = z - q.z; return Math.abs(a * c - b * s) < q.hw && Math.abs(a * s + b * c) < q.hd; }); }
  /** Height of drifts at a point, or -Infinity. */
  drift(x: number, z: number): number { if (!this.mounds.length || this.indoors(x, z)) return -Infinity; let h = -Infinity; for (const m of this.mounds) h = Math.max(h, moundAt(m, x, z)); return h; }
  /** A stone lamp on a stalk. */
  lamp(x: number, y: number, z: number, h = 1.5, o: { p?: number; r?: number; ch?: number } = {}) {
    this.pieces.push({ t: 'drum', x, y: y - 0.3, z, r: 0.4, k: S.dark, r0: 0.2, r1: 0.13, h: h + 0.3, n: 6, wear: 0.3, broken: false });
    this.pieces.push({ t: 'drum', x, y: y + h - 0.02, z, r: 0, k: S.brass, r0: 0.16, r1: 0.36, h: 0.2, n: 10, wear: 0.1, broken: false });
    this.pieces.push({ t: 'drum', x, y: y + h + 0.12, z, r: 0, k: S.light, r0: 0.27, r1: 0.1, h: 0.17, n: 8, wear: 0, broken: false });
    this.stone.add({ x, z, hw: 0.22, y0: y - 0.3, y1: y + h, round: true });
    this.lamps.push({ x, y: y + h + 0.5, z, p: o.p ?? 9, r: o.r ?? 13, ch: o.ch ?? CH.lamp });
  }
}
export function moundAt(m: Mound, x: number, z: number): number {
  const c = Math.cos(m.r), s = Math.sin(m.r), a = x - m.x, b = z - m.z, u = (a * c - b * s) / m.a, v = (a * s + b * c) / m.b, q = u * u + v * v;
  return q >= 1 ? -Infinity : m.y + m.h * (1 - q) * (1 - q);
}
/** Euler YXZ, as three has it. */
export function turnYXZ(x: number, y: number, z: number, ry: number, rx: number, rz: number): [number, number, number] {
  let c = Math.cos(rz), s = Math.sin(rz);
  [x, y] = [x * c - y * s, x * s + y * c];
  c = Math.cos(rx); s = Math.sin(rx);
  [y, z] = [y * c - z * s, y * s + z * c];
  c = Math.cos(ry); s = Math.sin(ry);
  return [x * c + z * s, y, -x * s + z * c];
}

// ---------------------------------------------------------------------------------------------
// Ruins.

export type Layout = 'halls' | 'court' | 'stair' | 'observatory' | 'archive' | 'terraces';
export const LAYOUTS: readonly Layout[] = ['halls', 'court', 'stair', 'observatory', 'archive', 'terraces'];
/** A place is called after what it is. */
export const layoutOf = (name: string, seed: number): Layout => LAYOUTS.find((l) => name.toLowerCase().endsWith(l)) ?? LAYOUTS[hash32(seed, 5) % LAYOUTS.length]!;

/** The door: metres from the middle of the court to its plane, and how high its threshold is over the court. */
export const DOOR = { z: -12, up: 2.2, w: 3.4, h: 4.3 } as const;

export class RuinPlan extends Draft {
  /** Level of the court. */
  readonly Y: number;
  readonly lock: Puzzle;
  readonly layout: Layout;
  /** First channel of whatever the puzzle lights. */
  readonly pch: number;
  doorSolid!: Solid;
  /** Where E opens things: the door's lock, and the way down. */
  readonly socket: Spot; readonly down: Spot;
  /** Boxes with something in them, for whoever climbs. */
  readonly coffers: Spot[] = [];
  /** Where an old machine sits, and may get up again. */
  sentry: Spot;
  /** Turning parts, drawn by themselves. */
  readonly spin: { x: number; y: number; z: number; R: number; w: number; tilt: number; rate: number }[] = [];
  /** Highest stone, for a light at the top. */
  crown: Spot = { x: 0, y: 0, z: 0, r: 0 };

  constructor(readonly seed: number, name: string, readonly tier: 1 | 2 | 3, ground: (x: number, z: number) => number, force: { kind?: PuzzleKind; layout?: Layout } = {}) {
    super(new Rng(hash32(seed, 0x4111)), ground);
    this.layout = force.layout ?? layoutOf(name, seed);
    this.keep = (x, z, r) => (Math.abs(x) < 10 + r && z > -14 - r && z < 15 + r) || (Math.abs(x) < 6 + r && z > -21 && z < 26 + r);
    this.Y = this.under(0, 1, 26, 30)[1] + 0.12;
    this.lock = makePuzzle(force.kind ?? PUZZLES[hash32(seed, 0x10c) % PUZZLES.length]!, hash32(seed, 0x10d), tier);
    const Y = this.Y, P = Y + DOOR.up;
    this.sentry = { x: -9.6, y: Y, z: -8.6, r: 0.5 };
    this.portal();
    ({ halls: () => this.halls(), court: () => this.court(), stair: () => this.stair(), observatory: () => this.observatory(), archive: () => this.archive(), terraces: () => this.terraces() })[this.layout]();
    this.pch = this.channels;
    this.puzzle();
    for (const e of [-1, 1]) this.lamp(e * 3.9, Y, -5.6, 1.5);
    this.socket = { x: 2.5, y: P, z: DOOR.z + 0.6, r: 0 };
    this.down = { x: 0, y: Y, z: DOOR.z - 5.6, r: Math.PI };
  }
  get kind(): PuzzleKind { return this.lock.kind; }

  /** The door and what holds it up. The same everywhere: they had found one that worked. */
  private portal() {
    const { Y } = this, P = Y + DOOR.up, D = DOOR.z, top = P + 6.6, w = DOOR.w / 2;
    for (const e of [-1, 1]) {
      this.mass(e * (w + 2), D - 4, 4, 8, top, S.dark, { wear: 0.3, b: 0.12 });
      // A leaning buttress each side, and a band of script up it.
      this.mass(e * 6.6, D - 3.4, 1.4, 5.4, P + 3.6, S.dark, { wear: 0.4 });
      this.mark(e * 6.6, P + 0.6, D - 0.68, 0, 0.7, 3.4, 'script');
    }
    this.mass(0, D - 7.3, DOOR.w, 1.4, top, S.dark, { wear: 0.2 });
    this.slab(0, P + DOOR.h, D - 4, DOOR.w, top - P - DOOR.h, 8, S.dark, { wear: 0.25 });
    this.slab(0, top, D - 3.6, 12.6, 0.9, 9.4, S.pale, { wear: 0.5 });
    this.slab(0, top + 0.9, D - 4, 9.4, 0.8, 7.6, S.dark, { wear: 0.4 });
    this.mark(0, P + DOOR.h + 0.35, D + 0.03, 0, 6.4, 1.5, 'script', CH.door);
    // Threshold, the steps up to it, and the steps down behind it.
    this.mass(0, D + 0.3, 11.4, 2.6, P, S.pave, { wear: 0.3 });
    this.flight(0, D + 1.6, 0, 7.4, P, { to: Y - 0.05 });
    this.flight(0, D - 1.0, Math.PI, DOOR.w, P, { to: Y, slope: 0.62, k: S.dark });
    this.mass(0, D - 5.6, DOOR.w, 2.2, Y, S.dark, { wear: 0.1 });
    this.pieces.push({ t: 'block', x: 0, y: Y + 0.02, z: D - 6.56, r: 0, k: S.void, sx: DOOR.w - 0.1, sy: 3.3, sz: 0.1, wear: 0, b: 0 });
    this.arc(0, Y + 1.7, D - 6.45, 1.5, 0.18, 0.12, 0, Math.PI, 0, 0, 0, S.brass, false);
    this.lamps.push({ x: 0, y: Y + 1.4, z: D - 5.4, p: 7, r: 7, cold: true, ch: CH.door });
    this.doorSolid = this.stone.add({ x: 0, z: D - 0.3, hw: w, hd: 0.4, y0: P - 0.4, y1: P + DOOR.h + 0.2 });
    // Where a stone from somebody's pack would go.
    this.mark(2.5, P + 1.15, D + 0.02, 0, 0.62, 0.62, 'key', CH.door);
  }

  /** The carving beside the door, and whatever stands in the court. */
  private puzzle() {
    const L = this.lock, Y = this.Y, P = Y + DOOR.up, z = DOOR.z, c = this.pch, back = (x: number, w: number, h: number) => this.pieces.push({ t: 'block', x, y: P + 2.2, z: z + 0.02, r: 0, k: S.slab, sx: w, sy: h, sz: 0.24, wear: 0.15, b: 0.05 });
    // Two panels, one each side, high enough to be read from the court.
    const cells = (list: { art: Art; n?: Art }[]) => {
      for (const e of [-1, 1]) back(e * 3.72, 3.2, 3.4);
      const half = Math.ceil(list.length / 2);
      list.forEach((q, i) => {
        const e = i < half ? -1 : 1, k = i < half ? i : i - half, n = i < half ? half : list.length - half, s = Math.min(1.35, 3 / n);
        const x = e * 3.72 + (k - (n - 1) / 2) * s;
        this.mark(x, P + 3.3, z + 0.16, 0, s * 0.92, s * 0.92, q.art, CH.relief);
        if (q.n) this.mark(x, P + 2.55, z + 0.16, 0, 0.55, 0.55, q.n, CH.relief);
      });
    };
    if (L instanceof OrderLock) {
      cells(L.order.map((o, i) => ({ art: `e${L.sign[o]!}` as Art, n: `n${i + 1}` as Art })));
      L.spots.forEach((s, i) => {
        this.slab(s.x, Y - 0.2, s.z, 1.25, 2.3, 0.5, S.slab, { r: s.r, wear: 0.35 });
        const f = 0.27;
        for (const [e, r] of [[1, s.r], [-1, s.r + Math.PI]] as const) this.mark(s.x + Math.sin(s.r) * f * e, Y + 0.95, s.z + Math.cos(s.r) * f * e, r, 0.92, 0.92, `e${L.sign[i]!}`, c + i);
      });
      this.channels += L.spots.length;
    } else if (L instanceof BeamLock) {
      cells([{ art: 'beam' }, { art: 'eye' }]);
      const e = BeamLock.place(L.eye.i, L.eye.j), f = BeamLock.place(L.from.i, L.from.j);
      this.slab(e.x, Y - 0.2, e.z, 0.9, 2.5, 0.7, S.slab, { wear: 0.2 });
      this.mark(e.x, Y + 1.0, e.z + 0.37, 0, 0.8, 0.8, 'eye', c);
      this.column(f.x, f.z, Y, 1.15, 0.42, { k: S.slab, cap: false });
      for (const m of L.mirrors) { const p = BeamLock.place(m.i, m.j); this.column(p.x, p.z, Y, 0.78, 0.34, { k: S.dark, cap: false }); }
      this.channels += 1;
    } else if (L instanceof PitchLock) {
      cells(L.want.map((w) => ({ art: `w${w + 1}` as Art })));
      L.spots.forEach((s, i) => {
        this.column(s.x, s.z, Y, 0.5, 0.8, { k: S.dark, cap: false });
        this.slab(s.x, Y + 0.45, s.z, 0.62, 2.6, 0.62, S.slab, { wear: 0.15 });
        // Five collars. As many are lit as the note is high.
        for (let k = 0; k < 5; k++) this.pieces.push({ t: 'arc', x: s.x, y: Y + 0.95 + k * 0.42, z: s.z, r: 0, k: S.brass, R: 0.62, w: 0.09, d: 0.12, a0: 0, a1: Math.PI * 2, rx: Math.PI / 2, rz: 0, ch: c + i * 5 + k });
      });
      this.channels += L.spots.length * 5;
    } else if (L instanceof WeightLock) {
      cells(L.want.map((w) => ({ art: `n${w}` as Art })));
      L.pans.forEach((p, i) => {
        this.column(p.x, p.z, Y, 0.42, 1.35, { k: S.dark, cap: false, n: 16 });
        this.pieces.push({ t: 'arc', x: p.x, y: Y + 0.46, z: p.z, r: 0, k: S.brass, R: 1.2, w: 0.1, d: 0.1, a0: 0, a1: Math.PI * 2, rx: Math.PI / 2, rz: 0, ch: c + i });
        // The same count on the pan as on the wall, so that nobody has to keep walking back.
        this.slab(p.x, Y - 0.2, p.z - 1.75, 1.0, 1.35, 0.34, S.slab, { wear: 0.25, rx: 0 });
        this.mark(p.x, Y + 0.22, p.z - 1.57, 0, 0.8, 0.8, `n${L.want[i]!}`, c + i);
      });
      for (const h of L.homes) this.slab(h.x, Y - 0.25, h.z, 1.1, 0.4, 1.1, S.pale, { wear: 0.5 });
      this.channels += L.pans.length;
    } else if (L instanceof RingLock) {
      // The same three circles on both sides of the door, with their dots where they ought to be.
      for (const e of [-1, 1]) {
        back(e * 3.72, 3.2, 3.4);
        const cx = e * 3.72, cy = P + 3.9;
        L.want.forEach((w, i) => { const R = 0.5 + i * 0.42, a = (w / 8) * Math.PI * 2; this.mark(cx, cy - R, z + 0.155, 0, R * 2, R * 2, 'circle', CH.relief); this.mark(cx + Math.sin(a) * R, cy + Math.cos(a) * R - 0.16, z + 0.17, 0, 0.32, 0.32, 'dot', CH.relief); });
      }
      L.posts.forEach((p, i) => { this.column(p.x, p.z, Y, 1.0, 0.4, { k: S.slab, cap: false }); this.mark(p.x, Y + 1.03, p.z + 0.25 * (1 + i * 0.5), 0, 0.5 * (1 + i * 0.5), 0.5 * (1 + i * 0.5), 'circle', c + i, -Math.PI / 2); });
      this.channels += 3;
    }
  }

  private coffer(x: number, y: number, z: number, r: number) { this.coffers.push({ x, y, z, r }); }
  /** A small room with a way in along +Z, half under a drift. */
  private cell(x: number, z: number, r: number, y: number) {
    const c = Math.cos(r), s = Math.sin(r), at = (u: number, v: number): [number, number] => [x + u * c + v * s, z - u * s + v * c], w = 3.4, d = 3.2, h = 3.4;
    this.dry.push({ x, z, r, hw: w, hd: d });
    const wall = (u: number, v: number, a: number, b: number) => { const [px, pz] = at(u, v); this.mass(px, pz, a, b, y + h, S.pale, { r, wear: 0.5 }); };
    this.mass(x, z, w * 2, d * 2, y, S.pave, { r, wear: 0.3 });
    wall(0, -d, w * 2, 1); wall(-w, 0, 1, d * 2 + 1); wall(w, 0, 1, d * 2 + 1); wall(-2.1, d, 2.2, 1); wall(2.1, d, 2.2, 1);
    const [rx, rz] = at(0, -0.4); this.slab(rx, y + h, rz, w * 2 + 1.6, 0.8, d * 2 + 1, S.pale, { r, wear: 0.6 });
    const [lx, lz] = at(0, d); this.slab(lx, y + h - 0.7, lz, 3, 0.75, 1.3, S.dark, { r, wear: 0.4 });
    const [cx, cz] = at(0, -1.9); this.coffer(cx, y, cz, r);
    const [mx, mz] = at(-w - 0.6, -d + 0.6); this.mound(mx, mz, 4.2, 5.4, 2.7, r);
    const [nx, nz] = at(w * 0.4, -d - 1.4); this.mound(nx, nz, 5.4, 3.8, 3.2, r);
    const [px, pz] = at(1.9, -1.9); this.lamp(px, y, pz, 0.8, { p: 6, r: 9 });
    this.leave(x, z, 1.5); this.leave(...at(0, d + 2), 2.5);
    this.flight(...at(0, d - 0.05), r, 1.9, y);
  }
  /** Where something at least `y` high can be put down, clear of the court. */
  private litter(n: number, r0: number, r1: number, big = 1.6) { for (let i = 0; i < n; i++) { const a = this.rng.range(0, 6.28), d = this.rng.range(r0, r1); this.rubble(Math.cos(a) * d, Math.sin(a) * d, this.rng.int(2, 5), 5, big); } }

  // ---- Six places, one door

  /** A forest of columns with the roof off. */
  private halls() {
    const { Y, rng } = this, zs = Array.from({ length: 7 }, (_, i) => -9 + i * 7), H = 16.5;
    this.mass(0, 9, 56, 64, Y, S.pave, { wear: 0.3 });
    const up: Record<string, boolean> = {};
    for (const x of [-21, -14, 14, 21]) zs.forEach((z, i) => {
      const br = rng.chance(0.12 + i * 0.09 + (Math.abs(x) > 15 ? 0.1 : 0));
      up[`${x},${i}`] = !br;
      this.column(x, z, Y, H, 1.35, { broken: br ? rng.range(0.12, 0.72) : 1 });
    });
    const top = Y + H + 0.7;
    for (const x of [-21, -14, 14, 21]) for (let i = 0; i < 6; i++) if (up[`${x},${i}`] && up[`${x},${i + 1}`]) this.slab(x, top, zs[i]! + 3.5, 1.9, 1.7, 7, S.pale, { wear: 0.6 });
    for (const e of [-1, 1]) for (let i = 0; i < 7; i++) if (up[`${e * 21},${i}`] && up[`${e * 14},${i}`] && rng.chance(0.7)) this.slab(e * 17.5, top + 1.7, zs[i]!, 9, 1.3, 1.8, S.pale, { wear: 0.6 });
    for (const e of [-1, 1]) this.wall(e * 27, -22, e * 27, 38, Y, 13, { d: 1.8, ruin: 0.75 });
    for (const e of [-1, 1]) this.wall(e * 27, -22.6, e * 9, -22.6, Y, 24, { d: 3, ruin: 0.55, least: 9 });
    this.arch(0, -22.6, 0, Y, 18, 29, 3.4, 10.5, 17.4, { wear: 0.45 });
    this.slab(0, Y + 29, -22.6, 20, 1.2, 4.4, S.dark, { wear: 0.5 });
    this.crown = { x: 0, y: Y + 30.2, z: -22.6, r: 0 };
    // Two pylons at the front, of which one is still trying.
    const good = rng.chance(0.5) ? 1 : -1;
    this.mass(good * 9.5, 39, 6.4, 5, Y + 17, S.pale, { wear: 0.5 }); this.mass(good * 9.5, 39, 5.2, 4, Y + 26, S.pale, { wear: 0.6, y0: Y + 16.5 });
    this.mark(good * 9.5, Y + 5, 41.53, 0, 3.4, 10, 'script');
    this.mass(-good * 9.5, 39, 6.4, 5, Y + 6.4, S.pale, { wear: 0.8 });
    this.fallen(-good * 16, 47, 1.5, 4.4, 0.6, Y); this.rubble(-good * 13, 46, 9, 7, 2.4);
    this.flight(0, 41, 0, 11, Y);
    this.mark(-24.2, Y + 1.2, -21.05, 0, 3.6, 7, 'chart'); this.mark(24.2, Y + 1.2, -21.05, 0, 3.6, 7, 'script');
    this.cell(good * 38, -6, -good * Math.PI / 2, this.under(good * 38, -6, 9, 9)[1] + 0.1);
    this.coffer(-good * 17.5, Y, -19.4, 0);
    for (const e of [-1, 1]) for (const z of [-4, 17]) this.lamp(e * 11.6, Y, z);
    this.lamp(-good * 19, Y, -19, 1.3);
    for (const e of [-1, 1]) { this.mound(e * 24.6, rng.range(-12, 28), 3.6, rng.range(6, 10), rng.range(1.4, 2.6)); this.mound(e * 30, rng.range(-15, 25), 5, 11, 3); }
    this.rubble(20, 30, 8, 9); this.rubble(-20, 24, 8, 9); this.litter(7, 40, 56);
  }

  /** Four walks round a square, and four towers, one of which has not been told. */
  private court() {
    const { Y, rng } = this, tall = rng.chance(0.5) ? 1 : -1, H = 6.4;
    this.mass(0, 8, 54, 58, Y, S.pave, { wear: 0.3 });
    for (const e of [-1, 1]) {
      for (let i = 0; i < 6; i++) { const z = -14 + i * 7.4 + 3.7; if (i === 4 && e === -tall) { this.rubble(e * 16, z, 8, 3.5, 1.8); continue; } this.arch(e * 15.5, z, Math.PI / 2, Y, 7.4, H, 1.6, 4.8, 2.7); }
      this.wall(e * 25, -20, e * 25, 36, Y, 10.4, { d: 1.8, ruin: 0.55 });
      // The walk overhead: gone where its arch is.
      for (const [a, b] of e === -tall ? [[-14, 14.6], [22, 30.4]] as const : [[-14, 30.4]] as const) this.slab(e * 20, Y + H, (a + b) / 2, 10.6, 0.9, b - a, S.pave, { wear: 0.55 });
      this.wall(e * 25, -20.4, e * 7.6, -20.4, Y, 12, { d: 2, ruin: 0.5, least: 4 });
      this.wall(e * 25, 35.6, e * 8, 35.6, Y, 9, { d: 1.8, ruin: 0.7 });
    }
    this.wall(-7.6, -22, 7.6, -22, Y, 14, { d: 2.4, ruin: 0.3, least: 9 });
    // Up on to the walk, from inside.
    this.flight(tall * 12.6, 26.6, Math.PI, 3.2, Y + H + 0.9, { to: Y, slope: 0.75 });
    this.slab(tall * 13.2, Y + H + 0.1, 28.2, 4.6, 0.8, 3.4, S.pave);
    // The tower.
    const tx = tall * 27, tz = -21;
    for (const [w, y0, y1] of [[11, -3, 12], [9.2, 11.8, 21], [7.6, 20.8, 29]] as const) this.mass(tx, tz, w, w, Y + y1, S.pale, { wear: 0.5, y0: y0 < 0 ? undefined : Y + y0 });
    for (const y of [12, 21, 29]) this.slab(tx, Y + y, tz, y > 28 ? 9.2 : y > 20 ? 10 : 12, 0.6, y > 28 ? 9.2 : y > 20 ? 10 : 12, S.dark, { wear: 0.5 });
    for (const a of [-1, 1]) for (const b of [-1, 1]) this.slab(tx + a * 2.8, Y + 29.6, tz + b * 2.8, 1.4, 6, 1.4, S.pale, { wear: 0.5 });
    this.slab(tx, Y + 35.6, tz, 8.4, 1.2, 8.4, S.pale, { wear: 0.6 }); this.slab(tx, Y + 36.8, tz, 5, 1.4, 5, S.dark, { wear: 0.5 });
    this.crown = { x: tx, y: Y + 32.4, z: tz, r: 0 };
    this.coffer(tx, Y + 29.6, tz, 0);
    for (const y of [3, 13.4, 22]) this.mark(tx, Y + y, tz + (y > 20 ? 3.83 : y > 12 ? 4.63 : 5.53), 0, 2.4, 6.4, 'script');
    // The other three.
    for (const [x, z, h] of [[-tall * 27, -21, 15], [27, 37, 9], [-27, 37, 7]] as const) {
      this.mass(x, z, 9.4, 9.4, Y + 1, S.pave);
      for (const e of [-1, 1]) { this.wall(x + e * 4.2, z - 4.6, x + e * 4.2, z + 4.6, Y, h, { d: 1.3, ruin: 0.8 }); this.wall(x - 4.6, z + e * 4.2, x + 4.6, z + e * 4.2, Y, h, { d: 1.3, ruin: 0.8 }); }
      this.rubble(x + 6, z + (z > 0 ? 7 : -7), 8, 5, 2);
    }
    this.mark(tall * 23.9, Y + 1.1, 3, -tall * Math.PI / 2, 9, 4.4, 'chart');
    this.coffer(-tall * 21.5, Y, -16.6, -tall * Math.PI / 2);
    for (const e of [-1, 1]) { this.lamp(e * 20, Y, -8, 1.4); this.lamp(e * 20, Y, 14, 1.4); this.mound(e * 28.4, rng.range(-6, 24), 4.6, 11, 3.2); this.mound(e * 22.6, rng.range(18, 28), 2.6, 5, 1.2); }
    this.flight(0, 37, 0, 12, Y);
    this.litter(7, 40, 56);
  }

  /** Up, for its own sake. */
  private stair() {
    const { Y, rng } = this, D = DOOR.z, back = -50, T = [7.2, 13.4, 19.6];
    this.mass(0, 2, 40, 32, Y, S.pave, { wear: 0.3 });
    const tier = (hw: number, z1: number, y0: number | undefined, y1: number) => {
      this.mass(0, (back + z1) / 2, hw * 2, z1 - back, Y + y1, S.pale, { wear: 0.35, y0: y0 === undefined ? undefined : Y + y0 });
      // An edge, in the other stone, that has lost some of its teeth.
      const n = Math.round((hw * 2) / 4);
      for (let i = 0; i < n; i++) if (rng.chance(0.78)) { const x = -hw + 2 + i * 4 + (hw * 2 - n * 4) / 2; if (Math.abs(x) > 4.6) this.slab(x, Y + y1, z1 - 0.7, 3.9, rng.pick([0.5, 0.5, 1.1]), 1.5, S.dark, { wear: 0.6 }); }
    };
    // The first is in two halves, round the door.
    for (const e of [-1, 1]) this.mass(e * 16.7, (back + D) / 2, 22, D - back, Y + T[0]!, S.pale, { wear: 0.35 });
    this.mass(0, (back + D - 8) / 2, 11.6, D - 8 - back, Y + T[0]!, S.pale, { wear: 0.35 });
    tier(20, -22, T[0]! - 0.2, T[1]!); tier(13, -31, T[1]! - 0.2, T[2]!);
    for (const e of [-1, 1]) {
      this.flight(e * 12, D, 0, 5, Y + T[0]!, { to: Y, slope: 0.62 });
      this.mass(e * 15.1, D + 5.6, 1.2, 11.4, Y + 2.4, S.dark, { wear: 0.5 });
      this.mark(e * 21, Y + 1.2, D + 0.03, 0, 8.4, 4.6, e > 0 ? 'chart' : 'script');
      for (let i = 0; i < 3; i++) this.mark(e * (14.4 + i * 2.1), Y + T[0]! + 1.3, -21.97, 0, 1.5, 3.8, 'script');
    }
    for (const e of [-1, 1]) this.flight(e * 10.4, -22, 0, 5, Y + T[1]!, { to: Y + T[0]!, slope: 0.86 }); this.flight(0, -31, 0, 5.4, Y + T[2]!, { to: Y + T[1]!, slope: 0.86 });
    // The gate, with nothing on the other side of it but weather.
    const gz = -39, g = Y + T[2]!;
    this.mass(0, gz, 17, 8, g + 0.8, S.dark, { y0: g - 0.2, wear: 0.3 }); this.flight(0, gz + 4, 0, 5, g + 0.8, { to: g, slope: 0.7 });
    for (const e of [-1, 1]) { this.slab(e * 5.8, g + 0.7, gz, 3.4, 9.6, 3.6, S.pale, { wear: 0.45 }); this.slab(e * 5.8, g + 10.4, gz, 3.1, 4.2, 3.3, S.pale, { wear: 0.45, r: e * 0.05 }); this.mark(e * 5.8, g + 1.8, gz + 1.84, 0, 1.6, 7.6, 'script'); }
    this.slab(0, g + 14.7, gz, 17.4, 2.7, 4.2, S.pale, { wear: 0.5 });
    // Not resting on anything. It never was.
    this.slab(0, g + 18.3, gz, 8.6, 1.5, 3.4, S.dark, { wear: 0.35, r: 0.06 });
    this.crown = { x: 0, y: g + 7.4, z: gz, r: 0 };
    this.coffer(0, g + 0.8, gz, 0);
    const e = rng.chance(0.5) ? 1 : -1;
    this.cell(e * 37, 8, -e * Math.PI / 2, this.under(e * 37, 8, 9, 9)[1] + 0.1);
    this.lamp(-6.4, Y + T[2]!, -33, 1.4); this.lamp(6.4, Y + T[2]!, -33, 1.4); this.lamp(-13, Y + T[0]!, -14, 1.4); this.lamp(13, Y + T[0]!, -14, 1.4);
    for (const q of [-1, 1]) { this.mound(q * 30, rng.range(-42, -20), 6, 12, 4); this.wall(q * 20, -9, q * 20, 17, Y, 4, { ruin: 0.9 }); this.column(q * 14, 15.4, Y, 9, 1.05, { broken: rng.chance(0.5) ? rng.range(0.2, 0.7) : 1 }); }
    this.flight(0, 18, 0, 10, Y); this.rubble(18, 20, 8, 7); this.rubble(-24, -4, 8, 7, 2.2); this.litter(6, 38, 56);
  }

  /** Circles, for looking at circles. */
  private observatory() {
    const { Y, rng } = this, cz = -37.2, R = 16.6, H = 9.35, N = 17, way = rng.chance(0.5) ? 1 : -1;
    this.mass(0, -2, 37, 40, Y, S.pave, { wear: 0.3 });
    const drum = (rad: number, y0: number, y1: number, k: number) => { this.pieces.push({ t: 'drum', x: 0, y: y0, z: cz, r: 0, k, r0: rad, r1: rad * 0.985, h: y1 - y0, n: 40, wear: 0.35, broken: false }); this.stone.add({ x: 0, z: cz, hw: rad, y0, y1, round: true }); };
    const lo = this.under(0, cz, 34, 34)[0] - 1.5;
    // Cut back in front, where the door goes in.
    drum(R, lo, Y + H, S.pale); drum(R + 0.5, Y + H, Y + H + 0.7, S.dark); drum(9.6, Y + H + 0.6, Y + H + 1.5, S.dark);
    const top = Y + H + 0.7;
    // A way up round the outside, half a metre at a time.
    for (let i = 0; i < N; i++) { const a = Math.PI / 2 - way * (0.62 + i * 0.262), q = R + 1.6; this.mass(Math.cos(a) * q, cz + Math.sin(a) * q, 5.3, 4.2, Y + (i + 1) * 0.555, S.pale, { r: -a + Math.PI / 2, wear: 0.45 }); }
    // Their sky, in pieces.
    const y = top + 14.6;
    this.arc(0, y, cz, 14.5, 1.9, 1.7, rng.range(0.4, 0.7), rng.range(4.9, 5.5), 0.35, 0.16, 0, S.dark);
    this.arc(0, y - 1, cz, 11.4, 1.5, 1.3, rng.range(1.3, 1.9), rng.range(5.7, 6.7), -0.85, -0.28, 0.2, S.pale);
    this.spin.push({ x: 0, y: y - 2, z: cz, R: 7.6, w: 0.55, tilt: 0.5, rate: 0.06 }, { x: 0, y: y - 2, z: cz, R: 6.1, w: 0.4, tilt: 1.1, rate: -0.11 });
    this.crown = { x: 0, y: y - 2, z: cz, r: 1 };
    this.slab(0, top + 0.8, cz, 3.4, 2.2, 3.4, S.pale, { wear: 0.5 }); this.slab(0, top + 3, cz, 2.2, 3.4, 2.2, S.slab, { wear: 0.3, r: 0.3 });
    for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2 + 0.26; if (Math.sin(a) > 0.86) continue; this.column(Math.cos(a) * 14.6, cz + Math.sin(a) * 14.6, top, 5.4, 0.72, { broken: rng.chance(0.55) ? rng.range(0.15, 0.7) : 1 }); }
    this.coffer(0, top + 0.8, cz - 5.6, Math.PI);
    // Sighting stones, a long way out, each square to something that has moved since.
    for (let i = 0; i < 8; i++) { const a = 0.35 + (i / 7) * 2.45 + rng.range(-0.05, 0.05), d = rng.range(39, 50), x = Math.cos(a) * d, z = Math.sin(a) * d - 4, h = rng.range(6, 11.5); if (Math.abs(x) < 8) continue; this.mass(x, z, 2.6, 1.3, this.ground(x, z) + h, i % 3 ? S.pale : S.dark, { r: -a + Math.PI / 2, wear: 0.6 }); this.mark(x - Math.cos(a) * 0.68, this.ground(x, z) + 1.2, z - Math.sin(a) * 0.68, -a - Math.PI / 2, 1.3, h * 0.55, 'script'); }
    for (const e of [-1, 1]) { this.wall(e * 18, -8, e * 18, 17, Y, 5, { ruin: 0.75 }); this.lamp(e * 11.4, Y, 12); this.mark(e * 12.5, Y + 1.4, cz + Math.sqrt((R + 0.12) ** 2 - 12.5 ** 2), e * 0.86, 3.4, 5.6, e > 0 ? 'chart' : 'script'); }
    this.lamp(4, top + 0.8, cz + 5, 1.3); this.lamp(-4, top + 0.8, cz + 5, 1.3);
    this.cell(-way * 37, -12, way * Math.PI / 2, this.under(-way * 37, -12, 9, 9)[1] + 0.1);
    this.mound(way * 22, -46, 6, 9, 3); this.mound(-way * 20, 2, 4, 9, 2);
    this.flight(0, 18, 0, 10, Y); this.rubble(-way * 14, 24, 9, 8); this.litter(6, 36, 56);
  }

  /** The whole of what they knew, on edge. */
  private archive() {
    const { Y, rng } = this, N = 9, lean = rng.int(1, 7);
    this.mass(0, 2, 42, 32, Y, S.pave, { wear: 0.3 });
    this.mass(0, -27, 74, 30, Y - 0.02, S.pave, { wear: 0.4 });
    const fins: { x: number; z: number; r: number; a: number; h: number }[] = [];
    for (let i = 0; i < N; i++) {
      const a = (i / (N - 1) - 0.5) * 2.62, len = 17, near = Math.abs(a) < 0.35 ? 17.6 : 15.5, d = near + len / 2, x = Math.sin(a) * d, z = -5.5 - Math.cos(a) * d, h = 14 + 17 * Math.cos(a * 0.95) + rng.range(-2.2, 2.2);
      const f = { x, z, r: -a, a, h };
      fins.push(f);
      const c = Math.cos(f.r), s = Math.sin(f.r), at = (v: number): [number, number] => [x + v * s, z + v * c];
      // Three leaves to a slab, the outermost worn down furthest.
      for (const [v, w, k] of [[5.2, 6.6, 0.82 - rng.range(0, 0.3)], [-0.9, 5.8, 1], [-6.2, 4.8, 0.9 - rng.range(0, 0.35)]] as const) { const [px, pz] = at(v); if (i === lean && v > 5) { this.mass(px, pz, 2.3, w, Y + 3.2, S.pale, { r: f.r, wear: 0.8 }); continue; } this.mass(px, pz, 2.3, w, Y + h * k, i % 2 ? S.pale : S.dark, { r: f.r, wear: 0.42 }); }
      for (const e of [-1, 1]) { const u = e * 1.18; this.mark(x + u * c - 0.9 * s, Y + 1.6, z - u * s - 0.9 * c, f.r + (e * Math.PI) / 2, 4.6, Math.min(12, h * 0.6), rng.chance(0.25) ? 'chart' : 'script'); }
      const [fx, fz] = at(8.53); if (i !== lean) this.mark(fx, Y + 1.3, fz, f.r, 1.5, h * 0.42, 'script');
    }
    // One came down, and is being held up by its neighbour.
    const q = fins[lean]!, o = fins[lean + (q.a > 0 ? 1 : -1)]!, mx = (q.x * 0.6 + o.x * 0.4) + Math.sin(-q.r) * -11.6, mz = (q.z * 0.6 + o.z * 0.4) + Math.cos(q.r) * 11.6;
    this.rubble(mx, mz, 9, 5, 2.4);
    for (let i = 0; i + 1 < N; i++) {
      // Ways across, for whoever did the filing.
      const a = fins[i]!, b = fins[i + 1]!;
      for (const [y, v] of [[6.4, 1.5], [12.2, -2.5]] as const) {
        if (rng.chance(0.28)) continue;
        const ax = a.x + Math.sin(a.r) * v, az = a.z + Math.cos(a.r) * v, bx = b.x + Math.sin(b.r) * v, bz = b.z + Math.cos(b.r) * v;
        this.slab((ax + bx) / 2, Y + y, (az + bz) / 2, Math.hypot(bx - ax, bz - az) - 1.4, 0.7, 2.2, S.pave, { r: Math.atan2(-(bz - az), bx - ax), wear: 0.5 });
        if (y > 7 && this.coffers.length < 1) this.coffer((ax + bx) / 2, Y + y + 0.7, (az + bz) / 2, Math.atan2(-(bz - az), bx - ax));
      }
    }
    if (!this.coffers.length) this.coffer(fins[4]!.x, Y, fins[4]!.z - 10.4, Math.PI);
    const mid = fins[4]!; this.crown = { x: mid.x, y: Y + mid.h + 1.6, z: mid.z - 0.9, r: 0 };
    this.slab(mid.x, Y + mid.h + 2.6, mid.z - 0.9, 1.9, 2.4, 5, S.slab, { r: 0.12, wear: 0.3 });
    for (const e of [-1, 1]) { this.wall(e * 20.6, -4, e * 20.6, 17, Y, 6, { ruin: 0.8 }); this.lamp(e * 11, Y, 10); this.lamp(e * 13.5, Y, -12.4, 1.4); this.column(e * 12, 16, Y, 8, 1, { broken: rng.chance(0.6) ? rng.range(0.2, 0.7) : 1 }); this.mound(e * 24.4, rng.range(0, 12), 5, 8, 2.8); }
    const side = rng.chance(0.5) ? 35 : -35; this.cell(side, 18, 0, this.under(side, 18, 9, 9)[1] + 0.1);
    this.flight(0, 18, 0, 10, Y); this.litter(7, 40, 56);
  }

  /** Water used to come along the top, and be thanked for it. */
  private terraces() {
    const { Y, rng } = this, z = -27, W = 12.6, n = 8, gone = rng.pick([1, 5]), H = 13.4;
    this.mass(0, 4, 32, 36, Y, S.pave, { wear: 0.3 });
    for (let i = 0; i < n; i++) {
      const x = (i - (n - 1) / 2) * W, y = Y;
      this.arch(x, z, 0, y, W, H, 4.4, 7.6, 7.2, { wear: 0.45 });
      if (i === gone || i === gone + 1) { this.rubble(x, z + 7, 7, 5, 2.4); this.rubble(x, z - 7, 5, 5, 2.4); if (i === gone + 1) this.mass(x + W / 2 - 1.3, z, 2.6, 3.4, Y + H + 5.6, S.pale, { y0: Y + H, wear: 0.8 }); continue; }
      this.arch(x, z, 0, Y + H, W, 9.4, 3.4, 7.6, 4, { wear: 0.5 });
      // The channel.
      for (const e of [-1, 1]) this.slab(x, Y + H + 9.4, z + e * 1.5, W, 1.3, 0.8, S.pale, { wear: 0.6 });
    }
    this.pieces.push({ t: 'block', x: 0, y: Y + H - 0.3, z: z + 2.4, r: 0, k: S.dark, sx: n * W, sy: 0.7, sz: 0.9, wear: 0.5 });
    const cx = (gone > 2 ? -1.5 : 2.5) * W;
    this.coffer(cx, Y + H + 9.4, z, Math.PI / 2);
    this.crown = { x: cx, y: Y + H + 12.4, z, r: 0 };
    // Up inside the piers there is nothing. Up beside them there is this.
    const e0 = gone > 2 ? -1 : 1;
    this.flight(e0 * 20, z + 2.2, 0, 4.4, Y + H, { to: Y + 4.4, slope: 0.72 }); this.mass(e0 * 20, z + 16.5, 5, 3.6, Y + 4.4, S.pave);
    for (const e of [-1, 1]) {
      // Beds, one above the other, for something that needed looking after.
      for (const [x0, x1, h] of [[16, 22, 1.5], [22, 28.4, 3], [28.4, 35.4, 4.4]] as const) {
        this.mass(e * (x0 + x1) / 2, 7, x1 - x0, 30, Y + h, S.pale, { wear: 0.45 });
        this.pieces.push({ t: 'block', x: e * (x0 + x1 + 1.2) / 2, y: Y + h - 0.5, z: 7, r: 0, k: S.earth, sx: x1 - x0 - 1.8, sy: 0.66, sz: 28, wear: 0.9 });
        this.flight(e * x0, h > 2 ? 14 : 2, e > 0 ? -Math.PI / 2 : Math.PI / 2, 3, Y + h, { to: Y + h - 1.5, slope: 0.62 });
        for (let i = 0; i < 4; i++) if (rng.chance(0.75)) this.column(e * (x0 + 0.9), -6 + i * 8.6, Y + h, 4.6, 0.55, { broken: rng.chance(0.55) ? rng.range(0.2, 0.7) : 1, n: 8 });
      }
      this.wall(e * 35.9, -8, e * 35.9, 22, Y, 8, { ruin: 0.6 });
      this.lamp(e * 12.4, Y, 14); this.lamp(e * 25, Y + 3, 18, 1.4); this.mound(e * 39.6, rng.range(0, 14), 5, 11, 4);
      this.mark(e * 10.4, Y + 1.1, z + 2.24, 0, 2.6, 5.4, 'script'); this.mark(e * 15.97, Y + 0.14, 12, -e * Math.PI / 2, 6, 1.2, 'script');
    }
    this.cell(-e0 * 24, -44, 0, this.under(-e0 * 24, -44, 9, 9)[1] + 0.1);
    this.flight(0, 22, 0, 12, Y); this.litter(6, 42, 56);
  }
}

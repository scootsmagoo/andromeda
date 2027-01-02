import * as THREE from 'three';
import { TAU, type Rgb } from '../core/math';
import { Rng } from '../core/rng';
import { KEEPER_LABEL, type KeeperRole } from '../universe/keepers';
import { COUNTER, FRONT, STALL_LIGHT, stall } from './bazaar';
import { CARGO, buildHull } from './hulls';
import { device, pennant, statue } from './grim';
import { guardsman } from './legion';
import { K, STRIPS, type Kit, type Livery, type Signs } from './stationkit';

/**
 * The part of a station people walk on: a docking hall open to space at +Z and a glazed concourse
 * along its +X side. Deck level is y = 0. Every station has one, set into its own architecture.
 */
export const HALL = { w: 60, back: -90, mouth: 90, h: 40, open: 52, lintel: 32 } as const;
export const CON = { x0: 72, x1: 100, z: 108, h: 13 } as const;
const APRON = 150;
const DOORS = [-56, -4, 48] as const;
/** Pads: the first two are kept for visitors, the last two for local traffic. */
export const PADS = [[27, 36], [-27, 36], [27, -36], [-27, -36]] as const;

/** Solid thing on the deck, for walking into. */
export interface Block { x0: number; x1: number; z0: number; z1: number; y0: number; y1: number; /** How high it stops a shot, where that is less than what stops a walker. */ cover?: number }
export interface Rect { x0: number; x1: number; z0: number; z1: number }
export const FLOORS: readonly Rect[] = [
  { x0: -HALL.w, x1: HALL.w, z0: HALL.back, z1: HALL.mouth }, { x0: -55, x1: 55, z0: 60, z1: APRON - 1.2 },
  ...DOORS.map((z) => ({ x0: 55, x1: 77, z0: z - 4.6, z1: z + 4.6 })), { x0: CON.x0, x1: CON.x1 - 0.7, z0: -CON.z, z1: CON.z },
];
export interface Walk { x: number; z: number; dx: number; dz: number; len: number; /** Height, where there is more than one floor to choose from. */ y?: number; /** A job somebody has to be here doing: one person, always the same one, who does not wander off. */ post?: string; /** They do it sitting down. */ sit?: boolean }
interface Lamp { x: number; y: number; z: number; c: Rgb; p: number; r: number }
/** Soft dark patch under something: centre, half sizes, softness, strength. */
export interface Blob { x: number; z: number; w: number; d: number; soft: number; a: number }

const HELMET = guardsman().filter((q) => q.part === 2), BOOTS = guardsman().filter((q) => Math.abs(q.part ?? 0) === 1 && q.top < 0.48);
const SLATE: Rgb = [0.17, 0.175, 0.2], PLATE: Rgb = [0.1, 0.103, 0.118], BLACK: Rgb = [0.026, 0.027, 0.032], RED: Rgb = [1, 0.07, 0.035], COLD: Rgb = [0.78, 0.9, 1];
const FREIGHT: readonly Rgb[] = [[0.12, 0.13, 0.145], [0.16, 0.025, 0.02], [0.07, 0.074, 0.084], [0.2, 0.205, 0.215], [0.05, 0.052, 0.06]];
const WARM: Rgb = [1, 0.72, 0.42], COOL: Rgb = [0.86, 0.93, 1], GOLD: Rgb = [0.5, 0.31, 0.04];

/** What a deck aboard a ship does differently. */
export interface DeckFit { /** The -Z end of the concourse opens into the rest of the ship. */ open?: boolean; lifts?: string; shops?: string[]; /** Who keeps a counter in the hall, by the way through to the concourse, and who has a shop along it, nearest first. */ hall?: readonly KeeperRole[]; row?: readonly KeeperRole[]; /** What the signs say, where it is not the usual. */ names?: Partial<Record<KeeperRole, string>>; /** Nobody aboard is meant to feel at home: black plate, cold lamps, red lines, statues where the trees were. */ grim?: boolean }
/** A keeper's feet, the way they look, and where their customer stands. */
export interface DeckPost { role: KeeperRole; x: number; z: number; dx: number; dz: number; fx: number; fz: number }
/** Middle of the counters in the hall, and half the room between the crane post and the doorway. */
const BOOTH = { z: 36.35, half: 6.4 } as const;

export class Deck {
  readonly blocks: Block[] = [];
  readonly blobs: Blob[] = [];
  readonly walks: Walk[] = [];
  readonly posts: DeckPost[] = [];
  private lamps: Lamp[] = [];
  /** Fittings by 8 m slab along the deck. */
  private near: (Lamp[] | undefined)[] = [];
  private rng: Rng;
  readonly L: Livery;
  constructor(readonly k: Kit, house: Livery, readonly signs: Signs, seed: number, readonly name: string, readonly faction: number, private side: number, private fit: DeckFit = {}) {
    // Indoors the house paint is quieter: people have to live with it.
    const calm = (c: Rgb, t: number): Rgb => { const l = c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11; return [c[0] + (l * 1.08 - c[0]) * t, c[1] + (l - c[1]) * t, c[2] + (l * 0.92 - c[2]) * t]; };
    this.L = { ...house, alt: calm(house.alt, 0.6), main: calm(house.main, 0.5), trim: calm(house.trim, 0.25) };
    this.rng = new Rng(seed);
  }
  /** One thing on a station, and another aboard something built to frighten stations. */
  private or<T>(homely: T, grim: T): T { return this.fit.grim ? grim : homely; }
  private get gold(): Rgb { return this.or(GOLD, [0.42, 0.014, 0.01]); }
  private get tape(): number { return this.or<number>(K.hazard, K.metal); }
  private get warm(): Rgb { return this.or(WARM, COLD); }
  private get day(): Rgb { return this.or<Rgb>([1, 0.88, 0.7], COLD); }
  private get chalk(): Rgb { return this.or<Rgb>([0.5, 0.48, 0.42], [0.5, 0.52, 0.55]); }
  private solid(x: number, z: number, w: number, d: number, h: number, y0 = 0, soft = 0.7) {
    this.blocks.push({ x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2, y0, y1: y0 + h });
    if (y0 < 0.5) this.blobs.push({ x, z, w: w / 2, d: d / 2, soft, a: 0.72 });
  }
  private lamp(x: number, y: number, z: number, c: Rgb, p: number, r = 14) {
    this.lamps.push({ x, y, z, c, p, r });
  }
  /** Painted lines lie a finger's width above the plates. */
  private mark(col: Rgb, x0: number, z0: number, x1: number, z1: number, kind: number = K.paint) {
    this.k.mat(col, kind).quad([x0, 0.012, z1], [x1, 0.012, z1], [x1, 0.012, z0], [x0, 0.012, z0]);
  }
  private arc(col: Rgb, x: number, z: number, r0: number, r1: number, a0: number, a1: number, n: number, y = 0.013) {
    this.k.mat(col, K.paint).at(x, y, z, () => this.k.lathe([[r1, 0], [r0, 0]], n, { a0, a1 }));
  }
  private floorText(s: string, x: number, z: number, h: number, col: Rgb, ry = 0) {
    this.k.at(x, 0.016, z, () => this.k.text(this.signs, s, 0, 0, 0, h, col, 0.5), ry, -Math.PI / 2);
  }
  /** Post and rail along a line. */
  private rail(x0: number, z0: number, x1: number, z1: number, y = 0, glass = false) {
    const { k, L } = this, l = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(l / 2.2));
    k.mat(L.steel, K.metal);
    for (let i = 0; i <= n; i++) k.box(x0 + ((x1 - x0) * i) / n, y, z0 + ((z1 - z0) * i) / n, 0.07, 1.08, 0.07);
    k.rod([x0, y + 1.1, z0], [x1, y + 1.1, z1], 0.045, 7);
    for (const h of [0.38, 0.74]) k.rod([x0, y + h, z0], [x1, y + h, z1], 0.02, 5);
    if (glass) return;
    k.mat(this.gold, this.tape).bar([x0, y + 0.05, z0], [x1, y + 0.05, z1], 0.03, 0.16);
  }

  *build(): Generator<void, void> {
    const from = this.k.nv;
    this.hall();
    yield;
    this.pads();
    yield;
    yield* this.cargo();
    yield;
    this.plant();
    yield;
    this.booths();
    yield;
    yield* this.concourse();
    yield;
    yield* this.shops();
    yield;
    yield* this.furniture();
    yield;
    for (const l of this.lamps) for (let i = Math.floor((l.z - l.r) / 8); i <= Math.floor((l.z + l.r) / 8); i++) (this.near[i + 20] ??= []).push(l);
    for (let v = from; v < this.k.nv; v += 6000) {
      this.k.bake((x, y, z, nx, ny, nz, o) => this.light(x * this.side, y, z, nx * this.side, ny, nz, o), v, Math.min(this.k.nv, v + 6000));
      yield;
    }
  }

  /** Light reaching a point from every fitting, plus a cheap bounce. */
  private light(x: number, y: number, z: number, nx: number, ny: number, nz: number, o: Rgb) {
    const hall = x < 66, grim = this.fit.grim, tint: Rgb = grim ? [1.02, 1.12, 1.28] : [1, 0.93, 0.82];
    let r = 0, g = 0, b = 0;
    if (hall) {
      for (const sx of STRIPS) {
        const dx = sx - x, dy = 35 - y, dz = Math.max(-84, Math.min(84, z)) - z, d = Math.hypot(dx, dy, dz) + 0.1;
        const e = (Math.max(0, (dx * nx + dy * ny + dz * nz) / d + 0.12) * 78) / (d + 6);
        r += e * tint[0]; g += e * tint[1]; b += e * tint[2];
      }
      const deep = 1 - 0.3 * Math.max(0, (z - 70) / 20);
      const corner = 1 - 0.5 * Math.exp(-Math.min(60 - Math.abs(x), z + 90, 99) / 2.4) - 0.22 * Math.exp(-y / 1.5) * (1 - Math.max(ny, 0));
      const amb = (0.55 + 0.25 * ny) * Math.max(0.3, corner);
      r = (r + amb) * deep; g = (g + amb * 0.95) * deep; b = (b + amb * 0.92) * deep;
    } else {
      const inz = Math.abs(z) < CON.z + 0.5;
      const up = Math.max(0, (13 - y) / 13), corner = 1 - 0.5 * Math.exp(-Math.max(0, Math.min(x - 71.8, CON.z - Math.abs(z), 9)) / 1.3) * (1 - Math.abs(nx) * 0.4);
      const e = inz ? (1.55 + 1.5 * Math.max(ny, 0) + 0.35 * Math.max(-ny, 0)) * (0.8 + 0.2 * up) * corner : 1;
      if (grim) { r = e * 1.5; g = e * 1.6; b = e * 1.86; } else { r = e * 1.02; g = e * 0.9; b = e * 0.74; }
    }
    for (const l of this.near[Math.floor(z / 8) + 20] ?? []) {
      const dx = l.x - x, dy = l.y - y, dz = l.z - z, d2 = dx * dx + dy * dy + dz * dz;
      if (d2 > l.r * l.r) continue;
      const d = Math.sqrt(d2) + 0.05, f = 1 - d / l.r, e = (Math.max(0, (dx * nx + dy * ny + dz * nz) / d * 0.85 + 0.15) * l.p * f * f) / (1 + d2 * 0.22);
      r += e * l.c[0]; g += e * l.c[1]; b += e * l.c[2];
    }
    o[0] = r; o[1] = g; o[2] = b;
  }

  // ------------------------------------------------------------ the hall

  private hall() {
    const { k, L, rng } = this, W = HALL.w, B = HALL.back, F = HALL.mouth, H = HALL.h, D = F - B;
    k.mat(this.or<Rgb>([0.15, 0.155, 0.165], [0.052, 0.054, 0.062]), K.deck).sheet([-W, 0, F], [W * 2, 0, 0], [0, 0, -D], 3);
    // Lower walls in panels, upper walls in structure.
    const wall: Rgb = this.or<Rgb>([L.main[0] * 0.62, L.main[1] * 0.62, L.main[2] * 0.62], [0.115, 0.118, 0.135]), low: Rgb = this.or<Rgb>([0.13, 0.135, 0.145], [0.07, 0.072, 0.083]);
    k.mat(low, K.wall, 1).sheet([-W, 0, F], [0, 0, -D], [0, 9, 0], 4);
    k.mat(wall, K.wall, 2).sheet([-W, 9, F], [0, 0, -D], [0, H - 9, 0], 5);
    k.mat(low, K.wall, 3).sheet([-W, 0, B], [W * 2, 0, 0], [0, 9, 0], 4);
    k.mat(wall, K.wall, 4).sheet([-W, 9, B], [W * 2, 0, 0], [0, H - 9, 0], 5);
    // +X wall is pierced by the ways through to the concourse.
    let z = B;
    for (const d of [...DOORS, F + 4.6]) {
      k.mat(low, K.wall, 5).sheet([W, 0, z], [0, 0, d - 4.6 - z], [0, 9, 0], 3);
      if (d < F) k.sheet([W, 7, d - 4.6], [0, 0, 9.2], [0, 2, 0], 3);
      z = d + 4.6;
    }
    k.mat(wall, K.wall, 6).sheet([W, 9, B], [0, 0, D], [0, H - 9, 0], 5);
    k.mat([0.07, 0.072, 0.08], K.wall, 7).sheet([-W, H, B], [W * 2, 0, 0], [0, 0, D], 6);
    // Inner face of the lintel and the jambs.
    k.mat(wall, K.wall, 8).sheet([W, HALL.lintel, F], [-W * 2, 0, 0], [0, H - HALL.lintel, 0], 5);
    for (const s of [-1, 1]) {
      k.sheet([s > 0 ? W : -HALL.open, 0, F], [-(W - HALL.open), 0, 0], [0, HALL.lintel, 0], 4);
      k.mat(this.gold, this.tape).box(s * (HALL.open + 0.5), 0, F - 0.8, 1.2, HALL.lintel, 0.8);
      k.glow(this.or<Rgb>([1, 0.42, 0.1], [1, 0.07, 0.035]), 7).box(s * (HALL.open + 1.6), 1, F - 0.7, 0.35, HALL.lintel - 2, 0.3);
    }
    k.mat(this.gold, this.tape).box(0, HALL.lintel, F - 0.8, HALL.open * 2, 1.2, 0.8);

    // Portal frames carry the roof; between them run lights, ducts and cable trays.
    for (let i = 0; i <= 9; i++) {
      const fz = B + 2 + i * 19.4;
      for (const s of [-1, 1]) {
        k.mat(L.alt, K.metal, i).box(s * (W - 0.9), 0, fz, 1.8, 31, 2.2, 0.25);
        k.mat(L.steel, K.metal).toward([s * (W - 1.2), 28, fz], [s * (W - 13), H - 0.6, fz], (l) => k.box(0, 0, 0, 1.6, l, 1.8, 0.2));
        k.mat(this.gold, this.tape).box(s * (W - 0.9), 0.0, fz, 1.96, 1.8, 2.36, 0.25);
        k.glow(this.warm, 13).box(s * (W - 1.95), 5.2, fz, 0.16, 1.1, 0.5, 0.05);
        this.lamp(s * (W - 2.6), 5.6, fz, this.warm, 7, 12);
        this.solid(s * (W - 0.9), fz, 2.2, 2.6, 30);
      }
      k.mat(L.steel, K.metal).truss([-W + 1, H - 2.2, fz], [W - 1, H - 2.2, fz], 2.4, 0.3, 1.6);
    }
    for (const x of STRIPS) {
      k.mat([0.1, 0.1, 0.11], K.metal).box(x, 35.7, 0, 2.6, 0.5, 172);
      for (let i = 0; i < 9; i++) k.glow(this.or<Rgb>([1, 0.93, 0.82], COLD), 11).box(x, 35.5, -80 + i * 20, 1.8, 0.2, 16);
      for (let i = 0; i < 9; i++) k.mat(L.steel).rod([x, 36.2, -80 + i * 20], [x, H, -80 + i * 20], 0.07, 5);
    }
    for (const [x, r, c] of [[-54, 0.9, L.steel], [-51.6, 0.6, L.alt], [53.6, 1.1, L.steel], [51, 0.45, L.trim], [-30, 1.3, [0.2, 0.2, 0.21]], [30, 1.3, [0.2, 0.2, 0.21]]] as [number, number, Rgb][]) {
      k.mat(c, K.metal).rod([x, H - 3.4, B], [x, H - 3.4, F], r, 12);
      for (let i = 0; i < 12; i++) k.mat(L.dark).at(x, H - 3.4, B + 8 + i * 15, () => k.lathe([[r + 0.14, -0.3], [r + 0.14, 0.3]], 12), 0, Math.PI / 2);
    }

    // House band round the hall, wall ribs and big stencils.
    for (const s of [-1, 1]) {
      k.mat(L.trim, K.metal).box(s * (W - 0.06), 9, 0, 0.14, 1.1, F - B);
      for (let i = 0; i < 9; i++) {
        const z = B + 11.7 + i * 19.4;
        for (const o of [-4.6, 0, 4.6]) k.mat(L.steel, K.metal).box(s * (W - 0.3), 10.2, z + o, 0.6, 25, 0.45, 0.06);
        if (s > 0) { k.mat([0.18, 0.18, 0.19], K.radiator).box(W - 0.7, 20 + (i % 2) * 4, z, 1.3, 5.5, 7.5, 0.2); }
      }
    }

    // Back wall: the blast door to the works behind.
    k.mat(L.alt, K.hull, 11).box(0, 0, B + 0.7, 46, 24, 1.6, 0.5);
    k.mat(L.main, K.hull, 12).box(-10.6, 1, B + 1.5, 20.4, 21.6, 0.9, 0.3);
    k.box(10.6, 1, B + 1.5, 20.4, 21.6, 0.9, 0.3);
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) k.mat(L.steel, K.metal).box(s * 10.6, 3.4 + i * 5, B + 2, 18, 0.7, 0.5, 0.12);
    k.mat(this.gold, this.tape).box(0, 24, B + 0.9, 46, 1.3, 1.5);
    k.box(0, 0, B + 2.1, 41.4, 1.1, 0.3);
    if (!this.fit.grim) k.at(0, 13, B + 2.35, () => { k.text(this.signs, 'BAY 01', -10.6, 0, 0, 5.4, [1, 0.96, 0.88], 0.7); });
    for (const s of [-1, 1]) {
      k.glow(this.or<Rgb>([1, 0.4, 0.08], [1, 0.07, 0.035]), 14).box(s * 24.6, 25, B + 1, 1, 1, 1, 0.2);
      this.lamp(s * 24.6, 25, B + 3, this.or<Rgb>([1, 0.4, 0.08], [1, 0.07, 0.035]), 14, 16);
    }
    this.solid(0, B + 1, 46, 3, 24);
    // House name across the back, and the way out on the right.
    k.at(0, 31, B + 1.2, () => k.text(this.signs, this.name, 0, 0, 0, 4.4, L.light, 9, 96));
    this.lamp(0, 30, B + 6, L.light, 30, 30);

    // Control room on the -X wall, looking over the deck.
    k.mat(L.alt, K.metal, 13).box(-W + 3.5, 15, -8, 7, 1.2, 44, 0.4);
    k.box(-W + 3.5, 22.6, -8, 7.6, 1.4, 45, 0.4);
    k.mat(L.dark, K.glass).quad([-W + 6.2, 16.2, 13.6], [-W + 6.2, 16.2, -29.6], [-W + 7.3, 22.6, -29.6], [-W + 7.3, 22.6, 13.6]);
    for (let i = 0; i <= 12; i++) k.mat(L.steel).bar([-W + 6.2, 16.2, 13.6 - i * 3.6], [-W + 7.35, 22.6, 13.6 - i * 3.6], 0.18);
    for (let i = 0; i < 12; i++) { const y0 = 17 + rng.next() * 2; k.glow(i % 3 ? COOL : this.warm, i % 4 ? 1.6 : 3.4).quad([-W + 6.55, y0, 13 - i * 3.6], [-W + 6.55, y0, 10.6 - i * 3.6], [-W + 7.0, y0 + 2.6, 10.6 - i * 3.6], [-W + 7.0, y0 + 2.6, 13 - i * 3.6]); }
    k.at(-W + 7.4, 24.8, -8, () => k.text(this.signs, 'DECK CONTROL', 0, 0, 0, 1.7, COOL, 6), Math.PI / 2);
    // Catwalk under it, with a stair down to the deck.
    k.mat([0.2, 0.2, 0.21], K.radiator).box(-W + 2.6, 11.2, 8, 3.6, 0.25, 160);
    k.at(0, 11.45, 0, () => this.rail(-W + 4.3, -72, -W + 4.3, 88));
    for (let i = 0; i < 20; i++) k.mat(L.steel).bar([-W, 9, -70 + i * 8.2], [-W + 4.2, 11.2, -70 + i * 8.2], 0.16);
    k.mat(L.steel, K.metal);
    for (const x of [-W + 1.7, -W + 4.1]) k.bar([x, 0, -87], [x, 11.3, -73.4], 0.12, 0.34);
    for (let i = 0; i < 24; i++) k.box(-W + 2.9, 0.35 + i * 0.46, -86.6 + i * 0.555, 2.3, 0.06, 0.5);
    this.solid(-W + 2.9, -80, 2.8, 14.6, 11);

    // Doors, notices and pipework along both walls.
    for (const [z, s] of [[-62, 'STORES'], [-46, 'WORKSHOP 2'], [24, 'CREW'], [44, 'FIRE POINT'], [64, 'SUITS']] as const) this.door(-W, z, 1, s);
    for (const [z, s] of [[-78, 'POWER'], [22, 'CUSTOMS'], [72, 'MEDICAL']] as const) this.door(W, z, -1, s);
    for (const d of DOORS) this.portal(d);
    for (let i = 0; i < 46; i++) {
      const s = rng.chance(0.55) ? -1 : 1, z = rng.range(B + 6, F - 6), y = rng.range(1.2, 8), w = rng.range(0.5, 2.6), h = rng.range(0.4, 2.2);
      if (s > 0 && (DOORS.some((d) => Math.abs(d - z) < 8) || Math.abs(z - BOOTH.z) < 8)) continue;
      k.mat(rng.pick([L.steel, L.dark, L.alt, low, this.gold]), K.metal, i).box(s * (W - 0.18), y, z, rng.range(0.3, 0.8), h, w, 0.06);
      if (rng.chance(0.35)) k.glow(rng.pick([[0.3, 1, 0.5], [1, 0.5, 0.15], COOL] as Rgb[]), 5).box(s * (W - 0.55), y + h * 0.7, z, 0.12, 0.09, 0.16);
    }
    for (let i = 0; i < 9; i++) { const y = 9.6 + (i % 3) * 0.5; k.mat(i % 2 ? L.steel : L.trim, K.metal).rod([-W + 0.5, y - 0.8, B + 14 + i * 17], [-W + 0.5, y - 0.8, B + 30 + i * 17], 0.16, 7); }
  }

  private door(x: number, z: number, s: number, label: string) {
    const { k, L } = this;
    k.mat(L.alt, K.metal, z).box(x + s * 0.2, 0, z, 0.8, 4.1, 4.2, 0.18);
    k.mat([0.24, 0.245, 0.25], K.wall, z).box(x + s * 0.5, 0.1, z - 0.8, 0.4, 3.3, 1.55, 0.05);
    k.box(x + s * 0.5, 0.1, z + 0.8, 0.4, 3.3, 1.55, 0.05);
    k.mat(this.gold, this.tape).box(x + s * 0.62, 0.1, z, 0.24, 0.32, 3.2);
    k.glow([0.25, 1, 0.45], 6).box(x + s * 0.66, 1.5, z + 1.95, 0.1, 0.36, 0.2);
    k.glow(this.warm, 13).box(x + s * 0.7, 3.62, z, 0.2, 0.14, 2.6);
    k.at(x + s * 0.66, 4.7, z, () => k.text(this.signs, label, 0, 0, 0, 0.72, [1, 0.95, 0.85], 4), (s * Math.PI) / 2);
    this.lamp(x + s * 1.2, 3.5, z, this.warm, 10, 9);
    this.walks.push({ x: x + s * 2.4, z: z + 2.4, dx: s, dz: 0, len: 0 });
  }

  /** Wide way through the 12 m wall to the concourse. */
  private portal(z: number) {
    const { k, L } = this, W = HALL.w, X = CON.x0, w = 4.6;
    k.mat([0.24, 0.235, 0.225], K.tile).sheet([W, 0, z + w], [X - W, 0, 0], [0, 0, -w * 2], 1.6);
    const side: Rgb = [0.34, 0.325, 0.3];
    k.mat(side, K.wall, z).sheet([W, 0, z - w], [X - W, 0, 0], [0, 7, 0], 2);
    k.sheet([X, 0, z + w], [W - X, 0, 0], [0, 7, 0], 2);
    k.mat([0.2, 0.2, 0.2], K.wall, z).sheet([W, 7, z - w], [X - W, 0, 0], [0, 0, w * 2], 2);
    for (const x of [W - 0.2, X + 0.1]) {
      for (const s of [-1, 1]) k.mat(L.alt, K.metal, z).box(x, 0, z + s * (w + 0.4), 1.6, 7.6, 1.1, 0.25);
      k.box(x, 7, z, 1.6, 1.1, w * 2 + 1.9, 0.25);
    }
    for (let i = 0; i < 3; i++) { k.glow(this.day, 11).box(W + 2.4 + i * 3.6, 6.82, z, 0.5, 0.12, 6.4); this.lamp(W + 2.4 + i * 3.6, 6.4, z, this.day, 13, 10); }
    for (const s of [-1, 1]) k.glow(L.light, 5).box((W + X) / 2, 0.3, z + s * (w - 0.05), X - W, 0.08, 0.06);
    k.at(W - 1.1, 9.2, z, () => k.text(this.signs, 'CONCOURSE', 0, 0, 0, 1.5, L.light, 7), -Math.PI / 2);
    k.at(X + 1.0, 8.9, z, () => k.text(this.signs, 'DOCKS  1 - 4', 0, 0, 0, 1.0, [1, 0.95, 0.85], 6), Math.PI / 2);
    this.lamp(W - 3, 9, z, L.light, 9, 12);
    this.mark(this.chalk, 47, z - 0.12, W - 1, z + 0.12);
  }

  private pads() {
    const { k, L } = this, white: Rgb = this.or<Rgb>([0.5, 0.49, 0.46], this.chalk);
    // Two taxi lines and a walking lane by the wall.
    this.mark(this.gold, -0.3, HALL.back + 8, 0.3, HALL.mouth);
    for (const x of [-9, 9]) for (let z = -76; z < 90; z += 6) this.mark(white, x - 0.12, z, x + 0.12, z + 3.4);
    for (const s of [-1, 1]) { this.mark(white, s * 47 - 0.1, HALL.back + 6, s * 47 + 0.1, HALL.mouth - 2); }
    if (this.fit.grim) this.dread();
    this.mark(this.gold, -HALL.open, HALL.mouth - 5, HALL.open, HALL.mouth - 3.2, this.tape);
    PADS.forEach(([x, z], i) => {
      this.arc(this.gold, x, z, 13.2, 13.7, 0, TAU, 72);
      this.arc(white, x, z, 15.0, 15.2, 0, TAU, 72);
      for (let q = 0; q < 4; q++) this.arc(this.gold, x, z, 10.2, 10.45, q * (TAU / 4) + 0.25, q * (TAU / 4) + 1.32, 18);
      this.mark(this.gold, x - 0.2, z - 9.4, x + 0.2, z + 9.4);
      this.mark(this.gold, x - 5, z - 0.2, x + 5, z + 0.2);
      this.mark(this.gold, x - 14.8, z - 15.8, x - 9, z - 15.3);
      this.mark(this.gold, x + 9, z - 15.8, x + 14.8, z - 15.3);
      this.floorText(`${i + 1}`, x - 9.8, z + 11.6, 4.2, white);
      // Fittings sunk in the plates: tie-downs, service hatch, edge lights.
      for (let q = 0; q < 16; q++) {
        const a = ((q + 0.5) / 16) * TAU, px = x + Math.cos(a) * 14.35, pz = z + Math.sin(a) * 14.35;
        k.mat(L.dark, K.metal).at(px, 0, pz, () => k.lathe([[0.34, 0], [0.3, 0.07], [0.2, 0.09]], 10));
        k.glow(q % 4 ? [0.35, 0.65, 1] : L.light, 12).at(px, 0, pz, () => k.lathe([[0.2, 0.085], [0, 0.1]], 10));
        this.lamp(px, 0.7, pz, q % 4 ? [0.35, 0.65, 1] : L.light, 2.2, 4);
      }
      for (const [a, b] of [[-5.5, -6], [5.5, -6], [-5.5, 6.5], [5.5, 6.5]] as const) k.mat([0.09, 0.09, 0.095], K.metal).at(x + a, 0.014, z + b, () => k.lathe([[0.42, 0], [0, 0.004]], 12));
      k.mat([0.1, 0.1, 0.105], K.metal).quad([x + 6.6, 0.013, z + 2], [x + 9, 0.013, z + 2], [x + 9, 0.013, z - 2], [x + 6.6, 0.013, z - 2]);
      // Fuel and power pedestal, hose coiled on its side.
      const px = x + (x > 0 ? 16.8 : -16.8), pz = z - 8;
      k.mat(L.alt, K.metal, i).box(px, 0, pz, 1.7, 2.5, 2.6, 0.18);
      k.mat(L.main, K.hull, i).box(px, 2.5, pz, 1.4, 0.5, 2.2, 0.15);
      k.at(px + (x > 0 ? -0.88 : 0.88), 1.9, pz, () => k.text(this.signs, `P${i + 1}`, 0, 0, 0, 0.7, [0.4, 1, 0.6], 4), x > 0 ? -Math.PI / 2 : Math.PI / 2);
      for (let q = 0; q < 3; q++) k.mat([0.02, 0.02, 0.022], K.metal).at(px, 1.05, pz + 1.42 + q * 0.13, () => k.lathe([[0.62, -0.06], [0.7, 0], [0.62, 0.06], [0.5, 0.06], [0.5, -0.06], [0.62, -0.06]], 18), 0, Math.PI / 2);
      this.solid(px, pz, 1.8, 3.2, 3);
      this.walks.push({ x: px + (x > 0 ? 1.8 : -1.8), z: pz, dx: x > 0 ? -1 : 1, dz: 0, len: 0 });
    });
  }

  /** What a hangar has instead of a welcome. */
  private dread() {
    const { k } = this, W = HALL.w, B = HALL.back;
    for (const s of [-1, 1]) {
      // Two of them keep the blast door, and have not been relieved yet.
      k.mat(PLATE, K.hull, s).box(s * 35, 0, B + 7, 11, 3, 10, 0.3); k.mat(BLACK, K.hull, s).box(s * 35, 3, B + 7, 9, 1, 8.4, 0.2); k.glow(RED, 8).box(s * 35, 2.6, B + 12.03, 11, 0.16, 0.08); k.box(s * 35, 3.8, B + 11.23, 9, 0.1, 0.08); this.solid(s * 35, B + 7, 11, 10, 4, 0, 1.4);
      statue(k, s * 35, 4, B + 7, 23, Math.PI); this.lamp(s * 27, 24, B + 22, COLD, 240, 34); this.lamp(s * 42, 8, B + 18, RED, 50, 18);
      pennant(k, s * 51, 31, B + 0.6, 6, 18, 0);
      for (let i = 0; i < 8; i++) if (s > 0 || Math.abs(i * 19.4 - 68 + 8) > 24) pennant(k, s * (W - 0.8), 29.5, B + 21.4 + i * 19.4, 4.4, 12, -s * Math.PI / 2);
      k.glow(RED, 5); for (const x of [17.4, 0.75]) k.quad([s * x - 0.1, 0.014, HALL.mouth - 6], [s * x + 0.1, 0.014, HALL.mouth - 6], [s * x + 0.1, 0.014, B + 14], [s * x - 0.1, 0.014, B + 14]);
      k.glow(RED, 7).box(s * (W - 0.12), 8.8, 0, 0.1, 0.16, HALL.mouth - B);
    }
    k.at(0, 13, B + 2.5, () => { k.mat(BLACK, K.hull).at(0, 0, 0, () => k.lathe([[9.2, 0], [9.2, 0.3], [0, 0.3]], 48), 0, Math.PI / 2); k.at(0, 0, 0.35, () => device(k, 7, 1.5)); }); this.lamp(0, 13, B + 9, RED, 60, 18);
  }
  private crate(x: number, z: number, w: number, h: number, d: number, col: Rgb, y = 0) {
    const { k, L } = this;
    k.mat(col, K.box, x + z).box(x, y + 0.14, z, w, h - 0.14, d, 0.05);
    k.mat(L.dark, K.metal);
    for (const s of [-1, 1]) { k.box(x, y, z + s * d * 0.32, w * 0.96, 0.15, 0.2); for (const t of [-1, 1]) k.box(x + s * (w / 2 - 0.04), y + 0.1, z + t * (d / 2 - 0.04), 0.16, h - 0.08, 0.16); }
    this.solid(x, z, w, d, h, y, 0.5);
  }

  private *cargo(): Generator<void, void> {
    const { k, L, rng } = this;
    // Long containers stacked at the back corners, small freight along the walls.
    if (!this.fit.grim) for (const [cx, n] of [[-38, 3], [40, 4]] as const) for (let i = 0; i < n; i++) {
      const up = i > 1;
      this.crate(cx + (up ? Math.sign(cx) * 3 : 0), -84.6 + (i % 2) * 3.1, 12.2, 2.75, 2.9, rng.pick(this.or(CARGO, FREIGHT)), up ? 2.76 : 0);
    }
    const lots: [number, number][] = [[-43, -56], [-43, 8], [-43, 58], [43, -14], [43, 66], [43, -70], [0, -72]];
    for (const [x, z] of lots) {
      yield;
      const n = rng.int(4, 8);
      for (let i = 0; i < n; i++) {
        const s = rng.range(1, 2.2), px = x + ((i % 3) - 1) * 2.5 * (Math.abs(x) > 1 ? 0.92 : 1.6), pz = z + (Math.floor(i / 3) - 1) * 2.6;
        this.crate(px, pz, s, s * rng.range(0.7, 1), s * rng.range(0.8, 1.15), rng.pick(this.or(CARGO, FREIGHT)));
        if (rng.chance(0.3)) this.crate(px + rng.range(-0.1, 0.1), pz, s * 0.6, s * 0.5, s * 0.6, rng.pick(this.or(CARGO, FREIGHT)), s * 0.95);
      }
      this.mark(this.chalk, x - 4.6, z + 4.3, x + 4.6, z + 4.42);
      this.mark(this.chalk, x - 4.6, z - 4.42, x + 4.6, z - 4.3);
    }
    // Drums.
    for (const [x, z] of [[-55, -18], [54.6, 13], [54.6, -26], [-55, 74]] as const) for (let i = 0; i < 5; i++) {
      const px = x + (i % 2) * 0.9, pz = z + Math.floor(i / 2) * 0.95, c = rng.pick([L.trim, this.gold, [0.08, 0.12, 0.16], L.alt] as Rgb[]);
      k.mat(c, K.metal, i).at(px, 0, pz, () => k.lathe([[0.4, 0], [0.4, 0.38], [0.43, 0.4], [0.4, 0.42], [0.4, 0.78], [0.43, 0.8], [0.4, 0.82], [0.4, 1.15], [0.37, 1.18], [0.37, 1.13], [0, 1.13]], 14));
      this.solid(px, pz, 0.84, 0.84, 1.18, 0, 0.35);
    }
    yield;
    // One local shuttle up on the workshop cradle with its panels open.
    const h = buildHull('shuttle', this.faction, 1);
    k.merge(h.geo, new THREE.Matrix4().makeRotationY(0.55).setPosition(-2, h.feet, -58));
    this.blocks.push({ x0: -9, x1: 5, z0: -67, z1: -49, y0: 0, y1: 5 });
    this.blobs.push({ x: -2, z: -58, w: 5.4, d: 7, soft: 4.5, a: 0.8 });
    for (const [x, z] of [[-9.5, -52], [6.5, -55], [-11.5, -63]] as const) this.trolley(x, z);
    // Lifting frame above the shuttle.
    k.mat(this.or(GOLD, PLATE), K.metal);
    for (const s of [-1, 1]) { k.box(-2 + s * 9, 0, -58, 0.7, 8.4, 0.7, 0.1); k.box(-2 + s * 9, 0, -58, 0.9, 0.5, 5, 0.1); this.solid(-2 + s * 9, -58, 0.9, 5, 8); }
    k.box(-2, 8.2, -58, 19.4, 0.9, 0.8, 0.1);
    k.mat(L.dark).box(-1, 7.4, -58, 1.3, 1, 1.1, 0.1);
    k.rod([-1, 7.4, -58], [-1, 5.2, -58], 0.04, 5);
  }

  private trolley(x: number, z: number) {
    const { k, L, rng } = this;
    k.mat(rng.pick([[0.24, 0.05, 0.03], L.alt] as Rgb[]), K.metal, x).box(x, 0.3, z, 1.5, 0.95, 0.8, 0.06);
    k.mat(L.steel, K.metal).box(x, 1.25, z, 1.6, 0.06, 0.9);
    for (let i = 0; i < 3; i++) k.mat(L.dark).box(x, 0.42 + i * 0.27, z + 0.41, 1.3, 0.03, 0.03);
    for (const s of [-0.6, 0.6]) for (const t of [-0.3, 0.3]) k.mat(L.dark).at(x + s, 0.14, z + t, () => k.lathe([[0.14, -0.05], [0.14, 0.05]], 8), 0, 0, Math.PI / 2);
    k.glow(COOL, 2.4).at(x - 0.4, 1.32, z, () => k.box(0, 0, 0, 0.5, 0.34, 0.03), 0.3, -0.3);
    this.solid(x, z, 1.7, 1, 1.4, 0, 0.4);
    this.walks.push({ x: x + 0.3, z: z + 1.3, dx: 0, dz: -1, len: 0 });
  }

  /** Bridge crane, loader, light masts, stairs: things with wheels and motors. */
  private plant() {
    const { k, L } = this, W = HALL.w;
    for (const s of [-1, 1]) { k.mat(L.steel, K.metal).box(s * (W - 2.4), 31, 0, 1.1, 1.4, 178, 0.15); k.mat(this.gold, this.tape).box(s * (W - 2.95), 31.2, 0, 0.1, 0.9, 178); }
    const cz = -2;
    k.mat(this.or<Rgb>([0.42, 0.26, 0.035], [0.09, 0.093, 0.105]), K.hull, 3).box(0, 31.6, cz - 3, W * 2 - 5, 2.4, 1.3, 0.12);
    k.box(0, 31.6, cz + 3, W * 2 - 5, 2.4, 1.3, 0.12);
    for (const s of [-1, 1]) k.mat(L.dark).box(s * (W - 3), 31, cz, 2.4, 2.2, 9.6, 0.2);
    k.mat(L.dark, K.metal).box(4, 33.8, cz, 6, 1.6, 8.4, 0.2);
    k.mat(L.alt, K.metal).box(4, 30, cz, 4, 1.7, 3.8, 0.2);
    for (const [a, b] of [[-1.2, -0.7], [1.2, -0.7], [-1.2, 0.7], [1.2, 0.7]] as const) k.mat([0.03, 0.03, 0.032]).rod([4 + a, 30, cz + b], [4 + a * 3.4, 19.4, cz + b * 1.6], 0.05, 5);
    k.mat(this.or<Rgb>([0.42, 0.26, 0.035], [0.09, 0.093, 0.105]), K.metal).box(4, 19, cz, 12, 0.5, 2.7, 0.08);
    k.mat(this.or(CARGO, FREIGHT)[2]!, K.box, 4).box(4, 16.1, cz, 12.2, 2.8, 2.9, 0.06);
    k.glow(this.or<Rgb>([1, 0.42, 0.08], [1, 0.07, 0.035]), 14).box(-4, 34, cz, 0.6, 0.6, 0.6, 0.1);

    // Loader parked by the freight.
    for (const [x, z, r] of [[-37, 62, 0.4], [38, -58, 2.6]] as const) {
      k.at(x, 0, z, () => {
        k.mat(this.or<Rgb>([0.42, 0.26, 0.035], [0.09, 0.093, 0.105]), K.hull, 1).box(0, 0.7, 0.6, 2, 1.3, 3.4, 0.2);
        k.mat(L.dark, K.metal).box(0, 2, 1.6, 1.8, 0.7, 1.4, 0.15);
        for (const s of [-0.85, 0.85]) { k.mat(L.steel).box(s, 1.9, -0.7, 0.1, 1.9, 0.1); k.box(s, 1.9, 1, 0.1, 1.9, 0.1); }
        k.mat(L.dark).box(0, 3.75, 0.15, 2, 0.12, 2, 0.05);
        k.mat([0.05, 0.05, 0.055]).box(0, 1.9, 0.6, 0.8, 0.9, 0.7, 0.15);
        for (const s of [-0.5, 0.5]) { k.mat(L.steel).box(s, 0.2, -1.4, 0.14, 4.4, 0.2); k.box(s, 0.25, -2.7, 0.2, 0.1, 2.5); }
        k.mat(L.dark).box(0, 1.1, -1.55, 1.7, 0.9, 0.1);
        for (const s of [-1.05, 1.05]) for (const t of [-0.7, 1.7]) k.mat([0.025, 0.025, 0.027], K.metal).at(s, 0.55, t, () => k.lathe([[0.2, -0.2], [0.5, -0.2], [0.55, -0.12], [0.55, 0.12], [0.5, 0.2], [0.2, 0.2]], 14), 0, 0, Math.PI / 2);
        k.glow(this.or<Rgb>([1, 0.5, 0.1], [1, 0.07, 0.035]), 12).box(0, 3.87, 0.2, 0.25, 0.2, 0.25);
      }, r);
      this.solid(x, z, 3.4, 4.6, 3.6, 0, 1.2);
    }
    // Boarding stairs waiting between pads.
    for (const [x, z] of [[45, 12], [-44, 30]] as const) {
      k.mat(L.main, K.metal);
      for (let i = 0; i < 9; i++) k.box(x, 0.2 + i * 0.3, z + 1.8 - i * 0.36, 1.5, 0.07, 0.4);
      for (const s of [-0.8, 0.8]) { k.mat(L.trim).bar([x + s, 0.2, z + 2], [x + s, 2.9, z - 1.3], 0.08, 0.26); k.mat(L.steel).rod([x + s, 1.2, z + 2], [x + s, 3.9, z - 1.3], 0.035, 6); k.box(x + s, 0, z - 1.4, 0.12, 3.9, 0.12); }
      k.mat(L.dark).box(x, 0.1, z - 0.6, 1.9, 0.2, 2.6, 0.05);
      this.solid(x, z, 1.9, 4, 2.9, 0, 0.8);
    }
    // Portable work lights.
    for (const [x, z, f] of [[-13, -46, 0.8], [11, -68, 3.6], [46, 52, 4.4]] as const) {
      k.mat(this.gold, K.metal).rod([x, 0.2, z], [x, 4.6, z], 0.06, 6);
      for (let i = 0; i < 3; i++) k.rod([x, 0.9, z], [x + Math.cos(i * 2.094) * 0.9, 0, z + Math.sin(i * 2.094) * 0.9], 0.035, 5);
      k.at(x, 4.6, z, () => { for (const s of [-0.5, 0.5]) { k.mat(L.dark).box(s, -0.25, 0.1, 0.8, 0.55, 0.3, 0.05); k.glow([1, 0.96, 0.9], 30).quad([s - 0.34, -0.18, 0.26], [s + 0.34, -0.18, 0.26], [s + 0.34, 0.22, 0.26], [s - 0.34, 0.22, 0.26]); } }, f);
      this.lamp(x + Math.sin(f) * 1.2, 4.4, z + Math.cos(f) * 1.2, [1, 0.96, 0.9], 42, 19);
      this.solid(x, z, 0.8, 0.8, 4, 0, 0.6);
    }
    // Cones.
    for (const [x, z] of [[12, -48], [-14, -56], [-13.4, -64], [10, -62], [40, 14], [47.6, 8]] as const) { k.mat(this.or<Rgb>([0.5, 0.13, 0.02], [0.4, 0.014, 0.01]), K.metal).box(x, 0, z, 0.42, 0.05, 0.42); k.at(x, 0.05, z, () => { k.lathe([[0.16, 0], [0.11, 0.26]], 10); k.mat([0.6, 0.6, 0.58]).lathe([[0.11, 0.26], [0.08, 0.42]], 10); k.mat(this.or<Rgb>([0.5, 0.13, 0.02], [0.4, 0.014, 0.01])).lathe([[0.08, 0.42], [0.03, 0.68], [0, 0.69]], 10); }); }
    this.walks.push({ x: -49.8, z: -66, dx: 0, dz: 1, len: 140 }, { x: 50, z: 80, dx: 0, dz: -1, len: 138 }, { x: 14, z: 72, dx: -1, dz: 0, len: 28 }, { x: -10, z: 8, dx: 1, dz: 0, len: 20 });
  }

  // ------------------------------------------------------------ people with something to sell

  /** A counter with somebody behind it, looking along `s` in x. */
  private keep(role: KeeperRole, x: number, z: number, s: 1 | -1, hw: number, back: number, shell: boolean) {
    const { k } = this;
    k.at(x, 0, z, () => {
      const f = stall(k, this.signs, this.L, role, { hw, back, shell, label: this.fit.names?.[role], faction: this.faction, seed: this.posts.length + this.faction });
      for (const q of f.solids) { this.solid(x + s * q.z, z - s * q.x, q.d, q.w, shell && q === f.solids[0] ? 3.6 : q.h, 0, 0.6); this.blocks[this.blocks.length - 1]!.cover = q.h; }
      for (const l of f.lamps) this.lamp(x + s * l.z, l.y, z - s * l.x, l.c, l.p, l.r);
    }, (s * Math.PI) / 2);
    this.posts.push({ role, x, z, dx: s, dz: 0, fx: x + s * FRONT, fz: z });
  }
  private booths() {
    const roles = this.fit.hall ?? ['market', 'work'], w = (BOOTH.half * 2) / roles.length, X = HALL.w - 1.75;
    roles.forEach((role, i) => {
      const z = BOOTH.z + (i - (roles.length - 1) / 2) * w;
      this.keep(role, X, z, -1, w / 2 - 0.12, 1.6, true);
      this.lamp(X - COUNTER - 1.2, 4.2, z, STALL_LIGHT[role], 9, 8);
    });
    // A painted apron, so that nobody parks there.
    this.mark(this.chalk, X - 5.2, BOOTH.z - BOOTH.half, X - 5.08, BOOTH.z + BOOTH.half);
    for (const s of [-1, 1]) this.mark(this.chalk, X - 5.2, BOOTH.z + s * BOOTH.half - 0.06, X - COUNTER, BOOTH.z + s * BOOTH.half + 0.06);
  }

  // ------------------------------------------------------------ the concourse

  private *concourse(): Generator<void, void> {
    const { k, L } = this, X = CON.x0, E = CON.x1, Z = CON.z, H = CON.h;
    k.mat(this.or<Rgb>([0.27, 0.26, 0.24], [0.055, 0.056, 0.064]), K.tile).sheet([X, 0, Z], [E - X, 0, 0], [0, 0, -Z * 2], 2);
    // An inlaid path along the glass, in house colours.
    for (const x of [91.4, 80.6]) this.markC(this.or<Rgb>([L.alt[0] * 0.6, L.alt[1] * 0.6, L.alt[2] * 0.6], [0.13, 0.133, 0.15]), x, 0.35);
    if (this.fit.grim) { k.glow(RED, 3.6); for (const x of [90.9, 81.1]) k.quad([x - 0.06, 0.014, Z], [x + 0.06, 0.014, Z], [x + 0.06, 0.014, -Z], [x - 0.06, 0.014, -Z]); }
    const wall: Rgb = this.or<Rgb>([0.4, 0.38, 0.35], SLATE);
    k.mat(this.or<Rgb>([0.3, 0.29, 0.275], PLATE), K.wall, 21).sheet([X, H, -Z], [E - X, 0, 0], [0, 0, Z * 2], 3);
    yield;
    // Gallery floor above the shops, lit behind glass.
    k.mat(wall, K.wall, 22).sheet([X, 7.6, Z], [0, 0, -Z * 2], [0, H - 7.6, 0], 3);
    for (let i = 0; i < 30; i++) {
      const z = -Z + 6 + i * 7;
      if (this.rng.chance(0.7)) { k.glow(this.rng.pick(this.or<Rgb[]>([WARM, [1, 0.86, 0.66], COOL], [RED, COLD, COLD])), this.rng.range(0.8, 2.6)).quad([X + 0.05, 9.5, z + 2.4], [X + 0.05, 9.5, z - 2.4], [X + 0.05, 11.9, z - 2.4], [X + 0.05, 11.9, z + 2.4]); }
      else k.mat(L.dark, K.glass).quad([X + 0.05, 9.5, z + 2.4], [X + 0.05, 9.5, z - 2.4], [X + 0.05, 11.9, z - 2.4], [X + 0.05, 11.9, z + 2.4]);
      k.mat(L.alt, K.metal).box(X + 0.15, 9.2, z, 0.4, 0.3, 5.4);
      k.box(X + 0.15, 11.9, z, 0.4, 0.25, 5.4);
      for (const s of [-2.6, -0.85, 0.85, 2.6]) k.box(X + 0.12, 9.4, z + s, 0.26, 2.6, 0.12);
    }
    for (const s of [-1, 1]) {
      if (s < 0 && this.fit.open) continue;
      k.mat(wall, K.wall, 23).sheet([s < 0 ? X : E, 0, s * Z], [(E - X) * -s, 0, 0], [0, H, 0], 2.5);
      // Lifts at each end.
      k.at(86, 0, s * (Z - 0.1), () => {
        for (const x of [-7, 0, 7]) {
          k.mat(L.alt, K.metal, x).box(x, 0, 0.2, 5.2, 5.4, 0.9, 0.2);
          k.mat(this.or<Rgb>([0.42, 0.41, 0.4], [0.2, 0.205, 0.225]), K.metal).box(x - 1.05, 0.1, 0.45, 2.05, 4.2, 0.6, 0.05); k.box(x + 1.05, 0.1, 0.45, 2.05, 4.2, 0.6, 0.05);
          k.glow(L.light, 6).box(x, 4.7, 0.7, 2, 0.24, 0.08);
          k.glow(this.day, 10).box(x, 5.5, 0.6, 4.6, 0.12, 0.3);
        }
        k.text(this.signs, s < 0 ? 'LIFTS TO WHEEL AND QUARTERS' : this.fit.lifts ?? 'LIFTS TO UPPER DOCKS', 0, 7.4, 0.3, 1.1, [1, 0.95, 0.85], 5, 24);
        for (const x of [-7, 0, 7]) this.lamp(86 + x, 5, s * (Z - 2), this.day, 11, 11);
      }, s < 0 ? 0 : Math.PI);
      this.walks.push({ x: 86, z: s * (Z - 4), dx: 0, dz: s, len: 0 });
    }
    // The great window: leaning ribs, a sill to sit on, and a rail.
    for (let i = 0; i <= 24; i++) {
      const z = -Z + i * 9, big = i % 2 === 0;
      k.mat(L.alt, K.metal, i).toward([E - 0.5, 0, z], [E - 0.9, H + 0.2, z], (l) => k.box(0, 0, 0, big ? 1.5 : 0.6, l, big ? 1.1 : 0.4, 0.12));
      if (big) {
        k.mat(L.alt, K.metal, i).toward([E - 1, 8.6, z], [E - 6.4, H, z], (l) => k.box(0, 0, 0, 0.8, l, 0.7, 0.1));
        k.glow(L.light, 9).box(E - 1.35, 0.5, z, 0.14, 0.5, 0.4);
        this.lamp(E - 2, 1, z, L.light, 6, 7);
        this.blocks.push({ x0: E - 1.7, x1: E, z0: z - 0.7, z1: z + 0.7, y0: 0, y1: H });
      }
    }
    for (const [y, h] of [[0, 0.62], [4.7, 0.16], [8.9, 0.16], [H - 0.5, 0.6]] as const) k.mat(L.alt, K.metal, y).box(E - 0.45, y, 0, y ? 0.5 : 1.1, h, Z * 2, 0.06);
    k.mat(this.or<Rgb>([0.21, 0.13, 0.07], BLACK), K.metal).box(E - 1.15, 0.45, 0, 0.8, 0.09, Z * 2, 0.03);
    this.blocks.push({ x0: E - 1.5, x1: E, z0: -Z, z1: Z, y0: 0, y1: 0.62 });
    this.rail(E - 2.4, -Z + 1, E - 2.4, Z - 1, 0, true);
    this.blocks.push({ x0: E - 2.5, x1: E, z0: -Z, z1: Z, y0: 0, y1: 1.1 });
    // Coffered ceiling with warm panels: the pattern is mirrored in the floor shader.
    for (let i = -8; i <= 8; i++) {
      const z = i * 12;
      k.mat(L.alt, K.metal, i).box(86, H - 1.1, z + 6, E - X - 1, 1.1, 0.7, 0.12);
      k.mat([0.12, 0.12, 0.12], K.metal).box(86, H - 0.75, z, 8, 0.6, 5.6, 0.1);
      k.glow(this.day, 6.5).box(86, H - 0.85, z, 6.8, 0.1, 4.4);
      this.lamp(86, H - 1.4, z, this.day, 34, 17);
    }
    for (const x of [77.5, 94.5]) k.mat(L.steel, K.metal).rod([x, H - 1.6, -Z], [x, H - 1.6, Z], 0.14, 7);
    // Banners.
    for (let i = 0; i < 8; i++) {
      const z = -84 + i * 24;
      if (this.fit.grim) { for (const q of [0, Math.PI]) pennant(k, 86, H - 1.7, z + (q ? -0.1 : 0.1), 2.6, 4.2, q); continue; }
      k.mat(L.steel).rod([84, H - 1.7, z], [88, H - 1.7, z], 0.05, 6);
      k.mat(i % 2 ? L.trim : L.alt, K.metal, i).box(86, H - 5.4, z, 3.2, 3.7, 0.05);
    }
    this.walks.push({ x: 82.4, z: -96, dx: 0, dz: 1, len: 192 }, { x: 89.6, z: 98, dx: 0, dz: -1, len: 192 }, { x: 95.6, z: -90, dx: 0, dz: 1, len: 80 }, { x: 77.4, z: 40, dx: 0, dz: -1, len: 36 });
  }
  private markC(col: Rgb, x: number, w: number) {
    this.k.mat(col, K.tile).sheet([x - w, 0.008, CON.z], [w * 2, 0, 0], [0, 0, -CON.z * 2], 4);
  }

  /** Shopfronts let into the wall between the doorways. */
  private *shops(): Generator<void, void> {
    const { k, L, rng } = this, X = CON.x0, Z = CON.z, D = 7;
    const trades = this.fit.shops ?? (rng.chance(0.5) ? ['Noodles', 'Star Charts', 'Lamp Oil and Tea', 'Suit Repair', 'Barber', 'Seeds', 'Last Orders', 'Parts, Used'] : ['Tea House', 'Outfitters', 'Post Office', 'Bakery', 'Spares', 'Letters Home', 'Quiet Bar', 'Curios']);
    const edges = [-Z, ...DOORS.flatMap((d) => [d - 5.2, d + 5.2]), Z];
    const plots: { z: number; w: number }[] = [];
    for (let i = 0; i < edges.length; i += 2) { const a = edges[i]!, b = edges[i + 1]!, m = Math.max(1, Math.round((b - a) / 13)), w = (b - a) / m; for (let j = 0; j < m; j++) plots.push({ z: a + (j + 0.5) * w, w }); }
    // Keepers have the shops nearest the door that visitors come in by.
    const roles = new Map(plots.slice().sort((p, q) => Math.abs(p.z - DOORS[2]) - Math.abs(q.z - DOORS[2])).map((p, i) => [p, (this.fit.row ?? ['arms', 'yard', 'hunt', 'groups'])[i]] as const));
    let n = 0;
    for (const plot of plots) {
      yield;
      const { z, w } = plot, half = w / 2 - 0.7, role = roles.get(plot), name = role ? this.fit.names?.[role] ?? KEEPER_LABEL[role].shop : trades[n % trades.length]!, warm = n % 3 !== 1;
      const tone: Rgb = this.fit.grim ? COLD : role ? STALL_LIGHT[role] : warm ? [1, 0.7, 0.4] : [0.85, 0.94, 1], sign: Rgb = this.fit.grim ? COLD : role ? tone : warm ? [1, 0.74, 0.42] : L.light;
      n++;
      // Alcove shell.
      const inner: Rgb = rng.pick(this.or<Rgb[]>([[0.3, 0.22, 0.15], [0.32, 0.31, 0.29], [0.16, 0.2, 0.2], [0.27, 0.16, 0.12]], [[0.13, 0.135, 0.155], [0.16, 0.165, 0.185]]));
      k.mat(inner, K.wall, n).sheet([X - D, 0, z + half], [0, 0, -half * 2], [0, 5, 0], 1.6);
      k.sheet([X - D, 0, z - half], [D, 0, 0], [0, 5, 0], 1.6);
      k.sheet([X, 0, z + half], [-D, 0, 0], [0, 5, 0], 1.6);
      k.mat(this.or<Rgb>([0.15, 0.13, 0.115], [0.07, 0.072, 0.08]), K.tile).sheet([X - D, 0.02, z + half], [D, 0, 0], [0, 0, -half * 2], 1.6);
      k.mat([0.12, 0.12, 0.12], K.wall, n).sheet([X - D, 5, z - half], [D, 0, 0], [0, 0, half * 2], 2);
      // Front: piers, header and sign.
      k.mat(this.or<Rgb>([0.4, 0.38, 0.35], SLATE), K.wall, n).sheet([X, 5, z + w / 2], [0, 0, -w], [0, 2.6, 0], 2);
      for (const s of [-1, 1]) { k.mat(L.alt, K.metal, n).box(X, 0, z + s * (w / 2 - 0.35), 1, 7.4, 0.9, 0.14); this.solid(X, z + s * (w / 2 - 0.35), 1.2, 1, 7); }
      k.mat(L.dark, K.metal).box(X + 0.35, 5.0, z, 0.7, 1.5, half * 2 - 0.3, 0.12);
      k.at(X + 0.73, 5.75, z, () => k.text(this.signs, name, 0, 0, 0, 1.05, sign, 8, half * 1.8), Math.PI / 2);
      this.lamp(X + 1.6, 5.4, z, sign, 11, 9);
      const cloth: Rgb = rng.pick([[0.24, 0.05, 0.03], [0.05, 0.13, 0.16], [0.28, 0.18, 0.05], L.trim, L.alt] as Rgb[]);
      if (this.fit.grim) { k.mat(BLACK, K.metal, n).box(X + 0.75, 4.55, z, 1.5, 0.4, half * 2, 0.06); k.glow(RED, 8).box(X + 1.51, 4.62, z, 0.04, 0.1, half * 2 - 0.1); k.glow(COLD, 10).box(X + 0.9, 4.5, z, 0.3, 0.06, half * 2 - 0.6); this.wares(X, z, half, name); continue; }
      k.mat(cloth, K.metal, n).quad([X + 2.4, 3.9, z + half], [X + 2.4, 3.9, z - half], [X + 0.6, 5, z - half], [X + 0.6, 5, z + half]);
      k.quad([X + 2.4, 3.9, z - half], [X + 2.4, 3.9, z + half], [X + 0.6, 4.98, z + half], [X + 0.6, 4.98, z - half]);
      k.box(X + 2.4, 3.6, z, 0.05, 0.32, half * 2);
      if (role) { this.keep(role, X - COUNTER - 0.05, z, 1, half - 0.05, 2.9, false); continue; }
      // Counter, shelves, stock and pendant lamps.
      k.mat([0.2, 0.12, 0.065], K.metal, n).box(X - 1.1, 0, z, 0.9, 1.02, half * 1.5, 0.06);
      k.mat([0.34, 0.32, 0.29], K.metal).box(X - 1.05, 1.02, z, 1.15, 0.07, half * 1.56, 0.02);
      k.glow(tone, 3).box(X - 0.62, 0.86, z, 0.03, 0.05, half * 1.46);
      for (let q = 0; q < 4; q++) {
        k.mat([0.16, 0.1, 0.06], K.metal).box(X - D + 0.35, 1 + q * 0.95, z, 0.6, 0.07, half * 1.84);
        for (let r = 0; r < 24; r++) {
          const pz = z - half * 0.88 + (r / 23) * half * 1.76, h = rng.range(0.16, 0.6);
          if (rng.chance(0.2)) continue;
          k.mat(rng.pick([[0.3, 0.07, 0.04], [0.07, 0.17, 0.2], [0.34, 0.25, 0.1], [0.4, 0.38, 0.34], [0.1, 0.16, 0.07], [0.05, 0.05, 0.06]] as Rgb[]), K.metal, r).box(X - D + 0.35, 1.07 + q * 0.95, pz, rng.range(0.15, 0.4), h, rng.range(0.12, half * 0.09), 0.02);
        }
        k.glow(tone, 5).box(X - D + 0.62, 1.86 + q * 0.95, z, 0.04, 0.04, half * 1.8);
      }
      for (let q = -1; q <= 1; q++) {
        k.mat(L.dark).rod([X - 1.1, 5, z + q * half * 0.55], [X - 1.1, 3.1, z + q * half * 0.55], 0.015, 4);
        k.mat(L.alt, K.metal).at(X - 1.1, 2.8, z + q * half * 0.55, () => k.lathe([[0.3, 0], [0.1, 0.24], [0.03, 0.32]], 12));
        k.glow(tone, 20).ball(X - 1.1, 2.82, z + q * half * 0.55, 0.11, 8);
        this.lamp(X - 1.1, 2.6, z + q * half * 0.55, tone, 11, 8);
      }
      this.lamp(X - 4.2, 4.2, z, tone, 20, 9);
      for (let q = 0; q < 5; q++) k.mat(rng.pick([[0.4, 0.38, 0.34], [0.3, 0.07, 0.04], [0.05, 0.05, 0.06]] as Rgb[])).at(X - 1 + rng.range(-0.3, 0.3), 1.09, z + rng.range(-0.7, 0.7) * half, () => k.lathe([[0.06, 0], [0.09, 0.05], [0.08, 0.16], [0.05, 0.17]], 8));
      this.solid(X - 1.1, z, 1, half * 1.6, 1.1, 0, 0.4);
      if (n % 2) for (const q of [-0.5, 0, 0.5]) { const sz = z + q * half; k.mat(L.steel).rod([X + 0.5, 0, sz], [X + 0.5, 0.7, sz], 0.04, 6); k.at(X + 0.5, 0, sz, () => { k.lathe([[0.24, 0], [0.22, 0.03], [0, 0.04]], 10); k.mat(cloth).lathe([[0.2, 0.7], [0.21, 0.76], [0.17, 0.8], [0, 0.8]], 12); }); this.solid(X + 0.5, sz, 0.4, 0.4, 0.8, 0, 0.25); }
      this.walks.push({ x: X + 2.2, z: z + half * 0.3, dx: -1, dz: 0, len: 0 }, { x: X - 2.6, z, dx: 1, dz: 0, len: 0 });
    }
    k.mat(this.or<Rgb>([0.4, 0.38, 0.35], SLATE), K.wall, 40);
    for (const d of DOORS) k.sheet([X, 7, d + 5.2], [0, 0, -10.4], [0, 0.6, 0], 2);
  }

  /** A trade with nothing cheerful about it: a black counter, steel shelves, and grey boxes with the lids on. */
  private wares(X: number, z: number, half: number, name: string) {
    const { k, rng } = this, D = 7, boots = name === 'Boots' || name === 'Tailor' || name === 'Repairs';
    k.mat(BLACK, K.metal).box(X - 1.6, 0, z, 0.8, 1, half * 1.5, 0.05); k.mat([0.2, 0.205, 0.225], K.metal).box(X - 1.6, 1, z, 1, 0.07, half * 1.54, 0.02); k.glow(RED, 5).box(X - 1.18, 0.84, z, 0.03, 0.05, half * 1.46); this.solid(X - 1.6, z, 1, half * 1.54, 1.1, 0, 0.4);
    for (let q = 0; q < 4; q++) {
      const y = 0.5 + q * 0.95; k.mat([0.2, 0.205, 0.225], K.metal).box(X - D + 0.4, y, z, 0.7, 0.06, half * 1.9); k.glow(COLD, 6).box(X - D + 0.72, y + 0.88, z, 0.03, 0.03, half * 1.86);
      for (let r = 0, m = Math.floor(half * 1.8 / 0.72); r < m; r++) { const pz = z - half * 0.9 + (r + 0.5) * (half * 1.8 / m); boots ? statue(k, X - D + 0.45, y + 0.06, pz, 1.9 * 1.25, -Math.PI / 2, { list: r % 4 ? BOOTS : HELMET.map((h) => ({ ...h, y: h.y - 1.57, top: h.top - 1.57 })), armour: r % 3 ? PLATE : [0.045, 0.047, 0.055], eyes: 5 }) : k.mat(rng.pick(FREIGHT), K.box, r).box(X - D + 0.4, y + 0.06, pz, 0.56, rng.range(0.35, 0.72), 0.58, 0.02); }
    }
    for (const q of [-0.55, 0, 0.55]) { k.glow(COLD, 10).box(X - 3.4, 4.9, z + q * half, 2.6, 0.06, 0.3); this.lamp(X - 3.2, 4.5, z + q * half, COLD, 24, 9); }
    this.walks.push({ x: X + 2.2, z: z + half * 0.3, dx: -1, dz: 0, len: 0 }, { x: X - 2.8, z, dx: 1, dz: 0, len: 0 });
  }
  /** The same promenade with nowhere to sit on it. */
  private order() {
    const { k } = this;
    for (let i = 0; i < 8; i++) {
      const z = -91 + i * 26, x = 86; if (DOORS.some((d) => Math.abs(d - z) < 5)) continue;
      k.mat(PLATE, K.hull, i).box(x, 0, z, 3.4, 1.1, 3.4, 0.14); k.mat(BLACK, K.hull, i).box(x, 1.1, z, 2.6, 0.5, 2.6, 0.1); k.glow(RED, 7); for (const s of [-1, 1]) { k.box(x + s * 1.71, 0.9, z, 0.04, 0.08, 3.3); k.box(x, 0.9, z + s * 1.71, 3.3, 0.08, 0.04); }
      statue(k, x, 1.6, z, 6.2, i % 2 ? Math.PI : 0); this.solid(x, z, 3.4, 3.4, 1.6); this.lamp(x + 3, 7, z + 3, COLD, 34, 11); this.lamp(x + 3, 7, z - 3, COLD, 34, 11);
      this.walks.push({ x: x + 3.4, z: z + 0.6, dx: 1, dz: 0, len: 0 });
    }
    // Along the glass, guns that have been kept polished since they were last pointed at anybody.
    for (let i = 0; i < 7; i++) { const z = -90 + i * 30; k.mat(BLACK, K.hull, i).box(94, 0, z, 1.8, 0.7, 3.6, 0.1); k.glow(RED, 5).box(93.08, 0.5, z, 0.04, 0.06, 3.5); k.at(94, 1.25, z, () => { k.mat(PLATE, K.metal, i).box(0, -0.55, 0, 0.5, 0.5, 1.2, 0.05); k.mat([0.2, 0.205, 0.225], K.metal).lathe([[0, -1.6], [0.34, -1.6], [0.4, -1.4], [0.4, 0], [0.24, 0.12], [0.2, 1.7], [0.27, 1.72], [0.27, 2], [0.13, 2]], 16); k.glow(RED, 7).lathe([[0.41, -0.6], [0.41, -0.5]], 16); }, 0, Math.PI / 2); this.solid(94, z, 1.8, 3.8, 1.6, 0, 0.5); }
  }
  private *furniture(): Generator<void, void> {
    const { k, L, rng } = this;
    if (this.fit.grim) return this.order();
    // Planters with trees down the middle, a bench round each.
    for (let i = 0; i < 8; i++) {
      yield;
      const z = -91 + i * 26, x = 86;
      if (DOORS.some((d) => Math.abs(d - z) < 5)) continue;
      k.mat([0.36, 0.35, 0.33], K.wall, i).at(x, 0, z, () => k.lathe([[1.9, 0], [2, 0.08], [2, 0.62], [1.92, 0.7], [1.66, 0.7], [1.62, 0.5]], 32));
      k.mat([0.035, 0.024, 0.016], K.leaf).at(x, 0.52, z, () => k.lathe([[1.64, 0], [0, 0.14]], 20));
      for (let q = 0; q < 26; q++) { const a = q * 2.4, r = Math.sqrt(q / 26) * 1.5; k.mat(q % 5 ? [0.04, 0.09, 0.025] : rng.pick([[0.3, 0.09, 0.12], [0.34, 0.26, 0.08]] as Rgb[]), K.leaf, q).ball(x + Math.cos(a) * r, 0.68, z + Math.sin(a) * r, rng.range(0.12, 0.26), 6); }
      k.mat([0.2, 0.125, 0.07], K.metal).at(x, 0, z, () => k.lathe([[2.75, 0.42], [2.75, 0.5], [2.1, 0.5], [2.1, 0.42]], 32));
      for (let q = 0; q < 8; q++) { const a = (q / 8) * TAU; k.mat(L.steel).box(x + Math.cos(a) * 2.45, 0, z + Math.sin(a) * 2.45, 0.1, 0.43, 0.1); }
      k.glow([1, 0.82, 0.55], 6).at(x, 0.05, z, () => k.lathe([[2.03, 0], [2.03, 0.05]], 32));
      this.lamp(x, 1.6, z, [1, 0.82, 0.55], 7, 6);
      plantTree(k, rng, x, 0.6, z, rng.range(6.6, 8.8));
      this.solid(x, z, 5, 5, 0.5, 0, 1);
      this.solid(x, z, 3.6, 3.6, 0.75);
      this.walks.push({ x: x + 3.3, z: z + 0.6, dx: 1, dz: 0, len: 0 });
    }
    // Benches facing the glass.
    for (let i = 0; i < 14; i++) {
      if (i % 4 === 0) yield;
      const z = -96 + i * 14.6, x = 94;
      k.mat([0.22, 0.135, 0.075], K.metal, i);
      for (let q = 0; q < 4; q++) k.box(x - 0.24 + q * 0.17, 0.44, z, 0.13, 0.05, 2.6);
      for (let q = 0; q < 3; q++) k.box(x - 0.42, 0.62 + q * 0.17, z, 0.05, 0.13, 2.6);
      for (const s of [-1.05, 1.05]) { k.mat(L.dark, K.metal).box(x, 0, z + s, 0.62, 0.44, 0.08); k.box(x - 0.42, 0.4, z + s, 0.07, 0.72, 0.07); }
      this.solid(x - 0.1, z, 0.9, 2.7, 1.05, 0, 0.45);
    }
    // Information pillars with live maps, and a cafe terrace.
    const map = this.signs.art('map', 220, 110, (g) => {
      g.fillStyle = '#071018'; g.fillRect(0, 0, 220, 110); g.strokeStyle = '#7fc6ff'; g.lineWidth = 1.5;
      for (let i = 1; i < 6; i++) { g.beginPath(); g.ellipse(80, 55, i * 14, i * 9, -0.2, 0, 7); g.stroke(); }
      g.fillStyle = '#ffc46b'; g.beginPath(); g.arc(80, 55, 6, 0, 7); g.fill();
      g.fillStyle = '#e8f4ff'; for (let i = 0; i < 7; i++) { g.fillRect(162, 14 + i * 13, 20 + ((i * 37) % 34), 4); g.beginPath(); g.arc(80 + Math.cos(i * 1.9) * i * 11, 55 + Math.sin(i * 1.9) * i * 7, 2.6, 0, 7); g.fill(); }
    });
    for (const z of [-30, 22, 74]) {
      const x = 80;
      k.mat(L.dark, K.metal).box(x, 0, z, 0.5, 2.6, 1.9, 0.1);
      for (const s of [-1, 1]) k.glow([1, 1, 1], 4.2, K.screen).at(x + s * 0.27, 1.7, z, () => k.quad([-0.8, -0.42, 0], [0.8, -0.42, 0], [0.8, 0.42, 0], [-0.8, 0.42, 0], map.uv), (s * Math.PI) / 2);
      k.glow(L.light, 8).box(x, 2.62, z, 0.3, 0.12, 1.5);
      this.lamp(x + 1, 1.8, z, [0.6, 0.8, 1], 3.5, 4); this.lamp(x - 1, 1.8, z, [0.6, 0.8, 1], 3.5, 4);
      this.solid(x, z, 0.7, 2, 2.6, 0, 0.5);
      this.walks.push({ x: x - 1.5, z: z + 0.3, dx: 1, dz: 0, len: 0 });
    }
    for (let i = 0; i < 6; i++) {
      const x = 77.6 + (i % 2) * 2.6, z = 66 + Math.floor(i / 2) * 3.4 + (i % 2);
      k.mat([0.36, 0.34, 0.3], K.metal).at(x, 0, z, () => { k.lathe([[0.3, 0], [0.28, 0.04], [0.05, 0.06], [0.05, 0.72], [0.5, 0.74], [0.52, 0.78], [0, 0.78]], 18); });
      k.glow([1, 0.7, 0.4], 12).ball(x, 0.86, z, 0.06, 7);
      this.lamp(x, 1.1, z, [1, 0.7, 0.4], 5, 4);
      for (const a of [0.4, 2.5, 4.6]) { const cx = x + Math.cos(a) * 0.85, cz = z + Math.sin(a) * 0.85; k.mat(L.trim, K.metal).at(cx, 0, cz, () => { k.box(0, 0.44, 0, 0.44, 0.05, 0.44, 0.02); k.box(0.2, 0.5, 0, 0.05, 0.46, 0.42, 0.02); for (const q of [-0.18, 0.18]) for (const t of [-0.18, 0.18]) k.box(q, 0, t, 0.03, 0.44, 0.03); }, -a); }
      this.solid(x, z, 1.9, 1.9, 0.85, 0, 0.7);
      this.walks.push({ x: x + 1.3, z: z - 1.2, dx: -0.7, dz: 0.7, len: 0 });
    }
  }
}

const LEAF: readonly Rgb[] = [[0.035, 0.085, 0.022], [0.055, 0.11, 0.028], [0.025, 0.065, 0.022]];
/** A tree in a pot: branches, then single bent leaves. */
export function plantTree(k: Kit, rng: Rng, x: number, y: number, z: number, h: number, leaf: readonly Rgb[] = LEAF, thick = 46, size = 1) {
  const wood: Rgb = [0.13, 0.085, 0.05];
  const tips: [number, number, number][] = [];
  const limb = (a: [number, number, number], d: [number, number, number], l: number, r: number, lv: number) => {
    const b: [number, number, number] = [a[0] + d[0] * l, a[1] + d[1] * l, a[2] + d[2] * l];
    k.mat(wood, K.metal).rod(a, b, r, 7, r * 0.66);
    if (lv === 0) { tips.push(b); return; }
    for (let i = 0; i < 3; i++) { const t = rng.range(0, TAU), s = rng.range(0.45, 0.85), n = Math.hypot(d[0] + Math.cos(t) * s, d[1] + 0.25, d[2] + Math.sin(t) * s); limb(b, [(d[0] + Math.cos(t) * s) / n, (d[1] + 0.25) / n, (d[2] + Math.sin(t) * s) / n], l * rng.range(0.55, 0.75), r * 0.62, lv - 1); }
  };
  limb([x, y, z], [rng.range(-0.1, 0.1), 1, rng.range(-0.1, 0.1)], h * 0.36, 0.09 + h * 0.012, 2);
  for (const t of tips) for (let i = 0; i < thick; i++) {
    // Leaves: single bent cards, thick toward the outside of the crown.
    const u = rng.range(-1, 1), a = rng.range(0, TAU), q = Math.sqrt(1 - u * u), r = h * 0.15 * Math.cbrt(rng.next()), dx = Math.cos(a) * q, dz = Math.sin(a) * q;
    const p: [number, number, number] = [t[0] + dx * r, t[1] + u * r * 0.7, t[2] + dz * r], s = rng.range(0.1, 0.2) * size, b = rng.range(0, TAU);
    const c = Math.cos(b) * s, d = Math.sin(b) * s;
    k.mat(rng.pick(leaf), K.leaf, i);
    const A: [number, number, number] = [p[0] - c, p[1] - 0.03, p[2] - d], B: [number, number, number] = [p[0] + d * 0.5, p[1] + 0.05, p[2] - c * 0.5], C: [number, number, number] = [p[0] + c, p[1] - 0.04, p[2] + d], E: [number, number, number] = [p[0] - d * 0.5, p[1] + 0.05, p[2] + c * 0.5];
    k.quad(A, E, C, B);
    k.quad(A, B, C, E);
  }
}

/** Soft contact shadows, laid over the deck in one draw. */
export function blobMesh(blobs: readonly Blob[], y: number): THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> {
  const p: number[] = [], q: number[] = [], h: number[] = [], idx: number[] = [];
  for (const b of blobs) {
    const w = b.w + b.soft, d = b.d + b.soft, i = p.length / 3;
    for (const [s, t] of [[-1, 1], [1, 1], [1, -1], [-1, -1]] as const) { p.push(b.x + s * w, y, b.z + t * d); q.push(s * w, t * d, b.soft, b.a); h.push(b.w, b.d); }
    idx.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('aQ', new THREE.Float32BufferAttribute(q, 4));
  g.setAttribute('aH', new THREE.Float32BufferAttribute(h, 2));
  g.setIndex(idx);
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    vertexShader: `attribute vec4 aQ; attribute vec2 aH; varying vec4 vQ; varying vec2 vH;
      #include <common>
      #include <logdepthbuf_pars_vertex>
      void main() { vQ = aQ; vH = aH; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      #include <logdepthbuf_vertex>
      }`,
    fragmentShader: `varying vec4 vQ; varying vec2 vH;
      #include <common>
      #include <logdepthbuf_pars_fragment>
      void main() {
      #include <logdepthbuf_fragment>
        vec2 d = max(abs(vQ.xy) - vH + vQ.z * 0.35, 0.0); float k = clamp(1.0 - length(d) / (vQ.z * 1.35), 0.0, 1.0);
        gl_FragColor = vec4(0.0, 0.0, 0.0, vQ.w * k * k * (3.0 - 2.0 * k)); }`,
  });
  const mesh = new THREE.Mesh(g, m);
  mesh.renderOrder = 2;
  return mesh;
}

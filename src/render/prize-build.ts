import * as THREE from 'three';
import { clamp, lerp, type Rgb } from '../core/math';
import { Rng, hash32 } from '../core/rng';
import { drawPiece, lidOf, type Lid } from './prize-fit';
import { WALL, type Door, type Piece, type Plan, type Room, type Side } from './prize-plan';
import { K, Kit, type Livery, type Signs } from './stationkit';

/** Turns a plan into something to look at: panelled walls, ribs, lamps and furniture, with the lamplight baked in, shadows and all. */

/** What an owner with taste may change: colours room by room, the wall signs, what floors and dados are made of, and the lamps. */
export interface Taste { paint(r: Room | null): Paints; lines?: Partial<Record<string, string[]>>; floor?(r: Room): number | null; dado?(r: Room): number | null; /** What doors are faced with, and how bright it is where no lamp reaches. */ door?: number; ambient?: number; /** Hangs its own lamps and says so. */ light?(b: Build, r: Room): boolean }
interface Lamp { x: number; y: number; z: number; c: Rgb; p: number; r: number; alarm: boolean }
export interface Paints { wall: Rgb; low: Rgb; floor: Rgb; ceil: Rgb; frame: Rgb; ink: Rgb; trim: Rgb; steel: Rgb; cloth: Rgb; lamp: Rgb; tone: Rgb; mixed: number }
export const mix = (a: Rgb, b: Rgb, t: number): Rgb => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
export const RED: Rgb = [1, 0.07, 0.03], AMBER: Rgb = [1, 0.62, 0.22], GREEN: Rgb = [0.35, 1, 0.5], ICE: Rgb = [0.55, 0.82, 1], WHITE: Rgb = [1, 0.96, 0.9];
/** Alarm light a vertex can carry, before it is squeezed into a byte. */
export const GLARE = 14;
const enc = (v: number) => Math.round(Math.sqrt(clamp(v, 0, 1)) * 255);

/** Inside colours in the owner's taste. */
export function paints(L: Livery, pirate: boolean): Paints {
  const base = { trim: L.trim, steel: L.steel, ink: [0.03, 0.032, 0.036] as Rgb, mixed: L.patch };
  if (pirate) return { ...base, wall: [0.16, 0.145, 0.135], low: [0.075, 0.068, 0.066], floor: [0.07, 0.066, 0.064], ceil: [0.09, 0.085, 0.082], frame: [0.055, 0.052, 0.052], trim: [0.42, 0.03, 0.016], cloth: [0.22, 0.05, 0.035], lamp: [1, 0.7, 0.42], tone: [1, 0.42, 0.2], mixed: 0.85 };
  switch (L.style) {
    case 'brass': return { ...base, wall: mix(L.main, [0.5, 0.43, 0.32], 0.5), low: [0.15, 0.085, 0.045], floor: [0.115, 0.095, 0.08], ceil: [0.24, 0.21, 0.17], frame: [0.15, 0.115, 0.07], cloth: [0.3, 0.09, 0.05], lamp: [1, 0.8, 0.54], tone: AMBER };
    case 'clean': return { ...base, wall: [0.5, 0.51, 0.52], low: [0.27, 0.3, 0.34], floor: [0.15, 0.16, 0.18], ceil: [0.36, 0.37, 0.38], frame: [0.2, 0.215, 0.24], cloth: [0.09, 0.17, 0.28], lamp: [0.94, 0.97, 1], tone: ICE };
    case 'crystal': return { ...base, wall: [0.27, 0.25, 0.36], low: [0.08, 0.065, 0.13], floor: [0.085, 0.08, 0.115], ceil: [0.15, 0.14, 0.21], frame: [0.1, 0.09, 0.15], cloth: [0.26, 0.12, 0.34], lamp: [0.92, 0.86, 1], tone: [0.72, 0.5, 1] };
    case 'organic': return { ...base, wall: [0.38, 0.38, 0.27], low: [0.1, 0.13, 0.06], floor: [0.12, 0.11, 0.08], ceil: [0.24, 0.23, 0.17], frame: [0.14, 0.115, 0.07], cloth: [0.1, 0.22, 0.08], lamp: [1, 0.93, 0.76], tone: [0.55, 1, 0.55] };
    default: return { ...base, wall: [0.33, 0.27, 0.21], low: mix(L.alt, [0.12, 0.13, 0.13], 0.4), floor: [0.1, 0.094, 0.088], ceil: [0.17, 0.155, 0.135], frame: [0.085, 0.08, 0.075], cloth: [0.32, 0.15, 0.05], lamp: [1, 0.8, 0.54], tone: [1, 0.66, 0.3] };
  }
}

const LINES: Record<string, string[]> = {
  any: ['Mind your head', 'If found, return to deck', 'Not a step', 'Ask before pulling', 'This panel is fine', 'Do not lick', 'Inspected by nobody', 'Lift with your legs', 'Somebody labelled this'],
  corridor: ['Walk, unless on fire', 'Keep left. No, the other left', 'Days since last boarding: 0'], galley: ['Your mother is not aboard', 'Label your lunch', 'Soup is a drink', 'The kettle has seniority'],
  bunks: ['Snoring is a team sport', 'Day shift is sleeping', 'Boots off'], engine: ['Loud is normal. Quiet is not', 'Do not feed the reactor', 'If it glows, it owes'], hold: ['Contents: yes', 'Max load: optimistic', 'Stack responsibly'], ore: ['It is only rocks', 'Rocks in. Money out', 'No swimming'],
  cockpit: ['No refunds past this point', 'Eyes on the big dark bit'], bridge: ['Bring everybody home', 'The captain is probably right'], armoury: ['Sign for it', 'Count them again', 'Point the other way'], stores: ['Take one, tell someone', 'Spares for the spares'], ops: ['Think, then shoot'], medbay: ['Please bleed tidily', 'You were warned'],
  office: ['Receipts or it never happened', 'No credit'], quarters: ['Knock'], lobby: ['Welcome aboard. Wipe your boots', 'All visitors must exist'], airlock: ['Check seal. Check it again', 'Other side: nothing'], cabin: ['Seats four, comfortably two'],
};

export class Build {
  readonly rooms: { room: Room; k: Kit; marks: [from: number, to: number, what: number][] }[] = [];
  readonly doors: { door: Door; k: [Kit, Kit]; alarms: Uint8Array[] }[] = [];
  readonly lids: { piece: Piece; lid: Lid; k: Kit; alarm: Uint8Array | null; at: THREE.Matrix4 }[] = [];
  /** Beads of glare for lamps worth looking at. */
  readonly sparks: { p: [number, number, number]; c: Rgb; size: number; alarm: boolean; room: number }[] = [];
  readonly alarms = new Map<Kit, Uint8Array>();
  C: Paints;
  k = new Kit();
  rng: Rng;
  private lamps: Lamp[][] = [];
  private r!: Room;
  private bare: { a: number; b: number; y0: number; y1: number }[] = [];
  private marks: [number, number, number][] = [];

  constructor(readonly plan: Plan, readonly L: Livery, readonly signs: Signs, readonly name: string, pirate: boolean, readonly taste?: Taste) {
    this.C = taste?.paint(null) ?? paints(L, pirate);
    this.rng = new Rng(hash32(plan.seed, 0x51de));
  }

  *build(): Generator<void, void> {
    for (const r of this.plan.rooms) {
      this.r = r;
      if (this.taste) this.C = this.taste.paint(r);
      this.k = new Kit();
      this.k.fine = 2;
      this.marks = [];
      this.lamps[r.i] = [];
      this.shell(r);
      this.lights(r);
      yield;
      for (const d of this.plan.doors) if (d.a === r || d.b === r) this.doorway(d, r);
      let n = 0;
      for (const p of this.plan.pieces) if (p.room === r) {
        if (++n % 6 === 0) yield;
        this.rng = new Rng(p.s); this.k.at(p.x, p.y, p.z, () => drawPiece(this, p), (p.q * Math.PI) / 2);
      }
      this.rooms.push({ room: r, k: this.k, marks: this.marks });
      yield;
    }
    if (this.taste) this.C = this.taste.paint(null);
    for (const { room, k, marks } of this.rooms) yield* this.bake(k, room, null, marks);
    for (const d of this.plan.doors) if (!d.arch) { const k = [this.leaf(d, -1), this.leaf(d, 1)] as [Kit, Kit]; yield* this.bake(k[0], d.a, null, [], d.b); yield* this.bake(k[1], d.a, null, [], d.b); this.doors.push({ door: d, k, alarms: k.map((q) => this.alarms.get(q)!) }); }
    for (const c of this.plan.crates) {
      const p = c.piece, k = new Kit(), lid = lidOf(p);
      k.fine = 2;
      this.k = k; this.marks = [];
      this.rng = new Rng(p.s);
      lid.draw(this, p);
      const at = new THREE.Matrix4().makeRotationY((p.q * Math.PI) / 2).setPosition(p.x, p.y, p.z).multiply(new THREE.Matrix4().makeTranslation(...lid.hinge));
      yield* this.bake(k, p.room, at, this.marks);
      this.lids.push({ piece: p, lid, k, alarm: this.alarms.get(k)!, at });
    }
  }

  /** Things that come and go, drawn into one kit in the order they arrive. `cuts` is where each ends, so that a draw range can show the first few. */
  *loose(r: Room, list: readonly { at: [x: number, y: number, z: number]; q: number; draw: () => void }[]): Generator<void, { k: Kit; cuts: number[] }> {
    const k = new Kit(), cuts: number[] = [];
    k.fine = 2;
    this.k = k; this.marks = []; this.r = r;
    if (this.taste) this.C = this.taste.paint(r);
    for (const l of list) { k.at(...l.at, l.draw, (l.q * Math.PI) / 2); cuts.push(k.ni); yield; }
    yield* this.bake(k, r, null, this.marks);
    return { k, cuts };
  }

  // ------------------------------------------------------------ light

  lampAt(x: number, y: number, z: number, c: Rgb, p: number, r: number, alarm = false) { this.lamps[this.r.i]!.push({ x, y, z, c, p, r, alarm }); }
  /** A lamp in a piece's own axes. */
  lamp(p: Piece, x: number, y: number, z: number, c: Rgb, power: number, r: number) {
    const a = (p.q * Math.PI) / 2, s = Math.sin(a), q = Math.cos(a);
    this.lampAt(p.x + x * q + z * s, p.y + y, p.z - x * s + z * q, c, power, r);
  }
  /** Everything drawn by `fn` only shines when there is trouble (1), or is paint, not light (2). */
  mark(what: 1 | 2, fn: () => void) { const a = this.k.nv; fn(); this.marks.push([a, this.k.nv, what]); }
  /** Painted lettering, facing +Z. */
  stencil(s: string, x: number, y: number, z: number, h: number, col: Rgb = [0.5, 0.48, 0.44], max = Infinity) { this.mark(2, () => this.k.text(this.signs, s, x, y, z, h, col, 1, max)); }

  /** `at` places a kit that is not already in ship axes; `other` is the room on the far side, for doors. */
  private *bake(k: Kit, r: Room, at: THREE.Matrix4 | null, marks: readonly [number, number, number][], other?: Room): Generator<void, void> {
    const extra = new Uint8Array(k.nv * 4), S = this.plan.solids, P = new THREE.Vector3(), N = new THREE.Vector3(), paint = new Uint8Array(k.nv);
    for (const [a, b, w] of marks) for (let i = a; i < b; i++) { extra[i * 4 + w] = 255; if (w === 2) paint[i] = 1; }
    for (let i = 0; i < k.nv; i++) {
      const kind = k.col[i * 4 + 3]!;
      if ((kind === K.lamp || kind === K.sign || kind === K.screen || kind === K.engine) && !paint[i]) continue;
      P.set(k.pos[i * 3]!, k.pos[i * 3 + 1]!, k.pos[i * 3 + 2]!); N.set(k.nor[i * 4]! / 127, k.nor[i * 4 + 1]! / 127, k.nor[i * 4 + 2]! / 127);
      if (at) { P.applyMatrix4(at); N.transformDirection(at); }
      const q = other && (Math.abs(N.x) + Math.abs(N.z) > 0.5) && (this.plan.doors.find((d) => d.a === r && d.b === other)!.ax === 'x' ? N.x > 0 === other.x0 > r.x0 : N.z > 0 === other.z0 > r.z0) ? other : r;
      // Corners gather shade.
      const px = P.x + N.x * 0.06, py = P.y + N.y * 0.06, pz = P.z + N.z * 0.06, ax = Math.abs(N.x) * 9, ay = Math.abs(N.y) * 9, az = Math.abs(N.z) * 9;
      const e = (0.9 + 0.25 * N.y) * (1 - 0.42 * Math.exp(-Math.max(0, Math.min(P.x - q.x0 + ax, q.x1 - P.x + ax, P.z - q.z0 + az, q.z1 - P.z + az)) / 0.45)) * (1 - 0.35 * Math.exp(-Math.max(0, Math.min(P.y - q.y + ay, q.y + q.h - P.y + ay)) / 0.4));
      const amb = (this.taste?.ambient ?? 0.55) * e, lampC = this.C.lamp;
      let R = amb * lampC[0], G = amb * lampC[1], B = amb * lampC[2], red = 0.1 * e;
      for (const l of this.lamps[q.i]!) {
        const dx = l.x - P.x, dy = l.y - P.y, dz = l.z - P.z, d2 = dx * dx + dy * dy + dz * dz;
        if (d2 > l.r * l.r) continue;
        const d = Math.sqrt(d2) + 0.05, f = 1 - d / l.r, face = (dx * N.x + dy * N.y + dz * N.z) / d;
        let v = (Math.max(0, face * 0.88 + 0.12) * l.p * f * f) / (1 + d2 * 0.22);
        if (v < 0.02) continue;
        if (S.dark(px, py, pz, l.x, l.y, l.z)) v *= 0.13;
        if (l.alarm) red += v; else { R += v * l.c[0]; G += v * l.c[1]; B += v * l.c[2]; }
      }
      if (paint[i]) { const m = 0.32; R *= m * (k.lit[i * 4]! / 255) ** 2 * 40; G *= m * (k.lit[i * 4 + 1]! / 255) ** 2 * 40; B *= m * (k.lit[i * 4 + 2]! / 255) ** 2 * 40; }
      k.lit[i * 4] = enc(R / 40); k.lit[i * 4 + 1] = enc(G / 40); k.lit[i * 4 + 2] = enc(B / 40);
      extra[i * 4] = enc(red / GLARE);
      if (i % 700 === 699) yield;
    }
    this.alarms.set(k, extra);
  }

  // ------------------------------------------------------------ the room itself

  /** Runs `fn` in a wall's own axes: x along it, y up, z into the room. */
  private side(r: Room, s: Side, fn: (len: number, holes: { a: number; b: number; y0: number; y1: number; glass: boolean }[]) => void) {
    const len = s === 'e' || s === 'w' ? r.z1 - r.z0 : r.x1 - r.x0, [x, z, ry, from, sgn] = ({ n: [r.x0, r.z0, 0, r.x0, 1], s: [r.x1, r.z1, Math.PI, r.x1, -1], w: [r.x0, r.z1, Math.PI / 2, r.z1, -1], e: [r.x1, r.z0, -Math.PI / 2, r.z0, 1] } as const)[s];
    this.bare = this.plan.bare.filter((h) => h.room === r && h.side === s).map((h) => { const p = (h.a - from) * sgn, q = (h.b - from) * sgn; return { ...h, a: Math.min(p, q), b: Math.max(p, q) }; });
    const holes = this.plan.holes(r, s).map((h) => { const p = (h.a - from) * sgn, q = (h.b - from) * sgn; return { ...h, a: Math.min(p, q), b: Math.max(p, q) }; }).sort((p, q) => p.a - q.a);
    this.k.at(x, r.y, z, () => fn(len, holes), ry);
  }

  private shell(r: Room) {
    const { k, C } = this, W = r.x1 - r.x0, D = r.z1 - r.z0, tall = r.h > 4, rough = ['hold', 'ore', 'engine', 'airlock'].includes(r.kind), z0 = r.front ? r.z0 + 1.15 : r.z0;
    const top = Math.max(2.15, ...(['n', 's', 'e', 'w'] as const).flatMap((s) => this.plan.holes(r, s).map((h) => h.y1))), bev = clamp(r.h - top - 0.1, 0.12, tall ? 0.9 : 0.48), hw = r.h - bev;
    k.mat(C.floor, this.taste?.floor?.(r) ?? (rough || r.kind === 'corridor' ? K.deck : K.tile)).sheet([r.x0, r.y, r.z1], [W, 0, 0], [0, 0, -D], 0.55);
    k.mat(C.ceil, K.wall, 2).sheet([r.x0, r.y + r.h, z0], [W, 0, 0], [0, 0, r.z1 - z0], 0.8);
    for (const s of ['n', 's', 'e', 'w'] as const) {
      if (s === 'n' && r.front) { this.window(r); continue; }
      this.side(r, s, (len, holes) => this.panel(r, len, holes, hw, bev));
    }
    // Rings of structure across the short way, so the length reads.
    const long = D >= W, L = long ? D : W, S = long ? W : D, n = Math.max(1, Math.round(L / (tall ? 3.2 : 1.7)));
    for (let i = 0; i <= n; i++) {
      const u = (i / n) * L, t = tall ? 0.3 : 0.13, dd = tall ? 0.34 : 0.1;
      if (long && r.front && r.z0 + u < r.z0 + 1.3) continue;
      k.mat(C.frame, K.metal, i);
      const y = r.y + r.h - dd; long ? k.box((r.x0 + r.x1) / 2, y, r.z0 + u, S - bev * 1.6, dd, t, 0.02) : k.box(r.x0 + u, y, (r.z0 + r.z1) / 2, t, dd, S - bev * 1.6, 0.02);
    }
    // Services overhead: trays, ducts and one pipe somebody repaired.
    for (const s of [-1, 1]) {
      const o = s * (S / 2 - bev - 0.22), m = long ? (r.x0 + r.x1) / 2 : (r.z0 + r.z1) / 2, a = (long ? z0 : r.x0) + 0.02, b = (long ? r.z1 : r.x1) - 0.02, y = r.y + r.h - (tall ? 0.6 : 0.09);
      const run = (q: number, yy: number, rad: number, c: Rgb) => { k.mat(c, K.metal, q); long ? k.rod([m + o - s * q, yy, a], [m + o - s * q, yy, b], rad, 7) : k.rod([a, yy, m + o - s * q], [b, yy, m + o - s * q], rad, 7); };
      if (S < 2) continue;
      run(0, y, tall ? 0.16 : 0.055, C.steel); run(tall ? 0.42 : 0.14, y + 0.02, tall ? 0.09 : 0.035, s > 0 ? C.trim : mix(C.steel, [0.4, 0.2, 0.08], 0.5)); if (rough) run(tall ? 0.7 : 0.25, y - 0.02, tall ? 0.12 : 0.045, C.frame);
      if (tall) { k.mat(C.steel, K.radiator); const w = 0.7; long ? k.box(m + s * S * 0.27, y - 0.1, (a + b) / 2, w, 0.42, b - a, 0.04) : k.box((a + b) / 2, y - 0.1, m + s * S * 0.27, b - a, 0.42, w, 0.04); }
    }
    // A worn strip down the middle of anywhere people walk.
    if ((r.kind === 'corridor' && !this.taste) || r.kind === 'engine' || r.kind === 'airlock') { k.fine = 11; k.mat(mix(C.floor, C.steel, 0.4), K.radiator); long ? k.box((r.x0 + r.x1) / 2, r.y - 0.015, (r.z0 + r.z1) / 2, Math.min(1.1, W * 0.45), 0.03, D - 0.1) : k.box((r.x0 + r.x1) / 2, r.y - 0.015, (r.z0 + r.z1) / 2, W - 0.1, 0.03, Math.min(1.1, D * 0.45)); k.fine = 2; }
    if (r.kind === 'hold' && W > 12) for (const s of [-1, 1]) { k.mat([0.42, 0.3, 0.05], K.paint); for (const q of [2.05]) k.quad([(r.x0 + r.x1) / 2 + s * q - 0.05, r.y + 0.012, r.z1 - 1.5], [(r.x0 + r.x1) / 2 + s * q + 0.05, r.y + 0.012, r.z1 - 1.5], [(r.x0 + r.x1) / 2 + s * q + 0.05, r.y + 0.012, r.z0 + 1.5], [(r.x0 + r.x1) / 2 + s * q - 0.05, r.y + 0.012, r.z0 + 1.5]); }
  }

  /** One wall: plates, a coloured dado, ribs, and something different in every bay. */
  private panel(r: Room, len: number, holes: { a: number; b: number; y0: number; y1: number; glass: boolean }[], hw: number, bev: number) {
    const { k, C, rng } = this, dado = 1.02, tall = r.h > 4;
    const piece = (a: number, b: number, y0: number, y1: number) => {
      if (b - a < 0.01 || y1 - y0 < 0.01) return;
      const m = clamp(dado, y0, y1), tint = C.mixed > 0.5 && rng.chance(0.3) ? mix(C.wall, rng.pick([mix(C.trim, C.ink, 0.6), C.low, [0.2, 0.22, 0.23] as Rgb]), 0.55) : C.wall;
      if (m > y0) k.mat(C.low, this.taste?.dado?.(r) ?? K.wall, 3).sheet([a, y0, 0], [b - a, 0, 0], [0, m - y0, 0], 0.5);
      if (y1 > m) k.mat(tint, K.wall, 4 + Math.floor(a)).sheet([a, m, 0], [b - a, 0, 0], [0, y1 - m, 0], 0.6);
    };
    const n = Math.max(1, Math.round(len / (tall ? 3.2 : 1.7))), cut = (a: number, b: number) => holes.some((h) => h.b > a && h.a < b);
    let a = 0;
    const solid = (x0: number, x1: number) => { for (let i = 0; i < n; i++) piece(Math.max(x0, (i / n) * len), Math.min(x1, ((i + 1) / n) * len), 0, hw); };
    for (const h of holes) {
      if (h.a < a) continue;
      solid(a, h.a); piece(h.a, h.b, 0, h.y0); piece(h.a, h.b, h.y1, hw); a = h.b;
      if (h.glass) this.port(h);
    }
    solid(a, len);
    k.mat(C.ceil, K.wall, 9).sheet([0, hw, 0], [len, 0, 0], [0, bev, bev], 0.7);
    // Skirting and the painted line everything on this ship seems to have.
    let s = 0;
    for (const h of [...holes.filter((q) => q.y0 < dado), { a: len, b: len }]) { if (h.a - s > 0.1) { k.mat(C.ink, K.metal).box((s + h.a) / 2, 0, 0.02, h.a - s, 0.13, 0.05, 0.015); k.mat(C.trim, K.metal).box((s + h.a) / 2, dado - 0.035, 0.008, h.a - s, 0.07, 0.022); } s = h.b; }
    for (let i = 0; i <= n; i++) {
      const u = clamp((i / n) * len, 0.05, len - 0.05), t = tall ? 0.3 : 0.12, dd = tall ? 0.24 : 0.09;
      k.mat(C.frame, K.metal, i);
      if (!cut(u - 0.2, u + 0.2)) {
        // Ribs stop short of pictures.
        let y = 0;
        for (const q of this.bare.filter((h) => h.b > u - t / 2 && h.a < u + t / 2).sort((p, q) => p.y0 - q.y0)) { if (q.y0 - y > 0.1) k.box(u, y, dd / 2, t, q.y0 - y, dd, 0.02); y = Math.max(y, q.y1); }
        if (hw - y > 0.05) k.box(u, y, dd / 2, t, hw - y, dd, 0.02);
      }
      if (u > 0.2 && u < len - 0.2) k.bar([u, hw - 0.02, 0.03], [u, hw + bev, bev + 0.03], t, dd);
    }
    // Light let into the slope of the ceiling every other bay.
    for (let i = 0; i < n; i++) {
      const u0 = (i / n) * len + 0.14, u1 = ((i + 1) / n) * len - 0.14, w = u1 - u0;
      if (w < 0.45) continue;
      if (!tall && bev > 0.2 && i % 2 === 0 && len > 2.4 && r.kind !== 'cockpit') { k.glow(C.lamp, 2.6).at((u0 + u1) / 2, hw + bev * 0.5, bev * 0.5 + 0.012, () => k.box(0, -0.03, 0, w * 0.7, 0.06, 0.03), 0, Math.PI / 4); }
      const hit = holes.filter((h) => h.b > u0 && h.a < u1);
      if (!hit.length) this.bay(r, (u0 + u1) / 2, w, hw, 0);
      else if (hit.length === 1 && hit[0]!.glass) continue;
      else { const l = Math.min(...hit.map((h) => h.a)) - 0.32 - u0, q = u1 - Math.max(...hit.map((h) => h.b)) - 0.32; if (l > 0.35) this.bay(r, u0 + l / 2, l, hw, 1); if (q > 0.35) this.bay(r, u1 - q / 2, q, hw, 1); }
    }
    if (tall) for (let i = 0; i < n; i++) {
      const u = ((i + 0.5) / n) * len, w = len / n - 0.5;
      k.mat(mix(C.wall, C.low, 0.5), K.metal, i).box(u, 3.1, 0.05, w, 1.1, 0.1, 0.03);
      if (i % 2) { k.mat(C.ink, K.radiator).box(u, 3.25, 0.12, w * 0.8, 0.8, 0.06, 0.02); } else this.stencil(r.kind === 'engine' ? 'Engine room' : `${r.name} ${i + 1}`, u, 3.65, 0.106, 0.46, mix(C.trim, [0.6, 0.55, 0.45], 0.4), w * 0.86);
      k.mat(C.steel, K.metal).rod([u - w / 2, 4.5, 0.12], [u + w / 2, 4.5, 0.12], 0.06, 7);
    }
  }

  /** What fills the space between two ribs. */
  private bay(r: Room, u: number, w: number, hw: number, tight: number) {
    const { k, C, rng } = this, rough = ['hold', 'ore', 'engine', 'airlock', 'stores', 'armoury'].includes(r.kind), home = ['galley', 'bunks', 'cabin', 'quarters', 'office', 'medbay'].includes(r.kind);
    const y0 = 1.12, y1 = Math.min(hw - 0.08, 2.5), h = y1 - y0;
    // Below the line: padding, drawers or a grille.
    const low = rng.next();
    if (low < 0.35) { k.mat(mix(C.low, C.cloth, home ? 0.35 : 0.1), K.metal, 2); for (let q = 0; q < 2; q++) k.box(u, 0.2 + q * 0.38, 0.03, w * 0.94, 0.35, 0.06, 0.028); }
    else if (low < 0.6 && w > 0.6) { const n = Math.max(2, Math.round(w / 0.42)); for (let q = 0; q < n; q++) for (let j = 0; j < 2; j++) { const x = u - w / 2 + ((q + 0.5) * w) / n; k.mat(mix(C.low, C.wall, 0.3 + 0.2 * ((q + j) % 2)), K.metal, q).box(x, 0.2 + j * 0.38, 0.03, w / n - 0.03, 0.35, 0.05, 0.012); k.mat(C.steel, K.metal).box(x, 0.45 + j * 0.38, 0.07, 0.12, 0.02, 0.03); } }
    else if (low < 0.75) { k.mat(C.ink, K.metal).box(u, 0.26, 0.012, Math.min(w * 0.8, 0.9), 0.5, 0.02); k.mat(C.steel, K.metal); for (let q = 0; q < 6; q++) k.at(u, 0.31 + q * 0.075, 0.035, () => k.box(0, 0, 0, Math.min(w * 0.76, 0.86), 0.012, 0.05), 0, 0.5); }
    else { k.mat(C.steel, K.metal); for (let q = 0; q < 3; q++) { k.rod([u - w / 2, 0.28 + q * 0.17, 0.06], [u + w / 2, 0.28 + q * 0.17, 0.06], 0.035 + 0.012 * (q % 2), 7); } k.mat(C.frame, K.metal).box(u, 0.2, 0.05, 0.08, 0.5, 0.1, 0.01); }
    if (this.bare.some((q) => q.b > u - w / 2 && q.a < u + w / 2)) return;
    const pick = rng.next(), put = tight ? pick * 0.45 : pick;
    if (put < 0.16) { // a panel that has been off and on again
      k.mat(mix(C.wall, [0.5, 0.48, 0.44], 0.15), K.metal, 5).box(u, y0 + h * 0.1, 0.014, w * 0.86, h * 0.8, 0.03, 0.012);
      k.mat(C.steel, K.metal); for (const a of [-1, 1]) for (const b of [0.17, 0.83]) k.at(u + a * (w * 0.43 - 0.05), y0 + h * b, 0.03, () => k.lathe([[0.016, 0], [0.012, 0.01], [0, 0.01]], 6), 0, Math.PI / 2);
      if (w > 0.7) this.stencil(rng.pick(['A-1', 'B-7', 'C-12', 'K-4', 'O2', 'H2O', 'V 28', 'Aux', 'LV-9']), u + w * 0.2, y0 + h * 0.3, 0.032, 0.1, [0.32, 0.3, 0.27]);
    } else if (put < 0.3) { // conduits, a valve
      const n = 2 + rng.int(0, 2); for (let q = 0; q < n; q++) { const x = u + (q - (n - 1) / 2) * 0.13; k.mat(rng.pick([C.steel, C.trim, C.frame, [0.3, 0.16, 0.07] as Rgb]), K.metal, q).rod([x, y0 - 0.05, 0.05], [x, y1, 0.05], 0.035 + 0.02 * rng.next(), 8); }
      k.mat(C.frame, K.metal); for (const q of [0.2, 0.75]) k.box(u, y0 + h * q, 0.055, n * 0.14 + 0.06, 0.05, 0.11, 0.01);
      if (rng.chance(0.5)) k.mat([0.42, 0.05, 0.03], K.metal).at(u, y0 + h * 0.48, 0.13, () => { k.lathe([[0.1, -0.012], [0.12, 0], [0.1, 0.012], [0.085, 0], [0.1, -0.012]], 14); k.box(0, -0.008, 0, 0.19, 0.016, 0.02); k.box(0, -0.008, 0, 0.02, 0.016, 0.19); }, 0, Math.PI / 2);
    } else if (put < 0.45) { // a small screen with opinions
      const sw = Math.min(w * 0.7, 0.62), sh = sw * 0.62, y = y0 + 0.26;
      k.mat(C.ink, K.metal).box(u, y - 0.05, 0.03, sw + 0.09, sh + 0.1, 0.07, 0.015); this.screen(u, y + sh / 2, 0.068, sw, sh);
      k.box(u, y0 + 0.03, 0.03, sw * 0.7, 0.12, 0.05, 0.01); for (let q = 0; q < 4; q++) k.glow(rng.pick([GREEN, AMBER, C.tone, RED]), 3).box(u - sw * 0.24 + q * sw * 0.16, y0 + 0.08, 0.058, 0.03, 0.02, 0.006);
      this.lampLocal(u, y + sh / 2, 0.45, C.tone, 1.1, 2.2);
    } else if (put < 0.62 && w > 0.8) { // lockers with somebody's name on
      const n = Math.max(2, Math.round(w / 0.42)), c = mix(C.wall, C.trim, rng.chance(0.4) ? 0.3 : 0.06); for (let q = 0; q < n; q++) for (let j = 0; j < 2; j++) { const x = u - w / 2 + ((q + 0.5) * w) / n, hh = h / 2 - 0.05; k.mat(mix(c, [0.1, 0.1, 0.1], 0.18 * ((q * 3 + j) % 3)), K.metal, q + j).box(x, y0 + j * (hh + 0.03), 0.045, w / n - 0.025, hh, 0.09, 0.014); k.mat(C.ink, K.metal).box(x + w / n / 2 - 0.07, y0 + j * (hh + 0.03) + hh * 0.4, 0.098, 0.025, 0.11, 0.02); if ((q + j) % 3 === 0) k.mat(rng.pick([C.trim, C.cloth, [0.4, 0.38, 0.32] as Rgb]), K.metal).box(x - 0.03, y0 + j * (hh + 0.03) + hh * 0.72, 0.092, 0.13, 0.05, 0.006); }
    } else if (put < 0.74 && rough) { // webbing, with bags stuffed behind it
      for (let q = 0; q < 3; q++) k.mat(rng.pick([C.cloth, [0.2, 0.17, 0.11], [0.1, 0.12, 0.1], [0.24, 0.23, 0.2]] as Rgb[]), K.leaf, q).ball(u + (q - 1) * w * 0.27, y0 + 0.26 + 0.14 * (q % 2), 0.06, w * 0.17, 9, 0.2);
      k.mat([0.3, 0.2, 0.05], K.leaf); for (let q = 0; q < 6; q++) { const x = u - w * 0.44 + (q / 5) * w * 0.88; k.box(x, y0, 0.155, 0.022, h * 0.75, 0.008); } for (let q = 0; q < 4; q++) k.box(u, y0 + (q / 3) * h * 0.73, 0.16, w * 0.9, 0.022, 0.008);
    } else if (put < 0.86) { // advice
      const said = this.taste?.lines ?? LINES, all = [...(said[r.kind] ?? []), ...(said[r.kind] ?? []), ...said.any!], s = rng.pick(all), pw = Math.min(w * 0.88, 1.3);
      k.mat(rng.chance(0.5) ? mix(C.trim, C.ink, 0.25) : [0.4, 0.37, 0.3], K.metal, 4).box(u, y0 + h * 0.36, 0.014, pw, 0.24, 0.02, 0.006); this.stencil(s, u, y0 + h * 0.36 + 0.12, 0.028, 0.13, [0.72, 0.69, 0.62], pw * 0.9);
      if (rough) { k.mat([0.42, 0.04, 0.02], K.metal).at(u - w * 0.3, 0.98, 0.1, () => k.lathe([[0, 0], [0.065, 0], [0.065, 0.36], [0.03, 0.42], [0.02, 0.48], [0, 0.48]], 12)); k.mat(C.ink, K.metal).box(u - w * 0.3, 1.1, 0.03, 0.15, 0.05, 0.06); }
    } else { // quilting
      k.mat(mix(C.wall, home ? C.cloth : [0.42, 0.4, 0.36], home ? 0.3 : 0.25), K.metal, 6); const n = Math.max(1, Math.round(w / 0.5)); for (let q = 0; q < n; q++) for (let j = 0; j < 2; j++) k.box(u - w / 2 + ((q + 0.5) * w) / n, y0 + (j * h) / 2, 0.028, w / n - 0.02, h / 2 - 0.02, 0.06, 0.028);
    }
  }
  /** A lamp in whatever wall or piece axes are current. */
  private lampLocal(x: number, y: number, z: number, c: Rgb, p: number, r: number) {
    const k = this.k, i = k.vert(x, y, z, 0, 1, 0, 0, 0);
    this.lampAt(k.pos[i * 3]!, k.pos[i * 3 + 1]!, k.pos[i * 3 + 2]!, c, p, r);
    k.nv--;
  }
  /** Live-looking picture on a display; `n` chooses which. */
  screen(x: number, y: number, z: number, w: number, h: number, n = this.rng.int(0, 7), power = 2.4, tone = this.C.tone) {
    const [u0, v0, u1, v1] = this.dials(), s = (u1 - u0) / 8;
    this.k.glow(this.rng.chance(0.7) ? tone : mix(tone, WHITE, 0.6), power, K.screen).quad([x - w / 2, y - h / 2, z], [x + w / 2, y - h / 2, z], [x + w / 2, y + h / 2, z], [x - w / 2, y + h / 2, z], [u0 + s * n + 0.0015, v0 + 0.001, u0 + s * (n + 1) - 0.0015, v1 - 0.001]);
  }
  private dials() {
    return this.signs.art('prize-dials', 1008, 110, (g) => {
      for (let i = 0; i < 8; i++) {
        g.save(); g.translate(i * 126, 0); g.beginPath(); g.rect(0, 0, 124, 110); g.clip(); g.fillStyle = '#05080b'; g.fillRect(0, 0, 126, 110); g.strokeStyle = g.fillStyle = '#e8f2f6'; g.lineWidth = 1.6; g.font = '600 11px "Barlow Semi Condensed", sans-serif';
        const bar = (x: number, y: number, w: number, h: number, a = 1) => { g.globalAlpha = a; g.fillRect(x, y, w, h); g.globalAlpha = 1; };
        bar(6, 6, 114, 13, 0.25); g.fillText(['HULL', 'POWER', 'AIR', 'CARGO', 'NAV', 'CREW', 'FUEL', 'SNACKS'][i]!, 10, 16);
        if (i === 0) { g.beginPath(); g.moveTo(63, 26); g.lineTo(80, 58); g.lineTo(100, 88); g.lineTo(76, 84); g.lineTo(63, 100); g.lineTo(50, 84); g.lineTo(26, 88); g.lineTo(46, 58); g.closePath(); g.stroke(); bar(58, 48, 10, 22, 0.7); }
        if (i === 1) for (let q = 0; q < 10; q++) bar(10 + q * 11, 98 - ((q * 41) % 60) - 10, 7, 10 + ((q * 41) % 60), 0.5 + 0.05 * q);
        if (i === 2) for (let c = 0; c < 2; c++) { g.beginPath(); for (let x = 0; x < 110; x++) g.lineTo(8 + x, 46 + c * 30 + Math.sin(x * 0.13 + c) * 9 + Math.sin(x * 0.4) * 4); g.stroke(); }
        if (i === 3) for (let q = 0; q < 24; q++) bar(9 + (q % 6) * 18.5, 26 + Math.floor(q / 6) * 19, 15, 15, (q * 7) % 5 ? 0.75 : 0.15);
        if (i === 4) { for (let r = 1; r < 4; r++) { g.beginPath(); g.arc(63, 64, r * 12, 0, 7); g.stroke(); } bar(80, 42, 5, 5); bar(44, 74, 4, 4); g.beginPath(); g.moveTo(63, 64); g.lineTo(96, 40); g.stroke(); }
        if (i === 5) for (let q = 0; q < 7; q++) { bar(10, 28 + q * 11, 6, 6); bar(22, 29 + q * 11, 40 + ((q * 29) % 50), 4, 0.6); }
        if (i === 6) { g.beginPath(); g.arc(63, 78, 36, Math.PI, 0); g.stroke(); g.beginPath(); g.moveTo(63, 78); g.lineTo(38, 58); g.stroke(); bar(24, 90, 78, 6, 0.4); }
        if (i === 7) { bar(14, 90, 98, 5); g.fillText('EMPTY. AGAIN.', 30, 60); }
        g.restore();
      }
    }).uv;
  }

  /** A framed porthole: rounded by its surround, real space through it. */
  private port(h: { a: number; b: number; y0: number; y1: number }) {
    const { k, C } = this, w = h.b - h.a, H = h.y1 - h.y0, x = (h.a + h.b) / 2, c = Math.min(w, H) * 0.24;
    k.mat(C.frame, K.metal);
    for (const s of [-1, 1]) { k.box(x + s * (w / 2 + 0.02), h.y0 - 0.09, -0.08, 0.13, H + 0.18, 0.34, 0.03); k.box(x, s < 0 ? h.y0 - 0.09 : h.y1 - 0.03, -0.08, w + 0.1, 0.12, 0.34, 0.03); }
    for (const s of [-1, 1]) for (const t of [0, 1]) { const px = x + s * (w / 2 - 0.03), py = t ? h.y1 : h.y0, dy = t ? -c : c; const A: [number, number, number] = [px, py, -0.04], B: [number, number, number] = [px - s * c, py, -0.04], D: [number, number, number] = [px, py + dy, -0.04]; (s > 0) === (t > 0) ? k.tri(A, B, D) : k.tri(A, D, B); }
    k.mat(C.steel, K.metal); for (let i = 0; i < 6; i++) for (const t of [h.y0 - 0.045, h.y1 + 0.045]) k.ball(h.a + ((i + 0.5) / 6) * w, t, 0.095, 0.014, 6);
    k.mat(C.trim, K.metal).box(x, h.y0 - 0.14, 0.06, w * 0.5, 0.025, 0.05);
  }

  /** The front of a cockpit: a deep coaming, leaning panes, a skylight, and the ship's own nose beyond. */
  private window(r: Room) {
    const { k, C } = this, big = r.kind === 'bridge', X = (r.x1 - r.x0) / 2, cx = (r.x0 + r.x1) / 2, H = r.h, sill = big ? 0.6 : 0.95, lean = big ? 1.6 : 0.95, z = r.z0, y = r.y, zb = z - lean, zt = z + 0.05, sky = 1.1, y1 = y + H, frame = mix(C.frame, C.ink, 0.4);
    const at = (t: number): [number, number] => [lerp(y + sill, y1, t), lerp(zb, zt, t)], n = big ? 6 : X > 3 ? 4 : 2;
    k.mat(frame, K.metal);
    // Coaming under the glass.
    k.quad([cx - X, y, z + 0.02], [cx + X, y, z + 0.02], [cx + X, y + sill, z + 0.02], [cx - X, y + sill, z + 0.02]); k.quad([cx - X, y + sill, z + 0.02], [cx + X, y + sill, z + 0.02], [cx + X, y + sill - 0.05, zb], [cx - X, y + sill - 0.05, zb]);
    k.box(cx, y + sill - 0.1, zb, X * 2, 0.16, 0.14, 0.02);
    for (let i = 0; i <= n; i++) {
      const x = cx - X + (i / n) * X * 2, w = i === 0 || i === n ? 0.2 : big ? 0.16 : 0.09, a = at(0), b = at(1);
      k.bar([x, a[0], a[1]], [x, b[0], b[1]], w, big ? 0.3 : 0.16);
      if (!big) k.box(x, y1 - 0.02, z + sky / 2, w, 0.1, sky + 0.1, 0.02);
    }
    if (big) { const m = at(0.62); k.box(cx, m[0], m[1], X * 2, 0.12, 0.2, 0.02); }
    k.box(cx, y1 - 0.08, zt, X * 2, 0.2, 0.2, 0.03); if (big) { k.mat(C.ceil, K.wall).sheet([r.x0, y1, z], [X * 2, 0, 0], [0, 0, sky + 0.06], 0.8); } else k.box(cx, y1 - 0.08, z + sky + 0.05, X * 2, 0.16, 0.16, 0.03);
    // Cheeks between the walls and the leaning glass.
    k.mat(C.wall, K.wall, 7); for (const s of [-1, 1]) { const x = cx + s * X, A: [number, number, number] = [x, y + sill - 0.05, zb], B: [number, number, number] = [x, y + sill - 0.05, z], D: [number, number, number] = [x, y1, z]; s > 0 ? k.tri(A, B, D) : k.tri(B, A, D); }
    k.glow(C.tone, 1.6).box(cx, y + sill + 0.005, z - lean * 0.55, X * 1.7, 0.012, 0.02);
    this.lampAt(cx, y + sill + 0.3, z - 0.1, C.tone, 1.6, 3);
  }

  /** The ship's nose as seen over the coaming. Drawn apart, because the sun reaches it. */
  nose(): Kit {
    const r = this.plan.rooms.find((q) => q.front)!, k = new Kit(), { L } = this, big = r.kind === 'bridge', cx = (r.x0 + r.x1) / 2, X = (r.x1 - r.x0) / 2 + 0.3, z = r.z0 - (big ? 1.8 : 1.1), l = big ? 26 : 7, y = r.y + (big ? 0.2 : 0.55);
    const ring = (dz: number, w: number, t: number, b: number): [number, number, number][] => [[cx - w, b, z - dz], [cx + w, b, z - dz], [cx + w, (t + b) / 2, z - dz], [cx + w * 0.72, t, z - dz], [cx - w * 0.72, t, z - dz], [cx - w, (t + b) / 2, z - dz]];
    k.mat(L.main, K.hull, 3).loft([ring(0, X, y, -2), ring(l * 0.4, X * 0.86, y - l * 0.05, -2), ring(l * 0.8, X * 0.5, y - l * 0.13, -1.8), ring(l, X * 0.2, y - l * 0.2, -1.6)], { crease: 0.5 });
    k.mat(L.trim, K.hull, 5).box(cx, y - l * 0.05, z - l * 0.24, X * 0.5, 0.12, l * 0.3, 0.04); k.mat(L.steel, K.metal);
    for (const s of [-1, 1]) { k.rod([cx + s * X * 0.5, y - l * 0.06, z - l * 0.3], [cx + s * X * 0.5, y + l * 0.03, z - l * 0.34], 0.03, 6); k.box(cx + s * X * 0.62, y - l * 0.07, z - l * 0.45, 0.5, 0.25, 0.9, 0.08); }
    return k;
  }

  private lights(r: Room) {
    if (this.taste?.light?.(this, r)) return;
    const { k, C, rng } = this, W = r.x1 - r.x0, D = r.z1 - r.z0, tall = r.h > 4, dim = r.kind === 'cockpit' ? 0.42 : r.kind === 'bridge' ? 0.5 : r.kind === 'bunks' || r.kind === 'quarters' ? 0.7 : 1, step = tall ? 5.2 : 2.7;
    const nx = Math.max(1, Math.round(W / step)), nz = Math.max(1, Math.round((D - (r.front ? 1.3 : 0)) / step)), z0 = r.z0 + (r.front ? 1.3 : 0), DD = r.z1 - z0;
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
      const x = r.x0 + ((i + 0.5) * W) / nx, z = z0 + ((j + 0.5) * DD) / nz, y = r.y + r.h;
      // Some never get round to changing the tube.
      const p = dim * (C.mixed > 0.5 && rng.chance(0.2) ? 0.16 : 1), c = rng.chance(0.2) ? mix(C.lamp, ICE, 0.4) : C.lamp;
      if (tall) {
        k.mat(C.ink, K.metal).rod([x, y - 0.7, z], [x, y, z], 0.025, 5); k.at(x, y - 1.0, z, () => { k.lathe([[0.42, 0], [0.34, 0.2], [0.12, 0.34], [0, 0.34]], 16); k.glow(c, 9 * p).lathe([[0.38, 0.03], [0, 0.031]], 16); k.glow(c, 9 * p).at(0, 0.03, 0, () => k.lathe([[0, 0], [0.38, 0.001]], 16)); });
        this.lampAt(x, y - 1.15, z, c, 60 * p, 12); if (p > 0.5) this.sparks.push({ p: [x, y - 1.05, z], c, size: 1.1, alarm: false, room: r.i });
      } else {
        const long = D >= W, w = long ? 0.24 : 0.95, d = long ? 0.95 : 0.24;
        k.mat(C.ink, K.metal).box(x, y - 0.07, z, w + 0.1, 0.07, d + 0.1, 0.02); k.glow(c, 5.5 * p).box(x, y - 0.085, z, w, 0.03, d);
        this.lampAt(x, y - 0.3, z, c, 21 * p, 5.6);
      }
    }
    // Trouble lamps, high in two corners: dead glass until they are wanted.
    const n = Math.max(1, Math.round(Math.max(W, D) / 9)), long = D >= W || r.front;
    for (let i = 0; i < n; i++) for (const s of W * D > 40 ? [-1, 1] : [1]) {
      const u = ((i + 0.5) / n) * (long ? D : W), x = long ? (s > 0 ? r.x1 - 0.14 : r.x0 + 0.14) : r.x0 + u, z = long ? r.z0 + u : s > 0 ? r.z1 - 0.14 : r.z0 + 0.14, y = r.y + (tall ? 3.0 : Math.min(2.2, r.h - 0.42));
      k.mat(C.ink, K.metal).box(x, y - 0.06, z, 0.2, 0.05, 0.2, 0.02); k.mat([0.2, 0.01, 0.006], K.glass).box(x, y - 0.01, z, 0.13, 0.13, 0.13, 0.04);
      this.mark(1, () => k.glow(RED, 16).box(x, y - 0.005, z, 0.14, 0.12, 0.14, 0.04));
      const ix = long ? -s * 0.35 : 0, iz = long ? 0 : -s * 0.35;
      this.lampAt(x + ix, y, z + iz, RED, tall ? 34 : 10, tall ? 11 : 7, true); this.sparks.push({ p: [x + ix * 0.4, y + 0.05, z + iz * 0.4], c: RED, size: 0.8, alarm: true, room: r.i });
    }
  }

  // ------------------------------------------------------------ doors

  /** The half of a doorway that faces one room, so that each side is lit and hidden with its own. */
  private doorway(d: Door, r: Room) {
    const { k, C } = this, w = d.w, h = d.h, X = d.ax === 'x', to = d.a === r ? d.b : d.a, f = (X ? r.x0 > to.x0 : r.z0 > to.z0) ? 1 : -1, D = WALL / 2 + 0.11, m = D / 2, face = WALL / 2 + 0.11;
    // Drawn with this room toward +Z.
    k.at(d.x, d.y, d.z, () => {
      k.mat(C.floor, K.deck).box(0, -0.05, WALL / 4, w, 0.06, WALL / 2 + 0.02);
      if (r.y < d.y) { const rise = d.y - r.y; k.mat(C.floor, K.deck).box(0, -rise, WALL / 2 + 0.25, w, rise / 2, 0.5, 0.02); k.mat([0.4, 0.28, 0.04], K.hazard).box(0, -rise / 2 - 0.05, WALL / 2 + 0.475, w, 0.055, 0.06); k.box(0, -0.05, WALL / 2 + 0.01, w, 0.055, 0.06); }
      for (const s of [-1, 1]) {
        k.mat(C.frame, K.metal, 2).box(s * (w / 2 + 0.12), -0.02, m, 0.26, h + 0.18, D, 0.04);
        if (this.taste) k.mat(C.steel, K.metal); else k.mat([0.4, 0.28, 0.04], K.hazard);
        k.box(s * (w / 2 + 0.12), 0.02, face - 0.004, 0.16, 0.5, 0.02);
        k.mat(C.trim, K.metal).box(s * (w / 2 - 0.002), 0.1, m, 0.02, h - 0.2, 0.09);
      }
      if (!d.arch) { const x = w / 2 + 0.12; k.mat(C.ink, K.metal).box(x, 1.12, face + 0.01, 0.15, 0.26, 0.04, 0.01); k.glow(GREEN, 5).box(x, 1.29, face + 0.033, 0.08, 0.03, 0.008); k.glow(AMBER, 2.5).box(x, 1.18, face + 0.033, 0.08, 0.05, 0.008); }
      k.mat(C.frame, K.metal, 2).box(0, h, m, w + 0.5, 0.17, D, 0.04);
      if (!d.arch) { k.glow(C.lamp, 4).box(0, h - 0.012, WALL / 2 + 0.03, w * 0.8, 0.012, 0.05); k.text(this.signs, to.name, 0, h + 0.085, face + 0.006, 0.12, C.lamp, 3.4, w); }
    }, X ? (f * Math.PI) / 2 : f > 0 ? 0 : Math.PI);
    // Light over the door.
    this.lampAt(d.x + (X ? f * 0.45 : 0), d.y + h - 0.15, d.z + (X ? 0 : f * 0.45), C.lamp, d.arch ? 2 : 4.5, 3.4);
  }
  /** One leaf of a sliding door, shut, in ship axes. */
  private leaf(d: Door, s: number): Kit {
    const { C } = this, k = new Kit(), w = d.w / 2, h = d.h;
    k.fine = 2;
    // For doors that lead along x, turning puts +x at -z, so sides swap to match the plan's leaves.
    const m = d.ax === 'x' ? -s : s;
    k.at(d.x, d.y, d.z, () => {
      k.mat(mix(C.wall, C.steel, 0.4), K.metal, 1).box(m * w / 2, 0.01, 0, w, h - 0.02, 0.09, 0.012);
      for (const f of [-1, 1]) {
        k.mat(C.low, this.taste?.door ?? K.wall, 5).box(m * w / 2, 0.16, f * 0.046, w * 0.74, 0.66, 0.02, 0.008); k.mat(mix(C.wall, C.trim, 0.12), this.taste?.door ?? K.wall, 6).box(m * w / 2, 0.98, f * 0.046, w * 0.74, h - 1.2, 0.02, 0.008);
        k.mat(C.trim, K.metal).box(m * w / 2, 0.86, f * 0.05, w * 0.98, 0.07, 0.016); (this.taste ? k.mat(C.trim, K.metal) : k.mat([0.4, 0.28, 0.04], K.hazard)).box(m * 0.045, 0.03, f * 0.047, 0.07, h - 0.08, 0.012);
        k.mat(C.ink, K.metal).box(m * 0.17, 0.98, f * 0.065, 0.045, 0.34, 0.045, 0.012);
      }
    }, d.ax === 'x' ? Math.PI / 2 : 0);
    return k;
  }
}

import { Rng, hash32 } from '../core/rng';
import { CH, Draft, S, type Spot } from './ruinplan';

/** What is under a ruin. Metres of the room itself: one comes in at +Z and goes toward -Z, and the floor inside the door is 0. */

export type VaultKind = 'nave' | 'round' | 'well';
export const VAULTS: readonly VaultKind[] = ['nave', 'round', 'well'];

export class VaultPlan extends Draft {
  readonly kind: VaultKind;
  readonly chests: (Spot & { best: boolean })[] = [];
  /** The stone with something written on it. */
  leaf: Spot = { x: 0, y: 0, z: 0, r: 0 };
  /** Where a machine stands, if there is one, and which way it looks. */
  guard: Spot = { x: 0, y: 0, z: 0, r: 0 };
  readonly door = { x: 0, y: 0, z: 9.4 };
  /** Middle of the great light, if it has one. */
  shaft: { x: number; y: number; z: number; h: number; r: number } | null = null;
  constructor(readonly seed: number, readonly tier: 1 | 2 | 3, kind?: VaultKind) {
    super(new Rng(hash32(seed, 0x7a17)), () => 0);
    this.kind = kind ?? VAULTS[hash32(seed, 0x7a18) % 3]!;
    this.entry();
    ({ nave: () => this.nave(), round: () => this.round(), well: () => this.well() })[this.kind]();
  }
  /** Four walls' worth of help: a box of stone from `y0` to `y1`. */
  private box(x: number, z: number, w: number, d: number, y0: number, y1: number, k: number = S.dark, wear = 0.12, r = 0) { return this.mass(x, z, w, d, y1, k, { y0, wear, r, b: 0.06 }); }
  private roof(x: number, z: number, w: number, d: number, y: number, k: number = S.dark) { return this.slab(x, y, z, w, 1, d, k, { wear: 0.1, b: 0.05 }); }
  /** A passage, with the way out at its end. */
  private entry() {
    this.box(0, 5.2, 4.2, 11, -1, 0, S.pave); this.roof(0, 5.2, 6, 11, 3.7);
    for (const e of [-1, 1]) { this.box(e * 2.6, 5.2, 1.2, 11, -1, 4.2); this.mark(e * 1.99, 1.1, 5.4, -e * Math.PI / 2, 6.4, 1.7, 'script'); for (const z of [1.4, 8.6]) this.box(e * 1.9, z, 0.5, 0.7, 0, 3.8, S.slab); }
    this.box(0, 11, 6, 1.2, -1, 4.2);
    this.pieces.push({ t: 'block', x: 0, y: 0.05, z: 10.38, r: 0, k: S.void, sx: 2.6, sy: 3, sz: 0.1, wear: 0, b: 0 });
    this.arc(0, 1.6, 10.3, 1.42, 0.16, 0.12, 0, Math.PI, 0, 0, 0, S.brass, false);
    this.mark(0, 1.0, 10.33, Math.PI, 1.3, 1.3, 'eye', CH.door);
    this.lamps.push({ x: 0, y: 2.6, z: 8.6, p: 5, r: 9, cold: true });
  }
  private wallMark(x: number, y: number, z: number, r: number, w: number, h: number) { this.mark(x, y, z, r, w, h, this.rng.chance(0.3) ? 'chart' : 'script'); }
  /** The wall the passage comes through: `w` wide with a hole in it. */
  private front(w: number, h: number, z = 0) {
    for (const e of [-1, 1]) this.box(e * (w / 4 + 1), z, w / 2 - 2, 1.4, -1, h);
    this.slab(0, 3.6, z, 4.2, h - 3.6, 1.4, S.dark, { wear: 0.1 });
    this.arc(0, 2.0, z - 0.7, 2.3, 0.5, 0.35, 0, Math.PI, 0, 0, 0, S.slab, false);
    this.mark(0, 4.4, z - 0.73, Math.PI, 5, 1.2, 'script', CH.door);
  }

  /** Long, tall, and all of it leading to one stone. */
  private nave() {
    const L = 34 + this.tier * 2, W = 17, H = 8.8, rng = this.rng;
    this.box(0, -L / 2, W, L, -1, 0, S.pave); this.roof(0, -L / 2, W + 2, L + 2, H);
    this.front(W + 2, H);
    this.box(0, -L - 0.5, W + 2, 1.4, -1, H);
    for (const e of [-1, 1]) {
      // Walls with a deep bay to each pair of columns.
      this.box(e * (W / 2 + 0.6), -L / 2, 1.2, L, -1, H);
      for (let i = 0; i < 5; i++) { const z = -3.5 - i * 6.2; this.box(e * (W / 2 - 0.45), z, 0.9, 1.4, 0, H, S.slab); this.column(e * 4.7, z, 0, 5.9, 0.62, { k: S.slab }); if (i < 4) this.wallMark(e * (W / 2 - 0.02), 1.0, z - 3.1, -e * Math.PI / 2, 3.6, 4.6); }
    }
    for (let i = 0; i < 5; i++) { const z = -3.5 - i * 6.2; this.arc(0, 5.2, z, 4.7, 0.7, 0.9, 0, Math.PI, 0, 0, 0, S.slab, false); for (const e of [-1, 1]) this.slab(e * 6.6, 6.55, z, 4.4, 0.9, 0.9, S.slab, { wear: 0.1 }); }
    // The dais.
    const D = -L + 5; this.box(0, D - 0.6, 9.5, 8.6, -0.5, 0.5, S.slab); this.box(0, D - 1.6, 7.4, 6.6, 0, 0.95, S.dark); this.flight(0, D + 1.65, 0, 7.2, 0.95, { to: 0.5, slope: 0.6, k: S.dark }); this.flight(0, D + 3.65, 0, 9.4, 0.5, { to: 0, slope: 0.6, k: S.slab });
    this.box(0, -L + 0.75, 5.2, 0.9, 0.9, 7.2, S.slab); this.mark(0, 2.0, -L + 1.21, 0, 4.6, 4.6, 'chart', CH.relief);
    this.leaf = { x: 0, y: 0.95, z: -L + 2.2, r: 0 };
    const spots: [number, number, number][] = [[0, 0.95, D - 0.5], [-6.9, 0, -13], [6.9, 0, -19.2], [rng.chance(0.5) ? -6.9 : 6.9, 0, -25.4]];
    for (let i = 0; i <= this.tier; i++) { const [x, y, z] = spots[i]!; this.chests.push({ x, y, z, r: i ? (x < 0 ? Math.PI / 2 : -Math.PI / 2) : 0, best: !i }); }
    this.guard = { x: 0, y: 0, z: D + 7.6, r: 0 };
    for (const [x, z] of [[-3, -6.6], [3, -6.6], [-3, -19], [3, -19]] as const) this.lamp(x, 0, z, 1.5, { p: 7, r: 12 });
    for (const e of [-1, 1]) this.lamp(e * 3.9, 0.95, D - 1.4, 1.4, { p: 8, r: 12 });
    this.lamps.push({ x: 0, y: 3.6, z: -L + 2.6, p: 6, r: 11, cold: true });
  }

  /** A drum of a room, sunk in the middle, under a hole that lets in light from somewhere there is none. */
  private round() {
    const R = 13.2, H = 9.4, cz = -R - 0.4, n = 16;
    const at = (a: number, r: number): [number, number] => [Math.sin(a) * r, cz + Math.cos(a) * r];
    // Floor in three rings, going down.
    this.pieces.push({ t: 'drum', x: 0, y: -3, z: cz, r: 0, k: S.pave, r0: 4.6, r1: 4.6, h: 1.8, n: 24, wear: 0, broken: false }); this.stone.add({ x: 0, z: cz, hw: 6, y0: -3, y1: -1.2, round: true });
    for (let i = 0; i < n * 2; i++) { const a = (i / (n * 2)) * Math.PI * 2 + Math.PI / 32; for (const [r, w, y, k] of [[5.15, 1.4, -0.8, S.slab], [6.35, 1.2, -0.4, S.dark], [9.95, 6.2, 0, S.pave]] as const) { const [x, z] = at(a, r); this.box(x, z, ((r + w / 2) * Math.PI) / n + 0.03, w, -2.2, y, k, 0.05, a); } }
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2, [x, z] = at(a, R + 0.6), w = ((R + 1.2) * Math.PI * 2) / n + 0.1;
      if (i === 0) { this.front(w + 0.4, H, z); continue; }
      this.box(x, z, w, 1.2, -1, H + 0.6, i & 1 ? S.dark : S.slab, 0.12, a);
      if (i & 1) { const [mx, mz] = at(a, R - 0.03); this.mark(mx, 0.9, mz, a + Math.PI, 3, 5.6, i % 4 === 1 ? 'chart' : 'script'); }
    }
    for (let i = 0; i < 8; i++) { const a = ((i + 0.5) / 8) * Math.PI * 2, [x, z] = at(a, 9.3); this.column(x, z, 0, 5.4, 0.6, { k: S.slab }); }
    for (let i = 0; i < 4; i++) this.arc(0, -1.4, cz, R - 0.7, 0.7, 0.8, 0.42, Math.PI - 0.42, (i / 4) * Math.PI + Math.PI / 8, 0, 0, S.slab, false);
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2, [x, z] = at(a, 9); this.slab(x, H, z, 11.6, 1, 9.4, S.dark, { wear: 0.1, r: a }); }
    this.slab(0, H + 0.9, cz, 11, 0.5, 11, S.void, { wear: 0, b: 0 });
    this.arc(0, H - 0.1, cz, 4.5, 0.5, 0.6, 0, Math.PI * 2, 0, Math.PI / 2, 0, S.brass, false);
    this.shaft = { x: 0, y: -1.2, z: cz, h: H + 1.6, r: 3.6 };
    this.pieces.push({ t: 'arc', x: 0, y: -1.18, z: cz, r: 0, k: S.brass, R: 3.4, w: 0.14, d: 0.1, a0: 0, a1: Math.PI * 2, rx: Math.PI / 2, rz: 0, ch: CH.relief });
    this.mark(0, -1.17, cz + 2.6, 0, 5.2, 5.2, 'chart', CH.relief, -Math.PI / 2);
    this.leaf = { x: 0, y: 0, z: cz - R + 1.6, r: 0 };
    for (let i = 0; i <= this.tier; i++) { const a = [Math.PI * 0.75, Math.PI * 1.25, Math.PI * 0.5, Math.PI * 1.5][i]!, [x, z] = at(a, 11.6); this.chests.push({ x, y: 0, z, r: a + Math.PI, best: !i }); }
    this.guard = { x: 0, y: -1.2, z: cz - 0.5, r: 0 };
    for (let i = 0; i < 6; i++) { const a = ((i + 0.5) / 6) * Math.PI * 2 + 0.26, [x, z] = at(a, 11.4); this.lamp(x, 0, z, 1.5, { p: 7, r: 11 }); }
    this.lamps.push({ x: 0, y: 5.2, z: cz, p: 20, r: 16, cold: true });
  }

  /** Square, and further down than it looks. */
  private well() {
    const W = 27, cz = -W / 2 - 0.3, H = 5.6, D = [-1.6, -3.2, -4.8] as const;
    // Rings of floor, each lower than the one round it.
    const ring = (o: number, i: number, y: number, k: number) => { const w = (o - i) / 2; for (const e of [-1, 1]) { this.box(e * (i / 2 + w / 2), cz, w, o, -7, y, k); this.box(0, cz + e * (i / 2 + w / 2), i, w, -7, y, k); } };
    ring(W, 19, 0, S.pave); ring(19, 14, D[0], S.slab); ring(14, 9.4, D[1], S.pave); this.box(0, cz, 9.4, 9.4, -7, D[2], S.slab);
    this.front(W + 2, H); for (const e of [-1, 1]) this.box(e * (W / 2 + 0.6), cz, 1.2, W + 2, -1, H); this.box(0, cz - W / 2 - 0.6, W + 2, 1.2, -1, H);
    this.roof(0, cz, W + 2, W + 2, H);
    for (const e of [-1, 1]) for (const f of [-1, 1]) this.column(e * 8.0, cz + f * 8.0, D[0], H - D[0] - 1.2, 0.66, { k: S.slab });
    for (const e of [-1, 1]) { this.slab(e * 8.0, H - 0.9, cz, 1.1, 0.95, W, S.slab, { wear: 0.1 }); this.slab(0, H - 0.75, cz + e * 8.0, W, 0.8, 1.1, S.slab, { wear: 0.1 }); }
    // Straight down the middle from the door, and up again on the far side.
    const go = (z: number, r: number, y: number) => this.flight(0, z, r, 3.6, y, { to: y - 1.6, slope: 0.72, k: S.dark });
    go(cz + 9.5, Math.PI, 0); go(cz + 7, Math.PI, D[0]); go(cz + 4.7, Math.PI, D[1]);
    for (const e of [-1, 1]) for (const f of [-0.5, 0.5]) this.wallMark(e * (W / 2 - 0.03), 0.8, cz + f * W * 0.55, -e * Math.PI / 2, 5, 3.6);
    this.wallMark(-7.5, 0.8, cz - W / 2 + 0.03, 0, 6, 3.6); this.wallMark(7.5, 0.8, cz - W / 2 + 0.03, 0, 6, 3.6);
    this.box(0, cz - W / 2 + 0.5, 4.8, 0.9, 0, 4.6, S.slab); this.mark(0, 0.6, cz - W / 2 + 0.96, 0, 3.8, 3.8, 'chart', CH.relief);
    this.leaf = { x: 0, y: 0, z: cz - W / 2 + 2.3, r: 0 };
    const spots: [number, number, number, number][] = [[0, D[2], cz - 2.6, 0], [-11.6, 0, cz + 2, Math.PI / 2], [11.6, 0, cz - 6, -Math.PI / 2], [-11.6, 0, cz - 8.5, Math.PI / 2]];
    for (let i = 0; i <= this.tier; i++) { const [x, y, z, r] = spots[i]!; this.chests.push({ x, y, z, r, best: !i }); }
    this.guard = { x: 0, y: D[2], z: cz + 0.4, r: 0 };
    for (const e of [-1, 1]) for (const f of [-1, 1]) this.lamp(e * 10.6, 0, cz + f * 8.8, 1.4, { p: 7, r: 12 });
    for (const e of [-1, 1]) this.lamp(e * 3.9, D[2], cz - 3.9, 1.3, { p: 8, r: 11 });
    this.lamps.push({ x: 0, y: 1.2, z: cz, p: 12, r: 13, cold: true });
  }
}

import { Rng, hash32 } from '../core/rng';
import { CH, Draft, S, type Spot } from './ruinplan';

/** The small ones, by the side of no road in particular. Something to do for a minute, and something for doing it. */
export type ShrineKind = 'circle' | 'song' | 'bowl' | 'lamps';
export const SHRINES: readonly ShrineKind[] = ['circle', 'song', 'bowl', 'lamps'];
const CALLED: Record<string, ShrineKind> = { circle: 'circle', stones: 'song', shrine: 'bowl', lamps: 'lamps' };
export type Gift = 'light' | 'ward' | 'point' | 'relic';

export class ShrinePlan extends Draft {
  readonly kind: ShrineKind;
  readonly gift: Gift;
  readonly Y: number;
  /** Stones to touch or lamps to light. The first channel is `CH.first`, one each. */
  readonly spots: Spot[] = [];
  /** Where the asking is done. */
  readonly heart: Spot;
  crown: Spot = { x: 0, y: 0, z: 0, r: 0 };
  /** For `song`: which stones, in turn. */
  readonly tune: number[] = [];
  /** For `lamps`: how long one burns. */
  readonly burn: number;
  constructor(readonly seed: number, name: string, readonly tier: number, ground: (x: number, z: number) => number, kind?: ShrineKind) {
    super(new Rng(hash32(seed, 0x5b1e)), ground);
    this.kind = kind ?? CALLED[name.toLowerCase().split(' ').pop()!] ?? SHRINES[hash32(seed, 1) % 4]!;
    const pool: Record<ShrineKind, readonly Gift[]> = { circle: ['relic', 'ward', 'point'], song: ['point', 'light', 'point'], bowl: ['ward', 'light', 'point'], lamps: ['light', 'relic', 'light'] };
    this.gift = pool[this.kind][hash32(seed, 2) % 3]!;
    this.Y = this.under(0, 0, 8, 8)[1] + 0.12;
    this.heart = { x: 0, y: this.Y, z: 0, r: 0 };
    this.burn = 0;
    ({ circle: () => this.circle(), song: () => this.song(), bowl: () => this.bowl(), lamps: () => this.lit() })[this.kind]();
    this.channels = CH.first + this.spots.length;
    if (this.kind !== 'bowl') this.lamps.push({ x: 0, y: this.heart.y + 1.7, z: 2.2, p: 5, r: 12, cold: true });
    if (this.kind === 'lamps') { let way = 0; this.spots.forEach((s, i) => { const n = this.spots[(i + 1) % this.spots.length]!; way += Math.hypot(s.x - n.x, s.z - n.z); }); this.burn = way / 4.4 + 4 - tier * 0.6; }
  }
  private floor(r: number, k: number = S.pave) {
    for (const [q, h, c] of [[r, 0, k], [r - 1.5, 0.22, S.slab]] as const) { const y1 = this.Y + h, lo = this.under(0, 0, q * 2, q * 2)[0] - 0.6; this.pieces.push({ t: 'drum', x: 0, y: lo, z: 0, r: 0, k: c, r0: q, r1: q - 0.05, h: y1 - lo, n: 18, wear: 0.3, broken: false }); this.stone.add({ x: 0, z: 0, hw: q, y0: lo, y1, round: true }); }
    this.heart.y = this.Y + 0.22;
  }
  /** Nine stones that were put up to look at each other. */
  private circle() {
    const rng = this.rng, n = 9, R = rng.range(8.4, 9.6), out = rng.int(0, n - 1), tops: number[] = [];
    this.floor(3.6);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + 0.2, x = Math.sin(a) * R, z = Math.cos(a) * R, g = this.under(x, z, 1.8, 1)[0], pair = i === (out + 3) % n || i === (out + 4) % n, h = pair ? 4.6 : rng.range(2.9, 5);
      if (i === out) { this.slab(x * 1.16, this.ground(x * 1.16, z * 1.16) - 0.25, z * 1.16, 1.7, 0.75, 4, S.pale, { r: a + 0.3, wear: 0.8 }); this.spots.push({ x, y: g, z, r: a }); continue; }
      const top = (pair ? Math.max(this.Y, g) : g) + h; tops.push(top);
      this.mass(x, z, rng.range(1.4, 1.9), 0.8, top, i % 3 ? S.pale : S.dark, { r: a, wear: 0.75, b: 0.16 });
      this.mark(x - Math.sin(a) * 0.43, g + 1.25, z - Math.cos(a) * 0.43, a + Math.PI, 1.05, 1.05, `e${(i * 5 + this.seed) % 12}`, CH.first + this.spots.length);
      this.spots.push({ x, y: g, z, r: a });
    }
    const a = ((out + 3.5) / n) * Math.PI * 2 + 0.2, q = R * Math.cos(Math.PI / n); this.slab(Math.sin(a) * q, Math.max(this.Y, this.under(Math.sin(a) * q, Math.cos(a) * q, 6, 1)[0]) + 4.5, Math.cos(a) * q, 8.2, 0.85, 1.1, S.pale, { r: a, wear: 0.6 });
    this.mark(0, this.Y + 0.24, 1.3, 0, 2.6, 2.6, 'eye', CH.door, -Math.PI / 2);
    this.crown = { x: 0, y: this.Y + 1.4, z: 0, r: 0 };
    this.rubble(rng.range(-9, 9), 12, 4, 4, 1);
  }
  /** Stones that ring, and one that remembers how it went. */
  private song() {
    const n = 4 + (this.tier > 1 ? 1 : 0), rng = this.rng;
    this.floor(3.2);
    for (let i = 0; i < n; i++) {
      const k = (i / (n - 1)) * 2 - 1, a = k * 1.25, R = 6.6, x = Math.sin(a) * R, z = -Math.cos(a) * R, h = 4.6 - i * (2.4 / (n - 1)), g = Math.max(this.Y - 0.6, this.under(x, z, 1.4, 1)[0]);
      // Each is a tall ring on a foot: the shorter, the higher.
      this.mass(x, z, 1.5, 0.9, g + 0.7, S.dark, { r: -a, wear: 0.4 });
      for (const e of [-1, 1]) this.slab(x + Math.cos(-a) * 0.52 * e, g + 0.6, z - Math.sin(-a) * 0.52 * e, 0.34, h - 0.6, 0.5, S.slab, { r: -a, wear: 0.35 });
      this.slab(x, g + h - 0.1, z, 1.5, 0.5, 0.66, S.slab, { r: -a, wear: 0.4 });
      this.pieces.push({ t: 'arc', x, y: g + 0.6 + (h - 0.6) * 0.6, z, r: -a, k: S.brass, R: 0.3, w: 0.09, d: 0.1, a0: 0, a1: Math.PI * 2, rx: 0, rz: 0, ch: CH.first + i });
      this.mark(x + Math.sin(-a) * 0.47, g + 0.08, z + Math.cos(-a) * 0.47, -a, 0.5, 0.5, `w${Math.min(5, i + 1)}`, CH.first + i);
      this.spots.push({ x: x + Math.sin(-a) * 0.9, y: g, z: z + Math.cos(-a) * 0.9, r: -a });
    }
    this.column(0, 0, this.Y + 0.22, 1.05, 0.42, { k: S.dark, cap: false }); this.mark(0, this.Y + 1.29, 0.35, 0, 0.7, 0.7, 'eye', CH.door, -Math.PI / 2);
    for (let i = 0; i < 3 + Math.min(2, this.tier); i++) { let k = rng.int(0, n - 1); if (i && k === this.tune[i - 1]) k = (k + 1) % n; this.tune.push(k); }
    this.crown = { x: 0, y: this.Y + 1.8, z: 0, r: 0 };
    this.rubble(rng.range(-8, 8), 9, 4, 4, 1);
  }
  /** A roof the size of a table, over a bowl the size of a hat. */
  private bowl() {
    const rng = this.rng, Y = this.Y, P = Y + 1.1;
    this.mass(0, -0.6, 7.6, 6.4, Y + 0.35, S.pave); this.mass(0, -0.9, 6, 4.8, P, S.pale, { wear: 0.35 });
    this.flight(0, 1.5, 0, 3, P, { to: Y + 0.35, slope: 0.6 }); this.flight(0, 2.6, 0, 4.4, Y + 0.35);
    const lost = rng.chance(0.4);
    for (const e of [-1, 1]) for (const z of [-2.7, 0.7]) this.column(e * 2.3, z, P, 3.6, 0.34, { n: 8, broken: lost && e > 0 && z > 0 ? 0.45 : 1 });
    this.slab(0, P + 4.2, lost ? -1.9 : -1, 6.2, 0.6, lost ? 3.4 : 5.2, S.dark, { wear: 0.5 }); this.slab(0, P + 4.8, lost ? -1.9 : -1, 4.4, 0.55, lost ? 2.4 : 3.6, S.pale, { wear: 0.6 }); this.slab(0, P + 5.35, lost ? -1.9 : -1, 2, 0.9, 1.6, S.pale, { wear: 0.7 });
    this.mass(0, -2.9, 3, 0.7, P + 3.2, S.dark, { y0: P - 0.2, wear: 0.2 }); this.mark(0, P + 0.9, -2.53, 0, 2.1, 2.1, 'chart', CH.door);
    this.column(0, -1.3, P, 0.75, 0.3, { k: S.slab, cap: false });
    this.pieces.push({ t: 'drum', x: 0, y: P + 0.73, z: -1.3, r: 0, k: S.brass, r0: 0.2, r1: 0.52, h: 0.24, n: 14, wear: 0, broken: false }); this.pieces.push({ t: 'arc', x: 0, y: P + 0.98, z: -1.3, r: 0, k: S.brass, R: 0.5, w: 0.07, d: 0.07, a0: 0, a1: Math.PI * 2, rx: Math.PI / 2, rz: 0, ch: CH.first });
    this.heart.y = P; this.heart.z = -0.4; this.spots.push({ x: 0, y: P + 1, z: -1.3, r: 0 });
    this.crown = { x: 0, y: P + 6.4, z: lost ? -1.9 : -1, r: 0 };
    for (const e of [-1, 1]) { this.mark(e * 3.03, Y + 0.45, -0.9, (e * Math.PI) / 2, 4, 0.55, 'script'); this.lamp(e * 4.6, Math.max(Y, this.ground(e * 4.6, 2.4)), 2.4, 1.2, { p: 7, r: 11 }); }
    this.rubble(rng.range(-7, 7), 8, 4, 4, 1);
  }
  /** Lamps that would all like to be lit at once, and have not been for some time. */
  private lit() {
    const n = 5 + (this.tier > 1 ? 1 : 0), rng = this.rng;
    this.floor(3);
    this.mass(0, 0, 1.5, 1.5, this.Y + 6.6, S.dark, { y0: this.Y, wear: 0.4 }); this.slab(0, this.Y + 6.5, 0, 2.1, 0.5, 2.1, S.pale, { wear: 0.5 });
    for (let i = 0; i < 4; i++) { const a = (i * Math.PI) / 2; this.mark(Math.sin(a) * 0.77, this.Y + 1.2, Math.cos(a) * 0.77, a, 1.15, 4.8, 'script', CH.door); }
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + rng.range(-0.12, 0.12), R = rng.range(6.4, 9.4), x = Math.sin(a) * R, z = Math.cos(a) * R, g = this.under(x, z, 1.4, 1.4)[1];
      this.mass(x, z, 1.5, 1.5, g + 0.2, S.pave, { r: a, wear: 0.6 });
      this.column(x, z, g + 0.2, 1.35, 0.2, { k: S.dark, cap: false, n: 6 });
      this.pieces.push({ t: 'drum', x, y: g + 1.52, z, r: 0, k: S.brass, r0: 0.16, r1: 0.46, h: 0.26, n: 12, wear: 0, broken: false }, { t: 'arc', x, y: g + 1.79, z, r: 0, k: S.brass, R: 0.44, w: 0.07, d: 0.08, a0: 0, a1: Math.PI * 2, rx: Math.PI / 2, rz: 0, ch: CH.first + i });
      this.spots.push({ x, y: g + 0.2, z, r: a });
    }
    this.crown = { x: 0, y: this.Y + 7.4, z: 0, r: 0 };
    this.rubble(rng.range(-6, 6), 12, 4, 4, 1);
  }
}

/** Cut where nobody would see it until it was over. */
export const SAYINGS: readonly (readonly [string, string])[] = [
  ['Under the rim', 'You did not have to stop. We noticed that you stopped.'],
  ['On the back', 'This was never for anything. It is remarkable how much use it gets.'],
  ['Small letters', 'Whoever put this up was late for something, and went anyway, and was glad.'],
  ['Along the edge', 'Go lightly. The ground is older than it lets on.'],
  ['On the plinth', 'If it worked, thank the stone. If it did not, thank the walk.'],
  ['Behind the lamp', 'One light says that somebody was here. Two say that somebody was expected.'],
  ['Very low down', 'Put here for the short ones, who are never asked. Hello.'],
  ['Scratched, not cut', 'I sat here a whole day and nothing happened. I would recommend it.'],
  ['On top, facing up', 'To the sky: we have made some notes. Tell us if we are wrong.'],
  ['Inside the crack', 'It broke in the first winter. We liked it better.'],
  ['Round the foot', 'The next one is not far. The next one is never far. That was the whole idea.'],
  ['In another hand', 'I came by after they had gone, and swept.'],
  ['Where the moss was', 'Three of us built this in an afternoon and argued about it for a century.'],
  ['On the last stone', 'That is the tune. It has another verse, but it is about somebody we knew.'],
];

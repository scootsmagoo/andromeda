import { Rng } from '../core/rng';

/** The locks the surveyors left on things. Rules only, in metres of the court in front of the door: x across it, z away from it. */

export type PuzzleKind = 'order' | 'beam' | 'pitch' | 'weights' | 'rings';
export const PUZZLES: readonly PuzzleKind[] = ['order', 'beam', 'pitch', 'weights', 'rings'];
/** What came of touching something: `note` to play, `wrong` to start again, `done` when the door should open. */
export interface Answer { how: 'note' | 'turn' | 'lift' | 'set' | 'wrong' | 'nothing' | 'done'; /** 0 low to 1 high. */ pitch?: number }
export interface Item { x: number; z: number; label: string }
export interface Puzzle {
  readonly kind: PuzzleKind;
  readonly done: boolean;
  /** What can be touched, and where it is just now. */
  items(): Item[];
  use(i: number): Answer;
  /** What to touch, in turn, to open it from here. */
  way(): number[];
  /** Leaves it as if solved. */
  finish(): void;
}

/** Signs there are to choose from. */
export const SIGNS = 12;

/** Standing stones to touch in the order that is carved by the door. */
export class OrderLock implements Puzzle {
  readonly kind = 'order';
  readonly sign: number[] = [];
  readonly order: number[] = [];
  readonly spots: { x: number; z: number; r: number }[] = [];
  at = 0;
  constructor(seed: number, tier: number) {
    const rng = new Rng(seed), n = 4 + tier, all = Array.from({ length: SIGNS }, (_, i) => i);
    for (let i = 0; i < n; i++) {
      this.sign.push(all.splice(rng.int(0, all.length - 1), 1)[0]!);
      const a = Math.PI * (0.06 + (0.88 * i) / (n - 1)), R = 8.2;
      this.spots.push({ x: -Math.cos(a) * R, z: 4 + Math.sin(a) * R * 0.95, r: Math.atan2(Math.cos(a), -Math.sin(a)) });
    }
    const left = this.sign.map((_, i) => i);
    for (let i = 0; i < 3 + Math.min(2, tier); i++) this.order.push(left.splice(rng.int(0, left.length - 1), 1)[0]!);
  }
  get done() { return this.at >= this.order.length; }
  items() { return this.spots.map((s) => ({ x: s.x, z: s.z, label: 'Touch the stone' })); }
  use(i: number): Answer {
    if (this.done) return { how: 'nothing' };
    if (this.order.indexOf(i) >= 0 && this.order.indexOf(i) < this.at) return { how: 'nothing' };
    if (this.order[this.at] !== i) { this.at = this.order[0] === i ? 1 : 0; return { how: 'wrong' }; }
    this.at++;
    return this.done ? { how: 'done', pitch: 1 } : { how: 'note', pitch: this.at / this.order.length };
  }
  way() { return this.order.slice(this.at); }
  finish() { this.at = this.order.length; }
}

/** Compass points, an eighth of a turn apart: 0 along +x, 2 along +z. */
const STEP8: readonly (readonly [number, number])[] = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
/** Light, and mirrors to bring it round to an eye. */
export class BeamLock implements Puzzle {
  readonly kind = 'beam';
  /** Metres between places a mirror may stand. */
  static readonly CELL = 2.6;
  readonly mirrors: { i: number; j: number; /** Sixteenths of a turn: which way its face looks. The back is as good. */ turn: number }[] = [];
  readonly from: { i: number; j: number; way: number };
  readonly eye: { i: number; j: number };
  private right: number[] = [];
  constructor(seed: number, tier: number) {
    const rng = new Rng(seed), want = 1 + tier, W = 3, H = 5;
    // Corridors are tried until one works out. There is always one: the last try is drawn by hand.
    const free = (i: number, j: number) => i >= -W && i <= W && j >= 0 && j <= H;
    let best: { from: [number, number, number]; path: [number, number][]; ways: number[] } | null = null;
    const eye: [number, number] = [2, -1];
    for (let t = 0; t < 1500 && !best; t++) {
      const from: [number, number, number] = [rng.chance(0.5) ? -W : W, rng.int(1, H), 0];
      from[2] = from[0] < 0 ? rng.pick([0, 0, 7, 1]) : rng.pick([4, 4, 5, 3]);
      const path: [number, number][] = [], ways = [from[2]], used = new Set([`${from[0]},${from[1]}`, `${eye[0]},${eye[1]}`]);
      let [i, j] = from, w = from[2], ok = true;
      for (let k = 0; k < want && ok; k++) {
        const len = rng.int(2, 5), [a, b] = STEP8[w]!;
        for (let q = 1; q <= len; q++) { const c = `${i + a * q},${j + b * q}`; if (!free(i + a * q, j + b * q) || used.has(c)) { ok = false; break; } used.add(c); }
        if (!ok) break;
        i += a * len; j += b * len; path.push([i, j]);
        // The last one has to see the eye.
        const di = eye[0] - i, dj = eye[1] - j, next = k < want - 1 ? (w + rng.pick([2, 2, 1, 3, 5, 6, 6, 7])) % 8 : di === 0 || dj === 0 || Math.abs(di) === Math.abs(dj) ? STEP8.findIndex(([p, r]) => p === Math.sign(di) && r === Math.sign(dj)) : -1;
        if (next < 0 || next === w || next === (w + 4) % 8) { ok = false; break; }
        w = next; ways.push(w);
        if (k === want - 1) for (let q = 1; q < Math.max(Math.abs(di), Math.abs(dj)); q++) if (used.has(`${i + Math.sign(di) * q},${j + Math.sign(dj) * q}`)) ok = false;
      }
      // Not if there is a quicker way than the one meant.
      if (ok && BeamLock.least(from, path, eye) >= (t < 1000 ? want : Math.min(2, want))) best = { from, path, ways };
    }
    best ??= { from: [-3, 2, 0], path: [[0, 2], [2, 4]], ways: [0, 1, 6] };
    this.from = { i: best.from[0], j: best.from[1], way: best.from[2] };
    this.eye = { i: eye[0], j: eye[1] };
    best.path.forEach(([i, j], k) => {
      // Square to the line half way between where light comes from and where it has to go: in sixteenths.
      const right = ((best!.ways[k]! + 4) * 2 + best!.ways[k + 1]! * 2) / 2 % 8;
      this.right.push(right);
      this.mirrors.push({ i, j, turn: (right + rng.int(1, 7)) % 8 });
    });
    if (tier > 1) for (let t = 0; t < 40; t++) {
      // One that is only there to be helpful.
      const i = rng.int(-W, W), j = rng.int(0, H);
      if (this.mirrors.some((m) => Math.abs(m.i - i) + Math.abs(m.j - j) < 2) || Math.abs(i - this.from.i) + Math.abs(j - this.from.j) < 2 || this.crossed(best, i, j) || BeamLock.least(best.from, [...best.path, [i, j]], eye) < Math.min(want, BeamLock.least(best.from, best.path, eye))) continue;
      this.mirrors.push({ i, j, turn: rng.int(0, 7) });
      break;
    }
    if (this.done) this.mirrors[0]!.turn = (this.mirrors[0]!.turn + 1) % 8;
  }
  private crossed(b: { from: [number, number, number]; path: [number, number][] }, i: number, j: number) {
    const all: [number, number][] = [[b.from[0], b.from[1]], ...b.path, [this.eye.i, this.eye.j]];
    for (let k = 0; k + 1 < all.length; k++) { const [a, c] = all[k]!, [d, e] = all[k + 1]!, n = Math.max(Math.abs(d - a), Math.abs(e - c)); for (let q = 0; q <= n; q++) if (a + ((d - a) / n) * q === i && c + ((e - c) / n) * q === j) return true; }
    return false;
  }
  /** Fewest mirrors that could bring the light to the eye, turned any way at all. */
  static least(from: readonly [number, number, number], mirrors: readonly (readonly [number, number])[], eye: readonly [number, number]): number {
    let edge: [number, number, number][] = [[from[0], from[1], from[2]]];
    const seen = new Set<string>();
    for (let n = 0; n <= mirrors.length && edge.length; n++) {
      const next: [number, number, number][] = [];
      for (const [i, j, w] of edge) {
        const [a, b] = STEP8[w]!;
        for (let k = 1; k < 9; k++) {
          const x = i + a * k, y = j + b * k;
          if (x === eye[0] && y === eye[1]) return n;
          if (mirrors.some((m) => m[0] === x && m[1] === y)) { for (let q = 0; q < 8; q++) if (q !== w && q !== (w + 4) % 8 && !seen.has(`${x},${y},${q}`)) { seen.add(`${x},${y},${q}`); next.push([x, y, q]); } break; }
          if (y < -1) break;
        }
      }
      edge = next;
    }
    return 99;
  }
  static place(i: number, j: number) { return { x: i * BeamLock.CELL, z: j * BeamLock.CELL }; }
  /** Where the light goes, and whether it gets there. */
  trace(): { pts: { x: number; z: number }[]; hit: boolean; met: number[] } {
    let { i, j, way } = this.from, w = way;
    const pts = [BeamLock.place(i, j)], met: number[] = [];
    for (let n = 0; n < 12; n++) {
      const [a, b] = STEP8[w]!;
      let k = 1, m = -1;
      for (; k < 9; k++) {
        if (i + a * k === this.eye.i && j + b * k === this.eye.j) { pts.push(BeamLock.place(this.eye.i, this.eye.j)); return { pts, hit: true, met }; }
        m = this.mirrors.findIndex((q) => q.i === i + a * k && q.j === j + b * k);
        if (m >= 0) break;
        // The steps up to the door are in the way.
        if (j + b * k < -1) break;
      }
      i += a * k; j += b * k; pts.push(BeamLock.place(i, j));
      if (m < 0) return { pts, hit: false, met };
      const back = (w + 4) % 8, next = (this.mirrors[m]!.turn - back + 8) % 8;
      met.push(m);
      // Edge on, or straight back where it came from.
      if (next === back || next === w || met.length > 9) return { pts, hit: false, met };
      w = next;
    }
    return { pts, hit: false, met };
  }
  get done() { return this.trace().hit; }
  items() { return this.mirrors.map((m) => ({ ...BeamLock.place(m.i, m.j), label: 'Turn the mirror' })); }
  use(i: number): Answer {
    if (this.done) return { how: 'nothing' };
    const m = this.mirrors[i]!;
    m.turn = (m.turn + 1) % 8;
    return this.done ? { how: 'done', pitch: 1 } : { how: 'turn', pitch: this.trace().met.length / this.mirrors.length };
  }
  way() { return this.right.flatMap((r, i) => Array.from({ length: (r - this.mirrors[i]!.turn + 8) % 8 }, () => i)); }
  finish() { this.right.forEach((r, i) => { this.mirrors[i]!.turn = r; }); }
}

/** Stones that ring. The door hums what it would like to hear, and the same notes are carved beside it as waves. */
export class PitchLock implements Puzzle {
  readonly kind = 'pitch';
  readonly notes = 5;
  readonly want: number[]; readonly now: number[];
  readonly spots: { x: number; z: number }[];
  constructor(seed: number, tier: number) {
    const rng = new Rng(seed), n = tier > 2 ? 4 : 3;
    this.want = Array.from({ length: n }, () => rng.int(0, 4));
    if (this.want.every((w) => w === this.want[0])) this.want[0] = (this.want[0]! + 2) % 5;
    this.now = this.want.map((w) => (w + rng.int(1, 4)) % 5);
    this.spots = this.want.map((_, i) => { const k = (i / (n - 1)) * 2 - 1; return { x: k * 7.5, z: 9.5 - Math.abs(k) * 3.4 }; });
  }
  get done() { return this.want.every((w, i) => w === this.now[i]); }
  items() { return this.spots.map((s) => ({ ...s, label: 'Strike the stone' })); }
  use(i: number): Answer {
    if (this.done) return { how: 'nothing' };
    this.now[i] = (this.now[i]! + 1) % 5;
    return { how: this.done ? 'done' : 'note', pitch: this.now[i]! / 4 };
  }
  way() { return this.want.flatMap((w, i) => Array.from({ length: (w - this.now[i]! + 5) % 5 }, () => i)); }
  finish() { this.want.forEach((w, i) => { this.now[i] = w; }); }
}

/** Weights with their weight cut into them, and pans that want a certain amount. Items: first the weights, then the pans. */
export class WeightLock implements Puzzle {
  readonly kind = 'weights';
  readonly weight: number[]; readonly want: number[];
  /** Which pan each weight is in, or -1 for where it was found. */
  readonly in: number[];
  held = -1;
  private sums: number[][];
  readonly pans: { x: number; z: number }[]; readonly homes: { x: number; z: number }[];
  constructor(seed: number, tier: number) {
    const rng = new Rng(seed), n = 3 + tier;
    this.weight = Array.from({ length: n }, (_, i) => i + 1);
    for (let i = n - 1; i > 0; i--) { const j = rng.int(0, i); [this.weight[i], this.weight[j]] = [this.weight[j]!, this.weight[i]!]; }
    this.in = this.weight.map(() => -1);
    const bag = this.weight.map((_, i) => i), take = () => bag.splice(rng.int(0, bag.length - 1), 1)[0]!;
    this.sums = tier < 2 ? [[take(), take()], [take()]] : [[take(), take()], [take()], [take()]];
    if (tier > 2) this.sums[2]!.push(take());
    for (let i = this.sums.length - 1; i > 0; i--) { const j = rng.int(0, i); [this.sums[i], this.sums[j]] = [this.sums[j]!, this.sums[i]!]; }
    this.want = this.sums.map((s) => s.reduce((a, i) => a + this.weight[i]!, 0));
    const p = this.want.length;
    this.pans = this.want.map((_, i) => ({ x: (i - (p - 1) / 2) * 5.2, z: 4.2 }));
    this.homes = this.weight.map((_, i) => ({ x: (i - (n - 1) / 2) * 3, z: 10.6 + Math.sin(i * 2.4 + seed) * 0.9 }));
  }
  load(pan: number) { return this.in.reduce((n, p, i) => n + (p === pan ? this.weight[i]! : 0), 0); }
  get done() { return this.held < 0 && this.want.every((w, i) => this.load(i) === w); }
  /** Where a weight is: at home, or its place in a pan. In somebody's arms it is nowhere. */
  spot(i: number): { x: number; z: number; pan: number } {
    const p = this.in[i]!;
    if (p < 0) return { ...this.homes[i]!, pan: -1 };
    const n = this.in.slice(0, i).filter((q) => q === p).length;
    return { x: this.pans[p]!.x + (n === 0 ? -0.42 : 0.42), z: this.pans[p]!.z, pan: p };
  }
  items(): Item[] {
    const far = { x: 0, z: 1e4, label: '' };
    return [...this.weight.map((_, i) => (this.held >= 0 ? (this.held === i ? { ...this.homes[i]!, label: 'Put it back' } : far) : { ...this.spot(i), label: 'Pick up the weight' })), ...this.pans.map((p) => (this.held >= 0 ? { ...p, label: 'Set the weight down' } : far))];
  }
  use(k: number): Answer {
    const n = this.weight.length;
    if (this.done) return { how: 'nothing' };
    if (this.held < 0) { if (k >= n) return { how: 'nothing' }; this.held = k; this.in[k] = -1; return { how: 'lift' }; }
    if (k < n) { if (k !== this.held) return { how: 'nothing' }; this.held = -1; return { how: 'set', pitch: 0 }; }
    const pan = k - n;
    if (this.in.filter((p) => p === pan).length >= 2) return { how: 'nothing' };
    this.in[this.held] = pan; this.held = -1;
    return this.done ? { how: 'done', pitch: 1 } : { how: 'set', pitch: Math.min(1, this.load(pan) / this.want[pan]!) };
  }
  way() {
    const n = this.weight.length, out: number[] = [];
    const at = [...this.in], goal = this.weight.map((_, i) => this.sums.findIndex((s) => s.includes(i))), h = this.held;
    if (h >= 0) { const g = goal[h]!; if (g >= 0 && at.filter((p) => p === g).length < 2) { out.push(n + g); at[h] = g; } else out.push(h); }
    // Clear out whatever does not belong first, so that there is always room.
    goal.forEach((g, i) => { if (at[i]! >= 0 && at[i] !== g) { out.push(i, i); at[i] = -1; } });
    goal.forEach((g, i) => { if (g >= 0 && at[i] !== g) out.push(i, n + g); });
    return out;
  }
  finish() { this.held = -1; this.weight.forEach((_, i) => { this.in[i] = this.sums.findIndex((s) => s.includes(i)); }); }
}

/** Three rings in the floor, each with a mark, to be brought round to where the carving has them. */
export class RingLock implements Puzzle {
  readonly kind = 'rings';
  /** Eighths of a turn, inner ring first. */
  readonly now: number[]; readonly want: number[];
  /** What else goes round with each. */
  readonly drag: number[][];
  readonly posts = [{ x: -3.4, z: 13 }, { x: 0, z: 13.6 }, { x: 3.4, z: 13 }];
  readonly mid = { x: 0, z: 6.2 };
  constructor(seed: number, tier: number) {
    const rng = new Rng(seed);
    this.want = [0, 1, 2].map(() => rng.int(0, 7));
    this.now = this.want.map((w) => (w + rng.int(1, 7)) % 8);
    this.drag = tier < 2 ? [[1, 0, 0], [0, 1, 0], [0, 0, 1]] : tier < 3 ? [[1, 0, 0], [1, 1, 0], [0, 0, 1]] : [[1, 0, 0], [1, 1, 0], [0, -1, 1]];
  }
  get done() { return this.want.every((w, i) => w === this.now[i]); }
  items() { return this.posts.map((p) => ({ ...p, label: 'Turn the ring' })); }
  use(i: number): Answer {
    if (this.done) return { how: 'nothing' };
    this.drag[i]!.forEach((d, k) => { this.now[k] = (this.now[k]! + d + 8) % 8; });
    return { how: this.done ? 'done' : 'turn', pitch: this.now[i]! / 8 };
  }
  way() {
    // The last ring moves nothing after it, so take them from the outside in.
    const at = [...this.now], out: number[] = [];
    for (const i of [2, 1, 0]) while (at[i] !== this.want[i]) { this.drag[i]!.forEach((d, k) => { at[k] = (at[k]! + d + 8) % 8; }); out.push(i); }
    return out;
  }
  finish() { this.want.forEach((w, i) => { this.now[i] = w; }); }
}

export const makePuzzle = (kind: PuzzleKind, seed: number, tier: number): Puzzle => new { order: OrderLock, beam: BeamLock, pitch: PitchLock, weights: WeightLock, rings: RingLock }[kind](seed, tier);

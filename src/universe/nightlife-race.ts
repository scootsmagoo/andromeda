import { Rng, hash32 } from '../core/rng';

/** A track under a roof, and what a sled does on it. All of it in two numbers: how far round, and how far out from the middle of the road. */
export const WIDE = 4.6, LAPS = 3, TOP = 25, GRIP = 14;
export interface Bend { x: number; z: number; /** Forward. */ tx: number; tz: number; /** How sharply it turns; over 0 the middle of the bend is on the right. */ k: number }
export class Loop {
  readonly long: number; readonly pts: Bend[] = []; private step: number; /** Bars to hop over, and plates that push, how far round and how far out. */ readonly bars: number[] = []; readonly pads: { s: number; u: number }[] = [];
  constructor(seed: number, A = 43, B = 23) {
    const r = new Rng(hash32(seed, 0x7ac)), a2 = r.range(2.5, 5.5) * (r.chance(0.5) ? 1 : -1), b3 = r.range(1.6, 3.2), p3 = r.range(-0.5, 0.5), M = 1800, raw: [number, number][] = []; for (let i = 0; i < M; i++) { const t = Math.PI / 2 - (i / M) * Math.PI * 2; raw.push([A * Math.cos(t) + a2 * Math.cos(2 * t) + a2, B * Math.sin(t) + b3 * (Math.sin(3 * t + p3) + 1) - b3]); }
    const at = [0]; for (let i = 1; i <= M; i++) { const a = raw[i - 1]!, b = raw[i % M]!; at.push(at[i - 1]! + Math.hypot(b[0] - a[0], b[1] - a[1])); } this.long = at[M]!; const n = Math.round(this.long / 0.75); this.step = this.long / n; const P: [number, number][] = [];
    for (let i = 0, j = 0; i < n; i++) { const s = i * this.step; while (at[j + 1]! < s) j++; const f = (s - at[j]!) / (at[j + 1]! - at[j]!), a = raw[j]!, b = raw[(j + 1) % M]!; P.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]); }
    for (let i = 0; i < n; i++) { const a = P[(i + n - 2) % n]!, b = P[(i + 2) % n]!, l = Math.hypot(b[0] - a[0], b[1] - a[1]); this.pts.push({ x: P[i]![0], z: P[i]![1], tx: (b[0] - a[0]) / l, tz: (b[1] - a[1]) / l, k: 0 }); }
    for (let i = 0; i < n; i++) { const a = this.pts[(i + n - 3) % n]!, b = this.pts[(i + 3) % n]!; this.pts[i]!.k = (a.tx * b.tz - a.tz * b.tx) / (6 * this.step); }
    // Bars stand on the straighter parts, or nobody would forgive it. Plates are never on the easy line.
    for (const f of [0.19, 0.44, 0.76]) { let best = 0, low = 9; for (let q = -0.05; q <= 0.05; q += 0.01) { const s = (f + q) * this.long, k = Math.abs(this.at(s).k) + Math.abs(this.at(s + 9).k); if (k < low) { low = k; best = s; } } this.bars.push(best); }
    for (const f of [0.08, 0.32, 0.55, 0.64, 0.9]) { const s = f * this.long, k = this.at(s).k; this.pads.push({ s, u: (k > 0 ? -1 : 1) * r.range(1.4, 3) }); }
  }
  /** Somewhere round it, in between its points. */
  at(s: number, out: Bend = { x: 0, z: 0, tx: 0, tz: 0, k: 0 }): Bend { const n = this.pts.length, q = ((((s / this.step) % n) + n) % n), i = Math.floor(q), f = q - i, a = this.pts[i]!, b = this.pts[(i + 1) % n]!; out.x = a.x + (b.x - a.x) * f; out.z = a.z + (b.z - a.z) * f; out.tx = a.tx + (b.tx - a.tx) * f; out.tz = a.tz + (b.tz - a.tz) * f; out.k = a.k + (b.k - a.k) * f; return out; }
}
export interface Sled { /** Metres gone since the line, all laps together. */ s: number; u: number; v: number; du: number; y: number; vy: number; /** 1 is as good as anybody. */ skill: number; line: number; over: number; /** When it finished, or 0. */ done: number; /** What has just happened to it. */ hit: 0 | 1 | 2 | 3 | 4 }
export const sled = (i: number, skill: number, r: Rng): Sled => ({ s: -2.5 - Math.floor(i / 2) * 3, u: i % 2 ? 1.6 : -1.6, v: 0, du: 0, y: 0, vy: 0, skill, line: r.range(-0.8, 0.8), over: 0, done: 0, hit: 0 });
export interface Hands { go: number; turn: number; hop: boolean }
const q0: Bend = { x: 0, z: 0, tx: 0, tz: 0, k: 0 };
/** What somebody who has done this before does next. */
export function steer(L: Loop, o: Sled, all: readonly Sled[], r: Rng): Hands {
  let worst = 0, k0 = 0; for (let d = 2; d <= 16; d += 2) { const k = L.at(o.s + d, q0).k; if (Math.abs(k) > Math.abs(worst)) worst = k; if (d === 6) k0 = k; } const inside = Math.max(-3.1, Math.min(3.1, k0 * 70)) + o.line, cap = Math.sqrt((GRIP * (0.86 + 0.12 * o.skill)) / (0.55 * Math.max(1e-4, Math.abs(worst)))); let want = inside;
  for (const p of L.pads) { const d = (((p.s - o.s) % L.long) + L.long) % L.long; if (d < 16 && o.skill > 0.6 && Math.abs(p.u - o.u) < 3) want = p.u; } for (const e of all) if (e !== o && e.s - o.s > 0 && e.s - o.s < 4 && Math.abs(e.u - o.u) < 1.2) want += e.u > o.u ? -1.8 : 1.8;
  let hop = false; for (const b of L.bars) { const d = (((b - o.s) % L.long) + L.long) % L.long; if (d < o.v * 0.3 && d > o.v * 0.12 && o.y <= 0 && r.chance(0.12 + 0.3 * o.skill)) hop = true; }
  return { go: o.v > cap ? -0.5 : 1, turn: Math.max(-1, Math.min(1, (want - o.u) * 0.9 - o.du * 0.35)), hop };
}
/** One sled for one moment. `u` over 0 is to the right. */
export function ride(L: Loop, o: Sled, h: Hands, all: readonly Sled[], dt: number, clock: number) {
  const b = L.at(o.s, q0), up = o.y > 0; o.hit = 0; let top = TOP * (0.9 + 0.1 * o.skill); for (const e of all) { const d = e.s - o.s; if (e !== o && d > 1.5 && d < 8 && Math.abs(e.u - o.u) < 1.15) { top *= 1.07; break; } } if (o.over > 0) { o.over -= dt; top += 6; }
  if (o.done) { h = { go: 0.4, turn: h.turn, hop: h.hop }; top *= 0.6; } if (h.go > 0) o.v += 10 * h.go * (1 - o.v / top) * dt * (o.v > top ? 0.35 : 1.6); else o.v += (h.go < 0 ? 15 * h.go : -3) * dt; o.v = Math.max(0, o.v);
  // Out of a bend, as everything is. In the air there is nothing to hold on to.
  o.du += ((up ? 0 : h.turn * GRIP) - o.v * o.v * b.k * 0.55 * (up ? 0.6 : 1) - o.du * (up ? 0.3 : 2.4)) * dt; o.u += o.du * dt; const e = WIDE - 0.55; if (Math.abs(o.u) > e) { o.u = Math.sign(o.u) * e; if (Math.abs(o.du) > 1.5) o.hit = 1; o.du *= -0.25; o.v *= 1 - 1.1 * dt; if (!o.hit && o.v > 6) o.hit = 4; }
  if (h.hop && !up) { o.vy = 4.3; o.y = 0.01; } if (o.y > 0) { o.vy -= 11.5 * dt; o.y += o.vy * dt; if (o.y <= 0) { o.y = 0; o.vy = 0; } }
  const was = o.s; o.s += (o.v * dt) / Math.max(0.6, 1 + o.u * -b.k * -1); const lap = Math.floor(o.s / L.long) * L.long, old = was - lap, now = o.s - lap; for (const s of L.bars) if (old < s && now >= s && o.y < 0.42) { o.v *= 0.52; o.hit = 2; } for (const p of L.pads) if (old < p.s && now >= p.s && Math.abs(o.u - p.u) < 1.05 && o.y < 0.3) { o.v += 4.5; o.over = 1.3; o.hit = 3; }
  for (const q of all) if (q !== o) { const ds = q.s - o.s, du = q.u - o.u; if (Math.abs(ds) < 1.9 && Math.abs(du) < 0.95 && Math.abs(q.y - o.y) < 0.8) { const s = du > 0 ? -1 : 1; o.u += s * 1.6 * dt; o.du += s * 5 * dt; if (ds > 0) o.v *= 1 - 0.6 * dt; } }
  if (!o.done && o.s >= L.long * LAPS) o.done = clock;
}
export const order = (all: readonly Sled[]) => [...all.keys()].sort((a, b) => { const p = all[a]!, q = all[b]!; return p.done && q.done ? p.done - q.done : p.done ? -1 : q.done ? 1 : q.s - p.s; });

import { clamp, damp, smoothstep } from '../../../core/math';
import { HIGH, Z, swing, type Track } from './plan';

/** The racing itself: eight ships as numbers along, across and above a track. Nothing in here knows about pictures or keys, so it can be raced a thousand times in a test. */

export type Item = 'wind' | 'invoice' | 'soup' | 'umbrella' | 'anvil' | 'error';
export const ITEMS: Record<Item, { name: string; does: string; css: string }> = {
  wind: { name: 'Tinned wind', does: 'Four seconds of somebody else’s gale', css: '#7fe9ff' },
  invoice: { name: 'The invoice', does: 'Finds the ship ahead and bills it for speed', css: '#ff9c8a' },
  soup: { name: 'Hot soup', does: 'Spills on the road behind you', css: '#ffb03a' },
  umbrella: { name: 'The umbrella', does: 'Turns the next bad thing away', css: '#c79bff' },
  anvil: { name: 'The anvil', does: 'Nothing moves you. You move everybody', css: '#b9c4d6' },
  error: { name: 'Clerical error', does: 'You and the ship ahead swap places', css: '#9dff8a' },
};
export const KINDS = Object.keys(ITEMS) as Item[];

/** How a ship goes round. All against 1. */
export interface Trim { top: number; pull: number; grip: number; mass: number; half: number; len: number }
/** How somebody drives. 0 to 1 unless it says otherwise. */
export interface Manner { skill: number; /** Goes out of the way to hit people. */ temper: number; wander: number; /** Takes corners sideways. */ flair: number; /** Sits in the way of whoever is behind. */ block: number; /** Mistakes a minute. */ slips: number; /** Saves the boost for the last lap. */ patient?: boolean; /** Seconds ahead of (more than 0) or behind the player it would like to be. */ want: number }
export interface Drive { steer: number; lift: number; gas: boolean; brake: boolean; drift: number; burn: boolean; use: boolean }
export const idle = (): Drive => ({ steer: 0, lift: 0, gas: false, brake: false, drift: 0, burn: false, use: false });

export interface Racer {
  id: string; me: boolean; trim: Trim; man: Manner; in: Drive;
  /** Metres since the start line, laps and all; across; up. */ d: number; x: number; y: number; v: number; vx: number; vy: number;
  /** Boost, 0 to 1. Turbo is what a pad, a drift or a hoop has just given: seconds. */ fuel: number; turbo: number; push: number; burning: boolean;
  /** Which way it is sliding, how long for, and how well. */ drift: number; charge: number;
  slip: number; behind: string; item: Item | null; hold: number;
  /** Seconds left of each. */ wind: number; umbrella: number; anvil: number; soupy: number; stun: number; billed: number;
  /** Lean and yaw as they should be drawn, radians. */ yaw: number; roll: number; scrape: number;
  place: number; lap: number; laps: number[]; mark: number; done: number; band: number; goof: number; aim: number; think: number; foe: string; foeT: number; spun: number;
}
export type Ev = { k: 'pass' | 'ram' | 'wall' | 'use' | 'hit' | 'block' | 'pad' | 'hoop' | 'crate' | 'lap' | 'finish' | 'drift' | 'near' | 'slip' | 'hazard' | 'swap' | 'jump' | 'land' | 'full'; who: Racer; to?: Racer; item?: Item; n?: number };
export interface Soup { d: number; x: number; t: number; by: string }
export interface Bill { d: number; x: number; y: number; v: number; by: string; to: Racer; t: number }

/** Metres a second, flat out, with nothing helping. */
export const FLAT = 1120, MOST = 2500;
const ACROSS = 330;

/** A ship of ours, by how it flies elsewhere: big ones are slow to get going and to turn, and win every argument. */
export function trimOf(p: { speed: number; turn: number; radius: number }): Trim {
  const big = smoothstep(7, 45, p.radius);
  return { top: 1 + clamp((p.speed - 1) * 0.05, -0.03, 0.03) + 0.035 * big, pull: 1.12 - 0.36 * big + clamp((p.speed - 1) * 0.16, -0.06, 0.1), grip: clamp(1.06 + (p.turn - 1) * 0.16 - 0.1 * big, 0.86, 1.14), mass: 0.8 + 3.4 * big, half: clamp(p.radius * 0.5, 6, 20), len: clamp(p.radius * 1.7, 16, 62) };
}
const fresh = (id: string, me: boolean, trim: Trim, man: Manner): Racer => ({ id, me, trim, man, in: idle(), d: 0, x: 0, y: 14, v: 0, vx: 0, vy: 0, fuel: 0.35, turbo: 0, push: 0, burning: false, drift: 0, charge: 0, slip: 0, behind: '', item: null, hold: 0, wind: 0, umbrella: 0, anvil: 0, soupy: 0, stun: 0, billed: 0, yaw: 0, roll: 0, scrape: 0, place: 1, lap: 0, laps: [], mark: 0, done: 0, band: 1, goof: 0, aim: 0, think: 0, foe: '', foeT: 0, spun: 0 });

export class Race {
  readonly all: Racer[] = []; readonly soups: Soup[] = []; readonly bills: Bill[] = []; readonly ev: Ev[] = [];
  /** Seconds since the start; less than nothing before it. */ t = 0; rolling = false; taken: Float64Array; order: Racer[] = [];
  /** How hard the others try, against 1. */ level = 1; hazards = true; items = true; /** How kind it is to the player, 0 to 1: the road holds them better, and whoever is in front waits a little. */ ease = 0;
  private seed = 1;
  constructor(readonly track: Track, readonly laps: number) { this.taken = new Float64Array(track.crates.length).fill(-99); }
  private rnd() { this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0; return this.seed / 4294967296; }
  sow(n: number) { this.seed = (n >>> 0) || 1; }
  add(id: string, me: boolean, trim: Trim, man: Manner): Racer { const r = fresh(id, me, trim, man); this.all.push(r); this.order.push(r); return r; }
  /** Two by two behind the line, in the order given. */
  grid(list: readonly Racer[]) { list.forEach((r, i) => { r.d = -70 - Math.floor(i / 2) * 85 - (i % 2) * 34; r.x = i % 2 ? 48 : -48; r.y = 14; r.v = r.vx = r.vy = 0; r.place = i + 1; }); this.order = [...list]; this.t = 0; this.rolling = false; }
  get me() { return this.all.find((r) => r.me) ?? null; }
  private say(e: Ev) { if (this.ev.length < 60) this.ev.push(e); }

  step(dt: number) {
    if (!(dt > 0)) return;
    if (this.rolling) this.t += dt;
    const me = this.me;
    for (const r of this.all) { if (!r.me || r.done || r.man.skill > 0) this.think(r, me, dt); this.move(r, dt); }
    if (this.rolling) { this.meet(dt); this.throwing(dt); }
    this.rank();
  }

  private move(r: Racer, dt: number) {
    const T = this.track, s = T.wrap(r.d), W = T.num(T.w, s) - r.trim.half, kr = T.num(T.kr, s), z = T.kind(s), i = r.in, was = r.d;
    for (const k of ['turbo', 'wind', 'umbrella', 'anvil', 'soupy', 'stun', 'billed', 'foeT', 'spun'] as const) if (r[k] > 0) r[k] = Math.max(0, r[k] - dt);
    if (!this.rolling) { r.y += (14 + Math.sin(r.x + this.seed % 7) - r.y) * damp(2, dt); r.yaw *= Math.exp(-dt * 4); r.roll *= Math.exp(-dt * 4); return; }
    // Forward.
    const on = r.stun > 0 ? 0 : 1; r.burning = i.burn && r.fuel > 0.01 && on > 0 && i.gas; if (r.burning) r.fuel = Math.max(0, r.fuel - dt * 0.3);
    if (r.turbo <= 0) r.push = Math.max(0, r.push - dt * 1.4);
    let k = 1 + r.push + (r.burning ? 0.36 : 0) + (r.wind > 0 ? 0.5 : 0) + 0.13 * r.slip; if (r.billed > 0) k *= 0.62; if (r.soupy > 0) k *= 0.8; if (r.anvil > 0) k *= 1.04; if (r.scrape > 0) k *= 0.84 + (r.me ? 0.1 * this.ease : 0); if (r.drift) k *= 0.97;
    const top = Math.min(MOST, FLAT * r.trim.top * r.band * k), goal = r.done ? FLAT * 0.62 : i.brake ? 260 : i.gas ? top : top * 0.5;
    r.v += (goal - r.v) * damp((goal > r.v ? 0.85 * r.trim.pull * (k > 1.2 ? 2.4 : 1) : i.brake ? 1.7 : 0.8), dt); if (r.stun > 0) r.v *= Math.exp(-dt * 0.9);
    // Across: the stick asks for a speed sideways, a bend throws everybody outward, and the road holds on to most of that.
    const fast = clamp(r.v / FLAT, 0.25, 2), grip = r.trim.grip * (r.soupy > 0 ? 0.28 : 1) * (r.stun > 0 ? 0.3 : 1);
    if (i.drift && !r.drift && r.v > 520 && on) { r.drift = i.drift; r.charge = 0; } else if (r.drift && (i.drift !== r.drift || r.v < 420 || !on)) this.release(r, i.drift === 0);
    let want = clamp(i.steer, -1, 1) * ACROSS; if (r.drift) want = r.drift * ACROSS * (0.95 + 0.75 * clamp(i.steer * r.drift, -0.85, 1));
    r.vx += (want * Math.sqrt(fast) * (0.6 + 0.4 * grip) - r.vx) * damp(4.6 * grip * (r.drift ? 0.72 : 1), dt); r.vx -= kr * r.v * r.v * (r.drift ? 0.15 : 0.27) * (r.me ? 1 - 0.55 * this.ease : 1) * (r.anvil > 0 ? 0.6 : 1) * dt;
    if (r.soupy > 0) r.vx += Math.sin(this.t * 7 + r.x) * 900 * dt;
    r.x += r.vx * dt;
    if (r.drift) { const work = clamp(Math.abs(kr) * 1500 * (kr * r.drift > 0 ? 1 : 0.2), 0, 1); r.charge = Math.min(3, r.charge + dt * (0.42 + 0.75 * work)); }
    // Up and down: it settles close to the road by itself.
    r.vy += (clamp(i.lift, -1, 1) * 190 - (r.y - 14) * (Math.abs(i.lift) > 0.12 ? 0 : 1.1) - r.vy) * damp(5, dt); r.y += r.vy * dt; if (r.y < 9) { r.y = 9; r.vy = Math.abs(r.vy) * 0.2; } else if (r.y > HIGH) { r.y = HIGH; r.vy = Math.min(0, r.vy); }
    // Walls.
    const a = Math.abs(r.x); r.scrape = Math.max(0, r.scrape - dt * 5);
    if (a > W) {
      const sg = Math.sign(r.x), hit = Math.max(0, r.vx * sg); r.x = sg * W; r.vx = -sg * Math.min(hit * 0.4, 160); r.scrape = 1;
      if (hit > 90) { r.v *= 1 - clamp(hit / 2600, 0, 0.16); if (r.drift) { r.drift = 0; r.charge = 0; } this.say({ k: 'wall', who: r, n: hit }); }
    }
    r.d += r.v * dt;
    // As it looks: nose into the turn, and further in a drift; wings with it.
    const lean = clamp(r.vx / 420, -1, 1); r.yaw += (lean * 0.2 + r.drift * 0.5 + (r.stun > 0 ? Math.sin(this.t * 9) * 0.7 : 0) - r.yaw) * damp(7, dt); r.roll += (lean * 0.55 + r.drift * 0.3 + clamp(kr * r.v * 0.18, -0.3, 0.3) - r.roll) * damp(6, dt);
    this.gather(r, was, s, z);
  }
  /** Letting go of a drift: the longer it was held, the harder it throws you out of it. */
  private release(r: Racer, clean: boolean) {
    const c = r.charge; r.drift = 0; r.charge = 0; if (!clean || c < 0.55) return;
    const lv = c > 1.9 ? 3 : c > 1.15 ? 2 : 1; this.kick(r, [0.2, 0.28, 0.38][lv - 1]!, [0.5, 0.85, 1.25][lv - 1]!); r.fuel = Math.min(1, r.fuel + 0.035 * lv); this.say({ k: 'drift', who: r, n: lv });
  }
  private kick(r: Racer, push: number, secs: number) { r.push = Math.max(r.push, push); r.turbo = Math.max(r.turbo, secs); }
  /** Everything lying about between where it was and where it is. */
  private gather(r: Racer, was: number, s: number, z: number) {
    const T = this.track, L = T.L, over = (at: number) => { let k = at - s; if (k < 0) k += L; return k >= 0 && k < r.d - was; };
    for (const p of T.pads) if (over(p.s) && Math.abs(p.x - r.x) < 34 + r.trim.half && r.y < 46) { this.kick(r, 0.4, 1); this.say({ k: 'pad', who: r }); }
    for (const h of T.hoops) if (over(h.s) && Math.hypot(h.x - r.x, h.y - r.y) < 34) { this.kick(r, 0.2, 0.35); r.fuel = Math.min(1, r.fuel + 0.11); this.say({ k: 'hoop', who: r }); }
    if (this.items) for (let i = 0; i < T.crates.length; i++) { const c = T.crates[i]!; if (!r.item && !r.done && over(c.s) && Math.abs(c.x - r.x) < 24 + r.trim.half && r.y < 58 && this.t - this.taken[i]! > 2.2) { this.taken[i] = this.t; r.item = this.deal(r); r.hold = 0; this.say({ k: 'crate', who: r, item: r.item }); } }
    if (this.hazards) for (const h of T.hazards) if (over(h.s) && r.y < h.top) {
      const gap = Math.abs(swing(h, this.t) - r.x) - h.hw - r.trim.half * 0.7;
      if (gap < 0) { if (r.umbrella > 0) { r.umbrella = 0; this.say({ k: 'block', who: r }); } else if (r.anvil <= 0) { r.v *= 0.5; r.stun = 0.7; r.vx += Math.sign(r.x - swing(h, this.t) || 1) * 200; this.say({ k: 'hazard', who: r }); } }
      else if (gap < 16) { r.fuel = Math.min(1, r.fuel + 0.1); this.say({ k: 'near', who: r }); }
    }
    for (const p of this.soups) if (r.id !== p.by || this.t - p.t > 1.5) if (over(T.wrap(p.d)) && Math.abs(p.x - r.x) < 42 && r.y < 40 && r.soupy <= 0) { if (r.umbrella > 0) { r.umbrella = 0; this.say({ k: 'block', who: r }); } else if (r.anvil <= 0) { r.soupy = 1.7; this.say({ k: 'hit', who: r, to: this.all.find((q) => q.id === p.by), item: 'soup' }); } }
    const jump = T.kind(r.d) & Z.gap; if (jump && !(z & Z.gap)) this.say({ k: 'jump', who: r }); else if (!jump && z & Z.gap) this.say({ k: 'land', who: r });
    const lap = Math.floor(r.d / L);
    if (lap > r.lap && !r.done) { if (lap >= 1) { const at = this.t - (r.d - lap * L) / Math.max(r.v, 1); r.laps.push(at - r.mark); r.mark = at; if (lap >= this.laps) { r.done = at; this.say({ k: 'finish', who: r }); } else this.say({ k: 'lap', who: r, n: lap }); } r.lap = lap; }
  }
  /** The further back, the better. */
  private deal(r: Racer): Item {
    const back = this.all.length > 1 ? (r.place - 1) / (this.all.length - 1) : 0.5, w: [Item, number][] = [['wind', 0.5 + 1.6 * back], ['invoice', r.place > 1 ? 1.1 : 0], ['soup', 1.5 - 1.1 * back], ['umbrella', 1.4 - 0.9 * back], ['anvil', 0.8], ['error', r.place > 1 ? 0.25 + 0.9 * back : 0]];
    let k = this.rnd() * w.reduce((a, q) => a + q[1], 0); for (const [i, n] of w) if ((k -= n) <= 0) return i; return 'wind';
  }
  next(r: Racer) { return r.place > 1 ? this.order[r.place - 2]! : null; }
  use(r: Racer) {
    const it = r.item; if (!it || r.done || r.stun > 0) return; const up = this.next(r);
    if ((it === 'invoice' || it === 'error') && (!up || up.done)) return;
    r.item = null; this.say({ k: 'use', who: r, item: it, to: up ?? undefined });
    if (it === 'wind') r.wind = 3.6; else if (it === 'umbrella') r.umbrella = 9; else if (it === 'anvil') { r.anvil = 6; r.fuel = Math.min(1, r.fuel + 0.25); }
    else if (it === 'soup') { for (let i = -1; i < 2; i++) this.soups.push({ d: r.d - 60 - Math.abs(i) * 26, x: r.x + i * 50, t: this.t, by: r.id }); if (this.soups.length > 24) this.soups.splice(0, 3); }
    else if (it === 'invoice') this.bills.push({ d: r.d + 30, x: r.x, y: r.y + 14, v: r.v + 200, by: r.id, to: up!, t: this.t });
    else if (it === 'error') {
      if (up!.umbrella > 0) { up!.umbrella = 0; this.say({ k: 'block', who: up!, to: r }); return; }
      const near = Math.min(up!.d - r.d, 2600); for (const k of ['x', 'y', 'vx', 'vy'] as const) { const a = r[k]; r[k] = up![k]; up![k] = a; }
      const a = r.d, b = up!.d; r.d = near < 2600 ? b : a + near; up!.d = near < 2600 ? a : b - near; if (near >= 2600 && r.d < up!.d) { const m = (r.d + up!.d) / 2; r.d = m + 12; up!.d = m - 12; }
      for (const q of [r, up!]) { q.lap = Math.max(Math.floor(q.d / this.track.L), 0); q.drift = 0; } this.say({ k: 'swap', who: r, to: up! }); this.hurt(up!, r, 'error');
    }
  }
  private hurt(r: Racer, by: Racer, item: Item) { r.foe = by.id; r.foeT = 26; if (item !== 'error') r.goof = 0; }
  private throwing(dt: number) {
    for (let i = this.soups.length - 1; i >= 0; i--) if (this.t - this.soups[i]!.t > 34) this.soups.splice(i, 1);
    for (let i = this.bills.length - 1; i >= 0; i--) {
      const b = this.bills[i]!, r = b.to, far = r.d - b.d; b.v = Math.max(b.v, r.v + 420 + clamp(far, 0, 4000) * 0.3); b.d += b.v * dt; b.x += (r.x - b.x) * damp(3, dt); b.y += (r.y + 6 - b.y) * damp(3, dt);
      if (r.done || this.t - b.t > 14) { this.bills.splice(i, 1); continue; }
      if (b.d < r.d - 8) continue; this.bills.splice(i, 1); const by = this.all.find((q) => q.id === b.by)!;
      if (r.umbrella > 0) { r.umbrella = 0; this.say({ k: 'block', who: r, to: by }); if (this.t - b.t < 13) this.bills.push({ d: r.d - 20, x: r.x, y: r.y, v: 300, by: r.id, to: by, t: this.t }); continue; }
      if (r.anvil > 0) { this.say({ k: 'block', who: r, to: by }); continue; }
      r.billed = 1.9; r.v *= 0.72; if (by) { this.kick(by, 0.3, 1.2); this.hurt(r, by, 'invoice'); } this.say({ k: 'hit', who: r, to: by, item: 'invoice' });
    }
  }
  /** Ships against ships, and in one another's wake. */
  private meet(dt: number) {
    const A = this.all, T = this.track;
    for (const r of A) { let best = 0, of = ''; if (!r.done) for (const q of A) { if (q === r) continue; const g = T.ahead(r.d, q.d); if (g > 24 && g < 460 && Math.abs(q.x - r.x) < 30 && Math.abs(q.y - r.y) < 34 && q.v > 500) { const k = 1 - 0.5 * smoothstep(200, 460, g); if (k > best) { best = k; of = q.id; } } } const was = r.slip; r.slip += (best - r.slip) * damp(best > r.slip ? 1.3 : 0.9, dt); r.behind = of; if (best > 0) r.fuel = Math.min(1, r.fuel + dt * 0.055); if (was < 0.7 && r.slip >= 0.7) this.say({ k: 'slip', who: r }); }
    for (let i = 0; i < A.length; i++) for (let j = i + 1; j < A.length; j++) {
      const a = A[i]!, b = A[j]!, g = T.ahead(a.d, b.d), len = (a.trim.len + b.trim.len) * 0.5, wide = a.trim.half + b.trim.half; if (Math.abs(g) > len || Math.abs(a.y - b.y) > 24) continue; const dx = b.x - a.x; if (Math.abs(dx) > wide) continue;
      const sg = Math.sign(dx) || 1, over = wide - Math.abs(dx), ma = a.trim.mass * (a.anvil > 0 ? 12 : 1), mb = b.trim.mass * (b.anvil > 0 ? 12 : 1), M = ma + mb, close = (a.vx - b.vx) * sg; a.x -= sg * over * (mb / M); b.x += sg * over * (ma / M);
      if (close > 0) { const J = close * 1.5; a.vx -= sg * J * (mb / M); b.vx += sg * J * (ma / M); }
      if (Math.abs(g) > len * 0.7) { const rear = g > 0 ? a : b, lead = g > 0 ? b : a; if (rear.v > lead.v) { const m = (rear.v - lead.v) * 0.5; rear.v -= m; lead.v += m * 1.1; } }
      if (close > 110 && a.spun <= 0 && b.spun <= 0) {
        // Whoever was going sideways faster did it.
        const by = a.vx * sg > -b.vx * sg ? a : b, to = by === a ? b : a, hard = clamp((close * (by.trim.mass * (by.anvil > 0 ? 12 : 1))) / (to.trim.mass * 420), 0, 2); a.spun = b.spun = 0.5;
        if (to.umbrella > 0 && by.anvil <= 0) { to.umbrella = 0; this.say({ k: 'block', who: to, to: by }); by.stun = 0.5; by.v *= 0.8; continue; }
        if (hard > 0.55 && to.anvil <= 0) { to.stun = Math.min(0.9, 0.35 + hard * 0.35); to.v *= 1 - 0.13 * Math.min(hard, 1.6); } by.fuel = Math.min(1, by.fuel + 0.12); this.hurt(to, by, 'anvil'); this.say({ k: 'ram', who: by, to, n: hard });
      }
    }
  }
  private rank() {
    const o = this.order; o.sort((a, b) => (a.done || b.done ? (a.done || 1e9) - (b.done || 1e9) : 0) || b.d - a.d);
    for (let i = 0; i < o.length; i++) { const r = o[i]!; if (this.rolling && r.place > i + 1 && !r.done && this.t > 1) this.say({ k: 'pass', who: r, to: o[i + 1], n: i + 1 }); }
    for (let i = 0; i < o.length; i++) o[i]!.place = i + 1;
  }

  // ------------------------------------------------------------ everybody else

  private think(r: Racer, me: Racer | null, dt: number) {
    const T = this.track, i = r.in, m = r.man, s = T.wrap(r.d); if (!this.rolling) return;
    // Nobody is dragged along behind the player: each has a place it wants to be, and may be only so much better or worse than itself.
    if (me && me !== r) { const E = this.ease, g = (me.d - r.d) / FLAT + m.want - E * (m.want > 0.9 ? 0.4 : 1.5), k = clamp(g * (0.03 + 0.03 * E), -0.085 - 0.2 * E, 0.13 - 0.05 * E); r.band += (m.skill * this.level * (1 + k) - r.band) * damp(0.7, dt); } else if (!me) r.band = m.skill * this.level;
    const look = r.v * 0.75, kr = T.num(T.kr, s + look), W = T.num(T.w, s + look) - r.trim.half - 8;
    let x = clamp(kr * 1300, -1, 1) * W * 0.6 + Math.sin(this.t * (0.3 + m.wander) + r.trim.mass * 9) * W * (0.12 + 0.4 * m.wander), up = 0;
    if ((r.think -= dt) < 0) { r.think = 0.5 + this.rnd(); r.aim = 999; const go = (at: number, px: number, far: number) => { const g = T.ahead(s, at); return g > 90 && g < far && Math.abs(px - x) < W * 0.85; };
      if (this.items && !r.item) for (const c of T.crates) if (go(c.s, c.x, 1500) && (r.aim > 900 || Math.abs(c.x - r.x) < Math.abs(r.aim - r.x))) r.aim = c.x;
      if (r.aim > 900 && this.rnd() < m.skill * 0.8) for (const p of T.pads) if (go(p.s, p.x, 1500)) { r.aim = p.x; break; }
      if (this.rnd() < m.slips / 80) r.goof = 0.7 + this.rnd() * 0.7;
      if (r.aim < 900) r.think = 1.1; }
    if (r.aim < 900) x = r.aim;
    // Somebody to have words with.
    let busy = false;
    for (const q of this.all) { if (q === r || q.done) continue; const g = T.ahead(r.d, q.d); if (Math.abs(g) > 420) continue; const dx = q.x - r.x, mine = (r.foeT > 0 && r.foe === q.id) || (m.temper > 0.7 && q.me);
      if (Math.abs(g) < 60 && Math.abs(q.y - r.y) < 60) { if ((mine && this.rnd() < 0.8) || (m.temper > 0.4 && Math.sin(this.t * 1.3 + r.trim.mass) > 1 - m.temper * 0.5)) { x = q.x + Math.sign(dx) * 30; busy = true; up = clamp((q.y - r.y) / 40, -1, 1); } else x += -Math.sign(dx || 1) * (r.trim.half + q.trim.half) * 0.9; }
      else if (g > 0 && g < 260 && q.v < r.v + 40 && Math.abs(dx) < 34) { if (r.slip < 0.8 && !m.patient) x = q.x; else x = q.x - Math.sign(dx || (q.x > 0 ? 1 : -1)) * 60; }
      else if (g < 0 && g > -300 && this.rnd() < m.block && Math.abs(kr) < 1 / 1500) x = q.x; }
    if (this.hazards) for (const h of T.hazards) { const g = T.ahead(s, h.s); if (g < 30 || g > 1100) continue; const hx = swing(h, this.t + g / Math.max(r.v, 200)), room = h.hw + r.trim.half + 20; if (Math.abs(x - hx) < room && r.goof <= 0 && this.rnd() < 0.98) x = hx > 0 ? hx - room : hx + room; break; }
    for (const p of this.soups) { const g = p.d - r.d; if (g > 40 && g < 700 && Math.abs(p.x - x) < 55 && r.goof <= 0) x = p.x + (x > p.x ? 70 : -70); }
    if (r.goof > 0) { r.goof -= dt; x += Math.sin(this.t * 5) * W * 0.8; }
    x = clamp(x, -W, W); const hard = Math.abs(kr) > 1 / 1250;
    i.steer = clamp((x - r.x) / 62 - r.vx / 300 + kr * r.v * 0.5, -1, 1); i.lift = up; i.gas = true; i.brake = false;
    const dr = hard && m.flair > 0.25 && r.v > 700 && !busy && !(Math.abs(r.x) > W * 0.86 && r.x * kr > 0) ? Math.sign(kr) : 0; i.drift = r.drift && dr === r.drift && r.charge > 1.2 + m.flair ? 0 : dr; if (r.drift && !dr) i.drift = 0;
    const last = r.lap >= this.laps - 1; i.burn = r.done ? false : !hard && (r.burning ? r.fuel > 0.06 : r.fuel > (m.patient && !last ? 0.98 : 0.6));
    if (r.item && !r.done) { r.hold += dt; const it = r.item, u = this.next(r), gap = u ? u.d - r.d : 0, back = this.order[r.place]; const ready = r.hold > 2.2 - m.skill;
      if (ready && (it === 'wind' ? !hard && (r.place > 1 || last) : it === 'invoice' ? gap > 60 && gap < 5000 : it === 'soup' ? !!back && r.d - back.d < 900 && r.d - back.d > 40 : it === 'anvil' ? !!u && gap < 260 || r.hold > 12 : it === 'umbrella' ? r.hold > 3 || this.bills.some((b) => b.to === r) : gap > 160 && r.hold > 5)) this.use(r); }
  }
}

/** What somebody very good would take for a lap, for medals: the same ship, driven by the machine. */
export function par(track: Track, trim: Trim): number { const g = lapped(track, trim); for (;;) { const r = g.next(); if (r.done) return r.value; } }
/** The same, a second of it at a time. */
export function* lapped(track: Track, trim: Trim): Generator<void, number> {
  const R = new Race(track, 2); R.items = false; const r = R.add('par', false, trim, { skill: 1, temper: 0, wander: 0, flair: 1, block: 0, slips: 0, want: 0 }); R.grid([r]); r.fuel = 0.35; R.rolling = true;
  for (let i = 0; i < 9000 && !r.done; i++) { R.step(1 / 30); R.ev.length = 0; if (i % 60 === 59) yield; } return r.laps[1] ?? track.L / 1250;
}

/** A lap as three letters every fifth of a second: how far, how far across, how high. */
export class Ghost {
  constructor(readonly s: Float32Array, readonly x: Float32Array, readonly y: Float32Array, readonly time: number) {}
  static readonly EACH = 0.2;
  /** `out` is s, x and y at a time into the lap. */
  at(t: number, out: { s: number; x: number; y: number }) { const g = clamp(t / Ghost.EACH, 0, this.s.length - 1.001), i = Math.floor(g), f = g - i, L = (a: Float32Array) => a[i]! + (a[Math.min(i + 1, a.length - 1)]! - a[i]!) * f; out.s = L(this.s); out.x = L(this.x); out.y = L(this.y); return out; }
  pack(): string { let o = `${this.time.toFixed(2)}|`, was = 0; for (let i = 0; i < this.s.length; i++) { const d = clamp(Math.round((this.s[i]! - was) / 6), 0, 93); was += d * 6; o += String.fromCharCode(33 + d, 33 + clamp(Math.round(this.x[i]! / 4) + 46, 0, 93), 33 + clamp(Math.round(this.y[i]! / 1.4), 0, 93)); } return o; }
  static read(t: string | null): Ghost | null {
    const k = t?.indexOf('|') ?? -1; if (!t || k < 1) return null; const time = +t.slice(0, k), q = t.slice(k + 1), n = Math.floor(q.length / 3); if (!(time > 0) || n < 5 || n > 2000) return null;
    const s = new Float32Array(n), x = new Float32Array(n), y = new Float32Array(n); let at = 0; for (let i = 0; i < n; i++) { at += (q.charCodeAt(i * 3) - 33) * 6; s[i] = at; x[i] = (q.charCodeAt(i * 3 + 1) - 33 - 46) * 4; y[i] = (q.charCodeAt(i * 3 + 2) - 33) * 1.4; } return new Ghost(s, x, y, time);
  }
}
/** Writes one down as it is flown. */
export class Scribe { private s: number[] = []; private x: number[] = []; private y: number[] = []; note(t: number, s: number, x: number, y: number) { while (this.s.length * Ghost.EACH <= t && this.s.length < 1500) { this.s.push(s); this.x.push(x); this.y.push(y); } } done(time: number) { return new Ghost(Float32Array.from(this.s), Float32Array.from(this.x), Float32Array.from(this.y), time); } reset() { this.s = []; this.x = []; this.y = []; } }

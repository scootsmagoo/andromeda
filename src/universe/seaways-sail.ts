import { clamp, damp, lerp, saturate, type Rgb } from '../core/math';
import { Rng, hash32 } from '../core/rng';
import { properName } from './names';
import { polar, type Own } from './seaways-ships';

/** How a small boat goes, and how a fish does not want to come: sums only, so that they can be tried without a sea. */
export interface Going { /** Metres a second, rudder -1 to 1 (to starboard), canvas 0 to 1, lean in radians to leeward. */ v: number; rudder: number; sail: number; lean: number; /** Engine, 0 to 1. */ motor: number; /** Seconds she has been laid over too far. */ over: number }
export const still = (): Going => ({ v: 0, rudder: 0, sail: 0, lean: 0, motor: 0, over: 0 });
export interface Hands { /** To starboard 1, to port -1. */ helm: number; /** Sail up 1, down -1. */ haul: number; engine: boolean; /** Out over the side. */ out: boolean }
/**
 * One moment under way. `off` is how far she points from straight into the wind, 0 to pi; `blow` in metres a second. Returns radians turned, to starboard.
 * She never stops dead in irons: whoever holds on to W gets there, only slower, since not everybody came here to learn to sail.
 */
export function going(g: Going, o: Own, h: Hands, off: number, blow: number, dt: number): number {
  g.sail = clamp(g.sail + h.haul * dt * 0.75, 0, 1); g.rudder += (h.helm - g.rudder) * damp(5, dt); const wantM = h.engine ? 1 : h.haul > 0 && g.sail * polar(off) * o.best * saturate(blow / 9) < o.motor * 0.7 ? 0.62 : 0; g.motor += (wantM - g.motor) * damp(2.5, dt);
  const press = g.sail * polar(off) * saturate(blow / 11) * 1.12, across = Math.sin(off), lean = g.sail * across * (blow / 9) ** 1.6 * (h.out ? 0.16 : 0.34); g.lean += (Math.min(0.72, lean) - g.lean) * damp(2.2, dt);
  // Laid over she spills her wind. Somebody out over the side keeps her flat, and flat is fast.
  const flat = 1 - 0.45 * saturate((g.lean - 0.3) / 0.35), sailing = o.best * press * flat * (h.out && g.lean > 0.05 ? 1.08 : 1), engine = g.motor * o.motor * (h.engine ? 1.35 : 1), want = Math.max(sailing, engine, sailing * 0.8 + engine * 0.45); g.v += (want - g.v) * damp(want > g.v ? 0.55 : 0.32, dt); g.v *= 1 - Math.abs(g.rudder) * 0.16 * dt; if (h.haul < 0 && g.sail <= 0) g.v += (-1.6 - g.v) * damp(0.9, dt);
  g.over = g.lean > 0.5 ? g.over + dt : Math.max(0, g.over - dt * 2); return g.rudder * o.turn * lerp(0.28, 1, saturate(Math.abs(g.v) / 3.5)) * lerp(1, 0.62, saturate(g.v / 18)) * (g.v < -0.2 ? -1 : 1) * dt;
}
/** What the wind is doing, for somebody at a tiller. */
export const pointOf = (off: number) => (off < 0.55 ? 'Into the wind' : off < 1.15 ? 'Close to the wind' : off < 2 ? 'Across the wind' : off < 2.75 ? 'Wind behind the shoulder' : 'Running before it');

// ---- Fish

export interface Fish { seed: number; name: string; note: string; /** Kilograms, an ordinary one and the best there is. */ kg: readonly [number, number]; /** How hard it pulls, how long it keeps that up, and how it goes about it: 0 steady, 1 side to side, 2 in bursts, 3 down. */ pull: number; wind: number; way: 0 | 1 | 2 | 3; rare: number; night: boolean; deep: boolean; c: Rgb; c2: Rgb }
const FORE = ['Lantern', 'Copper', 'Widow’s', 'Glass', 'Barrel', 'Ribbon', 'Priest', 'Cobbler’s', 'Moon', 'Salt', 'Whistling', 'Velvet', 'Ember', 'Saddle', 'Two-day', 'Honest', 'Brindled', 'Left-handed'], AFT = ['wrasse', 'perch', 'eel', 'ray', 'bream', 'gurnard', 'pike', 'mullet', 'herring', 'sole', 'snapper', 'carp', 'darter', 'bonnet', 'blenny', 'cod'];
const NOTE = ['Good with anything sour.', 'Keeps one eye on you throughout.', 'Nobody has seen it swim the same way twice.', 'The bones are the best part, if you ask a cat.', 'Lives for eighty years if left alone.', 'Hums when it is pleased. It is not pleased.', 'Changes its mind about the colour when it is landed.', 'They say it remembers faces.', 'Two of them make a dowry in the smaller villages.', 'Tastes of the weather it was caught in.'];
/** What swims in one world's sea: nine sorts, commonest first. */
export function fishesOf(seed: number): Fish[] {
  const r = new Rng(hash32(seed, 0xf154)), used = new Set<string>(), hue = (h: number, s: number, l: number): Rgb => { const f = (n: number) => { const k = (n + h * 12) % 12, a = s * Math.min(l, 1 - l); return (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))) ** 2; }; return [f(0), f(8), f(4)]; };
  return Array.from({ length: 9 }, (_, i) => { let name = ''; do name = r.chance(0.12) ? `${properName(r)}’s ${r.pick(AFT)}` : `${r.pick(FORE)} ${r.pick(AFT)}`; while (used.has(name)); used.add(name); const big = 0.35 + i * i * 0.34 + r.range(0, 0.6), h = r.next(); return { seed: r.seed(), name, note: NOTE[(i + seed) % NOTE.length]!, kg: [big, big * r.range(2.4, 4.2)], pull: clamp(0.28 + i * 0.075 + r.range(-0.05, 0.06), 0.2, 0.95), wind: 5 + i * 2 + r.range(0, 3), way: r.int(0, 3) as Fish['way'], rare: 1 / (1 + i * 0.9), night: i > 3 && r.chance(0.4), deep: i > 5, c: hue(h, r.range(0.25, 0.8), r.range(0.45, 0.72)), c2: hue((h + r.range(0.1, 0.5)) % 1, r.range(0.3, 0.85), r.range(0.25, 0.5)) }; });
}
export function biteOf(all: readonly Fish[], r: Rng, night: boolean, deep: number): { f: Fish; kg: number } { const ok = all.filter((f) => (!f.night || night) && (!f.deep || deep > 14)), f = r.weighted(ok.map((x) => [x, x.rare * (x.night ? 2 : 1)] as const)), k = r.next() ** 2.4; return { f, kg: Math.round(lerp(f.kg[0], f.kg[1], k) * 10) / 10 }; }
/** What one weighs on the scales of a shop. */
export const fishWorth = (f: Fish, kg: number) => Math.max(4, Math.round(5 + kg * 3.2 + (1 / f.rare) * 3 + (kg > f.kg[1] * 0.85 ? 30 : 0)));

/** Somebody at one end of a line and something at the other. */
export class Fight {
  /** Metres out; the strain, 1 is more than it holds; breath left to the fish, 0 to 1; how long too slack, and too tight; and which way it runs, -1 to 1. */ out: number; strain = 0.35; breath = 1; slack = 0; tight = 0; run = 0; /** Going hard just now. */ burst = 0; private t = 0; private turn = 0; private aim = 0; private r: Rng;
  constructor(readonly f: Fish, readonly kg: number, out: number, seed: number) { this.out = out; this.r = new Rng(seed); }
  step(dt: number, reel: boolean, lean: number): 'on' | 'landed' | 'broke' | 'off' {
    const f = this.f, r = this.r; this.t += dt; if ((this.turn -= dt) < 0) { this.turn = r.range(1.1, 2.8) * (f.way === 1 ? 0.7 : 1.15); this.aim = r.range(-1, 1); if (Math.abs(this.aim) < 0.35) this.aim = Math.sign(this.aim || 1) * 0.5; if (r.chance(f.way === 2 ? 0.6 : 0.3)) this.burst = r.range(0.7, 1.5); }
    this.burst = Math.max(0, this.burst - dt); this.run += (this.aim - this.run) * damp(2.4, dt); const live = 0.25 + 0.75 * this.breath, pull = f.pull * live * (this.burst > 0 ? 1.55 : 0.8 + 0.2 * Math.sin(this.t * 2.3));
    // Leaning against it is what wins; leaning with it is how lines are lost.
    const against = clamp(-lean * this.run * 1.6, -1, 1), want = clamp(pull * (reel ? 1.12 : 0.42) * (1 - against * 0.42) + (reel ? 0.18 : 0), 0, 1.3); this.strain += (want - this.strain) * damp(3.2, dt);
    if (reel) this.out -= dt * lerp(2.5, 0.35, saturate(pull * (1 - against * 0.35))); else this.out += dt * pull * (this.burst > 0 ? 2.6 : 0.9); this.out = Math.min(this.out, 42); this.breath = Math.max(0, this.breath - (dt / f.wind) * (0.3 + 0.9 * saturate(against) + (reel ? 0.35 : 0)) * (this.strain > 0.25 ? 1 : 0.2));
    this.tight = this.strain > 0.93 ? this.tight + dt : Math.max(0, this.tight - dt * 1.5); this.slack = this.strain < 0.13 ? this.slack + dt : 0; if (this.tight > 1.1) return 'broke'; if (this.slack > 3.5) return 'off'; return this.out <= 2.2 ? 'landed' : 'on';
  }
}

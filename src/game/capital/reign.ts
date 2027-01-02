import { WARDS, WARD_IDS, type WardId } from '../../universe/capital';
import type { Ctx } from '../field';

/**
 * Who holds Venar Prime: one number for each ward, and what the player has done about it. Everybody who builds something there reads this
 * and nudges it; the two long stories (out with him, or in with him) are told on top of it. Plain data in the save, mended if it is not.
 */
export type Side = /** Nobody's. */ 'none' | /** With the people who want him gone. */ 'rising' | /** In his service. */ 'regime';
/** How it ended, if it has. */
export type Outcome = /** He is out. */ 'free' | /** He is in for good, and the player at his right hand. */ 'straight' | /** The player sits where he sat. */ 'usurped';
export interface ReignSave {
  side: Side; /** 0 nobody listens to him to 100 nobody dares not to, by ward: only those that have moved. */ grip: Partial<Record<WardId, number>>;
  /** The three death stars overhead: 0 his, 1 out of action, 2 gone, 3 the player's. */ moons: [number, number, number];
  /** How often each thing has been done, by a word of its own ('strip.heist'). */ deeds: Record<string, number>;
  /** Chapter of whichever story the player is in, and standing in his service. */ step: number; rank: number; end: Outcome | null; /** Seconds of play when it ended. */ at: number;
}
export const freshReign = (): ReignSave => ({ side: 'none', grip: {}, moons: [0, 0, 0], deeds: {}, step: 0, rank: 0, end: null, at: 0 });
/** Mended where it lies, so that whoever holds it goes on holding it. */
export function mendReign(x: ReignSave): ReignSave {
  const n = (v: unknown, lo: number, hi: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : lo), o = (v: unknown): Record<string, unknown> => (typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
  const g = o(x.grip), d = o(x.deeds), m: unknown[] = Array.isArray(x.moons) ? x.moons : []; x.side = x.side === 'rising' || x.side === 'regime' ? x.side : 'none'; x.end = x.end === 'free' || x.end === 'straight' || x.end === 'usurped' ? x.end : null;
  x.grip = {}; for (const w of WARD_IDS) if (typeof g[w] === 'number') x.grip[w] = n(g[w], 0, 100); x.deeds = {}; for (const k of Object.keys(d).slice(0, 400)) { const v = n(d[k], 0, 1e6); if (v) x.deeds[k] = v; }
  x.moons = [0, 1, 2].map((i) => Math.round(n(m[i], 0, 3))) as ReignSave['moons']; x.step = Math.round(n(x.step, 0, 99)); x.rank = Math.round(n(x.rank, 0, 99)); x.at = n(x.at, 0, 1e12); return x;
}
/** Under this a ward is the people's: his flags are down and his police have gone home. */
export const LOOSE = 25;
export const gripWord = (n: number) => (n >= 85 ? 'Firmly his' : n >= 60 ? 'His' : n >= LOOSE ? 'Wavering' : 'Free of him');

type Hand = Pick<Ctx, 'bag' | 'keep' | 'say'> & { readonly deals: Pick<Ctx['deals'], 'p'> };
const mended = new WeakSet<object>(), ears = new Set<(w: WardId | null, was: number, now: number) => void>();
/** Hears about every change, a ward's or (null) anything else. Returns the way to stop. */
export function onReign(f: (w: WardId | null, was: number, now: number) => void) { ears.add(f); return () => void ears.delete(f); }
export class Reign {
  constructor(private c: Hand) {}
  get s(): ReignSave { const b = this.c.bag<ReignSave>('reign', freshReign); if (!mended.has(b)) { mendReign(b); mended.add(b); } return b; }
  get side() { return this.s.side; } get end() { return this.s.end; }
  /** Whether the Paramount is still Paramount here. */ get his() { return this.s.end !== 'free' && this.s.end !== 'usurped'; }
  grip(w: WardId): number { const s = this.s; return s.end === 'free' ? 0 : s.end === 'straight' ? 100 : s.grip[w] ?? WARDS[w].grip; }
  /** Whether his flags still fly in a ward; outside the Metropole (null), whether they fly on the planet at all. */
  flies(w: WardId | null) { return this.his && (!w || this.grip(w) >= LOOSE); }
  /** All sixteen together, 0 to 100. */ get hold() { return WARD_IDS.reduce((n, w) => n + this.grip(w), 0) / WARD_IDS.length; }
  get loose(): WardId[] { return WARD_IDS.filter((w) => this.grip(w) < LOOSE); }
  /** Something has been done in a ward. Less than nothing is against him. Says so when the word for it changes, and in one line, unless it is `quiet`: whoever moves many at once says it once. */
  sway(w: WardId, by: number, why?: string, quiet = false) {
    const s = this.s; if (s.end || !by) return; const was = this.grip(w), now = Math.min(100, Math.max(0, Math.round((was + by) * 10) / 10)); if (now === was) return; s.grip[w] = now; this.c.keep();
    const t = gripWord(now); if (!quiet && t !== gripWord(was)) this.c.say(`${WARDS[w].name}: ${t.toLowerCase()}`, why ?? (by < 0 ? 'People here are less afraid of the Paramount.' : 'The Paramount’s hold on this ward has tightened.')); for (const f of ears) f(w, was, now);
  }
  did(k: string) { return this.s.deeds[k] ?? 0; }
  /** Counts a deed, and returns how often it has been done now. */
  do(k: string) { const s = this.s, n = (s.deeds[k] = (s.deeds[k] ?? 0) + 1); this.c.keep(); this.stir(); return n; }
  join(side: Side) { const s = this.s; if (s.side === side || s.end) return; s.side = side; s.step = 0; if (side !== 'regime') s.rank = 0; this.c.keep(); this.stir(); }
  moon(i: 0 | 1 | 2, to?: 0 | 1 | 2 | 3) { const s = this.s; if (to !== undefined && s.moons[i] !== to) { s.moons[i] = to; this.c.keep(); this.stir(); } return s.moons[i]; }
  step(to?: number) { const s = this.s; if (to !== undefined && s.step !== to) { s.step = to; this.c.keep(); this.stir(); } return s.step; }
  /** Standing in his service. */
  rank(to?: number) { const s = this.s; if (to !== undefined && s.rank !== to) { s.rank = to; this.c.keep(); this.stir(); } return s.rank; }
  /** It was over, and it is not any more: everything is loosely held, and somebody will have to begin again. */
  reopen(side: Side, grip = 45) { const s = this.s; s.end = null; s.side = side; s.step = s.rank = 0; for (const w of WARD_IDS) s.grip[w] = Math.min(grip, WARDS[w].grip); this.c.keep(); this.stir(); }
  over(how: Outcome) { const s = this.s; if (s.end === how) return; s.end = how; s.at = this.c.deals.p.clock; this.c.keep(); this.stir(); }
  private stir() { for (const f of ears) f(null, 0, 0); }
}
const all = new WeakMap<object, Reign>();
export const reignOf = (c: Hand): Reign => { let r = all.get(c); if (!r) all.set(c, (r = new Reign(c))); return r; };

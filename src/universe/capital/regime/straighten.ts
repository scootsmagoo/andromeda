import { clamp } from '../../../core/math';
import { Rng, hash32 } from '../../../core/rng';
import { DOMINION, FACTIONS } from '../../civ';
import type { WarSave } from '../../war';

/**
 * The Straightening: worlds taken for the overflow of Venar Prime, one at a time, on top of the war that there is (universe/war.ts). Who holds a
 * system is only ever written in `WarSave.held`, so the rest of the game needs to be told nothing. What is here is what follows from it:
 * settlers, rows of houses, money, hatred, alliances, and worlds that are taken back. Plain data and steps of a minute, the same every time.
 */
export type Stage = /** Ours on paper, nobody sent yet. */ 'taken' | /** Ships on their way. */ 'settling' | /** Full up, and in order. */ 'straight' | /** The settlers live among those who were there, and nobody has told him. */ 'shared';
export interface World { seed: number; /** Address of the star. */ star: string; name: string; city: string; /** Key of its largest town. */ key: string; /** Whose it was. */ was: number; at: number; stage: Stage; /** Rows of houses up, 0 to ROWS. */ rows: number; /** Clock at which those who want it back come for it, or 0. */ press: number }
export interface Aim { seed: number; star: string; name: string; city: string; key: string; was: number; ly: number; /** What has been done about it beforehand. */ bribe: boolean; block: boolean; moon: boolean; /** Left to the Marshal: clock at which he reports, or 0. */ due: number }
export interface Straight { worlds: World[]; aim: Aim | null; /** What the galaxy thinks of it, 0 to 100. */ hate: number; /** People moved out of the city, millions. */ moved: number; /** Credits waiting in the tin. */ tin: number; /** Worlds ever settled, lost again, and given back. */ made: number; lost: number; back: number; /** The clock this has been worked out to, and how many minutes that was. */ now: number; n: number }
export const freshStraight = (now = 0): Straight => ({ worlds: [], aim: null, hate: 0, moved: 0, tin: 0, made: 0, lost: 0, back: 0, now, n: 0 });

export const ROWS = 12, MOST = 12, MINUTE = 60, /** Rows go up this far apart, minutes. */ PER_ROW = 2, TIN = 24_000, WARNING = 1500, WAIT = 600;
/** People in the city to begin with, millions: eight hundred and eleven thousand million, and every one of them has been counted. */
export const PEOPLE = 811_000;
/** The others stop arguing with one another at these. */
const ALLIES = [22, 40, 58, 76] as const;
const num = (v: unknown, lo: number, hi: number) => (typeof v === 'number' && Number.isFinite(v) ? clamp(v, lo, hi) : lo), str = (v: unknown, n = 60) => (typeof v === 'string' ? v.slice(0, n) : ''), obj = (v: unknown): Record<string, unknown> => (typeof v === 'object' && v && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const STAGES: readonly Stage[] = ['taken', 'settling', 'straight', 'shared'], faction = (v: unknown) => typeof v === 'number' && !!FACTIONS[v] && v !== DOMINION;
/** From a save of any age or in any state, mended where it lies. */
export function mendStraight(x: Straight): Straight {
  const seen = new Set<number>(); x.worlds = (Array.isArray(x.worlds) ? x.worlds : []).map(obj).filter((w) => typeof w.seed === 'number' && faction(w.was) && !!str(w.star) && !seen.has(w.seed as number) && !!seen.add(w.seed as number)).slice(0, MOST + 4).map((w) => ({ seed: w.seed as number, star: str(w.star), name: str(w.name) || 'A world', city: str(w.city) || 'The town', key: str(w.key, 20), was: w.was as number, at: num(w.at, 0, 1e12), stage: STAGES.includes(w.stage as Stage) ? (w.stage as Stage) : 'taken', rows: Math.round(num(w.rows, 0, ROWS)), press: num(w.press, 0, 1e12) }));
  const a = obj(x.aim); x.aim = typeof a.seed === 'number' && faction(a.was) && str(a.star) ? { seed: a.seed, star: str(a.star), name: str(a.name) || 'A world', city: str(a.city) || 'The town', key: str(a.key, 20), was: a.was as number, ly: num(a.ly, 0, 1e6), bribe: a.bribe === true, block: a.block === true, moon: a.moon === true, due: num(a.due, 0, 1e12) } : null;
  x.hate = num(x.hate, 0, 100); x.moved = num(x.moved, 0, PEOPLE); x.tin = num(x.tin, 0, TIN); for (const k of ['made', 'lost', 'back', 'n'] as const) x[k] = Math.round(num(x[k], 0, 1e9)); x.now = num(x.now, 0, 1e12); return x;
}

/** Who has made common cause against him, the most wronged first. */
export function allies(S: Straight): number[] {
  const k = ALLIES.filter((h) => S.hate >= h).length, hurt = FACTIONS.filter((f) => f.id !== DOMINION).map((f) => ({ id: f.id, n: S.worlds.filter((w) => w.was === f.id && w.stage !== 'shared').length })); return hurt.sort((a, b) => b.n - a.n || a.id - b.id).slice(0, k).map((f) => f.id);
}
/** What a settled world pays, credits a minute. One that is shared pays nothing, and says that it is the drains. */
const pays = (w: World) => (w.stage === 'straight' ? 34 : w.stage === 'settling' ? 10 + w.rows : 0);
export const income = (S: Straight) => S.worlds.reduce((n, w) => n + pays(w), 0);
/** How hated he would be if nothing more were done: it goes there by itself. */
export const grudge = (S: Straight) => Math.min(100, S.worlds.reduce((n, w) => n + (w.stage === 'shared' ? 2 : 11), 0));
/** One in so many that a place is taken, if the player leaves it to others. */
export const odds = (a: Pick<Aim, 'bribe' | 'block' | 'moon'>, hate: number) => clamp(0.4 + (a.bribe ? 0.2 : 0) + (a.block ? 0.18 : 0) + (a.moon ? 0.4 : 0) - hate * 0.0025, 0.1, 0.96);
/** How large the battle is, 1 to 3: everything done beforehand makes it smaller. */
export const sizeOf = (a: Pick<Aim, 'bribe' | 'block'>): 1 | 2 | 3 => (3 - (a.bribe ? 1 : 0) - (a.block ? 1 : 0)) as 1 | 2 | 3;
export const PRICE = { bribe: 4000, block: 2500 } as const;

export type Told = { k: 'row' | 'full' | 'press' | 'held' | 'lost' | 'ally' | 'won' | 'beaten'; w?: World; aim?: Aim; who?: number };
/** What the sim may do to the war that there is. */
export interface Hand { /** Somebody has it now. */ give(star: number, to: number): void; /** And the line between two powers moves. */ shove(winner: number, loser: number, ly: number): void; /** Who holds it as things stand, if a battle there has settled it. */ holder(star: number): number | null }
export const handOn = (w: WarSave, now: () => number, shove: Hand['shove']): Hand => ({ give: (s, to) => { delete w.held[s]; w.held[s] = { by: to, at: Math.round(now()) }; const all = Object.keys(w.held); if (all.length > 400) delete w.held[all.sort((a, b) => w.held[a]!.at - w.held[b]!.at)[0]!]; }, shove, holder: (s) => w.held[s]?.by ?? null });

/** A system has come to us, one way or another. */
export function took(S: Straight, a: Aim, H: Hand): World {
  const had = S.worlds.find((w) => w.seed === a.seed); if (H.holder(a.seed) !== DOMINION) H.give(a.seed, DOMINION); S.aim = null; if (had) return had; const w: World = { seed: a.seed, star: a.star, name: a.name, city: a.city, key: a.key, was: a.was, at: S.now, stage: 'taken', rows: 0, press: 0 };
  S.worlds.push(w); S.hate = Math.min(100, S.hate + (a.moon ? 14 : 6)); return w;
}
/** Ships leave Venar Prime. `quietly` sends them to live next door to people and not instead of them. */
export function send(S: Straight, w: World, quietly = false) { if (w.stage !== 'taken') return; w.stage = quietly ? 'shared' : 'settling'; w.at = S.now; S.made++; if (quietly) { w.rows = 2; S.moved = Math.min(PEOPLE, S.moved + 30); } }
/** Given back to those whose it was. */
export function giveBack(S: Straight, w: World, H: Hand) { const i = S.worlds.indexOf(w); if (i < 0) return; S.worlds.splice(i, 1); S.back++; H.give(w.seed, w.was); H.shove(w.was, DOMINION, 60); S.hate = Math.max(0, S.hate - 12); }
/** Everything, when he is out. */
export function release(S: Straight, H: Hand): number { const n = S.worlds.length; for (const w of [...S.worlds]) giveBack(S, w, H); S.aim = null; S.hate = Math.min(S.hate, 10); return n; }

/** Gets on with it until `now`. Long absences are a day at most, and nothing is worked out twice. */
export function advance(S: Straight, now: number, H: Hand, seed = 0x57a1): Told[] {
  const out: Told[] = []; if (!(now > S.now)) { if (now < S.now - 5) S.now = now; return out; } if (now - S.now > 1440 * MINUTE) S.now = now - 1440 * MINUTE;
  while (S.now + MINUTE <= now) {
    S.now += MINUTE; S.n++; const r = new Rng(hash32(seed, S.n)), before = allies(S).length;
    for (const w of [...S.worlds]) {
      // Somebody has won it in the streets since: the player, or those who want it back.
      const by = H.holder(w.seed); if (by !== null && by !== DOMINION) { S.worlds.splice(S.worlds.indexOf(w), 1); S.lost++; S.hate = Math.max(0, S.hate - 8); out.push({ k: 'lost', w, who: by }); continue; }
      if (w.stage === 'settling' && (S.n + w.seed) % PER_ROW === 0) { w.rows++; S.moved = Math.min(PEOPLE, S.moved + 90); out.push({ k: 'row', w }); if (w.rows >= ROWS) { w.stage = 'straight'; H.shove(DOMINION, w.was, 90); out.push({ k: 'full', w }); } }
      S.tin = Math.min(TIN, S.tin + pays(w));
      if (w.press && S.now >= w.press) { w.press = 0; if (r.chance(clamp(0.22 + S.hate * 0.005, 0, 0.75))) { S.worlds.splice(S.worlds.indexOf(w), 1); S.lost++; H.give(w.seed, w.was); H.shove(w.was, DOMINION, 120); S.hate = Math.max(0, S.hate - 9); out.push({ k: 'lost', w, who: w.was }); } else out.push({ k: 'held', w }); }
    }
    const to = grudge(S); S.hate = clamp(S.hate + clamp(to - S.hate, -0.5, 0.8), 0, 100);
    if (S.n % 10 === 0) { const open = S.worlds.filter((w) => !w.press && (w.stage === 'straight' || w.stage === 'settling')); if (open.length && r.chance(S.hate / 260)) { const w = r.pick(open); w.press = S.now + WARNING; out.push({ k: 'press', w, who: w.was }); } }
    const a = allies(S); if (a.length > before) out.push({ k: 'ally', who: a[a.length - 1]! }); if (S.n % 30 === 0) for (const f of a) H.shove(f, DOMINION, 12);
    const A = S.aim; if (A && A.due && S.now >= A.due) { if (r.chance(odds(A, S.hate))) { const w = took(S, A, H); H.shove(DOMINION, w.was, 120); out.push({ k: 'won', w, aim: A }); } else { A.due = 0; A.bribe = A.block = false; H.shove(A.was, DOMINION, 60); out.push({ k: 'beaten', aim: A }); } }
  }
  return out;
}
/** How full the city is, as it says on the wall of the Bureau. */
export const surplus = (S: Straight) => Math.round(PEOPLE - S.moved);

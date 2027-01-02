import type { Vec3 } from '../core/math';
import { hash32, Rng } from '../core/rng';
import type { Purpose } from './character';
import { roadHalf, type Block, type CityLayout } from './citylayout';
import type { Scheme } from './zoning';

/**
 * Where people go of an evening. Each town has a few of these, each district of a city world four: which, where and what they are called
 * comes out of the town's seed, and nothing that was there before moves. Pure; the rooms are in game/steads/layers/nightlife, the signs in render/steads.
 */
export type Venue = 'ring' | 'casino' | 'theatre' | 'track' | 'club' | 'museum' | 'kitchen' | 'market' | 'auction' | 'zoo';
export interface VenueDef {
  id: Venue; /** What sort of place it is, for a list. */ label: string; /** What there is to do, in a sentence. */ about: string; names: readonly string[];
  /** Colour of its sign. */ light: readonly [number, number, number]; /** What the table on its wall counts. */ unit: string;
  /** What one is called after a season at the top of it. */ title: string; trophy: string;
  /** Towns with more of a taste for it, or none at all. */ taste: Partial<Record<Purpose, number>>;
}
export const VENUES: Record<Venue, VenueDef> = {
  ring: { id: 'ring', label: 'Pushing ring', about: 'Two people, one raised ring, and the first one out of it loses. Watch, bet, or climb in.', names: ['The Salt Ring', 'The Round House', 'Heel and Toe', 'The Dry Ring'], light: [1, 0.32, 0.16], unit: 'points', title: 'the Immovable', trophy: 'a belt with a buckle the size of a plate', taste: { pleasure: 0, forge: 3, breakers: 3, pilgrim: 0.4, spa: 0.3 } },
  casino: { id: 'casino', label: 'House of games', about: 'Three games with the odds on the wall. The house takes no cut: it lives off the bar.', names: ['The Even House', 'Fair and Square', 'The Level Table', 'No Edge'], light: [1, 0.72, 0.22], unit: 'points', title: 'the Lucky', trophy: 'a glass ball on a brass peg', taste: { pleasure: 0, pilgrim: 0.2, spa: 0.4, bazaar: 2, harbour: 2 } },
  theatre: { id: 'theatre', label: 'Theatre', about: 'A short play, the one they tell here. Sit near the front and they may be a player short.', names: ['The Lantern Stage', 'The Old Curtain', 'The Second Act', 'The Borrowed Crown'], light: [1, 0.5, 0.42], unit: 'points', title: 'of the Lantern Stage', trophy: 'two masks, one of them yours', taste: { university: 3, pilgrim: 1.6, pleasure: 2, forge: 0.5 } },
  track: { id: 'track', label: 'Race track', about: 'Three laps under one roof. Ride one yourself or put money on somebody who can.', names: ['The Long Bend', 'Six Gates', 'The Banking', 'Inside Line'], light: [0.25, 0.85, 1], unit: 'points', title: 'the Quick', trophy: 'a silver sled, a hand long', taste: { pleasure: 2, harbour: 1.4, university: 0.6, pilgrim: 0.2 } },
  club: { id: 'club', label: 'Dance hall', about: 'The floor lights up where your feet should go next. Hold the beat and the room joins in.', names: ['Underfoot', 'The Low Ceiling', 'Four Corners', 'After Ten'], light: [0.95, 0.25, 0.9], unit: 'points', title: 'of the Lit Floor', trophy: 'one tile of the floor, still lit', taste: { pleasure: 3, pilgrim: 0, granary: 0.7, signal: 1.5 } },
  museum: { id: 'museum', label: 'Museum of visitors', about: 'Everybody who ever passed through left something. So have you: look for your own case.', names: ['The Visitors’ Museum', 'The House of Passing Through', 'The Long Gallery', 'The Left Luggage'], light: [0.75, 0.86, 1], unit: 'points', title: 'Keeper of the Long Gallery', trophy: 'a small brass key to every case', taste: { university: 3, pilgrim: 2, bazaar: 1.2, breakers: 0.6 } },
  kitchen: { id: 'kitchen', label: 'Cooking contest', about: 'Two cooks, one dish, three judges. The dish is from here and the judges are hungry.', names: ['The Hot Pass', 'Two Pans', 'The Judges’ Table', 'The Copper Ladle'], light: [1, 0.58, 0.2], unit: 'points', title: 'of the Copper Ladle', trophy: 'a copper ladle, dented by use', taste: { granary: 3, spa: 1.4, bazaar: 1.8, breakers: 0.6 } },
  market: { id: 'market', label: 'Night market', about: 'Stalls under the old bridges. Nobody takes money for the good things: bring something to swap.', names: ['Under the Arches', 'Seven Bridges', 'The Low Water Market', 'Lamp Lane'], light: [1, 0.66, 0.34], unit: 'points', title: 'of Seven Bridges', trophy: 'a button, framed', taste: { bazaar: 3, harbour: 2, spa: 0.6 } },
  auction: { id: 'auction', label: 'Auction house', about: 'Lots from all over, some of them real. Look before you bid, and watch the other faces.', names: ['Going and Gone', 'The Third Knock', 'Hallow and Daughters', 'The Last Word'], light: [0.5, 1, 0.66], unit: 'points', title: 'of the Third Knock', trophy: 'the hammer', taste: { bazaar: 2, harbour: 1.5, university: 1.4, forge: 0.6 } },
  zoo: { id: 'zoo', label: 'Menagerie', about: 'Six animals from six worlds, in six cages. The keeper would rather talk about it than not.', names: ['The Menagerie', 'The Six Cages', 'The Living Cabinet', 'The Curious Beasts'], light: [0.62, 1, 0.34], unit: 'points', title: 'Who Left the Gate Open', trophy: 'a cage key, bent so that it cannot be used', taste: { university: 1.4, pleasure: 1.5, spa: 0.5, granary: 0.7 } },
};
export const VENUE_IDS = Object.keys(VENUES) as Venue[];

/** One of them, in one town. */
export interface Night { key: string; venue: Venue; name: string; seed: number; face: number; cx: number; cy: number; /** On the pavement in front, unit direction. */ step: Vec3; town: string }
const kept = new WeakMap<Scheme, Night[]>();
/** How many a place of this size keeps going. */
export const nightsIn = (radius: number, rng: Rng) => Math.min(5, 2 + (radius > 1300 ? 1 : 0) + (radius > 2200 ? 1 : 0) + (rng.chance(0.4) ? 1 : 0));
/** Which, without asking where. Nothing twice in one town. */
export function bill(seed: number, purpose: Purpose, n: number): Venue[] {
  const r = new Rng(hash32(seed, 0x4e16)), left = VENUE_IDS.map((v) => [v, VENUES[v].taste[purpose] ?? 1] as [Venue, number]), out: Venue[] = [];
  while (out.length < n) { const open = left.filter(([v, w]) => w > 0 && !out.includes(v)); if (!open.length) break; out.push(r.weighted(open)); }
  return out;
}
export function nightsOf(L: CityLayout, s: Scheme): Night[] {
  const had = kept.get(s); if (had) return had; const out: Night[] = []; kept.set(s, out); if (L.empty) return out;
  const r = new Rng(hash32(s.seed, 0x91f7)), n = s.site ? nightsIn(s.site.radius, r) : 4, want = bill(s.seed, s.purpose, n), spots: [number, number, number][] = [], far = s.site ? Math.min(6, Math.max(2, s.reach)) : 9;
  // Near the middle, where the lights are, but not all in one street.
  for (let i = -far; i <= far; i++) for (let j = -far; j <= far; j++) { if (!i && !j) continue; spots.push([i, j, Math.hypot(i, j) + (hash32(s.seed, i, j, 0x5107) % 1000) / 1000 * 3.2]); }
  spots.sort((a, b) => a[2] - b[2]); let k = 0;
  for (const strict of [true, false]) for (const [i, j] of spots) {
    if (k >= want.length) break; const cx = s.cx + i, cy = s.cy + j, b = L.brief(s.face, cx, cy); if (!b || b.kind !== 'built' || b.zone || (strict && (b.ward === 'suburb' || b.ward === 'works')) || b.site !== s.site) continue;
    if (out.some((q) => Math.abs(q.cx - cx) + Math.abs(q.cy - cy) < 2)) continue; if (L.world && L.scheme({ face: s.face, cx, cy, site: null }) !== s) continue;
    const o = L.extent(s.face, cx, cy); if (!o) continue; const venue = want[k++]!, seed = hash32(s.seed, cx, cy, 0x2b1d) >>> 0;
    out.push({ key: `${s.face}-${cx}-${cy}`, venue, seed, name: VENUES[venue].names[seed % 4]!, face: s.face, cx, cy, step: L.at(o, 0, o.lv / 2 - roadHalf(cy + 1) - 1.6, [0, 0, 0]), town: s.site?.name ?? '' });
  }
  return out;
}

/** Where its front door is: block metres, which way it looks (`a`, as Kit.at turns), and whether there is a wall behind it. */
export interface Front { x: number; z: number; a: number; wall: boolean; h: number; w: number }
export function frontOf(o: Pick<Block, 'vols' | 'lot' | 'lv' | 'cy'>, free: (x: number, z: number) => boolean = () => true): Front {
  const edge = o.lv / 2 - roadHalf(o.cy + 1) - 3.4; let best: Front | null = null, top = Infinity;
  for (const v of o.vols) {
    if (v.n !== 4 || v.a || v.b > 0.3 || v.t - v.b < 4.5 || v.taper < 0.97) continue;
    for (const [nx, nz] of [[0, 1], [1, 0], [-1, 0], [0, -1]] as const) {
      const half = nz ? v.hx : v.hz, deep = nz ? v.hz : v.hx; if (half < 3.1) continue;
      for (const q of [0, -0.5, 0.5]) {
        if (q && half < 7) continue; const along = q * (half - 3.1), x = v.x + nx * deep + (nz ? along : 0), z = v.z + nz * deep + (nx ? along : 0);
        // Somebody else's wall, or the one across a yard too narrow to stand in.
        const shut = (d: number, s: number) => { const px = x + nx * d + (nz ? s : 0), pz = z + nz * d + (nx ? s : 0); return o.vols.some((u) => u !== v && u.b < 4.6 && u.t > 0.35 && Math.abs(px - u.x) < u.hx + 0.1 && Math.abs(pz - u.z) < u.hz + 0.1) || !free(px, pz); };
        if (shut(0.9, 0) || shut(2, 0) || shut(3.4, 0) || shut(1.2, 1.9) || shut(1.2, -1.9)) continue;
        const score = Math.abs(x) * 0.7 + Math.abs(z - edge) + (nz === 1 ? 0 : nx ? 14 : 40) + Math.abs(q) * 3;
        if (score < top) { top = score; best = { x, z, a: Math.atan2(nx, nz), wall: true, h: o.vols.reduce((h, u) => (Math.abs(x - nx * 1.5 - u.x) < u.hx && Math.abs(z - nz * 1.5 - u.z) < u.hz ? Math.max(h, u.t) : h), v.t), w: half * 2 }; }
      }
    }
  }
  // Nothing to put a door in: then a porch of its own by the pavement, and stairs.
  if (best && top < 60) return best; for (const x of [0, 5, -5, 10, -10, 15, -15]) if (free(x, edge) && free(x, edge + 1.4)) return { x, z: edge - 1.2, a: 0, wall: false, h: 0, w: 6 }; return { x: 0, z: edge - 1.2, a: 0, wall: false, h: 0, w: 6 };
}

// ---- Standing: a table of eight, a season at a time

/** Seconds of play in a season. */ export const SEASON = 5400;
export const seasonOf = (clock: number) => Math.max(0, Math.floor(clock / SEASON));
/** What is remembered of one place. Short names: it is written down for every one the player ever goes into. */
export interface Mark { /** visits */ n: number; /** season */ s: number; /** points this season */ p: number; /** best single score */ b: number; /** best place in a finished or running season, 9 for none */ r: number; /** how the last go went: 1 won, -1 lost, 0 neither */ l: number }
export const freshMark = (): Mark => ({ n: 0, s: 0, p: 0, b: 0, r: 9, l: 0 });
const num = (x: unknown, d = 0) => (typeof x === 'number' && Number.isFinite(x) ? x : d);
export const mendMark = (m: Partial<Mark> | undefined | null): Mark => { const q = m && typeof m === 'object' ? m : {}; return { n: Math.max(0, num(q.n)), s: Math.max(0, num(q.s)), p: Math.max(0, num(q.p)), b: num(q.b), r: Math.min(9, Math.max(1, num(q.r, 9))), l: Math.sign(num(q.l)) }; };
export interface Row { name: string; pts: number; you: boolean }
/** What the seven others have by now. They go on whether the player is there or not, and not all at the same pace. */
export function rivalPoints(seed: number, i: number, season: number, k: number): number {
  const r = new Rng(hash32(seed, season, i, 0x1ea9)), pace = 18 + i * 15 + r.range(-6, 9), late = r.range(0.7, 1.4); return Math.round(pace * (0.25 + 0.75 * Math.pow(Math.min(1, Math.max(0, k)), late)));
}
export function table(seed: number, names: readonly string[], clock: number, m: Mark): Row[] {
  const s = seasonOf(clock), k = (clock - s * SEASON) / SEASON, rows: Row[] = names.slice(0, 7).map((name, i) => ({ name, pts: rivalPoints(seed, i, s, k), you: false })); rows.push({ name: 'You', pts: m.s === s ? m.p : 0, you: true });
  // A draw goes to whoever has come furthest to be there.
  return rows.sort((a, b) => b.pts - a.pts || Number(b.you) - Number(a.you));
}
export const placeOf = (rows: readonly Row[]) => rows.findIndex((r) => r.you) + 1;

// ---- The three games of the house that takes nothing

/** A ball through eight rows of pegs: the chance of each slot in 256ths, and what it pays. */
export const PEGS = 8, PATHS = [1, 8, 28, 56, 70, 56, 28, 8, 1] as const, PAYS = [12, 4, 1.3, 0.6, 0.4, 0.6, 1.3, 4, 12] as const;
/** What one credit comes back as, on average. One. */
export const pegsWorth = () => PATHS.reduce((a, n, i) => a + n * PAYS[i]!, 0) / 256;
/** A paper lantern that burns at some height: it gets to `m` times the stake once in `m`, so it does not matter when one lets go. */
export const burnsAt = (u: number) => Math.min(50, 1 / Math.max(1e-9, 1 - u));
/** Nobody can leave with more than this over what they came with, in one season. After it one plays for points. */
export const HOUSE_MOST = 1500, STAKES = [10, 50, 200] as const;

/** Three knucklebones against three: 1 to 6 each, most wins, one may be thrown again by each. What the house does with its own, which is what it would do for a friend. */
export const again = (d: readonly number[]) => { let lo = 0; d.forEach((x, i) => { if (x < d[lo]!) lo = i; }); return d[lo]! <= 3 ? lo : -1; };

export const clockWords = (secs: number) => (secs > 5400 ? `${Math.round(secs / 3600)} hours` : secs > 90 ? `${Math.ceil(secs / 60)} minutes` : 'a minute');
export const th = (n: number) => `${n}${n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`;

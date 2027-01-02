import { Rng, hash32 } from '../core/rng';
import type { Purpose } from './character';
import type { Block, CityLayout } from './citylayout';
import type { HullStyle } from './civ';
import { PEOPLES, PEOPLE_IDS, type PeopleId } from './peoples';

/**
 * Which of the peoples goes by in a street. A quarter is mostly its own, the streets round it partly, and there is nowhere in a
 * city without some of everybody: more of whoever gets on with those who run it, and of whoever has business in such a town.
 */
/** Share of the peoples among passers-by where nobody in particular lives; of its own in a quarter; and one, two and three blocks outside it. */
export const COMMON = 0.27, WITHIN = 0.8, ROUND = [0.42, 0.24, 0.12] as const;
const BUSINESS: Record<Purpose, Partial<Record<PeopleId, number>>> = {
  harbour: { veshi: 2, kyth: 1.5 }, bazaar: { tessar: 2.5, veshi: 1.3 }, granary: { thessil: 2.5, kyth: 1.4 }, spa: { veshi: 2, nuumi: 1.4 }, forge: { korrum: 3, unowned: 1.6 }, breakers: { unowned: 2.4, korrum: 1.8, kyth: 1.4 },
  pleasure: { nuumi: 1.8, ithiri: 1.6, tessar: 1.4 }, signal: { unowned: 2, nuumi: 1.8 }, pilgrim: { ithiri: 1.8, thessil: 1.6, korrum: 1.3 }, university: { nuumi: 1.6, thessil: 1.5, ithiri: 1.4 }, court: { tessar: 1.6, ithiri: 1.5 }, observatory: { nuumi: 2.6, ithiri: 1.3 },
};
type Odds = readonly (readonly [PeopleId, number])[];
const mix = (style: HullStyle, purpose: Purpose | null): Odds => PEOPLE_IDS.map((p) => [p, (PEOPLES[p].among[style] ?? 0.5) * ((purpose && BUSINESS[purpose][p]) ?? 1)] as const);
/** Somebody or nobody in particular: `null` is the usual sort of person. */
const draw = (r: Rng, odds: Odds, share: number): PeopleId | null => (r.next() < share ? r.weighted(odds) : null);

/** Whose quarter a block is in or near, and how much of the street is theirs. */
export function whose(layout: CityLayout, o: Block): { people: PeopleId; share: number; name: string } | null {
  const own = o.zone?.enclave; if (own) return { people: own.people, share: WITHIN, name: own.name };
  let best: { people: PeopleId; share: number; name: string } | null = null;
  for (const e of layout.scheme(o).enclaves) { if (e.face !== o.face) continue; const d = Math.max(Math.abs(o.cx - e.cx), Math.abs(o.cy - e.cy)) - e.r, share = ROUND[Math.max(0, d - 1)] ?? 0; if (share > (best?.share ?? 0)) best = { people: e.people, share, name: e.name }; }
  return best;
}
/** Who somebody is who is out on a block. The same seed is the same person. */
export class Passers {
  private odds = new Map<number, { near: ReturnType<typeof whose>; odds: Odds }>();
  constructor(private layout: CityLayout) {}
  private at(o: Block) {
    let k = this.odds.get(o.key);
    if (!k) { if (this.odds.size > 500) this.odds.clear(); this.odds.set(o.key, (k = { near: whose(this.layout, o), odds: mix(this.layout.style, this.layout.scheme(o).purpose) })); }
    return k;
  }
  who(o: Block, seed: number): PeopleId | null {
    const { near, odds } = this.at(o), r = new Rng(hash32(seed, 0x9a55));
    if (near && r.next() < near.share) return near.people;
    return draw(r, odds, near?.share === WITHIN ? 0.5 : this.layout.style === 'iron' ? COMMON * 0.1 : COMMON);
  }
  /** Friends and family are mostly of one people, children always. */
  with(first: PeopleId | null, o: Block, seed: number, small: boolean): PeopleId | null { return small || new Rng(hash32(seed, 0x3d)).next() < 0.72 ? first : this.who(o, seed); }
  /** How busy it is out there, 0 to 1, by whose quarter it is and how late: `night` 0 by day to 1. Null where nobody in particular lives. */
  bustle(o: Block, night: number): number | null { const n = this.at(o).near; return n && n.share >= ROUND[0] ? bustle(n.people, night) : null; }
}
export const bustle = (p: PeopleId, night: number) => { const dusk = 1 - Math.abs(2 * night - 1); return { day: 1 - 0.72 * night, night: 0.42 + 0.58 * night, dusk: 0.6 + 0.4 * dusk + 0.12 * night * (1 - dusk), any: 0.95 }[PEOPLES[p].hours]; };
/** Aboard a station, where nobody lives anywhere in particular. */
export const deckKin = (style: HullStyle, seed: number): PeopleId | null => draw(new Rng(hash32(seed, 0xdec)), mix(style, null), 0.3);

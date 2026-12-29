import { FACTIONS } from './civ';
import type { PlanetDef } from './types';

/** The most expensive thing anybody sells, and what it is for. No drawing here. */
export const DEATHSTAR = {
  name: 'Last Word', role: 'Death star', cost: 5_000_000, across: 22,
  note: 'A battle station the size of a small moon, with one very large gun. It destroys planets. It also destroys stations, fleets and ships, but that is not what you are paying for.',
} as const;
/** How much more of a beating it takes than the command ship on top of it. */
export const TOUGHER = 14;

/** Seconds to fill the dish, and seconds the beam burns, by what is on the other end of it. */
export const SHOT = { world: { charge: 6, burn: 8 }, station: { charge: 4, burn: 3.2 }, engine: { charge: 6, burn: 5 }, ship: { charge: 1.6, burn: 1.1 } } as const;
export type Prey = keyof typeof SHOT;
/** Seconds before it can be filled again. */
export const COOL = 5;
/** Metres the beam goes by itself. Past that, or round a corner, it takes the short way, as ships do. */
export const REACH = 3e7;

/** Who flies with it: the class, and where it keeps, in kilometres from the bridge: right, up, back. */
export const ESCORT = [
  ['capital', 5.2, 1, -7.5], ['capital', -5.2, 1.2, -7.5],
  ['gunship', 2.1, 0.7, -4.6], ['gunship', -2.1, 0.7, -4.6], ['gunship', 9.5, 0.6, 2.5], ['gunship', -9.5, 0.6, 2.5],
  ['interceptor', 0.9, 0.5, -2.7], ['interceptor', -0.9, 0.5, -2.7], ['interceptor', 1.25, 0.62, -2.35], ['interceptor', -1.25, 0.62, -2.35],
  ['interceptor', 3.6, 1.1, -5.4], ['interceptor', -3.6, 1.1, -5.4], ['interceptor', 3.95, 1.2, -5.05], ['interceptor', -3.95, 1.2, -5.05],
] as const;
export const ESCORT_NAMES = ['Benefit of the Doubt', 'Second Opinion', 'Footnote', 'Parenthesis', 'Appendix', 'Errata'] as const;

/** How many people live on a world, near enough. Nobody, on most of them. */
export function souls(d: PlanetDef): number {
  if (d.type === 'city') return Math.round((d.radius / 1000) ** 2 * 14_000);
  return d.cities.reduce((n, c) => n + Math.round(c.radius ** 2 * 0.06), 0);
}
export const count = (n: number) => (n >= 1e9 ? `${(n / 1e9).toFixed(1)} billion` : n >= 1e6 ? `${(n / 1e6).toFixed(1)} million` : n >= 1000 ? `${Math.round(n / 1000)},000` : `${n}`);

/** What is asked before a world goes, once. */
export function warning(d: PlanetDef, own: string | null, stations: number): string {
  const n = souls(d);
  if (own) return `${own} is on it. That is yours. Press X again if you mean it.`;
  if (n) return `About ${count(n)} people live there${stations ? ', and more in orbit' : ''}. Press X again if you mean it.`;
  if (stations) return 'Nobody lives on it, but there are people in orbit. Press X again if you mean it.';
  return `Nobody lives there. It has been there ${d.type === 'gas' || d.type === 'icegiant' ? 'four' : 'three'} billion years. Press X again if you mean it.`;
}
/** What it does to a reputation: a blow to whoever lived there, and a lesser one to everybody who heard. */
export function outrage(d: PlanetDef, holder = -1): number[] {
  const out = FACTIONS.map(() => -4), n = souls(d);
  if (!n) return out;
  const own = new Set([holder, ...d.cities.map((c) => c.faction)]);
  return FACTIONS.map((_, i) => (own.has(i) ? -90 : -25));
}

type Hunter = 'capital' | 'gunship' | 'interceptor';
/** Whoever is following the thing about from star to star. In the save, because they are very patient. */
export interface Posse {
  faction: number;
  /** Worlds with people on them that this is about. */
  worlds: number;
  ships: { cls: Hunter; name: string }[];
  /** Times they have caught up, and ships they have lost by doing so. */
  met: number; lost: number;
}
/** What is in range when somebody starts shooting at a planet, beyond the traffic: more of it where more people live. */
export const alarmed = (people: number, stations: number): Hunter[] => people ? ['capital', 'gunship', 'gunship', 'gunship', ...Array<Hunter>(6).fill('interceptor')] : stations ? ['gunship', 'gunship', ...Array<Hunter>(4).fill('interceptor')] : ['gunship', ...Array<Hunter>(3).fill('interceptor')];
const HUNTERS = ['Long Memory', 'Stern Letter', 'Point of Principle', 'Third Attempt', 'Moral High Ground', 'Previous Engagement', 'Reasonable Force', 'Next of Kin', 'Strong Objection', 'Final Demand', 'Matter of Record', 'Unfinished Business'];
/** Makes the fleet that follows up to what the number of worlds calls for. Those already in it stay. */
export function muster(p: Posse) {
  const w = Math.max(1, p.worlds), want: [Hunter, number][] = [['capital', Math.min(3, 1 + Math.floor(w / 3))], ['gunship', Math.min(5, 1 + w)], ['interceptor', Math.min(10, 3 + 2 * w)]], used = new Set(p.ships.map((s) => s.name));
  let k = p.lost + p.met;
  for (const [cls, n] of want) for (let i = p.ships.filter((s) => s.cls === cls).length; i < n; i++) {
    let name = '';
    do { const j = k++; name = cls === 'interceptor' ? `Grievance ${(j % 90) + 1}` : `${HUNTERS[j % HUNTERS.length]!}${j >= HUNTERS.length ? ` ${2 + (Math.floor(j / HUNTERS.length) % 9)}` : ''}`; } while (used.has(name));
    used.add(name); p.ships.push({ cls, name });
  }
  return p;
}

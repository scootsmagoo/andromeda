import type { Vec3 } from '../core/math';
import { Rng, hash32 } from '../core/rng';
import type { ShipClass } from '../render/hulls';
import { FACTIONS, type CivDef } from './civ';
import { properName } from './names';
import type { Neighbour, Port } from './trade';
import type { PlanetDef, StarRef } from './types';

/** Who is wanted, and who is fighting whom. Pure functions of a place and a clock, like the markets. */

export const PIRATE_SIDE = 100;
export const sideName = (id: number) => (id === PIRATE_SIDE ? 'Pirates' : FACTIONS[id]?.short ?? 'Independents');

export type Level = 1 | 2 | 3 | 4 | 5;
export const LEVELS = ['', 'Nuisance', 'Raider', 'Dangerous', 'Notorious', 'Warlord'] as const;
export interface Bounty {
  id: string;
  /** The person, their ship, and what they did. */
  who: string; ship: string; crime: string;
  level: Level; pay: number;
  /** Their own ship first, then whoever flies with them. */
  classes: ShipClass[];
  star: string; system: string; ly: number;
  /** Whose money it is. */
  faction: number;
  seed: number;
}
const FLEETS: Record<Level, ShipClass[]> = {
  1: ['interceptor'],
  2: ['interceptor', 'interceptor', 'interceptor'],
  3: ['gunship', 'interceptor', 'interceptor'],
  4: ['gunship', 'gunship', 'interceptor', 'interceptor', 'interceptor', 'interceptor'],
  5: ['capital', 'gunship', 'gunship', 'interceptor', 'interceptor', 'interceptor', 'interceptor', 'interceptor'],
};
const PAY: Record<Level, number> = { 1: 900, 2: 2600, 3: 7000, 4: 17_000, 5: 52_000 };
const NICK = ['Sweet', 'Old', 'Uncle', 'Lucky', 'Gentle', 'Nine-Finger', 'Honest', 'Mother', 'Captain', 'Quiet', 'Little', 'Doctor'];
const SHIPS = ['Final Notice', 'Your Money', 'Second Opinion', 'Bad Weather', 'Lost Property', 'Borrowed Time', 'No Refunds', 'Loose Change', 'Plan B', 'Unpaid Bill', 'Finders Keepers', 'Act of God'];
const CRIMES = [
  'Stole a lighthouse. The whole lighthouse.', 'Robbed the same freighter four times and sent a thank-you card.', 'Sold a moon that belonged to somebody else.', 'Held a noodle shipment for ransom. People are upset.',
  'Took forty hostages, all of whom have since asked to stay.', 'Rammed a customs launch. Twice, for symmetry.', 'Runs a toll gate in open space.', 'Impersonated a planet to avoid docking fees.', 'Strips beacons for parts. Ships have gone missing.',
  'Broke out of an Assembly prison and filed a complaint about the soup.', 'Raids medicine convoys. Nobody is laughing about this one.', 'Shelled a farm on a dare.',
];
export const HUNT = 1200;

/** The wanted board at a port. New faces every twenty minutes of play. */
export function bountiesAt(p: Port, clock: number, here: { star: string; system: string }, far: Neighbour[]): Bounty[] {
  const e = Math.floor(clock / HUNT), rng = new Rng(hash32(p.seed, e + 0xb0b));
  return ([1, 2, rng.int(2, 3), rng.int(3, 4), rng.int(4, 5)] as Level[]).map((level, i) => {
    // The easiest is always close to home.
    const away = i > 0 && far.length > 0 && rng.chance(0.55) ? rng.pick(far) : null;
    return {
      id: `${p.id}!${e}.${i}`, who: `${rng.pick(NICK)} ${properName(rng)}`, ship: rng.pick(SHIPS), crime: rng.pick(CRIMES), level,
      pay: Math.round((PAY[level] * rng.range(0.9, 1.2) + (away ? away.ly * 12 : 0)) / 50) * 50, classes: FLEETS[level],
      star: away ? away.ports[0]!.star : here.star, system: away ? away.star.name : here.system, ly: away?.ly ?? 0, faction: p.faction, seed: rng.seed(),
    };
  });
}

export interface Front {
  id: string;
  /** The two sides. `a` lives here. */
  a: number; b: number;
  size: 1 | 2 | 3;
  /** For seeing it through on the winning side. */
  pay: number;
  /** Clock time it breaks up. */
  until: number;
  seed: number;
}
export const WATCH = 1500;
/** Whether there is a battle on at a star. Disputed systems see the most of them. */
export function frontAt(star: StarRef, civ: CivDef, clock: number): Front | null {
  if (!civ.faction) return null;
  const e = Math.floor(clock / WATCH), rng = new Rng(hash32(hash32(star.seed, 0xf407), e));
  if (!rng.chance(civ.rival ? 0.6 : civ.capital ? 0.22 : 0.34)) return null;
  const b = civ.rival && rng.chance(0.8) ? civ.rival.id : PIRATE_SIDE, size = (civ.capital ? 3 : rng.weighted([[1, 4], [2, 3], [3, 2]] as const)) as 1 | 2 | 3;
  return { id: `f${star.seed}.${e}`, a: civ.faction.id, b, size, pay: [0, 3000, 11_000, 30_000][size]!, until: (e + 1) * WATCH, seed: rng.seed() };
}

/** Empty space near one of the worlds, clear of stations, rings and moons: somewhere to meet trouble. */
export function lonelySpot(planets: readonly PlanetDef[], stations: readonly { pos: Vec3 }[], starRadius: number, seed: number): { planet: number; pos: Vec3 } {
  const rng = new Rng(seed);
  let best: { planet: number; pos: Vec3 } | null = null, room = -Infinity;
  for (let i = 0; i < 40; i++) {
    const p = rng.pick(planets), r = (p.ring ? p.ring.outer : p.radius) * rng.range(2, 2.9), a = rng.range(0, 6.283), up = rng.range(-0.3, 0.45);
    const pos: Vec3 = [p.pos[0] + Math.cos(a) * r, p.pos[1] + up * r, p.pos[2] + Math.sin(a) * r];
    let gap = Math.hypot(...pos) - starRadius * 3.5;
    for (const q of planets) gap = Math.min(gap, Math.hypot(q.pos[0] - pos[0], q.pos[1] - pos[1], q.pos[2] - pos[2]) - (q.ring ? q.ring.outer : q.radius) * 1.9);
    for (const s of stations) gap = Math.min(gap, Math.hypot(s.pos[0] - pos[0], s.pos[1] - pos[1], s.pos[2] - pos[2]) - 90e3);
    if (gap > room) { room = gap; best = { planet: p.id, pos }; }
    if (room > 0) break;
  }
  return best!;
}

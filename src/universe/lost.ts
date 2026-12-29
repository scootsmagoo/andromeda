import { clamp, mixRgb, type Rgb } from '../core/math';
import { isGiant, makePlanet } from './system';
import type { PlanetDef, StarRef, SystemDef } from './types';

/** What somebody thought worth keeping of a world: its name, whose sky it was in, its colours, and how many people used to live there. */
export interface Relic { name: string; star: string; type: PlanetDef['type']; rock: Rgb; crust: Rgb; souls: number }

/**
 * Worlds and stations that are not there any more, and whose fault that is. Systems are worked out from their
 * address every time, so what the player has done to them is a list laid over the top.
 */
export interface Loss {
  /** Indexes of worlds, and the clock each went at. */
  planets: { id: number; at: number; relic?: Relic }[];
  /** Ids of stations shot down by themselves. Those over a lost world go with it. */
  stations: string[];
}
/** By the seed of the star. */
export type Losses = Record<string, Loss>;

let ledger: Losses = {};
/** The save the game is playing from. Kept by reference: `lose` and `restore` write to it. */
export const reckon = (l: Losses) => { ledger = l; };
export const lossesAt = (star: StarRef): Loss | null => ledger[star.seed] ?? null;
const open = (star: StarRef): Loss => (ledger[star.seed] ??= { planets: [], stations: [] });
export function losePlanet(star: StarRef, id: number, at: number, relic?: Relic) { const l = open(star); if (!l.planets.some((p) => p.id === id)) l.planets.push(relic ? { id, at, relic } : { id, at }); }
/** Every world there is a piece of, oldest first. */
export const relics = (): Relic[] => Object.values(ledger).flatMap((l) => l.planets).filter((p) => p.relic).sort((a, b) => a.at - b.at).map((p) => p.relic!);
export function relicOf(star: StarRef, d: PlanetDef, souls: number): Relic {
  const r = cinderOf(d).rubble!, n = (c: Rgb): Rgb => [Math.round(c[0] * 1e3) / 1e3, Math.round(c[1] * 1e3) / 1e3, Math.round(c[2] * 1e3) / 1e3];
  return { name: d.name, star: star.name, type: d.type, rock: n(r.rock), crust: n(r.crust), souls };
}
export function loseStation(star: StarRef, id: string) { const l = open(star); if (!l.stations.includes(id)) l.stations.push(id); }
/** Puts everything back everywhere. How many worlds and stations that was. */
export function restoreAll(): { planets: number; stations: number } {
  const n = { planets: 0, stations: 0 };
  for (const k in ledger) { n.planets += ledger[k]!.planets.length; n.stations += ledger[k]!.stations.length; delete ledger[k]; }
  return n;
}

/** Everything there is to a world after the middle of it has gone: a lump of core, still hot, with the rest of it all round. */
export function cinderOf(d: PlanetDef): PlanetDef {
  const giant = isGiant(d), c = makePlanet({ id: d.id, name: `What is left of ${d.name}`, seed: d.seed ^ 0x5ca1e, type: 'molten', radius: clamp(d.radius * 0.1, 26e3, giant ? 140e3 : 80e3), pos: d.pos, parent: d.parent, au: d.orbitAu, tempK: Math.max(d.tempK, 1100) });
  const mid = (a: Rgb, b: Rgb) => mixRgb(a, b, 0.5), P = d.palette;
  return {
    ...c, axis: d.axis, day: d.day, phase: d.phase, atmosphere: null, clouds: null, ocean: null, flora: null, ring: null, cities: [], creatures: 0, gravity: 1.8, weather: 'none',
    tagline: giant ? 'It was mostly weather. The weather has left.' : 'It used to be bigger.',
    rubble: { was: d.name, radius: giant ? d.radius * 0.8 : d.radius, rock: giant ? mid(d.bands[1] ?? P.rock, d.bands[3] ?? P.rockAlt) : P.rock, crust: giant ? d.bands[0] ?? P.low : d.type === 'city' ? P.rock : P.low, giant },
  };
}

/** A system as it is, given what has happened to it. The one passed in is left as it was. */
export function after(sys: SystemDef, l: Loss | null = lossesAt(sys.star)): SystemDef {
  if (!l || (!l.planets.length && !l.stations.length)) return sys;
  const gone = new Set(l.planets.map((p) => p.id)), planets = sys.planets.map((p) => (gone.has(p.id) ? cinderOf(p) : p));
  const stations = sys.civ.stations.filter((s) => !gone.has(s.planet) && !l.stations.includes(s.id)), n = [...gone].filter((id) => id < planets.length).length;
  const notes = sys.notes.filter((t) => (t !== 'City world' || planets.some((p) => p.type === 'city')) && (t !== 'Temperate world' || planets.some((p) => p.type === 'terran' && p.parent < 0)) && (t !== 'Anomalous world' || planets.some((p) => p.type === 'exotic')) && (t !== 'Habitable moon' || planets.some((p) => p.type === 'terran' && p.parent >= 0)));
  if (n) notes.unshift(n === 1 ? 'One world fewer than there was' : `${n} worlds fewer than there were`);
  return { ...sys, planets, notes, civ: { ...sys.civ, stations } };
}

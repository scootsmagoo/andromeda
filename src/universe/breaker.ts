import { hex, lerp, smoothstep, type Rgb, type Vec3 } from '../core/math';
import { Rng, hash32 } from '../core/rng';
import { FACTIONS } from './civ';
import { distLy, encodeAddress, starsNear } from './galaxy';
import { generateSystem, isGiant } from './system';
import type { PlanetDef, StarRef } from './types';

/**
 * The Quiet Engines: three unmanned machines from a war nobody remembers, still working through their list.
 * Where each one is, and every wound it has ever left, follows from a clock in seconds of play.
 */
export interface Engine {
  id: number;
  name: string;
  lore: readonly string[];
  /** What it sends, on every channel, in a language nobody has spoken for a very long time. */
  mutters: readonly string[];
  /** Ember and beam, linear RGB. */
  ember: Rgb;
  /** For the map. */
  css: string;
  /** The middle of its round, light years, and how far it strays. */
  beat: Vec3; leash: number;
  seed: number;
}
export const ENGINES: readonly Engine[] = [
  {
    id: 0, name: 'Gentle Correction', css: '#ff9a4d', ember: hex('#ff8a35'), beat: [-20_512, 0, 25_825], leash: 48, seed: 0x9e17,
    lore: [
      'The Compact has charted it for nine hundred years. It has never been early, and it has never been late.',
      'The name is a translation. The Choir says the original is closer to an apology.',
      'It has no windows, no crew and no quarters for one. Somebody built it to be left alone.',
      'Six emitters feed the beam. Break them and it opens up to see what is wrong. That is the moment.',
    ],
    mutters: ['Item received. Item located. Please stand clear of the item.', 'This will not take long. It has already taken very long.', 'Correction follows. No reply is required.'],
  },
  {
    id: 1, name: 'The Last Instruction', css: '#9fd4ff', ember: hex('#79bcff'), beat: [...FACTIONS[1]!.seat], leash: 110, seed: 0x4a61,
    lore: [
      'The Assembly has sent it eleven thousand notices to desist. It files them.',
      'Whoever gave the instruction is dust. So is whoever it was about. The instruction is in excellent condition.',
      'Survey ships report that it slows down near living worlds. Then it does it anyway.',
      'It was built with six of everything that matters, and one of the thing that matters most.',
    ],
    mutters: ['Awaiting new instruction. None found. Proceeding.', 'Is the war over? Query unanswered. Proceeding.', 'Four thousand and eleven items remain. Proceeding.'],
  },
  {
    id: 2, name: 'Evensong', css: '#ff9fc4', ember: hex('#ff5f9e'), beat: [...FACTIONS[4]!.seat], leash: 110, seed: 0x7d03,
    lore: [
      'It sings before it fires: one long falling note, on every band at once. Gardeners cover their seedlings.',
      'The Verdant Houses planted a wood on it once. It carried the trees for sixty years, and did not seem to mind.',
      'Older than all five peoples. Older than the word for people in three of their languages.',
      'It never fires twice at the same ground. The Houses consider this manners.',
    ],
    mutters: ['The day is ended. The light is put away.', 'One more, and then rest. One more, and then rest.', 'All is quiet here. All will be quiet there.'],
  },
];

export type Phase = 'travelling' | 'arriving' | 'charging' | 'firing' | 'cooling';
/** What the player has undone: an engine id gives the clock it was destroyed at, a `shotKey` the clock a shot was broken off, and `peace` when all of them were asked to stop. */
export type Stopped = Readonly<Record<string, number>>;
export interface Where {
  star: StarRef;
  /** Index of the target in its system. While travelling, both are where it is bound for. */
  planet: number;
  phase: Phase;
  /** 0 to 1 through the phase, and seconds left of it. */
  t: number; left: number;
  /** The one after this. */
  next: StarRef;
  /** Where it set out from. */
  from: StarRef;
  /** Seconds until it fires. Negative once it has. */
  fires: number;
  /** Galactic position, light years. */
  pos: Vec3;
  /** Number of this stop on its list. */
  stop: number;
  /** Ground it aims at: unit vector, planet axes. */
  aim: Vec3;
  /** This shot was broken off. */
  spoiled: boolean;
}
export interface Scar {
  /** Middle of the wound: unit vector, planet axes. */
  dir: Vec3;
  /** Radius of the crater as an angle from the planet's centre. The ash reaches about three times as far. */
  size: number;
  /** Seconds since the beam came on. */
  age: number;
  /** Glow: about 1 as the beam lifts, fading over hours. Above 1 while it is still burning. */
  heat: number;
  engine: number;
}

/** Seconds the beam burns. */
export const BURN = 42;
const ARRIVE = 75, PAST = 40;
/** The starting system of a new game is left alone. */
const SPARED = '64R-7PS-9PJ-0';
interface Stop { star: StarRef; planet: number; aim: Vec3; size: number; start: number; arrive: number; charge: number; fire: number; cool: number; end: number }
const routes: { stops: Stop[]; seen: Map<number, number[]> }[] = ENGINES.map(() => ({ stops: [], seen: new Map() }));

/** How long it takes over everything, stop by stop. Known without knowing where the stops are. */
function pace(e: Engine, k: number) {
  const r = new Rng(hash32(e.seed, k, 0x7e4));
  // The first one of a new game leaves time for the news to travel.
  return k === PAST && e.id === 0 ? { travel: 300, charge: 1500, cool: 280 } : { travel: r.range(200, 420), charge: r.range(1080, 1620), cool: r.range(200, 320) };
}
const span = (e: Engine, k: number) => { const p = pace(e, k); return p.travel + ARRIVE + p.charge + BURN + p.cool; };

/** Solid worlds only: there is nothing to hit on a gas giant. Lived-in ones come up more often. */
function pick(planets: PlanetDef[], rng: Rng, lived: boolean): PlanetDef | null {
  const ok = planets.filter((p) => !isGiant(p) && !p.ring && p.radius > 2.4e5 && (!lived || (p.cities.length > 0 && p.atmosphere && p.parent < 0)));
  return ok.length ? rng.weighted(ok.map((p) => [p, (p.parent < 0 ? 2 : 0.6) * (p.type === 'city' ? 0.5 : 1 + p.cities.length)] as const)) : null;
}
function step(e: Engine, k: number, from: StarRef | null, seen: Map<number, number[]>): { star: StarRef; planet: PlanetDef; rng: Rng } {
  // The first of a new game is close to where everybody starts, and somewhere people live.
  const first = k === PAST && !e.id, rng = new Rng(hash32(e.seed, k, 0x57e9)), at = first ? e.beat : from?.pos ?? e.beat;
  for (let reach = 26; ; reach += 14) {
    const near = starsNear(at, reach).filter((s) => s.seed !== from?.seed && !seen.has(s.seed) && s.kind !== 'blackhole' && s.kind !== 'neutron' && s.kind !== 'O' && distLy(s.pos, e.beat) < e.leash);
    const start = rng.int(0, Math.max(0, near.length - 1));
    for (let i = 0; i < near.length; i++) {
      const star = near[(start + i * 7919) % near.length]!, sys = generateSystem(star);
      if (!sys.civ.faction || encodeAddress(star) === SPARED) continue;
      const planet = pick(sys.planets, rng, first);
      if (planet) return { star, planet, rng };
    }
    // Everything within its round is done. It starts the list again.
    if (reach > e.leash * 2) seen = new Map();
  }
}
function stopAt(e: Engine, k: number): Stop {
  const { stops, seen } = routes[e.id]!;
  while (stops.length <= k) {
    const i = stops.length, prev = stops[i - 1];
    const { star, planet, rng } = step(e, i, prev?.star ?? null, seen);
    let start = prev?.end ?? 0;
    // Play begins as stop PAST does; everything before that is history.
    if (!prev) { start = -new Rng(e.seed).range(0, 700) * (e.id ? 1 : 0); for (let j = 0; j < PAST; j++) start -= span(e, j); }
    const p = pace(e, i), arrive = start + p.travel, charge = arrive + ARRIVE, fire = charge + p.charge, cool = fire + BURN;
    const y = rng.range(-0.5, 0.5), a = rng.range(0, 6.28318), r = Math.sqrt(1 - y * y);
    stops.push({ star, planet: planet.id, aim: [Math.cos(a) * r, y, Math.sin(a) * r], size: Math.min(0.23, rng.range(82e3, 118e3) / planet.radius), start, arrive, charge, fire, cool, end: cool + p.cool });
    seen.set(star.seed, [...(seen.get(star.seed) ?? []), i]);
  }
  return stops[k]!;
}
function indexAt(e: Engine, clock: number): number {
  const { stops } = routes[e.id]!;
  let k = PAST;
  while (stopAt(e, k).end <= clock) k++;
  while (k > 0 && stops[k]!.start > clock) k--;
  return k;
}

export const shotKey = (engine: Engine, stop: number) => `${engine.id}#${stop}`;

/** When a stop's shot was called off, if it was. */
function undone(e: Engine, k: number, s: Stop, stopped: Stopped): number | undefined {
  const off = stopped[shotKey(e, k)], peace = stopped.peace;
  return peace === undefined || peace > s.cool ? off : Math.min(off ?? Infinity, Math.max(peace, s.charge));
}

/** Null once it has been destroyed. */
export function whereIs(engine: Engine, clock: number, stopped: Stopped = {}): Where | null {
  const end = stopped[engine.id];
  if (end !== undefined && clock >= end) return null;
  const k = indexAt(engine, clock), s = stopAt(engine, k), from = k ? stopAt(engine, k - 1).star : s.star, off = undone(engine, k, s, stopped);
  const spoiled = off !== undefined && off <= clock;
  let phase: Phase, a: number, b: number;
  if (clock < s.arrive) [phase, a, b] = ['travelling', s.start, s.arrive];
  else if (clock < s.charge) [phase, a, b] = ['arriving', s.arrive, s.charge];
  // A spoiled shot leaves it sulking until it would have left anyway.
  else if (spoiled) [phase, a, b] = ['cooling', off, s.end];
  else if (clock < s.fire) [phase, a, b] = ['charging', s.charge, s.fire];
  else if (clock < s.cool) [phase, a, b] = ['firing', s.fire, s.cool];
  else [phase, a, b] = ['cooling', s.cool, s.end];
  const t = (clock - a) / (b - a), go = phase === 'travelling' ? smoothstep(0, 1, t) : 1;
  return {
    star: s.star, planet: s.planet, phase, t, left: b - clock, next: stopAt(engine, k + 1).star, from, fires: s.fire - clock, stop: k, aim: s.aim, spoiled,
    pos: [lerp(from.pos[0], s.star.pos[0], go), lerp(from.pos[1], s.star.pos[1], go), lerp(from.pos[2], s.star.pos[2], go)],
  };
}

/** Wounds on a planet at a moment, newest first. */
export function scarsOn(star: StarRef, planet: number, clock: number, stopped: Stopped = {}): Scar[] {
  const out: Scar[] = [];
  for (const e of ENGINES) {
    if (distLy(star.pos, e.beat) > e.leash) continue;
    indexAt(e, clock);
    for (const k of routes[e.id]!.seen.get(star.seed) ?? []) {
      const s = stopAt(e, k);
      if (s.planet !== planet || s.fire > clock) continue;
      const off = Math.min(stopped[e.id] ?? Infinity, undone(e, k, s, stopped) ?? Infinity);
      const scar = scarFrom(s, e.id, clock, off);
      if (scar) out.push(scar);
    }
  }
  return out.sort((a, b) => a.age - b.age);
}
/** The beam takes a moment to cross, then the wound opens over the length of the burn. */
function scarFrom(s: Stop, engine: number, clock: number, off: number): Scar | null {
  const age = clock - s.fire, burnt = Math.min(age, BURN, off - s.fire) / BURN;
  if (burnt <= 0.07) return null;
  const live = age < BURN && clock < off, cold = Math.max(0, age - burnt * BURN);
  return { dir: s.aim, size: s.size * (0.25 + 0.75 * Math.pow((burnt - 0.07) / 0.93, 0.6)), age, engine, heat: live ? 1.6 : 0.12 * Math.exp(-cold / 40_000) + 0.88 * Math.exp(-cold / 2400) + 0.6 * Math.exp(-cold / 25) };
}

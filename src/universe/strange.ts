import { hash32 } from '../core/rng';
import { DOMINION, capitalStars } from './civ';
import { encodeAddress, starsNear } from './galaxy';
import { generateSystem } from './system';
import { lonelySpot } from './trouble';
import type { Vec3 } from '../core/math';
import type { StarRef } from './types';

/**
 * Lost property: things the universe has mislaid. Each is a place that breaks one rule everywhere else keeps, hanging in the empty
 * part of some system near home, the same for everyone. No drawing here: src/game/strange/ has the places themselves.
 */
export type StrangeId = 'animal' | 'house' | 'orchard' | 'tuesday' | 'sleeper' | 'kitchen' | 'song' | 'mirror' | 'office' | 'parade';
export interface StrangeDef {
  id: StrangeId; name: string;
  /** What it is, in the plainest words, for lists; what there is to do; and what somebody at a bar would say about it. */
  what: string; todo: string; rumour: string;
  css: string;
  /** About how far from home it is, light years. */ ly: number;
  /** Metres from its middle to the edge of it as seen from space. */ size: number;
  /** What it is written down as at the Office of Lost Property. */ ticket: string;
}
export const STRANGE: readonly StrangeDef[] = [
  { id: 'kitchen', name: 'The Kitchen Table', what: 'A kitchen hanging in space, for people far bigger than you.', todo: 'Go in, get about on the table top and the shelves, and stay away from the cat.', rumour: 'Somebody left a light on out there. A kitchen light. You could park a fleet in the sink.', css: '#ffd27a', ly: 0, size: 2600, ticket: 'One kitchen, with contents. Tap drips.' },
  { id: 'orchard', name: 'The Orchard of Small Worlds', what: 'A tree that grows planets, each a few steps round.', todo: 'Jump from world to world, look after them, and help the gardener.', rumour: 'You know how planets start? No. Nobody does. There is a woman with a ladder who does.', css: '#a8f08a', ly: 9, size: 3000, ticket: 'One fruit tree. Fruit has weather.' },
  { id: 'animal', name: 'The Long Animal', what: 'A living creature the length of a country, swimming between the planets.', todo: 'Go in at the mouth, meet the people who live inside, and find out what hurts.', rumour: 'It is not a comet. Comets do not turn round to look at you.', css: '#8fd8ff', ly: 14, size: 9000, ticket: 'One pet. Answers to a whistle. Whistle also missing.' },
  { id: 'house', name: 'The House of Six Downs', what: 'A house where every wall is somebody’s floor.', todo: 'Walk on the walls, open the six doors, and get everybody down to the same dinner.', rumour: 'My cousin delivered a parcel there. He says he is still on the stairs.', css: '#d9b8ff', ly: 18, size: 1800, ticket: 'One staircase. House attached. Owner unsure which way up.' },
  { id: 'tuesday', name: 'The Same Tuesday', what: 'A station that blows up, and then has not.', todo: 'Go aboard, find out why, and stop it before the bang. You keep what you learn.', rumour: 'I waved at a station that blew up. It waved back. The next day too.', css: '#ff9d6e', ly: 24, size: 1500, ticket: 'One Tuesday. Slightly used.' },
  { id: 'song', name: 'The Unfinished Song', what: 'A dark place where sound is solid and silence is a long way down.', todo: 'Cross on the notes, bring back the orchestra, and finish the song.', rumour: 'Switch your radio off and you can still hear it. It stops in the middle. Every time.', css: '#ff8fc8', ly: 30, size: 2200, ticket: 'One song, all but the ending.' },
  { id: 'sleeper', name: 'The Sleeper', what: 'A person as long as a mountain range, asleep in the dark.', todo: 'Walk in at the ear. In the dream, whatever you are not looking at may change.', rumour: 'Fly past quietly. No, I mean it. Turn your engine down.', css: '#9fb4ff', ly: 38, size: 12000, ticket: 'One sleeper. Do not ring for attention.' },
  { id: 'mirror', name: 'The Other Side', what: 'A mirror with no frame and no back. Everything in it is nearly right.', todo: 'Step through, and deal with whoever has been doing what you do.', rumour: 'I looked in it. I had a hat on. I have never owned a hat.', css: '#c9f5ee', ly: 46, size: 1600, ticket: 'One reflection. Left without its owner.' },
  { id: 'office', name: 'The Office of Lost Property', what: 'Where everything goes that nobody can find. It is at the bottom of a black hole.', todo: 'Fly in, take a number, and speak to the clerk.', rumour: 'Where do you think it all goes? Down, my dear. It all goes down.', css: '#ffe9b8', ly: 60, size: 2400, ticket: 'This office. We know where it is. Nobody else does.' },
];
/** Not lost property at all: it knows exactly where it is. It works as the nine do, and is no part of them: it hangs over the Dominion's capital, and wins nobody a power. */
export const PARADE: StrangeDef = { id: 'parade', name: 'The Grand Parade', what: 'A parade ground in space where the Paramount speaks to his legions, all day, every day.', todo: 'Walk in, hear him out, and decide what to do about him: join him, fight him, or go round the back.', rumour: 'He never stops talking. Somebody must be turning the pages for him.', css: '#e0394a', ly: 0, size: 2600, ticket: '' };
export const STRANGE_BY = Object.fromEntries([...STRANGE, PARADE].map((s) => [s.id, s])) as Record<StrangeId, StrangeDef>;
export const strangeKey = (id: StrangeId) => `odd-${id}`;
export const isStrange = (key: string) => key.startsWith('odd-');

const HOME: Vec3 = [-20_500, 0, 25_800];
/** Where the Paramount speaks. */
export const paradeStar = (): StarRef => capitalStars().find((c) => c.faction.id === DOMINION)!.star;
let where: Map<StrangeId, StarRef> | null = null;
/** Which star each is at. `home` is where a new game begins. */
export function strangeStars(home: StarRef): Map<StrangeId, StarRef> {
  if (where) return where;
  // The nearest that will do for each, looked for in one go: putting twenty thousand stars in order to use nine of them was a good part of starting the game.
  const near = starsNear(HOME, 110), n = near.length, far = new Float64Array(n), used = new Set([home.seed]), [hx, hy, hz] = home.pos;
  for (let i = 0; i < n; i++) { const p = near[i]!.pos; far[i] = Math.sqrt((p[0] - hx) ** 2 + (p[1] - hy) ** 2 + (p[2] - hz) ** 2); }
  const nearest = (ok: (s: StarRef, d: number) => boolean) => { let best = -1; for (let i = 0; i < n; i++) { const s = near[i]!, d = far[i]!; if (best >= 0 && (d > far[best]! || (d === far[best]! && s.seed > near[best]!.seed))) continue; if (!used.has(s.seed) && ok(s, d)) best = i; } return best < 0 ? null : near[best]!; };
  where = new Map();
  for (const w of STRANGE) {
    if (!w.ly) { where.set(w.id, home); continue; }
    const to = (nearest((s, d) => d > w.ly * 0.7 && (w.id === 'office' ? s.kind === 'blackhole' : s.kind !== 'blackhole' && s.kind !== 'neutron')) ?? nearest(() => true))!;
    used.add(to.seed); where.set(w.id, to);
  }
  return where;
}
/** Those at one star, and where: system space. */
export function strangeAt(star: StarRef, home: StarRef): { def: StrangeDef; pos: Vec3; planet: number }[] {
  const out: { def: StrangeDef; pos: Vec3; planet: number }[] = [], me = encodeAddress(star);
  if (paradeStar().seed === star.seed) { const sys = generateSystem(star), p = sys.planets.find((q) => q.type === 'city') ?? sys.planets[0]!, d = p.radius + Math.max(9e5, p.radius * 0.35), l = Math.hypot(...p.pos), u = [-p.pos[0] / l, -p.pos[1] / l, -p.pos[2] / l] as const, k = 1 / Math.hypot(u[0] + u[2] * 0.7, u[1] + 0.35, u[2] - u[0] * 0.7); out.push({ def: PARADE, pos: [p.pos[0] + (u[0] + u[2] * 0.7) * k * d, p.pos[1] + (u[1] + 0.35) * k * d, p.pos[2] + (u[2] - u[0] * 0.7) * k * d], planet: p.id }); }
  for (const def of STRANGE) {
    if (encodeAddress(strangeStars(home).get(def.id)!) !== me) continue;
    const sys = generateSystem(star);
    if (def.id === 'office') {
      // Between the hole and the largest world that goes round it, just far enough out to come back from: the hole fills the sky behind it, and the light is the right way round.
      const big = sys.planets.filter((p) => p.parent < 0).sort((a, b) => b.radius - a.radius)[0]!, k = (sys.starRadius * 22) / Math.hypot(...big.pos); out.push({ def, pos: [big.pos[0] * k, big.pos[1] * k, big.pos[2] * k], planet: big.id }); continue;
    }
    const at = lonelySpot(sys.planets, sys.civ.stations, sys.starRadius, hash32(star.seed, 0x0dd));
    out.push({ def, pos: at.pos, planet: at.planet });
  }
  return out;
}
/** What the save says of one: words left by whoever plays it, and `been`, `over` (dealt with) and `gift` (its power is the player's). */
export type StrangeSave = Partial<Record<StrangeId, string[]>>;

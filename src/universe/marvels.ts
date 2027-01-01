import { Rng, hash32 } from '../core/rng';
import { properName } from './names';
import type { PlanetDef, PlanetType } from './types';

/** Which great sights a world has. Pure: the same world always has the same ones, in the same order as the `marvel` lines of its roll. */
export const MARVELS = ['tree', 'upfall', 'isles', 'arch', 'terraces', 'hole', 'canyon', 'splash', 'carousel', 'glasswood', 'icebridge', 'pipes'] as const;
export type Marvel = (typeof MARVELS)[number];
/** What each is called over a postcard, what a place of that sort is named, and what one goes there to do. */
export const MARVEL: Record<Marvel, { one: string; of: readonly string[]; do: string; then: string }> = {
  tree: { one: 'A tree with weather', of: ['Elder', 'Great Tree', 'Old Man'], do: 'Go in at the roots, let the tree breathe you up to the crown, and come down on a leaf.', then: 'You have flown off the top of it' },
  upfall: { one: 'The waterfall that goes up', of: ['Upfall', 'Rising Water', 'Climbing River'], do: 'Step into the falling water. It falls upward, and so will you.', then: 'You have fallen up it' },
  isles: { one: 'Islands on their own roots', of: ['Tethers', 'Loose Isles', 'Anchored Sky'], do: 'Climb from island to island with the jetpack, and ring the bell on the highest.', then: 'You have rung the highest bell' },
  arch: { one: 'A river over a bridge nobody built', of: ['Arch', 'River Bridge', 'Span'], do: 'Walk the river over the top of the arch, and go down with it.', then: 'You have gone over with the river' },
  terraces: { one: 'The hill that keeps time', of: ['Steps', 'Terraces', 'Clockwork Hill'], do: 'Stand on a vent when it is due. Each one throws you to the next terrace.', then: 'You have ridden it to the top' },
  hole: { one: 'A hole right through the world', of: ['Through', 'Long Drop', 'Well'], do: 'Jump in. You come out of the other side.', then: 'You have been through the world' },
  canyon: { one: 'The canyon that repeats things', of: ['Whispers', 'Saying', 'Long Ear'], do: 'Follow the whispers through the canyon to the place they gather, and tell it something.', then: 'The canyon has your words too' },
  splash: { one: 'A splash, kept', of: ['Splash', 'Crown', 'Glass Crown'], do: 'Climb the glass petals and ring the drop at the tip of each.', then: 'You have rung the whole crown' },
  carousel: { one: 'Stones that go round', of: ['Carousel', 'Slow Dance', 'Ring of Stones'], do: 'Hop from stone to stone as they go round, up to the top of the needle.', then: 'You have ridden it to the top' },
  glasswood: { one: 'A wood made by lightning', of: ['Glasswood', 'Lightning Wood', 'Bright Forest'], do: 'Raise the rod under each glass tree and call the lightning down.', then: 'You have lit the whole wood' },
  icebridge: { one: 'The bridge with lights in it', of: ['Lantern Bridge', 'Cold Bridge', 'Light Road'], do: 'Cross the ice on foot. The lights inside come to see who it is.', then: 'You have let one of the lights out' },
  pipes: { one: 'An organ nobody made', of: ['Organ', 'Pipes', 'Stone Choir'], do: 'The stones sing when they are stood on. Play them nine notes and the steam will open up.', then: 'You have been up on its breath' },
};
/** Under what sort of sky each belongs. Six or so to choose from everywhere, so that two worlds of a kind are not the same trip. */
const WHERE: Partial<Record<PlanetType, Partial<Record<Marvel, number>>>> = {
  terran: { tree: 3, upfall: 2, isles: 1.4, arch: 3, terraces: 1.6, canyon: 1.6 }, ocean: { tree: 2, upfall: 3, isles: 2, arch: 3, terraces: 1.5 },
  exotic: { tree: 2.4, isles: 3, upfall: 2, glasswood: 2, splash: 1.4, pipes: 1, terraces: 1 }, desert: { canyon: 3, arch: 2.4, carousel: 1.4, terraces: 1.8, glasswood: 1, pipes: 1 },
  ice: { icebridge: 4, upfall: 1.6, splash: 1.6, terraces: 1.8, pipes: 1, arch: 1 }, toxic: { glasswood: 3, isles: 2, pipes: 1.6, canyon: 1.6, terraces: 1.6 },
  molten: { pipes: 3, splash: 2.4, glasswood: 1.6, arch: 1.8, carousel: 1.4 }, barren: { carousel: 3, splash: 3, pipes: 1.6, canyon: 1.2 },
};
/** Worlds that have a hole have two: it has to come out somewhere. */
const PIERCED: Partial<Record<PlanetType, number>> = { barren: 0.4, ice: 0.3, molten: 0.35, desert: 0.3, toxic: 0.2, terran: 0.15, exotic: 0.25 };
export function marvelsOf(d: Pick<PlanetDef, 'seed' | 'type' | 'radius'>): Marvel[] {
  const r = new Rng(hash32(d.seed, 0x3a4fe1)), bag = Object.entries(WHERE[d.type] ?? WHERE.barren!) as [Marvel, number][], out: Marvel[] = [];
  if (d.radius >= 110e3 && r.chance(PIERCED[d.type] ?? 0)) out.push('hole', 'hole');
  while (bag.length) { const k = r.weighted(bag); out.push(k); bag.splice(bag.findIndex((q) => q[0] === k), 1); }
  return out;
}
export const marvelAt = (d: Pick<PlanetDef, 'seed' | 'type' | 'radius'>, nth: number): Marvel => { const l = marvelsOf(d); return l[nth % l.length]!; };
/** A name that says what it is. */
export const marvelName = (r: Rng, k: Marvel) => (r.chance(0.3) ? `The ${r.pick(MARVEL[k].of)} of ${properName(r)}` : `${properName(r)} ${r.pick(MARVEL[k].of)}`);

/** What somebody has seen and done of them, over all worlds: 1 seen, 2 done what one goes there to do, 4 found what it keeps to itself. */
export interface MarvelBook { k: Record<string, number>; cards: number; paid: number }
export const freshBook = (): MarvelBook => ({ k: {}, cards: 0, paid: 0 });
export function mendBook(b: MarvelBook): MarvelBook { if (!b.k || typeof b.k !== 'object' || Array.isArray(b.k)) b.k = {}; for (const k of Object.keys(b.k)) if (!(MARVELS as readonly string[]).includes(k) || !Number.isInteger(b.k[k])) delete b.k[k]; if (!Number.isFinite(b.cards)) b.cards = 0; if (!Number.isFinite(b.paid)) b.paid = 0; return b; }
export const sorts = (b: MarvelBook, bit: 1 | 2 | 4) => MARVELS.filter((k) => ((b.k[k] ?? 0) & bit) > 0).length;
/** So many different ones done, and what whoever keeps count of such things sends for it. */
export const STAGES = [[3, 400, 'lumen', 2], [6, 900, 'mask', 1], [9, 1800, 'songbox', 1], [12, 4000, 'songbox', 2]] as const;

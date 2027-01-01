import { saturate, smoothstep, hsl, hex, mixRgb, type Rgb } from '../core/math';
import { Rng, hash32 } from '../core/rng';
import type { PlanetDef, PlanetType } from './types';

/**
 * Every kind of plant there is: where it grows, how thickly, what can be picked off it and what that is good for. Each world is dealt its own
 * hand of them (`dealt`), in its own colours. Pure: the workers that plant them, the code that draws them (render/flora-kinds.ts, by `id`) and
 * whoever cooks with them (`GATHERED`) all read this.
 */

/** What a spot of ground is like, 0 to 1 each. See verdure.ts. */
export interface Lay {
  /** Ground with something growing on it, as against bare earth. */ turf: number; /** Among trees. */ wood: number; /** An opening among trees. */ glade: number;
  damp: number; /** In the water of a brook, and just beside one. */ brook: number; bank: number;
  /** Up where trees give out. */ high: number; /** Just above the tide. */ shore: number; snow: number; /** Steep and stony. */ rock: number;
  /** Which sort of wood this is, changing over kilometres. */ grove: number;
}
/** Who it is, among the others: `tree` and `giant` stand far apart and are seen from far off, `shrub` and `odd` are knee to head high, the rest are underfoot. */
export type Slot = 'tree' | 'giant' | 'shrub' | 'odd' | 'flower' | 'herb' | 'floor';
type W = 'T' | 'O' | 'X' | 'D' | 'I' | 'P' | 'B';
const WORLD: Partial<Record<PlanetType, W>> = { terran: 'T', ocean: 'O', exotic: 'X', desert: 'D', ice: 'I', toxic: 'P', barren: 'B', molten: 'B' };
/** What it does when somebody comes near. */
export type Trick = 'watch' | 'chime' | 'burst' | 'shy' | 'glow' | 'float';
export interface PlantKind {
  id: string; name: string; slot: Slot; /** Worlds it may be dealt to, one letter each. */ on: string; /** Dealt to every one of them. */ always?: boolean;
  /** To the hectare where it likes it best. */ many: number; /** How much it likes a spot, 0 to 1. */ where(l: Lay): number;
  /** Metres across its drifts, and how much of the ground they leave out, 0 to 1. */ drift: number; gap: number;
  /** Times its model's size, least and most. */ size: readonly [number, number];
  /** Lies along the ground instead of standing straight up. */ lies?: boolean; /** Not to be walked through. */ solid?: boolean;
  /** What E does to it. */ pick?: { item: string; lo: number; hi: number; act: string };
  /** Worth a page in the book of pressed flowers, and what is written there. */ press?: string;
  trick?: Trick;
}
const meadow = (l: Lay) => l.turf * (1 - l.wood * 0.9) * (1 - l.shore), under = (l: Lay) => smoothstep(0.3, 0.7, l.wood), open = (l: Lay) => l.turf * (1 - 0.55 * l.wood), dry = (l: Lay) => (1 - l.damp) * (1 - l.rock * 0.7) * (1 - l.brook);
const edge = (l: Lay) => saturate(4 * l.wood * (1 - l.wood)) * l.turf;
export const KINDS: readonly PlantKind[] = [
  // ---- Trees, besides the ones the world has anyway
  { id: 'paperstem', name: 'Paperstem', slot: 'tree', on: 'TX', many: 90, where: (l) => l.wood * (1 - l.high), drift: 0, gap: 0, size: [0.7, 1.25], solid: true },
  { id: 'parasol', name: 'Parasol tree', slot: 'tree', on: 'TXO', many: 34, where: (l) => l.wood * (1 - l.damp * 0.6), drift: 0, gap: 0, size: [0.7, 1.3], solid: true },
  { id: 'weeper', name: 'Veil willow', slot: 'tree', on: 'TOXP', many: 30, where: (l) => l.wood * (0.35 + 0.65 * l.damp), drift: 0, gap: 0, size: [0.75, 1.2], solid: true },
  { id: 'capwood', name: 'Capwood', slot: 'tree', on: 'XP', many: 80, where: (l) => l.wood, drift: 0, gap: 0, size: [0.45, 1.3], solid: true },
  { id: 'bottle', name: 'Bottle tree', slot: 'tree', on: 'DXP', many: 22, where: (l) => Math.max(l.wood, 0.25 * l.turf) * (1 - l.damp * 0.5), drift: 0, gap: 0, size: [0.7, 1.35], solid: true },
  { id: 'screwpine', name: 'Screw pine', slot: 'tree', on: 'OX', many: 70, where: (l) => l.wood, drift: 0, gap: 0, size: [0.7, 1.3], solid: true },
  { id: 'cane', name: 'Giant cane', slot: 'tree', on: 'TOX', many: 95, where: (l) => l.wood * (0.4 + 0.6 * l.damp), drift: 0, gap: 0, size: [0.7, 1.25], solid: true },
  { id: 'fantree', name: 'Fan tree', slot: 'tree', on: 'OXP', many: 36, where: (l) => l.wood, drift: 0, gap: 0, size: [0.7, 1.2], solid: true },
  { id: 'paleapple', name: 'Pale apple', slot: 'tree', on: 'P', always: true, many: 56, where: (l) => l.wood, drift: 0, gap: 0, size: [0.8, 1.15], solid: true, pick: { item: 'paleapple', lo: 1, hi: 3, act: 'Pick the pale apples' } },
  { id: 'rimepine', name: 'Glass pine', slot: 'tree', on: 'I', always: true, many: 53, where: (l) => l.wood, drift: 0, gap: 0, size: [0.5, 1.4], solid: true },
  { id: 'organ', name: 'Organ cactus', slot: 'tree', on: 'D', always: true, many: 46, where: (l) => l.wood, drift: 0, gap: 0, size: [0.6, 1.4], solid: true },
  { id: 'snag', name: 'Standing dead', slot: 'tree', on: 'TXPD', always: true, many: 1.3, where: (l) => Math.max(0.5 * l.wood, 0.12 * l.turf), drift: 0, gap: 0, size: [0.7, 1.2], solid: true },
  { id: 'elder', name: 'Elder', slot: 'giant', on: 'TXOP', always: true, many: 0.55, where: (l) => smoothstep(0.35, 0.8, l.wood), drift: 0, gap: 0, size: [0.85, 1.25], solid: true },
  // ---- Knee to head high
  { id: 'fern', name: 'Shield fern', slot: 'shrub', on: 'TOXP', many: 520, where: (l) => under(l) * (0.5 + 0.5 * l.damp), drift: 16, gap: 0.35, size: [0.6, 1.35], press: 'Uncurls a little every morning, and has never yet been seen doing it.' },
  { id: 'bramble', name: 'Ink berry', slot: 'shrub', on: 'TOX', always: true, many: 60, where: (l) => Math.max(edge(l), 0.35 * meadow(l)), drift: 30, gap: 0.5, size: [0.7, 1.2], pick: { item: 'inkberry', lo: 2, hi: 5, act: 'Pick the ink berries' } },
  { id: 'hedge', name: 'Hedge thorn', slot: 'shrub', on: 'TO', many: 0, where: (l) => meadow(l) * (1 - l.high), drift: 0, gap: 0, size: [0.9, 1.15], solid: true },
  { id: 'reed', name: 'Lamp reed', slot: 'shrub', on: 'TOXP', always: true, many: 0, where: (l) => l.bank, drift: 9, gap: 0.3, size: [0.7, 1.3] },
  { id: 'log', name: 'Fallen trunk', slot: 'shrub', on: 'TXP', always: true, many: 9, where: under, drift: 0, gap: 0, size: [0.6, 1.3], lies: true, solid: true },
  { id: 'umbrella', name: 'Umbrella leaf', slot: 'shrub', on: 'TOXP', many: 70, where: (l) => Math.max(l.bank, under(l) * l.damp), drift: 20, gap: 0.5, size: [0.7, 1.5], pick: { item: 'umberroot', lo: 1, hi: 2, act: 'Dig up an umber root' } },
  { id: 'gorse', name: 'Gorse', slot: 'shrub', on: 'TOX', many: 130, where: (l) => meadow(l) * (0.4 + 0.6 * l.high), drift: 40, gap: 0.62, size: [0.6, 1.5] },
  { id: 'heath', name: 'Heath', slot: 'shrub', on: 'TXI', many: 420, where: (l) => Math.max(l.high * (1 - l.rock), 0.25 * meadow(l)) * (1 - l.snow * 0.6), drift: 34, gap: 0.45, size: [0.6, 1.2], pick: { item: 'heathertip', lo: 2, hi: 4, act: 'Strip the heath tips' }, press: 'Grows where nothing else will and is very quiet about it.' },
  { id: 'barrel', name: 'Barrel cactus', slot: 'shrub', on: 'D', always: true, many: 190, where: (l) => Math.max(dry(l), 0.4 * (1 - l.rock)), drift: 42, gap: 0.55, size: [0.35, 1.25], solid: true },
  { id: 'paddle', name: 'Paddle cactus', slot: 'shrub', on: 'D', always: true, many: 130, where: dry, drift: 46, gap: 0.58, size: [0.6, 1.3], solid: true, pick: { item: 'paddlefig', lo: 1, hi: 4, act: 'Twist off the paddle figs' } },
  { id: 'sword', name: 'Sword rosette', slot: 'shrub', on: 'DXO', many: 120, where: (l) => Math.max(dry(l) * 0.8, 0.75 * l.damp * (1 - l.rock * 0.7), l.shore), drift: 36, gap: 0.5, size: [0.5, 1.3] },
  { id: 'scrub', name: 'Wire scrub', slot: 'shrub', on: 'DPI', always: true, many: 190, where: (l) => (1 - l.brook) * (0.35 + 0.65 * l.turf), drift: 55, gap: 0.36, size: [0.5, 1.4] },
  { id: 'rimebush', name: 'Rime bush', slot: 'shrub', on: 'I', always: true, many: 170, where: (l) => 0.3 + 0.7 * l.wood, drift: 40, gap: 0.5, size: [0.5, 1.5] },
  { id: 'fanweed', name: 'Lace fan', slot: 'shrub', on: 'XPO', many: 110, where: (l) => 0.2 * l.turf + 0.8 * under(l), drift: 22, gap: 0.5, size: [0.6, 1.6] },
  { id: 'pitcher', name: 'Patient pitcher', slot: 'shrub', on: 'PX', many: 90, where: (l) => 0.3 * l.turf + 0.7 * l.damp, drift: 18, gap: 0.55, size: [0.6, 1.4], press: 'It only asks for flies. It is prepared to wait for something larger.' },
  // ---- Odd ones: a few to a world
  { id: 'watcher', name: 'Watchful eye', slot: 'odd', on: 'TXDPOI', many: 11, where: (l) => 0.25 + 0.75 * open(l), drift: 60, gap: 0.5, size: [0.8, 1.4], trick: 'watch', press: 'Turned to face the camera, and then the book, and then you.' },
  { id: 'bellstalk', name: 'Bell stalk', slot: 'odd', on: 'TXIO', many: 26, where: (l) => 0.3 + 0.7 * Math.max(l.glade, 1 - l.wood), drift: 44, gap: 0.62, size: [0.75, 1.35], trick: 'chime', press: 'Each has one note. A hillside of them has been known to get through most of a tune.' },
  { id: 'popper', name: 'Spitting pod', slot: 'odd', on: 'PDXT', many: 24, where: (l) => 0.25 + 0.75 * l.turf, drift: 44, gap: 0.58, size: [0.7, 1.3], trick: 'burst', pick: { item: 'featherseed', lo: 2, hi: 5, act: 'Take the seeds, carefully' } },
  { id: 'loftplum', name: 'Lofting plum', slot: 'odd', on: 'TXOPI', many: 5, where: (l) => 0.3 + 0.7 * l.turf, drift: 70, gap: 0.45, size: [0.85, 1.25], trick: 'float', pick: { item: 'loftplum', lo: 1, hi: 2, act: 'Pull down a lofting plum' } },
  { id: 'shyleaf', name: 'Shy leaf', slot: 'odd', on: 'TOXP', many: 170, where: (l) => 0.5 * meadow(l) + 0.5 * under(l), drift: 14, gap: 0.66, size: [0.7, 1.2], trick: 'shy', press: 'Took eleven tries. It kept folding up.' },
  { id: 'footlight', name: 'Footlight', slot: 'odd', on: 'XPTI', many: 210, where: (l) => 0.3 + 0.7 * under(l), drift: 15, gap: 0.64, size: [0.7, 1.3], trick: 'glow', press: 'Still lights up when somebody walks past the shelf.' },
  // ---- Flowers
  { id: 'dayeye', name: 'Day’s eye', slot: 'flower', on: 'TXO', many: 1500, where: meadow, drift: 19, gap: 0.55, size: [0.7, 1.25], press: 'Opens at sunrise. Shuts at sunset. Disapproves of eclipses.' },
  { id: 'nightcup', name: 'Night cup', slot: 'flower', on: 'TXOD', many: 900, where: (l) => 0.6 * meadow(l) + 0.4 * l.glade + 0.12 * dry(l), drift: 23, gap: 0.6, size: [0.7, 1.3], pick: { item: 'moonpetal', lo: 1, hi: 3, act: 'Gather moon petals' }, press: 'Only opens for the dark. Picked by lamplight, which it did not care for.' },
  { id: 'spire', name: 'Spire flower', slot: 'flower', on: 'TXOP', many: 800, where: (l) => Math.max(meadow(l), l.glade), drift: 26, gap: 0.6, size: [0.65, 1.35], press: 'Opens from the bottom up, like somebody coming downstairs backwards.' },
  { id: 'poppy', name: 'Paper poppy', slot: 'flower', on: 'TDX', many: 1100, where: (l) => 0.8 * meadow(l) + 0.3 * l.turf * (1 - l.damp), drift: 31, gap: 0.62, size: [0.7, 1.2], press: 'Four petals, all of them creased, as if packed in a hurry.' },
  { id: 'globe', name: 'Globe thistle', slot: 'flower', on: 'TXPD', many: 420, where: (l) => 0.6 * meadow(l) + 0.3 * l.high, drift: 24, gap: 0.6, size: [0.7, 1.3], press: 'The only flower in the book that fought back.' },
  { id: 'woodstar', name: 'Wood star', slot: 'flower', on: 'TOX', many: 1250, where: (l) => under(l) + 0.3 * l.glade, drift: 17, gap: 0.5, size: [0.7, 1.2], press: 'Comes up before the leaves do, to have the light to itself.' },
  { id: 'frostlily', name: 'Frost lily', slot: 'flower', on: 'I', always: true, many: 520, where: (l) => 0.35 + 0.65 * l.glade, drift: 30, gap: 0.55, size: [0.6, 1.5], pick: { item: 'frostnectar', lo: 1, hi: 2, act: 'Tip out the frost nectar' }, press: 'Opens only at night. It is ice all the way down and would like to be kept that way.' },
  { id: 'sulphurbell', name: 'Brimstone bell', slot: 'flower', on: 'P', always: true, many: 700, where: (l) => 0.3 * l.turf + 0.7 * l.damp, drift: 20, gap: 0.55, size: [0.7, 1.3], press: 'The page it is pressed on has gone brown, and so have the two behind it.' },
  // ---- Good for something
  { id: 'buttoncap', name: 'Button caps', slot: 'herb', on: 'TOXP', always: true, many: 130, where: (l) => under(l) + 0.12 * l.turf, drift: 21, gap: 0.5, size: [0.7, 1.4], pick: { item: 'buttoncap', lo: 2, hi: 4, act: 'Pick the button caps' } },
  { id: 'morel', name: 'Lantern morel', slot: 'herb', on: 'XPI', many: 90, where: (l) => 0.2 + 0.8 * under(l), drift: 25, gap: 0.55, size: [0.7, 1.4], pick: { item: 'lanternmorel', lo: 1, hi: 3, act: 'Pick the lantern morels' } },
  { id: 'silverwort', name: 'Silverwort', slot: 'herb', on: 'TXO', always: true, many: 90, where: (l) => 0.7 * meadow(l) + 0.5 * l.high, drift: 27, gap: 0.55, size: [0.75, 1.25], pick: { item: 'silverwort', lo: 1, hi: 3, act: 'Pick the silverwort' }, press: 'Good for cuts, burns and small holes in androids.' },
  { id: 'firemint', name: 'Fire mint', slot: 'herb', on: 'TXDP', many: 90, where: (l) => Math.max(0.5 * l.bank, 0.5 * open(l), 0.25 * dry(l)), drift: 24, gap: 0.55, size: [0.75, 1.3], pick: { item: 'firemint', lo: 1, hi: 3, act: 'Pick the fire mint' } },
  { id: 'samphire', name: 'Samphire', slot: 'herb', on: 'TOXP', always: true, many: 500, where: (l) => l.shore, drift: 15, gap: 0.45, size: [0.7, 1.3], pick: { item: 'samphire', lo: 2, hi: 4, act: 'Cut the samphire' } },
  { id: 'livingstone', name: 'Living stones', slot: 'herb', on: 'D', always: true, many: 130, where: dry, drift: 25, gap: 0.5, size: [0.7, 1.4], pick: { item: 'stonebud', lo: 1, hi: 2, act: 'Take a stone bud' }, press: 'Looks like a pebble, and presses like one.' },
  // ---- What lies about
  { id: 'moss', name: 'Moss', slot: 'floor', on: 'TOXPI', always: true, many: 700, where: (l) => saturate(0.8 * l.wood + 0.9 * l.bank + 0.5 * l.high + 0.25 * l.rock), drift: 8, gap: 0.45, size: [0.6, 1.7], lies: true },
  { id: 'litter', name: 'Leaf litter', slot: 'floor', on: 'TXPO', always: true, many: 3600, where: under, drift: 7, gap: 0.3, size: [0.7, 1.5], lies: true },
  { id: 'clover', name: 'Clover', slot: 'floor', on: 'TXO', always: true, many: 1300, where: (l) => meadow(l) + 0.3 * l.glade, drift: 9, gap: 0.5, size: [0.7, 1.4], lies: true },
  { id: 'creeper', name: 'Running ivy', slot: 'floor', on: 'TOXP', always: true, many: 260, where: (l) => Math.max(under(l), 0.5 * l.rock), drift: 15, gap: 0.55, size: [0.7, 1.5], lies: true },
  { id: 'straw', name: 'Straw grass', slot: 'floor', on: 'DPTIX', always: true, many: 1500, where: (l) => (1 - l.brook) * Math.max(0.25, l.turf) * (1 - l.wood * 0.6) * (1 - l.snow * 0.5), drift: 20, gap: 0.42, size: [0.6, 1.4] },
  { id: 'cushion', name: 'Cushion plant', slot: 'floor', on: 'TXI', always: true, many: 420, where: (l) => l.high * (1 - 0.5 * l.snow) + 0.15 * l.rock, drift: 12, gap: 0.45, size: [0.6, 1.5], lies: true },
  { id: 'lichen', name: 'Map lichen', slot: 'floor', on: 'IDXP', always: true, many: 300, where: (l) => 0.35 + 0.65 * l.rock, drift: 13, gap: 0.5, size: [0.6, 1.6], lies: true },
  { id: 'blister', name: 'Blister moss', slot: 'floor', on: 'P', always: true, many: 420, where: (l) => 0.3 + 0.7 * l.damp, drift: 11, gap: 0.5, size: [0.6, 1.8], lies: true },
  { id: 'hoar', name: 'Hoar needles', slot: 'floor', on: 'I', always: true, many: 2400, where: (l) => 0.3 + 0.7 * l.snow * (1 - l.rock), drift: 11, gap: 0.42, size: [0.6, 1.8], lies: true },
  { id: 'pebble', name: 'Pebbles', slot: 'floor', on: 'TOXDIPB', always: true, many: 800, where: (l) => saturate(0.3 + 0.7 * (1 - l.turf) + 2 * l.brook + l.bank + 0.5 * l.shore), drift: 9, gap: 0.36, size: [0.5, 1.9], lies: true },
  // Where nothing grows there are still stones, fallen where they fell.
  { id: 'boulders', name: 'Boulders', slot: 'shrub', on: 'B', always: true, many: 110, where: (l) => 0.75 + 0.25 * l.rock, drift: 52, gap: 0.6, size: [0.45, 2.1], lies: true },
  { id: 'spall', name: 'Broken stone', slot: 'floor', on: 'B', always: true, many: 1300, where: () => 1, drift: 19, gap: 0.5, size: [0.6, 2], lies: true },
  { id: 'twigs', name: 'Twigs', slot: 'floor', on: 'TXPOD', always: true, many: 330, where: (l) => under(l) + 0.15 * l.turf + 0.4 * l.shore, drift: 12, gap: 0.3, size: [0.7, 1.5], lies: true },
];
export const KIND = Object.fromEntries(KINDS.map((k) => [k.id, k])) as Record<string, PlantKind>;

// ---- What a world is dealt

export interface Tones { leaf: Rgb; alt: Rgb; bark: Rgb; grass: Rgb; dry: Rgb; moss: Rgb; stone: Rgb; /** One to each flower, in the order they were dealt. */ petals: Rgb[]; fruit: Rgb; /** How much things here shine by themselves. */ glow: number }
export interface Hand { kinds: readonly PlantKind[]; trees: readonly PlantKind[]; tones: Tones; has(id: string): boolean }
const COUNT: Record<Slot, number> = { tree: 2, giant: 1, shrub: 4, odd: 2, flower: 3, herb: 2, floor: 0 };
const PETALS: readonly Rgb[] = [[0.82, 0.62, 0.1], [0.72, 0.16, 0.2], [0.34, 0.24, 0.72], [0.8, 0.78, 0.7], [0.82, 0.3, 0.07], [0.7, 0.28, 0.5], [0.16, 0.34, 0.72], [0.56, 0.1, 0.34]];
const hands = new WeakMap<PlanetDef, Hand>();
/** What grows on a world. The same every time, for everybody. */
export function dealt(d: PlanetDef): Hand {
  let h = hands.get(d); if (h) return h;
  const w = WORLD[d.type], r = new Rng(hash32(d.seed, 0xf107a)), out: PlantKind[] = [];
  if (w && (d.atmosphere || w === 'B')) for (const slot of Object.keys(COUNT) as Slot[]) {
    const all = KINDS.filter((k) => k.slot === slot && k.on.includes(w)), some = all.filter((k) => !k.always); out.push(...all.filter((k) => k.always));
    for (let n = COUNT[slot]; n > 0 && some.length; n--) out.push(...some.splice(Math.floor(r.next() * some.length), 1));
  }
  // No wood without something to push through.
  if (w && 'TOXP'.includes(w) && out.length && !out.some((k) => k.id === 'fern' || k.id === 'fanweed' || k.id === 'pitcher')) out.push(KINDS.find((k) => k.id === 'fern')!);
  // Two odd ones, and one more for the strangest places.
  if (w === 'X') { const some = KINDS.filter((k) => k.slot === 'odd' && !out.includes(k)); out.push(r.pick(some)); }
  const f = d.flora, p = d.palette, hue = r.next(), by = [...PETALS].sort(() => r.next() - 0.5), ice = w === 'I';
  const leaf: Rgb = f?.leaf ?? (ice ? hex('#6f8f97') : hex('#6d7a45')), alt: Rgb = f?.leafAlt ?? (ice ? hex('#a9c8d6') : hex('#97935a')), stone = mixRgb(p.rock, p.low, w === 'B' ? 0.65 : 0.3);
  const tones: Tones = {
    leaf, alt, bark: f?.bark ?? hex('#5a4a3a'), grass: p.grass, dry: mixRgb(w === 'X' ? mixRgb(p.low, p.sand, 0.5) : hex('#a89058'), p.lowAlt, 0.3), moss: w === 'X' ? mixRgb(alt, p.grass, 0.5) : ice ? hex('#4d5f4a') : w === 'P' ? hex('#8d8a1e') : mixRgb(hex('#5c7a1e'), p.grass, 0.35), stone,
    petals: w === 'X' ? [hsl(hue, 0.75, 0.6), hsl((hue + 0.33) % 1, 0.7, 0.6), hsl((hue + 0.6) % 1, 0.8, 0.65), hsl((hue + 0.8) % 1, 0.6, 0.7)] : ice ? [[0.5, 0.72, 0.95], [0.72, 0.6, 0.95], [0.85, 0.9, 1], [0.35, 0.8, 0.85]] : by,
    fruit: w === 'X' ? hsl((hue + 0.5) % 1, 0.85, 0.5) : r.pick([[0.5, 0.05, 0.12], [0.1, 0.06, 0.3], [0.6, 0.2, 0.03], [0.42, 0.03, 0.26]] as Rgb[]), glow: f?.glow ?? (ice ? 0.25 : 0),
  };
  const set = new Set(out.map((k) => k.id)); h = { kinds: out, trees: out.filter((k) => k.slot === 'tree' && k.id !== 'snag'), tones, has: (id) => set.has(id) }; hands.set(d, h); return h;
}

// ---- What can be gathered, for whoever cooks, mixes or trades with it

/** What eating one does, 0 to 1 of a full bar each, and seconds. */
export interface Eaten { hull?: number; shield?: number; fuel?: number; float?: number; say: string }
export interface Gathered { /** The item, in items.ts. */ id: string; name: string; sort: 'fruit' | 'herb' | 'mushroom' | 'root' | 'seed' | 'petal' | 'nectar' | 'green'; /** What it tastes of. */ taste: string; /** Nice by itself, or wants cooking first. */ raw: boolean; eat: Eaten | null; /** Worlds it grows on. */ from: readonly PlanetType[] }
const WHERE: Record<W, PlanetType> = { T: 'terran', O: 'ocean', X: 'exotic', D: 'desert', I: 'ice', P: 'toxic', B: 'barren' };
const g = (id: string, name: string, sort: Gathered['sort'], taste: string, raw: boolean, eat: Eaten | null): Gathered => ({ id, name, sort, taste, raw, eat, from: [...new Set(KINDS.filter((k) => k.pick?.item === id).flatMap((k) => [...k.on].map((q) => WHERE[q as W])))] });
export const GATHERED: readonly Gathered[] = [
  g('inkberry', 'Ink berries', 'fruit', 'sharp and dark, like jam that has read a book', true, { hull: 0.06, say: 'Your fingers will be blue until Thursday.' }),
  g('paleapple', 'Pale apple', 'fruit', 'sour, then sweet, then a faint fizz of sulphur', false, { fuel: 0.5, say: 'Sour enough to strip paint. Better cooked.' }),
  g('paddlefig', 'Paddle fig', 'fruit', 'melon and honey, with grit', true, { shield: 0.25, say: 'Cool all the way through, even out here.' }),
  g('loftplum', 'Lofting plum', 'fruit', 'almost nothing at all, going up', true, { float: 60, say: 'You weigh next to nothing for a minute. Hold Space to rise.' }),
  g('buttoncap', 'Button caps', 'mushroom', 'butter, earth and rain', false, { hull: 0.04, say: 'Fine raw. Much better with something hot under them.' }),
  g('lanternmorel', 'Lantern morel', 'mushroom', 'smoke and walnuts, with a glow at the back of the throat', false, { shield: 0.15, hull: 0.04, say: 'It goes on glowing for some time.' }),
  g('silverwort', 'Silverwort', 'herb', 'clean and bitter, like a cold spoon', true, { hull: 0.15, say: 'The edges of things close up.' }),
  g('firemint', 'Fire mint', 'herb', 'mint first, then pepper, then regret', true, { fuel: 1, say: 'Your jetpack clears its throat.' }),
  g('heathertip', 'Heath tips', 'herb', 'hay, honey and peat; makes good tea', true, { shield: 0.06, say: 'Like tea, without the tea.' }),
  g('samphire', 'Samphire', 'green', 'the sea, with a snap to it', true, { hull: 0.04, say: 'Salt, and a crunch.' }),
  g('umberroot', 'Umber root', 'root', 'chestnut and ginger once it is cooked, and a fence post until then', false, null),
  g('stonebud', 'Stone bud', 'green', 'cucumber, in a desert', true, { shield: 0.35, say: 'Mostly water. That is the whole idea of it.' }),
  g('featherseed', 'Feather seed', 'seed', 'toasted, like sesame', false, null),
  g('moonpetal', 'Moon petals', 'petal', 'roses and cold air', true, { shield: 0.05, say: 'It seems a waste, but there it is.' }),
  g('frostnectar', 'Frost nectar', 'nectar', 'vanilla and snow', true, { shield: 0.5, say: 'Your shield rings like a glass.' }),
];
export const EAT = Object.fromEntries(GATHERED.filter((q) => q.eat).map((q) => [q.id, q.eat!])) as Record<string, Eaten>;
/** Everything there is a page for in the book of pressed flowers. */
export const PRESSED = KINDS.filter((k) => k.press);

import type { Rng } from '../core/rng';
import { GOODS, verbOf } from './goods';
import type { ArmId } from './smallarms';

/** Everything small enough to carry on foot: what it is, what it is worth, and where it turns up. Cargo by the ton is in trade.ts. */

export type ItemKind = 'ore' | 'salvage' | 'relic' | 'living' | 'data' | 'supply' | /** Bought in a shop: goods.ts. */ 'ware';
export interface Item { id: string; /** What one does with it, if anything, as on a button. */ use?: string; name: string; kind: ItemKind; /** Credits each, over a counter. */ worth: number; note: string; /** For whoever draws it lying about, linear rgb. */ tint: readonly [number, number, number]; /** How much it glows. */ glow?: number }

const it = (id: string, name: string, kind: ItemKind, worth: number, tint: readonly [number, number, number], note: string, glow = 0): Item => ({ id, name, kind, worth, tint, note, glow });
export const ITEMS: readonly Item[] = [
  it('iron', 'Iron', 'ore', 9, [0.3, 0.12, 0.07], 'Everything is made of it, eventually.'),
  it('copper', 'Copper', 'ore', 16, [0.5, 0.19, 0.08], 'Green on the outside, honest within.'),
  it('silicate', 'Silicate', 'ore', 7, [0.42, 0.4, 0.36], 'Sand with ambitions.'),
  it('frost', 'Deep ice', 'ore', 12, [0.55, 0.72, 0.82], 'Older than most religions. Goes well with a drink.'),
  it('sulphur', 'Sulphur', 'ore', 14, [0.62, 0.5, 0.06], 'You will smell it before the scanner does.'),
  it('titanium', 'Titanium', 'ore', 34, [0.42, 0.44, 0.48], 'Light, strong and expensive to lose.'),
  it('cobalt', 'Cobalt', 'ore', 46, [0.05, 0.13, 0.5], 'The blue is real.'),
  it('gold', 'Gold', 'ore', 110, [0.72, 0.42, 0.08], 'Nobody has ever explained why.'),
  it('uranium', 'Uranium', 'ore', 88, [0.2, 0.42, 0.1], 'Ticks when you walk.', 0.25),
  it('lumen', 'Lumen crystal', 'ore', 150, [0.16, 0.6, 0.85], 'Has kept the light of one afternoon for a very long time.', 0.9),
  it('voidglass', 'Void glass', 'ore', 260, [0.18, 0.06, 0.34], 'Looks back at you, slightly late.', 0.5),
  it('stormglass', 'Lightning glass', 'ore', 75, [0.5, 0.62, 0.7], 'Sand, until something very sudden happened to it.', 0.15),
  it('skyiron', 'Sky iron', 'ore', 140, [0.2, 0.19, 0.2], 'It came a long way and then stopped all at once.'),
  it('scrapmetal', 'Scrap', 'salvage', 11, [0.24, 0.22, 0.2], 'It was part of something that was sure of itself.'),
  it('wiring', 'Wiring', 'salvage', 19, [0.42, 0.16, 0.05], 'Untangling it is somebody else’s job.'),
  it('circuit', 'Circuit board', 'salvage', 38, [0.05, 0.26, 0.14], 'Still believes it is Tuesday.'),
  it('powercell', 'Power cell', 'salvage', 58, [0.12, 0.42, 0.6], 'Half full. A good sign in most things.', 0.5),
  it('coil', 'Drive coil', 'salvage', 120, [0.45, 0.3, 0.12], 'From an engine that is no longer in a hurry.'),
  it('shard', 'Old shard', 'relic', 70, [0.12, 0.3, 0.3], 'Part of a sentence.', 0.3),
  it('idol', 'Small idol', 'relic', 190, [0.36, 0.26, 0.12], 'Somebody kept this by the bed.'),
  it('mask', 'Surveyor’s mask', 'relic', 420, [0.5, 0.42, 0.2], 'The eyeholes are not where you would put them.'),
  it('keystone', 'Keystone', 'relic', 340, [0.1, 0.42, 0.46], 'Opens something. Hums near it.', 0.7),
  it('songbox', 'Song box', 'relic', 760, [0.4, 0.2, 0.5], 'Seventy thousand years old and still a little flat.', 0.4),
  it('fibre', 'Plant fibre', 'living', 5, [0.22, 0.3, 0.1], 'Rope, given time.'),
  it('berry', 'Lamp berries', 'living', 14, [0.6, 0.14, 0.2], 'They glow until eaten, and for a while afterwards.', 0.35),
  it('resin', 'Amber resin', 'living', 32, [0.55, 0.27, 0.05], 'Sticky, warm and slightly alive.'),
  it('inkberry', 'Ink berries', 'living', 11, [0.1, 0.05, 0.32], 'Picked by the pot. Will write, at a pinch.'),
  it('paleapple', 'Pale apple', 'living', 24, [0.66, 0.5, 0.3], 'From an orchard nobody planted.'),
  it('paddlefig', 'Paddle fig', 'living', 22, [0.55, 0.1, 0.16], 'Mind the prickles. There are more of them than you think.'),
  it('loftplum', 'Lofting plum', 'living', 90, [0.5, 0.42, 0.75], 'Eat one and you float for a minute. Keep the jar shut.', 0.25),
  it('buttoncap', 'Button caps', 'living', 10, [0.6, 0.5, 0.36], 'The safe sort. These really are the safe sort.'),
  it('lanternmorel', 'Lantern morel', 'living', 46, [0.7, 0.45, 0.14], 'Cooks by its own light.', 0.4),
  it('silverwort', 'Silverwort', 'living', 28, [0.5, 0.58, 0.56], 'Closes cuts and small holes.'),
  it('firemint', 'Fire mint', 'living', 26, [0.5, 0.14, 0.06], 'One leaf is plenty. Two is a dare.'),
  it('heathertip', 'Heath tips', 'living', 8, [0.42, 0.2, 0.4], 'Tea, if you have the water and the patience.'),
  it('samphire', 'Samphire', 'living', 9, [0.16, 0.38, 0.14], 'Salted already, which saves a step.'),
  it('umberroot', 'Umber root', 'living', 19, [0.36, 0.19, 0.08], 'Wants an hour in a pot, and deserves it.'),
  it('stonebud', 'Stone bud', 'living', 31, [0.4, 0.42, 0.3], 'A pebble with a drink inside.'),
  it('featherseed', 'Feather seed', 'living', 16, [0.6, 0.55, 0.42], 'Good for planting, for pressing, and for getting everywhere.'),
  it('moonpetal', 'Moon petals', 'living', 34, [0.6, 0.62, 0.78], 'Keep them in the dark or they sulk.', 0.15),
  it('frostnectar', 'Frost nectar', 'living', 58, [0.5, 0.72, 0.85], 'Keeps for years. Nobody has managed to make it last that long.', 0.2),
  it('egg', 'Empty egg', 'living', 48, [0.5, 0.46, 0.36], 'Whatever was in it has left. Probably.'),
  it('chitin', 'Chitin plate', 'living', 44, [0.16, 0.1, 0.08], 'Its last owner put up an argument.'),
  it('gland', 'Venom gland', 'living', 95, [0.3, 0.5, 0.08], 'Do not squeeze.', 0.3),
  it('pearl', 'Pearl', 'living', 85, [0.72, 0.68, 0.66], 'The best thing anybody ever did about an itch.'),
  it('sponge', 'Sponge', 'living', 12, [0.62, 0.36, 0.08], 'An animal. It has never let that worry it.'),
  it('seagrape', 'Sea grapes', 'living', 9, [0.14, 0.4, 0.12], 'They pop. That is most of the appeal.'),
  it('fish', 'Fish', 'living', 12, [0.4, 0.46, 0.5], 'Fresh this morning. Ask again tomorrow.'),
  it('finefish', 'Prize fish', 'living', 74, [0.5, 0.36, 0.14], 'Longer in the telling.'),
  it('log', 'Data log', 'data', 40, [0.1, 0.3, 0.42], 'Somebody’s last entry. They misspelt it.', 0.4),
  it('chart', 'Survey chart', 'data', 130, [0.3, 0.34, 0.4], 'Marks a place. Does not say why.', 0.3),
  it('patch', 'Repair patch', 'supply', 45, [0.55, 0.5, 0.44], 'Goes over the hole. Mends the android under it.'),
  it('charge', 'Shield charge', 'supply', 60, [0.12, 0.4, 0.75], 'One good shield, in a tin.', 0.6),
  it('fuelcan', 'Jet fuel', 'supply', 30, [0.55, 0.2, 0.04], 'Fills the jetpack. Do not drink.'),
  it('saddle', 'Saddle', 'supply', 160, [0.26, 0.12, 0.05], 'Fits anything with a back, after some discussion.'),
  it('panniers', 'Saddlebags', 'supply', 90, [0.24, 0.2, 0.12], 'Room for lunch, and for whatever it digs up.'),
  it('beastlamp', 'Saddle lamp', 'supply', 110, [0.7, 0.42, 0.14], 'So that others can see you coming, and it can see where.', 0.5),
  it('blanket', 'Saddle blanket', 'supply', 60, [0.42, 0.1, 0.06], 'Woven by an android. Very even.'),
  it('bomb', 'Blasting charge', 'supply', 90, [0.6, 0.12, 0.04], 'For rock. Mostly for rock.', 0.2),
  // A counter gives about half of what a shop asked. Whatever turns into something else when it is bought never gets as far as the pack.
  ...GOODS.filter((g) => !('item' in g.does) && !('arm' in g.does)).map((g): Item => ({ id: g.id, name: g.name, kind: 'ware', worth: Math.max(1, Math.round(g.price * 0.45)), tint: g.tint, note: g.note, glow: g.glow ?? 0, use: verbOf(g.does) ?? undefined })),
];
export const ITEM = Object.fromEntries(ITEMS.map((i) => [i.id, i])) as Record<string, Item>;

// ---- What turns up where

/** `tier` 1 to 3 is how far out of the way somewhere is, and how much it is worth the trouble. */
export type Table = 'crate' | 'locker' | 'body' | 'relic' | 'hoard' | 'nest' | 'wreck' | 'desk';
type Row = readonly [id: string, weight: number, lo: number, hi: number, /** Not before this tier. */ from?: number];
const TABLES: Record<Table, { rolls: number; credits: readonly [number, number]; arm: number; rows: readonly Row[] }> = {
  crate: { rolls: 2, credits: [0, 0], arm: 0, rows: [['scrapmetal', 5, 2, 6], ['wiring', 4, 1, 4], ['circuit', 3, 1, 3], ['powercell', 2, 1, 2], ['patch', 3, 1, 2], ['charge', 2, 1, 1], ['fuelcan', 2, 1, 2], ['bomb', 1.5, 1, 2], ['titanium', 1.5, 2, 5], ['coil', 1, 1, 1, 2]] },
  locker: { rolls: 2, credits: [20, 160], arm: 0.1, rows: [['patch', 4, 1, 3], ['charge', 3, 1, 2], ['bomb', 2, 1, 3], ['log', 2, 1, 1], ['circuit', 2, 1, 2], ['powercell', 2, 1, 2], ['chart', 0.8, 1, 1, 2]] },
  body: { rolls: 1, credits: [10, 90], arm: 0, rows: [['patch', 4, 1, 1], ['charge', 2, 1, 1], ['log', 1, 1, 1], ['bomb', 1.5, 1, 1], ['scrapmetal', 2, 1, 3], ['chart', 0.4, 1, 1, 2]] },
  relic: { rolls: 2, credits: [0, 0], arm: 0.05, rows: [['shard', 6, 1, 4], ['idol', 3, 1, 1], ['lumen', 2, 1, 3], ['keystone', 1, 1, 1], ['mask', 1.4, 1, 1, 2], ['songbox', 0.8, 1, 1, 3], ['voidglass', 1, 1, 2, 2]] },
  hoard: { rolls: 4, credits: [250, 900], arm: 0.55, rows: [['gold', 3, 2, 6], ['lumen', 3, 2, 5], ['idol', 2, 1, 2], ['mask', 1.5, 1, 1], ['coil', 2, 1, 3], ['voidglass', 2, 1, 3, 2], ['songbox', 1, 1, 1, 2], ['chart', 1.5, 1, 1]] },
  nest: { rolls: 2, credits: [0, 0], arm: 0, rows: [['egg', 5, 1, 3], ['chitin', 4, 1, 3], ['gland', 2, 1, 1], ['resin', 3, 1, 4], ['lumen', 1, 1, 2, 2]] },
  wreck: { rolls: 3, credits: [0, 120], arm: 0.12, rows: [['scrapmetal', 4, 3, 8], ['wiring', 4, 2, 6], ['circuit', 3, 1, 4], ['powercell', 3, 1, 3], ['coil', 2, 1, 2], ['log', 2, 1, 1], ['patch', 2, 1, 2], ['titanium', 2, 2, 6]] },
  desk: { rolls: 1, credits: [0, 60], arm: 0, rows: [['log', 5, 1, 1], ['chart', 1.5, 1, 1], ['circuit', 2, 1, 1], ['idol', 0.5, 1, 1]] },
};
export interface Loot { items: { id: string; n: number }[]; credits: number; /** One of the hand weapons, by name. */ arm: ArmId | null }
const ARMS: readonly (readonly ArmId[])[] = [[], ['carbine', 'scatter'], ['carbine', 'scatter', 'arc', 'disc', 'frost', 'flamer'], ['gatling', 'rail', 'disc', 'arc', 'breacher', 'flamer', 'frost', 'lift']];

/** The same seed always gives the same things. */
export function rollLoot(rng: Rng, table: Table, tier: 1 | 2 | 3 = 1): Loot {
  const T = TABLES[table], rows = T.rows.filter((r) => (r[4] ?? 1) <= tier), sum = rows.reduce((n, r) => n + r[1], 0), got = new Map<string, number>();
  for (let i = 0; i < T.rolls + (tier - 1); i++) {
    let k = rng.next() * sum;
    const row = rows.find((r) => (k -= r[1]) < 0) ?? rows[0]!;
    got.set(row[0], (got.get(row[0]) ?? 0) + rng.int(row[2], row[3]));
  }
  return { items: [...got].map(([id, n]) => ({ id, n })), credits: Math.round(rng.range(T.credits[0], T.credits[1]) * tier), arm: rng.next() < T.arm ? rng.pick(ARMS[tier]!) : null };
}

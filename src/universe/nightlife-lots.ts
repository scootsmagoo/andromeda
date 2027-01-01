import { Rng, hash32 } from '../core/rng';
import { ITEM } from './items';

/** What goes under the hammer. Nothing here knows about rooms. */
export const LOOKS = 5;
/** `fake`: 0 real, 1 shows at the back, 2 shows in the hand. `most`: what each of the other three will go to. */
export interface Lot { id: string; fake: 0 | 1 | 2; n: number; most: [number, number, number]; pace: number; puff: string }
const IDS = ['idol', 'mask', 'keystone', 'songbox', 'pearl', 'chart', 'shard', 'voidglass'];
const PUFF = ['“From the cellar of a gentleman who did not know he had a cellar.”', '“Believed to be the only one, apart from the others.”', '“In the same family for nine generations, all of whom are glad to see it go.”', '“Found in a wall. The wall is lot nine, next season.”', '“Ceremonial. The ceremony is not known, and nobody has offered to guess.”', '“Of great age, and some charm.”'];
/** Five a season, two of them wrong. The two who collect go by the catalogue, more or less; the one who deals goes by the thing itself, and never near what it is worth. */
export function lotsOf(seed: number, season: number): Lot[] {
  const r = new Rng(hash32(seed, season, 0x107)), ids = [...IDS]; for (let i = ids.length - 1; i > 0; i--) { const j = r.int(0, i); [ids[i], ids[j]] = [ids[j]!, ids[i]!]; } const a = r.int(0, 4), b = (a + r.int(1, 4)) % 5, puff = r.int(0, 5);
  return ids.slice(0, 5).map((id, i) => { const w = ITEM[id]!.worth, fake = (i === a || i === b ? r.int(1, 2) : 0) as Lot['fake']; return { id, fake, n: r.int(0, 8), most: [w * r.range(0.35, 0.95), w * r.range(0.3, 1.1), fake ? 0 : w * r.range(0.6, 0.85)].map(Math.round) as Lot['most'], pace: r.next(), puff: PUFF[(puff + i) % 6]! }; });
}
/** Knowing what a thing is worth is the game: most for a real one bought cheap, something for leaving a wrong one alone. */
export const pointsFor = (l: Lot, worth: number, price: number, mine: boolean) => (mine ? (l.fake ? 0 : Math.max(2, Math.round(8 + 24 * (1 - price / worth)))) : l.fake ? 6 : 1);

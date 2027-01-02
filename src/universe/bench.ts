import { rated } from './pressure';
import { ITEM } from './items';

/**
 * What can be made out of what is in the pack, with no more than two hands and a cutter for a torch: things that get used up, and
 * things that go into the suit and stay there. Numbers only, and what they do to an `Outfit`; the page is in ui/packpage.ts.
 */

// ---- The suit

export type SuitId = 'cutter' | 'reach' | 'cooling' | 'jet' | 'scan' | 'shield' | 'depth';
/** How many times each part has been improved. In the save. */
export type Suit = Record<SuitId, number>;
export const bareSuit = (): Suit => ({ cutter: 0, reach: 0, cooling: 0, jet: 0, scan: 0, shield: 0, depth: 0 });
type Needs = Readonly<Record<string, number>>;
export interface SuitPart { id: SuitId; name: string; note: string; /** What a level does, in a few words. */ gives(level: number): string; levels: readonly Needs[] }
/** What each part is good for, by level. */
export const cutSpeed = (s: Suit) => [1, 1.35, 1.8, 2.4][s.cutter] ?? 1;
export const cutReach = (s: Suit) => [14, 18, 23][s.reach] ?? 14;
export const cutCool = (s: Suit) => [1, 1.4, 2][s.cooling] ?? 1;
export const jetTank = (s: Suit) => [1, 1.4, 1.9][s.jet] ?? 1;
export const scanReach = (s: Suit) => [1, 1.6, 2.4][s.scan] ?? 1;
export const shieldRoom = (s: Suit) => [0, 25, 60][s.shield] ?? 0;
/** Metres of water it will stand. */
export const suitDepth = (s: Suit) => rated(s.depth ?? 0);
const of = (o: Partial<Suit>): Suit => ({ ...bareSuit(), ...o }), pc = (x: number) => `${Math.round((x - 1) * 100)}%`;
export const SUIT: readonly SuitPart[] = [
  { id: 'cutter', name: 'Cutter lens', note: 'Ground by hand. The beam changes colour, so everybody can tell.', gives: (l) => `Cuts ${pc(cutSpeed(of({ cutter: l })))} faster`, levels: [{ copper: 8, silicate: 10 }, { titanium: 10, cobalt: 6, circuit: 2 }, { lumen: 6, voidglass: 2, coil: 1 }] },
  { id: 'reach', name: 'Longer beam', note: 'For rocks you would rather not stand under.', gives: (l) => `Cuts from ${cutReach(of({ reach: l }))} m`, levels: [{ silicate: 14, copper: 6, wiring: 2 }, { lumen: 3, cobalt: 6, powercell: 1 }] },
  { id: 'cooling', name: 'Cutter cooling', note: 'A coat of something cold, and somewhere for the heat to go.', gives: (l) => `Runs ${pc(cutCool(of({ cooling: l })))} longer before it is too hot`, levels: [{ copper: 10, iron: 10 }, { titanium: 8, powercell: 2, gold: 2 }] },
  { id: 'jet', name: 'Jetpack tank', note: 'The same jetpack, with more in it.', gives: (l) => `Flies ${pc(jetTank(of({ jet: l })))} longer`, levels: [{ titanium: 8, scrapmetal: 6, fuelcan: 1 }, { titanium: 16, cobalt: 8, coil: 1 }] },
  { id: 'scan', name: 'Scanner dish', note: 'Hears rocks thinking from further off.', gives: (l) => `Scans ${pc(scanReach(of({ scan: l })))} further on foot`, levels: [{ copper: 8, wiring: 3, silicate: 6 }, { gold: 4, circuit: 4, lumen: 2 }] },
  { id: 'shield', name: 'Shield plates', note: 'Two more plates in the coat, where a lunch would go.', gives: (l) => `${shieldRoom(of({ shield: l }))} more shield`, levels: [{ titanium: 8, uranium: 2, circuit: 1 }, { cobalt: 10, uranium: 5, powercell: 3 }] },
  { id: 'depth', name: 'Pressure plates', note: 'For androids who hear a nice sound from the bottom of something.', gives: (l) => `Good to ${suitDepth(of({ depth: l }))} m down`, levels: [{ iron: 10, titanium: 4 }, { titanium: 12, pearl: 2, cobalt: 4 }, { cobalt: 12, pearl: 5, voidglass: 1 }] },
];
export const suitPart = (id: SuitId) => SUIT.find((p) => p.id === id)!;

// ---- Things that get used up

/** What making one puts where. */
export type Makes = { item: string; n: number } | { ship: 'missiles' | 'hull' } | { rounds: true };
export interface Recipe { id: string; name: string; note: string; needs: Needs; makes: Makes; /** Whose picture it goes under. */ pic: string }
export const RECIPES: readonly Recipe[] = [
  { id: 'patch', name: 'Repair patch', note: 'Mends half an android.', needs: { scrapmetal: 2, copper: 2 }, makes: { item: 'patch', n: 1 }, pic: 'patch' },
  { id: 'charge', name: 'Shield charge', note: 'One full shield, for later.', needs: { silicate: 4, copper: 3 }, makes: { item: 'charge', n: 1 }, pic: 'charge' },
  { id: 'bomb', name: 'Blasting charges', note: 'Two of them. For rock.', needs: { iron: 4, sulphur: 3 }, makes: { item: 'bomb', n: 2 }, pic: 'bomb' },
  { id: 'bomb2', name: 'Blasting charge', note: 'For worlds without sulphur. Do not ask about the uranium.', needs: { iron: 5, uranium: 1 }, makes: { item: 'bomb', n: 1 }, pic: 'bomb' },
  { id: 'fuelcan', name: 'Jet fuel', note: 'Ice and patience.', needs: { frost: 4 }, makes: { item: 'fuelcan', n: 1 }, pic: 'fuelcan' },
  { id: 'saddle', name: 'Saddle', note: 'For something that lets you sit on it. Goes on from the Beasts page.', needs: { fibre: 10, chitin: 2, resin: 2 }, makes: { item: 'saddle', n: 1 }, pic: 'saddle' },
  { id: 'panniers', name: 'Saddlebags', note: 'It keeps what it digs up, instead of eating the evidence.', needs: { fibre: 14, resin: 2 }, makes: { item: 'panniers', n: 1 }, pic: 'panniers' },
  { id: 'beastlamp', name: 'Saddle lamp', note: 'Hangs off the front. Swings a bit.', needs: { resin: 3, copper: 3, berry: 4 }, makes: { item: 'beastlamp', n: 1 }, pic: 'beastlamp' },
  { id: 'blanket', name: 'Saddle blanket', note: 'Dye it any of five colours when it goes on.', needs: { fibre: 12, berry: 2 }, makes: { item: 'blanket', n: 1 }, pic: 'blanket' },
  { id: 'rounds', name: 'Hot loads', note: 'The next magazine of every weapon you own holds twice as much.', needs: { iron: 5, copper: 2 }, makes: { rounds: true }, pic: 'scrapmetal' },
  { id: 'missiles', name: 'Two ship missiles', note: 'They go straight to the rack.', needs: { titanium: 3, iron: 6, circuit: 1 }, makes: { ship: 'missiles' }, pic: 'coil' },
  { id: 'hull', name: 'Hull plating', note: 'Mends a third of the ship. It will not match.', needs: { iron: 10, titanium: 2 }, makes: { ship: 'hull' }, pic: 'titanium' },
];
export const MISSILES_MADE = 2, HULL_MADE = 1 / 3;

/** What somebody has about them, as far as the bench can see. */
export interface Outfit { pack: Record<string, number>; suit: Suit }
export const has = (o: Outfit, needs: Needs) => Object.entries(needs).every(([id, n]) => (o.pack[id] ?? 0) >= n);
/** "Needs 3 more titanium and 1 more circuit board", or null if nothing is wanting. */
export function wanting(o: Outfit, needs: Needs): string | null {
  const l = Object.entries(needs).map(([id, n]) => [ITEM[id]!.name.toLowerCase(), n - (o.pack[id] ?? 0)] as const).filter(([, n]) => n > 0).map(([n, k]) => `${k} more ${n}`);
  return l.length ? `Needs ${l.length > 1 ? `${l.slice(0, -1).join(', ')} and ${l.at(-1)}` : l[0]}` : null;
}
/** Takes what is needed, all of it or none. */
export function spend(o: Outfit, needs: Needs): boolean {
  if (!has(o, needs)) return false;
  for (const [id, n] of Object.entries(needs)) if (!(o.pack[id]! -= n)) delete o.pack[id];
  return true;
}
/** What the next level of a part takes, or null when there is no next. */
export const nextOf = (o: Outfit, p: SuitPart): Needs | null => p.levels[o.suit[p.id]] ?? null;
export function improve(o: Outfit, id: SuitId): boolean {
  const n = nextOf(o, suitPart(id));
  if (!n || !spend(o, n)) return false;
  o.suit[id]++;
  return true;
}

import type { Rgb } from '../../core/math';
import type { Rng } from '../../core/rng';
import type { Purpose } from '../character';
import type { Taste } from '../cityforms';
import type { Temper } from '../citylook';
import type { Block } from '../cityvol';
import type { HullStyle } from '../civ';
import type { PeopleId } from '../peoples';
import type { Plan } from '../streetplan';

/** The sixteen wards of the Metropole on Venar Prime, eight blocks by eight each, as they lie on its map. */
export const WARD_GRID = [
  ['garrison', 'oldtown', 'exchange', 'heights'],
  ['launch', 'palace', 'arcades', 'strip'],
  ['motor', 'folk1', 'folk2', 'lowlights'],
  ['stacks', 'folk3', 'voice', 'pleasure'],
] as const;
export type WardId = (typeof WARD_GRID)[number][number];
export const WARD_IDS = WARD_GRID.flat() as WardId[];

/** What stands on a plot, as the city draws it from any distance: boxes and prisms (`o.vols`), inside `o.lot`. As CivicForm.build. */
export type PlotForm = (o: Block, rng: Rng, T: Taste) => void;
/** A block of a ward given over to one thing: on the Places list, on the map, and a `Place` of its own in the street (game/capital/<ward>). */
export interface PlotDef {
  /** Own word, never changed once out: it is in saves. */ id: string; name: string;
  /** What it is, what there is to do and what is in it for the player: plain sentences for the Places list. */ what: string; todo: string; gain: string; risk?: 0 | 1 | 2 | 3;
  /** Where it would like to be in the ward, 0 to 7 each way; the nearest free block is given. `mark` takes the great tower of the Metropole instead. */ at: readonly [number, number] | 'mark';
  /** Takes its block exactly, even where the grid has a giant or a square. */ force?: boolean;
  /** Metres from its middle within which one is there; and from how far off past that its `Place` is made. Usual: 75 and 700. */ radius?: number; reach?: number;
  /** More words people would look for it by, if its name and sentences do not have them: 'casino cards roulette'. */ tags?: string;
  /** Where somebody is set down who travels there by name, patch metres, facing its middle or `door[2], door[3]`: in front of the way in, on open ground. Usual: [0, 85]. */ door?: readonly [number, number] | readonly [number, number, number, number];
  /** Without one an ordinary building of the ward stands there. */ form?: PlotForm; /** What stands about in its yard (streetplan.ts), for small things the street draws: nothing unless it says so. */ fit?: (p: Plan) => void;
}
/** Something to do in a ward that shifts who holds it. Listed by the two stories and the guide, so that there is always something to go and do. */
export interface Deed {
  /** 'ward.word': what `reign.do` and `reign.did` are called with when it has been done. */ key: string; /** Whom it helps: those who want him out, or him. */ side: 'rising' | 'regime';
  /** As a goal, and where and how in one plain sentence. Nothing that gives a twist away. */ name: string; todo: string; plot: string; /** What it does to the ward's grip, for `reign.sway`. */ sway: number;
}
export interface WardDef {
  id: WardId; name: string; /** One sentence for the map and the Places list. */ about: string;
  /** How it looks. What is left out is as the rest of the planet. `green` only says what grows in yards, not where parks are. */
  look: { temper?: Temper; purpose?: Purpose; walls?: Rgb[]; cloth?: Rgb[]; neon?: Rgb[]; green?: number; lively?: number; /** No giant here is built higher than this, metres: for a ward with one thing in it that has to be. */ lid?: number; /** No children in its streets. */ adults?: boolean; /** Whose ways of building its ordinary blocks are mixed from, if not the Dominion's, and how many times the usual height. */ hands?: readonly HullStyle[]; lift?: number };
  /** Peoples with streets of their own here, and where. */ folk?: readonly { people: PeopleId; name: string; at: readonly [number, number]; /** Blocks out from its middle: 1 unless it says so. */ r?: number }[];
  /** How firmly the Paramount has it when the player first lands, 0 to 100. */ grip: number;
  plots: readonly PlotDef[]; deeds?: readonly Deed[];
}

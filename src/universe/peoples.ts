import { hex, type Rgb } from '../core/math';
import type { HullStyle } from './civ';

/**
 * The peoples who live among everybody else: where factions are flags, these are families. Each has bodies, habits, a way of
 * building and a quarter in many a town. Pure data; bodies are drawn by render/kin.ts, houses by enclaveforms.ts, shops by towns/enclaves.ts.
 */
export type PeopleId = 'veshi' | 'korrum' | 'ithiri' | 'tessar' | 'nuumi' | 'thessil' | 'kyth' | 'unowned';
export interface PeopleDef {
  id: PeopleId; name: string; /** One of them, and of theirs. */ one: string; of: string;
  /** What anybody should know, in plain words, for menus. */ about: string;
  /** Where they come from, which is why they are built so. */ home: string;
  /** Body against an ordinary person: height, breadth. */ tall: number; broad: number;
  /** Skin or shell, most usual first; what they are full of; what they like to wear and hang up; what their streets are lit with. */
  skin: readonly Rgb[]; blood: Rgb; cloth: readonly Rgb[]; light: readonly Rgb[]; walls: readonly Rgb[];
  /** What their quarters are called. */ quarters: readonly string[];
  /** How they say good day. */ hello: string;
  /** When their streets are busiest. */ hours: 'day' | 'dusk' | 'night' | 'any';
  /** Where they are most at home, by whose space it is. */ among: Partial<Record<HullStyle, number>>;
}
const h = (...c: string[]) => c.map(hex);
export const PEOPLES: Record<PeopleId, PeopleDef> = {
  veshi: { id: 'veshi', name: 'Veshi', one: 'a Veshi', of: 'Veshi', about: 'River folk with gills and long hands. They build on stilts over water, bring a canal with them wherever they settle, and cook the best fish in the arm.', home: 'A drowned world of reed islands',
    tall: 1.04, broad: 0.86, skin: h('#4f8f86', '#3a6f7e', '#7fa88a'), blood: hex('#1f6f8a'), cloth: h('#d9482f', '#f0c25a', '#1f5f6a', '#f2ead8'), light: h('#ff9a4a', '#ffd48a', '#58e0c8'), walls: h('#7a2a22', '#3d2a22', '#c9b48a', '#2f4f4c'),
    quarters: ['Lowwater', 'The Reedings', 'Stiltside', 'Heron Steps', 'Tidegate'], hello: 'Dry feet to you.', hours: 'dusk', among: { brass: 4, clean: 2, organic: 3, patched: 1, crystal: 1 } },
  korrum: { id: 'korrum', name: 'Korrum', one: 'a Korrum', of: 'Korrum', about: 'Squat, heavy and patient, from a world with twice the pull. They carve their houses rather than build them, keep a fire burning in every square, and forge anything that needs to last.', home: 'A heavy world of basalt and iron',
    tall: 0.78, broad: 1.45, skin: h('#6a625c', '#8a7460', '#4a4a50'), blood: hex('#7a3a10'), cloth: h('#a8421c', '#3a3430', '#c9963a', '#5a6a70'), light: h('#ff6a20', '#ffb04a'), walls: h('#3a3836', '#55504a', '#6e5a48', '#2a2a2c'),
    quarters: ['Hearthdeep', 'The Anvils', 'Underhall', 'Basalt Row', 'Ember Court'], hello: 'Stand firm.', hours: 'any', among: { patched: 4, brass: 3, clean: 1, crystal: 1 } },
  ithiri: { id: 'ithiri', name: 'Ithiri', one: 'an Ithiri', of: 'Ithiri', about: 'Light-boned and crested, from cliffs where nobody walks who can climb. Their quarters go up instead of along: roosts, rope bridges, banners and wind harps.', home: 'A windy world of mile-high cliffs',
    tall: 1.16, broad: 0.74, skin: h('#c98a5a', '#d8c4a0', '#6a5a78'), blood: hex('#a0203a'), cloth: h('#e8b02a', '#2a5fb0', '#d83a4a', '#f2f0e8', '#2f9a7a'), light: h('#ffe0a0', '#8fd4ff'), walls: h('#e6d8bc', '#c9a878', '#a86a4a', '#f0e8d8'),
    quarters: ['The Roosts', 'High Perch', 'Windrow', 'Harpers’ Rise', 'Featherfall'], hello: 'Fair wind.', hours: 'day', among: { brass: 2, clean: 3, organic: 3, crystal: 2 } },
  tessar: { id: 'tessar', name: 'Tessar', one: 'a Tessar', of: 'Tessar', about: 'Scaled, sharp-eyed traders of a hot, dry world. Glazed tile, cool arcades, shade cloth over every street, and a price for everything that is never the first one.', home: 'A desert world with one long river',
    tall: 1.08, broad: 1.02, skin: h('#8a9a4a', '#b8863a', '#5a7a5a'), blood: hex('#2f7a2a'), cloth: h('#1f6fb0', '#e8dcc0', '#c84a1f', '#e0a020'), light: h('#ffc060', '#5ac8ff'), walls: h('#e8d4a8', '#d8b078', '#2f7fa8', '#f4ead0'),
    quarters: ['The Tilings', 'Shade Market', 'Longriver', 'The Arcades', 'Saltgate'], hello: 'Shade and water.', hours: 'day', among: { brass: 4, patched: 2, clean: 1, organic: 1 } },
  nuumi: { id: 'nuumi', name: 'Nuumi', one: 'a Nuumi', of: 'Nuumi', about: 'Small, soft-voiced and enormous-eyed, from the night side of a world that never turns. Their streets are dim and glowing, planted with fungus, and wake up when everybody else goes home.', home: 'The dark half of a locked world',
    tall: 0.84, broad: 0.9, skin: h('#8a8ab0', '#5a5a88', '#b0a8c8'), blood: hex('#5a2fb0'), cloth: h('#2a2a5a', '#6a4aa0', '#1f4a5a', '#c8b8e8'), light: h('#7a6aff', '#3ae0d0', '#d07aff'), walls: h('#2c2a40', '#3d3658', '#24343f', '#504868'),
    quarters: ['Duskhollow', 'The Dim', 'Lanternless', 'Mooncap Lanes', 'Hush Row'], hello: 'Soft night.', hours: 'night', among: { crystal: 4, organic: 2, clean: 2, patched: 1 } },
  thessil: { id: 'thessil', name: 'Thessil', one: 'a Thessil', of: 'Thessil', about: 'Rooted folk who learned to walk. Skin like bark, leaves for hair. They do not build a house, they plant one and wait, and they are very good at waiting.', home: 'A forest that covers a whole world',
    tall: 1.22, broad: 0.92, skin: h('#6a5a3a', '#4f6a3a', '#8a7a58'), blood: hex('#b08a1f'), cloth: h('#5a7a2f', '#c9a04a', '#7a3f2a', '#e0dcc0'), light: h('#c8ff8a', '#ffe6a0'), walls: h('#6a5238', '#8a6f4a', '#5a6a40', '#a89068'),
    quarters: ['Rootwalk', 'The Thicket', 'Old Canopy', 'Mossgate', 'Greenmother'], hello: 'Grow well.', hours: 'day', among: { organic: 6, clean: 1, brass: 1, crystal: 1 } },
  kyth: { id: 'kyth', name: 'Kyth', one: 'a Kyth', of: 'Kyth', about: 'Plated, many-eyed, and never alone if they can help it. A Kyth quarter is one great comb of wax and amber resin, with every door open to the next, humming day and night.', home: 'A golden world of hives',
    tall: 1, broad: 1.1, skin: h('#2f2a24', '#7a4a1a', '#1f3a3a'), blood: hex('#c8b020'), cloth: h('#e0a020', '#2a241c', '#b04a1a'), light: h('#ffb020', '#ffe08a'), walls: h('#c98a2a', '#a8681c', '#e0b860', '#6a4416'),
    quarters: ['The Comb', 'Amberwell', 'Sixways', 'Humming Yard', 'Waxgate'], hello: 'All here?', hours: 'any', among: { patched: 3, organic: 2, brass: 2, crystal: 1 } },
  unowned: { id: 'unowned', name: 'Unowned', one: 'one of the Unowned', of: 'Unowned', about: 'Machines who bought, won or walked away with their freedom, and set up house together. Neat, bright, stacked and standardised, with a workshop on every corner and nobody’s name on anything but their own.', home: 'Every scrapyard there is',
    tall: 1.03, broad: 1.05, skin: h('#b8bcc0', '#d8a030', '#4a6a8a', '#a03a30'), blood: hex('#101014'), cloth: h('#f0f0ee', '#e07020', '#2060a0', '#202428'), light: h('#40e0ff', '#ff9030', '#f4f8ff'), walls: h('#c8ccd0', '#e07a2a', '#3a5a7a', '#8a9098'),
    quarters: ['Freehold', 'Second Shift', 'The Stacks', 'Switchyard', 'Own Accord'], hello: 'Yours truly, and nobody else’s.', hours: 'any', among: { crystal: 3, patched: 4, clean: 2, brass: 1 } },
};
export const PEOPLE_IDS = Object.keys(PEOPLES) as PeopleId[];
/** Bodies go by number in the crowd: 0 to 7 are the usual ones (see crowd.ts), these are the peoples'. Works anywhere a `cast` does. */
export const kinCast = (p: PeopleId) => 16 + PEOPLE_IDS.indexOf(p);
export const kinOf = (cast: number): PeopleId | null => (cast >= 16 && cast < 255 ? PEOPLE_IDS[cast - 16] ?? null : null);

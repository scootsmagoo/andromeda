import { STRANGE_BY, type StrangeId } from '../../universe/strange';
import { WILD_BY, type WildId } from '../../universe/wilds';

/** What each of the nine gives, once it has been put right. Words only; gifts.ts does the work. */
export interface Power {
  id: StrangeId; name: string;
  /** One line for the row and the pages. */ does: string;
  /** Where it works. */ foot: boolean; ship: boolean;
  /** Seconds until it can be used again. */ wait: number;
}
export const USE_KEY = 'Enter', PICK_KEY = 'Backspace';
export const POWERS: readonly Power[] = [
  { id: 'kitchen', name: 'The pinch', does: 'Shrinks the enemies in front of you to the size of mice for 16 seconds.', foot: true, ship: true, wait: 50 },
  { id: 'orchard', name: 'The seed', does: 'Throw it and it grows into a tiny planet that pulls people, loose things and shots into orbit for 12 seconds.', foot: true, ship: false, wait: 60 },
  { id: 'animal', name: 'The whistle', does: 'Calls the Long Animal, which swallows any ship that is attacking you.', foot: false, ship: true, wait: 150 },
  { id: 'house', name: 'The plumb bob', does: 'You fall towards whatever you are looking at and land softly on it.', foot: true, ship: false, wait: 7 },
  { id: 'tuesday', name: 'The pocket watch', does: 'Puts you back as you were eight seconds ago. It works by itself if you would be knocked out or lose your ship.', foot: true, ship: true, wait: 100 },
  { id: 'song', name: 'The tuning fork', does: 'A ring of sound throws people back, stops shots, opens locks and shows people through walls.', foot: true, ship: true, wait: 45 },
  { id: 'sleeper', name: 'The yawn', does: 'Everybody near you sits down and sleeps for 30 seconds, and the police forget you. Loud noises wake them.', foot: true, ship: true, wait: 75 },
  { id: 'mirror', name: 'The reflection', does: 'A second you fights at your side for 30 seconds.', foot: true, ship: true, wait: 90 },
  { id: 'office', name: 'The staff key', does: 'Opens a door to any of the nine lost places, from anywhere, and back.', foot: true, ship: true, wait: 20 },
];
export const POWER = Object.fromEntries(POWERS.map((p) => [p.id, p])) as Record<StrangeId, Power>;
/** Anything that goes in the row: a power from a lost place, or gear for the ship out of wild space. The two never share a name. */
export type ToolId = StrangeId | WildId;
export const isGear = (id: ToolId): id is WildId => id in WILD_BY;
export interface Tool { name: string; does: string; css: string; icon: StrangeId | `wild-${WildId}`; foot: boolean; ship: boolean }
export const tool = (id: ToolId): Tool => (isGear(id) ? { ...WILD_BY[id].gear, css: WILD_BY[id].css, icon: `wild-${id}`, foot: false, ship: true } : { ...POWER[id], css: STRANGE_BY[id].css, icon: id });
/** How the keys are written on the screen. */
export const KEY_NAME = { [USE_KEY]: 'Enter', [PICK_KEY]: 'Backspace' } as const;

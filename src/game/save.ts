import { mendStable } from '../universe/beasts';
import { freshPurse, type Purse } from './dealings';
import { freshLaw } from './law';
import type { Ledger } from '../universe/wreck';
import { freshKin } from '../universe/enclave-life';
import type { Ending } from '../universe/saga';
import type { Quality } from '../render/pipeline';

export interface Discovery { kind: 'world' | 'creature' | 'plant' | 'star' | 'monolith' | 'city' | 'station' | 'site'; name: string; where: string }
export interface Pin { star: string; system: string; key: string; name: string; what: string; world: string }
export interface SaveData {
  v: 1;
  address: string | null;
  planet: number;
  log: Discovery[];
  read: string[];
  places: { name: string; address: string; note: string }[];
  hints: string[];
  /** Places the player wants to come back to, from anywhere. */
  pins: Pin[];
  quality: Quality;
  volume: number;
  look: number;
  invertY: boolean;
  /** On foot: camera over the shoulder instead of through the eyes. */
  third: boolean;
  /** The round map in the corner while in town. */
  minimap: boolean;
  /** Whether anybody bleeds. */
  gore: boolean;
  /** Streaks at speed. Off to begin with for anybody who has asked their computer for less movement. */
  motion: boolean;
  purse: Purse;
  saga: SagaSave;
  /** Buildings the player has flown into, by world: see universe/wreck.ts. */
  wrecks: Ledger;
}
/** How far the story has got, and where its next page is. */
export interface SagaSave {
  /** Index into CHAPTERS, and whether the thing asked for in it has been done but not yet talked about. */
  ch: number; got: boolean;
  /** Where somebody is waiting: star address, station key, and what to call them. */
  star: string; key: string; place: string; system: string;
  /** Slabs read in the Archive. */
  read: number[];
  ending: Ending | null;
  /** The last call has been taken. */
  over: boolean;
}
export const freshSaga = (): SagaSave => ({ ch: 0, got: false, star: '', key: '', place: '', system: '', read: [], ending: null, over: false });
const KEY = 'andromeda.save';

const fresh = (): SaveData => ({ v: 1, address: null, planet: -1, log: [], read: [], places: [], hints: [], pins: [], quality: 'medium', volume: 0.7, look: 1, invertY: false, third: true, minimap: true, gore: true, motion: !(typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches), purse: freshPurse(), saga: freshSaga(), wrecks: {} });

/** Progress lives in this browser. Storage can be missing or blocked, so every access is guarded. */
export function loadSave(): SaveData {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<SaveData> | null;
    if (raw?.v === 1) {
      const purse = freshPurse();
      return { ...fresh(), ...raw, wrecks: { ...raw.wrecks }, saga: { ...freshSaga(), ...raw.saga }, purse: { ...purse, ...raw.purse, suit: { ...purse.suit, ...raw.purse?.suit }, beasts: mendStable(raw.purse?.beasts), score: { ...purse.score, ...raw.purse?.score }, town: { ...purse.town, ...raw.purse?.town }, law: { ...freshLaw(), ...raw.purse?.law }, ...(raw.purse?.kin && { kin: { ...freshKin(), ...raw.purse.kin } }) } };
    }
  } catch {
    // Fall through to a new game.
  }
  return fresh();
}
export function storeSave(s: SaveData) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    // Private windows may refuse. The game still runs.
  }
}

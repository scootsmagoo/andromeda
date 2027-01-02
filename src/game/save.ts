import { graphicsOf, type Graphics } from '../render/tier';
import { mendStable } from '../universe/beasts';
import { mendWar } from '../universe/war';
import { freshFans, mendFans, type FansSave } from '../universe/paramount';
import type { StrangeSave } from '../universe/strange';
import type { WildSave } from '../universe/wilds';
import { freshPurse, type Purse } from './dealings';
import { freshNowhere, mendNowhere, type NowhereSave } from './radio-nowhere';
import type { LawSave } from './law';
import type { Ledger } from '../universe/wreck';
import { BOOSTS, type KinSave } from '../universe/enclave-life';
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
  /** What the player has chosen for the picture; `quality` is what saves from before there was a choice of "Automatic" had. */
  graphics: Graphics; quality: Quality;
  volume: number;
  look: number;
  invertY: boolean;
  /** On foot: camera over the shoulder instead of through the eyes. */
  third: boolean;
  /** In the ship: from the seat instead of from behind. And at a helm: from the bridge instead of from outside, or null for whichever suits the ship. */
  cockpit: boolean; bridge: boolean | null;
  /** The round map in the corner while in town. */
  minimap: boolean;
  /** Whether anybody bleeds. */
  gore: boolean;
  /** Streaks at speed. Off to begin with for anybody who has asked their computer for less movement. */
  motion: boolean;
  purse: Purse;
  saga: SagaSave;
  /** Lost property: what has been done at each strange place. */
  strange: StrangeSave;
  /** Wild space: the same. */ wild: WildSave; /** Whether the pirate station is switched on, and what its host remembers. */ radio: boolean; nowhere: NowhereSave;
  /** What the worlds remember of the player, each part of it kept by whoever wrote it: see steads/kit.ts, `bag`. */ life: Record<string, unknown>;
  /** Seconds gone by, sleep included: what turns the worlds, so that morning, feasts and weather carry on from where they were. */ time: number;
  /** The Paramount's page, and what the player pays for it. */ fans: FansSave;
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

const fresh = (): SaveData => ({ v: 1, address: null, planet: -1, log: [], read: [], strange: {}, wild: {}, life: {}, time: 0, radio: true, nowhere: freshNowhere(), fans: freshFans(), places: [], hints: [], pins: [], graphics: 'auto', quality: 'medium', volume: 0.7, look: 1, invertY: false, third: true, cockpit: false, bridge: null, minimap: true, gore: true, motion: !(typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches), purse: freshPurse(), saga: freshSaga(), wrecks: {} });

const num = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x), thing = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
/** The entries of a saved table that are still what they should be. */
const sound = <T extends object>(t: unknown, ok: (v: unknown, k: string) => boolean): T => Object.fromEntries(Object.entries(thing(t) ? t : {}).filter(([k, v]) => ok(v, k))) as T;
/** Warrants, from a save of any age or in any state. What cannot be read is forgiven. */
export function mendLaw(raw: unknown): LawSave {
  const r = thing(raw) ? raw : {}, w = sound<LawSave['warrants']>(r.warrants, (v) => thing(v) && num(v.owed)), h = r.held;
  for (const k in w) { const v = w[k]!; w[k] = { ...v, name: typeof v.name === 'string' ? v.name : 'this town', fine: num(v.fine) ? v.fine : 0, what: sound(v.what, num), at: num(v.at) ? v.at : 0 }; }
  return { warrants: w, held: thing(h) && typeof h.town === 'string' && Array.isArray(h.arms) ? { town: h.town, name: typeof h.name === 'string' ? h.name : 'this town', arms: h.arms.filter((a) => typeof a === 'string') } : null, served: num(r.served) ? r.served : 0, ...(num(r.purse) && { purse: r.purse }) };
}
/** The same for what the peoples remember. */
export function mendKin(raw: unknown): KinSave {
  const r = thing(raw) ? raw : {};
  return { mind: sound(r.mind, num), boosts: sound(r.boosts, (v, k) => num(v) && k in BOOSTS), plots: sound(r.plots, (v) => thing(v) && typeof v.k === 'string' && num(v.t)), lost: sound(r.lost, num), said: sound(r.said, Array.isArray), last: sound(r.last, num) };
}

/** Progress lives in this browser. Storage can be missing or blocked, so every access is guarded. */
export function loadSave(): SaveData {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<SaveData> | null;
    if (raw?.v === 1) {
      const purse = freshPurse();
      return { ...fresh(), ...raw, graphics: graphicsOf(raw), wrecks: { ...raw.wrecks }, fans: mendFans(raw.fans), strange: thing(raw.strange) ? sound(raw.strange, Array.isArray) : {}, time: Number.isFinite(raw.time) && raw.time! >= 0 ? raw.time! : Math.max(0, +(raw.purse?.clock ?? 0) || 0), life: thing(raw.life) ? { ...raw.life } : {}, wild: thing(raw.wild) ? sound(raw.wild, Array.isArray) : {}, radio: raw.radio !== false, nowhere: mendNowhere(raw.nowhere), saga: { ...freshSaga(), ...raw.saga }, purse: { ...purse, ...raw.purse, standing: purse.standing.map((v, i) => { const s: unknown = raw.purse?.standing?.[i]; return typeof s === 'number' && Number.isFinite(s) ? s : v; }), suit: { ...purse.suit, ...raw.purse?.suit }, beasts: mendStable(raw.purse?.beasts), score: { ...purse.score, ...raw.purse?.score }, town: { ...purse.town, ...raw.purse?.town }, law: mendLaw(raw.purse?.law), war: mendWar(raw.purse?.war), ...(raw.purse?.kin && { kin: mendKin(raw.purse.kin) }) } };
    }
  } catch {
    // Falls through to a new game, with what could not be read put aside rather than written over.
    try { const was = localStorage.getItem(KEY); if (was) localStorage.setItem(`${KEY}.unread`, was); } catch { /* Nor can that. */ }
  }
  return fresh();
}
/** What to do the first time a save will not go in, and whether the last one did. */
export const keeping = { ok: true, lost: null as ((why: string, what: string) => void) | null };
/** A long life takes a while to write down, and several things want it written in the same second. Once it does, it is done a moment later, all at once, and at the latest when the page goes away. */
const SLOW = 5, WAIT = 1500; let took = 0, later: SaveData | null = null, timer: ReturnType<typeof setTimeout> | undefined;
export const flushSave = () => { clearTimeout(timer); timer = undefined; const s = later; later = null; if (s) write(s); };
if (typeof addEventListener === 'function') { addEventListener('pagehide', flushSave); addEventListener('visibilitychange', () => { if (document.hidden) flushSave(); }); }
export function storeSave(s: SaveData) { if (took < SLOW) return write(s); later = s; timer ??= setTimeout(flushSave, WAIT); }
function write(s: SaveData) {
  const t = performance.now(); let text = ''; try { text = JSON.stringify(s); localStorage.setItem(KEY, text); keeping.ok = true; } catch (e) {
    // Private windows may refuse, and a full disc too. The game still runs, and says so once.
    if (!keeping.ok) return; keeping.ok = false; const full = e instanceof Error && /quota/i.test(`${e.name} ${e.message}`);
    try { keeping.lost?.('Your game is not being saved', full && text ? 'The browser has no room left for it. Free some disc space or clear the data of other sites, then carry on: it saves again by itself.' : 'The browser will not let this page keep anything. Open it in an ordinary window, not a private one, to keep your game.'); } catch { /* Nobody is there to hear it yet. */ }
  }
  took = text.length > 60_000 ? performance.now() - t : 0;
}

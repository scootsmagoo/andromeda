import fontUrl from '@fontsource/barlow-semi-condensed/files/barlow-semi-condensed-latin-600-normal.woff2?url';
import type { EarlyOut } from './early.worker';
import EarlyWorker from './early.worker?worker&inline';
import { detailPixels, sheetPixels, volumePixels, type SheetJob, type SheetPixels } from './pixels';

/**
 * Work that needs nothing but arithmetic is given to a second processor core the moment the page opens, while the game itself is still being fetched.
 * Where there is no second pair of hands, or it does not answer, the same work is done here instead, a little later.
 */
export interface Grain { detail: Uint8Array<ArrayBuffer>; volume: Uint8Array<ArrayBuffer> }
/** The plating of the player's ships, and the machinery behind it. */
export const PLATING = { full: { S: 2048, m: 5, seed: 3101, mech: false }, small: { S: 1024, m: 5, seed: 3101, mech: false }, mech: { S: 1024, m: 2, seed: 3102, mech: true } } satisfies Record<string, SheetJob>;
const key = (j: SheetJob) => `${j.S}/${j.seed}`;

let hands: Worker | null = null, noise: Grain | null = null, heard: ((g: Grain) => void) | null = null;
const promised = new Map<string, { job: SheetJob; got: SheetPixels | null; put: ((p: SheetPixels) => void)[]; src: Uint8Array | null }>();

/** It is not coming: whatever is still owed is done here. */
function alone() {
  if (!hands) return;
  hands.terminate(); hands = null;
  if (!noise) { noise = { detail: detailPixels(), volume: volumePixels() }; heard?.(noise); }
  for (const p of promised.values()) if (!p.got && p.src) { p.got = sheetPixels(p.job, p.src); p.put.splice(0).forEach((f) => f(p.got!)); }
}

/** Starts. Called once, before anything else has loaded. */
export function early() {
  if (hands || noise) return;
  try {
    hands = new EarlyWorker();
    hands.onerror = (e) => { e.preventDefault(); alone(); };
    hands.onmessage = ({ data }: MessageEvent<EarlyOut>) => {
      if ('volume' in data) { noise = data; heard?.(data); return; }
      const p = promised.get(key(data.job)); if (!p) return;
      p.got = data; p.put.splice(0).forEach((f) => f(data));
      if (!painting()) hands = null;
    };
    hands.postMessage({ font: new URL(fontUrl, location.href).href });
  } catch { hands = null; }
}
/** The noise, when it is ready. */
export const grain = (): Promise<Grain> => new Promise((ok) => {
  if (!noise && !hands) noise = { detail: detailPixels(), volume: volumePixels() };
  if (noise) { ok(noise); return; }
  heard = ok; setTimeout(() => { if (!noise) alone(); }, 15_000);
});
/** Asks for the sheets this game is going to want, ahead of the ship that wears them. */
export function paintNow(jobs: SheetJob[]) {
  if (!hands) return;
  for (const job of jobs) promised.set(key(job), { job, got: null, put: [], src: null });
  hands.postMessage({ jobs }); setTimeout(() => { if (painting()) alone(); }, 25_000);
}
/** Whether plating is still being painted. */
export const painting = () => hands !== null && [...promised.values()].some((p) => !p.got);
/** One sheet: at once if it is there or has to be done here, else when it comes. */
export function painted(job: SheetJob, src: Uint8Array, put: (p: SheetPixels) => void) {
  const p = promised.get(key(job));
  if (p?.got) put(p.got); else if (p && hands) { p.src = src; p.put.push(put); } else put(sheetPixels(job, src));
}

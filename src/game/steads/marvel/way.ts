import type { Ctx, Stead } from '../kit';

/** What a hole through the world has to say to the way through it (layers/marvelway), which outlives both of its ends. */
export interface End { readonly stead: Stead; readonly built: boolean; /** Out of the mouth, with whoever is coming. */ emerge(c: Ctx, same: boolean): void; /** Somebody has stopped half way. */ half(): void }
export interface Fare { from: End; to: Stead }
export const WAY: { /** Somebody has just fallen in. */ ask: Fare | null; /** Somebody is in there. */ busy: boolean; readonly up: Map<string, End> } = { ask: null, busy: false, up: new Map() };
/** How far along, 0 to 1, and how fast it goes by, for a way down that takes `T` seconds and nearly stops in the middle. */
export function fall(t: number, T: number): { f: number; v: number } { const f = Math.min(1, Math.max(0, t / T)), m = Math.abs(f - 0.5) * 2; return { f, v: 6 + 130 * Math.sin(Math.PI * m) ** 2 + 60 * m * (1 - f) }; }

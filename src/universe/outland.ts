import { hash32 } from '../core/rng';
import type { PlanetType } from './types';

/** How people manage to live where nobody ought to. Which way it is done where, and the sums of it. No drawing and no doing. */
export type FormId = 'wells' | 'camp' | 'cliff' | 'glacier' | 'ribs' | 'canopy' | 'silk' | 'chains' | 'basalt';
export const FORMS: Partial<Record<PlanetType, readonly FormId[]>> = { desert: ['wells', 'camp', 'cliff'], ice: ['glacier', 'ribs'], toxic: ['canopy', 'silk'], molten: ['chains', 'basalt'] };
/** Neighbours are never alike: the ways go round in turn, beginning somewhere that depends on the world. */
export function formOf(type: PlanetType, world: number, nth: number): FormId { const l = FORMS[type] ?? FORMS.desert!; return l[(hash32(world, 0x0f0) + nth) % l.length]!; }

/** Local days since the clock began, and whether this is the one. */
export const dayOf = (time: number, day: number) => Math.floor(time / Math.max(1, day));
export const feastIn = (day: number, every: number, on: number) => (((on - day) % every) + every) % every;
/** A camp moves on every other day, round three places in turn. Which it is at, and where the fire was before that. */
export const pitchOf = (seed: number, day: number) => { const n = Math.floor(day / 2) + (seed % 3); return { now: ((n % 3) + 3) % 3, was: (((n - 1) % 3) + 3) % 3 }; };

/** How bad things are: calm, then word of it, then it, then calm again. `warn` and `on` in seconds. */
export type Weather = 'calm' | 'warn' | 'on';
export class Peril {
  state: Weather = 'calm'; t = 0; private next: number;
  constructor(private seed: number, readonly warn: number, readonly on: number, readonly every: number) { this.next = every * (0.3 + (hash32(seed, 1) % 100) / 300); }
  private n = 0;
  /** Sends for it now, for a story that needs it. */
  raise() { if (this.state === 'calm') { this.state = 'warn'; this.t = 0; } }
  /** Puts it off, for somebody in the middle of something. */
  hold(secs: number) { if (this.state === 'calm') this.next = Math.max(this.next, this.t + secs); }
  /** Returns what it has just turned into, if it has. */
  step(dt: number): Weather | null {
    this.t += dt; const end = this.state === 'calm' ? this.next : this.state === 'warn' ? this.warn : this.on; if (this.t < end) return null;
    this.t = 0; this.state = this.state === 'calm' ? 'warn' : this.state === 'warn' ? 'on' : 'calm'; if (this.state === 'calm') this.next = this.every * (0.75 + (hash32(this.seed, ++this.n, 2) % 100) / 200); return this.state;
  }
  /** 0 to 1: how far along the quiet is, for whoever keeps count of it. */
  get due() { return this.state === 'calm' ? Math.min(1, this.t / this.next) : 1; }
  /** 0 to 1: how much of it there is, coming on and going off again. */
  get k() { return this.state === 'calm' ? Math.max(0, 1 - this.t / 7) * (this.n ? 1 : 0) : this.state === 'warn' ? 0.25 * (this.t / this.warn) ** 2 : Math.min(1, 0.25 + this.t / 4); }
}
/** How much somebody has had of it, 0 to 1 and a bit. `bad` 0 to 1 is how bad it is where they stand; over 1 it hurts. */
export const strained = (was: number, bad: number, dt: number) => Math.min(1.25, Math.max(0, was + (bad > 0.02 ? (bad * dt) / 9 : -dt / 5)));

/** One thing after another, until somebody is thanked. */
export interface Step {
  /** What the player is told to do. */ text: string;
  /** How many of the places there are have to be seen to; all of them if not said. */ need?: number;
  /** What the asker calls out as it begins. */ say?: string;
  /** Seconds there are for it, and what happens if that is not enough: back to this step. */ secs?: number; late?: string; back?: number;
  /** A word with somebody, and what can be said to them. */ with?: { role: string; line: string; pick: { label: string; note?: string; reply: string; to?: number; word?: string }[] };
}
export interface Task { id: string; /** Who asks. */ role: string; title: string; ask: string; yes: string; steps: readonly Step[]; done: string; /** Said months later. */ recall: string; pay: number; gift?: readonly [string, number] }
/** Every step can be got to, and every way out of a talk leads somewhere. Says what is wrong, or nothing. */
export function faults(t: Task): string[] {
  const out: string[] = []; t.steps.forEach((s, i) => { if (s.secs && !s.late) out.push(`${t.id} ${i}: no word for being late`); if (s.back !== undefined && s.back > i) out.push(`${t.id} ${i}: back is ahead`); for (const p of s.with?.pick ?? []) if (p.to !== undefined && (p.to <= i || p.to > t.steps.length)) out.push(`${t.id} ${i}: leads nowhere`); }); return out;
}

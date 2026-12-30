import type { Vector3 } from 'three';

/** What a town takes seriously, least first. */
export type Crime = 'fare' | 'trespass' | 'reckless' | 'theft' | 'vehicle' | 'assault' | 'wreckage' | 'murder' | 'officer';
export interface Report { crime: Crime; /** Planet axes. */ at: Vector3; time: number; /** How many of them, or how much of it. */ n: number }

/**
 * What a town knows about the player, and how much it minds. Anything that does something against the law calls `report`;
 * who turns up about it is towns/patrol.ts. One of these for the game, handed round as `c.law`.
 */
export class Law {
  /** 0 nobody is looking, to 5 everybody is. */
  level = 0;
  /** What has been put down so far, newest last. */
  readonly book: Report[] = [];
  /** Where they last saw the player, planet axes. */
  seen: { at: Vector3; time: number } | null = null;
  /** What they are doing about it. */
  state: 'calm' | 'looking' | 'chase' | 'search' | 'arrest' = 'calm';
  /** Somebody of theirs has the player in sight. */
  spot(at: Vector3, time: number) { if (this.seen) { this.seen.at.copy(at); this.seen.time = time; } else this.seen = { at: at.clone(), time }; }
  /** Called with every crime, whether or not anybody saw it. */
  report(_crime: Crime, _at: Vector3, _n = 1) {}
  /** Forgotten, or paid for. */
  clear() { this.level = 0; this.state = 'calm'; this.seen = null; this.book.length = 0; }
}

import type { Rng } from '../core/rng';

/** How ordinary animals live with one another: the sums behind it, with nobody drawn. Map axes as in a herd's own patch: x east, z north, headings from north by east. */

const POINTS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'] as const;
/** What one would call a way across the map, in words. */
export const toward = (x: number, z: number): string => POINTS[(Math.round(Math.atan2(x, z) / (Math.PI / 4)) + 8) % 8]!;

/** Metres as somebody would say them who has not measured. */
export const about = (d: number): string => d >= 1500 ? `${(d / 1000).toFixed(1)} km` : d >= 100 ? `${Math.round(d / 20) * 20} m` : `${Math.max(5, Math.round(d / 5) * 5)} m`;

/** First light and last, when everybody is thirsty. `mu` is the sine of the sun's height. */
export const drinks = (mu: number) => mu > -0.05 && mu < 0.24;

/**
 * How likely the lookout is to see something in one look. `off` is the angle between where it is looking and where the thing is;
 * `low` how well that is keeping down, 0 to 1.
 */
export function notices(d: number, off: number, low: number, dark: boolean): number {
  const far = (dark ? 38 : 78) * (1 - 0.55 * low), cone = Math.abs(off) < 1.15 ? 1 : Math.abs(off) < 1.9 ? 0.25 : 0;
  return d >= far ? 0 : cone * Math.min(1, 1.25 * (1 - d / far));
}

/** Which way the herds walk in a season, or null when there is enough to eat where they are. `y` is the sine of the latitude: to the pole in spring, and back in autumn. */
export function trek(season: string, y: number, seed: number): number | null {
  if (season !== 'spring' && season !== 'autumn') return null;
  const swing = (((seed >>> 3) % 1000) / 1000 - 0.5) * 0.9, pole = y >= 0 ? 0 : Math.PI;
  return (season === 'spring' ? pole : pole + Math.PI) + swing;
}

/** Of a herd, whom a hunter would pick: grown, lame if there is one, and furthest from its friends. Never the young: -1 if there is nobody else. */
export function straggler(all: readonly { x: number; z: number; s: number; lame: number }[], size: number): number {
  let cx = 0, cz = 0, best = -1, k = -1; for (const w of all) { cx += w.x / all.length; cz += w.z / all.length; }
  all.forEach((w, i) => { if (w.s < size * 0.7) return; const q = Math.hypot(w.x - cx, w.z - cz) + (w.lame > 0 ? 40 : 0); if (q > k) { k = q; best = i; } });
  return best;
}

/** A way somebody went, from one place to another: never straight, as nobody walks straight, but there in the end. */
export class Trail {
  readonly long: number; private a: number; private f: number; private q: number;
  constructor(readonly x0: number, readonly z0: number, readonly x1: number, readonly z1: number, rng: Rng) {
    this.long = Math.max(1, Math.hypot(x1 - x0, z1 - z0)); this.a = Math.min(24, this.long * 0.09) * (rng.chance(0.5) ? 1 : -1); this.f = Math.max(1, Math.round(this.long / 130)); this.q = rng.range(0.2, 0.5);
  }
  /** At `s` metres along, `side` metres to the right of it. */
  at(s: number, side = 0): { x: number; z: number; head: number } {
    const ux = (this.x1 - this.x0) / this.long, uz = (this.z1 - this.z0) / this.long, k = s / this.long, w = Math.PI * this.f * k, v = Math.PI * 3 * this.f * k;
    const o = this.a * (Math.sin(w) + this.q * Math.sin(v)) + side, d = (this.a * Math.PI * this.f / this.long) * (Math.cos(w) + this.q * 3 * Math.cos(v));
    return { x: this.x0 + ux * s + uz * o, z: this.z0 + uz * s - ux * o, head: Math.atan2(ux + uz * d, uz - ux * d) };
  }
  /** How far along is nearest to a place, near enough. */
  near(x: number, z: number): { s: number; d: number } {
    const ux = (this.x1 - this.x0) / this.long, uz = (this.z1 - this.z0) / this.long, s = Math.max(0, Math.min(this.long, (x - this.x0) * ux + (z - this.z0) * uz)), p = this.at(s);
    return { s, d: Math.hypot(p.x - x, p.z - z) };
  }
}

/**
 * The sums of the Maw, for whoever flies in it and whoever draws it. Lengths marked `h` are in holes: 1 is the edge of the black.
 * Its own axes: Y up out of the ring of fire, which turns about it the way a right hand curls. Not the real thing: the real thing would be over in a hundredth of a second.
 */
interface P3 { x: number; y: number; z: number }
/** Metres from the middle to the edge of the black. */
export const RS = 3000;
/** How fast something dropped from far away is going when it gets there, metres a second, and what that makes the pull at one hole out, and the speed of gas going round there. */
export const FALL = 9000, PULL = (FALL * FALL) / (2 * RS), ROUND = FALL / Math.SQRT2;
/** The ring of fire: where it begins and ends, `h`. */
export const DISC = { in: 2.7, out: 11 } as const;
/** Where the ship is on the slope rather than out on the flat, `h`. */
export const SLOPE = 21;

const ss = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** Pull towards the middle, metres a second per second. */
export const pull = (h: number) => PULL / Math.max(h, 0.9) ** 2;
/** Speed at another height, having coasted there. 0 if it would not have got that far. */
export const coast = (v: number, from: number, to: number) => Math.sqrt(Math.max(0, v * v + FALL * FALL * (1 / to - 1 / from)));
/** Radians a second of what goes round of its own accord. */
export const swing = (h: number) => ROUND / RS / h ** 1.5;

/** How many seconds go by outside for one in here: where he hangs now, about six years. He has had eleven minutes of it, most of them higher up. */
export const DEEPEST = 1.25, RATE = 2e8;
export const rate = (h: number) => { const k = Math.max(0, Math.min(1, (5 - h) / (5 - DEEPEST))); return Math.exp(Math.log(RATE) * k ** 2.6); };

// ------------------------------------------------------------------ waves in the fire
export const WAVE = { arms: 3, wind: 9, turn: 0.25, high: 0.24 } as const;
/** 0 in a trough to 1 on a crest. */
export const crest = (h: number, th: number, t: number) => { const p = WAVE.arms * (th - WAVE.turn * t) + WAVE.wind * Math.log(h); const c = 0.5 + 0.5 * Math.cos(p + 0.45 * Math.sin(p)); return c * c * c; };
export const swell = (h: number) => WAVE.high * ss(DISC.in, 4.4, h) * ss(DISC.out, 8, h);
/** One great wave going outward, all the way round: its crest and its height, `h`. */
export interface Big { at: number; high: number }
export const bigAt = (h: number, b: Big) => { const d = h - b.at, w = d > 0 ? 0.42 : 1.3; return b.high * Math.exp(-(d * d) / (w * w)); };
/** Height of the fire over the flat, `h`. */
export const surface = (h: number, th: number, t: number, b: Big) => (crest(h, th, t) - 0.25) * swell(h) + bigAt(h, b);
export const angle = (x: number, z: number) => Math.atan2(-z, x);

// ------------------------------------------------------------------ the moon that is being unwound
export const RIVER = { from: 15.2, to: 10.2, turn: 3.7, start: 2.2, high: 1.7, wide: 0.42 } as const;
/** Middle of the river, `h`: `s` is 0 at the moon and 1 where it goes into the fire. */
export function river<T extends P3>(s: number, out: T): T {
  const k = ss(0, 1, s) * 0.35 + s * 0.65, r = RIVER.from + (RIVER.to - RIVER.from) * k, a = RIVER.start + RIVER.turn * s;
  out.x = Math.cos(a) * r; out.z = -Math.sin(a) * r; out.y = RIVER.high * (1 - s) ** 1.6 + 0.22 * Math.sin(s * 9) * (1 - s);
  return out;
}
/** The nearest `s` to a point, and how far off it is. Cheap: the angle says nearly all of it. */
export function alongRiver(x: number, z: number) { let a = angle(x, z) - RIVER.start; a -= Math.floor((a + 0.6) / 6.283185) * 6.283185; return a / RIVER.turn; }

// ------------------------------------------------------------------ telling the time
/** So many seconds, as somebody would say it. */
export function span(s: number): string {
  const n = (v: number, w: string) => { const k = Math.max(1, Math.round(v)); return `${k} ${w}${k === 1 ? '' : 's'}`; };
  return s < 90 ? n(s, 'second') : s < 5400 ? n(s / 60, 'minute') : s < 129600 ? n(s / 3600, 'hour') : s < 5.2e6 ? n(s / 86400, 'day') : s < 4.7e7 ? n(s / 2.63e6, 'month') : n(s / 3.156e7, 'year');
}
export const YEAR = 3.156e7;
/** Rings that a throw goes out through, and what it must be doing, metres a second. */
export const THROW = [2500, 4000, 6000, 8000, 10000] as const;
/** What the way out with somebody in tow looks like: hoops on a spiral, `h`. */
export function climb<T extends P3>(i: number, n: number, a0: number, y0: number, out: T): T {
  const k = i / (n - 1), left = Math.max(0, 1 - k), r = 1.75 + (12.6 - 1.75) * k ** 1.25, a = a0 + 0.35 + 3.3 * (1 - left ** 1.6);
  out.x = Math.cos(a) * r; out.z = -Math.sin(a) * r; out.y = y0 * left ** 3 + 0.34 + 0.16 * Math.sin(i * 1.9);
  return out;
}

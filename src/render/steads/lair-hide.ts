import { hsl, mixRgb, type Rgb } from '../../core/math';
import { Rng, hash32 } from '../../core/rng';
import type { PlanetDef } from '../../universe/types';
import type { GiantHide } from './lair-body';

/** Old, heavy colours: nothing this size is ever bright all over. */
const COATS: readonly (readonly [Rgb, Rgb, Rgb])[] = [
  [[0.2, 0.15, 0.1], [0.07, 0.05, 0.035], [0.42, 0.35, 0.24]], [[0.15, 0.17, 0.12], [0.3, 0.28, 0.15], [0.4, 0.38, 0.28]], [[0.14, 0.16, 0.19], [0.36, 0.34, 0.3], [0.44, 0.45, 0.44]], [[0.27, 0.16, 0.1], [0.08, 0.05, 0.05], [0.5, 0.38, 0.26]], [[0.11, 0.17, 0.18], [0.38, 0.3, 0.14], [0.4, 0.42, 0.34]], [[0.24, 0.2, 0.19], [0.12, 0.07, 0.08], [0.46, 0.4, 0.36]], [[0.33, 0.28, 0.19], [0.15, 0.09, 0.05], [0.54, 0.48, 0.36]],
];
/** What a giant wears on this world: its coat, what it lights up in, what has settled on its back. */
export function hideFor(d: PlanetDef, seed: number, soil: Rgb, o: Partial<GiantHide> = {}): GiantHide {
  const r = new Rng(hash32(seed, 0x41de)), c = r.pick(COATS), rock = d.palette.rock as Rgb, own = new Rng(hash32(d.seed, 0x92)), glow = hsl(own.pick([0.48, 0.55, 0.09, 0.95, 0.74, 0.13, 0.33]) + r.range(-0.04, 0.04), 0.8, 0.55); let a = mixRgb(c[0], rock, r.range(0.05, 0.25)), b = c[1];
  if (d.type === 'exotic') { const h = own.next(); a = mixRgb(a, hsl(h, 0.5, 0.3), r.range(0.2, 0.5)); b = mixRgb(b, hsl(h + 0.45, 0.55, 0.4), r.range(0.2, 0.5)); } if (d.type === 'ice') a = mixRgb(a, [0.42, 0.45, 0.5], 0.45); if (d.type === 'toxic') a = mixRgb(a, [0.2, 0.19, 0.06], 0.4);
  const snow = d.type === 'ice', moss = !!d.flora || d.type === 'terran' || d.type === 'ocean', leaf = (d.flora?.leaf ?? [0.1, 0.16, 0.05]) as Rgb, cover: Rgb = snow ? [0.74, 0.79, 0.85] : moss ? mixRgb(leaf, soil, 0.35) : mixRgb(soil, [0.5, 0.45, 0.4], 0.1);
  return { a, b, belly: mixRgb(a, c[2], 0.6), glow, flush: d.type === 'toxic' ? [0.5, 0.75, 0.06] : [0.95, 0.24, 0.05], pattern: r.int(0, 4), wide: r.range(7, 14), strong: r.range(0.45, 0.85), cover, lies: r.range(0.35, 0.6), pupil: r.int(0, 2), seed: r.next(), ...o };
}
/** Steps along a line of points, for bones. */
export const chain = (n: number, f: (t: number) => readonly [number, number, number]) => Array.from({ length: n }, (_, i) => ({ a: f(i / n), b: f((i + 1) / n) }));

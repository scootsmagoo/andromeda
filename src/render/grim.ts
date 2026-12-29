import { TAU, type Rgb } from '../core/math';
import type { P3 } from './flagship-rooms';
import { SIDES, corners, guardsman, trooper, type Slab } from './legion';
import { K, type Kit } from './stationkit';

/** What the walls of a battle moon are hung with, upstairs and down: cloth, statues, and nothing with a face. */

const RED: Rgb = [1, 0.07, 0.035], CLOTH: Rgb = [0.24, 0.008, 0.01], BLACK: Rgb = [0.022, 0.023, 0.027];

/** A disc with a groove round its middle and one round hollow in it. Everybody knows whose that is. Stands on z = 0, facing +Z. */
export function device(k: Kit, r: number, power = 1.3) {
  const n = r > 3 ? 48 : 28, at = (t: number, u: number, z0: number, x = 0, y = 0): P3 => [x + Math.sin(t) * u, y + Math.cos(t) * u, z0], disc = (x: number, y: number, a: number, z0: number, m: number) => { for (let i = 0; i < m; i++) k.tri([x, y, z0], at(((i + 1) / m) * TAU, a, z0, x, y), at((i / m) * TAU, a, z0, x, y)); };
  k.mat([0.01, 0.008, 0.009], K.leaf); disc(0, 0, r * 1.16, 0.05, n); k.glow([1, 0.05, 0.03], power); disc(0, 0, r, 0.09, n);
  k.mat([0.01, 0.008, 0.009], K.leaf).quad([-r, -r * 0.05, 0.12], [r, -r * 0.05, 0.12], [r, r * 0.05, 0.12], [-r, r * 0.05, 0.12]); disc(r * 0.36, r * 0.46, r * 0.26, 0.13, 20); k.glow(RED, 5); disc(r * 0.36, r * 0.46, r * 0.09, 0.15, 20);
}
/** Long cloth with the device on it, hung from the origin and facing +Z. */
export function cloth(k: Kit, w: number, h: number) {
  k.mat([0.016, 0.014, 0.017], K.leaf, w).sheet([-w / 2, -h, 0], [w, 0, 0], [0, h, 0], 4); k.tri([-w / 2, -h, 0], [0, -h - w * 0.42, 0], [w / 2, -h, 0]);
  k.glow([1, 0.05, 0.03], 1.1); const e = w * 0.05, f = w * 0.09; for (const s of [-1, 1]) { const x0 = s * (w / 2 - f), x1 = x0 + s * e; k.quad([Math.min(x0, x1), -h, 0.04], [Math.max(x0, x1), -h, 0.04], [Math.max(x0, x1), 0, 0.04], [Math.min(x0, x1), 0, 0.04]); }
  k.mat([0.42, 0.4, 0.36], K.metal).box(0, -0.2, 0.05, w + 1.2, 0.5, 0.5, 0.1);
  k.at(0, -h * 0.36, 0, () => device(k, w * 0.32));
}
/** The same at any size, down to what fits over a door. `ry` 0 hangs it facing +Z. */
export function pennant(k: Kit, x: number, y: number, z: number, w: number, h: number, ry: number) { const s = w / 6.4; k.at(x, y, z, () => cloth(k, 6.4, h / s), ry, 0, 0, s); }

/** A soldier `h` metres high, with nothing behind the visor. Facing -Z before turning. Small ones are armour on a stand. */
export function statue(k: Kit, x: number, y: number, z: number, h: number, ry: number, o: { list?: Slab[]; armour?: Rgb; eyes?: number } = {}) {
  const s = h / 1.9, paint: [Rgb, number][] = [[o.armour ?? [0.06, 0.062, 0.072], h > 4 ? K.hull : K.metal], [BLACK, K.metal], [CLOTH, K.metal], [RED, K.lamp], [[0.1, 0.1, 0.11], K.metal]];
  k.at(x, y, z, () => {
    for (const q of o.list ?? (h > 4 ? guardsman() : trooper(true))) {
      const c = corners(q).map((p) => [p[0] * s, p[1] * s, p[2] * s] as P3), [col, kind] = paint[q.tone]!;
      if (kind === K.lamp) k.glow(RED, o.eyes ?? 13); else k.mat(col, kind, q.y);
      for (const f of SIDES) k.quad(c[f[0]]!, c[f[1]]!, c[f[2]]!, c[f[3]]!);
    }
  }, ry);
}
/** Armour with nobody in it: no rifle, and the lights are off. */
export const EMPTY: Slab[] = trooper(true).filter((q) => q.tone !== 4 && q.tone !== 3);

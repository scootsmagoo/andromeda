import type * as THREE from 'three';
import type { Rgb } from '../../core/math';
import { smoothstep } from '../../core/math';
import { hash32 } from '../../core/rng';
import { BOX } from '../../universe/civic/harbour';
import type { Lump } from '../../game/towns/civic-live/stand';
import { Mat } from '../streetkit';
import { dim, type Piece, type Stand } from './kit';

/** Cranes, for every trade that needs something heavy moved from one place to another and back. */
export const WARN: Rgb = [1, 0.12, 0.05], WHITE: Rgb = [0.72, 0.72, 0.7], LAMP: Rgb = [1, 0.93, 0.8];
export const ease = (t: number) => smoothstep(0, 1, t);

/** Legs on wheels each side of a lane, a bridge between, and a cab under it that carries things about. Goes along x. */
export function gantry(s: Stand, half: number, h: number, paint: Rgb, grab = true) {
  const base = s.frame(), p = s.piece(base, 60), P = s.pal;
  p.use(Mat.Plate, paint, dim(paint, 0.8), 2.2);
  for (const e of [-1, 1]) {
    for (const i of [-1, 1]) { p.beam([i * 6.4, 1.3, e * half], [i * 3.6, h, e * half], 0.95, 0.95); p.box(i * 6.4, 1, e * half, 1.7, 0.55, 0.6); }
    p.beam([-6.4, 5, e * half], [6.4, 5, e * half], 0.6, 0.8); p.beam([-6, 5.2, e * half], [3.9, h - 2, e * half], 0.32); p.beam([6, 5.2, e * half], [-3.9, h - 2, e * half], 0.32);
    p.box(0, h + 0.7, e * half, 4.4, 0.75, 0.7);
  }
  for (const i of [-1, 1]) p.box(i * 3.1, h + 1.9, 0, 0.5, 1.1, half + 4.5);
  p.use(Mat.Metal, P.dark); for (const e of [-1, 1]) for (const i of [-1, 1]) for (const k of [-0.9, 0.9]) p.g.rod(i * 6.4 + k, 0.45, e * half - 0.3, i * 6.4 + k, 0.45, e * half + 0.3, 0.45, 0.45, 9);
  p.use(Mat.Rail, dim(P.metal, 0.8), P.dark, 1.4); for (const i of [-1, 1]) p.face([i * 3.8, h + 4.1, -half - 4.5], [i * 3.8, h + 4.1, half + 4.5], [i * 3.8, h + 3, half + 4.5], [i * 3.8, h + 3, -half - 4.5]);
  p.use(Mat.Lamp, WARN, WARN, 7); for (const e of [-1, 1]) for (const i of [-1, 1]) p.g.bulb(i * 3.1, h + 3.5, e * (half + 4.3), 0.4);
  p.use(Mat.Lamp, LAMP, LAMP, 9); for (const k of [-0.6, 0, 0.6]) for (const i of [-1, 1]) p.box(i * 3.1, h + 0.65, k * half, 0.35, 0.12, 0.7);
  p.done();
  const cab = s.frame(0, 0, 0, base), q = s.piece(cab, 30);
  q.use(Mat.Plate, WHITE, WHITE, 1.6); q.box(0, h + 3.5, 0, 3.7, 0.6, 1.8); q.use(Mat.Glaze, P.glass, P.dark, 1.1); q.box(2.2, h - 0.6, 1.9, 1, 1.1, 1.1); q.use(Mat.Metal, P.dark); q.box(-1, h + 4.5, 0, 1.4, 0.6, 1); q.done();
  const hook = s.frame(0, 0, 0, base), k = s.piece(hook, 20);
  if (grab) { k.use(Mat.Plate, P.paint2, P.dark, 1); k.box(0, 0.28, 0, BOX.l, 0.22, 0.25); for (const i of [-1, 1]) k.box(i * (BOX.l - 0.2), 0.2, 0, 0.22, 0.26, BOX.w + 0.1); k.box(0, 0.7, 0, 1.4, 0.35, 0.9); } k.done();
  const ropes = s.frame(0, 0, 0, base), w = s.piece(ropes, 40); w.use(Mat.Metal, P.dark); for (const i of [-1, 1]) for (const e of [-1, 1]) w.rod([i * 1.3, 0, e * 0.7], [i * 1.3, 1, e * 0.7], 0.06, 3); w.done();
  return { base, cab, hook, ropes, h, half };
}
export type Gantry = ReturnType<typeof gantry>;

export interface Mast { x: number; z: number; h: number; reach: number; /** Half its width at the bottom. */ foot: number; col: Rgb; /** Seconds a load takes. */ beat: number; /** What it hangs comes down to between these, and is carried at `over`. */ low: number; high: number; over: number; /** Keeps the arm within so much of one way, radians. */ face?: number; arc?: number }
/** A lattice tower with a level arm on it that swings, and a trolley under that. `load` is drawn from the hook down. */
export function hammerhead(s: Stand, c: Mast, load: (p: Piece) => void): { arm: THREE.Object3D; hook: THREE.Object3D; solid: Lump[]; run: (time: number) => void } {
  const P = s.pal, t = s.piece(), f = c.foot, d = f * 0.66, col = c.col; t.use(Mat.Metal, col);
  for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) t.beam([c.x + i * f, 0.4, c.z + j * f], [c.x + i * (f - d), c.h - 2, c.z + j * (f - d)], 0.6, 0.6);
  for (let k = 0; k < 6; k++) { const u = k / 6, v = (k + 1) / 6, wu = f - d * u, wv = f - d * v, yu = 0.4 + (c.h - 2.4) * u, yv = 0.4 + (c.h - 2.4) * v; for (const [i, j, a, b] of [[-1, -1, 1, -1], [1, -1, 1, 1], [1, 1, -1, 1], [-1, 1, -1, -1]] as const) { t.beam([c.x + i * wu, yu, c.z + j * wu], [c.x + a * wv, yv, c.z + b * wv], 0.28); t.beam([c.x + i * wv, yv, c.z + j * wv], [c.x + a * wv, yv, c.z + b * wv], 0.3); } }
  t.use(Mat.Plate, dim(col, 0.8), P.dark, 1.5); t.lathe(c.x, c.h - 2.6, c.z, [[2.6, 0], [3, 0.8], [3, 2]], 18); t.done();
  const arm = s.frame(c.x, c.h, c.z), q = s.piece(arm, 90), R = c.reach; q.use(Mat.Metal, col);
  q.truss([-R * 0.42, 1.6, 0], [R, 1.6, 0], 3, 3, 0.2, 4.5); q.beam([0, 0, -1.3], [0, 11, 0], 0.6); q.beam([0, 0, 1.3], [0, 11, 0], 0.6); for (const x of [R * 0.6, R * 0.3, -R * 0.36]) q.rod([0, 11, 0], [x, 3.1, 0], 0.13, 4);
  q.use(Mat.Plate, dim(col, 0.6), P.dark, 1.4); q.box(-R * 0.36, 0.4, 0, 4.2, 1.7, 2.1); q.use(Mat.Glaze, P.glass, P.dark, 0.9); q.box(3.2, -0.6, 2.6, 1.4, 1.4, 1.2); q.use(Mat.Lamp, WARN, WARN, 8); q.g.bulb(R, 3.6, 0, 0.45); q.g.bulb(0, 11.6, 0, 0.45); q.done();
  const trolley = s.frame(0, 0, 0, arm), k = s.piece(trolley, 60); k.use(Mat.Plate, P.paint2, P.dark, 1); k.box(0, 0.1, 0, 1.4, 0.4, 1.7); k.done();
  const rope = s.frame(0, 0, 0, trolley), r = s.piece(rope, 60); r.use(Mat.Metal, P.dark); for (const e of [-1, 1]) r.rod([0, 0, e * 0.5], [0, 1, e * 0.5], 0.07, 3); r.done();
  const hook = s.frame(0, 0, 0, trolley), u = s.piece(hook, 20); load(u); u.use(Mat.Plate, P.paint2, P.dark, 1); u.box(0, 1.9, 0, 0.5, 0.45, 0.7); u.done();
  const face = c.face ?? 0, arc = c.arc ?? 6.2832, at = (j: number) => { const z = hash32(s.o.key, j, Math.round(c.x * 7 + c.z)); return [face + ((z & 255) / 255 - 0.5) * arc, 0.42 + 0.5 * (((z >>> 8) & 255) / 255), c.low + (c.high - c.low) * (((z >>> 16) & 255) / 255)] as const; };
  return { arm, hook, solid: [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => ({ x: c.x + i! * f, z: c.z + j! * f, hx: 0.6, hz: 0.6, b: 0, t: 5 })), run(time) {
    const w = time / c.beat + (s.o.key % 7), i = Math.floor(w), t = w - i, A = at(i), B = at(i + 1), turn = c.arc ? B[0] - A[0] : Math.atan2(Math.sin(B[0] - A[0]), Math.cos(B[0] - A[0])), g = ease((t - 0.22) / 0.5), y = t < 0.22 ? A[2] + (c.over - A[2]) * ease(t / 0.22) : t < 0.74 ? c.over : c.over + (B[2] - c.over) * ease((t - 0.74) / 0.22);
    arm.rotation.y = A[0] + turn * g; trolley.position.x = R * (A[1] + (B[1] - A[1]) * g); hook.position.y = y - c.h; rope.position.y = hook.position.y + 2; rope.scale.y = Math.max(0.1, -rope.position.y);
  } };
}

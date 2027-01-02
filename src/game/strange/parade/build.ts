import * as THREE from 'three';
import { TAU, type Rgb } from '../../../core/math';
import { Rng } from '../../../core/rng';
import { glowMat, type Lamp, type Works } from '../../../render/strange/office-kit';
import type { Cohort } from '../../../render/legion';
import type { Stage } from '../office/stage';
import { BACK, HALF, SOUTH, STAGE, STATUE, STEPS, TALL, WALL } from './plan';

/** Crimson, black, bone, dark stone and gilt: there are no other colours, by law. */
export const RED: Rgb = [0.42, 0.006, 0.014], INK: Rgb = [0.01, 0.009, 0.011], BONE: Rgb = [0.72, 0.66, 0.52], STONE: Rgb = [0.13, 0.126, 0.124], GILT: Rgb = [0.62, 0.4, 0.12], SKIN: Rgb = [0.62, 0.37, 0.25];
/** Where the legions stand, either side of the avenue. */
export const COHORTS: readonly Cohort[] = [-26, 6, 38, 70, 102].flatMap((z) => [-58, -33, 33, 58].map((x) => ({ x, z, files: 14, ranks: 14, ry: 0 })));
/** The tiers the public is allowed on: x of the front, how many steps, and how much each goes up and back. */
export const TIERS = { x: 78, n: 9, up: 0.9, back: 3, z0: -44, z1: 122 };

/** The mark, on cloth: a diamond, a line round it, three chevrons. `f` is which way it looks along z. */
export function emblem(s: Works, x: number, y: number, z: number, r: number, f: 1 | -1, stuff: 'cloth' | 'plaster' = 'cloth') {
  const fine = stuff === 'cloth' ? Math.max(0.3, r * 0.22) : 9, G = stuff === 'cloth' ? 0.045 : r * 0.02, d = (q: number, k: number, c: Rgb) => { s.ink(stuff, c); const a: [number, number, number][] = [[x - q * f, y, z + k * f], [x, y - q, z + k * f], [x + q * f, y, z + k * f], [x, y + q, z + k * f]]; s.quad(a[0]!, a[1]!, a[2]!, a[3]!, fine); };
  d(r, 0, INK); d(r * 0.87, G, GILT); d(r * 0.77, G * 2, INK); s.ink(stuff, GILT);
  for (const [k, w] of [[-0.24, 0.34], [0.03, 0.34], [0.3, 0.24]] as const) { const h = y - r * (k - w * 0.55), t = r * 0.16; for (const q of [-1, 1]) { const e: [number, number, number] = [x + q * w * r, h, z + G * 3 * f], m: [number, number, number] = [x, h - w * r * 0.67, z + G * 3 * f], n: [number, number, number] = [x, m[1] - t, m[2]], o: [number, number, number] = [e[0], h - t, e[2]]; if (q * f > 0) s.quad(n, o, e, m, fine); else s.quad(o, n, m, e, fine); } }
}
/** A hanging: `w` wide, from `top` down to `foot`, ending in a point, seen from both sides if `both`. */
export function hanging(s: Works, x: number, top: number, foot: number, z: number, w: number, both = false) {
  const tip = foot + w * 0.42, f = 1; s.ink('cloth', RED).quad([x - w / 2, tip, z], [x + w / 2, tip, z], [x + w / 2, top, z], [x - w / 2, top, z], 1.6); s.quad([x - w / 2, tip, z], [x, foot, z], [x, foot, z], [x + w / 2, tip, z], 2);
  s.ink('cloth', INK); for (const q of [-1, 1]) for (const k of both ? [0.03, -0.03] : [0.03]) s.quad([x + q * w * 0.43 - w * 0.03, tip, z + k], [x + q * w * 0.43 + w * 0.03, tip, z + k], [x + q * w * 0.43 + w * 0.03, top, z + k], [x + q * w * 0.43 - w * 0.03, top, z + k], 1.6);
  const r = w * 0.37, n = Math.max(1, Math.round((top - foot) / (w * 3.4))); for (let i = 0; i < n; i++) { const y = top - ((top - tip) * (i + 0.5)) / n; emblem(s, x, y, z + 0.08, r, f); if (both) emblem(s, x, y, z - 0.08, r, -1); }
}
/** Him, but better: 128 metres of him, on a plinth, looking over everybody at something that is not there. His head is made separately, for transport. */
export function colossus(s: Works, at: THREE.Vector3, tall: number) {
  const k = tall / 2.5, C: Rgb = [0.2, 0.185, 0.17], b = (a: [number, number, number], c: [number, number, number], r: number, q = r) => s.rod(a, c, r, q, 14);
  const body = () => { s.ink('plaster', C);
    for (const q of [-1, 1]) { b([q * 0.16, 0, 0.05], [q * 0.15, 0.5, 0], 0.1, 0.13); b([q * 0.15, 0.5, 0], [q * 0.11, 0.98, 0], 0.17, 0.14); s.ball(q * 0.16, 0.06, 0.14, 0.13, 12, 0.6); }
    s.at(0, 0.9, 0, () => s.lathe([[0.25, 0], [0.24, 0.1], [0.3, 0.42], [0.35, 0.6], [0.2, 0.74], [0.11, 0.78]], 20)); s.ink('brass', GILT).at(0, 0.98, 0, () => s.lathe([[0.27, 0], [0.27, 0.07]], 20)); s.ink('plaster', C);
    b([0.33, 1.5, 0], [0.56, 1.24, -0.06], 0.1, 0.08); b([0.56, 1.24, -0.06], [0.27, 1.02, 0.12], 0.08, 0.06); b([-0.33, 1.5, 0], [-0.44, 1.2, 0.2], 0.1, 0.08); b([-0.44, 1.2, 0.2], [-0.12, 1.32, 0.36], 0.08, 0.06); s.ball(-0.1, 1.33, 0.36, 0.08, 10);
    s.sheet(14, 8, (i, j) => { const u = i / 14 - 0.5, v = j / 8; return [u * (0.7 + v * 0.75), 1.55 - v * 1.42, -0.2 - v * 0.42 - 0.06 * Math.sin(u * 30) * v]; }); };
  s.at(at.x, at.y, at.z, () => body(), 0, 0, 0, k);
}
/** Only the head: it is not as well fixed on as it looks. */
export function fallenHead(s: Works, k: number) { s.at(0, -1.9 * k, 0, () => { const w = s; w.ink('plaster', [0.2, 0.185, 0.17]).ball(0, 1.9, 0, 0.17, 20, 1.2); w.ball(0, 1.77, 0.13, 0.115, 16, 0.8); w.ball(0, 1.76, 0.24, 0.1, 16, 0.82); w.at(0, 1.92, 0.17, () => w.box(0, -0.05, 0, 0.05, 0.1, 0.09)); for (const q of [-1, 1]) { w.at(q * 0.07, 1.965, 0.15, () => w.box(0, 0, 0, 0.1, 0.03, 0.07), 0, 0, -q * 0.16); w.ink('plaster', INK).ball(q * 0.07, 1.92, 0.155, 0.024, 8); w.ink('plaster', [0.2, 0.185, 0.17]); } w.ink('brass', GILT).at(0, 2.02, 0, () => w.lathe([[0.19, 0], [0.19, 0.06]], 24)); w.ink('plaster', [0.2, 0.185, 0.17]).at(0, 2.07, -0.02, () => w.lathe([[0.2, 0], [0.33, 0.16], [0.3, 0.24], [0.01, 0.28]], 24), 0, -0.12); w.at(0, 2.03, 0.13, () => w.box(0, -0.02, 0.06, 0.3, 0.025, 0.2), 0, 0.25); }, 0, 0, 0, k); }

/** All of it that stands still. `over` is once he has gone: the hangings are down and so is he. */
export function* ground(s: Stage, over: boolean): Generator<void> {
  const lamp = (x: number, y: number, z: number, r: number, c: Rgb) => s.glow(x, y, z, r, c);
  // The floor: slabs you could land on, a pale road up the middle, and a line for everybody's toes.
  s.ink('plaster', [0.17, 0.162, 0.158]); for (let x = -HALF; x < HALF; x += 24.4) for (let z = WALL.z; z < SOUTH; z += 23) s.quad([x, 0, z + 23], [x + 24.4, 0, z + 23], [x + 24.4, 0, z], [x, 0, z], 5); s.ink('plaster', [0.05, 0.048, 0.048]); for (let x = -HALF; x <= HALF; x += 6.1) s.quad([x - 0.05, 0.008, SOUTH], [x + 0.05, 0.008, SOUTH], [x + 0.05, 0.008, WALL.z], [x - 0.05, 0.008, WALL.z], 12); for (let z = WALL.z; z <= SOUTH; z += 5.75) s.quad([-HALF, 0.008, z + 0.05], [HALF, 0.008, z + 0.05], [HALF, 0.008, z - 0.05], [-HALF, 0.008, z - 0.05], 12);
  s.ink('plaster', [0.36, 0.34, 0.31]).quad([-9, 0.012, SOUTH], [9, 0.012, SOUTH], [9, 0.012, STEPS.z0], [-9, 0.012, STEPS.z0], 4); s.ink('plaster', [0.42, 0.01, 0.016]); for (const q of [-1, 1]) s.quad([q * 10 - 0.5, 0.014, SOUTH], [q * 10 + 0.5, 0.014, SOUTH], [q * 10 + 0.5, 0.014, STEPS.z0], [q * 10 - 0.5, 0.014, STEPS.z0], 5); yield;
  // Round the edge: a wall, and past it a very long way down.
  s.ink('plaster', STONE); for (const q of [-1, 1]) s.solid(q * HALF, 0, (WALL.z + SOUTH) / 2, 3, 3.2, SOUTH - WALL.z, 6); s.solid(-66, 0, SOUTH, 110, 3.2, 3, 6); s.solid(66, 0, SOUTH, 110, 3.2, 3, 6);
  // The gate: two slabs, a third across, and the mark over it.
  for (const q of [-1, 1]) s.solid(q * 14, 0, SOUTH - 1, 9, 30, 7, 3); s.box(0, 24, SOUTH - 1, 37, 8, 8, 3); s.wall(0, 0, SOUTH + 1, 20, 30, 1); if (!over) { emblem(s, 0, 28, SOUTH - 5.2, 5.2, -1, 'plaster'); for (const q of [-1, 1]) s.at(q * 14, 0, 0, () => hanging(s, 0, 23, 5, SOUTH - 4.7, 5.6), 0); }
  s.ink('lamp', [0.5, 0.75, 1.3]).box(0, 0.05, SOUTH - 1, 17, 22, 0.3, 4); lamp(0, 8, SOUTH - 8, 30, [9, 13, 20]); yield;
  // Tiers for the public.
  for (const q of [-1, 1]) for (let i = 0; i < TIERS.n; i++) { const x = q * (TIERS.x + (i + 0.5) * TIERS.back), h = (i + 1) * TIERS.up; s.ink('plaster', i % 2 ? STONE : [0.105, 0.1, 0.1]); s.box(x, 0, (TIERS.z0 + TIERS.z1) / 2, TIERS.back, h, TIERS.z1 - TIERS.z0, 7); } for (const q of [-1, 1]) { s.wall(q * (TIERS.x + 15), 0, (TIERS.z0 + TIERS.z1) / 2, 30, 12, TIERS.z1 - TIERS.z0); s.ink('cloth', over ? [0.1, 0.09, 0.08] : RED).quad(...(q > 0 ? [[TIERS.x - 0.1, 0.1, TIERS.z0], [TIERS.x - 0.1, 0.1, TIERS.z1], [TIERS.x - 0.1, 1.5, TIERS.z1], [TIERS.x - 0.1, 1.5, TIERS.z0]] : [[-TIERS.x + 0.1, 0.1, TIERS.z1], [-TIERS.x + 0.1, 0.1, TIERS.z0], [-TIERS.x + 0.1, 1.5, TIERS.z0], [-TIERS.x + 0.1, 1.5, TIERS.z1]]) as [[number, number, number], [number, number, number], [number, number, number], [number, number, number]], 6); }
  yield;
  // Masts down the avenue, and a fire at the foot of every other one.
  for (let i = 0; i < 9; i++) for (const q of [-1, 1]) { const z = -40 + i * 20.5, x = q * 15; s.ink('plaster', STONE).solid(x, 0, z, 2, 1.4, 2, 2); s.ink('brass', GILT).rod([x, 1.4, z], [x, 27, z], 0.16, 0.12, 8); s.ball(x, 27.4, z, 0.5, 10); if (!over) { s.rod([x - 2.6, 25.6, z], [x + 2.6, 25.6, z], 0.09, 0.09, 6); hanging(s, x, 25.5, 9.5, z, 4.8, true); } if (i % 2) lamp(x, 4.5, z, 17, over ? [10, 8, 5.5] : [26, 13, 5]); } yield;
  // The steps, the stage and what is under it.
  for (let i = 0; i < STEPS.n; i++) { const d = (STEPS.z0 - STEPS.z1) / STEPS.n, z = STEPS.z0 - (i + 0.5) * d, h = ((i + 1) * STAGE.y) / STEPS.n; s.ink('plaster', i % 2 ? [0.17, 0.165, 0.16] : [0.15, 0.145, 0.14]).solid(0, 0, z, STEPS.w, h, d + 0.02, 4); s.ink('cloth', RED).quad([-4, h + 0.012, z + d / 2], [4, h + 0.012, z + d / 2], [4, h + 0.012, z - d / 2], [-4, h + 0.012, z - d / 2], 4); s.quad([-4, h - STAGE.y / STEPS.n, z + d / 2 + 0.03], [4, h - STAGE.y / STEPS.n, z + d / 2 + 0.03], [4, h, z + d / 2 + 0.03], [-4, h, z + d / 2 + 0.03], 4); }
  const w = STAGE.x, zm = (STAGE.z0 + STAGE.z1) / 2, l = STAGE.z0 - STAGE.z1; s.ink('plaster', STONE); s.solid(-26, 0, zm, 68, STAGE.y, l, 5); s.solid(w / 2 + 4, 8, zm, w - 8, STAGE.y - 8, l, 5); s.solid(w / 2 + 4, 0, STAGE.z0 - 1.5, w - 8, 8, 3, 4); s.solid(w / 2 + 4, 0, STAGE.z1 + 1.5, w - 8, 8, 3, 4);
  for (const [a, b] of [[STAGE.z1, -101.4], [-98.6, STAGE.z0]] as const) s.solid(w - 0.5, 0, (a + b) / 2, 1, 8, b - a, 4); s.ink('lamp', [1.4, 1, 0.6]).box(w + 0.1, 3.3, -100, 0.2, 0.25, 1.4, 2); lamp(w + 3, 4.4, -99, 17, [22, 15, 9]); s.ink('plaster', STONE).box(w - 0.5, 3, -100, 1, 5, 2.8, 2); s.wall(w - 0.5, 3, -100, 1, 5, 2.8);
  s.ink('wood', [0.2, 0.13, 0.08]).quad([-w, STAGE.y + 0.012, STAGE.z0], [w, STAGE.y + 0.012, STAGE.z0], [w, STAGE.y + 0.012, STAGE.z1], [-w, STAGE.y + 0.012, STAGE.z1], 5); s.ink('brass', GILT).box(0, STAGE.y - 0.5, STAGE.z0 + 0.06, w * 2, 0.4, 0.2, 5);
  for (const q of [-1, 1]) { if (!over) for (const x of [28, 40, 52]) hanging(s, q * x, STAGE.y - 0.8, 1.2, STAGE.z0 + 0.35, 5); s.ink('plaster', STONE).solid(q * 24, 0, -64, 4, 15, 28, 4); lamp(q * 24, 17, -52, 24, over ? [9, 7, 5] : [34, 16, 6]); s.wall(q * 41, STAGE.y, STAGE.z0, 38, 1.1, 0.3); s.ink('brass', GILT).box(q * 41, STAGE.y + 1, STAGE.z0, 38, 0.12, 0.16, 5); s.wall(q * w, STAGE.y, zm, 0.4, 1.1, l); s.box(q * w, STAGE.y + 1, zm, 0.16, 0.12, l, 5); } yield;
  // His own small platform, and the wall behind it all, with room for two of him and one of the mark.
  s.ink('plaster', [0.2, 0.19, 0.18]).solid(0, STAGE.y, -85, 9, 0.6, 7, 2); s.solid(0, STAGE.y + 0.6, -84.6, 6, 0.6, 5, 2); s.ink('cloth', RED).box(0, STAGE.y + 1.2, -84.6, 5.4, 0.015, 4.6, 2);
  s.ink('plaster', INK).solid(0, 0, WALL.z, 150, WALL.h, 4, 6); s.ink('plaster', STONE); for (const x of [-75, -60, -14.6, 14.6, 60, 75]) s.box(x, 0, WALL.z + 1.5, 4, WALL.h + (Math.abs(x) < 20 ? 14 : -4), 6, 5); for (const q of [-1, 1]) for (let i = 0; i < 4; i++) s.solid(q * (84 + i * 11), 0, WALL.z, 11, WALL.h - 10 - i * 11, 4, 6);
  if (!over) { hanging(s, 0, 70, 15, WALL.z + 2.6, 21); for (const q of [-1, 1]) hanging(s, q * 67.5, 58, 12, WALL.z + 2.6, 9.5); } else emblem(s, 6, 13.2, -99, 7, 1);
  for (const q of [-1, 1]) { s.ink('brass', GILT); for (const y of [19.4, 45.6]) s.box(q * 37, y, WALL.z + 2.6, 36, 0.8, 0.8, 5); lamp(q * 30, 16, -104, 26, [20, 11, 6]); } lamp(0, 24, -98, 32, over ? [8, 7, 6] : [30, 21, 13]); yield;
  // Him, in stone, behind.
  if (!over) for (const q of [-1, 1]) { lamp(q * 34, 74, -118, 62, [120, 84, 60]); lamp(q * 20, 118, -124, 46, [90, 74, 60]); }
  s.ink('plaster', STONE).box(STATUE.x, -4, STATUE.z, 74, 12, 50, 6); colossus(s, STATUE, TALL); yield;
  // Backstage: where the straightness is kept up.
  s.ink('wood', [0.16, 0.11, 0.065]).quad([BACK.x0, 0.02, BACK.z1], [BACK.x1, 0.02, BACK.z1], [BACK.x1, 0.02, BACK.z0], [BACK.x0, 0.02, BACK.z0], 4); s.ink('wood', [0.16, 0.1, 0.055]); for (let i = 0; i < 9; i++) { const x = BACK.x0 + 3 + i * 6; s.box(x, 7.4, zm, 0.4, 0.6, l, 6); if (i % 2) for (const z of [-90, -106]) { s.solid(x, 0, z, 0.4, 7.6, 0.4, 3); s.bar([x, 5.6, z], [x + 1.6, 7.4, z], 0.2); s.bar([x, 5.6, z], [x - 1.6, 7.4, z], 0.2); } }
  for (const [x, z] of [[17, -103], [30, -92], [43, -104], [53, -94], [31, -108]] as const) s.hanging(x, 4.1, z, 3.4, 2.6, [0.3, 0.02, 0.02]);
}

const r0 = new Rng(0x57a6);
/** What is in the room under the stage. Points are the parade's own. */
export function props(s: Stage, desk: THREE.Vector3, glue: THREE.Vector3, crank: THREE.Vector3, lift: THREE.Vector3) {
  s.set(desk.x, 0, desk.z, () => { s.ink('wood', [0.2, 0.12, 0.06]).solid(0, 0, 0, 3, 0.9, 1.1); s.ink('paper', [0.75, 0.72, 0.62]).at(-0.5, 0.92, 0.1, () => s.box(0, 0, 0, 0.5, 0.05, 0.7), 0.2); s.at(0.4, 0.92, 0.05, () => s.box(0, 0, 0, 0.5, 0.14, 0.7), -0.1); s.banker(1.1, 0.9, 0.1, 0.4); s.ink('brass', INK).box(0, 1.2, -0.35, 1.8, 1.05, 0.12); s.ink('lamp', [0.1, 0.45, 0.25]).box(0, 1.28, -0.27, 1.66, 0.88, 0.02); s.ink('lamp', [1.2, 1.6, 1.3]); for (let i = 0; i < 6; i++) s.box(-0.1 + (i % 3) * 0.06, 1.38 + i * 0.12, -0.255, 1.1 + ((i * 7) % 4) * 0.1, 0.035, 0.01); });
  // Chins, on stands, in the order they will be needed.
  s.set(glue.x, 0, glue.z, () => { s.ink('wood', [0.17, 0.1, 0.05]).solid(0, 0, 0, 4.4, 0.95, 0.9); s.box(0, 1.75, -0.25, 4.4, 0.06, 0.45); for (const q of [-2.1, 2.1]) s.box(q, 0.95, -0.25, 0.08, 0.85, 0.45); for (let i = 0; i < 9; i++) { const x = -1.8 + (i % 5) * 0.9, y = i < 5 ? 0.95 : 1.81, k = r0.range(0.8, 1.2); s.ink('wood', [0.3, 0.2, 0.1]).at(x, y, -0.1, () => s.lathe([[0.12, 0], [0.12, 0.03], [0.03, 0.05], [0.03, 0.2]], 10)); s.ink('plaster', SKIN).ball(x, y + 0.28, -0.1, 0.13 * k, 12, 0.8); s.ball(x, y + 0.27, 0.02, 0.11 * k, 12, 0.8); } s.ink('glass', [0.4, 0.3, 0.05]).at(1.75, 0.95, 0.15, () => s.lathe([[0.14, 0], [0.14, 0.3], [0.06, 0.38], [0.06, 0.46]], 12)); });
  s.set(crank.x, 0, crank.z, () => { s.ink('brass', [0.2, 0.2, 0.22]).solid(0, 0, 0, 1.6, 1.7, 0.7); s.ink('lamp', [1.4, 0.2, 0.1]).ball(-0.5, 1.45, -0.37, 0.07, 8); s.ink('lamp', [0.2, 1.2, 0.3]).ball(-0.25, 1.45, -0.37, 0.07, 8); s.ink('brass', GILT).at(0.1, 0.9, -0.38, () => s.lathe([[0.42, 0], [0.42, 0.05], [0.36, 0.05], [0.36, 0]], 24), 0, -Math.PI / 2); s.ink('brass', [0.3, 0.3, 0.32]).rod([0.6, 1.7, 0], [2.6, 7.4, 0], 0.18, 0.18, 8); });
  s.set(lift.x, 0, lift.z, () => { s.ink('wood', [0.22, 0.14, 0.07]).box(0, 0.02, 0, 2.6, 0.14, 2.6); s.ink('brass', GILT); for (const a of [-1.25, 1.25]) for (const b of [-1.25, 1.25]) s.rod([a, 0, b], [a, 7.6, b], 0.05, 0.05, 6); });
  // Spare capes, spare flags, and boxes of medals.
  for (let i = 0; i < 6; i++) s.at(46 + i * 1.5, 0, -112.6, () => { s.ink('brass', GILT).rod([-0.7, 2.6, 0], [0.7, 2.6, 0], 0.03, 0.03, 5); s.ink('cloth', i % 2 ? INK : RED).sheet(8, 5, (a, b) => [(a / 8 - 0.5) * (0.7 + b * 0.09), 2.6 - b * 0.44, 0.08 * Math.sin(a * 2.2)]); });
  for (const [x, z, k] of [[56, -108, 1.4], [56.6, -105.6, 1], [44, -86, 1.5], [46.4, -85.6, 1.1], [12, -92, 1.5], [12.4, -89.6, 1.1], [24, -112, 1.2]] as const) s.set(x, 0, z, () => { s.ink('wood', [0.24, 0.15, 0.08]).solid(0, 0, 0, k, k, k); s.ink('brass', GILT).box(0, k * 0.6, k / 2, k * 0.4, k * 0.12, 0.03); }, r0.range(-0.4, 0.4));
}

/** One of the public, arms up, with something to wave. Cheap: there are two thousand of them and they are having the time of their lives. */
export function fan(s: Works, flag: boolean) {
  s.ink('cloth', [1, 1, 1]); for (const q of [-1, 1]) { s.bar([q * 0.1, 0, 0], [q * 0.1, 0.85, 0], 0.15); } s.hexa([[-0.2, 0.82, 0.13], [0.2, 0.82, 0.13], [0.2, 0.82, -0.13], [-0.2, 0.82, -0.13], [-0.25, 1.45, 0.13], [0.25, 1.45, 0.13], [0.25, 1.45, -0.13], [-0.25, 1.45, -0.13]], 9);
  s.bar([-0.25, 1.4, 0], [-0.42, 1.95, 0.08], 0.1); s.bar([0.25, 1.4, 0], [0.4, 1.95, 0.08], 0.1); s.ink('plaster', [0.45, 0.28, 0.2]).box(0, 1.5, 0, 0.2, 0.26, 0.22, 9); for (const x of [-0.43, 0.41]) s.box(x, 1.93, 0.08, 0.1, 0.12, 0.1, 9); s.ink('plaster', [0.06, 0.035, 0.02]).box(0, 1.68, -0.03, 0.23, 0.12, 0.25, 9);
  if (flag) { s.ink('wood', [0.4, 0.3, 0.2]).bar([0.41, 1.9, 0.1], [0.44, 2.9, 0.1], 0.03); s.ink('lamp', [0.13, 0.002, 0.005]).quad([0.44, 2.4, 0.1], [1.12, 2.4, 0.1], [1.12, 2.88, 0.1], [0.44, 2.88, 0.1], 9); s.ink('lamp', [0.003, 0.003, 0.004]).quad([0.6, 2.64, 0.11], [0.78, 2.46, 0.11], [0.96, 2.64, 0.11], [0.78, 2.82, 0.11], 9); }
}

/** Lights that go up for ever. They do not light anything: the idea is that everybody should feel small. */
export function beams(list: readonly { x: number; y: number; z: number; w: number; tilt?: number }[], up: number, k: THREE.IUniform, lost: THREE.IUniform, t: THREE.IUniform): THREE.Mesh {
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = list.length;
  g.setAttribute('aB', new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap((b) => [b.x, b.y, b.z, b.w])), 4)); g.setAttribute('aP', new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap((b, i) => [(i * 0.618) % 1, b.tilt ?? 0])), 2));
  const m = new THREE.Mesh(g, glowMat({ uK: k, uLost: lost, uT: t, uUp: { value: up } }, 'attribute vec4 aB; attribute vec2 aP; uniform float uLost, uT, uUp; varying vec3 vQ;', `
    vec3 a = normalize(vec3(sin(uT * 0.11 + aP.x * 40.0) * 0.05 - sign(aB.x) * aP.y, 1.0, cos(uT * 0.13 + aP.x * 31.0) * 0.05)); vec3 w = normalize(vec3(sin(uT * (0.7 + aP.x) + aP.x * 50.0), 0.25 + 0.5 * aP.x, cos(uT * (0.9 - aP.x * 0.5) + aP.x * 70.0))); a = normalize(mix(a, w, uLost * 0.8));
    vec3 A = (modelViewMatrix * vec4(aB.xyz, 1.0)).xyz, D = normalize(mat3(modelViewMatrix) * a), p = A + D * uUp * position.y, s = normalize(cross(D, normalize(p + vec3(1e-3)))); p += s * position.x * aB.w * (1.0 + position.y * uUp / (aB.w * 26.0)); vQ = vec3(position.xy, abs(dot(D, normalize(p)))); gl_Position = projectionMatrix * vec4(p, 1.0);`,
    'uniform float uK; varying vec3 vQ;', 'float e = max(0.0, 1.0 - vQ.x * vQ.x), f = max(0.0, 1.0 - vQ.y); gl_FragColor = vec4(vec3(0.62, 0.74, 1.0) * uK * e * e * f * f * (0.22 + 1.6 * exp(-vQ.y * 34.0)) * (1.0 - 0.6 * vQ.z), 1.0);'));
  m.frustumCulled = false; m.renderOrder = 4; return m;
}
export const BEAMS = Array.from({ length: 46 }, (_, i) => { const a = (i / 46) * TAU, x = Math.cos(a) * 136, z = 16 + Math.sin(a) * 172; return { x, y: -4, z, w: 2.4 }; });
export type { Lamp };

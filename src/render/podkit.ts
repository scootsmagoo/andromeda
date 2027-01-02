import { TAU, lerp, type Rgb } from '../core/math';
import type { Rng } from '../core/rng';
import type { Spark } from './colonykit';
import { cloth, type Look } from './openkit';
import { K, type Kit, type Prof } from './stationkit';

/** Things that fell out of ships on purpose. */

/** A pod, or a crate with a parachute, nose in the ground and hatch along +z. */
export function drawPod(k: Kit, r: Rng, L: Look, crate: boolean, air: boolean, lean: number, sparks: Spark[]) {
  const body: Rgb = crate ? [0.3, 0.28, 0.23] : [0.46, 0.45, 0.42];
  k.at(0, 0, 0, () => {
    k.fine = 3;
    if (crate) {
      k.mat(body, K.box, 3).box(0, 0, 0, 1.9, 1.5, 1.9, 0.08); k.fine = 1; k.mat(L.trim, K.metal, 1);
      for (const s of [-1, 1]) { k.box(s * 0.6, -0.02, 0, 0.12, 1.55, 1.96, 0.02); k.box(0, 0.7, s * 0.97, 1.96, 0.12, 0.06, 0.02); }
      k.mat(L.steel); for (const s of [-1, 1]) for (const t of [-1, 1]) { k.rod([s * 0.9, 1.45, t * 0.9], [0, 2.1, 0], 0.02, 4); k.box(s * 0.92, -0.1, t * 0.92, 0.26, 0.3, 0.26, 0.04); }
      k.glow([1, 0.6, 0.12], 5).ball(0, 1.58, 0, 0.09, 8);
    } else {
      // A bell, scorched at the bottom, with a door, a window and handholds for people with no time.
      const prof: Prof[] = [[0, -0.25], [0.8, -0.12], [1.22, 0.12], [1.28, 0.3], [1.1, 1.5], [0.82, 2.1], [0.55, 2.35], [0.5, 2.62], [0, 2.7]];
      k.mat(body, K.hull, r.next() * 9).lathe(prof, 28, { crease: 0.5 }); k.fine = 1;
      k.mat([0.06, 0.05, 0.045], K.leaf).lathe([[0.82, -0.1], [1.24, 0.12], [1.3, 0.3], [1.27, 0.46]], 28); k.mat(L.trim, K.metal, 2).lathe([[1.17, 1.2], [1.13, 1.42]], 28);
      k.at(0, 0.45, 1.17, () => { k.mat(L.dark).box(0, 0, 0, 0.98, 1.36, 0.12, 0.04); k.mat(L.trim, K.metal, 3).box(0, 0.05, 0.03, 0.84, 1.24, 0.12, 0.05); k.mat([0.02, 0.025, 0.03], K.glass).box(0, 0.82, 0.095, 0.4, 0.26, 0.02, 0.02); k.mat(L.steel).box(0.3, 0.5, 0.1, 0.06, 0.26, 0.06, 0.015); }, 0, -0.15);
      for (const a of [1.2, -1.2, Math.PI]) k.at(Math.sin(a) * 1.05, 1.15, Math.cos(a) * 1.05, () => { k.mat(L.dark).box(0, 0, 0.02, 0.44, 0.44, 0.12, 0.05); k.mat([0.02, 0.025, 0.03], K.glass).box(0, 0.07, 0.07, 0.3, 0.3, 0.03, 0.03); }, a, -0.15);
      k.mat(L.steel); for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + 0.78; k.bar([Math.cos(a) * 1.2, 0.3, Math.sin(a) * 1.2], [Math.cos(a) * 1.75, -0.35, Math.sin(a) * 1.75], 0.1); }
      k.glow([1, 0.3, 0.08], 5).ball(0, 2.76, 0, 0.09, 8);
    }
  }, 0, lean, lean * 0.4);
  sparks.push({ x: Math.sin(lean) * 0.5, y: crate ? 1.7 : 2.7, z: Math.sin(lean) * 1.6, s: 2, c: [2.2, 0.8, 0.2], k: 1.2 });
  // The parachute, which has done its job and lain down.
  if (air) k.at(0.4, 0.25, -5.2, () => { k.mat(L.trim, K.leaf, 2); cloth(k, 26, 9, (u, v) => { const a = u * TAU, R = 0.15 + v * 3.1 * (1 + 0.13 * Math.sin(a * 5 + 1)); return [Math.cos(a) * R, 0.1 + 0.55 * Math.pow(Math.max(0, Math.sin(v * Math.PI)), 0.8) * (0.45 + 0.55 * Math.sin(a * 4 + v * 5) ** 2) - 0.12 * v, -Math.sin(a) * R * 0.75]; }); k.mat([0.35, 0.33, 0.28]); for (let i = 0; i < 7; i++) { const x = lerp(-2, 2, i / 6); k.rod([x, 0.12, 1.9], [-0.4 + x * 0.1, 1.9, 4.6], 0.01, 3); } });
}
/** Where somebody walked, one foot and then the other. */
export function drawPrints(k: Kit, trail: readonly { x: number; z: number }[], ground: (x: number, z: number) => number, soil: Rgb) {
  k.mat([soil[0] * 0.34, soil[1] * 0.34, soil[2] * 0.36], K.leaf);
  for (let i = 1; i < trail.length; i++) {
    const p = trail[i]!, q = trail[i - 1]!, l = Math.hypot(p.x - q.x, p.z - q.z) || 1, dx = (p.x - q.x) / l, dz = (p.z - q.z) / l, s = i % 2 ? 0.13 : -0.13, cx = p.x + dz * s, cz = p.z - dx * s;
    const at = (a: number, b: number): [number, number, number] => { const x = cx + dx * a + dz * b, z = cz + dz * a - dx * b; return [x, ground(x, z) + 0.035, z]; };
    for (const [a, h, w] of [[0.05, 0.1, 0.062], [-0.11, 0.05, 0.05]] as const) k.quad(at(a - h, w), at(a + h, w * 0.85), at(a + h, -w * 0.85), at(a - h, -w));
  }
}

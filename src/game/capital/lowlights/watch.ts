import * as THREE from 'three';
import type { Rgb } from '../../../core/math';
import { Rng } from '../../../core/rng';
import { K, Kit } from '../../../render/stationkit';
import type { Soul } from '../../places/open';

/** The patrol car, wherever it is: planet axes. Everybody in the ward has an eye on it, and the other on a newspaper. */
export const PATROL = { at: new THREE.Vector3(), on: false };
/** How dark it is over a place, 0 by day to 1. */
export const darkAt = (up: THREE.Vector3, sun: THREE.Vector3) => Math.max(0, Math.min(1, 0.55 - up.dot(sun) * 3.2));
export type Do = NonNullable<Soul['act']>;
/** What people do in the street. Right hand, left hand, crouch, lean, twist, limp; they face -z. */
export const DOES = {
  guard: ((A, o, t) => { A.set([-0.1, 1.18, -0.24, 1, 0.1, 1.12, -0.26, 1, 0, -0.04, 0.12 * Math.sin(t * 0.4), 0], o); }) as Do,
  read: ((A, o, t) => { A.set([0.24, 1.36, -0.36, 1, -0.24, 1.36, -0.36, 1, 0, 0.06, 0.02 * Math.sin(t), 0], o); }) as Do,
  sway: ((A, o, t, s) => { const q = Math.sin(t * 2.0 + (s.seed % 3) * 0.3); A.set([0.56, 1.46, 0.02, 1, -0.56, 1.46, 0.02, 1, 0.04, -0.12 + 0.05 * q, 0.16 * q, 0.5], o); }) as Do,
  argue: ((A, o, t, s) => { const q = Math.sin(t * 5.3 + s.seed), w = Math.sin(t * 1.1 + s.seed) > 0 ? 1 : 0.15; A.set([0.28, 1.15 + 0.35 * w * (0.5 + 0.5 * q), -0.5, 1, -0.3, 1.0 + 0.2 * w * (0.5 - 0.5 * q), -0.3, 1, 0, 0.14 * w, 0.14 * q * w, 0], o); }) as Do,
  tout: ((A, o, t) => { const q = Math.sin(t * 1.7); A.set([0.7, 1.3 + 0.2 * q, -0.3, 1, -0.25, 1.1, -0.3, 0.8, 0, 0.06, -0.25 + 0.14 * q, 0], o); }) as Do,
  play: ((A, o, t) => { const q = t * 5.2; A.set([0.1 + 0.03 * Math.sin(q), 0.98 + 0.05 * Math.sin(q), -0.27, 1, -0.4, 1.2, -0.24, 1, 0, 0.1 + 0.05 * Math.sin(t * 2.6), 0.1 * Math.sin(t * 1.3), 0], o); }) as Do,
  hose: ((A, o, t) => { const q = Math.sin(t * 0.8); A.set([0.14 + 0.2 * q, 0.95, -0.5, 1, 0.0 + 0.18 * q, 0.9, -0.3, 1, 0, 0.12, 0.35 * q, 0], o); }) as Do,
  sweep: ((A, o, t) => { const q = Math.sin(t * 2.2); A.set([0.25 * q, 0.95, -0.42, 1, 0.18 * q - 0.1, 1.2, -0.26, 1, 0.05, 0.2, 0.25 * q, 0], o); }) as Do,
  slump: ((A, o) => { A.set([0.1, 1.24, -0.28, 1, -0.1, 1.24, -0.28, 1, 3, 0.4, 0, 0], o); }) as Do,
  queue: ((A, o, t, s) => { const q = Math.sin(t * 0.7 + s.seed); A.set([0.12, 1.05, -0.24, 0.9, -0.12, 1.02, -0.24, 0.9, 0.02, 0.05 + 0.04 * q, 0.3 * q, 0], o); }) as Do,
  cheer: ((A, o, t, s) => { const q = Math.sin(t * 4 + s.seed); A.set([0.4, 1.7 + 0.16 * q, -0.1, 1, -0.4, 1.7 - 0.16 * q, -0.1, 1, 0.05 + 0.05 * Math.abs(q), -0.1, 0.2 * q, 0], o); }) as Do,
} as const;
/** A newspaper, held up. Its middle is where the hands are, and it faces -z like its reader. */
export function newspaper(): Kit { const k = new Kit(); k.mat([0.55, 0.53, 0.47], K.leaf); for (const q of [-1, 1]) { k.quad([0, -0.26, 0], [q * 0.31, -0.26, 0.07], [q * 0.31, 0.26, 0.07], [0, 0.26, 0]); k.quad([0, 0.26, 0], [q * 0.31, 0.26, 0.07], [q * 0.31, -0.26, 0.07], [0, -0.26, 0]); } k.mat([0.07, 0.07, 0.07]); for (let i = 0; i < 9; i++) for (const q of [-1, 1]) k.box(q * 0.155, -0.2 + i * 0.045, 0.03, 0.24, i === 8 ? 0.03 : 0.012, 0.014); return k; }
/** A doorway with a curtain in it, a lamp over it and a light behind it: `a` is the way it faces. Gives back where its light is. */
export function doorway(k: Kit, x: number, y: number, z: number, a: number, c: Rgb, drape: Rgb = [0.3, 0.02, 0.05], w = 2, h = 2.9) {
  k.at(x, y, z, () => {
    k.glow(c, 1.5).box(0, 0, -0.1, w, h, 0.06); k.mat([0.07, 0.045, 0.04]); for (const s of [-1, 1]) k.box(s * (w / 2 + 0.14), 0, 0.06, 0.28, h + 0.1, 0.46, 0.02); k.box(0, h, 0.06, w + 0.56, 0.3, 0.46, 0.02); k.mat([0.5, 0.31, 0.1]).box(0, h + 0.3, 0.1, w + 0.8, 0.09, 0.6, 0.02);
    k.mat(drape, K.leaf); for (const s of [-1, 1]) for (let i = 0; i < 5; i++) { const q = s * (w / 2 - 0.1 - i * (w * 0.082)), lift = i * 0.07; k.rod([q - s * lift * 0.6, 0.04, 0.02], [q, h, 0.02], 0.13 - i * 0.004, 7, 0.1); }
    k.mat([0.07, 0.05, 0.05]).box(0, h + 0.39, 0.75, w + 1, 0.1, 1.5, 0.03); for (let i = 0; i < 7; i++) k.glow(i % 2 ? c : [1, 0.75, 0.45], 5).ball(-(w + 0.8) / 2 + ((w + 0.8) * i) / 6, h + 0.36, 1.46, 0.055, 6); k.mat([0.16, 0.13, 0.11]).box(0, 0, 0.35, w + 0.5, 0.09, 0.7, 0.02);
  }, a);
}
export const CLOTHS: readonly Rgb[] = [[0.05, 0.05, 0.06], [0.2, 0.05, 0.08], [0.1, 0.11, 0.19], [0.2, 0.15, 0.1], [0.14, 0.15, 0.11], [0.12, 0.03, 0.14], [0.3, 0.22, 0.08]];
export const dressed = (r: Rng) => ({ seed: r.seed(), cast: r.pick([0, 0, 1, 2, 3, 4]), cloth: r.pick(CLOTHS), trim: r.pick(CLOTHS), scale: r.range(0.93, 1.06) });
/** Readers: lends a newspaper to whoever has their hands up for one. */
export class Papers {
  private m: THREE.Mesh[] = [];
  constructor(private make: () => THREE.Mesh, private n: number) {}
  show(list: readonly Soul[]) { while (this.m.length < Math.min(this.n, list.length)) this.m.push(this.make()); this.m.forEach((q, i) => { const s = list[i]; q.visible = !!s; if (!s) return; q.position.set(s.pos.x + s.face.x * 0.38, s.pos.y + 1.4, s.pos.z + s.face.z * 0.38); q.rotation.y = Math.atan2(-s.face.x, -s.face.z); }); }
}

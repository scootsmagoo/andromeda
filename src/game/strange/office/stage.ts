import * as THREE from 'three';
import type { Rgb } from '../../../core/math';
import { Works, type Lamp, type Stuff } from '../../../render/strange/office-kit';
import { Ground, type Block } from './ground';

/** Builds a department: draws a thing and makes it solid in the same breath. */
export class Stage extends Works {
  readonly lamps: Lamp[] = []; private q: THREE.Matrix4[] = [new THREE.Matrix4()]; private turns: number[] = [0];
  constructor(readonly ground: Ground) { super(); }
  /** As `at`, but what is made solid inside it moves as well. Only ever turned about upright. */
  set(x: number, y: number, z: number, fn: () => void, turn = 0) { const m = this.q[this.q.length - 1]!.clone().multiply(new THREE.Matrix4().makeRotationY(turn).setPosition(x, y, z)); this.q.push(m); this.turns.push(this.turns[this.turns.length - 1]! + turn); this.at(x, y, z, fn, turn); this.q.pop(); this.turns.pop(); return this; }
  real(x: number, y: number, z: number) { return new THREE.Vector3(x, y, z).applyMatrix4(this.q[this.q.length - 1]!); }
  /** A box that is really there. */
  solid(x: number, y: number, z: number, w: number, h: number, l: number, step = 1.6): Block { this.box(x, y, z, w, h, l, step); return this.wall(x, y, z, w, h, l); }
  /** Only the being there. */
  wall(x: number, y: number, z: number, w: number, h: number, l: number): Block { const p = this.real(x, y, z); return this.ground.box(p.x, p.y, p.z, w, h, l, this.turns[this.turns.length - 1]!); }
  post(x: number, y: number, z: number, r: number, h: number): Block { const p = this.real(x, y, z); return this.ground.drum(p.x, p.y, p.z, r, h); }
  glow(x: number, y: number, z: number, r = 13, rgb: Rgb = [15, 10, 5.2], dark = false) { const p = this.real(x, y, z); this.lamps.push({ x: p.x, y: p.y, z: p.z, r, rgb, dark }); }
  dye(s: Stuff, c: Rgb, k = 1) { return this.ink(s, [c[0] * k, c[1] * k, c[2] * k]); }
  /** A green shade on a long cord, and the light under it. */
  hanging(x: number, y: number, z: number, cord = 40, k = 1, glass: Rgb = [0.05, 0.26, 0.13]) {
    this.at(x, y, z, () => { this.ink('brass', [0.5, 0.34, 0.12]).rod([0, 0.5, 0], [0, cord, 0], 0.018, 0.018, 4, false); this.ink('glass', glass).lathe([[0.62, 0], [0.56, 0.12], [0.34, 0.32], [0.12, 0.44], [0.07, 0.52]], 18); this.ink('lamp', [1.3, 0.95, 0.55]).ball(0, 0.08, 0, 0.13, 10); this.ink('paper', [0.7, 0.62, 0.45]).lathe([[0.6, 0.01], [0.33, 0.3], [0.1, 0.42]], 18); }); this.glow(x, y - 0.1, z, 15, [17 * k, 11.5 * k, 6 * k]);
  }
  /** Green shade, brass foot: for desks. */
  banker(x: number, y: number, z: number, turn = 0) { this.set(x, y, z, () => { this.ink('brass', [0.62, 0.42, 0.15]).lathe([[0.001, 0.03], [0.1, 0.03], [0.12, 0]], 14); this.rod([0, 0.02, 0], [0, 0.4, 0], 0.012, 0.012, 6); this.ink('glass', [0.05, 0.34, 0.16]).sheet(8, 6, (i, j) => { const a = -0.25 + (j / 6) * 2.1; return [(i / 8 - 0.5) * 0.42, 0.36 + Math.sin(a) * 0.1, Math.cos(a) * 0.12]; }); this.ink('lamp', [1.5, 1.05, 0.55]).rod([-0.15, 0.37, 0.02], [0.15, 0.37, 0.02], 0.02, 0.02, 6); this.glow(0, 0.3, 0.12, 5, [5, 3.6, 1.9]); }, turn); }
  /** Uprights and a rail, between two points at the same height. */
  rail(a: readonly [number, number, number], b: readonly [number, number, number], solid = true) {
    const dx = b[0] - a[0], dz = b[2] - a[2], l = Math.hypot(dx, dz), n = Math.max(1, Math.round(l / 1.3)); this.ink('brass', [0.62, 0.42, 0.15]); this.rod([a[0], a[1] + 1.05, a[2]], [b[0], b[1] + 1.05, b[2]], 0.035, 0.035, 8); this.rod([a[0], a[1] + 0.55, a[2]], [b[0], b[1] + 0.55, b[2]], 0.016, 0.016, 5); for (let i = 0; i <= n; i++) { const x = a[0] + (dx * i) / n, z = a[2] + (dz * i) / n; this.rod([x, a[1], z], [x, a[1] + 1.08, z], 0.022, 0.022, 6); this.ball(x, a[1] + 1.12, z, 0.045, 6); }
    if (solid) { const p = this.real((a[0] + b[0]) / 2, a[1], (a[2] + b[2]) / 2); this.ground.box(p.x, p.y, p.z, 0.12, 1.05, l, Math.atan2(dx, dz) + this.turns[this.turns.length - 1]!); }
  }
}

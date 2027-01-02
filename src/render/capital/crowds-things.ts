import * as THREE from 'three';
import type { Rgb } from '../../core/math';
import { Bone } from '../figure-pose';

/**
 * What people have with them. Each thing is a small geometry that knows which joint it goes with: `aFix` is the joint (-1 for the ground they
 * stand on) and whether it turns with the bone, as a hat does, or hangs upright whatever the hand does, as a bag does. `aTone`: a colour,
 * and 0 as it is, 1 in the owner's second colour, 2 in the owner's first, 3 alight.
 */
class Thing {
  P: number[] = []; N: number[] = []; T: number[] = []; F: number[] = []; I: number[] = []; private c: Rgb = [0.1, 0.1, 0.1]; private m = 0; private j = -1; private r = 0;
  on(joint: number, turns = false) { this.j = joint; this.r = turns ? 1 : 0; return this; }
  col(c: Rgb, mode = 0) { this.c = c; this.m = mode; return this; }
  geo(g: THREE.BufferGeometry, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)).setPosition(x, y, z)); const n = g.getAttribute('position').count, o = this.P.length / 3, a = g.getAttribute('position').array, b = g.getAttribute('normal').array;
    for (let i = 0; i < n * 3; i++) { this.P.push(a[i]!); this.N.push(b[i]!); } for (let i = 0; i < n; i++) { this.T.push(...this.c, this.m); this.F.push(this.j, this.r); } if (g.index) for (const i of g.index.array) this.I.push(o + i); else for (let i = 0; i < n; i++) this.I.push(o + i); g.dispose(); return this;
  }
  box(w: number, h: number, d: number, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) { return this.geo(new THREE.BoxGeometry(w, h, d), x, y, z, rx, ry, rz); }
  rod(r: number, h: number, x = 0, y = 0, z = 0, rx = 0, rz = 0, r2 = r, n = 5) { return this.geo(new THREE.CylinderGeometry(r2, r, h, n, 1), x, y, z, rx, 0, rz); }
  turn(pts: readonly (readonly [number, number])[], n = 10, x = 0, y = 0, z = 0, sz = 1, rx = 0) { const g = new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(...p)), n); if (sz !== 1) g.scale(1, 1, sz); return this.geo(g, x, y, z, rx); }
  ball(r: number, x: number, y: number, z: number, n = 7) { return this.geo(new THREE.SphereGeometry(r, n, Math.max(4, n - 2)), x, y, z); }
  done() { const g = new THREE.InstancedBufferGeometry(), a = (k: string, v: number[], n: number) => g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(v), n)); a('position', this.P, 3); a('normal', this.N, 3); a('aTone', this.T, 4); a('aFix', this.F, 2); g.setIndex(this.I); return g; }
}
const H = Bone.head, R = Bone.handR, BRASS: Rgb = [0.5, 0.32, 0.09], DARK: Rgb = [0.03, 0.028, 0.03], WOOD: Rgb = [0.2, 0.11, 0.05], LEATHER: Rgb = [0.13, 0.06, 0.03], PALE: Rgb = [0.5, 0.45, 0.36], RED: Rgb = [0.3, 0.02, 0.025];
/** The head's joint is at the top of the neck: the crown of it is some 0.19 higher, and the brow at 0.13. */
const MAKE: Record<string, (t: Thing) => void> = {
  // ---- on the head
  cap: (t) => { t.on(H, true).col([1, 1, 1], 2).turn([[0.1, 0.125], [0.112, 0.16], [0.1, 0.205], [0.05, 0.228], [0, 0.23]], 10, 0, 0, 0.012, 1.1).box(0.15, 0.012, 0.085, 0, 0.135, -0.13, 0.12); },
  bowler: (t) => { t.on(H, true).col([0.035, 0.03, 0.03]).turn([[0.155, 0.142], [0.15, 0.134], [0.104, 0.136], [0.108, 0.19], [0.082, 0.245], [0, 0.262]], 12, 0, 0, 0.008, 1.14).col([1, 1, 1], 1).turn([[0.109, 0.138], [0.11, 0.165]], 12, 0, 0, 0.008, 1.14); },
  brim: (t) => { t.on(H, true).col([0.52, 0.42, 0.24]).turn([[0.25, 0.118], [0.235, 0.128], [0.105, 0.145], [0.1, 0.22], [0.06, 0.24], [0, 0.24]], 12, 0, 0, 0.008, 1.05).col([1, 1, 1], 1).turn([[0.107, 0.146], [0.105, 0.175]], 12, 0, 0, 0.008, 1.05); },
  topper: (t) => { t.on(H, true).col([0.03, 0.025, 0.035]).turn([[0.17, 0.148], [0.165, 0.138], [0.102, 0.138], [0.098, 0.24], [0.11, 0.35], [0, 0.352]], 12, 0, 0, 0.008, 1.12).col([1, 1, 1], 1).turn([[0.104, 0.14], [0.103, 0.18]], 12, 0, 0, 0.008, 1.12); },
  wool: (t) => { t.on(H, true).col([1, 1, 1], 1).turn([[0.103, 0.1], [0.11, 0.135], [0.1, 0.2], [0.05, 0.24], [0, 0.245]], 9, 0, 0, 0.014, 1.12).ball(0.03, 0, 0.262, 0.014, 5); },
  hard: (t) => { t.on(H, true).col([0.62, 0.36, 0.04]).turn([[0.14, 0.128], [0.108, 0.138], [0.108, 0.19], [0.07, 0.238], [0, 0.25]], 10, 0, 0, 0.002, 1.2); },
  scarf: (t) => { t.on(H, true).col([1, 1, 1], 1).turn([[0.1, -0.04], [0.118, 0.04], [0.118, 0.13], [0.09, 0.2], [0, 0.226]], 10, 0, 0, 0.034, 1.0).box(0.1, 0.16, 0.03, 0, -0.06, 0.11, 0.25); },
  plume: (t) => { t.on(H, true).col([0.34, 0.03, 0.035]).turn([[0.118, 0.12], [0.11, 0.16], [0.104, 0.3], [0, 0.305]], 11, 0, 0, 0.008, 1.1).col(BRASS).turn([[0.12, 0.13], [0.116, 0.155]], 11, 0, 0, 0.008, 1.1).box(0.16, 0.012, 0.09, 0, 0.13, -0.13, 0.2).rod(0.035, 0.18, 0, 0.38, -0.06, 0, 0, 0.012); },
  // ---- in a hand
  bag: (t) => { t.on(R).col([1, 1, 1], 1).box(0.11, 0.25, 0.3, 0.01, -0.3, 0).col(DARK).rod(0.008, 0.2, 0.01, -0.1, 0.07, 0.3).rod(0.008, 0.2, 0.01, -0.1, -0.07, -0.3); },
  brief: (t) => { t.on(R).col(LEATHER).box(0.085, 0.28, 0.4, 0.01, -0.2, 0).col(BRASS).box(0.09, 0.025, 0.05, 0.01, -0.07, -0.1).box(0.09, 0.025, 0.05, 0.01, -0.07, 0.1); },
  shopping: (t) => { t.on(R).col(PALE).box(0.14, 0.32, 0.24, 0.02, -0.28, 0).col([0.1, 0.24, 0.06]).ball(0.07, 0.02, -0.1, 0.03, 5).col([0.5, 0.33, 0.14]).rod(0.025, 0.3, 0.02, -0.07, -0.06, 0.2); },
  umbrella: (t) => { t.on(R).col(DARK).rod(0.011, 0.98, 0, 0.4, 0).col([1, 1, 1], 1).turn([[0.6, 0.64], [0.52, 0.74], [0.34, 0.85], [0.14, 0.91], [0, 0.92]], 8).col([0.02, 0.02, 0.022]).turn([[0, 0.9], [0.34, 0.835], [0.595, 0.635]], 8); },
  parasol: (t) => { t.on(R).col(PALE).rod(0.009, 0.9, 0, 0.36, 0).col([1, 1, 1], 1).turn([[0.44, 0.66], [0.34, 0.76], [0.14, 0.83], [0, 0.84]], 12).col([0.5, 0.42, 0.34]).turn([[0, 0.82], [0.22, 0.79], [0.435, 0.655]], 12); },
  lantern: (t) => { t.on(R).col(WOOD).rod(0.011, 0.7, 0, 0.2, -0.1, -0.5).col([1, 0.55, 0.2], 3).ball(0.1, 0, 0.3, -0.3, 7).col(DARK).rod(0.04, 0.025, 0, 0.4, -0.3).rod(0.04, 0.025, 0, 0.2, -0.3); },
  slate: (t) => { t.on(R).col(DARK).box(0.075, 0.15, 0.012, -0.03, 0.05, -0.02, -0.5).col([0.5, 0.75, 1], 3).box(0.066, 0.135, 0.004, -0.03, 0.055, -0.012, -0.5); },
  paper: (t) => { t.on(R).col(PALE).box(0.3, 0.38, 0.006, -0.2, 0.05, -0.06, -0.35, 0.3).box(0.3, 0.38, 0.006, -0.46, 0.05, -0.06, -0.35, -0.3); },
  broom: (t) => { t.on(R).col(WOOD).rod(0.014, 1.5, -0.04, -0.2, -0.12, 0.24).col([0.42, 0.3, 0.1]).box(0.36, 0.16, 0.09, -0.04, -0.86, -0.29, 0.24); },
  flag: (t) => { t.on(R).col(BRASS).rod(0.016, 2.5, 0, 0.5, 0).ball(0.045, 0, 1.78, 0, 5).col([1, 1, 1], 1).box(0.02, 0.72, 1.05, 0, 1.32, 0.54); },
  wand: (t) => { t.on(R).col(BRASS).rod(0.014, 1.1, 0, 0.35, 0).ball(0.05, 0, 0.92, 0, 6); },
  brush: (t) => { t.on(R).col(WOOD).rod(0.014, 0.42, 0, 0.1, -0.1, -0.8).col([1, 1, 1], 1).box(0.1, 0.08, 0.1, 0, 0.26, -0.26, -0.8); },
  flower: (t) => { t.on(R).col([0.06, 0.2, 0.04]).rod(0.02, 0.24, 0, 0.1, -0.03).col([0.6, 0.08, 0.14]).ball(0.05, 0.03, 0.26, -0.03, 5).col([0.65, 0.5, 0.1]).ball(0.045, -0.04, 0.25, -0.05, 5).col([0.5, 0.45, 0.5]).ball(0.045, 0, 0.28, 0.02, 5); },
  balloon: (t) => { t.on(R).col(DARK).rod(0.003, 1.3, 0, 0.6, 0, 0, 0, 0.003, 3).col([1, 1, 1], 1).ball(0.17, 0, 1.4, 0, 9); },
  tuba: (t) => { t.on(R).col(BRASS).turn([[0.05, -0.5], [0.07, -0.2], [0.1, 0.1], [0.2, 0.34], [0.34, 0.44]], 12, -0.16, 0.14, 0.02).geo(new THREE.TorusGeometry(0.2, 0.045, 6, 12), -0.1, -0.14, 0).rod(0.016, 0.3, -0.1, 0.06, 0.1, 1.2); },
  trumpet: (t) => { t.on(R).col(BRASS).rod(0.014, 0.5, -0.08, 0, -0.1, 1.45).turn([[0.015, 0], [0.03, 0.1], [0.085, 0.16]], 9, -0.08, 0.03, -0.34, 1, -1.5).geo(new THREE.TorusGeometry(0.05, 0.012, 4, 8), -0.08, -0.05, -0.08, 0, 1.57); },
  // ---- on the trunk
  satchel: (t) => { t.on(Bone.hips, true).col(LEATHER).box(0.1, 0.22, 0.28, -0.24, -0.06, 0.04).on(Bone.chest, true).box(0.045, 0.66, 0.012, 0, 0.02, -0.15, 0.1, 0, 0.72); },
  pack: (t) => { t.on(Bone.chest, true).col([1, 1, 1], 1).box(0.3, 0.4, 0.16, 0, -0.02, 0.2).col(LEATHER).box(0.22, 0.14, 0.06, 0, -0.08, 0.3); },
  board: (t) => { t.on(Bone.chest, true).col(PALE).box(0.54, 0.86, 0.02, 0, -0.16, -0.2, -0.06).box(0.54, 0.86, 0.02, 0, -0.16, 0.22, 0.06).col(RED).box(0.4, 0.07, 0.008, 0, 0.1, -0.214, -0.06).box(0.4, 0.07, 0.008, 0, -0.06, -0.205, -0.06).box(0.28, 0.07, 0.008, -0.06, -0.22, -0.196, -0.06); },
  sash: (t) => { t.on(Bone.chest, true).col(RED).box(0.07, 0.66, 0.012, 0, 0.0, -0.155, 0.1, 0, 0.72); },
  // ---- on the ground with them
  tray: (t) => { t.on(-1).col(WOOD).box(0.56, 0.03, 0.36, 0, 1.08, -0.44).col([0.55, 0.3, 0.1]); for (let i = 0; i < 6; i++) t.ball(0.055, -0.2 + (i % 3) * 0.2, 1.13, -0.53 + (i > 2 ? 0.17 : 0), 5); t.col([1, 1, 1], 1).box(0.58, 0.11, 0.01, 0, 1.03, -0.62); },
  crate: (t) => { t.on(-1).col([0.32, 0.2, 0.09]).box(0.5, 0.36, 0.36, 0, 1.16, -0.44).col(WOOD).box(0.52, 0.05, 0.38, 0, 1.26, -0.44).box(0.52, 0.05, 0.38, 0, 1.06, -0.44); },
  trolley: (t) => { t.on(-1).col([1, 1, 1], 1).box(0.5, 0.56, 0.72, 0, 0.58, -0.84).col(DARK).box(0.54, 0.04, 0.78, 0, 0.29, -0.84).rod(0.014, 0.5, 0, 1.0, -0.43, 0, 1.57).rod(0.012, 0.3, 0.23, 0.9, -0.46, 0.3).rod(0.012, 0.3, -0.23, 0.9, -0.46, 0.3); for (const x of [-0.22, 0.22]) for (const z of [-0.55, -1.12]) t.rod(0.1, 0.05, x, 0.1, z, 0, 1.57, 0.1, 8); t.col([0.3, 0.2, 0.1]).box(0.3, 0.16, 0.3, 0.05, 0.94, -0.95).col([0.5, 0.42, 0.3]).box(0.18, 0.24, 0.2, -0.14, 0.97, -0.66); },
  drum: (t) => { t.on(-1).col([1, 1, 1], 1).rod(0.25, 0.3, 0, 0.86, -0.38, 0, 0, 0.25, 12).col(PALE).rod(0.255, 0.03, 0, 1.02, -0.38, 0, 0, 0.255, 12).col(BRASS).rod(0.262, 0.03, 0, 0.99, -0.38, 0, 0, 0.262, 12).rod(0.262, 0.03, 0, 0.72, -0.38, 0, 0, 0.262, 12); },
  camera: (t) => { t.on(-1).col(DARK).box(0.2, 0.26, 0.42, 0, 1.52, -0.44).rod(0.06, 0.16, 0, 1.52, -0.72, 1.57, 0, 0.08, 9).rod(0.1, 0.05, 0, 1.74, -0.34, 0, 1.57, 0.1, 10).rod(0.1, 0.05, 0, 1.74, -0.54, 0, 1.57, 0.1, 10); for (const [x, z] of [[0.32, -0.2], [-0.32, -0.2], [0, -0.85]] as const) t.col(WOOD).rod(0.018, 1.45, x / 2, 0.7, -0.44 + (z + 0.44) / 2, (z + 0.44) * -0.35, x * 0.7); },
  lute: (t) => { t.on(-1).col([0.42, 0.2, 0.07]).turn([[0, -0.05], [0.17, -0.04], [0.19, 0], [0.17, 0.045], [0, 0.05]], 12, 0.08, 1.04, -0.24, 1, 1.57).col(WOOD).rod(0.022, 0.6, -0.3, 1.16, -0.24, 0, 1.2); },
  easel: (t) => { t.on(-1).col(WOOD).box(0.6, 0.06, 0.06, 0, 0.9, -0.62).box(0.05, 1.7, 0.04, 0.24, 0.85, -0.66, 0.12).box(0.05, 1.7, 0.04, -0.24, 0.85, -0.66, 0.12).col(PALE).box(0.7, 0.55, 0.03, 0, 1.22, -0.64, 0.12); },
};
export type ThingId = 'cap' | 'bowler' | 'brim' | 'topper' | 'wool' | 'hard' | 'scarf' | 'plume' | 'bag' | 'brief' | 'shopping' | 'umbrella' | 'parasol' | 'lantern' | 'slate' | 'paper' | 'broom' | 'flag' | 'wand' | 'brush' | 'flower' | 'balloon' | 'tuba' | 'trumpet' | 'satchel' | 'pack' | 'board' | 'sash' | 'tray' | 'crate' | 'trolley' | 'drum' | 'camera' | 'lute' | 'easel';
export const THINGS = Object.keys(MAKE) as ThingId[];
/** Number of a thing, from 1: 0 is nothing. */
export const THING = Object.fromEntries(THINGS.map((k, i) => [k, i + 1])) as Record<ThingId, number>;
export const thing = (n: number) => { const t = new Thing(); MAKE[THINGS[n - 1]!]!(t); return t.done(); };
/** Big enough to be seen from up the street. */
export const TALL = new Set<number>((['umbrella', 'parasol', 'flag', 'lantern', 'balloon', 'trolley', 'board', 'tuba'] as const).map((k) => THING[k]));

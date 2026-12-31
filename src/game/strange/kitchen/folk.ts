import * as THREE from 'three';
import { damp, hex, type Rgb } from '../../../core/math';
import { ACT, Crowd, type Walkers } from '../../../render/crowd';
import type { StrangeCtx } from '../kit';
import { AT, PAL } from './build';
import { CM, Kit } from './kit3';

type V3 = THREE.Vector3; const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export type Who = 'pim' | 'marjoram' | 'bicarb' | 'tansy' | 'bobbin';
interface Body { id: Who; name: string; title: string; seed: number; cloth: Rgb; trim: Rgb; hat: 'thimble' | 'cap' | 'button' | 'cosy' | 'acorn'; size: number; css: string }
/** They live behind the bread bin, and call it Bin Street. Named after whatever was nearest at the time. */
export const FOLK: readonly Body[] = [
  { id: 'pim', name: 'Pim', title: 'keeps watch on the sill', seed: 1207, cloth: hex('#a8463a'), trim: hex('#e2c98f'), hat: 'cosy', size: 0.86, css: '#ff9d7a' },
  { id: 'marjoram', name: 'Marjoram', title: 'speaks for Bin Street', seed: 422, cloth: hex('#3f6b4a'), trim: hex('#d9b45a'), hat: 'cap', size: 0.9, css: '#9fd08a' },
  { id: 'bicarb', name: 'Old Bicarb', title: 'has been here longest', seed: 9034, cloth: hex('#4d5a78'), trim: hex('#c9c2b0'), hat: 'button', size: 0.84, css: '#b9c6ee' },
  { id: 'tansy', name: 'Tansy', title: 'keeps the end house', seed: 5512, cloth: hex('#c58a2e'), trim: hex('#6b2f3a'), hat: 'thimble', size: 0.88, css: '#ffd27a' },
  { id: 'bobbin', name: 'Bobbin', title: 'went out for honey', seed: 77, cloth: hex('#5b7f8f'), trim: hex('#e6d9b8'), hat: 'acorn', size: 0.87, css: '#9fdcf0' },
];
const HOME: Record<Who, readonly [number, number, number, number]> = { pim: [13, AT.sill.y, -177.5, 0.4], marjoram: [-190, 90, -160, 0.5], bicarb: [-164, 90, -163.5, -0.9], tansy: [-178.5, 90, -159, 0.1], bobbin: [-172, 90, -164, 0] };
export const STUCK = { x: 84.4, z: 34.4 };

/** The street: matchbox houses, cotton-reel tables, birthday candles for lamps. Centimetres, and solid. */
export function street(k: Kit) {
  const y = 90, house = (x: number, z: number, w: number, h: number, l: number, col: Rgb, ry: number, roof: Rgb) => k.at(x, y, z, () => {
    k.mat('paper', col); k.box(0, 0, 0, w, h, l, 0.06); k.hard(0, 0, 0, w, h, l); k.mat('paper', roof); for (const s of [-1, 1]) k.at(0, h - 0.05, s * l * 0.27, () => k.box(0, 0, 0, w + 0.7, 0.14, l * 0.68, 0.04), 0, s * 0.62); k.quad([w / 2, h, l / 2], [w / 2, h, -l / 2], [w / 2, h + l * 0.34, 0], [w / 2, h, l / 2]); k.quad([-w / 2, h, -l / 2], [-w / 2, h, l / 2], [-w / 2, h + l * 0.34, 0], [-w / 2, h, -l / 2]);
    k.mat('paint', PAL.dark, 0.4); k.box(-w * 0.2, 0, l / 2, 1.25, 2.7, 0.12, 0.05); k.mat('metal', PAL.brass, 0.2); k.ball(-w * 0.2 + 0.42, 1.3, l / 2 + 0.1, 0.09, 8); k.mat('glow', [1, 0.62, 0.24], 1.7); k.box(w * 0.22, 1.4, l / 2, 1.2, 1.2, 0.08); k.mat('paint', PAL.cream, 0.2); k.box(w * 0.22, 1.95, l / 2 + 0.05, 1.3, 0.1, 0.08); k.box(w * 0.22, 1.4, l / 2 + 0.05, 0.1, 1.2, 0.08); k.box(w * 0.22, 1.3, l / 2 + 0.1, 1.5, 0.14, 0.24); k.mat('metal', PAL.steel, 0.3); k.at(w * 0.3, h + 0.6, -l * 0.2, () => k.lathe([[0.55, 0], [0.45, 1.5], [0.4, 1.55], [0.3, 1.5]], 16));
  }, ry);
  house(-201, -171, 6.4, 4.4, 5.2, hex('#d9b45a'), 0.5, PAL.red); house(-192, -173.4, 5.6, 5.2, 4.8, hex('#c9d2c0'), 0.12, PAL.blue); house(-183.6, -173.6, 6.8, 4.2, 4.8, hex('#d98f6a'), -0.04, PAL.green); house(-155.6, -172, 6, 4.8, 5, hex('#b9c6d6'), -0.35, PAL.dark);
  // A green, of sorts, with seats.
  for (const [x, z] of [[-169, -160.5], [-196.5, -158]] as const) k.at(x, y, z, () => { k.mat('wood', PAL.pine, 0.3); k.lathe([[0, 0], [1.4, 0], [1.4, 0.35], [0.85, 0.6], [0.85, 1.05], [1.4, 1.3], [1.4, 1.65], [0, 1.65]], 24); k.mat('cloth', [PAL.red, PAL.blue][x < -180 ? 0 : 1]!, 0); k.lathe([[0.9, 0.55], [1.18, 0.62], [1.18, 1.02], [0.9, 1.1]], 24); k.round(0, 0, 0, 1.4, 1.65); });
  for (const [x, z, c] of [[-166.4, -159.6, PAL.white], [-171.4, -158.7, PAL.red], [-199, -156.6, PAL.blue]] as const) k.at(x, y, z, () => { k.mat('glaze', c, 0.7); k.lathe([[0, 0], [0.75, 0], [0.8, 0.14], [0.8, 0.4], [0.7, 0.5], [0, 0.44]], 22); k.round(0, 0, 0, 0.8, 0.5); });
  k.mat('metal', PAL.brass, 0.3); k.at(-161.4, y, -166, () => { k.lathe([[0, 0], [1.3, 0], [1.25, 0.2], [0.95, 2.1], [0.6, 2.5], [0, 2.6]], 20); k.round(0, 0, 0, 1.3, 2.5); k.tube([[0, 2.4, 0], [0, 4.4, 0], [1.2, 5.2, -0.6]], 0.26, 8, true, 4); }); k.mat('glow', [1, 0.42, 0.1], 2.2); k.box(-161.2, y + 0.5, -164.86, 0.9, 0.7, 0.1);
  // Lamps: birthday candles, kept for best, and every day has been best for some time.
  LAMPS.forEach(([x, z], i) => k.at(x, y, z, () => { k.mat('wax', [hex('#e8a0a8'), hex('#a8c8e8'), hex('#f0e0a0'), hex('#b8e0b0')][i % 4]!, 0.2); k.lathe([[0, 0], [0.34, 0], [0.32, 5.4], [0.1, 5.6], [0, 5.6]], 12); k.mat('paint', PAL.white, 0.2); for (let t = 0; t < 6; t++) k.at(0, 0.4 + t * 0.85, 0, () => k.tube(Array.from({ length: 9 }, (_, j) => { const a = (j / 8) * 6.283; return [Math.cos(a) * 0.335, a * 0.13, Math.sin(a) * 0.335] as const; }), 0.05, 5)); k.round(0, 0, 0, 0.36, 5.5); }));
  // Washing.
  k.mat('cloth', hex('#cdbd95'), 0); k.tube([[-201, y + 7.2, -167], [-192, y + 6.4, -166], [-183.6, y + 7.2, -168]], 0.06, 5, false, 6); for (let i = 0; i < 6; i++) { const x = -199 + i * 2.6; k.mat('cloth', [PAL.red, PAL.cream, PAL.blue, PAL.honey, PAL.white, PAL.green][i]!, i % 2 ? 0.5 : 0); k.sheet(4, 5, (a, b) => [x + a * 0.36, y + 6.7 - 0.02 * i - b * 0.42 * -1 - 2.1, -166.4 + 0.12 * Math.sin(a * 1.7 + b)] as const); }
  // The frame that used to have a stamp in it.
  k.mat('wood', PAL.dark, 0.3); for (const [x, yy, w, h] of [[-178, 105.6, 17.4, 0.7], [-178, 98.4, 17.4, 0.7]] as const) k.box(x, yy, -179.4, w, h, 0.6, 0.15); k.grain(1); for (const x of [-186.4, -169.6]) k.box(x, 98.4, -179.4, 0.7, 7.9, 0.6, 0.15); k.grain(0);
}
export const LAMPS = [[-197.6, -165], [-187.6, -165.2], [-175.4, -167.4], [-159, -158.4]] as const;

/** Who they are to look at. */
export class Folk {
  private crowd: Crowd; readonly w: Walkers; private hats: THREE.Mesh[] = []; private bin: THREE.BufferGeometry[] = []; readonly pos: V3[] = []; private t = 0; private hop = new Float32Array(5); /** Set when the owner is in the room. */ awe = 0;
  constructor(c: StrangeCtx, parent: THREE.Object3D, mats: Record<'hard' | 'soft', THREE.Material>, private stuck: () => boolean) {
    const n = FOLK.length; this.crowd = new Crowd(c.world, c.world.self, parent, n); this.crowd.ambient.setRGB(0.16, 0.13, 0.1);
    this.w = { count: n, pos: new Float32Array(n * 3), dir: new Float32Array(n * 3), up: new Float32Array(n * 3), speed: new Float32Array(n), seed: new Uint32Array(FOLK.map((f) => f.seed)), scale: new Float32Array(FOLK.map((f) => f.size)), uniform: new Float32Array(FOLK.flatMap((f) => f.cloth)), trim: new Float32Array(FOLK.flatMap((f) => f.trim)), cast: new Uint8Array(n).fill(0), act: new Float32Array(n * ACT) };
    FOLK.forEach((f, i) => { this.w.up[i * 3 + 1] = 1; this.pos.push(V()); const k = new Kit(); k.fine = 24; hat(k, f.hat, f); const g = new THREE.Group(); for (const s of ['hard', 'soft'] as const) { const b = k.b[s]; if (!b) continue; const q = b.build(), m = new THREE.Mesh(q, mats[s]); m.castShadow = m.receiveShadow = true; this.bin.push(q); g.add(m); this.hats.push(m); } g.name = f.id; parent.add(g); this.tops.push(g); }); this.stand();
  }
  private tops: THREE.Group[] = [];
  get meshes() { return this.hats; }
  private stand() { FOLK.forEach((f, i) => { const [x, y, z, r] = HOME[f.id], stuck = f.id === 'bobbin' && this.stuck(); this.pos[i]!.set(stuck ? STUCK.x : x, stuck ? AT.table.y + 0.05 : y, stuck ? STUCK.z : z).multiplyScalar(CM); this.w.dir[i * 3] = Math.sin(r); this.w.dir[i * 3 + 2] = Math.cos(r); }); }
  at(id: Who) { return this.pos[FOLK.findIndex((f) => f.id === id)]!; }
  cheer(id: Who) { this.hop[FOLK.findIndex((f) => f.id === id)] = 1; }
  duck(at: V3) { FOLK.forEach((_, i) => { if (this.pos[i]!.distanceTo(at) < 30) this.fear[i] = 3; }); }
  private fear = new Float32Array(5);
  update(dt: number, feet: V3 | null, cam: V3) {
    this.t += dt; const w = this.w, t = this.t;
    FOLK.forEach((f, i) => {
      const p = this.pos[i]!, o = i * 3, A = w.act!, s = i * ACT, stuck = f.id === 'bobbin' && this.stuck(); let a = HOME[f.id][3]; if (stuck) a = 1.8 + Math.sin(t * 0.7) * 0.3; if (feet && feet.distanceTo(p) < 6) a = Math.atan2(feet.x - p.x, feet.z - p.z); const k = damp(3.4, dt), x = w.dir[o]! + (Math.sin(a) - w.dir[o]!) * k, z = w.dir[o + 2]! + (Math.cos(a) - w.dir[o + 2]!) * k, l = Math.hypot(x, z) || 1; w.dir[o] = x / l; w.dir[o + 2] = z / l; this.hop[i] = Math.max(0, this.hop[i]! - dt * 0.35); this.fear[i] = Math.max(0, this.fear[i]! - dt);
      const up = Math.abs(Math.sin(t * 7 + i)) * 0.35 * Math.min(1, this.hop[i]! * 3); w.pos[o] = p.x; w.pos[o + 1] = p.y + up - (stuck ? 0.12 + 0.05 * Math.sin(t * 2.2) : 0); w.pos[o + 2] = p.z; A.fill(0, s, s + ACT); let low = 0;
      if (this.fear[i]! > 0) { low = 0.85; A[s] = 0.16; A[s + 1] = 1.55; A[s + 2] = -0.16; A[s + 3] = 1; A[s + 4] = -0.16; A[s + 5] = 1.55; A[s + 6] = -0.16; A[s + 7] = 1; A[s + 8] = low; }
      else if (stuck) { const q = Math.sin(t * 3.1); A[s] = 0.45; A[s + 1] = 1.7 + 0.16 * q; A[s + 2] = -0.1; A[s + 3] = 1; A[s + 4] = -0.5; A[s + 5] = 1.6 - 0.16 * q; A[s + 6] = -0.15; A[s + 7] = 1; A[s + 9] = 0.12 * Math.sin(t * 1.9); A[s + 10] = 0.2 * Math.sin(t * 1.3); }
      else if (f.id === 'pim' && !(feet && feet.distanceTo(p) < 6)) { A[s] = 0.13; A[s + 1] = 1.56; A[s + 2] = -0.26; A[s + 3] = 1; }
      else if (this.hop[i]! > 0) { A[s] = 0.4; A[s + 1] = 1.85; A[s + 2] = 0; A[s + 3] = 1; A[s + 4] = -0.4; A[s + 5] = 1.85; A[s + 6] = 0; A[s + 7] = 1; }
      const g = this.tops[i]!, h = 1.74 * f.size * this.big(i) * (1 - low * 0.25); g.position.set(p.x + w.dir[o]! * 0.02, w.pos[o + 1]! + h, p.z + w.dir[o + 2]! * 0.02); g.rotation.set(0, Math.atan2(-w.dir[o]!, -w.dir[o + 2]!), 0); g.scale.setScalar(f.size * this.big(i)); g.visible = p.distanceTo(cam) < 160;
    });
    this.crowd.update(dt, t, w, cam);
  }
  private big(i: number) { return this.crowd.sizeOf(i, FOLK[i]!.seed, 0); }
  moveHome() { this.stand(); }
  dispose() { this.crowd.dispose(); for (const g of this.tops) g.removeFromParent(); for (const g of this.bin) g.dispose(); }
}
/** Metres, with the crown of a head at the origin. */
function hat(k: Kit, h: Body['hat'], f: Body) {
  if (h === 'thimble') { k.mat('metal', PAL.steel, 0.2); k.lathe([[0.21, -0.12], [0.22, -0.1], [0.19, 0.12], [0.13, 0.2], [0, 0.22]], 22); }
  else if (h === 'cap') { k.mat('metal', PAL.brass, 0.3); k.lathe(Array.from({ length: 2 }, (_, i) => [0.23 - i * 0.03, -0.07 + i * 0.1] as const).concat([[0, 0.04]]), 21); for (let i = 0; i < 21; i++) { const a = (i / 21) * 6.283; k.ball(Math.cos(a) * 0.225, -0.06, Math.sin(a) * 0.225, 0.026, 6); } }
  else if (h === 'button') { k.mat('glaze', f.trim, 0.7); k.at(0.02, 0.01, 0, () => k.lathe([[0, -0.03], [0.24, -0.03], [0.26, 0], [0.24, 0.03], [0.2, 0.03], [0.18, 0.012], [0, 0.012]], 24), 0, 0.1, 0.12); k.mat('cloth', PAL.red, 0); k.tube([[-0.05, 0.02, -0.04], [0, 0.05, 0], [0.05, 0.02, 0.04]], 0.013, 5, true, 3); }
  else if (h === 'cosy') { k.mat('cloth', f.trim, 0); k.lathe([[0.17, -0.13], [0.185, -0.06], [0.19, -0.05], [0.16, 0.08], [0.08, 0.16], [0, 0.19]], 20); k.mat('cloth', f.cloth, 0); k.ball(0, 0.22, 0, 0.065, 10); }
  else { k.mat('bread', hex('#7a5a30')); k.lathe([[0.2, -0.08], [0.215, -0.05], [0.16, 0.06], [0.06, 0.12], [0, 0.125]], 20); k.mat('wood', PAL.dark); k.tube([[0, 0.11, 0], [0.02, 0.2, 0.01]], 0.018, 6); }
}

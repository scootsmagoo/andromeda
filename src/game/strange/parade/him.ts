import * as THREE from 'three';
import { damp, type Rgb } from '../../../core/math';
import type { Works } from '../../../render/strange/office-kit';
import { BONE, emblem, GILT, INK, RED, SKIN } from './build';

type V3 = THREE.Vector3;
const HAIR: Rgb = [0.62, 0.63, 0.66], WHITE: Rgb = [0.7, 0.67, 0.6];
export type Bearing = 'speak' | 'proud' | 'lost' | 'sit' | 'dead';
interface Maker { stage(): Works; mesh(w: Works, o: { move?: boolean; parent?: THREE.Object3D; mat?: THREE.Material }): THREE.Mesh }
/** The Paramount, made in parts, because one of them comes off. He looks along +z. */
export class Him {
  readonly root = new THREE.Group(); readonly head = new THREE.Group(); readonly chin = new THREE.Group(); readonly cap = new THREE.Group(); private mouth = new THREE.Group(); private cape = new THREE.Group(); private legs = new THREE.Group(); private trunk = new THREE.Group();
  private arms: { up: THREE.Group; low: THREE.Group; side: number }[] = []; bearing: Bearing = 'speak'; /** 0 a breeze, 1 as much as there is. */ wind = 0.35; talking = 0; private t = 0;
  constructor(o: Maker, cloth: THREE.Material) {
    const part = (parent: THREE.Object3D, fn: (s: Works) => void, mat?: THREE.Material) => { const s = o.stage(); fn(s); return o.mesh(s, { move: true, parent, mat }); };
    this.root.add(this.legs, this.trunk); this.trunk.position.y = 0.95; this.trunk.add(this.head, this.cape); this.head.position.y = 0.6; this.head.add(this.chin, this.cap, this.mouth);
    part(this.legs, (s) => { for (const q of [-1, 1]) { s.ink('glass', INK).rod([q * 0.12, 0.02, 0], [q * 0.12, 0.48, 0], 0.062, 0.085, 12); s.at(q * 0.12, 0.05, 0.08, () => s.ball(0, 0, 0, 0.1, 10, 0.55)); s.ink('cloth', INK).rod([q * 0.12, 0.46, 0], [q * 0.17, 0.72, 0], 0.08, 0.14, 12); s.rod([q * 0.17, 0.72, 0], [q * 0.09, 0.98, 0], 0.14, 0.11, 12); s.ink('cloth', RED).box(q * 0.27, 0.6, -0.02, 0.012, 0.3, 0.04); } });
    part(this.trunk, (s) => {
      s.ink('cloth', WHITE).at(0, 0, 0, () => s.lathe([[0.27, -0.14], [0.2, 0.02], [0.24, 0.26], [0.27, 0.42], [0.2, 0.52], [0.09, 0.56]], 20)); s.ink('brass', GILT).lathe([[0.215, 0], [0.215, 0.06]], 20); s.box(0, -0.01, 0.2, 0.08, 0.08, 0.03); s.ink('cloth', INK).lathe([[0.1, 0.53], [0.095, 0.63]], 14); s.ink('brass', GILT).lathe([[0.102, 0.6], [0.102, 0.615]], 14);
      s.ink('cloth', RED).sheet(10, 1, (i, j) => { const u = i / 10, a = (u - 0.5) * 2.2, r = 0.265 - 0.03 * u; return [Math.sin(a) * r * 1.02, 0.46 - u * 0.44 + j * 0.09, Math.cos(a) * r * 1.02]; });
      for (let i = 0; i < 12; i++) { s.ink('brass', i % 3 === 1 ? RED : GILT).ball(0.09 + (i % 4) * 0.035, 0.4 - Math.floor(i / 4) * 0.055, 0.245 - (i % 4) * 0.012, 0.016, 6); } for (let i = 0; i < 4; i++) s.ink('brass', GILT).ball(0, 0.1 + i * 0.1, 0.245 + i * 0.008, 0.014, 6);
      for (const q of [-1, 1]) { s.ink('brass', GILT).at(q * 0.27, 0.49, 0, () => s.lathe([[0.01, 0.045], [0.1, 0.03], [0.11, 0]], 14)); for (let i = 0; i < 9; i++) { const a = (i / 8 - 0.5) * 2.6; s.rod([q * (0.27 + Math.cos(a) * 0.1), 0.49, Math.sin(a) * 0.1], [q * (0.275 + Math.cos(a) * 0.105), 0.41, Math.sin(a) * 0.105], 0.012, 0.009, 4, false); } }
    });
    part(this.head, (s) => {
      s.ink('plaster', SKIN).rod([0, -0.06, 0], [0, 0.1, 0.01], 0.075, 0.08, 12); s.at(0, 0.2, 0.01, () => s.ball(0, 0, 0, 0.115, 18, 1.25)); s.hexa([[-0.02, 0.15, 0.17], [0.02, 0.15, 0.17], [0.02, 0.15, 0.1], [-0.02, 0.15, 0.1], [-0.01, 0.25, 0.13], [0.01, 0.25, 0.13], [0.01, 0.25, 0.1], [-0.01, 0.25, 0.1]]); for (const q of [-1, 1]) s.at(q * 0.115, 0.19, 0, () => s.ball(0, 0, 0, 0.03, 8, 1.3));
      for (const q of [-1, 1]) { s.ink('paper', [0.8, 0.8, 0.78]).ball(q * 0.045, 0.225, 0.105, 0.019, 10, 0.7); s.ink('paper', INK).ball(q * 0.043, 0.224, 0.12, 0.01, 8); s.at(q * 0.048, 0.262, 0.118, () => s.box(0, 0, 0, 0.062, 0.016, 0.02), 0, 0, q * 0.3); }
      // What is left of his hair goes backwards, for speed.
      s.ink('cloth', HAIR); for (let i = 0; i < 14; i++) { const a = -2.75 + (i / 13) * 5.5 + Math.PI, x = Math.sin(a) * 0.105, z = Math.cos(a) * 0.1; if (z > 0.06) continue; s.rod([x, 0.24, z], [x * 1.55, 0.17 + 0.03 * Math.sin(i * 5), z * 1.3 - 0.11], 0.03, 0.004, 6); }
    });
    // The chin, which is a separate matter.
    part(this.chin, (s) => { s.ink('plaster', SKIN); s.rod([0, 0.0, 0.0], [0, 0.02, 0.09], 0.09, 0.085, 14); s.at(0, 0.03, 0.16, () => s.ball(0, 0, 0, 0.085, 16, 0.85)); s.ink('plaster', [0.4, 0.2, 0.13]).at(0, 0.03, 0.242, () => s.box(0, -0.03, 0, 0.007, 0.05, 0.008)); }); this.chin.position.set(0, 0.07, 0.03);
    part(this.mouth, (s) => s.ink('paper', [0.05, 0.01, 0.012]).box(0, -0.5, 0, 0.075, 1, 0.012)); this.mouth.position.set(0, 0.135, 0.115); this.mouth.scale.y = 0.01;
    part(this.cap, (s) => { s.ink('cloth', INK).lathe([[0.122, 0], [0.125, 0.05]], 20); s.ink('brass', GILT).lathe([[0.128, 0.015], [0.128, 0.035]], 20); s.ink('cloth', WHITE).at(0, 0.05, -0.01, () => { s.lathe([[0.125, 0], [0.225, 0.12]], 20); s.ink('cloth', INK).lathe([[0.226, 0.115], [0.226, 0.13]], 20); s.ink('cloth', WHITE).lathe([[0.224, 0.13], [0.1, 0.165], [0.001, 0.17]], 20); }, 0, -0.26); s.ink('glass', INK).sheet(10, 3, (i, j) => { const a = (i / 10 - 0.5) * 2.3, r = 0.12 + j * 0.032; return [Math.sin(a) * r, 0.006 - j * 0.012, Math.cos(a) * r]; }); s.at(0, 0.125, 0.19, () => emblem(s, 0, 0, 0, 0.055, 1, 'plaster'), 0, 0.5); }); this.cap.position.set(0, 0.28, 0);
    part(this.cape, (s) => { for (const [k, c] of [[0, INK], [0.012, RED]] as const) s.ink('cloth', c).sheet(16, 14, (i, j) => { const u = i / 16 - 0.5, v = j / 14; return [u * (0.5 + v * 0.75), -v * 1.42, -0.02 + k - v * 0.16 - 0.05 * Math.sin(u * 26) * v]; }, () => false, !k); }, cloth); this.cape.position.set(0, 0.5, -0.14);
    for (const q of [-1, 1]) { const up = new THREE.Group(), low = new THREE.Group(); up.position.set(q * 0.27, 0.45, 0); low.position.y = -0.29; up.add(low); this.trunk.add(up); part(up, (s) => s.ink('cloth', WHITE).rod([0, 0, 0], [0, -0.29, 0], 0.075, 0.062, 12)); part(low, (s) => { s.ball(0, 0, 0, 0.062, 10); s.ink('cloth', WHITE).ball(0, 0, 0, 0.064, 10); s.rod([0, 0, 0], [0, -0.22, 0], 0.062, 0.052, 12); s.ink('brass', GILT).rod([0, -0.18, 0], [0, -0.205, 0], 0.058, 0.058, 12); s.ink('cloth', INK).rod([0, -0.21, 0], [0, -0.27, 0], 0.042, 0.045, 10); s.ball(0, -0.31, 0, 0.056, 10, 1); }); this.arms.push({ up, low, side: q }); }
    void BONE;
  }
  /** `x` of the shoulder is how far forward and up, `z` how far out, `e` the elbow. */
  private arm(i: number, x: number, z: number, e: number, k: number) { const a = this.arms[i]!; a.up.rotation.x += (-x - a.up.rotation.x) * k; a.up.rotation.z += (z * a.side - a.up.rotation.z) * k; a.low.rotation.x += (-e - a.low.rotation.x) * k; }
  update(dt: number) {
    const t = (this.t += dt), k = damp(9, dt), B = this.bearing, sit = B === 'sit', q = Math.floor(t / 1.7) % 5, beat = Math.sin(t * 7.5); this.talking = Math.max(0, this.talking - dt);
    if (B === 'speak') { // A fist, a finger, both hands on his hips, the whole of the heavens, and himself.
      if (q === 0) { this.arm(0, 1.9 + beat * 0.35, 0.15, 1.5, k); this.arm(1, 0.3, 0.55, 1.9, k); } else if (q === 1) { this.arm(0, 0.3, 0.6, 1.9, k); this.arm(1, 2.85 + beat * 0.08, 0.1, 0.2, k); } else if (q === 2) { this.arm(0, -0.25, 0.75, 1.7, k); this.arm(1, -0.25, 0.75, 1.7, k); } else if (q === 3) { this.arm(0, 2.1, 0.75, 0.9 + beat * 0.2, k); this.arm(1, 2.1, 0.75, 0.9 - beat * 0.2, k); } else { this.arm(0, 0.8, -0.25, 1.9, k); this.arm(1, 0.8, -0.25, 1.9 + beat * 0.1, k); }
    } else if (B === 'proud') { this.arm(0, -0.25, 0.75, 1.7, k); this.arm(1, -0.25, 0.75, 1.7, k); } else if (B === 'lost') { this.arm(0, 1.35, -0.2, 2.1, k); this.arm(1, 1.35, -0.2, 2.1, k); } else if (sit) { this.arm(0, 0.85, 0, 0.6, k); this.arm(1, 0.85, 0, 0.6, k); } else { this.arm(0, 0.4, 1.2, 0.3, k); this.arm(1, 2.4, 0.4, 0.3, k); }
    const H = this.head.rotation, up = B === 'speak' ? -0.2 + 0.1 * Math.sin(t * 2.1) : B === 'proud' ? -0.28 : B === 'lost' ? 0.2 : sit ? 0.42 : 0; H.x += (up - H.x) * k; H.y += ((B === 'speak' ? Math.sin(t * 0.7) * 0.6 : B === 'lost' ? Math.sin(t * 5) * 0.35 : 0) - H.y) * k;
    this.mouth.scale.y = this.talking > 0 ? 0.008 + 0.042 * Math.abs(Math.sin(t * 11) * Math.sin(t * 4.3)) : 0.007; this.trunk.position.y = sit ? 0.42 : 0.95 + (B === 'speak' ? Math.abs(beat) * 0.012 : 0); this.legs.scale.y = sit ? 0.45 : 1; this.legs.rotation.x = 0; this.legs.position.z = sit ? 0.25 : 0;
    // Sideways in a breeze. In more than that, over his head.
    const w = Math.max(0, this.wind), C = this.cape.rotation; C.x += ((w > 0.85 ? -2.75 + 0.12 * beat : 0.12 + w * 0.7 + 0.08 * Math.sin(t * 3)) - C.x) * damp(5, dt); C.z += ((w > 0.85 ? 0 : w * 0.35 * Math.sin(t * 0.9)) - C.z) * k;
    this.root.rotation.x += ((B === 'dead' ? -1.5 : 0) - this.root.rotation.x) * damp(6, dt);
  }
  at(out: V3, h = 1.6) { return out.copy(this.root.position).setY(this.root.position.y + h * this.root.scale.y); }
}

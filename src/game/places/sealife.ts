import * as THREE from 'three';
import { TAU, clamp, damp, type Rgb } from '../../core/math';
import { Rng } from '../../core/rng';
import { Hulk } from '../../render/hulkkit';
import { Sprig } from '../../render/sprig';
import { into, outOf3, type Frame, type P3 } from '../../universe/bulk';
import type { Quarry, Target } from '../munitions';
import { V, type V3 } from './open';
import type { SeaPlace, Swimmer } from './sea';

type Host = SeaPlace & Swimmer;
const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), e4 = new THREE.Euler(), one = V(1, 1, 1);

/** Lamps with stings on. They go where the water does and mean nothing by it, which is no comfort. */
export class Jellies {
  private mesh: THREE.InstancedMesh; private at: { home: V3; p: V3; s: number; t: number; sting: number }[]; private geo: THREE.BufferGeometry;
  constructor(private p: Host, homes: readonly P3[], c: Rgb, mat: THREE.Material, seed: number) {
    const k = new Sprig(), r = new Rng(seed), n = 16;
    k.sheet(n, 6, (i, j) => { const a = (i / n) * TAU, f = j / 6, b = f * 1.75, w = 0.5 * Math.sin(b) * (1 + 0.05 * Math.cos(a * 8) * f); return { p: [Math.cos(a) * w, 0.32 * Math.cos(b) + 0.1, -Math.sin(a) * w], c: [c[0] * (0.35 + 0.5 * f), c[1] * (0.35 + 0.5 * f), c[2] * (0.35 + 0.5 * f)], glow: 0.35 + 0.6 * f ** 4 }; });
    k.blob(0, 0.14, 0, 0.17, c, { n: 8, glow: 0.98 });
    for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU, l = r.range(0.9, 1.9), w = 0.46; k.stem(Array.from({ length: 7 }, (_, j): [number, number, number] => [Math.cos(a) * w * (1 - j * 0.05), 0.04 - (l * j) / 6, Math.sin(a) * w * (1 - j * 0.05)]), Array.from({ length: 7 }, (_, j) => 0.012 - j * 0.0015), (f) => [c[0] * (1 - f * 0.4), c[1] * (1 - f * 0.4), c[2]], { n: 3, sway: 0.22, glow: (f) => 0.5 * f + 0.2 }); }
    for (let i = 0; i < 4; i++) k.sheet(2, 7, (u, v) => { const a = i * 1.57 + 0.4, f = v / 7; return { p: [Math.cos(a) * 0.12 + (u - 1) * 0.07 * Math.sin(f * 7 + i), 0.05 - f * 1.1, Math.sin(a) * 0.12 + (u - 1) * 0.07 * Math.cos(f * 6 + i)], c, glow: 0.5, sway: 0.16 * f }; });
    this.geo = k.build(); this.mesh = new THREE.InstancedMesh(this.geo, mat, homes.length); this.mesh.frustumCulled = false; p.group.add(this.mesh);
    this.at = homes.map((h) => ({ home: V(h.x, h.y, h.z), p: V(h.x, h.y, h.z), s: r.range(0.55, 1), t: r.range(0, 9), sting: 0 }));
  }
  update(dt: number) {
    const h = this.p.heart, wet = this.p.wet;
    this.at.forEach((j, i) => {
      j.t += dt; j.sting -= dt; const beat = Math.sin(j.t * 1.9), up = Math.max(0, beat); j.p.y += (up * 0.35 - 0.11) * dt; j.p.x += Math.sin(j.t * 0.23 + i) * 0.09 * dt; j.p.z += Math.cos(j.t * 0.19 + i * 2) * 0.09 * dt; j.p.lerp(j.home, damp(0.12, dt)); this.p.B.push(j.p, 0.45 * j.s);
      // Someone swimming past stirs them.
      const d = j.p.distanceTo(h); if (wet && d < 1.6 && d > 0.05) j.p.addScaledVector(V().copy(j.p).sub(h).divideScalar(d), 0.25 * this.p.pace * dt);
      if (wet && j.sting < 0 && Math.hypot(h.x - j.p.x, h.z - j.p.z) < 0.62 * j.s + 0.2 && h.y < j.p.y + 0.5 && h.y > j.p.y - 1.7 * j.s) { j.sting = 1.4; this.p.c.hurt(5); this.p.c.shake(0.25); this.p.c.audio.snap(0.7, 0.4); this.p.throw(V().copy(h).sub(j.p), 1.8); }
      const s = j.s * (1 - 0.13 * beat); m4.compose(j.p, q4.setFromEuler(e4.set(0.12 * Math.sin(j.t * 0.4), j.t * 0.1, 0.12 * Math.cos(j.t * 0.33))), V(s, j.s * (1 + 0.16 * beat), s)); this.mesh.setMatrixAt(i, m4);
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
  dispose() { this.mesh.removeFromParent(); this.mesh.dispose(); this.geo.dispose(); }
}

interface Crab { x: number; z: number; y: number; gx: number; gz: number; yaw: number; t: number; mood: 'mooch' | 'warn' | 'dart' | 'sulk'; clock: number; hp: number; mid: V3; bit: boolean }
/** A floor to be a crab on, in the metres of whatever frame it is. */
export interface Pen { x0: number; x1: number; z0: number; z1: number; y: number }
/** Knee high, armoured, and of the view that this is their corridor. */
export class Crabs {
  private body: THREE.InstancedMesh; private legs: THREE.InstancedMesh; private claws: THREE.InstancedMesh; private all: Crab[]; private geos: THREE.BufferGeometry[]; readonly quarry: Quarry; private r: Rng;
  constructor(private p: Host, private frame: Frame, private pens: readonly Pen[], shell: Rgb, mat: THREE.Material, seed: number) {
    const r = this.r = new Rng(seed), b = new Hulk(), l = new Hulk(), c = new Hulk(), pale: Rgb = [shell[0] * 0.6 + 0.2, shell[1] * 0.6 + 0.16, shell[2] * 0.6 + 0.1];
    b.mat('clean', shell).at(0, 0.2, 0, () => { b.sheet(16, 5, (i, j) => { const a = (i / 16) * TAU, f = (j / 5) * 1.7, w = Math.sin(f); return [Math.cos(a) * w * 0.38, Math.cos(f) * 0.17 + 0.02 * Math.sin(a * 6) * w, -Math.sin(a) * w * (0.28 + 0.04 * Math.sin(a))]; }); b.mat('clean', pale).ball(0, -0.05, 0, 0.27, 10, 0.4); for (const s of [-1, 1]) { b.rod([s * 0.09, 0.05, 0.22], [s * 0.11, 0.2, 0.28], 0.018, 0.014, 5); b.mat('clean', [0.01, 0.01, 0.012]).ball(s * 0.11, 0.22, 0.29, 0.032, 6); b.mat('clean', pale); } for (let i = 0; i < 7; i++) b.mat('clean', pale).ball(r.range(-0.22, 0.22), 0.13, r.range(-0.15, 0.1), 0.03, 5); });
    l.mat('clean', shell).rod([0, 0, 0], [0.24, 0.15, 0], 0.03, 0.024, 6); l.mat('clean', pale).rod([0.24, 0.15, 0], [0.46, -0.2, 0], 0.024, 0.005, 6);
    c.mat('clean', shell).rod([0, 0, 0], [0.15, 0.03, 0.12], 0.04, 0.045, 6); c.mat('clean', pale).at(0.15, 0.03, 0.12, () => { c.ball(0, 0, 0.07, 0.08, 8, 0.7); c.rod([0.03, 0.02, 0.1], [-0.01, 0.02, 0.27], 0.04, 0.006, 6); c.rod([-0.05, 0, 0.1], [-0.05, 0.0, 0.25], 0.035, 0.006, 6); });
    this.geos = [b.build(), l.build(), c.build()]; const n = pens.length, make = (g: THREE.BufferGeometry, m: number) => { const q = new THREE.InstancedMesh(g, mat, m); q.frustumCulled = false; p.group.add(q); return q; }; this.body = make(this.geos[0]!, n); this.legs = make(this.geos[1]!, n * 6); this.claws = make(this.geos[2]!, n * 2);
    this.all = pens.map((q) => { const x = r.range(q.x0, q.x1), z = r.range(q.z0, q.z1); return { x, z, y: q.y, gx: x, gz: z, yaw: r.range(0, TAU), t: r.range(0, 9), mood: 'mooch', clock: r.range(0, 3), hp: 26, mid: V(), bit: false }; });
    const S = p.seat, target = (a: Crab): Target => ({ key: a, r: 0.45, get dead() { return a.hp <= 0; }, mid: S.global(a.mid.x, a.mid.y, a.mid.z, V()), blow: (q) => { a.hp -= q.damage; a.mood = 'sulk'; a.clock = 0; p.bubble(a.mid, 5, 0.2, 0.012); if (a.hp <= 0) p.c.audio.snap(0.8, 0.9); } });
    this.quarry = { line: (from, dir, max) => { const o = S.local(from, V()), d = S.dirLocal(dir, V()); let best: ReturnType<Quarry['line']> = null; for (const a of this.all) { if (a.hp <= 0) continue; const k = V().copy(a.mid).sub(o).dot(d); if (k > 0 && k < (best?.d ?? max) && V().copy(o).addScaledVector(d, k).distanceTo(a.mid) < 0.4) best = { d: k, head: false, t: target(a) }; } return best; }, near: (at, r2, out) => { const o = S.local(at, V()); for (const a of this.all) if (a.hp > 0 && a.mid.distanceTo(o) < r2 + 0.4) out.push(target(a)); } };
  }
  update(dt: number) {
    const F = this.frame, h = this.p.heart, [hx, hy, hz] = into(F, h.x, h.y, h.z), wet = this.p.wet, m = new THREE.Matrix4(), t = F.t, base = new THREE.Quaternion().setFromRotationMatrix(m4.set(t[0], t[3], t[6], 0, t[1], t[4], t[7], 0, t[2], t[5], t[8], 0, 0, 0, 0, 1));
    this.all.forEach((a, i) => {
      const q = this.pens[i]!, dx = hx - a.x, dz = hz - a.z, d = Math.hypot(dx, dz), up = hy - a.y, near = wet && d < 3.6 && up < 2.4 && up > -0.5; a.t += dt; a.clock += dt; let v = 0, want = a.yaw;
      if (a.hp <= 0) { a.clock = Math.min(a.clock, 5); }
      else if (a.mood === 'mooch') { if (near) { a.mood = 'warn'; a.clock = 0; this.p.c.audio.beast('chitter', 0.6, 0.8); } else if (a.clock > 3) { a.clock = this.r.range(0, 2); a.gx = this.r.range(q.x0, q.x1); a.gz = this.r.range(q.z0, q.z1); } v = 0.45; }
      else if (a.mood === 'warn') { want = Math.atan2(dx, dz); if (a.clock > 0.85) { a.mood = near ? 'dart' : 'mooch'; a.clock = 0; a.bit = false; a.gx = clamp(hx, q.x0, q.x1); a.gz = clamp(hz, q.z0, q.z1); } }
      else if (a.mood === 'dart') { v = 3.4; if (!a.bit && d < 0.85 && up < 1.5) { a.bit = true; this.p.c.hurt(6); this.p.c.audio.snap(0.9, 0.5); this.p.c.shake(0.2); } if (a.clock > 0.7 || a.bit) { a.mood = 'sulk'; a.clock = 0; a.gx = clamp(a.x - dx * 3, q.x0, q.x1); a.gz = clamp(a.z - dz * 3, q.z0, q.z1); } }
      else { v = 1.7; if (a.clock > 1.8) { a.mood = 'mooch'; a.clock = 0; } }
      const gx = a.gx - a.x, gz = a.gz - a.z, g = Math.hypot(gx, gz), go = a.hp > 0 && g > 0.06 && v > 0; if (go) { a.x += (gx / g) * Math.min(g, v * dt); a.z += (gz / g) * Math.min(g, v * dt); if (a.mood !== 'warn') want = Math.atan2(gx, gz) + Math.PI / 2; }
      a.yaw += Math.atan2(Math.sin(want - a.yaw), Math.cos(want - a.yaw)) * damp(7, dt);
      const dead = a.hp <= 0 ? Math.min(1, a.clock * 2) : 0, tilt = a.mood === 'warn' ? -0.35 : 0, [px, py, pz] = outOf3(F, a.x, a.y + dead * 0.36, a.z), rot = new THREE.Quaternion().copy(base).multiply(q4.setFromEuler(e4.set(tilt, a.yaw, dead * Math.PI, 'YXZ'))); a.mid.set(px + t[3] * 0.25, py + t[4] * 0.25, pz + t[5] * 0.25); m.compose(V(px, py, pz), rot, one); this.body.setMatrixAt(i, m);
      for (let j = 0; j < 6; j++) { const s = j & 1 ? 1 : -1, row = (j >> 1) - 1, w = go ? Math.sin(a.t * (6 + v * 5) + j * 2.1) : 0; m4.compose(V(s * 0.27, 0.2 + 0.03 * Math.max(0, w), row * 0.13), q4.setFromEuler(e4.set(0, (s > 0 ? 0 : Math.PI) - row * s * 0.5 + w * 0.25, dead ? 0.8 : 0.1 * w, 'YXZ')), one).premultiply(m); this.legs.setMatrixAt(i * 6 + j, m4); }
      for (let j = 0; j < 2; j++) { const s = j ? 1 : -1, up2 = a.mood === 'warn' ? -0.9 + 0.2 * Math.sin(a.t * 9) : 0; m4.compose(V(s * 0.24, 0.22, 0.16), q4.setFromEuler(e4.set(up2, s > 0 ? 0 : 0.2, 0)), V(s, 1, 1)).premultiply(m); this.claws.setMatrixAt(i * 2 + j, m4); }
    });
    for (const q of [this.body, this.legs, this.claws]) q.instanceMatrix.needsUpdate = true;
  }
  dispose() { for (const q of [this.body, this.legs, this.claws]) { q.removeFromParent(); q.dispose(); } for (const g of this.geos) g.dispose(); }
}

import * as THREE from 'three';
import { damp, type Rgb } from '../../../core/math';
import { ACT, Crowd, type Walkers } from '../../../render/crowd';
import { coat, COAT, dreamMat, haloes, lantern, Block } from '../../../render/strange/sleeper-kit';
import type { World } from '../../../render/world';
import type { Act, Sight } from '../../field';
import type { Target } from '../../munitions';
import type { StrangeCtx } from '../kit';
import { Gaze, inside, pierces, shove, under, type Slab } from './gaze';
import type { Sound } from './sound';

/** One scene of the dream, and what they all share. */
export type V3 = THREE.Vector3;
export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export type StageId = 'shoulder' | 'school' | 'field' | 'station' | 'party' | 'bedroom';
export interface Lamp { p: V3; c: Rgb; r: number }
/** What a scene is given to make itself with. */
export interface Kit { world: World; mat: THREE.MeshStandardMaterial; many: THREE.MeshStandardMaterial; time: THREE.IUniform<number>; eye: THREE.IUniform<THREE.Vector3>; detail: THREE.Texture; depth: Record<string, THREE.IUniform> }
/** What a scene may ask of the dream. */
export interface Dream {
  readonly c: StrangeCtx; readonly gaze: Gaze; readonly sound: Sound; readonly coat: Coat; readonly t: number; readonly kit: Kit;
  /** On to somewhere else, at once. */ go(to: StageId, at?: string): void;
  /** Left-to-right place of something, for the ears. */ pan(p: V3): number; /** Somebody has been shot at. */ shot(): void;
}
export abstract class Stage {
  readonly group = new THREE.Group(); readonly fx = new THREE.Group();
  readonly slabs: Slab[] = []; base = 0; lamps: Lamp[] = []; glow: Rgb = [0.1, 0.1, 0.12]; eye = 0.9; sun: { dir: V3; color: THREE.Color } | null = null;
  readonly sub: string = 'The dream'; tread: 'wet' | 'dry' | 'wood' | 'soft' = 'soft'; built = false; low = true;
  /** Where the one in the coat starts, or null if it is not here; how fast it goes. */ coatAt: V3 | null = null; pace = 1.9;
  protected bin: { dispose(): void }[] = [];
  constructor(protected k: Kit) { this.group.visible = this.fx.visible = false; }
  abstract readonly id: StageId;
  /** Where one comes in, and looking which way. */ abstract start(at?: string): { pos: V3; face: V3 };
  abstract build(): Generator<void>;
  keep<T extends { dispose(): void }>(x: T): T { this.bin.push(x); return x; }
  add(g: THREE.BufferGeometry, m: THREE.Material = this.k.mat, to: THREE.Object3D = this.group, shadow = true) { const o = new THREE.Mesh(this.keep(g), m); o.castShadow = o.receiveShadow = shadow; to.add(o); return o; }
  enter(_d: Dream, _at?: string) {} leave(_d: Dream) {}
  update(_dt: number, _d: Dream) {}
  floor(p: V3) { return under(this.slabs, p, this.base); }
  collide(p: V3, r: number) { for (const s of this.slabs) shove(s, p, r); }
  blocked(p: V3) { if (p.y < this.base + 0.15) return true; for (const s of this.slabs) if (!s.clear && inside(s, p, 0.05)) return true; return false; }
  hides(a: V3, b: V3) { for (const s of this.slabs) if (!s.clear && !s.off && pierces(s, a, b)) return true; return false; }
  acts(_d: Dream, _feet: V3): Act[] { return []; } sights(_d: Dream): Sight[] { return []; } targets(_d: Dream): Target[] { return []; }
  abstract goal(d: Dream): { title: string; step: string };
  dispose() { this.group.removeFromParent(); this.fx.removeFromParent(); for (const b of this.bin) b.dispose(); this.bin.length = 0; }
}
export const makeKit = (world: World, keep: <T extends { dispose(): void }>(x: T) => T): Kit => { const time = { value: 0 }, detail = world.tex.detail; return { world, time, eye: { value: V() }, detail, depth: world.pipe.depthUniforms, mat: keep(dreamMat(world.self, detail, time)), many: keep(dreamMat(world.self, detail, time, true)) }; };

/**
 * The one in the coat. It is never seen to move, because it only moves when it is not seen. It has been out in the hall for a very long time.
 */
export class Coat {
  readonly root = new THREE.Group(); readonly pos = V(); readonly dir = V(0, 0, 1); on = false; seen = false; ready = false; pace = 1.9; /** Where it wants to be, if not at the player. */ to: V3 | null = null; /** Lets the player alone. */ kind = false;
  /** Seconds since it last moved; steps it has taken. */ still = 0; private walked = 0; private wait = 0; private halo; private gen: Generator<void, THREE.BufferGeometry> | null = coat(); private bin: { dispose(): void }[] = []; private twin: THREE.Group | null = null;
  constructor(private k: Kit, parent: THREE.Object3D, fx: THREE.Object3D) { this.root.visible = false; parent.add(this.root); this.halo = haloes(k.depth, 2); fx.add(this.halo.mesh); }
  /** Does some of the work of making it. True when it is all there. */
  make() { if (!this.gen) return true; const r = this.gen.next(); if (!r.done) return false; this.gen = null; const h = new Block(); h.at(COAT.lamp.x, COAT.lamp.y, COAT.lamp.z, () => lantern(h)); h.mat('brass', [0.35, 0.24, 0.1]).rod([COAT.lamp.x, 1.25, -0.36], [COAT.lamp.x, 1.21, -0.34], 0.01); const l = h.build(); this.bin.push(r.value, l); for (const g of [r.value, l]) { const m = new THREE.Mesh(g, this.k.mat); m.castShadow = m.receiveShadow = true; this.root.add(m); } this.ready = true; return true; }
  /** For a looking-glass to have one of its own. */
  double() { if (!this.twin) { this.twin = new THREE.Group(); for (const m of this.root.children) this.twin.add(new THREE.Mesh((m as THREE.Mesh).geometry, this.k.mat)); } return this.twin; }
  place(p: V3 | null, face?: V3) { this.on = !!p; this.wait = 1.2; this.walked = 0; this.kind = false; this.to = null; if (p) { this.pos.copy(p); if (face) this.dir.copy(face).sub(p).setY(0).normalize(); } }
  mid(o = V()) { return o.copy(this.pos).setY(this.pos.y + 1.35); }
  lampAt(o = V()) { const c = this.dir.z, s = this.dir.x, L = COAT.lamp; return o.set(this.pos.x - L.x * c - L.z * s, this.pos.y + L.y, this.pos.z + L.x * s - L.z * c); }
  /** True when it has reached them. */
  update(dt: number, d: Dream, s: Stage, feet: V3, free: boolean): boolean {
    this.root.visible = this.on && this.ready; if (!this.root.visible) { this.halo.set([]); if (this.twin) this.twin.visible = false; return false; }
    this.seen = d.gaze.sees(this.mid(), 1.25); this.still += dt; let got = false;
    if (!this.seen && free && (this.wait -= dt) < 0) {
      const goal = this.to ?? feet, dx = goal.x - this.pos.x, dz = goal.z - this.pos.z, l = Math.hypot(dx, dz);
      if (l > 0.3) {
        const st = Math.min(this.pace * dt, l), was = this.pos.clone(); this.dir.set(dx / l, 0, dz / l); this.pos.x += this.dir.x * st; this.pos.z += this.dir.z * st; for (const b of s.slabs) if (b.t < 90) shove(b, this.pos, 0.42);
        // Round things, if it would walk into them.
        if (this.pos.distanceTo(was) < st * 0.4) { this.pos.x += dz / l * st * 1.5; this.pos.z -= dx / l * st * 1.5; for (const b of s.slabs) shove(b, this.pos, 0.42); }
        this.pos.y = s.floor(this.pos.setY(Math.max(this.pos.y, feet.y))); this.still = 0; if ((this.walked += st) > 0.95) { this.walked = 0; const near = 1 / (1 + l * 0.14); d.sound.step(s.tread, 0.055 * near, d.pan(this.pos)); }
        // Would it now be in view? Then it stops just short.
        if (d.gaze.sees(this.mid(), 1.25)) { this.seen = true; if (this.pos.distanceTo(d.gaze.eye) < 3.2) this.pos.copy(was); }
      }
      if (!this.kind && !this.to) { const e = d.gaze.eye, ax = e.x - feet.x, az = e.z - feet.z, t = Math.max(0, Math.min(1, ((this.pos.x - feet.x) * ax + (this.pos.z - feet.z) * az) / Math.max(ax * ax + az * az, 1e-4))); got = Math.hypot(this.pos.x - feet.x - ax * t, this.pos.z - feet.z - az * t) < 1.35 && Math.abs(this.pos.y - feet.y) < 2.5; }
    }
    this.root.position.copy(this.pos); this.root.rotation.y = Math.atan2(-this.dir.x, -this.dir.z); if (this.twin) { this.twin.visible = true; this.twin.position.copy(this.root.position); this.twin.rotation.copy(this.root.rotation); }
    const f = 0.85 + 0.15 * Math.sin(d.t * 9) * Math.sin(d.t * 5.3); this.halo.set([{ p: this.lampAt(), s: 1.5, c: [0.95 * f, 0.5 * f, 0.18 * f] }]);
    return got;
  }
  lamp(): Lamp { return { p: this.lampAt(), c: [7, 3.8, 1.5], r: 9 }; }
  hide() { this.on = false; this.root.visible = false; this.halo.set([]); if (this.twin) this.twin.visible = false; }
  dispose() { for (const b of this.bin) b.dispose(); this.halo.dispose(); }
}

/** People with faces, stood about. */
export interface Soul { p: V3; r: number; seed: number; cast?: number; pose?: 'sit' | 'warm' | 'pray' | 'stand'; name?: string; title?: string; scale?: number; dye?: Rgb; trim?: Rgb; turns?: boolean }
export class Folk {
  readonly crowd: Crowd; readonly w: Walkers; readonly duck: Float32Array;
  constructor(k: Kit, parent: THREE.Object3D, readonly list: Soul[], ambient: Rgb) {
    const n = list.length; this.crowd = new Crowd(k.world, k.world.self, parent, n); this.crowd.ambient.setRGB(...ambient); this.duck = new Float32Array(n);
    const w = this.w = { count: n, pos: new Float32Array(n * 3), dir: new Float32Array(n * 3), up: new Float32Array(n * 3), speed: new Float32Array(n), seed: new Uint32Array(n), scale: new Float32Array(n).fill(1), uniform: new Float32Array(n * 3).fill(-1), trim: new Float32Array(n * 3), cast: new Uint8Array(n).fill(255), act: new Float32Array(n * ACT), idle: new Uint8Array(n).fill(255) } as Walkers;
    list.forEach((q, i) => { this.set(i, q.p, V(Math.sin(q.r), 0, Math.cos(q.r))); w.up.set([0, 1, 0], i * 3); w.seed[i] = q.seed; if (q.cast !== undefined) w.cast![i] = q.cast; if (q.scale) w.scale![i] = q.scale; if (q.dye) w.uniform!.set(q.dye, i * 3); if (q.trim) w.trim!.set(q.trim, i * 3); });
  }
  set(i: number, p: V3, dir: V3) { this.w.pos.set([p.x, p.y, p.z], i * 3); this.w.dir.set([dir.x, dir.y, dir.z], i * 3); }
  update(dt: number, t: number, cam: V3, f: V3 | null) {
    const w = this.w; this.list.forEach((q, i) => {
      const s = i * ACT, A = w.act!; A.fill(0, s, s + ACT); this.duck[i] = Math.max(0, this.duck[i]! - dt); const b = Math.sin(t * 1.3 + i * 2) * 0.015;
      if (this.duck[i]! > 0) A[s + 8] = 0.95; else if (q.pose === 'sit') A[s + 8] = 2; else if (q.pose === 'warm') { A.set([0.16, 1.02 + b, -0.42, 1, -0.16, 1.04 - b, -0.42, 1, 0.12, 0.12], s); } else if (q.pose === 'pray') { A.set([0.03, 1.24 + b, -0.24, 1, -0.03, 1.24 + b, -0.24, 1, 1, 0.06], s); }
      if (q.turns !== false) { let a = q.r; if (f && Math.hypot(f.x - q.p.x, f.z - q.p.z) < 4) a = Math.atan2(f.x - q.p.x, f.z - q.p.z); const o = i * 3, k = damp(3, dt), x = w.dir[o]! + (Math.sin(a) - w.dir[o]!) * k, z = w.dir[o + 2]! + (Math.cos(a) - w.dir[o + 2]!) * k, l = Math.hypot(x, z) || 1; w.dir[o] = x / l; w.dir[o + 2] = z / l; }
    });
    this.crowd.update(dt, t, w, cam);
  }
  dispose() { this.crowd.dispose(); }
}
export { Block, haloes };

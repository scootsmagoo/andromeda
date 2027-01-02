import * as THREE from 'three';
import { clamp, damp, type Rgb } from '../../core/math';
import { Rng, hash32 } from '../../core/rng';
import type { Sort } from '../../universe/underland';
import { PLANS } from '../life-plans';
import { Clay } from '../life-plans/kit/clay';
import { raise } from '../life-plans/kit/odd';
import type { LifePlan, OddSpec } from '../life-plans/kit/plan';
import { Pose, Stance } from '../life-plans/kit/pose';
import { boneTexture, planSkin } from '../life-plans/kit/skin';
import type { World } from '../world';
import type { UnderDeck } from './underland';

/** One sort of animal in one country. `at`: a named spot, or x and z as shares of the half width and length. */
interface Kin { plan: string; n: number; size: number; at: string | [number, number]; r: number; a: Rgb; b: Rgb; glow: Rgb; kind?: OddSpec['hide']['kind']; pattern?: number; seed?: number; pace: number; shy?: number; /** Metres over the ground it keeps to. */ air?: number; /** Lowest and highest ground it goes on. */ y?: [number, number]; /** Comes when it is called: see `lead`. */ calf?: boolean; /** Keeps out of sight till something brings it up. */ sunk?: number }
/** Nothing here lives anywhere else: bodies known from above, and what the dark has made of them. */
export const KIN: Record<Sort, readonly Kin[]> = {
  glowwood: [{ plan: 'lanternwing', n: 5, size: 2.2, at: 'w1', r: 42, a: [0.16, 0.2, 0.26], b: [0.5, 0.6, 0.62], glow: [0.3, 1, 0.9], pace: 1.3, kind: 'fur' }, { plan: 'hermit', n: 4, size: 2.3, at: 'end', r: 13, a: [0.3, 0.28, 0.34], b: [0.55, 0.45, 0.6], glow: [0.9, 0.4, 1], pace: 0.5 }, { plan: 'palm', n: 4, size: 1.3, at: 'camp', r: 30, a: [0.5, 0.46, 0.5], b: [0.3, 0.2, 0.36], glow: [1, 0.5, 0.8], pace: 1.1, shy: 7 }],
  stillsea: [{ plan: 'wader', n: 7, size: 2, at: 'camp', r: 36, a: [0.5, 0.53, 0.55], b: [0.3, 0.5, 0.56], glow: [0.3, 1, 0.9], pace: 0.7, shy: 8, y: [-1.1, 1.4] }, { plan: 'skate', n: 6, size: 2.6, at: 'w2', r: 60, a: [0.1, 0.15, 0.2], b: [0.3, 0.6, 0.7], glow: [0.2, 0.9, 1], pace: 2.6, air: 8.6, y: [-30, -3] }, { plan: 'reefwalker', n: 1, size: 9, at: 'slow', r: 5, a: [0.1, 0.16, 0.19], b: [0.3, 0.5, 0.52], glow: [0.3, 1, 0.9], pace: 0.25, y: [-30, -3], sunk: 24 }, { plan: 'hermit', n: 2, size: 1.7, at: 'w0', r: 12, a: [0.3, 0.33, 0.33], b: [0.5, 0.56, 0.5], glow: [0.4, 1, 0.9], pace: 0.4 }],
  chime: [{ plan: 'hoop', n: 5, size: 1.9, at: 's1', r: 40, a: [0.42, 0.36, 0.56], b: [0.75, 0.7, 0.85], glow: [0.8, 0.6, 1], pace: 2.2, kind: 'scale', shy: 6, y: [-1, 9] }, { plan: 'palm', n: 4, size: 1.5, at: 'who', r: 26, a: [0.5, 0.4, 0.56], b: [0.2, 0.3, 0.5], glow: [0.5, 0.8, 1], pace: 1, kind: 'scale', shy: 5 }, { plan: 'kite', n: 3, size: 2.5, at: 's1', r: 30, a: [0.3, 0.3, 0.45], b: [0.7, 0.55, 0.85], glow: [1, 0.6, 0.9], pace: 0.8, y: [14, 50] }],
  hanging: [{ plan: 'kite', n: 6, size: 3.2, at: 's0', r: 46, a: [0.42, 0.32, 0.24], b: [0.62, 0.52, 0.4], glow: [1, 0.7, 0.35], pace: 0.7 }, { plan: 'gardener', n: 2, size: 3.4, at: 's0', r: 42, a: [0.2, 0.26, 0.28], b: [0.4, 0.5, 0.48], glow: [0.3, 0.9, 1], pace: 0.6 }, { plan: 'delver', n: 4, size: 1.7, at: 's0', r: 50, a: [0.5, 0.44, 0.42], b: [0.3, 0.22, 0.2], glow: [1, 0.6, 0.3], pace: 1 }],
  age: [{ plan: 'reefwalker', n: 2, size: 5.2, at: 'w0', r: 30, a: [0.24, 0.28, 0.16], b: [0.44, 0.4, 0.2], glow: [1, 0.8, 0.4], pace: 1.3, kind: 'hide', y: [1, 14] }, { plan: 'strider', n: 2, size: 12, at: 'w1', r: 40, a: [0.34, 0.24, 0.14], b: [0.16, 0.1, 0.06], glow: [1, 0.7, 0.3], pace: 2.2 }, { plan: 'pair', n: 5, size: 2.4, at: 'end', r: 34, a: [0.46, 0.2, 0.09], b: [0.1, 0.08, 0.06], glow: [1, 0.5, 0.2], pace: 1.2, shy: 9, pattern: 1 }, { plan: 'bowler', n: 5, size: 1.5, at: 'who', r: 30, a: [0.2, 0.25, 0.1], b: [0.5, 0.45, 0.2], glow: [0.9, 0.9, 0.3], pace: 1.1, shy: 4 }],
  chasm: [{ plan: 'courtier', n: 5, size: 1.9, at: 's0', r: 40, a: [0.1, 0.28, 0.24], b: [0.6, 0.5, 0.16], glow: [0.4, 1, 0.6], pace: 1, shy: 5, y: [-1, 9] }, { plan: 'lanternwing', n: 4, size: 1.9, at: 'camp', r: 36, a: [0.34, 0.36, 0.2], b: [0.7, 0.66, 0.4], glow: [0.9, 1, 0.5], pace: 1.2 }, { plan: 'caravan', n: 1, size: 1.8, at: 's0', r: 40, a: [0.28, 0.2, 0.1], b: [0.5, 0.46, 0.2], glow: [0.6, 1, 0.4], pace: 0.8, y: [-1, 9] }],
  salt: [{ plan: 'delver', n: 5, size: 1.6, at: 's2', r: 42, a: [0.7, 0.62, 0.58], b: [0.8, 0.74, 0.7], glow: [1, 0.75, 0.5], pace: 0.9, shy: 4 }, { plan: 'kite', n: 4, size: 2.8, at: 's2', r: 50, a: [0.75, 0.72, 0.7], b: [0.8, 0.6, 0.5], glow: [1, 0.85, 0.6], pace: 0.8 }],
  fog: [{ plan: 'pair', n: 1, size: 1.35, at: 'w0', r: 9, a: [0.5, 0.48, 0.46], b: [0.3, 0.33, 0.4], glow: [1, 0.75, 0.4], pace: 0.9, calf: true }, { plan: 'pair', n: 1, size: 1.35, at: 'w1', r: 9, a: [0.52, 0.46, 0.42], b: [0.3, 0.33, 0.4], glow: [1, 0.75, 0.4], pace: 0.9, calf: true }, { plan: 'pair', n: 1, size: 1.35, at: 'w2', r: 9, a: [0.46, 0.48, 0.5], b: [0.3, 0.33, 0.4], glow: [1, 0.75, 0.4], pace: 0.9, calf: true }, { plan: 'strider', n: 2, size: 15, at: 's1', r: 60, a: [0.3, 0.32, 0.38], b: [0.14, 0.16, 0.2], glow: [0.6, 0.8, 1], pace: 2, y: [-20, 3] }, { plan: 'skate', n: 7, size: 2.3, at: 's1', r: 52, a: [0.3, 0.34, 0.42], b: [0.6, 0.66, 0.74], glow: [0.5, 0.8, 1], pace: 3, air: 7.4, y: [-20, -2], shy: 5 }, { plan: 'pair', n: 3, size: 2.6, at: 'fold', r: 9, a: [0.5, 0.48, 0.46], b: [0.28, 0.3, 0.36], glow: [1, 0.75, 0.4], pace: 0.6 }],
  plumb: [{ plan: 'lanternwing', n: 3, size: 1.3, at: 'end', r: 7, a: [0.2, 0.3, 0.24], b: [0.5, 0.66, 0.5], glow: [0.4, 1, 0.7], pace: 0.8 }],
  cells: [{ plan: 'palm', n: 4, size: 0.9, at: 'mid', r: 4, a: [0.55, 0.34, 0.12], b: [0.25, 0.14, 0.06], glow: [1, 0.6, 0.15], pace: 0.8, shy: 3 }],
  sump: [{ plan: 'hermit', n: 2, size: 1, at: 's0', r: 7, a: [0.3, 0.33, 0.33], b: [0.5, 0.56, 0.5], glow: [0.4, 1, 0.9], pace: 0.3 }, { plan: 'skate', n: 2, size: 1.2, at: 's1', r: 12, a: [0.1, 0.16, 0.22], b: [0.3, 0.6, 0.7], glow: [0.2, 0.9, 1], pace: 1.2, air: 2.4, y: [-14, -5] }],
  bellows: [{ plan: 'bowler', n: 4, size: 0.9, at: 's1', r: 16, a: [0.4, 0.34, 0.26], b: [0.6, 0.55, 0.45], glow: [0.5, 0.8, 1], pace: 1, shy: 4 }],
  lowair: [{ plan: 'hermit', n: 3, size: 1.1, at: 's0', r: 16, a: [0.4, 0.38, 0.14], b: [0.55, 0.55, 0.2], glow: [0.9, 1, 0.2], pace: 0.3 }],
  den: [{ plan: 'hermit', n: 1, size: 5.5, at: 'beast', r: 0.1, a: [0.24, 0.24, 0.22], b: [0.42, 0.44, 0.36], glow: [0.3, 1, 0.85], pace: 0.4 }],
  loose: [{ plan: 'lanternwing', n: 4, size: 1.2, at: 't4', r: 3, a: [0.36, 0.3, 0.5], b: [0.7, 0.6, 0.9], glow: [0.7, 0.5, 1], pace: 0.5 }],
};
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), P = new THREE.Vector3(), Z = new THREE.Vector3(), L = new THREE.Vector3();
/** One animal, and what it has in mind. */
export interface Beast { kin: Kin; S: Stance; pos: THREE.Vector3; home: THREE.Vector3; to: THREE.Vector3; wait: number; v: number; want: number; /** Somebody it follows, or a place it is off to. */ lead: THREE.Vector3 | null; line: number; drawn: number; bolt: number; /** Metres of it that are not to be seen yet. */ sink: number }
interface Herd { kin: Kin; plan: LifePlan; genes: unknown; pose: Pose; mesh: THREE.InstancedMesh; tex: THREE.DataTexture; aPose: THREE.InstancedBufferAttribute; all: Beast[] }

/** Bodies first, a little at a time, while somebody walks up; then whoever lives in them, once there is somewhere to stand. */
export class UnderLife {
  readonly herds: Herd[] = []; private made: { kin: Kin; plan: LifePlan; genes: unknown; geo: THREE.BufferGeometry; spec: OddSpec }[] = []; private work: Generator<void, void> | null; private mats: THREE.Material[] = []; private time = { value: 0 }; private turn = 0; readonly cries: { b: Beast; what: string }[] = [];
  constructor(private world: World, readonly sort: Sort, private seed: number) { this.work = this.grow(); }
  private *grow(): Generator<void, void> {
    for (const [i, kin] of KIN[this.sort].entries()) {
      const plan = PLANS.get(kin.plan); if (!plan) continue; const same = this.made.find((m) => m.kin.plan === kin.plan && kin.calf && m.kin.calf), coat = { a: kin.a, b: kin.b, belly: [kin.b[0] * 0.8 + 0.1, kin.b[1] * 0.8 + 0.1, kin.b[2] * 0.8 + 0.1] as Rgb, glow: kin.glow };
      const spec: OddSpec = { id: kin.plan, seed: hash32(this.seed, same ? 77 : i, 0xbea5), ride: false, hide: { coat, flush: kin.glow, pattern: kin.pattern ?? i % 5, fine: 1.1, strong: 0.8, kind: kin.kind ?? 'hide', pupil: i % 3, seed: 0.3 + i * 0.13 }, w: { type: 'exotic', glow: kin.glow, flora: [0.1, 0.2, 0.1], rock: [0.2, 0.2, 0.2], sand: [0.3, 0.3, 0.3], gravity: 9 } };
      if (same) { this.made.push({ kin, plan, genes: same.genes, geo: same.geo, spec }); continue; } const genes = raise(plan, spec), c = new Clay(false, coat.a); plan.build(c, genes); yield; const geo = yield* c.fire((plan.cell ?? 0.04) * 1.15); geo.computeBoundingSphere(); this.made.push({ kin, plan, genes, geo, spec }); yield;
    }
  }
  step(): boolean { const w = this.work; if (w?.next().done) this.work = null; return !this.work; }
  /** Lets them in. */
  settle(deck: UnderDeck) {
    while (this.work) this.step(); const r = new Rng(hash32(this.seed, 0x1fe)), p = deck.plan;
    for (const m of this.made) {
      const k = m.kin, bones = m.plan.bones(m.genes), tex = boneTexture(bones.length, k.n), { mat } = planSkin(m.spec.hide, k.size, this.world.self, this.world.tex.detail, this.time, tex); this.mats.push(mat); const g = new THREE.InstancedBufferGeometry(); for (const [n, a] of Object.entries(m.geo.attributes)) g.setAttribute(n, a); g.index = m.geo.index; const A = new THREE.InstancedBufferAttribute(new Float32Array(k.n * 4), 4); g.setAttribute('aPose', A); g.boundingSphere = m.geo.boundingSphere;
      const mesh = new THREE.InstancedMesh(g, mat, k.n); mesh.frustumCulled = false; mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); deck.group.add(mesh); const at = typeof k.at === 'string' ? deck.spot(k.at) : new THREE.Vector3(k.at[0] * p.A, 20, p.zc + k.at[1] * p.B), h: Herd = { kin: k, plan: m.plan, genes: m.genes, pose: new Pose(bones), mesh, tex, aPose: A, all: [] };
      for (let i = 0; i < k.n; i++) { const S = new Stance(); S.s = k.size; S.ph = r.next(); S.shade = r.next(); S.walk = k.pace; S.dash = k.pace * 4; S.glow = 1; const b: Beast = { kin: k, S, pos: new THREE.Vector3(), home: at.clone(), to: new THREE.Vector3(), wait: r.range(0, 6), v: 0, want: 0, lead: null, line: i, drawn: -1, bolt: 0, sink: k.sunk ?? 0 }; S.high = (x, z) => deck.rock.floor(x, b.pos.y + 0.6, z, 12) ?? b.pos.y; if (!this.place(deck, b, r)) b.pos.copy(at); b.to.copy(b.pos); S.head = r.range(0, 6.28); m.plan.begin?.(S, m.genes); h.all.push(b); } this.herds.push(h);
    }
  }
  private place(deck: UnderDeck, b: Beast, r: { next(): number }): boolean { const q = this.find(deck, b, r, b.home, b.kin.r); if (!q) return false; b.pos.copy(q); return true; }
  /** Somewhere it could stand, within `far` of a place. */
  private find(deck: UnderDeck, b: Beast, r: { next(): number }, c: THREE.Vector3, far: number): THREE.Vector3 | null {
    const [lo, hi] = b.kin.y ?? [deck.plan.sea !== undefined ? 0.2 : -99, 99]; for (let i = 0; i < 9; i++) { const a = r.next() * 6.283, q = Math.sqrt(r.next()) * far, x = c.x + Math.sin(a) * q, z = c.z + Math.cos(a) * q; if (z > -20 || deck.rock.at(x, c.y + 3, z) < 0.5) continue; const y = deck.rock.floor(x, Math.min(c.y + 7, hi + 2), z, 60); if (y === null || y < lo || y > hi || deck.rock.at(x, y + b.kin.size * 1.1, z) < b.kin.size * 0.5 || (b.kin.calf && y > 2) || deck.rock.normal(x, y + 0.5, z, { x: 0, y: 1, z: 0 }).y < 0.7) continue; return P.set(x, y, z); } return null;
  }
  get all() { return this.herds.flatMap((h) => h.all); }
  nearest(p: THREE.Vector3, far: number, ok: (b: Beast) => boolean = () => true): Beast | null { let best: Beast | null = null; for (const h of this.herds) for (const b of h.all) { const d = b.pos.distanceTo(p); if (d < far && ok(b)) { far = d; best = b; } } return best; }
  update(deck: UnderDeck, dt: number, time: number, feet: THREE.Vector3 | null, loud: boolean) {
    this.time.value = time % 4096; this.turn++; this.cries.length = 0; const eye = deck.u.uEye.value, look = L.set(0, 0, -1).applyQuaternion(this.world.camera.quaternion).applyQuaternion(Q.copy(deck.quat).invert()), rnd = { next: Math.random };
    for (const h of this.herds) {
      let moved = false; for (const b of h.all) {
        const k = b.kin, S = b.S, d = feet ? Math.hypot(feet.x - b.pos.x, feet.z - b.pos.z) : 99, was = S.head; b.wait -= dt; b.bolt -= dt;
        if (feet && k.shy && !b.lead && b.bolt <= 0 && d < k.shy * (loud ? 1.6 : 0.7)) { b.bolt = 2.5; const q = this.find(deck, b, rnd, P.copy(b.pos).add(Z.set(b.pos.x - feet.x, 0, b.pos.z - feet.z).normalize().multiplyScalar(14)).clone(), 7); if (q) { b.to.copy(q); b.wait = 9; } }
        if (b.lead) b.to.copy(b.lead); else if (b.wait <= 0) { b.wait = 6 + Math.random() * 14; const q = Math.random() < 0.7 ? this.find(deck, b, rnd, b.home, k.r) : null; if (q) b.to.copy(q); }
        const dx = b.to.x - b.pos.x, dz = b.to.z - b.pos.z, l = Math.hypot(dx, dz), stop = b.lead ? k.size * 1.7 + 0.8 : 0.6; b.want = l < stop ? 0 : b.lead ? Math.min(6.5, 1.2 + (l - stop) * 0.9) : b.bolt > 0 ? k.pace * 3.4 : k.pace; b.v += (b.want - b.v) * damp(2.2, dt);
        if (l > 0.3 && b.want > 0) { const a = Math.atan2(dx, dz), e = ((a - S.head + Math.PI * 3) % (Math.PI * 2)) - Math.PI; S.head += clamp(e, -1, 1) * Math.min(1, dt * (b.lead ? 3.4 : 1.5)); }
        if (b.v > 0.02) { const nx = b.pos.x + Math.sin(S.head) * b.v * dt, nz = b.pos.z + Math.cos(S.head) * b.v * dt, y = deck.rock.floor(nx, b.pos.y + 1, nz, 30), [lo, hi] = k.y ?? [-99, 99]; if (y === null || (!b.lead && (Math.abs(y - b.pos.y) > 0.5 + b.v * dt * 2 || y < lo - 0.4 || y > hi + 1)) || deck.rock.at(nx, y + k.size * 0.8 + 0.4, nz) < k.size * 0.3) { b.v = 0; if (!b.lead) b.wait = Math.min(b.wait, 1); } else { b.pos.x = nx; b.pos.z = nz; b.pos.y += (y - b.pos.y) * (Math.abs(y - b.pos.y) > 2 ? 1 : damp(9, dt)); } }
        // Drawn if anybody could see it, and posed every frame only if they could see it well.
        const far = Math.hypot(b.pos.x - eye.x, b.pos.y - eye.y, b.pos.z - eye.z), ahead = (b.pos.x - eye.x) * look.x + (b.pos.y - eye.y) * look.y + (b.pos.z - eye.z) * look.z, every = ahead < -k.size * 2 ? 12 : far < k.size * 26 ? 1 : 3; if (b.drawn >= 0 && (this.turn + b.line) % every) continue;
        const t = this.time.value, step = clamp(t - S.t, 0, 0.1); S.t = t; S.dt = step; S.x = b.pos.x; S.z = b.pos.z; S.v = b.v; S.y = b.pos.y; if (dt > 0) S.spin += (clamp((((S.head - was + Math.PI * 3) % (Math.PI * 2)) - Math.PI) / dt, -4, 4) - S.spin) * Math.min(1, dt * 8); S.mood = b.bolt > 0 ? 'afraid' : b.lead ? 'keen' : 'calm'; S.down = b.v < 0.05 && !b.lead ? clamp(Math.sin(t * 0.13 + S.ph * 9) * 2, 0, 1) : 0; if (feet) { S.px = feet.x - b.pos.x; S.pz = feet.z - b.pos.z; S.pd = d; } S.dark = 1;
        const cry = S.cries; for (let i = b.drawn < 0 ? 12 : 1; i > 0; i--) { S.tick++; h.plan.pose(h.pose, S, h.genes); } b.drawn = this.turn; if (S.cries !== cry) this.cries.push({ b, what: S.cry }); (h.tex.image.data as Float32Array).set(h.pose.m, b.line * h.pose.m.length); h.aPose.setXYZW(b.line, b.line, 1, S.flush, S.ph); const air = k.air ? k.air + 0.5 * Math.sin(t * 0.5 + S.ph * 9) : 0; h.mesh.setMatrixAt(b.line, M.compose(P.set(b.pos.x, b.pos.y + air - b.sink, b.pos.z), Q.setFromAxisAngle(UP, S.head), Z.setScalar(k.size))); moved = true;
      }
      if (moved) { h.tex.needsUpdate = h.aPose.needsUpdate = h.mesh.instanceMatrix.needsUpdate = true; }
    }
  }
  /** Out of one room, and ready for the next. */
  leave() { for (const h of this.herds) { h.mesh.removeFromParent(); h.mesh.dispose(); h.tex.dispose(); } for (const m of this.mats) m.dispose(); this.herds.length = this.mats.length = 0; }
  dispose() { this.leave(); this.work = null; for (const m of this.made) m.geo.dispose(); this.made.length = 0; }
}

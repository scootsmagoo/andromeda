import * as THREE from 'three';
import { clamp, damp, saturate } from '../core/math';
import { BLANKETS, type Build, type Tack } from '../universe/beasts';
import { PLANS } from './life-plans';
import { Clay } from './life-plans/kit/clay';
import { raise } from './life-plans/kit/odd';
import type { LifePlan, OddSpec, Saddle } from './life-plans/kit/plan';
import { Pose, Stance } from './life-plans/kit/pose';
import { BONES, boneTexture, planSkin } from './life-plans/kit/skin';
import { patchLit, type LitUniforms } from './lit';
import { Bearing, Steed } from './steed';
import { TACK_COLOR, TACK_PARS, lampAt, padOf, sew, type Frame } from './tack';
import type { World } from './world';

/** What a pet is drawn as, whichever sort of body it has. */
export type Ride = Pick<Steed, keyof Steed>;
const M = new THREE.Matrix4(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3();

/** The animal with its name on it, by itself: one with a body plan of its own (src/render/life-plans), with somewhere to sit. Same axes, same manners as a `Steed`. */
class OddSteed implements Ride {
  readonly group = new THREE.Group(); readonly bear = new Bearing(); readonly air = null; readonly beast = null; readonly stand = 0; readonly fresh = null; ready = false; half: number; broad: boolean;
  private genes: unknown; private pose: Pose; private S = new Stance(); private tex: THREE.DataTexture; private mats: THREE.Material[] = []; private coat: THREE.Material; private depth: THREE.MeshDepthMaterial; private leather: THREE.Material; private body: THREE.InstancedMesh | null = null; private gear: THREE.Mesh | null = null; private sad: Saddle; private frame: Frame; private wants: Tack | null = null; private top = 0; private lit0 = false; private dead = false; private clothA = { value: new THREE.Color() }; private clothB = { value: new THREE.Color() }; private o: OddSpec; private seat3 = new THREE.Matrix4(); private last = -1;
  constructor(world: World, lit: LitUniforms, private time: { value: number }, private plan: LifePlan, build: Build & { kind: 'ground' }, readonly size: number, private ph: number, private shade: number) {
    const o = (this.o = build.spec.odd!); this.genes = raise(plan, o); const B = plan.bones(this.genes), S = this.S, d = this.sad = plan.saddle?.(this.genes) ?? { bone: 0, at: [0, 1, 0], half: 0.2, nose: 0.6, brow: 1 }; this.pose = new Pose(B); this.tex = boneTexture(B.length, 1); this.half = d.half * size; this.broad = this.half > 0.47;
    S.s = size; S.ph = ph; S.shade = shade; S.tame = true; S.high = (x, z) => { const c = Math.cos(S.head), s = Math.sin(S.head), dx = x - S.x, dz = z - S.z; return clamp((dx * s + dz * c) * this.bear.ahead + (dz * s - dx * c) * this.bear.left, -1.2 * size, 1.2 * size); };
    const { mat, uniforms } = planSkin(o.hide, size, lit, world.tex.detail, time, this.tex); this.coat = mat;
    this.depth = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide }); this.depth.onBeforeCompile = (s) => { Object.assign(s.uniforms, uniforms); s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${BONES}`).replace('#include <begin_vertex>', '#include <begin_vertex>\nvec3 dn = normal; rig(transformed, dn);'); }; this.depth.customProgramCacheKey = () => 'odd-steed-depth';
    this.leather = patchLit(new THREE.MeshStandardMaterial({ roughness: 0.8, side: THREE.DoubleSide }), lit, { key: 'odd-steed-tack', uniforms: { uDetail: { value: world.tex.detail }, uClothA: this.clothA, uClothB: this.clothB }, vertPars: 'attribute vec4 aTack; varying vec4 vT; varying vec3 vW;', vertNormal: 'vT = aTack; vW = position;', vertBegin: '', fragPars: TACK_PARS, color: TACK_COLOR, rough: 'roughnessFactor = tkRough; ', emissive: 'metalnessFactor = tkMetal; totalEmissiveRadiance += tkGlow * vec3(1.0, 0.56, 0.2) * 2.2;' });
    this.mats.push(this.coat, this.depth, this.leather); plan.begin?.(S, this.genes); this.group.visible = false;
    // The saddler is told it is a barrel, of the right width, with its top where the top is.
    const w = d.half * 1.12, h = d.deep ?? Math.min(w * 1.1, d.at[1] * 0.7), cy = d.at[1] - h; this.frame = { hide: (q, v) => { const a = Math.atan2(v[0], v[1]), x = Math.sin(a), y = Math.cos(a), r = 1 / Math.hypot(x / w, y / h); return [x * r, cy + y * r, q[2]]; }, axis: () => cy, size, seat: d.at[2], half: this.half, broad: this.broad, wings: false };
  }
  *grow(): Generator<void, void> {
    const c = new Clay(false, this.o.hide.coat.a); this.plan.build(c, this.genes); yield; const g = yield* c.fire(this.plan.cell ?? 0.04); if (this.dead) return g.dispose();
    g.setAttribute('aPose', new THREE.InstancedBufferAttribute(new Float32Array([0, 1, 0, this.ph]), 4)); const q = (this.body = new THREE.InstancedMesh(g, this.coat, 1)); q.setMatrixAt(0, M.identity()); q.frustumCulled = false; q.castShadow = q.receiveShadow = true; q.customDepthMaterial = this.depth; q.scale.setScalar(this.size); this.group.add(q); this.ready = true; if (this.wants) this.dress(this.wants);
  }
  dress(t: Tack) {
    this.wants = { ...t }; this.top = padOf(t); this.lit0 = t.lamp; if (!this.ready) return; if (this.gear) { this.gear.removeFromParent(); this.gear.geometry.dispose(); this.gear = null; } const c = BLANKETS[t.blanket] ?? BLANKETS[4]!; this.clothA.value.setRGB(...c.a); this.clothB.value.setRGB(...c.b);
    const g = sew(this.frame, t); if (g) { const m = (this.gear = new THREE.Mesh(g, this.leather)); m.matrixAutoUpdate = false; m.castShadow = m.receiveShadow = true; m.frustumCulled = false; this.group.add(m); }
  }
  /** Where the saddle's bone has got to: body units in, metres out. */
  private bone() { const m = this.pose.m, o = this.sad.bone * 12, k = this.size; return this.seat3.set(m[o]! * k, m[o + 1]! * k, m[o + 2]! * k, m[o + 3]! * k, m[o + 4]! * k, m[o + 5]! * k, m[o + 6]! * k, m[o + 7]! * k, m[o + 8]! * k, m[o + 9]! * k, m[o + 10]! * k, m[o + 11]! * k, 0, 0, 0, 1); }
  seat(out: THREE.Vector3, turn: THREE.Quaternion) { const m = this.bone(), a = this.sad.at; out.set(a[0], a[1] + this.top / this.size, a[2]).applyMatrix4(m); m.extractBasis(X, Y, Z); Z.normalize(); X.crossVectors(Y.normalize(), Z).normalize(); Y.crossVectors(Z, X); turn.setFromRotationMatrix(M.makeBasis(X, Y, Z)); return out; }
  lamp(out: THREE.Vector3) { return this.lit0 && this.ready ? out.set(...lampAt(this.frame)).applyMatrix4(this.bone()) : null; }
  get back() { return this.sad.at[1] * this.size; } get nose() { return this.sad.nose * this.size; } get brow() { return this.sad.brow * this.size; } get falls() { return this.S.falls; }
  step(dt: number, v: number, walk: number, gallop: number, spin: number) { const S = this.S, b = this.bear; S.walk = walk; S.dash = gallop; S.head += spin * dt; S.spin += (spin - S.spin) * damp(8, dt); S.v = v; S.x += Math.sin(S.head) * v * dt; S.z += Math.cos(S.head) * v * dt; if (S.x * S.x + S.z * S.z > 1e8) { S.x = S.z = 0; S.feet = null; } b.gait = saturate(v / gallop); }
  update() {
    const S = this.S, b = this.bear, t = this.time.value, first = this.last < 0, dt = first ? 0.03 : clamp(t - this.last, 0, 0.1); this.last = t; S.t = t; S.dt = dt; S.down = clamp(b.graze, 0, 1); S.low = clamp(b.crouch, 0, 1); S.look = b.yaw; S.up = b.up; S.mood = b.crouch > 0.85 ? 'asleep' : 'calm'; S.y = 0;
    S.tick++; for (let i = first ? 30 : 1; i > 0; i--) { this.plan.pose(this.pose, S, this.genes); if (first) S.t += dt; } (this.tex.image.data as Float32Array).set(this.pose.m); this.tex.needsUpdate = true; if (this.gear) { this.gear.matrix.copy(this.bone()); this.gear.matrixWorldNeedsUpdate = true; } this.group.visible = this.ready; void this.shade;
  }
  get flesh() { return this.body?.geometry ?? null; }
  dispose() { this.dead = true; for (const m of [this.body, this.gear]) m?.geometry.dispose(); this.body?.dispose(); for (const m of this.mats) m.dispose(); this.tex.dispose(); this.group.removeFromParent(); }
}
/** Draws one of the player's, whatever it is. */
export function steedOf(world: World, lit: LitUniforms, time: { value: number }, build: Build, size: number, ph: number, shade: number, fresh: THREE.BufferGeometry | null = null): Ride {
  const plan = build.kind === 'ground' && build.spec.odd ? PLANS.get(build.spec.odd.id) : undefined; return plan ? new OddSteed(world, lit, time, plan, build as Build & { kind: 'ground' }, size, ph, shade) : new Steed(world, lit, time, build, size, ph, shade, fresh);
}
/** How much faster or slower than its legs would say, for those with a body plan of their own. */
export const hurry = (b: Build) => (b.kind === 'ground' && b.spec.odd ? PLANS.get(b.spec.odd.id)?.saddle?.(null)?.speed ?? 1 : 1);

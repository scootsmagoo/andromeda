import * as THREE from 'three';
import { clamp, damp } from '../../core/math';
import { Rng } from '../../core/rng';
import type { World } from '../world';
import { rope } from './swarm-murmur';
import { BONES } from './swarm-rig';
import { Flock } from './swarm-flock';
import { bond, queue, type Stand } from './swarm-sculpt';

type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), a = V(), q0 = new THREE.Quaternion(), one = V(1, 1, 1);
const MANY = { least: 1600, low: 3600, medium: 7225, high: 9216 } as const;
/** Ways the bands are tipped. */
const TIP = [V(1, 0, 0.25), V(0.3, 0.2, 1), V(0.75, 0, -0.7)].map((v, i) => new THREE.Quaternion().setFromAxisAngle(v.normalize(), [0.35, 1.1, 1.25][i]!)), SPIN = [1.5, -1.15, 0.9] as const, UP = V(0, 1, 0);

/** Three bands of feathers going round a ship, one to a bone, and a loose shell of the rest. One unit is how far out they fly. */
function bands(many: number): Stand {
  const r = new Rng(77), A = new Float32Array(many * 4), B = new Float32Array(many * 4);
  for (let i = 0; i < many; i++) {
    const loose = r.chance(0.2), t = r.range(0, 6.2832), b = Math.floor(r.next() * 3), feather = Math.abs(((t * 18) / 6.2832) % 1 - 0.5) * 2, y = loose ? r.range(-0.9, 0.9) : (r.next() + r.next() - 1) * 0.3 * (0.35 + 0.65 * feather), w = Math.sqrt(Math.max(0.05, 1 - y * y)) * (loose ? r.range(0.96, 1.1) : 1 + b * 0.04);
    A.set([Math.cos(t) * w, y, Math.sin(t) * w, bond(b, b, 1)], i * 4); B.set([Math.cos(t), y * 0.8, Math.sin(t), feather > 0.86 && !loose ? 1 : 0], i * 4);
  } return queue({ A, B });
}

/** A few thousand of them round one ship, wherever it goes: in, round, and out along a line. Reckoned from the ship itself, so nothing is left behind at speed. */
export class Escort {
  readonly flock: Flock; private ring: [THREE.DataTexture, THREE.DataTexture]; private line: [THREE.DataTexture, THREE.DataTexture]; private was = V(); private lag = V(); private begun = false; private hitT = 9; private hitAt = V(); private old = new THREE.Quaternion(); private t = 0; private flung = false; form = 0;
  /** Bones of the spear, metres from the ship. */ readonly pts: V3[] = Array.from({ length: BONES }, () => V());
  constructor(world: World, readonly R: number) {
    const F = (this.flock = new Flock(world, MANY[world.tier], Math.max(1.5, R * 0.055), R * 0.9)), u = F.u; this.ring = F.cast(bands(F.many)); this.line = F.cast(rope(F.many)); u.uAlong.value = 0; u.uCourt.value = 0; u.uPart.value = 0.01; u.uSolid.value = 0; u.uShare.value = 0.97; u.uUnit.value = R; u.uThin.value = 0.001; u.uHaze.value = 0.03; u.uLoose.value = 0.03; u.uBright.value.multiplyScalar(1.25); u.uHeal.value = 0.9; [u.uA.value, u.uB.value] = this.ring;
  }
  /** A shot has been eaten there, metres from the ship. */
  hit(p: V3) { this.hitT = 0; this.hitAt.copy(p); this.flock.u.uGlee.value = Math.min(1, this.flock.u.uGlee.value + 0.35); }
  fling() { const u = this.flock.u; this.flung = true; [u.uA.value, u.uB.value] = this.line; u.uLoose.value = 0.008; }
  /** `gone` 0 to 1: letting go and streaming away behind. */
  step(dt: number, time: number, here: V3, cam: V3, vel: V3, quat: THREE.Quaternion, sun: V3, gone: number) {
    const F = this.flock, u = F.u, R = this.R; this.t += dt; if (!this.begun) { this.begun = true; this.was.copy(vel); this.old.copy(quat); u.uMid.value.set(0, R * 4, R * 26).applyQuaternion(quat); } F.at.copy(here);
    // Whoever is watching from behind looks in past the near ones, and may see what there is to shoot at.
    const d = cam.distanceTo(here); if (this.flung) { u.uNear.value.set(8, 26); u.uFat.value = 3.4; u.uQuick.value = 24; u.uClear.value = 0; } else { u.uNear.value.set(d * 0.72, d * 1.02); u.uClear.value = 0.9; }
    // They fall behind a little when it hurries, and swing wide when it turns.
    a.copy(vel).sub(this.was).multiplyScalar(0.3); this.was.copy(vel); this.lag.lerp(a.clampLength(0, R * 0.5), damp(8, dt)); u.uMove.value.copy(this.lag); this.old.slerp(quat, damp(3.2, dt));
    u.uBody.value.setScalar(R * (3 + 12 * gone)); u.uMid.value.lerp(a.set(0, 0, R * (gone ? 90 * gone : 0)).applyQuaternion(quat), damp(gone ? 2 : 1.7, dt)); this.form = gone ? Math.max(0, this.form - dt * 1.4) : Math.min(1, this.form + dt / 1.5); u.uForm.value = this.form * 1.05; u.uTop.value = this.flung ? 30000 : R * 30; u.uStiff.value = this.flung ? 16 : 5.5; u.uDrift.value.set(0, 0, 0);
    if (this.flung) { u.uRoot.value.makeScale(R, R, R); this.pts.forEach((p, i) => u.uBone.value[i]!.makeTranslation(a.copy(p).divideScalar(R))); }
    else { u.uRoot.value.compose(a.set(0, 0, 0), this.old, one.setScalar(R)); one.set(1, 1, 1); TIP.forEach((q, i) => u.uBone.value[i]!.compose(a.set(0, 0, 0), q0.setFromAxisAngle(UP, this.t * SPIN[i]!).premultiply(q), one)); }
    F.lay(dt, this.t <= dt * 1.5); this.hitT += dt; const e = F.events[0]!; e.kind = this.hitT < 0.45 ? 2 : 0; e.at.copy(this.hitAt).add(here); e.reach = R * 1.6; e.push = R * 14; e.x = this.hitT * R * 3.4; e.y = R * 0.3; u.uGlee.value *= Math.exp(-dt * 1.6); F.step(dt, time, sun);
  }
  dispose() { this.flock.dispose(); }
}
export const shieldSize = (ship: number) => clamp(ship * 1.9 + 8, 22, 130);

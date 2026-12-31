import * as THREE from 'three';
import { clamp, damp, smoothstep } from '../../../core/math';
import { Android, type AndroidPose } from '../../../render/android';
import type { World } from '../../../render/world';
import type { ArmId } from '../../../universe/smallarms';
import type { Walker } from '../kit';
import { SKIN, type Plan } from './plan';

type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), a = V(), q0 = new THREE.Quaternion(), m4 = new THREE.Matrix4(), O = V();
/** The other way round across the line. */
export const flip = (p: V3, out: V3) => out.set(-p.x, p.y, p.z);

/** `copy`: does what the player does. `walk`: is on its way somewhere of its own. `stay`: stands, sits or kneels where it is, and looks at whoever is there. `duel`: both at once. */
export type Mind = 'copy' | 'walk' | 'stay' | 'duel';
export type Stance = 'stand' | 'sit' | 'kneel' | 'caught';

/**
 * The player's reflection. It has their body, turned the other way round, and a floor and walls of its own to do the same things on:
 * where a wall stops it, it is left behind, and from then on they are out of step.
 */
export class Double {
  readonly body: Android; readonly group = new THREE.Group();
  readonly pos = V(-3, 0, 4); readonly face = V(0, 0, -1);
  mind: Mind = 'copy'; stance: Stance = 'stand';
  /** Where it is walking to, and what then. */ private to: V3 | null = null; private then: (() => void) | null = null;
  private was: V3 | null = null; private vy = 0; private speed = 0; grounded = true;
  /** 1 all there, 0 a puddle: how it gets from one place to another without the walls having a say. */
  private there = 1; private next: V3 | null = null;
  /** Seconds of waving left; how much it looks at the player rather than where they look; a sway of its own, for a duel. */
  private look = 0; stare = 0; private sway = 0;
  gun: ArmId | null = null; kick = 0; hurt = 0;
  onSplash: (p: V3) => void = () => {}; onStep: (p: V3) => void = () => {}; private stride = 0;
  readonly pose: AndroidPose = { speed: 0, strafe: 0, forward: 1, grounded: true, vy: 0, jet: false, swim: false, lookYaw: 0, lookPitch: 0, crouch: 0, armed: false };

  constructor(world: World, private plan: Plan) {
    this.body = new Android(world); this.body.group.scale.x = -1;
    // It is drawn in here and nowhere else, so it hangs from the room.
    this.group.add(this.body.group);
  }
  /** Everything about it that is painted comes out the other way: white is black. `k` 0 leaves it as it is. */
  readonly ink = { value: 1 }; private inked: THREE.Material | null = null;
  private dye() {
    const mesh = this.body.group.children.find((c): c is THREE.SkinnedMesh => c instanceof THREE.SkinnedMesh), m = mesh?.material as THREE.MeshStandardMaterial | undefined;
    if (!m || m === this.inked) return; this.inked = m;
    const was = m.onBeforeCompile, key = m.customProgramCacheKey(), ink = this.ink;
    m.onBeforeCompile = (s, r) => { was.call(m, s, r); s.uniforms.uInk = ink; s.fragmentShader = s.fragmentShader.replace('void main() {', 'uniform float uInk;\nvoid main() {').replace('#include <roughnessmap_fragment>', '{ vec3 c = sqrt(max(diffuseColor.rgb, vec3(0.0))); c = max(vec3(0.95) - c, vec3(0.03)); diffuseColor.rgb = mix(diffuseColor.rgb, c * c, uInk); }\n#include <roughnessmap_fragment>'); };
    m.customProgramCacheKey = () => `${key}-ink`; m.needsUpdate = true;
  }

  get chest() { return a.copy(this.pos).addScaledVector(UP, this.stance === 'stand' ? 1.2 : 0.8); }
  get busy() { return !!this.to || !!this.next; }
  /** Opposite the player, exactly, at once or by way of the water. */
  meet(p: V3, soft = true) { const at = flip(p, V()); at.x = Math.min(at.x, -SKIN); at.y = this.plan.floor({ x: at.x, y: 0.5, z: at.z }); if (at.y < -9) at.y = 0; if (!soft) { this.pos.copy(at); this.vy = 0; this.next = null; this.there = 1; } else if (at.distanceToSquared(this.pos) > 0.02) { this.next = at; this.onSplash(this.pos); } this.was = null; }
  /** Off somewhere by itself. */
  go(p: V3, then?: () => void) { this.mind = 'walk'; this.stance = 'stand'; this.to = p.clone(); this.then = then ?? null; }
  /** How far out of step they are, metres. */
  adrift(p: V3) { return Math.hypot(this.pos.x + p.x, this.pos.z - p.z); }
  wave() { this.body.wave(); }

  update(dt: number, time: number, w: Walker, duel: { still: boolean }) {
    this.dye(); const p = this.pose, me = w.pose;
    if (this.next) { this.there -= dt * 3.4; if (this.there <= 0) { this.pos.copy(this.next); this.next = null; this.vy = 0; this.onSplash(this.pos); } } else this.there = Math.min(1, this.there + dt * 3.4);
    const from = V().copy(this.pos), d = this.was ? a.copy(w.pos).sub(this.was) : a.set(0, 0, 0), jump = d.lengthSq() > 4;
    this.was = (this.was ?? V()).copy(w.pos);
    // The player does not wait while it is on its way, so neither does the place it is going.
    if (this.next) { if (!jump && this.mind === 'copy') { this.next.x -= d.x; this.next.z += d.z; } }
    else {
      if (this.mind === 'copy' || this.mind === 'duel') {
        if (!jump) {
          this.pos.x -= d.x; this.pos.z += d.z;
          // Off the ground it goes up and down as the player does; on it, it has steps of its own.
          if (!w.grounded) { this.pos.y += d.y; this.vy = Math.min(0, me.vy); this.grounded = false; }
        }
        if (this.mind === 'duel' && !duel.still) {
          this.sway += dt; const s = Math.sin(this.sway * 1.3) * Math.sin(this.sway * 0.47 + 1) * 2.4, to = V().copy(w.pos).sub(this.pos).setY(0), l = Math.max(to.length(), 0.1); to.divideScalar(l);
          this.pos.addScaledVector(V(to.z, 0, -to.x), s * dt); if (l < 5) this.pos.addScaledVector(to, -(5 - l) * dt * 0.9); if (l > 10) this.pos.addScaledVector(to, Math.min(4, (l - 10) * 0.9) * dt);
        }
      } else if (this.mind === 'walk' && this.to) {
        const to = V().copy(this.to).sub(this.pos).setY(0), l = to.length(), go = Math.min(l, 3.1 * dt);
        if (l < 0.06) { const t = this.then; this.to = null; this.then = null; this.mind = 'stay'; t?.(); } else { this.pos.addScaledVector(to.divideScalar(l), go); this.face.lerp(to, damp(7, dt)).normalize(); }
      }
      if (this.mind !== 'walk') this.settle(dt, w.grounded || this.mind === 'stay'); else this.pos.y = this.plan.floor({ x: this.pos.x, y: this.pos.y + 0.3, z: this.pos.z });
    }
    const v = V().copy(this.pos).sub(from).setY(0).divideScalar(Math.max(dt, 1e-3)), s = this.next ? 0 : Math.min(v.length(), 10); this.speed += (s - this.speed) * damp(16, dt);
    if (this.mind === 'copy') this.face.set(-w.facing.x, w.facing.y, w.facing.z);
    else if (this.mind === 'duel' || (this.mind === 'stay' && this.stance !== 'sit')) { const to = V().copy(w.pos).sub(this.pos).setY(0); if (to.lengthSq() > 0.01) this.face.lerp(to.normalize(), damp(this.mind === 'duel' ? 9 : 4, dt)).normalize(); }
    this.face.y = 0; if (this.face.lengthSq() < 1e-4) this.face.set(0, 0, -1); this.face.normalize();
    const side = V(this.face.z * -1, 0, this.face.x);
    // The body is the wrong way round, so its right is on its left, and it leans the way the player would.
    p.speed = this.speed; p.forward = s > 0.1 ? v.dot(this.face) / s : 1; p.strafe = s > 0.1 ? -v.dot(side) / s : 0; p.grounded = this.grounded; p.vy = this.grounded ? 0 : this.vy; p.jet = this.mind === 'copy' && me.jet;
    p.crouch = Math.max(this.mind === 'copy' ? me.crouch : 0, this.stance === 'kneel' ? 0.95 : this.stance === 'caught' ? 0.3 : 0, this.hurt * 0.6); p.sit = this.stance === 'sit' ? 1 : 0;
    this.look += ((this.mind === 'copy' ? this.stare : 1) - this.look) * damp(5, dt);
    const to = V().copy(w.pos).sub(this.pos), l = Math.max(Math.hypot(to.x, to.z), 0.2), yaw = clamp(Math.atan2(this.face.x * to.z - this.face.z * to.x, this.face.x * to.x + this.face.z * to.z), -1.25, 1.25), pitch = clamp(Math.atan2(to.y, l), -0.6, 0.6);
    p.lookYaw = me.lookYaw * (1 - this.look) + yaw * this.look; p.lookPitch = me.lookPitch * (1 - this.look) + pitch * this.look;
    p.armed = !!this.gun; p.pitch = this.mind === 'copy' ? me.pitch ?? 0 : pitch; p.aim = this.mind === 'duel' ? 0.7 : me.aim ?? 0; p.reload = this.mind === 'copy' ? me.reload ?? 0 : 0; p.drum = me.drum ?? 0; p.full = 1;
    this.kick *= Math.exp(-dt * 11); this.hurt *= Math.exp(-dt * 5); p.kick = this.kick;
    if (this.grounded && this.speed > 0.6) { this.stride += (this.speed * dt) / 1.55; if (this.stride > 1) { this.stride %= 1; this.onStep(this.pos); } }
    const g = this.body.group; g.position.copy(this.pos); if (this.stance === 'caught') g.position.y -= 0.72;
    // A turn that would face the player's way, seen from the other side.
    m4.lookAt(O, this.face, UP); g.quaternion.copy(q0.setFromRotationMatrix(m4)); const k = smoothstep(0, 1, this.there); g.scale.set(-(1.35 - 0.35 * k), Math.max(0.01, k), 1.35 - 0.35 * k);
    this.body.hold(this.gun); this.body.ambient.setRGB(0, 0, 0); this.body.update(dt, time, p);
  }
  private settle(dt: number, may: boolean) {
    this.plan.collide(this.pos, 0.4);
    const f = this.plan.floor({ x: this.pos.x, y: this.pos.y + 0.3, z: this.pos.z });
    if (this.pos.y <= f || (this.grounded && this.pos.y - f < 0.55 && may)) { this.pos.y = f; this.vy = 0; this.grounded = true; }
    else { this.grounded = false; if (may) { this.vy -= 9.2 * dt; this.pos.y = Math.max(f, this.pos.y + this.vy * dt); } }
  }
  /** Where its gun ends, in the axes of the room. */
  muzzle(out: V3) {
    const g = this.body.group; if (!this.body.muzzle(out)) return out.copy(this.pos).addScaledVector(UP, 1.35).addScaledVector(this.face, 0.6);
    out.sub(g.position).applyQuaternion(q0.copy(g.quaternion).invert()); out.x *= -1; return out.applyQuaternion(g.quaternion).add(g.position);
  }
  dispose() { this.body.dispose(); this.group.removeFromParent(); }
}

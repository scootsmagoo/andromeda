import * as THREE from 'three';
import { TAU, clamp, damp, lerp, smoothstep } from '../core/math';
import { SMALL_ARM, type ArmId } from '../universe/smallarms';
import { B, FORE, PALM, SH, UPPER, androidSkin, buildBody, buildSkeleton, skinUniforms, type AndroidPose } from './android';
import { loadBody } from './android-body';
import { bodySkin, digits } from './android-skin';
import { elbow, mixSeat, reachFor, seat, setSeat, shorten, slideBack, wrists } from './android-hold';
import { WristTool } from './cutterfx';
import { ArmMesh, reloadCurve } from './sidearms';
import type { World } from './world';

/** Lens the hands are looked at through, whatever the world is seen with, so zooming in does not fill the screen with thumb. */
const LENS = Math.tan((56 * Math.PI) / 360);
/** Blown up about the eye, which looks the same and keeps clear of the near plane. */
const BLOW = 2.4;
/** The body hangs below the camera like this. */
const HANG = new THREE.Vector3(0, -1.66, 0.02);

/** Claude's own arms as Claude sees them: hands, forearms and whatever they hold. */
export class FirstArms {
  /** Sits at the camera; adds itself to the scene. */
  readonly group = new THREE.Group();
  ready = false;
  /** 0..1: how far into a telescope we are looking. The picture's edge is drawn here; the crosshair of the display should go. */
  scoped = 0;
  readonly ambient = new THREE.Color(0, 0, 0);

  private dead = false;
  private shown = true;
  private u = skinUniforms(this.ambient);
  private bones = buildSkeleton();
  private mesh: THREE.SkinnedMesh;
  private gun: ArmMesh | null = null;
  private next: ArmId | null = null;
  private trash: { dispose(): void }[] = [];
  private glass: THREE.Mesh;
  private glassU = { uAmt: { value: 0 }, uAspect: { value: 1 }, uGain: { value: 1 } };
  private s = { drawn: 0, aim: 0, run: 0, kick: 0, kv: 0, phase: 0, walk: 0, yaw: 0, pitch: 0, air: 0, side: 0, t: 0 };
  private lastQ = new THREE.Quaternion();
  /** The cutter, on the hand that points it. */
  private wrist: WristTool;
  private fresh = true;

  constructor(private world: World) {
    const mat = androidSkin(world, this.u, true);
    this.wrist = new WristTool(world, true);
    this.mesh = new THREE.SkinnedMesh(new THREE.BufferGeometry(), mat);
    this.mesh.visible = false;
    this.mesh.add(this.bones[0]!);
    this.mesh.updateMatrixWorld(true);
    this.mesh.bind(new THREE.Skeleton(this.bones));
    this.mesh.frustumCulled = false;
    this.mesh.receiveShadow = true;
    this.group.add(this.mesh);
    this.bones[B.handR]!.add(this.wrist);
    world.scene.add(this.group);
    // The rest of the world through the end of a tube.
    const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    const m = new THREE.ShaderMaterial({
      uniforms: this.glassU, transparent: true, depthTest: false, depthWrite: false,
      vertexShader: 'varying vec2 vQ; void main() { vQ = position.xy; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: /* glsl */ `
        varying vec2 vQ; uniform float uAmt, uAspect, uGain;
        void main() {
          vec2 q = vec2(vQ.x * uAspect, vQ.y); float r = length(q), px = fwidth(r), R = mix(1.6, 0.86, uAmt);
          float dark = smoothstep(R - 0.05, R, r) + 0.35 * smoothstep(R * 0.55, R, r);
          vec2 a = abs(q); float w = max(px * 0.8, 0.0016);
          float hair = max(1.0 - smoothstep(w, w * 2.0, min(a.x, a.y)), step(0.42, r) * (1.0 - smoothstep(w * 3.5, w * 4.5, min(a.x, a.y)))) * step(0.018, r) * step(r, R);
          float tick = (1.0 - smoothstep(w, w * 2.0, abs(fract(q.y / 0.09 + 0.5) - 0.5) * 0.09)) * step(a.x, 0.018) * step(q.y, -0.03) * step(-0.4, q.y);
          float dot = 1.0 - smoothstep(w * 2.0, w * 3.5, r);
          float k = max(hair, tick) * uAmt;
          gl_FragColor = vec4(vec3(0.42, 1.0, 0.45) * dot * uAmt * 2.4 * uGain + vec3(0.1, 0.45, 0.2) * smoothstep(0.03, 0.0, abs(r - R + 0.05)) * 0.12 * uAmt, max(max(clamp(dark, 0.0, 1.0) * smoothstep(0.0, 0.25, uAmt), k * 0.85), dot * uAmt));
        }`,
    });
    this.glass = new THREE.Mesh(g, m);
    this.glass.frustumCulled = false;
    this.glass.renderOrder = 50;
    this.glass.visible = false;
    world.fx.add(this.glass);
    this.trash.push(mat, this.mesh.skeleton, g, m);
    loadBody().then((b) => {
      if (this.dead) return;
      const own = bodySkin(world, this.u, b, true);
      this.trash.push(own);
      this.mesh.geometry = b.arms;
      this.mesh.material = own;
      this.mesh.visible = this.ready = true;
    }, () => this.grow());
  }

  /** Arms cut on the spot, for when the modelled ones cannot be had. */
  private grow() {
    const it = buildBody(true);
    const slice = () => {
      if (this.dead) return;
      const t = performance.now();
      while (performance.now() - t < 5) {
        const r = it.next();
        if (!r.done) continue;
        this.mesh.geometry = r.value;
        this.trash.push(r.value);
        this.mesh.visible = this.ready = true;
        return;
      }
      setTimeout(slice, 1);
    };
    slice();
  }

  get visible() { return this.shown; }
  set visible(v: boolean) {
    // Coming back, there is no old view to lag behind.
    if (v && !this.shown) this.fresh = true;
    this.shown = v;
    this.group.visible = v && this.s.drawn > 0;
    if (!v) { this.glass.visible = false; this.scoped = 0; }
  }

  hold(id: ArmId | null) {
    if (id === this.next) return;
    this.next = id;
    if (!this.gun || this.s.drawn < 0.05) this.take();
  }
  private take() {
    this.gun?.dispose();
    this.gun = this.next ? new ArmMesh(this.world, this.next, { near: true }) : null;
    this.s.drawn = 0;
    if (this.gun) {
      this.gun.frustumCulled = false;
      this.group.add(this.gun);
    }
  }
  get weapon(): ArmMesh | null { return this.gun; }

  /** End of the barrel as it appears on screen: scene space, camera at the origin. */
  muzzle(out: THREE.Vector3): THREE.Vector3 {
    if (!this.gun) return out.set(0.12, -0.14, -0.5).applyQuaternion(this.group.quaternion);
    out.copy(this.gun.points.muzzle).applyQuaternion(this.gun.quaternion).add(this.gun.position);
    // Undo the magnification, keep the lens.
    return out.set(out.x * this.group.scale.x, out.y * this.group.scale.y, out.z * this.group.scale.z).divideScalar(BLOW).applyQuaternion(this.group.quaternion);
  }

  private drum = 0; private full = 1;
  update(dt: number, p: AndroidPose, camQuat: THREE.Quaternion) {
    this.drum = p.drum ?? 0; this.full = p.full ?? 1;
    const s = this.s;
    dt = Math.min(dt, 0.1);
    s.t += dt;
    const swap = !!this.gun && this.next !== this.gun.arm, out = (this.gun ? !!p.armed && (!p.swim || !!p.wet) : !!p.cut) && !swap;
    s.drawn = clamp(s.drawn + (out ? dt / 0.36 : -dt / 0.24), 0, 1);
    if (swap && s.drawn === 0) this.take();
    this.group.visible = this.shown && s.drawn > 0;
    // How fast the view is turning drags the gun behind it.
    if (this.fresh) { this.lastQ.copy(camQuat); this.fresh = false; }
    if (dt > 1e-4) {
      q.copy(this.lastQ).invert().multiply(camQuat);
      const wy = clamp((2 * Math.atan2(q.y, q.w)) / dt, -6, 6), wx = clamp((2 * Math.atan2(q.x, q.w)) / dt, -6, 6);
      s.yaw += (wy - s.yaw) * damp(11, dt);
      s.pitch += (wx - s.pitch) * damp(11, dt);
      this.lastQ.copy(camQuat);
    }
    const kick = p.kick ?? 0, reload = p.reload ?? 0;
    // Recoil arrives at once and leaves on a spring, a little past where it began.
    if (kick > s.kick) { s.kick = lerp(s.kick, kick, damp(75, dt)); s.kv = 0; }
    else { s.kv += (-s.kick * 330 - s.kv * 24) * dt; s.kick += s.kv * dt; }
    s.aim += (clamp(reload > 0 ? 0 : (p.aim ?? 0), 0, 1) - s.aim) * damp(16, dt);
    const busy = kick > 0.02 || reload > 0 || s.aim > 0.3;
    s.run += ((p.grounded && p.speed > 6.2 && !busy ? 1 : 0) - s.run) * damp(busy ? 18 : 8, dt);
    s.walk += ((p.grounded ? clamp(p.speed / 5, 0, 1.3) : 0) - s.walk) * damp(8, dt);
    s.air += (clamp(p.vy * (p.grounded ? 0 : 0.09), -1, 1) - p.crouch * 0.9 - s.air) * damp(9, dt);
    s.side += (p.strafe * Math.min(1, p.speed / 4) - s.side) * damp(7, dt);
    s.phase = (s.phase + (dt * lerp(1.05, 1.75, smoothstep(3, 8, p.speed))) * smoothstep(0.1, 1, p.speed)) % 1;

    const gun = this.gun, cam = this.world.camera, k = Math.tan((cam.fov * Math.PI) / 360) / LENS;
    this.group.quaternion.copy(camQuat);
    this.group.scale.set(k * BLOW, k * BLOW, BLOW);
    this.light();
    const scope = gun?.points.scope ? smoothstep(0.72, 0.95, s.aim) * s.drawn : 0;
    this.scoped = this.shown ? scope : 0;
    this.glass.visible = this.scoped > 0.01;
    this.glassU.uAmt.value = this.scoped;
    this.glassU.uAspect.value = cam.aspect;
    if (!this.group.visible) return;
    this.wrist.visible = !gun;
    if (!gun) return this.point(p);
    if (scope > 0.6) this.group.visible = false;

    const two = SMALL_ARM[gun.arm].hands === 2, at = gun.points, ph = s.phase * TAU, still = 1 - 0.86 * s.aim, breath = Math.sin(s.t * 1.5);
    if (two) setSeat(hip, 0.135, -0.055 - at.sight.y, -0.25, 0.015, 0.035, 0.02); else setSeat(hip, 0.15, -0.165, -0.4, 0.02, 0.05, 0.03);
    setSeat(sights, -at.sight.x, -at.sight.y, two ? -0.2 - Math.max(0, -at.sight.x) * 1.6 : -0.4, 0, 0, 0);
    if (two) setSeat(slung, 0.13, -0.13 - at.sight.y * 0.5, -0.3, -0.16, 0.62, 0.2); else setSeat(slung, 0.17, -0.19, -0.37, 0.55, 0.25, 0.1);
    mixSeat(hip, slung, s.run);
    mixSeat(hip, sights, smoothstep(0, 1, s.aim));
    // Carried by a body: bob, breath, weight, and the lag of the wrists.
    const w = s.walk * still, jog = 1 + s.run * 1.2;
    hip.pos.x += (0.009 * Math.sin(ph) * w * jog - 0.0035 * s.yaw * -1 * still * 0.9) - s.side * 0.012 * still;
    hip.pos.y += -0.0075 * Math.cos(ph * 2) * w * jog + 0.0022 * breath * still - 0.0045 * s.pitch * still * 0.6 - s.air * 0.045 * lerp(1, 0.35, s.aim);
    hip.pos.z += 0.006 * Math.abs(s.walk) * still;
    const c = reloadCurve(reload), down = reload > 0 ? smoothstep(0, 0.13, reload) * (1 - smoothstep(0.84, 1, reload)) : 0;
    const kk = s.kick * lerp(1, 0.62, s.aim), rise = 1 - smoothstep(0, 1, s.drawn);
    eu.set(-0.012 * s.pitch * still + 0.012 * Math.cos(ph * 2) * w + 0.105 * kk + 0.4 * down - 0.1 * c.rack - 1.05 * rise + 0.05 * s.air, -0.016 * s.yaw * still + 0.014 * Math.sin(ph) * w * jog + 0.3 * down + 0.012 * Math.sin(s.t * 83) * kk, 0.02 * s.yaw * still - 0.05 * s.side * still - 0.42 * down + 0.03 * Math.sin(ph) * w - 0.03 * kk, 'YXZ');
    hip.quat.multiply(q.setFromEuler(eu));
    // A reload is brought up to the light to be looked at.
    hip.pos.y += 0.045 * down - 0.26 * rise + 0.008 * kk;
    hip.pos.x -= 0.05 * down;
    hip.pos.z += 0.062 * kk + 0.05 * rise - (two ? 0.17 : 0.02) * down;
    gun.position.copy(hip.pos);
    gun.quaternion.copy(hip.quat);
    gun.motion.x = slideBack(clamp(s.kick, 0, 1)) + c.rack; gun.motion.z = this.drum; gun.motion.w = this.full;
    belt.set(-0.17, -0.5, -0.16);
    gun.motion.y = wrists(hip, at, reload, belt, wR, wL).out;
    const lefty = two || reload > 0.02 ? 1 : smoothstep(0.35, 0.95, s.aim);
    if (lefty < 1) { rest.pos.set(-0.24, -0.6, -0.1); rest.quat.setFromEuler(eu.set(1.1, 0, -0.4)); rest.pos.lerp(wL.pos, lefty); wL.pos.copy(rest.pos); wL.quat.slerp(rest.quat, 1 - lefty); }
    this.mesh.position.copy(HANG);
    for (const side of [1, -1] as const) {
      const wrist = side > 0 ? wR : wL, b = this.bones, i = side > 0 ? B.armR : B.armL;
      // Shoulders are out of sight, so they come forward as far as the hands need.
      sh.set(side * (SH[0] + 0.03), SH[1] - 0.02, SH[2] + 0.04).add(HANG);
      if (side < 0 && reload === 0) shorten(sh, wrist.pos, hip, UPPER + FORE + 0.12);
      const over = wrist.pos.distanceTo(sh) - (UPPER + FORE) * 0.97;
      if (over > 0) sh.lerp(wrist.pos, over / wrist.pos.distanceTo(sh));
      reachFor(sh, wrist, pole.set(side * 0.75, -1, 0.35), UPPER, FORE, still0, bent);
      b[i]!.position.copy(sh).sub(HANG).sub(CHEST);
      b[i]!.quaternion.copy(bent.upper);
      b[i + 1]!.quaternion.copy(bent.fore);
      b[i + 2]!.quaternion.copy(bent.hand);
      const curl = side < 0 && reload > 0 ? 0.55 : side > 0 ? 1.08 : 0.95;
      b[i + 3]!.quaternion.setFromAxisAngle(Z, -side * curl);
      b[i + 4]!.quaternion.setFromAxisAngle(Z, -side * curl * 1.15);
    }
    digits(this.bones, [B.fingR, B.fingL]);
  }

  /** No gun, one arm: out from the shoulder, with the cutter on the back of it. */
  private point(p: AndroidPose) {
    const s = this.s, ph = s.phase * TAU, w = s.walk, rise = 1 - smoothstep(0, 1, s.drawn), on = (p.cut ?? 0) > 0.9 ? 1 : 0, b = this.bones;
    s.kick += (on - s.kick) * 0.2;
    this.wrist.glow(p.cutLens ?? 0, on, p.cutHeat ?? 0);
    wR.pos.set(0.2 + 0.009 * Math.sin(ph) * w + 0.003 * s.yaw - s.side * 0.012, -0.175 - 0.0075 * Math.cos(ph * 2) * w + 0.0022 * Math.sin(s.t * 1.5) - 0.003 * s.pitch - s.air * 0.04 - 0.3 * rise, -0.44 + 0.1 * rise + 0.012 * s.kick + 0.0016 * on * Math.sin(s.t * 91));
    wR.quat.setFromEuler(eu.set(0.035 - 0.012 * s.pitch - 0.9 * rise + 0.002 * on * Math.sin(s.t * 77), 0.045 - 0.016 * s.yaw, 0.14 - 0.05 * s.side)).multiply(PALM);
    this.mesh.position.copy(HANG);
    for (const side of [1, -1] as const) {
      const i = side > 0 ? B.armR : B.armL, wrist = side > 0 ? wR : (rest.pos.set(-0.24, -0.75, 0.1), rest.quat.setFromEuler(eu.set(1.1, 0, -0.4)), rest);
      sh.set(side * (SH[0] + 0.03), SH[1] - 0.02, SH[2] + 0.04).add(HANG);
      const over = wrist.pos.distanceTo(sh) - (UPPER + FORE) * 0.97;
      if (over > 0) sh.lerp(wrist.pos, over / wrist.pos.distanceTo(sh));
      reachFor(sh, wrist, pole.set(side * 0.9, -1, 0.2), UPPER, FORE, still0, bent);
      b[i]!.position.copy(sh).sub(HANG).sub(CHEST);
      b[i]!.quaternion.copy(bent.upper); b[i + 1]!.quaternion.copy(bent.fore); b[i + 2]!.quaternion.copy(bent.hand);
      b[i + 3]!.quaternion.setFromAxisAngle(Z, -side * 1.15); b[i + 4]!.quaternion.setFromAxisAngle(Z, -side * 1.3);
    }
    digits(this.bones, [B.fingR, B.fingL]);
  }
  /** Where the beam leaves the arm: scene space, camera at the origin. */
  beam(out: THREE.Vector3) { return out.setFromMatrixPosition(this.wrist.tip.matrixWorld).divideScalar(BLOW); }

  private light() {
    const eye = clamp(0.36 / Math.max(this.world.pipe.exposure, 0.05), 0.2, 1.4);
    this.u.uGain.value = this.glassU.uGain.value = eye;
    this.u.uFill.value = 0.075 * eye;
    this.u.uDusty.value = 0;
  }

  dispose() {
    this.dead = true;
    this.gun?.dispose(); this.wrist.dispose();
    this.world.scene.remove(this.group);
    this.world.fx.remove(this.glass);
    for (const t of this.trash) t.dispose();
  }
}

const q = new THREE.Quaternion(), still0 = new THREE.Quaternion(), eu = new THREE.Euler(), Z = new THREE.Vector3(0, 0, 1);
const hip = seat(), sights = seat(), slung = seat(), rest = seat(), wR = seat(), wL = seat(), bent = elbow();
const sh = new THREE.Vector3(), pole = new THREE.Vector3(), belt = new THREE.Vector3();
/** The chest bone's place in a body standing straight. */
const CHEST = new THREE.Vector3(0, 1.2, 0);

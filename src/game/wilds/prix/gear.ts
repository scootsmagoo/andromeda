import * as THREE from 'three';
import { clamp, damp } from '../../../core/math';
import { DEPTH_GLSL, NOISE_GLSL } from '../../../render/shaders/common';
import { HID, OVER } from '../../../render/wilds/prix-track';
import { Floating } from '../../../render/stationkit';
import { GiftSound } from '../../strange/gifts-sound';
import type { FlightInput, Flight } from '../../flight';
import type { Gear, GearCtx, GearWork } from '../kit';
import { flash } from './burn';

/** The nitro: three seconds of being the fastest thing anywhere, with a tongue of fire nine hundred metres long behind it. */
const SECS = 3, LONG = 900, TOP = 3400, a = new THREE.Vector3(), b = new THREE.Vector3(), q0 = new THREE.Quaternion(), X = new THREE.Vector3(1, 0, 0);

class Nitro implements GearWork {
  private t = 0; private k = 0; private mesh: THREE.Mesh; private hang: Floating; private g: THREE.BufferGeometry; private m: THREE.ShaderMaterial; private snd: GiftSound; private u = { uT: { value: 0 }, uK: { value: 0 }, uL: { value: 1 } }; private way = new THREE.Vector3(); private burnt = new Map<string, number>();
  constructor(private c: GearCtx) {
    const g = (this.g = new THREE.CylinderGeometry(1, 1, 1, 40, 60, true)); g.rotateX(Math.PI / 2); g.translate(0, 0, 0.5);
    this.m = new THREE.ShaderMaterial({ ...OVER, uniforms: { ...c.world.pipe.depthUniforms, ...this.u, uR: { value: c.flight.perf.radius } }, vertexShader: `uniform float uT, uK, uL, uR; varying vec3 vP; varying vec3 vN, vV; varying float vZ; void main() { float z = position.z; vZ = z; float r = uR * (0.3 + 0.16 * smoothstep(0.0, 0.05, z)) * (1.0 + 26.0 * z * z * z + 2.0 * z) + sin(z * 40.0 - uT * 50.0) * uR * 0.1 * z; vec3 p = vec3(position.xy * r, uR * 0.75 + z * uL); vP = vec3(position.xy, z); vec4 v = modelViewMatrix * vec4(p, 1.0); vN = normalMatrix * vec3(position.xy, 0.0); vV = v.xyz; gl_Position = projectionMatrix * v; if (v.z > -0.5) gl_Position.w = min(gl_Position.w, 0.001); }`,
      fragmentShader: `varying vec3 vP, vN, vV; varying float vZ; uniform float uT, uK; uniform vec2 uRes;\n${NOISE_GLSL}\n${DEPTH_GLSL}\nvoid main() { ${HID} float f = abs(dot(normalize(vN), normalize(vV))), m = vZ * 900.0, n = vnoise(vec3(vP.xy * 1.7, m / 19.0 - uT * 17.0)), n2 = vnoise(vec3(vP.xy * 4.2, m / 6.0 - uT * 34.0)), q = n * 0.68 + n2 * 0.42, e = mix(0.12, 0.62, smoothstep(0.0, 0.05, vZ) * (0.55 + 0.45 * vZ)); float d = smoothstep(e, e + 0.3, q) * smoothstep(0.05, 0.6, f); vec3 c = mix(vec3(1.0, 0.13, 0.012), vec3(1.0, 0.5, 0.1), smoothstep(e + 0.1, e + 0.42, q)); c = mix(c, vec3(0.4, 0.6, 1.0) * 1.5, smoothstep(0.022, 0.0, vZ)); gl_FragColor = vec4(c * d * uK * (2.4 * (1.0 - vZ) + 0.2) * smoothstep(3.0, 14.0, -vV.z), 0.0); }` });
    this.mesh = new THREE.Mesh(g, this.m); this.mesh.frustumCulled = false; this.hang = new Floating(c.world, c.flight.pos); this.hang.add(this.mesh); c.world.fx.add(this.hang); this.snd = new GiftSound(c.audio); this.snd.air(120, 2600, 0.5, 0.7, { q: 0.6 }); this.snd.tone(60, 210, SECS, 0.34, { type: 'sawtooth', wobble: 14, hz: 31, soft: 0.1 }); this.snd.air(420, 260, SECS + 0.5, 0.8, { q: 0.4, soft: 0.1 }); this.snd.tone(140, 34, 0.7, 0.7); c.shake(1); flash.t = SECS; c.flight.auto = false;
  }
  step(dt: number, c: GearCtx) {
    this.t += dt; flash.t = Math.max(0, SECS - this.t); const f = c.flight, on = this.t < SECS && c.flying && f.mode === 'fly'; this.k += ((on ? 1 : 0) - this.k) * damp(on ? 14 : 5, dt); this.way.set(0, 0, 1).applyQuaternion(f.quat);
    this.u.uT.value = this.t; this.u.uK.value = this.k * (0.92 + 0.08 * Math.sin(this.t * 70)); this.u.uL.value = LONG * Math.max(0.02, this.k);  this.hang.quaternion.copy(f.quat); if (on) { f.shake = Math.max(f.shake, 0.5); f.boost = 1; }
    // Whoever was behind is not any more.
    if (on) for (const e of c.foes) { if (e.hull <= 0) continue; a.copy(e.pos).sub(f.pos); const z = a.dot(this.way); if (z < 0 || z > LONG) continue; const r = Math.sqrt(Math.max(0, a.lengthSq() - z * z)); if (r > 46 + z * 0.14 + e.radius) continue; const w = (this.burnt.get(e.id) ?? 0) + dt; if (w < 0.2) this.burnt.set(e.id, w); else { this.burnt.set(e.id, 0); c.harm(e, 70, b.copy(e.pos).addScaledVector(this.way, -e.radius * 0.5).clone()); } }
    return this.t < SECS + 0.9 && f.mode === 'fly';
  }
  left() { return clamp(1 - this.t / SECS, 0, 1); }
  steer(dt: number, inp: FlightInput, f: Flight) {
    if (this.t > SECS || this.t < 0.02) return false; f.quat.multiply(q0.setFromAxisAngle(X, -inp.y * dt * 1.1 * f.perf.turn)).multiply(q0.setFromAxisAngle(Y, -inp.x * dt * 1.1 * f.perf.turn)).multiply(q0.setFromAxisAngle(Z, inp.roll * dt * 1.6)).normalize(); this.ahead(f);
    const v = f.vel.dot(this.nose), to = Math.min(TOP, Math.max(400, this.room)); f.vel.addScaledVector(this.nose, -v).multiplyScalar(Math.exp(-dt * 4)).addScaledVector(this.nose, v + (to - v) * damp(3.2, dt)); f.pos.addScaledVector(f.vel, dt); f.throttle = 1; return true;
  }
  private nose = new THREE.Vector3(); private room = TOP;
  /** Not into the ground, however tempting. */
  private ahead(f: Flight) { this.nose.set(0, 0, -1).applyQuaternion(f.quat); const n = f.clear; this.room = Number.isFinite(n) ? Math.max(200, n * 1.2) : TOP; }
  camera(pos: THREE.Vector3, _q: THREE.Quaternion, _dt: number) { const f = this.c.flight; this.hang.quaternion.copy(f.quat); if (pos.distanceTo(f.pos) > f.perf.radius + 3) { pos.addScaledVector(this.way, this.k * (12 + f.perf.radius)); pos.addScaledVector(up.set(0, 1, 0).applyQuaternion(f.quat), this.k * (5 + f.perf.radius * 0.7)); } return 62 + 40 * this.k; }
  end() { flash.t = 0; this.hang.removeFromParent(); this.g.dispose(); this.m.dispose(); this.snd.dispose(); }
}
const up = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
const gear: Gear = { start(c) { return c.flight.mode === 'fly' ? new Nitro(c) : 'The nitro only works while you are flying by hand'; } };
export default gear;

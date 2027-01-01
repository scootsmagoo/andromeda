import * as THREE from 'three';
import { clamp, damp, smoothstep } from '../../../core/math';
import type { Shot } from '../../../render/ordnance';
import { DEPTH_GLSL, NOISE_GLSL } from '../../../render/shaders/common';
import { HID, OVER } from '../../../render/wilds/prix-track';
import { Floating } from '../../../render/stationkit';
import { GiftSound } from '../../strange/gifts-sound';
import type { Flight, FlightInput } from '../../flight';
import type { Gear, GearCtx, GearWork } from '../kit';

/** The hoop: a ring that hangs where it was put. Whatever goes through comes out a good deal faster. */
const LASTS = 16, WIDE = 74, AHEAD = 340, TOP = 4200, FLING = 1.5, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), a = V(), b = V(), q0 = new THREE.Quaternion(), X = V(1, 0, 0), Y = V(0, 1, 0), Z = V(0, 0, 1);
class Hoop implements GearWork {
  private t = 0; private pos = V(); private n = V(); private was = V(); private go = 0; private way = V(); private snd: GiftSound; private hang: Floating; private geos: THREE.BufferGeometry[] = []; private mats: THREE.ShaderMaterial[] = []; private u = { uT: { value: 0 }, uK: { value: 0 }, uHit: { value: 0 } }; private sides = new Map<string, number>(); private sent = new WeakSet<Shot>(); private room = TOP; private v = V();
  constructor(private c: GearCtx) {
    const f = c.flight; this.n.set(0, 0, -1).applyQuaternion(f.quat); this.pos.copy(f.pos).addScaledVector(this.n, AHEAD + f.perf.radius * 2 + Math.min(900, f.speed * 0.7)); this.was.copy(f.pos); this.hang = new Floating(c.world, this.pos); this.hang.quaternion.setFromUnitVectors(Z, this.n);
    const mk = (g: THREE.BufferGeometry, vert: string, frag: string) => { const m = new THREE.ShaderMaterial({ ...OVER, uniforms: { ...c.world.pipe.depthUniforms, ...this.u }, vertexShader: `uniform float uT, uK, uHit; varying vec3 vP; varying vec2 vU; void main() { vP = position; vU = uv; ${vert} gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }`, fragmentShader: `uniform float uT, uK, uHit; uniform vec2 uRes; varying vec3 vP; varying vec2 vU;\n${NOISE_GLSL}\n${DEPTH_GLSL}\nvoid main() { ${HID} vec3 c = vec3(0.0); ${frag} gl_FragColor = vec4(c * uK, 1.0); }` }); this.geos.push(g); this.mats.push(m); const o = new THREE.Mesh(g, m); o.frustumCulled = false; this.hang.add(o); };
    const grow = 'vec3 p = position * (0.15 + 0.85 * uK);';
    mk(new THREE.TorusGeometry(WIDE, 3.4, 10, 96), grow, 'float w = atan(vP.y, vP.x), s = 0.6 + 0.4 * sin(w * 24.0 - uT * 9.0); c = mix(vec3(0.5, 2.6, 0.7), vec3(2.6, 3.4, 1.4), s) * (1.0 + 3.0 * uHit);');
    mk(new THREE.RingGeometry(WIDE * 0.02, WIDE, 72, 1), grow, `float r = length(vP.xy) / ${WIDE.toFixed(1)}, w = atan(vP.y, vP.x), n = vnoise(vec3(w * 1.9 + r * 5.0, r * 5.0 - uT * 2.6, uT * 0.3)); c = vec3(0.2, 0.9, 0.35) * (pow(r, 5.0) * 0.9 + 0.10 * smoothstep(0.55, 0.9, n) * r + uHit * 0.5 * (1.0 - r));`);
    mk(new THREE.CylinderGeometry(1, 1, 1, 60, 1, true), `vec3 q = position; float z = (q.y + 0.5) * 420.0; vec2 d = normalize(q.xz); vec3 p = vec3(d * ${WIDE.toFixed(1)} * (1.0 + 0.16 * z / 420.0) * (0.15 + 0.85 * uK), z); vP = vec3(d, z / 420.0);`, 'float w = atan(vP.y, vP.x), n = vnoise(vec3(vP.xy * 7.0, vP.z * 3.0 - uT * 5.0)); c = vec3(0.2, 0.95, 0.4) * smoothstep(0.55, 0.95, n) * (1.0 - vP.z) * (0.35 + 2.0 * uHit);');
    c.world.fx.add(this.hang); this.snd = new GiftSound(c.audio); [392, 494, 587, 784].forEach((h, i) => this.snd.tone(h, h * 1.01, 1.1, 0.16, { at: i * 0.07, type: 'triangle', wet: 0.6 })); this.snd.tone(98, 98, LASTS, 0.05, { soft: 1, type: 'sawtooth', wobble: 2, hz: 3 });
  }
  private cross(p: V3, q: V3) { const s = a.copy(p).sub(this.pos).dot(this.n), t = b.copy(q).sub(this.pos).dot(this.n); if (s * t > 0 || s === t) return 0; const k = s / (s - t); return b.copy(p).lerp(q, k).distanceTo(this.pos) < WIDE + 14 ? Math.sign(t - s) : 0; }
  step(dt: number, c: GearCtx) {
    this.t += dt; const f = c.flight, on = this.t < LASTS && this.t > 0.15; this.u.uT.value = this.t; this.u.uK.value = smoothstep(0, 0.4, this.t) * (1 - smoothstep(LASTS - 0.1, LASTS + 0.5, this.t)); this.u.uHit.value *= Math.exp(-dt * 3.5);
    if (on && f.mode === 'fly' && this.was.distanceTo(f.pos) < 3000) { const w = this.cross(this.was, f.pos); if (w) { this.go = FLING; this.way.copy(this.n).multiplyScalar(w); f.auto = false; this.ping(1); c.shake(0.9); this.snd.air(200, 3200, 1.3, 0.8); this.snd.tone(90, 420, 0.9, 0.5, { type: 'sawtooth' }); } } this.was.copy(f.pos);
    if (this.go > 0) { this.go -= dt; f.shake = Math.max(f.shake, 0.45); f.boost = 1; }
    // Anybody else who comes through had not meant to.
    if (on) for (const e of c.foes) { if (e.hull <= 0 || e.radius > WIDE) continue; const s = a.copy(e.pos).sub(this.pos).dot(this.n), old = this.sides.get(e.id); this.sides.set(e.id, s); if (old === undefined || old * s > 0 || e.pos.distanceTo(this.pos) > WIDE + 40) continue; this.ping(0.8); e.vel.addScaledVector(this.n, Math.sign(s) * 1400); c.harm(e, 60); this.snd.air(300, 2400, 0.8, 0.5); }
    return this.t < LASTS + 0.5 || this.go > 0;
  }
  private ping(k: number) { this.u.uHit.value = Math.max(this.u.uHit.value, k); }
  left() { return clamp(1 - this.t / LASTS, 0, 1); }
  steer(dt: number, i: FlightInput, f: Flight) {
    if (this.go <= 0 || !this.c.flying) return false; f.quat.multiply(q0.setFromAxisAngle(X, -i.y * dt * 1.1 * f.perf.turn)).multiply(q0.setFromAxisAngle(Y, -i.x * dt * 1.1 * f.perf.turn)).multiply(q0.setFromAxisAngle(Z, i.roll * dt * 1.6)).normalize();
    // Not into anything, however fast: as quick as there is room for.
    const l = f.limit, n = f.clear; this.room = Math.min(Number.isFinite(n) ? Math.max(300, n * 1.4) : TOP, Number.isFinite(l) ? Math.max(900, l * 3.4) : TOP); a.set(0, 0, -1).applyQuaternion(f.quat); this.way.lerp(a.multiplyScalar(Math.sign(a.dot(this.way)) || 1), damp(3, dt)).normalize(); const to = Math.min(TOP, this.room) * (0.35 + 0.65 * smoothstep(0, 0.9, this.go)); this.v.copy(this.way).multiplyScalar(to); f.vel.lerp(this.v, damp(9, dt)); f.pos.addScaledVector(f.vel, dt); f.throttle = Math.max(f.throttle, 0.8); return true;
  }
  camera(pos: V3, quat: THREE.Quaternion) { if (this.go <= 0) return null; const k = smoothstep(0, 0.5, this.go); pos.addScaledVector(a.set(0, 0, 1).applyQuaternion(quat), k * 9); return 62 + 34 * k; }
  wall(from: V3, dir: V3, range: number) { if (this.t > LASTS || this.t < 0.15) return Infinity; const d = dir.dot(this.n); if (Math.abs(d) < 0.05) return Infinity; const t = a.copy(this.pos).sub(from).dot(this.n) / d; return t > 0 && t < range && b.copy(from).addScaledVector(dir, t).distanceTo(this.pos) < WIDE ? t : Infinity; }
  /** A shot has got here: on it goes, and if it was the player's, faster and harder. */
  chipped(at: V3, dir: V3, s: Shot) {
    const mine = s.by === 'player', ray = s.kind === 'lance' || s.kind === 'nova' || s.kind === 'arc'; if (this.sent.has(s) && s.kind !== 'beam') return; this.sent.add(s); const out = dir.clone(), foe = this.c.foe; if (mine && foe && foe.hull > 0) { a.copy(foe.pos).sub(at); const l = a.length(), lead = a.addScaledVector(foe.vel, l / Math.max(1, s.speed * 2)).normalize(); if (lead.dot(dir) > 0.94) out.copy(lead); }
    const go: Shot = { ...s, pos: at.clone().addScaledVector(dir, 5), dir: out, vel: V(), kind: ray ? 'cannon' : s.kind, damage: s.damage * (mine ? 2.4 : 1), speed: ray ? 3000 : s.speed * (mine ? 2 : 1), range: mine ? Math.max(4500, s.range * 1.5) : s.range, css: mine ? '#9dffb0' : s.css, gun: s.gun === undefined ? undefined : s.gun + 64 }; this.sent.add(go); this.c.ord.fire(go); if (mine) { this.ping(0.35); this.snd.tone(1300, 2600, 0.08, 0.05, { type: 'triangle' }); }
  }
  end() { this.hang.removeFromParent(); for (const g of this.geos) g.dispose(); for (const m of this.mats) m.dispose(); this.snd.dispose(); }
}
type V3 = THREE.Vector3;
const gear: Gear = { start: (c) => new Hoop(c) };
export default gear;

import * as THREE from 'three';
import { TAU, smoothstep } from '../../../core/math';
import { Fire, Flash } from '../../../render/strange/tuesday-fx';
import { makeBurst, smithMat, smithShade } from '../../../render/strange/tuesday-kit';
import { RIM, makeOutside, type Far } from '../../../render/strange/tuesday-out';
import type { Outside, StrangeCtx } from '../kit';

type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), a0 = V(), m0 = new THREE.Matrix4(), WHOLE = 20, SWING = 41;
/** Seconds from one morning to the next, as seen from out here. */
export const TURN = 66;
/**
 * What time it is over there, in seconds of its own, when it is `t` out here: up, slower, stop, and down again. Everything that can be
 * seen of the place is worked out from this one number, so whatever happens, happens both ways round.
 */
export const over = (t: number) => (SWING / 2) * (1 - Math.cos((TAU * t) / TURN));
/** Seconds since the bang, or 0. */
export const since = (tau: number) => Math.max(0, tau - WHOLE);
export const whole = (tau: number) => tau < WHOLE - 1.4;

export class Halcyon implements Outside {
  ready = false; readonly enter = 'Dock with the station'; readonly door: { pos: V3; reach: number };
  private root = new THREE.Group(); private light = new THREE.Group(); private quat = new THREE.Quaternion(); private burst = makeBurst(); private bin: { dispose(): void }[] = []; private work: ReturnType<typeof makeOutside> | null = null; private meshes: THREE.Mesh[] = []; private hands: THREE.Mesh[] = []; private folk: THREE.Mesh[] = [];
  private fire: Fire; private flash: Flash; private ring: Flash; private tau = 0; private t = 0; private told = -99; private calm: boolean; private went = false;
  constructor(private c: StrangeCtx, private at: V3) {
    // It faces whoever is coming, a little to one side, with twelve o'clock at the top.
    const n = c.craft.pos.clone().sub(at); n.y *= 0.4; if (n.lengthSq() < 1) n.set(0, 0, 1); n.normalize(); const side = V(0, 1, 0).cross(n).normalize(); n.addScaledVector(side, 0.42).addScaledVector(V(0, 1, 0), 0.14).normalize(); const up = V(0, 1, 0).addScaledVector(n, -n.y).normalize(), x = n.clone().cross(up);
    this.quat.setFromRotationMatrix(m0.makeBasis(x, n, up)); this.calm = c.has('over'); this.door = { pos: this.world(V(0, 330, -200)), reach: 420 };
    const w = c.world, D = w.pipe.depthUniforms; this.fire = new Fire(D, w.tex.detail, { balls: 190, sparks: 900, cloud: 70, reach: 3000, ball: 235, soft: 60 }, 11); this.flash = new Flash(D, 500); this.ring = new Flash(D, 60); this.root.quaternion.copy(this.quat); this.light.quaternion.copy(this.quat); this.light.add(this.fire.mesh, this.flash.mesh, this.ring.mesh); for (const f of [this.fire.mesh, this.flash.mesh]) f.position.set(0, -340, 0);
    w.scene.add(this.root); w.fx.add(this.light); this.work = makeOutside(w.quality === 'low' ? 0.8 : 1); this.bin.push(this.fire, this.flash, this.ring);
    // It starts whole, unless they have been before and know better.
    this.t = 0;
  }
  private world(p: V3) { return p.applyQuaternion(this.quat).add(this.at); }
  private finish(g: Far) {
    const w = this.c.world, mat = smithMat(w.lit, w.tex.detail, this.burst), shade = smithShade(this.burst); this.bin.push(mat, shade);
    const add = (q: THREE.BufferGeometry) => { const m = new THREE.Mesh(q, mat); m.frustumCulled = false; m.castShadow = m.receiveShadow = true; m.customDepthMaterial = shade; this.bin.push(q); this.root.add(m); this.meshes.push(m); return m; }; add(g.rim); add(g.middle); this.hands = [add(g.hour), add(g.minute)]; this.folk = [add(g.person), add(g.arm)]; for (const f of this.folk) f.scale.setScalar(6.4); this.ready = true;
  }
  update(dt: number, c: StrangeCtx) {
    const t0 = performance.now(); if (this.work) { while (performance.now() - t0 < 4) { const r = this.work.next(); if (r.done) { this.finish(r.value); this.work = null; break; } } }
    this.root.position.copy(this.at).sub(c.world.camPos); this.light.position.copy(this.root.position); if (!this.ready) return;
    this.t += dt; const was = this.tau, tau = this.tau = this.calm ? 0 : over(this.t), age = since(tau), far = 1 - Math.exp(-age * 0.17), B = this.burst, dist = c.cam.distanceTo(this.at), fret = this.calm ? 0 : smoothstep(WHOLE - 5, WHOLE, tau);
    B.uFrom.value.set(0, -340, 0, age > 0 ? 2350 * far + 26 * age : 0); B.uHow.value.set(0.32, 0.00042, 0.4 + 0.6 * Math.exp(-age * 0.2), age > 0 ? 0 : fret ** 3 * 0.7); B.uLive.value.set(age > 0 ? 0.75 * Math.exp(-age * 0.7) : 1 - 0.65 * fret * (0.5 + 0.5 * Math.sin(tau * 23) * Math.sin(tau * 7)), age > 0 ? 1.5 * Math.exp(-age * 0.55) + 0.05 : 0.12 * fret * fret, tau % 1000, 1);
    this.fire.set(age, far); const k = Math.exp(-age * 1.15), on = age > 0 ? 1 : 0; this.flash.set(on ? 2600 + 1800 * far : 120 + 420 * fret, on ? 26 * k + 0.25 * Math.exp(-age * 0.3) : 0.9 * fret ** 2, on ? 17 * k + 0.09 * Math.exp(-age * 0.3) : 0.3 * fret ** 2, on ? 10 * k + 0.05 * Math.exp(-age * 0.3) : 0.07 * fret ** 2); const rk = on * Math.exp(-age * 0.7) * 0.7; this.ring.set(300 + age * 620, rk * 0.75, rk * 0.62, rk * 0.55, true); this.ring.mesh.rotation.x = Math.PI / 2; this.ring.mesh.position.set(0, -200, 0);
    for (const m of this.meshes) m.castShadow = !on;
    const clock = this.calm ? 84 * 60 + this.t : (240 * Math.min(tau, WHOLE)) / WHOLE, min = 56 + clock / 60; this.hands[0]!.position.set(0, 99, 0); this.hands[1]!.position.set(0, 101, 0); this.hands[0]!.rotation.y = -((8 + min / 60) / 12) * TAU; this.hands[1]!.rotation.y = -(min / 60) * TAU;
    const [body, arm] = this.folk as [THREE.Mesh, THREE.Mesh]; body.position.set(17, 86.2, -225.4); arm.position.set(17 - 0.24 * 6.4, 86.2, -225.4 + 1.38 * 6.4); arm.rotation.y = 0.35 + 0.5 * Math.sin(tau * 5 + (this.calm ? this.t * 5 : 0)); body.visible = arm.visible = !on;
    // What is heard of it: a thump going out, and the same thump coming home.
    if (!this.calm && dist < 30e3) { const near = 1 / (1 + (dist / 5000) ** 2); if (was < WHOLE && tau >= WHOLE) { c.audio.rumble(90, near, 'roar'); c.shake(0.7 * near); } if (!this.went && was > tau && age < 2.4 && age > 0) { this.went = true; this.suck(near); } if (tau < WHOLE - 1) this.went = false; }
    if (!whole(tau) && !this.calm && c.craft.pos.distanceTo(this.door.pos) < 900 && this.t - this.told > 25) { this.told = this.t; c.say('Wait for it', 'The station will put itself back together. You can dock when it is whole.'); }
    this.door.reach = this.calm || whole(tau) ? 420 : 0;
  }
  private suck(v: number) { const d = this.c.audio.desk; if (!d || v < 0.02) return; const c = d.ctx, n = Math.floor(c.sampleRate * 1.3), b = c.createBuffer(1, n, c.sampleRate), x = b.getChannelData(0); let s = 0; for (let i = 0; i < n; i++) { s = (s + 0.05 * (Math.random() * 2 - 1)) / 1.02; const t = i / n; x[i] = s * 3 * t ** 4 * (t > 0.98 ? (1 - t) / 0.02 : 1); } const q = c.createBufferSource(), g = c.createGain(); q.buffer = b; g.gain.value = v; q.connect(g).connect(d.out); q.start(); q.onended = () => { q.disconnect(); g.disconnect(); }; }
  gap(p: V3) {
    if (!this.ready || since(this.tau) > 0) return 1e6; const q = a0.copy(p).sub(this.at).applyQuaternion(m1.copy(this.quat).invert()), h = Math.hypot(q.x, q.z), box = Math.max(Math.abs(q.x) - 50, Math.abs(q.y - 52) - 36, Math.abs(q.z + 208) - 34); let g = Math.min(Math.hypot(h - RIM, q.y) - 58, Math.max(h - 158, Math.abs(q.y + 30) - 134), Math.max(h - 98, Math.abs(q.y + 360) - 200), box);
    // Spokes and towers, by the nearest of six.
    const a = Math.atan2(q.z, q.x), s = Math.round((a / TAU) * 6) * (TAU / 6), out = q.x * Math.cos(s) + q.z * Math.sin(s), off = Math.hypot(-q.x * Math.sin(s) + q.z * Math.cos(s), q.y); g = Math.min(g, out > 100 && out < RIM ? off - 24 : 1e6, out >= RIM ? off - Math.max(6, 40 - Math.max(0, out - 610) * 0.32) + Math.max(0, out - 735) : 1e6); return g;
  }
  dispose() { this.root.removeFromParent(); this.light.removeFromParent(); for (const b of this.bin) b.dispose(); this.work = null; }
}
const m1 = new THREE.Quaternion();

import * as THREE from 'three';
import { TAU, clamp, type Rgb } from '../../../../core/math';
import { Rng, hash32 } from '../../../../core/rng';
import type { PlanetBody } from '../../../../render/planet';
import { K, Kit } from '../../../../render/steads/village-kit';
import type { Culture } from '../../../../universe/culture';
import type { Ctx } from '../../kit';
import type { Reins } from '../../../ride';
import { Sit } from './sit';

type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), a = V(), b = V(), d = V(), up = V(), rt = V(), q = new THREE.Quaternion();
const torn = (k: Kit) => { const g = k.build(), w = new Float32Array(k.nv * 4); for (let i = 3; i < w.length; i += 4) w[i] = 1; g.setAttribute('aTorn', new THREE.BufferAttribute(w, 4)); return g; };
const rgb = (c: string): Rgb => { const x = new THREE.Color(c); return [x.r, x.g, x.b]; };

/** Water to throw something at or a line into, within a few paces of somebody and the way they are looking first. Planet axes, or null. */
export function shore(body: PlanetBody, feet: V3, look: V3): { at: V3; out: V3 } | null {
  if (!body.def.ocean || !body.def.atmosphere) return null; const R = body.def.radius, h0 = feet.length() - R; if (h0 > 7 || h0 < -0.4) return null; up.copy(feet).normalize(); a.copy(look).addScaledVector(up, -look.dot(up)); if (a.lengthSq() < 1e-4) return null; a.normalize();
  for (const turn of [0, 0.5, -0.5, 1.1, -1.1, 1.9, -1.9, 3]) { d.copy(a).applyAxisAngle(up, turn); let ok = 0; for (const m of [9, 15, 22, 30]) if (body.heightAt(b.copy(feet).addScaledVector(d, m).normalize()) < -0.35) ok++; if (ok >= 2) return { at: feet.clone(), out: d.clone() }; } return null;
}

/** A paper kite in the colours of the place, on as much string as there is. */
export class Kite {
  readonly seat: Sit; private g = new THREE.Group(); private kite: THREE.Mesh; private line: THREE.Line; private tail: THREE.Mesh[] = []; private trail: V3[] = []; private az = 0; private el = 0.35; private head = 0; private len = 24; private t = 0; private down = 0; private bin: { dispose(): void }[] = []; private face = V(); private mine = V(); private best = 0; loops = 0; private spun = 0;
  constructor(private c: Ctx, private body: PlanetBody, C: Culture, mat: THREE.Material, feet: V3, look: V3, gone: () => void) {
    const k = new Kit(), cs = C.colours.map(rgb), r = new Rng(hash32(C.seed, 0x417e)), w = r.range(0.55, 0.75), h = 0.95, P: [number, number, number][] = [[0, h, 0], [w, 0.3, 0.05], [0, -h * 0.8, 0], [-w, 0.3, 0.05]], M: [number, number, number] = [0, 0.3, -0.05]; for (let i = 0; i < 4; i++) { k.mat(cs[i % 3]!, K.leaf, i); k.tri(P[i]!, P[(i + 1) % 4]!, M); k.tri(P[(i + 1) % 4]!, P[i]!, M); } k.mat([0.2, 0.13, 0.07], K.leaf).rod([0, -h * 0.8, -0.03], [0, h, -0.03], 0.012, 4); k.rod([-w, 0.3, 0.03], [w, 0.3, 0.03], 0.012, 4); const g = torn(k); this.kite = new THREE.Mesh(g, mat); this.bin.push(g);
    const s = new Kit(); s.mat(cs[1]!, K.leaf).tri([-0.14, 0.05, 0], [-0.14, -0.05, 0], [0, 0, 0]); s.tri([0, 0, 0], [0.14, -0.05, 0], [0.14, 0.05, 0]); s.tri([-0.14, -0.05, 0], [-0.14, 0.05, 0], [0, 0, 0]); s.tri([0.14, -0.05, 0], [0, 0, 0], [0.14, 0.05, 0]); const sg = torn(s); this.bin.push(sg); for (let i = 0; i < 7; i++) { const m = new THREE.Mesh(sg, mat); this.tail.push(m); this.trail.push(V()); this.g.add(m); }
    const lg = new THREE.BufferGeometry(), lm = new THREE.LineBasicMaterial({ color: 0xd8d2c4, transparent: true, opacity: 0.55 }); lg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(3 * 17), 3)); this.line = new THREE.Line(lg, lm); this.line.frustumCulled = false; this.bin.push(lg, lm); this.g.add(this.kite, this.line); this.kite.frustumCulled = false; body.group.add(this.g); this.mine.copy(feet);
    up.copy(feet).normalize(); this.face.copy(look).addScaledVector(up, -look.dot(up)).normalize(); this.place(0);
    this.seat = new Sit(body, { at: feet, face: this.face, off: feet, name: 'Kite', parting: 'Wind it in', eye: 1.66, stand: true, pitch: 0.36, top: 1.5, each: (dt, k2, _c, l) => this.fly(dt, k2, l), prompts: () => [['A', 'Left'], ['D', 'Right'], ['W', 'Let out'], ['S', 'Wind in']], gone: () => { this.dispose(); gone(); } });
  }
  private at(o: V3) { up.copy(this.mine).normalize(); rt.copy(this.face).cross(up).normalize(); return o.copy(this.face).multiplyScalar(Math.cos(this.az) * Math.cos(this.el)).addScaledVector(rt, Math.sin(this.az) * Math.cos(this.el)).addScaledVector(up, Math.sin(this.el)); }
  private fly(dt: number, k: Reins, _look: V3) {
    this.t += dt; const gust = 0.8 + 0.25 * Math.sin(this.t * 0.7) + 0.15 * Math.sin(this.t * 2.3), pull = Math.max(0.1, Math.cos(this.az) * Math.cos(Math.min(1.5, this.el * 1.02))), v = (3 + 11 * pull) * gust; this.len = clamp(this.len + k.go * dt * 7, 10, 110); if (this.down > 0) { this.down -= dt; if (this.down <= 0) { this.el = 0.3; this.az = 0; this.head = 0; this.c.audio.whoosh(0.5); } }
    else { const was = this.head; this.head += (-k.turn * 2.6 - (k.turn ? 0 : Math.sin(this.head) * 1.5)) * dt; this.spun += this.head - was; if (Math.abs(this.spun) > TAU) { this.spun = 0; this.loops++; this.c.audio.whoosh(0.7); } if (!k.turn && Math.abs(Math.sin(this.head)) < 0.1) { this.head = Math.round(this.head / TAU) * TAU; this.spun = 0; } this.el += (Math.cos(this.head) * v - 1.6) * dt / this.len * (this.el > 0.7 ? Math.max(0, 0.95 - this.el) * 4 : 1); this.az = clamp(this.az + (Math.sin(this.head) * v * dt) / this.len / Math.max(0.3, Math.cos(this.el)), -1.25, 1.25); if (!k.turn) this.az *= 1 - 0.12 * dt; if (this.el < 0.03) { this.down = 2.2; this.el = 0.03; this.c.audio.rap('soft', 0.5, 0.8); this.c.say('Down it comes', 'Give it a moment. It wants to go up again.'); } if (Math.random() < dt * 0.5 * pull) this.c.audio.whoosh(0.15 + 0.2 * pull); }
    this.best = Math.max(this.best, this.len * Math.sin(this.el)); this.place(dt);
    // The eyes go after it, softly.
    const S = this.seat, w = Math.min(1, dt * 0.9); S.pitch += (this.el - 0.14 - S.pitch) * w; S.yaw += (-this.az * 0.85 - S.yaw) * w;
  }
  private place(dt: number) {
    const o = this.mine, p = this.kite.position; this.at(a); p.copy(o).addScaledVector(up, 1.3).addScaledVector(a, this.len); // Its back to the wind, its nose the way it is going.
    b.copy(up).addScaledVector(a, -up.dot(a)).normalize(); d.copy(b).cross(a).normalize(); b.multiplyScalar(Math.cos(this.head)).addScaledVector(d, -Math.sin(this.head)).normalize(); const X = V().copy(b).cross(a).normalize(); this.kite.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, b, X.clone().cross(b))); this.kite.scale.setScalar(1.35 + this.len * 0.006);
    let from = V().copy(p).addScaledVector(b, -1); this.tail.forEach((m, i) => { const t = this.trail[i]!, want = V().copy(from).addScaledVector(b, -0.42).addScaledVector(up, -0.16); if (!dt || t.distanceToSquared(want) > 400) t.copy(want); else { t.lerp(want, Math.min(1, dt * (11 - i))); d.copy(t).sub(from); if (d.length() > 0.5) t.copy(from).addScaledVector(d.normalize(), 0.5); } m.position.copy(t); m.quaternion.copy(this.kite.quaternion).multiply(q.setFromAxisAngle(d.set(0, 1, 0), Math.sin(this.t * 7 + i * 1.3) * 0.7)); from = t; });
    const P = this.line.geometry.getAttribute('position') as THREE.BufferAttribute; this.line.position.copy(o); for (let i = 0; i < 17; i++) { const t = i / 16; d.copy(up).multiplyScalar(1.15).addScaledVector(this.face, 0.35); b.copy(p).sub(o).sub(d).multiplyScalar(t).add(d).addScaledVector(up, -Math.sin(Math.PI * t) * this.len * 0.035); P.setXYZ(i, b.x, b.y, b.z); } P.needsUpdate = true;
  }
  private dispose() { this.g.removeFromParent(); for (const x of this.bin) x.dispose(); void this.body; }
}

/** Flat stones, flat water. Hold, and let go while it is strong. */
export class Stones {
  readonly seat: Sit; private m: THREE.Mesh; private rings: { m: THREE.Mesh; t: number }[] = []; private g = new THREE.Group(); private bin: { dispose(): void }[] = []; private t = 0; private state: 'ready' | 'wind' | 'fly' | 'sink' = 'ready'; private power = 0; private pos = V(); private way = V(); private hop = 0; private total = 0; private hopT = 0; private far = 0; private from = V(); private last = 0; best: number; private r = new Rng((Math.random() * 1e9) | 0); private ringMat: THREE.MeshBasicMaterial;
  constructor(private c: Ctx, private body: PlanetBody, mat: THREE.Material, s: { at: V3; out: V3 }, best: number, private done: (n: number) => void, gone: () => void) {
    this.best = best; const k = new Kit(); k.mat([0.16, 0.155, 0.15], K.leaf).ball(0, 0, 0, 0.075, 10, 0.03); const g = torn(k); this.m = new THREE.Mesh(g, mat); this.m.visible = false; this.g.add(this.m); this.ringMat = new THREE.MeshBasicMaterial({ color: 0xcfe2ea, transparent: true, opacity: 0.4, depthWrite: false }); const rg = new THREE.RingGeometry(0.84, 1, 28); rg.rotateX(-Math.PI / 2); this.bin.push(g, rg, this.ringMat); for (let i = 0; i < 14; i++) { const m = new THREE.Mesh(rg, this.ringMat.clone()); this.bin.push(m.material as THREE.Material); m.visible = false; this.g.add(m); this.rings.push({ m, t: 9 }); } body.group.add(this.g);
    this.seat = new Sit(body, { at: s.at, face: s.out, off: s.at, name: 'Flat stones', parting: 'That will do', eye: 1.5, stand: true, pitch: -0.12, each: (dt, k2, _c, l) => this.step(dt, k2, l), prompts: () => [['Mouse', this.state === 'wind' ? `Let go: ${'▮'.repeat(1 + Math.round(this.power * 7))}` : 'Hold, and let go at the top of the swing'], ['', this.best ? `Best ${this.best}` : 'Aim low']], gone: () => { this.g.removeFromParent(); for (const x of this.bin) x.dispose(); gone(); } });
  }
  private ring(p: V3, n: number) { const e = this.rings.reduce((x, y) => (y.t > x.t ? y : x)); e.t = 0; e.m.position.copy(p); up.copy(p).normalize(); e.m.position.setLength(this.body.def.radius + 0.12); e.m.quaternion.setFromUnitVectors(V(0, 1, 0), up); e.m.visible = true; void n; }
  private step(dt: number, k: Reins, look: V3) {
    this.t += dt; const press = k.fire || k.lift > 0, R = this.body.def.radius; for (const e of this.rings) { if (e.t > 3) { e.m.visible = false; continue; } e.t += dt; e.m.scale.setScalar(0.2 + e.t * 1.1); (e.m.material as THREE.MeshBasicMaterial).opacity = 0.42 * (1 - e.t / 3); }
    if (this.state === 'ready') { if (press) { this.state = 'wind'; this.t = 0; } }
    else if (this.state === 'wind') { this.power = 0.5 - 0.5 * Math.cos(this.t * 2.6); if (!press) { up.copy(this.seat.pos).normalize(); const pitch = Math.asin(clamp(look.dot(up), -1, 1)), flat = Math.exp(-(((pitch + 0.1) / 0.16) ** 2)); this.way.copy(look).addScaledVector(up, -look.dot(up)).normalize(); this.total = Math.max(0, Math.round((this.power ** 2.2) * flat * 13 * this.r.range(0.8, 1.15))); this.hop = -1; this.far = 4 + this.power * 9; this.from.copy(this.seat.pos).addScaledVector(up, 1.1).addScaledVector(this.way, 0.5); this.hopT = 0; this.state = 'fly'; this.m.visible = true; this.c.audio.whoosh(0.4 + this.power * 0.4); this.next(); } }
    else if (this.state === 'fly') {
      const T = 0.2 + this.far * 0.045; this.hopT += dt / T; const u = Math.min(1, this.hopT); this.m.position.copy(this.from).lerp(this.pos, u).addScaledVector(up.copy(this.pos).normalize(), Math.sin(u * Math.PI) * (this.hop < 0 ? 0.1 : this.far * 0.09)); this.m.rotateY(dt * 30);
      if (u >= 1) { this.hop++; const deep = this.body.heightAt(a.copy(this.pos).normalize()) < -0.1; if (!deep) { this.c.audio.rap('stone', 0.5, 0.6); this.over('That one landed on the shore', 'Further out, where it is water.'); return; } this.ring(this.pos, this.hop); const near = 1 / (1 + this.pos.distanceTo(this.seat.pos) * 0.035); if (this.hop >= this.total) { this.c.audio.plunge(0.4 * near); this.last = this.total; this.over(this.total ? `${this.total} ${this.total === 1 ? 'skip' : 'skips'}` : 'Straight to the bottom', this.total > this.best ? 'Your best here' : this.total > 7 ? 'Somebody will want to know how you did that' : this.total ? '' : 'Look just under the far shore, and throw hard.'); this.done(this.total); if (this.total > this.best) this.best = this.total; return; } this.c.audio.splash(0.25 * near); this.c.audio.rap('china', 0.15 * near, 0.6); this.from.copy(this.pos); this.far *= 0.83; this.hopT = 0; this.next(); }
    } else if (this.t > 1.1 && !press) { this.state = 'ready'; this.t = 0; }
    void this.last; void R;
  }
  private next() { this.pos.copy(this.from).addScaledVector(this.way, this.hop < 0 ? this.far : Math.max(0.7, this.far)).setLength(this.body.def.radius + 0.05); }
  private over(x: string, y: string) { this.state = 'sink'; this.t = 0; this.m.visible = false; this.c.say(x, y); }
}

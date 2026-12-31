import * as THREE from 'three';
import { damp, type Rgb } from '../../../core/math';
import { hash32 } from '../../../core/rng';
import { ACT, Crowd, type Walkers } from '../../../render/crowd';
import type { Act, Sight } from '../../field';
import type { Quarry, Target } from '../../munitions';
import type { Office, Part } from './realm';
import { CLERK_SHOT, SHOT, WHO, type WhoId } from './words';

type V3 = THREE.Vector3; const WHO_CLERK = 'Barnaby Brook';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export interface Body { who: WhoId; at: V3; /** Radians: 0 looks along +z. */ turn: number; cast: number; cloth: Rgb; trim: Rgb; scale?: number; pose?: 'stand' | 'sit' | 'lie'; talk(): void; /** Not here just now. */ gone?: boolean; label?: string }

/** Everybody who works there, or waits there, less the clerk. They were all looking for something when they came. */
export class Folk implements Part {
  readonly list: Body[] = []; private crowd: Crowd | null = null; private w: Walkers | null = null; private t = 0; private n = 0; private talking: WhoId | null = null; /** Whoever has the floor. */ get voice() { return this.talking; } private hushed = 0; private marks: Target[] = [];
  constructor(private o: Office) {}
  add(b: Body): Body { this.list.push(b); return b; }
  speak(who: WhoId) { this.talking = who; }
  body(who: WhoId) { return this.list.find((b) => b.who === who); }
  mark(key: string): V3 | null { const b = this.list.find((q) => q.who === key && !q.gone); return b ? b.at.clone().setY(b.at.y + 2.1) : null; }
  acts(f: V3): Act[] { return this.list.filter((b) => !b.gone && b.at.distanceTo(f) < 3.4).map((b) => ({ key: `talk-${b.who}`, pos: b.at, reach: 3.2, label: b.label ?? `Talk to ${WHO[b.who].name}`, do: () => b.talk() })); }
  sights(f: V3): Sight[] { return this.list.filter((b) => !b.gone && b.at.distanceTo(f) < 24).map((b) => ({ key: `who-${b.who}`, pos: V(b.at.x, b.at.y + (b.pose === 'lie' ? 0.9 : b.pose === 'sit' ? 1.6 : 2.05), b.at.z), label: WHO[b.who].name, sub: WHO[b.who].title, css: WHO[b.who].css })); }
  private start() {
    const n = this.list.length; this.crowd = new Crowd(this.o.w, this.o.w.self, this.o.group, n, 20, 26); this.crowd.ambient?.setRGB(0.1, 0.08, 0.055);
    const w = this.w = { count: n, pos: new Float32Array(n * 3), dir: new Float32Array(n * 3), up: new Float32Array(n * 3), speed: new Float32Array(n), seed: new Uint32Array(n), scale: new Float32Array(n).fill(1), uniform: new Float32Array(n * 3), trim: new Float32Array(n * 3), cast: new Uint8Array(n), act: new Float32Array(n * ACT), tumble: new Float32Array(n * 5), gaze: new Float32Array(n * 2) } as Walkers;
    this.list.forEach((b, i) => { w.up.set([0, 1, 0], i * 3); w.dir.set([Math.sin(b.turn), 0, Math.cos(b.turn)], i * 3); w.seed[i] = hash32(0x1057, i); w.cast![i] = b.cast; w.uniform!.set(b.cloth, i * 3); w.trim!.set(b.trim, i * 3); this.marks.push({ key: b, mid: V(), r: 0.7, dead: false, soul: true, blow: () => this.shot(b) }); }); this.marks.push({ key: this.o, mid: V(), r: 0.75, dead: false, soul: true, blow: () => { if (this.hushed > 0) return; this.hushed = 5; const c = this.o.c; c.shout(c.has('name-given') ? WHO_CLERK : WHO.clerk.name, CLERK_SHOT[this.n++ % CLERK_SHOT.length]!); } });
  }
  private shot(b: Body) { if (this.hushed > 0) return; this.hushed = 4; this.o.c.shout(WHO[b.who].name, SHOT[Math.floor(Math.random() * SHOT.length)]!); }
  update(dt: number, f: V3 | null) {
    if (!this.crowd) this.start(); const w = this.w!; this.t += dt; this.hushed -= dt; if (!this.o.c.talk.isOpen) this.talking = null;
    this.list.forEach((b, i) => {
      const o = i * 3, near = f && b.at.distanceTo(f) < (this.talking === b.who ? 9 : 5), want = near && b.pose !== 'sit' ? Math.atan2(f.x - b.at.x, f.z - b.at.z) : b.turn, k = damp(3, dt), x = w.dir[o]! + (Math.sin(want) - w.dir[o]!) * k, z = w.dir[o + 2]! + (Math.cos(want) - w.dir[o + 2]!) * k, l = Math.hypot(x, z) || 1;
      w.dir[o] = x / l; w.dir[o + 2] = z / l; w.pos.set([b.at.x, b.at.y - (b.pose === 'sit' ? 0 : 0), b.at.z], o); w.scale![i] = b.gone ? 0 : b.scale ?? 1; const A = w.act!, s = i * ACT; A.fill(0, s, s + ACT);
      if (b.pose === 'sit') { A[s + 8] = 3; const d = f ? Math.atan2(f.x - b.at.x, f.z - b.at.z) - b.turn : 0; w.gaze![i * 2] = Math.max(-1.1, Math.min(1.1, Math.atan2(Math.sin(d), Math.cos(d)))); w.gaze![i * 2 + 1] = near ? 1 : 0; }
      if (b.pose === 'lie') { A[s + 8] = near ? 2 : 1.95; }
      else if (this.talking === b.who) { const g = Math.sin(this.t * 2.6 + i); A[s] = 0.24 + 0.05 * g; A[s + 1] = 1.12 + 0.07 * Math.sin(this.t * 3.7); A[s + 2] = -0.34; A[s + 3] = 0.8; A[s + 9] = 0.05; }
      const m = this.marks[i]!; m.mid.copy(b.at); m.mid.y += b.pose ? 0.7 : 1; m.dead = !!b.gone;
    });
    const m = this.marks[this.list.length]!; m.mid.copy(this.o.hall.clerk.root.position); m.mid.y += 1.9;
    this.crowd!.update(dt, this.o.time, w, this.o.toLocal(this.o.c.cam, V()));
  }
  private v = V();
  quarry: Quarry = {
    line: (from, dir, max) => { let best: { d: number; head: boolean; t: Target } | null = null; for (const t of this.marks) { if (t.dead) continue; const d = this.v.copy(t.mid).sub(from).dot(dir); if (d < 0 || d > (best?.d ?? max)) continue; if (this.v.copy(from).addScaledVector(dir, d).distanceTo(t.mid) < t.r) best = { d, head: false, t }; } return best; },
    near: (at, r, out) => { for (const t of this.marks) if (!t.dead && t.mid.distanceTo(at) < r + t.r) out.push(t); },
  };
  dispose() { this.crowd?.dispose(); }
}

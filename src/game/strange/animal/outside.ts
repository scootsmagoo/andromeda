import * as THREE from 'three';
import { clamp, damp, lerp, smoothstep } from '../../../core/math';
import { Rng } from '../../../core/rng';
import { Beast, LONG, NODES, bodyForm, eyeAt } from '../../../render/strange/animal-body';
import { Shoal } from '../../../render/strange/animal-shoal';
import type { Outside, StrangeCtx } from '../kit';
import { Voice } from './voice';

type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const a = V(), b = V(), c0 = V();
/** The ring it swims round, metres, and how much it goes up and down on the way. */
const RING = 9200, SWELL = 1500;
export const ringAt = (l: number, out: V3) => { const f = l / RING; return out.set(Math.cos(f) * RING, Math.sin(f * 2 + 0.6) * SWELL, Math.sin(f) * RING * 0.86); };
/** Lays a spine along a way through space, swimming: the nose hardly nods, and the tail goes up and down by its own height. */
export function swim(beast: Beast, head: number, stroke: number, way: (l: number, out: V3) => V3, time: number, lean = 0.22, big = 1) {
  const S = beast.long, k = beast.size;
  for (let i = 0; i < NODES; i++) { const u = i / (NODES - 1), p = way(head - u * S, beast.at[i]!), amp = (46 + 640 * u * Math.sqrt(u)) * k * big; p.y += Math.sin(stroke - u * 10.5) * amp; }
  beast.flap = stroke - 1.1; beast.settle(time, (u) => lean + 0.12 * Math.sin(stroke * 0.5 - u * 5));
}

/** It hangs about in the emptiest part of the system, going round, and stops to look at whoever comes. */
export class Animal implements Outside {
  readonly door = { pos: V(), reach: 1500 }; enter = 'Fly in at the mouth';
  beast: Beast | null = null; private calf: Beast | null = null; private shoal: Shoal | null = null; private group = new THREE.Group(); private work = this.build(); private voice: Voice;
  private head = 0; private pace = 90; private stroke = 0; private notice = 0; private seen = false; private next = 5; private blink = 3; private pulse = -1; private shipL = V(); private over: boolean;
  constructor(private c: StrangeCtx, private at: V3) { this.voice = new Voice(c); this.over = c.has('over'); this.group.visible = false; c.world.scene.add(this.group); this.door.pos.copy(at); this.head = new Rng(c.def.size).range(0, 9000); }
  private *build(): Generator<void> {
    const f = yield* bodyForm(), w = this.c.world; this.beast = new Beast(w, w.lit, f); this.group.add(this.beast.group); yield;
    if (this.over) { this.calf = new Beast(w, w.lit, f, 0.17, 1.22); this.group.add(this.calf.group); yield; }
    this.shoal = new Shoal(w, w.lit, this.beast, 90); this.group.add(this.shoal.mesh);
  }
  get ready() { return !!this.shoal; }
  /** Whether it has had its thorn out, for whoever else wants to draw it so. */
  get well() { return this.over; }
  update(dt: number, c: StrangeCtx) {
    if (!this.shoal && !this.work.next().done) return; const B = this.beast!, m = B.mood; this.group.visible = true; this.group.position.copy(this.at).sub(c.world.camPos);
    const ship = this.shipL.copy(c.craft.pos).sub(this.at), nose = ringAt(this.head, a), far = ship.distanceTo(nose), body = this.gap(c.craft.pos), near = Math.min(far * 0.8, Math.max(body, 0));
    // It takes an interest at about its own length, and slows down so as not to be rude.
    const want = near < 5200 ? 1 : near < 9000 ? 0.4 : 0; this.notice += (want - this.notice) * damp(0.5, dt); this.pace += (lerp(this.over ? 150 : 95, 16, smoothstep(0.3, 1, this.notice)) - this.pace) * damp(0.4, dt); this.head += this.pace * dt; this.stroke += dt * (this.over ? 0.36 : 0.27) * (0.62 + 0.38 * (1 - this.notice));
    const ask = far < 6500 ? smoothstep(6500, 3200, far) : 0; m.jaw += (ask - m.jaw) * damp(0.55, dt); swim(B, this.head, this.stroke, ringAt, c.time);
    if (want === 1 && !this.seen) { this.seen = true; this.pulse = 0; this.next = 7; this.voice.call(1); c.shake(0.35); } else if (!want) this.seen = false;
    if (this.pulse >= 0) { this.pulse += dt * 1500; m.front = this.pulse; m.pulse = smoothstep(0, 300, this.pulse) * smoothstep(LONG + 2600, LONG * 0.8, this.pulse); if (this.pulse > LONG + 2600) this.pulse = -1; } else m.pulse = 0;
    m.glow = 0.42 + 0.5 * this.notice + (this.over ? 0.25 : 0); m.joy = this.over ? 0.35 : 0; m.wide = 0.25 + 0.6 * this.notice;
    if ((this.next -= dt) < 0 && near < 16000) { const k = smoothstep(16000, 2500, near); this.next = this.voice.sing(0.25 + 0.75 * k, this.over) + 14; if (this.pulse < 0) this.pulse = 0; c.shake(0.2 * k); if (this.over) { this.voiceBack = 17; } }
    if (this.voiceBack > 0 && (this.voiceBack -= dt) <= 0) this.voice.sing(0.5, true, true);
    this.blink -= dt; if (this.blink < -0.9) this.blink = 5 + 9 * Math.random(); m.blink = this.blink < 0 ? Math.sin((clamp(-this.blink, 0, 0.9) / 0.9) * Math.PI) : 0;
    // Each eye looks at the ship if it can, and ahead if it cannot.
    B.unplace(ship, b); for (const s of [1, -1] as const) { const e = eyeAt(s), g = B.gaze[s > 0 ? 0 : 1], to = c0.copy(b).sub(e).normalize(); if (to.x * s < 0.25 || near > 15000) to.set(s, -0.05, -0.35 + 0.2 * Math.sin(c.time * 0.21)); const w = Math.max(0.42 - to.x * s, 0); to.x += w * s; to.normalize(); g.lerp(to, damp(2.2, dt)).normalize(); }
    if (this.calf) { const q = this.calf, h = this.head - 1900, side = 2300 + 500 * Math.sin(c.time * 0.05), lift = 500 + 500 * Math.sin(c.time * 0.083), t = c.time; swim(q, h, t * 1.05, (l, o) => { ringAt(l, o); o.multiplyScalar(1 - side / RING); o.y += lift + 160 * Math.sin(l / 900); return o; }, t, 0.3 * Math.sin(t * 0.17)); q.mood.glow = 0.9; q.mood.joy = 0.6; q.mood.pulse = m.pulse; q.mood.front = clamp(m.front - 2500, 0, 1e6); q.mood.wide = 0.8; }
    this.shoal!.update(c.time, dt); B.place(c0.set(0, -120, -420), this.door.pos).add(this.at);
  }
  private voiceBack = 0;
  gap(p: V3) { if (!this.beast || !this.shoal) return 1e5; const l = c0.copy(p).sub(this.at); let g = this.beast.gap(l); if (this.calf) g = Math.min(g, this.calf.gap(l)); return g; }
  dispose() { this.voice.dispose(); this.c.world.scene.remove(this.group); this.beast?.dispose(); this.calf?.dispose(); this.shoal?.dispose(); }
}

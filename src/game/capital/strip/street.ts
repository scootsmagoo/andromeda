import * as THREE from 'three';
import type { Rgb } from '../../../core/math';
import { Kit } from '../../../render/stationkit';
import { lampLight } from '../../../render/openkit';
import type { PlanetBody } from '../../../render/planet';
import { Seat } from '../../../render/seat';
import { Works, hoops, limousine, neon } from '../../../render/capital/strip-fx';
import { thingMat } from '../../../render/things';
import { metropole } from '../../../universe/capital';
import type { Layer } from '../../field';
import type { Ctx } from '../kit';
import { bookOf, owes } from './house';

/** The street between the houses: light that runs the length of it, long cars going nowhere slowly, and Uncle Tenpenny, who has your number. */
const NEAR = 1000, X0 = -464, X1 = 176, MID = (X0 + X1) / 2, HALF = (X1 - X0) / 2, Z = 95;
export class Street implements Layer {
  private seat: Seat | null = null; private group = new THREE.Group(); private w: Works | null = null; private bin: { dispose(): void }[] = []; private cars: { m: THREE.Mesh; x: number; d: 1 | -1; v: number; wait: number }[] = []; private work: (() => void)[] = []; private mid = new THREE.Vector3(); private wait = 0; private call = 20; private sun = new THREE.Vector3(); private near = false; private me = new THREE.Vector3();
  constructor(private body: PlanetBody, private c: Ctx) {}
  private find() {
    const L = this.c.city?.layout, M = L ? metropole(L) : null, P = M?.plots.find((p) => p.def.id === 'grandcasino'); if (!L || !M || !P) return false; const o = L.fetch(M.face, P.cx, P.cy); if (!o) return false;
    const u = new THREE.Vector3(...L.at(o, 0, 0, [0, 0, 0])), x = new THREE.Vector3(...L.at(o, 10, 0, [0, 0, 0])).sub(u).normalize(), s0 = new Seat(this.body, u, o.ground, 0), q = s0.dirLocal(x, new THREE.Vector3()); this.seat = Math.abs(Math.atan2(-q.z, q.x)) < 0.01 ? s0 : new Seat(this.body, u, o.ground, Math.atan2(-q.z, q.x)); this.mid.copy(this.seat.origin); return true;
  }
  private put() {
    const S = this.seat!, w = (this.w = new Works(this.body, this.c.city!, this.c.world.tex.detail)), g = this.group; this.bin.push(w); g.position.copy(S.origin); g.quaternion.copy(S.quat); this.body.group.add(g);
    this.work.push(() => { const h = hoops(g, w, X0, X1, 8.5, 12.5, 19, () => 0); h.mesh.position.z = Z; },
      () => { for (const s of [-1, 1]) { const n = neon(w, 'THE LEVEL STRIP', 30, 6.4, s < 0 ? [1, 0.24, 0.4] : [0.1, 0.85, 0.8], { k: 1.3, second: 'Every one of them on the up and up' }); n.position.set(s > 0 ? X1 + 3 : X0 - 3, 22.5, Z); n.rotation.y = (s * Math.PI) / 2; g.add(n); } });
    const hue: Rgb[] = [[0.02, 0.02, 0.03], [0.5, 0.4, 0.28], [0.35, 0.02, 0.06], [0.1, 0.03, 0.2], [0.02, 0.12, 0.14]]; for (let i = 0; i < 6; i++) this.work.push(() => { const k = new Kit(); limousine(k, hue[i % 5]!, 9 + (i % 3) * 1.4); lampLight(k, [], 0.05); const m = new THREE.Mesh(k.build(), thingMat(this.c.world, this.body.lit).mat); this.bin.push(m.geometry); g.add(m); const d = i % 2 ? 1 : -1; m.rotation.y = (d * Math.PI) / 2; this.cars.push({ m, x: X0 + ((i * 2 + 1) / 12) * (X1 - X0), d, v: 0, wait: 0 }); });
  }
  update(dt: number, c: Ctx) {
    this.c = c; if ((this.wait -= dt) < 0) { this.wait = 1; if (!this.seat && c.city && !this.find()) return; this.near = !!this.seat && this.mid.distanceTo(c.near) < NEAR; if (this.near && !this.w) this.put(); else if (!this.near && this.w && this.mid.distanceTo(c.near) > NEAR * 1.5) this.clear(); }
    if (!this.near || !this.w) return; this.group.visible = !c.room; if (this.work.length) { this.work.shift()!(); return; }
    const u = this.sun.copy(this.mid).normalize().applyQuaternion(this.body.quat).dot(this.body.sunDir); this.w.u.uTime.value = c.time % 3600; this.w.u.uNight.value = Math.max(0, Math.min(1, 0.5 - u * 4)); this.seat!.local(c.near, this.me);
    for (const q of this.cars) { const z = Z + (q.d > 0 ? 3.1 : -3.1), ahead = (this.me.x - q.x) * q.d, me = c.feet && Math.abs(this.me.z - z) < 2.2 && ahead > 0 && ahead < 11, other = this.cars.some((o) => o !== q && o.d === q.d && (o.x - q.x) * q.d > 0 && (o.x - q.x) * q.d < 14); q.v += ((me || other || q.wait > 0 ? 0 : 4.6) - q.v) * Math.min(1, dt * 2.4); q.wait = Math.max(0, q.wait - dt); if (me && q.v > 1 && Math.random() < dt) c.audio.horn((q.m.id % 10) / 10, 0.4); q.x += q.v * q.d * dt; if ((q.x - MID) * q.d > HALF - 2) q.x = MID - q.d * (HALF - 2); const edge = Math.min(1, (HALF - Math.abs(q.x - MID)) / 8); q.m.scale.setScalar(Math.max(0.001, edge)); q.m.position.set(q.x, 0.02, z); }
    if (!c.room && c.feet && !c.riding) this.debt(dt);
  }
  /** He is never angry. That is what one remembers about him. */
  private debt(dt: number) {
    const c = this.c, b = bookOf(c), now = c.deals.p.clock; if (b.owe <= 0 || now < b.due || (this.call -= dt) > 0 || c.talk.isOpen || !c.free) return; this.call = 240; const n = owes(c), have = c.deals.p.credits; b.sent++; c.keep(); c.audio.blip();
    const pay = (m: number, line: string) => { c.deals.earn(-m); c.audio.coin(); b.owe = Math.max(0, n - m); if (b.owe <= 0) { b.sent = 0; b.due = 0; } else { b.due = now + 600; b.sent = 1; /* Whoever pays some of it is rung up again first. */ } c.keep(); c.talk.close(); c.say(b.owe ? `You still owe ${b.owe} cr` : 'You owe nobody anything', line); };
    if (b.sent >= 3) { const m = Math.min(n, have); pay(m, m < n ? 'Ordway and Ordway went through your pockets, and folded everything they did not want' : 'Ordway and Ordway came for it. They asked after your health'); c.hurt(8); return; }
    c.talk.open({ name: 'Uncle Tenpenny', title: 'Is only calling to say hello', css: '#d8b070', radio: true, line: b.sent === 1 ? `There you are! I was saying to the boys, I hope that nothing has happened to them. It is ${n} now. Numbers grow so fast at that age.` : `It is only me. ${n}, it says here. The boys are on their way round, they have nothing else on. Ordway is bringing Ordway.`, options: [{ label: `Pay ${n} cr`, off: have < n ? `You have ${have} cr` : undefined, pick: () => pay(n, 'Uncle Tenpenny says that you were always his favourite') }, { label: `Pay half`, note: `${Math.ceil(n / 2)} cr`, off: have < n / 2 ? `You have ${have} cr` : undefined, pick: () => pay(Math.ceil(n / 2), 'The rest in ten minutes') }, { label: 'Later', note: b.sent === 1 ? 'He will call again' : 'He will send somebody', pick: () => c.talk.close() }] });
  }
  prompts(): [string, string][] { return []; }
  private clear() { this.group.removeFromParent(); this.group.clear(); for (const b of this.bin) b.dispose(); this.bin = []; this.cars = []; this.work = []; this.w = null; }
  dispose() { this.clear(); }
}

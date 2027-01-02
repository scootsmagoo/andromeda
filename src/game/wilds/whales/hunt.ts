import * as THREE from 'three';
import { clamp, damp, smoothstep } from '../../../core/math';
import type { Contact } from '../../../render/traffic';
import type { Shot } from '../../../render/ordnance';
import type { Floating } from '../../../render/stationkit';
import { Cords, FACTORY, GUNS, Net, WINCH, Yard } from '../../../render/wilds/whales-fleet';
import { Spark } from '../../../render/wilds/whales-road';
import { PIRATE_SIDE } from '../../../universe/trouble';
import type { Foe } from '../../combat';
import type { WildCtx } from '../kit';
import type { Herd, Member } from './herd';
import type { Voice } from './voice';

type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const a = V(), b = V(), c0 = V(), d0 = V(), e0 = V(), UP = V(0, 1, 0), m4 = new THREE.Matrix4(), q0 = new THREE.Quaternion(), ZERO = V();
/** Nearest that two lines from place to place come to each other, metres. */
export function apart(p0: V3, p1: V3, q0: V3, q1: V3): number {
  const ux = p1.x - p0.x, uy = p1.y - p0.y, uz = p1.z - p0.z, vx = q1.x - q0.x, vy = q1.y - q0.y, vz = q1.z - q0.z, wx = p0.x - q0.x, wy = p0.y - q0.y, wz = p0.z - q0.z, A = ux * ux + uy * uy + uz * uz, B = ux * vx + uy * vy + uz * vz, C = vx * vx + vy * vy + vz * vz, D = ux * wx + uy * wy + uz * wz, E = vx * wx + vy * wy + vz * wz;
  let s = 0, t = C > 1e-9 ? E / C : 0; const det = A * C - B * B; if (A > 1e-9 && det > 1e-9) { s = clamp((B * E - C * D) / det, 0, 1); t = (B * s + E) / C; } t = clamp(t, 0, 1); if (A > 1e-9) s = clamp((B * t - D) / A, 0, 1);
  return Math.hypot(wx + ux * s - vx * t, wy + uy * s - vy * t, wz + uz * s - vz * t);
}
interface Hunter extends Foe { cls: string; quat: THREE.Quaternion; half: V3; body: Floating | null; t: number; phase: number; prey: Member | null; /** Where on the prey the iron went in, whale units; and where the iron is on its way there. */ hook: V3; iron: V3; cable: number; aimT: number; gunT: number; slot: number; dead: boolean }
/** Cables hold at this; the ship cuts one by coming this near, metres. */
const CUT = 26;

/** The people who hunt them: boats with nets, barges with harpoons, and the ship they come from. */
export class Hunt {
  readonly yard: Yard; readonly cords: Cords; readonly net: Net; readonly list: Foe[] = []; private boats: Hunter[] = []; private raised: Contact[] = []; readonly ship: Factory; private n = 0; private was = V(); private fresh = true;
  /** Somebody has been cut loose, or somebody has gone up. */ onCut: (m: Member | null) => void = () => {}; onKill: (what: string, by: 'player' | 'whale') => void = () => {};
  constructor(private c: WildCtx, private herd: Herd, private voice: Voice) { this.yard = new Yard(c.world); this.cords = new Cords(c.world); this.net = new Net(c.world); this.ship = new Factory(c, herd, voice, this); }
  get ready() { return this.yard.work(); }
  get netters() { return this.boats.filter((o) => o.cls === 'netter' && !o.dead); }
  /** Hired hands still about. */ get raiders() { return this.raised.filter((s) => s.hull > 0 && !s.adrift); }
  get barges() { return this.boats.filter((o) => o.cls === 'barge' && !o.dead); }
  /** Has a cable on it. */ holding(o: Hunter) { return o.phase === 3; }
  add(cls: 'netter' | 'barge', at: V3, prey: Member | null, slot = 0) {
    const big = cls === 'barge', pos = at.clone(), quat = new THREE.Quaternion(), half = big ? V(48, 44, 114) : V(17, 9, 24), inv = new THREE.Quaternion(), l = V();
    const o: Hunter = { id: `wild:whale${++this.n}`, name: big ? 'Harpoon barge' : 'Net boat', kind: 'Whaler', cls, pos, vel: V(), quat, at: quat, half, radius: big ? 105 : 24, side: PIRATE_SIDE, hull: big ? 760 : 130, hullMax: big ? 760 : 130, shield: 0, shieldMax: 0, hostile: true, body: this.yard.put(cls, pos), t: 0, phase: 0, prey, hook: V(), iron: V(), cable: 0, aimT: 0, gunT: 2 + Math.random() * 2, slot, dead: false, gap: (p: V3) => { l.copy(p).sub(pos).applyQuaternion(inv.copy(quat).invert()); return Math.hypot(Math.max(Math.abs(l.x) - half.x * 0.62, 0), Math.max(Math.abs(l.y - (big ? 12 : 0)) - half.y * 0.6, 0), Math.max(Math.abs(l.z) - half.z, 0)) - 2; } };
    o.body!.quaternion.copy(quat); this.boats.push(o); this.list.push(o); if (prey) this.face(o, a.copy(prey.w.pos).sub(pos), 1); this.warp(pos, big ? 300 : 70); return o;
  }
  warp(at: V3, size: number) { for (let i = 0; i < 3; i++) this.herd.sparks.fly(Spark.Ring, at, ZERO, 0.8 + i * 0.3, size * 0.1, size * (1.6 - i * 0.3), 1.6, 0.75, 0.3, b.randomDirection()); this.herd.sparks.fly(Spark.Glow, at, ZERO, 0.7, size * 1.6, size * 0.2, 3, 1.6, 0.8); this.c.audio.boom(size * 0.2, smoothstep(9000, 300, at.distanceTo(this.c.here)) * 0.6); }
  /** Ordinary pirates, paid by the day. */
  pirates(n: number, at: V3) { const t = this.c.traffic; if (!t) return; this.raised.push(...t.raise({ faction: PIRATE_SIDE, classes: Array(n).fill('interceptor'), at, from: 'warp', against: 'player', skill: [0, 0] })); }
  private face(o: { quat: THREE.Quaternion }, to: V3, k: number) { if (to.lengthSq() < 1) return; m4.lookAt(ZERO, to, UP); q0.setFromRotationMatrix(m4); o.quat.slerp(q0, k); }
  private fire(o: Foe, from: V3, dmg: number, css: string) { const c = this.c; a.copy(c.here).sub(from); const l = a.length(); if (l > 2300 || l < 30) return; a.addScaledVector(this.herd.going, l / 760).normalize(); a.x += (Math.random() - 0.5) * 0.028; a.y += (Math.random() - 0.5) * 0.028; a.z += (Math.random() - 0.5) * 0.028; c.ord.fire({ by: o.id, side: PIRATE_SIDE, kind: 'cannon', pos: b.copy(from).addScaledVector(a, 16), vel: ZERO, dir: a, damage: dmg, range: 2700, speed: 760, css }); }
  shoot(o: Foe, from: V3, dmg: number) { this.fire(o, from, dmg, '#ff7a3c'); }
  /** The player's ship has gone between these two places this frame: does that cross a cable? */
  crossed(p: V3, q: V3) { return !this.fresh && apart(this.was, this.c.here, p, q) < CUT; }
  update(dt: number) {
    const c = this.c; if (!this.yard.work()) return; this.yard.tick(c.time); if (this.was.distanceTo(c.here) > 900) this.fresh = true; if (this.fresh) this.was.copy(c.here); this.cords.begin(c.time, c.cam); let held: Member | null = null, open = 0;
    for (const o of this.boats) {
      if (o.dead) continue; o.t += dt; const prey = o.prey, big = o.cls === 'barge', w = prey?.w; if (!prey || !w) continue;
      const nose = d0.set(0, big ? 34 : 0, big ? -142 : -26).applyQuaternion(o.quat).add(o.pos), far = o.pos.distanceTo(w.pos), near = smoothstep(6000, 400, o.pos.distanceTo(c.here));
      if (big) {
        // Up behind it, and then the harpoon; and once that holds, it lets itself be pulled and drinks.
        const hold = o.phase === 3 ? 620 : 760; a.copy(o.pos).sub(w.pos); a.y *= 0.5; if (a.lengthSq() < 1) a.set(1, 0, 0); a.normalize().multiplyScalar(hold + w.long * 0.4).add(w.pos).addScaledVector(b.set(0, 1, 0).cross(w.dir), (o.slot - 0.5) * 420); a.sub(o.pos); const l = a.length(); a.multiplyScalar(Math.min(0.35, 240 / Math.max(l, 1))).add(w.vel); o.vel.lerp(a, damp(0.6, dt)); this.face(o, a.copy(w.pos).sub(o.pos), damp(0.7, dt));
        if (o.phase === 0 && far < 1500 && o.t > 3) { o.phase = 1; o.aimT = 2.4; } if (o.phase === 1) { o.aimT -= dt; c.ord.lamp(nose, o.vel, '#ff4020', 9 + 6 * Math.sin(o.aimT * 22), 2); if (o.aimT < 0) { o.phase = 2; o.iron.copy(nose); o.hook.set((Math.random() - 0.5) * 60, 40, 330 + Math.random() * 200); this.voice.harpoon(0.3 + 0.7 * near); c.ord.vent(nose, o.vel, a.copy(w.pos).sub(nose).normalize(), 9); } }
        if (o.phase === 2) { w.place(o.hook, e0); a.copy(e0).sub(o.iron); const l2 = a.length(), step = 1300 * dt; if (l2 < step + 4) { o.phase = 3; o.cable = 0; w.touch(e0); this.voice.moan(prey.hz * 1.5, near, 1); this.herd.splash(e0, w.ups[10]!, 40, 1, w.vel); this.herd.set(prey, 'held'); } else o.iron.addScaledVector(a, step / l2); this.cords.lay(nose, o.iron, c.cam, 0.9, 6, 5); c.ord.lamp(o.iron, ZERO, '#ffd9a0', 5, 1.4); }
        if (o.phase === 3) { w.place(o.hook, e0); o.cable += dt; prey.goal.copy(w.pos).addScaledVector(a.copy(w.pos).sub(o.pos).normalize(), 900); w.mood.drain = Math.min(1, w.mood.drain + dt / 26); this.cords.lay(nose, e0, c.cam, 0.95, 5, 2.2 + 2 * Math.sin(c.time * 2), 1); if (Math.random() < dt * 0.4) this.voice.creak(near); if (this.crossed(nose, e0)) this.cut(o, true); }
        if (o.phase === 4 && (o.aimT -= dt) < 0) { o.phase = 0; o.t = 0; }
        if ((o.gunT -= dt) < 0) { o.gunT = 1.5 + Math.random(); this.fire(o, a.set(o.slot % 2 ? 26 : -26, 24, -66).applyQuaternion(o.quat).add(o.pos).clone(), 8, '#ff8a4c'); }
      } else {
        // Round it, until the net is on it; then away with it on the end of a line.
        const an = o.slot * 2.1 + c.time * 0.5, tow = o.phase === 3; a.set(Math.cos(an), 0.35 * Math.sin(an * 1.3), Math.sin(an)).multiplyScalar(tow ? 330 : 240); if (tow) a.set(Math.cos(o.slot * 2.1), 0.3, Math.sin(o.slot * 2.1)).multiplyScalar(330); a.add(w.pos).sub(o.pos); const l = a.length(), top = tow ? 90 : 520; a.multiplyScalar(Math.min(0.9, top / Math.max(l, 1))).add(w.vel); o.vel.lerp(a, damp(tow ? 1.2 : 1.7, dt)); this.face(o, tow ? a.copy(o.pos).sub(w.pos) : a.copy(o.vel), damp(3, dt));
        if (o.phase === 0 && far < 420 && o.t > 2.5) { o.phase = 3; o.cable = 0; this.voice.net(near); this.voice.cry(1); if (prey.doing !== 'net') { this.herd.set(prey, 'net'); prey.goal.copy(w.pos).add(b.set(400, 200, 300)); this.herd.splash(w.pos, UP, 60, 1, w.vel); } }
        if (tow) { o.cable += dt; held = prey; open = Math.max(open, o.cable); c0.copy(w.at[14]!).sub(o.pos).setLength(w.long * 0.62).negate().add(w.at[14]!); this.cords.lay(nose.copy(o.pos), c0, c.cam, 0.7, 3, 2, 0.4); if (o.cable > 0.5 && this.crossed(o.pos, c0)) this.cut(o, true); } else if (o.phase === 4 && (o.aimT -= dt) < 0) { o.phase = 0; o.t = 0; }
        if ((o.gunT -= dt) < 0) { o.gunT = 2.1 + Math.random() * 1.4; this.fire(o, o.pos, 4, '#ffb066'); }
      }
      o.pos.addScaledVector(o.vel, dt); o.body!.quaternion.copy(o.quat); if (o.hull < o.hullMax * 0.5 && Math.random() < dt * 9) c.ord.puff(a.copy(o.pos).add(b.randomDirection().multiplyScalar(o.radius * 0.5)), o.vel, b.randomDirection().multiplyScalar(6), 0.7, o.radius * 0.08, o.radius * 0.4, 1.6, 0.7);
    }
    if (held) this.net.show(held.w.at[13]!, held.w.long * 0.68, clamp(open / 0.7, 0, 1), c.time); else this.net.hide();
    this.ship.update(dt); this.cords.flush(); this.was.copy(c.here); this.fresh = false;
  }
  private cut(o: Hunter, mine: boolean) { if (o.phase !== 3) { o.phase = 4; o.aimT = 9; return; } o.phase = 4; o.aimT = o.cls === 'barge' ? 15 : 7; o.t = 0; const m = o.prey!; this.snap(m.w.place(o.hook, a), mine); if (!this.boats.some((q) => q !== o && !q.dead && q.phase === 3 && q.prey === m)) { this.herd.set(m, o.cls === 'barge' ? 'road' : 'follow'); m.mood = 1; m.w.sing(); this.onCut(m); } }
  /** A cable has gone. */
  snap(at: V3, mine: boolean) { const c = this.c; this.voice.twang(mine ? 1 : 0.5); if (mine) { c.shake(0.35); c.audio.whoosh(1); } for (let i = 0; i < 46; i++) this.herd.sparks.fly(Spark.Glow, b.copy(mine ? c.here : at), c0.randomDirection().multiplyScalar(40 + 190 * Math.random()).addScaledVector(this.herd.going, mine ? 0.8 : 0), 0.6 + Math.random(), 3.4, 1, i % 3 ? 1 : 0.2, i % 3 ? 0.65 : 1, i % 3 ? 0.25 : 0.9, undefined, 1.3); }
  struck(id: string, dmg: number, at: V3, shot: Shot, mine: boolean) { void at; void shot; const o = this.boats.find((q) => q.id === id); if (!o) { this.ship.struck(id, dmg); return; } if (!mine || o.dead) return; o.hull -= dmg; if (o.hull <= 0) this.kill(o, 'player'); }
  kill(o: Hunter, by: 'player' | 'whale') {
    if (o.dead) return; if (o.phase === 3) this.cut(o, false); o.dead = true; o.hull = 0; const c = this.c, big = o.cls === 'barge'; c.ord.explode(o.pos, o.vel, big ? 95 : 17); if (big) { for (let i = 0; i < 5; i++) c.ord.later(0.12 + i * 0.16, a.copy(o.pos).add(b.set((Math.random() - 0.5) * 60, 10, -100 + i * 50).applyQuaternion(o.quat)), o.vel, (p, v) => c.ord.blast(p, v, 34, 0.7)); this.spill(o.pos, o.vel, 60, o.prey); }
    o.body?.removeFromParent(); o.body = null; const i = this.list.indexOf(o); if (i >= 0) this.list.splice(i, 1); this.onKill(o.cls, by);
  }
  /** What was in the jars gets out, and goes home. */
  spill(at: V3, vel: V3, n: number, to: Member | null) { for (let i = 0; i < n; i++) { const m = to && Math.random() < 0.6 ? to : this.herd.all[Math.floor(Math.random() * 6)]!; this.herd.sparks.fly(Spark.Glow, a.copy(at).add(b.randomDirection().multiplyScalar(60)), c0.randomDirection().multiplyScalar(60 + 160 * Math.random()).add(vel), 3 + 3.5 * Math.random(), 13, 5, 0.25, 1, 0.9, undefined, 0.8, m.w.at[6 + (i % 14)]!); } }
  /** The barge nearest to where the ship is pointing. */
  aimed(): Hunter | null { let best: Hunter | null = null, bd = -2; a.set(0, 0, -1).applyQuaternion(this.c.flight.quat); for (const o of this.boats) { if (o.dead || o.cls !== 'barge') continue; b.copy(o.pos).sub(this.c.here); const l = b.length(); if (l > 9000) continue; const k = b.dot(a) / Math.max(l, 1) - l / 20000; if (k > bd) { bd = k; best = o; } } return best; }
  gap(p: V3) { let g = 1e9; for (const o of this.boats) if (!o.dead) { const f = p.distanceTo(o.pos) - o.radius * 1.3; g = Math.min(g, f > 200 ? f : o.gap!(p)); } return Math.min(g, this.ship.gap(p)); }
  get busy() { return this.boats.some((o) => !o.dead); }
  clear() { for (const o of this.boats) { o.body?.removeFromParent(); o.dead = true; } this.boats.length = 0; this.list.length = 0; this.net.hide(); for (const r of this.raised) this.c.traffic?.remove(r.id); this.raised.length = 0; }
  dispose() { this.clear(); this.ship.dispose(); this.yard.dispose(); this.cords.dispose(); this.net.dispose(); }
}

interface Part extends Foe { l: V3; what: 'winch' | 'gun'; mesh: THREE.Mesh; line: number; back: number; hook: V3; gunT: number }
/** The Candlemaker: two kilometres of factory. It makes lamps, and it does not make the light. */
export class Factory {
  readonly pos = V(); readonly quat = new THREE.Quaternion(); private body: Floating[] = []; readonly parts: Part[] = []; here = false; private bits: THREE.Mesh[] = []; /** Seconds since it was broken, or -1. */ broken = -1; private vel = V(); /** Seconds it has been here. */ age = 0; private off = [V(), V()]; private spin = [V(), V()]; private boom = 0; private stop = false;
  constructor(private c: WildCtx, private herd: Herd, private voice: Voice, private hunt: Hunt) {}
  come(at: V3, to: V3) {
    const Y = this.hunt.yard; this.here = true; this.age = 0; this.pos.copy(at); m4.lookAt(at, to, UP); this.quat.setFromRotationMatrix(m4); this.hunt.warp(at, 2600); this.body = [Y.put('bow', this.pos), Y.put('stern', this.pos)]; for (const o of this.body) o.quaternion.copy(this.quat);
    const mk = (l: readonly number[], what: 'winch' | 'gun', i: number) => { const w = what === 'winch', mesh = Y.mesh(w ? 'winch' : 'turret'); mesh.position.set(l[0]!, l[1]!, l[2]!); mesh.frustumCulled = false; const front = l[2]! < 0; this.body[front ? 0 : 1]!.add(mesh); this.bits.push(mesh); const h = w ? 420 : 210, q: Part = { id: `wild:ship-${what}${i}`, name: w ? 'Winch' : 'Gun', kind: 'The Candlemaker', cls: 'station', pos: V(), vel: this.vel, radius: w ? 62 : 44, side: PIRATE_SIDE, hull: h, hullMax: h, shield: 0, shieldMax: 0, hostile: true, l: V(l[0], l[1], l[2]), what, mesh, line: 0, back: 2 + i * 0.7, hook: V((i % 2 ? 1 : -1) * 55, 60, 260 + i * 130), gunT: 2 + i * 0.4 }; this.parts.push(q); this.hunt.list.push(q); };
    WINCH.forEach((l, i) => mk(l, 'winch', i)); GUNS.forEach((l, i) => mk(l, 'gun', i)); this.place();
  }
  private place() { for (const p of this.parts) p.pos.copy(p.l).applyQuaternion(this.quat).add(this.pos); }
  get lines() { let n = 0; for (const p of this.parts) if (p.what === 'winch' && p.line > 0) n++; return n; }
  get winches() { let n = 0; for (const p of this.parts) if (p.what === 'winch' && p.hull > 0) n++; return n; }
  /** Nobody is on the end of anything any more. */ quit() { this.stop = true; }
  update(dt: number) {
    if (!this.here) return; const c = this.c, w = this.herd.old.w; this.age += dt;
    if (this.broken < 0) {
      // It keeps its bows toward her, and winds.
      a.copy(w.at[10]!).sub(this.pos); const far = a.length(); m4.lookAt(ZERO, a, UP); q0.setFromRotationMatrix(m4); this.quat.slerp(q0, damp(0.12, dt)); this.vel.copy(a).multiplyScalar((this.stop ? 0 : clamp((far - 1750) * 0.02, -20, 60)) / Math.max(far, 1)); this.pos.addScaledVector(this.vel, dt); for (const o of this.body) o.quaternion.copy(this.quat); this.place();
      for (const p of this.parts) {
        if (p.hull <= 0) continue;
        if (p.what === 'winch') { d0.copy(p.pos).addScaledVector(b.set(0, 12, -34).applyQuaternion(this.quat), 1); if (p.line <= 0) { if (!this.stop && (p.back -= dt) < 0 && far < 4200) { p.line = 0.01; this.voice.harpoon(smoothstep(5000, 300, p.pos.distanceTo(c.here))); } } else { const was = p.line; p.line = Math.min(1, p.line + dt / 1.6); w.place(p.hook, e0); if (was < 1) { e0.lerpVectors(d0, e0, p.line); if (p.line >= 1) { w.touch(e0); this.herd.splash(e0, w.ups[10]!, 70, 1, w.vel); this.voice.deep(0.5); c.shake(0.3); if (this.herd.old.doing !== 'held') this.herd.set(this.herd.old, 'held'); } } this.hunt.cords.lay(d0, e0, c.cam, 2, 14, p.line < 1 ? 12 : 4, p.line); p.mesh.rotation.x -= dt * 2; if (p.line >= 1 && this.hunt.crossed(d0, e0)) this.loose(p, true, e0); } }
        else { const off = this.age < 4 || this.stop; if (!off && (p.gunT -= dt) < 0) { p.gunT = 1.7 + Math.random() * 0.9; this.hunt.shoot(p, p.pos.clone(), 8); } a.copy(c.here).sub(p.pos).applyQuaternion(q0.copy(this.quat).invert()); p.mesh.rotation.y = Math.atan2(-a.x, -a.z); }
      }
      if (this.lines > 0) { w.mood.drain = Math.min(0.9, w.mood.drain + dt / 40); this.herd.old.goal.copy(w.pos).addScaledVector(a.copy(w.pos).sub(this.pos).normalize(), 1200); if (Math.random() < dt * 0.5) this.voice.creak(smoothstep(5000, 300, this.herd.near)); }
    } else {
      // In two, each half going its own way, burning from the middle.
      this.broken += dt; const t = this.broken; this.body.forEach((o, i) => { const s = i ? 1 : -1; if (!this.off[i]) return; const drift = 26 * t + 3.2 * t * t; q0.setFromAxisAngle(a.set(1, 0, 0), s * -0.022 * t - s * 0.0016 * t * t); o.quaternion.copy(this.quat).multiply(q0).multiply(q0.setFromAxisAngle(a.set(0, 0, 1), s * 0.012 * t)); this.off[i]!.set(0, -7 * t, s * drift).applyQuaternion(this.quat); o.children.forEach((k) => { if (!k.userData.home) k.userData.home = k.position.clone(); }); o.position.set(0, 0, 0); for (const k of o.children) k.position.copy(k.userData.home as V3).add(b.copy(this.off[i]!).applyQuaternion(q0.copy(o.quaternion).invert())); });
      if ((this.boom -= dt) < 0 && t < 15) { this.boom = t < 4 ? 0.16 : 0.5; const i = Math.random() < 0.5 ? 0 : 1, s = i ? 1 : -1; a.set((Math.random() - 0.5) * 420, (Math.random() - 0.5) * 300, s * (30 + Math.random() * Math.min(1, t / 9) * 800)).applyQuaternion(this.body[i]!.quaternion).add(this.pos).add(this.off[i]!); c.ord.blast(a, ZERO, 26 + 60 * Math.random(), 0.6); }
      if (t > 15 && this.body.length) { for (const i of [0, 1]) { a.set(0, 0, i ? 420 : -420).applyQuaternion(this.body[i]!.quaternion).add(this.pos).add(this.off[i]!); c.ord.reactor(a, ZERO, 330); } this.here = false; for (const o of this.body) o.removeFromParent(); this.body = []; }
    }
    void this.spin;
  }
  loose(p: Part, mine: boolean, at: V3) { p.line = 0; p.back = 15; this.hunt.snap(at, mine); if (this.lines === 0) this.hunt.onCut(this.herd.old); }
  struck(id: string, dmg: number) { const p = this.parts.find((q) => q.id === id); if (!p || p.hull <= 0) return; p.hull -= dmg; if (p.hull > 0) return; p.hull = 0; const c = this.c; c.ord.explode(p.pos, ZERO, p.what === 'winch' ? 60 : 38); c.shake(0.3); p.mesh.visible = false; const i = this.hunt.list.indexOf(p); if (i >= 0) this.hunt.list.splice(i, 1); if (p.line > 0) this.loose(p, false, this.herd.old.w.place(p.hook, e0)); this.hunt.onKill(p.what, 'player'); }
  /** She comes up through the middle of it. */
  split() { this.broken = 0; const c = this.c; for (const p of this.parts) { p.hull = 0; const i = this.hunt.list.indexOf(p); if (i >= 0) this.hunt.list.splice(i, 1); } c.ord.reactor(this.pos, ZERO, 210); for (let i = 0; i < 14; i++) c.ord.later(i * 0.07, a.copy(this.pos).add(b.set((Math.random() - 0.5) * 460, (Math.random() - 0.5) * 340, (Math.random() - 0.5) * 160).applyQuaternion(this.quat)), ZERO, (p, v) => c.ord.blast(p, v, 50 + 50 * Math.random(), 0.7)); c.shake(1.4); c.audio.boom(400, 1); }
  gap(p: V3) { if (!this.here || this.broken >= 0) return 1e9; const f = p.distanceTo(this.pos) - 1150; if (f > 300) return f; a.copy(p).sub(this.pos).applyQuaternion(q0.copy(this.quat).invert()); const box = (x: number, y: number, z: number, sx: number, sy: number, sz: number) => { const dx = Math.abs(a.x - x) - sx, dy = Math.abs(a.y - y) - sy, dz = Math.abs(a.z - z) - sz; return Math.hypot(Math.max(dx, 0), Math.max(dy, 0), Math.max(dz, 0)) + Math.min(Math.max(dx, dy, dz), 0); }; return Math.min(box(0, 0, -300, 205, 140, 610), box(0, 0, 450, 205, 145, 500), box(0, 240, 500, 105, 100, 150), box(0, 250, 740, 105, 100, 100)); }
  dispose() { for (const o of this.body) o.removeFromParent(); this.body = []; this.here = false; void FACTORY; }
}

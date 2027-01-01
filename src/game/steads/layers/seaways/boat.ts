import * as THREE from 'three';
import { clamp, damp, lerp, saturate } from '../../../../core/math';
import type { AndroidPose } from '../../../../render/android';
import { Puff } from '../../../../render/crashfx';
import { tangents } from '../../../../render/life-mesh';
import type { Gauges } from '../../../../ui/hud';
import { Quay, windAt, type ShipKind } from '../../../../universe/seaways';
import { going, pointOf, still } from '../../../../universe/seaways-sail';
import { OWN, SPEC, type Own } from '../../../../universe/seaways-ships';
import type { Act, Ctx, Sight } from '../../../field';
import { lookQuat } from '../../../flight';
import type { Footing } from '../../../footing';
import type { Mount, Reins } from '../../../ride';
import { worldKey } from '../../regard';
import { V, Vessel } from './fleet';
import { sky } from '../../../shelter';
import type { SeaLife } from './sealife';

type V3 = THREE.Vector3;
const a = V(), b = V(), d = V(), c0 = V(), q = new THREE.Quaternion();
const far = (m: number) => `${m < 100 ? Math.round(m) : m < 1000 ? Math.round(m / 10) * 10 : (m / 1000).toFixed(1)} ${m < 1000 ? 'm' : 'km'}`;

/**
 * The boat the player has, owned or hired. It lies where it was left, comes when it is called from anywhere near deep water on any world,
 * and carries on alongside whoever fell off it. Everything that makes sailing work is in universe/seaways-sail.ts.
 */
export class OwnBoat implements Mount {
  readonly id = 'boat'; v: Vessel | null = null; on = false; readonly g = still(); private dir = V(0, 0, 1); private head = V(1, 0, 0); private yaw = 0; private pitch = 0.16; private idle = 9; private inside = false; private near = { t: 0, at: null as V3 | null }; private coming = false; private slap = 0; private knocked = 0; private gust = 0; private aground = 0; private off_ = 1.5; private blow = 8; private wind = V(1, 0, 0); /** Net over the side: what is in it, 0 to 1 and on to split. */ net: number | null = null; private moan = 4; private out = false;
  constructor(private s: SeaLife) {}
  get c(): Ctx { return this.s.c; } get kind(): ShipKind | null { const g = this.s.bag; if (g.hire && g.hire[1] < this.c.time) { g.hire = null; this.c.keep(); } return g.hire?.[0] ?? g.boat ?? null; }
  get o(): Own { return OWN.find((o) => o.kind === (this.v?.kind ?? this.kind)) ?? OWN[0]!; }
  get name() { return this.v?.name ?? 'Boat'; } get pos() { return this.v!.pos; } get speed() { return Math.abs(this.g.v); } readonly parting = 'Leave the tiller'; readonly armed = false;
  /** Deep enough for her, and not under a pier. */
  private deep(p: V3, n = 1.5) { return this.s.body.heightAt(a.copy(p).normalize()) < -n; }
  /** Somewhere within reach of the feet where a boat could come. */
  private mooring(feet: V3): V3 | null {
    const N = this.near; if (N.t > this.c.time) return N.at; N.t = this.c.time + 0.7; N.at = null; const R = this.s.R; if (feet.length() - R > 14) return null; const [e, f] = tangents(b.copy(feet).normalize().clone());
    for (const r of [0, 7, 14, 24]) for (let k = 0; k < (r ? 10 : 1); k++) { const p = d.copy(feet).addScaledVector(e, Math.cos(k * 0.628) * r).addScaledVector(f, Math.sin(k * 0.628) * r).setLength(R); if (!this.deep(p, 1.6) || (this.c.walker?.on.floor(b.copy(p).setLength(R + 3)) ?? -9) > -0.5) continue; let room = true; for (let j = 0; j < 6 && room; j++) room = this.deep(b.copy(p).addScaledVector(e, Math.cos(j * 1.05) * 6).addScaledVector(f, Math.sin(j * 1.05) * 6)); if (room) return (N.at = p.clone()); } return null;
  }
  /** Puts her on the water. */
  launch(dir: V3, head: V3, kind = this.kind) {
    if (!kind) return; if (this.v && this.v.kind !== kind) { this.s.fleet.remove(this.v); this.v = null; } if (!this.v) { const g = this.s.bag; this.v = this.s.fleet.add(new Vessel('own', kind, g.seed || 77, g.hire ? 'Hired boat' : g.name || 'Your boat', this.s.body)); this.v.hand = true; this.v.sail = 0; }
    this.dir.copy(dir).normalize(); this.head.copy(head).addScaledVector(this.dir, -head.dot(this.dir)).normalize(); this.g.v = 0; this.g.sail = 0; this.pose(0); this.moor();
  }
  private moor() { const g = this.s.bag, p = this.dir; g.at = [worldKey(this.c, this.s.body), +p.x.toFixed(8), +p.y.toFixed(8), +p.z.toFixed(8)]; this.c.keep(); }
  private call(at: V3) {
    const up = b.copy(at).normalize().clone(), R = this.s.R, [e, f] = tangents(up); let best: V3 | null = null, w = -1; for (let k = 0; k < 12; k++) { const p = V().copy(at).addScaledVector(e, Math.cos(k * 0.5236) * 55).addScaledVector(f, Math.sin(k * 0.5236) * 55).setLength(R); let ok = 0; for (let j = 1; j <= 5; j++) if (this.deep(d.copy(at).lerp(p, j / 5), 1.2)) ok++; if (ok > w) { w = ok; best = p; } }
    const from = w >= 5 ? best! : at, to = V().copy(at).sub(from); this.launch(V().copy(from).normalize(), to.lengthSq() > 4 ? to : e); this.coming = w >= 5; this.to = at.clone(); this.c.audio.horn(0.4, 0.4, false); this.c.say(`${this.name} is coming`, 'Press E beside it to take the tiller.');
  }
  private to = V();
  update(dt: number) {
    const s = this.s, c = this.c, g = s.bag, kind = this.kind; if (this.v && !kind) { if (this.on) c.dismount(); s.fleet.remove(this.v); this.v = null; c.say('The hired boat has gone back', 'The hire is up. The harbour has others.'); }
    if (!kind) return;
    // Found where it was left.
    if (!this.v && g.at && g.at[0] === worldKey(c, s.body)) { const p = b.set(g.at[1], g.at[2], g.at[3]); if (p.clone().multiplyScalar(s.R).distanceTo(c.near) < 2500) this.launch(p.clone(), tangents(p.clone())[0]); }
    if (!this.v) return; if (!this.on && this.v.pos.distanceTo(c.near) > 4200) { s.fleet.remove(this.v); this.v = null; return; }
    if (!this.on) {
      let h = 0, go = 0; if (this.coming) { d.copy(this.to).sub(this.v.pos); const l = d.length(), side = b.copy(this.head).cross(this.dir).dot(d) / Math.max(1, l); h = clamp(side * 3, -1, 1); go = l > 9 && d.dot(this.head) > 0 ? 1 : 0; if (!go) this.coming = false; }
      this.sail(dt, h, 0, this.coming, false, c.walker?.on ?? null); if (!this.coming) { this.g.sail = Math.max(0, this.g.sail - dt * 0.5); if (this.g.v < 0) this.g.v *= 0.9; }
    }
  }
  /** One moment of her going, whoever has her. */
  private sail(dt: number, helm: number, haul: number, engine: boolean, out: boolean, F: Footing | null) {
    const s = this.s, v = this.v!, R = s.R, f = v.f, o = this.o, up = this.dir; this.blow = windAt(a.copy(up).multiplyScalar(R), this.c.time, s.fleet.windSeed, this.wind); const gust = 0.9 + 0.38 * Math.max(0, Math.sin(this.c.time * 0.31 + 2) * Math.sin(this.c.time * 0.113)) + s.squall * 0.5 + sky.blow * 0.05; this.blow *= gust; if (gust > 1.16 && this.gust <= 0 && this.on) { this.gust = 7; this.c.audio.whoosh(0.7); } this.gust -= dt;
    const side = a.copy(this.head).cross(up).normalize().clone(), off = Math.PI - Math.abs(Math.atan2(this.wind.dot(side), this.wind.dot(this.head))); this.off_ = off; const g = this.g, net = this.net !== null ? 0.42 : 1, turned = going(g, { ...o, best: o.best * net, motor: o.motor * (this.net !== null ? 0.7 : 1) }, { helm, haul, engine, out }, off, this.blow, dt);
    this.head.applyAxisAngle(up, -turned); const was = V().copy(up); up.multiplyScalar(R).addScaledVector(this.head, g.v * dt).addScaledVector(this.wind, g.sail * 0.25 * Math.sin(off) * dt).normalize();
    // Anything in the way: the ground first, then whatever stands or floats in the water.
    const hit = (x: number, z: number) => { const p = d.copy(up).multiplyScalar(R).addScaledVector(side, x).addScaledVector(this.head, -z); if (s.body.heightAt(a.copy(p).normalize()) > -Math.min(f.D, 0.6)) return 1; if (F) { b.copy(p).setLength(R + 0.9); this.self = true; const t = F.blocked(b) || F.floor(b.setLength(R + 2.6)) > 0.35; this.self = false; if (t) return 2; } for (const w of s.fleet.ships.values()) { if (w === v || w.sinking > 2 || p.distanceToSquared(w.pos) > w.radius ** 2) continue; const l = w.to(p, b); if (Math.abs(l.z) < w.f.L * 0.5 && Math.abs(l.x) < w.f.B * 0.47 * (1 - Math.max(0, (Math.abs(l.z) / (w.f.L * 0.5)) ** 4))) return 3; } return 0; };
    this.touch = 0; let bad = 0; const L = f.L * 0.46, B = f.B * 0.45; for (const [x, z] of [[0, -L], [B, -L * 0.3], [-B, -L * 0.3], [B, L * 0.6], [-B, L * 0.6], [0, L]] as const) { bad = hit(x, z); if (bad) { this.touch = bad; const fast = Math.abs(g.v); up.copy(was); if (bad === 1) { // The ground gives way towards the deep, wherever that is, and never up the beach.
      const hd = this.head, H = (f1: number, s1: number) => s.body.heightAt(a.copy(was).multiplyScalar(R).addScaledVector(hd, f1).addScaledVector(side, s1).normalize()), gf = H(6, 0) - H(-6, 0), gs = H(0, 6) - H(0, -6), gl = Math.hypot(gf, gs) || 1; up.multiplyScalar(R).addScaledVector(hd, (-gf / gl) * dt * 2).addScaledVector(side, (-gs / gl) * dt * 2).normalize(); } else { const push = (z < 0 ? -1 : 1) * 0.6; up.multiplyScalar(R).addScaledVector(this.head, push * dt * 2.5).addScaledVector(side, x ? -Math.sign(x) * dt * 2.2 : 0).normalize(); } if (fast > 1.4 && this.knocked <= 0) { this.knocked = 1.2; this.c.audio.rap('wood', saturate(fast / 9) * (this.on ? 1 : 0.3), 3); if (this.on) { this.c.audio.groan(0.4); this.c.shake(saturate(fast / 14)); } } g.v *= z < 0 && g.v > 0 ? -0.18 : 0.6; break; } }
    if (bad === 1 && this.on) { if ((this.aground += dt) > 2.5) { this.aground = -12; this.c.say('Too shallow here', 'Hold S to back off.'); } } else if (this.aground > 0) this.aground = 0; this.knocked -= dt;
    this.pose(dt);
  }
  /** Not solid to herself. */ self = false; /** What she is up against: 1 the ground, 2 something built, 3 a ship. */ touch = 0;
  private pose(dt: number) {
    const v = this.v!, g = this.g; v.speed = g.v; v.sail = g.sail; v.lean = 0; const side = a.copy(this.head).cross(this.dir).normalize(), lee = Math.sign(this.wind.dot(side) || 1), A = Math.PI - this.off_, run = 1 - saturate((A - 0.3) / 2.1), k = dt ? damp(2.4, dt) : 1, u = v.u, full = lee * g.sail * saturate(this.blow / 8) * lerp(0.2, 1, saturate((this.off_ - 0.45) / 0.4));
    u.uBoom.value += (lee * lerp(0.14, 1.35, run) * (g.sail > 0.03 ? 1 : 0) + (g.sail <= 0.03 && this.s.angling.on && this.s.angling.ship === v ? -Math.sign(v.f.rail1[0]) * 1.1 : 0) - u.uBoom.value) * k; u.uFill.value += (full - u.uFill.value) * k; u.uLuff.value = g.sail * saturate((0.75 - this.off_) / 0.35); v.lean = lee * (g.lean - 0.02) - Math.sin(this.off_) * g.sail * 0; const heel = v.f.heel; (v.f as { heel: number }).heel = 0; v.place(this.dir, this.head, dt, this.s.fleet.wave, this.wind, this.blow); (v.f as { heel: number }).heel = heel;
  }

  // ---- With somebody at the tiller
  taken(by: boolean) { this.on = by; this.coming = false; const w = this.c.walker; if (by) { this.yaw = 0; this.idle = 9; this.c.audio.rap('wood', 0.5, 1); this.s.told('tiller'); } else { this.net = null; this.moor(); if (w) w.pose.sit = 0; this.c.audio.screw(0); } }
  drive(dt: number, k: Reins, on: Footing, c: Ctx) {
    if (!this.v) return; if (Math.abs(k.yaw) + Math.abs(k.pitch) > 1e-4) this.idle = 0; else this.idle += dt; this.yaw -= k.yaw; this.pitch = clamp(this.pitch - k.pitch, -0.35, 1.2); if (this.idle > 2.5 && this.speed > 2) this.yaw += -this.yaw * damp(1.2, dt); this.yaw = ((this.yaw + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;
    this.out = k.lift > 0; this.sail(dt, -k.turn, k.go, k.rush, this.out, on); const g = this.g, v = this.v; c.audio.screw(g.motor > 0.05 ? g.motor * 0.5 : 0);
    // The sea against her, and her own complaints.
    if ((this.slap -= dt * (0.4 + this.speed * 0.3)) < 0 && this.speed > 2) { this.slap = 1.2 + Math.random(); c.audio.splash(saturate(this.speed / 20) * 0.5); if (this.speed > 6) { const P = this.s.fleet, n = Math.round(this.speed * 0.8); P.patch(v.from((Math.random() - 0.5) * 0.6, 0.35, -v.f.L * 0.47, a), b); P.way(this.head, d); P.puffs.burst(Puff.Water, n, b.x, b.y, b.z, d.x * this.speed * 0.6, 1.5 + this.speed * 0.13, d.z * this.speed * 0.6, 1.6, 1.8, 0.9); } } if ((this.moan -= dt) < 0) { this.moan = 3 + Math.random() * 6; if (g.sail > 0.2) c.audio.beast('creak', 0.35 + g.lean * 0.5, 2.4); }
    if (g.over > 2.6) { g.over = 0; g.sail = 0.25; c.say('Laid over too far', 'The sheet was let go. Hold Space to lean out, or take in some sail with S.'); c.audio.groan(0.8); c.audio.whoosh(1); c.shake(0.4); }
    this.s.angling.nets(dt, k.input.pressed('KeyC')); if (k.input.pressed('KeyX')) this.hands();
  }
  /** What X is for just now. */
  private task(): { word: string; go(): void } | null { const s = this.s, t = s.sport.task(this.v!.pos, this.speed); if (t) return t; return this.speed < 3.2 && this.net === null ? { word: 'Fish', go: () => { this.c.dismount(); s.angling.start(this.v!); } } : null; }
  private hands() { const t = this.task(); if (t) t.go(); else this.c.say('Too fast to fish', 'Take in the sail with S first.'); }
  view(out = this.inside) { this.inside = !out; return out; }
  fov() { return 66 + 10 * saturate((this.speed - 6) / 13); }
  camera(pos: V3, quat: THREE.Quaternion, on: Footing, _dt: number) {
    const v = this.v!, up = V().copy(this.dir), f = V().copy(this.head).applyAxisAngle(up, this.yaw), r = V().copy(f).cross(up).normalize(), look = V().copy(f).applyAxisAngle(r, -this.pitch); let eye: V3;
    if (this.inside) { eye = v.deck(0, v.f.helm[1], V()).addScaledVector(v.up, 1.25); look.copy(f).applyAxisAngle(r, -this.pitch + 0.12); lookQuat(look, a.copy(up).lerp(b.set(0, 1, 0).applyQuaternion(v.quat), 0.5).normalize(), quat); }
    else { const L = v.f.L, mid = V().copy(v.pos).addScaledVector(up, 1.1 + L * 0.1); eye = V(); const under = (p: V3) => { const h = p.length() - this.s.R, top = on.floor(c0.copy(p).addScaledVector(up, 2.2)); return top > 0.8 && top > h - 0.9; }; const hid = (p: V3) => { this.self = true; let out = false; for (let i = 2; i <= 12 && !out; i++) out = on.blocked(a.copy(mid).lerp(p, i / 12)) || under(a); this.self = false; return out; }; let d1 = 4.2 + L * 0.92; for (; d1 > 3; d1 -= 1.2) { eye.copy(mid).addScaledVector(look, -d1); if (!hid(eye)) break; }
      // Between a pier and a hard place: from above, so that she is never lost under somebody's planks.
      if (d1 <= 3) for (const k of [0.35, 0.7, 1.1, 1.5]) { eye.copy(mid).addScaledVector(V().copy(up).multiplyScalar(k).addScaledVector(f, -1).normalize(), 5 + L * 0.8); if (!hid(eye)) break; }
      if (eye.length() < this.s.R + 0.9) eye.setLength(this.s.R + 0.9); lookQuat(a.copy(mid).addScaledVector(f, 3).sub(eye), up, quat); }
    pos.copy(eye).applyQuaternion(on.quat).add(on.pos); quat.premultiply(on.quat);
  }
  seat(pos: V3, quat: THREE.Quaternion, pose: AndroidPose, on: Footing) {
    const v = this.v!, side = Math.sign(-v.u.uBoom.value || 1), x = side * (this.out ? v.f.B * 0.43 : v.f.B * 0.27), z = v.f.helm[1] - 0.25; v.deck(0, z, pos); v.from(x, 0, 0, a).sub(v.pos); pos.add(a).addScaledVector(v.up, this.out ? 0.45 : 0.14); lookQuat(a.copy(this.head).applyAxisAngle(this.dir, -side * 0.5 * (this.out ? -1 : 1)), b.set(0, 1, 0).applyQuaternion(v.quat), q); pos.applyQuaternion(on.quat).add(on.pos); quat.copy(on.quat).multiply(q); pose.sit = 1; pose.speed = 0; pose.grounded = true; pose.swim = false; pose.armed = false; pose.lookYaw = clamp(this.yaw, -0.9, 0.9); pose.lookPitch = 0; return !this.inside;
  }
  off(on: Footing) {
    const v = this.v!, up = this.dir, R = this.s.R; if (this.speed < 2.5) for (const r of [v.f.B * 0.5 + 1.2, v.f.B * 0.5 + 2.6, v.f.B * 0.5 + 4.2]) for (const [x, z] of [[1, 0], [-1, 0], [0.7, -0.7], [-0.7, -0.7], [0, -1], [0.7, 0.7], [-0.7, 0.7]] as const) { const p = V().copy(v.pos).addScaledVector(a.copy(this.head).cross(up), x * r).addScaledVector(this.head, -z * (r + v.f.L * 0.3)); b.copy(p).setLength(R + 3.2); this.self = true; const h = Math.max(on.floor(b), this.s.body.heightAt(a.copy(p).normalize())); this.self = false; if (h > -0.3 && h < 3) return p.setLength(R + h + 0.05); }
    return v.deck(v.f.gate[0] * 0.5, v.f.gate[1], V()).addScaledVector(up, 0.05);
  }
  gauges(): Gauges { const k = this.c.armed.kit, g = this.g; return { shield: k.shield / Math.max(1, k.plates), hull: k.hull / 100, energy: this.net !== null ? Math.min(1, this.net) : g.sail, missiles: null, power: this.net !== null ? 'Net' : 'Sail', hot: g.lean > 0.46 || (this.net ?? 0) > 0.85, note: `${pointOf(this.off_)}, ${Math.round(this.blow)} m/s${g.lean > 0.46 ? '. Lean out' : ''}` }; }
  prompts(): [string, string][] { const t = this.task(), g = this.g; return [['W S', 'Sail up, sail down'], ['A D', 'Steer'], ['Shift', 'Engine'], ...(g.lean > 0.3 ? [['Space', 'Lean out'] as [string, string]] : []), ...(t ? [['X', t.word] as [string, string]] : []), ...(this.o.kind !== 'proa' && this.speed < 9 ? [['C', this.net !== null ? 'Haul the net in' : 'Put the net out'] as [string, string]] : [])]; }

  // ---- From the shore, and from her own deck
  acts(feet: V3): Act[] {
    const c = this.c, kind = this.kind, v = this.v, out: Act[] = []; if (this.on || !kind || c.room) return out;
    if (v) { const l = v.pos.distanceTo(feet); if (l < v.f.L * 0.6 + 7) { const aboard = this.s.fleet.on === v, take = () => { if (!c.ride(this)) c.say('You cannot take the tiller right now', 'Put away what you are doing first.'); }; if (aboard) { const h = v.deck(v.f.helm[0], v.f.helm[1], V()), r = v.deck(v.f.rail1[0], v.f.rail1[1], V()), n = v.deck(v.f.bunk[0], v.f.bunk[1], V()); out.push({ key: 'helm', pos: h, reach: 2, label: 'Take the tiller', do: take }, { key: 'fish', pos: r, reach: 1.7, label: 'Fish', do: () => this.s.angling.start(v) }, { key: 'course', pos: n, reach: 1.5, label: kind === 'cutter' ? 'Set a course, and turn in' : 'Set a course', do: () => this.course() }); } else out.push({ key: 'own', pos: v.from(0, 0.5, v.f.gate[1]), reach: v.f.L * 0.5 + 5.5, label: `Take the tiller of ${this.name === 'Your boat' ? 'your boat' : this.name === 'Hired boat' ? 'the hired boat' : this.name}`, do: take }); return out; } }
    if (!this.s.fleet.on && (!v || v.pos.distanceTo(feet) > 60) && !c.riding) { const at = this.mooring(feet); if (at) out.push({ key: 'call', pos: c.walker?.swimming ? feet.clone() : V().copy(feet).lerp(at, Math.min(1, 1.6 / Math.max(1, at.distanceTo(feet)))), reach: 2.6, label: 'Call your boat', do: () => this.call(at) }); }
    return out;
  }
  sights(feet: V3): Sight[] { const v = this.v; if (!v || this.on || this.s.fleet.on === v) return []; const m = v.pos.distanceTo(feet); return m > 9 && m < 1500 ? [{ key: 'boat', pos: v.from(0, v.f.F + 1.6, 0), label: this.name, sub: far(m), edge: m < 300 }] : []; }
  /** The passage by chart: to any port that is known, and the hours go by. */
  course() {
    const c = this.c, s = this.s, W = s.seas, v = this.v; if (!W || !v) return; const here = b.copy(v.pos).normalize().clone(), list = W.ports.map((p, i) => ({ p, i, d: p.quay.up.distanceTo(here) * s.R })).filter((x) => x.p.open && x.d > 900).sort((x, y) => x.d - y.d).slice(0, 6), bye = { label: 'Roll the chart up', pick: () => c.talk.close() };
    c.talk.open({ name: 'The chart', title: v.name, line: list.length ? 'Somebody has marked the harbours in pencil, and the rocks in ink.' : 'There is no other harbour on this chart.', options: [...list.map((x) => ({ label: x.p.s.name, note: `${far(x.d)}, about ${Math.max(1, Math.round(x.d / (this.o.best * 0.75) / 360) / 10)} h`, pick: () => { c.talk.close(); this.arrive(x.p.quay, x.d); c.announce(x.p.s.name, 'Landfall'); } })), bye] });
  }
  /** Off the piers of a port, with the time it took gone by. */
  arrive(k: Quay, m: number) { const c = this.c, w = c.walker; if (!this.v || !w) return; const t = Math.min(6 * 3600, m / (this.o.best * 0.75)); c.rest(t); this.launch(k.at(40, 420), k.face(Math.PI), this.v.kind); this.v!.deck(this.v!.f.helm[0], this.v!.f.helm[1], w.pos); w.vel.set(0, 0, 0); this.s.fleet.on = this.v; c.ride(this); this.g.sail = 0.6; this.g.v = 4; c.audio.horn(0.3, 0.3, true); this.s.came(k.stead as never); }
  /** For whoever sells boats. */
  get(kind: ShipKind, how: 'hire' | 'buy', at: V3 | null, head: V3 | null) { const g = this.s.bag, c = this.c; if (how === 'buy') { g.boat = kind; g.hire = null; if (!g.seed) { g.seed = (Math.random() * 1e9) | 0; } g.name = `${SPEC[kind].one} ${['Patience', 'Second Thoughts', 'Little Debt', 'Ask Me Later', 'Long Way Round', 'Plan B', 'Borrowed Time', 'Good Excuse'][g.seed % 8]}`.replace(/^\w+ /, ''); } else g.hire = [kind, c.time + Math.max(2400, this.s.body.def.day)]; if (this.v) { this.s.fleet.remove(this.v); this.v = null; } if (at && head) this.launch(at, head, kind); c.keep(); }
  dispose() { if (this.on) this.c.dismount(); }
}

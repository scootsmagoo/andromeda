import * as THREE from 'three';
import { clamp, damp, lerp, saturate } from '../../../../core/math';
import { Rng } from '../../../../core/rng';
import type { AndroidPose } from '../../../../render/android';
import { Puff } from '../../../../render/crashfx';
import type { Gauges } from '../../../../ui/hud';
import { Fight, biteOf, fishWorth, fishesOf, type Fish } from '../../../../universe/seaways-sail';
import { lookQuat } from '../../../flight';
import type { Ctx } from '../../../field';
import type { Footing } from '../../../footing';
import type { Mount, Reins } from '../../../ride';
import { sea, swell } from '../../../swimming';
import { worldKey } from '../../regard';
import { V, type Vessel } from './fleet';
import type { SeaLife } from './sealife';

type V3 = THREE.Vector3;
const a = V(), b = V(), d = V(), q = new THREE.Quaternion(), LOW = 1.1;
/** Where somebody stands to fish: a deck that moves, or the end of a pier that does not. Feet, the way they face, and up. */
export interface Perch { at(out: V3): V3; face(out: V3): V3; name: string }

/** A rod, a line, and nets for those with a boat. One holds the button to throw, strikes when the float goes under, and leans against the fish. */
export class Angling implements Mount {
  readonly carried = true;
  readonly id = 'rod'; readonly name = 'Rod'; readonly parting = 'Put the rod away'; readonly pos = V(); readonly speed = 0; readonly armed = true; on = false; private perch: Perch | null = null; private state: 'ready' | 'swing' | 'fly' | 'wait' | 'bite' | 'fight' | 'show' = 'ready'; private t = 0; private power = 0; private yaw = 0; private pitch = 0.18; private bob = V(); private from = V(); private next = 5; private dips = 0; private sink = 0; private fight: Fight | null = null; private hooked: { f: Fish; kg: number } | null = null; private lean = 0; private was = false;
  private rod: THREE.Mesh | null = null; private float: THREE.Mesh | null = null; private line: ReturnType<SeaLife['props']['line']> | null = null; private fish: THREE.Mesh | null = null; private all: Fish[] | null = null; private jump = 0; private r = new Rng((Math.random() * 1e9) | 0); private click = 0; private tip = V(); private held = 0; private inside = false;
  constructor(private s: SeaLife) {}
  get c(): Ctx { return this.s.c; } get fishes() { return (this.all ??= fishesOf(this.s.body.def.seed)); }
  /** The deck it is done from, if it is a deck. */ ship: Vessel | null = null;
  /** From a deck, at her rail. */
  start(v: Vessel) { this.ship = v; const [x, z] = v.f.rail1; this.begin({ at: (o) => v.deck(x, z, o), face: (o) => o.copy(v.head).cross(v.up).multiplyScalar(Math.sign(x || 1)).normalize(), name: v.name }, v); }
  /** From anywhere that stays where it is. */
  begin(p: Perch, v: Vessel | null = null) { this.perch = p; this.ship = v; this.state = 'ready'; this.yaw = 0; this.pitch = 0.18; this.t = 0; p.at(this.pos); if (!this.c.ride(this)) { this.c.say('You cannot fish right now', 'Put away what you are doing first.'); return; } this.s.told('rod'); }
  taken(by: boolean) {
    this.on = by; const g = this.s.body.group, P = this.s.props; if (by) { if (!this.rod) { this.rod = P.make('rod'); this.float = P.make('float'); this.line = P.line(); } g.add(this.rod, this.float!, this.line!.mesh); this.float!.visible = this.line!.mesh.visible = false; this.held = 1; this.c.audio.rap('wood', 0.3, 1); }
    else { for (const m of [this.rod, this.float, this.line?.mesh, this.fish]) m?.removeFromParent(); this.fish = null; this.fight = null; this.state = 'ready'; if (this.c.walker) this.c.walker.pose.carry = 0; }
  }
  private frame(f: V3, r: V3, up: V3) { const p = this.perch!; p.at(this.pos); up.copy(this.pos).normalize(); p.face(f); f.addScaledVector(up, -f.dot(up)).normalize().applyAxisAngle(up, this.yaw); r.copy(f).cross(up).normalize(); }
  private f = V(); private right = V(); private up = V();
  drive(dt: number, k: Reins, _on: Footing, c: Ctx) {
    if (!this.perch) return; this.t += dt; this.yaw = clamp(this.yaw - k.yaw, -1.5, 1.5); this.pitch = clamp(this.pitch - k.pitch, -0.3, 0.8); const { f, right: r, up } = this, old = V().copy(this.pos); this.frame(f, r, up); old.sub(this.pos).negate(); if (this.state !== 'ready' && old.lengthSq() < 400) { this.bob.add(old); this.from.add(old); } const R = this.s.R, press = k.fire || k.lift > 0 || k.go > 0, hit = press && !this.was; this.was = press; if (this.held > 0) { if (!press) this.held = 0; }
    // The rod itself: back for the throw, down when it pulls, over to whichever side they lean.
    const want = -k.turn; this.lean += (want - this.lean) * damp(5, dt); const F = this.fight, back = this.state === 'swing' ? this.power : 0, bend = F ? F.strain : 0, rise = 0.55 + back * 1.1 - bend * 0.28 + (this.state === 'bite' ? -0.12 : 0); a.copy(f).multiplyScalar(Math.cos(rise)).addScaledVector(up, Math.sin(rise)).addScaledVector(r, this.lean * 0.55).normalize(); this.rod!.position.copy(this.pos).addScaledVector(up, 1.12).addScaledVector(f, 0.34).addScaledVector(r, 0.16); lookQuat(a, up, this.rod!.quaternion); this.rod!.updateMatrix(); this.tip.set(0, 0.12, -2.5).applyQuaternion(this.rod!.quaternion).add(this.rod!.position).addScaledVector(up, -bend * 0.35);
    const float = this.float!, line = this.line!, water = (p: V3) => p.setLength(R + swell(p, sea.t, this.s.fleet.wave));
    if (this.state === 'ready') { if (hit && !this.held) { this.state = 'swing'; this.power = 0; this.t = 0; } }
    else if (this.state === 'swing') { this.power = 0.5 - 0.5 * Math.cos(Math.min(this.t * 2.2, Math.PI * 1.999)); if (this.t * 2.2 > Math.PI * 2) this.t = 0; if (!press) { const m = lerp(6, 27, this.power); this.from.copy(this.tip); this.bob.copy(this.pos).addScaledVector(f, m); water(this.bob); this.state = 'fly'; this.t = 0; c.audio.whoosh(0.5); } }
    else if (this.state === 'fly') { const u = Math.min(1, this.t / 0.9); d.copy(this.from).lerp(this.bob, u).addScaledVector(up, Math.sin(u * Math.PI) * 4); float.position.copy(d); if (u >= 1) { const deep = -this.s.body.heightAt(a.copy(this.bob).normalize()); if (deep < 0.6) { c.say('That is dry land', 'Throw it where there is water.'); this.reset(); return; } this.state = 'wait'; this.t = 0; this.next = this.r.range(3, 9) * (this.s.sport.shoalAt(this.bob, 40) ? 0.35 : 1); this.dips = this.r.int(0, 2); c.audio.splash(0.25); this.ring(0.5); } }
    else if (this.state === 'wait' || this.state === 'bite') {
      water(this.bob); this.sink += ((this.state === 'bite' ? 0.45 : 0) - this.sink) * damp(14, dt); if (this.state === 'wait' && this.t > this.next) { if (this.dips-- > 0) { this.sink = 0.16; this.t = 0; this.next = this.r.range(0.7, 2.2); c.audio.bubbles(1, 0.5); this.ring(0.3); } else { this.state = 'bite'; this.t = 0; c.audio.plunge(0.25); c.audio.chime(84, 0.5, 0.3); this.ring(0.8); const deep = -this.s.body.heightAt(a.copy(this.bob).normalize()); this.hooked = biteOf(this.fishes, this.r, this.s.fleet.night > 0.6, deep); } }
      if (this.state === 'bite' && this.t > LOW) { this.state = 'wait'; this.t = 0; this.next = this.r.range(4, 9); this.dips = 1; c.say('It let go', 'Press the button while the float is under.'); }
      else if (hit) { if (this.state === 'bite') { const h = this.hooked!; this.fight = new Fight(h.f, h.kg, Math.max(5, this.bob.distanceTo(this.pos)), this.r.seed()); this.state = 'fight'; this.t = 0; this.jump = 0; c.audio.whoosh(0.8); c.audio.splash(0.6); c.shake(0.08 + h.f.pull * 0.1); this.s.told('fight'); } else { this.reset(); c.audio.whoosh(0.3); } }
      float.position.copy(this.bob).addScaledVector(up, -this.sink);
    } else if (this.state === 'fight' && F) {
      const res = F.step(dt, press, this.lean), swing = F.run * 0.5; a.copy(this.bob).sub(this.pos); a.addScaledVector(up, -a.dot(up)).normalize(); this.bob.copy(this.pos).addScaledVector(a.applyAxisAngle(up, -F.run * dt * 0.35), F.out + 0.8); water(this.bob); d.copy(this.bob).sub(this.pos).addScaledVector(up, -d.dot(up)).normalize(); this.yaw += clamp(Math.atan2(a.copy(f).cross(d).dot(up), f.dot(d)), -1, 1) * dt * 1.2; void swing; float.position.copy(this.bob).addScaledVector(up, -0.25);
      if ((this.click -= dt * (F.burst > 0 ? 3 : press ? 1.6 : 1)) < 0) { this.click = 0.16; if (press || F.burst > 0) c.audio.rap('wood', 0.12 + F.strain * 0.12, 1); } if (Math.random() < dt * 5) this.ring(0.25 + F.f.pull * 0.4); if (F.burst > 0 && this.jump <= 0 && F.out > 4 && Math.random() < dt * 0.9) { this.jump = 0.9; this.show(F.f, F.kg); c.audio.splash(0.7); this.ring(1); } if (F.strain > 0.86 && Math.random() < dt * 4) c.audio.beast('creak', 0.5, 0.5); this.leap(dt);
      if (res === 'landed') this.land(); else if (res !== 'on') { c.audio.whoosh(0.6); c.audio.deny(); c.say(res === 'broke' ? 'The line broke' : 'It got off', res === 'broke' ? 'Let go of the button when the line goes red, and lean against the fish with A and D.' : 'Keep some strain on the line.'); this.reset(); }
    } else if (this.state === 'show') { const up2 = this.up; this.fish?.position.copy(this.pos).addScaledVector(up2, 1.35).addScaledVector(f, 1.15); if (this.fish) { lookQuat(a.copy(this.right).addScaledVector(up2, 0.25 + Math.sin(this.t * 9) * 0.08 * Math.exp(-this.t)), up2, this.fish.quaternion); } float.visible = false; if (this.t > 2.6 || (hit && this.t > 0.5)) this.reset(); }
    const out = this.state !== 'ready' && this.state !== 'swing' && this.state !== 'show'; float.visible = out && this.state !== 'fight' ; line.mesh.visible = this.state !== 'ready' || true; const end = out ? float.position : this.state === 'show' ? this.fish?.position ?? this.tip : d.copy(this.tip).addScaledVector(up, -0.7 - Math.sin(this.t * 2) * 0.05); if (!out && this.state !== 'show') { float.visible = true; float.position.copy(end); } float.quaternion.setFromUnitVectors(b.set(0, 1, 0), up); line.lay(this.tip, end, up, this.state === 'wait' ? 0.7 : this.state === 'fight' ? 0.25 * (1 - bend) : 0.02, 0.0045 + this.pos.distanceTo(end) * 0.00012);
  }
  private ring(k: number) { const P = this.s.fleet; P.patch(this.bob, b); P.puffs.burst(Puff.Water, Math.round(4 + k * 12), b.x, b.y + 0.05, b.z, 0, 0.8 + k * 1.6, 0, 0.5 + k, 0.7 + k * 0.5, 0.7); }
  private show(f: Fish, kg: number) { this.fish?.removeFromParent(); this.fish = this.s.props.fish(f.seed, f.c, f.c2); const l = clamp(0.28 + Math.cbrt(kg) * 0.3, 0.3, 1.7); this.fish.scale.setScalar(l); this.s.body.group.add(this.fish); }
  private leap(dt: number) { if (this.jump > 0 && this.fish) { this.jump -= dt; const u = 1 - this.jump / 0.9; this.fish.visible = u < 1; this.fish.position.copy(this.bob).addScaledVector(this.up, Math.sin(u * Math.PI) * 1.5 - 0.3).addScaledVector(this.right, (u - 0.5) * 1.4); lookQuat(a.copy(this.right).addScaledVector(this.up, Math.cos(u * Math.PI) * 1.2), this.up, this.fish.quaternion); if (this.jump <= 0) { this.fish.visible = false; this.ring(0.8); this.c.audio.splash(0.5); } } }
  private land() {
    const c = this.c, { f, kg } = this.hooked!, g = this.s.bag, key = worldKey(c, this.s.body), i = this.fishes.indexOf(f), book = (g.best[key] ??= {}), was = book[i] ?? 0, big = kg > f.kg[1] * 0.72 || i >= 7; this.fight = null; this.state = 'show'; this.t = 0; this.show(f, kg); this.fish!.visible = true; c.pack.add(big ? 'finefish' : 'fish', 1); const extra = big ? 0 : Math.max(0, Math.round(fishWorth(f, kg) / 2) - 6); if (extra) c.deals.earn(extra); if (kg > was) { book[i] = kg; c.keep(); }
    c.audio.confirm(); c.audio.splash(0.6); const known = Object.keys(book).length; c.say(`${f.name}, ${kg} kg`, `${was ? (kg > was ? `Your best yet, over ${was} kg. ` : '') : `New to you, ${known} of ${this.fishes.length} here. `}${f.note}`); if (!was && known === this.fishes.length) { c.deals.earn(400); c.announce('Every fish in this sea', '400 credits from the harbour almanac'); }
  }
  private reset() { this.state = 'ready'; this.t = 0; this.fight = null; this.hooked = null; this.sink = 0; this.held = 1; this.fish?.removeFromParent(); this.fish = null; }
  view(out = this.inside) { this.inside = !out; return out; }
  fov() { return 60 - 8 * (this.fight ? saturate(this.fight.out / 30) : 0); }
  camera(pos: V3, quat: THREE.Quaternion, on: Footing, _dt: number) { const { f, right: r, up } = this; if (up.lengthSq() < 0.5 || f.lengthSq() < 0.5) this.frame(f, r, up); const eye = this.inside ? V().copy(this.pos).addScaledVector(up, 1.64).addScaledVector(f, 0.16) : V().copy(this.pos).addScaledVector(up, 1.95).addScaledVector(f, -1.75).addScaledVector(r, -0.95), look = V().copy(f).applyAxisAngle(r, -this.pitch); lookQuat(look, up, quat); pos.copy(eye).applyQuaternion(on.quat).add(on.pos); quat.premultiply(on.quat); }
  seat(pos: V3, quat: THREE.Quaternion, pose: AndroidPose, on: Footing) { pos.copy(this.pos).applyQuaternion(on.quat).add(on.pos); lookQuat(this.f.lengthSq() > 0.5 ? this.f : this.perch!.face(a), this.up, q); quat.copy(on.quat).multiply(q); pose.sit = 0; pose.carry = 1; pose.speed = 0; pose.swim = false; pose.grounded = true; pose.armed = false; pose.lookYaw = 0; pose.lookPitch = -0.1; return !this.inside; }
  off() { if (this.c.walker) this.c.walker.pose.carry = 0; return V().copy(this.pos).addScaledVector(this.up.lengthSq() > 0.5 ? this.up : a.copy(this.pos).normalize(), 0.03); }
  gauges(): Gauges { const k = this.c.armed.kit, F = this.fight; return { shield: k.shield / Math.max(1, k.plates), hull: F ? F.breath : k.hull / 100, energy: F ? saturate(F.strain) : this.state === 'swing' ? this.power : 0, missiles: null, power: F ? 'Strain' : 'Throw', hot: !!F && F.strain > 0.82, note: F ? `${F.strain > 0.82 ? 'Let go! ' : ''}${Math.abs(F.run) > 0.25 ? `It runs ${F.run > 0 ? 'right: lean left' : 'left: lean right'}` : 'It is turning'}, ${Math.round(F.out)} m` : this.state === 'wait' ? 'Watch the float' : this.state === 'bite' ? 'Now!' : '' }; }
  prompts(): [string, string][] { return this.fight ? [['Click', 'Hold to reel'], ['A D', 'Lean against it']] : this.state === 'bite' ? [['Click', 'Strike']] : this.state === 'wait' ? [['Click', 'Reel in']] : [['Click', 'Hold and let go to throw']]; }
  hurt() { return false; }

  // ---- Nets
  private heavy = 0;
  nets(dt: number, toggle: boolean) {
    const B = this.s.boat, c = this.c, v = B.v!; if (toggle) { if (B.net === null) { if (B.o.kind === 'proa') return; if (B.speed > 9) { c.say('Too fast for the net', 'Slow down first.'); return; } B.net = 0; this.heavy = 0; c.audio.splash(0.5); c.audio.screw(0.5); this.s.told('net'); } else this.haul(); return; }
    if (B.net === null) return; const on = this.s.sport.shoalAt(v.pos, 34), fast = B.speed; if (on && fast > 1.2 && fast < 9.5) { B.net += dt * on * 0.085 * (v.kind === 'cutter' ? 0.8 : 1); if ((this.heavy -= dt) < 0) { this.heavy = 0.9; c.audio.bubbles(3, 0.7); v.from(0, 0, v.f.L * 0.75, this.bob); this.ring(0.6); } }
    if (B.net > 0.86 && Math.floor(sea.t * 2) !== Math.floor((sea.t - dt) * 2)) c.audio.beast('creak', 0.8, 1); if (B.net > 1.12) { const n = this.stow(B.net * 0.35); B.net = null; c.audio.crack(1, false, 0.6); c.say('The net split', `${n} fish left in it. Haul it in with C before the bar is full.`, true); }
  }
  private stow(k: number) { const v = this.s.boat.v!, n = Math.round(k * (v.kind === 'cutter' ? 26 : 14)); if (n) this.c.pack.add('fish', n); return n; }
  private haul() { const B = this.s.boat, c = this.c, n = this.stow(B.net ?? 0), fine = (B.net ?? 0) > 0.8 && this.r.chance(0.6); if (fine) c.pack.add('finefish', 1); B.net = null; c.audio.splash(0.7); c.audio.rap('wood', 0.6, 2); if (n) { c.audio.confirm(); c.say(`${n} fish in the net`, fine ? 'One of them is a fine one.' : 'Any harbour buys them.'); } else c.say('An empty net', 'Drag it through a shoal: look for the birds and the broken water.'); }
  dispose() { if (this.on) this.c.dismount(); }
}

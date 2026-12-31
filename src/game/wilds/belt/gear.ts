import * as THREE from 'three';
import { clamp, damp, lerp, smoothstep } from '../../../core/math';
import type { Contact } from '../../../render/traffic';
import type { Loose, Rock } from '../../../render/wilds/belt-field';
import { Tether } from '../../../render/wilds/belt-tether';
import type { Foe } from '../../combat';
import type { Gear, GearCtx, GearWork } from '../kit';
import { LIVE } from './live';
import { BeltSound } from './sound';

type V3 = THREE.Vector3; const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), STILL = V();
/** Ships keep these to themselves. A ship on the end of a cable has no secrets. */
type Held = Contact & { p: V3; v: V3; body?: unknown };
const REACH = 1000, LONG = 150, LASTS = 15, HOOK = 1500;
/** What is going to be swung: a rock, a ship, or a piece of something too big to swing. */
type Catch = { kind: 'rock'; q: Rock } | { kind: 'ship'; s: Held } | { kind: 'foe'; f: Foe } | { kind: 'lump' };

const ray = V(), to = V(), AFT = V(0, 0, 1);
/** How well something suits: near, and near to where the nose points. Less than nothing if it will not do. */
const suits = (c: GearCtx, x: number, y: number, z: number, r: number, wide: number) => { to.set(x, y, z).sub(c.here); const d = to.length() - r; if (d > REACH) return -1; const a = to.normalize().dot(ray); return a < wide ? -1 : (a - wide) / (1 - wide) + 0.7 * (1 - d / REACH); };
const holds = (s: Contact | undefined): s is Held => { const q = s as Held | undefined; return !!q && !!q.p?.isVector3 && !!q.v?.isVector3 && !q.body && q.radius < 45; };

function look(c: GearCtx): { on: Catch; at: V3; r: number } | null {
  ray.set(0, 0, -1).applyQuaternion(c.flight.quat); const B = LIVE.belt; let best = 0, got: Rock | null = null;
  if (B?.ready) { const o = B.c.at, p = B.p, seen = (q: Rock) => { if (q.dead || q.r < 6 || q.r > 58) return; const k = suits(c, q.x + o.x, q.y + o.y, q.z + o.z, q.r, 0.72) + 0.4 * smoothstep(6, 20, q.r); if (k > best && k > 0.4 * smoothstep(6, 20, q.r)) { best = k; got = q; } }; B.f.about(p.x, p.y, p.z); B.f.nearby(p.x, p.y, p.z, REACH, seen); if (got) { const q: Rock = got; return { on: { kind: 'rock', q }, at: V(q.x, q.y, q.z).add(o), r: q.r }; } }
  // No rock: whoever is in the sights, then any dead hull, then anybody at all.
  const all = c.traffic?.contacts ?? [], ship = (f: Foe) => { const s = all.find((q) => q.id === f.id); return { on: holds(s) ? ({ kind: 'ship', s } as const) : ({ kind: 'foe', f } as const), at: f.pos.clone(), r: f.radius }; };
  if (c.foe && c.foe.hull > 0 && c.foe.pos.distanceTo(c.here) - c.foe.radius < REACH) return ship(c.foe);
  let f: Foe | null = null; for (const s of all) if (s.adrift && holds(s)) { const k = suits(c, s.pos.x, s.pos.y, s.pos.z, s.radius, 0.6); if (k > best) { best = k; f = s; } } if (!f) for (const s of c.foes) if (s.hull > 0) { const k = suits(c, s.pos.x, s.pos.y, s.pos.z, s.radius, 0.3); if (k > best) { best = k; f = s; } } return f ? ship(f) : null;
}

/** A claw on a cable. It takes hold of something, whirls it round the ship, and lets go when told. */
class Swing implements GearWork {
  private state: 'out' | 'on' | 'gone' | 'home' = 'out'; private t = 0; private r: number; /** The thing on the end. */ private p = V(); private v = V(); private len = 0; private turn = 0; private taut = 0; private snd: BeltSound; private T: Tether;
  private hits = new Map<string, number>(); private left_ = LASTS; private spin = V(); private creak = 0; private wait = false; private l = V(); private n = V(); private rig = V(); private back = 1; private told = false; private wants = V();
  constructor(private c: GearCtx, private on: Catch, private at: V3, r: number) {
    this.r = clamp(r, 8, 60); this.T = new Tether(c.world); this.snd = new BeltSound(c.audio); this.T.set(this.tail()); this.p.copy(this.tail()); this.snd.shoot(); c.shake(0.12);
  }
  /** Where the cable is made fast. */ private tail() { return this.rig.set(0, -0.25, 0.2).multiplyScalar(this.c.me.radius).applyQuaternion(this.c.flight.quat).add(this.c.here); }
  left() { return this.state === 'on' || this.state === 'out' ? this.left_ / LASTS : 0.02; }
  private where() { const O = this.on; if (O.kind === 'rock') { const B = LIVE.belt; if (!B || O.q.dead) return null; return this.at.set(O.q.x, O.q.y, O.q.z).add(B.c.at); } if (O.kind === 'ship') return O.s.hull > 0 || O.s.adrift ? this.at.copy(O.s.pos) : null; if (O.kind === 'foe') return O.f.hull > 0 ? this.at.copy(O.f.pos) : null; return this.at; }
  step(dt: number, c: GearCtx): boolean {
    if (dt <= 0) return true; this.t += dt; const a = this.tail(), T = this.T, F = c.flight;
    if (!c.flying && this.state === 'on') this.let(true);
    if (this.state === 'out') {
      const w = this.where(); if (!w) { this.state = 'home'; return true; } const d = this.l.copy(w).sub(this.p), l = d.length(), go = (HOOK + F.speed) * dt; if (l > go + this.r * 0.8 && this.t < 3) this.p.addScaledVector(d, go / l); else this.catch();
      T.put(T.claw, this.p); this.point(a); T.step(dt, a, this.p, a.distanceTo(this.p) * 1.03 + 1, F.vel);
    } else if (this.state === 'on') { this.whirl(dt, a); if (this.t > 0.3 && (c.input.pressed('Enter') || c.input.pressed('Mouse0'))) this.wait = true; if (this.wait) this.let(false); else if ((this.left_ -= dt) <= 0) this.let(true); }
    else if (this.state === 'gone') { if (!this.flying(dt)) this.state = 'home'; }
    if (this.state === 'gone' || this.state === 'home') { this.back -= dt * 2.6; const e = this.l.copy(T.p[T.p.length - 1]!).lerp(a, damp(7, dt)); T.step(dt, a, e.clone(), Math.max(3, this.len * Math.max(0, this.back)), F.vel); T.u.uShow.value = clamp(this.back * 2, 0, 1); T.put(T.claw, e.copy(T.p[T.p.length - 1]!)); T.claw.visible = this.back > 0; T.u.uTaut.value *= 0.9; if (this.state === 'home' && this.back <= 0) return false; }
    return true;
  }
  private catch() {
    const c = this.c, O = this.on; this.state = 'on'; this.t = 0; this.snd.hook(); c.shake(0.35); this.len = Math.max(LONG * 0.6, this.tail().distanceTo(this.at) + 4); this.p.copy(this.at); this.v.copy(c.flight.vel); this.spin.randomDirection();
    if (O.kind === 'rock') { const B = LIVE.belt!, q = O.q, vx = (q as Partial<Loose>).vx ?? 0; void vx; B.f.lose(q); const n = B.f.throw(q.x, q.y, q.z, 0, 0, 0, q.r, 1e6, { rich: q.rich, crack: q.crack }); n.shape = q.shape; n.ph = q.ph; this.on = { kind: 'rock', q: n }; }
    else if (O.kind === 'foe') { const f = O.f, d = this.l.copy(c.here).sub(f.pos).normalize(); this.p.copy(f.pos).addScaledVector(d, f.radius * 0.8); c.harm(f, 90, this.p); c.ord.blast(this.p.clone(), STILL, 14, 0.7); this.snd.smash(0.6); this.on = { kind: 'lump' }; this.r = 10; this.T.lump.visible = true; this.hits.set(f.id, 0.5); }
    else if (O.kind === 'ship' && !O.s.adrift) c.harm(O.s, 30, this.p); this.kind = this.on.kind;
    if (!this.told) { this.told = true; c.combat.say(this.kind === 'lump' ? 'Tore a piece off' : 'Hooked', 'Swing it into them. Enter or fire lets go', 'good', 3); }
  }
  private kind: Catch['kind'] = 'rock';
  /** Round and round. The cable only pulls: everything else the thing does, it does because it is heavy. */
  private whirl(dt: number, a: V3) {
    const c = this.c, F = c.flight, up = this.n.set(0, 1, 0).applyQuaternion(F.quat), n = Math.max(1, Math.ceil(dt / 0.012)), h = dt / n, want = LONG + this.r; this.turn = Math.min(1, this.turn + dt / 4.5); this.len += (want - this.len) * damp(1.9, dt); const fast = lerp(150, 620, this.turn ** 0.8); let pull = 0;
    for (let i = 0; i < n; i++) {
      const o = this.l.copy(a).addScaledVector(F.vel, -dt + h * (i + 1)), r = this.wants.copy(this.p).sub(o), d = r.length() || 1; r.divideScalar(d); const v = this.v.sub(F.vel), side = this.at.crossVectors(up, r), s = side.length();
      // A shove along the way it is already going, and back into the plane the wings lie in.
      if (s > 0.05) { side.divideScalar(s); v.addScaledVector(side, clamp(fast - v.dot(side), -200, 900) * h * 2.2); } const off = r.dot(up); v.addScaledVector(up, (-off * 900 - v.dot(up) * 3.2) * h);
      const out = v.dot(r); if (d > this.len) { if (out > 0) v.addScaledVector(r, -out); v.addScaledVector(r, -Math.min(420, (d - this.len) * 9) * h * 6); pull = Math.max(pull, 1); } this.v.add(F.vel); this.p.addScaledVector(this.v, h);
    }
    // Never through the ship.
    { const r = this.l.copy(this.p).sub(a), d = r.length(), least = c.me.radius + this.r + 16; if (d < least) this.p.addScaledVector(r, (least - d) / (d || 1)); }
    const speed = this.l.copy(this.v).sub(F.vel).length(); this.taut += ((pull * clamp(speed / 620, 0, 1)) - this.taut) * damp(5, dt); this.T.u.uTaut.value = this.taut; if ((this.creak -= dt) < 0) { this.creak = lerp(0.75, 0.42, this.turn); this.snd.creak(this.taut); c.audio.whoosh(0.25 + 0.5 * this.taut); }
    this.carry(dt); this.bump(dt, false); const T = this.T, e = this.l.copy(a).sub(this.p).normalize().multiplyScalar(this.r * 0.86).add(this.p).clone(); T.step(dt, a, e, Math.max(a.distanceTo(e) * (1.003 + 0.03 * (1 - this.taut)), 4), F.vel); T.put(T.claw, e); this.point(a);
  }
  /** Turns the claw to face away from the ship. */ private point(a: V3) { this.T.claw.quaternion.setFromUnitVectors(AFT, this.l.copy(a).sub(this.p).normalize()); }
  /** Moves whatever it is to where the end of the cable is. */
  private carry(dt: number) {
    const O = this.on; if (O.kind === 'rock') { const B = LIVE.belt; if (!B) return; const o = B.c.at, q = O.q as Loose; q.x = this.p.x - o.x; q.y = this.p.y - o.y; q.z = this.p.z - o.z; q.t = 0; if (!B.f.loose.includes(q)) B.f.loose.push(q); }
    else if (O.kind === 'ship') { O.s.p.copy(this.p); O.s.v.copy(this.v); O.s.pos.copy(this.p); } else { const T = this.T; T.put(T.lump, this.p); T.lump.rotateOnAxis(this.spin, dt * 3); }
  }
  /** Runs into things. */
  private bump(dt: number, thrown: boolean): boolean {
    const c = this.c, own = this.on.kind === 'ship' ? this.on.s.id : ''; let hit = false; for (const [k, t] of this.hits) if (t - dt <= 0) this.hits.delete(k); else this.hits.set(k, t - dt);
    const vs = this.l, d = this.n.copy(this.v).normalize(), step = this.v.length() * dt; for (const f of c.foes) { if (f.hull <= 0 || f.id === own || this.hits.has(f.id)) continue; vs.copy(f.pos).sub(this.p); if (vs.addScaledVector(d, -clamp(vs.dot(d), -step, 0)).length() > f.radius + this.r + (thrown ? 14 : 5)) continue; this.hits.set(f.id, 0.7); this.knock(f, thrown); hit = true; }
    // Rock on rock: both lose.
    const B = LIVE.belt; if (B?.ready && this.t > 0.5) { const o = B.c.at, x = this.p.x - o.x, y = this.p.y - o.y, z = this.p.z - o.z, me = this.on.kind === 'rock' ? this.on.q : null, A = B.f.about(x, y, z), q = A.rock; if (q && q !== me && A.far < this.r * 0.8) { const d = this.v.clone().normalize(); if (q.r < 62) { B.shatter(q, d, 1); this.snd.smash(0.4); c.shake(0.12); } else { if (q.hp < 1e8) B.hurt(q, 260, this.p.clone(), d); this.break(); return true; } } else if (B.run.where.deep && B.hollow && B.hollow.gap(x - B.hollow.at.x, y - B.hollow.at.y, z - B.hollow.at.z) < this.r * 0.5 && thrown) { this.break(); return true; } }
    if (hit && thrown) { this.break(); return true; } return false;
  }
  private knock(f: Foe, thrown: boolean) {
    const c = this.c, k = this.l.copy(this.v).sub(f.vel ?? STILL).length(), n = clamp(0.42 * k * (0.45 + this.r / 34), 40, thrown ? 700 : 340); c.harm(f, n, this.p.clone()); const near = clamp(1 - f.pos.distanceTo(c.here) / 4000, 0.15, 1); this.snd.smash(near); c.shake(0.7 * near); c.ord.blast(f.pos.clone().lerp(this.p, 0.5), f.vel?.clone() ?? STILL, 16 + this.r * 0.4, 0.7);
    const s = c.traffic?.contacts.find((q) => q.id === f.id); if (holds(s)) s.v.addScaledVector(this.l.copy(this.v).normalize(), clamp(k * 0.35, 0, 160)); if (this.on.kind === 'ship') c.harm(this.on.s, n * 0.6, this.p.clone()); c.combat.say(thrown ? 'Direct hit' : 'Smashed', '', 'good', 1.2);
  }
  /** Lets go. A thing let go of flies straight on, so it waits for the part of the swing that points the right way. `now`: no waiting. */
  private let(now: boolean) {
    const c = this.c, F = c.flight, aim = this.l.set(0, 0, -1).applyQuaternion(F.quat), f = c.foe && c.foe.hull > 0 && !(this.on.kind === 'ship' && this.on.s.id === c.foe.id) ? c.foe : null, v = this.v.clone().sub(F.vel), k = v.length(), pace = Math.max(500, k * 1.5);
    if (f) { const d = f.pos.distanceTo(this.p), t = d / pace; aim.copy(f.pos).addScaledVector(f.vel ?? STILL, t).addScaledVector(F.vel, -t).sub(this.p).normalize(); } else aim.multiplyScalar(1600).add(c.here).sub(this.p).normalize();
    if (!now && v.normalize().dot(aim) < 0.42 && this.t < 60) return; if (now) aim.copy(v.normalize()); this.state = 'gone'; this.t = 0; this.back = 1; this.len = this.tail().distanceTo(this.p); this.v.copy(aim).multiplyScalar(pace).add(F.vel); this.target = now ? null : f; this.snd.sling(this.turn); c.shake(0.3); if (this.on.kind === 'ship') c.harm(this.on.s, 20 + 60 * this.turn, this.p.clone());
  }
  private target: Foe | null = null; private spent = false;
  private flying(dt: number): boolean {
    if (this.spent) return false; const f = this.target; if (f && f.hull > 0) { const k = this.v.length(), d = this.l.copy(f.pos).addScaledVector(f.vel ?? STILL, Math.min(1, f.pos.distanceTo(this.p) / k)).sub(this.p).normalize(); this.v.lerp(d.multiplyScalar(k), damp(1.5, dt)).setLength(k); }
    this.p.addScaledVector(this.v, dt); this.carry(dt); if (this.bump(dt, true)) return false; if (this.t < 3.6) return true; if (this.on.kind === 'rock') { const q = this.on.q as Loose; q.vx = this.v.x; q.vy = this.v.y; q.vz = this.v.z; q.t = 0; q.life = 6; } else if (this.on.kind === 'lump') this.break(); this.spent = true; return false;
  }
  /** The end of whatever was on the end. */
  private break() {
    if (this.spent) return; this.spent = true; const c = this.c, O = this.on, d = this.v.clone().normalize(), near = clamp(1 - this.p.distanceTo(c.here) / 4000, 0.15, 1); if (O.kind === 'rock') LIVE.belt?.shatter(O.q, d, 2.5); else if (O.kind === 'lump') { this.T.lump.visible = false; c.ord.blast(this.p.clone(), STILL, 20, 0.6); } else if (O.kind === 'ship') c.harm(O.s, 260, this.p.clone()); this.snd.smash(near); if (this.state === 'on') { this.state = 'home'; this.back = 1; this.len = this.tail().distanceTo(this.p); }
  }
  push(_p: V3, _v: V3, out: V3) { if (this.state === 'on') out.addScaledVector(this.l.copy(this.p).sub(this.c.here).normalize(), 10 * this.taut); return out; }
  end() { if (this.on.kind === 'rock' && !this.spent) { const q = this.on.q as Loose; q.life = 5; q.t = 0; } const s = this.snd; this.T.dispose(); setTimeout(() => s.dispose(), 1500); }
}
export default { start(c) { const g = look(c); if (!g) return 'Nothing to hook. Point at a rock, a dead hull or an enemy'; return new Swing(c, g.on, g.at, g.r); } } satisfies Gear;

import * as THREE from 'three';
import { clamp, damp, lerp, smoothstep } from '../../../core/math';
import { Ring } from '../../../render/wilds/ring';
import type { Shot } from '../../../render/ordnance';
import type { Ship } from '../../../render/traffic';
import type { Foe } from '../../combat';
import { lookQuat, type Flight, type FlightInput } from '../../flight';
import type { WildCtx, Wonder } from '../kit';
import { Green, type Owner } from './green';
import { Cork, Fans, Flame, Flood, Lap, Props, Tow, type Core, type Goal, type Job, type Sight } from './jobs';
import { ENGINE, ENGINES, FALLS, HALF, R, TOWNS, near, riverWide, riverY } from './plan';
import { Pull } from './pull';
import { RingSound } from './sound';
import { ARRIVE, DONE, GOSSIP, LIT, QUAKE, START, TIP, TOLD, type Line } from './words';

type V3 = THREE.Vector3; const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), a = V(), b = V(), d = V(), e = V(), q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion();
const ORDER = ['cork', 'fans', 'flood', 'plug', 'pilot', 'over'] as const; type Step = (typeof ORDER)[number];
/** How far off the middle the sun is, by how many engines are going, metres: each one that is lit shakes it a little further. */
const OFF = [9e3, 11e3, 14e3, 17e3, 20e3, 20e3] as const;
/** Seconds for one shade and the gap after it: how long a day is. */
const DAY = 230;
/** How it lies: open toward whoever comes to it by the usual way, so that the far side of the land is the first thing they see. */
function lie(c: WildCtx, q: THREE.Quaternion) {
  const to = c.here.clone().sub(c.at).normalize(), side = new THREE.Vector3(0, 1, 0).cross(to).normalize(), up = to.clone().cross(side), y = up.multiplyScalar(Math.cos(0.42)).addScaledVector(to, Math.sin(0.42)).applyAxisAngle(to, 0.2).normalize(), x = to.clone().addScaledVector(y, -to.dot(y)).normalize();
  return q.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, x.clone().cross(y)));
}
interface Film { t: number; secs: number; why: string; /** Ring axes. Returns the field of view. */ shot(t: number, pos: V3, look: V3, up: V3): number; end(): void }

/** The Hoop: a world on the inside of a ring, and a sun that has been let slip. */
class Hoop implements Wonder, Core, Owner {
  readonly ring: Ring; readonly snd: RingSound; readonly p = V(0, 0, 3e5); readonly was = V(0, 0, 3e5); readonly v = V(); lively = false; readonly calm = true;
  private props: Props | null = null; private job: Job | null = null; private at: Step | null = null; readonly lapper: Lap; private pull: Pull | null = null; private film: Film | null = null; private age = 0; private air = 0; private h = 0; private spans = 0;
  private lines: { l: Line; at: number }[] = []; private quiet = 0; private news: { l: Line; at: number }[] = []; private met = false; private off = V(); private tremble = 0; private next = 50; private lean = 0; private fleet: V3[] = []; private up = 0; private flood: Flood | null = null; private gateWait = 0; private hang = V(); private bang = 0; private sayAt = 0;
  constructor(readonly c: WildCtx) {
    this.ring = new Ring(c.world, c.at); this.ring.face(lie(c, new THREE.Quaternion())); this.snd = new RingSound(c.audio); this.lapper = new Lap(this);
  }
  get ready() { return this.ring.ready && !!this.props; }
  // ---- what the green asks
  has(w: string) { return this.c.has(w); }
  get over() { return this.c.has('over'); } get busy() { return !this.over && (this.c.has('told') || this.c.has('cork')); } lap() { return this.c.best('lap'); }
  go() { if (this.c.has('told')) return; this.c.done('told'); this.tell(TOLD, true); this.gossip('told'); }
  // ---- what the jobs ask
  tell(l: Line | readonly Line[], first = false) { const q = (typeof l[0] === 'string' ? [l as Line] : (l as readonly Line[])).map((x) => ({ l: x, at: 0 })); if (first) { this.lines = [...q, ...this.lines.slice(0, 2)]; this.quiet = Math.min(this.quiet, 0.6); } else this.lines.push(...q); }
  private gossip(k: string) { const g = GOSSIP[k]; if (g) this.news.push({ l: g[0], at: this.age + 14 }, { l: g[1], at: this.age + 46 }); }
  done(w: string) { this.c.done(w); this.gossip(w); }
  light(i: number) { const E = ENGINES[i]!; this.tell(LIT[E.id], true); this.c.announce(E.name, `${['One engine', 'Two engines', 'Three engines', 'All four engines'][i]} going`, 4); this.quake(0.4 + i * 0.15); this.c.pay(900 + i * 300, `For lighting ${E.name}`); }
  quake(k: number) { this.tremble = Math.max(this.tremble, k); this.snd.quake(); }
  km(p: V3) { const m = this.p.distanceTo(p); return m < 1000 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(m < 1e4 ? 1 : 0)} km`; }
  private get step(): Step | null { for (const s of ORDER) if (!this.c.has(s)) return s; return null; }
  private get lit() { return (['cork', 'fans', 'plug', 'pilot'] as const).filter((w) => this.c.has(w)).length; }

  private begin(dt: number) { this.ring.tick(); if (!this.ring.ready || this.props) return; void dt; const r = this.ring, L = r.L; this.props = new Props(r); this.off.set(this.over ? 0 : OFF[this.lit]!, this.over ? 0 : 1300, 0); L.sun.copy(this.off); ENGINES.forEach((E, i) => (r.works[i]!.on.value = this.c.has(E.id) ? 1 : 0)); if (this.c.has('plug')) { const t = new Tow(this, this.props); this.props.stand.position.copy(t.hole); this.props.stand.quaternion.copy(r.works[2]!.group.quaternion).multiply(q0.setFromAxisAngle(a.set(0, 0, 1), -Math.PI / 2)); }
    for (let i = 0; i < r.things.fleet.n; i++) this.fleet.push(this.berth(i, V())); L.turn = near(Math.atan2(r.toLocal(this.c.here, a).z, a.x) + Math.PI - 0.95); }
  /** Where a small airship goes about its business. */
  private berth(i: number, out: V3) { const n = this.ring.things.fleet.n, th = (i / n) * Math.PI * 2 + 0.02 + this.age * 0.00022 * (i % 2 ? 1 : -1), y = riverY(th) + Math.sin(i * 2.4) * 4200; return this.ring.place(th, clamp(y, -9500, 9500), 1500 + (i % 7) * 190, out); }

  update(dt: number, c: WildCtx) {
    this.age += dt; this.begin(dt); if (!this.ready) { this.ring.update(dt, c.cam); return; } const r = this.ring, f = c.flight; this.was.copy(this.p); r.toLocal(c.here, this.p); r.dirLocal(f.vel, this.v); r.ship.copy(c.here); const p = this.p, rad = Math.hypot(p.x, p.z), ay = Math.abs(p.y); this.h = R - rad;
    r.inside = (1 - smoothstep(HALF + 400, HALF + 6500, ay)) * smoothstep(-500, 300, this.h); this.lively = c.flying && c.within && !this.film; this.air = r.inside * (1 - smoothstep(5000, 11e3, this.h)); if (this.age < 0.5) this.was.copy(p);
    if (r.inside > 0.5 && !this.met) { this.met = true; if (!c.has('hello')) { c.done('hello'); this.tell(ARRIVE); } }
    this.story(dt); this.world(dt); if (this.lively) this.fly(dt, f); this.feel(dt, f); this.talk(dt); this.clear(dt); r.update(dt, c.cam);
  }
  /** While the player is on the green, everything goes on overhead. */
  away(dt: number, c: WildCtx) { if (!this.ready) return; this.age += dt; this.ring.inside = 0; this.world(dt); this.ring.update(dt, c.cam); this.snd.update(dt, 0.12, 0, 0, 0, 0); this.talkQuiet(dt); }
  private talkQuiet(dt: number) { this.quiet -= dt; }

  // ---- the story
  private story(dt: number) {
    const s = this.step, P = this.props!, c = this.c; if (s !== this.at) {
      this.at = s; this.job = null; this.flood = null; for (const m of P.ice) m.visible = false; for (const m of P.pins) m.visible = false;
      if (s === 'cork') this.job = new Cork(this, P); else if (s === 'fans') { this.job = new Fans(this); this.tell(START.fans); } else if (s === 'plug') { this.job = new Tow(this, P); this.tell(START.plug); } else if (s === 'pilot') { this.job = new Flame(this); this.tell(START.pilot); }
      this.hang.set(0, 0, 0); this.sayAt = this.age;
    }
    if (s === 'flood' && !this.flood && this.age > this.sayAt + 7 && this.ring.inside + (this.p.y && Math.abs(this.p.y) < 20e3 ? 1 : 0) > 0.5) this.job = this.flood = new Flood(this, P);
    if (s === 'over' && !this.pull && !this.film && this.lively && this.age > this.sayAt + (this.met ? 8 : 3) && this.p.length() < R * 1.5) this.tip();
    if (this.job && (this.lively || s === 'flood' || s === 'fans')) this.job.update(dt); if (this.pull) this.hauling(dt); if (this.over && this.lively) this.lapper.update(dt);
    // The gate goes back up, once nobody needs it.
    const L = P.leafAt; if (!this.flood && L.y < 232 && (this.gateWait += dt) > 12) L.y = Math.min(232, L.y + 14 * dt); else if (this.flood) this.gateWait = 0; if (L.y >= 232) L.v = 0; P.leaf.position.y = L.y;
    if (this.film) { const F = this.film; F.t += dt; if (F.t > 0.7 && c.input.pressed('Space', 'Enter', 'Escape', 'Mouse0')) F.t = F.secs; if (F.t >= F.secs) { this.film = null; F.end(); } }
  }
  /** It has been held wrong for so long that it lets go. */
  private tip() {
    const r = this.ring, L = r.L, h = TOWNS[0]!; this.pull = new Pull(this); this.quake(1.2); this.tell(TIP, true); this.c.announce('The Hoop is tipping', '', 3); const from = L.sun.clone(), to = V(31e3, 2600, 0); L.turn = near(h.th - 1.05);
    this.film = { t: 0, secs: 9, why: 'The sun is moving. You can go in a few seconds', shot: (t, pos, look, up) => {
      L.sun.copy(from).lerp(to, smoothstep(0, 9, t)); if (t < 5) { r.place(h.th - 0.012, h.y - 300, 330 + t * 14, pos); look.copy(L.sun).addScaledVector(r.place(h.th + 0.2, h.y, 0, a), 0.45).multiplyScalar(0.7); r.up(pos, up); return 74; } const k = t - 5; r.place(2.1 + 0.02 * k, 3200, 1400, pos); r.place(2.3, 6500, 700, look); r.up(pos, up).applyAxisAngle(a.copy(look).sub(pos).normalize(), 0.16 * Math.sin(k)); return 62;
    }, end: () => { L.sun.copy(to); if (this.p.distanceTo(to) < 9000) this.c.put(r.toWorld(a.copy(to).add(b.set(0, 14e3, 0)), V()), r.toWorld(to, V()), 200); } };
  }
  private hauling(dt: number) {
    const P = this.pull!, r = this.ring; if (this.film) return; P.update(dt); if (!P.caught) return; this.hang.x += dt; if (this.hang.x < 2.6) return; this.pull = null; this.cheer(); void r;
  }
  /** In the middle. Everybody lets off everything they have. */
  private cheer() {
    const r = this.ring, L = r.L, h = TOWNS[0]!; this.tell(DONE, true); this.snd.bells(1); this.snd.s.won(); this.bang = 16; L.turn = near(h.th - 1.05); this.off.set(0, 0, 0); for (const w of r.works) w.on.value = 1.35;
    this.film = { t: 0, secs: 15, why: 'Everybody is waving at you. You can go in a few seconds', shot: (t, pos, look, up) => {
      if (t < 5) { const k = t / 5; r.place(0.3 - 0.05 * k, 1500, 9000 + 9000 * k, pos); look.set(0, 0, 0).addScaledVector(r.place(Math.PI + 0.3, 0, 0, a), 0.1); r.up(pos, up); return 66; } if (t < 9) { const k = t - 5; r.place(h.th - 0.01, h.y - 900, 260 + 30 * k, pos); r.place(0.62, 800, 15e3 + 3000 * k, look); r.up(pos, up); return 70; } const k = (t - 9) / 6, w = -0.5 + 0.25 * k; pos.set(Math.cos(w) * 205e3, 92e3 - 20e3 * k, Math.sin(w) * 205e3); look.set(0, -6e3, 0); up.set(0, 1, 0); return 58;
    }, end: () => { this.gossip('over'); this.c.finish(); const p = r.place(h.th - 0.06, riverY(h.th - 0.06), 900, V()); this.c.put(r.toWorld(p, V()), r.toWorld(r.place(h.th + 0.02, riverY(h.th), 700, a), V()), 300, true); } };
  }

  // ---- the sun, the shades, the sea and the small airships
  private world(dt: number) {
    const r = this.ring, L = r.L, over = this.over, w = L.u.uWave!.value as THREE.Vector4, n = this.lit; if (!this.pull && !(this.film && this.at === 'over')) { this.off.set(over ? 0 : OFF[n]!, over ? 0 : 1300, 0); L.sun.lerp(this.off, damp(0.25, dt)); }
    // Nobody is left long in the dark, until it has been put right; then the days are eleven minutes' worth and that is that.
    const day = r.dayOf(this.p), base = (Math.PI * 2) / 3 / DAY; if (!this.film) L.turn = near(L.turn + dt * base * (over ? 1 : day < 0.5 ? (this.flood || this.job?.busy ? 9 : 4) : 0.5)); if (over && this.film) L.turn += dt * base;
    // The sea leans, more with every engine, and the ground with it now and then.
    const tip = this.pull ? 1 : 0, calm = over || this.film?.why.startsWith('Every'); this.lean += ((calm ? 2 : [5, 9, 14, 20, 26][n]! + tip * 120) - this.lean) * damp(tip ? 0.5 : 0.35, dt); w.set(this.lean, this.age * (tip ? 0.14 : 0.05), calm ? 2 : Math.max(3 + n * 2 + tip * 22, w.z * Math.exp(-dt * 0.5)), tip * 40 * Math.sin(this.age * 0.4));
    if (!over && !this.film && r.inside > 0.5 && (this.next -= dt) < 0) { this.next = this.pull ? 13 : 75 - n * 9; this.quake(0.25 + n * 0.1 + tip * 0.3); if (!this.pull && !this.lines.length && n > 0) this.tell([TOWNS[(Math.floor(this.age) * 7) % TOWNS.length]!.name, QUAKE[Math.floor(this.age) % QUAKE.length]!, 3.5]); }
    for (let i = 0; i < 4; i++) { const o = r.works[i]!.on, to = this.c.has(ENGINES[i]!.id) ? (over ? 0.72 : this.pull ? 0.8 + 0.3 * Math.sin(this.age * (3 + i)) : 0.95) : 0; if (to) o.value += (to - o.value) * damp(0.9, dt); } if (this.c.has('fans')) for (let i = 0; i < 3; i++) r.works[1]!.fans[i]!.rotation.z += dt * (i === 1 ? -5 : 5);
    r.sun.hot.value += ((this.pull ? 0.7 : over ? 0 : 0.15 + n * 0.08) - r.sun.hot.value) * damp(0.6, dt);
    this.up += ((this.pull && (!this.film || this.film.t > 3) ? 1 : 0) - this.up) * damp(0.3, dt); const N = this.fleet.length; r.ropes.begin();
    for (let i = 0; i < N; i++) { const q = this.fleet[i]!, hauling = this.pull && !this.film; this.berth(i, a); if (this.pull) { this.pull.post(i, N, this.age, b); const k = smoothstep(0, 1, clamp(this.up * 1.6 - (i % 9) * 0.06, 0, 1)); a.lerp(b, k); q.copy(a); if (hauling && k > 0.97) { this.pull.ring(i % 8, e); const near_ = b.copy(e).sub(q).lengthSq(); if (near_ < 1.5e8) r.ropes.add(q, e, 60, 5); } } else q.lerp(a, damp(0.12, dt)); const th = Math.atan2(q.z, q.x); r.things.fleet.place[i * 4 + 3] = (1.3 + ((i * 7) % 10) * 0.09) * (1 + 1.1 * this.up); r.things.hang(i, th, q.y, R - Math.hypot(q.x, q.z), i % 2 ? -Math.PI / 2 : Math.PI / 2); }
    r.things.fleet.send(); if (this.pull?.on) r.ropes.add(this.p, this.pull.ring(this.pull.eye, a), 40, 5); if (this.over) this.lapper.hoop((p, q, s, w) => r.ropes.add(p, q, s, w)); if (this.job instanceof Tow) this.job.rope((p, q, s) => r.ropes.add(p, q, s, 1.6)); r.ropes.end();
    if (this.bang > 0) { this.bang -= dt; if (Math.random() < dt * 12) { const th = Math.random() * 6.283, far = this.film && this.film.t > 9; L.into(r.place(th, (Math.random() - 0.5) * 17e3, 3000 + Math.random() * 5000, a), a); r.rockets.let_(a, far ? 9500 : 4200, Math.floor(Math.random() * 97)); if (Math.random() < 0.5) this.snd.s.tone(90 + Math.random() * 60, 40, 0.5, 0.16, { wet: 0.9 }); } }
  }

  // ---- flying in it
  private fly(dt: number, f: Flight) {
    const r = this.ring, p = this.p; if (r.inside < 0.05 || f.mode !== 'fly') return; const k = r.inside * (1 - smoothstep(7000, 15e3, this.h)); if (k <= 0) return; const axis = r.dirWorld(a.set(0, 1, 0), a), th = near(Math.atan2(p.z, p.x) - Math.atan2(this.was.z, this.was.x));
    // The ground comes up in front at the rate the nose does, so that level stays level.
    if (Math.abs(th) < 0.1) { q0.setFromAxisAngle(axis, -th * k); f.quat.premultiply(q0); f.vel.applyQuaternion(q0); }
    // And the wings find the horizon if they are let.
    if (!this.c.input.held('KeyA', 'KeyD') && !(this.pull?.on)) { const up = r.dirWorld(r.up(p, b), b), nose = d.set(0, 0, -1).applyQuaternion(f.quat), steep = Math.abs(nose.dot(up)), side = e.set(1, 0, 0).applyQuaternion(f.quat), top = a.set(0, 1, 0).applyQuaternion(f.quat), roll = Math.atan2(side.dot(up), Math.max(-1, top.dot(up))); f.quat.premultiply(q1.setFromAxisAngle(nose, clamp(roll, -1, 1) * damp(1.5, dt) * k * (1 - smoothstep(0.55, 0.92, steep)))); }
    f.quat.normalize();
  }
  /** Nobody else's lane goes through here. Those with business with the player stay. */
  private clear(dt: number) {
    if ((this.sweep -= dt) > 0 || this.c.far > 130e3) return; this.sweep = 0.4; const t = this.c.traffic, all = (t?.contacts ?? []) as unknown as readonly Ship[]; for (const s of [...all]) { if (s.fight || s.held || s.ward || s.hostile || !['lane', 'cruise', 'form', 'patrol', 'wing', 'arrive', 'depart', 'leave'].includes(s.job)) continue; const q = this.ring.toLocal(s.pos, a); if (Math.abs(q.y) < 28e3 && Math.hypot(q.x, q.z) < R + 12e3) t!.remove(s.id); }
  }
  private sweep = 0;
  private feel(dt: number, f: Flight) {
    const r = this.ring, c = this.c, p = this.p, sp = this.v.length(), air = this.air, k = air * clamp(sp / 2400, 0, 1), rad = f.perf.radius; a.set(-rad * 0.85, 0, rad * 0.35).applyQuaternion(f.quat).add(c.here); b.set(rad * 0.85, 0, rad * 0.35).applyQuaternion(f.quat).add(c.here); r.wake.update(dt, k, [r.toLocal(a, a), r.toLocal(b, b)], d, f.vel, c.cam);
    if (this.tremble > 0) { this.tremble -= dt * 0.45; if (r.inside > 0.3 && c.flying) c.shake(this.tremble * dt * 3); } if (c.flying && k > 0.15) f.shake = Math.max(f.shake, k * k * 0.16);
    const th = Math.atan2(p.z, p.x); let eng = 0, wet = 0; for (let i = 0; i < 4; i++) { if (r.works[i]!.on.value < 0.3) continue; eng = Math.max(eng, 1 - r.works[i]!.group.position.distanceTo(p) / 14e3); } for (const F of FALLS) wet = Math.max(wet, 1 - Math.hypot(near(th - F.th) * R, p.y - F.side * HALF, this.h) / 9000); this.snd.update(dt, air, sp, Math.max(0, eng), Math.max(0, wet) * r.inside, air * (1 - smoothstep(300, 1400, this.h)) * r.day);
  }
  private talk(dt: number) {
    this.quiet -= dt; while (this.news.length && this.news[0]!.at < this.age && !this.lines.length) { this.lines.push({ l: this.news.shift()!.l, at: 0 }); } this.news.sort((x, y) => x.at - y.at);
    if (this.quiet > 0 || !this.lines.length || !this.c.flying && !this.film) return; const { l } = this.lines.shift()!; this.c.shout(l[0], l[1]); this.snd.talk(l[0]); this.quiet = l[2] + 0.5;
  }

  // ---- what the game asks
  gap(p: V3) { if (!this.ready) return Infinity; const q = this.ring.toLocal(p, this.tmp); return this.props!.gap(this.ring, q, this.ring.gap(q)); }
  private tmp = V();
  knock(speed: number, n: V3) { const c = this.c, f = c.flight; f.shake = Math.min(1, f.shake + 0.4); f.throttle *= 0.6; this.snd.s.tone(120, 46, 0.5, 0.5); this.snd.s.air(900, 200, 0.5, 0.4); if (speed > 160 && this.age > this.spans) { this.spans = this.age + 1.5; c.hurt(Math.min(7, 2 + speed / 220), a.copy(f.pos).addScaledVector(n, -20)); } return true; }
  limit(p: V3) {
    if (!this.ready) return Infinity; const r = this.ring, q = r.toLocal(p, this.tmp), g = this.props!.gap(r, q, r.gap(q)), rad = Math.hypot(q.x, q.z), h = R - rad, ay = Math.abs(q.y), th = Math.atan2(q.z, q.x); let m: number;
    if (ay < HALF && h > -500) { m = 430 + 0.62 * Math.max(0, h - r.floor(th, q.y)); const off = Math.abs(q.y - riverY(th)) - riverWide(th); if (off < 500 && h < 900) m = Math.max(m, lerp(1250, 430, clamp(off / 500, 0, 1))); m = Math.min(m, this.at === 'flood' ? 6000 : 9000); if (this.lapper.run && off < 2600 && h < 1500) m = Math.max(m, 2700); } else m = Math.max(ay > HALF + 30e3 ? 1200 : 520, g * 0.4);
    const s = q.distanceTo(r.L.sun) - 5200; m = Math.min(m, Math.max(420, s * 0.4)); if (ay > HALF) for (let i = 0; i < 4; i++) { const E = ENGINES[i]!; if (Math.sign(E.side) !== Math.sign(q.y) || Math.abs(near(th - E.th)) * R > 12e3) continue; r.intoWorks(i, q, a); const out = Math.max(0, Math.hypot(Math.max(0, Math.hypot(a.x, a.y) - 500), Math.max(0, Math.abs(a.z) - ENGINE.long / 2)) - 300); m = Math.min(m, 250 + out * 0.5); }
    return Math.min(m, this.job?.limit?.(q) ?? Infinity, this.pull?.limit() ?? Infinity);
  }
  steer(_dt: number, _i: FlightInput, f: Flight) { if (!this.film) return false; f.vel.multiplyScalar(0.9); return true; }
  private back = 0;
  camera(pos: V3, quat: THREE.Quaternion, dt: number) { const F = this.film, tow = this.job instanceof Tow && this.job.busy || !!this.pull?.on; if (!F) {
      // Far enough back to see what is on the end of the rope.
      this.back += ((tow ? 1 : 0) - this.back) * damp(1.6, dt); if (this.back < 0.004) return null; const k = this.back * (this.pull ? 0.8 : 1); pos.addScaledVector(a.set(0, 0, 1).applyQuaternion(quat), 400 * k).addScaledVector(a.set(0, 1, 0).applyQuaternion(quat), 150 * k); if (!this.pull) quat.multiply(q0.setFromAxisAngle(a.set(1, 0, 0), -0.3 * k)); return 62 + 6 * k; } const at = V(), look = V(), up = V(0, 1, 0), fov = F.shot(F.t, at, look, up), r = this.ring; r.dirWorld(look.sub(at), look); r.dirWorld(up, up); r.toWorld(at, pos); lookQuat(look, up, quat); return fov; }
  get bare() { return !!this.film; } held() { return this.film?.why ?? null; } get engaged() { return !!this.film || !!this.pull || !!this.lapper.run || (!!this.job?.busy && this.ready); }
  foes(): readonly Foe[] { return this.job?.foes ?? NONE; }
  struck(id: string, damage: number, _at: V3, _s: Shot, mine: boolean) { const i = this.job?.foes.findIndex((f) => f.id === id) ?? -1, f = this.job?.foes[i]; if (!f || f.hull <= 0 || !mine) return; f.hull = Math.max(0, f.hull - damage); this.job!.struck?.(i); }
  /** Along a shot, a few strides at most. */
  wall(from: V3, dir: V3, range: number) { if (!this.ready || this.c.far > 260e3) return Infinity; let t = 0; const o = b.copy(from); for (let i = 0; i < 14; i++) { const g = this.shotGap(o); if (g < 1.5) return t; t += g; if (t > range) return Infinity; o.copy(from).addScaledVector(dir, t); } return Infinity; }
  /** Ice stops shots as somebody to be hit, not as a wall. */
  private shotGap(p: V3) { const q = this.ring.toLocal(p, this.tmp); return this.ring.gap(q); }
  chipped(at: V3) { this.c.ord.hullHit(at, d.set(0, 0, 0).clone(), 1.4); }
  act() {
    if (!this.ready || this.film) return null; const j = this.pull?.act() ?? this.job?.act?.() ?? this.lapper.act(); if (j) return j; if (this.pull || this.flood || (this.job?.busy && this.at !== 'cork')) return null;
    const t = TOWNS[0]!, q = this.ring.place(t.th, t.y, t.h, a); return this.p.distanceTo(q) < 1900 && this.v.length() < 1500 ? { label: 'Land on the green', do: () => { this.c.flight.vel.set(0, 0, 0); this.c.into((s) => new Green(s, this)); } } : null;
  }
  prompts(): [string, string][] { return this.film ? [['Space', 'Skip']] : this.pull?.prompts() ?? this.job?.prompts?.() ?? []; }
  private get green() { const t = TOWNS[0]!; return this.ring.place(t.th, t.y, t.h + 40, V()); }
  goal(): Goal | null { if (!this.ready || this.film) return null; if (this.over) return this.lapper.goal(); if (this.pull) return this.pull.goal(); if (!this.busy && !this.job?.busy) return { title: 'The Hoop', step: this.ring.inside > 0.5 ? 'Fly down to Overlook Green and press L to land. Somebody there knows what is wrong with the sun' : 'Fly in over the edge, and down to Overlook Green' }; return this.job?.goal() ?? { title: 'The Hoop', step: 'Listen to Hesper on the radio' }; }
  sights() { const out: Sight[] = []; if (!this.ready || this.film) return out; if (this.pull) this.pull.sights(out); else if (!this.busy && !this.over) { const g = this.green; out.push({ key: 'wild:ring-green', pos: this.ring.toWorld(g, V()), label: 'Overlook Green', sub: `Somebody is waving, ${this.km(g)}`, css: '#f2b96b', edge: true }); if (this.job?.busy) this.job.sights(out); } else if (this.over) { this.lapper.sights(out); if (!this.lapper.run) { const g = this.green; out.push({ key: 'wild:ring-green', pos: this.ring.toWorld(g, V()), label: 'Overlook Green', sub: this.km(g), css: '#9fe08a' }); } } else this.job?.sights(out); return out; }
  get sub() { const t = this.p, th = Math.atan2(t.z, t.x); if (!this.ready || this.ring.inside < 0.5) return 'A world on the inside of a ring'; let w = TOWNS[0]!; for (const o of TOWNS) if (Math.abs(near(o.th - th)) < Math.abs(near(w.th - th))) w = o; return `Near ${w.name}`; }
  /** Nobody is lost here. Somebody always sees where they come down. */
  spare() { const c = this.c, r = this.ring; if (!this.ready) return false; c.deals.fitout.hull = 1; c.combat.shield = c.deals.stats.shield; c.combat.rest(); if (this.pull || Math.abs(this.p.y) > HALF) { a.copy(this.p).addScaledVector(b.copy(this.p).sub(this.pull ? r.L.sun : V(this.p.x, 0, this.p.z)).normalize(), 2500); c.put(r.toWorld(a, V()), r.toWorld(this.pull ? r.L.sun : V(0, 0, 0), V()), 150, true); } else { const th = Math.atan2(this.p.z, this.p.x); c.put(r.toWorld(r.place(th, riverY(th), 1600, a), V()), r.toWorld(r.place(th + 0.04, riverY(th + 0.04), 1300, b), V()), 250, true); } c.say('Patched up', 'They saw you come down. Everybody did'); return true; }
  dispose() { this.props?.dispose(); this.ring.dispose(); this.snd.dispose(); }
}
const NONE: readonly Foe[] = [];
export default (c: WildCtx) => new Hoop(c);

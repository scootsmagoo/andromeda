import * as THREE from 'three';
import { smoothstep } from '../../../core/math';
import { patchLit } from '../../../render/lit';
import { Burst } from '../../../render/sunder';
import type { Shot } from '../../../render/ordnance';
import { CORE, DEEP, GONE, HIS, MOONS, MOTORS, SLANT, TRENCH, YOURS, slatAt } from '../../../universe/capital/moons/plan';
import { DOMINION } from '../../../universe/civ';
import type { Foe } from '../../combat';
import { lookQuat, type Flight, type FlightInput } from '../../flight';
import type { WildCtx } from '../../wilds/kit';
import { crash, ping, roar, thud } from '../../strange/office/sound';
import { MoonThing, pick, type Triad } from './triad';
import { THRALE } from './words';

type V3 = THREE.Vector3;
type Stage = 'idle' | 'trench' | 'open' | 'clasps' | 'duel' | 'core' | 'flee' | 'end' | 'drill';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), a = V(), b = V(), d = V(), O = V(), UP = V(0, 1, 0), R = MOONS[0].r, FLOOR = R - DEEP;
const ring = (w: number, r: number, y = 0, out = V()) => out.set(Math.sin(w) * r, y, Math.cos(w) * r);
/** The way in, once the slats are open: between the second and the third of them, by the last motor. */
const GATE_LA = (slatAt(1) + slatAt(2)) / 2, GATE_A = MOTORS[3]! + 0.16, gate = (k: number, out = V()) => ring(GATE_A, Math.cos(GATE_LA) * R * k, Math.sin(GATE_LA) * R * k, out);
/** The three clasps on the core, round the side one comes to. */
const CLASPS = [[GATE_A - 0.7, 0.1], [GATE_A + 0.55, 0.62], [GATE_A + 0.6, -0.45]].map(([w, la]) => ring(w!, Math.cos(la!) * R * (CORE + 0.022), Math.sin(la!) * R * (CORE + 0.022)));
const EYE = ring(GATE_A, Math.cos(0.05) * R * (CORE + 0.01), Math.sin(0.05) * R * CORE);
/** A great deal of iron made into a window blind, and the man who flies round it. Put out from the cockpit: along the trench, in between the slats, and out again rather faster. */
export class Fitting extends MoonThing {
  stage: Stage = 'idle'; private t = 0; private l = V(); private motors: Foe[]; private guns: Foe[]; private clasps: Foe[]; private eye: Foe; private list: Foe[] = []; private gunT: number[]; private flak = 0; private told = new Set<string>(); private ace: Foe[] = []; private fuse = 0; private film = -1; private bursts: Burst[] = []; private boomT = 0; private away_ = 0; private talkT = 9; private beatT = 0; private endDir = V();
  /** Firing practice for the Paramount. */ private drill: { marks: { p: V3; hit: boolean; rock: boolean }[]; n: number; score: number; fire: number; to: V3 } | null = null; private rocks: THREE.InstancedMesh | null = null;
  constructor(triad: Triad, id: 0, c: WildCtx) {
    super(triad, id, c); const foe = (k: string, name: string, kind: string, hull: number, radius: number, p: V3): Foe => ({ id: `wild:fit-${k}`, name, kind, pos: this.look.globe(p), vel: V(), radius, side: DOMINION, hull, hullMax: hull, shield: 0, shieldMax: 0, hostile: true }), put = (o: Foe, p: V3) => { this.seat.set(o, p); return o; };
    this.motors = MOTORS.map((w, i) => put(foe(`motor${i}`, 'Tilt motor', 'Holds the slats shut', 150, 330, ring(w, FLOOR + 480)), ring(w, FLOOR + 480)));
    this.guns = MOTORS.flatMap((w, i) => [-0.27, -0.13].map((k, j) => { const p = ring(w + k, FLOOR + 260, (j ? 1 : -1) * 520); return put(foe(`gun${i}${j}`, 'Trench gun', 'Gun', 46, 130, p), p); })); this.gunT = this.guns.map((_, i) => 1 + (i % 3) * 0.5);
    this.clasps = CLASPS.map((p, i) => put(foe(`clasp${i}`, 'Core clasp', 'Keeps the core shut', 340, 620, p), p)); this.eye = put(foe('eye', 'The core', 'Open', 420, 1500, EYE), EYE);
    if (this.state_ === GONE) this.stage = 'end';
  }
  private seat = new Map<Foe, V3>();
  override get busy() { return !['idle', 'end'].includes(this.stage) || this.film >= 0; }
  override get sub() { const s = this.stage; return s === 'trench' ? 'In the trench' : s === 'open' ? 'The slats are open' : s === 'clasps' || s === 'duel' || s === 'core' ? 'Between the slats' : s === 'flee' ? 'Get out' : s === 'drill' ? 'Gunnery practice' : super.sub; }
  override foes() { return this.list; }
  private once(k: string, line: string) { if (this.told.has(k)) return; this.told.add(k); this.say(line); }
  private go(s: Stage) { this.stage = s; this.t = 0; this.list = s === 'trench' ? [...this.motors, ...this.guns] : s === 'clasps' ? this.clasps : s === 'core' ? [this.eye] : []; }
  private begin() {
    for (const o of [...this.motors, ...this.guns, ...this.clasps, this.eye]) o.hull = o.hullMax; this.told.clear(); this.go('trench'); this.talkT = 7; this.say(pick(THRALE.trench)); this.c.announce('The trench', 'Shoot out the four tilt motors. Stay low: the flak above cannot reach down here.', 6); roar(this.c.audio.desk, 0.5); this.look.alarm = 1;
  }

  protected step(dt: number, c: WildCtx) {
    this.t += dt; const L = this.look, l = L.local(c.here, this.l), q = Math.hypot(l.x, l.z), his = this.state_ === HIS; for (const [o, p] of this.seat) L.globe(p, o.pos);
    this.bursts = this.bursts.filter((x) => { x.update(dt, c.time); const on = x.age < x.long; if (!on) x.dispose(); return on; }); const S = this.stage;
    // Shut towards the city, which would otherwise see straight through it from below.
    const want = S === 'idle' || S === 'trench' || S === 'drill' ? SLANT.rest + 0.05 * Math.sin(c.time * 0.15) + (SLANT.shut - SLANT.rest) * Math.min(1, L.pale) : SLANT.wide; if (L.broken < 0.5) L.tilt += (want - L.tilt) * (1 - Math.exp(-dt * 0.55));
    if (!this.triadGun) L.alarm = S === 'idle' || S === 'end' || S === 'drill' ? 0 : 1;
    // Lamps on what there is to shoot, so that it can be found.
    for (const o of this.list) if (o.hull > 0) { const p = this.seat.get(o)!; const big = o.radius > 200, k = 0.6 + 0.4 * Math.sin(c.time * 7 + p.x); L.spots.push([p.x, p.y, p.z, big ? 1500 : 520, 9 * k, 1.5 * k, 0.5 * k, 0]); }
    if (this.film >= 0) { this.watch(dt, c); return; } if (!his && S !== 'drill') return;
    const inside = Math.abs(l.y) < TRENCH * 1.15 && q < R + 250 && q > FLOOR - 50;
    if (S === 'idle') { if (inside && c.flying) this.begin(); return; }
    if (S === 'drill') { this.practise(dt, c); return; }
    if (c.far > this.def.r * 3.2 && S !== 'flee') { this.go('idle'); this.say(THRALE.gone); return; }
    this.talkT -= dt; if (S === 'trench') this.trench(dt, c, l, q, inside);
    else if (S === 'open') { if (l.length() < R * 0.86) { this.go('clasps'); this.say(THRALE.inside); c.announce('Between the slats', 'Three clasps hold the core shut. Shoot them off.', 6); this.talkT = 14; } else if (this.talkT < 0) { this.talkT = 15; this.say(pick(THRALE.open)); } }
    else if (S === 'clasps') { this.shots(dt, c, this.clasps, 2.4, 11000, 1900, 6); if (this.clasps.every((o) => o.hull <= 0)) this.challenge(c); else if (this.talkT < 0) { this.talkT = 17; this.say(pick(THRALE.clasps)); } }
    else if (S === 'duel') { const A = this.ace[0], up = this.ace.filter((o) => o.hull > 0 && !o.adrift); if (this.t > 1.5 && (!up.length || !A || (A.hull <= 0 || A.adrift || A.hull < A.hullMax * 0.12))) { for (const o of up) c.traffic?.hurt(o.id, 9999, 'moon', o.pos.clone(), 'lance'); this.ace = []; this.eye.hull = this.eye.hullMax; this.go('core'); this.say(THRALE.beaten); this.after(5, () => this.say(THRALE.offer)); c.say('The core is open', 'Nobody is guarding it. You have as long as you like.'); } else if (this.talkT < 0) { this.talkT = 11; this.say(pick(THRALE.duel)); } }
    else if (S === 'core') { L.charge = 0.5 + 0.2 * Math.sin(c.time * 3); if (this.eye.hull <= 0) { this.go('flee'); this.fuse = 75; roar(c.audio.desk, 1.4); thud(c.audio.desk, 1); c.shake(1.3); this.boom(this.seat.get(this.eye)!, 2600, c); this.say(THRALE.flee); c.announce('Get out', 'The core is going. Out between the slats, and keep going.', 5); } }
    else if (S === 'flee') {
      this.fuse -= dt; L.charge = 1; c.shake(0.12 * dt * 10); this.boomT -= dt; if (this.boomT <= 0) { this.boomT = 0.7 + Math.random() * 0.6; const p = V().copy(l).addScaledVector(d.randomDirection(), 2600 + Math.random() * 4000); this.boom(p, 300 + Math.random() * 500, c, false); }
      const beat = Math.ceil(this.fuse); if (beat !== this.beatT) { this.beatT = beat; if (beat < 11 || beat % 5 === 0) ping(c.audio.desk, beat < 11 ? 1100 : 700, 0.12, 0.15, 'square'); }
      if (l.length() > R * 1.3) this.finale(); else if (this.fuse <= 0) { c.hurt(60, L.globe(O.set(0, 0, 0), a)); O.set(0, 0, 0); this.fuse = 24; this.boom(V().copy(l).multiplyScalar(0.96), 900, c); if (c.flying) c.say('That was the first half of it going', 'Get out. There is more.'); }
    }
  }
  private get triadGun() { return this.look.charge > 0 && this.stage === 'idle'; }
  private trench(dt: number, c: WildCtx, l: V3, q: number, inside: boolean) {
    this.shots(dt, c, this.guns, 1.5, 4200, 1500, 3); const left = this.motors.filter((o) => o.hull > 0).length;
    if (!inside && q > R + 250 && l.length() < R * 1.5) { this.flak -= dt; if (this.flak <= 0) { this.flak = 0.55; const p = L_(this.look, V().copy(l).addScaledVector(d.randomDirection(), 420)); c.ord.blast(p, c.flight.vel, 60, 0.6); if (this.away_ > 2.5) c.hurt(3.5, p); } this.away_ += dt; if (this.away_ > 1) this.once('flak', THRALE.flak); } else this.away_ = Math.max(0, this.away_ - dt * 2);
    if (this.talkT < 0) { this.talkT = 13; this.say(THRALE.motors[Math.min(3, 4 - left)]!); }
    if (!left) { this.go('open'); this.talkT = 6; roar(c.audio.desk, 1.3); c.shake(1); this.say(THRALE.tilt); c.announce('The slats are open', 'Go in between them.', 5); for (const g of this.guns) g.hull = 0; }
  }
  /** Whoever can see the player shoots at where they are going to be. Slow, red, and easy to see coming. */
  private shots(dt: number, c: WildCtx, from: Foe[], every: number, reach: number, speed: number, hurt: number) {
    if (!c.flying) return; from.forEach((o, i) => { if (o.hull <= 0) return; const far = o.pos.distanceTo(c.here); this.gunT[i] = (this.gunT[i] ?? 1) - dt; if (far > reach || far < 250 || this.gunT[i]! > 0) return; this.gunT[i] = every * (0.8 + Math.random() * 0.5); const t = far / speed, aim = a.copy(c.here).addScaledVector(c.flight.vel, t * 0.92).sub(o.pos).normalize(); for (let k = 0; k < 2; k++) c.ord.fire({ by: o.id, side: DOMINION, kind: 'cannon', css: '#ff5240', pos: b.copy(o.pos).addScaledVector(aim, o.radius + 20 + k * 60), vel: O, dir: d.copy(aim).addScaledVector(V().randomDirection(), 0.012), damage: hurt, range: reach * 1.3, speed }); });
  }
  private challenge(c: WildCtx) {
    this.go('duel'); this.talkT = 8; const at = this.look.globe(gate(0.72), V()); this.say(THRALE.challenge); c.announce('Group Captain Thrale', 'He has come to see to it himself.', 5);
    this.ace = (c.traffic?.raise({ faction: DOMINION, classes: c.world.least ? ['interceptor', 'interceptor'] : ['interceptor', 'interceptor', 'interceptor'], at, from: 'here', against: 'player', name: 'Group Captain Thrale', title: 'Group Captain Thrale', skill: [2, 1] }) ?? []) as unknown as Foe[];
  }
  private boom(p: V3, size: number, c: WildCtx, grand = false) { const at = this.look.globe(p, V()); if (size > 1500 || grand) { this.bursts.push(new Burst(c.world, at, size, this.look.glow.clone(), grand)); } else c.ord.explode(at, V(), Math.min(size * 0.5, 240)); thud(c.audio.desk, 0.5); }
  override struck(id: string, n: number, _at: V3, _s: Shot, mine: boolean) {
    const o = this.list.find((x) => x.id === id); if (!o || !mine || o.hull <= 0) return; o.hull = Math.max(0, o.hull - n); if (o.hull > 0) return; const p = this.seat.get(o)!, big = o.radius > 200; this.boom(p, big ? 420 : 110, this.c); if (big) { this.c.shake(0.6); crash(this.c.audio.desk, 0.25); }
    if (this.motors.includes(o)) { const left = this.motors.filter((x) => x.hull > 0).length; if (left) this.c.say('Tilt motor out', left === 1 ? 'One to go, further along the trench' : `${left} to go, further along the trench`); this.talkT = Math.min(this.talkT, 1.5); } else if (this.clasps.includes(o)) { const left = this.clasps.filter((x) => x.hull > 0).length; if (left) this.c.say('Clasp off', `${left} to go`); }
  }
  /** Out, and turned round to look. */
  private finale() { this.film = 0; this.endDir.copy(this.l).normalize(); this.boomT = 0; this.stage = 'end'; this.list = []; this.hushDue(); this.say(THRALE.out); }
  private watch(dt: number, c: WildCtx) {
    const T = (this.film += dt), L = this.look; L.charge = T < 4 ? 1 : 0; L.alarm = T < 4 ? 1 : 0; this.boomT -= dt; if (T < 8 && this.boomT <= 0) { this.boomT = 0.5; this.boom(a.randomDirection().multiplyScalar(R * (0.3 + 0.7 * Math.random())).clone(), T < 3 ? 1600 + Math.random() * 1800 : 3000, c); }
    if (T > 3 && L.broken === 0) { L.broken = 0.001; this.boom(V(), R * 0.42, c, true); roar(c.audio.desk, 1.6); c.shake(1.2); this.settleAs(GONE, 'moons.fitting', 'One of the moons has come apart over the city. People came out to look.'); }
    if (L.broken > 0) L.broken = Math.min(1, 0.02 + 0.98 * smoothstep(0, 1, 1 - Math.exp(-(T - 3) * 0.28)) ); if (T > 4) L.power = 0.02;
    if (T > 15) { this.film = -1; L.broken = 1; L.charge = 0; c.pay(9000, 'Scrap, and the gratitude of a street or two'); this.after(3, () => this.say(THRALE.after)); }
  }
  camera(pos: V3, quat: THREE.Quaternion): number | null {
    if (this.film < 0) return null; const T = this.film, w = smoothstep(0, 7, T), e = this.endDir, side = a.crossVectors(e, UP).normalize(); d.copy(e).multiplyScalar(R * (1.45 + 1.9 * w)).addScaledVector(side, R * (0.15 + 0.5 * w)); d.y += R * 0.35 * w; this.look.globe(d, pos); lookQuat(b.copy(this.look.centre).sub(pos), d.copy(UP).applyQuaternion(this.look.quat), quat); return 62;
  }
  override steer(dt: number, _i: FlightInput, f: Flight): boolean { if (this.film < 0) return false; const out = a.copy(f.pos).sub(this.look.centre), far = out.length(); out.divideScalar(far); f.vel.copy(out).multiplyScalar(far < R * 3.1 ? 5200 : 200); f.pos.addScaledVector(f.vel, dt); lookQuat(b.copy(this.look.centre).sub(f.pos), UP, f.quat); return true; }
  held() { return this.film >= 0 ? 'Watch. It is nearly over.' : null; }
  override limit(p: V3) { const s = this.stage; if (s === 'trench') return 620; if (s === 'open') return Math.max(620, this.gap(p) * 0.3); if (s === 'clasps' || s === 'duel' || s === 'core' || s === 'flee') return Math.max(780, Math.min(2200, this.gap(p) * 0.3)); return super.limit(p); }
  spare(): boolean {
    const s = this.stage; if (s === 'end' && this.film < 0) return false; const c = this.c; c.deals.fitout.hull = 1; c.combat.shield = c.deals.stats.shield; if (!this.busy || s === 'drill') { if (s === 'idle') return false; return true; } if (this.film >= 0) return true;
    c.ord.explode(c.flight.pos.clone(), V(), 24); c.ord.still(c.flight.pos, 2e4, 'player'); this.away_ = 0; this.flak = 3; this.gunT = this.gunT.map(() => 4); const G = (p: V3) => this.look.globe(p, V());
    if (s === 'trench') { const m = this.motors.findIndex((o) => o.hull > 0), w = MOTORS[Math.max(0, m)]! - 0.24; c.put(G(ring(w, FLOOR + 1300)), G(ring(w + 0.1, FLOOR + 1250)), 420, true, a.copy(ring(w, 1)).applyQuaternion(this.look.quat).clone()); } else if (s === 'open') c.put(G(gate(1.14)), G(gate(0.6)), 300, true); else c.put(G(gate(0.78)), G(EYE), 300, true);
    if (s === 'flee') this.fuse = 60; if (s === 'duel') { for (const o of this.ace) if (o.hull > 0) o.pos.copy(G(gate(0.5, V()).add(V(0, 4000, 0)))); } c.combat.rest(); this.after(0.8, () => { this.say(pick(THRALE.down)); c.say('Your ship gave out', 'It has been patched up. You are back at the start of this part'); }); return true;
  }
  override goal() {
    const s = this.stage, n = (l: Foe[]) => l.filter((o) => o.hull > 0).length, T = this.def.name; if (this.state_ !== HIS && s !== 'drill') return null;
    if (s === 'trench') return { title: T, step: `Follow the trench and shoot out the tilt motors. ${n(this.motors)} left.` }; if (s === 'open') return { title: T, step: 'Fly in between the slats, where the marker is.' }; if (s === 'clasps') return { title: T, step: `Shoot the clasps off the core. ${n(this.clasps)} left.` }; if (s === 'duel') return { title: T, step: 'Beat Group Captain Thrale.' }; if (s === 'core') return { title: T, step: 'Shoot the open core, then be ready to leave.' }; if (s === 'flee') return { title: T, step: `Get out between the slats. ${Math.max(0, Math.ceil(this.fuse))} seconds.` };
    if (s === 'drill' && this.drill) return { title: 'Gunnery practice', step: this.drill.fire > 0 ? 'Stand clear of the line.' : `Fly up to a target and mark it with G. ${this.drill.marks.filter((m) => !m.hit).length} left.` }; return this.R.side !== 'regime' && this.R.his && this.c.within ? { title: T, step: 'Fly down into the trench at its waist to put its slats out of order.' } : null;
  }
  override sights() {
    const out = super.sights(), s = this.stage, G = (p: V3) => this.look.globe(p, V()); if (s === 'idle' && this.state_ === HIS && this.c.within && this.R.side !== 'regime') { const p = ring(MOTORS[0]! - 0.34, R - 900); out.push({ key: 'fit-in', pos: G(p), label: 'The trench', sub: 'The way down', css: '#ffb45c', edge: true }); }
    if (s === 'trench') { const o = this.motors.find((x) => x.hull > 0); if (o) out.push({ key: o.id, pos: o.pos, label: 'Tilt motor', sub: `${(o.pos.distanceTo(this.c.here) / 1000).toFixed(1)} km`, css: '#ff8a5c', edge: true }); } if (s === 'open') out.push({ key: 'fit-gate', pos: G(gate(0.98)), label: 'In here', css: '#ffb45c', edge: true }); if (s === 'clasps') for (const o of this.clasps) if (o.hull > 0) out.push({ key: o.id, pos: o.pos, label: 'Clasp', css: '#ff8a5c', edge: true }); if (s === 'core') out.push({ key: 'fit-eye', pos: this.eye.pos, label: 'The core', css: '#ff8a5c', edge: true });
    if (s === 'flee') { const l = this.l, la = [1, 2, 3].map((i) => (slatAt(i) + slatAt(i + 1)) / 2), w = Math.atan2(l.x, l.z), now = Math.atan2(Math.abs(l.y), Math.hypot(l.x, l.z)), k = la.reduce((x, y) => (Math.abs(y - now) < Math.abs(x - now) ? y : x)), sy = l.y < 0 ? -1 : 1; out.push({ key: 'fit-out', pos: G(ring(w, Math.cos(k) * R * 1.02, Math.sin(k) * R * 1.02 * sy)), label: 'Out', css: '#9ff0c0', edge: true }); }
    if (s === 'drill' && this.drill) for (const [i, m] of this.drill.marks.entries()) if (!m.hit) out.push({ key: `drill${i}`, pos: m.p, label: m.rock ? 'Target' : 'A lift ship', sub: `${(m.p.distanceTo(this.c.here) / 1000).toFixed(0)} km`, css: m.rock ? '#ffd07a' : '#9fc4e8', edge: true }); return out;
  }
  override prompts(): [string, string][] { if (this.stage === 'drill' && this.drill && this.drill.fire <= 0 && this.close(this.c)) return [['G', 'Mark it for the gun']]; return super.prompts(); }

  // ------------------------------------------------------------ talking, and working for him

  hail() {
    const R = this.R, s = this.state_; if (s === YOURS) { this.talk(pick(THRALE.mine), [...(R.side === 'regime' && !R.end ? [['I am here for the gunnery practice', () => { this.bye(); this.startDrill(); }, 'For the Paramount'] as [string, () => void, string]] : []), ['Tell me about your moustache', () => this.talk(THRALE.moustache, [['It suits him', null]])], ['Carry on, Group Captain', null]]); return; } if (s !== HIS) { this.talk(THRALE.after, [['Goodbye', null]]); return; } const met = R.did('moons.thrale'); R.do('moons.thrale');
    this.talk(met ? pick(THRALE.again) : THRALE.hello, [
      ['What does a Group Captain do up here?', () => this.talk(THRALE.what, [['And the slats?', () => this.talk(THRALE.slats, [['What tilts them?', () => this.talk(THRALE.tiltTalk, [['Good to know', null]])], ['Goodbye', null]])], ['Goodbye', null]])],
      ['Tell me about your moustache', () => this.talk(THRALE.moustache, [['It suits him', null]])],
      ...(R.side === 'regime' ? [['I am here for the gunnery practice', () => { this.bye(); this.startDrill(); }, 'For the Paramount'] as [string, () => void, string]] : []),
      ...(R.side !== 'regime' ? [['I am going to break your blind', () => { this.talk(THRALE.dare, [['We will see', null]]); }] as [string, () => void]] : []), ['Goodbye', null],
    ]);
  }
  /** Six things on the chart a long way from anybody: four are rocks, and two are not. */
  private startDrill() {
    const c = this.c, out = a.copy(this.look.centre).sub(this.triad.hang.body.pos).normalize().clone(), side = V().crossVectors(out, UP).normalize(), up = V().crossVectors(side, out); this.go('drill');
    const marks = Array.from({ length: 6 }, (_, i) => { const w = (i / 6) * Math.PI * 2 + 0.4; return { p: this.look.centre.clone().addScaledVector(out, 88e3 + (i % 3) * 9e3).addScaledVector(side, Math.cos(w) * 24e3).addScaledVector(up, Math.sin(w) * 17e3), hit: false, rock: i % 3 !== 1 }; }); this.drill = { marks, n: 0, score: 0, fire: 0, to: V() };
    const g = new THREE.DodecahedronGeometry(1, 1), P = g.getAttribute('position'); for (let i = 0; i < P.count; i++) { const k = 0.8 + 0.35 * Math.abs(Math.sin(P.getX(i) * 7 + P.getY(i) * 5 + P.getZ(i) * 9)); P.setXYZ(i, P.getX(i) * k, P.getY(i) * k, P.getZ(i) * k); } g.computeVertexNormals();
    this.rocks = new THREE.InstancedMesh(g, patchLit(new THREE.MeshStandardMaterial({ color: 0x8a8078, roughness: 0.95 }), c.world.lit, { key: 'plainlit' }), 4); this.rocks.frustumCulled = false; c.world.scene.add(this.rocks); c.announce('Gunnery practice', 'Fly up to each target, look at it, and mark it with G if it is a rock.', 7); this.say(THRALE.drill);
  }
  private close(c: WildCtx) { return this.drill?.marks.find((m) => !m.hit && m.p.distanceTo(c.here) < 9000) ?? null; }
  private practise(dt: number, c: WildCtx) {
    const D = this.drill!, L = this.look, m = new THREE.Matrix4(); let k = 0; this.rocks!.position.copy(this.look.centre).sub(c.cam); for (const x of D.marks) if (x.rock) { const s = x.hit ? 0 : 900; this.rocks!.setMatrixAt(k++, m.makeRotationY(c.time * 0.05 + k).scale(d.set(s, s * 0.8, s * 1.1)).setPosition(a.copy(x.p).sub(this.look.centre))); } else { a.copy(x.p); L.local(a, a); L.spots.push([a.x, a.y, a.z, 700, 1.5, 2.4, 3, 1.2]); } this.rocks!.instanceMatrix.needsUpdate = true;
    if (D.fire > 0) { D.fire -= dt; L.charge = Math.min(1, 1 - D.fire / 5); if (D.fire <= 0) { L.charge = 0; roar(c.audio.desk, 1.2); c.shake(0.9); L.shot = { to: D.to, power: 1, reach: 1 }; c.ord.explode(D.to.clone(), V(), 200); this.bursts.push(new Burst(c.world, D.to.clone(), 1400, L.glow.clone(), false)); this.after(0.5, () => (L.shot!.power = 0.4)); this.after(1, () => { L.shot = null; if (D.marks.every((x) => x.hit || !x.rock)) this.endDrill(c); }); } return; }
    if (!c.flying) return; const near = this.close(c); if (near && c.input.pressed('KeyG')) { c.input.eat('KeyG'); near.hit = true; if (near.rock) { D.score++; D.fire = 5; D.to.copy(near.p); this.say(pick(THRALE.fire)); c.say('Marked', 'Five seconds. Stay out of the line.'); } else { D.n++; this.say(THRALE.lift); if (D.n > 1) this.say(THRALE.lift2); } }
    if (c.far > 2.2e5) { this.say(THRALE.gone); this.stopDrill(); }
  }
  private endDrill(c: WildCtx) { const D = this.drill!; this.stopDrill(); const n = this.R.do('moons.drill'); if (n === 1) for (const w of ['garrison', 'launch', 'palace'] as const) this.R.sway(w, 2, 'People saw the big gun go off and went home early.'); c.pay(D.n ? 900 : 1600, 'Gunnery practice'); this.talk(D.n ? THRALE.score1 : THRALE.score2, [['Thank you, sir', null]]); }
  private stopDrill() { this.drill = null; this.go('idle'); this.look.charge = 0; if (this.rocks) { this.c.world.scene.remove(this.rocks); this.rocks.geometry.dispose(); (this.rocks.material as THREE.Material).dispose(); this.rocks.dispose(); this.rocks = null; } }
  override dispose() { if (this.rocks) this.stopDrill(); for (const x of this.bursts) x.dispose(); super.dispose(); }
}
const L_ = (L: MoonThing['look'], p: V3) => L.globe(p, V());

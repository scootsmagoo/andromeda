import * as THREE from 'three';
import { clamp, damp, smoothstep } from '../../../core/math';
import { Fleet } from '../../../render/wilds/mirrors-fleet';
import { Look } from '../../../render/wilds/mirrors-look';
import { FLEET, KEYS, LILY_UP, PLACE, RELAYS, STAR, meets, pack, plateGap, segGap, targetOf, unpack, type PlaceId, type Stroke } from '../../../render/wilds/mirrors-plan';
import type { Shot } from '../../../render/ordnance';
import type { Foe } from '../../combat';
import { lookQuat, type Flight, type FlightInput } from '../../flight';
import type { WildCtx, Wonder, WonderMaker } from '../kit';
import { Battle, SIDE, type Said } from './battle';
import { Glass } from './sound';
import { CSS, DUN, DUNN, KEEPER, LOG, MISS, PRUDENCE, RECEIPT, RED, SAY } from './words';

type V3 = THREE.Vector3;
type Stage = 'town' | 'lily' | 'relay' | 'call' | 'muster' | 'sword' | 'over';
type Film = 'thaw' | 'bud' | 'wake' | 'wave' | 'end' | 'lamps';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), O = V();
const a = V(), b = V(), d = V(), e = V(), seatOff = V(), q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion();
const GOLD = [2.5, 2.0, 1.25] as const, HUES = [[2.6, 0.25, 0.2], [2.5, 0.95, 0.15], [2.2, 1.9, 0.2], [0.35, 2.1, 0.4], [0.2, 1.7, 2.1], [0.35, 0.6, 2.9], [1.6, 0.4, 2.6]] as const;
/** How far off true each big mirror hangs until somebody sees to it, radians, and which way round. */
const ASTRAY = [[0.44, 0], [0.8, 0.4], [0.7, 3.6], [0.9, 1.1], [1, 4], [0.8, 2.2], [1.05, 5.1], [0.85, 0.2]] as const;
const LEN: Record<Film, number> = { thaw: 7.5, bud: 6.5, wake: 10, wave: 6.5, end: 11, lamps: 9 };
/** How near a mirror has to be for somebody to take its reins, and how good an aim is good enough. */
const REACH = 4800, TRUE = 0.07;
const nameOf = (k: number) => { const t = KEYS[k]!.to; return typeof t === 'number' ? KEYS[t]!.name : ({ town: 'The frozen town', lily: 'The flower', prism: 'The prism', garden: 'The garden', slate: 'The Slate' } as Record<PlaceId, string>)[t]; };

class Mirrors implements Wonder {
  readonly look: Look; readonly fleet: Fleet; stage: Stage; film: { kind: Film; t: number; next?: () => void } | null = null; private voice: Glass; private c: WildCtx;
  /** Each big mirror: sent home for good, which way it is being asked to throw its light, and how far that light gets. */ readonly keys = KEYS.map((_, i) => ({ set: false, want: V(), lit: false, len: 0, hits: -1, seen: 0, held: 0, turn: 0, i }));
  private foesAll: Foe[]; private foesNow: Foe[] = []; private l = V(); private lv = V(); private now = 0; private queue: { at: number; run: () => void }[] = []; private told = new Set<string>(); private hints = new Set<string>();
  /** Holding the reins: of which mirror (8 is the flower, 9 the pen), which way the nose points, and how long. */ reins: { k: number; q: THREE.Quaternion; t: number; aim: V3; on: boolean; rx: number; ry: number } | null = null; private ride: { from: V3; to: V3; off: V3; s: number; L: number; look: V3; v: number } | null = null;
  battle: Battle | null = null; private blade = V(0, 0, 1); private tip = V(); /** How much of the whole sun there is left to ask for. */ sun = 1; private spent = false; private bladeT = 0; private power = 0;
  private hot = 0; private burnt = 0; private seat = V(); private beamNear = 0; private fan = 0; private race = -1; private raceGo = false; private creakT = 0; private lamps: { p: V3; name: string }[] = []; private lampK = 0; private strokes: Stroke[] = []; private pen: Stroke | null = null; private drill = false; private was = { pos: V(), q: new THREE.Quaternion(), fov: 60, k: 0 }; private dance = 0; private hinted = 0; private paidRead = false;

  constructor(c: WildCtx) {
    this.c = c; this.look = new Look(c.world, c.at, c.spot.seed); this.fleet = new Fleet(c.world, this.look.light, this.look.group); this.voice = new Glass(c.audio);
    this.foesAll = RELAYS.map((k) => ({ id: `wild:mirrors-vane${k}`, name: 'Lit vane', kind: KEYS[k]!.name, pos: V(), vel: V(), radius: 165, side: 79, hull: 55, hullMax: 55, shield: 0, shieldMax: 0, hostile: true }));
    this.stage = c.has('over') ? 'over' : c.has('garden') ? 'muster' : c.has('lily') ? 'relay' : c.has('town') ? 'lily' : 'town'; this.settle(true); const w = c.note('ink'); if (w) { this.strokes = unpack(w); }
  }
  /** Everything as it is when a stage begins. */
  private settle(first = false) {
    const s = this.stage, order: Stage[] = ['town', 'lily', 'relay', 'call', 'muster', 'sword', 'over'], past = (q: Stage) => order.indexOf(s) > order.indexOf(q), P = this.look.places;
    this.keys.forEach((k, i) => { k.set = i === 0 ? past('town') : i < 3 ? past('lily') : past('relay'); k.turn = k.held = 0; k.hits = -1; this.astray(i, 0, k.want); if (first || k.set) this.look.cage.keys[i]!.dir.copy(k.want); if (first && k.set) { k.seen = 1; k.lit = true; k.len = 1e5; } }); this.foesAll.forEach((f) => (f.hull = past('relay') ? 0 : f.hullMax));
    if (first) { P.town.uFrost.value = past('town') ? 0 : 1; P.lily.uOpen.value = past('lily') ? 1 : 0; P.lily.uLit.value = past('lily') ? 1 : 0.25; P.garden.uWake.value = past('relay') ? 7 : 0; P.garden.uLit.value = past('relay') ? 1 : 0.12; this.fan = past('relay') ? 1 : 0; if (past('relay')) P.menders = 99; if (s === 'over') this.glory(true); }
    P.town.uMelt.value.copy(KEYS[0]!.p).sub(PLACE.town.p).normalize(); this.choose();
  }
  /** What is changed for good: the thousand keep time, and throw a good deal more light about. */
  private glory(at_once = false) { const L = this.look; L.cage.set('ripple', PLACE.lily.p, this.now, at_once); L.glint = 0.13; L.long = 26e3; L.places.wish.copy(LILY_UP); }
  get ready() { return this.look.ready && this.fleet.ready; }
  get calm() { return true; }
  get engaged() { return this.stage !== 'over' || !!this.reins || !!this.film || this.race >= 0; }
  get bare() { return !!this.reins || !!this.film; }
  get sub() { return this.stage === 'over' ? 'You are the keeper' : this.stage === 'town' ? 'Nobody at the reins' : 'The light is coming back'; }
  held() { return this.film ? 'Not just now' : this.battle ? 'Dunn & Dunn are in the way. Let go of the reins first' : null; }
  private say(key: string, who: string, line: string, again = false) { if (!again && this.told.has(key)) return; this.told.add(key); this.c.shout(who, line); this.voice.talk(line, who === DUNN ? 118 : who === MISS ? 232 : 196); }
  private after(s: number, run: () => void) { this.queue.push({ at: this.now + s, run }); }
  private hint(k: string, t: string, s = '') { if (this.hints.has(k)) return; this.hints.add(k); this.c.say(t, s); }
  private W(p: V3, out = V()) { return out.copy(p).add(this.c.at); }
  private choose() { this.foesNow.length = 0; if (this.stage === 'relay' || this.race >= 0) for (const f of this.foesAll) if (f.hull > 0) this.foesNow.push(f); }
  foes() { return this.foesNow; }
  /** Which way a mirror hangs by itself: wandering round where it ought to be, never quite there. */
  private astray(i: number, t: number, out: V3) { out.copy(targetOf(i)).sub(KEYS[i]!.p).normalize(); if (this.keys[i]!.set) return out; const [w, s] = ASTRAY[i]!; a.set(Math.sin(s), Math.cos(s * 1.7), Math.cos(s)).cross(out).normalize(); return out.applyAxisAngle(a, w + 0.07 * Math.sin(t * 0.17 + s)); }

  // ------------------------------------------------------------ light, going where it is sent

  private light(dt: number) {
    const C = this.look.cage, L = this.look.light; let lock = false; this.beamNear = 0; let inside = false;
    for (let i = 0; i < KEYS.length; i++) {
      const k = this.keys[i]!, g = C.keys[i]!, K = KEYS[i]!, mine = this.reins?.k === i; if (mine) k.want.copy(this.reins!.aim); else if (k.set) k.want.copy(targetOf(i)).sub(K.p).normalize(); else if (!k.held) this.astray(i, this.now, k.want);
      // So much glass does not stop or start at once.
      const w = g.dir.angleTo(k.want); if (w > 1e-5) { const rate = mine ? clamp(w * 3.4, 0.02, 1.25) : clamp(w * 1.6, 0.012, 1.1), f = Math.min(1, (rate * dt) / w); a.copy(k.want); if (w > 3) a.x += 0.1; g.dir.lerp(a, f).normalize(); k.turn = rate; if (w > 0.12 && (this.creakT -= dt) < 0) { this.creakT = 0.33; if (this.l.distanceTo(K.p) < 9000 || mine) this.voice.creak(Math.min(1, w)); } } C.face(i);
      k.lit = K.from < 0 || (this.keys[K.from]!.seen > 0.15 && this.keys[K.from]!.lit); const to = targetOf(i), q = typeof K.to === 'number' ? KEYS[K.to]!.r : PLACE[K.to].r, far = meets(K.p, g.dir, to, Math.max(q * 0.8, 600)), hit = k.lit && far < Infinity;
      const was = k.seen; k.seen = clamp(k.seen + (hit ? dt * 1.5 : -dt * 2), 0, 1); if (hit && was < 0.15 && k.seen >= 0.15) { lock = true; if (!this.look.ready) lock = false; }
      if (!k.lit) { k.len = 0; continue; }
      // It is light, but a person likes to see it arrive.
      const end = far < Infinity ? far - (typeof K.to === 'number' ? 0 : q * 0.72) : this.stops(K.p, g.dir, i); k.len = Math.min(end, k.len + dt * 52e3); b.copy(K.p).addScaledVector(g.dir, k.len); const hitK = hit && k.len >= end - 1, f = i > 2 ? 0.85 : 1, r1 = far < Infinity ? 430 : 760;
      if (L.n < 15 && !(i > 0 && i < 3 && this.reins && this.reins.k >= 8)) L.add(K.p, b, K.r * 0.68, THREE.MathUtils.lerp(K.r * 0.68, r1, clamp(k.len / end, 0, 1)), GOLD[0] * f, GOLD[1] * f, GOLD[2] * f); if (!hitK) { if (k.seen > 0.1) k.seen = Math.min(k.seen, 0.14); }
      if (this.stage !== 'over' || this.race >= 0) { a.copy(this.l).sub(K.p); const z = a.dot(g.dir); if (z > 200 && z < k.len) { const o = a.addScaledVector(g.dir, -z).length(), R = THREE.MathUtils.lerp(K.r * 0.68, r1, z / Math.max(end, 1)); this.beamNear = Math.max(this.beamNear, 1 - (o - R) / 2600); if (o < R * 0.94) inside = true; } } else this.beamNear = Math.max(this.beamNear, 1 - segGap(this.l, K.p, b) / 3200);
      // Sparks and steam where it lands on ice.
    }
    if (lock) this.voice.lock(this.keys.filter((k) => k.seen >= 0.15).length); this.heat(dt, inside);
    // Seven colours, once there is anything to split.
    const on = this.keys[7]!.seen > 0.9 && this.keys[7]!.lit; this.fan = clamp(this.fan + (on ? dt * 0.28 : -dt), 0, 1); if (this.fan > 0 && this.reins?.k !== 8) { const P = PLACE.prism.p, G = PLACE.garden.p; d.subVectors(G, P).normalize(); e.crossVectors(d, UP).normalize(); b.crossVectors(e, d); for (let i = 0; i < 7 && L.n < 16; i++) { const s = (i - 3) / 3, k = clamp(this.fan * 9 - i, 0, 1); if (k <= 0) continue; const h = HUES[i]!; a.copy(P).lerp(G, 0.9 * k).addScaledVector(b, s * 1050 * k).addScaledVector(e, Math.cos(s * 2) * 200 * k); L.add(P, a, 60, 200, h[0], h[1], h[2], 0.35); } }
  }
  /** How far loose light goes before it meets something, or thins out. */
  private stops(p: V3, dir: V3, i: number) { let t = 62e3; for (const id of ['town', 'lily', 'garden', 'slate'] as const) { const m = meets(p, dir, PLACE[id].p, PLACE[id].r * 0.9); if (m < t) t = Math.max(200, m - PLACE[id].r * 0.6); } KEYS.forEach((k, j) => { if (j !== i) t = Math.min(t, meets(p, dir, k.p, k.r * 0.8)); }); return Math.min(t, meets(p, dir, O, STAR)); }
  private heat(dt: number, inside: boolean) {
    const c = this.c, on = inside && c.flying && !this.reins && !this.ride && !this.film; this.hot = clamp(this.hot + (on ? dt : -dt * 2), 0, 4); if (!on) { this.burnt = 0; return; } this.voice.alarm(dt); c.shake(dt * 1.5); this.hint('hot', 'You are in the beam', 'Fly out of the light before the hull burns'); if (this.hot > 1.1 && (this.burnt -= dt) < 0) { this.burnt = 0.4; c.hurt(5, this.W(a.copy(this.l).addScaledVector(UP, 50), a)); this.say('beam', KEEPER, SAY.beam); }
  }

  // ------------------------------------------------------------ the reins

  /** Every place worth sending a mirror's light to, as seen from it. */
  private marksFor(k: number): { p: V3; r: number }[] { const T = this.targets; T.length = 0; if (k < 8) { T.push({ p: targetOf(k), r: typeof KEYS[k]!.to === 'number' ? 900 : PLACE[KEYS[k]!.to as PlaceId].r }); } return T; }
  private targets: { p: V3; r: number }[] = [];
  take(k: number) {
    const c = this.c, f = c.flight, q = new THREE.Quaternion(); if (k < 8) { lookQuat(this.look.cage.keys[k]!.dir, Math.abs(this.look.cage.keys[k]!.dir.y) > 0.93 ? V(0, 0, 1) : UP, q); this.keys[k]!.held = 1; } else if (k === 8) lookQuat(FLEET, UP, q); else lookQuat(a.copy(PLACE.slate.p).sub(PLACE.lily.p), UP, q);
    this.was = { pos: c.cam.clone(), q: f.quat.clone(), fov: 60, k: 0 }; this.reins = { k, q, t: 0, aim: k < 8 ? this.look.cage.keys[k]!.dir.clone() : V(0, 0, -1).applyQuaternion(q), on: false, rx: 0, ry: 0 }; f.vel.set(0, 0, 0); f.throttle = 0; this.voice.ring(4, 0.14); this.voice.creak(1); if (k < 8 && !this.told.has('how')) { this.told.add('how'); c.say('You have the reins', 'Steer as you would your ship. The thin line is where the light will go'); }
  }
  drop() { const r = this.reins; if (!r) return; this.reins = null; if (r.k < 8) { const k = this.keys[r.k]!; k.held = k.seen > 0.15 || k.set ? 0 : 1; } const f = this.c.flight; f.vel.set(0, 0, 0); f.throttle = 0; this.voice.ring(1, 0.1); if (r.k === 9) this.keepInk(); if (r.k >= 8) this.c.put(this.W(a.copy(PLACE.lily.p).addScaledVector(FLEET, 3600).addScaledVector(SIDE, -2000).addScaledVector(UP, 300), V()), this.W(PLACE.lily.p, V()), 0, true); if (r.k === 8 && this.battle && !this.battle.over) { this.battle = null; if (this.drill) { this.drill = false; this.glory(); } else { this.stage = 'muster'; this.look.cage.set('drift', PLACE.lily.p, this.now); this.look.glint = 0.05; this.look.long = 15e3; } this.c.say('You let go of the reins', 'Take them again to start over'); } this.look.places.wish.copy(LILY_UP); }
  private point(dt: number, inp: FlightInput) {
    const r = this.reins!; r.t += dt; const dead = Math.hypot(inp.x, inp.y) < 0.05 ? 0 : 1, curve = (v: number) => Math.sign(v) * Math.abs(v) ** 1.5, n = a.set(0, 0, -1).applyQuaternion(r.q), pen = r.k === 9; let ease = pen ? 0.3 : 0.85; r.on = false; let best: V3 | null = null;
    if (r.k < 8) for (const t of this.marksFor(r.k)) { d.copy(t.p).sub(KEYS[r.k]!.p); const L = d.length(); d.divideScalar(L); /* As seen from the mirror, or from the seat above it: whichever looks right, is. */ const w = Math.min(n.angleTo(d), n.angleTo(b.copy(t.p).sub(this.l).normalize())); if (w < 0.3) ease = Math.min(ease, 0.3 + w * 1.8); if (w < TRUE + (t.r * 0.55) / L) { best = e.copy(d); } }
    const k = damp(dead ? 7 : 11, dt); r.rx += (-curve(inp.y) * ease * dead - r.rx) * k; r.ry += (-curve(inp.x) * ease * dead - r.ry) * k; q1.set(r.rx * dt * 0.5, r.ry * dt * 0.5, inp.roll * 0.5 * dt, 1).normalize(); r.q.multiply(q1).normalize(); n.set(0, 0, -1).applyQuaternion(r.q);
    // And it helps a little: a hand that is nearly there is drawn the rest of the way.
    if (best) { q0.setFromUnitVectors(n, best); q1.identity().slerp(q0, Math.min(1, dt * 0.8)); r.q.premultiply(q1).normalize(); }
    if (best) { if (this.look.cage.keys[r.k]!.dir.angleTo(best) < 0.01) { if (!r.on && this.keys[r.k]!.seen < 0.05) this.voice.ring(8, 0.06); } r.on = true; r.aim.copy(best); } else r.aim.copy(n);
  }
  /** Where the ship waits while somebody in it is holding the reins. */
  private seatOf(k: number, q: THREE.Quaternion, out: V3) { if (k < 8) return out.set(0, KEYS[k]!.r + 260, 260).applyQuaternion(q).add(KEYS[k]!.p); this.look.places.over(900, out); return out.add(seatOff.set(0, 400, 120).applyQuaternion(q)); }
  steer(dt: number, inp: FlightInput, f: Flight): boolean {
    if (!this.ready) return false; const F = this.film, c = this.c;
    if (this.reins) { const r = this.reins; if (!F) this.point(dt, inp); this.W(this.seatOf(r.k, r.q, this.seat), this.seat); a.copy(f.pos); f.pos.lerp(this.seat, 1 - Math.exp(-dt * (r.t < 1.2 ? 4.5 : 30))); f.vel.set(0, 0, 0); f.throttle = 0; f.quat.slerp(r.q, Math.min(1, dt * (r.t < 1 ? 4 : 14))); return true; }
    if (F) { f.vel.multiplyScalar(Math.exp(-dt * 1.2)); f.pos.addScaledVector(f.vel, dt); return true; }
    const R = this.ride; if (!R) return false; if (inp.throttleDown && R.s > 600) { this.ride = null; f.throttle = 0.4; return false; }
    R.v = Math.min(R.v + dt * 5200, 400 + 6400 * smoothstep(0, 9000, R.L - R.s)); R.s = Math.min(R.L, R.s + R.v * dt); const t = R.s / R.L, w = R.s * 0.00021; a.copy(R.to).sub(R.from).normalize(); d.copy(R.off).applyAxisAngle(a, w * 2.4); e.copy(R.from).addScaledVector(a, R.s).addScaledVector(d, 1150 + 260 * Math.sin(w * 3)); this.W(e, e); b.copy(e).sub(f.pos); f.pos.lerp(e, 1 - Math.exp(-dt * (R.s < 2500 ? 3 : 9))); f.vel.copy(a).multiplyScalar(Math.min(R.v, 3600)); b.copy(a).addScaledVector(d, -0.05 * Math.cos(w * 3)).normalize(); lookQuat(b, e.copy(d).negate().lerp(UP, 0.4).normalize(), q0); f.quat.slerp(q0, Math.min(1, dt * 3)); c.shake(dt * 0.35);
    if (t >= 1) { this.ride = null; f.vel.setLength(500); f.throttle = 0.35; lookQuat(a.copy(R.look).sub(e.copy(f.pos).sub(c.at)).normalize(), UP, q0); f.quat.copy(q0); c.say('Off the beam'); } return true;
  }
  /** Down along a beam, beside it, as fast as anything goes here. */
  private board(k: number) { const K = KEYS[k]!, to = targetOf(k), L = K.p.distanceTo(to), g = this.look.cage.keys[k]!, off = a.copy(this.l).sub(K.p); off.addScaledVector(g.dir, -off.dot(g.dir)); if (off.lengthSq() < 1e4) off.copy(UP).cross(g.dir); this.ride = { from: K.p.clone(), to: to.clone(), off: off.normalize().clone(), s: Math.max(0, a.copy(this.l).sub(K.p).dot(g.dir)), L: L - (typeof K.to === 'number' ? 1500 : PLACE[K.to].r + 1300), look: to.clone(), v: 300 }; this.voice.air(300, 2400, 2.2, 0.2, { soft: 1 }); this.voice.ring(6, 0.1); }

  // ------------------------------------------------------------ what happens when it gets there

  private tasks(dt: number) {
    const P = this.look.places, c = this.c, K = this.keys; P.town.uLit.value = 1;
    if (this.stage === 'town') { const on = K[0]!.seen > 0.9; if (on) { const was = P.town.uFrost.value; P.town.uFrost.value = Math.max(0.55, was - dt * 0.15); if (Math.floor(was * 24) !== Math.floor(P.town.uFrost.value * 24)) this.voice.crackle(); if (P.town.uFrost.value <= 0.56) { this.fix(0); c.done('town'); this.stage = 'lily'; this.roll('thaw', () => { P.town.uFrost.value = 0; c.announce('Long Kettle is awake', 'Now the flower. It takes two mirrors', 4); this.after(1, () => this.say('two', KEEPER, SAY.two)); }); this.after(3.6, () => this.say('thaw', KEEPER, SAY.thaw)); } } }
    else if (this.stage === 'lily') {
      if (K[1]!.seen > 0.9 && !K[1]!.set) { this.fix(1); c.say('The light has jumped to the High Mirror', 'Ride beside the beam, and take the reins at the top'); this.say('hop', KEEPER, SAY.hop); }
      if (K[2]!.seen > 0.9 && K[1]!.set) { P.lily.uOpen.value = Math.min(0.12, P.lily.uOpen.value + dt * 0.05); if (P.lily.uOpen.value >= 0.12) { this.fix(2); c.done('lily'); this.stage = 'relay'; this.choose(); this.roll('bud', () => { /* Round the outside, where the first of the five can be seen and there is nothing in the way. */ c.put(this.W(a.set(38e3, 9e3, 14e3), V()), this.W(KEYS[RELAYS[0]]!.p, V()), 300, true); P.lily.uOpen.value = 1; P.lily.uLit.value = 1; c.announce('The flower is open', 'Wake the garden. Shoot the lit vanes on five mirrors', 5); this.after(1, () => this.say('relay', KEEPER, SAY.relay)); }); this.after(3, () => this.say('bud', KEEPER, SAY.bud)); } }
    } else if (this.stage === 'relay' || this.race >= 0) {
      if (this.fan > 0) { const G = P.garden; if (this.race < 0) { G.uWake.value = clamp(this.fan * 9 - 1, 0, 7); G.uLit.value = Math.max(G.uLit.value, this.fan); } if (this.fan > 0.35 && this.race >= 0) this.finishRace(); else if (this.fan > 0.12 && this.race < 0 && !this.film) { c.done('garden'); this.stage = 'call'; this.choose(); this.roll('wake', () => { G.uWake.value = 7; G.uLit.value = 1; this.fan = 1; if (P.menders < 0) P.menders = 4; this.after(2.2, () => this.hail()); }); this.voice.bells(7, 0.34); this.after(2, () => this.say('garden', KEEPER, SAY.garden)); } }
    }
    // Steam off whatever was ice a moment ago.
    if (this.stage === 'town' && K[0]!.seen > 0.5 || this.film?.kind === 'thaw') { if (Math.random() < dt * 14) { a.randomDirection(); if (a.dot(P.town.uMelt.value) < 0) a.negate(); c.ord.puff(this.W(b.copy(PLACE.town.p).addScaledVector(a, 800), b), O, d.copy(a).multiplyScalar(70), 0.1, 90, 420, 3.5, 0.34, 1); } }
    if (this.stage !== 'town' && this.l.distanceTo(PLACE.town.p) < 14e3 && Math.random() < dt * 4) { a.set(0.9, 0.62, 0).multiplyScalar(300).add(d.set(0, 600, 0)).applyEuler(KETTLE); c.ord.puff(this.W(b.copy(PLACE.town.p).add(a), b), O, d.copy(a).normalize().multiplyScalar(36), 0.05, 20, 120, 3, 0.3, 1); }
  }
  private fix(i: number) { const k = this.keys[i]!; k.set = true; k.held = 0; if (this.reins?.k === i) { this.drop(); } this.look.cage.keys[i]!.dir.copy(targetOf(i)).sub(KEYS[i]!.p).normalize(); }
  struck(id: string, damage: number, _at: V3, _s: Shot, mine: boolean) {
    const n = this.foesAll.findIndex((f) => f.id === id); if (n < 0 || !mine) return; const f = this.foesAll[n]!; if (f.hull <= 0) return; f.hull = Math.max(0, f.hull - damage); this.voice.ting(1); if (f.hull > 0) return;
    const k = RELAYS[n]!; this.keys[k]!.set = true; this.c.ord.blast(f.pos, O, 46, 1); this.c.shake(0.35); this.voice.lock(n); const done = this.foesAll.filter((q) => q.hull <= 0).length; if (this.race < 0) this.say(`knock${done}`, KEEPER, SAY.knock[done - 1]!); this.choose();
  }

  // ------------------------------------------------------------ Dunn & Dunn

  private hail() {
    if (this.stage !== 'call' || this.c.talk.isOpen) return; const c = this.c, back = (s: string) => { if (this.stage !== 'call') return; c.talk.close(); this.stage = 'muster'; this.say('dun', DUNN, s, true); this.after(4.5, () => this.say('call', KEEPER, SAY.call)); this.after(9, () => { this.say('sit', KEEPER, SAY.sit); }); c.announce('They have come for the star', 'Fly to the flower and take the reins of all the mirrors', 5); };
    this.calling = true; this.voice.talk(DUN.line, 118); c.talk.open({ name: 'Mr Crispin Dunn', title: 'Dunn & Dunn, Recoveries', css: RED, radio: true, line: DUN.line, options: DUN.say.map((o) => ({ label: o.label, pick: () => back(o.back) })) }); this.answer = back;
  }
  private calling = false; private answer: ((s: string) => void) | null = null;
  private arm() { const c = this.c; this.drill = this.stage === 'over'; if (!this.drill) this.stage = 'sword'; this.battle = new Battle(this.drill, (w, n) => this.heard(w, n), (k) => { this.voice.boom(k); }, () => { this.voice.dong(); this.after(0.35, () => this.voice.shatter()); }); this.battle.time = 0; this.sun = 1; this.power = 0; this.blade.copy(FLEET); this.take(8); this.look.cage.set('lily', PLACE.lily.p, this.now); this.look.glint = 0.16; this.voice.wave(); this.roll('wave', () => { this.look.cage.set('lily', PLACE.lily.p, this.now, true); this.power = 1; this.battle!.start(1); c.say('You hold all thousand', 'Sweep the light across their ships. Hold fire for the full sun'); this.say('first', DUNN, DUN.first, true); }); this.after(3.5, () => this.say('sword', KEEPER, SAY.sword, this.drill)); }
  private heard(w: Said, n: number) {
    const c = this.c; if (w === 'burn') this.say(`burn${n}`, DUNN, DUN.burn[n % DUN.burn.length]!, true); if (w === 'second') { this.say('second', DUNN, DUN.second, true); c.say('The parasols stop ordinary light', 'Hold fire for the full sun'); } if (w === 'third') { this.say('third', DUNN, DUN.third, true); c.announce('The Extinguisher', 'Burn the four winches on its rim, then the bell itself', 5); this.voice.tone(36, 30, 4, 0.4, { soft: 1, type: 'sawtooth', wet: 1 }); } if (w === 'winch') { if (n < 4) this.say(`winch${n}`, DUNN, DUN.winch[n - 1]!, true); else c.say('It is swinging loose', 'Now burn the bell'); } if (w === 'crack') this.say('crack', DUNN, DUN.crack, true);
    if (w === 'fail') { c.shake(1); this.say('fail', DUNN, DUN.fail, true); c.say('They reached the flower', 'Once more, from the start of this wave. Burn the nearest first'); }
    if (w === 'win') this.won();
  }
  private won() {
    const c = this.c, B = this.battle!, t = Math.round(B.time), best = c.best('sword'); if (best === null || t < best) { c.setBest('sword', t); if (best !== null) c.say('Your best time yet', clock(t)); }
    if (this.drill) { this.drill = false; this.drop(); this.battle = null; this.glory(); c.announce('The drill is over', `You took ${clock(t)}`, 4); c.pay(900, 'Scrap iron'); return; }
    this.say('end', DUNN, DUN.end); this.roll('end', () => { this.stage = 'over'; this.battle = null; this.drop(); this.glory(true); c.pay(12000, 'Salvage, and three hundred years of the keeper’s wages'); c.finish(); this.after(3, () => this.say('after', KEEPER, SAY.after)); this.after(13, () => this.say('miss', MISS, PRUDENCE)); this.after(24, () => c.say('The keeper’s chair is yours', 'It is in the flower')); });
  }
  private sword(dt: number) {
    const B = this.battle, r = this.reins, L = this.look, c = this.c; if (!B) return; L.places.over(900, a); const g = V().copy(a), n = V(0, 0, -1).applyQuaternion(r?.q ?? c.flight.quat); this.seatOf(8, r?.q ?? c.flight.quat, b).addScaledVector(n, 34e3).sub(g).normalize(); const w = this.blade.angleTo(b); if (w > 1e-5) this.blade.lerp(b, Math.min(1, dt * 6.5)).normalize(); this.tip.copy(g).addScaledVector(this.blade, 115e3);
    const ask = !this.film && c.input.held('Mouse0'), full = ask && !this.spent && this.sun > 0; if (full) { this.sun -= dt / 4; if (this.sun <= 0) { this.sun = 0; this.spent = true; } } else { this.sun = Math.min(1, this.sun + dt / 4.5); if (this.spent && (this.sun > 0.45 || !ask && this.sun > 0.2)) this.spent = false; } this.bladeT -= dt; const k = this.power; if (k < 0.01) return; if (this.bladeT < 0) { this.bladeT = 0.34; this.voice.blade(full ? 1 : B.bite * 0.4); if (B.bite > 0.3) this.voice.sizzle(1); } if (full) c.shake(dt * 0.9);
    const r0 = (full ? 215 : 150) * k, r1 = full ? 1900 : 1500, h = (full ? 9 : 4.2) * k; L.light.add(g, this.tip, r0, r1, h, h * 0.84, h * 0.58, full ? 1.6 : 1); L.light.add(g, a.copy(g).addScaledVector(this.blade, 52e3), r0 * 0.4, 260, h * 1.6, h * 1.5, h * 1.25, 1.6);
    L.places.wish.copy(n).multiplyScalar(0.8).addScaledVector(LILY_UP, 0.55).normalize(); if (!this.film || this.film.kind === 'end') B.update(dt, c, g, this.tip, r0, r1, full);
  }

  // ------------------------------------------------------------ afterwards: the chair, the pen, the lamps, a race

  private chair() {
    const c = this.c, shut = (f: () => void) => () => { c.talk.close(); f(); }, best = c.best('sword'), run = c.best('run'); c.talk.open({ name: 'The keeper’s chair', title: 'All thousand reins end here', css: CSS, line: c.has('lamps') ? 'It squeaks. Out past the glass, the light goes off to every world there is.' : 'It squeaks. There is a cup on the arm of it, still warm.', options: [
      { label: this.strokes.length ? 'Write some more on the Slate' : 'Write on the Slate', note: 'The dark moon. Whatever you burn into it stays there.', pick: shut(() => { this.take(9); this.look.cage.set('lily', PLACE.lily.p, this.now); this.power = 0; c.say('Hold fire to write', 'Let go to move on. L when you have finished'); }) },
      ...(c.has('lamps') ? [] : [{ label: 'Light the lamps of the system', note: 'A beam for every world and station, for good.', pick: shut(() => this.lampsOn()) }]),
      { label: 'Race the light', note: run === null ? 'The five relays, against the clock.' : `The five relays. Your best is ${run.toFixed(1)} s.`, pick: shut(() => this.startRace()) },
      { label: 'Call a drill', note: best === null ? 'Dunn & Dunn again, and quicker.' : `Dunn & Dunn again, and quicker. Your best is ${clock(best)}.`, pick: shut(() => this.arm()) },
      { label: 'Make the mirrors dance', note: 'Shut, open, or in waves.', pick: shut(() => { this.dance = (this.dance + 1) % 3; this.look.cage.set((['ripple', 'open', 'lily'] as const)[this.dance]!, PLACE.lily.p, this.now); this.voice.wave(); }) },
      { label: 'Read the keeper’s book', pick: shut(() => c.read('The keeper’s book', LOG)) }, { label: 'Read the letter from Miss Dunn', pick: shut(() => { c.read('Dunn & Dunn', RECEIPT); if (!this.paidRead && !c.has('receipt')) { this.paidRead = true; c.done('receipt'); c.pay(2500, 'A refund, with interest'); } }) }, { label: 'Get up', pick: shut(() => {}) }] });
  }
  private keepInk() { this.pen = null; this.look.cage.set('ripple', PLACE.lily.p, this.now); let n = 0; for (const s of this.strokes) n += s.length; if (n) { this.c.setNote('ink', pack(this.strokes)); this.c.say('It is written', 'Anybody who comes here will be able to read it'); this.say('wrote', KEEPER, SAY.wrote); } else this.c.setNote('ink', ''); }
  private writing(dt: number) {
    const r = this.reins; if (!r || r.k !== 9) return; const L = this.look, c = this.c, g = L.places.over(900, V()), n = V(0, 0, -1).applyQuaternion(r.q); b.copy(PLACE.slate.p).sub(g); const far = b.length(); b.divideScalar(far);
    // The nose is kept on the moon: there is nothing else to write on.
    const w = n.angleTo(b), most = 0.19; if (w > most) { q0.setFromUnitVectors(n, d.copy(n).lerp(b, 1 - most / w).normalize()); r.q.premultiply(q0); n.set(0, 0, -1).applyQuaternion(r.q); } this.blade.lerp(n, Math.min(1, dt * 14)).normalize(); L.places.wish.copy(b).multiplyScalar(0.8).addScaledVector(LILY_UP, 0.5).normalize(); const q = L.places.touch(g, this.blade), on = c.input.held('Mouse0') && r.t > 0.5 && !!q; a.copy(g).addScaledVector(this.blade, q ? far - PLACE.slate.r * 0.9 : 60e3); const h = on ? 5 : 0.5; L.light.add(g, a, on ? 90 : 40, on ? 120 : 60, h, h * 0.85, h * 0.6, 1.4);
    if (on && q) { const s = this.pen; if (!s) { let total = 0; for (const o of this.strokes) total += o.length; if (total > 1500) { this.hint('full', 'The Slate is full', 'Press X to wipe it clean'); return; } this.pen = [q]; this.strokes.push(this.pen); L.places.mark(q, q); } else { const z = s[s.length - 1]!; if (Math.hypot(q[0] - z[0], q[1] - z[1]) > 0.011) { L.places.mark(z, q); s.push(q); this.voice.pen(); } } if (Math.random() < dt * 24) { c.ord.lamp(this.W(a, a), O, '#ffcf80', 900, 5); } } else this.pen = null;
    if (c.input.pressed('KeyX')) { c.input.eat?.('KeyX'); this.strokes = []; this.pen = null; L.places.wipe(); this.voice.crackle(); }
  }
  private lampsOn() { this.findLamps(); this.lampK = 0; this.c.done('lamps'); this.voice.chord(1.2); this.roll('lamps', () => { this.lampK = 1; this.c.pay(5000, 'From every world you can see from here'); this.say('lamps', KEEPER, SAY.lamps); }); this.lamps.forEach((_, i) => this.after(1 + (i * 6) / this.lamps.length, () => this.voice.ring(i, 0.14, 3))); }
  private findLamps() { if (this.lamps.length) return; const c = this.c, w = c.world, put = (p: V3, name: string) => { const q = p.clone().sub(c.at), L = q.length(); if (L > 200e3 && this.lamps.length < 14) this.lamps.push({ p: q.divideScalar(L), name }); }; for (const p of w.planets) put(p.pos, p.def.name); for (const s of w.sys.civ.stations) put(V(...s.pos), s.name); }
  private drawLamps(dt: number) { if (!this.c.has('lamps')) return; if (!this.lamps.length) this.findLamps(); if (this.film?.kind === 'lamps') this.lampK = clamp((this.film.t - 1) / 6.2, 0, 1); else this.lampK = Math.min(1, this.lampK + dt); const n = this.lamps.length; this.lamps.forEach((o, i) => { const k = clamp(this.lampK * (n + 1) - i, 0, 1); if (k <= 0) return; a.copy(o.p).multiplyScalar(27e3); b.copy(o.p).multiplyScalar(27e3 + 420e3 * k * k); this.look.rays.add(a, b, 620, 2600, [1, 0.82, 0.5], 0.42 * k, 0); this.look.rays.add(a, b, 110, 500, [1, 0.93, 0.8], 0.9 * k, 0); }); }
  private startRace() { const c = this.c; this.race = 0; this.raceGo = false; for (const k of RELAYS) { const o = this.keys[k]!; o.set = false; o.seen = 0; } this.fan = 0; this.foesAll.forEach((f) => (f.hull = f.hullMax)); this.choose(); const p = KEYS[3]!.p.clone().multiplyScalar(1.3).add(V(3000, 3000, 1000)); c.put(this.W(p), this.W(KEYS[3]!.p), 500, true); c.announce('Race the light', 'The clock starts when you move. Shoot all five vanes', 4); }
  private finishRace() { const c = this.c, t = this.race, best = c.best('run'), new_ = best === null || t < best; this.race = -1; this.choose(); if (new_) c.setBest('run', t); this.voice.bells(); c.announce(`${t.toFixed(1)} seconds`, new_ ? 'A new best time' : `Your best is ${best!.toFixed(1)} s`, 4); if (best === null) c.pay(1500, 'First round the relays'); }

  // ------------------------------------------------------------ pictures

  private roll(kind: Film, next?: () => void) { if (this.film) { const n = this.film.next; this.film = null; n?.(); } this.ride = null; this.film = { kind, t: 0, next }; if (kind === 'thaw') { this.voice.chord(0.7); this.after(2.2, () => this.voice.kettle()); } if (kind === 'bud') { this.voice.chord(0.9); this.voice.creak(1); this.after(1, () => this.voice.bells(8, 0.3)); } if (kind === 'end') this.voice.chord(1.2); }
  private reel(dt: number) {
    const F = this.film; if (!F) return; const P = this.look.places, c = this.c; F.t += dt; const t = F.t; if (t > 0.7 && c.input.pressed('Space', 'Enter', 'KeyL', ...(F.kind === 'wave' ? [] : ['Mouse0']))) F.t = LEN[F.kind];
    if (F.kind === 'thaw') P.town.uFrost.value = Math.max(0, 0.55 - 0.55 * smoothstep(0.2, 5, t)); if (F.kind === 'bud') { P.lily.uOpen.value = 0.12 + 0.88 * smoothstep(0.3, 5.4, t); P.lily.uLit.value = 0.25 + 0.75 * smoothstep(3, 5.5, t); } if (F.kind === 'wake') { const G = P.garden; G.uWake.value = Math.max(G.uWake.value, clamp((t - 0.4) * 2.1, 0, 7)); G.uLit.value = clamp(t / 3, 0.12, 1); if (t > 3.4 && P.menders < 0) P.menders = 0; } if (F.kind === 'wave') this.power = smoothstep(4.6, 5.4, t) * 1;
    if (F.kind === 'end') { this.power = Math.max(0, 1 - Math.max(0, t - 2.5) / 2); if (t > 5.2) { this.look.cage.set('open', PLACE.lily.p, this.now); this.look.glint = 0.1; } }
    if (F.t >= LEN[F.kind]) { this.film = null; F.next?.(); }
  }
  camera(pos: V3, quat: THREE.Quaternion, dt: number): number | null {
    const F = this.film, r = this.reins, at = (p: V3, l: V3, up = UP) => { this.W(p, pos); this.W(l, d); lookQuat(d.sub(pos), up, quat); };
    if (F) {
      const t = F.t, T = PLACE.town.p, L = PLACE.lily.p, G = PLACE.garden.p; switch (F.kind) {
        case 'thaw': { const w = 0.5 + t * 0.13, R = 3000 - 190 * t; at(a.set(Math.cos(w) * R, 900 + 60 * t, Math.sin(w) * R).add(T), b.copy(T).addScaledVector(UP, 190)); return 44; }
        case 'bud': { const w = 2.1 - t * 0.1, R = 6800 + 120 * t; at(a.set(Math.cos(w) * R, 2100 + 640 * t, Math.sin(w) * R).add(L), b.copy(L).addScaledVector(LILY_UP, 850)); return 46; }
        case 'wake': if (t < 4.6) { const w = -0.5 + t * 0.1, R = 4000 - 100 * t; at(a.set(Math.cos(w) * R, 900, Math.sin(w) * R).add(G), b.copy(G)); return 46; } { const k = t - 4.6; at(a.set(-58e3 + k * 700, 9e3 + k * 500, 30e3), b.set(-12e3, 0, 0)); return 50; }
        case 'wave': if (t < 4.5) { at(a.set(52e3 - t * 1500, 31e3 + t * 1600, 40e3), b.set(0, 13e3 + t * 1500, 4e3)); return 50; } this.chase(pos, quat); return 50;
        case 'end': if (t < 5) { const B = V().copy(L).addScaledVector(SIDE, 6200 - t * 300).addScaledVector(UP, 3000).addScaledVector(FLEET, 2000); at(B, a.copy(this.battle?.bellWas ?? FLEET)); return 36; } { const k = t - 5; at(a.set(34e3 + k * 2200, 26e3 + k * 900, 74e3 + k * 2600), b.set(0, 6e3, 0)); return 46; }
        case 'lamps': at(a.set(-60e3 + t * 3000, 34e3, 96e3 + t * 1500), b.set(0, 4e3, 0)); return 52;
      }
    }
    if (!r) { this.was.k = Math.max(0, this.was.k - dt); return null; }
    if (r.k >= 8) { this.chase(pos, quat); return r.k === 9 ? 42 : 50; }
    // From behind and over the top of the mirror, down the length of the light.
    const K = KEYS[r.k]!; a.set(0, K.r * 1.62, K.r * 3.1).applyQuaternion(r.q).add(K.p); const R = Math.min(22e3, K.p.distanceTo(targetOf(r.k))); b.set(0, 0, -R).applyQuaternion(r.q).add(K.p); e.copy(pos); q1.copy(quat); at(a, b, d.set(0, 1, 0).applyQuaternion(r.q).clone()); const k = smoothstep(0, 1.1, r.t); if (k < 1) { pos.lerpVectors(this.was.pos, pos, k); quat.slerpQuaternions(this.was.q, quat.clone(), k); } return 60;
  }
  private chase(pos: V3, quat: THREE.Quaternion) { const r = this.reins; if (!r) return; this.seatOf(8, r.q, a); const k = smoothstep(0, 1.1, r.t), s = this.c.me.radius; a.add(b.set(0, s * 1.1, s * 5.4).applyQuaternion(r.q)); this.W(a, a); if (k < 1 && !this.film) { pos.lerpVectors(this.was.pos, a, k); quat.slerpQuaternions(this.was.q, r.q, k); } else { pos.copy(a); quat.copy(r.q); } if (r.k === 8) quat.multiply(DIP); }

  // ------------------------------------------------------------ every frame

  away(dt: number, c: WildCtx) { const L = this.look; L.begin(); this.fleet.begin(); this.fleet.flush(); L.end(dt, c.time, a.copy(c.cam).sub(c.at).clone(), null); }
  update(dt: number, c: WildCtx) {
    const L = this.look; if (!this.ready) { if (L.build() && !this.fleet.ready) this.fleet.step(); if (L.ready && this.strokes.length) L.places.write(this.strokes); L.begin(); L.end(dt, c.time, this.l.copy(c.cam).sub(c.at), null); return; }
    this.now += dt; for (let i = this.queue.length - 1; i >= 0; i--) if (this.queue[i]!.at <= this.now) this.queue.splice(i, 1)[0]!.run(); this.l.copy(c.here).sub(c.at); this.lv.copy(c.flight.vel); const far = this.l.length(); if ((this.reins || this.ride) && c.flight.mode !== 'fly') { this.ride = null; if (this.reins) this.drop(); }
    L.begin(); this.fleet.begin(); this.reel(dt); this.light(dt); this.tasks(dt); this.sword(dt); this.writing(dt); this.drawLamps(dt);
    if (this.stage === 'town' && c.within && far < 52e3 && c.flying) this.say('first', KEEPER, SAY.first);
    if (this.stage === 'call' && !this.film) { if (this.calling) { if (!c.talk.isOpen) { this.calling = false; this.answer?.(DUN.none); } } else if (!this.queue.length && c.flying) this.hail(); }
    if (this.race >= 0) { if (!this.raceGo && (c.flight.vel.length() > 650 || c.input.held('KeyW'))) this.raceGo = true; if (this.raceGo) this.race += dt; if (this.race > 240 || !c.within) { this.race = -1; this.stage = 'over'; this.settle(); this.fan = 1; c.say('The race is off'); } }
    // The thin line, and a ring where it ends: this is where the light is going to be.
    const r = this.reins; if (r && r.k < 8) { const K = KEYS[r.k]!, t = targetOf(r.k), D = K.p.distanceTo(t); b.copy(K.p).addScaledVector(r.aim, D); const g = r.on ? [0.5, 1.6, 0.7] : [1.5, 1.1, 0.5]; L.rays.add(K.p, b, 14, 75, g, 2.2, 2); this.hoop(b, r.aim, r.on ? 620 : 900, g, 1); this.hoop(t, d.copy(t).sub(K.p).normalize(), (typeof KEYS[r.k]!.to === 'number' ? 1500 : PLACE[KEYS[r.k]!.to as PlaceId].r * 1.5) * (1 + 0.05 * Math.sin(this.now * 4)), [0.7, 1, 1.5], 0.8); }
    this.vanes(); if (this.battle) this.battle.draw(this.fleet); this.muster(); this.fleet.flush(); this.voice.murmur(dt, clamp(1.25 - far / 60e3, 0, 1), this.film ? 0.2 : clamp(this.beamNear, 0, 1)); L.end(dt, c.time, e.copy(c.cam).sub(c.at), c.flight.pos);
  }
  private hoop(p: V3, n: V3, R: number, col: readonly number[], k: number) { const x = V().crossVectors(Math.abs(n.y) > 0.9 ? V(1, 0, 0) : UP, n).normalize(), y = V().crossVectors(n, x), m = 24; for (let i = 0; i < m; i += 1) { if (i % 4 === 3) continue; const w = (i / m) * 6.2832 + this.now * 0.25, v = w + 6.2832 / m; a.copy(p).addScaledVector(x, Math.cos(w) * R).addScaledVector(y, Math.sin(w) * R); d.copy(p).addScaledVector(x, Math.cos(v) * R).addScaledVector(y, Math.sin(v) * R); this.look.rays.add(a, d, R * 0.05, R * 0.05, col, k * 1.6, 1); } }
  /** The lit paddles on the relays. */
  private vanes() { this.foesAll.forEach((f, n) => { const k = RELAYS[n]!, g = this.look.cage.keys[k]!; this.look.cage.corner(k, 2 * n + 0.5, 1.27, a); this.W(a, f.pos); if (f.hull <= 0 || this.stage === 'over' && this.race < 0) return; d.copy(a).sub(g.p).normalize(); q0.setFromUnitVectors(V(1, 0, 0), d); this.fleet.add('vane', a, q0, 1.25, 0, 0.4); }); }
  /** They wait where they can be seen, a long way off, in rows. */
  private muster() { if (this.stage !== 'muster' && this.stage !== 'call' && this.film?.kind !== 'wave') return; if (this.stage === 'call' && this.film) return; lookQuat(a.copy(FLEET).negate(), UP, q0); const T = V().crossVectors(FLEET, SIDE); for (let i = 0; i < 17; i++) { a.copy(PLACE.lily.p).addScaledVector(FLEET, 41e3 + (i % 3) * 2200).addScaledVector(SIDE, (i - 8) * 2500).addScaledVector(T, 900 * Math.sin(i * 2.1) - Math.abs(i - 8) * 260); this.fleet.add('cutter', a, q0, 2.7, 0, i * 0.13); } this.fleet.add('bell', a.copy(PLACE.lily.p).addScaledVector(FLEET, 56e3).addScaledVector(T, 3600), q0, 1, 0, 0.3); }

  // ------------------------------------------------------------ getting about in it

  gap(p: V3): number {
    a.copy(p).sub(this.c.at); const r2 = a.lengthSq(); if (r2 > 1.6e10) return Math.sqrt(r2) - 64e3; let g = this.look.cage.gap(e.copy(a)); a.copy(p).sub(this.c.at); g = Math.min(g, a.distanceTo(PLACE.town.p) - 800, a.distanceTo(PLACE.garden.p) - 1480, a.distanceTo(PLACE.prism.p) - 560, a.distanceTo(PLACE.slate.p) - PLACE.slate.r); const P = this.look.places, L = PLACE.lily.p, o = P.lily.uOpen.value, q = a.distanceTo(L); if (q > 6000) return Math.min(g, q - 3200);
    b.copy(L).addScaledVector(P.face, 1050); const bud = a.distanceTo(b) - 1000, z = d.copy(a).sub(L).dot(P.face), h = Math.sqrt(Math.max(0, q * q - z * z)), open = Math.min(Math.hypot(h, Math.max(0, z - 1000, -z - 400)) - 270, plateGap(a, b.copy(L).addScaledVector(P.face, h * 0.34 - 60), P.face, 1900, 90)); return Math.min(g, o < 0.5 ? bud : open);
  }
  limit(p: V3) { a.copy(p).sub(this.c.at); const far = a.length(); if (far > 62e3) return Math.max(2400, (far - 48e3) * 0.35); return clamp(280 + this.gap(p) * 0.45, 280, 2300); }
  knock(speed: number): boolean { const c = this.c, h = this.look.cage; let n = -1, m = 1e9; h.glass.forEach((g, i) => { const q = g.p.distanceToSquared(this.l); if (q < m) { m = q; n = i; } }); if (n < 0 || m > 3e6) return false; h.ping(n); this.voice.ting(1); this.voice.boom(0.25); c.shake(Math.min(0.5, speed / 900)); return true; }
  wall(from: V3, dir: V3, range: number) { const o = e.copy(from).sub(this.c.at).clone(), far = o.length(); if (far > 72e3 + range) return Infinity; let t = Infinity; const h = this.look.cage.hit(o, dir, range); if (h) t = h.t; for (const [id, r] of [['town', 640], ['prism', 380], ['slate', 7000], ['lily', 300]] as const) { const p = PLACE[id].p; d.copy(p).sub(o); const k = d.dot(dir), q = d.lengthSq() - k * k; if (q < r * r && k > 0) t = Math.min(t, Math.max(0, k - Math.sqrt(r * r - q))); } return t < range ? t : Infinity; }
  chipped(at: V3, dir: V3) { const c = this.c, h = this.look.cage.hit(e.copy(at).addScaledVector(dir, -30).sub(c.at).clone(), dir, 80); if (h) { this.look.cage.ping(h.i); this.voice.ting(clamp(1 - at.distanceTo(c.here) / 6000, 0.15, 1)); c.ord.lamp(at, O, '#fff0c0', 26, 7); if (this.hinted++ === 3 && this.stage === 'relay') this.hint('vane', 'Shoot the lit vane', 'It is on the edge of each relay mirror'); } else c.ord.hullHit(at, O, 1); }
  spare(): boolean { const c = this.c; c.deals.fitout.hull = Math.max(0.6, c.deals.fitout.hull); c.combat.shield = c.deals.stats.shield; if (this.reins || this.film) return true; c.ord.still(c.flight.pos, 9e3, 'player'); const p = this.l.clone().setLength(Math.max(this.l.length(), 30e3) + 3000); c.put(this.W(p), c.at, 200, true); c.combat.rest(); this.hot = 0; c.say('Your ship gave out', 'Somebody in Long Kettle towed you clear of the light'); return true; }

  // ------------------------------------------------------------ what to say about it

  private nearKey() { let n = -1, m = REACH; for (const k of this.keys) { const q = this.l.distanceTo(KEYS[k.i]!.p) - KEYS[k.i]!.r * 0.4; if (q < m) { m = q; n = k.i; } } return n; }
  private at_(r = 5200) { return this.l.distanceTo(PLACE.lily.p) < r; }
  act(): { label: string; do(): void } | null {
    if (this.film || !this.ready) return null; if (this.ride) return null; if (this.reins) return { label: this.reins.k === 9 ? 'Done' : 'Let go of the reins', do: () => this.drop() };
    if (this.stage === 'muster' && this.at_()) return { label: 'Take the reins of all thousand', do: () => this.arm() }; if (this.stage === 'over' && this.race < 0 && this.at_()) return { label: 'The keeper’s chair', do: () => this.chair() };
    const k = this.nearKey(); if (k < 0) return null; const o = this.keys[k]!; if (o.set && o.seen > 0.5) return { label: 'Ride beside the beam', do: () => this.board(k) }; if (o.set || k > 2 || !o.lit || (k > 0 && this.stage === 'town')) return null; return { label: 'Take the reins', do: () => this.take(k) };
  }
  prompts(): [string, string][] {
    const o: [string, string][] = []; if (this.film) return [['Space', 'Skip']]; if (this.ride) return [['S', 'Leave the beam']]; const r = this.reins; if (r?.k === 9) return [['Click', 'Write'], ['X', 'Wipe the Slate']]; if (r?.k === 8) return [['Mouse', 'Sweep the sun'], ['Click', this.spent ? 'Full sun: gathering' : `Full sun ${Math.round(this.sun * 100)}%`]]; if (r) return [['Mouse', 'Turn the mirror']]; return o;
  }
  goal() {
    const c = this.c, K = this.keys, F = this.film; if (F) return null; if (this.race >= 0) return { title: 'Race the light', step: `${this.race.toFixed(1)} s. Lit vanes left: ${this.foesNow.length}` };
    switch (this.stage) {
      case 'town': return { title: 'A town in the dark', step: this.reins ? (K[0]!.seen > 0.15 ? 'Hold it there' : 'Turn the beam onto the frozen town, in the blue ring') : K[0]!.seen > 0.15 ? 'The ice is melting' : this.nearKey() === 0 ? 'Press L to take the mirror’s reins' : 'Fly to the Morning Mirror. Its beam is missing the town' };
      case 'lily': return !K[1]!.set ? { title: 'The flower', step: this.reins ? 'Send the light up to the High Mirror, in the blue ring' : 'Fly to the Shoulder and take its reins' } : { title: 'The flower', step: this.reins ? (K[2]!.seen > 0.15 ? 'Hold it there' : 'Turn the light down onto the flower') : this.nearKey() === 2 ? 'Press L to take the mirror’s reins' : 'Ride the beam up to the High Mirror' };
      case 'relay': { const n = this.foesAll.filter((f) => f.hull > 0).length; return { title: 'The sleeping garden', step: n ? `Shoot the lit vanes on the relay mirrors: ${n} left` : 'Watch the light go' }; }
      case 'call': return { title: 'Somebody is calling', step: 'Hear what they want' };
      case 'muster': return { title: 'They have come for the star', step: this.at_() ? 'Press L to take the reins of all thousand mirrors' : 'Fly to the flower, above the cage' };
      case 'sword': { const B = this.battle; if (!B) return null; return { title: B.wave === 3 ? 'The Extinguisher' : `Dunn & Dunn: wave ${B.wave} of 3`, step: `${B.wave === 3 && B.bellAt ? (B.winches ? `Burn the winches on its rim: ${B.winches} left` : `Burn the bell: ${Math.min(99, Math.round((B.glowing / 1.15) * 100))}%`) : `Burn their ships: ${B.left} left`}. Flower ${Math.max(0, Math.round(B.bloom * 100))}%` }; }
      default: if (this.battle) { const B = this.battle; return { title: 'A drill', step: `${Math.round(B.time)} s. Ships left: ${B.left}. Flower ${Math.max(0, Math.round(B.bloom * 100))}%` }; } return this.reins ? { title: 'The Slate', step: 'Hold fire to write. L when you have finished' } : { title: 'The Thousand Mirrors', step: c.has('lamps') ? 'Ride the beams, race the light, or sit in the keeper’s chair' : 'The keeper’s chair is in the flower' };
    }
  }
  private marks: { key: string; pos: V3; label: string; sub?: string; css?: string; edge?: boolean }[] = []; private spots = Array.from({ length: 24 }, () => V());
  sights() {
    const M = this.marks, c = this.c; M.length = 0; if (!this.ready || this.film || !c.within) return M; let n = 0; const at = (key: string, p: V3, label: string, sub?: string, edge = false, css: string = CSS) => { const o = this.spots[n++]; if (o) M.push({ key: `wild:mirrors-${key}`, pos: this.W(p, o), label, sub, css, edge }); }, s = this.stage, r = this.reins, K = this.keys;
    if (r && r.k < 8) { at('to', targetOf(r.k), nameOf(r.k), K[r.k]!.seen > 0.15 ? 'Hold it there' : undefined, true, '#a8d4ff'); return M; }
    if (r?.k === 9) return M; if (this.battle) { const w = this.battle.worst(); if (w) at('foe', w.p, w.what, undefined, true, RED); return M; }
    if (this.race >= 0 || s === 'relay') { let f = -1, m = 1e9; RELAYS.forEach((k, i) => { if (this.foesAll[i]!.hull > 0 && i < m) { m = i; f = k; } }); if (f >= 0) { const o = this.foesAll[m]!; if (o !== c.combat.foe) at('vane', a.copy(o.pos).sub(c.at), 'Lit vane', KEYS[f]!.name, true); } if (this.race < 0) at('garden', PLACE.garden.p, 'The garden', 'Asleep'); return M; }
    if (s === 'town') { at('key', KEYS[0]!.p, KEYS[0]!.name, 'Take its reins', true); at('town', PLACE.town.p, 'Long Kettle', 'Frozen', false, '#a8d4ff'); }
    if (s === 'lily') { at('key', KEYS[K[1]!.set ? 2 : 1]!.p, KEYS[K[1]!.set ? 2 : 1]!.name, K[1]!.set ? 'Lit. Take its reins' : 'Take its reins', true); at('lily', PLACE.lily.p, 'The flower', 'Shut'); }
    if (s === 'muster') { at('lily', this.look.places.over(900, a), 'The flower', 'The reins of all thousand', true); at('foe', a.copy(PLACE.lily.p).addScaledVector(FLEET, 60e3), DUNN, 'Waiting', false, RED); }
    if (s === 'over') { at('lily', this.look.places.over(900, a), 'The keeper’s chair'); at('town', PLACE.town.p, 'Long Kettle'); at('garden', PLACE.garden.p, 'The garden'); at('slate', PLACE.slate.p, 'The Slate', this.strokes.length ? 'You wrote this' : undefined); if (this.lampK > 0 && this.now < 60 || this.film) for (const [i, o] of this.lamps.entries()) at(`lamp${i}`, a.copy(o.p).multiplyScalar(300e3), o.name); }
    return M;
  }
  dispose() { if (this.calling) { this.stage = 'over'; this.c.talk.close(); } this.queue.length = 0; this.film = null; this.reins = null; this.foesNow.length = 0; this.fleet.dispose(); this.look.dispose(); this.voice.dispose(); }
}
/** The sword's point is kept above everything written on the screen. */
const DIP = new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), -0.085);
const KETTLE = new THREE.Euler(0.24, 0.7, -0.2);
const clock = (t: number) => `${Math.floor(t / 60)} min ${String(Math.round(t % 60)).padStart(2, '0')} s`;
const make: WonderMaker = (c) => new Mirrors(c);
export default make;

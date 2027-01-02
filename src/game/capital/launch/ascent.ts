import * as THREE from 'three';
import { clamp, damp, smoothstep } from '../../../core/math';
import type { AndroidPose } from '../../../render/android';
import { SEATS, SHIP } from '../../../render/capital/launch-ship';
import { PAD } from '../../../universe/capital/launch/forms';
import { COUNT, FAIR, GONE, SHUT, rise } from '../../../universe/capital/launch/timetable';
import type { Gauges } from '../../../ui/hud';
import type { Ctx } from '../../field';
import { lookQuat } from '../../flight';
import type { Footing } from '../../footing';
import type { Mount, Reins } from '../../ride';
import { reignOf } from '../reign';
import { boundNow, diaryOf, had, mark } from './hook';
import type { Port } from './port';

type V3 = THREE.Vector3; const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), f = V(), u = V(), r = V(), q = new THREE.Quaternion();
/** How far off its line it may be before somebody else takes over. */
const LIMIT = 90, DOWN = 24;
/** A seat on a settler ship, all the way up: inside, or from outside it, or in the left-hand chair with the thing to be kept upright. And down again in the tender. */
export class Ascent implements Mount {
  readonly id = 'settler'; readonly carried = true; readonly pos = V(); speed = 0; private yaw = 0; private pitch = 0.05; private out = false; private stage: 'pad' | 'up' | 'top' | 'down' = 'pad'; private vx = 0; private vz = 0; private gx = 0; private gz = 0; private worst = 0; private lost = false; private asked = false; private t = 0; private from = V(); private told = new Set<string>(); over = false; private wait = 0;
  constructor(private port: Port, readonly pilot: boolean) { const s = SEATS[4]!; void s; this.place(); }
  get name() { return this.stage === 'down' ? 'The tender' : `The ${this.port.next.ship}`; } get parting() { return this.stage === 'pad' ? 'Get off again' : 'Stay in your seat'; }
  /** Looking out from where one sits. */ get inside() { return !this.out && this.stage !== 'down'; }
  private place() { const s = SEATS[4]!; /* The promenade looks along +x. */ this.port.spot(SHIP.cabin + s[1], SHIP.deck, -s[0], this.pos); }
  private once(k: string, who: string, line: string) { if (this.told.has(k)) return; this.told.add(k); this.port.c.shout(who, line); }
  drive(dt: number, k: Reins, _on: Footing, c: Ctx) {
    const wide = this.out || this.stage === 'down' ? 9 : 1.9; this.yaw = clamp(this.yaw - k.yaw, -wide, wide); this.pitch = clamp(this.pitch + k.pitch, -1.2, 1.25); this.t += dt; const s = this.port.clock;
    if (this.stage === 'pad' && s < SHUT && k.lift > 0) { this.wait += (1 - this.wait) * damp(2, dt); c.rest(dt * 26 * this.wait, true); } else this.wait = 0;
    if (this.pilot && this.stage === 'up' && !this.lost) this.fly(dt, k, s);
  }
  private fly(dt: number, k: Reins, s: number) {
    const R = this.port.rider!; const hard = smoothstep(4, 30, s) * (1 - smoothstep(GONE - 12, GONE - 4, s)); this.gx += (Math.sin(s * 0.9 + 1) * 12 + Math.sin(s * 2.1) * 7 + R.x * 0.16 - this.gx) * damp(1.6, dt); this.gz += (Math.sin(s * 0.73 + 4) * 11 + Math.sin(s * 1.9 + 2) * 7 + R.z * 0.16 - this.gz) * damp(1.6, dt);
    this.vx += (this.gx * hard - k.turn * 26) * dt; this.vz += (this.gz * hard + k.go * 26) * dt; this.vx *= 1 - damp(0.7, dt); this.vz *= 1 - damp(0.7, dt); R.x += this.vx * dt; R.z += this.vz * dt; const off = Math.hypot(R.x, R.z); this.worst = Math.max(this.worst, off);
    if (off > LIMIT * 0.6) this.once('warn', 'Captain Ostler', 'Gently. There are eight thousand cups of tea on this ship.'); if (off > LIMIT) { this.lost = true; this.port.c.audio.deny(); this.port.c.say('The autopilot has taken over', 'You were too far off the line. Hold it nearer the middle next time: the two needles should cross.'); }
  }
  /** Called by the port once the ship is where it is this frame. */
  after(dt: number) {
    const P = this.port, c = P.c, s = P.clock, was = this.stage; if (this.over) return; if (this.stage !== 'down') { this.place(); this.speed = s <= 0 ? 0 : s < GONE ? 2.2 * s + 0.0084 * s ** 3 + 0.0102 * Math.max(0, s - 14) ** 2 : 7800; }
    if (this.stage === 'pad' && s >= SHUT) { this.stage = 'up'; } if (s > SHUT && s < SHUT + 1) this.once('shut', 'Somebody behind you', 'That was the door. Was that the door?'); if (s > COUNT + 1 && s < 0) this.once('count', this.pilot ? 'Captain Ostler' : 'The child in front', this.pilot ? 'W and S for the one needle, A and D for the other. Small ones. She answers late.' : 'Nine. Eight. I can do all of them. Seven. I did them in the bath.');
    if (this.lost && P.rider) { P.rider.x *= 1 - damp(0.8, dt); P.rider.z *= 1 - damp(0.8, dt); }
    if (s > 9) this.once('a', 'The child in front', 'That is our roof! That is our ROOF!'); if (s > 27) this.once('b', 'Somebody behind you', 'You can’t even see the walls from up here. You’d think you’d see the walls.'); if (s > 47) this.once('c', 'The woman by the window', 'He said he’d wave with a red cloth. I’ve been looking at red cloths for a mile.'); if (s > 64) this.once('d', 'The child in front', 'It’s gone black. Did somebody break it?');
    if (was !== 'top' && this.stage === 'up' && s > GONE + 1) { this.stage = 'top'; this.t = 0; c.audio.whoosh(0.3); diaryOf(c).up = (diaryOf(c).up ?? 0) + 1; c.keep(); this.score(); }
    if (this.stage === 'top') { if (s > GONE + 4) this.once('e', 'Somebody behind you', 'Oh.'); if (s > GONE + 9 && !this.asked && !c.talk.isOpen) { this.asked = true; this.ask(); } if (this.asked && !c.talk.isOpen && s > GONE + 45) this.ask(); if (s > GONE + 130) this.down(); }
    if (this.stage === 'down') { const k = clamp(this.t / DOWN, 0, 1), e = 1 - (1 - k) ** 2.6, S = P.seat!, h = (1 - e) * this.from.y + 1.5 * (1 - k); S.global(this.from.x * (1 - e) + 4 * e, Math.max(P.base - PAD.top, h) + 0.4, this.from.z * (1 - e) + 54 * e, this.pos); this.speed = 9000 * (1 - k) ** 2 + 10; if (k >= 1) { this.over = true; P.done(); c.dismount(); c.audio.machine('stop', 1, 1); c.say('The tender puts you down by the fence', 'The next ship is on the board.'); } else if (k > 0.1) c.shake(dt * 1.1 * Math.sin(k * 3.14)); }
  }
  private score() {
    if (!this.pilot) return; const c = this.port.c; if (this.lost) { this.port.c.shout('Captain Ostler', 'Never mind. The machine flies it every day and nobody has ever clapped.'); return; } const clean = this.worst < 45, n = mark(c, 'flown'), pay = Math.round((clean ? 260 : 150) / Math.min(3, n)); c.deals.earn(pay); c.audio.coin(); c.say(`${pay} credits for flying the ${this.port.next.ship}`, clean ? 'Nobody spilled anything.' : 'Some tea was lost.'); c.shout('Captain Ostler', clean ? 'Up like a lamp on a string. They will think it was me.' : 'Well. We are up. It is the one thing they cannot take off us.');
  }
  private ask() {
    const P = this.port, c = P.c, b = P.next.bound, fair = b.id === FAIR.id, R = reignOf(c), close = () => c.talk.close(); this.t = 0;
    c.talk.open({ name: 'The steward', title: `On the ${P.next.ship}, a hundred kilometres up`, css: '#ffb35c', line: fair ? 'Engines are out. We are for Fairweather, which is not in my book, and I have had this book eleven years. Are you one of the eight thousand, or are you going down in the tender?' : `Engines are out. It is four weeks to ${b.name} from here. You have no papers for it. So it is the tender for you, or your own ship, if you have one that comes when it is called.`, options: [
      { label: 'Go back down in the tender', note: 'It lands by the fence', pick: () => { close(); this.down(); } },
      { label: 'Step across to your own ship', note: 'It comes up to meet you', pick: () => { close(); this.across(); } },
      ...(fair ? [{ label: 'Stay aboard, to Fairweather', note: 'On Venar IIIb. The ship takes the short way', pick: () => { close(); this.onward(); } }] : [{ label: `What is there on ${b.name}?`, pick: () => { mark(c, `truth-${b.id}`); c.talk.open({ name: 'The steward', title: P.next.ship, css: '#ffb35c', line: `${b.truth} You did not hear it from me. I have to come back and do it again on Thursday.`, options: [{ label: 'Go back down in the tender', pick: () => { close(); this.down(); } }, { label: 'Step across to your own ship', pick: () => { close(); this.across(); } }] }); } }]),
      { label: 'Stay and look for a while', pick: () => { close(); this.asked = true; } } ] }); void R; void had;
  }
  private down() { if (this.stage === 'down') return; const P = this.port; P.seat!.local(this.pos, this.from); this.stage = 'down'; this.t = 0; this.out = false; P.rider!.s = GONE; P.c.audio.whoosh(0.8); P.release(); }
  private across() {
    const P = this.port, c = P.c, B = P.body; this.over = true; const at = V().copy(this.pos).addScaledVector(V().copy(this.pos).normalize(), 400).applyQuaternion(B.quat).add(B.pos), look = V().copy(P.seat!.origin).applyQuaternion(B.quat).add(B.pos); P.done(); c.audio.confirm(); c.aloft(at, look); c.say('You are aboard your own ship', 'The settlers are waving. Most of them are waving at the city.');
  }
  private onward() { const P = this.port, c = P.c; this.over = true; P.done(); mark(c, 'went'); c.travel('f5:svillage6', 'appear'); c.announce('Fairweather', 'Nobody lived here. Now somebody does', 6); }
  camera(pos: V3, quat: THREE.Quaternion, on: Footing, _dt: number) {
    const P = this.port; if (this.stage === 'down') { u.copy(this.pos).normalize(); P.seat!.dirGlobal(f.set(0, 0, -1), f).addScaledVector(u, -f.dot(u)).normalize().applyAxisAngle(u, this.yaw); r.crossVectors(f, u).normalize(); f.applyAxisAngle(r, this.pitch - 0.35 * (1 - clamp(this.t / DOWN, 0, 1))); pos.copy(this.pos).addScaledVector(u, 1.7); }
    else if (this.out) { const far = 190 + Math.min(260, Math.max(0, P.clock) * 6); u.copy(this.pos).normalize(); P.seat!.dirGlobal(f.set(-0.25, 0, -1), f).addScaledVector(u, -f.dot(u)).normalize().applyAxisAngle(u, this.yaw); r.crossVectors(f, u).normalize(); f.applyAxisAngle(r, clamp(this.pitch - 0.08, P.up < 60 ? -0.5 : -1.2, P.up < 60 ? 0.22 : 1.1)); P.spot(0, 80, 0, pos).addScaledVector(f, -far); const h = on.height(pos), lo = on.floor(pos) + 3; if (h < lo) on.setHeight(pos, lo); }
    else { f.set(Math.cos(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), -Math.sin(this.yaw) * Math.cos(this.pitch)).applyQuaternion(P.quat); u.set(0, 1, 0).applyQuaternion(P.quat); pos.copy(this.pos).addScaledVector(u, 1.28); const j = P.burn * 0.018; pos.addScaledVector(u, Math.sin(this.t * 61) * j).addScaledVector(r.crossVectors(f, u), Math.sin(this.t * 53) * j); }
    lookQuat(f, u, quat); pos.applyQuaternion(on.quat).add(on.pos); quat.premultiply(on.quat);
  }
  fov() { return this.out ? 60 : 68; }
  view(out?: boolean) { this.out = out ?? !this.out; this.yaw = clamp(this.yaw, -1.9, 1.9); return this.out; }
  seat(pos: V3, quat: THREE.Quaternion, pose: AndroidPose, on: Footing) { pos.copy(this.pos).applyQuaternion(on.quat).add(on.pos); u.set(0, 1, 0).applyQuaternion(this.port.quat); f.set(1, 0, 0).applyQuaternion(this.port.quat); lookQuat(f, u, q); quat.copy(on.quat).multiply(q); pose.sit = 1; pose.speed = 0; pose.strafe = 0; pose.grounded = true; pose.armed = false; return false; }
  off(on: Footing) { const P = this.port, S = P.seat!, arm = this.stage === 'pad', p = arm ? S.global(PAD.x - SHIP.r - 5, P.base + SHIP.door + 0.3, PAD.z, V()) : S.global(4, 2, 54, V()); on.setHeight(p, arm ? on.floor(p) + 0.05 : on.floor(p) + 0.05); return p; }
  taken(by: boolean) { if (!by && !this.over) { this.over = true; this.port.done(); } }
  stuck() { return this.over ? null : this.stage === 'pad' ? null : this.stage === 'top' ? 'There is nothing outside to get off onto. Ask the steward for the tender' : this.stage === 'down' ? 'The tender lands in a moment' : `The doors are shut until the engines stop, ${Math.max(1, Math.round(GONE - this.port.clock))} seconds from now`; }
  prompts(): [string, string][] { const s = this.port.clock; return [...(this.stage === 'pad' && s < SHUT ? [['Space', 'Hold to let the time pass'] as [string, string]] : []), ...(this.pilot && this.stage === 'up' && !this.lost ? [['W A S D', 'Keep the needles crossed'] as [string, string]] : []), ...(this.stage === 'down' ? [] : [['V', this.out ? 'Look from your seat' : 'Look from outside'] as [string, string]])]; }
  gauges(): Gauges | null { return null; }
  hurt() { return true; }
  /** For its needles: -1 to 1 each way, or null. */
  get needles(): readonly [number, number] | null { const R = this.port.rider; return this.pilot && this.stage === 'up' && !this.lost && R ? [R.x / LIMIT, R.z / LIMIT] : null; }
}
void rise; void boundNow;

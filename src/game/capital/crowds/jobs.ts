import * as THREE from 'three';
import { clamp, damp } from '../../../core/math';
import { Rng, hash32 } from '../../../core/rng';
import type { AndroidPose } from '../../../render/android';
import type { Part } from '../../../render/capital/crowds-stuff';
import type { Act, Ctx, Sight } from '../../field';
import { lookQuat } from '../../flight';
import type { Footing } from '../../footing';
import type { Mount, Reins } from '../../ride';
import type { Actor } from './flow';
import { Hap, V, type Kit, type Spot, type V3 } from './kit';

/**
 * Work by the hour: somebody with a board on a corner of every other block, who has three things that want doing today. A parcel to carry, a
 * place to keep in a queue, lamps to light, windows to wash from a cradle. Short, and paid at the end.
 */
export type JobId = 'parcel' | 'queue' | 'lamps' | 'glass';
const NAME: Record<JobId, [string, string]> = { parcel: ['Carry a parcel', 'On foot, before it is late, and do not jump about with it'], queue: ['Keep a place in a queue', 'Move up when they move up'], lamps: ['Light the lamps', 'Six of them along this street, before the evening is over'], glass: ['Wash windows', 'From a cradle, twenty panes, and mind the edge'] };
const PAY: Record<JobId, number> = { parcel: 70, queue: 55, lamps: 65, glass: 95 };
const BRASS: [number, number, number] = [0.5, 0.32, 0.09], DARK: [number, number, number] = [0.03, 0.03, 0.035], STEEL: [number, number, number] = [0.25, 0.26, 0.28];
const a = V(), b = V(), u = V(), q = new THREE.Quaternion();

/** The one who hands them out. */
export class Hirer extends Hap {
  private a = this.put('worker', 0, 1, 'stand2', 'out', { has1: 'hard', has2: 'board' }); job: Job | null = null; readonly offers: JobId[];
  constructor(K: Kit, S: Spot, seed: number, offers: JobId[], private start: (j: JobId, h: Hirer) => Job | null) { super(K, S, 'work', seed); this.offers = offers; this.says(this.a, K.name(seed), 'There is always something wants doing. Press E and I will read you the board.'); }
  step() { this.over = false; }
  override acts(): Act[] { return this.job ? [] : [this.act('work', this.a.p, 'Ask about a day’s work', () => this.K.ask(this.K.name(this.seed), 'Work by the hour', 'Hands, feet, and no questions. Which of those have you got?', this.offers.map((j) => [NAME[j][0], `${NAME[j][1]}. ${PAY[j]} cr`, () => { const J = this.start(j, this); if (!J) this.c.say('That one has just gone', 'Ask about another, or try somebody else’s board', true); }] as const), 'Not today'), { reach: 2.6 })]; }
  override sights(feet: V3): Sight[] { const d = this.a.p.distanceTo(feet); return !this.job && d < 45 ? [{ key: `crowds:work${this.seed}`, pos: this.a.p.clone().multiplyScalar(1 + 2.3 / this.a.p.length()), label: 'Work by the hour', sub: d > 6 ? `${Math.round(d)} m` : undefined }] : []; }
}
export abstract class Job extends Hap {
  constructor(K: Kit, S: Spot, readonly job: JobId, seed: number) { super(K, S, job, seed); }
  abstract get step2(): string; get title() { return NAME[this.job][0]; }
  protected paid(k: number, title: string, sub: string) { this.over = true; this.K.done(this.P, `job.${this.job}`, { title, sub, pay: Math.round(PAY[this.job] * k), like: 2 }); }
  protected lost(title: string, sub: string) { this.over = true; this.c.say(title, sub, true); }
}
/** Whether the player has work by the hour just now. Who would stop them in the street lets them finish. */ export const AT_WORK = { on: false };
const mark = (key: string, p: V3, h: number, label: string, sub?: string): Sight => ({ key: `crowds:${key}`, pos: p.clone().multiplyScalar(1 + h / p.length()), label, sub, job: true, edge: true });

export class Parcel extends Job {
  private to: Actor; private left: number; private whole = 1; private air = false; private n: string;
  constructor(K: Kit, S: Spot, seed: number) { super(K, S, 'parcel', seed); this.to = this.put('elder', 0, 0.8, 'behind', 'out', { has2: null }); this.n = K.name(seed); this.left = 25 + K.d(S.at) / 2.6; this.says(this.to, this.n, 'If that is for me, it is late. If it is not for me, I will still have it.'); K.c.say('Take it to ' + this.n, `${Math.round(K.d(S.at))} metres, and ${Math.round(this.left)} seconds. It does not like being dropped`); }
  get step2() { return `To ${this.n}: ${Math.ceil(this.left)} s${this.whole < 1 ? ', and something in it is loose' : ''}`; }
  step(dt: number) { const W = this.c.walker; this.left -= dt; if (W && this.c.feet) { if (this.air && W.grounded) { this.whole = Math.max(0.4, this.whole - 0.15); this.c.audio.rap('china', 1, 0.5); } this.air = !W.grounded && (this.air || W.vel.dot(u.copy(W.pos).normalize()) < -4.5); } if (this.left <= 0) this.lost('Too late', `${this.n} has gone in. The parcel goes back`); }
  override acts(): Act[] { return [this.act('give', this.to.p, 'Hand over the parcel', () => { this.c.shout(this.n, this.whole < 0.99 ? 'It rattles. It is a cushion. Cushions do not rattle.' : 'In one piece! I had written the complaint already.'); this.paid(this.whole + Math.min(0.3, this.left / 120), 'Delivered', this.whole < 0.99 ? 'Less a little for the rattle' : 'Early, and in one piece'); }, { reach: 3 })]; }
  override sights() { return [mark('to', this.to.p, 2.4, this.n, `${Math.round(this.K.d(this.to.p))} m`)]; }
}
export class Queueing extends Job {
  private line: Actor[] = []; private at0 = 9; private next = 5; private late = 0; private push: Actor | null = null; private pushed = false; private moved = 0;
  constructor(K: Kit, S: Spot, seed: number) { super(K, S, 'queue', seed); for (let i = 0; i < 12; i++) if (i !== 9) { const A = this.put(i % 3 ? 'plain' : 'elder', i * 0.95 - 4, 0.95, i % 2 ? 'folded' : 'stand', 'back', { has2: i % 4 === 1 ? 'bag' : null }); this.line.push(A); this.says(A, 'Somebody in the queue', 'I was told Thursday. I did not ask which.', 'If you want to sit down you have to go to the back. There is a chair at the back. It has a queue.'); } this.zone(0, 1, 2); this.zone(4, 1, 2); this.thing(-5.2, 0.4, [['box', [1.5, 2.3, 0.5], [0, 1.15, 0], [0.16, 0.09, 0.05]], ['box', [1, 0.8, 0.06], [0, 1.5, 0.26], [0.9, 0.7, 0.4], 0.8], ['box', [1.3, 0.06, 0.4], [0, 1.02, 0.4], BRASS]]); K.c.say('Stand in the gap in the queue', 'Move up when they do. If you fall behind, somebody will have your place'); }
  private slot(out = V()) { return this.S.pt(this.at0 * 0.95 - 4, 0.95, out); }
  get step2() { return this.push ? 'Somebody is pushing in. Say something' : this.late > 0.8 ? 'Move up' : `${this.at0} in front of you`; }
  step(dt: number) {
    const p = this.slot(), d = this.K.d(p); for (const A of this.line) if (!A.goal && A.clip === 'walk') { A.clip = 'stand'; A.face.copy(this.S.along).negate(); }
    if (!this.moved) { if (d < 1) { this.moved = 1; this.next = 5; } else if (this.t > 60) this.lost('They closed up', 'The gap has gone'); return; }
    if (d > 1.15) { this.late += dt; if (this.late > 6) { this.lost('You have lost the place', 'The one behind you is very sorry, and is standing in it'); return; } } else this.late = Math.max(0, this.late - dt * 3);
    if (this.push) { if (!this.push.goal && (this.pushed = true)) { this.push.clip = 'stand'; if ((this.next -= dt) < 0) { this.push = null; this.at0++; this.next = 4; this.c.shout('Somebody behind you', 'They have gone in front of you! Are you not going to say anything?'); } } return; }
    if ((this.next -= dt) < 0) { this.next = 3.5 + ((this.seed >> this.at0) % 5) * 0.9; this.at0--; if (this.at0 <= 0) { this.c.shout(this.K.name(this.seed), 'There you are! Did I miss anything? No. One never does.'); this.paid(1, 'The place was kept', 'Its owner has come back for it, at the very end'); return; } const gone = this.line.shift(); if (gone) { gone.goal = this.S.pt(-16, 2); gone.clip = 'walk'; } this.line.forEach((A, i) => { A.goal = this.S.pt((i < this.at0 ? i : i + 1) * 0.95 - 4, 0.95); A.clip = 'walk'; A.pace = 0.9; }); if (this.at0 === 5 && !this.pushed) { this.push = this.put('suit', this.at0 * 0.95 - 2, 3.4, 'walk', 'in'); this.push.goal = this.S.pt(this.at0 * 0.95 - 4.5, 1.7); this.next = 6; } }
  }
  override acts(): Act[] { const A = this.push; return A && !A.goal ? [this.act('say', A.p, 'Say that there is a queue', () => { this.push = null; this.next = 3; A.goal = this.S.pt(16, 2.4); A.clip = 'walk'; this.c.shout('Somebody in a good coat', 'Is there? I thought that was architecture.'); this.K.V.cheer(0.3, 3); }, { reach: 3.5 })] : []; }
  override sights() { return this.K.d(this.slot()) > 1.3 ? [mark('slot', this.slot(), 1.2, 'Your place')] : []; }
}
const POST = (lit: boolean): Part[] => [['rod', [0.045, 1.5, 0.07], [0, 0.75, 0], DARK], ['rod', [0.13, 0.06, 0.13], [0, 1.52, 0], BRASS], ['ball', [0.11, 0.16, 0.11], [0, 1.7, 0], lit ? [1, 0.62, 0.25] : [0.2, 0.19, 0.17], lit ? 3 : 0], ['cone', [0.15, 0.14, 0], [0, 1.92, 0], BRASS]];
export class Lamps extends Job {
  private at2: { p: V3; lit: boolean; dark: ReturnType<Hap['thing']>; on: ReturnType<Hap['thing']> }[] = []; private left = 120;
  constructor(K: Kit, S: Spot, seed: number) { super(K, S, 'lamps', seed); for (let i = 0; i < 6; i++) { const side = S.P.sides.indexOf(S.S), y = S.w - 0.5; let x = (i - 2.5) * 11; for (let n = 1; n < 9 && (S.P.full(side, S.p + x, y) || S.P.full(side, S.p + x, y - 0.8)); n++) x += (n & 1 ? 1 : -1) * n * 0.7; const dark = this.thing(x, y, POST(false)), on = this.thing(x, y, POST(true)); on.mesh.visible = false; this.at2.push({ p: S.pt(x, y), lit: false, dark, on }); } K.c.say('Light the six small lamps', 'They go along the kerb. Hold E at each'); }
  get step2() { return `${this.at2.filter((l) => !l.lit).length} to light, ${Math.ceil(this.left)} s`; }
  step(dt: number) { if ((this.left -= dt) < 0) this.lost('The evening is over', 'The rest of them have been lit by somebody with a ladder'); }
  override acts(feet: V3): Act[] { return this.at2.flatMap((l, i) => (l.lit || l.p.distanceToSquared(feet) > 9 ? [] : [this.act(`l${i}`, l.p, 'Light the lamp', () => { l.lit = true; l.dark.mesh.visible = false; l.on.mesh.visible = true; this.c.audio.chime(64 + i * 2, 0.8); if (this.at2.every((x) => x.lit)) this.paid(1 + Math.min(0.3, this.left / 200), 'All six are lit', 'They are kept for the look of it, and it does look'); }, { hold: 0.9, reach: 2 })])); }
  override sights() { const n = this.at2.filter((l) => !l.lit).sort((x, y) => this.K.d(x.p) - this.K.d(y.p))[0]; return n ? [mark('lamp', n.p, 2.2, 'Lamp', `${Math.round(this.K.d(n.p))} m`)] : []; }
  /** They stay lit for a while. */ override end() { super.end(); }
}
const COLS = 5, ROWS = 4, GAPX = 2.3, GAPY = 2.6, LOW = 7;
const HEARD = ['Through the glass: “He has asked for a straight one. I said, Minister, it is a banana.”', 'Through the glass: “We cannot sack her. She is the only one who knows where the corners are kept.”', 'Through the glass: “That is the window cleaner. Look as if you are adding something up.”'];
/** A board on two ropes, with a bucket. */
class Cradle implements Mount {
  readonly id = 'cradle'; readonly name = 'Cradle'; readonly parting = 'Give up, and go down'; readonly pos = V(); speed = 0; x = 0; h = 0.3; private vx = 0; private vh = 0; private yaw = 0; private pitch = 0.05; private out = true; on = false; rub = 0; private sway = 0;
  constructor(private J: Glass) { this.pos.copy(J.S.pt(0, 1.1)); }
  taken(by: boolean) { this.on = by; if (!by) this.J.down(); }
  drive(dt: number, k: Reins) { this.yaw = clamp(this.yaw - k.yaw, -2.2, 2.2); this.pitch = clamp(this.pitch + k.pitch, -1.2, 1); const go = clamp(k.go + k.lift, -1, 1); b.copy(this.J.S.away).negate().cross(u.copy(this.pos).normalize()); const s = b.dot(this.J.S.along) > 0 ? -1.9 : 1.9; this.vx += (k.turn * s - this.vx) * damp(2.6, dt); this.vh += (go * 1.7 - this.vh) * damp(3, dt); this.x = clamp(this.x + this.vx * dt, -6.2, 6.2); this.h = clamp(this.h + this.vh * dt, 0.3, LOW + ROWS * GAPY); this.speed = Math.hypot(this.vx, this.vh); this.sway += dt * (1 + this.speed); this.rub = k.fire || k.input.held('KeyF') ? 1 : 0; this.J.at2(this.x, this.h, this.pos, this.sway); }
  private way(o: V3) { u.copy(this.pos).normalize(); o.copy(this.J.S.away).negate().addScaledVector(u, this.J.S.away.dot(u)).normalize().applyAxisAngle(u, this.yaw); b.copy(o).cross(u).normalize(); return o.applyAxisAngle(b, this.pitch); }
  camera(pos: V3, quat: THREE.Quaternion, on: Footing) { this.way(a); pos.copy(this.pos).addScaledVector(u, this.out ? 2.1 : 1.6); if (this.out) pos.addScaledVector(a, -4.6); lookQuat(a, u, quat); pos.applyQuaternion(on.quat).add(on.pos); quat.premultiply(on.quat); }
  view(out = !this.out) { this.out = out; return out; }
  seat(pos: V3, quat: THREE.Quaternion, pose: AndroidPose, on: Footing) { u.copy(this.pos).normalize(); pos.copy(this.pos).addScaledVector(u, 0.06).applyQuaternion(on.quat).add(on.pos); lookQuat(b.copy(this.J.S.away).negate(), u, q); quat.copy(on.quat).multiply(q); pose.sit = 0; pose.speed = 0; pose.strafe = 0; pose.swim = false; pose.grounded = true; pose.armed = false; pose.lookYaw = clamp(this.yaw, -1, 1); pose.lookPitch = this.pitch; return this.out; }
  off() { return this.J.S.pt(this.x, 1.4); }
  prompts(): [string, string][] { return [['W S', 'Up and down'], ['A D', 'Along'], ['F', 'Hold to wash']]; }
}
export class Glass extends Job {
  private panes: { x: number; y: number; dirt: number; m: ReturnType<Hap['thing']> }[] = []; private board: ReturnType<Hap['thing']>; private ride = new Cradle(this); private left = 130; private told = 0; private wet = 0;
  constructor(K: Kit, S: Spot, seed: number, private wall: number) {
    super(K, S, 'glass', seed); this.board = this.thing(0, 1, [['box', [2.4, 0.07, 0.75], [0, 0, 0], [0.3, 0.18, 0.08]], ['rod', [0.02, 2.4, 0.02], [0, 0.95, -0.34], STEEL, 0, [0, 0, 1.57]], ['rod', [0.02, 1, 0.02], [1.15, 0.5, -0.34], STEEL], ['rod', [0.02, 1, 0.02], [-1.15, 0.5, -0.34], STEEL], ['rod', [0.012, 40, 0.012], [1.18, 20, 0], DARK], ['rod', [0.012, 40, 0.012], [-1.18, 20, 0], DARK], ['rod', [0.14, 0.26, 0.11], [0.85, 0.17, 0.1], STEEL]]);
    for (let i = 0; i < COLS; i++) for (let j = 0; j < ROWS; j++) { const x = (i - (COLS - 1) / 2) * GAPX, y = LOW + j * GAPY; const m = this.thing(x, wall + 0.06, [['box', [1.6, 1.9, 0.05], [0, y + 1.1, 0], [0.2, 0.26, 0.3]], ['box', [1.66, 0.07, 0.1], [0, y + 0.13, 0], STEEL], ['box', [1.66, 0.07, 0.1], [0, y + 2.07, 0], STEEL], ['box', [0.07, 2, 0.1], [0.82, y + 1.1, 0], STEEL], ['box', [0.07, 2, 0.1], [-0.82, y + 1.1, 0], STEEL], ...Array.from({ length: 7 }, (_, n): Part => { const r = new Rng(hash32(seed, i, j, n)); return ['ball', [r.range(0.2, 0.5), r.range(0.15, 0.5), 0.02], [r.range(-0.45, 0.45), y + r.range(0.55, 1.6), 0.03], [0.17, 0.13, 0.08]]; })]); this.panes.push({ x, y, dirt: 1, m }); }
    this.zone(0, 1, 2.2); this.at2(0, 0.3, V(), 0); K.c.say('Step on to the cradle', 'Press E at the board by the wall');
  }
  at2(x: number, h: number, out: V3, sway: number) { const w = this.wall + 1.05 + 0.03 * Math.sin(sway); this.S.pt(x, w, out); out.multiplyScalar(1 + h / out.length()); this.board.place(out, this.S.away); return out; }
  get step2() { return this.ride.on ? `${this.panes.filter((p) => p.dirt > 0).length} panes to go, ${Math.ceil(this.left)} s` : 'Step on to the cradle'; }
  down() { if (!this.over) { const n = this.panes.filter((p) => p.dirt <= 0).length; if (n > 5) this.paid((0.75 * n) / 20, `${n} panes`, 'Paid by the pane'); else this.lost('Hardly worth wetting the cloth', 'Somebody else will finish it'); } }
  step(dt: number) {
    const R = this.ride; if (!R.on) { this.at2(R.x, R.h, a, 0); return; } this.left -= dt; if (R.rub) { let any = false; for (const p of this.panes) { if (p.dirt <= 0 || Math.abs(p.x - R.x) > 1 || Math.abs(p.y - R.h) > 0.95) continue; any = true; p.dirt -= dt / 0.75; if (p.dirt <= 0) { p.m.mesh.visible = false; this.c.audio.chime(72 + (this.panes.filter((z) => z.dirt <= 0).length % 8), 0.5); if (++this.told % 7 === 4) this.c.say(HEARD[Math.floor(this.told / 7) % 3]!); } } if (any && (this.wet -= dt) < 0) { this.wet = 0.28; this.c.audio.rub(0, 0.25); } else if (!any) this.c.audio.rub(0, 0); }
    if (this.panes.every((p) => p.dirt <= 0)) { this.paid(1 + Math.min(0.35, this.left / 200), 'You can see out', 'And they can see in, which they had not thought of'); this.c.dismount(); } else if (this.left <= 0) { this.c.say('That is the time up', ''); this.c.dismount(); }
  }
  override acts(): Act[] { return this.ride.on ? [] : [this.act('on', this.board.at, 'Step on to the cradle', () => { if (!this.c.ride(this.ride)) this.c.say('Your hands are full', 'Put down what you are holding first', true); }, { reach: 2.6 })]; }
  override sights() { return this.ride.on ? [] : [mark('board', this.board.at, 1.4, 'Cradle')]; }
  override end() { if (this.ride.on) { this.over = true; this.c.dismount(); } this.c.audio.rub(0, 0); super.end(); }
}
export const wallAt = (c: Ctx, S: Spot, x: number, tall = 20): number | null => { const L = c.city!.layout, R = L.R; let w: number | null = null; for (const dx of tall > 9 ? [-6, 0, 6] : [-1, 0, 1]) { let hit: number | null = null; for (let k = 0.3; k > -4; k -= 0.15) { S.pt(x + dx, k, a); const h = a.length() - R; a.normalize(); if (L.roof(a.x, a.y, a.z) > h + tall) { hit = k; break; } } if (hit === null) return null; w = Math.max(w ?? -9, hit); } return w; };

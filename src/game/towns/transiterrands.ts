import * as THREE from 'three';
import { Rng, hash32 } from '../../core/rng';
import type { Coach, Halt } from '../../render/transit';
import { Mat, Soup } from '../../render/streetkit';
import { slabBox } from '../../render/transitcar';
import type { Block } from '../../universe/citylayout';
import type { CityLook } from '../../universe/citylook';
import { properName } from '../../universe/names';
import { PEOPLES } from '../../universe/peoples';
import { FARE, MAKES, type Net } from '../../universe/transit';
import { honest, inspected, parcelAt, playsAt, type Parcel } from '../../universe/transiterrands';
import type { Act, Ctx, Sight } from '../field';
import { FINE } from '../law';
import type { Person, StreetLife } from '../streetlife';
import type { Train } from './transitfolk';

type V3 = THREE.Vector3;
const V = () => new THREE.Vector3(), up = V(), a = V(), loc = V();
/** People of its own it may have at once: platforms' reserve in transitfolk.ts leaves room for them. */
export const EXTRA = 8;
/** What the rest of Transit is asked for. */
export interface Host { look(n: Net): CityLook | null; home(n: Net, station: number): Block | null; mat(n: Net): THREE.Material | null; root: THREE.Object3D; ticket(): boolean; sell(free: number): void; street(): StreetLife | null }
interface Band { halt: Halt; who: Person[]; t: number; paid: boolean }
interface Lost { halt: Halt; p: Parcel; mesh: THREE.Mesh; pos: V3 }
interface Carry { p: Parcel; net: Net; line: string; css: string; name: string; who: Person | null; at: Halt | null }
interface Check { p: Person; train: Train; c: number; /** Where they stand in the carriage. */ x: number; z: number; turn: number; said: number; asked: boolean; done: boolean }
const pick = <T,>(l: readonly T[], n: number) => l[Math.abs(n | 0) % l.length]!;
const nameOf = (seed: number) => properName(new Rng(hash32(seed, 5)));

const TUNES = [[0, 4, 7, 12, 11, 7, 4, 7], [0, 3, 7, 10, 12, 10, 7, 3], [0, 5, 7, 9, 12, 9, 7, 5], [0, 2, 5, 9, 7, 5, 2, -3]];
const THANKS = ['That is supper. Any requests? I know four.', 'You are kind. Stand a little to the left, the echo is better.', 'Thank you. The next one is about a train that came on time. It is a short one.', 'Bless you. I used to play in a hall, but halls never go anywhere.'];
const GLAD = ['My parcel! I had already started being angry with my sister.', 'You brought it all this way? Here, take this, and do not argue.', 'I left it on the bench and remembered it two stops on. I have been that sort of person all day.', 'It is only seed bulbs. They are for my mother. Thank you.'];
const FINE_BY = ['That is in order. Thank you.', 'Thank you. Mind the doors.', 'All good. You would be surprised how rare that is after dark.'];
const VALID = ['Here you are. I have had it out since the last stop.', 'It is in here somewhere. There. No, that is a receipt. There.', 'Of course. Do you ever get to sit down yourself?', 'Mine is a season ticket. I am rather proud of the photograph.', 'Yes, yes. Here.'];
const NONE = ['I was going to buy one. I am always going to buy one.', 'It must have gone out of the window. The other window.', 'I am only going one stop. It is a long stop, I grant you.', 'I gave the last of it to the child at the fountain. You can ask the child.'];
const RELIEF = ['Thank you. I will not forget it.', 'You are very decent. I will buy two tomorrow.', 'Oh, thank you. I get off here in any case.'];

/** Things to do on the way: a musician on a platform and those who stop for them, a parcel to take to its owner, inspectors to have a ticket for, and work as one. */
export class Errands {
  private band: Band | null = null; private lost: Lost | null = null; private carry: Carry | null = null; private check: Check | null = null; private post: { p: Person; halt: Halt } | null = null;
  /** Parcels seen to one way or another. */ private gone = new Set<string>(); private shift: { left: number; pay: number; seen: Set<number> } | null = null;
  private wait = 0; private hush = 0; /** Whoever has their parcel back, and stays to look at it. */ private glad: { p: Person; t: number } | null = null; private note = 0; private beat = 0; private seenTurn = -1; private last = -1e9;
  constructor(private c: Ctx, private h: Host) {}
  /** On duty: nobody asks a colleague. */
  get duty() { return !!this.shift; }

  clear() { if (this.glad && !this.glad.p.hit) this.back(this.glad.p); this.glad = null; this.packUp(); this.dropLost(); this.leaveCheck(); this.leavePost(); if (this.carry) { this.carry.who = null; this.carry.at = null; } }
  private lend(n: Net, station: number, seed: number) { const s = this.h.street(), look = this.h.look(n); return s && look ? s.lend(look, seed, this.h.home(n, station)) : null; }
  private back(p: Person | null) { if (!p) return; p.aboard = false; p.plays = false; p.sit = 0; this.h.street()?.giveBack(p); }

  update(dt: number, f: V3, halts: readonly Halt[], aboard: { train: Train; car: Coach } | null, roof: boolean, feet: V3 | null) {
    const c = this.c; this.hush -= dt;
    if ((this.wait -= dt) <= 0) { this.wait = 0.5; this.look(f, halts); }
    const b = this.band, scared = this.h.street()?.alarm;
    if (b) {
      b.t += dt; if (scared && scared.distanceTo(b.halt.pos) < 60) { this.packUp(); this.hush = 60; } else { this.stage(b, dt); if (feet) this.play(dt, b, feet); }
    }
    for (const p of [this.post?.p, this.carry?.who]) if (p && !p.hit) p.here = Math.min(1, p.here + dt * 1.4);
    if (this.glad && (this.glad.p.hit || (this.glad.t -= dt) <= 0)) { if (!this.glad.p.hit) this.back(this.glad.p); this.glad = null; }
    if (this.post?.p.hit) this.post = null;
    if (this.carry?.who?.hit) { this.carry.who = null; this.carry.at = null; }
    this.rounds(dt, c, aboard, roof, feet);
  }

  /** Who and what is about, now and then. */
  private look(f: V3, halts: readonly Halt[]) {
    const c = this.c, street = this.h.street(); if (!street) { this.clear(); return; }
    const near = halts.filter((h) => h.pos.distanceTo(f) < 70).sort((p, q) => p.pos.distanceTo(f) - q.pos.distanceTo(f)), first = (h: Halt) => h.station.dirs[0] === h.dir;
    if (this.band && (this.band.halt.pos.distanceTo(f) > 90 || !halts.includes(this.band.halt))) this.packUp();
    if (!this.band && this.hush <= 0) { const h = near.find((q) => first(q) && playsAt(q.net, q.station, c.time)); if (h) this.setUp(h); }
    // Parcels.
    if (this.lost && (this.gone.has(this.lost.p.key) || this.lost.pos.distanceTo(f) > 110)) this.dropLost();
    if (!this.lost && !this.carry) for (const h of near) { const p = first(h) ? parcelAt(h.net, h.station, c.time) : null, m = p && !this.gone.has(p.key) ? this.h.mat(h.net) : null; if (p && m) { this.leave(h, p, m); break; } }
    const k = this.carry;
    if (k) {
      if (k.at && k.at.pos.distanceTo(f) > 90) { this.back(k.who); k.who = k.at = null; }
      const h = !k.at && near.find((q) => q.net.key === k.net.key && q.station.id === k.p.to.id && first(q)); if (h) { const p = this.lend(h.net, h.station.id, k.p.who); if (p) { k.who = p; k.at = h; this.stand(p, h, MAKES[h.line.mode].plat.x0 + 1.5, -4.6, -1, 0); p.aboard = true; p.idle = 0; } }
    }
    // An inspector waits at the exchange, on one platform of each line, where the work is given out.
    if (this.post && this.post.halt.pos.distanceTo(f) > 90) this.leavePost();
    if (!this.post) { const h = near.find((q) => first(q) && q.station.name.endsWith('Exchange')); if (h) { const p = this.lend(h.net, h.station.id, hash32(h.net.key | 0, h.line.id, 0x1b5)); if (p) { this.uniform(p, h.line.colour); this.stand(p, h, MAKES[h.line.mode].plat.x0 + 1.9, 5.4, -1, 0.3); p.aboard = true; p.idle = 4; this.post = { p, halt: h }; } } }
  }
  private uniform(p: Person, c: readonly [number, number, number]) { p.coat = [c[0] * 0.35 + 0.01, c[1] * 0.35 + 0.01, c[2] * 0.35 + 0.015]; p.trim = [0.7, 0.52, 0.16]; }
  private stand(p: Person, h: Halt, x: number, z: number, dx: number, dz: number) {
    const y = h.W.slabs[0]!.t0; p.p.copy(h.pos).addScaledVector(h.x, x).addScaledVector(h.y, y).addScaledVector(h.z, z); up.copy(p.p).normalize();
    p.face.set(0, 0, 0).addScaledVector(h.x, dx).addScaledVector(h.z, dz); p.face.addScaledVector(up, -p.face.dot(up)).normalize(); p.home.copy(p.face); p.speed = 0; p.rooted = true;
  }

  // ---- The musician

  /** Where on a platform there is room to play, with a few people in front: x, z, and which way they face along it. */
  private spot(h: Halt): [number, number, number] { const m = MAKES[h.line.mode], x = m.plat.x0 + 2.1; return h.line.mode === 'rail' ? [x, 16.6, -1] : h.line.mode === 'tram' ? [x, 11.4, -1] : [m.plat.x0 + 1.4, m.plat.hz - 0.8, -1]; }
  private setUp(h: Halt) {
    const seed = hash32(h.net.key | 0, h.station.id, Math.floor(this.c.time / 900), 3), p = this.lend(h.net, h.station.id, seed); if (!p) return;
    const [x, z, d] = this.spot(h); p.plays = true; p.aboard = true; this.stand(p, h, x, z, -0.15, d); this.band = { halt: h, who: [p], t: 0, paid: false }; this.note = 0;
  }
  private packUp() { if (this.band) for (const p of this.band.who) this.back(p.hit ? null : p); this.band = null; }
  /** A crowd gathers one at a time, in a half ring, and shifts from foot to foot. */
  private stage(b: Band, dt: number) {
    const [x, z, d] = this.spot(b.halt), small = b.halt.line.mode === 'cable' || b.halt.line.mode === 'ferry', most = small ? 3 : 6;
    if (b.who.length < most && b.t > (b.who.length - 1) * 3.5) {
      const i = b.who.length - 1, q = this.lend(b.halt.net, b.halt.station.id, hash32(b.who[0]!.seed, i, 7)); if (q) { const e = (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.62, r = 2.3 + (i % 3) * 0.35; q.aboard = true; q.idle = [2, 0, 4, 1, 3][i % 5]!; this.stand(q, b.halt, x + Math.sin(e) * r, z + d * Math.cos(e) * r, -Math.sin(e), -d * Math.cos(e)); b.who.push(q); } else b.t = -20;
    }
    b.who = b.who.filter((p) => !p.hit); if (!b.who[0]?.plays) { for (const p of b.who) this.back(p); this.band = null; this.hush = 120; return; }
    for (const p of b.who) p.here = Math.min(1, p.here + dt * 1.2);
  }
  private play(dt: number, b: Band, feet: V3) {
    const d = b.who[0]?.p.distanceTo(feet) ?? 99; if (d > 45 || (this.beat -= dt) > 0) return;
    const T = pick(TUNES, b.who[0]!.seed), n = this.note++, round = Math.floor(n / T.length) % 4; this.beat = n % 4 === 3 ? 0.62 : 0.31;
    this.c.audio.chime(57 + (b.who[0]!.seed % 5) + T[round === 2 ? T.length - 1 - (n % T.length) : n % T.length]! + (round === 3 ? 5 : 0), 0.55 * (1 - d / 45) ** 1.5, 0.7);
  }

  // ---- The parcel

  private leave(h: Halt, p: Parcel, mat: THREE.Material) {
    const seat = h.W.slabs.find((s) => s.k === 'bench'); if (!seat) return;
    const s = new Soup(), z = seat.z1 - 0.35, x = (seat.x0 + seat.x1) / 2, m = V().copy(h.pos).addScaledVector(h.x, x).addScaledVector(h.y, seat.t0).addScaledVector(h.z, z); s.block(0, 0, 0, [1, 0, 0], [0, 0, 1], [0, 1, 0]);
    // Brown paper, and string both ways.
    s.use(Mat.Plain, [0.36, 0.23, 0.11]); slabBox(s, -0.17, 0.17, 0, 0.24, -0.24, 0.24, 'b'); s.use(Mat.Cloth, h.line.colour); slabBox(s, -0.175, 0.175, 0, 0.246, -0.02, 0.02, 'b'); slabBox(s, -0.02, 0.02, 0, 0.246, -0.246, 0.246, 'b'); s.use(Mat.Plain, [0.8, 0.77, 0.68]); s.quad(0.04, 0.248, 0.2, 0.15, 0.248, 0.2, 0.15, 0.248, 0.06, 0.04, 0.248, 0.06);
    const g = s.build(2); if (!g) return; const mesh = new THREE.Mesh(g, mat); mesh.castShadow = true; mesh.position.copy(m); mesh.quaternion.copy(h.quat); this.h.root.add(mesh); this.lost = { halt: h, p, mesh, pos: m };
  }
  private dropLost() { if (!this.lost) return; this.lost.mesh.removeFromParent(); this.lost.mesh.geometry.dispose(); this.lost = null; }
  private read() {
    const c = this.c, l = this.lost; if (!l) return; const T = c.talk, p = l.p, who = nameOf(p.who), css = l.halt.line.css, close = () => { T.close(); };
    T.open({ name: 'A parcel left on a bench', title: l.halt.station.name, css, line: `The label says: ${who}, ${p.to.name}. That is ${p.stops} stops from here on the ${l.halt.line.name}. Nobody on the platform is looking at it.`, options: [
      { label: `Take it to ${p.to.name}`, note: 'Somebody will be glad of it', pick: () => { close(); this.gone.add(p.key); this.carry = { p, net: l.halt.net, line: l.halt.line.name, css, name: who, who: null, at: null }; this.dropLost(); c.audio.confirm(); c.say(`A parcel for ${who}`, `Take the ${l.halt.line.name} to ${p.to.name}.`); } },
      { label: 'Open it and keep what is in it', note: 'That is theft, if anybody sees', pick: () => { close(); this.gone.add(p.key); const at = l.pos.clone(); this.dropLost(); c.deals.earn(p.worth); c.say(`${p.worth} credits`, 'In an envelope, in a scarf, in the parcel.'); c.law.report('theft', at); } },
      { label: 'Leave it where it is', pick: close },
    ] });
  }
  private hand() {
    const c = this.c, k = this.carry; if (!k?.who) return; const p = k.who; this.carry = null; c.deals.earn(k.p.pay); c.audio.confirm(); c.shout(k.name, pick(GLAD, k.p.who >>> 4)); c.say(`${k.p.pay} credits`, `${k.name} has the parcel back.`);
    if (c.city) c.deals.regard(c.city.faction.id, 1.5); this.glad = { p, t: 9 };
  }

  // ---- Tickets, please

  private leaveCheck() { const k = this.check; this.check = null; if (k?.asked && !k.done) { this.c.talk.close(); this.refuse(k); } if (k && !k.p.hit) this.back(k.p); }
  private leavePost() { if (this.post && !this.post.p.hit) this.back(this.post.p); this.post = null; }
  /** An inspector gets on where the player is, comes down the carriage, and gets off again at the next stop. */
  private rounds(dt: number, c: Ctx, A: { train: Train; car: Coach } | null, roof: boolean, feet: V3 | null) {
    const k = this.check;
    if (!k) {
      if (!A || roof || !feet || this.shift || !A.train.standing || A.train.turn === this.seenTurn || A.train.since < 1.6 || A.train.left < 4) return; const t = A.train; this.seenTurn = t.turn;
      if (c.time - this.last < 240 || !inspected(t.net, t.line.id, t.k, t.turn)) return;
      const p = this.lend(t.net, t.line.calls[t.call]!.station, hash32(t.turn, t.k, 0x15b)); if (!p) return; this.uniform(p, t.line.colour); p.aboard = true; p.rooted = true; p.idle = 0; p.here = 0; this.last = c.time;
      const m = MAKES[t.line.mode], door = m.doors[0]!; this.check = { p, train: t, c: A.car.c, x: m.hw - 0.45, z: door, turn: t.turn, said: 0, asked: false, done: false };
      c.say('An inspector has got on', this.h.ticket() ? '' : `You have no ticket. Buy one by the doors before they reach you, or get off.`, !this.h.ticket()); return;
    }
    const { p, train: t } = k, m = MAKES[t.line.mode], car = t.cars[k.c]!; if (p.hit) { this.check = null; return; }
    p.here = Math.min(1, p.here + dt * 1.6);
    const with_ = !!A && A.train === t && !roof, off = t.standing && t.turn !== k.turn && t.since > 1.6; let gx = 0.12, gz = k.z, pace = 0;
    if (off) { gx = m.hw + 1.4; gz = m.doors.reduce((q, d) => (Math.abs(d - k.z) < Math.abs(q - k.z) ? d : q)); if (Math.abs(k.z - gz) > 0.15 && k.x < m.hw) gx = 0.12; }
    else if (with_ && feet && !k.done) { a.copy(feet).sub(t.cars[k.c]!.pos); loc.set(a.dot(car.side), a.dot(car.up), -a.dot(car.fwd)); if (A!.car.c === k.c) { const s = Math.sign(k.z - loc.z) || 1; gz = loc.z + s * 0.95; } }
    const dx = gx - k.x, dz = gz - k.z, d = Math.hypot(dx, dz); if (d > 0.04) { pace = Math.min(1.15, d / Math.max(dt, 1e-3)); k.x += (dx / d) * pace * dt; k.z += (dz / d) * pace * dt; }
    const L = m.long / 2 - 0.5; if (!off) k.z = Math.max(-L, Math.min(L, k.z)); p.speed = pace;
    p.p.copy(car.pos).addScaledVector(car.side, k.x).addScaledVector(car.fwd, -k.z); up.copy(car.up);
    a.set(0, 0, 0); if (pace > 0.2) a.addScaledVector(car.side, dx).addScaledVector(car.fwd, -dz); else if (with_ && feet) a.copy(feet).sub(p.p); else a.copy(car.side); a.addScaledVector(up, -a.dot(up)); if (a.lengthSq() > 1e-4) p.face.lerp(a.normalize(), Math.min(1, dt * 8)).normalize(); p.home.copy(p.face);
    if (k.x > m.hw + 1.2 || t.d > 95 || (!with_ && t.d > 60)) { this.leaveCheck(); return; }
    if (!with_ || !feet || k.done) return;
    if (!k.asked && !off && p.p.distanceTo(feet) < 1.7) {
      if (this.h.ticket()) { k.done = true; c.shout('Inspector', pick(FINE_BY, t.turn)); return; }
      if (c.talk.isOpen) return; k.asked = true; this.ask(k);
    } else if (k.asked && !c.talk.isOpen && (k.said += dt) > 0.6) this.refuse(k);
  }
  private ask(k: Check) {
    const c = this.c, T = c.talk, n = c.deals.p.credits, end = (f: () => void) => () => { k.done = true; T.close(); f(); };
    T.open({ name: 'Inspector', title: k.train.line.name, css: k.train.line.css, line: 'Ticket, please. Take your time. I have until the next stop, and so have you.', options: [
      { label: `Pay the fine, ${FINE.fare} credits`, note: 'A ticket comes with it', off: n < FINE.fare ? `You have ${n} credits` : undefined, pick: end(() => { c.deals.earn(-FINE.fare); this.h.sell(0); c.shout('Inspector', 'Thank you. That one is good on every line, so you may as well see the town.'); }) },
      { label: 'Say that the machine was broken', pick: end(() => { if (hash32(k.p.seed, k.turn) % 100 < 45 && n >= FARE) { c.deals.earn(-FARE); this.h.sell(0); c.shout('Inspector', 'It often is. I will sell you one myself, then, at the ordinary price.'); } else { c.shout('Inspector', 'I came past it a minute ago. It said good morning to me.'); this.book(k); } }) },
      { label: 'Tell them you are not paying', pick: end(() => { c.shout('Inspector', 'Then it is not me you will be talking to.'); this.book(k); }) },
    ] });
  }
  private refuse(k: Check) { k.done = true; this.c.shout('Inspector', 'No? Then I will write down what you look like. It will not take long.'); this.book(k); }
  private book(k: Check) { const c = this.c; c.audio.deny(); if (c.feet) c.law.report('fare', c.feet.clone(), 2.5); void k; }

  // ---- And being one

  private hire() {
    const c = this.c, T = c.talk, P = this.post; if (!P) return; const close = () => T.close();
    if (this.shift) { T.open({ name: 'Inspector', title: P.halt.line.name, css: P.halt.line.css, line: `${this.shift.left} still to do. Get on anything and work your way down it. They do not bite, or not on duty.`, options: [{ label: 'Carry on', pick: close }, { label: 'Hand the badge back', note: `${this.shift.pay} credits so far`, pick: () => { close(); this.finish(); } }] }); return; }
    T.open({ name: 'Inspector', title: P.halt.line.name, css: P.halt.line.css, line: 'Two of us are off sick and the rest are on the wrong train. If you have an hour, I have a badge. You ask to see six tickets, you are polite about it, and you ride for nothing while you do.', options: [
      { label: 'Take the badge', note: '8 credits a ticket, 12 more for every fine', pick: () => { close(); this.shift = { left: 6, pay: 0, seen: new Set() }; c.audio.confirm(); c.say('You are an inspector for now', 'Get on any line and ask passengers for their tickets.'); } }, { label: 'Not today', pick: close }] });
  }
  private finish() { const c = this.c, s = this.shift; this.shift = null; if (!s) return; if (s.pay) c.deals.earn(s.pay); c.audio.confirm(); c.say('The shift is over', s.pay ? `${s.pay} credits. The badge goes back by itself, in the post.` : 'The badge goes back by itself, in the post.'); }
  private inspect(p: Person) {
    const c = this.c, s = this.shift; if (!s) return; s.seen.add(p.seed); const name = p.kin ? PEOPLES[p.kin].one : nameOf(p.seed), who = name[0]!.toUpperCase() + name.slice(1);
    const count = () => { s.pay += 8; if (--s.left <= 0) this.finish(); };
    if (honest(p.seed)) { c.shout(who, pick(VALID, p.seed >>> 3)); c.audio.blip(); count(); return; }
    const T = c.talk, end = (f: () => void) => () => { T.close(); f(); count(); };
    T.open({ name: who, title: 'No ticket', line: pick(NONE, p.seed >>> 5), options: [
      { label: 'Write a fine', note: '12 credits more for you', pick: end(() => { s.pay += 12; c.shout(who, 'I see. And what is your number? No, I will remember it.'); }) },
      { label: 'Let them off this once', pick: end(() => { c.shout(who, pick(RELIEF, p.seed >>> 7)); if (c.city) c.deals.regard(c.city.faction.id, 0.4); }) },
      { label: `Buy it for them, ${FARE} credits`, off: c.deals.p.credits < FARE ? 'You cannot afford it' : undefined, pick: end(() => { c.deals.earn(-FARE); c.shout(who, 'You would do that? I will do the same for somebody. Not today, obviously.'); if (c.city) c.deals.regard(c.city.faction.id, 1); }) },
    ] });
  }

  // ---- For the field

  acts(feet: V3, aboard: boolean): Act[] {
    const c = this.c, out: Act[] = [], b = this.band, l = this.lost, k = this.carry, P = this.post;
    if (aboard) { if (this.shift) for (const p of this.h.street()?.people ?? []) if (p.aboard && p.sit && !this.shift.seen.has(p.seed) && p.p.distanceTo(feet) < 1.7) out.push({ key: `transit:check${p.seed}`, pos: p.p.clone(), reach: 1.7, label: 'Ask to see the ticket', do: () => this.inspect(p) }); return out; }
    if (b && !b.paid && b.who[0]) out.push({ key: 'transit:tip', pos: b.who[0].p.clone(), reach: 2.4, label: 'Give the musician 2 credits', off: c.deals.p.credits < 2 ? 'You have no change' : null, do: () => { b.paid = true; c.deals.earn(-2); c.audio.blip(); c.shout('Musician', pick(THANKS, b.who[0]!.seed)); if (c.city) c.deals.regard(c.city.faction.id, 0.3); } });
    if (l) out.push({ key: 'transit:parcel', pos: l.pos.clone().addScaledVector(l.halt.y, -0.45), reach: 1.6, label: 'Look at the parcel', do: () => this.read() });
    if (k?.who && k.at) out.push({ key: 'transit:hand', pos: k.who.p.clone(), reach: 2.6, label: `Give ${k.name} the parcel`, do: () => this.hand() });
    if (P) out.push({ key: 'transit:hire', pos: P.p.p.clone(), reach: 2, label: 'Talk to the inspector', do: () => this.hire() });
    return out;
  }
  sights(feet: V3): Sight[] {
    const k = this.carry, l = this.lost, out: Sight[] = [];
    if (k?.who) out.push({ key: 'transit:owner', pos: V().copy(k.who.p).addScaledVector(k.at!.y, 2.3), label: k.name, sub: 'Waiting for the parcel', css: k.css, edge: true });
    if (l && l.pos.distanceTo(feet) < 14) out.push({ key: 'transit:parcel', pos: V().copy(l.pos).addScaledVector(l.halt.y, 0.7), label: 'A parcel', sub: 'Left behind', css: l.halt.line.css });
    return out;
  }
  goal(): { title: string; step: string } | null {
    if (this.shift) return { title: 'Inspector for a while', step: `Ask passengers for their tickets: ${this.shift.left} to go, ${this.shift.pay} credits so far` };
    const k = this.carry; return k ? { title: `A parcel for ${k.name}`, step: k.who ? `Give it to them, here at ${k.p.to.name}` : `Take it to ${k.p.to.name} on the ${k.line}` } : null;
  }
}

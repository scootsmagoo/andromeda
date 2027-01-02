import { clamp, smoothstep } from '../../../core/math';
import { Rng, hash32 } from '../../../core/rng';
import { coatOf, seedOf, type Owned } from '../../../universe/capital/motor/garage';
import { clock, lay, type Turn } from '../../../universe/capital/motor/course';
import { FARES, INSPECTOR, type Fare } from '../../../universe/capital/motor/fares';
import { vanSeed } from '../../../universe/vans';
import type { Act, Sight } from '../../field';
import { Garage, motorOf } from '../../motor/garage';
import type { Car } from '../../pileup';
import { reignOf } from '../reign';
import { Driver, Track, V, Waiting, kerb, mark, metres, type Mile, type Run, type V3 } from './mile';

const a = V(), b = V();
/** What a town saw, whether or not anybody was looking. */
function wanted(M: Mile, at: V3, n: number) { const L = M.c.law, eye = () => [{ who: null, secs: 0 }]; L.eyes.push(eye); L.report('vehicle', at, n); L.eyes.splice(L.eyes.indexOf(eye), 1); }

/** A vehicle out of a showroom, for a few minutes. */
export class TestDrive implements Run {
  readonly name = 'the test drive'; over = false; private left = 200; private k: Car; private warned = false; private top = 0;
  constructor(private M: Mile, private o: Omit<Owned, 'id'>, at: { pos: V3; fwd: V3 }, private onEnd: (how: 'back' | 'late' | 'wreck', hp: number, top: number) => void) { const c = M.c; this.k = c.cars.bring(c.walker!.on, c.city!, at.pos, at.fwd, seedOf(o)); this.k.label = `${o.name}, on trial`; this.k.coat = coatOf(o.a, o.b); this.k.keys = [['H', 'Horn']]; }
  private get home() { return this.M.door(this.M.plot('showroom')!); }
  update(dt: number) {
    const M = this.M, k = this.k, c = M.c; this.left -= dt; if (M.car === k) { this.top = Math.max(this.top, Math.abs(c.cars.speed)); if (c.input.pressed('KeyH') && !c.talk.isOpen) Garage.here?.horn(this.o.horn); Garage.here?.listen(this.o.note); }
    if (k.hp <= 0 || k.blown || !c.cars.pile.cars.includes(k)) { this.end('wreck'); return; }
    if (this.left < 0 && !this.warned) { this.warned = true; c.shout('Wren Camber', 'Time! Bring it home, please. I can see you from the roof.'); } if (this.left < -75) { c.shout('Hollis Camber', 'I have telephoned somebody. I am so sorry. I did say.'); wanted(M, M.at, 1.4); this.end('late'); return; }
    if (M.car !== k && k.pos.distanceTo(this.home) < 75 && this.left < 185) this.end('back');
  }
  private end(h: 'back' | 'late' | 'wreck') { Garage.here?.listen(null); this.over = true; this.onEnd(h, this.k.hp, this.top); }
  goal() { return { title: this.k.label!, step: this.left > 0 ? `Try it out. Stop outside Camber and Daughters and get out within ${clock(this.left).slice(0, -2)}.` : 'They want it back. Stop outside Camber and Daughters and get out.' }; }
  sights() { return [mark('home', this.home, 'Camber and Daughters', this.M.at)]; }
  dispose() { Garage.here?.listen(null); if (this.M.car !== this.k) this.M.off(this.k); else this.k.label = undefined; }
}

const near = (M: Mile, p: V3) => a.copy(M.at).sub(p).length();
/** An evening at the wheel of taxi forty-one: three fares, and then one more. */
export class Taxi implements Run {
  readonly name = 'the taxi'; over = false; readonly k: Car; private n = 0; private stage: 'to' | 'ride' | 'paid' = 'to'; private fare: Fare | null = null; private from: { pos: V3; road: V3 }; private folk: Waiting | null = null; private to: { pos: V3; name: string } | null = null; private other: { pos: V3; name: string } | null = null; private t = 0; private said = 0; private rng: Rng; private order: number[]; private sum = { fast: 0, jolt: 0, high: 0, t: 0 }; private v = 0; private made = 0; private far = 0; private told = false; private hp = 0;
  constructor(private M: Mile, private seed: number, at: { pos: V3; fwd: V3 }, private last: boolean) { const c = M.c; this.rng = new Rng(hash32(seed, 0x7a11)); const keys = FARES.map(() => this.rng.next()); this.order = FARES.map((_, i) => i).sort((p, q) => keys[p]! - keys[q]!); this.k = c.cars.bring(c.walker!.on, c.city!, at.pos, at.fwd, vanSeed('taxi', 0.41)); this.k.label = 'Taxi forty-one'; this.k.coat = coatOf(4, 0); this.k.keys = [['H', 'Horn']]; this.from = this.stand(); }
  /** Somebody at a kerb, two or three blocks off. */
  private stand() { const M = this.M, V2 = M.plot('viaduct')!, r = this.rng, x = V2.cx + r.int(-1, 3), y = V2.cy + r.int(0, 2), q = kerb(M, x + 0.3 + r.range(0, 0.4), y, true); this.folk?.dispose(); const f = this.n < 3 ? FARES[this.order[this.n]!]! : null; this.fare = f; this.folk = new Waiting(M, q.pos, q.road, 1, hash32(this.seed, this.n, 5)); return q; }
  private where() { const M = this.M, all = M.plots.filter((p) => { const d = M.door(p).distanceTo(this.from.pos); return d > 500 && d < 2300 && p.def.id !== 'viaduct'; }), p = all.length ? this.rng.pick(all) : M.plot('circuit')!; return { pos: M.door(p), name: p.def.name }; }
  update(dt: number) {
    const M = this.M, c = M.c, k = this.k; this.t += dt; this.folk?.update(dt); /* Taxis are built for it: one bad landing is not the end of an evening. */ if (k.hp < this.hp && k.hp > 0 && !k.blown) k.hp += (this.hp - k.hp) * 0.6; this.hp = k.hp; if (k.hp <= 0 || k.blown || !c.cars.pile.cars.includes(k)) { c.shout('Nan Tallow', 'Forty-one! That was a GOOD taxi! Walk home and think about it!'); this.end(); return; }
    const mine = M.car === k, v = mine ? c.cars.speed : 0, jolt = Math.abs(v - this.v) / Math.max(dt, 0.01); this.v = v; if (mine && c.input.pressed('KeyH') && !c.talk.isOpen) Garage.here?.horn(1); if (!mine && M.at.distanceTo(k.pos) > 500) { c.say('You left the taxi', 'Nan Tallow has sent somebody for it.', true); this.end(); return; }
    const slow = mine && Math.abs(v) < 3 && c.cars.height(this.on) < 3.2;
    if (this.stage === 'to') { if (slow && near(M, this.from.pos) < 15) { this.folk?.dispose(); this.folk = null; const I = this.n >= 3; this.stage = 'ride'; this.t = this.said = 0; this.told = false; this.sum = { fast: 0, jolt: 0, high: 0, t: 0 }; if (I) { this.to = { pos: M.door(M.plot('viaduct')!), name: 'Seven Arches' }; const far = M.plots.filter((p) => p.ward !== 'motor').sort((p, q) => M.door(q).distanceTo(k.pos) - M.door(p).distanceTo(k.pos)).find((p) => M.door(p).distanceTo(k.pos) < 3200) ?? M.plot('circuit')!; this.other = { pos: M.door(far), name: far.def.name }; } else this.to = this.where(); this.far = near(M, this.to.pos); c.audio.coin(); const w = I ? INSPECTOR : this.fare!; c.shout(w.name, w.in); } return; }
    if (this.stage === 'paid') { if (this.t > 5) { this.n++; if (this.n > (this.last ? 3 : 2)) { c.say(`End of the evening: ${this.made} credits`, 'Nan Tallow will fetch the taxi from wherever you leave it.'); this.end(); } else { this.from = this.stand(); this.stage = 'to'; /* A boy with a hammer comes running between fares. */ k.hp = Math.max(k.hp, 100); Object.assign(k.dents, { front: 0, rear: 0, left: 0, right: 0, burnt: 0 }); } } return; }
    const q = this.sum; q.t += dt; q.fast += v * dt; if (jolt > 70) q.jolt += dt * 6; if (mine && c.cars.height(this.on) > 55) q.high += dt; const I = this.n >= 3, w = I ? INSPECTOR : this.fare!;
    if (this.said < w.talk.length && this.t > 7 + this.said * 10.5) { c.shout(w.name, w.talk[this.said++]!); if (I && this.said === 1 && !this.told) { this.told = true; setTimeout(() => { if (!this.over) c.shout('Wick Tallow, on the radio', `Forty-one? He does not know the ward. ${this.other!.name} has a very similar back way. I am only saying.`); }, 6500); } }
    for (const d of [this.to!, ...(I ? [this.other!] : [])]) if (slow && near(M, d.pos) < 20) { if (I) this.verdict(d === this.to); else this.pay(); this.stage = 'paid'; this.t = 0; return; }
  }
  private get on() { return this.M.c.walker?.on ?? (this.M.c.cars.pile as unknown as { on: never }).on; }
  private pay() { const c = this.M.c, f = this.fare!, q = this.sum, v = q.fast / Math.max(1, q.t), ok = f.likes === 'fast' ? v > 27 : f.likes === 'soft' ? q.jolt < 1.3 : f.likes === 'high' ? q.high > Math.min(14, q.t * 0.3) : true, base = 25 + Math.round(this.far * 0.035), tip = ok ? 20 + Math.round(base * 0.5) : 0; this.made += base + tip; c.deals.earn(base + tip); c.audio.coin(); c.shout(f.name, ok ? f.good : f.bad); c.say(`Fare ${base} credits${tip ? `, tip ${tip}` : ', no tip'}`, `${this.n + 1} of 3 this evening.`); motorOf(c).met[`f${FARES.indexOf(f)}`] = ok ? 2 : 1; c.keep(); }
  /** Whether the inspector got where he was going. */
  private verdict(right: boolean) {
    const c = this.M.c, R = reignOf(c), m = motorOf(c), again = (m.met.tibbet ?? 0) > 0; m.met.tibbet = right ? 1 : 2; c.keep(); R.do(right ? 'motor.tibbet' : 'motor.longway');
    if (right) { c.shout(INSPECTOR.name, 'Most punctual. Do wait. No? No. People never do.'); c.deals.earn(140); this.made += 140; c.say('Fare 140 credits', 'The Ministry has the printers. Seven Arches will have heard by morning.'); R.sway('motor', again ? 1 : 4, 'Somebody drove the inspector to the door.'); }
    else { c.shout(INSPECTOR.name, `Is this it? It is very... Driver? Driver! There is a SIGN! It says ${this.other!.name}!`); c.deals.earn(90); this.made += 90; c.say('90 credits from Wick Tallow', 'He will be all night walking back.'); R.sway('motor', again ? -2 : -7, 'An inspector has been seen in quite the wrong ward, asking the way.'); }
  }
  private end() { this.over = true; }
  goal() { const t = 'Taxi forty-one'; if (this.M.car !== this.k) return { title: t, step: 'Get into the taxi.' }; const P = this.stage === 'to' ? this.from.pos : this.stage === 'ride' ? this.to!.pos : null; if (P && near(this.M, P) < 22 && this.M.c.cars.height(this.on) > 3) return { title: t, step: 'Hold C to come down to the street, and stop.' }; if (this.stage === 'paid') return { title: t, step: 'Wait for the next call.' }; if (this.stage === 'to') return { title: t, step: `Stop beside ${this.n < 3 ? `${this.fare!.name}, ${this.fare!.title}` : 'a gentleman with a list'}.` }; if (this.n >= 3) return { title: INSPECTOR.name, step: `Take him to Seven Arches. Or somewhere else.` }; const L = this.fare!.likes; return { title: `${this.fare!.name}, ${this.fare!.title}`, step: `Drive to ${this.to!.name}${L === 'fast' ? ', as fast as you like' : L === 'soft' ? ', gently' : L === 'high' ? ', high over the roofs' : ''}, and stop.` }; }
  sights(): Sight[] { const at = this.M.at; if (this.stage === 'to') return this.M.car === this.k ? [mark('fare', this.from.pos, this.n < 3 ? this.fare!.name : 'A gentleman with a list', at, 3)] : [mark('cab', this.k.pos, 'Taxi forty-one', at, 3)]; if (this.stage === 'paid') return []; return [mark('to', this.to!.pos, this.to!.name, at, 4), ...(this.other && this.n >= 3 ? [mark('other', this.other.pos, this.other.name, at, 4)] : [])]; }
  dispose() { this.folk?.dispose(); if (this.M.car !== this.k) this.M.off(this.k); else this.k.label = undefined; }
}

/** Three printers, a street corner, and everybody in a uniform for a mile round. */
export class Getaway implements Run {
  readonly name = 'the getaway'; over = false; private stage: 'to' | 'run' = 'to'; private folk: Waiting; private at: { pos: V3; road: V3 }; private t = 0; private said = -9; private n = 0; private lost = false; private k: Car | null = null; private spotT = 0;
  constructor(private M: Mile, private home: V3, private onEnd: (won: boolean) => void) { const P = M.plot('halftrack') ?? M.plot('circuit')!; this.at = kerb(M, P.cx + 1.55, P.cy + 1, true); this.folk = new Waiting(M, this.at.pos, this.at.road, 3, 0x9217); }
  update(dt: number) {
    const M = this.M, c = M.c, k = M.car; this.t += dt; this.folk.update(dt);
    if (this.stage === 'to') {
      if (k && Math.abs(c.cars.speed) < 4 && k.pos.distanceTo(this.at.pos) < 16) { this.stage = 'run'; this.t = 0; this.k = k; this.folk.dispose(); c.shout('Ida, a printer', 'GO. Go go go. Hello. Go.'); c.audio.glass(1); wanted(M, k.pos.clone(), 4); c.announce('Lose them', 'Then bring the printers to Seven Arches', 4); } return;
    }
    if (this.k && (this.k.hp <= 0 || this.k.blown)) { c.say('The printers ran for it', 'They will find their own way home. Ask Wick Tallow again.', true); this.onEnd(false); this.over = true; return; }
    if (c.law.state === 'arrest') { c.say('You were stopped', 'The printers got out on the other side and ran. Ask Wick Tallow again.', true); this.onEnd(false); this.over = true; return; }
    if (k !== this.k) { if ((this.spotT += dt) > 45) { c.say('You left the printers in the car', 'They have gone on foot. Ask Wick Tallow again.', true); this.onEnd(false); this.over = true; } return; } this.spotT = 0;
    if (this.t - this.said > 11 && this.n < LINES.length) { this.said = this.t; const [w, l] = LINES[this.n++]!; c.shout(w, l); }
    const hot = c.law.hot; if (!hot && this.t > 8 && !this.lost) { this.lost = true; c.shout('Ida, a printer', 'Nobody. Nobody! Is it always this quiet? I do not like it at all.'); } if (hot) this.lost = false;
    if (k && !hot && this.t > 8 && k.pos.distanceTo(this.home) < 32 && Math.abs(c.cars.speed) < 4) { this.onEnd(true); this.over = true; }
  }
  goal() { const k = this.M.car; if (this.stage === 'to') return { title: 'Get the printers out', step: k ? 'Stop beside the three printers near the Straightline Works.' : 'Get into something fast. Any vehicle will do, yours or not.' }; if (k !== this.k) return { title: 'Get the printers out', step: 'They are still in the vehicle. Get back in.' }; return { title: 'Get the printers out', step: this.M.c.law.hot ? 'Lose the police: get out of their sight and stay out of it.' : 'Bring them to Seven Arches and stop in front of the viaduct.' }; }
  sights() { return this.stage === 'to' ? [mark('print', this.at.pos, 'Three printers', this.M.at, 3)] : [mark('arch', this.home, 'Seven Arches', this.M.at)]; }
  dispose() { this.folk.dispose(); }
}
const LINES: readonly (readonly [string, string])[] = [['Ida, a printer', 'It was only rulers! We printed RULERS!'], ['Oswin, also a printer', 'Official ones. Forty thousand. For every school and every builder in the city.'], ['Little Noor, an apprentice', 'They were very good rulers.'], ['Oswin, also a printer', 'They were VERY SLIGHTLY bent.'], ['Ida, a printer', 'One part in two hundred. You would never know. You would just... build. And it would all go up a little bit wrong.'], ['Little Noor, an apprentice', 'The new Ministry has been out by a whole door since spring. They have had to hang it in the wall.']];

/** A car that ought to have been brought back, and whoever is in it. */
export class Chase implements Run {
  readonly name = 'the chase'; over = false; private T: Track; private d: Driver | null = null; private k: Car | null = null; private t = 0; private hold = 0; private stage: 'lay' | 'wait' | 'go' | 'stop' | 'back' = 'lay'; private said = 0; private bump = -9; private lost = 0;
  constructor(private M: Mile, private onEnd: (how: 'back' | 'gone' | 'free') => void) {
    const Y = M.plot('scrapyard')!, r = new Rng(hash32(Math.floor(M.c.time), 0xc4a5)), x0 = Y.cx, y0 = Y.cy, turns: Turn[] = [{ x: x0 + 1.35, y: y0 + 1, h: 4 }]; let x = x0 + 2, y = y0 + 1, along = true; const lo = -2, hi = 5;
    for (let i = 0; i < 26; i++) { turns.push({ x, y, h: i < 3 ? 5 : r.chance(0.45) ? r.range(5, 9) : r.range(18, 62) }); along = !along; const from = along ? x - x0 : y - y0; let to = from; for (let q = 0; q < 12 && (to === from || Math.abs(to - from) > 3); q++) to = r.int(lo, hi); if (to === from) to = from > 1 ? from - 1 : from + 1; if (along) x = x0 + to; else y = y0 + to; }
    this.T = new Track(M, lay(turns, M.block, false), 0, [1, 1, 1], false);
  }
  update(dt: number) {
    const M = this.M, c = M.c, k = this.k; this.t += dt; if (this.stage === 'lay') { this.T.step(); if (!this.T.ready) return; this.k = M.cast(this.T.place(4, V()), this.T.dir(0, V()), vanSeed('dart', 0.77), 'The stolen Dart', coatOf(8, 14)); this.d = new Driver(M, this.k, this.T, 0, 3); this.d.s = 4; this.k.onHurt = (dv) => { if (dv < 1.5 || this.stage !== 'go' || this.t - this.bump < 1.2) return; this.bump = this.t; this.hold += 1.6; this.d!.v *= 0.7; if (this.hold < 6) c.shout('Somebody in a Dart', ['Mind the paint! It is ORIGINAL!', 'You drive like a wardrobe!', 'Stop that! I am upholstered!'][Math.floor(this.hold) % 3]!); }; this.stage = 'wait'; return; }
    if (!k || !this.d) return; if (k.hp <= 0 || k.blown || !c.cars.pile.cars.includes(k)) { if (this.stage !== 'back') c.say('The Dart is a wreck', 'Hob Tarry will not pay for it.', true); this.onEnd('gone'); this.over = true; return; }
    const gap = M.at.distanceTo(k.pos); /* Nobody stops somebody who is chasing a stolen car for the way they corner. */ c.law.deaf = this.stage === 'go' ? 'reckless' : null;
    if (this.stage === 'wait') { this.d.hold(dt, this.t, 4, 0); if (M.car && gap < 45) { this.stage = 'go'; c.shout('Somebody in a Dart', 'Oh no you do not!'); c.audio.whoosh(1); } return; }
    if (this.stage === 'go') {
      const fast = gap < 60 ? 62 : gap < 160 ? 50 : gap < 320 ? 34 : 24; this.d.drive(dt, this.t, fast, 44, 1 - 0.06 * Math.min(5, this.hold), smoothstep(0, 60, this.d.s)); if (gap < 17) this.hold += dt; else this.hold = Math.max(0, this.hold - dt * 0.25); if (gap > 650) { if ((this.lost += dt) > 14) { c.say('You lost it', 'Ask Hob Tarry. It always comes back to the same street.', true); this.onEnd('gone'); this.over = true; return; } } else this.lost = 0;
      if (this.said < CHAT.length && this.t > 14 + this.said * 12) c.shout('Somebody in a Dart', CHAT[this.said++]!);
      if (this.hold >= 6 || this.d.s > this.T.path.long - 20) { this.stage = 'stop'; this.t = 0; c.shout('Somebody in a Dart', 'All right! All RIGHT. I am coming down. Do not shout.'); } return;
    }
    if (this.stage === 'stop') { this.d.v = Math.max(0, this.d.v - dt * 22); this.d.s = Math.min(this.T.path.long - 1, this.d.s + this.d.v * dt); const p = this.T.path; while (this.d.i < p.n - 2 && p.s[this.d.i + 1]! <= this.d.s) this.d.i++; this.d.hold(dt, this.t, this.d.s, clamp(1 - this.t / 4.5, 0, 1)); if (this.t > 5 && k.is === 'law' && M.c.cars.pile.cars.includes(k)) { k.body.vx = k.body.vz = 0; } return; }
    if (this.stage === 'back' && k.pos.distanceTo(this.yard) < 50 && M.car !== k) { this.onEnd('back'); this.over = true; }
  }
  private get yard() { return this.M.door(this.M.plot('scrapyard')!); }
  acts(feet: V3): Act[] {
    const k = this.k; if (!k || this.stage !== 'stop' || this.t < 4 || k.pos.distanceToSquared(feet) > 100) return []; const M = this.M, c = M.c, shut = () => c.talk.close();
    return [{ key: 'mile/dart', pos: k.pos, reach: 5.5, label: 'Talk to the driver', first: true, do: () => c.talk.open({ name: 'Tamsin Orrery', title: 'in a Dart', line: 'My mother built this. Every rivet. They came round with a chart and said the fins were not straight, and took it, and your friend in the yard bought it off them for scrap. So. Whose is it?', options: [
      { label: 'It goes back to the yard', note: 'Drive it there yourself', pick: () => { shut(); this.stage = 'back'; M.free2(k); k.label = 'The Dart'; c.shout('Tamsin Orrery', 'Second gear sticks. She used to sing at it. You will have to sing at it.'); } },
      { label: 'I never caught you', note: 'Let her go', pick: () => { shut(); c.shout('Tamsin Orrery', 'You... Right. RIGHT. Here. It is what I had for petrol. She would have liked you.'); c.deals.earn(120); c.audio.coin(); c.say('120 credits from Tamsin Orrery', 'Hob Tarry will have to be told something.'); this.onEnd('free'); this.over = true; } }] }) }];
  }
  goal() { const t = 'The stolen Dart', s = this.stage; return s === 'lay' ? null : { title: t, step: s === 'wait' ? (this.M.car ? 'Drive up to the Dart in the street by the yard.' : 'Get into something fast. The Dart is in the street by the yard.') : s === 'go' ? `Stay close behind it or bump it. ${Math.min(99, Math.round((this.hold / 6) * 100))}% worn down.` : s === 'stop' ? 'Get out and talk to the driver.' : this.M.car === this.k ? 'Drive the Dart back to Grandfather’s, stop, and get out.' : 'Get into the Dart.' }; }
  sights() { const k = this.k; if (!k) return []; return this.stage === 'back' && this.M.car === k ? [mark('yard', this.yard, 'Grandfather’s', this.M.at)] : [mark('dart', k.pos, 'The stolen Dart', this.M.at, 3)]; }
  dispose() { this.M.c.law.deaf = null; this.T.dispose(); const k = this.k; if (k) { if (this.M.car === k) k.label = undefined; else this.M.off(k); } }
}
const CHAT = ['I have been driving since I was nine! What is your excuse?', 'You do not even know whose this IS!', 'She is not going back to be a bench!', 'Are you still there? You are very persistent. Have you thought about post?'];

/** The Dominion's new enforcement speeder, and a course drawn by somebody with a ruler. */
export class Pilot implements Run {
  readonly name = 'the test flight'; over = false; readonly k: Car; private T: Track; private stage: 'lay' | 'go' | 'line' | 'land' = 'lay'; private t = 0; private clock = 0; private next = 0; private off = 0; private in = false; private lineT: Track; private s = 0; private on = false; private told = 0; private still = 0;
  constructor(private M: Mile, at: { pos: V3; fwd: V3 }, private pad: V3, private onEnd: (how: 'passed' | 'wreck' | 'left', score: { time: number; off: number }) => void) {
    const c = M.c, W = M.plot('halftrack')!, x = W.cx, y = W.cy, d = x - metroX(M) > 4 ? -1 : 1; this.k = c.cars.bring(c.walker!.on, c.city!, at.pos, at.fwd, vanSeed('shrike', 0.9)); this.k.label = 'The Corrector'; this.k.coat = coatOf(0, 2); this.k.tune = { speed: 1.15, grip: 1.2, lift: 1.3 };
    this.T = new Track(M, lay([{ x: x + 0.5, y: y + 1, h: 10 }, { x: x + (d > 0 ? 2 : -1), y: y + 1, h: 34 }, { x: x + (d > 0 ? 2 : -1), y: y + 3, h: 70 }, { x: x + (d > 0 ? 0 : 1), y: y + 3, h: 30 }, { x: x + (d > 0 ? 0 : 1), y: y + 2, h: 15 }], M.block, false), 105, [1, 0.12, 0.08]);
    /* Under everybody who flies to work: the lowest of them are at twenty-six. */ const lx = x + (d > 0 ? 0 : 1); this.lineT = new Track(M, lay([{ x: lx, y: y + 2, h: 15 }, { x: lx, y: y - 2, h: 15 }], M.block, false), 2000, [1, 0.12, 0.08]);
  }
  private say(l: string) { this.M.c.shout('Comptroller Plumb', l); }
  update(dt: number) {
    const M = this.M, c = M.c, k = this.k; this.t += dt; if (!this.T.ready) { this.T.step(); return; } if (!this.lineT.ready) { this.lineT.step(); if (this.lineT.ready) this.lineT.trail!.group.visible = false; return; } if (this.stage === 'lay') this.stage = 'go';
    if (k.hp <= 0 || k.blown || !c.cars.pile.cars.includes(k)) { this.onEnd('wreck', { time: this.clock, off: this.off }); this.over = true; return; }
    /* On Ministry business. */ c.law.deaf = M.car === k ? 'reckless' : null;
    if (M.car !== k) { if (this.in && M.at.distanceTo(k.pos) > 220) { this.onEnd('left', { time: this.clock, off: this.off }); this.over = true; } this.T.light(this.t, dt, 0, this.stage === 'go' ? this.next : -1, true); if (this.stage !== 'land') return; }
    if (!this.in && M.car === k) { this.in = true; this.say('Through the hoops, if you please. Each of them is exactly where it ought to be. Be likewise.'); }
    if (this.stage === 'go') { this.clock += dt; const g = this.T.gates[this.next]!; a.copy(k.pos).sub(g.pos); const al = a.dot(g.fwd), w = Math.sqrt(Math.max(0, a.lengthSq() - al * al)); this.s = this.next ? this.T.gates[this.next - 1]!.s : 0; if (al > -4 && al < 28 && w < g.r + 4) { c.audio.paint(Math.min(9, this.next)); if (++this.next >= this.T.gates.length) { this.stage = 'line'; this.T.trail!.group.visible = false; this.lineT.trail!.group.visible = true; this.say('Now the line. It is straight. Be ON it. We are measuring.'); } } this.T.light(this.t, dt, this.s, this.next < this.T.gates.length ? this.next : -1, true); return; }
    if (this.stage === 'line') {
      const p = this.lineT.path; let best = 1e18, j = 0; for (let i = 0; i < p.n; i++) { const d = this.lineT.pts[i]!.distanceToSquared(k.pos); if (d < best) { best = d; j = i; } } const d = Math.sqrt(best); this.lineT.light(this.t, dt, p.s[j]!, 0, true); if (!this.on && j > 3 && d < 14) this.on = true; if (this.on) { this.off = Math.max(this.off, Math.min(99, d)); if (d > 6 && this.t - this.told > 5) { this.told = this.t; this.say(['That was a CURVE.', 'You are wandering. Citizens wander.', 'The line is there. You are here. Explain.'][Math.floor(this.t) % 3]!); } }
      if (p.s[j]! > p.long - 30 && d < 60) { this.stage = 'land'; this.lineT.trail!.group.visible = false; this.say('Adequate. Put it on the plate. Gently. It cost more than a hospital. It was a hospital.'); } return;
    }
    const d = k.pos.distanceTo(this.pad); this.still = d < 15 && Math.abs(c.cars.speed) < 2 ? this.still + dt : 0; if (this.still > 1.2 || (d < 15 && M.car !== k)) { this.onEnd('passed', { time: this.clock, off: this.off }); this.over = true; }
  }
  goal() { const t = 'The Corrector'; if (this.stage === 'lay') return null; if (this.M.car !== this.k) return { title: t, step: 'Get into the speeder on the plate.' }; return { title: t, step: this.stage === 'go' ? `Fly through the hoops. ${this.next + 1} of ${this.T.gates.length}. ${clock(this.clock)}` : this.stage === 'line' ? `Follow the straight line to its end. Furthest off it: ${Math.round(this.off)} m.` : 'Land on the round plate at the Straightline Works.' }; }
  sights(): Sight[] { const at = this.M.at; if (this.M.car !== this.k) return [mark('corr', this.k.pos, 'The Corrector', at, 3)]; if (this.stage === 'go') { const g = this.T.gates[this.next]; return g ? [{ key: 'mile-gate', pos: g.pos, label: '', sub: metres(g.pos.distanceTo(at)), css: '#ff6a5c', job: true, edge: true }] : []; } if (this.stage === 'line') return [mark('line', this.on ? this.lineT.pts[this.lineT.pts.length - 1]! : this.lineT.pts[Math.min(14, this.lineT.pts.length - 1)]!, this.on ? 'End of the line' : 'Start of the line', at, 0)]; return [mark('pad', this.pad, 'Landing plate', at, 3)]; }
  dispose() { this.M.c.law.deaf = null; this.T.dispose(); this.lineT.dispose(); if (this.M.car !== this.k) this.M.off(this.k); else this.k.label = undefined; }
}
const metroX = (M: Mile) => Math.min(...M.plots.filter((p) => p.ward === 'motor').map((p) => p.cx));
void b;

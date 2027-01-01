import type * as THREE from 'three';
import { damp } from '../../../../core/math';
import { hash32 } from '../../../../core/rng';
import { cultureOf } from '../../../../universe/culture';
import { properName } from '../../../../universe/names';
import { Rng } from '../../../../core/rng';
import { fareOf, type Leg } from '../../../../universe/seaways';
import { deckY } from '../../../../universe/seaways-ships';
import { BERTHS, PIERS, type Stead } from '../../../../universe/steads';
import type { Act, Ctx, Sight } from '../../../field';
import { asSite } from '../../kit';
import { regardOf } from '../../regard';
import { V, type Vessel } from './fleet';
import type { SeaLife } from './sealife';
import * as say from './words';

type V3 = THREE.Vector3;
const a = V(), b = V();
type Turn = 'deep' | 'raid' | 'squall' | 'music';
export const hours = (secs: number) => { const h = secs / 3600; return h < 0.2 ? `${Math.max(2, Math.round(secs / 60))} minutes` : h < 1.6 ? `${Math.round(h * 60 / 5) * 5} minutes` : `${Math.round(h)} hours`; };

/** Being carried: stepping aboard, the fare or the work instead of it, whatever happens on the way, and the other end. */
export class Voyage {
  v: Vessel | null = null; private leg = -1; private paid = false; private work = -1; private event: { k: Turn; t: number; n: number; ropes: { x: number; z: number; done: boolean }[]; note: number; wait: number; beat: number } | null = null; private had = false; private at = 0; private state = ''; private ring = 0; private last: Turn | null = null; private told = 0; /** Has been woken half way over already. */ private woken = false;
  constructor(private s: SeaLife) {}
  get c(): Ctx { return this.s.c; } get busy() { return !!this.v; }
  private get L(): Leg { return this.v!.line!.legs[this.leg]!; } private port(i: number): Stead { return this.s.seas!.ports[i]!.s; }
  /** Somebody in charge who is not steering. */
  private mate(v: Vessel) { const i = v.crew.findIndex((p) => !p.guest && p.does !== 'helm'); return Math.max(0, i); }
  private who(v: Vessel) { return { name: properName(new Rng(v.seed ^ 0x3a7e)), title: `${say.RANK[v.kind] ?? 'Mate'} of the ${v.name}` }; }
  private call(line: string) { const v = this.v!; this.c.shout(this.who(v).name, line); v.gesture = { i: this.mate(v), till: this.c.time + 3 }; }
  update(dt: number) {
    const s = this.s, c = this.c, on = s.fleet.on, v = on?.line && s.seas ? on : null;
    if (v !== this.v) { if (this.v && !v) this.left(); if (v) { this.v = v; this.leg = v.fix!.leg; const t = s.bag.ticket; this.paid = !!t && t[0] === v.key && t[1] === this.leg; this.work = -1; this.event = null; this.had = false; this.at = 0; this.woken = false; this.state = v.fix!.state; if (v.fix!.state === 'moored') { const fare = this.paid ? 0 : this.fare(); this.call(say.welcome(hash32(v.seed, this.leg, Math.floor(c.time / 300)), this.to(), Math.round(v.fix!.left / 60), fare)); } } }
    if (!this.v) return; const f = this.v.fix!, was = this.state; this.state = f.state;
    if (was === 'moored' && f.state === 'leaving') { this.leg = f.leg; this.call(say.letgo(hash32(v!.seed, 3, this.leg), this.to())); c.audio.horn((this.v.seed % 100) / 130, 0.8, true); c.audio.groan(0.25); }
    if (was === 'leaving' && f.state === 'sailing') { this.at = c.time + 32; c.announce(this.to(), hours(f.left)); }
    if (was === 'sailing' && f.state === 'arriving') c.audio.horn((this.v.seed % 100) / 130, 0.9, true);
    if (f.state === 'sailing' && f.left < 80 && this.told !== this.leg + 1) { this.told = this.leg + 1; const p = this.port(f.port); c.done(asSite(p), 'seen'); this.call(say.landfall(this.v.seed, p.name)); }
    if (f.state === 'moored' && was === 'arriving') { const p = this.port(f.port), r = regardOf(c, p, s.body); this.told = 0; c.audio.rap('wood', 0.8, 2); if (this.work >= say.WORK.length) { const pay = 35 + Math.min(100, Math.round(this.fare() * 0.8)); c.deals.earn(pay); r.add(2); c.say('Paid off', `${pay} credits for the work`); } else if (!this.paid && this.fare() > 0 && this.at) { r.add(-1.5); c.say('You did not pay', 'The mate lets you go this once. They will remember it here.', true); } else if (this.at) r.add(1); this.paid = false; this.work = -1; this.leg = f.leg; this.had = false; this.at = 0; this.woken = false; s.bag.ticket = null; c.keep(); }
    if (!this.event && !this.had && f.state === 'sailing' && this.at && c.time > this.at && f.left > 110) this.begin();
    if (this.event) this.play(dt);
    // A bell every now and then, so that a ship at night is somewhere.
    if ((this.ring -= dt) < 0) { this.ring = 45 + (this.v.seed % 30); if (f.state !== 'moored' && this.v.f.engine < 1) { c.audio.chime(81, 0.5, 1.4); c.audio.chime(81, 0.4, 1.8); } if (f.speed > 1) c.audio.beast('creak', 0.4, 3); }
  }
  private to() { return this.port(this.v!.fix!.state === 'moored' || this.v!.fix!.state === 'leaving' ? this.v!.line!.legs[this.v!.fix!.leg]!.to : this.L.to).name; }
  private fare() { const v = this.v!; return v.line!.trade === 'fishing' ? 0 : fareOf(v.line!, this.leg); }
  private left() { this.v = null; this.event = null; }
  // ---- Something on the way
  private begin(force?: Turn) {
    const s = this.s, c = this.c, v = this.v!, seed = hash32(v.seed, Math.floor(c.time / 200)), deep = -s.body.heightAt(a.copy(v.pos).normalize()); let k = force ?? (v.line!.trade === 'sights' ? 'deep' : (['deep', 'raid', 'squall', 'music'] as const)[seed % 4]!); if (k === this.last) k = (['squall', 'music', 'deep', 'raid'] as const)[seed % 4]!; if (k === 'deep' && deep < 20) k = 'squall'; if (k === 'raid' && v.line!.trade === 'fast') k = 'music'; this.last = k; this.had = true; const f = v.f, rope = [[f.rail1[0], f.rail1[1]], [f.gate[0], f.gate[1]], [f.bunk[0], f.bunk[1]]].map(([x, z]) => ({ x: x!, z: z!, done: false }));
    this.event = { k, t: 0, n: 0, ropes: rope, note: 0, wait: 0, beat: 0 }; if (k === 'squall') { this.call(say.squall(seed)); s.blowUp(62); c.audio.whoosh(1); } else if (k === 'raid') { const me = () => ({ pos: v.pos, head: v.head, speed: v.speed, beam: v.f.B }); if (!s.sport.pirates(me)) { this.event = null; this.had = false; this.at = c.time + 25; return; } this.call(say.RAID); } else if (k === 'deep') { this.call(say.DEEP[seed % 3]!); s.sport.wake(() => ({ pos: v.pos, head: v.head, speed: v.speed })); } else { this.call(`Somebody has brought out a ${cultureOf(s.body.def).music}. Sit down if you like. Clap if you can.`); }
  }
  /** For the script, and for nobody else. */ force(k: Turn) { this.at = 1; this.event = null; this.begin(k); }
  private over(line?: string) { this.event = null; if (line) this.call(line); const c = this.c; this.s.later(4, () => { if (this.v && this.v.fix!.state === 'sailing' && this.v.fix!.left > 200) c.say('The bunk is free', `Turn in there and sleep until ${this.to()}.`); }); }
  private play(dt: number) {
    const e = this.event!, c = this.c, s = this.s, C = cultureOf(s.body.def); e.t += dt;
    if (e.k === 'deep') { if (!s.sport.deep && e.t > 5) this.over(say.afterDeep(C)); }
    else if (e.k === 'raid') { const r = s.sport.raid; if (!r || !r.live) { if (r?.state === 'struck') { c.deals.earn(40); this.over('Ha! Look at them. Drinks are on the ship tonight, and here is forty from the strongbox.'); regardOf(c, this.port(this.L.to), s.body).add(2); } else this.over('Well. Nobody hurt. I have had worse Tuesdays.'); } }
    else if (e.k === 'squall') { const left = e.ropes.filter((r) => !r.done).length; if (!left) { c.deals.earn(25); regardOf(c, this.port(this.L.to), s.body).add(1.5); s.calm(); this.over('That is how it is done! 25 credits, and something hot from the galley.'); c.armed.kit.hull = Math.min(100, c.armed.kit.hull + 30); } else if (e.t > 64) this.over('We lost a sail and some dignity. We have more sails.'); }
    else { const T = (this.tune ??= say.tuneOf(s.body.def.seed)), bpm = 0.36; if ((e.wait -= dt) < 0) { const n = T[e.note % T.length]!; c.audio.chime(n.midi, 0.8, 0.5 + n.beats * 0.4, 0.2); if (e.note % 2 === 0) c.audio.chime(T[0]!.midi - 12, 0.35, 1, -0.2); if (e.note % 4 === 0) c.audio.rap('drum', 0.35, 1); e.wait += n.beats * bpm; e.note++; } e.beat = (e.t / bpm / 2) % 1; const v = this.v!; if (e.note % 6 === 0) v.gesture = { i: (e.note / 6) % v.crew.length, till: c.time + 1.2 };
      if (e.note >= T.length * 2) { const good = e.n >= 8; this.over(good ? `Look at that, hands like a local. ${C.thanks}` : `${C.bye} Same again tomorrow.`); if (good) { c.pack.add('chart', 1); c.say('A chart, drawn on the back of the music', 'In your pack'); } this.s.later(7, () => c.read(`A tale told on the ${v.name}`, C.tale)); } }
  }
  private tune: ReturnType<typeof say.tuneOf> | null = null;
  private talk() {
    const c = this.c, v = this.v!, w = this.who(v), C = cultureOf(this.s.body.def), f = v.fix!, fare = this.fare(), bye = { label: 'Leave it there', pick: () => c.talk.close() }, open = (line: string): void => c.talk.open({ ...w, line, options: [...(fare && !this.paid && this.work < 0 && v.line!.trade !== 'fishing' ? [{ label: `Pay the fare to ${this.to()}`, note: `${fare} credits`, off: c.deals.p.credits < fare ? 'You have not got that much' : undefined, pick: () => { c.deals.earn(-fare); c.audio.coin(); this.paid = true; this.s.bag.ticket = [v.key, this.leg]; c.keep(); open('Lovely. Here is a ticket. Nobody will ever ask to see it.'); } }, { label: 'I would rather work', note: 'Four jobs on deck, paid at the other end', pick: () => { this.work = 0; open('Good. Start with that sheet by the rail, then find the next thing that wants doing.'); } }] : []), ...(this.sleepy ? [{ label: `Wake me at ${this.to()}`, note: 'Sleep until landfall', off: this.idle ?? undefined, pick: () => { c.talk.close(); this.sleep(); } }] : []), { label: 'Where are we bound?', pick: () => open(say.bound(v.seed, this.to(), f.state === 'moored' ? `${hours(this.v!.line!.legs[f.leg]!.secs)} once we let go` : `${hours(f.left + (f.state === 'leaving' ? this.L.secs : 0))} from here`, C)) }, { label: 'Tell me about the ship', pick: () => open(say.ship(v.name, v.kind)) }, { label: 'And the sea?', pick: () => open(say.sea(hash32(v.seed, this.told, Math.floor(c.time / 60)), C)) }, bye] });
    const hi = C.hello.replace(/[.,]+$/, ''), well = /[!?]$/.test(hi) ? hi : `${hi}.`; open(this.paid ? `${well} Settled in?` : `${well} ${fare ? `It is ${fare} to ${this.to()}, or you can make yourself useful.` : 'We are only out for the fish. Come along, if you do not mind the company.'}`);
  }
  /** Onto the pier she lies at. */
  private ashore() { const s = this.s, v = this.v!, w = this.c.walker, q = s.seas!.ports[v.fix!.port]!.quay, B = BERTHS[v.line!.legs[v.fix!.leg]!.fromBerth]!; if (!w) return; const p = q.at(B.x - B.side * 1.9, B.z + Math.min(8, Math.max(-8, -v.f.gate[1]))).multiplyScalar(s.R + PIERS.deck + 0.06); w.pos.copy(p); w.vel.set(0, 0, 0); s.fleet.on = null; this.c.audio.rap('wood', 0.6, 1); }
  acts(feet: V3): Act[] {
    const s = this.s, c = this.c, out: Act[] = [], v = this.v; if (c.riding || c.room) return out;
    if (!v) { if (s.fleet.on) return out; for (const x of s.fleet.ships.values()) { if (!x.line || x.pos.distanceToSquared(feet) > (x.radius + 9) ** 2) continue; const l = x.to(feet, a), side = Math.sign(l.x || 1), z = Math.max(-x.f.L * 0.38, Math.min(x.f.L * 0.38, l.z)), st = x.fix!.state, to = this.s.seas!.ports[x.line.legs[x.fix!.leg]!.to]!.s.name; if (Math.abs(l.x) - x.f.B / 2 > 5.2 || Math.abs(l.z) > x.f.L * 0.5 + 3) continue; const round = x.line.legs.length === 1; out.push({ key: `go${x.key}`, pos: x.from(side * x.f.B * 0.5, Math.max(0.2, Math.min(deckY(x.f, z), l.y + 0.3)), z), reach: 4.9, label: c.walker?.swimming ? `Climb aboard the ${x.name}` : st === 'moored' ? `Step aboard the ${x.name}, ${round ? x.line.trade === 'sights' ? 'out to see the big ones and back' : 'out for fish and back' : `for ${to}`}` : `Jump aboard the ${x.name}`, do: () => s.step(x) }); } return out; }
    const f = v.fix!, at = (x: number, z: number) => v.deck(x, z, V()); if (f.state === 'moored') out.push({ key: 'ashore', pos: at(v.f.gate[0], v.f.gate[1]), reach: 2.3, label: `Step ashore at ${this.port(f.port).name}`, do: () => this.ashore() }); const m = v.crew[this.mate(v)]!; const look = v.crew.find((p) => p.does === 'look'), spare = !look || look === m ? v.f.gate : [look.x, look.z] as const; out.push({ key: 'mate', pos: at(m.x, m.z), reach: 2.4, label: `Talk to the ${(say.RANK[v.kind] ?? 'mate').toLowerCase()}`, do: () => this.talk() });
    const e = this.event; if (e?.k === 'squall') e.ropes.forEach((r, i) => { if (!r.done) out.push({ key: `rope${i}`, pos: at(r.x, r.z), reach: 2, label: 'Haul it in', hold: 1.5, do: () => { r.done = true; c.audio.beast('creak', 0.9, 1.5); c.audio.rap('wood', 0.8, 2); c.shake(0.1); } }); }); else if (e?.k === 'music') out.push({ key: 'clap', pos: feet.clone(), reach: 1, label: 'Clap', do: () => { const good = e.beat < 0.22 || e.beat > 0.78; c.audio.rap('soft', 1, good ? 3 : 1); if (good) { e.n++; c.audio.chime(84 + (e.n % 5) * 2, 0.3, 0.2); } } });
    else if (this.work >= 0 && this.work < say.WORK.length && f.state !== 'moored') { const spot = [v.f.rail1, v.f.gate, v.f.bunk, spare][this.work]!, n = this.work; out.push({ key: `job${n}`, pos: at(spot[0], spot[1]), reach: 2, label: say.WORK[n]![0], hold: n === 3 ? 5 : 2.2, do: () => { if (n === 2) { c.audio.chime(81, 1, 2); c.audio.chime(81, 1, 2.4); } else c.audio.beast('creak', 0.7, 1.4); this.work++; this.call(this.work >= say.WORK.length ? 'That is everything. You are paid when we tie up.' : say.WORK[n]![1]); } }); }
    if (this.sleepy) out.push({ key: 'bunk', pos: at(v.f.bunk[0], v.f.bunk[1]), reach: 1.9, label: `Sleep until ${this.to()}`, hold: 0.8, off: this.idle ?? undefined, do: () => this.sleep() });
    return out;
  }
  /** Whether there is enough of the way left to sleep through, and nothing going on. */
  private get sleepy() { const f = this.v?.fix; return !!f && !this.event && f.state === 'sailing' && f.left > 130; }
  /** Why not, for somebody who said they would work. */
  private get idle() { return this.work >= 0 && this.work < say.WORK.length ? 'Finish your jobs on deck first' : null; }
  /** The middle of it goes by. Everybody else’s ships have gone where they were going, too. On a long way over, somebody rings the bell half way. */
  sleep() {
    const c = this.c, f = this.v!.fix!; c.audio.chime(81, 1, 2); c.armed.kit.hull = 100;
    if (!this.woken && f.left > 2400) { const nap = f.left * 0.5; this.woken = true; this.had = false; this.at = c.time + nap + 7; c.rest(nap); c.announce('Half way over', 'The bell is ringing. Something is happening on deck'); return; }
    c.rest(Math.max(0, f.left - 84)); this.had = true; c.announce('Landfall', `${this.to()} is ahead`);
  }
  goal(): { title: string; step: string } | null { const v = this.v, e = this.event; if (!v) return null; const f = v.fix!; if (e?.k === 'squall') return { title: 'Squall', step: `Haul in the ropes, ${e.ropes.filter((r) => r.done).length} of ${e.ropes.length}` }; if (e?.k === 'raid' && this.s.sport.raid) return { title: 'Raiders', step: `Shoot back from the deck, or stay low. ${3 - Math.min(3, this.s.sport.raid.v.down.size)} more and they strike` }; if (e?.k === 'deep') return { title: 'Something under the ship', step: 'Look over the side' }; if (e?.k === 'music') return { title: 'Music on deck', step: 'Clap on the beat with E' }; if (this.work >= 0 && this.work < say.WORK.length && f.state !== 'moored') return { title: `Working aboard the ${v.name}`, step: say.WORK[this.work]![0] }; return { title: `${v.name}, for ${this.to()}`, step: f.state === 'moored' ? `Leaves in ${f.left < 60 ? `${Math.ceil(f.left / 10) * 10} seconds` : `${Math.ceil(f.left / 60)} minutes`}` : f.state === 'leaving' ? 'Leaving harbour' : f.state === 'arriving' ? 'Coming alongside' : `${hours(f.left)} to go. ${this.idle ? 'Work to do' : this.sleepy ? 'Sleep in the bunk to skip ahead' : 'Look around'}` }; }
  sights(feet: V3): Sight[] { const v = this.v, out: Sight[] = [];
    // The ship there is a ticket for, until they are on it.
    if (!v) { const t = this.s.bag.ticket, x = t && this.s.fleet.ships.get(t[0]); if (!x?.fix || !x.line) return out; const d = x.pos.distanceTo(feet), st = x.fix.state, n = x.line.legs.length; if (d < 2200 && d > 8 && (st === 'moored' ? x.fix.leg === t![1] : n > 1 && st !== 'leaving' && (x.fix.leg + 1) % n === t![1])) out.push({ key: 'ticket', pos: V().copy(x.pos).addScaledVector(x.up, 5), label: x.name, sub: st === 'moored' ? `Your ship, leaves in ${x.fix.left < 90 ? 'a minute' : `${Math.round(x.fix.left / 60)} minutes`}` : 'Your ship, coming in', job: true, edge: true }); return out; } const put = (key: string, x: number, z: number, label: string) => { const p = v.deck(x, z, V()); if (p.distanceTo(feet) > 2) out.push({ key, pos: p.addScaledVector(v.up, 1.3), label, sub: '', job: true, edge: true }); }; const e = this.event; if (e?.k === 'squall') e.ropes.forEach((r, i) => { if (!r.done) put(`r${i}`, r.x, r.z, 'Rope'); }); else if (this.sleepy && !this.idle) put('bunk', v.f.bunk[0], v.f.bunk[1], 'Bunk'); return out; }
  /** Slow canvas in a blow. */ dispose() { this.v = null; void damp; void b; }
}

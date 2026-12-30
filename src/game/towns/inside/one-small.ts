import * as THREE from 'three';
import { HUES, caravan, patterns, shed, type CourtSet, type PatternSet, type ShedSet } from '../../../render/inside-one-small';
import { ITEM } from '../../../universe/items';
import { FRAME } from '../../../universe/smallarms';
import type { Act, Ctx, Sight } from '../../field';
import type { Guest } from '../../people';
import { rarest } from '../../places/favours';
import { bearing, howFar } from '../../places/leads';
import { DO } from './one-folk';
import { Inside } from './one-room';
import { DICE, KNOCKS, PEAL, RING, SWAPS, called, cast, hueing, hunt, huntPay, sour, type Call, type Hunt } from './one-rules-small';
import type { InsideOf } from './index';

const at = (p: readonly number[]) => new THREE.Vector3(p[0], p[1], p[2]);
const ROWS = ['far', 'middle', 'near'], HP = Math.PI / 2;

/** The customs shed at the Container Docks: nine boxes, one with a room behind its back wall, and a hand to knock with. And the shelf of what nobody came back for. */
export class Shed extends Inside {
  private set: ShedSet; private officer: Guest; private keeper: Guest; private docker: Guest; private job: { h: Hunt; done: boolean[]; left: number; told: boolean } | null = null; private rest = 0;
  constructor(c: Ctx, of: InsideOf) {
    super(c, of, 45); const S = (this.set = shed(this.deck, hueing(of.seed))), F = this.folk, m = S.m; this.deck.seal(); S.mark([], -1);
    this.officer = F.guest(1, 'officer', 'Customs officer', S.officer[0], S.officer[2], -m * HP, () => this.desk(), { reach: 3.2 }); this.keeper = F.guest(2, 'keeper', 'Keeper of unclaimed goods', S.keeper[0], S.keeper[2], m * HP, () => this.shelf(), { reach: 3.1 }); this.docker = F.guest(3, 'docker', 'Stevedore', m * 5.4, 3.6, -m * 0.6, () => this.gossip(), { reach: 2.6, staff: false });
    F.hand(10, -9.9, -1.2, 0, DO.sort, { title: 'inspector', line: 'I open the ones that are too tidy.' }); F.hand(11, 9.9, -7.4, Math.PI, DO.write, { title: 'inspector' }); F.hand(12, m * 14.2, 12.95, Math.PI, DO.sit, { sit: true, staff: false, line: 'They have found a mistake in my papers. I am hoping it is one of the small ones.' }); F.hand(13, -4.8, 14.6, Math.PI, DO.sit, { sit: true, staff: false }); F.hand(14, 3.9, 14.6, Math.PI, DO.sit, { sit: true, staff: false }); F.hand(15, m * 9.6, 1.9, -m * 2.2, DO.point, { title: 'crane driver' });
    F.way(-6, 2.2, 6, 2.2); F.way(-3.85, -12, -3.85, 1.6); F.way(3.85, 1.6, 3.85, -12); F.way(-4, 12.4, 4, 12.4); F.way(m * 9, 11, m * 15, 11); F.stroll(7);
  }
  protected step(dt: number) { if (this.rest > 0 && (this.rest -= dt) <= 0 && !this.job) this.set.mark([], -1); }
  private desk() {
    const g = this.officer, J = this.job, n = this.times('hunt', 3); if (J) return this.talk(g, `One of the nine has a wall that is not the back. It is not a ${HUES[J.h.notHue]!.name} one, I know that much from the paint on the docket. ${J.left} knocks left. After that whoever owns it will have heard you.`);
    if (n >= 3) return this.talk(g, 'You have found all there was to find. I have written to my superiors that the shed is honest. They have asked what is wrong with it.');
    this.talk(g, `One of those nine boxes is shorter inside than out. I cannot open them all: the owners shout. But anybody may knock. ${KNOCKS} knocks, no more, and I pay ${huntPay(n)} credits if you find it.`, [{ label: 'Look for the hollow one', note: `${huntPay(n)} credits`, pick: () => { this.shut(); const h = hunt(this.of.seed, n); this.job = { h, done: Array.from({ length: 9 }, () => false), left: KNOCKS, told: false }; this.set.mark([], -1); this.c.say(`It is not a ${HUES[h.notHue]!.name} one`, 'The stevedore in the hall may know more. Then knock.'); } },
      { label: 'What do people hide?', pick: () => this.talk(g, 'Last month, eleven clocks. The month before, a pianist. He had paid for the box, so it was only the clocks I could do anything about.') }]);
  }
  private gossip() { const J = this.job, g = this.docker; if (!J) return this.talk(g, 'I put them down where I am told, and somebody else picks them up. In between they are nobody’s business, which is why everybody asks me.'); J.told = true; this.talk(g, `I never said this. The odd one swung wrong on the hook, and I remember it because I nearly lost a foot. I was not working the ${ROWS[J.h.notRow]!} row that day. So it is not in the ${ROWS[J.h.notRow]!} row.`, [], 'I never heard it'); }
  private knock(i: number) {
    const J = this.job!, c = this.c; J.done[i] = true; J.left--; const hit = i === J.h.hollow; this.set.mark(J.done, hit ? i : -1); c.audio.rap(hit ? 'drum' : 'metal', 1, 0.9);
    if (hit) { this.job = null; this.rest = 25; const pay = huntPay(this.times('hunt', 3)); this.again('hunt', 3); c.deals.earn(pay); c.audio.coin(); const f = c.world.sys.civ.faction?.id; if (f !== undefined) c.deals.regard(f, 1); c.say('It rings at the back', `That is the one. Paid ${pay} credits`); this.say(this.officer, 'There is a bed in there. And a kettle. It is nicer than my office.'); return; }
    if (J.left) c.say('Dull all the way in', `It is full. ${J.left} knock${J.left > 1 ? 's' : ''} left`); else { this.job = null; this.rest = 8; this.again('hunt', 3); c.audio.deny(); c.say('That was the last knock', 'Whoever owns it has heard you. No pay this time.', true); }
  }
  private shelf() {
    const g = this.keeper, c = this.c, n = this.times('box', 3), cost = 60 + n * 30, poor = c.deals.p.credits < cost; this.talk(g, n >= 3 ? 'That is all I may sell this year. The rest have to stay lost a little longer, in case.' : 'A year and a day on the shelf, and then it is sold as it stands. I am not allowed to look inside. I am not allowed to say that I have, either.', [n < 3 && { label: 'Buy a box, unopened', note: `${cost} credits`, off: poor ? 'You cannot afford it' : undefined, pick: () => { this.shut(); c.deals.earn(-cost); this.again('box', 3); c.audio.lid(0.7, true); c.loot({ seed: this.of.seed, tier: 2 }, n === 2 ? 'relic' : 'crate', 40 + n, 'An unclaimed box'); } }, { label: 'Does anybody ever come back?', pick: () => this.talk(g, 'One did. Forty years late, for a hat. It was not a good hat. I have never seen anybody so happy.') }]);
  }
  protected override stop() { this.job = null; }
  protected offers(): Act[] { const J = this.job; return J ? this.set.boxes.map((b, i): Act => ({ key: `box${i}`, pos: at(b), reach: 1.8, label: J.done[i] ? 'You have knocked here' : `Knock on the ${HUES[J.h.hues[i]!]!.name} box`, off: J.done[i] ? 'It is full' : undefined, do: () => this.knock(i) })) : []; }
  override sights(): Sight[] { const J = this.job; return J && !J.told && !this.upset ? [{ key: 'docker', pos: this.docker.post!.pos.clone().setY(2.5), label: 'Stevedore', sub: 'Knows which row', job: true, edge: true }] : []; }
}

/** The Caravan Court, indoors: a fire with a storyteller at it, a table with dice on it, and tea. */
export class Caravan extends Inside {
  private set: CourtSet; private dicer: Guest; private teller: Guest; private tea: Guest; private down: { call: Call; stake: number; a: number; b: number; t: number } | null = null;
  constructor(c: Ctx, of: InsideOf) {
    super(c, of, 45); const S = (this.set = caravan(this.deck)), F = this.folk, m = S.m; this.deck.seal(); S.throw(3, 4);
    this.dicer = F.guest(1, 'dicer', 'Keeper of the dice', S.dice[0] - m * 1.25, S.dice[2] + 0.4, m * HP, () => this.table(), { reach: 3.2, kin: 'tessar' }); this.teller = F.guest(2, 'teller', 'Storyteller', S.teller[0], S.teller[2], 0.1, () => this.tale(), { reach: 2.6, kin: 'thessil' }); this.tea = F.guest(3, 'tea', 'Tea maker', S.tea[0], S.tea[2], -m * HP, () => this.cup(), { reach: 3 });
    for (let i = 0; i < 5; i++) { if (i === 2) continue; const a = 0.5 + i * 0.535 + Math.PI; F.hand(10 + i, Math.cos(a) * 3.1, -5 + Math.sin(a) * 3.1, Math.atan2(-Math.cos(a), -Math.sin(a)), DO.sit, { sit: true, staff: false }); } F.hand(16, S.dice[0] + 0.5, S.dice[2] - 1.35, 0, DO.point, { staff: false, line: 'I am only watching. I have been only watching since my wages ran out.' }); F.hand(17, S.dice[0] + m * 0.2, S.dice[2] + 1.45, Math.PI, DO.mind, { staff: false }); for (const [i, x] of [-0.7, 0.8].entries()) F.hand(18 + i, m * 15.45 + x, 3.35, Math.PI, DO.sit, { sit: true, staff: false });
    F.way(-6.4, 10.6, 6.4, 10.6); F.way(-m * 5.6, 4.6, -m * 5.6, -10); F.way(m * 5.4, -10, m * 5.4, 7); F.way(m * 8, -2, m * 12.6, -1.6); F.stroll(8);
  }
  protected step(dt: number) {
    const D = this.down, c = this.c; if (!D || (D.t -= dt) > 0) return; this.down = null; const won = called(D.a, D.b) === D.call, n = won ? Math.round(D.stake * DICE[D.call]) : 0;
    if (won) { c.deals.earn(n); c.audio.coin(); } else c.audio.deny(); c.say(`${D.a} and ${D.b}. ${D.a + D.b}`, won ? `You win ${n} credits` : `${D.stake} credits lost`, !won); if (D.a === D.b) this.say(this.dicer, 'A pair. In my town one has to kiss a goat for that. You are excused.');
  }
  private table() {
    const g = this.dicer, have = this.c.deals.p.credits; if (this.down) return this.talk(g, 'They are still rolling. Do not breathe on them.');
    const stake = (call: Call, how: string) => ({ label: how, note: `Pays ${DICE[call]} for 1`, off: have < 10 ? 'The smallest stake is 10 credits' : undefined, pick: () => this.talk(g, `${how}. How much?`, [10, 50, 200].map((n) => ({ label: `${n} credits`, note: `Wins ${Math.round(n * DICE[call])}`, off: have < n ? 'You cannot afford it' : undefined, pick: () => { this.shut(); const k = this.times('dice', 80), [a, b] = cast(this.of.seed ^ (Math.floor(this.c.time) & 0xffff), k); this.c.deals.earn(-n); this.again('dice', 80); this.down = { call, stake: n, a, b, t: 1.3 }; this.set.throw(a, b); this.c.audio.rap('wood', 1, 0.5); } })), 'Not that') });
    this.talk(g, 'Two dice, twelve sides that matter, and the table is level. I checked it myself, which I tell you so that you can be insulted. Under seven, seven, or over?', [stake('under', 'Under seven'), stake('seven', 'Seven exactly'), stake('over', 'Over seven')], 'I will keep my money');
  }
  private spot() { return rarest(this.c, 20000); }
  private tale() {
    const g = this.teller, c = this.c, told = this.has('tale'), s = told ? null : this.spot(); this.talk(g, told ? 'You have had the one with the place in it. The others only have people in them. Sit, if you like. This one starts with a bridge.' : 'I walk from town to town and I tell each one about the others. Most of it is true. One of them is about a place that nobody has written down.', [
      s && { label: 'Tell me about the place', note: 'Marks an unknown place on this world', pick: () => { this.done('tale'); c.done(s, 'seen'); c.done(s, 'led'); const to = s.dir.clone().multiplyScalar(c.near.length()), far = to.distanceTo(c.near); this.talk(g, 'I was young and I was lost, and those are the same thing with different shoes. I saw it at evening and I did not go in. I have told it every night since, and every night I go a little nearer. You go. Then come back and tell me how it ends.', [], 'I will'); c.audio.discover(); c.say(s.name, `Marked on your map. ${howFar(far)}, ${bearing(c.near, to)}`); } },
      !told && !s && { label: 'Tell me about the place', off: 'There is nothing within a day’s walk that you do not know', pick: () => undefined }, { label: 'Tell me a short one', pick: () => this.talk(g, ['A trader sold the same camel in three towns, and in the fourth the camel sold the trader. The camel is doing well. It has a stall.', 'Two sisters divided a well. One took the top half and one took the bottom half. They have not been thirsty or on speaking terms since.', 'A man walked round the world to get away from his neighbour. He came home from the other side, and the neighbour had just finished repairing his fence.'][Math.floor(this.t) % 3]!) }]);
  }
  private cup() {
    const g = this.tea, c = this.c, K = c.armed.kit, hurt = K.hull < FRAME.hull - 0.5; this.talk(g, 'Tea is five credits. It does nothing for you, I suppose, being what you are. People like you order it all the same and hold it. I have never asked.', [{ label: 'A cup of tea', note: hurt ? '5 credits. It helps to sit still for a while' : '5 credits', off: c.deals.p.credits < 5 ? 'You cannot afford it' : undefined, pick: () => { c.deals.earn(-5); c.audio.rap('china', 0.8, 0.4); K.hull = Math.min(FRAME.hull, K.hull + 25); this.talk(g, 'There. Both hands. You see? Everybody does that.', [], 'Thank you'); } }, { label: 'Who comes here?', pick: () => this.talk(g, 'Whoever is between two places. That is everybody, but these know it.') }]);
  }
  protected override stop() { if (this.down) { this.c.deals.earn(this.down.stake); this.down = null; } }
  protected offers(): Act[] { return []; }
}

/** The Casting Yard's pattern shop: five bells, one of them false, and somebody who would like to know which before the customer does. */
export class PatternShop extends Inside {
  private set: PatternSet; private master: Guest; private scales: Guest; private job: { bad: number; heard: boolean[] } | null = null; private hush = 0;
  constructor(c: Ctx, of: InsideOf) {
    super(c, of, 45); const S = (this.set = patterns(this.deck)), F = this.folk, m = S.m; this.deck.seal();
    this.master = F.guest(1, 'master', 'Bell founder', S.master[0], S.master[2], 0, () => this.ask(), { reach: 2.8, kin: 'korrum' }); this.scales = F.guest(2, 'scales', 'Weigher', S.scales[0], S.scales[2], -m * HP, () => this.swap(), { reach: 3 });
    F.hand(10, -m * 8.3, -2, -m * HP, DO.sort, { title: 'pattern maker', line: 'It has to be a little bigger than the thing. Metal shrinks when it cools. So does everybody.' }); F.hand(11, -m * 3.4, 2.9, Math.PI, DO.mind, { title: 'caster' }); F.hand(12, -m * 3.4, 6.5, Math.PI, DO.hammer, { title: 'moulder' }); F.hand(13, m * 2.8, 0.3, 0, DO.sort, { title: 'moulder' }); F.hand(14, -m * 8.2, 7.4, -m * HP, DO.write, { title: 'clerk of patterns' }); for (const x of [-4.6, 3.4]) F.hand(15 + x, x, 12.95, Math.PI, DO.sit, { sit: true, staff: false });
    F.way(-6, 10.6, 6, 10.6); F.way(m * 5.4, -4, m * 5.4, 9); F.way(-m * 5.8, 9, -m * 5.8, -4.4); F.way(m * 7, 4.4, m * 13, 4.2); F.stroll(7);
  }
  protected step(dt: number) { this.hush = Math.max(0, this.hush - dt); }
  private ask() {
    const g = this.master, J = this.job, n = this.times('bells', 3), pay = [90, 70, 50][Math.min(2, n)]!, NAME = ['The largest', 'The second', 'The middle one', 'The fourth', 'The smallest'];
    if (J) return this.talk(g, J.heard.some(Boolean) ? 'Well? Which one is lying?' : 'Go and strike them. I will not say anything. I have been told that my face says it.', J.heard.some(Boolean) ? NAME.map((label, i) => ({ label, note: J.heard[i] ? 'You have heard it' : 'You have not struck it', pick: () => this.answer(i, pay) })) : [], 'Let me listen again');
    if (n >= 3) return this.talk(g, 'They are all true now. I struck them this morning, one after the other, and then again, for no reason.');
    this.talk(g, `Five bells for one tower. They were poured from one ladle, and one of them has gone wrong as it cooled. There is a voice under its voice. Strike them, tell me which, and it is ${pay} credits. I know already. I want to hear that it is not only me.`, [{ label: 'Listen to the bells', note: `${pay} credits`, pick: () => { this.shut(); this.job = { bad: sour(this.of.seed, n), heard: PEAL.map(() => false) }; this.c.say('Strike the bells', 'One of the five is false. Then tell the founder which.'); } }, { label: 'What happens to the false one?', pick: () => this.talk(g, 'Back in the pot. It does not mind. It gets to be a bell again, and the second time they are always a bit more careful.') }]);
  }
  private answer(i: number, pay: number) { const J = this.job!, c = this.c, ok = i === J.bad; this.job = null; this.again('bells', 3); if (ok) { c.deals.earn(pay); c.audio.coin(); c.say('That is the one', `Paid ${pay} credits`); this.talk(this.master, 'Yes. You hear it. My apprentice says they are all lovely. He is a kind boy and he will have to do something else.', [], 'Glad to help'); } else { c.audio.deny(); c.say('That one is true', 'No pay this time.', true); this.talk(this.master, `No. That one is as true as they come. It was number ${J.bad + 1}, counted from the largest. Never mind. Half the town has married under worse.`, [], 'I see'); } }
  private strike(i: number) { const J = this.job, c = this.c, bad = J?.bad === i, k = PEAL[i]!; this.set.strike(i); this.hush = 0.5; c.audio.chime(k, 1, 1.6); if (bad) c.audio.chime(k + 0.55, 0.9, 1.6); if (J) { J.heard[i] = true; c.say(['The largest bell', 'The second bell', 'The middle bell', 'The fourth bell', 'The smallest bell'][i]!, RING[bad ? 1 : 0]); } }
  private swap() {
    const g = this.scales, c = this.c; this.talk(g, 'Metal for metal, by weight, and the foundry takes its share for the fire. No money. I do not trust money. It has been too many people’s.', SWAPS.map((s) => ({ label: `${ITEM[s.give]!.name} x${s.n} for ${ITEM[s.get]!.name.toLowerCase()} x${s.k}`, note: `You have ${c.pack.count(s.give)}`, off: c.pack.count(s.give) < s.n ? `You need ${s.n}` : undefined, pick: () => { c.pack.take(s.give, s.n); c.pack.add(s.get, s.k); c.audio.crash(0.2, 0.6); this.swap(); } })));
  }
  protected override stop() { this.job = null; }
  protected offers(): Act[] { return this.set.bells.map((b, i): Act => ({ key: `bell${i}`, pos: at(b), reach: 1.45, label: 'Strike the bell', do: () => { if (!this.hush) this.strike(i); } })); }
}

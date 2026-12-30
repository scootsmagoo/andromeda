import * as THREE from 'three';
import { museum, salon, salvage, type MuseumSet, type SalvageSet } from '../../../render/inside-one-small';
import { hash32 } from '../../../core/rng';
import { ITEM } from '../../../universe/items';
import { PEOPLES, PEOPLE_IDS } from '../../../universe/peoples';
import { FRAME } from '../../../universe/smallarms';
import type { Act, Ctx, Sight } from '../../field';
import type { Guest } from '../../people';
import { DO } from './one-folk';
import { Inside } from './one-room';
import { MANNERS, OLD, OLDER, legation, lumps, onShow, quiz } from './one-rules-small';
import type { InsideOf } from './index';

const at = (p: readonly number[]) => new THREE.Vector3(p[0], p[1], p[2]), HP = Math.PI / 2, up = (s: string) => s[0]!.toUpperCase() + s.slice(1);

/** The Salvage Halls: six things under sheets, sold by the feel of them, and a bench where people like the player are put back in order. */
export class Salvage extends Inside {
  private set: SalvageSet; private seller: Guest; private mender: Guest; private list: ReturnType<typeof lumps>;
  constructor(c: Ctx, of: InsideOf) {
    super(c, of, 45); this.list = lumps(of.seed); const S = (this.set = salvage(this.deck)), F = this.folk, m = S.m; this.deck.seal(); this.lay();
    this.seller = F.guest(1, 'seller', 'Seller of lots', S.seller[0], S.seller[2], m * HP, () => this.sell(), { reach: 3.1 }); this.mender = F.guest(2, 'mender', 'Mender', S.mender[0], S.mender[2], -m * HP, () => this.mend(), { reach: 3.1, kin: 'unowned' });
    F.hand(10, -m * 8.3, -9.4, -m * HP, DO.sort, { title: 'sorter', line: 'Left shelf, things that work. Right shelf, things that might. The floor is for things I like.' }); F.hand(11, -m * 8.3, -1, -m * HP, DO.sort, { title: 'sorter' }); F.hand(12, m * 6.6, -6.4, -m * 1.9, DO.point, { staff: false }); F.hand(13, m * 7.2, 9.6, -m * 2, DO.mind, { staff: false, line: 'My ship was in here once. In several places.' }); for (const x of [-4.8, 4.1]) F.hand(14 + x, x, 13.45, Math.PI, DO.sit, { sit: true, staff: false }); F.hand(20, m * 12.6, 4.9, Math.PI, DO.sit, { sit: true, staff: false, line: 'It is only the elbow. I was told to wait. I am very good at waiting, it is the other thing I was built for.' });
    F.way(0, 5, 0, -11); F.way(-6, 10.8, 6, 10.8); F.way(m * 7, 8, m * 7, -11); F.way(m * 7, 3, m * 12.6, 3); F.stroll(7);
  }
  private lay() { this.set.show(this.list.map((_, i) => this.has(`lot${i}`))); }
  private sell() { const n = this.list.filter((_, i) => !this.has(`lot${i}`)).length; this.talk(this.seller, n ? `${up(['', 'one', 'two', 'three', 'four', 'five', 'six'][n]!)} left. You may lean on them, you may listen to them, you may smell them. You may not lift the sheet. I would not either. It is the best part.` : 'Sold out. I could put a sheet over a chair, if you like, for the feeling.', [{ label: 'Where does it all come from?', pick: () => this.talk(this.seller, 'Off ships. Out of the corners, mostly. People tidy up before a long voyage, and then they forget where. So everything here was put somewhere safe.') }]); }
  private lot(i: number) {
    const L = this.list[i]!, c = this.c; this.talk({ name: `Lot ${i + 1}`, note: 'Under a sheet' }, L.feel, [{ label: 'Buy it as it stands', note: `${L.price} credits`, off: c.deals.p.credits < L.price ? 'You cannot afford it' : undefined, pick: () => { this.shut(); c.deals.earn(-L.price); this.done(`lot${i}`); this.lay(); c.audio.lid(0.8, false); c.loot({ seed: this.of.seed, tier: 1 }, L.table, 70 + i, `Lot ${i + 1}`); } }], 'Leave it');
  }
  private mend() {
    const g = this.mender, c = this.c, K = c.armed.kit, lost = Math.ceil(FRAME.hull - K.hull), have = c.pack.count('scrapmetal'), cost = 30; const fix = () => { K.hull = FRAME.hull; c.audio.machine('beam', 0.8); c.audio.confirm(); c.say('Hull mended', 'As good as you were.'); this.talk(g, 'There. That dent was older than the rest. I left it. It is holding something up.', [], 'Thank you'); };
    this.talk(g, lost > 0 ? `Sit. Not there, that one bites. You are missing ${lost} parts in a hundred, and I would say I could hear it from the door, but in fact I saw you limp.` : 'There is nothing wrong with you that I can reach with a spanner. Come back when something falls off.', [{ label: 'Mend me with what I have', note: `3 scrap. You have ${have}`, off: lost <= 0 ? 'You are not damaged' : have < 3 ? 'You need 3 scrap' : undefined, pick: () => { c.pack.take('scrapmetal', 3); fix(); } }, { label: 'Mend me with what you have', note: `${cost} credits`, off: lost <= 0 ? 'You are not damaged' : c.deals.p.credits < cost ? 'You cannot afford it' : undefined, pick: () => { c.deals.earn(-cost); fix(); } },
      !this.has('oil') && { label: 'Do you ever charge nothing?', pick: () => { this.done('oil'); c.pack.add('patch', 1); this.talk(g, 'Once a customer. This is a patch, and it is yours. The first time I was broken, somebody did it for me, and then would not tell me what I owed. It has bothered me for sixty years.', [], 'Thank you'); } }]);
  }
  protected offers(): Act[] { return this.set.lots.flatMap((p, i): Act[] => (this.has(`lot${i}`) ? [] : [{ key: `lot${i}`, pos: at(p), reach: 1.6, label: `Lean on lot ${i + 1}`, do: () => this.lot(i) }])); }
}

/** The House of Protocol: three envoys, each of whom has to be met in the right way, and who then have something to say to each other that cannot be said aloud. */
export class Protocol extends Inside {
  private chief: Guest; private envoys: Guest[]; private L: ReturnType<typeof legation>; private note: { from: number; to: number; back: boolean } | null = null;
  constructor(c: Ctx, of: InsideOf) {
    super(c, of, 45); const L = (this.L = legation(of.seed, PEOPLE_IDS)), S = salon(this.deck, L.who.map((w, i) => { const P = PEOPLES[w]; return { cloth: P.cloth[hash32(of.seed, i) % P.cloth.length]!, wall: P.walls[hash32(of.seed, i, 1) % P.walls.length]!, light: P.light[0]! }; })), F = this.folk, m = S.m; this.deck.seal();
    this.chief = F.guest(1, 'chief', 'Chief of protocol', S.chief[0], S.chief[2], -m * 0.3, () => this.brief(), { reach: 2.7 }); this.envoys = S.envoys.map((e, i) => F.guest(2 + i, `envoy${i}`, `Envoy of the ${PEOPLES[L.who[i]!].name}`, e.at[0], e.at[2], e.a, () => this.greet(i), { y: e.at[1], reach: 3.2, kin: L.who[i]!, staff: false }));
    F.hand(10, m * 15.8, 4.4, -m * HP, DO.sit, { sit: true, title: 'translator', line: 'I translate silences. The words they can mostly do by themselves.' }); F.hand(11, -m * 8.4, 9.6, m * HP, DO.sit, { sit: true, title: 'door clerk' }); F.hand(12, m * 13.4, 2.65, 0, DO.sit, { sit: true, staff: false }); for (const [e, z] of [[-1, -4.5], [1, -1.5], [-1, 0]] as const) F.hand(20 + z + e, e * 1.6, z, -e * HP, DO.sit, { sit: true, staff: false, title: 'attaché', line: 'We have agreed on the shape of the table. Nobody expected to get this far today.' }); F.hand(30, m * 5.6, 11.6, -m * 2.4, DO.mind, { staff: false }); F.hand(31, m * 4.8, 10.8, m * 0.7, null, { staff: false });
    F.way(-5, 9, 5, 10.6); F.way(-m * 4.4, -9, -m * 4.4, -2.6); F.way(m * 5, 4, m * 5, -1); F.way(-4, 4.8, 4, 4.4); F.way(m * 7, 6.4, m * 12, 6.4); F.stroll(7);
  }
  private get met() { return this.envoys.filter((_, i) => this.has(`met${i}`)).length; }
  private get well() { return this.envoys.filter((_, i) => this.has(`well${i}`)).length; }
  private brief() {
    const g = this.chief, n = this.met; const rules = this.L.who.map((w) => ({ label: `How does one greet the ${PEOPLES[w].name}?`, pick: () => this.talk(g, MANNERS[w].rule, [{ label: 'And the others?', pick: () => this.brief() }], 'I will remember') }));
    if (n < 3) return this.talk(g, n ? `${n === 1 ? 'One' : 'Two'} of three. I am counting under my breath. It is most of the work.` : 'Three envoys, three carpets, and three ways of saying good day, any one of which is a grave insult on the other two. They like to be greeted by a visitor. If you will do it, and do it properly, the House pays 50 credits for each who is pleased. Ask me first. Everybody thinks they need not.', rules, 'I will go and say good day');
    if (!this.has('fee')) { this.done('fee'); const w = this.well, pay = w * 50, f = this.c.world.sys.civ.faction?.id; if (pay) { this.c.deals.earn(pay); this.c.audio.coin(); } if (f !== undefined && w) this.c.deals.regard(f, w); this.c.say(`${w} of 3 envoys pleased`, pay ? `Paid ${pay} credits` : 'No pay. They will get over it.', !w); return this.talk(g, w === 3 ? 'All three. I have done this for nineteen years, and on my first day I did it for one, and he was asleep. Go round again, if you have time: they may have something for you to carry.' : 'It could have been worse. It has been worse. There is a crater. Go round again, if you have time: they may have something for you to carry.', [], 'Thank you'); }
    this.talk(g, 'They are talking to each other. By way of you, I grant, but it is talking. Please do not stop.', rules);
  }
  private greet(i: number) {
    const g = this.envoys[i]!, w = this.L.who[i]!, M = MANNERS[w]; if (!this.has(`met${i}`)) return this.talk(g, '...', this.L.ways[i]!.map((q) => ({ label: MANNERS[q].act, pick: () => { this.done(`met${i}`); const ok = q === w; if (ok) { this.done(`well${i}`); this.c.audio.confirm(); } else this.c.audio.deny(); this.talk(g, ok ? M.right : M.wrong, [], 'Good day'); } })), 'Say nothing yet and step back');
    const N = this.note, c = this.c, n = this.times('note', 4); if (N) {
      if (N.to !== i) return this.talk(g, N.from === i ? `It is for the envoy of the ${PEOPLES[this.L.who[N.to]!].name}. It is not urgent. It is only extremely important.` : 'That is not for me. I can see whose seal it is from here, and I shall pretend that I cannot.');
      const from = this.L.who[N.from]!; if (!N.back) { this.note = { from: i, to: N.from, back: true }; c.audio.click(0.4); return this.talk(g, `From the ${PEOPLES[from].name}? Give me a moment. Hm. Hm. No. Yes. Take this back, and do not smile when you hand it over. They will read something into it.`, [], 'I will take it back'); }
      this.note = null; this.again('note', 4); const pay = [70, 55, 40, 30][Math.min(3, n)]!; c.deals.earn(pay); c.audio.coin(); c.say('The answer is delivered', `Paid ${pay} credits`); return this.talk(g, ['They agree? To all of it? Then I have asked for too little. Here, for your trouble.', 'It says: perhaps. Do you know how long we have waited for a perhaps? Here, for your trouble.', 'A drawing of a fish. Well. That is a start. Here, for your trouble.', 'They have corrected my spelling. In my own language. Correctly. Here, for your trouble.'][n % 4]!, [], 'Good day');
    }
    const to = (i + 1 + n % 2) % 3; this.talk(g, this.has(`well${i}`) ? 'The one with manners. Sit down, or do not. We were saying nothing to each other, at some length.' : 'We have met. It is behind us.', [n < 4 && this.has('fee') && { label: 'Is there anything I can carry for you?', note: 'A note, and the answer to it', pick: () => { this.shut(); this.note = { from: i, to, back: false }; c.say('A sealed note', `For the envoy of the ${PEOPLES[this.L.who[to]!].name}`); } }, { label: 'What are you all here to agree on?', pick: () => this.talk(g, 'A river, a moon, and who apologises first. The river and the moon are nearly done.') }]);
  }
  protected override stop() { this.note = null; }
  protected offers(): Act[] { return []; }
  override sights(): Sight[] { const N = this.note; if (!N || this.upset) return []; return [{ key: 'note', pos: this.envoys[N.to]!.post!.pos.clone().setY(2.7), label: this.envoys[N.to]!.note, sub: N.back ? 'The answer' : 'A sealed note', job: true, edge: true }]; }
}

/** The Museum of Worlds: worlds on stones, a card to each, a guide who asks questions, and somebody who pays properly for old things. */
export class Museum extends Inside {
  private set: MuseumSet; private guide: Guest; private buyer: Guest; private list: ReturnType<typeof onShow>; private read = new Set<number>(); private right = 0;
  constructor(c: Ctx, of: InsideOf) {
    super(c, of, 45); const S = (this.set = museum(this.deck, 6)), F = this.folk, m = S.m, R = S.R; this.list = onShow(of.seed, S.shows.length); this.deck.seal();
    this.guide = F.guest(1, 'guide', 'Guide', S.guide[0], S.guide[2], -m * 0.25, () => this.tour(), { reach: 2.7, kin: 'nuumi' }); this.buyer = F.guest(2, 'buyer', 'Keeper of old things', S.buyer[0], S.buyer[2], -m * HP, () => this.buy(), { reach: 3.2 });
    const q = (a: number, r: number, face: number) => [Math.cos(a) * r, Math.sin(a) * r, face] as const; for (const [i, a] of [-0.8, 2.34, -2.34].entries()) F.hand(10 + i, Math.cos(a) * 5.4, Math.sin(a) * 5.4, Math.atan2(Math.cos(a), Math.sin(a)), DO.sit, { sit: true, staff: false }); for (const [i, s] of S.shows.entries()) if (i % 2 === 0) { const b = Math.atan2(s.at[2], s.at[0]) + 0.17, [x, z, f] = q(b, R - 3.9, s.a); F.hand(20 + i, x, z, f, i % 4 ? DO.mind : DO.point, { staff: false }); } F.hand(30, m * (R + 7.1), 3, m * HP, DO.sort, { title: 'restorer', line: 'It has been glued before. By somebody who was crying, I think. It is a very wet sort of glue.' }); F.hand(31, 2.5, R + 2.2, -HP, DO.sit, { sit: true, staff: false });
    F.way(-4, 7.4, 4, 7.4); F.way(-3.8, -4, -3.8, 4); F.way(3.8, 4, 3.8, -4); F.way(-3, -7.4, 3, -7.4); F.way(0.6, R + 2, 0.6, 8); F.way(m * 7.6, 0, m * (R + 3.4), 0); F.stroll(8);
  }
  private card(i: number) { const s = this.list[i]!; this.read.add(i); this.c.audio.click(0.2); this.talk({ name: s.name, note: 'A card on the stone' }, s.card, [], 'Step back'); }
  private tour() {
    const g = this.guide, did = this.has('quiz'); this.talk(g, did ? 'You are the one who reads the cards. I have told the others about you. They did not believe me.' : 'Six worlds, and a card on every stone. Most people look at the worlds. I wrote the cards. If you can tell me three things that are on them, there is 40 credits for each from a fund for exactly that. Nobody has claimed it since spring.', [{ label: 'Ask me', note: did ? 'You have done this here' : this.read.size < this.list.length ? `You have read ${this.read.size} of ${this.list.length} cards` : '40 credits for each right answer', off: did ? 'The fund pays once' : undefined, pick: () => { this.right = 0; this.ask(0); } }, { label: 'Which is your favourite?', pick: () => this.talk(g, 'The large one, over your head. It is where we are. People walk straight under it to look at the others.') }]);
  }
  private ask(k: number) {
    const c = this.c, Q = quiz(this.of.seed, this.list)[k]; if (!Q) { this.done('quiz'); const pay = this.right * 40; if (pay) { c.deals.earn(pay); c.audio.coin(); } if (this.right === 3) c.pack.add('chart', 1); c.say(`${this.right} of 3 right`, pay ? `Paid ${pay} credits${this.right === 3 ? ', and a survey chart' : ''}` : 'No pay. The cards are still there.', !pay); return this.talk(this.guide, this.right === 3 ? 'All three. You read them. You read them to the end. Take a chart, please, I insist. I will be quite all right in a moment.' : 'Well. You looked, and that is something. The cards will be here tomorrow, and so will I.', [], 'Thank you'); }
    const s = this.list[Q.show]!; this.talk(this.guide, s.ask, Q.order.map((o) => ({ label: s.say[o]!, pick: () => { if (!o) { this.right++; c.audio.confirm(); } else c.audio.deny(); this.ask(k + 1); } })), 'I would like to read them first');
  }
  private buy() { const g = this.buyer, c = this.c, have = OLD.filter((id) => c.pack.count(id)); this.talk(g, have.length ? 'Put it on the cloth. Gently. I pay more than a shop does, because a shop does not know what it is, and I do not either, but I will not stop until I do.' : 'If you find something old out there, bring it here before you bring it to a shop. I pay better, and it gets a label. Everything ought to have a label.', have.map((id) => { const I = ITEM[id]!, pay = Math.round((I.worth * OLDER) / 5) * 5; return { label: `Give the museum one ${I.name.toLowerCase()}`, note: `${pay} credits. You have ${c.pack.count(id)}`, pick: () => { c.pack.take(id, 1); c.deals.earn(pay); c.audio.coin(); this.buy(); } }; })); }
  protected offers(): Act[] { return this.set.shows.map((s, i): Act => ({ key: `show${i}`, pos: at(s.at), reach: 1.7, label: `Read about ${this.list[i]!.name}`, do: () => this.card(i) })); }
}

import * as THREE from 'three';
import { Rng, hash32 } from '../../../core/rng';
import { SLATE, font } from '../../../render/inside-one-board';
import { arcade, type ArcadeSet } from '../../../render/inside-one-bazaar';
import { ITEM } from '../../../universe/items';
import type { Act, Ctx, Sight } from '../../field';
import type { Guest } from '../../people';
import { DO } from './one-folk';
import { Inside } from './one-room';
import { STEP, bid, catalogue, curios, freshSale, sell, type Curio, type Lot, type Rival, type Sale } from './one-rules';
import type { InsideOf } from './index';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const LOTS = 4, TABLE = 90;
/** The Grand Bazaar. A sale with other people in it who want things too, and a table where one of three objects is older than it looks and two are not. */
export class Arcade extends Inside {
  private set: ArcadeSet; private hammer: Guest; private dealer: Guest; private assessor: Guest; private grocer: Guest | null = null; private list: Lot[]; private sold = [false, false, false, false]; private seen = [false, false, false, false]; private rivals: Rival[];
  private sale: { lot: number; s: Sale; r: Rng; intro: number; pause: number } | null = null; private over = false; private spread: Curio[]; private real = 0;
  constructor(c: Ctx, of: InsideOf) {
    super(c, of); const F = this.folk, n = this.times('sale', 60); this.list = catalogue(hash32(of.seed, n, 0x5a1e), LOTS); const C = curios(hash32(of.seed, this.times('curiotry', 30), 0xc0)); this.spread = C.list; this.real = C.real;
    const S = (this.set = arcade(this.deck, this.list.map((l) => ({ shape: ITEM[l.items[0]!.id]!.kind, tint: [...ITEM[l.items[0]!.id]!.tint] as [number, number, number] })), [...ITEM.idol!.tint] as [number, number, number])), m = S.m, X = S.X; this.deck.seal(); S.block(null, this.sold);
    this.hammer = F.guest(1, 'hammer', 'Auctioneer', m * 3.3, S.z0 + 2.45, 0, () => this.rostrum(), { y: 0.5, reach: 4.4, kin: 'tessar' }); this.dealer = F.guest(2, 'curios', 'Dealer in curiosities', m * (X + 8.3), 12.4, -m * Math.PI / 2, () => this.shop(), { reach: 2.9 }); this.assessor = F.guest(3, 'assessor', 'Guild assessor', m * (X - 0.75), 15.4, -m * Math.PI / 2, () => this.assess(), { reach: 3.2, kin: 'nuumi' });
    S.shops.forEach((q, i) => { if (!this.grocer && !q.y && q.z > -14) this.grocer = F.guest(4, 'grocer', 'Outfitter', q.x, q.z, q.a, () => this.goods(), { reach: 3.2, staff: false }); else if (i % 4 !== 3) F.hand(100 + i, q.x, q.z, q.a, i % 3 ? DO.sort : DO.mind, { y: q.y, staff: false, title: 'stallholder' }); });
    this.rivals = Array.from({ length: 3 }, (_, i) => { const r = new Rng(hash32(of.seed, n, i, 0x71)), x = [-1.6, 3.6, -3.9][i]!, z = S.rows[[0, 0, 1][i]!]!; F.hand(40 + i, x, z, Math.PI, DO.sit, { sit: true, staff: false, line: 'I am only here to watch. I have said that at every sale for years, and I need a bigger house.' }); return { name: F.who(40 + i).name, keen: 1, quick: r.range(0.7, 1.9) }; });
    for (const [i, x, k] of [[0, 1.7, 1], [1, 2.7, 1], [2, -2.6, 2], [3, 1.6, 2], [4, 4.2, 2], [5, -1.9, 3], [6, 3.1, 3]] as const) if (hash32(of.seed, i, 9) % 4) F.hand(50 + i, x, S.rows[k]!, Math.PI, DO.sit, { sit: true, staff: false });
    F.hand(60, m * -4.4, S.z0 + 1.9, 0, DO.carry, { y: 0.5, title: 'porter' }); for (const [i, x, z] of [[1, -5.2, 12], [2, 5.2, 12], [3, -5.4, 1.2], [4, 5.4, 1.2]] as const) { const a = [0, 0.5, -0.5, 2.4, -2.4][i]!, s = Math.sin(a), k = Math.cos(a); F.hand(70 + i, x + s * 0.85, z - k * 0.85, -a, i % 2 ? DO.sort : DO.point, { staff: false, title: 'stallholder' }); }
    for (const e of [-1, 1]) F.hand(80 + e, e * 3.8, 6.4 + e * 0.6, -e * Math.PI / 2, DO.sit, { sit: true, staff: false }); F.hand(83, m * (X + 5), 9, Math.PI, DO.mind, { staff: false }); F.hand(84, 1.2, -4, Math.PI, DO.mind, { y: 4.3, staff: false }); F.hand(85, -m * (X - 3.95), -9, m * Math.PI / 2, null, { y: 4.3, staff: false });
    const gx = X - 4.6, up = X - 2.95; F.way(-3.4, 14.4, 3.4, 14.2); F.way(-gx + 1, 9, -gx + 1, -14); F.way(gx - 1, -14, gx - 1, 9); F.way(3.2, 2.4, 3.2, -10); F.way(-3.2, -10, -3.2, 2.4); F.way(-gx + 2, -6, gx - 2, -6.4); F.way(-6, -3.1, 6, -3.1, 4.3); F.way(-m * up, S.z0 + 2, -m * up, 3, 4.3); F.way(m * up, 8.6, m * up, S.z0 + 2, 4.3); F.way(m * 6.8, 12.8, m * (X + 3), 12.9); F.stroll(17);
  }

  // ---- The sale
  protected step(dt: number) {
    const A = this.sale, c = this.c; this.chalk(); if (this.lay > 0 && (this.lay -= dt) <= 0) this.set.take(null); if (!A) return; const L = this.list[A.lot]!, S = A.s;
    if (A.pause > 0) { A.pause -= dt; if (A.pause <= 0) this.lot(A.lot + 1); return; }
    if (A.intro > 0) { A.intro -= dt; if (A.intro <= 0) this.say(this.hammer, `Who will start me at ${S.price}?`); return; }
    const was = S.by, e = sell(S, dt, L.worth, this.rivals, A.r); if (e === null) return;
    if (e === 'call') { this.set.knock(); c.audio.rap('wood', 1, 0.6); this.say(this.hammer, S.by === -1 ? 'Nobody? It is a very patient object, but I am not.' : S.calls === 1 ? `${S.price}, once.` : `${S.price}, twice. Look at it. It is looking at you.`); }
    else if (e === 'sold') {
      this.set.knock(); c.audio.rap('wood', 1, 1); this.sold[A.lot] = true; A.pause = 3.4; this.set.block(null, this.sold);
      if (S.by === -2) { c.deals.earn(-S.price); for (const i of L.items) c.pack.add(i.id, i.n); c.audio.discover(); c.say(`Sold to you: ${L.name}`, `${S.price} credits. ${this.inside(L)}`); this.say(this.hammer, 'Sold, to the android with the steady hand.'); }
      else this.say(this.hammer, S.by === -1 ? 'It goes back in the cellar. It is used to that.' : `Sold. ${this.rivals[S.by]!.name}, it is yours, and I am sorry.`);
    } else { c.audio.blip(); this.say(this.rivals[e]!.name, was === -2 ? [`${S.price}. I am so sorry.`, `${S.price}, then.`, `${S.price}. My mother would want it.`][e % 3]! : `${S.price}.`); }
  }
  private lot(i: number) {
    const c = this.c; if (i >= LOTS) { this.sale = null; this.over = true; this.set.block(null, this.sold); this.again('sale', 60); this.say(this.hammer, 'That is the end of it. Thank you all. Take your things, and only your things.'); return; }
    const L = this.list[i]!, r = new Rng(hash32(this.of.seed, i, Math.floor(c.time))); this.rivals.forEach((q) => { q.keen = r.range(0.42, 0.9) * (r.chance(0.2) ? 1.25 : 1); }); this.sale = { lot: i, s: freshSale(L.guess, r), r, intro: 3.4, pause: 0 }; this.set.block(i, this.sold); this.say(this.hammer, `Lot ${i + 1}. ${L.name}. ${L.patter}`);
  }
  private inside(L: Lot) { return L.items.map((i) => `${ITEM[i.id]!.name} x${i.n}`).join(', '); }
  private chalk() {
    const A = this.sale, C = SLATE[this.of.style], L = A ? this.list[A.lot]! : null, who = !A || A.intro > 0 ? '' : A.s.by === -1 ? 'No bids yet' : A.s.by === -2 ? 'With you' : `With ${this.rivals[A.s.by]!.name}`;
    this.set.board.show(A ? `${A.lot}:${A.s.price}:${who}:${A.s.calls}:${A.s.over}` : `list${this.sold}${this.over}`, (g, W, H) => {
      g.fillStyle = C[0]; g.fillRect(0, 0, W, H); g.textBaseline = 'middle'; g.textAlign = 'left'; const fit = (s: string, x: number, y: number, px: number, max: number) => { let q = px; g.font = font(q); while (g.measureText(s).width > max && q > 10) g.font = font((q *= 0.92)); g.fillText(s, x, y); };
      if (!A || !L) { g.fillStyle = C[1]; fit(this.over ? 'Today’s sale is over' : 'Today’s sale', W * 0.05, H * 0.13, H * 0.11, W * 0.9); this.list.forEach((l, i) => { g.globalAlpha = this.sold[i] ? 0.35 : 1; g.fillStyle = C[2]; fit(`${i + 1}. ${l.name}`, W * 0.05, H * (0.32 + i * 0.17), H * 0.09, W * 0.6); g.fillStyle = C[1]; g.textAlign = 'right'; fit(this.sold[i] ? 'Sold' : `${l.lo} to ${l.hi}`, W * 0.95, H * (0.32 + i * 0.17), H * 0.08, W * 0.28); g.textAlign = 'left'; g.globalAlpha = 1; }); return; }
      g.fillStyle = C[1]; fit(`Lot ${A.lot + 1} of ${LOTS}`, W * 0.05, H * 0.13, H * 0.09, W * 0.4); g.textAlign = 'right'; fit(`Estimate ${L.lo} to ${L.hi}`, W * 0.95, H * 0.13, H * 0.08, W * 0.5); g.textAlign = 'left'; g.fillStyle = C[2]; fit(L.name, W * 0.05, H * 0.31, H * 0.13, W * 0.9); g.textAlign = 'center'; fit(`${A.s.price}`, W * 0.5, H * 0.59, H * 0.34, W * 0.8); g.fillStyle = A.s.by === -2 ? '#8fe08a' : C[1]; fit(A.s.over ? 'Sold' : A.s.calls ? `${who}. ${['', 'Going once', 'Going twice'][A.s.calls] ?? ''}` : who, W * 0.5, H * 0.86, H * 0.11, W * 0.9);
    });
  }
  private rostrum() {
    if (this.sale) return this.talk(this.hammer, 'Not while I am working. Sit down and put a hand up if you want something.');
    if (this.over) return this.talk(this.hammer, 'We are sold out. There is another sale as soon as somebody else dies or moves house, so do look in again.');
    this.talk(this.hammer, 'Four lots today. The estimates are mine, and I am often wrong, usually in public. You may look at the lots first. Most people do not, and that is how I pay the rent.', [{ label: 'Start the sale', note: 'Four lots, one after another. You pay only for what you win', pick: () => { this.shut(); this.lot(0); this.c.say('The sale has started', 'Press E to bid. Three calls and it is sold.'); } }, { label: 'How do I know what a lot is worth?', pick: () => this.talk(this.hammer, 'Go and look at it. They are on the table behind me. I will turn my back, as a courtesy.') }]);
  }

  // ---- The other businesses
  private shop() {
    const g = this.dealer, c = this.c, poor = c.deals.p.credits < TABLE; if (this.has('curio')) return this.talk(g, 'You have had the good one. I have been looking at the gap on the cloth all day. Do not tell me what it was worth.');
    this.talk(g, 'Three objects on the cloth. One is as old as I say it is. The other two were made last week by my nephew, who is gifted. Ninety credits, and you choose. I do not say which. I do not even hint. I have been told I do a thing with my eyebrow.', this.spread.map((q, i) => ({ label: `Buy the ${['one by the door', 'one in the middle', 'one by the wall'][i]!}`, note: q.seen ? q.short : 'You have not looked at it yet', off: poor ? `You need ${TABLE} credits` : undefined, pick: () => this.choose(i) })));
  }
  private choose(i: number) {
    const c = this.c, g = this.dealer; this.shut(); c.deals.earn(-TABLE); this.set.take(i);
    if (i === this.real) { this.done('curio'); const id = ['idol', 'mask', 'keystone', 'songbox'][this.of.seed % 4]!; c.pack.add(id, 1); c.audio.discover(); c.announce('It is the real one', `${ITEM[id]!.name}. Worth about ${ITEM[id]!.worth} credits`); this.say(g, 'Yes. Well. It was the eyebrow, was it not.'); }
    else { this.again('curiotry', 30); c.pack.add('scrapmetal', 2); c.audio.deny(); c.say('One of the nephew’s', 'You keep it as scrap x2. The dealer is laying out three more.', true); this.say(g, 'He will be so pleased. He signs them on the inside.'); const C = curios(hash32(this.of.seed, this.times('curiotry', 30), 0xc0)); this.spread = C.list; this.real = C.real; this.lay = 2.6; }
  }
  private assess() { this.talk(this.assessor, 'I assess for the guild. Buyers may ask me anything, and I may answer anything except: is it real.', [
    { label: 'How is an old thing told from a new one?', pick: () => this.talk(this.assessor, 'Three ways. Hands wear a thing where they hold it, and nowhere else. A forger rubs it all over, because it is Tuesday and he wants his lunch. Old marks were cut one at a time, so no two are the same depth. New ones are cast, and they all are. And old work is mended. Nobody mends what was made last week. A clever forger gets one of these right. I have never met one who got all three.') },
    { label: 'What are the lots worth?', pick: () => this.talk(this.assessor, 'Whatever is in them, less the cost of finding out. Read the list on the table behind the auctioneer. It is all written down. It is astonishing how many people prefer to be surprised.') }]); }
  private goods() { const g = this.grocer!, c = this.c; this.talk(g, 'Patches, charges, fuel. Nobody comes to a bazaar for these, and nobody gets far from one without.', (['patch', 'charge', 'fuelcan', 'blanket'] as const).map((id) => { const I = ITEM[id]!, cost = Math.round(I.worth * 1.35); return { label: I.name, note: `${cost} credits. You have ${c.pack.count(id)}`, off: c.deals.p.credits < cost ? 'You cannot afford it' : undefined, pick: () => { c.deals.earn(-cost); c.pack.add(id, 1); c.audio.coin(); this.goods(); } }; })); }
  private lay = 0;
  protected override stop() { this.sale = null; }

  protected offers(feet: THREE.Vector3): Act[] {
    const S = this.set, c = this.c, out: Act[] = [], A = this.sale;
    if (A && A.pause <= 0 && A.intro <= 0 && !A.s.over && feet.z < S.rows[3]! + 2.5) { const n = A.s.by === -1 ? A.s.price : A.s.price + STEP(A.s.price); return [{ key: 'bid', pos: feet.clone(), reach: 3, label: A.s.by === -2 ? 'The bid is with you' : `Bid ${n} credits`, off: A.s.by === -2 ? 'You would be bidding against yourself' : c.deals.p.credits < n ? `You have only ${c.deals.p.credits} credits` : undefined, do: () => { if (bid(A.s)) { c.audio.confirm(); this.say(this.hammer, `${A.s.price}, with the android.`); } } }]; }
    if (!A) S.lots.forEach((p, i) => { if (!this.sold[i]) out.push({ key: `lot${i}`, pos: V(p[0], 0.5, p[2] - 0.6), reach: 1.5, label: `Look at lot ${i + 1}`, do: () => { const L = this.list[i]!; this.seen[i] = true; c.audio.lid(0.4, true); c.read(`Lot ${i + 1}. ${L.name}`, `${this.inside(L)}. Over a counter it would fetch about ${L.worth} credits. The auctioneer’s estimate is ${L.lo} to ${L.hi}.`); } }); });
    if (!this.has('curio')) S.curios.forEach((p, i) => out.push({ key: `curio${i}`, pos: V(p[0] - S.m * 0.7, 0, p[2]), reach: 1.05, label: 'Look it over', do: () => { const q = this.spread[i]!; q.seen = true; c.audio.rap('wood', 0.5, 0.3); c.read(['The one by the door', 'The one in the middle', 'The one by the wall'][i]!, q.text); } }));
    return out;
  }
  override sights(feet: THREE.Vector3): Sight[] { if (this.upset) return []; const A = this.sale, S = this.set; if (A) return [{ key: 'block', pos: V(0, 2.9, S.z0 + 3.2), label: `Lot ${A.lot + 1}`, sub: A.s.by === -2 ? 'With you' : '', job: true, edge: true }]; return feet.z > 2 && !this.over ? [{ key: 'sale', pos: V(0, 5.9, S.z0 + 1), label: 'Auction' }] : []; }
}

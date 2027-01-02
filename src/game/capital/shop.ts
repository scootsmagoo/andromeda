import * as THREE from 'three';
import type { Rgb } from '../../core/math';
import { Rng, hash32 } from '../../core/rng';
import type { HullStyle } from '../../universe/civ';
import type { WardId } from '../../universe/capital';
import { GOODS, type Good, type Trade } from '../../universe/goods';
import { properName } from '../../universe/names';
import type { PeopleId } from '../../universe/peoples';
import type { Site } from '../../universe/sites';
import { thingMat } from '../../render/things';
import { ROOMS, goodGeo, shopRoom, type Bay, type Dress, type RoomLook, type Shop3 } from '../../render/capital/shoproom';
import type { TalkOption } from '../../ui/talk';
import type { HallDeck } from '../../render/inside-two-deck';
import type { Ctx } from '../field';
import { film, plant, type Live } from '../steads/layers/nightlife/club';
import { POSE, raise, type Host } from '../towns/inside/two-host';
import { dress, eat, isWorn, wear } from '../wares';
import { reignOf } from './reign';

/**
 * A SHOP IN TEN LINES. Anybody who builds on Venar Prime, or anywhere else, can have one.
 *
 *   import { enterShop, type ShopDef } from '../shop';
 *   const HATS: ShopDef = {
 *     id: 'strip.hats',                       // for ever: it is how the shop remembers the player
 *     name: 'Second Head', trades: ['hats'],  // sells everything in universe/goods.ts `at` these trades, as far as there is room
 *     ward: 'strip',                          // whose rules go: under his flags, forbidden goods are under the counter
 *     keeper: { name: 'Odile Brandt', manner: 'grand' },   // all of it may be left out
 *     look: { dress: 'den', tint: [0.4, 0.05, 0.15], size: 's' },
 *   };
 *   // in acts():  { key: 'hats', pos: door, reach: 3, label: 'Go into Second Head', do: () => void enterShop(c, HATS, { pos: door }) }
 *
 * Things of one's own: `stock: ['g_bowler', { id: 'own:key', name: 'Key to a lift', price: 40, shape: 'bigkey', tint, two, note, talk, does: { keep: true }, own: (c) => ... }]`.
 *   With `own` nothing goes in the pack: it is called when the thing is paid for, and may return what to say. Shapes are in render/capital/shopgoods.ts.
 *   A good of its own that should go in the pack belongs in universe/goods.ts, one line.
 * A counter in the open air, or in a room of one's own, without all this: `const t = new Till(c, def)`, then `t.hello()` when they come to the
 *   counter and `t.look(good)` for a thing that lies there; it does prices, haggling, memory and the wrapping up. `stockOf(def)` is what it has.
 * More in the room: `extra: (d, h, shop) => {...}` puts in whatever you like once the furniture is in (two-host.ts says what a Host can do).
 */
export type Manner = 'warm' | 'dry' | 'grand' | 'sly';
export interface OwnGood extends Omit<Good, 'at'> { at?: readonly Trade[]; /** Instead of putting it in the pack. */ own?(c: Ctx): string | void }
export interface ShopDef {
  id: string; name: string; trades: readonly Trade[]; /** What it has, by id or made up; left out, whatever its trades have. */ stock?: readonly (string | OwnGood)[]; ward?: WardId | null; seed?: number;
  keeper?: { name?: string; kin?: PeopleId | number; cloth?: Rgb; manner?: Manner; /** Instead of the usual words: when one comes in, and about how things are. */ hello?: string; views?: readonly string[] };
  look?: Partial<RoomLook>; /** Hours it is open, 0 to 24; may run past midnight. Left out, always. */ open?: readonly [number, number];
  /** Times the price, at the moment: a sale, a shortage. */ rate?(g: Good): number; /** Whether nobody minds the Ministry’s list here for the moment, whoever’s flags fly. */ lax?(): boolean; /** More to talk about at the counter. */ talk?(t: Till): TalkOption[]; /** Something has been bought. */ sold?(g: Good, paid: number): void;
  extra?(d: HallDeck, h: Live, s: Shop): void; /** Nobody buys here but the player. */ quiet?: true;
}
const cap = (s: string) => s[0]!.toUpperCase() + s.slice(1), /** As it stands in the middle of a sentence. A book keeps its title. */ low = (g: { name: string; id?: string }) => (/^(old_)?b_/.test(g.id ?? '') ? `“${g.name}”` : /^(Brass|Paper) /.test(g.name) ? g.name.toLowerCase() : g.name[0]!.toLowerCase() + g.name.slice(1));
const own = (o: OwnGood): Good & Pick<OwnGood, 'own'> => ({ at: [], ...o });
/** Everything it has, in the order it stands in the shop; what is not on the Ministry's list last. */
export function stockOf(d: ShopDef): (Good & Pick<OwnGood, 'own'>)[] {
  if (d.stock) return d.stock.map((s) => (typeof s === 'string' ? GOODS.find((g) => g.id === s)! : own(s))).filter(Boolean);
  const r = new Rng(hash32(seedOf(d), 0x57c)), l = GOODS.filter((g) => d.trades.some((t) => g.at.includes(t))).map((g) => ({ g, w: (g.at[0] === d.trades[0] ? 0 : 1) + r.next() })); return l.sort((a, b) => a.w - b.w).map((q) => q.g);
}
export const seedOf = (d: ShopDef) => d.seed ?? hash32([...d.id].reduce((n, q) => (n * 33 + q.charCodeAt(0)) | 0, 5381), 7) >>> 0;
export const isOpen = (o: readonly [number, number] | undefined, hour: number) => !o || (o[0] <= o[1] ? hour >= o[0] && hour < o[1] : hour >= o[0] || hour < o[1]);
export const clockWord = (h: number) => `${String(Math.floor(h) % 24).padStart(2, '0')}:${String(Math.round((h % 1) * 60) % 60).padStart(2, '0')}`;

// ---------------------------------------------------------------- what is remembered

/** How often, what last, when, how much altogether, barred until, taken without paying. */
type Memo = [visits: number, last: string, when: number, spent: number, barred: number, stolen: number];
interface ShopSave { k: Record<string, Memo>; /** Bought so far, and the trades one has been in. */ n: number }
const MOST = 90;
function memo(c: Pick<Ctx, 'bag'>, id: string): Memo {
  const b = c.bag<ShopSave>('shops', () => ({ k: {}, n: 0 })); if (typeof b.k !== 'object' || !b.k) b.k = {}; let m = b.k[id]; if (!Array.isArray(m) || m.length !== 6) m = [0, '', 0, 0, 0, 0]; for (const i of [0, 2, 3, 4, 5] as const) if (!Number.isFinite(m[i])) m[i] = 0; if (typeof m[1] !== 'string') m[1] = '';
  delete b.k[id]; b.k[id] = m; const l = Object.keys(b.k); if (l.length > MOST) delete b.k[l.find((q) => !b.k[q]![3]) ?? l[0]!]; return m;
}
export const boughtSoFar = (c: Pick<Ctx, 'bag'>) => c.bag<ShopSave>('shops', () => ({ k: {}, n: 0 })).n || 0;

// ---------------------------------------------------------------- what they say

interface Words { first: string[]; again: string[]; soon: string[]; stole: string[]; best: string[]; yes: string[]; less: string[]; no: string[]; cross: string[]; sold: string[]; poor: string[]; turn: string[]; under: string[]; none: string[] }
const SAY: Record<Manner, Words> = {
  warm: { first: ['Come in, come in. Pick things up, that is what they are for.', 'Hello, you. Everything here has a price on it, and the price is a suggestion.'], again: ['There you are! I told my sister you would be back.', 'Look who it is. I have moved nothing, so you would find it.'], soon: ['Forgotten something, or missed me?'], stole: ['Oh. You. I count the shelves now. I did not use to.'],
    best: ['For you? This. I thought of it when you came through the door.', 'I should not have a favourite. It is this one.'], yes: ['Go on, then. Do not tell the next one.', 'Done. My mother would be ashamed of me.'], less: ['I have a landlord, you know. Call it {p}.', 'Meet me at {p} and we stay friends.'], no: ['No, love. Then I would be paying you.'], cross: ['That is enough of that. The price is on the ticket.'], sold: ['Wrapped. Mind the corners.', 'There. I hope it is happy with you.'], poor: ['You are a little short. It will wait for you. I will tell it to.'], turn: ['Now where did I put the string'], under: ['Well. Since it is you. Under the counter, mind, and out by the side.'], none: ['Nothing here the Ministry has not seen, dear. Ask me again when I know you.'] },
  dry: { first: ['Good day. The goods are on the shelves. I am behind the counter. That is the system.', 'You may touch. You may also buy. Most only touch.'], again: ['You again. Good. The others talk.', 'Welcome back. Nothing has happened since.'], soon: ['That was quick.'], stole: ['I do stocktaking now. Because of you. I want you to know it is dull.'],
    best: ['That one. Do not ask me why, I have only the one reason and it is the margin.', 'This. It works. You would be surprised how rare that is.'], yes: ['Fine.', 'All right. I was bored.'], less: ['{p}. I have done the sum twice.', 'No. But {p}, yes.'], no: ['No.'], cross: ['We have now talked about it for longer than it took to make.'], sold: ['Sold. Receipt is in the bag. The bag is free. That is all that is.', 'There you are. Do not come back with it.'], poor: ['You have not got it. I can see from here.'], turn: ['String. String.'], under: ['Lower drawer. I never open it. Look, I am not opening it.'], none: ['Everything I have is on the shelves. I say that to everybody I do not know.'] },
  grand: { first: ['Welcome. You will find that we do not shout our prices. We merely print them.', 'Ah. A person of taste, or a person out of the rain. Both are welcome.'], again: ['But of course. We had hoped.', 'You return to us. They do, the discerning ones.'], soon: ['So soon! We are flattered.'], stole: ['We had thought better of you. We had also had eleven of those.'],
    best: ['Permit me. This chose you; I merely noticed.', 'One does not recommend this. One introduces it.'], yes: ['Between ourselves, then. And never again.', 'For the pleasure of your company: agreed.'], less: ['The house could see its way to {p}.', 'Shall we say {p}, and say no more?'], no: ['I shall pretend that I did not hear that.'], cross: ['We are a shop. Not a river bank. The price stands.'], sold: ['An excellent decision. We shall miss it.', 'Carried to the door, as is the custom. The custom ends at the door.'], poor: ['Another day, perhaps. We do not do other days by instalments.'], turn: ['One moment. The ribbon'], under: ['There is a second catalogue. It has no cover, no title and no existence.'], none: ['We carry only what is approved. We have known you a very short time.'] },
  sly: { first: ['Everything fell off something. Nothing fell far.', 'Looking? Looking is free until you put a finger on it.'], again: ['My best customer. I say it to all of them. Only, I mean it with you.', 'Back! How did it hold up? No, do not tell me.'], soon: ['You have been thinking about it. I can tell by the walk.'], stole: ['You pinched from me. From me! I was almost proud.'],
    best: ['This. I had two. The other went to somebody important, and now he is more important.', 'Take this one before I keep it.'], yes: ['You are robbing me. Take it, quick.', 'Done, and I hate you.'], less: ['{p}, and I am telling my children you did this.', 'You say that, I say {p}, and we both go home.'], no: ['Ha! No.'], cross: ['Stop. I invented that one.'], sold: ['Pleasure. You were never here. Come again.', 'Yours. No returns. I may not be here either.'], poor: ['Come back with the rest of it.'], turn: ['Just looking for my spectacles'], under: ['Shut the door. No, from this side.'], none: ['Under what counter? This counter? There is no under.'] },
};
const VIEWS_HIS = ['They send the list on the first of the month. Last month it had hats on it, by height. I measured mine at night.', 'A man from the Ministry came and looked at my window for an hour. Then he bought something. He asked me not to say what.', 'We hang the picture because of the wall. Without it you would see there is a wall.', 'Half of what people ask me for is forbidden. The other half is a way of asking.'];
const VIEWS_SHAKY = ['They used to come every week about the list. Now they come every month, and they wipe their feet.', 'Somebody turned his picture to the wall last night. I have not had time to turn it back. I am very busy.', 'I put one thing in the window that was not on the list. Nobody came. I did not sleep all the same.'];
const VIEWS_FREE = ['I have moved everything from under the counter to on top of it. My back is a different back.', 'You can ask for anything now. People come in and just ask, for the pleasure of it.', 'The list? I wrap fish in it. I do not even sell fish.'];
const VIEWS_STRAIGHT = ['The list is shorter now. It says what there is. There is not much on it.', 'We open on the hour. We close on the hour. I no longer look out of the window in between.'];
export const fill = (s: string, p: number) => s.replace('{p}', `${p.toLocaleString('en-US')} cr`);

// ---------------------------------------------------------------- the till

/** What the room round a till can do, if it has one. */
export interface Counter { hold(g: Good | null): void; wrap(g: Good): void; /** Whether whoever keeps it is looking. */ watched(): boolean; thief(): void; mirror(id: string | null): void; turn(to: THREE.Vector3 | null): void }
type Stocked = Good & Pick<OwnGood, 'own'>;
/** Somebody who sells things: what they have, what they say, what they remember, and what they will take for it. */
export class Till {
  readonly stock: Stocked[]; readonly seed: number; readonly name: string; readonly manner: Manner; private W: Words; private m: Memo; private was: Memo; private rng: Rng;
  /** What has been agreed on, and how much more talk of money there is in them. */ private deals = new Map<string, number>(); private nerve = 3; private margin: number; private said = 0; private greeted = false;
  constructor(readonly c: Ctx, readonly def: ShopDef, private at: Partial<Counter> = {}) {
    this.seed = seedOf(def); const r = new Rng(hash32(this.seed, 0x711)); this.name = def.keeper?.name ?? properName(r); this.manner = def.keeper?.manner ?? r.pick(['warm', 'dry', 'grand', 'sly'] as const); this.W = SAY[this.manner]; this.margin = { warm: 0.2, dry: 0.12, grand: 0.1, sly: 0.34 }[this.manner] * r.range(0.8, 1.25); this.stock = stockOf(def);
    this.m = memo(c, def.id); this.was = [...this.m]; this.rng = new Rng(hash32(this.seed, this.m[0]));
  }
  get visits() { return this.was[0]; } get spent() { return this.m[3]; } get barred() { return Math.max(0, this.m[4] - this.c.deals.p.clock); }
  /** Whether his list is the law here. */ get listed() { const w = this.def.ward, R = reignOf(this.c); return w === undefined || this.def.lax?.() ? false : R.flies(w); }
  /** Whether they would show one what is under the counter. */ get trusted() { const R = reignOf(this.c); return !this.listed || (R.side !== 'regime' && (R.side === 'rising' || this.m[3] >= 120 || this.was[0] >= 3)); }
  /** What stands on the shelves. */ get shown() { return this.listed ? this.stock.filter((g) => !g.off) : this.stock; }
  price(g: Good): number { const d = this.deals.get(g.id), sly = this.manner === 'sly' ? 1.2 : 1; return d ?? Math.max(1, Math.round(g.price * sly * (this.def.rate?.(g) ?? 1))); }
  private line(k: keyof Words, p = 0) { const l = this.W[k]; return fill(l[this.said++ % l.length]!, p); }
  private open(line: string, options: TalkOption[], title = this.def.name) { this.c.talk.open({ name: this.name, title, line, css: '#ffcf8a', options }); }
  private done(): TalkOption { return { label: 'Just looking', pick: () => this.close() }; }
  close() { this.c.talk.close(); this.at.hold?.(null); this.at.turn?.(null); }

  /** When one comes to the counter. */
  hello() {
    const [n, last, when, , , stolen] = this.was, g = this.stock.find((q) => q.id === last) ?? GOODS.find((q) => q.id === last), P = this.c.deals.p; let l: string; this.at.turn?.(this.c.feet); this.c.audio.blip();
    if (this.greeted) l = this.line('again'); else if (this.barred) l = this.line('stole'); else if (!n) l = this.def.keeper?.hello ?? this.line('first'); else if (stolen) l = this.line('stole');
    else if (g) { const w = 'wear' in g.does; l = `${this.line(P.clock - when < 400 ? 'soon' : 'again')} ${w && isWorn(this.c, g.id) ? `And you have the ${low(g)} on. It was waiting for you.` : 'eat' in g.does ? `How was the ${low(g)}?` : P.pack[g.id]! > 0 || 'item' in g.does || 'arm' in g.does || 'own' in g ? `I hope the ${low(g)} is behaving.` : `What became of the ${low(g)}? No, do not say.`}`; }
    else l = this.line('again'); if (!this.greeted) { this.greeted = true; this.m[0]++; this.m[2] = Math.round(P.clock); this.c.keep(); } this.counter(l);
  }
  /** What there is to say across the counter. */
  counter(line: string) {
    const off = this.stock.filter((g) => g.off), mine = this.buys(); this.open(line, [
      { label: 'What would you recommend?', pick: () => this.best() },
      { label: 'I need a present for somebody', pick: () => this.present() },
      ...(this.listed && off.length ? [{ label: 'Have you anything that is not on the shelves?', pick: () => this.under() }] : []),
      ...(mine.length ? [{ label: `Sell something back (${mine.length})`, pick: () => this.back() }] : []),
      ...(this.def.talk?.(this) ?? []),
      { label: 'How is business?', pick: () => { this.at.turn?.(this.c.feet); this.counter(this.view()); } }, this.done()]);
  }
  private view() { const w = this.def.ward, R = reignOf(this.c), own = this.def.keeper?.views, l = own && this.said % 2 === 0 ? own : w === undefined ? VIEWS_FREE.slice(1, 2) : R.end === 'straight' ? VIEWS_STRAIGHT : !this.listed ? VIEWS_FREE : w && R.grip(w) < 60 ? VIEWS_SHAKY : VIEWS_HIS; return l[(this.seed + this.said++) % l.length]!; }
  /** Something one has not got and can pay for, dearest first as a rule. */
  private best() {
    const P = this.c.deals.p, l = this.shown.filter((g) => !(P.pack[g.id]! > 0) && this.price(g) <= Math.max(P.credits, 40)), g = l.length ? this.rng.pick(l.sort((a, b) => b.price - a.price).slice(0, 5)) : this.rng.pick(this.shown); if (!g) return; this.offer(`${this.line('best')} ${g.talk}`, g);
  }
  private present() {
    const l = this.shown.filter((g) => !('item' in g.does) && !('arm' in g.does)), K = [['child', 'For a child'], ['old', 'For somebody old'], ['love', 'For somebody I like'], ['', 'For somebody I do not know well']] as const, pick = (w: string) => { const q = l.filter((g) => (w ? g.likes?.includes(w) : g.price < 60)), g = this.rng.pick(q.length ? q : l); if (g) this.offer(q.length || !w ? `Then this. ${g.talk}` : `I have nothing made for that. But people do come back and thank me for this. ${g.talk}`, g); };
    this.open('Who is it for? No names. Only what sort.', [...K.map(([w, label]) => ({ label, pick: () => pick(w) })), this.done()]);
  }
  private under() {
    if (!this.trusted) { this.counter(reignOf(this.c).side === 'regime' ? 'You work for him. So I can tell you exactly what I have that is not on the list: nothing. Would you like to write that down?' : this.line('none')); return; } const l = this.stock.filter((g) => g.off).slice(0, 7);
    this.open(this.line('under'), [...l.map((g) => ({ label: g.name, note: `${this.price(g)} cr. ${g.note}`, pick: () => this.look(g) })), this.done()]);
  }
  private offer(line: string, g: Stocked) { this.at.hold?.(g); this.card(g, line); }
  /** What they would take back: things from shops of their own trades, at what a pawnbroker gives. */
  private buys() { const P = this.c.deals.p.pack; return GOODS.filter((g) => P[g.id]! > 0 && !('item' in g.does) && !('arm' in g.does) && g.at.some((t) => this.def.trades.includes(t))).slice(0, 7); }
  private back() { const l = this.buys(), P = this.c.deals.p; if (!l.length) { this.counter('That is all of it, then.'); return; } this.open('Let me see it in the light.', [...l.map((g) => { const n = Math.max(1, Math.round(g.price * 0.3)); return { label: `${g.name}, ${n} cr`, pick: () => { if (isWorn(this.c, g.id)) wear(this.c, g.id); if (!(P.pack[g.id]! -= 1)) delete P.pack[g.id]; this.c.deals.earn(n); this.c.audio.coin(); this.back(); } }; }), this.done()]); }

  /** One thing, taken up. */
  look(g: Stocked) { this.c.audio.rap('wood', 0.5, 0.25); this.at.hold?.(g); this.card(g); }
  private card(g: Stocked, line = g.note) {
    const p = this.price(g), P = this.c.deals.p, t = 'wear' in g.does, seen = this.at.watched?.() ?? true, was = Math.round(g.price), cut = p < was; this.c.talk.open({ name: g.name, title: `${p.toLocaleString('en-US')} cr${cut ? `, was ${was.toLocaleString('en-US')} cr` : ''}`, line, css: '#ffcf8a', options: [
      { label: `Buy it for ${p.toLocaleString('en-US')} cr`, off: P.credits < p ? `You have ${P.credits.toLocaleString('en-US')} cr` : undefined, pick: () => this.buy(g) },
      { label: 'Ask about it', pick: () => { this.at.turn?.(this.c.feet); this.c.audio.blip(); this.card(g, `${this.name}: “${g.talk}”`); } },
      ...(t && this.at.mirror ? [{ label: 'Try it on', pick: () => this.try(g) }] : []),
      ...(this.deals.has(g.id) ? [] : [{ label: 'Offer less', pick: () => this.haggle(g) }]),
      ...(this.at.watched && !g.own ? [{ label: 'Put it in your pocket', note: seen ? `${this.name} is looking this way` : `${this.name} has turned round`, pick: () => this.pinch(g) }] : []),
      { label: 'Put it back', pick: () => { this.c.audio.rap('wood', 0.5, 0.2); this.close(); } }] });
  }
  private try(g: Stocked) { this.at.hold?.(null); this.at.mirror?.(g.id); dress(this.c, g.id); const off = () => { this.at.mirror?.(null); dress(this.c); }; this.c.talk.open({ name: g.name, title: 'In the glass', line: `${this.name}: “${['It knows you.', 'Turn round. Yes. No, the other way. Yes.', 'I have seen it worn worse, and by people who paid more.', 'Now you look like somebody in particular.'][(this.said++ + g.price) % 4]!}”`, css: '#ffcf8a', options: [
    { label: `Keep it on, ${this.price(g)} cr`, off: this.c.deals.p.credits < this.price(g) ? `You have ${this.c.deals.p.credits} cr` : undefined, pick: () => { off(); this.buy(g, true); } }, { label: 'Take it off', pick: () => { off(); this.at.hold?.(g); this.card(g); } }] }); }
  // ---- Money
  private haggle(g: Stocked) {
    if (this.nerve <= 0) { this.card(g, `${this.name}: “${this.line('cross')}”`); return; } const p = this.price(g), off = (k: number) => Math.max(1, Math.round(p * (1 - k))); this.at.turn?.(this.c.feet);
    this.open(`${cap(low(g))}. It says ${p.toLocaleString('en-US')} cr on the ticket. What do you say?`, [...[0.1, 0.25, 0.45].filter((k) => off(k) < p).map((k) => ({ label: `${off(k).toLocaleString('en-US')} cr`, pick: () => this.bid(g, off(k)) })), { label: 'Nothing. It is fair', pick: () => this.card(g) }]);
  }
  /** The least they would take today: a little less for somebody who has spent here. */
  floor(g: Good) { const m = Math.min(0.42, this.margin + Math.min(0.08, this.m[3] / 4000)) * (this.m[5] ? 0.3 : 1); return Math.max(1, Math.round(this.price(g) * (1 - m))); }
  private bid(g: Stocked, n: number) {
    const least = this.floor(g), p = this.price(g); this.nerve--;
    if (n >= least) { this.deals.set(g.id, n); this.c.audio.confirm(); this.card(g, `${this.name}: “${this.line('yes')}”`); return; }
    if (n < least * 0.72 || this.nerve <= 0) { this.c.audio.deny(); this.card(g, `${this.name}: “${this.line(this.nerve <= 0 ? 'cross' : 'no')}”`); return; }
    const mid = Math.min(p, Math.max(least, Math.round((p + n) / 2))); this.open(this.line('less', mid), [{ label: `${mid.toLocaleString('en-US')} cr, then`, pick: () => { this.deals.set(g.id, mid); this.c.audio.confirm(); this.card(g, `${this.name}: “${this.line('yes')}”`); } }, { label: 'Still too much', pick: () => this.haggle(g) }]);
  }
  /** Hands it over. Everything that is sold does what it says: into the pack, into the arms rack, on the head, or whatever it does itself. */
  hand(g: Stocked): string {
    const c = this.c, P = c.deals.p; if (g.own) return g.own(c) ?? ''; const d = g.does;
    if ('arm' in d) { c.armed.take(d.arm); return 'It is with your weapons. Press C to change weapon'; }
    if ('item' in d) { P.pack[d.item] = (P.pack[d.item] ?? 0) + d.n; return d.n > 1 ? `${d.n} of them, in your pack` : 'In your pack'; } P.pack[g.id] = (P.pack[g.id] ?? 0) + 1; return 'In your pack';
  }
  private buy(g: Stocked, on = false) {
    const c = this.c, p = this.price(g); if (c.deals.p.credits < p) { c.audio.deny(); this.card(g, `${this.name}: “${this.line('poor')}”`); return; }
    const where = this.hand(g); c.deals.earn(-p); c.audio.coin(); this.m[1] = g.id; this.m[2] = Math.round(c.deals.p.clock); this.m[3] += p; c.bag<ShopSave>('shops', () => ({ k: {}, n: 0 })).n++; this.deals.delete(g.id); this.nerve = Math.min(3, this.nerve + 1); c.keep(); this.at.hold?.(null); this.at.turn?.(c.feet); this.def.sold?.(g, p); if (where) c.say(`Bought: ${low(g)}`, where);
    const d = g.does, w = 'wear' in d; if (on) { if (!isWorn(c, g.id)) wear(c, g.id); } else this.at.wrap?.(g);
    this.open(this.line('sold'), [...(w && !on && !g.own ? [{ label: d.wear === 'paint' ? 'Have it put on now' : 'Put it on now', pick: () => { if (!isWorn(c, g.id)) wear(c, g.id); this.close(); } }] : []), ...('eat' in d && !g.own ? [{ label: 'Have it here', pick: () => { const P = c.deals.p.pack; if (P[g.id]! > 0) { if (!(P[g.id]! -= 1)) delete P[g.id]; c.say(g.name, eat(c, g.id) ?? ''); c.deals.earn(0); } this.close(); } }] : []), { label: 'Anything else?', pick: () => this.counter('Look round. It does not cost anything yet.') }, { label: 'Thank you. Goodbye', pick: () => this.close() }]);
  }
  /** Out with it under the coat. It is a question of which way they are looking. */
  private pinch(g: Stocked) {
    const c = this.c; if (this.at.watched?.()) { this.m[4] = Math.round(c.deals.p.clock) + 600; this.m[5]++; c.keep(); this.close(); c.audio.alarm(); c.shout(this.name, 'I saw that! Put it down and get out!'); this.at.thief?.(); return; }
    this.hand(g); this.m[5]++; c.keep(); c.audio.pocket(); this.close(); c.say(`${g.name}, not paid for`, 'They will notice at the next stocktaking');
  }
}

// ---------------------------------------------------------------- the room

const LOOKS: Partial<Record<Trade, [Dress, Rgb]>> = {
  hats: ['panel', [0.26, 0.06, 0.1]], tailor: ['panel', [0.06, 0.1, 0.2]], paint: ['white', [0.6, 0.16, 0.05]], books: ['panel', [0.07, 0.16, 0.1]], toys: ['white', [0.5, 0.06, 0.05]], music: ['panel', [0.3, 0.13, 0.05]], fireworks: ['den', [0.4, 0.06, 0.05]], maps: ['vault', [0.1, 0.2, 0.26]], bakery: ['white', [0.5, 0.28, 0.08]], cafe: ['panel', [0.1, 0.18, 0.14]], sweets: ['white', [0.55, 0.16, 0.28]], tools: ['vault', [0.4, 0.24, 0.05]],
  optics: ['white', [0.06, 0.28, 0.36]], pets: ['white', [0.12, 0.32, 0.16]], gifts: ['white', [0.4, 0.1, 0.3]], home: ['white', [0.3, 0.2, 0.1]], curios: ['den', [0.2, 0.08, 0.24]], arms: ['vault', [0.2, 0.06, 0.04]], chemist: ['panel', [0.05, 0.24, 0.24]], flowers: ['white', [0.1, 0.34, 0.12]], lamps: ['den', [0.34, 0.16, 0.04]], umbrellas: ['panel', [0.05, 0.2, 0.28]], jewels: ['panel', [0.14, 0.05, 0.24]], under: ['den', [0.06, 0.22, 0.16]],
};
export const lookOf = (d: ShopDef): RoomLook => { const r = new Rng(hash32(seedOf(d), 0x100c)), b = LOOKS[d.trades[0]!] ?? (['panel', [0.2, 0.1, 0.05]] as [Dress, Rgb]), n = d.stock?.length ?? stockOf(d).length, w = d.look?.dress ?? (r.chance(0.72) ? b[0] : r.pick(['panel', 'white', 'den', 'vault'] as const)); return { dress: w, tint: d.look?.tint ?? (b[1].map((v) => Math.min(0.8, v * r.range(0.8, 1.25))) as Rgb), light: d.look?.light ?? (w === 'white' ? [1, 0.9, 0.76] : w === 'den' ? [1, 0.58, 0.3] : [1, 0.76, 0.48]), size: d.look?.size ?? (n > ROOMS.m + 2 ? 'l' : n > ROOMS.s + 2 ? 'm' : 's') }; };
/** A shop as it stands, for `extra`. */
export interface Shop { till: Till; room: Shop3; def: ShopDef; /** Whoever keeps it, by this name among the room's people. */ keeper: string }
const CHAT = ['I came in for a button. That was before lunch.', 'I am not buying. I am visiting.', 'They let you touch everything. I have touched nearly everything.', 'If I hold it long enough it becomes mine. That is how it worked with the cat.', 'Do you work here? You stand as if you did.', 'I am looking for something for my brother. He has everything. He lives above this shop.', 'My wife said do not come home with another one. She did not say anything about two.', 'The prices are very fair. I read them out to people.', 'I only come in for the smell.'];
const CHAT_HIS = ['Do you know whether this is on the list? I never know whether this is on the list.', 'I buy one approved thing every month, so that there is a receipt.'];
const a_ = new THREE.Vector3(), q_ = new THREE.Quaternion();

/** Everything a shop is, for somebody who raises the room themselves. */
export function* furnish(c: Ctx, def: ShopDef, d: HallDeck, h: Live): Generator<void, void> {
  const r = new Rng(hash32(seedOf(def), 0x4001)); let S!: Shop3, held: Bay | null = null, loose: THREE.Mesh | null = null, turned = false, turn = r.range(7, 12), pop = 0, glass: string | null = null, spin = 0; const look = lookOf(def), eye = new THREE.Vector3(), to = new THREE.Vector3(), from = new THREE.Vector3();
  const counter: Counter = {
    hold(g) { if (held) { held.mesh.position.copy(held.home); held.mesh.scale.setScalar(held.scale); held.mesh.rotation.set(0, held.a, 0); held = null; } if (loose) { loose.removeFromParent(); loose = null; } if (!g) return; const b = S.bays.find((q) => q.good.id === g.id); spin = 0; if (b) { held = b; return; } const m = new THREE.Mesh(goodGeo(g), mat); m.position.set(0, S.counter.y, S.counter.z); d.group.add(m); loose = m; },
    wrap() { pop = 3.4; S.parcel.visible = true; c.audio.rap('soft', 0.8, 0.5); }, watched: () => !turned, thief() { const w = c.walker; if (w && c.feet) c.law.street('thing', w.pos); setTimeout(() => { if (c.room === (h as unknown)) c.leave(); }, 900); },
    mirror(id) { glass = id; h.busy = !!id; if (id) { plant(c, S.mirror.x, 0, S.mirror.z, S.mirror.x + 1, S.mirror.z - 1); c.walker!.third = true; } }, turn(p) { if (p) { turned = false; turn = 9; } },
  };
  const mat = thingMat(c.world, c.world.self).mat, till = new Till(c, def, counter), shown = till.shown.slice(0, ROOMS[look.size]), R = reignOf(c), his = def.ward === undefined ? 0 : R.end === 'straight' || till.listed ? 2 : 1;
  const plan = shopRoom(d, { look, goods: shown, trade: def.trades[0] ?? 'gifts', name: def.name, seed: seedOf(def), his, dayish: h.day, mat, price: (g) => till.price(g) }, (s) => { S = s; });
  h.folks = { max: 0, kin: [0, 3, 4, 1], lines: his === 2 ? [...CHAT, ...CHAT_HIS] : CHAT, cloth: [[0.16, 0.14, 0.12], [0.3, 0.26, 0.2], [0.1, 0.13, 0.2], [0.26, 0.08, 0.07]], trades: ['customer'] };
  yield* plan;
  // ---- Who is in here.
  const K = def.keeper, kp = S.keeper, k = h.person({ id: 'keeper', name: till.name, note: def.name, kin: K?.kin ?? r.pick([0, 0, 1, 4, 2]), at: kp, to: [0, 5], reach: 3.1, cloth: K?.cloth ?? look.tint.map((v) => v * 0.9 + 0.03), pose: (t, A, o, s) => (turned ? POSE.work : POSE.hold)(t, A, o, s), meet: () => till.hello() }), face = k.post!.face as THREE.Vector3;
  h.spot('till', [0, 1, S.counter.z + 0.5], `Talk to ${till.name}`, () => till.hello(), { reach: 1.9 });
  if (!def.quiet) { const most = look.size === 's' ? 1 : look.size === 'm' ? 2 : 4, free = [...S.bays].sort(() => r.next() - 0.5); for (let i = 0; i < most && free[i]; i++) if (r.chance(0.8)) { const b = free[i]!, s = Math.sin(b.a), q = Math.cos(b.a), e = (r.chance(0.5) ? 0.95 : -0.95); h.person({ id: `shopper${i}`, at: [b.stand[0] + q * e + s * 0.1, 0, b.stand[1] - s * e + q * 0.1], to: [b.home.x, b.home.z], pose: r.chance(0.5) ? POSE.hold : undefined, note: 'customer', reach: 1.3 }); } }
  for (const b of S.bays) h.spot(`g${b.good.id}`, [b.stand[0] * 0.4 + b.home.x * 0.6, 0.1, b.stand[1] * 0.4 + b.home.z * 0.6], () => `Look at ${low(b.good).replace(/^(?:an? |the )?(?=[^“])/, 'the ')}, ${till.price(b.good).toLocaleString('en-US')} cr`, () => till.look(b.good as Stocked), { reach: 1.5 });
  h.camera = (pos, quat, _dt) => { if (!glass || !c.walker) return null; const m = S.mirror, t = c.time * 0.5; film(c, pos, quat, from.set(m.x + 1.25 + Math.sin(t) * 0.35, 1.5, m.z - 1.25 + Math.cos(t) * 0.2), to.set(m.x, 1.12, m.z)); return 52; };
  h.each((dt) => {
    if (!c.talk.isOpen) { if (held || loose) counter.hold(null); if (glass) { counter.mirror(null); dress(c); } }
    // They look about, and now and then they have to look for the string.
    if ((turn -= dt) <= 0) { turned = !turned && !(c.talk.isOpen && !held); turn = turned ? r.range(3.2, 5.5) : r.range(8, 15); if (turned && c.feet && c.feet.distanceTo(k.post!.pos) < 7) c.shout(till.name, till_turn(till)); }
    if (turned) a_.set(0, 0, -1); else if (c.feet) a_.copy(c.feet).sub(k.post!.pos).setY(0).normalize(); else a_.set(0, 0, 1); face.lerp(a_, Math.min(1, dt * 5)); if (face.lengthSq() < 1e-4) face.set(0.1, 0, 0.1); face.normalize();
    if (pop > 0) { pop -= dt; const s = pop > 3 ? (3.4 - pop) / 0.4 : pop < 0.4 ? pop / 0.4 : 1; S.parcel.scale.setScalar(Math.max(0.01, s)); if (pop <= 0) S.parcel.visible = false; }
    // What is held turns before the eye, as far off as it is large.
    const m = held?.mesh ?? loose; if (m) { const big = held?.big ?? 0.4, far = Math.max(0.62, big * 1.55) + (c.walker?.third ? 0.5 : 0); spin += dt; d.toLocal(c.cam, eye); to.copy(c.look).applyQuaternion(q_.copy(d.quat).invert()); from.copy(eye).addScaledVector(to, far); from.y += -big * 0.42 + 0.06; m.position.lerp(from, 1 - Math.exp(-dt * 9)); m.rotation.set(0.12, (held?.a ?? 0) + spin * 0.9, 0); }
  });
  h.after(() => { if (glass) dress(c); if (c.talk.isOpen) c.talk.close(); });
  def.extra?.(d, h, { till, room: S, def, keeper: 'keeper' }); c.audio.chime(88, 0.7);
}
const till_turn = (t: Till) => `${SAY[t.manner].turn[0]!}…`;

/** What to say when it is shut, or null. */
export function shutWhy(c: Ctx, def: ShopDef, hour: number): string | null { const m = memo(c, def.id), left = m[4] - c.deals.p.clock; if (left > 0) return `You are not welcome here for another ${left > 90 ? `${Math.ceil(left / 60)} minutes` : `${Math.ceil(left)} seconds`}`; return isOpen(def.open, hour) ? null : `Shut until ${clockWord(def.open![0])}`; }
/** Goes into one. `pos` is the door, planet axes; left out, where the player stands. Resolves to the room, or null if the player was elsewhere by then. */
export function enterShop(c: Ctx, def: ShopDef, at: { pos?: THREE.Vector3; style?: HullStyle; town?: string } = {}): Host | null {
  const b = c.world.nearest, p = at.pos ?? c.near; if (!b || c.room) return null; const dir = p.clone().normalize(), seed = seedOf(def);
  const room = raise(c, { what: 'great', purpose: 'pleasure', name: def.name, town: at.town ?? '', style: at.style ?? c.city?.layout.style ?? 'clean', seed, scheme: { key: `shop${def.id}` } as never, block: null as never }, (d, h) => furnish(c, def, d, h));
  c.enter(room, { id: `shop${def.id}`, kind: 'outpost', seed, name: def.name, hint: '', radius: 20, dir, h: p.length() - b.def.radius - 90, turn: 0, tier: 1 } as unknown as Site); return room;
}

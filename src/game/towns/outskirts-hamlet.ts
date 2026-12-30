import type { Rgb } from '../../core/math';
import { Rng, hash32 } from '../../core/rng';
import type { PlanetBody } from '../../render/planet';
import { ITEM } from '../../universe/items';
import type { Lot } from '../../universe/outskirts';
import { PEOPLES, type PeopleId } from '../../universe/peoples';
import { roverOf } from '../../universe/rover';
import type { Ctx } from '../field';
import { V, type Soul } from '../places/open';
import { Swarm } from '../places/swarm';
import { howFar } from '../places/leads';
import { LotPlace, asSite, nameOf, type Host } from './outskirts-lot';

/** Troubles a hamlet can have. Each has only the one, and once it is seen to, everybody there knows whose doing that was. */
export type Trouble = 'pump' | 'beasts' | 'lost' | 'parcel';
/** What a hamlet needs, from its seed. A parcel wants somebody to take it to. */
export const troubleOf = (l: Lot, takers: boolean): Trouble => new Rng(l.seed ^ 0x7b1).weighted([['pump', 3], ['beasts', 3], ['lost', 3], ['parcel', takers ? 3 : 0]] as const);
/** Who a hamlet sends its parcel to: the nearest place with somebody at work in it. */
export const takerOf = (l: Lot, near: readonly Lot[]) => near.find((q) => q.id !== l.id && q.town && q.kind !== 'hamlet' && q.kind !== 'stop') ?? null;
const PARTS: readonly (readonly [string, number])[][] = [[['wiring', 2], ['circuit', 1]], [['scrapmetal', 4]], [['powercell', 1]], [['scrapmetal', 3], ['wiring', 1]]];

/** How each of them talks: good day, a word about themselves, thanks, and what they say to somebody they know. */
const VOICE: Record<PeopleId | 'plain', { home: readonly string[]; thanks: string; known: readonly string[]; idle: readonly string[] }> = {
  veshi: { home: ['We are three families and one canal. The canal is in charge.', 'There was no water here. We found that rude, so we brought some.'], thanks: 'The water will remember you. It is slow, but it gets round to everybody.', known: ['Dry feet to you, friend. Come under the eaves.', 'The heron saw you coming. We put the fish on.'], idle: ['The eel is new. The eel is always new.', 'Listen to that. Nothing dripping. It is awful.'] },
  korrum: { home: ['My grandmother cut that lintel. It is nearly level. We do not discuss it.', 'We settled here for the stone. The stone was already settled. It seemed a good sign.'], thanks: 'I will not say much. I will say it once, and it will hold.', known: ['Stand firm, friend. There is a place at the fire with your shape in it.', 'You. Good. Sit.'], idle: ['The fire is four generations old. Do not blow on it.', 'Light gravity here. I keep putting my cup down on nothing.'] },
  ithiri: { home: ['The ground is where things go when they have been dropped. We live a little above that.', 'Four roosts, one wind. We take it in turns.'], thanks: 'I will hang a ribbon for you. The wind will read it out.', known: ['Fair wind! We saw you two ridges off. You walk like nobody else.', 'Your ribbon is still up. It has only faded on the one side.'], idle: ['It will blow from the west by evening. The west and I have spoken.', 'Mind the ropes. They are the front path.'] },
  tessar: { home: ['Twelve wells we dug. The thirteenth had water. We named the hamlet after the other twelve, so they would not feel it.', 'The town is two hours off and charges double. Here we charge half as much again. It is a kindness.'], thanks: 'For you, from today, the second price. Nobody gets the second price.', known: ['Shade and water, friend. Do not look at the labels, they are for strangers.', 'Ah. Somebody hide the good melons. No, I joke. Bring out the good melons.'], idle: ['It is noon somewhere. It is usually here.', 'Three buckets. Four, for a friend.'] },
  nuumi: { home: ['You are early. The street gets up when the sun goes down.', 'We came for the long nights. They are not as long as we were told. We made curtains.'], thanks: 'We will be quiet about it. For us, that is a parade.', known: ['Soft night, friend. We left a cap glowing for you.', 'We heard your step at the bend. We said: that one.'], idle: ['Shh. The mushrooms are listening. They are very bad at it, so one must be patient.', 'So bright. How do you all stand it?'] },
  thessil: { home: ['The houses are eleven years old. In another forty they will have stairs.', 'We did not choose this place. We stopped, and then it was spring.'], thanks: 'A tree will be planted. It will be you, in a way. Do visit it.', known: ['Grow well, friend. You have hardly changed. I say that as praise.', 'Sit. There is no hurry. There never was one. That was somebody else’s idea.'], idle: ['I am having lunch. It is over there, coming through the clouds.', 'I shall answer that properly in the autumn.'] },
  kyth: { home: ['We are nineteen. This is a very small number and we would like it to stop.', 'Every door goes to the next house. We tried a wall once. We kept apologising to it.'], thanks: 'We have told everybody. All nineteen. They would like to touch your elbow.', known: ['All here? Now, yes.', 'You came back. We had kept your place in the count.'], idle: ['Mm. We hum when we are thinking. We are always thinking.', 'She thinks so too. So does he. So do I.'] },
  unowned: { home: ['Nobody assigned us here. We enjoy that sentence.', 'We voted on the doormat. It took nine days. It is an excellent doormat.'], thanks: 'You were not asked twice, and you were not told once. We have noted the difference.', known: ['Yours truly, friend. There is a charging point with no name on it. That is yours.', 'Ah, a colleague. Off the clock, I trust. We abolished the clock.'], idle: ['I used to sort bolts. Now I sort them because I want to.', 'We have a day off every week. We use it to discuss what to do with it.'] },
  plain: { home: ['Six houses and an opinion each. It is a quiet place, apart from that.', 'My father built the first house to get away from people. Then he was lonely, so he built the second.'], thanks: 'You will not pay for a drink here. We only have the one drink, but still.', known: ['Look who it is. Kettle!', 'We were just talking about you. All good, bar one thing, and he took it back.'], idle: ['Town is all very well, if you like queueing.', 'That is rain, that is. Or it is not. One of the two.'] },
};

/** A few houses, and the people who would not live anywhere else. */
export class Hamlet extends LotPlace {
  readonly trouble: Trouble; readonly taker: Lot | null; private swarm: Swarm | null = null; private elder: Soul | null = null; private keeper: Soul | null = null; private flow = 0; private t2 = 0; private friend = '';
  constructor(lot: Lot, body: PlanetBody, c: Ctx, host: Host, near: readonly Lot[]) { super(lot, body, c, host); this.taker = takerOf(lot, near); this.trouble = troubleOf(lot, !!this.taker); }
  protected override get note() { const P = this.lot.people && PEOPLES[this.lot.people]; return P ? `A ${P.of} hamlet` : 'A hamlet'; }
  private get voice() { return VOICE[this.lot.people ?? 'plain']; }
  private get hello() { return this.lot.people ? PEOPLES[this.lot.people].hello : 'Good day.'; }
  get solved() { return this.has('paid'); }
  protected override ready2() {
    const lot = this.lot, c = this.c, who = lot.people, r = new Rng(lot.seed ^ 0x44), house = (i: number) => this.spot('house', i);
    this.keeper = this.folk('keeper', 0, { who }); if (this.keeper) this.talkTo(this.keeper, 'shop', 'Talk to the shopkeeper', () => this.shop());
    const e = house(0); this.elder = e && !this.has('lonehouse0') ? this.folk('house', 0, { who, pos: V(e.x * 0.62, this.ground(e.x * 0.62, e.z * 0.62), e.z * 0.62), pose: this.has('paid') ? 'wave' : 'stand' }) : null; if (this.elder) this.talkTo(this.elder, 'elder', () => (this.solved ? `Talk to ${nameOf(this.lot.seed)}` : this.stage() === 'done' ? 'Tell them it is done' : 'Ask how things are here'), () => this.elderly());
    // The rest go about their day, between their own door and the middle.
    for (let i = 1; i < 4; i++) { const h = house(i + 1); if (!h) continue; const s = this.folk('house', i + 1, { who, pose: i === 2 ? 'work' : 'stand' }); if (!s) continue; const home = V(h.x, 0, h.z), mid = V(r.range(-7, 7) + h.x * 0.25, 0, r.range(-7, 7) + h.z * 0.25); const go = (to: 0 | 1) => { s.there = () => { this.waits.push({ s, t: r.range(6, 22), next: () => { s.goal = to ? home : mid; go(to ? 0 : 1); } }); }; }; go(0); this.waits.push({ s, t: r.range(2, 14), next: () => { s.goal = mid; go(1); } }); this.talkTo(s, `folk${i}`, 'Say good day', () => { c.audio.blip(); c.shout(nameOf(s.seed), r.pick(this.solved && r.chance(0.5) ? this.voice.known : this.voice.idle)); }); }
    for (const f of this.spots('fire')) this.fires.push({ x: f.x, y: f.y + 0.25, z: f.z, size: 1.1, smoke: 0.7, spit: 0.1 }); this.fires.push({ x: 0, y: this.ground(0, 0), z: 0, size: 0, smoke: 0 });
    const p = this.spot('pump'); if (p) { const parts = this.parts(), need = () => parts.filter(([id, n]) => c.pack.count(id) < n); this.deed({ key: 'pump', at: { ...p, y: p.y + 0.9 }, reach: 2.4, label: 'Mend the pump', hold: 2.6, when: () => this.trouble === 'pump' && !this.has('fixed'), off: () => (need().length ? `Needs ${parts.map(([id, n]) => `${n} ${ITEM[id]!.name.toLowerCase()}`).join(' and ')}. You have ${parts.map(([id]) => c.pack.count(id)).join(' and ')}` : null), fn: () => { for (const [id, n] of parts) c.pack.take(id, n); this.done('fixed'); this.done('asked'); this.flow = 1; c.audio.rap('metal', 1, 1); c.audio.splash(1); c.say('The pump is running', 'Go and tell whoever asked.'); } }); if (this.trouble !== 'pump' || this.has('fixed')) this.flow = 1; }
    if (this.trouble === 'beasts' && this.has('asked') && !this.has('fixed')) this.unleash();
  }
  private waits: { s: Soul; t: number; next(): void }[] = [];
  private parts() { return PARTS[hash32(this.lot.seed, 0x9a) % PARTS.length]!; }
  private talkTo(s: Soul, key: string, label: string | (() => string), fn: () => void) { const at = { get x() { return s.pos.x; }, get y() { return s.pos.y + 1; }, get z() { return s.pos.z; } }; this.deed({ key, at, reach: 2.7, label, when: () => s.hp > 0 && !this.angry, fn: () => { s.goal = null; fn(); } }); }
  private stage(): 'new' | 'asked' | 'done' | 'over' { return this.has('paid') ? 'over' : this.has('fixed') || (this.trouble === 'parcel' && this.has('asked') && !!this.taker && this.c.has(asSite(this.taker), `got:${this.lot.id}`)) ? 'done' : this.has('asked') ? 'asked' : 'new'; }
  private unleash() {
    if (this.swarm) return; const pen = this.spot('pen') ?? { x: 0, z: -44, y: 0, r: 0 }, c = this.c, n = 3 + this.lot.tier, S = this.S; this.swarm = new Swarm(c, { sort: 'mite', at: Array.from({ length: n }, (_, i) => { const a = (i / n) * 6.28, x = pen.x + Math.sin(a) * 6.4, z = pen.z + 1 + Math.cos(a) * 4; return V(x, this.ground(x, z), z); }), seat: this.seat, solids: S, ground: this.ground, seed: this.lot.seed, tint: [0.2, 0.09, 0.07], eye: [1, 0.5, 0.05], parent: this.group, mat: this.many(), fx: () => this.puffs, wary: 16, onClear: () => { this.done('fixed'); c.say('The mites are dead', 'Go and tell whoever asked.'); c.audio.confirm(); } });
    this.hits = this.swarm.quarry; this.bin.push(this.swarm);
  }
  private elderly(line?: string) {
    const c = this.c, L = this.lot, st = this.stage(), pay = 90 + 60 * L.tier, who = { name: nameOf(L.seed), title: `${L.name}`, at: this.elder!.pos }, r = new Rng(hash32(L.seed, Math.floor(this.t / 5))), v = this.voice; c.audio.blip();
    if (st === 'done') { this.done('paid'); c.deals.earn(pay); if (L.town) c.deals.regard(L.town.faction, 4); const gift = r.pick(['patch', 'chart', 'resin', 'charge']); c.pack.add(gift, 1); c.audio.discover(); this.elder!.pose = 'wave'; c.say(`${pay} credits, ${ITEM[gift]!.name} ×1`, `${L.name} will remember you. Their shop now sells to you for less.`); this.host.errands.changed(); this.say(who, v.thanks, []); return; }
    const ask: Record<Trouble, [string, string, string]> = {
      pump: ['The pump has stopped. We are down to what is in the bucket.', 'What does it need?', `${this.parts().map(([id, n]) => `${n} ${ITEM[id]!.name.toLowerCase()}`).join(' and ')}, and somebody who can hold a spanner the right way up. It is by the road, on your left as you came in.`],
      beasts: ['Something comes to the pen at night and takes a bite out of whatever is nearest. Last week it was the fence.', 'Where are they?', 'Behind the houses, round the pen. Mites, the big sort. They chew hull plate, so I would not stand about.'],
      lost: ['One of ours went out for scrap and has not come back. That was yesterday.', 'Which way did they go?', 'I will put it on your map. If they are sulking, tell them supper was kept.'],
      parcel: [`I have a parcel for ${this.taker?.name ?? 'the farm'} and knees that have retired.`, 'I will take it', `It is not heavy. Do not shake it. ${this.taker ? `They are ${howFar(L.dir.distanceTo(this.taker.dir) * this.body.def.radius)} from here.` : ''}`],
    }, [need, reply, more] = ask[this.trouble];
    const first = line ?? (st === 'over' ? r.pick(v.known) : st === 'asked' ? 'Any luck?' : this.hello), opts: { label: string; note?: string; pick(): void }[] = [];
    if (st === 'new') opts.push({ label: 'Is everything all right here?', pick: () => this.say(who, need, [{ label: reply, note: `Pays ${pay} credits`, pick: () => { this.done('asked'); if (this.trouble === 'beasts') this.unleash(); if (this.trouble === 'parcel' && this.taker) c.done(asSite(this.taker), `for:${L.id}`); this.host.errands.changed(); this.elderly(more); } }], 'I cannot help just now') });
    if (st === 'asked') opts.push({ label: 'Remind me what you need', pick: () => this.elderly(more) });
    opts.push({ label: 'What is this place?', pick: () => this.elderly(r.pick(v.home)) }); if (L.people) opts.push({ label: `Who are the ${PEOPLES[L.people].name}?`, pick: () => this.elderly(PEOPLES[L.people!].about) });
    this.say(who, first, opts);
  }
  private shop() {
    const L = this.lot, f = this.solved ? 0.7 : 1, r = new Rng(L.seed ^ 0x51), who = { name: nameOf(this.keeper!.seed), title: `Shop, ${L.name}`, at: this.keeper!.pos }, list = ([['patch', 70], ['charge', 85], ['fuelcan', 45], ['berry', 16], ['wiring', 26], ['circuit', 50], ['powercell', 76], ['scrapmetal', 15]] as const).filter(([id]) => id === 'patch' || id === 'fuelcan' || r.chance(0.6)).map(([id, n]) => [id, Math.round(n * f)] as const), c = this.c, idle = () => { const v = this.voice; this.say(who, `${this.hello} ${r.pick(this.solved ? v.known : v.idle)}`, [{ label: 'What do you sell?', pick: () => this.sell(who, list, this.solved ? 'Friends’ prices. Do not tell the road.' : 'All of it useful. Some of it more than once.', idle) }, { label: 'Something to drink', note: '4 credits', off: c.deals.p.credits < 4 ? 'You cannot afford it' : undefined, pick: () => { c.deals.earn(-4); c.armed.kit.hull = Math.min(100, c.armed.kit.hull + 40); c.audio.rap('china', 0.7, 0.6); c.say('It is warm and slightly sweet', 'You feel better.'); idle(); } }]); };
    c.audio.blip(); idle();
  }
  override tick(dt: number) {
    super.tick(dt); this.t2 += dt; for (const w of this.waits) w.t -= dt; const due = this.waits.filter((w) => w.t <= 0); if (due.length) { this.waits = this.waits.filter((w) => w.t > 0); for (const w of due) w.next(); }
    if (this.far < 220) this.swarm?.update(dt, this.c.feet && !this.c.room ? this.me : V(0, -500, 0));
    if (this.flow && this.far < 60 && this.t2 > 0.12) { this.t2 = 0; const p = this.spot('pump'); if (p) { const c = Math.cos(0.8), s = Math.sin(0.8), x = -9 + c * 1.4, z = 10 - s * 1.4; this.puffs?.burst(3, 1, x, this.ground(x, z) + 0.85, z, 0, -0.6, 0, 0.25, 0.8); } }
    if (this.has('paid') && !this.friend && this.c.feet && this.far < 26 && this.elder && this.elder.hp > 0) { this.friend = 'said'; this.c.shout(nameOf(this.lot.seed), new Rng(this.lot.seed ^ this.day).pick(this.voice.known)); }
  }
}

/** Somebody who went out for scrap and sat down on the way back. */
export class Stray extends LotPlace {
  constructor(lot: Lot, body: PlanetBody, c: Ctx, host: Host, private hamlet: Lot) { super(lot, body, c, host); }
  protected override ready2() {
    const c = this.c, s = this.add({ pos: V(1.2, this.ground(1.2, 0.8), 0.8), seed: hash32(this.lot.seed, 5), pose: 'sit', cast: this.body.def.atmosphere ? 1 : 5 }), r = new Rng(this.lot.seed), H = asSite(this.hamlet); this.lamps.push({ x: 0, y: this.ground(0, 0) + 0.7, z: 0, c: [1, 0.6, 0.25] as Rgb, p: 6, r: 10, far: true }); this.lights(); this.fires.push({ x: 0, y: this.ground(0, 0) + 0.1, z: 0, size: this.body.def.atmosphere ? 0.7 : 0, smoke: 0.4 });
    this.deed({ key: 'stray', at: { x: 1.2, y: s.pos.y + 0.8, z: 0.8 }, reach: 3, label: 'Ask if they are all right', when: () => !this.c.has(H, 'fixed'), fn: () => { c.audio.blip(); this.say({ name: nameOf(s.seed), title: `From ${this.hamlet.name}`, at: s.pos }, r.pick(['I am not lost. I know exactly where I am. I do not know where anything else is.', 'I found the scrap. Then I found out what scrap weighs.', 'I sat down for a minute. That was yesterday. It was a very good minute.']), [{ label: 'They are worried about you', note: 'Gives them a repair patch if you have one', pick: () => { const had = c.pack.take('patch', 1); c.done(H, 'fixed'); this.host.errands.changed(); s.pose = 'stand'; s.goal = V(26, 0, 30); s.there = () => { s.gone = true; }; c.audio.confirm(); c.say('They are on their way home', `Go back to ${this.hamlet.name} and tell them.`); c.shout(nameOf(s.seed), had ? 'That is kind. That is my knee sorted. Is there supper?' : 'Is there supper? You might have opened with supper.'); this.c.talk.close(); } }], 'Take your time'); } });
  }
}

/** A roof, two charging posts, a hut with bunks in it, and a light that can be seen from a long way off. */
export class WayStation extends LotPlace {
  private keeper: Soul | null = null;
  protected override get note() { return 'A way station'; }
  protected override ready2() {
    const c = this.c; this.keeper = this.folk('keeper', 0); this.fires.push({ x: 0, y: this.ground(0, 0), z: 0, size: 0, smoke: 0 });
    for (const [i, s] of this.spots('charge').entries()) this.deed({ key: `charge${i}`, at: { ...s, y: s.y + 0.9 }, reach: 2.6, label: 'Charge and repair', hold: 1.6, off: () => (this.whole2 ? 'You and the rover are both in good order' : c.deals.p.credits < 15 ? 'It costs 15 credits' : null), fn: () => { c.deals.earn(-15); roverOf(c.deals.p).hull = 1; c.armed.kit.hull = 100; if (c.walker) c.walker.fuel = 1; c.audio.machine('wake', 1, 1.2); this.puffs?.burst(0, 10, s.x, s.y + 1.2, s.z - 0.8, 0, 1.4, 1, 2); c.say('Charged and repaired', 'You and the rover are as good as new. 15 credits.'); } });
    const b = this.spot('rest'); if (b) this.deed({ key: 'rest', at: { ...b, y: b.y + 0.9 }, reach: 2.4, label: 'Rest on a bunk', fn: () => this.rest() });
    const k = this.spot('counter'); if (k && this.keeper) this.deed({ key: 'keep', at: { ...k, y: k.y + 1 }, reach: 2.8, label: 'Talk to the station keeper', when: () => this.keeper!.hp > 0 && !this.angry, fn: () => this.chat() });
  }
  private get whole2() { return this.c.armed.kit.hull >= 99.5 && roverOf(this.c.deals.p).hull > 0.995 && (this.c.walker?.fuel ?? 1) > 0.98; }
  /** Seconds until the sun next stands at a height over this roof, going up or coming down. */
  private until(want: number, rising: boolean): number {
    const b = this.body, up = V().copy(this.site.dir), ax = b.axis, now = up.applyQuaternion(b.quat), at = (t: number) => V().copy(now).applyAxisAngle(ax, (t / b.def.day) * Math.PI * 2).dot(b.sunDir), N = 96; let was = at(0), best = 0, most = rising ? -9 : 9;
    for (let i = 1; i <= N; i++) { const t = (i / N) * Math.abs(b.def.day), v = at(t * Math.sign(b.def.day || 1)); if (rising ? was < want && v >= want : was > want && v <= want) return t; if (rising ? v > most : v < most) { most = v; best = t; } was = v; }
    return best;
  }
  private rest() {
    const c = this.c, go = (secs: number, what: string) => { c.talk.close(); c.rest(secs); c.armed.kit.hull = 100; if (c.walker) c.walker.fuel = 1; c.audio.chime(57, 0.6, 2); c.say(what, 'You are rested and repaired.'); };
    this.say({ name: 'Bunk two', title: this.lot.name, at: null }, 'The blanket is thin and the kettle is on a timer. How long will you stay?', [{ label: 'Until morning', pick: () => go(this.until(0.12, true), 'It is morning') }, { label: 'Until evening', pick: () => go(this.until(0.02, false), 'It is evening') }, { label: 'Until the middle of the night', pick: () => go(this.until(-0.45, false), 'It is night') }], 'Not now');
  }
  private chat(line?: string) {
    const c = this.c, r = new Rng(hash32(this.lot.seed, this.day)), who = { name: nameOf(this.lot.seed), title: `Keeper, ${this.lot.name}`, at: this.keeper!.pos }, road = this.host.country.roads.find((q) => q.id === this.lot.road), near = this.host.near(this.lot, 5000).filter((q) => q.id !== this.lot.id && !c.has(asSite(q), 'seen')); c.audio.blip();
    this.say(who, line ?? r.pick(['Kettle is on. It is always on. I am afraid to turn it off.', 'Engine trouble, or just trouble?', 'Wipe your wheels. Feet. Whatever you came on.', 'You are the third today. The other two were the same person.']), [
      { label: 'Where does this road go?', pick: () => this.chat(road ? `${road.towns[1] ? `${road.name}, ${howFar(road.metres)} end to end. Follow the lamps. If you run out of lamps, you have run out of road.` : `Out from ${road.towns[0].name} for ${howFar(road.metres)}, and then it thinks better of it.`}` : 'Both ways. That is the trouble with it.') },
      { label: 'Who else is out here?', off: near.length ? undefined : 'You know everybody already', pick: () => { for (const q of near) c.done(asSite(q), 'seen'); c.audio.discover(); this.chat(`${near.length === 1 ? 'One place' : `${near.length} places`} you had not heard of, by the look on you. ${near[0]!.name} is the nearest. Say I sent you. It will not help, but say it.`); } },
      { label: 'What do you sell?', pick: () => this.sell(who, [['patch', 65], ['fuelcan', 42], ['charge', 82], ['berry', 15], ['chart', 200]], 'Road prices. The road is long.', () => this.chat()) },
    ]);
  }
}

import * as THREE from 'three';
import type { Rgb } from '../../core/math';
import { Rng, hash32 } from '../../core/rng';
import { BUILD_LAND, hamlet } from '../../render/outskirts-land';
import { trails } from '../../render/outskirts-road';
import { Yard } from '../../render/outskirts-yard';
import { jets, leap, strike } from '../../render/outskirts-moon';
import { BUILD_WILD } from '../../render/outskirts-wild';
import type { PlanetBody } from '../../render/planet';
import { patchLit } from '../../render/lit';
import { Kit, livery } from '../../render/stationkit';
import { FACTIONS } from '../../universe/civ';
import { ITEM } from '../../universe/items';
import type { Country, LandKind, Lot } from '../../universe/outskirts';
import { PEOPLES, kinCast, type PeopleId } from '../../universe/peoples';
import type { Site } from '../../universe/sites';
import type { Act, Ctx, Sight } from '../field';
import { OpenPlace, V, type Soul } from '../places/open';
import { FIRM, firm } from './outskirts-firm';

type V3 = THREE.Vector3;
export interface Spot { x: number; y: number; z: number; r: number }
/** Something to do at a lot, looked at afresh whenever somebody is near enough. */
export interface Deed { key: string; at: { x: number; y: number; z: number }; reach?: number; label: string | (() => string); hold?: number; when?(): boolean; off?(): string | null | undefined; fn(): void }
/** What the layer does for its lots, and they cannot do for themselves. */
export interface Host { country: Country; /** Everything that has been left to do somewhere else: see outskirts.ts. */ readonly errands: Errands; near(l: Lot, reach: number): Lot[]; /** What tracks are drawn with. */ readonly dirt: THREE.Material | null }
export interface Errands { /** What has been written against a place, by its id. */ words(id: string): readonly string[]; /** Something new to go to, or no longer. */ changed(): void }

/** Kinds of place where somebody has cut down whatever was in the way. */
const BUILD_MOON: Partial<Record<Lot['kind'], typeof leap>> = { leap, jets, strike };
const OPEN: ReadonlySet<string> = new Set(['farm', 'glass', 'solar', 'quarry', 'hulks', 'yard', 'vines', 'stop', 'driver', 'landing']);
/** Any lot is a `Site` as far as what remembers and names it is concerned. */
export const asSite = (l: Lot) => l as unknown as Site;
const Y = V(0, 1, 0);

/** One place beside a road or out on the plain: raised in slices from its kit, with things to do in it. */
export class LotPlace extends OpenPlace {
  readonly yard: Yard;
  readonly deeds: Deed[] = [];
  protected turning: { m: THREE.Mesh; axis: V3; speed: number; at: number; now: number; tag?: string; base: THREE.Quaternion }[] = [];
  protected k: Kit;
  readonly rng: Rng;
  up = false;
  constructor(readonly lot: Lot, body: PlanetBody, c: Ctx, readonly host: Host) {
    const f = lot.town ? FACTIONS[lot.town.faction] ?? null : null, L = livery(f), P = lot.people ? PEOPLES[lot.people] : null;
    super(asSite(lot), body, c, L, { paint: [L.main, L.alt, L.trim].map((q) => [q[0] * 0.8, q[1] * 0.8, q[2] * 0.8] as Rgb), trim: L.trim, light: (P?.light[0] ?? [1, 0.74, 0.45]) as Rgb, ...(P ? { cloth: P.cloth.slice(0, 3).map((q) => [q[0], q[1], q[2]] as Rgb) } : {}) });
    this.rng = new Rng(hash32(lot.seed, 0x107)); const d = body.def, S = body.terrain!.surface(lot.dir.x, lot.dir.y, lot.dir.z, lot.h, 0.97, { r: 0, g: 0, b: 0, rock: 0, snow: 0, green: 0, lava: 0, urban: 0 });
    this.yard = new Yard(this.S, this.ground, this.look, this.rng, this.lamps, this.sparks, { air: !!d.atmosphere, type: d.type, green: [S.r, S.g, S.b], night: false }); this.k = this.yard.k;
    const kind = lot.kind, steps = kind === 'hamlet' ? hamlet(this.yard, lot.people, lot.radius) : BUILD_LAND[kind]?.(this.yard, lot.people) ?? BUILD_MOON[kind]?.(this.yard, this.seat, body, lot.seed) ?? BUILD_WILD[kind as keyof typeof BUILD_WILD]?.(this.yard, this.seat, body) ?? [];
    for (const s of steps) this.later(() => { const it = s(); if (it) { const on = () => { if (!it.next().done) this.soon(on); }; on(); } });
    this.later(() => { this.drawAll(this.k, this.yard.props, true); this.light(); });
  }
  spots(name: string): Spot[] { return this.yard.spots[name] ?? []; }
  spot(name: string, i = 0): Spot | null { return this.spots(name)[i] ?? null; }
  /** Baked and handed over a slice at a time: lamplight on a hundred thousand corners is not a thing to do in one frame. */
  private light() {
    const k = this.k; this.later(() => { const near = this.lamps.map((l) => ({ ...l, q: l.r * l.r })); let i = 0; const some = () => { const to = Math.min(k.nv, i + 5000); k.bake((x, y, z, nx, ny, nz, o) => { let r = 0.012, g = 0.0108, b = 0.0102; for (const l of near) { const dx = l.x - x, dz = l.z - z, dy = l.y - y, d2 = dx * dx + dy * dy + dz * dz; if (d2 > l.q) continue; const d = Math.sqrt(d2) + 0.05, f = 1 - d / l.r, e = (Math.max(0, ((dx * nx + dy * ny + dz * nz) / d) * 0.85 + 0.15) * l.p * f * f) / (1 + d2 * 0.2); r += l.c[0] * e; g += l.c[1] * e; b += l.c[2] * e; } o[0] = r; o[1] = g; o[2] = b; }, i, to); i = to; if (i < k.nv) this.soon(some); }; some(); });
    if (FIRM.has(this.lot.kind)) this.later(() => { const g = firm(k, this.lot.radius, this.lot.kind === 'waves' ? [] : this.S.slabs), more = () => { const r = g.next(); if (r.done) this.bulk = r.value; else this.soon(more); }; more(); });
    this.later(() => { const g = k.build(), w = new Float32Array(k.nv * 4); for (let i = 3; i < w.length; i += 4) w[i] = 1; g.setAttribute('aTorn', new THREE.BufferAttribute(w, 4)); this.mesh(g); this.lights(); });
    this.later(() => { if (!this.yard.glass.nv) return; const m = patchLit(new THREE.MeshStandardMaterial({ color: 0x9fc4bd, roughness: 0.08, metalness: 0, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false }), this.body.lit, { key: 'pane' }); this.bin.push(m); this.mesh(this.yard.glass, undefined, m, false).renderOrder = 3; });
    this.later(() => { for (const s of this.yard.spins) { const m = this.mesh(this.whole(s.kit)); m.position.set(...s.at); const base = new THREE.Quaternion().setFromAxisAngle(Y, s.r); m.quaternion.copy(base); this.turning.push({ m, axis: s.axis === 'x' ? V(1, 0, 0) : s.axis === 'y' ? Y : V(0, 0, 1), speed: s.speed, now: s.speed, at: 0, tag: s.tag, base }); } });
    this.later(() => { if (OPEN.has(this.lot.kind)) this.yard.bare.push({ x: 0, z: 0, r: this.lot.radius * 0.86 }); this.clear(this.yard.bare); this.ready2(); this.up = true; this.tread(); });
  }
  /** The way in from the road, and between doors. */
  private tread() {
    const l = this.lot, m = this.host.dirt; if (!m) return; const ways: { way: [number, number][]; half: number }[] = [], ring = (r: number, half: number) => ways.push({ way: Array.from({ length: 19 }, (_, i): [number, number] => [Math.sin(i * 0.349) * r * (1 + 0.06 * Math.sin(i * 1.7)), Math.cos(i * 0.349) * r]), half });
    if (l.road) { const from = l.back - 3, to = l.kind === 'hamlet' ? 12 : Math.min(from - 4, l.radius * (l.kind === 'stop' ? 0.62 : 0.4)); ways.push({ way: [[0, from], [Math.sin(l.seed) * 1.5, (from + to) / 2], [0, to]], half: 1.7 }); }
    if (l.kind === 'hamlet') { ring(12, 1.6); for (const h of this.spots('house')) { const d = Math.hypot(h.x, h.z); if (d > 14) ways.push({ way: [[(h.x / d) * 12, (h.z / d) * 12], [h.x * 0.8 + Math.sin(d) * 1.2, h.z * 0.8], [h.x, h.z]], half: 0.75 }); } }
    if (!ways.length) return; const it = trails(this.seat, this.body, this.ground, ways), on = () => { const n = it.next(); if (!n.done) { this.soon(on); return; } const q = new THREE.Mesh(n.value, m); q.position.copy(this.seat.origin); q.receiveShadow = true; this.body.group.add(q); this.bin.push(n.value, { dispose: () => this.body.group.remove(q) }); }; this.later(on);
  }
  protected whole(k: Kit) { const g = k.build(), w = new Float32Array(k.nv * 4); for (let i = 3; i < w.length; i += 4) w[i] = 1; g.setAttribute('aTorn', new THREE.BufferAttribute(w, 4)); return g; }
  /** Everything stands: time to put people in it and give them something to do. */
  protected ready2() { /* The plain ones have nothing to add. */ }

  // ---- Small things nearly all of them do

  /** Whether something that comes back with time has been had lately, and having it. */
  protected get day() { return Math.floor(this.c.deals.p.clock / 900) % 89; }
  protected had(w: string) { return this.has(`${w}~${this.day}`); }
  protected have(w: string) { this.done(`${w}~${this.day}`); }
  deed(d: Deed) { this.deeds.push(d); return d; }
  /** Picking, digging, cutting: something for the pack, once a day from each spot. */
  protected gather(name: string, label: string, id: string, n: readonly [number, number], o: { hold?: number; done?: string; sound?: () => void } = {}) {
    this.spots(name).forEach((s, i) => { const w = `${name}${i}`; this.deed({ key: w, at: { ...s, y: s.y + 0.9 }, reach: 2.6, label, hold: o.hold ?? 0.9, when: () => !this.had(w), fn: () => { this.have(w); const m = n[0] + Math.floor(hash32(this.lot.seed, i, this.day) % (n[1] - n[0] + 1)); this.c.pack.add(id, m); this.c.say(`${ITEM[id]!.name} ×${m}`, o.done ?? 'More will be ready tomorrow.'); o.sound ? o.sound() : this.c.audio.rap('soft', 0.6, 0.6); } }); });
  }
  folk(name: string, i: number, o: Partial<Soul> & { who?: PeopleId | null } = {}): Soul | null {
    const s = this.spot(name, i); if (!s || this.has(`lone${name}${i}`)) return null;
    const seed = hash32(this.lot.seed, i, name.length, 0x50f), P = o.who ? PEOPLES[o.who] : null, bot = !this.body.def.atmosphere && !this.sheltered(s), r = new Rng(seed);
    const q = this.add({ pos: V(s.x, s.y, s.z), seed, face: V(Math.sin(s.r), 0, Math.cos(s.r)), cast: bot ? 5 : o.who ? kinCast(o.who) : r.int(0, 4), hp: 50, ...(P ? { cloth: r.pick(P.cloth) as Rgb, trim: r.pick(P.cloth) as Rgb } : {}), ...o });
    q.onHurt = () => { if (this.lot.town) { this.c.deals.regard(this.lot.town.faction, -8); this.c.law.report(q.hp <= 0 ? 'murder' : 'assault', this.seat.global(q.pos.x, q.pos.y, q.pos.z, V())); } this.angry = true; if (q.hp <= 0) { this.done(`lone${name}${i}`); this.c.say('They are dead', 'Nobody here will talk to you now.', true); } else this.c.shout('Somebody', 'What did I ever do to you?'); }; return q;
  }
  protected angry = false;
  /** Whether there is a roof with air under it over a spot. */
  protected sheltered(s: Spot) { return this.S.ceiling(s.x, s.y + 0.3, s.z) < s.y + 9 && (this.lot.kind === 'stop' || this.lot.kind === 'tubes' || this.lot.kind === 'glass'); }
  /** Prices on a shelf. */
  protected sell(who: Parameters<OpenPlace['say']>[0], list: readonly (readonly [string, number])[], line: string, back: () => void) {
    const c = this.c, D = c.deals; this.say(who, line, [...list.map(([id, cost]) => ({ label: ITEM[id]!.name, note: `${cost} credits. You have ${c.pack.count(id)}`, off: D.p.credits < cost ? 'You cannot afford it' : undefined, pick: () => { D.earn(-cost); c.pack.add(id, 1); c.audio.confirm(); this.sell(who, list, line, back); } })), { label: 'Something else', pick: back }], 'That is all');
  }
  tick(dt: number) {
    const c = this.c; for (const t of this.turning) { if (this.far > 1500) break; t.now += (t.speed - t.now) * Math.min(1, dt * 0.35); t.at = (t.at + t.now * dt) % 6.28318; t.m.quaternion.setFromAxisAngle(t.axis, t.at).premultiply(t.base); }
    if (this.far < this.lot.radius * 0.8 + 6 && c.feet) { c.found(this.site, this.note); }
    if (this.talking && c.talk.isOpen && c.feet && Math.hypot(this.me.x - this.talking.x, this.me.z - this.talking.z) > 6) { c.talk.close(); this.talking = null; }
  }
  protected get note(): string { return this.lot.hint; }
  acts(_feet: V3): Act[] {
    if (!this.up || this.far > this.lot.radius + 140) return []; const out: Act[] = [];
    for (const d of this.deeds) { const e = d.at, reach = (d.reach ?? 2.4) + 0.4; if (Math.abs(e.x - this.me.x) > reach || Math.abs(e.z - this.me.z) > reach || (d.when && !d.when())) continue; out.push(this.act(d.key, e.x, e.y, e.z, reach, typeof d.label === 'string' ? d.label : d.label(), d.fn, { hold: d.hold, off: d.off?.() ?? null })); }
    return out;
  }
  sights(_feet: V3): Sight[] { return []; }
}

// ---- Who works beside the road, and what they say

interface Hand { title: string; hello: readonly string[]; again: readonly string[]; ask: readonly (readonly [string, readonly string[]])[]; sells?: readonly (readonly [string, number])[]; buys?: string }
const HANDS: Record<LandKind, Hand> = {
  farm: { title: 'Farmer', hello: ['Mind the rows. They took me all spring and they know it.', 'You are standing on tomorrow’s soup.', 'If you are from the bank, I am out.'], again: ['Back already? The beans have not changed.', 'There you are. Hold this. No, never mind, I have put it down.'], ask: [['What do you grow?', ['Whatever the soil forgives. It holds grudges, does soil.', 'Food, mostly. I tried flowers once. Nobody ever finished a flower.']], ['How is the harvest?', ['Ask me when it is in. Ask me quietly.', 'Good. Do not tell the weather I said so.']]], sells: [['berry', 16], ['fibre', 7], ['resin', 38]], buys: 'fibre' },
  glass: { title: 'Grower', hello: ['Shut the door. The air in there cost more than the house.', 'Come in, it is warm. It is always warm. I have forgotten what a coat is for.'], again: ['The tomatoes asked after you. I talk to them. It would be rude not to.'], ask: [['Why pink lights?', ['The plants only eat the ends of the rainbow. They leave us the middle.']], ['Is it lonely?', ['There are nine thousand of us in there. I am the only one who can hold a watering can.']]], sells: [['berry', 15], ['resin', 36]], buys: 'frost' },
  wind: { title: 'Rigger', hello: ['Five of them. Four working. I do not want to talk about the other one.'], again: ['Listen. Five. That is a chord, that is.'], ask: [['Is it always this windy?', ['Only when I am up a ladder.']]] },
  solar: { title: 'Keeper', hello: ['I clean them. By the time I reach the last one, the first one is dirty. It is steady work.'], again: ['Row three again. It is always row three.'], ask: [['What does it power?', ['The street lamps in town. So the sun is, in a way, still up at midnight. I think about that.']]] },
  quarry: { title: 'Foreman', hello: ['Hat. You do not have a hat. You have a head like a hat. Fine.', 'Stand where I can see you and where the rocks cannot.'], again: ['Same rocks. Fewer of them.'], ask: [['May I fire the charge?', ['The plunger is over there. Nobody is ever too old for the plunger. Stand back when it goes.']], ['What is it all for?', ['Hulls. You take a hill, you make it into a ship, and the ship goes and looks at hills.']]], sells: [['bomb', 130], ['iron', 12], ['copper', 20]] },
  hulks: { title: 'Breaker', hello: ['Everything you see is for sale except the kettle.', 'She crossed the arm forty times, that one. Now she is mostly spoons.'], again: ['Cut what you like. The dead do not mind, and I get a tenth.'], ask: [['Do you ever feel bad about it?', ['Once. It was a hospital ship. I kept the bell.']], ['Can I cut some plate?', ['Inside, where the frames are bare. Take your time, and mind the edges.']]], sells: [['scrapmetal', 13], ['wiring', 23], ['circuit', 46]], buys: 'coil' },
  yard: { title: 'Checker', hello: ['If it is on the list, it is here. If it is here, it is not always on the list.'], again: ['Box forty-one still hums. Nobody has claimed box forty-one.'], ask: [['What is in them all?', ['Officially, machine parts. It is remarkable how many machine parts purr.']], ['Is there anything going spare?', ['The one with its doors open. Owner never came. Help yourself, it is only taking up floor.']]], buys: 'powercell' },
  vines: { title: 'Vintner', hello: ['You have come on a good day. They are all good days, if one starts early enough.'], again: ['I saved you a glass. Then I drank it, for its own good.'], ask: [['Is it any good?', ['It is honest. People say that about wine they would not serve to a friend.']], ['May I tread the grapes?', ['Up you get. An android has never trodden this vintage. We may charge extra for it.']]], sells: [['berry', 15], ['resin', 40]] },
  villa: { title: 'Owner', hello: ['How delightful, somebody on foot. Did something happen?', 'The view is included. The view is the entire price, really.'], again: ['Do use the pool. Nobody does. It stares at me.'], ask: [['What do you do?', ['I sold something once. I have been explaining it at dinners ever since.']], ['Do you know the country round here?', ['Heavens, no. I have a map, though. It came with the house. Do take a look at it.']]] },
  relay: { title: 'Operator', hello: ['Shh. No. Sorry. Habit.'], again: ['Forty light years of people saying good night to each other. I just carry it.'], ask: [['Do you listen in?', ['Never. The one about the goat ended well, though.']]] },
  wayside: { title: 'Pilgrim', hello: ['Sit, if you like. The road will still be there. That is the trouble with it.', 'I set out to find something. I have had such a nice walk that I have forgotten what.'], again: ['You have been further than me since we last met, and you got here first. There is a lesson in that, but I am sitting down.'], ask: [['Where are you going?', ['To the top of the stairs in town. Then down again, I expect. Nobody ever tells you about that part.']], ['What is the lamp for?', ['So the next one along knows somebody was here. Light it, if it is out. It does you good.']]] },
  scopes: { title: 'Astronomer', hello: ['Red light only, please. My eyes took an hour to get like this.', 'You have come from up there. Tell me, is it as far as it looks?'], again: ['It has moved since you were last here. Eleven seconds of arc. I nearly wept.'], ask: [['What are you looking for?', ['Something that is not where it was. It is surprising how rarely that happens.']], ['May I look?', ['The large one. Do not touch the focus. I mean it kindly.']]] },
};
const SOLD: Partial<Record<string, number>> = { fibre: 9, frost: 20, coil: 165, powercell: 80 };

/** What stands beside the road near a town, with somebody who works there. */
export class LandPlace extends LotPlace {
  private keeper: Soul | null = null; private fuse = -1;
  protected override get note() { return this.lot.town ? `Outside ${this.lot.town.name}` : this.lot.hint; }
  protected override ready2() {
    const c = this.c, k = this.lot.kind as LandKind, r = new Rng(this.lot.seed ^ 0x3e), A = c.audio; this.keeper = this.folk('talk', 0, { pose: k === 'wayside' ? 'sit' : 'stand' });
    const owed = () => this.host.errands.words(this.lot.id).find((w) => w.startsWith('for:') && !this.has(`got:${w.slice(4)}`));
    if (this.keeper) { const p = this.keeper.pos; this.deed({ key: 'talk', at: { x: p.x, y: p.y + 1, z: p.z }, reach: 2.8, label: `Talk to the ${HANDS[k].title.toLowerCase()}`, when: () => !!this.keeper && this.keeper.hp > 0 && !this.angry && !owed(), fn: () => this.chat() }); }
    if (k === 'farm') { this.gather('pick', 'Pick lamp berries', 'berry', [2, 4]); this.gather('fruit', 'Shake the tree', 'berry', [1, 3], { done: 'A few came down. One hit you.' }); }
    if (k === 'glass') this.gather('pick', 'Pick what is ripe', r.chance(0.6) ? 'berry' : 'fibre', [2, 5]);
    if (k === 'quarry') this.blasting();
    if (k === 'hulks') { this.gather('cut', 'Cut away a plate', r.pick(['scrapmetal', 'wiring', 'scrapmetal']), [2, 4], { hold: 2.4, done: 'There is always more of a ship than one thinks.', sound: () => { A.crack(1, false, 0.6); A.rap('metal', 1, 1); } }); this.chest('box', 'Open the captain’s locker', 'locker'); }
    if (k === 'yard') this.chest('box', 'Open the unclaimed crate', 'crate');
    const once = (w: string, spot: string, label: string, hold: number, fn: () => void) => { const s = this.spot(spot); if (s) this.deed({ key: w, at: { ...s, y: s.y + 1 }, reach: 2.6, label, hold, when: () => !this.has(w), fn: () => { this.done(w); fn(); } }); }, thanks = (n: number, title: string, line: string) => { c.deals.earn(n); if (this.lot.town) c.deals.regard(this.lot.town.faction, 2); c.say(title, `${line} You got ${n} credits.`); A.confirm(); };
    if (k === 'wind') { if (this.has('free')) this.release(true); once('free', 'brake', 'Free the seized brake', 3.2, () => { A.grind(1, 1.6); this.release(); thanks(90, 'The turbine is turning', `That is five out of five.`); }); }
    if (k === 'solar') once('turn', 'desk', 'Point the rows back at the sun', 2.2, () => { A.machine('wind', 0.7, 2); thanks(60, 'The panels are aligned', 'The town’s lamps will be brighter tonight.'); });
    if (k === 'relay') once('heard', 'listen', 'Listen to the relay', 2, () => { let n = 0; for (const s of c.around(9000)) if (!c.has(s, 'seen')) { c.done(s, 'seen'); n++; } A.discover(); c.say(n ? `${n === 1 ? 'One place' : `${n} places`} marked` : 'Nothing new on the air', n ? 'Everybody within nine kilometres has mentioned something.' : 'You have already found everything within nine kilometres.'); });
    if (k === 'scopes') { const s = this.spot('eye'); if (s) this.deed({ key: 'eye', at: { ...s, y: s.y + 1.2 }, reach: 2.4, label: 'Look through the telescope', fn: () => this.peer() }); }
    if (k === 'villa') { const s = this.spot('pool'); if (s) this.deed({ key: 'pool', at: { ...s, y: s.y + 0.4 }, reach: 3, label: 'Dangle your feet in the pool', hold: 1.4, fn: () => { c.armed.kit.hull = 100; A.splash(0.4); c.say('You feel repaired', 'Warm water in the ankle joints. It should not help. It helps.'); } }); }
    if (k === 'wayside') this.lampwork();
    if (k === 'vines') { const s = this.spot('tread'); if (s) this.deed({ key: 'tread', at: { ...s, y: s.y + 0.5 }, reach: 1.7, label: 'Tread the grapes', hold: 3.5, when: () => !this.had('tread'), fn: () => { this.have('tread'); const n = 25 + (hash32(this.lot.seed, this.day) % 20); c.deals.earn(n); A.splash(0.6); this.puffs?.burst(3, 24, s.x, s.y + 0.2, s.z, 0, 2.4, 0, 3); c.say(`${11 + (this.day % 7)} litres`, `They paid you ${n} credits and asked what your feet are made of.`); } }); }
    // Doors elsewhere may be waiting for something somebody handed the player.
    if (this.keeper) { const p = this.keeper.pos; this.deed({ key: 'parcel', at: { x: p.x, y: p.y + 1.2, z: p.z }, reach: 3.2, label: 'Hand over the parcel', when: () => !!owed(), fn: () => { const w = owed(); if (!w) return; this.done(`got:${w.slice(4)}`); this.host.errands.changed(); A.confirm(); c.say('Parcel delivered', 'Go back to the hamlet and tell them.'); c.shout(HANDS[k].title, r.pick(['For me? Nobody ever. It ticks. No, that is you.', 'At last. I had started without it.', 'They remembered. They said they would, and they did.'])); } }); }
    this.fires.push({ x: 0, y: this.ground(0, 0), z: 0, size: 0, smoke: 0 });
    for (const f of this.spots('fire')) this.fires.push({ x: f.x, y: f.y + 0.25, z: f.z, size: 0.9, smoke: 0.5 });
  }
  private chest(name: string, label: string, table: 'locker' | 'crate') { const s = this.spot(name); if (s) this.deed({ key: name, at: { ...s, y: s.y + 0.8 }, reach: 2.4, label, hold: 1.2, when: () => !this.has('box'), fn: () => { this.done('box'); this.c.audio.close(0.5); this.c.loot(this.lot, table, 1, table === 'crate' ? 'Unclaimed crate' : 'Captain’s locker'); } }); }
  private release(now = false) { for (const t of this.turning) if (t.tag === 'stuck') { t.speed = 1.1; if (now) t.now = 1.1; } }
  private chat(line?: string) {
    const c = this.c, k = this.lot.kind as LandKind, H = HANDS[k], r = new Rng(hash32(this.lot.seed, this.day, 0x77)), p = this.keeper!.pos, name = this.has('met') ? H.again : H.hello, who = { name: nameOf(this.lot.seed), title: `${H.title}, ${this.lot.name}`, at: p }; const first = line ?? r.pick(name); this.done('met'); c.audio.blip();
    const near = c.around(6000).find((s) => !c.has(s, 'seen') && s.h > 0), want = H.buys, n = want ? c.pack.count(want) : 0, pay = want ? SOLD[want]! : 0;
    this.say(who, first, [...H.ask.map(([label, a]) => ({ label, pick: () => { if (k === 'villa' && label.startsWith('Do you know')) { let m = 0; for (const s of c.around(5000)) if (!c.has(s, 'seen')) { c.done(s, 'seen'); m++; } if (m) c.say(`${m === 1 ? 'One place' : `${m} places`} marked`, 'From the owner’s map.'); } this.chat(r.pick(a)); } })),
      ...(want ? [{ label: `Sell ${ITEM[want]!.name.toLowerCase()}`, note: `${pay} credits each. You have ${n}`, off: n ? undefined : 'You have none', pick: () => { c.pack.take(want, 1); c.deals.earn(pay); c.audio.confirm(); this.chat('Done. A pleasure. Well, a transaction.'); } }] : []),
      ...(H.sells ? [{ label: 'What do you sell?', pick: () => this.sell(who, H.sells!, 'Fair prices. Ask anybody. Not him.', () => this.chat()) }] : []),
      ...(near && !this.has('tip') ? [{ label: 'Anything worth seeing near here?', pick: () => { c.done(near, 'seen'); this.done('tip'); c.audio.discover(); this.chat(`There is ${near.name}. People come back from there with a look on their face. I have marked it for you.`); } }] : [])]);
  }
  private peer() {
    const c = this.c, S = c.world.sys, me = this.body, r = new Rng(hash32(this.lot.seed, this.day)), P = S.planets.filter((p) => p.id !== me.def.id), p = P.length ? r.pick(P) : null, first = !this.has('looked'); c.audio.blip();
    c.read('Through the telescope', p ? `${p.name}. ${p.tagline}\n\n${p.cities.length ? `On its night side, if you wait, there is a small patch of light that is ${p.cities[0]!.name}. Somebody there is probably looking back.` : p.ring ? 'The ring is so thin that the stars show through it. You look for some time.' : p.atmosphere ? 'There is a haze along the edge, as thin as a fingernail. That is all the air it has.' : 'Craters, with the light coming in low across them. Nothing has happened there for a very long time.'}` : 'Stars, and then behind them more stars, and between those, when you hold very still, more.');
    if (first) { this.done('looked'); c.pack.add('chart', 1); c.say('Survey chart ×1', 'The astronomer had a spare.'); }
  }
  private lampwork() {
    const s = this.spot('lamp'), c = this.c; if (!s) return; const light = () => { this.fires.push({ x: s.x, y: s.y - 0.15, z: s.z, size: 0.42, smoke: 0.06 }); this.lamps.push({ x: s.x, y: s.y + 0.5, z: s.z, c: [1, 0.62, 0.28], p: 9, r: 12, far: true }); this.sparks.push({ x: s.x, y: s.y + 0.15, z: s.z, s: 1.6, c: [1.8, 0.95, 0.35], k: 0 }); this.lights(); };
    if (this.has('lit')) light(); this.deed({ key: 'lamp', at: s, reach: 2.6, label: 'Light the lamp', hold: 1.5, when: () => !this.has('lit'), fn: () => { this.done('lit'); light(); c.audio.chime(64, 1, 2); c.audio.chime(71, 0.7, 2); c.armed.kit.hull = 100; const F = c.deals.p.field.sites, lit = Object.entries(F).filter(([k, w]) => k.startsWith(`${c.star}/${this.body.def.id}/o`) && w.includes('lit')).length; c.say('The lamp is lit', lit > 1 ? `That is ${lit} on this road. You feel mended.` : 'You feel mended. The next one along will see it.'); if (lit % 3 === 0) { c.pack.add('idol', 1); c.say('Small idol ×1', 'Somebody left it under the third lamp for whoever got this far.'); } } });
    const q = this.spot('cairn'); if (q) this.deed({ key: 'cairn', at: { ...q, y: q.y + 0.6 }, reach: 2.6, label: 'Put a stone on the cairn', when: () => !this.has('stone'), fn: () => { this.done('stone'); c.audio.rap('stone', 1, 0.8); c.say('One stone added', 'It will outlast both of us, said the person who put down the first.'); } });
  }
  private blasting() {
    const s = this.spot('plunger'), f = this.spot('face'), c = this.c; if (!s || !f) return;
    this.deed({ key: 'fire', at: { ...s, y: s.y + 0.9 }, reach: 2.3, label: 'Fire the charge', hold: 0.7, when: () => this.fuse < 0 && !this.had('blast'), fn: () => { this.have('blast'); this.fuse = 3.2; c.audio.alarm(); c.shout('Foreman', 'Fire in the hole!'); } });
    this.spots('ore').forEach((o, i) => this.deed({ key: `ore${i}`, at: { ...o, y: o.y + 0.4 }, reach: 2.6, label: 'Pick up the ore', hold: 0.6, when: () => this.had('blast') && this.fuse < 0 && !this.had(`ore${i}`), fn: () => { this.have(`ore${i}`); const id = (['iron', 'copper', 'titanium'] as const)[hash32(this.lot.seed, i, this.day) % 3]!, n = id === 'titanium' ? 1 : 3; c.pack.add(id, n); c.audio.rap('stone', 0.8, 1); c.say(`${ITEM[id]!.name} ×${n}`, 'Still warm.'); } }));
  }
  override tick(dt: number) {
    super.tick(dt); if (this.fuse > 0) { this.fuse -= dt; if (this.fuse <= 0) { this.fuse = -1; const f = this.spot('face')!, c = this.c, near = Math.max(0.2, 1 - this.far / 200); c.audio.boom(2.4, near); c.shake(0.5 * near); for (let i = 0; i < 5; i++) { const x = f.x + (i - 2) * 5, z = f.z + Math.abs(i - 2) * 1.6; this.puffs?.burst(5, 14, x, this.ground(x, z) + 1.5, z, 0, 5, 3, 5, 2); this.puffs?.burst(1, 4, x, this.ground(x, z) + 2, z, 0, 3, 2, 3, 1.4); this.puffs?.burst(4, 5, x, this.ground(x, z) + 1, z, 0, 3, 2, 3); } if (c.feet && Math.hypot(this.me.x - f.x, this.me.z - f.z) < 16) { c.hurt(28); c.shove(this.seat.dirGlobal(V(this.me.x - f.x, 6, this.me.z - f.z).normalize(), V()), 11); } c.say('The face has come down', 'There is loose ore on the quarry floor.'); } }
  }
}
const FIRST = ['Oma', 'Tarn', 'Pell', 'Ister', 'Bram', 'Kesh', 'Lio', 'Maro', 'Senna', 'Dov', 'Hale', 'Yun', 'Ansa', 'Corin', 'Wick', 'Edda', 'Juno', 'Rafe', 'Tilde', 'Orrin'], LAST = ['Vance', 'Holloway', 'Marsh', 'Quill', 'Sorrel', 'Teague', 'Underhill', 'Fenn', 'Loam', 'Harrow', 'Pike', 'Dray', 'Ash', 'Coomb', 'Rook', 'Tallow'];
export const nameOf = (seed: number) => { const r = new Rng(seed ^ 0x9a3e); return `${r.pick(FIRST)} ${r.pick(LAST)}`; };

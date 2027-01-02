import { cold } from './cold';
import * as THREE from 'three';
import { clamp, type Rgb } from '../../../core/math';
import { Rng, hash32 } from '../../../core/rng';
import type { PlanetBody } from '../../../render/planet';
import { Kit } from '../../../render/stationkit';
import { POST, booth, clothOf, freely, gate, kitchen, lightOf, mosaic, runner, stand, type P3 } from '../../../render/capital/folk';
import { WARDS, type Deed } from '../../../universe/capital';
import { COOKS, TRAIL, TRAIL_NAME, ateAll, type Cook, type Dish } from '../../../universe/capital/folk/food';
import { GATE } from '../../../universe/capital/folk/forms';
import { BOOSTS, kinSave } from '../../../universe/enclave-life';
import { PEOPLES, kinCast, type PeopleId } from '../../../universe/peoples';
import type { Blow } from '../../munitions';
import type { Soul } from '../../places/open';
import { POSE, type Pose } from '../../towns/inside/two-host';
import { PlotPlace, type PlotStead } from '../kit';
import type { Reign } from '../reign';
import type { Act, Ctx, Sight } from '../../field';
import { Tune } from './music';
import { folkSave, worth, type FolkSave } from './save';

export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export type { Pose, Soul };
export { POSE };
export const css = (c: Rgb) => `#${c.map((v) => Math.round(Math.min(1, Math.max(0, v)) ** (1 / 2.2) * 255).toString(16).padStart(2, '0')).join('')}`;
const DEEDS = new Map(Object.values(WARDS).flatMap((w) => w.deeds ?? []).map((d) => [d.key, d] as [string, Deed]));
/** A deed of these wards is done: counted, felt, paid for and said. Worth less each time. Returns how often it has been done now. */
export function deed(c: Ctx, R: Reign, key: string, pay: number, title: string, sub: string, why?: string): number {
  const d = DEEDS.get(key)!, n = R.do(key), k = worth(n); R.sway(key.slice(0, key.indexOf('.')) as never, Math.round(d.sway * k * 10) / 10, why); const got = Math.round(pay * (n > 1 ? 0.4 : 1)); if (got) { c.deals.earn(got); c.audio.coin(); } if (n === 1) c.audio.discover(); else c.audio.confirm();
  c.announce(title, `${sub}${got ? ` ${got} cr.` : ''}${n > 1 ? ' Done before, so it counts for less.' : ''}`, 7); return n;
}
/** What a dish does to whoever has eaten it, and the tasting trail. Inside or out. */
export function eat(c: Ctx, who: PeopleId, d: Dish) {
  const p = c.deals.p, S = folkSave(c); c.audio.munch(); if (d.does === 'heal' || d.does === 'plates') c.armed.kit.heal(); else { kinSave(p).boosts[d.does] = p.clock + BOOSTS[d.does].secs; }
  c.say(d.name, `${d.taste} ${d.does === 'heal' ? 'You are repaired.' : d.does === 'plates' ? 'You are repaired, and your armour is whole.' : BOOSTS[d.does].does}`);
  if (!S.ate.includes(who)) { S.ate.push(who); c.keep(); const n = TRAIL.filter((w) => S.ate.includes(w)).length; if (ateAll(S.ate) && !S.n.trail) { S.n.trail = 1; c.keep(); c.deals.earn(800); c.pack.add('pearl', 2); c.audio.discover(); c.announce(TRAIL_NAME, 'You have eaten with all eight peoples. 800 cr and two pearls from the cooks, who each think it was for their own dish.', 8); } else if (n < 8) c.say(`${TRAIL_NAME}: ${n} of 8`, 'Eat one thing cooked by each of the eight peoples in their three wards.'); }
  c.keep();
}
export const sizzle = (T: Tune, near = 1) => { const t = T.band.now; for (let i = 0; i < 6; i++) T.band.hit(t + i * 0.11 + Math.random() * 0.05, 0.16, 0.03 * near, 3800 + Math.random() * 2600, 'bandpass'); };

interface Spot { key: string; x: number; y: number; z: number; reach: number; label: string | (() => string | null); run(): void; hold?: number; off?: () => string | null; first?: boolean }
export interface Who { id: string; who: PeopleId | number; name?: string; title?: string; x: number; z: number; y?: number; to?: readonly [number, number]; pose?: Pose | Soul['pose']; meet?: () => void; lines?: readonly string[]; reach?: number; cloth?: Rgb; trim?: Rgb; scale?: number; child?: boolean; hat?: number; label?: string; when?: () => boolean }
interface Stove { cook: Cook; soul: Soul; x: number; z: number; a: number; bx: number; by: number; bz: number; wares?: () => void }

/**
 * A court of the peoples' wards. What a plot puts in it, it puts there in `build`, which stops for breath; what it does every frame, in
 * `live`, which only runs when somebody is near. People, things to press E at, kitchens and music are looked after here.
 */
export abstract class FolkPlace extends PlotPlace {
  protected k = new Kit(); protected readonly r: Rng; readonly tune: Tune; protected spots: Spot[] = []; protected signs: { key: string; x: number; y: number; z: number; label: string; sub?: string; far: number; job?: () => boolean }[] = []; protected anims: ((dt: number, t: number) => void)[] = [];
  protected stoves: Stove[] = []; protected wander: { s: Soul; pts: readonly (readonly [number, number])[]; wait: number }[] = []; /** Everybody has gone in, because of something the player did, until then. */ protected cross = 0; private order: { s: Stove; d: Dish; i: number; t: number; up: boolean } | null = null; private bowl: THREE.Mesh | null = null; private greeted = false; protected settled = false;
  /** Whose tune it is, and who hangs over its gates: -x, +x, -z, +z. */ abstract readonly who: PeopleId; abstract readonly sides: readonly [PeopleId, PeopleId, PeopleId, PeopleId];
  constructor(s: PlotStead, b: PlanetBody, c: Ctx) { super(s, b, c); this.r = new Rng(hash32(s.seed, 0xf01c)); this.tune = new Tune(c); this.bin.push(this.tune); }
  protected abstract build(): Generator<void, void>; protected abstract live(dt: number, t: number): void; /** Said across the court to whoever has just walked in. */ protected greet(): void { /* Nobody has to. */ }
  get save(): FolkSave { return folkSave(this.c); }
  get night() { const h = this.hour; return h < 5.5 || h > 18.5; }
  /** Begins putting it up: after the constructor, so that whatever a plot has of its own is there. */
  begin(): this {
    this.most = this.c.world.least ? 9 : this.c.world.pipe.spec.shadow > 1024 ? 26 : 18; const g = this.build(), step = () => { if (!g.next().done) this.soon(step); }; this.later(() => { const g = this.survey(), on = () => { if (!g.next().done) this.soon(on); }; on(); }); this.later(step); this.later(() => { this.gates(); if (!this.soft) mosaic(this.k, this.sides, 53, 63, this.stead.seed + 5, 0.1, 64); for (const l of this.lamps) l.p *= 2.4; }); this.later(() => this.ruled()); this.later(() => { const g = this.lay(), on = () => { if (!g.next().done) this.soon(on); }; on(); }); this.finish(this.k, this.glim); this.later(() => { this.settled = true; }); return this;
  }
  // ---- The lie of the land, which is never quite flat, though what the city stands on it is
  private lie: Float32Array | null = null; private laid = false; /** A low round floor in the middle, drawn by us: how wide, and at what height it is written down. */ protected get dais(): readonly [number, number] | null { return null; }
  /** How much light its floor keeps of its own, at night. */ protected get glim() { return 0.045; }
  private *survey(): Generator<void, void> { const g = new Float32Array(64 * 64); for (let j = 0; j < 64; j++) { for (let i = 0; i < 64; i++) g[j * 64 + i] = this.ground((i - 31.5) * 4, (j - 31.5) * 4); if (j % 4 === 3) yield; } this.lie = g; }
  /** How much higher the ground is at a spot than where things there were written down: nothing, on a floor of the city's own, and less and less the higher up a wall one goes. */
  protected level(x: number, z: number, y = 0): number {
    const g = this.lie, up = y < 4 ? 1 : 1 - (y - 4) / 7; if (!g || up <= 0) return 0; for (const s of this.S.slabs) { const dx = x - s.x, dz = z - s.z; if (Math.abs(dx) > s.hx + s.hz || Math.abs(dz) > s.hx + s.hz) continue; const c = Math.cos(s.r), q = Math.sin(s.r), u = c * dx - q * dz, v = q * dx + c * dz; if (s.round ? (u / s.hx) ** 2 + (v / s.hz) ** 2 < 1 : Math.abs(u) < s.hx && Math.abs(v) < s.hz) return 0; }
    const a = clamp(x / 4 + 31.5, 0, 62.99), b = clamp(z / 4 + 31.5, 0, 62.99), i = Math.floor(a), j = Math.floor(b), u = a - i, v = b - j, o = j * 64 + i, D = this.dais; return up * ((g[o]! * (1 - u) + g[o + 1]! * u) * (1 - v) + (g[o + 64]! * (1 - u) + g[o + 65]! * u) * v - (D && Math.hypot(x, z) < D[0] ? D[1] : 0));
  }
  /** Everything of a kit down onto the ground, or up onto it. */
  protected *settle(k: Kit): Generator<void, void> { const p = k.pos; for (let i = 0; i < k.nv; i++) { p[i * 3 + 1]! += this.level(p[i * 3]!, p[i * 3 + 2]!, p[i * 3 + 1]!); if (i % 6000 === 5999) yield; } }
  private *lay(): Generator<void, void> {
    const own = (o: object) => !Object.getOwnPropertyDescriptor(o, 'y')?.get; for (const l of [this.lamps, this.fires, this.stoves.map((s) => ({ get x() { return s.bx; }, get z() { return s.bz; }, get y() { return s.by; }, set y(v: number) { s.by = v; } }))]) for (const o of l) o.y += this.level(o.x, o.z, o.y); for (const o of [...this.spots, ...this.signs]) if (own(o)) o.y += this.level(o.x, o.z, o.y); for (const s of this.souls) s.pos.y += this.level(s.pos.x, s.pos.z, s.pos.y); for (const b of this.S.boxes) { const q = this.level(b.x, b.z, b.y0); b.y0 += q; b.y1 += q; } this.laid = true; yield; yield* this.settle(this.k);
  }
  /** Something grows underfoot, and is not to be paved. */ protected get soft() { return false; }
  private gates() { const at = 84 - 5; this.sides.forEach((w, i) => { const a = i < 2 ? (i ? Math.PI / 2 : -Math.PI / 2) : i === 2 ? Math.PI : 0, x = Math.sin(a) * at, z = Math.cos(a) * at, put = this.from(x, z, a); this.k.at(x, 0, z, () => { gate(this.k, w, GATE * 1.7, 8.5, this.stead.seed + i, this.lamps, put); runner(this.k, w, -24, 6, 4.6); }, a); for (const s of [-1, 1]) { const [px, , pz] = put(s * GATE * 0.85, 0, 0); this.S.box({ x: px, z: pz, r: a, hx: 0.8, hz: 0.8, y0: 0, y1: 7 }); } }); }
  private rule: { booth: THREE.Mesh; veil: THREE.Mesh; free: THREE.Mesh; man: Soul } | null = null;
  /** What is different about a court that is firmly his, one that is not sure, and one that is its own again: a booth at the south gate with somebody in it, the same booth with a cloth over it, and no booth and every flag they have. */
  private ruled() {
    const B = new Kit(), C = new Kit(), F = new Kit(), put = this.from(15.5, 70, 0); booth(B, 15.5, 70); C.at(15.5, 0, 70, () => { for (let i = 0; i < 4; i++) { const w = this.sides[i]!; C.mat(clothOf(w, i), 10).box(-0.9 + i * 0.6, 2.66, 0, 0.6, 0.04, 2.5); C.box(-0.9 + i * 0.6, 1.25 + (i % 2) * 0.3, 1.24, 0.6, 1.42 - (i % 2) * 0.3, 0.03); } }); freely(F, this.sides, this.stead.seed); for (const q of [B, C, F]) for (const _ of this.settle(q)) void _; void put;
    const M = this.many(), man = this.person({ id: 'booth', who: 0, name: 'The officer in the booth', x: 15.5, z: 70, to: [8, 74], cloth: [0.09, 0.095, 0.11], trim: [0.55, 0.42, 0.16], hat: 1, lines: ['Papers. ...Those are upside down. So were mine, this morning. Go on.', 'I am here to count who goes in. Nobody has told me what to do about the ones who come out.', 'Festivals need a permit. So does standing where a festival might be.', 'Smoke of more than one colour is a seventeen. I have run out of seventeens.'] });
    this.rule = { booth: this.mesh(B, undefined, M), veil: this.mesh(C, undefined, M), free: this.mesh(F, undefined, M), man }; this.S.box({ x: 15.5, z: 70, r: 0, hx: 1.3, hz: 1.3, y0: 0, y1: 2.6, id: 'booth' }); this.feel();
  }
  private held = -1;
  /** Looks at who holds the ward, now and then. */
  private feel() { const r = this.rule; if (!r) return; const g = this.grip; if (g === this.held) return; this.held = g; const his = g >= 25; r.booth.visible = his; r.veil.visible = his && g < 50; r.free.visible = !his; r.man.gone = g < 50; if (!his) this.S.drop('booth'); const hide = g >= 85 ? 0.6 : 0; this.wander.forEach((w, i) => { w.s.gone = i < this.wander.length * hide; }); this.turned(g); }
  /** Who holds it has changed. */ protected turned(_grip: number): void { /* The booth and the flags are seen to. */ }
  /** From the axes of something at x, z turned `a` to the patch's. */
  protected from(x: number, z: number, a: number, y = 0) { const cs = Math.cos(a), sn = Math.sin(a); return (u: number, v: number, w: number): P3 => [x + cs * u + sn * w, y + v, z - sn * u + cs * w]; }

  // ---- People
  protected person(o: Who): Soul {
    const seed = hash32(this.stead.seed, [...o.id].reduce((n, q) => (n * 31 + q.charCodeAt(0)) | 0, 7)) >>> 0, r = new Rng(seed), kin = typeof o.who === 'string' ? PEOPLES[o.who] : null, y = o.y ?? this.S.floor(o.x, 2, o.z), pos = V(o.x, (Number.isFinite(y) ? y : 0) + (this.laid ? this.level(o.x, o.z) : 0), o.z), to = o.to ?? [0, 0], face = V(to[0] - o.x, 0, to[1] - o.z); if (face.lengthSq() < 0.01) face.set(0, 0, 1); face.normalize();
    const posed = typeof o.pose === 'function' ? o.pose : null, s = this.add({ pos, face, seed, cast: kin ? kinCast(kin.id) : (o.who as number), cloth: o.cloth ?? (kin ? r.pick(kin.cloth) : [0.2, 0.2, 0.22]), trim: o.trim ?? (kin ? r.pick(kin.cloth) : [0.4, 0.4, 0.4]), scale: o.child ? 0.6 : o.scale ?? 1, spared: o.child, hat: o.hat ?? 0, pose: typeof o.pose === 'string' ? o.pose : 'stand', curious: !posed, act: posed ? (A, i, t) => posed(t + (seed % 100), A, i, seed % 1000) : null, onHurt: (b) => this.hurtful(s, o, b) });
    if (o.meet || o.lines) { let n = seed % 7; const name = o.name ?? (kin ? kin.name : 'Somebody'); this.spots.push({ key: `who${o.id}`, x: 0, y: 0, z: 0, reach: o.reach ?? 2.6, label: () => (s.gone || s.hp <= 0 || s.goal || (o.when && !o.when()) ? null : o.label ?? `Talk to ${name}`), run: () => { if (this.shut()) return; if (o.meet) o.meet(); else { this.c.audio.blip(); this.c.shout(name, o.lines![n++ % o.lines!.length]!); } } }); const q = this.spots[this.spots.length - 1]!; Object.defineProperties(q, { x: { get: () => s.pos.x }, y: { get: () => s.pos.y }, z: { get: () => s.pos.z } }); if (o.title) this.signs.push(Object.defineProperties({ key: `n${o.id}`, x: 0, y: 0, z: 0, label: name, sub: o.title, far: 16 }, { x: { get: () => s.pos.x }, y: { get: () => s.pos.y + 2.1 * (s.scale ?? 1) }, z: { get: () => s.pos.z } })); }
    return s;
  }
  private hurtful(s: Soul, o: Who, _b: Blow) { this.cross = this.t + 120; if (o.name) this.c.shout(o.name, 'You had better go. I mean now.'); void s; }
  /** Whether nobody here will deal with the player just now. */
  protected shut() { if (this.t >= this.cross) return false; this.c.audio.deny(); this.c.say('Nobody here will talk to you', 'Somebody was hurt. Come back in a couple of minutes', true); return true; }
  /** People with somewhere to be, and then somewhere else. */
  protected strollers(n: number, who: readonly (PeopleId | number)[], pts: readonly (readonly [number, number])[], o: { child?: boolean; pace?: number; act?: Soul['act'] } = {}) { for (let i = 0; i < n; i++) { const p = this.r.pick(pts), s = this.person({ id: `st${this.souls.length}`, who: this.r.pick(who), x: p[0] + this.r.range(-2, 2), z: p[1] + this.r.range(-2, 2), child: o.child, scale: this.r.range(0.94, 1.06) }); s.pace = o.pace ?? this.r.range(1, 1.5); if (o.act) s.act = o.act; this.wander.push({ s, pts, wait: this.r.range(0, 9) }); } }
  /** A talk with somebody, with the way out of it always last. */
  ask(name: string, title: string, line: string, o: { label: string; note?: string; off?: string; pick(): void }[], c: Rgb = lightOf(this.who), at: V3L | null = null, bye = 'I should go') {
    /* Somebody in his service hears what they think of it, once from each of them, before anything else is said. */ const first = this.frost.has(name) || (this.frost.size && this.reign.end) ? null : cold(this.reign, this.c, this.who); if (first) { this.frost.add(name); this.c.audio.blip(); return this.say({ name, title, css: css(c), at: at as never }, this.frost.size > 1 ? 'They have told me who you are.' : first, [{ label: this.reign.end ? 'Ask about something else' : 'Say nothing to that', pick: () => this.ask(name, title, line, o, c, at, bye) }], 'I should go'); }
    this.c.audio.blip(); this.say({ name, title, css: css(c), at: at as never }, line, o, bye); }
  /** One more line from the same person, and then whatever they were being asked about. */
  tell(name: string, title: string, line: string, back: (() => void) | null, c?: Rgb) { this.ask(name, title, line, back ? [{ label: 'Something else', pick: back }] : [], c, null, 'Thank you'); }
  private frost = new Set<string>();
  protected shutUp() { this.c.talk.close(); }

  // ---- Things to press E at
  protected spot(key: string, x: number, y: number, z: number, label: Spot['label'], run: () => void, o: Partial<Pick<Spot, 'reach' | 'hold' | 'off' | 'first'>> = {}) { const s: Spot = { key, x, y, z, label, run, reach: o.reach ?? 2.2, hold: o.hold, off: o.off, first: o.first }; this.spots.push(s); return s; }
  protected sign(key: string, x: number, y: number, z: number, label: string, sub?: string, far = 46, job?: () => boolean) { this.signs.push({ key, x, y, z, label, sub, far, job }); }
  private out: Act[] = [];
  acts(_f: V3L): Act[] { const o = this.out; o.length = 0; if (this.far > 130 || !this.settled || !this.c.feet) return o; const m = this.me; for (const s of this.spots) { const dx = s.x - m.x, dz = s.z - m.z; if (dx * dx + dz * dz > 30 || Math.abs(s.y - m.y) > 2.6) continue; const l = typeof s.label === 'string' ? s.label : s.label(); if (l) o.push({ ...this.act(s.key, s.x, s.y, s.z, s.reach, l, s.run, { hold: s.hold, off: s.off?.() ?? null }), first: s.first }); } return o; }
  sights(_f: V3L): Sight[] { if (this.far > 150 || !this.settled) return []; const m = this.me; return this.signs.filter((s) => { if (s.job && !s.job()) return false; const d = Math.hypot(s.x - m.x, s.z - m.z); return s.job ? d > 3 && d < 190 : d > 4.5 && d < s.far; }).map((s) => ({ key: `${this.site.id}/${s.key}`, pos: this.seat.global(s.x, s.y, s.z, V()), label: s.label, sub: s.sub, job: !!s.job, edge: !!s.job })); }

  // ---- Cooking
  /** A kitchen of theirs at x, z looking along `a`, with its cook in it. */
  protected cookery(who: PeopleId, x: number, z: number, a: number, w = 5, y = 0, more?: () => { label: string; note?: string; pick(): void }[]) {
    const put = this.from(x, z, a, y), C = COOKS[who]; this.k.at(x, y, z, () => kitchen(this.k, who, w, this.stead.seed + this.stoves.length * 7, put, this.lamps, this.fires), a); const [cx, , cz] = put(0, 0, 0); this.S.box({ x: cx, z: cz, r: a, hx: w / 2, hz: 0.42, y0: y, y1: y + 1 }); const [bx, , bz] = put(0, 0, -2.2); this.S.box({ x: bx, z: bz, r: a, hx: w * 0.42, hz: 0.5, y0: y, y1: y + 0.9 });
    const [sx, , sz] = put(0, 0, -1.15), [fx, , fz] = put(0, 0, 4), soul = this.person({ id: `cook${who}${this.stoves.length}`, who, name: C.name, x: sx, z: sz, y, to: [fx, fz], pose: POSE.work, cloth: clothOf(who, 0) }), [ox, oy, oz] = put(0.5, 0.98, 0.1); const s: Stove = { cook: C, soul, x, z, a, bx: ox, by: oy, bz: oz }; this.stoves.push(s);
    const [tx, , tz] = put(0, 0, 0.9); this.spot(`stove${this.stoves.length}`, tx, y, tz, () => (this.order?.s === s ? (this.order.up ? `Eat the ${this.order.d.name.toLowerCase()}` : null) : soul.hp > 0 ? `Order from ${C.name}` : null), () => (this.order?.s === s ? this.supper() : this.menu(s, more)), { reach: 2.3 }); this.sign(`stove${this.stoves.length}`, x, y + 4.1, z, C.shop, `${C.name}, ${PEOPLES[who].name} cook`, 34); return s;
  }
  private menu(s: Stove, more?: () => { label: string; note?: string; pick(): void }[], line?: string) {
    if (this.shut()) return; if (this.order) { this.c.say('You have something on order', `${this.order.s.cook.name} is making it`, true); return; } const C = s.cook, cr = this.c.deals.p.credits, been = this.save.ate.includes(C.id), others = Object.keys(C.of) as PeopleId[];
    this.ask(C.name, `${C.shop}`, line ?? (been ? C.again : C.hello), [...C.dishes.map((d) => ({ label: d.name, note: `${d.cost} cr. ${d.note}`, off: cr < d.cost ? `You need ${d.cost} cr` : undefined, pick: () => { if (this.c.deals.p.credits < d.cost) return; this.c.deals.earn(-d.cost); this.c.audio.coin(); this.shutUp(); this.order = { s, d, i: -1, t: 0.6, up: false }; } })), ...(more?.() ?? []), { label: 'What do you think of the others’ cooking?', pick: () => this.menu(s, more, C.of[others[Math.floor(this.t * 7) % others.length]!]!) }], lightOf(C.id), s.soul.pos);
  }
  private cook(dt: number) {
    const o = this.order; if (!o) return; if (Math.hypot(o.s.x - this.me.x, o.s.z - this.me.z) > 26) { if (!o.up) this.c.shout(o.s.cook.name, 'It is nearly... Where are you going? Well, I shall eat it.'); this.order = null; if (this.bowl) this.bowl.visible = false; return; }
    if (o.up || (o.t -= dt) > 0) return; o.i++; if (o.i < 3) { this.c.shout(o.s.cook.name, o.d.steps[o.i]!); sizzle(this.tune); if (o.i === 1) this.c.audio.bubbles(5, 0.6); if (o.i === 2) this.c.audio.rap('wood', 0.6, 0.5); o.t = 2.7; return; }
    o.up = true; if (!this.bowl) { const k = new Kit(); k.mat([0.75, 0.7, 0.6]).lathe([[0.07, 0], [0.19, 0.11], [0.17, 0.11], [0, 0.05]], 12); k.mat([0.45, 0.22, 0.06]).ball(0, 0.08, 0, 0.15, 8, 0.06); k.mat([0.15, 0.4, 0.08]).ball(0.05, 0.13, 0.03, 0.045, 5); this.bowl = this.mesh(k, undefined, this.many()); } this.bowl.position.set(o.s.bx, o.s.by, o.s.bz); this.bowl.visible = true; this.fires.push({ x: o.s.bx, y: o.s.by - 0.4, z: o.s.bz, size: 0, smoke: 0.12, steam: true }); this.c.audio.chime(76, 0.6); this.c.say(o.d.name, 'It is on the counter. Press E to eat it');
  }
  /** Somebody at a counter of their own who sells what is on it: things for the pack, each with a word to go with it. */
  protected seller(o: { id: string; who: PeopleId; name: string; shop: string; x: number; z: number; a: number; y?: number; w?: number; line: string; lines?: readonly string[]; wares: readonly { name: string; cost: number; note: string; item?: readonly [string, number]; run?: () => void; line: string }[] }) {
    const y = o.y ?? 0, w = o.w ?? 3.4, put = this.from(o.x, o.z, o.a, y); this.k.at(o.x, y, o.z, () => stand(this.k, o.who, w, hash32(this.stead.seed, o.id.length, o.id.charCodeAt(0))), o.a); const [cx, , cz] = put(0, 0, 0), [sx, , sz] = put(0, 0, -0.95), [fx, , fz] = put(0, 0, 4), [lx, ly, lz] = put(0, 2.3, 0.4); this.S.box({ x: cx, z: cz, r: o.a, hx: w / 2, hz: 0.4, y0: y, y1: y + 0.95 }); this.lamps.push({ x: lx, y: ly, z: lz, c: lightOf(o.who), p: 4.5, r: 7 });
    const view = (line: string) => this.ask(o.name, o.shop, line, [...o.wares.map((q) => ({ label: q.name, note: `${q.cost} cr. ${q.note}`, off: this.c.deals.p.credits < q.cost ? `You need ${q.cost} cr` : undefined, pick: () => { if (this.c.deals.p.credits < q.cost) return; this.c.deals.earn(-q.cost); this.c.audio.coin(); if (q.item) this.c.pack.add(q.item[0], q.item[1]); q.run?.(); this.c.keep(); view(q.line); } })), ...(o.lines?.length ? [{ label: 'How is business?', pick: () => view(o.lines![Math.floor(this.t * 3) % o.lines!.length]!) }] : [])], lightOf(o.who), soul.pos);
    const soul = this.person({ id: o.id, who: o.who, name: o.name, title: o.shop, x: sx, z: sz, y, to: [fx, fz], reach: 2.9, meet: () => view(o.line) }); return soul;
  }
  private supper() { const o = this.order!; this.order = null; if (this.bowl) this.bowl.visible = false; const i = this.fires.findIndex((f) => f.x === o.s.bx && f.smoke === 0.12); if (i >= 0) this.fires.splice(i, 1); eat(this.c, o.s.cook.id, o.d); }

  // ---- Every frame
  tick(dt: number) {
    if (!this.settled || this.far > 330) return; const t = this.t; this.feel(); this.cook(dt); for (const a of this.anims) a(dt, t);
    for (const w of this.wander) if (!w.s.goal && !w.s.march && (w.wait -= dt) < 0) { const p = w.pts[Math.floor(Math.random() * w.pts.length)]!; w.s.goal = V(p[0] + (Math.random() - 0.5) * 3, 0, p[1] + (Math.random() - 0.5) * 3); w.wait = 3 + Math.random() * 12; }
    if (!this.greeted && this.far < 74 && this.c.feet && !this.c.talk.isOpen) { this.greeted = true; const say = cold(this.reign, this.c, this.who, true); if (say) this.c.shout('Somebody by the gate', say); else if (this.hail()) this.greet(); } if (this.quiet !== true) this.tune.play(this.who, clamp(1.25 - this.far / 95, 0, 1) * (this.c.room ? 0 : 1)); this.live(dt, t);
  }
  /** True while something else is the music. */ protected quiet = false;
  /** Whether a key has just gone down, for games of one's own. */ protected key(code: string) { return this.c.input.pressed(code as never); }
  /** Keeps the player's feet at a spot of the patch. */
  protected hold(x: number, y: number, z: number) { const w = this.c.walker; if (!w) return; this.seat.global(x, y + this.level(x, z, y), z, w.pos); w.vel.set(0, 0, 0); }
  override dispose() { super.dispose(); }
}
type V3L = THREE.Vector3;
/** Every cloth of a people over a post, for whoever wants a quick flag of theirs. */
export const postOf = (w: PeopleId) => POST[w];

import * as THREE from 'three';
import { TAU } from '../core/math';
import { Rng, hash32 } from '../core/rng';
import type { City } from '../render/city';
import type { PlanetBody } from '../render/planet';
import { Settlement } from '../render/settlement';
import { K, Kit } from '../render/stationkit';
import type { World } from '../render/world';
import type { Block } from '../universe/citylayout';
import type { Colony } from '../universe/colony';
import { SHAPE, into, outof, outside } from '../universe/colonyplan';
import { FAVOUR, FAVOURS, endOf, noteOf, offers, type Errand, type Favour, type Step } from '../universe/favours';
import { COMPANY, LORE, QUARTER, SCRIPT, person, planQuarter, quarterName, type Person, type QuarterPlan, type Trade, type Venue, type Ware } from '../universe/quarter';
import { GOOD, GOODS, deals as trades, quote } from '../universe/trade';
import type { Talk, TalkOption } from '../ui/talk';
import { cr, type Dealings } from './dealings';
import type { Locals } from './locals';
import type { Guest } from './people';

const V = () => new THREE.Vector3();
/** How far off a quarter is put up, and how far off it is taken down again. */
const NEAR = 2600, FAR = 3600;
/** Crates of one thing a shop will part with before it wants to restock, seconds between, and how near to be to start a run. */
const SHELF = 3, RESTOCK = 900, START = 170;

export interface TownHooks {
  say(title: string, sub?: string, bad?: boolean): void;
  read(name: string, text: string): void;
  announce(title: string, sub: string, secs: number): void;
  chime(): void; blip(): void; save(): void;
  /** Puts the android right. False if there was nothing wrong with it. */
  mend(): boolean;
  dress(): void;
  /** A car, at a point in planet axes. */
  bring(pos: THREE.Vector3, fwd: THREE.Vector3): void;
  /** What a giver has heard about the player's driving, if anything. */
  gossip(seed: number): string;
  /** What is said about the lost places, a different one each time. Null when the player has been to them all. */
  odd(): string | null;
  /** What the town is called on the list of places. */
  town(): { star: string; key: string; name: string };
}
/** Something to point at. Planet axes. */
export interface Sight { key: string; pos: THREE.Vector3; label: string; sub: string; goal: boolean }
interface Live { e: Errand; f: Favour; step: number; /** Where this step happens, planet axes. */ spots: THREE.Vector3[]; props: (THREE.Mesh | null)[] }

/** The quarter by the port: who is in it, what they sell, and what they would like done. */
export class Downtown {
  here: Settlement | null = null;
  plan: QuarterPlan | null = null;
  name = '';
  /** A venue the player has asked to have pointed out. */
  marked: Trade | null = null;
  private key = '';
  private seed = 0;
  private faction = 0;
  private city: City | null = null;
  private block: Block | null = null;
  private tick = 9;
  private live: Live[] = [];
  private greeted = false;
  private chats = new Map<string, number>();
  private shelf = new Map<string, { n: number; t: number }>();
  private feet = V();
  private driving = false;
  /** The ground has still to be laid: a frame after the houses, or it is all one stutter. */
  private bare = false;

  constructor(private world: World, private deals: Dealings, private locals: Locals, private talk: Talk, private on: TownHooks) {}

  private get p() { return this.deals.p.town; }

  // ---- Coming and going

  far() {
    this.here?.dispose();
    this.here = null;
    this.plan = this.block = null;
    this.live = [];
    this.marked = null;
    this.greeted = false;
    this.locals.regulars.length = 0;
    this.locals.byways = null;
  }
  update(dt: number, p: { focus: THREE.Vector3; cam: THREE.Vector3; time: number; body: PlanetBody | null; /** On foot or in a car, planet axes. */ feet: THREE.Vector3 | null; driving: boolean }) {
    const city = this.locals.city, body = p.body;
    if (this.bare) { this.bare = false; this.laying = this.here && this.grounds(this.here); }
    else if (this.laying && (this.laying.next().done || !this.here)) this.laying = null;
    if ((this.tick += dt) > 0.7) {
      this.tick = 0;
      if (!city || !body || city.layout.empty || city.body !== body) { if (this.here) this.far(); }
      else {
        const l = body.toLocal(p.focus, V()), high = l.length() - body.def.radius;
        l.normalize();
        const q = high < 6000 ? city.layout.quarter(l.x, l.y, l.z, NEAR) : null;
        const gap = this.here ? body.toLocal(p.focus, V()).distanceTo(this.here.origin) : Infinity;
        // The one the player is in stays until they are well clear of it, or closer to another.
        if (this.here && (gap > FAR || (q && q.key !== this.block!.key && gap > 700))) this.far();
        if (!this.here && q) this.open(city, body, q);
      }
    }
    const S = this.here;
    if (!S) return;
    S.update(dt, p.time, 1, p.cam);
    this.driving = p.driving;
    if (!p.feet) return;
    this.feet.copy(p.feet);
    if (!this.greeted && !p.driving && this.inside(p.feet)) {
      this.greeted = true;
      this.on.announce(this.name, `Shops and side jobs in ${this.on.town().name}.`, 5);
    }
    if (this.marked) { const v = this.venue(this.marked); if (v && this.at(v, ...v.front).distanceTo(p.feet) < 6) this.marked = null; }
    this.step(p.feet);
  }
  /** Whether a point, planet axes, is among the houses. */
  inside(p: THREE.Vector3, slack = 0) {
    const S = this.here;
    if (!S) return false;
    const q = S.local(p, V());
    return Math.abs(q.x) < QUARTER[0] + slack && Math.abs(q.z) < QUARTER[1] + slack && q.y < 60;
  }

  private open(city: City, body: PlanetBody, o: Block) {
    const mx = (o.lot[0] + o.lot[1]) / 2, mz = (o.lot[2] + o.lot[3]) / 2, dir = city.layout.at(o, mx, mz, [0, 0, 0]), up = V().set(...dir);
    // Lined up with the streets, long side along the long side.
    const wide = o.lot[1] - o.lot[0] > o.lot[3] - o.lot[2], along = V().set(...(wide ? o.eu : o.ev)), x = V().set(0, 1, 0);
    if (Math.abs(up.y) > 0.9) x.set(1, 0, 0);
    x.addScaledVector(up, -x.dot(up)).normalize();
    const turn = Math.atan2(x.clone().cross(along).dot(up), x.dot(along));
    this.seed = hash32(body.def.seed, o.key, 0x9a);
    this.key = `${this.on.town().star}/${body.def.id}/${o.key}`;
    this.name = quarterName(this.seed);
    this.faction = o.site?.faction ?? city.faction.id;
    this.city = city;
    this.block = o;
    this.plan = planQuarter(this.seed);
    for (const b of this.plan.built) if (b.k === 'statue') b.sign = 'Whoever you like';
    // A colony nobody owns: the same walls, lamps and doors, and none of the accounts.
    this.here = new Settlement(this.world, body, { name: this.name, dir, h: body.heightAt(up), turn, seed: this.seed, clock: 1, built: this.plan.built, folk: [], yields: { mine: 'ore', lab: 'glass', sun: 1 } } as unknown as Colony, true);
    this.bare = true;
    this.locals.byways = () => {
      const kept = this.locals.regulars.map((g) => g.post!.pos);
      return this.here?.walks().filter((w) => w.length > 1 || kept.every((k) => k.distanceTo(w.pos) > 1.2)) ?? [];
    };
    this.staff();
    this.live = this.p.open.filter((e) => e.at === this.key).map((e) => this.set(e));
  }

  /** Lawns, a paved round in the middle, and lanterns on strings. */
  private laying: Generator<void, void> | null = null;
  private *grounds(S: Settlement): Generator<void, void> {
    const k = new Kit(), rng = new Rng(this.seed), y0 = S.ground(0, 0), y = (x: number, z: number, up = 0) => S.ground(x, z) - y0 + up;
    const lay = (x0: number, x1: number, z0: number, z1: number, up: number, keep: (x: number, z: number) => boolean = () => true) => {
      const n = Math.round((x1 - x0) / 2), m = Math.round((z1 - z0) / 2), P = (i: number, j: number): [number, number, number] => { const x = x0 + ((x1 - x0) * i) / n, z = z0 + ((z1 - z0) * j) / m; return [x, y(x, z, up), z]; };
      for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) if (keep(x0 + ((i + 0.5) / n) * (x1 - x0), z0 + ((j + 0.5) / m) * (z1 - z0))) k.quad(P(i, j + 1), P(i + 1, j + 1), P(i + 1, j), P(i, j));
    };
    const stone: [number, number, number] = [0.3, 0.26, 0.2];
    for (const [a, b, c, d] of [[-32, -5, -17, -3], [5, 32, -17, -3], [-32, -5, 5, 18], [5, 32, 5, 18]] as const) {
      k.mat(stone, K.wall, a).at(0, 0, 0, () => { for (const [p, q, r, s] of [[a, c, b, c], [b, c, b, d], [b, d, a, d], [a, d, a, c]] as const) k.bar([p, y(p, q, 0.06), q], [r, y(r, s, 0.06), s], 0.28, 0.16); });
      k.mat([0.05, 0.095, 0.022], K.leaf, b); lay(a, b, c, d, 0.05); yield;
      for (let i = 0; i < 130; i++) { const x = rng.range(a + 0.6, b - 0.6), z = rng.pick([c + 0.7, d - 0.7]) + rng.range(-0.3, 0.3), h = rng.range(0.15, 0.36); k.mat([0.08, 0.2, 0.05]).rod([x, y(x, z), z], [x, y(x, z, h), z], 0.012, 3); k.mat(rng.pick([[0.5, 0.34, 0.05], [0.46, 0.08, 0.07], [0.36, 0.16, 0.42], [0.55, 0.52, 0.45]] as [number, number, number][]), K.leaf, i).ball(x, y(x, z, h), z, 0.065, 5); }
    }
    k.mat(stone, K.tile); lay(-4.6, 4.6, -19, 20, 0.045); lay(-32, -4.6, -2.6, 4.6, 0.045); lay(4.6, 32, -2.6, 4.6, 0.045);
    yield;
    // From one lamp to the one across the square, sagging as they do.
    for (const x of [-36, -18, 0, 18, 36]) {
      yield; if (S !== this.here) return;
      const a = y(x, -21.6, 4.3), b = y(x, 22.6, 4.3), at = (t: number): [number, number, number] => [x, a + (b - a) * t + (4.6 * (Math.abs(t - 0.5) * 2) ** 2 - 4.6) * 0.32 + 0.4, -21.6 + 44.2 * t], N = 22;
      k.mat([0.03, 0.03, 0.03]); for (let i = 0; i < N; i++) k.rod(at(i / N), at((i + 1) / N), 0.012, 3);
      for (let i = 1; i < N; i++) { const [u, v, w] = at(i / N); k.glow(i % 3 ? [1, 0.72, 0.38] : [1, 0.42, 0.26], 7).ball(u, v - 0.12, w, 0.085, 7, 0.11); }
    }
    yield; if (S === this.here) S.put(k, 0, 0);
  }

  // ---- Who is where

  /** A point in a building, planet axes. */
  private at(v: Venue, x: number, z: number, lift = 0) {
    const S = this.here!, h = S.list.find((p) => p.q.x === v.x && p.q.z === v.z)!, [a, b] = outof(v, x, z);
    return S.global(a, h.at.y + lift, b, V());
  }
  private spot(x: number, z: number) { const S = this.here!; return S.global(x, S.ground(x, z), z, V()); }
  private toward(dx: number, dz: number) { return V().set(dx, 0, dz).normalize().applyQuaternion(this.here!.quat); }
  venue(t: Trade) { return this.plan?.venues.find((v) => v.trade === t) ?? null; }
  /** Every favour that could be asked here just now. */
  private get asking(): Favour[] { return this.plan ? offers(this.seed, this.p.done).filter((f) => !this.p.open.some((e) => e.id === f.id)) : []; }
  private stranger(f: Favour): Person { const w = f.who!; return person(`q:s:${f.id}`, hash32(this.seed, f.id.length, f.id.charCodeAt(0)), w.title, [w.cast], w.cloth, w.name); }
  private staff() {
    const R = this.locals.regulars, asking = this.asking;
    R.length = 0;
    const add = (who: Person, note: string, pos: THREE.Vector3, face: THREE.Vector3, front = pos, reach = 2.8) => R.push({ id: who.id, name: who.name, note, look: who.look, post: { pos, face, front }, reach } satisfies Guest);
    for (const v of this.plan!.venues) {
      const [fx, fz] = outof({ x: 0, z: 0, r: v.r }, ...v.faces);
      add(v.who, v.trade === 'den' ? v.sign : `${v.sign}, ${v.label.toLowerCase()}`, this.at(v, ...v.stand), this.toward(fx, fz), this.at(v, ...v.front), 3.4);
    }
    const night = this.venue('night')!;
    ([[5.3, -3, -1, 0.1, 0], [0.95, -5.3, 1, 0, 0.45], [4.2, 3.4, -0.7, -0.7, 0]] as const).forEach(([x, z, dx, dz, lift], i) => {
      const c = COMPANY[i]!, [fx, fz] = outof({ x: 0, z: 0, r: night.r }, dx, dz);
      add(person(`q:c:${i}`, hash32(this.seed, 0xc0, i), c.title, [[4, 0, 3][i]!], [[0.32, 0.03, 0.1], [0.04, 0.04, 0.07], [0.06, 0.2, 0.2]][i]!, c.name), c.title, this.at(night, x, z, lift), this.toward(fx, fz), undefined, 3);
    });
    // Whoever has something on their mind stands where they can be seen having it.
    const out = [...this.p.open.filter((e) => e.at === this.key).map((e) => FAVOUR[e.id]!), ...asking].filter((f) => f.who);
    out.forEach((f) => { const i = FAVOURS.filter((q) => q.who).indexOf(f), [x, z, dx, dz] = this.plan!.corners[i % this.plan!.corners.length]!, w = this.stranger(f); add(w, w.title, this.spot(x, z), this.toward(dx, dz)); });
  }
  /** Where somebody is, by the name a favour has for them. */
  private seatOf(to: Trade | 'giver', f: Favour) {
    const id = to === 'giver' ? (f.from === 'stranger' ? `q:s:${f.id}` : `q:${f.from}`) : `q:${to}`;
    return this.locals.regulars.find((g) => g.id === id)?.post!.pos ?? null;
  }

  // ---- What to point at

  /** Shops, people and unfinished business, for the display. */
  sights(feet: THREE.Vector3): Sight[] {
    const out: Sight[] = [], S = this.here;
    if (!S || !this.plan) return out;
    const over = (p: THREE.Vector3, h = 2.2) => p.clone().setLength(p.length() + h), wants = new Set(this.asking.map((f) => (f.from === 'stranger' ? `q:s:${f.id}` : `q:${f.from}`))), goals = new Set<string>();
    for (const L of this.live) {
      const s = L.f.steps[L.step]!;
      if (s.do === 'talk') {
        const p = this.seatOf(s.to, L.f), g = p && this.locals.regulars.find((q) => q.post!.pos === p);
        if (g && !goals.has(g.id)) { goals.add(g.id); if (p.distanceTo(feet) > 2.5) out.push({ key: `f${g.id}`, pos: over(p), label: g.name, sub: `${L.f.title}, ${far(p.distanceTo(feet))}`, goal: true }); }
      } else if (s.do === 'find') L.spots.forEach((p, i) => { if (!L.e.got.includes(i)) out.push({ key: `f${L.e.id}${i}`, pos: over(p, 0.6), label: s.what[0]!.toUpperCase() + s.what.slice(1), sub: far(p.distanceTo(feet)), goal: s.where === 'city' || p.distanceTo(feet) < 45 }); });
      else if (L.e.by !== undefined) { const p = L.spots[L.e.got.length]; if (p) out.push({ key: `f${L.e.id}`, pos: over(p, 6), label: s.do === 'race' ? `Gate ${L.e.got.length + 1} of ${L.spots.length}` : 'Here', sub: far(p.distanceTo(feet)), goal: true }); }
    }
    const near = this.inside(feet, 130);
    for (const g of this.locals.regulars) {
      const p = g.post!.pos, d = p.distanceTo(feet), t = g.id.slice(2) as Trade, wish = wants.has(g.id), mark = this.marked === t;
      if (goals.has(g.id) || d < 2.6 || !(mark || (near && (wish ? d < 150 : d < 75 && g.id[2] !== 'c' && g.id[3] !== ':')))) continue;
      if (t === 'den' && !this.knows && !mark) continue;
      const v = this.venue(t);
      out.push({ key: g.id, pos: over(p), label: wish ? `${g.name} has a job for you` : v ? v.sign : g.name, sub: wish ? g.note : v ? v.label : g.note, goal: mark });
    }
    return out;
  }
  private get knows() { return this.p.dens.includes(this.key); }
  /** Places in the quarter that can be gone to by name. */
  list(): { trade: Trade; name: string; label: string }[] { return (this.plan?.venues ?? []).filter((v) => v.trade !== 'den' || this.knows).map((v) => ({ trade: v.trade, name: v.sign, label: v.label })); }
  /** Just outside a door and looking at it, planet axes. */
  door(t: Trade): { pos: THREE.Vector3; look: THREE.Vector3 } | null {
    const v = this.venue(t), S = this.here;
    if (!v || !S) return null;
    const h = S.list.find((p) => p.q.x === v.x && p.q.z === v.z)!, [x, z] = outof(v, 0, h.s.hd + h.at.run + 2.6), [dx, dz] = outof({ x: 0, z: 0, r: v.r }, 0, -1);
    return { pos: this.spot(x, z), look: this.toward(dx, dz) };
  }
  /** What the display says to do next, if anything is under way here. */
  goal(): { title: string; step: string } | null {
    const L = this.live.find((q) => q.e.by !== undefined) ?? this.live[this.live.length - 1];
    if (!L) return null;
    const s = L.f.steps[L.step]!, left = L.e.by !== undefined ? L.e.by - this.deals.p.clock : null;
    return { title: L.f.title, step: (s.do === 'drive' || s.do === 'race') && L.e.by === undefined ? `${s.note}. Get into a car near the ${this.name} to start` : `${noteOf(L.e)}${left !== null && left < 1e6 ? `. ${Math.max(0, Math.ceil(left))} seconds` : ''}` };
  }
  /** Every favour under way, here or anywhere. */
  notes(): { title: string; note: string; city: string; star: string; key: string; here: boolean }[] { return this.p.open.map((e) => ({ title: FAVOUR[e.id]!.title, note: noteOf(e), city: e.city, star: e.star, key: e.key, here: e.at === this.key && !!this.here })); }

  // ---- Favours

  private set(e: Errand): Live {
    const f = FAVOUR[e.id]!, s = f.steps[e.step]!, S = this.here!, L: Live = { e, f, step: e.step, spots: [], props: [] }, rng = new Rng(hash32(e.seed, e.step));
    e.by = undefined;
    if (s.do !== 'find') e.got = [];
    if (s.do === 'find') {
      L.spots = s.where === 'quarter' ? this.nooks(s.n, rng) : this.pavement(s.n, rng);
      L.props = L.spots.map((p, i) => { if (e.got.includes(i)) return null; const q = S.local(p, V()); return S.put(trinket(s.what, rng), q.x, q.z); });
    } else if (s.do === 'drive') L.spots = [this.across(s.far, rng)];
    else if (s.do === 'race') {
      const o = this.block!, d: [number, number, number] = [0, 0, 0];
      L.spots = ([[0.5, 0.5], [0.5, 1.5], [1.5, 1.5], [1.5, 0.5], [2.5, 0.5], [2.5, -0.5], [1.5, -0.5], [0.5, -0.5], [0.5, 0.5]] as const).map(([a, b]) => { const p = V().set(...this.city!.layout.at(o, a * o.lu, b * o.lv, d)); return p.setLength(S.body.def.radius + S.body.heightAt(p)); });
    }
    return L;
  }
  /** Quiet corners between the houses. */
  private nooks(n: number, rng: Rng) {
    const out: THREE.Vector3[] = [], B = this.plan!.built;
    for (let i = 0; i < 900 && out.length < n; i++) {
      const x = rng.range(-0.92, 0.92) * QUARTER[0], z = rng.range(-0.92, 0.92) * QUARTER[1], gap = Math.min(...B.map((b) => outside(SHAPE[b.k], ...into(b, x, z))));
      if (gap < 0.5 || gap > 3) continue;
      const p = this.spot(x, z);
      if (out.every((q) => q.distanceTo(p) > 16)) out.push(p);
    }
    return out;
  }
  private pavement(n: number, rng: Rng) {
    const S = this.here!, u = V().set(...S.c.dir), out: THREE.Vector3[] = [], all = this.city!.layout.walks(u.x, u.y, u.z, 480, 150);
    for (let i = 0; i < 400 && out.length < n; i++) {
      const w = rng.pick(all), p = V().set(...w.dir).multiplyScalar(S.body.def.radius + w.h).addScaledVector(V().set(...w.along), rng.next() * w.length);
      p.setLength(S.body.def.radius + S.body.heightAt(V().copy(p).normalize()));
      if (p.distanceTo(S.origin) > 90 && out.every((q) => q.distanceTo(p) > 110)) out.push(p);
    }
    return out;
  }
  /** A doorstep about so far away, or as far as a small town goes. */
  private across(far: number, rng: Rng) {
    const S = this.here!, u = V().set(...S.c.dir), a0 = rng.range(0, TAU), e = this.toward(1, 0), n = this.toward(0, 1);
    for (const k of [1, 0.8, 0.6, 0.45, 0.3]) for (let i = 0; i < 12; i++) {
      const a = a0 + (i / 12) * TAU, d = u.clone().addScaledVector(e, (Math.cos(a) * far * k) / S.body.def.radius).addScaledVector(n, (Math.sin(a) * far * k) / S.body.def.radius).normalize(), w = this.city!.layout.walks(d.x, d.y, d.z, 60, 4)[0];
      if (!w) continue;
      const p = V().set(...w.dir).multiplyScalar(S.body.def.radius + w.h).addScaledVector(V().set(...w.along), w.length * 0.5);
      return p.setLength(S.body.def.radius + S.body.heightAt(V().copy(p).normalize()));
    }
    return this.spot(0, -QUARTER[1] - 8);
  }
  private step(feet: THREE.Vector3) {
    const S = this.here!, clock = this.deals.p.clock;
    for (const L of [...this.live]) {
      const s = L.f.steps[L.step]!, e = L.e;
      if (s.do === 'find') L.spots.forEach((p, i) => {
        if (e.got.includes(i) || p.distanceTo(feet) > 2.2 || this.driving) return;
        e.got.push(i);
        if (L.props[i]) S.unput(L.props[i]!);
        L.props[i] = null;
        this.on.chime();
        if (e.got.length >= Math.min(s.n, L.spots.length)) { this.on.read(L.f.title, s.done); this.next(L); } else { this.on.say(`${cap(s.what)} ${e.got.length} of ${s.n}`, L.f.title); this.on.save(); }
      });
      else if (s.do === 'drive' || s.do === 'race') {
        if (e.by === undefined) {
          if (!this.driving || feet.distanceTo(S.origin) > START) continue;
          e.by = s.secs ? clock + s.secs : 1e12;
          e.got = [];
          this.on.say(s.do === 'race' ? 'Go' : L.f.title, s.do === 'race' ? 'Fly low, through every gate.' : s.secs ? `Get there within ${s.secs} seconds.` : 'Follow the marker. There is no time limit.');
          this.gate(L);
          continue;
        }
        const p = L.spots[e.got.length]!, d = V().copy(p).setLength(feet.length()).distanceTo(feet), high = feet.length() - p.length();
        if (clock > e.by) {
          e.by = undefined; e.got = [];
          this.gate(L);
          this.on.say(s.do === 'race' ? 'Out of time' : 'Too late', `Get into a car near the ${this.name} to try again.`, true);
        } else if (d < (s.do === 'race' ? 13 : 16) && high < (s.do === 'race' ? 26 : 7) && high > -6) {
          e.got.push(e.got.length);
          this.on.chime();
          if (e.got.length >= L.spots.length) { e.by = undefined; this.on.read(L.f.title, s.done); this.next(L); } else this.gate(L);
        }
      }
    }
  }
  /** Hangs the next ring of light in the air. */
  private gate(L: Live) {
    const S = this.here!, p = L.e.by === undefined ? undefined : L.spots[L.e.got.length];
    for (const m of L.props) if (m) S.unput(m);
    L.props = [];
    if (!p) return;
    const k = new Kit(), q = S.local(p, V());
    for (const [r, y] of [[10, 7], [8, 12], [6, 17]] as const) k.glow([1, 0.6, 0.2], 9).at(0, y, 0, () => k.lathe([[r, 0], [r + 0.4, 0], [r + 0.4, 0.3], [r, 0.3], [r, 0]], 48));
    L.props = [S.put(k, q.x, q.z)];
  }
  private next(L: Live) {
    for (const m of L.props) if (m) this.here!.unput(m);
    L.e.step++;
    L.e.got = [];
    const i = this.live.indexOf(L);
    if (L.e.step < L.f.steps.length) this.live[i] = this.set(L.e);
    else {
      this.live.splice(i, 1);
      this.p.open = this.p.open.filter((e) => e !== L.e);
      this.p.done.push(L.e.id);
      this.deals.regard(this.faction, L.f.mind);
      this.deals.earn(L.f.pay);
      this.on.say(`${cr(L.f.pay)} from ${this.giver(L.f).name}`, L.f.title);
      this.on.chime();
      // Somebody else has had time to think of something.
      this.staff();
    }
    this.on.save();
  }
  private giver(f: Favour) { return f.from === 'stranger' ? this.stranger(f) : this.venue(f.from)!.who; }
  private accept(f: Favour) {
    const t = this.on.town(), e: Errand = { id: f.id, at: this.key, seed: hash32(this.seed, f.title.length), city: t.name, star: t.star, key: t.key, step: 0, got: [], flags: [] };
    this.p.open.push(e);
    this.live.push(this.set(e));
    this.on.say(f.title, noteOf(e));
    this.on.save();
  }

  // ---- Talking

  /** True if somebody with that name lives here. */
  owns(id: string) { return id.startsWith('q:'); }
  meet(id: string) {
    if (!this.plan) return;
    const n = this.chats.get(id) ?? 0;
    this.chats.set(id, n + 1);
    if (id[2] === 'c' && id[3] === ':') {
      const c = COMPANY[+id.slice(4)]!;
      return this.view({ id, name: c.name, title: c.title }, c.line, [{ label: c.ask, pick: () => this.view({ id, name: c.name, title: c.title }, c.answer, []) }]);
    }
    if (id[2] === 's' && id[3] === ':') {
      const f = FAVOUR[id.slice(4)]!, w = this.stranger(f);
      return this.talkOf(w, f.id, null) ?? this.offer(w, f);
    }
    const v = this.venue(id.slice(2) as Trade);
    if (!v) return;
    if (v.trade === 'den' && !this.knows) { this.p.dens.push(this.key); this.on.save(); }
    const hello = SCRIPT[v.trade].hello;
    this.counter(v, hello[(n + (this.seed % 7)) % hello.length]!);
  }
  private view(who: Pick<Person, 'id' | 'name' | 'title'>, line: string, options: TalkOption[], bye = 'Goodbye') {
    this.talk.open({ name: who.name, title: who.title, css: '#f0b46a', line, options: [...options, { label: bye, pick: () => { this.talk.close(); this.on.blip(); } }] });
  }
  /** Carries on with a favour, if this is who it goes through next. */
  private talkOf(w: Person, only: string | null, back: (() => void) | null): true | null {
    for (const L of this.live) {
      const s = L.f.steps[L.step]!;
      if ((only && L.f.id !== only) || s.do !== 'talk' || (s.to === 'giver' ? this.giver(L.f).id : `q:${s.to}`) !== w.id) continue;
      this.say(w, L, s, back);
      return true;
    }
    if (!only) return null;
    const L = this.live.find((q) => q.f.id === only);
    if (!L) return null;
    this.view(w, L.f.yes, []);
    return true;
  }
  private say(w: Person, L: Live, s: Extract<Step, { do: 'talk' }>, back: (() => void) | null) {
    const go = () => {
      const last = L.step + 1 >= L.f.steps.length, end = endOf(L.f, L.e.flags);
      this.next(L);
      if (last) this.view(w, end, [], 'Thank you');
      else if (back) back();
      else { this.talk.close(); this.on.say(L.f.title, noteOf(L.e)); }
    };
    this.view(w, s.say, s.pick ? s.pick.map((c) => ({ label: c.label, pick: () => { L.e.flags.push(c.flag); this.view(w, c.answer, [{ label: 'Go on', pick: go }], 'Not now'); } })) : [{ label: 'Go on', pick: go }], 'Not now');
  }
  private offer(w: Person, f: Favour, back?: () => void) {
    this.view(w, (f.steps.some((s) => s.do === 'drive' || s.do === 'race') ? this.on.gossip(this.seed + f.id.length) : '') + f.ask, [{ label: 'I will do it', note: cr(f.pay), pick: () => { this.accept(f); this.view(w, f.yes, back ? [{ label: 'About something else', pick: back }] : [], 'On my way'); } }], 'Not today');
  }
  private counter(v: Venue, line: string) {
    const w = v.who, S = SCRIPT[v.trade], back = () => this.counter(v, this.idle(v)), o: TalkOption[] = [], f = this.asking.find((q) => q.from === v.trade);
    for (const L of this.live) {
      const s = L.f.steps[L.step]!;
      if (s.do === 'talk' && (s.to === 'giver' ? this.giver(L.f).id : `q:${s.to}`) === w.id) o.push({ label: `I am here about ${lower(L.f.title)}`, note: 'Favour', pick: () => this.talkOf(w, L.f.id, back) });
    }
    if (f) o.push({ label: 'You look as if something is the matter', note: 'Favour', pick: () => this.offer(w, f, back) });
    if (S.wares.length > 2) o.push({ label: v.trade === 'den' ? 'What do you not have?' : 'Show me what you have', pick: () => this.shop(v, this.idle(v)) });
    else for (const g of S.wares) o.push(this.ware(v, g, (l) => this.counter(v, l)));
    if (v.trade === 'den') o.push(...this.fence(v));
    if (v.trade === 'night') o.push({ label: 'Cut the cards', note: cr(CUT), off: this.deals.p.credits < CUT ? 'Not enough credits' : undefined, pick: () => this.counter(v, this.cards()) });
    if ((v.trade === 'bar' || v.trade === 'night' || v.trade === 'hall') && !this.knows) o.push({ label: 'Where would I buy something I should not?', pick: () => { this.learn(); this.counter(v, v.trade === 'hall' ? 'I am a clerk. I could not possibly say. I could possibly look at the back of the square, and at a sign, and raise one eyebrow. There.' : `There is a door round the back that says “${this.venue('den')!.sign}”. It has never been that. Do not say I sent you. They will know.`); } });
    if (v.trade === 'bar' || v.trade === 'night') o.push({ label: 'Seen anything strange out there?', pick: () => this.counter(v, this.on.odd() ?? 'Nothing you have not already walked about in, by all accounts.') });
    for (const [q, a] of S.asks) o.push({ label: q, pick: () => this.counter(v, a) });
    this.view(w, line, o.slice(0, 8));
  }
  private learn() { if (!this.knows) { this.p.dens.push(this.key); this.on.say('Black market found', 'It is in your Places list. Press N.'); this.on.save(); } }
  private idle(v: Venue) { const h = ['Anything else?', 'What else can I do for you?', 'Take your time.', 'Go on.']; return h[(this.chats.get(v.who.id) ?? 0) % h.length]!; }
  private shop(v: Venue, line: string) {
    this.view(v.who, line, [...SCRIPT[v.trade].wares.map((g) => this.ware(v, g, (l) => this.shop(v, l))), { label: 'Something else', pick: () => this.counter(v, this.idle(v)) }]);
  }
  private ware(v: Venue, g: Ware, again: (line: string) => void): TalkOption {
    const P = this.deals.p, id = `${this.key}${g.id}`, s = this.shelf.get(id), out = !!g.cargo && !!s && P.clock - s.t < RESTOCK && s.n >= SHELF;
    const off = P.credits < g.cost ? 'Not enough credits' : out ? 'Sold out for now' : g.cargo && this.deals.freeFor(GOOD[g.cargo[0]]!) < g.cargo[1] ? 'No room in your hold' : undefined;
    return { label: g.name, note: g.cost ? `${cr(g.cost)}. ${g.note}` : g.note, off, pick: () => {
      let line = g.line;
      if (g.heal && !this.on.mend()) return again('There is nothing wrong with you that I can charge for. Off you go.');
      P.credits -= g.cost;
      if (g.cargo) {
        this.deals.stow(...g.cargo);
        P.cargo[g.cargo[0]]!.paid += g.cost;
        this.shelf.set(id, s && P.clock - s.t < RESTOCK ? { n: s.n + 1, t: s.t } : { n: 1, t: P.clock });
      }
      if (g.scarf) P.town.scarf = g.id === 's-clay' ? null : g.scarf;
      if (g.coat) P.town.coat = g.id === 'c-field' ? null : g.coat;
      if (g.scarf || g.coat) this.on.dress();
      if (g.cheer) this.deals.regard(this.faction, g.cheer);
      if (g.tip === 'lore') line = LORE[Math.floor(Math.random() * LORE.length)]!;
      if (g.tip === 'price') line = this.rumour();
      if (g.id === 'car') { const d = this.door(v.trade)!, side = V().copy(d.pos).normalize().cross(d.look).normalize(); this.on.bring(d.pos.clone().addScaledVector(side, 5.5).addScaledVector(d.look, -1), side.negate()); }
      this.on.save();
      this.on.blip();
      again(line);
    } };
  }
  /** Whoever keeps the back door also takes things off people's hands, for a little less than they ask. */
  private fence(v: Venue): TalkOption[] {
    const P = this.deals.p;
    return SCRIPT.den.wares.flatMap((g) => {
      const id = g.cargo![0], c = P.cargo[id], n = c?.n ?? 0, pay = Math.round(g.cost * 0.88) * n;
      return n ? [{ label: `Take ${n} ${n === 1 ? 'unit' : 'units'} of ${GOOD[id]!.name.toLowerCase()} off me`, note: cr(pay), pick: () => { delete P.cargo[id]; this.deals.earn(pay); this.on.save(); this.on.blip(); this.counter(v, 'I never saw these. Neither did you. Here is some money for nothing in particular.'); } }] : [];
    }).slice(0, 2);
  }
  private cards(): string {
    const P = this.deals.p, name = (n: number) => (n === 14 ? 'an ace' : n === 13 ? 'a king' : n === 12 ? 'a queen' : n === 11 ? 'a knave' : n === 8 ? 'an eight' : `a ${['', '', 'two', 'three', 'four', 'five', 'six', 'seven', '', 'nine', 'ten'][n]}`);
    const you = 2 + Math.floor(Math.random() * 13), them = 2 + Math.floor(Math.random() * 13);
    P.credits -= CUT;
    if (you > them) this.deals.earn(CUT * 2);
    else if (you === them) this.deals.earn(CUT);
    this.on.blip();
    return `You turn over ${name(you)}. The house turns over ${name(them)}. ${you > them ? `${cr(CUT)} to you. Do not look so surprised, dear, it spoils the effect.` : you === them ? 'Well. Now we both have to keep our money and talk to each other.' : 'Mine, I think. You have a lovely face for this. It tells me everything.'}`;
  }
  /** Something true about prices, from somebody who has just been bought a drink. */
  private rumour(): string {
    const from = this.deals.port ?? this.deals.local[0], clock = this.deals.p.clock;
    let best: { good: string; port: string; star: string; gain: number; far: number } | null = null;
    if (from) for (const n of this.deals.neighbours.slice(0, 6)) for (const q of n.ports) for (const g of GOODS) {
      if (g.kind === 'hot' || !trades(from, g) || !trades(q, g)) continue;
      const gain = quote(q, g, 1, false, clock) - quote(from, g, 1, true, clock);
      if (!best || gain > best.gain) best = { good: g.name.toLowerCase(), port: q.name, star: n.star.name, gain, far: n.ly };
    }
    return best && best.gain > 5 ? `You did not hear this from me. Buy ${best.good} here and take it to ${best.port}, at ${best.star}, ${best.far.toFixed(0)} light years out. ${cr(best.gain)} clear on every unit, until everybody else has heard it too.` : 'Nothing worth flying for today. That is a tip as well, if you think about it.';
  }
}
const CUT = 50;
const cap = (s: string) => s[0]!.toUpperCase() + s.slice(1), lower = (s: string) => s[0]!.toLowerCase() + s.slice(1);
const far = (d: number) => (d < 950 ? `${Math.round(d)} m` : `${(d / 1000).toFixed(1)} km`);

/** Small things that have been mislaid. */
function trinket(what: string, rng: Rng): Kit {
  const k = new Kit();
  if (what === 'snail') {
    const c = rng.pick([[0.42, 0.2, 0.06], [0.1, 0.24, 0.3], [0.4, 0.1, 0.16]] as [number, number, number][]);
    k.mat([0.34, 0.27, 0.16], K.leaf).at(0, 0, 0, () => { k.rod([0, 0.05, -0.2], [0, 0.06, 0.2], 0.055, 8, 0.05, true); k.rod([0, 0.07, 0.17], [0, 0.17, 0.25], 0.045, 8, 0.04, true); for (const e of [-1, 1]) { k.rod([e * 0.02, 0.18, 0.26], [e * 0.05, 0.28, 0.29], 0.008, 4); k.ball(e * 0.05, 0.285, 0.29, 0.014, 6); } });
    k.mat(c, K.metal).ball(0, 0.19, -0.05, 0.145, 14); k.mat([c[0] * 1.5, c[1] * 1.5, c[2] * 1.5], K.metal); for (const e of [-1, 1]) k.at(e * 0.1, 0.19, -0.05, () => k.lathe([[0.1, 0], [0.07, 0.05], [0, 0.06]], 14), 0, 0, -e * Math.PI / 2);
    k.glow([1, 0.8, 0.45], 1.5).ball(0, 0.35, -0.05, 0.02, 6);
  } else if (what === 'page') k.mat([0.6, 0.57, 0.48], K.leaf).at(0, 0.02, 0, () => { k.quad([-0.15, 0, 0.21], [0.15, 0.05, 0.21], [0.15, 0.02, -0.21], [-0.15, 0.07, -0.21]); k.quad([0.15, 0.049, 0.21], [-0.15, -0.001, 0.21], [-0.15, 0.069, -0.21], [0.15, 0.019, -0.21]); }, rng.range(0, 6));
  else { k.mat([0.42, 0.12, 0.05], K.metal).lathe([[0.14, 0], [0.14, 0.26], [0.12, 0.28], [0, 0.285]], 18); k.mat([0.55, 0.5, 0.36], K.metal).lathe([[0.143, 0.07], [0.143, 0.2]], 18); }
  return k;
}

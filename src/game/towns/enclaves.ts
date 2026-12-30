import * as THREE from 'three';
import { smoothstep } from '../../core/math';
import { Rng, hash32 } from '../../core/rng';
import { SlowWork } from '../../render/life-mesh';
import type { PlanetBody } from '../../render/planet';
import { Seat } from '../../render/seat';
import { Kit } from '../../render/stationkit';
import { thingMat } from '../../render/things';
import { Dial } from '../../ui/dial';
import type { CityLayout } from '../../universe/citylayout';
import { HARM, LIFE, called, kinSave, minded, namesOf, quarterKey, regardOf, type CustomId, type Resident, type TownPlace } from '../../universe/enclave-life';
import { gathering } from '../../universe/enclave/home-life';
import { ITEM } from '../../universe/items';
import { PEOPLES, kinCast, kinOf } from '../../universe/peoples';
import { placesAt } from '../../universe/townplaces';
import type { Act, Ctx, Layer, Sight } from '../field';
import type { Guest, People } from '../people';
import { risen } from './enclave-boons';
import { Boosts } from './enclave-boosts';
import { customFor, Lanterns, type Custom } from './enclave-customs';
import { KinErrands, far } from './enclave-errands';
import { Ground, pitch, type Spot } from './enclave-ground';
import { KinTalk, type Host } from './enclave-talk';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), tmp = V(), tmb = V(), up = V();
/** Metres from its edge a quarter's people come out, and go in again; how high over it is too high; seconds before its name is worth saying again, and before a custom is worth a present again. */
const BUILD = 150, DROP = 300, HIGH = 260, AGAIN = 600, REST = 900;
interface Stand { q: Resident; s: Spot; pos: THREE.Vector3; face: THREE.Vector3; id: string }

const rimOf = (L: CityLayout, p: TownPlace) => { const [f, x, y] = p.key.split('-').map(Number) as [number, number, number]; return ((p.r ?? 1) + 0.5) * (L.fetch(f, x, y)?.lu ?? 150); };

/** One quarter, with everybody at their places. */
class Quarter {
  readonly key: string; readonly seed: number; readonly rim: number; readonly heart = V(); readonly host: Host;
  stands: Stand[] = []; custom: Custom | null = null; ready = false; greeted = false;
  private group = new THREE.Group(); private geo: THREE.BufferGeometry | null = null; private lamps: PlanetBody['lamps'] = [];
  /** Counters and uprights, in the axes of `home`: boxes turned by `a`. */
  private solids: { x: number; z: number; a: number; hx: number; hz: number; h: number }[] = [];
  private home: Seat | null = null;
  /** Hurts already held against the player. */ private held = new Set<string>();
  constructor(readonly at: TownPlace, readonly L: CityLayout, private body: PlanetBody, private c: Ctx, private on: { round(q: Quarter, n: number): Seat[]; dial(): Dial; talk: KinTalk; harm(q: Quarter, by: number): void }) {
    const [face, cx, cy] = at.key.split('-').map(Number) as [number, number, number], o = L.fetch(face, cx, cy)!;
    this.key = quarterKey(c.star, body.def.id, { face, cx, cy }); this.seed = hash32(body.def.seed, o.key, 0x6b17); this.rim = rimOf(L, at);
    this.heart.set(...at.dir).multiplyScalar(body.def.radius + o.ground);
    const T = at.site; this.host = { P: PEOPLES[at.people!], key: this.key, seed: this.seed, names: {}, L, town: { name: T?.name ?? body.def.name, key: T ? `c${body.def.id}-${T.index}` : `p${body.def.id}` }, heart: this.heart };
    this.name();
  }
  private get k() { return kinSave(this.c.deals.p); }
  get P() { return this.host.P; }
  private lost(role: string) { return this.k.lost[`${this.key}/${role}`] ?? 0; }
  private name() { this.host.names = namesOf(this.P.id, this.seed, (r) => this.lost(r)); }

  *build(): Generator<void, void> {
    const { L, body, P } = this, [face, cx, cy] = this.at.key.split('-').map(Number) as [number, number, number], rng = new Rng(this.seed), R = this.at.r ?? 1;
    const near: [number, number][] = [[0, 0]]; for (let i = -R; i <= R; i++) for (let j = -R; j <= R; j++) if (i || j) near.push([i, j]); near.sort((a, b) => Math.hypot(...a) - Math.hypot(...b));
    const grounds: Ground[] = []; const ground = (n: number) => { const [i, j] = near[n]!, o = L.fetch(face, cx + i, cy + j); return o && o.zone?.enclave?.cx === cx && o.zone.enclave.cy === cy ? (grounds[n] ??= new Ground(L, o, body)) : null; };
    yield;
    // They have a place where they get together, which is kept for that. After it the custom has first pick of the open ground, the heart before anywhere else.
    const H0 = ground(0), g0 = H0 && gathering(H0.o, H0.fits, P.id); if (g0) H0!.take(g0.x, g0.z, g0.r); yield;
    let S: Seat | null = null, G0: Ground | null = null; const at0 = V();
    find: for (const r of [4.4, 3.4]) for (let n = 0; n < Math.min(9, near.length); n++) {
      const G = ground(n); yield; if (!G) continue;
      const p = yield* G.room(r, rng, n ? 0 : 1); if (!p) continue;
      const ways = ([[0, 1], [1, 0], [0, -1], [-1, 0]] as const).map(([x, z]) => ({ x, z, k: [5.5, 7.5, 9.5].filter((d) => G.clear(p.x + x * d, p.z + z * d, 1)).length })).sort((a, b) => b.k - a.k)[0]!;
      S = G.seat(p.x, p.z, ways.x, ways.z); G.take(p.x, p.z, r + 0.4); G.take(p.x + ways.x * (r + 1.2), p.z + ways.z * (r + 1.2), 1.4); G0 = G; at0.copy(S.origin); break find;
    }
    yield;
    if (S) { this.custom = customFor(LIFE[P.id].custom.id, S, this.play()); body.group.add(this.custom.group); yield* this.custom.build(); yield; }
    // Everybody at the heart who fits there, and the rest round the corner.
    const got = new Map<string, { G: Ground; s: Spot }>();
    for (let n = 0; n < Math.min(9, near.length); n++) { const left = LIFE[P.id].residents.filter((q) => !got.has(q.id)); if (!left.length) break; const G = ground(n); yield; if (G) for (const [id, s] of yield* G.places(left, rng)) got.set(id, { G, s }); }
    const c0 = grounds[0] ?? G0; if (!c0) { this.ready = true; return; }
    const o = c0.o, H = (this.home = c0.seat((o.lot[0] + o.lot[1]) / 2, (o.lot[2] + o.lot[3]) / 2, 0, 1)), kit = new Kit();
    for (const q of LIFE[P.id].residents) {
      const g = got.get(q.id); if (!g) continue;
      const { G, s } = g, pos = G.point(s.x, s.z), dir = G.way(s.fx, s.fz, pos); this.stands.push({ q, s, pos, face: dir, id: '' });
      if (!s.fit && q.shop) {
        const p = H.local(pos, V()), d = H.dirLocal(dir, V()), a = Math.atan2(d.x, d.z);
        kit.at(p.x, p.y, p.z, () => pitch(kit, P, q, this.seed), a); this.solids.push({ x: p.x + Math.sin(a) * 0.72, z: p.z + Math.cos(a) * 0.72, a, hx: 1.2, hz: 0.3, h: p.y + 0.95 });
        const l = P.light[0]!; this.lamps.push({ pos: pos.clone().addScaledVector(dir, 0.9).setLength(pos.length() + 2), rgb: [l[0] * 1.6, l[1] * 1.6, l[2] * 1.6], reach: 8 });
      }
      yield;
    }
    if (kit.nv) { this.geo = kit.build(); const m = new THREE.Mesh(this.geo, thingMat(this.c.world, body.lit).mat); m.castShadow = m.receiveShadow = true; this.group.add(m); this.group.position.copy(H.origin); this.group.quaternion.copy(H.quat); body.group.add(this.group); }
    if (S) { const l = P.light[1 % P.light.length]!; this.lamps.push({ pos: S.global(0, 2.4, 1.5, V()), rgb: [l[0] * 1.8, l[1] * 1.8, l[2] * 1.8], reach: 10 }); }
    body.lamps.push(...this.lamps); this.ready = true;
  }
  /** Who is standing here just now, for whoever draws people. New each time the streets are. */
  guests(): Guest[] {
    this.name(); this.held.clear();
    const P = this.P;
    return this.stands.map(({ q, s, pos, face }, i) => {
      const id = (this.stands[i]!.id = `kin:${this.key}:${q.id}:${this.lost(q.id)}`), r = new Rng(hash32(this.seed, i, this.lost(q.id)));
      return { id, name: this.host.names[q.id]!, note: q.job, look: { cast: kinCast(P.id), scale: r.range(0.95, 1.05), cloth: P.cloth[q.cloth % P.cloth.length]!, trim: P.cloth[(q.cloth + 1) % P.cloth.length]!, seed: r.seed() }, post: { pos, face, front: pos.clone().addScaledVector(face, s.gap) }, reach: Math.max(2.9, s.gap + 1.5), meet: () => this.on.talk.meet(this.host, q.id) };
    });
  }
  /** Ground that is spoken for: whoever else is out keeps clear of it. */
  claims() { return [...this.stands.flatMap(({ pos, face, s }) => [{ p: pos, r: 1.3 }, { p: pos.clone().addScaledVector(face, s.gap), r: 1.1 }]), ...(this.custom ? [{ p: this.custom.S.origin.clone(), r: 5.2 }] : [])]; }
  private play() {
    const q = this, c = this.c, elder = LIFE[this.P.id].residents.find((r) => r.elder)!;
    return {
      c, P: this.P, body: this.body, key: this.key, seed: this.seed, mat: thingMat(c.world, this.body.lit).mat, get dial() { return q.on.dial(); }, kin: () => this.k, clock: () => c.deals.p.clock,
      night: () => 1 - smoothstep(-0.12, 0.05, up.copy(this.heart).normalize().applyQuaternion(this.body.quat).dot(this.body.sunDir)),
      round: (n: number) => this.on.round(this, n), minded: (by: number) => { minded(this.k, this.P.id, by); }, save: () => c.deals.earn(0), says: (line: string) => c.shout(this.host.names[elder.id]!, line),
      won: (id: CustomId, line: string, gift: Record<string, number>) => {
        const key = `won:${this.key}`, now = c.deals.p.clock, again = now - (this.k.last[key] ?? -1e9) < REST; c.audio.discover(); c.shout(this.host.names[elder.id]!, line);
        if (!again || id === 'garden') { for (const [i, n] of Object.entries(gift)) c.pack.add(i, n); if (Object.keys(gift).length) c.say(LIFE[this.P.id].custom.name, Object.entries(gift).map(([i, n]) => `${ITEM[i]!.name}${n > 1 ? ` x${n}` : ''}`).join(', ')); }
        if (!again) { minded(this.k, this.P.id, 5); this.k.last[key] = now; }
        c.deals.earn(0);
      },
    };
  }
  /** Seen to a couple of times a second: who has been hurt since. */
  watch(P: People) {
    for (const s of this.stands) {
      const f = P.felt(s.id); if (!f || f.harm <= 0 && !f.dead) continue;
      // Once for the first wound and again as it gets worse, so that leaving somebody for dead is not the price of a shove.
      for (let n = 0; n <= Math.min(2, f.harm / 30); n++) if (!this.held.has(`${s.id}${n}`)) { this.held.add(`${s.id}${n}`); this.on.harm(this, HARM.struck); }
      if (f.dead && !this.held.has(`${s.id}!`)) { this.held.add(`${s.id}!`); this.k.lost[`${this.key}/${s.q.id}`] = this.lost(s.q.id) + 1; this.on.harm(this, HARM.killed - HARM.struck); }
    }
  }
  collide(p: THREE.Vector3, r: number) {
    const H = this.home;
    if (H && this.solids.length && H.origin.distanceToSquared(p) < 150 * 150) {
      const q = H.local(p, tmp);
      for (const s of this.solids) {
        if (q.y > s.h || q.y < s.h - 3) continue;
        const c = Math.cos(s.a), n = Math.sin(s.a), dx = q.x - s.x, dz = q.z - s.z, u = dx * c - dz * n, v = dx * n + dz * c, X = s.hx + r - Math.abs(u), Z = s.hz + r - Math.abs(v);
        if (X <= 0 || Z <= 0) continue;
        const U = X < Z ? Math.sign(u) * (s.hx + r) : u, W = X < Z ? v : Math.sign(v || 1) * (s.hz + r);
        H.global(s.x + U * c + W * n, q.y, s.z - U * n + W * c, p); H.local(p, q);
      }
    }
    const C = this.custom;
    if (C && C.solids.length && C.S.origin.distanceToSquared(p) < 100) {
      const q = C.S.local(p, tmp);
      for (const s of C.solids) { const dx = q.x - s.x, dz = q.z - s.z, d = Math.hypot(dx, dz); if (d < s.r + r && d > 1e-4 && q.y < s.h - 0.05 && q.y > -1.5) { const k = (s.r + r) / d; C.S.global(s.x + dx * k, q.y, s.z + dz * k, p); C.S.local(p, q); } }
    }
  }
  dispose() {
    this.custom?.dispose(); this.group.removeFromParent(); this.geo?.dispose();
    for (const l of this.lamps) { const i = this.body.lamps.indexOf(l); if (i >= 0) this.body.lamps.splice(i, 1); }
  }
}

/** The peoples' quarters: who is about, who keeps shop, what there is to eat, see and do. */
export class Enclaves implements Layer {
  private L: CityLayout | null = null; private places: readonly TownPlace[] = []; private q: Quarter | null = null; private work = new SlowWork();
  private wait = 0; private open = -1; private streets: People | null = null; private inside = ''; private _dial: Dial | null = null; private minding = 0; private told = 0; private seen = new WeakSet<object>();
  /** How each thought of the player when last looked at. */ private stood: Partial<Record<string, number>> = {};
  private boosts: Boosts; private asks: KinErrands; private talk: KinTalk;
  constructor(private body: PlanetBody, private c: Ctx) {
    this.boosts = new Boosts(body);
    this.asks = new KinErrands(body, c, () => thingMat(c.world, body.lit).mat, () => { this.open = -1; c.deals.earn(0); });
    this.talk = new KinTalk(c, this.asks);
  }
  private get P() { return this.c.deals.p; }
  update(dt: number, c: Ctx) {
    this.boosts.update(dt, c, this.P.kin);
    const L = c.city?.body === this.body ? c.city.layout : null;
    if (!L) { if (this.L) this.leave(); return; }
    this.L = L;
    this.work.run(2.5);
    if ((this.wait -= dt) < 0) { this.wait = 0.5; this.look(L); }
    // A count of what is under way is enough to know that something has been taken on or given up.
    if (this.open !== this.P.town.open.length) { this.open = this.P.town.open.length; this.asks.sync(L); }
    const walking = !!c.feet && !c.room;
    if (this.asks.live.length && !c.room) this.asks.update(L, c.people ? c.near : null, walking);
    const q = this.q; if (!q?.ready) return;
    // Getting to be known somewhere is worth a word, once whatever did it has been said.
    const m = this.P.kin?.mind[q.P.id] ?? 0; if (m !== this.stood[q.P.id] && !c.talk.isOpen) { if (this.stood[q.P.id] !== undefined) risen(c, q.P.id, this.stood[q.P.id]!, m); this.stood[q.P.id] = m; }
    if (c.people !== this.streets) { this.streets?.host(this, null); this.streets = c.people; c.people?.host(this, q.guests()); c.people?.street?.keepOff(q.claims()); }
    q.custom?.update(dt, walking && c.free ? q.custom.S.local(c.feet!, tmb) : null);
    if (c.people && (this.minding -= dt) < 0) { this.minding = 0.4; q.watch(c.people); this.crowd(q, c.people); }
    if (walking && !q.greeted) this.greet(q);
  }
  /** Which quarter is worth having people in, and whether the player has just come into one. */
  private look(L: CityLayout) {
    const c = this.c, R = this.body.def.radius, me = c.near, d = tmp.copy(me).normalize();
    this.places = placesAt(L, d).filter((p) => p.kind === 'enclave');
    const high = me.length() - R - this.body.heightAt(d), gap = (p: TownPlace) => tmb.set(...p.dir).distanceTo(d) * R, q = this.q;
    if (q && (gap(q.at) > q.rim + DROP || high > HIGH * 1.4)) this.drop();
    if (!this.q && high < HIGH) {
      const p = this.places.map((p) => ({ p, d: gap(p) })).sort((a, b) => a.d - b.d)[0];
      if (p && p.p.people && p.d < rimOf(L, p.p) + BUILD) { const n = (this.q = new Quarter(p.p, L, this.body, c, { round: (h, k) => this.round(h, k), dial: () => (this._dial ??= new Dial()), talk: this.talk, harm: (h, by) => this.harm(h, by) })); this.work.add(n.build()); }
    }
    const s = L.toCell(d.x, d.y, d.z), z = high < 60 ? L.brief(s.face, s.cx, s.cy)?.zone?.enclave : null, key = z ? `${z.face}-${z.cx}-${z.cy}` : '';
    if (key === this.inside) return;
    this.inside = key;
    if (!z || !c.people) return;
    if (this.q?.at.key === key) this.q.greeted = false;
    const k = kinSave(this.P), at = `name:${quarterKey(c.star, this.body.def.id, z)}`, now = this.P.clock;
    if (now - (k.last[at] ?? -1e9) < AGAIN) return;
    k.last[at] = now;
    // Thrown away before the list gets long: only the last few matter.
    const old = Object.keys(k.last); if (old.length > 80) delete k.last[old[0]!];
    c.announce(z.name, `${PEOPLES[z.people].of} quarter. Food, crafts, side jobs and ${LIFE[z.people].custom.name.replace(/^The/, 'the')}.`, 5);
  }
  private greet(q: Quarter) {
    const near = q.stands.map((s) => ({ s, d: s.pos.distanceTo(this.c.feet!) })).sort((a, b) => a.d - b.d)[0];
    if (!near || near.d > 13) return;
    q.greeted = true;
    if (this.streets?.felt(near.s.id)) return;
    this.c.shout(q.host.names[near.s.q.id]!, called(LIFE[q.P.id].greet[regardOf(kinSave(this.P).mind[q.P.id] ?? 0)], q.host.names));
  }
  /** Passers-by of the same people, hurt within sight of their own doors. */
  private crowd(q: Quarter, P: People) {
    for (const s of P.street?.people ?? []) {
      if (!s.hit || !(s.hit.harm > 0 || s.hit.dead) || this.seen.has(s)) continue;
      this.seen.add(s); const of = kinOf(s.cast);
      if ((!of || of === q.P.id) && s.p.distanceTo(q.heart) < q.rim * 1.2) this.harm(q, HARM.crowd);
    }
  }
  /** Killing one of them shuts the quarter, whatever the player was to them before. */
  private harm(q: Quarter, by: number) {
    const k = kinSave(this.P), was = regardOf(k.mind[q.P.id] ?? 0), now = regardOf(minded(k, q.P.id, by <= HARM.killed - HARM.struck ? Math.min(by, -31 - (k.mind[q.P.id] ?? 0)) : by)), t = this.c.time;
    if (now === 'shut' && was !== 'shut') this.c.say(`The ${q.P.name} will not deal with you`, 'You hurt somebody in their quarter. Pay their elder to make amends', true);
    else if (t - this.told > 6) { this.told = t; this.c.say(`The ${q.P.name} saw that`, 'They think less of you for it', true); }
    q.custom?.stop(); this.c.deals.earn(0);
  }
  /** Places for the lanterns: out along the pavements, in the order one would come by them. */
  private round(q: Quarter, n: number): Seat[] {
    const L = q.L, R = this.body.def.radius, u = up.copy(q.heart).normalize().clone(), rng = new Rng(hash32(q.seed, 0x1a7)), all = L.walks(u.x, u.y, u.z, q.rim * 1.1, 140), out: { p: THREE.Vector3; a: number }[] = [];
    const e = V(0, 1, 0).cross(u).normalize(), f = V().copy(u).cross(e);
    for (let gap = q.rim * 0.7; gap > 9 && out.length < n; gap *= 0.7) for (let i = 0; i < 160 && out.length < n && all.length; i++) {
      const w = rng.pick(all), p = V(...w.dir).multiplyScalar(R + w.h).addScaledVector(V(...w.along), rng.range(0.15, 0.85) * w.length).normalize();
      p.multiplyScalar(R + Math.max(this.body.heightAt(p), L.roof(p.x, p.y, p.z)));
      const d = p.distanceTo(q.heart); if (d > q.rim * 1.05 || d < 14 || out.some((o) => o.p.distanceTo(p) < gap)) continue;
      const r = V().copy(p).sub(q.heart); out.push({ p, a: Math.atan2(r.dot(f), r.dot(e)) });
    }
    return out.sort((a, b) => a.a - b.a).map(({ p }) => new Seat(this.body, V().copy(p).normalize(), p.length() - R, 0));
  }

  acts(feet: THREE.Vector3): Act[] {
    if (!this.L || this.c.room) return [];
    const C = this.q?.ready ? this.q.custom : null, d = C ? C.S.origin.distanceTo(feet) : Infinity;
    return [...(C && (d < 14 || (C.playing && C instanceof Lanterns)) && regardOf(this.mind) !== 'shut' ? C.acts(C.S.local(feet, V())) : []), ...(this.asks.live.length ? this.asks.acts(this.L) : [])];
  }
  private get mind() { return this.q ? this.P.kin?.mind[this.q.P.id] ?? 0 : 0; }
  sights(feet: THREE.Vector3): Sight[] {
    const out: Sight[] = [], q = this.q, over = (p: THREE.Vector3, h: number) => p.clone().setLength(p.length() + h), busy = new Set(this.asks.live.flatMap((l) => { const s = l.f.steps[l.step]!; return s.do === 'talk' || s.do === 'bring' ? [`${l.e.at}/${s.to === 'giver' ? l.f.from : s.to}`] : []; }));
    if (!this.L || this.c.room) return out;
    for (const p of this.places) {
      const at = V(...p.dir).multiplyScalar(feet.length()), d = at.distanceTo(feet);
      if (d < 900 && d > (q?.at.key === p.key && q.ready ? 70 : 25)) out.push({ key: `kin:${p.key}`, pos: over(at, 14 + d * 0.02), label: p.name, sub: `${p.sub}, ${far(d)}`, css: '#ffb3c4', edge: d < 320 });
    }
    if (q?.ready) {
      const shut = regardOf(this.mind) === 'shut', lamps = q.custom instanceof Lanterns ? q.custom.left : [];
      for (const s of q.stands) {
        const d = s.pos.distanceTo(feet), wish = !!this.talk.asking(q.host, s.q.id); if (d < 2.8 || d > (wish ? 110 : 60) || lamps.length || busy.has(`${q.key}/${s.q.id}`) || this.streets?.felt(s.id)) continue;
        out.push({ key: s.id, pos: over(s.pos, s.s.fit ? 2.2 : s.q.shop ? 2.75 : 2.2), label: wish ? `${q.host.names[s.q.id]} has a job for you` : s.q.shop ?? q.host.names[s.q.id]!, sub: shut ? 'Will not deal with you' : s.q.shop && !wish ? `${q.host.names[s.q.id]}, ${s.q.job.toLowerCase()}` : s.q.job });
      }
      const C = q.custom, d = C ? C.S.origin.distanceTo(feet) : 0;
      if (C && !C.playing && d > 4.5 && d < 110) { const u = LIFE[q.P.id].custom; out.push({ key: 'kin:custom', pos: over(C.S.origin, 3.6), label: u.name, sub: d < 40 ? u.line : far(d), css: '#ffb3c4' }); }
      lamps.forEach((p, i) => { const d = p.distanceTo(feet); out.push({ key: `kin:lamp${i}`, pos: over(p, 1.9), label: 'Lamp', sub: far(d), job: true, edge: true }); });
    }
    out.push(...this.asks.sights(feet, (at, role) => { const s = q?.ready && q.key === at ? q.stands.find((x) => x.q.id === role) : null; return s ? { pos: s.pos, name: q!.host.names[role]! } : null; }));
    return out;
  }
  goal() { return this.L && this.asks.live.length ? this.asks.goal(this.c.near) : null; }
  collide(p: THREE.Vector3, r: number) { if (this.q?.ready) this.q.collide(p, r); }

  private drop() { this.work.clear(); this.streets?.host(this, null); this.streets?.street?.keepOff([]); this.streets = null; this.q?.dispose(); this.q = null; }
  private leave() { this.drop(); this.asks.clear(); this.places = []; this.inside = ''; this.open = -1; this.L = null; }
  dispose() { this.leave(); this.boosts.dispose(); this._dial?.dispose(); this._dial = null; }
}

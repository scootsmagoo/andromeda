import * as THREE from 'three';
import { clamp, lerp } from '../../core/math';
import { hash32 } from '../../core/rng';
import { spend } from '../../core/spare';
import { openMaterial } from '../../render/openkit';
import { HIGH, POSTS, bank, furniture, pave, pierKit, postKit, railKit, roadMaterial, spans, type Post } from '../../render/outskirts-road';
import type { PlanetBody } from '../../render/planet';
import { Floating, Glints, Kit, hullUniforms, livery } from '../../render/stationkit';
import { FACTIONS } from '../../universe/civ';
import { LAND_KINDS, type Country, STEP, onLeg, type LandKind, type Leg, type Lot } from '../../universe/outskirts';
import type { Quarry } from '../munitions';
import { spotKey, type Act, type Ctx, type Layer, type Sight } from '../field';
import { countryOf } from '../countryside';
import { spotOf } from '../../universe/countryfind';
import type { Spot } from '../../universe/finder';
import { LandPlace, LotPlace, asSite, type Host } from './outskirts-lot';
import { Hamlet, Stray, WayStation, takerOf, troubleOf } from './outskirts-hamlet';
import { moonful } from './outskirts-moons';
import { Traffic } from './outskirts-traffic';
import { wonder } from './outskirts-wonders';

type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), a = V(), one = V(1, 1, 1);

/** How far off a stretch of road is laid, and when it is taken up again; and the same for what stands beside it, from its edge. */
const LAY = 2600, LIFT = 3600, BUILD = 620, DROP = 900, TALL = 1500, MARKS = 3, NOTICE = 3400;
/** Seen from a long way off, and so built from a long way off. */
const HIGHS: ReadonlySet<string> = new Set(['wind', 'relay', 'driver', 'harvester', 'hulks']);
/** What each is, in two words, once anybody has seen it. */
const ONE: Record<Lot['kind'], string> = { farm: 'Farm', glass: 'Glasshouses', wind: 'Wind turbines', solar: 'Solar field', quarry: 'Quarry', hulks: 'Breakers’ yard', yard: 'Container yard', vines: 'Vineyard', villa: 'Villa', relay: 'Relay mast', wayside: 'Wayside shrine', scopes: 'Observatory', stop: 'Way station', hamlet: 'Hamlet', icerig: 'Ice rig', tubes: 'Lava tube colony', harvester: 'Helium harvester', landing: 'First landing', driver: 'Mass driver', crystals: 'Crystal forest', dunes: 'Singing dunes', waves: 'Frozen waves', leap: 'Leaping course', jets: 'Ice jets', strike: 'Fresh crater' };
const INK = { road: '#ffd9a0', wild: '#b9e4ff', job: '#ffe27a' };

/** One stretch of road, drawn: the ribbon, its posts, and whatever carries it over a dip. */
class Stretch {
  mesh: THREE.Mesh | null = null; posts: Post[] = []; private rest: THREE.InstancedMesh[] = []; up: boolean[]; plots: PlanetBody['cleared'] = []; bared = false;
  constructor(readonly leg: Leg, readonly id: string) { this.up = spans(leg); }
  *raise(body: PlanetBody, mat: THREE.Material, iron: THREE.Material, kit: { post: THREE.BufferGeometry; rail: THREE.BufferGeometry; pier(half: number): THREE.BufferGeometry }): Generator<void, void> {
    const l = this.leg, it = pave(l, body); let n = it.next(); while (!n.done) { yield; n = it.next(); }
    const m = new THREE.Mesh(n.value, mat); m.position.copy(l.mid); m.receiveShadow = true; body.group.add(m); this.mesh = m; yield;
    const f = furniture(l, body.def.radius), M = new THREE.Matrix4(), many = (g: THREE.BufferGeometry, list: readonly { pos: V3; q: THREE.Quaternion; h?: number }[], sun: boolean) => { if (!list.length) return; const s = new THREE.InstancedMesh(g, iron, list.length); s.position.copy(l.mid); list.forEach((p, i) => s.setMatrixAt(i, M.compose(a.copy(p.pos).sub(l.mid), p.q, p.h ? V(1, p.h, 1) : one))); s.castShadow = sun; s.receiveShadow = true; s.boundingSphere = new THREE.Sphere(V(), l.reach + 30); body.group.add(s); this.rest.push(s); };
    many(kit.post, f.posts, false); many(kit.rail, f.rails, true); many(kit.pier(l.road.half), f.piers, true); this.posts = f.posts;
    for (let i = 1; i < l.dir.length; i += 3) if (!this.up[i]) this.plots.push({ pos: V().copy(l.dir[i]!).multiplyScalar(body.def.radius + l.bed[i]!), r: Math.hypot(l.road.half + 1.6, STEP * 1.5) + 0.6 });
  }
  show(on: boolean) { if (this.mesh) this.mesh.visible = on; for (const m of this.rest) m.visible = on; }
  /** Posts and rails are more than anybody sees from two kilometres. */
  trim(near: boolean) { for (const m of this.rest) m.visible = near; }
  dispose(body: PlanetBody) { if (this.mesh) { this.mesh.geometry.dispose(); body.group.remove(this.mesh); } for (const m of this.rest) { body.group.remove(m); m.dispose(); } this.rest = []; }
}

/** Between the towns: roads, farms, works, way stations and hamlets; and on worlds without a town, whatever it is that makes that one worth the trip. */
export class Outskirts implements Layer, Host {
  country!: Country; private open = false; private ready = false; private wait = 0; private high = 1e9;
  private roads = new Map<string, Stretch>(); private laying: { s: Stretch; it: Generator<void, void> } | null = null; private lots = new Map<string, LotPlace>(); private near2: Lot[] = []; private scanning: Generator<void, Lot[]> | null = null; private from = V(9); private stale = true;
  private mat: THREE.MeshStandardMaterial | null = null; private iron: THREE.MeshStandardMaterial | null = null; private dim = { value: 0.3 }; private u: ReturnType<typeof hullUniforms> | null = null; private kits: { post: THREE.BufferGeometry; rail: THREE.BufferGeometry; pier(half: number): THREE.BufferGeometry } | null = null; private bin: { dispose(): void }[] = [];
  private glints: Glints | null = null; private float: Floating | null = null; private anchor = V(); private mid = V();
  constructor(private body: PlanetBody, private c: Ctx) {}
  get dirt() { return this.mat; }
  private get R() { return this.body.def.radius; }

  // ---- Coming and going

  update(dt: number, c: Ctx) {
    const b = this.body; if (!b.terrain) return; this.wait -= dt;
    if (this.wait <= 0) { this.wait = 0.5; const u = V().copy(c.near).normalize(); this.high = c.near.length() - this.R - Math.max(0, b.heightAt(u)); if (!this.open && this.high < 14e3) { this.open = true; this.stale = true; this.country = countryOf(b); return; } if (this.ready && this.country.live) this.look(u); }
    if (!this.open || !this.country.live) return; if (!this.ready) { spend(2.5, () => (this.ready = !!this.country.survey.next().done)); return; }
    if (this.scanning) spend(2.5, () => { const n = this.scanning!.next(); if (!n.done) return false; this.near2 = n.value; this.scanning = null; this.errand(); return true; });
    else if (this.laying) spend(3, () => { const n = this.laying!.it.next(); if (!n.done) return false; this.laying = null; return true; });
    for (const l of [...this.lots.values()]) l.update(dt, c);
    if (this.roads.size && this.kits) { this.wheels ??= new Traffic(b, c, this.country, this.iron!, this.whole, livery(this.flag()).main, livery(this.flag()).trim); this.wheels.update(dt, [...this.roads.values()].map((s) => s.leg), this.near2, this.high); }
    this.shine();
  }
  /** Whoever is on the road just now. */ private wheels: Traffic | null = null;
  private flag() { const f = this.body.terrain!.cities[0]; return f ? FACTIONS[f.faction] ?? null : null; }
  /** What is within reach now, what no longer is. Twice a second. */
  private look(dir: V3) {
    const c = this.c, R = this.R, near = (d: V3) => d.distanceTo(dir) * R;
    if (this.high > 9e3) { this.clear(); this.near2 = []; this.stale = true; return; }
    if (!this.scanning && (this.stale || this.from.distanceTo(dir) * R > 260)) { this.from.copy(dir); this.stale = false; this.scanning = this.country.scan(this.from, NOTICE + 900); }
    const reach = LAY + Math.min(2500, this.high); if (!this.laying) {
      let best: { id: string; leg: Leg; d: number } | null = null;
      for (const { road, k } of this.country.legsNear(dir, reach)) { const id = `${road.id}/${k}`; if (this.roads.has(id)) continue; const leg = this.country.leg(road, k); if (!leg) continue; const d = near(V().copy(leg.mid).normalize()) - leg.reach; if (d < reach && (!best || d < best.d)) best = { id, leg, d }; }
      if (best) { this.kit(); const s = new Stretch(best.leg, best.id); this.roads.set(best.id, s); this.laying = { s, it: s.raise(this.body, this.mat!, this.iron!, this.kits!) }; this.wait = 0.12; }
    }
    for (const [id, s] of this.roads) { const d = near(a.copy(s.leg.mid).normalize()) - s.leg.reach; if (d > LIFT + Math.min(2500, this.high)) { if (this.laying?.s === s) this.laying = null; this.unbare(s); s.dispose(this.body); this.roads.delete(id); } else { s.trim(d < 1100 && this.high < 2500); if (d < 420 && this.high < 500) this.bare(s); else if (d > 700) this.unbare(s); } }
    if (this.high < 900) for (const l of this.near2) { const d = near(l.dir); if (this.lots.has(l.id) || d > (HIGHS.has(l.kind) ? TALL : BUILD) + l.radius) continue; if (this.lots.size > 5) break; this.lots.set(l.id, this.make(l)); break; }
    for (const [id, p] of this.lots) { if ((p as { busy?: boolean }).busy) continue; const d = near(p.lot.dir); if (this.high > 1600 || d > (HIGHS.has(p.lot.kind) ? TALL + 400 : DROP) + p.lot.radius || (p instanceof Stray && !this.strays.has(p.lot.id) && d > 60)) { c.touch.loose.clear(p); p.dispose(); this.lots.delete(id); } }
  }
  private make(l: Lot): LotPlace {
    this.kit(); const b = this.body, c = this.c, of = this.strays.get(l.id); if (of) return new Stray(l, b, c, this, of);
    if (l.kind === 'hamlet') return new Hamlet(l, b, c, this, this.country.around(l.dir, NOTICE)); if (l.kind === 'stop') return new WayStation(l, b, c, this);
    return LAND_KINDS.includes(l.kind as LandKind) ? new LandPlace(l, b, c, this) : moonful(l, b, c, this) ?? wonder(l, b, c, this);
  }
  private whole = (k: Kit) => { const g = k.build(), n = new Float32Array(k.nv * 4); for (let i = 3; i < n.length; i += 4) n[i] = 1; g.setAttribute('aTorn', new THREE.BufferAttribute(n, 4)); this.bin.push(g); return g; };
  private kit() {
    if (this.kits) return; const w = this.c.world, b = this.body, whole = this.whole;
    this.mat = roadMaterial(b, w.tex.detail, this.dim); this.u = hullUniforms(w.tex.detail, livery(this.flag()), null); this.iron = openMaterial(b.lit, this.u, { value: new THREE.Vector4(0.4, 0.38, 0.35, 0.12) }); this.bin.push(this.mat, this.iron);
    const piers = new Map<number, THREE.BufferGeometry>(); this.kits = { post: whole(postKit()), rail: whole(railKit()), pier: (h) => { let g = piers.get(h); if (!g) piers.set(h, (g = whole(pierKit(h)))); return g; } };
    this.glints = new Glints(200, w.pipe.depthUniforms, this.u.uTime!); this.float = new Floating(w, this.anchor); this.float.add(this.glints.mesh); w.fx.add(this.float); this.bin.push(this.glints);
  }
  /** Nothing grows on a road. Set only when there is a new stretch of it underfoot, since the whole list is gone over each time. */
  private bare(s: Stretch) { if (s.bared || !s.plots.length) return; s.bared = true; this.body.cleared = [...this.body.cleared, ...s.plots]; }
  private unbare(s: Stretch) { if (!s.bared) return; s.bared = false; const gone = new Set(s.plots); this.body.cleared = this.body.cleared.filter((q) => !gone.has(q)); }

  // ---- After dark

  private shine() {
    const G = this.glints; if (!G || !this.u) return; const c = this.c, k = clamp(1.5 * (0.6 / c.world.pipe.exposure) ** 1.45, 0.16, 1.6), b = this.body, g = Math.max(0.05, k - 0.22); this.dim.value = k; (this.u.uDim!.value as THREE.Color).setScalar(k); this.u.uTime!.value = c.time % 3600; G.reset();
    let best: Stretch | null = null, d0 = 1e12; for (const s of this.roads.values()) { s.show(!c.room); const d = s.leg.mid.distanceToSquared(c.near); if (d < d0) { d0 = d; best = s; } }
    if (best && !c.room && this.high < 3000) { this.mid.copy(best.leg.mid); this.anchor.copy(this.mid).applyQuaternion(b.quat).add(b.pos); this.float!.quaternion.copy(b.quat); for (const s of this.roads.values()) if (s.leg.mid.distanceTo(c.near) < s.leg.reach + 900) for (const p of s.posts) if (G.n < G.cap && p.top.distanceToSquared(c.near) < 8.1e5) G.add(p.top.x - this.mid.x, p.top.y - this.mid.y, p.top.z - this.mid.z, 1.7, 2.6 * g, 1.6 * g, 0.7 * g, 0);
      this.wheels?.lamps((p, s, r, g2, b2) => { if (G.n < G.cap) G.add(p.x - this.mid.x, p.y - this.mid.y, p.z - this.mid.z, s, r, g2, b2, 0); }, g * 1.3); }
    G.flush();
  }

  // ---- What the lots ask

  readonly errands = { words: (id: string): readonly string[] => this.c.deals.p.field.sites[`${this.c.star}/${this.body.def.id}/${id}`] ?? [], changed: () => { this.errand(); this.stale = true; } };
  near(l: Lot, reach: number): Lot[] { return this.near2.filter((q) => !this.strays.has(q.id) && q.dir.distanceTo(l.dir) * this.R < reach).sort((p, q) => p.dir.distanceToSquared(l.dir) - q.dir.distanceToSquared(l.dir)); }
  /** Lost people, by the lot they are at, and the hamlet that is missing them. */
  private strays = new Map<string, Lot>(); private jobs: { l: Lot; what: string }[] = [];
  /** Goes over what hamlets hereabouts have asked for: who is where, and what to mark. */
  private errand() {
    this.near2 = this.near2.filter((l) => !this.strays.has(l.id)); this.strays.clear(); this.jobs = [];
    for (const h of this.near2.filter((l) => l.kind === 'hamlet')) {
      const w = this.errands.words(h.id); if (!w.includes('asked') || w.includes('paid')) continue; const taker = takerOf(h, this.country.around(h.dir, NOTICE)), t = troubleOf(h, !!taker);
      const got = t === 'parcel' && !!taker && this.errands.words(taker.id).includes(`got:${h.id}`);
      if (w.includes('fixed') || got) { this.jobs.push({ l: h, what: 'They are waiting for news' }); continue; }
      if (t === 'parcel' && taker) this.jobs.push({ l: taker, what: `Parcel from ${h.name}` });
      if (t === 'lost') { const s = this.astray(h); this.near2.push(s); this.strays.set(s.id, h); this.jobs.push({ l: s, what: `Missing from ${h.name}` }); }
    }
  }
  /** Where somebody sat down: the nearest place with a name, or else just out there. The same every time. */
  private astray(h: Lot): Lot {
    const R = this.R, b = this.body, T = b.terrain!, s = this.country.sites.around(h.dir, 3000).find((q) => q.h > 3 && q.dir.distanceTo(h.dir) * R > 500), n = V(), x = V().crossVectors(V(0.3, 0.9, 0.2), s?.dir ?? h.dir).normalize(); let dir = h.dir.clone(), h1 = h.h, cost = 1e9; const y = V().crossVectors(s?.dir ?? h.dir, x), r = s ? s.radius + 22 : 420;
    for (let i = 0; i < 16; i++) { const an = (i + (h.seed % 16)) * 0.3927; n.copy(s?.dir ?? h.dir).multiplyScalar(R).addScaledVector(x, Math.cos(an) * r).addScaledVector(y, Math.sin(an) * r).normalize(); const e = T.height(n.x, n.y, n.z); if (b.def.ocean && e < 3) continue; const e2 = a.copy(n).addScaledVector(x, 5 / R).normalize(), k = Math.abs(T.height(e2.x, e2.y, e2.z) - e) + i * 0.01; if (k < cost) { cost = k; dir = n.clone(); h1 = e; } }
    return { ...h, id: `${h.id}x`, kind: 'wayside', seed: hash32(h.seed, 0x57a7), name: 'Somebody sitting by a fire', hint: 'A small fire', radius: 7, dir, h: h1, people: null };
  }

  // ---- For the ground, the display and the weapons. Planet axes.

  private *on(p: V3, wide: number): Generator<{ s: Stretch; i: number; x: number; deck: number }> { for (const s of this.roads.values()) { const q = onLeg(s.leg, p, this.R, s.leg.road.half + wide); if (q) yield { s, ...q }; } }
  acts(feet: V3): Act[] { return [...[...this.lots.values()].flatMap((l) => l.acts(feet)), ...(this.wheels?.acts(feet) ?? [])]; }
  collide(p: V3, r: number) {
    for (const l of this.lots.values()) l.collide(p, r); if (this.high > 60) return; this.wheels?.collide(p, r); const h = p.length() - this.R;
    for (const { s, i, x, deck } of this.on(p, 1)) { const n = Math.round(i), hw = s.leg.road.half; if (!s.up[n]) { const k = Math.round(i / POSTS) * POSTS, side = (k / POSTS) % 2 ? -1 : 1, y = (k - i) * STEP, dx = x - side * (hw + 0.7), d = Math.hypot(dx, y), m = r + 0.09; if (d < m && d > 1e-3 && h < deck + 1.1 && h > deck - 1.5) p.addScaledVector(s.leg.side[n]!, (dx / d) * (m - d)).addScaledVector(s.leg.on[n]!, (-y / d) * (m - d)); continue; }
      if (h < deck - 0.6 || h > deck + 0.95) continue; const most = hw - 0.2 - r; if (Math.abs(x) > most && Math.abs(x) < hw + 0.3) p.addScaledVector(s.leg.side[n]!, Math.sign(x) * (most - Math.abs(x))); }
  }
  floor(p: V3) {
    let f = -Infinity; for (const l of this.lots.values()) f = Math.max(f, l.floor(p)); if (this.high > 60) return f; if (this.wheels) f = Math.max(f, this.wheels.floor(p)); const h = p.length() - this.R;
    for (const { s, i, x, deck } of this.on(p, bank(HIGH))) { const n = Math.round(i), hw = s.leg.road.half, ax = Math.abs(x); if (h < deck - (s.up[n] ? 0.8 : 4)) continue; if (ax <= hw) { f = Math.max(f, deck + 0.05); continue; } if (s.up[n]) continue; const g = this.body.heightAt(a.copy(p).normalize()), w = bank(deck - g), t = (ax - hw) / w; if (t < 1) f = Math.max(f, lerp(deck, g, t < 0.5 ? t * 0.84 : 0.42 + (t - 0.5) * 1.16)); }
    return f;
  }
  ceiling(p: V3) { let f = Infinity; for (const l of this.lots.values()) f = Math.min(f, l.ceiling(p)); if (this.high > 60) return f; const h = p.length() - this.R; for (const { s, i, deck } of this.on(p, 0)) if (s.up[Math.round(i)] && h < deck - 0.9) f = Math.min(f, deck - 0.95); return f; }
  blocked(p: V3) { for (const l of this.lots.values()) if (l.blocked(p)) return true; if (this.high > 60) return false; if (this.wheels?.blocked(p)) return true; const h = p.length() - this.R; for (const { s, i, deck } of this.on(p, 0)) if (h < deck - 0.02 && (!s.up[Math.round(i)] || h > deck - 0.9)) return true; return false; }
  readonly quarry: Quarry = {
    line: (from, dir, max) => { let best = null as ReturnType<Quarry['line']>; for (const l of this.lots.values()) if (l.far < 700) best = l.quarry.line(from, dir, best ? best.d : max) ?? best; return this.wheels?.quarry.line(from, dir, best ? best.d : max) ?? best; },
    near: (at, r, out) => { for (const l of this.lots.values()) if (l.far < 700) l.quarry.near(at, r, out); this.wheels?.quarry.near(at, r, out); },
    noise: (at, loud) => { for (const l of this.lots.values()) if (l.far < 300) l.quarry.noise?.(at, loud); },
  };
  scan(feet: V3) { let n = 0; for (const l of this.near2) if (!this.strays.has(l.id) && !this.c.has(asSite(l), 'seen') && this.off(l, feet) < NOTICE) { this.c.done(asSite(l), 'seen'); n++; } return n ? `${n === 1 ? 'One place' : `${n} places`} where people are, or were` : null; }
  private off(l: Lot, feet: V3) { return a.copy(l.dir).multiplyScalar(this.R + l.h).distanceTo(feet); }
  sights(feet: V3): Sight[] {
    if (!this.ready || this.high > 3000) return []; const c = this.c, out: Sight[] = [], how = (d: number) => (d < 1000 ? `${Math.round(d / 10) * 10} m` : `${(d / 1000).toFixed(1)} km`), id = this.body.def.id, busy = new Set(this.jobs.map((j) => j.l.id));
    const put = (l: Lot, label: string, sub: string, css: string, d: number, job = false) => out.push({ key: spotOf(l) ? spotKey(id, l.id) : `o${id}:${l.id}`, pos: V().copy(l.dir).multiplyScalar(this.R + l.h + 5 + l.radius * 0.1 + d * 0.012), label, sub, css, ...(job ? { job: true } : {}), edge: job || d < 700 });
    for (const j of this.jobs) { const d = this.off(j.l, feet); if (d > j.l.radius * 0.5 + 4) put(j.l, this.strays.has(j.l.id) ? 'A small fire' : j.l.name, `${j.what}, ${how(d)}`, INK.job, d, true); }
    // From inside a town the farms round it are nobody's business: the list of places has them.
    const u = V().copy(feet).normalize(), town = !!this.body.terrain?.cityAt(u.x, u.y, u.z, 1);
    let n = 0; for (const l of this.near2) { if (n >= MARKS) break; if (busy.has(l.id) || this.strays.has(l.id)) continue; const d = this.off(l, feet); if (d < l.radius * 0.8 || d > NOTICE) continue; if (d < l.radius + 170 && !c.has(asSite(l), 'seen')) c.done(asSite(l), 'seen'); if (town && d > 700) continue; const seen = c.has(asSite(l), 'seen'), plain = seen || d < 1500; n++; put(l, seen ? l.name : plain ? ONE[l.kind] : l.hint, `${seen ? `${ONE[l.kind]}, ` : ''}${how(d)}`, l.town ? INK.road : INK.wild, d); }
    return out;
  }

  /** For the strip along the top, and for flying to: what is worth going to on purpose. */
  listed(): readonly Spot[] { return this.ready && this.high < 30e3 ? this.near2.filter((l) => !this.strays.has(l.id)).map(spotOf).filter((s): s is Spot => !!s) : []; }

  private clear() { for (const [id, l] of this.lots) { this.c.touch.loose.clear(l); l.dispose(); this.lots.delete(id); } this.wheels?.rest(); this.laying = null; const gone = new Set<unknown>(); for (const s of this.roads.values()) { if (s.bared) for (const q of s.plots) gone.add(q); s.dispose(this.body); } if (gone.size) this.body.cleared = this.body.cleared.filter((q) => !gone.has(q)); this.roads.clear(); }
  dispose() { this.clear(); this.wheels?.dispose(); this.wheels = null; this.scanning = null; if (this.float) this.c.world.fx.remove(this.float); for (const b of this.bin) b.dispose(); this.bin = []; this.kits = null; this.glints = null; }
}

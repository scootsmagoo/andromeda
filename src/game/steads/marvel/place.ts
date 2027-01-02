import * as THREE from 'three';
import { clamp, damp, type Rgb } from '../../../core/math';
import { Rng, hash32 } from '../../../core/rng';
import type { PlanetBody } from '../../../render/planet';
import { Seat } from '../../../render/seat';
import { Kit, type Glints } from '../../../render/stationkit';
import { Clay } from '../../../render/steads/marvel-clay';
import { Flow, leafMaterial, marvelUniforms, solidMaterial, type MarvelUniforms } from '../../../render/steads/marvel-mat';
import { MARVEL, type Marvel } from '../../../universe/marvels';
import { properName } from '../../../universe/names';
import type { Prop } from '../../../universe/openplan';
import { solidify } from '../../../universe/openplan';
import { landing, type Act } from '../../field';
import { V, type Ctx, type Stead, SteadPlace, asSite } from '../kit';
import type { Soul } from '../../places/open';
import { Hull } from './hull';
import { bookOf, cardTalk, credit } from './book';
import { Voice } from './voice';
import { Wing, wingGeo } from './wing';

type V3 = THREE.Vector3;
const a = V(), b = V(), c0 = V(), q0 = new THREE.Quaternion(), W = V();

/** Turned so that whoever steps off a ship here is looking at its front. */
function faced(s: Stead, body: PlanetBody): Stead {
  const l = landing(asSite(s), body), p = V(l.x, l.y, l.z).multiplyScalar(body.def.radius); let best = 0, bz = -Infinity; const at = V();
  const S = new Seat(body, s.dir, s.h, 0); S.local(p, at); const A = Math.atan2(at.x, at.z); for (const t of [A, -A]) { new Seat(body, s.dir, s.h, t).local(p, at); if (at.z > bz) { bz = at.z; best = t; } } return { ...s, turn: best };
}
export interface Deed { key: string; x: number; y: number; z: number; reach: number; label: string | (() => string); hold?: number; when?(): boolean; off?(): string | null; fn(): void }
/** Somewhere the air, or the water, carries a person: inside `r` of a line from `y0` to `y1`, at `v` metres a second. */
export interface Draft { x: number; z: number; r: number; y0: number; y1: number; v: number; on?(): boolean; /** How hard it keeps them in the middle. */ hold?: number }
export interface Person { title: string; hello: readonly string[]; ask: readonly (readonly [string, string])[]; /** Once the thing here has been done. */ after?: readonly string[]; more?: () => { label: string; note?: string; off?: string; pick(): void }[] }
export type Here = { x: number; z: number; y?: number; r?: number };

/**
 * One of the great sights. Everything here is measured in the axes of the thing itself, which is stiff: the ground curves away under it, and half
 * a kilometre up that shows. `to` and `rig` go between that and the planet's. Built rough first, to be seen from a long way off, and
 * properly once somebody comes near.
 */
export abstract class MarvelPlace extends SteadPlace {
  readonly mu: MarvelUniforms; readonly solid: THREE.Material; readonly hull: Hull; readonly vox: Voice; readonly flows: Flow[] = []; readonly drafts: Draft[] = []; protected deeds: Deed[] = []; readonly wing: Wing | null = null;
  /** Where the player is, its own axes. */ readonly at = V(0, 0, 1e4); private rough: THREE.Mesh | null = null; private fine: THREE.Mesh | null = null; private begun = false; private inv = new THREE.Quaternion(); protected override most = 7; protected camp: { x: number; z: number; r: number } = { x: 0, z: 200, r: Math.PI };
  /** 0 by day to 1 in the dark. */ night = 0; /** Whether it is being built for near by, just now. */ protected near = false; private air: number; private hushed = 0; readonly G: number; private drafty = false; protected lodAt = 1500;
  constructor(stead: Stead, body: PlanetBody, c: Ctx, readonly kind: Marvel, o: { hue?: Rgb; reach?: number; lie?: number; wing?: { name: string; tint: Rgb; rib: Rgb; shape(v: number): number; span: number; long: number } } = {}) {
    super(faced(stead, body), body, c); this.G = body.def.gravity; this.air = body.def.atmosphere ? 1 : 0; this.inv.copy(this.seat.quat).invert(); this.hull = new Hull(o.reach ?? 300);
    const lie = body.def.type === 'ice' ? [0.78, 0.83, 0.88] : this.soil(), deep = body.def.type === 'barren' ? 0.35 : 0.8; this.mu = marvelUniforms(c.world.tex.detail, new THREE.Vector4(lie[0]!, lie[1]!, lie[2]!, o.lie ?? deep), o.hue ?? [0.5, 0.9, 1]);
    this.solid = solidMaterial(body.lit, this.mu); this.bin.push(this.solid); this.vox = new Voice(c.audio); this.group.userData.marvel = kind;
    if (o.wing && this.air) { const w = o.wing; this.wing = new Wing(w.name, body, c, wingGeo(w.tint, w.rib, w.shape, w.span, w.long), this.solid, (p) => this.rising(p), (far, high) => this.glided(far, high)); this.bin.push(this.wing); }
    this.later(() => this.lay()); this.run(() => this.make(false), (m) => { this.rough = m; });
    this.later(() => { for (const f of this.flows) if (!f.mesh) { f.make(c.world, body, this.seat.origin, this.seat.quat); this.bin.push(f); } });
    this.later(() => this.dress());
  }

  // ---- For whoever makes one
  /** Where everything goes, before anything is drawn. */ protected abstract lay(): void;
  /** The thing itself. `q` is how finely: 1 for near by, about a third for far off. */ protected abstract shape(k: Clay, q: number): Generator<void, void>;
  /** People, things on the ground, and what there is to do. */ protected abstract dress(): void;
  protected abstract live(dt: number): void;
  /** Done over all of it once it is solid: leaves, lights. */ protected *grow(): Generator<void, void> { /* Most have none. */ }
  /** How fast the air goes up at a spot, for a wing. */ protected lift(_p: V3): number { return 0; }
  protected glided(_far: number, _high: number) { /* Nobody is counting. */ }

  /** Height of the ground, its own axes. */ gy(x: number, z: number) { return this.ground(x, z) - (x * x + z * z) / (2 * this.seat.level); }
  /** From its own axes to the planet's, and back. */ to(x: number, y: number, z: number, out = V()) { return out.set(x, y, z).applyQuaternion(this.seat.quat).add(this.seat.origin); }
  rig(p: V3, out: V3) { return out.copy(p).sub(this.seat.origin).applyQuaternion(this.inv); }
  /** Puts the player somewhere, its own axes. */ put(x: number, y: number, z: number, still = true) { const w = this.c.walker; if (!w) return; this.to(x, y, z, w.pos); if (still) w.vel.set(0, 0, 0); this.at.set(x, y, z); }
  /** Work that says when it wants a rest. */ protected run<T>(gen: () => Generator<void, T>, then?: (r: T) => void) { let g: Generator<void, T> | null = null; const go = () => { g ??= gen(); const t = performance.now(); let r = g.next(); while (!r.done && performance.now() - t < 1.2) r = g.next(); if (r.done) then?.(r.value); else this.soon(go); }; this.later(go); }
  private *make(near: boolean): Generator<void, THREE.Mesh> {
    const k = new Clay(), tier = this.c.world.lean < 1 ? 0.62 : this.c.world.pipe?.spec.ao ? 1 : 0.85; this.near = near; yield* this.shape(k, near ? tier : 0.34); const g = yield* k.build();
    if (near) { const p = g.getAttribute('position').array, i = g.index!.array; for (const [f, t] of k.solid) yield* this.hull.add(p, i, f, t); }
    const m = new THREE.Mesh(g, this.solid); m.castShadow = m.receiveShadow = true; this.group.add(m); this.bin.push(g); return m;
  }
  /** Leaves and the like: so many of one thing, each with its own place and shade. */
  protected tufts(geo: THREE.BufferGeometry, back: Rgb, list: readonly { m: THREE.Matrix4; c: Rgb }[], shadow = false) { const n = list.length, g = geo, t = new Float32Array(n * 3); list.forEach((l, i) => t.set(l.c, i * 3)); g.setAttribute('aTint', new THREE.InstancedBufferAttribute(t, 3)); const mat = leafMaterial(this.body.lit, this.mu, back), m = new THREE.InstancedMesh(g, mat, n); list.forEach((l, i) => m.setMatrixAt(i, l.m)); m.castShadow = shadow; m.receiveShadow = true; m.computeBoundingSphere(); this.group.add(m); this.bin.push(g, mat, m); return m; }
  get built() { return !!this.fine; }

  // ---- People and what there is to do
  protected deed(d: Deed) { this.deeds.push(d); return d; }
  /** A few things on the ground round `camp`, which is where the visitors are. Props are given from its middle, facing away from the sight. */
  protected pitch(props: readonly (readonly [Prop['k'], number, number, number])[]) {
    const C = this.camp, rng = new Rng(hash32(this.stead.seed, 0xca3b)), k = new Kit(), cs = Math.cos(C.r), sn = Math.sin(C.r), list = props.map(([kind, x, z, r], i): Prop => ({ k: kind, x: C.x + cs * x + sn * z, z: C.z - sn * x + cs * z, r: C.r + r, n: i, seed: rng.seed() }));
    for (const p of list) solidify(this.S, p, this.ground); this.drawAll(k, list, true); this.finish(k); for (const p of list) if (p.k === 'fire') this.fires.push({ x: p.x, y: this.ground(p.x, p.z) + 0.25, z: p.z, size: this.air ? 0.8 : 0, smoke: this.air ? 0.35 : 0 }); this.clear([{ x: C.x, z: C.z, r: 20 }, { x: 0, z: 0, r: 100 }, ...[0, 1, 2, 3, 4, 5, 6].map((i) => ({ x: 0, z: 130 + i * 54, r: 34 + i * 4 }))]);
  }
  /** A spot by the camp: metres from its middle, as `pitch` has them. */ protected by(x: number, z: number, r = 0): Here { const C = this.camp, cs = Math.cos(C.r), sn = Math.sin(C.r); return { x: C.x + cs * x + sn * z, z: C.z - sn * x + cs * z, r: C.r + r }; }
  private folkN = 0;
  protected person(h: Here, who: Person, o: Partial<Soul> = {}): Soul {
    const i = this.folkN++, seed = hash32(this.stead.seed, 0xf01c, i), r = h.r ?? 0, s = this.add({ pos: V(h.x, h.y ?? this.gy(h.x, h.z), h.z), face: V(Math.sin(r), 0, Math.cos(r)), seed, ...o }), name = properName(new Rng(seed)), C = this.culture;
    const open = (line: string) => { this.c.audio.blip(); this.say({ name, title: who.title, at: s.pos }, line, [...who.ask.map(([label, l]) => ({ label, pick: () => open(l) })), ...(who.more?.() ?? [])], C.bye); };
    this.deed({ key: `p${i}`, get x() { return s.pos.x; }, get y() { return s.pos.y + 1; }, get z() { return s.pos.z; }, reach: 2.8, label: `Talk to ${name}`, when: () => s.hp > 0 && !s.gone, fn: () => { const l = new Rng(hash32(seed, Math.floor(this.c.time / 300))), lines = this.has('top') && who.after?.length && l.chance(0.7) ? who.after : who.hello; open(l.pick(lines)); } } as Deed);
    return s;
  }
  /** Somebody with a rack of postcards. Every marvel has one. */
  protected cards(h: Here, more: Person['ask'] = []) { const s = this.person(h, { title: 'Sells postcards', hello: ['Postcard? It is the same view as that one, but it fits in a pocket.', 'I have been here nine years. It has not repeated itself and I have.', 'Everybody says it looks bigger in life. I am thinking of printing them larger.'], after: ['You did it, then. I can always tell. People come back with their mouths a bit open.'], ask: more, more: () => cardTalk(this, () => this.c.talk.close()) }, { hat: 1 }); return s; }
  /** Somewhere to sit while the hours go by. What comes at dusk comes sooner to those who wait. */
  protected bench(x: number, z: number, y = this.gy(x, z), key = 'sit') { this.deed({ key, x, y: y + 0.6, z, reach: 1.5, label: 'Sit and let some hours go by', hold: 0.8, when: () => !this.deeds.some((d) => d.key[0] === 'p' && Math.hypot(d.x - this.at.x, d.z - this.at.z) < 2.1), fn: () => { const C = this.c, was = this.hour; C.rest(this.body.def.day / 8); const h = (was + 3) % 24; C.audio.blip(); C.say(h < 5 ? 'It is the middle of the night' : h < 7.5 ? 'The sun is coming up' : h < 11 ? 'It is morning' : h < 14 ? 'It is the middle of the day' : h < 17 ? 'It is afternoon' : h < 19.5 ? 'The sun is going down' : 'It is dark', 'You sat and watched. Three hours went by.'); this.sat(); } }); }
  protected sat() { /* Somebody may have been waiting for that. */ }
  /** What one comes here to do has been done. */ protected made(title: string, sub: string) { if (this.has('top')) return; this.done('top'); this.c.audio.discover(); this.c.announce(title, sub, 6); credit(this, 2); this.regard.add(6); }
  /** What it keeps to itself. */ protected found(title: string, sub: string, gift: () => void) { if (this.has('secret')) return; this.done('secret'); this.c.audio.monolith(); this.c.say(title, sub); gift(); credit(this, 4); this.regard.add(6); }
  get title() { return MARVEL[this.kind]; } get tunes() { return this.c; } seen(w: string) { return this.has(w); } tick_ = 0;
  /** Flies off from where the player stands, the way they look or away from something. */ protected fly(from?: { x: number; z: number }) { const w = this.c.walker; if (!w || !this.wing) return; const dx = from ? this.at.x - from.x : 0, dz = from ? this.at.z - from.z : 0, l = Math.hypot(dx, dz); if (!this.wing.launch(w.pos, l > 0.5 ? this.seat.dirGlobal(W.set(dx / l, 0, dz / l), b) : w.look)) this.c.say('You cannot do that right now', 'Put away what you are holding first.', true); }

  // ---- Every frame
  override tick(dt: number) {
    const c = this.c, u = this.mu; this.rig(c.feet && !c.room ? c.feet : c.near, this.at); const h = this.hour; this.night = clamp(Math.abs(h - 12) - 5.4, 0, 1.4) / 1.4; u.uTime.value = c.time % 3600; const e = c.world.pipe.exposure; u.uDim.value = clamp(1.5 * (0.6 / e) ** 1.45, 0.05, 1.6); u.uWind.value = this.air * (0.35 + 0.25 * Math.sin(c.time * 0.13));
    for (const f of this.flows) { f.u.uTime.value = c.time % 3600; f.u.uDimF.value = u.uDim.value; }
    if (!this.begun && this.far < this.lodAt) { this.begun = true; this.run(() => this.make(true), (m) => { this.fine = m; }); this.run(() => this.grow()); }
    if (this.fine && this.rough) { const close = this.far < this.lodAt + 200; this.fine.visible = close; this.rough.visible = !close; }
    if (this.far < 420 && c.feet && !this.has('been')) { this.done('been'); c.found(this.site, this.title.one); credit(this, 1); c.announce(this.stead.name, this.title.one, 6); c.say(this.title.do, ''); }
    this.carry(dt); this.live(dt);
    if ((this.hushed -= dt) < 0) { this.hushed = 0.5; const hi = clamp((this.at.y - 20) / 200, 0, 1), k = this.air * clamp(1.4 - this.far / 500, 0, 1); this.vox.bed('wind', k * (0.03 + 0.11 * hi), 260 + 700 * hi); }
  }
  private rising(p: V3) { const l = this.rig(p, c0); let v = this.lift(l); for (const d of this.drafts) if (l.y > d.y0 && l.y < d.y1 && Math.hypot(l.x - d.x, l.z - d.z) < d.r * 1.3 && (d.on?.() ?? true)) v = Math.max(v, d.v * 0.8); return v; }
  /** Whether something is carrying the player just now. */ get aloft() { return this.drafty; }
  private slung: { t: number; T: number; x: number; y: number; z: number; vx: number; vy: number; vz: number; g: number; land?: () => void } | null = null; get flung() { return !!this.slung; }
  /** Throws the player from where they are to a spot, its own axes, in so many seconds. They come down on it, whatever they do with their hands. `arc` is how far over the straight way it goes at the least, where the world itself pulls too little for that. */
  protected sling(x: number, y: number, z: number, T: number, land?: () => void, arc = 0) { const p = this.at, w = this.c.walker; if (!w) return; const g = Math.max(this.G, (8 * arc) / (T * T)); this.slung = { t: 0, T, x: p.x, y: p.y, z: p.z, vx: (x - p.x) / T, vy: (y + 0.3 - p.y) / T + 0.5 * g * T, g, vz: (z - p.z) / T, land }; w.grounded = false; }
  /** On the way up, edges and ledges let whoever was thrown go by. */ private get rising_() { return !!this.slung && this.slung.t < this.slung.T * 0.8; }
  private slinging(dt: number) {
    const s = this.slung, w = this.c.walker; if (!s) return; if (!w || !this.c.feet || this.c.room || this.c.riding || this.far > 900) { this.slung = null; return; } s.t += dt;
    if (s.t > s.T + 0.5 || (s.t > Math.min(0.5, s.T * 0.5) && w.grounded)) { this.slung = null; w.vel.set(0, 0, 0); if (s.t > s.T * 0.8) s.land?.(); return; }
    const k = Math.min(s.t, s.T), ey = s.y + s.vy * k - 0.5 * s.g * k * k - this.at.y; w.vel.copy(this.seat.dirGlobal(W.set(s.vx + (s.x + s.vx * k - this.at.x) * 2.5, s.vy - s.g * k + clamp(ey, -3, 3) * 2.5, s.vz + (s.z + s.vz * k - this.at.z) * 2.5), b)); w.grounded = false;
  }
  private carry(dt: number) {
    this.slinging(dt); const w = this.c.walker; this.drafty = false; if (this.slung) return; if (!w || !this.c.feet || this.c.room || this.c.riding || !this.drafts.length || this.far > 400) return; const p = this.at;
    for (const d of this.drafts) {
      const dx = d.x - p.x, dz = d.z - p.z, r = Math.hypot(dx, dz); if (r > d.r || p.y < d.y0 - 0.5 || p.y > d.y1 || !(d.on?.() ?? true)) continue; const up = a.copy(w.pos).normalize(), vy = w.vel.dot(up), top = d.y1 - p.y, want = Math.min(d.v, 1.5 + Math.sqrt(Math.max(0, top)) * Math.sqrt(this.G) * 1.2, 1.5 + top * 1.4);
      w.grounded = false; w.push(b.copy(up).multiplyScalar((want - vy) * damp(3.5, dt) + this.G * dt * 0.97)); if (d.hold && r > 0.5 && top > 22) { this.seat.dirGlobal(W.set(dx / r, 0, dz / r), b); w.push(b.multiplyScalar(d.hold * Math.min(1, r / d.r) * dt)); } this.drafty = true; return;
    }
  }
  protected override twinkle(g: Glints, k: number) { void g; void k; }
  protected override get twinkles() { return 260; }

  // ---- For the walker
  /** How far over its own top there may still be something to stand on. */ protected over = 0;
  private nearby(p: V3, more = 4) { this.rig(p, c0); return Math.abs(c0.x) < this.hull.R + more && Math.abs(c0.z) < this.hull.R + more && c0.y < this.hull.top + more + this.over; }
  override collide(p: V3, r: number) { super.collide(p, r); if (this.rising_ || !this.nearby(p)) return; const t = this.hull.shove(c0.x, c0.y, c0.z, r); if (t) { const l = p.length(); this.to(t[0], c0.y, t[1], p).setLength(l); } }
  override floor(p: V3) { const f = super.floor(p); if (this.rising_ || !this.nearby(p, 60)) return f; const y = this.more(c0.x, c0.y, c0.z), h = Math.max(this.hull.floor(c0.x, c0.y, c0.z), y); return h > -1e6 ? Math.max(f, p.length() - this.body.def.radius + h - c0.y) : f; }
  override ceiling(p: V3) { const f = super.ceiling(p); if (this.rising_ || !this.nearby(p)) return f; const h = this.hull.ceiling(c0.x, c0.y, c0.z); return h < 1e6 ? Math.min(f, p.length() - this.body.def.radius + h - c0.y) : f; }
  override blocked(p: V3) { return super.blocked(p) || (this.nearby(p, 0) && this.hull.inside(c0.x, c0.y, c0.z)); }
  /** Anything to stand on that moves about. */ protected more(_x: number, _y: number, _z: number) { return -Infinity; }
  acts(): Act[] {
    const out: Act[] = [], p = this.at; for (const d of this.deeds) { const dx = d.x - p.x, dz = d.z - p.z, dy = d.y - p.y; if (dx * dx + dz * dz + dy * dy > (d.reach + 1.5) ** 2 || !(d.when?.() ?? true)) continue; out.push({ key: `${this.stead.id}/${d.key}`, pos: this.to(d.x, d.y, d.z), reach: d.reach, label: typeof d.label === 'string' ? d.label : d.label(), hold: d.hold, off: d.off?.(), do: () => d.fn() }); } return out;
  }
  override dispose() { if (this.wing?.on) this.c.dismount(); this.vox.dispose(); super.dispose(); void q0; }
}
export { bookOf };

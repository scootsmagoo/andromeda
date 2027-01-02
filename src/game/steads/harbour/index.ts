import * as THREE from 'three';
import { clamp, damp, hex, type Rgb } from '../../../core/math';
import { Rng, hash32 } from '../../../core/rng';
import type { PlanetBody } from '../../../render/planet';
import { Kit, Signs } from '../../../render/stationkit';
import { Puff } from '../../../render/crashfx';
import { Beam, Floating, Ghost, Gulls, type Perch } from '../../../render/steads/harbour-fx';
import { PortKit, blend, dull, type PortLook } from '../../../render/steads/harbour-kit';
import { portMaterial } from '../../../render/steads/harbour-mat';
import { drawTown, type At, type Town } from '../../../render/steads/harbour-town';
import { PEOPLES } from '../../../universe/peoples';
import { planPort, styleOf, type PortPlan } from '../../../universe/harbourplan';
import type { Act, Sight } from '../../field';
import type { Villager } from '../folk';
import { SteadPlace, V, type Ctx, type Stead, type SteadMaker } from '../kit';
import { Crew } from './people';
import { Tales } from './tales';
import { Voice } from './voice';
import { Work } from './work';

type V3 = THREE.Vector3;
export interface Job { /** Under the name along the top, while there is something to do. */ goal(): { title: string; step: string } | null; acts(out: Act[]): void; tick(dt: number): void; sights?(out: Sight[]): void; dispose?(): void }
const a = V(), q = V();

/** A port town on the waterline. What is where is universe/harbourplan.ts; what it looks like render/steads/harbour-*.ts; who is in it people.ts; the quay work work.ts; the long stories story.ts. */
export class Port extends SteadPlace {
  readonly plan: PortPlan; readonly voice: Voice; readonly paints: PortLook; town: Town | null = null; crew: Crew | null = null; quay: Work | null = null; tales: Tales | null = null; gulls: Gulls | null = null; ghost: Ghost | null = null;
  /** The light: whether it is burning, and how far round it is. */ lit = true; private turn = 0; private beam: Beam | null = null; private own: Floating; private mid = V(); private lens = new THREE.Object3D(); private flame: THREE.Mesh | null = null; private arm = new THREE.Object3D(); private goods: THREE.Mesh | null = null; private eve: THREE.Mesh | null = null; private late: THREE.Mesh | null = null; private signs = new Signs(1024, 512);
  private hose = { value: new THREE.Vector4(0, 0, 14, 0) }; private coat2 = { value: new THREE.Vector4() }; readonly stuff: THREE.Material; readonly stone: THREE.Material; private raw: (x: number, z: number) => number; private sea = 0; private t3 = 0; private rang = -1; private jibT = 0; /** Where the arm of the crane is wanted, and what is on the hook. */ jibTo: number | null = null; private tuneAt = 0; private bar = 0; private chimneys = 0; private extra: { dispose(): void }[] = [];
  constructor(stead: Stead, body: PlanetBody, c: Ctx) {
    super(stead, body, c); this.raw = this.ground; const style = styleOf(body.def, stead), low = c.world.thrifty;
    this.plan = planPort(stead.seed, style, this.raw); const P = this.plan, memo = new Map<number, number>();
    // To everybody who lives here, the ground is what they built.
    (this as { ground: (x: number, z: number) => number }).ground = (x, z) => { const k = Math.round(x * 8) * 8192 + Math.round(z * 8); let h = memo.get(k); if (h === undefined) { if (memo.size > 60000) memo.clear(); memo.set(k, (h = P.level(x, z))); } return h; };
    this.most = low ? 12 : 18; this.voice = new Voice(c.audio); this.own = new Floating(c.world, this.mid); c.world.fx.add(this.own);
    const C = this.culture.colours.map(hex) as [Rgb, Rgb, Rgb], who = stead.people ? PEOPLES[stead.people] : null, soil = this.look.earth, grey = (this.look.rock[0] + this.look.rock[1] + this.look.rock[2]) / 3, paint = C.map((p) => { const m = Math.max(...p); return m > 0.55 ? dull(p, 0.55 / m) : m < 0.06 ? dull(p, 0.06 / Math.max(0.01, m)) : p; }) as [Rgb, Rgb, Rgb];
    this.paints = { paint, cloth: who ? who.cloth.slice(0, 4).map((x) => dull(x, 0.8)) : [...paint, [0.5, 0.46, 0.38]], wall: [0.5, 0.47, 0.4], stone: blend(dull(this.look.rock, 0.24 / Math.max(0.05, grey)), [0.23, 0.22, 0.205], 0.45), roof: this.rng.pick([[0.3, 0.1, 0.055], [0.11, 0.12, 0.135], [0.24, 0.13, 0.07]] as Rgb[]), wood: this.rng.pick([[0.16, 0.1, 0.06], [0.2, 0.15, 0.1], [0.11, 0.075, 0.055]] as Rgb[]), light: (who?.light[0] ?? [1, 0.7, 0.38]) as Rgb, turf: body.def.type === 'ice' ? [0.24, 0.22, 0.13] : blend([soil[0], soil[1], soil[2]], [0.07, 0.11, 0.035], body.def.type === 'terran' ? 0.45 : 0.15) };
    this.u.uSign!.value = this.signs.tex; this.coat2.value.set(...this.cover.rgb, this.cover.k * 0.55); this.stone = portMaterial(body.lit, this.u, this.coat2, this.hose); this.stuff = portMaterial(body.lit, this.u, this.coat2, { value: new THREE.Vector4() }, 0); this.bin.push(this.stone, this.stuff, this.signs, this.voice);
    this.clear(this.cleared()); this.raise();
  }
  private cleared() { const out: { x: number; z: number; r: number }[] = [], back = Math.min(...this.plan.pads.map((p) => p.z - (p.round ? p.hx : p.hz))); for (let x = -84; x <= 84; x += 28) for (let z = back; z <= 14; z += 24) out.push({ x, z, r: 21 }); return out; }

  // ---- Putting it up

  /** Runs something that is done in crumbs, a slice at a time, and hands on what came of it. */
  private bit<T>(g: Generator<void, T>, then: (v: T) => void) { const go = () => { const r = g.next(); if (r.done) then(r.value); else this.soon(go); }; this.later(go); }
  private raise() {
    const P = new PortKit(this.S, this.paints, new Rng(hash32(this.stead.seed, 0x91))); this.bit(drawTown(P, this.plan, this.raw, this.signs, this.stead.name), (t) => { this.town = t; });
    this.later(() => this.bit(P.bake(), (torn) => {
      P.kits.forEach((k, i) => { const g = () => this.part(k, torn[i]!); this.soon(g); });
      this.later(() => { const t = this.town!; this.eve = this.part(P.eve); this.late = this.part(P.late); for (const m of [this.eve, this.late]) m.castShadow = false; this.goods = this.part(t.goods); this.group.add(this.lens, this.arm); this.lens.position.set(t.lens.at.x, t.lens.at.y, t.lens.at.z); this.part(t.lens.kit, undefined, this.lens).castShadow = false; const fl = new Kit(); fl.glow([1, 0.8, 0.5], 9).ball(0, 0.57, 0, 0.17, 12, 0.24); for (const e of [-1, 1]) fl.glow([1, 0.84, 0.58], 4).at(0, 0.57, 0, () => fl.lathe([[0.3, 0.57], [0, 0.61]], 16), 0, (e * Math.PI) / 2); this.flame = this.part(fl, undefined, this.lens); this.flame.castShadow = false; this.arm.position.set(t.jib.at.x, t.jib.at.y + t.jib.y, t.jib.at.z); this.part(t.jib.kit, undefined, this.arm); });
      this.later(() => { const t = this.town!; this.lamps.push(...P.lamps); this.sparks.push(...P.sparks); for (const f of P.fires) { if (!f.size && this.chimneys++ > 8) continue; this.fires.push(f); } this.lights(); this.beam = new Beam(this.c.world, this.own, t.lens.at, [1, 0.86, 0.6]); this.ghost = new Ghost(this.c.world, this.own, this.stead.seed); this.extra.push(this.beam, this.ghost);
        const perch: Perch[] = []; for (const b of this.S.boxes) if (b.top && b.hx < 0.25 && b.hz < 0.25 && b.z > 9 && perch.length < 26) perch.push({ x: b.x, y: b.y1, z: b.z }); for (const l of this.plan.lamps.slice(0, 12)) perch.push({ x: l.x, y: this.ground(l.x, l.z) + 3.95, z: l.z }); this.gulls = new Gulls(this.body.lit, this.group, this.body.def.seed, new Rng(5).pick([perch]), this.c.world.thrifty ? 8 : 18); this.extra.push(this.gulls); this.gulls.onRise = (p) => { const k = this.near(p.x, p.z, 40); if (k > 0.1 && Math.random() < 0.7) this.voice.gull(k, (Math.random() * 99) | 0); }; });
      this.later(() => { this.crew = new Crew(this); this.bit(this.crew.settle(), () => undefined); });
      this.later(() => { this.quay = new Work(this); this.tales = new Tales(this); this.extra.push(this.quay, this.tales); });
    }));
  }
  /** One mesh of the port's own stuff. */
  part(k: Kit, torn?: Float32Array, at?: THREE.Object3D): THREE.Mesh { const g = k.build(); if (torn) g.setAttribute('aTorn', new THREE.BufferAttribute(torn.slice(0, k.nv * 4), 4)); return this.mesh(g, at, at ? this.stuff : this.stone); }
  /** Something loose, in the axes of wherever it is put. */
  thing(g: THREE.BufferGeometry): THREE.Mesh { return this.mesh(g, this.group, this.stuff); }
  
  // ---- What others ask

  override faced<T extends { x: number; z: number }>(list: readonly T[], within: number): T | null { return super.faced(list, within); }
  spot(name: string, i = 0): At { const l = this.town!.spots[name]; return l?.[i % Math.max(1, l.length)] ?? { x: 0, y: 2.4, z: 0, r: 0 }; }
  all(name: string): readonly At[] { return this.town!.spots[name] ?? []; }
  /** How loud something at a spot is from here, 0 to 1. */
  near(x: number, z: number, r: number) { return this.c.room ? 0 : clamp(1 - Math.hypot(x - this.me.x, z - this.me.z) / r, 0, 1) ** 1.4; }
  get day() { return Math.floor(this.c.time / Math.max(60, Math.abs(this.body.def.day))); }
  get night() { const h = this.hour; return h < 5.4 || h > 18.6; }
  get market() { const h = this.hour; return h > 4.6 && h < 11; }
  e(key: string, p: { x: number; y: number; z: number }, reach: number, label: string, fn: () => void, o: { hold?: number; off?: string | null } = {}): Act { return this.act(key, p.x, p.y + 0.9, p.z, reach, label, fn, o); }
  hasWord(w: string) { return this.has(w); } doneWord(w: string) { this.done(w); }
  tell(who: { name: string; title: string; at?: V3 | null }, line: string, options: Parameters<SteadPlace['say']>[2] = [], bye = 'I should go') { this.say({ ...who, css: '#ffd08a' }, line, options, bye); }
  shut() { this.c.talk.close(); this.talking = null; }
  global(x: number, y: number, z: number): V3 { return this.seat.global(x, y, z, V()); }
  /** Puts the player somewhere in town. */
  put(x: number, y: number, z: number) { const w = this.c.walker; if (!w) return; this.seat.global(x, y, z, w.pos); w.vel.set(0, 0, 0); }
  spray(x: number, y: number, z: number, n: number, vy = 2) { this.puffs?.burst(Puff.Water, n, x, y, z, 0, vy, 0, 1.2); }
  sparkle(x: number, y: number, z: number) { this.puffs?.burst(Puff.Spark, 8, x, y, z, 0, 2, 0, 1.4); }
  /** Who is about, for whoever wants one of them. */ who(key: string): Villager | null { return this.crew?.by.get(key) ?? null; }
  /** Where the sea has put somebody who left by the back way: done once they are outdoors again. */ wash: [number, number, number] | null = null;
  spotlight = -1; get glowDim() { return (this.u.uDim!.value as THREE.Color).r * 0.5; } ownMost(n: number) { this.most = n; }
  /** What is kept of this port besides plain words: which local day each job was last paid at the full rate, by stead. */ get book() { return this.c.bag<Record<string, Record<string, number>>>('harbour', () => ({})); }
  /** True the first time in a local day, and remembered. */ fresh(w: string): boolean { const all = this.book, k = `${this.c.star}/${this.body.def.id}/${this.stead.id}`; let m = all[k]; if (typeof m !== 'object' || !m) { const l = Object.keys(all); if (l.length > 60) delete all[l[0]!]; m = all[k] = {}; } if (m[w] === this.day) return false; m[w] = this.day; this.c.keep(); return true; }

  // ---- Every frame

  tick(dt: number) {
    this.seat.global(0, 0, 0, a); this.mid.copy(this.seat.origin).applyQuaternion(this.body.quat).add(this.body.pos); this.own.quaternion.copy(this.body.quat).multiply(this.seat.quat); this.own.visible = !this.c.room; const t = this.town; if (!t || !this.goods) return;
    const h = this.hour, far = this.far; this.eve!.visible = h > 17.2 && h < 23.3; this.late!.visible = h > 17.2 || h < 6.2; this.goods.visible = h > 4.3 && h < 11.2; const wet = h > 11 && h < 16 ? clamp((h - 11) * 2.5, 0, 1) * clamp((16 - h) / 3, 0, 1) : 0; this.hose.value.set(t.hose.x, t.hose.z, t.hose.r, wet);
    // The light goes round whether or not anybody is looking. It is that sort of job.
    this.turn += dt * 0.62; this.lens.rotation.y = this.turn; const on = this.night && this.lit ? 1 : 0; this.glow += (on - this.glow) * damp(this.lit ? 1.2 : 6, dt); if (this.flame) this.flame.visible = this.glow > 0.15; if (this.beam) { const dim = (this.u.uDim!.value as THREE.Color).r; if (this.spotlight >= 0) { let e = this.spotlight - this.turn; e = Math.atan2(Math.sin(e), Math.cos(e)); this.turn += e * damp(2, dt) - dt * 0.62; } this.beam.set(this.turn, this.glow * 0.4 * dim); }
    if (far < 420) this.gulls?.update(Math.min(dt, 0.1), this.c.feet && !this.c.room ? this.me : q.set(0, 0, 900), this.market ? { x: t.hose.x, z: t.hose.z } : null);
    const J = t.jib, busy = h > 6.5 && h < 17.5; let want = this.jibTo; if (want === null) { if (busy) this.jibT += dt; const c2 = (this.jibT / 11) % 2; want = c2 < 1 ? Math.PI : 0.2; if (!busy) want = 0.9; } const was = this.arm.rotation.y, go = clamp(want - was, -0.5 * dt, 0.5 * dt); this.arm.rotation.y += go; if (Math.abs(go) > 0.2 * dt && Math.random() < dt * 0.9) { const k = this.near(J.at.x, J.at.z, 45); if (Math.random() < 0.5) this.voice.creak(k); else this.voice.chain(k); }
    if (far < 300 && !this.c.room) this.sound(dt, h); else if (this.sea) { this.sea = 0; this.voice.bed('sea', 0, 400); this.voice.bed('crowd', 0, 400); }
    if (this.wash && !this.c.room && this.c.feet) { this.put(...this.wash); this.wash = null; } this.crew?.tick(dt); this.quay?.tick(dt); this.tales?.tick(dt); if ((this.nose -= dt) < 0) { this.nose = 0.7; this.smell(); }
    if (this.c.talk.isOpen && this.talking && this.talking.distanceTo(this.me) > 4.5) this.shut();
    if (wet > 0.5 && this.far < 120 && (this.t3 -= dt) < 0 && h < 13) { this.t3 = 0.09; const p = this.crew?.hosing(); if (p) this.puffs?.burst(Puff.Water, 3, p.x + Math.sin(p.r) * 0.6, p.y + 1, p.z + Math.cos(p.r) * 0.6, Math.sin(p.r) * 5, 1.4, Math.cos(p.r) * 5, 0.5); }
    // Being on the map as somewhere one has been.
    if (this.c.feet && !this.seen && this.plan.padAt(this.me.x, this.me.z)) { this.seen = true; this.c.found(this.site, `A harbour on ${this.body.def.name}`); if (!this.has('in')) { this.done('in'); this.regard.add(1); this.c.announce(this.stead.name, `Harbour, ${this.stead.people ? `${PEOPLES[this.stead.people].of} built` : this.culture.home}`); } }
  }
  /** Walking into each part of it for the first time: where one is, and what it smells of. */ private smelt = new Set<string>();
  private smell() {
    if (!this.c.feet || this.c.room || this.quay?.busy) return; const N: [string, string, string, number][] = [['market', 'The fish market', this.market ? 'Ice, brine and hot fat' : 'Wet stone, and what is left of the morning', 9], ['netwife', 'The net yard', 'Tar and wet rope', 9], ['caulker', 'The boatyard', 'Pitch and fresh shavings', 7], ['gut', 'The gutting tables', 'Exactly what you would expect', 5], ['tavern', this.town!.names.tavern, 'Wood smoke, stew and drying coats', 4], ['master', 'The harbour office', 'Ink, dust and cold tea', 4], ['sailmaker', 'The net loft', 'Beeswax and canvas', 4], ['storeman', 'The warehouse', `${this.culture.staple.name[0]!.toUpperCase() + this.culture.staple.name.slice(1)}, sacking and mice`, 4], ['lamp', 'The lamp room', 'Warm oil and hot brass', 3]];
    for (const [k, a, b, r] of N) { if (this.smelt.has(k)) continue; const s = this.spot(k); if (Math.hypot(s.x - this.me.x, s.z - this.me.z) < r && Math.abs(s.y - this.me.y) < 2) { this.smelt.add(k); this.c.say(a, b); return; } }
  }
  private glow = 1; private seen = false; private nose = 3;
  private sound(dt: number, h: number) {
    const v = this.voice, m = this.me, shore = clamp(1 - Math.max(0, -m.z - 4) / 70, 0, 1); this.sea = 1; v.bed('sea', 0.03 + 0.15 * shore * (0.75 + 0.25 * Math.sin(this.t * 0.9)), 420 + 260 * Math.sin(this.t * 0.55)); const t = this.town!, mk = this.market ? this.near(t.hose.x, t.hose.z, 55) : 0, tv = this.all('tavern')[0]!, tk = h > 16.5 || h < 1 ? this.near(tv.x, tv.z, 26) : 0; v.bed('crowd', 0.17 * mk + 0.1 * tk, 520 + 160 * Math.sin(this.t * 2.3), 1.1);
    if (mk > 0.1 && Math.random() < dt * 0.55) v.cry(mk, (Math.random() * 60) | 0); if (Math.random() < dt * (this.market ? 0.5 : 0.13) && !this.night) v.gull(0.25 + 0.4 * shore, (Math.random() * 99) | 0);
    const hr = Math.floor(h); if (this.rang < 0) this.rang = hr; else if (hr !== this.rang) { this.rang = hr; const b = this.all('bell')[0]!; if (hr % 3 === 0) v.bell(0.2 + 0.8 * this.near(b.x, b.z, 150), hr === 6 ? 3 : 1 + ((hr / 3) % 4)); if ((this.night || !this.lit) && hr % 2 === 1) v.horn(0.35 + 0.5 * this.near(t.lens.at.x, t.lens.at.z, 160)); }
    if (h > 7 && h < 17 && Math.random() < dt * 0.3) { const s = this.all('wright')[0]!; v.hammer(this.near(s.x, s.z, 50)); } if (tk > 0.05 && h > 17 && this.c.time > this.tuneAt) { this.tuneAt = this.c.time + v.tune(tk, this.bar++, hash32(this.body.def.seed, 3), this.culture.music); }
  }

  // ---- For whoever walks about in it

  override floor(p: V3) { const f = super.floor(p), l = this.seat.local(p, a); if (Math.abs(l.x) > 100 || l.z > 104 || l.z < -70) return f; const q2 = this.plan.padAt(l.x, l.z); if (!q2) return f; const h = this.ground(l.x, l.z); return l.y > h - 0.8 ? Math.max(f, h + this.site.h) : f; }
  override ceiling(p: V3) { const f = super.ceiling(p), l = this.seat.local(p, a); if (Math.abs(l.x) > 100 || l.z > 104 || l.z < -70) return f; const q2 = this.plan.padAt(l.x, l.z); return q2?.open && l.y < q2.y - 1 ? Math.min(f, q2.y - 0.45 + this.site.h) : f; }
  override blocked(p: V3) { if (super.blocked(p)) return true; const l = this.seat.local(p, a); if (Math.abs(l.x) > 100 || l.z > 104 || l.z < -70) return false; const q2 = this.plan.padAt(l.x, l.z); if (!q2) return false; const h = this.ground(l.x, l.z); return l.y < h - 0.02 && (!q2.open || l.y > h - 0.5); }
  acts(feet: V3): Act[] {
    const out: Act[] = [], t = this.town; if (!t || this.far > 190 || !this.quay || feet.distanceToSquared(this.seat.origin) > 4e4) return out; const m = this.me;
    if (this.c.walker?.swimming) { for (const l of this.all('ladder')) if (Math.hypot(l.x - m.x, l.z - m.z) < 3) out.push(this.act(`ladder${l.x},${l.z}`, l.x, 0, l.z, 3.2, 'Climb the ladder', () => { this.voice.slap(0.5); this.put(l.x - l.r * 1.1, 2.5, l.z); this.c.audio.step('metal' as never); })); this.tales?.wet(out); return out; }
    this.crew!.acts(out); this.quay.acts(out); this.tales?.acts(out); return out;
  }
  sights(): Sight[] { const out: Sight[] = []; if (this.far < 190 && !this.c.room) { this.quay?.sights(out); this.tales?.sights(out); this.crew?.sights(out); } return out; }
  goal() { return this.far < 260 ? this.quay?.goal() ?? this.tales?.goal() ?? null : null; }
  scan() { return this.far < 150 ? `${this.stead.name}: ${this.regard.word.toLowerCase()} here. ${this.market ? 'The fish market is on' : this.night ? 'The tavern is open' : 'The quays are at work'}` : null; }
  override dispose() { this.quay?.dispose(); this.crew = null; for (const e of this.extra) e.dispose(); this.voice.bed('sea', 0, 100); this.c.world.fx.remove(this.own); super.dispose(); }
}
const make: SteadMaker = (s, b, c) => new Port(s, b, c);
export default make;

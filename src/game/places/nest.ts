import * as THREE from 'three';
import { lerp, saturate, smoothstep, type Rgb } from '../../core/math';
import { Rng, hash32 } from '../../core/rng';
import { BroodView, sculpt, type BeastKind } from '../../render/brood-body';
import { buildNest, Lie, type Burrow, type NestBuild } from '../../render/nest-look';
import type { PlanetBody } from '../../render/planet';
import { Seat } from '../../render/seat';
import { Tracers } from '../../render/tracers';
import type { Site } from '../../universe/sites';
import { SMALL_ARMS } from '../../universe/smallarms';
import type { SurfaceSample } from '../../universe/terrain';
import { Brood, STATS, type Beast } from '../brood';
import { Between, YIELD, type Axes } from '../brood-host';
import type { Lair } from '../brood-rig';
import { Eggs, together } from '../eggs';
import type { Act, Ctx, Place, PlaceMaker, Sight } from '../field';
import type { GroundArena } from '../firefight';
import type { Quarry, Target } from '../munitions';
import { Skirmish, friends } from '../skirmish';
import { LOGS } from './cave-words';

type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), a = V(), b = V();
/** Milliseconds a frame for building one that is still over the hill. Metres to the fight, to waking them, and to where they stop caring. */
const SPARE = 3, NEAR = 85, WAKE = 25, CARE = 62;
const HUES: readonly Rgb[] = [[1, 0.42, 0.08], [0.95, 0.2, 0.3], [0.5, 1, 0.16], [0.3, 0.75, 1]];

interface Hole { b: Burrow; mesh: THREE.Mesh; hp: number; max: number; mark: Target; /** Seconds to the next lot. */ next: number; hit: number; fall: number; left: number }
interface Charge { hole: Hole; mesh: THREE.Mesh; t: number; beep: number }

/** Holes in the ground with an opinion about visitors. It stops when the holes do. */
class NestPlace implements Place {
  private seat: Seat; private lie: Lie; private work: Generator<void, void> | null; private N: NestBuild | null = null;
  private brood: Brood | null = null; private host!: Between; private T!: Tracers; private eggs!: Eggs; private fight: Skirmish; private targets!: Quarry;
  private holes: Hole[] = []; private charges: Charge[] = []; private anchors: THREE.Object3D[] = [];
  private angry = false; private calm = 0; private met = false; private mum: Beast | null = null; private over: boolean; private open = 0; private pals = false; private quake = 0;
  constructor(readonly site: Site, private body: PlanetBody, private c: Ctx) {
    this.seat = new Seat(body, site.dir, site.h, site.turn); this.lie = new Lie(this.seat); this.over = c.has(site, 'clear'); this.open = c.has(site, 'larder') ? 1 : 0;
    this.fight = new Skirmish(c, { seat: this.seat, guards: [], seed: site.seed, difficulty: 0.9 + 0.2 * site.tier }); this.work = this.build();
  }
  private get kinds(): BeastKind[] { const t = this.site.tier; return ['skitter', 'spitter', ...(t > 1 ? ['ram' as const] : []), ...(t > 2 ? ['mother' as const] : [])]; }
  private *build(): Generator<void, void> {
    const { site, c, seat, lie, body } = this, r = new Rng(hash32(site.seed, 0xee)), hue = r.pick(HUES), S: SurfaceSample = { r: 0, g: 0, b: 0, rock: 0, snow: 0, green: 0, lava: 0, urban: 0 }; yield* lie.fill();
    body.terrain!.surface(site.dir.x, site.dir.y, site.dir.z, site.h, 0.1, S); const N = yield* buildNest(c.world, seat, site.seed, site.tier, lie, hue, [S.r, S.g, S.b], (id) => c.has(site, id)); yield* sculpt(this.kinds);
    const lit = body.lit, T = (this.T = new Tracers(c.world, lit)), view = new BroodView(c.world, lit); T.rich = 1.6; T.floor = (x, _y, z) => lie.at(x, z); N.group.add(view.solid, T.solid);
    // The effects are drawn in a scene of their own, which has never heard of planets.
    for (const g of [view.fx, T.fx]) { const o = new THREE.Group(), was = o.updateMatrixWorld.bind(o); o.updateMatrixWorld = (f) => { o.position.copy(seat.origin).applyQuaternion(body.group.quaternion).add(body.group.position); o.quaternion.copy(body.group.quaternion).multiply(seat.quat); was(f); }; o.add(g); c.world.fx.add(o); this.anchors.push(o); }
    const axes: Axes = {
      feet: (x, out) => (x.feet && !x.room && x.walker?.on.body && x.feet.distanceTo(seat.origin) < CARE + 10 ? seat.local(x.feet, out) : null),
      toFight: (p, out) => { const A = this.arena; seat.global(p.x, p.y, p.z, out); return A ? A.inTo(out, out) : out; }, fromFight: (p, out) => { const A = this.arena; return seat.local(A ? A.outTo(p, out) : out.copy(p), out); }, toFeet: (d, out) => seat.dirGlobal(d, out),
    };
    this.host = new Between(c, axes, () => true, (x) => { if (x === this.mum) this.won(); });
    const holes = N.plan.burrows.map((q, i): Hole => { const max = (190 + 70 * site.tier) * q.size, h: Hole = { b: q, mesh: N.burrows[i]!, hp: c.has(site, q.id) ? 0 : max, max, next: r.range(0.3, 4), hit: 0, fall: 0, left: 1, mark: null! }; h.mark = { key: h, mid: q.pos.clone().setY(q.pos.y + 1.1 * q.size), r: 1.55 * q.size, get dead() { return h.hp <= 0; }, blow: (w) => this.struck(h, w.damage * (w.how === 'blast' ? 2.2 : w.how === 'fire' ? 1.3 : w.how === 'shove' || w.how === 'pull' || w.how === 'lift' || w.how === 'cold' ? 0.3 : 0.8), w.at, w.dir) }; return h; }); this.holes = holes;
    const mound = (h: Hole, x: number, y: number, z: number) => { const k = h.hp > 0 ? 1 : 0.42; return (Math.hypot((x - h.b.pos.x) / 1.5, (y - h.b.pos.y - 0.45 * h.b.size) / (1.95 * k), (z - h.b.pos.z) / 1.5) - h.b.size) * 1.35 * k; };
    const dist = (x: number, y: number, z: number) => { let d = (y - lie.at(x, z)) * 0.88; for (const h of holes) if (Math.abs(x - h.b.pos.x) < 4 && Math.abs(z - h.b.pos.z) < 4) d = Math.min(d, mound(h, x, y, z)); return d; };
    const normal = <P extends { x: number; y: number; z: number }>(x: number, y: number, z: number, out: P): P => { if (!holes.some((h) => Math.abs(x - h.b.pos.x) < 4 && Math.abs(z - h.b.pos.z) < 4)) return lie.normal(x, z, out); const e = 0.12, p = dist(x + e, y, z) - dist(x - e, y, z), q = dist(x, y + e, z) - dist(x, y - e, z), s = dist(x, y, z + e) - dist(x, y, z - e), l = Math.hypot(p, q, s) || 1; out.x = p / l; out.y = q / l; out.z = s / l; return out; };
    const lair: Lair = { dist, normal, nodes: [], floor: (x, _y, z) => lie.at(x, z), ceiling: () => Infinity,
      ray: (p, v, max) => { let t = 0; for (let i = 0; i < 48 && t < max; i++) { const x = p.x + v.x * t, y = p.y + v.y * t, z = p.z + v.z * t, d = dist(x, y, z); if (d < 0.03) return { d: t, normal: normal(x, y, z, { x: 0, y: 1, z: 0 }) }; t += Math.max(0.05, d * 0.85); } return null; },
      push: (p, k) => { for (const h of holes) this.shoulder(p, h.b.pos.x, h.b.pos.z, h.b.size * (h.hp > 0 ? 1.45 : 1.2) + k); if (k < 1.1) for (const q of N.plan.posts) this.shoulder(p, q.x, q.z, q.r + k); } };
    const B = (this.brood = new Brood(lair, this.host, { seed: site.seed, tier: site.tier, hue, hue2: hue, open: true }, view, T));
    if (!this.over) for (let i = 0; i < 2 + site.tier; i++) { const h = holes[i % holes.length]!, t = r.range(0, 6.28), q = h.b.r + r.range(1.2, 3); if (h.hp > 0) B.add({ id: `d${i}`, kind: i === 3 ? 'spitter' : 'skitter', den: 0, up: UP, at: V(h.b.pos.x + Math.cos(t) * q, 0, h.b.pos.z + Math.sin(t) * q).setY(lie.at(h.b.pos.x + Math.cos(t) * q, h.b.pos.z + Math.sin(t) * q)) }); }
    const spots = N.plan.eggs.filter((e) => !c.has(site, e.id)); N.eggs.count = spots.length; this.eggs = new Eggs(c, spots, N.eggs, T, B, (id) => { c.done(site, id); if (!this.over) this.wake(); });
    const self = { line: (f: V3, d: V3, m: number) => { let best = m, got: Hole | null = null; for (const h of holes) { if (h.hp <= 0) continue; a.copy(h.mark.mid).sub(f); const t = a.dot(d), k = h.mark.r ** 2 - (a.lengthSq() - t * t); if (k < 0) continue; const s = Math.max(0, t - Math.sqrt(k)); if (t > 0 && s < best) { best = s; got = h; } } return got ? { d: best, head: false, t: got.mark } : null; }, near: (p: V3, k: number, out: Target[]) => { for (const h of holes) if (h.hp > 0 && h.mark.mid.distanceTo(p) < k + h.mark.r) out.push(h.mark); }, noise: (p: V3, loud: number) => { if (!this.over && p.length() < Math.min(CARE, loud)) this.wake(); } };
    this.targets = together(B.quarry, this.eggs.quarry, self); N.eggs.instanceMatrix.needsUpdate = true; this.N = N; this.lid(); body.group.add(N.group);
  }
  private shoulder(p: { x: number; z: number }, x: number, z: number, k: number) { const dx = p.x - x, dz = p.z - z, l = Math.hypot(dx, dz); if (l < k && l > 1e-3) { p.x = x + (dx / l) * k; p.z = z + (dz / l) * k; } }
  private get arena(): GroundArena | null { return this.fight.fight ? (this.fight.fight.arena as GroundArena) : null; }
  private lid() { const N = this.N!, k = 1.15, w = smoothstep(0, 1, this.open); N.lid.position.copy(N.plan.larder).add(a.set(0, 0.08 + 0.42 * k, 0.3 * k)); N.lid.quaternion.setFromAxisAngle(a.set(1, 0, 0), w * 1.9); N.lid.scale.setScalar(k); }
  private get left() { return this.holes.filter((h) => h.hp > 0).length; }

  // ---- The quarrel

  private wake() {
    this.calm = 0; if (this.angry || this.over || !this.brood) return; this.angry = true; const c = this.c, w = c.walker; for (const h of this.holes) h.next = Math.min(h.next, 2.5);
    if (!this.met) { this.met = true; c.announce(this.site.name, `${this.left} burrows, and somebody home in all of them`, 4.5); c.audio.beast('roar', 0.7, 1.3); if (!c.pack.count('bomb')) c.say('Close the burrows', 'Shoot them until they fall in. A blasting charge is quicker'); else c.say('Close the burrows', 'A blasting charge will do it. So will shooting them'); }
    if (w && !c.armed.drawn && c.armed.kit.owned.length) c.armed.draw(true, w);
  }
  private struck(h: Hole, n: number, at: V3, dir: V3) {
    if (h.hp <= 0 || !this.N) return; h.hp -= n; h.hit = 1; this.wake(); this.T.crumble(at, a.copy(dir).negate(), 0.35 + n / 90, [0.2, 0.13, 0.08]); if (n > 4) this.c.audio.thump(this.host.near(at), 3); if (h.hp <= 0) this.collapse(h);
  }
  private collapse(h: Hole) {
    const { c, N, T } = this, p = h.b.pos; h.hp = 0; h.fall = 1; c.done(this.site, h.b.id); h.mesh.geometry = N!.ruin; this.quake = 1;
    for (let i = 0; i < 7; i++) T.dust(a.set(p.x + Math.cos(i) * 1.2, p.y + 0.3 + i * 0.25, p.z + Math.sin(i) * 1.2), UP, 2.6); T.crumble(a.copy(p).setY(p.y + 1.2), UP, 2.4, [0.2, 0.13, 0.08]); T.mince(a.copy(p).setY(p.y + 0.8), UP, [0.4, 0.24, 0.05], 1.2); this.host.boom(p, 0.55); c.audio.beast('die', this.host.near(p), 1.6);
    const left = this.left; if (left) { c.say('Burrow closed', left === 1 ? 'One to go' : `${left} to go`); for (let i = 0; i < 2; i++) this.out(h, 'skitter'); return; }
    if (this.site.tier === 3 && !this.mum) { c.announce('Something under the larder', 'It has been listening', 4); c.audio.doom(); this.calm = -4; } else this.won();
  }
  private won() {
    if (this.over) return; const { c, site } = this; this.over = true; this.angry = false; c.done(site, 'clear'); c.announce('Nest cleared', this.mum ? 'All of it, and her' : 'What they dragged home is yours', 5); c.audio.discover(); c.found(site, 'Closed, by you');
  }
  /** One more, out of a hole, at some speed. */
  private out(h: Hole, kind: BeastKind) {
    const B = this.brood!, p = h.b.hole, d = h.b.out, x = B.add({ id: `w${B.all.length}-${Math.round(this.c.time * 10)}`, kind, at: p, den: 0, up: UP, size: kind === 'ram' ? 0.85 : 1 }, true); x.rig.place(a.copy(p).setY(Math.max(p.y, this.lie.at(p.x, p.z) + x.rig.ride)), UP, d);
    if (kind === 'ram' || kind === 'spitter') { x.rig.pos.addScaledVector(d, 0.8); x.rig.vel.copy(d).multiplyScalar(4); } else { x.state = 'tumble'; x.t = 0; x.rig.vel.copy(d).multiplyScalar(3 + Math.random() * 2).setY(3); }
    this.T.dust(p, d, 1.2);
  }
  private waves(dt: number) {
    const B = this.brood!, tier = this.site.tier, n = B.living.length, cap = 4 + tier; let rams = 0, spits = 0; for (const x of B.all) if (x.state !== 'dead') { if (x.kind === 'ram') rams++; if (x.kind === 'spitter') spits++; }
    for (const h of this.holes) {
      if (h.hp <= 0 || (h.next -= dt) > 0) continue; if (n >= cap) { h.next = 1.5; continue; } h.next = (13 - tier) * (0.8 + Math.random() * 0.5) * (0.6 + 0.12 * this.left) * (1 + h.left * 0.06); h.left++;
      this.host.voice('chitter', h.b.hole, 1.4); const heavy = tier > 1 && !rams && h.left > 2 && Math.random() < 0.18 * tier; if (heavy) { this.out(h, 'ram'); return; }
      for (let i = 0; i < 1 + (Math.random() < 0.3 + 0.2 * tier ? 1 : 0); i++) this.out(h, 'skitter'); if (h.left > 1 && spits < Math.max(1, tier - 1) && Math.random() < 0.12 + 0.12 * tier) this.out(h, 'spitter'); return;
    }
  }
  private boom(q: Charge) {
    const { c, T, N } = this, p = q.mesh.position.clone(); N!.group.remove(q.mesh); T.blast(p, UP, 1.7); T.scorch(p, UP, 1.6, [0.02, 0.018, 0.016]); this.host.boom(p, 1);
    const arm = SMALL_ARMS.find((s) => s.id === 'breacher')!, list: Target[] = []; this.brood!.quarry.near(p, 6.5, list); this.eggs.quarry.near(p, 3.5, list); for (const t of list) { const d = t.mid.clone().sub(p), l = d.length(); t.blow({ damage: 130 * (1 - l / 8), dir: d.setY(d.y + 0.6).normalize(), at: t.mid.clone(), punch: 13 * (1 - l / 9), how: 'blast', arm }); }
    if (q.hole.hp > 0) this.struck(q.hole, 9999, p, UP); const f = c.feet && !c.room ? this.seat.local(c.feet, b) : null; if (f) { const l = f.distanceTo(p); if (l < 6.5) this.host.hurt(this.host.foes()[0]!, 60 * (1 - l / 6.5), p, f.clone().sub(p).setY(0).normalize().multiplyScalar(11 * (1 - l / 7)).setY(4)); }
  }

  update(dt: number, c: Ctx) {
    if (this.work && !c.room) { const t = performance.now(); while (this.work && performance.now() - t < SPARE) if (this.work.next().done) this.work = null; }
    const N = this.N, B = this.brood; if (!N || !B || this.work || c.room) return;
    const feet = c.feet && c.walker?.on.body ? this.seat.local(c.feet, V()) : null, far = feet ? Math.hypot(feet.x, feet.z) : 999; N.time.value = c.time % 512;
    for (const o of this.anchors) o.visible = far < 400;
    if (far > 330 && !B.hunting) return;
    if (far < NEAR || (this.fight.fight && far < 270)) this.fight.update();
    const f = this.fight.fight, on = f && c.armed.fight === f;
    if (on && !this.pals && this.angry) { this.pals = true; for (const q of friends(c, this.arena, this.arena!.inTo(c.feet!, V()), this.arena!.inDir(c.walker!.look, V()))) f.addAlly(q); }
    this.host.update(dt, B);
    if (!this.over && feet) { for (const h of this.holes) if (h.hp > 0 && h.b.pos.distanceTo(feet) < WAKE * 0.5) this.wake(); if (far < WAKE || B.hunting) this.wake(); }
    if (this.angry) { this.calm += dt; if (far < CARE) { if (far < 45) this.calm = Math.min(this.calm, 1); this.waves(dt); } else if (this.calm > 12) { this.angry = false; for (const x of B.all) if (x.state !== 'dead') { x.aware = 0; x.state = 'idle'; x.goal.copy(x.home); } } }
    // The last of it. She does not use a door.
    if (!this.over && !this.left && this.site.tier === 3 && !this.mum && feet && far < CARE) { this.calm += dt; this.quake = 1; if (Math.random() < dt * 9) this.T.dust(a.set((Math.random() - 0.5) * 6, N.plan.larder.y + 0.2, (Math.random() - 0.5) * 6), UP, 2); if (this.calm > 0) { const at = a.copy(N.plan.larder).setZ(N.plan.larder.z + 2.2).clone(); at.y = this.lie.at(at.x, at.z); this.mum = B.add({ id: 'mum', kind: 'mother', at, den: 0, up: UP, size: 0.82 }, true); this.T.blast(at, UP, 1.4); for (let i = 0; i < 10; i++) this.T.dust(b.set(at.x + Math.cos(i) * 2, at.y + 0.4, at.z + Math.sin(i) * 2), UP, 3.4); this.host.boom(at, 1); this.host.voice('roar', at, 2.6); this.mum.rig.now.crouch = 2.2; c.announce('Brood mother', 'All of this was hers', 4); } }
    B.update(dt, c.time); B.draw(b.copy(feet ?? V(999)));
    if (feet) this.eggs.update(dt, feet, c.walker?.speed ?? 0);
    this.quake = Math.max(0, this.quake - dt * 0.8); if (this.quake > 0.2 && far < 30) c.shake(0.12 * this.quake);
    for (const h of this.holes) if (h.hit > 0 || h.fall > 0) { h.hit = Math.max(0, h.hit - dt * 4); h.fall = Math.max(0, h.fall - dt * 1.7); const s = h.b.size, w = h.hit * 0.05 * Math.sin(c.time * 60); h.mesh.position.set(h.b.pos.x + w, h.b.pos.y, h.b.pos.z - w); h.mesh.scale.set(s * lerp(1, 0.8, h.fall), s * lerp(1, 1.9, h.fall ** 2), s * lerp(1, 0.8, h.fall)); }
    for (let i = this.charges.length - 1; i >= 0; i--) { const q = this.charges[i]!; q.t -= dt; if ((q.beep -= dt) < 0) { q.beep = 0.08 + q.t * 0.14; c.audio.tink('sidearm', this.host.near(q.mesh.position) * 0.8, 0.9); this.T.spark(a.copy(q.mesh.position).setY(q.mesh.position.y + 0.15), UP, 'sidearm'); } if (q.t <= 0) { this.charges.splice(i, 1); this.boom(q); } }
    if (c.has(this.site, 'larder') && this.open < 1) { this.open = Math.min(1, this.open + dt * 2); this.lid(); }
  }

  acts(planet: V3): Act[] {
    const N = this.N, B = this.brood, { c, site, seat } = this; if (!N || !B || !c.feet) return []; const feet = seat.local(planet, V()); if (Math.hypot(feet.x, feet.z) > 45) return []; const out: Act[] = [], g = (p: V3) => seat.global(p.x, p.y, p.z, V());
    for (const h of this.holes) if (h.hp > 0 && h.b.pos.distanceTo(feet) < h.b.r + 2.4 && !this.charges.some((q) => q.hole === h)) { const d = feet.clone().sub(h.b.pos).setY(0).normalize(), p = h.b.pos.clone().addScaledVector(d, h.b.r + 0.1); p.y = this.lie.at(p.x, p.z) + 0.12; out.push({ key: h.b.id, pos: g(p), reach: 2.6, label: 'Set a blasting charge', hold: 0.8, off: c.pack.count('bomb') ? null : 'No blasting charges. Shooting it works too', do: () => { if (!c.pack.take('bomb', 1)) return; const m = new THREE.Mesh(N.charge, N.mat); m.position.copy(p); N.group.add(m); this.charges.push({ hole: h, mesh: m, t: 4, beep: 0 }); c.audio.reload(); c.say('Four seconds', 'Be somewhere else'); this.wake(); } }); }
    if (!c.has(site, 'larder') && N.plan.larder.distanceTo(feet) < 3.5) out.push({ key: 'larder', pos: g(N.plan.larder), reach: 2.4, label: 'Open the larder', hold: 1, off: this.over ? null : 'Not with the burrows still open', do: () => { c.done(site, 'larder'); c.loot(site, site.tier > 1 ? 'hoard' : 'locker', 71, 'What they dragged home'); c.loot(site, 'nest', 72, 'And what they made themselves'); } });
    const by = N.plan.body; if (by && by.pos.distanceTo(feet) < 3) { const had = c.has(site, 'visitor'), L = new Rng(site.seed ^ 77).pick(LOGS); out.push({ key: 'visitor', pos: g(by.pos), reach: 2, label: had ? 'Read the log again' : 'Go through the pockets', hold: had ? 0 : 0.7, do: () => { if (!had) { c.done(site, 'visitor'); c.loot(site, 'body', 73, 'They will not miss it'); } c.read(L.title, L.text); } }); }
    out.push(...this.eggs.acts(feet, g));
    for (const x of B.all) if (x.state === 'dead' && !x.picked && x.t > 0.8 && x.rig.lost.size < 6 && x.rig.pos.distanceTo(feet) < 2.4 + x.rig.ride * 0.6) out.push({ key: `b${x.id}`, pos: g(x.rig.pos), reach: 2.3 + x.rig.ride * 0.6, label: YIELD[x.kind].label, hold: 0.5, do: () => { x.picked = true; const got: { id: string; n: number }[] = [], r = new Rng(hash32(site.seed, (x.age * 100) | 0)); for (const [id, p, lo, hi] of YIELD[x.kind].items) if (r.chance(p)) got.push({ id, n: r.int(lo, hi) }); c.audio.splat(0.7); c.audio.confirm(); c.say(STATS[x.kind].name, c.pack.loot({ items: got, credits: 0, arm: null })); } });
    return out;
  }
  sights(planet: V3): Sight[] {
    const N = this.N; if (!N || !this.angry) return []; const f = this.seat.local(planet, V()); if (Math.hypot(f.x, f.z) > CARE) return []; const out: Sight[] = [], g = (p: V3, y: number) => this.seat.global(p.x, p.y + y, p.z, V());
    for (const h of this.holes) if (h.hp > 0) out.push({ key: h.b.id, pos: g(h.b.pos, 3.6 * h.b.size), label: 'Burrow', sub: h.hp < h.max ? `${Math.max(1, Math.round((h.hp / h.max) * 100))}%` : undefined, job: true, edge: true });
    const m = this.mum; if (m && m.state !== 'dead') out.push({ key: 'mum', pos: g(m.rig.pos, 2.6), label: 'Brood mother', sub: `${Math.max(1, Math.round((m.hp / m.max) * 100))}%`, job: true, edge: true });
    return out;
  }
  readonly quarry: Quarry = {
    line: (f, d, m) => { if (!this.targets) return null; const h = this.targets.line(this.seat.local(f, V()), this.seat.dirLocal(d, V()), m); return h ? { ...h, t: this.turned(h.t) } : null; },
    near: (at, r, out) => { if (!this.targets) return; const l: Target[] = []; this.targets.near(this.seat.local(at, V()), r, l); for (const t of l) out.push(this.turned(t)); },
    noise: (at, loud) => this.targets?.noise!(this.seat.local(at, V()), loud),
  };
  /** The same thing, as the planet would put it. */
  private turned(t: Target): Target { const S = this.seat, m = V(); return { key: t.key, r: t.r, get dead() { return t.dead; }, meek: t.meek, get mid() { return S.global(t.mid.x, t.mid.y, t.mid.z, m); }, blow: (w) => t.blow({ ...w, dir: S.dirLocal(w.dir, V()), at: S.local(w.at, V()) }) }; }
  collide(p: V3, r: number) { const N = this.N; if (!N || p.distanceToSquared(this.seat.origin) > 1600) return; const l = this.seat.local(p, a), x = l.x, z = l.z; for (const h of this.holes) if (l.y < h.b.pos.y + (h.hp > 0 ? 2.6 : 0.5) * h.b.size) this.shoulder(l, h.b.pos.x, h.b.pos.z, h.b.size * (h.hp > 0 ? 1.55 : 0.4) + r); for (const q of N.plan.posts) if (l.y < this.lie.at(q.x, q.z) + 3) this.shoulder(l, q.x, q.z, q.r + r); this.shoulder(l, 0, 0, 0.55 + r); if (Math.abs(l.x - x) + Math.abs(l.z - z) > 1e-5) this.seat.global(l.x, l.y, l.z, p); }
  blocked(p: V3) { if (!this.N || p.distanceToSquared(this.seat.origin) > 1600) return false; const l = this.seat.local(p, a); return this.holes.some((h) => h.hp > 0 && l.distanceTo(h.mark.mid) < h.mark.r); }
  scan(planet: V3) { if (planet.distanceTo(this.seat.origin) > 300) return null; return this.over ? 'An old nest. Nobody is in' : `${this.left || 'Several'} burrows, warm. ${saturate(this.site.tier / 3) === 1 ? 'Something large underneath' : 'They have noticed the scan'}`; }
  dispose() {
    this.fight.dispose(); this.brood?.dispose(); for (const o of this.anchors) this.c.world.fx.remove(o); if (this.N) { this.body.group.remove(this.N.group); this.N.dispose(); }
  }
}
export const nest: PlaceMaker = (site, body, c) => new NestPlace(site, body, c);

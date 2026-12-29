import * as THREE from 'three';
import { TAU, damp, type Rgb } from '../../core/math';
import { Rng, hash32 } from '../../core/rng';
import { Hulk, hulkMat, shadeHulk } from '../../render/hulkkit';
import { patchLit } from '../../render/lit';
import type { PlanetBody } from '../../render/planet';
import { settle } from '../../render/seakit';
import { livery, type Glints } from '../../render/stationkit';
import { drawBag, drawCargo, drawSub, drawSunk, sunkLook } from '../../render/sunkship';
import { outOf3, type Frame, type P3 } from '../../universe/bulk';
import { properName } from '../../universe/names';
import type { Site } from '../../universe/sites';
import { planSunk, type SunkPlan } from '../../universe/sunkplan';
import type { Act, Ctx, Sight } from '../field';
import type { Quarry } from '../munitions';
import { Eel } from './eel';
import { V, type V3 } from './open';
import { SeaPlace, preyOf } from './sea';
import { Crabs, Jellies } from './sealife';

interface Crated { i: number; group: THREE.Group; bag: THREE.Object3D; state: 'down' | 'rising' | 'top' | 'gone' | 'theirs'; leg: number; full: number; v: number }
interface Rival { sub: THREE.Group; at: V3; yaw: number; state: 'wait' | 'race' | 'grab' | 'lift' | 'leave' | 'gone'; job: number; clock: number; hp: number; hailed: boolean; name: string; shot: number }
/** Why she is down here, according to the last person who minded. */
const LOGS = [
  (n: string) => `Day 31. Fair wind, or what passes for one.\n\nDay 32. The cook says the soup moved to one side of the pot and stayed there. I have told the cook that soup does that.\n\nDay 33. It does not do that. We have a list of four degrees. I have had the cargo moved to the other side.\n\nDay 34. We now have a list of nine degrees the other way. I would like it written down that ${n} was a good ship and that I was bad at sums.`,
  (n: string) => `Loaded at night, which is never a good sign. One crate has a guard. The guard will not say what is in it and has asked twice how deep the water is here.\n\nSecond day out. Struck something. It was not on the chart. It was, however, on the guard's chart.\n\nEverybody is in the boats, including the guard, who is smiling. ${n} is going down by the stern. I have locked the strong room and swallowed the key, out of spite.`,
  (n: string) => `The new engine is quieter than the old one. The engineer is very pleased.\n\nThe new engine is quieter still. The engineer has gone below to be pleased at it more closely.\n\nThe new engine is silent. There is water where the engineer was standing. The engineer is up here now, and is less pleased.\n\nWhoever finds ${n}: finders keep, as far as I am concerned. Signed, the master, with a wet pen.`,
  (n: string) => `A light under the water, off the port bow, keeping pace. The crew say it is a good omen. The crew say that about everything.\n\nThe light is larger. It has a friend.\n\nI have been asked to note that we were rammed by an omen. ${n} is making water in two holds. The boats are away. I am going to finish my tea.`,
] as const;

/** A ship on the bottom: what she carried, who has moved in, and who else has come for it. */
export class SunkenPlace extends SeaPlace {
  readonly plan: SunkPlan; private crates: Crated[] = []; private doors = new Map<string, THREE.Object3D>(); private hulk: THREE.Material; private clean: THREE.Material; private foe: Rival | null = null; private eels: Eel[] = []; private jel: Jellies | null = null; private crabs: Crabs | null = null; private name: string; private spit = 0; private pair: THREE.Group[] = [];
  protected override hits: Quarry | null = null;
  constructor(site: Site, body: PlanetBody, c: Ctx) {
    super(site, body, c, livery(null));
    const P = this.plan = planSunk({ seed: site.seed, tier: site.tier }, this.ground), r = new Rng(hash32(site.seed, 0x5a)), L = this.water, look = sunkLook(site.seed);
    this.name = site.name.replace(/, sunk$/, ''); this.hail = P.rig === 'steel' ? 'She broke in two on the way down' : 'Older than the charts that do not show her';
    for (const l of P.solids.lumps) this.B.add(l);
    this.clear([{ x: P.stern.x, z: P.stern.z + P.lines.L * 0.25, r: P.lines.L * 0.3 }, { x: P.bow.x, z: P.bow.z - P.lines.L * 0.2, r: P.lines.L * 0.3 }]);
    const own = this.soil(); this.hulk = hulkMat(body.lit, c.world.tex.detail, this.rocks.uTime, { line: P.lines.D * 0.52, under: look.under, grown: 1, turf: L.turf, crust: L.crust, silt: [own[0] * 0.75, own[1] * 0.75, own[2] * 0.75] });
    this.clean = hulkMat(body.lit, c.world.tex.detail, this.rocks.uTime, { line: -99, under: look.under, grown: 0, turf: L.turf, crust: L.crust, silt: own }); this.bin.push(this.hulk, this.clean);
    for (const [i, id] of (['engine', 'strong'] as const).entries()) if (this.has(`cut${i}`)) this.B.open(id);
    for (const stern of [true, false]) this.hull(stern, look);
    this.later(() => this.overgrow(r)); this.plant(site.seed);
    this.later(() => P.cargo.forEach((q, i) => this.crate(i, q.rare)));
    this.later(() => this.lodgers(r)); this.later(() => this.mirror());
    if (P.rivals && !this.has('dealt')) this.later(() => this.rivals(r));
    const quarries = () => [...this.eels.map((e) => e.quarry), ...(this.crabs ? [this.crabs.quarry] : []), ...(this.prey ? [this.prey] : [])];
    this.hits = { line: (f, d, m) => { let b: ReturnType<Quarry['line']> = null, far = m; for (const q of quarries()) { const h = q.line(f, d, far); if (h) { b = h; far = h.d; } } return b; }, near: (a, n, o) => { for (const q of quarries()) q.near(a, n, o); } };
  }
  private prey: Quarry | null = null;

  // ---- Putting it down

  private set(g: THREE.Object3D, f: Frame) { const t = f.t; g.quaternion.setFromRotationMatrix(new THREE.Matrix4().set(t[0], t[3], t[6], 0, t[1], t[4], t[7], 0, t[2], t[5], t[8], 0, 0, 0, 0, 1)); g.position.set(f.x, f.y, f.z); }
  private hull(stern: boolean, look: ReturnType<typeof sunkLook>) {
    const P = this.plan, f = P.frame(stern), g = new THREE.Group(), self = this; this.set(g, f); this.group.add(g); this.pair.push(g);
    this.slow.add((function* (): Generator<void, void> {
      const { hulk, doors } = drawSunk(P, stern, look, self.site.seed), turn = (n: readonly [number, number, number]) => { const t = f.t; return [t[0] * n[0] + t[3] * n[1] + t[6] * n[2], t[1] * n[0] + t[4] * n[1] + t[7] * n[2], t[2] * n[0] + t[5] * n[1] + t[8] * n[2]] as [number, number, number]; }, ray = (x: number, y: number, z: number, a: number, b: number, c: number, m: number) => (y < self.ground(x, z) ? 0 : self.B.ray(x, y, z, a, b, c, m)); yield;
      const light = yield* shadeHulk(hulk, ray, (p) => outOf3(f, p[0], p[1], p[2]), turn); if (self.gone) return;
      self.mesh(hulk.build(light), g, self.hulk); yield;
      for (const [id, k] of doors) { const s = yield* shadeHulk(k, ray, (p) => outOf3(f, p[0], p[1], p[2]), turn, 0.08), m = self.mesh(k.build(s), g, self.hulk); m.visible = !self.has(`cut${id === 'engine' ? 0 : 1}`); self.doors.set(id, m); }
    })(), () => 0);
  }
  /** Drops lines on her from above and from the sides, and plants whatever settles there. */
  private overgrow(r: Rng) {
    const P = this.plan, B = this.B, n = (this.c.world.quality === 'low' ? 260 : 420), L = P.lines.L;
    for (let i = 0; i < n; i++) {
      const s = r.chance(0.5), f = P.frame(s), z = r.range(s ? P.lines.cut : -L / 2, s ? L / 2 : P.lines.cut), side = r.pick([-1, 0, 0, 1]), o = outOf3(f, side ? side * 14 : r.range(-7, 7), side ? r.range(1.5, 9.5) : 22, z), to = outOf3(f, side ? 0 : r.range(-7, 7), side ? r.range(2, 9) : 0, z), l = Math.hypot(to[0] - o[0], to[1] - o[1], to[2] - o[2]), d = [(to[0] - o[0]) / l, (to[1] - o[1]) / l, (to[2] - o[2]) / l] as const, t = B.ray(o[0], o[1], o[2], ...d, l); if (t >= l - 0.1) continue;
      const x = o[0] + d[0] * t, y = o[1] + d[1] * t, zz = o[2] + d[2] * t; if (y < this.ground(x, zz) + 0.2) continue; const e = 0.1, gx = B.dist(x + e, y, zz) - B.dist(x - e, y, zz), gy = B.dist(x, y + e, zz) - B.dist(x, y - e, zz), gz = B.dist(x, y, zz + e) - B.dist(x, y, zz - e), m = Math.hypot(gx, gy, gz) || 1, q = settle(r, this.water, { x, y, z: zz }, { x: gx / m, y: gy / m, z: gz / m }, 0.72); if (B.ceiling(x, y - 0.5, zz, 3) < 99 && q.kind === 'table') continue; this.sown.push(q);
    }
    for (let i = 0; i < 160; i++) { const a = r.range(0, TAU), d = 8 + 40 * Math.sqrt(r.next()), x = Math.cos(a) * d, z = Math.sin(a) * d, y = this.ground(x, z); if (B.dist(x, y + 0.5, z) > 0.6) this.sown.push({ kind: 'grass', at: { x, y, z }, n: { x: 0, y: 1, z: 0 }, s: r.range(0.6, 1.2), c: [0.16, 0.3, 0.06], yaw: a * 7 }); }
  }
  private boxGeo: Record<string, THREE.BufferGeometry> = {};
  private crate(i: number, rare: boolean) {
    const q = this.plan.cargo[i]!, g = new THREE.Group(), k = `c${rare ? 9 : i % 3}`, geo = (this.boxGeo[k] ??= (() => { const h = new Hulk(); drawCargo(h, rare, i); const b = h.build(); this.bin.push(b); return b; })()), bg = (this.boxGeo.bag ??= (() => { const h = new Hulk(); drawBag(h); const b = h.build(); this.bin.push(b); return b; })());
    this.set(g, { ...this.plan.frame(q.stern), ...q.at }); g.rotateY(q.r * 0.4); this.group.add(g); const box = new THREE.Mesh(geo, this.clean), bag = new THREE.Mesh(bg, this.clean); box.castShadow = box.receiveShadow = true; bag.position.y = 1.18; bag.visible = false; g.add(box, bag);
    const c: Crated = { i, group: g, bag, state: 'down', leg: 0, full: 0, v: 0 }; this.crates.push(c);
    if (this.has(`got${i}`) || this.has(`lost${i}`)) { c.state = 'gone'; g.visible = false; this.B.open(`cargo${i}`); } else if (this.has(`up${i}`)) { c.state = 'top'; this.float(c); }
  }
  /** Bobbing about at the top, roughly over where it came from. */
  private float(c: Crated) { const p = this.plan.cargo[c.i]!.path.at(-1)!; c.group.position.set(p.x, this.top - 2.3, p.z); c.group.rotation.set(0, c.i, 0); c.bag.visible = true; c.bag.scale.setScalar(1); c.full = 1; this.B.open(`cargo${c.i}`); }
  private lodgers(r: Rng) {
    const P = this.plan, c = this.c, L = this.water.live;
    if (P.lodger === 'eels') P.dens.forEach((d, i) => {
      if (this.has(`eel${i}`)) return; const mouth = { x: d.at.x + d.out.x * 2.5, y: d.at.y + 0.2, z: d.at.z + d.out.z * 2.5 };
      const e = new Eel(this, { inside: d.at, out: d.out, mouth, vent: d.at, reach: 3, coil: 0.95, hp: 60 + 60 * this.site.tier, bite: 8 + 5 * this.site.tier, met: () => c.say('Somebody has the cabin', 'They did not hear you knock', true), gone: () => { this.done(`eel${i}`); c.say('It has gone down a pipe', 'You would not have thought it would fit'); } }); this.eels.push(e); this.slow.add(e.build(), () => 5);
    });
    else if (P.lodger === 'jellies') { const q = P.lines, z = (f: number) => q.b2 + (q.end - q.b2) * f, at = (s: boolean, x: number, y: number, zz: number): P3 => { const [a, b, d] = outOf3(P.frame(s), x, y, zz); return { x: a, y: b, z: d }; }; this.jel = new Jellies(this, [at(true, 0, q.tween + 1.7, z(0.2)), at(true, 0.2, q.tween + 1.8, z(0.5)), at(true, -0.2, q.tween + 1.6, z(0.8)), at(true, 3, q.low + 2.2, q.b2 + 3), at(false, 0, q.low + 4, (q.b1 + q.cut) / 2), at(false, 2, q.D + 3, q.b1 + 3), at(true, 0, q.D + 3.4, q.b2)], r.pick(L), this.liveMat, r.int(0, 1e6)); }
    else { const q = P.lines; this.crabs = new Crabs(this, P.stern, [0.12, 0.35, 0.6, 0.85].map((f) => ({ x0: -0.75, x1: 0.75, y: q.tween, z0: q.b2 + (q.end - q.b2) * f - 1.4, z1: q.b2 + (q.end - q.b2) * f + 1.2 })).concat([{ x0: -2.6, x1: -0.6, y: q.low, z0: q.b2 + 1, z1: q.b3 - 1 }]).map((p) => (p.y === q.tween && Math.abs((p.z0 + p.z1) / 2 - (q.b2 + 3.6)) < 2.4 ? { ...p, z0: q.b2 + 5, z1: q.b2 + 6.6 } : p)), [0.42, 0.12, 0.05], this.clean, r.int(0, 1e6)); }
  }
  /** The bit of air that never got out, seen from under it. */
  private mirror() {
    const k = this.plan.pocket, [x, , z] = outOf3(this.plan.stern, k.x, this.plan.lines.D - 0.6, k.z), f = this.plan.stern.t, g = new THREE.PlaneGeometry(k.hx * 2 - 0.2, k.hz * 2 - 0.2, 1, 1).rotateX(Math.PI / 2), u = this.rocks.uTime;
    const m = patchLit(new THREE.MeshStandardMaterial({ color: 0x9fb8bc, roughness: 0.12, metalness: 0.2, side: THREE.DoubleSide }), this.body.lit, { key: 'pocket', uniforms: { uTime: u, uDetail: { value: this.c.world.tex.detail } }, vertPars: 'varying vec3 vAt;', vertBegin: 'vAt = position;', fragPars: 'varying vec3 vAt; uniform float uTime; uniform sampler2D uDetail;', normal: 'normal = normalize(normal + (texture2D(uDetail, vAt.xz * 0.35 + uTime * 0.02).rgb - 0.5) * 0.7 + (texture2D(uDetail, vAt.zx * 0.8 - uTime * 0.03).rgb - 0.5) * 0.4);', emissive: 'totalEmissiveRadiance += vec3(0.02, 0.03, 0.032);' });
    const q = new THREE.Mesh(g, m); q.position.set(x, k.level, z); q.rotation.y = Math.atan2(f[6], f[8]); this.group.add(q); this.bin.push(g, m);
  }

  // ---- What happens

  tick(dt: number) {
    if (this.far > 420) return; const c = this.c;
    for (const q of this.crates) this.lift(q, dt);
    if (this.foe) this.compete(this.foe, dt);
    if (this.far > 110) return;
    for (const e of this.eels) e.update(dt); this.jel?.update(dt); this.crabs?.update(dt);
    // Cutting takes light and noise, and boils a certain amount of sea.
    const at = this.cutting(); if (at) { this.spit += dt; if (Math.random() < dt * 26) this.bubble(at, 3, 0.25, 0.02); if (this.spit > 0.22) { this.spit = 0; c.audio.scrape(0.6); c.shake(0.05); } }
  }
  private cutting(): V3 | null { if (!this.wet || !this.c.free || !this.c.input.held('KeyE')) return null; for (const [i, k] of (['engine', 'strong'] as const).entries()) { const s = this.plan.spot[k]; if (!this.has(`cut${i}`) && this.gap({ x: s.x, y: s.y + 1.1, z: s.z }) < 1.9) return V(s.x, s.y + 1.2, s.z); } return null; }
  private open(i: number, id: string) { const s = this.plan.spot[i ? 'strong' : 'engine']; this.done(`cut${i}`); this.B.open(id); const m = this.doors.get(id); if (m) m.visible = false; this.c.audio.crash(9, 0.7); this.bubble({ x: s.x, y: s.y + 1.2, z: s.z }, 40, 0.8, 0.035); this.c.say(i ? 'The strong room is open' : 'The engine room is open', i ? 'It was a good door' : 'It has been shut a long time and smells of it, even down here'); }

  private lift(q: Crated, dt: number) {
    if (q.state === 'gone' || q.state === 'down' || q.state === 'theirs') return; const p = q.group.position;
    q.full += (1 - q.full) * damp(1.1, dt); q.bag.scale.setScalar(0.35 + 0.65 * q.full);
    if (q.state === 'top') { p.y = this.top - 2.35 + 0.16 * Math.sin(this.t * 0.9 + q.i); q.group.rotation.z = 0.08 * Math.sin(this.t * 0.7 + q.i); return; }
    // It fills, thinks about it, and goes; faster as the air in it finds more room.
    const path = this.plan.cargo[q.i]!.path, to = q.leg < path.length ? path[q.leg]! : { ...path.at(-1)!, y: this.top - 2.35 }, d = V(to.x - p.x, to.y - p.y, to.z - p.z), l = d.length(), want = q.full < 0.55 ? 0 : q.leg < path.length ? 1.25 : 3.4; q.v += (want - q.v) * damp(1.3, dt);
    if (Math.random() < dt * 9) this.bubble({ x: p.x, y: p.y + 1.3, z: p.z }, 2, 0.4, 0.02); if (l < 0.12 + q.v * dt) { if (q.leg++ >= path.length) { q.state = 'top'; this.done(`up${q.i}`); this.c.audio.splash(0.5); this.c.say('A crate is up', 'Bobbing about at the top, waiting for somebody'); } } else p.addScaledVector(d, (q.v * dt) / l);
    q.group.quaternion.slerp(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, this.t * 0.2 + q.i, 0)), damp(0.8, dt));
  }
  private hook(q: Crated) { q.state = 'rising'; q.leg = 0; q.full = 0; q.bag.visible = true; this.B.open(`cargo${q.i}`); this.c.audio.bubbles(8, 1); this.bubble(q.group.position, 30, 0.6, 0.03); this.c.say('Lift bag', 'Up it goes. Do not be over it'); this.foeSees(); }
  private haul(q: Crated) { const rare = this.plan.cargo[q.i]!.rare; q.state = 'gone'; q.group.visible = false; this.done(`got${q.i}`); this.c.loot(this.site, rare ? 'hoard' : 'wreck', 20 + q.i, rare ? 'The crate with the guard' : 'Salvage'); if (this.crates.every((k) => k.state === 'gone')) { this.c.say('That was the last of her cargo', `${this.name} can have her sleep back`); this.c.deals.earn(80 * this.site.tier); } }

  // ---- The other lot

  private rivals(r: Rng) {
    const g = new THREE.Group(), k = new Hulk(), paint = r.pick([[0.55, 0.3, 0.02], [0.42, 0.06, 0.04], [0.3, 0.34, 0.3]] as Rgb[]), b = this.plan.berth; drawSub(k, paint); const geo = k.build(); this.bin.push(geo); const m = new THREE.Mesh(geo, this.clean); m.castShadow = true; g.add(m); this.group.add(g);
    const f: Rival = this.foe = { sub: g, at: V(b.x, Math.max(b.y, this.ground(b.x, b.z) + 3), b.z), yaw: 0, state: 'wait', job: -1, clock: 0, hp: 160 + 60 * this.site.tier, hailed: false, name: properName(r), shot: 0 }; g.position.copy(f.at);
    this.prey = preyOf({ place: this, r: 1.7, dead: () => f.state === 'gone' || f.state === 'leave', mid: () => f.at, near: (p) => p.distanceTo(f.at) - 1.4, ray: (o, d, max) => { const k2 = V().copy(f.at).sub(o).dot(d), off = V().copy(o).addScaledVector(d, k2).distanceTo(f.at); return k2 > 0 && k2 < max + 1.3 && off < 1.35 ? { t: Math.max(0.1, k2 - Math.sqrt(1.83 - off * off)), head: false } : null; }, blow: (q) => this.struck(f, q.damage) });
  }
  private foeSees() { const f = this.foe; if (f?.state === 'wait' && f.hailed) { f.state = 'race'; f.clock = 6; this.c.shout(f.name, 'So that is how it is. Right. Winch down.'); } }
  private struck(f: Rival, n: number) {
    f.hp -= n; this.bubble(f.at, 8, 0.8, 0.03); this.c.audio.rap('metal', 0.8, 1); if (f.shot++ === 0) this.c.shout(f.name, 'That is a window you are shooting at. I am behind it.');
    if (f.hp <= 0 || f.shot > 9) { if (f.job >= 0) this.drop(f); f.state = 'leave'; f.clock = 0; this.done('dealt'); this.c.shout(f.name, 'Keep it. Keep all of it. I have a cousin in insurance and I will be telling them about you.'); }
  }
  /** Lets go of whatever they had hold of; it finishes the trip by itself. */
  private drop(f: Rival) { const q = this.crates[f.job]; if (q && q.state === 'theirs') { q.state = 'rising'; q.bag.visible = true; q.full = 0.3; q.v = 0; } f.job = -1; }
  private compete(f: Rival, dt: number) {
    if (f.state === 'gone') return; const c = this.c, g = f.sub; f.clock += dt; let to = V().copy(f.at), pace = 2.6;
    if (f.state === 'wait') { const b = this.plan.berth; to = V(b.x + Math.sin(this.t * 0.2) * 1.6, Math.max(b.y, this.ground(b.x, b.z) + 3) + 0.4 * Math.sin(this.t * 0.5), b.z + Math.cos(this.t * 0.17) * 1.6); pace = 0.7; if (this.wet && !f.hailed && this.gap(f.at) < 42) { f.hailed = true; c.shout(f.name, 'You there, in the coat. This wreck is spoken for. Come over here and be spoken to.'); c.audio.sonar(); } }
    else if (f.state === 'race') { const next = this.crates.filter((q) => q.state === 'down').sort((x, y) => Number(this.plan.cargo[x.i]!.rare) - Number(this.plan.cargo[y.i]!.rare))[0]; if (!next) { if (f.clock > 4) { f.state = 'leave'; f.clock = 0; this.done('dealt'); c.shout(f.name, 'That is the lot, then. No hard feelings. Some.'); } } else if (f.clock > 9) { f.job = next.i; f.state = 'grab'; f.clock = 0; } }
    else if (f.state === 'grab' || f.state === 'lift') {
      const q = this.crates[f.job]!, path = this.plan.cargo[f.job]!.path, over = path.at(-1)!;
      if (f.state === 'grab') { to = V(over.x, over.y + 3.4, over.z); if (q.state !== 'down') { f.state = 'race'; f.clock = 0; f.job = -1; } else if (f.at.distanceTo(to) < 0.8) { if (f.clock > 100) f.clock = 100; if ((f.shot === 0 ? f.clock : 99) > 5) { q.state = 'theirs'; q.leg = 0; f.state = 'lift'; f.clock = 0; this.B.open(`cargo${f.job}`); c.audio.whirr(0.4, 0, 0); } } else f.clock = 0; }
      else { const p = q.group.position, legs = path.length; if (q.leg < legs) { const n = path[q.leg]!, d = V(n.x - p.x, n.y - p.y, n.z - p.z), l = d.length(); if (l < 0.1) q.leg++; else p.addScaledVector(d, Math.min(1, (1.3 * dt) / l)); to = V(over.x, over.y + 3.4, over.z); } else { to = V(over.x, this.top + 3, over.z); pace = 2.2; p.set(f.at.x, f.at.y - 2.9, f.at.z); if (f.at.y > this.top - 2.4) { q.state = 'gone'; q.group.visible = false; this.done(`lost${q.i}`); c.say('They have one', `${f.name} is waving`, true); f.state = 'race'; f.clock = -14; f.job = -1; } } }
    } else { to = V(f.at.x + 60, this.top - 3, f.at.z + 40); pace = 4.5; if (f.clock > 22) { f.state = 'gone'; g.visible = false; return; } }
    const d = to.sub(f.at), l = d.length(); if (l > 0.05) f.at.addScaledVector(d, Math.min(1, (Math.min(pace, l) * dt) / l)); this.B.push(f.at, 1.2); f.at.y = Math.max(f.at.y, this.ground(f.at.x, f.at.z) + 1.6);
    const look = f.state === 'wait' && this.wet && this.gap(f.at) < 45 ? Math.atan2(this.me.x - f.at.x, this.me.z - f.at.z) : Math.hypot(d.x, d.z) > 0.6 ? Math.atan2(d.x, d.z) : f.yaw; f.yaw += Math.atan2(Math.sin(look - f.yaw), Math.cos(look - f.yaw)) * damp(1.2, dt);
    g.position.copy(f.at); g.rotation.set(0.03 * Math.sin(this.t * 0.8), f.yaw, 0.04 * Math.sin(this.t * 0.6), 'YXZ'); if (l > 0.8 && Math.random() < dt * 14) this.bubble({ x: f.at.x - Math.sin(f.yaw) * 2, y: f.at.y + 0.2, z: f.at.z - Math.cos(f.yaw) * 2 }, 2, 0.3, 0.018);
  }
  private argue(line?: string) {
    const f = this.foe!, c = this.c, left = this.crates.filter((q) => q.state === 'down').length, pay = 150 * this.site.tier, who = { name: f.name, title: 'Salvage, in a small submersible', radio: true }, off = (l: string) => { f.state = 'leave'; f.clock = 0; this.done('dealt'); this.say(who, l, [], 'Safe home'); };
    this.say(who, line ?? 'We have been watching this wreck for a week. Admittedly from the surface, and there was lunch. She is ours by any decent reading of the law.', [
      ...(this.has('log') ? [{ label: 'Her master wrote it down: finders keep', note: 'You have the log', pick: () => off('Let me see that. Hm. Wet pen. Well, I can read, which is more than my cousin can. She is yours.') }] : []),
      { label: 'One crate for you, and the rest is mine', note: `They take one of ${left}`, off: left > 1 ? undefined : 'There is not enough of it left to divide', pick: () => { const q = this.crates.find((k) => k.state === 'down' && !this.plan.cargo[k.i]!.rare); if (q) { q.state = 'gone'; q.group.visible = false; this.B.open(`cargo${q.i}`); this.done(`lost${q.i}`); } off('One. In writing? No, you are right, it would only get wet. One it is.'); } },
      { label: `${pay} credits says you never saw her`, note: `You have ${Math.floor(c.deals.p.credits)}`, off: c.deals.p.credits >= pay ? undefined : 'You do not have it', pick: () => { c.deals.earn(-pay); c.audio.coin(); off('Saw what? I am out here for my health.'); } },
      { label: 'Then you had better be quick', note: 'They will race you for it', pick: () => { this.c.talk.close(); f.state = 'race'; f.clock = 4; c.shout(f.name, 'Ha. Winch down. Last one up buys the paint.'); } },
    ], 'I will think about it');
  }

  // ---- E

  acts(): Act[] {
    if (this.far > 90 || !this.c.feet) return []; const out: Act[] = [], P = this.plan, T = this.site.tier, A = (key: string, p: P3, reach: number, label: string, fn: () => void, o = {}) => out.push(this.act(key, p.x, p.y, p.z, reach, label, fn, o));
    for (const q of this.crates) { const p = q.group.position; if (q.state === 'down') A(`crate${q.i}`, { x: p.x, y: p.y + 0.2, z: p.z }, 2.6, 'Fix a lift bag to it', () => this.hook(q), { hold: 1.2 }); else if (q.state === 'top') A(`top${q.i}`, { x: p.x, y: p.y + 0.6, z: p.z }, 3.4, 'Haul it in', () => this.haul(q), { hold: 0.8 }); }
    if (!this.wet) return out;
    (['engine', 'strong'] as const).forEach((id, i) => { if (!this.has(`cut${i}`)) A(`cut${i}`, { ...P.spot[id], y: P.spot[id].y + 0.2 }, 2.1, i ? 'Cut the strong room door' : 'Cut the door', () => this.open(i, id), { hold: i ? 4 : 2.8 }); });
    P.lockers.forEach((q, i) => { if (!this.has(`lock${i}`)) A(`lock${i}`, q, 1.9, 'Open the locker', () => { this.done(`lock${i}`); this.c.audio.lid(0.5, false); this.c.loot(this.site, 'locker', 30 + i, 'Locker'); }); });
    if (this.has('cut0') && !this.has('parts')) A('parts', { ...P.fittings.find((f) => f.k === 'engine')!.at }, 2.7, 'Take the good parts', () => { this.done('parts'); this.c.loot(this.site, 'wreck', 41, 'Engine'); }, { hold: 1.6 });
    if (this.has('cut1') && !this.has('safe')) A('safe', P.spot.safe, 2.1, 'Work the lock of the safe', () => { const p = P.spot.safe, won = () => { this.done('safe'); this.c.audio.lid(0.8, false); this.c.loot(this.site, 'hoard', 50, 'The safe'); }; this.c.touch.pick({ name: 'Safe', seed: hash32(this.site.seed, 0x5afe), hard: T, pos: this.seat.global(p.x, p.y + 0.8, p.z, V()), won, blown: () => { this.c.touch.charge(this.seat.global(p.x, p.y + 0.8, p.z, V()), won); } }); });
    A('log', P.spot.log, 2.2, this.has('log') ? 'Read the log again' : 'Read the log', () => { this.done('log'); this.c.read(`The log of ${this.name}`, LOGS[hash32(this.site.seed, 0x109) % LOGS.length]!(this.name)); this.c.audio.blip(); });
    A('bell', { ...P.spot.bell }, 2.2, 'Ring the bell', () => { this.c.audio.chime(52, 1, 3); this.bubble({ ...P.spot.bell, y: P.spot.bell.y + 1 }, 6, 0.3, 0.02); if (this.foe?.state === 'wait' && !this.has('rung')) this.c.shout(this.foe.name, 'Very funny.'); this.done('rung'); });
    A('pocket', { ...P.spot.pocket, y: P.spot.pocket.y - 0.2 }, 1.8, 'Look up into the air', () => { if (!this.has('air')) { this.done('air'); this.story('wreck', 3); } else this.c.say('Forty years old, and a little rusty', 'You leave it for somebody who breathes'); });
    const f = this.foe; if (f?.state === 'wait' && f.hailed) A('foe', { x: f.at.x, y: f.at.y - 1, z: f.at.z }, 7, `Talk to ${f.name}`, () => this.argue());
    return out;
  }
  sights(): Sight[] { const out: Sight[] = [], at = (key: string, p: P3, label: string, edge = false): Sight => ({ key: `${this.site.id}/${key}`, pos: this.seat.global(p.x, p.y, p.z, V()), label, edge }); if (this.far > 170) return out; for (const q of this.crates) if (q.state === 'top') { const p = q.group.position; out.push(at(`top${q.i}`, { x: p.x, y: this.top + 1.2, z: p.z }, 'Your crate', this.crates.every((k) => k.state !== 'down'))); } else if (q.state === 'down' && this.wet && this.gap(q.group.position) < 14) { const p = q.group.position; out.push(at(`c${q.i}`, { x: p.x, y: p.y + 1.7, z: p.z }, 'Cargo')); } if (this.foe?.state === 'wait' && this.foe.hailed) out.push(at('foe', { ...this.foe.at, y: this.foe.at.y + 2.4 }, this.foe.name)); return out; }
  scan() { if (this.far > 150) return null; const n = this.crates.filter((q) => q.state === 'down').length; return [n ? `${n} crates still in her` : 'no cargo left in her', this.has('cut1') ? '' : 'a locked room aft, low down'].filter(Boolean).join(', '); }
  protected override twinkle(g: Glints, k: number) { const f = this.foe; if (f && f.state !== 'gone') for (const s of [-1, 1]) { const c = Math.cos(f.yaw), n = Math.sin(f.yaw); g.add(f.at.x + c * s * 0.55 + n * 0.62, f.at.y + 0.98, f.at.z - n * s * 0.55 + c * 0.62, 0.5, 2.4 * k, 2.2 * k, 1.7 * k); } const at = this.cutting(); if (at) g.add(at.x, at.y, at.z, 0.5 + 0.3 * Math.random(), 3, 4.5, 6); for (const e of this.eels) if (e.body && e.mood !== 'gone' && this.far < 60) g.add(e.nose.x, e.nose.y + 0.1, e.nose.z, 0.12, 0.6 * k, 0.55 * k, 0.15 * k); }
  override dispose() { super.dispose(); for (const e of this.eels) e.dispose(); this.jel?.dispose(); this.crabs?.dispose(); }
}

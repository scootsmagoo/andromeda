import * as THREE from 'three';
import { clamp, damp, hex, type Vec3 } from '../../../core/math';
import { Rng } from '../../../core/rng';
import { bake, type Hole, type Lamp } from '../../../render/strange/house-bake';
import { glass, HOURS, Puffs, rain, shafts, SKY } from '../../../render/strange/house-air';
import { floorOfHouse, LOOKS } from '../../../render/strange/house-hall';
import { dress, houseMat, Joiner, patterns, shine, type Shine } from '../../../render/strange/house-kit';
import { DRESS } from '../../../render/strange/house-things';
import type { StepKind } from '../../audio';
import type { Act, Sight } from '../../field';
import { Heaven, RealmBase, type StrangeCtx } from '../kit';
import { Dinner } from './dinner';
import { Doors } from './doors';
import { Folk } from './folk';
import { Ground, hallBends, UP } from './ground';
import { box, FLOORS, H, hallPlan, out, ROSE, turned, UPS, type Box } from './plan';
import { CORNER, LINEN, SHAFT, VOID } from './rooms';
import { Solid } from './solid';
import { HouseSound } from './sound';
import { courier, next, reach, SHOUTS, speak, type Line } from './story';
import { spotOn } from './spots';
import { BOARD, CORD, Works } from './works';

type V3 = THREE.Vector3; export type Space = 'hall' | 'stair' | 'linen';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), v3 = (p: readonly number[]) => V(p[0], p[1], p[2]);
/** From a floor's own axes to the hall's. */
export const TURN = FLOORS.map((_, k) => new THREE.Matrix4().makeBasis(V(...out(k, [1, 0, 0])), V(...out(k, [0, 1, 0])), V(...out(k, [0, 0, 1]))));
/** Towards the sun, for the first floor. It comes in overhead and falls on the carpet, where the table will be. */
const SUN: Vec3 = [6, 44, -6]; const SUNS = FLOORS.map((_, k) => V(...out(k, SUN)).normalize());
export const HOLES: Hole[] = UPS.map((u) => ({ p: [-u[0] * H, -u[1] * H, -u[2] * H], n: [...u] as Vec3, r: ROSE }));
/** The furniture that is big enough to walk into: where, half how wide and deep, and how high. */
const SOLID: readonly (readonly (readonly [number, number, number, number, number])[])[] = [[[12.6, 9.6, 0.4, 0.4, 0.9]], [[9.6, 16.3, 1.35, 1.2, 3], [11.6, 11.4, 1.3, 0.6, 0.9], [16.4, 8.8, 0.7, 0.7, 0.9], [5.6, 17.6, 1, 0.3, 2.1]], [[14.6, 14.6, 0.75, 0.75, 1], [12.9, 15.8, 0.75, 0.75, 1], [9.4, 16.2, 0.45, 0.4, 0.9]], [[8.8, 9.4, 0.8, 0.8, 1.6], [15.9, 15.6, 0.95, 0.55, 0.9]], [[8.6, 8.5, 1.3, 0.35, 0.95], [15.6, 15.8, 0.35, 0.35, 1.4], [9.2, 16.3, 0.7, 0.3, 2]], [[8.8, 9.2, 1.1, 1.1, 2], [10.7, 13.3, 0.15, 0.4, 3], [13.4, 13.3, 0.15, 0.4, 3], [5.4, 15.6, 0.3, 0.3, 0.8]]];
const CSS = FLOORS.map((f) => hex(f.css));
const GOT: Record<string, readonly [string, string]> = { bun: ['A warm bun', 'Somebody on the stairs would be glad of it.'], lkey: ['The key to the linen cupboard', 'The door is at the end of the bridge on the Amber floor.'], wkey: ['A winding key', 'It fits a piano. Tobias on the Amber floor has one, or should have.'], cord: ['A spare bell cord', 'Tie it on to the brass stand on the Violet floor.'], lamp: ['The lamp with six arms', 'It goes over the table.'], parcel: ['The parcel', 'The crank for the table is inside. Take it to Perpetua on the Green floor.'] };

export class House extends RealmBase {
  readonly door = { pos: V(0, -H, -20.2), face: V(0, 0, 1), reach: 2.6 };
  override sun = { dir: SUNS[0]!.clone(), color: new THREE.Color(0, 0, 0) };
  readonly fixed: Box[] = hallPlan(); readonly solid = new Solid([...this.fixed, ...Doors.boxes()]); readonly ground = new Ground(this.solid);
  private sky: Heaven; private built = false; private jobs: Generator<void, void>; readonly tile = { value: null as THREE.Texture | null }; readonly faces: Shine[] = []; private wide = shine(); readonly t = { value: 0 }; readonly eyeAt = { value: V() }; private haze = { value: 1 };
  readonly puffs: Puffs; private bright = 1; private sunOf = 0; readonly hall = new THREE.Group(); readonly air = new THREE.Group(); private mats: THREE.Material[] = []; private stills: ((J: Joiner) => void)[][] = FLOORS.map(() => []);
  /** Drawings that are still to be told what they can see. */ readonly bakes: THREE.BufferGeometry[] = []; readonly moving: THREE.Material; readonly whole: THREE.Material; private real = shine();
  where: Space = 'hall'; readonly stairLift = 0; readonly sound: HouseSound; readonly works: Works; readonly doors: Doors; readonly folk: Folk; readonly dinner: Dinner;
  private motes: { p: V3; v: V3; t: number; r: number }[] = []; private quiet = 9; private said = -1; private mine: Mine[] = []; private hall6: ReturnType<typeof hallBends>;
  constructor(readonly c: StrangeCtx) {
    super(c.world, c.def.name); this.ground.bends = this.hall6 = hallBends(); this.eye = 1.9; this.group.add(this.hall); this.fx.add(this.air); this.sound = new HouseSound(c.audio);
    this.sky = new Heaven(this, SKY.frag, SKY.uniforms(UP, SUNS), SKY.pars); this.puffs = this.keep(new Puffs(c.world, 420)); this.fx.add(this.puffs.mesh);
    this.real.uFill.value.setRGB(0.3, 0.26, 0.22); this.real.uBaked.value = 0; this.moving = this.keep(houseMat(c.world.self, this.tile, this.real, 'real')); this.wide.uBaked.value = 0; this.wide.uFill.value.setRGB(0.24, 0.21, 0.2); this.whole = this.keep(houseMat(c.world.self, this.tile, this.wide, true));
    this.works = new Works(this); this.doors = new Doors(this); this.dinner = new Dinner(this); this.folk = new Folk(this); this.jobs = this.make();
  }
  override get ready() { return this.built; }
  // ---- For whoever puts things in the house
  keep3<T extends THREE.Mesh>(m: T): T { this.keep(m.geometry); this.keep(m.material as THREE.Material); return m; }
  geo(f: (J: Joiner) => void) { const J = new Joiner(); f(J); return this.keep(J.build()); }
  mesh(f: (J: Joiner) => void, m: THREE.Material) { const q = new THREE.Mesh(this.geo(f), m); q.castShadow = q.receiveShadow = true; return q; }
  /** Something on a floor that never moves: one drawing with everything else there. */
  still(k: number, f: (J: Joiner) => void) { this.stills[k]!.push(f); }
  /** Something on a floor that does. */
  on(k: number, f: (J: Joiner) => void) { const J = new Joiner(), s = this.mine[k] ??= this.coat(k); f(J); const q = new THREE.Mesh(this.keep(J.build()), s.mat); q.castShadow = q.receiveShadow = true; this.hall.add(q); return q; }
  private coat(k: number): Mine { const s = shine(); dress(s, LOOKS[k]!); s.uFill.value.setRGB(...HOURS[k]!.fill).multiplyScalar(1.1); s.uFill.value.r += 0.05; s.uFill.value.g += 0.045; s.uFill.value.b += 0.04; s.uBaked.value = 0; return { mat: this.keep(houseMat(this.c.world.self, this.tile, s, 'real')) }; }
  place(q: THREE.Object3D, k: number, [x, y, z]: Vec3, e: THREE.Euler) { q.matrixAutoUpdate = false; q.matrix.compose(V(x, y - H, z), new THREE.Quaternion().setFromEuler(e), V(1, 1, 1)).premultiply(TURN[k]!); q.matrixWorldNeedsUpdate = true; }
  block(k: number, x: number, z: number, hx: number, hz: number, h: number, y = 0): Box { return turned(k, box(x - hx, y, z - hz, x + hx, y + h, z + hz, { slight: true, thin: true })); }
  dust(p: V3, r: number) { if (this.motes.length < 60) this.motes.push({ p: p.clone(), v: V(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(3.4), t: 0, r }); }
  tableAt(k: number) { return this.dinner.at(k); }

  private *make(): Generator<void, void> {
    const { c } = this; this.tile.value = this.keep(yield* patterns()); const g = this.keep(yield* floorOfHouse());
    for (let k = 0; k < 6; k++) {
      const s = shine(); this.faces.push(s); dress(s, LOOKS[k]!); s.uFill.value.setRGB(...HOURS[k]!.fill); s.uBaked.value = 0; this.window(s, k);
      const m = new THREE.Mesh(g, (this.mats[k] = this.keep(houseMat(c.world.self, this.tile, s, true)))); m.matrixAutoUpdate = false; m.matrix.copy(TURN[k]!); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; this.hall.add(m);
      for (const q of [shafts(c.world, k, TURN[k]!, V(...SUN), this.eyeAt, this.haze), glass(c.world, TURN[k]!, (k + 3) % 6)]) this.air.add(this.keep3(q)); yield;
    }
    this.window(this.wide, 0); this.air.add(this.keep3(rain(c.world, TURN[5]!, this.t))); yield* this.works.make(); yield* this.dinner.make(); yield* this.doors.make();
    const own: THREE.BufferGeometry[] = []; for (let k = 0; k < 6; k++) { const J = new Joiner(), r = new Rng(0x6d0 + k); J.at(0, -H, 0, () => { DRESS[k]!(J, r); for (const f of this.stills[k]!) f(J); }); for (const [x, z, hx, hz, h] of SOLID[k]!) this.solid.loose.push(this.block(k, x, z, hx, hz, h)); const q = new THREE.Mesh((own[k] = this.keep(J.build())), this.mats[k]!); q.matrixAutoUpdate = false; q.matrix.copy(TURN[k]!); q.castShadow = q.receiveShadow = true; this.hall.add(q); yield; }
    this.built = true; yield;
    // It is all there to be seen. Now for who can see what.
    const lamps: Lamp[] = [{ p: [16.2, 1 - H, 10.4], k: 1.5, r: 13 }, { p: [16.2, 1.5 - H, 13.2], k: 1.0, r: 9 }, ...[-11, -0.2, 8.6, 18.6].map((z): Lamp => ({ p: [15.8, 10.9 - H, z], k: 0.8, r: 9 }))], done = (q: THREE.BufferGeometry) => { q.attributes.aW0!.needsUpdate = q.attributes.aW1!.needsUpdate = true; };
    for (const q of [g, ...own]) { yield* bake(q, this.solid, HOLES, lamps); done(q); } for (let t = 0; t < 1; ) { t = Math.min(1, t + this.c.dt * 1.5); for (const s of this.faces) s.uBaked.value = t; yield; }
    yield* this.doors.rooms(); const all = FLOORS.flatMap((_, k) => lamps.map((l): Lamp => ({ ...l, p: out(k, l.p) }))); for (const q of this.bakes) { yield* bake(q, this.solid, HOLES, all); done(q); } for (let t = 0; t < 1; ) { t = Math.min(1, t + this.c.dt * 1.5); this.wide.uBaked.value = t; yield; }
  }
  private window(s: Shine, k: number) { for (let i = 0; i < 6; i++) { s.uWin.value[i]!.setRGB(...HOURS[(i + k + 3) % 6]!.in); s.uSD.value[i]!.copy(SUNS[i]!); s.uSC.value[i]!.setRGB(...HOURS[(i + k) % 6]!.sun); s.uSU.value[i]!.copy(UP[i]!); s.uSX.value[i]!.set(...out(i, [1, 0, 0])); } }
  private work(ms: number) { const until = performance.now() + ms; while (performance.now() < until) if (this.jobs.next().done) break; }
  /** Into another room, with whatever holds it up. */
  go(s: Space) { this.where = s; for (const k of ['hall', 'stair', 'linen'] as const) this.doors.groups[k].visible = k === s; this.air.visible = s === 'hall'; this.sky.mesh.visible = s === 'hall'; this.ground.solid = this.doors.solids[s]; this.ground.bends = this.doors.bendsOf(s) ?? this.hall6; }

  override update(dt: number, c: StrangeCtx) {
    this.work(this.built ? 2.2 : 9); this.t.value = c.time % 3600; this.sky.follow(this, c.cam, c.time); this.toLocal(c.cam, this.eyeAt.value); if (!this.built) return;
    const G = this.ground, w = c.walker; if (w && !this.held) G.step(w.pos, dt, (p) => w.pos.copy(p)); this.puffs.clear(); this.doors.update(dt); this.works.update(dt); this.dinner.update(dt); this.folk.update(dt);
    // One sun is the game's own and throws shadows; it is always that of whoever's floor this is.
    const hall = this.where === 'hall', d = G.down; if (this.sunOf !== d && hall) { this.bright = Math.max(0, this.bright - dt * 5); if (!this.bright) this.sunOf = d; } else this.bright = clamp(this.bright + dt * (hall ? 3.5 : -99), 0, 1);
    const o = this.sunOf, h = HOURS[o]!, lit = this.dinner.lit; this.sun.dir.copy(SUNS[o]!); this.sun.color.setRGB(...h.sun).multiplyScalar(this.bright); const suns = (s: Shine, k: number) => { s.uNow.value = (o - k + 6) % 6; for (let i = 0; i < 6; i++) { const q = (i + k) % 6; s.uSC.value[i]!.setRGB(...HOURS[q]!.sun).multiplyScalar(q === o ? 1 - this.bright : 1); } }; this.faces.forEach((s, k) => { suns(s, k); const f = HOURS[k]!.fill; s.uFill.value.setRGB(f[0] + lit * 0.1, f[1] + lit * 0.07, f[2] + lit * 0.035); }); suns(this.wide, 0); this.wide.uFill.value.setRGB(0.24 + lit * 0.1, 0.21 + lit * 0.07, 0.2 + lit * 0.04);
    const f = hall ? HOURS[d]!.fill : this.where === 'stair' ? [0.05, 0.05, 0.05] : [0.26, 0.29, 0.33], k = damp(4, dt); this.glow.r += (f[0]! * 1.6 + 0.05 - this.glow.r) * k; this.glow.g += (f[1]! * 1.6 + 0.05 - this.glow.g) * k; this.glow.b += (f[2]! * 1.6 + 0.05 - this.glow.b) * k;
    if (hall) { this.smoke(c.time); this.specks(dt, c.time); } this.puffs.done(); this.lamps(c.time);
    c.audio.aside = 0.92; const n = reach(c.has), feet = c.feet, wet = feet ? clamp(1 - (feet.distanceTo(this.works.splash) - 3) / 26, 0, 1) : 0; this.sound.update(dt, { voices: Math.min(6, n + 1), lead: d, water: hall ? wet : 0, wind: this.where === 'stair' ? 1 : hall && d === 5 ? 0.5 : 0.1, ticks: hall && c.has('clock'), loud: hall ? (c.talk.isOpen ? 0.45 : 1) : 0.22 });
    this.chatter(dt, n);
  }
  /** People shouting to each other over everybody else's heads. */
  private chatter(dt: number, n: number) {
    const { c } = this; if (this.where !== 'hall' || this.held || c.talk.isOpen || c.has('over') || !c.feet) return; if ((this.quiet -= dt) > 0) return; this.quiet = 26 + Math.random() * 16; const L = SHOUTS.filter((s, i) => i !== this.said && s[2] <= n && s[3] >= n); if (!L.length) return; const s = L[Math.floor(Math.random() * L.length)]!; this.said = SHOUTS.indexOf(s); c.shout(FLOORS[s[0]]!.who, s[1]);
  }
  private lamps(t: number) {
    const u = this.c.world.self, m = this.c.world.camera.matrixWorldInverse, cam = this.c.world.camPos; let n = 0; const add = (p: V3, reachM: number, r: number, g: number, b: number) => { if (n >= u.uLamp.value.length) return; const q = this.toWorld(p, V()).sub(cam).applyMatrix4(m); u.uLamp.value[n]!.set(q.x, q.y, q.z, reachM); u.uLampC.value[n]!.set(r, g, b); n++; }, f = 0.85 + 0.1 * Math.sin(t * 9) + 0.05 * Math.sin(t * 23);
    if (this.where === 'hall') { add(v3(out(this.ground.down, [15.6, 1 - H, 10.4])), 11, 1.6 * f, 0.75 * f, 0.28 * f); if (this.dinner.lit > 0) add(V(), 60, 5 * this.dinner.lit, 3.4 * this.dinner.lit, 1.9 * this.dinner.lit); }
    else if (this.where === 'stair') { const y = this.c.feet ? Math.floor(this.c.feet.y / 3) : 0; for (let i = y - 1; i < y + 3; i++) { const c = CORNER[((i % 4) + 4) % 4]!; add(V(c[0] * (SHAFT - 0.6), i * 3 + 2.4, c[1] * (SHAFT - 0.6)), 10, 1.5, 0.85, 0.42); } }
    else add(V(LINEN.chest[0] + 2.4, LINEN.high - 1.6, LINEN.chest[1]), 9, 1.4, 0.8, 0.4); u.uLampN.value = n;
  }
  private smoke(t: number) {
    const P = this.puffs; for (let k = 0; k < 6; k++) for (let i = 0; i < 9; i++) { const a = (t * 0.11 + i / 9 + k * 0.13) % 1, y = 13.6 + a * 13, s = 0.35 + a * 2.1, x = 17.8 + Math.sin(a * 7 + k) * 0.7 * a - a * 1.5, z = 10.4 + (i % 2 ? 0.6 : -0.6) + Math.cos(a * 5 + k * 2) * 0.8 * a, p = out(k, [x, y - H, z]), h = HOURS[k]!.in; P.add(...p, s, [h[0] * 0.8 + 0.1, h[1] * 0.8 + 0.1, h[2] * 0.8 + 0.1], 0.028 * (1 - a) * Math.min(1, a * 6)); }
  }
  /** Dust, spray, and the dots that show which way a thing would go. */
  private specks(dt: number, t: number) {
    const P = this.puffs; for (const m of this.motes) { m.t += dt; m.p.addScaledVector(m.v, dt); m.v.multiplyScalar(Math.exp(-dt * 2.5)); const a = m.t / 1.2; P.add(m.p.x, m.p.y, m.p.z, m.r * (0.4 + a), [0.6, 0.52, 0.42], 0.09 * Math.max(0, 1 - a)); } this.motes = this.motes.filter((m) => m.t < 1.2);
    const s = this.works.splash, u = UP[this.works.down]!; for (let i = 0; i < 12; i++) { const a = (t * 1.3 + i / 12) % 1, q = i * 2.4 + Math.floor(t * 1.3 + i / 12) * 1.7, r = a * 1.1, x = V(Math.sin(q), Math.cos(q), Math.sin(q * 2.1)).cross(u).normalize().multiplyScalar(r).add(s).addScaledVector(u, 0.1 + a * (1 - a) * 2.4); P.add(x.x, x.y, x.z, 0.2 + a * 0.35, [0.6, 0.75, 0.85], 0.12 * (1 - a)); }
    if (!this.c.feet) return; for (const k of this.works.hints(this.c.feet)) { const g = this.works.aim(k); if (!g) continue; const d = g.from.distanceTo(g.to), n = Math.min(26, Math.ceil(d / 1.4)), c = CSS[k]!; for (let i = 0; i < n; i++) { const a = ((i + ((t * 0.9) % 1)) / n) % 1, p = g.from.clone().lerp(g.to, a); P.add(p.x, p.y, p.z, 0.42, [c[0], c[1], c[2]], 1.5, true); } P.add(g.to.x, g.to.y, g.to.z, 1.5, [c[0], c[1], c[2]], 0.9 + 0.35 * Math.sin(t * 5), true); }
  }

  // ---- What there is to do
  acts = (feet: V3): Act[] => {
    const o: Act[] = [], { c } = this; if (!this.built || this.ground.turning || this.dinner.busy) return o; this.doors.acts(feet, o);
    if (this.where === 'hall') { this.works.acts(feet, o); this.dinner.acts(feet, o); }
    this.folk.at.forEach((p, i) => { if (p.distanceTo(feet) > 3.4 || !this.folk.here(i) || (this.where === 'hall' && this.folk.floor(i) !== this.ground.down)) return; o.push(i < 6 ? { key: `talk${i}`, pos: p, reach: 2.7, label: `Talk to ${FLOORS[i]!.who}`, do: () => this.talk(i) } : { key: 'man', pos: p, reach: 2.7, label: 'Talk to the man with the parcel', do: () => this.talk(6) }); }); void c; return o;
  };
  private talk(k: number, page = '') {
    const { c } = this, f = FLOORS[k], L: Line = k < 6 ? speak(k, page, c.has) : courier(page, c.has); if (k < 6 && !c.has(`met${k}`)) c.done(`met${k}`);
    c.talk.open({ name: f?.full ?? 'Mr Ferris Tole', title: f?.title ?? 'Parcels, floors one to six', css: f?.css ?? '#b8c4b8', line: L.line, options: L.replies.map((r) => ({ label: r.say, pick: () => { if (r.does) { c.done(r.does); c.audio.confirm(); const g = GOT[r.does]; if (g) c.say(...g); } if (r.to !== undefined) this.talk(k, r.to); else c.talk.close(); } })) });
  }
  /** Where the next thing to be done is. */
  private target(): { p: V3; label: string; sub: string } | null {
    const s = next(this.c.has), f = FLOORS[s.floor]!, at = (x: number, z: number) => v3(out(s.floor, [x, -H, z])); if (this.where === 'stair') { if (this.c.has('bun') && !this.c.has('parcel')) return { p: this.folk.at[8]!.clone().setY(this.folk.at[8]!.y + 2), label: 'The man with the parcel', sub: 'Two landings from the door' }; return { p: this.doors.exit('stair').clone().setY(1.6), label: 'The door', sub: 'Back to the Yellow floor' }; }
    if (this.where === 'linen') return this.c.has('cloth') ? { p: this.doors.exit('linen').clone().setY(1.6), label: 'The door', sub: 'Back to the Amber floor' } : { p: V(LINEN.chest[0], LINEN.high - 0.6, LINEN.chest[1]), label: 'The chest', sub: 'The carpet goes there' };
    const [p, label] = ((): [V3, string] => { switch (s.at) { case 'who': return [this.folk.at[s.floor]!.clone(), f.who]; case 'roll': return [this.works.rollPos(), 'The carpet']; case 'cord': return [at(...CORD), 'The bell cord']; case 'stand': return [at(...CORD), 'The brass stand']; case 'board': return [at(...BOARD), 'The bell board']; case 'door': return [this.doors.mouth(s.floor).clone(), 'The door']; case 'thing': case 'ball': return [v3(spotOn(s.floor)), 'The piano']; case 'winder': return [this.dinner.winder(), 'The table']; default: return [this.dinner.chair(), 'Your chair']; } })(); return { p: p.addScaledVector(UP[s.floor]!, 1.9), label, sub: `On the ${f.name}` };
  }
  sights = (): Sight[] => { if (!this.built || this.held) return []; const t = this.target(); return t ? [{ key: 'next', pos: t.p, label: t.label, sub: t.sub, css: FLOORS[next(this.c.has).floor]!.css, job: true, edge: true }] : []; };
  goal = () => ({ title: this.name, step: this.dinner.playing ? 'The table is going round' : next(this.c.has).step });
  prompts = (): [string, string][] => (this.dinner.held && !this.dinner.playing ? [['E', 'Get up']] : []);
  get quarry() { return this.folk.quarry; }
  get held() { return this.dinner.held; }
  get step(): StepKind { return this.where === 'stair' ? 'rock' : 'soft'; }
  camera = (p: V3, q: THREE.Quaternion) => this.dinner.camera(p, q);
  fell = () => { this.go('hall'); this.ground.set(0); this.c.put(this.door.pos.clone(), this.door.face.clone(), true); return true; };

  override up(p: V3, o: V3) { return this.ground.upAt(p, o); }
  override height(p: V3) { return this.ground.height(p); }
  override setHeight(p: V3, h: number) { this.ground.setHeight(p, h); }
  override floor(p: V3) { return this.ground.floor(p); }
  override ceiling(p: V3) { return this.ground.ceiling(p); }
  override collide(p: V3, r: number) { this.ground.collide(p, r); if (this.where === 'hall' && !this.ground.turning) this.dinner.collide(p, r, this.ground.down, this.ground.corner(p)); }
  override blocked(p: V3) { return this.ground.blocked(p); }
  get sub() { if (this.where === 'stair') return 'The back stairs'; if (this.where === 'linen') return 'The linen cupboard'; const f = FLOORS[this.ground.down]!; return `${f.name}. ${f.hour}`; }
  override dispose() { this.c.audio.aside = 0; this.sound.dispose(); this.folk.dispose(); super.dispose(); void VOID; }
}
interface Mine { mat: THREE.Material }

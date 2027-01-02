import * as THREE from 'three';
import { clamp, damp, type Rgb } from '../../../core/math';
import { Rng, hash32 } from '../../../core/rng';
import { CLOTHS, cabin, fittings, front, peakTop, street, summit, type Art } from '../../../render/capital/stacks-hive';
import { lampLight } from '../../../render/openkit';
import type { PlanetBody } from '../../../render/planet';
import { K, Kit, Signs } from '../../../render/stationkit';
import { CRANE, DOORS, LIFT, PEAKS, PIECES, PITCH, RISER, STAIR, TAU, TURNS, along, cabins, floorAt, high, hiveSolids, inner, outer, peakOf, spot, type DoorId } from '../../../universe/capital/stacks/hive';
import { Tall } from '../../../universe/capital/stacks/tall';
import { BOOSTS, kinSave, type BoostId } from '../../../universe/enclave-life';
import { properName } from '../../../universe/names';
import type { Sight } from '../../field';
import { Band } from '../../steads/layers/nightlife/club';
import type { Lamp } from '../../../render/colonykit';
import { V, type Soul, type V3 } from '../../places/open';
import { PlotPlace, type Ctx, type PlotStead } from '../kit';
import type { Act } from '../../field';
import { home } from './home';
import { Jobs } from './jobs';
import { EV, another, evidence, notice, stacks } from './save';
import { PASSING, PASSING_FREE, PASSING_HIS } from './words';

type Chunk = { solid: Kit; fine?: Kit; late: Kit; lamps: Lamp[]; y: number; a: number };
const Q = new THREE.Quaternion(), M = new THREE.Matrix4(), E = new THREE.Euler(), a = V(), b = V();

/** Stack Forty, lived in. */
export class Hive extends PlotPlace {
  readonly tall = new Tall(); readonly signs = new Signs(1024, 1024); readonly rng2: Rng; private late: THREE.Mesh[] = []; /** Flowerpots and the like, by half floors: shown to whoever is near enough to see one. */ private fine: THREE.Mesh[] = []; private eyed = 0; private wash: { m: THREE.InstancedMesh; at: Float32Array }[] = []; private swing!: THREE.Group; readonly cage = new THREE.Group(); private ball!: THREE.Mesh;
  /** The lift: where it is, where it is going, and how fast. */ readonly lift = { y: 0.12, to: 0.12, v: 0, wait: 0 }; private slab = { x: LIFT.x, z: 0, r: 0, hx: LIFT.half, hz: LIFT.half, y: 0.12 }; private walls = [[0, 1], [0, -1], [-1, 0]].map(([x, z]) => ({ x: LIFT.x + x! * LIFT.half, z: z! * LIFT.half, r: 0, hx: x ? 0.06 : LIFT.half, hz: z ? 0.06 : LIFT.half, y0: 0, y1: 1.2 })); private rails = [[0, 1], [0, -1], [-1, 0]].map(([x, z]) => ({ x: LIFT.x + x! * LIFT.half, z: z! * LIFT.half, r: 0, hx: x ? 0.06 : LIFT.half, hz: z ? 0.06 : LIFT.half, y0: 0, y1: 1.2 })); private lid = { x: LIFT.x, z: 0, r: 0, hx: LIFT.half + 0.1, hz: LIFT.half + 0.1, y: 2.82 }; private gate = { x: LIFT.x + LIFT.half, z: 0, r: 0, hx: 0.06, hz: LIFT.half, y0: -99, y1: -98 };
  private kick = { p: V(0, 0, 0), v: V(), home: [0, 0] as [number, number], cheer: 0 }; readonly jobs: Jobs; readonly band: Band; private din = 1; private tune = 0; readonly cast: { s: Soul; name: string; title: string; talk: () => void; line?: string }[] = []; private strollers: { s: Soul; t: number; d: 1 | -1; u: number }[] = []; private kids: Soul[] = []; private spoke = 0; private sworn = new Set<string>(); private up = false; readonly s;
  constructor(stead: PlotStead, body: PlanetBody, c: Ctx) {
    super(stead, body, c); (this as unknown as { S: Tall }).S = this.tall; this.s = stacks(c); another(c); this.rng2 = new Rng(hash32(stead.seed, 0x40)); this.u.uSign!.value = this.signs.tex; this.bin.push(this.signs); const q = c.world.pipe.spec ? c.world.lean : c.world.lean * 0.7; this.most = Math.round(10 + 20 * clamp(q, 0, 1)); this.band = new Band(c); this.jobs = new Jobs(this);
    let gen: Generator<void> | null = null; const go = () => { gen ??= this.raise(clamp(q, 0.55, 1)); if (!gen.next().done && !this.gone) this.soon(go); }; this.later(go);
  }

  // ---- Putting it up

  private *raise(q: number): Generator<void> {
    yield* hiveSolids(this.tall); this.tall.loose.slab(this.slab); this.tall.loose.slab(this.lid); for (const w of this.walls) this.tall.loose.box(w); for (const w of this.rails) this.tall.loose.box(w); this.tall.loose.box(this.gate); this.tall.reach = Math.max(this.tall.reach, 120); this.tall.loose.reach = 120;
    /* Lights that go out together are one mesh. */ const r = this.rng2, HALF = 2, late = new Kit(), chunks: Chunk[] = Array.from({ length: (TURNS + 1) * HALF }, (_, i) => ({ solid: new Kit(), fine: new Kit(), late, lamps: [], y: high(i / HALF), a: 0 })), of = (t: number) => chunks[Math.min(chunks.length - 1, Math.floor(t * HALF))]!, art = (x: Chunk): Art => ({ k: x.solid, f: x.fine, b: x.late, signs: this.signs, lamps: x.lamps });
    for (let k = 0; k < TURNS; k++) for (let i = 0; i < PIECES; i++) { street(art(of(k + i / PIECES)), k, i, r); if (i % 9 === 8) yield; }
    // Fronts at street level. The doors one may knock at come first and the rest take what room is left.
    const doors = Object.entries(DOORS) as [DoorId, number][], cocks = RISER.cocks; for (let k = 0; k < TURNS; k++) { const n = Math.round((TAU * inner(k + 0.5)) / 5.1); for (let i = 0; i < n; i++) { const t = k + (i + 0.5) / n, w = (TAU * inner(t)) / n, d = doors.find(([, e]) => Math.abs(e - t) < 0.5 / n), off = d ? d[1] : t; if (cocks.some((e) => Math.abs(e - t) * TAU * inner(t) < 2.2)) continue; front(art(of(t)), off, w * 0.97, r.seed(), d ? d[0] : null); } yield; }
    let n = 0; for (const list of cabins(hash32(this.stead.seed, 0xcab), q)) { const x = art(of(list[0] ? Math.max(0, list[0].t - 0.5) : 0)); for (const c of list) cabin(x, c, q < 0.7 && c.seed % 2 === 0); if (++n % 3 === 0) yield; }
    const top = chunks[chunks.length - 1]!; summit(art(top), r); yield; const pk = PEAKS.map(() => ({ solid: new Kit(), late, lamps: [] as Lamp[], y: 0, a: 0 })); for (const [i, p] of PEAKS.entries()) { peakTop(art(pk[i]!), p.id, r); yield; } const fit = { solid: new Kit(), late, lamps: [] as Lamp[], y: 0, a: 0 }; yield* fittings(art(fit), r);
    const all: Chunk[] = [...chunks, ...pk, fit], lamps = all.flatMap((x) => x.lamps); this.lamps.push(...lamps);
    for (const x of all) { // Each corner hears from the lamps of its own floors, and no others.
      for (const k of x === fit ? [x.solid, late] : [x.solid, x.fine]) { if (!k?.nv) continue; for (let i = 0; i < k.nv; i += 1200) { let y0 = 1e9, y1 = -1e9, x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; const to = Math.min(k.nv, i + 1200); for (let j = i; j < to; j++) { const X = k.pos[j * 3]!, Y = k.pos[j * 3 + 1]!, Z = k.pos[j * 3 + 2]!; if (X < x0) x0 = X; if (X > x1) x1 = X; if (Y < y0) y0 = Y; if (Y > y1) y1 = Y; if (Z < z0) z0 = Z; if (Z > z1) z1 = Z; } lampLight(k, lamps.filter((l) => l.y > y0 - l.r && l.y < y1 + l.r && l.x > x0 - l.r && l.x < x1 + l.r && l.z > z0 - l.r && l.z < z1 + l.r), 0.012, i, to); if (i % 4800 === 0) yield; }
        const m = this.mesh(k, undefined, this.mat, x !== fit); m.geometry.computeBoundingSphere(); if (k === late) { m.castShadow = false; this.late.push(m); } if (k === x.fine) { m.visible = false; this.fine.push(m); } yield; } }
    yield; this.movers(); yield; this.laundry(r); yield; this.populate(r); this.lights(); this.clear([{ x: 0, z: 0, r: 86 }]); this.up = true; this.around();
  }
  /** Things that move by themselves: the lift, the crane's load, the bell, the ball. */
  private movers() {
    const k = new Kit(), h = LIFT.half; k.mat([0.24, 0.17, 0.06], K.deck).box(0, -0.16, 0, h * 2, 0.16, h * 2); k.mat([0.4, 0.26, 0.05], K.hazard).box(0, -0.3, 0, h * 2 + 0.1, 0.14, h * 2 + 0.1); k.mat([0.13, 0.12, 0.115]); for (const x of [-1, 1]) for (const z of [-1, 1]) k.box(x * (h - 0.05), 0, z * (h - 0.05), 0.1, 2.7, 0.1); for (const y of [0.5, 1.1]) { k.box(0, y, h, h * 2, 0.06, 0.06); k.box(0, y, -h, h * 2, 0.06, 0.06); k.box(-h, y, 0, 0.06, 0.06, h * 2); } k.mat([0.32, 0.1, 0.05], K.metal).box(0, 2.7, 0, h * 2 + 0.2, 0.12, h * 2 + 0.2); /* A fitter’s rail round three sides of the roof, so that whoever jumps down at a run stays on. */ k.mat([0.45, 0.28, 0.04]); for (const y of [3.35, 3.9]) { for (const e of [-1, 1]) k.box(0, y, e * h, h * 2, 0.07, 0.07); k.box(-h, y, 0, 0.07, 0.07, h * 2); } for (const e of [-1, 1]) for (const x of [-h, 0, h]) k.box(x, 2.8, e * h, 0.07, 1.17, 0.07); k.glow([1, 0.72, 0.4], 7).box(0, 2.56, 0, 0.6, 0.1, 0.6); k.glow([0.3, 1, 0.6], 4).box(0, 1.25, -h + 0.1, 0.3, 0.16, 0.1); const own: Lamp[] = [{ x: 0, y: 2.3, z: 0, c: [1, 0.7, 0.4], p: 6, r: 6 }]; lampLight(k, own); this.mesh(k, this.cage, this.many()); this.group.add(this.cage); this.cage.position.set(LIFT.x, this.lift.y, 0);
    // Somebody's home, on its way up. It has been on its way up for some time.
    const w = new Kit(); w.mat([0.1, 0.1, 0.1]).rod([0, 0, 0], [0, -11, 0], 0.05, 4); for (const s of [-1, 1]) for (const z of [-1, 1]) w.rod([0, -11, 0], [s * 1.9, -13.4, z * 1.3], 0.04, 4); w.mat([0.5, 0.21, 0.16], K.hull, 7).box(0, -16.1, 0, 4.2, 2.7, 3, 0.05); w.glow([1, 0.7, 0.36], 2.2); w.quad([-1.2, -15.2, 1.52], [0.2, -15.2, 1.52], [0.2, -14.1, 1.52], [-1.2, -14.1, 1.52]); w.mat([0.62, 0.54, 0.4]).box(1.1, -16, 1.5, 0.8, 1.95, 0.08); w.mat([0.1, 0.24, 0.05], K.leaf).ball(-0.5, -15.2, 1.7, 0.25, 5); this.swing = new THREE.Group(); this.swing.position.set(CRANE.x + CRANE.jib - 1.5, CRANE.y, CRANE.z); this.group.add(this.swing); this.mesh(w, this.swing, this.many());
    const e = new Kit(); e.mat([0.95, 0.9, 0.8]).ball(0, 0, 0, 0.17, 10); e.mat([0.08, 0.08, 0.09]); for (const [x, y, z] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]] as const) e.ball(x * 0.1, y * 0.1, z * 0.1, 0.085, 6); this.ball = this.mesh(e, undefined, this.many()); const q = peakOf('pitch'); this.kick.p.set(q.x, PITCH.y + 0.17, q.z);
  }
  /** Washing, which is what one sees of most people. */
  private laundry(r: Rng) {
    const at: { x: number; y: number; z: number; r: number; c: number; k: number }[] = [], line = (p: V3, q: V3) => { const n = Math.floor(p.distanceTo(q) / 0.95), yaw = Math.atan2(-(q.z - p.z), q.x - p.x); for (let i = 1; i < n; i++) { const f = i / n; if (r.chance(0.14)) continue; at.push({ x: p.x + (q.x - p.x) * f, y: p.y + (q.y - p.y) * f - Math.sin(f * Math.PI) * p.distanceTo(q) * 0.05, z: p.z + (q.z - p.z) * f, r: yaw, c: r.int(0, CLOTHS.length - 1), k: r.range(0.7, 1.15) }); } const k = ropes; k.rod([p.x, p.y, p.z], [(p.x + q.x) / 2, (p.y + q.y) / 2 - p.distanceTo(q) * 0.05, (p.z + q.z) / 2], 0.014, 3); k.rod([(p.x + q.x) / 2, (p.y + q.y) / 2 - p.distanceTo(q) * 0.05, (p.z + q.z) / 2], [q.x, q.y, q.z], 0.014, 3); }, ropes = new Kit(); ropes.mat([0.3, 0.28, 0.24]);
    // From the wall out over the street and on to a pole, and between the lesser stacks and the great one.
    for (let t = 0.3; t < TURNS - 0.1; t += r.range(0.05, 0.09)) { const p = spot(t, 0), y = p.y + r.range(3.2, 6.4), a0 = t * TAU, a1 = a0 + r.range(0.1, 0.2), R0 = inner(t) + 0.2; line(V(Math.cos(a0) * R0, y, Math.sin(a0) * R0), V(Math.cos(a1) * (R0 + r.range(3, 7)), y + r.range(-0.2, 1.4), Math.sin(a1) * (R0 + r.range(3, 7)))); }
    for (const p of PEAKS) for (let i = 0; i < 5; i++) { const y = p.y * (0.16 + 0.16 * i), ang = Math.atan2(p.z, p.x), t = y / 30, R = outer(Math.max(0, Math.ceil(t - 1e-6))) + 0.4; line(V(Math.cos(ang) * R, y, Math.sin(ang) * R), V(p.x - Math.sign(p.x) * p.half * 0.9, y + r.range(-1, 2), p.z - Math.sign(p.z) * p.half * 0.9)); }
    this.mesh(ropes, undefined, this.mat, false); const mat = this.many(); for (const [c, col] of CLOTHS.entries()) { const k = new Kit(), list = at.filter((q) => q.c === c); k.mat(col, K.leaf); const n = 4; for (let i = 0; i < n; i++) { const y0 = (-1.25 * i) / n, y1 = (-1.25 * (i + 1)) / n, z0 = Math.sin(i * 0.9) * 0.05, z1 = Math.sin((i + 1) * 0.9) * 0.05, w = c % 3 === 1 ? 0.32 - 0.05 * i : 0.4; k.quad([-w, y1, z1], [w, y1, z1], [w, y0, z0], [-w, y0, z0]); } if (!list.length) continue; lampLight(k, [{ x: 0, y: 0, z: 2, c: [1, 0.7, 0.45], p: 1, r: 5 }], 0.05); const g = k.build(), m = new THREE.InstancedMesh(g, mat, list.length), f = new Float32Array(list.length * 6); list.forEach((q, i) => f.set([q.x, q.y, q.z, q.r, q.k, r.range(0, 6)], i * 6)); m.frustumCulled = false; m.castShadow = false; this.bin.push(g, m); this.group.add(m); this.wash.push({ m, at: f }); } this.flap(0, true);
  }
  private flapT = 0;
  private flap(dt: number, now = false) { this.flapT += dt; if (!now && (this.far > 220 || this.flapT < 0.04)) return; this.flapT = 0; const t = this.t, me = this.me; for (const w of this.wash) { const f = w.at; let any = false; for (let i = 0; i < f.length; i += 6) { if (!now && (Math.abs(f[i + 1]! - me.y) > 34 || Math.hypot(f[i]! - me.x, f[i + 2]! - me.z) > 60)) continue; any = true; const g = 0.5 + 0.5 * Math.sin(t * 0.31 + f[i]! * 0.05 + f[i + 1]! * 0.02); Q.setFromEuler(E.set((0.12 + 0.42 * g) * Math.sin(t * 2.3 + f[i + 5]!) * 0.7 + 0.3 * g, f[i + 3]!, 0.05 * Math.sin(t * 1.7 + f[i + 5]!), 'YXZ')); w.m.setMatrixAt(i / 6, M.compose(a.set(f[i]!, f[i + 1]!, f[i + 2]!), Q, b.setScalar(f[i + 4]!))); } if (any || now) w.m.instanceMatrix.needsUpdate = true; } }

  // ---- Who lives here

  private who(name: string, title: string, at: V3, face: V3, o: Partial<Soul>, talk: () => void, line?: string) { const s = this.add({ pos: at, seed: hash32(this.stead.seed, name.length * 97, name.charCodeAt(0) * 13 + name.charCodeAt(1)), face: face.clone().sub(at).setY(0).normalize(), ...o }); s.onHurt = () => { s.hp = 60; if (this.spoke <= 0) { this.spoke = 4; this.c.shout(name, 'Oi! There are eleven people behind this wall!'); } }; this.cast.push({ s, name, title, talk, line }); return s; }
  private populate(r: Rng) {
    const J = this.jobs, mid = V(), cloth = (): Rgb => r.pick([[0.34, 0.1, 0.06], [0.08, 0.2, 0.3], [0.4, 0.28, 0.08], [0.14, 0.24, 0.12], [0.36, 0.32, 0.26], [0.26, 0.12, 0.26]] as Rgb[]), Y = high(TURNS), at = (t: number, u: number) => { const p = spot(t, u); return V(p.x, p.y, p.z); };
    this.who('Bettan Ro', 'Keeps the lift', V(LIFT.x + 3.6, 0, 3.4), V(0, 0, 30), { cloth: [0.4, 0.26, 0.05], cast: 1 }, () => J.bettan(), 'You! You look like somebody who owns a spanner.');
    if (this.reign.his) this.who('Warden Pym', 'Bureau of Density', V(9, 0, STAIR.z + 5), V(20, 0, 90), { cloth: [0.07, 0.07, 0.08], trim: [0.4, 0.02, 0.03], hat: 1, pose: 'stand' }, () => J.pym(), 'One line, please. A line has two ends and no opinions.');
    this.who('Tams Quill', 'Fastest to the bell', V(-7, 0, STAIR.z + 6), V(0, 0, 90), { cloth: [0.6, 0.14, 0.05], trim: [0.8, 0.6, 0.1], cast: 4 }, () => J.tams(), 'Race you to the top. No? Everybody says no first.');
    this.who('Ma Orrick', 'Keeps the tank on floor 80', V(1.6, Y, 5.6), mid, { cloth: [0.08, 0.28, 0.36], cast: 3 }, () => J.orrick(), 'Mind the step. Mind the other step. Sit, sit. There is no water, but sit.');
    const sc = peakOf('school'), fa = peakOf('farm'), ki = peakOf('kitchens'), pi = peakOf('pitch');
    this.who('Odalo Finch', 'Teaches all three shifts', V(sc.x - 5.6, sc.y, sc.z - 11), V(sc.x - 5, sc.y, sc.z), { cloth: [0.3, 0.24, 0.16], trim: [0.7, 0.66, 0.5] }, () => J.odalo(), 'And who can tell me what this visitor is made of? Yes. Mostly questions.');
    this.who('Granny Sool', 'Forty hens and a view', V(fa.x + 4, fa.y, fa.z - 4.4), V(fa.x, fa.y, fa.z), { cloth: [0.2, 0.3, 0.14], cast: 2 }, () => J.sool(), 'Do not step on the beans. Those are somebody’s beans. They are mine.');
    this.who('Third Sister Dao', 'Ladle', V(ki.x + 5, ki.y, ki.z + 2.6), V(ki.x, ki.y, ki.z), { cloth: [0.66, 0.6, 0.5], trim: [0.6, 0.1, 0.08], pose: 'work' }, () => J.dao(), 'Soup! It is hot, it is red, and it was not anybody you knew!');
    this.who('Referee Ssal', 'Floor sixty', V(pi.x, PITCH.y, pi.z - PITCH.hz + 1.6), V(pi.x, 0, pi.z), { cloth: [0.05, 0.05, 0.05], trim: [0.8, 0.7, 0.1] }, () => J.ssal(), 'You are on the pitch, so you are playing. Those are the rules. That is the rule.');
    const kid = (x: number, y: number, z: number, o: Partial<Soul> = {}) => { const s = this.add({ pos: V(x, y, z), seed: r.seed(), scale: r.range(0.56, 0.72), cloth: cloth(), trim: cloth(), spared: true, pace: 3.2, ...o }); this.kids.push(s); return s; };
    for (let i = 0; i < 9; i++) kid(sc.x + 4.6 - (i % 5) * 1.5 - 1, sc.y, sc.z + 7.5 - Math.floor(i / 5) * 1.5 - 14.5, { pose: 'chair', face: V(0, 0, -1), curious: false, goal: null }); for (let i = 0; i < 4; i++) kid(sc.x - 7.5 + (i % 2), sc.y, sc.z + 2 - i * 1.3); for (let i = 0; i < 5; i++) kid(pi.x + (i - 2) * 5, PITCH.y, pi.z + (i % 2 ? 4 : -4));
    // People on benches, in doorways, at rails; and people on their way up or down, which is the whole of the traffic here.
    for (let i = 0; i < 34; i++) { const t = r.range(0.1, TURNS - 0.1), w = r.chance(0.55); const p = at(t, w ? 0.14 : 0.86), m = V(0, p.y, 0), s = this.add({ pos: p, seed: r.seed(), cloth: cloth(), trim: cloth(), face: w ? p.clone().sub(m).normalize() : r.chance(0.6) ? p.clone().sub(m).normalize() : m.clone().sub(p).normalize(), pose: w && r.chance(0.4) ? 'sit' : r.chance(0.3) ? 'work' : 'stand' }); if (this.nearDoor(p)) s.gone = true; }
    for (let i = 0; i < 30; i++) { const t = r.range(0.05, TURNS - 0.05), u = r.range(0.3, 0.75), d = r.chance(0.5) ? 1 : -1 as 1 | -1, child = r.chance(0.2); this.strollers.push({ s: this.add({ pos: at(t, u), seed: r.seed(), cloth: cloth(), trim: cloth(), pace: child ? 2.6 : r.range(1, 1.7), ...(child ? { scale: 0.66, spared: true } : {}) }), t, d, u }); }
    for (let i = 0; i < 7; i++) this.add({ pos: V(ki.x - 5.4 + i * 1.7, ki.y, ki.z + (i % 2 ? 1.15 : -1.15)), face: V(0, 0, i % 2 ? -1 : 1), seed: r.seed(), cloth: cloth(), trim: cloth(), pose: 'chair', curious: false }); for (let i = 0; i < 3; i++) this.add({ pos: V(-6.5 + i * 3.3, Y, 6.7 + i * 0.9), seed: r.seed(), cloth: cloth(), pose: 'chair', face: V(0, 0, -1), curious: false });
  }
  private nearDoor(p: V3) { return (Object.values(DOORS) as number[]).some((t) => { const q = spot(t, 0.2); return Math.hypot(p.x - q.x, p.z - q.z) < 3.4 && Math.abs(p.y - q.y) < 3; }) || RISER.cocks.some((t) => { const q = spot(t, 0.2); return Math.hypot(p.x - q.x, p.z - q.z) < 3 && Math.abs(p.y - q.y) < 3; }); }
  /** How it looks now that things are as they are. */
  private around() { const free = this.grip < 25; for (const m of this.late) m.visible = !free; this.strollers.forEach((q, i) => { q.s.gone = free && i % 2 === 0; }); }

  // ---- Every frame

  private was = -1;
  tick(dt: number) {
    if (!this.up) return; const c = this.c, me = this.me, near = this.far < 130 && !c.room; if (this.grip !== this.was) { this.was = this.grip; this.around(); } this.spoke -= dt;
    this.swing.rotation.set(0.05 * Math.sin(this.t * 0.6), 0.3 * Math.sin(this.t * 0.11), 0.07 * Math.sin(this.t * 0.47)); if (c.room) return; this.eye(dt); this.jobs.tick(dt); this.ride(dt); this.flap(dt); if (!near) return;
    for (const q of this.strollers) if (!q.s.gone && !q.s.goal && Math.abs(q.s.pos.y - me.y) < 40) { if (q.t > TURNS - 0.06) q.d = -1; if (q.t < 0.05) q.d = 1; q.t = clamp(q.t + (q.d * 3.4) / (TAU * outer(q.t)), 0.03, TURNS - 0.03); const p = spot(q.t, clamp(q.u + 0.12 * Math.sin(q.t * 40), 0.2, 0.84)); q.s.goal = V(p.x, p.y, p.z); }
    this.game(dt); this.noise(dt);
    for (const p of this.cast) if (p.line && !this.sworn.has(p.name) && c.free && !p.s.gone && this.spoke <= 0 && p.s.pos.distanceTo(me) < 7) { this.sworn.add(p.name); this.spoke = 6; c.shout(p.name, p.line); }
    if (this.spoke < -14 && c.free) { const s = this.strollers.find((q) => !q.s.gone && !q.s.spared && q.s.pos.distanceTo(me) < 5); if (s) { this.spoke = 0; const free = this.grip < 25, L = free ? PASSING_FREE : this.grip > 60 && Math.random() < 0.3 ? PASSING_HIS : PASSING; c.shout(properName(new Rng(s.s.seed)), L[Math.floor(Math.random() * L.length)]!); } }
  }
  private eye(dt: number) { if ((this.eyed -= dt) > 0) return; this.eyed = 0.25; const me = this.me; for (const m of this.fine) { const s = m.geometry.boundingSphere!, d = s.center.distanceTo(me) - s.radius; m.visible = d < (m.visible ? 62 : 54); m.castShadow = d < 12; } }
  /** The lift, and whoever is in it. */
  private ride(dt: number) {
    const L = this.lift, w = this.c.walker, me = this.me, on = !!w && !!this.c.feet && Math.abs(me.x - LIFT.x) < LIFT.half + 0.1 && Math.abs(me.z) < LIFT.half + 0.1 && me.y > L.y - 0.4 && me.y < L.y + 1.5; if (!this.jobs.hung) { const d = L.to - L.y; if (Math.abs(d) > 0.02) { const top = Math.min(11, Math.sqrt(2 * 4 * Math.abs(d)) + 0.25); L.v += (Math.sign(d) * top - L.v) * damp(2.4, dt); const step = Math.abs(d) <= Math.abs(L.v * dt) ? d : L.v * dt; L.y += step; if (on) { w!.pos.addScaledVector(a.copy(w!.pos).normalize(), step); } if (Math.abs(L.to - L.y) <= 0.02) { L.y = L.to; L.v = 0; this.c.audio.rap('metal', this.hear(LIFT.x, L.y, 0), 0.7); } } else L.v = 0; }
    this.slab.y = L.y; this.lid.y = L.y + 2.82; for (const q of this.rails) { q.y0 = L.y + 2.82; q.y1 = L.y + 4; } const go = Math.abs(L.to - L.y) > 0.05 || this.jobs.hung; for (const q of this.walls) { q.y0 = L.y; q.y1 = L.y + 1.2; } this.gate.y0 = go && on ? L.y : -99; this.gate.y1 = go && on ? L.y + 1.2 : -98; this.cage.position.set(LIFT.x, L.y, 0); if (!this.jobs.hung) this.cage.rotation.set(0, 0, 0);
  }
  send(t: number) { const y = Math.max(0.12, high(t)); if (Math.abs(y - this.lift.to) < 0.1 && Math.abs(y - this.lift.y) < 0.1) return; this.lift.to = y; this.c.audio.machine('wake', 0.5, 1); }
  /** Floor sixty: whatever one walks into, one kicks. */
  private game(dt: number) {
    const q = peakOf('pitch'), B = this.kick, me = this.me, X = PITCH.hx - 0.35, Z = PITCH.hz - 0.35; if (Math.abs(me.y - PITCH.y) > 14 || Math.hypot(me.x - q.x, me.z - q.z) > 45) { this.ball.visible = Math.abs(me.y - PITCH.y) < 60; return; } this.ball.visible = true;
    const hit = (x: number, y: number, z: number, vx: number, vz: number, k: number, r: number, who: 0 | 1) => { const dx = B.p.x - x, dz = B.p.z - z, d = Math.hypot(dx, dz); if (d > r || Math.abs(B.p.y - y) > 1.1 || d < 1e-4) return; B.v.x = (dx / d) * k + vx * 0.9; B.v.z = (dz / d) * k + vz * 0.9; B.v.y = Math.max(B.v.y, 1.2 + k * 0.22); B.p.x = x + (dx / d) * r; B.p.z = z + (dz / d) * r; this.c.audio.rap('soft', who ? 0.4 : 0.9, 0.9); };
    const w = this.c.walker; if (w && this.c.feet) { const v = this.seat.dirLocal(w.vel, b), s = Math.hypot(v.x, v.z); hit(me.x, me.y, me.z, v.x, v.z, 3 + s * 0.9, 0.62, 0); }
    for (const [i, s] of this.kids.slice(-5).entries()) { if (Math.abs(B.p.y - PITCH.y) < 1.2) hit(s.pos.x, s.pos.y, s.pos.z, 0, 0, 5 + (i % 3), 0.5, 1); if (!s.goal || this.t % 0.6 < dt) { const near = i < 3; s.goal = near ? V(clamp(B.p.x + Math.sin(i * 2.1) * 0.4, q.x - X + 1, q.x + X - 1), PITCH.y, clamp(B.p.z + Math.cos(i * 2.1) * 0.4, q.z - Z + 1, q.z + Z - 1)) : V(q.x + (i === 3 ? -1 : 1) * (X - 1.6), PITCH.y, clamp(B.p.z, q.z - 2, q.z + 2)); } }
    B.v.y -= 9 * dt; B.p.addScaledVector(B.v, dt); const fl = PITCH.y + 0.17; if (B.p.y < fl) { B.p.y = fl; if (B.v.y < -1.4) { this.c.audio.rap('soft', this.hear(B.p.x, B.p.y, B.p.z) * 0.5, 0.4); B.v.y *= -0.6; } else B.v.y = 0; const k = Math.exp(-dt * 0.85); B.v.x *= k; B.v.z *= k; } if (B.p.y > PITCH.y + PITCH.net) B.v.y = Math.min(0, B.v.y);
    const goal = Math.abs(B.p.x - q.x) > X - 0.5 && Math.abs(B.p.z - q.z) < 2 && B.p.y < PITCH.y + 2.1; if (goal && B.cheer <= 0) { const away = B.p.x > q.x ? 1 : 0; B.home[away]++; B.cheer = 2.5; this.band.roar(0.9); this.c.say('Goal', `East end ${B.home[0]}, west end ${B.home[1]}`); if (B.home[0] + B.home[1] === 3 && !this.has('goals')) { this.done('goals'); this.c.deals.earn(60); this.c.say('Three goals on floor 60', 'The floor below has passed a hat round for you: 60 cr'); } }
    if (B.cheer > 0 && (B.cheer -= dt) <= 0) { B.p.set(q.x, fl + 1, q.z); B.v.set(0, 0, 0); } for (const [ax, m] of [['x', X], ['z', Z]] as const) { const o = B.p[ax] - q[ax]; if (Math.abs(o) > m) { B.p[ax] = q[ax] + Math.sign(o) * m; B.v[ax] *= -0.55; } }
    this.ball.position.copy(B.p); this.ball.rotation.z -= (B.v.x * dt) / 0.17; this.ball.rotation.x += (B.v.z * dt) / 0.17;
  }
  hear(x: number, y: number, z: number, reach = 60) { const d = Math.hypot(this.me.x - x, this.me.y - y, this.me.z - z); return clamp(1 - d / reach, 0, 1) ** 2; }
  /** Nobody has ever heard this place quiet: pans, doors, hens, somebody's radio through somebody's wall. */
  private noise(dt: number) {
    if ((this.din -= dt) < 0) { const A = this.c.audio, me = this.me, r = Math.random, close = along(me.x, me.y, me.z) !== null || me.y > 20; this.din = close ? 0.25 + r() * 0.9 : 1 + r() * 2; const k = (close ? 0.5 : 0.2) * (0.3 + r() * 0.7), n = r(); if (n < 0.28) A.rap('china', k * 0.5, 0.3 + r() * 0.4); else if (n < 0.44) A.rap('wood', k * 0.6, 0.5); else if (n < 0.56) A.rap('metal', k * 0.4, 0.5); else if (n < 0.66) A.tinkle(Math.floor(r() * 9), k * 0.4, r() * 2 - 1); else if (n < 0.72 && me.y > 90 && me.y < 170) A.steed('call', k * 0.3, 0.3, Math.floor(r() * 9)); else this.chatter(k); }
    const t = this.band.now; if (t > 0 && this.tune < t + 0.3) { const near = [0.9, 2.6, 4.3, 6.2, 7.95].reduce((m, q, i) => { const p = spot(q, 0.1), h = this.hear(p.x, p.y, p.z, 34); return h > m.h ? { h, i } : m; }, { h: 0, i: 0 }); if (this.tune < t) this.tune = t + 0.05; const beat = 0.24, S = [0, 2, 3, 5, 7, 10, 12, 14, 15], step = Math.round(this.tune / beat), R = new Rng(hash32(near.i, Math.floor(step / 32) % 4, step % 32)), root = 57 + near.i * 2; if (near.h > 0.02) { if (R.chance(0.62)) this.band.note(root + 12 + S[R.int(0, 8)]!, this.tune, 0.22, 0.05 * near.h, 'square', 1500, 0.15); if (step % 4 === 0) this.band.note(root - 12 + (step % 16 < 8 ? 0 : 5), this.tune, 0.3, 0.09 * near.h, 'triangle', 600, 0.1); if (step % 4 === 2) this.band.hit(this.tune, 0.04, 0.03 * near.h, 5000); } this.tune += beat; }
  }
  /** Somebody saying something two walls away. */
  private chatter(k: number) { const t = this.band.now, f = 47 + Math.random() * 16, n = 3 + Math.floor(Math.random() * 6); for (let i = 0; i < n; i++) this.band.note(f + Math.random() * 5 - 2, t + i * 0.13 + Math.random() * 0.04, 0.11, 0.035 * k, 'sawtooth', 500 + Math.random() * 900, 0.35); }

  // ---- What there is to do

  /** For the jobs, which have people of their own to speak for. */ speak(who: { name: string; title: string; radio?: boolean }, line: string, opts: { label: string; note?: string; off?: string; pick(): void }[], bye?: string) { this.say(who, line, opts, bye); }
  did(w: string) { return this.has(w); } mark(w: string) { this.done(w); } get near() { return this.me; } get air() { return this.puffs; } get onLift() { const m = this.me, L = this.lift; return !!this.c.feet && Math.abs(m.x - LIFT.x) < LIFT.half && Math.abs(m.z) < LIFT.half && m.y > L.y - 0.5 && m.y < L.y + 1 && L.v !== 0; }
  go(door: DoorId) { this.c.audio.rap('wood', 0.9, 0.7); this.c.enter(home(this.c, this, door), this.site); }
  feed(id: BoostId, cr: number, what: string) { const p = this.c.deals.p; if (p.credits < cr) { this.c.audio.deny(); this.c.say('Not enough credits', `This costs ${cr} cr and you have ${p.credits} cr`, true); return false; } this.c.deals.earn(-cr); kinSave(p).boosts[id] = p.clock + BOOSTS[id].secs; this.c.audio.munch(); this.c.say(what, BOOSTS[id].does); return true; }
  acts(): Act[] {
    if (!this.up || this.far > 130 || this.c.room) return []; const me = this.me, out: Act[] = [], J = this.jobs;
    for (const [id, t] of Object.entries(DOORS) as [DoorId, number][]) { const p = spot(t, 0.1); if (Math.abs(p.y - me.y) < 3 && Math.hypot(p.x - me.x, p.z - me.z) < 4) out.push(this.act(`door${id}`, p.x + Math.sin(p.r + 1.57) * -0.6, p.y, p.z, 2.3, this.s.met.includes(id) ? 'Knock and go in' : 'Knock', () => this.go(id))); }
    for (const p of this.cast) if (!p.s.gone && Math.abs(p.s.pos.y - me.y) < 2 && p.s.pos.distanceTo(me) < 3) out.push(this.act(`t${p.name}`, p.s.pos.x, p.s.pos.y, p.s.pos.z, 2.8, `Talk to ${p.name}`, () => p.talk()));
    // The lift: from inside, where to; from a landing, come here.
    const L = this.lift, on = Math.abs(me.x - LIFT.x) < LIFT.half && Math.abs(me.z) < LIFT.half && Math.abs(me.y - L.y) < 1; if (!J.hung) { if (on) out.push(this.act('ride', LIFT.x, L.y, 0, 2.6, 'Work the lift', () => this.panel())); else for (const t of LIFT.stops) { const y = Math.max(0.12, high(t)), x = LIFT.x + LIFT.half + 0.8; if (Math.abs(me.y - y) < 1.5 && Math.hypot(me.x - x, me.z) < 2.6 && Math.abs(L.y - y) > 1) out.push(this.act('call', x, y, 0, 2.6, 'Call the lift', () => this.send(t))); } }
    const Y = high(TURNS); if (Math.abs(me.y - Y) < 2) { const g = Math.hypot(me.x - 9, me.z + 9); if (g < 4) out.push(this.act('glass', 9, Y, -9, 2.6, 'Look through the telescope', () => J.telescope())); if (Math.hypot(me.x, me.z + 9.4) < 3) out.push(this.act('bell', 0, Y, -9.4, 2.4, 'Ring the bell', () => J.ring())); }
    J.acts(out, (key, x, y, z, reach, label, fn, o) => this.act(key, x, y, z, reach, label, fn, o)); return out;
  }
  private panel() { const at = this.lift.y, opts = LIFT.stops.map((t) => ({ t, y: Math.max(0.12, high(t)) })).filter((q) => Math.abs(q.y - at) > 1).map((q) => ({ label: q.t ? `Floor ${floorAt(q.y)}` : 'The pavement', note: ({ 2.5: 'The kitchens, and a walk to the school', 4.5: 'The gardens', 6.5: 'Down a turn to the pitch', 7.5: 'Half a turn from the top' } as Record<number, string>)[q.t], pick: () => { this.c.talk.close(); this.send(q.t); } })); this.say({ name: 'The lift', title: 'Goods, pianos and people' }, 'A brass handle and a list of floors in chalk. Somebody has added “all of them nice”.', opts, 'Stay here'); }
  sights(): Sight[] {
    if (!this.up || this.far > 160 || this.c.room) return []; const me = this.me, out: Sight[] = [], s = (key: string, x: number, y: number, z: number, label: string, sub?: string, job = false) => out.push({ key: `${this.site.id}${key}`, pos: this.seat.global(x, y, z, V()), label, sub, job }), near = (x: number, y: number, z: number, r: number) => Math.hypot(me.x - x, (me.y - y) * 1.5, me.z - z) < r;
    for (const p of this.cast) if (!p.s.gone && near(p.s.pos.x, p.s.pos.y, p.s.pos.z, 22) && p.s.pos.distanceTo(me) > 3) s(p.name, p.s.pos.x, p.s.pos.y + 2.1, p.s.pos.z, p.name, p.title);
    for (const [id, t] of Object.entries(DOORS) as [DoorId, number][]) { const p = spot(t, 0.1); if (near(p.x, p.y, p.z, 26)) s(id, p.x, p.y + 2.7, p.z, ({ vell: 'The Vells', prane: 'Mr Prane’s beds', sisters: 'The Nine Sisters', cupboard: 'Jun and Mirrel' })[id], 'Somebody is in'); }
    for (const p of PEAKS) { const e = spot(p.t, 0.9); if (near(e.x, e.y, e.z, 30)) s(p.id, p.x, p.y + 3, p.z, ({ school: 'The school', farm: 'The gardens', kitchens: 'Forty kitchens', pitch: 'Floor 60' })[p.id], 'Over the bridge'); } this.jobs.sights(s, near); return out;
  }
  goal() { return this.far < 220 && !this.c.room ? this.jobs.goal() : null; }
  /** What one knows by now, for those who would like to hear it. */ get known() { return evidence(this.s); } readonly ev = EV; readonly note = notice;
  override dispose() { this.jobs.dispose(); this.band.dispose(); super.dispose(); } }

export default (s: PlotStead, body: PlanetBody, c: Ctx) => new Hive(s, body, c);

import * as THREE from 'three';
import { Rng, hash32 } from '../../core/rng';
import type { City } from '../../render/city';
import type { CityTraffic } from '../../render/citytraffic';
import type { TreeSpot } from '../../render/citytrees';
import { lampLight } from '../../render/openkit';
import { Signs } from '../../render/stationkit';
import { Plain, drawRoom, type On } from '../../render/capital/yards';
import type { PlanetBody } from '../../render/planet';
import { Field, HALF, N, layout, type Room, type YardWish } from '../../universe/capital/yards/plan';
import { YARDS, type Snack, type YardSet } from '../../universe/capital/yards/sets';
import { outOf } from '../../universe/solids';
import { PLAIN, VAN, hullOf, vanSeed, type Van } from '../../universe/vans';
import type { Act, Ctx, Place } from '../field';
import { OpenPlace, V } from '../places/open';
import { SteadPlace } from '../steads/kit';
import type { PlotStead } from './kit';

/**
 * The ground round whatever stands on a plot of the Metropole: laid out (universe/capital/yards), drawn (render/capital/yards.ts) and walked on
 * here, once the plot itself is up, in between what it has put there. Nobody has to ask for it. A `PlotPlace` may say `grounds` (kit.ts) for what to
 * keep clear, and `{ off: true }` if it has seen to its own. One mesh, its light baked in; trees are the city's, vehicles the street's.
 */
export class Yard extends SteadPlace {
  readonly spaces: Room[] = []; private set: YardSet; private k = new Plain(); /** What lies flat, and has no shadow to throw. */ private flat = new Plain(); private signs = new Signs(1024, 256); private spots: { what: 'seat' | 'counter'; at: THREE.Vector3; a: number; snack?: Snack }[] = []; private trees: TreeSpot[] = []; private makes: Van[] = []; private hush = false; private cars: { x: number; y: number; z: number; a: number; v: number }[] = [];
  private city: City | null = null; private rank: ReturnType<CityTraffic['rank']> | null = null; private of: CityTraffic | null = null; private field!: Field; private laid = false; /** For scripts: what was free, before. */ open = 0;
  constructor(readonly plot: PlotStead, b: PlanetBody, c: Ctx, private inner: Place | null, wish: YardWish) {
    super(plot, b, c); this.hush = !!wish.quiet; this.set = YARDS[wish.as ?? plot.plot.ward]; const rich = this.rich; this.most = rich > 1 ? 12 : rich ? 9 : 3; this.cover.k = 0.02; this.recover(); this.bin.push(this.signs); this.u.uSign!.value = this.signs.tex;
    const on = (g: Generator<void, void>) => { const go = () => { if (!g.next().done) this.soon(go); }; this.later(go); };
    on(this.survey(wish)); on(this.plan(wish)); this.later(() => { for (const q of this.spaces) this.later(() => this.room(q)); this.finish(this.k, 0.16); this.later(() => { /* The street beside it is lit from end to end, and so is this. */ const F = this.flat, lit = this.lamps.map((l) => ({ ...l, p: l.p * 2.6, r: l.r * 1.4 })); let at = 0; const some = () => { const to = Math.min(F.nv, at + Math.max(600, Math.floor(300_000 / (1 + this.lamps.length)))); lampLight(F, lit, 1.3, at, to); if ((at = to) < F.nv) return this.soon(some); if (!F.nv) return; const m = this.mesh(F); m.castShadow = false; }; some(); }); this.later(() => { this.laid = true; this.lend(); }); });
  }
  private get rich() { const w = this.c.world; return w.least ? 0 : w.quality === 'low' ? 0 : w.quality === 'medium' ? 1 : 2; }
  /** What there is already, from everything anybody has put on it. */
  private *survey(wish: YardWish): Generator<void, void> {
    const L = this.c.city?.layout, p = this.plot.plot, o = L?.block(4, p.cx, p.cy) ?? null, lot = o?.lot ?? [-76, 76, -76, 76], f = (this.field = new Field([Math.max(lot[0], -HALF) + 0.4, Math.min(lot[1], HALF) - 0.4, -lot[3] + 0.4, -lot[2] - 0.4])); if (o) f.vols(o.vols, 2.6);
    yield; const P = this.inner instanceof OpenPlace ? this.inner : null; if (P) { f.solids(P.S.boxes, P.S.slabs, this.ground, 2); yield* this.seen(P.group); const all = (P as unknown as { souls: { pos: THREE.Vector3; goal?: THREE.Vector3 | null }[] }).souls; for (const s of all) { f.round(s.pos.x, s.pos.z, 2.4); if (s.goal) f.lane(s.pos.x, s.pos.z, s.goal.x, s.goal.z, 1.2); } }
    for (const k of wish.keep ?? []) f.round(k.x, k.z, k.r); for (const l of wish.lanes ?? []) f.lane(...l);
    // A way in from every side, widest in front, as far as there is something to walk up to.
    const [x0, x1, z0, z1] = f.lot, run = (x: number, z: number, dx: number, dz: number, half: number, max: number) => { let t = 3; while (t < max && f.free(x + dx * t, z + dz * t)) t++; f.lane(x, z, x + dx * t, z + dz * t, half); }; run(0, z1, 0, -1, 5, 90); run(0, z0, 0, 1, 2.4, 40); run(x0, 0, 1, 0, 2.4, 40); run(x1, 0, -1, 0, 2.4, 40); for (let i = 0; i < N * N; i++) this.open += f.g[i] ? 0 : 1;
  }
  /** Whatever can be seen of it near the ground, solid or not: a floor somebody laid, a rope, a chalk line. Not light. */
  private *seen(group: THREE.Object3D): Generator<void, void> {
    const f = this.field, v = V(), a = V(), b = V(), c = V(), d = V(), M = new THREE.Matrix4(), list: THREE.Mesh[] = [], inv = new THREE.Matrix4(); group.updateMatrixWorld(true); inv.copy(group.matrixWorld).invert(); group.traverse((m) => { if ((m as THREE.Mesh).isMesh) list.push(m as THREE.Mesh); }); let n = 0;
    const put = (p: THREE.Vector3) => { const y = p.y - this.ground(p.x, p.z); if (y > 0.02 && y < 2.7) f.box(p.x, p.z, 0.4, 0.4); };
    for (const m of list) {
      const g = m.geometry, q = g?.getAttribute('position') as THREE.BufferAttribute | undefined; if (!q || (g as THREE.InstancedBufferGeometry).isInstancedBufferGeometry || m.visible === false || (!Array.isArray(m.material) && m.material.transparent && !m.material.depthWrite)) continue; M.multiplyMatrices(inv, m.matrixWorld);
      if ((m as THREE.InstancedMesh).isInstancedMesh) { const I = m as THREE.InstancedMesh; if (!g.boundingSphere) g.computeBoundingSphere(); for (let i = 0; i < Math.min(I.count, 900); i++) { const e = new THREE.Matrix4(); I.getMatrixAt(i, e); e.premultiply(M); v.copy(g.boundingSphere!.center).applyMatrix4(e); const R = Math.min(2.5, g.boundingSphere!.radius * Math.max(e.getMaxScaleOnAxis(), 0)), y = v.y - this.ground(v.x, v.z); if (y - R < 2.6 && y > -1 && R > 0.02 && Math.abs(v.x) < HALF && Math.abs(v.z) < HALF) f.round(v.x, v.z, R + 0.4); if (i % 200 === 199) yield; } continue; }
      const ix = g.index, T = (ix ? ix.count : q.count) / 3; for (let t = 0; t < T; t++) {
        if (++n % 6000 === 0) yield; const at = (k: number, o: THREE.Vector3) => o.fromBufferAttribute(q, ix ? ix.getX(t * 3 + k) : t * 3 + k).applyMatrix4(M); at(0, a); if (Math.abs(a.x) > HALF + 60 || Math.abs(a.z) > HALF + 60) continue; at(1, b); at(2, c); if (Math.min(a.y, b.y, c.y) > 9) continue; /* A floor over half the plot is a floor, and things stand on floors. */ if (Math.max(a.y, b.y, c.y) < 0.12 && Math.max(Math.abs(a.x - c.x), Math.abs(a.x - b.x)) > 22 && Math.max(Math.abs(a.z - c.z), Math.abs(a.z - b.z)) > 22) continue;
        const l = Math.max(Math.hypot(a.x - b.x, a.z - b.z), Math.hypot(b.x - c.x, b.z - c.z), Math.hypot(a.x - c.x, a.z - c.z), Math.min(6, Math.max(Math.abs(a.y - b.y), Math.abs(a.y - c.y)))), s = Math.min(40, Math.max(1, Math.ceil(l / 1.4))); if (s > 24 && Math.abs(a.y - b.y) + Math.abs(a.y - c.y) < 0.02 && Math.max(Math.abs(a.x), Math.abs(a.z)) > HALF) continue;
        for (let i = 0; i <= s; i++) for (let j = 0; j <= s - i; j++) put(d.copy(a).addScaledVector(v.copy(b).sub(a), i / s).addScaledVector(v.copy(c).sub(a), j / s));
      }
      yield;
    }
  }
  private *plan(wish: YardWish): Generator<void, void> { const g = layout(this.field, this.plot.plot.ward, hash32(this.stead.seed, 0x9a2d), [9, 26, 34][this.rich]!, wish); let q = g.next(); while (!q.done) { yield; q = g.next(); } this.spaces.push(...q.value); }
  /** One of them: drawn flat, then let down onto the ground. */
  private room(q: Room) {
    const k = this.k, from = k.nv, r = new Rng(q.seed), g = this.ground, L0 = this.lamps.length, to = (x: number, z: number) => outOf({ x: q.x, z: q.z, r: q.a }, x, z);
    const d: On = { k, floor: this.flat, Y: this.set, ward: this.plot.plot.ward, signs: this.signs, r, rich: this.rich,
      solid: (x, z, hx, hz, h, o = {}) => { const [u, v] = to(x, z), y = g(u, v) + (o.y ?? 0); this.S.box({ x: u, z: v, r: q.a + (o.a ?? 0), hx, hz, y0: y - 0.5, y1: y + h, top: o.top }); },
      lamp: (x, y, z, c, p, r2, far) => { const [u, v] = to(x, z); this.lamps.push({ x: u, y: y + g(u, v), z: v, c, p, r: r2, far }); },
      who: (x, z, a, pose, y = 0) => { if (this.hush) return; const [u, v] = to(x, z), t = a + q.a; this.add({ pos: V(u, g(u, v) + Math.max(y, 0.05), v), face: V(Math.sin(t), 0, Math.cos(t)), seed: hash32(q.seed, this.souls.length, 0x3b), pose, cloth: [-1, 0, 0], cast: 255, curious: pose === 'stand' }); },
      spot: (what, x, z, a, y) => { if (this.hush && what === 'counter') return; const [u, v] = to(x, z); this.spots.push({ what, at: V(u, g(u, v) + y, v), a: a + q.a, snack: what === 'counter' ? r.pick(this.set.snacks) : undefined }); },
      tree: (x, z, s, y = 0) => { const [u, v] = to(x, z), p = this.seat.global(u, g(u, v) + y, v, V()).sub(this.anchor); this.trees.push({ x: p.x, y: p.y, z: p.z, s, seed: r.seed(), k: this.set.tree }); },
      car: (x, z, a, v) => { if (this.hush) return; /* Each make is a drawing of its own, three times over, so a yard has four. */ if (!this.makes.includes(v)) { if (this.makes.length > 3) v = this.makes.find((m) => m !== 'bike') ?? v; else this.makes.push(v); } const [u, w] = to(x, z), h = hullOf(vanSeed(v, 0.5)) ?? PLAIN; this.cars.push({ x: u, y: g(u, w) + 0.06, z: w, a: a + q.a, v: vanSeed(v, r.range(0.02, 0.98)) }); this.S.box({ x: u, z: w, r: a + q.a, hx: h.x, hz: h.z, y0: g(u, w) - 0.2, y1: g(u, w) + h.y * 2 }); },
      fire: (x, y, z, size, smoke) => { const [u, v] = to(x, z); this.fires.push({ x: u, y: y + g(u, v), z: v, size, smoke, spit: 0.05 }); } };
    const F = this.flat, f0 = F.nv; k.at(q.x, 0, q.z, () => F.at(q.x, 0, q.z, () => drawRoom(d, q), q.a), q.a); for (const [K, n0] of [[k, from], [F, f0]] as const) for (let i = n0; i < K.nv; i++) K.pos[i * 3 + 1]! += g(K.pos[i * 3]!, K.pos[i * 3 + 2]!); void L0;
  }
  private anchor = this.seat.global(0, 0, 0, V());
  /** The plot's own lamps and ours go to the ground together. */
  private lend() { const P = this.inner as unknown as { mine?: PlanetBody['lamps'] } | null; if (P?.mine?.length) { P.mine.push(...this.mine); this.mine = []; } }
  private get key() { return -(this.plot.plot.cx * 8192 + this.plot.plot.cy) - 2; }
  tick(_dt: number) {
    const near = this.far < 420; this.group.visible = near && !this.c.room; if (!this.laid) return; const c = this.c.city ?? null, T = c?.traffic ?? null;
    if (c !== this.city) { this.city = c; if (c && this.trees.length) c.plant(this.key, this.anchor, this.trees, 110); }
    if (T !== this.of) { this.rank?.dispose(); this.rank?.mesh.removeFromParent(); this.rank = null; this.of = T; if (T && this.cars.length) { this.rank = T.rank(Math.min(12, this.cars.length)); this.group.add(this.rank.mesh); for (const q of this.cars.slice(0, 24)) this.rank.put(q.x, q.y, q.z, Math.sin(q.a), 0, Math.cos(q.a), 0, 1, 0, q.v, 0, 0, null, 1); this.rank.show(); } }
    if (this.rank) this.rank.mesh.visible = this.far < 260;
  }
  acts(feet: THREE.Vector3): Act[] {
    if (!this.laid || this.far > 130 || this.c.touch.seat || this.c.talk.isOpen) return []; void feet; const m = this.me; let best = null as (typeof this.spots)[number] | null, bd = 1.7; for (const s of this.spots) { const d = Math.abs(s.at.x - m.x) + Math.abs(s.at.z - m.z); if (d < bd && Math.abs(s.at.y - m.y) < 1.6) { bd = d; best = s; } } if (!best) return [];
    const s = best, i = this.spots.indexOf(s); if (s.what === 'seat') return [this.act(`yseat${i}`, s.at.x, s.at.y, s.at.z, 1.5, 'Sit down', () => this.c.touch.sit(this.seat.global(s.at.x, s.at.y, s.at.z, V()), this.seat.dirGlobal(V(Math.sin(s.a), 0, Math.cos(s.a)), V())))];
    const q = s.snack!; return [this.act(`ybuy${i}`, s.at.x, s.at.y + 1.1, s.at.z, 2.1, `Buy: ${q.what}, ${q.cost} cr`, () => { const p = this.c.deals.p; if (p.credits < q.cost) { this.c.say('You cannot afford this', `It costs ${q.cost} credits.`, true); return; } p.credits -= q.cost; const K = this.c.armed.kit; K.hull = Math.min(100, K.hull + 15); this.c.audio.coin(); this.c.audio.munch(); this.c.say(q.what, q.taste); this.c.keep(); })];
  }
  override dispose() { this.city?.unplant(this.key); this.rank?.dispose(); this.rank?.mesh.removeFromParent(); super.dispose(); }
}
export type { Van }; export { VAN };

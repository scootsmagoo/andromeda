import * as THREE from 'three';
import { clamp, type Rgb } from '../../core/math';
import { ALL, facing, type Floor, type Lamp, type Prop, type Rm, type Slab, type Sort, type Trap } from '../../universe/delveplan';
import { LAMPS, type LitUniforms } from '../lit';
import { RoomDeck, type RoomHit } from '../roomdeck';
import { Rays } from '../ruinfx';
import type { World } from '../world';
import { Bake, Kind, Work, delveMaterial, delveUniforms, ownLamps, type DelveUniforms, type Paint } from './delvekit';
import { lookFor, type Look } from './delvelook';
import { drawProp, shelf } from './delveprops';
import { dress } from './delvedress';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), a = V(), UP = V(0, 1, 0);
const TRIM: Partial<Record<Slab['m'], number>> = { trim: 0.04, wood: 0.02, metal: 0.03 };
/** Something that is not where it was: a door, a lid, a lift. */
export interface Piece { mesh: THREE.Mesh; at: THREE.Vector3; r: number; room: number }
interface Patch { work: Work; l: Float32Array; d: Float32Array; mesh: THREE.Mesh; room: number; to: THREE.Matrix4 | null }

/** A floor to look at, put up a slice at a time while somebody is busy on the one above. */
export class FloorKit {
  readonly root = new THREE.Group(); readonly look: Look; readonly u: DelveUniforms; readonly own: LitUniforms; readonly mat: THREE.MeshStandardMaterial; readonly lamps: (Lamp & { rgb: Rgb })[];
  /** Fit to be seen; and as good as it gets. */ ready = false; fine = false; private bake: Bake; private quick: Bake; private patches: Patch[] = []; private rooms: THREE.Mesh[] = [];
  readonly lids: Piece[] = []; readonly doors: Piece[] = []; readonly lifts: Piece[] = []; readonly shelves: Piece[] = []; readonly wheels: Piece[] = []; readonly gates: Piece[] = []; readonly water: THREE.Mesh[] = []; readonly tops = new Map<number, Piece>(); readonly hangs: Piece[] = [];
  readonly traps: Piece[][] = []; private job: Generator<void, void>;
  constructor(world: World, readonly plan: Floor) {
    const deep = plan.n / plan.delve.floors; this.look = lookFor(plan.delve.sort, deep); this.u = delveUniforms(world.tex.detail); this.own = ownLamps(world.self); this.mat = delveMaterial(this.own, this.u); const h = this.look.haze; this.u.uHaze.value.set(h[0], h[1], h[2], h[3]);
    this.lamps = plan.lamps.map((l) => ({ ...l, rgb: (l.c[0] === -1 ? this.look.lamp : l.c) as Rgb })); this.bake = new Bake(this.lamps, plan.stone, this.look.dark); this.quick = new Bake(this.lamps, null, this.look.dark); this.job = this.build();
  }
  /** A few milliseconds' worth. True when there is no more to do. */
  step(): boolean { return this.fine || !!this.job.next().done; }
  /** All of it that matters, now. */
  rush() { while (!this.ready) this.step(); }
  private fill(W: Work, b: Bake, shade: boolean, l: Float32Array, d: Float32Array, from: number, to: number) { const p = W.p, n = W.n; let near: ReturnType<Bake['near']> = [], cx = 1e9, cy = 0, cz = 0; for (let i = from; i < to; i++) { const k = i * 3, x = p[k]!, y = p[k + 1]!, z = p[k + 2]!; if (Math.abs(x - cx) + Math.abs(y - cy) + Math.abs(z - cz) > 2) { cx = x; cy = y; cz = z; near = b.near(x, y, z, 2); } b.point(near, x, y, z, n[k]!, n[k + 1]!, n[k + 2]!, shade, l, d, i, W.r[i]!); } }
  private put(W: Work, room: number, to: THREE.Matrix4 | null = null): THREE.Mesh {
    const n = W.size, l = new Float32Array(n * 4), d = new Float32Array(n * 4); this.fill(W, this.quick, false, l, d, 0, n); const g = W.build({ l, d }), mesh = new THREE.Mesh(g, this.mat);
    if (to) { g.applyMatrix4(to); turnBack(d, to); } mesh.matrixAutoUpdate = !!to; this.patches.push({ work: W, l, d, mesh, room, to }); return mesh;
  }
  /** Something that will move, drawn about its own foot. */
  piece(x: number, y: number, z: number, r: number, room: number, draw: (W: Work) => void): Piece {
    const W = new Work(); W.room = room; W.cell = 1; W.at(x, y, z, () => draw(W), r); const q = new THREE.Quaternion().setFromAxisAngle(UP, r), at = V(x, y, z), mesh = this.put(W, room, new THREE.Matrix4().compose(at, q, V(1, 1, 1)).invert()); mesh.position.copy(at); mesh.quaternion.copy(q); this.root.add(mesh); return { mesh, at, r, room };
  }
  private *build(): Generator<void, void> {
    const F = this.plan, sort = F.delve.sort, L = this.look, P = L.paint, byRoom = F.rooms.map(() => [] as (Slab | Prop)[]); for (const s of F.slabs) byRoom[s.room]!.push(s); for (const p of F.props) if (!(p.k === 'gate')) byRoom[p.room]!.push(p); yield;
    for (const R of F.rooms) {
      const W = new Work(); W.room = R.id; W.cell = sort === 'mine' ? 1.1 : 1.6; let n = 0;
      for (const o of byRoom[R.id]!) {
        if ('m' in o) { W.paint(P[o.m]); W.wild = o.wild ?? 0; W.at(o.x, o.y, o.z, () => this.slab(W, o), o.r, o.rx ?? 0); W.wild = 0; }
        else { if (o.k === 'frame' && F.ways.some((w) => w.secret && (Math.hypot(w.x0 - o.x, w.z0 - o.z) < 0.9 || Math.hypot(w.x1 - o.x, w.z1 - o.z) < 0.9))) continue; const c = W.cell; W.cell = 0.9; drawProp(W, o, L, sort); W.cell = c; }
        if (++n % 5 === 0) yield;
      }
      dress(W, F, R, L); yield;
      if (W.size) { const m = this.put(W, R.id); m.updateMatrix(); this.rooms[R.id] = m; this.root.add(m); } yield;
    }
    // What opens, shuts, rises and turns.
    for (const d of F.doors) this.doors.push(this.piece(d.x, d.y, d.z, d.r, F.ways[d.way]!.a, (W) => { W.paint(P.wall); W.box(0, d.h / 2, 0, d.w, d.h / 2, 0.3, 0, 63); W.paint(P.dark); W.box(d.w * 0.72, 1.25, 0.31, 0.035, 0.3, 0.008); }));
    for (const l of F.lifts) this.lifts.push(this.piece(l.x, 0, l.z, 0, l.room, (W) => { W.paint(P.metal); W.box(0, -0.08, 0, l.half, 0.08, l.half, 0.02); W.paint(P.trim); for (const e of [-1, 1]) { W.box(e * (l.half - 0.06), -0.06, 0, 0.07, 0.085, l.half, 0.02); W.box(0, -0.06, e * (l.half - 0.06), l.half, 0.085, 0.07, 0.02); } W.lit(L.accent, 1.5); for (const e of [-1, 1]) for (const f of [-1, 1]) W.box(e * (l.half - 0.16), 0.01, f * (l.half - 0.16), 0.05, 0.012, 0.05); }));
    for (const s of F.shelves) this.shelves.push(this.piece(s.x, s.y, s.z, s.r, s.room, (W) => { W.cell = 1; shelf(W, P.wood); W.paint(P.metal); for (const e of [-1, 1]) W.box(e * 1.3, 0.05, 0, 0.1, 0.05, 0.38, 0.02); })); yield;
    for (const t of F.things) {
      if (t.k === 'chest' || t.k === 'hoard') this.lids[t.id] = this.chest(t.x, t.y, t.z, t.r, t.room, t.k === 'hoard'); else if (t.k === 'captive') { const g = F.props.find((p) => p.k === 'gate' && p.room === t.room); if (g) this.gates[t.id] = this.piece(g.x, g.y, g.z, g.r, g.room, (W) => drawProp(W, { ...g, x: 0, y: 0, z: 0, r: 0 }, L, sort)); }
      else if (t.k === 'crank' && sort !== 'hold') { this.piece(t.x - Math.sin(t.r) * 0.35, t.y, t.z - Math.cos(t.r) * 0.35, t.r, t.room, (W) => station(W, sort, t.n, P, L.accent)); } else if (t.k === 'wheel' || t.k === 'crank') { this.wheels[t.id] = this.piece(t.x - Math.sin(t.r) * 0.35, t.y + 1.15, t.z - Math.cos(t.r) * 0.35, t.r, t.room, (W) => { W.paint([Kind.Metal, t.k === 'wheel' || sort === 'hold' ? [0.55, 0.07, 0.04] : [0.55, 0.34, 0.1]]); W.ring(0, 0, 0.12, 0.42, 0.045, 24, 7); for (let i = 0; i < 4; i++) W.at(0, 0, 0.12, () => W.box(0, 0, 0, 0.42, 0.025, 0.025), 0, 0, (i * Math.PI) / 4); W.ball(0, 0, 0.14, 0.09, 10); }); this.piece(t.x - Math.sin(t.r) * 0.35, t.y, t.z - Math.cos(t.r) * 0.35, t.r, t.room, (W) => { W.paint(P.metal); W.box(0, 0.6, -0.1, 0.28, 0.6, 0.16, 0.05); W.box(0, 1.15, -0.06, 0.2, 0.2, 0.14, 0.05); W.paint(P.trim); W.box(0, 0.08, -0.1, 0.42, 0.08, 0.3, 0.03); W.lit(L.accent, 1.2); W.box(0, 0.75, 0.065, 0.09, 0.035, 0.01); }); }
      else if (t.k === 'note') this.piece(t.x, t.y, t.z, t.r, t.room, (W) => { W.paint(P.trim); W.turn(0, 0, 0, [[0.34, 0], [0.3, 0.1], [0.11, 0.16], [0.1, 0.9], [0.24, 1.0], [0, 1.0]], 12); W.paint([Kind.Worn, [0.68, 0.6, 0.45]]); W.at(0, 1.07, 0.02, () => { for (const e of [-1, 1]) W.at(e * 0.15, 0.015, 0, () => W.box(0, 0, 0, 0.15, 0.015, 0.2, 0.005), 0, 0, e * 0.12); }, 0, 0.42); });
      else if (t.k === 'body') this.piece(t.x, t.y, t.z, t.r, t.room, (W) => this.sitter(W));
      yield;
    }
    // What lies in wait. Each shows plainly what it is going to do.
    F.traps.forEach((t, i) => { const c = Math.cos(t.r), q = Math.sin(t.r), list: Piece[] = [], at = (v: number, y: number, draw: (W: Work) => void) => list.push(this.piece(t.x + q * v, t.y + y, t.z + c * v, t.r, F.ways[t.way]!.a, draw)), n = trapParts(t); for (let j = 0; j < n; j++) { const v = trapAt(t, j); if (t.k === 'press') at(v, t.h, (W) => { W.paint(P.metal, 0.8); W.box(0, 0.7, 0, t.w - 0.04, 0.7, 0.62, 0.05); W.paint([Kind.Hazard, [0.55, 0.34, 0.02]]); W.box(0, 0.1, 0, t.w - 0.02, 0.1, 0.64, 0.02); }); else if (t.k === 'blades') at(v, t.h + 0.1, (W) => { W.paint(P.metal, 0.6); W.rod(0, -1.5, 0, 0.035, 1.5, 7); W.at(0, -t.h + 0.95, 0, () => { W.paint([Kind.Metal, [0.5, 0.48, 0.44]]); W.arch(0, 0.55, 0, 0.42, 0.34, 0.02, Math.PI * 1.12, Math.PI * 1.88, 12); W.paint(P.metal, 0.6); W.box(0, 0.75, 0, 0.3, 0.06, 0.05, 0.02); }); W.rod(0, -t.h + 1.6, 0, 0.035, t.h - 1.6, 7); }); else if (t.k === 'spikes') at(v, -0.75, (W) => { W.paint([Kind.Metal, [0.42, 0.4, 0.36]]); for (let x = -3; x <= 3; x++) for (const z of [-0.35, 0, 0.35]) W.rod((x / 3) * (t.w - 0.25), 0, z, 0.045, 0.74, 6, 0.004); }); else if (t.k === 'jets') at(v, 0, (W) => { for (const e of [-1, 1]) { W.paint(P.metal, 0.7); W.at(e * (t.w - 0.03), 0.9, 0, () => W.turn(0, 0, 0, [[0.2, 0], [0.16, 0.1], [0.09, 0.18], [0.07, 0.18], [0.06, 0.02]], 12), 0, 0, e * Math.PI / 2); W.paint([Kind.Worn, [0.01, 0.008, 0.007]]); W.box(e * (t.w - 0.012), 0.9, 0, 0.01, 0.34, 0.3); } W.paint([Kind.Hazard, [0.55, 0.34, 0.02]]); W.box(0, 0.006, 0, t.w - 0.1, 0.006, 0.34); }); else at(v, 0, (W) => { for (const e of [-1, 1]) { W.paint(P.metal, 0.5); W.box(e * (t.w - 0.05), 1, 0, 0.06, 1, 0.07, 0.02); W.lit([1, 0.1, 0.05], 1.6); for (const y of [0.45, 1.05, 1.65]) W.box(e * (t.w - 0.12), y, 0, 0.012, 0.035, 0.03); } }); } this.traps[i] = list; }); yield;
    for (const R of F.rooms) if (R.shape === 'pool') { const W = new Work(), e = 2.3; W.room = R.id; W.paint(P.water); W.at(R.x, R.y, R.z, () => W.face([-R.hx + e - 0.1, 0, R.hz - e + 0.1], [(R.hx - e) * 2 + 0.2, 0, 0], [0, 0, -(R.hz - e) * 2 - 0.2], 0, 0, 1.6)); const m = this.put(W, R.id, new THREE.Matrix4().makeTranslation(0, -R.y, 0)); m.position.y = R.y; this.water[R.id] = m; this.root.add(m); }
    // The long drops have weather at the bottom of them.
    this.ready = true; yield;
    // Now again, asking the walls.
    for (const q of this.patches) { const n = q.work.size; for (let i = 0; i < n; i += 90) { const l = q.l, d = q.d, end = Math.min(n, i + 90); this.fill(q.work, this.bake, true, l, d, i, end); if (q.to) turnBack(d, q.to, i, end); yield; } const g = q.mesh.geometry; g.getAttribute('aL').needsUpdate = true; g.getAttribute('aD').needsUpdate = true; q.work = null as never; yield; }
    this.patches = []; this.fine = true;
  }
  private slab(W: Work, s: Slab) { const f = s.f || ALL, c = W.cell; if (s.m === 'dark' && s.hy > 6) W.cell = 3; W.box(0, 0, 0, s.hx, s.hy, s.hz, f === ALL || f === (ALL & ~8) ? TRIM[s.m] ?? 0 : 0, f); W.cell = c; }
  private chest(x: number, y: number, z: number, r: number, room: number, big: boolean): Piece {
    const P = this.look.paint, sort = this.plan.delve.sort, k = big ? 1.35 : 1, tin = sort === 'hulk' || sort === 'works' || sort === 'gaol' || sort === 'pumps'; const metal = big ? ([Kind.Metal, [0.66, 0.42, 0.12]] as Paint) : P.metal;
    this.piece(x, y, z, r, room, (W) => { W.paint(tin ? P.trim : P.wood); W.box(0, 0.26 * k, 0, 0.5 * k, 0.24 * k, 0.32 * k, 0.03); W.paint(metal); for (const e of [-1, 0, 1]) W.box(e * 0.4 * k, 0.26 * k, 0, 0.045, 0.255 * k, 0.335 * k, 0.01); W.paint([Kind.Worn, [0.01, 0.008, 0.006]]); W.box(0, 0.505 * k, 0, 0.44 * k, 0.005, 0.27 * k); W.lit(big ? [1, 0.7, 0.2] : this.look.accent, 0.7); W.box(0, 0.4 * k, 0.335 * k, 0.05, 0.05, 0.01); });
    return this.piece(x - Math.sin(r) * 0.32 * k, y + 0.5 * k, z - Math.cos(r) * 0.32 * k, r, room, (W) => { W.paint(tin ? P.trim : P.wood); W.box(0, 0.08 * k, 0.32 * k, 0.51 * k, 0.085 * k, 0.33 * k, 0.05); W.paint(metal); for (const e of [-1, 0, 1]) W.box(e * 0.4 * k, 0.085 * k, 0.32 * k, 0.05, 0.095 * k, 0.345 * k, 0.03); });
  }
  /** Somebody who sat down for a minute. */
  private sitter(W: Work) { const P = this.look.paint; W.paint([Kind.Cloth, [0.2, 0.15, 0.1]]); W.limb([0, 0.18, -0.25], [0, 0.72, -0.32], 0.2, 0.17, 10); for (const e of [-1, 1]) { W.limb([e * 0.11, 0.16, -0.2], [e * 0.2, 0.42, 0.22], 0.09, 0.07); W.limb([e * 0.2, 0.42, 0.22], [e * 0.22, 0.06, 0.55], 0.07, 0.05); W.limb([e * 0.22, 0.66, -0.28], [e * 0.3, 0.34, -0.02], 0.065, 0.05); } W.paint([Kind.Bone, [0.5, 0.44, 0.33]]); W.ball(0.03, 0.92, -0.26, 0.12, 10, 1.1); W.paint(P.metal); W.box(0.42, 0.14, 0.05, 0.16, 0.14, 0.1, 0.03); }
  /** How bright it is at a spot, for whatever is made afterwards. */
  rgbAt(p: THREE.Vector3): Rgb { const l = new Float32Array(4), d = new Float32Array(4); this.quick.point(this.quick.near(p.x, p.y, p.z, 1), p.x, p.y, p.z, 0, 1, 0, false, l, d, 0, 0); return [l[0]!, l[1]!, l[2]!]; }
  /** Only what can be seen from a room, by way of its doors. */
  show(room: number) { const F = this.plan, on = new Map<number, number>([[room, 0]]); for (const [r, k] of on) if (k < 4) for (const w of F.rooms[r]!.ways) { const W = F.ways[w]!; if (W.secret && !this.opened.has(W.id)) continue; const o = W.a === r ? W.b : W.a; if (!on.has(o)) on.set(o, k + 1); } for (const W of F.ways) if (on.has(W.b) && !on.has(W.a)) on.set(W.a, 5); this.rooms.forEach((m, i) => (m.visible = on.has(i))); for (const p of this.root.children) { const r = (p as THREE.Mesh & { room?: number }).room; void r; } this.seen = on; }
  seen = new Map<number, number>(); readonly opened = new Set<number>();
  dispose() { this.root.traverse((o) => { if ((o as THREE.Mesh).geometry) (o as THREE.Mesh).geometry.dispose(); }); this.mat.dispose(); this.fine = true; this.ready = false; this.patches = []; }
}
/** The way light comes from, in a thing's own axes instead of the room's. */
function turnBack(d: Float32Array, to: THREE.Matrix4, from = 0, end = d.length / 4) { for (let i = from; i < end; i++) { const o = i * 4, w = Math.hypot(d[o]!, d[o + 1]!, d[o + 2]!); if (w < 1e-5) continue; a.set(d[o]!, d[o + 1]!, d[o + 2]!).transformDirection(to).multiplyScalar(w); d[o] = a.x; d[o + 1] = a.y; d[o + 2] = a.z; } }

/** What one works in the last room of all, the front of it to +z: no two sorts of dungeon have the same. */
function station(W: Work, sort: Sort, n: number, P: Look['paint'], accent: Rgb) {
  const brass: Paint = [Kind.Metal, [0.55, 0.34, 0.1]], paper: Paint = [Kind.Worn, [0.68, 0.6, 0.45]], black: Paint = [Kind.Worn, [0.012, 0.011, 0.012]];
  if (sort === 'bank') { const c = ([[1, 0.16, 0.1], [0.2, 1, 0.35], [0.25, 0.5, 1]] as Rgb[])[n % 3]!; W.paint(P.metal); W.box(0, 0.85, -0.14, 0.52, 0.85, 0.16, 0.06); W.paint(P.trim); W.box(0, 0.1, -0.1, 0.6, 0.1, 0.26, 0.03); W.box(0, 1.72, -0.12, 0.58, 0.06, 0.22, 0.02); W.lit(c, 1.5); W.ring(0, 1.16, 0.03, 0.43, 0.022, 32, 6); W.paint(brass); W.at(0, 1.16, 0, () => W.turn(0, 0, 0, [[0.38, 0], [0.38, 0.07], [0.3, 0.1], [0.15, 0.1], [0.13, 0.2], [0, 0.2]], 28), 0, Math.PI / 2); W.paint(black); for (let i = 0; i < 20; i++) { const a = (i / 20) * 6.283, k = i % 5 ? 0.02 : 0.04; W.at(0, 1.16, 0.085, () => W.box(0, 0.34 - k, 0.005, 0.006, k, 0.006), 0, 0, a); } }
  else if (sort === 'mine') { W.paint(P.wood); W.box(0, 0.34, 0, 0.34, 0.34, 0.26, 0.03); W.paint(P.metal); for (const y of [0.1, 0.58]) W.box(0, y, 0, 0.355, 0.035, 0.275, 0.01); W.limb([0, 0.66, 0], [0, 1.16, 0], 0.03, 0.03, 8); W.paint([Kind.Hazard, [0.55, 0.34, 0.02]]); W.box(0, 1.17, 0, 0.3, 0.045, 0.045, 0.02); W.paint(black); for (const e of [-1, 1]) { W.limb([e * 0.2, 0.68, 0.1], [e * 0.42, 0.05, 0.3], 0.018, 0.018, 6); W.limb([e * 0.42, 0.03, 0.3], [e * 0.5, 0.03, 1.5], 0.018, 0.018, 6); } }
  else if (sort === 'hulk') { W.paint(P.metal); W.box(0, 1.05, -0.1, 0.5, 0.85, 0.16, 0.04); W.paint(black); W.box(0, 1.12, 0.065, 0.4, 0.62, 0.008); for (let i = 0; i < 3; i++) { const x = (i - 1) * 0.25; W.paint(brass); for (const y of [0.72, 1.5]) W.limb([x, y, 0.12], [x, y + 0.1, 0.12], 0.075, 0.075, 10); W.lit(i === 1 ? accent : [0.5, 0.75, 1], i === 1 ? 2.2 : 0.5); W.limb([x, 0.82, 0.12], [x, 1.5, 0.12], 0.05, 0.05, 10); } W.paint(P.trim); W.at(0.56, 1.05, 0.1, () => W.box(0.02, 0, 0.16, 0.02, 0.82, 0.26, 0.01)); }
  else if (sort === 'pumps') { W.paint(P.metal); for (const e of [-1, 1]) { W.box(e * 0.5, 0.75, -0.06, 0.07, 0.75, 0.1, 0.02); } W.box(0, 1.5, -0.06, 0.6, 0.07, 0.12, 0.02); W.paint(P.trim); W.box(0, 0.5, -0.06, 0.43, 0.5, 0.04, 0.01); W.paint(brass); W.limb([0, 0.9, 0.0], [0, 1.95, 0.0], 0.035, 0.035, 8); W.at(0, 1.72, 0, () => { W.limb([-0.45, -0.06, 0.1], [0.5, 0.14, 0.1], 0.03, 0.03, 8); }); W.paint([Kind.Grate, [0.34, 0.2, 0.1]]); W.box(0, 0.02, 0.5, 0.5, 0.02, 0.42, 0.01); }
  else if (sort === 'works') { W.paint(P.metal); W.box(0, 0.45, 0, 0.62, 0.45, 0.26, 0.03); W.paint(P.trim); W.box(0, 0.93, 0, 0.7, 0.035, 0.32, 0.01); W.paint(paper); for (let i = 0; i < 4; i++) W.at(-0.28 + i * 0.03, 0.975 + i * 0.012, 0.02, () => W.box(0, 0, 0, 0.15, 0.005, 0.2), i * 0.23); W.paint(black); W.limb([0.36, 0.97, 0.05], [0.36, 1.1, 0.05], 0.05, 0.03, 8); W.paint(P.wood); W.ball(0.36, 1.14, 0.05, 0.045, 10); W.paint(P.metal); W.limb([0, 0.96, -0.2], [0, 1.75, -0.2], 0.03, 0.03, 8); W.box(0, 1.78, -0.12, 0.34, 0.05, 0.12, 0.02); W.lit(accent, 1.6); W.box(0, 1.725, -0.12, 0.3, 0.008, 0.09); W.paint(paper); for (const e of [-1, 0, 1]) W.at(e * 0.22, 1.42, -0.17, () => W.box(0, 0, 0, 0.09, 0.14, 0.004), 0, 0.12, e * 0.07); }
  else if (sort === 'crypt') { W.paint(P.metal); W.turn(0, 0, 0.45, [[0.3, 0], [0.26, 0.07], [0.07, 0.13], [0.05, 0.7], [0.09, 0.78], [0.05, 0.86], [0.045, 1.32], [0.17, 1.42], [0.17, 1.46], [0, 1.46]], 14); W.paint([Kind.Worn, [0.72, 0.66, 0.5]]); W.turn(0, 1.44, 0.45, [[0.06, 0], [0.055, 0.1], [0, 0.11]], 10); }
  else if (sort === 'gaol') { W.paint(P.metal); W.box(0, 0.95, -0.08, 0.46, 0.95, 0.14, 0.03); W.paint(P.trim); for (const y of [0.4, 1.5]) for (const e of [-1, 1]) W.ball(e * 0.36, y, 0.07, 0.045, 8); W.paint(brass); W.at(0, 1.1, 0.05, () => W.turn(0, 0, 0, [[0.27, 0], [0.27, 0.05], [0.22, 0.08], [0, 0.08]], 24), 0, Math.PI / 2); W.paint(black); W.ball(0, 1.16, 0.12, 0.055, 10); W.box(0, 1.05, 0.13, 0.026, 0.09, 0.012); W.paint([Kind.Metal, [0.42, 0.43, 0.45]]); W.limb([-0.75, 0.72, 0.09], [0.55, 0.72, 0.09], 0.05, 0.05, 10); W.limb([0.3, 0.72, 0.09], [0.3, 0.72, 0.26], 0.03, 0.03, 8); W.lit(accent, 1.8); W.box(0, 1.72, 0.065, 0.14, 0.035, 0.01); }
  else { const cover: Rgb = ([[0.26, 0.04, 0.03], [0.03, 0.12, 0.07], [0.04, 0.06, 0.2]] as Rgb[])[n % 3]!; W.paint(P.wood); W.turn(0, 0, 0, [[0.36, 0], [0.32, 0.1], [0.12, 0.18], [0.1, 0.85], [0.3, 0.98], [0, 0.98]], 14); W.at(0, 1.14, 0, () => { W.paint(P.wood); W.box(0, -0.04, 0, 0.48, 0.03, 0.34, 0.01); W.paint([Kind.Cloth, cover]); W.box(0, 0.005, 0, 0.42, 0.014, 0.29, 0.005); W.paint(paper); for (const e of [-1, 1]) W.at(e * 0.2, 0.05, 0, () => W.box(0, 0, 0, 0.195, 0.028, 0.26, 0.008), 0, 0, e * 0.1); W.paint(black); for (const e of [-1, 1]) for (let i = 0; i < 6; i++) W.at(e * 0.2, 0.083, -0.18 + i * 0.07, () => W.box(0, 0, 0, 0.14 - ((i * 5) % 3) * 0.02, 0.002, 0.008), 0, 0, e * 0.1); W.lit(accent, 1.3); W.box(0, 0.06, 0.31, 0.015, 0.004, 0.1); }, 0, 0.5); }
}

/** How many there are of it along the way, and how far along each is. */
export const trapParts = (t: Trap) => (t.k === 'beams' ? 2 : t.k === 'jets' ? Math.max(2, Math.round(t.len / 2.1)) : Math.max(2, Math.round(t.len / 1.9)));
export const trapAt = (t: Trap, j: number) => { const n = trapParts(t); return -t.len / 2 + ((j + 0.5) / n) * t.len; };

export interface Spark { x: number; y: number; z: number; r: number; c: Rgb }
/** Puts the nearest lamps where people can be lit by them, and the sparks where the walls can. */
class Lights extends THREE.Object3D {
  sparks: Spark[] = []; private near: (Lamp & { rgb: Rgb })[] = []; private t = 0;
  constructor(private world: World, private kit: FloorKit) { super(); }
  sort(feet: THREE.Vector3, room: number) { if (this.t-- > 0) return; this.t = 12; const S = this.kit.seen; this.near = this.kit.lamps.filter((l) => S.has(l.room)).map((l) => ({ l, d: Math.hypot(l.x - feet.x, (l.y - feet.y) * 1.2, l.z - feet.z) / Math.sqrt(l.p) + (l.room === room ? 0 : 3) })).sort((p, q) => p.d - q.d).slice(0, LAMPS).map((q) => q.l); }
  override updateMatrixWorld(force?: boolean) {
    super.updateMatrixWorld(force); const view = this.world.camera.matrixWorldInverse, dim = this.kit.u.uRoom.value; let n = 0;
    const put = (L: LitUniforms, x: number, y: number, z: number, r: number, c: readonly number[], k: number) => { if (n >= LAMPS) return; a.set(x, y, z).applyMatrix4(this.matrixWorld).applyMatrix4(view); L.uLamp.value[n]!.set(a.x, a.y, a.z, r); L.uLampC.value[n]!.set(c[0]! * k, c[1]! * k, c[2]! * k); n++; };
    const S = this.world.self, O = this.kit.own; for (const s of this.sparks) if (n < LAMPS - 4) put(S, s.x, s.y, s.z, s.r, s.c, 1); for (const l of this.near) put(S, l.x, l.y, l.z, l.r, l.rgb, l.p * 0.8 * dim[l.room]!); S.uLampN.value = n; n = 0; for (const s of this.sparks) put(O, s.x, s.y, s.z, s.r, s.c, 1); O.uLampN.value = n;
  }
}

/** A floor one can be on. */
export class DelveDeck extends RoomDeck {
  readonly door: { pos: THREE.Vector3; face: THREE.Vector3 }; readonly rays: Rays; readonly lights: Lights; /** Which room the feet are in. */ room = 0; readonly F: Floor; private dust = 0; /** For whoever fights in here: ways about, and things to get behind. */ readonly nodes: { pos: THREE.Vector3; to: number[] }[]; readonly cover: { pos: THREE.Vector3; away: THREE.Vector3; low: boolean }[]; readonly spawns: never[] = [];
  constructor(world: World, readonly kit: FloorKit, id: string, name: string, at: { x: number; y: number; z: number; r: number }) {
    super(world, { id, name, seed: kit.plan.delve.seed + kit.plan.n }, 90); this.F = kit.plan; this.nodes = kit.plan.nodes.map((q) => ({ pos: V(...q.pos), to: [...q.to] })); this.cover = kit.plan.cover.map((q) => ({ pos: V(q.x, q.y, q.z), away: V(q.ax, 0, q.az), low: q.low })); this.door = { pos: V(at.x, at.y, at.z), face: V(Math.sin(at.r), 0, Math.cos(at.r)) }; const d = kit.look.dark; this.glow.setRGB(d[0] * 1.5, d[1] * 1.5, d[2] * 1.5);
    this.rays = new Rays(world); this.rays.floor = (x, y, z) => this.F.stone.floor(x, y, z); this.lights = new Lights(world, kit); this.group.add(kit.root, this.lights); this.fx.add(this.rays.mesh); kit.show(0);
  }
  get ready() { return true; }
  floor(x: number, y: number, z: number) { const f = this.F.stone.floor(x, y, z); return f > -1e6 ? f : null; }
  ceiling(x: number, y: number, z: number) { return this.F.stone.ceiling(x, y, z); }
  collide(p: THREE.Vector3, r: number) { this.F.stone.collide(p, r); }
  ray(from: THREE.Vector3, dir: THREE.Vector3, max: number): RoomHit | null { return this.F.stone.ray(from, dir, max); }
  /** Which room or, in a way between two, the nearer. */
  roomAt(p: THREE.Vector3): Rm { let best = this.F.rooms[0]!, bd = 1e9; for (const r of this.F.rooms) { const d = Math.max(Math.abs(p.x - r.x) - r.hx, Math.abs(p.z - r.z) - r.hz); if (d < bd) { bd = d; best = r; } } return best; }
  /** What hangs in the air. */
  air(time: number, feet: THREE.Vector3, dt: number) {
    const r = this.rays, K = this.kit, L = K.look, dim = K.u.uRoom.value, room = this.roomAt(feet).id; if (room !== this.room || !K.seen.size) { this.room = room; K.show(room); } this.lights.sort(feet, room); K.u.uTime.value = time % 600;
    const live = this.F.delve.sort === 'crypt' || this.F.delve.sort === 'hold' || this.F.delve.sort === 'mine'; let i = 0; for (const l of K.lamps) { i++; const k = dim[l.room]!; if (l.bare || k < 0.03 || (K.seen.get(l.room) ?? 9) > 2) continue; const f = live ? 0.85 + 0.15 * Math.sin(time * 8 + i * 3) * Math.sin(time * 5.1 + i) : 1; r.glow(l.x, l.y, l.z, 0.62 + 0.25 * Math.sqrt(l.p / 6), l.rgb, 0.3 * k * f); }
    this.dust += dt * 7; while (this.dust > 1) { this.dust--; const s = 9; r.mote(feet.x + (Math.random() - 0.5) * s * 2, feet.y + Math.random() * 3.6, feet.z + (Math.random() - 0.5) * s * 2, (Math.random() - 0.5) * 0.12, live ? 0.06 : -0.03, (Math.random() - 0.5) * 0.12, 5 + Math.random() * 4, 0.012 + Math.random() * 0.016, L.mote, 0.5); }
  }
  override dispose() { this.world.self.uLampN.value = 0; this.group.remove(this.kit.root); this.rays.dispose(); super.dispose(); }
}
export { clamp, facing };

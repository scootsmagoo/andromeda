import * as THREE from 'three';
import { clamp, damp } from '../../core/math';
import { Rng } from '../../core/rng';
import { spend } from '../../core/spare';
import type { World } from '../world';
import { FIGURES, type FigureId } from './swarm-figures';
import { BONES, calmMood, pose, rigs, snake, type Mood, type Rig } from './swarm-rig';
import { Flock, MANY } from './swarm-flock';
import { bond, fill, queue, type Stand } from './swarm-sculpt';
import FigureWorker from './swarm.worker?worker&inline';

type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), a = V(), b = V(), c0 = V(), m4 = new THREE.Matrix4(), one = V(1, 1, 1);
/** What it can be: a figure, the player's own ship, or a line drawn through the air. */
export type ShapeId = FigureId | 'ship' | 'line';
export interface Shown {
  /** Metres to a unit. */ unit: number; /** How many of them take part, 0 to 1. */ share?: number; /** Seconds to pour into it. */ secs?: number; /** How closely they keep to it. */ stiff?: number; /** Fastest they go, metres a second. */ top?: number; loose?: number; /** Bigger than usual by so much, and lit more evenly. */ fat?: number; soft?: number;
}

/** The flock with ideas in its head: figures are got ready out of sight, and it is told which of them to be, where, and how that is getting on. */
export class Murmur {
  readonly flock: Flock; private worker: Worker | null = null; private stands = new Map<ShapeId, [THREE.DataTexture, THREE.DataTexture]>(); private asked = new Set<ShapeId>(); private wants: FigureId[] = []; /** The ship is being looked at, a little at a time; and what came of it. */ private sitting: Generator<void, Stand | null> | null = null; private raw: Stand | null = null; private busy = false; private gone = false; private rigs = rigs();
  /** What it is just now, if anything; 0 to 1, how far it has got with it. */ shape: ShapeId | null = null; form = 0; private secs = 3.2; private letting = 0; private how: Shown = { unit: 1000 };
  /** Where the figure stands (system space), which way it is turned, and what it is up to. */ readonly at = V(); readonly quat = new THREE.Quaternion(); mood: Mood = calmMood(); private was = V(); private wasIt = false;
  /** Bones of a line: places along it, system space. */ readonly line: V3[] = Array.from({ length: BONES }, () => V()); /** Where whoever leads the dragon has been. */ trail: ((back: number, out: V3) => V3) | null = null; private up = V(0, 1, 0);
  /** Middle of the cloud it is when it is nothing in particular, and how big that is. */ readonly mid = V(); readonly body = V(11000, 11000, 11000); private wasMid = V(); /** Above 1 they show from further away. */ plump = 1;
  constructor(readonly world: World, home: V3, readonly seed: number, private own: () => THREE.Object3D) {
    this.flock = new Flock(world, MANY[world.tier], 15 * (world.tier === 'least' ? 2.4 : world.tier === 'low' ? 1.7 : 1), 850); this.flock.at.copy(home); this.mid.copy(home); this.wasMid.copy(home);
    try { this.worker = new FigureWorker(); this.worker.onmessage = (e: MessageEvent<{ id: ShapeId } & Stand>) => { this.busy = false; if (!this.gone) this.keep(e.data.id, e.data); this.pump(); }; this.worker.onerror = () => { this.worker = null; this.busy = false; this.wants.length = 0; for (const id of this.asked) if (!this.stands.has(id) && id !== 'line') { if (id === 'ship') { this.sitting ??= portrait(this.own(), this.flock.many); this.raw = null; } else this.wants.push(id); } this.pump(); }; } catch { this.worker = null; }
  }
  private keep(id: ShapeId, s: Stand) { this.stands.set(id, this.flock.cast(s)); }
  /** Has them worked out in this order. */
  study(ids: readonly ShapeId[]) { for (const id of ids) { if (this.asked.has(id)) continue; this.asked.add(id); if (id === 'ship') this.sitting = portrait(this.own(), this.flock.many); else if (id === 'line') this.keep(id, rope(this.flock.many)); else this.wants.push(id); } this.pump(); }
  /** Sits for its picture, and then it is the worker's turn. */
  private sit() {
    let s: Stand | null = null; if (!this.sitting || !spend(3, () => { const r = this.sitting!.next(); if (r.done) s = r.value; return !!r.done; })) return; this.sitting = null;
    if (!s) this.asked.delete('ship'); else if (this.worker) { this.raw = s; this.pump(); } else this.keep('ship', queue(s));
  }
  private pump() { if (this.busy) return; if (this.raw && this.worker) { const raw = this.raw; this.raw = null; this.busy = true; this.worker.postMessage({ id: 'ship', raw }, [raw.A.buffer, raw.B.buffer]); return; } if (!this.wants.length) return; const id = this.wants.shift()!; if (this.worker) { this.busy = true; this.worker.postMessage({ id, many: this.flock.many, seed: this.seed }); } else { this.keep(id, fill(FIGURES[id].mould(), this.flock.many, this.seed)); setTimeout(() => { if (!this.gone) this.pump(); }, 200); } }
  knows(id: ShapeId) { return this.stands.has(id); }
  /** Be this. False if it has not been worked out yet: ask again. */
  be(id: ShapeId, how: Shown): boolean { if (!this.stands.has(id)) { this.study([id]); return false; } const again = this.shape !== id; this.shape = id; this.how = how; this.secs = how.secs ?? 2.8; this.letting = 0; if (again) { this.form = 0; const [A, B] = this.stands.get(id)!; this.flock.u.uA.value = A; this.flock.u.uB.value = B; this.wasIt = false; } return true; }
  /** Be nothing in particular, over so many seconds. */
  rest(secs = 1.6) { if (this.shape) this.letting = 1 / secs; }
  /** A place on the figure, in its own units, bone and all. */
  place(p: readonly [number, number, number], out: V3, bone?: string): V3 { out.set(p[0], p[1], p[2]); const r = this.rig(); if (r && bone) out.applyMatrix4(r.get(bone).m); return out.multiplyScalar(this.how.unit).applyQuaternion(this.quat).add(this.at); }
  /** The other way about. */
  inside(p: V3, out: V3): V3 { return out.copy(p).sub(this.at).applyQuaternion(qi.copy(this.quat).invert()).divideScalar(this.how.unit); }
  private rig(): Rig | null { return this.shape && this.shape !== 'ship' && this.shape !== 'line' ? this.rigs.get(this.shape)! : null; }
  get unit() { return this.how.unit; }
  update(dt: number, time: number, sun: V3) {
    const u = this.flock.u, F = this.flock; if (this.sitting) this.sit(); if (this.letting) { this.form -= dt * this.letting; if (this.form <= 0) { this.form = 0; this.shape = null; this.letting = 0; } } else if (this.shape) this.form = Math.min(1, this.form + dt / this.secs);
    u.uForm.value = this.shape ? this.form * 1.05 : 0; const r = this.rig(), s = this.shape; let out: THREE.Matrix4[] | null = null;
    if (s === 'dragon' && this.trail) { this.quat.identity(); out = snake(r!, (d, o) => this.trail!(d * this.how.unit, o).sub(this.at).divideScalar(this.how.unit), this.mood, time, this.up); } else if (r) out = pose(s as FigureId, r, this.mood, time);
    else if (s === 'line') { this.quat.identity(); this.line.forEach((p, i) => { u.uBone.value[i]!.makeTranslation(a.copy(p).sub(this.at).divideScalar(this.how.unit)); }); } else if (s === 'ship') u.uBone.value[0]!.identity();
    if (out) out.forEach((m, i) => u.uBone.value[i]!.copy(m));
    u.uRoot.value.compose(a.copy(this.at).sub(F.at), this.quat, b.copy(one).multiplyScalar(this.how.unit)); u.uUnit.value = this.how.unit; u.uShare.value = this.how.share ?? 0.9; u.uStiff.value = this.how.stiff ?? 3.2; u.uTop.value = this.how.top ?? 6500; u.uLoose.value = this.how.loose ?? 0.045; u.uFat.value = s ? this.how.fat ?? 1 : this.plump; u.uGlow.value = (this.plump - 1) * 0.9; u.uSoft.value = this.how.soft ?? 0.06;
    if (dt > 1e-4) { F.lay(dt, !this.wasIt || this.was.distanceTo(this.at) > 9000 * dt + 60); this.was.copy(this.at); this.wasIt = !!s; c0.copy(this.mid).sub(this.wasMid).divideScalar(dt).clampLength(0, 3000); u.uDrift.value.lerp(c0, damp(6, dt)); this.wasMid.copy(this.mid); }
    u.uMid.value.copy(this.mid).sub(F.at); u.uBody.value.copy(this.body); F.step(dt, time, sun);
  }
  /** The ship among them: what makes them part, and what they go along with. */
  heed(ship: V3, vel: V3, along: number, court: number) { const u = this.flock.u; u.uShip.value.copy(ship).sub(this.flock.at); u.uShipV.value.copy(vel); u.uAlong.value = along; u.uCourt.value = court; }
  dispose() { this.gone = true; this.worker?.terminate(); this.worker = null; this.flock.dispose(); this.stands.clear(); }
}
const qi = new THREE.Quaternion();

/** A line through the air, as thick as a finger, along all the bones there are. */
export function rope(many: number): Stand { const r = new Rng(5), A = new Float32Array(many * 4), B = new Float32Array(many * 4); for (let i = 0; i < many; i++) { const t = (i / many) * (BONES - 1), j = Math.min(BONES - 2, Math.floor(t)), an = r.range(0, 6.2832), fat = 0.24 * (0.45 + 0.55 * Math.sin((i / many) * 3.1416)) * (r.chance(0.12) ? 1.8 : 1); const k = i * 4, x = Math.cos(an), y = Math.sin(an); A[k] = x * fat; A[k + 1] = y * fat; A[k + 2] = Math.sin(an * 2 + 1) * fat * 0.7; A[k + 3] = bond(j, j + 1, 1 - (t - j)); B[k] = x; B[k + 1] = y; B[k + 3] = r.chance(0.12) ? 1 : 0; } return { A, B }; }

/** The player's own ship, whatever that is today: points on the skin of what is drawn. Ten units long, nose to +Z. */
function* portrait(ship: THREE.Object3D, many: number): Generator<void, Stand | null> {
  ship.updateWorldMatrix(true, true); const inv = m4.copy(ship.matrixWorld).invert(), tris: { m: THREE.Mesh; mat: THREE.Matrix4; n: number }[] = [], sum: number[] = []; let all = 0; const p = [V(), V(), V()], g = V();
  ship.traverse((o) => { const m = o as THREE.Mesh; if (!m.isMesh || (m as unknown as THREE.InstancedMesh).isInstancedMesh || !m.visible || (m.geometry as THREE.InstancedBufferGeometry).isInstancedBufferGeometry) return; const mt = m.material as THREE.Material; if (Array.isArray(mt) || mt.transparent || !m.geometry.getAttribute('position')) return; const n = Math.floor((m.geometry.index?.count ?? m.geometry.getAttribute('position').count) / 3); if (n < 40) return; tris.push({ m, mat: new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld), n }); });
  const total = tris.reduce((s, t) => s + t.n, 0); if (!total) return null; const jump = Math.max(1, Math.floor(total / 60_000)), who: [number, number][] = [];
  const get = (t: (typeof tris)[number], k: number) => { const P = t.m.geometry.getAttribute('position'), I = t.m.geometry.index; for (let j = 0; j < 3; j++) p[j]!.fromBufferAttribute(P, I ? I.getX(k * 3 + j) : k * 3 + j).applyMatrix4(t.mat); return g.copy(p[1]!).sub(p[0]!).cross(b.copy(p[2]!).sub(p[0]!)); };
  const lo = V(1e9, 1e9, 1e9), hi = V(-1e9, -1e9, -1e9); let n0 = 0; for (const [i, t] of tris.entries()) for (let k = 0; k < t.n; k += jump) { if (++n0 % 800 === 0) yield; const w = get(t, k).length(); if (!(w > 1e-7) || w > 1e5) continue; for (const q of p) { lo.min(q); hi.max(q); } sum.push(all += w ** 0.8); who.push([i, k]); } if (!who.length) return null;
  const r = new Rng(11), A = new Float32Array(many * 4), B = new Float32Array(many * 4), k = 10 / Math.max(1, hi.x - lo.x, hi.y - lo.y, hi.z - lo.z), mid = lo.clone().add(hi).multiplyScalar(0.5);
  for (let i = 0; i < many; i++) { if (i % 800 === 799) yield; const w = r.next() * all; let l = 0, h = sum.length - 1; while (l < h) { const m = (l + h) >> 1; if (sum[m]! < w) l = m + 1; else h = m; } const [ti, tk] = who[l]!, n = get(tris[ti]!, tk).normalize(); let s = r.next(), t = r.next(); if (s + t > 1) { s = 1 - s; t = 1 - t; } a.copy(p[0]!).addScaledVector(b.copy(p[1]!).sub(p[0]!), s).addScaledVector(b.copy(p[2]!).sub(p[0]!), t).sub(mid).multiplyScalar(k); A.set([-a.x, a.y, -a.z, bond(0, 0, 1)], i * 4); B.set([-n.x, n.y, -n.z, 0], i * 4); }
  void clamp; return { A, B };
}

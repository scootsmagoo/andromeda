import * as THREE from 'three';
import { Rng, hash32 } from '../../../core/rng';
import type { PlanetBody } from '../../../render/planet';
import { lampLight } from '../../../render/openkit';
import { openMaterial } from '../../../render/openkit';
import { K, Kit, hullUniforms, livery } from '../../../render/stationkit';
import { Seat } from '../../../render/seat';
import { LEAVES, PETALS, crooked, curl, creeper, meadow } from '../../../render/capital/pleasure-green';
import { metropole } from '../../../universe/capital';
import { crept } from '../../../universe/capital/pleasure/book';
import type { Ctx, Layer } from '../../field';
import type { PlotStead } from '../kit';
import { gardenOf } from './base';

interface Spot { at: THREE.Vector3; up: THREE.Vector3; turn: number; size: number; d: number; k: number; face?: THREE.Vector3; g: number }
/** The same trees from a good way off. */
function far(k: Kit, r: Rng) { k.mat([0.16, 0.1, 0.06], K.leaf).rod([0, -0.2, 0], [0.5, 2.6, 0.2], 0.3, 4, 0.22); k.rod([0.5, 2.6, 0.2], [-0.4, 5, -0.3], 0.22, 4, 0.1); k.rod([0.5, 2.6, 0.2], [2.2, 3.9, 0.9], 0.15, 3, 0.06); for (const [x, y, z, w] of [[-0.5, 5.3, -0.3, 1.5], [2.4, 4.2, 0.9, 1.2], [-1.9, 4.1, 0.8, 1.1], [0.6, 4.6, -1.8, 1.2]] as const) { const c = r.pick(LEAVES as never) as [number, number, number]; k.mat([c[0] * 1.3, c[1] * 1.3, c[2] * 1.2], K.leaf).ball(x, y, z, w, 6, w * 0.6); k.mat(r.pick(PETALS as never) as never, K.leaf).ball(x + 0.5, y + w * 0.6, z, 0.34, 4); } }
const M = new THREE.Matrix4(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3();
/** All over the ward, once it has been let out: trees on the corners, grass where there was paving, and creepers up the ministries. It goes outwards from the hedge, and one can stand and watch it come. */
export class Crooked implements Layer {
  private group: THREE.Group | null = null; private spots: Spot[] = []; private kinds: THREE.InstancedMesh[] = []; private work: (() => void)[] = []; private bin: { dispose(): void }[] = []; private was = -1; private stale = 0; private near = V(); private from = V(0, -1e5, 0); private eye = V(); private seat: Seat | null = null; private dead = false; private settled = false; private sounded = 0;
  constructor(private body: PlanetBody, private c: Ctx) {}
  /** How much ground is done, metres. */ get reach() { const g = gardenOf(this.c); return g.bed === 3 ? crept(this.c.deals.p.clock - g.grew) : 0; }
  private plan(s: PlotStead) {
    const body = this.body, c = this.c, L = c.city!.layout, map = metropole(L)!, seat = (this.seat = new Seat(body, s.dir, s.h, s.turn)), G = (this.group = new THREE.Group()); G.position.copy(seat.origin); body.group.add(G); const r = new Rng(hash32(s.seed, 0xc00)), lean = c.world.thrifty, put = (x: number, z: number, k: number, size: number, h: number, face?: [number, number]) => { const p = seat.global(x, 0, z, V()), up = p.clone().normalize(); p.setLength(body.def.radius + h); this.spots.push({ at: p.sub(seat.origin), up, turn: r.range(0, 6.28), size, d: Math.hypot(x + 58, z + 58), k, face: face ? seat.dirGlobal(V(face[0], 0, face[1]), V()).normalize() : undefined, g: 0 }); };
    for (let i = -4; i <= 3; i++) for (let j = -4; j <= 3; j++) this.work.push(() => {
      const b = L.block(map.face, s.plot.cx + i, s.plot.cy - j); if (!b || b.kind === 'port' || b.kind === 'quarter') return; const bx = i * 190, bz = j * 190, h = b.ground, own = b.plot?.def.id, busy = (x: number, z: number, e: number) => b.vols.some((v) => v.t > 0.9 && v.b < 6 && Math.abs(x - v.x) < v.hx + e && Math.abs(z - v.z) < v.hz + e);
      // Corners and kerbs.
      for (let q = 0; q < (lean ? 4 : 12); q++) { const a = (q / (lean ? 4 : 12)) * 4, side = Math.floor(a), f = (a - side) * 1.6 - 0.8 + r.range(-0.1, 0.1), e = 81.5, [x, z] = side === 0 ? [f * 80, e] : side === 1 ? [e, f * 80] : side === 2 ? [f * 80, -e] : [-e, f * 80]; if (!busy(x!, z!, 1.4)) put(bx + x!, bz - z!, r.int(0, 2), r.range(1, 2), h + 0.1); }
      if (own === 'arena' || own === 'fair') return; const open = b.kind === 'park' || b.kind === 'plaza' || !!own; if (open) for (let q = 0; q < (own ? 16 : lean ? 12 : 40); q++) { const x = r.range(-74, 74), z = r.range(-74, 74); if (busy(x, z, 5) || (own && b.vols.some((v) => v.skin === 16 && Math.abs(x - v.x) < v.hx + 7 && Math.abs(z - v.z) < v.hz + 7))) continue; put(bx + x, bz - z, 5, r.range(0.9, 1.9), h + (own ? 0.34 : 0.12)); put(bx + x + r.range(-3, 3), bz - z + r.range(-3, 3), r.chance(0.6) ? r.int(0, 2) : 3, r.range(1.1, 2.5), h + 0.1); }
      if (own) return; for (const v of b.vols) { if (v.b > 0.6 || v.t < 7 || v.hx < 4 || v.hz < 4 || v.n !== 4) continue; for (const [fx, fz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) { if (!r.chance(lean ? 0.3 : 0.55)) continue; const e = r.range(-0.7, 0.7); put(bx + v.x + (fx ? fx * (v.hx + 0.06) : e * v.hx), bz - (v.z + (fz ? fz * (v.hz + 0.06) : e * v.hz)), 4, Math.min(1.7, (v.t - 1) / 13) * r.range(0.7, 1), h, [fx, -fz]); } }
    });
    const lit = hullUniforms(c.world.tex.detail, livery(null), null), mat = openMaterial(body.lit, lit, { value: new THREE.Vector4(0.1, 0.2, 0.05, 0.02) }); this.bin.push(mat);
    this.work.push(() => { const draw: ((k: Kit, q: Rng) => void)[] = [(k, q) => crooked(k, q, 6.5), (k, q) => crooked(k, q, 5), (k, q) => crooked(k, q, 8), (k, q) => { for (let i = 0; i < 4; i++) k.at(q.range(-1, 1), 0, q.range(-1, 1), () => curl(k, q, q.range(1.6, 3.4))); }, (k, q) => creeper(k, q, 13, 7), (k, q) => meadow(k, q, 9), far]; draw.forEach((f, n) => this.work.push(() => { const k = new Kit(); f(k, new Rng(41 + n * 7)); lampLight(k, [], 0.09); const g = k.build(), m = new THREE.InstancedMesh(g, mat, Math.max(1, this.spots.filter((q) => (n === 6 ? q.k < 3 : q.k === n)).length)); m.count = 0; m.frustumCulled = false; m.castShadow = n !== 5 && !lean; m.receiveShadow = true; G.add(m); this.kinds[n] = m; this.bin.push(g, m); })); });
  }
  update(dt: number, c: Ctx) {
    if (this.dead || !c.city?.layout || gardenOf(c).bed !== 3) return; if (!this.group) { if ((this.stale -= dt) > 0) return; this.stale = 1; const s = c.steads().find((q) => (q as PlotStead).plot?.def.id === 'glasshouse') as PlotStead | undefined; if (!s || s.dir.clone().multiplyScalar(this.body.def.radius).distanceTo(c.near) > 2600) return; this.plan(s); return; }
    if (this.work.length) { this.work.shift()!(); return; } const far = this.seat!.local(c.near, this.near).setY(0).length(); this.group.visible = far < 2600 && !c.room; if (!this.group.visible) return; const R = this.reach; if ((this.stale -= dt) > 0 || (this.settled && this.from.distanceToSquared(this.near) < 144)) return; this.stale = this.settled ? 0.25 : 0.05; this.from.copy(this.near); if (this.was < 0 && R > 1000) this.was = 1e9; const n = [0, 0, 0, 0, 0, 0, 0]; let busy = false; const I = this.eye.copy(c.near).sub(this.seat!.origin);
    for (const q of this.spots) { const e = Math.max(0, Math.min(1, (R - q.d) / 42)); if (e <= 0) { busy = true; continue; } if (e < 1) busy = true; const g = q.size * (e < 1 ? 1 - Math.pow(1 - e, 3) + 0.14 * Math.sin(e * Math.PI) : 1), d = q.at.distanceToSquared(I); if (d > (q.k === 3 ? 48400 : q.k > 3 ? 490000 : 1.4e6)) continue; const kind = q.k < 3 && d > (c.world.thrifty ? 1600 : 3000) ? 6 : q.k, m = this.kinds[kind]!; if (!m) continue; Y.copy(q.up); if (q.face) { Z.copy(q.face).addScaledVector(Y, -q.face.dot(Y)).normalize(); X.crossVectors(Y, Z); } else { X.set(1, 0.2, 0.1).cross(Y).normalize().applyAxisAngle(Y, q.turn); Z.crossVectors(X, Y); } const flat = q.k === 5 ? Math.min(1, g) : g; M.makeBasis(X.multiplyScalar(g), Y.multiplyScalar(flat), Z.multiplyScalar(g)).setPosition(q.at); m.setMatrixAt(n[kind]!++, M); }
    this.kinds.forEach((m, i) => { m.count = n[i]!; m.instanceMatrix.needsUpdate = true; }); if (!busy) this.settled = true; else if (Math.abs(R - Math.hypot(this.near.x + 58, this.near.z + 58)) < 40 && c.time > this.sounded) { this.sounded = c.time + 0.5; c.audio.groan(0.1); c.audio.rap('wood', 0.25, 0.3); }
  }
  dispose() { this.dead = true; for (const b of this.bin) b.dispose(); this.group?.removeFromParent(); }
}
function V(x = 0, y = 0, z = 0) { return new THREE.Vector3(x, y, z); }

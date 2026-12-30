import * as THREE from 'three';
import { spend } from '../../core/spare';
import { hash32 } from '../../core/rng';
import type { Vec3 } from '../../core/math';
import { walkWidth, type Block, type CityLayout } from '../../universe/citylayout';
import { streetPlan } from '../../universe/streetplan';
import type { CoverSpot, GroundArena } from '../firefight';

type V3 = THREE.Vector3;
const q: Vec3 = [0, 0, 0], d = new THREE.Vector3();
/** A spot in a block, planet axes, standing on the ground. */
export function inBlock(L: CityLayout, o: Block, x: number, z: number, out: V3): V3 { L.at(o, x, z, q); return out.set(q[0], q[1], q[2]).multiplyScalar(L.R + L.terrain.height(q[0], q[1], q[2])); }

/** How many blocks round the player are known, and how many of those have been looked over for things to get behind. */
const REACH = 3, NEAR = 1, MOST = 150;
/**
 * Pavements as somebody on duty knows them: corners and the middle of each side, joined up and over the roads; and what there is to get behind.
 * Made again as the player goes about, in the axes of whichever fight it is for.
 */
export class Beats {
  /** Planet axes, one for each of the arena's nodes. */
  readonly out: V3[] = [];
  private at = new THREE.Vector3(1e12, 0, 0);
  private todo: Block[] = [];
  constructor(private L: CityLayout) {}
  get ready() { return this.out.length > 0; }

  /** `me` in planet axes. `fresh` if the arena's axes have moved. */
  update(me: V3, A: GroundArena, fresh: boolean) {
    if (fresh || me.distanceToSquared(this.at) > 70 * 70) this.lay(me, A);
    if (this.todo.length) spend(1.2, () => { const o = this.todo.shift(); if (o) this.shelter(o, A); return !this.todo.length; });
  }
  private lay(me: V3, A: GroundArena) {
    const L = this.L, N = A.nodes; this.at.copy(me); d.copy(me).normalize();
    const c = L.toCell(d.x, d.y, d.z), first = new Map<number, number>(), blocks: { o: Block; x: number; y: number }[] = [];
    N.length = this.out.length = A.cover.length = this.todo.length = 0;
    for (let x = c.cx - REACH; x <= c.cx + REACH; x++) for (let y = c.cy - REACH; y <= c.cy + REACH; y++) {
      if (x < 0 || y < 0 || x >= L.N || y >= L.N) continue;
      const o = L.fetch(c.face, x, y); if (!o) continue;
      const w = [walkWidth(x), walkWidth(x + 1), walkWidth(y), walkWidth(y + 1)] as const, x0 = o.lot[0] - w[0] * 0.5, x1 = o.lot[1] + w[1] * 0.5, z0 = o.lot[2] - w[2] * 0.5, z1 = o.lot[3] + w[3] * 0.5, xm = (x0 + x1) / 2, zm = (z0 + z1) / 2, n = N.length;
      first.set(x * 8192 + y, n); blocks.push({ o, x, y });
      // Corners by number, one bit each way; then the middles, on the side they are.
      for (const [u, v] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1], [x0, zm], [x1, zm], [xm, z0], [xm, z1]] as const) { const p = inBlock(L, o, u, v, new THREE.Vector3()); this.out.push(p); N.push({ pos: A.inTo(p, new THREE.Vector3()), to: [] }); }
      const join = (a: number, b: number) => { N[n + a]!.to.push(n + b); N[n + b]!.to.push(n + a); };
      join(0, 4); join(4, 2); join(1, 5); join(5, 3); join(0, 6); join(6, 1); join(2, 7); join(7, 3);
      if (Math.max(Math.abs(x - c.cx), Math.abs(y - c.cy)) <= NEAR) this.todo.push(o);
    }
    const over = (a: number, b: number) => { N[a]!.to.push(b); N[b]!.to.push(a); };
    for (const { x, y } of blocks) {
      const a = first.get(x * 8192 + y)!, e = first.get((x + 1) * 8192 + y), s = first.get(x * 8192 + y + 1);
      if (e !== undefined) { over(a + 1, e); over(a + 3, e + 2); over(a + 5, e + 4); }
      if (s !== undefined) { over(a + 2, s); over(a + 3, s + 1); over(a + 7, s + 6); }
    }
    this.todo.sort((a, b) => Math.abs(a.cx - c.cx) + Math.abs(a.cy - c.cy) - Math.abs(b.cx - c.cx) - Math.abs(b.cy - c.cy));
  }
  /** Kiosks, planters and corners of houses. */
  private shelter(o: Block, A: GroundArena) {
    const L = this.L, add = (x: number, z: number, ax: number, az: number, low: boolean) => {
      if (A.cover.length >= MOST) return;
      const p = inBlock(L, o, x, z, new THREE.Vector3()), t = inBlock(L, o, x + ax, z + az, d), pos = A.inTo(p, new THREE.Vector3()), away = A.inTo(t, new THREE.Vector3()).sub(pos).setY(0).normalize();
      A.cover.push({ pos, away, low } satisfies CoverSpot);
    };
    for (const f of streetPlan(o, L.look(o), L.style)) {
      if (!f.solid || f.t < 0.8 || Math.max(f.hx, f.hz) < 0.5) continue;
      const c = Math.abs(Math.cos(f.a)), s = Math.abs(Math.sin(f.a)), hx = c * f.hx + s * f.hz, hz = s * f.hx + c * f.hz, low = f.t < 1.7;
      for (const [u, v] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) if (hash32(f.s, u, v) & 1) add(f.x + u * (hx + 0.5), f.z + v * (hz + 0.5), -u, -v, low);
    }
    for (const v of o.vols) if (v.n === 4 && v.b < 1 && v.t > 3) for (const a of [-1, 1]) for (const b of [-1, 1]) {
      const x = v.x + a * v.hx, z = v.z + b * v.hz;
      if (Math.min(Math.abs(x - o.lot[0]), Math.abs(x - o.lot[1])) > 6 && Math.min(Math.abs(z - o.lot[2]), Math.abs(z - o.lot[3])) > 6) continue;
      add(x - a * 0.5, z + b * 0.55, 0, -b, false); add(x + a * 0.55, z - b * 0.5, -a, 0, false);
    }
  }
  /** A node by number, planet axes. */
  spot(i: number) { return this.out[i]!; }
}

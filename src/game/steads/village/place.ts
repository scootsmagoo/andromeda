import * as THREE from 'three';
import { clamp, type Rgb } from '../../../core/math';
import { Rng, hash32 } from '../../../core/rng';
import { spend } from '../../../core/spare';
import type { Lamp } from '../../../render/colonykit';
import type { PlanetBody } from '../../../render/planet';
import { roadMaterial, trails } from '../../../render/outskirts-road';
import type { Glints, Kit } from '../../../render/stationkit';
import { Beasts, herdOf } from '../../../render/steads/village-beasts';
import { fitOut, grown, paving, stands } from '../../../render/steads/village-dress';
import { mark, raise } from '../../../render/steads/village-forms';
import { furnish } from '../../../render/steads/village-inside';
import { Works, paletteOf, waterMat, waterStrip } from '../../../render/steads/village-kit';
import { inTo } from '../../../universe/solids';
import { layOut, wayOf, type Layout, type Way } from '../../../universe/village-plan';
import { SteadPlace, type Ctx, type Stead } from '../kit';

export interface Slot { x: number; y: number; z: number; r: number }
/** The ground, the houses and everything in them, by day and by night. Who lives there is in index.ts. */
export abstract class VillageGround extends SteadPlace {
  readonly way: Way; readonly plan: Layout; readonly W: Works; beasts!: Beasts; readonly herd; protected built = false;
  /** How high the sun stands, as a sine, and whether the lamps are lit. */ sun = 1; lit = false;
  private far1: THREE.Mesh[] = []; private near1: THREE.Mesh[] = []; private deep1: THREE.Mesh[] = []; private lit1: THREE.Mesh | null = null; private turning: { m: THREE.Mesh; axis: THREE.Vector3; base: THREE.Quaternion; speed: number; tag?: string; rock?: number; at: number }[] = []; protected stirred = 1; private el = new THREE.Vector3(); private inv = new THREE.Quaternion(); private chimneys: { x: number; y: number; z: number; k: number; o: number }[] = [];
  constructor(s: Stead, body: PlanetBody, c: Ctx) {
    super(s, body, c); const d = body.def; this.way = wayOf(d.seed, s.nth, d.type, s.people, s.seed); this.plan = layOut(this.way, s.seed, this.ground); this.herd = herdOf(d.seed);
    const S = body.terrain!.surface(s.dir.x, s.dir.y, s.dir.z, s.h, 0.97, { r: 0, g: 0, b: 0, rock: 0, snow: 0, green: 0, lava: 0, urban: 0 }), green: Rgb = [S.r, S.g, S.b], rng = new Rng(hash32(s.seed, 0x0a11)), P = paletteOf(this.way, s.people, this.culture.colours, green, this.look.earth, rng, d.type === 'exotic');
    const W = (this.W = new Works(this.S, this.ground, this.look, P, rng, this.lamps, { air: true, type: d.type, green, night: false })), L = this.plan, C = this.culture, lean = c.world.thrifty;
    for (const f of stands(W, L)) this.later(f); for (const h of L.houses) this.later(() => raise(W, this.way, h)); for (const f of mark(W, L)) this.later(f);
    for (const h of L.houses) if (h.use !== 'house') this.later(() => furnish(W, h, C)); for (const f of [...fitOut(W, L, C), ...paving(W, L), ...grown(W, L, C)]) this.later(f);
    for (const [k, list, sun] of [[W.far.k, this.far1, true], [W.near.k, this.near1, !lean], [W.deep.k, this.deep1, false]] as const) { this.light(k); this.later(() => { const w = new Float32Array(k.nv * 4); let i = 0; const some = () => { const to = Math.min(k.nv, i + 12000); torn(this, k, w, i, to); i = to; this.soon(i < k.nv ? some : () => { list.push(this.mesh(this.whole(k, w), undefined, this.mat, sun)); }); }; some(); }); }
    this.later(() => { if (!W.lit.nv) return; this.light(W.lit); this.later(() => { this.lit1 = this.mesh(this.whole(W.lit), undefined, this.mat, false); this.lit1.visible = this.lit; }); });
    this.later(() => { for (const w of L.water) { const m = waterMat(body.lit, this.u.uTime!, d.type === 'exotic' ? [0.03, 0.07, 0.09] : [0.022, 0.05, 0.045]); this.bin.push(m); const q = this.mesh(waterStrip(w.pts, w.half), undefined, m, false); q.renderOrder = 2; } });
    this.later(() => { for (const q of W.spins) { const m = this.mesh(this.whole(q.kit)), base = new THREE.Quaternion().setFromAxisAngle(Y, q.r); m.position.set(...q.at); m.quaternion.copy(base); this.turning.push({ m, base, axis: q.axis === 'x' ? new THREE.Vector3(1, 0, 0) : q.axis === 'y' ? Y : new THREE.Vector3(0, 0, 1), speed: q.speed, tag: q.tag, rock: q.rock, at: 0 }); } });
    this.later(() => { const M = L.mid, r = L.midR; W.plots.push({ x: M.x, z: M.z, r: r + 6 }); for (const p of L.paths) { let was: [number, number] | null = null; for (const q of p.way) { if (was && Math.hypot(q[0] - was[0], q[1] - was[1]) < p.half + 1) continue; was = q; W.plots.push({ x: q[0], z: q[1], r: p.half + 2 }); } } // Nothing twice, and the heights a handful at a time: they are what takes long.
      const big = W.plots.splice(0).sort((a, b) => b.r - a.r), keep = W.plots; let i = 0;
      const some = () => { for (const to = Math.min(big.length, i + 24); i < to; i++) { const q = big[i]!; if (keep.some((k) => Math.hypot(k.x - q.x, k.z - q.z) + q.r < k.r + 0.4)) continue; this.ground(q.x, q.z); keep.push(q); } if (i < big.length) this.soon(some); else this.clear(keep); }; some(); }); this.later(() => { this.lights(); for (const q of W.smoke) { this.chimneys.push({ ...q, o: this.rng.next() }); } for (const q of W.slots.fire ?? []) this.fires.push({ x: q.x, y: q.y, z: q.z, size: 0.42, smoke: 0 }); });
    if (L.paths.length) { const ways: { way: [number, number][]; half: number }[] = L.paths.map((p) => ({ way: p.way, half: p.half })); if (L.mid.y - this.ground(L.mid.x, L.mid.z) < 0.4) { const { x, z } = L.mid, q = L.midR * 0.62; ways.push({ way: [[x, z + q * 1.1], [x + 0.4, z], [x, z - q * 1.1]], half: q }); } for (const h of L.houses) if (h.front.y === undefined && this.way !== 'terraces') { let b: [number, number] | null = null, e = 30; for (const p of L.paths) for (let i = 1; i < p.way.length; i++) for (const t of [0, 0.25, 0.5, 0.75]) { const x = p.way[i - 1]![0] + (p.way[i]![0] - p.way[i - 1]![0]) * t, z = p.way[i - 1]![1] + (p.way[i]![1] - p.way[i - 1]![1]) * t, q = Math.hypot(x - h.front.x, z - h.front.z); if (q < e) { e = q; b = [x, z]; } } if (b && e > 2.5) ways.push({ way: [b, [(b[0] + h.front.x) / 2 + Math.sin(h.n) * 0.7, (b[1] + h.front.z) / 2], [h.front.x, h.front.z]], half: 0.7 }); }
      this.later(() => { const m = roadMaterial(body, c.world.tex.detail, { value: 0 }); this.bin.push(m); const it = trails(this.seat, body, this.ground, ways), on = () => { const n = it.next(); if (!n.done) { this.soon(on); return; } const q = new THREE.Mesh(n.value, m); q.position.copy(this.seat.origin); q.receiveShadow = true; body.group.add(q); this.bin.push(n.value, { dispose: () => body.group.remove(q) }); }; on(); }); }
    this.later(() => { this.beasts = new Beasts(this.group, this.many(), d.seed, rngWool(d.seed), P.door[0]!, this.ground, this.S, L.pen, L.mid, { herd: lean ? 5 : 7, hens: lean ? 5 : 9 }); this.bin.push(this.beasts); }); this.later(() => { this.settle(); this.built = true; });
  }
  /** Everything stands: people, now. */ protected abstract settle(): void;
  private whole(k: Kit, w?: Float32Array) { const g = k.build(), q = w ?? new Float32Array(k.nv * 4); if (!w) for (let i = 3; i < q.length; i += 4) q[i] = 1; g.setAttribute('aTorn', new THREE.BufferAttribute(q, 4)); return g; }
  /** Lamplight on the walls, a few thousand corners at a time. */
  private grid = new Map<number, Lamp[]>(); private laid = 0;
  private light(k: Kit) {
    const cell = 8, grid = this.grid, key = (x: number, z: number) => Math.round(x / cell) * 1000 + Math.round(z / cell);
    this.later(() => { const more = () => { for (const to = Math.min(this.lamps.length, this.laid + 40); this.laid < to; this.laid++) { const l = this.lamps[this.laid]!; for (let x = l.x - l.r - cell / 2; x < l.x + l.r + cell; x += cell) for (let z = l.z - l.r - cell / 2; z < l.z + l.r + cell; z += cell) { const q = key(x, z); (grid.get(q) ?? grid.set(q, []).get(q)!).push(l); } } if (this.laid < this.lamps.length) this.soon(more); }; more(); });
    this.later(() => { let i = 0; const some = () => { const to = Math.min(k.nv, i + 6000); k.bake((x, y, z, nx, ny, nz, o) => { let r = 0.012, g = 0.0108, b = 0.0102; const at = grid.get(key(x, z)); if (at) for (const l of at) { const dx = l.x - x, dy = l.y - y, dz = l.z - z, d2 = dx * dx + dy * dy + dz * dz; if (d2 > l.r * l.r) continue; const d = Math.sqrt(d2) + 0.05, f = 1 - d / l.r, e = (Math.max(0, ((dx * nx + dy * ny + dz * nz) / d) * 0.85 + 0.15) * l.p * f * Math.sqrt(f)) / (1 + d2 * 0.17); r += l.c[0] * e; g += l.c[1] * e; b += l.c[2] * e; } o[0] = r; o[1] = g; o[2] = b; }, i, to); i = to; if (i < k.nv) this.soon(some); }; some(); });
  }
  slots(name: string): readonly Slot[] { return this.W.slots[name] ?? []; }
  /** Which open house a spot is in, if any. */
  within(x: number, y: number, z: number) { for (const h of this.W.rooms) { if (Math.abs(x - h.x) > 9 || Math.abs(z - h.z) > 9) continue; const [u, v] = inTo(h, x, z); if (Math.abs(u) < h.w && Math.abs(v) < h.d && y > h.y - 0.5 && y < h.y + h.h + 1) return h; } return null; }
  protected around(dt: number) {
    const far = this.far; this.sun = this.el.copy(this.body.sunDir).applyQuaternion(this.inv.copy(this.body.quat).invert()).dot(this.stead.dir); this.lit = this.sun < 0.1;
    for (const m of this.near1) m.visible = far < 430; const indoors = far < 190 && this.W.rooms.some((h) => Math.hypot(h.x - this.me.x, h.z - this.me.z) < 42); for (const m of this.deep1) m.visible = indoors; if (this.lit1) this.lit1.visible = this.lit;
    if (this.puffs && far < 300) for (const q of this.chimneys) { if (Math.abs(q.x - this.me.x) > 90 || Math.abs(q.z - this.me.z) > 90 || (q.o -= dt * q.k) > 0) continue; q.o = 0.55; const r = Math.random; this.puffs.put(1, q.x, q.y, q.z, 0.35 + r() * 0.25, 0.9 + r() * 0.4, (r() - 0.5) * 0.3, 0.3 + 0.2 * q.k, 1); }
    if (far < 1700) for (const q of this.turning) { if (q.tag === 'clock') { q.at = (this.hour / (q.speed === 1 || Math.abs(q.speed) < 0.5 ? 12 : 1)) * Math.PI * 2; } else if (q.rock) q.at = Math.sin(this.t * q.speed) * q.rock; else q.at = (q.at + q.speed * dt * this.stirred) % 6.28318; q.m.quaternion.setFromAxisAngle(q.axis, q.at).premultiply(q.base); }
  }
  protected override twinkle(g: Glints, k: number) { if (!this.lit) return; const on = clamp((0.1 - this.sun) * 8, 0, 1); for (const s of this.W.night) g.add(s.x, s.y, s.z, s.s, s.c[0] * k * on, s.c[1] * k * on, s.c[2] * k * on, 0); }
  spend(fn: () => boolean) { spend(1, fn); }
}
const Y = new THREE.Vector3(0, 1, 0);
const rngWool = (seed: number): Rgb => new Rng(hash32(seed, 0x3001)).pick([[0.5, 0.46, 0.38], [0.24, 0.14, 0.08], [0.12, 0.12, 0.14], [0.36, 0.27, 0.16], [0.2, 0.28, 0.3], [0.4, 0.2, 0.22]] as Rgb[]);
/** How much of the sky every corner sees: all of it, unless it is in somebody's front room. */
function torn(p: VillageGround, k: Kit, w: Float32Array, from: number, to: number) { const P = k.pos; for (let i = from; i < to; i++) { w[i * 4 + 3] = 1; const x = P[i * 3]!, y = P[i * 3 + 1]!, z = P[i * 3 + 2]!; for (const h of p.W.rooms) { const dx = x - h.x, dz = z - h.z; if (dx * dx + dz * dz > 100 || y < h.y - 0.08 || y > h.y + h.h + (h.up ? 0 : 3)) continue; const [u, v] = inTo(h, x, z); if (h.round ? u * u + v * v < (h.w - 0.1) ** 2 : Math.abs(u) < h.w - 0.1 && Math.abs(v) < h.d - 0.1) { w[i * 4 + 3] = 0.17 + 0.2 * Math.max(0, v / h.d) ** 2; break; } } } }

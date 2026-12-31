import * as THREE from 'three';
import { clamp, lerp, smoothstep, type Rgb } from '../../core/math';
import { Rng, hash32 } from '../../core/rng';
import { spend } from '../../core/spare';
import { LOOK, THEMES, Z, spot, swing, type Hazard, type SetKind, type Theme, type Track } from '../../game/wilds/prix/plan';
import { CARGO, buildHull } from '../hulls';
import { patchLit } from '../lit';
import { DEPTH_GLSL, NOISE_GLSL } from '../shaders/common';
import { Glints, K, Kit, Signs, hullUniforms, livery, type HullUniforms, type Ring } from '../stationkit';
import type { World } from '../world';
import { prixSkin } from './prix-cars';
import { HID, OVER, place, stand } from './prix-track';

/** What the tracks run through: a foundry, a breakers’ yard, crystal, a clock and a small moon. And the stands, the tower and the boats that are at all of them. */

type V3 = THREE.Vector3; type P3 = [number, number, number];
const V = () => new THREE.Vector3(), m4 = new THREE.Matrix4(), m5 = new THREE.Matrix4(), va = V(), vb = V(), o = spot(), q0 = new THREE.Quaternion(), s1 = new THREE.Vector3(1, 1, 1);
const IRON: Rgb = [0.13, 0.12, 0.115], RUST: Rgb = [0.24, 0.1, 0.045], BRICK: Rgb = [0.2, 0.09, 0.06], BRASS: Rgb = [0.55, 0.36, 0.12], COPPER: Rgb = [0.42, 0.19, 0.09], PALE: Rgb = [0.46, 0.46, 0.47], DARK: Rgb = [0.05, 0.05, 0.056], SLATE: Rgb = [0.12, 0.13, 0.15], SEAT: Rgb = [0.034, 0.03, 0.042], BLACK: Rgb = [0.016, 0.015, 0.02];

/** Things that move: each kind is one shape, drawn as often as it is wanted. */
interface Mover { mesh: THREE.InstancedMesh; at: { m: THREE.Matrix4; f: (t: number, m: THREE.Matrix4) => void }[] }
export interface Seat { x: number; y: number; z: number; ux: number; uy: number; uz: number; fx: number; fy: number; fz: number }

export class Scenery {
  readonly solid = new THREE.Group(); readonly glow = new THREE.Group(); done = false;
  /** Where the crowd sits. */ readonly seats: Seat[] = []; readonly tower = V(); readonly box = V(); /** Tops of chimneys and the like, for fire. */ readonly vents: { p: V3; r: number }[] = [];
  /** Round lumps to keep a ship out of when it is flying about by itself. */ readonly lumps: { x: number; y: number; z: number; r: number }[] = []; readonly bells: number[] = [];
  private bin: { dispose(): void }[] = []; private u: HullUniforms; private mat: THREE.Material; private signs = new Signs(1024, 512); private time = { value: 0 }; private movers: Mover[] = []; private glints: Glints; private lamps: { p: V3; s: number; c: Rgb; b: number }[] = [];
  private work: Generator<void>; private lightAt = { a: null as V3 | null }; private bobs: { mesh: THREE.InstancedMesh; rod: THREE.InstancedMesh; list: Hazard[] }[] = []; private shade!: THREE.InstancedMesh; private tri = 0; readonly lite: boolean;
  /** 0 to 5 lit for the start, or -1 for off. */ lights = -1; go = 0;
  constructor(private world: World, readonly track: Track) {
    this.lite = world.quality === 'low' || world.lean < 1;
    this.u = hullUniforms(world.tex.detail, livery(null), this.signs.tex); this.u.uTime = this.time; this.mat = prixSkin(world.lit, this.u); this.bin.push(this.mat, this.signs); this.glints = new Glints(420, world.pipe.depthUniforms, this.time); this.glow.add(this.glints.mesh); this.bin.push(this.glints); this.work = this.build();
  }
  get triangles() { return this.tri; }
  grow(ms: number) { if (!this.done && spend(ms, () => !!this.work.next().done)) this.done = true; return this.done; }
  private keep<T extends { dispose(): void }>(q: T) { this.bin.push(q); return q; }
  private inst(g: THREE.BufferGeometry, mat: THREE.Material, n: number, kind = [1, 1, 0.3, 0]) { const a = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); for (let i = 0; i < n; i++) a.setXYZW(i, kind[0]!, kind[1]!, kind[2]! + (i % 7) * 0.1, kind[3]!); g.setAttribute('aInst', a); const m = new THREE.InstancedMesh(g, mat, n); m.frustumCulled = false; this.keep(g); this.keep(m); return m; }
  /** Puts away what has been built so far as one piece, lit by the road where it runs by. */
  private *shut(k: Kit, mat: THREE.Material = this.mat, s = -1, tint: Rgb = [1, 0.8, 0.6], power = 1): Generator<void> {
    if (!k.nv) return; const t = this.track;
    if (s >= 0) {
      const pts: number[] = []; for (let d = -1100; d <= 1100; d += 110) { place(t, s + d, 0, 0, va); pts.push(va.x, va.y, va.z); } const B = 6000;
      for (let a = 0; a < k.nv; a += B) { k.bake((x, y, z, nx, ny, nz, out) => { let b = 1e18, i = 0; for (let q = 0; q < pts.length; q += 3) { const d = (pts[q]! - x) ** 2 + (pts[q + 1]! - y) ** 2 + (pts[q + 2]! - z) ** 2; if (d < b) { b = d; i = q; } } const d = Math.sqrt(b) || 1, f = ((pts[i]! - x) * nx + (pts[i + 1]! - y) * ny + (pts[i + 2]! - z) * nz) / d, e = power * (0.035 + (1.9 * (0.3 + 0.7 * Math.max(0, f))) / (1 + (d / 170) ** 2)); out[0] = tint[0] * e; out[1] = tint[1] * e; out[2] = tint[2] * e; }, a, Math.min(k.nv, a + B)); yield; }
    }
    const g = this.keep(k.build()), m = this.inst(g, mat, 1); m.setMatrixAt(0, m4.identity()); m.frustumCulled = true; m.boundingSphere = g.boundingSphere!.clone(); this.solid.add(m); this.tri += k.ni / 3; yield;
  }
  private on(k: Kit, s: number, x: number, y: number, f: () => void, ry = 0, rx = 0, rz = 0) { k.in(stand(this.track, s, x, y, new THREE.Matrix4()), () => (ry || rx || rz ? k.at(0, 0, 0, f, ry, rx, rz) : f())); }
  private lump(s: number, x: number, y: number, r: number) { place(this.track, s, x, y, va); this.lumps.push({ x: va.x, y: va.y, z: va.z, r }); }
  private lamp(s: number, x: number, y: number, size: number, c: Rgb, blink = 0) { this.lamps.push({ p: place(this.track, s, x, y, V()), s: size, c, b: blink }); }
  /** A tube round the road, seen from inside and out. `paint` picks what each stave is made of, or leaves it out. */
  private pipe(k: Kit, s0: number, s1: number, r: number, thick: number, n: number, step: number, paint: (i: number, j: number) => boolean, lift = 34) {
    const m = Math.max(1, Math.round((s1 - s0) / step)), ring = (i: number, R: number) => { stand(this.track, s0 + ((s1 - s0) * i) / m, 0, lift, m4); const e = m4.elements; return Array.from({ length: n }, (_, j) => { const a = (j / n) * 6.28319, x = Math.cos(a) * R, y = Math.sin(a) * R; return [e[0]! * x + e[4]! * y + e[12]!, e[1]! * x + e[5]! * y + e[13]!, e[2]! * x + e[6]! * y + e[14]!] as P3; }); };
    let a = ring(0, r), A = ring(0, r + thick); for (let i = 0; i < m; i++) { const b = ring(i + 1, r), B = ring(i + 1, r + thick); for (let j = 0; j < n; j++) { const q = (j + 1) % n; if (!paint(i, j)) continue; k.quad(a[j]!, a[q]!, b[q]!, b[j]!); if (thick) k.quad(A[q]!, A[j]!, B[j]!, B[q]!); } a = b; A = B; }
  }
  /** A hoop of iron round the road. */
  private hoop(k: Kit, s: number, r: number, wide: number, deep: number, n = 28, lift = 34) { this.on(k, s, 0, lift, () => k.at(0, 0, 0, () => k.lathe([[r, -deep / 2], [r + wide, -deep / 2], [r + wide, deep / 2], [r, deep / 2], [r, -deep / 2]], n, { crease: 0.2 }), 0, Math.PI / 2)); }

  private *build(): Generator<void> {
    const t = this.track; yield* this.start(); yield* this.stands(); for (const e of t.sets) yield* this[e.k](e.s, e.len, new Rng(hash32(t.seed, Math.round(e.s))), LOOK[e.look]); yield* this.arches(); yield* this.swings(); yield* this.boats();
    if (this.lite) this.lamps = this.lamps.filter((_, i) => i % 2 === 0);
  }

  // ------------------------------------------------------------ the start

  private *start(): Generator<void> {
    const k = new Kit(), t = this.track, L = LOOK[t.theme], w = t.w[0]!, X = -(w + 74), sign = this.signs;
    this.on(k, 60, 0, 0, () => {
      // The tower: a stem, three decks of windows, and a lantern on top.
      k.at(X, -90, 0, () => { k.mat(PALE, K.hull, 1).lathe([[46, 0], [40, 26], [25, 60], [21, 190], [21, 300], [26, 340]], 30); k.mat(PALE, K.hull, 2).lathe([[26, 340], [62, 366], [64, 372], [64, 396], [58, 400], [44, 412], [44, 438], [54, 450], [54, 470], [34, 482], [16, 500], [5, 590], [0, 640]], 40); k.mat(SLATE, K.windows, 3).lathe([[64.4, 373], [64.4, 395]], 40); k.mat(SLATE, K.windows, 5).lathe([[44.4, 413], [44.4, 437]], 40); k.glow(L.a, 6).lathe([[65, 397], [65, 399.5]], 40); k.glow(L.b, 6).lathe([[54.6, 458], [54.6, 462]], 40); k.glow(L.a, 5).lathe([[27, 341], [28, 343]], 30); for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.283; k.mat(IRON, K.metal).bar([Math.cos(a) * 24, 120, Math.sin(a) * 24], [Math.cos(a) * 58, 364, Math.sin(a) * 58], 3); } });
      // The arm over the road, and what hangs off it: lights, a name, and two people in a glass box.
      k.mat(IRON, K.metal, 2).truss([X + 18, 176, 0], [w + 60, 176, 0], 26, 3.2, 26); k.mat(PALE, K.hull, 4).box(w + 74, -40, 0, 34, 240, 40, 4); k.glow(L.a, 5).box(w + 56.4, 20, 0, 0.6, 130, 3);
      k.mat(DARK, K.hull, 3).box(0, 150, 0, 170, 26, 12, 2); k.mat(DARK, K.hull, 3).box(0, 196, 6, 300, 42, 6, 2); k.text(sign, t.key === 'final' ? 'The Cup Final' : LOOK[t.theme].name, 0, 217, 9.4, 30, L.b, 5, 280);
      k.at(0, 196, -6, () => { k.mat(DARK, K.hull, 3).box(0, 0, 0, 300, 42, 6, 2); k.text(sign, t.key === 'final' ? 'The Cup Final' : LOOK[t.theme].name, 0, 21, 3.4, 30, L.b, 5, 280); }, Math.PI);
      k.at(X + 60, 118, 4, () => { k.mat(PALE, K.hull, 3).box(0, -4, 0, 58, 4, 34, 1); k.mat(PALE, K.hull, 3).box(0, 20, 0, 62, 5, 38, 1.4); k.mat([0.02, 0.02, 0.03], K.glass).box(0, 0, 0, 55, 20, 31); k.glow([1, 0.8, 0.55], 1.6).box(0, 12, 0, 50, 1.2, 26); });
    });
    place(t, 60, X, 300, this.tower); place(t, 64, X + 60, 130, this.box); this.lump(60, X, 60, 60); this.lump(60, X, 180, 60); this.lump(60, X, 300, 76); this.lamp(60, X, 552, 46, [6, 1, 0.5], 1.4); for (let i = 0; i < 8; i++) this.lamp(60, X + Math.cos(i * 0.785) * 66, 290 + Math.sin(i * 1.3) * 3, 9, [L.b[0] * 3, L.b[1] * 3, L.b[2] * 3], 0); yield* this.shut(k, this.mat, 60, L.a);
  }

  // ------------------------------------------------------------ everybody who came

  /** Steps in a ring round the road, open at the top at the start, and all the way round where the road goes through the middle of the stand. */
  private *stands(): Generator<void> {
    const t = this.track, L = LOOK[t.theme]; yield* this.bowl(-1150, 720, 13, 300, L, false);
    // The other one is wherever half way round is straight enough.
    let best = t.L * 0.5, b = 1e9; for (let s = t.L * 0.3; s < t.L * 0.8; s += 120) { let k = Math.abs(s - t.L * 0.52) / t.L; for (let d = -700; d <= 700; d += 100) { k += Math.abs(t.num(t.kr, s + d)) * 300 + Math.abs(t.num(t.ku, s + d)) * 200; if (t.kind(s + d)) k += 1; } for (const e of t.sets) if (Math.abs(t.ahead(s, e.s)) < 900 + e.len / 2) k += 1; for (const h of t.hazards) if (Math.abs(t.ahead(s, h.s)) < 420) k += 0.4; if (this.track.moon) { place(t, s, 0, 0, va); const m = this.track.moon; if (Math.hypot(va.x - m.c[0], va.y - m.c[1], va.z - m.c[2]) < m.r + 700) k += 9; } if (k < b) { b = k; best = s; } }
    this.middle = best; yield* this.bowl(best - 380, best + 380, 11, 360, LOOK[THEMES[t.look[t.i(best)]!]!], true);
  }
  middle = 0;
  private *bowl(s0: number, s1: number, rows: number, spread: number, L: (typeof LOOK)[Theme], whole: boolean): Generator<void> {
    const t = this.track, step = 46, m = Math.round((s1 - s0) / step), rng = new Rng(77), lift = 40, prof: [number, number, number, number][][] = []; void spread;
    // Each side climbs outward and then curls over. x, y, and which way the seats face.
    for (const sd of [1, -1]) { const p: [number, number, number, number][] = []; const a0 = -0.42, a1 = whole ? 1.5 : 0.92; for (let r = 0; r <= rows; r++) { const a = lerp(a0, a1, r / rows), R = 196 + 46 * Math.sin(clamp((r / rows) * 1.2, 0, 1) * 1.57) - (whole ? 20 : 0); p.push([sd * Math.cos(a) * R, lift + Math.sin(a) * R, -sd * Math.cos(a), -Math.sin(a)]); } prof.push(p); }
    let k = new Kit(); const wmax = 150;
    for (let i = 0; i < m; i++) {
      const sa = s0 + i * step, sb = sa + step - (i % 4 === 3 ? 9 : 0), u = (i + 0.5) / m, fade = whole ? 1 : smoothstep(0, 0.12, u) * smoothstep(1, 0.88, u), hi = Math.max(3, Math.round(rows * (0.45 + 0.55 * fade)));
      t.at(sa, o); const A = { ...o }; t.at(sb, o); const B = { ...o }, wa = Math.max(t.num(t.w, sa), wmax) - wmax, at = (q: typeof o, x: number, y: number): P3 => { const X = x + Math.sign(x) * wa; return [q.px + q.rx * X + q.ux * y, q.py + q.ry * X + q.uy * y, q.pz + q.rz * X + q.uz * y]; };
      for (const p of prof) {
        const flip = p[0]![0] < 0;
        for (let r = 0; r < hi; r++) {
          const a = p[r]!, b = p[r + 1]!, n = [a[2] + b[2], a[3] + b[3]], l = Math.hypot(n[0]!, n[1]!) || 1, nx = n[0]! / l, ny = n[1]! / l, rx = b[0] - a[0], ry = b[1] - a[1], dn = 9; // A riser, then a tread to stand on.
          const c: [number, number] = [a[0] + rx * 0.28, a[1] + ry * 0.28], d: [number, number] = [c[0] - nx * dn, c[1] - ny * dn], e: [number, number] = [b[0] - nx * dn, b[1] - ny * dn]; void d;
          const Q = (p1: [number, number] | number[], p2: [number, number] | number[]) => { if (!flip) k.quad(at(B, p1[0]!, p1[1]!), at(A, p1[0]!, p1[1]!), at(A, p2[0]!, p2[1]!), at(B, p2[0]!, p2[1]!)); else k.quad(at(A, p1[0]!, p1[1]!), at(B, p1[0]!, p1[1]!), at(B, p2[0]!, p2[1]!), at(A, p2[0]!, p2[1]!)); };
          k.mat(r % 4 === 3 ? BLACK : SEAT, K.metal, r); Q([a[0], a[1]], [c[0], c[1]]); Q([c[0], c[1]], [e[0], e[1]]); if (r % 4 === 3) k.glow(r % 8 === 3 ? L.a : L.b, 2.4); else k.mat(IRON, K.metal, 4); Q([e[0], e[1]], [b[0], b[1]]);
          const seats = this.lite ? 5 : 9; for (let j = 0; j < seats * 2; j++) { if (!rng.chance(0.93)) continue; const f = ((j >> 1) + rng.range(0.1, 0.9)) / seats, s = i % 4 === 3 ? 0.05 + f * 0.8 : f, back = (j % 2 ? 0.7 : 0.22) + rng.range(-0.06, 0.06), mx = lerp(c[0], e[0], back), my = lerp(c[1], e[1], back), pa = at(A, mx, my), pb = at(B, mx, my); this.seats.push({ x: lerp(pa[0], pb[0], s), y: lerp(pa[1], pb[1], s), z: lerp(pa[2], pb[2], s), ux: A.rx * nx + A.ux * ny, uy: A.ry * nx + A.uy * ny, uz: A.rz * nx + A.uz * ny, fx: A.tx, fy: A.ty, fz: A.tz }); }
        }
        // The back of it.
        k.mat(SLATE, K.windows, 6 + (i % 3)); for (let r = 0; r < hi; r += 2) { const a = p[r]!, b = p[Math.min(hi, r + 2)]!, out = 26, P1 = [a[0] - a[2] * out, a[1] - a[3] * out], P2 = [b[0] - b[2] * out, b[1] - b[3] * out]; if (!flip) k.quad(at(A, P1[0]!, P1[1]!), at(B, P1[0]!, P1[1]!), at(B, P2[0]!, P2[1]!), at(A, P2[0]!, P2[1]!)); else k.quad(at(B, P1[0]!, P1[1]!), at(A, P1[0]!, P1[1]!), at(A, P2[0]!, P2[1]!), at(B, P2[0]!, P2[1]!)); }
        if (i % 4 === 0) { const top = p[hi]!, q = at(A, top[0] - top[2] * 12, top[1] - top[3] * 12), up = at(A, top[0] - top[2] * 12, top[1] - top[3] * 12 + 70); k.mat(PALE, K.metal, 2).rod(q, up, 2.6, 6); this.lamps.push({ p: new THREE.Vector3(...up), s: 26, c: [3, 2.8, 2.4], b: 0 }); }
      }
      if (i % 10 === 9 || i === m - 1) { yield* this.shut(k, this.mat, sa - 200, [0.9, 0.82, 0.72], 1.5); k = new Kit(); }
    }
    if (whole) { const h = new Kit(); for (const s of [s0 - 8, s1 + 8]) { h.mat(PALE, K.hull, 3); this.hoop(h, s, 232, 44, 26, 40, lift); h.glow(L.a, 6); this.hoop(h, s + (s < s1 ? -14 : 14), 236, 8, 3, 40, lift); for (let i = 0; i < 16; i++) { const a = (i / 16) * 6.283; this.lamp(s, Math.cos(a) * 262, lift + Math.sin(a) * 262, 20, [L.b[0] * 4, L.b[1] * 4, L.b[2] * 4], 2 + i / 16); } } yield* this.shut(h, this.mat, s0, L.a); }
  }

  // ------------------------------------------------------------ the foundry

  private *kiln(s: number, len: number, _r: Rng, L: (typeof LOOK)[Theme]): Generator<void> {
    let k = new Kit(); const a = s - len / 2, parts = Math.ceil(len / 300);
    for (let i = 0; i < parts; i++) { const s0 = a + (len * i) / parts, s1 = a + (len * (i + 1)) / parts; this.pipe(k, s0, s1, 188, 26, 30, 50, (_, j) => { if (j % 5 === 2) k.glow([1, 0.2, 0.025], 1.5); else k.mat(j % 5 === 0 ? IRON : BRICK, K.box, j); return true; }); for (let q = 0; q < 3; q++) { k.mat(IRON, K.hull, q); this.hoop(k, s0 + ((s1 - s0) * (q + 0.5)) / 3, 176, 52, 13, 30); } if (i === 0 || i === parts - 1) { k.mat(IRON, K.hull, 8); this.hoop(k, i ? s1 : s0, 184, 90, 60, 30); k.glow([1, 0.45, 0.08], 6); this.hoop(k, (i ? s1 : s0) + (i ? 32 : -32), 188, 12, 4, 30); } yield* this.shut(k, this.mat, (s0 + s1) / 2, [1, 0.42, 0.14], 1.7); k = new Kit(); }
    for (let i = 0; i < 3; i++) { this.on(k, a + len * (0.2 + 0.3 * i), 0, 0, () => k.at(0, 236, 0, () => { k.mat(BRICK, K.box, i).lathe([[70, -20], [52, 60], [40, 260], [46, 280], [34, 280], [30, 200]], 18); })); this.vents.push({ p: place(this.track, a + len * (0.2 + 0.3 * i), 0, 520, V()), r: 60 }); } yield* this.shut(k, this.mat, s, L.a);
  }
  /** A bucket the size of a church, being emptied into another one. */
  private *pour(s: number, _l: number, r: Rng, L: (typeof LOOK)[Theme]): Generator<void> {
    const k = new Kit(), f = new Kit(), sd = r.chance(0.5) ? 1 : -1, w = this.track.num(this.track.w, s), X = sd * (w + 330);
    this.on(k, s, 0, 0, () => {
      k.at(X, 420, 0, () => { k.mat(IRON, K.hull, 3).lathe([[0, -190], [90, -176], [118, -120], [134, 80], [146, 100], [146, 116], [124, 116], [118, 60]], 34); k.glow([1, 0.36, 0.05], 5).lathe([[121, 84], [0, 84.4]], 34); k.mat(RUST, K.box, 2).lathe([[139, -30], [148, -26], [148, 0], [139, 4]], 34); }, 0, 0, sd * 0.52);
      k.mat(IRON, K.metal, 5); for (const z of [-210, 210]) { k.truss([X, -330, z], [X, 640, z], 40, 7); k.bar([X, 420, z], [X, 420, z * 0.6], 34); } k.truss([X, 620, -230], [X, 620, 230], 40, 7);
      k.at(X - sd * 230, -420, 0, () => { k.mat(BRICK, K.box, 6).lathe([[150, -90], [212, -60], [226, 30], [206, 34], [196, 6]], 36); k.glow([1, 0.3, 0.04], 5).lathe([[200, 8], [0, 8.4]], 36); }); k.mat(IRON, K.metal, 2).truss([X - sd * 400, -470, 0], [X + sd * 240, -470, 0], 60, 9);
    });
    this.on(f, s, 0, 0, () => { const x0 = X - sd * 128, y0 = 470, n = 16, pts: P3[] = []; for (let i = 0; i <= n; i++) { const u = i / n; pts.push([x0 - sd * (100 * Math.sqrt(u) * 0.95), y0 - 890 * u * (0.35 + 0.65 * u), 0]); } f.glow([1, 1, 1], 1); for (let i = 0; i < n; i++) { const a = pts[i]!, b = pts[i + 1]!, ra = 44 - 20 * (i / n), rb = 44 - 20 * ((i + 1) / n); for (let j = 0; j < 14; j++) { const p = (j / 14) * 6.283, q = ((j + 1) / 14) * 6.283, P = (c: P3, R: number, t: number): P3 => [c[0] + Math.cos(t) * R * 0.5, c[1], c[2] + Math.sin(t) * R]; f.quad(P(a, ra, p), P(b, rb, p), P(b, rb, q), P(a, ra, q), [j / 14, i / n, (j + 1) / 14, (i + 1) / n]); } } });
    this.lump(s, X, 400, 170); this.lump(s, X - sd * 230, -430, 220); this.lamp(s, X - sd * 230, -400, 520, [2.6, 0.7, 0.1]); this.lamp(s, X - sd * 60, 500, 300, [2.4, 0.8, 0.14]); yield; yield* this.shut(k, this.mat, s, [1, 0.42, 0.14], 1.6); const g = this.keep(f.build()), m = new THREE.Mesh(g, this.molten()); this.solid.add(m); void L; yield;
  }
  private meltMat: THREE.Material | null = null;
  private molten() {
    return (this.meltMat ??= this.keep(new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { uT: this.time }, vertexShader: 'varying vec2 vQ; varying vec3 vP;\n#include <common>\n#include <logdepthbuf_pars_vertex>\nvoid main() { vQ = uv; vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);\n#include <logdepthbuf_vertex>\n}',
      fragmentShader: `varying vec2 vQ; varying vec3 vP; uniform float uT;\n#include <common>\n#include <logdepthbuf_pars_fragment>\n${NOISE_GLSL}\nvoid main() {\n#include <logdepthbuf_fragment>\n float a = vnoise(vP / vec3(38.0, 70.0, 38.0) + uT * vec3(0.1, 2.0, 0.1)), b = vnoise(vP / vec3(13.0, 24.0, 13.0) + uT * vec3(0.3, 4.4, 0.2)); float h = clamp(a * 0.7 + b * 0.45, 0.0, 1.0); gl_FragColor = vec4(mix(vec3(1.0, 0.09, 0.004) * 1.6, vec3(1.0, 0.5, 0.12) * 5.5, smoothstep(0.25, 0.8, h)), 1.0); }` })));
  }
  private *stacks(s: number, _l: number, r: Rng, L: (typeof LOOK)[Theme]): Generator<void> {
    let k = new Kit(); const w = this.track.num(this.track.w, s);
    for (const sd of [1, -1]) for (let g = 0; g < 2; g++) {
      const x0 = sd * (w + 300 + g * 420 + r.range(0, 120)), z0 = r.range(-420, 420) + g * 200, y0 = -380 - r.range(0, 160);
      this.on(k, s, 0, 0, () => k.at(x0, y0, z0, () => {
        k.mat(IRON, K.hull, 3).box(0, 0, 0, 330, 46, 280, 8); k.mat(DARK, K.windows, 4).box(-60, 46, 40, 150, 90, 120, 6); k.mat(RUST, K.box, 5).box(80, 46, -70, 110, 60, 90, 5); k.mat(IRON, K.metal, 1); for (let i = 0; i < 7; i++) { const a = r.range(-150, 150), b = r.range(-120, 120); k.rod([a, 46, b], [a, r.range(90, 190), b], r.range(5, 12), 9); }
        const n = r.int(2, 4); for (let i = 0; i < n; i++) { const x = (i - (n - 1) / 2) * 96 + r.range(-10, 10), z = r.range(-70, 70), h = r.range(520, 980), R = r.range(22, 38); k.at(x, 40, z, () => { k.mat(i % 2 ? BRICK : [0.3, 0.29, 0.28], K.box, i).lathe([[R * 1.6, 0], [R * 1.15, 60], [R, h * 0.6], [R * 0.86, h], [R * 1.1, h + 8], [R * 1.1, h + 22], [R * 0.8, h + 22], [R * 0.7, h - 30]], 18); k.mat([0.5, 0.05, 0.03], K.metal).lathe([[R * 0.97, h * 0.8], [R * 0.93, h * 0.9]], 18); k.glow([1, 0.4, 0.08], 4).lathe([[R * 0.75, h - 6], [0, h - 5]], 14); }); const p = k.place(x0 * 0 + 0, 0, 0); void p; m5.copy(stand(this.track, s, x0, y0, m4)); va.set(x, h + 62, z + z0).applyMatrix4(m5); this.vents.push({ p: va.clone(), r: R * 1.5 }); }
        for (let i = 0; i < 3; i++) k.mat(COPPER, K.metal, i).rod([-150, 80 + i * 26, -120 + i * 40], [160, 70 + i * 30, -100 + i * 50], 11, 10);
      })); m5.copy(stand(this.track, s, x0, y0 + 60, m4)); va.set(0, 0, z0).applyMatrix4(m5); this.lumps.push({ x: va.x, y: va.y, z: va.z, r: 200 }); this.lamps.push({ p: va.clone(), s: 260, c: [1.6, 0.42, 0.08], b: 0 });
      if (g) { yield* this.shut(k, this.mat, s, [1, 0.5, 0.2], 2.2); k = new Kit(); }
    } void L;
  }

  // ------------------------------------------------------------ the breakers’ yard

  private *ribs(s: number, len: number, r: Rng, L: (typeof LOOK)[Theme]): Generator<void> {
    let k = new Kit(); const n = Math.round(len / 78), a = s - len / 2;
    for (let i = 0; i <= n; i++) {
      const q = a + (len * i) / n, R = 196 + 34 * Math.sin((i / n) * Math.PI), broke = r.chance(0.22) ? r.range(0.7, 2.2) : 0;
      this.on(k, q, 0, 30, () => { k.mat(i % 2 ? RUST : IRON, K.box, i); const m = 26; for (let j = 0; j < m; j++) { const p = -1.571 + (j / m) * 6.283, p2 = -1.571 + ((j + 1) / m) * 6.283; if (broke && Math.abs(p - broke) < 0.42) continue; const t = 13 + 9 * Math.abs(Math.sin(p * 0.5)); k.bar([Math.cos(p) * R, Math.sin(p) * R, 0], [Math.cos(p2) * R * 1.002, Math.sin(p2) * R * 1.002, 0], t, 17); } });
      if (i < n) this.pipe(k, q, a + (len * (i + 1)) / n, R + 12, 5, 26, 80, (_, j) => { const h = hash32(i, j, 9) % 100; k.mat(h % 3 ? IRON : RUST, h % 5 ? K.hull : K.windows, h); return h > 46; }, 30);
      if (i % 5 === 4 || i === n) { this.on(k, q, 0, 30, () => { k.mat(IRON, K.metal, 1); k.rod([0, R - 6, 0], [r.range(-20, 20), R - r.range(50, 90), r.range(-20, 20)], 1.6, 5); k.glow([1, 0.75, 0.3], 7).ball(0, R - 12, 8, 5, 8); }); this.lamp(q, 0, R + 14, 34, [3, 2, 0.8]); yield* this.shut(k, this.mat, q - 180, [0.6, 0.95, 0.8], 1.3); k = new Kit(); }
    } void L;
  }
  private hulkGeo: THREE.InstancedMesh | null = null; private hulks = 0;
  /** One of the great ships, broken in half, with the road between the halves if there is room. */
  private *hulk(s: number, _l: number, r: Rng): Generator<void> {
    if (!this.hulkGeo) {
      const src = buildHull('capital', -1, 0, false).geo; yield; const g = src.build(); g.setIndex(g.index!); yield; this.hulkGeo = this.inst(g, this.mat, 8, [0, 0.12, 0.1, 0.86]); this.hulkGeo.count = 0; this.solid.add(this.hulkGeo); yield;
    }
    const w = this.track.num(this.track.w, s), M = this.hulkGeo;
    for (const sd of [1, -1]) { const x = sd * (w + r.range(330, 420)), y = r.range(-160, 200), z = sd * 210; stand(this.track, s + z, x, y, m4); q0.setFromEuler(new THREE.Euler(r.range(-0.5, 0.5), r.range(-0.5, 0.5) + (sd > 0 ? 0 : 2.6), r.range(-1, 1))); m4.multiply(m5.compose(va.set(0, 0, 0), q0, vb.setScalar(r.range(0.9, 1.25)))); if (this.hulks < 8) { M.setMatrixAt(this.hulks++, m4); M.count = this.hulks; M.instanceMatrix.needsUpdate = true; } this.lump(s + z, x, y, 230); this.lamp(s + z, x * 0.6, y + 120, 24, [4, 0.6, 0.3], 0.2 + 0.1 * this.hulks); this.tri += 9000; }
    // Small bits, everywhere.
    const k = new Kit(); for (let i = 0; i < 46; i++) { const a = r.range(0, 6.283), R = w + r.range(110, 520), z = r.range(-620, 620); this.on(k, s + z, Math.cos(a) * R, 40 + Math.sin(a) * R, () => { k.mat(r.pick([IRON, RUST, SLATE, PALE]), r.pick([K.hull, K.box, K.metal]), i); const q = r.range(6, 34); k.box(0, 0, 0, q, r.range(2, 8), q * r.range(0.6, 2.4), 0.5); }, r.range(0, 6), r.range(0, 6), r.range(0, 6)); } yield* this.shut(k, this.mat, s, [0.6, 0.95, 0.8], 1.2);
  }
  private *heaps(s: number, _l: number, r: Rng, L: (typeof LOOK)[Theme]): Generator<void> {
    const w = this.track.num(this.track.w, s);
    for (const sd of [1, -1]) {
      const k = new Kit(), x0 = sd * (w + 300), z0 = r.range(-200, 200), y0 = -260;
      this.on(k, s, 0, 0, () => k.at(x0, y0, z0, () => {
        k.mat(IRON, K.hull, 2).box(0, -40, 0, 460, 40, 460, 8); const n = this.lite ? 90 : 170; for (let i = 0; i < n; i++) { const u = Math.sqrt(r.next()), a = r.range(0, 6.283), R = u * 205, h = (1 - u) * 240 * r.range(0.4, 1); k.at(Math.cos(a) * R, h, Math.sin(a) * R, () => { const q = r.int(0, 4), c = r.pick(CARGO); if (q < 2) { k.mat(c, K.box, i).box(0, 0, 0, 24, 24, 60, 0.6); } else if (q === 2) { k.mat(r.pick([RUST, IRON, SLATE]), K.hull, i).box(0, 0, 0, r.range(30, 80), 5, r.range(20, 60), 0.6); } else if (q === 3) { k.mat(IRON, K.metal, i).lathe([[14, 0], [15, 3], [15, 40], [11, 44], [9, 40]], 12); } else k.mat(RUST, K.metal, i).truss([0, 0, 0], [0, r.range(40, 90), 0], 12, 2); }, r.range(0, 6), r.range(-0.7, 0.7), r.range(-0.7, 0.7)); }
        // A crane, with a magnet, leaning over the road.
        const b: P3 = [-sd * 60, 470, 0], e: P3 = [-sd * (300 + w * 0.5), 560, -40]; k.mat([0.5, 0.36, 0.05], K.hazard, 1).truss([-sd * 60, 0, 0], b, 34, 5); k.mat([0.5, 0.36, 0.05], K.hull, 1).truss(b, e, 26, 4); k.truss(b, [sd * 90, 520, 20], 24, 4); k.mat(DARK, K.metal).box(sd * 90, 480, 20, 50, 44, 44, 4); k.mat(IRON, K.metal).rod(e, [e[0], 384, e[2]], 1.8, 6); k.mat(DARK, K.metal, 3).at(e[0], 366, e[2], () => k.lathe([[0, 0], [30, 0], [32, 12], [14, 20], [0, 22]], 22)); k.mat(r.pick(CARGO), K.box, 3).at(e[0], 340, e[2], () => k.box(0, 0, 0, 24, 24, 60, 0.6), 0.5, 0.15); k.glow([1, 0.75, 0.25], 8).ball(b[0], b[1] + 24, 0, 7, 10);
      })); this.lump(s + -z0, x0, y0 + 60, 230); this.lamp(s - z0, x0 - sd * 60, y0 + 494, 60, [4, 2.8, 0.9]); yield; yield* this.shut(k, this.mat, s, [0.65, 0.95, 0.8], 1.5);
    } void L;
  }

  // ------------------------------------------------------------ crystal

  private glassMat: THREE.Material | null = null;
  private glass() {
    return (this.glassMat ??= this.keep(patchLit(new THREE.MeshStandardMaterial({ color: 0x2a3048, roughness: 0.12, metalness: 0.1 }), this.world.lit, { key: 'prix-glass', uniforms: { uT: this.time, uDetail: { value: this.world.tex.detail } }, vertPars: 'attribute vec4 aCol, aL; varying vec3 vC, vLn, vLv; varying vec2 vM;', vertBegin: 'vC = aCol.rgb; vLn = normal; vM = uv; vLv = (modelViewMatrix * instanceMatrix * vec4(position, 1.0)).xyz;', fragPars: 'uniform float uT; uniform sampler2D uDetail; varying vec3 vC, vLn, vLv; varying vec2 vM;',
      color: 'vec4 dg = texture2D(uDetail, vM / 260.0), dh = texture2D(uDetail, vM / 19.0 + 0.3); diffuseColor.rgb = vC * vC * (0.35 + 0.3 * dg.r);', normal: 'normal = normalize(normal + vec3((dh.gb - 0.5) * 0.12, 0.0) * smoothstep(1500.0, 200.0, length(vLv)));',
      emissive: '{ vec3 v = normalize(-vLv); float f = 1.0 - abs(dot(normalize(normal), v)); float in1 = smoothstep(0.42, 0.62, texture2D(uDetail, vM / 330.0 + v.xy * 0.5).r), in2 = smoothstep(0.35, 0.7, texture2D(uDetail, vec2(vM.x / 26.0, vM.y / 700.0) - v.yx * 0.3).r); vec3 c = vC * vC; totalEmissiveRadiance += c * (0.1 + 1.9 * f * f * f + 0.34 * in1 + 0.3 * in2 + 0.55 * exp(-max(vM.y, 0.0) / 90.0)) + (0.5 + 0.5 * cos(6.28 * (vec3(0.0, 0.33, 0.67) + f * 1.6 + vM.y * 0.004))) * f * f * 0.5; }' })));
  }
  private shard(k: Kit, h: number, r: number, n = 6, lean = 0) { const a = Array.from({ length: n }, (_, i) => { const p = (i / n) * 6.283; return [Math.cos(p) * r * (0.8 + 0.4 * ((i * 7) % 5) / 5), Math.sin(p) * r * (0.8 + 0.4 * ((i * 3) % 5) / 5)] as [number, number]; }), R = (y: number, s: number): Ring => a.map(([x, z]) => [x * s + lean * y, y, z * s] as P3); k.loft([R(-h * 0.12, 0.5), R(h * 0.1, 0.92), R(h * 0.72, 1), R(h, 0.06)], { crease: 0.1 }); }
  private *spires(s: number, _l: number, r: Rng, L: (typeof LOOK)[Theme]): Generator<void> {
    const w = this.track.num(this.track.w, s), cols: Rgb[] = [L.a, L.b, [0.5, 0.25, 1], [0.8, 0.8, 1]];
    for (const sd of [1, -1]) { const k = new Kit(); for (let g = 0; g < 4; g++) { const x = sd * (w + 210 + g * 90 + r.range(0, 160)), z = (g - 1.5) * 330 + r.range(-90, 90), y = -r.range(120, 330), n = this.lite ? 7 : 11; this.on(k, s - z, x, y, () => { for (let i = 0; i < n; i++) { const big = i < 2, h = big ? r.range(420, 820) : r.range(90, 330), a = r.range(0, 6.283); k.mat(cols[(g + (big ? 0 : i)) % 4]!.map((v) => clamp(v * 0.75, 0.02, 1)) as Rgb, K.metal, i); k.at(Math.cos(a) * r.range(0, 60), 0, Math.sin(a) * r.range(0, 60), () => this.shard(k, h, h * r.range(0.075, 0.13), r.int(5, 7)), a, big ? r.range(-0.3, 0.3) : r.range(-1.1, 1.1), big ? r.range(-0.3, 0.3) : r.range(-1.1, 1.1)); } }); this.lump(s - z, x, y + 140, 130); this.lamp(s - z, x, y + 60, 340, [L.a[0] * 1.2, L.a[1] * 1.2, L.a[2] * 1.2]); } yield* this.shut(k, this.glass()); }
  }
  private *tube(s: number, len: number, _r: Rng, L: (typeof LOOK)[Theme]): Generator<void> {
    let k = new Kit(); const a = s - len / 2, n = Math.round(len / 110); for (let i = 0; i <= n; i++) { const q = a + (len * i) / n; k.mat(PALE, K.metal, i); this.hoop(k, q, 170, 16, 12, 34); k.glow(i % 2 ? L.a : L.b, 6); this.hoop(k, q + 8, 169, 6, 2.4, 34); if (i % 6 === 5 || i === n) { yield* this.shut(k, this.mat, q - 200, L.b, 1.3); k = new Kit(); } }
    const f = new Kit(); this.pipe(f, a, a + len, 170, 0, 34, 50, () => { f.glow([1, 1, 1], 1); return true; }); const g = this.keep(f.build()), m = new THREE.Mesh(g, this.film()); this.glow.add(m); yield;
  }
  private filmMat: THREE.Material | null = null;
  /** The glass of a tunnel, as thin as breath. */
  private film() { return (this.filmMat ??= this.keep(new THREE.ShaderMaterial({ ...OVER, uniforms: { ...this.world.pipe.depthUniforms, uT: this.time }, vertexShader: 'varying vec3 vN, vV; varying vec2 vQ; varying vec3 vP; void main() { vQ = uv; vP = position; vec4 v = modelViewMatrix * vec4(position, 1.0); vN = normalMatrix * normal; vV = v.xyz; gl_Position = projectionMatrix * v; }', fragmentShader: `varying vec3 vN, vV, vP; varying vec2 vQ; uniform float uT; uniform vec2 uRes;\n${DEPTH_GLSL}\nvoid main() { ${HID} float f = 1.0 - abs(dot(normalize(vN), normalize(vV))); vec3 c = 0.5 + 0.5 * cos(6.28318 * (vec3(0.0, 0.33, 0.67) + f * 1.4 + dot(vP, vec3(0.0011, 0.0017, 0.0013)) - uT * 0.05)); gl_FragColor = vec4(c * (0.02 + 0.16 * f * f), 0.0); }` }))); }
  private *prisms(s: number, _l: number, r: Rng, L: (typeof LOOK)[Theme]): Generator<void> {
    const k = new Kit(), f = new Kit(), w = this.track.num(this.track.w, s) + 60; for (let i = 0; i < 6; i++) { const q = s + (i - 2.5) * 210; this.on(k, q, 0, 0, () => { k.mat((i % 2 ? L.a : L.b).map((v) => clamp(v * 0.8, 0.03, 1)) as Rgb, K.metal, i); for (const [a, b] of [[[-w, -60, 0], [0, 330, 0]], [[0, 330, 0], [w, -60, 0]], [[w, -60, 0], [-w, -60, 0]]] as [P3, P3][]) k.toward(a, b, (l) => k.lathe([[0, -12], [17, 0], [17, l], [0, l + 12]], 3, { flat: true })); }); }
    // White goes in at the top, and everything comes out.
    this.on(f, s, 0, 0, () => { const sd = r.chance(0.5) ? 1 : -1; for (let i = 0; i < 7; i++) { const y = 330, X = sd * 2600, a = 900 - i * 260, b = 900 - (i + 1) * 260; f.glow([1, 1, 1], 1); f.quad([0, y, 0], [X, a, -420], [X, b, -420], [0, y - 1, 0], [0, i / 7, 1, (i + 1) / 7]); } f.quad([0, 331, 0], [-sd * 2600, 1500, 500], [-sd * 2600, 1460, 500], [0, 329, 0], [0, 2, 1, 2]); }); yield* this.shut(k, this.glass()); const g = this.keep(f.build()); this.glow.add(new THREE.Mesh(g, this.bow())); yield;
  }
  private bowMat: THREE.Material | null = null;
  private bow() { return (this.bowMat ??= this.keep(new THREE.ShaderMaterial({ ...OVER, uniforms: { ...this.world.pipe.depthUniforms, uT: this.time }, vertexShader: 'varying vec2 vQ; void main() { vQ = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: `varying vec2 vQ; uniform vec2 uRes; uniform float uT;\n${DEPTH_GLSL}\nvoid main() { ${HID} float h = vQ.y; vec3 c = h > 1.5 ? vec3(1.6) : clamp(abs(fract(h * 0.83 + vec3(0.0, 0.667, 0.333)) * 6.0 - 3.0) - 1.0, 0.0, 1.0); gl_FragColor = vec4(c * 0.16 * pow(max(0.0, 1.0 - vQ.x), 1.4), 0.0); }` }))); }

  // ------------------------------------------------------------ the clock

  private gearGeo: THREE.InstancedMesh | null = null; private gearN = 0;
  /** One wheel for all of them, a hundred metres across the middle, made as big as is wanted. */
  private gear(f: (t: number, m: THREE.Matrix4) => void) {
    if (!this.gearGeo) {
      const k = new Kit(); const T = 36; k.mat(BRASS, K.metal, 2).at(0, 0, 0, () => { k.lathe([[80, -8], [92, -8], [92, 8], [80, 8], [80, -8]], 72, { crease: 0.2 }); k.mat(COPPER, K.metal, 3).lathe([[0, -13], [17, -13], [19, -10], [19, 10], [17, 13], [0, 13]], 30, { crease: 0.3 }); k.glow([1, 0.7, 0.2], 3).lathe([[21, 8.6], [23, 8.6], [23, 9.4], [21, 9.4]], 40); }); for (let i = 0; i < T; i++) { const a = (i / T) * 6.283; k.mat(BRASS, K.metal, i % 3).at(0, 0, 0, () => k.at(0, 0, 96.5, () => k.loft([[[-5.4, -8, -5], [5.4, -8, -5], [5.4, 8, -5], [-5.4, 8, -5]], [[-2.6, -7, 6], [2.6, -7, 6], [2.6, 7, 6], [-2.6, 7, 6]]], { crease: 0.1 })), a); } for (let i = 0; i < 6; i++) k.mat(BRASS, K.metal, 4).at(0, 0, 0, () => k.loft([[[-6, -4, 16], [6, -4, 16], [6, 4, 16], [-6, 4, 16]], [[-3.6, -3, 50], [3.6, -3, 50], [3.6, 3, 50], [-3.6, 3, 50]], [[-7, -4, 82], [7, -4, 82], [7, 4, 82], [-7, 4, 82]]], { crease: 0.6 }), (i / 6) * 6.283);
      k.bake((_x, y, _z, _a, ny, nz, out) => { const e = 0.22 + 0.2 * Math.abs(ny) + 0.12 * Math.max(0, nz) + y * 0.002; out[0] = e; out[1] = e * 0.75; out[2] = e * 0.4; }); this.gearGeo = this.inst(k.build(), this.mat, 40); this.gearGeo.count = 0; this.gearGeo.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.solid.add(this.gearGeo); this.movers.push({ mesh: this.gearGeo, at: [] }); this.gearSet = this.movers[this.movers.length - 1]!; this.tri += 12e3;
    }
    if (this.gearN < 40) { this.gearSet!.at.push({ m: new THREE.Matrix4(), f }); this.gearGeo.count = ++this.gearN; }
  }
  private gearSet: Mover | null = null;
  private wheel(s: number, x: number, y: number, r: number, speed: number, tilt: THREE.Euler, ph = 0, thick = 1) { const B = stand(this.track, s, x, y, new THREE.Matrix4()).multiply(new THREE.Matrix4().makeRotationFromEuler(tilt)).multiply(new THREE.Matrix4().makeScale(r / 100, (r / 100) * thick, r / 100)); this.gear((t, m) => m.copy(B).multiply(m5.makeRotationY(ph + t * speed))); }
  private *gears(s: number, len: number, r: Rng, L: (typeof LOOK)[Theme]): Generator<void> {
    const w = this.track.num(this.track.w, s), k = new Kit();
    if (len) {
      // Straight through the works, with wheels turning all round.
      const n = Math.round(len / 130); for (let i = 0; i <= n; i++) { const q = s - len / 2 + (len * i) / n; k.mat(BRASS, K.metal, i % 3); this.hoop(k, q, 186, 26, 18, 40); k.glow(L.b, 4); this.hoop(k, q + 10.5, 188, 5, 1.6, 40); if (i < n) for (let j = 0; j < 3; j++) { const a = (j / 3) * 6.283 + i * 0.7, R = 236; this.wheel(q + 65, Math.cos(a) * R, 34 + Math.sin(a) * R, 120, (i + j) % 2 ? 0.5 : -0.5, new THREE.Euler(0, 0, a + Math.PI / 2 - 1.571), i, 0.9); } }
    }
    for (const sd of [1, -1]) { const R = r.range(300, 430), x = sd * (w + R + 90), y = r.range(-60, 160), sp = 0.16 * sd; this.wheel(s, x, y, R, sp, new THREE.Euler(Math.PI / 2, 0, 0), 0, 1.3); const R2 = R * 0.55, a = r.range(0.5, 1.1); this.wheel(s, x + sd * Math.cos(a) * (R + R2 - 10), y + Math.sin(a) * (R + R2 - 10), R2, -sp * (R / R2), new THREE.Euler(Math.PI / 2, 0, 0), 0.05, 1.6); this.wheel(s + 330 * sd, sd * (w + 260), 380, 230, sp * 1.8, new THREE.Euler(0, 0, sd * 1.2), 0, 1.4); this.lump(s, x, y, R * 0.8); this.on(k, s, 0, 0, () => { k.mat(IRON, K.hull, 3).at(x, y, 0, () => { k.lathe([[0, -90], [36, -86], [40, -40], [40, 40], [36, 86], [0, 90]], 20); }, 0, Math.PI / 2); k.mat(IRON, K.hull, 5).box(x, y - R - 220, 0, 90, R + 200, 60, 8); k.box(x, y - R - 250, 0, 300, 40, 260, 8); }); this.lamp(s, x, y, 60, [L.a[0] * 3, L.a[1] * 3, L.a[2] * 3], 1.2); }
    yield* this.shut(k, this.mat, s, [1, 0.72, 0.34], 1.7);
  }
  private *bell(s: number, _l: number, r: Rng, L: (typeof LOOK)[Theme]): Generator<void> {
    const k = new Kit(), w = this.track.num(this.track.w, s), H = 520; this.on(k, s, 0, 0, () => { k.mat(IRON, K.hull, 2); for (const sd of [1, -1]) { k.truss([sd * (w + 70), -80, -60], [sd * (w + 50), H, 0], 34, 6); k.truss([sd * (w + 70), -80, 60], [sd * (w + 50), H, 0], 34, 6); } k.mat(BRASS, K.metal, 1).truss([-(w + 60), H, 0], [w + 60, H, 0], 40, 7); }); this.bells.push(s);
    // A dial, off to one side, that says what time it was when they stopped arguing about the rules.
    const sd = r.chance(0.5) ? 1 : -1, X = sd * (w + 900), R = 420, face = stand(this.track, s, X, 260, new THREE.Matrix4()).multiply(new THREE.Matrix4().makeRotationY(-sd * 0.9)); k.in(face, () => { k.at(0, 0, 0, () => { k.mat(BRASS, K.metal, 2).lathe([[R, -20], [R + 44, -30], [R + 52, 10], [R + 20, 26], [R, 20]], 72, { crease: 0.5 }); k.mat([0.5, 0.47, 0.4], K.tile, 1).lathe([[R, 6], [0, 6.2]], 60); }, 0, Math.PI / 2); for (let i = 0; i < 60; i++) { const a = (i / 60) * 6.283, big = i % 5 === 0; k.glow(big ? L.b : L.a, big ? 4 : 2).at(Math.sin(a) * (R - 40), Math.cos(a) * (R - 40), 9, () => k.box(0, big ? -34 : -14, 0, big ? 13 : 4, big ? 60 : 24, 2), 0, 0, -a); } }); this.lump(s, X, 260, 400); yield* this.shut(k, this.mat, s, [1, 0.72, 0.34], 1.7);
    const h = new Kit(); h.mat(DARK, K.metal, 1); h.box(0, -40, 0, 16, 330, 4, 1); h.mat(BRASS, K.metal, 1).at(0, 0, 0, () => h.lathe([[0, -4], [24, -4], [24, 6], [0, 6]], 24), 0, Math.PI / 2); h.bake((_a, _b, _c, _d, _e, _f, out) => { out[0] = out[1] = out[2] = 0.3; }); const hm = this.inst(h.build(), this.mat, 2); this.solid.add(hm); hm.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.movers.push({ mesh: hm, at: [12, 1].map((slow) => ({ m: new THREE.Matrix4(), f: (t: number, m: THREE.Matrix4) => { m.copy(face).multiply(m5.makeRotationZ(-t * (slow > 1 ? 0.02 : 0.24) - slow)); m.multiply(m5.makeScale(slow > 1 ? 1.5 : 1, slow > 1 ? 0.7 : 1.15, 1).setPosition(0, 0, slow > 1 ? 12 : 17)); } })) });
    const b = new Kit(); b.mat(BRASS, K.metal, 5).at(0, -210, 0, () => b.lathe([[128, 0], [126, 10], [108, 26], [94, 70], [84, 120], [66, 160], [34, 182], [0, 186]], 48)); b.mat(COPPER, K.metal, 2).at(0, -210, 0, () => { b.lathe([[116, 6], [100, 26], [84, 70], [72, 120], [0, 170]].reverse() as [number, number][], 40); b.lathe([[127, 8], [131, 12], [124, 20], [112, 24]], 48); }); b.mat(IRON, K.metal).rod([0, -60, 0], [0, -214, 0], 5, 8); b.ball(0, -218, 0, 22, 16); b.rod([0, -30, 0], [0, 4, 0], 12, 10); b.bake((_x, y, _z, _a, ny, _c, out) => { const e = 0.35 + 0.35 * Math.max(0, -ny) + clamp(-y / 500, 0, 0.4); out[0] = e; out[1] = e * 0.72; out[2] = e * 0.36; }); const bm = this.inst(b.build(), this.mat, 1), base = stand(this.track, s, 0, H - 24, new THREE.Matrix4()); bm.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.solid.add(bm); this.movers.push({ mesh: bm, at: [{ m: new THREE.Matrix4(), f: (t, m) => m.copy(base).multiply(m5.makeRotationZ(0.34 * Math.sin(t * 1.1))) }] }); yield;
  }
  private *pend(s: number, _l: number, r: Rng, L: (typeof LOOK)[Theme]): Generator<void> {
    const w = this.track.num(this.track.w, s), k = new Kit(); for (let i = 0; i < 4; i++) { const q = s + (i - 1.5) * 260; this.on(k, q, 0, 0, () => { k.mat(i % 2 ? BRASS : COPPER, K.metal, i); const R = w + 90, m = 22; for (let j = 0; j < m; j++) { const a = (j / m) * Math.PI, b = ((j + 1) / m) * Math.PI; k.bar([Math.cos(a) * R, -40 + Math.sin(a) * R * 1.15, 0], [Math.cos(b) * R, -40 + Math.sin(b) * R * 1.15, 0], 20, 26); if (j % 3 === 1) k.at(Math.cos(a) * (R + 22), -40 + Math.sin(a) * (R + 22) * 1.15, 0, () => k.box(0, 0, 0, 16, 30, 16, 2), 0, 0, a - 1.571); } k.glow(L.b, 4); for (let j = 1; j < 11; j++) { const a = (j / 11) * Math.PI; k.ball(Math.cos(a) * (R - 13), -40 + Math.sin(a) * (R - 13) * 1.15, 0, 5, 8); } }); this.wheel(q + 130, (i % 2 ? 1 : -1) * (w + 330), r.range(-120, 240), r.range(170, 260), i % 2 ? 0.4 : -0.4, new THREE.Euler(Math.PI / 2, 0, r.range(-0.4, 0.4)), 0, 1.4); } yield* this.shut(k, this.mat, s, [1, 0.72, 0.34], 1.7);
  }

  // ------------------------------------------------------------ the moon

  private *bore(s: number, len: number): Generator<void> {
    const M = this.track.moon!, r = M.r; let k = new Kit(); const a = s - len / 2, n = Math.round(len / 150);
    // The lining, only where there is rock round it.
    for (let i = 0; i <= n; i++) { const q = a + (len * i) / n; place(this.track, q, 0, 0, va); const d = Math.hypot(va.x - M.c[0], va.y - M.c[1], va.z - M.c[2]); if (d > r + 170) continue; k.mat(PALE, K.hull, i); this.hoop(k, q, 172, 34, 20, 30); k.glow(i % 2 ? [0.4, 0.65, 1] : [1, 0.92, 0.7], 5); this.hoop(k, q - 11, 174, 8, 2, 30); if (i < n && d < r) this.pipe(k, q, q + len / n, 192, 0, 26, 75, (_, j) => { if (j % 13 === 3) k.glow([0.5, 0.7, 1], 1.3); else k.mat([0.22, 0.21, 0.2], K.leaf, j + i); return true; }); if (i % 8 === 7) { yield* this.shut(k, this.mat, q - 400, [0.6, 0.75, 1], 1.2); k = new Kit(); } } yield* this.shut(k, this.mat, s, [0.6, 0.75, 1], 1.2);
    // The moon itself.
    const D = this.lite ? 50 : 84, N = 6 * (D + 1) * (D + 1), pos = new Float32Array(N * 3), rng = new Rng(hash32(this.track.seed, 0x300)), holes = Array.from({ length: 60 }, () => { const z = rng.range(-1, 1), p = rng.range(0, 6.283), q = Math.sqrt(1 - z * z); return { x: q * Math.cos(p), y: z, z: q * Math.sin(p), r: 0.035 + 0.22 * rng.next() ** 3.2 }; }), idx: number[] = []; let v = 0;
    const wave = (x: number, y: number, z: number) => Math.sin(x * 5.1 + 1.7) * Math.sin(y * 4.3 + 0.4) * Math.sin(z * 4.7 + 2.2) * 0.034 + Math.sin(x * 13.7 + y * 3) * Math.sin(y * 12.1 + z * 4) * Math.sin(z * 14.9 + x * 2) * 0.011;
    this.moonH = (x, y, z) => { let h = wave(x, y, z); for (const c of holes) { const e = Math.acos(clamp(x * c.x + y * c.y + z * c.z, -1, 1)) / c.r; if (e < 1.7) h += c.r * (e < 1 ? -0.26 + 0.36 * e * e * e : 0.1 * (1 - smoothstep(1, 1.7, e))); } return r * (0.985 + h); };
    for (let f = 0; f < 6; f++) { for (let j = 0; j <= D; j++) { for (let i = 0; i <= D; i++) { const p = Math.tan(((i / D) * 2 - 1) * 0.7854), q = Math.tan(((j / D) * 2 - 1) * 0.7854), c = [[1, q, -p], [-1, q, p], [p, 1, -q], [p, -1, q], [p, q, 1], [-p, q, -1]][f]!, l = Math.hypot(c[0]!, c[1]!, c[2]!), x = c[0]! / l, y = c[1]! / l, z = c[2]! / l, h = this.moonH(x, y, z); pos[v * 3] = M.c[0] + x * h; pos[v * 3 + 1] = M.c[1] + y * h; pos[v * 3 + 2] = M.c[2] + z * h; if (i < D && j < D) idx.push(v, v + 1, v + D + 2, v, v + D + 2, v + D + 1); v++; } if (j % 12 === 11) yield; } }
    const g = this.keep(new THREE.BufferGeometry()); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(idx); yield; g.computeVertexNormals(); g.computeBoundingSphere(); this.tri += idx.length / 3; yield;
    const mat = this.keep(patchLit(new THREE.MeshStandardMaterial({ roughness: 0.96, metalness: 0 }), this.world.lit, { key: 'prix-moon', uniforms: { uDetail: { value: this.world.tex.detail }, uP: { value: M.path.map((p) => new THREE.Vector3(...p)) }, uC: { value: new THREE.Vector3(...M.c) } }, vertPars: 'varying vec3 vL, vLn;', vertBegin: 'vL = position; vLn = normal;', fragPars: 'uniform sampler2D uDetail; uniform vec3 uP[9], uC; uniform mat4 modelViewMatrix; varying vec3 vL, vLn; vec3 gB; vec4 tri(float s, vec3 w) { return texture2D(uDetail, vL.yz / s) * w.x + texture2D(uDetail, vL.xz / s) * w.y + texture2D(uDetail, vL.xy / s) * w.z; }',
      color: '{ float hole = 1e9; for (int i = 0; i < 8; i++) { vec3 ab = uP[i + 1] - uP[i]; hole = min(hole, distance(vL, uP[i] + ab * clamp(dot(vL - uP[i], ab) / dot(ab, ab), 0.0, 1.0))); } if (hole < 204.0) discard; vec3 n = normalize(vLn), w = pow(abs(n), vec3(4.0)); w /= w.x + w.y + w.z; vec4 a = tri(23.0, w), b = tri(140.0, w), c = tri(900.0, w); float d = length(vViewPosition), f0 = 1.0 - smoothstep(300.0, 1600.0, d), up = dot(n, normalize(vL - uC)); float v = 0.45 + 0.75 * c.r + (b.r - 0.5) * 0.6 + (a.r - 0.5) * 0.7 * f0; gB = vec3(0.0, a.gb - 0.5) * w.x * f0 + vec3(b.g - 0.5, 0.0, b.b - 0.5) * 0.9 + vec3(c.gb - 0.5, 0.0) * 0.7; diffuseColor.rgb = mix(vec3(0.17, 0.165, 0.16), vec3(0.34, 0.335, 0.33), smoothstep(0.86, 1.0, up)) * v; }', normal: 'normal = normalize(mat3(modelViewMatrix) * normalize(normalize(vLn) - gB * 0.9));',
      emissive: 'totalEmissiveRadiance += diffuseColor.rgb * vec3(0.11, 0.13, 0.19);' })); const mesh = new THREE.Mesh(g, mat); this.solid.add(mesh); yield;
  }
  private moonH: ((x: number, y: number, z: number) => number) | null = null;
  /** Metres from the middle of the moon to its ground, that way, or nothing if there is no moon. */
  ground(x: number, y: number, z: number) { return this.moonH ? this.moonH(x, y, z) : 0; }
  private *domes(s: number, _l: number, r: Rng, L: (typeof LOOK)[Theme]): Generator<void> {
    const M = this.track.moon!, k = new Kit(); for (let i = 0; i < 14; i++) { place(this.track, s + r.range(-900, 900), r.range(-620, 620), 0, va); const x = va.x - M.c[0], y = va.y - M.c[1], z = va.z - M.c[2], l = Math.hypot(x, y, z) || 1, h = this.ground(x / l, y / l, z / l), n = new THREE.Vector3(x / l, y / l, z / l), q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), n), p = new THREE.Vector3(...M.c).addScaledVector(n, h - 6), R = r.range(26, 74); if (l - h < R + 70 && this.track.nearest(p.x, p.y, p.z).d < R + 240) continue; k.in(new THREE.Matrix4().compose(p, q, s1), () => { if (i % 4 === 3) { k.mat(PALE, K.metal, i).rod([0, 0, 0], [0, 110, 0], 4, 8); k.at(0, 110, 0, () => k.lathe([[2, 0], [40, 18], [56, 40], [54, 41], [38, 20], [0, 4]], 26), 0, 0.8); k.glow([1, 0.2, 0.1], 8).ball(0, 118, 0, 3, 8); return; } k.mat(PALE, K.hull, i).lathe([[R * 1.12, 0], [R * 1.12, 9], [R, 14]], 28); k.mat(SLATE, K.windows, i).lathe([[R, 14], [R * 0.96, R * 0.3], [R * 0.8, R * 0.62]], 28); k.mat(PALE, K.hull, i + 3).lathe([[R * 0.8, R * 0.62], [R * 0.5, R * 0.88], [0, R]], 28); k.glow(i % 2 ? L.a : L.b, 5).lathe([[R * 1.13, 6], [R * 1.13, 8]], 28); k.mat(PALE, K.hull, 1).box(R * 1.2, 0, 0, R * 0.8, 14, 16, 3); }); } yield* this.shut(k, this.mat, s, [0.7, 0.8, 1], 1.4);
  }
  private *posts(s: number, _l: number, _r: Rng, L: (typeof LOOK)[Theme]): Generator<void> {
    const k = new Kit(); for (let i = 0; i < 7; i++) { const q = s + (i - 3) * 240, w = this.track.num(this.track.w, q) + 56; for (const sd of [1, -1]) { this.on(k, q, sd * w, 0, () => { k.mat(PALE, K.hull, i).lathe([[14, -120], [10, -40], [7, 60], [5, 200], [0, 214]], 12); k.at(0, 150, 0, () => { k.mat(PALE, K.metal, 1).lathe([[3, 0], [26, 8], [40, 24], [38, 25], [24, 11], [0, 3]], 24); }, 0, 0, sd * 1.2); k.glow(L.b, 6).lathe([[8, 40], [8.4, 48]], 12); k.mat(PALE, K.metal, 2).bar([0, -60, 0], [-sd * 40, -30, 0], 6); }); this.lamp(q, sd * w, 216, 26, [L.a[0] * 4 + 0.6, L.a[1] * 4 + 0.6, L.a[2] * 4 + 0.6], 2 + i / 7); } } yield* this.shut(k, this.mat, s, [0.7, 0.8, 1], 1.5);
  }

  // ------------------------------------------------------------ along the whole of it

  /** A gate now and then, the same shape everywhere, so that something always goes by close. */
  private *arches(): Generator<void> {
    const t = this.track, at: number[] = []; for (let s = 1100; s < t.L - 1300; s += 640) { const q = t.kind(s); if (q & (Z.tunnel | Z.gap)) continue; if (Math.abs(t.ahead(s, this.middle)) < 460) continue; at.push(s); }
    const k = new Kit(), W = 1; k.mat(SLATE, K.hull, 2); for (const sd of [1, -1]) { k.loft([[[sd * 152, -34, 14], [sd * 172, -34, 10], [sd * 172, -34, -10], [sd * 152, -34, -14]], [[sd * 160, 90, 10], [sd * 182, 96, 7], [sd * 182, 96, -7], [sd * 160, 90, -10]], [[sd * 118, 176, 8], [sd * 130, 194, 6], [sd * 130, 194, -6], [sd * 118, 176, -8]], [[0, 206, 6], [0, 222, 5], [0, 222, -5], [0, 206, -6]]], { crease: 0.5 }); } k.glow([1, 1, 1], 3.4); for (const sd of [1, -1]) for (const z of [11, -11.5]) { k.bar([sd * 156, 0, z], [sd * 162, 88, z], 2.4, 0.6); k.bar([sd * 160, 92, z * 0.9], [sd * 122, 176, z * 0.8], 2.4, 0.6); k.bar([sd * 118, 180, z * 0.75], [sd * 4, 208, z * 0.6], 2.4, 0.6); } void W;
    // The lamps on it take the colour of wherever it stands.
    const by = new Map<number, number[]>(); for (const s of at) { const l = t.look[t.i(s)]!; (by.get(l) ?? by.set(l, []).get(l)!).push(s); }
    for (const [l, list] of by) { const L = LOOK[THEMES[l]!], q = new Kit(); q.merge(k, m4.identity()); for (let i = 0; i < q.nv; i++) if (q.col[i * 4 + 3] === K.lamp) { const c = L.b, e = (v: number) => Math.round(Math.sqrt(clamp((v * 3.6) / 40, 0, 1)) * 255); q.lit[i * 4] = e(c[0]); q.lit[i * 4 + 1] = e(c[1]); q.lit[i * 4 + 2] = e(c[2]); } else { q.lit[i * 4] = q.lit[i * 4 + 1] = q.lit[i * 4 + 2] = 14; } const m = this.inst(q.build(), this.mat, list.length); list.forEach((s, i) => { const w = t.num(t.w, s) / 128; m.setMatrixAt(i, stand(t, s, 0, 0, m4).multiply(m5.makeScale(w, 1, 1))); }); this.solid.add(m); this.tri += (q.ni / 3) * list.length; yield; }
  }
  /** What swings across the road, each on its own frame, with a mark on the deck where it is. */
  private *swings(): Generator<void> {
    const t = this.track, by = new Map<Theme, Hazard[]>(); for (const h of t.hazards) (by.get(h.look) ?? by.set(h.look, []).get(h.look)!).push(h); if (!t.hazards.length) return; const k = new Kit();
    for (const h of t.hazards) { const w = t.num(t.w, h.s) + 34, L = LOOK[h.look]; this.on(k, h.s, 0, 0, () => { for (const sd of [1, -1]) { k.mat(IRON, K.hull, 3).loft([[[sd * w, -30, 24], [sd * (w + 26), -30, 20], [sd * (w + 26), -30, -20], [sd * w, -30, -24]], [[sd * (w - 30), 430, 10], [sd * (w - 14), 440, 9], [sd * (w - 14), 440, -9], [sd * (w - 30), 430, -10]]], { crease: 0.3 }); k.glow([1, 0.25, 0.08], 4).bar([sd * (w + 5), -10, 24.4], [sd * (w - 22), 330, 15.6], 2.6, 0.8); } k.mat(IRON, K.hull, 5).box(0, 424, 0, w * 2 - 20, 24, 26, 3); k.glow(L.a, 4).box(0, 420, 0, 60, 3, 12); }); } yield* this.shut(k, this.mat, t.hazards[0]!.s, [1, 0.7, 0.5], 0);
    for (const [look, list] of by) {
      const b = new Kit(); if (look === 'ember') { b.mat(IRON, K.hull, 2).lathe([[0, -34], [20, -31], [27, -20], [31, 14], [34, 18], [34, 23], [28, 23], [27, 10]], 26); b.glow([1, 0.34, 0.05], 7).lathe([[28, 15], [0, 15.4]], 26); } else if (look === 'scrap') { b.mat([0.5, 0.05, 0.03], K.box, 2).box(0, -28, 0, 56, 26, 30, 0.6); b.mat(CARGO[1]!, K.box, 5).box(0, -2, 0, 56, 26, 30, 0.6); b.mat(IRON, K.metal).truss([0, 24, 0], [0, 50, 0], 20, 2); } else if (look === 'clock') { b.mat(BRASS, K.metal, 2).at(0, 0, 0, () => b.lathe([[0, -9], [28, -7], [34, 0], [28, 7], [0, 9]], 44), 0, Math.PI / 2); b.glow([1, 0.7, 0.2], 4).at(0, 0, 0, () => b.lathe([[20, -9], [22, -9], [22, 9], [20, 9]], 40), 0, Math.PI / 2); } else if (look === 'moon') { b.mat([0.3, 0.29, 0.28], K.leaf, 2).ball(0, 0, 0, 31, 14, 28); b.mat(IRON, K.metal).at(0, 0, 0, () => b.lathe([[31, -3], [34, -3], [34, 3], [31, 3]], 24), 0, Math.PI / 2); } else { b.mat([0.8, 0.12, 0.5], K.metal, 1); b.at(0, 34, 0, () => this.shard(b, 74, 24, 6), 0, Math.PI); }
      if (look !== 'glass') b.bake((_x, _y, _z, nx, ny, nz, out) => { const e = 0.3 + 0.3 * Math.max(0, ny) + 0.2 * Math.max(0, nz) + 0.1 * Math.abs(nx); out[0] = e; out[1] = e * 0.85; out[2] = e * 0.7; }); const mesh = this.inst(b.build(), look === 'glass' ? this.glass() : this.mat, list.length); mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.solid.add(mesh);
      const q = new Kit(); q.mat(IRON, K.metal, 1).rod([0, 0, 0], [0, 1, 0], 2.6, 7); const rod = this.inst(q.build(), this.mat, list.length); rod.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.solid.add(rod); this.bobs.push({ mesh, rod, list }); yield;
    }
    const g = this.keep(new THREE.PlaneGeometry(1, 1)); g.rotateX(-Math.PI / 2); const m = this.keep(new THREE.ShaderMaterial({ ...OVER, uniforms: { ...this.world.pipe.depthUniforms, uT: this.time }, vertexShader: 'varying vec2 vQ; void main() { vQ = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }', fragmentShader: `varying vec2 vQ; uniform vec2 uRes; uniform float uT;\n${DEPTH_GLSL}\nvoid main() { if (viewDepth(gl_FragCoord.xy / uRes) < 0.99 / gl_FragCoord.w) discard; float x = abs(vQ.x), y = abs(vQ.y), z = step(0.5, fract(vQ.y * 5.0 + uT * 2.0)); gl_FragColor = vec4(vec3(1.0, 0.12, 0.05) * (z * 0.5 * (1.0 - x * x) + smoothstep(0.88, 0.95, x) * 2.4) * smoothstep(1.0, 0.5, y), 0.0); }` })); this.shade = new THREE.InstancedMesh(g, m, t.hazards.length); this.shade.frustumCulled = false; this.keep(this.shade); this.glow.add(this.shade);
  }
  /** Those who came by boat, and brought lunch. */
  private *boats(): Generator<void> {
    const t = this.track, r = new Rng(hash32(t.seed, 0xb0a7)), n = this.lite ? 26 : 46;
    for (let c = 0; c < 2; c++) {
      const k = new Kit(), col: Rgb = c ? [0.5, 0.46, 0.38] : [0.3, 0.07, 0.06], L = 42 + c * 16; const hull = (y: number, f: number): Ring => Array.from({ length: 16 }, (_, i) => { const a = (i / 16) * 6.283, z = -Math.sin(a), w = Math.cos(a); return [w * (12 + c * 3) * f * Math.pow(Math.max(0.0001, 1 - Math.max(0, -z) ** 3), 0.5), y, z * L * f] as P3; }); k.mat(col, K.hull, 2).loft([hull(-9, 0.35), hull(-6, 0.75), hull(0, 1), hull(3, 1.02)], { crease: 0.7 }); k.mat([0.24, 0.13, 0.06], K.leaf, 1).box(0, 2.6, 0, 18, 0.6, L * 1.4); k.mat(PALE, K.windows, 4).box(0, 3, L * 0.3, 14, 8, L * 0.7, 1); k.mat(col, K.hull, 5).box(0, 11, L * 0.3, 17, 1.2, L * 0.8, 0.4); if (c) k.mat(PALE, K.windows, 6).box(0, 12, L * 0.36, 10, 6, L * 0.4, 1);
      k.mat(IRON, K.metal); k.rod([0, 3, -L * 0.6], [0, 34, -L * 0.5], 0.7, 6); k.rod([0, 10, L * 0.7], [0, 30, L * 0.75], 0.7, 6); for (let i = 0; i <= 16; i++) { const u = i / 16; k.glow(i % 3 ? [1, 0.7, 0.35] : i % 2 ? [1, 0.25, 0.35] : [0.4, 0.8, 1], 9).ball(0, 34 - 4 * u - Math.sin(u * Math.PI) * 9, lerp(-L * 0.5, L * 0.75, u), 0.95, 6); } for (let i = 0; i < 26; i++) { const a = r.range(-7, 7), z = r.range(-L * 0.7, -L * 0.1); k.mat(r.pick([[0.5, 0.1, 0.1], [0.1, 0.2, 0.5], [0.6, 0.5, 0.2], [0.6, 0.6, 0.6]] as Rgb[]), K.metal, i).box(a, 3.2, z, 0.9, 1.5, 0.7); k.ball(a, 5.1, z, 0.35, 6); } k.glow([1, 0.5, 0.2], 10, K.engine).at(0, -1, L * 0.99, () => k.lathe([[3, 0], [0, 0.1]], 12), 0, Math.PI / 2);
      k.bake((_x, y, _z, _a, ny, _c, out) => { const e = 0.12 + (y > 2 ? 0.7 : 0.1) * Math.max(0.15, ny); out[0] = e; out[1] = e * 0.75; out[2] = e * 0.5; }); const m = this.inst(k.build(), this.mat, n >> 1), at: Mover['at'] = []; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.tri += (k.ni / 3) * (n >> 1);
      for (let i = 0; i < n >> 1; i++) { let B = new THREE.Matrix4(); for (let q = 0; q < 12; q++) { const home = i % 3 === 0, s = home ? r.range(-1700, 1500) : r.range(1500, t.L - 1500), sd = r.chance(0.5) ? 1 : -1, x = sd * (t.num(t.w, s) + (home && s > -1250 && s < 820 ? 250 : 70) + r.range(20, 210)), y = r.range(-60, 190); B = stand(t, s, x, y, new THREE.Matrix4()).multiply(new THREE.Matrix4().makeRotationY(r.range(-0.5, 0.5) + (r.chance(0.4) ? 3.14 : 0))); va.setFromMatrixPosition(B); if (t.nearest(va.x, va.y, va.z).d > t.num(t.w, s) + 60 && !this.lumps.some((l) => Math.hypot(l.x - va.x, l.y - va.y, l.z - va.z) < l.r + 90)) break; } const p = r.range(0, 6); at.push({ m: B, f: (tt, mm) => { mm.copy(B).multiply(m5.makeRotationZ(0.07 * Math.sin(tt * 0.8 + p))); const e = mm.elements; e[13]! += Math.sin(tt * 0.5 + p) * 5; } }); this.lamps.push({ p: V().setFromMatrixPosition(B), s: 60, c: [1.5, 0.9, 0.42], b: 0 }); }
      this.solid.add(m); this.movers.push({ mesh: m, at }); yield;
    }
  }

  // ------------------------------------------------------------ every frame

  update(time: number, raceT: number, hazards: boolean) {
    this.time.value = time % 3600; const G = this.glints; G.reset(); for (const l of this.lamps) G.add(l.p.x, l.p.y, l.p.z, l.s, l.c[0], l.c[1], l.c[2], l.b);
    // Five amber, and then all of them green.
    for (let i = 0; i < 5; i++) { place(this.track, 53, (i - 2) * 30, 163, va); const on = this.lights > i, g = this.go > 0; G.add(va.x, va.y, va.z, g || on ? 34 : 9, g ? 0.4 : on ? 7 : 0.5, g ? 7 : on ? 2.2 : 0.12, g ? 1.5 : 0.1); }
    for (const v of this.vents) G.add(v.p.x, v.p.y, v.p.z, v.r * (3.2 + 0.5 * Math.sin(time * 7 + v.p.x)), 2.6, 0.75, 0.12); G.flush();
    for (const m of this.movers) { for (let i = 0; i < m.at.length; i++) { m.at[i]!.f(time, m4); m.mesh.setMatrixAt(i, m4); } m.mesh.instanceMatrix.needsUpdate = true; }
    let n = 0; for (const b of this.bobs) { for (let i = 0; i < b.list.length; i++) { const h = b.list[i]!, x = hazards ? swing(h, raceT) : 9e5, P = 424, y = 62, a = Math.atan2(x, P - y), l = Math.hypot(x, P - y); stand(this.track, h.s, x, y, m4); m4.multiply(m5.makeRotationZ(a)); if (!hazards) m4.makeScale(0, 0, 0); b.mesh.setMatrixAt(i, m4); stand(this.track, h.s, 0, P, m4); m4.multiply(m5.makeRotationZ(a)).multiply(m5.makeScale(1, hazards ? -l : -40, 1)); b.rod.setMatrixAt(i, m4); if (hazards) { stand(this.track, h.s, x, 1.6, m4); m4.multiply(m5.makeScale(h.hw * 2, 1, 150)); } else m4.makeScale(0, 0, 0); this.shade.setMatrixAt(n++, m4); } b.mesh.instanceMatrix.needsUpdate = b.rod.instanceMatrix.needsUpdate = true; } if (n) this.shade.instanceMatrix.needsUpdate = true;
  }
  dispose() { this.solid.removeFromParent(); this.glow.removeFromParent(); for (const b of this.bin) b.dispose(); this.bin = []; void this.lightAt; }
}
export type { SetKind };

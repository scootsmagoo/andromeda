import * as THREE from 'three';
import { TAU, clamp, smoothstep } from '../../core/math';
import { Noise } from '../../core/noise';
import { Rng, hash32 } from '../../core/rng';
import { spend } from '../../core/spare';
import { sdfMesh, smin } from '../life-mesh';
import { makeLit } from '../lit';
import { Glints, K, Kit, hullMaterial, hullUniforms, livery } from '../stationkit';
import type { BeltField } from './belt-field';
import { blazeMesh, rockMaterial } from './belt-look';
import { CORE, HOLLOW, across, dig, type Near, type P, type Route } from './belt-route';
import { grow, plan, type Shape } from './belt-shape';

/** Metal inside a mountain: lit by the nearest lamps on the wall, the furnace, and whatever the ship points at it. */
const BULBS = 6;
export function lampLit(m: THREE.MeshStandardMaterial, u: Record<string, THREE.IUniform>) {
  const go = m.onBeforeCompile, key = m.customProgramCacheKey(); m.customProgramCacheKey = () => `${key}-belt-lamps`; m.onBeforeCompile = (s, r) => {
    go.call(m, s, r); Object.assign(s.uniforms, u); s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform vec4 uBulb[${BULBS}], uHead; uniform vec3 uBulbC[${BULBS}], uHeadD, uLampK;`).replace('#include <opaque_fragment>', `{ vec3 at = -vViewPosition, sum = vec3(0.02, 0.013, 0.01); for (int i = 0; i < ${BULBS}; i++) { vec3 d = uBulb[i].xyz - at; float l = length(d); sum += uBulbC[i] * uLampK * (0.22 + 0.78 * max(0.0, dot(normal, d / max(l, 0.1)))) / (1.0 + l * l / (uBulb[i].w * uBulb[i].w)); }
      vec3 a = at - uHead.xyz; float l = length(a); a /= max(l, 0.1); sum += vec3(1.0, 0.95, 0.85) * uHead.w * smoothstep(0.84, 0.985, dot(a, uHeadD)) * (0.3 + 0.7 * max(0.0, -dot(normal, a))) / (1.0 + l * l * 0.00004); outgoingLight += (diffuseColor.rgb * 1.2 + 0.01) * sum; }\n#include <opaque_fragment>`);
  }; return m;
}
type V3 = THREE.Vector3; type Rgb = [number, number, number];
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Z = V(0, 0, 1);
/** A girder across a tunnel, turning or not: `arms` of them, all through the middle, or `off` to one side. */
export interface Bar { on: Route; s: number; a: number; spin: number; arms: number; off: number }
/** Two plates that shut like a mouth and open again. */
export interface Jaw { on: Route; s: number; a: number; beat: number; ph: number; /** Half the gap now, metres. */ open: number }
/** Somewhere to put a gun or a clamp: a place, and which way is out from the wall. */
export interface Seat { at: V3; up: V3; s: number; core: boolean }
const BAR = 9, FURNACE = 135;

/** The mountain with a town in it. Points are metres from the middle of the mountain, system axes: it does not turn. */
export class Hollow {
  way!: Route; back!: Route; private gash!: P; private edge!: P; private rim!: P; ready = false; dug = false; split = false;
  readonly bars: Bar[] = []; readonly jaws: Jaw[] = []; readonly guns: Seat[] = []; readonly clamps: Seat[] = []; readonly mouth = V(); readonly door = V(); readonly outWay = V(); readonly inWay = V();
  private skin!: Shape; private broken: Shape | null = null; private work: Generator<void> | null; private crack: Generator<void> | null = null; private trash: { dispose(): void }[] = [];
  readonly group = new THREE.Group(); private inner = new THREE.Group(); private fx = new THREE.Group(); private outer: THREE.Mesh | null = null; private outer2: THREE.Mesh | null = null;
  private lit = makeLit(); private matOut; private matIn; private matCore; private iron; private hu; private lamps: Glints; private bulbs: { p: V3; c: Rgb; r: number; blink: number; core: boolean }[] = [];
  private girders!: THREE.InstancedMesh; private plates!: THREE.InstancedMesh; gunMesh!: THREE.InstancedMesh; clampMesh!: THREE.InstancedMesh; private blaze; private hot = { value: 0 }; private heart!: THREE.Mesh; private coreU; private outU;
  /** Not lit any more: the furnace is out. */ cold = false; /** Swinging red lamps, 0 to 1. */ alarm = 0; private noise: Noise;
  private bulb = { value: Array.from({ length: BULBS }, () => new THREE.Vector4(0, 0, 0, 1)) }; private bulbC = { value: Array.from({ length: BULBS }, () => V()) }; private close: { p: V3; c: Rgb; d: number }[] = [];
  constructor(private f: BeltField, readonly at: V3, readonly seed: number, split: boolean) {
    const w = f.w, u = f.u, own = () => ({ uHole: { value: [new THREE.Vector4(), new THREE.Vector4()] }, uHoleD: { value: [V(0, 1, 0), V(0, 1, 0)] } }); this.split = split; this.noise = new Noise(seed ^ 0x9);
    this.lit.uSunE.value.setRGB(0, 0, 0); this.lit.uStarAmb.value.setRGB(0.1, 0.066, 0.05); this.lit.uPC.value.set(0, -1e9, 0);
    this.outU = own(); this.coreU = own(); this.matOut = rockMaterial(w.lit, { ...u, ...this.outU }, f.plain, true); this.matIn = rockMaterial(this.lit, u, f.plain); this.matCore = rockMaterial(this.lit, { ...u, ...this.coreU }, f.plain, true);
    this.hu = hullUniforms(w.tex.detail, livery(null), null); this.hu.uTime = u.uClock; this.iron = lampLit(hullMaterial(this.lit, this.hu, 'station'), { uBulb: this.bulb, uBulbC: this.bulbC, uHead: u.uHead, uHeadD: u.uHeadD, uLampK: u.uLampK }); this.trash.push(this.matOut, this.matIn, this.matCore, this.iron);
    this.lamps = new Glints(190, w.pipe.depthUniforms, u.uClock); this.blaze = blazeMesh(w, { uClock: u.uClock, uHot: this.hot }); this.fx.add(this.lamps.mesh, this.blaze); this.trash.push(this.lamps, this.blaze.geometry, this.blaze.material as THREE.Material);
    this.group.position.copy(at); this.fx.position.copy(at); this.group.add(this.inner); f.scene.add(this.group); f.fx.add(this.fx); this.inner.visible = false; f.loom.push({ p: at, r: HOLLOW * 0.94 }); this.work = this.build();
  }
  /** Puts one of a thing in the belt's rock shader, which wants to know where each rock is. */
  private rock(g: THREE.BufferGeometry, m: THREE.Material, size = 1) {
    const a = (k: string, v: number[]) => { if (!g.getAttribute(k)) g.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(v), v.length)); };
    const q = new THREE.InstancedBufferGeometry(); q.index = g.index; for (const k of Object.keys(g.attributes)) q.setAttribute(k, g.getAttribute(k)); q.instanceCount = 1; g = q; a('aP', [0, 0, 0, size]); a('aS', [0, 0, 0, 0]); a('aM', [0.37, 0, 0, 0]); if (!g.getAttribute('aLamp')) q.setAttribute('aLamp', new THREE.InstancedBufferAttribute(new Float32Array(3), 3));
    const mesh = new THREE.Mesh(q, m); mesh.frustumCulled = false; this.trash.push(q); return mesh;
  }
  private *build(): Generator<void> {
    const f = this.f, r = new Rng(this.seed), pl = plan(f.kind, hash32(this.seed, 5), 1);
    this.skin = yield* grow(pl, true, [f.plain ? 0.06 : 0.042]); this.outer = this.rock(this.skin.lods[0]!, this.matOut, HOLLOW); this.trash.push(this.skin); this.outer.visible = false; this.group.add(this.outer);
    const far = (d: P) => { let t = 1.4; for (let i = 0; i < 60; i++) { const g = this.skin.at(d.x * t, d.y * t, d.z * t); if (g < 0.002) break; t -= Math.max(g * 0.7, 0.002); } return t * HOLLOW; };
    const h = dig(this.seed, far); this.way = h.way; this.back = h.back; this.gash = h.gash; this.edge = h.edge; this.rim = across(h.gash)[1]; yield;
    // Where the tunnels cut the outside, and where they come into the chamber.
    const cut = (R: Route, i: number) => { let s = 0; const p = V(); for (; s < 1200; s += 10) { R.at(s, p); if (this.skin.at(p.x / HOLLOW, p.y / HOLLOW, p.z / HOLLOW) < 0) break; } R.at(s, p); this.outU.uHole.value[i]!.set(p.x, p.y, p.z, R.wide(s) * 0.99); this.outU.uHoleD.value[i]!.copy(R.dir(s, V()) as V3); (i ? this.door : this.mouth).copy(p); if (i) (R.dir(s, this.outWay) as V3).negate(); else R.dir(s, this.inWay); for (s = R.length; s > 0; s -= 10) { R.at(s, p); if (p.length() > CORE * 0.97) break; } this.coreU.uHole.value[i]!.set(p.x, p.y, p.z, R.wide(s) * 1.0); this.coreU.uHoleD.value[i]!.copy(R.dir(s, V()) as V3); };
    cut(this.way, 0); cut(this.back, 1); this.outer.visible = !this.split; this.dug = true; yield;
    this.furnish(r); yield;
    for (const [R, n] of [[this.way, 0], [this.back, 1]] as const) this.inner.add(this.rock(yield* this.pipe(R, n), this.matIn));
    this.inner.add(this.rock(yield* this.cave(r), this.matCore)); yield* this.town(r); yield;
    if (this.split) { yield* this.cleave(); this.rend(); }
    this.ready = true;
  }
  /** What is in the way, and what shoots. */
  private furnish(r: Rng) {
    const W = this.way, L = W.length, B = this.back.length, k = L / 12320;
    const seat = (R: Route, s: number, a: number, core = false) => { const p = V(), c = V(); R.side(s, a, R.wide(s) * 0.86, p); R.at(s, c); this.guns.push({ at: p, up: c.sub(p).normalize(), s, core }); };
    for (const [s, n] of [[1500 * k, 1], [2300 * k, 2], [3350 * k, 1], [L * 0.36 - 160, 3], [L * 0.36 + 170, 2], [6000 * k, 2], [7300 * k, 2], [L * 0.7 - 140, 3], [L * 0.7 + 200, 2], [10500 * k, 2]] as const) { const a = r.range(0, TAU); for (let i = 0; i < n; i++) seat(W, s + i * 60, a + (i * TAU) / n + r.range(-0.3, 0.3)); }
    for (const t of [1900, 2800, 5400, 6500, 9900]) this.bars.push({ on: W, s: t * k, a: r.range(0, TAU), spin: 0, arms: 1, off: r.range(-45, 45) }, { on: W, s: t * k + 130, a: r.range(0, TAU), spin: 0, arms: 1, off: r.range(-60, 60) });
    for (const [s, n] of [[3800, 2], [7900, 3], [11100, 2]] as const) this.bars.push({ on: W, s: s * k, a: r.range(0, TAU), spin: r.chance(0.5) ? 0.55 : -0.55, arms: n, off: 0 });
    for (const [s, b] of [[5000, 5.2], [6900, 4.6], [7000, 4.6], [10200, 4]] as const) this.jaws.push({ on: W, s: s * k, a: r.range(0, TAU), beat: b, ph: r.next(), open: 99 });
    for (let i = 0; i < 5; i++) this.bars.push({ on: this.back, s: B * (0.16 + 0.15 * i), a: r.range(0, TAU), spin: i % 2 ? 0.4 : 0, arms: 1, off: i % 2 ? 0 : r.range(-60, 60) });
    // Five clamps hold the furnace up, spread as evenly as five can be.
    const five = (t: number) => [0, 1, 2, 3, 4].map((i) => { const y = 0.75 - i * 0.375, a = i * 2.4 + t, q = Math.sqrt(1 - y * y); return V(Math.cos(a) * q, y, Math.sin(a) * q); }), doors = this.coreU.uHole.value.map((h) => V(h.x, h.y, h.z).normalize()), room = (t: number) => Math.min(...five(t).map((d) => Math.min(...doors.map((e) => d.angleTo(e))))); let turn = 0; for (let t = 0; t < TAU; t += 0.1) if (room(t) > room(turn)) turn = t;
    for (const d of five(turn)) { this.clamps.push({ at: d.clone().multiplyScalar(395), up: d, s: 0, core: true }); }
    const ends = [this.coreU.uHole.value[0]!, this.coreU.uHole.value[1]!]; for (let i = 0, j = 0; i < 6 && j < 60; j++) { const z = r.range(-0.9, 0.9), a = r.range(0, TAU), q = Math.sqrt(1 - z * z), d = V(Math.cos(a) * q, z, Math.sin(a) * q), p = d.clone().multiplyScalar(CORE * 0.93); if (ends.some((e) => p.distanceTo(V(e.x, e.y, e.z)) < 420) || this.guns.some((g) => g.core && g.at.distanceTo(p) < 480)) continue; this.guns.push({ at: p, up: d.negate(), s: 1e5, core: true }); i++; }
  }
  /** The wall of a tunnel, with the light of its lamps painted on. */
  private *pipe(R: Route, which: number): Generator<void, THREE.BufferGeometry> {
    const step = 27, A = 40, n = Math.round(R.length / step), pos: number[] = [], info: number[] = [], idx: number[] = [], p = V(), N = this.noise, lights: { p: V3; c: Rgb; s: number }[] = [];
    const tint = (s: number): Rgb => { const k = s / R.length; return which ? [1, 0.36, 0.1] : k < 0.34 ? [1, 0.6, 0.26] : k < 0.38 ? [0.35, 0.75, 1] : k < 0.68 ? [1, 0.2, 0.08] : k < 0.73 ? [0.35, 0.75, 1] : [1, 0.5, 0.18]; };
    for (let s = 260, i = 0; s < R.length - 60; s += 230, i++) { const a = i * 2.2 + which, q = V(); R.side(s, a, R.wide(s) * 0.82, q); lights.push({ p: q, c: tint(s), s }); this.bulbs.push({ p: q, c: tint(s), r: 15, blink: i % 7 === 3 ? 0.4 : 0, core: false }); this.hoops.push({ on: R, s, a }); }
    const from = Math.floor(400 / step); for (let i = from; i <= n; i++) { const s = i * step, w = R.wide(s); for (let k = 0; k <= A; k++) { const a = (k / A) * TAU, ca = Math.cos(a), sa = Math.sin(a), sharp = 1 - Math.abs(N.get(ca * 2.2 + 9, sa * 2.2, s * 0.011)) * 2, b = 1 + 0.12 * N.get(ca * 1.7 + s * 0.004, sa * 1.7, s * 0.007) - 0.12 * sharp * sharp * (sharp > 0 ? 1 : 0) + 0.06 + 0.07 * N.get(ca * 4 + 3, sa * 4, s * 0.02); R.side(s, a, w * Math.max(0.92, b), p); pos.push(p.x, p.y, p.z); info.push(clamp(0.7 + (1 - b) * 3, 0.25, 1), 0); } if (i % 6 === 0) yield; }
    for (let i = 0; i < n - from; i++) for (let k = 0; k < A; k++) { const o = i * (A + 1) + k, q = o + A + 1; idx.push(o, o + 1, q, o + 1, q + 1, q); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aInfo', new THREE.Float32BufferAttribute(info, 2)); g.setIndex(idx); g.computeVertexNormals();
    // Inside out: the ground is on the far side of it.
    const nn = g.getAttribute('normal') as THREE.BufferAttribute, m = Math.floor((n - from) / 2) * (A + 1), c = R.at((Math.floor((n - from) / 2) + from) * step, V()) as V3; if (V(nn.getX(m), nn.getY(m), nn.getZ(m)).dot(c.sub(V(pos[m * 3], pos[m * 3 + 1], pos[m * 3 + 2]))) < 0) { for (let i = 0; i < idx.length; i += 3) { const t = idx[i + 1]!; idx[i + 1] = idx[i + 2]!; idx[i + 2] = t; } g.setIndex(idx); g.computeVertexNormals(); }
    // Hewn, not poured: every facet has its own way of facing, mostly.
    const h = g.toNonIndexed(), P = h.getAttribute('position') as THREE.BufferAttribute, Q = h.getAttribute('normal') as THREE.BufferAttribute, lamp = new Float32Array(P.count * 3), fa = V(), fb = V(), pc = V(); g.dispose(); yield; let by: typeof lights = [], was = -1;
    for (let v = 0; v < P.count; v += 3) {
      p.fromBufferAttribute(P, v); fa.fromBufferAttribute(P, v + 1).sub(p); fb.fromBufferAttribute(P, v + 2).sub(p); fa.cross(fb).normalize(); const row = Math.floor(v / 6 / A); if (row !== was) { was = row; const s = (row + from) * step; by = lights.filter((l) => Math.abs(l.s - s) < 480); if (row % 8 === 0) yield; }
      for (let i = 0; i < 3; i++) { fb.fromBufferAttribute(Q, v + i).lerp(fa, 0.72).normalize(); Q.setXYZ(v + i, fb.x, fb.y, fb.z); pc.fromBufferAttribute(P, v + i); let x = 0.004, y = 0.003, z = 0.0025; for (const l of by) { const dx = l.p.x - pc.x, dy = l.p.y - pc.y, dz = l.p.z - pc.z, d = Math.sqrt(dx * dx + dy * dy + dz * dz), f = Math.max(0, (dx * fb.x + dy * fb.y + dz * fb.z) / (d + 1)), e = (5 * (0.1 + 0.9 * f)) / (1 + (d / 58) ** 2); x += l.c[0] * e; y += l.c[1] * e; z += l.c[2] * e; } lamp[(v + i) * 3] = x; lamp[(v + i) * 3 + 1] = y; lamp[(v + i) * 3 + 2] = z; }
    }
    h.setAttribute('aLamp', new THREE.BufferAttribute(lamp, 3)); yield; return h;
  }
  private hoops: { on: Route; s: number; a: number }[] = [];
  private houses: { p: V3; up: V3; s: number; seed: number }[] = [];
  private *cave(r: Rng): Generator<void, THREE.BufferGeometry> {
    const src = new THREE.IcosahedronGeometry(1, 34); src.deleteAttribute('uv'); src.deleteAttribute('normal'); const p = src.getAttribute('position') as THREE.BufferAttribute, lamp = new Float32Array(p.count * 3), info = new Float32Array(p.count * 2), N = this.noise, q = V(); src.computeVertexNormals();
    for (let i = 0; i < 90; i++) { const z = r.range(-0.96, 0.96), a = r.range(0, TAU), k = Math.sqrt(1 - z * z), d = V(Math.cos(a) * k, z, Math.sin(a) * k), at = d.clone().multiplyScalar(CORE); if ([0, 1].some((e) => { const h = this.coreU.uHole.value[e]!; return at.distanceTo(V(h.x, h.y, h.z)) < h.w + 70; }) || this.guns.some((g) => g.core && g.at.distanceTo(at) < 130)) continue; this.houses.push({ p: at, up: d.negate(), s: r.range(0.8, 1.9) * (i < 12 ? 1.6 : 1), seed: r.seed() }); }
    for (let i = 0; i < p.count; i++) {
      q.fromBufferAttribute(p, i); const n = 1 + 0.05 * N.get(q.x * 3, q.y * 3, q.z * 3) + 0.02 * N.get(q.x * 9, q.y * 9, q.z * 9); p.setXYZ(i, q.x * CORE * n, q.y * CORE * n, q.z * CORE * n); info[i * 2] = clamp(0.8 - (n - 1) * 5, 0.3, 1);
      if (i % 400 === 0) yield;
    }
    src.computeVertexNormals(); const nn = src.getAttribute('normal') as THREE.BufferAttribute, e2 = V(); for (let i = 0; i < nn.count; i++) {
      q.fromBufferAttribute(p, i).normalize(); e2.fromBufferAttribute(nn, i); if (e2.dot(q) > 0) e2.negate(); nn.setXYZ(i, e2.x, e2.y, e2.z); const up = 0.62 * Math.max(0, -e2.dot(q)) ** 3 + 0.05; let a = up, b = up * 0.4, c = up * 0.13;
      for (const h of this.houses) { const d = h.p.x * q.x + h.p.y * q.y + h.p.z * q.z; if (d < CORE * 0.985) continue; const e = 1.1 * smoothstep(CORE * 0.985, CORE, d); a += e; b += e * 0.62; c += e * 0.3; } lamp[i * 3] = a; lamp[i * 3 + 1] = b; lamp[i * 3 + 2] = c; if (i % 400 === 0) yield;
    }
    src.setAttribute('aLamp', new THREE.BufferAttribute(lamp, 3)); src.setAttribute('aInfo', new THREE.BufferAttribute(info, 2)); return src;
  }
  /** Everything made of metal: the houses on the inside of the ball, the furnace, the guns, girders and gates. */
  private *town(r: Rng): Generator<void> {
    const kit = new Kit(), q = new THREE.Quaternion(), m = new THREE.Matrix4(), warm: Rgb = [1, 0.62, 0.28], rust: Rgb[] = [[0.3, 0.16, 0.09], [0.24, 0.2, 0.16], [0.16, 0.15, 0.15], [0.34, 0.24, 0.1]];
    for (const h of this.houses) {
      const s = new Rng(h.seed); q.setFromUnitVectors(V(0, 1, 0), h.up); m.compose(h.p.clone().addScaledVector(h.up, -22), q, V(h.s, h.s, h.s));
      kit.in(m, () => { const tone = s.pick(rust), n = s.int(2, 4); for (let i = 0; i < n; i++) { const x = s.range(-24, 24), z = s.range(-24, 24), w = s.range(13, 26), d = s.range(13, 24), t = s.range(26, 78) * (i ? 0.75 : 1); kit.mat(tone, K.windows, s.next() * 9).box(x, 0, z, w, t, d, 1.2); kit.mat([0.1, 0.09, 0.09], K.metal).box(x, t, z, w * 0.7, 3, d * 0.6); if (s.chance(0.5)) kit.mat([0.2, 0.18, 0.16], K.metal).rod([x, t, z], [x, t + s.range(10, 28), z], 0.6, 4); } if (s.chance(0.4)) { kit.mat([0.26, 0.2, 0.15], K.hull).lathe([[0, 40], [11, 38], [12, 30], [12, 6], [9, 0]], 14); } kit.glow(s.chance(0.7) ? warm : [0.3, 0.9, 1], 5).box(s.range(-20, 20), 24, s.range(-20, 20), 5, 1, 5); });
      this.bulbs.push({ p: h.p.clone().addScaledVector(h.up, 70 * h.s), c: r.chance(0.75) ? warm : [0.3, 0.85, 1], r: 12, blink: r.chance(0.2) ? 1 + r.next() * 0.9 : 0, core: true }); yield;
    }
    // Streets in the air, from roof to roof.
    for (let i = 0; i < this.houses.length; i++) { const a = this.houses[i]!; let b = null as (typeof this.houses)[0] | null, bd = 420; for (const o of this.houses) { const d = o.p.distanceTo(a.p); if (o !== a && d < bd && d > 110) { bd = d; b = o; } } if (!b || i % 2) continue; const u = a.p.clone().addScaledVector(a.up, 34 * a.s), v = b.p.clone().addScaledVector(b.up, 34 * b.s); kit.mat([0.2, 0.16, 0.13], K.metal).bar([u.x, u.y, u.z], [v.x, v.y, v.z], 7, 3); }
    // The furnace, in its cage, and the five struts it hangs by.
    kit.mat([0.17, 0.14, 0.12], K.metal); for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; kit.at(0, 0, 0, () => { for (let k = 0; k < 20; k++) { const b = (k / 20) * TAU, c = ((k + 1) / 20) * TAU, R = 152; kit.bar([Math.cos(b) * R, Math.sin(b) * R, 0], [Math.cos(c) * R, Math.sin(c) * R, 0], 11, 11); } }, a); } for (const y of [-80, 0, 80]) { const R = Math.sqrt(152 ** 2 - y * y); for (let k = 0; k < 24; k++) { const b = (k / 24) * TAU, c = ((k + 1) / 24) * TAU; kit.bar([Math.cos(b) * R, y, Math.sin(b) * R], [Math.cos(c) * R, y, Math.sin(c) * R], 8, 8); } } yield;
    for (const c of this.clamps) { const a = c.up.clone().multiplyScalar(155), b = c.up.clone().multiplyScalar(CORE); kit.mat([0.22, 0.17, 0.13], K.metal).truss([a.x, a.y, a.z], [b.x, b.y, b.z], 24, 3.4); yield; }
    const add = (g: THREE.BufferGeometry, n = 0) => { this.trash.push(g); if (!n) { const o = new THREE.Mesh(g, this.iron); o.frustumCulled = false; this.inner.add(o); return o as unknown as THREE.InstancedMesh; } const o = new THREE.InstancedMesh(g, this.iron, n); o.frustumCulled = false; this.inner.add(o); this.trash.push(o); return o; };
    add(kit.build()); yield;
    { const k = new Kit(); k.glow([1, 0.4, 0.1], 7).ball(0, 0, 0, FURNACE, 28); this.heart = add(k.build()); }
    // A collar round each mouth, so that one can see from a long way off that somebody lives here.
    { const k = new Kit(); for (const [R, i] of [[this.way, 0], [this.back, 1]] as const) { const h = this.outU.uHole.value[i]!, d = this.outU.uHoleD.value[i]!; q.setFromUnitVectors(Z, d); k.in(m.compose(V(h.x, h.y, h.z).addScaledVector(d, -30), q, V(1, 1, 1)), () => { const w = h.w * 1.04; for (let j = 0; j < 26; j++) { const a = (j / 26) * TAU, b = ((j + 1) / 26) * TAU, A = V(Math.cos(a) * w, Math.sin(a) * w, 0), B = V(Math.cos(b) * w, Math.sin(b) * w, 0); k.mat(j % 2 ? [0.34, 0.22, 0.08] : [0.12, 0.11, 0.11], j % 4 ? K.metal : K.hazard).bar([A.x, A.y, 0], [B.x, B.y, 0], 46, 30); if (j % 2 === 0) { k.mat([0.2, 0.17, 0.14], K.metal).bar([A.x * 1.02, A.y * 1.02, 0], [A.x * 1.12, A.y * 1.12, -150], 12, 12); k.glow(i ? [1, 0.2, 0.08] : warm, 9).box(A.x * 1.12, A.y * 1.12 - 6, -158, 12, 12, 12); const g = V(A.x * 1.12, A.y * 1.12, -160).applyMatrix4(m); this.bulbs.push({ p: g, c: i ? [1, 0.2, 0.08] : [1, 0.62, 0.28], r: 60, blink: 2 + (j / 26) * 0.99, core: false }); } } }); void R; } const o = new THREE.Mesh(k.build(), hullMaterial(this.f.w.lit, this.hu, 'station')); o.frustumCulled = false; this.group.add(o); this.trash.push(o.geometry, o.material as THREE.Material); } yield;
    { const k = new Kit(); for (let j = 0; j < 20; j++) { const a = (j / 20) * TAU, b = ((j + 1) / 20) * TAU, w = 0.93; if (j % 10 === 7) continue; k.mat(j % 5 ? [0.2, 0.16, 0.13] : [0.42, 0.29, 0.06], j % 5 ? K.metal : K.hazard).bar([Math.cos(a) * w, Math.sin(a) * w, 0], [Math.cos(b) * w, Math.sin(b) * w, 0], 0.03, 0.09); if (j % 5 === 0) k.mat([0.13, 0.12, 0.12], K.metal).box(Math.cos(a) * w, Math.sin(a) * w - 0.03, 0, 0.07, 0.06, 0.13); } k.mat([0.16, 0.13, 0.11], K.metal).box(0.87, -0.03, 0, 0.06, 0.06, 0.11); k.glow([1, 0.8, 0.5], 10).box(0.835, -0.025, 0, 0.01, 0.05, 0.09); const o = add(k.build(), this.hoops.length), x = V(), y = V(), z = V(), c = V(); this.hoops.forEach((h, i) => { const w = h.on.wide(h.s); h.on.at(h.s, c); h.on.side(h.s, h.a, 1, x); x.sub(c).normalize(); h.on.dir(h.s, z); y.crossVectors(z, x); m.makeBasis(x, y, z).setPosition(c); m.scale(V(w, w, w * 1)); o.setMatrixAt(i, m); }); } yield;
    { const k = new Kit(); k.mat([0.3, 0.2, 0.1], K.metal).truss([0, -330, 0], [0, 330, 0], 15, 2.6); for (let y = -300; y <= 300; y += 100) k.mat([0.4, 0.28, 0.05], K.hazard).box(0, y - 9, 0, 19, 18, 19); k.glow([1, 0.25, 0.1], 8); for (let y = -250; y <= 250; y += 100) k.box(0, y, 8.5, 4, 4, 3); this.girders = add(k.build(), this.bars.reduce((n, b) => n + b.arms, 0)); } yield;
    { const k = new Kit(); k.mat([0.24, 0.2, 0.17], K.hull).box(0, 0, 0, 640, 330, 26, 3); k.mat([0.42, 0.3, 0.05], K.hazard).box(0, -3, 0, 640, 16, 32, 2); for (let x = -260; x <= 260; x += 65) { k.mat([0.16, 0.14, 0.13], K.metal).box(x, 14, 0, 12, 300, 34); k.glow([1, 0.7, 0.2], 9).box(x + 32, 18, 14, 14, 5, 3); k.glow([1, 0.7, 0.2], 9).box(x + 32, 18, -14, 14, 5, 3); } this.plates = add(k.build(), this.jaws.length * 2); } yield;
    { const k = new Kit(); k.mat([0.2, 0.17, 0.15], K.metal).ball(0, 0, 0, 13, 14); k.mat([0.36, 0.09, 0.05], K.hull).box(0, -6, 4, 22, 13, 16, 2); k.mat([0.1, 0.1, 0.1], K.metal); for (const x of [-7, 7]) { k.rod([x, 0, 0], [x, 0, -34], 2.4, 8, 2, true); k.glow([1, 0.3, 0.1], 10).box(x, -2, -35, 3.4, 4, 1); k.mat([0.1, 0.1, 0.1], K.metal); } k.glow([1, 0.12, 0.05], 12).box(0, 9, -9, 9, 3, 4); this.gunMesh = add(k.build(), this.guns.length); }
    { const k = new Kit(); k.mat([0.32, 0.2, 0.08], K.hull).lathe([[0, -46], [30, -44], [40, -26], [40, 26], [30, 44], [0, 46]], 8, { flat: true }); for (let i = 0; i < 4; i++) k.at(0, 0, 0, () => { k.mat([0.13, 0.12, 0.12], K.metal).box(44, -34, 0, 22, 68, 24, 3); k.glow([0.3, 0.9, 1], 9).box(56, -22, 0, 2, 44, 9); }, (i * TAU) / 4); k.glow([0.3, 0.9, 1], 8).lathe([[41, 6], [42, 0], [41, -6]], 16); this.clampMesh = add(k.build(), this.clamps.length); this.clamps.forEach((c, i) => { this.clampMesh.setMatrixAt(i, m.compose(c.at, q.setFromUnitVectors(V(0, 1, 0), c.up), V(1, 1, 1))); }); }
  }
  /** The mountain after: a crack from the middle to the sky. */
  private *cleave(): Generator<void> {
    if (this.broken) return; const S = this.skin, g = this.gash, e = this.edge, t = this.rim, n = new Noise(this.seed ^ 0x51), f = (x: number, y: number, z: number) => {
      const d = S.at(x, y, z), a = x * g.x + y * g.y + z * g.z, b = Math.abs(x * e.x + y * e.y + z * e.z + 0.1 * n.get(a * 3, (x * t.x + y * t.y + z * t.z) * 2.4, 1)), c = Math.abs(x * t.x + y * t.y + z * t.z), w = 0.06 + 0.27 * Math.max(0, a), v = Math.max(b - w * (1 - 0.6 * smoothstep(0.1, 0.85, c)), c - 0.14 - 0.72 * Math.max(0, a), -a) + 0.05 * n.get(x * 6, y * 6, z * 6), h = Math.hypot(x, y, z) - 0.19; return -smin(-d, Math.min(v, h), 0.03);
    };
    this.broken = yield* grow({ rock: f, gem: null }, true, []); const G = yield* sdfMesh({ sdf: f, min: [-1.45, -1.45, -1.45], max: [1.45, 1.45, 1.45], cell: [0.05, 0.05, 0.05], attrs: { aInfo: { size: 2, at: (x, y, z, o) => { o[0] = clamp(0.3 + 6 * S.at(x, y, z) + 0.8, 0.35, 1); o[1] = 0; } }, aLamp: { size: 3, at: (x, y, z, o) => { const deep = Math.max(0, -S.at(x, y, z)), k = 0.1 * smoothstep(0.01, 0.05, deep) + 26 * smoothstep(0.08, 0.75, deep) ** 1.5; o[0] = k; o[1] = k * 0.36; o[2] = k * 0.09; } } } });
    this.trash.push(G, this.broken); this.outer2 = this.rock(G, this.matOut, HOLLOW); const m = this.outer2.geometry.getAttribute('aM') as THREE.InstancedBufferAttribute; m.setXYZW(0, 0.37, 0.12, 0.2, 0); this.outer2.visible = false; this.group.add(this.outer2);
  }
  /** Which way the crack opens. */ get crackWay(): V3 { return this.d2.set(this.gash.x, this.gash.y, this.gash.z); } private d2 = V();
  /** Starts on the broken one, out of sight, so that it is there when it is wanted. */
  prepare() { this.crack ??= this.split ? null : this.cleave(); }
  /** Opens it up. */
  rend() { if (!this.broken) this.prepare(); if (this.crack) while (!this.crack.next().done); this.crack = null; this.split = true; if (this.outer) this.outer.visible = false; if (this.outer2) this.outer2.visible = true; }

  // ------------------------------------------------------------ what is solid

  private n: Near = { s: 0, d: 0 }; private c = V(); private d = V();
  /** Which tunnel a point is in, how far along, and how far from the middle of it as a share of its width. */
  where(x: number, y: number, z: number): { on: Route | null; s: number; k: number; core: boolean; deep: boolean } {
    const W = this.place, r = Math.sqrt(x * x + y * y + z * z); W.on = null; W.s = 0; W.k = 9; W.core = r < CORE; W.deep = W.core; if (r > HOLLOW * 1.4 || !this.dug) return W;
    for (const R of [this.way, this.back]) { const n = R.near(x, y, z, this.n), k = n.d / R.wide(n.s); if (k < W.k) { W.k = k; W.s = n.s; W.on = R; } } W.deep = W.core || (W.k < 1.15 && W.s > 430); return W;
  }
  private place = { on: null as Route | null, s: 0, k: 9, core: false, deep: false };
  /** Metres to anything solid. */
  gap(x: number, y: number, z: number): number {
    const r = Math.sqrt(x * x + y * y + z * z); if (r > HOLLOW * 1.45 || !this.dug) return r - HOLLOW * 1.12; const k = 1 / HOLLOW, S = this.split && this.broken ? this.broken : this.skin, out = S.at(x * k, y * k, z * k) * HOLLOW * 0.85; let g = out; if (g > 420) return g;
    if (r < CORE + 60) g = Math.max(g, CORE * 0.94 - r);
    for (const R of [this.way, this.back]) {
      const n = R.near(x, y, z, this.n), s = n.s, w = R.wide(s); if (n.d > w * 1.6 + 80) continue; let v = w * 0.9 - n.d;
      // Crushers narrow it for a moment.
      for (const j of this.jaws) if (j.on === R && Math.abs(j.s - s) < 26 && v > 0) { R.side(j.s, j.a, 1, this.c); R.at(j.s, this.d); const h = Math.abs((x - this.d.x) * (this.c.x - this.d.x) + (y - this.d.y) * (this.c.y - this.d.y) + (z - this.d.z) * (this.c.z - this.d.z)); v = Math.min(v, Math.max(j.open - h, Math.abs(j.s - s) - 13)); }
      if (v > -60) for (const b of this.bars) if (b.on === R && Math.abs(b.s - s) < 260) v = Math.min(v, this.bar(b, x, y, z));
      g = Math.max(g, v);
    }
    if (r < CORE) { if (!this.cold) g = Math.min(g, r - 160); for (const c of this.clamps) { const t = clamp(x * c.up.x + y * c.up.y + z * c.up.z, 150, CORE); g = Math.min(g, Math.hypot(x - c.up.x * t, y - c.up.y * t, z - c.up.z * t) - 14); } }
    return g;
  }
  private bar(b: Bar, x: number, y: number, z: number) { let m = Infinity; const c = b.on.at(b.s, this.d) as V3; for (let i = 0; i < b.arms; i++) { const a = b.a + b.spin * this.f.clock + (i * Math.PI) / b.arms, u = b.on.side(b.s, a, 1, this.c) as V3; u.sub(c); const px = x - c.x, py = y - c.y, pz = z - c.z; let t = px * u.x + py * u.y + pz * u.z, qx = px - u.x * t, qy = py - u.y * t, qz = pz - u.z * t; if (b.off) { const w = b.on.side(b.s, a + Math.PI / 2, b.off, this.e) as V3; w.sub(c); qx -= w.x; qy -= w.y; qz -= w.z; } t = Math.abs(t); m = Math.min(m, Math.hypot(qx, qy, qz, Math.max(0, t - 330)) - BAR); } return m; }
  private e = V();
  ray(o: V3, d: V3, range: number): number { const b = -(o.x * d.x + o.y * d.y + o.z * d.z), R = HOLLOW * 1.3, q = b * b - o.lengthSq() + R * R; if (q < 0 || !this.dug) return Infinity; const s = Math.sqrt(q); if (b + s < 0) return Infinity; let t = Math.max(0, b - s); for (let i = 0; i < 70 && t < range; i++) { const g = this.gap(o.x + d.x * t, o.y + d.y * t, o.z + d.z * t); if (g < 0.8) return t; t += Math.max(g * 0.85, 1); } return Infinity; }

  // ------------------------------------------------------------ every frame

  private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private one = V(1, 1, 1);
  /** `p` is where the player is, own metres; `near` whether they are close enough for the insides to be worth drawing. */
  update(p: V3, eye: V3, inside: number) {
    if (this.work) { spend(5, () => !!this.work!.next().done) && (this.work = null); if (!this.ready) return; } if (this.crack) { if (spend(2.5, () => !!this.crack!.next().done)) this.crack = null; }
    const t = this.f.clock, far = p.length(), show = far < 24e3 || this.split, on = far < 15e3; this.inner.visible = show; if (this.outer && !this.split) this.outer.visible = inside < 0.25; if (this.outer2) this.outer2.visible = this.split && inside < 0.25; this.heart.visible = !this.cold;
    for (const j of this.jaws) { const f = ((t / j.beat + j.ph) % 1 + 1) % 1, w = j.on.wide(j.s); j.open = w * (0.1 + 0.95 * smoothstep(0.08, 0.32, f) * (1 - smoothstep(0.86, 0.97, f))); }
    const L = this.lamps; L.reset(); if (on) { for (const b of this.bulbs) { const d = b.p.distanceTo(eye); if (d > (b.r > 40 ? 40e3 : inside > 0.5 || b.core ? 2300 : 700)) continue; const k = (b.core && this.cold ? 0.5 : 1) * 1.6; L.add(b.p.x, b.p.y, b.p.z, b.r, b.c[0] * k, b.c[1] * k, b.c[2] * k, b.blink); } if (!this.cold && inside > 0.5) L.add(0, 0, 0, 520, 1.6, 0.62, 0.18, 0); } if (this.split && far < 40e3) L.add(0, 0, 0, 1500, 2.4, 0.9, 0.24, 0); L.flush();
    if (!show) return; this.shine(eye, inside); let i = 0; for (const b of this.bars) for (let a = 0; a < b.arms; a++, i++) { const an = b.a + b.spin * t + (a * Math.PI) / b.arms, c = b.on.at(b.s, this.d) as V3, u = (b.on.side(b.s, an, 1, this.c) as V3).sub(c); this.q.setFromUnitVectors(this.e.set(0, 1, 0), u); if (b.off) { const o = b.on.side(b.s, an + Math.PI / 2, b.off, this.e) as V3; c.copy(o); } this.girders.setMatrixAt(i, this.m.compose(c, this.q, this.one)); } this.girders.instanceMatrix.needsUpdate = true;
    this.jaws.forEach((j, k) => { const c = j.on.at(j.s, V()) as V3, f = j.on.dir(j.s, V()) as V3; for (const s of [0, 1]) { const u = (j.on.side(j.s, j.a + s * Math.PI, 1, V()) as V3).sub(c), x = u.clone().cross(f); this.m.makeBasis(x, u, f).setPosition(c.x + u.x * j.open, c.y + u.y * j.open, c.z + u.z * j.open); this.plates.setMatrixAt(k * 2 + s, this.m); } }); this.plates.instanceMatrix.needsUpdate = true;
    const u = this.f.u.uLampK.value, beat = 0.5 + 0.5 * Math.sin(t * 7); u.setRGB(1 + this.alarm * (beat * 1.6 - 0.4), 1 - this.alarm * (0.8 - 0.1 * beat), 1 - this.alarm * 0.85);
  }
  /** Which lamps light the metal: the nearest few, each fading before the next takes its place. */
  private shine(eye: V3, inside: number) {
    const C = this.close, cam = this.f.w.camera.matrixWorldInverse; for (let i = 0; i < BULBS; i++) (C[i] ??= { p: V(), c: [0, 0, 0], d: 0 }).d = 1e9; for (const b of this.bulbs) { if (b.r > 40) continue; const d = b.p.distanceToSquared(eye); let k = BULBS - 1; if (d >= C[k]!.d) continue; const e = C[k]!; while (k > 0 && C[k - 1]!.d > d) { C[k] = C[k - 1]!; k--; } C[k] = e; e.d = d; e.p.copy(b.p); e.c = b.c; }
    const last = Math.sqrt(C[BULBS - 1]!.d), core = 1 - smoothstep(CORE * 1.8, CORE * 2.8, eye.length()); for (let i = 0; i < BULBS; i++) { const o = C[i]!, fire = i === BULBS - 1, k = fire ? core * (this.cold ? 0.35 : 1) : 3 * smoothstep(0, 0.25, 1 - Math.sqrt(o.d) / last) * Math.min(1, 0.3 + inside * 3), v = this.e; if (fire) v.set(0, 0, 0); else v.copy(o.p); v.sub(eye); { const l = v.length(); v.transformDirection(cam).multiplyScalar(l); } this.bulb.value[i]!.set(v.x, v.y, v.z, fire ? 520 : 95); if (fire) this.bulbC.value[i]!.set(4 * k, 1.75 * k, 0.6 * k); else this.bulbC.value[i]!.set(o.c[0] * k, o.c[1] * k, o.c[2] * k); const S = this.f.w.self; S.uLamp.value[i]!.set(v.x, v.y, v.z, fire ? 1100 : 340); S.uLampC.value[i]!.copy(this.bulbC.value[i]!).multiplyScalar(fire ? 30e3 : 5200); }
    this.f.w.self.uLampN.value = inside > 0.02 ? BULBS : 0;
  }
  /** Turns a gun to look along `d`, or takes it away. */
  aim(i: number, d: V3 | null) { const g = this.guns[i]!; if (!d) this.gunMesh.setMatrixAt(i, this.m.makeScale(0, 0, 0)); else { const z = this.e.copy(d).negate(), x = this.c.crossVectors(g.up, z); if (x.lengthSq() < 1e-4) x.set(z.y, -z.x, 0); x.normalize(); this.d.crossVectors(z, x); this.gunMesh.setMatrixAt(i, this.m.makeBasis(x, this.d, z).setPosition(g.at)); } this.gunMesh.instanceMatrix.needsUpdate = true; }
  /** What comes up out of the crack: a ball of fire so many metres across. */
  ember(r: number) { const B = this.blaze; B.visible = r > 1; B.position.copy(this.crackWay).multiplyScalar(r * 0.6); B.scale.setScalar(Math.max(1, r)); this.hot.value = 0.9; }
  hideClamp(i: number, gone: boolean) { const c = this.clamps[i]!; this.clampMesh.setMatrixAt(i, gone ? this.m.makeScale(0, 0, 0) : this.m.compose(c.at, this.q.setFromUnitVectors(this.e.set(0, 1, 0), c.up), this.one)); this.clampMesh.instanceMatrix.needsUpdate = true; }
  /** The fire on its way out: how far along the way back, or null. */
  burn(s: number | null) { const B = this.blaze; B.visible = s !== null; if (s === null) { this.hot.value = 0; return; } const p = this.back.at(clamp(s, 0, this.back.length), this.d), w = this.back.wide(s); B.position.set(p.x, p.y, p.z); B.scale.setScalar(w * 1.15); this.hot.value = 1; }
  dispose() { this.f.w.self.uLampN.value = 0; for (const t of this.trash) t.dispose(); this.group.removeFromParent(); this.fx.removeFromParent(); }
}

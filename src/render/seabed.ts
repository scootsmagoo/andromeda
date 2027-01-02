import * as THREE from 'three';
import { TAU, clamp, hsl, mixRgb, smoothstep, type Rgb } from '../core/math';
import { Rng, hash32 } from '../core/rng';
import { SlowWork, cellsAround, tangents, type Cell } from './life-mesh';
import { patchLit } from './lit';
import type { PlanetBody } from './planet';
import { seaShape, type SeaKind } from './seaplants';
import { SEA_SWAY } from './seasway';
import type { World } from './world';

type V3 = THREE.Vector3;
/** How one sort of thing is strewn about: where, how thick, how big, how far off it is drawn, and what it does when swum through. */
export interface Sort {
  kind: SeaKind; /** Metres down: starts, thick from, thick to, ends. */ deep: [number, number, number, number]; /** To the thousand square metres, at its thickest. */ thick: number;
  /** Patches: how wide, and how much of the bed is outside them, 0 to 1. */ wide: number; bare: number; /** Clings to boulders and coral heads. */ reef?: boolean;
  size: [number, number]; range: number; max: number; near: number; /** Most drawn in full. */ fine: number; loose: number; /** Swept aside by a swimmer. */ soft?: boolean; /** Not there by the time anybody gets near. */ shy?: boolean; two?: boolean; shade?: boolean; glow?: number;
  /** Something to bump into: how wide and how high, before size. */ solid?: [number, number]; lean?: number;
  a: Rgb; b: Rgb; rough?: number;
}
/** What anything on the bottom needs to say about itself to be painted. */
export type Look = Pick<Sort, 'kind' | 'loose' | 'soft' | 'shy' | 'two' | 'glow' | 'a' | 'b' | 'rough' | 'range'>;
/** How it moves: with the swell, away from a swimmer, and out of the way of the camera. */
function vert(s: Look) {
    return `
      vec3 ip = instanceMatrix[3].xyz; float sy = length(instanceMatrix[1].xyz);
      ${s.loose ? `transformed += seaSway(ip.xz * 0.37, position.y * sy, ${s.loose.toFixed(3)}) * aT.y / sy;` : ''}
      ${s.shy ? `transformed.y -= 0.75 * (1.0 - smoothstep(3.2, 5.6, length(ip - uMe) + fract(ip.x * 3.7) * 1.4));` : ''}
      ${s.soft ? `{ vec3 w = (instanceMatrix * vec4(transformed, 1.0)).xyz, d = w - uMe; float l = length(d); w = d / max(l, 0.05) * smoothstep(uMeR, 0.0, l) * uMeR * 0.6; d = (instanceMatrix * vec4(transformed, 1.0)).xyz - uEye; l = length(d); w += d / max(l, 0.05) * smoothstep(2.6, 0.3, l) * 1.7; w *= min(aT.y, 1.0); transformed += (w * mat3(instanceMatrix)) / (sy * sy); }` : ''}
      ${s.kind === 'kelp' ? `{ vec3 w = (instanceMatrix * vec4(transformed, 1.0)).xyz; float over = max(0.0, dot(w, uTop.xyz) - uTop.w + 0.1 + 0.25 * fract(aT.x * 7.3 + position.x * 3.1)); vec3 f = normalize(cross(uTop.xyz, vec3(0.31, 0.8, 0.52)) + 0.6 * sin(ip.zxy * 0.7)); transformed += ((f - uTop.xyz * dot(f, uTop.xyz)) * over * 0.8 - uTop.xyz * over) * mat3(instanceMatrix) / (sy * sy); }` : ''}`;
  }
export type SeaU = Record<'uTime' | 'uMe' | 'uMeR' | 'uEye', THREE.IUniform>;
export function seaPaint(world: World, body: PlanetBody, s: Look, u: SeaU) {
    const c = (v: Rgb) => ({ value: new THREE.Color(...v) }), glow = s.glow ?? 0;
    return patchLit(new THREE.MeshStandardMaterial({ roughness: s.rough ?? 0.75, side: s.two ? THREE.DoubleSide : THREE.FrontSide }), body.lit, {
      key: `sea-${s.kind}-${s.loose}`, uniforms: { ...u, uDetail: { value: world.tex.detail }, uCA: c(s.a), uCB: c(s.b), uGlowK: { value: glow }, uRange: { value: s.range } },
      vertPars: `attribute vec3 aT; uniform float uTime, uMeR, uRange; uniform vec3 uMe, uEye; ${s.kind === 'kelp' ? 'uniform vec4 uTop;' : ''} varying vec3 vT; varying vec3 vOP, vON; ${SEA_SWAY}`,
      vertBegin: `vT = aT; vON = normal; ${vert(s)} vOP = position * sy + fract(ip * 0.137) * 7.0; transformed *= 1.0 - smoothstep(uRange * 0.8, uRange, length((modelViewMatrix * vec4(ip, 1.0)).xyz));`,
      fragPars: 'uniform sampler2D uDetail; uniform vec3 uCA, uCB; uniform float uGlowK, uTime; varying vec3 vT; varying vec3 vOP, vON; vec4 sd1, sd2;',
      color: `vec3 sw = pow(abs(normalize(vON)), vec3(4.0)); sw /= sw.x + sw.y + sw.z;
        sd1 = texture2D(uDetail, vOP.yz * 0.6) * sw.x + texture2D(uDetail, vOP.xz * 0.6) * sw.y + texture2D(uDetail, vOP.xy * 0.6) * sw.z;
        sd2 = texture2D(uDetail, vOP.yz * 3.1) * sw.x + texture2D(uDetail, vOP.xz * 3.1) * sw.y + texture2D(uDetail, vOP.xy * 3.1) * sw.z;
        diffuseColor.rgb *= mix(uCA, uCB, clamp(vT.x + (sd1.r - 0.5) * 0.35, 0.0, 1.0)) * (0.55 + 0.5 * sd1.r + 0.45 * sd2.r);`,
      normal: s.two ? 'if (!gl_FrontFacing) normal = -normal;' : 'normal = normalize(normal + vec3((sd1.gb - 0.5) * 0.7 + (sd2.gb - 0.5) * 0.9, 0.0));',
      thin: s.two ? 'vec3(0.95, 1.05, 0.45)' : undefined,
      emissive: glow ? 'totalEmissiveRadiance += mix(uCB, vec3(1.0), 0.15) * uGlowK * vT.z * (0.75 + 0.25 * sin(uTime * 0.9 + vOP.x * 3.0 + vOP.z * 2.0)) * (1.0 - 0.9 * smoothstep(0.02, 0.5, dot(sunAt(-vViewPosition), vec3(0.33))));' : undefined,
    });
  }
const CELL = 20;
interface Bed { cell: Cell; at: V3; /** For each sort: x y z from `at`, turn, size, lean, tint. */ rows: Float32Array[]; d: number }
interface Shown { s: Sort; near: THREE.InstancedMesh | null; far: THREE.InstancedMesh | null; mat: THREE.Material }
export interface Solid { p: V3; r: number; h: number }

/**
 * What grows on the bottom, and what lies there. It is all strewn from the seed of the world, in squares round the swimmer, and
 * only for as far as water lets anybody see. Owned by whoever is in the sea; see game/diving.ts.
 */
export class Seabed {
  private sorts: Sort[]; private shown: Shown[] = []; private root = new THREE.Group(); private work = new SlowWork();
  private cells: Cell[] = []; private beds = new Map<string, Bed>(); private mid = new THREE.Vector3(1e12, 0, 0); private at = new THREE.Vector3(); private stale = false; private wait = 0; private plots: PlanetBody['cleared'] = [];
  private dead = false; readonly u = { uTime: { value: 0 }, uMe: { value: new THREE.Vector3() }, uEye: { value: new THREE.Vector3() }, uMeR: { value: 1.5 }, /** Which way is up, and how far up the sea stops: kelp lies down on it. */ uTop: { value: new THREE.Vector4() } };
  private e = new THREE.Vector3(); private n = new THREE.Vector3(); private q = new THREE.Vector3(); private up = new THREE.Vector3();
  constructor(private world: World, private body: PlanetBody) {
    const d = body.def, low = world.quality === 'low';
    this.sorts = palette(body);
    for (const s of this.sorts) {
      const mat = seaPaint(world, body, s, this.u), row: Shown = { s, near: null, far: null, mat }, make = (far: boolean, most: number) => (g: THREE.BufferGeometry) => {
        if (this.dead) return;
        // The shape is shared by every sea; the copies are not.
        const m = new THREE.InstancedMesh(g, mat, Math.max(1, Math.round(most * (low ? 0.6 : 1)))); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.setColorAt(0, new THREE.Color(1, 1, 1)); m.count = 0; m.visible = false; m.frustumCulled = false; m.receiveShadow = true;
        if (s.shade && !far && !low) { m.castShadow = true; m.customDepthMaterial = this.shade(s); }
        if (far) row.far = m; else row.near = m; this.root.add(m); this.stale = true;
      };
      const grow = (far: boolean, most: number) => { const it = seaShape(s.kind, far), done = make(far, most); return (function* () { done(yield* it); })(); };
      this.shown.push(row);
      if (s.range > s.near) this.work.add(grow(true, s.max), () => s.near);
      this.work.add(grow(false, s.range > s.near ? s.fine : s.max), () => 100 - s.thick);
    }
    this.root.visible = false; body.group.add(this.root); void d;
  }
  private shade(s: Sort) {
    const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.BasicDepthPacking, side: THREE.DoubleSide });
    m.onBeforeCompile = (p) => { Object.assign(p.uniforms, this.u); p.vertexShader = p.vertexShader.replace('#include <common>', `#include <common>\nattribute vec3 aT; uniform float uTime, uMeR; uniform vec3 uMe, uEye; uniform vec4 uTop; ${SEA_SWAY}`).replace('#include <begin_vertex>', `#include <begin_vertex>\n${vert(s)}`); };
    m.customProgramCacheKey = () => `sea-shade-${s.kind}-${s.loose}`; this.trash.push(m);
    return m;
  }
  private trash: THREE.Material[] = [];

  /** Strews one square. Heights come off a coarse grid, since things that grow are not particular to a hand's width. */
  private strew(c: Cell): Bed {
    const { body } = this, R = body.def.radius, [e, n] = tangents(c.dir), N = 5, H = new Float32Array(N * N), q = this.q, W = CELL * 1.02, noise = body.terrain!.noise, at = new THREE.Vector3();
    let mean = 0;
    for (let i = 0; i < N * N; i++) { q.copy(c.dir).multiplyScalar(R).addScaledVector(e, ((i % N) / (N - 1) - 0.5) * W).addScaledVector(n, (Math.floor(i / N) / (N - 1) - 0.5) * W).normalize(); mean += H[i] = body.heightAt(q); }
    mean /= N * N; at.copy(c.dir).setLength(R + mean);
    const built = body.cleared.filter((p) => !p.tall && p.pos.distanceTo(at) < p.r + CELL * 1.5);
    const high = (x: number, z: number) => { const u = clamp((x / W + 0.5) * (N - 1), 0, N - 1.001), v = clamp((z / W + 0.5) * (N - 1), 0, N - 1.001), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, k = j * N + i; return (H[k]! * (1 - a) + H[k + 1]! * a) * (1 - b) + (H[k + N]! * (1 - a) + H[k + N + 1]! * a) * b; };
    const dir = c.dir, field = (w: number, k: number) => { const x = dir.x * R + k * 977, y = dir.y * R - k * 311, z = dir.z * R; return clamp(noise.fbm(x, y, z, w, 3, 8, 0.5) * 1.25 + 0.5, 0, 1); };
    const T = body.terrain!, town = T.cityAt(dir.x, dir.y, dir.z, 1.05), reef = smoothstep(0.42, 0.72, field(150, 5)), heads: number[] = [], rows = this.sorts.map((s, k) => {
      if (mean > -s.deep[0] + 3 || mean < -s.deep[3] - 6 || (town && s.solid)) return new Float32Array(0);
      const rng = new Rng(hash32(c.seed, k, 0x5ea)), patch = smoothstep(s.bare, Math.min(1, s.bare + 0.25), field(s.wide, k + 1)) * (s.reef ? 0.15 + 0.85 * reef : 1), want = s.thick * (CELL * CELL / 1000) * patch, count = Math.floor(want) + (rng.chance(want % 1) ? 1 : 0), out: number[] = [];
      for (let i = 0; i < count; i++) {
        let x = rng.range(-0.5, 0.5) * CELL, z = rng.range(-0.5, 0.5) * CELL, lift = 0;
        // Coral wants something to hold on to.
        if (s.reef && heads.length && rng.chance(0.62)) { const h = rng.int(0, heads.length / 4 - 1) * 4, a = rng.range(0, TAU), d = heads[h + 2]! * rng.range(0.55, 1.5); x = heads[h]! + Math.cos(a) * d; z = heads[h + 1]! + Math.sin(a) * d; lift = Math.max(0, 1 - (d / heads[h + 2]!) ** 2) * heads[h + 3]! * 0.6; }
        const y = high(x, z), d = -y;
        if (rng.next() > smoothstep(s.deep[0], s.deep[1], d) * smoothstep(s.deep[3], s.deep[2], d)) continue;
        let size = rng.range(s.size[0], s.size[1]) * (rng.chance(0.12) ? 1.3 : 1);
        // Kelp grows until it is at the top, and then lies on it.
        if (s.kind === 'kelp') size = Math.min(size, d / 9.2); if (s.kind === 'stack') size = Math.min(size, d / 11);
        if (s.kind === 'stone') heads.push(x, z, 0.6 * size, 0.55 * size);
        q.copy(c.dir).multiplyScalar(R).addScaledVector(e, x).addScaledVector(n, z).setLength(R + y + lift - 0.03 * size);
        if (built.some((p) => p.pos.distanceToSquared(q) < p.r * p.r)) continue;
        q.sub(at);
        out.push(q.x, q.y, q.z, rng.range(0, TAU), size, (s.lean ?? 0.12) * rng.range(-1, 1), rng.next());
      }
      return new Float32Array(out);
    });
    return { cell: c, at, rows, d: 0 };
  }
  private far = 0;
  /** `feet` where the player is, `me` the middle of them, planet axes; `room` how wide a berth they take up. */
  update(dt: number, time: number, feet: V3, me: V3, room: number, deep: boolean) {
    this.work.run(deep ? 1.6 : 0.8); this.root.visible = true;
    this.u.uTime.value = time % 3600; this.u.uMeR.value = room;
    const R = this.body.def.radius; this.far ||= Math.max(...this.sorts.map((s) => s.range));
    if (this.mid.distanceToSquared(feet) > 49) { this.mid.copy(feet); this.cells = cellsAround(this.q.copy(feet).normalize(), R, CELL, this.far, hash32(this.body.def.seed, 0x5eabed)); const keep = new Set(this.cells.map((c) => c.key)); for (const k of this.beds.keys()) if (!keep.has(k)) { this.beds.delete(k); this.stale = true; } }
    // Somebody has built here, or stopped: those squares are strewn again.
    if (this.plots !== this.body.cleared) { const odd = [...this.plots.filter((p) => !this.body.cleared.includes(p)), ...this.body.cleared.filter((p) => !this.plots.includes(p))]; this.plots = this.body.cleared; for (const [k, b] of this.beds) if (odd.some((p) => p.pos.distanceTo(b.at) < p.r + CELL)) { this.beds.delete(k); this.stale = true; } }
    let n = this.beds.size < 12 ? 5 : 2;
    for (const c of this.cells) if (!this.beds.has(c.key)) { this.beds.set(c.key, this.strew(c)); this.stale = true; if (!--n) break; }
    if (this.at.distanceToSquared(feet) > 600 * 600) { this.at.copy(feet); this.root.position.copy(feet); this.stale = true; }
    const far = this.at.length(); this.u.uTop.value.set(this.at.x / far, this.at.y / far, this.at.z / far, this.body.def.radius - far);
    this.u.uMe.value.copy(me).sub(this.at); this.body.toLocal(this.world.camPos, this.u.uEye.value).sub(this.at);
    if (this.stale && (this.wait -= dt) < 0) { this.stale = false; this.wait = 0.22; this.lay(feet); }
  }
  /** Everything within sight into the drawing lists, nearest squares first. */
  private lay(feet: V3) {
    const list = [...this.beds.values()]; for (const b of list) b.d = b.at.distanceTo(feet); list.sort((a, b) => a.d - b.d);
    const x = new THREE.Vector3(), y = new THREE.Vector3(), z = new THREE.Vector3(), up = this.up, R = this.body.def.radius;
    this.shown.forEach(({ s, near, far }, k) => {
      let i = 0, j = 0;
      for (const b of list) {
        if (b.d > s.range + CELL) break;
        const rows = b.rows[k]!; if (!rows.length) continue;
        const hard = b.d < s.near + CELL * 0.3, ox = b.at.x - this.at.x, oy = b.at.y - this.at.y, oz = b.at.z - this.at.z;
        up.copy(b.cell.dir); const [e, n] = [this.e.set(0, 1, 0), this.n]; if (Math.abs(up.y) > 0.9) e.set(1, 0, 0); e.cross(up).normalize(); n.crossVectors(up, e);
        for (let r = 0; r < rows.length; r += 7) {
          const close = near && (!far || (hard && i < near.instanceMatrix.count)), m = close ? near : far; if (!m) break;
          const at = close ? i : j, M = m.instanceMatrix.array as Float32Array, C = m.instanceColor!.array as Float32Array; if (at >= m.instanceMatrix.count) break; if (close) i++; else j++;
          const a = rows[r + 3]!, l = rows[r + 4]!, t = rows[r + 5]!, v = rows[r + 6]!, o = at * 16;
          y.copy(up).addScaledVector(e, t).normalize(); x.copy(e).multiplyScalar(Math.cos(a)).addScaledVector(n, Math.sin(a)); x.addScaledVector(y, -x.dot(y)).normalize(); z.crossVectors(x, y);
          M[o] = x.x * l; M[o + 1] = x.y * l; M[o + 2] = x.z * l; M[o + 3] = 0; M[o + 4] = y.x * l; M[o + 5] = y.y * l; M[o + 6] = y.z * l; M[o + 7] = 0; M[o + 8] = z.x * l; M[o + 9] = z.y * l; M[o + 10] = z.z * l; M[o + 11] = 0;
          M[o + 12] = ox + rows[r]!; M[o + 13] = oy + rows[r + 1]!; M[o + 14] = oz + rows[r + 2]!; M[o + 15] = 1;
          const w = 0.75 + 0.5 * ((v * 7.7) % 1), h = (v - 0.5) * 0.35; C[at * 3] = w * (1 + h); C[at * 3 + 1] = w; C[at * 3 + 2] = w * (1 - h);
        }
      }
      for (const [m, c] of [[near, i], [far, j]] as const) if (m) { m.count = c; m.visible = c > 0; if (!c) continue; for (const a of [m.instanceMatrix, m.instanceColor!]) { a.clearUpdateRanges(); a.addUpdateRange(0, c * a.itemSize); a.needsUpdate = true; } }
    });
    void R;
  }
  /** Everything hard within `r` metres of `p`. */
  *solids(p: V3, r: number): Generator<Solid> {
    for (const b of this.beds.values()) {
      if (b.at.distanceToSquared(p) > (CELL * 0.8 + r) ** 2) continue;
      for (let k = 0; k < this.sorts.length; k++) { const s = this.sorts[k]!, rows = b.rows[k]!; if (s.solid) for (let i = 0; i < rows.length; i += 7) { this.q.set(b.at.x + rows[i]!, b.at.y + rows[i + 1]!, b.at.z + rows[i + 2]!); const l = rows[i + 4]!; if (this.q.distanceToSquared(p) < (r + (s.solid[0] + s.solid[1]) * l) ** 2) yield { p: this.q, r: s.solid[0] * l, h: s.solid[1] * l }; } }
    }
  }
  /** How much of a kind stands round about, for whoever hides in it. */
  count(kind: SeaKind) { const k = this.sorts.findIndex((s) => s.kind === kind); let n = 0; if (k >= 0) for (const b of this.beds.values()) n += b.rows[k]!.length / 7; return n; }
  hide() { this.root.visible = false; }
  dispose() { this.dead = true; this.work.clear(); this.root.removeFromParent(); for (const s of this.shown) { for (const m of [s.near, s.far]) m?.dispose(); s.mat.dispose(); } for (const m of this.trash) m.dispose(); }
}

const CORAL: Rgb[] = [[0.95, 0.16, 0.08], [1, 0.42, 0.07], [0.85, 0.16, 0.42], [0.95, 0.7, 0.2], [0.75, 0.2, 0.7], [1, 0.5, 0.42], [0.9, 0.3, 0.2], [0.85, 0.8, 0.62]];
/** What grows in one particular sea, and in which colours. */
function palette(body: PlanetBody): Sort[] {
  const d = body.def, r = new Rng(hash32(d.seed, 0xc02a1)), odd = d.type === 'exotic', foul = d.type === 'toxic', leaf: Rgb = odd && d.flora ? d.flora.leaf : [0.2, 0.19, 0.045], hue = r.next(), pick = (i: number): Rgb => (odd ? hsl(hue + i * 0.13 + r.range(-0.05, 0.05), 0.7, 0.42) : foul ? mixRgb(CORAL[r.int(0, CORAL.length - 1)]!, [0.5, 0.48, 0.22], 0.72) : CORAL[(r.int(0, 1) + i * 3 + Math.floor(hue * 8)) % CORAL.length]!), pale = (c: Rgb, k = 0.45): Rgb => mixRgb(c, [0.85, 0.8, 0.7], k), dark = (c: Rgb, k = 0.35): Rgb => [c[0] * k, c[1] * k, c[2] * k];
  const rock = mixRgb(d.palette.rock, d.palette.low, 0.3), glow = odd ? 0.9 : foul ? 0.25 : 0.14, weed = mixRgb(leaf, [0.2, 0.17, 0.03], odd ? 0.25 : 0.6);
  const all: Sort[] = [
    { kind: 'stone', deep: [0.8, 3, 900, 2000], thick: 20, wide: 70, bare: 0.2, size: [0.5, 2.3], range: 78, max: 420, near: 12, fine: 36, loose: 0, shade: true, solid: [0.6, 0.55], a: mixRgb(rock, [0.2, 0.19, 0.17], 0.3), b: mixRgb(rock, pick(2), 0.28), rough: 0.92, lean: 0.3 },
    { kind: 'stack', deep: [12, 18, 600, 1500], thick: 1.1, wide: 260, bare: 0.52, size: [0.8, 1.7], range: 110, max: 60, near: 26, fine: 10, loose: 0, shade: true, solid: [1.7, 7.5], a: mixRgb(rock, [0.16, 0.16, 0.15], 0.3), b: mixRgb(rock, pick(4), 0.25), rough: 0.95, lean: 0.12 },
    { kind: 'kelp', deep: [5, 9, 22, 34], thick: foul ? 0 : 62, wide: 170, bare: 0.52, size: [0.8, 1.7], range: 80, max: 620, near: 12, fine: 64, loose: 0.085, soft: true, two: true, shade: true, a: dark(weed, 0.6), b: mixRgb(weed, [0.3, 0.23, 0.045], 0.5) },
    { kind: 'grass', deep: [1.2, 2.4, 11, 18], thick: 1500, wide: 60, bare: foul ? 0.55 : 0.46, size: [0.6, 1.25], range: 44, max: 4200, near: 14, fine: 700, loose: 0.3, soft: true, two: true, a: dark(mixRgb(leaf, [0.07, 0.16, 0.03], 0.6), 0.5), b: foul ? [0.24, 0.2, 0.05] : mixRgb(leaf, [0.17, 0.36, 0.06], 0.55) },
    { kind: 'feather', deep: [2, 4, 24, 40], thick: 85, wide: 45, bare: 0.45, reef: true, size: [0.5, 1.15], range: 34, max: 150, near: 34, fine: 60, loose: 0.25, soft: true, two: true, a: dark(pick(1), 0.4), b: pick(1) },
    { kind: 'fan', deep: [5, 9, 45, 80], thick: foul ? 0 : 48, wide: 90, bare: 0.42, reef: true, size: [0.6, 1.5], range: 56, max: 160, near: 14, fine: 44, loose: 0.035, shade: true, a: dark(pick(3), 0.7), b: pale(pick(3), 0.15), glow: glow * 0.6 },
    { kind: 'branch', deep: [2, 3.5, 20, 34], thick: foul ? 6 : 85, wide: 80, bare: 0.4, reef: true, size: [0.6, 1.5], range: 52, max: 230, near: 12, fine: 44, loose: 0, shade: true, a: pick(5), b: pale(pick(5), 0.55), glow: glow * 0.5 },
    { kind: 'brain', deep: [2, 3.5, 26, 45], thick: foul ? 0 : 46, wide: 80, bare: 0.4, reef: true, size: [0.5, 2], range: 56, max: 160, near: 10, fine: 22, loose: 0, shade: true, solid: [0.45, 0.5], a: dark(pick(6), 0.45), b: pale(pick(6), 0.2) },
    { kind: 'tubes', deep: [6, 10, 70, 130], thick: 30, wide: 100, bare: 0.44, reef: true, size: [0.7, 1.7], range: 56, max: 110, near: 11, fine: 18, loose: 0, shade: true, a: dark(pick(0), 0.7), b: pale(pick(0), 0.25), glow: glow * 0.3 },
    { kind: 'barrel', deep: [9, 14, 90, 160], thick: 5, wide: 120, bare: 0.42, reef: true, size: [0.8, 1.8], range: 64, max: 50, near: 12, fine: 9, loose: 0, shade: true, solid: [0.5, 1], a: dark(pick(7), 0.5), b: pick(7) },
    { kind: 'anemone', deep: [1.6, 3, 60, 200], thick: 44, wide: 50, bare: 0.4, reef: true, size: [0.6, 1.5], range: 34, max: 150, near: 34, fine: 60, loose: 0.22, soft: true, a: dark(pick(2), 0.5), b: pale(pick(2), 0.5), glow: glow * 1.6 + 0.05, rough: 0.45 },
    { kind: 'worms', deep: [35, 60, 2000, 3000], thick: 14, wide: 60, bare: 0.5, size: [0.8, 2], range: 60, max: 160, near: 60, fine: 60, loose: 0.04, soft: true, two: true, a: [0.5, 0.47, 0.4], b: odd ? hsl(hue, 0.8, 0.5) : foul ? [0.7, 0.75, 0.12] : [0.8, 0.09, 0.05], glow: 0.7 },
    { kind: 'star', deep: [1, 2, 60, 200], thick: 9, wide: 40, bare: 0.35, size: [0.7, 1.6], range: 26, max: 40, near: 9, fine: 12, loose: 0, a: pick(1), b: pale(pick(1), 0.3), lean: 0.2 },
    { kind: 'shell', deep: [0.6, 1.4, 30, 80], thick: 22, wide: 30, bare: 0.4, size: [0.6, 1.6], range: 20, max: 60, near: 7, fine: 14, loose: 0, a: [0.55, 0.42, 0.33], b: [0.8, 0.74, 0.66], rough: 0.4, lean: 0.3 },
    { kind: 'eels', deep: [4, 7, 40, 70], thick: 170, wide: 38, bare: 0.6, size: [0.7, 1.3], range: 38, max: 420, near: 38, fine: 420, loose: 0.22, shy: true, a: [0.3, 0.27, 0.2], b: mixRgb([0.75, 0.7, 0.55], pick(3), 0.3), lean: 0.05 },
    { kind: 'urchin', deep: [1.5, 3, 40, 90], thick: 14, wide: 35, bare: 0.45, reef: true, size: [0.7, 1.4], range: 28, max: 70, near: 28, fine: 70, loose: 0, two: true, a: [0.02, 0.012, 0.025], b: odd ? pick(3) : [0.07, 0.03, 0.08], rough: 0.35 },
  ];
  // Not every sea has everything. Rock, and something green, it does.
  return all.filter((s) => s.thick > 0 && (s.kind === 'stone' || s.kind === 'grass' || s.kind === 'kelp' || s.kind === 'worms' || r.chance(0.82)));
}

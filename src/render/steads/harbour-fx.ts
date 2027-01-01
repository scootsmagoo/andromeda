import * as THREE from 'three';
import { clamp, damp, type Rgb } from '../../core/math';
import { Rng } from '../../core/rng';
import { patchLit, type LitUniforms } from '../lit';
import { DEPTH_GLSL } from '../shaders/common';
import { Floating, Kit } from '../stationkit';
import type { World } from '../world';
import { M } from './harbour-mat';
import { type P3, dull } from './harbour-kit';

const OVER = { transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, side: THREE.DoubleSide } as const;
/** The light going round: two long cones of lit air. Added over the finished picture, so it asks for itself what is in the way. */
export class Beam {
  readonly mesh: THREE.Mesh; private u; private bin: { dispose(): void }[];
  constructor(world: World, parent: THREE.Object3D, at: { x: number; y: number; z: number }, colour: Rgb) {
    const g = new THREE.BufferGeometry(), L = 130, pos: number[] = [], q: number[] = [], idx: number[] = [], N = 14; for (const e of [-1, 1]) for (let i = 0; i <= N; i++) for (const t of [0, 1]) { const a = (i / N) * Math.PI * 2, r = 0.5 + t * 11; pos.push(e * (0.4 + t * L), Math.sin(a) * r, Math.cos(a) * r); q.push(t, 0); } for (let s = 0; s < 2; s++) for (let i = 0; i < N; i++) { const o = s * (N + 1) * 2 + i * 2; idx.push(o, o + 1, o + 3, o, o + 3, o + 2); } g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(q, 2)); g.setIndex(idx);
    this.u = { ...world.pipe.depthUniforms, uC: { value: new THREE.Color(...colour) }, uK: { value: 0 } };
    const m = new THREE.ShaderMaterial({ uniforms: this.u, ...OVER, vertexShader: 'varying float vT; varying vec3 vV; varying vec3 vA; void main() { vT = uv.x; vec4 v = modelViewMatrix * vec4(position, 1.0); vV = v.xyz; vA = normalize((modelViewMatrix * vec4(0.0, normalize(position.yz + vec2(1e-4)), 0.0)).xyz); gl_Position = projectionMatrix * v; }', fragmentShader: /* glsl */ `varying float vT; varying vec3 vV, vA; uniform vec3 uC; uniform float uK; uniform vec2 uRes; ${DEPTH_GLSL} void main() { float d = viewDepth(gl_FragCoord.xy / uRes), z = -vV.z; if (z < 0.3) discard; float rim = abs(dot(normalize(vA), normalize(vV))), a = pow(1.0 - vT, 1.7) * smoothstep(0.02, 0.9, rim) * smoothstep(0.0, 3.0, d - z) * smoothstep(0.3, 6.0, z); gl_FragColor = vec4(uC * uK * a, 0.0); }` });
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.position.set(at.x, at.y, at.z); parent.add(this.mesh); this.bin = [g, m];
  }
  set(turn: number, k: number) { this.mesh.rotation.y = turn; this.u.uK!.value = k; this.mesh.visible = k > 0.0005; }
  dispose() { this.mesh.removeFromParent(); for (const b of this.bin) b.dispose(); }
}

/** What she was: every plank of her, and a light in none of them. Patch metres, bow along +x. */
export class Ghost {
  readonly mesh: THREE.Mesh; private u; private bin: { dispose(): void }[]; k = 0;
  constructor(world: World, parent: THREE.Object3D, seed: number) {
    const k = new Kit(), r = new Rng(seed), n = 15, half = 15, H = 5.2, R = Array.from({ length: n }, (_, i) => { const t = (i / (n - 1)) * 2 - 1, w = 3.7 * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(t), t > 0 ? 2.2 : 4)), 0.6) + 0.04, sh = 1.8 * t * t + (t < -0.6 ? 1.4 : 0); return ([[1, 1], [1.06, 0.6], [0.85, 0.25], [0.3, 0.02], [-0.3, 0.02], [-0.85, 0.25], [-1.06, 0.6], [-1, 1]] as const).map(([a, b]) => [t * half, b * H + sh * b, a * w] as P3); });
    k.mat([1, 1, 1]).loft(R, { crease: 1, caps: false, paint: (i, j) => j !== 7 && !(j === 1 && i > 7 && i < 10) }); for (const [x, h] of [[-8, 15], [0.5, 19], [8, 15]] as const) { k.rod([x, 3, 0], [x, h, 0], 0.22, 6); for (const y of [h * 0.5, h * 0.78]) { const w = h * 0.3; k.rod([x, y, -w], [x, y, w], 0.1, 5); const N = 9; for (let i = 0; i < N; i++) for (let j = 0; j < 4; j++) { if (r.chance(0.18)) continue; const f = (a: number, b: number): P3 => [x + 0.3 + Math.sin(a * Math.PI) * 1.2 * Math.sin((b + 0.2) * 2), y - b * h * 0.24, (a - 0.5) * 2 * w]; k.quad(f(i / N, (j + 1) / 4), f((i + 1) / N, (j + 1) / 4), f((i + 1) / N, j / 4), f(i / N, j / 4)); } } k.rod([x, h - 1, 0], [x - 5, 4.5, 3.2], 0.03, 3); k.rod([x, h - 1, 0], [x - 5, 4.5, -3.2], 0.03, 3); } k.rod([14, 6, 0], [21, 8.5, 0], 0.18, 5);
    const g = k.build(); this.u = { ...world.pipe.depthUniforms, uK: { value: 0 }, uTime: { value: 0 }, uDetail: { value: world.tex.detail } };
    const m = new THREE.ShaderMaterial({ uniforms: this.u, ...OVER, vertexShader: 'uniform float uTime; varying vec3 vN, vV, vP; void main() { vP = position; vec3 p = position; p.z += sin(uTime * 0.7 + p.y * 0.25) * 0.05 * p.y; vec4 v = modelViewMatrix * vec4(p, 1.0); vV = v.xyz; vN = normalMatrix * normal; gl_Position = projectionMatrix * v; }', fragmentShader: /* glsl */ `varying vec3 vN, vV, vP; uniform float uK, uTime; uniform sampler2D uDetail; uniform vec2 uRes; ${DEPTH_GLSL} void main() { float d = viewDepth(gl_FragCoord.xy / uRes); if (d < -vV.z) discard; float f = pow(1.0 - abs(dot(normalize(vN + 1e-5), normalize(vV))), 1.6), w = texture2D(uDetail, vP.xy / 9.0 + vec2(uTime * 0.02, uTime * 0.05)).r, plank = 0.7 + 0.3 * step(0.12, fract(vP.y * 2.2)); gl_FragColor = vec4(vec3(0.25, 0.75, 0.62) * uK * (0.1 + 0.9 * f) * plank * smoothstep(0.28, 0.62, w + 0.18) * smoothstep(-0.2, 1.4, vP.y), 0.0); }` });
    this.mesh = new THREE.Mesh(g, m); this.mesh.visible = false; parent.add(this.mesh); this.bin = [g, m];
  }
  update(t: number, k: number) { this.k = k; this.u.uTime!.value = t % 3600; this.u.uK!.value = k; this.mesh.visible = k > 0.002; }
  dispose() { this.mesh.removeFromParent(); for (const b of this.bin) b.dispose(); }
}

interface Gull { x: number; y: number; z: number; r: number; flap: number; rate: number; open: number; bank: number; state: 'perch' | 'fly' | 'land'; t: number; cx: number; cz: number; R: number; h: number; dir: number; perch: number; size: number }
export interface Perch { x: number; y: number; z: number }
/** What goes round over the fish on this world: gulls, or whatever got there first. Moved here, one draw. */
export class Gulls {
  readonly mesh: THREE.Mesh; readonly all: Gull[] = []; private a: THREE.InstancedBufferAttribute; private b: THREE.InstancedBufferAttribute; private bin: { dispose(): void }[]; /** Somebody has just taken off at a spot. */ onRise: (g: Perch) => void = () => {};
  constructor(lit: LitUniforms, parent: THREE.Object3D, seed: number, private perches: readonly Perch[], n: number) {
    const r = new Rng(seed ^ 0x6a11), kind = r.int(0, 2), pale: Rgb = r.pick([[0.55, 0.54, 0.5], [0.5, 0.42, 0.36], [0.3, 0.38, 0.45]] as Rgb[]), back: Rgb = r.pick([[0.16, 0.18, 0.21], [0.3, 0.12, 0.08], [0.07, 0.1, 0.13]] as Rgb[]);
    const pos: number[] = [], nor: number[] = [], col: number[] = [], w: number[] = [], tri = (a: P3, b: P3, c: P3, q: Rgb, wg: number) => { const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], N = [u[1]! * v[2]! - u[2]! * v[1]!, u[2]! * v[0]! - u[0]! * v[2]!, u[0]! * v[1]! - u[1]! * v[0]!], l = Math.hypot(...N) || 1, s = N[1]! < 0 && wg ? -1 : 1; for (const p of [a, b, c]) { pos.push(...p); nor.push((s * N[0]!) / l, (s * N[1]!) / l, (s * N[2]!) / l); col.push(...q); w.push(wg); } };
    const body: [number, number, number][] = kind === 1 ? [[0.34, 0.02, 0.01], [0.15, 0.16, 0.05], [-0.1, 0.2, 0.05], [-0.34, 0.03, 0.02], [-0.9, 0.008, 0.008]] : [[0.36, 0.015, 0.015], [0.24, 0.055, 0.06], [0.05, 0.09, 0.1], [-0.18, 0.06, 0.065], [-0.38, 0.06, 0.015]];
    for (let i = 0; i < body.length - 1; i++) for (let j = 0; j < 6; j++) { const p = (q: readonly [number, number, number], jj: number): P3 => { const a = (jj / 6) * Math.PI * 2; return [Math.cos(a) * q[1], Math.sin(a) * q[2], q[0]]; }, A = p(body[i]!, j), B = p(body[i]!, j + 1), C = p(body[i + 1]!, j + 1), D = p(body[i + 1]!, j), c = j < 3 ? dull(pale, 0.9) : pale; tri(A, B, C, c, 0); tri(A, C, D, c, 0); }
    if (kind !== 1) { const k: Rgb = [0.6, 0.34, 0.05]; tri([0.012, 0, 0.35], [-0.012, 0, 0.35], [0, -0.025, 0.47], k, 0); tri([-0.012, 0.012, 0.35], [0.012, 0.012, 0.35], [0, -0.025, 0.47], k, 0); }
    for (const pair of kind === 2 ? [0.1, -0.14] : [0]) for (const e of [-1, 1]) { const s = kind === 1 ? 0.62 : kind === 2 ? 0.6 : 0.78, q0: P3 = [e * 0.05, 0.04, 0.14 + pair], q1: P3 = [e * 0.05, 0.04, -0.1 + pair], m0: P3 = [e * s * 0.45, 0.06, 0.2 + pair], m1: P3 = [e * s * 0.45, 0.05, -0.06 + pair], t: P3 = [e * s, 0.04, (kind === 1 ? -0.05 : -0.08) + pair]; tri(q0, m0, m1, back, e * 0.3); tri(q0, m1, q1, back, e * 0.3); tri(m0, t, m1, dull(back, 0.5), e); }
    // The weight of a wing vertex grows with how far out it is, which `w` only signs.
    for (let i = 0; i < w.length; i++) if (w[i]) w[i] = pos[i * 3]!;
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('aW', new THREE.Float32BufferAttribute(w, 1)); g.setAttribute('aA', (this.a = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage))); g.setAttribute('aB', (this.b = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage))); g.instanceCount = n;
    const turn = 'float fl = sin(aB.x) * 0.75 * aB.y, ax = abs(aW); ', R3 = 'vec3 gullTurn(vec3 q) { float cb = cos(aB.z), sb = sin(aB.z); q.xy = vec2(cb * q.x - sb * q.y, sb * q.x + cb * q.y); float c = cos(aA.w), s = sin(aA.w); return vec3(c * q.x + s * q.z, q.y, -s * q.x + c * q.z); }';
    const m = patchLit(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide }), lit, { key: 'gulls', vertPars: `attribute float aW; attribute vec4 aA, aB; ${R3}`, vertNormal: 'objectNormal = gullTurn(objectNormal);', vertBegin: `${turn} if (ax > 0.0) { transformed.x *= mix(0.16, 1.0, aB.y); transformed.z -= (1.0 - aB.y) * ax * 0.5; transformed.y += ax * (fl + 0.15 * aB.y) * (1.0 + 0.4 * ax); } transformed = gullTurn(transformed * aB.w) + aA.xyz;` });
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; parent.add(this.mesh); this.bin = [g, m];
    for (let i = 0; i < n; i++) { const p = perches.length ? i % perches.length : -1, sit = p >= 0 && i % 3 !== 0, q = sit ? perches[p]! : { x: 0, y: 15, z: 20 }; this.all.push({ x: q.x, y: q.y, z: q.z, r: r.range(0, 6.28), flap: r.range(0, 6), rate: r.range(7, 10), open: sit ? 0 : 1, bank: 0, state: sit ? 'perch' : 'fly', t: r.range(5, 60), cx: r.range(-50, 50), cz: r.range(5, 60), R: r.range(9, 26), h: r.range(8, 20), dir: r.chance(0.5) ? 1 : -1, perch: p, size: r.range(1, 1.35) * (kind === 1 ? 1.25 : 1) }); }
  }
  /** `to` is where the fish is, if any. */
  update(dt: number, me: { x: number; z: number }, to: { x: number; z: number } | null) {
    const R = Math.random; this.all.forEach((g, i) => {
      g.t -= dt; if (g.state === 'perch') { if (Math.hypot(me.x - g.x, me.z - g.z) < 4.5 || g.t < 0) { g.state = 'fly'; g.t = 14 + R() * 40; this.onRise(g); g.cx = to && R() < 0.6 ? to.x + (R() - 0.5) * 16 : (R() - 0.5) * 110; g.cz = to && R() < 0.6 ? to.z + (R() - 0.5) * 12 : 8 + R() * 70; g.R = 7 + R() * 20; g.h = 6 + R() * 13; } g.open += (0 - g.open) * damp(5, dt); g.bank = 0; }
      else {
        const p = g.state === 'land' ? this.perches[g.perch]! : null; if (g.state === 'fly' && g.t < 0) { if (this.perches.length && R() < 0.6) { const k = (R() * this.perches.length) | 0, q = this.perches[k]!; if (Math.hypot(me.x - q.x, me.z - q.z) > 9 && this.all.every((o) => o === g || o.perch !== k || o.state === 'fly')) { g.perch = k; g.state = 'land'; } } g.t = 12 + R() * 30; }
        let tx: number, ty: number, tz: number; if (p) { tx = p.x; ty = p.y; tz = p.z; } else { const a = Math.atan2(g.z - g.cz, g.x - g.cx) + 0.5 * g.dir; tx = g.cx + Math.cos(a) * g.R; tz = g.cz + Math.sin(a) * g.R; ty = g.h + 2 * Math.sin(g.flap * 0.03 + i); }
        const dx = tx - g.x, dy = ty - g.y, dz = tz - g.z, d = Math.hypot(dx, dz), want = Math.atan2(dx, dz); let e = want - g.r; e = Math.atan2(Math.sin(e), Math.cos(e)); const turn = clamp(e, -1, 1) * 1.9; g.r += turn * dt; g.bank += (clamp(-turn * 0.5, -0.8, 0.8) - g.bank) * damp(3, dt); const v = p ? Math.min(7, 1.2 + d * 0.8) : 7.5; g.x += Math.sin(g.r) * v * dt; g.z += Math.cos(g.r) * v * dt; g.y += clamp(dy, -2.5, 2.8) * dt * (p ? 1.4 : 0.8); if (p && d < 1) { g.x += dx * Math.min(1, dt * 6); g.z += dz * Math.min(1, dt * 6); g.y += dy * Math.min(1, dt * 6); if (Math.hypot(dx, dy, dz) < 0.12) { g.state = 'perch'; g.t = 20 + R() * 70; g.x = p.x; g.y = p.y; g.z = p.z; } }
        g.open += (1 - g.open) * damp(8, dt); g.flap += dt * g.rate * (dy > 0.5 || p ? 1.3 : Math.sin(this.t0 * 0.4 + i * 2) > 0.1 ? 0.9 : 0.02);
      }
      this.a.setXYZW(i, g.x, g.y + 0.11 * g.size, g.z, g.r); this.b.setXYZW(i, g.flap, g.open, g.bank, g.size);
    }); this.t0 += dt; this.a.needsUpdate = this.b.needsUpdate = true;
  }
  private t0 = 0;
  dispose() { this.mesh.removeFromParent(); for (const b of this.bin) b.dispose(); }
}

/** Small things carried, sorted and counted: one shape each, in the town's own stuff. */
export const smallCrate = (c: Rgb, wood: Rgb): THREE.BufferGeometry => { const k = new Kit(); k.mat(dull(wood, 1.3), M.plank, 2).box(0, 0, 0, 0.74, 0.56, 0.6); k.mat(c, K0, 1); for (const e of [-1, 1]) { k.box(e * 0.34, -0.01, 0, 0.1, 0.59, 0.63); } k.box(0, 0.16, 0.305, 0.6, 0.24, 0.02); k.box(0, 0.16, -0.305, 0.6, 0.24, 0.02); return k.build(); };
const K0 = 0;
export const smallFish = (c: Rgb, glow: boolean): THREE.BufferGeometry => { const k = new Kit(); k.mat(c, 0, 1).loft([-0.5, -0.32, 0, 0.3, 0.42].map((t, i) => { const w = [0.02, 0.07, 0.09, 0.03, 0.015][i]!, h = [0.03, 0.12, 0.15, 0.05, 0.03][i]!; return Array.from({ length: 7 }, (_, j) => { const a = (j / 7) * 6.2832; return [t, Math.cos(a) * w + 0.08, Math.sin(a) * h] as P3; }); })); k.mat(dull(c, 0.7)).tri([0.4, 0.08, 0], [0.62, 0.08, 0.16], [0.62, 0.08, -0.16]); k.mat([0.02, 0.02, 0.02]).ball(-0.36, 0.15, 0.05, 0.022, 6); if (glow) { k.glow([0.35, 1, 0.8], 5).ball(-0.56, 0.3, 0, 0.05, 8); k.mat(c).rod([-0.42, 0.15, 0], [-0.56, 0.28, 0], 0.012, 4); } return k.build(); };
export { Floating };

import * as THREE from 'three';
import type { Rgb } from '../../core/math';
import { hash32 } from '../../core/rng';
import type { LitUniforms } from '../lit';
import { K, type Kit } from '../stationkit';
import { glowMat, makeAir, officeMat, sees, still, Works } from '../strange/office-kit';
import { TOWER } from '../../universe/capital/palace/forms';

/** What the palace is dressed with: the mark, the line and the weight on it, and everybody who has come to look up. */
const INK: Rgb = [0.012, 0.011, 0.013], GILT: Rgb = [0.62, 0.42, 0.14];

/** His mark, facing +Z, `r` from the middle to a corner. Gilt on black, and never more than one to a wall. */
export function emblem(k: Kit, x: number, y: number, z: number, r: number, glow = 0) {
  const d = (q: number, e: number, c: Rgb, m: number) => { k.mat(c, m).quad([x - q, y, z + e], [x, y - q, z + e], [x + q, y, z + e], [x, y + q, z + e]); }, g = r * 0.02 + 0.01; d(r, 0, INK, K.metal); if (glow) { k.glow([1, 0.55, 0.22], glow).quad([x - r * 0.87, y, z + g], [x, y - r * 0.87, z + g], [x + r * 0.87, y, z + g], [x, y + r * 0.87, z + g]); } else d(r * 0.87, g, GILT, K.metal); d(r * 0.77, g * 2, INK, K.metal);
  if (glow) k.glow([1, 0.6, 0.28], glow); else k.mat(GILT, K.metal); for (const [a, w] of [[-0.24, 0.34], [0.03, 0.34], [0.3, 0.24]] as const) { const h = y - r * (a - w * 0.55), t = r * 0.16, W = w * r, lo = y - r * (a + w * 0.12); k.quad([x - W, h - t, z + g * 3], [x, lo - t * 1.25, z + g * 3], [x, lo, z + g * 3], [x - W, h, z + g * 3]); k.quad([x, lo - t * 1.25, z + g * 3], [x + W, h - t, z + g * 3], [x + W, h, z + g * 3], [x, lo, z + g * 3]); }
}
/** The bob, tip at 0: turned brass, as tall as a street of houses, with a collar for the line. */
export function bob(k: Kit) {
  const B = TOWER.BOB, h = B.belly - B.tip, t = B.crown - B.tip, r = B.r; k.mat([0.5, 0.52, 0.56], K.metal).lathe([[0.05, 0], [1.1, 5], [2.4, 11]], 32); k.mat([0.56, 0.37, 0.13], K.metal).lathe([[2.4, 11], [2.9, 11.2], [r * 0.5, h * 0.5], [r * 0.86, h * 0.82], [r * 0.97, h * 0.94]], 48); k.glow([1, 0.5, 0.2], 2.4).lathe([[r * 0.97, h * 0.94], [r, h * 0.96], [r, h * 1.0], [r * 0.97, h * 1.02]], 48);
  k.mat([0.56, 0.37, 0.13], K.metal).lathe([[r * 0.97, h * 1.02], [r * 0.94, h * 1.1], [r * 0.7, h * 1.3], [r * 0.34, h * 1.42], [r * 0.3, h * 1.5]], 48); k.mat([0.08, 0.075, 0.08], K.metal).lathe([[r * 0.3, h * 1.5], [r * 0.34, h * 1.52], [r * 0.34, h * 1.62], [r * 0.16, h * 1.66], [r * 0.12, t]], 32); for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.2832; k.glow([1, 0.56, 0.2], 1.5).rod([Math.cos(a) * r * 0.52, h * 0.52, Math.sin(a) * r * 0.52], [Math.cos(a) * r * 0.98, h * 0.95, Math.sin(a) * r * 0.98], 0.28, 5); }
  // A hook, for whatever it was lifted in by. Nobody took it off.
  k.mat([0.08, 0.075, 0.08], K.metal); let was: [number, number, number] = [1.6, 7.4, 0]; for (let i = 1; i <= 8; i++) { const a = (i / 8) * 3.6, p: [number, number, number] = [1.6 + Math.sin(a) * 1.3, 7.4 - 1.3 + Math.cos(a) * 1.3, 0]; k.rod(was, p, 0.16, 6); was = p; }
}
/** A line of light between two heights, never thinner than it can be seen. Goes among things that are added over the picture. */
export function thread(y0: number, y1: number, rgb: Rgb, w: number, u: { k: THREE.IUniform; t: THREE.IUniform }): THREE.Mesh {
  const g = new THREE.BufferGeometry(), N = 24, P: number[] = [], I: number[] = []; for (let i = 0; i <= N; i++) { P.push(-1, i / N, 0, 1, i / N, 0); if (i) I.push(i * 2 - 2, i * 2 - 1, i * 2 + 1, i * 2 - 2, i * 2 + 1, i * 2); } g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I);
  const m = new THREE.Mesh(g, glowMat({ uK: u.k, uT: u.t, uA: { value: new THREE.Vector3(y0, y1, w) }, uC: { value: new THREE.Vector3(...rgb) } }, 'uniform vec3 uA; varying vec2 vQ;', 'vec3 A = (modelViewMatrix * vec4(0.0, mix(uA.x, uA.y, position.y), 0.0, 1.0)).xyz, D = mat3(modelViewMatrix) * vec3(0.0, 1.0, 0.0), c = cross(D, A); vec3 s = c / max(length(c), 1e-4); float d = max(-A.z, 1.0), w = max(uA.z, d * 0.0022); vQ = vec2(position.x, mix(uA.x, uA.y, position.y)); vec4 v = vec4(A + s * position.x * w, 1.0); gl_Position = projectionMatrix * v;',
    'varying vec2 vQ; uniform float uK, uT; uniform vec3 uC;', 'float a = max(0.0, 1.0 - abs(vQ.x)), r = fract(vQ.y / 210.0 - uT * 0.35); gl_FragColor = vec4(uC * uK * (a * a * 0.5 + pow(a, 8.0) * 1.6) * (0.55 + 2.2 * pow(r, 12.0)), 1.0);')); m.frustumCulled = false; m.renderOrder = 6; return m;
}
/** The line down the middle of the Mile, in the road and under the water: `z1` is his end of it. `bend` is how far it has been allowed to wander, metres. */
export function roadline(spans: readonly (readonly [number, number, number])[], u: { k: THREE.IUniform; t: THREE.IUniform; bend: THREE.IUniform }): THREE.Mesh {
  const P: number[] = [], I: number[] = []; for (const [z0, z1, y] of spans) { const n = Math.max(1, Math.round((z1 - z0) / 2)); for (let i = 0; i <= n; i++) { const o = P.length / 3; P.push(-1, y, z0 + ((z1 - z0) * i) / n, 1, y, z0 + ((z1 - z0) * i) / n); if (i) I.push(o - 2, o, o - 1, o - 1, o, o + 1); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I);
  const m = new THREE.Mesh(g, glowMat({ uK: u.k, uT: u.t, uBend: u.bend }, 'varying vec2 vQ; uniform float uBend;', 'vec3 p = position; vQ = vec2(p.x, p.z); float d = length((modelViewMatrix * vec4(p, 1.0)).xyz); p.x = p.x * max(0.34, d * 0.0024) + uBend * (sin(p.z * 0.083) + 0.45 * sin(p.z * 0.21 + 1.0)); vec4 v = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * v;',
    'varying vec2 vQ; uniform float uK, uT;', 'float a = max(0.0, 1.0 - abs(vQ.x)), r = fract(vQ.y / 47.0 + uT * 0.4); gl_FragColor = vec4(vec3(1.0, 0.62, 0.3) * uK * (0.3 * a + 1.5 * pow(a, 4.0)) * (0.5 + 1.8 * pow(1.0 - r, 9.0)), 1.0);')); m.frustumCulled = false; m.renderOrder = 5; return m;
}

/** People by the hundred, outdoors, in one draw: a plain coat each. They cheer, or stand, or sit about, all together. */
export class Public {
  readonly mesh: THREE.InstancedMesh; private geo: THREE.BufferGeometry; private mat: THREE.MeshStandardMaterial; readonly air = makeAir(); readonly most: number;
  constructor(lit: LitUniforms, detail: THREE.Texture, most: number, depth: Record<string, THREE.IUniform>) {
    sees(depth); this.most = most; const s = new Works(), flat = (z: number, draw: () => void) => { const from = s.count; draw(); for (let i = from * 3; i < s.p.length; i += 3) { s.p[i + 2]! *= z; const nz = s.n[i + 2]! / z, l = Math.hypot(s.n[i]!, s.n[i + 1]!, nz) || 1; s.n[i]! /= l; s.n[i + 1]! /= l; s.n[i + 2] = nz / l; } };
    // Some two hundred triangles: legs, a coat with a waist to it, sleeves, a head and hair. What moves goes by where it is: below 0.8 legs, beyond 0.27 arms.
    s.ink('cloth', [0.34, 0.32, 0.32]); for (const q of [-1, 1]) s.rod([q * 0.1, 0, 0.01], [q * 0.095, 0.79, 0], 0.06, 0.085, 5, false); s.ink('cloth', [1, 1, 1]); flat(0.64, () => s.lathe([[0.235, 0.7], [0.205, 0.98], [0.235, 1.24], [0.215, 1.4], [0.07, 1.5]], 9));
    for (const q of [-1, 1]) s.rod([q * 0.29, 1.42, 0], [q * 0.33, 0.82, 0.05], 0.066, 0.045, 5, false); s.ink('plaster', [0.45, 0.28, 0.2]); flat(1.12, () => s.lathe([[0.05, 1.47], [0.085, 1.56], [0.105, 1.66], [0.085, 1.76], [0, 1.8]], 8)); s.ink('plaster', [0.06, 0.035, 0.02]).at(0, 0, -0.018, () => flat(1.14, () => s.lathe([[0.1, 1.62], [0.114, 1.7], [0.088, 1.79], [0, 1.825]], 8)));
    this.air.uThick.value = 0; this.geo = s.make(); this.mat = officeMat(still(lit), detail, this.air, { key: 'pubo', pars: 'uniform float uWake, uWave;', wave: `float sd = fract(sin(dot(instanceMatrix[3].xz, vec2(12.9898, 7.233))) * 437.58), jp = uWake * abs(sin(uT * (4.4 + sd * 1.4) + sd * 40.0)); transformed.y += jp * 0.16; if (abs(position.x) > 0.27 && position.y > 0.5) { float up = smoothstep(0.25, 0.8, uWake) * step(sd, 0.3 + uWake * 0.6); transformed.y = mix(transformed.y, 2.84 - transformed.y + jp * 0.2, up); }
      float wk = uWave * sin(uT * 6.3 + sd * 50.0); if (position.y < 0.8) transformed.z += wk * 0.3 * (0.85 - position.y) * sign(position.x); transformed.y += uWave * 0.04 * abs(wk);` });
    this.mesh = new THREE.InstancedMesh(this.geo, this.mat, most); this.mesh.count = 0; this.mesh.frustumCulled = false; this.mesh.receiveShadow = true;
  }
  /** Puts them down, each at x, y, z and facing. */
  place(list: readonly (readonly [number, number, number, number])[], seed = 1, grey = false) {
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), U = new THREE.Vector3(0, 1, 0), P = new THREE.Vector3(), S = new THREE.Vector3(), C = new THREE.Color(), D: readonly Rgb[] = grey ? [[0.16, 0.155, 0.15]] : [[0.05, 0.07, 0.12], [0.16, 0.13, 0.1], [0.22, 0.05, 0.04], [0.08, 0.14, 0.1], [0.3, 0.26, 0.2], [0.07, 0.065, 0.07], [0.3, 0.18, 0.05], [0.14, 0.09, 0.18]];
    const n = (this.mesh.count = Math.min(list.length, this.most)); for (let i = 0; i < n; i++) { const [x, y, z, a] = list[i]!, h = hash32(seed, i), s = grey ? 1 : 0.9 + (h % 24) * 0.01; M.compose(P.set(x, y, z), Q.setFromAxisAngle(U, a), S.set(s, s, s)); this.mesh.setMatrixAt(i, M); this.mesh.setColorAt(i, C.setRGB(...D[(h >>> 8) % D.length]!)); } this.mesh.instanceMatrix.needsUpdate = true; if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
  /** 0 still to 1 beside themselves; and how fast they are walking. */
  mood(t: number, cheer: number, walk = 0) { this.air.uT.value = t % 3600; this.air.uWake.value = cheer; this.air.uWave.value = walk; }
  dispose() { this.geo.dispose(); this.mat.dispose(); this.mesh.dispose(); }
}

/** The galaxy on a table, as it is and as he would have it: every star of it can be drawn up in a row, a part at a time. */
export class StarTable {
  readonly points: THREE.Points; readonly done = { value: [0, 0, 0, 0, 0] }; private u = { uK: { value: 1 }, uT: { value: 0 }, uDone: this.done, uPx: { value: 1 } }; private g = new THREE.BufferGeometry(); private m: THREE.ShaderMaterial;
  constructor(r: number, n = 5200) {
    const P: number[] = [], Q: number[] = [], A: number[] = [], side = Math.ceil(Math.sqrt(n / 5)); for (let i = 0; i < n; i++) { const reg = i % 5, j = Math.floor(i / 5), h = hash32(i, 91), f = ((h & 1023) + 0.5) / 1024, e = ((h >>> 10) & 1023) / 1024 - 0.5, v = ((h >>> 20) & 1023) / 1024 - 0.5, a = reg * 1.2566 + Math.pow(f, 0.7) * 3.4 + e * 0.7 * (1.2 - f), q = r * (0.06 + 0.94 * f); P.push(Math.cos(a) * q, v * r * 0.13 * (1.15 - f), Math.sin(a) * q); const u = ((j % side) + 0.5) / side, w = (Math.floor(j / side) + 0.5) / side; Q.push((reg - 2 + (u - 0.5) * 0.86) * r * 0.4, 0, (w - 0.5) * r * 1.5); A.push(reg, 0.5 + ((h >>> 5) & 255) / 255); }
    this.g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); this.g.setAttribute('aQ', new THREE.Float32BufferAttribute(Q, 3)); this.g.setAttribute('aA', new THREE.Float32BufferAttribute(A, 2));
    this.m = glowMat(this.u, 'attribute vec3 aQ; attribute vec2 aA; uniform float uT, uPx, uDone[5]; varying vec3 vC;', 'float dn = aA.x < 0.5 ? uDone[0] : aA.x < 1.5 ? uDone[1] : aA.x < 2.5 ? uDone[2] : aA.x < 3.5 ? uDone[3] : uDone[4]; float s = sin(uT * 0.05), c = cos(uT * 0.05); vec3 p = vec3(c * position.x - s * position.z, position.y, s * position.x + c * position.z); p = mix(p, aQ, smoothstep(0.0, 1.0, dn)); vec4 v = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * v; gl_PointSize = clamp(uPx * 0.034 * aA.y / max(-v.z, 0.3), 1.0, 9.0); vec3 col = aA.x < 0.5 ? vec3(1.0, 0.75, 0.45) : aA.x < 1.5 ? vec3(0.5, 0.8, 1.0) : aA.x < 2.5 ? vec3(0.65, 1.0, 0.7) : aA.x < 3.5 ? vec3(0.9, 0.6, 1.0) : vec3(1.0, 0.95, 0.8); vC = mix(col, vec3(0.5, 0.5, 0.52) * 0.45, dn) * aA.y;', 'varying vec3 vC; uniform float uK;', 'vec2 q = gl_PointCoord * 2.0 - 1.0; float r = dot(q, q); if (r > 1.0) discard; gl_FragColor = vec4(vC * uK * (1.0 - r), 1.0);');
    this.points = new THREE.Points(this.g, this.m); this.points.frustumCulled = false; this.points.renderOrder = 6; const s = new THREE.Vector2(); this.points.onBeforeRender = (q) => { this.u.uPx.value = q.getDrawingBufferSize(s).y; };
  }
  update(t: number, k: number) { this.u.uT.value = t % 3600; this.u.uK.value = k; }
  dispose() { this.g.dispose(); this.m.dispose(); }
}

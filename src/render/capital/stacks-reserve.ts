import * as THREE from 'three';
import { GATE } from './stacks-gate';
import { K, Kit } from '../stationkit';
import type { Rng } from '../../core/rng';
import type { Lamp } from '../colonykit';
import { GRATE, LODGE, TOP, TOWER, TOWERS, WALL } from '../../universe/capital/stacks/reserve';

/** Belvedere, drawn: one tower twelve times, one tree twelve times, and the lamps, which are a sum done in the shader so that no two towers can ever differ until they are allowed to. */

/** Everything on one tower that is not its walls: glass, balconies, a porch. */
export function tower(k: Kit) {
  const T = TOWER, h = T.half, w = (h * 2) / 6; for (let s = 0; s < 4; s++) k.at(0, 0, 0, () => {
    for (let f = 0; f < T.floors; f++) { const y = T.base + f * T.storey; k.mat([0.03, 0.045, 0.06], K.glass); for (let c = 0; c < 6; c++) { const x = -h + (c + 0.5) * w; k.quad([x - 0.72, y + 0.6, h + 0.03], [x + 0.72, y + 0.6, h + 0.03], [x + 0.72, y + 2.6, h + 0.03], [x - 0.72, y + 2.6, h + 0.03]); } if (s % 2 === 0) { k.mat([0.7, 0.69, 0.66]).box(0, y - 0.12, h + 0.65, h * 1.9, 0.16, 1.3); k.mat([0.42, 0.44, 0.45]).box(0, y + 0.95, h + 1.25, h * 1.9, 0.06, 0.06); } else if (f % 5 === 0) k.mat([0.7, 0.69, 0.66]).box(0, y - 0.1, h + 0.1, h * 2 + 0.3, 0.14, 0.24); }
  }, (s * Math.PI) / 2);
  k.at(0, 0, h + 1.5, () => { k.mat([0.58, 0.44, 0.2]).box(0, 3.5, 0.9, 4.6, 0.22, 2); for (const s of [-1, 1]) k.box(s * 2, 0, 1.6, 0.24, 3.5, 0.24); k.mat([0.05, 0.14, 0.12], K.glass).quad([-1.4, 0.1, 0.05], [1.4, 0.1, 0.05], [1.4, 3, 0.05], [-1.4, 3, 0.05]); k.mat([0.58, 0.44, 0.2]).box(0, 0.05, 0.07, 0.06, 3, 0.05); k.glow([1, 0.86, 0.66], 4).box(0, 3.4, 0.9, 1.4, 0.06, 0.5); });
}
/** One tree, clipped. */
export function topiary(k: Kit) { k.mat([0.62, 0.61, 0.58]).box(0, 0, 0, 2.2, 0.7, 2.2, 0.05); k.mat([0.12, 0.07, 0.04]).rod([0, 0.6, 0], [0, 2.3, 0], 0.11, 6); k.mat([0.05, 0.12, 0.04], K.leaf).ball(0, 3.1, 0, 1.25, 12); k.ball(0, 4.7, 0, 0.75, 10); }
/** The garden and the wall's own trimmings. */
export function garden(k: Kit, r: Rng, lamps: Lamp[]) {
  const W = WALL.half; k.mat([0.6, 0.59, 0.55], K.tile); const way = (x0: number, z0: number, x1: number, z1: number) => k.sheet([x0, 0.05, z1], [x1 - x0, 0, 0], [0, 0, z0 - z1], 4); way(-4, -72, 4, 79); way(-70, 0, -4, 6); way(4, 0, 70, 6); way(-70, -41, -4, -36); way(4, -41, 70, -36); way(-70, 43, -4, 48); way(4, 43, 70, 48);
  // Mown in stripes, up and down, by order: the green of a lawn and not of a billiard table.
  for (const s of [-1, 1]) for (const [z0, z1] of [[-76, -42], [-35, -1], [7, 42], [49, 78]] as const) { const a = s < 0 ? -78 : 5, b = s < 0 ? -5 : 78, n = 14, w = (b - a) / n; for (const odd of [0, 1]) { k.mat(odd ? [0.068, 0.115, 0.04] : [0.088, 0.142, 0.05], K.leaf); for (let i = odd; i < n; i += 2) k.sheet([a + i * w, 0.04, z1], [w, 0, 0], [0, 0, z0 - z1], 2); } k.mat([0.055, 0.1, 0.038], K.leaf); k.box((a + b) / 2, 0, z0, b - a, 0.55, 0.5, 0.06); k.box((a + b) / 2, 0, z1, b - a, 0.55, 0.5, 0.06); }
  // A fountain that has never been switched on, and lamps along the one path.
  k.mat([0.66, 0.65, 0.62]).at(0, 0, 3, () => { k.lathe([[4.6, 0], [4.6, 0.6], [4.2, 0.7], [4.1, 0.2], [0.8, 0.2], [0.6, 1.6], [1.6, 2], [1.5, 2.1], [0.2, 1.8], [0, 2.6]], 24); });
  for (let i = 0; i < 7; i++) for (const s of [-1, 1]) { const z = 68 - i * 21; if (Math.abs(z - 3) < 6) continue; k.mat([0.5, 0.4, 0.2]).rod([s * 4.9, 0, z], [s * 4.9, 3.5, z], 0.05, 6); k.glow([1, 0.9, 0.74], 6).ball(s * 4.9, 3.7, z, 0.2, 10); lamps.push({ x: s * 4.9, y: 3.5, z, c: [1, 0.88, 0.7], p: 7, r: 12 }); k.mat([0.5, 0.49, 0.46]).box(s * 6.4, 0, z - 8, 0.6, 0.45, 2.2, 0.04); }
  // The wall: smooth, with lamps along the top that look outwards.
  for (let i = -3; i <= 3; i++) for (const [x, z] of [[-W, i * 24], [W, i * 24], [i * 24, -W], [i * 24, W]] as const) { if (z === W && Math.abs(x) < 10) continue; k.mat([0.3, 0.31, 0.33]).box(x, WALL.h, z, 0.5, 0.5, 0.5, 0.05); k.glow([0.95, 0.97, 1], 7).ball(x, WALL.h + 0.62, z, 0.14, 8); lamps.push({ x: x * 1.02, y: WALL.h + 0.5, z: z * 1.02, c: [0.9, 0.95, 1], p: 9, r: 15 }); }
  // His mark over the gate: three chevrons in a diamond, and under it one word.
  GATE(k); k.mat([0.12, 0.12, 0.13]).box(GRATE.x, 0, GRATE.z, 2.4, 0.12, 2.4); k.mat([0.03, 0.03, 0.035]); for (let i = 0; i < 8; i++) k.box(GRATE.x - 1 + i * 0.285, 0.12, GRATE.z, 0.1, 0.05, 2.1); const L = LODGE; k.mat([0.58, 0.44, 0.2]).box(L.x, 0, L.z - L.hz - 0.08, 1.5, 2.6, 0.12); k.mat([0.05, 0.14, 0.12]).box(L.x, 0.1, L.z - L.hz - 0.15, 1.2, 2.3, 0.08); k.glow([1, 0.8, 0.5], 4.5); for (const s of [-1, 1]) k.quad([L.x + s * 4 + 0.9, 1, L.z - L.hz - 0.04], [L.x + s * 4 - 0.9, 1, L.z - L.hz - 0.04], [L.x + s * 4 - 0.9, 2.5, L.z - L.hz - 0.04], [L.x + s * 4 + 0.9, 2.5, L.z - L.hz - 0.04]); lamps.push({ x: L.x, y: 3, z: L.z - L.hz - 1.5, c: [1, 0.8, 0.5], p: 9, r: 10 }); void r; void TOP;
}
export const LEAF = WALL.gate;
/** Half of the gate: bars, and a great deal of them. */
export function leaf(k: Kit) { const w = LEAF; k.mat([0.08, 0.085, 0.09]); k.box(w / 2, 0.2, 0, w, 1.5, 0.16); k.box(w / 2, 5.6, 0, w, 0.2, 0.2); k.box(w / 2, 2.9, 0, w, 0.14, 0.16); for (let i = 0; i <= 16; i++) { const x = (i / 16) * w; k.box(x, 0.2, 0, 0.14, 6.1, 0.14); k.mat([0.58, 0.44, 0.2]).box(x, 6.3, 0, 0.14, 0.34, 0.14); k.mat([0.08, 0.085, 0.09]); } }
/** The lamps. `uN` is the minute of the drum; `uFree` from 0 to 1 is how many of them have somebody behind them instead. */
export function lampMesh(own: <T extends { dispose(): void }>(x: T) => T, u: { uN: { value: number }; uFree: { value: number }; uPow: { value: number } }): THREE.Mesh {
  const p: number[] = [], uv: number[] = [], id: number[] = [], ix: number[] = [], h = TOWER.half, y0 = TOWER.base, y1 = TOP, e = 0.07; TOWERS.forEach((t, n) => { for (let s = 0; s < 4; s++) { const a = (s * Math.PI) / 2, c = Math.cos(a), q = Math.sin(a), at = p.length / 3; for (const [i, j] of [[-1, 0], [1, 0], [1, 1], [-1, 1]] as const) { const x = i * h, z = h + e; p.push(t.x + x * c + z * q, j ? y1 : y0, t.z - x * q + z * c); uv.push((i + 1) * 3, j * TOWER.floors); id.push(n, s); } ix.push(at, at + 1, at + 2, at, at + 2, at + 3); } });
  const g = own(new THREE.BufferGeometry()); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('aId', new THREE.Float32BufferAttribute(id, 2)); g.setIndex(ix); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 50, 0), 130);
  const m = own(new THREE.ShaderMaterial({ uniforms: u, vertexShader: `#include <common>
    #include <logdepthbuf_pars_vertex>
    attribute vec2 aId; varying vec2 vW; varying vec2 vI; void main() { vW = uv; vI = aId; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    #include <logdepthbuf_vertex>
    }`, fragmentShader: `#include <common>
    #include <logdepthbuf_pars_fragment>
    varying vec2 vW; varying vec2 vI; uniform float uN, uFree, uPow; float h(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
    void main() {
      #include <logdepthbuf_fragment>
      vec2 c = floor(vW), q = fract(vW); float f = c.y, k = c.x, soft = fwidth(vW.x);
      float n = mod(f * 7.0 + k * 13.0 + mod(f * k, 5.0) * 3.0 + mod(uN, 8.0) * 11.0, 17.0), on = step(n, 6.5); vec3 col = vec3(1.0, 0.86, 0.66);
      vec3 w = vec3(c, vI.x * 7.0 + vI.y); float live = step(h(w), 0.55); vec3 warm = mix(vec3(1.0, 0.56, 0.22), vec3(1.0, 0.86, 0.5), h(w + 3.0)); warm = mix(warm, vec3(0.35, 0.7, 1.0), step(0.93, h(w + 5.0))) * (0.5 + 0.9 * h(w + 9.0)); float turn = step(h(w + 11.0), uFree); on = mix(on, live, turn); col = mix(col, warm, turn);
      float in1 = step(0.21, q.x) * step(q.x, 0.79) * step(0.19, q.y) * step(q.y, 0.81); float cut = 1.0 - 0.45 * step(0.5, q.x) * turn; if (soft < 0.5 && in1 * on < 0.5) discard; float a = soft < 0.5 ? 1.0 : 0.36 * on; if (a <= 0.01) discard; gl_FragColor = vec4(col * uPow * a * cut, 0.0);
    }` })); return new THREE.Mesh(g, m);
}

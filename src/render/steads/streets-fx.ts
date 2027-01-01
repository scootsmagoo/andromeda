import * as THREE from 'three';
import type { Rgb } from '../../core/math';
import { Rng } from '../../core/rng';
import { flames, motes, type Works } from '../civic/live';

/** What goes up on a feast: rockets, and lanterns let go of. All of it moved by the card; the script only needs to know when to go bang. */
export const ROCKETS = 7, EACH = 174, EVERY = 6.4;
const off = (i: number) => (i * 0.618) % 1;
/** Which rockets burst between two readings of the clock. */
export function bursts(t0: number, t1: number, fn: (i: number) => void) { for (let i = 0; i < ROCKETS; i++) { const f = (t: number) => t / EVERY + off(i) - 0.3; if (Math.floor(f(t1)) > Math.floor(f(t0))) fn(i); } }
export function fireworks(g: THREE.Object3D, w: Works, own: readonly Rgb[]): THREE.Mesh {
  const a: number[][] = [], b: number[][] = []; for (let i = 0; i < ROCKETS; i++) for (let j = 0; j < EACH; j++) { const c = own[(i + (j % 3 === 0 ? 1 : 0)) % own.length]!; a.push([i, off(i), j / EACH, j]); b.push([0.35 + c[0], 0.3 + c[1], 0.25 + c[2], i % 3]); }
  return motes(g, w, a, b, `
    float q = t / ${EVERY.toFixed(2)} + aA.y, n = floor(q), f = fract(q), s = n * 17.0 + aA.x * 5.3; float az = 6.2832 * h(s), far = 20.0 + 75.0 * h(s + 1.0), top = 62.0 + 40.0 * h(s + 2.0);
    vec3 o = vec3(cos(az) * far, 0.0, sin(az) * far), e = o + vec3(8.0 * (h(s + 3.0) - 0.5), top, 8.0 * (h(s + 4.0) - 0.5));
    if (f < 0.3) { float k = f / 0.3 - aA.z * 0.14; p = mix(o, e, clamp(1.0 - (1.0 - k) * (1.0 - k), 0.0, 1.0)); c = vec3(1.0, 0.6, 0.25) * 1.6 * step(0.0, k) * (1.0 - aA.z); size = 0.24; }
    else { float m = floor(aA.w / 3.0), lag = aA.w - m * 3.0, u0 = (f - 0.3) / 0.7, u = max(0.0, u0 - lag * 0.022), y = 1.0 - 2.0 * (m + 0.5) / ${EACH / 3}.0, r = sqrt(max(0.0, 1.0 - y * y)), g1 = m * 2.39996; vec3 d = vec3(cos(g1) * r, y, sin(g1) * r); if (aB.w > 1.5) { d = vec3(cos(g1), 0.12 * sin(g1 * 3.0), sin(g1)); } else if (aB.w > 0.5) d.y = abs(d.y) * 1.3;
      float R = 31.0 * (1.0 - exp(-u * 5.0)); p = e + d * R - vec3(0.0, 15.0 * u * u, 0.0); float tw = 0.6 + 0.4 * sin(t * 31.0 + m * 7.0); c = mix(vec3(1.0, 0.95, 0.8) * 6.0, aB.rgb * aB.rgb * 4.2, smoothstep(0.0, 0.1, u)) * (1.0 - smoothstep(0.45, 1.0, u)) * mix(1.0, tw, smoothstep(0.3, 0.6, u)) * (1.0 - lag * 0.3); size = 0.6 - lag * 0.15; }`, { reach: 400, day: 0.25 });
}
/** Lanterns let go of all together: `uGo` is the clock when they were. */
export function skyLanterns(g: THREE.Object3D, w: Works, spots: readonly (readonly [number, number, number])[], go: THREE.IUniform<number>): THREE.Mesh {
  const r = new Rng(77), a: number[][] = [], b: number[][] = []; for (let i = 0; i < 260; i++) { const s = spots[i % spots.length]!; a.push([s[0] + r.range(-5, 5), s[1] + r.range(0.6, 1.7), s[2] + r.range(-5, 5), r.next()]); b.push([r.range(0.8, 1.15), r.range(0, 9), r.next(), 0]); }
  return motes(g, w, a, b, `float u = max(0.0, t - uGo - aB.y); p = aA.xyz + vec3(0.0, u * aB.x * 1.5, 0.0) + vec3(sin(u * 0.21 + aA.w * 6.3) + u * 0.34, 0.0, cos(u * 0.17 + aB.z * 6.3) + u * 0.13) * smoothstep(0.0, 9.0, u) * 1.4; c = vec3(1.0, 0.46, 0.13) * (1.5 + 0.3 * sin(t * 5.0 + aA.w * 40.0)) * step(0.0, t - uGo) * (1.0 - smoothstep(110.0, 190.0, u)); size = 0.24;`, { u: { uGo: go }, reach: 500, day: 0.6 });
}
export const fire = (g: THREE.Object3D, w: Works, x: number, y: number, z: number) => flames(g, w, [{ x, y, z, r: 1.5, h: 4.4 }, { x: x + 0.7, y: y + 0.3, z: z + 0.3, r: 1, h: 3 }, { x: x - 0.6, y: y + 0.2, z: z - 0.5, r: 1, h: 3.2 }]);

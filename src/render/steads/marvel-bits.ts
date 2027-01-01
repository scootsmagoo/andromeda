import * as THREE from 'three';
import { TAU, lerp, type Rgb } from '../../core/math';
import type { Noise } from '../../core/noise';
import { S, type Clay, type Pt } from './marvel-clay';

/** Shapes that more than one marvel has a use for. */
type Paint = (a: number, v: number, p: Pt) => void;
/** A lump of something, wider than it is high or the other way, and rough. `flat` squares off the top so that it can be stood on. */
export function* lump(k: Clay, N: Noise, x: number, y: number, z: number, rx: number, ry: number, rz: number, n: number, paint: Paint, o: { rough?: number; grain?: number; flat?: number; soft?: boolean } = {}): Generator<void, void> {
  const rough = o.rough ?? 0.25, g = o.grain ?? 1.6, flat = o.flat ?? 0;
  yield* k.turned(n, Math.max(4, Math.round(n * 0.6)), x, z, (a, v, p) => { const t = (v - 0.5) * Math.PI, c = Math.cos(t), s = Math.sin(t), cx = Math.cos(a) * c, cz = Math.sin(a) * c, q = 1 + rough * (N.get(cx * g + x * 0.13, s * g + y * 0.11, cz * g + z * 0.17) + 0.45 * N.get(cx * g * 2.7 + z, s * g * 2.7, cz * g * 2.7 + x)), h = s > 0 && flat ? Math.min(s, lerp(s, 0.28 + s * 0.06, flat)) : s; paint(a, v, p); return [Math.hypot(cx * rx, cz * rz) * q * (flat && s > 0 ? 1 + flat * 0.12 : 1), y + h * ry * (flat && s > 0.3 ? 1 + (q - 1) * 0.3 : q)]; }, { soft: o.soft });
}
/** A little round house on a ledge: wall, a hat of a roof, and a lit window or three. */
export function* hutlet(k: Clay, x: number, y: number, z: number, r: number, face: number, wall: Rgb, roof: Rgb, lamp: Rgb): Generator<void, void> {
  yield* k.turned(14, 4, x, z, (a, v, p) => { const d = Math.cos(a - face), w = v > 0.3 && v < 0.8 && Math.abs(Math.sin(a * 2.5)) > 0.82; p.k = S.bark; p.c = w ? lamp : d > 0.9 && v < 0.8 ? [0.03, 0.02, 0.015] : wall; p.glow = w ? 0.7 : 0; p.ao = 0.7; return [r * (1 + 0.06 * v), y - 0.6 + v * (r * 1.2 + 0.6)]; });
  yield* k.turned(14, 5, x, z, (_a, v, p) => { p.k = S.bark; p.c = roof; p.lie = 0.7; return [Math.max(0.01, r * 1.55 * (1 - v) ** 0.8), y + r * 1.08 + v * v * r * 1.5]; });
}
/** So many leaves from one point, up and out. About a metre long, for whoever plants it to make larger. */
export function tuft(leaves: number, wide: number, droop: number, seed = 1): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], idx: number[] = [], rnd = (i: number) => { const s = Math.sin(i * 127.1 + seed * 31.7) * 43758.5453; return s - Math.floor(s); }, H = [[0, 0.16], [0.4, 1], [0.75, 0.7], [1, 0.04]] as const;
  for (let l = 0; l < leaves; l++) {
    const a = l * 2.4 + rnd(l) * 0.7, t = 0.2 + 1.15 * Math.sqrt((l + 0.5) / leaves), ca = Math.cos(a), sa = Math.sin(a), long = 0.7 + rnd(l + 50) * 0.5, tw = (rnd(l + 90) - 0.5) * 0.9, at = pos.length / 3;
    for (const [v, w] of H) { const d = t + v * v * droop, rr = Math.sin(d) * v * long * 0.95 + 0.04, y = Math.cos(d) * v * long, sx = -sa * Math.cos(tw), sz = ca * Math.cos(tw), sy = Math.sin(tw), nx = ca * -Math.cos(d), ny = Math.sin(d), nz = sa * -Math.cos(d); for (const s of [-1, 0, 1]) { const h = (w * wide * s) / 2, dip = s ? 0.0 : -0.06 * w; pos.push(ca * rr + sx * h + nx * dip, y + sy * h + ny * dip, sa * rr + sz * h + nz * dip); nor.push(nx * 0.5 + ca * 0.35, Math.abs(ny) * 0.5 + 0.55, nz * 0.5 + sa * 0.35); uv.push(s / 2 + 0.5, v); } }
    for (let j = 0; j < 3; j++) for (let i = 0; i < 2; i++) { const o = at + j * 3 + i; idx.push(o, o + 1, o + 4, o, o + 4, o + 3); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeBoundingSphere(); return g;
}
const Q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), N1 = new THREE.Vector3(), P = new THREE.Vector3(), Z = new THREE.Vector3(), R = new THREE.Quaternion();
/** Where a tuft goes: at a spot, standing along a direction, turned and so large. */
export const plant = (x: number, y: number, z: number, nx: number, ny: number, nz: number, turn: number, s: number, tall = 1) => { N1.set(nx, ny, nz).normalize(); Q.setFromUnitVectors(Y, N1).multiply(R.setFromAxisAngle(Y, turn)); return new THREE.Matrix4().compose(P.set(x, y, z), Q, Z.set(s, s * tall, s)); };
/** Smoothly through some points, for a spine. */
export const through = (pts: readonly (readonly number[])[]) => (v: number, o: number[]) => { const n = pts.length - 1, f = Math.min(n - 1e-6, Math.max(0, v * n)), i = Math.floor(f), t = f - i, p0 = pts[Math.max(0, i - 1)]!, p1 = pts[i]!, p2 = pts[i + 1]!, p3 = pts[Math.min(n, i + 2)]!; for (let c = 0; c < 4; c++) { const a = p0[c]!, b = p1[c]!, d = p2[c]!, e = p3[c]!; o[c] = c === 3 ? b + (d - b) * t : 0.5 * (2 * b + (d - a) * t + (2 * a - 5 * b + 4 * d - e) * t * t + (3 * b - a - 3 * d + e) * t * t * t); } };
export { TAU };

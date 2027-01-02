import type * as THREE from 'three';
import { clamp, type Vec3 } from '../../core/math';
import type { Solid } from '../../game/strange/house/solid';

export interface Lamp { p: Vec3; k: number; /** Metres it matters for. */ r: number }
/** Where light comes in: a round hole, the middle of it, and the way it faces. */
export interface Hole { p: Vec3; n: Vec3; r: number }
/**
 * Works out what each corner of a drawing sees of up to six windows, of the lamps, and of everything else. In slices: call it until it is done, then say `needsUpdate`.
 * Kept as square roots, because light is mostly small and bytes are mostly not.
 */
export function* bake(g: THREE.BufferGeometry, S: Solid, holes: readonly Hole[], lamps: readonly Lamp[], gain = 3.2): Generator<void, void> {
  const P = g.attributes.position!.array as Float32Array, Nn = g.attributes.normal!.array as Int16Array, A = g.attributes.aW0!.array as Uint8Array, B = g.attributes.aW1!.array as Uint8Array, memo = new Map<string, Float32Array>(), n = P.length / 3;
  // Three spots on each window, and eight ways to look round.
  const spots = holes.map((h) => { const a: Vec3 = Math.abs(h.n[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], b: Vec3 = [h.n[1] * a[2] - h.n[2] * a[1], h.n[2] * a[0] - h.n[0] * a[2], h.n[0] * a[1] - h.n[1] * a[0]]; return [0, 1, 2].map((i): Vec3 => { const t = i * 2.094 + 0.5, c = Math.cos(t) * h.r * 0.55, s = Math.sin(t) * h.r * 0.55; return [h.p[0] + a[0] * c + b[0] * s + h.n[0] * 0.2, h.p[1] + a[1] * c + b[1] * s + h.n[1] * 0.2, h.p[2] + a[2] * c + b[2] * s + h.n[2] * 0.2]; }); });
  const round: Vec3[] = []; for (let i = 0; i < 14; i++) { const y = 1 - (2 * (i + 0.5)) / 14, r = Math.sqrt(1 - y * y), a = i * 2.39996; round.push([Math.cos(a) * r, y, Math.sin(a) * r]); }
  let work = 0; const q3 = (v: number) => Math.round(v * 2.5);
  for (let i = 0; i < n; i++) {
    const nx = Nn[i * 3]! / 32767, ny = Nn[i * 3 + 1]! / 32767, nz = Nn[i * 3 + 2]! / 32767, o: Vec3 = [P[i * 3]! + nx * 0.12, P[i * 3 + 1]! + ny * 0.12, P[i * 3 + 2]! + nz * 0.12], key = `${q3(o[0])},${q3(o[1])},${q3(o[2])},${Math.round(nx * 2)},${Math.round(ny * 2)},${Math.round(nz * 2)}`; let v = memo.get(key);
    if (!v) {
      v = new Float32Array(8); const w = v;
      holes.forEach((h, j) => { let e = 0; const area = Math.PI * h.r * h.r; for (const s of spots[j]!) { const d: Vec3 = [s[0] - o[0], s[1] - o[1], s[2] - o[2]], l = Math.hypot(...d); if (l < 0.3) continue; d[0] /= l; d[1] /= l; d[2] /= l; const c = d[0] * nx + d[1] * ny + d[2] * nz, k = -(d[0] * h.n[0] + d[1] * h.n[1] + d[2] * h.n[2]); if (c <= 0 || k <= 0) continue; if (S.ray(o, d, l - 0.1) < l - 0.15) continue; e += (c * k * area) / (Math.PI * l * l + area) / 3; } w[j] = e * gain; });
      let open = 0, all = 0; for (const d of round) { const c = d[0] * nx + d[1] * ny + d[2] * nz; if (c < 0.05) continue; all += c; open += c * Math.min(1, S.ray(o, d, 7) / 7); } w[6] = all > 0 ? open / all : 1;
      let e = 0; for (const L of lamps) { const d: Vec3 = [L.p[0] - o[0], L.p[1] - o[1], L.p[2] - o[2]], l = Math.hypot(...d); if (l > L.r || l < 1e-3) continue; d[0] /= l; d[1] /= l; d[2] /= l; const c = 0.12 + 0.88 * (d[0] * nx + d[1] * ny + d[2] * nz); if (c <= 0 || S.ray(o, d, l) < l - 0.5) continue; e += (L.k * c * (1 - l / L.r) ** 2) / (0.6 + l * l * 0.35); } w[7] = e;
      memo.set(key, v); if (++work % 24 === 0) yield;
    }
    const s = (x: number) => Math.round(Math.sqrt(clamp(x, 0, 1)) * 255); A[i * 4] = s(v[0]!); A[i * 4 + 1] = s(v[1]!); A[i * 4 + 2] = s(v[2]!); A[i * 4 + 3] = s(v[6]!); B[i * 4] = s(v[3]!); B[i * 4 + 1] = s(v[4]!); B[i * 4 + 2] = s(v[5]!); B[i * 4 + 3] = s(v[7]!);
    if (i % 4000 === 3999) yield;
  }
}

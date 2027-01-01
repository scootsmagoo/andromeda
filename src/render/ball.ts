import * as THREE from 'three';

/**
 * Balls of even triangles, as Three's IcosahedronGeometry: the same corners in the same order, but for the last few digits. That one makes an object of every corner and works out a
 * map of the whole skin that nobody here wants, and a fine one holds the game up for a tenth of a second.
 */
const T = (1 + Math.sqrt(5)) / 2;
const P = [-1, T, 0, 1, T, 0, -1, -T, 0, 1, -T, 0, 0, -1, T, 0, 1, T, 0, -1, -T, 0, 1, -T, T, 0, -1, T, 0, 1, -T, 0, -1, -T, 0, 1];
const F = [0, 11, 5, 0, 5, 1, 0, 1, 7, 0, 7, 10, 0, 10, 11, 1, 5, 9, 5, 11, 4, 11, 10, 2, 10, 7, 6, 7, 1, 8, 3, 9, 4, 3, 4, 2, 3, 2, 6, 3, 6, 8, 3, 8, 9, 4, 9, 5, 2, 4, 11, 6, 2, 10, 8, 6, 7, 9, 8, 1];
/** In one skin: corners shared, a sixth as many to work out or to draw. Normals point straight out. */
export function globe(r: number, detail: number): THREE.BufferGeometry {
  const n = detail + 1, pos = new Float32Array((10 * n * n + 2) * 3), idx: number[] = [], edge = new Map<string, number>(), row: number[][] = Array.from({ length: n + 1 }, () => []); let many = 0;
  const key = (x: number, y: number, z: number) => `${Math.round(x * 1e5)},${Math.round(y * 1e5)},${Math.round(z * 1e5)}`;
  for (let f = 0; f < 60; f += 3) {
    const a = F[f]! * 3, b = F[f + 1]! * 3, c = F[f + 2]! * 3;
    for (let i = 0; i <= n; i++) { const m = n - i; row[i]!.length = 0; for (let j = 0; j <= m; j++) {
      const u = i / n, v = j / n, w = 1 - u - v, x = P[a]! * w + P[b]! * v + P[c]! * u, y = P[a + 1]! * w + P[b + 1]! * v + P[c + 1]! * u, z = P[a + 2]! * w + P[b + 2]! * v + P[c + 2]! * u, l = 1 / Math.sqrt(x * x + y * y + z * z), rim = i === 0 || j === 0 || j === m, k = rim ? key(x * l, y * l, z * l) : '';
      let at = rim ? edge.get(k) : undefined; if (at === undefined) { at = many++; pos[at * 3] = x * l; pos[at * 3 + 1] = y * l; pos[at * 3 + 2] = z * l; if (rim) edge.set(k, at); } row[i]!.push(at);
    } }
    for (let i = 0; i < n; i++) for (let j = 0; j < 2 * (n - i) - 1; j++) { const k = j >> 1, A = row[i]!, B = row[i + 1]!; if (j % 2) idx.push(A[k + 1]!, B[k + 1]!, B[k]!); else idx.push(A[k + 1]!, B[k]!, A[k]!); }
  }
  const g = new THREE.BufferGeometry(), nor = pos.slice(); if (r !== 1) for (let i = 0; i < pos.length; i++) pos[i]! *= r;
  g.setIndex(idx); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); return g;
}
/** With every triangle by itself, for those that want their faces flat. Call `flat` once it has its shape. */
export function facets(r: number, detail: number): THREE.BufferGeometry {
  const s = globe(r, detail), I = s.index!, p = s.getAttribute('position').array, q = new Float32Array(I.count * 3), N = new Float32Array(I.count * 3), g = new THREE.BufferGeometry();
  for (let i = 0; i < I.count; i++) { const k = I.array[i]! * 3; for (let j = 0; j < 3; j++) { q[i * 3 + j] = p[k + j]!; N[i * 3 + j] = p[k + j]! / r; } }
  g.setAttribute('position', new THREE.BufferAttribute(q, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); return g;
}
export function flat(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const p = g.getAttribute('position').array, N = g.getAttribute('normal').array;
  for (let i = 0; i < p.length; i += 9) {
    const ax = p[i + 3]! - p[i]!, ay = p[i + 4]! - p[i + 1]!, az = p[i + 5]! - p[i + 2]!, bx = p[i + 6]! - p[i]!, by = p[i + 7]! - p[i + 1]!, bz = p[i + 8]! - p[i + 2]!, x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx, l = Math.sqrt(x * x + y * y + z * z) || 1;
    for (let j = 0; j < 9; j += 3) { N[i + j] = x / l; N[i + j + 1] = y / l; N[i + j + 2] = z / l; }
  }
  return g;
}

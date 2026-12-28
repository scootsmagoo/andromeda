/**
 * A lump of space measured out on a grid: how many metres to the nearest rock, less than nothing inside it. The mesh, the
 * feet, the bullets and whatever crawls on the ceiling all ask this one grid, so nobody can disagree about where the wall is.
 */
export interface Shape {
  /** Metres to rock, positive in the open. Need not be exact, but never more than about half too hopeful. */
  at(x: number, y: number, z: number): number;
  /** The next questions are all within `r` of here, so whatever is further away can be left out. False if there is nothing near at all. */
  focus?(x: number, y: number, z: number, r: number): boolean;
}
export interface Xyz { x: number; y: number; z: number }
export interface Meet { d: number; normal: Xyz }
const UNIT = 1024, MOST = 31, B = 4, S = 16;

export class Hollow {
  readonly n: readonly [number, number, number];
  readonly max: readonly [number, number, number];
  readonly data: Int16Array;
  private sy: number; private sz: number; private k: number; private out: number;
  /** `open`: what lies past the edge of the grid is air, for a rock standing in a field, and not more rock. */
  constructor(readonly min: readonly [number, number, number], to: readonly [number, number, number], readonly cell = 0.5, open = false) {
    this.n = [0, 1, 2].map((a) => Math.ceil((to[a]! - min[a]!) / cell / S) * S) as [number, number, number];
    this.max = [0, 1, 2].map((a) => min[a]! + this.n[a]! * cell) as [number, number, number];
    this.sy = this.n[0] + 1; this.sz = this.sy * (this.n[1] + 1);
    this.data = new Int16Array(this.sz * (this.n[2] + 1));
    this.k = 1 / cell; this.out = open ? 2 : -2;
    this.data.fill(this.out * UNIT);
  }

  /** Works the grid out, a little at a time. */
  *fill(s: Shape): Generator<void, void> {
    const { n, min, cell, data, sy, sz } = this, half = (c: number) => 0.87 * c * cell, put = (v: number) => (v > MOST ? MOST : v < -MOST ? -MOST : v) * UNIT;
    for (let K = 0; K <= n[2]; K += S) for (let J = 0; J <= n[1]; J += S) {
      for (let I = 0; I <= n[0]; I += S) {
        const c = S / 2, near = s.focus?.(min[0] + (I + c) * cell, min[1] + (J + c) * cell, min[2] + (K + c) * cell, half(S)) ?? true;
        if (!near) continue;
        for (let k = K; k < K + S && k <= n[2]; k += B) for (let j = J; j < J + S && j <= n[1]; j += B) for (let i = I; i < I + S && i <= n[0]; i += B) {
          const d = s.at(min[0] + (i + B / 2) * cell, min[1] + (j + B / 2) * cell, min[2] + (k + B / 2) * cell), far = Math.abs(d) > half(B) * 1.7 + 0.5, v = far ? put(d - Math.sign(d) * half(B) * 1.3) : 0;
          const i1 = Math.min(i + B, n[0] + 1), j1 = Math.min(j + B, n[1] + 1), k1 = Math.min(k + B, n[2] + 1);
          for (let z = k; z < k1; z++) for (let y = j; y < j1; y++) { const o = y * sy + z * sz; for (let x = i; x < i1; x++) data[o + x] = far ? v : put(s.at(min[0] + x * cell, min[1] + y * cell, min[2] + z * cell)); }
        }
        yield;
      }
    }
    // Whatever happens at the edge, the rock goes on past it.
    if (this.out < 0) for (let k = 0; k <= n[2]; k++) for (let j = 0; j <= n[1]; j++) for (let i = 0; i <= n[0]; i += j === 0 || j === n[1] || k === 0 || k === n[2] ? 1 : n[0]) data[i + j * sy + k * sz] = Math.min(data[i + j * sy + k * sz]!, -UNIT);
  }

  at(x: number, y: number, z: number): number {
    const { min, n, k, sy, sz, data } = this;
    x = (x - min[0]) * k; y = (y - min[1]) * k; z = (z - min[2]) * k;
    if (!(x >= 0 && y >= 0 && z >= 0 && x < n[0] && y < n[1] && z < n[2])) return this.out;
    const i = x | 0, j = y | 0, l = z | 0, o = i + j * sy + l * sz;
    x -= i; y -= j; z -= l;
    const a = data[o]! + (data[o + 1]! - data[o]!) * x, b = data[o + sy]! + (data[o + sy + 1]! - data[o + sy]!) * x;
    const c = data[o + sz]! + (data[o + sz + 1]! - data[o + sz]!) * x, d = data[o + sz + sy]! + (data[o + sz + sy + 1]! - data[o + sz + sy]!) * x;
    const p = a + (b - a) * y, q = c + (d - c) * y;
    return (p + (q - p) * z) / UNIT;
  }
  /** Away from the rock, one metre long. */
  normal<T extends Xyz>(x: number, y: number, z: number, out: T, e = this.cell * 0.8): T {
    out.x = this.at(x + e, y, z) - this.at(x - e, y, z); out.y = this.at(x, y + e, z) - this.at(x, y - e, z); out.z = this.at(x, y, z + e) - this.at(x, y, z - e);
    const l = Math.hypot(out.x, out.y, out.z);
    if (l < 1e-6) { out.x = out.z = 0; out.y = 1; } else { out.x /= l; out.y /= l; out.z /= l; }
    return out;
  }
  /** First rock along a unit vector, or null. */
  ray(p: Xyz, v: Xyz, max: number): Meet | null {
    let t = 0, was = 0, d = this.at(p.x, p.y, p.z);
    if (d <= 0) return { d: 0, normal: this.normal(p.x, p.y, p.z, { x: 0, y: 1, z: 0 }) };
    while (t < max) {
      was = t; t = Math.min(max, t + Math.max(0.07, d * 0.72));
      d = this.at(p.x + v.x * t, p.y + v.y * t, p.z + v.z * t);
      if (d > 0) { if (t >= max) return null; continue; }
      for (let i = 0; i < 9; i++) { const m = (was + t) / 2; if (this.at(p.x + v.x * m, p.y + v.y * m, p.z + v.z * m) > 0) was = m; else t = m; }
      return { d: was, normal: this.normal(p.x + v.x * was, p.y + v.y * was, p.z + v.z * was, { x: 0, y: 1, z: 0 }) };
    }
    return null;
  }
  /** Straight up or down from somewhere open until there is rock. */
  private plumb(x: number, y: number, z: number, up: 1 | -1, far: number): number | null {
    let a = y, b = y, d = this.at(x, y, z);
    for (const end = y + up * far; (end - b) * up > 0;) {
      a = b; b += up * Math.max(0.06, d * 0.75); d = this.at(x, b, z);
      if (d > 0) continue;
      for (let i = 0; i < 10; i++) { const m = (a + b) / 2; if (this.at(x, m, z) > 0) a = m; else b = m; }
      return a;
    }
    return null;
  }
  /** Highest floor at or a stride above `y`. */
  floor(x: number, y: number, z: number, far = 60): number | null {
    for (const h of [0.9, 0.55, 0.25, 0.04]) if (this.at(x, y + h, z) > 0) return this.plumb(x, y + h, z, -1, far);
    for (let h = 1.1; h < 2.6; h += 0.2) if (this.at(x, y + h, z) > 0) return this.plumb(x, y + h, z, -1, far);
    return null;
  }
  ceiling(x: number, y: number, z: number, far = 60): number {
    for (let h = 0.2; h < 1.6; h += 0.2) if (this.at(x, y + h, z) > 0) return this.plumb(x, y + h, z, 1, far) ?? Infinity;
    return y + 2;
  }
  /** Keeps somebody upright of radius `r` out of the walls; anything small (a camera, a crate) is only a ball. */
  push(p: Xyz, r: number) {
    const g = { x: 0, y: 0, z: 0 }, ball = r < 0.3;
    for (let i = 0; i < 4; i++) {
      let moved = false;
      for (const h of ball ? BALL : BODY) {
        const d = this.at(p.x, p.y + h, p.z);
        if (d >= r) continue;
        this.normal(p.x, p.y + h, p.z, g);
        const f = Math.hypot(g.x, g.z);
        if (ball) { p.x += g.x * (r - d); p.y += g.y * (r - d); p.z += g.z * (r - d); moved = true; continue; }
        if (f < 0.3) continue;
        const k = (r - d) / Math.max(f, 0.55) / f; p.x += g.x * k; p.z += g.z * k; moved = true;
      }
      if (!moved) return;
    }
  }
}
const BALL = [0], BODY = [0.72, 1.1, 1.5];

// ---------------------------------------------------------------------------------------------

export interface Patch3 { pos: Float32Array; nrm: Float32Array; idx: Uint32Array; /** Its cells, for whoever wants to say more about each corner. */ box: readonly [number, number, number, number, number, number] }
/** The surface of it in blocks of `size` cells, so that what is behind you need not be drawn. */
export function* skin(h: Hollow, size = 28): Generator<void, Patch3[]> {
  const { n, min, cell, data } = h, sy = n[0] + 1, sz = sy * (n[1] + 1), out: Patch3[] = [], C = [0, 1, sy, sy + 1, sz, sz + 1, sz + sy, sz + sy + 1], g = { x: 0, y: 0, z: 0 };
  const E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]] as const;
  for (let K = 0; K < n[2]; K += size) for (let J = 0; J < n[1]; J += size) for (let I = 0; I < n[0]; I += size) {
    const i0 = Math.max(0, I - 1), j0 = Math.max(0, J - 1), k0 = Math.max(0, K - 1), i1 = Math.min(n[0], I + size), j1 = Math.min(n[1], J + size), k1 = Math.min(n[2], K + size), w = i1 - i0, t = j1 - j0;
    const id = new Int32Array(w * t * (k1 - k0)).fill(-1), pos: number[] = [], nrm: number[] = [], idx: number[] = [];
    for (let k = k0; k < k1; k++) { if ((k - k0) % 6 === 5) yield; for (let j = j0; j < j1; j++) for (let i = i0, o = i0 + j * sy + k * sz; i < i1; i++, o++) {
      const s = data[o]! < 0;
      if (s === data[o + 1]! < 0 && s === data[o + sy]! < 0 && s === data[o + sy + 1]! < 0 && s === data[o + sz]! < 0 && s === data[o + sz + 1]! < 0 && s === data[o + sz + sy]! < 0 && s === data[o + sz + sy + 1]! < 0) continue;
      let x = 0, y = 0, z = 0, m = 0;
      for (const [a, b] of E) {
        const p = data[o + C[a]!]!, q = data[o + C[b]!]!;
        if (p < 0 === q < 0) continue;
        const f = p / (p - q); x += (a & 1) + ((b & 1) - (a & 1)) * f; y += ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * f; z += (a >> 2) + ((b >> 2) - (a >> 2)) * f; m++;
      }
      x = min[0] + (i + x / m) * cell; y = min[1] + (j + y / m) * cell; z = min[2] + (k + z / m) * cell;
      id[i - i0 + (j - j0) * w + (k - k0) * w * t] = pos.length / 3;
      pos.push(x, y, z); h.normal(x, y, z, g); nrm.push(g.x, g.y, g.z);
    } }
    if (!pos.length) continue;
    const v = (i: number, j: number, k: number) => id[i - i0 + (j - j0) * w + (k - k0) * w * t]!;
    // Seen from the open side.
    const quad = (a: number, b: number, c: number, d: number, flip: boolean) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; if (flip) idx.push(a, c, b, a, d, c); else idx.push(a, b, c, a, c, d); };
    yield; for (let k = Math.max(1, K); k < k1; k++) for (let j = Math.max(1, J); j < j1; j++) for (let i = Math.max(1, I); i < i1; i++) {
      const o = i + j * sy + k * sz, s = data[o]! < 0;
      if (s !== data[o + 1]! < 0) quad(v(i, j - 1, k - 1), v(i, j, k - 1), v(i, j, k), v(i, j - 1, k), !s);
      if (s !== data[o + sy]! < 0) quad(v(i - 1, j, k - 1), v(i - 1, j, k), v(i, j, k), v(i, j, k - 1), !s);
      if (s !== data[o + sz]! < 0) quad(v(i - 1, j - 1, k), v(i, j - 1, k), v(i, j, k), v(i - 1, j, k), !s);
    }
    if (idx.length) out.push({ pos: new Float32Array(pos), nrm: new Float32Array(nrm), idx: new Uint32Array(idx), box: [i0, j0, k0, i1, j1, k1] });
    yield;
  }
  return out;
}
/** Runs something slow to its end, now. */
export function finish<T>(g: Generator<unknown, T>): T { for (;;) { const r = g.next(); if (r.done) return r.value; } }

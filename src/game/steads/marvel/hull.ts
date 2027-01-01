/**
 * What somebody bumps into and stands on, taken straight from the triangles that are drawn, however big the thing is: a grid of squares on the
 * ground, and in each the triangles over it. `Spans` beside it tells heights apart by a hand on a ship and by a storey on something half a
 * kilometre high, which is why there are two. Axes of the thing itself, y up, metres. Surfaces face outward. Pure.
 */
const WALK = 0.6, STEP = 0.55, TALL = 1.75, UP = 0.8;
export class Hull {
  private cells: (number[] | undefined)[]; private n: number; private k = 0; private T: number[] = []; /** Everything is within these. */ top = -Infinity; low = Infinity;
  constructor(readonly R: number, readonly cell = 7) { this.n = Math.ceil((R * 2) / cell) + 1; this.cells = new Array<number[] | undefined>(this.n * this.n); }
  get count() { return this.T.length / 13; }
  /** Takes in triangles, a few thousand between rests. */
  *add(pos: ArrayLike<number>, idx: ArrayLike<number>, from: number, to: number): Generator<void, void> {
    const c = this.cell, R = this.R, T = this.T;
    for (let t = from; t < to; t += 3) {
      if (++this.k % 1000 === 0) yield; const a = idx[t]! * 3, b = idx[t + 1]! * 3, d = idx[t + 2]! * 3, ax = pos[a]!, ay = pos[a + 1]!, az = pos[a + 2]!, bx = pos[b]!, by = pos[b + 1]!, bz = pos[b + 2]!, dx = pos[d]!, dy = pos[d + 1]!, dz = pos[d + 2]!;
      let nx = (by - ay) * (dz - az) - (bz - az) * (dy - ay), ny = (bz - az) * (dx - ax) - (bx - ax) * (dz - az), nz = (bx - ax) * (dy - ay) - (by - ay) * (dx - ax); const l = Math.hypot(nx, ny, nz); if (l < 1e-7) continue; nx /= l; ny /= l; nz /= l;
      const o = T.length; T.push(ax, ay, az, bx, by, bz, dx, dy, dz, nx, ny, nz, Math.max(ay, by, dy)); if (T[o + 12]! > this.top) this.top = T[o + 12]!; const lo = Math.min(ay, by, dy); if (lo < this.low) this.low = lo;
      const x0 = Math.max(0, Math.floor((Math.min(ax, bx, dx) + R - 0.01) / c)), x1 = Math.min(this.n - 1, Math.floor((Math.max(ax, bx, dx) + R + 0.01) / c)), z0 = Math.max(0, Math.floor((Math.min(az, bz, dz) + R - 0.01) / c)), z1 = Math.min(this.n - 1, Math.floor((Math.max(az, bz, dz) + R + 0.01) / c));
      for (let j = z0; j <= z1; j++) for (let i = x0; i <= x1; i++) { const q = j * this.n + i; (this.cells[q] ??= []).push(o); }
    }
  }
  private at(x: number, z: number) { const i = Math.floor((x + this.R) / this.cell), j = Math.floor((z + this.R) / this.cell); return i < 0 || j < 0 || i >= this.n || j >= this.n ? undefined : this.cells[j * this.n + i]; }
  /** Height of a triangle over a spot, or NaN if it is not over it. */
  private over(o: number, x: number, z: number): number {
    const T = this.T, ax = T[o]!, az = T[o + 2]!, bx = T[o + 3]!, bz = T[o + 5]!, cx = T[o + 6]!, cz = T[o + 8]!, e = 1e-3, s = T[o + 10]! > 0 ? 1 : -1;
    if (((bz - az) * (x - ax) - (bx - ax) * (z - az)) * s < -e || ((cz - bz) * (x - bx) - (cx - bx) * (z - bz)) * s < -e || ((az - cz) * (x - cx) - (ax - cx) * (z - cz)) * s < -e) return NaN;
    return T[o + 1]! - (T[o + 9]! * (x - ax) + T[o + 11]! * (z - az)) / T[o + 10]!;
  }
  floor(x: number, y: number, z: number): number { let f = -Infinity; const l = this.at(x, z); if (l && y > this.low - 2) for (const o of l) { if (this.T[o + 10]! < WALK || this.T[o + 12]! <= f) continue; const h = this.over(o, x, z); if (h > f && h < y + UP) f = h; } return f; }
  ceiling(x: number, y: number, z: number): number { let f = Infinity; const l = this.at(x, z); if (l && y < this.top) for (const o of l) { if (this.T[o + 10]! > -0.3 || this.T[o + 12]! < y + 0.9) continue; const h = this.over(o, x, z); if (h < f && h > y + 0.9) f = h; } return f; }
  /** Whether a point is just behind a surface: for eyes and shots, which come in strides. */
  inside(x: number, y: number, z: number): boolean {
    const l = this.at(x, z); if (!l || y > this.top || y < this.low) return false; const T = this.T;
    for (const o of l) {
      if (T[o + 12]! < y - 1) continue; const nx = T[o + 9]!, ny = T[o + 10]!, nz = T[o + 11]!, s = (x - T[o]!) * nx + (y - T[o + 1]!) * ny + (z - T[o + 2]!) * nz; if (s > 0.12 || s < -0.95) continue;
      const px = x - nx * s, py = y - ny * s, pz = z - nz * s; let ok = true;
      for (let k = 0; k < 9 && ok; k += 3) { const m = (k + 3) % 9, ex = T[o + m]! - T[o + k]!, ey = T[o + m + 1]! - T[o + k + 1]!, ez = T[o + m + 2]! - T[o + k + 2]!, qx = px - T[o + k]!, qy = py - T[o + k + 1]!, qz = pz - T[o + k + 2]!; ok = (ey * qz - ez * qy) * nx + (ez * qx - ex * qz) * ny + (ex * qy - ey * qx) * nz > -1e-3; }
      if (ok) return true;
    }
    return false;
  }
  private out: [number, number] = [0, 0];
  /** Where a body of radius `r` with its feet at `y` ends up instead, or null if it is fine where it is. The answer is good until the next question. */
  shove(x: number, y: number, z: number, r: number): readonly [number, number] | null {
    if (y > this.top || y + TALL < this.low || Math.abs(x) > this.R + r || Math.abs(z) > this.R + r) return null; const T = this.T, c = this.cell; let moved = false;
    for (let turn = 0; turn < 4; turn++) {
      let deep = 1e-3, mx = 0, mz = 0; const i0 = Math.max(0, Math.floor((x - r + this.R) / c)), i1 = Math.min(this.n - 1, Math.floor((x + r + this.R) / c)), j0 = Math.max(0, Math.floor((z - r + this.R) / c)), j1 = Math.min(this.n - 1, Math.floor((z + r + this.R) / c));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const l = this.cells[j * this.n + i]; if (!l) continue; for (const o of l) {
        if (T[o + 10]! >= WALK || T[o + 12]! < y + STEP) continue; const nx = T[o + 9]!, nz = T[o + 11]!, nl = Math.hypot(nx, nz); if (nl < 0.2) continue;
        for (let s = 0; s < 3; s++) {
          // The triangle, cut level at this height: a line to keep away from.
          const h = y + STEP + (s * (TALL - STEP)) / 2; let n = 0, ax = 0, az = 0, bx = 0, bz = 0;
          for (let k = 0; k < 9; k += 3) { const m = (k + 3) % 9, p = T[o + k + 1]! - h, q = T[o + m + 1]! - h; if (p > 0 === q > 0) continue; const f = p / (p - q), ix = T[o + k]! + (T[o + m]! - T[o + k]!) * f, iz = T[o + k + 2]! + (T[o + m + 2]! - T[o + k + 2]!) * f; if (n++) { bx = ix; bz = iz; } else { ax = ix; az = iz; } }
          if (n < 2) continue; const ex = bx - ax, ez = bz - az, e2 = ex * ex + ez * ez, f = e2 > 1e-9 ? ((x - ax) * ex + (z - az) * ez) / e2 : 0, g = f < 0 ? 0 : f > 1 ? 1 : f, qx = x - ax - ex * g, qz = z - az - ez * g, d = Math.hypot(qx, qz), side = (qx * nx + qz * nz) / nl;
          if (side >= 0) { if (d < r && r - d > deep) { deep = r - d; if (d > 1e-5) { mx = qx / d; mz = qz / d; } else { mx = nx / nl; mz = nz / nl; } } }
          else if (d < 0.75 && f > -0.01 && f < 1.01 && r + d > deep) { deep = r + d; mx = nx / nl; mz = nz / nl; }
        }
      } }
      if (!mx && !mz) break; x += mx * (deep + 1e-3); z += mz * (deep + 1e-3); moved = true;
    }
    if (!moved) return null; this.out[0] = x; this.out[1] = z; return this.out;
  }
}

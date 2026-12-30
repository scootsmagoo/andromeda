/**
 * What somebody can bump into, taken from what is drawn: a grid of columns, and in each the heights at which there is something.
 * It does for anything with an outline too awkward for boxes (a ship on its legs, with its ramp down). Everything is in the
 * axes of the thing itself, y up, metres. Pure: triangles go in, and answers come out.
 */
export const STEP = 0.55, TALL = 1.75;

export class Spans {
  readonly nx: number; readonly nz: number;
  private words: number; private bits: Uint32Array; private dy: number;
  constructor(readonly lo: readonly [number, number, number], readonly hi: readonly [number, number, number], readonly cell: number) {
    this.nx = Math.max(1, Math.ceil((hi[0] - lo[0]) / cell) + 1); this.nz = Math.max(1, Math.ceil((hi[2] - lo[2]) / cell) + 1);
    const H = hi[1] - lo[1] + 0.02; this.words = Math.min(8, Math.max(1, Math.ceil(H / 0.07 / 32))); this.dy = H / (this.words * 32);
    this.bits = new Uint32Array(this.nx * this.nz * this.words);
  }
  /** How finely heights are told apart. */
  get grain() { return this.dy; }
  private fill(o: number, a: number, b: number) { for (let w = a >> 5; w <= b >> 5; w++) this.bits[o + w]! |= mask(w, a, b); }
  private any(o: number, a: number, b: number) { if (b < 0 || a >= this.words * 32) return false; a = Math.max(0, a); b = Math.min(this.words * 32 - 1, b); for (let w = a >> 5; w <= b >> 5; w++) if (this.bits[o + w]! & mask(w, a, b)) return true; return false; }
  private level(y: number) { return Math.floor((y - this.lo[1]) / this.dy); }
  /** One triangle. Flat ones are as thin as heights are told apart, and steep ones cover the whole of the height they pass through in each column. */
  tri(ax: number, ay: number, az: number, bx: number, by: number, bz: number, cx: number, cy: number, cz: number) {
    const c = this.cell, tall = Math.max(ay, by, cy) - Math.min(ay, by, cy), n = Math.min(200, Math.max(1, Math.ceil(Math.max(Math.hypot(bx - ax, bz - az), Math.hypot(cx - ax, cz - az), Math.hypot(cx - bx, cz - bz)) / (c * 0.5))));
    // How far it rises over one of the little steps, so that there are no gaps between them.
    const rise = tall / n * 0.5, top = this.words * 32 - 1;
    for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) {
      const u = i / n, v = j / n, w = 1 - u - v, x = ax * w + bx * u + cx * v, y = ay * w + by * u + cy * v, z = az * w + bz * u + cz * v;
      const k = Math.round((x - this.lo[0]) / c), m = Math.round((z - this.lo[2]) / c); if (k < 0 || m < 0 || k >= this.nx || m >= this.nz) continue;
      this.fill((m * this.nx + k) * this.words, Math.min(top, Math.max(0, this.level(y - rise))), Math.min(top, Math.max(0, this.level(y + rise))));
    }
  }
  /** Closes gaps nobody could be in anyway, so that there is less of an inside to get lost in. */
  close(gap = 1.2, m0 = 0, m1 = this.nz) {
    const most = Math.ceil(gap / this.dy), N = this.words * 32;
    for (let o = m0 * this.nx * this.words, end = Math.min(this.nz, m1) * this.nx * this.words; o < end; o += this.words) { let last = -1; for (let i = 0; i < N; i++) if (this.bits[o + (i >> 5)]! >>> (i & 31) & 1) { if (last >= 0 && i - last > 1 && i - last <= most) this.fill(o, last, i); last = i; } }
  }
  private at(x: number, z: number) { const k = Math.round((x - this.lo[0]) / this.cell), m = Math.round((z - this.lo[2]) / this.cell); return k < 0 || m < 0 || k >= this.nx || m >= this.nz ? -1 : (m * this.nx + k) * this.words; }
  /** Highest thing to stand on at or a step over `y`, or -Infinity. */
  floor(x: number, y: number, z: number, step = STEP): number {
    const o = this.at(x, z); if (o < 0) return -Infinity;
    for (let i = Math.min(this.words * 32 - 1, this.level(y + step)); i >= 0; i--) { const w = this.bits[o + (i >> 5)]!; if (!w) { i &= ~31; continue; } if (w >>> (i & 31) & 1) { let t = i; if (this.any(o, i + 1, i + 1)) { while (t < this.words * 32 - 1 && this.any(o, t + 1, t + 1)) t++; if (this.lo[1] + (t + 1) * this.dy > y + step + this.dy) return -Infinity; } return this.lo[1] + (t + 1) * this.dy; } }
    return -Infinity;
  }
  /** Underside of whatever is overhead, or Infinity. */
  ceiling(x: number, y: number, z: number): number {
    const o = this.at(x, z); if (o < 0) return Infinity;
    for (let i = Math.max(0, this.level(y + 0.9)); i < this.words * 32; i++) { const w = this.bits[o + (i >> 5)]!; if (!w) { i |= 31; continue; } if (w >>> (i & 31) & 1) return this.lo[1] + i * this.dy; }
    return Infinity;
  }
  inside(x: number, y: number, z: number, r = 0): boolean { const o = this.at(x, z); return o >= 0 && this.any(o, this.level(y - r), this.level(y + r)); }
  /** Where a body of radius `r` with its feet at `y` ends up instead, or null if it is fine where it is. */
  shove(x: number, y: number, z: number, r: number, tall = TALL): [number, number] | null {
    const c = this.cell, x0 = this.lo[0], z0 = this.lo[2], a = this.level(y + STEP), b = this.level(y + tall), e = c * 0.5;
    if (x < x0 - r - c || z < z0 - r - c || x > this.hi[0] + r + c || z > this.hi[2] + r + c || y > this.hi[1] || y + tall < this.lo[1]) return null;
    let moved = false;
    for (let turn = 0; turn < 4; turn++) {
      let deep = 1e-3, nx = 0, nz = 0, within = false;
      for (let m = Math.max(0, Math.round((z - r - z0) / c)), m1 = Math.min(this.nz - 1, Math.round((z + r - z0) / c)); m <= m1; m++) for (let k = Math.max(0, Math.round((x - r - x0) / c)), k1 = Math.min(this.nx - 1, Math.round((x + r - x0) / c)); k <= k1; k++) {
        if (!this.any((m * this.nx + k) * this.words, a, b)) continue;
        const dx = x - (x0 + k * c), dz = z - (z0 + m * c), ex = Math.max(0, Math.abs(dx) - e), ez = Math.max(0, Math.abs(dz) - e), d = Math.hypot(ex, ez);
        if (d < 1e-6) { within = true; continue; }
        if (r - d > deep) { deep = r - d; nx = Math.sign(dx) * ex / d; nz = Math.sign(dz) * ez / d; }
      }
      if (within) {
        // In the thick of it: to the nearest column with room.
        let best = 1e9, bx = x, bz = z; const R = Math.ceil(1.6 / c), k0 = Math.round((x - x0) / c), m0 = Math.round((z - z0) / c);
        for (let m = -R; m <= R; m++) for (let k = -R; k <= R; k++) { const d = Math.hypot(x0 + (k0 + k) * c - x, z0 + (m0 + m) * c - z); if (d >= best) continue; const i = k0 + k, j = m0 + m; if (i >= 0 && j >= 0 && i < this.nx && j < this.nz && this.any((j * this.nx + i) * this.words, a, b)) continue; best = d; bx = x0 + i * c; bz = z0 + j * c; }
        if (best > 1e8) return moved ? [x, z] : null;
        x = bx; z = bz; moved = true; continue;
      }
      if (!nx && !nz) break;
      x += nx * deep; z += nz * deep; moved = true;
    }
    return moved ? [x, z] : null;
  }
  /** Nothing is left in one column between two heights. */
  sweep(k: number, m: number, y0: number, y1: number) { const a = Math.max(0, this.level(y0)), b = Math.min(this.words * 32 - 1, this.level(y1)), o = (m * this.nx + k) * this.words; if (b >= a) for (let w = a >> 5; w <= b >> 5; w++) this.bits[o + w]! &= ~mask(w, a, b); }
  /** Nothing is left within so far of a point. */
  hollow(x: number, y: number, z: number, r: number) {
    for (let m = 0; m < this.nz; m++) for (let k = 0; k < this.nx; k++) {
      const d2 = (this.lo[0] + k * this.cell - x) ** 2 + (this.lo[2] + m * this.cell - z) ** 2; if (d2 >= r * r) continue;
      const h = Math.sqrt(r * r - d2), a = Math.max(0, this.level(y - h)), b = Math.min(this.words * 32 - 1, this.level(y + h)); for (let w = a >> 5; w <= b >> 5; w++) this.bits[(m * this.nx + k) * this.words + w]! &= ~mask(w, a, b);
    }
  }
}
const mask = (w: number, a: number, b: number) => { const lo = Math.max(0, a - w * 32), hi = Math.min(31, b - w * 32); return (0xffffffff >>> (31 - hi)) & (0xffffffff << lo); };

/** Some of the triangles of something drawn, a few at a time: `keep` says which, by their middles. */
export function* spansOf(pos: ArrayLike<number>, idx: ArrayLike<number>, from: number, to: number, lo: readonly [number, number, number], hi: readonly [number, number, number], cell: number, keep: (x: number, y: number, z: number) => boolean): Generator<void, Spans> {
  const S = new Spans(lo, hi, cell);
  for (let t = from, n = 0; t < to; t += 3) {
    const a = idx[t]! * 3, b = idx[t + 1]! * 3, c = idx[t + 2]! * 3; if (++n % 3000 === 0) yield;
    if (keep((pos[a]! + pos[b]! + pos[c]!) / 3, (pos[a + 1]! + pos[b + 1]! + pos[c + 1]!) / 3, (pos[a + 2]! + pos[b + 2]! + pos[c + 2]!) / 3)) S.tri(pos[a]!, pos[a + 1]!, pos[a + 2]!, pos[b]!, pos[b + 1]!, pos[b + 2]!, pos[c]!, pos[c + 1]!, pos[c + 2]!);
  }
  return S;
}

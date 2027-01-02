import { TAU, clamp, lerp, smoothstep } from '../../core/math';
import { Rng } from '../../core/rng';

/**
 * Where the cloud is. One grid, worked out once from the seed, that both the picture and the game go by: how deep in cloud a place is, how much of the sun gets
 * to it, how open it is to the sky, and how murky. Kilometres, in the storm's own axes: up is up, the eye is in the middle.
 * The big shapes are here; everything finer than a mile or so is put on by the shader in storm-cloud.ts.
 */
export type P3 = { x: number; y: number; z: number };
export const LO = { x: -68, y: -30, z: -68 }, SPAN = { x: 136, y: 82, z: 136 };
/** How steeply the canyons wind in: radians round for each e-fold nearer the middle. */
const WIND = 1.25, SLANT = 1 / Math.hypot(1, WIND);
/** Where the eyewall starts and stops at the height people fly at, and how far down the canyon floor is. */
export const EYE = 9.5, WALL = 19, FLOOR = -5.2;
/** How far out the four old buoys hang. */
export const RODS = [48, 37.5, 28.5, 21.8] as const;
export type Form = 'anvil' | 'wheel' | 'pillars';
interface Ball { x: number; y: number; z: number; r: number }

const wrap = (a: number, m: number) => a - m * Math.round(a / m);

export class Shape {
  readonly form: Form; readonly nx: number; readonly ny: number; readonly nz: number;
  /** Kilometres into cloud, less than nothing outside it; share of the sun; openness; murk. */ readonly s: Float32Array; readonly sun: Float32Array; readonly open: Float32Array; readonly murk: Float32Array;
  /** Which way round it winds. */ readonly hand: 1 | -1;
  readonly cavern: Ball; readonly rods: P3[] = []; /** From the canyon's end to the eye. */ readonly door: { a: P3; b: P3; r: number }; /** 0 shut to 1 open. */ ajar = 0;
  private balls: Ball[] = []; private roots: { x: number; z: number; r: number; y: number }[] = []; private lean: { x: number; z: number }; private rag: number[] = [];
  /** `mouth`: the angle the canyon opens at, as seen from the middle. `sun`: towards the star. `noise`: the shared volume of it, 64 each way, four to a dot. */
  constructor(readonly seed: number, private mouth: number, private toSun: P3, private noise: ArrayLike<number>, fine = 1) {
    const r = new Rng(seed); this.form = r.pick(['anvil', 'wheel', 'pillars'] as const); this.hand = r.chance(0.5) ? 1 : -1;
    this.nx = this.nz = Math.round(128 * fine / 4) * 4; this.ny = Math.round(76 * fine / 4) * 4; const n = this.nx * this.ny * this.nz;
    this.s = new Float32Array(n); this.sun = new Float32Array(n); this.open = new Float32Array(n); this.murk = new Float32Array(n);
    for (let i = 0; i < 6; i++) this.rag.push(r.range(0, TAU));
    const la = r.range(0, TAU); this.lean = { x: Math.cos(la), z: Math.sin(la) };
    RODS.forEach((q, i) => { const p = this.path(q); p.y = [1.2, -0.6, 1.4, 0.4][i]!; this.rods.push(p); });
    const c = this.path(27, 11.5), e = this.path(20.5), w = this.path(8.2);
    this.cavern = { x: c.x, y: -2.5, z: c.z, r: 7.2 }; this.door = { a: { ...e, y: 0.4 }, b: { x: w.x, y: 1.4, z: w.z }, r: 1.9 };
    // Towers: heaps of balls, each a little to one side of the one under it.
    const tall = { anvil: 0.85, wheel: 0.6, pillars: 1.2 }[this.form];
    for (let i = 0; i < 26; i++) {
      const rad = r.range(23, 53), a = r.range(0, TAU), side = Math.abs(this.off(rad, a)); let R = r.range(4.2, 8.5); if (side < R + 4.5) continue;
      const H = r.range(13, 34) * tall * lerp(1.15, 0.75, rad / 60); let x = Math.cos(a) * rad, z = Math.sin(a) * rad, y = -2;
      while (y < H && R > 1.6) { this.balls.push({ x, y, z, r: R }); y += R * r.range(0.75, 1.05); x += r.range(-0.42, 0.42) * R + this.lean.x * 0.5; z += r.range(-0.42, 0.42) * R + this.lean.z * 0.5; R *= r.range(0.84, 1.02); }
    }
    for (let i = 0; i < (this.form === 'pillars' ? 22 : 12); i++) { const rad = r.range(16, 50), a = r.range(0, TAU); this.roots.push({ x: Math.cos(a) * rad, z: Math.sin(a) * rad, r: r.range(2.5, 5.5), y: -r.range(13, 27) }); }
  }
  /** How far round the canyon is, at a distance from the middle. */
  private bend(r: number) { return this.mouth - this.hand * WIND * Math.log(60 / Math.max(r, 2)); }
  /** A place along the canyon's middle, `out` km to one side of it. */
  path(r: number, out = 0): P3 { const a = this.bend(r) + out / (r * SLANT); return { x: Math.cos(a) * r, y: 0, z: Math.sin(a) * r }; }
  /** Kilometres from the middle of the nearest canyon. There are two: the other goes nowhere in particular. */
  private off(r: number, a: number) { return wrap(a - this.bend(r), Math.PI) * r * SLANT; }

  private near3(x: number, y: number, z: number, ch: number) {
    // One channel of the shared noise, smoothed between dots, going round and round.
    const N = this.noise, S = 64, fx = x * S, fy = y * S, fz = z * S, ix = Math.floor(fx), iy = Math.floor(fy), iz = Math.floor(fz), u = fx - ix, v = fy - iy, w = fz - iz;
    const x0 = ix & 63, x1 = (ix + 1) & 63, y0 = (iy & 63) * S, y1 = ((iy + 1) & 63) * S, z0 = (iz & 63) * 4096, z1 = ((iz + 1) & 63) * 4096, g = (i: number) => N[i * 4 + ch]!;
    const a = g(z0 + y0 + x0) * (1 - u) + g(z0 + y0 + x1) * u, b = g(z0 + y1 + x0) * (1 - u) + g(z0 + y1 + x1) * u, c = g(z1 + y0 + x0) * (1 - u) + g(z1 + y0 + x1) * u, d = g(z1 + y1 + x0) * (1 - u) + g(z1 + y1 + x1) * u;
    return ((a * (1 - v) + b * v) * (1 - w) + (c * (1 - v) + d * v) * w) / 255;
  }
  /** The big shapes, before towers and roots. */
  private bulk(x: number, y: number, z: number, lump: number): number {
    const r = Math.hypot(x, z), a = Math.atan2(z, x), off = this.off(r, a), half = Math.max(Math.PI * 0.5 * r * SLANT, 1), crest = smoothstep(0, 1, clamp(Math.abs(off) / half, 0, 1)), wheel = this.form === 'wheel' ? 1 : 0;
    const edge = 55 + 4 * Math.sin(a * 2 + this.rag[0]!) + 3 * Math.sin(a * 5 + this.rag[1]!) + 2 * Math.sin(a * 9 + this.rag[2]!);
    const up = lerp(15 + 4 * wheel, 4.5, smoothstep(12, 60, r)) * (0.42 + 0.85 * crest), down = lerp(13, 4, smoothstep(14, 60, r)) * (0.8 + 0.3 * crest);
    return Math.min((up - y) * 0.85, (y + down) * 0.85, (edge - r) * 0.8) + lump;
  }
  private core(x: number, y: number, z: number, lump: number): number {
    const lift = smoothstep(16, 34, y), x1 = x - this.lean.x * 9 * lift, z1 = z - this.lean.z * 9 * lift, r = Math.hypot(x1, z1), wide = { anvil: 27, wheel: 12, pillars: 17 }[this.form], a = Math.atan2(z1, x1);
    const rin = EYE + 8.5 * smoothstep(7, 40, y), rout = WALL + 1.5 * Math.sin(a * 3 + this.rag[3]!) + wide * (0.8 + 0.2 * Math.sin(a * 2 + this.rag[4]!)) * smoothstep(17, 33, y) ** 1.5;
    const top = (this.form === 'wheel' ? 27 : 36) + 5 * Math.exp(-(((r - 17) / 7) ** 2)) - 5 * smoothstep(24, 46, r);
    return Math.min((r - rin) * (r < rin ? 1.7 : 0.9), (rout - r) * 0.8, (top - y) * 0.9, (y + 21 - r * 0.2) * 0.8) + lump;
  }
  private i(x: number, y: number, z: number) { return (z * this.ny + y) * this.nx + x; }
  /** Works it all out, a little at a time. */
  *build(): Generator<void> {
    const { nx, ny, nz, s, murk } = this, hx = SPAN.x / nx, hy = SPAN.y / ny, hz = SPAN.z / nz, X = (i: number) => LO.x + (i + 0.5) * hx, Y = (j: number) => LO.y + (j + 0.5) * hy, Z = (k: number) => LO.z + (k + 0.5) * hz;
    const lumps = new Float32Array(s.length);
    for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) {
      const y = Y(j), z = Z(k);
      for (let i = 0; i < nx; i++) {
        const x = X(i), o = this.i(i, j, k), r2 = x * x + z * z; if (r2 > 67 * 67) { s[o] = -9; continue; }
        const wx = (this.near3(x / 58, y / 58, z / 58, 2) - 0.5) * 9, wz = (this.near3(x / 58 + 0.4, y / 58 + 0.7, z / 58, 3) - 0.5) * 9, L = lumps[o] = (this.near3(x / 23, y / 23, z / 23 + 0.2, 0) - 0.55) * 5.5 + (this.near3(x / 10, y / 10, z / 10, 0) - 0.55) * 1.8;
        s[o] = this.bulk(x + wx, y, z + wz, L);
      }
      if (j % 6 === 5) yield;
    }
    const splat = (cx: number, cy: number, cz: number, R: number, d: (x: number, y: number, z: number) => number, k = 1.6, lo = cy - R, hi = cy + R) => {
      const a = (v: number, l: number, h: number, n: number) => clamp(Math.floor((v - l) / h), 0, n - 1);
      for (let q = a(cz - R, LO.z, hz, nz); q <= a(cz + R, LO.z, hz, nz); q++) for (let j = a(lo, LO.y, hy, ny); j <= a(hi, LO.y, hy, ny); j++) for (let i = a(cx - R, LO.x, hx, nx); i <= a(cx + R, LO.x, hx, nx); i++) {
        const o = this.i(i, j, q), v = d(X(i), Y(j), Z(q)) + lumps[o]! * 0.55, u = s[o]!, h = Math.max(k - Math.abs(u - v), 0) / k; s[o] = Math.max(u, v) + h * h * k * 0.25;
      }
    };
    for (const b of this.balls) { splat(b.x, b.y, b.z, b.r + 3, (x, y, z) => b.r - Math.hypot(x - b.x, y - b.y, z - b.z)); yield; }
    for (const b of this.roots) { splat(b.x, -8, b.z, b.r + 2, (x, y, z) => { const u = clamp((y - b.y) / (-4 - b.y), 0, 1); return Math.min(b.r * (0.12 + 0.88 * u * u) - Math.hypot(x - b.x, z - b.z), y - b.y); }, 1.6, b.y - 2, -4); yield; }
    const C = this.cavern, rods = this.rods;
    for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) {
      const y = Y(j), z = Z(k);
      for (let i = 0; i < nx; i++) {
        const x = X(i), o = this.i(i, j, k), r = Math.hypot(x, z), L = lumps[o]!; let v = s[o]!; if (r > 67) continue;
        // The canyons, open to the sky, with a floor.
        const w = Math.abs(this.off(r, Math.atan2(z, x))), cut = Math.max(w - (2.9 + 0.035 * r + 0.26 * Math.max(y - 1, 0)), FLOOR - 1.2 * Math.sin(r * 0.3) - y) + L * 0.42; v = Math.min(v, cut);
        v = Math.max(v, this.core(x, y, z, L * 0.6));
        // And the eye, clean through to the sky, with a floor to it.
        if (r < 24 && y > -12) v = Math.min(v, Math.max((r - EYE - 0.6 - 8.5 * smoothstep(7, 40, y)) * 1.6, -7.5 - y) + L * 0.3);
        // Always a clear mile round each buoy.
        for (const q of rods) v = Math.min(v, Math.hypot(x - q.x, y - q.y, z - q.z) - 2.3);
        const e = Math.hypot(x - C.x, (y - C.y) * 1.35, z - C.z) - C.r + L * 0.35; if (e < 3) { murk[o] = smoothstep(2, -1.5, e); v = Math.min(v, e); }
        // It never reaches the edge of the grid.
        v = Math.min(v, 66 - r, (y - LO.y) * 0.8 - 2, (LO.y + SPAN.y - y) * 0.8 - 2); s[o] = v;
      }
      if (j % 6 === 5) yield;
    }
    yield* this.light(); yield* this.space();
  }
  private *light(): Generator<void> {
    const { nx, ny, nz, s, sun, open } = this, L = this.toSun, hx = SPAN.x / nx, hy = SPAN.y / ny, hz = SPAN.z / nz, n = 13, st: number[] = []; for (let i = 0, d = 0.7; i < n; i++, d *= 1.27) st.push(d);
    const lx = L.x / hx, ly = L.y / hy, lz = L.z / hz;
    for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) {
      for (let i = 0; i < nx; i++) {
        let od = 0, t = 0; const o = this.i(i, j, k);
        for (let q = 0; q < n; q++) { t += st[q]! * 0.5; const x = Math.round(i + lx * t), y = Math.round(j + ly * t), z = Math.round(k + lz * t); t += st[q]! * 0.5; if (x < 0 || y < 0 || z < 0 || x >= nx || y >= ny || z >= nz) break; const v = s[(z * ny + y) * nx + x]! + 0.4; if (v > 0) od += Math.min(v, 1) * st[q]!; if (od > 14) break; }
        sun[o] = Math.exp(-od * 0.42); open[o] = s[o]! > 0.2 ? 0 : 1;
      }
      if (j % 6 === 5) yield;
    }
    // How open to the sky: three boxes along each axis make a good round blur.
    const tmp = new Float32Array(Math.max(nx, ny, nz)), blur = (at: number, step: number, len: number, R: number) => {
      let sum = 0; for (let i = -R; i <= R; i++) sum += i < 0 ? 1 : open[at + Math.min(i, len - 1) * step]!;
      for (let i = 0; i < len; i++) { tmp[i] = sum / (2 * R + 1); sum += (i + R + 1 < len ? open[at + (i + R + 1) * step]! : 1) - (i - R >= 0 ? open[at + (i - R) * step]! : 1); }
      for (let i = 0; i < len; i++) open[at + i * step] = tmp[i]!;
    };
    for (const R of [2, 4]) {
      for (let k = 0; k < nz; k++) { for (let j = 0; j < ny; j++) blur(this.i(0, j, k), 1, nx, R); for (let i = 0; i < nx; i++) blur(this.i(i, 0, k), nx, ny, R); if (k % 6 === 5) yield; }
      for (let j = 0; j < ny; j++) { for (let i = 0; i < nx; i++) blur(this.i(i, j, 0), nx * ny, nz, R); if (j % 4 === 3) yield; }
    }
  }
  /** How far it is to any cloud at all, so that nobody has to feel their way across an empty sky. */
  private *space(): Generator<void> {
    const { nx, ny, nz, s } = this, far = new Float32Array(s.length), h = SPAN.x / nx, NEAR = -2.4, n: [number, number, number, number][] = [];
    for (let i = 0; i < far.length; i++) far[i] = s[i]! > NEAR ? 0 : 60;
    for (const z of [-1, 0]) for (const y of [-1, 0, 1]) for (const x of [-1, 0, 1]) if (z < 0 || y < 0 || (y === 0 && x < 0)) n.push([x, y, z, Math.hypot(x, y * (SPAN.y / ny / h), z) * h]);
    for (const d of [1, -1]) for (let q = 0; q < nz; q++) {
      const k = d > 0 ? q : nz - 1 - q;
      for (let p = 0; p < ny; p++) { const j = d > 0 ? p : ny - 1 - p; for (let r = 0; r < nx; r++) { const i = d > 0 ? r : nx - 1 - r, o = this.i(i, j, k); let v = far[o]!; if (v > 0) { for (const [a, b, c, w] of n) { const x = i + a * d, y = j + b * d, z = k + c * d; if (x < 0 || y < 0 || z < 0 || x >= nx || y >= ny || z >= nz) continue; const t = far[(z * ny + y) * nx + x]! + w; if (t < v) v = t; } far[o] = v; } } }
      if (q % 2) yield;
    }
    for (let i = 0; i < s.length; i++) if (s[i]! <= NEAR) s[i] = NEAR - far[i]! * 0.92;
  }
  private take(a: Float32Array, p: P3): number {
    const { nx, ny, nz } = this, x = clamp(((p.x - LO.x) / SPAN.x) * nx - 0.5, 0, nx - 1.001), y = clamp(((p.y - LO.y) / SPAN.y) * ny - 0.5, 0, ny - 1.001), z = clamp(((p.z - LO.z) / SPAN.z) * nz - 0.5, 0, nz - 1.001);
    const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), u = x - i, v = y - j, w = z - k, o = (k * ny + j) * nx + i, X = nx, Z = nx * ny;
    return ((a[o]! * (1 - u) + a[o + 1]! * u) * (1 - v) + (a[o + X]! * (1 - u) + a[o + X + 1]! * u) * v) * (1 - w) + ((a[o + Z]! * (1 - u) + a[o + Z + 1]! * u) * (1 - v) + (a[o + Z + X]! * (1 - u) + a[o + Z + X + 1]! * u) * v) * w;
  }
  /** Kilometres into cloud at a place, less than nothing in the clear. */
  depth(p: P3): number {
    let v = Math.hypot(p.x, p.z) > 67 ? -9 : this.take(this.s, p); if (this.ajar > 0) v = Math.min(v, this.doorway(p)); return v;
  }
  private doorway(p: P3) { const { a, b, r } = this.door, x = b.x - a.x, y = b.y - a.y, z = b.z - a.z, t = clamp(((p.x - a.x) * x + (p.y - a.y) * y + (p.z - a.z) * z) / (x * x + y * y + z * z), 0, 1); return Math.hypot(p.x - a.x - x * t, p.y - a.y - y * t, p.z - a.z - z * t) - r * this.ajar; }
  sunAt(p: P3) { return this.take(this.sun, p); }
  murkAt(p: P3) { return this.take(this.murk, p); }
  /** How much cloud lies between two places: 1 is hard to see through, 3 is not to be seen through. */
  between(a: P3, b: P3, n = 8): number { let o = 0; const d = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z), q = { x: 0, y: 0, z: 0 }; for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; q.x = lerp(a.x, b.x, t); q.y = lerp(a.y, b.y, t); q.z = lerp(a.z, b.z, t); o += clamp(this.depth(q) * 2, 0, 1) * 1.5 + this.murkAt(q) * 0.3; } return (o / n) * d; }
}

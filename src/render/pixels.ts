import { clamp, saturate, smoothstep } from '../core/math';
import { Rng } from '../core/rng';

/**
 * Pictures worked out dot by dot: the grain of all ground and water, the noise that clouds and dust are cut from, and the plating of the player's ships.
 * Nothing here knows about the page or the graphics card, so a second processor core can do it while the rest of the game is still on its way.
 */
export const GRAIN = 512, VOLUME = 64;
export const FONT = `"Barlow Semi Condensed", "Arial Narrow", sans-serif`;

interface Axis { a: Int32Array; b: Int32Array; c: Int32Array; t: Float64Array; e: Float64Array; P: number }

/** Tileable 3D gradient noise on a lattice of `period` cells. */
function periodic(seed: number) {
  const rng = new Rng(seed);
  const p = Array.from({ length: 256 }, (_, i) => i);
  for (let i = 255; i > 0; i--) {
    const j = rng.int(0, i);
    [p[i], p[j]] = [p[j]!, p[i]!];
  }
  const perm = new Uint8Array(1024);
  for (let i = 0; i < 1024; i++) perm[i] = p[i & 255]!;
  const G = new Float32Array(256 * 3);
  for (let i = 0; i < 256; i++) {
    const y = 1 - (2 * (i + 0.5)) / 256, r = Math.sqrt(1 - y * y), a = i * 2.39996;
    G[i * 3] = Math.cos(a) * r;
    G[i * 3 + 1] = y;
    G[i * 3 + 2] = Math.sin(a) * r;
  }
  const f = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
  /** One axis of a lattice of P cells sampled at `at`: near and far cell, how far in, and that eased. Worked out once a row instead of once a dot. */
  const axis = (at: ArrayLike<number>, P: number): Axis => {
    const n = at.length, a = new Int32Array(n), b = new Int32Array(n), c = new Int32Array(n), t = new Float64Array(n), e = new Float64Array(n);
    for (let i = 0; i < n; i++) { const X = Math.floor(at[i]!); a[i] = X % P; b[i] = (a[i]! + 1) % P; c[i] = (a[i]! + P - 1) % P; t[i] = at[i]! - X; e[i] = f(t[i]!); }
    return { a, b, c, t, e, P };
  };
  const perlin = (x: Axis, i: number, y: Axis, j: number, z: Axis, k: number) => {
    const fx = x.t[i]!, fy = y.t[j]!, fz = z.t[k]!, gx = fx - 1, gy = fy - 1, gz = fz - 1, u = x.e[i]!, v = y.e[j]!, w = z.e[k]!;
    const A = perm[x.a[i]!]!, B = perm[x.b[i]!]!, y0 = y.a[j]!, y1 = y.b[j]!, z0 = z.a[k]!, z1 = z.b[k]!;
    const A0 = perm[A + y0]!, A1 = perm[A + y1]!, B0 = perm[B + y0]!, B1 = perm[B + y1]!;
    let g = perm[A0 + z0]! * 3; const a = G[g]! * fx + G[g + 1]! * fy + G[g + 2]! * fz;
    g = perm[B0 + z0]! * 3; const b = G[g]! * gx + G[g + 1]! * fy + G[g + 2]! * fz;
    g = perm[A1 + z0]! * 3; const c = G[g]! * fx + G[g + 1]! * gy + G[g + 2]! * fz;
    g = perm[B1 + z0]! * 3; const d = G[g]! * gx + G[g + 1]! * gy + G[g + 2]! * fz;
    g = perm[A0 + z1]! * 3; const p = G[g]! * fx + G[g + 1]! * fy + G[g + 2]! * gz;
    g = perm[B0 + z1]! * 3; const q = G[g]! * gx + G[g + 1]! * fy + G[g + 2]! * gz;
    g = perm[A1 + z1]! * 3; const r = G[g]! * fx + G[g + 1]! * gy + G[g + 2]! * gz;
    g = perm[B1 + z1]! * 3; const s = G[g]! * gx + G[g + 1]! * gy + G[g + 2]! * gz;
    const ab = a + (b - a) * u, cd = c + (d - c) * u, pq = p + (q - p) * u, rs = r + (s - r) * u;
    const n = ab + (cd - ab) * v, m = pq + (rs - pq) * v;
    return n + (m - n) * w;
  };
  // The feature point of each neighbouring cell, measured from the corner of the cell being looked at.
  const pts = new Float64Array(81);
  let held = -1;
  /** Distance to the nearest feature point, 0 to about 1. */
  const worley = (x: Axis, i: number, y: Axis, j: number, z: Axis, k: number) => {
    const xa = x.a[i]!, ya = y.a[j]!, za = z.a[k]!, cell = ((x.P * 64 + xa) * 64 + ya) * 64 + za;
    if (cell !== held) {
      held = cell;
      // The cell itself first: its point is usually the nearest, and rules most of the others out by one axis alone.
      for (let n = 0, o = 0; n < 27; n++) {
        const m = n === 0 ? 13 : n <= 13 ? n - 1 : n, dx = m % 3, dy = ((m / 3) | 0) % 3, dz = (m / 9) | 0;
        const c = perm[perm[perm[dx === 0 ? x.c[i]! : dx === 1 ? xa : x.b[i]!]! + (dy === 0 ? y.c[j]! : dy === 1 ? ya : y.b[j]!)]! + (dz === 0 ? z.c[k]! : dz === 1 ? za : z.b[k]!)]!;
        pts[o++] = dx - 1 + perm[c]! / 255; pts[o++] = dy - 1 + perm[c + 91]! / 255; pts[o++] = dz - 1 + perm[c + 173]! / 255;
      }
    }
    const fx = x.t[i]!, fy = y.t[j]!, fz = z.t[k]!;
    let best = 9;
    for (let o = 0; o < 81; o += 3) {
      const dx = pts[o]! - fx; let d = dx * dx; if (d >= best) continue;
      const dy = pts[o + 1]! - fy; d += dy * dy; if (d >= best) continue;
      const dz = pts[o + 2]! - fz; d += dz * dz; if (d < best) best = d;
    }
    return Math.sqrt(best);
  };
  return { perlin, worley, axis };
}

/** Ground and water detail: R height, GB slope, A pebbles. Tiles seamlessly. */
export function detailPixels(): Uint8Array<ArrayBuffer> {
  const S = GRAIN;
  const { perlin, worley, axis } = periodic(4242), row = (f: number) => axis(Float64Array.from({ length: S }, (_, i) => (i / S) * f), f);
  const oct = Array.from({ length: 6 }, (_, o) => ({ x: row(5 * 2 ** o), z: axis([0.5 + o], 5 * 2 ** o) })), cells = row(22), slice = axis([3.5], 22);
  const H = new Float32Array(S * S), W = new Float32Array(S * S);
  for (let j = 0; j < S; j++)
    for (let i = 0; i < S; i++) {
      let s = 0, a = 0.5;
      for (let o = 0; o < 6; o++) {
        const l = oct[o]!;
        s += perlin(l.x, i, l.x, j, l.z, 0) * a * (o === 1 ? 1.2 : 1);
        a *= 0.56;
      }
      const w = worley(cells, i, cells, j, slice, 0);
      W[j * S + i] = w;
      H[j * S + i] = s + 0.1 * (0.5 - w);
    }
  const data = new Uint8Array(S * S * 4);
  const at = (i: number, j: number) => H[((j + S) % S) * S + ((i + S) % S)]!;
  for (let j = 0; j < S; j++)
    for (let i = 0; i < S; i++) {
      const o = (j * S + i) * 4;
      data[o] = saturate(0.5 + at(i, j) * 0.8) * 255;
      data[o + 1] = saturate(0.5 + (at(i + 1, j) - at(i - 1, j)) * 3.6) * 255;
      data[o + 2] = saturate(0.5 + (at(i, j + 1) - at(i, j - 1)) * 3.6) * 255;
      data[o + 3] = saturate(W[j * S + i]!) * 255;
    }
  return data;
}

/** Volume noise for clouds and galactic dust: R billowy shape, G fine erosion, B and A smooth fields. */
export function volumePixels(): Uint8Array<ArrayBuffer> {
  const S = VOLUME;
  const { perlin, worley, axis } = periodic(777), row = (f: number, add = 0) => axis(Float64Array.from({ length: S }, (_, i) => (i / S) * f + add), f);
  const a4 = row(4), a8 = row(8), a16 = row(16), b4 = row(4, 0.5), c4 = row(4, 0.25), b8 = row(8, 0.5);
  const data = new Uint8Array(S * S * S * 4);
  // One lattice at a time, so that a cell's points are found once a row and not once a dot.
  const W = [a4, a8, a16].map((a) => { const w = new Float64Array(S * S * S); for (let k = 0, n = 0; k < S; k++) for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) w[n++] = worley(a, i, a, j, a, k); return w; });
  let o = 0;
  for (let k = 0; k < S; k++)
    for (let j = 0; j < S; j++)
      for (let i = 0; i < S; i++, o += 4) {
        const p = perlin(a4, i, a4, j, a4, k) * 0.62 + perlin(a8, i, a8, j, a8, k) * 0.31 + perlin(a16, i, a16, j, a16, k) * 0.16;
        const n = o >> 2, w1 = 1 - W[0]![n]!, w2 = 1 - W[1]![n]!, w3 = 1 - W[2]![n]!;
        const billow = w1 * 0.6 + w2 * 0.3 + w3 * 0.1;
        data[o] = saturate(0.5 + p * 0.55 + (billow - 0.5) * 0.75) * 255;
        data[o + 1] = saturate(w2 * 0.6 + w3 * 0.4) * 255;
        data[o + 2] = saturate(0.5 + p * 0.95) * 255;
        data[o + 3] = saturate(0.5 + 0.95 * (perlin(b4, i, a4, j, c4, k) * 0.7 + perlin(a8, i, b8, j, a8, k) * 0.35)) * 255;
      }
  return data;
}

type Brush = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
/** Something to draw on, whether or not there is a page. */
const easel = (w: number): Brush => {
  if (typeof document === 'undefined') return new OffscreenCanvas(w, w).getContext('2d', { willReadFrequently: true })!;
  const c = document.createElement('canvas'); c.width = c.height = w; return c.getContext('2d', { willReadFrequently: true })!;
};
export interface SheetJob { S: number; m: number; seed: number; mech: boolean }
export interface SheetPixels { map: Uint8Array<ArrayBuffer>; nor: Uint8Array<ArrayBuffer>; orm: Uint8Array<ArrayBuffer> }
/** Panelling, fasteners, vents, stencils and grime on a seamless square `m` metres across. */
export function sheetPixels({ S, m, seed, mech }: SheetJob, src: Uint8Array): SheetPixels {
  const C = easel(S), H = easel(S), R = easel(S), rng = new Rng(seed), k = S / m;
  const grey = (v: number, a = 1) => `rgba(${v | 0},${v | 0},${v | 0},${a})`;
  for (const [c, f] of [[C, '#f4f4f4'], [H, grey(128)], [R, grey(128)]] as const) {
    c.fillStyle = f;
    c.fillRect(0, 0, S, S);
    c.lineCap = 'butt';
  }
  const rr = (c: Brush, x: number, y: number, w: number, h: number, r: number) => {
    c.beginPath();
    c.roundRect(x * k, y * k, w * k, h * k, r * k);
  };
  const line = (x: number, y: number, w: number, h: number, r: number, wide = 0.013, dark = 0.8) => {
    rr(C, x, y, w, h, r);
    C.strokeStyle = `rgba(28,26,25,${0.07 * dark})`;
    C.lineWidth = wide * 6 * k;
    C.stroke();
    C.strokeStyle = `rgba(16,16,18,${dark})`;
    C.lineWidth = Math.max(1.2, wide * k);
    C.stroke();
    rr(H, x, y, w, h, r);
    H.strokeStyle = grey(96, 0.6);
    H.lineWidth = Math.max(2.5, wide * 2.2 * k);
    H.stroke();
    H.strokeStyle = grey(30);
    H.lineWidth = Math.max(1.2, wide * k);
    H.stroke();
  };
  const bolt = (x: number, y: number, r = 0.0075) => {
    C.fillStyle = 'rgba(30,30,32,.55)';
    C.beginPath();
    C.arc(x * k, y * k, r * k, 0, 7);
    C.fill();
    H.fillStyle = grey(74);
    H.beginPath();
    H.arc(x * k, y * k, r * 1.1 * k, 0, 7);
    H.fill();
  };
  const boltRow = (x: number, y: number, w: number, h: number, inset: number, gap: number) => {
    const nx = Math.max(1, Math.round((w - inset * 2) / gap)), ny = Math.max(1, Math.round((h - inset * 2) / gap));
    for (let i = 0; i <= nx; i++) for (const yy of [y + inset, y + h - inset]) bolt(x + inset + ((w - inset * 2) * i) / nx, yy);
    for (let i = 1; i < ny; i++) for (const xx of [x + inset, x + w - inset]) bolt(xx, y + inset + ((h - inset * 2) * i) / ny);
  };
  const louvers = (x: number, y: number, w: number, h: number, n: number) => {
    for (let i = 0; i < n; i++) {
      const yy = y + (h * (i + 0.2)) / n, hh = (h / n) * 0.5;
      const g = H.createLinearGradient(0, yy * k, 0, (yy + hh) * k);
      g.addColorStop(0, grey(20));
      g.addColorStop(1, grey(128));
      H.fillStyle = g;
      rr(H, x, yy, w, hh, hh * 0.4);
      H.fill();
      const q = C.createLinearGradient(0, yy * k, 0, (yy + hh) * k);
      q.addColorStop(0, 'rgba(8,8,10,.92)');
      q.addColorStop(1, 'rgba(40,40,42,.25)');
      C.fillStyle = q;
      rr(C, x, yy, w, hh, hh * 0.4);
      C.fill();
    }
  };
  const words = ['NO STEP', 'LIFT POINT', 'VENT', 'GND', 'O2 FILL', 'JACK 04', 'STATIC PORT', 'KEEP CLEAR', 'ACCESS 12B', 'H2O', 'HARD POINT', 'PURGE'];
  const panel = (x: number, y: number, w: number, h: number) => {
    const g = rng.chance(0.1) ? rng.range(196, 216) : rng.range(232, 250), warm = rng.range(-3, 4);
    C.fillStyle = `rgb(${g + warm},${g},${g - warm})`;
    C.fillRect(x * k, y * k, w * k, h * k);
    H.fillStyle = grey(128 + rng.range(-7, 7));
    H.fillRect(x * k, y * k, w * k, h * k);
    R.fillStyle = grey(128 + rng.range(-16, 16));
    R.fillRect(x * k, y * k, w * k, h * k);
    line(x, y, w, h, 0);
    const small = Math.min(w, h);
    if (rng.chance(mech ? 0.8 : 0.55)) boltRow(x, y, w, h, 0.045, mech ? 0.11 : rng.pick([0.16, 0.22, 0.3]));
    const r = rng.next();
    if (small < 0.3) return;
    if (r < 0.2) {
      const hw = w * rng.range(0.35, 0.6), hh = h * rng.range(0.35, 0.6), hx = x + (w - hw) * rng.range(0.25, 0.75), hy = y + (h - hh) * rng.range(0.25, 0.75);
      line(hx, hy, hw, hh, 0.05, 0.01, 0.7);
      boltRow(hx, hy, hw, hh, 0.035, 0.18);
      H.fillStyle = grey(140, 0.5);
      rr(H, hx + 0.01, hy + 0.01, hw - 0.02, hh - 0.02, 0.045);
      H.fill();
    } else if (r < (mech ? 0.5 : 0.3)) {
      const lw = Math.min(w * 0.6, 0.6), lh = Math.min(h * 0.55, 0.42);
      louvers(x + (w - lw) / 2, y + (h - lh) / 2, lw, lh, Math.max(3, Math.round(lh / 0.055)));
    } else if (r < 0.4) {
      const cx = x + w * rng.range(0.3, 0.7), cy = y + h * rng.range(0.3, 0.7), q = rng.range(0.05, 0.09);
      line(cx - q, cy - q, q * 2, q * 2, q, 0.009, 0.8);
      line(cx - q * 0.6, cy - q * 0.6, q * 1.2, q * 1.2, q * 0.6, 0.007, 0.5);
      bolt(cx, cy, 0.012);
    } else if (r < 0.58 && !mech) {
      C.font = `600 ${0.062 * k}px ${FONT}`;
      C.fillStyle = 'rgba(34,34,38,.78)';
      const s = rng.pick(words);
      C.fillText(s, (x + 0.09) * k, (y + h - 0.09) * k, (w - 0.18) * k);
      C.fillRect((x + 0.09) * k, (y + h - 0.075) * k, Math.min(w - 0.18, 0.3) * k, 0.008 * k);
    }
  };
  const split = (x: number, y: number, w: number, h: number, d: number) => {
    const a = w * h, big = mech ? 0.09 : 0.9;
    if ((a < big * rng.range(0.7, 3.2) && d > 2) || Math.max(w, h) < (mech ? 0.24 : 0.55)) return panel(x, y, w, h);
    const f = rng.pick([0.33, 0.5, 0.5, 0.62]);
    if (w * (mech ? 1 : 0.62) > h) {
      split(x, y, w * f, h, d + 1);
      split(x + w * f, y, w * (1 - f), h, d + 1);
    } else {
      split(x, y, w, h * f, d + 1);
      split(x, y + h * f, w, h * (1 - f), d + 1);
    }
  };
  split(0, 0, m, m, 0);
  // Streaks drawn back along the airflow, then a few honest scratches.
  for (let i = 0; i < (mech ? 40 : 150); i++) {
    const x = rng.range(0, m), y = rng.range(0, m), l = rng.range(0.15, 1.1), a = rng.range(0.03, 0.13), h = rng.range(0.008, 0.05);
    for (const o of [0, -m]) {
      const g = C.createLinearGradient((x + o) * k, 0, (x + o + l) * k, 0);
      g.addColorStop(0, `rgba(60,48,36,0)`);
      g.addColorStop(0.5, `rgba(60,48,36,${a})`);
      g.addColorStop(1, `rgba(60,48,36,0)`);
      C.fillStyle = g;
      C.fillRect((x + o) * k, y * k, l * k, h * k);
    }
  }
  for (let i = 0; i < 90; i++) {
    const x = rng.range(0.1, m - 0.3) * k, y = rng.range(0.1, m - 0.2) * k, a = rng.range(-0.5, 0.5), l = rng.range(0.02, 0.16) * k;
    R.strokeStyle = grey(70, 0.8);
    R.lineWidth = 1.3;
    R.beginPath();
    R.moveTo(x, y);
    R.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
    R.stroke();
  }

  // Cloudy dirt and wear noise from the shared detail texture, at two scales.
  const D = easel(512), id = D.createImageData(512, 512);
  for (let i = 0; i < 512 * 512; i++) {
    id.data[i * 4] = id.data[i * 4 + 1] = id.data[i * 4 + 2] = src[i * 4]!;
    id.data[i * 4 + 3] = 255;
  }
  D.putImageData(id, 0, 0);
  const N = easel(S);
  N.drawImage(D.canvas, 0, 0, S, S);
  N.globalAlpha = 0.5;
  const tiles = mech ? 2 : 4, q = S / tiles;
  for (let i = 0; i < tiles * tiles; i++) N.drawImage(D.canvas, (i % tiles) * q, Math.floor(i / tiles) * q, q, q);

  const px = (c: Brush) => c.getImageData(0, 0, S, S);
  const c = px(C), cd = c.data, h = px(H).data, r = px(R).data, n = px(N).data;
  const nor = new Uint8Array(S * S * 4), orm = new Uint8Array(S * S * 4), mask = S - 1, bump = mech ? 0.02 : 0.013;
  for (let j = 0; j < S; j++)
    for (let i = 0; i < S; i++) {
      const o = (j * S + i) * 4, L = (j * S + ((i - 1) & mask)) * 4, Rt = (j * S + ((i + 1) & mask)) * 4, U = (((j - 1) & mask) * S + i) * 4, Dn = (((j + 1) & mask) * S + i) * 4;
      const dx = (h[Rt]! - h[L]!) * bump, dy = (h[Dn]! - h[U]!) * bump, l = 1 / Math.sqrt(dx * dx + dy * dy + 1);
      nor[o] = (0.5 - dx * l * 0.5) * 255;
      nor[o + 1] = (0.5 - dy * l * 0.5) * 255;
      nor[o + 2] = (0.5 + l * 0.5) * 255;
      nor[o + 3] = 255;
      const w = n[o]! / 255, dirt = smoothstep(0.46, 0.78, w) * (mech ? 0.3 : 0.15);
      cd[o] = cd[o]! * (1 - dirt * 0.85);
      cd[o + 1] = cd[o + 1]! * (1 - dirt);
      cd[o + 2] = cd[o + 2]! * (1 - dirt * 1.2);
      orm[o] = n[o]!;
      orm[o + 1] = clamp((mech ? 0.5 : 0.47) + (r[o]! - 128) / 420 + (w - 0.5) * 0.35, 0.2, 0.95) * 255;
      orm[o + 2] = (mech ? 0.5 : 0.12) * 255;
      orm[o + 3] = 255;
    }
  return { map: new Uint8Array(cd.buffer as ArrayBuffer), nor, orm };
}

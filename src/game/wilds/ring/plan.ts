import { TAU, clamp, lerp, saturate, smoothstep } from '../../../core/math';
import { Rng } from '../../../core/rng';

/**
 * The lie of the land, and nothing else: no drawing here. The ring lies in its own axes: `y` across it, from edge to edge, and round it by the angle `th`,
 * at `r` from the middle. Height is up toward the sun, so `h = R - r`, metres; the sea is at nought.
 */
export const R = 100e3, HALF = 12e3, RIM = 5200, THICK = 900, WALL = 700;
/** The sun, and the shades that go round it: how big, how far out, how many. */
export const SUN_R = 3900, SHADE_R = 36e3, SHADES = 3, SHADE_HALF = 0.5;
/** The picture of the ground: so many dots round, and across. */
export const NX = 8192, NY = 320;

/** Angle, brought to within half a turn. */
export const near = (a: number) => a - TAU * Math.round(a / TAU);

// ------------------------------------------------------------------ the river that meets itself
const BENDS = [[3, 2900, 0.4], [7, 1500, 2.1], [16, 820, 4.4], [37, 430, 1.1], [71, 190, 5.2]] as const;
export const riverY = (th: number) => { let y = 0; for (const [n, a, p] of BENDS) y += a * Math.sin(n * th + p); return y; };
/** How far it goes across for each metre round. */
export const riverSlope = (th: number) => { let y = 0; for (const [n, a, p] of BENDS) y += a * n * Math.cos(n * th + p); return y / R; };
/** Half as wide as it is. */
export const riverWide = (th: number) => 380 + 80 * Math.sin(5 * th + 1) + 50 * Math.sin(23 * th);

export interface Sea { th: number; y: number; a: number; b: number }
export const SEAS: readonly Sea[] = [{ th: 2.1, y: 4600, a: 44e3, b: 10.2e3 }, { th: 4.35, y: -5200, a: 32e3, b: 9.2e3 }, { th: 5.75, y: 5200, a: 13e3, b: 4300 }];
/** Where the sea goes over the edge, and into the sky. */
export const FALLS: readonly { th: number; side: 1 | -1; w: number }[] = [{ th: 2.02, side: 1, w: 1500 }, { th: 2.27, side: 1, w: 700 }, { th: 4.36, side: -1, w: 1900 }];

export type EngineId = 'cork' | 'fans' | 'plug' | 'pilot';
/** The old engines on the rim: round, which side, and what each is called by those who live under it. */
export const ENGINES: readonly { id: EngineId; th: number; side: 1 | -1; name: string }[] = [
  { id: 'cork', th: 0.42, side: 1, name: 'Old Wheezer' }, { id: 'fans', th: 1.36, side: -1, name: 'The Three Sisters' }, { id: 'plug', th: 3.36, side: 1, name: 'Big Loud' }, { id: 'pilot', th: 5.1, side: -1, name: 'The Cold One' },
];
/** An engine in its own axes: `z` along it, the way it blows, `y` out from the rim, `x` up to the sun. */
export const ENGINE = { long: 5200, wide: 1050, bore: 340, off: HALF + WALL + 1250, h: 1500 } as const;
export const FANS = [-1300, 0, 1300] as const, FAN = { blades: 4, fill: 0.36, thick: 46 } as const;
/** Where the missing part goes: a socket in the top of Big Loud, in the engine's axes. */
export const SOCKET = [1050, 0, 300] as const;

export interface Town { th: number; y: number; r: number; h: number; name: string }
export const HOME_TH = 0, BRIDGES = 14;
const NAMES = ['Overlook', 'Nether Wick', 'Saltmarrow', 'Tuppenny', 'Long Acre', 'Hob’s Landing', 'Thrupp', 'Windle', 'Eaves', 'Pockett', 'Candlewick', 'Low Hanging', 'Marl', 'Oxter', 'Bellwether', 'Quince', 'Far Quince', 'Dunmow', 'Peck', 'Little Peck', 'Sallow', 'Mostly', 'Underby', 'Cobbleshaw', 'Last Orders', 'Tansy', 'Gable End', 'Wether Down'];
/** One every so often, by the river, on whichever side has room. The first is Overlook, where the green is. */
export const TOWNS: readonly Town[] = (() => {
  const g = new Rng(0x40096), n = NAMES.length, out: Town[] = [];
  for (let i = 0; i < n; i++) {
    const r = i ? g.range(420, 1150) : 620, side = i % 2 ? 1 : -1; let th = (i / n) * TAU + (i ? g.range(-0.05, 0.05) : HOME_TH);
    // Not in the sea. Up or down the river until there is land.
    for (let k = 0; k < 200 && SEAS.some((s) => sea(s, th, riverY(th)) < 1.35); k++) th += 0.012;
    const y0 = riverY(th), s = Math.abs(y0 + side * 2200) < 9000 ? side : -side; out.push({ th, y: y0 + s * (riverWide(th) + r * 0.9 + 60), r, h: i ? g.range(14, 46) : 46, name: NAMES[i]! });
  }
  return out;
})();
export const BELLWETHER = NAMES.indexOf('Bellwether');
/** Bridges over the river, more or less one to a village; not over the sea. */
export const SPANS: readonly number[] = (() => { const out: number[] = []; for (let i = 0; i < BRIDGES; i++) { let th = 0.055 + (i / BRIDGES) * TAU; for (let k = 0; k < 200 && SEAS.some((s) => sea(s, th, riverY(th)) < 1.3); k++) th += 0.01; if (!out.some((o) => Math.abs(near(o - th)) < 0.05)) out.push(th); } return out.sort((a, b) => a - b); })();
/** Highest a ship may be over the water and still go under, metres. */
export const ARCH = 210;

/** How far out from the middle of a sea: under one is wet. */
export function sea(s: Sea, th: number, y: number) { const a = (near(th - s.th) * R) / s.a, b = (y - s.y) / s.b; return Math.sqrt(a * a + b * b); }

// ------------------------------------------------------------------ noise, the same everywhere
const LUT = 256, perm = new Uint8Array(LUT * 4), val = new Float32Array(LUT * 4);
{ const g = new Rng(0x7a11), v = Array.from({ length: LUT }, () => g.next()), p = Array.from({ length: LUT }, (_, i) => i); for (let i = LUT - 1; i > 0; i--) { const j = Math.floor(g.next() * (i + 1)), t = p[i]!; p[i] = p[j]!; p[j] = t; } for (let i = 0; i < LUT * 4; i++) { perm[i] = p[i & 255]!; val[i] = v[p[i & 255]!]!; } }
/** 0 to 1, smooth. */
export function noise(x: number, y: number, z: number) {
  const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), fx = x - X, fy = y - Y, fz = z - Z, u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10), w = fz * fz * fz * (fz * (fz * 6 - 15) + 10);
  const yi = Y & 255, zi = Z & 255, A = perm[X & 255]! + yi, B = perm[(X & 255) + 1]! + yi, aa = perm[A]! + zi, ab = perm[A + 1]! + zi, ba = perm[B]! + zi, bb = perm[B + 1]! + zi;
  const a0 = val[aa]!, b0 = val[ab]!, c0 = val[aa + 1]!, d0 = val[ab + 1]!, a = a0 + (val[ba]! - a0) * u, b = b0 + (val[bb]! - b0) * u, c = c0 + (val[ba + 1]! - c0) * u, d = d0 + (val[bb + 1]! - d0) * u, e = a + (b - a) * v;
  return e + (c + (d - c) * v - e) * w;
}
export function fbm(x: number, y: number, z: number, oct: number) { let s = 0, a = 0.5, n = 0; for (let i = 0; i < oct; i++) { s += a * noise(x, y, z); n += a; a *= 0.5; x = x * 2.03 + 17.1; y = y * 2.03 + 3.7; z = z * 2.03 + 9.2; } return s / n; }
/** Sharp along the tops, as hills are that have been rained on. */
function ridges(x: number, y: number, z: number, oct: number) { let s = 0, a = 0.5, n = 0, w = 1; for (let i = 0; i < oct; i++) { let k = 1 - Math.abs(noise(x, y, z) * 2 - 1); k *= k * w; w = saturate(k * 2); s += a * k; n += a; a *= 0.5; x = x * 2.07 + 5.3; y = y * 2.07 + 11.9; z = z * 2.07 + 1.7; } return s / n; }

/** What changes slowly from place to place, so that it need not be asked for everywhere. */
const SLOW = 8, slow = new Float64Array(SLOW);
function fields(th: number, y: number, o: Float64Array | Float32Array, at = 0) {
  const cx = Math.cos(th) * R, cz = Math.sin(th) * R;
  o[at] = fbm(cx / 19e3, y / 19e3, cz / 19e3, 3); o[at + 1] = smoothstep(0.5, 0.64, fbm(cx / 27e3 + 40, y / 27e3, cz / 27e3 + 11, 2)); o[at + 2] = smoothstep(6800, 11600, Math.abs(y)) * (0.25 + 0.95 * smoothstep(0.35, 0.65, noise(cx / 13e3 + 7, y / 30e3, cz / 13e3)));
  o[at + 3] = fbm(cx / 9000, y / 9000 + 5, cz / 9000, 4); o[at + 4] = fbm(cx / 21e3 + 90, y / 21e3, cz / 21e3 + 4, 3); o[at + 5] = fbm(cx / 4300, y / 4300, cz / 4300, 3); o[at + 6] = noise(cx / 1500, y / 1500, cz / 1500); o[at + 7] = fbm(cx / 2600 + 8, y / 2600, cz / 2600, 2);
}
/** What is at one place: how high, how wet, how wooded, how much of a town, how much farmed. */
export interface Lie { h: number; moist: number; wood: number; town: number; farm: number }
export function lie(th: number, y: number, out: Lie, towns: readonly Town[] = TOWNS, S: ArrayLike<number> | null = null): Lie {
  if (!S) { fields(th, y, slow); S = slow; }
  const cx = Math.cos(th) * R, cz = Math.sin(th) * R, wide = riverWide(th), sl = riverSlope(th), d = Math.abs(y - riverY(th)) / Math.sqrt(1 + sl * sl);
  const broad = S[0]!, mount = S[1]!, foot = S[2]!;
  const fine = fbm(cx / 520 + 31, y / 520, cz / 520, 3) - 0.5, roll = S[5]! - 0.5 + fine * 0.125, up = Math.max(mount, foot * 0.8), rg = up > 0.01 ? ridges(cx / 8200 + 3, y / 8200, cz / 8200, 6) : 0;
  let h = 130 + 620 * (broad - 0.47) + roll * (240 + 420 * up) + up * Math.pow(rg, 1.35) * 4300;
  let shore = 9; for (const s of SEAS) { const q = sea(s, th, y); if (q < 1.6) shore = Math.min(shore, q + (S[3]! + fine * 0.12 - 0.5) * 0.75); }
  // Islands: the ragged parts of the bottom come up through it.
  if (shore < 1.25) h = lerp(-190 + 420 * Math.max(0, roll * 2.2 - 0.18) * 2, h, smoothstep(0.82, 1.22, shore));
  for (const f of FALLS) { const q = Math.abs(near(th - f.th)) * R; if (q < f.w * 2 && y * f.side > 7000) h = lerp(h, -45, (1 - smoothstep(f.w * 1.1, f.w * 1.9, q)) * smoothstep(7200, 8800, y * f.side)); }
  // Towns stand on level ground, and somebody ploughs what is round them.
  let town = 0, farm = 0; for (const t of towns) { const ds = near(th - t.th) * R; if (Math.abs(ds) > 9000) continue; const q = Math.hypot(ds, y - t.y); if (q < 9000) { const k = 1 - smoothstep(t.r * 1.05, t.r * 2.6, q); h = lerp(h, t.h, k); town = Math.max(town, 1 - smoothstep(t.r * 0.72, t.r * 1.04, q)); farm = Math.max(farm, 1 - smoothstep(t.r + 2400, t.r + 6600, q + (S[6]! - 0.5) * 2600)); } }
  // The river: flat land beside it, and in the hills a gorge.
  const bank = lerp(2700, 1150, up), k = smoothstep(wide * 1.1, wide * 1.1 + bank, d); h = lerp(Math.min(h, 13 + roll * 14), h, k * k * (0.3 + 0.7 * k));
  if (d < wide * 1.45) h = Math.min(h, lerp(-34, 12, smoothstep(wide * 0.62, wide * 1.32, d)));
  const damp = saturate(S[4]! * 2.4 - 0.72 + (1 - k) * 0.22), wild = S[7]! + fine * 0.2;
  farm *= smoothstep(4, 16, h) * (1 - smoothstep(230, 420, h)) * (1 - town); town *= smoothstep(3, 9, h);
  out.h = clamp(h, -200, 4300); out.moist = damp; out.town = town; out.farm = farm;
  out.wood = smoothstep(0.47, 0.56, wild + (damp - 0.5) * 0.32) * (1 - town) * (1 - farm * 0.86) * smoothstep(5, 20, h) * (1 - smoothstep(1050, 1650, h + (wild - 0.5) * 900));
  return out;
}

/** The whole of it, worked out once: heights for whoever flies over it, and pictures for the graphics card. */
export interface Baked { h: Float32Array<ArrayBuffer>; /** Height, slope round, slope across, how open to the sky; halves. */ a: Uint16Array<ArrayBuffer>; /** Damp, wood, town, farm. */ b: Uint8Array<ArrayBuffer> }
const F = new Float32Array(1), I = new Int32Array(F.buffer);
/** A number in sixteen bits. Small ones go to nought. */
export function half(v: number) { F[0] = v; const x = I[0]!, s = (x >> 16) & 0x8000, e = ((x >> 23) & 255) - 112; if (e <= 0) return s; if (e >= 31) return s | 0x7bff; return s | (e << 10) | ((x >> 13) & 1023); }
export function bake(nx = NX, ny = NY): Baked {
  const n = nx * ny, h = new Float32Array(n), a = new Uint16Array(n * 4), b = new Uint8Array(n * 4), l: Lie = { h: 0, moist: 0, wood: 0, town: 0, farm: 0 }, sx = (TAU * R) / nx, sy = (HALF * 2) / ny;
  // The slow parts, at every fourth place, and drawn out between them.
  const E = 4, gy = Math.ceil(ny / E) + 2, cols = [new Float32Array(gy * SLOW), new Float32Array(gy * SLOW)] as const, S = new Float32Array(SLOW), fill = (c: Float32Array, i: number) => { for (let j = 0; j < gy; j++) fields(((i + 0.5) / nx) * TAU, ((j * E + 0.5) / ny - 0.5) * HALF * 2, c, j * SLOW); };
  let [c0, c1] = cols as readonly Float32Array[] as [Float32Array, Float32Array]; fill(c1, 0);
  for (let i = 0; i < nx; i++) {
    if (i % E === 0) { [c0, c1] = [c1, c0]; fill(c1, i + E); } const fi = (i % E) / E;
    const th = ((i + 0.5) / nx) * TAU, by = TOWNS.filter((t) => Math.abs(near(t.th - th)) * R < 9000);
    for (let j = 0; j < ny; j++) { const k = j * nx + i, o = k * 4, q = (j >> 2) * SLOW, fj = (j % E) / E; for (let m = 0; m < SLOW; m++) { const a0 = c0[q + m]! + (c1[q + m]! - c0[q + m]!) * fi, a1 = c0[q + SLOW + m]! + (c1[q + SLOW + m]! - c0[q + SLOW + m]!) * fi; S[m] = a0 + (a1 - a0) * fj; } lie(th, ((j + 0.5) / ny - 0.5) * HALF * 2, l, by, S); h[k] = l.h; b[o] = l.moist * 255; b[o + 1] = l.wood * 255; b[o + 2] = l.town * 255; b[o + 3] = l.farm * 255; }
  }
  // How much of the sky each place sees, near enough: lower than what is round it is darker.
  const W = Math.max(2, Math.round(nx / 1024)), wide = new Float32Array(n), soft = new Float32Array(n);
  for (let j = 0; j < ny; j++) { let s = 0; const q = j * nx; for (let i = -W; i <= W; i++) s += h[q + ((i + nx) % nx)]!; for (let i = 0; i < nx; i++) { wide[q + i] = s / (W * 2 + 1); s += h[q + ((i + W + 1) % nx)]! - h[q + ((i - W + nx) % nx)]!; } }
  for (let i = 0; i < nx; i++) { let s = 0; for (let j = -W; j <= W; j++) s += wide[clamp(j, 0, ny - 1) * nx + i]!; for (let j = 0; j < ny; j++) { soft[j * nx + i] = s / (W * 2 + 1); s += wide[Math.min(ny - 1, j + W + 1) * nx + i]! - wide[Math.max(0, j - W) * nx + i]!; } }
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const q = j * nx, k = q + i, o = k * 4, dx = (h[q + ((i + 1) % nx)]! - h[q + ((i + nx - 1) % nx)]!) / (2 * sx), up = Math.min(ny - 1, j + 1), dn = Math.max(0, j - 1), dy = (h[up * nx + i]! - h[dn * nx + i]!) / ((up - dn) * sy);
    a[o] = half(h[k]!); a[o + 1] = half(dx); a[o + 2] = half(dy); a[o + 3] = half(clamp(0.5 + (h[k]! - soft[k]!) / 260, 0, 1));
  }
  return { h, a, b };
}
/** How high the ground is, as smooth as it is drawn: the same sum as `groundH` in ring-light.ts. */
export function heightAt(h: Float32Array, th: number, y: number, nx = NX, ny = NY) {
  const u = (((th / TAU) % 1) + 1) % 1 * nx - 0.5, v = clamp((y / (HALF * 2) + 0.5) * ny - 0.5, 0, ny - 1), i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j; let s = 0;
  const wx = [(1 - f) ** 3 / 6, (3 * f ** 3 - 6 * f * f + 4) / 6, 0, f ** 3 / 6], wy = [(1 - g) ** 3 / 6, (3 * g ** 3 - 6 * g * g + 4) / 6, 0, g ** 3 / 6]; wx[2] = 1 - wx[0]! - wx[1]! - wx[3]!; wy[2] = 1 - wy[0]! - wy[1]! - wy[3]!;
  for (let b = 0; b < 4; b++) { const q = clamp(j + b - 1, 0, ny - 1) * nx; let r = 0; for (let a = 0; a < 4; a++) r += wx[a]! * h[q + ((i + a - 1 + nx) % nx)]!; s += wy[b]! * r; }
  return s;
}

// ------------------------------------------------------------------ day and night
/** How far through the shades a ray from the sun to a place goes: 1 in the open, 0 behind one. `sx`, `sz` is how far off the middle the sun is; `turn` which way round the shades are. */
export function dayAt(x: number, z: number, sx: number, sz: number, turn: number) {
  let dx = x - sx, dz = z - sz; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l; const b = sx * dx + sz * dz, t = -b + Math.sqrt(Math.max(0, b * b - (sx * sx + sz * sz) + SHADE_R * SHADE_R));
  const a = Math.atan2(sz + dz * t, sx + dx * t) - turn, step = TAU / SHADES, q = Math.abs(a - step * Math.round(a / step)); return smoothstep(SHADE_HALF - 0.075, SHADE_HALF + 0.095, q);
}

/** Metres to a tube with its ends open, in an engine's axes: inside the wall is less than nothing. */
export function tubeGap(x: number, y: number, z: number) {
  const q = Math.hypot(x, y), mid = (ENGINE.wide + bore(z)) / 2, half_ = (ENGINE.wide - bore(z)) / 2, a = Math.abs(q - mid) - half_, b = Math.abs(z) - ENGINE.long / 2;
  return a > 0 && b > 0 ? Math.hypot(a, b) : Math.max(a, b);
}
/** The bore is wider at either end. */
export const bore = (z: number) => ENGINE.bore + 420 * smoothstep(ENGINE.long * 0.33, ENGINE.long * 0.5, Math.abs(z));
/** Whether a blade of a fan is at this angle. */
export const blade = (a: number, turn: number) => { const s = TAU / FAN.blades, q = Math.abs(a - turn - s * Math.round((a - turn) / s)); return q < (s * FAN.fill) / 2; };

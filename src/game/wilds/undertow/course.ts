import { TAU, clamp, lerp, smoothstep, type Rgb } from '../../../core/math';
import { Rng, hash32 } from '../../../core/rng';
import { distLy, starsNear } from '../../../universe/galaxy';
import { commonAt } from '../../../universe/wilds';
import type { StarRef } from '../../../universe/types';

/**
 * The way through, as numbers. Every mouth has one arm of the river, from its own star to the hollow in the middle where all of them meet, and a ride is
 * one arm in and another out. So the way back is the way there turned round, whichever two they are. Nothing here draws or moves anything.
 * Along an arm `s` is metres from the mouth; across it `x`, `y` are metres from the middle, in axes that never twist by themselves.
 */
export const STEP = 64, LONG = 81_408, KNOTS = LONG / STEP + 1;
/** How wide it is where it meets the sky, and where it meets the hollow. */
export const GATE = 1500, MEET = 1500;
export type Reach = 'throat' | 'glide' | 'rapids' | 'coil' | 'fork' | 'hall' | 'narrows' | 'meet';
export interface Section { kind: Reach; a: number; b: number }

/** One tube: places, up, width, and what it is like there, by knot. */
export interface Track {
  /** Metres of the arm it runs along. */ a: number; b: number;
  c: Float64Array; u: Float64Array; r: Float32Array; /** 0 calm to 1 white water. */ rough: Float32Array; /** 0 to 1: opened out into a hall of stars. */ hall: Float32Array; /** Metres a second the water goes by itself. */ pace: Float32Array;
  deep: Float32Array; glow: Float32Array;
}
export interface Spot { s: number; alt: boolean; x: number; y: number }
export type ThingKind = 'rock' | 'beam' | 'crate' | 'lighthouse' | 'street' | 'clock' | 'sea' | 'hulk' | 'orchard' | 'carriage' | 'wheel' | 'traveller' | 'house';
/** Something in the water. It goes along with whoever meets it: at `s` they are level, and `k` is how much of their speed it shares, so 0 stands still and less than 0 comes the other way. */
export interface Thing extends Spot { id: number; kind: ThingKind; k: number; /** Metres to the edge of it, for bumping into. 0 for nothing to hit. */ r: number; size: number; seed: number; spin: number }
export interface Eddy extends Spot { r: number }
export interface Arm {
  seed: number; sections: Section[]; main: Track; alt: Track; fork: { a: number; b: number; /** Which way the second branch goes off, across the main one. */ dx: number; dy: number; /** The second branch is the quick one. */ quick: boolean };
  glints: Spot[]; things: Thing[]; eddies: Eddy[]; line: { a: number; w: number; f: number }[];
}

export interface Hue { deep: Rgb; glow: Rgb }
export const HUES: readonly Hue[] = [
  { deep: [0.004, 0.030, 0.055], glow: [0.05, 0.50, 0.80] }, { deep: [0.020, 0.008, 0.065], glow: [0.42, 0.17, 1.0] }, { deep: [0.045, 0.016, 0.005], glow: [1.0, 0.46, 0.10] },
  { deep: [0.050, 0.006, 0.020], glow: [1.0, 0.16, 0.34] }, { deep: [0.004, 0.034, 0.022], glow: [0.10, 0.80, 0.38] }, { deep: [0.012, 0.020, 0.048], glow: [0.42, 0.66, 1.0] },
];
const ORDERS: readonly (readonly Reach[])[] = [
  ['glide', 'rapids', 'fork', 'glide', 'hall', 'coil', 'narrows', 'glide'], ['glide', 'coil', 'fork', 'rapids', 'hall', 'glide', 'narrows', 'glide'],
  ['glide', 'narrows', 'hall', 'rapids', 'fork', 'glide', 'coil', 'glide'], ['glide', 'fork', 'glide', 'rapids', 'hall', 'narrows', 'coil', 'glide'],
];
const SIZE: Record<Reach, number> = { throat: 3500, glide: 7000, rapids: 10_500, coil: 10_500, fork: 14_500, hall: 11_500, narrows: 6500, meet: 3400 };
const WIDE: Record<Reach, number> = { throat: 560, glide: 560, rapids: 460, coil: 500, fork: 460, hall: 2300, narrows: 310, meet: 560 };
const PACE: Record<Reach, number> = { throat: 1500, glide: 1800, rapids: 2100, coil: 2200, fork: 1900, hall: 1500, narrows: 2700, meet: 1700 };
export const wideOf = (k: Reach) => WIDE[k];

const blur = (a: Float32Array, n: number) => { const o = a.slice(), N = a.length; for (let i = 0; i < N; i++) { let t = 0, w = 0; for (let j = -n; j <= n; j++) { const q = 1 - Math.abs(j) / (n + 1); t += o[clamp(i + j, 0, N - 1)]! * q; w += q; } a[i] = t / w; } };
const track = (): Track => ({ a: 0, b: LONG, c: new Float64Array(KNOTS * 3), u: new Float64Array(KNOTS * 3), r: new Float32Array(KNOTS), rough: new Float32Array(KNOTS), hall: new Float32Array(KNOTS), pace: new Float32Array(KNOTS), deep: new Float32Array(KNOTS * 3), glow: new Float32Array(KNOTS * 3) });

/** The arm of the river that belongs to a star. */
export function arm(seed: number): Arm {
  const g = new Rng(hash32(seed, 0x57ab1e)), order = ORDERS[g.int(0, ORDERS.length - 1)]!, sections: Section[] = []; let s = 0;
  const add = (kind: Reach, l = SIZE[kind]) => { sections.push({ kind, a: s, b: s + l }); s += l; };
  add('throat'); for (const k of order) add(k); add('meet', LONG - s);
  const main = track(), alt = track(), at = (d: number) => sections.find((q) => d < q.b) ?? sections[sections.length - 1]!, F = sections.find((q) => q.kind === 'fork')!, H = sections.find((q) => q.kind === 'hall')!;
  // ---- Which way it bends. It wanders, but it always gets on, so that it can never run into itself.
  const waves = [0, 1].map(() => [[26e3, 0.46], [15.5e3, 0.32], [9.2e3, 0.12]].map(([l, a]) => ({ l: l! * g.range(0.88, 1.12), a: a! * g.range(0.75, 1.1), p: g.range(0, TAU) }))), coil = g.chance(0.5) ? 1 : -1, C = sections.find((q) => q.kind === 'coil')!, sink = new Float64Array(KNOTS * 3);
  let px = 0, py = 0, pz = 0;
  for (let i = 0; i < KNOTS; i++) {
    const d = i * STEP, calm = smoothstep(1500, 6500, d) * smoothstep(LONG - 1200, LONG - 6000, d) * (1 - 0.65 * smoothstep(H.a, H.a + 3000, d) * smoothstep(H.b, H.b - 3000, d)), q = [0, 0], turn = smoothstep(C.a, C.a + 2200, d) * smoothstep(C.b, C.b - 2200, d);
    for (const k of [0, 1]) { for (const w of waves[k]!) q[k]! += Math.sin((d / w.l) * TAU + w.p) * w.a; q[k]! *= calm; q[k]! += (k ? Math.sin : Math.cos)(((d - C.a) / 5600) * TAU * coil) * 0.34 * turn; }
    const l = Math.hypot(q[0]!, q[1]!, 1), x = q[0]! / l, y = q[1]! / l, z = -1 / l; sink.set([x, y, z], i * 3); main.c.set([px, py, pz], i * 3); px += x * STEP; py += y * STEP; pz += z * STEP;
    const S = at(d); main.r[i] = WIDE[S.kind]; main.pace[i] = PACE[S.kind]; main.rough[i] = S.kind === 'rapids' ? 1 : S.kind === 'narrows' ? 0.35 : S.kind === 'coil' ? 0.15 : 0; main.hall[i] = d > H.a + 1600 && d < H.b - 1600 ? 1 : 0;
  }
  // ---- Two ways round.
  const off = g.range(0, TAU), quick = g.chance(0.5), fork = { a: F.a, b: F.b, dx: Math.cos(off), dy: Math.sin(off), quick }; alt.a = F.a; alt.b = F.b;
  blur(main.r, 14); blur(main.pace, 20); blur(main.rough, 10); blur(main.hall, 26);
  for (const k of ['r', 'pace', 'rough', 'hall'] as const) alt[k].set(main[k]);
  const up = axes(main), apart = (d: number) => smoothstep(F.a + 900, F.a + 5400, d) * smoothstep(F.b - 900, F.b - 5400, d);
  const base = main.c.slice();
  for (let i = 0; i < KNOTS; i++) {
    const d = i * STEP, k = apart(d), j = i * 3, tx = sink[j]!, ty = sink[j + 1]!, tz = sink[j + 2]!, ux = up[j]!, uy = up[j + 1]!, uz = up[j + 2]!, rx = ty * uz - tz * uy, ry = tz * ux - tx * uz, rz = tx * uy - ty * ux;
    for (const [T, way] of [[main, -1], [alt, 1]] as const) {
      const o = 880 * k * way, ex = fork.dx * o, ey = fork.dy * o, q = (T === alt) === quick; T.c[j] = base[j]! + rx * ex + ux * ey; T.c[j + 1] = base[j + 1]! + ry * ex + uy * ey; T.c[j + 2] = base[j + 2]! + rz * ex + uz * ey;
      if (k > 0) { T.r[i] = lerp(T.r[i]!, q ? 350 : 520, k); T.pace[i] = lerp(T.pace[i]!, q ? 2650 : 1750, k); T.rough[i] = lerp(T.rough[i]!, q ? 0.75 : 0, k); }
    }
    // Both ends open out like a horn.
    main.r[i] = Math.max(main.r[i]!, 560 + (GATE - 560) * (1 - smoothstep(0, 3000, d)) ** 2, 560 + (MEET - 560) * smoothstep(LONG - 2800, LONG, d) ** 2); alt.r[i] = Math.max(alt.r[i]!, 1);
  }
  main.u.set(axes(main)); alt.u.set(axes(alt, main.u));
  // ---- What colour it is: three waters, one after another.
  const hue = g.int(0, HUES.length - 1), hues = [hue, (hue + g.int(1, 2)) % HUES.length, (hue + g.int(3, 5)) % HUES.length].map((h) => HUES[h]!), mid = (H.a + H.b) / 2;
  for (let i = 0; i < KNOTS; i++) { const d = i * STEP, k = d < mid ? smoothstep(mid * 0.35, mid * 0.9, d) : 1 + smoothstep(lerp(mid, LONG, 0.3), lerp(mid, LONG, 0.8), d), h = Math.min(1, Math.floor(k)), f = k - h; for (const T of [main, alt]) for (let q = 0; q < 3; q++) { const own = T === alt ? 0.16 : 0; T.deep[i * 3 + q] = lerp(hues[h]!.deep[q]!, hues[h + 1]!.deep[q]!, f); T.glow[i * 3 + q] = lerp(lerp(hues[h]!.glow[q]!, hues[h + 1]!.glow[q]!, f), hues[(h + 2) % 3]!.glow[q]!, own * apart(d) * 2); } }
  const A: Arm = { seed, sections, main, alt, fork, glints: [], things: [], eddies: [], line: [0, 1, 2, 3].map((k) => ({ a: g.range(0, TAU), w: TAU / g.range(10_500, 16_500), f: k % 2 ? 0.34 : 0.22 })) };
  fill(A, new Rng(hash32(seed, 0xf111)));
  return A;
}
/** Up at every knot, carried along without twisting. With `like`, as near to those as it can be. */
function axes(t: Track, like?: Float64Array): Float64Array {
  const o = new Float64Array(KNOTS * 3), c = t.c; let ux = 0, uy = 1, uz = 0;
  for (let i = 0; i < KNOTS; i++) {
    const j = i * 3, a = Math.max(0, i - 1) * 3, b = Math.min(KNOTS - 1, i + 1) * 3; let tx = c[b]! - c[a]!, ty = c[b + 1]! - c[a + 1]!, tz = c[b + 2]! - c[a + 2]!; const l = Math.hypot(tx, ty, tz) || 1; tx /= l; ty /= l; tz /= l;
    if (like) { ux = like[j]!; uy = like[j + 1]!; uz = like[j + 2]!; }
    const k = ux * tx + uy * ty + uz * tz; ux -= tx * k; uy -= ty * k; uz -= tz * k; const m = Math.hypot(ux, uy, uz) || 1; ux /= m; uy /= m; uz /= m; o[j] = ux; o[j + 1] = uy; o[j + 2] = uz;
  }
  return o;
}

/** A place on a track, smoothed, as the card has it too: see `PATH` in undertow-tube.ts. Written into `o`. */
export interface Frame { x: number; y: number; z: number; tx: number; ty: number; tz: number; ux: number; uy: number; uz: number; rx: number; ry: number; rz: number; r: number }
export const frame = (): Frame => ({ x: 0, y: 0, z: 0, tx: 0, ty: 0, tz: -1, ux: 0, uy: 1, uz: 0, rx: 1, ry: 0, rz: 0, r: 500 });
export function at(t: Track, s: number, o: Frame): Frame {
  const k = clamp(s / STEP, 0, KNOTS - 1.001), i = Math.floor(k), f = k - i, a = Math.max(0, i - 1) * 3, b = i * 3, c = (i + 1) * 3, d = Math.min(KNOTS - 1, i + 2) * 3, C = t.c, U = t.u, f2 = f * f, f3 = f2 * f;
  const w0 = -0.5 * f3 + f2 - 0.5 * f, w1 = 1.5 * f3 - 2.5 * f2 + 1, w2 = -1.5 * f3 + 2 * f2 + 0.5 * f, w3 = 0.5 * f3 - 0.5 * f2, v0 = -1.5 * f2 + 2 * f - 0.5, v1 = 4.5 * f2 - 5 * f, v2 = -4.5 * f2 + 4 * f + 0.5, v3 = 1.5 * f2 - f;
  o.x = C[a]! * w0 + C[b]! * w1 + C[c]! * w2 + C[d]! * w3; o.y = C[a + 1]! * w0 + C[b + 1]! * w1 + C[c + 1]! * w2 + C[d + 1]! * w3; o.z = C[a + 2]! * w0 + C[b + 2]! * w1 + C[c + 2]! * w2 + C[d + 2]! * w3;
  let tx = C[a]! * v0 + C[b]! * v1 + C[c]! * v2 + C[d]! * v3, ty = C[a + 1]! * v0 + C[b + 1]! * v1 + C[c + 1]! * v2 + C[d + 1]! * v3, tz = C[a + 2]! * v0 + C[b + 2]! * v1 + C[c + 2]! * v2 + C[d + 2]! * v3; const l = Math.hypot(tx, ty, tz) || 1; tx /= l; ty /= l; tz /= l;
  let ux = lerp(U[b]!, U[c]!, f), uy = lerp(U[b + 1]!, U[c + 1]!, f), uz = lerp(U[b + 2]!, U[c + 2]!, f); const q = ux * tx + uy * ty + uz * tz; ux -= tx * q; uy -= ty * q; uz -= tz * q; const m = Math.hypot(ux, uy, uz) || 1; ux /= m; uy /= m; uz /= m;
  // Off either end it goes straight on.
  const over = s < 0 ? s : s > LONG ? s - LONG : 0; o.x += tx * over; o.y += ty * over; o.z += tz * over;
  o.tx = tx; o.ty = ty; o.tz = tz; o.ux = ux; o.uy = uy; o.uz = uz; o.rx = ty * uz - tz * uy; o.ry = tz * ux - tx * uz; o.rz = tx * uy - ty * ux; o.r = lerp(t.r[i]!, t.r[i + 1]!, f);
  return o;
}
export const take = (a: Float32Array, s: number) => { const k = clamp(s / STEP, 0, KNOTS - 1.001), i = Math.floor(k); return lerp(a[i]!, a[i + 1]!, k - i); };
/** How wide it is for the quick water, which begins to draw in well before the walls do, or nobody could follow it from a hall into the narrows. */
const room = (r: Float32Array, s: number) => { let t = 0; for (let i = -4; i <= 4; i++) { let l = 620; for (let j = -1; j <= 1; j++) l = Math.min(l, take(r, s + i * 420 + j * 1400)); t += l; } return Math.min(t / 9, take(r, s)); };
/** Where the sluice wheel is: part way along the slow branch. */
const wheelAt = (A: Arm) => (A.fork.a + A.fork.b) / 2 - 900;
/** Where the quick water runs, across the tube. */
export function stream(A: Arm, alt: boolean, s: number, o: { x: number; y: number }) {
  // It keeps to the middle where the river parts, or it would carry people over into the other branch; and all the way round the slow side, so that it goes through the wheel.
  const F = A.fork, T = alt ? A.alt : A.main, calm = smoothstep(0, 3000, s < F.a ? F.a - s : s > F.b ? s - F.b : alt === F.quick ? Math.min(s - F.a, F.b - s) - 4000 : 0), r = room(T.r, s) * calm, [p, q, m, n] = A.line as [Arm['line'][0], Arm['line'][0], Arm['line'][0], Arm['line'][0]], e = smoothstep(600, 5000, s) * smoothstep(LONG - 600, LONG - 5000, s), z = alt ? 1.9 * smoothstep(A.fork.a, A.fork.a + 4000, s) * smoothstep(A.fork.b, A.fork.b - 4000, s) : 0;
  o.x = r * e * (p.f * 1.5 * Math.sin(s * p.w + p.a + z) + q.f * Math.sin(s * q.w * 1.5 + q.a)); o.y = r * e * (m.f * 1.5 * Math.cos(s * m.w + m.a - z) + n.f * Math.sin(s * n.w * 1.4 + n.a)); const l = Math.hypot(o.x, o.y), most = r * 0.62; if (l > most) { o.x *= most / l; o.y *= most / l; }
  return o;
}

function fill(A: Arm, g: Rng) {
  let id = 0; const q = { x: 0, y: 0 }, sec = (k: Reach) => A.sections.filter((x) => x.kind === k), F = A.fork, H = sec('hall')[0]!, rich = !F.quick;
  const put = (kind: ThingKind, s: number, alt: boolean, x: number, y: number, k: number, r: number, size: number, spin = 1) => { A.things.push({ id: id++, kind, s, alt, x, y, k, r, size, seed: g.seed(), spin: g.range(-1, 1) * spin }); };
  /** Rubbish, thick or thin, some of it lying in the quick water on purpose. */
  const junk = (a: number, b: number, n: number, alt: boolean) => { for (let i = 0; i < n; i++) { const s = lerp(a, b, (i + g.range(0.1, 0.9)) / n), R = take((alt ? A.alt : A.main).r, s), big = g.range(26, 74), kind = g.weighted([['rock', 5], ['beam', 2], ['crate', 2]] as const); stream(A, alt, s, q); const t = g.range(0, TAU), l = R * 0.86 * Math.sqrt(g.next()), on = g.chance(0.3); put(kind, s, alt, on ? q.x + g.range(-40, 40) : Math.cos(t) * l, on ? q.y + g.range(-40, 40) : Math.sin(t) * l, g.range(0.38, 0.56), big, big, 1.5); } };
  for (const S of sec('rapids')) junk(S.a + 800, S.b - 600, 17, false);
  for (const S of sec('coil')) junk(S.a + 1500, S.b - 900, 7, false);
  for (const S of sec('glide')) junk(S.a + 1500, S.b - 800, 3, false);
  junk(F.a + 5600, F.b - 5000, 9, F.quick);
  // ---- Places it has swallowed. Off the middle, so that one flies past and not into them.
  const places: ThingKind[] = ['lighthouse', 'street', 'clock', 'orchard', 'carriage']; for (let i = places.length - 1; i > 0; i--) { const j = g.int(0, i); [places[i], places[j]] = [places[j]!, places[i]!]; }
  const big: Partial<Record<ThingKind, number>> = { lighthouse: 150, street: 210, clock: 150, orchard: 170, carriage: 130, hulk: 420, sea: 620 };
  const glides = sec('glide'), place = (s: number, alt: boolean, kind: ThingKind) => { const R = take((alt ? A.alt : A.main).r, s), size = big[kind]!, t = g.range(0, TAU); stream(A, alt, s, q); let x = Math.cos(t) * R * 0.55, y = Math.sin(t) * R * 0.55; if (Math.hypot(x - q.x, y - q.y) < size + 90) { x = -x; y = -y; } put(kind, s, alt, x, y, 0.62, size * 0.8, size, 0.25); };
  place(glides[0]!.a + 3800, false, places[0]!); place((glides[1] ?? glides[0]!).a + 4200, false, places[1]!); place((F.a + F.b) / 2 + 1500, !F.quick, places[2]!);
  const whale = g.chance(0.5), a0 = g.range(0, TAU); put(whale ? 'sea' : 'hulk', (H.a + H.b) / 2, false, Math.cos(a0) * 1150, Math.sin(a0) * 1150, 0.5, (whale ? 620 : 300), whale ? 620 : 420, 0.12);
  put(places[3]!, H.a + 3300, false, Math.cos(a0 + 2.4) * 900, Math.sin(a0 + 2.4) * 900, 0.55, big[places[3]!]! * 0.8, big[places[3]!]!, 0.2); put(places[4]!, H.b - 3000, false, Math.cos(a0 + 4.1) * 800, Math.sin(a0 + 4.1) * 800, 0.55, big[places[4]!]! * 0.8, big[places[4]!]!, 0.2);
  for (let i = 0; i < 5; i++) { const t = g.range(0, TAU), l = g.range(600, 1700); put(g.pick(['rock', 'crate', 'beam'] as const), lerp(H.a + 2500, H.b - 2500, (i + 0.5) / 5), false, Math.cos(t) * l, Math.sin(t) * l, 0.5, 90, g.range(60, 130), 0.6); }
  // ---- The old sluice, in the slow branch, with the quick water going through the middle of it.
  put('wheel', wheelAt(A), rich, 0, 0, 0.5, 0, 185, 0);
  // ---- Others on their way.
  for (const s of [lerp(glides[0]!.a, glides[0]!.b, 0.85), H.a + 5000, LONG - 9000]) { const R = Math.min(take(A.main.r, s), 900), t = g.range(0, TAU), n = g.int(1, 3); for (let i = 0; i < n; i++) put('traveller', s + i * 260, false, Math.cos(t + i * 0.25) * R * (0.5 + 0.08 * i), Math.sin(t + i * 0.25) * R * (0.5 + 0.08 * i), -0.35, 34, 34, 0); }
  // ---- Holes in the water, and what shines.
  for (const S of A.sections) if (S.kind === 'rapids' || S.kind === 'glide') { const s = lerp(S.a, S.b, g.range(0.3, 0.7)), R = take(A.main.r, s), t = g.range(0, TAU); A.eddies.push({ s, alt: false, x: Math.cos(t) * R * 0.7, y: Math.sin(t) * R * 0.7, r: 330 }); }
  const string = (s0: number, alt: boolean, n: number, stray: number) => { const t = g.range(0, TAU); for (let i = 0; i < n; i++) { const s = s0 + i * 190; stream(A, alt, s, q); const k = stray * Math.sin((i / (n - 1)) * Math.PI); A.glints.push({ s, alt, x: q.x + Math.cos(t) * k, y: q.y + Math.sin(t) * k }); } };
  for (const S of A.sections) { const l = S.b - S.a; if (S.kind === 'fork') { for (const alt of [false, true]) { string(lerp(S.a, S.b, 0.37), alt, alt === F.quick ? 8 : 10, alt === F.quick ? 110 : 60); string(lerp(S.a, S.b, 0.56), alt, 6, 130); } } else if (S.kind === 'glide') string(S.a + l * 0.2, false, 8, 40); else if (S.kind === 'rapids' || S.kind === 'coil') { string(S.a + l * 0.15, false, 7, 90); string(S.a + l * 0.6, false, 7, 60); } else if (S.kind === 'hall') string(S.a + l * 0.3, false, 12, 380); else if (S.kind === 'narrows') string(S.a + l * 0.35, false, 9, 30); }
  A.glints.sort((a, b) => a.s - b.s); A.things.sort((a, b) => a.s - b.s);
}

// ---- Where it goes
export const starId = (s: StarRef) => `${s.sx},${s.sy},${s.sz},${s.n}`;
/** Everywhere within reach that has a mouth, nearest first. Not free: ask once. */
export function mouths(star: StarRef, home: StarRef, reach = 45): { star: StarRef; ly: number }[] {
  return starsNear(star.pos, reach).filter((s) => s.seed !== star.seed && s.kind !== 'blackhole' && commonAt(s, home).includes('undertow')).map((s) => ({ star: s, ly: distLy(s.pos, star.pos) })).sort((a, b) => a.ly - b.ly || a.star.seed - b.star.seed);
}
/** The doors in the hollow from here: two near ones, two further, one as far as the river goes. `last`, where they came from, is always one of them. The first is the old way, open before any of the others. */
export function exits(all: { star: StarRef; ly: number }[], last?: string): { star: StarRef; ly: number }[] {
  const n = all.length; if (!n) return []; const picks = [...new Set([0, 1, Math.floor(n * 0.28), Math.floor(n * 0.6), n - 1])].map((i) => all[Math.min(i, n - 1)]!), out = [...new Set(picks)], back = last ? all.find((q) => starId(q.star) === last) : undefined;
  return back ? [back, ...out.filter((q) => q !== back)].slice(0, 5) : out;
}

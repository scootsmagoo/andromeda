import { clamp, hex, lerp, type Rgb } from '../../../core/math';
import type { Rng } from '../../../core/rng';
import type { HullStyle } from '../../civ';
import { box, inset, sign, split, tower, type Rect, type Taste } from '../../cityforms';
import { Pen, RIDGE, Skin, type Block, type SkinId } from '../../cityvol';
import type { WardId } from '../kit';
import type { Flavour } from './shape';

/**
 * What the skyline of a city world is made of. `giant` is the thousand-metre sort, for every people that has a world of its own; `fabric` is
 * what stands on ordinary blocks of Venar Prime, by ward or by what the district is given to, so that each can be told from the air by its
 * shapes as well as by its lights. Both keep inside the lot, and use no more prisms than what stood there before.
 */
const S = Skin, GOLD: Rgb = [0.52, 0.35, 0.12], BRONZE: Rgb = [0.3, 0.17, 0.08], VERD: Rgb = [0.13, 0.26, 0.21], BONE: Rgb = hex('#cfc4ab'), COAL: Rgb = [0.07, 0.07, 0.078];
const GLASS: readonly Rgb[] = ['#6f8fa8', '#8fb0bd', '#52708a', '#a9bcc0', '#5f7f7c'].map(hex);
const WALL: Record<HullStyle, readonly [SkinId, SkinId]> = { brass: [S.Punched, S.Ribbon], clean: [S.Curtain, S.Ribbon], patched: [S.Industrial, S.Ribbon], crystal: [S.Crystal, S.Curtain], organic: [S.Terrace, S.Ribbon], iron: [S.Curtain, S.Punched] };
const CAP: Record<HullStyle, readonly Rgb[]> = { brass: [VERD, GOLD, BRONZE], clean: [[0.5, 0.52, 0.54], [0.3, 0.36, 0.4], GOLD], patched: [[0.3, 0.13, 0.06], VERD, [0.2, 0.2, 0.2]], crystal: [[0.3, 0.24, 0.5], [0.2, 0.36, 0.44], GOLD], organic: [VERD, [0.3, 0.2, 0.1], GOLD], iron: [BRONZE, GOLD, COAL, VERD] };
const both = (f: (q: 1 | -1) => void) => { f(1); f(-1); }, corners = (f: (a: 1 | -1, c: 1 | -1) => void) => both((a) => both((c) => f(a, c)));
type Giant = (p: Pen, hx: number, hz: number, b: number, H: number, w: SkinId, w2: SkinId, cap: Rgb, T: Taste) => void;
/** Puts down something in a colour of its own and goes back to the town's. */
const dyed = (p: Pen, c: Rgb | undefined, f: () => void) => { const was = p.hue; p.hue = c; f(); p.hue = was; };
/** A cornice with light under it: what tells one tier from the next by night. */
const ledge = (p: Pen, x: number, z: number, hx: number, hz: number, t: number, cap: Rgb, lamp: Rgb, n = 4) => { dyed(p, cap, () => p.add(x, z, hx * 1.03 + 0.5, hz * 1.03 + 0.5, t - 4, t, n, 1, S.Metal)); dyed(p, lamp, () => p.add(x, z, hx * 1.03 + 0.7, hz * 1.03 + 0.7, t - 5.4, t - 4, n, 1, S.Lamp)); };
const lampOf = (T: Taste): Rgb => { const c = T.look.neon[0]!; return [0.5 + c[0] * 1.1, 0.4 + c[1] * 1.1, 0.34 + c[2] * 1.1]; };

const GIANTS: readonly (readonly [Giant, number])[] = [
  // An organ: square pipes, highest in the middle, each with a metal cap.
  [(p, hx, hz, b, H, w, w2, cap) => {
    const a = hx / 5.1, c = hz / 5.1, g = p.r, f = g.range(0.13, 0.19);
    for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) { const d = Math.abs(i) + Math.abs(j); if (d > 2) continue; const t = H * Math.max(0.2, 1 - d * f * 1.7 - (d ? g.range(0, 0.07) : 0)); p.box(i * a * 2, j * c * 2, a * 0.97, c * 0.97, b, t, d === 1 ? w2 : w); dyed(p, cap, () => p.box(i * a * 2, j * c * 2, a * 0.97, c * 0.97, t, t + a * 1.5, S.Metal, 0.3)); }
    p.mast(0, 0, 2, H + a, H * 1.09);
  }, 3],
  // Setbacks all the way up, a terrace on each and a line of light under it.
  [(p, hx, hz, b, H, w, _w2, cap, T) => {
    const n = p.r.int(5, 8), L = lampOf(T); let y = b, k = 0.94;
    for (let i = 0; i < n; i++) { const t = lerp(b, H * 0.92, Math.pow((i + 1) / n, 0.8)); p.box(0, 0, hx * k, hz * k, y, t, w); if (i % 2 === 0) ledge(p, 0, 0, hx * k, hz * k, t, cap, L); else p.box(0, 0, hx * k - 1.5, hz * k - 1.5, t, t + 1.2, S.Green); y = t; k *= i ? 0.8 : 0.74; }
    dyed(p, cap, () => p.box(0, 0, hx * k, hz * k, y, H, S.Metal, 0.1)); p.mast(0, 0, 1.6, H - 6, H * 1.07);
  }, 3],
  // A gate for weather: two slabs and what is laid across them.
  [(p, hx, hz, b, H, w, w2, cap, T) => {
    const g = p.r, long = hx >= hz, a = long ? hx : hz, c = long ? hz : hx, put = (u: number, hu: number, hv: number, lo: number, hi: number, s: SkinId) => p.box(long ? u : 0, long ? 0 : u, long ? hu : hv, long ? hv : hu, lo, hi, s), at = a * 0.64, top = H * 0.9, deep = H * g.range(0.07, 0.12);
    both((q) => { put(q * at, a * 0.25, c * 0.62, b, top, w); put(q * (at + a * 0.27), a * 0.03, c * 0.7, b, top + deep * 1.3, S.Solid); });
    put(0, a * 0.9, c * 0.62, top, top + deep, w2); dyed(p, cap, () => { put(0, a * 0.91, c * 0.64, top + deep, top + deep + 5, S.Metal); put(0, a * 0.91, c * 0.64, top - 4, top, S.Metal); });
    dyed(p, lampOf(T), () => put(0, a * 0.915, c * 0.645, top + deep + 1.5, top + deep + 3, S.Lamp));
    for (const f of [0.3, 0.55]) if (g.chance(0.75)) put(0, a * 0.42, c * 0.22, H * f, H * f + 13, S.Ribbon); both((q) => p.mast(long ? q * at : 0, long ? 0 : q * at, 1.8, top + deep, H * 1.08));
  }, 2.4],
  // Fins about a shaft, like a thing that means to leave.
  [(p, hx, hz, b, H, w, _w2, cap, T) => {
    const m = Math.min(hx, hz), g = p.r, L = lampOf(T); p.add(0, 0, m * 0.5, m * 0.5, b, H * 0.7, 8, 0.86, w); ledge(p, 0, 0, m * 0.43, m * 0.43, H * 0.7, cap, L, 8); p.add(0, 0, m * 0.34, m * 0.34, H * 0.7, H * 0.93, 8, 0.7, w);
    dyed(p, cap, () => p.add(0, 0, m * 0.25, m * 0.25, H * 0.93, H * 1.02, 8, 0.05, S.Metal));
    for (const [f, t] of [[0.86, g.range(0.3, 0.4)], [0.68, g.range(0.5, 0.62)], [0.52, 0.8]] as const) { p.box(m * f, 0, m * 0.1, m * 0.05, b, H * t, S.Solid); p.box(-m * f, 0, m * 0.1, m * 0.05, b, H * t, S.Solid); p.box(0, m * f, m * 0.05, m * 0.1, b, H * t, S.Solid); p.box(0, -m * f, m * 0.05, m * 0.1, b, H * t, S.Solid); }
  }, 2.2],
  // Four shafts that hold whole streets between them.
  [(p, hx, hz, b, H, w, w2, cap, T) => {
    const g = p.r, a = hx * 0.3, c = hz * 0.3, hs = [1, g.range(0.82, 0.93), g.range(0.7, 0.82), g.range(0.58, 0.7)]; let i = 0;
    corners((x, z) => { const t = H * hs[i++]!; p.box(x * hx * 0.62, z * hz * 0.62, a, c, b, t, w); dyed(p, cap, () => p.box(x * hx * 0.62, z * hz * 0.62, a * 1.02, c * 1.02, t, t + 6, S.Metal)); p.box(x * hx * 0.62, z * hz * 0.62, a * 0.6, c * 0.6, t + 6, t + 20, S.Curtain); });
    for (const f of [0.22, 0.4, 0.56]) { const y = H * f; p.box(0, 0, hx * 0.93, hz * 0.93, y, y + 12, w2); p.box(0, 0, hx * 0.9, hz * 0.9, y + 12, y + 13, S.Green); dyed(p, lampOf(T), () => p.box(0, 0, hx * 0.935, hz * 0.935, y - 1.4, y, S.Lamp)); }
    p.mast(hx * 0.62, hz * 0.62, 2, H + 18, H * 1.1);
  }, 2.2],
  // Round, waisted, with a room at the top that turns.
  [(p, hx, hz, b, H, w, w2, cap, T) => {
    const m = Math.min(hx, hz), n = p.r.pick([20, 20, 8]); p.drum(0, 0, m * 0.82, b, H * 0.24, w2, 0.72, n); p.drum(0, 0, m * 0.59, H * 0.24, H * 0.56, w, 0.8, n); ledge(p, 0, 0, m * 0.47, m * 0.47, H * 0.56, cap, lampOf(T), n); p.drum(0, 0, m * 0.47, H * 0.56, H * 0.84, w, 1, n);
    dyed(p, cap, () => p.drum(0, 0, m * 0.47, H * 0.84, H * 0.86, S.Metal, 1.6, n)); p.drum(0, 0, m * 0.76, H * 0.86, H * 0.89, S.Curtain, 1.02, n); dyed(p, lampOf(T), () => p.drum(0, 0, m * 0.79, H * 0.89, H * 0.89 + 2, S.Lamp, 1, n)); dyed(p, cap, () => p.drum(0, 0, m * 0.72, H * 0.89 + 2, H * 0.95, S.Metal, 0.3, n)); p.mast(0, 0, 3, H * 0.94, H * 1.1);
  }, 1.8],
  // One blade, edge on to the wind, with a spine.
  [(p, hx, hz, b, H, w, _w2, cap, T) => {
    const long = hx >= hz, a = long ? hx : hz, c = long ? hz : hx, put = (u: number, v: number, hu: number, hv: number, lo: number, hi: number, s: SkinId, t = 1) => p.box(long ? u : v, long ? v : u, long ? hu : hv, long ? hv : hu, lo, hi, s, t), s = sign(p.r), L = lampOf(T);
    put(0, 0, a * 0.86, c * 0.3, b, H * 0.5, w); put(s * a * 0.14, 0, a * 0.72, c * 0.29, H * 0.5, H * 0.74, w); put(s * a * 0.3, 0, a * 0.56, c * 0.28, H * 0.74, H * 0.92, w); dyed(p, cap, () => { put(s * a * 0.78, 0, a * 0.09, c * 0.36, b, H * 1.04, S.Metal); put(s * a * 0.3, 0, a * 0.56, c * 0.3, H * 0.92, H * 0.94, S.Metal); });
    dyed(p, L, () => { put(s * a * 0.88, 0, 1.2, c * 0.05, b + 40, H * 1.02, S.Lamp); put(-s * a * 0.72, 0, a * 0.13, c * 0.31, H * 0.5, H * 0.5 + 2, S.Lamp); });
    put(-s * a * 0.45, c * 0.5, a * 0.3, c * 0.2, b, H * 0.3, S.Ribbon); put(s * a * 0.3, -c * 0.5, a * 0.3, c * 0.2, b, H * 0.38, S.Ribbon);
  }, 2],
];
/** Splinters of glass, leaning on one another: what money builds. */
const shards: Giant = (p, hx, hz, b, H, _w, _w2, _cap, T) => {
  const g = p.r, m = Math.min(hx, hz), a0 = g.range(0, 6.28), n = g.int(4, 6);
  dyed(p, g.pick(GLASS), () => { p.add(0, 0, m * 0.44, m * 0.44, b, H * 0.8, 6, 0.8, S.Curtain); p.add(0, 0, m * 0.35, m * 0.35, H * 0.8, H, 6, 0.06, S.Crystal); });
  for (let i = 0; i < n; i++) { const a = a0 + (i / n) * 6.2832, d = m * g.range(0.5, 0.62), r = m * g.range(0.2, 0.3), t = H * g.range(0.3, 0.78), cut = g.range(0.68, 0.82); p.next(); dyed(p, g.pick(GLASS), () => { p.add(Math.cos(a) * d, Math.sin(a) * d, r, r, b, t * cut, 6, 0.82, S.Curtain); p.add(Math.cos(a) * d, Math.sin(a) * d, r * 0.81, r * 0.81, t * cut, t, 6, 0.08, S.Crystal); }); }
  dyed(p, lampOf(T), () => p.add(0, 0, m * 0.36, m * 0.36, H * 0.8 - 1, H * 0.8 + 1, 6, 1, S.Lamp));
};
/** The thousand-metre sort. True if it was built. */
export function giant(o: Block, rng: Rng, T: Taste, part: WardId | Flavour | null): boolean {
  if (T.style === 'crystal' || (!part && rng.chance(0.25))) return false;
  const p = new Pen(o, rng), { x, z, hx, hz } = box(o.lot), b = rng.range(26, 48), [w, w2] = WALL[T.style], f = part === 'exchange' || (part === 'finance' && rng.chance(0.45)) ? shards : rng.weighted(GIANTS);
  p.box(x, z, hx, hz, 0, 7, S.Shop); p.box(x, z, hx - 1, hz - 1, 7, b, S.Ribbon); p.box(x, z, hx - 5, hz - 5, b, b + 1, S.Green);
  const own = o.vols.length; f(p, hx - 7, hz - 7, b, T.H, rng.chance(0.28) ? w2 : w, w2, rng.pick(CAP[T.style]), T);
  // The lot is not quite square to the block.
  for (let i = own; i < o.vols.length; i++) { o.vols[i]!.x += x; o.vols[i]!.z += z; }
  return true;
}

// ---------------------------------------------------------------------------------------------
// Ordinary blocks of Venar Prime.

/** Great long houses, side by side, and streets in the air from one to the next. */
function estate(p: Pen, lot: Rect, T: Taste) {
  const g = p.r, { x, z, hx, hz } = box(lot), long = g.chance(0.5), a = long ? hz : hx, l = long ? hx : hz, n = a > 60 ? 4 : 3, d = (a / n) * 0.5, put = (u: number, v: number, hu: number, hv: number, lo: number, hi: number, s: SkinId, t = 1) => p.box(x + (long ? v : u), z + (long ? u : v), long ? hv : hu, long ? hu : hv, lo, hi, s, t), h0 = Math.max(18, T.H), skin = g.pick([S.Punched, S.Terrace, S.Punched, S.Ribbon]);
  for (let i = 0; i < n; i++) { const c = ((i + 0.5) / n - 0.5) * 2 * a, h = h0 * (0.86 + 0.09 * ((i * 2 + 1) % 4)); p.next(); put(c, 0, d, l, 0, 5, S.Shop); put(c, 0, d - 0.4, l - 0.5, 5, h, skin); for (const q of [-0.66, 0, 0.66]) put(c, q * l, d * 0.55, 4, h, h + g.range(3.5, 7), S.Solid); if (i % 2) put(c, l * 0.33, d * 0.4, l * 0.2, h, h + 3, S.Metal, 0.8); }
  if (h0 > 26) for (const q of [-0.45, 0.45]) { const y = h0 * g.range(0.35, 0.62); put(0, q * l, a - d * 2, 2, y, y + 3.4, S.Curtain); }
}
/** One heap of homes: floors set down as they were needed, each a little in from the last, and sheds on whatever is flat. */
function heap(p: Pen, lot: Rect, T: Taste) {
  const g = p.r, H = Math.max(30, T.H), { x, z, hx, hz } = box(lot), n = clamp(Math.round(H / 34), 2, 9); p.box(x, z, hx, hz, 0, 5.2, S.Shop); let b = 5.2, k = 1;
  for (let i = 0; i < n; i++) {
    const t = lerp(5.2, H, (i + 1) / n), ox = g.range(-1, 1) * hx * (1 - k) * 0.7, oz = g.range(-1, 1) * hz * (1 - k) * 0.7, ax = hx * k - 0.5, az = hz * k - 0.5, q = k * g.range(0.82, 0.95); p.next(); p.box(x + ox, z + oz, ax, az, b, t, g.pick([S.Terrace, S.Industrial, S.Punched, S.Industrial]));
    // What people have put up on the step that is left.
    for (let j = 0; j < 3; j++) { const s = sign(g), e = g.range(3, 6), f = g.range(3, 7), side = g.chance(0.5); p.next(); p.box(x + ox + (side ? s * (ax - e) : g.range(-0.7, 0.7) * ax), z + oz + (side ? g.range(-0.7, 0.7) * az : s * (az - e)), e, e, t, t + f, g.pick([S.Industrial, S.Wood, S.Metal, S.Punched])); }
    b = t; k = q;
  }
  dyed(p, lampOf(T), () => p.box(x, z, hx + 0.1, hz + 0.1, 5.2, 5.6, S.Lamp)); p.drum(x + hx * 0.2, z, 3, H, H + 9, S.Wood, 0.96); p.drum(x - hx * 0.2, z + 2, 1, H, H + g.range(10, 24), S.Metal, 0.7, 8);
}
/** Halls of light: low, with signs four times as high as what they are on. */
function bright(p: Pen, lot: Rect, T: Taste, tall: number) {
  const g = p.r, big = Math.max(16, T.H * 0.6);
  for (const r of split(lot, 46, 8, g)) {
    const { x, z, hx, hz } = box(r), h = big * g.range(0.55, 1.5), m = Math.min(hx, hz), k = g.next(), c = g.pick(T.look.neon), dye: Rgb = [0.3 + c[0] * 1.5, 0.3 + c[1] * 1.5, 0.3 + c[2] * 1.5]; p.next();
    if (h > 70) { tower(p, r, h, T); } else {
      p.box(x, z, hx, hz, 0, 7, S.Shop); if (k < 0.35) { p.drum(x, z, m * 0.94, 7, h, S.Ribbon, 1); dyed(p, dye, () => p.drum(x, z, m * 0.96, h, h + 1.2, S.Lamp)); p.drum(x, z, m * 0.96 - 1, h + 1, h + 1.4, S.Solid, 1); dyed(p, GOLD, () => p.dome(x, z, m * 0.8, h + 1.2, S.Metal, 0.7, 2)); }
      else { let y = 7, q = 0.95; for (let i = 0; i < 3; i++) { const t = lerp(7, h, (i + 1) / 3); p.box(x, z, hx * q, hz * q, y, t, i ? S.Curtain : S.Punched); dyed(p, i % 2 ? c : dye, () => p.box(x, z, hx * q + 0.4, hz * q + 0.4, t - 0.9, t, S.Lamp)); p.box(x, z, hx * q - 0.5, hz * q - 0.5, t - 0.5, t + 0.2, S.Solid); y = t; q *= 0.78; } }
    }
    // Signs on the corner, down the front, and standing on the roof.
    const s = sign(g), s2 = sign(g), up = Math.max(h * 0.9, 16) * g.range(0.9, 1.5) * tall; dyed(p, undefined, () => { if (k < 0.75) p.box(x + s * (hx - 1.2), z + s2 * (hz - 3.4), 0.7, 3, 8, 8 + up, S.Sign); if (k > 0.3) { const w = Math.min(hx * 0.7, 15), y = Math.min(h, 62) + 2; p.box(x, z + s2 * hz * 0.62, w, 0.5, y, y + w * 0.9, S.Board); p.box(x, z + s2 * (hz * 0.62 - 1.4), w * 0.8, 0.4, y - 2, y + w * 0.6, S.Metal); } });
  }
}
/** Everything the same height and the same distance apart, round a yard to stand in. */
function barracks(p: Pen, lot: Rect, T: Taste) {
  const { x, z, hx, hz } = box(lot), h = clamp(T.H * 0.35, 11, 26), n = 6, d = hx / n; for (let i = 0; i < n; i++) { const c = ((i + 0.5) / n - 0.5) * 2 * hx; if (i === 2 || i === 3) { both((q) => { p.box(x + c, z + q * hz * 0.82, d * 0.72, hz * 0.17, 0, h, S.Punched); p.ridge(x + c, z + q * hz * 0.82, d * 0.76, hz * 0.18, h, h + 5, S.Metal); }); continue; } p.box(x + c, z, d * 0.66, hz * 0.98, 0, h, S.Punched); p.add(x + c, z, d * 0.7, hz * 0.985, h, h + 5.5, RIDGE, 0.02, S.Metal); }
  corners((a, c) => { p.box(x + a * (hx - 2.6), z + c * (hz - 2.6), 2.6, 2.6, 0, h * 2.1, S.Solid, 0.86); p.box(x + a * (hx - 2.6), z + c * (hz - 2.6), 2.9, 2.9, h * 2.1, h * 2.1 + 4, S.Curtain); });
}
/** Glass halls in rows, with a tower where two of them cross. */
function halls(p: Pen, lot: Rect, T: Taste) {
  const g = p.r, { x, z, hx, hz } = box(lot), h = clamp(T.H * 0.5, 9, 26), n = 3, d = hz / n, cap = g.pick([VERD, BRONZE, GOLD]); p.box(x, z, hx, hz, 0, 6, S.Shop);
  for (let i = 0; i < n; i++) { const c = ((i + 0.5) / n - 0.5) * 2 * hz; p.box(x, z + c, hx - 1, d * 0.84, 6, h, S.Punched); p.add(x, z + c, hx - 1, d * 0.84, h, h + d * 0.62, RIDGE, 0.34, S.Curtain); dyed(p, cap, () => both((q) => p.box(x + q * (hx - 2), z + c, 1.6, d * 0.9, h, h + d * 0.72, S.Metal, 0.5))); }
  p.box(x, z, d * 0.8, hz - 1, 6, h + 2, S.Punched); p.add(x, z, d * 0.8, hz - 1, h + 2, h + 2 + d * 0.66, RIDGE, 0.34, S.Curtain); p.drum(x, z, d * 0.62, h, h * 1.9 + 8, S.Punched, 1, 8); dyed(p, lampOf(T), () => p.drum(x, z, d * 0.66, h * 1.9 + 8, h * 1.9 + 9, S.Lamp, 1, 8)); dyed(p, cap, () => p.mast(x, z, 0.5, p.dome(x, z, d * 0.62, h * 1.9 + 9, S.Metal, 1.2) - 1, h * 1.9 + 24));
}
/** A ministry of something: four fronts alike, pillars, gilding on the corners, and a court nobody is asked into. */
function state(p: Pen, lot: Rect, T: Taste) {
  const g = p.r, { x, z, hx, hz } = box(lot), H = clamp(T.H, 24, 190), d = Math.min(hx, hz) * 0.27, low = Math.min(18, H * 0.4), cap = g.chance(0.7) ? GOLD : VERD, mid = g.next();
  dyed(p, BONE, () => p.box(x, z, hx, hz, 0, 2, S.Solid)); both((q) => { p.box(x, z + q * (hz - d), hx - 3, d - 3, 2, H, S.Punched); p.box(x + q * (hx - d), z, d - 3, hz - d * 2 + 3, 2, H * 0.94, S.Punched); });
  dyed(p, BONE, () => { both((q) => { p.box(x, z + q * (hz - d), hx - 2, d - 2, H, H + 3, S.Solid); p.box(x + q * (hx - d), z, d - 2, hz - d * 2 + 2, H * 0.94, H * 0.94 + 2.4, S.Solid); for (let i = 0; i < 8; i++) p.box(x + ((i + 0.5) / 8 - 0.5) * 1.7 * hx, z + q * (hz - 2.2), 1.3, 1.3, 2, low, S.Solid); p.box(x, z + q * (hz - 2.4), hx * 0.9, 2, low, low + 2.6, S.Solid); }); });
  corners((a, c) => { const u = x + a * (hx - d), v = z + c * (hz - d); p.box(u, v, d * 0.62, d * 0.62, H + 3, H * 1.16 + 6, S.Punched); dyed(p, lampOf(T), () => p.box(u, v, d * 0.66, d * 0.66, H * 1.16 + 6, H * 1.16 + 6.8, S.Lamp)); dyed(p, cap, () => p.box(u, v, d * 0.6, d * 0.6, H * 1.16 + 6.8, H * 1.16 + 7 + d * 0.9, S.Metal, 0.08)); });
  const r = Math.min(hx, hz) * 0.36; p.box(x, z, hx - d * 2, hz - d * 2, 0, 2.3, S.Green); if (mid < 0.5) { p.drum(x, z, r, 2, H * 0.7, S.Punched, 1); dyed(p, cap, () => p.mast(x, z, 0.6, p.dome(x, z, r, H * 0.7, S.Metal, 0.9) - 1, H * 0.7 + r * 1.5)); } else p.drum(x, z, r * 0.8, 2.3, 2.6, S.Water);
}
/** Gardens one over another on trays, and somebody's flat under each. */
function trays(p: Pen, lot: Rect, T: Taste) {
  const g = p.r; for (const r of split(lot, 52, 14, g)) { const { x, z, hx, hz } = box(inset(r, 3)), h = Math.max(14, T.H * g.range(0.6, 1.4)), n = clamp(Math.round(h / 16), 2, 9), m = Math.min(hx, hz), round = g.chance(0.45); p.next(); p.drum(x, z, m * 0.3, 0, h, S.Curtain, 1, 8);
    for (let i = 0; i < n; i++) { const y = 5 + ((h - 5) * i) / n, k = 0.96 - 0.055 * i - 0.05 * (i & 1), a = (i % 4) * 1.5708, u = x + Math.cos(a) * m * 0.07, v = z + Math.sin(a) * m * 0.07; if (round) { p.drum(u, v, m * k, y, y + 4.6, S.Terrace, 1.03); p.drum(u, v, m * k, y + 4.6, y + 5.5, S.Green); } else { p.box(u, v, hx * k, hz * k, y, y + 4.6, S.Terrace); p.box(u, v, hx * k - 0.8, hz * k - 0.8, y + 4.6, y + 5.5, S.Green); } }
    dyed(p, VERD, () => p.drum(x, z, m * 0.34, h, h + m * 0.4, S.Metal, 0.1, 8)); }
}
/** Builds on an ordinary block in the manner of its part of Venar Prime. False leaves it to the people's usual ways, which every part does for some. */
export function fabric(o: Block, rng: Rng, T: Taste, part: WardId | Flavour): boolean {
  if (o.ward === 'suburb') return false;
  const k = rng.next(), go = (f: (p: Pen, lot: Rect, T: Taste) => void) => { f(new Pen(o, rng), o.lot, T); return true; };
  switch (part) {
    case 'stacks': return k < 0.86 && go(heap);
    case 'homes': return k < 0.62 && o.ward !== 'garden' && go(k < 0.16 ? heap : estate);
    case 'strip': return k < 0.8 && go((p, l, t) => bright(p, l, t, 1.25));
    case 'lights': return k < 0.66 && go((p, l, t) => bright(p, l, t, 1));
    case 'lowlights': return k < 0.5 && go((p, l, t) => bright(p, l, t, 0.8));
    case 'garrison': return k < 0.85 && go(barracks);
    case 'arcades': return k < 0.7 && go(halls);
    case 'market': return k < 0.32 && go(halls);
    case 'palace': return go(state);
    case 'grand': return k < 0.6 && go(state);
    case 'heights': return k < 0.6 && go(trays);
    case 'green': return k < 0.4 && go(trays);
    case 'pleasure': return k < 0.25 && go(trays);
    default: return false;
  }
}

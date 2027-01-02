import { mixRgb, type Rgb } from '../core/math';
import type { Rng } from '../core/rng';
import type { Purpose } from '../universe/character';
import { Skin, type Block, type Vol } from '../universe/citylayout';
import { purposeBy } from '../universe/civic/streets';
import type { CityLook } from '../universe/citylook';
import type { CitySigns, Trade } from './citysigns';
import type { Draw } from './citystreet';
import { Mat, WHOLE } from './streetkit';

/**
 * What hangs on the walls of an ordinary street and stands at their feet: signs of a trade held out over the pavement, light lying before a door,
 * steps up to people's homes, iron stairs down the backs, fans, pipes, and everything that crosses a lane. Most of it belongs to one sort of town
 * and one sort of house, and there is more of it by a corner than half way along.
 */
const DARK: Rgb = [0.025, 0.026, 0.028], STONE: Rgb = [0.3, 0.285, 0.26], WOOD: Rgb = [0.16, 0.09, 0.045], LEAF: Rgb = [0.05, 0.09, 0.025], CREAM: Rgb = [0.72, 0.67, 0.55];
const k3 = (c: Rgb, k: number): Rgb => [c[0] * k, c[1] * k, c[2] * k];

/** What people mostly sell where the town lives by something. */
const TRADES: Record<Purpose, readonly Trade[]> = {
  harbour: ['fish', 'key', 'boot', 'bowl', 'cog'], bazaar: ['flask', 'hat', 'loaf', 'star', 'lamp'], granary: ['leaf', 'loaf', 'bowl', 'cup'], spa: ['flask', 'cup', 'leaf', 'moon'], forge: ['cog', 'bowl', 'boot', 'blades'], breakers: ['cog', 'key', 'lamp', 'fish'],
  pleasure: ['star', 'hat', 'cup', 'moon', 'blades'], signal: ['lamp', 'eye', 'cog', 'cup'], pilgrim: ['boot', 'lamp', 'moon', 'loaf'], university: ['book', 'cup', 'eye', 'bowl'], court: ['hat', 'blades', 'book', 'key'], observatory: ['eye', 'book', 'lamp', 'moon'],
};
/** A shop such as this town would have. */
export function let_(r: Rng, S: CitySigns, look: CityLook) { const want = TRADES[purposeBy(look)]; let s = r.pick(S.shops); for (let i = 0; i < 3 && !want.includes(s.trade); i++) s = r.pick(S.shops); return s; }

/** How busy the ground floor is `s` of the way from the corner (0) to the middle of the block (1): trade gathers at corners. */
export const bustle = (s: number, wide: boolean) => (wide ? 1.12 : 1) * (1.2 - 0.75 * Math.min(1, s * 1.25));

/** A sign held out over the pavement, to be read by people walking along it: the thing itself, in lamps, paint or both. */
export function hangingSign(d: Draw, S: CitySigns, x: number, trade: Trade, neon: boolean) {
  const { g, r } = d, c = d.cloth(), y = 3.15 + r.next() * 0.5, w = 0.42, z = 0.75, icon = S.icons?.[trade]; if (!icon) return;
  d.metal(); g.rod(x, y + w + 0.05, 0, x, y + w + 0.05, z + w, 0.02, 0.02, 3); 
  if (neon) g.use(Mat.Neon, DARK, d.neon(), 4.5); else g.use(Mat.Lightbox, k3(c, 0.4), mixRgb(CREAM, d.warm, 0.4), 2.4);
  for (const e of [-1, 1]) g.sign(x + e * 0.02, y, z, w, w, icon, e * -Math.PI / 2);
}
/** A name standing on end up a wall, two storeys of it, both ways. Towns that stay up put them everywhere. */
export function tallSign(d: Draw, S: CitySigns, x: number, y: number, h: number) {
  const { g } = d, t = d.r.pick(S.shops).cell, w = h / 8, c = d.neon(); d.metal(DARK); for (const e of [0.12, 0.88]) g.rod(x, y + h * 2 * e, 0, x, y + h * 2 * e, 0.3, 0.03, 0.03, 3);
  g.use(Mat.Neon, DARK, c, 4);
  // The letters lie on their side and read upwards.
  for (const e of [-1, 1]) { const X = x + e * 0.05, z0 = 0.28, z1 = 0.28 + w * 2, k = (z: number, q: number, u: number, v: number) => g.v(X, y + q, z, e, 0, 0, u, v), [u0, v0, u1, v1] = t, a = k(z0, 0, u0, e > 0 ? v0 : v1), b = k(z1, 0, u0, e > 0 ? v1 : v0), q = k(z1, h * 2, u1, e > 0 ? v1 : v0), s = k(z0, h * 2, u1, e > 0 ? v0 : v1); if (e > 0) { g.tri(a, q, b); g.tri(a, s, q); } else { g.tri(a, b, q); g.tri(a, q, s); } }
  g.use(Mat.Lamp, c, c, 4); g.rod(x, y, 0.3 + w * 2, x, y + h * 2, 0.3 + w * 2, 0.02, 0.02, 3);
}

/** A door with a few steps up to it, a rail, a pot and a lamp: somebody lives here. */
export function stoop(d: Draw, w: number) {
  const { g, r, box, warm } = d, c = d.cloth(), n = r.int(2, 3), x = r.pick([-1, 1]) * w * 0.3, h = n * 0.17;
  for (let i = 0; i < n; i++) box(x, 0.18 + (n - 1 - i) * 0.15, 0.78, 0.2 + (n - 1 - i) * 0.15, -0.3, (i + 1) * 0.17, Skin.Solid, STONE);
  // Its own bit of house front, over whatever window the wall would have had there.
  box(x, 0.0, 1.5, 0.07, -0.2, 3.92, Skin.Solid, k3(r.pick(d.look.walls), 0.62)); box(x, 0.04, 1.6, 0.12, 3.92, 4.06, Skin.Solid, STONE);
  box(x, 0.08, 0.62, 0.06, h, h + 2.35, Skin.Solid, k3(c, 0.35)); box(x, 0.11, 0.46, 0.06, h, h + 2.05, Skin.Wood, mixRgb(WOOD, c, 0.65)); g.use(Mat.Lamp, warm, warm, 1.2); g.quad(x - 0.45, h + 2.32, 0.16, x + 0.45, h + 2.32, 0.16, x + 0.45, h + 2.08, 0.16, x - 0.45, h + 2.08, 0.16);
  d.metal(); for (const s of [-1, 1]) g.bend([[x + s * 0.76, h, 0.1], [x + s * 0.76, h + 0.85, 0.1], [x + s * 0.76, 0.9, 0.2 + n * 0.3], [x + s * 0.76, 0, 0.2 + n * 0.3]], 0.018, 0.018, 3);
  g.use(Mat.Lamp, warm, warm, 5); g.bulb(x + 0.85, h + 2.15, 0.14, 0.08); g.spill(x, 0, 2.1, 3.2, warm, 0.05);
  if (r.chance(0.5)) { box(x - 1.05, 0.28, 0.2, 0.2, 0, 0.38, Skin.Solid, k3(c, 0.5), 8, 1.2); d.flowers(x - 1.05, 0.62, 0.28, 0.25, 0.28); } else g.perch(x, h, 0.3 + 0.1 * n);
}
/** A low wall or railings before a house, for small beasts to sit on. */
function forecourt(d: Draw, w: number) {
  const { g, box, r } = d, c = r.chance(0.5) ? STONE : k3(d.look.walls[0]!, 0.7); box(0, 0.62, w * 0.86, 0.12, -0.2, 0.62, Skin.Solid, c); box(0, 0.62, w * 0.88, 0.16, 0.62, 0.7, Skin.Solid, k3(STONE, 1.1)); g.perch(r.range(-0.6, 0.6) * w, 0.7, 0.62);
  g.use(Mat.Flower, k3(LEAF, r.range(0.8, 1.3)), r.pick(d.look.cloth)); for (const e of [-0.55, 0, 0.55]) g.egg(e * w, 0.55, 0.3, w * 0.26, 0.42, 0.24, 6, 3);
}

/** Boxes that hum, pipes, a meter cupboard, whatever the wall behind needs. */
function plant(d: Draw, x: number, y: number) {
  const { g, box, r } = d; box(x, 0.24, 0.52, 0.22, y, y + 0.78, Skin.Metal, [0.32, 0.32, 0.31]); g.use(Mat.Fan, [0.3, 0.3, 0.29], DARK, r.range(1, 15)); g.sign(x - 0.12, y + 0.39, 0.47, 0.34, 0.34, WHOLE); g.perch(x, y + 0.78, 0.24);
}
function pipe(d: Draw, x: number, top: number) { d.metal(d.r.chance(0.5) ? d.steel : d.brass); d.g.rod(x, 0, 0.1, x, top, 0.1, 0.055, 0.055, 4); }
/** Steam out of a wall: kitchens, laundries, works. */
function breath(d: Draw, x: number, y: number) { const { g, r } = d; d.metal(); g.rod(x, y, 0, x, y, 0.28, 0.16, 0.16, 6); g.use(Mat.Steam, [0.9, 0.92, 0.95], CREAM, r.range(0, 15)); for (const t of [0, Math.PI / 2]) g.sign(x, y + 1.3, 0.55, 0.75, 1.4, WHOLE, t); }

/** Iron stairs from floor to floor down the back of a house. */
export function fireEscape(d: Draw, x: number, foot: number, top: number) {
  const { g } = d, w = 1.7, out = 1.15, F = 3.65; let k = 0; const c = d.steel;
  for (let y = foot; y < top - 2.4; y += F, k++) {
    g.use(Mat.Rail, k3(c, 1.3), c, 0.5); g.quad(x - w, y, 0, x + w, y, 0, x + w, y, out, x - w, y, out);
    g.use(Mat.Rail, c, c, 1.1); g.quad(x - w, y + 0.95, out, x + w, y + 0.95, out, x + w, y, out, x - w, y, out); for (const e of [-w, w]) g.quad(x + e, y + 0.95, 0, x + e, y + 0.95, out, x + e, y, out, x + e, y, 0);
    if (y + F < top - 2.4) { const s = k % 2 ? 1 : -1; g.use(Mat.Rail, k3(c, 1.2), c, 2.6); g.quad(x + s * w * 0.8, y, 0.55, x - s * w * 0.8, y + F, 0.55, x - s * w * 0.8, y + F, 1.05, x + s * w * 0.8, y, 1.05); d.metal(c); g.rod(x + s * w * 0.8, y + 0.9, 1.08, x - s * w * 0.8, y + F + 0.9, 1.08, 0.018, 0.018, 3); }
  }
  // The last flight stays up until somebody needs it.
  d.metal(c); for (const e of [-0.2, 0.2]) g.rod(x + w * 0.7 + e, foot - 1.9, out - 0.1, x + w * 0.7 + e, foot, out - 0.1, 0.02, 0.02, 3);
}

/** How far it is from a wall to whatever stands opposite inside the same block, or 99. */
export function across(o: Block, x: number, z: number, nx: number, nz: number, h: number): number {
  let best = 99;
  for (const v of o.vols) { if (v.b > h - 1 || v.t < h + 0.5 || v.n !== 4) continue; const ax = (v.x - x) * nx + (v.z - z) * nz, off = Math.abs((v.x - x) * nz - (v.z - z) * nx), deep = Math.abs(nx) * v.hx + Math.abs(nz) * v.hz, wide = Math.abs(nz) * v.hx + Math.abs(nx) * v.hz; if (off < wide - 0.4 && ax - deep > 1) best = Math.min(best, ax - deep); }
  return best;
}

/** One wall on a back lane, `half` long either way of where the frame stands: lamps to walk by, and the works of the house. `gap` says how far off the other side is. */
export function lane(d: Draw, v: Vol, half: number, gap: (x: number) => number, style: string) {
  const { g, r, look, warm } = d, P = purposeBy(look), homely = v.skin === Skin.Punched || v.skin === Skin.Brick, strung = P === 'bazaar' || P === 'pleasure' || P === 'pilgrim' || P === 'university', works = P === 'forge' || P === 'breakers' || P === 'harbour', n = Math.max(1, Math.round(half / 6.5));
  for (let i = 0; i < n; i++) {
    const x = ((i + 0.5) / n - 0.5) * 2 * half, col = strung && r.chance(0.6) ? mixRgb(d.neon(), warm, 0.35) : warm, y = 3.4;
    d.metal(); g.bend([[x, y - 0.35, 0.02], [x, y + 0.1, 0.12], [x, y + 0.1, 0.6]], 0.022, 0.022, 3); g.turned(x, y - 0.12, 0.62, [[0.2, 0], [0.05, 0.16]], 6); g.use(Mat.Lamp, col, col, 8); g.bulb(x, y - 0.14, 0.62, 0.09); g.glow(x, y - 0.2, 0.9, col, 9, 9);
    const q = x + r.pick([-1, 1]) * (half / n) * 0.55, k = r.next();
    if (k < 0.3) plant(d, q, r.pick([0.4, 2.4, 2.4, 6])); else if (k < 0.48) { pipe(d, q, Math.min(v.t - 0.3, 14)); pipe(d, q + 0.28, Math.min(v.t - 0.3, 9)); } else if (k < (works || P === 'spa' ? 0.68 : 0.56)) breath(d, q, r.range(2.6, 4.4));
    else if (k < 0.72 && homely) stoop(d, 2.2);
    // Between the houses: washing, lanterns, or only the wires.
    if (v.t < 7) continue;
    const D = gap(x); if (D > 15 || D < 2.5) continue;
    const m = r.next();
    if (homely && !strung && m < (style === 'clean' ? 0.25 : 0.6)) for (let j = 0, h = 5.6; j < 2 && h < v.t - 1; j++, h += 3.65) { if (r.chance(0.35)) continue; line(d, x + r.range(-1, 1), h, D); }
    else if (strung || m < 0.8) { let j = 0; const c = look.neon; g.sag(x, 5, 0, x, 5, D, 0.5, 0.012, strung ? Math.round(D / 1.7) : 0, (a, b, z) => { if (r.chance(0.4)) { g.use(Mat.Lamp, warm, warm, 6); g.bulb(a, b - 0.1, z, 0.07); } else d.lantern(a, b - 0.3, z, 0.19, c[j++ % c.length]!); d.metal(DARK); }); }
    else { d.metal(DARK); for (const e of [0, 0.4, 0.9]) g.sag(x + e, 6.2 - e, 0, x - e, 6 + e, D, 0.35 + e * 0.3, 0.012); }
  }
}
/** A line of washing out from a wall to the one across the way. */
function line(d: Draw, x: number, y: number, D: number) {
  const { g, r } = d, at: [number, number, number][] = []; d.metal(DARK); g.sag(x, y, 0, x, y, D, 0.3, 0.01, Math.round(D / 0.75), (a, b, z) => at.push([a, b, z]));
  for (const [a, b, z] of at) { if (r.chance(0.25)) continue; const w = r.range(0.2, 0.34), l = r.range(0.45, 1.1), c = r.chance(0.5) ? CREAM : r.pick(d.look.cloth); g.use(Mat.Loose, c, r.chance(0.25) ? d.cloth() : c, 0.12); g.quad(a, b, z - w, a, b, z + w, a, b - l, z + w * 0.95, a, b - l, z - w * 0.95); }
}

/** A stretch of street front that is no shop: homes, mostly, with now and then the back of something. */
export function quiet(d: Draw, w: number, style: string) {
  const k = d.r.next(), hard = d.look.temper === 'works' || d.look.temper === 'neon' || style === 'clean';
  if (k < (hard ? 0.3 : 0.5)) stoop(d, w); else if (k < (hard ? 0.4 : 0.72)) forecourt(d, w); else if (k < 0.86) { plant(d, 0, 2.3); pipe(d, 0.9, 4.2); } else d.wallThings(w);
}

/** Round a tank or a silo: a caged ladder, a pipe that comes down and goes off somewhere, and lamps low enough to walk by. `to` stands the frame against its side at an angle. */
export function tankside(d: Draw, v: Vol, to: (a: number) => void) {
  const { g, r, box, warm } = d, n = Math.max(3, Math.min(8, Math.round(v.hx / 2.2))), top = Math.min(v.t, 26);
  for (let i = 0; i < n; i++) {
    to((i / n) * 6.2832); d.metal(); g.rod(0, 3.6, -0.1, 0, 3.7, 0.55, 0.03, 0.03, 3); g.use(Mat.Lamp, warm, warm, 7); g.bulb(0, 3.6, 0.55, 0.1); g.glow(0, 3.5, 0.9, warm, 10, 10);
    if (i === 0) { d.metal(); for (const s of [-0.22, 0.22]) g.rod(s, 0.3, 0.16, s, top, 0.16, 0.025, 0.025, 3); g.use(Mat.Rail, d.steel, d.steel, 5); g.quad(0.3, 2.4, 0.16, 0.3, top, 0.16, 0.3, top, 0.75, 0.3, 2.4, 0.75); g.quad(-0.3, 2.4, 0.16, -0.3, top, 0.16, -0.3, top, 0.75, -0.3, 2.4, 0.75); }
    else if (i % 3 === 1) { d.metal(d.brass); g.bend([[0.8, Math.min(top, 9), -0.2], [0.8, Math.min(top, 9), 0.35], [0.8, 0.45, 0.35], [2.2, 0.45, 0.5]], 0.13, 0.13, 6); box(0.8, 0.35, 0.24, 0.24, 1.1, 1.5, Skin.Metal, k3(d.cloth(), 0.6), 8); if (r.chance(0.5)) breath(d, -0.8, 2.6); }
    else if (i % 3 === 2) { plant(d, 0.9, 0.2); }
  }
}

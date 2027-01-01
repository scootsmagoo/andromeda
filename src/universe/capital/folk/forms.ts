import { hex, type Rgb } from '../../../core/math';
import { Rng } from '../../../core/rng';
import { Pen, Skin as S, type Block, type SkinId } from '../../cityvol';
import type { PeopleId } from '../../peoples';
import type { PlotForm } from '../kit';

/**
 * The eleven plots of the peoples' wards, as the city draws them: a court, walled round by the houses of whoever it belongs to, with a way
 * in on every side, and the one great thing in the middle of it. Whoever builds the insides (game/capital/folk1, 2 and 3) reads the numbers
 * here, so that a stall is on its step and not in it.
 */
/** A block's second street runs the other way from a patch's z on this face (universe/steads.ts says otherwise; it is a looking-glass and not a turn). Everything here is written in patch metres, and turned over at the end. */
const patch = (f: PlotForm): PlotForm => (o, r, T) => { const n = o.vols.length; f(o, r, T); for (let i = n; i < o.vols.length; i++) o.vols[i]!.z *= -1; };
const c = (h: string, k = 1): Rgb => { const q = hex(h); return [q[0] * k, q[1] * k, q[2] * k]; };
/** Half the width of the way in on each side of a court, and how deep the houses round it are. */
export const GATE = 11, DEEP = 7;

/** One house of a people, about `hx` by `hz`, and about so many floors. */
export function house(p: Pen, who: PeopleId, x: number, z: number, hx: number, hz: number, floors: number, r: Rng) {
  p.next(); const w = Math.min(hx, hz), t = floors * 3.1 + 0.6;
  switch (who) {
    case 'veshi': { p.hue = c('#4a3226', 0.8); p.box(x, z, hx - 0.5, hz - 0.5, 0, 3.2, S.Lattice); p.hue = r.pick([c('#8a2f24'), c('#2f4f4c', 1.15), c('#3d2a22')]); p.box(x, z, hx, hz, 3.2, t + 1, S.Lattice); p.hue = c(r.pick(['#a8925e', '#8c8468', '#b39a62'])); p.box(x, z, hx + 0.9, hz + 0.9, t + 0.8, t + 1.9, S.Thatch, 0.86); p.ridge(x, z, hx - 0.1, hz - 0.1, t + 1.8, t + 1.8 + w * 1.05, S.Thatch); break; }
    case 'korrum': { p.hue = c(r.pick(['#55504a', '#6e5a48', '#46423e']), 1.1); p.box(x, z, hx, hz, 0, t, S.Carved, 0.84); p.box(x, z, hx * 0.9, hz * 0.9, t, t + 1.3, S.Carved); if (r.chance(0.5)) { p.hue = c('#3a3836'); p.drum(x + hx * 0.3, z, 1.1, t, t + 6, S.Carved, 0.7, 8); p.hue = [2.4, 0.7, 0.12]; p.drum(x + hx * 0.3, z, 0.6, t + 6, t + 6.3, S.Lamp, 1, 8); } break; }
    case 'ithiri': { const h = t * 1.9 + r.range(0, 8), q = w * 0.72; p.hue = c(r.pick(['#e6d8bc', '#c9a878', '#f0e8d8', '#b87a56']), 0.9); p.box(x, z, q, q, 0, h, S.Roost, 0.72); p.hue = c('#a86a4a'); p.drum(x, z, q * 1.2, h - 1, h + q * 1.9, S.Tiled, 0.04, 8); p.hue = c('#c9a878'); p.box(x + q * 1.1, z + q * 0.6, q * 0.5, q * 0.5, 0, h * 0.55, S.Roost, 0.8); break; }
    case 'tessar': { p.hue = c(r.pick(['#e8d4a8', '#d8b078', '#f4ead0']), 0.95); p.box(x, z, hx, hz, 0, t, S.Tiled); if (r.chance(0.45)) { p.hue = c(r.pick(['#2f7fa8', '#1f6f9a', '#3a9a98'])); p.drum(x, z, w * 0.62, t, t + 1.6, S.Glaze, 1, 20); p.dome(x, z, w * 0.6, t + 1.6, S.Glaze, 1.15); } else { p.box(x - hx * 0.5, z, 1.5, 1.5, t, t + 6.5, S.Tiled); p.hue = c('#2f7fa8'); p.box(x - hx * 0.5, z, 1.7, 1.7, t + 6.5, t + 7.1, S.Glaze); } break; }
    case 'nuumi': { const h = t * 0.9 + 1.5; p.hue = c('#504868'); p.drum(x, z, w * 0.66, 0, h, S.Stem, 0.86, 20); p.hue = c(r.pick(['#3d3658', '#2c3a5a', '#5a3a6a']), 1.2); p.drum(x, z, w * 1.16, h - 0.5, h + 1.1, S.Cap, 0.96, 20); p.drum(x, z, w * 1.1, h + 1.1, h + w * 0.72, S.Cap, 0.42, 20); break; }
    case 'kyth': { const q = w * 0.95; p.hue = c(r.pick(['#c98a2a', '#a8681c', '#e0b860'])); p.drum(x, z, q, 0, t * 1.15, S.Comb, 1, 6); p.drum(x, z, q * 0.72, t * 1.15, t * 1.15 + 2.4, S.Comb, 0.7, 6); if (hx > hz * 1.2 || hz > hx * 1.2) { const a = hx > hz ? 1 : 0; p.hue = c('#a8681c'); p.drum(x + a * q * 0.9, z + (1 - a) * q * 0.9, q * 0.6, 0, t * 0.7, S.Comb, 1, 6); } break; }
    case 'thessil': { p.hue = c(r.pick(['#6a5238', '#8a6f4a', '#5a5238'])); p.drum(x, z, w * 0.8, 0, t, S.Bark, 0.78, 20); p.hue = c(r.pick(['#4a6a2a', '#5a7a2f', '#6f8a3a']), 0.8); p.drum(x, z, w * 1.15, t - 1.2, t + 2.4, S.Crown, 1.05, 8); p.drum(x, z, w * 1.1, t + 2.4, t + 5.4, S.Crown, 0.4, 8); break; }
    default: { let y = 0; for (let i = 0; i < floors; i++) { const o = r.range(-1, 1); p.next(); p.hue = c(r.pick(['#c8ccd0', '#e07a2a', '#3a6a9a', '#d8dcde', '#a03a30']), 0.9); p.box(x + (i ? o : 0), z, hx - 0.4, hz - 0.3, y, y + 2.95, S.Cabin); y += 3.1; } p.hue = c('#8a9098'); p.mast(x + hx * 0.4, z, 0.16, y, y + 4.5); } }
}
/** Houses all round the edge of a plot, each side a people's own, with a way in through the middle of every side. */
export function court(o: Block, r: Rng, who: readonly [PeopleId, PeopleId, PeopleId, PeopleId], low = 2, high = 5) {
  const p = new Pen(o, r), [x0, x1, z0, z1] = o.lot, D = DEEP; r.next();
  for (let side = 0; side < 4; side++) {
    const a = side < 2, lo = a ? z0 : x0 + D * 2 + 1, hi = a ? z1 : x1 - D * 2 - 1, at = side === 0 ? x0 + D : side === 1 ? x1 - D : side === 2 ? z0 + D : z1 - D;
    for (const s of [-1, 1]) for (let q = GATE; ;) { const end = s < 0 ? -lo : hi, w = Math.min(r.range(10, 15), end - q); if (w < 7) break; const m = s * (q + w / 2), set = r.range(0, 0.8); house(p, who[side]!, a ? at - (side ? -1 : 1) * set : m, a ? m : at - (side === 3 ? -1 : 1) * set, a ? D - 1.2 : w / 2 - 0.5, a ? w / 2 - 0.5 : D - 1.2, r.int(low, high), r); q += w; }
  }
  return p;
}
/** Steps going up towards -z from `z`, each one a foot can take without thinking. Returns where the top is. */
export function steps(p: Pen, x: number, z: number, hw: number, b: number, n: number, skin: SkinId, run = 0.62, rise = 0.42) { for (let i = 0; i < n; i++) p.box(x, z - (i + 0.5) * run - 0.5 * (n - 1 - i) * run, hw, (0.5 + 0.5 * (n - 1 - i)) * run, b + i * rise, b + (i + 1) * rise, skin); return z - n * run; }

// ---- The Registered Quarters

/** The Veshi hill: seven terraces, each `RISE` over the last, `RUN` deep, `TIDE_W` half wide, from `TIDE_Z` back. */
export const TIDE = { n: 7, rise: 2.1, run: 11, hw: 46, z: 36, stairs: [-26, 14] as const };
/** Where a terrace starts and how high it is. */
export const terrace = (i: number) => ({ z1: TIDE.z - i * TIDE.run, z0: TIDE.z - (i + 1) * TIDE.run, y: (i + 1) * TIDE.rise });
export const tidestair: PlotForm = patch((o, r) => {
  const p = court(o, r, ['veshi', 'veshi', 'veshi', 'veshi'], 2, 4), T = TIDE;
  for (let i = 0; i < T.n; i++) { const q = terrace(i), z0 = terrace(T.n - 1).z0; p.next(); p.hue = c('#7d8078', 0.75); p.box(0, (q.z1 + z0) / 2, T.hw - i * 2.2, (q.z1 - z0) / 2, q.y - T.rise, q.y, S.Flags); for (const x of T.stairs) { p.hue = c('#9a927e', 0.8); steps(p, x * (1 - i * 0.05), q.z1 + 5 * 0.62, 4, q.y - T.rise, 5, S.Flags); } }
  // The spring house on top, and the two great boilers that everything here is steamed by.
  const top = terrace(T.n - 1), y = top.y; p.next(); p.hue = c('#8a2f24'); p.box(0, top.z0 - 5, 13, 5, 0, y + 6, S.Lattice); p.hue = c('#a8925e'); p.box(0, top.z0 - 5, 15, 7, y + 6, y + 7.4, S.Thatch, 0.88); p.ridge(0, top.z0 - 5, 13, 5.6, y + 7.4, y + 14, S.Thatch);
  for (const s of [-1, 1]) { p.hue = c('#9a5a2a', 1.1); p.drum(s * 21, top.z0 - 5, 5, 0, y + 3, S.Metal); p.dome(s * 21, top.z0 - 5, 5, y + 3, S.Metal, 0.7); p.hue = c('#5a3a22'); p.drum(s * 21, top.z0 - 5, 1, y + 6, y + 15, S.Metal, 0.8, 8); }
});
/** The hall of reckoning: where its door is, in the middle of its south face. */
export const FORGE = { hx: 30, hz: 21, z: -14, h: 19, door: 8 };
export const songforge: PlotForm = patch((o, r) => {
  const p = court(o, r, ['korrum', 'korrum', 'korrum', 'korrum'], 2, 4), F = FORGE, k = c('#5c564f'); p.next(); p.hue = k;
  p.box(0, F.z, F.hx, F.hz, 0, 9, S.Carved, 0.94); p.box(0, F.z, F.hx * 0.86, F.hz * 0.84, 9, 15, S.Carved, 0.92); p.box(0, F.z, F.hx * 0.66, F.hz * 0.62, 15, F.h + 3, S.Carved, 0.9); p.hue = c('#3a3836'); p.box(0, F.z, 9, 7, F.h + 3, F.h + 6, S.Carved, 0.8);
  // Four fires on four great stacks.
  for (const s of [-1, 1]) for (const t of [-1, 1]) { const x = s * (F.hx - 1), z = F.z + t * (F.hz - 1), h = t < 0 ? 46 : 31; p.hue = c('#46423e'); p.box(x, z, 4.4, 4.4, 0, h * 0.5, S.Carved, 0.8); p.box(x, z, 3.5, 3.5, h * 0.5, h, S.Carved, 0.78); p.hue = [3.2, 0.9, 0.14]; p.box(x, z, 2.1, 2.1, h, h + 0.5, S.Lamp); }
  p.hue = c('#6e5a48'); for (const s of [-1, 1]) p.box(s * 5.4, F.z + F.hz + 1.2, 1.5, 2.2, 0, 10, S.Carved, 0.86); p.box(0, F.z + F.hz + 1.2, 7.2, 2.2, 10, 12.6, S.Carved, 0.9);
});
/** The tower the harp is strung from: four fins, and floors between them. */
export const HARP = { fin: 9, h: 124, decks: [30, 62, 96] as const, r: 46 };
export const longharp: PlotForm = patch((o, r) => {
  const p = court(o, r, ['ithiri', 'ithiri', 'ithiri', 'ithiri'], 2, 4), H = HARP; p.next(); p.hue = c('#c9b48e'); p.drum(0, 0, 15, 0, 0.42, S.Flags, 1, 8); p.drum(0, 0, 13.6, 0.42, 0.84, S.Flags, 1, 8);
  for (const s of [-1, 1]) for (const t of [-1, 1]) { p.hue = c('#e6d8bc', 0.95); p.box(s * H.fin, t * H.fin, 2.2, 2.2, 0, 64, S.Roost, 0.82); p.box(s * H.fin, t * H.fin, 1.75, 1.75, 64, H.h - (s === t ? 0 : 14), S.Roost, 0.6); p.hue = c('#a86a4a'); p.drum(s * H.fin, t * H.fin, 1.9, H.h - (s === t ? 0 : 14), H.h + (s === t ? 9 : -6), S.Tiled, 0.05, 8); }
  for (const h of H.decks) { p.hue = c('#a8845a'); p.box(0, 0, 11, 11, h - 0.5, h, S.Wood); p.hue = c('#8a6a48'); p.box(0, 0, 7.6, 7.6, h - 2, h - 0.5, S.Wood, 1.35); }
  p.hue = c('#a86a4a'); p.drum(0, 0, 9, 103, 112, S.Tiled, 0.06, 8);
});
/** Three roofs round one fire. */
export const COMMONS = { r: 24, wing: 9 };
/** Where each of the three kitchens is, and which way it looks: at the fire. */
export const kitchens = (['veshi', 'korrum', 'ithiri'] as const).map((who, i) => { const a = -Math.PI / 2 + (i - 1) * 1.5; return { who, x: Math.cos(a) * 25, z: Math.sin(a) * 25, a: Math.atan2(-Math.cos(a), -Math.sin(a)) }; });
export const commons: PlotForm = patch((o, r) => {
  const p = court(o, r, ['ithiri', 'korrum', 'veshi', 'korrum'], 2, 5); p.next(); p.hue = c('#8a8276', 0.8); p.drum(0, 0, 34, 0, 0.34, S.Flags); p.drum(0, 0, 6.5, 0.34, 0.76, S.Carved, 1, 8);
});

// ---- The Lantern Quarters

export const festival: PlotForm = patch((o, r) => {
  const p = court(o, r, ['tessar', 'nuumi', 'kyth', 'tessar'], 2, 5); p.next(); p.hue = c('#6a5a52', 0.8); p.drum(0, 0, 30, 0, 0.3, S.Flags);
  // A stage at the back of it, which is a cart with its wheels off: it can be somewhere else in an hour.
  p.hue = c('#7a3a2a'); p.box(0, -44, 13, 6, 0, 1.26, S.Wood); steps(p, 0, -36, 4, 0, 3, S.Wood, 0.62);
});
export const GLASS = { r: 23, z: -12, h: 13 };
export const glasstheatre: PlotForm = patch((o, r) => {
  const p = court(o, r, ['tessar', 'tessar', 'tessar', 'tessar'], 2, 4), G = GLASS; p.next(); p.hue = c('#e8d4a8'); p.drum(0, G.z, G.r + 3, 0, 0.84, S.Tiled); p.drum(0, G.z, G.r, 0.84, G.h, S.Tiled); p.hue = c('#2f7fa8'); p.drum(0, G.z, G.r + 0.6, G.h, G.h + 1.2, S.Glaze); p.hue = c('#1f8f9a', 1.1); const t = p.dome(0, G.z, G.r - 1, G.h + 1.2, S.Glaze, 0.8, 5);
  p.hue = [2.2, 1.3, 0.5]; p.drum(0, G.z, 2.6, t - 0.4, t + 4, S.Glow, 0.8, 8); p.hue = c('#2f7fa8'); p.drum(0, G.z, 3.1, t + 4, t + 8, S.Glaze, 0.05, 8);
  // Towers that catch the wind and send it down under the seats.
  for (let i = 0; i < 6; i++) { const a = i * 1.0472 + 0.52, x = Math.cos(a) * (G.r + 5.5), z = G.z + Math.sin(a) * (G.r + 5.5); if (Math.abs(a - Math.PI / 2) < 0.4) continue; p.next(); p.hue = c('#d8b078'); p.box(x, z, 2.1, 2.1, 0, 24 + (i % 2) * 7, S.Tiled, 0.9); p.hue = c('#2f7fa8'); p.box(x, z, 2.2, 2.2, 24 + (i % 2) * 7, 25.4 + (i % 2) * 7, S.Glaze); }
});
/** The great caps of the night garden: x, z, how wide, how tall. The path goes between them. */
export const CAPS: readonly (readonly [number, number, number, number])[] = (() => { const r = new Rng(0x9a4d), out: [number, number, number, number][] = [[0, -18, 17, 23], [-30, -34, 12, 17], [31, -30, 13, 19], [-38, 6, 12, 15], [37, 8, 12, 16], [-22, 30, 10, 12], [24, 33, 10, 13]]; for (let i = 0; i < 60 && out.length < 26; i++) { const x = r.range(-54, 54), z = r.range(-54, 54), q = r.range(2.4, 5.5); if (Math.abs(x) < 6 && z > 20) continue; if (Math.hypot(x, z - 8) < 14) continue; if (out.every((e) => Math.hypot(e[0] - x, e[1] - z) > (e[2] + q) * 0.62)) out.push([x, z, q, r.range(4, 9)]); } return out; })();
export const nightgarden: PlotForm = patch((o, r) => {
  const p = court(o, r, ['nuumi', 'nuumi', 'nuumi', 'nuumi'], 1, 3); CAPS.forEach(([x, z, q, h], i) => { p.next(); p.hue = c('#5a5072'); p.drum(x, z, q * 0.17 + 0.25, 0, h * 0.5, S.Stem, 0.7, 20); p.drum(x, z, q * 0.12 + 0.17, h * 0.5, h, S.Stem, 1.5, 20); p.hue = c(['#3d3668', '#2c4a6a', '#5a3a72', '#274a58'][i % 4]!, 1.25); p.drum(x, z, q, h - q * 0.08, h + q * 0.1, S.Cap, 0.97, 20); p.drum(x, z, q * 0.97, h + q * 0.1, h + q * 0.34, S.Cap, 0.72, 20); p.drum(x, z, q * 0.7, h + q * 0.34, h + q * 0.5, S.Cap, 0.3, 20); });
});
export const COMB = { z: -12, r: 15 };
export const combhall: PlotForm = patch((o, r) => {
  const p = court(o, r, ['kyth', 'kyth', 'kyth', 'kyth'], 2, 4), R = COMB.r, hue = ['#c98a2a', '#e0b860', '#a8681c'] as const; for (let i = 0; i < 7; i++) { const a = (i - 1) * 1.0472 + 0.5236, x = i ? Math.cos(a) * R * 1.72 : 0, z = COMB.z + (i ? Math.sin(a) * R * 1.72 : 0), h = i ? 12 + ((i * 5) % 4) * 4 : 34; if (i && Math.sin(a) > 0.9) continue; p.next(); p.hue = c(hue[i % 3]!); p.drum(x, z, R, 0, h, S.Comb, 1, 6); p.hue = c(hue[(i + 1) % 3]!); p.drum(x, z, R * 0.8, h, h + 4, S.Comb, 0.8, 6); p.drum(x, z, R * 0.5, h + 4, h + 9, S.Comb, 0.7, 6); p.hue = [2.6, 1.4, 0.2]; p.drum(x, z, R * 0.34, h + 9, h + 10.5, S.Glow, 0.7, 6); }
});

// ---- The Quiet Quarters

/** The Listening House: one of everything, leaning together. */
export const LISTEN = { hx: 24, hz: 9, z: -18 };
export const sanctuary: PlotForm = patch((o, r) => {
  const p = court(o, r, ['thessil', 'unowned', 'unowned', 'thessil'], 2, 4), L = LISTEN; p.next(); p.hue = c('#a89878', 0.95); p.box(0, L.z, L.hx, L.hz, 0, 6.4, S.Lattice); p.hue = c('#8c8468'); p.box(0, L.z, L.hx + 1.4, L.hz + 1.4, 6.2, 7.4, S.Thatch, 0.92); p.ridge(0, L.z, L.hx, L.hz, 7.4, 15, S.Thatch);
  (['korrum', 'ithiri', 'tessar', 'nuumi', 'kyth', 'unowned'] as const).forEach((w, i) => house(p, w, -L.hx - 7 + (i % 3) * (L.hx + 7), L.z - L.hz - 7 - (i > 2 ? 10 : 0), 6, 5.4, 2 + (i % 2), r));
  // Ears: one for each way the wind can come from.
  for (const s of [-1, 1]) { p.hue = c('#b8863a'); p.drum(s * 13, L.z, 0.9, 11, 17, S.Metal, 1, 8); p.drum(s * 13, L.z, 1, 17, 22, S.Metal, 4.2, 20); }
});
/** The trees of the moot: round a hollow ring of seats, and the oldest at the back. */
export const MOOT = { r: 36, n: 9, seat: 17, old: -40, h: 44 };
export const mootTrees = Array.from({ length: MOOT.n }, (_, i) => { const a = Math.PI / 2 + ((i + 0.5) / MOOT.n) * Math.PI * 2, old = i === 4; return { x: Math.cos(a) * MOOT.r, z: Math.sin(a) * MOOT.r, r: old ? 6 : 2.6 + ((i * 7) % 3) * 0.5, h: old ? MOOT.h : 24 + ((i * 5) % 4) * 4, old }; });
export const slowmoot: PlotForm = patch((o, r) => {
  const p = court(o, r, ['thessil', 'thessil', 'thessil', 'thessil'], 1, 3); mootTrees.forEach((t, i) => { p.next(); p.hue = c(t.old ? '#7a6446' : '#6a5238'); p.drum(t.x, t.z, t.r * 1.35, 0, 2.4, S.Bark, 0.76); p.drum(t.x, t.z, t.r, 2.4, t.h, S.Bark, 0.55); p.hue = c(['#4a6a2a', '#6f8a3a', '#5a7a2f'][i % 3]!, 0.75); const q = t.r * 2.4 + 4; p.drum(t.x, t.z, q, t.h - 5, t.h + 1, S.Crown, 1.1, 8); p.drum(t.x, t.z, q * 1.1, t.h + 1, t.h + 7, S.Crown, 0.72, 8); p.drum(t.x, t.z, q * 0.75, t.h + 7, t.h + 12, S.Crown, 0.3, 8); });
  // Steps all the way round for sitting on, for as long as it takes.
  for (let i = 0; i < 3; i++) { p.hue = c('#7a7a58', 0.75 + i * 0.08); p.drum(0, 0, MOOT.seat + 4.5 - i * 1.5, i * 0.42, (i + 1) * 0.42, S.Yard); }
});
export const NAMES = { hx: 20, hz: 13, z: -16 };
export const namingworks: PlotForm = patch((o, r) => {
  const p = court(o, r, ['unowned', 'unowned', 'unowned', 'unowned'], 2, 5), N = NAMES; p.next(); p.hue = c('#d8dcde'); p.box(0, N.z, N.hx, N.hz, 0, 10, S.Cabin); p.hue = c('#e07a2a'); p.box(0, N.z, N.hx + 0.6, N.hz + 0.6, 10, 11.4, S.Metal); for (let i = 0; i < 4; i++) { p.hue = c('#8a9098'); p.ridge(-N.hx + 5 + i * 10, N.z, 4.9, N.hz, 11.4, 15, S.Metal, 0.3); }
  // A gantry over the yard, which used to lift them out of crates.
  p.hue = c('#e0a020'); for (const s of [-1, 1]) for (const t of [0, 1]) p.box(s * 27, 6 + t * 24, 0.8, 0.8, 0, 22, S.Metal); for (const t of [0, 1]) p.box(0, 6 + t * 24, 28, 0.9, 22, 23.8, S.Metal); p.box(7, 18, 2.2, 13, 23.8, 26, S.Metal);
});

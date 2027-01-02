import type { Rgb } from '../../../core/math';
import type { Rng } from '../../../core/rng';
import type { Taste } from '../../cityforms';
import { Pen, Skin, type Block, type SkinId } from '../../cityvol';
import type { FitKind, Plan } from '../../streetplan';

/**
 * What stands on the five plots of the Low Lights: a club behind a curtain five storeys high, with a ruler over it that bends; a crooked lane;
 * a hat; a lighthouse; an hourglass. Block metres, the front towards +z. Whoever furnishes them (game/capital/lowlights) reads the same numbers.
 */
const S = Skin;
export const PINK: Rgb = [1, 0.14, 0.34], AMBER: Rgb = [1, 0.5, 0.13], RED: Rgb = [1, 0.07, 0.06], VIOLET: Rgb = [0.6, 0.14, 1], CREAM: Rgb = [1, 0.8, 0.52], TEAL: Rgb = [0.08, 0.8, 0.75];
const VELVET: Rgb = [0.3, 0.014, 0.035], GILT: Rgb = [0.5, 0.31, 0.1], SOOT: Rgb = [0.055, 0.045, 0.05], BRICKS: readonly Rgb[] = [[0.24, 0.1, 0.075], [0.17, 0.085, 0.085], [0.28, 0.16, 0.1], [0.13, 0.085, 0.1], [0.2, 0.13, 0.13]];
/** Everything in this file is in the seat's metres (render/seat.ts), whose +z is the block's -z: a block's own grid is left-handed. They are turned over here, once. */
class Tint extends Pen { override add(x: number, z: number, hx: number, hz: number, b: number, t: number, n: number, taper: number, skin: SkinId) { super.add(x, -z, hx, hz, b, t, n, taper, skin); } c(t?: Rgb) { this.hue = t; return this; } lamp(x: number, z: number, hx: number, hz: number, b: number, t: number, c: Rgb, n = 4) { this.hue = c; this.add(x, z, hx, hz, b, t, n, 1, S.Lamp); } }

/** One old house: shop or brick below, a storey that leans out on one side, and a roof. `lean` is which side: 0 none, 1 +z, 2 -z, 3 +x, 4 -x. */
export function house(p: Tint, r: Rng, x: number, z: number, hx: number, hz: number, h: number, lean = 0, shop = true) {
  p.next(); const c = r.pick(BRICKS), k: SkinId = r.weighted([[S.Brick, 4], [S.Punched, 3], [S.Wood, 1.5], [S.Industrial, 1]] as const), low = shop ? 4.2 : 0, j = lean ? r.range(0.5, 1.1) : 0, dx = lean === 3 ? j : lean === 4 ? -j : 0, dz = lean === 1 ? j : lean === 2 ? -j : 0;
  if (low) p.c(c).box(x, z, hx, hz, 0, low, S.Shop); p.c(c).box(x + dx / 2, z + dz / 2, hx + Math.abs(dx) / 2, hz + Math.abs(dz) / 2, low, h, k);
  if (r.chance(0.45)) p.c([0.07, 0.055, 0.06]).ridge(x + dx / 2, z + dz / 2, hx + Math.abs(dx) / 2, hz + Math.abs(dz) / 2, h, h + r.range(3, 5.5), S.Solid); else { p.c(SOOT).box(x + dx / 2, z + dz / 2, hx + Math.abs(dx) / 2 + 0.2, hz + Math.abs(dz) / 2 + 0.2, h, h + 0.7, S.Solid); if (r.chance(0.5)) p.c([0.16, 0.09, 0.05]).drum(x + r.range(-hx, hx) * 0.5, z + r.range(-hz, hz) * 0.4, 1.7, h + 2.2, h + 5.4, S.Wood, 0.92, 12); }
  if (r.chance(0.35)) p.lamp(x + dx / 2, z + dz / 2, hx + Math.abs(dx) / 2 + 0.1, hz + Math.abs(dz) / 2 + 0.1, h - 0.5, h - 0.25, r.pick([PINK, AMBER, RED, VIOLET]));
}
/** A row of them along x or z from a to b, their fronts on `at`, going back `deep`. */
function row(p: Tint, r: Rng, way: 'x' | 'z', a: number, b: number, at: number, deep: number, face: 1 | -1, lo: number, hi: number, shop = true) {
  for (let s = a; s < b - 5;) { let w = r.range(8, 15); if (b - s - w < 7) w = b - s; const d = deep * r.range(0.86, 1), h = r.range(lo, hi), m = s + w / 2, q = at - (face * d) / 2; if (way === 'x') house(p, r, m, q, w / 2 - 0.02, d / 2, h, face > 0 ? 1 : 2, shop); else house(p, r, q, m, d / 2, w / 2 - 0.02, h, face > 0 ? 3 : 4, shop); s += w; }
}
const over = (p: Plan) => ({ put: (k: FitKind, x: number, z: number, hx: number, hz: number, t: number, solid = false, a = 0) => p.put(k, x, -z, hx, hz, t, solid, Math.PI - a), try: (k: FitKind, x: number, z: number, hx: number, hz: number, t: number, solid = false, a = 0, mind = false) => p.try(k, x, -z, hx, hz, t, solid, Math.PI - a, mind) });
const ends = (o: Block) => ({ X: Math.min(o.lot[1], -o.lot[0]) - 1.5, Z: Math.min(o.lot[3], -o.lot[2]) - 1.5 });

// ---- The Velvet Ruler
/** `gap` half the way between the curtains; `front` the face of the curtain; the door is behind it. */
export const CLUB = { front: 27, half: 36, gap: 4.3, tall: 17, door: { x: 0, z: 21.2 }, stage: { x: 41, z: -24 }, booth: { x: -24, z: 60 } } as const;
/** How far over the ruler has gone by `y` metres up, and where it stands. It is exactly the regulation length, measured along the edge. */
export const RULER = { x: 33, z: 50, tall: 58, hx: 2.7, hz: 0.42, seg: 1.45 } as const;
export const bend = (y: number) => { const t = y / RULER.tall; return -34 * t * t * t * (0.62 + 0.38 * t) + 3.4 * Math.sin(t * 7.2) * t; };
export function velvet(o: Block, r: Rng, _T: Taste) {
  const p = new Tint(o, r), { X, Z } = ends(o), C = CLUB;
  // The house: a round room with a dome of lights, and the tower the scenery goes up into.
  p.next(); p.c([0.11, 0.05, 0.075]).drum(0, -12, 34, 0, 21, S.Punched, 1, 20); p.lamp(0, -12, 34.25, 34.25, 19.4, 19.9, PINK, 20); p.c([0.09, 0.03, 0.05]).drum(0, -12, 34.6, 21, 22.2, S.Solid); p.c(PINK).drum(0, -12, 26, 22.2, 27, S.Show, 0.94); p.c([0.16, 0.03, 0.06]).dome(0, -12, 24.4, 27, S.Metal, 0.5, 4); p.c(GILT).mast(0, -12, 0.9, 39, 50); p.lamp(0, -12, 0.8, 0.8, 50, 51.4, RED, 8);
  p.next(); p.c([0.12, 0.065, 0.075]).box(0, -60, 23, 13, 0, 44, S.Brick); p.c(SOOT).box(0, -60, 23.5, 13.5, 44, 45, S.Solid); for (const s of [-1, 1]) for (let i = 0; i < 3; i++) p.lamp(s * (14 - i * 5), -46.9, 0.35, 0.14, 24, 41 - i * 4, i % 2 ? AMBER : PINK);
  // Its face is a curtain, and somebody has left it open just far enough.
  p.next(); p.c(SOOT).box(0, C.front - 5.4, C.half + 1.5, 4.2, 5.2, C.tall, S.Solid); for (const s of [-1, 1]) p.box(s * (C.half / 2 + C.gap / 2 + 0.7), C.front - 5.4, (C.half - C.gap) / 2, 4.2, 0, 5.2, S.Solid);
  for (const s of [-1, 1]) for (let i = 0, x: number = C.gap + 1.3; x < C.half; i++) { const w = 1.42 - 0.16 * (i % 3), part = Math.max(0, 1 - (x - C.gap) / 11), top = C.tall - 0.2; p.next(); p.c([VELVET[0] * (i % 2 ? 1 : 0.72), VELVET[1], VELVET[2] * (i % 2 ? 1 : 0.8)]); p.drum(s * x, C.front + 0.5 * part, w, 0.12, top, S.Stone, 1 - 0.12 * part, 8); x += w * 1.62; }
  // A pelmet in swags, gilt, with a row of lamps under it that run.
  p.next(); p.c(VELVET); for (let i = -7; i <= 7; i++) { p.drum(i * 5, C.front + 0.9, 2.7, C.tall - 2.1 - 0.5 * Math.abs(i % 2), C.tall + 1.8, S.Stone, 1, 8); } p.lamp(0, C.front + 1.9, C.half + 2.2, 1.9, C.tall + 1.8, C.tall + 2.15, CREAM); p.c(GILT).box(0, C.front + 1, C.half + 2.6, 3, C.tall + 2.15, C.tall + 3.5, S.Stone); p.c([0.035, 0.012, 0.022]).box(0, C.front + 0.6, C.half - 2, 1.6, C.tall + 3.5, C.tall + 8.2, S.Solid); for (const q of [-1, 1]) p.lamp(0, C.front + 2.3, C.half - 2.4, 0.1, C.tall + (q < 0 ? 3.75 : 7.8), C.tall + (q < 0 ? 3.9 : 7.95), AMBER); p.c(GILT).box(0, C.front + 0.6, C.half - 1.4, 2.1, C.tall + 8.2, C.tall + 9, S.Stone);
  for (const s of [-1, 1]) { p.next(); p.c(GILT).drum(s * (C.half + 1.7), C.front + 1, 1.7, 0, C.tall + 5, S.Stone, 0.92, 12); p.lamp(s * (C.half + 1.7), C.front + 1, 1.3, 1.3, C.tall + 5, C.tall + 7.4, AMBER, 12); }
  // The ruler.
  p.next(); const R = RULER; p.c(SOOT).box(R.x, R.z, 4, 2.2, 0, 1, S.Stone); for (let y = 0.9, i = 0; y < R.tall; y += R.seg, i++) { const x = R.x + bend(y); p.c([0.62, 0.42, 0.13]).box(x, R.z, R.hx, R.hz, y, y + R.seg + 0.01, S.Solid); for (const s of [-1, 1]) p.lamp(x + s * (R.hx + 0.14), R.z, 0.14, R.hz + 0.1, y, y + R.seg + 0.01, PINK); const long = i % 5 === 0 ? 1.5 : 0.8; p.lamp(x - R.hx + long + 0.12, R.z, long, R.hz + 0.08, y + 0.1, y + 0.26, i % 5 ? AMBER : CREAM); }
  // Its neighbours, which keep the noise in.
  row(p, r, 'z', -Z, 30, -X + 20, 20, 1, 13, 27); row(p, r, 'z', -Z, 30, X - 20, 20, -1, 13, 27); row(p, r, 'x', -X + 20, -25, -Z + 1, 17, -1, 14, 30); row(p, r, 'x', 25, X - 20, -Z + 1, 17, -1, 14, 30);
  for (const s of [-1, 1]) { p.next(); p.c(r.pick(BRICKS)).box(s * (X - 9), -40, 8.5, 20, 27, 46 + 8 * s, S.Punched); }
  p.next(); house(p, r, -X + 11, 52, 11, 15, 17, 3); house(p, r, X - 11, 52, 11, 15, 21, 4); house(p, r, -X + 11, 74, 11, 6.6, 12, 3); house(p, r, X - 11, 74, 11, 6.6, 14, 4);
}
export function velvetFit(P: Plan) { const p = over(P); for (const s of [-1, 1]) for (const z of [34, 47, 60, 73]) p.put('lamp', s * 49, z, 0.2, 0.35, 4.2, false, s * 1.57); for (const [x, z] of [[-43, 66], [44, 70], [-44, 40]] as const) p.put('table', x, z, 1.1, 1.1, 0.8, false, x); for (const [x, z] of [[47, -2], [47, -9], [46.5, 8]] as const) p.try('crates', x, z, 1.1, 0.8, 1.5, true, 1.57); p.try('skip', 46, -38, 1.6, 0.9, 1.4, true, 1.57); p.try('barrels', -46, -6, 0.9, 0.7, 1, true); p.put('bin', 20, 79, 0.3, 0.3, 1, false); }

// ---- Threepenny Row
/** The lane runs along x and cannot make up its mind; a passage comes into it from the front. */
export const laneAt = (x: number) => -5 + 7 * Math.sin(x / 19) + 2.5 * Math.sin(x / 7.3 + 1);
/** Where the fronts are on one side of it (-1 is the far side, 1 the near), x metres along. The pawnbroker's stands back a little, for the handcart. */
export const frontAt = (x: number, s: -1 | 1) => laneAt(x) + s * 4.6 + (s < 0 && Math.abs(x) < 7 ? -1.6 : 0);
export const ROW = { half: 4.6, passage: 4.4, pawn: { x: 0, z: -13.4 }, parlour: { x: -37, z: 0 }, cellar: { x: 38, z: 0 }, coin: { x: 0, z: 64, y: 17, r: 7.5 } } as const;
export function alley(o: Block, r: Rng, _T: Taste) {
  const p = new Tint(o, r), { X, Z } = ends(o), H = ROW.half;
  // Up one side and down the other. Every front stands where the lane happened to be when it was built.
  const fixed = { [-1]: [[-X, -42], [-42, -32], [-32, -7], [-7, 7], [7, X]], 1: [[-X, -ROW.passage], [ROW.passage, 33], [33, 43], [43, X]] } as const;
  for (const s of [-1, 1] as const) for (const [a, b] of fixed[s]) { const one = b - a < 15; for (let x: number = a; x < b - 0.5;) { let w = one ? b - a : r.range(7.5, 12.5); if (b - x - w < 7) w = b - x; const m = x + w / 2, z0 = frontAt(m, s), d = r.range(14, 19); house(p, r, m, z0 + (s * d) / 2, w / 2 - 0.02, d / 2, one ? r.range(10, 14) : r.range(10, 23), s > 0 ? 2 : 1, !one); x += w; } }
  // The passage in from the front, and the blocks behind, high enough that it is always evening down there.
  for (const s of [-1, 1] as const) { row(p, r, 'z', 25, Z - 15, s * (ROW.passage + 17), 17, s > 0 ? -1 : 1, 11, 19); p.next(); for (let i = 0; i < 3; i++) { const x = s * (34 + i * 17.5); p.next(); p.c(r.pick(BRICKS)).box(x, 41, 8, 14, 0, r.range(26, 46), r.pick([S.Punched, S.Brick, S.Industrial])); } row(p, r, 'x', s > 0 ? ROW.passage : -X, s > 0 ? X : -ROW.passage, Z, 14, 1, 13, 24); }
  for (let i = 0; i < 6; i++) { p.next(); const x = -X + 11 + i * 27.5, h = r.range(30, 58); p.c(r.pick(BRICKS)).box(Math.min(X - 11, x), -48, 10.6, 11, 0, h, r.pick([S.Punched, S.Brick, S.Industrial])); p.c(SOOT).box(Math.min(X - 11, x), -48, 10.9, 11.3, h, h + 0.8, S.Solid); } row(p, r, 'x', -X, X, -Z, 20, -1, 14, 30);
  // Ways across, upstairs, for people who would rather not be seen crossing.
  for (const x of [-58, -20, 21, 60]) { const z = laneAt(x), y = r.range(6.4, 9); p.next(); p.c([0.16, 0.09, 0.05]).box(x, z, 1.5, H + 1.2, y, y + 3, S.Wood); p.c(SOOT).box(x, z, 1.8, H + 1.4, y + 3, y + 3.3, S.Solid); p.lamp(x, z, 1.56, 1.2, y + 1, y + 2.1, AMBER); }
  // The arch, and over it the coin.
  p.next(); p.c([0.2, 0.12, 0.09]).box(0, Z - 7, ROW.passage + 0.3, 6.6, 6, 11, S.Brick); p.c(SOOT).box(0, Z - 7, ROW.passage + 0.6, 7, 11, 11.8, S.Solid); const C = ROW.coin; for (let i = 0; i < 15; i++) { const y = -C.r + (i * 2 * C.r) / 15, w = Math.sqrt(Math.max(0, C.r * C.r - (y + 0.5) ** 2)); p.c(GILT).box(0, Z - 1.2, w, 0.55, C.y + 2.6 + y, C.y + 2.6 + y + (2 * C.r) / 15 + 0.02, S.Metal); }
  for (const s of [-1, 1]) p.c([0.08, 0.075, 0.08]).box(s * 3, Z - 1.2, 0.35, 0.35, 11.8, 14, S.Metal);
}
export function alleyFit(P: Plan) { const p = over(P); const { Z } = ends(P.o); for (let x = -76; x <= 76; x += 19) { p.put('string', x, laneAt(x), 0.1, 0.1, 5, false, 1.57, ); } for (let i = 0; i < 22; i++) { const x = -74 + i * 7, s = i % 2 ? 1 : -1; if (Math.abs(x) < 9 || Math.abs(x + 37) < 5 || Math.abs(x - 38) < 5) continue; const k = (['crates', 'barrels', 'bin', 'barrels', 'crates', 'planter'] as const)[i % 6]!; p.try(k, x, laneAt(x) + s * 3.5, 0.9, 0.6, 1.1, true, 0, true); } for (const s of [-1, 1]) p.put('lamp', s * 3.6, Z - 1, 0.2, 0.35, 4.2, false, 0); }

// ---- Under the Hat
/** The brim is a roof over the whole yard. It is the largest hat on the planet, which has been raised with the owners. */
export const HAT = { x: 0, z: -6, brim: 41, crown: 24, under: 10.5, door: { x: 0, z: 18.3 } } as const;
export function hat(o: Block, r: Rng, _T: Taste) {
  const p = new Tint(o, r), { X, Z } = ends(o), h = HAT, FELT: Rgb = [0.034, 0.028, 0.04];
  p.next(); p.c([0.14, 0.05, 0.06]).drum(h.x, h.z, h.crown - 1, 0, h.under, S.Curtain); p.lamp(h.x, h.z, h.crown - 0.8, h.crown - 0.8, 0.2, 0.5, AMBER, 20);
  for (let i = 0; i < 14; i++) { const a = ((i + 0.5) / 14) * 6.2832, q = h.brim - 4; p.next(); p.c(GILT).drum(h.x + Math.sin(a) * q, h.z + Math.cos(a) * q, 0.55, 0, h.under, S.Metal, 0.8, 8); p.lamp(h.x + Math.sin(a) * q, h.z + Math.cos(a) * q, 0.72, 0.72, h.under - 1.5, h.under - 0.5, CREAM, 8); }
  // Brim, turned up at the edge; band; crown, a little wider at the top, a little battered.
  p.next(); /* The lining: red silk, drawn in towards the middle a step at a time, with a thread of light in every seam. */ for (let i = 0; i < 4; i++) { const R = h.brim - 1.6 - i * 4.2, y = h.under - i * 0.3; p.lamp(h.x, h.z, R, R, y - 0.16, y, i % 2 ? AMBER : PINK, 20); p.c(i % 2 ? [0.34, 0.03, 0.075] : [0.44, 0.05, 0.11]).drum(h.x, h.z, R - 0.42, y - 0.3, y, S.Solid, 1); } p.c(FELT).drum(h.x, h.z, h.brim - 1.4, h.under, h.under + 1, S.Solid, 1.05); p.drum(h.x, h.z, h.brim + 0.4, h.under + 1, h.under + 2, S.Solid, 1.03); p.lamp(h.x, h.z, h.brim + 1.5, h.brim + 1.5, h.under + 1.5, h.under + 1.85, AMBER, 20);
  p.c([0.3, 0.02, 0.05]).drum(h.x, h.z, h.crown + 0.5, h.under + 2, h.under + 9, S.Solid, 1); p.c(GILT).drum(h.x, h.z, h.crown + 0.8, h.under + 2, h.under + 2.6, S.Metal); p.drum(h.x, h.z, h.crown + 0.8, h.under + 9, h.under + 9.6, S.Metal);
  p.c(FELT).drum(h.x, h.z, h.crown, h.under + 9.6, h.under + 26, S.Solid, 1.02); p.drum(h.x, h.z, h.crown * 1.02, h.under + 26, h.under + 40, S.Solid, 1.09); p.lamp(h.x, h.z, h.crown * 1.115, h.crown * 1.115, h.under + 39.2, h.under + 39.7, VIOLET, 20); p.c([0.06, 0.05, 0.07]).drum(h.x, h.z, h.crown * 1.11, h.under + 39.7, h.under + 41, S.Solid, 0.97);
  // Somebody has put a card in the band.
  p.next(); p.c([0.8, 0.74, 0.6]).box(h.x + 9, h.z + h.crown + 0.5, 3.4, 0.3, h.under + 4, h.under + 15, S.Stone); p.lamp(h.x + 9, h.z + h.crown + 0.6, 1.1, 0.32, h.under + 8.2, h.under + 10.6, RED);
  // Round it, backs of houses, and two rows that look on to the yard.
  row(p, r, 'x', -X, X, -Z, 17, -1, 13, 27); row(p, r, 'z', -Z + 17, 22, -X, 16, -1, 12, 24); row(p, r, 'z', -Z + 17, 22, X, 16, 1, 12, 24); row(p, r, 'z', 30, Z, -X + 19, 19, 1, 12, 22); row(p, r, 'z', 30, Z, X - 19, 19, -1, 12, 22);
}
export function hatFit(P: Plan) { const p = over(P); for (let i = 0; i < 9; i++) { const a = -1.1 + i * 0.275; p.put('table', HAT.x + Math.sin(a) * 34, HAT.z + Math.cos(a) * 31, 1.1, 1.1, 0.8, false, a); } for (const s of [-1, 1]) { p.put('string', s * 30, 56, 14, 0.1, 5, false, 0); p.put('string', s * 30, 66, 14, 0.1, 5, false, 0); for (const z of [44, 58, 72]) p.put('lamp', s * 12, z, 0.2, 0.35, 4.2, false, s * 1.57); } p.try('crates', -40, 40, 1.1, 0.8, 1.5, true); p.try('barrels', 41, 42, 0.9, 0.7, 1, true); }

// ---- The Late Shift
export const LIGHT = { x: 0, z: 2, bar: 17, tall: 66, lamp: 70, door: { x: 0, z: 19.2 } } as const;
export function lighthouse(o: Block, r: Rng, _T: Taste) {
  const p = new Tint(o, r), { X, Z } = ends(o), L = LIGHT, n = 8, r0 = 9.4, r1 = 5.2, b0 = 8.4;
  // On its rock, which was brought in by lorry.
  p.next(); for (let i = 0; i < 11; i++) { const a = (i / 11) * 6.2832 + 0.3, q = L.bar + r.range(1, 4); if (Math.cos(a) > 0.55) continue; p.c([0.1, 0.095, 0.1]).add(L.x + Math.sin(a) * q, L.z + Math.cos(a) * q, r.range(3, 6), r.range(3, 6), 0, r.range(1.2, 4.6), 6, 0.55, S.Solid); }
  p.next(); p.c([0.2, 0.1, 0.07]).drum(L.x, L.z, L.bar, 0, 6.2, S.Brick); p.lamp(L.x, L.z, L.bar + 0.15, L.bar + 0.15, 5.2, 5.5, AMBER, 20); p.c(SOOT).drum(L.x, L.z, L.bar + 0.9, 6.2, 7, S.Solid); p.c([0.16, 0.1, 0.1]).drum(L.x, L.z, L.bar, 7, b0 + 1.4, S.Metal, 0.62);
  p.next(); for (let i = 0; i < n; i++) { const a = r0 + ((r1 - r0) * i) / n, b = r0 + ((r1 - r0) * (i + 1)) / n, y0 = b0 + ((L.tall - b0) * i) / n, y1 = b0 + ((L.tall - b0) * (i + 1)) / n; p.c(i % 2 ? [0.62, 0.55, 0.46] : [0.52, 0.03, 0.09]).drum(L.x, L.z, a, y0, y1, S.Stone, b / a); if (i) p.lamp(L.x, L.z, a + 0.08, a + 0.08, y0 - 0.12, y0 + 0.12, i % 2 ? PINK : AMBER, 20); }
  p.next(); p.c([0.1, 0.09, 0.1]).drum(L.x, L.z, r1 + 2.4, L.tall, L.tall + 0.8, S.Metal); p.lamp(L.x, L.z, r1 + 2.45, r1 + 2.45, L.tall + 0.25, L.tall + 0.5, PINK, 20); p.lamp(L.x, L.z, 2.2, 2.2, L.tall + 0.8, L.tall + 6, CREAM, 12); for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.2832; p.c([0.1, 0.09, 0.1]).drum(L.x + Math.sin(a) * 4, L.z + Math.cos(a) * 4, 0.18, L.tall + 0.8, L.tall + 6, S.Metal, 1, 6); } p.c([0.4, 0.03, 0.06]).drum(L.x, L.z, 5, L.tall + 6, L.tall + 6.6, S.Metal); p.dome(L.x, L.z, 4.4, L.tall + 6.6, S.Metal, 0.9, 4); p.c(GILT).mast(L.x, L.z, 0.3, L.tall + 10.4, L.tall + 15);
  // A quay that goes nowhere, warehouses, and a boat on bricks.
  p.next(); p.c([0.16, 0.12, 0.09]).box(-38, 46, 4.4, 12, 1.2, 3.6, S.Wood); p.box(-38, 59.5, 3, 1.6, 1.6, 4, S.Wood); p.c([0.5, 0.42, 0.34]).box(-38, 41, 3, 4, 3.6, 6.2, S.Wood); p.c([0.45, 0.04, 0.08]).drum(-38, 42, 0.9, 6.2, 9.4, S.Metal, 0.9, 10); for (const z of [38, 46, 54]) for (const s of [-1, 1]) p.c([0.2, 0.09, 0.07]).box(-38 + s * 2.6, z, 0.6, 0.6, 0, 1.2, S.Brick);
  for (let i = 0; i < 4; i++) { p.next(); const x = -X + 12 + i * 11, c = r.pick(BRICKS); if (x > -24) break; p.c(c).box(x, -32, 5.45, 24, 0, 11, S.Brick); p.c([0.07, 0.055, 0.06]).ridge(x, -32, 5.45, 24, 11, 15.5, S.Solid); }
  row(p, r, 'x', -X, X, -Z, 20, -1, 14, 28); row(p, r, 'z', -Z + 20, 24, X, 20, 1, 14, 32); row(p, r, 'z', 32, Z, X - 18, 18, -1, 12, 22); row(p, r, 'z', 32, Z, -X, 16, -1, 12, 24); for (let i = 0; i < 2; i++) { p.next(); p.c(r.pick(BRICKS)).box(41, -32 + i * 30, 9, 12, 0, 21 + i * 12, S.Punched); }
}
export function lightFit(P: Plan) { const p = over(P); for (const [x, z] of [[-9, 24], [10, 24.5], [-14, 29], [15, 30]] as const) p.put('table', x, z, 1.1, 1.1, 0.8, false, x); for (const s of [-1, 1]) for (const z of [36, 52, 68]) p.put('lamp', s * 9, z, 0.2, 0.35, 4.2, false, s * 1.57); for (const [x, z] of [[-28, 40], [-27, 52], [30, 42], [29, 58]] as const) p.try(x < 0 ? 'barrels' : 'crates', x, z, 1.1, 0.8, 1.4, true); p.put('string', 0, 46, 9, 0.1, 5.4, false, 0); p.put('string', 0, 60, 9, 0.1, 5.4, false, 0); }

// ---- The Hourglass
export const GLASS = { x: 0, z: -4, tall: 62, base: 3.4, rim: 23, waist: 4.2, door: { x: 0, z: 20.6 } } as const;
/** How wide the glass is so far up, 0 to 1. */
export const waist = (t: number) => { const u = Math.abs(t * 2 - 1); return GLASS.waist + (GLASS.rim - 3 - GLASS.waist) * Math.pow(u, 0.72) * (1 - 0.1 * u * u); };
export function hourglass(o: Block, r: Rng, _T: Taste) {
  const p = new Tint(o, r), { X, Z } = ends(o), G = GLASS, n = 18;
  p.next(); p.c([0.16, 0.1, 0.06]).drum(G.x, G.z, G.rim + 1.5, 0, G.base, S.Stone); p.lamp(G.x, G.z, G.rim + 1.6, G.rim + 1.6, G.base - 0.5, G.base - 0.2, AMBER, 20);
  const y = (i: number) => G.base + ((G.tall - G.base) * i) / n; for (let i = 0; i < n; i++) { const a = waist(i / n), b = waist((i + 1) / n), low = i < 6, high = i > 8 && i < 14; p.next(); p.c(low || high ? [1, 0.55, 0.2] : [0.3, 0.2, 0.26]).drum(G.x, G.z, a, y(i), y(i + 1) + 0.01, low || high ? S.Curtain : S.Crystal, b / a); if (i % 3 === 0 && i) p.lamp(G.x, G.z, a + 0.12, a + 0.12, y(i) - 0.1, y(i) + 0.14, i < 9 ? AMBER : PINK, 20); }
  // The sand, as one sees it from the street: a heap below, and what is left above.
  p.lamp(G.x, G.z, G.waist + 0.3, G.waist + 0.3, y(9) - 0.5, y(9) + 0.5, CREAM, 20);
  p.next(); p.c([0.2, 0.12, 0.07]).drum(G.x, G.z, G.rim + 1, G.tall, G.tall + 2.6, S.Stone); p.lamp(G.x, G.z, G.rim + 1.1, G.rim + 1.1, G.tall + 0.3, G.tall + 0.6, AMBER, 20); p.c(GILT).drum(G.x, G.z, G.rim - 4, G.tall + 2.6, G.tall + 4, S.Metal, 0.8); for (let i = 0; i < 6; i++) { const a = ((i + 0.5) / 6) * 6.2832, x = G.x + Math.sin(a) * (G.rim - 0.6), z = G.z + Math.cos(a) * (G.rim - 0.6); p.next(); p.c(GILT).drum(x, z, 0.75, G.base, G.tall, S.Metal, 1, 8); for (const q of [0.25, 0.5, 0.75]) p.drum(x, z, 1.25, G.tall * q - 0.6, G.tall * q + 0.6, S.Metal, 1, 8); }
  p.next(); p.c(SOOT).box(0, G.z + G.rim + 3, 5.4, 3.6, 4.2, 4.9, S.Metal); p.lamp(0, G.z + G.rim + 6.65, 5.3, 0.06, 4.35, 4.75, PINK); for (const s of [-1, 1]) p.c(GILT).drum(s * 4.6, G.z + G.rim + 5.8, 0.24, 0, 4.2, S.Metal, 1, 8);
  row(p, r, 'x', -X, X, -Z, 22, -1, 14, 30); row(p, r, 'z', -Z + 22, 20, -X, 19, -1, 12, 26); row(p, r, 'z', -Z + 22, 20, X, 19, 1, 12, 26); row(p, r, 'z', 28, Z, -X + 21, 21, 1, 12, 20); row(p, r, 'z', 28, Z, X - 21, 21, -1, 12, 20);
}
export function hourglassFit(P: Plan) { const p = over(P); for (const s of [-1, 1]) { for (const z of [34, 48, 62, 76]) p.put('lamp', s * 8, z, 0.2, 0.35, 4.2, false, s * 1.57); for (const z of [41, 55, 69]) { p.put('planter', s * 9, z, 1.5, 0.5, 0.6, false, 1.57); p.put('bench', s * 12, z, 1.1, 0.35, 0.5, false, -s * 1.57); } } }

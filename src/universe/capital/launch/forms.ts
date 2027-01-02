import type { Rgb } from '../../../core/math';
import { Pen, Skin } from '../../cityvol';
import type { PlotForm } from '../kit';

/** The five plots of the Launch Fields, as the city draws them, and the measures their places (game/capital/launch) go by. Metres of the `Place`: the street with the door is +z. */
const S = Skin, PALE: Rgb = [0.5, 0.48, 0.44], STONE: Rgb = [0.34, 0.33, 0.32], STEEL: Rgb = [0.2, 0.215, 0.235], DARK: Rgb = [0.05, 0.052, 0.06], RED: Rgb = [0.4, 0.035, 0.03], OCHRE: Rgb = [0.5, 0.29, 0.05], BRICK: Rgb = [0.27, 0.13, 0.085], BRASS: Rgb = [0.5, 0.33, 0.11], WARM: Rgb = [1.5, 1.05, 0.6], HOT: Rgb = [1.8, 0.3, 0.1];
/** Vols run the other way from a Place’s metres along z: turned over once, here. */
const turned = (f: PlotForm): PlotForm => (o, rng, T) => { const n = o.vols.length; o.lawn = false; f(o, rng, T); for (let i = n; i < o.vols.length; i++) o.vols[i]!.z = -o.vols[i]!.z; };

/** Departures: a nave with ribs outside it, two towers, and a door for a river. */
export const HALL = { hx: 30, z0: -72, z1: 30, top: 52, peak: 74, front: 34, door: { hx: 9, top: 24 }, tower: { x: 40, z: 26, h: 9, top: 128 }, board: { y: 36, w: 42, h: 10 } } as const;
export const terminal: PlotForm = turned((o, rng) => {
  const p = new Pen(o, rng), H = HALL, mid = (H.z0 + H.z1) / 2, hz = (H.z1 - H.z0) / 2; p.hue = STONE;
  p.box(0, mid, H.hx, hz, 0, H.top, S.Slab); p.hue = DARK; p.ridge(0, mid, H.hx + 0.6, hz + 0.6, H.top, H.peak, S.Metal); p.hue = WARM; p.box(0, mid, 0.7, hz - 2, H.peak - 1.2, H.peak + 0.5, S.Lamp);
  // Side aisles, and a rib between every two windows, leaning in as it goes up.
  p.hue = PALE; for (const s of [-1, 1]) { p.box(s * (H.hx + 8), mid, 8, hz - 4, 0, 17, S.Stone); p.hue = DARK; p.box(s * (H.hx + 8), mid, 8.8, hz - 3.4, 17, 18, S.Stone); p.hue = PALE; }
  for (let i = 0; i < 9; i++) { const z = H.z0 + 6 + i * 11.6; for (const s of [-1, 1]) { p.hue = PALE; p.box(s * (H.hx + 1.7), z, 2.4, 1.1, 0, H.top + 7, S.Stone, 0.72); p.box(s * (H.hx + 12.5), z, 4.6, 0.9, 0, 30, S.Stone, 0.3); p.hue = [1.2, 0.72, 0.34]; p.box(s * (H.hx + 4.2), z + 5.8, 0.12, 0.4, 20, H.top - 4, S.Lamp); } }
  // The front: a gable in steps round the door, with the board over it.
  p.next(); p.hue = PALE; for (const s of [-1, 1]) for (let i = 0; i < 3; i++) p.box(s * (H.door.hx + 3 + i * 5.4), H.z1 + 2.4 - i * 0.9, 2.9, 2.6, 0, H.top + 16 - i * 9, S.Stone); p.box(0, H.z1 + 1.8, H.door.hx + 0.4, 2, H.door.top, H.top + 14, S.Stone); p.hue = DARK; p.box(0, H.z1 + 3.4, H.board.w / 2 + 1, 1.4, H.board.y - 1, H.board.y + H.board.h + 1, S.Metal); p.hue = [1.3, 0.85, 0.45]; p.box(0, H.z1 + 0.9, H.door.hx, 0.2, 0, H.door.top - 0.6, S.Lamp);
  for (const s of [-1, 1]) { const t = H.tower; p.next(); p.hue = STONE; p.box(s * t.x, t.z, t.h, t.h, 0, 72, S.Punched); p.hue = PALE; p.box(s * t.x, t.z, t.h + 1, t.h + 1, 72, 74, S.Stone); p.hue = STONE; p.box(s * t.x, t.z, t.h - 1.6, t.h - 1.6, 74, t.top - 20, S.Slab); p.hue = PALE; p.box(s * t.x, t.z, t.h - 0.6, t.h - 0.6, t.top - 20, t.top - 18, S.Stone); p.hue = BRASS; p.box(s * t.x, t.z, t.h - 2.4, t.h - 2.4, t.top - 18, t.top + 14, S.Metal, 0.03); p.hue = WARM; p.box(s * t.x, t.z, t.h - 1.4, t.h - 1.4, t.top - 19.4, t.top - 18.8, S.Lamp); p.mast(s * t.x, t.z, 0.4, t.top + 12, t.top + 30); }
  // The signal box: a glass room on a stalk by the side of it, where the points are.
  p.next(); p.hue = STEEL; p.box(BOX.x, BOX.z, 1.8, 1.8, 0, BOX.y, S.Metal); p.hue = BRICK; p.box(BOX.x, BOX.z, 5, 4, BOX.y - 1, BOX.y, S.Brick);
});
export const BOX = { x: -66, z: 44, y: 9 } as const;

/** Gantry One. The ship itself is drawn by whoever keeps the timetable, since it is not always here. */
export const PAD = { x: 0, z: -22, r: 31, top: 3.2, tower: { x: -37, z: -22, h: 6.5, top: 196 }, arm: 118, crown: 190, lift: { x: -37, z: -12.6 }, trench: { hx: 11, z0: -84, z1: -52, top: 11 }, gallery: { x: 15.4, hx: 3, y: 0.5 }, fence: 34, masts: 66, hut: { x: 52, z: 52 } } as const;
export const gantry: PlotForm = turned((o, rng) => {
  const p = new Pen(o, rng), P = PAD, t = P.tower; p.hue = STONE;
  p.drum(P.x, P.z, P.r + 2, 0, 1.6, S.Stone, 1, 32); p.hue = [0.2, 0.19, 0.185]; p.drum(P.x, P.z, P.r, 1.6, P.top - 0.1, S.Stone, 1, 32);
  // The tower: four legs, a floor every so often, and a red bone up the middle of it.
  p.next(); for (const a of [-1, 1]) for (const b of [-1, 1]) { p.hue = STEEL; p.box(t.x + a * t.h, t.z + b * t.h, 0.8, 0.8, 0, t.top, S.Metal); } p.hue = RED; p.box(t.x - 2, t.z, 2.4, 3, 0, t.top + 5, S.Industrial); for (let y = 12; y < t.top; y += 15.2) { p.hue = STEEL; p.box(t.x, t.z, t.h + 1, t.h + 1, y, y + 0.7, S.Metal); p.hue = WARM; p.box(t.x, t.z, t.h + 1.1, t.h + 1.1, y + 0.16, y + 0.34, S.Lamp); }
  p.hue = DARK; p.box(t.x, t.z, t.h + 3, t.h + 3, 0, 5, S.Stone); p.hue = OCHRE; p.box(t.x + 1, t.z, 7.6, 2, t.top + 5, t.top + 9, S.Metal); p.box(t.x + 15, t.z, 16, 1, t.top + 6.4, t.top + 8, S.Metal); p.hue = STEEL; p.mast(t.x, t.z, 0.6, t.top + 9, t.top + 38);
  // Four masts for the lightning, which would rather have them than the ship.
  p.next(); for (const [x, z] of [[-P.masts, -74], [P.masts, -74], [-P.masts, 24], [P.masts, 24]] as const) { p.hue = STEEL; p.drum(x, z, 2, 0, 214, S.Metal, 0.25, 6); p.hue = HOT; p.drum(x, z, 0.9, 214, 216, S.Lamp, 1, 8); p.hue = [1.6, 1.5, 1.3]; for (const y of [46, 92, 138]) p.box(x, z, 2.6, 0.5, y, y + 1.1, S.Lamp); }
  // The tunnel the fire goes out by, and the gallery along it.
  p.next(); const q = P.trench, mz = (q.z0 + q.z1) / 2, hz = (q.z1 - q.z0) / 2; p.hue = [0.16, 0.15, 0.145]; p.box(-q.hx - 1, mz, 1, hz, 0, q.top, S.Stone); p.box(0, mz, q.hx + 2, hz, q.top, q.top + 2.4, S.Stone); p.box(q.hx + 0.6, mz, 0.5, hz, 3.4, q.top, S.Stone); p.box(q.hx + 0.6, mz, 0.5, hz, 0, 1.5, S.Stone);
  const g = P.gallery; p.box(g.x + g.hx + 0.5, mz, 0.5, hz, 0, 5.4, S.Stone); p.box(g.x, mz, g.hx + 1, hz, 5.4, 6.4, S.Stone); p.box(g.x, q.z1 - 0.4, g.hx + 0.6, 0.4, 0, 5.4, S.Stone);
  // What it drinks, and the hut that says when.
  for (let i = 0; i < 3; i++) { p.next(); p.hue = i === 1 ? PALE : [0.56, 0.55, 0.52]; const z = -58 + i * 21; p.drum(58, z, 7.4, 2, 15, S.Metal, 1, 18); p.dome(58, z, 7.4, 15, S.Metal, 0.55, 3, 18); p.hue = RED; p.drum(58, z, 7.6, 8, 9.2, S.Metal, 1, 18); p.hue = STEEL; p.drum(58, z, 6, 0, 2, S.Metal, 1, 8); } p.hue = STEEL; p.box(44, -37, 14, 0.5, 2.4, 3.2, S.Metal); p.box(50, -37, 0.5, 21, 2.4, 3.2, S.Metal);
  p.next(); p.hue = BRICK; p.box(P.hut.x, P.hut.z, 9, 6, 0, 4.4, S.Brick); p.hue = undefined; p.box(P.hut.x, P.hut.z, 7, 5, 4.4, 8.4, S.Curtain); p.hue = DARK; p.box(P.hut.x, P.hut.z, 8.4, 6.4, 8.4, 9, S.Metal);
  // Steps to stand on, for whoever came to look.
  p.hue = [0.3, 0.29, 0.28]; for (let i = 0; i < 4; i++) p.box(-16, 62 + i * 2.6, 36, 1.3, 0, 0.5 + i * 0.55, S.Stone); for (let i = 0; i < 4; i++) p.box(-16, 71.7 + i * 0.9, 36, 0.45, 0, 1.76 - i * 0.42, S.Stone);
});

/** The harbour: a pool, five berths on stalks over it, and a glass house for those who do not queue. */
export const QUAY = { pool: { z0: -76, z1: 12, hx: 74 }, berths: [[-52, -22, 30], [-26, -52, 46], [4, -28, 36], [32, -56, 58], [56, -24, 28]], r: 12.5, lounge: { x: -34, z: 44, hx: 34, hz: 13, t: 12 }, rim: 0.9 } as const;
export const harbour: PlotForm = turned((o, rng) => {
  const p = new Pen(o, rng), Q = QUAY, mz = (Q.pool.z0 + Q.pool.z1) / 2, hz = (Q.pool.z1 - Q.pool.z0) / 2; p.hue = undefined; p.box(0, mz, Q.pool.hx, hz, 0.1, 0.55, S.Water); p.hue = PALE; for (const s of [-1, 1]) { p.box(s * (Q.pool.hx + 1.4), mz, 1.4, hz + 2.8, 0, Q.rim, S.Stone); p.box(0, mz + s * (hz + 1.4), Q.pool.hx, 1.4, 0, Q.rim, S.Stone); }
  for (const [x, z, y] of Q.berths) { p.next(); p.hue = PALE; p.drum(x, z, 1.5, 0, y - 1.6, S.Stone, 1.5, 14); p.drum(x, z, Q.r * 0.34, y - 4, y - 0.9, S.Stone, 2.6, 24); p.drum(x, z, Q.r, y - 0.9, y, S.Stone, 1, 28); p.hue = [0.5, 1.2, 1.4]; p.drum(x, z, Q.r + 0.12, y - 0.62, y - 0.4, S.Lamp, 1, 28); p.hue = BRASS; p.drum(x, z, 2.3, 2, 2.6, S.Metal, 1, 14); }
  // A house of glass with a roof like a folded letter.
  const L = Q.lounge; p.next(); p.hue = PALE; p.box(L.x, L.z, L.hx + 2, L.hz + 2, 0, 1, S.Stone); p.hue = undefined; p.box(L.x, L.z, L.hx, L.hz, 1, L.t, S.Curtain); p.hue = PALE; p.box(L.x, L.z, L.hx + 4, L.hz + 4, L.t, L.t + 1, S.Stone); p.box(L.x - 9, L.z - 3, L.hx * 0.6, L.hz * 0.8, L.t + 1, L.t + 6.5, S.Curtain); p.hue = BRASS; p.box(L.x - 9, L.z - 3, L.hx * 0.6 + 3, L.hz * 0.8 + 3, L.t + 6.5, L.t + 7.1, S.Metal); p.hue = [1.3, 0.9, 0.5]; p.box(L.x, L.z + L.hz + 2.2, L.hx + 3, 0.15, L.t + 0.2, L.t + 0.5, S.Lamp);
  p.next(); p.hue = STONE; p.box(54, 58, 15, 11, 0, 20, S.Ribbon); p.hue = PALE; p.box(54, 58, 16, 12, 20, 21, S.Stone); p.hue = undefined; p.drum(54, 58, 5, 21, 38, S.Curtain, 0.8, 16); p.hue = PALE; p.drum(54, 58, 7, 38, 39.4, S.Stone, 1, 20);
  p.hue = undefined; for (const [x, z, a, b] of [[12, 70, 1.4, 12], [24, 50, 8, 1.2], [-74, 62, 6, 1.2]] as const) p.box(x, z, a, b, 0, 1.5, S.Hedge);
});

/** The cargo yard: rows of boxes with lanes between, two cranes over them, and a shed for what nobody came back for. */
export const YARD = { rows: [[-58, -40], [-20, -40], [18, -40], [56, -40], [-58, 4], [-20, 4], [18, 4], [56, 4]], hx: 13, hz: 12, cranes: [-40, 2], rail: 81.2, shed: { x: -44, z: 54, hx: 24, hz: 10, t: 9 }, loop: [[-75.5, 27], [-75.5, -62], [75, -62], [75, 27], [37, 27], [37, -18], [-1, -18], [-1, 27]], start: { x: -22, z: 27 } } as const;
export const CANS: readonly Rgb[] = [[0.3, 0.07, 0.04], [0.07, 0.16, 0.2], [0.45, 0.27, 0.06], [0.2, 0.22, 0.2], [0.1, 0.18, 0.1], [0.42, 0.4, 0.36]];
export const yard: PlotForm = turned((o, rng) => {
  const p = new Pen(o, rng), Y = YARD; for (const [x, z] of Y.rows) { p.next(); for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) { const n = rng.int(2, 5); for (let k = 0; k < n; k++) { p.hue = CANS[rng.int(0, CANS.length - 1)]!; p.box(x + (j ? 6.6 : -6.6) + rng.range(-0.2, 0.2), z - 8 + i * 8 + rng.range(-0.25, 0.25), 6.1, 2.7, k * 3, k * 3 + 2.86, S.Metal); } } }
  for (const z of Y.cranes) { p.next(); p.hue = OCHRE; for (const s of [-1, 1]) { for (const e of [-1, 1]) p.box(s * Y.rail, z + e * 7, 0.7, 0.7, 0, 30, S.Metal); p.box(s * Y.rail, z, 0.9, 8, 1, 2.4, S.Metal); } p.box(0, z - 2.2, Y.rail + 1.6, 0.7, 30, 33, S.Metal); p.box(0, z + 2.2, Y.rail + 1.6, 0.7, 30, 33, S.Metal); p.hue = HOT; for (const s of [-1, 1]) p.drum(s * (Y.rail + 1), z, 0.5, 33, 34.2, S.Lamp, 1, 8); p.hue = [1.6, 1.5, 1.25]; for (let i = -3; i <= 3; i++) p.box(i * 22, z, 1.4, 1.2, 29.5, 29.9, S.Lamp); }
  const s = Y.shed; p.next(); p.hue = BRICK; p.box(s.x, s.z - s.hz + 0.5, s.hx, 0.5, 0, s.t, S.Brick); for (const e of [-1, 1]) p.box(s.x + e * (s.hx - 0.5), s.z, 0.5, s.hz, 0, s.t, S.Brick); p.hue = STEEL; p.ridge(s.x, s.z, s.hx + 1.4, s.hz + 1.4, s.t, s.t + 5, S.Metal, 0.3); p.hue = WARM; p.box(s.x, s.z - 2, s.hx - 3, 0.25, s.t - 0.5, s.t - 0.2, S.Lamp);
  p.next(); p.hue = STEEL; p.box(70, 62, 8, 8, 0, 11, S.Industrial); p.hue = undefined; p.box(70, 62, 6, 6, 11, 17, S.Curtain); p.hue = DARK; p.box(70, 62, 7, 7, 17, 17.8, S.Metal);
});

/** The street of farewells: two rows of houses with stalls under them, a museum across the end, and the letters office that has no sign. */
export const STREET = { hx: 15, rows: [[-48, 20, 30, 24], [-50, 24, 4, 31], [-46, 18, -22, 20], [48, 20, 30, 27], [50, 24, 4, 19], [46, 18, -22, 33]], museum: { x: 0, z: -62, hx: 34, hz: 18, t: 18 }, office: { x: 62, z: -60, hx: 14, hz: 18 }, arch: { z: 74 } } as const;
export const farewell: PlotForm = turned((o, rng) => {
  const p = new Pen(o, rng), F = STREET, W: Rgb[] = [[0.5, 0.33, 0.2], [0.42, 0.18, 0.12], [0.52, 0.45, 0.33], [0.36, 0.38, 0.36], [0.5, 0.27, 0.16], [0.44, 0.4, 0.3]];
  F.rows.forEach(([x, , z, t], i) => { const s = Math.sign(x), hx = 64 - 20 - 0, w = (84 - 22) / 2; void hx; p.next(); p.hue = W[i]; p.box(s * (22 + w), z, w, 12.4, 4.6, t, S.Punched); p.hue = STONE; p.box(s * (22 + w + 3), z, w - 3, 12.4, 0, 4.6, S.Shop); p.hue = [W[i]![0] * 0.6, W[i]![1] * 0.6, W[i]![2] * 0.6]; p.ridge(s * (22 + w), z, w + 0.8, 13, t, t + 5 + (i % 2) * 2, S.Tiled, 0.3); for (let k = 0; k < 4; k++) { p.hue = PALE; p.box(s * 23, z - 10 + k * 6.6, 0.45, 0.45, 0, 4.6, S.Stone); } p.hue = BRICK; p.box(s * (34 + (i % 3) * 9), z + 4, 1.1, 1.1, t, t + 9, S.Brick); });
  const m = F.museum; p.next(); p.hue = PALE; p.box(m.x, m.z, m.hx, m.hz, 0, 1.2, S.Stone); p.box(m.x, m.z - 2, m.hx - 3, m.hz - 4, 1.2, m.t, S.Stone); for (let i = 0; i < 8; i++) p.drum(-27 + i * 7.72, m.z + m.hz - 3.4, 1, 1.2, m.t - 2, S.Stone, 0.86, 14); p.box(m.x, m.z + m.hz - 4.4, m.hx - 1, 3.6, m.t - 2, m.t + 0.6, S.Stone); p.ridge(m.x, m.z, m.hx - 1, m.hz - 1, m.t + 0.6, m.t + 8, S.Tiled, 0.5); p.hue = BRASS; p.dome(m.x, m.z - 4, 8, m.t + 5, S.Metal, 0.8, 4, 20);
  const q = F.office; p.next(); p.hue = [0.3, 0.3, 0.29]; p.box(q.x, q.z, q.hx, q.hz, 0, 13, S.Punched); p.hue = DARK; p.box(q.x, q.z, q.hx + 0.6, q.hz + 0.6, 13, 13.7, S.Stone);
  p.next(); p.hue = STEEL; for (const s of [-1, 1]) p.box(s * 17, F.arch.z, 0.7, 0.7, 0, 9, S.Metal); p.box(0, F.arch.z, 17.6, 0.35, 8.4, 9, S.Metal);
});

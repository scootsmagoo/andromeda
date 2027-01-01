import type { Rgb } from '../../../core/math';
import { Pen, Skin } from '../../cityvol';
import type { PlotForm } from '../kit';

/** The five plots of the Motor Mile, as the city draws them, and the measures their places (game/capital/motor) are laid out by. Block metres; the street with the door is +z. */
const S = Skin, PALE: Rgb = [0.62, 0.6, 0.55], CREAM: Rgb = [0.7, 0.62, 0.48], STEEL: Rgb = [0.2, 0.215, 0.23], DARK: Rgb = [0.055, 0.058, 0.065], BRICK: Rgb = [0.25, 0.1, 0.065], RUST: Rgb = [0.24, 0.1, 0.045], OCHRE: Rgb = [0.5, 0.3, 0.05], RED: Rgb = [0.45, 0.04, 0.03];

/** A block's vols run the other way from the metres of the `Place` on it along z (its streets make a left-handed pair on this face), so what is laid out in the latter is turned over here, once. */
const turned = (f: PlotForm): PlotForm => (o, rng, T) => { const n = o.vols.length; o.lawn = false; f(o, rng, T); for (let i = n; i < o.vols.length; i++) o.vols[i]!.z = -o.vols[i]!.z; };

/** Camber and Daughters: a round hall open to the street under a roof like a hat, and a tower of cars behind it. */
export const SHOW = { hall: { x: 16, z: 22, r: 36, top: 10.6 }, tower: { x: -50, z: -30, r: 17, core: 6.2, first: 9, step: 4.7, floors: 17 }, office: { x: 22, z: -32, hx: 40, hz: 10, t: 17 } } as const;
export const towerTop = SHOW.tower.first + SHOW.tower.step * SHOW.tower.floors;
export const showroom: PlotForm = turned((o, rng) => {
  const p = new Pen(o, rng), { hall: h, tower: t, office: f } = SHOW; p.hue = PALE;
  // The roof: a brim, a lit ceiling under it, and a crown with a glass drum.
  p.drum(h.x, h.z, h.r, h.top + 0.5, h.top + 1.7, S.Stone, 1.02); p.hue = [1.25, 1.08, 0.82]; p.drum(h.x, h.z, h.r - 2.4, h.top + 0.25, h.top + 0.5, S.Lamp); p.hue = [1.5, 0.62, 0.16]; p.drum(h.x, h.z, h.r + 0.35, h.top + 0.95, h.top + 1.25, S.Lamp, 1.02); p.hue = undefined; p.drum(h.x, h.z, h.r * 0.56, h.top + 1.7, h.top + 5.2, S.Curtain); p.hue = PALE; p.drum(h.x, h.z, h.r * 0.68, h.top + 5.2, h.top + 6.1, S.Stone); p.drum(h.x, h.z, h.r * 0.3, h.top + 6.1, h.top + 8.6, S.Stone, 0.3);
  for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2 + 0.2618, x = h.x + Math.sin(a) * (h.r - 3.4), z = h.z + Math.cos(a) * (h.r - 3.4); p.drum(x, z, 0.45, 0, h.top + 0.6, S.Stone, 1.35, 8); }
  // The office across the back, and the workshop with its saw teeth.
  p.next(); p.hue = undefined; p.box(f.x, f.z, f.hx, f.hz, 0, f.t, S.Curtain); p.hue = PALE; p.box(f.x, f.z, f.hx + 1, f.hz + 1, f.t, f.t + 1.2, S.Stone); p.next(); p.hue = CREAM; p.box(28, -62, 48, 17, 0, 9, S.Brick); p.hue = STEEL; for (let i = 0; i < 6; i++) p.box(-12 + i * 16, -62, 7.6, 17, 9, 13.5, S.Metal, 0.35);
  // The tower: a stalk, a stack of open plates, and a car on every one of them.
  p.next(); p.hue = PALE; p.drum(t.x, t.z, t.r + 3, 0, 1, S.Stone); p.hue = DARK; p.drum(t.x, t.z, t.core, 0, towerTop + 6, S.Metal, 1, 12); p.hue = undefined; p.drum(t.x, t.z, t.r - 2, 1, t.first - 1.2, S.Curtain);
  for (let i = 0; i <= t.floors; i++) { const y = t.first + i * t.step, r = t.r + Math.sin(i * 0.62) * 1.6; p.hue = PALE; p.drum(t.x, t.z, r, y - 0.55, y, S.Stone); p.hue = i % 3 ? [0.9, 0.75, 0.5] : [1.6, 0.62, 0.14]; p.drum(t.x, t.z, r * 0.6, y - 0.72, y - 0.55, S.Lamp); }
  p.hue = [1.8, 0.7, 0.16]; p.drum(t.x, t.z, t.core + 0.4, towerTop + 6, towerTop + 7.2, S.Lamp); p.hue = STEEL; p.mast(t.x, t.z, 0.9, towerTop + 7, towerTop + 30);
  // The rail of a lift that goes up the outside, for whoever wants to see all of it from the top.
  p.hue = STEEL; p.box(t.x, t.z + t.r + 4.6, 0.7, 0.5, 0, towerTop + 5, S.Metal); p.hue = [1.5, 0.6, 0.15]; p.box(t.x, t.z + t.r + 5.2, 0.12, 0.1, 4, towerTop + 4, S.Lamp);
  // By the street, something to be seen from three streets away.
  p.next(); p.hue = RED; p.box(-64, 66, 1.2, 4.6, 0, 24, S.Stone); p.hue = PALE; p.box(-64, 66, 3.2, 5.6, 0, 1.2, S.Stone);
});

/** The Quarry Street Loop: a stand over the start, a row of pits behind it, and a tower for whoever shouts. */
export const LOOP = { stand: { x: 0, z0: 60, tiers: 9, deep: 2.6, rise: 1.35, hx: 50 }, roof: 25, tower: { x: 66, z: 40, top: 46 }, pits: { z: -26, hz: 9, n: 8, wide: 15, top: 7 }, kiosk: { x: -66, z: 62 } } as const;
export const circuit: PlotForm = turned((o, rng) => {
  const p = new Pen(o, rng), { stand: s, roof, tower: t, pits: q } = LOOP, back = s.z0 - s.tiers * s.deep; p.hue = [0.32, 0.31, 0.29];
  for (let i = 0; i < s.tiers; i++) { p.hue = i % 2 ? [0.3, 0.29, 0.28] : RED; p.box(s.x, s.z0 - (i + 0.5) * s.deep, s.hx, s.deep / 2 + 0.02, 0, 1.3 + i * s.rise, S.Stone); }
  p.hue = [0.3, 0.29, 0.28]; p.box(s.x, back - 1, s.hx, 1, 0, 17, S.Stone); for (let i = 0; i < 7; i++) { const x = s.x + (i - 3) * (s.hx / 3.1); p.hue = STEEL; p.box(x, back - 2.6, 0.7, 1.4, 0, roof + 3, S.Metal); p.box(x, s.z0 - s.tiers * s.deep * 0.45, 0.35, 14, roof - 0.6, roof, S.Metal); }
  p.hue = OCHRE; p.box(s.x, s.z0 - 11, s.hx + 4, 7, roof, roof + 0.7, S.Metal); p.box(s.x, s.z0 - 23, s.hx + 4, 5.2, roof + 0.7, roof + 1.4, S.Metal); p.hue = [1.5, 1.3, 1]; p.box(s.x, s.z0 - 4.6, s.hx + 3.4, 0.4, roof - 0.35, roof, S.Lamp);
  p.next(); p.hue = STEEL; p.drum(t.x, t.z, 3.4, 0, t.top, S.Metal, 0.7, 12); p.hue = undefined; p.drum(t.x, t.z, 8, t.top, t.top + 5, S.Curtain, 1.25); p.hue = RED; p.drum(t.x, t.z, 11, t.top + 5, t.top + 6.2, S.Stone); p.drum(t.x, t.z, 7, t.top + 6.2, t.top + 8.6, S.Stone, 0.3); p.hue = STEEL; p.mast(t.x, t.z, 0.5, t.top + 8.6, t.top + 24); p.hue = [1.7, 0.3, 0.1]; p.drum(t.x, t.z, 11.2, t.top + 5.4, t.top + 5.8, S.Lamp);
  // Eight bays with their doors up.
  p.next(); for (let i = 0; i <= q.n; i++) { p.hue = CREAM; p.box((i - q.n / 2) * q.wide, q.z, 0.35, q.hz, 0, q.top, S.Stone); } p.hue = BRICK; p.box(0, q.z - q.hz + 0.4, (q.n * q.wide) / 2, 0.4, 0, q.top, S.Stone); p.hue = STEEL; p.box(0, q.z, (q.n * q.wide) / 2 + 1, q.hz + 1.6, q.top, q.top + 1, S.Metal); p.hue = [1.3, 1.1, 0.8]; for (let i = 0; i < q.n; i++) p.box((i - q.n / 2 + 0.5) * q.wide, q.z, 5, 0.3, q.top - 0.3, q.top, S.Lamp); p.hue = undefined; p.box(0, q.z - 6, 46, 6, q.top + 1, q.top + 8, S.Ribbon); p.hue = STEEL; p.box(0, q.z - 6, 47, 7, q.top + 8, q.top + 8.8, S.Metal);
  for (const [x, z] of [[-74, 74], [74, 74], [-74, -6], [74, -6]] as const) { p.hue = STEEL; p.drum(x, z, 0.7, 0, 38, S.Metal, 0.5, 8); p.box(x, z, 3.6, 0.7, 35, 40, S.Metal); p.hue = [2, 1.9, 1.6]; for (const e of [-1, 1]) p.box(x, z + e * 0.8, 3.1, 0.12, 35.6, 39.4, S.Lamp); }
  p.next(); p.hue = BRICK; p.box(-40, -64, 36, 15, 0, 15, S.Brick); p.box(30, -62, 26, 17, 0, 22, S.Industrial); p.drum(64, -64, 11, 0, 27, S.Metal, 1, 20); p.hue = RUST; p.drum(64, -64, 11.3, 9, 9.8, S.Metal); p.drum(64, -64, 11.3, 18, 18.8, S.Metal);
});

/** The Straightline Works: one hall a street long, its front open, a line of half-tracks going through it. */
export const WORKS = { hall: { x0: -78, x1: 78, z0: -34, z1: 16, t: 17 }, belt: { z: -10, y: 0.5, x0: -70, x1: 70 }, walk: { z: 4.5 }, gate: { x: 0, z: 70 }, pad: { x: 46, z: 48 } } as const;
export const works: PlotForm = turned((o, rng) => {
  const p = new Pen(o, rng), { hall: h } = WORKS, mid = (h.z0 + h.z1) / 2, hz = (h.z1 - h.z0) / 2; p.hue = BRICK; p.box(0, h.z0 + 0.6, 78, 0.6, 0, h.t, S.Brick); for (const s of [-1, 1]) p.box(s * 77.4, mid - 9, 0.6, hz - 9, 0, h.t, S.Brick);
  for (let i = 0; i <= 8; i++) for (const z of [h.z1 - 1, -19]) { p.hue = STEEL; p.box(-76 + i * 19, z, 0.5, 0.7, 0, h.t, S.Metal); } p.hue = STEEL; p.box(0, h.z1 - 1, 78, 0.9, h.t - 2.4, h.t, S.Metal); p.box(0, mid, 78.6, hz + 0.6, h.t, h.t + 0.8, S.Metal);
  for (let i = 0; i < 9; i++) { p.hue = i % 2 ? [0.16, 0.17, 0.18] : [0.2, 0.2, 0.2]; p.box(-69.3 + i * 17.33, mid, 8.3, hz, h.t + 0.8, h.t + 7.4, S.Metal, 0.3); } p.hue = [1.2, 1.1, 0.95]; for (const z of [-28, 8]) p.box(0, z, 74, 0.35, h.t - 0.4, h.t, S.Lamp);
  // Three chimneys, dead straight, by order; and an office that looks down on all of it.
  for (let i = 0; i < 3; i++) { p.next(); const x = -58 + i * 26; p.hue = DARK; p.box(x, -62, 5.4, 5.4, 0, 9, S.Stone); p.hue = BRICK; p.drum(x, -62, 4, 9, 88, S.Brick, 0.8); p.hue = RED; p.drum(x, -62, 3.9, 72, 75, S.Stone, 1, 20); p.drum(x, -62, 3.9, 79, 82, S.Stone, 1, 20); }
  p.next(); p.hue = undefined; p.box(46, -62, 28, 17, 0, 34, S.Industrial); p.hue = DARK; p.box(46, -62, 15, 12, 34, 52, S.Punched); p.box(46, -62, 16.4, 13.4, 52, 54, S.Stone); p.hue = [1.6, 0.16, 0.08]; p.box(46, -48.4, 15, 0.2, 50, 51, S.Lamp);
  p.next(); p.hue = DARK; for (const s of [-1, 1]) { p.box(s * 12, 74, 2, 2, 0, 11, S.Stone); p.box(s * 47, 76, 33, 0.5, 0, 2.6, S.Stone); } p.box(0, 74, 14, 1.2, 9.4, 11, S.Stone); p.hue = [1.5, 0.14, 0.07]; p.box(0, 75.3, 11, 0.1, 9.7, 9.95, S.Lamp);
  p.hue = [0.22, 0.22, 0.22]; p.drum(WORKS.pad.x, WORKS.pad.z, 13, 0, 0.5, S.Stone);
});

/** Grandfather's: everything anybody has ever driven into anything, in piles, under a crane. */
export const YARD = { crane: { x: -6, z: -14, top: 52 }, heaps: [[-52, -48, 24, 15], [-58, 4, 18, 11], [44, -56, 27, 18], [60, -4, 17, 12], [6, -66, 19, 10], [-50, 46, 14, 7]], press: { x: 32, z: 26 }, shed: { x: -2, z: 52 } } as const;
export const scrapyard: PlotForm = turned((o, rng) => {
  const p = new Pen(o, rng), { crane: k } = YARD; /* Only the hearts of them: the cars are piled round these by whoever draws the yard. */ for (const [x, z, r, t] of YARD.heaps) { p.next(); p.hue = [0.1, 0.045, 0.03]; p.box(x, z, r - 3.1, r * 0.56 - 1.6, 0, t * 0.62, S.Metal); }
  p.next(); p.hue = OCHRE; p.box(k.x, k.z, 4, 4, 0, 2.4, S.Stone); for (const a of [-1, 1]) for (const b of [-1, 1]) p.box(k.x + a * 1.9, k.z + b * 1.9, 0.28, 0.28, 2.4, k.top, S.Metal); for (let y = 6; y < k.top; y += 5.2) p.box(k.x, k.z, 2.1, 2.1, y, y + 0.35, S.Metal); p.box(k.x, k.z, 3, 3, k.top, k.top + 4, S.Metal); p.drum(k.x, k.z, 1.4, k.top + 4, k.top + 13, S.Metal, 0.3, 4);
  // What is left of a freighter: its ribs make a better gate than a gate would.
  p.next(); for (let i = 0; i < 5; i++) for (const s of [-1, 1]) { const z = 72 - i * 5; p.hue = RUST; p.box(s * (19 - i * 0.7) + 24, z, 0.8, 1, 0, 15 - i * 1.3, S.Metal, 0.7); if (i % 2 === 0) p.box(24, z, 19 - i * 0.7, 0.7, 14 - i * 1.3, 15 - i * 1.3, S.Metal); }
  p.next(); p.hue = STEEL; const q = YARD.press; for (const s of [-1, 1]) p.box(q.x + s * 6, q.z, 1, 4.4, 0, 13, S.Metal); p.box(q.x, q.z, 7.4, 4.8, 13, 17, S.Metal); p.hue = OCHRE; p.box(q.x, q.z, 5, 4, 0, 1, S.Stone); p.next(); p.hue = BRICK; p.box(YARD.shed.x - 12, YARD.shed.z, 11, 6, 0, 4.6, S.Industrial); p.hue = RUST; p.ridge(YARD.shed.x - 12, YARD.shed.z, 12, 7, 4.6, 7.6, S.Metal);
  p.hue = [0.3, 0.2, 0.12]; for (const [x, z, a, b] of [[0, -82.6, 83, 0.6], [-82.6, 0, 0.6, 82], [82.6, 0, 0.6, 82], [-54, 82.6, 28, 0.6], [66, 82.6, 17, 0.6]] as const) p.box(x, z, a, b, 0, 3.4, S.Metal);
});

/** Under the old viaduct: seven arches, each somebody's livelihood. Trains gave it up; nobody else has. */
export const ARCH = { z: 4, hz: 9, top: 17, wide: 23, n: 7, deck: 20 } as const;
export const archX = (i: number) => (i - (ARCH.n - 1) / 2) * ARCH.wide;
export const viaduct: PlotForm = turned((o, rng) => {
  const p = new Pen(o, rng), A = ARCH; p.hue = BRICK; for (let i = 0; i <= A.n; i++) { const x = Math.max(-81, Math.min(81, archX(i) - A.wide / 2)); p.box(x, A.z, 2.1, A.hz, 0, 9, S.Stone); for (let k = 0; k < 4; k++) p.box(x, A.z, 2.1 + 1.3 * k * k * 0.55 + 0.7, A.hz, 9 + k * 2, 11 + k * 2, S.Stone); p.hue = CREAM; p.box(x, A.z, 2.5, A.hz + 0.4, 8.6, 9.2, S.Stone); p.hue = BRICK; }
  p.box(0, A.z, 84, A.hz, A.top, A.deck, S.Stone); p.hue = CREAM; p.box(0, A.z, 84, A.hz + 0.7, A.deck, A.deck + 0.7, S.Stone); for (const s of [-1, 1]) p.box(0, A.z + s * (A.hz + 0.2), 84, 0.4, A.deck + 0.7, A.deck + 2, S.Stone); p.hue = [0.16, 0.08, 0.05]; for (const s of [-1, 1]) p.box(s * 47.7, A.z - A.hz + 0.5, 36.2, 0.5, 0, A.top, S.Stone);
  // On top, a town of its own: sheds, a tank, washing and a tree in a wagon.
  p.next(); for (let i = 0; i < 7; i++) { const x = -70 + i * 23 + ((o.key >>> i) & 3), w = 4 + ((o.key >>> (i * 2)) & 3); p.hue = [RUST, CREAM, STEEL, OCHRE, BRICK, PALE, [0.1, 0.25, 0.27] as Rgb][i]; p.box(x, A.z - 2, w, 4, A.deck + 0.7, A.deck + 4.5 + (i % 3) * 2.6, S.Industrial); p.hue = STEEL; p.ridge(x, A.z - 2, w + 0.6, 4.6, A.deck + 4.5 + (i % 3) * 2.6, A.deck + 6.4 + (i % 3) * 2.6, S.Metal); }
  p.next(); p.hue = STEEL; for (const a of [-1, 1]) for (const b of [-1, 1]) p.box(58 + a * 2.6, A.z + b * 2.6, 0.25, 0.25, A.deck, A.deck + 13, S.Metal); p.hue = OCHRE; p.drum(58, A.z, 4.6, A.deck + 13, A.deck + 20, S.Metal); p.drum(58, A.z, 4.9, A.deck + 20, A.deck + 23, S.Metal, 0.1);
  // Behind: terraces climbing away, and a gasholder as big as a circus.
  p.next(); p.hue = STEEL; p.drum(-46, -52, 25, 0, 24, S.Metal); p.hue = RUST; for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.2832; p.box(-46 + Math.sin(a) * 26.4, -52 + Math.cos(a) * 26.4, 0.5, 0.5, 0, 36, S.Metal); } for (const y of [18, 35]) { p.hue = RUST; for (let i = 0; i < 12; i++) { const a = ((i + 0.5) / 12) * 6.2832, c = Math.abs(Math.sin(a)) > 0.7; p.box(-46 + Math.sin(a) * 25.6, -52 + Math.cos(a) * 25.6, c ? 0.4 : 6.6, c ? 6.6 : 0.4, y, y + 0.7, S.Metal); } }
  p.next(); p.hue = undefined; for (let i = 0; i < 4; i++) p.box(14 + i * 18, -56, 8, 18 - i, 0, 21 + i * 8, S.Brick); p.hue = BRICK; p.drum(27, -27, 2.2, 0, 56, S.Brick, 0.7);
});

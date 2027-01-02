import type { Rgb } from '../../../core/math';
import { Pen, Skin } from '../../cityvol';
import type { Plan } from '../../streetplan';
import type { PlotForm } from '../kit';

/**
 * The four buildings of the Heights, and where the floors are that one can stand on. Everything here is in the patch's metres, as the places built
 * on them are (+z is the street with the door); `over` turns it round for the block. What is glass, water, lamps or people is drawn close to, by
 * game/capital/heights and render/capital/heights-*.ts, from these numbers.
 */
const S = Skin, CREAM: Rgb = [0.66, 0.6, 0.5], ROSE: Rgb = [0.5, 0.3, 0.24], BRASS: Rgb = [0.55, 0.36, 0.12], DARK: Rgb = [0.09, 0.1, 0.11], SHELL: Rgb = [0.72, 0.7, 0.65], LAMP: Rgb = [1.6, 1.05, 0.5], GLASS: Rgb = [0.12, 0.2, 0.22];

// ---- The Upright: two towers that do not touch, and the evening held up between them
export const UP = {
  Y: 262, A: { x: -40, z: -20, r: 27, t: 12.5, dome: 19.5 }, B: { x: 39, z: -26, hx: 20, hz: 19, t: 11 }, bridge: { z: -22, hw: 2.6 }, pool: { x: 39, z: 5.5, hx: 9, hz: 12.5 },
  hall: { z: 17, hx: 45, hz: 21, t: 15 }, suite: { x: -40, y: 200, z: 1.5, hx: 7, hz: 6.2 }, fin: 352,
} as const;
const hotel: PlotForm = (o, rng) => {
  const p = new Pen(o, rng), { Y, A, B, hall: H, pool: Q, suite: U } = UP; p.hue = SHELL; p.box(0, 14, 52, 32, 0, 0.5, S.Stone);
  p.next(); p.hue = CREAM; p.box(0, H.z, H.hx, H.hz, 0.5, H.t - 2, S.Stone); p.hue = BRASS; p.box(0, H.z, H.hx + 0.8, H.hz + 0.8, H.t - 2, H.t - 1.2, S.Metal); p.hue = CREAM; p.box(0, H.z, H.hx, H.hz, H.t - 1.2, H.t, S.Stone); p.hue = undefined; p.box(0, H.z + 2, H.hx - 4, H.hz - 6, H.t, H.t + 0.8, S.Green); p.hue = [0.06, 0.13, 0.04]; for (const x of [-34, -22, -8, 8, 22, 34]) p.dome(x, H.z + 6, 3.6, H.t + 1.4, S.Crown, 1.15, 3, 8);
  // The porch: six thin columns and a lid with light under it.
  p.next(); p.hue = CREAM; for (const x of [-15, -9, -4.4, 4.4, 9, 15]) p.drum(x, 46, 0.55, 0.5, 11, S.Stone, 0.9, 8); p.hue = BRASS; p.box(0, 43, 17.5, 5.4, 11, 11.9, S.Metal);
  // A: round, fluted, and wider at the top than anybody thinks wise.
  p.next(); p.hue = CREAM; p.drum(A.x, A.z, A.t, 0.5, Y - 24, S.Ribbon, 0.94); for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.2832; if (Math.abs(a - Math.PI / 2) < 0.3) continue; p.hue = SHELL; p.drum(A.x + Math.cos(a) * (A.t + 0.2), A.z + Math.sin(a) * (A.t + 0.2), 0.7, 0.5, Y - 24, S.Stone, 0.95, 6); }
  p.next(); p.hue = SHELL; p.drum(A.x, A.z, A.t + 0.6, Y - 24, Y - 9, S.Stone, 1.35); p.drum(A.x, A.z, 17.6, Y - 9, Y - 3.4, S.Stone, 1.4); p.hue = BRASS; p.drum(A.x, A.z, A.r, Y - 3.4, Y - 2, S.Metal); p.hue = LAMP; p.drum(A.x, A.z, A.r - 0.7, Y - 2, Y - 1.4, S.Lamp); p.hue = SHELL; p.drum(A.x, A.z, A.r, Y - 1.4, Y, S.Stone);
  // B: a slab, its lid, and a blade up the back of it which is the highest thing in the ward, and straight, since somebody came to look.
  p.next(); p.hue = ROSE; p.box(B.x, B.z, B.t, 14, 0.5, Y - 14, S.Curtain); p.hue = SHELL; for (const s of [-1, 1]) p.box(B.x + s * (B.t + 0.3), B.z, 0.9, 14.6, 0.5, Y - 14, S.Stone); p.next(); p.hue = SHELL; p.box(B.x, B.z, B.t + 1.5, 15, Y - 14, Y - 3.4, S.Stone, 1.28); p.hue = BRASS; p.box(B.x, B.z, B.hx, B.hz, Y - 3.4, Y - 2, S.Metal); p.hue = LAMP; p.box(B.x, B.z, B.hx - 0.7, B.hz - 0.7, Y - 2, Y - 1.4, S.Lamp); p.hue = SHELL; p.box(B.x, B.z, B.hx, B.hz, Y - 1.4, Y, S.Stone);
  p.next(); p.hue = SHELL; p.box(B.x + 13, B.z - 16, 1.5, 7.5, 0.5, UP.fin, S.Stone, 0.86); p.hue = LAMP; p.box(B.x + 13, B.z - 8.2, 0.35, 0.25, 40, UP.fin - 14, S.Lamp); p.mast(B.x + 13, B.z - 16, 0.5, UP.fin, UP.fin + 26);
  // The pool stands out over the street with nothing at all under it but glass, which is drawn close to.
  p.next(); p.hue = SHELL; for (const s of [-1, 1]) p.box(Q.x + s * (Q.hx + 0.6), Q.z, 0.5, Q.hz + 0.2, Y - 3.2, Y - 0.05, S.Stone);
  // The suite: a drawer pulled out of the tower.
  p.next(); p.hue = SHELL; p.box(U.x, U.z, U.hx + 0.4, U.hz + 0.4, U.y - 2, U.y, S.Stone); p.box(U.x, U.z, U.hx + 0.6, U.hz + 0.6, U.y + 4, U.y + 4.8, S.Stone); p.hue = undefined; p.box(U.x, U.z, U.hx - 1, U.hz - 1, U.y + 4.8, U.y + 5.3, S.Green);
};

// ---- Hanging Terraces: one stem, and leaves with gardens on them
export interface Tray { id?: string; x: number; z: number; r: number; y: number }
export const STEM = { x: 0, z: -12, r: 7.5, top: 284 } as const;
const on = (a: number, d: number, r: number, y: number, id?: string): Tray => ({ id, x: STEM.x + Math.cos(a) * d, z: STEM.z + Math.sin(a) * d, r, y });
export const TRAYS: readonly Tray[] = [
  { id: 'home', x: 0, z: -12, r: 23, y: 288 }, on(0.72, 27, 19, 238, 'garden'), on(0.9, 47, 15.5, 184, 'pool'), on(Math.PI + 0.25, 27, 15, 152, 'cable'),
  on(3.9, 24, 14, 262), on(2.5, 25, 15, 214), on(5.3, 26, 16, 206), on(4.4, 24, 13, 178), on(1.9, 24, 13, 168), on(5.9, 25, 15, 138), on(0.55, 24, 13, 122), on(2.2, 25, 15, 112), on(4.6, 26, 16, 98), on(3.3, 24, 13, 78), on(1.2, 25, 15, 70), on(5.6, 25, 14, 56), on(2.6, 25, 15, 44), on(4.0, 24, 13, 34),
];
export const tray = (id: string) => TRAYS.find((t) => t.id === id)!;
const terraces: PlotForm = (o, rng) => {
  const p = new Pen(o, rng); p.hue = undefined; p.box(0, 0, 64, 62, 0, 0.35, S.Green); p.hue = SHELL; p.box(0, 34, 9, 30, 0.35, 0.5, S.Stone); p.drum(STEM.x, STEM.z, 16, 0.35, 0.5, S.Stone);
  p.next(); p.hue = SHELL; p.drum(STEM.x, STEM.z, STEM.r, 0.5, STEM.top, S.Ribbon, 0.86); p.hue = GLASS; p.box(0, STEM.z + STEM.r + 1, 3.2, 2, 0.5, STEM.top - 6, S.Curtain);
  for (const t of TRAYS) {
    p.next(); const d = Math.hypot(t.x - STEM.x, t.z - STEM.z); p.hue = SHELL; p.drum(t.x, t.z, t.r * 0.5, t.y - 5.2, t.y - 2.6, S.Stone, 1.5); p.drum(t.x, t.z, t.r * 0.78, t.y - 2.6, t.y - 1, S.Stone, 1.28); p.drum(t.x, t.z, t.r, t.y - 1, t.y, S.Stone);
    // What holds it: an arm out of the stem.
    if (d > 4) for (let i = 0; i < 4; i++) { const f = (i + 0.5) / 4, q = d - t.r * 0.4; p.drum(STEM.x + ((t.x - STEM.x) / d) * q * f, STEM.z + ((t.z - STEM.z) / d) * q * f, 2.6 - i * 0.2, t.y - 11 + i * 2.1, t.y - 4 + i * 0.3, S.Stone, 1, 8); }
    if (t.id) continue; p.hue = undefined; p.drum(t.x, t.z, t.r - 1.1, t.y, t.y + 0.5, S.Green); const r = rng; p.hue = undefined; for (let i = 0; i < 5; i++) { const a = r.range(0, 6.28), q = r.range(0.25, 0.8) * t.r, w = r.range(1.5, 3.1); p.hue = [[0.05, 0.12, 0.03], [0.1, 0.16, 0.03], [0.26, 0.09, 0.12], [0.04, 0.1, 0.06]][i % 4] as Rgb; p.dome(t.x + Math.cos(a) * q, t.z + Math.sin(a) * q, w, t.y + 0.6, S.Crown, 1.5, 3, 8); } if (r.chance(0.55)) { p.hue = undefined; p.drum(t.x, t.z, t.r * 0.34, t.y + 0.5, t.y + 0.62, S.Water); } else { p.hue = CREAM; p.drum(t.x, t.z, t.r * 0.32, t.y + 0.5, t.y + 4, S.Curtain); p.hue = SHELL; p.drum(t.x, t.z, t.r * 0.42, t.y + 4, t.y + 4.6, S.Stone); }
  }
  p.next(); for (const [x, z] of [[-46, 40], [-30, 48], [46, 42], [32, 50], [-52, 8], [54, 4], [-44, -44], [46, -46], [-20, 30], [20, 30]] as const) { p.hue = [0.06, 0.13, 0.04]; p.dome(x, z, 4.4, 2.4, S.Crown, 1.3, 3, 8); p.hue = undefined; p.drum(x, z, 0.5, 0.3, 3, S.Bark, 0.8, 8); }
};

// ---- The Stalks: four houses that did not want neighbours, and then wanted bridges
export const STALKS = { club: { x: 0, z: -8, r: 25, y: 168 }, villa: { x: 50, z: -46, r: 17, y: 176 }, cable: { x: -48, z: 24, r: 14, y: 161 }, tea: { x: -50, z: -50, r: 13, y: 174 }, wait: { x: 48, z: 34, r: 12, y: 162 } } as const;
export type Stalk = keyof typeof STALKS;
/** Bridges: which two, and how wide. */
export const SPANS: readonly (readonly [Stalk, Stalk])[] = [['club', 'villa'], ['club', 'cable'], ['club', 'tea'], ['club', 'wait']];
const stalks: PlotForm = (o, rng) => {
  const p = new Pen(o, rng); p.hue = undefined; p.box(0, 0, 66, 64, 0, 0.35, S.Green); p.hue = undefined; p.drum(0, 30, 17, 0.35, 0.5, S.Water); p.hue = SHELL; p.box(0, 60, 8, 8, 0.35, 0.5, S.Stone); p.drum(0, -8, 17, 0.35, 0.55, S.Stone);
  for (const k of Object.keys(STALKS) as Stalk[]) {
    const q = STALKS[k], big = k === 'club'; p.next(); p.hue = SHELL; p.drum(q.x, q.z, big ? 5.4 : 2.7, 0.3, q.y - 9, S.Stone, big ? 0.62 : 0.6, big ? 20 : 8); p.drum(q.x, q.z, big ? 3.5 : 1.7, q.y - 9, q.y - 4, S.Stone, big ? 3.4 : 3.6); p.drum(q.x, q.z, q.r * (big ? 0.48 : 0.36), q.y - 4, q.y - 1.2, S.Stone, big ? 2.02 : 2.7); p.hue = BRASS; p.drum(q.x, q.z, q.r, q.y - 1.2, q.y - 0.6, S.Metal); p.hue = SHELL; p.drum(q.x, q.z, q.r, q.y - 0.6, q.y, S.Stone);
    // What a stem has on it: a foot that flares, collars with light under them, leaves, and a few rooms that grew there.
    const R0 = big ? 5.4 : 2.7, H = q.y - 9, at = (y: number) => R0 * (1 - 0.39 * (y / H)), sides = big ? 20 : 10; p.hue = SHELL; p.drum(q.x, q.z, R0 * 2.1, 0.3, 2.2, S.Stone, 0.8, sides); p.drum(q.x, q.z, R0 * 1.66, 2.2, 7, S.Stone, 0.66, sides); p.hue = LAMP; p.drum(q.x, q.z, q.r - 0.5, q.y - 1.5, q.y - 1.2, S.Lamp);
    for (let i = 0; i < 6; i++) { const y = 16 + ((H - 26) * i) / 5 + rng.range(-3, 3), r = at(y); p.hue = BRASS; p.drum(q.x, q.z, r + 0.55, y, y + 0.9, S.Metal, 1, sides); p.hue = LAMP; p.drum(q.x, q.z, r + 0.3, y - 0.35, y, S.Lamp, 1, sides); }
    for (let i = 0, a = rng.range(0, 6.28), n = big ? 9 : 5; i < n; i++, a += 2.4) { const y = 24 + ((H - 46) * i) / (n - 1), r = at(y), room = i % 3 === 1, w = (room ? 1.05 : rng.range(0.9, 1.25)) * (big ? 4.4 : 2.9), x = q.x + Math.cos(a) * (r + w * 0.72), z = q.z + Math.sin(a) * (r + w * 0.72); p.hue = BRASS; p.drum(x, z, w * 0.2, y - w * 0.75, y - 0.5, S.Metal, 4.4, 10); p.hue = SHELL; p.drum(x, z, w, y - 0.5, y, S.Stone, 1, 12); if (room) { p.hue = undefined; p.drum(x, z, w * 0.86, y, y + 3.4, S.Curtain, 1, 12); p.hue = k === 'villa' ? ROSE : [0.1, 0.24, 0.2]; p.dome(x, z, w * 1.02, y + 3.4, S.Metal, 0.6, 3, 12); } else { p.hue = undefined; p.drum(x, z, w - 0.35, y, y + 0.4, S.Green, 1, 12); for (let j = 0; j < 2; j++) { const e = a + (j ? 0.9 : -0.8); p.hue = [[0.05, 0.12, 0.03], [0.26, 0.09, 0.12], [0.1, 0.16, 0.03]][(i + j) % 3] as Rgb; p.dome(x + Math.cos(e) * w * 0.4, z + Math.sin(e) * w * 0.4, w * 0.42, y + 0.5, S.Crown, 1.4, 3, 8); } } }
    if (k === 'club' || k === 'villa') { const h = big ? 7.5 : 5.2, R = q.r * 0.92; p.hue = k === 'club' ? [0.1, 0.24, 0.2] : ROSE; p.drum(q.x, q.z, R, q.y + h, q.y + h + 1, S.Metal); p.drum(q.x, q.z, R, q.y + h + 1, q.y + h + (big ? 4.5 : 3.4), S.Metal, 0.55); p.drum(q.x, q.z, R * 0.55, q.y + h + (big ? 4.5 : 3.4), q.y + h + (big ? 7 : 5), S.Metal, 0.35); }
  }
};

// ---- The Great Organ: a concert house whose front row of pipes is a skyline
export const ORGAN = { hall: { z: 6, r: 33, t: 20, dome: 15 }, door: 43, row: { z: 2, r: 52, n: 23 } } as const;
export const pipe = (i: number) => { const { z, r, n } = ORGAN.row, u = (i / (n - 1)) * 2 - 1, a = -Math.PI / 2 + u * 1.42, w = Math.cos(u * Math.PI * 2); return { x: Math.cos(a) * r, z: z + Math.sin(a) * r, h: 104 + 62 * w + 40 * (1 - Math.abs(u)) - (i % 2) * 15, r: i % 2 ? 2.5 : 3.1 }; };
const organ: PlotForm = (o, rng) => {
  const p = new Pen(o, rng), { hall: H, door, row } = ORGAN; p.hue = CREAM; p.box(0, 6, 50, 46, 0, 0.5, S.Stone); p.next(); p.hue = CREAM; p.drum(0, H.z, H.r, 0.5, H.t, S.Stone); for (let i = 0; i < 20; i++) { const a = ((i + 0.5) / 20) * 6.2832; if (Math.abs(a - Math.PI / 2) < 0.34) continue; p.drum(Math.cos(a) * (H.r + 1.8), H.z + Math.sin(a) * (H.r + 1.8), 0.95, 0.5, H.t - 2, S.Stone, 0.9, 8); } p.hue = BRASS; p.drum(0, H.z, H.r + 3, H.t - 2, H.t - 0.9, S.Metal); p.hue = CREAM; p.drum(0, H.z, H.r + 2.4, H.t - 0.9, H.t + 0.6, S.Stone); p.hue = [0.1, 0.24, 0.2]; p.dome(0, H.z, H.r - 1, H.t + 0.6, S.Metal, H.dome / H.r, 5);
  p.next(); p.hue = CREAM; p.box(0, H.z + H.r + 1, 13, 5, 0.5, 15, S.Stone); p.hue = BRASS; p.box(0, H.z + H.r + 1.4, 13.6, 5.6, 15, 16, S.Metal); void door;
  // The pipes. They work.
  for (let i = 0; i < row.n; i++) { const q = pipe(i); p.next(); p.hue = i % 2 ? [0.5, 0.48, 0.44] : BRASS; p.drum(q.x, q.z, q.r * 0.3, 0.5, 9, S.Metal, 3.3); p.drum(q.x, q.z, q.r, 9, q.h, S.Metal); p.hue = LAMP; p.drum(q.x, q.z, q.r * 0.86, q.h, q.h + 0.5, S.Lamp); const a = Math.atan2(q.z - row.z, q.x); p.hue = DARK; p.box(q.x - Math.cos(a) * q.r * 0.9, q.z - Math.sin(a) * q.r * 0.9, q.r * 0.34, q.r * 0.34, 10.5, 14, S.Solid); }
  p.next(); p.hue = SHELL; for (let i = 0; i < row.n - 1; i++) { const a = pipe(i), b = pipe(i + 1); p.drum((a.x + b.x) / 2, (a.z + b.z) / 2, 2.4, 0.5, 7.5, S.Stone, 1, 8); }
};

const over = (form: PlotForm, fit: (p: Plan) => void) => ({ form: ((o, rng, T) => { const n = o.vols.length; form(o, rng, T); for (let i = n; i < o.vols.length; i++) o.vols[i]!.z *= -1; }) as PlotForm, fit: (p: Plan) => fit({ try: (k: Parameters<Plan['try']>[0], x: number, z: number, ...rest: unknown[]) => (p.try as (...a: unknown[]) => unknown).call(p, k, x, -z, ...rest) } as unknown as Plan) });
const lamps = (p: Plan, l: readonly (readonly [number, number])[]) => { for (const [x, z] of l) for (const s of [-1, 1]) p.try('lamp', s * x, z, 0.2, 0.2, 4.2); }, trees = (p: Plan, l: readonly (readonly [number, number])[]) => { for (const [x, z] of l) for (const s of [-1, 1]) p.try('tree', s * x, z, 0.6, 0.6, 0.1); };
export const FORMS = {
  hotel: over(hotel, (p) => { lamps(p, [[22, 54], [22, 72], [44, 54], [60, 66]]); trees(p, [[30, 60], [38, 70], [48, 62], [58, 54], [64, 40], [64, 20]]); for (const s of [-1, 1]) for (const z of [58, 66, 74]) p.try('x:clipped', s * 14, z, 1.6, 0.5, 1.2, true, 0); }),
  terraces: over(terraces, (p) => { lamps(p, [[11, 30], [11, 46], [11, 62]]); for (const s of [-1, 1]) for (const z of [26, 38, 54]) p.try('bench', s * 12.5, z, 0.95, 0.3, 0.5, true, Math.PI / 2); trees(p, [[24, 60], [40, 62], [56, 30], [58, -30]]); }),
  stalks: over(stalks, (p) => { lamps(p, [[10, 56], [20, 44], [22, 10]]); for (const s of [-1, 1]) for (const z of [52, 64]) p.try('x:clipped', s * 11, z, 1.6, 0.5, 1.2, true, 0); trees(p, [[26, 58], [40, 50], [30, -40], [58, 10], [20, -58]]); }),
  organ: over(organ, (p) => { lamps(p, [[16, 56], [16, 70], [36, 58]]); for (const s of [-1, 1]) for (const z of [60, 68]) p.try('bench', s * 24, z, 0.95, 0.3, 0.5, true, 0); trees(p, [[30, 66], [44, 56], [54, 66], [60, 40]]); }),
} as const;

import type { Rgb } from '../../../core/math';
import { Pen, Skin } from '../../cityvol';
import type { Plan } from '../../streetplan';
import type { PlotForm } from '../kit';

/** The five buildings of the Voice. Patch metres: the street with the door is at +z. What is drawn close to goes by the numbers here: game/capital/voice. */
const S = Skin, INK: Rgb = [0.04, 0.042, 0.05], BONE: Rgb = [0.6, 0.57, 0.5], BRASS: Rgb = [0.55, 0.36, 0.12], RED: Rgb = [0.3, 0.018, 0.02], STEEL: Rgb = [0.24, 0.27, 0.3], ICE: Rgb = [0.14, 0.24, 0.3], HOT: Rgb = [1.5, 0.28, 0.16];

// ---- Studio One: a pile of film cans, no two of them quite over each other, on a hall with glass to the street
export const HOUSE = { hall: { hx: 50, z0: -40, z1: 34, t: 19 }, door: 6, glass: 34, step: 0.6,
  cans: [[0, -14, 33, 19, 32], [-7, -17, 29, 34, 46], [5, -12, 30, 48, 62], [-3, -18, 25, 64, 74], [8, -15, 24, 76, 92], [1, -14, 20, 94, 104], [-5, -17, 17, 106, 120]] as const, /** The studio in the street: glass all round. */ box: { x: -30, z: 53, hx: 9, hz: 6.5, t: 6.2 } } as const;
const studio: PlotForm = (o, rng) => {
  const p = new Pen(o, rng), H = HOUSE.hall, mid = (H.z0 + H.z1) / 2, hz = (H.z1 - H.z0) / 2, back = 20;
  p.hue = BONE; p.box(0, 20, 54, 22, 0, HOUSE.step, S.Stone); p.next(); p.hue = [0.5, 0.48, 0.43]; p.box(0, (H.z0 + back) / 2, H.hx, (back - H.z0) / 2, 0, H.t, S.Stone);
  for (const s of [-1, 1]) { p.hue = RED; p.box(s * (H.hx - 1.5), (back + H.z1) / 2, 1.5, (H.z1 - back) / 2, 0, H.t, S.Stone); p.box(s * (HOUSE.door + 1), (back + H.z1) / 2 + 1, 1, (H.z1 - back) / 2 + 1, 0, H.t, S.Stone); } p.hue = RED; p.box(0, (back + H.z1) / 2, HOUSE.door, (H.z1 - back) / 2, 6.4, H.t, S.Stone);
  p.hue = INK; p.box(0, mid + 1, H.hx + 1.4, hz + 2.2, H.t, H.t + 1.6, S.Stone);
  for (const [i, [x, z, r, b, t]] of HOUSE.cans.entries()) { p.next(); p.hue = i % 2 ? STEEL : BRASS; p.drum(x, z, r, b, b + 1, S.Metal); p.hue = i % 2 ? [0.1, 0.12, 0.14] : ICE; p.drum(x, z, r - 1, b + 1, t - 1, i % 3 === 2 ? S.Ribbon : S.Curtain); p.hue = i % 2 ? STEEL : BRASS; p.drum(x, z, r, t - 1, t, S.Metal); p.hue = INK; p.drum(x * 0.5, -15, 8, t, t + 2, S.Solid); }
  p.next(); p.hue = STEEL; p.mast(-5, -17, 1.4, 122, 158); p.mast(4, -22, 0.7, 120, 139); p.hue = HOT; p.drum(-5, -17, 0.9, 158, 159.6, S.Lamp, 0.5, 8);
  const B = HOUSE.box; p.next(); p.hue = BONE; p.box(B.x, B.z, B.hx + 0.6, B.hz + 0.6, 0, 0.5, S.Stone); p.hue = RED; p.box(B.x, B.z, B.hx + 0.8, B.hz + 0.8, B.t, B.t + 0.9, S.Stone); for (const i of [-1, 1]) for (const j of [-1, 1]) { p.hue = BRASS; p.box(B.x + i * B.hx, B.z + j * B.hz, 0.3, 0.3, 0.5, B.t, S.Metal); } p.hue = [0.12, 0.03, 0.035]; p.box(B.x, B.z - B.hz + 0.3, B.hx - 0.3, 0.3, 0.5, B.t, S.Solid);
};

// ---- The Mast: everything he says goes out from here
export const MAST = { x: 0, z: -12, deck: 212, r: 21, core: 5.2, top: 338, /** Landings of the ladder at the back. */ rungs: [54, 108, 162], ring: 15, /** The dishes that matter: where they stand round the deck. */ dishes: [0.52, 2.62, 4.712] as const, hut: { x: 0, z: 28, hx: 15, hz: 9, t: 7 } } as const;
const mast: PlotForm = (o, rng) => {
  const p = new Pen(o, rng), { x, z, deck, r, core, top, ring } = MAST; p.hue = BONE; p.drum(x, z, 40, 0, 0.5, S.Stone); p.drum(x, z, 34, 0.5, 1, S.Stone);
  p.next(); p.hue = [0.2, 0.22, 0.25]; p.drum(x, z, 20, 1, 15, S.Ribbon, 0.86); p.hue = BRASS; p.drum(x, z, 18.4, 15, 16.4, S.Metal); p.hue = STEEL; p.drum(x, z, 13, 16.4, 40, S.Metal, 0.56, 12); p.drum(x, z, core + 2, 40, deck - 9, S.Metal, 0.76, 12);
  // Six legs come in to it, in steps.
  for (let i = 0; i < 6; i++) { const a = i * 1.0472 + 0.5236, n = 15; p.next(); for (let k = 0; k < n; k++) { const f = k / (n - 1), R = 31 * (1 - f) ** 1.7 + 7.4, b = f * 148; p.hue = k % 5 === 4 ? RED : STEEL; p.add(x + Math.cos(a) * R, z + Math.sin(a) * R, 1.7 - f * 0.8, 1.7 - f * 0.8, b, b + 148 / (n - 1) + 1.6, 6, 0.94, S.Metal); } }
  for (const y of MAST.rungs) { p.next(); p.hue = [0.16, 0.17, 0.19]; p.drum(x, z, ring, y - 1, y, S.Solid, 1, 12); p.hue = RED; p.drum(x, z, ring - 3, y - 2.6, y - 1, S.Metal, 1.2, 12); }
  for (const [i, y] of [72, 88, 126, 142, 178, 190].entries()) { p.hue = i % 2 ? BRASS : STEEL; p.drum(x, z, 10.5 - i * 0.5, y, y + 1.3, S.Metal, 1, 12); }
  p.next(); p.hue = STEEL; p.drum(x, z, 7, deck - 15, deck - 5, S.Metal, 2.6); p.hue = [0.09, 0.1, 0.12]; p.drum(x, z, r - 1, deck - 5, deck - 1.2, S.Ribbon); p.hue = BRASS; p.drum(x, z, r, deck - 1.2, deck - 0.3, S.Metal); p.hue = [0.15, 0.14, 0.13]; p.drum(x, z, r - 0.1, deck - 0.3, deck, S.Solid);
  p.next(); p.hue = [0.13, 0.14, 0.16]; p.drum(x, z, core, deck, deck + 6, S.Solid); p.hue = BRASS; p.drum(x, z, core + 1.6, deck + 6, deck + 6.8, S.Metal); let b = deck + 6.8; for (let i = 0; i < 5; i++) { const t = b + 20 - i * 1.6, w = 3.4 - i * 0.62; p.hue = i % 2 ? RED : BONE; p.drum(x, z, w, b, t, S.Metal, 0.82, 12); p.hue = STEEL; p.drum(x, z, w + 2.2, t, t + 0.8, S.Metal, 1, 12); b = t + 0.8; } p.hue = STEEL; p.mast(x, z, 0.8, b, top - 2); p.hue = HOT; p.drum(x, z, 1, top - 2, top, S.Lamp, 0.5, 8);
  const h = MAST.hut; p.next(); p.hue = BONE; p.box(h.x, h.z, h.hx, h.hz, 0, h.t, S.Stone); p.hue = RED; p.box(h.x, h.z + 1, h.hx + 1.2, h.hz + 2.4, h.t, h.t + 1, S.Stone);
};

// ---- StrictlyFans House: it is a fan
export const FAN = { y: 104, r: 51, z: 8, deep: 6.5, hub: 9, foot: 30, neck: 46, t: 15 } as const;
const fans: PlotForm = (o, rng) => {
  const p = new Pen(o, rng), { y: Y, r, z, deep, hub, foot, t } = FAN; p.hue = BONE; p.drum(0, 0, foot + 7, 0, 0.5, S.Stone); p.hue = [0.58, 0.1, 0.12]; p.drum(0, 0, foot, 0.5, t - 2, S.Ribbon, 0.94); p.hue = BRASS; p.drum(0, 0, foot - 1, t - 2, t - 0.6, S.Metal); p.hue = [0.5, 0.06, 0.08]; p.drum(0, 0, foot - 2, t - 0.6, t + 8, S.Curtain, 0.5); p.hue = BRASS; p.drum(0, 0, 15, t + 8, t + 10, S.Metal);
  p.next(); p.hue = [0.62, 0.58, 0.5]; p.box(0, -4, 9, 7, t + 10, Y - hub - 2, S.Curtain, 0.8); p.hue = BRASS; p.box(0, -4, 9, 8, Y - hub - 2, Y - hub, S.Metal); p.hue = [0.5, 0.06, 0.08]; p.box(0, -11, 11, 12, Y - hub, Y + hub, S.Ribbon); p.hue = BRASS; p.box(0, -11, 9, 10.5, Y + hub, Y + hub + 2, S.Metal); p.hue = [0.12, 0.12, 0.13]; p.box(0, -24.5, 7, 1.5, Y - 6, Y + 6, S.Solid);
  // The guard: a hoop on its edge, in short pieces, as nothing here may lean.
  const n = 40; p.next(); for (let i = 0; i < n; i++) { const a = ((i + 0.5) / n) * 6.2832, c = Math.cos(a), q = Math.sin(a), half = (Math.PI * r) / n; p.hue = i % 10 === 4 || i % 10 === 5 ? [0.5, 0.06, 0.08] : BRASS; p.box(c * r, z, Math.abs(q) * half + 1.5, deep, Y + q * r - Math.abs(c) * half - 1.5, Y + q * r + Math.abs(c) * half + 1.5, S.Metal); }
  p.hue = STEEL; for (const s of [-1, 1]) { p.box(s * (r + hub) * 0.5, z - deep + 0.5, (r - hub) * 0.5, 0.5, Y - 0.5, Y + 0.5, S.Metal); p.box(0, z - deep + 0.5, 0.5, 0.5, Y + (s > 0 ? hub : -r), Y + (s > 0 ? r : -hub), S.Metal); }
  p.hue = [0.5, 0.06, 0.08]; p.box(0, 3, 6, 4, Y - 6, Y + 6, S.Metal);
};

// ---- The Straight Word: a press hall with saw teeth, and the paper it eats, stood on end
export const PRESS = { hx: 46, z0: -38, z1: 30, t: 17, teeth: 6, rolls: [[-60, -20, 12, 62], [-58, 8, 9, 40], [-66, 26, 6, 24]] as const, bridge: 30 } as const;
const press: PlotForm = (o, rng) => {
  const p = new Pen(o, rng), { hx, z0, z1, t } = PRESS, back = 14; p.hue = BONE; p.box(0, 2, hx + 3, 34, 0, 0.5, S.Stone); p.next(); p.hue = [0.27, 0.1, 0.06]; p.box(0, (z0 + back) / 2, hx, (back - z0) / 2, 0, t, S.Brick); for (const s of [-1, 1]) { p.box(s * (hx - 1.5), (back + z1) / 2, 1.5, (z1 - back) / 2, 0, t, S.Brick); } p.hue = [0.2, 0.075, 0.05]; p.box(0, (back + z1) / 2, 5.6, (z1 - back) / 2, 0, t, S.Brick);
  p.hue = STEEL; p.box(0, (z0 + z1) / 2, hx + 0.8, (z1 - z0) / 2 + 1, t, t + 1.2, S.Metal); const n = PRESS.teeth, w = (2 * hx) / n; for (let i = 0; i < n; i++) { const x = -hx + (i + 0.5) * w; p.next(); p.hue = i % 2 ? ICE : [0.18, 0.28, 0.32]; for (let k = 0; k < 5; k++) p.box(x + w * 0.5 * (k / 5), (z0 + z1) / 2, w * 0.5 * (1 - k / 5), (z1 - z0) / 2 - 1, t + 1.2 + k * 1.7, t + 1.2 + (k + 1) * 1.7, k % 2 ? S.Metal : S.Curtain); }
  for (const [x, z, r, h] of PRESS.rolls) { p.next(); p.hue = [0.78, 0.75, 0.66]; p.drum(x, z, r, 0, h, S.Stone); p.hue = [0.3, 0.19, 0.09]; p.drum(x, z, r * 0.3, h, h + 1.5, S.Solid); p.hue = BRASS; p.drum(x, z, r + 0.3, h * 0.48, h * 0.48 + 1.6, S.Metal); }
  p.next(); p.hue = [0.27, 0.1, 0.06]; for (const [x, h] of [[30, 58], [40, 47]] as const) { p.drum(x, -32, 3.2, t, h, S.Brick, 0.8); p.hue = INK; p.drum(x, -32, 3, h, h + 1.4, S.Solid); p.hue = [0.27, 0.1, 0.06]; }
  p.next(); p.hue = [0.27, 0.1, 0.06]; p.box(60, -14, 9, 12, 0, 88, S.Brick); p.hue = BRASS; p.box(60, -14, 9.6, 12.6, 88, 90, S.Metal); p.hue = [0.05, 0.05, 0.055]; p.box(60, -14, 8, 11, 90, 104, S.Curtain); p.hue = BRASS; p.ridge(60, -14, 9, 12, 104, 114, S.Metal);
};

// ---- The Lot: a street with nothing behind it
export const LOT = { half: 13, z0: -30, z1: 58, /** House fronts: side, middle, half its width, its height. */ fronts: [[-1, 48, 9, 14], [-1, 29, 9, 18], [-1, 9, 10, 13], [-1, -13, 11, 20], [1, 48, 9, 17], [1, 9, 10, 15], [1, -13, 11, 17]] as const, /** The one that falls. */ fall: { side: 1, z: 29, hw: 7.5, h: 11.5, /** Its open window, from the foot of it: across and up, half sizes. */ u: -2.6, v: 5.6, hu: 1.25, hv: 1.5 }, sky: { z: -58, hx: 46, t: 46 }, shed: { x: 62, z: -2, hx: 13, hz: 40, t: 20 } } as const;
const PAINT: readonly Rgb[] = [[0.5, 0.3, 0.12], [0.2, 0.34, 0.36], [0.52, 0.45, 0.3], [0.36, 0.12, 0.08], [0.22, 0.3, 0.16], [0.45, 0.36, 0.4], [0.5, 0.42, 0.2]];
const lot: PlotForm = (o, rng) => {
  const p = new Pen(o, rng), { half, fronts, sky, shed } = LOT;
  for (const [i, [s, z, w, h]] of fronts.entries()) { p.next(); p.hue = PAINT[i]!; p.box(s * (half + 0.3), z, 0.3, w, 0, h, S.Solid); p.hue = [0.3, 0.19, 0.1]; for (const q of [-0.7, 0, 0.7]) { for (let k = 0; k < 4; k++) p.box(s * (half + 1 + k * 1.1), z + q * w, 0.55, 0.14, h * 0.72 * (1 - k / 4) - 0.9, h * 0.72 * (1 - k / 4), S.Wood); } }
  p.next(); p.hue = [0.2, 0.42, 0.62]; p.box(0, sky.z, sky.hx, 0.8, 1, sky.t, S.Solid); p.hue = [0.3, 0.19, 0.1]; for (let i = 0; i < 9; i++) p.box(-sky.hx + 4 + i * ((sky.hx * 2 - 8) / 8), sky.z - 2.4, 0.4, 1.2, 0, sky.t - 3, S.Wood); for (const y of [12, 24, 36]) p.box(0, sky.z - 2.6, sky.hx, 0.3, y, y + 0.6, S.Wood);
  // Where the wet days are filmed.
  p.next(); p.hue = [0.34, 0.33, 0.3]; p.box(shed.x, shed.z, shed.hx, shed.hz, 0, shed.t, S.Industrial); for (let k = 0; k < 4; k++) p.box(shed.x, shed.z, shed.hx * Math.cos((k + 0.5) * 0.36), shed.hz, shed.t + k * 2, shed.t + k * 2 + 2, S.Metal);
  p.next(); p.hue = [0.46, 0.3, 0.16]; for (const i of [-1, 1]) for (const j of [-1, 1]) p.box(-58 + i * 4, -34 + j * 4, 0.4, 0.4, 0, 27, S.Wood); p.drum(-58, -34, 7, 27, 39, S.Wood); p.hue = [0.24, 0.1, 0.07]; p.drum(-58, -34, 7.6, 39, 44, S.Metal, 0.06);
  // The palace, a fifth of the size, for when he is too busy to be at it; and a moon with a stand.
  p.next(); p.hue = BONE; p.box(-26, -46, 7, 5, 0, 30, S.Stone, 0.7); p.box(-26, -46, 5, 3.6, 30, 42, S.Stone, 0.5); p.hue = BRASS; p.drum(-26, -46, 2, 42, 46, S.Metal, 0.3, 8);
  p.next(); p.hue = [0.42, 0.06, 0.05]; for (const s of [-1, 1]) p.box(s * 15, 74, 2.4, 2, 0, 13, S.Stone); p.box(0, 74, 17.4, 1.7, 13, 17, S.Stone); p.hue = BRASS; p.box(0, 74, 18, 2.2, 17, 17.8, S.Metal);
  p.next(); p.hue = [0.2, 0.3, 0.33]; for (const [x, z] of [[-34, 52], [-34, 40], [-40, 26]] as const) { p.box(x, z, 5.4, 2.1, 0.5, 3.3, S.Cabin); }
};

const over = (q: { form: PlotForm; fit: (p: Plan) => void }) => ({ form: ((o, rng, T) => { const n = o.vols.length; q.form(o, rng, T); for (let i = n; i < o.vols.length; i++) o.vols[i]!.z *= -1; }) as PlotForm, fit: (p: Plan) => q.fit({ try: (k: Parameters<Plan['try']>[0], x: number, z: number, ...rest: unknown[]) => (p.try as (...a: unknown[]) => unknown).call(p, k, x, -z, ...rest) } as unknown as Plan) });
const row = (p: Plan, k: Parameters<Plan['try']>[0], list: readonly (readonly [number, number])[], hx = 0.6, hz = 0.6, t = 0.1) => { for (const [x, z] of list) p.try(k, x, z, hx, hz, t); };
export const FORMS = {
  studio: over({ form: studio, fit: (p) => { row(p, 'lamp', [[-50, 74], [-12, 74], [12, 74], [50, 74], [14, 44]], 0.2, 0.2, 4.2); row(p, 'tree', [[-62, 30], [-62, 10], [-62, -10], [62, 10], [62, -10], [62, -30], [-62, -30], [-58, 72], [58, 72]]); } }),
  mast: over({ form: mast, fit: (p) => { row(p, 'lamp', [[-18, 52], [18, 52], [-40, 40], [40, 40]], 0.2, 0.2, 4.2); row(p, 'tree', [[-28, 66], [-44, 66], [28, 66], [44, 66], [-60, 50], [60, 50], [-62, 20], [62, 20], [-62, -20], [62, -20], [-50, -60], [50, -60], [0, -68]]); } }),
  fans: over({ form: fans, fit: (p) => { row(p, 'lamp', [[-16, 52], [16, 52], [-30, 70], [30, 70]], 0.2, 0.2, 4.2); row(p, 'tree', [[-46, 62], [46, 62], [-60, 40], [60, 40], [-62, 0], [62, 0], [-50, -50], [50, -50]]); } }),
  press: over({ form: press, fit: (p) => { row(p, 'lamp', [[-30, 44], [-10, 44], [10, 44], [30, 44], [-20, 74], [20, 74]], 0.2, 0.2, 4.2); row(p, 'tree', [[56, 44], [66, 60], [-50, 62], [-62, 54]]); } }),
  lot: over({ form: lot, fit: (p) => { row(p, 'lamp', [[-24, 76], [24, 76]], 0.2, 0.2, 4.2); row(p, 'tree', [[40, 62], [52, 66], [-46, 66], [-58, 60], [-62, 10]]); } }),
} as const;

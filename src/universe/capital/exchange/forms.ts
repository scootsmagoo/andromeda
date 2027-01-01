import type { Rgb } from '../../../core/math';
import { Pen, Skin } from '../../cityvol';
import type { Plan } from '../../streetplan';
import type { PlotForm } from '../kit';

/**
 * The five buildings of the Exchange that have a name on them. Block metres; the street with the door is at +z. What is drawn close to (glass,
 * tickers, dials, people) goes by the numbers here: render/capital/exchange-*.ts and game/capital/exchange.
 */
const S = Skin, INK: Rgb = [0.035, 0.04, 0.05], BONE: Rgb = [0.62, 0.58, 0.5], TEAL: Rgb = [0.1, 0.3, 0.34], ICE: Rgb = [0.26, 0.4, 0.5], BRASS: Rgb = [0.55, 0.36, 0.12], RUNE: Rgb = [1, 0.55, 0.16], STEEL: Rgb = [0.2, 0.22, 0.25];

// ---- The Trading Floor: a hall with one wall of glass, and two shards standing in the back of it
export const HALL = { x: 46, back: -26, pit: 27, glass: 40, t: 23, /** Panes either side of the door. */ door: 6.5, lid: 29.5, step: 0.9 } as const;
export const SHARDS = [{ x: -19, z: -46, r: 21, t: 318, a: 0.13 }, { x: 22, z: -43, r: 16, t: 236, a: 0.1 }, { x: 2, z: -62, r: 11, t: 148, a: 0.12 }] as const;
/** Where the prices run round: a band of a shard, its foot and its height. */
export const BANDS = [{ s: 0, b: 62, h: 9 }, { s: 0, b: 168, h: 11 }, { s: 1, b: 98, h: 8 }] as const;
export const at = (s: (typeof SHARDS)[number], y: number) => s.r * (1 + (s.a - 1) * (y / s.t));
const floor: PlotForm = (o, rng) => {
  const p = new Pen(o, rng), { x: X, back, pit, glass, t, door, lid } = HALL;
  p.hue = BONE; p.box(0, 46, 52, 14, 0, 0.45, S.Stone); p.box(0, 44, 50, 11, 0.45, HALL.step, S.Stone);
  p.next(); p.hue = BONE; p.box(0, (back + pit) / 2, X, (pit - back) / 2, 0, t, S.Stone); for (const s of [-1, 1]) p.box(s * (X - 1.4), (pit + glass) / 2 + 0.4, 1.4, (glass - pit) / 2 + 0.4, 0, t, S.Stone);
  // Over the door: four metres deep of stone, and the porch.
  p.box(0, glass + 1.4, door + 0.7, 2.2, 6.2, 8.4, S.Stone); for (const s of [-1, 1]) p.box(s * (door - 0.2), glass + 1.4, 0.9, 2.2, 0, 6.2, S.Stone); p.box(0, (pit + glass) / 2, door + 0.6, (glass - pit) / 2, 0, 7.2, S.Stone);
  p.next(); p.hue = RUNE; p.box(0, (back + glass) / 2 + 1, X + 1.4, (glass - back) / 2 + 2.2, t, lid, S.Slab); p.hue = BONE; p.box(0, (back + glass) / 2 + 1, X + 2.2, (glass - back) / 2 + 3, lid, lid + 1.3, S.Stone);
  // A garden nobody goes in, with a light well to the floor below.
  p.hue = undefined; p.box(0, 8, X - 8, 20, lid + 1.3, lid + 1.9, S.Green); p.hue = ICE; p.add(0, 8, 15, 15, lid + 1.9, lid + 9, 6, 0.3, S.Crystal);
  for (const [i, s] of SHARDS.entries()) { p.next(); p.hue = i === 1 ? ICE : TEAL; let b = 0; const cut = BANDS.filter((q) => q.s === i); for (const q of [...cut, { b: s.t, h: 0 }]) { p.add(s.x, s.z, at(s, b), at(s, b), b, q.b, 6, at(s, q.b) / at(s, b), S.Crystal); if (q.h) { p.hue = RUNE; p.add(s.x, s.z, at(s, q.b) + 0.5, at(s, q.b) + 0.5, q.b, q.b + q.h, 6, at(s, q.b + q.h) / at(s, q.b), S.Slab); p.hue = i === 1 ? ICE : TEAL; } b = q.b + q.h; } }
  p.next(); p.hue = TEAL; for (const [x, z, r, h] of [[-44, -62, 7, 66], [-36, -72, 5, 44], [42, -60, 8, 82], [47, -46, 5, 51], [30, -71, 6, 60], [-50, -44, 4.5, 38]] as const) p.add(x, z, r, r, 0, h, 6, 0.12, S.Crystal);
};
const lamps = (p: Plan, list: readonly (readonly [number, number])[]) => { for (const [x, z] of list) p.try('lamp', x, z, 0.2, 0.2, 4.2); };

// ---- The Ruler's Bank: a strongroom with a door on the street, and over it the only building that comes with its own height written on
export const SAFE = { z: 4, r: 41, t: 43, door: { y: 25, r: 12.5, z: 46.4 }, rule: { z: -58, hx: 15, hz: 5.2, t: 300 } } as const;
const vault: PlotForm = (o, rng) => {
  const p = new Pen(o, rng), { z, r, t, rule: R } = SAFE; p.hue = BONE;
  p.drum(0, z, r + 11, 0, 0.45, S.Stone); p.drum(0, z, r + 8, 0.45, 0.9, S.Stone); p.next(); p.hue = [0.5, 0.48, 0.44]; p.drum(0, z, r, 0, t, S.Stone, 0.985); for (let i = 0; i < 20; i++) { const a = ((i + 0.5) / 20) * 6.2832; if (Math.abs(a - Math.PI / 2) < 0.36) continue; p.drum(Math.cos(a) * (r + 3.4), z + Math.sin(a) * (r + 3.4), 1.7, 0.9, t - 7, S.Stone, 0.88, 8); }
  p.drum(0, z, r + 6, t - 7, t - 3.6, S.Stone); p.hue = BRASS; p.drum(0, z, r + 6.5, t - 3.6, t - 2.6, S.Metal); p.hue = [0.5, 0.48, 0.44]; p.drum(0, z, r - 4, t, t + 4, S.Stone); p.drum(0, z, r - 11, t + 4, t + 9, S.Stone, 0.9);
  // The block the great door hangs on, with the small one people use under it.
  p.next(); p.hue = [0.42, 0.4, 0.37]; p.box(0, z + r - 2, 16.5, 5.6, 9, t - 2.6, S.Stone); for (const s of [-1, 1]) p.box(s * 11.5, z + r - 2, 5, 5.6, 0, 9, S.Stone); p.box(0, z + r - 4, 6.6, 3.6, 0, 9, S.Stone);
  p.next(); p.hue = [0.78, 0.73, 0.6]; p.box(0, R.z, R.hx, R.hz, 0, R.t, S.Stone); p.hue = INK; for (let m = 10; m < R.t; m += 5) { const w = m % 50 ? (m % 10 ? 1.6 : 2.8) : 5.4; p.box(R.hx - w, R.z + R.hz + 0.2, w, 0.25, m - 0.4, m + 0.4, S.Solid); p.box(-R.hx + w, R.z - R.hz - 0.2, w, 0.25, m - 0.4, m + 0.4, S.Solid); }
  p.hue = BRASS; p.box(0, R.z, R.hx + 0.3, R.hz + 0.3, R.t, R.t + 2.4, S.Metal); p.next(); p.hue = [0.34, 0.33, 0.31]; for (const s of [-1, 1]) p.box(s * 34, -62, 16, 13, 0, 31, S.Stone);
};

// ---- The Long Drop: two thin towers and, a hundred and seventy metres up between them, a bar
export const DROP = { x: 33, z: -24, hx: 10.5, hz: 12, t: [262, 238], deck: 171, r: 31, lift: { x: 0, z: 3.5 }, /** The bar itself, on the deck. */ bar: { x: 0, z: -40, hx: 15, hz: 6 } } as const;
const lobby: PlotForm = (o, rng) => {
  const p = new Pen(o, rng), { x, z, hx, hz, t, deck, r } = DROP;
  p.hue = BONE; p.box(0, 2, 50, 34, 0, 0.5, S.Stone); p.next(); p.hue = [0.12, 0.17, 0.19]; for (const [i, s] of [-1, 1].entries()) { p.box(s * x, z, hx, hz, 0.5, deck - 13, S.Curtain); p.box(s * x, z, hx - 1, hz - 1, deck - 13, t[i]! - 20, S.Curtain); p.hue = TEAL; p.add(s * x, z, hx - 1, hz - 1, t[i]! - 20, t[i]!, 4, 0.1, S.Crystal); p.hue = [0.12, 0.17, 0.19]; }
  // The bowl: a lens, lit from under.
  p.next(); p.hue = STEEL; p.drum(0, z, 7, deck - 20, deck - 15, S.Metal, 2); p.hue = [0.1, 0.13, 0.15]; p.drum(0, z, 14, deck - 15, deck - 8, S.Curtain, 1.75); p.drum(0, z, 24.5, deck - 8, deck - 2.2, S.Curtain, 1.22); p.hue = BRASS; p.drum(0, z, r, deck - 2.2, deck - 0.3, S.Metal); p.hue = [0.17, 0.15, 0.14]; p.drum(0, z, r - 0.15, deck - 0.3, deck, S.Stone);
  p.hue = undefined; p.hue = [0.2, 0.12, 0.07]; const b = DROP.bar; p.box(b.x, b.z - 2, b.hx, 2.4, deck, deck + 4.6, S.Solid); p.hue = BRASS; p.box(b.x, b.z + 1, b.hx + 1.4, b.hz, deck + 4.6, deck + 5.1, S.Metal);
  for (const s of [-1, 1]) p.box(s * 13, b.z + 5.6, 0.25, 0.25, deck, deck + 4.6, S.Metal);
  // At the bottom: a drum of glass with the lift in it, and a cable up the middle.
  p.next(); p.hue = [0.14, 0.2, 0.22]; p.drum(0, z, 14, 0.5, 11, S.Curtain); p.hue = BRASS; p.drum(0, z, 15, 11, 12, S.Metal); p.hue = STEEL; p.drum(0, z, 3.2, 12, deck - 20, S.Metal, 1, 8); p.hue = BONE; p.box(0, z + 20, 5.5, 8, 0.5, 5.4, S.Stone); p.hue = BRASS; p.box(0, z + 20.5, 6.4, 9, 5.4, 6, S.Metal);
  for (const s of [-1, 1]) { p.hue = BONE; p.box(s * 33, 38, 16, 14, 0, 0.9, S.Stone); p.hue = undefined; p.box(s * 33, 38, 15, 13, 0.9, 1.3, S.Water); }
};

// ---- The Bureau of Weights and Measures: a pair of scales, and people work in the pans
export const SCALES = { z: -18, beam: 116, arm: 58, pan: 19, left: 25, right: 37, hall: { z: 0, hx: 26, hz: 30, t: 17 } } as const;
const weights: PlotForm = (o, rng) => {
  const p = new Pen(o, rng), { z, beam: B, arm, pan, left, right } = SCALES; p.hue = BONE; p.box(0, -6, 34, 50, 0, 0.6, S.Stone);
  p.next(); const H = SCALES.hall; p.hue = BONE; p.box(0, H.z, H.hx, H.hz, 0.6, H.t, S.Stone); p.box(0, H.z, H.hx + 1, H.hz + 1, H.t, H.t + 1.6, S.Stone); p.box(0, H.z + H.hz + 5.4, H.hx + 1, 5.6, H.t - 2.4, H.t, S.Stone); p.ridge(0, H.z + H.hz + 2, H.hx + 1, 9, H.t, H.t + 6.5, S.Stone); for (let i = 0; i < 8; i++) if (i !== 3 && i !== 4) p.drum((i - 3.5) * 6.9, H.z + H.hz + 8.6, 1.5, 0.6, H.t - 2.4, S.Stone, 0.88, 8); for (const s of [-1, 1]) p.drum(s * 4.6, H.z + H.hz + 8.6, 1.5, 0.6, H.t - 2.4, S.Stone, 0.88, 8);
  p.next(); p.hue = [0.56, 0.53, 0.46]; p.box(0, z, 9, 9, H.t, 44, S.Stone, 0.8); p.box(0, z, 6, 6, 44, B + 5, S.Stone, 0.62); p.hue = BRASS; p.drum(0, z, 7, B + 5, B + 9, S.Metal, 0.6); p.dome(0, z, 4.4, B + 9, S.Metal, 1.2); p.mast(0, z, 0.9, B + 14, B + 34);
  // The beam, in steps, since nothing here may be at an angle; and it is not level, which nobody is to mention.
  const dy = (right - left) / 2; for (let i = -6; i <= 6; i++) { const u = i / 6, y = B + 1 + dy * u; p.box(u * arm, z, arm / 12 + 0.3, 2.3 - 1.1 * Math.abs(u), y - 2.6 + 1.1 * Math.abs(u), y + 2, S.Metal); }
  for (const [s, y] of [[-1, left], [1, right]] as const) {
    const x = s * arm, top = B - 1 + dy * s; p.next(); p.hue = BRASS; p.drum(x, z, 1.6, top - 3, top + 2.6, S.Metal); for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) { const n = 20; for (let q = 0; q < n; q++) { const f = (q + 0.5) / n, w = (1 - f) * pan * 0.68; p.box(x + i * w, z + j * w, 0.34, 0.34, y + 13 + ((top - y - 13) * q) / n, y + 13 + ((top - y - 13) * (q + 1)) / n + 0.6, S.Metal); } }
    p.hue = BRASS; p.drum(x, z, 8, y - 5, y, S.Metal, pan / 8); p.hue = [0.66, 0.62, 0.52]; p.drum(x, z, pan - 1.5, y, y + 11.5, S.Ribbon); p.hue = BRASS; p.drum(x, z, pan, y + 11.5, y + 13, S.Metal); p.hue = undefined; p.drum(x, z, pan - 4, y + 13, y + 13.6, S.Green);
  }
};

// ---- Number One, Straight Street: not finished, and not straight
export const LEAN = { z: -14, hx: 23, hz: 23, floors: 42, h: 5.4, /** How far out of true it is at the top. */ out: 13.5, clad: 17, /** Where the crane's jib crosses the front edge, and the top deck. */ core: 7 } as const;
/** How far a floor has wandered from where it was drawn. It gets worse as it goes up. */
export const off = (i: number) => LEAN.out * (i / LEAN.floors) ** 1.6;
export const LEAN_TOP = LEAN.floors * LEAN.h;
const lean: PlotForm = (o, rng) => {
  const p = new Pen(o, rng), { z, hx, hz, floors: N, h, clad, core } = LEAN; p.hue = [0.4, 0.39, 0.37]; p.box(0, z, hx + 5, hz + 5, 0, 1, S.Solid);
  const GLASS: Rgb = [0.1, 0.16, 0.19], DECK: Rgb = [0.34, 0.33, 0.31], RED: Rgb = [0.42, 0.1, 0.05];
  for (let i = 0; i < N; i++) { const b = 1 + i * h, x = off(i); if (i < clad) { p.hue = GLASS; p.box(x, z, hx - 0.3, hz - 0.3, b, b + h - 0.5, S.Curtain); } else if (i % 2 === 0) { p.hue = RED; for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, 1], [0, -1]] as const) p.box(x + u * (hx - 1.4), z + v * (hz - 1.4), 0.55, 0.55, b, b + h * 2 - 0.5, S.Solid); } p.hue = DECK; p.box(x, z, hx, hz, b + h - 0.5, b + h, S.Solid); }
  p.next(); p.hue = [0.3, 0.29, 0.28]; for (let i = clad; i < N + 2; i += 3) p.box(off(i), z - 6, core, core, 1 + i * h, 1 + Math.min(N + 2, i + 3) * h, S.Solid);
  // Two cranes: one on the top, one up the side.
  p.next(); p.hue = [0.62, 0.42, 0.04]; const T = 1 + N * h, x = off(N); p.box(x + 9, z - 6, 1, 1, T, T + 26, S.Metal); p.box(x + 9, z + 10, 0.9, 27, T + 22, T + 23.6, S.Metal); p.box(x + 9, z - 14, 2, 3.4, T + 18.6, T + 22, S.Solid); p.box(-hx - 7, z - 8, 1.1, 1.1, 0, T - 40, S.Metal); p.box(-hx - 2, z - 8, 24, 0.9, T - 46, T - 44.4, S.Metal);
  // Huts, sand, and the stuff it is made of.
  p.next(); p.hue = [0.55, 0.5, 0.36]; for (const [q, w] of [[-52, 40], [-52, 27], [-66, 34]] as const) p.box(q, w, 5.6, 2.6, 0, 3, S.Solid); p.box(-52, 40, 5.6, 2.6, 3.05, 6, S.Solid); p.hue = undefined; for (const [q, w, r] of [[56, 30, 7], [64, 18, 5]] as const) p.drum(q, w, r, 0, r * 0.6, S.Yard, 0.1, 8); p.hue = RED; for (let i = 0; i < 4; i++) p.box(44, 44 + (i % 2), 8, 1.4, i * 0.75, i * 0.75 + 0.55, S.Metal);
};

/** The patch a place is built on has its z the other way from its block's (one is right-handed, the other is not), and all of this is written in the patch's. */
const over = (q: { form: PlotForm; fit: (p: Plan) => void }) => ({ form: ((o, rng, T) => { const n = o.vols.length; q.form(o, rng, T); for (let i = n; i < o.vols.length; i++) o.vols[i]!.z *= -1; }) as PlotForm, fit: (p: Plan) => q.fit({ try: (k: Parameters<Plan['try']>[0], x: number, z: number, ...rest: unknown[]) => (p.try as (...a: unknown[]) => unknown).call(p, k, x, -z, ...rest) } as unknown as Plan) });
const RAW = {
  floor: { form: floor, fit: (p: Plan) => { lamps(p, [[-50, 66], [-25, 66], [25, 66], [50, 66]]); for (const s of [-1, 1]) { for (const x of [18, 34, 58]) p.try('bench', s * x, 72, 0.95, 0.3, 0.5, true, 0); for (const x of [68]) for (const z of [60, 40, 20, 0]) p.try('tree', s * x, z, 0.6, 0.6, 0.1); } } },
  vault: { form: vault, fit: (p: Plan) => { lamps(p, [[-22, 68], [22, 68], [-58, 52], [58, 52]]); for (const s of [-1, 1]) for (const z of [70, 56, -10, -30]) p.try('x:clipped', s * 64, z, 1.6, 0.5, 1.4, true, 0); } },
  lobby: { form: lobby, fit: (p: Plan) => { lamps(p, [[-11, 40], [11, 40], [-11, 60], [11, 60]]); for (const s of [-1, 1]) for (const z of [-60, -44, 60, 72]) p.try('tree', s * 58, z, 0.6, 0.6, 0.1); } },
  weights: { form: weights, fit: (p: Plan) => { lamps(p, [[-14, 56], [14, 56], [-14, 72], [14, 72]]); for (const s of [-1, 1]) for (let i = 0; i < 5; i++) p.try('x:clipped', s * (30 + i * 9), 62, 2.4, 0.5, 1.4, true, 0); } },
  lean: { form: lean, fit: (p: Plan) => { for (let i = 0; i < 9; i++) if (i !== 4) p.try('x:plate', -60 + i * 15, 76, 3.4, 0.3, 2.6, true, 0); for (const [x, z] of [[40, 24], [52, 52], [-40, 56], [62, -30]] as const) p.try('crates', x, z, 1.1, 0.8, 1.5, true, 0.3); lamps(p, [[-12, 50], [12, 50]]); } },
} as const;
export const FORMS = { floor: over(RAW.floor), vault: over(RAW.vault), lobby: over(RAW.lobby), weights: over(RAW.weights), lean: over(RAW.lean) } as const;

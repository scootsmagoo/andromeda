import * as THREE from 'three';
import { TAU, type Rgb } from '../../core/math';
import { Rng } from '../../core/rng';
import { Smith, type P3 } from './tuesday-kit';

/** Merriweather from the ship: a wheel with a clock in the middle of it, by people who thought a station ought to look like something. */
const CREAM: Rgb = [0.5, 0.43, 0.32], BRASS: Rgb = [0.78, 0.5, 0.18], VERDI: Rgb = [0.1, 0.32, 0.27], DEEP: Rgb = [0.05, 0.13, 0.17], COPPER: Rgb = [0.66, 0.29, 0.13], BRICK: Rgb = [0.36, 0.14, 0.09], IRON: Rgb = [0.07, 0.075, 0.085], LIGHT: Rgb = [3.4, 2.0, 0.85], GREEN: Rgb[] = [[0.07, 0.2, 0.06], [0.12, 0.28, 0.07], [0.04, 0.16, 0.08]];
export const RIM = 470, FACE = 128, DRUM = 150;
/** Flat: `x` along the rim, `y` towards whoever looks at the clock, `z` outwards. */
const rimBend = (p: THREE.Vector3, n: THREE.Vector3) => { const a = p.x / RIM, r = RIM + p.z, c = Math.cos(a), s = Math.sin(a), nx = n.x, nz = n.z; p.x = r * c; p.z = r * s; n.x = -nx * s + nz * c; n.z = nx * c + nz * s; };
const LONG = TAU * RIM;

function* rim(k: Smith, r: Rng) {
  const N = 72, w = LONG / N;
  for (let i = 0; i < N; i++) {
    // Some of it comes apart brick by brick, and some of it comes away whole, with the lamps still on.
    const lump = i % 5 < 3 ? (f: () => void) => k.piece(f) : (f: () => void) => f(); lump(() => {
    const x = (i + 0.5) * w, bay = i % 12, tower = bay === 0 || bay === 11, glass = bay >= 4 && bay <= 7;
    // The street inside it: two storeys of windows each way, cornices, and a keel.
    k.of('panes', i % 2 ? CREAM : [0.46, 0.39, 0.29]); k.box(x, -34, 0, w * 0.995, 68, 52, 14); k.of('brass', BRASS); for (const z of [-27, 27]) for (const y of [-35, 0, 33]) k.box(x, y - 1.5, z, w, 4, 4, 30); k.of('paint', DEEP); k.hexa([[x - w / 2, -58, 14], [x + w / 2, -58, 14], [x + w / 2, -58, -14], [x - w / 2, -58, -14], [x - w / 2, -34, 26], [x + w / 2, -34, 26], [x + w / 2, -34, -26], [x - w / 2, -34, -26]], 20);
    k.of('brass', BRASS); k.box(x - w / 2, -36, 0, 3, 74, 57, 40); if (i % 3 === 0) { k.of('glow', LIGHT); k.ball(x - w / 2, 44, 25, 2.6, 10); k.ball(x - w / 2, 44, -25, 2.6, 10); k.of('brass', BRASS); k.rod([x - w / 2, 34, 25], [x - w / 2, 43, 25], 0.8, 0.8, 5); k.rod([x - w / 2, 34, -25], [x - w / 2, 43, -25], 0.8, 0.8, 5); }
    if (glass) {
      // Glass houses, with a garden each.
      k.piece(() => { k.of('paint', [0.68, 0.67, 0.6]); let was: P3 | null = null; for (let j = 0; j <= 8; j++) { const a = (j / 8) * Math.PI, q: P3 = [x, 34 + Math.sin(a) * 24, Math.cos(a) * 23]; if (was) { k.bar(was, q, 1.3); } if (j % 2 === 0 && j) k.box(x, q[1] - 0.4, q[2], w, 1, 1, 40); was = q; } });
      for (let j = 0; j < 5; j++) { k.of('leaf', r.pick(GREEN)); k.ball(x + r.range(-0.4, 0.4) * w, 36 + r.range(0, 7), r.range(-14, 14), r.range(4, 9), 7, r.range(0.7, 1.2)); } k.of('glow', [2.4, 2.0, 1.1]); k.box(x, 50, 0, w * 0.5, 0.8, 0.8);
    } else {
      // Roofs gone green, dormers, chimneys.
      k.of('plate', VERDI); k.hexa([[x - w / 2, 34, 26], [x + w / 2, 34, 26], [x + w / 2, 34, -26], [x - w / 2, 34, -26], [x - w / 2, 54, 11], [x + w / 2, 54, 11], [x + w / 2, 54, -11], [x - w / 2, 54, -11]], 14); k.of('brass', BRASS); k.box(x, 54, 0, w, 2, 23, 30);
      for (const m of [-1, 1]) k.piece(() => { k.of('paint', CREAM); k.box(x, 37, m * 20, 9, 11, 8); k.of('glow', [2.6, 1.4, 0.5]); k.box(x, 39, m * 24.2, 5, 6.5, 0.6); k.of('plate', VERDI); k.box(x, 48, m * 20, 10.5, 1.6, 9.5); }); if (r.chance(0.55)) k.piece(() => { const u = x + r.range(-0.3, 0.3) * w, h = r.range(8, 20); k.of('paint', BRICK); k.box(u, 54, r.range(-6, 6), 5, h, 5); });
    }
    if (tower) return; if (i % 6 === 3) k.piece(() => { k.of('brass', BRASS); k.rod([x, 0, 26], [x, 0, 62], 1.6, 0.6, 6); k.of('glow', [3, 0.5, 0.2]); k.ball(x, 0, 63, 2.4, 7); });
    }); if (i % 12 === 11) yield;
  }
  // Six towers stand out from it, one to a spoke, as on a crown.
  for (let i = 0; i < 6; i++) k.at((i / 6) * LONG, 0, 26, () => {
    k.at(0, 0, 0, () => {
      k.of('panes', CREAM); k.lathe([[38, -4], [38, 4], [33, 6], [33, 62], [36, 66], [36, 72], [28, 74], [27, 108], [31, 112], [31, 118]], 16); k.of('brass', BRASS); for (const y of [5, 64, 72, 110, 117]) k.lathe([[y > 80 ? 31 : 37, y - 2], [y > 80 ? 34 : 41, y], [y > 80 ? 31 : 37, y + 2]], 16);
      k.of('glow', [2.8, 1.6, 0.6]); k.lathe([[22, 118], [22, 128]], 12); k.of('brass', BRASS); for (let j = 0; j < 8; j++) { const a = (j / 8) * TAU; k.rod([Math.cos(a) * 26, 117, Math.sin(a) * 26], [Math.cos(a) * 26, 130, Math.sin(a) * 26], 1.6, 1.6, 5); }
      k.of('plate', VERDI); k.lathe([[32, 129], [28, 136], [15, 152], [7, 178], [2, 214], [0.4, 236]], 16); k.of('brass', BRASS); k.lathe([[32, 128], [34, 130], [32, 132]], 16); k.ball(0, 214, 0, 4.6, 9); k.of('glow', LIGHT); k.ball(0, 238, 0, 3.4, 8);
    }, 0, Math.PI / 2);
  });
}
function* middle(k: Smith, r: Rng) {
  // Hours, on a lit white face. It looks towards +y; twelve is at +z.
  k.of('glow', [1.5, 1.2, 0.72]); const parts = 24; for (let i = 0; i < parts; i++) for (const [a, b] of [[0.5, 42], [42, 86], [86, FACE]] as const) k.lathe([[b, 96], [a, 96.01]], 3, (i / parts) * TAU, ((i + 1) / parts) * TAU); yield;
  k.of('brass', BRASS); for (let i = 0; i < 12; i++) { const a0 = (i / 12) * TAU, a1 = ((i + 1) / 12) * TAU; k.lathe([[FACE - 1, 95], [FACE + 1, 104], [FACE + 11, 106], [FACE + 18, 98], [FACE + 22, 82]], 5, a0, a1); k.lathe([[87, 96], [87, 98], [84.5, 98], [84.5, 96]], 5, a0, a1); }
  for (let i = 0; i < 60; i++) { const a = (i / 60) * TAU, five = i % 5 === 0, x = -Math.sin(a), z = Math.cos(a); k.of('paint', IRON); k.bar([x * (five ? 113 : 118), 97, z * (five ? 113 : 118)], [x * 125, 97, z * 125], five ? 4 : 1.4, 1.4); }
  const wide: Record<string, number> = { I: 6.2, V: 11, X: 11.5 }; ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'].forEach((t, i) => { const a = ((i + 1) / 12) * TAU, all = [...t].reduce((s, c) => s + wide[c]!, 0); let u = -all / 2; k.of('paint', IRON); const at = (p: number, q: number): P3 => { const ry = 88 + q * 23, x = -Math.sin(a), z = Math.cos(a); return [x * ry - z * p * (ry / 100), 97.3, z * ry + x * p * (ry / 100)]; }; k.piece(() => { for (const c of t) { const W = wide[c]!, L = u + 1.2, G = u + W - 1.2, B = (p: P3, q: P3, h: number) => k.bar(p, q, h, 1.4); if (c === 'I') B(at((L + G) / 2, 0), at((L + G) / 2, 1), 2.8); else if (c === 'V') { B(at(L, 1), at((L + G) / 2, 0), 2.8); B(at(G, 1), at((L + G) / 2, 0), 1.6); } else { B(at(L, 1), at(G, 0), 2.8); B(at(G, 1), at(L, 0), 1.6); } u += W; } }); }); yield;
  // The drum behind it, then a dome, a lantern, the boiler, and what the boiler is there for.
  for (let i = 0; i < 16; i++) { const a0 = (i / 16) * TAU, a1 = ((i + 1) / 16) * TAU, c = i % 2 ? CREAM : ([0.47, 0.4, 0.3] as Rgb); for (const [y0, y1] of [[-150, -70], [-70, 10], [10, 84]] as const) { k.of('panes', c); k.lathe([[DRUM, y0], [DRUM, (y0 + y1) / 2], [DRUM, y1]], 3, a0, a1); k.of('brass', BRASS); k.lathe([[DRUM, y0 - 3], [DRUM + 6, y0], [DRUM, y0 + 3]], 3, a0, a1); } k.of('brass', BRASS); const x = Math.cos(a0) * (DRUM + 2), z = Math.sin(a0) * (DRUM + 2); k.bar([x, -152, z], [x, 88, z], 5); k.of('plate', VERDI); k.lathe([[DRUM, -150], [138, -182], [104, -216], [52, -238]], 4, a0, a1); k.lathe([[DRUM + 14, 82], [DRUM + 3, 90]], 3, a0, a1); if (i % 2) { k.of('glow', LIGHT); k.ball(Math.cos(a0) * (DRUM + 12), 88, Math.sin(a0) * (DRUM + 12), 3.2, 7); } } yield;
  k.of('brass', BRASS); k.lathe([[52, -236], [60, -242], [60, -250], [46, -254]], 24); for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU; k.rod([Math.cos(a) * 44, -250, Math.sin(a) * 44], [Math.cos(a) * 44, -290, Math.sin(a) * 44], 3, 3, 6); }
  for (let i = 0; i < 12; i++) { const a0 = (i / 12) * TAU, a1 = ((i + 1) / 12) * TAU; k.of('plate', COPPER); k.lathe([[40, -286], [74, -306], [92, -340], [92, -372], [74, -404], [40, -424]], 4, a0, a1); k.of('brass', BRASS); k.lathe([[91, -350], [97, -353], [97, -359], [91, -362]], 4, a0, a1); } k.of('glow', [3.2, 0.9, 0.2]); k.lathe([[93, -355.5], [98, -355.6], [93, -356.5]], 40);
  k.of('plate', IRON); k.lathe([[36, -422], [40, -436], [34, -470], [52, -520], [70, -548]], 24); k.of('brass', BRASS); k.lathe([[70, -546], [74, -549], [70, -552]], 24); k.of('glow', [1.2, 0.5, 0.2]); k.lathe([[60, -536], [4, -500]], 24); for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + 0.4; k.of('brass', COPPER); k.rod([Math.cos(a) * 80, -330, Math.sin(a) * 80], [Math.cos(a) * 132, -200, Math.sin(a) * 132], 6, 6, 8); k.of('paint', DEEP); k.piece(() => k.hexa([[Math.cos(a) * 90, -380, Math.sin(a) * 90], [Math.cos(a) * 91, -340, Math.sin(a) * 91], [Math.cos(a) * 190, -390, Math.sin(a) * 190], [Math.cos(a) * 200, -470, Math.sin(a) * 200], [Math.cos(a + 0.03) * 90, -380, Math.sin(a + 0.03) * 90], [Math.cos(a + 0.03) * 91, -340, Math.sin(a + 0.03) * 91], [Math.cos(a + 0.03) * 190, -390, Math.sin(a + 0.03) * 190], [Math.cos(a + 0.03) * 200, -470, Math.sin(a + 0.03) * 200]], 40)); } yield;
  // Spokes: a covered way with windows, braced with brass; and a walk round half way out, for the view.
  for (let i = 0; i < 6; i++) k.at(0, 0, 0, () => { for (let j = 0; j < 8; j++) { const x = 152 + j * 37 + 18.5; k.of('panes', j % 2 ? CREAM : [0.46, 0.39, 0.29]); k.box(x, -13, 0, 36.6, 26, 24, 14); k.of('brass', BRASS); k.box(x - 18, -16, 0, 3, 32, 30, 40); k.of('plate', VERDI); k.hexa([[x - 18, 13, 12], [x + 18, 13, 12], [x + 18, 13, -12], [x - 18, 13, -12], [x - 18, 21, 3], [x + 18, 21, 3], [x + 18, 21, -3], [x - 18, 21, -3]], 40); } k.of('brass', BRASS); for (const y of [-1, 1]) for (let j = 0; j < 4; j++) { const x0 = 150 + j * 74; k.rod([x0, y * 40 * (1 - j / 5), 0], [x0 + 74, y * 40 * (1 - (j + 1) / 5), 0], 2.6, 2.6, 6); k.rod([x0 + 37, y * 13, 0], [x0 + 37, y * 40 * (1 - (j + 0.5) / 5), 0], 1.8, 1.8, 5); } }, (i / 6) * TAU);
  for (let i = 0; i < 48; i++) { const a0 = (i / 48) * TAU, a1 = ((i + 1) / 48) * TAU; k.of('brass', BRASS); k.lathe([[286, -5], [304, -5], [304, 5], [286, 5], [286, -5]], 2, a0, a1); k.of('glow', LIGHT); if (i % 2) k.ball(Math.cos(a0) * 295, 8, Math.sin(a0) * 295, 2.2, 6); } yield;
  // Lamps on strings from tower to tower: it is somebody's birthday.
  const hue: Rgb[] = [[4, 1.1, 0.4], [4, 2.7, 0.8], [0.8, 2.8, 2], [3.1, 0.9, 2.3]]; for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU, b = ((i + 1) / 6) * TAU, R0 = RIM + 26 + 214; for (let j = 1; j < 26; j++) { const t = j / 26, sag = 1 - 0.62 * Math.sin(Math.PI * t) * 0.42, x = (Math.cos(a) * (1 - t) + Math.cos(b) * t) * R0 * sag, z = (Math.sin(a) * (1 - t) + Math.sin(b) * t) * R0 * sag; k.of('bulb', hue[j % 4]!); k.ball(x * 1.12, 0, z * 1.12, 3.0, 8); } }
  // The front door: a pavilion under the clock, all window.
  k.at(0, 0, -204, () => { k.of('paint', CREAM); k.box(0, 20, 0, 92, 64, 54, 16); k.of('plate', VERDI); k.hexa([[-50, 20, 30], [50, 20, 30], [50, 86, 30], [-50, 86, 30], [-36, 26, 44], [36, 26, 44], [36, 80, 44], [-36, 80, 44]], 20); k.of('brass', BRASS); k.box(0, 84, 28, 100, 5, 5, 30); k.box(0, 84, -28, 100, 5, 5, 30); k.of('glow', [2.4, 1.45, 0.62]); for (let i = 0; i < 4; i++) k.box(-31.5 + i * 21, 84.4, 1, 20.5, 0.8, 45, 60); k.of('brass', BRASS); for (let i = 0; i <= 8; i++) k.box(-42 + i * 10.5, 84, 1, i % 2 ? 0.7 : 1.6, 3, 46, 40); for (const z of [-22, 9, 24]) k.box(0, 84, z, 84, 3, 1.4, 40); k.of('paint', DEEP); k.box(0, 78, -34, 120, 5, 14, 30); k.of('brass', BRASS); for (let i = 0; i <= 14; i++) k.rod([-58 + i * 8.3, 82, -40], [-58 + i * 8.3, 82, -29], 0.45, 0.45, 5); for (const m of [-1, 1]) { k.of('brass', BRASS); k.rod([m * 56, 84, -34], [m * 56, 112, -34], 1.2, 1, 6); k.of('glow', LIGHT); k.ball(m * 56, 115, -34, 3.4, 9); } });
  // Runway lamps, out to where a ship would stop.
  for (let i = 0; i < 9; i++) for (const m of [-1, 1]) { k.of('bulb', [0.7, 2.8, 2.2]); k.ball(m * 60, 100 + i * 26, -238, 1.7, 9); } void r;
}
/** Somebody at the window, feet to the rim, one arm loose. About its own feet: up is +z, and it looks out along +y. */
const person = () => { const k = new Smith(); k.piece(() => { k.at(0, 0, 0, () => { k.of('cloth', [0.03, 0.022, 0.016]); k.lathe([[0.16, 0], [0.2, 0.9], [0.27, 1.0], [0.24, 1.35], [0.09, 1.5]], 10); k.ball(0, 1.68, 0, 0.14, 9, 1.2); k.lathe([[0.24, 1.76], [0.15, 1.78], [0.13, 1.92], [0.001, 1.93]], 10); k.rod([0.26, 1.38, 0], [0.33, 0.85, 0.05], 0.06, 0.05, 6); }, 0, Math.PI / 2); }); return k.build(); };
const arm = () => { const k = new Smith(); k.piece(() => k.at(0, 0, 0, () => { k.of('cloth', [0.03, 0.022, 0.016]); k.rod([0, 0, 0], [-0.1, 0.32, 0], 0.06, 0.05, 6); k.rod([-0.1, 0.32, 0], [-0.02, 0.66, 0], 0.05, 0.045, 6); k.of('cloth', [0.4, 0.38, 0.34]); k.box(0.0, 0.62, 0, 0.3, 0.26, 0.02); }, 0, Math.PI / 2)); return k.build(); };
const hand = (len: number, wide: number) => { const k = new Smith(); k.piece(() => { k.of('paint', IRON); k.hexa([[-wide * 0.5, 0, -14], [wide * 0.5, 0, -14], [wide * 0.5, 1.6, -14], [-wide * 0.5, 1.6, -14], [-wide, 0, len * 0.62], [wide, 0, len * 0.62], [wide, 1.6, len * 0.62], [-wide, 1.6, len * 0.62]], 20); k.hexa([[-wide, 0, len * 0.62], [wide, 0, len * 0.62], [wide, 1.6, len * 0.62], [-wide, 1.6, len * 0.62], [-0.5, 0, len], [0.5, 0, len], [0.5, 1.6, len], [-0.5, 1.6, len]], 20); k.of('brass', BRASS); k.at(0, 0, 0, () => k.lathe([[0.01, 3], [7, 3], [9, 0]], 20)); }); return k.build(); };

export type Far = Record<'rim' | 'middle' | 'person' | 'arm' | 'hour' | 'minute', THREE.BufferGeometry>;
export function* makeOutside(fine: number): Generator<void, Far> {
  const a = new Smith(fine), b = new Smith(fine), r = new Rng(0x7e57); yield* rim(a, r); yield; const A = a.build(null, rimBend); yield; yield* middle(b, r); yield; const B = b.build(); yield;
  return { rim: A, middle: B, person: person(), arm: arm(), hour: hand(66, 5), minute: hand(108, 3.6) };
}

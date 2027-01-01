import * as THREE from 'three';
import type { Rgb } from '../../core/math';
import { spend } from '../../core/spare';
import { FLOOR, GAP, GAUGE, HALF, LONG, ROOF, spot, type Car, type CarKind, type Spot } from '../../game/wilds/express/plan';
import { patchLit } from '../lit';
import { K, Kit, hullUniforms, livery, oval, type HullUniforms, type Ring } from '../stationkit';
import type { World } from '../world';
import { prixSkin } from './prix-cars';

/** The Night Express itself. Every carriage has its nose toward -Z, stands on rails at y 0, and is in metres. */

type V3 = THREE.Vector3; type Pt = [number, number, number];
const BRASS: Rgb = [0.62, 0.4, 0.13], GREEN: Rgb = [0.016, 0.05, 0.036], NIGHT: Rgb = [0.022, 0.034, 0.085], WINE: Rgb = [0.17, 0.016, 0.022], CREAM: Rgb = [0.56, 0.44, 0.27], SLATE: Rgb = [0.13, 0.13, 0.145], IRON: Rgb = [0.055, 0.053, 0.055], STEEL: Rgb = [0.33, 0.33, 0.34], WARM: Rgb = [1, 0.62, 0.26], HOT: Rgb = [1, 0.3, 0.05], RUST: Rgb = [0.2, 0.08, 0.035];
const PI = Math.PI, both = (f: (s: 1 | -1) => void) => { f(1); f(-1); };
interface Glim { x: number; y: number; z: number; r: number; c: Rgb }
export interface Lamp { x: number; y: number; z: number; size: number; c: Rgb; blink?: number }
/** What is worked out while a carriage is being built: lamplight to be painted on, and glare to be drawn round lamps. */
interface Job { k: Kit; fine: boolean; near: Glim[]; lamps: Lamp[] }
const glim = (j: Job, x: number, y: number, z: number, r: number, c: Rgb, p = 1) => j.near.push({ x, y, z, r, c: [c[0] * p, c[1] * p, c[2] * p] });
const lathZ = (k: Kit, x: number, y: number, z: number, prof: Parameters<Kit['lathe']>[0], n: number, o = {}) => k.at(x, y, z, () => k.lathe(prof, n, o), 0, -PI / 2);
/** Across a carriage body at z, going round from the bottom left. */
const arch = (z: number, w = HALF, low = FLOOR, eave = 50, top = ROOF, n = 9): Ring => { const r: Pt[] = [[-w * 0.94, low, z], [w * 0.94, low, z], [w, low + 4, z], [w, eave, z]]; for (let i = 1; i < n; i++) { const a = (i / n) * PI; r.push([Math.cos(a) * w * 1.03, eave + Math.sin(a) * (top - eave), z]); } r.push([-w, eave, z], [-w, low + 4, z]); return r; };

/** Eight wheels, springs, a battery box, and pipes to bang a ship on. The wheels themselves are drawn apart, because they go round. */
function under(j: Job, L: number) {
  const k = j.k; for (const z of [-L / 2 + 38, L / 2 - 38]) { both((s) => { k.mat(IRON, K.metal, 2).box(s * 20.6, 7.4, z, 2.4, 4.4, 42, 0.6); if (j.fine) { for (const q of [-13, 13]) { k.mat(STEEL, K.metal).box(s * 22, 5.6, z + q, 1.6, 6.4, 5, 0.6); k.mat(BRASS, K.metal).ball(s * 23, 8.6, z + q, 1.5, 8); } k.mat(IRON, K.metal); for (let i = 0; i < 5; i++) k.rod([s * 21.6, 12.2, z - 6 + i * 3], [s * 21.6, 14, z - 6 + i * 3], 1.1, 6); } }); k.mat(IRON, K.metal).box(0, 6, z, 26, 6, 10, 0.8); }
  k.mat(IRON, K.hull, 3).box(0, 7, 0, 30, 7, L * 0.34, 1.4); both((s) => { k.mat(SLATE, K.metal).box(s * 17, 6.4, -6, 6, 7.6, 40, 0.8); if (j.fine) { k.mat(IRON, K.metal).rod([s * 13, 12.6, -L / 2 + 4], [s * 13, 12.6, L / 2 - 4], 0.7, 6); k.mat(BRASS, K.metal).rod([s * 21, 6, -46], [s * 21, 6, 46], 0.5, 6); k.glow(WARM, 5).ball(s * 21.4, 10, 0, 0.8, 8); glim(j, s * 22, 9, 0, 16, WARM, 0.7); } });
}
/** The ends: a bellows to walk through, buffers, steps, lamps, and a coupling hanging in between. */
function ends(j: Job, L: number, last = false) {
  const k = j.k; for (const e of [-1, 1]) { const z = (e * L) / 2; k.at(0, 0, z, () => {
    k.mat(IRON, K.metal, 1).box(0, 15, 4, 15, 23, 8, 1); k.glow(WARM, last && e > 0 ? 6 : 3).quad([-4, 17, 8.1], [4, 17, 8.1], [4, 33, 8.1], [-4, 33, 8.1]); glim(j, 0, 26, z + e * 12, 26, WARM, 1.4);
    both((s) => { k.mat(STEEL, K.metal).at(s * 15.4, 11, 0, () => k.lathe([[1.6, 0], [1.6, 9], [4.4, 10], [4.4, 11.4], [0, 12]], j.fine ? 14 : 8), 0, PI / 2); k.mat(BRASS, K.metal).rod([s * 20.4, 14, 1.4], [s * 20.4, 48, 1.4], 0.55, 6); if (j.fine) for (let i = 0; i < 9; i++) k.mat(IRON, K.metal).box(s * 17.6, 16 + i * 3.6, 0.9, 4.6, 0.5, 1.4); });
    if (!last || e < 0) { k.mat(IRON, K.metal).rod([0, 11, 0], [0, 10.4, GAP / 2 + 1], 1.7, 8); k.mat(STEEL, K.metal).box(0, 8.6, GAP / 2 - 2, 6, 5, 6, 0.8); }
  }, e > 0 ? 0 : PI); }
}
const LIVERY: Partial<Record<CarKind, [low: Rgb, up: Rgb]>> = { diner: [WINE, CREAM], sleeper: [NIGHT, NIGHT], dome: [NIGHT, CREAM], garden: [GREEN, CREAM], mail: [WINE, WINE], van: [WINE, CREAM] };
function coach(j: Job, kind: CarKind) {
  const { k } = j, L = LONG[kind], [low, up] = LIVERY[kind]!, h = L / 2, glass = kind === 'garden';
  under(j, L); ends(j, L, kind === 'van'); k.mat(low, K.hull, 4); k.loft([arch(-h, HALF * 0.965), arch(-h + 1.6), arch(h - 1.6), arch(h, HALF * 0.965)], { crease: 0.55, paint: (_, i) => { const roof = i > 2 && i < 13; k.mat(roof ? SLATE : low, roof ? K.metal : K.hull, 4); return !(glass && roof && _ === 1); } });
  both((s) => {
    // Painted panels above, brass lines between: the windows are laid over them.
    k.mat(up, K.tile, 3).box(s * (HALF + 0.15), 37, 0, 0.5, 11, L - 8); k.mat(BRASS, K.metal); for (const y of [15.4, 26.6, 37, 47.8]) k.box(s * (HALF + 0.4), y, 0, 0.7, 0.55, L - 5);
    k.mat(BRASS, K.metal).box(s * (HALF + 0.6), 49.4, 0, 2, 1, L - 2, 0.3); k.glow(WARM, 5).box(s * (HALF + 1.1), 49, 0, 0.5, 0.35, L - 8); for (let i = 0; i < 9; i++) glim(j, s * (HALF + 3), 49, -h + ((i + 0.5) / 9) * L, 28, WARM, 0.55);
    if (j.fine) { for (const z of [-h + 9, h - 9]) { k.mat(BRASS, K.metal).box(s * (HALF + 0.3), 15.5, z, 0.8, 21, 9, 0.3); k.mat(low, K.tile).box(s * (HALF + 0.55), 16.4, z, 0.8, 19, 7.4, 0.3); k.glow(WARM, 7).ball(s * (HALF + 2.2), 39.6, z, 0.9, 8); glim(j, s * (HALF + 3), 37, z, 20, WARM, 2); k.mat(IRON, K.metal); for (let i = 0; i < 3; i++) k.box(s * (HALF + 1.2 + i * 0.8), 13 - i * 2.4, z, 2.6, 0.5, 8); }
      k.mat(BRASS, K.metal).rod([s * (HALF + 1.5), 28.4, -h + 16], [s * (HALF + 1.5), 28.4, h - 16], 0.22, 5); }
  });
  // Roof: a raised spine with its own little lights, ventilators, and a walkway for whoever has to.
  if (!glass) { k.mat(low, K.metal, 6).box(0, ROOF - 2.5, 0, 17, 5.4, L - 16, 1.2); both((s) => { k.glow(WARM, 2.6).box(s * 8.6, ROOF - 0.4, 0, 0.3, 1.6, L - 26); }); k.mat(SLATE, K.metal).box(0, ROOF + 2.7, 0, 19, 0.8, L - 13, 0.3); if (j.fine) for (let i = 0; i < 9; i++) if (kind !== 'dome' || Math.abs(i - 4) > 2) { k.mat(IRON, K.metal).at(0, ROOF + 3.4, -h + 22 + i * ((L - 44) / 8), () => { k.lathe([[1.6, 0], [1.4, 1.8], [3, 2.2], [2.6, 3.6], [0, 4]], 10); }); } }
  if (kind === 'dome') { k.mat([0.014, 0.018, 0.026], K.glass).at(0, ROOF - 8, 0, () => { const r: Ring[] = [-74, -66, -40, 40, 66, 74].map((z, i) => arch(z, i % 5 ? 19 : 16, 6, i % 5 ? 13 : 8, i % 5 ? 28 : 9, 8)); k.loft(r, { crease: 0.5 }); }); k.mat(BRASS, K.metal); for (let i = -3; i < 4; i++) { const n = 10; for (let q = 0; q < n; q++) { const p = (t: number): Pt => [Math.cos(t) * 19.8, ROOF + 5 + Math.sin(t) * 15.6, i * 20]; k.bar(p((q / n) * PI), p(((q + 1) / n) * PI), 0.9); } } both((s) => k.rod([s * 19.6, ROOF + 5, -66], [s * 19.6, ROOF + 5, 66], 0.7, 6)); for (let i = -3; i < 3; i++) { k.glow(WARM, 6).ball(0, ROOF + 10, i * 20 + 10, 1.4, 8); glim(j, 0, ROOF + 10, i * 20 + 10, 34, WARM, 1.6); j.lamps.push({ x: 0, y: ROOF + 10, z: i * 20 + 10, size: 4, c: [3, 1.8, 0.8] }); } }
  if (glass) { // A hothouse, for the salads and for anybody who misses trees.
    k.mat(BRASS, K.metal); const n = 8, R = 13; for (let i = 0; i <= R; i++) { const z = -h + 4 + (i / R) * (L - 8); for (let q = 0; q < n; q++) { const p = (t: number): Pt => [Math.cos(t) * HALF * 1.02, 50 + Math.sin(t) * 17, z]; k.bar(p((q / n) * PI), p(((q + 1) / n) * PI), 0.9); } } for (let q = 1; q < n; q++) { const t = (q / n) * PI; k.bar([Math.cos(t) * HALF * 1.02, 50 + Math.sin(t) * 17, -h + 4], [Math.cos(t) * HALF * 1.02, 50 + Math.sin(t) * 17, h - 4], 0.6); }
    k.mat([0.05, 0.035, 0.02], K.leaf).box(0, 47.5, 0, 41, 1, L - 9); for (let i = 0; i < (j.fine ? 46 : 16); i++) { const u = Math.sin(i * 12.9) * 0.5, x = u * 32, z = ((i + 0.5) / (j.fine ? 46 : 16) - 0.5) * (L - 24), r = 2.6 + 2.4 * Math.abs(Math.sin(i * 3.7)); k.mat([0.06 + 0.05 * Math.abs(Math.sin(i)), 0.16 + 0.08 * Math.abs(Math.cos(i * 2.3)), 0.035], K.leaf, i).at(x, 48.5, z, () => { k.ball(0, r * 1.25, 0, r, j.fine ? 8 : 5, r * 1.15); if (i % 4 === 0) k.ball(r * 0.6, r * 2.4, 0, r * 0.7, j.fine ? 8 : 5); }); }
    for (let i = 0; i < 6; i++) { const z = ((i + 0.5) / 6 - 0.5) * (L - 20); k.glow([1, 0.84, 0.5], 9).ball(0, 63, z, 1.2, 8); glim(j, 0, 61, z, 40, [1, 0.84, 0.5], 4); j.lamps.push({ x: 0, y: 62, z, size: 7, c: [3, 2.4, 1.2] }); } }
  if (kind === 'mail') both((s) => { k.mat(BRASS, K.metal).bar([s * 23, 24, -40], [s * 31, 27, -46], 1); k.mat([0.4, 0.33, 0.2], K.paint).box(s * 31, 20, -46, 3, 8, 3, 1.2); });
  if (kind === 'van') { // A veranda on the end of it, red lamps, and a rail to lean on.
    k.mat(IRON, K.metal).box(0, 12.4, h + 11, 38, 1.8, 22, 0.4); k.mat(BRASS, K.metal); both((s) => { k.rod([s * 18.4, 14, h + 1], [s * 18.4, 14, h + 21.4], 0.3, 5); k.rod([s * 18.4, 20, h + 1], [s * 18.4, 20, h + 21.4], 0.7, 6); k.rod([s * 18.4, 13, h + 21.4], [s * 18.4, 52, h + 21.4], 0.8, 6); for (let i = 0; i < 9; i++) { k.rod([s * (2 + i * 2.05), 14, h + 21.4], [s * (2 + i * 2.05), 20, h + 21.4], 0.24, 4); k.rod([s * 18.4, 14, h + 2 + i * 2.2], [s * 18.4, 20, h + 2 + i * 2.2], 0.24, 4); } }); k.rod([-18.4, 20, h + 21.4], [18.4, 20, h + 21.4], 0.7, 6); k.mat(WINE, K.metal).box(0, 52, h + 11, 41, 1.6, 24, 0.6);
    both((s) => { k.mat(BRASS, K.metal).at(s * 15, 44, h + 22.4, () => k.lathe([[2.4, 0], [3, 1], [3, 5], [1, 7]], 12)); k.glow([1, 0.05, 0.03], 26).ball(s * 15, 47, h + 24, 2.3, 12); glim(j, s * 15, 46, h + 24, 40, [1, 0.08, 0.05], 5); j.lamps.push({ x: s * 15, y: 47, z: h + 25, size: 17, c: [9, 0.6, 0.3] }); }); glim(j, 0, 48, h + 12, 44, WARM, 5); k.glow(WARM, 12).ball(0, 50, h + 11, 1.5, 10); j.lamps.push({ x: 0, y: 49.6, z: h + 11, size: 8, c: [5, 3, 1.3] }); }
}
function freight(j: Job, kind: CarKind) {
  const { k } = j, L = LONG[kind], h = L / 2; under(j, L); k.mat(IRON, K.metal).box(0, 12, 0, 40, 3, L, 0.8);
  for (const e of [-1, 1]) k.at(0, 0, (e * L) / 2, () => { both((s) => k.mat(STEEL, K.metal).at(s * 15.4, 11, 0, () => k.lathe([[1.6, 0], [1.6, 9], [4.4, 10], [4.4, 11.4], [0, 12]], 8), 0, PI / 2)); k.mat(IRON, K.metal).rod([0, 11, 0], [0, 10.4, GAP / 2 + 1], 1.7, 8); }, e > 0 ? 0 : PI);
  if (kind === 'box') { k.mat(RUST, K.box, 5).box(0, 15, 0, 43, 38, L - 5, 1); k.mat(SLATE, K.metal).loft([arch(-h + 2, 22.5, 52, 53, 60), arch(h - 2, 22.5, 52, 53, 60)], { crease: 0.5 }); both((s) => { k.mat([0.12, 0.05, 0.03], K.box, 2).box(s * 21.9, 16, 0, 1.4, 34, 44, 0.4); k.mat(IRON, K.metal); for (let i = -4; i < 5; i++) k.box(s * 21.8, 15, i * 24.6, 1.2, 38, 2); }); }
  if (kind === 'hopper') { k.mat([0.1, 0.1, 0.11], K.hull, 7); const r = (y: number, w: number, l: number): Ring => [[-w, y, -l], [w, y, -l], [w, y, l], [-w, y, l]]; k.loft([r(14, 13, h - 26), r(28, 22, h - 5), r(50, 23, h - 3)], { crease: 0.3, caps: [true, false] }); k.mat([0.022, 0.02, 0.022], K.leaf); for (let i = 0; i < (j.fine ? 60 : 18); i++) k.ball(Math.sin(i * 7.3) * 17, 46 + 3 * Math.sin(i * 2.1), ((i + 0.5) / (j.fine ? 60 : 18) - 0.5) * (L - 20), j.fine ? 6 : 10, 6); both((s) => { k.mat(RUST, K.metal); for (let i = -5; i < 6; i++) k.box(s * 22.6, 20, i * 20, 2, 31, 2.4); k.box(s * 23, 48, 0, 2, 3, L - 5); }); }
  if (kind === 'tank') { k.mat([0.28, 0.26, 0.22], K.hull, 9); lathZ(k, 0, 35, h - 4, [[0, 0], [14, 1], [19, 6], [20, 14], [20, L - 22], [19, L - 14], [14, L - 9], [0, L - 8]], j.fine ? 26 : 14); k.mat([0.3, 0.05, 0.02], K.metal); for (const z of [-60, 0, 60]) lathZ(k, 0, 35, z + 3, [[20.2, 0], [21, 0], [21, 6], [20.2, 6]], j.fine ? 26 : 14); k.mat(STEEL, K.metal).at(0, 54, 0, () => k.lathe([[7, 0], [7, 5], [5, 7], [0, 8]], 14)); }
}
/** Five hundred and sixty metres of it, and most of that is fire. */
function engine(j: Job) {
  const { k, fine } = j, N = fine ? 40 : 18, CY = 66, R = 28;
  // Boiler: a long barrel in bands, with a round face on the front that has opinions about the timetable.
  k.mat(GREEN, K.hull, 2); lathZ(k, 0, CY, 124, [[R + 3, 0], [R + 3, 30], [R, 60], [R, 372]], N, { crease: 0.4 }); k.mat([0.03, 0.03, 0.033], K.hull, 5); lathZ(k, 0, CY, -248, [[R + 0.8, 0], [R + 0.8, 26], [R - 1, 28.6], [R - 5, 29.4]], N); k.mat(BRASS, K.metal); for (let i = 0; i < 8; i++) lathZ(k, 0, CY, 60 - i * 43 + 2, [[R + 0.2, 0], [R + 1.1, 0.6], [R + 1.1, 3.4], [R + 0.2, 4]], N);
  k.at(0, CY, -277.4, () => { k.mat([0.035, 0.035, 0.038], K.metal, 1).lathe([[23, 0], [21, 1.4], [12, 4.4], [0, 5.4]], N); k.mat(BRASS, K.metal).lathe([[23.6, -0.4], [24.6, 1.4], [23, 2]], N); if (fine) for (let i = 0; i < 24; i++) { const a = (i / 24) * 6.2832; k.ball(Math.cos(a) * 26, 0.6, Math.sin(a) * 26, 0.7, 6); } both((s) => { k.mat(STEEL, K.metal).bar([-20 * s, 4, 4], [18 * s, 5.2, 4], 2, 1.2); }); k.mat(BRASS, K.metal).lathe([[3.4, 5], [3.4, 8], [0, 9]], 14); }, 0, -PI / 2);
  // The great lamp, over the door.
  lathZ(k, 0, 104, -246, [[0, 0], [8, 1], [12, 8], [13.5, 26], [14.6, 28], [12.6, 29]], N); k.glow([1, 0.86, 0.6], 38); lathZ(k, 0, 104, -272, [[11.6, 0], [8, 2], [0, 2.6]], N); k.mat(BRASS, K.metal).box(0, 91, -256, 14, 5, 18, 1); j.lamps.push({ x: 0, y: 104, z: -277, size: 60, c: [16, 12.4, 7.4] }); glim(j, 0, 100, -300, 90, [1, 0.86, 0.6], 6);
  both((s) => { k.mat(BRASS, K.metal).at(s * 25, 38, -262, () => k.lathe([[3.6, 0], [4.4, 2], [4.4, 8], [2, 11], [2.4, 12]], 12)); k.glow([1, 0.8, 0.5], 24).ball(s * 25, 44, -267, 3.4, 12); j.lamps.push({ x: s * 25, y: 44, z: -271, size: 20, c: [7, 4.8, 2.4] }); glim(j, s * 25, 44, -275, 50, WARM, 3); });
  // Funnel, sand, steam, safety valves, and a whistle with three voices.
  k.mat([0.03, 0.03, 0.033], K.metal).at(0, CY + R - 3, -214, () => k.lathe([[17, 0], [12, 4], [10.6, 8], [11.4, 26], [15, 32], [15.6, 36], [12.4, 36.4], [10, 28]], N)); k.mat(BRASS, K.metal).at(0, CY + R - 3, -214, () => k.lathe([[11.8, 27], [15.6, 32.4], [16.4, 36], [15.8, 38], [12.4, 37]], N)); k.glow(HOT, 10).at(0, CY + R + 22, -214, () => k.lathe([[10, 0], [0, 1]], 18));
  for (const [z, r, h] of [[-120, 13, 17], [-20, 15, 20]] as const) k.mat(BRASS, K.metal, 2).at(0, CY + R - 4, z, () => k.lathe([[r * 1.35, 0], [r * 1.05, 3], [r, 6], [r, h * 0.6], [r * 0.8, h * 0.9], [r * 0.4, h * 1.08], [0, h * 1.12]], N));
  for (const [i, x] of [-6, 0, 6].entries()) k.mat(BRASS, K.metal).at(x, CY + R + 2, 66, () => { k.lathe([[1.4, 0], [1.4, 5], [2.4, 6], [2.4, 14 + i * 4], [1.4, 16 + i * 4], [0, 17 + i * 4]], 12); k.lathe([[2.7, 7], [2.7, 8.2]], 12); });
  // Running boards, with a rail and a lamp every twenty metres, for people a good deal braver than the passengers.
  both((s) => {
    k.mat(IRON, K.metal, 1).box(s * 35, 49.6, -78, 13, 1.6, 366, 0.4); k.mat(WINE, K.metal).box(s * 41, 46.4, -78, 1.4, 4, 366, 0.3); k.mat(BRASS, K.metal).rod([s * 41, 56, -258], [s * 41, 56, 104], 0.36, 5); const n = fine ? 37 : 0; for (let i = 0; i < n; i++) k.rod([s * 41, 51, -258 + i * 10], [s * 41, 56, -258 + i * 10], 0.2, 4);
    for (let i = 0; i < 10; i++) { const z = -250 + i * 39; k.glow(WARM, 9).ball(s * 41.2, 58, z, 0.9, fine ? 8 : 4); glim(j, s * 42, 58, z, 30, WARM, 2.4); if (i % 3 === 0) j.lamps.push({ x: s * 42, y: 58, z, size: 5, c: [3, 1.7, 0.7] }); }
    // Pipes, as many as would go on.
    k.mat(BRASS, K.metal); k.rod([s * 26, 80, -240], [s * 26, 80, 120], 1.2, 7); if (fine) { k.rod([s * 29.4, 71, -200], [s * 29.4, 71, 120], 0.8, 6); k.mat([0.36, 0.16, 0.08], K.metal).rod([s * 23, 85, -110], [s * 23, 85, 116], 1, 6); k.mat(STEEL, K.metal); k.at(s * 34, 56, -150, () => k.lathe([[4, 0], [5, 1], [5, 13], [3, 16], [0, 17]], 14)); k.at(s * 34, 56, -168, () => k.lathe([[3, 0], [3.6, 1], [3.6, 9], [0, 12]], 12)); }
    // Cylinder and steam chest.
    k.mat(GREEN, K.metal, 3); lathZ(k, s * 34, 26, -176, [[0, 0], [12, 0.5], [13.4, 2], [13.4, 50], [12, 52], [0, 53]], fine ? 24 : 12); k.mat(BRASS, K.metal); for (const z of [-178, -226]) lathZ(k, s * 34, 26, z + 1.5, [[13.6, 0], [14.2, 0.5], [14.2, 2.4], [13.6, 3]], fine ? 24 : 12); k.mat(GREEN, K.hull).box(s * 33, 38, -202, 16, 11, 44, 2); k.mat(IRON, K.metal).box(s * 28, 26, -20, 5, 7, 270, 0.8); k.mat(STEEL, K.metal).box(s * 37, 27.4, -150, 2, 2, 52, 0.3); k.box(s * 37, 23, -150, 2, 2, 52, 0.3);
    // Splashers over the big wheels.
    for (const z of WHEELS) k.mat(GREEN, K.metal).at(s * 27, 26, z, () => { k.lathe([[29, 0], [29, 7]], fine ? 24 : 12, { a0: PI, a1: PI * 2 }); k.mat(BRASS, K.metal).lathe([[28, 7], [29.4, 7.2], [29.4, 6]], fine ? 24 : 12, { a0: PI, a1: PI * 2 }); }, 0, 0, -PI / 2);
  });
  // Firebox: it does not quite shut, and it lights the ground, when there is any.
  k.mat(GREEN, K.hull, 6).loft([oval(122, 31, 34, 62, 3.4, 24), oval(130, 33.6, 40, 60, 4, 24), oval(214, 33.6, 40, 60, 4, 24)], { crease: 0.6 }); both((s) => { for (let i = 0; i < 6; i++) { k.glow(HOT, 15 + 5 * Math.sin(i * 2)).box(s * 34, 24 + i * 4.4, 170, 0.7, 2, 66 - i * 3); } for (const z of [145, 170, 195]) { glim(j, s * 44, 32, z, 70, HOT, 7); j.lamps.push({ x: s * 36, y: 34, z, size: 26, c: [4, 1.1, 0.2], blink: 0 }); } k.mat(BRASS, K.metal); for (let i = 0; i < (fine ? 9 : 0); i++) for (let q = 0; q < 5; q++) k.ball(s * 33.8, 56 + q * 7, 138 + i * 8.4, 0.7, 5); });
  k.mat(IRON, K.metal).box(0, 10, 170, 40, 12, 84, 2); k.glow(HOT, 20).box(0, 9.6, 170, 34, 0.7, 76); for (const z of [140, 170, 200]) { glim(j, 0, 0, z, 60, HOT, 6); j.lamps.push({ x: 0, y: 6, z, size: 24, c: [4, 1, 0.2] }); }
  // Cab. Lit, tidy, and empty.
  k.mat(GREEN, K.hull, 8); both((s) => { k.box(s * 31.4, 20, 244, 2, 36, 60, 0.5); k.box(s * 31.4, 78, 244, 2, 16, 60, 0.5); for (const z of [215.5, 244, 272.5]) k.box(s * 31.4, 56, z, 2, 22, 4); k.mat(BRASS, K.metal); for (const y of [55, 77.4]) k.box(s * 32.6, y, 244, 1, 1, 60); k.mat(GREEN, K.hull, 8); for (let i = 0; i < 2; i++) k.glow(WARM, 2.2).quad([s * 27, 57, 218 + i * 28], [s * 27, 57, 242 + i * 28], [s * 27, 77, 242 + i * 28], [s * 27, 77, 218 + i * 28]); k.mat(GREEN, K.hull, 8); });
  k.mat(GREEN, K.hull, 8).box(0, 20, 215, 62, 38, 2); k.box(0, 78, 215, 62, 16, 2); k.mat(IRON, K.metal).box(0, 18, 244, 64, 2, 62); k.mat(SLATE, K.metal).loft([arch(206, 34, 93, 94, 108), arch(280, 34, 93, 94, 108)], { crease: 0.6 }); k.mat(BRASS, K.metal); for (const z of [207, 279]) k.box(0, 92.4, z, 69, 1.4, 1.4); k.glow(WARM, 10).ball(0, 90, 244, 2, 10); glim(j, 0, 86, 246, 60, WARM, 5); k.mat(IRON, K.metal).box(0, 20, 224, 40, 44, 14, 2); k.glow(HOT, 24).quad([-9, 32, 231.2], [9, 32, 231.2], [9, 44, 231.2], [-9, 44, 231.2]); k.mat(BRASS, K.metal); for (let i = 0; i < 6; i++) k.at(-15 + i * 6, 56 + (i % 2) * 5, 231, () => k.lathe([[2.2, 0], [2.4, 0.8], [0, 1]], 12), 0, PI / 2);
  // What it clears the way with.
  k.mat(IRON, K.metal, 1).box(0, 18, -262, 66, 12, 14, 1.4); k.mat([0.42, 0.02, 0.02], K.metal).box(0, 19.6, -270, 68, 9, 2.4, 0.6); both((s) => { k.mat(STEEL, K.metal).at(s * 21, 24, -270, () => k.lathe([[3, 0], [3, 9], [7.6, 10], [7.6, 12], [0, 13]], 16), 0, -PI / 2); }); k.mat(BRASS, K.metal); for (let i = -7; i <= 7; i++) k.bar([i * 4.2, 18, -270], [i * 2.4, 2.4, -280 + Math.abs(i) * 1.7], 1.5, 1.5); k.bar([-17, 2.4, -268.4], [0, 2.4, -280.4], 2); k.bar([17, 2.4, -268.4], [0, 2.4, -280.4], 2);
  k.mat(IRON, K.metal).box(0, 14, 0, 20, 12, 500, 1); k.mat(IRON, K.metal).rod([0, 11, 278], [0, 10.4, 280 + GAP / 2], 2.2, 8);
}
function tender(j: Job) {
  const { k, fine } = j, L = LONG.tender, h = L / 2; under(j, L); ends(j, L); k.mat(GREEN, K.hull, 2); const r = (z: number, w: number): Ring => [[-w, 15, z], [w, 15, z], [w, 56, z], [w + 2.4, 60, z], [-w - 2.4, 60, z], [-w, 56, z]]; k.loft([r(-h + 6, 27), r(h - 6, 27)], { crease: 0.4 }); k.mat([0.02, 0.018, 0.02], K.leaf); for (let i = 0; i < (fine ? 90 : 26); i++) k.ball(Math.sin(i * 7.3) * 21, 58 + 5 * Math.cos(i * 2.7) * Math.cos(Math.sin(i * 7.3) * 1.3), ((i + 0.5) / (fine ? 90 : 26) - 0.5) * (L - 40), fine ? 5.4 : 9, 6);
  both((s) => { k.mat(BRASS, K.metal); for (const y of [17, 55]) k.box(s * 27.3, y, 0, 0.8, 0.8, L - 16); k.box(s * 27.4, 17, -h + 9, 0.8, 38, 1); k.box(s * 27.4, 17, h - 9, 0.8, 38, 1); for (let i = 0; i < 5; i++) glim(j, s * 32, 58, -90 + i * 45, 40, WARM, 1); for (let i = 0; i < 5; i++) k.glow(WARM, 7).ball(s * 30, 59, -90 + i * 45, 0.9, 6); });
}
/** Middles of the four great wheels on each side, how big they are, and the small ones at front and back. */
export const WHEELS = [-112, -48, 16, 80] as const; const BIG = 26, SMALL: readonly (readonly [number, number])[] = [[-236, 11], [-206, 11], [158, 13], [212, 13]];

/** One wheel, a metre across its radius, axle along X. */
function wheel(fine: boolean, spokes: number): Kit { const k = new Kit(); k.fine = 20; k.at(0, 0, 0, () => { const n = fine ? 32 : 12; k.mat(IRON, K.metal).lathe([[0.86, -0.09], [1.05, -0.09], [1.05, -0.05], [0.985, -0.04], [0.985, 0.09], [0.86, 0.09], [0.86, -0.09]], n, { crease: 0.3 }); k.glow([1, 0.72, 0.3], 7).lathe([[0.99, -0.03], [0.992, 0.085]], n); k.mat([0.4, 0.03, 0.03], K.metal).lathe([[0, 0.13], [0.16, 0.13], [0.2, 0.08], [0.2, -0.08], [0, -0.08]], fine ? 14 : 6); for (let i = 0; i < spokes; i++) { const a = (i / spokes) * PI * 2; k.bar([Math.cos(a) * 0.15, 0, Math.sin(a) * 0.15], [Math.cos(a) * 0.88, 0, Math.sin(a) * 0.88], 0.05, 0.07); } if (spokes > 10) { k.mat([0.4, 0.03, 0.03], K.metal).lathe([[0.3, 0.06], [0.86, 0.06], [0.86, -0.06], [0.52, -0.06]], 14, { a0: 2.2, a1: 4.08 }); k.mat(STEEL, K.metal).at(0.5, 0, 0, () => k.lathe([[0.09, 0], [0.09, 0.42], [0, 0.43]], 12)); } }, 0, 0, -PI / 2); return k; }

function make(kind: CarKind, fine: boolean): Job { const j: Job = { k: new Kit(), fine, near: [], lamps: [] }; if (kind === 'engine') engine(j); else if (kind === 'tender') tender(j); else if (kind === 'box' || kind === 'hopper' || kind === 'tank') freight(j, kind); else coach(j, kind); return j; }
/** Paints the lamplight in, a few thousand corners at a time. */
function* shine(j: Job): Generator<void> {
  const k = j.k, L = j.near; for (let a = 0; a < k.nv; a += 1500) { k.bake((x, y, z, nx, ny, nz, o) => { let r = 0, g = 0, b = 0; for (const l of L) { const dx = l.x - x, dy = l.y - y, dz = l.z - z, d2 = dx * dx + dy * dy + dz * dz; if (d2 > l.r * l.r) continue; const d = Math.sqrt(d2) || 1, f = 1 - d / l.r, w = f * f * (0.12 + 0.88 * Math.max(0, (dx * nx + dy * ny + dz * nz) / d)) * 2.4; r += l.c[0] * w; g += l.c[1] * w; b += l.c[2] * w; } o[0] = r; o[1] = g; o[2] = b; }, a, Math.min(k.nv, a + 1500)); yield; }
}

/** Behind the windows: a long room on every floor, with whoever is awake in it. Three rows, laid over the side of a carriage. */
const ROWS = [16.6, 27.7, 38.3] as const, TALL = 9.6, WIN = 9.2;
function panes(): THREE.BufferGeometry {
  const p: number[] = [], n: number[] = [], a: number[] = [], ix: number[] = [], h = LONG.diner / 2 - 14, W = Math.floor((h * 2) / WIN) * WIN * 0.5; for (const s of [-1, 1]) ROWS.forEach((y, r) => { const b = p.length / 3, x = s * (HALF + 0.62); for (const [z, u] of [[-W, 0], [W, 0], [W, 1], [-W, 1]] as const) { p.push(x, y + u * TALL, z); n.push(s, 0, 0); a.push(z + W, u * TALL, r, s); } if (s > 0) ix.push(b, b + 2, b + 1, b, b + 3, b + 2); else ix.push(b, b + 1, b + 2, b, b + 2, b + 3); });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('aW', new THREE.Float32BufferAttribute(a, 4)); g.setIndex(ix); return g;
}
function paneSkin(world: World, time: THREE.IUniform) {
  return patchLit(new THREE.MeshStandardMaterial({ roughness: 0.3, metalness: 0 }), world.lit, {
    key: 'express-panes', uniforms: { uT: time, uDetail: { value: world.tex.detail } },
    vertPars: 'attribute vec4 aW, aInst; varying vec4 vW, vI; varying vec3 vR;', vertBegin: 'vW = aW; vI = aInst; { mat4 m = modelMatrix * instanceMatrix; vR = transpose(mat3(m)) * (m * vec4(position, 1.0)).xyz; }',
    fragPars: /* glsl */ `varying vec4 vW, vI; varying vec3 vR; uniform float uT; uniform sampler2D uDetail; vec3 gE; float gR;
      float hh(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      float cap(vec2 p, vec2 a, vec2 b, float r) { vec2 q = p - a, d = b - a; return length(q - d * clamp(dot(q, d) / dot(d, d), 0.0, 1.0)) - r; }
      /** Somebody at a table, or on their feet: how far from the outline of them. */
      float sitter(vec2 p, float h, float t) { p.x += 0.07 * sin(t * (0.6 + h) + h * 40.0) * p.y; float b = cap(p, vec2(0.0, 0.5), vec2(0.0, 1.55), 0.52), a = cap(p, vec2(0.1, 1.5), vec2(0.95, 1.15 + 0.35 * max(0.0, sin(t * (0.9 + h) + h * 60.0))), 0.15); return min(min(b, a), length(p - vec2(0.03, 2.72)) - 0.42 - 0.12 * step(0.7, h)); }
      vec3 room(vec2 q, float side, float row, float kind, float seed, float px) {
        // Into the room behind the glass: q metres along and up, v how far each goes for every metre in.
        float in_ = max(-vR.x * side, 0.02 * length(vR)); vec2 v = vec2(vR.z, vR.y) / in_; float id = floor(q.x / ${WIN}), n = hh(vec2(id, row * 7.0 + seed * 91.0 + side)), soft = clamp(px * 2.0, 0.03, 0.6);
        bool sleep = kind > 0.5 && kind < 1.5, green = kind > 2.5 && kind < 3.5, post = kind > 3.5 && kind < 4.5; float on = sleep ? step(0.45, n) : step(0.05, n), deep = sleep ? 6.0 : 13.0;
        vec3 warm = sleep ? mix(vec3(1.0, 0.62, 0.34), vec3(0.42, 0.55, 1.0), step(0.8, fract(n * 7.0))) : green ? vec3(0.86, 1.0, 0.62) : kind > 1.5 && kind < 2.5 ? vec3(1.0, 0.66, 0.42) : vec3(1.0, 0.72, 0.4), wall = sleep ? vec3(0.32, 0.24, 0.34) : green ? vec3(0.12, 0.3, 0.12) : post ? vec3(0.4, 0.33, 0.22) : kind > 1.5 ? vec3(0.1, 0.24, 0.2) : vec3(0.4, 0.1, 0.075);
        float d = deep, side_ = 0.0; if (v.y < -1e-3) d = min(d, -q.y / v.y); else if (v.y > 1e-3) d = min(d, (${TALL} - q.y) / v.y); vec2 b = q + v * d; float lamp = 0.0;
        vec3 c; if (d >= deep - 0.01) { float w = fract(b.x / 4.6); c = wall * (0.75 + 0.3 * step(0.08, w)) * (b.y < 3.4 ? 0.6 : 1.0); c = mix(c, vec3(0.75, 0.5, 0.2), 0.7 * (1.0 - smoothstep(0.05, 0.12 + px, abs(b.y - 3.4)))); if (post) c *= 0.5 + 0.9 * hh(floor(b * vec2(1.3, 1.6))); c *= 0.55 + 0.9 * exp(-0.3 * abs(fract(b.x / 9.2) - 0.5) * 9.2 - 0.12 * abs(b.y - 6.4)); }
        else c = v.y < 0.0 ? wall * vec3(0.55, 0.4, 0.4) * (0.7 + 0.3 * sin(b.x * 3.0) * sin(d * 3.0)) : vec3(0.75, 0.62, 0.46) * (0.35 + 0.65 * exp(-abs(d - 6.0) * 0.25));
        // The far side of the gangway, then the near one: tables, lamps, people.
        for (int i = 1; i >= 0; i--) { float dd = i == 1 ? 8.0 : 1.8; if (d < dd || sleep && i == 1) continue; vec2 p = q + v * dd; float c0 = floor(p.x / 9.2), m = hh(vec2(c0 + float(i) * 31.0, row * 3.0 + seed * 57.0 + side)); vec2 l = vec2(p.x - (c0 + 0.5) * 9.2, p.y); float dim = i == 1 ? 0.75 : 0.5;
          if (green) { float lf = length((l - vec2(0.0, 3.0)) * vec2(0.5, 0.7)) - 1.4 - 0.5 * sin(atan(l.y - 3.0, l.x) * 9.0 + m * 6.0); c = mix(c, vec3(0.05, 0.2, 0.05) * dim * 2.0, smoothstep(soft, -soft, lf)); continue; }
          if (sleep) { float bed = min(cap(l, vec2(-3.4, 1.3), vec2(3.4, 1.3), 0.6), cap(l, vec2(-3.0, 2.1), vec2(2.2 + 0.1 * sin(uT + m * 9.0), 2.1), 0.55)); c = mix(c, vec3(0.6, 0.58, 0.7) * 0.5, smoothstep(soft, -soft, bed)); continue; }
          float e = 1e3; if (m > 0.16) e = min(e, sitter(vec2(l.x + 2.7, l.y), m, uT)); if (fract(m * 9.0) > 0.22) e = min(e, sitter(vec2(2.7 - l.x, l.y), fract(m * 5.0), uT)); if (i == 1 && fract(m * 23.0) > 0.7) { float wx = mod(uT * 1.3 + m * 50.0, 9.2) - 4.6; e = min(e, min(cap(l, vec2(wx, 0.6), vec2(wx, 3.4), 0.55), length(l - vec2(wx, 4.7)) - 0.46)); }
          vec3 cloth = 0.4 * mix(vec3(0.16, 0.09, 0.1), vec3(0.5, 0.42, 0.36), fract(m * 37.0)) + (l.x < 0.0 ? vec3(0.1, 0.02, 0.0) : vec3(0.0, 0.03, 0.08)); c = mix(c, cloth * dim, smoothstep(soft, -soft, e));
          float tb = min(cap(l, vec2(-1.7, 1.55), vec2(1.7, 1.55), 0.12), cap(l, vec2(0.0, 0.0), vec2(0.0, 1.5), 0.16)); c = mix(c, vec3(0.95, 0.88, 0.75) * dim, smoothstep(soft, -soft, tb));
          float sh = max(abs(l.x) - 0.75 + 0.35 * (l.y - 2.6), abs(l.y - 2.95) - 0.42); c = mix(c, vec3(4.6, 2.5, 1.0), smoothstep(soft, -soft, sh)); lamp += (i == 1 ? 0.5 : 1.0) * exp(-0.55 * length(l - vec2(0.0, 2.7)));
        }
        c = c * warm * (0.95 + 0.6 * n) * 1.15 + warm * lamp * vec3(1.0, 0.66, 0.34) * 0.75;
        // Curtains, and a blind in some.
        float cx = abs(fract(q.x / ${WIN}) - 0.5) * ${WIN}, cur = smoothstep(0.0, 0.1 + px, cx - 2.55 + 0.35 * sin(q.y * 0.9 + n * 6.0)); c = mix(c, wall * warm * (0.8 + 0.4 * sin(q.x * 9.0)), cur * 0.9); if (sleep && fract(n * 13.0) > 0.35) { float bl = step(2.0 + 5.0 * fract(n * 31.0), q.y); c = mix(c, warm * vec3(0.62, 0.5, 0.36) * 0.8, bl); }
        return c * on + vec3(0.006, 0.008, 0.014);
      }`,
    color: /* glsl */ `{
      vec2 q = vW.xy; float px = max(max(fwidth(q.x), fwidth(q.y)), 1e-4), kind = floor(vI.x + 0.5), cx = (fract(q.x / ${WIN}) - 0.5) * ${WIN}; vec2 w = vec2(abs(cx), q.y - 4.75); gR = 0.45;
      // Rounded tops to the windows. Brass round them, and paint in between.
      float e = length(max(vec2(w.x - 2.1, max(w.y - 2.4, -2.9 - w.y)), 0.0)) - 1.1, open = clamp(0.5 - e / px, 0.0, 1.0), rim = clamp(0.5 - (e - 0.5) / px, 0.0, 1.0) - open;
      vec3 low = kind < 0.5 || kind > 3.5 ? vec3(0.17, 0.016, 0.022) : kind > 2.5 ? vec3(0.016, 0.05, 0.036) : vec3(0.022, 0.034, 0.085), body = vW.z > 1.5 && kind != 1.0 && kind != 4.0 ? vec3(0.56, 0.44, 0.27) : low; body *= 0.8 + 0.4 * texture2D(uDetail, q / 23.0).r;
      vec3 in_ = vec3(0.0); if (open > 0.001) { float id = floor(q.x / ${WIN}), n = hh(vec2(id, vW.z * 7.0 + vI.z * 91.0 + vW.w)); vec3 far = (kind == 1.0 ? step(0.45, n) * vec3(0.42, 0.27, 0.17) : kind == 3.0 ? vec3(0.34, 0.5, 0.2) : vec3(0.72, 0.42, 0.17)) * (0.7 + 0.6 * n); float k = smoothstep(0.5, 1.6, px); in_ = k > 0.99 ? far : mix(room(q, vW.w, vW.z, kind, vI.z, px), far, k); }
      gE = in_ * open * vI.y * 1.35; diffuseColor.rgb = mix(body, vec3(0.62, 0.4, 0.13), rim) * (1.0 - open) + 0.01 * open; gR = mix(gR, 0.08, open);
      // Light out of the windows lies on their own sills.
      gE += diffuseColor.rgb * vec3(1.0, 0.62, 0.3) * 0.9 * exp(-max(e, 0.0) * 0.9) * vI.y * (1.0 - open);
    }`, rough: 'roughnessFactor = gR;', emissive: 'totalEmissiveRadiance += gE;',
  });
}
const GLASS: Partial<Record<CarKind, number>> = { diner: 0, sleeper: 1, dome: 2, garden: 3, mail: 4, van: 5 };

interface Fleet { kind: CarKind; mesh: THREE.InstancedMesh[]; inst: THREE.InstancedBufferAttribute[]; lamps: Lamp[] }
/** How one carriage is just now. */
export interface Ride { car: Car; /** In the picture. */ on: boolean; light: number; hurt: number; heat: number; /** Come off: where it is by itself, instead of on the rails. */ loose: THREE.Matrix4 | null; /** Where it is, from the anchor. */ m: THREE.Matrix4; /** How far from the eye. */ far: number }
const m4 = new THREE.Matrix4(), mb = new THREE.Matrix4(), q0 = new THREE.Quaternion(), ax = new THREE.Vector3(1, 0, 0), va = new THREE.Vector3(), vb = new THREE.Vector3(), vc = new THREE.Vector3(), vd = new THREE.Vector3(), s0 = spot(), s1 = spot();

/** The whole train, wherever it is told the rails are. */
export class Rolling {
  readonly group = new THREE.Group(); readonly rides: Ride[]; ready = false; readonly time = { value: 0 }; /** How far the wheels have rolled. */ rolled = 0; /** Locked: they only slide. */ skid = 0;
  private u: HullUniforms; private skin: THREE.Material; private fleets: Fleet[] = []; private wheels: THREE.InstancedMesh[] = []; private wInst: THREE.InstancedBufferAttribute[] = []; private glass!: THREE.InstancedMesh; private gInst!: THREE.InstancedBufferAttribute; private rods!: THREE.InstancedMesh; private bin: { dispose(): void }[] = []; private work: Generator<void>; private near: number;
  constructor(private world: World, cars: readonly Car[]) {
    this.rides = cars.map((car) => ({ car, on: true, light: 1, hurt: 0, heat: 1, loose: null, m: new THREE.Matrix4(), far: 1e9 })); this.u = hullUniforms(world.tex.detail, livery(null), null); this.u.uTime = this.time; this.u.uPatch!.value = 0; this.skin = prixSkin(world.lit, this.u); this.bin.push(this.skin); this.near = world.quality === 'low' ? 700 * world.lean : world.quality === 'medium' ? 1100 : 1700; this.work = this.build();
  }
  grow(ms: number) { if (!this.ready && spend(ms, () => !!this.work.next().done)) this.ready = true; return this.ready; }
  private inst(g: THREE.BufferGeometry, mat: THREE.Material, n: number) { const a = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage), m = new THREE.InstancedMesh(g, mat, n); g.setAttribute('aInst', a); m.frustumCulled = false; m.count = 0; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.bin.push(g, m); this.group.add(m); return { m, a }; }
  private *build(): Generator<void> {
    const kinds = [...new Set(this.rides.map((r) => r.car.kind))]; for (const kind of kinds) { const n = this.rides.filter((r) => r.car.kind === kind).length, f: Fleet = { kind, mesh: [], inst: [], lamps: [] }; for (const fine of [true, false]) { const j = make(kind, fine); yield; yield* shine(j); if (fine) f.lamps = j.lamps; const { m, a } = this.inst(j.k.build(), this.skin, n); f.mesh.push(m); f.inst.push(a); yield; } this.fleets.push(f); }
    for (const [fine, big] of [[true, true], [true, false], [false, false]] as const) { const { m, a } = this.inst(wheel(fine, big ? 18 : fine ? 9 : 5).build(), this.skin, big ? 8 : 420); this.wheels.push(m); this.wInst.push(a); yield; }
    { const k = new Kit(); k.mat(STEEL, K.metal).box(0, -1.7, 0, 2, 3.4, 1); const { m, a } = this.inst(k.build(), this.skin, 4); for (let i = 0; i < 4; i++) a.setXYZW(i, 1, 1, 0, 0); this.rods = m; }
    const skin = paneSkin(this.world, this.time); this.bin.push(skin); const { m, a } = this.inst(panes(), skin, this.rides.filter((r) => r.car.kind in GLASS).length || 1); this.glass = m; this.gInst = a;
  }
  /** Where every carriage is. `at` is the line, `head` where the front of the engine is on it, `from` what the line is measured from, less the anchor of the group. */
  set(head: number, at: (s: number, o: Spot) => Spot, ox: number, oy: number, oz: number, eye: V3) {
    for (const r of this.rides) {
      if (r.loose) { const e = r.loose.elements; r.m.copy(r.loose); r.m.setPosition(e[12]! + ox, e[13]! + oy, e[14]! + oz); }
      else { const c = head - r.car.back, h = r.car.len * 0.33; at(c + h, s0); at(c - h, s1); vc.set(s1.px - s0.px, s1.py - s0.py, s1.pz - s0.pz).normalize(); vb.set(s0.ux + s1.ux, s0.uy + s1.uy, s0.uz + s1.uz); va.crossVectors(vb, vc).normalize(); vb.crossVectors(vc, va); r.m.makeBasis(va, vb, vc).setPosition((s0.px + s1.px) / 2 + ox, (s0.py + s1.py) / 2 + oy, (s0.pz + s1.pz) / 2 + oz); }
      const e = r.m.elements; r.far = Math.hypot(e[12]! - eye.x, e[13]! - eye.y, e[14]! - eye.z);
    }
  }
  /** Fills in what is drawn. */
  update(dt: number, time: number, speed: number) {
    if (!this.ready) return; this.time.value = time % 3600; this.rolled += speed * dt * (1 - this.skid);
    for (const f of this.fleets) { let a = 0, b = 0; for (const r of this.rides) { if (r.car.kind !== f.kind || !r.on) continue; const fine = r.far < this.near + r.car.len; const i = fine ? a++ : b++, k = fine ? 0 : 1; f.mesh[k]!.setMatrixAt(i, r.m); f.inst[k]!.setXYZW(i, r.heat, r.light, r.car.seed, r.hurt); } f.mesh[0]!.count = a; f.mesh[1]!.count = b; for (const k of [0, 1]) { f.mesh[k]!.visible = f.mesh[k]!.count > 0; if (f.mesh[k]!.visible) { f.mesh[k]!.instanceMatrix.needsUpdate = true; f.inst[k]!.needsUpdate = true; } } }
    let g = 0; const n = [0, 0, 0]; const put = (k: number, r: Ride, x: number, y: number, z: number, R: number) => { if (n[k]! >= this.wheels[k]!.instanceMatrix.count) return; q0.setFromAxisAngle(ax, -this.rolled / R - (x > 0 ? 0 : Math.PI / 2)); mb.compose(va.set(x, y, z), q0, vd.set(R, R, R)); if (x < 0) mb.multiply(TURN); m4.multiplyMatrices(r.m, mb); this.wInst[k]!.setXYZW(n[k]!, 1, 1, 0, 0); this.wheels[k]!.setMatrixAt(n[k]!++, m4); };
    this.rods.count = 0;
    for (const r of this.rides) {
      if (!r.on) continue; const kind = GLASS[r.car.kind]; if (kind !== undefined) { this.gInst.setXYZW(g, kind, r.light, r.car.seed, r.hurt); this.glass.setMatrixAt(g++, r.m); } if (r.far > 5200) continue;
      if (r.car.kind === 'engine') { for (const s of [-1, 1]) { for (const z of WHEELS) put(0, r, s * (GAUGE + 4), BIG, z, BIG); for (const [z, R] of SMALL) put(1, r, s * GAUGE, R, z, R); this.rod(r, s); } }
      else { const k = r.far < 900 ? 1 : 2; for (const s of [-1, 1]) for (const q of [-1, 1]) for (const d of [-13, 13]) put(k, r, s * GAUGE, 7, q * (r.car.len / 2 - 38) + d, 7); }
    }
    this.wheels.forEach((w, k) => { w.count = n[k]!; w.visible = w.count > 0; if (w.visible) { w.instanceMatrix.needsUpdate = true; this.wInst[k]!.needsUpdate = true; } }); this.glass.count = g; this.glass.visible = g > 0; if (g) { this.glass.instanceMatrix.needsUpdate = true; this.gInst.needsUpdate = true; } this.rods.visible = this.rods.count > 0; if (this.rods.visible) this.rods.instanceMatrix.needsUpdate = true;
  }
  /** The rod that joins the great wheels, and the one from the cylinder. */
  private rod(r: Ride, s: number) {
    const a = -this.rolled / BIG - (s > 0 ? 0 : Math.PI / 2), y = BIG - Math.cos(a) * 13, z = -Math.sin(a) * 13, x = s * (GAUGE + 14), bar = (z0: number, y0: number, z1: number, y1: number, X: number) => { const l = Math.hypot(z1 - z0, y1 - y0); q0.setFromAxisAngle(ax, -Math.atan2(y1 - y0, z1 - z0)); mb.compose(va.set(X, (y0 + y1) / 2, (z0 + z1) / 2), q0, vd.set(1, 1, l)); m4.multiplyMatrices(r.m, mb); this.rods.setMatrixAt(this.rods.count++, m4); };
    bar(WHEELS[0] + z - 5, y, WHEELS[3] + z + 5, y, x); const cz = WHEELS[1] + z - Math.sqrt(Math.max(1, 78 * 78 - (y - BIG) ** 2)); bar(cz, BIG, WHEELS[1] + z, y, x + s * 2.4);
  }
  /** Where the lamps of a ride are, for whoever draws the glare. */
  lampsOf(kind: CarKind) { return this.fleets.find((f) => f.kind === kind)?.lamps ?? NONE; }
  dispose() { this.group.removeFromParent(); for (const b of this.bin) b.dispose(); }
}
const NONE: Lamp[] = [], TURN = new THREE.Matrix4().makeRotationY(Math.PI);

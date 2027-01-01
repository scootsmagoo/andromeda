import * as THREE from 'three';
import { clamp, damp, lerp, saturate, type Rgb } from '../core/math';
import { Rng } from '../core/rng';
import { DROP, MOUNTS, WHEEL_R } from '../game/rover-sim';
import type { Paint, RoverSave } from '../universe/rover';
import { openMaterial } from './openkit';
import { COLONY } from './colonykit';
import { FxFollow } from './life-mesh';
import { Glints, K, Kit, hullUniforms, type HullUniforms, type Ring } from './stationkit';
import type { PlanetBody } from './planet';
import type { World } from './world';

/** The rover to look at: a painted tub between six wheels on arms that really move, a cage over it, and whatever has been bolted on since. Nose -Z, metres, origin at its middle. */

type P3 = Ring[0];
type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const STEEL: Rgb = [0.24, 0.24, 0.245], RUBBER: Rgb = [0.022, 0.022, 0.024], SEAT: Rgb = [0.12, 0.055, 0.03], WARM: Rgb = [1, 0.86, 0.62];
/** Where people sit: the driver, then the two behind. Seat height, and the wheel in front of the first. */
export const SEATS: readonly P3[] = [[0, 0.33, -0.42], [-0.37, 0.39, 0.52], [0.37, 0.39, 0.52]];
/** Eyes of whoever drives; where the roof tool turns; where the cable comes out; the back of the rack; headlamps. */
export const EYE = V(0, 1.1, -0.2), ROOF = V(0, 1.6, 0.2), CABLE = V(0, 0.16, -2.34), RACK = V(0, 0.55, 1.62), HEADS: readonly P3[] = [[-0.46, 0.34, -2.13], [0.46, 0.34, -2.13]], TAILS: readonly P3[] = [[-0.5, 0.36, 2.2], [0.5, 0.36, 2.2]];

/** A box section with its corners taken off. */
function slab(z: number, w: number, y0: number, y1: number, r: number, top = 1): Ring {
  const out: Ring = [], put = (x: number, y: number, a: number) => { for (let i = 0; i <= 2; i++) { const t = a + (i / 2) * (Math.PI / 2); out.push([x + Math.cos(t) * r, y + Math.sin(t) * r, z]); } };
  const wt = w * top; put(wt - r, y1 - r, 0); put(-wt + r, y1 - r, Math.PI / 2); put(-w + r, y0 + r, Math.PI); put(w - r, y0 + r, Math.PI * 1.5);
  return out;
}
/** Pipe through points, with proper elbows. */
function pipe(k: Kit, pts: readonly P3[], r: number, n = 8) { pts.forEach((p, i) => { if (i) k.rod(pts[i - 1]!, p, r, n); if (i && i < pts.length - 1) k.ball(...p, r * 1.02, n); }); }
const both = (k: Kit, fn: (s: 1 | -1) => void) => { fn(1); fn(-1); void k; };

function drawHull(P: Paint, parts: RoverSave['parts']): Kit {
  const k = new Kit(), main = P.main, alt = P.alt, trim = P.trim;
  k.fine = 4;
  // The tub, low and narrow at the nose, widest where people sit.
  k.mat(main, K.hull, 3).loft([slab(-2.2, 0.46, 0.06, 0.34, 0.07), slab(-2.08, 0.6, 0, 0.46, 0.09), slab(-1.62, 0.66, -0.06, 0.6, 0.1, 0.94), slab(-1.2, 0.72, -0.07, 0.68, 0.1, 0.9), slab(-1.02, 0.8, -0.07, 0.7, 0.1, 0.92)], { crease: 0.55 });
  k.mat(main, K.hull, 5).loft([slab(1.02, 0.8, -0.07, 0.56, 0.1), slab(1.6, 0.74, -0.05, 0.52, 0.09), slab(2.14, 0.68, 0.02, 0.48, 0.08), slab(2.22, 0.58, 0.08, 0.42, 0.06)], { crease: 0.55 });
  // Underneath, and the sills either side of the seats.
  k.fine = 2; k.mat(alt, K.metal, 1).loft([slab(-2.0, 0.42, -0.1, 0.08, 0.05), slab(-1.4, 0.62, -0.17, 0.06, 0.06), slab(1.7, 0.62, -0.17, 0.06, 0.06), slab(2.1, 0.45, -0.08, 0.1, 0.05)]);
  k.box(0, 0.02, 0, 1.5, 0.05, 2.1); k.fine = 4;
  both(k, (s) => {
    k.mat(main, K.hull, 7).loft([[-1.02, 0.7, 0.1], [-0.86, 0.6, 0.12], [0.62, 0.55, 0.12], [1.02, 0.57, 0.1]].map(([z, h, t]) => { const r = slab(z!, 0.075, -0.09, h!, 0.035, 0.7); return r.map(([x, y, q]) => [x + s * (0.84 - y * 0.05) - 0 * t!, y, q] as P3); }), { crease: 0.6 });
    // One line down the side, which is what makes it look as if somebody cared.
    k.mat(trim, K.metal, 2); k.quad(...(s > 0 ? [[0.908, 0.3, 0.98], [0.908, 0.3, -0.98], [0.9, 0.36, -0.98], [0.9, 0.36, 0.98]] : [[-0.908, 0.3, -0.98], [-0.908, 0.3, 0.98], [-0.9, 0.36, 0.98], [-0.9, 0.36, -0.98]]) as [P3, P3, P3, P3]);
  });
  k.fine = 2;
  // Bonnet: a dark spine with slots, two round lamps with a brow over them, and the drum the cable lives on.
  k.mat(alt, K.metal, 6); k.at(0, 0.45, -2.06, () => k.box(0, 0, 0.52, 0.5, 0.05, 1.05, 0.02), 0, -0.21); k.mat([0.02, 0.02, 0.02]); for (let i = 0; i < 5; i++) k.box(0, 0.563 + i * 0.031, -1.86 + i * 0.145, 0.38, 0.014, 0.05);
  for (const [x, y, z] of HEADS) k.at(x, y, z + 0.06, () => { k.mat(alt).lathe([[0, -0.12], [0.16, -0.12], [0.165, 0.05], [0.135, 0.07], [0.125, 0.03], [0, 0.02]], 20); k.mat(trim).lathe([[0.166, 0.02], [0.172, 0.03], [0.166, 0.045]], 20); }, 0, -Math.PI / 2);
  k.mat(alt).box(0, 0.06, -2.28, 0.62, 0.2, 0.16, 0.03); k.mat(STEEL); k.rod([-0.2, 0.16, -2.35], [0.2, 0.16, -2.35], 0.055, 12); k.mat([0.3, 0.27, 0.2]); k.rod([-0.14, 0.16, -2.35], [0.14, 0.16, -2.35], 0.075, 12);
  k.mat(alt); pipe(k, [[-0.72, 0.02, -2.12], [-0.66, 0.05, -2.42], [0.66, 0.05, -2.42], [0.72, 0.02, -2.12]], 0.035); pipe(k, [[-0.42, 0.05, -2.42], [-0.4, 0.27, -2.4], [0.4, 0.27, -2.4], [0.42, 0.05, -2.42]], 0.026);
  k.mat(trim); both(k, (s) => k.at(s * 0.58, 0.06, -2.46, () => k.lathe([[0.03, -0.02], [0.055, -0.02], [0.055, 0.02], [0.03, 0.02], [0.03, -0.02]], 10), 0, Math.PI / 2));
  // The cage.
  k.mat(alt, K.metal, 8); const T = 0.034;
  both(k, (s) => {
    pipe(k, [[s * 0.76, 0.62, -1.04], [s * 0.66, 1.47, -0.52], [s * 0.66, 1.53, 0.1], [s * 0.66, 1.5, 1.0], [s * 0.72, 0.5, 1.24]], T); k.rod([s * 0.79, 0.52, 0.14], [s * 0.66, 1.53, 0.1], T, 8); k.rod([s * 0.66, 1.5, 1], [s * 0.6, 0.5, 2.06], T * 0.85, 8); k.rod([s * 0.785, 0.55, 0.14], [s * 0.67, 1.42, 0.98], T * 0.7, 6);
  });
  for (const [y, z] of [[1.47, -0.52], [1.53, 0.1], [1.5, 1]] as const) k.rod([-0.66, y, z], [0.66, y, z], T, 8);
  k.rod([-0.7, 1.1, 1.08], [0.7, 1.1, 1.08], T * 0.7, 6);
  // A lid to keep the weather off, thin, with a dip down the middle.
  k.fine = 4; k.mat(main, K.hull, 12).loft([-0.62, -0.5, 0.1, 0.72, 0.84].map((z, i) => { const w = [0.5, 0.6, 0.64, 0.62, 0.52][i]!, y = [1.49, 1.515, 1.565, 1.55, 1.53][i]!; return slab(z, w, y - 0.005, y + 0.035, 0.018); }), { crease: 0.6 }); k.fine = 2;
  k.mat(trim).box(0, 1.594, 0.06, 0.12, 0.012, 1.2);
  // Dash, column, and seats somebody has sat in.
  k.mat(alt, K.metal, 3).loft([slab(-1.08, 0.72, 0.46, 0.72, 0.05), slab(-0.96, 0.7, 0.42, 0.76, 0.05), slab(-0.88, 0.66, 0.44, 0.68, 0.04)]);
  k.glow([0.35, 0.85, 1], 1.1, K.lamp); k.at(0, 0.6, -0.872, () => { k.quad([-0.14, 0, 0], [0.14, 0, 0], [0.13, 0.075, -0.035], [-0.13, 0.075, -0.035]); }); k.glow([1, 0.6, 0.2], 1.4); for (const x of [-0.44, -0.36, 0.36, 0.44]) k.box(x, 0.6, -0.875, 0.045, 0.02, 0.02);
  k.mat(STEEL).rod([0, 0.52, -0.95], [0, 0.72, -0.8], 0.022, 6);
  SEATS.forEach(([x, y, z], i) => {
    const w = i ? 0.46 : 0.52; k.mat(SEAT, K.leaf, i); k.at(x, y - 0.1, z, () => { k.box(0, 0, 0, w, 0.11, 0.48, 0.045); k.at(0, 0.09, 0.22, () => { k.box(0, 0, 0, w, 0.62, 0.11, 0.045); k.box(0, 0.66, 0.01, 0.26, 0.17, 0.09, 0.035); }, 0, 0.17); both(k, (s) => k.box(s * w * 0.46, 0.06, 0.02, 0.07, 0.09, 0.4, 0.03)); });
    k.mat(alt).box(x, 0.05, z, w * 0.7, y - 0.13, 0.34, 0.02);
  });
  // Behind: a flat rack with a rail round it, fins, a mast and a spare wheel's worth of tools.
  k.mat(alt, K.deck, 2).box(0, 0.53, 1.62, 1.3, 0.03, 0.94); k.mat(STEEL); pipe(k, [[-0.68, 0.55, 1.2], [-0.68, 0.76, 1.2], [-0.68, 0.76, 2.1], [0.68, 0.76, 2.1], [0.68, 0.76, 1.2], [0.68, 0.55, 1.2]], 0.02, 6); for (const x of [-0.68, -0.23, 0.23, 0.68]) k.rod([x, 0.55, 2.1], [x, 0.76, 2.1], 0.016, 5); both(k, (s) => k.rod([s * 0.68, 0.55, 1.65], [s * 0.68, 0.76, 1.65], 0.016, 5));
  k.mat(alt).box(0, 0.1, 2.2, 0.62, 0.26, 0.07, 0.015); k.mat([0.02, 0.02, 0.02]); for (let i = 0; i < 6; i++) k.box(0, 0.13 + i * 0.038, 2.236, 0.52, 0.015, 0.02);
  for (const [x, y, z] of TAILS) { k.mat(alt).box(x, y - 0.075, z - 0.01, 0.3, 0.12, 0.06, 0.02); }
  k.mat(STEEL).rod([-0.6, 0.6, 1.16], [-0.6, 2.15, 1.3], 0.008, 4); k.glow([1, 0.12, 0.05], 5).ball(-0.6, 2.16, 1.3, 0.02, 8);
  k.mat(alt); pipe(k, [[-0.66, 0, 2.18], [-0.6, 0.02, 2.4], [0.6, 0.02, 2.4], [0.66, 0, 2.18]], 0.032);
  // Jets: a pair of cups on each side, larger once somebody has been at them.
  const j = 0.055 + 0.018 * parts.jets; both(k, (s) => { for (const z of [-0.82, 0.86]) k.at(s * 0.62, -0.17, z, () => { k.mat(STEEL).lathe([[j * 1.5, 0.05], [j * 0.8, 0.02], [j * 1.25, -0.07], [j * 1.05, -0.07], [j * 0.6, 0]], 14); if (parts.jets) k.mat(trim).lathe([[j * 1.52, 0.02], [j * 1.52, 0.05], [j * 1.3, 0.06]], 14); }); });
  extras(k, P, parts);
  return k;
}
/** What has been bolted on since, each where you would look for it. */
function extras(k: Kit, P: Paint, p: RoverSave['parts']) {
  const alt = P.alt, trim = P.trim;
  if (p.motor) both(k, (s) => { k.mat(STEEL); for (let i = 0; i < p.motor; i++) { pipe(k, [[s * (0.3 + i * 0.13), 0.5, 1.3], [s * (0.3 + i * 0.13), 0.38, 2.24], [s * (0.34 + i * 0.13), 0.48, 2.36]], 0.035, 8); } k.mat(trim).box(s * 0.4, 0.46, 1.22, 0.34, 0.08, 0.1, 0.02); });
  if (p.battery) for (let i = 0; i < p.battery; i++) both(k, (s) => { k.mat(alt, K.metal, 4).box(s * 0.98, 0.02, -0.82 + i * 1.66, 0.13, 0.26, 0.34, 0.03); k.glow([0.25, 0.8, 1], 3); k.box(s * 1.05, 0.06, -0.82 + i * 1.66, 0.012, 0.17, 0.03); k.mat(trim).box(s * 0.98, 0.27, -0.82 + i * 1.66, 0.11, 0.025, 0.28, 0.008); });
  if (p.armour) both(k, (s) => {
    k.fine = 5; const x = s * 0.955, plate = (z0: number, z1: number, y0: number, y1: number, c: Rgb) => { k.mat(c, K.hull, 21 + z0); k.at(x, 0, 0, () => k.box(0, y0, (z0 + z1) / 2, 0.045, y1 - y0, z1 - z0, 0.018), 0, 0, s * 0.06); };
    plate(-0.62, 0.62, 0.06, 0.52, alt); if (p.armour > 1) { plate(-0.98, -0.66, 0.12, 0.64, P.main); plate(0.66, 0.98, 0.12, 0.54, P.main); k.mat(alt, K.hull, 30); k.at(0, 0.3, -2.3, () => k.box(0, 0, 0, 1.1, 0.1, 0.05, 0.015)); } k.fine = 2;
    k.mat(trim); for (const z of [-0.52, -0.18, 0.18, 0.52]) for (const y of [0.14, 0.44]) k.ball(s * (0.985 - y * 0.06), y, z, 0.018, 6);
  });
  if (p.lights) { k.mat(alt).box(0, 1.55, -0.6, 1.08, 0.05, 0.09, 0.015); for (const x of [-0.42, -0.14, 0.14, 0.42]) k.at(x, 1.67, -0.62, () => k.mat(alt).lathe([[0, -0.07], [0.075, -0.06], [0.085, 0.04], [0.07, 0.05], [0.066, 0.02], [0, 0.015]], 14), 0, -Math.PI / 2); }
  if (p.springs) both(k, (s) => { for (const m of MOUNTS) if (Math.sign(m[0]) === s) k.mat(trim).at(s * 0.7, 0.5, m[2], () => k.lathe([[0.07, 0], [0.07, 0.05], [0.03, 0.07]], 10)); });
}
/** Panes of the screen, seen through. */
function drawGlass(): THREE.BufferGeometry {
  const p: number[] = [], q = (a: P3, b: P3, c: P3, d: P3) => p.push(...a, ...b, ...c, ...a, ...c, ...d);
  const x0 = 0.7, x1 = 0.61, y0 = 0.7, y1 = 1.43, z0 = -1, z1 = -0.56, bow = 0.13, N = 6;
  for (let i = 0; i < N; i++) { const u = (i / N) * 2 - 1, v = ((i + 1) / N) * 2 - 1, b = (t: number) => bow * (1 - t * t); q([v * x0, y0, z0 - b(v)], [u * x0, y0, z0 - b(u)], [u * x1, y1, z1 - b(u) * 0.8], [v * x1, y1, z1 - b(v) * 0.8]); }
  for (const s of [1, -1]) q([s * 0.77, 0.62, -0.98], [s * 0.795, 0.6, -0.5], [s * 0.7, 1.15, -0.5], [s * 0.7, 1.15, -0.72]);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.computeVertexNormals(); return g;
}
/** Axis along x, out to +x. */
function drawWheel(P: Paint, tyres: number): Kit {
  const k = new Kit(), w = 0.17 + 0.012 * tyres, R = WHEEL_R;
  k.at(0, 0, 0, () => {
    k.mat(RUBBER, K.leaf).lathe([[0.27, -w * 0.8], [0.36, -w], [R - 0.06, -w * 1.02], [R - 0.022, -w * 0.82], [R - 0.012, 0], [R - 0.022, w * 0.82], [R - 0.06, w * 1.02], [0.36, w], [0.27, w * 0.8]], 30, { crease: 0.5 });
    // Cleats, in two rows that do not agree.
    const n = 20; for (let i = 0; i < n * 2; i++) { const s = i & 1 ? 1 : -1, a = (i / (n * 2)) * Math.PI * 2; k.at(Math.cos(a) * (R - 0.022), s * w * 0.48, Math.sin(a) * (R - 0.022), () => { k.mat(RUBBER, K.leaf, i & 3); k.box(0, -w * 0.44, 0, 0.05, w * 0.88, 0.062, 0.012); if (tyres) { k.mat(STEEL).box(0.026, -0.018, 0, 0.014 + 0.006 * tyres, 0.036, 0.03, 0.005); } }, -a, 0, s * 0.03); }
    k.mat(P.alt).lathe([[0.2, -w * 0.72], [0.285, -w * 0.8], [0.285, w * 0.8], [0.262, w * 0.86], [0.24, w * 0.5], [0.09, w * 0.32], [0.08, w * 0.9], [0.05, w * 1.02], [0, w * 1.02]], 24, { crease: 0.45 });
    k.mat(P.trim).lathe([[0.288, w * 0.74], [0.272, w * 0.9], [0.256, w * 0.86]], 24);
    for (let i = 0; i < 6; i++) k.at(0, w * 0.52, 0, () => { k.mat(P.main, K.metal, i).loft([[0.075, 0.05], [0.25, 0.032]].map(([r, h]): Ring => [[r!, -0.03, -h!], [r!, 0.028, -h! * 0.7], [r!, 0.028, h! * 0.7], [r!, -0.03, h!]])); }, (i / 6) * Math.PI * 2);
    k.mat(STEEL).lathe([[0, -w * 0.9], [0.12, -w * 0.9], [0.14, -w * 0.5], [0.14, 0]], 14);
  }, 0, 0, -Math.PI / 2);
  return k;
}
/** Rides on the hub and turns with it, so that it never has to be far from its wheel. Outboard is +x. */
function drawGuard(P: Paint): Kit {
  const k = new Kit(), R = WHEEL_R + 0.085, n = 10, w = 0.215, a0 = 0.5, a1 = Math.PI - 0.32, arc = (r: number, a: number, x: number): P3 => [x, Math.sin(a) * r, -Math.cos(a) * r];
  k.fine = 4; k.mat(P.main, K.hull, 9).loft(Array.from({ length: n + 1 }, (_, j) => { const a = lerp(a0, a1, j / n), lip = j === 0 || j === n ? 0.02 : 0; return [arc(R - lip, a, -w), arc(R + 0.03 - lip, a, -w + 0.03), arc(R + 0.045 - lip, a, 0), arc(R + 0.03 - lip, a, w - 0.03), arc(R - lip, a, w), arc(R - 0.016 - lip, a, 0)]; }), { crease: 0.5 });
  k.fine = 2; k.mat(P.trim, K.metal, 4); for (let j = 0; j < n; j++) { const a = lerp(a0, a1, j / n), b = lerp(a0, a1, (j + 1) / n), x = w + 0.002; k.quad(arc(R + 0.004, b, x), arc(R + 0.004, a, x), arc(R + 0.026, a, x * 0.95), arc(R + 0.026, b, x * 0.95)); }
  k.mat(P.alt); for (const a of [0.9, 2.1]) pipe(k, [[-0.23, 0, 0], arc(R * 0.72, a, -0.25), arc(R, a, -0.19)], 0.018, 6);
  return k;
}
/** From the body at 0 out along x to 1, to be stretched. */
function drawArm(P: Paint): Kit {
  const k = new Kit(); k.mat(P.alt, K.metal, 2);
  for (const s of [-1, 1]) k.loft([[0, 0.034, 0.05, 0.17], [0.55, 0.03, 0.045, 0.09], [0.96, 0.034, 0.05, 0.035]].map(([x, h, d, z]): Ring => { const c = s * z!; return [[x!, -h!, c - d! / 2], [x!, h!, c - d! / 2], [x!, h!, c + d! / 2], [x!, -h!, c + d! / 2]]; }));
  k.bar([0.3, 0, -0.12], [0.3, 0, 0.12], 0.05, 0.04); k.mat(STEEL).ball(0.98, 0, 0, 0.065, 10); return k;
}
/** From its foot at 0 up to 1, to be squashed. */
function drawSpring(P: Paint, up: number): Kit {
  const k = new Kit(); k.mat(STEEL).lathe([[0.022, 0], [0.022, 1]], 8); k.mat(P.alt).lathe([[0.04, 0.55], [0.04, 1]], 10);
  k.mat(up ? P.trim : [0.4, 0.4, 0.4]); const n = 60, turns = 6; let was: P3 | null = null; for (let i = 0; i <= n; i++) { const a = (i / n) * turns * Math.PI * 2, q: P3 = [Math.cos(a) * 0.062, 0.12 + (i / n) * 0.76, Math.sin(a) * 0.062]; if (was) k.rod(was, q, 0.011 + 0.003 * up, 4); was = q; }
  return k;
}
function drawHelm(P: Paint): Kit { const k = new Kit(); k.mat(P.alt, K.leaf); const n = 20, R = 0.17; for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, b = ((i + 1) / n) * Math.PI * 2; if (Math.sin((a + b) / 2) > 0.86) continue; k.rod([Math.cos(a) * R, Math.sin(a) * R, 0], [Math.cos(b) * R, Math.sin(b) * R, 0], 0.016, 7); } k.mat(P.trim).box(0, -0.03, -0.01, 0.12, 0.06, 0.03, 0.01); k.mat(STEEL); for (const s of [-1, 1]) k.bar([0, 0, 0], [s * R, 0.02, 0], 0.026, 0.012); return k; }
/** The part of a roof tool that turns, and the part that nods. Fires toward -Z. */
function drawTool(P: Paint, tool: RoverSave['tool'], level: number): Kit {
  const k = new Kit(), alt = P.alt;
  if (tool === 'cutter') { k.mat(P.main, K.metal).loft([slab(0.24, 0.09, -0.07, 0.07, 0.03), slab(0.1, 0.13, -0.09, 0.1, 0.04), slab(-0.12, 0.12, -0.08, 0.09, 0.04), slab(-0.22, 0.08, -0.06, 0.06, 0.03)]); k.mat([0.42, 0.24, 0.1]); for (let i = 0; i < 4; i++) k.at(0, 0, -0.27 - i * 0.045, () => k.lathe([[0, -0.008], [0.072 - i * 0.004, -0.008], [0.072 - i * 0.004, 0.008], [0, 0.008]], 14), 0, Math.PI / 2); k.mat(STEEL).rod([0, 0, -0.2], [0, 0, -0.52], 0.034, 12); k.mat(alt); k.rod([0, 0, -0.5], [0, 0, -0.6], 0.05, 14, 0.042, true); k.glow([[1, 0.4, 0.1], [1, 0.7, 0.15], [0.2, 0.75, 1]][Math.min(2, level)] as Rgb, 4).ball(0, 0, -0.6, 0.03, 10); }
  else if (tool === 'gun') { k.mat(alt).loft([slab(0.3, 0.12, -0.08, 0.08, 0.03), slab(0.05, 0.16, -0.1, 0.11, 0.04), slab(-0.2, 0.13, -0.08, 0.08, 0.03)]); for (const s of [-1, 1]) { k.mat(STEEL).rod([s * 0.075, 0, -0.15], [s * 0.075, 0, -0.86], 0.026, 10); k.mat(alt); k.rod([s * 0.075, 0, -0.18], [s * 0.075, 0, -0.5], 0.042, 10, 0.036); k.rod([s * 0.075, 0, -0.8], [s * 0.075, 0, -0.92], 0.038, 10, 0.038, true); k.mat(P.trim).at(s * 0.17, 0, 0.06, () => k.lathe([[0, -0.05], [0.09, -0.05], [0.09, 0.05], [0, 0.05]], 14), 0, 0, Math.PI / 2); } if (level > 1) { k.glow([0.3, 0.9, 1], 3); for (const s of [-1, 1]) k.box(s * 0.075, 0.035, -0.42, 0.02, 0.012, 0.3); } }
  else { k.mat(alt).loft([slab(0.2, 0.1, -0.07, 0.07, 0.03), slab(-0.18, 0.1, -0.07, 0.07, 0.03)]); k.mat(STEEL).rod([0, 0, -0.1], [0, 0, -0.42], 0.045, 12); k.mat(P.trim); k.rod([0, 0, -0.42], [0, 0, -0.6], 0.03, 8, 0.004); for (let i = 0; i < 3; i++) { const a = (i / 3) * 6.283 + 0.5; k.bar([0, 0, -0.52], [Math.cos(a) * 0.09, Math.sin(a) * 0.09, -0.42], 0.02, 0.012); } }
  return k;
}
function drawMount(P: Paint): Kit { const k = new Kit(); k.mat(P.alt).lathe([[0.17, -0.04], [0.16, 0], [0.1, 0.03], [0.07, 0.1], [0, 0.1]], 18); k.mat(P.trim).lathe([[0.172, -0.03], [0.176, -0.015], [0.166, 0]], 18); k.mat(P.alt); for (const s of [-1, 1]) k.box(s * 0.16, 0.06, 0, 0.03, 0.2, 0.1, 0.01); k.box(0, 0.05, 0, 0.34, 0.03, 0.1, 0.01); return k; }
function drawCrate(i: number): Kit { const k = new Kit(), c: Rgb = [[0.3, 0.27, 0.2], [0.16, 0.19, 0.2], [0.34, 0.14, 0.05]][i % 3] as Rgb; k.mat(c, K.box, i).box(0, 0.02, 0, 0.5, 0.36, 0.42, 0.02); k.mat(STEEL); for (const x of [-0.24, 0.24]) k.box(x, 0, 0, 0.05, 0.4, 0.46, 0.01); k.mat([0.05, 0.05, 0.05]).box(0, 0.38, 0, 0.12, 0.02, 0.1); return k; }

/** Whole and in the open, with some soot where it has been unlucky. */
function dress(k: Kit): THREE.BufferGeometry { const g = k.build(), n = g.getAttribute('position').count, t = new Float32Array(n * 4); for (let i = 0; i < n; i++) t[i * 4 + 3] = 1; g.setAttribute('aTorn', new THREE.BufferAttribute(t, 4)); return g; }

/** How it is just now, for whoever draws it. */
export interface RoverPose {
  wheels: readonly { drop: number; steer: number; turned: number }[]; /** -1 to 1. */ helm: number;
  lights: number; brake: number; back: boolean; /** Roof tool, about up and then up and down, radians in its own axes. */ yaw: number; pitch: number;
}
const TAIL_ON = new THREE.Color(1, 0.05, 0.02);

export class RoverLook {
  readonly root = new THREE.Group();
  /** What has settled on it: colour, and how much. */
  readonly cover = { value: new THREE.Vector4(0.3, 0.25, 0.2, 0.12) };
  private u: HullUniforms; private mat: THREE.MeshStandardMaterial;
  private hull: THREE.Mesh; private wheels: THREE.InstancedMesh; private guards: THREE.InstancedMesh; private arms: THREE.InstancedMesh; private springs: THREE.InstancedMesh; private helm: THREE.Mesh; private head = new THREE.Group(); private gunMount: THREE.Mesh; private tool: THREE.Mesh; private glass: THREE.Mesh; private crates: THREE.InstancedMesh;
  private front: THREE.InstancedMesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>; private bar: THREE.InstancedMesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>; private rear: THREE.InstancedMesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private glints: Glints; private key = ''; private toolKey = ''; private worn = -1; private clean: Float32Array | null = null; private shown = 0; private parts: RoverSave['parts'] | null = null;

  constructor(private world: World, readonly body: PlanetBody) {
    this.u = hullUniforms(world.tex.detail, COLONY, null); this.mat = openMaterial(body.lit, this.u, this.cover);
    const none = new THREE.BufferGeometry(), inst = (n: number) => { const m = new THREE.InstancedMesh(none, this.mat, n); m.frustumCulled = false; return m; }, one = () => new THREE.Mesh(none, this.mat);
    this.hull = one(); this.helm = one(); this.gunMount = one(); this.tool = one(); this.wheels = inst(6); this.guards = inst(6); this.arms = inst(12); this.springs = inst(6); this.crates = inst(4); this.crates.count = 0;
    this.glass = new THREE.Mesh(drawGlass(), new THREE.MeshStandardMaterial({ color: 0x0a1216, roughness: 0.05, metalness: 0.3, transparent: true, opacity: 0.2, side: THREE.DoubleSide, depthWrite: false }));
    const lamp = (r: number, n: number) => { const m = new THREE.InstancedMesh(new THREE.CircleGeometry(r, 18), new THREE.MeshBasicMaterial({ color: 0 }), n); m.frustumCulled = false; return m; };
    this.front = lamp(0.122, 2); this.bar = lamp(0.066, 4); this.rear = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.26, 0.07), new THREE.MeshBasicMaterial({ color: 0 }), 2);
    const M = new THREE.Matrix4(), turn = new THREE.Matrix4().makeRotationY(Math.PI);
    HEADS.forEach(([x, y, z], i) => this.front.setMatrixAt(i, M.makeTranslation(x, y, z + 0.035).multiply(turn))); [-0.42, -0.14, 0.14, 0.42].forEach((x, i) => this.bar.setMatrixAt(i, M.makeTranslation(x, 1.67, -0.645).multiply(turn))); TAILS.forEach(([x, y, z], i) => this.rear.setMatrixAt(i, M.makeTranslation(x, y - 0.012, z + 0.025)));
    this.head.position.copy(ROOF); this.tool.position.y = 0.17; this.head.add(this.gunMount, this.tool);
    this.helm.position.set(0, 0.74, -0.785); this.helm.rotation.order = 'XYZ';
    for (const m of [this.hull, this.helm, this.gunMount, this.tool, this.wheels, this.guards, this.arms, this.springs, this.crates]) { m.castShadow = true; m.receiveShadow = true; }
    this.glints = new Glints(12, world.pipe.depthUniforms, this.u.uTime!);
    this.root.add(this.hull, this.wheels, this.guards, this.arms, this.springs, this.crates, this.helm, this.head, this.glass, this.front, this.bar, this.rear);
    this.fx = new FxFollow(body.group); this.fx.add(this.glints.mesh); world.fx.add(this.fx); body.group.add(this.root);
  }
  private fx: FxFollow;
  private swap(m: THREE.Mesh, k: Kit) { if (m.geometry.getAttribute('position')) m.geometry.dispose(); m.geometry = dress(k); }

  /** Builds it again if anything about it has changed. */
  fit(s: RoverSave, P: Paint) {
    const key = `${P.id}${Object.values(s.parts).join('')}`;
    if (key !== this.key) {
      this.key = key; this.parts = { ...s.parts };
      this.swap(this.hull, drawHull(P, s.parts)); this.swap(this.wheels, drawWheel(P, s.parts.tyres)); this.swap(this.guards, drawGuard(P)); this.swap(this.arms, drawArm(P)); this.swap(this.springs, drawSpring(P, s.parts.springs)); this.swap(this.helm, drawHelm(P)); this.swap(this.gunMount, drawMount(P)); this.swap(this.crates, drawCrate(1));
      this.clean = (this.hull.geometry.getAttribute('position').array as Float32Array).slice(); this.worn = -1; this.toolKey = ''; this.bar.visible = s.parts.lights > 0;
    }
    const t = `${key}${s.tool}`;
    if (t !== this.toolKey) { this.toolKey = t; this.swap(this.tool, drawTool(P, s.tool, s.tool === 'gun' ? s.parts.gun : s.tool === 'cutter' ? s.parts.cutter : 0)); }
    if (Math.abs(s.hull - this.worn) > 0.04 || (s.hull === 1) !== (this.worn === 1)) this.wear(s.hull);
    if (s.rack.length !== this.shown) { this.shown = s.rack.length; this.crates.count = Math.min(4, this.shown); for (let i = 0; i < this.crates.count; i++) this.crates.setMatrixAt(i, m4.makeRotationY((i % 2 ? 0.12 : -0.07) + i).setPosition(i & 1 ? 0.31 : -0.31, 0.56 + (i >> 1) * 0.4, 1.6 + (i % 3) * 0.04)); this.crates.instanceMatrix.needsUpdate = true; }
  }
  /** Soot by how bad it is, always in the same places. */
  private wear(hull: number) {
    const g = this.hull.geometry, t = g.getAttribute('aTorn') as THREE.BufferAttribute, p = this.clean!, r = new Rng(77), bad = saturate(1 - hull), at = Array.from({ length: 9 }, () => [r.range(-0.9, 0.9), r.range(0, 1.1), r.range(-2.2, 2.2), r.range(0.3, 0.8)] as const);
    if (hull === 1) (g.getAttribute('position') as THREE.BufferAttribute).copyArray(p).needsUpdate = true;
    for (let i = 0; i < t.count; i++) { let k = bad * 0.18; for (const [x, y, z, w] of at) k = Math.max(k, bad * 1.25 * saturate(1 - Math.hypot(p[i * 3]! - x, p[i * 3 + 1]! - y, p[i * 3 + 2]! - z) / (w * (0.5 + bad)))); t.setY(i, k); }
    t.needsUpdate = true; this.worn = hull;
  }
  /** Bends the panel at a place, its own axes. */
  dent(at: V3, n: V3, k: number) {
    const a = this.hull.geometry.getAttribute('position') as THREE.BufferAttribute, w = 0.3 + 0.25 * k, d = Math.min(0.13, 0.03 + 0.07 * k);
    for (let i = 0; i < a.count; i++) { const x = a.getX(i), y = a.getY(i), z = a.getZ(i), l = Math.hypot(x - at.x, y - at.y, z - at.z); if (l > w) continue; const f = d * (1 - l / w) ** 1.5; const c = this.clean!, gone = Math.hypot(x - c[i * 3]!, y - c[i * 3 + 1]!, z - c[i * 3 + 2]!); if (gone > 0.2) continue; a.setXYZ(i, x + n.x * f, y + n.y * f, z + n.z * f); }
    a.needsUpdate = true;
  }

  /** Planet axes. */
  put(pos: V3, quat: THREE.Quaternion) { this.root.position.copy(pos); this.root.quaternion.copy(quat); }
  show(time: number, p: RoverPose) {
    this.u.uTime!.value = time % 3600;
    MOUNTS.forEach((m, i) => {
      const w = p.wheels[i]!, s = Math.sign(m[0]), y = m[1] - w.drop, hub = va.set(m[0], y, m[2]);
      qa.setFromAxisAngle(Y, w.steer); if (s < 0) this.guards.setMatrixAt(i, m4.compose(hub, qa, vd.set(-1, 1, 1))); else this.guards.setMatrixAt(i, m4.compose(hub, qa, ONE)); if (s < 0) qa.multiply(FLIP); qb.setFromAxisAngle(X, -s * w.turned); qa.multiply(qb);
      this.wheels.setMatrixAt(i, m4.compose(hub, qa, ONE));
      // Arms: a low one that carries it and a thin one over that, both hinged at the tub.
      for (const [k, y0, x0, y1] of [[0, -0.06, 0.52, -0.03], [1, 0.17, 0.58, 0.14]] as const) { const a = vb.set(s * x0, y0, m[2]), b = vc.set(m[0] - s * 0.13, y + y1, m[2]).sub(a), l = b.length(); qa.setFromUnitVectors(X, b.divideScalar(l)); if (s < 0) qa.multiply(qb.setFromAxisAngle(X, Math.PI)); this.arms.setMatrixAt(i * 2 + k, m4.compose(a, qa, vd.set(l, k ? 0.6 : 1, k ? 0.62 : 1))); }
      const foot = vb.set(m[0] - s * 0.27, y + 0.02, m[2] + 0.03), top = vc.set(s * 0.7, 0.53, m[2] + 0.03).sub(foot), l = top.length(); this.springs.setMatrixAt(i, m4.compose(foot, qa.setFromUnitVectors(Y, top.divideScalar(l)), vd.set(1, l, 1)));
    });
    this.wheels.instanceMatrix.needsUpdate = this.guards.instanceMatrix.needsUpdate = this.arms.instanceMatrix.needsUpdate = this.springs.instanceMatrix.needsUpdate = true;
    this.helm.rotation.set(-0.62, 0, p.helm * 1.7);
    this.head.rotation.y = p.yaw; this.tool.rotation.x = p.pitch;
    // Lamps are as bright to the eye by day as by night, or by night they would be suns.
    const eye = clamp(0.36 / Math.max(this.world.pipe.exposure, 0.05), 0.2, 1.4), L = p.lights;
    this.front.material.color.setRGB(...WARM).multiplyScalar((0.05 + 9 * L) * eye); this.bar.material.color.copy(this.front.material.color); this.rear.material.color.copy(TAIL_ON).multiplyScalar((0.06 + 0.9 * L + 7 * p.brake) * eye); if (p.back) this.rear.material.color.lerp(vcol.setRGB(4, 3.8, 3.4), 0.5);
    const G = this.glints; G.n = 0;
    if (L > 0.02) { for (const [x, y, z] of HEADS) G.add(x, y, z - 0.1, 0.75, 1.5 * L * eye, 1.25 * L * eye, 0.9 * L * eye); if (this.bar.visible) for (const x of [-0.42, -0.14, 0.14, 0.42]) G.add(x, 1.67, -0.72, 0.4, L * eye, 0.85 * L * eye, 0.65 * L * eye); }
    if (p.brake > 0.02 || L > 0.02) for (const [x, y, z] of TAILS) G.add(x, y, z + 0.1, 0.45, (0.25 * L + 1.3 * p.brake) * eye, 0.03, 0.02);
    G.flush();
    this.glints.mesh.position.copy(this.root.position); this.glints.mesh.quaternion.copy(this.root.quaternion); this.glints.mesh.visible = this.root.visible;
  }
  /** Settles a bit more dust on it, or washes some off. */
  dust(rgb: Rgb, want: number, rate: number, dt: number) { const c = this.cover.value, k = damp(rate, dt); c.w += (want - c.w) * k; const t = damp(rate * 1.5, dt); c.x += (rgb[0] - c.x) * t; c.y += (rgb[1] - c.y) * t; c.z += (rgb[2] - c.z) * t; }
  get studs() { return this.parts?.tyres ?? 0; }

  dispose() {
    this.body.group.remove(this.root); this.world.fx.remove(this.fx); this.glints.dispose();
    for (const m of [this.hull, this.helm, this.gunMount, this.tool, this.wheels, this.guards, this.arms, this.springs, this.crates, this.glass, this.front, this.bar, this.rear]) { m.geometry.dispose(); if (m instanceof THREE.InstancedMesh) m.dispose(); }
    for (const m of [this.glass, this.front, this.bar, this.rear]) (m.material as THREE.Material).dispose();
    this.mat.dispose();
  }
}
const X = V(1, 0, 0), Y = V(0, 1, 0), ONE = V(1, 1, 1), FLIP = new THREE.Quaternion().setFromAxisAngle(Y, Math.PI), m4 = new THREE.Matrix4(), qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), va = V(), vb = V(), vc = V(), vd = V(), vcol = new THREE.Color();
/** Standing on level ground. */
export const AT_REST: RoverPose = { wheels: MOUNTS.map(() => ({ drop: DROP * 0.72, steer: 0, turned: 0 })), helm: 0, lights: 0, brake: 0, back: false, yaw: 0, pitch: 0 };

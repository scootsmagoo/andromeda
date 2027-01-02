import * as THREE from 'three';
import { TAU, clamp, lerp, saturate, smoothstep, type Rgb } from '../core/math';
import { Noise } from '../core/noise';
import { grown, join, paint } from './cave-shapes';
import { bone, egg, smin, type P3, type Sdf } from './life-mesh';
import { patchLit, type LitUniforms } from './lit';
import { DEPTH_GLSL } from './shaders/common';
import type { World } from './world';

/**
 * What lives in caves, in pieces. Each sort is a handful of stiff parts, as things with their bones on the outside are; whoever
 * moves them says where every part is, every frame, and a part that comes off just goes on being told. Metres, facing -Z, back up +Y.
 */
export type BeastKind = 'skitter' | 'hanger' | 'spitter' | 'ram' | 'wing' | 'mother';
export interface LegPlan { hip: P3; /** Where the foot likes to be, from the middle of the body, at the height of the ground. */ rest: P3; up: number; lo: number; /** 0 or 1: which half of them moves first. */ turn: number; part?: string }
export interface Plan { /** Height of the middle of it over what it stands on. */ ride: number; parts: Record<string, P3>; legs: LegPlan[]; /** For bullets: balls from the middle, and which of them is the soft one. */ balls: { at: P3; r: number; soft?: boolean; hard?: boolean }[]; shade: number; blood: Rgb }

const sides = (l: Omit<LegPlan, 'turn'>[]): LegPlan[] => l.flatMap((q, i) => [{ ...q, turn: i % 2 }, { ...q, hip: [-q.hip[0], q.hip[1], q.hip[2]] as P3, rest: [-q.rest[0], q.rest[1], q.rest[2]] as P3, turn: (i + 1) % 2 }]);
export const PLAN: Record<BeastKind, Plan> = {
  skitter: { ride: 0.24, shade: 0.42, blood: [0.34, 0.42, 0.05], parts: { body: [0, 0, 0], head: [0, 0, -0.2], jawL: [-0.045, -0.02, -0.29], jawR: [0.045, -0.02, -0.29] }, balls: [{ at: [0, 0.03, 0.08], r: 0.24 }, { at: [0, 0, -0.2], r: 0.17, soft: true }], legs: sides([{ hip: [0.09, 0, -0.12], rest: [0.42, 0, -0.38], up: 0.27, lo: 0.36 }, { hip: [0.1, 0, 0], rest: [0.5, 0, 0.02], up: 0.28, lo: 0.36 }, { hip: [0.09, 0, 0.1], rest: [0.42, 0, 0.42], up: 0.28, lo: 0.38 }]) },
  hanger: { ride: 0.62, shade: 0.8, blood: [0.12, 0.3, 0.42], parts: { body: [0, 0, 0], maw: [0, -0.16, -0.2], jawL: [-0.1, -0.2, -0.42], jawR: [0.1, -0.2, -0.42] }, balls: [{ at: [0, 0.35, 0.05], r: 0.4, hard: true }, { at: [0, -0.12, -0.25], r: 0.3, soft: true }], legs: sides([{ hip: [0.2, -0.12, -0.18], rest: [0.62, 0, -1.02], up: 0.72, lo: 1.02, part: 'blade' }, { hip: [0.26, -0.14, -0.02], rest: [1.05, 0, -0.22], up: 0.68, lo: 0.95 }, { hip: [0.22, -0.14, 0.16], rest: [0.84, 0, 0.72], up: 0.68, lo: 0.95 }]) },
  spitter: { ride: 0.86, shade: 0.72, blood: [0.42, 0.5, 0.03], parts: { body: [0, 0, 0], sac: [0, 0.16, 0.3], neck: [0, 0.1, -0.26], head: [0, 0.42, -0.5] }, balls: [{ at: [0, 0.42, 0.52], r: 0.42, soft: true }, { at: [0, 0, 0], r: 0.3 }, { at: [0, 0.42, -0.55], r: 0.2 }], legs: sides([{ hip: [0.13, -0.02, -0.18], rest: [0.9, 0, -0.82], up: 0.82, lo: 1.2 }, { hip: [0.14, -0.02, 0.12], rest: [0.95, 0, 0.74], up: 0.84, lo: 1.24 }]) },
  ram: { ride: 0.98, shade: 1.5, blood: [0.42, 0.1, 0.03], parts: { body: [0, 0, 0], core: [0, 0.02, 0.98], head: [0, -0.06, -0.95] }, balls: [{ at: [0, 0.1, -0.4], r: 0.78, hard: true }, { at: [0, -0.05, -1.1], r: 0.55, hard: true }, { at: [0, 0.05, 0.35], r: 0.66, hard: true }, { at: [0, 0.04, 1.12], r: 0.5, soft: true }], legs: sides([{ hip: [0.46, -0.12, -0.55], rest: [0.7, 0, -0.68], up: 0.62, lo: 0.72 }, { hip: [0.44, -0.12, 0.5], rest: [0.68, 0, 0.62], up: 0.62, lo: 0.74 }]) },
  wing: { ride: 1.9, shade: 0.7, blood: [0.32, 0.1, 0.4], parts: { body: [0, 0, 0], wingL: [-0.12, 0.03, 0], wingR: [0.12, 0.03, 0], tail: [0, 0, 0.42], lure: [0, 0.05, -0.42] }, balls: [{ at: [0, 0, 0], r: 0.34 }, { at: [0, 0, -0.35], r: 0.2, soft: true }], legs: [] },
  mother: { ride: 1.75, shade: 3.1, blood: [0.5, 0.16, 0.03], parts: { body: [0, 0, 0], sac: [0, 0.2, 1], head: [0, 0.1, -1.05], jawL: [-0.2, -0.08, -1.62], jawR: [0.2, -0.08, -1.62] }, balls: [{ at: [0, 0.1, -0.2], r: 0.95, hard: true }, { at: [0, 0.15, -1.3], r: 0.6 }, { at: [0, 0.5, 2.1], r: 1.35, soft: true }], legs: sides([{ hip: [0.5, 0.1, -0.75], rest: [1.35, 0, -2.5], up: 1.7, lo: 2.2, part: 'blade' }, { hip: [0.6, -0.1, -0.35], rest: [2.35, 0, -1.05], up: 1.7, lo: 2.3 }, { hip: [0.62, -0.1, 0.1], rest: [2.6, 0, 0.45], up: 1.7, lo: 2.35 }, { hip: [0.55, -0.1, 0.5], rest: [2.1, 0, 1.9], up: 1.75, lo: 2.35 }]) },
};

// ---------------------------------------------------------------------------------------------
// Sculpting.

const N = new Noise(0xb00d), len = Math.hypot;
/** Grown, and then dirty wherever something else is close. */
type Skin = { c: Rgb; rough: number; e?: Rgb; thin?: number };
function* flesh(sdf: Sdf, lo: P3, hi: P3, cell: number, col: (x: number, y: number, z: number, n: THREE.Vector3) => Skin) {
  return yield* grown(sdf, lo, hi, cell, (x, y, z, n) => { const s = col(x, y, z, n); let k = 0; for (const h of [2.2, 5]) { const l = h * cell; k += saturate(1 - sdf(x + n.x * l, y + n.y * l, z + n.z * l) / l); } const w = 1 - 0.85 * saturate(k * 0.75); return { ...s, c: [s.c[0] * w, s.c[1] * w, s.c[2] * w] as Rgb }; });
}
const mixc = (a: Rgb, b: Rgb, t: number): Rgb => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)], mul = (c: Rgb, k: number): Rgb => [c[0] * k, c[1] * k, c[2] * k];
const SHELL: Rgb = [0.03, 0.022, 0.021], EDGE: Rgb = [0.15, 0.08, 0.04], MEAT: Rgb = [0.17, 0.05, 0.04], HORN: Rgb = [0.26, 0.19, 0.11];
/** Overlapping plates along Z: how far over the lip of one, and 1 where the soft shows between two. */
const plates = (z: number, k: number, ph = 0) => { const t = (((z * k + ph) % 1) + 1) % 1; return { up: t, gap: smoothstep(0.9, 1, t) + smoothstep(0.06, 0, t) }; };
const shell = (x: number, y: number, z: number, gap: number, s = 1): { c: Rgb; rough: number; e?: Rgb; thin?: number } => { const m = 0.5 + 0.5 * N.get(x * 7 / s, y * 7 / s, z * 7 / s), f = 0.5 + 0.5 * N.get(x * 23 / s, y * 23 / s, z * 23 / s); return { c: mul(mixc(mixc(SHELL, EDGE, saturate(m * 0.5 + gap * 0.6)), MEAT, gap * 0.5), 0.7 + 0.6 * f), rough: 0.3 + 0.3 * f, e: [gap * 0.35, gap * 0.35, gap * 0.35] }; };

function* skitterBody() {
  const sdf: Sdf = (x, y, z) => { const p = plates(z, 7.5, 0.2); let d = smin(egg(x, y, z + 0.06, 0.12, 0.085, 0.17), egg(x, y - 0.035, z - 0.19, 0.155 + p.up * 0.012, 0.115 + p.up * 0.014, 0.23), 0.05); for (let i = 0; i < 4; i++) d = smin(d, bone(x, y, z, [0, 0.08, 0.02 + i * 0.09], [0, 0.18 - i * 0.012, 0.07 + i * 0.1], 0.026, 0.003), 0.03); d = smin(d, bone(Math.abs(x), y, z, [0.03, 0.03, 0.36], [0.05, 0.1, 0.52], 0.025, 0.004), 0.04); return d; };
  return yield* flesh(sdf, [-0.24, -0.16, -0.3], [0.24, 0.24, 0.58], 0.028, (x, y, z, n) => { const p = plates(z, 7.5, 0.2), under = saturate(-n.y * 1.5 - 0.2), s = shell(x, y, z, z > 0 ? p.gap * (1 - under) : 0, 0.6); return under > 0.3 ? { c: mul(MEAT, 0.6), rough: 0.45 } : s; });
}
function* skitterHead() { return yield* flesh((x, y, z) => { const ax = Math.abs(x); let d = egg(x, y, z + 0.05, 0.085, 0.062, 0.1); d = smin(d, bone(ax, y, z, [0.04, 0.03, -0.04], [0.1, 0.12, 0.05], 0.022, 0.003), 0.03); for (const [a, b, c, r] of [[0.035, 0.035, -0.105, 0.02], [0.065, 0.02, -0.08, 0.014], [0.02, 0.055, -0.075, 0.012]] as const) d = Math.min(d, len(ax - a, y - b, z - c) - r); return d; }, [-0.16, -0.12, -0.2], [0.16, 0.18, 0.12], 0.02, (x, y, z) => { const ax = Math.abs(x), eye = Math.min(len(ax - 0.035, y - 0.035, z + 0.105) - 0.02, len(ax - 0.065, y - 0.02, z + 0.08) - 0.014, len(ax - 0.02, y - 0.055, z + 0.075) - 0.012) < 0.006; return eye ? { c: [0.02, 0.02, 0.02], rough: 0.1, e: [5, 5, 5] } : shell(x, y, z, 0, 0.5); }); }
/** One hooked jaw, `s` -1 on the left. */
function* jaw(s: number, l: number, r: number, teeth: number) {
  const sdf: Sdf = (x, y, z) => { const t = saturate(-z / l), cx = s * (Math.sin(t * 2.5) * l * 0.32 - t * t * l * 0.3); let d = len(x - cx, y, z + t * l) - lerp(r, r * 0.1, Math.pow(t, 0.8)); for (let i = 0; i < teeth; i++) { const q = 0.35 + i * (0.5 / teeth), tx = s * (Math.sin(q * 2.5) * l * 0.32 - q * q * l * 0.3); d = smin(d, bone(x, y, z, [tx, 0, -q * l], [tx - s * r * 1.7, 0, -q * l - r * 0.5], r * 0.34, r * 0.05), r * 0.3); } return d; };
  return yield* flesh(sdf, [-l * 0.45, -r * 1.4, -l * 1.1], [l * 0.45, r * 1.4, r * 1.4], Math.max(0.011, l / 16), (x, y, z) => { const t = saturate(-z / l), k = 0.8 + 0.4 * N.get(x * 30 / l, y * 30 / l, z * 9 / l); return { c: mul(mixc(HORN, [0.05, 0.03, 0.03], smoothstep(0.35, 1, t)), k), rough: 0.28 }; });
}
/** From joint to joint, up +Y, a metre long and as thick as asked for: stretched to fit whoever wears it. */
function limb(r0: number, r1: number, knob: number, spikes: number, claw: boolean, soft = 0): THREE.BufferGeometry {
  const R = 7, S = 10, pos: number[] = [], idx: number[] = [], list: THREE.BufferGeometry[] = [];
  // The rows at either end are only there to close it.
  for (let j = -1; j <= S + 1; j++) { const t = j < 0 ? 0 : Math.min(1, j / S), shut = j < 0 || j > S, bulge = knob * (Math.exp(-(((t - 0.02) / 0.08) ** 2)) + (claw ? 0 : Math.exp(-(((t - 0.98) / 0.07) ** 2)))), w = (claw ? lerp(r0, r1, Math.pow(t, 0.75)) * (1 + 0.5 * Math.sin(t * 3.1) * (1 - t)) : lerp(r0, r1, t) * (1 + 0.28 * Math.sin(t * Math.PI))) + bulge * r0; const bend = claw ? 0.05 * Math.sin(t * Math.PI) : 0, k = shut ? 0.02 : 1; for (let i = 0; i <= R; i++) { const a = (i / R) * TAU; pos.push(Math.cos(a) * w * k, t + (shut ? (j < 0 ? -0.045 : 0.03) : 0), Math.sin(a) * w * k * 1.15 + bend); } }
  for (let j = 0; j < S + 2; j++) for (let i = 0; i < R; i++) { const a = j * (R + 1) + i, b = a + R + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  list.push(paint(g, (x, y, z) => { const k = 0.75 + 0.5 * (0.5 + 0.5 * N.get(x * 20, y * 6, z * 20)), joint = Math.exp(-(((y - 0.02) / 0.07) ** 2)) + (claw ? 0 : Math.exp(-(((y - 0.98) / 0.06) ** 2))), tip = claw ? smoothstep(0.6, 1, y) : 0; return { c: mul(mixc(mixc(SHELL, EDGE, 0.25 + tip * 0.75), MEAT, saturate(joint * 0.7 + soft)), k), rough: 0.36 }; }));
  for (let i = 0; i < spikes; i++) { const t = 0.2 + (i / spikes) * 0.6, c = new THREE.ConeGeometry(r0 * 0.3, r0 * (claw ? 1.3 : 2), 4, 1); c.rotateX(1.9 + (i % 2) * 0.3); c.rotateY((i % 3) * 0.6 - 0.6); c.translate(0, t, r0 * 1.2); list.push(paint(c, () => ({ c: HORN, rough: 0.35 }))); }
  return join(list);
}
/** A forearm that somebody has sharpened. */
function* blade(r: number) {
  const sdf: Sdf = (x, y, z) => { const t = saturate(y), w = r * (t < 0.12 ? 1.3 : lerp(1.15, 0.05, Math.pow((t - 0.12) / 0.88, 1.4))), cz = 0.16 * Math.sin(t * Math.PI) - 0.03, k = Math.abs(z - cz) / Math.max(w * 1.9, 1e-3); return Math.max(len(Math.max(0, Math.abs(x) - w * 0.45 * saturate(1.15 - k)), Math.max(0, Math.abs(z - cz) - w * 1.7), Math.max(0, Math.abs(y - 0.5) - 0.5)) - 0.006, -1); };
  return yield* flesh(sdf, [-r * 1.6, -0.06, -r * 2.8], [r * 1.6, 1.06, 0.2 + r * 2.4], Math.min(0.045, r * 0.55), (x, y, z) => { const e = smoothstep(0.2, 0.7, y), k = 0.8 + 0.4 * N.get(x * 20, y * 9, z * 20); return { c: mul(mixc(SHELL, HORN, e), k), rough: lerp(0.4, 0.16, e) }; });
}

function* hangerBody() {
  const sdf: Sdf = (x, y, z) => { const t = saturate((y + 0.1) / 1.25), r = 0.44 * Math.pow(1 - t, 0.75) + 0.035, a = Math.atan2(z, x), drip = 0.05 * Math.sin(a * 5 + y * 3) * (1 - t) + 0.05 * N.get(x * 4, y * 3, z * 4); let d = Math.max((len(x + 0.05 * Math.sin(y * 4), z) - r - drip) * 0.75, -y - 0.12 - 0.1 * Math.sin(a * 7) * 0.5, y - 1.12); d = smin(d, egg(x, y + 0.12, z - 0.03, 0.33, 0.17, 0.36), 0.08); for (let i = 0; i < 5; i++) { const b = i * 1.3 + 0.4; d = smin(d, bone(x, y, z, [Math.cos(b) * 0.3, 0.05 + i * 0.05, Math.sin(b) * 0.3], [Math.cos(b) * 0.4, 0.45 + i * 0.07, Math.sin(b) * 0.4], 0.08, 0.012), 0.07); } return d; };
  return yield* flesh(sdf, [-0.62, -0.34, -0.62], [0.62, 1.2, 0.62], 0.05, (x, y, z, n) => { const under = saturate(-n.y * 1.4) * smoothstep(0.02, -0.08, y), k = 0.75 + 0.5 * N.get(x * 6, y * 6, z * 6), sp = smoothstep(0.35, 0.5, N.get(x * 9 + 3, y * 9, z * 9)) * smoothstep(0.5, 0, y); return under > 0.3 ? { c: mul(MEAT, 0.8 * k), rough: 0.4 } : { c: [0.17 * k, 0.15 * k, 0.135 * k], rough: 0.85, e: [sp * 0.25, sp * 0.25, sp * 0.25] }; });
}
function* hangerMaw() { return yield* flesh((x, y, z) => { let d = egg(x, y, z, 0.2, 0.15, 0.22); d = Math.max(d, -egg(x, y + 0.01, z + 0.2, 0.12, 0.09, 0.16)); for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU; d = Math.min(d, bone(x, y, z, [Math.cos(a) * 0.13, Math.sin(a) * 0.1, -0.13], [Math.cos(a) * 0.07, Math.sin(a) * 0.05, -0.25], 0.018, 0.003)); } return d; }, [-0.24, -0.2, -0.3], [0.24, 0.2, 0.26], 0.028, (x, y, z) => { const inn = smoothstep(0.13, 0.07, len(x, y)) * smoothstep(0, -0.1, z), tooth = z < -0.19 && len(x, y) > 0.03; return tooth ? { c: HORN, rough: 0.3 } : { c: mixc([0.2, 0.1, 0.09], [0.5, 0.05, 0.03], inn), rough: 0.25, e: [inn * 1.6, inn * 1.6, inn * 1.6] }; }); }

function* spitterBody() { return yield* flesh((x, y, z) => { const p = plates(z, 6); let d = bone(x, y, z, [0, 0.05, -0.28], [0, -0.02, 0.22], 0.12 + p.up * 0.012, 0.17); d = smin(d, egg(x, y - 0.02, z, 0.19, 0.15, 0.24), 0.08); d = smin(d, bone(Math.abs(x), y, z, [0.08, 0.1, -0.1], [0.2, 0.32, 0.06], 0.045, 0.005), 0.05); return d; }, [-0.3, -0.24, -0.48], [0.3, 0.4, 0.46], 0.034, (x, y, z, n) => (n.y < -0.5 ? { c: mul(MEAT, 0.7), rough: 0.4 } : shell(x, y, z, plates(z, 6).gap * 0.7))); }
function* spitterSac() { return yield* flesh((x, y, z) => { const v = 0.03 * Math.abs(N.get(x * 5, y * 5, z * 5)) + 0.02 * Math.sin(Math.atan2(y - 0.25, x) * 6); let d = smin(egg(x, y - 0.24, z - 0.22, 0.36, 0.34, 0.4) - v, egg(x, y, z, 0.15, 0.14, 0.2), 0.14); return d; }, [-0.44, -0.18, -0.24], [0.44, 0.66, 0.7], 0.042, (x, y, z) => { const v = smoothstep(0.09, 0.0, Math.abs(N.get(x * 5, y * 5, z * 5))), q = smoothstep(0.1, 0.35, len(x, y - 0.2, z - 0.2)); return { c: mixc([0.16, 0.16, 0.06], [0.06, 0.02, 0.02], v), rough: 0.14, e: [q * lerp(0.3, 0.02, v), q * lerp(0.3, 0.02, v), q * lerp(0.3, 0.02, v)], thin: 1 }; }); }
function* spitterHead() { return yield* flesh((x, y, z) => { const ax = Math.abs(x); let d = smin(egg(x, y, z, 0.13, 0.11, 0.17), bone(x, y, z, [0, -0.01, -0.1], [0, -0.05, -0.34], 0.085, 0.05), 0.06); d = Math.max(d, -(len(x, y + 0.055, z + 0.36) - 0.038)); d = smin(d, bone(ax, y, z, [0.06, 0.06, 0.04], [0.17, 0.26, 0.2], 0.045, 0.006), 0.05); for (const s of [0, 1]) d = Math.min(d, len(ax - 0.095 + s * 0.025, y - 0.04 + s * 0.045, z + 0.1 + s * 0.05) - 0.024); return d; }, [-0.24, -0.16, -0.44], [0.24, 0.32, 0.26], 0.03, (x, y, z) => { const ax = Math.abs(x), eye = Math.min(len(ax - 0.095, y - 0.04, z + 0.1), len(ax - 0.07, y - 0.085, z + 0.15)) < 0.03, lip = smoothstep(-0.28, -0.34, z); return eye ? { c: [0.02, 0.02, 0.02], rough: 0.1, e: [4, 4, 4] } : lip > 0.1 ? { c: MEAT, rough: 0.25, e: [lip * 0.8, lip * 0.8, lip * 0.8] } : shell(x, y, z, 0); }); }

function* ramBody() {
  const sdf: Sdf = (x, y, z) => { const p = plates(z, 2.6, 0.5), h = lerp(0.72, 0.52, smoothstep(-0.7, 0.9, z)); let d = egg(x, y - 0.02, z, 0.66 + p.up * 0.05, h + p.up * 0.06, 1.12); d = Math.max(d, -y - 0.42); d = smin(d, egg(x, y + 0.2, z, 0.5, 0.36, 0.95), 0.1); const i = clamp(Math.round((z + 0.7) / 0.385), 0, 4), z0 = -0.7 + i * 0.385, ax = Math.abs(x); d = smin(d, bone(ax, y, z, [0.2, h * 0.86, z0], [0.3, h * 1.24, z0 + 0.16], 0.11, 0.012), 0.08); d = smin(d, bone(ax, y, z, [0.5, h * 0.45, z0], [0.78, h * 0.62, z0 + 0.14], 0.1, 0.012), 0.08); return d + 0.018 * N.get(x * 5, y * 5, z * 5); };
  return yield* flesh(sdf, [-0.95, -0.66, -1.24], [0.95, 1.05, 1.24], 0.07, (x, y, z, n) => { const p = plates(z, 2.6, 0.5), under = saturate(-n.y * 1.5 - 0.3), s = shell(x, y, z, p.gap * 0.6 * (1 - under), 2.2); return under > 0.3 ? { c: mul(MEAT, 0.55), rough: 0.5 } : { ...s, c: mul(s.c, 1.15) }; });
}
function* ramCore() { return yield* flesh((x, y, z) => egg(x, y, z - 0.12, 0.42, 0.36, 0.34) + 0.03 * Math.sin(Math.atan2(y, x) * 8), [-0.52, -0.46, -0.3], [0.52, 0.46, 0.54], 0.055, (x, y, z) => { const v = smoothstep(0.1, 0, Math.abs(N.get(x * 4, y * 4, z * 4))), q = smoothstep(-0.05, 0.25, z); return { c: mixc([0.25, 0.08, 0.04], [0.07, 0.02, 0.02], v), rough: 0.2, e: [q * lerp(0.8, 0.05, v), q * lerp(0.8, 0.05, v), q * lerp(0.8, 0.05, v)], thin: 1 }; }); }
function* ramHead() {
  const sdf: Sdf = (x, y, z) => { const ax = Math.abs(x), front = z + 0.42 - 0.35 * x * x + 0.12 * y; let d = Math.max(egg(x, y + 0.02, z + 0.1, 0.62, 0.54, 0.5), -front); d = smin(d, bone(ax, y, z, [0.34, 0.22, -0.2], [0.5, 0.42, -0.82], 0.14, 0.016), 0.1); d = smin(d, bone(ax, y, z, [0.2, -0.3, -0.24], [0.3, -0.42, -0.72], 0.1, 0.014), 0.07); d = smin(d, bone(x, y, z, [0, 0.36, -0.24], [0, 0.62, -0.62], 0.12, 0.014), 0.09); d = Math.max(d, -(Math.max(Math.abs(y - 0.02) - 0.035, Math.abs(ax - 0.22) - 0.1, z + 0.18))); return d + 0.02 * N.get(x * 5, y * 5, z * 5); };
  return yield* flesh(sdf, [-0.78, -0.62, -0.9], [0.78, 0.74, 0.5], 0.058, (x, y, z) => { const ax = Math.abs(x), slit = Math.abs(y - 0.02) < 0.045 && Math.abs(ax - 0.22) < 0.11 && z < -0.2, horn = smoothstep(-0.45, -0.62, z); if (slit) return { c: [0.02, 0.01, 0.01], rough: 0.2, e: [3.5, 3.5, 3.5] }; const s = shell(x, y, z, 0, 2); return { c: mixc(mul(s.c, 1.3), HORN, horn), rough: lerp(0.5, 0.26, horn) }; });
}

function* wingBody() { return yield* flesh((x, y, z) => { const ax = Math.abs(x); let d = egg(x, y, z, 0.15, 0.1, 0.42); d = smin(d, egg(x, y, z + 0.3, 0.13, 0.085, 0.16), 0.06); d = smin(d, bone(ax, y, z, [0.06, 0, -0.38], [0.13, -0.05, -0.55], 0.03, 0.005), 0.04); return Math.min(d, len(ax - 0.08, y - 0.03, z + 0.38) - 0.03); }, [-0.24, -0.16, -0.62], [0.24, 0.2, 0.52], 0.03, (x, y, z, n) => { const eye = len(Math.abs(x) - 0.08, y - 0.03, z + 0.38) < 0.037, row = n.y < -0.2 ? smoothstep(0.6, 0.9, Math.sin(z * 26)) * smoothstep(0.08, 0.02, Math.abs(Math.abs(x) - 0.05)) : 0; return eye ? { c: [0.02, 0.02, 0.02], rough: 0.1, e: [5, 5, 5] } : { c: mul([0.12, 0.09, 0.13], 0.8 + 0.5 * N.get(x * 12, y * 12, z * 12)), rough: 0.5, e: [row * 2, row * 2, row * 2] }; }); }
/** Skin over three long fingers. */
function wingSkin(s: number): THREE.BufferGeometry {
  const A = 12, B = 8, pos: number[] = [], idx: number[] = [], thick = (u: number, v: number) => { const f = [0, 0.42, 1].reduce((m, k) => Math.max(m, smoothstep(0.07, 0, Math.abs(v - k * (0.4 + 0.6 * u)))), 0); return 0.004 + 0.02 * f * (1 - u * 0.7); };
  for (const side of [1, -1]) for (let j = 0; j <= B; j++) for (let i = 0; i <= A; i++) { const u = i / A, v = j / B, chord = lerp(0.62, 0.05, Math.pow(u, 1.6)) * (1 - 0.16 * Math.sin(v * Math.PI) * 0) + 0.02, x = u * 1.25, z = -0.24 + u * u * 0.5 - 0.1 * Math.sin(u * 3) + v * chord * (1 + 0.12 * Math.sin(u * 9)); pos.push(s * x, 0.05 * Math.sin(u * 3) + side * thick(u, v), z); }
  const row = A + 1, half = (A + 1) * (B + 1); for (let k = 0; k < 2; k++) for (let j = 0; j < B; j++) for (let i = 0; i < A; i++) { const a = k * half + j * row + i, b = a + row; if ((k === 0) === (s > 0)) idx.push(a, b, a + 1, a + 1, b, b + 1); else idx.push(a, a + 1, b, a + 1, b + 1, b); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  return paint(g, (x, y, z) => { const u = Math.abs(x) / 1.25, vein = smoothstep(0.08, 0, Math.abs(N.get(x * 4, 0, z * 5))), rim = smoothstep(0.75, 1, u); void y; return { c: mixc([0.16, 0.07, 0.14], [0.05, 0.03, 0.06], vein), rough: 0.4, e: [0.12 + rim * 0.9 + vein * 0.22, 0.12 + rim * 0.9 + vein * 0.22, 0.12 + rim * 0.9 + vein * 0.22], thin: 1 }; });
}
function* wingTail() { return yield* flesh((x, y, z) => { const t = saturate(z / 0.75); let d = len(x, y + 0.03 * Math.sin(z * 6), z - t * 0.75) - lerp(0.045, 0.006, t); d = smin(d, egg(x, y, z - 0.72, 0.1, 0.012, 0.13), 0.03); return d; }, [-0.14, -0.1, -0.06], [0.14, 0.1, 0.9], 0.028, (_x, _y, z) => ({ c: [0.1, 0.07, 0.11], rough: 0.5, e: [smoothstep(0.55, 0.8, z), smoothstep(0.55, 0.8, z), smoothstep(0.55, 0.8, z)] })); }
const wingLure = () => { const g = new THREE.IcosahedronGeometry(0.05, 1); g.translate(0, 0.22, -0.2); const s = new THREE.CylinderGeometry(0.006, 0.012, 0.3, 5, 3); s.rotateX(-0.75); s.translate(0, 0.11, -0.1); return join([paint(g, () => ({ c: [1, 1, 1], rough: 0.2, e: [7, 7, 7] })), paint(s, () => ({ c: [0.1, 0.07, 0.1], rough: 0.5 }))]); };

function* motherBody() {
  const sdf: Sdf = (x, y, z) => { const p = plates(z, 1.7, 0.3); let d = egg(x, y, z, 0.78 + p.up * 0.05, 0.6 + p.up * 0.06, 1.15); d = smin(d, egg(x, y - 0.35, z + 0.35, 0.55, 0.45, 0.62), 0.15); const i = clamp(Math.round((z + 0.7) / 0.36), 0, 4), z0 = -0.7 + i * 0.36, ax = Math.abs(x); d = smin(d, bone(ax, y, z, [0.16, 0.55, z0], [0.26 + i * 0.05, 1.18 - i * 0.08, z0 + 0.34], 0.12, 0.012), 0.12); d = smin(d, bone(ax, y, z, [0.6, 0.18, z0], [0.98, 0.42, z0 + 0.28], 0.1, 0.012), 0.1); return d + 0.02 * N.get(x * 4, y * 4, z * 4); };
  return yield* flesh(sdf, [-1.12, -0.72, -1.3], [1.12, 1.3, 1.32], 0.08, (x, y, z, n) => { const under = saturate(-n.y * 1.5 - 0.3), s = shell(x, y, z, plates(z, 1.7, 0.3).gap * (1 - under), 2.6); return under > 0.3 ? { c: mul(MEAT, 0.6), rough: 0.4 } : { ...s, c: mul(s.c, 1.1) }; });
}
function* motherHead() { return yield* flesh((x, y, z) => { const ax = Math.abs(x); let d = egg(x, y, z + 0.22, 0.36, 0.28, 0.46); d = smin(d, egg(x, y - 0.2, z - 0.02, 0.42, 0.3, 0.3), 0.12); for (let i = 0; i < 4; i++) d = smin(d, bone(ax, y, z, [0.08 + i * 0.1, 0.36 - i * 0.05, -0.05], [0.16 + i * 0.24, 1 - i * 0.14, 0.42], 0.075, 0.01), 0.08); for (const [a, b, c, r] of [[0.15, 0.12, -0.6, 0.06], [0.25, 0.08, -0.48, 0.05], [0.1, 0.22, -0.52, 0.04], [0.28, 0.2, -0.36, 0.035]] as const) d = Math.min(d, len(ax - a, y - b, z - c) - r); return Math.max(d, -egg(x, y + 0.14, z + 0.68, 0.16, 0.09, 0.2)); }, [-1, -0.36, -0.8], [1, 1.1, 0.55], 0.058, (x, y, z) => { const ax = Math.abs(x), eye = Math.min(len(ax - 0.15, y - 0.12, z + 0.6) - 0.06, len(ax - 0.25, y - 0.08, z + 0.48) - 0.05, len(ax - 0.1, y - 0.22, z + 0.52) - 0.04, len(ax - 0.28, y - 0.2, z + 0.36) - 0.035) < 0.014, mouth = egg(x, y + 0.14, z + 0.68, 0.17, 0.1, 0.21) < 0.02, horn = smoothstep(0.45, 0.85, y); return eye ? { c: [0.02, 0.02, 0.02], rough: 0.1, e: [4.5, 4.5, 4.5] } : mouth ? { c: [0.45, 0.06, 0.04], rough: 0.2, e: [0.9, 0.9, 0.9] } : { ...shell(x, y, z, 0, 2), c: mixc(mul(shell(x, y, z, 0, 2).c, 1.2), HORN, horn) }; }); }
/** Not a stomach. */
function* motherSac() {
  const eggs: [number, number, number, number][] = []; for (let i = 0; i < 15; i++) { const a = i * 2.4, t = (i + 0.5) / 15, y = 1 - 2 * t, r = Math.sqrt(1 - y * y); eggs.push([Math.cos(a) * r * 0.86, 0.35 + y * 0.74, 1.15 + Math.sin(a) * r * 1.0, 0.27 + 0.07 * Math.sin(i * 5)]); }
  const sdf: Sdf = (x, y, z) => { let d = smin(egg(x, y - 0.35, z - 1.15, 1.02, 0.92, 1.22), egg(x, y, z - 0.1, 0.42, 0.4, 0.5), 0.35); for (const [a, b, c, r] of eggs) d = smin(d, len(x - a, y - b, z - c) - r, 0.12); return d; };
  return yield* flesh(sdf, [-1.4, -1, -0.5], [1.4, 1.6, 2.7], 0.095, (x, y, z) => { let e = 9; for (const [a, b, c, r] of eggs) e = Math.min(e, len(x - a, y - b, z - c) - r); const v = smoothstep(0.08, 0, Math.abs(N.get(x * 2, y * 2, z * 2))), q = smoothstep(0.1, 0.0, e) * smoothstep(0.1, 0.7, z), k = q * lerp(1, 0.2, v) + 0.1; return { c: mixc([0.2, 0.08, 0.05], [0.07, 0.02, 0.02], v), rough: 0.16, e: [k * 0.55, k * 0.55, k * 0.55], thin: 1 }; });
}

const MAKE: Record<string, () => Generator<void, THREE.BufferGeometry> | THREE.BufferGeometry> = {
  'skitter:body': skitterBody, 'skitter:head': skitterHead, 'skitter:jawL': () => jaw(-1, 0.2, 0.026, 2), 'skitter:jawR': () => jaw(1, 0.2, 0.026, 2), 'skitter:up': () => limb(0.026, 0.017, 0.35, 2, false), 'skitter:lo': () => limb(0.019, 0.004, 0.3, 2, true),
  'hanger:body': hangerBody, 'hanger:maw': hangerMaw, 'hanger:jawL': () => jaw(-1, 0.36, 0.042, 3), 'hanger:jawR': () => jaw(1, 0.36, 0.042, 3), 'hanger:up': () => limb(0.06, 0.038, 0.35, 3, false), 'hanger:lo': () => limb(0.042, 0.007, 0.35, 3, true), 'hanger:blade': () => blade(0.05),
  'spitter:body': spitterBody, 'spitter:sac': spitterSac, 'spitter:neck': () => limb(0.09, 0.075, 0.2, 0, false, 0.5), 'spitter:head': spitterHead, 'spitter:up': () => limb(0.055, 0.034, 0.35, 3, false), 'spitter:lo': () => limb(0.036, 0.007, 0.35, 2, true),
  'ram:body': ramBody, 'ram:core': ramCore, 'ram:head': ramHead, 'ram:up': () => limb(0.2, 0.13, 0.25, 2, false), 'ram:lo': () => limb(0.14, 0.09, 0.3, 2, true),
  'wing:body': wingBody, 'wing:wingL': () => wingSkin(-1), 'wing:wingR': () => wingSkin(1), 'wing:tail': wingTail, 'wing:lure': wingLure,
  'mother:body': motherBody, 'mother:sac': motherSac, 'mother:head': motherHead, 'mother:jawL': () => jaw(-1, 0.72, 0.085, 4), 'mother:jawR': () => jaw(1, 0.72, 0.085, 4), 'mother:up': () => limb(0.13, 0.085, 0.35, 4, false), 'mother:lo': () => limb(0.09, 0.014, 0.35, 4, true), 'mother:blade': () => blade(0.085),
};
const blob = (flat: number, egg: boolean) => { const g = new THREE.IcosahedronGeometry(1, flat ? 3 : 2), p = g.getAttribute('position'); for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 + 0.22 * N.get(x * 1.7, flat ? 0 : y * 1.7, z * 1.7 + flat); p.setXYZ(i, x * k, y * k, z * k); } g.computeVertexNormals(); return paint(g, () => (egg ? { c: [0.6, 0.36, 0.24], rough: 0.2, e: [0.7, 0.35, 0.12], thin: 1 } : flat ? { c: [0.05, 0.075, 0.008], rough: 0.07, e: [0.05, 0.05, 0.05], thin: 1 } : { c: [0.1, 0.18, 0.01], rough: 0.08, e: [0.6, 0.6, 0.6], thin: 1 })); };
Object.assign(MAKE, { 'any:glob': () => blob(0, false), 'any:egg': () => blob(0, true), 'any:puddle': () => blob(1, false) });
const made = new Map<string, THREE.BufferGeometry>();
/** Sculpts everything some sorts need, a little at a time. Once. */
export function* sculpt(kinds: readonly BeastKind[]): Generator<void, void> {
  for (const [id, f] of Object.entries(MAKE)) { if (made.has(id) || !(id.startsWith('any') || kinds.includes(id.split(':')[0] as BeastKind))) continue; const m = f(), g = 'next' in m ? yield* m : m; g.computeBoundingSphere(); made.set(id, g); yield; }
}
export const sculpted = (k: BeastKind) => made.has(`${k}:body`);
/** Of all parts of a sort, the size of each: for whoever has to know how something will lie. */
export const partSize = (id: string) => made.get(id)?.boundingSphere?.radius ?? 0.1;

// ---------------------------------------------------------------------------------------------
// Drawing.

function hide(lit: LitUniforms, detail: THREE.Texture, time: { value: number }): THREE.MeshStandardMaterial {
  return patchLit(new THREE.MeshStandardMaterial({ roughness: 0.5, metalness: 0 }), lit, {
    key: 'brood', uniforms: { uDetail: { value: detail }, uTime: time },
    vertPars: 'attribute vec4 aC, aE, aT, aG, aS; varying vec4 vC, vE, vS; varying vec3 vLQ, vHue;', vertBegin: 'vC = vec4(aC.rgb * aT.rgb, aC.a); vE = vec4(aE.rgb * aG.rgb * aG.a, aE.a); vS = aS; vLQ = position; vHue = aG.rgb;',
    fragPars: 'uniform sampler2D uDetail; uniform float uTime; varying vec4 vC, vE, vS; varying vec3 vLQ, vHue; float gRim;',
    color: `vec4 dt = texture2D(uDetail, vLQ.xz * 1.7 + vLQ.y * 0.6), dt2 = texture2D(uDetail, vLQ.zy * 4.3 + vLQ.x); float grime = smoothstep(0.38, 0.62, dt.r * 0.6 + dt2.r * 0.4); diffuseColor.rgb = vC.rgb * mix(0.45, 1.35, grime) * mix(0.7, 1.3, dt2.r);
      float ice = smoothstep(0.35, 1.0, vS.y + (dt.r - 0.5) * 0.6 * step(0.01, vS.y)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.55, 0.72, 0.82) * (0.7 + 0.6 * dt2.r), ice * 0.85); diffuseColor.rgb *= 1.0 - 0.88 * vS.z;`,
    normal: 'normal = normalize(normal + vec3((dt.gb - 0.5) * 0.7 + (dt2.gb - 0.5) * 0.8, 0.0)); gRim = pow(1.0 - max(dot(normal, normalize(vViewPosition)), 0.0), 3.0);',
    rough: 'roughnessFactor = clamp(vC.a + (dt.r - 0.5) * 0.3 - ice * 0.2 + vS.z * 0.4, 0.06, 1.0);', gloss: '1.0',
    emissive: `{
        float live = (1.0 - ice) * (1.0 - vS.z) * vS.w; totalEmissiveRadiance += vE.rgb * live * mix(1.0, 0.6 + 1.4 * gRim, vE.a); totalEmissiveRadiance += vE.rgb * vE.a * live * 1.2 * smoothstep(0.55, 0.8, texture2D(uDetail, vLQ.xy * 1.1 + uTime * 0.02).r);
        // Just enough of an outline to be frightened by.
        totalEmissiveRadiance += (vHue * 0.05 + diffuseColor.rgb * 0.3) * gRim * vS.w; totalEmissiveRadiance += vec3(1.0, 0.25, 0.1) * vS.x * (0.25 + gRim) * 0.9;
        totalEmissiveRadiance += vec3(1.0, 0.28, 0.04) * vS.z * smoothstep(0.56, 0.7, dt2.r + 0.1 * sin(uTime * 3.0 + vLQ.x * 9.0)) * 1.2 * vS.w;
      }`,
  });
}
/** How one of them looks at the moment. `state`: just hurt, frozen, charred, and how much of its own light is still on. */
export interface Coat { tint: Rgb; glow: Rgb; bright: number; state: [number, number, number, number] }

interface Bin { mesh: THREE.InstancedMesh; n: number; max: number; geo: THREE.InstancedBufferGeometry }
/** All of them at once. Say where every part is between `begin` and `end`. */
export class BroodView {
  /** Solid, and the shade under it: both in whatever axes the matrices are in. */
  readonly solid = new THREE.Group(); readonly fx = new THREE.Group();
  private bins = new Map<string, Bin>(); private mat: THREE.MeshStandardMaterial; private time = { value: 0 };
  private shade: THREE.InstancedMesh; private shades = 0;
  constructor(world: World, lit: LitUniforms, /** Only where there is a sun to be in the way of. */ private cast = true) {
    this.mat = hide(lit, world.tex.detail, this.time);
    const g = new THREE.PlaneGeometry(2, 2); g.rotateX(-Math.PI / 2);
    this.shade = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({
      transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { ...world.pipe.depthUniforms },
      vertexShader: 'varying vec2 vQ; varying float vZ, vA; void main() { vQ = position.xz; vA = length(instanceMatrix[1].xyz); vec4 v = modelViewMatrix * instanceMatrix * vec4(position, 1.0); vZ = -v.z; gl_Position = projectionMatrix * v; }',
      fragmentShader: `varying vec2 vQ; varying float vZ, vA; uniform vec2 uRes; ${DEPTH_GLSL} void main() { float d = abs(viewDepth(gl_FragCoord.xy / uRes) - vZ), r = length(vQ); gl_FragColor = vec4(0.0, 0.0, 0.0, 0.62 * vA * smoothstep(1.0, 0.15, r) * smoothstep(0.45, 0.05, d)); }`,
    }), 64);
    this.shade.frustumCulled = false; this.shade.renderOrder = 0; this.fx.add(this.shade);
  }
  begin(time: number) { this.time.value = time % 512; for (const b of this.bins.values()) b.n = 0; this.shades = 0; }
  put(id: string, m: THREE.Matrix4, c: Coat) {
    let b = this.bins.get(id);
    if (!b || b.n >= b.max) { const geo = made.get(id); if (!geo) return; b = this.bin(id, geo, b ? b.max * 2 : /skitter:(up|lo)/.test(id) ? 96 : 24, b); }
    const i = b.n++, a = b.geo.attributes as Record<string, THREE.InstancedBufferAttribute>;
    m.toArray(b.mesh.instanceMatrix.array as Float32Array, i * 16);
    a.aT!.setXYZW(i, c.tint[0], c.tint[1], c.tint[2], 1); a.aG!.setXYZW(i, c.glow[0], c.glow[1], c.glow[2], c.bright); a.aS!.setXYZW(i, c.state[0], c.state[1], c.state[2], c.state[3]);
  }
  /** A bit of dark on the ground. */
  under(m: THREE.Matrix4) { if (this.shades < 64) this.shade.setMatrixAt(this.shades++, m); }
  end() {
    for (const b of this.bins.values()) { b.mesh.count = b.n; b.mesh.visible = b.n > 0; if (!b.n) continue; for (const a of [b.mesh.instanceMatrix, b.geo.attributes.aT, b.geo.attributes.aG, b.geo.attributes.aS] as THREE.InstancedBufferAttribute[]) { a.clearUpdateRanges(); a.addUpdateRange(0, b.n * a.itemSize); a.needsUpdate = true; } }
    this.shade.count = this.shades; this.shade.visible = this.shades > 0; this.shade.instanceMatrix.needsUpdate = true;
  }
  private bin(id: string, geo: THREE.BufferGeometry, max: number, was?: Bin): Bin {
    const g = new THREE.InstancedBufferGeometry(); for (const k of ['position', 'normal', 'aC', 'aE']) g.setAttribute(k, geo.getAttribute(k)); g.index = geo.index;
    for (const k of ['aT', 'aG', 'aS']) { const a = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); a.setUsage(THREE.DynamicDrawUsage); if (was) (a.array as Float32Array).set(was.geo.getAttribute(k).array as Float32Array); g.setAttribute(k, a); }
    const mesh = new THREE.InstancedMesh(g, this.mat, max); mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); mesh.frustumCulled = false; mesh.castShadow = this.cast;
    if (was) { (mesh.instanceMatrix.array as Float32Array).set(was.mesh.instanceMatrix.array as Float32Array); this.drop(was); }
    this.solid.add(mesh); const b: Bin = { mesh, n: was?.n ?? 0, max, geo: g }; this.bins.set(id, b);
    return b;
  }
  private drop(b: Bin) { this.solid.remove(b.mesh); b.mesh.dispose(); b.geo.dispose(); }
  dispose() { for (const b of this.bins.values()) this.drop(b); this.bins.clear(); this.mat.dispose(); this.shade.geometry.dispose(); (this.shade.material as THREE.Material).dispose(); this.shade.dispose(); }
}

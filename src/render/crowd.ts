import * as THREE from 'three';
import { clamp, damp, lerp, saturate, smoothstep, type Rgb } from '../core/math';
import { Rng } from '../core/rng';
import { FxFollow, SlowWork, sdfMesh, smin, type Sdf } from './life';
import { patchLit, type LitUniforms } from './lit';
import type { Limb } from '../game/gore';
import { kinOf, PEOPLE_IDS } from '../universe/peoples';
import { kinDress, kinTall } from './kin';
import { Figures, type Ground, type Piece } from './figures';
import type { Doing } from './figure-pose';
import { first } from './hats';
import type { World } from './world';

/** Everybody on foot, owned and moved by the caller. Slot order must stay put for strides to stay smooth. */
export interface Walkers {
  count: number;
  /** Feet, xyz in the parent's space. */
  pos: Float32Array;
  dir: Float32Array;
  up: Float32Array;
  /** m/s, 0 for standing about. */
  speed: Float32Array;
  /** Picks body, clothes and size. */
  seed: Uint32Array;
  /** Height against an adult's, 1 if left out. Under 0.8 they get a child's proportions too. */
  scale?: Float32Array;
  /** What standing people do: 0 nothing, 1 talk, 2 arms folded, 3 reading, 4 hands behind. 255 goes by the seed. */
  idle?: Uint8Array;
  /** Uniform cloth, linear rgb per walker. Negative red leaves them in their own clothes. */
  uniform?: Float32Array;
  /** Body: 0 coat, 1 work suit, 2 hood, 3 stocky, 4 tall, 5 robot; 6 is a coat buttoned to the neck, 7 one to fly in; 255 goes by the seed. Read when a slot's seed changes. */
  cast?: Uint8Array;
  /** On their heads: 0 nothing, 1 a peaked cap, 2 a flight helmet. */
  hat?: Uint8Array;
  /** Second colour to go with `uniform`, linear rgb. Left out, it is made from the first. */
  trim?: Float32Array;
  /**
   * For people doing something in particular, `ACT` numbers each, in their own axes before scaling (feet at 0, facing -Z):
   * right hand xyz and how much it matters, left hand likewise, crouch 0..1, lean forward and twist left in radians, limp 0..1.
   * Crouch goes on past 1: to 2 is from one knee to sitting on the floor, and from 2 (standing again) to 3 is down onto a chair, 0.5 high.
   */
  act?: Float32Array;
  /**
   * For people who have been knocked off their feet, five numbers each: a turn (quaternion xyzw, in the parent's axes) done to the whole
   * standing body about its middle, 0.88 up from the feet before scaling, and how far to lift it off the ground. A turn of 0 0 0 0 is none.
   */
  tumble?: Float32Array;
  /** Forty-six numbers each: how much of them goes by their joints, 0 to 1, and fifteen joints as `Rag` in `ragdoll.ts` has them, metres from `pos` with `dir` for -z and `up` for y. */
  rag?: Float32Array;
  /** Two numbers each: where they look, radians left of ahead, and how much, 0 to 1. */
  gaze?: Float32Array;
}
export const ACT = 12;

// ---------------------------------------------------------------------------------------------
// Bodies. Each is a handful of solids tagged with the limb they follow and the colour they wear.

const LIMB = { trunk: 0, legR: 1, legL: 2, armR: 3, armL: 4, head: 5 } as const;
const COL = { outer: 0, second: 1, skin: 2, dark: 3, trim: 4 } as const;
interface Solid { f: Sdf; limb: number; col: number; k: number }
interface Rig { hipX: number; hipY: number; kneeY: number; ankle: number; shX: number; shY: number; upper: number; elbow: number; /** Elbow to the middle of the palm. */ fore: number; neckY: number; headY: number; headZ: number; hem: number; eyeX: number; eyeY: number; eyeR: number; top: number; wide: number; splay: number }
interface Folk { rig: Rig; solids: Solid[]; /** 0 eyes, 1 light bar, 2 lenses. */ face: number; metal: number }

/** How far arms hang out from the body while modelling, so that hands and hips stay two things. */
const SPLAY = 0.36;
const cap = (x: number, y: number, z: number, ax: number, ay: number, az: number, bx: number, by: number, bz: number, ra: number, rb = ra) => {
  const ux = bx - ax, uy = by - ay, uz = bz - az, px = x - ax, py = y - ay, pz = z - az;
  const t = saturate((px * ux + py * uy + pz * uz) / (ux * ux + uy * uy + uz * uz));
  return Math.hypot(px - ux * t, py - uy * t, pz - uz * t) - lerp(ra, rb, t);
};
const egg = (x: number, y: number, z: number, rx: number, ry: number, rz: number) => {
  const a = Math.hypot(x / rx, y / ry, z / rz), b = Math.hypot(x / (rx * rx), y / (ry * ry), z / (rz * rz));
  return b < 1e-9 ? -Math.min(rx, ry, rz) : (a * (a - 1)) / b;
};
const box = (x: number, y: number, z: number, hx: number, hy: number, hz: number, r: number) => {
  const qx = Math.abs(x) - hx + r, qy = Math.abs(y) - hy + r, qz = Math.abs(z) - hz + r;
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - r;
};
const smax = (a: number, b: number, k: number) => -smin(-a, -b, k);
type Row = readonly [y: number, rx: number, rz: number, cz: number];
/** Upright oval column, closed top and bottom. */
const column = (rows: readonly Row[], x: number, y: number, z: number) => {
  let i = 1;
  while (i < rows.length - 1 && y > rows[i]![0]) i++;
  const a = rows[i - 1]!, b = rows[i]!, t = smoothstep(a[0], b[0], y);
  const rx = lerp(a[1], b[1], t), rz = lerp(a[2], b[2], t), qx = x / rx, qz = (z - lerp(a[3], b[3], t)) / rz;
  const d = (Math.hypot(qx, qz) - 1) * Math.min(rx, rz) * 0.92;
  return smax(d, Math.max(rows[0]![0] - y, y - rows[rows.length - 1]![0]), 0.018);
};

interface Build {
  h: number; hipY: number; hipX: number; shX: number; shY: number; arm: number; armR: number; legR: number; neck: number; headY: number;
  trunk: readonly Row[]; hem: number; sleeve: number; splay?: number;
}
const human = (h: number): Build => ({
  h, hipY: 0.5 * h, hipX: 0.055 * h, shX: 0.108 * h, shY: 0.808 * h, arm: 0.315 * h, armR: 0.03 * h, legR: 0.047 * h, neck: 0.845 * h, headY: 0.925 * h,
  trunk: [[0.47 * h, 0.098 * h, 0.072 * h, 0], [0.55 * h, 0.09 * h, 0.066 * h, 0], [0.64 * h, 0.086 * h, 0.062 * h, 0], [0.75 * h, 0.104 * h, 0.07 * h, 0], [0.81 * h, 0.095 * h, 0.06 * h, 0.004], [0.85 * h, 0.045 * h, 0.042 * h, 0.006]],
  hem: 0.47 * h, sleeve: 0.04 * h,
});

function limbs(b: Build, legCol: number, sleeveCol: number, handCol: number, boot = 1): { solids: Solid[]; elbow: number; upper: number; ankle: number; kneeY: number } {
  const CS = Math.cos(b.splay ?? SPLAY), SS = Math.sin(b.splay ?? SPLAY), s: Solid[] = [], kneeY = b.hipY * 0.54, ankle = 0.05 * b.h, upper = b.arm * 0.53;
  for (const m of [1, -1]) {
    const leg = m > 0 ? LIMB.legR : LIMB.legL, arm = m > 0 ? LIMB.armR : LIMB.armL, r = b.legR;
    s.push({ limb: leg, col: legCol, k: 0.02, f: (x, y, z) => smin(cap(x * m, y, z, b.hipX, b.hipY - 0.02, 0, b.hipX, kneeY, -0.004, r, r * 0.76), cap(x * m, y, z, b.hipX, kneeY, -0.004, b.hipX, ankle + 0.05, 0.006, r * 0.78, r * 0.66), 0.02) });
    s.push({ limb: leg, col: COL.dark, k: 0.012, f: (x, y, z) => smax(smin(cap(x * m, y, z, b.hipX, 0.2 * boot, 0.004, b.hipX, 0.05, 0.004, r * 0.8, r * 0.74), egg(x * m - b.hipX, y - 0.03, z + 0.045, 0.047 * boot, 0.045, 0.115), 0.03), -y, 0.008) });
    const ax = (x: number, y: number) => (x * m - b.shX) * CS + (y - b.shY) * SS, ay = (x: number, y: number) => -(x * m - b.shX) * SS + (y - b.shY) * CS;
    // Collarbone to shoulder, so sleeves hang off a slope and not a shelf.
    s.push({ limb: LIMB.trunk, col: sleeveCol, k: 0.05, f: (x, y, z) => cap(x * m, y, z, b.shX * 0.25, b.shY + b.shX * 0.24, 0.004, b.shX * 0.86, b.shY - b.shX * 0.1, 0.002, b.armR * 1.2, b.armR * 1.3) });
    s.push({ limb: arm, col: sleeveCol, k: 0.05, f: (x, y, z) => smin(cap(ax(x, y), ay(x, y), z, -0.012, -0.045, 0, 0, -upper, 0, b.armR * 1.22, b.sleeve * 0.96), cap(ax(x, y), ay(x, y), z, 0, -upper, 0, 0, -b.arm + 0.02, 0, b.sleeve * 0.96, b.sleeve), 0.02) });
    s.push({ limb: arm, col: handCol, k: 0.008, f: (x, y, z) => smin(egg(ax(x, y), ay(x, y) + b.arm + 0.045, z, 0.02, 0.052, 0.036), cap(ax(x, y), ay(x, y), z, 0, -b.arm - 0.075, -0.004, -0.008, -b.arm - 0.115, -0.008, 0.018, 0.013), 0.02) });
  }
  return { solids: s, kneeY, ankle, upper, elbow: b.shY - upper };
}

function folk(kind: number): Folk {
  const S: Solid[] = [];
  const add = (limb: number, col: number, k: number, f: Sdf) => S.push({ limb, col, k, f });
  let b: Build, eyeR = 0.011, eyeX = 0.032, eyeY = 0.0, face = 0, metal = 0;
  const skirt = (hem: number, w: number, d: number): Row => [hem, w, d, 0.0];
  /** A person's head: cranium, jaw, nose, brow, ears. */
  const headOf = (y0: number, s: number) => {
    add(LIMB.head, COL.skin, 0.02, (x, y, z) => cap(x, y, z, 0, y0 - 0.17 * s, 0.018, 0, y0 - 0.06 * s, 0.008, 0.052 * s, 0.05 * s));
    add(LIMB.head, COL.skin, 0.02, (x, y, z) => {
      const X = x / s, Y = (y - y0) / s, Z = z / s;
      let d = smin(egg(X, Y - 0.028, Z - 0.008, 0.073, 0.088, 0.09), egg(X, Y + 0.048, Z + 0.03, 0.05, 0.056, 0.058), 0.05);
      d = smin(d, cap(X, Y, Z, 0, 0.012, -0.082, 0, -0.022, -0.1, 0.009, 0.014), 0.014);
      d = smax(d, -egg(Math.abs(X) - 0.03, Y - 0.004, Z + 0.09, 0.018, 0.011, 0.014), 0.012);
      d = smin(d, egg(X, Y + 0.052, Z + 0.083, 0.021, 0.008, 0.011), 0.01);
      return smin(d, egg(Math.abs(X) - 0.074, Y + 0.002, Z - 0.008, 0.009, 0.026, 0.017), 0.008) * s;
    });
  };
  const hair = (y0: number, long: number) => add(LIMB.head, COL.dark, 0.006, (x, y, z) => {
    let d = egg(x, y - y0 - 0.034, z - 0.012, 0.081, 0.09, 0.097);
    d = smin(d, egg(x, y - y0 + 0.02 + long * 0.04, z - 0.055, 0.066, 0.07 + long * 0.06, 0.05), 0.04);
    // Hairline: high on the face, down behind the ears.
    return smax(d, -(z + 0.052 + Math.max(0, y - y0 - 0.05) * 1.1 - Math.max(0, y0 + 0.02 - y) * 1.2), 0.012);
  });
  if (kind === 0) {
    // Traveller in a long coat, collar up, bag across the back.
    b = human(1.74);
    b.hem = 0.44;
    b.trunk = [skirt(0.44, 0.215, 0.17), [0.72, 0.186, 0.142, 0], [0.98, 0.158, 0.114, 0], [1.1, 0.147, 0.106, 0], [1.3, 0.178, 0.122, 0], [1.41, 0.162, 0.106, 0.006], [1.49, 0.08, 0.08, 0.006]];
    const L = limbs(b, COL.second, COL.outer, COL.skin);
    S.push(...L.solids);
    add(LIMB.trunk, COL.outer, 0.03, (x, y, z) => { const d = column(b.trunk, x, y, z); return d - 0.006 * Math.sin(Math.atan2(x, z) * 7 + y * 3) * smoothstep(1.0, 0.5, y); });
    add(LIMB.trunk, COL.dark, 0.006, (x, y, z) => Math.max(column(b.trunk, x, y, z) - 0.007, Math.abs(y - 1.08) - 0.021));
    add(LIMB.trunk, COL.trim, 0.012, (x, y, z) => Math.hypot(Math.hypot(x, z - 0.006) - 0.072, (y - 1.485) * 0.75) - 0.03);
    add(LIMB.trunk, COL.dark, 0.01, (x, y, z) => smin(box(x - 0.12, y - 0.98, z - 0.13, 0.1, 0.085, 0.045, 0.03), Math.max(Math.abs(column(b.trunk, x, y, z) - 0.006) - 0.007, Math.abs((x + (y - 1.25) * 0.75) * 0.8) - 0.018, 1.0 - y), 0.01));
    headOf(b.headY, 1);
    hair(b.headY, 0);
  } else if (kind === 1) {
    // Dock worker: padded work suit, hi-vis yoke, hard cap, tool belt.
    b = human(1.76);
    b.sleeve = 0.05; b.legR = 0.09; b.hem = 0.84;
    b.trunk = [[0.82, 0.178, 0.138, 0], [0.96, 0.17, 0.126, 0], [1.1, 0.165, 0.122, 0], [1.3, 0.19, 0.134, 0], [1.42, 0.172, 0.112, 0.004], [1.5, 0.082, 0.082, 0.004]];
    const L = limbs(b, COL.second, COL.outer, COL.dark, 1.15);
    S.push(...L.solids);
    add(LIMB.trunk, COL.outer, 0.03, (x, y, z) => column(b.trunk, x, y, z));
    add(LIMB.trunk, COL.trim, 0.004, (x, y, z) => Math.max(column(b.trunk, x, y, z) - 0.009, 1.2 - y, y - 1.43));
    add(LIMB.trunk, COL.dark, 0.006, (x, y, z) => Math.min(Math.max(column(b.trunk, x, y, z) - 0.011, Math.abs(y - 0.95) - 0.028), box(Math.abs(x) - 0.185, y - 0.9, z - 0.02, 0.028, 0.06, 0.05, 0.015), box(x - 0.1, y - 1.33, z + 0.125, 0.022, 0.04, 0.018, 0.008)));
    headOf(b.headY, 1);
    add(LIMB.head, COL.trim, 0.004, (x, y, z) => { const Y = y - b.headY; return smin(smax(egg(x, Y - 0.045, z - 0.006, 0.092, 0.085, 0.108), 0.043 - Y, 0.01), smax(egg(x, Y - 0.048, z + 0.05, 0.075, 0.012, 0.09), z - 0.02, 0.01), 0.01); });
    add(LIMB.head, COL.dark, 0.004, (x, y, z) => cap(Math.abs(x), y, z, 0.083, b.headY - 0.005, 0.012, 0.09, b.headY - 0.005, 0.012, 0.027));
  } else if (kind === 2) {
    // Hooded pilgrim with a filter mask and a bedroll pack: could be anybody.
    b = human(1.8);
    b.hem = 0.33; b.sleeve = 0.058;
    b.trunk = [skirt(0.33, 0.25, 0.21), [0.7, 0.21, 0.172, 0], [1.05, 0.172, 0.128, 0], [1.3, 0.19, 0.132, 0.004], [1.43, 0.175, 0.118, 0.01], [1.53, 0.098, 0.098, 0.012]];
    const L = limbs(b, COL.second, COL.outer, COL.dark);
    S.push(...L.solids);
    add(LIMB.trunk, COL.outer, 0.04, (x, y, z) => column(b.trunk, x, y, z) - 0.009 * Math.sin(Math.atan2(x, z) * 6 + y * 2) * smoothstep(1.2, 0.6, y));
    // A shorter cape over the shoulders.
    add(LIMB.trunk, COL.trim, 0.006, (x, y, z) => smax(column([[1.16, 0.262, 0.2, 0.005], [1.32, 0.225, 0.168, 0.008], [1.44, 0.18, 0.128, 0.01], [1.54, 0.098, 0.098, 0.01]], x, y, z) - 0.006 * Math.sin(Math.atan2(x, z) * 9), 1.17 - y + 0.12 * Math.abs(x) - (z > 0 ? 0.05 : 0), 0.01));
    add(LIMB.trunk, COL.dark, 0.008, (x, y, z) => Math.min(box(x, y - 1.24, z - 0.235, 0.125, 0.16, 0.07, 0.045), cap(x, y, z, -0.17, 1.45, 0.225, 0.17, 1.45, 0.225, 0.062)));
    const y0 = b.headY;
    add(LIMB.head, COL.dark, 0.01, (x, y, z) => smin(egg(x, y - y0 - 0.02, z + 0.004, 0.074, 0.1, 0.09), Math.min(cap(x, y, z, 0, y0 - 0.045, -0.06, 0, y0 - 0.068, -0.108, 0.036, 0.027), Math.hypot(Math.abs(x) - 0.048, y - y0 + 0.092, z + 0.078) - 0.025), 0.012));
    add(LIMB.head, COL.outer, 0.01, (x, y, z) => {
      const d = smin(egg(x, y - y0 - 0.025, z - 0.018, 0.118, 0.142, 0.135), egg(x, y - y0 + 0.13, z - 0.03, 0.118, 0.09, 0.115), 0.06);
      const face2 = Math.hypot(x / 0.078, (y - y0 + 0.004) / 0.108) - 1;
      return smax(Math.abs(d + 0.012) - 0.012, -Math.max(face2 * 0.08, z + 0.02), 0.014);
    });
    face = 2; eyeX = 0.03; eyeY = 0.012; eyeR = 0.0165;
  } else if (kind === 3) {
    // Stocky folk from somewhere heavy: barrel chest, quilted wrap, braided whisker-tendrils.
    b = { h: 1.38, hipY: 0.56, hipX: 0.112, shX: 0.232, shY: 1.04, arm: 0.47, armR: 0.06, legR: 0.098, neck: 1.08, headY: 1.2, hem: 0.36, sleeve: 0.07, splay: 0.72,
      trunk: [skirt(0.36, 0.29, 0.235), [0.56, 0.272, 0.225, 0], [0.72, 0.258, 0.21, 0], [0.9, 0.262, 0.2, 0], [1.04, 0.236, 0.17, 0.01], [1.12, 0.13, 0.12, 0.01]] };
    const L = limbs(b, COL.second, COL.second, COL.skin, 1.35);
    S.push(...L.solids);
    add(LIMB.trunk, COL.outer, 0.03, (x, y, z) => column(b.trunk, x, y, z) - 0.008 * Math.abs(Math.sin(y * 42)));
    add(LIMB.trunk, COL.dark, 0.008, (x, y, z) => Math.max(column(b.trunk, x, y, z) - 0.014, Math.abs(y - 0.66) - 0.034));
    add(LIMB.trunk, COL.trim, 0.012, (x, y, z) => Math.hypot(Math.hypot(x * 0.92, z - 0.01) - 0.13, y - 1.085) - 0.042);
    const y0 = b.headY;
    add(LIMB.head, COL.skin, 0.03, (x, y, z) => {
      const Y = y - y0, ax = Math.abs(x);
      let d = smin(egg(x, Y - 0.025, z - 0.01, 0.112, 0.105, 0.122), egg(x, Y + 0.05, z + 0.035, 0.1, 0.07, 0.095), 0.05);
      d = smin(d, egg(x, Y - 0.03, z + 0.105, 0.085, 0.017, 0.024), 0.02);
      d = smin(d, egg(x, Y + 0.012, z + 0.125, 0.034, 0.026, 0.024), 0.02);
      d = smax(d, -egg(ax - 0.05, Y - 0.002, z + 0.124, 0.02, 0.013, 0.02), 0.01);
      d = smin(d, cap(ax, Y, z, 0.108, 0.02, 0.02, 0.15, 0.055, 0.045, 0.022, 0.011), 0.02);
      for (const k of [0.026, 0.066]) d = smin(d, cap(ax, Y, z, k, -0.06, -0.115 + k * 0.5, k * 1.05, -0.16 + k * 0.5, -0.135 + k * 0.5, 0.021, 0.013), 0.012);
      return d;
    });
    add(LIMB.head, COL.dark, 0.01, (x, y, z) => smax(egg(x, y - y0 - 0.05, z - 0.03, 0.115, 0.095, 0.115), -(z + 0.03), 0.02));
    eyeX = 0.05; eyeY = 0.004; eyeR = 0.0125;
  } else if (kind === 4) {
    // Tall, unhurried people: long neck, swept skull, a robe in narrow folds.
    b = { h: 2.24, hipY: 1.14, hipX: 0.085, shX: 0.165, shY: 1.7, arm: 0.76, armR: 0.034, legR: 0.055, neck: 1.8, headY: 2.06, hem: 0.16, sleeve: 0.068,
      trunk: [skirt(0.16, 0.225, 0.21), [0.7, 0.172, 0.152, 0], [1.15, 0.138, 0.112, 0], [1.4, 0.132, 0.102, 0], [1.6, 0.156, 0.104, 0], [1.71, 0.138, 0.09, 0.006], [1.79, 0.062, 0.06, 0.008]] };
    const L = limbs(b, COL.second, COL.outer, COL.skin);
    S.push(...L.solids);
    add(LIMB.trunk, COL.outer, 0.035, (x, y, z) => column(b.trunk, x, y, z) - 0.008 * Math.sin(Math.atan2(x, z) * 13) * smoothstep(1.3, 0.8, y));
    // Stole hanging front and back.
    add(LIMB.trunk, COL.trim, 0.004, (x, y, z) => Math.max(column(b.trunk, x, y, z) - 0.012, Math.abs(Math.abs(x) - 0.062) - 0.03, 0.55 - y));
    const y0 = b.headY;
    add(LIMB.head, COL.skin, 0.03, (x, y, z) => cap(x, y, z, 0, 1.74, 0.012, 0, y0 - 0.05, 0.012, 0.044, 0.036));
    add(LIMB.head, COL.skin, 0.03, (x, y, z) => {
      const Y = y - y0, ax = Math.abs(x);
      let d = smin(egg(x, Y - 0.045, z - 0.055, 0.075, 0.082, 0.135), egg(x, Y + 0.03, z + 0.05, 0.048, 0.07, 0.062), 0.06);
      d = smin(d, cap(x, Y, z, 0, 0.03, -0.083, 0, -0.035, -0.104, 0.012, 0.009), 0.02);
      d = smin(d, cap(ax, Y, z, 0.045, 0.09, 0.06, 0.055, 0.105, 0.2, 0.018, 0.01), 0.02);
      return smax(d, -egg(ax - 0.04, Y - 0.008, z + 0.092, 0.023, 0.014, 0.018), 0.012);
    });
    eyeX = 0.041; eyeY = 0.008; eyeR = 0.0175;
  } else {
    // Service robot: moulded panels over a dark frame, one band of light for a face.
    b = human(1.62);
    b.legR = 0.06; b.sleeve = 0.043; b.armR = 0.034;
    b.trunk = [[1.0, 0.09, 0.08, 0], [1.08, 0.142, 0.108, 0], [1.24, 0.165, 0.122, 0], [1.34, 0.135, 0.095, 0], [1.38, 0.07, 0.065, 0]];
    b.hem = 0.75;
    const L = limbs(b, COL.outer, COL.outer, COL.dark, 1.05);
    S.push(...L.solids);
    add(LIMB.trunk, COL.outer, 0.012, (x, y, z) => column(b.trunk, x, y, z));
    add(LIMB.trunk, COL.dark, 0.012, (x, y, z) => cap(x, y, z, 0, 0.84, 0, 0, 1.02, 0, 0.074, 0.066));
    add(LIMB.trunk, COL.outer, 0.008, (x, y, z) => egg(x, y - 0.82, z, 0.128, 0.07, 0.092));
    add(LIMB.trunk, COL.trim, 0.004, (x, y, z) => Math.max(column(b.trunk, x, y, z) - 0.006, Math.abs(y - 1.2) - 0.02));
    for (const m of [1, -1]) {
      const kn = L.kneeY;
      add(m > 0 ? LIMB.legR : LIMB.legL, COL.dark, 0.004, (x, y, z) => Math.max(Math.hypot(y - kn, z) - 0.056, Math.abs(x * m - b.hipX) - 0.05));
    }
    const y0 = b.headY;
    add(LIMB.head, COL.dark, 0.01, (x, y, z) => cap(x, y, z, 0, y0 - 0.17, 0.004, 0, y0 - 0.05, 0.004, 0.036));
    add(LIMB.head, COL.outer, 0.006, (x, y, z) => box(x, y - y0 - 0.012, z, 0.09, 0.088, 0.098, 0.062));
    add(LIMB.head, COL.dark, 0.003, (x, y, z) => box(x, y - y0 - 0.018, z + 0.018, 0.084, 0.034, 0.0855, 0.03));
    face = 1; metal = 0.15; eyeX = 0.034; eyeY = 0.018; eyeR = 0.011;
  }
  const kneeY = b.hipY * 0.54, upper = b.arm * 0.53;
  return {
    solids: S, face, metal,
    rig: { hipX: b.hipX, hipY: b.hipY - 0.02, kneeY, ankle: 0.05 * b.h, shX: b.shX, shY: b.shY, upper, elbow: upper, fore: b.arm - upper + 0.055, neckY: b.neck, headY: b.headY, headZ: 0, hem: b.hem, eyeX, eyeY, eyeR, top: b.h + 0.12, splay: b.splay ?? SPLAY, wide: b.shX + (b.arm + 0.16) * Math.sin(b.splay ?? SPLAY) + 0.09 },
  };
}
const KINDS = 6, ROBOT = 5;
/** Measurements of each body, for whoever puts things in its hands. */
export const STATURE = Array.from({ length: KINDS }, (_, i) => { const r = folk(i).rig; return { shX: r.shX, shY: r.shY, upper: r.upper, fore: r.fore, hipY: r.hipY, legL: r.hipY - r.ankle, headY: r.headY, tall: r.top - 0.12 }; });
// The peoples are measured by their own size, so an ordinary pair of arms is near enough.
PEOPLE_IDS.forEach((_, i) => (STATURE[16 + i] = STATURE[0]!));
/** Finished bodies, kept for the next city: they are the same people everywhere. */
const wardrobe = new Map<string, THREE.BufferGeometry>();
/** Same numbers, own buffers, so one crowd can be thrown away without undressing another. */
const share = (g: THREE.BufferGeometry) => {
  const o = new THREE.BufferGeometry();
  for (const k of ['position', 'normal', 'aRig', 'aCol']) { const a = g.attributes[k]!; o.setAttribute(k, new THREE.BufferAttribute(a.array, a.itemSize)); }
  o.setIndex(new THREE.BufferAttribute(g.index!.array, 1));
  return o;
};

function* meshFolk(f: Folk, cell: number, headCell: number, fat: number): Generator<void, THREE.BufferGeometry> {
  const { rig: R, solids } = f, CS = Math.cos(R.splay), SS = Math.sin(R.splay), split = R.neckY + 0.005;
  // Rough boxes round every solid, so each point only asks the few it is near.
  const q = 0.07, boxes = solids.map((s) => {
    const b = [9, 9, 9, -9, -9, -9];
    for (let y = -0.07; y < R.top + q; y += q) for (let x = -R.wide - q; x < R.wide + q; x += q) for (let z = -0.35; z < 0.4; z += q)
      if (s.f(x, y, z) < 0.13) [x, y, z].forEach((v, i) => { b[i] = Math.min(b[i]!, v); b[i + 3] = Math.max(b[i + 3]!, v); });
    return b;
  });
  yield;
  const off = (b: number[], x: number, y: number, z: number) => Math.max(b[0]! - x, x - b[3]!, b[1]! - y, y - b[4]!, b[2]! - z, z - b[5]!);
  const all = (x: number, y: number, z: number) => {
    let d = 9;
    for (let i = 0; i < solids.length; i++) {
      const s = solids[i]!, o = off(boxes[i]!, x, y, z), f = o > 0 ? o + 0.07 : s.f(x, y, z);
      d = d === 9 ? f : smin(d, f, s.k);
    }
    return d - fat;
  };
  const nearest = (x: number, y: number, z: number) => {
    let best = solids[0]!, bd = 9;
    for (let i = 0; i < solids.length; i++) {
      if (off(boxes[i]!, x, y, z) > 0) continue;
      const d = solids[i]!.f(x, y, z);
      if (d < bd) { bd = d; best = solids[i]!; }
    }
    return best;
  };
  const rig = (x: number, y: number, z: number, o: number[]) => {
    const s = nearest(x, y, z);
    o[0] = s.limb;
    o[1] = 0;
    o[2] = 0;
    // Shade that no light gets into: under hems, between the legs, inside of arms.
    o[3] = 1 - 0.55 * smoothstep(R.hem + 0.02, R.hem - 0.05, y) * smoothstep(R.hem - 0.45, R.hem - 0.1, y);
    if (s.limb === LIMB.legR || s.limb === LIMB.legL) {
      o[1] = smoothstep(R.hipY + 0.05, R.hipY - 0.07, y);
      o[2] = smoothstep(R.kneeY + 0.04, R.kneeY - 0.04, y);
    } else if (s.limb === LIMB.armR || s.limb === LIMB.armL) {
      const t = (Math.abs(x) - R.shX) * SS - (y - R.shY) * CS;
      o[1] = smoothstep(-0.05, 0.085, t);
      o[2] = smoothstep(R.upper - 0.035, R.upper + 0.035, t);
      o[3] *= 1 - 0.3 * smoothstep(0.02, -0.06, (Math.abs(x) - R.shX) * CS + (y - R.shY) * SS);
    } else if (s.limb === LIMB.head) o[1] = smoothstep(R.neckY - 0.03, R.neckY + 0.06, y);
  };
  const colour = (x: number, y: number, z: number, o: number[]) => {
    const c = nearest(x, y, z).col;
    for (let i = 0; i < 4; i++) o[i] = i === c ? 1 : 0;
  };
  const attrs = { aRig: { size: 4, at: rig }, aCol: { size: 4, at: colour } };
  const low = yield* sdfMesh({ sdf: headCell ? (x, y, z) => Math.max(all(x, y, z), y - split) : all, min: [-R.wide, -0.02, -0.32], max: [R.wide, headCell ? split + cell : R.top, 0.36], cell: [cell, cell, cell], attrs });
  if (!headCell) return low;
  const high = yield* sdfMesh({ sdf: (x, y, z) => Math.max(all(x, y, z), split - 0.012 - y), min: [-0.3, split - 0.03, -0.26], max: [0.3, R.top, 0.34], cell: [headCell, headCell, headCell], attrs });
  const g = new THREE.BufferGeometry(), n = low.attributes.position!.count;
  for (const [k, size] of [['position', 3], ['normal', 3], ['aRig', 4], ['aCol', 4]] as const) {
    const a = low.attributes[k]!.array as Float32Array, b = high.attributes[k]!.array as Float32Array, c = new Float32Array(a.length + b.length);
    c.set(a);
    c.set(b, a.length);
    g.setAttribute(k, new THREE.BufferAttribute(c, size));
  }
  const i0 = low.index!.array, i1 = high.index!.array, idx = new Uint32Array(i0.length + i1.length);
  idx.set(i0);
  for (let i = 0; i < i1.length; i++) idx[i0.length + i] = i1[i]! + n;
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  low.dispose();
  high.dispose();
  return g;
}

// ---------------------------------------------------------------------------------------------
// Motion and dress, on the GPU.

/** aAnim: stride phase 0..1, half the distance a planted foot travels under the body, what they do when standing, luck. */
const RIG_VERT = /* glsl */ `
  attribute vec4 aRig; attribute vec4 aAnim, aHR, aHL, aAct; uniform float uTime; uniform vec4 uLeg, uArm; uniform vec3 uTrunk;
  vec2 rt(vec2 p, float a) { float c = cos(a), s = sin(a); return vec2(c * p.x - s * p.y, s * p.x + c * p.y); }
  // Ankle relative to the hip: forward is -z. x: along, y: lift.
  vec3 footAt(float ph, float T) {
    const float D = 0.6; float heel = 0.0;
    if (ph < D) { float u = ph / D - 0.5; heel = 0.6 * smoothstep(0.15, 0.5, u) - 0.22 * smoothstep(-0.32, -0.5, u); return vec3(u * 2.0 * T, 0.04 * smoothstep(0.2, 0.5, u), heel); }
    float k = (ph - D) / (1.0 - D), e = k * k * (3.0 - 2.0 * k) - 0.11 * sin(6.28318 * k);
    return vec3(mix(T, -T, e), 0.13 * sin(3.14159 * pow(k, 0.8)) * smoothstep(0.0, 0.2, T) + 0.04 * (1.0 - smoothstep(0.0, 0.4, k)), mix(0.75, -0.22, smoothstep(0.15, 0.95, k)));
  }
  // Shoulders turn against the hips; the whole frame leans a little into the walk.
  void trunk(inout vec3 p, inout vec3 n, float tu, float go, float shift, float still, float drop, float t) {
    float hipY = uLeg.y, tall = smoothstep(hipY - 0.05, uTrunk.y, p.y), turn = aAct.z * tall - tu * tall;
    p.zx = rt(p.zx, turn); n.zx = rt(n.zx, turn);
    float lean = -(0.045 * go + aAct.y) * tall; p.yz = rt(p.yz - vec2(hipY, 0.0), lean) + vec2(hipY, 0.0); n.yz = rt(n.yz, lean);
    p.x += shift * (0.022 - 0.03 * tall * tall); p.y += -drop + 0.004 * sin(t * 1.5) * tall * still;
  }
  void rig(inout vec3 p, inout vec3 n) {
    vec3 p0 = p, n0 = n;
    float limb = aRig.x, w = aRig.y, low = aRig.z, T = aAnim.y, go = smoothstep(0.02, 0.22, T), ph = aAnim.x, luck = aAnim.w, t = uTime + luck * 97.0;
    float hipY = uLeg.y, legL = hipY - uLeg.w, still = (1.0 - go) * (1.0 - aAct.w), kind = floor(aAnim.z + 0.5), busy = max(aHR.w, aHL.w), bend = aAct.x;
    float flo = bend > 2.0 ? 0.0 : clamp(bend - 1.0, 0.0, 1.0), chr = clamp(bend - 2.0, 0.0, 1.0), sit = flo + chr, duck = bend > 2.0 ? 0.0 : min(bend, 1.0) * (1.0 - flo);
    // Standing people lean on one leg and then the other.
    float shift = sin(t * 0.43 + sin(t * 0.17) * 2.0) * still, beat = cos(12.56637 * (ph - 0.3));
    float drop = 0.012 + (legL - sqrt(max(legL * legL - T * T * 0.62, 0.01))) - 0.014 * beat * go + duck * legL * 0.46 + flo * (hipY - 0.13) + chr * max(hipY - 0.55, 0.0);
    vec3 fR = footAt(ph, T), fL = footAt(fract(ph + 0.5), T);
    fR *= go; fL *= go;
    float tu = (fR.x - fL.x) * 0.22;
    // Down on one knee, or as good as.
    float coat = smoothstep(hipY - 0.12, hipY - 0.35, uTrunk.x), stride = duck * legL * (1.0 - 0.7 * coat);
    fR.x += 0.24 * stride; fR.z += 0.7 * duck; fL.x -= 0.17 * stride;
    // Sitting: feet out in front, one a little further.
    fR.x -= flo * legL * 0.64 + chr * (hipY - uLeg.z); fL.x -= flo * legL * 0.74 + chr * (hipY - uLeg.z) * 0.86;
    float side = p.x > 0.0 ? 1.0 : -1.0;
    if (limb > 0.5 && limb < 2.5) {
      vec3 f = limb < 1.5 ? fR : fL; float s = limb < 1.5 ? 1.0 : -1.0;
      float thigh = hipY - uLeg.z, shin = uLeg.z - uLeg.w;
      vec2 a = vec2(f.x + s * 0.03 * still, legL - drop - f.y); // back, down
      float len = clamp(length(a), 0.2, (thigh + shin) * 0.999);
      float al = acos(clamp((thigh * thigh + len * len - shin * shin) / (2.0 * thigh * len), -1.0, 1.0));
      float kn = 3.14159 - acos(clamp((thigh * thigh + shin * shin - len * len) / (2.0 * thigh * shin), -1.0, 1.0));
      float hip = -atan(a.x, a.y) + al;
      float fw = smoothstep(uLeg.w + 0.035, uLeg.w - 0.01, p.y);
      vec3 q = p, m = n;
      float fa = -(hip - kn) - f.z;
      q.yz = rt(q.yz - vec2(uLeg.w, 0.0), fa * fw) + vec2(uLeg.w, 0.0); m.yz = rt(m.yz, fa * fw);
      q.yz = rt(q.yz - vec2(uLeg.z, 0.0), -kn * low) + vec2(uLeg.z, 0.0); m.yz = rt(m.yz, -kn * low);
      q.yz = rt(q.yz - vec2(hipY, 0.0), hip) + vec2(hipY, 0.0); m.yz = rt(m.yz, hip);
      q.x = mix(q.x, q.x - s * uLeg.x * 0.35, go * smoothstep(hipY, 0.0, p.y)) ;
      p = mix(p, q, w); n = normalize(mix(n, m, w));
      p.y -= drop; p.x += shift * 0.022 * smoothstep(0.1, hipY, p.y);
      return;
    }
    if (limb < 0.5 && p.y < hipY) {
      // Skirts of coats ride on whichever leg is in the way.
      float k = smoothstep(hipY, uTrunk.x, p.y), reach = (hipY - uTrunk.x) / hipY;
      float a = min(fR.x, fL.x), b = max(fR.x, fL.x), near = p.x > 0.0 ? fR.x : fL.x;
      float push = p.z < 0.0 ? mix(near, a, 0.6) : mix(near, b, 0.6);
      p.z += push * k * reach * 0.86; p.y = max(p.y + abs(push) * k * 0.08, drop + 0.03 * duck);
      if (sit > 0.0) {
        // Whatever hangs down is in the lap now.
        float s = hipY - p.y, a = sit * mix(1.75, 1.42, smoothstep(0.1, 0.5, s)) * smoothstep(-0.02, 0.1, s);
        p.yz = rt(p.yz - vec2(hipY, 0.0), a) + vec2(hipY, 0.0); n.yz = rt(n.yz, a); p.y = max(p.y, drop + 0.02);
      }
      // A coat goes over the knees of whoever kneels in it.
      p.z -= duck * coat * 0.3 * uTrunk.z * smoothstep(0.02, -0.06, p.z) * sin(3.14159 * sqrt(k)) * 2.0; p.x *= 1.0 + 0.25 * duck * coat * k;
      p.xz *= 1.0 + 0.03 * k * sin(t * 2.0 + p.x * 9.0) * go;
    }
    if (limb > 2.5 && limb < 4.5) {
      float s = limb < 3.5 ? 1.0 : -1.0, my = s > 0.0 ? fL.x : fR.x;
      // Swing, out, twist, elbow.
      vec4 j = vec4(-my * 0.95 - 0.02, 0.09, 0.15, 0.22 + 0.25 * go + max(0.0, -my) * 0.5);
      vec4 r = vec4(0.03 + 0.03 * sin(t * 0.7 + s), 0.1, 0.12, 0.25);
      if (kind == 1.0) {
        // Talking with the hands, in bursts.
        float on = smoothstep(-0.2, 0.5, sin(t * 0.5 + s * 0.8)), g = sin(t * 3.1 + s * 1.7) * 0.5 + sin(t * 5.3 + luck * 40.0) * 0.3;
        r = mix(r, vec4(0.42 + 0.14 * g, 0.16 + 0.06 * g, 0.35 - 0.3 * g, 1.35 + 0.28 * g), on);
      } else if (kind == 2.0) r = vec4(0.5 + 0.07 * s, 0.06, 1.12, 1.62 + 0.08 * s); // arms folded
      else if (kind == 3.0) r = s > 0.0 ? vec4(0.62, 0.08, 0.45, 1.5 + 0.03 * sin(t * 2.0)) : vec4(0.5, 0.05, 0.75, 1.42); // reading something in hand
      else if (kind == 4.0) r = vec4(-0.5, 0.14, 0.85, 0.75) * vec4(1.0, 1.0, -1.0, 1.0); // hands behind
      j = mix(r, j, go);
      vec3 o = vec3(s * uArm.x, uArm.y, 0.0), q = p - o, m = n;
      q.xy = rt(q.xy, -s * uArm.w); m.xy = rt(m.xy, -s * uArm.w);
      float up = uArm.z;
      q.yz = rt(q.yz + vec2(up, 0.0), j.w * low) - vec2(up, 0.0); m.yz = rt(m.yz, j.w * low);
      float tw = s * j.z; q.zx = rt(q.zx, tw); m.zx = rt(m.zx, tw);
      q.yz = rt(q.yz, j.x); m.yz = rt(m.yz, j.x);
      q.xy = rt(q.xy, s * j.y); m.xy = rt(m.xy, s * j.y);
      p = mix(p, q + o, w); n = normalize(mix(n, m, w));
      vec4 h = s > 0.0 ? aHR : aHL;
      if (h.w > 0.0) {
        // Hands with somewhere to be: two bones from the shoulder, wherever the trunk has taken it.
        vec3 S = o, no = vec3(0.0, 1.0, 0.0), g = p0 - o, gn = n0; trunk(S, no, tu, go, shift, still, drop, t); S.y -= 0.02 * duck;
        g.xy = rt(g.xy, -s * uArm.w); gn.xy = rt(gn.xy, -s * uArm.w);
        vec3 a = h.xyz - S; float L1 = uArm.z, L2 = uTrunk.z, len = clamp(length(a), abs(L1 - L2) + 0.02, (L1 + L2) * 0.997); a = normalize(a);
        vec3 b = normalize(vec3(s * 0.38, -1.0, 0.2)); b = normalize(b - a * dot(a, b));
        float ca = clamp((L1 * L1 + len * len - L2 * L2) / (2.0 * L1 * len), -1.0, 1.0);
        vec3 d = a * ca + b * sqrt(1.0 - ca * ca), f = normalize(a * len - d * L1), e = normalize(cross(b, a));
        mat3 U = mat3(e, -d, cross(e, -d)), F = mat3(e, -f, cross(e, -f));
        vec3 P = S + mix(U * g, d * L1 + F * (g + vec3(0.0, L1, 0.0)), low), N = normalize(mix(U * gn, F * gn, low));
        vec3 r0 = p0, rn = n0; trunk(r0, rn, tu, go, shift, still, drop, t);
        P = mix(r0, P, w); N = normalize(mix(rn, N, w));
        trunk(p, n, tu, go, shift, still, drop, t);
        p = mix(p, P, h.w); n = normalize(mix(n, N, h.w));
        return;
      }
    }
    if (limb > 4.5) {
      float yaw = still * (kind == 1.0 ? 0.32 * sin(t * 0.6) : 0.6 * smoothstep(0.3, 0.8, abs(sin(t * 0.19))) * sin(t * 0.31)) + go * 0.35 * smoothstep(0.6, 0.95, sin(t * 0.37)), nod = kind == 3.0 ? -0.42 * still : kind == 1.0 ? 0.09 * sin(t * 2.3) * still : 0.03 * sin(t * 0.5);
      yaw *= 1.0 - busy; nod = mix(nod * (1.0 - busy) + aAct.y * 0.6, -0.5, aAct.w);
      vec3 o = vec3(0.0, uTrunk.y, 0.0), q = (p - o) * (1.0 + max(aAnim.z - kind, 0.0)), m = n; // Children have big heads.
      q.yz = rt(q.yz, nod); m.yz = rt(m.yz, nod); q.zx = rt(q.zx, yaw); m.zx = rt(m.zx, yaw);
      p = mix(p, q + o, w); n = normalize(mix(n, m, w));
    }
    trunk(p, n, limb > 4.5 ? 0.0 : tu, go, shift, still, drop, t);
  }`;

const FRAG_PARS = /* glsl */ `
  varying vec3 vBP; varying vec3 vBN; varying vec4 vC; varying float vAo; varying vec3 vIA, vIB, vIS, vIT; varying float vLuck;
  uniform sampler2D uDetail; uniform vec4 uFace; uniform vec3 uHead; uniform float uFill, uGain, uTime; uniform vec3 uAmb;
  float gR, gSkin; vec3 gGlow; vec4 gD;`;
const FRAG_COLOR = /* glsl */ `
  {
    vec3 w = pow(abs(normalize(vBN)), vec3(4.0)); w /= w.x + w.y + w.z; vec3 q = vBP * 1.7 + vLuck * 7.0;
    vec4 a = texture2D(uDetail, q.yz) * w.x + texture2D(uDetail, q.xz) * w.y + texture2D(uDetail, q.xy) * w.z; q *= 4.3;
    gD = texture2D(uDetail, q.yz) * w.x + texture2D(uDetail, q.xz) * w.y + texture2D(uDetail, q.xy) * w.z;
    // Whichever cloth is strongest here wins outright, so borders stay cut rather than smeared.
    float tr = 1.0 - vC.x - vC.y - vC.z - vC.w; vec3 c = vIA; float best = vC.x; gR = 0.92; gSkin = 0.0; gGlow = vec3(0.0);
    if (vC.y > best) { best = vC.y; c = vIB; } if (vC.z > best) { best = vC.z; c = vIS; gSkin = 1.0; gR = 0.52; }
    if (vC.w > best) { best = vC.w; c = mix(vec3(0.028, 0.022, 0.018), vIB * 0.25, 0.4); gR = 0.6; } if (tr > best) c = vIT;
    float px = length(fwidth(vBP)), fine = 1.0 - smoothstep(0.002, 0.01, px);
    c *= mix(0.72 + 0.4 * a.r + 0.2 * gD.r, 0.94 + 0.12 * a.r, gSkin);
    if (gSkin < 0.5) {
      // Hems and boots pick up the street; a centre seam and a fold or two.
      c = mix(c, vec3(0.13, 0.11, 0.09), 0.45 * smoothstep(0.42, 0.02, vBP.y + (a.r - 0.5) * 0.3));
      if (vBP.z < 0.0 && best == vC.x) c *= 1.0 - 0.45 * fine * (1.0 - smoothstep(0.0015, 0.004 + px, abs(vBP.x - 0.012)));
      if (uFace.w > 0.5 && uFace.w < 1.5) { gR = 0.42 + 0.2 * a.r; c *= 1.0 - 0.6 * fine * (1.0 - smoothstep(0.002, 0.005, abs(vBP.y - 1.13))); }
    }
    vec3 h = vBP - uHead;
    if (h.y > -0.12 && vBN.z < 0.1) {
      vec2 e = vec2(abs(h.x) - uFace.x, h.y - uFace.y); float r = uFace.z;
      if (uFace.w < 0.5 && gSkin > 0.5) {
        float d = length(e * vec2(0.8, 1.35)) / r;
        float lid = step(0.0, vLuck) * step(-0.15, sin(uTime * 0.9 + vLuck * 50.0) + 0.99 * step(0.02, fract(uTime * 0.23 + vLuck * 13.0)));
        c = mix(c, c * 0.45, exp(-d * d * 0.35) * 0.6);
        c = mix(c, vec3(0.012), (1.0 - smoothstep(0.75, 1.05, d)) * lid); gR = mix(gR, 0.12, (1.0 - smoothstep(0.7, 1.0, d)) * lid);
        // Brow and mouth, barely.
        c *= 1.0 - 0.55 * exp(-pow((e.y - r * 1.75 + e.x * e.x * 6.0) / (r * 0.35), 2.0)) * smoothstep(r * 2.0, r * 0.9, abs(e.x));
        c = mix(c, c * vec3(0.62, 0.42, 0.4), exp(-pow((h.y + 0.052) / 0.0075, 2.0)) * smoothstep(0.03, 0.018, abs(h.x)) * 0.8);
      } else if (uFace.w > 1.5 && vC.w > 0.5) {
        float d = length(e) / r; c = mix(c, vec3(0.01, 0.012, 0.014), 1.0 - smoothstep(0.9, 1.1, d)); gR = mix(gR, 0.08, 1.0 - smoothstep(0.9, 1.1, d));
        c = mix(c, vec3(0.16, 0.13, 0.09), smoothstep(0.95, 1.1, d) * (1.0 - smoothstep(1.25, 1.4, d)));
      } else if (uFace.w > 0.5 && uFace.w < 1.5 && vC.w > 0.5) {
        gR = 0.1; float d = length(vec2(max(abs(h.x) - uFace.x, 0.0), e.y)) - 0.0045;
        gGlow = mix(vec3(0.45, 0.8, 0.95), vec3(1.0, 0.7, 0.38), step(0.55, fract(vLuck * 7.0))) * ((1.0 - smoothstep(-0.001, 0.0025 + px * 0.5, d)) * 1.6 + 0.12 * exp(-max(d, 0.0) * 90.0));
      }
    }
    diffuseColor.rgb = c * vAo;
  }`;
const FRAG_EMIT = /* glsl */ `
  {
    vec3 q = -vViewPosition - uPC, up = normalize(q), V = normalize(vViewPosition);
    totalEmissiveRadiance += gGlow * uGain + diffuseColor.rgb * (uAmb + uFill * (0.7 + 0.3 * normal.y));
    totalEmissiveRadiance += diffuseColor.rgb * sunAt(-vViewPosition) * max(dot(up, uSunV), 0.0) * 0.06 * (0.5 - 0.5 * dot(normal, up));
    // Skin lets a little light through; cloth catches some at grazing angles.
    totalEmissiveRadiance += diffuseColor.rgb * mix(skyAt(-vViewPosition, normal) * 0.25 * pow(1.0 - saturate(dot(normal, V)), 3.0), vec3(1.0, 0.45, 0.3) * sunAt(-vViewPosition) * 0.016 * saturate(dot(normal, uSunV) * 0.5 + 0.5), gSkin);
  }`;

/** A soft patch of shade under each pair of feet, laid on whatever the depth buffer shows there. */
export const SHADE_VERT = /* glsl */ `
attribute vec3 aAt, aUp; attribute float aSize;
varying vec3 vC, vU, vW; varying float vS;
void main() {
  vec3 c = (modelMatrix * vec4(aAt, 1.0)).xyz, u = normalize(mat3(modelMatrix) * aUp);
  vC = (viewMatrix * vec4(c, 1.0)).xyz; vU = mat3(viewMatrix) * u; vS = aSize;
  vec3 a = normalize(cross(u, abs(u.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0))), b = cross(u, a);
  vec4 v = vec4((viewMatrix * vec4(c + (a * position.x + b * position.z) * aSize + u * position.y * 0.3, 1.0)).xyz, 1.0);
  vW = v.xyz; gl_Position = projectionMatrix * v;
}`;
export const SHADE_FRAG = /* glsl */ `
varying vec3 vC, vU, vW; varying float vS;
uniform highp sampler2D uDepth; uniform float uLogFar; uniform vec2 uRes;
void main() {
  vec3 p = vW * ((eyeZ(texture2D(uDepth, gl_FragCoord.xy / uRes).r)) / max(-vW.z, 1e-3)), d = p - vC;
  float h = dot(d, vU), r = length(d - vU * h) / vS;
  float a = (0.62 * exp(-r * r * 16.0) + 0.34 * exp(-r * r * 4.0)) * smoothstep(1.0, 0.7, r) * smoothstep(0.32, 0.14, abs(h));
  if (a < 0.004) discard;
  gl_FragColor = vec4(0.0, 0.0, 0.0, a);
}`;

const CLOTH: Rgb[] = [[0.075, 0.07, 0.062], [0.13, 0.115, 0.09], [0.19, 0.155, 0.11], [0.055, 0.07, 0.085], [0.1, 0.115, 0.1], [0.14, 0.083, 0.06], [0.24, 0.21, 0.17], [0.085, 0.055, 0.055], [0.12, 0.13, 0.145], [0.17, 0.135, 0.085], [0.045, 0.045, 0.05], [0.09, 0.1, 0.07]];
const TROUSERS: Rgb[] = [[0.05, 0.048, 0.046], [0.08, 0.075, 0.068], [0.05, 0.06, 0.08], [0.11, 0.09, 0.07], [0.07, 0.075, 0.06]];
const TRIMS: Rgb[] = [[0.27, 0.115, 0.065], [0.27, 0.235, 0.175], [0.12, 0.16, 0.19], [0.22, 0.175, 0.105], [0.13, 0.055, 0.05], [0.15, 0.17, 0.12], [0.36, 0.33, 0.28]];
const HI_VIS: Rgb[] = [[0.33, 0.125, 0.05], [0.31, 0.25, 0.1], [0.36, 0.34, 0.3]];
const SKINS: Rgb[][] = [
  [[0.46, 0.31, 0.235], [0.34, 0.21, 0.145], [0.21, 0.125, 0.085], [0.12, 0.07, 0.048], [0.062, 0.038, 0.029], [0.4, 0.27, 0.19]],
  [[0.2, 0.17, 0.13], [0.16, 0.115, 0.09], [0.14, 0.16, 0.15], [0.26, 0.19, 0.14]],
  [[0.17, 0.21, 0.23], [0.27, 0.25, 0.23], [0.12, 0.14, 0.18], [0.24, 0.2, 0.25]],
];
const SHELLS: Rgb[] = [[0.5, 0.47, 0.42], [0.3, 0.31, 0.31], [0.4, 0.34, 0.23], [0.22, 0.26, 0.28]];

interface Swarm { mesh: THREE.InstancedMesh; anim: THREE.InstancedBufferAttribute; act: THREE.InstancedBufferAttribute[]; /** Coat, trousers, skin and trim, packed: there are only sixteen attributes to be had. */ dye: THREE.InstancedBufferAttribute[]; n: number }
const NEAR_MAX = 44, FAR_RANGE = 260;

/** Pedestrians. One draw per body type and level of detail; the shader does the walking. */
export class Crowd {
  /** Extra light where the sun does not reach: street lamps, station decks. Linear irradiance. */
  readonly ambient = new THREE.Color(0, 0, 0);
  private root = new THREE.Group();
  private fx: FxFollow;
  private near: (Swarm | null)[] = new Array<Swarm | null>(KINDS).fill(null);
  private far: (Swarm | null)[] = new Array<Swarm | null>(KINDS).fill(null);
  /** Down the street: a shape in the right clothes. */
  private dim: (Swarm | null)[] = new Array<Swarm | null>(KINDS).fill(null);
  private work = new SlowWork();
  private trash: { dispose(): void }[] = [];
  private dead = false;
  private u = { uTime: { value: 0 }, uFill: { value: 0.1 }, uGain: { value: 1 }, uAmb: { value: this.ambient } };
  private figures: Figures;
  private shade: THREE.Mesh;
  private shadeGeo = new THREE.InstancedBufferGeometry();
  private nearDist = 20;
  // Per slot.
  private known: Uint32Array;
  private fresh: Uint8Array;
  private kind: Uint8Array;
  private size: Float32Array;
  private idle: Uint8Array;
  private luck: Float32Array;
  private phase: Float32Array;
  private pace: Float32Array;
  private look: Float32Array;

  constructor(private world: World, private lit: LitUniforms, private parent: THREE.Object3D, private max: number, /** Most to draw in full detail, and how near they have to be. */ private fine = NEAR_MAX, private finest = 20) {
    this.nearDist = finest;
    this.known = new Uint32Array(max);
    this.fresh = new Uint8Array(max).fill(1);
    this.kind = new Uint8Array(max);
    this.size = new Float32Array(max);
    this.idle = new Uint8Array(max);
    this.luck = new Float32Array(max);
    this.phase = new Float32Array(max);
    this.pace = new Float32Array(max);
    this.look = new Float32Array(max * 12);
    parent.add(this.root);
    this.fx = new FxFollow(parent);
    world.fx.add(this.fx);
    const g = this.shadeGeo, cube = new THREE.BoxGeometry(2, 2, 2);
    g.index = cube.index;
    g.setAttribute('position', cube.attributes.position!);
    for (const [k, n] of [['aAt', 3], ['aUp', 3], ['aSize', 1]] as const) g.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(max * n), n).setUsage(THREE.DynamicDrawUsage));
    g.instanceCount = 0;
    const m = new THREE.ShaderMaterial({ vertexShader: SHADE_VERT, fragmentShader: SHADE_FRAG, uniforms: { ...world.pipe.depthUniforms }, transparent: true, depthTest: false, depthWrite: false, side: THREE.BackSide });
    this.shade = new THREE.Mesh(g, m);
    this.shade.frustumCulled = false;
    this.shade.renderOrder = -3;
    this.fx.add(this.shade);
    this.trash.push(g, m, cube);
    this.figures = new Figures(this.root, lit, this.u, max, Math.min(fine, 26), world.quality !== 'low', STATURE.slice(0, KINDS).map((s) => s.shY));
    // Everyone turns up as a rough figure first, and then as themselves. Robots stay as they were made.
    const people = Array.from({ length: KINDS }, (_, i) => folk(i)), mats = people.map((f, i) => this.dress(f, i));
    people.forEach((f, i) => this.grow(`far${i}`, () => meshFolk(f, 0.047, 0, 0.006), (geo) => (this.far[i] = this.swarm(geo, mats[i]!.skin, null, max))));
    if (fine < NEAR_MAX) people.forEach((f, i) => this.grow(`dim${i}`, () => meshFolk(f, 0.1, 0, 0.02), (geo) => (this.dim[i] = this.swarm(geo, mats[i]!.skin, null, max))));
    people.forEach((f, i) => i === ROBOT && this.grow(`near${i}`, () => meshFolk(f, 0.025, 0.0122, 0), (geo) => (this.near[i] = this.swarm(geo, mats[i]!.skin, mats[i]!.depth, NEAR_MAX))));
  }

  private grow(key: string, job: () => Generator<void, THREE.BufferGeometry>, done: (g: THREE.BufferGeometry) => void) {
    const self = this;
    this.work.add((function* () {
      let g = wardrobe.get(key);
      if (!g) wardrobe.set(key, (g = yield* job()));
      if (!self.dead) done(share(g));
    })());
  }

  private dress(f: Folk, i: number) {
    const R = f.rig, rig = {
      uTime: this.u.uTime, uLeg: { value: new THREE.Vector4(R.hipX, R.hipY, R.kneeY, R.ankle) }, uArm: { value: new THREE.Vector4(R.shX, R.shY, R.upper, R.splay) },
      uTrunk: { value: new THREE.Vector3(Math.min(R.hem, R.hipY - 0.02), R.neckY, R.fore) },
    };
    const skin = patchLit(new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: f.metal }), this.lit, {
      key: 'crowd',
      uniforms: { ...this.u, ...rig, uDetail: { value: this.world.tex.detail }, uFace: { value: new THREE.Vector4(R.eyeX, R.eyeY, R.eyeR, f.face) }, uHead: { value: new THREE.Vector3(0, R.headY, 0) } },
      vertPars: `${RIG_VERT}\nattribute vec4 aCol; attribute vec4 aL0, aL1, aL2; varying vec3 vBP; varying vec3 vBN; varying vec4 vC; varying float vAo; varying vec3 vIA, vIB, vIS, vIT; varying float vLuck;`,
      vertNormal: 'vec3 rp = position; rig(rp, objectNormal);',
      vertBegin: 'transformed = rp; vBP = position; vBN = normal; vC = aCol; vAo = aRig.w; vIA = aL0.xyz; vIB = vec3(aL0.w, aL1.xy); vIS = vec3(aL1.zw, aL2.x); vIT = aL2.yzw; vLuck = aAct.w > 0.5 ? -aAnim.w - 0.01 : aAnim.w;',
      fragPars: FRAG_PARS, color: FRAG_COLOR, rough: 'roughnessFactor = gR;',
      normal: 'normal = normalize(normal + vec3(gD.gb - 0.5, 0.0) * mix(0.55, 0.12, gSkin));',
      emissive: FRAG_EMIT,
    });
    const depth = new THREE.MeshDepthMaterial();
    depth.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, rig);
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${RIG_VERT}`).replace('#include <begin_vertex>', '#include <begin_vertex>\nvec3 dn = normal; rig(transformed, dn);');
    };
    depth.customProgramCacheKey = () => 'crowd-depth';
    skin.name = `crowd${i}`;
    this.trash.push(skin, depth);
    return { skin, depth };
  }

  private swarm(g: THREE.BufferGeometry, mat: THREE.Material, depth: THREE.Material | null, max: number): Swarm {
    const attr = (name: string, n: number) => {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(max * n), n).setUsage(THREE.DynamicDrawUsage);
      g.setAttribute(name, a);
      return a;
    };
    const s = { anim: attr('aAnim', 4), act: ['aHR', 'aHL', 'aAct'].map((k) => attr(k, 4)), dye: ['aL0', 'aL1', 'aL2'].map((k) => attr(k, 4)), n: 0 };
    const mesh = new THREE.InstancedMesh(g, mat, max);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.count = 0;
    mesh.frustumCulled = false;
    mesh.receiveShadow = true;
    if (depth) {
      mesh.castShadow = true;
      mesh.customDepthMaterial = depth;
    }
    this.root.add(mesh);
    this.trash.push(g, mesh);
    return { mesh, ...s };
  }

  /** Decides who somebody is, once, from their seed. */
  private meet(i: number, seed: number, cast = 255) {
    this.known[i] = seed; this.figures.forget(i);
    const r = new Rng(seed);
    const own = r.weighted([[0, 3.4], [1, 2.2], [2, 1.5], [3, 1.5], [4, 1.2], [5, 1.1]] as const), k = cast < KINDS ? cast : cast < 8 ? 0 : own;
    this.figures.smart[i] = cast === 6 ? 1 : cast === 7 ? 2 : 0;
    this.kind[i] = k;
    const kin = kinOf(cast); this.figures.kin[i] = kin ? PEOPLE_IDS.indexOf(kin) + 1 : 0;
    if (kin) this.kind[i] = 0;
    this.size[i] = k === 5 ? 1 : 1 + clamp(r.gauss(), -1.8, 1.8) * (k === 0 || k === 1 ? 0.04 : 0.05);
    this.idle[i] = k === 5 ? r.pick([0, 0, 4]) : r.weighted([[0, 2], [1, 3], [2, 1.6], [3, 1.8], [4, 0.8]] as const);
    this.luck[i] = r.next();
    if (this.fresh[i]) this.phase[i] = r.next();
    this.pace[i] = r.range(0.93, 1.07);
    const vary = (c: Rgb, v: number): Rgb => { const m = 1 + r.range(-v, v); return [c[0] * m, c[1] * m, c[2] * m]; };
    const a = k === 5 ? vary(r.pick(SHELLS), 0.1) : vary(r.pick(CLOTH), 0.3), b = vary(r.pick(TROUSERS), 0.3);
    const t = k === 1 ? r.pick(HI_VIS) : k === 5 ? r.pick(HI_VIS) : vary(r.pick(TRIMS), 0.25), s = vary(r.pick(SKINS[k === 3 ? 1 : k === 4 ? 2 : 0]!), 0.12);
    this.look.set([...a, ...b, ...s, ...t], i * 12);
    if (kin) { const n = PEOPLE_IDS.indexOf(kin); this.size[i] = kinTall(n) * (1 + clamp(r.gauss(), -1.6, 1.6) * 0.045); this.look.set(kinDress(n, r), i * 12); }
  }

  /** How much larger than their pattern somebody is, before the caller's own scale. */
  sizeOf(i: number, seed: number, cast = 255) {
    if (this.fresh[i] || this.known[i] !== seed) { this.meet(i, seed, cast); this.fresh[i] = 0; }
    return this.size[i]!;
  }

  /** Joints of slot `i` as last drawn, as `Rag` has them, in the axes the crowd stands in. False if there are none to be had. */
  joints(i: number, out: Float64Array) { return this.figures.ready && this.kind[i] !== ROBOT && this.figures.joints(i, out); }
  /** Whether slot `i` runs on batteries. */
  machine(i: number) { return this.kind[i] === ROBOT; }
  /** Which of the peoples slot `i` is, or -1. */
  kin(i: number) { return (this.figures.kin[i] ?? 0) - 1; }
  /** Which shape slot `i` is. */
  sort(i: number) { return this.kind[i] ?? 0; }
  wound(i: number, at: { x: number; y: number; z: number }, size: number, rgb: Rgb) { if (this.kind[i] !== ROBOT) this.figures.wound(i, at, size, rgb); }
  tint(i: number, rgb: Rgb, k: number) { if (this.kind[i] !== ROBOT) this.figures.tint(i, rgb, k); }
  clean(i: number) { this.figures.clean(i); }
  /** Takes something off whoever is in slot `i`. False if it is not that sort of body, or not here yet. */
  sever(i: number, limb: Limb, vel: THREE.Vector3, rgb: Rgb, burst = false) { return this.kind[i] !== ROBOT && this.figures.ready && this.figures.sever(i, limb, vel, rgb, burst); }
  /** Where it used to be, and which way that looks. */
  stump(i: number, limb: Limb, at: THREE.Vector3, out: THREE.Vector3) { return this.figures.cutOf(i, limb, at, out); }
  /** Forgets whatever is lying about. */
  sweep() { this.figures.pieces.length = 0; }
  get pieces(): readonly Piece[] { return this.figures.pieces; }
  set ground(g: Ground | null) { this.figures.ground = g; }

  update(dt: number, time: number, w: Walkers, camLocal: THREE.Vector3): void {
    this.u.uTime.value = time % 3600;
    const eye = clamp(0.36 / Math.max(this.world.pipe.exposure, 0.05), 0.2, 1.4);
    this.u.uGain.value = eye;
    this.u.uFill.value = 0.05 * eye;
    this.work.run(5);
    for (const s of this.near) if (s) s.n = 0;
    for (const s of this.far) if (s) s.n = 0;
    for (const s of this.dim) if (s) s.n = 0;
    const n = Math.min(w.count, this.max), L = this.look, at = this.shadeGeo.attributes.aAt!.array as Float32Array, ups = this.shadeGeo.attributes.aUp!.array as Float32Array, sz = this.shadeGeo.attributes.aSize!.array as Float32Array;
    const F = this.figures.ready ? this.figures : null;
    F?.begin(dt, camLocal);
    let close = 0, shades = 0;
    for (let i = 0; i < n; i++) {
      if (w.scale && w.scale[i]! <= 0) continue;
      const seed = w.seed[i]!;
      if (this.fresh[i] || this.known[i] !== seed) {
        this.meet(i, seed, w.cast?.[i]);
        this.fresh[i] = 0;
      }
      const k = this.kind[i]!, grown = w.scale?.[i] ?? 1, size = this.size[i]! * grown, v = w.speed[i]!, tall = k === 4 ? 1.24 : k === 3 ? 0.72 : 1;
      // Short steps for short legs. A planted foot covers exactly the ground its owner does.
      const step = v > 0.03 ? 0.6 * Math.pow(v, 0.55) * Math.pow(tall * size, 0.6) * this.pace[i]! : 1;
      this.phase[i] = (this.phase[i]! + (v / (F && k !== ROBOT ? F.round(i, v / size) * size : 2 * step)) * dt) % 1;
      const T = v > 0.03 ? (0.6 * step) / size : 0;
      const j = i * 3;
      vp.set(w.pos[j]!, w.pos[j + 1]!, w.pos[j + 2]!);
      const d = vp.distanceTo(camLocal);
      if (d > FAR_RANGE) continue;
      vy.set(w.up[j]!, w.up[j + 1]!, w.up[j + 2]!);
      // Nobody is drawn from the inside, where the lens stands in them.
      if (d < 2.3) { const h = vy.dot(camLocal) - vy.dot(vp); if (h > -0.3 && h < 2.1 * size && d * d - h * h < 0.3) continue; }
      vz.set(-w.dir[j]!, -w.dir[j + 1]!, -w.dir[j + 2]!);
      vx.copy(vy).cross(vz).normalize();
      vz.copy(vx).cross(vy);
      const real = k !== ROBOT ? F : null;
      const nr = this.near[k], fr = this.far[k];
      let s = fr;
      if (real) s = null;
      else if (d < this.nearDist) {
        close++;
        if (nr && close <= this.fine) s = nr;
      } else if (d > 34 && this.dim[k]) s = this.dim[k]!;
      if (!s && !real) continue;
      // Fades out by shrinking at the edge of sight.
      const g = size * smoothstep(FAR_RANGE, FAR_RANGE * 0.92, d);
      m4.makeBasis(vx, vy, vz).scale(vs.setScalar(g)).setPosition(vp);
      const W = w.tumble, e5 = i * 5;
      if (W && (W[e5 + 3] || W[e5] || W[e5 + 1] || W[e5 + 2])) {
        const h = 0.88 * grown;
        qt.set(W[e5]!, W[e5 + 1]!, W[e5 + 2]!, W[e5 + 3]!); vs.copy(vy).multiplyScalar(h).applyQuaternion(qt);
        m4.makeRotationFromQuaternion(qt).multiply(m5.makeBasis(vx, vy, vz).scale(v1.setScalar(g))).setPosition(vp.x + vy.x * (h + W[e5 + 4]!) - vs.x, vp.y + vy.y * (h + W[e5 + 4]!) - vs.y, vp.z + vy.z * (h + W[e5 + 4]!) - vs.z);
      }
      const G = w.rag, e46 = i * 46, rw = G ? G[e46]! : 0;
      if (rw > 0 && !real) {
        // All in one piece: the way the trunk lies, with the hips where the hips are.
        const J = (n: number, t: THREE.Vector3) => t.set(G![e46 + 1 + n * 3]!, G![e46 + 2 + n * 3]!, G![e46 + 3 + n * 3]!);
        J(1, v2).sub(J(0, v1)).normalize(); J(9, v3).sub(J(12, v1)).addScaledVector(v2, -v3.dot(v2)).normalize(); v1.copy(v3).cross(v2);
        qt.setFromRotationMatrix(m5.makeBasis(v3, v2, v1)); qt.slerp(q0.identity(), 1 - rw);
        J(0, v1).multiplyScalar(rw).addScaledVector(v3.set(0, 0.92 * size, 0), 1 - rw); v1.sub(v3.set(0, 0.92 * size, 0).applyQuaternion(qt));
        m4.makeBasis(vx, vy, vz).setPosition(vp).multiply(m5.compose(v1, qt, vs.setScalar(g)));
      }
      const A = w.act, o = i * 12, own = w.idle && w.idle[i]! < 5 ? w.idle[i]! : this.idle[i]!;
      for (let c = 0; c < 12; c++) dye[c] = L[o + c]!;
      const U = w.uniform;
      if (U && U[j]! >= 0 && !(w.idle && k === 5 && w.cast![i] === 255)) for (let c = 0; c < 3; c++) {
        const x = U[j + c]!;
        dye[c] = x;
        dye[3 + c] = x * 0.3 + (c === 2 ? 0.022 : 0.02);
        dye[9 + c] = w.trim && w.trim[j]! >= 0 ? w.trim[j + c]! : x * 0.45 + (c === 0 ? 0.2 : c === 1 ? 0.18 : 0.14);
      }
      if (real) {
        doing.phase = this.phase[i]!; doing.speed = v / size; doing.idle = own; doing.luck = this.luck[i]!; doing.time = time % 3600; doing.act = A ?? null; doing.o = o; doing.rw = rw; doing.rag = null; doing.chair = this.figures.kin[i] ? 0.55 / size : undefined;
        if (rw > 0) { for (let c = 0; c < 45; c++) bones[c] = G![e46 + 1 + c]! / size; doing.rag = bones; doing.ro = 0; }
        doing.gaze = w.gaze?.[i * 2]; doing.keen = w.gaze?.[i * 2 + 1];
        doing.head = grown < 0.8 ? 1.9 - grown * 0.9 : 1;
        real.add(i, k, seed, d, m4, doing, dye, !!U && U[j]! >= 0, w.hat?.[i]);
      }
      const q = s ? s.n++ : 0;
      if (s) {
        s.mesh.setMatrixAt(q, m4);
        s.anim.setXYZW(q, this.phase[i]!, T, own + (grown < 0.8 ? 0.34 : 0), this.luck[i]!);
        s.act.forEach((x, h) => { if (A) x.setXYZW(q, A[o + h * 4]!, A[o + h * 4 + 1]!, A[o + h * 4 + 2]!, A[o + h * 4 + 3]!); });
      }
      s?.dye.forEach((x, h) => x.setXYZW(q, dye[h * 4]!, dye[h * 4 + 1]!, dye[h * 4 + 2]!, dye[h * 4 + 3]!));
      if (d < 90 && (!real || real.known(i))) {
        const e = shades++;
        at[e * 3] = vp.x; at[e * 3 + 1] = vp.y; at[e * 3 + 2] = vp.z;
        ups[e * 3] = vy.x; ups[e * 3 + 1] = vy.y; ups[e * 3 + 2] = vy.z;
        sz[e] = (k === 3 ? 0.95 : 0.74) * size;
        if (rw > 0.5) {
          const x = (G![e46 + 1]! + G![e46 + 4]!) / 2, z = (G![e46 + 3]! + G![e46 + 6]!) / 2, h = (G![e46 + 2]! + G![e46 + 5]!) / 2;
          at[e * 3] = vp.x + vx.x * x + vz.x * z; at[e * 3 + 1] = vp.y + vx.y * x + vz.y * z; at[e * 3 + 2] = vp.z + vx.z * x + vz.z * z;
          sz[e] = Math.max(0.2, 1.05 - Math.max(0, h - 0.4) * 0.5) * size;
        } else if (A && A[o + 11]! > 0.5) {
          // Lying down: the shade goes under the middle of them, on the floor.
          at[e * 3] = vp.x + vy.x * 0.8 * size; at[e * 3 + 1] = vp.y - 0.1; at[e * 3 + 2] = vp.z + vy.z * 0.8 * size;
          ups[e * 3] = 0; ups[e * 3 + 1] = 1; ups[e * 3 + 2] = 0;
          sz[e] = 1.15 * size;
        }
      }
    }
    F?.end();
    // In a crush, detail is kept for whoever is closest.
    this.nearDist += (clamp(close > this.fine ? this.nearDist * 0.7 : close < this.fine * 0.75 ? this.nearDist * 1.2 : this.nearDist, 4, this.finest) - this.nearDist) * damp(3, dt);
    for (const list of [this.near, this.far, this.dim]) for (const s of list) {
      if (!s) continue;
      s.mesh.count = s.n;
      s.mesh.visible = s.n > 0;
      if (!s.n) continue;
      if (w.act) for (const x of s.act) first(x, s.n);
      first(s.mesh.instanceMatrix, s.n); first(s.anim, s.n); for (const x of s.dye) first(x, s.n);
    }
    this.shadeGeo.instanceCount = shades;
    this.shade.visible = shades > 0 && this.parent.visible;
    for (const k of ['aAt', 'aUp', 'aSize'] as const) if (shades) first(this.shadeGeo.attributes[k] as THREE.BufferAttribute, shades);
  }

  dispose(): void {
    this.dead = true;
    this.work.clear();
    this.figures.dispose();
    this.parent.remove(this.root);
    this.world.fx.remove(this.fx);
    for (const t of this.trash) t.dispose();
  }
}

const m4 = new THREE.Matrix4(), vx = new THREE.Vector3(), vy = new THREE.Vector3(), vz = new THREE.Vector3(), vp = new THREE.Vector3(), vs = new THREE.Vector3();
const m5 = new THREE.Matrix4(), qt = new THREE.Quaternion(), q0 = new THREE.Quaternion(), v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3(), bones = new Float32Array(45);
const dye = new Float32Array(12);
const doing: Doing = { phase: 0, speed: 0, idle: 0, luck: 0, time: 0, act: null, o: 0, head: 1 };

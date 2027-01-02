import * as THREE from 'three';
import { TAU, clamp, damp, lerp, saturate, smoothstep } from '../core/math';
import { Noise } from '../core/noise';
import { Rng } from '../core/rng';
import { SMALL_ARM, type ArmId } from '../universe/smallarms';
import { loadBody, type Body } from './android-body';
import { bodySkin, digits, extraBones, LID } from './android-skin';
import { carry, elbow, reachFor, seat, setSeat, shorten, slideBack, wrists } from './android-hold';
import { sdfMesh, smin, type Sdf } from './life';
import { Attire, figured, figures } from './capital/shopwear';
import { patchLit } from './lit';
import { NOISE_GLSL } from './shaders/common';
import { ArmMesh, nearDepth } from './sidearms';
import { WristTool } from './cutterfx';
import type { World } from './world';

export interface AndroidPose {
  /** 0 to 1: both arms out in front, round something; and sitting on something. */ carry?: number; sit?: number;
  /** On something's back: how much, half its width under the legs in metres, whether it is so wide that the legs go out in front, how far they lean out sideways (radians, + left) and forwards, and one hand up. */ ride?: { k: number; wide: number; broad: boolean; lean: number; fore: number; whoop: number } | null;
  /** Pulled along by the hands, swimming or not. */ tow?: boolean;
  /** m/s over ground. */
  speed: number;
  /** -1 left to 1 right. */
  strafe: number;
  /** -1 backwards to 1 forwards. */
  forward: number;
  grounded: boolean;
  vy: number;
  jet: boolean;
  swim: boolean;
  /** Swimming: 0 at the top to 1 under it, the propeller on, and how hard it is trying. */ dive?: number; rush?: number; effort?: number; /** What is in hand works in water. */ wet?: boolean;
  /** Head relative to body, radians. Yaw is positive to the left, pitch positive upwards. */
  lookYaw: number;
  lookPitch: number;
  /** 0..1 landing squash. */
  crouch: number;
  /** The cutter on the right wrist: over a half it is up and pointed where we look. How hot it is, 0 to 1, and which lens is in it. */
  cut?: number; cutHeat?: number; cutLens?: number;
  /** Gun in hand rather than put away. Only matters once something is held. */
  armed?: boolean;
  /** 0 carried or fired from the hip, 1 along the sights. */
  aim?: number;
  /** Where the gun points, radians upwards. Left out, it follows the head. */
  pitch?: number;
  /** Recoil right now: the weapon's kick, dying away. */
  kick?: number;
  /** 0..1 through a reload, 0 when not. */
  reload?: number;
  /** Turns the barrels have made, for guns with several, and how full the gauge on the side is, 0 to 1. */
  drum?: number;
  full?: number;
}

type V3 = [number, number, number];

// ---------------------------------------------------------------------------------------------
// Skeleton. Metres, feet at 0, facing -Z, so +X is the android's right.

export const B = {
  pelvis: 0, spine: 1, chest: 2, neck: 3, head: 4,
  armR: 5, foreR: 6, handR: 7, fingR: 8, tipR: 9, armL: 10, foreL: 11, handL: 12, fingL: 13, tipL: 14,
  thighR: 15, shinR: 16, footR: 17, toeR: 18, thighL: 19, shinL: 20, footL: 21, toeL: 22,
  tail: 23, // four in a row
} as const;
const HIP_X = 0.092, HIP_Y = 0.92, THIGH = 0.42, SHIN = 0.415, ANKLE = 0.085, BALL = 0.085, HEEL = 0.055;
export const SH: V3 = [0.17, 1.4, 0.012];
export const UPPER = 0.275, FORE = 0.245;
/** Arms hang this far out while modelling, so sleeves and ribs keep apart. */
const SPLAY = 0.62, CS = Math.cos(SPLAY), SS = Math.sin(SPLAY);
const PELVIS_Y = 0.95, SPINE_Y = 1.05, CHEST_Y = 1.2, NECK_Y = 1.475, HEAD_Y = 1.555;
const HC: V3 = [0, 1.632, -0.006];
const TAIL0: V3 = [-0.168, 1.468, 0.128], TAIL_SEG = 0.105, TAILS = 4;

// ---------------------------------------------------------------------------------------------
// Solids.

const cap = (x: number, y: number, z: number, ax: number, ay: number, az: number, bx: number, by: number, bz: number, ra: number, rb = ra) => {
  const ux = bx - ax, uy = by - ay, uz = bz - az, px = x - ax, py = y - ay, pz = z - az;
  const t = saturate((px * ux + py * uy + pz * uz) / (ux * ux + uy * uy + uz * uz));
  return Math.hypot(px - ux * t, py - uy * t, pz - uz * t) - lerp(ra, rb, t);
};
const egg = (x: number, y: number, z: number, rx: number, ry: number, rz: number) => {
  const a = Math.hypot(x / rx, y / ry, z / rz), b = Math.hypot(x / (rx * rx), y / (ry * ry), z / (rz * rz));
  return b < 1e-9 ? -Math.min(rx, ry, rz) : (a * (a - 1)) / b;
};
const rbox = (x: number, y: number, z: number, hx: number, hy: number, hz: number, r: number) => {
  const qx = Math.abs(x) - hx + r, qy = Math.abs(y) - hy + r, qz = Math.abs(z) - hz + r;
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - r;
};
const rrect = (x: number, y: number, hx: number, hy: number, r: number) => {
  const qx = Math.abs(x) - hx + r, qy = Math.abs(y) - hy + r;
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
};
const smax = (a: number, b: number, k: number) => -smin(-a, -b, k);
/** Rounded puck: `a` runs along its axis, `r` away from it. */
const puck = (a: number, r: number, R: number, h: number, e: number) => {
  const qa = Math.abs(a) - h + e, qr = r - R + e;
  return Math.hypot(Math.max(qa, 0), Math.max(qr, 0)) + Math.min(Math.max(qa, qr), 0) - e;
};
type Row = readonly [y: number, rx: number, rz: number, cz: number];
/** Upright body of changing oval section. */
const column = (rows: readonly Row[], x: number, y: number, z: number, e = 2.4) => {
  let i = 1;
  while (i < rows.length - 1 && y > rows[i]![0]) i++;
  const a = rows[i - 1]!, b = rows[i]!, t = smoothstep(a[0], b[0], y);
  const rx = lerp(a[1], b[1], t), rz = lerp(a[2], b[2], t), qx = Math.abs(x) / rx, qz = Math.abs(z - lerp(a[3], b[3], t)) / rz;
  return (Math.pow(Math.pow(qx, e) + Math.pow(qz, e), 1 / e) - 1) * Math.min(rx, rz) * 0.94;
};

/** What a surface is made of. The fragment shader paints by this number. */
const K = { ceramic: 0, rubber: 1, metal: 2, glass: 3, cloth: 4, strap: 5, scarf: 6, glow: 7 } as const;

interface Part {
  kind: number;
  sdf: Sdf;
  min: V3;
  max: V3;
  cell: number;
  /** One bone, or a function filling up to four [bone, weight] pairs. */
  bone: number | ((x: number, y: number, z: number, out: number[]) => void);
  /** Distance to the nearest panel gap or stitch, metres. */
  seam?: Sdf;
  /** Below zero is painted clay (or the material's second colour). */
  accent?: Sdf;
  /** Also build the left-hand copy. */
  mirror?: boolean;
  /** Modelled hanging straight down from the shoulder, then splayed. */
  arm?: boolean;
}

const CHEST: readonly Row[] = [[1.06, 0.088, 0.068, 0], [1.14, 0.12, 0.088, 0], [1.26, 0.148, 0.105, 0], [1.36, 0.156, 0.102, 0.004], [1.43, 0.112, 0.078, 0.008], [1.48, 0.06, 0.055, 0.01]];
const COAT: readonly Row[] = [[0.84, 0.178, 0.142, 0.004], [0.94, 0.168, 0.132, 0.004], [1.03, 0.147, 0.116, 0.002], [1.14, 0.158, 0.124, 0], [1.26, 0.166, 0.131, 0.002], [1.35, 0.163, 0.125, 0.006], [1.42, 0.14, 0.102, 0.01], [1.465, 0.093, 0.088, 0.008], [1.53, 0.104, 0.1, 0.006]];

function buildParts(): Part[] {
  const wrinkle = new Noise(71), P: Part[] = [];
  const add = (p: Part) => P.push(p);
  // Point in the hanging frame of the right arm.
  const armX = (x: number, y: number) => (x - SH[0]) * CS + (y - SH[1]) * SS;
  const armY = (x: number, y: number) => -(x - SH[0]) * SS + (y - SH[1]) * CS;

  // ---- head
  const skull = (x: number, y: number, z: number) => smin(egg(x, y - 0.012, z - 0.006, 0.083, 0.106, 0.103), egg(x, y + 0.054, z + 0.024, 0.06, 0.062, 0.072), 0.06);
  // The visor wraps round, so it is outlined on the unrolled face.
  const visor = (x: number, y: number, z: number) => rrect(Math.atan2(x, -z) * 0.092, y + 0.004 - x * x * 1.5, 0.083, 0.054, 0.04);
  const H = (f: Sdf): Sdf => (x, y, z) => f(x, y - HC[1], z - HC[2]);
  const headBox = { min: [-0.105, 1.5, -0.13] as V3, max: [0.105, 1.765, 0.125] as V3 };
  add({
    kind: K.ceramic, bone: B.head, cell: 0.0042, ...headBox,
    sdf: H((x, y, z) => {
      let d = skull(x, y, z);
      if (z < 0.03) d = smax(d, -Math.max(visor(x, y, z), -(d + 0.014)), 0.005);
      d = smax(d, -0.093 - y, 0.012);
      // Slot at the nape for the neck, and a pair of cooling gills behind the ears.
      d = smax(d, -cap(x, y, z, 0, -0.12, 0.04, 0, -0.062, 0.095, 0.03, 0.02), 0.008);
      for (let i = 0; i < 3; i++) d = smax(d, -rbox(Math.abs(x) - 0.066, y + 0.018 + i * 0.0145, z - 0.075, 0.03, 0.0032, 0.03, 0.003), 0.003);
      return d;
    }),
    seam: H((_x, y, z) => Math.min(Math.abs(z - 0.034 - y * 0.25) + (y < -0.04 ? 1 : 0), Math.abs(y - 0.044 - z * 0.12) + (z < 0.045 ? 1 : 0))),
    accent: H((x, y, z) => Math.max(Math.abs(x) - 0.0135 - 0.006 * smoothstep(0.02, 0.1, z), 0.066 - y - z * 0.9)),
  });
  add({ kind: K.glass, bone: B.head, cell: 0.0048, min: [-0.1, 1.55, -0.13], max: [0.1, 1.71, 0.03], sdf: H((x, y, z) => smax(smax(skull(x, y, z) + 0.0055, visor(x, y, z) - 0.003, 0.004), z - 0.005, 0.004)) });
  const ear = (_x: number, y: number, z: number) => Math.hypot(y + 0.004, z - 0.012);
  add({ kind: K.ceramic, bone: B.head, cell: 0.004, mirror: true, min: [0.064, 1.585, -0.04], max: [0.106, 1.67, 0.055], sdf: H((x, y, z) => smax(puck(x - 0.082, ear(x, y, z), 0.031, 0.0125, 0.005), -puck(x - 0.098, ear(x, y, z), 0.018, 0.008, 0.003), 0.003)), accent: H((x, y, z) => 0.019 - ear(x, y, z)) });
  add({ kind: K.metal, bone: B.head, cell: 0.004, mirror: true, min: [0.07, 1.6, -0.02], max: [0.105, 1.655, 0.035], sdf: H((x, y, z) => puck(x - 0.083, ear(x, y, z), 0.0135, 0.0095, 0.004)) });
  // One aerial, on the left only.
  add({ kind: K.rubber, bone: B.head, cell: 0.004, min: [-0.115, 1.62, -0.01], max: [-0.07, 1.775, 0.075], sdf: H((x, y, z) => Math.min(cap(x, y, z, -0.09, 0.015, 0.018, -0.097, 0.118, 0.052, 0.0062, 0.0036), Math.hypot(x + 0.097, y - 0.12, z - 0.052) - 0.0062)) });

  // ---- neck: ribbed boot with two lifting rods behind
  add({
    kind: K.rubber, cell: 0.005, min: [-0.06, 1.4, -0.05], max: [0.06, 1.6, 0.075],
    sdf: (x, y, z) => cap(x, y, z, 0, 1.42, 0.012, 0, 1.58, 0.006, 0.05, 0.043) - 0.0022 * Math.sin(y * 480),
    bone: (_x, y, _z, o) => { const t = smoothstep(1.46, 1.57, y); o[0] = B.chest; o[1] = 1 - t; o[2] = B.head; o[3] = t; },
  });
  add({ kind: K.metal, cell: 0.0042, mirror: true, min: [0.015, 1.42, 0.02], max: [0.05, 1.6, 0.08], sdf: (x, y, z) => Math.min(cap(x, y, z, 0.033, 1.44, 0.06, 0.031, 1.58, 0.05, 0.0052), cap(x, y, z, 0.033, 1.44, 0.06, 0.032, 1.505, 0.055, 0.0088)), bone: (_x, y, _z, o) => { const t = smoothstep(1.49, 1.56, y); o[0] = B.chest; o[1] = 1 - t; o[2] = B.head; o[3] = t; } });

  // ---- trunk
  add({
    kind: K.ceramic, bone: B.chest, cell: 0.0065, min: [-0.17, 1.07, -0.12], max: [0.17, 1.49, 0.12],
    sdf: (x, y, z) => {
      let d = column(CHEST, x, y, z, 2.6);
      d = smax(d, 1.115 - y + Math.abs(x) * 0.25, 0.012);
      return smax(d, -puck(z + 0.103, Math.hypot(x, y - 1.315), 0.026, 0.012, 0.004), 0.004);
    },
    seam: (x, y) => Math.min(Math.abs(Math.abs(x) - 0.046 - (y - 1.2) * 0.12), Math.abs(y - 1.225 + Math.abs(x) * 0.3) + (Math.abs(x) < 0.046 ? 1 : 0)),
    accent: (x, y) => Math.max(Math.abs(x) - 0.046 - (y - 1.2) * 0.12, 1.372 - y),
  });
  add({ kind: K.glow, bone: B.chest, cell: 0.005, min: [-0.03, 1.285, -0.11], max: [0.03, 1.345, -0.08], sdf: (x, y, z) => puck(z + 0.095, Math.hypot(x, y - 1.315), 0.021, 0.006, 0.004) });
  add({
    kind: K.rubber, cell: 0.0065, min: [-0.13, 0.92, -0.1], max: [0.13, 1.2, 0.1],
    sdf: (x, y, z) => column([[0.9, 0.108, 0.082, 0], [1.04, 0.092, 0.07, 0], [1.18, 0.112, 0.082, 0]], x, y, z) - 0.003 * Math.sin(y * 260),
    bone: (_x, y, _z, o) => { const a = smoothstep(0.98, 1.06, y), b = smoothstep(1.08, 1.17, y); o[0] = B.pelvis; o[1] = 1 - a; o[2] = B.spine; o[3] = a * (1 - b); o[4] = B.chest; o[5] = a * b; },
  });
  add({
    kind: K.ceramic, bone: B.pelvis, cell: 0.0065, min: [-0.16, 0.85, -0.13], max: [0.16, 1.02, 0.13],
    sdf: (x, y, z) => {
      const d = smin(egg(x, y - 0.95, z, 0.142, 0.062, 0.1), egg(x, y - 0.9, z, 0.045, 0.055, 0.082), 0.05);
      return smax(d, -(Math.hypot(Math.abs(x) - HIP_X - 0.008, y - HIP_Y + 0.02, z) - 0.079), 0.008);
    },
    seam: (x) => Math.abs(Math.abs(x) - 0.03),
  });

  // ---- jacket
  const sleeve = (x: number, y: number, z: number) => {
    const ax = armX(x, y), ay = armY(x, y);
    return cap(ax, ay, z - SH[2], -0.006, -0.012, 0, 0.001, -0.24, 0.0, 0.0535, 0.049);
  };
  const shoulder = (x: number, y: number, z: number) => cap(x, y, z, 0.06, 1.424, 0.012, SH[0] - 0.02, SH[1] - 0.02, SH[2], 0.05, 0.05);
  const coatSkin = (x0: number, y: number, z: number, folds = true) => {
    const x = Math.abs(x0);
    const t = column(COAT, x, y, z), s = sleeve(x, y, z);
    let d = smin(smin(t, shoulder(x, y, z), 0.05), s, 0.024);
    if (Math.abs(d) < 0.05 && folds) {
      const ay = armY(x, y), on = smoothstep(0.03, -0.01, s) * smoothstep(0.02, -0.06, ay);
      // Cloth bunches in rings above the cuff and over the belt, and hangs in long folds elsewhere.
      const ring = wrinkle.get(ay * 42 + z * 9, x0 * 5, z * 7), hang = wrinkle.get(x0 * 15, y * 5.5, z * 15 + 4), pinch = wrinkle.get(x0 * 9 + z * 6, y * 34, z * 8);
      d += 0.0105 * ring * on * smoothstep(0.0, -0.14, ay) + (1 - on) * (0.0105 * hang * smoothstep(1.46, 1.36, y) + 0.011 * pinch * Math.exp(-(((y - 1.07) / 0.055) ** 2)));
      // Rolled cuff, hem and collar edge.
      d -= on * 0.0065 * smoothstep(-0.196, -0.202, ay);
      d -= 0.0035 * smoothstep(0.885, 0.88, y) * (1 - on);
    }
    return d;
  };
  const OPEN: readonly Row[] = [[0.84, 0.07, 0, 0], [0.97, 0.042, 0, 0], [1.1, 0.036, 0, 0], [1.3, 0.05, 0, 0], [1.42, 0.062, 0, 0], [1.54, 0.09, 0, 0]];
  const gape = (y: number) => { let i = 1; while (i < OPEN.length - 1 && y > OPEN[i]![0]) i++; const a = OPEN[i - 1]!, b = OPEN[i]!; return lerp(a[1], b[1], saturate((y - a[0]) / (b[0] - a[0]))); };
  const pockets = (x: number, y: number, z: number) => {
    const ax = Math.abs(x);
    // Below zero inside any pocket outline.
    return z < 0 ? Math.min(rrect(ax - 0.103, y - 1.262, 0.032, 0.036, 0.007), rrect(ax - 0.118, y - 0.935, 0.034, 0.04, 0.007)) : 1;
  };
  const coatW = (x: number, y: number, z: number, o: number[]) => {
    const ax = Math.abs(x), r = x >= 0;
    const a = smoothstep(-0.012, 0.03, Math.min(column(COAT, ax, y, z), shoulder(ax, y, z) + 0.012) - sleeve(ax, y, z)) * smoothstep(1.02, 1.12, y);
    const p = smoothstep(1.06, 0.97, y), c = smoothstep(1.07, 1.2, y);
    const leg = 0.42 * smoothstep(0.94, 0.85, y) * smoothstep(0.0, 0.07, ax);
    o[0] = p > 0 ? B.pelvis : B.chest; o[1] = (1 - a) * (p > 0 ? p - leg : c);
    o[2] = B.spine; o[3] = (1 - a) * (1 - p - (p > 0 ? 0 : c));
    o[4] = r ? B.armR : B.armL; o[5] = a;
    o[6] = r ? B.thighR : B.thighL; o[7] = p > 0 ? leg : 0;
    if (p > 0) o[3] = 1 - p;
  };
  add({
    kind: K.cloth, cell: 0.0075, bone: coatW, min: [-0.41, 0.83, -0.18], max: [0.41, 1.545, 0.18],
    sdf: (x, y, z) => {
      let d = coatSkin(x, y, z);
      if (d > 0.05) return d;
      if (z < 0) d -= 0.006 * smoothstep(0.004, -0.003, pockets(x, y, z));
      d = Math.abs(d + 0.0115) - 0.0115;
      const ax = Math.abs(x);
      d = smax(d, 0.862 - y, 0.005);
      d = smax(d, y - 1.522 - 0.02 * smoothstep(0, 0.1, z), 0.006);
      d = smax(d, -0.226 - armY(ax, y) - (ax < 0.25 ? 1 : 0), 0.005);
      if (z < 0) d = smax(d, gape(y) - ax, 0.006);
      return d;
    },
    seam: (x, y, z) => {
      const ax = Math.abs(x), ay = armY(ax, y), arm = sleeve(ax, y, z) < 0.012 && ay < 0.03;
      if (arm) return Math.min(Math.abs(ay + 0.196), Math.abs(ay - 0.028) + 0.0005);
      const q = pockets(x, y, z);
      let s = Math.min(Math.abs(q), z < 0 ? Math.abs(q + 0.004) : 1, Math.abs(y - 0.884));
      if (q < 0) s = Math.min(s, Math.abs(y - 1.279) + (ax > 0.14 ? 1 : 0), Math.abs(y - 0.955));
      else {
        s = Math.min(s, Math.abs(y - (z > 0 ? 1.372 : 1.355) + ax * 0.12), Math.abs(z - 0.006));
        if (z > 0) s = Math.min(s, Math.abs(ax - 0.088 - (1.3 - y) * 0.04) + (y > 1.36 ? 1 : 0));
        else s = Math.min(s, Math.abs(ax - gape(y) - 0.014));
      }
      return s;
    },
  });
  // Lining turned out at the cuff.
  add({ kind: K.scarf, mirror: true, arm: true, cell: 0.006, bone: B.armR, min: [-0.075, -0.24, -0.075], max: [0.075, -0.2, 0.075], sdf: (x, y, z) => { const r = Math.hypot(x, z); return Math.max(Math.hypot(Math.max(Math.abs(y + 0.2245) - 0.0065, 0), r - 0.0505) - 0.0055, -1); } });

  // ---- webbing: shoulder straps, belt, pouch
  const over = (x: number, y: number, z: number) => coatSkin(x, y, z, false);
  add({
    kind: K.strap, cell: 0.0062, mirror: true, min: [0.05, 1.1, -0.17], max: [0.17, 1.5, 0.15],
    sdf: (x, y, z) => {
      const d = over(x, y, z) - 0.0085;
      const lane = z < 0 ? 0.093 + (1.42 - y) * 0.1 : 0.088;
      return smax(smax(Math.abs(d + 0.002) - 0.0078, Math.abs(x - lane) - 0.0185, 0.004), 1.13 - y, 0.004);
    },
    seam: (x, y, z) => Math.abs(Math.abs(x - (z < 0 ? 0.093 + (1.42 - y) * 0.1 : 0.088)) - 0.0135),
    bone: (_x, _y, _z, o) => { o[0] = B.chest; o[1] = 1; },
  });
  add({ kind: K.metal, bone: B.chest, cell: 0.004, mirror: true, min: [0.08, 1.16, -0.18], max: [0.15, 1.22, -0.1], sdf: (x, y, z) => { const d = over(x, y, z) - 0.0155, q = rrect(x - 0.1165, y - 1.19, 0.024, 0.017, 0.005); return smax(smax(Math.abs(d) - 0.004, q, 0.003), -rrect(x - 0.1165, y - 1.19, 0.016, 0.0075, 0.003), 0.003); } });
  add({
    kind: K.strap, cell: 0.0062, min: [-0.185, 0.985, -0.155], max: [0.185, 1.055, 0.155],
    sdf: (x, y, z) => smax(Math.abs(column(COAT, x, y, z) - 0.006) - 0.0065, Math.abs(y - 1.02 + z * 0.06) - 0.021, 0.005),
    seam: (_x, y, z) => Math.abs(Math.abs(y - 1.02 + z * 0.06) - 0.015),
    bone: (_x, _y, _z, o) => { o[0] = B.pelvis; o[1] = 0.45; o[2] = B.spine; o[3] = 0.55; },
  });
  add({ kind: K.metal, cell: 0.004, min: [-0.035, 0.99, -0.15], max: [0.035, 1.055, -0.11], sdf: (x, y, z) => { const d = column(COAT, x, y, z) - 0.013; return smax(smax(Math.abs(d) - 0.0045, rrect(x, y - 1.028, 0.027, 0.024, 0.006), 0.003), -rrect(x, y - 1.028, 0.0135, 0.0135, 0.003), 0.003); }, bone: (_x, _y, _z, o) => { o[0] = B.pelvis; o[1] = 0.45; o[2] = B.spine; o[3] = 0.55; } });
  // Satchel on the right hip, a roll on the left.
  add({
    kind: K.strap, bone: B.pelvis, cell: 0.006, min: [0.14, 0.84, -0.075], max: [0.25, 1.03, 0.115],
    sdf: (x, y, z) => smin(rbox(x - 0.194, y - 0.93, z - 0.02, 0.031, 0.068, 0.074, 0.016), Math.max(rbox(x - 0.199, y - 0.962, z - 0.02, 0.034, 0.042, 0.0775, 0.014), 0.932 - y), 0.004),
    seam: (_x, y, z) => Math.min(Math.abs(y - 0.94), Math.abs(rrect(y - 0.93, z - 0.02, 0.062, 0.068, 0.012)) + (y > 0.93 ? 1 : 0)),
    accent: (_x, y, z) => Math.max(Math.abs(z - 0.02) - 0.011, 0.918 - y),
  });
  add({ kind: K.metal, bone: B.pelvis, cell: 0.004, min: [0.21, 0.9, -0.01], max: [0.25, 0.95, 0.05], sdf: (x, y, z) => rbox(x - 0.231, y - 0.926, z - 0.02, 0.005, 0.0105, 0.015, 0.003) });

  // ---- scarf: two loose turns, and a tail down the left shoulder blade
  const neckLoop = (x: number, y: number, z: number, y0: number, R: number, r: number, tilt: number, ph: number) => {
    const a = Math.atan2(x, -z), rr = Math.hypot(x, z - 0.008);
    const fat = r * (1 + 0.16 * Math.sin(a * 3 + ph) + 0.1 * Math.sin(a * 7 + ph * 2));
    const yy = y - y0 - tilt * Math.cos(a) - 0.006 * Math.sin(a * 2 + ph), q = rr - R;
    return (Math.hypot(q, yy * 0.82) - fat - 0.0022 * Math.sin((Math.atan2(yy, q) * 3 + a * 2.2) * 2)) * 0.85;
  };
  const loops = (x: number, y: number, z: number) => smin(neckLoop(x, y, z, 1.502, 0.077, 0.0285, -0.014, 0.6), neckLoop(x, y, z, 1.538, 0.065, 0.022, -0.012, 2.4), 0.008);
  const knot = (x: number, y: number, z: number) => egg(x + 0.088, y - 1.49, z - 0.068, 0.03, 0.026, 0.026);
  add({
    kind: K.scarf, cell: 0.0056, min: [-0.2, 1.43, -0.13], max: [0.13, 1.585, 0.15],
    sdf: (x, y, z) => smin(smin(loops(x, y, z), knot(x, y, z), 0.014), cap(x, y, z, -0.09, 1.492, 0.075, -0.165, 1.468, 0.128, 0.02, 0.014), 0.02),
    bone: (_x, y, _z, o) => { const t = 0.4 * smoothstep(1.51, 1.57, y); o[0] = B.chest; o[1] = 1 - t; o[2] = B.neck; o[3] = t; },
  });
  const tailBone = (y: number, o: number[]) => {
    const t = clamp((TAIL0[1] - y) / TAIL_SEG - 0.5, -0.5, TAILS - 1), i = Math.max(0, Math.floor(t)), f = smoothstep(0, 1, clamp(t - i, 0, 1));
    o[0] = B.tail + i; o[1] = 1 - f; o[2] = B.tail + Math.min(TAILS - 1, i + 1); o[3] = f;
  };
  add({
    kind: K.scarf, cell: 0.0056, min: [-0.225, 0.98, 0.1], max: [-0.125, 1.5, 0.156], bone: (_x, y, _z, o) => tailBone(y, o),
    sdf: (x, y, z) => {
      const s = saturate((1.49 - y) / 0.44), w = lerp(0.021, 0.038, smoothstep(0, 0.6, s)), u = (x - TAIL0[0]) / w;
      const zz = z - TAIL0[2] - 0.0075 * Math.sin(u * 3.1 + s * 5) * smoothstep(0, 0.3, s) - 0.004 * Math.sin(u * 7 + s * 9);
      return smax(smax(Math.abs(zz) - 0.0078, Math.abs(x - TAIL0[0]) - w, 0.005), Math.abs(y - 1.243) - 0.235, 0.005) * 0.8;
    },
    seam: (_x, y) => Math.abs(y - 1.024),
    accent: (_x, y) => Math.min(Math.abs(y - 1.056) - 0.007, Math.abs(y - 1.083) - 0.0035),
  });

  // ---- jet pack
  const ray = (x: number, y: number) => {
    const px = x, py = y - 1.3, r = Math.hypot(px, py), n = 11, a = Math.atan2(px, py), s = (TAU / n), i = Math.round(a / s), da = a - i * s;
    const len = 0.03 + 0.005 * Math.sin(i * 4.3);
    // Hand-cut spark: tapering strokes of slightly different length.
    return Math.max(Math.abs(Math.sin(da) * r) - lerp(0.0052, 0.0028, saturate(r / 0.03)), r - len);
  };
  add({
    kind: K.ceramic, bone: B.chest, cell: 0.0056, min: [-0.095, 1.12, 0.115], max: [0.095, 1.44, 0.255],
    sdf: (x, y, z) => {
      let d = rbox(x, y - 1.285, z - 0.184, 0.076 - 0.05 * (1.42 - y) * (1.42 - y), 0.142, 0.052 - 0.028 * Math.max(0, y - 1.3), 0.03);
      d = smax(d, -rbox(Math.abs(x) - 0.052, y - 1.285, z - 0.238, 0.0045, 0.075, 0.008, 0.003), 0.003);
      for (let i = 0; i < 3; i++) d = smax(d, -rbox(x, y - 1.19 + i * 0.013, z - 0.238, 0.028, 0.0032, 0.012, 0.003), 0.003);
      return smax(d, -rbox(x, y - 1.418, z - 0.17, 0.034, 0.02, 0.013, 0.01), 0.006);
    },
    seam: (_x, y, z) => Math.min(Math.abs(y - 1.375), Math.abs(y - 1.212), Math.abs(z - 0.176)),
    accent: (x, y, z) => (z > 0.18 ? Math.min(ray(x, y), y < 1.375 ? 1 : 1.383 - y) : 1),
  });
  add({ kind: K.glow, bone: B.chest, cell: 0.0045, mirror: true, min: [0.044, 1.2, 0.215], max: [0.06, 1.37, 0.24], sdf: (x, y, z) => rbox(x - 0.052, y - 1.285, z - 0.229, 0.0045, 0.073, 0.0045, 0.003) });
  const JX = 0.108, JZ = 0.187;
  const jr = (x: number, z: number) => Math.hypot(x - JX, z - JZ);
  add({
    kind: K.ceramic, bone: B.chest, cell: 0.0056, mirror: true, min: [0.06, 1.13, 0.135], max: [0.155, 1.44, 0.24],
    sdf: (x, y, z) => { const r = jr(x, z); let d = Math.min(cap(x, y, z, JX, 1.385, JZ, JX, 1.18, JZ, 0.034, 0.0375), 1); d = smax(d, 1.152 - y, 0.006); return smax(d, -puck(y - 1.425, r, 0.02, 0.022, 0.004), 0.004); },
    seam: (_x, y) => Math.min(Math.abs(y - 1.34), Math.abs(y - 1.2)),
    accent: (_x, y) => Math.max(y - 1.34, 1.314 - y),
  });
  add({
    kind: K.metal, bone: B.chest, cell: 0.0046, mirror: true, min: [0.064, 1.07, 0.143], max: [0.152, 1.165, 0.231],
    sdf: (x, y, z) => { const r = jr(x, z), R = lerp(0.0345, 0.026, smoothstep(1.075, 1.135, y)) + (y > 1.137 ? 0.006 : 0); return smax(smax(Math.abs(r - R + 0.0035) - 0.0045, Math.abs(y - 1.118) - 0.038, 0.003), -1, 0.001); },
  });
  add({ kind: K.glow, bone: B.chest, cell: 0.005, mirror: true, min: [0.075, 1.11, 0.155], max: [0.141, 1.145, 0.22], sdf: (x, y, z) => puck(y - 1.128, jr(x, z), 0.0235, 0.007, 0.003), accent: () => -1 });
  // Hoses from pack to ribs.
  add({ kind: K.rubber, bone: B.chest, cell: 0.005, mirror: true, min: [0.05, 1.12, 0.06], max: [0.19, 1.24, 0.2], sdf: (x, y, z) => smin(cap(x, y, z, 0.09, 1.185, 0.165, 0.155, 1.15, 0.12, 0.0095), cap(x, y, z, 0.155, 1.15, 0.12, 0.17, 1.17, 0.07, 0.0095), 0.012) - 0.001 * Math.sin((x + z) * 900) });

  // ---- arms, hanging from the shoulder
  add({ kind: K.rubber, arm: true, mirror: true, cell: 0.0062, min: [-0.05, -0.27, -0.05], max: [0.05, -0.05, 0.05], bone: B.armR, sdf: (x, y, z) => cap(x, y, z, 0, -0.06, 0, 0, -0.27, 0, 0.037, 0.034) });
  add({
    kind: K.metal, arm: true, mirror: true, cell: 0.0045, bone: (_x, _y, _z, o) => { o[0] = B.armR; o[1] = 0.5; o[2] = B.foreR; o[3] = 0.5; }, min: [-0.05, -0.325, -0.05], max: [0.05, -0.225, 0.05],
    sdf: (x, y, z) => { const r = Math.hypot(y + UPPER, z); return smax(puck(x, r, 0.0335, 0.039, 0.005), -puck(Math.abs(x) - 0.026, r, 0.05, 0.0035, 0.001) - (r < 0.027 ? 1 : 0), 0.002); },
  });
  add({ kind: K.ceramic, arm: true, mirror: true, cell: 0.0045, bone: B.foreR, min: [-0.06, -0.31, -0.04], max: [0.06, -0.24, 0.04], sdf: (x, y, z) => puck(Math.abs(x) - 0.042, Math.hypot(y + UPPER, z), 0.0255, 0.006, 0.004), accent: (_x, y, z) => 0.0085 - Math.hypot(y + UPPER, z) });
  add({
    kind: K.ceramic, arm: true, mirror: true, cell: 0.0052, bone: B.foreR, min: [-0.055, -0.52, -0.055], max: [0.055, -0.27, 0.055],
    sdf: (x, y, z) => {
      let d = cap(x, y, z, 0, -0.33, -0.002, 0, -0.53, 0, 0.0465, 0.0315);
      // Open at the crook of the elbow, and down the inside where the rods run.
      d = smax(d, y + 0.312 - z * 0.42, 0.006);
      d = smax(d, -0.497 - y, 0.005);
      return smax(d, -rbox(x + 0.045, y + 0.41, z, 0.016, 0.062, 0.0115, 0.009), 0.005);
    },
    seam: (_x, y, z) => Math.min(Math.abs(y + 0.458), Math.abs(z - 0.004) + (y < -0.458 ? 1 : 0)),
    accent: (_x, y) => Math.max(y + 0.463, -0.482 - y),
  });
  add({ kind: K.rubber, arm: true, mirror: true, cell: 0.005, min: [-0.045, -0.545, -0.045], max: [0.045, -0.27, 0.045], bone: (_x, y, _z, o) => { const t = smoothstep(-0.505, -0.53, y); o[0] = B.foreR; o[1] = 1 - t; o[2] = B.handR; o[3] = t; }, sdf: (x, y, z) => cap(x, y, z, 0, -0.3, 0, 0, -0.53, 0, 0.033, 0.0215) - 0.0016 * Math.sin(y * 520) });
  const FZ = [-0.0305, -0.0105, 0.0105, 0.03], FL = [0.92, 1.04, 1, 0.82];
  add({
    kind: K.rubber, arm: true, mirror: true, cell: 0.0044, min: [-0.045, -0.72, -0.09], max: [0.035, -0.51, 0.05],
    sdf: (x, y, z) => {
      let d = smin(rbox(x, y + 0.567, z, 0.0135, 0.041, 0.0385, 0.0125), cap(x, y, z, 0, -0.525, 0, 0, -0.55, 0, 0.0205), 0.015);
      for (let i = 0; i < 4; i++) {
        const l = FL[i]!, zz = z - FZ[i]! * (1 + (-y - 0.6) * 0.6);
        d = smin(d, cap(x, y, zz, 0, -0.6, 0, -0.005, -0.6 - 0.042 * l, 0, 0.0098, 0.0092), 0.005);
        d = smin(d, cap(x, y, zz, -0.005, -0.6 - 0.042 * l, 0, -0.018, -0.6 - 0.08 * l, 0, 0.0092, 0.0078), 0.003);
      }
      d = smin(d, cap(x, y, z, -0.004, -0.545, -0.03, -0.012, -0.582, -0.058, 0.0125, 0.0105), 0.012);
      return smin(d, cap(x, y, z, -0.012, -0.582, -0.058, -0.017, -0.618, -0.064, 0.0105, 0.0085), 0.004);
    },
    bone: (_x, y, z, o) => {
      const thumb = z < -0.043 ? 1 : 0, a = (1 - thumb) * smoothstep(-0.594, -0.61, y), b = (1 - thumb) * smoothstep(-0.634, -0.65, y);
      o[0] = B.handR; o[1] = 1 - a; o[2] = B.fingR; o[3] = a - b; o[4] = B.tipR; o[5] = b;
    },
  });
  add({ kind: K.ceramic, arm: true, mirror: true, cell: 0.0044, bone: B.handR, min: [0.0, -0.615, -0.045], max: [0.03, -0.53, 0.045], sdf: (x, y, z) => smax(rbox(x - 0.011, y + 0.572, z, 0.0095, 0.034, 0.0365, 0.008), y + 0.545 - Math.abs(z) * 0.3, 0.004), seam: (_x, y) => Math.abs(y + 0.59) });
  for (let i = 0; i < 4; i++) add({ kind: K.ceramic, arm: true, mirror: true, cell: 0.0042, bone: B.fingR, min: [-0.005, -0.65, FZ[i]! - 0.016], max: [0.018, -0.605, FZ[i]! + 0.016], sdf: (x, y, z) => rbox(x - 0.0055, y + 0.626, z - FZ[i]! * 1.02, 0.0062, 0.0135, 0.0085, 0.005) });

  // ---- legs
  const lx = (f: Sdf): Sdf => (x, y, z) => f(x - HIP_X, y, z);
  add({ kind: K.rubber, mirror: true, cell: 0.007, bone: B.thighR, min: [0.02, 0.5, -0.08], max: [0.17, 0.99, 0.08], sdf: lx((x, y, z) => Math.min(Math.hypot(x, y - HIP_Y, z) - 0.062, cap(x, y, z, 0, 0.88, 0, 0, 0.52, 0, 0.055, 0.036)) - 0.0012 * Math.sin(y * 420)) });
  add({
    kind: K.ceramic, mirror: true, cell: 0.0062, bone: B.thighR, min: [0.0, 0.53, -0.095], max: [0.185, 0.93, 0.095],
    sdf: lx((x, y, z) => {
      let d = smin(cap(x, y, z, 0.002, 0.83, -0.002, 0, 0.58, -0.004, 0.0755, 0.051), egg(x - 0.004, y - 0.76, z + 0.012, 0.076, 0.13, 0.077), 0.03);
      // High over the hip, low inside, open behind along the hamstring.
      d = smax(d, y - 0.868 - x * 0.55 + z * 0.12, 0.009);
      d = smax(d, 0.556 - y - z * 0.25, 0.006);
      d = smax(d, -cap(x, y, z, 0.004, 0.86, 0.086, 0, 0.55, 0.062, 0.0215, 0.017), 0.007);
      return smax(d, -rbox(x - 0.078, y - 0.72, z, 0.009, 0.05, 0.0165, 0.008), 0.005);
    }),
    seam: lx((x, y, z) => Math.min(Math.abs(y - 0.635 + z * 0.3), Math.abs(z + 0.03 + x * 0.35) + (x < 0 || y < 0.64 ? 1 : 0))),
    accent: lx((_x, y, z) => Math.max(y - 0.635 + z * 0.3, 0.612 - y - z * 0.3)),
  });
  add({ kind: K.metal, mirror: true, cell: 0.005, bone: B.thighR, min: [0.07, 0.56, 0.035], max: [0.12, 0.83, 0.095], sdf: lx((x, y, z) => Math.min(cap(x, y, z, 0.004, 0.8, 0.066, 0, 0.58, 0.05, 0.0065), cap(x, y, z, 0.004, 0.8, 0.066, 0.002, 0.7, 0.058, 0.0105))) });
  add({ kind: K.metal, mirror: true, cell: 0.005, min: [0.035, 0.45, -0.05], max: [0.15, 0.55, 0.05], bone: (_x, _y, _z, o) => { o[0] = B.thighR; o[1] = 0.5; o[2] = B.shinR; o[3] = 0.5; }, sdf: lx((x, y, z) => { const r = Math.hypot(y - 0.5, z); return smax(puck(x, r, 0.0405, 0.047, 0.006), -puck(Math.abs(x) - 0.031, r, 0.06, 0.004, 0.001) - (r < 0.034 ? 1 : 0), 0.002); }) });
  add({ kind: K.ceramic, mirror: true, cell: 0.0046, bone: B.shinR, min: [0.03, 0.455, -0.045], max: [0.155, 0.545, 0.045], sdf: lx((x, y, z) => puck(Math.abs(x) - 0.05, Math.hypot(y - 0.5, z), 0.031, 0.007, 0.005)), accent: lx((_x, y, z) => { const r = Math.hypot(y - 0.5, z); return Math.max(r - 0.024, 0.0105 - r); }) });
  add({ kind: K.ceramic, mirror: true, cell: 0.005, min: [0.04, 0.44, -0.08], max: [0.145, 0.57, -0.01], bone: (_x, _y, _z, o) => { o[0] = B.thighR; o[1] = 0.45; o[2] = B.shinR; o[3] = 0.55; }, sdf: lx((x, y, z) => smax(egg(x, y - 0.502, z + 0.026, 0.041, 0.052, 0.036), z + 0.035 - Math.abs(y - 0.5) * 0.2, 0.006)), seam: lx((x) => Math.abs(Math.abs(x) - 0.02)) });
  add({
    kind: K.ceramic, mirror: true, cell: 0.0058, bone: B.shinR, min: [0.03, 0.1, -0.075], max: [0.155, 0.47, 0.085],
    sdf: lx((x, y, z) => {
      let d = smin(cap(x, y, z, 0, 0.42, -0.004, 0, 0.14, 0.002, 0.0535, 0.0385), egg(x, y - 0.335, z - 0.02, 0.05, 0.1, 0.053), 0.03);
      d = smax(d, y - 0.448 + z * 0.55, 0.007);
      d = smax(d, 0.132 - y, 0.005);
      return smax(d, -cap(x, y, z, 0, 0.45, 0.075, 0, 0.12, 0.05, 0.017, 0.0155), 0.006);
    }),
    seam: lx((x, y, z) => Math.min(Math.abs(y - 0.19), Math.abs(Math.abs(x) - 0.024) + (z > 0 || y < 0.19 ? 1 : 0))),
    accent: lx((x, y, z) => Math.max(Math.abs(x) - 0.024, z, 0.37 - y)),
  });
  add({ kind: K.metal, mirror: true, cell: 0.005, bone: B.shinR, min: [0.07, 0.13, 0.03], max: [0.115, 0.44, 0.085], sdf: lx((x, y, z) => Math.min(cap(x, y, z, 0, 0.42, 0.06, 0, 0.15, 0.04, 0.0065), cap(x, y, z, 0, 0.36, 0.056, 0, 0.24, 0.0475, 0.0105))) });
  add({ kind: K.rubber, mirror: true, cell: 0.006, min: [0.045, 0.06, -0.05], max: [0.14, 0.47, 0.055], bone: (_x, y, _z, o) => { const t = smoothstep(0.125, 0.08, y); o[0] = B.shinR; o[1] = 1 - t; o[2] = B.footR; o[3] = t; }, sdf: lx((x, y, z) => cap(x, y, z, 0, 0.45, 0.004, 0, 0.08, 0.004, 0.036, 0.031) - 0.0022 * Math.sin(y * 330) * smoothstep(0.2, 0.15, y)) });
  const last = (x: number, z: number) => smin(Math.hypot(x, (z - 0.02) * 0.82) - 0.041, Math.hypot(x + 0.002, (z + 0.105) * 0.72) - 0.0465, 0.05);
  const footW = (_x: number, _y: number, z: number, o: number[]) => { const t = smoothstep(-0.075, -0.1, z); o[0] = B.footR; o[1] = 1 - t; o[2] = B.toeR; o[3] = t; };
  add({
    kind: K.ceramic, mirror: true, cell: 0.0052, bone: footW, min: [0.03, 0.01, -0.19], max: [0.155, 0.13, 0.09],
    sdf: lx((x, y, z) => {
      const top = 0.062 + 0.048 * smoothstep(-0.075, 0.0, z) - 0.013 * smoothstep(-0.1, -0.17, z);
      let d = smax(last(x, z) - 0.001, y - top, 0.034);
      d = smax(d, 0.0255 - y, 0.004);
      d = smax(d, -(Math.hypot(x, z - 0.004) - 0.0385 - (y - 0.1) * 0.2), 0.006);
      return smax(d, -Math.max(Math.abs(z + 0.087) - 0.0032, 0.03 - y), 0.003);
    }),
    seam: lx((_x, y, z) => Math.abs(y - 0.052 + z * 0.12)),
    accent: lx((_x, y, z) => Math.max(z + 0.128, y - 0.2)),
  });
  add({ kind: K.rubber, mirror: true, cell: 0.0056, bone: footW, min: [0.03, -0.006, -0.19], max: [0.155, 0.045, 0.09], sdf: lx((x, y, z) => { let d = smax(last(x, z) - 0.0045, Math.abs(y - 0.0135) - 0.0135, 0.005); d = smax(d, -Math.max(Math.abs(((z + 0.4) % 0.026) - 0.013) - 0.0035, y - 0.0065), 0.002); return d; }) });
  return P;
}

/** Meshes every part, bakes creases and worn edges into the vertices, and joins the lot into one skin. */
/** The whole android, or only its arms from the elbow down, cut finer for looking at from inside. */
export function* buildBody(arms = false): Generator<void, THREE.BufferGeometry> {
  const parts = arms ? buildParts().filter((p) => p.arm && p.kind !== K.scarf) : buildParts();
  const toArm = (x: number, y: number): [number, number] => [(x - SH[0]) * CS + (y - SH[1]) * SS, -(x - SH[0]) * SS + (y - SH[1]) * CS];
  const boxes = parts.map((p) => {
    if (!p.arm) return [...p.min, ...p.max];
    const cs = [[p.min[0], p.min[1]], [p.max[0], p.min[1]], [p.min[0], p.max[1]], [p.max[0], p.max[1]]].map(([a, b]) => [SH[0] + a! * CS - b! * SS, SH[1] + a! * SS + b! * CS]);
    return [Math.min(...cs.map((c) => c[0]!)), Math.min(...cs.map((c) => c[1]!)), p.min[2] + SH[2], Math.max(...cs.map((c) => c[0]!)), Math.max(...cs.map((c) => c[1]!)), p.max[2] + SH[2]];
  });
  const solid = (x0: number, y: number, z: number, reach: number) => {
    let d = reach;
    for (let i = 0; i < parts.length; i++) {
      const p = parts[i]!, b = boxes[i]!, x = p.mirror ? Math.abs(x0) : x0;
      const g = Math.max(b[0]! - x, x - b[3]!, b[1]! - y, y - b[4]!, b[2]! - z, z - b[5]!);
      if (g > d) continue;
      if (p.arm) { const [ax, ay] = toArm(x, y); d = Math.min(d, p.sdf(ax, ay, z - SH[2])); }
      else d = Math.min(d, p.sdf(x, y, z));
      if (d < 0) return 0;
    }
    return d;
  };
  const pos: number[] = [], nrm: number[] = [], mat: number[] = [], edge: number[] = [], si: number[] = [], sw: number[] = [], idx: number[] = [];
  const w: number[] = [];
  for (const p of parts) {
    const c = p.cell * (p.kind === K.rubber ? 1.75 : p.kind === K.cloth ? 1.25 : p.kind === K.scarf || p.kind === K.strap ? 1.15 : 1.4) * (arms ? 0.8 : 1);
    const g = yield* sdfMesh({ sdf: p.sdf, min: p.min, max: p.max, cell: [c, c, c] }), gp = g.attributes.position!.array, gn = g.attributes.normal!.array, gi = g.index!.array, n = gp.length / 3;
    const base = pos.length / 3, buried: boolean[] = [];
    for (let i = 0; i < n; i++) {
      if (i % 256 === 255) yield;
      let x = gp[i * 3]!, y = gp[i * 3 + 1]!, z = gp[i * 3 + 2]!, nx = gn[i * 3]!, ny = gn[i * 3 + 1]!;
      const nz = gn[i * 3 + 2]!;
      const seam = p.seam ? Math.min(p.seam(x, y, z), 0.05) : 0.05, acc = p.accent ? clamp(p.accent(x, y, z), -0.05, 0.05) : 0.05;
      const e = 0.007, curve = saturate(1 + p.sdf(x - nx * e, y - ny * e, z - nz * e) / e);
      w.length = 8;
      w.fill(0);
      if (typeof p.bone === 'number') { w[0] = p.bone; w[1] = 1; } else p.bone(x, y, z, w);
      if (p.arm) {
        [x, y] = [SH[0] + x * CS - y * SS, SH[1] + x * SS + y * CS];
        z += SH[2];
        [nx, ny] = [nx * CS - ny * SS, nx * SS + ny * CS];
      }
      let occ = 0, open = 0;
      for (const [h, k] of [[0.014, 0.4], [0.04, 0.38], [0.09, 0.3]] as const) {
        const d = solid(x + nx * h, y + ny * h, z + nz * h, h);
        occ += k * (1 - d / h);
        open += d;
      }
      buried.push(open === 0);
      pos.push(x, y, z);
      nrm.push(nx, ny, nz);
      mat.push(p.kind, seam, acc, 1 - occ * 0.92);
      edge.push(curve);
      si.push(w[0]!, w[2]!, w[4]!, w[6]!);
      sw.push(w[1]!, w[3]!, w[5]!, w[7]!);
    }
    // Whatever lies inside other parts is never seen, so its triangles go.
    const keep: number[] = [];
    for (let i = 0; i < gi.length; i += 3) if (!(buried[gi[i]!] && buried[gi[i + 1]!] && buried[gi[i + 2]!])) keep.push(gi[i]!, gi[i + 1]!, gi[i + 2]!);
    for (const i of keep) idx.push(base + i);
    if (p.mirror) {
      const b2 = pos.length / 3, L = (b: number) => (b >= B.armR && b < B.armL ? b + 5 : b >= B.thighR && b < B.thighL ? b + 4 : b);
      for (let i = base; i < b2; i++) {
        pos.push(-pos[i * 3]!, pos[i * 3 + 1]!, pos[i * 3 + 2]!);
        nrm.push(-nrm[i * 3]!, nrm[i * 3 + 1]!, nrm[i * 3 + 2]!);
        for (let k = 0; k < 4; k++) { mat.push(mat[i * 4 + k]!); si.push(L(si[i * 4 + k]!)); sw.push(sw[i * 4 + k]!); }
        edge.push(edge[i]!);
      }
      for (let i = 0; i < keep.length; i += 3) idx.push(b2 + keep[i]!, b2 + keep[i + 2]!, b2 + keep[i + 1]!);
    }
    g.dispose();
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute('aMat', new THREE.Float32BufferAttribute(mat, 4));
  g.setAttribute('aEdge', new THREE.Float32BufferAttribute(edge, 1));
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
  g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
  g.setIndex(idx);
  return g;
}

export function buildSkeleton(): THREE.Bone[] {
  const b: THREE.Bone[] = [];
  const make = (i: number, parent: number, x: number, y: number, z: number) => {
    const o = new THREE.Bone();
    o.position.set(x, y, z);
    b[i] = o;
    if (parent >= 0) b[parent]!.add(o);
  };
  make(B.pelvis, -1, 0, PELVIS_Y, 0);
  make(B.spine, B.pelvis, 0, SPINE_Y - PELVIS_Y, 0);
  make(B.chest, B.spine, 0, CHEST_Y - SPINE_Y, 0);
  make(B.neck, B.chest, 0, NECK_Y - CHEST_Y, 0.012);
  make(B.head, B.neck, 0, HEAD_Y - NECK_Y, -0.006);
  for (const s of [1, -1]) {
    const a = s > 0 ? B.armR : B.armL, l = s > 0 ? B.thighR : B.thighL;
    make(a, B.chest, s * SH[0], SH[1] - CHEST_Y, SH[2]);
    b[a]!.rotation.z = s * SPLAY;
    make(a + 1, a, 0, -UPPER, 0);
    make(a + 2, a + 1, 0, -FORE, 0);
    make(a + 3, a + 2, 0, -0.082, 0);
    make(a + 4, a + 3, s * -0.005, -0.04, 0);
    make(l, B.pelvis, s * HIP_X, HIP_Y - PELVIS_Y, 0);
    make(l + 1, l, 0, -THIGH, 0);
    make(l + 2, l + 1, 0, -SHIN, 0);
    make(l + 3, l + 2, 0, 0.012 - ANKLE, -BALL);
  }
  for (let i = 0; i < TAILS; i++) make(B.tail + i, i ? B.tail + i - 1 : B.chest, i ? 0 : TAIL0[0], i ? -TAIL_SEG : TAIL0[1] - CHEST_Y, i ? 0 : TAIL0[2]);
  extraBones(b, b[B.head]!, new THREE.Vector3(0, HEAD_Y, 0.006), [b[B.handR]!, b[B.handL]!]);
  return b;
}

// ---------------------------------------------------------------------------------------------
// Surface.

const FRAG_PARS = /* glsl */ `
  varying vec3 vBP; varying vec3 vBN; varying vec4 vM; varying float vEd;
  uniform sampler2D uDetail; uniform float uFill, uGain, uJet, uDusty; uniform vec3 uDust; uniform vec4 uEye; uniform vec2 uLids; uniform vec3 uBounce; uniform vec4 uCoat, uScarf;
  vec4 tri(vec3 p, vec3 w) { return texture2D(uDetail, p.yz) * w.x + texture2D(uDetail, p.xz) * w.y + texture2D(uDetail, p.xy) * w.z; }
  int gK; vec4 gA, gB; float gRough, gMetal, gH, gEye, gGroove; vec3 gLight;
  // Height in metres turned into a tilt of the normal, whatever the surface is doing.
  vec3 tilt(vec3 n, float h) {
    vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition), a = cross(py, n), b = cross(n, px);
    float d = dot(px, a);
    vec3 g = sign(d) * (dFdx(h) * a + dFdy(h) * b);
    // Edge-on pixels have no usable slope; never lean further than this.
    float l = length(g);
    return normalize(n - g / max(max(l / 0.8, abs(d)), 1e-20));
  }
  float eyeShape(vec2 p) {
    p -= uEye.xy;
    // A lid from above, a cheek from below, and a smile that bends both.
    float hy = max(0.0172 * uLids.x, 0.0014), bx = min(abs(p.x), 0.016);
    p.y -= uLids.y * (0.0045 - bx * bx * 62.0);
    vec2 h = vec2(0.0108 + 0.0035 * uLids.y, hy); float r = min(0.0104, hy);
    vec2 q = abs(p) - h + r;
    return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
  }`;

const FRAG_COLOR = /* glsl */ `
  {
    gK = int(vM.x + 0.5);
    vec3 w = pow(abs(normalize(vBN)), vec3(4.0)); w /= w.x + w.y + w.z;
    gA = tri(vBP * 2.3, w); gB = tri(vBP * 9.0 + 0.37, w);
    float px = length(fwidth(vBP)) + 1e-5;
    float clay = 1.0 - smoothstep(-0.5, 0.5, vM.z / max(px, 0.0004));
    gGroove = 1.0 - smoothstep(0.0009, 0.0021 + px * 0.6, vM.y); gGroove *= min(1.0, 0.0035 / px);
    float edge = smoothstep(0.42, 0.95, vEd);
    vec3 c; gRough = 0.5; gMetal = 0.0; gH = 0.0; gEye = 0.0; gLight = vec3(0.0);
    vec3 CLAY = vec3(0.5, 0.168, 0.075);
    if (gK == 0) {
      c = mix(vec3(0.66, 0.605, 0.52), CLAY, clay);
      c *= 0.93 + 0.14 * gA.r;
      // Glaze worn to a paler body on corners, with a few honest scuffs.
      float scuff = smoothstep(0.62, 0.72, gB.r * 0.6 + gA.r * 0.55 + edge * 0.18);
      c = mix(c, mix(vec3(0.5, 0.46, 0.4), vec3(0.28, 0.25, 0.22), gB.a), scuff * 0.55);
      c = mix(c, c * 1.12 + 0.02, edge * 0.35);
      gRough = 0.36 + 0.22 * gB.r + scuff * 0.25;
      c *= 1.0 - 0.72 * gGroove; gH = -0.0011 * gGroove;
    } else if (gK == 1) {
      c = vec3(0.021, 0.0205, 0.021) * (0.75 + 0.5 * gA.r);
      // Basket weave, faded out before it can shimmer.
      float a = atan(vBN.x, vBN.z) * 9.0 + vBP.x * 40.0; vec2 q = vec2(a * 2.2, vBP.y * 560.0);
      float wv = sin(q.x + 1.57 * step(0.0, sin(q.y * 0.5))) * sin(q.y), f = 1.0 - smoothstep(0.0008, 0.0026, px);
      gH = 0.0004 * wv * f; c *= 1.0 + 0.35 * wv * f; gRough = 0.72;
      c = mix(c, vec3(0.06, 0.058, 0.055), edge * 0.35);
    } else if (gK == 2) {
      c = mix(vec3(0.23, 0.215, 0.2), vec3(0.42, 0.39, 0.35), edge) * (0.7 + 0.6 * gA.r); gMetal = 0.75; gRough = 0.32 + 0.3 * gB.r;
    } else if (gK == 3) {
      c = vec3(0.0055, 0.0055, 0.0065); gRough = 0.07;
      vec2 e = vec2(vBP.x, vBP.y - ${HC[1].toFixed(3)} - 0.001); float s = 1e3;
      if (vBN.z < 0.1) s = min(eyeShape(e - vec2(0.0345, 0.0)), eyeShape(e + vec2(0.0345, 0.0)));
      float core = 1.0 - smoothstep(-0.0014 - px * 0.3, 0.0008 + px * 0.5, s);
      gEye = core * (0.62 + 0.45 * smoothstep(0.0, -0.0095, s)) + 0.12 * exp(-max(s, 0.0) * 130.0) + 0.01 * exp(-max(s, 0.0) * 30.0);
      // Scan texture close up.
      gEye *= 1.0 - 0.16 * (0.5 + 0.5 * sin(vBP.y * 3800.0)) * (1.0 - smoothstep(0.0002, 0.0008, px));
    } else if (gK == 4) {
      c = mix(vec3(0.15, 0.135, 0.088), vec3(0.205, 0.18, 0.118), smoothstep(0.35, 0.65, gA.r + 0.25 * (gB.r - 0.5)));
      c = mix(c, uCoat.rgb * (0.75 + 0.5 * gA.r), uCoat.a);
      c = mix(c, CLAY * 0.8, clay);
      float tw = sin((vBP.x + vBP.z + vBP.y) * 2100.0), f = 1.0 - smoothstep(0.0005, 0.0016, px);
      c *= 1.0 + 0.16 * tw * f; gH = 0.00012 * tw * f + 0.0011 * gA.r + 0.00035 * gB.r;
      // Rubbed pale where it folds and frays; stitches beside the seams.
      c = mix(c, vec3(0.34, 0.3, 0.21), edge * 0.5 + 0.12 * smoothstep(0.55, 0.7, gB.r));
      c *= 1.0 - 0.45 * gGroove; gH -= 0.0012 * gGroove;
      float st = (1.0 - smoothstep(0.0004, 0.0011, abs(vM.y - 0.004))) * step(0.0, sin((vBP.x + vBP.y + vBP.z) * 1250.0)) * f;
      c = mix(c, vec3(0.3, 0.27, 0.2), st * 0.55);
      gRough = 0.94;
    } else if (gK == 5) {
      c = mix(vec3(0.052, 0.034, 0.022), vec3(0.085, 0.054, 0.032), gA.r); c = mix(c, vec3(0.21, 0.135, 0.08), edge * 0.6 + 0.2 * smoothstep(0.6, 0.72, gB.r)); c = mix(c, vec3(0.03, 0.022, 0.017), clay * 0.8);
      float f = 1.0 - smoothstep(0.0005, 0.0018, px);
      float st = (1.0 - smoothstep(0.0006, 0.0014, vM.y)) * step(-0.2, sin((vBP.x + vBP.y + vBP.z) * 1100.0)) * f;
      c = mix(c, vec3(0.36, 0.29, 0.2), st * 0.6); gH = 0.0006 * gB.r + 0.0004 * st; gRough = 0.62 + 0.2 * gB.r;
    } else if (gK == 6) {
      c = mix(vec3(0.34, 0.105, 0.05), vec3(0.45, 0.158, 0.078), gA.r); c = mix(c, uScarf.rgb * (0.8 + 0.5 * gA.r), uScarf.a); c = mix(c, vec3(0.55, 0.44, 0.31), clay);
      float f = 1.0 - smoothstep(0.0007, 0.0024, px), kn = sin(vBP.x * 1500.0 + vBP.z * 1500.0) * sin(vBP.y * 1500.0);
      c *= 1.0 + 0.3 * kn * f; gH = 0.0003 * kn * f + 0.0009 * gA.r; c = mix(c, c * 1.35, edge * 0.4); gRough = 0.96;
    } else {
      c = vec3(0.05); gRough = 0.4;
      if (vM.z < 0.0) gLight = mix(vec3(0.09, 0.022, 0.006), vec3(2.6, 3.2, 5.0), uJet) * (0.25 + uJet * 3.0);
      else gLight = vec3(1.0, 0.5, 0.2) * 1.15;
    }
    // Dust from wherever we have been climbs from the boots.
    float dust = uDusty * smoothstep(0.62, 0.0, vBP.y + (gA.r - 0.5) * 0.5) * (0.35 + 0.65 * smoothstep(0.35, 0.65, gB.r + 0.35 * vBN.y)) * (gK == 3 || gK == 7 ? 0.0 : 1.0);
    c = mix(c, uDust, dust * 0.62); gRough = mix(gRough, 0.95, dust);
    float ao = vM.w; c *= mix(vec3(ao), vec3(1.0), 0.12 * ao);
    diffuseColor.rgb = c;
  }`;

const FRAG_EMIT = /* glsl */ `
  {
    vec3 V = normalize(vViewPosition), q = -vViewPosition - uPC, up = normalize(q);
    totalEmissiveRadiance += gLight * uGain;
    // Enough of a lift on the dark side that the player is never lost at night, and light off the ground.
    totalEmissiveRadiance += diffuseColor.rgb * (uFill * (0.75 + 0.25 * normal.y) + uBounce);
    totalEmissiveRadiance += diffuseColor.rgb * sunAt(-vViewPosition) * max(dot(up, uSunV), 0.0) * 0.055 * (0.5 - 0.5 * dot(normal, up)) * vM.w;
    if (gK == 3) {
      vec3 r = reflect(-V, normal); float fr = 0.045 + 0.955 * pow(1.0 - saturate(dot(normal, V)), 5.0), h = dot(r, up);
      // The world in the glass: bright sky, a haze line, dark ground.
      vec3 sky = skyAt(-vViewPosition, up) * 0.32;
      totalEmissiveRadiance += sky * mix(0.22, 1.0 + 0.9 * exp(-abs(h) * 7.0), smoothstep(-0.03, 0.03, h)) * (fr + 0.02);
      totalEmissiveRadiance += vec3(1.0, 0.77, 0.5) * gEye * uEye.w * uGain;
    }
    if (gK == 4 || gK == 6) totalEmissiveRadiance += diffuseColor.rgb * skyAt(-vViewPosition, normal) * 0.3 * pow(1.0 - saturate(dot(normal, V)), 3.0);
    // Jet light on the backs of the legs.
    if (uJet > 0.01) { vec3 d = vec3(abs(vBP.x) - 0.108, vBP.y - 0.9, vBP.z - 0.19); totalEmissiveRadiance += diffuseColor.rgb * vec3(0.7, 0.85, 1.3) * uJet * uGain * 0.16 / (0.03 + dot(d, d)) * max(0.0, dot(normalize(vBN), normalize(-d)) * 0.8 + 0.2); }
  }`;

export const skinUniforms = (bounce: THREE.Color) => ({
  uFill: { value: 0.1 }, uGain: { value: 1 }, uJet: { value: 0 }, uDusty: { value: 0.5 }, uDust: { value: new THREE.Color(0.3, 0.25, 0.2) },
  uEye: { value: new THREE.Vector4(0, 0, 0, 2.2) }, uLids: { value: new THREE.Vector2(1, 0) }, uBounce: { value: bounce },
  uCoat: { value: new THREE.Vector4(0, 0, 0, 0) }, uScarf: { value: new THREE.Vector4(0, 0, 0, 0) }, ...figures(),
});
/** `near`: for hands seen from inside, which must not sink into walls. */
export function androidSkin(world: World, u: ReturnType<typeof skinUniforms>, near = false) {
  const mat = patchLit(new THREE.MeshStandardMaterial({ roughness: 0.5, metalness: 0 }), world.self, {
    key: near ? 'android-near' : 'android',
    uniforms: { ...u, uDetail: { value: world.tex.detail } },
    vertPars: 'attribute vec4 aMat; attribute float aEdge; varying vec3 vBP; varying vec3 vBN; varying vec4 vM; varying float vEd;',
    vertBegin: 'vBP = position; vBN = normal; vM = aMat; vEd = aEdge;',
    fragPars: FRAG_PARS, color: FRAG_COLOR,
    rough: 'roughnessFactor = gRough;',
    normal: 'metalnessFactor = gMetal; normal = tilt(normal, gH);',
    emissive: FRAG_EMIT,
  });
  return near ? nearDepth(mat) : mat;
}

const FLAME_VERT = /* glsl */ `
varying vec3 vP, vE, vW;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vP = position; vW = w.xyz - cameraPosition;
  vE = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
/** A short hot jet, marched so it reads as gas from any side. Burns along -y from the nozzle. */
const FLAME_FRAG = /* glsl */ `
varying vec3 vP, vE, vW;
uniform vec3 uBox; uniform float uPow, uTime, uGain, uSeed;
uniform highp sampler2D uDepth; uniform float uLogFar; uniform vec2 uRes;
${NOISE_GLSL}
void main() {
  vec3 rd = normalize(vP - vE), inv = 1.0 / (rd + vec3(1e-6));
  vec3 a = (vec3(-uBox.x, -uBox.y, -uBox.z) - vE) * inv, b = (vec3(uBox.x, 0.0, uBox.z) - vE) * inv, lo = min(a, b), hi = max(a, b);
  float t0 = max(max(lo.x, max(lo.y, lo.z)), 0.0), t1 = min(hi.x, min(hi.y, hi.z));
  float ca = max(-(viewMatrix * vec4(normalize(vW), 0.0)).z, 1e-3);
  t1 = min(t1, (eyeZ(texture2D(uDepth, gl_FragCoord.xy / uRes).r)) / ca);
  if (t1 <= t0) discard;
  const int N = 14;
  float dt = (t1 - t0) / float(N), t = t0 + dt * ign(gl_FragCoord.xy + fract(uTime * 13.0) * 61.0), len = uBox.y * (0.3 + 0.5 * uPow);
  vec3 sum = vec3(0.0);
  for (int i = 0; i < N; i++, t += dt) {
    vec3 p = vE + rd * t; float s = -p.y / len;
    p.xz += (vec2(vnoise(vec3(p.y * 9.0 + uTime * 21.0, uSeed, 1.0)), vnoise(vec3(p.y * 9.0 + uTime * 21.0, uSeed, 7.0))) - 0.5) * 0.05 * s;
    float n = vnoise(vec3(p.xz * 45.0, p.y * 13.0 + uTime * 30.0)), R = 0.021 + 0.05 * s * (0.7 + 0.6 * n), x = length(p.xz) / R;
    float core = exp(-x * x * 4.5) * exp(-s * 3.4) * (0.65 + 0.55 * pow(0.5 + 0.5 * cos(p.y * 150.0), 2.0) * exp(-s * 2.5));
    float hull = exp(-x * x * 1.6) * exp(-s * 2.5) * (0.45 + 0.8 * n) * smoothstep(1.35, 0.6, s);
    sum += vec3(0.62, 0.8, 1.0) * core * 95.0 + mix(vec3(0.2, 0.36, 1.0), vec3(1.0, 0.42, 0.14), smoothstep(0.12, 0.75, s)) * hull * 15.0;
  }
  gl_FragColor = vec4(sum * dt * uPow * uGain, 1.0);
}`;

/** Soft darkening where the feet meet the ground, read off the depth buffer so it lies on any slope. */
const CONTACT_FRAG = /* glsl */ `
varying vec3 vP, vE, vW;
uniform vec4 uFoot[2]; uniform float uBody;
uniform highp sampler2D uDepth; uniform float uLogFar; uniform vec2 uRes;
void main() {
  vec3 rd = normalize(vP - vE);
  float ca = max(-(viewMatrix * vec4(normalize(vW), 0.0)).z, 1e-3);
  vec3 p = vE + rd * ((eyeZ(texture2D(uDepth, gl_FragCoord.xy / uRes).r)) / ca);
  if (abs(p.x) > 0.8 || abs(p.z) > 0.8 || abs(p.y) > 0.5) discard;
  float a = uBody * 0.32 * exp(-dot(p.xz, p.xz) * 7.0);
  for (int i = 0; i < 2; i++) { vec3 d = p - uFoot[i].xyz; d.y = max(abs(d.y) - 0.04, 0.0) * 1.6; a = 1.0 - (1.0 - a) * (1.0 - 0.7 * exp(-dot(d, d) * 70.0)); }
  a *= smoothstep(0.8, 0.5, length(p.xz)) * smoothstep(0.5, 0.2, abs(p.y));
  gl_FragColor = vec4(0.0, 0.0, 0.0, a);
}`;

// ---------------------------------------------------------------------------------------------
// Motion.

/** Pose channels. Every state of motion fills a whole set and they are mixed by weight. */
const C = {
  px: 0, py: 1, pz: 2, pPitch: 3, pYaw: 4, pRoll: 5, sPitch: 6, sYaw: 7, sRoll: 8, hPitch: 9, hYaw: 10, hRoll: 11,
  armR: 12, armL: 19, legR: 26, legL: 33, n: 40,
} as const;
// Arm: swing, out, twist, elbow, wrist, wrist side, curl. Leg: x, y, z of the ankle, heel lift, yaw, knee out, toe.

export class Android {
  /** Origin at the feet, +Y up, facing -Z. The game sets position (camera-relative) and quaternion. */
  readonly group = new THREE.Group();
  /** Jet flames and contact shade. Follows `group`. */
  readonly fx = new THREE.Group();
  readonly headHeight = 1.75;
  /** Extra light from surroundings the sun knows nothing about: street lamps, station decks. Linear irradiance. */
  readonly ambient = new THREE.Color(0, 0, 0);

  /** False until the body has been built. */
  ready = false;

  private dead = false;
  private bones = buildSkeleton();
  private mesh: THREE.SkinnedMesh;
  private flames: THREE.Mesh[] = [];
  private contact!: THREE.Mesh;
  private trash: { dispose(): void }[] = [];
  private u = skinUniforms(this.ambient);
  /** What a tailor would do about it. Null for the scarf and coat it came in. */
  dress(scarf: readonly number[] | null, coat: readonly number[] | null) { this.u.uScarf.value.set(scarf?.[0] ?? 0, scarf?.[1] ?? 0, scarf?.[2] ?? 0, scarf ? 1 : 0); this.u.uCoat.value.set(coat?.[0] ?? 0, coat?.[1] ?? 0, coat?.[2] ?? 0, coat ? 1 : 0); }
  private worn: Attire | null = null;
  /** Everything it has on out of a shop, by what it is called in universe/goods.ts. Cloth and paint go on the skin, the rest hangs on the bones. */
  attire(ids: readonly string[]) { (this.worn ??= new Attire(this.world, this.bones, this.group)).set(ids); figured(this.u, ids); }
  private flameU = { uPow: { value: 0 }, uTime: { value: 0 } };
  private feet = { value: [new THREE.Vector4(), new THREE.Vector4()] };
  private bodyShade = { value: 1 };

  private poses = [0, 1, 2, 3].map(() => new Float32Array(C.n));
  private out = new Float32Array(C.n);
  private wGround = 1;
  private wJet = 0;
  private wSwim = 0;
  private phase = 0.1;
  private swimPhase = 0;
  private dirX = 0;
  private dirZ = 1;
  private hipYaw = 0;
  private spd = 0;
  private lean = 0;
  private lastSpeed = 0;
  private turn = 0;
  private still = 0;
  private drop = 0;
  private crouch = 0;
  private lookY = 0;
  private lookP = 0;
  private slopeX = 0;
  private slopeZ = 0;
  private waving = 0;
  private waveAmt = 0;
  private lastQ: THREE.Quaternion | null = null;
  private rng = new Rng(0xc1a0de);
  private blink = 0;
  private nextBlink = 2;
  private gaze = { x: 0, y: 0, tx: 0, ty: 0, next: 1, hx: 0, hy: 0 };
  private tail = Array.from({ length: TAILS }, () => ({ a: -0.1, va: 0, b: 0, vb: 0 }));

  /** What is carried, drawn or not. */
  private gun: ArmMesh | null = null;
  private next: ArmId | null = null;
  private grip = { drawn: 0, aim: 0, hip: 0, run: 0, kick: 0, raise: 0, hold: 0, yaw: 0, pitch: 0 };

  constructor(private world: World) {
    const mat = androidSkin(world, this.u);
    this.mesh = new THREE.SkinnedMesh(new THREE.BufferGeometry(), mat);
    this.mesh.visible = false;
    this.mesh.add(this.bones[0]!);
    this.group.add(this.mesh);
    this.group.updateMatrixWorld(true);
    this.mesh.bind(new THREE.Skeleton(this.bones));
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    this.trash.push(mat, this.mesh.skeleton);
    // The modelled body is a fetch away. If it dawdles, one is grown on the spot to be going on with.
    const slow = setTimeout(() => this.grow(), 1500);
    loadBody().then((b) => { clearTimeout(slow); this.wear(b); }, (e) => { clearTimeout(slow); console.warn('The android came as a kit:', e); if (!this.mesh.visible) this.grow(); });
    this.bones[B.handR]!.add(this.wrist = new WristTool(world, false));
    this.buildFx();
    world.scene.add(this.group);
    world.fx.add(this.fx);
  }

  private async wear(b: Body) {
    // One map a frame: three at once would be felt.
    for (const t of [b.shape, b.paint, b.stuff]) { if (this.dead) return; this.world.renderer.initTexture(t); await new Promise((r) => setTimeout(r, 16)); }
    if (this.dead) return;
    const mat = bodySkin(this.world, this.u, b);
    this.trash.push(mat);
    this.mesh.geometry = b.whole;
    this.mesh.material = mat;
    this.modelled = this.mesh.visible = this.ready = true;
  }
  private modelled = false;

  /** Builds the body in slices between frames, about a second's work, so nothing has to wait for it. */
  private grow() {
    const it = buildBody();
    const slice = () => {
      if (this.dead) return;
      const t = performance.now();
      while (performance.now() - t < 7) {
        const r = it.next();
        if (!r.done) continue;
        this.trash.push(r.value);
        if (this.modelled) return;
        this.mesh.geometry = r.value;
        this.mesh.visible = this.ready = true;
        return;
      }
      setTimeout(slice, 1);
    };
    slice();
  }

  get visible() {
    return this.group.visible;
  }
  set visible(v: boolean) {
    this.group.visible = this.fx.visible = v;
  }

  private buildFx() {
    const depth = this.world.pipe.depthUniforms, box = new THREE.Vector3(0.12, 0.85, 0.12);
    const g = new THREE.BoxGeometry(box.x * 2, box.y, box.z * 2);
    g.translate(0, -box.y / 2, 0);
    this.trash.push(g);
    for (const s of [1, -1]) {
      const m = new THREE.ShaderMaterial({
        vertexShader: FLAME_VERT, fragmentShader: FLAME_FRAG, transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.BackSide,
        uniforms: { ...depth, ...this.flameU, uGain: this.u.uGain, uBox: { value: box }, uSeed: { value: s * 3.1 } },
      });
      const f = new THREE.Mesh(g, m);
      f.userData.at = new THREE.Vector3(s * 0.108, 1.085, 0.187);
      f.frustumCulled = false;
      this.flames.push(f);
      this.fx.add(f);
      this.trash.push(m);
    }
    const cg = new THREE.BoxGeometry(1.6, 1, 1.6);
    const cm = new THREE.ShaderMaterial({
      vertexShader: FLAME_VERT, fragmentShader: CONTACT_FRAG, transparent: true, depthTest: false, depthWrite: false, side: THREE.BackSide,
      uniforms: { ...depth, uFoot: this.feet, uBody: this.bodyShade },
    });
    this.contact = new THREE.Mesh(cg, cm);
    this.contact.frustumCulled = false;
    this.contact.renderOrder = -2;
    this.fx.add(this.contact);
    this.trash.push(cg, cm);
  }

  /** Gives the android a weapon to carry, or takes it away. `pose.armed` says whether it is in hand or put away. */
  hold(id: ArmId | null) {
    if (id === this.next) return;
    this.next = id;
    // Swaps happen on the way up from wherever guns are kept.
    if (!this.gun || this.grip.drawn < 0.05) this.take();
  }
  private take() {
    this.gun?.dispose();
    this.gun = this.next ? new ArmMesh(this.world, this.next) : null;
    this.grip.drawn = 0;
    if (this.gun) this.group.add(this.gun);
  }
  /** End of the barrel in scene space, camera at the origin. False when there is nothing in hand. */
  muzzle(out: THREE.Vector3): boolean {
    if (!this.gun || this.grip.drawn < 0.6) return false;
    out.copy(this.gun.points.muzzle).applyQuaternion(this.gun.quaternion).add(this.gun.position).applyQuaternion(this.group.quaternion).add(this.group.position);
    return true;
  }
  /** The gun in hand: `motion` drives its slide, magazine and lamps. */
  get weapon(): ArmMesh | null { return this.gun; }

  wave() {
    this.waving = 2.6;
  }

  update(dt: number, time: number, p: AndroidPose): void {
    dt = Math.min(dt, 0.1);
    this.senses(dt, p);
    const [ground, air, jet, swim] = this.poses as [Float32Array, Float32Array, Float32Array, Float32Array];
    this.groundPose(ground, dt, time, p);
    this.airPose(air, time, p);
    this.jetPose(jet, time, p);
    this.swimPose(swim, dt, time, p);
    const o = this.out, wg = this.wGround, wj = (1 - wg) * this.wJet, wa = (1 - wg) * (1 - this.wJet), ws = this.wSwim;
    for (let i = 0; i < C.n; i++) o[i] = lerp(ground[i]! * wg + air[i]! * wa + jet[i]! * wj, swim[i]!, ws);
    this.waveOver(o, dt, time);
    this.readout(o, dt, p);
    this.handful(o, dt, p);
    this.astride(o, dt, p);
    this.shoulder(o, dt, p);
    this.solve(o, p, dt);
    this.wield(o, time, p);
    this.point(p);
    digits(this.bones, [B.fingR, B.fingL], time);
    this.wind(dt, time, p);
    this.face(dt, time, p);
    this.effects(dt, time, p);
  }

  /** Reads the motion we were handed: turning, leaning, slope underfoot. */
  private senses(dt: number, p: AndroidPose) {
    const swim = p.swim ? 1 : 0;
    this.wSwim += (swim - this.wSwim) * damp(5, dt);
    this.wGround += ((p.grounded && !p.swim ? 1 : 0) - this.wGround) * damp(p.grounded ? 20 : 11, dt);
    this.wJet += ((p.jet ? 1 : 0) - this.wJet) * damp(p.jet ? 9 : 4.5, dt);
    this.crouch += (p.crouch - this.crouch) * damp(p.crouch > this.crouch ? 30 : 12, dt);
    const m = Math.hypot(p.strafe, p.forward);
    if (m > 0.05 && p.speed > 0.05) {
      const k = damp(this.spd < 0.6 ? 40 : 12, dt);
      this.dirX += (p.strafe / m - this.dirX) * k;
      this.dirZ += (p.forward / m - this.dirZ) * k;
    }
    const v = p.speed;
    this.spd += (v - this.spd) * damp(14, dt);
    if (dt > 1e-4) this.lean += (clamp((v - this.lastSpeed) / dt, -30, 30) - this.lean) * damp(7, dt);
    this.lastSpeed = v;
    const q = this.group.quaternion;
    this.lastQ ??= q.clone();
    if (dt > 1e-4) {
      tq.copy(this.lastQ).invert().multiply(q);
      const yaw = 2 * Math.atan2(tq.y, tq.w), w = Math.abs(yaw) > Math.PI ? 0 : clamp(yaw / dt, -5, 5);
      this.turn += (w - this.turn) * damp(12, dt);
    }
    this.lastQ.copy(q);
    this.still = this.spd < 0.15 && Math.abs(this.turn) < 0.25 ? this.still + dt : 0;

    // Ground tilt, when we are standing on the planet itself rather than a deck or a street.
    let sx = 0, sz = 0;
    const n = this.world.nearest;
    if (p.grounded && n && !n.giant) {
      ta.copy(this.group.position).add(this.world.camPos);
      const h = ta.distanceTo(n.pos) - n.def.radius, g = n.groundHeight(ta);
      if (Math.abs(h - g) < 0.3) {
        const e = 0.3;
        tb.set(e, 0, 0).applyQuaternion(q).add(ta);
        sx = clamp((n.groundHeight(tb) - g) / e, -0.8, 0.8);
        tb.set(0, 0, e).applyQuaternion(q).add(ta);
        sz = clamp((n.groundHeight(tb) - g) / e, -0.8, 0.8);
      }
    }
    this.slopeX += (sx - this.slopeX) * damp(12, dt);
    this.slopeZ += (sz - this.slopeZ) * damp(12, dt);
  }

  private groundPose(o: Float32Array, dt: number, time: number, p: AndroidPose) {
    const v = p.speed, s = this.spd, go = smoothstep(0.1, 1.2, s), run = smoothstep(2.2, 4.6, s), sprint = smoothstep(4.8, 9.5, s);
    // Step length grows with speed the way people's do, and the feet travel back exactly as fast as the ground.
    const step = v < 4.8 ? 0.62 * Math.pow(Math.max(v, 0.02), 0.585) : lerp(1.55, 2.5, (v - 4.8) / 4.7);
    const cycle = step * 2, spinning = smoothstep(0.5, 1.6, Math.abs(this.turn)) * (1 - go);
    const T = Math.min(cycle * 0.6, 0.79), D = T / cycle;
    const rate = v > 0.05 ? v / cycle : 0;
    const cadence = Math.max(rate, spinning * 1.35);
    this.phase = (this.phase + cadence * dt) % 1;
    const stanceTime = cadence > 0 ? D / cadence : 0;
    // Hips swing towards the way we are going; backwards they face away from it.
    const back = this.dirZ < -0.25;
    const want = Math.atan2(-this.dirX * (back ? -1 : 1), Math.abs(this.dirZ) + 0.001) * go;
    this.hipYaw += (clamp(want, -0.95, 0.95) - this.hipYaw) * damp(9, dt);
    const hy = this.hipYaw, dx = this.dirX, dz = -this.dirZ, dl = Math.hypot(dx, dz) || 1;
    const settle = smoothstep(0, 0.8, this.still);
    // Standing: weight drifts from one leg to the other every few seconds.
    const sway = Math.sin(time * 0.62 + Math.sin(time * 0.23) * 1.4), shift = clamp(sway * 1.8, -1, 1) * settle, breath = Math.sin(time * 1.55);
    const mid = this.phase - D / 2, beat = Math.cos(TAU * 2 * mid), roll = Math.cos(TAU * mid);

    const squat = this.crouch, width = lerp(0.112, 0.062, go) + squat * 0.05;
    for (const side of [1, -1]) {
      const L = side > 0 ? C.legR : C.legL, ph = (this.phase + (side > 0 ? 0 : 0.5)) % 1;
      const act = Math.max(go, spinning);
      let along = 0, lift = 0, heel = 0, u: number;
      const off = lerp(0.42, 0.62, run) * smoothstep(0.3, 1.5, s), strike = lerp(-0.3, -0.06, run) * smoothstep(0.5, 1.4, s) * (back ? -0.5 : 1);
      const lead = lerp(0.03, -0.065, run);
      if (ph < D) {
        u = ph / D - 0.5;
        along = -u * T + lead;
        heel = off * smoothstep(0.02, 0.5, u) + strike * smoothstep(-0.28, -0.5, u);
      } else {
        const k = (ph - D) / (1 - D);
        // Carry on back a little after push-off, reach a little before touchdown.
        const k2 = k * k, k3 = k2 * k, m = -T * lerp(0.9, 1.15, run);
        along = (2 * k3 - 3 * k2 + 1) * (-T / 2) + (k3 - 2 * k2 + k) * m + (3 * k2 - 2 * k3) * (T / 2) + (k3 - k2) * m + lead;
        lift = (lerp(0.075, 0.2, run) + 0.17 * sprint) * Math.pow(Math.sin(Math.PI * Math.pow(k, lerp(1, 0.8, run))), 1.2);
        heel = lerp(off * (1 + 0.9 * run * Math.sin(Math.PI * Math.min(1, k * 1.5))), strike, smoothstep(0.25, 0.95, k));
        u = 0.5 - k;
      }
      const yawOut = -side * lerp(0.17, 0.05, go) + hy;
      // Home position, turned with the hips, plus what the ground has done since midstance.
      const turnA = -this.turn * u * stanceTime * (ph < D ? 1 : 0.9);
      let x = side * (width - 0.012 * run) * Math.cos(hy), z = -side * width * Math.sin(hy) + (settle * 0.012 * side + squat * 0.04 * side);
      const ca = Math.cos(turnA), sa = Math.sin(turnA);
      [x, z] = [x * ca + z * sa, -x * sa + z * ca];
      x += (dx / dl) * along * go;
      z += (dz / dl) * along * go;
      const ho = heel * act * (back ? 0.6 : 1);
      this.plant(o, L, x, lift * act, z, ho, yawOut + turnA);
      o[L + 5] = side * (lerp(0.12, 0.03, go) + squat * 0.35);
      // Arms swing against the legs.
      const A = side > 0 ? C.armR : C.armL, sw = -Math.cos(TAU * (ph - D * 0.5 + 0.04 + 0.21)), amp = lerp(0.36, lerp(0.6, 0.76, sprint), run) * go * (back ? 0.6 : 1);
      const idle = Math.sin(time * 0.9 + side) * 0.02;
      o[A] = sw * amp + lerp(0.04 + idle, lerp(0.05, -0.12, run), go) + run * 0.08 - squat * 0.5;
      o[A + 1] = lerp(0.115 + 0.012 * breath, lerp(0.12, 0.2, run), go) + squat * 0.42;
      o[A + 2] = lerp(0.12, lerp(0.15, 0.42, run), go);
      o[A + 3] = lerp(0.24, lerp(0.42, 1.52 + 0.22 * sw, run), go) + squat * 0.35;
      o[A + 4] = lerp(0.05, 0.08, run);
      o[A + 5] = 0;
      o[A + 6] = lerp(0.32 + 0.05 * Math.sin(time * 0.7 + side * 2), lerp(0.45, 1.05, run), go);
    }
    o[C.px] = shift * 0.028 * (1 - go) - roll * 0.014 * go * (1 - run * 0.4);
    o[C.py] = -0.012 - 0.004 * breath * (1 - go) - go * lerp(0.028, 0.062, run) + go * lerp(0.016 * beat, -beat * lerp(0.034, 0.03, sprint), run) - squat * 0.3 - spinning * 0.012;
    o[C.pz] = squat * 0.1 + run * 0.02;
    const acc = clamp(this.lean * 0.012, -0.22, 0.26) * (back ? -1 : 1);
    o[C.pPitch] = -(lerp(0.0, lerp(0.02, lerp(0.1, 0.17, sprint), run), go) * (back ? -0.5 : 1)) - acc * 0.6 - squat * 0.42;
    o[C.pYaw] = hy + roll * lerp(0.1, 0.17, run) * go * (back ? -1 : 1);
    o[C.pRoll] = shift * 0.055 * (1 - go) + roll * lerp(0.035, 0.05, run) * go - this.turn * 0.02 * go;
    o[C.sPitch] = -(lerp(0.015 + 0.012 * breath, lerp(0.03, lerp(0.07, 0.14, sprint), run), go) * (back ? 0.2 : 1)) - acc * 0.5 - squat * 0.3 + run * 0.025 * beat;
    // Shoulders undo what the hips do, and then some.
    o[C.sYaw] = -hy * 0.86 - roll * lerp(0.2, 0.36, run) * go * (back ? -1 : 1);
    o[C.sRoll] = -shift * 0.075 * (1 - go) - roll * 0.04 * go + this.turn * 0.025 * go;
    o[C.hPitch] = 0;
    o[C.hYaw] = 0;
    o[C.hRoll] = shift * 0.03 * settle + Math.sin(time * 0.37) * 0.015 * settle;
  }

  /** Writes an ankle for a foot resting at (x, z), raised by `lift`, its heel up by `heel` radians. */
  private plant(o: Float32Array, L: number, x: number, lift: number, z: number, heel: number, yaw: number) {
    const c = Math.cos(heel), s = Math.sin(heel);
    // Pivots on the ball going up, on the heel coming down.
    const r = heel > 0 ? BALL : -HEEL, y1 = ANKLE * c + r * s, back = -ANKLE * s + r * c - r;
    o[L] = x + back * Math.sin(yaw);
    o[L + 1] = y1 + lift + this.slopeX * x + this.slopeZ * z;
    o[L + 2] = z + back * Math.cos(yaw);
    o[L + 3] = heel;
    o[L + 4] = yaw;
    o[L + 6] = Math.max(0, heel) * smoothstep(0.12, 0, lift);
  }

  private airPose(o: Float32Array, time: number, p: AndroidPose) {
    const up = smoothstep(-1, 3.5, p.vy), fall = smoothstep(0, -9, p.vy), flail = fall * Math.min(1, -p.vy / 18);
    const fw = clamp(this.spd / 6, 0, 1) * Math.sign(p.forward || 1), lead = this.phase < 0.5 ? 1 : -1;
    o[C.px] = 0;
    o[C.py] = lerp(-0.02, 0.01, up);
    o[C.pz] = 0;
    o[C.pPitch] = lerp(-0.08, -0.16, up) * (0.4 + fw * 0.6) + fall * 0.1;
    o[C.pYaw] = 0;
    o[C.pRoll] = flail * 0.05 * Math.sin(time * 3.1);
    o[C.sPitch] = -0.1 * up - 0.12 * fall;
    o[C.sYaw] = -0.12 * lead * up;
    o[C.sRoll] = 0;
    o[C.hPitch] = o[C.hYaw] = o[C.hRoll] = 0;
    for (const side of [1, -1]) {
      const L = side > 0 ? C.legR : C.legL, A = side > 0 ? C.armR : C.armL, front = side === lead ? 1 : 0;
      const k = Math.sin(time * 6.3 + side * 1.5) * flail;
      o[L] = side * lerp(0.085, 0.15, fall);
      o[L + 1] = lerp(0.2, 0.34, front) * up + (1 - up) * lerp(0.16, 0.13, fall) + k * 0.05;
      o[L + 2] = lerp(lerp(0.3, -0.2, front) * (0.35 + 0.65 * Math.abs(fw)), 0.05 + 0.1 * side * fall * 0.6, 1 - up);
      o[L + 3] = lerp(lerp(0.85, 0.3, front), 0.42, 1 - up);
      o[L + 4] = -side * 0.1;
      o[L + 5] = side * lerp(0.08, 0.3, fall);
      o[L + 6] = 0;
      o[A] = lerp(front ? -0.45 : 0.65, 0.12, 1 - up) + k * 0.25;
      o[A + 1] = lerp(0.35, 1.18, fall) + Math.cos(time * 7.1 + side) * flail * 0.2;
      o[A + 2] = lerp(0.2, 0.1, fall);
      o[A + 3] = lerp(0.95, 0.5, fall);
      o[A + 4] = lerp(0, -0.25, fall);
      o[A + 5] = 0;
      o[A + 6] = lerp(0.6, 0.08, fall);
    }
  }

  private jetPose(o: Float32Array, time: number, p: AndroidPose) {
    const fw = clamp(this.spd / 6, 0, 1), f = fw * clamp(p.forward, -1, 1), sd = fw * clamp(p.strafe, -1, 1);
    const a = Math.sin(time * 2.1), b = Math.sin(time * 1.37 + 1);
    o[C.px] = b * 0.012;
    o[C.py] = a * 0.012;
    o[C.pz] = 0;
    o[C.pPitch] = -0.1 - 0.32 * f + 0.02 * b;
    o[C.pYaw] = 0;
    o[C.pRoll] = -0.16 * sd + 0.025 * a;
    o[C.sPitch] = 0.05 - 0.06 * f;
    o[C.sYaw] = 0.03 * b;
    o[C.sRoll] = -0.06 * sd;
    o[C.hPitch] = o[C.hYaw] = o[C.hRoll] = 0;
    for (const side of [1, -1]) {
      const L = side > 0 ? C.legR : C.legL, A = side > 0 ? C.armR : C.armL, k = Math.sin(time * 1.9 + side * 1.3);
      o[L] = side * 0.1 - 0.14 * sd;
      o[L + 1] = 0.15 + (side > 0 ? 0.09 : 0) + 0.015 * k + 0.1 * Math.abs(f);
      o[L + 2] = 0.1 + (side > 0 ? 0.08 : 0) + 0.32 * f + 0.02 * k;
      o[L + 3] = 0.72 + 0.12 * k;
      o[L + 4] = -side * 0.1;
      o[L + 5] = side * 0.12;
      o[L + 6] = 0;
      o[A] = -0.12 - 0.35 * f + 0.05 * k;
      o[A + 1] = 0.52 + 0.05 * a - side * 0.12 * sd;
      o[A + 2] = 0.35;
      o[A + 3] = 0.5 + 0.06 * k;
      o[A + 4] = -0.3;
      o[A + 5] = 0.15;
      o[A + 6] = 0.18;
    }
  }

  private rushed = 0; private work = 0; private sunk = 0;
  /**
   * The sea stands 1.35 m above the feet here: float at it, treading or stroking. Under it, long strokes with a glide after each one; in a
   * hurry the jetpack does the pushing, so the arms go back out of the way and the rest is a wave from the chest to the toes.
   */
  private swimPose(o: Float32Array, dt: number, time: number, p: AndroidPose) {
    // With something in hand to point at things, the body stays more upright and the legs do the work.
    const go = smoothstep(0.3, 1.8, this.spd) * (p.forward < -0.3 ? 0.35 : 1) * (1 - 0.5 * Math.max(this.grip.drawn, this.cutUp));
    this.rushed += ((p.rush ?? 0) - this.rushed) * damp(4, dt); this.work += ((p.effort ?? go) - this.work) * damp(5, dt); this.sunk += ((p.dive ?? 0) - this.sunk) * damp(4, dt);
    const r = this.rushed * go, u = this.sunk, keen = Math.max(this.work, 0);
    // Nobody pushing: finish the stroke and stay stretched out in the glide of it.
    const coast = go * (1 - smoothstep(0.05, 0.3, keen)), late = smoothstep(0.66, 0.9, this.swimPhase);
    this.swimPhase = (this.swimPhase + dt * lerp(lerp(0.55, 0.34, u), 0.82 - 0.2 * u, go) * (1 - 0.97 * coast * late)) % 1;
    const t = this.swimPhase * TAU, tread = Math.sin(t), wag = time * lerp(5.2, 8.6, r), wave = Math.sin(wag);
    // Breaststroke: pull, gather, shoot, glide.
    const f = this.swimPhase, pull = smoothstep(0.02, 0.34, f) * smoothstep(0.62, 0.42, f), kick = smoothstep(0.3, 0.52, f) * smoothstep(0.74, 0.58, f), hang = u * (1 - go);
    const pitch = lerp(-0.12 - 0.2 * hang - 0.05 * hang * Math.sin(time * 0.6), -1.28 + 0.16 * pull * (1 - r) - 0.17 * u + r * 0.075 * Math.sin(wag - 0.9), go), y = lerp(0.62 + 0.12 * hang, 1.16, go) + lerp(0.03 * Math.sin(t * 2), 0.045 * pull * (1 - r) + 0.03 * r * wave, go);
    o[C.px] = 0.02 * hang * Math.sin(time * 0.43);
    o[C.py] = y - PELVIS_Y;
    o[C.pz] = lerp(-0.1 * hang, 0.35, go);
    o[C.pPitch] = pitch;
    o[C.pYaw] = 0.1 * hang * Math.sin(time * 0.31);
    o[C.pRoll] = -0.25 * go * clamp(p.strafe, -1, 1) + (0.03 + 0.05 * u) * Math.sin(time * 0.9) + 0.09 * r * Math.sin(time * 1.3);
    o[C.sPitch] = lerp(-0.05 + 0.12 * hang, 0.22 - 0.1 * u + 0.2 * pull * (1 - r) - r * (0.12 + 0.1 * wave), go);
    o[C.sYaw] = -0.12 * hang * Math.sin(time * 0.31 + 0.6); o[C.sRoll] = 0;
    // There is a lot to see down here.
    o[C.hPitch] = 0.12 * u * Math.sin(time * 0.23 + 1); o[C.hYaw] = u * (0.45 - 0.3 * r) * Math.sin(time * 0.37) * Math.sin(time * 0.83 + 0.4); o[C.hRoll] = 0;
    const cp = Math.cos(pitch), sp = Math.sin(pitch);
    for (const side of [1, -1]) {
      const L = side > 0 ? C.legR : C.legL, A = side > 0 ? C.armR : C.armL, ph = t + (side > 0 ? 0 : Math.PI), beat = Math.sin(wag * lerp(1, 1.25, r) - 1.6 + (side > 0 ? 0 : lerp(Math.PI, 0.7, r)));
      // Legs that are not kicking keep up a small flutter, from the hip.
      const flut = u * go * lerp(0.35 * (1 - kick) * (0.3 + 0.7 * keen), 1, r), k = kick * (1 - r);
      // In the pelvis frame, then turned with it.
      const lx = side * lerp(0.14 + 0.04 * Math.sin(ph) + 0.05 * hang, 0.1 + 0.2 * k * smoothstep(0.62, 0.5, f) + 0.09 * k - 0.02 * r, go);
      const ly = lerp(-0.72 + 0.07 * Math.cos(ph) + 0.06 * hang, -0.8 - 0.075 * u + 0.46 * k + 0.02 * Math.abs(beat) * flut, go), lz = lerp(0.05 + 0.16 * Math.sin(ph) * (1 - 0.35 * hang) + 0.12 * hang, 0.05 - 0.13 * u * (1 - k) + 0.06 * k - 0.15 * beat * flut, go);
      o[L] = lx;
      o[L + 1] = y + ly * cp - lz * sp;
      o[L + 2] = o[C.pz]! + ly * sp + lz * cp;
      o[L + 3] = lerp(0.7 + 0.35 * hang + 0.2 * hang * Math.cos(ph), 0.9 - pitch - 0.7 * k + 0.3 * beat * flut, go);
      o[L + 4] = -side * lerp(0.2, 0.15 + 0.5 * k, go);
      o[L + 5] = side * lerp(0.45, 0.25 + 0.9 * k - 0.15 * r, go);
      o[L + 6] = 0;
      const scull = Math.sin(time * 1.9 + side * 0.4), arm = [
        lerp(0.55 + 0.12 * tread - 0.1 * hang, lerp(lerp(2.85, 1.25, pull), -0.22 + 0.05 * wave, r), go),
        lerp(0.75 + 0.25 * Math.sin(t + 0.6) * (1 - hang) + 0.14 * scull * hang, lerp(lerp(0.1, 0.72, Math.sin(Math.PI * pull)), 0.2 + 0.03 * wave, r), go),
        lerp(0.5 + 0.35 * scull * hang, 0.3 * pull * (1 - r), go),
        lerp(0.75 - 0.2 * tread * (1 - hang) - 0.1 * hang, lerp(0.12 + 1.5 * pull * pull, 0.22, r), go),
        lerp(-0.3, 0.1, go), 0, 0.12 + 0.12 * u,
      ];
      for (let i = 0; i < 7; i++) o[A + i] = arm[i]!;
    }
  }

  private sat = 0; private towed = 0;
  /** Arms round a crate; and a seat that has been waiting for somebody. */
  private rode = 0; private how: NonNullable<AndroidPose['ride']> | null = null;
  /** Astride: a knee either side and both hands on whatever there is to hold. */
  private astride(o: Float32Array, dt: number, p: AndroidPose) {
    if (p.ride) this.how = p.ride;
    this.rode += ((p.ride?.k ?? 0) - this.rode) * damp(12, dt);
    const s = this.rode, r = this.how;
    if (s < 0.002 || !r) return;
    const set = (i: number, v: number) => { o[i] = lerp(o[i]!, v, s); }, f = clamp(r.fore, -0.5, 0.9);
    set(C.px, 0); set(C.py, -0.44); set(C.pz, 0); set(C.pPitch, -0.06 - f * 0.42); set(C.pYaw, 0); set(C.pRoll, r.lean * 0.5); set(C.sPitch, -0.05 - f * 0.4); set(C.sYaw, 0); set(C.sRoll, r.lean * 0.6); set(C.hPitch, 0.08 + f * 0.6); set(C.hRoll, -r.lean * 0.6);
    for (const side of [1, -1]) {
      const L = side > 0 ? C.legR : C.legL, A = side > 0 ? C.armR : C.armL, w = Math.min(r.wide, 0.46);
      const leg = r.broad ? [side * 0.2, 0.3, -0.62, -0.25, -side * 0.12, 0.12, 0] : [side * (w + 0.085), -0.1 + w * 0.18, -0.13 - w * 0.1, -0.12, -side * 0.22, 0.75 + w * 0.5, 0], up = side > 0 ? r.whoop : 0;
      const arm = [lerp(0.62 + f * 0.25, 2.5, up), lerp(0.05, 0.5, up), lerp(0.12, 0, up), lerp(0.62 - f * 0.25, 0.5, up), 0, 0, lerp(0.75, 0.2, up)];
      for (let i = 0; i < 7; i++) { set(L + i, leg[i]!); if (!(side > 0 && this.waveAmt > 0.3)) set(A + i, arm[i]!); }
    }
  }
  private handful(o: Float32Array, dt: number, p: AndroidPose) {
    this.towed += ((p.tow ? 1 : 0) - this.towed) * damp(7, dt);
    if (this.towed > 0.002) for (const A of [C.armR, C.armL]) { const to = [2.62, 0.08, 0, 0.42, -0.35, 0, 1]; for (let i = 0; i < 7; i++) o[A + i] = lerp(o[A + i]!, to[i]!, this.towed); }
    const c = p.carry ?? 0;
    if (c > 0.002) { const to = [0.72, 0.1, 0.34, 1.12, 0, 0, 0.5]; for (const A of [C.armR, C.armL]) for (let i = 0; i < 7; i++) o[A + i] = lerp(o[A + i]!, to[i]!, c); }
    this.sat += ((p.sit ?? 0) - this.sat) * damp(9, dt);
    const s = this.sat;
    if (s < 0.002) return;
    o[C.py] = lerp(o[C.py]!, -0.44, s); o[C.pz] = lerp(o[C.pz]!, 0, s); o[C.pPitch] = lerp(o[C.pPitch]!, 0, s); o[C.sPitch] = lerp(o[C.sPitch]!, -0.06, s);
    for (const side of [1, -1]) {
      const L = side > 0 ? C.legR : C.legL, A = side > 0 ? C.armR : C.armL, leg = [side * 0.12, 0.09, 0.4, 0, side * 0.08, 0.05, 0], arm = [0.5, 0.08, 0.35, 0.75, 0, 0, 0.3];
      for (let i = 0; i < 7; i++) { o[L + i] = lerp(o[L + i]!, leg[i]!, s); o[A + i] = lerp(o[A + i]!, arm[i]!, s * (1 - this.waveAmt)); }
    }
  }
  private waveOver(o: Float32Array, dt: number, time: number) {
    this.waving = Math.max(0, this.waving - dt);
    this.waveAmt += ((this.waving > 0.45 ? 1 : 0) - this.waveAmt) * damp(this.waving > 0.45 ? 9 : 6, dt);
    const w = this.waveAmt * (1 - this.wSwim);
    if (w < 0.002) return;
    const A = C.armR, s = Math.sin(time * 9.5);
    const to = [0.1, 1.42 + 0.03 * s, -1.38, 1.86 + 0.3 * s, 0, 0.16 * Math.sin(time * 9.5 - 0.8), 0.02];
    for (let i = 0; i < 7; i++) o[A + i] = lerp(o[A + i]!, to[i]!, w);
    o[C.sRoll] = o[C.sRoll]! + 0.07 * w;
    o[C.hRoll] = o[C.hRoll]! - 0.13 * w;
  }

  /** Left to stand about, it now and then reads the small panel on its left arm, as one might a watch. */
  private readout(o: Float32Array, dt: number, p: AndroidPose) {
    const free = this.still > 1 && !p.armed && this.waveAmt < 0.05 && Math.abs(p.lookYaw) < 0.7;
    if (this.reading > 0) this.reading = free ? this.reading - dt : 0;
    else if (this.still > this.bored) { this.reading = this.rng.range(2, 3.2); this.bored = this.still + this.rng.range(14, 34); }
    if (this.still === 0) this.bored = this.rng.range(8, 18);
    this.readAmt += ((this.reading > 0 ? 1 : 0) - this.readAmt) * damp(this.reading > 0 ? 4.5 : 3.5, dt);
    const w = smoothstep(0, 1, this.readAmt);
    if (w < 0.002) return;
    const A = C.armL, to = [0.62, 0.3, 0.75, 1.62, 0, 0, 0.55];
    for (let i = 0; i < 7; i++) o[A + i] = lerp(o[A + i]!, to[i]!, w);
    o[C.hPitch] = o[C.hPitch]! - 0.42 * w;
    o[C.hYaw] = o[C.hYaw]! + 0.24 * w;
    o[C.hRoll] = o[C.hRoll]! + 0.07 * w;
  }
  private reading = 0;
  private readAmt = 0;
  private bored = 9;

  /** Before the bones are set: how much of a grip there is, and what the back and shoulders do about it. */
  private drum = 0; private full = 1;
  private shoulder(o: Float32Array, dt: number, p: AndroidPose) {
    this.drum = p.drum ?? 0; this.full = p.full ?? 1;
    const g = this.grip, swap = !!this.gun && this.next !== this.gun.arm, out = !!p.armed && !swap && (!p.swim || !!p.wet) && !!this.gun;
    g.drawn = clamp(g.drawn + (out ? dt / 0.42 : -dt / 0.34), 0, 1);
    if (swap && g.drawn === 0) this.take();
    const kick = p.kick ?? 0;
    g.kick += (kick - g.kick) * damp(kick > g.kick ? 60 : 22, dt);
    g.hold = kick > 0.02 ? 1.3 : Math.max(0, g.hold - dt);
    g.aim += (saturate(p.aim ?? 0) - g.aim) * damp(14, dt);
    g.hip += ((g.hold > 0 || (p.reload ?? 0) > 0 ? 1 : 0) - g.hip) * damp(g.hold > 0 ? 22 : 6, dt);
    g.run += (smoothstep(2.6, 5.6, this.spd) - g.run) * damp(8, dt);
    g.raise = Math.max(g.aim, g.hip) * smoothstep(0.4, 1, g.drawn);
    g.yaw += (p.lookYaw - g.yaw) * damp(20, dt);
    g.pitch += ((p.pitch ?? p.lookPitch) - g.pitch) * damp(20, dt);
    this.cutUp += ((p.cut && !p.armed ? 1 : 0) - this.cutUp) * damp(p.cut ? 13 : 7, dt);
    if (this.cutUp > 0.01) {
      o[C.sYaw] = lerp(o[C.sYaw]!, -o[C.pYaw]! * 0.9 + clamp(g.yaw, -1.5, 1.5) * 0.68 + 0.3, this.cutUp);
      o[C.sPitch] = lerp(o[C.sPitch]!, -o[C.pPitch]! * 0.6 + g.pitch * 0.32 - 0.05, this.cutUp);
    }
    if (!this.gun || g.raise < 0.001) return;
    const two = SMALL_ARM[this.gun.arm].hands === 2, blade = two ? 0.52 : 0.12;
    // Feet do what they like; from the belt up, everything turns to the mark and stands side on to it.
    o[C.sYaw] = lerp(o[C.sYaw]!, -o[C.pYaw]! * 0.9 + clamp(g.yaw, -1.5, 1.5) * 0.68 - blade, g.raise);
    o[C.sPitch] = lerp(o[C.sPitch]!, -o[C.pPitch]! * 0.6 + g.pitch * 0.42 - 0.07 + 0.09 * g.kick, g.raise);
    o[C.sRoll] = lerp(o[C.sRoll]!, 0, g.raise);
    o[C.hRoll] = o[C.hRoll]! - (two ? 0.13 : 0.04) * g.aim * g.raise;
    o[C.hPitch] = o[C.hPitch]! - 0.05 * g.aim * g.raise;
  }

  /** The cutter: always on the wrist, and the arm goes up behind it. */
  readonly wrist: WristTool; private cutUp = 0;
  private point(p: AndroidPose) {
    this.wrist.glow(p.cutLens ?? 0, (p.cut ?? 0) > 0.9 ? 1 : 0, p.cutHeat ?? 0);
    const w = smoothstep(0, 1, this.cutUp), g = this.grip, b = this.bones;
    if (w < 0.004) return;
    const pel = b[B.pelvis]!;
    chestP.set(0, CHEST_Y - SPINE_Y, 0).applyQuaternion(b[B.spine]!.quaternion).add(tb.set(0, SPINE_Y - PELVIS_Y, 0)).applyQuaternion(pel.quaternion).add(pel.position);
    tc.set(SH[0], SH[1] - CHEST_Y, SH[2]).applyQuaternion(chestQ).add(chestP);
    // Straight out from the shoulder, a little across, palm down.
    tq.setFromEuler(eu.set(g.pitch, g.yaw + 0.05, 0, 'YXZ'));
    wR.pos.set(-0.03, -0.045, -0.455).applyQuaternion(tq).add(tc);
    wR.quat.copy(tq).multiply(PALM);
    reachFor(tc, wR, tb.set(0.75, -1, 0.1).applyQuaternion(tq2.setFromAxisAngle(Y, g.yaw)), UPPER, FORE, chestQ, bent);
    b[B.armR]!.quaternion.slerp(bent.upper, w); b[B.foreR]!.quaternion.slerp(bent.fore, w); b[B.handR]!.quaternion.slerp(bent.hand, w);
    b[B.fingR]!.quaternion.slerp(tq.setFromAxisAngle(Z, -1.15), w); b[B.tipR]!.quaternion.slerp(tq.setFromAxisAngle(Z, -1.3), w);
  }

  /** After: puts the gun where it belongs and brings the hands to it. */
  private wield(o: Float32Array, time: number, p: AndroidPose) {
    const gun = this.gun, g = this.grip;
    if (!gun) return;
    const id = gun.arm, two = SMALL_ARM[id].hands === 2, bones = this.bones, pel = bones[B.pelvis]!, at = gun.points, t = p.reload ?? 0;
    const beat = this.phase * TAU;
    // Chest in body axes.
    chestP.set(0, CHEST_Y - SPINE_Y, 0).applyQuaternion(bones[B.spine]!.quaternion).add(tb.set(0, SPINE_Y - PELVIS_Y, 0)).applyQuaternion(pel.quaternion).add(pel.position);
    carry({ id, at, yaw: g.yaw, pitch: g.pitch, aim: g.aim, hip: g.hip, run: g.run, kick: g.kick, reload: t, swing: Math.sin(beat), beat: Math.cos(beat * 2), breath: Math.sin(time * 1.55) }, held);
    // Carried and running poses ride with the hips.
    held.pos.y += (o[C.py]! - this.drop) * (1 - g.raise * 0.35);
    // Slung muzzle down across the pack, or on the thigh.
    if (two) { kept.pos.set(0.085, 0.04, 0.292); kept.quat.setFromRotationMatrix(m4.makeBasis(ta.set(0, 0, 1), tb.set(0.89, -0.455, 0), tc.set(0.455, 0.89, 0))); }
    else setSeat(kept, 0.112, -0.2, 0.01, -Math.PI / 2 - 0.06, 0, 0);
    if (two) { kept.pos.applyQuaternion(chestQ).add(chestP); kept.quat.premultiply(chestQ); }
    else {
      const th = bones[B.thighR]!;
      tq.copy(pel.quaternion).multiply(th.quaternion);
      kept.pos.applyQuaternion(tq).add(ta.copy(th.position).applyQuaternion(pel.quaternion)).add(pel.position);
      kept.quat.premultiply(tq);
    }
    // Hand to holster first, then both come up together.
    const come = smoothstep(0.3, 1, g.drawn), near = smoothstep(0, 0.34, g.drawn);
    now.pos.copy(kept.pos).lerp(held.pos, come);
    now.pos.x += 0.16 * Math.sin(Math.PI * come);
    now.pos.z -= 0.05 * Math.sin(Math.PI * come);
    now.quat.copy(kept.quat).slerp(held.quat, come);
    gun.position.copy(now.pos);
    gun.quaternion.copy(now.quat);
    gun.motion.x = slideBack(g.kick); gun.motion.z = this.drum; gun.motion.w = this.full;
    belt.set(-0.17, 1.0, -0.06).applyQuaternion(tq.copy(pel.quaternion)).setY(1.0 + o[C.py]! - this.drop);
    gun.motion.y = wrists(now, at, t, belt, wR, wL).out;
    if (near <= 0) return;
    const lefty = two ? smoothstep(0.45, 0.95, g.drawn) : Math.max(smoothstep(0.35, 0.9, g.aim * g.drawn), t > 0 ? smoothstep(0, 0.1, t) * (1 - smoothstep(0.92, 1, t)) : 0);
    for (const s of [1, -1] as const) {
      const w = (s > 0 ? near : lefty) * (1 - (s > 0 ? this.waveAmt : 0));
      if (w < 0.002) continue;
      const k = s > 0 ? B.armR : B.armL, wrist = s > 0 ? wR : wL;
      tc.set(s * SH[0], SH[1] - CHEST_Y, SH[2]).applyQuaternion(chestQ).add(chestP);
      if (s < 0 && t === 0) shorten(tc, wrist.pos, now, (UPPER + FORE) * 0.985);
      // Elbows hang, a little out.
      tb.set(s * 0.55, -1, 0.28).applyQuaternion(tq.setFromAxisAngle(Y, g.yaw * g.raise));
      reachFor(tc, wrist, tb, UPPER, FORE, chestQ, bent);
      bones[k]!.quaternion.slerp(bent.upper, w);
      bones[k + 1]!.quaternion.slerp(bent.fore, w);
      bones[k + 2]!.quaternion.slerp(bent.hand, w);
      const open = s < 0 && t > 0 ? 0.55 : s > 0 ? 1.08 : two ? 0.95 : 1.05;
      bones[k + 3]!.quaternion.slerp(tq.setFromAxisAngle(Z, -s * open), w);
      bones[k + 4]!.quaternion.slerp(tq.setFromAxisAngle(Z, -s * open * 1.15), w);
    }
  }

  /** Turns the mixed channels into bones: spine from hips up, legs by reaching for their ankles. */
  private solve(o: Float32Array, p: AndroidPose, dt: number) {
    const b = this.bones, wet = this.wSwim;
    const pel = b[B.pelvis]!;
    // Sit low enough that planted feet can reach.
    let need = 0;
    if (wet < 0.5 && this.wGround > 0.3) {
      for (const L of [C.legR, C.legL]) {
        if (o[L + 1]! > ANKLE + 0.1 + Math.abs(this.slopeX) * 0.2 + Math.abs(this.slopeZ) * 0.5) continue;
        const s = L === C.legR ? 1 : -1, hx = o[C.px]! + s * HIP_X * Math.cos(o[C.pYaw]!) - o[L]!, hz = o[C.pz]! - s * HIP_X * Math.sin(o[C.pYaw]!) - o[L + 2]!;
        const reach = (THIGH + SHIN) * 0.994, flat = Math.min(hx * hx + hz * hz, reach * reach * 0.6);
        need = Math.max(need, HIP_Y + o[C.py]! - o[L + 1]! - Math.sqrt(reach * reach - flat));
      }
    }
    this.drop += (Math.min(need, 0.3) * this.wGround - this.drop) * damp(28, dt);
    pel.position.set(o[C.px]!, PELVIS_Y + o[C.py]! - this.drop, o[C.pz]!);
    pel.quaternion.setFromEuler(eu.set(o[C.pPitch]!, o[C.pYaw]!, o[C.pRoll]!, 'YXZ'));

    // Head look, shared down the spine; the eyes and head stay level while the body works.
    const calm = 1 - 0.35 * wet;
    this.lookY += (clamp(p.lookYaw, -1.35, 1.35) + this.gaze.hx * calm - this.lookY) * damp(11, dt);
    this.lookP += (clamp(p.lookPitch, -0.9, 0.85) + this.gaze.hy * calm - this.lookP) * damp(11, dt);
    b[B.spine]!.quaternion.setFromEuler(eu.set(o[C.sPitch]! * 0.5, (o[C.sYaw]! + this.lookY * 0.16) * 0.45, o[C.sRoll]! * 0.5, 'YXZ'));
    b[B.chest]!.quaternion.setFromEuler(eu.set(o[C.sPitch]! * 0.5 + this.lookP * 0.08, (o[C.sYaw]! + this.lookY * 0.16) * 0.55, o[C.sRoll]! * 0.5, 'YXZ'));
    chestQ.copy(pel.quaternion).multiply(b[B.spine]!.quaternion).multiply(b[B.chest]!.quaternion);
    headQ.setFromEuler(eu.set(this.lookP + o[C.hPitch]!, this.lookY + o[C.hYaw]!, o[C.hRoll]!, 'YXZ'));
    tq.copy(chestQ).invert().multiply(headQ);
    // A neck only goes so far.
    const ang = 2 * Math.acos(Math.min(1, Math.abs(tq.w)));
    if (ang > 1.25) tq.slerp(idQ, 1 - 1.25 / ang);
    b[B.neck]!.quaternion.copy(idQ).slerp(tq, 0.42);
    b[B.head]!.quaternion.copy(b[B.neck]!.quaternion).invert().multiply(tq);

    for (const s of [1, -1]) {
      const A = s > 0 ? C.armR : C.armL, a = s > 0 ? B.armR : B.armL;
      b[a]!.quaternion.setFromEuler(eu.set(o[A]!, s * o[A + 2]!, s * o[A + 1]!, 'ZXY'));
      b[a + 1]!.quaternion.setFromAxisAngle(X, Math.max(0.02, o[A + 3]!));
      b[a + 2]!.quaternion.setFromEuler(eu.set(o[A + 4]!, 0, s * o[A + 5]!, 'ZXY'));
      b[a + 3]!.quaternion.setFromAxisAngle(Z, -s * o[A + 6]! * 1.15);
      b[a + 4]!.quaternion.setFromAxisAngle(Z, -s * o[A + 6]! * 1.25);
    }
    tq.copy(pel.quaternion).invert();
    for (const s of [1, -1]) {
      const L = s > 0 ? C.legR : C.legL, l = s > 0 ? B.thighR : B.thighL;
      // Ankle seen from the hip, in the pelvis frame.
      ta.set(o[L]!, o[L + 1]!, o[L + 2]!).sub(pel.position).applyQuaternion(tq);
      ta.x -= s * HIP_X;
      ta.y -= HIP_Y - PELVIS_Y;
      const len = clamp(ta.length(), 0.25, (THIGH + SHIN) * 0.998);
      ta.normalize();
      const ca = (THIGH * THIGH + len * len - SHIN * SHIN) / (2 * THIGH * len), alpha = Math.acos(clamp(ca, -1, 1));
      const ck = (THIGH * THIGH + SHIN * SHIN - len * len) / (2 * THIGH * SHIN), knee = Math.PI - Math.acos(clamp(ck, -1, 1));
      // Knees point where the toes do, or out when asked.
      const yaw = (o[L + 4]! - o[C.pYaw]!) * 0.6 - o[L + 5]!;
      tb.set(-Math.sin(yaw), 0.0, -Math.cos(yaw));
      tc.copy(ta).cross(tb).normalize(); // hinge axis: bends the knee forwards
      tb.copy(ta).applyAxisAngle(tc, alpha).negate(); // thigh's own up
      td.copy(tc).cross(tb);
      b[l]!.quaternion.setFromRotationMatrix(m4.makeBasis(tc, tb, td));
      b[l + 1]!.quaternion.setFromAxisAngle(X, -knee);
      // Sole follows the ground tilt while it is near the ground.
      const flat = this.wGround * (1 - wet) * smoothstep(0.35, 0.05, o[L + 1]! - ANKLE);
      tq2.copy(tq).multiply(tilt.setFromUnitVectors(Y, tb.set(-this.slopeX * flat, 1, -this.slopeZ * flat).normalize())).multiply(tq3.setFromEuler(eu.set(-o[L + 3]!, o[L + 4]!, 0, 'YXZ')));
      tq3.copy(b[l]!.quaternion).multiply(b[l + 1]!.quaternion).invert();
      b[l + 2]!.quaternion.copy(tq3).multiply(tq2);
      b[l + 3]!.quaternion.setFromAxisAngle(X, o[L + 6]!);
    }
  }

  /** Scarf tail: four damped pendulums in a wind made of our own speed. */
  private wind(dt: number, time: number, p: AndroidPose) {
    const q = tq.copy(chestQ).invert(), run = this.spd, up = clamp(-p.vy * (p.grounded ? 0 : 1), -9, 14);
    const steps = dt > 0.034 ? 2 : 1, h = dt / steps;
    for (let i = 0; i < TAILS; i++) {
      const t = this.tail[i]!, k = i / (TAILS - 1), f = 5 + run * 0.9;
      const blow = Math.atan2(run * 0.23 * Math.max(0.15, this.dirZ) + 0.05, Math.max(0.12, 1 - up * 0.13));
      const flap = (0.03 + Math.min(0.24, run * 0.03 + Math.abs(up) * 0.02)) * (0.4 + k);
      const ta0 = Math.min(blow, 2.3) * (0.72 + 0.34 * k) + 0.1 + flap * Math.sin(time * f - i * 1.15), tb0 = -this.dirX * run * 0.03 - this.turn * 0.09 * (1 + k) + flap * 0.8 * Math.sin(time * f * 0.71 - i * 1.4 + 1);
      for (let j = 0; j < steps; j++) {
        const st = lerp(130, 60, k), dm = lerp(15, 9, k);
        t.va += ((ta0 - t.a) * st - t.va * dm) * h;
        t.vb += ((tb0 - t.b) * st - t.vb * dm) * h;
        t.a += t.va * h;
        t.b += t.vb * h;
      }
      // Rest against the back, never through it.
      if (t.a < 0.06) { t.a = 0.06; t.va = Math.max(0, t.va); }
      const bone = this.bones[B.tail + i]!;
      if (i === 0) bone.quaternion.setFromEuler(eu.set(-t.a, 0, t.b, 'ZXY')).premultiply(q);
      else { const o = this.tail[i - 1]!; bone.quaternion.setFromEuler(eu.set(o.a - t.a, 0, t.b - o.b, 'ZXY')); }
    }
    if (this.wSwim > 0.5) return;
    // Keep it off the pack when the chest leans under it.
    const lim = 0.02;
    const first = this.bones[B.tail]!;
    tb.set(0, -1, 0).applyQuaternion(first.quaternion);
    if (tb.z < lim) { eu.setFromQuaternion(first.quaternion, 'ZXY'); eu.x = -0.03; first.quaternion.setFromEuler(eu); }
  }

  private face(dt: number, time: number, p: AndroidPose) {
    const g = this.gaze, r = this.rng, busy = smoothstep(0.5, 4, this.spd);
    g.next -= dt;
    if (g.next <= 0) {
      g.next = r.range(0.7, 3.6) * (1 + busy);
      const home = r.chance(0.4 + 0.4 * busy);
      g.tx = home ? 0 : r.range(-1, 1);
      g.ty = home ? 0 : r.range(-0.5, 0.6);
      // Big glances take the head along, once we have stood about for a while.
      const far = !home && this.still > 2 && r.chance(0.55) ? 1 : 0;
      g.hx = -g.tx * 0.42 * far;
      g.hy = g.ty * 0.16 * far;
      if (r.chance(0.3)) this.nextBlink = 0;
    }
    if (this.waveAmt > 0.3 || this.readAmt > 0.3) g.tx = g.ty = g.hx = g.hy = 0;
    const lead = clamp(-(p.lookYaw - this.lookY) * 2.2, -1, 1);
    g.x += (clamp(g.tx + lead, -1, 1) - g.x) * damp(26, dt);
    g.y += (clamp(g.ty + (p.lookPitch - this.lookP) * 1.5, -1, 1) - g.y) * damp(26, dt);
    this.nextBlink -= dt;
    if (this.nextBlink <= 0) {
      this.blink = 1;
      this.nextBlink = r.chance(0.16) ? 0.22 : r.range(1.8, 5.6);
    }
    this.blink = Math.max(0, this.blink - dt * 6.2);
    const shut = Math.sin(Math.PI * Math.min(1, this.blink));
    // Squint when the sun is in our face.
    const n = this.world.nearest;
    let glare = 0;
    if (n) {
      tb.set(0, 0, -1).applyQuaternion(headQ).applyQuaternion(this.group.quaternion);
      ta.copy(this.group.position).add(this.world.camPos).sub(n.pos).normalize();
      glare = smoothstep(0.25, 0.85, tb.dot(n.sunDir)) * smoothstep(-0.02, 0.08, ta.dot(n.sunDir));
    }
    const happy = this.waveAmt, wide = smoothstep(-6, -14, p.vy) * (p.grounded ? 0 : 0.18);
    const lid = this.u.uLids.value, open = Math.max(0.28, (1 - 0.5 * glare) * (1 - 0.66 * happy)) * (1 + wide) * (0.96 + 0.04 * Math.sin(time * 0.8));
    this.open += (open - this.open) * damp(8, dt);
    const e = this.u.uEye.value;
    e.set(g.x * 0.0085, g.y * 0.0065 - 0.002 * glare, 0, 2.9 + glare * 2.2);
    lid.y += (happy * 0.9 - lid.y) * damp(8, dt);
    lid.x = this.open * (1 - shut * 0.96);
    if (this.modelled) this.eyes(shut, happy, glare, time);
  }
  private open = 1;
  /** The modelled face: balls that turn and lids that slide over them. */
  private eyes(shut: number, happy: number, glare: number, time: number) {
    const g = this.gaze, u = this.u, b = this.bones, x = g.x * 0.3, y = g.y * 0.24;
    // One brow goes up when something is worth a look.
    const quiz = smoothstep(0.35, 0.8, Math.abs(g.tx)) * smoothstep(1, 3, this.still) * (1 - happy);
    this.quiz += (quiz - this.quiz) * 0.12;
    const up = lerp(0.54 - 0.24 * glare + (this.open > 1 ? 0.2 : 0), 0.42, happy) + y * 0.55, low = lerp(0.66 - 0.26 * glare, 0.16, happy) - y * 0.35;
    for (const k of [0, 1]) {
      const s = k ? -1 : 1, cock = this.quiz * s * Math.sign(g.tx || 1) * 0.16, U = lerp(up + cock, -0.16, shut), D = lerp(low - Math.min(0, cock) * 0.4, 0.2, shut);
      // Lids tip in towards the middle when happy, and a little outwards at rest: nobody likes to be glared at.
      b[LID + k * 2]!.quaternion.setFromEuler(eu.set(U - 0.66, 0, -s * (0.05 + 0.03 * Math.sin(time * 0.4)), 'YXZ'));
      b[LID + k * 2 + 1]!.quaternion.setFromEuler(eu.set(0.78 - D, 0, -s * 0.07 * happy, 'YXZ'));
      if (!k) u.uLids.value.set(U, saturate((U + D) / 0.9)); // y: how open, and so how much light gets out
    }
    u.uEye.value.set(x, y, 1 - 0.25 * glare + 0.12 * this.quiz, 1 + glare * 0.8);
  }
  private quiz = 0;

  private effects(dt: number, time: number, p: AndroidPose) {
    const u = this.u, w = this.world, g = this.group;
    const eye = clamp(0.36 / Math.max(w.pipe.exposure, 0.05), 0.2, 1.4);
    u.uGain.value = eye;
    u.uFill.value = 0.075 * eye;
    const j = p.jet ? 1 : 0;
    u.uJet.value += (j - u.uJet.value) * damp(j ? 18 : 7, dt);
    this.flameU.uPow.value = u.uJet.value * (0.9 + 0.1 * Math.sin(time * 53) * Math.sin(time * 31));
    this.flameU.uTime.value = time % 100;
    const n = w.nearest;
    if (n) {
      const s = n.def.palette.sand, k = n.def.palette.rock;
      u.uDust.value.setRGB(lerp(s[0], k[0], 0.4), lerp(s[1], k[1], 0.4), lerp(s[2], k[2], 0.4));
      const wet = p.swim ? 0 : 0.55;
      u.uDusty.value += (wet - u.uDusty.value) * damp(p.swim ? 1.5 : 0.02, dt);
    }
    this.fx.position.copy(g.position);
    this.fx.quaternion.copy(g.quaternion);
    this.fx.scale.copy(g.scale);
    this.bones[0]!.updateWorldMatrix(true, true); this.worn?.update(dt, time, this.spd);
    m4.copy(g.matrixWorld).invert();
    const chest = this.bones[B.chest]!, on = u.uJet.value > 0.02;
    m5.multiplyMatrices(m4, chest.matrixWorld);
    for (const f of this.flames) {
      f.visible = on;
      if (!on) continue;
      f.position.copy(f.userData.at as THREE.Vector3).setY(1.085 - CHEST_Y).applyMatrix4(m5);
      f.quaternion.setFromRotationMatrix(m5);
    }
    this.contact.visible = this.wGround > 0.05 && this.wSwim < 0.5;
    this.bodyShade.value = this.wGround;
    [B.footR, B.footL].forEach((i, k) => {
      ta.set(0, -ANKLE, -0.045).applyMatrix4(m5.multiplyMatrices(m4, this.bones[i]!.matrixWorld));
      this.feet.value[k]!.set(ta.x, ta.y, ta.z, 0);
    });
  }

  dispose() {
    this.dead = true;
    this.gun?.dispose(); this.wrist.dispose(); this.worn?.dispose();
    this.world.scene.remove(this.group);
    this.world.fx.remove(this.fx);
    for (const t of this.trash) t.dispose();
  }
}

const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
const ta = new THREE.Vector3(), tb = new THREE.Vector3(), tc = new THREE.Vector3(), td = new THREE.Vector3();
/** Limbs hang along -Y: this lays one along -Z with the back of the hand up. */
export const PALM = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(1, 0, 0)));
const tq = new THREE.Quaternion(), tq2 = new THREE.Quaternion(), tq3 = new THREE.Quaternion(), tilt = new THREE.Quaternion(), idQ = new THREE.Quaternion(), chestQ = new THREE.Quaternion(), headQ = new THREE.Quaternion();
const m4 = new THREE.Matrix4(), m5 = new THREE.Matrix4(), eu = new THREE.Euler();
const held = seat(), kept = seat(), now = seat(), wR = seat(), wL = seat(), bent = elbow(), chestP = new THREE.Vector3(), belt = new THREE.Vector3();

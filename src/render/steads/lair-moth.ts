import { clamp, mixRgb, saturate, smoothstep, type Rgb } from '../../core/math';
import type { P3 } from '../life-mesh';
import type { GiantHide, GiantShape, Part } from './lair-body';
import { chain } from './lair-hide';

/** A moth, sixty metres from tip to tip, in fur, with somebody looking at you out of each wing. */
export const SIZE = 8, AB = 1, HEAD = 4, FORE = 5, HIND = 9, HORN = 11, LEG = 13;
export const HIPS: readonly P3[] = [[0.3, 0.95, 0.5], [-0.3, 0.95, 0.5], [0.36, 0.92, 0.1], [-0.36, 0.92, 0.1], [0.32, 0.95, -0.3], [-0.32, 0.95, -0.3]], TOES: readonly P3[] = [[0.95, 0, 1.15], [-0.95, 0, 1.15], [1.35, 0, 0.15], [-1.35, 0, 0.15], [1.05, 0, -0.95], [-1.05, 0, -0.95]];
const KNEE = HIPS.map((h, i): P3 => [h[0] + (TOES[i]![0] - h[0]) * 0.55, 1.15, h[2] + (TOES[i]![2] - h[2]) * 0.55]);
export const ROOT: P3 = [0.34, 1.42, 0.3], ROOT2: P3 = [0.32, 1.34, -0.15], MID: P3 = [2.1, 1.42, 0.75], TIP: P3 = [4.1, 1.42, 1.0], TIP2: P3 = [2.5, 1.34, -1.7];
const fore = (u: number, v: number): P3 => { const x = 0.3 + 3.9 * u, lead = 0.42 + 1.15 * Math.pow(u, 0.75) - 0.75 * u ** 4, c = (0.5 + 1.75 * Math.sin(Math.PI * (0.1 + 0.72 * u))) * (1 - 0.75 * u ** 7); return [x - 0.25 * v * u, 1.42 + 0.1 * Math.sin(v * 3.1) * (1 - u), lead - c * v * (1 + 0.035 * Math.sin(u * 34))]; };
const hind = (u: number, v: number): P3 => { const a = -0.18 + 1.75 * v, r = (0.25 + 2.75 * u) * (0.72 + 0.34 * Math.sin(v * 2.7 + 0.1)) * (u > 0.9 ? 1 + 0.05 * Math.sin(v * 40) : 1); return [0.28 + Math.cos(a) * r, 1.34 - 0.04 * u, -0.1 - Math.sin(a) * r]; };
export function mothShape(hide: GiantHide): GiantShape {
  const dark: Rgb = mixRgb(hide.b, [0.02, 0.02, 0.03], 0.55), pale: Rgb = mixRgb(hide.belly, [0.75, 0.68, 0.55], 0.5), g = hide.glow;
  const wing = (u: number, v: number, eu: number, ev: number, ex: number, ey: number, lines: number) => {
    const d = Math.hypot((u - eu) * ex, (v - ev) * ey), edge = smoothstep(0.84, 0.95, Math.max(u, v * 0.98)), vein = Math.pow(Math.abs(Math.sin((v * 7 + u * 0.8) * Math.PI)), 14), band = smoothstep(0.1, 0.5, Math.sin((u * lines + Math.sin(v * 5) * 0.12) * 6.28)); let c = mixRgb(hide.a, pale, 0.25 + 0.5 * band); c = mixRgb(c, dark, 0.8 * edge + 0.25 * vein); let glow = 0;
    if (d < 0.62) c = mixRgb(c, dark, smoothstep(0.62, 0.52, d)); if (d < 0.5) c = mixRgb(c, pale, smoothstep(0.5, 0.45, d)); if (d < 0.38) { c = mixRgb(c, g, smoothstep(0.38, 0.34, d)); glow = 0.9 * smoothstep(0.38, 0.33, d); } if (d < 0.19) { c = mixRgb(c, [0.01, 0.01, 0.015], smoothstep(0.19, 0.16, d)); glow *= 1 - smoothstep(0.19, 0.16, d); }
    if (edge > 0.5) glow = Math.max(glow, 0.5 * Math.pow(Math.abs(Math.sin((u > v ? v : u) * 30)), 10)); return { c, glow, thin: 0.35, gloss: 0.25, grain: 0.15, skin: 0 };
  };
  return {
    size: SIZE, cell: 0.05, hide: { ...hide, fur: 1, lies: 0.12 }, lod: 260,
    bones: [{ a: [0, 1.15, 0], b: [0, 1.15, 1] }, ...chain(3, (t) => [0, 1.05 - 0.25 * t, -0.45 - 2.0 * t]), { a: [0, 1.15, 0.7], b: [0, 1.1, 1.3] }, ...[1, -1].flatMap((s) => [{ a: [s * ROOT[0], ROOT[1], ROOT[2]] as P3, b: [s * MID[0], MID[1], MID[2]] as P3 }, { a: [s * MID[0], MID[1], MID[2]] as P3, b: [s * TIP[0], TIP[1], TIP[2]] as P3 }]), ...[1, -1].map((s) => ({ a: [s * ROOT2[0], ROOT2[1], ROOT2[2]] as P3, b: [s * TIP2[0], TIP2[1], TIP2[2]] as P3 })), ...[1, -1].map((s) => ({ a: [s * 0.14, 1.36, 1.02] as P3, b: [s * 0.7, 1.75, 1.75] as P3 })), ...HIPS.flatMap((h, i) => [{ a: h, b: KNEE[i]! }, { a: KNEE[i]!, b: TOES[i]! }])],
    build(c) {
      c.egg(0, [0, 1.18, 0.1], [0.52, 0.48, 0.7], { k: 0.14 }).egg(0, [0, 1.35, 0.45], [0.5, 0.34, 0.34], { k: 0.14, c: pale, skin: 0.3 });
      for (let i = 0; i < 6; i++) { const t = i / 5.2, z = -0.5 - 2.0 * t, w = 0.5 * (1 - 0.62 * t * t); c.egg(AB + Math.min(2, Math.floor(t * 3)), [0, 1.03 - 0.25 * t, z], [w, w * 0.92, 0.3], { k: 0.07, ...(i % 2 ? { c: mixRgb(hide.b, pale, 0.3), skin: 0.4 } : {}) }); }
      c.egg(AB + 1, [0, 0.66, -1.2], [0.2, 0.12, 0.42], { k: 0.08, glow: -1, c: [0.4, 0.22, 0.14] });
      c.egg(HEAD, [0, 1.14, 1.0], [0.31, 0.3, 0.32], { k: 0.1 }).tube(HEAD, [[0, 0.98, 1.24], [0, 0.7, 1.46], [0, 0.62, 1.24], [0, 0.78, 1.2]], [0.05, 0.04, 0.03, 0.02], { c: dark, sides: 7, gloss: 0.5 });
      c.both((s) => { c.ball(HEAD, [s * 0.25, 1.17, 1.12], [0.17, 0.2, 0.19], { c: [0.015, 0.012, 0.02], gloss: 0.95, glow: 0.05 }, 18); c.cone(HEAD, [s * 0.1, 0.98, 1.2], [s * 0.13, 0.84, 1.42], 0.07, 0.03, { c: pale, grain: 0.4 }, 8); c.egg(HEAD, [s * 0.12, 1.1, 1.24], [0.1, 0.1, 0.08], { k: 0.05, c: pale }); });
      c.both((s, i) => {
        const F = FORE + i * 2;
        c.sheet(40, 18, (u, v, o) => { const p = fore(u, v); o.set(s * p[0], p[1], p[2]); }, (u) => [F, F + 1, smoothstep(0.34, 0.62, u)], (u, v) => wing(u, v, 0.6, 0.46, 3.3, 1.9, 3.2)); c.sheet(28, 18, (u, v, o) => { const p = hind(u, v); o.set(s * p[0], p[1], p[2]); }, HIND + i, (u, v) => wing(u, v, 0.66, 0.5, 2.5, 2.6, 2.1));
        c.tube([F, F + 1], [[s * 0.3, 1.43, 0.42], [s * 2.1, 1.45, 1.3], [s * 4.05, 1.43, 0.86]], [0.1, 0.055, 0.015], { c: hide.a, skin: 0.5, sides: 7, sub: 6 });
        const H = HORN + i, a: P3 = [s * 0.14, 1.36, 1.02], b: P3 = [s * 0.7, 1.75, 1.75]; c.tube(H, [a, [s * 0.36, 1.68, 1.4], b], [0.035, 0.025, 0.01], { c: pale, sides: 5 });
        c.sheet(c.far ? 4 : 26, 2, (u, v, o) => { const q = 0.1 + 0.9 * u, w = (v - 0.5) * 0.55 * Math.sin(Math.PI * Math.min(1, q * 0.95)) * (c.far ? 1 : 0.55 + 0.45 * ((u * 26) % 2 > 0.99 ? 1 : 0)), t = 1 - q; o.set(s * (a[0] * t * t + 2 * 0.36 * t * q + 0.7 * q * q) + s * w * 0.75, a[1] * t * t + 2 * 1.72 * t * q + b[1] * q * q, a[2] * t * t + 2 * 1.42 * t * q + b[2] * q * q - w * 0.6); }, H, { c: pale, thin: 0.3 });
      });
      HIPS.forEach((h, i) => { const b = LEG + i * 2, k = KNEE[i]!, t = TOES[i]!; c.limb(b, h, k, 0.15, 0.09, { k: 0.07 }).limb(b + 1, k, [t[0], 0.06, t[2]], 0.08, 0.045, { k: 0.04, c: dark }); for (const s of [-1, 1]) c.cone(b + 1, [t[0], 0.06, t[2]], [t[0] * 1.06 + s * 0.08, 0, t[2] * 1.1 + 0.06], 0.04, 0.008, { c: dark, gloss: 0.5 }, 6); });
      // A ruff, which is the last thing one sees of it in the dark.
      const N = c.far ? 0 : 26; for (let i = 0; i < N; i++) { const a = (i / N) * 6.283, x = Math.sin(a), y = Math.cos(a); c.leaf(0, [x * 0.33, 1.22 + y * 0.32, 0.62], [x * 0.8, y * 0.8, 0.5], [0, 0, 1], 0.42, 0.17, { c: i % 2 ? pale : mixRgb(pale, hide.a, 0.4), cup: 0.3, bend: -0.15, grain: 0.3 }); }
    },
  };
}
export const mothParts: Part[] = [
  { bone: 0, a: [0, 1.2, 0.4], b: [0, 1.15, -0.3], r: 0.52, soft: 0.5 }, { bone: HEAD, a: [0, 1.14, 0.95], b: [0, 1.1, 1.15], r: 0.34, soft: 1.5, id: 'head' }, { bone: AB, a: [0, 1, -0.5], b: [0, 0.95, -1.1], r: 0.46, soft: 0.7, id: 'tail' }, { bone: AB + 1, a: [0, 0.85, -1.1], b: [0, 0.8, -1.5], r: 0.42, soft: 2.1, id: 'tail' }, { bone: AB + 2, a: [0, 0.8, -1.7], b: [0, 0.78, -2.3], r: 0.3, soft: 0.8, id: 'tail' },
  ...[1, -1].flatMap((s, i): Part[] => [{ bone: FORE + i * 2, a: [s * 0.7, 1.42, 0.3], b: [s * 1.9, 1.42, 0.3], r: 0.35, soft: 0.25, thin: true, id: 'wing' }, { bone: FORE + 1 + i * 2, a: [s * 2.3, 1.42, 0.2], b: [s * 3.6, 1.42, 0.6], r: 0.35, soft: 0.25, thin: true, id: 'wing' }]),
  ...HIPS.map((_, i): Part => ({ bone: LEG + 1 + i * 2, a: KNEE[i]!, b: TOES[i]!, r: 0.09, soft: 0.3, id: `leg${i}` })),
];
export { clamp, saturate };

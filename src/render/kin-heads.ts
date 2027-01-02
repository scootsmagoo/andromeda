import { smoothstep } from '../core/math';
import { bone, egg, sdfMesh, smin, type Sdf } from './life-mesh';
import { Clay, PART, v, type Hold, type Touch, type V3 } from './kin-clay';
import type { PeopleId } from '../universe/peoples';

/**
 * Heads of the peoples, round the joint they turn on: face to -z, metres, about the size of anybody's. Bone and flesh are grown
 * from distance fields; feathers, leaves, horns and eyes are put on after. `who` bits 1 2 4 8 are four sorts of each people.
 */
const CELL = [0.0088, 0.017, 0.034];
const box = (x: number, y: number, z: number, a: number, b: number, c: number, r: number) => { const p = Math.abs(x) - a + r, q = Math.abs(y) - b + r, s = Math.abs(z) - c + r; return Math.hypot(Math.max(p, 0), Math.max(q, 0), Math.max(s, 0)) + Math.min(Math.max(p, q, s), 0) - r; };
const smax = (a: number, b: number, k: number) => -smin(-a, -b, k);
/** The skull goes with the head, and what is under the chin half with the neck. */
const NAPE = (_x: number, y: number): Hold => { const t = smoothstep(-0.02, -0.11, y); return t > 0 ? [[4, 1 - t], [3, t]] : [[4, 1]]; };
function* flesh(c: Clay, f: Sdf, lo: V3, hi: V3, jaw: (x: number, y: number, z: number) => number, part: number = PART.hide, on: Touch['on'] = NAPE): Generator<void, void> {
  const s = CELL[c.lod]!; c.mesh(yield* sdfMesh({ sdf: f, min: lo, max: hi, cell: [s, s, s] }), { part, on, talk: jaw });
}
const H = (part: number, o: Partial<Touch> = {}): Touch => ({ part, on: 4, ...o });
/** Something that comes to a point, fuller in the middle. */
const quill = (w: number, top = 0.55) => (t: number) => w * (t < top ? 0.35 + 0.65 * Math.sin((t / top) * Math.PI * 0.5) : Math.sqrt(Math.max(0, 1 - ((t - top) / (1 - top)) ** 2)));
const LEAF = (w: number) => (t: number) => w * Math.sin(Math.PI * Math.min(1, t * 0.92 + 0.08) ** 0.75);

function* veshi(c: Clay) {
  yield* flesh(c, (x, y, z) => {
    let d = smin(egg(x, y - 0.05, z - 0.0, 0.07, 0.07, 0.09), bone(x, y, z, [0, 0.07, 0.03], [0, 0.045, 0.15], 0.058, 0.022), 0.05); const ax = Math.abs(x);
    d = smin(d, egg(x, y - 0.0, z + 0.062, 0.056, 0.036, 0.062), 0.045);
    d = smin(d, egg(x, y + 0.036, z + 0.045, 0.045, 0.022, 0.062), 0.028);
    d = smin(d, egg(ax - 0.052, y - 0.052, z + 0.042, 0.03, 0.03, 0.034), 0.022);
    d = smax(d, -egg(ax - 0.011, y - 0.016, z + 0.128, 0.0045, 0.0055, 0.009), 0.006);
    return smin(d, bone(x, y, z, [0, -0.13, 0.03], [0, 0.0, 0.025], 0.05, 0.05), 0.04);
  }, [-0.11, -0.15, -0.15], [0.11, 0.14, 0.2], (_x, y, z) => smoothstep(-0.014, -0.034, y) * smoothstep(0.02, -0.05, z));
  c.both((s) => {
    c.eye([s * 0.062, 0.055, -0.052], 0.026, [s * 0.86, 0.16, -0.55], 4, { n: 18, flat: 0.85 });
    // Gills: three stalks a side, each with its fringe.
    for (let i = 0; i < 3; i++) {
      const root: V3 = [s * 0.052, -0.012 - i * 0.02 + 0.028, 0.052 + i * 0.006], out = v.unit([s * (0.9 - i * 0.1), 0.62 - i * 0.55, 0.62]), L = 0.125 - i * 0.012, tip = v.add(v.add(root, out, L), [0, 0.03 - i * 0.012, 0.02]);
      const mid = v.add(root, out, L * 0.55), T = H(PART.second, { sway: (t) => 0.5 * t, who: i === 1 ? 0 : 15 });
      c.tube([root, mid, tip], [0.0085, 0.006, 0.0015], T, { n: 6, smooth: 3 });
      const n = c.few(9, 4); for (let k = 0; k < n; k++) for (const u of [1, -1]) { const t = 0.2 + (0.78 * k) / n, p = t < 0.55 ? v.mix(root, mid, t / 0.55) : v.mix(mid, tip, (t - 0.55) / 0.45), d = v.unit(v.add(v.mul(out, 0.8), v.cross(out, [0, 0, 1]), u * 1.1)); c.leaf(p, d, [0, 0.1, -1], 0.042 * (1.15 - t * 0.7), quill(0.0052 * (c.lod ? 1.8 : 1), 0.4), H(PART.vane, { sway: 0.55 }), { m: 2, n: 1, curl: 0.5 }); }
    }
  });
  // A sail from the brow to the nape: tall, low, notched or none to speak of; and whiskers on those with the least of it.
  const sail = (hi: number, who: number, notch: number) => { const m = c.few(15, 5), rows: V3[][] = [[], [], []]; for (let i = 0; i <= m; i++) { const t = i / m, a = -0.75 + t * 2.75, y = 0.05 + Math.cos(a) * 0.066 - Math.max(0, a - 1) * 0.02, z = Math.sin(a) * (a > 0 ? 0.13 : 0.085) + 0.004, up = v.unit([0, Math.cos(a * 0.8) + 0.25, Math.sin(a * 0.8) + 0.45]), h = hi * Math.sin(Math.PI * Math.min(1, t * 0.95 + 0.05) ** 0.8) * (1 - notch * (i % 2)); rows[0]!.push([0, y - 0.012, z]); rows[1]!.push(v.add([0, y, z], up, h * 0.55)); rows[2]!.push(v.add([0, y, z], up, h)); } c.sheet(rows, H(PART.vane, { who, sway: (t) => t * 0.3 })); };
  sail(0.088, 1, 0.12); sail(0.052, 2, 0.35); sail(0.06, 8, 0); sail(0.026, 4, 0);
  c.both((s) => { c.tube([[s * 0.042, -0.018, -0.1], [s * 0.085, -0.06, -0.115], [s * 0.075, -0.13, -0.095]], [0.0045, 0.0035, 0.001], H(PART.second, { who: 4 | 8, sway: (t) => t * 0.6 }), { n: 5, smooth: 4 }); });
  c.both((s) => c.ball([s * 0.047, -0.004, 0.02], [0.007, 0.011, 0.007], H(PART.metal, { who: 32 | 128 }), { n: 8 }));
}

function* korrum(c: Clay) {
  yield* flesh(c, (x, y, z) => {
    const ax = Math.abs(x); let d = smin(box(x, y - 0.045, z - 0.012, 0.094, 0.07, 0.098, 0.052), egg(x, y - 0.075, z - 0.01, 0.09, 0.055, 0.095), 0.04);
    // The jaw is an anvil, and the brow a lintel.
    d = smin(d, box(x, y + 0.036, z + 0.05, 0.078 - y * 0.1, 0.045, 0.062, 0.026), 0.03);
    d = smin(d, box(x, y - 0.056 + ax * 0.14, z + 0.094, 0.094, 0.02, 0.04, 0.012), 0.012);
    d = smin(d, box(x, y - 0.012, z + 0.112, 0.026 - (y - 0.012) * 0.35, 0.028, 0.02, 0.012), 0.014);
    d = smin(d, egg(ax - 0.066, y - 0.004, z + 0.08, 0.026, 0.022, 0.03), 0.018);
    d = smax(d, -egg(ax - 0.044, y - 0.024, z + 0.116, 0.022, 0.012, 0.022), 0.01);
    d = smin(d, egg(ax - 0.1, y - 0.01, z - 0.012, 0.016, 0.032, 0.02), 0.012);
    return smin(d, bone(x, y, z, [0, -0.12, 0.03], [0, 0.0, 0.015], 0.105, 0.085), 0.05);
  }, [-0.15, -0.13, -0.16], [0.15, 0.17, 0.15], (_x, y, z) => smoothstep(-0.03, -0.05, y) * smoothstep(0.03, -0.04, z));
  c.both((s) => c.eye([s * 0.044, 0.022, -0.096], 0.0165, [s * 0.18, -0.02, -1], 4, { n: 12 }));
  const slab = (p: V3, h: V3, rot: V3, who: number) => c.box(p, h, H(PART.horn, { who }), { rot, bevel: 0.007, taper: 0.4 });
  // Four ways for stone to grow out of a skull: a ridge of slabs, stub horns, a crown of lumps, a plain cap with a plate each side.
  for (let i = 0; i < 5; i++) { const a = -0.6 + i * 0.48; slab([0, 0.06 + Math.cos(a) * 0.075, Math.sin(a) * 0.105 + 0.004], [0.022 - Math.abs(i - 2) * 0.002, 0.034 - Math.abs(i - 1.5) * 0.006, 0.018], [a, 0.08 * (i % 2 ? 1 : -1), 0], 1); }
  c.both((s) => {
    c.tube([[s * 0.068, 0.1, -0.03], [s * 0.125, 0.125, -0.02], [s * 0.155, 0.105, -0.055], [s * 0.15, 0.075, -0.085]], [0.03, 0.025, 0.017, 0.005], H(PART.horn, { who: 2 }), { n: 9, smooth: 3 });
    for (const [x, y, z, r] of [[0.035, 0.125, -0.045, 0.024], [0.07, 0.1, 0.0, 0.026], [0.045, 0.122, 0.045, 0.027], [0.012, 0.14, 0.0, 0.026]] as const) slab([s * x, y, z], [r * 0.75, r * 1.25, r * 0.7], [z * 3, s * 0.7, -s * x * 8], 4);
    slab([s * 0.092, 0.06, 0.012], [0.012, 0.045, 0.055], [0, 0, s * 0.16], 8); slab([s * 0.05, 0.123, 0.0], [0.036, 0.009, 0.072], [0, 0, -s * 0.32], 8);
  });
  // Beards of stone, plaited where they can be, with iron on the ends.
  const beard = (list: readonly (readonly [number, number, number])[], who: number, ring: boolean) => { for (const [x, L, r] of list) { const a: V3 = [x, -0.062, -0.094 + Math.abs(x) * 0.35], b: V3 = [x * 1.05, -0.065 - L * 0.55, -0.112 + Math.abs(x) * 0.3], e: V3 = [x * 0.85, -0.065 - L, -0.1 + Math.abs(x) * 0.3], T = H(PART.horn, { who, talk: 1 }); c.tube([a, b, e], [r, r * 0.9, r * 0.35], T, { n: 7, smooth: c.lod ? 1 : 2 }); if (ring) c.tube([v.mix(b, e, 0.45), v.mix(b, e, 0.75)], [r * 1.05, r * 0.95], H(PART.metal, { who, talk: 1 }), { n: 8 }); } };
  beard([[0, 0.12, 0.021], [0.036, 0.1, 0.018], [-0.036, 0.1, 0.018], [0.064, 0.07, 0.014], [-0.064, 0.07, 0.014]], 16, true); beard([[0.028, 0.085, 0.024], [-0.028, 0.085, 0.024]], 64, true); beard([[0, 0.045, 0.026], [0.045, 0.035, 0.022], [-0.045, 0.035, 0.022]], 128, false);
}

function* ithiri(c: Clay) {
  yield* flesh(c, (x, y, z) => {
    const ax = Math.abs(x); let d = smin(egg(x, y - 0.062, z - 0.004, 0.056, 0.058, 0.07), bone(x, y, z, [0, 0.05, -0.035], [0, 0.022, -0.092], 0.043, 0.02), 0.03);
    d = smin(d, bone(x, y, z, [0, 0.015, -0.03], [0, -0.004, -0.075], 0.032, 0.014), 0.02);
    d = smin(d, bone(ax, y, z, [0.026, 0.088, -0.066], [0.052, 0.082, -0.01], 0.012, 0.012), 0.016);
    return smin(d, bone(x, y, z, [0, -0.13, 0.035], [0, 0.03, 0.012], 0.031, 0.036), 0.035);
  }, [-0.09, -0.15, -0.13], [0.09, 0.14, 0.11], (_x, y, z) => smoothstep(0.012, -0.004, y) * smoothstep(0, -0.05, z));
  // A short hooked beak, the lower half on the jaw.
  c.tube([[0, 0.036, -0.078], [0, 0.034, -0.108], [0, 0.018, -0.136], [0, -0.008, -0.146]], [[0.021, 0.019], [0.018, 0.016], [0.011, 0.011], 0.0015], H(PART.horn), { n: 10, smooth: 3 });
  c.tube([[0, 0.012, -0.07], [0, 0.008, -0.1], [0, 0.0, -0.124]], [[0.017, 0.009], [0.013, 0.007], 0.002], H(PART.horn, { talk: 1 }), { n: 8, smooth: 2 });
  const feather = (root: V3, dir: V3, L: number, w: number, curl: number, who: number, part: number = PART.vane, side: V3 = [1, 0, 0]) => c.leaf(root, dir, side, L, quill(w, 0.72), H(part, { who, sway: (t) => t * t * 0.7 }), { curl, cup: 0.25, m: 6 });
  c.both((s) => {
    c.eye([s * 0.038, 0.06, -0.052], 0.0215, [s * 0.74, 0.05, -0.67], 4, { n: 18 });
    // Down along the cheek, laid back.
    for (let i = 0; i < c.few(5, 2); i++) c.leaf([s * (0.044 + i * 0.002), 0.03 - i * 0.011, -0.03 + i * 0.011], [s * 0.35, -0.35 - i * 0.08, 0.85], [s, 0.2, 0], 0.058, quill(0.012, 0.5), H(PART.vane, { sway: 0.1 }), { curl: -0.3, m: 3, n: 1 });
  });
  // Crests: a fan, one swept back, two plumes, a brush.
  const fan = c.few(9, 5); for (let i = 0; i < fan; i++) { const t = i / (fan - 1); feather([0, 0.112 - Math.max(0, t - 0.5) * 0.05, -0.052 + t * 0.108], [0, Math.cos(-0.35 + t * 1.75), Math.sin(-0.35 + t * 1.75)], 0.15 + 0.085 * Math.sin(Math.PI * (0.2 + t * 0.7)), 0.0235 * (c.lod ? 1.3 : 1), (i % 2 ? 0.16 : -0.16), 1); }
  for (let i = 0; i < c.few(8, 4); i++) { const t = i / 7, s = i % 2 ? 1 : -1; feather([s * 0.014, 0.108 - t * 0.02, -0.03 + t * 0.075], [s * 0.12, 0.62 - t * 0.5, 0.8], 0.24 - t * 0.05, 0.021 * (c.lod ? 1.3 : 1), -0.75, 2, PART.vane, [s * 0.35, 0.9, -0.2]); }
  c.both((s) => { for (let i = 0; i < 3; i++) feather([s * 0.03, 0.105 - i * 0.008, -0.03 + i * 0.022], [s * (0.55 - i * 0.12), 0.85 - i * 0.18, 0.35 + i * 0.18], 0.2 - i * 0.03, 0.02, -0.6, 4, PART.vane, [s * 0.6, 0.6, -0.5]); });
  for (let i = 0; i < c.few(14, 6); i++) { const t = i / 13, s = ((i * 7) % 3) - 1; feather([s * 0.018, 0.112 - Math.max(0, t - 0.6) * 0.06, -0.055 + t * 0.12], [s * 0.3, 1 - t * 0.55, -0.25 + t * 1.1], 0.085 + 0.02 * ((i * 5) % 3), 0.013 * (c.lod ? 1.5 : 1), 0.12 * s, 8); }
  c.both((s) => c.tube([[s * 0.05, 0.012, 0.0], [s * 0.054, -0.012, 0.0], [s * 0.052, -0.045, 0.0]], [0.003, 0.0045, 0.0015], H(PART.metal, { who: 16 | 64, sway: (t) => t * 0.4 }), { n: 6 }));
}

function* tessar(c: Clay) {
  yield* flesh(c, (x, y, z) => {
    const ax = Math.abs(x); let d = smin(egg(x, y - 0.05, z - 0.006, 0.064, 0.058, 0.082), bone(x * 0.86, y * 1.12 - 0.002, z, [0, 0.035, -0.05], [0, 0.012, -0.158], 0.043, 0.027), 0.035);
    d = smin(d, bone(x * 0.86, y * 1.2, z, [0, -0.016, -0.02], [0, -0.028, -0.142], 0.036, 0.021), 0.012);
    d = smin(d, bone(ax, y, z, [0.03, 0.074, -0.09], [0.058, 0.086, 0.0], 0.012, 0.015), 0.014);
    d = smin(d, egg(ax - 0.016, y - 0.036, z + 0.166, 0.011, 0.009, 0.012), 0.01);
    d = smin(d, egg(ax - 0.05, y + 0.012, z + 0.0, 0.026, 0.03, 0.04), 0.025);
    return smin(d, bone(x, y, z, [0, -0.13, 0.035], [0, 0.0, 0.02], 0.054, 0.052), 0.04);
  }, [-0.1, -0.15, -0.2], [0.1, 0.13, 0.12], (_x, y, z) => smoothstep(-0.004, -0.014, y) * smoothstep(0.02, -0.05, z));
  c.both((s) => { c.eye([s * 0.0455, 0.054, -0.062], 0.021, [s * 0.84, 0.18, -0.5], 4, { n: 18, flat: 0.9 }); for (let i = 0; i < c.few(5, 0) && c.lod < 2; i++) c.tube([[s * (0.024 + i * 0.0032), 0.0, -0.176 + i * 0.026], [s * (0.0235 + i * 0.0032), -0.011, -0.178 + i * 0.026]], [0.0036, 0.0006], H(PART.horn, { shade: 0.9 }), { n: 5 }); });
  // The frill: rays with skin between, round from jaw to jaw. Full, or folded; or horns; or a row of spines.
  const frill = (r0: number, r1: number, back: number, who: number, rays: number, a1: number) => {
    const n = rays * (c.lod === 2 ? 1 : 2), rows: V3[][] = [[], [], []], at = (a: number, r: number, z: number): V3 => [Math.sin(a) * r, 0.03 + Math.cos(a) * r * 0.96, 0.035 + z];
    for (let i = 0; i <= n; i++) { const a = -a1 + (2 * a1 * i) / n, k = c.lod === 2 || i % 2 === 0 ? 1 : 0.88, e = 0.86 + 0.14 * Math.cos(a); rows[0]!.push(at(a, r0, -0.012)); rows[1]!.push(at(a, (r0 + r1) * 0.5 * k ** 0.5, back * 0.55)); rows[2]!.push(at(a, r1 * k * e, back)); }
    c.sheet(rows, H(PART.vane, { who, sway: (t) => t * 0.12 }));
    if (c.lod < 2) for (let i = 0; i <= rays; i++) { const a = -a1 + (2 * a1 * i) / rays, e = 0.86 + 0.14 * Math.cos(a); c.tube([at(a, r0, -0.012), at(a, (r0 + r1) * 0.5, back * 0.55), at(a, r1 * e * 1.05, back * 1.03)], [0.0055, 0.0045, 0.001], H(PART.horn, { who, sway: (t) => t * 0.12 }), { n: 5 }); }
  };
  frill(0.05, 0.195, 0.045, 1, 11, 2.35); frill(0.05, 0.14, 0.115, 2, 9, 2.2);
  c.both((s) => {
    c.tube([[s * 0.042, 0.092, 0.02], [s * 0.066, 0.125, 0.065], [s * 0.075, 0.135, 0.13], [s * 0.06, 0.165, 0.18]], [0.019, 0.015, 0.009, 0.0015], H(PART.horn, { who: 4 }), { n: 8, smooth: 3 });
    c.tube([[s * 0.056, 0.035, 0.03], [s * 0.088, 0.03, 0.065], [s * 0.095, 0.02, 0.11]], [0.013, 0.009, 0.001], H(PART.horn, { who: 4 | 8 }), { n: 7, smooth: 2 });
    c.ball([s * 0.03, 0.033, -0.158], [0.006, 0.006, 0.006], H(PART.metal, { who: 32 }), { n: 8 });
  });
  for (let i = 0; i < 7; i++) { const t = i / 6, a = -0.35 + t * 1.75; c.leaf([0, 0.05 + Math.cos(a) * 0.055, Math.sin(a) * 0.085], [0, Math.cos(a) + 0.2, Math.sin(a) + 0.5], [1, 0, 0], 0.075 - Math.abs(t - 0.4) * 0.045, (q) => 0.02 * (1 - q), H(PART.vane, { who: 8 }), { m: 2, curl: -0.1 }); }
}

function* nuumi(c: Clay) {
  yield* flesh(c, (x, y, z) => {
    const ax = Math.abs(x); let d = smin(egg(x, y - 0.066, z - 0.006, 0.086, 0.078, 0.088), egg(x, y - 0.004, z + 0.034, 0.055, 0.048, 0.054), 0.05);
    d = smin(d, egg(x, y - 0.006, z + 0.09, 0.0085, 0.008, 0.012), 0.014);
    d = smin(d, egg(ax - 0.07, y - 0.062, z - 0.008, 0.03, 0.03, 0.026), 0.025);
    d = smax(d, -egg(ax - 0.046, y - 0.045, z + 0.1, 0.034, 0.034, 0.03), 0.016);
    return smin(d, bone(x, y, z, [0, -0.13, 0.03], [0, -0.01, 0.01], 0.034, 0.036), 0.03);
  }, [-0.12, -0.15, -0.12], [0.12, 0.16, 0.11], (_x, y, z) => smoothstep(-0.014, -0.024, y) * smoothstep(0.02, -0.03, z) * 0.7);
  const ear = (s: number, dir: V3, L: number, W: number, who: number, curl: number) => {
    const T = H(PART.hide, { who, sway: (t) => t * t * 0.25 }), f: V3 = [s * 0.25, 0.1, -1], w = (t: number) => W * Math.sin(Math.PI * Math.min(1, 0.16 + t * 0.84) ** 0.85); c.leaf([s * 0.078, 0.068, 0.004], dir, f, L, w, T, { cup: 0.55, curl, m: 8, n: 3 });
    c.leaf([s * 0.084, 0.074, -0.004], dir, f, L * 0.84, (t) => w(t) * 0.72, H(PART.vane, { who, sway: (t) => t * t * 0.25 }), { cup: 0.5, curl, m: 7, n: 2 });
  };
  c.both((s) => {
    c.eye([s * 0.043, 0.045, -0.058], 0.0355, [s * 0.42, 0.03, -0.9], 4, { n: 22, flat: 0.72 });
    ear(s, [s * 0.86, 0.62, 0.22], 0.2, 0.052, 1, 0.25); ear(s, [s * 0.4, 1, 0.16], 0.215, 0.042, 2, -0.18); ear(s, [s * 1, -0.05, 0.3], 0.185, 0.046, 4, -0.5); ear(s, [s * 0.95, 0.35, 0.1], 0.15, 0.066, 8, 0.1);
    c.tube([[s * 0.09, 0.06, -0.012], [s * 0.098, 0.03, -0.014]], [0.0035, 0.005], H(PART.glow, { who: 32 }), { n: 6 });
  });
  // Fine pale hair, cropped, tufted or long.
  const tuft = (n: number, L: number, who: number, back: number) => { for (let i = 0; i < c.few(n, 5); i++) { const a = i * 2.399, r = Math.sqrt(i / n) * 0.062, x = Math.cos(a) * r, z = Math.sin(a) * r * 1.1 + 0.012; c.leaf([x, 0.142 - (r * r) * 7, z], [x * 6, 1 - back * 0.6, 0.2 + back], [0, 0.4, -1], L * (0.75 + ((i * 7) % 5) * 0.1), quill(0.011 * (c.lod ? 1.5 : 1), 0.4), H(PART.second, { who, sway: (t) => t * 0.5 }), { m: 3, n: 1, curl: -0.5 - back }); } };
  tuft(26, 0.052, 1, 0.1); tuft(30, 0.12, 4, 0.9); tuft(12, 0.075, 2, 0.35);
}

function* thessil(c: Clay) {
  yield* flesh(c, (x, y, z) => {
    const ax = Math.abs(x); let d = smin(egg(x, y - 0.055, z + 0.0, 0.062, 0.1, 0.075), bone(x, y, z, [0, 0.02, -0.03], [0, -0.072, -0.05], 0.045, 0.021), 0.035);
    // One long ridge from brow to lip, as if somebody had carved it out of a branch.
    d = smin(d, bone(x, y, z, [0, 0.078, -0.07], [0, 0.0, -0.092], 0.009, 0.0135), 0.018);
    d = smin(d, bone(ax, y, z, [0.008, 0.076, -0.072], [0.056, 0.092, -0.03], 0.0125, 0.01), 0.012);
    d = smax(d, -egg(ax - 0.03, y - 0.05, z + 0.08, 0.021, 0.02, 0.02), 0.012);
    d = smax(d, -egg(ax - 0.05, y + 0.012, z + 0.054, 0.02, 0.036, 0.026), 0.02);
    d = smin(d, bone(ax, y, z, [0.062, 0.03, -0.03], [0.022, -0.05, -0.058], 0.008, 0.006), 0.012);
    d += 0.0022 * Math.sin(Math.atan2(x, -z) * 11 + y * 17) * smoothstep(-0.05, 0.03, z);
    return smin(d, bone(x, y, z, [0, -0.15, 0.03], [0, 0.0, 0.015], 0.043, 0.042), 0.03);
  }, [-0.1, -0.17, -0.13], [0.1, 0.18, 0.11], (_x, y, z) => smoothstep(-0.032, -0.045, y) * smoothstep(0.02, -0.03, z));
  c.both((s) => c.eye([s * 0.0285, 0.05, -0.0585], 0.0135, [s * 0.25, 0, -1], 4, { n: 14, long: 1.5 }));
  const G = H(PART.second, { sway: (t) => 0.3 + 0.4 * t }), leaf = (p: V3, d: V3, L: number, w: number, who: number, f: V3 = [0, 0.7, -0.7], curl = -0.7) => c.leaf(p, d, f, L * (c.lod === 2 ? 1.7 : c.lod ? 1.25 : 1), LEAF(w * (c.lod === 2 ? 1.9 : c.lod ? 1.35 : 1)), { ...G, who }, { m: 3, n: 1, curl, cup: 0.5 });
  // A crown of leaves; fronds that hang; branches with a few leaves left; ferns.
  const N = c.few(95, 22); for (let i = 0; i < N; i++) { const a = i * 2.399, t = (i + 0.5) / N, q = t * 1.55, x = Math.sin(q) * Math.cos(a), z = Math.sin(q) * Math.sin(a), y = Math.cos(q); if (z < -0.55 && y < 0.62) continue; leaf([x * 0.062, 0.075 + y * 0.085, z * 0.076 + 0.006], [x * 1.1, y * 0.9 + 0.25, z * 1.1 + 0.12], 0.075 + ((i * 13) % 7) * 0.006, 0.022, 1, [x * -0.3, 1, z * -0.3 - 0.2]); }
  const F = c.few(34, 14); for (let i = 0; i < F; i++) { const a = -0.62 + (i / F) * (Math.PI + 1.24), x = Math.cos(a), z = Math.sin(a), hi = i % 3; c.leaf([x * 0.05, 0.14 - hi * 0.012, z * 0.062 + 0.006], [x, 0.75 - hi * 0.2, z], [-x * 0.2, 1, -z * 0.2], 0.25 + ((i * 5) % 4) * 0.022 - (z < 0 ? 0.09 : 0), (t) => (c.lod ? 0.017 : 0.0115) * Math.sin(Math.PI * Math.min(1, t * 0.9 + 0.12)), { ...G, who: 2 }, { m: 7, n: 1, curl: -2.35 }); }
  const twig = (p: V3[], r: number[], who: number) => c.tube(p, r, H(PART.hide, { who }), { n: 6, smooth: c.lod ? 1 : 3 });
  c.both((s) => {
    twig([[s * 0.03, 0.12, 0.0], [s * 0.07, 0.2, 0.02], [s * 0.075, 0.27, -0.005], [s * 0.115, 0.33, 0.02]], [0.0145, 0.0105, 0.0075, 0.002], 4); twig([[s * 0.068, 0.2, 0.02], [s * 0.125, 0.235, 0.04], [s * 0.15, 0.285, 0.03]], [0.009, 0.006, 0.0015], 4); twig([[s * 0.074, 0.26, 0.0], [s * 0.04, 0.31, -0.015], [s * 0.045, 0.35, -0.01]], [0.007, 0.004, 0.0015], 4);
    for (const [x, y, z, k] of [[0.115, 0.33, 0.02, 1], [0.15, 0.285, 0.03, 1], [0.045, 0.35, -0.01, 1], [0.1, 0.225, 0.03, 0], [0.074, 0.27, 0.0, 0], [0.13, 0.25, 0.04, 0]] as const) for (let j = 0; j < (c.lod === 2 ? 2 : 4); j++) { const a = j * 1.7 + k + x * 40; leaf([s * x, y, z], [Math.cos(a) * 0.8 + s * 0.3, 0.55, Math.sin(a)], 0.062, 0.019, 4); }
    leaf([s * 0.06, 0.03, 0.01], [s * 0.7, 0.35, 0.7], 0.08, 0.02, 4 | 8);
  });
  for (let i = 0; i < c.few(15, 7); i++) { const a = i * 2.399, r = 0.045 * Math.sqrt(i / 15), x = Math.cos(a), z = Math.sin(a); c.leaf([x * r, 0.15 - r * 0.4, z * r], [x * 0.75, 1, z * 0.75 + 0.15], [-x, 0.6, -z], 0.2 + (i % 3) * 0.025, (t) => (c.lod ? 0.028 : 0.021) * Math.sin(Math.PI * Math.min(1, t * 0.95 + 0.05)) ** 0.7, { ...G, who: 8, part: PART.vane }, { m: 6, curl: -1.5, cup: -0.3 }); }
  // Roots for a beard, moss for eyebrows.
  for (const [x, L, w] of [[0, 0.09, 16], [0.014, 0.07, 16], [-0.014, 0.065, 16], [0.026, 0.045, 16], [-0.026, 0.05, 16]] as const) c.tube([[x, -0.075, -0.052], [x * 1.4, -0.085 - L * 0.5, -0.068], [x * 1.1, -0.085 - L, -0.052]], [0.006, 0.0042, 0.001], H(PART.hide, { who: w, talk: 0.8, sway: (t) => t * 0.25 }), { n: 5, smooth: 2 });
  c.both((s) => { for (let i = 0; i < c.few(4, 2); i++) leaf([s * (0.014 + i * 0.013), 0.09 + i * 0.002, -0.076 + i * 0.012], [s * 0.7, 0.35, -0.3], 0.034, 0.008, 32 | 128, [0, 0.5, -1], 0.3); });
}

function* kyth(c: Clay) {
  yield* flesh(c, (x, y, z) => {
    const ax = Math.abs(x); let d = smin(egg(x, y - 0.066, z - 0.0, 0.07, 0.05, 0.06), bone(x, y, z, [0, 0.045, -0.025], [0, -0.035, -0.07], 0.047, 0.021), 0.035);
    d = smin(d, egg(ax - 0.03, y - 0.006, z + 0.058, 0.018, 0.028, 0.02), 0.012);
    d = smin(d, bone(x, y, z, [0, 0.1, -0.045], [0, 0.03, -0.077], 0.008, 0.01), 0.012);
    return smin(d, bone(x, y, z, [0, -0.13, 0.03], [0, 0.02, 0.012], 0.034, 0.036), 0.02);
  }, [-0.1, -0.15, -0.12], [0.1, 0.14, 0.09], () => 0);
  c.both((s) => {
    // Eyes that see round corners.
    c.eye([s * 0.058, 0.068, -0.024], 0.045, [s * 0.86, 0.16, -0.5], 4, { n: 24, long: 0.78, flat: 0.62 });
    // Mandibles, and the little feelers behind them that never keep still.
    c.tube([[s * 0.02, -0.018, -0.07], [s * 0.036, -0.045, -0.088], [s * 0.028, -0.072, -0.098], [s * 0.006, -0.08, -0.1]], [0.0125, 0.011, 0.0075, 0.0012], H(PART.horn, { talk: 0.9 }), { n: 8, smooth: 3 });
    c.tube([[s * 0.014, -0.04, -0.06], [s * 0.02, -0.075, -0.075], [s * 0.012, -0.1, -0.07]], [0.0045, 0.004, 0.0025], H(PART.second, { talk: 0.6, sway: (t) => t * 0.4 }), { n: 5, smooth: 2 });
    const root: V3 = [s * 0.02, 0.1, -0.048], feel = (p: V3[], r: number[], who: number) => c.tube([root, ...p], r, H(PART.second, { who, sway: (t) => 0.9 * t * t }), { n: 6, smooth: c.lod ? 2 : 4 });
    feel([[s * 0.05, 0.17, -0.06], [s * 0.1, 0.235, -0.1], [s * 0.125, 0.25, -0.19]], [0.0065, 0.005, 0.0042, 0.0025], 1 | 2); c.ball([s * 0.126, 0.249, -0.2], [0.0095, 0.0085, 0.02], H(PART.second, { who: 1, sway: 0.9 }), { n: 8 });
    feel([[s * 0.055, 0.19, -0.02], [s * 0.12, 0.27, 0.06], [s * 0.15, 0.27, 0.17]], [0.0065, 0.005, 0.0036, 0.001], 4 | 8);
    const n = c.few(12, 5); for (let i = 0; i < n; i++) for (const u of [1, -1]) { const t = 0.25 + (0.75 * i) / n, p = v.mix(v.mix([s * 0.055, 0.19, -0.02], [s * 0.12, 0.27, 0.06], Math.min(1, t * 1.6)), [s * 0.15, 0.27, 0.17], Math.max(0, t * 1.6 - 0.6)); c.leaf(p, [u * 0.5 + s * 0.2, 0.55, 0.5], [0, 0.6, -0.8], 0.045 * (1.2 - t * 0.6), quill(0.0042 * (c.lod ? 2 : 1), 0.3), H(PART.vane, { who: 4, sway: 0.9 * t * t }), { m: 2, n: 1 }); }
    c.tube([[s * 0.036, 0.105, 0.0], [s * 0.05, 0.135, 0.012], [s * 0.048, 0.16, 0.0]], [0.012, 0.008, 0.001], H(PART.horn, { who: 2 | 8 }), { n: 7, smooth: 2 });
  });
  for (const [x, y] of [[0, 0.102], [0.011, 0.086], [-0.011, 0.086]] as const) c.ball([x, y, -0.053 - (0.1 - y) * 0.5], [0.0055, 0.0055, 0.0055], H(PART.glow), { n: 8 });
  c.tube([[0, 0.09, -0.062], [0, 0.12, -0.075], [0, 0.155, -0.1]], [0.014, 0.01, 0.001], H(PART.horn, { who: 8 }), { n: 7, smooth: 3 });
}

/** Whatever was to hand, and suited them. No two the same if they can help it: here are four. */
function* unowned(c: Clay) {
  const p = (who: number, part: number = PART.panel, o: Partial<Touch> = {}) => H(part, { who, ...o }), lamp = (x: number, y: number, z: number, r: number, who: number, d: V3 = [0, 0, -1]) => c.eye([x, y, z], r, d, 4, { who, n: 16, flat: 0.45 });
  // A box with a wide dark face and two lights in it.
  c.box([0, 0.06, 0], [0.108, 0.078, 0.082], p(1), { bevel: 0.018 }).box([0, 0.062, -0.079], [0.09, 0.057, 0.008], p(1, PART.dark), { bevel: 0.006 }); c.both((s) => { lamp(s * 0.038, 0.066, -0.085, 0.019, 1); c.tube([[s * 0.106, 0.06, 0.0], [s * 0.128, 0.06, 0.0]], [0.034, 0.028], p(1, PART.dark), { n: 12 }); });
  for (let i = -2; i <= 2; i++) c.box([i * 0.012, 0.026, -0.088], [0.0042, 0.0042, 0.002], p(1, PART.glow, { talk: 0.3 }), { bevel: 0 });
  c.tube([[0.07, 0.13, 0.03], [0.07, 0.205, 0.035]], [0.0035, 0.0025], p(1, PART.metal), { n: 5 }).ball([0.07, 0.21, 0.035], [0.008, 0.008, 0.008], p(1, PART.glow), { n: 8 });
  // A dome with one eye that takes up most of it.
  c.ball([0, 0.052, 0], [0.09, 0.098, 0.09], p(2), { n: 20, cap: 0.58 }).tube([[0, 0.032, 0], [0, 0.0, 0], [0, -0.022, 0]], [0.09, 0.086, 0.06], p(2, PART.dark), { n: 18 }).tube([[0, 0.062, -0.06], [0, 0.062, -0.106], [0, 0.062, -0.11]], [0.05, 0.047, 0.04], p(2, PART.metal), { n: 18 }); lamp(0, 0.062, -0.1, 0.036, 2);
  c.both((s) => c.box([s * 0.088, 0.06, 0.012], [0.012, 0.034, 0.03], p(2, PART.dark), { bevel: 0.005 }));
  // A pair of barrels on a stalk, that can look surprised.
  c.box([0, 0.035, 0.012], [0.036, 0.026, 0.046], p(4, PART.dark), { bevel: 0.008 }); c.both((s) => { c.tube([[s * 0.047, 0.075, 0.06], [s * 0.047, 0.075, 0.045], [s * 0.05, 0.072, -0.062], [s * 0.052, 0.071, -0.088]], [0.032, 0.041, 0.045, 0.05], p(4), { n: 16 }); lamp(s * 0.052, 0.071, -0.078, 0.038, 4); c.box([s * 0.05, 0.125, -0.05], [0.038, 0.005, 0.034], p(4, PART.sash), { rot: [0.12, 0, s * 0.18], bevel: 0.003 }); });
  c.tube([[0, -0.03, 0.01], [0, 0.04, 0.01]], [0.02, 0.02], p(4, PART.metal), { n: 10 });
  // A tall lamp of a head: a bright band all the way round, and a crest that somebody painted.
  c.tube([[0, -0.012, 0], [0, 0.002, 0], [0, 0.05, 0]], [0.056, 0.07, 0.074], p(8), { n: 20 }).tube([[0, 0.05, 0], [0, 0.084, 0]], [0.07, 0.07], p(8, PART.glow), { n: 20 }).tube([[0, 0.084, 0], [0, 0.13, 0], [0, 0.158, 0], [0, 0.17, 0]], [0.075, 0.074, 0.058, 0.03], p(8), { n: 20 }).box([0, 0.15, 0.012], [0.007, 0.04, 0.07], p(8, PART.sash), { bevel: 0.004 });
  for (const a of [0.45, -0.45, 2.2, -2.2]) c.box([Math.sin(a) * 0.073, 0.067, -Math.cos(a) * 0.073], [0.005, 0.018, 0.005], p(8, PART.dark), { rot: [0, -a, 0], bevel: 0 });
  yield;
}
export const HEADS: Record<PeopleId, (c: Clay) => Generator<void, void>> = { veshi, korrum, ithiri, tessar, nuumi, thessil, kyth, unowned };

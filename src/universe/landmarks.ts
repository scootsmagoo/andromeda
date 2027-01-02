import { clamp, lerp } from '../core/math';
import type { Rng } from '../core/rng';
import type { Taste } from './cityforms';
import type { HullStyle } from './civ';
import type { Temper } from './citylook';
import { Pen, Skin, type Block, type SkinId } from './cityvol';

/** The one thing in a town that everybody can see from everywhere. */
type Form = (p: Pen, m: number, H: number, T: Taste, g: Rng) => void;
const S = Skin;
const round = (n: number, f: (c: number, s: number, i: number) => void, from = 0) => { for (let i = 0; i < n; i++) f(Math.cos(from + (i / n) * 6.2832), Math.sin(from + (i / n) * 6.2832), i); };
/** Lists that differ by style: main wall, then shaft, then what shines. */
const MAKE: Record<HullStyle, readonly [SkinId, SkinId, SkinId]> = {
  brass: [S.Punched, S.Solid, S.Metal], clean: [S.Curtain, S.Solid, S.Metal], patched: [S.Industrial, S.Metal, S.Metal], crystal: [S.Crystal, S.Crystal, S.Crystal], organic: [S.Terrace, S.Wood, S.Green],
  iron: [S.Punched, S.Solid, S.Metal],
};
const steps = (p: Pen, m: number, n: number, up = 0.55) => { for (let i = 0; i < n; i++) p.box(0, 0, m - i * 1.6, m - i * 1.6, i * up, (i + 1) * up, S.Solid); return n * up; };

/** Domes upon domes, brass over stone, a lantern at the very top. */
const cathedral: Form = (p, m, H, T) => {
  const [wall, , shine] = MAKE[T.style], b = steps(p, m * 0.98, 4), q = m * 0.52, R = q * 0.86, dome = R * 1.25, neck = H - dome - R * 0.75, body = Math.min(neck * 0.62, m * 1.5);
  // Nave and transepts, with aisles lower down.
  for (const l of [0, 1]) {
    p.box(0, 0, l ? q * 0.62 : m * 0.88, l ? m * 0.88 : q * 0.62, b, body * 0.62, wall);
    p.box(0, 0, l ? q * 0.6 : m * 0.86, l ? m * 0.86 : q * 0.6, body * 0.62, body * 0.62 + q * 0.42, shine, 0.55);
    p.box(0, 0, l ? q : m * 0.76, l ? m * 0.76 : q, b, body * 0.34, S.Punched);
  }
  p.box(0, 0, q, q, b, body, wall);
  let y = body, w = q * 0.96;
  // Taller still where there is height to spend.
  while (neck - y > q * 1.5) { const t = y + Math.min(q * 1.5, neck - y); p.add(0, 0, w, w, y, t, 8, 0.97, wall); p.add(0, 0, w * 1.05, w * 1.05, t - 1.6, t, 8, 1, S.Solid); y = t; w = Math.max(R, w * 0.94); }
  p.drum(0, 0, R * 1.02, y, neck, wall);
  p.drum(0, 0, R * 1.1, neck, neck + 2, S.Solid);
  p.drum(0, 0, R * 1.02, neck + 2, neck + 2.7, S.Lamp);
  const top = p.dome(0, 0, R, neck + 2, shine, 1.25, 5);
  p.drum(0, 0, R * 0.2, top - 2, top + R * 0.3, S.Curtain, 1, 8);
  p.drum(0, 0, R * 0.24, top + R * 0.3, top + R * 0.62, shine, 0.1, 8);
  p.mast(0, 0, 0.7, top + R * 0.5, top + R * 1.05);
  // Half domes lean on the crossing, and four towers stand guard.
  round(4, (c, s) => {
    p.drum(c * q * 1.3, s * q * 1.3, q * 0.5, b, body * 0.8, wall);
    p.dome(c * q * 1.3, s * q * 1.3, q * 0.5, body * 0.8, shine, 1.05, 2);
  }, 0.7854);
  round(4, (c, s) => {
    const x = c * m * 1.14, z = s * m * 1.14, t = Math.min(H * 0.6, body * 1.75), r = m * 0.1;
    p.box(x, z, r * 1.25, r * 1.25, b, t * 0.5, S.Punched);
    p.drum(x, z, r, t * 0.5, t, S.Solid, 0.9, 8);
    p.drum(x, z, r * 1.25, t, t + 1.4, S.Solid, 1, 8);
    p.drum(x, z, r * 0.8, t + 1.4, t + r * 1.1, S.Curtain, 1, 8);
    p.dome(x, z, r, t + r * 1.1, shine, 1.3, 2);
  }, 0.7854);
};

/** A bell tower over a colonnaded hall. */
const campanile: Form = (p, m, H, T) => {
  const [wall, , shine] = MAKE[T.style], b = steps(p, m * 0.98, 4), h = clamp(H * 0.16, 16, 44), w = clamp(H * 0.062, 9, m * 0.4);
  p.box(0, 0, m * 0.74, m * 0.62, b, h, wall);
  p.box(0, 0, m * 0.86, m * 0.74, h, h + 2.4, S.Solid);
  p.box(0, 0, m * 0.72, m * 0.6, h + 2.4, h + 9, shine, 0.6);
  for (const s of [-1, 1]) for (let i = 0; i < 7; i++) p.drum(((i / 6) * 2 - 1) * m * 0.82, s * m * 0.7, 1.4, b, h, S.Solid, 0.86, 8);
  let y = h, k = 1;
  for (let i = 0; i < 4; i++) {
    const t = lerp(h, H * 0.8, (i + 1) / 4);
    p.box(0, 0, w * k, w * k, y, t, i % 2 ? S.Brick : wall);
    p.box(0, 0, w * k * 1.1, w * k * 1.1, t - 1.8, t, S.Solid);
    for (const [a, c] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) p.box(a * w * k * 0.98, c * w * k * 0.98, w * 0.14, w * 0.14, y, t, S.Solid);
    y = t; k *= 0.965;
  }
  // Four lit faces that keep the town on time, an open belfry, a steep cap.
  const f = w * k;
  for (const [a, c] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) p.box(a * f * 1.04, c * f * 1.04, a ? 0.5 : f * 0.6, a ? f * 0.6 : 0.5, y - f * 1.9, y - f * 0.7, S.Sign);
  round(4, (c, s) => p.box(c * f * 1.2, s * f * 1.2, f * 0.16, f * 0.16, y, y + f * 1.5, S.Solid), 0.7854);
  p.drum(0, 0, f * 0.45, y + f * 0.3, y + f * 1.2, shine, 0.7);
  p.box(0, 0, f * 1.15, f * 1.15, y + f * 1.5, y + f * 1.8, S.Solid);
  p.box(0, 0, f * 1.05, f * 1.05, y + f * 1.8, H, shine, 0.08);
  p.mast(0, 0, 0.7, H - 2, H * 1.07);
};

/** Steps for a giant, gardens on every one, a shrine on the last. */
const ziggurat: Form = (p, m, H, T) => {
  const [wall, , shine] = MAKE[T.style], n = 7, body = Math.min(H * 0.6, m * 1.7), u = body / n;
  for (let i = 0; i < n; i++) {
    const w = m * (0.98 - i * 0.115);
    p.box(0, 0, w, w, i * u, (i + 1) * u, i % 3 === 0 ? S.Terrace : wall === S.Curtain ? S.Ribbon : wall, 0.97);
    p.box(0, 0, w * 0.95, w * 0.95, (i + 1) * u, (i + 1) * u + 1.1, S.Green);
    if (i > 2) p.box(0, 0, w * 0.975, w * 0.975, (i + 1) * u, (i + 1) * u + 0.35, S.Lamp);
    // Stairs up the four faces.
    if (i < n - 1) for (const s of [-1, 1]) { p.box(s * (w - 4), 0, 5.5, 7 - i * 0.5, i * u, (i + 0.62) * u, S.Solid); p.box(0, s * (w - 4), 7 - i * 0.5, 5.5, i * u, (i + 0.62) * u, S.Solid); }
  }
  const w = m * 0.21;
  round(4, (c, s) => p.drum(c * w * 1.25, s * w * 1.25, 1.5, body, body + w, S.Solid, 0.85, 8), 0.7854);
  p.box(0, 0, w * 1.15, w * 1.15, body + w, body + w * 1.2, S.Solid);
  p.box(0, 0, w * 0.72, w * 0.72, body, H * 0.8, T.style === 'crystal' ? S.Crystal : S.Curtain, 0.8);
  if (T.style === 'organic') p.dome(0, 0, w * 0.9, H * 0.8, S.Green, 1.2); else p.drum(0, 0, w * 0.6, H * 0.8, H, shine, 0.05, 8);
  round(4, (c, s) => { p.drum(c * m * 0.92 * 1.2, s * m * 0.92 * 1.2, m * 0.085, 0, H * 0.32, S.Solid, 0.6, 8); p.dome(c * m * 0.92 * 1.2, s * m * 0.92 * 1.2, m * 0.075, H * 0.32, shine, 1.2, 2); }, 0.7854);
};

/** A needle on three legs, with a town square in the sky. */
const needle: Form = (p, m, H, T, g) => {
  const [wall, shaft, shine] = MAKE[T.style], w = clamp(H * 0.026, 5.5, m * 0.3), at = H * g.range(0.62, 0.72), R = clamp(H * 0.085, 20, m * 0.95);
  p.drum(0, 0, m * 0.94, 0, 1.2, S.Solid);
  p.drum(0, 0, m * 0.62, 1.2, 8, S.Shop);
  p.drum(0, 0, m * 0.66, 8, 9.4, S.Solid);
  p.drum(0, 0, m * 0.6, 9.4, 16, T.style === 'organic' ? S.Green : S.Curtain, 0.7);
  // Three buttresses climb in and let go.
  for (let i = 0; i < 4; i++) round(3, (c, s) => { const r = m * lerp(0.72, 0.2, (i + 0.5) / 4), y = H * 0.36; p.drum(c * r, s * r, w * (0.62 - i * 0.05), i ? (y * i) / 4 - 2 : 0, (y * (i + 1)) / 4, shaft, 0.9, 6); }, 0.5);
  p.drum(0, 0, w * 1.25, 0, H * 0.4, shaft, 0.8);
  p.drum(0, 0, w, H * 0.4, at, wall === S.Curtain ? S.Ribbon : wall, 0.9);
  const saucer = (y: number, r: number) => {
    p.drum(0, 0, r * 0.3, y - r * 0.34, y, shine === S.Green ? S.Wood : shine, 3);
    p.drum(0, 0, r, y, y + r * 0.12, S.Solid, 1.06);
    p.drum(0, 0, r * 1.055, y + r * 0.12, y + r * 0.12 + 0.9, S.Lamp);
    p.drum(0, 0, r * 0.98, y + r * 0.12, y + r * 0.3, S.Curtain, 0.97);
    p.drum(0, 0, r * 1.03, y + r * 0.3, y + r * 0.35, S.Solid);
    p.drum(0, 0, r * 0.9, y + r * 0.35, y + r * 0.62, shine, 0.35);
  };
  saucer(at, R);
  saucer(at + R * 1.05, R * 0.56);
  if (H > 420) saucer(H * 0.42, R * 0.7);
  p.drum(0, 0, w * 0.62, at + R * 0.5, H * 0.92, shaft, 0.4);
  p.mast(0, 0, w * 0.26, H * 0.9, H * 1.08);
};

/** Two that grew up together. */
const twins: Form = (p, m, H, T, g) => {
  const [wall, shaft, shine] = MAKE[T.style], d = m * 0.5, w = m * 0.33, n = T.style === 'crystal' ? 6 : g.pick([4, 8] as const), hall = clamp(H * 0.07, 12, 30);
  p.box(0, 0, m * 0.97, m * 0.8, 0, 6, S.Shop);
  p.box(0, 0, m * 0.94, m * 0.77, 6, hall, S.Ribbon);
  p.box(0, 0, m * 0.9, m * 0.73, hall, hall + 1, S.Green);
  for (const s of [-1, 1]) {
    let y = hall;
    for (const [f, k] of [[0.46, 1], [0.72, 0.84], [0.88, 0.66], [0.94, 0.46]] as const) { p.add(s * d, 0, w * k, w * k, y, H * f, n, 0.97, wall); p.add(s * d, 0, w * k * 1.05, w * k * 1.05, H * f - 1.8, H * f, n, 1, S.Solid); y = H * f; }
    p.add(s * d, 0, w * 0.43, w * 0.43, y, y + 1.2, n, 1, S.Lamp);
    p.drum(s * d, 0, w * 0.36, y, H * 1.02, shine, 0.05, 8);
    round(4, (c, z) => p.box(s * d + c * w * 1.02, z * w * 1.02, w * 0.1, w * 0.1, hall, H * 0.44, shaft), n === 4 ? 0.7854 : 0);
  }
  for (const f of H > 500 ? [0.22, 0.44, 0.66] : [0.42]) {
    const h = clamp(H * 0.028, 7, 16);
    p.box(0, 0, d - w * 0.6, w * 0.34, H * f, H * f + h, S.Curtain);
    p.box(0, 0, d - w * 0.6, w * 0.4, H * f + h, H * f + h + 1.4, S.Solid);
    p.box(0, 0, d * 0.5, w * 0.2, H * f - h * 0.9, H * f, S.Metal, 1.6);
  }
};

/** A gate for things as tall as the sky: two legs that lean together and meet. */
const arch: Form = (p, m, H, T) => {
  const [wall, , shine] = MAKE[T.style], n = clamp(Math.round(H / 6.5), 24, 72), a = m * 0.72, skin = wall === S.Punched ? S.Punched : wall;
  p.box(0, 0, m * 0.97, m * 0.5, 0, 1.2, S.Solid);
  // Follow the curve, each stage overlapping the next; thick at the feet, thin at the crown.
  const at = (f: number) => a * Math.pow(1 - Math.pow(f, 2.6), 0.72);
  for (let i = 0; i < n; i++) {
    const f0 = i / n, f1 = (i + 1) / n, x0 = at(f0), x1 = at(f1), w = m * lerp(0.2, 0.1, f0), y0 = f0 * H, y1 = f1 * H, c = (x0 + x1) / 2, r = (x0 - x1) / 2 + w;
    if (i === n - 1) { p.box(0, 0, x0 + w, w * 1.1, y0, y1, S.Solid, 0.9); break; }
    for (const s of [-1, 1]) p.box(s * c, 0, r, w * 1.15, y0, y1 + 0.6, i % 12 === 11 ? S.Solid : skin);
  }
  for (const s of [-1, 1]) { p.box(s * a, 0, m * 0.25, m * 0.34, 0, 9, S.Shop); p.box(s * a, 0, m * 0.24, m * 0.33, 9, 10, S.Green); }
  // What hangs in the gate: a bright drum on its own thin stem.
  const y = H * 0.5, q = Math.min(m * 0.26, H * 0.09);
  p.drum(0, 0, 2.2, 1.2, y, S.Metal, 0.8, 8);
  p.drum(0, 0, q * 0.35, y, y + q * 0.5, shine, 2.8);
  p.drum(0, 0, q, y + q * 0.5, y + q * 1.1, S.Curtain);
  p.drum(0, 0, q, y + q * 1.1, y + q * 1.5, shine, 0.3);
};

/** The ship they came in, stood on her end and lived in. */
const hull: Form = (p, m, H, T) => {
  const [wall, , metal] = MAKE[T.style], R = clamp(H * 0.115, m * 0.24, m * 0.56), foot = clamp(H * 0.09, 14, 60);
  p.box(0, 0, m * 0.96, m * 0.96, 0, 5, S.Industrial, 0.98);
  round(4, (c, s) => { p.drum(c * R * 0.62, s * R * 0.62, R * 0.34, 5, foot, S.Metal, 0.55); p.box(c * R * 1.28, s * R * 1.28, R * 0.15, R * 0.15, 5, foot * 1.5, S.Metal); }, 0.7854);
  let y = foot * 0.8;
  for (const [f, k, tp, sk] of [[0.2, 1, 1.06, S.Metal], [0.36, 1.04, 1, wall], [0.4, 0.94, 1, S.Metal], [0.62, 1.02, 0.98, wall], [0.66, 0.9, 1, S.Metal], [0.8, 0.96, 0.78, wall], [0.9, 0.74, 0.66, S.Metal], [0.97, 0.48, 0.4, S.Metal]] as const) { p.drum(0, 0, R * k, y, H * f, sk, tp, f > 0.7 ? 20 : 8); if (sk === S.Metal && f < 0.7) p.drum(0, 0, R * k * 1.02, H * f - 2.4, H * f - 1.4, S.Lamp, 1, 8); y = H * f; }
  p.mast(0, 0, 1.4, H * 0.96, H * 1.06);
  // Fins, tanks strapped on, and a scaffold town up one side.
  for (const [a, c] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) { p.box(a * R * 1.3, c * R * 1.3, a ? R * 0.42 : 1.6, a ? 1.6 : R * 0.42, foot * 0.4, H * 0.3, metal, 0.5); p.box(a * R * 1.05, c * R * 1.05, a ? R * 0.22 : 1.3, a ? 1.3 : R * 0.22, H * 0.52, H * 0.74, metal, 0.6); }
  round(4, (c, s) => { p.drum(c * R * 1.12, s * R * 1.12, R * 0.2, H * 0.16, H * 0.42, S.Metal, 1); p.drum(c * R * 1.12, s * R * 1.12, R * 0.2, H * 0.42, H * 0.45, S.Metal, 0.2); }, 0.7854);
  const x = R * 1.62;
  for (const [a, c] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) p.box(x + a * 4.6, c * 4.6, 0.7, 0.7, 5, H * 0.7, S.Metal);
  for (let i = 1; i < 9; i++) { const t = (H * 0.7 * i) / 8; p.box(x, 0, 5.8, 5.8, t - 1.2, t, S.Solid); if (i % 2) p.box(x + (i % 4 === 1 ? 1.5 : -1), 1, 4.6, 5.4, t, t + 5.5, S.Industrial); else p.box(x * 0.72, 0, R * 0.4, 1.4, t, t + 2.4, S.Metal); }
};

/** Cables, a climbing frame and platforms: things go up here and keep going. */
const lift: Form = (p, m, H, T) => {
  const [wall, shaft] = MAKE[T.style], n = clamp(Math.round(H / 90), 4, 9), w0 = m * 0.62;
  p.drum(0, 0, m * 0.94, 0, 6, S.Shop, 1, 8);
  p.drum(0, 0, m * 0.9, 6, clamp(H * 0.09, 18, 60), wall, 0.85, 8);
  const at = (f: number) => w0 * Math.pow(1 - f, 1.5) + 5;
  for (let i = 0; i < n; i++) {
    const f0 = i / n, f1 = (i + 1) / n, y0 = f0 * H * 0.86, y1 = f1 * H * 0.86, a = at(f0), c = at(f1), r = (a + c) / 2, w = Math.max(1.4, (a - c) / 2 + 1.6);
    round(4, (x, z) => p.box(x * r * 1.2, z * r * 1.2, w, w, y0, y1 + 1, shaft === S.Wood ? S.Solid : S.Metal, clamp(1 - (a - c) / (w * 8), 0.6, 1)), 0.7854);
    p.drum(0, 0, c * 1.5 + 4, y1 - 3, y1, S.Solid, 1, 8);
    p.drum(0, 0, c * 1.45 + 3.6, y1, y1 + 0.8, S.Lamp, 1, 8);
    p.drum(0, 0, c * 1.25 + 3, y1, y1 + clamp(H * 0.022, 6, 16), i % 2 ? S.Curtain : wall, 0.94, 8);
  }
  p.drum(0, 0, 4.4, 6, H * 0.9, S.Metal, 0.7, 8);
  for (const s of [-1, 1]) { p.drum(s * 6.4, 0, 2.4, H * (s > 0 ? 0.5 : 0.24), H * (s > 0 ? 0.5 : 0.24) + 12, S.Curtain, 0.9); }
  p.drum(0, 0, 16, H * 0.88, H * 0.9, S.Solid, 1.3);
  p.drum(0, 0, 18, H * 0.9, H * 0.93, S.Curtain, 0.9);
  p.mast(0, 0, 2.2, H * 0.93, H * 1.25);
};

/** Four stacks round a furnace dome. Nobody asked for it to be beautiful. */
const foundry: Form = (p, m, H, T) => {
  const wall = T.style === 'brass' ? S.Brick : S.Industrial, h = clamp(H * 0.26, 28, m * 1.1);
  p.box(0, 0, m * 0.96, m * 0.66, 0, h * 0.5, wall);
  p.box(0, 0, m * 0.66, m * 0.96, 0, h * 0.46, wall);
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) p.box(s * m * (0.42 + i * 0.2), 0, m * 0.095, m * 0.62, h * 0.5, h * 0.62, S.Metal, 0.5);
  p.drum(0, 0, m * 0.44, h * 0.46, h, wall, 0.94, 8);
  p.dome(0, 0, m * 0.41, h, S.Metal, 0.9, 4);
  p.drum(0, 0, m * 0.09, h + m * 0.3, h + m * 0.62, S.Metal, 0.7);
  round(4, (c, s, i) => {
    const x = c * m * 0.92, z = s * m * 0.92, t = H * (i % 2 ? 1 : 0.9), r = clamp(H * 0.034, 6, m * 0.2);
    p.box(x, z, r * 1.7, r * 1.7, 0, h * 0.7, wall);
    p.drum(x, z, r * 1.25, h * 0.7, t * 0.6, S.Brick, 0.82);
    p.drum(x, z, r * 1.12, t * 0.6, t * 0.6 + 3, S.Metal);
    p.drum(x, z, r * 1.02, t * 0.6 + 3, t, S.Brick, 0.84);
    p.drum(x, z, r, t, t + 4, S.Metal, 1.1);
    p.box(x * 0.62, z * 0.62, m * 0.14, m * 0.14, h * 0.72, h * 0.72 + 4, S.Metal);
  }, 0.7854);
};

/** One stone and its court, and one that never touched the ground. */
const jewel: Form = (p, m, H, _T, g) => {
  steps(p, m * 0.97, 3);
  p.drum(0, 0, m * 0.6, 1.6, 7, S.Curtain, 0.96, 6);
  const float = g.chance(0.5), top = float ? H * 0.6 : H;
  if (float) {
    round(6, (c, s, i) => p.drum(c * m * 0.42, s * m * 0.42, m * 0.17, 1.6, H * (0.36 + 0.09 * (i % 3)), S.Crystal, 0.05, 6), 0.3);
    p.drum(0, 0, m * 0.2, 7, H * 0.4, S.Crystal, 0.1, 6);
    const q = clamp(H * 0.09, 12, m * 0.5), y = H * 0.52;
    p.drum(0, 0, q * 0.06, y, y + q * 2, S.Crystal, 16, 6);
    p.drum(0, 0, q * 0.96, y + q * 2, H, S.Crystal, 0.04, 6);
    round(3, (c, s) => { p.drum(c * q * 1.6, s * q * 1.6, 0.6, y + q * 1.2, y + q * 2, S.Crystal, 6, 6); p.drum(c * q * 1.6, s * q * 1.6, 3.6, y + q * 2, y + q * 3.4, S.Crystal, 0.06, 6); });
  } else {
    p.drum(0, 0, m * 0.34, 7, top, S.Crystal, 0.05, 6);
    // Second and third thoughts, close against the first so that they seem to lean.
    round(3, (c, s, i) => { for (let k = 0; k < 3; k++) p.drum(c * m * (0.4 - k * 0.1), s * m * (0.4 - k * 0.1), m * (0.2 - k * 0.045), k ? top * (0.62 - i * 0.12) * (k / 3) : 7, top * (0.62 - i * 0.12) * ((k + 1) / 3) + 4, S.Crystal, k === 2 ? 0.05 : 0.72, 6); }, g.range(0, 2));
    round(5, (c, s, i) => p.drum(c * m * 0.6, s * m * 0.6, m * 0.12, 1.6, top * (0.2 + 0.05 * ((i * 2) % 5)), S.Crystal, 0.05, 6), 1);
  }
  round(12, (c, s, i) => p.drum(c * m * 0.86, s * m * 0.86, 2.4, 1.6, H * (i % 2 ? 0.07 : 0.12) + 6, S.Crystal, 0.06, 6));
};

/** A tree they have been growing since they landed. */
const tree: Form = (p, m, H) => {
  p.drum(0, 0, m * 0.95, 0, 0.6, S.Green);
  // Roots, then a trunk that flares.
  round(6, (c, s, i) => { p.drum(c * m * 0.52, s * m * 0.52, m * 0.15, 0, H * (0.07 + 0.02 * (i % 3)), S.Wood, 0.3, 8); p.drum(c * m * 0.32, s * m * 0.32, m * 0.17, 0, H * (0.15 + 0.03 * (i % 2)), S.Wood, 0.35, 8); });
  const w = m * 0.3;
  p.drum(0, 0, w * 1.15, 0, H * 0.18, S.Wood, 0.72);
  p.drum(0, 0, w * 0.83, H * 0.18, H * 0.86, S.Wood, 0.55);
  p.drum(0, 0, w * 0.9, H * 0.22, H * 0.34, S.Terrace, 0.95);
  const cap = (x: number, z: number, y: number, r: number) => {
    const u = Math.max(4.5, r * 0.16);
    p.drum(x, z, r * 0.3, y - r * 0.42, y, S.Wood, 3.1);
    p.drum(x, z, r * 1.01, y, y + 0.8, S.Lamp);
    p.drum(x, z, r, y, y + u, S.Terrace, 0.97);
    p.drum(x, z, r * 0.94, y + u, y + u + r * 0.2, S.Green, 0.78);
    p.drum(x, z, r * 0.73, y + u + r * 0.2, y + u + r * 0.32, S.Green, 0.35);
  };
  const n = H > 500 ? 6 : 4;
  for (let i = 0; i < n; i++) { const f = i / (n - 1), a = i * 2.4, r = m * lerp(0.82, 0.4, f), d = (m * 0.98 - r) * 0.8 * (i === n - 1 ? 0 : 1); cap(Math.cos(a) * d, Math.sin(a) * d, H * lerp(0.42, 0.88, f), r); }
  round(5, (c, s, i) => cap(c * m * 0.7, s * m * 0.7, H * (0.1 + 0.035 * (i % 3)), m * 0.2), 0.6);
};

/** A tower that is all shoulders: steps, ribs up every face, a slot of red light in each, and a crown nobody asked for. */
const bastion: Form = (p, m, H) => {
  const red = [0.62, 0.012, 0.02] as const, b = steps(p, m * 0.98, 5, 0.7), tiers = [[0.86, 0.2], [0.68, 0.45], [0.5, 0.78], [0.36, 1]] as const;
  let y = b;
  tiers.forEach(([w, t], i) => {
    const q = m * w, top = H * t, n = 5 - i; p.box(0, 0, q, q, y, top, S.Punched, 0.985);
    // Ribs, prouder than the wall and higher than the roof.
    for (let j = 0; j < n; j++) { const u = ((j + 0.5) / n - 0.5) * 2 * q * 0.9; for (const s of [-1, 1]) { p.box(u, s * (q + 0.9), 1.3, 1.5, i ? y : 0, top + 5, S.Solid); p.box(s * (q + 0.9), u, 1.5, 1.3, i ? y : 0, top + 5, S.Solid); } }
    for (const s of [-1, 1]) { p.box(0, s * (q + 0.35), q * 0.1, 0.5, y + 6, top - 4, S.Lamp); p.box(s * (q + 0.35), 0, 0.5, q * 0.1, y + 6, top - 4, S.Lamp); }
    p.box(0, 0, q + 1.2, q + 1.2, top, top + 2.4, S.Solid); y = top;
  });
  const c = m * 0.4; p.hue = [...red];
  for (const s of [-1, 1]) for (const [u, w] of [[-0.52, 0.17], [0.52, 0.17]] as const) { p.box(u * m, s * m * 0.875, m * w, 0.5, H * 0.03 + b, H * 0.19, S.Solid); p.box(s * m * 0.875, u * m, 0.5, m * w, H * 0.03 + b, H * 0.19, S.Solid); }
  p.hue = undefined;
  round(4, (x, z) => { p.box(x * c, z * c, 2.6, 2.6, H, H + 26, S.Solid, 0.35); p.box(x * m * 0.98, z * m * 0.98, 3, 3, 0, 34, S.Solid, 0.8); p.box(x * m * 0.98, z * m * 0.98, 2, 2, 34, 36.5, S.Lamp); }, 0.7854);
  p.box(0, 0, 5, 5, H, H + 14, S.Solid, 0.8); p.mast(0, 0, 1.4, H + 14, H + 70);
};

const FORMS: Record<HullStyle, readonly (readonly [Form, number, Partial<Record<Temper, number>>?])[]> = {
  brass: [[cathedral, 3, { grand: 6, old: 5 }], [campanile, 3, { market: 7 }], [ziggurat, 1], [foundry, 0.5, { works: 12 }]],
  clean: [[needle, 3, { neon: 6 }], [twins, 3], [arch, 3, { grand: 7 }], [ziggurat, 0.5, { garden: 5 }]],
  patched: [[hull, 5], [lift, 3, { neon: 6 }], [foundry, 1, { works: 4 }], [needle, 1]],
  crystal: [[jewel, 6], [twins, 1.5, { grand: 3 }], [arch, 1.5, { grand: 3 }]],
  organic: [[tree, 6], [ziggurat, 2, { old: 6 }], [needle, 1]],
  iron: [[bastion, 1]],
};
/** Most towns get what suits them; `H` is its height without the mast. */
export function landmark(o: Block, rng: Rng, T: Taste) {
  const p = new Pen(o, rng), [x0, x1, z0, z1] = o.lot, x = (x0 + x1) / 2, z = (z0 + z1) / 2, m = Math.min(x1 - x0, z1 - z0) / 2;
  const list = FORMS[T.style];
  rng.weighted(list.map(([f, w, by]) => [f, by?.[T.look.temper] ?? w] as const))(p, m, T.H, T, rng);
  for (const v of o.vols) { v.x += x; v.z += z; }
}

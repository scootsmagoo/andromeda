import { mixRgb, type Rgb } from '../../core/math';
import type { P3 } from '../life-mesh';
import type { LifePlan } from './kit/plan';
import { scale, windAt } from './kit/bits';
import { Frame, clamp, damp, lerp, smoothstep, t3, turn } from './kit/pose';

/**
 * Three runners of polished horn, a hull, and a sail it grew itself. A fleet of them goes over the flats like a regatta nobody has to pay
 * for. They know the wind, and tack, all at the same moment, and will let somebody steer who has never been on the water in their life.
 */
interface G { ribs: number; tall: number; beam: number; a: Rgb; b: Rgb; horn: Rgb; iris: Rgb; cut: number; jib: boolean; mark: number }
const RIBS = 7, RIB = 4, f = new Frame(t3(0, 0.34, 0).clone());
const foot = (i: number, g: { beam: number }): P3 => (i === 0 ? [0, 0.02, 0.8] : [i === 1 ? g.beam : -g.beam, 0.02, -0.28]);
const mast = (i: number, g: G): [P3, P3] => { const t = i / (RIBS - 1), a = lerp(1.95, 0.15, t); return [[0, 0.46, 0.28 - t * 0.18], [0, 0.46 + Math.sin(a) * g.tall * lerp(1, 0.9, t), 0.2 - Math.cos(a) * -g.tall * lerp(0.35, 0.95, t) - t * 0.25 - (Math.cos(a) * g.tall * 1.5) * t]]; };
const plan: LifePlan<G> = {
  id: 'yawl', role: 'herd', native: true, homes: { desert: 1 }, voice: 'canvas', cell: 0.03,
  notes: ['Grows its own sail and goes where the wind likes, which it considers exercise.', 'Rides like a boat and steers like an argument. Very fast on the flat.', 'The fleet turns together. Nobody gives the order.'],
  genes: (r, w) => ({ ribs: RIBS, tall: r.range(1.15, 1.6), beam: r.range(0.55, 0.75), a: mixRgb(r.pick([[0.6, 0.16, 0.06], [0.62, 0.42, 0.1], [0.1, 0.28, 0.34], [0.6, 0.55, 0.44], [0.36, 0.1, 0.22]] as Rgb[]), w.coat.a, 0.08), b: mixRgb(w.sand, [0.72, 0.64, 0.5], 0.5), horn: mixRgb([0.5, 0.42, 0.3], w.rock, 0.3), iris: mixRgb([0.85, 0.55, 0.1], w.glow, r.next()), cut: r.range(0.7, 1.2), jib: r.chance(0.5), mark: r.int(0, 2) }),
  form: (_g, _r, w) => ({ size: w.size(1.7, 2.6), group: [4, 8], often: 0.55, habitat: 'open', shy: 5, fast: 7, voice: 0.3, young: true, most: [10, 26], bulk: { arche: 'ostrich', T: 1, hip: 0.4, wide: 0.2, deep: 0.15 }, temper: [['docile', 2], ['skittish', 1]], hide: { kind: 'hide', fine: 1.1 } }),
  bones: (g) => [{ a: [0, 0.34, 0], b: [0, 0.34, 0.4] }, { a: [0, 0.34, 0.5], b: foot(0, g), up: [0, 0, 1] }, { a: [0.14, 0.36, -0.15], b: foot(1, g), up: [0, 1, 0] }, { a: [-0.14, 0.36, -0.15], b: foot(2, g), up: [0, 1, 0] }, ...Array.from({ length: RIBS }, (_, i) => { const [a, b] = mast(i, g); return { a, b, up: [1, 0, 0] as P3 }; }), { a: [0, 0.4, 0.55], b: [0, 0.5, 0.85] }, { a: [0, 0.36, -0.5], b: [0, 0.3, -1] }],
  build(c, g) {
    c.egg(0, [0, 0.35, 0.02], [0.17, 0.13, 0.52], { k: 0.08 }).egg(0, [0, 0.4, -0.2], [0.15, 0.11, 0.3], { k: 0.08 }).limb([0, 11], [0, 0.38, 0.42], [0, 0.49, 0.8], 0.09, 0.055, { k: 0.08 }).egg(11, [0, 0.5, 0.86], [0.065, 0.055, 0.12], { k: 0.05 }).limb([0, 12], [0, 0.36, -0.4], [0, 0.3, -0.98], 0.09, 0.02, { k: 0.08 });
    c.both((s, i) => { c.eye(11, [s * 0.055, 0.525, 0.88], 0.026, [s, 0.2, 0.45], g.iris); c.leaf(11, [s * 0.04, 0.54, 0.8], [s * 0.6, 0.3, -1], [0, 1, 0.3], 0.2, 0.06, { c: g.a, thin: 0.5, cup: 0.4 }); c.leaf(12, [0, 0.3, -0.9], [s * 0.6, 0.1, -1], [0, 1, 0], 0.26, 0.1, { c: g.a, thin: 0.5 });
      const p = foot(1 + i, g); c.tube(2 + i, [[s * 0.1, 0.36, -0.15], [s * 0.32, 0.46, -0.24], [p[0], 0.05, p[2]]], [0.06, 0.04, 0.03], { sides: 7, sub: 4 }); });
    // Runners: worn to a shine underneath.
    for (let i = 0; i < 3; i++) { const p = foot(i, g), l = i ? 0.3 : 0.2; c.tube(1 + i, [[p[0], 0.09, p[2] + l * 1.15], [p[0], 0.018, p[2] + l * 0.8], [p[0], 0.012, p[2]], [p[0], 0.018, p[2] - l], [p[0], 0.06, p[2] - l * 1.3]], [0.012, 0.024, 0.03, 0.024, 0.01], { sides: 6, sub: 2, flat: 1.6, c: g.horn, gloss: 0.85 }); } c.tube(1, [[0, 0.34, 0.5], [0, 0.2, 0.68], [0, 0.04, 0.8]], [0.06, 0.035, 0.03], { sides: 7, sub: 3 });
    // The sail, rib to rib. Every rib is a bone, so it bellies and folds like the real thing, which it is.
    const M = Array.from({ length: RIBS }, (_, i) => mast(i, g)), at = (i: number, v: number, o: { x: number; y: number; z: number }) => { const [a, b] = M[i]!; o.x = 0; o.y = lerp(a[1], b[1], v); o.z = lerp(a[2], b[2], v); }, p = { x: 0, y: 0, z: 0 }, q = { x: 0, y: 0, z: 0 };
    for (let i = 0; i < RIBS; i++) { const [a, b] = M[i]!; c.tube(RIB + i, [a, [0, lerp(a[1], b[1], 0.5), lerp(a[2], b[2], 0.5)], b], [0.024, 0.014, 0.006], { sides: 5, sub: 3, c: g.horn, gloss: 0.4 }); }
    c.sheet((RIBS - 1) * 4, 9, (u, v, o) => { const k = u * (RIBS - 1), i = Math.min(RIBS - 2, Math.floor(k)), w = k - i; at(i, v, p); at(i + 1, v, q); const sag = 1 - 0.13 * v * Math.sin(Math.PI * w) * g.cut; o.set(0.001, 0.46 + (lerp(p.y, q.y, w) - 0.46) * sag, lerp(p.z, q.z, w)); }, (u) => { const k = u * (RIBS - 1), i = Math.min(RIBS - 2, Math.floor(k)); return [RIB + i, RIB + i + 1, k - i]; }, (u, v) => { const k = u * (RIBS - 1), disc = Math.hypot((u - 0.45) * 2.2, v - 0.62) < 0.2, band = g.mark === 1 ? Math.floor(v * 5) % 2 === 0 : g.mark === 2 ? Math.floor(k) % 2 === 0 : disc; return { c: v > 0.95 ? g.horn : band ? g.b : g.a, thin: 0.8, gloss: 0.15, skin: 0.1, glow: 0 }; });
    for (let i = 0; i < 6; i++) c.leaf(0, [0, 0.47, -0.25 - i * 0.05], [0, 0.6, -1], [1, 0, 0], 0.1, 0.04, { c: scale(g.a, 0.7) });
  },
  begin(S) { S.kept = { heel: 0, tack: 1, set: 0.5 }; },
  steer({ w, h, S, life, walk }) {
    if (h.mood === 'flee') { w.want = walk * 5; return; } const t = life.time.value, W = windAt(t), L = h.list, i = L.indexOf(w), lull = Math.sin(t * 0.045 + h.o.x * 0.01) < -0.55 || life.mu < -0.12; w.tGraze = 0; if (lull) { w.want = 0; w.tCrouch = 0.4; return; } w.tCrouch = 0;
    // Close to the wind one way, and then the other: and home again with it behind them.
    const out = Math.hypot(h.cx, h.cz) > h.owner.size * 0.33, tack = Math.sin(t * 0.11 + h.o.z) > 0 ? 1 : -1, a = out ? Math.atan2(-h.cx, -h.cz) : W + tack * 1.15 + (Math.sin(t * 0.03 + h.o.y) > 0 ? 0 : Math.PI * 0.6); (S.kept as { tack: number }).tack = tack; w.dx = Math.sin(a); w.dz = Math.cos(a); w.want = clamp(5.5 + 3.5 * Math.sin(t * 0.3 + S.ph * 2), 2, 10);
    if (i) { const b = L[0]!, s = w.dx, c = w.dz, bk = i * w.s * 1.5, sd = (i % 2 ? 1 : -1) * ((i + 1) >> 1) * w.s * 1.5, x = b.x - s * bk + c * sd - w.x, z = b.z - c * bk - s * sd - w.z, l = Math.hypot(x, z) || 1, k = smoothstep(3, 14, l) * 0.8; w.dx = lerp(s, x / l, k); w.dz = lerp(c, z / l, k); w.want = clamp(b.v + (x * s + z * c) * 0.3, 2, 12); }
    if (w.v > 6 && w.d < 110 && Math.sin(t * 9 + S.ph * 40) > 1 - 0.25) life.dust(w.p, w.s * 0.22);
  },
  pose(P, S, g) {
    const k = S.kept as { heel: number; tack: number; set: number }, W = windAt(S.t) - S.head, gust = 0.75 + 0.25 * Math.sin(S.t * 0.6 + S.x * 0.03), full = S.ease(0, S.limp > 0 ? 0 : S.low > 0.3 ? 0.12 : S.tame ? clamp(0.5 + S.v * 0.12, 0.35, 1) : clamp(0.62 + S.v * 0.1, 0.3, 1), 1.1), side = -Math.sign(Math.sin(W)) || 1; k.set += (side * (0.25 + 0.55 * (0.5 - 0.5 * Math.cos(W))) - k.set) * damp(1.6, S.dt); const heel = S.spring(1, clamp(Math.sin(W) * gust * full * clamp(S.v / 9, 0, 1) * 0.34 - S.spin * 0.14, -0.42, 0.42) * (1 - S.limp) + S.limp * 1.1, 0.6, 0.4);
    const r = (i: number) => { const p = foot(i, g); return S.rise(i, S.x + (p[2] * Math.sin(S.head) - p[0] * Math.cos(S.head)) * S.s, S.z + (p[2] * Math.cos(S.head) + p[0] * Math.sin(S.head)) * S.s, 4); }, a = r(0), b = r(1), c = r(2), ahead = (a - (b + c) / 2) / 1.08, left = (b - c) / (2 * g.beam), y = (b + c) / 2 + 0.28 * ahead, chat = Math.sin(S.t * 31 + S.ph * 9) * 0.005 * clamp(S.v / 5, 0, 1), sit = Math.max(S.low * 0.16, S.limp * 0.2);
    f.set(t3(0, 0.34 + y + chat - sit + Math.abs(heel) * 0.16, 0), turn(-Math.atan(ahead) - S.ease(2, clamp(S.v * 0.006, 0, 0.06), 1), 0, heel - Math.atan(left))); P.hang(0, f);
    // The windward runner comes up off the sand. That is the good part.
    for (let i = 0; i < 3; i++) { const p = foot(i, g), up = i === 0 ? 0 : Math.max(0, (i === 1 ? 1 : -1) * heel * 0.9 * g.beam), hip = i === 0 ? f.at(0, 0.34, 0.5) : f.at(i === 1 ? 0.14 : -0.14, 0.36, -0.15); P.seg(1 + i, hip, t3(p[0] * (1 + sit), (i === 0 ? a : i === 1 ? b : c) + 0.02 + up, p[2]), i === 0 ? f.dir(0, 0, 1) : f.dir(0, 1, 0)); }
    const fold = 1 - full; for (let i = 0; i < RIBS; i++) { const t = i / (RIBS - 1), [A, B] = mast(i, g), yaw = k.set * (0.3 + 0.7 * t) * full + 0.05 * Math.sin(S.t * 3.1 + i * 0.7) * full, dz = B[2] - A[2], dy = B[1] - A[1], l = Math.hypot(dy, dz), el = lerp(Math.atan2(dy, dz), Math.PI - 0.12 - 0.03 * i, fold * 0.95), h = Math.cos(el) * l, v = Math.sin(el) * l, root = f.at(A[0], A[1], A[2]); P.seg(RIB + i, root, t3().copy(root).add(f.dir(h * Math.sin(yaw) + 0.06 * Math.sin(S.t * 5 + i) * full * t, v, h * Math.cos(yaw))), f.dir(Math.cos(yaw), 0, -Math.sin(yaw))); }
    const look = clamp(S.look * 0.5 - S.spin * 0.25, -0.7, 0.7), nod = 0.04 * Math.sin(S.t * 1.2) + S.up * 0.1 - S.down * 0.2; P.seg(11, f.at(0, 0.4, 0.55), f.at(Math.sin(look) * 0.3, 0.5 + nod, 0.55 + Math.cos(look) * 0.3), f.dir(0, 1, 0)); P.seg(12, f.at(0, 0.36, -0.5), f.at(S.spring(3, S.spin * 0.18, 0.9, 0.4), 0.3 + 0.03 * Math.sin(S.t * 2), -0.98), f.dir(0, 1, 0));
  },
  hits: () => [[11, [0, 0.5, 0.86], 0.1, 1.7], [0, [0, 0.36, 0.1], 0.2], [0, [0, 0.38, -0.25], 0.18]],
  solid: (_S, _g, put) => { put(0, 0.2, 0.2); put(0, -0.2, 0.18); }, tall: () => 0.6,
  saddle: () => ({ bone: 0, at: [0, 0.49, -0.12], half: 0.16, nose: 0.95, brow: 0.55, deep: 0.13, speed: 2.3 }),
};
export default plan;

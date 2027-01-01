import { mixRgb, type Rgb } from '../../core/math';
import type { P3 } from '../life-mesh';
import type { LifePlan } from './kit/plan';
import { scale } from './kit/bits';
import { Frame, clamp, damp, lerp, smoothstep, t3, turn } from './kit/pose';

/**
 * Four legs that end in blades, and a very good opinion of itself. They go over the ice in long leaning strokes, and when there are two of
 * them and nobody to impress they waltz anyway. With a saddle on, it is the fastest thing on the planet that has to be fed.
 */
interface G { plume: number; pc: Rgb; coat: Rgb; horn: Rgb; crest: number; ear: number; iris: Rgb; slim: number; band: Rgb }
interface K { ph: number; twirl: number; rest: number }
const LEG = 1, NK = 9, HD = 10, TL = 11, f = new Frame(t3(0, 0.82, 0).clone()), SIDE = [1, -1, 1, -1], FZ = [0.3, 0.3, -0.3, -0.3];
const hip = (i: number): P3 => [SIDE[i]! * 0.085, 0.78, FZ[i]!], knee = (i: number): P3 => [SIDE[i]! * 0.11, 0.42, FZ[i]! + (i < 2 ? 0.05 : -0.09)], foot = (i: number): P3 => [SIDE[i]! * 0.12, 0.05, FZ[i]! + 0.01];
const plan: LifePlan<G> = {
  id: 'blader', role: 'herd', native: true, homes: { ice: 1 }, voice: 'skirl', cell: 0.022,
  notes: ['Skates. Has four blades, a plume, and a very good opinion of itself.', 'Two of them will waltz whether or not anybody is looking. Somebody usually is.', 'The fastest ride on the ice. Stopping is a separate lesson.'],
  genes: (r, w) => ({ plume: r.range(0.5, 0.85), pc: r.pick([[0.7, 0.1, 0.12], [0.1, 0.35, 0.65], [0.75, 0.5, 0.08], [0.45, 0.15, 0.55]] as Rgb[]), coat: mixRgb(r.pick([[0.62, 0.64, 0.68], [0.14, 0.16, 0.22], [0.5, 0.42, 0.36], [0.34, 0.4, 0.5]] as Rgb[]), w.coat.a, 0.15), horn: [0.62, 0.72, 0.8], crest: r.int(3, 6), ear: r.range(0.12, 0.22), iris: mixRgb([0.3, 0.6, 0.85], w.glow, r.next()), slim: r.range(0.9, 1.12), band: [0.06, 0.07, 0.1] }),
  form: (_g, _r, w) => ({ size: w.size(1.25, 1.75), group: [2, 6], often: 0.6, habitat: 'open', shy: 5, fast: 6.5, voice: 0.4, young: true, most: [10, 28], bulk: { arche: 'dainty', T: 0.75, hip: 0.8, wide: 0.13, deep: 0.16 }, temper: [['docile', 1], ['skittish', 1]], hide: { kind: 'fur', fine: 1.2, pattern: 1, strong: 0.7 } }),
  bones: () => [{ a: [0, 0.82, 0], b: [0, 0.82, 0.3] }, ...[0, 1, 2, 3].flatMap((i) => [{ a: hip(i), b: knee(i), up: [0, 0, i < 2 ? 1 : -1] as P3 }, { a: knee(i), b: foot(i), up: [0, 0, i < 2 ? 1 : -1] as P3 }]), { a: [0, 0.9, 0.36], b: [0, 1.3, 0.54], up: [0, 0, -1] }, { a: [0, 1.3, 0.54], b: [0, 1.27, 0.78] }, { a: [0, 0.9, -0.38], b: [0, 1, -0.9] }],
  build(c, g) {
    const k = g.slim, C = { c: g.coat, skin: 0.6 }; c.egg(0, [0, 0.85, 0.2], [0.12 * k, 0.165, 0.23], { ...C, k: 0.1 }).egg(0, [0, 0.88, -0.05], [0.095 * k, 0.115, 0.28], { ...C, k: 0.1 }).egg(0, [0, 0.86, -0.3], [0.115 * k, 0.13, 0.17], { ...C, k: 0.1 });
    c.limb([0, NK], [0, 0.9, 0.34], [0, 1.28, 0.52], 0.095, 0.055, { ...C, k: 0.09 }).egg(HD, [0, 1.3, 0.58], [0.056, 0.062, 0.09], { ...C, k: 0.05 }).limb(HD, [0, 1.29, 0.62], [0, 1.25, 0.77], 0.042, 0.02, { ...C, k: 0.05 }); c.ball(HD, [0, 1.25, 0.785], [0.018, 0.016, 0.014], { c: g.band, gloss: 0.7 }, 6);
    c.both((s) => { c.eye(HD, [s * 0.046, 1.32, 0.63], 0.019, [s, 0.15, 0.4], g.iris); c.leaf(HD, [s * 0.035, 1.35, 0.54], [s * 0.7, 0.8, -0.5], [s * 0.4, 0, 1], g.ear, 0.05, { ...C, cup: 0.6 }); });
    // Blades: bone, ground to an edge by the year before last.
    for (let i = 0; i < 4; i++) { const b = LEG + i * 2, h = hip(i), q = knee(i), p = foot(i); c.limb([0, b], [h[0] * 0.8, 0.84, h[2]], [lerp(h[0], q[0], 0.6), lerp(h[1], q[1], 0.6), lerp(h[2], q[2], 0.6)], i < 2 ? 0.075 : 0.09, 0.042, { ...C, k: 0.07 }); c.tube([b, b + 1], [[lerp(h[0], q[0], 0.5), lerp(h[1], q[1], 0.5), lerp(h[2], q[2], 0.5)], q, [p[0], 0.13, p[2]]], [0.045, 0.03, 0.019], { sides: 8, sub: 4, ...C, lookAt: (t) => (t > 0.7 ? { c: g.band, skin: 0 } : {}) });
      c.sheet(8, 2, (u, v, o) => { const z = lerp(-0.16, 0.2, u); o.set(p[0], lerp(0, 0.085 - 0.05 * Math.abs(u - 0.45), v) + (u > 0.85 ? (u - 0.85) * 0.35 : 0), p[2] + z); }, b + 1, (_u, v) => ({ c: v < 0.4 ? [0.85, 0.94, 1] : g.horn, gloss: 1, glow: v < 0.4 ? 0.2 : 0 })); c.tube(b + 1, [[p[0], 0.15, p[2]], [p[0], 0.07, p[2] + 0.08]], [0.018, 0.01], { sides: 5, sub: 1, c: g.horn, gloss: 0.7 }); c.tube(b + 1, [[p[0], 0.15, p[2]], [p[0], 0.07, p[2] - 0.08]], [0.018, 0.01], { sides: 5, sub: 1, c: g.horn, gloss: 0.7 }); }
    for (let i = 0; i < g.crest; i++) { const t = i / g.crest; c.leaf(NK, [0, 1.3 - t * 0.3, 0.47 - t * 0.12], [0, 0.75 - t * 0.5, -1], [1, 0, 0], 0.2 * (1 - 0.4 * t), 0.07, { c: g.pc, thin: 0.5 }); } for (let i = 0; i < 7; i++) { const a = (i - 3) * 0.26; c.leaf(TL, [0, 0.9, -0.42], [Math.sin(a) * 0.8, 0.35 - Math.abs(a) * 0.25, -1], [0, 1, 0.3], g.plume * (1 - Math.abs(a) * 0.35), 0.13, { lookAt: (t) => ({ c: t > 0.72 ? g.band : t > 0.55 ? [0.8, 0.8, 0.82] : g.pc }), thin: 0.5, bend: -0.25, cup: 0.3 }); }
  },
  begin(S) { S.kept = { ph: S.ph * 6, twirl: 0, rest: 5 + S.ph * 14 } satisfies K; },
  march(h, life, dt, _g, of) {
    // Waltzing: each pair round a point between them, and the point round a larger one.
    if (h.mood !== 'graze' || h.d > 300 || h.hot) return; const L = h.list, t = life.time.value, on = Math.sin(t * 0.035 + h.o.y) > -0.25 && life.mu > -0.15; if (!on) return;
    for (let i = 0; i + 1 < L.length; i += 2) { const a = L[i]!, b = L[i + 1]!; if (!a.seen || !b.seen || a.fall || b.fall || a.rein || b.rein || a.d < 6 || b.d < 6) continue; const q = t * 0.11 + i * 2.1, R = h.owner.size * 0.12, cx = Math.sin(q) * R + Math.sin(i) * 9, cz = Math.sin(q * 2) * R * 0.6 + Math.cos(i * 3) * 9, sp = t * 1.05 + i;
      for (let j = 0; j < 2; j++) { const w = j ? b : a, e = sp + j * Math.PI, x = cx + Math.sin(e) * a.s * 1.5, z = cz + Math.cos(e) * a.s * 1.5, d = Math.hypot(x - w.x, z - w.z), k = 1 - Math.exp(-dt * (d > 4 ? 0 : 3)); if (d > 4) continue; const X = w.x + (x - w.x) * k, Z = w.z + (z - w.z) * k, v = Math.hypot(X - w.x, Z - w.z) / Math.max(1e-3, dt), to = Math.atan2(X - w.x, Z - w.z); let dh = to - w.head; dh = ((dh + Math.PI) % 6.2832 + 6.2832) % 6.2832 - Math.PI; w.head += dh * Math.min(1, dt * 5); w.x = X; w.z = Z; w.v = 0; w.want = 0; of(w).n[60] = Math.min(6, v); } }
  },
  steer({ w, h, S, life, walk }) {
    w.tGraze = 0; w.tCrouch = 0; if (h.mood === 'flee') { w.want = walk * 6; return; } const t = life.time.value, L = h.list, i = L.indexOf(w), q = t * 0.11 + (i - (i % 2)) * 2.1, j = i - (i % 2), R = h.owner.size * 0.12, x = Math.sin(q) * R + Math.sin(j) * 9 - w.x, z = Math.sin(q * 2) * R * 0.6 + Math.cos(j * 3) * 9 - w.z, l = Math.hypot(x, z) || 1; if (life.mu < -0.15) { w.want = 0; w.tCrouch = 1; return; } if (Math.sin(t * 0.035 + h.o.y) > -0.25) { w.dx = x / l; w.dz = z / l; w.want = clamp(l * 0.6, walk, 9); S.n[60] = 0; } else S.n[60] = 0;
  },
  pose(P, S, g) {
    const k = S.kept as K, v = Math.max(S.v, S.n[60] ?? 0), go = clamp(v / 5, 0, 1), y0 = S.rise(0, S.x, S.z, 7), slope = clamp((S.rise(1, S.x + Math.sin(S.head) * S.s * 0.4, S.z + Math.cos(S.head) * S.s * 0.4, 4) - y0) / 0.4, -0.7, 0.7), sit = Math.max(S.low * 0.5, S.limp * 0.55); k.ph = (k.ph + S.dt * lerp(2, 3.6, go) * (v > 0.15 ? 1 : 0)) % 6283;
    // One long push to the left, one long push to the right, and everything above leans into it.
    const st = Math.sin(k.ph), push = st * smoothstep(0.2, 2.5, v), lean = S.spring(0, clamp(-push * 0.16 - S.spin * 0.16 * clamp(v / 4, 0.2, 1), -0.5, 0.5) + S.limp * 1.1, 0.9, 0.6), dip = 0.05 * go + 0.03 * Math.cos(k.ph * 2) * go; f.set(t3(push * 0.1, y0 + 0.82 - dip - sit, 0), turn(-Math.atan(slope) + 0.07 * go, 0, lean)); P.hang(0, f);
    for (let i = 0; i < 4; i++) { const s = SIDE[i]!, h = hip(i), p = foot(i), phase = k.ph + (i === 1 || i === 2 ? Math.PI : 0), e = Math.sin(phase), out = Math.max(0, e) * smoothstep(0.15, 2.5, v), lift = Math.max(0, Math.cos(phase)) * (e > 0 ? 0 : 1) * 0.09 * smoothstep(0.1, 1, v), x = s * (0.12 + 0.34 * out) + lean * -0.3, z = p[2] - 0.2 * out * go + 0.08 * go * (i < 2 ? 1 : 0.4) * (1 - out); const A = f.at(h[0], h[1], h[2]), B = t3(lerp(x, s * 0.3, S.limp), y0 + 0.05 + lift + slope * z + 0.25 * S.limp, z); P.reach(LEG + i * 2, LEG + i * 2 + 1, A, B, t3(s * 0.15, 0, i < 2 ? 1 : -1)); }
    const look = S.ease(2, clamp(S.look - S.spin * 0.25, -0.9, 0.9), 3), nod = S.ease(3, lerp(0.02, -0.55, S.down) + S.up * 0.12 + 0.03 * Math.sin(S.t * 1.3 + S.ph * 9) - 0.2 * go - S.low * 0.3 - S.limp * 0.5, 2.5), N = f.at(0, 0.9, 0.36), a = 1.15 + nod, n1 = f.at(Math.sin(look) * 0.12, 0.9 + Math.sin(a) * 0.44, 0.36 + Math.cos(a) * 0.44); P.seg(NK, N, n1, f.dir(0, 0, -1)); P.put(HD, n1, turn(0.08 - 0.5 * nod * (S.down > 0.5 ? -1 : 0.4) + S.down * 0.4, look, lean * 0.4)); const w = S.spring(4, clamp(-S.spin * 0.25 + push * 0.2, -0.6, 0.6), 0.8, 0.35), up = S.spring(5, 0.14 + 0.25 * S.up + 0.1 * go, 0.8, 0.4); P.seg(TL, f.at(0, 0.9, -0.38), f.at(w * 0.5, 0.9 + up, -0.9), f.dir(0, 1, 0.2)); void damp; void scale; void g;
  },
  hits: () => [[HD, [0, 1.3, 0.6], 0.1, 1.8], [0, [0, 0.86, 0.2], 0.18], [0, [0, 0.86, -0.25], 0.17]], solid: (_S, _g, put) => { put(0, 0.22, 0.13); put(0, -0.25, 0.13); }, tall: () => 1,
  saddle: () => ({ bone: 0, at: [0, 0.99, -0.02], half: 0.1, nose: 0.8, brow: 1.35, deep: 0.11, speed: 2.4 }),
};
export default plan;

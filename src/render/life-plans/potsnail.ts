import { mixRgb, type Rgb } from '../../core/math';
import type { P3 } from '../life-mesh';
import type { LifePlan } from './kit/plan';
import { scale } from './kit/bits';
import { Frame, clamp, lerp, points, t3, turn } from './kit/pose';

/**
 * The air here would take the paint off a ship. This one brought its own. Inside the ribs of its shell there is a garden, shut in, green,
 * with a light in it and the only clean breath for a day’s walk; it is carried about very slowly and shown to people.
 */
interface G { ribs: number; lat: Rgb; foot: Rgb; leaf: Rgb; leaf2: Rgb; bloom: Rgb; round: number; stalk: number; seed: number; iris: Rgb; tree: number }
const N = 6, E0 = N, SH = N + 4, body = points(N), f = new Frame(t3(0, 0.2, -0.1).clone()), z0 = (i: number) => 0.62 - i * 0.26;
const plan: LifePlan<G> = {
  id: 'potsnail', role: 'big', native: true, homes: { toxic: 1 }, voice: 'squelch', cell: 0.032,
  notes: ['Carries a garden in its shell, with its own air. Stand close and take a breath.', 'Keeps the last green thing on the planet on its back and would like you to see it.', 'The flowers inside open when it is pleased. It is usually pleased.'],
  genes: (r, w) => ({ ribs: r.int(9, 13), lat: mixRgb([0.6, 0.5, 0.3], w.coat.b, 0.25), foot: mixRgb(r.pick([[0.42, 0.3, 0.1], [0.3, 0.14, 0.2], [0.15, 0.24, 0.22], [0.45, 0.4, 0.3]] as Rgb[]), w.coat.a, 0.2), leaf: [0.07, 0.3, 0.06], leaf2: [0.25, 0.42, 0.08], bloom: mixRgb(r.pick([[0.95, 0.4, 0.55], [1, 0.75, 0.25], [0.6, 0.55, 1], [1, 0.95, 0.85]] as Rgb[]), w.glow, 0.1), round: r.range(0.9, 1.12), stalk: r.range(0.22, 0.36), seed: r.next() * 9, iris: mixRgb([0.8, 0.6, 0.1], w.glow, 0.3), tree: r.int(0, 2) }),
  form: (_g, _r, w) => ({ size: w.size(2, 3), group: [2, 5], often: 0.65, habitat: 'any', shy: 0, fast: 1.5, voice: 0.3, young: true, most: [7, 20], bulk: { arche: 'dome', T: 1.3, hip: 0.35, wide: 0.45, deep: 0.5, shell: true }, temper: [['docile', 1]], hide: { kind: 'hide', fine: 1.2, pattern: 2 } }),
  bones: (g) => [...Array.from({ length: N }, (_, i) => ({ a: [0, 0.1, z0(i)] as P3, b: [0, 0.1, z0(i + 1)] as P3 })), ...[1, -1].flatMap((s) => [{ a: [s * 0.08, 0.2, 0.68] as P3, b: [s * 0.14, 0.2 + g.stalk, 0.82] as P3, up: [0, 0, -1] as P3 }, { a: [s * 0.07, 0.12, 0.74] as P3, b: [s * 0.13, 0.1, 0.9] as P3, up: [0, 1, 0] as P3 }]), { a: [0, 0.2, -0.1], b: [0, 0.8, -0.1], up: [0, 0, 1] }],
  build(c, g) {
    const w = [0.15, 0.23, 0.26, 0.25, 0.2, 0.12, 0.03], F = { c: g.foot, skin: 0.7, gloss: 0.8 };
    for (let i = 0; i < N; i++) c.limb([i, Math.min(N - 1, i + 1)], [0, 0.1, z0(i)], [0, 0.1, z0(i + 1)], 0.55 * w[i]!, 0.55 * w[i + 1]!, { ...F, k: 0.08 }); c.egg(0, [0, 0.16, 0.66], [0.15, 0.12, 0.17], { ...F, k: 0.1 });
    c.both((s, i) => { c.sheet(18, 2, (u, v, o) => { const q = u * N, k = Math.min(N - 1, Math.floor(q)), W = lerp(w[k]!, w[k + 1]!, q - k); o.set(s * (W * 0.45 + (W * 0.75 + 0.03 * Math.sin(u * 34)) * v), 0.075 - 0.06 * v, lerp(0.72, z0(N), u)); }, (u) => { const q = u * N, k = Math.min(N - 1, Math.floor(q)); return [k, Math.min(N - 1, k + 1), (q - k) * 0.9]; }, { ...F, c: mixRgb(g.foot, g.lat, 0.4), skin: 0.2, thin: 0.5 });
      c.tube(E0 + i * 2, [[s * 0.08, 0.2, 0.68], [s * 0.1, 0.2 + g.stalk * 0.6, 0.73], [s * 0.14, 0.2 + g.stalk, 0.82]], [0.035, 0.022, 0.03], { ...F, sides: 7, sub: 3 }); c.eye(E0 + i * 2, [s * 0.145, 0.22 + g.stalk, 0.83], 0.045, [s * 0.35, 0.05, 1], g.iris); c.tube(E0 + i * 2 + 1, [[s * 0.07, 0.12, 0.74], [s * 0.13, 0.1, 0.9]], [0.025, 0.014], { ...F, sides: 6 }); });
    // The shell: a cage of ribs, wound like a shell, with glass only where the light catches it.
    const Rz = 0.52, Ry = 0.56 * g.round, Rx = 0.46, cy = 0.66, rib = { c: g.lat, gloss: 0.6, grain: 0.3 }; const P = (a: number, y: number, k = 1): P3 => [Math.sin(a) * Math.cos(y) * Rx * k, cy + Math.sin(y) * Ry * k, -0.1 + Math.cos(a) * Math.cos(y) * Rz * k];
    for (let i = 0; i < g.ribs; i++) { const a = (i / g.ribs) * 6.2832; c.tube(SH, Array.from({ length: 8 }, (_, j) => P(a + j * 0.14, lerp(-1.0, 1.42, j / 7))), [0.038, 0.032, 0.028, 0.024, 0.02, 0.018, 0.016, 0.016], { ...rib, sides: 6, sub: 2 }); } for (const y of [-0.55, 0.1, 0.75]) c.tube(SH, Array.from({ length: 17 }, (_, i) => P((i / 16) * 6.2832, y + 0.06 * Math.sin(i * 1.57))), 0.014, { ...rib, sides: 5, sub: 1 });
    c.tube(SH, [[0, cy + Ry * 0.97, -0.1], [0.05, cy + Ry * 1.13, -0.1], [0.0, cy + Ry * 1.2, -0.05], [-0.04, cy + Ry * 1.13, -0.09]], [0.05, 0.035, 0.022, 0.01], { ...rib, sides: 7, sub: 3 });
    for (let i = 0; i < g.ribs; i += 1) { const a = (i / g.ribs) * 6.2832 + 0.25, y = 0.25 + 0.5 * Math.abs(Math.sin(i * 2.7 + g.seed)); c.sheet(2, 3, (u, v, o) => { o.set(...P(a + (u - 0.5) * 0.16 + v * 0.1, y + v * 0.5, 0.985)); }, SH, { c: [0.85, 0.95, 0.95], thin: 1, gloss: 1, glow: 0.35 }); }
    // Soil, moss, and what grows.
    c.sheet(16, 4, (u, v, o) => { const a = u * 6.2832, r = v * 0.86; o.set(Math.sin(a) * Rx * r, 0.42 + 0.09 * (1 - v) + 0.02 * Math.sin(a * 5), -0.1 + Math.cos(a) * Rz * r); }, SH, (_u, v) => ({ c: mixRgb([0.08, 0.05, 0.03], g.leaf, 0.4 + 0.4 * v), grain: 1 }), true); c.sheet(16, 3, (u, v, o) => { const a = u * 6.2832, r = lerp(0.86, 0.3, v); o.set(Math.sin(a) * Rx * r, 0.42 - v * 0.32, -0.1 + Math.cos(a) * Rz * r); }, SH, { c: scale(g.foot, 0.8), skin: 0.4, gloss: 0.4 }, true);
    const n = c.far ? 14 : 44; for (let i = 0; i < n; i++) { const a = i * 2.4 + g.seed, r = Math.sqrt((i + 0.5) / n) * 0.72, x = Math.sin(a) * Rx * r, z = -0.1 + Math.cos(a) * Rz * r, t = Math.sin(a * 3) * 0.3; c.leaf(SH, [x, 0.47, z], [Math.sin(a + 1) * 0.5 + x, 1, Math.cos(a + 1) * 0.5 + t], [Math.cos(a), 0.3, Math.sin(a)], 0.2 + 0.17 * Math.abs(Math.sin(i * 5.1)) * (1 - r), 0.06, { c: i % 3 ? g.leaf : g.leaf2, thin: 0.7, glow: 0.06, bend: 0.25 }); }
    if (g.tree !== 1) { c.tube(SH, [[0, 0.46, -0.12], [0.04, 0.68, -0.1], [-0.02, 0.9, -0.14]], [0.03, 0.022, 0.012], { c: [0.2, 0.12, 0.06], sides: 6, sub: 3, grain: 1 }); for (let i = 0; i < (c.far ? 8 : 22); i++) { const a = i * 2.4, y = 0.84 + 0.13 * Math.cos(i * 1.7), q = 0.15 * Math.abs(Math.sin(i * 0.9 + 0.4)); c.leaf(SH, [Math.sin(a) * q, y, -0.13 + Math.cos(a) * q], [Math.sin(a), 0.3 - i * 0.02, Math.cos(a)], [0, 1, 0], 0.11, 0.055, { c: i % 2 ? g.leaf2 : g.leaf, thin: 0.8, glow: 0.05 }); } }
    for (let i = 0; i < 9; i++) { const a = i * 1.9 + g.seed, r = 0.2 + 0.5 * Math.abs(Math.sin(i * 3.3)), y = 0.58 + 0.14 * Math.abs(Math.sin(i * 7)), x = Math.sin(a) * Rx * r, z = -0.1 + Math.cos(a) * Rz * r; c.tube(SH, [[x, 0.46, z], [x, y, z]], 0.006, { c: g.leaf, sides: 4, sub: 1 }); for (let j = 0; j < 5; j++) { const q = j * 1.257; c.leaf(SH, [x, y, z], [Math.sin(q), 0.5, Math.cos(q)], [0, 1, 0], 0.055, 0.035, { c: g.bloom, thin: 0.8, glow: 0.45 }); } } c.ball(SH, [0, 0.98, -0.1], 0.03, { c: [1, 0.85, 0.5], glow: 2.4 }, 8);
  },
  steer({ w, S, walk, pd, life }) { w.tCrouch = Math.min(w.tCrouch, 0.6); if (w.want > 0) w.want = Math.min(w.want, walk * 0.7); if (pd < 7 && life.player.speed < 2) { w.want = 0; w.tUp = 0.8; } void S; },
  pose(P, S, g) {
    // A snail goes on waves: each one starts at the tail and is gone at the nose.
    const go = clamp(S.v / S.walk, 0, 1.5), ph = (S.n[40] = ((S.n[40] ?? S.ph * 9) + S.dt * (0.6 + go * 5)) % 6283), shy = S.ease(0, Math.max(S.flinch, S.mood === 'afraid' ? 0.75 : 0, S.limp, S.low * 0.5), 3), pull = 1 - 0.38 * shy, c = S.head; void c;
    for (let i = 0; i <= N; i++) { const z = z0(i) * (i < 2 ? pull : 1), q = z + 0.1, bend = -S.ease(1, S.spin * 0.5, 2) * q * Math.abs(q), y = S.rise(i, S.x + Math.sin(S.head) * z * S.s, S.z + Math.cos(S.head) * z * S.s, 8); body[i]!.set(bend, y + 0.1 + 0.022 * Math.sin(ph + i * 1.3) * (0.35 + go) + (i === 0 ? 0.1 * S.up * (1 - shy) - 0.03 * S.down : 0), z); }
    for (let i = 0; i < N; i++) P.seg(i, body[i]!, body[i + 1]!, t3(0, 1, 0), 1 + 0.06 * Math.sin(ph + i * 1.3));
    const a = body[2]!, b = body[4]!, pit = Math.atan2(a.y - b.y, a.z - b.z); f.set(t3((a.x + b.x) / 2, lerp(a.y, b.y, 0.45) + 0.1 - 0.05 * shy, -0.1), turn(-pit + 0.025 * Math.sin(ph), 0, S.spring(2, clamp(S.spin * 0.3, -0.16, 0.16), 0.5, 0.3) + 0.02 * Math.sin(ph * 0.5) + 0.25 * S.limp)); P.hang(SH, f);
    const look = S.ease(3, clamp(S.look, -0.9, 0.9), 2.5); for (const i of [0, 1]) { const s = i ? -1 : 1, r = body[0]!, blink = Math.max(shy, S.now(9, 0.8, i)), l = g.stalk * lerp(1, 0.18, blink), A = t3(r.x + s * 0.08, r.y + 0.1, r.z + 0.06), sw = 0.12 * Math.sin(S.t * 0.8 + i * 2.1 + S.ph * 9); P.seg(E0 + i * 2, A, t3(A.x + s * 0.05 + Math.sin(look) * 0.16 + sw * 0.3, A.y + l, A.z + 0.1 * Math.cos(look) + 0.05 * S.up), t3(0, 0.2, -1)); P.seg(E0 + i * 2 + 1, t3(A.x - s * 0.01, A.y - 0.08, A.z + 0.06), t3(A.x + s * 0.06, A.y - 0.09 + 0.04 * Math.sin(S.t * 2.1 + i), A.z + 0.06 + 0.15 * pull), t3(0, 1, 0)); }
  },
  hits: () => [[0, [0, 0.16, 0.64], 0.16, 1.5], [SH, [0, 0.66, -0.1], 0.5, 0.5]], solid: (_S, _g, put) => { put(0, -0.1, 0.44); put(0, 0.45, 0.2); }, tall: () => 1.15,
  saddle: () => ({ bone: 1, at: [0, 0.22, 0.44], half: 0.16, nose: 0.4, brow: 0.5, deep: 0.13, speed: 0.8 }),
};
export default plan;

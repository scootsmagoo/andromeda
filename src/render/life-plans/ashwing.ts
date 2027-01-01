import { mixRgb, type Rgb } from '../../core/math';
import type { P3 } from '../life-mesh';
import type { LifePlan } from './kit/plan';
import { Frame, lerp, points, smoothstep, t3, turn } from './kit/pose';

/**
 * Burnt paper going up a chimney, if the paper were two metres across and had somewhere to be. They find the hot air and go round in it, one
 * above the other, until the top one is lost in the smoke; then it folds, and drops the whole way down with its edges alight.
 */
interface G { span: number; ash: Rgb; ember: Rgb; notch: number; tails: number; eyes: number; veins: number }
const BODY = 0, WG = 1, T0 = 5, TN = 4, f = new Frame(t3(0, 0, 0).clone()), tail = points(TN);
const plan: LifePlan<G> = {
  id: 'ashwing', role: 'air', native: true, homes: { molten: 1 }, voice: 'flutter', cell: 0.04,
  notes: ['Goes up like burnt paper and comes down like a dropped one. Edges always alight.', 'Where they are circling there is hot air under them, and something under that.', 'Weighs less than the ash it is made of. Nobody can explain that either.'],
  genes: (r, w) => ({ span: r.range(0.9, 1.25), ash: mixRgb(r.pick([[0.05, 0.05, 0.055], [0.2, 0.19, 0.19], [0.11, 0.05, 0.04]] as Rgb[]), w.rock, 0.12), ember: mixRgb([1, 0.32, 0.05], w.glow, r.range(0, 0.2)), notch: r.int(3, 6), tails: r.int(1, 2), eyes: r.int(1, 3), veins: r.int(4, 7) }),
  form: (_g, _r, w) => ({ size: w.size(1, 1.7), group: [6, 12], often: 0.75, habitat: 'any', shy: 0, fast: 1.5, voice: 0.3, most: [14, 38], bulk: { arche: 'sprawler', T: 0.5, hip: 0.1, wide: 0.2, deep: 0.05 }, temper: [['docile', 1]], hide: { kind: 'hide', strong: 0 } }),
  bones: (g) => [{ a: [0, 0, 0], b: [0, 0, 0.3] }, ...[1, -1].flatMap((s) => [{ a: [s * 0.05, 0, 0] as P3, b: [s * g.span * 0.5, 0, -0.05] as P3, up: [0, 1, 0] as P3 }, { a: [s * g.span * 0.5, 0, -0.05] as P3, b: [s * g.span, 0, -0.18] as P3, up: [0, 1, 0] as P3 }]), ...Array.from({ length: TN }, (_, i) => ({ a: [0, 0, -0.3 - 0.2 * i] as P3, b: [0, 0, -0.5 - 0.2 * i] as P3 }))],
  build(c, g) {
    for (const s of [1, -1]) { const b = s > 0 ? WG : WG + 2; c.sheet(16, 12, (u, v, o) => { const burn = 0.035 * Math.sin(u * 23) + 0.03 * Math.sin(u * 57 + 2), lead = 0.32 - 0.42 * Math.pow(u, 1.8), tr = -0.42 + 0.3 * u * u + 0.11 * Math.abs(Math.sin(u * g.notch * 3.1416)) + burn; o.set(s * (0.02 + u * g.span * (1 - 0.06 * Math.abs(v - 0.3))), 0.03 * (1 - u) * Math.sin(v * 3.14) + 0.008 * Math.sin(v * 21 + u * 17), lerp(lead, Math.min(lead - 0.03, tr), v)); }, (u) => (u < 0.5 ? [b, BODY, smoothstep(0.22, 0, u)] : [b + 1, b, smoothstep(0.72, 0.5, u) * 0.5]), (u, v) => { const edge = Math.max(smoothstep(0.86, 1, v), smoothstep(0.9, 1, u)), vein = Math.abs(((v * 1.6 + u * g.veins * 0.7) % 1) - 0.5) < 0.04, eye = Math.hypot((u - 0.58) * 1.3, v - 0.48), ring = eye < 0.16 && eye > 0.1, dot = eye < 0.045, lit = edge > 0.35 || dot; return { c: lit ? g.ember : ring || vein ? mixRgb(g.ash, g.ember, 0.6) : mixRgb(g.ash, [0.35, 0.33, 0.32], 0.35 * Math.max(0, Math.sin(u * 19 + v * 11))), glow: edge * 2.2 + (ring ? 0.8 : 0) + (dot ? 1.8 : 0) + (vein ? 0.55 : 0), thin: 0.5, grain: 0.6 }; }); }
    c.egg(BODY, [0, 0.01, 0.02], [0.045, 0.04, 0.3], { c: g.ash, k: 0.04 }).egg(BODY, [0, 0.015, 0.32], [0.05, 0.042, 0.07], { c: g.ash, k: 0.04 }); c.both((s) => { c.ball(BODY, [s * 0.038, 0.03, 0.355], 0.018, { c: [1, 0.8, 0.4], glow: 1.8, gloss: 1 }, 6); c.tube(BODY, [[s * 0.02, 0.03, 0.37], [s * 0.12, 0.07, 0.5], [s * 0.2, 0.05, 0.56]], [0.008, 0.005, 0.01], { c: g.ash, sides: 4, sub: 3, lookAt: (t) => ({ glow: t > 0.8 ? 1.6 : 0, ...(t > 0.8 ? { c: g.ember } : {}) }) }); });
    for (let k = 0; k < g.tails; k++) c.sheet(TN * 3, 1, (u, v, o) => { const w = 0.05 * (1 - u * 0.7); o.set((v - 0.5) * 2 * w + (k - (g.tails - 1) / 2) * 0.1 * (1 + u), 0, -0.28 - u * 0.82 + 0.01 * Math.sin(u * 40)); }, (u) => { const q = Math.min(TN - 1, Math.floor(u * TN)); return [T0 + q, T0 + q, 0]; }, (u) => ({ c: u > 0.85 ? g.ember : g.ash, glow: u > 0.85 ? 2 : 0.05, thin: 0.5 }));
  },
  steer({ w, h, S, life, walk }) { if (h.mood === 'flee') h.mood = 'graze'; w.tCrouch = w.tGraze = 0; const t = life.time.value * 0.016 + h.o.z, R = h.owner.size * 0.16, x = Math.sin(t) * R - w.x, z = Math.cos(t * 1.3) * R - w.z, l = Math.hypot(x, z) || 1; w.dx = x / l; w.dz = z / l; w.want = l > 2 ? walk * 0.7 : 0; void S; },
  pose(P, S, g) {
    // Round and up, for most of a minute, then down all at once.
    const per = 34 + S.ph * 16, c0 = (S.t / per + S.ph * 7.3) % 1, rise = smoothstep(0, 0.82, c0), drop = smoothstep(0.84, 0.975, c0), y0 = S.local(S.x, S.z, S.y).y, top = (16 + 14 * S.ph) / S.s, h = (1.7 + rise * top * (1 - drop)), R = (2.2 + 3.4 * S.ph + 1.2 * rise) * (1 - 0.55 * drop) * (1 - S.limp), dir = S.shade > 0.5 ? 1 : -1, a = (S.n[40] = ((S.n[40] ?? S.ph * 30) + S.dt * dir * (0.62 + 0.7 * drop) / Math.max(0.5, R * 0.35)) % 6283);
    const x = Math.sin(a) * R, z = Math.cos(a) * R, y = y0 + lerp(h, 0.08, S.ease(1, S.limp, 0.9)), fast = drop > 0.02 && drop < 0.95 ? 1 : 0, fall = S.ease(0, fast, 4), yaw = a + (dir > 0 ? Math.PI / 2 : -Math.PI / 2), pit = lerp(-0.14, 1.15, fall) * (1 - S.limp), flut = Math.sin(S.t * 3.1 + S.ph * 20); f.set(t3(x, y, z), turn(pit + 0.06 * flut, yaw, dir * lerp(0.38, 0.1, fall) + 0.1 * Math.sin(S.t * 1.3 + S.ph * 9) * (1 - S.limp))); P.hang(BODY, f); S.glow = 0.8 + 0.5 * fall + 0.3 * Math.sin(S.t * 2.1 + S.ph * 30);
    const beat = S.t * (2.3 + S.ph) + S.ph * 20, A = lerp(0.24 + 0.3 * Math.sin(beat) * (Math.sin(S.t * 0.5 + S.ph * 9) > 0 ? 1 : 0.35), 1.15, fall) * (1 - S.limp), B = lerp(0.1 + 0.4 * Math.sin(beat - 0.9), 1.35, fall) * (1 - S.limp), l = g.span * 0.5; for (const i of [0, 1]) { const s = i ? -1 : 1, r = f.at(s * 0.05, 0, 0), m = f.at(s * (0.05 + Math.cos(A) * (l - 0.05)), Math.sin(A) * l, -0.05 - 0.16 * fall), e = f.at(s * (0.05 + Math.cos(A) * (l - 0.05) + Math.cos(B) * l), Math.sin(A) * l + Math.sin(B) * l, -0.18 - 0.4 * fall); P.seg(WG + i * 2, r, m, f.dir(-s * Math.sin(A), Math.cos(A), 0)); P.seg(WG + i * 2 + 1, m, e, f.dir(-s * Math.sin(B), Math.cos(B), 0)); }
    tail[0]!.copy(f.at(0, 0, -0.3)); for (let i = 1; i <= TN; i++) tail[i]!.copy(f.at(0.07 * i * Math.sin(S.t * 3.3 - i * 0.9) - dir * 0.02 * i * i, 0.05 * i * Math.sin(S.t * 2.7 - i * 1.1), -0.3 - 0.2 * i)); P.string(T0, tail, TN, f.dir(0, 1, 0));
  },
  hits: () => [[BODY, [0, 0, 0.1], 0.2, 1.3], [WG, [0.3, 0, 0], 0.2], [WG + 2, [-0.3, 0, 0], 0.2]], solid: () => {}, tall: () => 0.2,
};
export default plan;

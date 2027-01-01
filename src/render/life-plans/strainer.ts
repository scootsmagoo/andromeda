import { mixRgb, type Rgb } from '../../core/math';
import type { P3 } from '../life-mesh';
import type { LifePlan } from './kit/plan';
import { Legs, ring, windAt } from './kit/bits';
import { Feet, Frame, bow, clamp, lerp, lie, points, smoothstep, t3, turn } from './kit/pose';

/**
 * A feather duster on stilts, or a wood of them, all leaning into the wind with every feather out, catching what goes by. They walk to keep
 * up with the good air, on five thin legs, and shut from the top down if anybody shouts.
 */
interface G { a: Rgb; b: Rgb; tip: Rgb; arms: number; len: number; stem: number; barb: number; iris: Rgb }
const ARM = 10, SEG = 2, LEG = 1, ST = 11, AR = ST + 2, f = new Frame(t3(0, 0.8, 0).clone()), cup = new Frame(t3(0, 1.5, 0).clone()), legs = new Legs(ring(5, 0.07, 0.8), ring(5, 0.3, 0.62), ring(5, 0.34, 0)), stem = points(2);
const plan: LifePlan<G> = {
  id: 'strainer', role: 'herd', native: true, homes: { toxic: 1 }, voice: 'rustle', cell: 0.026,
  notes: ['Eats the air. Leaves it cleaner, for what that is worth here.', 'A whole wood of them will turn round if the wind does.', 'Shuts when it is startled, from the top down. Opens again when you have apologised.'],
  genes: (r, w) => { const c = r.pick([[[0.55, 0.1, 0.14], [0.95, 0.75, 0.4]], [[0.1, 0.25, 0.3], [0.65, 0.9, 0.5]], [[0.4, 0.3, 0.03], [0.2, 0.05, 0.03]], [[0.3, 0.1, 0.35], [0.95, 0.6, 0.75]]] as [Rgb, Rgb][]); return { a: mixRgb(c[0], w.coat.a, 0.12), b: mixRgb(c[1], w.glow, 0.15), tip: w.glow, arms: ARM, len: r.range(0.8, 1.15), stem: r.range(0.55, 0.9), barb: r.int(8, 11), iris: [0.9, 0.8, 0.3] }; },
  form: (_g, _r, w) => ({ size: w.size(1.5, 2.6), group: [7, 14], often: 0.7, habitat: 'any', shy: 4, fast: 2.5, voice: 0.3, young: true, most: [12, 34], bulk: { arche: 'stilt', T: 0.3, hip: 0.8, wide: 0.1, deep: 0.1 }, temper: [['docile', 2], ['skittish', 1]], hide: { kind: 'hide', fine: 1.5 } }),
  bones: (g) => [{ a: [0, 0.8, 0], b: [0, 0.95, 0], up: [0, 0, 1] }, ...legs.bones(), { a: [0, 0.85, 0], b: [0, 0.85 + g.stem / 2, 0], up: [0, 0, 1] }, { a: [0, 0.85 + g.stem / 2, 0], b: [0, 0.85 + g.stem, 0], up: [0, 0, 1] }, ...Array.from({ length: ARM }, (_, i) => { const a = (i / ARM) * 6.283, s = Math.sin(a), c = Math.cos(a), y = 0.85 + g.stem, L = g.len / SEG; return Array.from({ length: SEG }, (_, j) => ({ a: [s * (0.06 + L * j * 0.6), y + L * j * 0.8, c * (0.06 + L * j * 0.6)] as P3, b: [s * (0.06 + L * (j + 1) * 0.6), y + L * (j + 1) * 0.8, c * (0.06 + L * (j + 1) * 0.6)] as P3, up: [-s, 0.6, -c] as P3 })); }).flat()],
  build(c, g) {
    const y = 0.85 + g.stem; c.egg(0, [0, 0.82, 0], [0.095, 0.085, 0.095], { k: 0.04, c: g.a, skin: 0.6 }); for (let i = 0; i < 5; i++) { const b = LEG + i * 2; c.tube([b, b + 1], [legs.hip[i]!, legs.knee[i]!, legs.foot[i]!], [0.032, 0.02, 0.008], { sides: 6, sub: 5, c: g.a, skin: 0.5, ribs: 0.2 }); for (let j = 0; j < 4; j++) { const k = legs.knee[i]!, q = legs.foot[i]!, t = 0.25 + j * 0.2; c.leaf(b + 1, [lerp(k[0], q[0], t), lerp(k[1], q[1], t), lerp(k[2], q[2], t)], [k[0], -0.6, k[2]], [0, 1, 0], 0.07, 0.016, { c: g.b }); } }
    c.tube([ST, ST + 1], [[0, 0.85, 0], [0, 0.85 + g.stem / 2, 0], [0, y, 0]], [0.05, 0.036, 0.055], { sides: 8, sub: 6, ribs: 0.22, c: g.a, skin: 0.4 }); c.egg(ST + 1, [0, y + 0.02, 0], [0.095, 0.07, 0.095], { k: 0.03, c: g.b }); c.ball(ST + 1, [0, y + 0.075, 0], [0.05, 0.03, 0.05], { c: g.tip, glow: 1.3, gloss: 0.8 }, 8);
    for (let i = 0; i < ARM; i++) { const a = (i / ARM) * 6.283, s = Math.sin(a), k = Math.cos(a), at = (t: number): P3 => [s * (0.06 + g.len * t * 0.6), y + g.len * t * 0.8, k * (0.06 + g.len * t * 0.6)], b = AR + i * SEG; c.tube(Array.from({ length: SEG }, (_, j) => b + j), Array.from({ length: SEG + 1 }, (_, j) => at(j / SEG)), [0.02, 0.013, 0.004], { sides: 5, sub: 3, c: g.a });
      for (const e of [1, -1]) c.sheet(1, g.barb * 2, (u, v, o) => { const w = 0.17 * Math.sin(Math.PI * clamp(0.12 + v * 0.85, 0, 1)) * (Math.round(v * g.barb * 2) % 2 ? 0.45 : 1), p = at(0.06 + v * 0.94); o.set(p[0] + k * e * w * u - s * u * w * 0.35, p[1] + w * u * 0.25, p[2] - s * e * w * u - k * u * w * 0.35); }, (_u, v) => (v * SEG < 1 ? [b, b + 1, smoothstep(0.35, 0.5, v) * 0.5] : [b + 1, b, smoothstep(0.65, 0.5, v) * 0.5]), (u, v) => ({ c: mixRgb(mixRgb(g.a, g.b, v), g.b, u * 0.5), thin: 0.9, glow: u > 0.5 && v > 0.75 ? 0.6 : 0.04 })); }
  },
  steer({ w, h, life, walk, S }) { if (h.mood === 'flee') { S.n[60] = 1; return; } S.n[60] = Math.max(0, (S.n[60] ?? 0) - 0.01); const t = life.time.value, go = Math.sin(t * 0.06 + h.o.x) > 0.45, a = windAt(t) + Math.PI; w.tCrouch = w.tGraze = 0; if (go && Math.hypot(h.cx, h.cz) < h.owner.size * 0.4) { w.dx = Math.sin(a) + (h.cx + w.ox - w.x) * 0.05; w.dz = Math.cos(a) + (h.cz + w.oz - w.z) * 0.05; const l = Math.hypot(w.dx, w.dz) || 1; w.dx /= l; w.dz /= l; w.want = walk * 0.55; } },
  pose(P, S, g) {
    const F = (S.feet ??= new Feet(legs.home, { step: 0.42, lift: 0.13, time: 0.45, groups: [0, 1, 0, 1, 2], slack: 0.35 })), at = F.step(S), L = F.plane(lie), shut = S.ease(0, Math.max(S.flinch, (S.n[60] ?? 0) > 0.05 || S.mood === 'afraid' ? 1 : 0, S.limp, S.low * 0.7), (S.n[60] ?? 0) > 0.05 ? 5 : 0.8), sit = S.limp * 0.75, W = windAt(S.t) - S.head, gust = 0.7 + 0.3 * Math.sin(S.t * 0.6 + S.x * 0.05 + S.z * 0.03), wx = Math.sin(W), wz = Math.cos(W);
    f.set(t3(0, (L.y + 0.8 - 0.08 * shut) * (1 - sit) + 0.1 * sit, 0), turn(-L.ahead * 0.4, 0, -L.left * 0.4)); P.hang(0, f); legs.pose(P, LEG, f, at, 0);
    // Into the wind: the face of the flower turns to where dinner is coming from.
    const sx = S.spring(1, -wx * 0.16 * gust - 0.4 * sit, 0.5, 0.25), sz = S.spring(2, -wz * 0.16 * gust + S.v * -0.05, 0.5, 0.25), y = f.p.y + 0.05, half = g.stem / 2, drop = 1 - 0.8 * S.limp; stem[0]!.set(0, y, 0); stem[1]!.set(sx * 0.35, y + half * drop, sz * 0.35); stem[2]!.set(sx, y + g.stem * 0.97 * drop + 0.02, sz); P.string(ST, stem, 2, t3(0, 0, 1));
    const tip = 0.62 * (1 - shut) * gust, pitch = -wz * tip, roll = wx * tip; cup.q.copy(turn(pitch, 0, roll)); const open = lerp(1.02, 0.1, shut), seg = g.len / SEG, breathe = 0.05 * Math.sin(S.t * 0.9 + S.ph * 9);
    for (let i = 0; i < ARM; i++) { const a = (i / ARM) * 6.283, s = Math.sin(a), c = Math.cos(a), lag = 0.09 * Math.sin(S.t * 2.1 - i * 0.63 + S.ph * 9) * (1 - shut) * gust, o0 = open + breathe + lag, o1 = open * lerp(1.45, 0.2, shut) + lag * 1.6 + breathe, A = t3(s * 0.06, 0, c * 0.06).applyQuaternion(cup.q).add(stem[2]!), B = t3(s * Math.sin(o0) * seg, Math.cos(o0) * seg, c * Math.sin(o0) * seg).applyQuaternion(cup.q).add(A), C = t3(s * Math.sin(o1) * seg, Math.cos(o1) * seg, c * Math.sin(o1) * seg).applyQuaternion(cup.q).add(B), up = t3(-s, 0.6, -c).applyQuaternion(cup.q); P.seg(AR + i * SEG, A, B, t3().copy(up)); P.seg(AR + i * SEG + 1, B, C, up); } void bow;
  },
  hits: () => [[0, [0, 0.82, 0], 0.13, 1.3], [ST, [0, 1, 0], 0.1]], solid: (_S, _g, put) => put(0, 0, 0.1), tall: (_S, g) => 0.85 + g.stem,
};
export default plan;

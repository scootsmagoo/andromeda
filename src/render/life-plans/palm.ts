import { mixRgb, type Rgb } from '../../core/math';
import type { P3 } from '../life-mesh';
import type { LifePlan } from './kit/plan';
import { Feet, Frame, clamp, damp, lerp, lie, t3, turn } from './kit/pose';

/** Five fingers and nothing on the other end. It walks on the tips, drums when it is thinking, and holds itself up at you with the eye in the middle. What that means depends on which one it is. */
interface G { iris: Rgb; nail: Rgb; ring: Rgb; long: number[]; web: number; cuff: number; warts: number }
const ANG = [-1.25, -0.5, 0.12, 0.75, 2.35], B0 = 1, CUFF = 16, f = new Frame(t3(0, 0.5, 0).clone()), RAD = 0.6;
const base = (i: number): P3 => [Math.sin(ANG[i]!) * 0.22, 0.5, Math.cos(ANG[i]!) * 0.25], jn = (i: number, k: number): P3 => { const r = [0.24, 0.45, 0.62, 0.68][k]!, y = [0.5, 0.66, 0.32, 0.02][k]!; return [Math.sin(ANG[i]!) * r, y, Math.cos(ANG[i]!) * r]; }, out = (i: number): P3 => [Math.sin(ANG[i]!), 0, Math.cos(ANG[i]!)];
const plan: LifePlan<G> = {
  id: 'palm', role: 'small', homes: { terran: 0.8, ocean: 0.7, exotic: 1.2, toxic: 0.8 }, voice: 'clack', cell: 0.03,
  notes: ['There is only the one hand. Nobody has come back for it.', 'Holds itself up. This means stop, or hello.', 'Drums its fingers when kept waiting.'],
  genes: (r, w) => ({ iris: mixRgb([0.85, 0.55, 0.05], w.glow, r.range(0.2, 0.9)), nail: r.pick([[0.08, 0.06, 0.05], [0.6, 0.52, 0.4], [0.35, 0.06, 0.05]] as Rgb[]), ring: mixRgb(w.glow, [0.7, 0.5, 0.2], 0.5), long: [r.range(0.85, 1), r.range(0.95, 1.1), r.range(1, 1.15), r.range(0.95, 1.1), r.range(0.75, 0.9)], web: r.range(0, 1), cuff: r.int(7, 12), warts: r.int(3, 8) }),
  form: (_g, _r, w) => ({ size: w.size(1, 1.9), group: [2, 4], often: 0.4, habitat: 'any', shy: 3, fast: 6, voice: 0.3, curious: true, most: [10, 30], bulk: { arche: 'sprawler', T: 0.5, hip: 0.5, wide: 0.24, deep: 0.13 }, temper: [['docile', 2], ['territorial', 2], ['ambusher', 1]], hide: { kind: 'hide', fine: 1.5 } }),
  bones: () => [{ a: [0, 0.5, 0], b: [0, 0.5, 0.3] }, ...ANG.flatMap((_, i) => [0, 1, 2].map((k) => ({ a: k ? jn(i, k) : base(i), b: jn(i, k + 1), up: [out(i)[0] * 0.3, 1, out(i)[2] * 0.3] as P3 }))), { a: [0.02, 0.5, -0.22], b: [0.04, 0.5, -0.45] }],
  build(c, g) {
    c.egg(0, [0, 0.5, 0.02], [0.27, 0.115, 0.28], { k: 0.08 }).egg(0, [0.03, 0.49, -0.2], [0.17, 0.1, 0.14], { k: 0.09 }); c.egg(0, [0, 0.44, 0.03], [0.19, 0.06, 0.19], { c: [0.56, 0.4, 0.33], skin: 0.25, gloss: 0.35, k: 0.05 });
    ANG.forEach((_, i) => { const r = (i === 4 ? 0.085 : 0.072) * (0.9 + 0.1 * g.long[i]!), b = B0 + i * 3, p = [base(i), jn(i, 1), jn(i, 2), jn(i, 3)]; c.limb(b, base(i), jn(i, 1), r * 1.05, r, { k: 0.06 }).limb(b + 1, jn(i, 1), jn(i, 2), r, r * 0.84, { k: 0.03 }).limb(b + 2, jn(i, 2), [p[3]![0], 0.07, p[3]![2]], r * 0.84, r * 0.7, { k: 0.03 }); for (const k of [1, 2]) c.ball(b + k, jn(i, k), r * 1.1, { skin: 0.8, grain: 0.3 }, 9); const o = out(i), e = jn(i, 3); c.leaf(b + 2, [e[0] - o[0] * 0.01, 0.17, e[2] - o[2] * 0.01 + 0], [o[0] * 0.25, -1, o[2] * 0.25], [o[0], 0.3, o[2]], 0.18, 0.09, { c: g.nail, gloss: 0.75, cup: -0.5, fat: 0.35 }); c.ball(b + 1, [lerp(p[1]![0], p[2]![0], 0.5), lerp(p[1]![1], p[2]![1], 0.5), lerp(p[1]![2], p[2]![2], 0.5)], [r * 0.5, r * 0.5, r * 0.5], {}, 5); });
    // Underneath, where you would have lines.
    c.ball(0, [0, 0.415, 0.03], [0.135, 0.045, 0.1], { c: [0.5, 0.33, 0.28], gloss: 0.5 }, 12).eye(0, [0, 0.4, 0.03], 0.095, [0, -1, 0.05], g.iris); for (let i = 0; i < 9; i++) { const a = (i / 9) * 6.283; c.leaf(0, [Math.sin(a) * 0.12, 0.39, 0.03 + Math.cos(a) * 0.1], [Math.sin(a), -0.7, Math.cos(a)], [0, -1, 0.1], 0.075, 0.02, { c: g.ring, glow: 0.7 }); }
    for (let i = 0; i < g.warts; i++) { const a = i * 2.4, q = 0.17 * Math.sqrt((i + 0.5) / g.warts); c.ball(0, [Math.sin(a) * q, 0.605 - q * 0.15, Math.cos(a) * q], [0.03, 0.02, 0.03], { c: g.ring, glow: 0.5 }, 7); }
    c.tube(CUFF, [[0.02, 0.5, -0.22], [0.03, 0.5, -0.33], [0.04, 0.49, -0.4]], [0.12, 0.085, 0.07], { sides: 10, sub: 3 }); for (let i = 0; i < g.cuff; i++) { const a = (i / g.cuff) * 6.283; c.leaf(CUFF, [0.03 + Math.cos(a) * 0.07, 0.5 + Math.sin(a) * 0.07, -0.34], [Math.cos(a), Math.sin(a), -1.2], [0, 0, 1], 0.17, 0.08, { c: g.ring, thin: 0.7, glow: 0.15 }); }
  },
  steer({ w, h, S, pd, walk }) { S.kept = 0; if (h.mood !== 'flee' && h.mood !== 'charge' && !h.hot && pd < 8) { S.kept = 1; w.want = 0; w.tGraze = 0; const l = pd || 1; w.dx = S.px / l; w.dz = S.pz / l; w.want = 0.02; } else if (h.mood === 'graze' && w.want > 0.1) { const t = Math.sin(S.t * 0.9 + S.ph * 30); w.want = t > 0 ? walk * 2 : 0; } },
  pose(P, S, g) {
    const F = (S.feet ??= new Feet(ANG.map((a, i) => [Math.sin(a) * RAD * g.long[i]!, Math.cos(a) * RAD * g.long[i]!] as const), { step: 0.5, lift: 0.17, time: 0.2, groups: [0, 1, 0, 1, 2], slack: 0.35 })), at = F.step(S), L = F.plane(lie), cross = S.mood === 'cross' ? 1 : 0;
    // On its tips; held up at you; or on its back in the sun, open.
    const up = S.ease(0, S.limp > 0 || S.tame ? 0 : S.kept || (S.mood === 'wary' && S.v < 0.2) ? 1 : 0, 3.5), bask = S.ease(1, Math.max(S.v < 0.1 ? S.low : 0, S.limp), 1.6), go = clamp(S.v / S.walk, 0, 3), k = Math.max(up, bask), beat = Math.sin(S.t * 2.2 + S.ph * 9);
    const y = L.y + lerp(lerp(0.5, 0.48, up), 0.13, bask) + 0.012 * beat + S.spring(2, go > 0.2 ? 0.04 * Math.sin(S.falls * 1.7) : 0, 2.5, 0.4) - S.down * 0.16, pitch = lerp(-L.ahead * 0.8 + 0.12 * S.down + 0.1 * clamp(go, 0, 1), -1.5 + 0.1 * beat, up) * (1 - bask) + Math.PI * 0.97 * -bask;
    f.set(t3(0, y, lerp(0, -0.12, up)), turn(pitch, S.spring(3, S.look * 0.5 * (1 - k), 1.4, 0.5), S.spring(4, clamp(S.spin * 0.15, -0.35, 0.35), 1.3, 0.5) + up * 0.18 * Math.sin(S.t * 2.6) * (1 - cross))); P.hang(0, f);
    const wave = S.ease(5, up, 2), drum = (1 - k) * (S.v < 0.05 ? (S.pd < 30 && !S.tame ? 1 : S.now(7, 3)) : 0); let clicks = 0;
    for (let i = 0; i < 5; i++) {
      const b = B0 + i * 3, o = out(i), a = base(i), root = f.at(a[0], a[1], a[2]), tap = Math.max(0, Math.sin(S.t * 9 - (i < 4 ? i : 5) * 0.95)) ** 3 * 0.12 * drum * (i < 4 ? 1 : 0); if (tap > 0.06) clicks++;
      // Where the tip goes on the ground, and where it goes in the air: fingers open and shut, and count something.
      const e = at[i]!, tip = t3(e.x, e.y + 0.02 + tap, e.z), grip = cross * (0.5 + 0.4 * Math.sin(S.t * 6 + i)) + (1 - cross) * (0.12 + 0.1 * Math.sin(S.t * 2.1 - i * 0.7)) + bask * 0.25 * Math.sin(S.t * 0.7 + i * 1.3), r = lerp(0.84, 0.5, clamp(grip, 0, 1)) * g.long[i]!, air = f.at(a[0] + o[0] * (r - 0.1), 0.5 - 0.1 - 0.45 * clamp(grip, 0, 1), a[2] + o[2] * (r - 0.1)), hold = i === 4 && up > bask ? 0 : k; tip.lerp(air, hold); const wr = t3().copy(tip).sub(root), d = wr.length(); wr.divideScalar(d || 1);
      const bend = f.dir(0, 1, 0).lerp(t3(0, 1, 0), 1 - hold).normalize(), l1 = P.len(b), l2 = P.len(b + 1), l3 = P.len(b + 2), rest = Math.sqrt(Math.max(0, 1 - (Math.min(d, (l1 + l2 + l3) * 0.99) / (l1 + l2 + l3)) ** 2)), lift = rest * (l1 + l2 + l3) * 0.42, j1 = t3().copy(root).addScaledVector(wr, d * 0.3).addScaledVector(bend, lift), j2 = t3().copy(root).addScaledVector(wr, d * 0.74).addScaledVector(bend, lift * 0.72);
      P.seg(b, root, j1, bend, 1); P.seg(b + 1, j1, j2, bend, 1); P.seg(b + 2, j2, tip, t3().copy(bend).addScaledVector(wr, 0.6), 1);
    } if (clicks && !S.n[41] && S.pd < 20) S.say('tap'); S.n[41] = clicks ? 1 : 0; void wave; void damp;
    P.put(CUFF, f.at(0.02, 0.5, -0.22), t3q(f, turn(0.12 * beat, 0.25 * Math.sin(S.t * 1.1 + S.ph * 9) - S.spin * 0.1, 0)));
  },
  hits: () => [[0, [0, 0.42, 0.03], 0.13, 2], [0, [0, 0.52, 0], 0.26]],
  solid: (_S, _g, put) => put(0, 0, 0.24), tall: () => 0.7,
};
const t3q = (a: Frame, q: ReturnType<typeof turn>) => q.premultiply(a.q);
export default plan;

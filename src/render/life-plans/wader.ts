import { mixRgb, type Rgb } from '../../core/math';
import type { P3 } from '../life-mesh';
import type { LifePlan } from './kit/plan';
import { Feet, Frame, bow, lerp, lie, points, smoothstep, t3, turn } from './kit/pose';

/** Stands in the shallows on two reeds of legs, or one, with more neck than it can possibly have use for. Somebody at the end bows, and the bow goes down the line. */
interface G { neck: number; bill: number; spoon: number; crest: number; plume: number; iris: Rgb; bright: Rgb; body: number }
const N = 8, N0 = 5, HEAD = N0 + N, JAW = HEAD + 1, FISH = HEAD + 2, neck = points(N), f = new Frame(t3(0, 1.05, 0).clone()), HY = 1.22, HZ = 0.3;
const plan: LifePlan<G> = {
  id: 'wader', role: 'shore', sea: true, homes: { terran: 1, ocean: 1.3, exotic: 1 }, voice: 'reed', cell: 0.03,
  notes: ['Stands on one leg to keep the other for best.', 'The bow starts at one end and nobody knows who taught it them.', 'Most of it is neck. The neck is in no hurry.'],
  genes: (r, w) => ({ neck: r.range(0.17, 0.25), bill: r.range(0.24, 0.5), spoon: r.pick([0, 0, 1]), crest: r.int(2, 5), plume: r.int(4, 8), iris: [0.75, 0.42, 0.06], bright: mixRgb(mixRgb(w.coat.b, [0.5, 0.45, 0.4], 0.3), w.glow, 0.28), body: r.range(0.85, 1.2) }),
  form: (_g, _r, w) => ({ size: w.size(1.15, 2.1), group: [4, 10], often: 0.8, habitat: 'shore', wade: [-0.75, -0.12], shy: 9, fast: 3.4, voice: 0.4, young: true, bulk: { arche: 'ostrich', T: 0.5, hip: 1, wide: 0.2, deep: 0.18 }, temper: [['docile', 2], ['skittish', 1]], hide: { fine: 1.3, kind: 'fur' } }),
  bones: (g) => [{ a: [0, 1.05, 0], b: [0, 1.05, 0.3] }, ...[1, -1].flatMap((s) => [{ a: [s * 0.1, 0.98, 0] as P3, b: [s * 0.1, 0.5, -0.1] as P3, up: [0, 0, -1] as P3 }, { a: [s * 0.1, 0.5, -0.1] as P3, b: [s * 0.1, 0.02, 0] as P3, up: [0, 0, -1] as P3 }]),
    ...Array.from({ length: N }, (_, i) => ({ a: [0, HY + g.neck * i, HZ] as P3, b: [0, HY + g.neck * (i + 1), HZ] as P3, up: [0, 0, 1] as P3 })), { a: [0, HY + g.neck * N, HZ], b: [0, HY + g.neck * N, HZ + 0.2] }, { a: [0, HY + g.neck * N - 0.01, HZ + 0.05], b: [0, HY + g.neck * N - 0.01, HZ + 0.3] }, { a: [0, HY + g.neck * N, HZ + 0.1 + g.bill], b: [0, HY + g.neck * N, HZ + 0.3 + g.bill] }],
  build(c, g) {
    const k = g.body; c.egg(0, [0, 1.07, 0.02], [0.2 * k, 0.18 * k, 0.34], { k: 0.1, turn: [-0.25, 0, 0] }).egg(0, [0, 1.15, 0.24], [0.11, 0.13, 0.13], { k: 0.12 }).egg(0, [0, 1.06, -0.3], [0.1, 0.07, 0.16], { k: 0.1 });
    c.both((s, i) => { const b = 1 + i * 2, leg: Rgb = mixRgb([0.16, 0.1, 0.07], g.bright, 0.45); c.limb(b, [s * 0.1, 1.02, 0], [s * 0.1, 0.78, -0.05], 0.085, 0.035, { k: 0.07 }); c.tube([b, b + 1], [[s * 0.1, 0.85, -0.03], [s * 0.1, 0.5, -0.1], [s * 0.1, 0.03, 0]], [0.034, 0.02, 0.016], { sides: 7, sub: 4, c: leg, gloss: 0.3 }).ball(b + 1, [s * 0.1, 0.5, -0.1], 0.03, { c: leg }, 7);
      for (let t = -1; t < 2; t++) c.cone(b + 1, [s * 0.1, 0.03, 0], [s * 0.1 + t * 0.1, 0.008, 0.16 - Math.abs(t) * 0.04], 0.016, 0.006, { c: leg }, 5); c.cone(b + 1, [s * 0.1, 0.03, 0], [s * 0.1, 0.008, -0.09], 0.014, 0.005, { c: leg }, 5);
      // Folded wings, and what they are for: being seen.
      c.sheet(6, 4, (u, v, o) => o.set(s * (0.2 * k * Math.sin(0.5 + v * 1.5) + 0.02 - 0.06 * u * u), 1.22 - v * 0.24 - u * 0.06, 0.2 - u * 0.62), 0, (u) => ({ skin: 1 - u * 0.6, c: mixRgb(g.bright, [0.06, 0.05, 0.05], u * u), thin: 0.1 })); });
    for (let i = 0; i < g.plume; i++) { const t = i / (g.plume - 1) - 0.5; c.leaf(0, [t * 0.08, 1.09, -0.36], [t * 1.1, 0.35 - Math.abs(t) * 0.5, -1], [0, 1, 0.3], 0.42 - Math.abs(t) * 0.2, 0.09, { c: g.bright, thin: 0.5, bend: -0.25, lookAt: (q) => ({ glow: q > 0.75 ? 0.9 : 0 }) }); }
    c.tube(Array.from({ length: N }, (_, i) => N0 + i), Array.from({ length: N + 1 }, (_, i): P3 => [0, HY - 0.03 + g.neck * i + (i ? 0.03 : 0), HZ]), [0.1, 0.055, 0.042, 0.036, 0.033, 0.031, 0.03, 0.031, 0.036], { sides: 8, sub: 3, lookAt: (t) => (t > 0.72 ? { c: g.bright, skin: 0.5 } : {}) });
    const y = HY + g.neck * N; c.egg(HEAD, [0, y + 0.015, HZ + 0.03], [0.055, 0.052, 0.085], { k: 0.03 }); const bill: Rgb = mixRgb([0.08, 0.06, 0.05], g.bright, 0.5);
    c.tube(HEAD, [[0, y + 0.012, HZ + 0.08], [0, y + 0.005, HZ + 0.1 + g.bill * 0.6], [0, y - 0.012, HZ + 0.1 + g.bill]], [0.032, 0.016, g.spoon ? 0.034 : 0.006], { sides: 6, sub: 3, flat: g.spoon ? 2.4 : 1, c: bill, gloss: 0.6 }); c.tube(JAW, [[0, y - 0.012, HZ + 0.07], [0, y - 0.016, HZ + 0.1 + g.bill * 0.6], [0, y - 0.024, HZ + 0.09 + g.bill]], [0.026, 0.012, g.spoon ? 0.03 : 0.005], { sides: 6, sub: 3, flat: g.spoon ? 2.4 : 1, c: bill, gloss: 0.6 });
    c.both((s) => c.eye(HEAD, [s * 0.046, y + 0.03, HZ + 0.055], 0.021, [s, 0.1, 0.35], g.iris)); for (let i = 0; i < g.crest; i++) c.leaf(HEAD, [0, y + 0.06, HZ + 0.02 - i * 0.02], [(i - (g.crest - 1) / 2) * 0.25, 0.7, -1], [0, 1, 0.5], 0.2 - i * 0.015, 0.03, { c: g.bright, thin: 0.5, bend: 0.3 });
    c.ball(FISH, [0, y - 0.01, HZ + 0.1 + g.bill], [0.016, 0.03, 0.07], { c: [0.6, 0.64, 0.68], gloss: 1 }, 7).leaf(FISH, [0, y - 0.01, HZ + 0.04 + g.bill], [0, 0, -1], [1, 0, 0], 0.06, 0.05, { c: [0.5, 0.5, 0.55], gloss: 0.8 });
  },
  steer({ w, h, walk }) { if (h.mood === 'flee') return; w.tGraze = 0; if (w.want < walk * 0.7) w.want *= w.ph * 97 % 1 > 0.6 ? 0.5 : 0; },
  pose(P, S, g) {
    const F = (S.feet ??= new Feet([[0.1, 0], [-0.1, 0]], { step: 0.75, lift: 0.22, time: 0.75, groups: [0, 1], slack: 0.4 })), at = F.step(S), L = F.plane(lie), still = S.ease(0, S.v < 0.1 && S.limp < 0.1 && S.mood !== 'afraid' ? 1 : 0, 1.3), which = Math.floor(S.t / 17 + S.ph * 9) % 3, one = S.ease(1, still * (which < 2 ? 1 : 0), 0.9), side = which === 0 ? 1 : -1, low = Math.max(S.low * 0.55, S.limp * 0.8);
    const lean = S.spring(2, one * -side * 0.05, 0.6, 0.5), breath = Math.sin(S.t * 0.9 + S.ph * 9) * 0.008, y = L.y + lerp(1.03, 0.3, low) + breath, gust = Math.sin(S.t * 0.43 + S.x * 0.15) * 0.025; f.set(t3(lean * -1.6, y, 0), turn(-0.05 * S.v, 0, lean + gust)); P.hang(0, f);
    for (let i = 0; i < 2; i++) { const s = i ? -1 : 1, up = one * (s === side ? 0 : 1), e = t3().copy(at[i]!); e.lerp(f.at(s * 0.06, 0.68, 0.12), up); e.y += 0.02; P.reach(1 + i * 2, 2 + i * 2, f.at(s * 0.1, 0.98, 0), e, t3(0, 0.1, -1)); }
    // The bow: it starts at one end of the line every so often and passes along, by where each of them stands.
    const wave = Math.max(0, Math.sin((S.t / 23 - (S.x + S.z) * 0.012) * 6.283)) ** 8 * still, hunt = still * (1 - wave), cyc = (S.t / (9 + S.ph * 8) + S.ph * 5) % 1, strike = hunt * smoothstep(0.7, 0.715, cyc) * smoothstep(0.77, 0.735, cyc), got = cyc > 0.73 && cyc < 0.86 && Math.floor(S.t / (9 + S.ph * 8) + S.ph * 5) % 3 !== 1 ? 1 : 0, aim = hunt * smoothstep(0.55, 0.69, cyc) * smoothstep(0.9, 0.78, cyc), len = g.neck * N, sway = Math.sin(S.t * 0.5 + S.ph * 20);
    const root = f.at(0, HY, HZ - 0.02), yaw = S.spring(3, S.look + 0.5 * sway * 0.5 * (1 - aim), 0.9, 0.6), cy = Math.cos(yaw), sn = Math.sin(yaw), tall = len * lerp(0.86 + 0.1 * S.up, 0.45, aim * 0.8), fw = lerp(0.14, 0.62, aim); let hx = sn * fw + 0.06 * sway, hy = tall, hz = cy * fw;
    const deep = t3(sn * 0.55, L.y - root.y + 0.06, cy * 0.72); hx = lerp(hx, deep.x, strike); hy = lerp(hy, deep.y, strike); hz = lerp(hz, deep.z, strike); hx = lerp(hx, 0.25 * Math.sin(S.t * 2), wave); hy = lerp(hy, 0.05 + 0.1 * Math.sin(S.t * 2.1), wave); hz = lerp(hz, 0.7, wave);
    if (S.limp > 0) { hx = lerp(hx, 0.3, S.limp); hy = lerp(hy, -0.25, S.limp); hz = lerp(hz, 0.9, S.limp); }
    const k = strike > 0.3 ? 5 : 0.9, head = t3(S.spring(4, hx, k, 0.6), S.spring(5, hy, k, 0.6), S.spring(6, hz, k, 0.6)); const l = head.length(); if (l > len * 0.97) head.multiplyScalar((len * 0.97) / l); const slack = Math.sqrt(Math.max(0, 1 - Math.pow(l / len, 2))); head.add(root);
    bow(root, t3().copy(root).add(t3(-sn * 0.1, len * 0.4, 0.28 + slack * 0.5)), t3().copy(head).add(t3(-sn * 0.2, -len * (0.1 + 0.3 * (1 - aim)) + aim * 0.45 + wave * 0.5, -0.1 - slack * 0.55)), head, neck, N); P.string(N0, neck, N, t3(0, 0.15, 1));
    const dip = S.spring(7, lerp(0.12 + 0.4 * aim - S.up * 0.15, 1.15, Math.max(strike, wave * 0.6)), 2.2, 0.6); P.put(HEAD, head, turn(dip, yaw + sway * 0.15, 0.1 * sway)); const j = P.where(HEAD, P.bones[JAW]!.a as P3, t3()), gape = 0.03 + 0.25 * strike + (S.now(6, 0.6, 3) + got * 0.5 * Math.abs(Math.sin(S.t * 9))) * 0.16; P.put(JAW, j, turn(dip + gape, yaw + sway * 0.15, 0.1 * sway));
    const b = P.where(HEAD, P.bones[FISH]!.a as P3, t3()); if (got && strike < 0.5) P.put(FISH, b, turn(0, yaw + 1.5 + 0.5 * Math.sin(S.t * 21), 0.3)); else P.gone(FISH, b);
  },
  hits: (g) => [[HEAD, [0, HY + g.neck * N, HZ + 0.05], 0.1, 2], [0, [0, 1.07, 0], 0.27], [N0 + 2, [0, HY + g.neck * 2.5, HZ], 0.1, 1.3], [1, [0.1, 0.7, -0.05], 0.09, 0.6], [3, [-0.1, 0.7, -0.05], 0.09, 0.6]],
  solid: (_S, _g, put) => put(0, 0, 0.14), tall: () => 1.3,
};
export default plan;

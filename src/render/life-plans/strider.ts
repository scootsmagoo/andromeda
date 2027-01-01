import { mixRgb, type Rgb } from '../../core/math';
import type { P3 } from '../life-mesh';
import type { LifePlan } from './kit/plan';
import { Feet, Frame, bow, clamp, lerp, lie, points, smoothstep, t3, turn } from './kit/pose';

/**
 * Three legs as long as a house is high, and a body no larger than it has to be. It steps over trees, a leg at a time, browses what nobody
 * else can reach, and if you stand still underneath, a face comes all the way down to have a look at you.
 */
interface G { ring: number; knee: number; eye: number; frill: number; lamps: number; iris: Rgb; fat: number; beard: number }
const HIP: P3[] = [0, 1, 2].map((i) => { const a = (i / 3) * 6.283 + Math.PI; return [Math.sin(a) * 0.1, 1, Math.cos(a) * 0.1]; }), DIR = HIP.map((h) => [h[0] * 10, h[2] * 10] as const);
const FOOT = 0.4, NECK = 5, N0 = 7, HEAD = N0 + NECK, LEN = 0.155, neck = points(NECK), f = new Frame(t3(0, 1, 0).clone()), sway = { x: 0, z: 0 };
const kneeOf = (i: number, g: G): P3 => [DIR[i]![0] * (0.1 + g.knee), 0.66, DIR[i]![1] * (0.1 + g.knee)], ankle = (i: number): P3 => [DIR[i]![0] * FOOT, 0.03, DIR[i]![1] * FOOT];
const plan: LifePlan<G> = {
  id: 'strider', role: 'big', homes: { terran: 1, ocean: 0.7, exotic: 1.2 }, voice: 'bell', cell: 0.016,
  notes: ['Three legs, one at a time. Trees are something it steps over.', 'Eats the tops of trees and has never seen a trunk.', 'The head comes down to look at you. The rest stays where the weather is.'],
  genes: (r, w) => ({ ring: r.range(0.9, 1.25), knee: r.range(0.14, 0.26), eye: r.range(0.9, 1.25), frill: r.int(4, 7), lamps: r.int(5, 9), iris: mixRgb(w.glow, [0.9, 0.6, 0.15], r.next()), fat: r.range(0.85, 1.25), beard: r.int(3, 6) }),
  form: (_g, _r, w) => ({ size: Math.min(9.5, w.size(6.2, 9)), group: [1, 3], often: 0.3, shy: 3, fast: 3, voice: 0.6, habitat: 'any', most: [6, 20], bulk: { arche: 'stilt', T: 0.16, hip: 1, wide: 0.11, deep: 0.1 }, temper: [['docile', 1]], hide: { fine: 2.4, kind: 'hide' } }),
  bones: (g) => [{ a: [0, 1, 0], b: [0, 1, 0.2] }, ...[0, 1, 2].flatMap((i) => { const k = kneeOf(i, g), up: P3 = [DIR[i]![0], 0, DIR[i]![1]]; return [{ a: HIP[i]!, b: k, up }, { a: k, b: ankle(i), up }]; }),
    ...Array.from({ length: NECK }, (_, i) => ({ a: [0, 0.97 - 0.04 * i, 0.09 + LEN * i] as P3, b: [0, 0.97 - 0.04 * (i + 1), 0.09 + LEN * (i + 1)] as P3 })), { a: [0, 0.97 - 0.04 * NECK, 0.09 + LEN * NECK], b: [0, 0.97 - 0.04 * NECK, 0.2 + LEN * NECK] }],
  build(c, g) {
    const bone: Rgb = [0.3, 0.26, 0.2];
    c.egg(0, [0, 1.03, -0.02], [0.115 * g.fat, 0.085, 0.14 * g.fat], { k: 0.05 }).egg(0, [0, 1.1, -0.04], [0.07, 0.06, 0.09], { k: 0.06 }).egg(0, [0, 0.95, 0], [0.075 * g.ring, 0.06, 0.08 * g.ring], { k: 0.04 });
    for (let i = 0; i < 3; i++) {
      const h = HIP[i]!, k = kneeOf(i, g), a = ankle(i), b = 1 + i * 2, [x, z] = DIR[i]!;
      c.limb(b, [h[0] * 0.5, 1.01, h[2] * 0.5], [lerp(h[0], k[0], 0.3), lerp(1, k[1], 0.3), lerp(h[2], k[2], 0.3)], 0.05, 0.026, { k: 0.06 });
      c.tube([b, b + 1], [[lerp(h[0], k[0], 0.15), lerp(1, k[1], 0.15), lerp(h[2], k[2], 0.15)], k, a], [0.028, 0.021, 0.013], { sides: 9, sub: 6 });
      c.ball(b, k, [0.027, 0.03, 0.027], { c: bone, gloss: 0.4 }); c.ball(b + 1, [a[0], 0.02, a[2]], [0.03, 0.022, 0.03], {});
      for (let t = -1; t < 2; t++) { const q = Math.atan2(x, z) + t * 0.85; c.cone(b + 1, [a[0], 0.022, a[2]], [a[0] + Math.sin(q) * 0.085, 0.004, a[2] + Math.cos(q) * 0.085], 0.017, 0.006, { c: bone, gloss: 0.3 }, 6); }
      // Tassels at the knee, that the wind has.
      if (!c.far) for (let t = 0; t < 4; t++) { const q = t * 1.57; c.leaf(b + 1, [k[0], k[1] - 0.005, k[2]], [Math.sin(q) * 0.3 + x * 0.2, -1, Math.cos(q) * 0.3 + z * 0.2], [Math.sin(q), 0.2, Math.cos(q)], 0.1, 0.018, { thin: 0.3, skin: 0.8 }); }
    }
    // What the neck comes out of, and a row of lamps under the rim.
    for (let i = 0; i < g.lamps; i++) { const q = (i / g.lamps) * 6.283; c.ball(0, [Math.sin(q) * 0.1 * g.fat, 0.975, Math.cos(q) * 0.115 * g.fat], 0.013, { c: [0.9, 0.85, 0.7], glow: 1.6, gloss: 0.7 }, 7); }
    for (let i = 0; i < g.frill; i++) { const t = i / (g.frill - 1) - 0.5; c.leaf(0, [0, 1.12 - Math.abs(t) * 0.05, -0.05 + t * 0.14], [t * 0.5, 1, -0.55], [0, 0.4, 1], 0.14 * (1 - Math.abs(t) * 0.6), 0.055, { thin: 0.5, skin: 1, glow: 0.1, cup: 0.5, bend: -0.2 }); }
    const np = (i: number): P3 => [0, 0.97 - 0.04 * i, 0.09 + LEN * i]; c.tube([7, 8, 9, 10, 11], [0, 1, 2, 3, 4, 5].map(np), [0.035, 0.024, 0.019, 0.017, 0.018, 0.022], { sides: 9, sub: 4, ribs: 0.05 });
    const h = np(NECK), e = 0.021 * g.eye; c.egg(HEAD, [0, h[1], h[2] + 0.02], [0.036, 0.03, 0.05], { k: 0.02 }).egg(HEAD, [0, h[1] - 0.008, h[2] + 0.06], [0.022, 0.016, 0.032], { k: 0.03 });
    c.both((s) => { c.eye(HEAD, [s * 0.028, h[1] + 0.014, h[2] + 0.03], e, [s * 0.75, 0.1, 0.7], g.iris); c.leaf(HEAD, [s * 0.026, h[1] + 0.03, h[2] - 0.005], [s * 0.8, 0.5, -0.6], [0, 1, 0.3], 0.08, 0.03, { thin: 0.5, cup: 0.5 }); });
    for (let i = 0; i < g.beard; i++) { const t = i / Math.max(1, g.beard - 1) - 0.5; c.tube(HEAD, [[t * 0.03, h[1] - 0.02, h[2] + 0.075], [t * 0.06, h[1] - 0.05, h[2] + 0.085], [t * 0.08, h[1] - 0.085 - 0.02 * (i % 2), h[2] + 0.08]], [0.004, 0.003, 0.0035], { sides: 4, sub: 2, c: [0.7, 0.6, 0.5], lookAt: (q) => ({ glow: q > 0.8 ? 1.2 : 0 }) }); }
  },
  pose(P, S) {
    const F = (S.feet ??= new Feet(DIR.map(([x, z]) => [x * FOOT, z * FOOT] as const), { step: 0.95, lift: 0.3, time: 1.15 + 0.06 * S.s, groups: [0, 1, 2], slack: 0.35, heavy: 1 })), at = F.step(S), L = F.plane(lie);
    // The body leans over whichever feet are down before the other one goes up.
    let sx = 0, sz = 0, n = 0; for (let i = 0; i < 3; i++) { const w = 1 - 0.75 * Math.sqrt(F.air[i]!); sx += at[i]!.x * w; sz += at[i]!.z * w; n += w; }
    sway.x = S.spring(0, clamp(sx / n, -0.3, 0.3) * 0.5, 0.35, 0.7); sway.z = S.spring(1, clamp(sz / n, -0.4, 0.4) * 0.5, 0.35, 0.7);
    const sit = Math.max(S.low * 0.72, S.limp * 0.8), bob = Math.sin(S.t * 0.5 + S.ph * 20) * 0.008, near = S.tame ? 0 : smoothstep(3.6, 2.2, S.pd / S.s) * (S.v < S.walk * 0.4 ? 1 : 0) * (S.mood === 'afraid' || S.mood === 'cross' ? 0 : 1), ask = S.ease(4, near, 0.9);
    const y = L.y + (0.97 - 0.02 * Math.abs(sway.x)) * (1 - sit) + 0.1 * sit + bob - ask * 0.1 - S.flinch * 0.05;
    f.set(t3(sway.x, y, sway.z), turn(-L.ahead * 0.3 + sway.z * 0.2 + ask * 0.12 - S.up * 0.05, 0, -sway.x * 0.35 - L.left * 0.3)); P.hang(0, f);
    for (let i = 0; i < 3; i++) { const h = HIP[i]!, a = at[i]!, k = P.reach(1 + i * 2, 2 + i * 2, f.at(h[0], h[1], h[2]), t3(a.x, a.y + 0.03 + 0.02 * F.air[i]!, a.z), t3(DIR[i]![0], 0.5 + sit * 1.5, DIR[i]![1])); void k; }
    // The face: tucked up under the chin on the march, out among the leaves to eat, or all the way down to see who that is.
    const root = f.at(0, 0.97, 0.09), browse = S.ease(5, S.down, 0.7), idle = S.t * 0.21 + S.ph * 30, wx = Math.sin(idle) * 0.25 + Math.sin(S.look) * 0.3, tx = t3(wx, lerp(y - 0.03 + S.up * 0.12 + 0.05 * Math.sin(idle * 1.7), y - 0.24 + 0.07 * Math.sin(idle * 3.1), browse), sway.z + lerp(0.5, 0.62, browse));
    if (ask > 0.01) { const q = S.local(S.x + S.px, S.z + S.pz, S.y); const d = Math.max(0.05, Math.hypot(q.x, q.z)), off = Math.max(0.02, d - 2.4 / S.s), gx = (q.x / d) * off, gz = (q.z / d) * off; tx.lerp(t3(gx, L.y + 2.1 / S.s + 0.008 * Math.sin(S.t * 1.3), gz), ask); }
    const hx = S.spring(6, tx.x, 0.6, 0.6), hy = S.spring(7, tx.y, 0.6, 0.6), hz = S.spring(8, tx.z, 0.6, 0.6), head = t3(hx, hy, hz).sub(root), l = head.length(), most = LEN * NECK * 0.985; if (l > most) head.multiplyScalar(most / l); head.add(root);
    const slack = Math.max(0, 1 - l / most); bow(root, t3().copy(root).add(f.dir(0, lerp(0.1, -0.16, ask) - slack * 0.45, 0.3)), t3().copy(head).add(t3(0, 0.12 + slack * 0.45, -0.12 - slack * 0.2)), head, neck, NECK);
    P.string(N0, neck, NECK, t3(0, 1, -0.2));
    // It looks where it is going, or where you are.
    const to = ask > 0.3 && S.pd < 60 ? S.local(S.x + S.px, S.z + S.pz, S.y + 1.6).sub(head) : t3(Math.sin(S.look) + wx, -0.25 - 0.5 * browse + S.up * 0.3, 1); P.put(HEAD, head, turn(clamp(-Math.atan2(to.y, Math.hypot(to.x, to.z)), -1, 1), Math.atan2(to.x, to.z), ask * 0.25 * Math.sin(S.t * 0.7)));
  },
  hits: () => [[HEAD, [0, 0.77, 0.89], 0.06, 1.8], [0, [0, 1.03, 0], 0.15], [1, [HIP[0]![0], 0.85, HIP[0]![2]], 0.06, 0.6], [3, [HIP[1]![0], 0.85, HIP[1]![2]], 0.06, 0.6], [5, [HIP[2]![0], 0.85, HIP[2]![2]], 0.06, 0.6]],
  solid(S, _g, put) { if (S.feet) for (const p of S.feet.at) if (p.y < 0.12) put(p.x, p.z, 0.035); }, tall: () => 1,
  saddle: () => ({ bone: 0, at: [0, 1.135, 0.02], half: 0.035, nose: 0.4, brow: 1, speed: 0.9 }),
};
export default plan;

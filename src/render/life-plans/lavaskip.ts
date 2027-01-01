import { mixRgb, type Rgb } from '../../core/math';
import type { P3 } from '../life-mesh';
import type { LifePlan } from './kit/plan';
import { Legs, scale } from './kit/bits';
import { Feet, Frame, clamp, lerp, lie, smoothstep, t3, turn } from './kit/pose';

/**
 * Six dishes of fired clay on six long legs, and not much in the middle. It stands on the lava as a fly stands on a pond, and gets about by
 * not being anywhere for long: a run, a hop, a hop, a longer hop, and a splash of orange each time. They race. There are favourites.
 */
interface G { dish: Rgb; shell: Rgb; hot: Rgb; iris: Rgb; tail: number; fan: number; reach: number; spots: number }
interface K { t: number; T: number; H: number; left: number; rest: number }
const LEG = 1, TL = 13, f = new Frame(t3(0, 0.42, 0).clone()), A = [0.5, 1.45, 2.5, -0.5, -1.45, -2.5];
const legs = new Legs(A.map((a): P3 => [Math.sin(a) * 0.1, 0.42, Math.cos(a) * 0.16]), A.map((a): P3 => [Math.sin(a) * 0.42, 0.66, Math.cos(a) * 0.46]), A.map((a): P3 => [Math.sin(a) * 0.74, 0.03, Math.cos(a) * 0.78]));
const plan: LifePlan<G> = {
  id: 'lavaskip', role: 'small', native: true, homes: { molten: 1 }, voice: 'chirr', cell: 0.022,
  notes: ['Stands on lava. Does not stand on it for long.', 'Skips like a flat stone, seven or eight times. The record is thought to be eleven.', 'Its feet are pottery, and it bakes itself a new set every year.'],
  genes: (r, w) => ({ dish: mixRgb(r.pick([[0.5, 0.2, 0.1], [0.55, 0.45, 0.36], [0.16, 0.16, 0.2]] as Rgb[]), w.rock, 0.15), shell: mixRgb(r.pick([[0.08, 0.26, 0.3], [0.3, 0.06, 0.05], [0.06, 0.06, 0.08], [0.34, 0.28, 0.1]] as Rgb[]), w.coat.a, 0.12), hot: [1, 0.36, 0.06], iris: [1, 0.85, 0.3], tail: r.range(0.35, 0.6), fan: r.int(3, 6), reach: r.range(0.9, 1.12), spots: r.int(4, 8) }),
  form: (_g, _r, w) => ({ size: w.size(1, 1.6), group: [5, 10], often: 0.9, habitat: 'shore', wade: [-0.3, 1.1], shy: 5, fast: 6, voice: 0.3, most: [14, 34], bulk: { arche: 'stilt', T: 0.4, hip: 0.42, wide: 0.13, deep: 0.1 }, temper: [['skittish', 1], ['docile', 1]], hide: { kind: 'scale', fine: 1.6 } }),
  bones: (g) => [{ a: [0, 0.42, 0], b: [0, 0.42, 0.2] }, ...legs.bones(), { a: [0, 0.44, -0.2], b: [0, 0.44 + g.tail * 0.5, -0.2 - g.tail], up: [0, 1, 0] }],
  build(c, g) {
    c.egg(0, [0, 0.43, -0.02], [0.125, 0.09, 0.24], { c: g.shell, skin: 0.35, gloss: 0.85, k: 0.04 }).egg(0, [0, 0.45, 0.2], [0.09, 0.075, 0.1], { c: g.shell, skin: 0.35, gloss: 0.85, k: 0.04 }); for (let i = 0; i < 5; i++) c.sheet(8, 2, (u, v, o) => { const a = (u - 0.5) * 2.5, z = 0.12 - i * 0.075 - v * 0.085, r = 0.135 * Math.sqrt(Math.max(0.05, 1 - ((z + 0.03) / 0.27) ** 2)) + 0.012 * v; o.set(Math.sin(a) * r, 0.435 + Math.cos(a) * r * 0.74, z); }, 0, (_u, v) => ({ c: v > 0.9 ? g.hot : g.shell, glow: v > 0.9 ? 0.7 : 0, gloss: 0.9, skin: v > 0.9 ? 0 : 0.3 })); for (let i = 0; i < g.spots; i++) c.both((s) => c.ball(0, [s * 0.12, 0.43, 0.12 - i * 0.05], 0.012, { c: g.hot, glow: 1.8 }, 6));
    c.both((s) => { c.eye(0, [s * 0.065, 0.5, 0.25], 0.036, [s * 0.6, 0.5, 0.7], g.iris); c.tube(0, [[s * 0.04, 0.47, 0.28], [s * 0.1, 0.58, 0.4], [s * 0.2, 0.55, 0.52]], [0.01, 0.006, 0.009], { c: g.shell, sides: 4, sub: 3 }); });
    for (let i = 0; i < 6; i++) { const b = LEG + i * 2, h = legs.hip[i]!, k = legs.knee[i]!, p = legs.foot[i]!; c.tube([b, b + 1], [h, k, [p[0], 0.08, p[2]]], [0.03, 0.02, 0.014], { c: g.shell, sides: 6, sub: 4, skin: 0.3, gloss: 0.6 }); c.ball(b, k, 0.026, { c: g.dish }, 6);
      // The dish, glazed underneath, and glowing from the last time it was down.
      for (const top of [1, 0]) c.sheet(14, 3, (u, v, o) => { const a = u * 6.2832, r = v * 0.125 * (1 + 0.04 * Math.cos(a * 7)); o.set(p[0] + Math.sin(a) * r, 0.012 + 0.045 * v * v + (top ? 0.014 * (1.2 - v) : 0), p[2] + Math.cos(a) * r); }, b + 1, (_u, v) => (top ? { c: scale(g.dish, v > 0.85 ? 1.35 : 1), grain: 0.4, gloss: 0.3 } : { c: g.hot, glow: 1.5 * (1 - v * 0.5) }), true); c.cone(b + 1, [p[0], 0.02, p[2]], [p[0], 0.1, p[2]], 0.035, 0.014, { c: g.dish }, 7); }
    for (let i = 0; i < g.fan; i++) { const t = g.fan > 1 ? i / (g.fan - 1) - 0.5 : 0; c.leaf(TL, [0, 0.44, -0.2], [t * 1.3, 0.55 - Math.abs(t) * 0.3, -1], [0, 1, 0.5], g.tail * 1.1, 0.13, { lookAt: (q) => ({ c: q > 0.75 ? g.hot : g.shell, glow: q > 0.75 ? 0.9 : 0 }), thin: 0.6, skin: 0.2 }); }
  },
  begin(S) { S.kept = { t: -1, T: 1, H: 1, left: 0, rest: 2 + S.ph * 9 } satisfies K; },
  march(h, life, dt, _g, of) {
    if (h.d > 260) return; const g = Math.max(2, life.body.def.gravity); for (const w of h.list) {
      if (!w.seen || w.fall) continue; const S = of(w), k = S.kept as K; if (w.rein && !h.hot) { k.t = -1; w.lift = 0; continue; } k.rest -= dt;
      if (k.t < 0) { w.lift = 0; if (k.left > 0 && w.v > 2) { k.H = w.s * (0.22 + 0.13 * k.left * (0.6 + 0.4 * S.ph)); k.T = 2 * Math.sqrt((2 * k.H) / g); k.t = 0; k.left--; S.say(w.h0 < 2.5 ? 'sizzle' : 'tik'); S.n[60] = w.h0 < 2.5 ? 1 : 0; if (w.d < 130) life.dust(w.p, w.s * 0.2); } else if (k.left > 0) { /* still getting up speed */ if (k.rest < -3) k.left = 0; } else if (k.rest < 0 && (h.mood === 'graze' || h.mood === 'flee')) { k.left = 5 + Math.floor(4 * S.ph); k.rest = 6 + 15 * ((S.ph * 7.7 + life.time.value * 0.13) % 1); } }
      else { k.t += dt; const u = Math.min(1, k.t / k.T); w.lift = 4 * u * (1 - u) * k.H; if (u >= 1) k.t = -1; }
    }
  },
  steer({ w, h, S, life, walk }) { const k = S.kept as K; w.tCrouch = w.tGraze = 0; if (k.left > 0 || k.t >= 0) { if (h.mood !== 'flee') { const a = h.o.x + Math.floor(life.time.value / 9) * 2.4, far = Math.hypot(w.x, w.z) > h.owner.size * 0.35, q = far ? Math.atan2(-w.x, -w.z) : a + S.ph * 0.4; w.dx = Math.sin(q); w.dz = Math.cos(q); } w.want = Math.max(w.want, walk * 5); } else if (w.want > 0) w.want = Math.max(w.want, walk * 0.8); },
  pose(P, S, g) {
    const k = S.kept as K, F = (S.feet ??= new Feet(legs.home.map(([x, z]) => [x * g.reach, z * g.reach] as const), { step: 0.55, lift: 0.14, time: 0.22, groups: [0, 1, 0, 1, 0, 1], slack: 0.3 })), at = F.step(S), L = F.plane(lie), air = k.t >= 0 && !S.tame ? Math.sin(Math.PI * clamp(k.t / k.T, 0, 1)) : 0, sq = S.spring(0, k.t >= 0 ? 0.06 : -0.05 * (S.v > 2 ? 1 : 0), 2.4, 0.3), sit = Math.max(S.low * 0.5, S.limp * 0.8);
    // Nobody puts all six down for long: two of them are always being aired.
    const beat = S.t * 1.6 + S.ph * 9; for (let i = 0; i < 6; i++) { const p = at[i]!, e = Math.max(0, Math.sin(beat - i * 2.1) - 0.5) * 2 * (S.v < 0.3 ? 1 : 0) * (1 - S.limp); p.y += 0.16 * e; if (air > 0) { const a = A[i]!; p.lerp(t3(Math.sin(a) * 0.62, 0.16 + 0.1 * Math.sin(a * 3), Math.cos(a) * 0.62 - 0.14), smoothstep(0, 0.35, air)); } }
    f.set(t3(0, lerp(L.y, 0, air) + (0.42 + sq + 0.015 * Math.sin(S.t * 2.2 + S.ph * 9)) * (1 - sit) + 0.1 * sit, 0), turn(-L.ahead * 0.6 * (1 - air) + S.spring(1, k.t >= 0 ? (k.t / k.T - 0.5) * 0.7 : 0, 2, 0.4) - S.up * 0.12, 0, S.spring(2, S.spin * 0.12, 1.5, 0.4) - L.left * 0.6 * (1 - air))); P.hang(0, f); legs.pose(P, LEG, f, at, 0.05, 1);
    const up = S.spring(3, 0.35 + 0.35 * air + 0.3 * S.up + 0.06 * Math.sin(S.t * 1.7 + S.ph), 1.3, 0.3); P.seg(TL, f.at(0, 0.44, -0.2), f.at(-S.spin * 0.07, 0.44 + Math.sin(up) * g.tail * 1.1, -0.2 - Math.cos(up) * g.tail * 1.1), f.dir(0, 1, 0));
  },
  hits: () => [[0, [0, 0.45, 0.1], 0.14, 1.3], [0, [0, 0.43, -0.12], 0.13]], solid: () => {}, tall: () => 0.6,
};
export default plan;

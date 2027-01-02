import { mixRgb, type Rgb } from '../../core/math';
import type { P3 } from '../life-mesh';
import type { LifePlan } from './kit/plan';
import { Legs, ring, shard } from './kit/bits';
import { Feet, Frame, clamp, lerp, lie, smoothstep, t3, turn } from './kit/pose';

/**
 * Lightning hits sand and leaves glass. Some of it got up. Eight legs drawn out as fine as thermometer tubes, a flask for a body, and
 * whatever colour it had for breakfast. At noon the ground is too hot to stand on, so it stands on four of them, and then on the other four.
 */
interface G { wine: Rgb; glass: Rgb; neck: number; bulb: number; rings: number; reach: number; hat: number; iris: Rgb }
const LEGS = 8, N = 6, LEG = 1, DROP = LEG + 16, f = new Frame(t3(0, 0.5, 0).clone());
const legs = new Legs(ring(LEGS, 0.1, 0.5, 0.39), ring(LEGS, 0.52, 0.86, 0.39), ring(LEGS, 0.86, 0, 0.39));
const plan: LifePlan<G> = {
  id: 'glasswalk', role: 'small', native: true, homes: { desert: 1 }, voice: 'rim', cell: 0.02,
  notes: ['Made of glass all the way through. You can see what it is thinking, and it is thinking about its feet.', 'Rings when it is touched. Please do not touch it hard.', 'Found where lightning has been. Is not sure about you.'],
  genes: (r, w) => ({ wine: mixRgb(r.pick([[0.6, 0.05, 0.08], [0.06, 0.3, 0.5], [0.65, 0.35, 0.03], [0.1, 0.42, 0.2], [0.34, 0.08, 0.5]] as Rgb[]), w.glow, r.range(0, 0.3)), glass: mixRgb([0.62, 0.72, 0.7], w.glow, r.range(0.04, 0.14)), neck: r.range(0.14, 0.34), bulb: r.range(0.17, 0.23), rings: r.int(2, 5), reach: r.range(0.9, 1.1), hat: r.int(0, 2), iris: [0.05, 0.05, 0.06] }),
  form: (_g, _r, w) => ({ size: w.size(0.8, 1.5), group: [5, 10], often: 0.6, habitat: 'open', shy: 4, fast: 4.5, voice: 0.25, curious: true, most: [12, 30], bulk: { arche: 'stilt', T: 0.35, hip: 0.5, wide: 0.17, deep: 0.17 }, temper: [['docile', 2], ['skittish', 1]], hide: { kind: 'hide', pattern: 0, strong: 0.2 } }),
  bones: () => [{ a: [0, 0.5, 0], b: [0, 0.5, 0.2] }, ...legs.bones(), { a: [0, 0.52, 0], b: [0, 0.4, 0] }],
  build(c, g) {
    const G0 = { c: g.glass, gloss: 1, thin: 1, glow: 0.07 }, B = g.bulb;
    // The flask is blown round what is in it: wine to the line, then light, then lip.
    c.sheet(18, 12, (u, v, o) => { const a = u * 6.283, y = lerp(-1, 1, v), r = v < 0.72 ? Math.sqrt(Math.max(0.0004, 1 - y * y * 0.98)) * B : lerp(Math.sqrt(1 - 0.44 * 0.44 * 0.98) * B, 0.05 + 0.03 * smoothstep(0.93, 1, v), smoothstep(0.72, 0.88, v)); o.set(Math.sin(a) * r, 0.5 + (v < 0.72 ? y * B : 0.44 * B + (v - 0.72) * (g.neck + 0.1) * 3.3), Math.cos(a) * r); }, 0, (u, v) => { const wine = v < 0.56, line = Math.abs(v - 0.56) < 0.03, hi = Math.abs(u - 0.2) < 0.045 && v > 0.3; return hi ? { c: [0.95, 0.98, 1], gloss: 1, glow: 0.5 } : { c: line ? mixRgb(g.wine, [0.9, 0.9, 0.9], 0.4) : wine ? g.wine : g.glass, gloss: 1, thin: 1, glow: wine ? 0.55 : 0.1 }; }, true);
    c.ball(0, [0, 0.47, 0], 0.045, { c: [1, 0.92, 0.75], glow: 2, gloss: 1 }, 8);
    for (let i = 0; i < g.rings; i++) c.tube(0, Array.from({ length: 11 }, (_, k): P3 => { const a = (k / 10) * 6.283, y = 0.72 + i * 0.045; return [Math.sin(a) * 0.07, 0.5 + 0.1 + (y - 0.72) + g.neck * 0.3, Math.cos(a) * 0.07]; }), 0.009, { ...G0, sides: 4, sub: 1, c: mixRgb(g.glass, g.wine, 0.5), glow: 0.3 });
    if (g.hat) for (let i = 0; i < 5; i++) { const a = i * 1.257; shard(c, 0, [Math.sin(a) * 0.03, 0.5 + 0.44 * B + g.neck * 0.85, Math.cos(a) * 0.03], [Math.sin(a) * 0.6, 1, Math.cos(a) * 0.6], 0.13 + 0.05 * (i % 2), 0.014, { ...G0, glow: 0.4 }, 4); } else c.ball(0, [0, 0.5 + 0.44 * B + g.neck * 0.95, 0], 0.045, { ...G0, glow: 0.3 }, 8);
    c.both((s) => c.ball(0, [s * B * 0.42, 0.57, B * 0.86], [0.024, 0.03, 0.014], { c: g.iris, gloss: 1 }, 7));
    for (let i = 0; i < LEGS; i++) { const b = LEG + i * 2, k = legs.knee[i]!; c.tube([b, b + 1], [legs.hip[i]!, k, legs.foot[i]!], [0.022, 0.013, 0.0035], { ...G0, sides: 6, sub: 5 }); c.ball(b, k, 0.024, { ...G0, c: mixRgb(g.glass, g.wine, 0.6), glow: 0.4 }, 7); }
    c.ball(DROP, [0, 0.33, 0], [0.04, 0.05, 0.04], { c: g.wine, gloss: 1, glow: 0.9 }, 8);
  },
  steer({ w, h, S, life, pd, walk }) {
    w.tCrouch = 0; w.tGraze = 0; if (h.mood === 'flee') return; const me = life.player.speed;
    // Still, when something heavy goes by: it is how things made of glass get old.
    if (pd < 9 && me > 2.4) { w.want = 0; if (S.n[61] !== 1) { S.n[61] = 1; S.say('sing'); } } else if (pd > 14) S.n[61] = 0; else if (w.want > 0) w.want = Math.max(w.want, walk * 0.5);
  },
  pose(P, S, g) {
    const F = (S.feet ??= new Feet(legs.home.map(([x, z]) => [x * g.reach, z * g.reach] as const), { step: 0.5, lift: 0.16, time: 0.3, groups: [0, 1, 0, 1, 0, 1, 0, 1], slack: 0.3 })), at = F.step(S), L = F.plane(lie), hot = S.ease(0, clamp((S.sun.y - 0.35) * 3, 0, 1) * (S.v < 0.1 ? 1 : 0) * (1 - S.limp) * (S.tame ? 0.4 : 1), 1.5), cold = S.pd < 9 && S.pd > 0 && S.n[61] === 1 ? 1 : 0, beat = Math.floor(S.t * 0.55 + S.ph * 3), part = (S.t * 0.55 + S.ph * 3) % 1, lift = Math.sin(Math.PI * smoothstep(0.05, 0.9, part)) * hot * (1 - cold), sit = Math.max(S.low * 0.55, S.limp * 0.8);
    for (let i = 0; i < LEGS; i++) if (i % 2 === (beat & 1) && F.air[i]! <= 0) at[i]!.y += 0.2 * lift;
    const y = (L.y + 0.5 + 0.06 * hot + 0.012 * Math.sin(S.t * 2 + S.ph * 9) * (1 - cold)) * (1 - sit) + 0.2 * sit, sl = S.spring(1, clamp(S.spin * 0.1 + (beat & 1 ? 0.05 : -0.05) * hot, -0.25, 0.25), 1.2, 0.25), no = S.spring(2, clamp((S.ease(3, S.v, 2) - S.v) * 0.12, -0.25, 0.25), 1.2, 0.25); f.set(t3(0, y, 0), turn(-L.ahead * 0.6 + no - S.up * 0.1, 0, sl - L.left * 0.6)); P.hang(0, f); legs.pose(P, LEG, f, at, 0, 1);
    // What hangs under it goes on swinging for a while.
    P.seg(DROP, f.at(0, 0.5, 0), t3(f.p.x - sl * 0.5 + 0.02 * Math.sin(S.t * 1.7), f.p.y - 0.13 - 0.02 * Math.sin(S.t * 2.3 + S.ph), f.p.z + no * 0.5), t3(0, 0, 1)); void N;
  },
  hits: () => [[0, [0, 0.52, 0], 0.22, 1.3]], solid: () => {}, tall: () => 0.9,
};
export default plan;

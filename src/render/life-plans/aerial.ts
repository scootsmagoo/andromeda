import { mixRgb, type Rgb } from '../../core/math';
import type { P3 } from '../life-mesh';
import type { LifePlan } from './kit/plan';
import { Legs, ring, scale } from './kit/bits';
import { Feet, Frame, clamp, lerp, lie, smoothstep, t3, turn } from './kit/pose';

/**
 * It lives on the wireless. Three legs, a dish of petals, and a long patient feeler in the middle that tastes what comes down. Yours is the
 * loudest thing to have landed here in a thousand years; so, after a while, there is one at the edge of the lamplight, and then it is at the ship,
 * with its ear against the hull.
 */
export interface Tuned { /** What it has picked up, map metres, and how long it has been by it. */ to: { x: number; z: number; r: number } | null; t: number; /** Seconds of somebody having played it something. */ song: number }
interface G { petal: Rgb; back: Rgb; rib: Rgb; n: number; len: number; stalk: number; tip: Rgb; body: Rgb; iris: Rgb; whisk: number }
const MAX = 9, LEG = 1, CUP = 7, PT = 8, FD = PT + MAX, WH = FD + 1, f = new Frame(t3(0, 1, 0).clone()), legs = new Legs(ring(3, 0.1, 0.95), ring(3, 0.34, 0.62), ring(3, 0.42, 0.02));
const plan: LifePlan<G> = {
  id: 'aerial', role: 'herd', native: true, homes: { barren: 1 }, voice: 'sole', cell: 0.024,
  notes: ['Eats radio. Likes music best, and adverts least.', 'Comes to a parked ship and listens. Play it something and see where it points.', 'Turns to the sky when it is tired of us.'],
  genes: (r, w) => ({ petal: mixRgb(r.pick([[0.7, 0.68, 0.62], [0.55, 0.25, 0.18], [0.24, 0.3, 0.45], [0.62, 0.5, 0.2]] as Rgb[]), w.coat.a, 0.12), back: mixRgb([0.14, 0.14, 0.16], w.rock, 0.3), rib: [0.75, 0.6, 0.3], n: r.int(6, MAX), len: r.range(0.42, 0.62), stalk: r.range(0.2, 0.34), tip: mixRgb(r.pick([[1, 0.3, 0.2], [0.3, 0.8, 1], [0.5, 1, 0.5]] as Rgb[]), w.glow, 0.2), body: mixRgb([0.32, 0.3, 0.3], w.rock, 0.4), iris: [0.9, 0.8, 0.5], whisk: r.range(0.35, 0.6) }),
  form: (_g, _r, w) => ({ size: Math.min(2.7, w.size(1.3, 1.9)), group: [2, 4], often: 0.75, habitat: 'any', shy: 0, fast: 2.5, voice: 0.3, curious: false, young: true, most: [8, 24], bulk: { arche: 'stilt', T: 0.3, hip: 0.95, wide: 0.12, deep: 0.14 }, temper: [['docile', 1]], hide: { kind: 'hide', fine: 1.4, strong: 0.4 } }),
  bones: (g) => [{ a: [0, 1, 0], b: [0, 1.15, 0], up: [0, 0, 1] }, ...legs.bones(), { a: [0, 1.18, 0], b: [0, 1.38, 0], up: [0, 0, 1] }, ...Array.from({ length: MAX }, (_, i) => { const a = (i / g.n) * 6.2832, s = Math.sin(a), c = Math.cos(a); return { a: [s * 0.07, 1.36, c * 0.07] as P3, b: [s * (0.07 + g.len), 1.36 + 0.14, c * (0.07 + g.len)] as P3, up: [0, 1, 0] as P3 }; }), { a: [0, 1.36, 0], b: [0, 1.36 + g.stalk, 0], up: [0, 0, 1] }, { a: [0.05, 0.98, 0.09], b: [0.12, 0.98 - g.whisk * 0.6, 0.3], up: [0, 1, 0] }, { a: [-0.05, 0.98, 0.09], b: [-0.12, 0.98 - g.whisk * 0.6, 0.3], up: [0, 1, 0] }],
  build(c, g) {
    c.egg(0, [0, 1.02, 0], [0.12, 0.14, 0.12], { c: g.body, skin: 0.5, k: 0.05 }).limb([0, CUP], [0, 1.08, 0], [0, 1.34, 0], 0.07, 0.045, { c: g.body, skin: 0.5, k: 0.06 }); for (let i = 0; i < 5; i++) c.tube(0, Array.from({ length: 9 }, (_, j): P3 => { const a = (j / 8) * 6.2832, r = 0.118 - Math.abs(i - 2) * 0.014; return [Math.sin(a) * r, 0.94 + i * 0.04, Math.cos(a) * r]; }), 0.01, { c: g.rib, sides: 4, sub: 1, gloss: 0.7 }); for (let i = 0; i < 3; i++) { const a = i * 2.094 + 1.047; c.eye(0, [Math.sin(a) * 0.1, 1.05, Math.cos(a) * 0.1], 0.03, [Math.sin(a), 0.1, Math.cos(a)], g.iris); }
    for (let i = 0; i < 3; i++) { const b = LEG + i * 2, p = legs.foot[i]!; c.tube([b, b + 1], [legs.hip[i]!, legs.knee[i]!, p], [0.036, 0.024, 0.014], { c: g.body, skin: 0.4, sides: 7, sub: 5 }); c.ball(b, legs.knee[i]!, 0.032, { c: g.rib, gloss: 0.6 }, 7); c.cone(b + 1, [p[0], 0, p[2]], [p[0], 0.05, p[2]], 0.055, 0.014, { c: g.back }, 8); }
    c.ball(CUP, [0, 1.35, 0], [0.085, 0.05, 0.085], { c: g.back }, 9);
    for (let i = 0; i < g.n; i++) { const a = (i / g.n) * 6.2832, s = Math.sin(a), k = Math.cos(a), half = Math.PI / g.n + 0.05, P = (v: number, e: number, y: number): P3 => { const r = 0.06 + g.len * v, w = Math.tan(half) * r * Math.min(1, 1.25 - 0.55 * v * v) * e; return [s * r + k * w, 1.36 + 0.14 * v * v + y + 0.03 * e * e * v, k * r - s * w]; };
      for (const t of [1, 0]) c.sheet(5, 7, (u, v, o) => o.set(...P(v, u * 2 - 1, t ? 0.004 : -0.005)), PT + i, (u, v) => { const e = Math.abs(u * 2 - 1), rib = e < 0.08 || Math.abs(((v * 5) % 1) - 0.5) < 0.06; return t ? { c: rib ? g.rib : g.petal, gloss: 0.6, thin: 0.3, glow: rib ? 0.18 : 0 } : { c: rib ? g.rib : g.back, gloss: 0.3 }; }); c.ball(PT + i, P(1.02, 0, 0.005), 0.016, { c: g.tip, glow: 1.3 }, 6); }
    c.tube(FD, [[0, 1.36, 0], [0, 1.36 + g.stalk * 0.9, 0]], [0.014, 0.01], { c: g.rib, sides: 5, sub: 2, gloss: 0.7 }); c.ball(FD, [0, 1.36 + g.stalk, 0], 0.036, { c: g.tip, glow: 2, gloss: 1 }, 9); for (let i = 0; i < 3; i++) c.tube(FD, Array.from({ length: 9 }, (_, j): P3 => { const a = (j / 8) * 6.2832, r = 0.05 - i * 0.011; return [Math.sin(a) * r, 1.36 + g.stalk * (0.45 + i * 0.17), Math.cos(a) * r]; }), 0.005, { c: g.rib, sides: 3, sub: 1, gloss: 0.8 });
    c.both((s, i) => c.tube(WH + i, [[s * 0.05, 0.98, 0.09], [s * 0.12, 0.98 - g.whisk * 0.2, 0.24], [s * 0.12, 0.98 - g.whisk * 0.6, 0.3]], [0.014, 0.01, 0.018], { c: scale(g.body, 1.3), sides: 5, sub: 4 }));
  },
  begin(S) { S.kept = { to: null, t: 0, song: 0 } satisfies Tuned; },
  steer({ w, h, S, seek, walk, dt }) {
    const k = S.kept as Tuned; k.song = Math.max(0, k.song - dt); if (h.mood === 'flee' || !k.to) { k.t = 0; return; } w.tGraze = w.tCrouch = 0; const a = S.ph * 6.28, d = seek(k.to.x + Math.sin(a) * k.to.r, k.to.z + Math.cos(a) * k.to.r, 0.8, walk * (0.9 + 0.5 * S.ph)); if (d < 2.5) { k.t += dt; const q = Math.atan2(k.to.x - w.x, k.to.z - w.z); let e = q - w.head; e = ((e + Math.PI) % 6.2832 + 6.2832) % 6.2832 - Math.PI; w.head += clamp(e, -0.1, 0.1); w.want = 0; }
  },
  pose(P, S, g) {
    const k = S.kept as Tuned, F = (S.feet ??= new Feet(legs.home, { step: 0.6, lift: 0.16, time: 0.8, groups: [0, 1, 2], slack: 0.3 })), at = F.step(S), L = F.plane(lie), near = S.ease(0, k.to && k.t > 0.5 ? 1 : 0, 0.8), sit = Math.max(S.low * 0.4, S.limp * 0.8), dance = S.ease(1, k.song > 0 ? 1 : 0, 2), bob = dance * 0.05 * Math.abs(Math.sin(S.t * 3.93));
    f.set(t3(0.05 * dance * Math.sin(S.t * 3.93), (L.y + 1 - 0.1 * near - bob) * (1 - sit) + 0.2 * sit + 0.01 * Math.sin(S.t * 0.9 + S.ph * 9), 0.06 * near), turn(0.14 * near - L.ahead * 0.4, 0, S.spring(2, S.spin * 0.08, 0.7, 0.4) - L.left * 0.4 + 0.08 * dance * Math.sin(S.t * 3.93))); P.hang(0, f); legs.pose(P, LEG, f, at, 0.01);
    // It sweeps the sky a slice at a time, stops when there is something, and bends right down to the ship if that is where it is.
    const t = S.t * 0.13 + S.ph * 20, step = Math.floor(t), m = smoothstep(0, 0.35, t - step), r = (n: number) => { const q = Math.sin(n * 12.9898 + S.ph * 78.2) * 43758.5; return q - Math.floor(q); }, az = lerp(r(step), r(step + 1), m) * 5 - 2.5, el = lerp(r(step + 9), r(step + 10), m), lx = S.spring(3, lerp(Math.sin(az) * (0.9 - 0.6 * el), 0, near), 0.7, 0.6), ly = S.spring(4, lerp(0.35 + el * 0.7, -0.12 + 0.1 * Math.sin(S.t * 0.7), near) + S.limp * -0.5, 0.7, 0.6), lz = S.spring(5, lerp(Math.cos(az) * (0.9 - 0.6 * el), 1, near), 0.7, 0.6), d = t3(lx, ly, lz); if (d.lengthSq() < 0.01) d.set(0, 1, 0); d.normalize(); const X = t3(d.z, 0, -d.x); if (X.lengthSq() < 1e-4) X.set(1, 0, 0); X.normalize(); const Z = t3().copy(X).cross(d);
    const neck = f.at(0, 1.18, 0), c = t3().copy(neck).addScaledVector(d, 0.12).add(t3(0, 0.08, 0)); P.seg(CUP, neck, c, Z); const w = (x: number, y: number, z: number, o = t3()) => o.copy(c).addScaledVector(X, x).addScaledVector(d, y).addScaledVector(Z, z), open = S.ease(6, (S.mood === 'afraid' || S.limp > 0 ? 0.15 : 1) * (1 - S.flinch * 0.6) * (1 - 0.35 * near), 1.5);
    for (let i = 0; i < MAX; i++) { if (i >= g.n) { P.gone(PT + i, c); continue; } const a = (i / g.n) * 6.2832, s = Math.sin(a), q = Math.cos(a), e = lerp(1.35, 0.28, open) + 0.06 * Math.sin(S.t * 1.3 + i * 0.9) + dance * 0.25 * Math.sin(S.t * 3.93 + i * 1.3), ce = Math.cos(e), se = Math.sin(e), up = t3().copy(d).multiplyScalar(ce).addScaledVector(X, -s * se).addScaledVector(Z, -q * se); P.seg(PT + i, w(s * 0.07, 0, q * 0.07), w(s * (0.07 + ce * g.len), se * g.len, q * (0.07 + ce * g.len)), up); }
    const got = Math.max(dance, near * 0.7); S.glow = 0.45 + 0.6 * (Math.sin(S.t * 2.7 + S.ph * 9) * Math.sin(S.t * 7.1) > 0.35 ? 1 : 0) + 0.9 * got * (0.5 + 0.5 * Math.sin(S.t * 7.86)); P.seg(FD, w(0, 0, 0), w(0.02 * Math.sin(S.t * 5) * got, g.stalk * (1 + 0.12 * got), 0), Z);
    for (const i of [0, 1]) { const s = i ? -1 : 1; P.seg(WH + i, f.at(s * 0.05, 0.98, 0.09), f.at(s * (0.1 + 0.05 * Math.sin(S.t * 1.7 + i * 2)), lerp(0.98 - g.whisk * 0.6, 0.95, near) + 0.03 * Math.sin(S.t * 2.1 + i), lerp(0.28, 0.42, near)), f.dir(0, 1, 0)); }
  },
  hits: () => [[0, [0, 1.02, 0], 0.16, 1.2], [CUP, [0, 1.36, 0], 0.2, 0.8]], solid: (_S, _g, put) => put(0, 0, 0.12), tall: () => 1.5,
};
export default plan;

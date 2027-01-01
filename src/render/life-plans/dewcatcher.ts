import { mixRgb, type Rgb } from '../../core/math';
import type { P3 } from '../life-mesh';
import type { LifePlan } from './kit/plan';
import { Legs, ring, rock, scale } from './kit/bits';
import { Feet, Frame, clamp, lerp, lie, smoothstep, t3, turn } from './kit/pose';

/**
 * By day a grey bundle on three sticks, looking for shade and finding its own. When the sun has gone it stands on tiptoe and opens: twelve
 * vanes, each a net finer than any loom, and all night the cold air leaves its water in them, drop by drop, down the ribs into the cup.
 */
interface G { vane: number; wide: number; cup: Rgb; net: Rgb; rib: Rgb; drops: number; knee: number; seed: number; iris: Rgb }
const V = 12, LEG = 1, VANE = 7, CUP = 1.02, legs = new Legs(ring(3, 0.1, 0.92), ring(3, 0.3, 0.56), ring(3, 0.4, 0.03)), f = new Frame(t3(0, 0.95, 0).clone());
/** 0 shut to 1 open, by how high the sun is. */
export const dewy = (sun: number) => 1 - smoothstep(0.16, 0.34, sun);
const plan: LifePlan<G> = {
  id: 'dewcatcher', role: 'herd', native: true, homes: { desert: 1 }, voice: 'drip', cell: 0.028,
  notes: ['Opens after sunset and stays open until the dew has dried. There is water in the cup.', 'Shut, it is a bundle of sticks. Open, it is the only rain for a hundred kilometres.', 'Drinks once a day, at dawn, and seems to enjoy it.'],
  genes: (r, w) => ({ vane: r.range(0.95, 1.35), wide: r.range(0.42, 0.56), cup: mixRgb([0.5, 0.24, 0.12], w.coat.b, r.next() * 0.5), net: mixRgb([0.62, 0.66, 0.62], w.glow, r.range(0.1, 0.4)), rib: mixRgb([0.24, 0.14, 0.08], w.rock, 0.3), drops: r.int(4, 6), knee: r.next(), seed: r.next() * 9, iris: mixRgb([0.8, 0.5, 0.1], w.glow, r.next()) }),
  form: (_g, _r, w) => ({ size: w.size(1.5, 2.3), group: [4, 8], often: 0.6, habitat: 'any', shy: 2.5, fast: 2.6, voice: 0.3, young: true, most: [10, 26], bulk: { arche: 'stilt', T: 0.3, hip: 0.9, wide: 0.15, deep: 0.16 }, temper: [['docile', 3], ['skittish', 1]], hide: { kind: 'hide', fine: 1.6, strong: 0.5 } }),
  bones: (g) => [{ a: [0, 0.95, 0], b: [0, 1.15, 0], up: [0, 0, 1] }, ...legs.bones(), ...Array.from({ length: V }, (_, i) => { const a = (i / V) * 6.283, s = Math.sin(a), c = Math.cos(a); return { a: [s * 0.1, CUP, c * 0.1] as P3, b: [s * (0.1 + g.vane), CUP + 0.25, c * (0.1 + g.vane)] as P3, up: [0, 1, 0] as P3 }; })],
  build(c, g) {
    c.egg(0, [0, 0.93, 0], [0.135, 0.12, 0.135], { k: 0.05 }).egg(0, [0, 0.82, 0], [0.06, 0.1, 0.06], { k: 0.08 }); rock(c, 0, [0, 0.9, 0], [0.15, 0.1, 0.15], g.seed, { c: g.rib, grain: 1 }, 10, 2);
    // The cup, with the night in it.
    c.sheet(16, 5, (u, v, o) => { const a = u * 6.283, r = 0.055 + 0.085 * Math.sqrt(v); o.set(Math.sin(a) * r, CUP - 0.06 + 0.12 * v, Math.cos(a) * r); }, 0, { c: g.cup, gloss: 0.5 }, true); c.ball(0, [0, CUP + 0.005, 0], [0.105, 0.012, 0.105], { c: [0.1, 0.2, 0.22], gloss: 1, glow: 0.35 }, 12);
    for (let i = 0; i < 5; i++) { const a = (i / 5) * 6.283 + 0.4; c.eye(0, [Math.sin(a) * 0.128, 0.965, Math.cos(a) * 0.128], 0.022, [Math.sin(a), 0.15, Math.cos(a)], g.iris); }
    for (let i = 0; i < 3; i++) { const b = LEG + i * 2; c.tube([b, b + 1], [legs.hip[i]!, legs.knee[i]!, legs.foot[i]!], [0.04, 0.026, 0.015], { sides: 7, sub: 4, c: g.rib, ribs: 0.12 }); c.ball(b, legs.knee[i]!, 0.036, { c: scale(g.rib, 0.7) }, 7); const p = legs.foot[i]!; for (let j = 0; j < 3; j++) { const a = Math.atan2(p[0], p[2]) + (j - 1) * 0.9; c.cone(b + 1, [p[0], 0.03, p[2]], [p[0] + Math.sin(a) * 0.1, 0, p[2] + Math.cos(a) * 0.1], 0.016, 0.004, { c: g.rib }, 5); } }
    for (let i = 0; i < V; i++) {
      const a = (i / V) * 6.283, s = Math.sin(a), k = Math.cos(a), b = VANE + i, at = (v: number, w: number, y = 0): P3 => [s * (0.1 + g.vane * v) + k * w, CUP + 0.25 * v * v + y, k * (0.1 + g.vane * v) - s * w];
      c.tube(b, [at(0, 0), at(0.5, 0), at(1, 0)], [0.018, 0.011, 0.005], { sides: 5, sub: 3, c: g.rib });
      c.sheet(6, 7, (u, v, o) => { const e = u * 2 - 1, w = g.wide * Math.pow(Math.sin(Math.PI * Math.min(0.985, 0.08 + v * 0.9)), 0.65) * 0.5; o.set(...at(0.04 + v * 0.95, e * w, 0.05 * e * e * (1 - v) - 0.012)); }, b, (u, v) => { const mesh = Math.abs(((v * 7) % 1) - 0.5) > 0.36 || Math.abs(u - 0.5) < 0.09 || u < 0.02 || u > 0.98; return { c: mesh ? mixRgb(g.net, g.rib, 0.5) : g.net, thin: 0.9, gloss: 0.5, glow: 0.05 + 0.1 * v }; });
      // Drops, on their way down.
      if (!c.far) for (let j = 0; j < g.drops; j++) { const v = (j + 0.5) / g.drops, e = Math.sin(i * 5 + j * 2.4) * 0.16; c.ball(b, at(v, e * Math.sin(Math.PI * v), 0.012), 0.011 + 0.008 * Math.abs(Math.sin(i + j * 3)), { c: [0.75, 0.9, 0.95], gloss: 1, glow: 0.9 }, 6); }
    }
  },
  steer({ w, h, S, life, walk }) {
    if (h.mood === 'flee') return; const o = dewy(S.sun.y); w.tGraze = 0; if (o > 0.5) { w.want = 0; w.tCrouch = 0; return; }
    // By day they follow each other round whatever throws a shadow, which is each other.
    const L = h.list, i = L.indexOf(w), q = L[(i + 1) % L.length]!; if (q === w || w.want > walk * 0.6) return; const sx = -S.sun.x, sz = -S.sun.z, l = Math.hypot(sx, sz) || 1, x = q.x + (sx / l) * w.s * 1.1 - w.x, z = q.z + (sz / l) * w.s * 1.1 - w.z, d = Math.hypot(x, z) || 1; if (d > 1.5) { w.dx = x / d; w.dz = z / d; w.want = walk * 0.45; } w.tCrouch = 0; void life;
  },
  pose(P, S, g) {
    const F = (S.feet ??= new Feet(legs.home, { step: 0.55, lift: 0.14, time: 0.75, groups: [0, 1, 2], slack: 0.3 })), at = F.step(S), L = F.plane(lie), busy = clamp(S.v / S.walk, 0, 1), o = S.spring(0, clamp((S.tame ? 0.55 : dewy(S.sun.y)) * (1 - busy * 0.75) - S.flinch, 0, 1) * (S.mood === 'afraid' ? 0 : 1) * (1 - S.limp), 0.22, 0.75), sit = Math.max(S.low * 0.5, S.limp * 0.85), drink = S.ease(1, !S.tame && S.sun.y > 0.02 && S.sun.y < 0.14 ? 1 : 0, 0.8);
    f.set(t3(S.spring(2, 0, 0.5), (L.y + lerp(0.9, 1.02, o)) * (1 - sit) + 0.14 * sit + 0.006 * Math.sin(S.t * 1.3 + S.ph * 9), 0), turn(-L.ahead * 0.4 + S.up * -0.05 + 0.05 * Math.sin(S.t * 0.4 + S.ph * 5), S.t * 0.04 * 0, -L.left * 0.4 + 0.04 * Math.sin(S.t * 0.53))); P.hang(0, f); legs.pose(P, LEG, f, at, 0.03, 1 + sit * 2);
    for (let i = 0; i < V; i++) {
      // Shut, they wrap the body and hang; open, they go up like hands. They do not all arrive together.
      const a = (i / V) * 6.283, e = clamp(o * 1.35 - 0.35 * (((i * 5) % V) / V), 0, 1), q = e * e * (3 - 2 * e), breeze = 0.05 * Math.sin(S.t * 0.9 + i * 0.5 + S.ph * 9) * q, el = lerp(-1.42, 0.3 + breeze + 0.75 * drink, q), tw = (1 - q) * 0.5, r = g.vane * lerp(0.62, 1, q), s = Math.sin(a), c = Math.cos(a), s2 = Math.sin(a + tw), c2 = Math.cos(a + tw), ro = lerp(0.14, 0.1, q), A = f.at(s * ro, CUP + lerp(0.05, 0, q), c * ro), ce = Math.cos(el) * r; P.seg(VANE + i, A, f.at(s * ro + s2 * ce, CUP + Math.sin(el) * r + 0.02, c * ro + c2 * ce), f.dir(s2 * Math.sin(-el) * 1, Math.cos(el), c2 * Math.sin(-el) * 1), lerp(0.42, 1, q));
    }
  },
  hits: () => [[0, [0, 0.95, 0], 0.17, 1.4]], solid(S, _g, put) { if (S.feet) for (const p of S.feet.at) put(p.x, p.z, 0.04); }, tall: () => 1,
};
export default plan;

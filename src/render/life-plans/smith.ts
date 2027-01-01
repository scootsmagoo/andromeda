import { mixRgb, type Rgb } from '../../core/math';
import type { LifePlan } from './kit/plan';
import { Legs, rock, scale } from './kit/bits';
import { Feet, Frame, clamp, lerp, lie, smoothstep, t3, turn } from './kit/pose';

/**
 * Two of them find a flat stone between them, and hit it, in turn, all day. What they eat comes out as sparks. The rest have opinions about
 * the tempo. It can be heard three valleys off, and it has never once been out of time.
 */
interface G { iron: Rgb; hide: Rgb; hot: Rgb; horn: number; face: number; iris: Rgb; plates: number; seed: number }
const LEG = 1, NK = 9, HD = 10, TL = 11, f = new Frame(t3(0, 0.72, 0).clone());
const legs = new Legs([[0.15, 0.68, 0.28], [-0.15, 0.68, 0.28], [0.13, 0.66, -0.3], [-0.13, 0.66, -0.3]], [[0.21, 0.36, 0.36], [-0.21, 0.36, 0.36], [0.18, 0.38, -0.42], [-0.18, 0.38, -0.42]], [[0.22, 0.02, 0.3], [-0.22, 0.02, 0.3], [0.19, 0.02, -0.32], [-0.19, 0.02, -0.32]], [[0.3, 0, 1], [-0.3, 0, 1], [0.2, 0, -1], [-0.2, 0, -1]]);
/** Seconds to a blow. */
const BEAT = 1.5;
const plan: LifePlan<G> = {
  id: 'smith', role: 'herd', native: true, homes: { molten: 1 }, voice: 'grunt', cell: 0.028,
  notes: ['Hits stones with its head for a living, in pairs, in strict time.', 'The head is mostly iron. The rest is mostly neck.', 'Will let you join in. Keep the beat.'],
  genes: (r, w) => ({ iron: mixRgb([0.22, 0.22, 0.25], w.rock, 0.15), hide: mixRgb(r.pick([[0.34, 0.13, 0.07], [0.2, 0.17, 0.16], [0.4, 0.28, 0.14], [0.12, 0.14, 0.17]] as Rgb[]), w.coat.a, 0.2), hot: [1, 0.45, 0.08], horn: r.range(0.1, 0.22), face: r.range(0.9, 1.15), iris: [1, 0.72, 0.2], plates: r.int(4, 7), seed: r.next() * 9 }),
  form: (_g, _r, w) => ({ size: w.size(1.5, 2.2), group: [4, 8], often: 0.75, habitat: 'any', shy: 3, fast: 4, voice: 0.5, young: true, most: [9, 24], bulk: { arche: 'heavy', T: 0.8, hip: 0.7, wide: 0.2, deep: 0.24 }, temper: [['docile', 2], ['defensive', 1]], hide: { kind: 'hide', fine: 1.1, strong: 0.6 } }),
  bones: () => [{ a: [0, 0.72, 0], b: [0, 0.72, 0.4] }, ...legs.bones(), { a: [0, 0.84, 0.34], b: [0, 1, 0.72], up: [0, 1, -0.2] }, { a: [0, 1, 0.72], b: [0, 0.86, 0.98], up: [0, 1, 0.2] }, { a: [0, 0.78, -0.45], b: [0, 0.55, -0.72], up: [0, 1, 0] }],
  build(c, g) {
    const H = { c: g.hide, skin: 0.75 }; c.egg(0, [0, 0.8, 0.2], [0.23, 0.25, 0.28], { ...H, k: 0.1 }).egg(0, [0, 0.72, -0.16], [0.18, 0.18, 0.3], { ...H, k: 0.1 }).egg(0, [0, 0.95, 0.22], [0.14, 0.14, 0.2], { ...H, k: 0.12 }); c.limb([0, NK], [0, 0.88, 0.3], [0, 1, 0.68], 0.17, 0.125, { ...H, k: 0.1 }).egg(HD, [0, 1, 0.74], [0.13, 0.13, 0.15], { ...H, k: 0.06 }); c.limb(TL, [0, 0.78, -0.42], [0, 0.56, -0.7], 0.05, 0.015, { ...H, k: 0.06 }); c.leaf(TL, [0, 0.58, -0.68], [0, -0.7, -0.6], [0, 0.6, -0.7], 0.16, 0.07, { c: scale(g.hide, 0.4) });
    // The hammer: a block, flat in front, polished by use and hot from it.
    c.box(HD, [0, 0.98, 0.9], [0.3 * g.face, 0.27 * g.face, 0.2], { c: g.iron, gloss: 0.45, grain: 0.5 }); c.box(HD, [0, 0.98, 1.02], [0.34 * g.face, 0.31 * g.face, 0.07], { lookAt: (p) => ({ c: p.z > 0 ? mixRgb(g.iron, [0.7, 0.68, 0.66], 0.5) : g.iron, gloss: p.z > 0 ? 0.95 : 0.4 }) }); c.ball(HD, [0, 0.98, 1.05], [0.1, 0.09, 0.018], { c: g.hot, glow: 1.5 }, 8);
    c.both((s) => { c.eye(HD, [s * 0.118, 1.05, 0.77], 0.024, [s, 0.15, 0.3], g.iris); c.tube(HD, [[s * 0.09, 1.09, 0.72], [s * 0.19, 1.15, 0.66], [s * 0.24, 1.12, 0.66 + g.horn]], [0.045, 0.035, 0.006], { c: g.iron, sides: 6, sub: 4, gloss: 0.4, ribs: 0.12 }); c.leaf(HD, [s * 0.12, 1, 0.67], [s, -0.1, -0.6], [0, 1, 0], 0.13, 0.06, { ...H, cup: 0.5 }); });
    for (let i = 0; i < 4; i++) { const b = LEG + i * 2, h = legs.hip[i]!, k = legs.knee[i]!, p = legs.foot[i]!; c.limb([b, b + 1], [h[0] * 0.9, h[1] + 0.05, h[2]], k, 0.12, 0.072, { ...H, k: 0.07 }).limb(b + 1, k, [p[0], 0.1, p[2]], 0.07, 0.055, { ...H, k: 0.05 }); c.cone(b + 1, [p[0], 0, p[2] + 0.01], [p[0], 0.12, p[2]], 0.088, 0.06, { c: g.iron, gloss: 0.4 }, 7); }
    for (let i = 0; i < g.plates; i++) { const t = i / (g.plates - 1), y = lerp(1.09, 0.86, t * t) + 0.02, z = lerp(0.26, -0.38, t); rock(c, 0, [0, y, z], [0.13 - 0.05 * t, 0.045, 0.065], g.seed + i, { c: g.iron, grain: 0.8 }, 8, 1, [0.5 * (t - 0.3), 0, 0]); c.both((s) => c.ball(0, [s * 0.15, y - 0.07, z], [0.014, 0.02, 0.03], { c: g.hot, glow: 0.9 }, 6)); }
  },
  steer({ w, h, S, life, walk }) {
    if (h.mood === 'flee' || h.hot) { S.n[60] = 0; return; } const L = h.list, i = L.indexOf(w), t = life.time.value, j = i - (i % 2), o = L[i % 2 ? i - 1 : i + 1], shift = Math.sin(t * 0.045 + h.o.x + j * 1.7) > -0.3; S.n[60] = 0; if (!o || !shift) return;
    // Face to face over a stone, one body apart and a bit.
    const a = h.o.y * 0.01 + j * 1.9, R = 4 + j * 2.2, cx = Math.sin(a) * R, cz = Math.cos(a) * R, b = a + 1.2 + (i % 2 ? Math.PI : 0), x = cx + Math.sin(b) * w.s * 1.25 - w.x, z = cz + Math.cos(b) * w.s * 1.25 - w.z, l = Math.hypot(x, z) || 1; w.tGraze = w.tCrouch = 0; if (l > 0.35) { w.dx = x / l; w.dz = z / l; w.want = clamp(l, 0.3, walk); return; } w.want = 0; let d = b + Math.PI - w.head; d = ((d + Math.PI) % 6.2832 + 6.2832) % 6.2832 - Math.PI; w.head += clamp(d, -0.12, 0.12); if (Math.abs(d) > 0.2) return;
    S.n[60] = 1; S.n[61] = i % 2 ? BEAT / 2 : 0; const k = Math.floor((t + S.n[61]) / BEAT); if (S.n[62] !== k) { const first = S.n[62] === undefined; S.n[62] = k; if (!first) S.say('anvil'); }
  },
  pose(P, S, g) {
    const on = S.ease(0, S.n[60] ?? 0, 3), q = ((S.t + (S.n[61] ?? 0)) / BEAT) % 1, F = (S.feet ??= new Feet(legs.home, { step: 0.5, lift: 0.12, time: 0.5, groups: [0, 1, 1, 0], slack: 0.3, heavy: 0.4 })), at = F.step(S), L = F.plane(lie), sit = Math.max(S.low * 0.5, S.limp * 0.62);
    // Up slowly, down all at once, and off again with the bounce.
    const swing = q < 0.06 ? 1 - q / 0.06 * 0.25 : q < 0.72 ? lerp(0.75, -0.85, smoothstep(0.06, 0.72, q)) : lerp(-0.85, 1, ((q - 0.72) / 0.28) ** 3), hit = swing * on, rear = Math.max(0, -hit);
    f.set(t3(0, (L.y + 0.72 + 0.05 * rear - 0.04 * Math.max(0, hit)) * (1 - sit) + 0.24 * sit, 0.06 * hit), turn(-L.ahead * 0.7 + 0.14 * hit - 0.03 * S.up, 0, S.spring(1, S.spin * 0.07, 1, 0.4) - L.left * 0.6 + S.limp * 1.2)); P.hang(0, f); legs.pose(P, LEG, f, at, 0.02);
    const look = S.ease(2, clamp(S.look, -0.8, 0.8) * (1 - on), 2.5), lift = S.ease(3, S.up * 0.25 - S.down * 0.75 + 0.03 * Math.sin(S.t * 1.1 + S.ph * 9) - S.limp * 0.3, 2.5) * (1 - on) - 0.95 * hit + 0.1 * on, a = 0.4 + lift, N = f.at(0, 0.84, 0.34), E = f.at(Math.sin(look) * 0.3, 0.84 + Math.sin(a) * 0.41, 0.34 + Math.cos(a) * 0.41 * Math.cos(look)); P.seg(NK, N, E, f.dir(0, 1, -0.2)); const hp = clamp(-0.45 + lift * 0.75 - S.down * 0.3, -1.6, 0.7); P.seg(HD, E, t3().copy(E).add(f.dir(Math.sin(look) * 0.3, Math.sin(hp) * 0.3, Math.cos(hp) * 0.3)), f.dir(0, 1, 0.2)); P.seg(TL, f.at(0, 0.78, -0.45), f.at(S.spring(4, 0.12 * Math.sin(S.t * 1.9 + S.ph * 9) - S.spin * 0.1, 1, 0.25), 0.56 + 0.1 * rear, -0.7), f.dir(0, 1, 0)); void g;
  },
  hits: () => [[HD, [0, 1, 0.76], 0.15, 1.3], [0, [0, 0.8, 0.2], 0.26], [0, [0, 0.72, -0.2], 0.22]], solid: (_S, _g, put) => { put(0, 0.25, 0.22); put(0, -0.25, 0.2); }, tall: () => 1.1,
  saddle: () => ({ bone: 0, at: [0, 0.93, -0.06], half: 0.15, nose: 1, brow: 1, deep: 0.2, speed: 1.25 }),
};
export default plan;

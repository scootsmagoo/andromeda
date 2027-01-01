import { mixRgb, type Rgb } from '../../core/math';
import type { P3 } from '../life-mesh';
import type { LifePlan } from './kit/plan';
import { ring, scale } from './kit/bits';
import { Feet, Frame, clamp, lerp, lie, t3, turn } from './kit/pose';

/**
 * A haystack, four metres high, going somewhere. Nobody has counted the legs, as nobody has been shown them. It eats snow, tons of it, and
 * melts it, and the steam comes out of the chimneys on top; and if one is polite there is a tap, more or less, and what comes out is hot.
 */
interface G { coat: Rgb; under: Rgb; flue: Rgb; flues: number; tusk: number; fringe: number; iris: Rgb; rows: number; lean: number; horn: Rgb }
const SK = 1, M = 14, TUSK = SK + M, LIP = TUSK + 2, f = new Frame(t3(0, 0.7, 0).clone()), RX = 0.44, RZ = 0.6;
const spot = (i: number, k = 1): [number, number] => { const a = (i / M) * 6.2832; return [Math.sin(a) * RX * k, Math.cos(a) * RZ * k]; };
/** Tops of the chimneys, resting, for the steam. */
export const flues = (g: { flues: number }): P3[] => Array.from({ length: g.flues }, (_, i) => [(i % 2 ? -1 : 1) * 0.085 * (g.flues > 1 ? 1 : 0), 1.3 + 0.05 * (i % 3), 0.06 - i * 0.16]);
const plan: LifePlan<G> = {
  id: 'haycock', role: 'big', native: true, homes: { ice: 1 }, voice: 'kettle', cell: 0.032,
  notes: ['Eats snow and boils it. Gives hot milk, if milk is the word.', 'Under the coat it is as warm as a kitchen. On top there is a view.', 'Clears a road wherever it goes. Villages have been built along one.'],
  genes: (r, w) => ({ coat: mixRgb(r.pick([[0.5, 0.26, 0.1], [0.62, 0.52, 0.36], [0.2, 0.15, 0.13], [0.42, 0.18, 0.12], [0.6, 0.58, 0.55]] as Rgb[]), w.coat.a, 0.15), under: mixRgb([0.16, 0.08, 0.05], w.coat.b, 0.3), flue: mixRgb([0.3, 0.2, 0.17], w.rock, 0.3), flues: r.int(2, 4), tusk: r.range(0.34, 0.5), fringe: r.range(0.9, 1.15), iris: [0.3, 0.16, 0.05], rows: r.int(5, 6), lean: r.next(), horn: [0.7, 0.66, 0.55] }),
  form: (_g, _r, w) => ({ size: w.size(2.7, 3.7), group: [2, 5], often: 0.55, habitat: 'any', shy: 0, fast: 2.6, voice: 0.5, young: true, most: [6, 18], bulk: { arche: 'colossus', T: 1.1, hip: 0.7, wide: 0.42, deep: 0.4 }, temper: [['docile', 3], ['defensive', 1]], hide: { kind: 'fur', fine: 0.7, strong: 0.5 } }),
  bones: () => [{ a: [0, 0.7, 0], b: [0, 0.7, 0.3] }, ...Array.from({ length: M }, (_, i) => { const [x, z] = spot(i, 0.94), [u, v] = spot(i, 1.08); return { a: [x, 0.66, z] as P3, b: [u, 0.04, v] as P3, up: [x / RX, 0, z / RZ] as P3 }; }), { a: [0.14, 0.5, 0.56], b: [0.2, 0.14, 1], up: [0, 1, 0] }, { a: [-0.14, 0.5, 0.56], b: [-0.2, 0.14, 1], up: [0, 1, 0] }, { a: [0, 0.46, 0.58], b: [0, 0.2, 0.78], up: [0, 1, 0] }],
  build(c, g) {
    c.egg(0, [0, 0.72, 0], [0.38, 0.4, 0.55], { c: g.coat, skin: 0.5, k: 0.1 }).egg(0, [0, 0.95, -0.06], [0.26, 0.26, 0.36], { c: g.coat, skin: 0.5, k: 0.14 }).egg(0, [0, 0.4, 0], [0.3, 0.3, 0.42], { c: g.under, k: 0.1 });
    // Hair, in courses, from the top down; the bottom two hang from bones of their own, and so get left behind when it turns.
    const n = c.far ? 11 : 22; for (let r = 0; r < g.rows; r++) { const t = r / (g.rows - 1), y = lerp(1.19, 0.66, Math.pow(t, 0.9)), k = Math.sqrt(Math.max(0.03, 1 - Math.pow((y - 0.64) / 0.62, 2))); for (let i = 0; i < n; i++) { const a = ((i + (r % 2) * 0.5) / n) * 6.2832, x = Math.sin(a) * RX * k * 0.92, z = Math.cos(a) * RZ * k * 0.92 - 0.03 * (1 - t), l = 0.34 + 0.05 * Math.sin(i * 7.1 + r * 3) * g.fringe; c.leaf(0, [x, y, z], [Math.sin(a) * (0.9 - 0.65 * t), -1, Math.cos(a) * (0.9 - 0.65 * t)], [Math.sin(a), 0.5, Math.cos(a)], l, 0.16, { c: mixRgb(g.coat, scale(g.under, 1.4), 0.25 * Math.abs(Math.sin(i * 12.9 + r * 5))), skin: 0.35, cup: 0.3, fat: 0.4 }); } }
    for (let i = 0; i < M * 2; i++) { const b = (i >> 1), a = ((i + 0.25) / (M * 2)) * 6.2832, l = 0.62 * (1 + 0.06 * Math.sin(i * 5)); for (let k = 0; k < (c.far ? 1 : 2); k++) c.leaf(SK + b, [Math.sin(a) * RX * (0.93 - 0.07 * k), 0.68, Math.cos(a) * RZ * (0.93 - 0.07 * k)], [Math.sin(a) * 0.16, -1, Math.cos(a) * 0.16], [Math.sin(a), 0.1, Math.cos(a)], l, 0.17, { lookAt: (t) => ({ c: mixRgb(k ? scale(g.under, 1.6) : g.coat, [0.75, 0.8, 0.85], t > 0.8 ? 0.65 : 0) }), skin: 0.25, cup: 0.2, fat: 0.55 }); }
    // Chimneys, one for each stomach.
    for (const [i, p] of flues(g).entries()) { c.tube(0, [[p[0] * 0.8, 1.08, p[2]], [p[0], 1.2, p[2]], [p[0] * 1.15, p[1], p[2] - 0.02]], [0.075, 0.052, 0.062], { c: g.flue, sides: 9, sub: 3, ribs: 0.12, grain: 0.5 }); c.ball(0, [p[0] * 1.15, p[1] + 0.045, p[2] - 0.02], [0.042, 0.02, 0.042], { c: [0.9, 0.32, 0.08], glow: 1.1 }, 8); void i; }
    c.both((s, i) => { c.tube(TUSK + i, [[s * 0.13, 0.5, 0.52], [s * 0.2, 0.26, 0.56 + g.tusk * 0.6], [s * 0.17, 0.1, 0.56 + g.tusk]], [0.05, 0.045, 0.03], { c: g.horn, sides: 7, sub: 4, gloss: 0.5, flat: 1.7 }); c.leaf(TUSK + i, [s * 0.12, 0.13, 0.5 + g.tusk], [s * 0.9, 0.05, 0.1], [0, 0.5, 1], 0.26, 0.17, { c: g.horn, gloss: 0.5, cup: 0.5 }); c.eye(0, [s * 0.15, 0.72, 0.53], 0.033, [s * 0.5, -0.05, 1], g.iris); });
    c.tube(LIP, [[0, 0.5, 0.52], [0, 0.34, 0.66], [0, 0.2, 0.78]], [0.1, 0.075, 0.05], { c: scale(g.under, 1.5), sides: 9, sub: 3, ribs: 0.06 }); c.ball(LIP, [0, 0.18, 0.79], [0.06, 0.03, 0.045], { c: [0.35, 0.14, 0.12], gloss: 0.7 }, 8);
  },
  steer({ w, h, S }) { if (S.n[61]! > 0) { S.n[61]!--; w.want = 0; w.tGraze = 0; h.until = Math.max(h.until, 1); } },
  pose(P, S, g) {
    const F = (S.feet ??= new Feet(ring(6, 0.34, 0, 0.5).map((p) => [p[0], p[2] * 1.3] as const), { step: 0.4, lift: 0.07, time: 0.9, groups: [0, 1, 0, 1, 0, 1], slack: 0.35, heavy: 0.7 })); F.step(S); const L = F.plane(lie), sit = Math.max(S.low * 0.34, S.limp * 0.4), go = clamp(S.v / S.walk, 0, 1.6), bob = 0.014 * Math.sin(S.t * 0.8 + S.ph * 9) + 0.012 * (F.air[0]! + F.air[1]!) * go, rock = S.spring(0, (F.air[0]! + F.air[2]! + F.air[4]! - F.air[1]! - F.air[3]! - F.air[5]!) * 0.03, 0.8, 0.4);
    f.set(t3(0, L.y + 0.7 - sit + bob, 0), turn(-L.ahead * 0.8 + 0.14 * S.down, 0, rock - L.left * 0.8 + S.limp * 0.35)); P.hang(0, f);
    // Everything that hangs, hangs late.
    const lag = S.spring(1, clamp(S.spin * 0.16, -0.3, 0.3), 0.6, 0.25), drag = S.spring(2, clamp(go * 0.1, 0, 0.16), 0.7, 0.25); for (let i = 0; i < M; i++) { const [x, z] = spot(i, 0.94), [u, v] = spot(i, 1.08), a = f.at(x, 0.66, z), sw = 0.03 * Math.sin(S.t * 1.9 + i * 0.9 + S.ph * 9) + 0.02 * go * Math.sin(S.t * 5 + i * 2.1), y = L.y + 0.04 + L.ahead * v + L.left * u, px = u * (1 + sw + 0.35 * sit) + lag * z * 1.4, pz = v * (1 + sw + 0.35 * sit) - drag - lag * x; P.seg(SK + i, a, t3(px, Math.min(a.y - 0.1, y), pz), t3(u, 0.15, v)); }
    const dip = S.ease(3, Math.max(S.down, clamp(go, 0, 1) * 0.9), 1.2), sweep = S.down * 0.16 * Math.sin(S.t * 1.3 + S.ph * 9), up = S.up * 0.1; for (const i of [0, 1]) { const s = i ? -1 : 1; P.seg(TUSK + i, f.at(s * 0.14, 0.5, 0.56), t3(s * 0.2 + sweep, L.y + lerp(0.34, 0.13, dip) + up, 1 + (L.ahead > 0 ? 0 : 0.01)), f.dir(0, 1, 0)); } const ch = 0.04 * Math.sin(S.t * 3.3) * S.down; P.seg(LIP, f.at(0, 0.46, 0.58), t3(sweep * 1.4 + 0.05 * Math.sin(S.t * 0.7 + S.ph), L.y + lerp(0.34, 0.1, dip) + ch, 0.82), f.dir(0, 1, 0)); void g;
  },
  hits: () => [[0, [0, 0.72, 0.5], 0.2, 1.5], [0, [0, 0.72, 0.1], 0.42], [0, [0, 0.72, -0.3], 0.38]],
  solid: (_S, _g, put) => { put(0, 0.25, 0.4); put(0, -0.25, 0.4); }, tall: () => 1.2,
  saddle: () => ({ bone: 0, at: [0, 1.2, 0.2], half: 0.2, nose: 1, brow: 0.9, deep: 0.3, speed: 0.95 }),
};
export default plan;

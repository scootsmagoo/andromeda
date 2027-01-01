import { hsl, mixRgb, type Rgb } from '../../core/math';
import type { P3 } from '../life-mesh';
import type { LifePlan } from './kit/plan';
import { scale } from './kit/bits';
import { Frame, clamp, lerp, points, smoothstep, t3 } from './kit/pose';

/**
 * By day a coil of something like wet silk on the snow. After dark it gets up, a few metres of it at a time, and hangs in the air and lights,
 * green at the hem and red at the top, so that there is no telling where the animals stop and the sky begins.
 */
interface G { len: number; wide: number; lo: Rgb; hi: Rgb; fringe: number; bands: number; slow: number }
const N = 14, line = points(N), side = points(N), f = new Frame(t3(0, 0, 0).clone());
const plan: LifePlan<G> = {
  id: 'ribbon', role: 'air', native: true, homes: { ice: 1 }, voice: 'glassharp', cell: 0.05,
  notes: ['Lies about all day like somebody else’s scarf. Look up after dark.', 'Lights from the hem upward. Nobody knows what is being said, or whether the sky answers.', 'Ten metres long, two kilograms.'],
  genes: (r, w) => { const h = r.pick([0.38, 0.46, 0.33, 0.52]); return { len: r.range(7, 11), wide: r.range(0.7, 1.15), lo: mixRgb(hsl(h, 0.9, 0.5), w.glow, 0.1), hi: hsl(h + r.pick([0.45, 0.3, -0.3]), 0.85, 0.5), fringe: r.int(10, 18), bands: r.int(3, 6), slow: r.range(0.8, 1.2) }; },
  form: (_g, _r, w) => ({ size: w.size(1, 1.45), group: [3, 7], often: 0.75, habitat: 'open', shy: 0, fast: 1.5, voice: 0.2, most: [10, 26], bulk: { arche: 'sprawler', T: 1, hip: 0.15, wide: 0.4, deep: 0.1 }, temper: [['docile', 1]], hide: { kind: 'hide', strong: 0 } }),
  bones: (g) => Array.from({ length: N }, (_, i) => ({ a: [0, 4, (i - N / 2) * (g.len / N)] as P3, b: [0, 4, (i + 1 - N / 2) * (g.len / N)] as P3, up: [0, 1, 0] as P3 })),
  build(c, g) {
    const at = (u: number) => { const k = u * N, i = Math.min(N - 1, Math.floor(k)), w = k - i; return w > 0.5 ? ([i, Math.min(N - 1, i + 1), (w - 0.5)] as const) : ([i, Math.max(0, i - 1), 0.5 - w] as const); }, taper = (u: number) => Math.pow(Math.sin(Math.PI * clamp(0.03 + u * 0.95, 0, 1)), 0.45);
    c.sheet(70, 7, (u, v, o) => { const w = g.wide * taper(u), pl = 0.05 * Math.sin(u * 60) * (1 - v); o.set(pl, 4 - w * 0.5 + v * w, (u - 0.5) * g.len); }, at, (u, v) => { const col = Math.abs(Math.sin(u * g.fringe * 3.1416)), e = Math.sin(u * 40 + v * 3) * 0.5 + 0.5; return { c: scale(mixRgb(mixRgb(g.lo, [0.9, 1, 0.95], (1 - v) * 0.35), g.hi, smoothstep(0.35, 1, v)), 0.42), thin: 0.9, gloss: 0.8, glow: 2.3 * (0.35 + 1.5 * Math.pow(1 - v, 1.6)) * (0.45 + 0.55 * col) * (0.7 + 0.3 * e) }; });
    // Hanging threads along the hem, and a face at the front, for those who look for one.
    if (!c.far) for (let i = 0; i < g.fringe * 2; i++) { const u = (i + 0.5) / (g.fringe * 2), w = g.wide * taper(u), [a] = at(u); c.leaf(a, [0, 4 - w * 0.5 + 0.03, (u - 0.5) * g.len], [0, -1, -0.15], [1, 0, 0], 0.25 + 0.2 * Math.abs(Math.sin(i * 7)), 0.035, { c: g.lo, thin: 1, glow: 1.1 }); }
    c.both((s) => { c.ball(N - 1, [s * 0.05, 4.05, g.len * 0.485], [0.03, 0.045, 0.05], { c: [0.02, 0.02, 0.04], gloss: 1 }, 7); c.tube(N - 1, [[s * 0.02, 4.1, g.len * 0.49], [s * 0.2, 4.3, g.len * 0.52], [s * 0.35, 4.2, g.len * 0.57]], [0.012, 0.008, 0.016], { sides: 4, sub: 3, c: g.hi, lookAt: (t) => ({ glow: t > 0.8 ? 2 : 0.4 }) }); });
  },
  steer({ w, h, S, walk, life }) { if (h.mood === 'flee') h.mood = 'graze'; w.tCrouch = w.tGraze = 0; const up = S.sun.y < 0.06; if (!up) { w.want = 0; return; } const a = life.time.value * 0.03 + h.o.x + S.ph * 0.8, R = h.owner.size * 0.1, x = Math.sin(a) * R + w.ox * 2.5 - w.x, z = Math.cos(a) * R + w.oz * 2.5 - w.z, l = Math.hypot(x, z) || 1; w.dx = x / l; w.dz = z / l; w.want = walk * 0.8; },
  pose(P, S, g) {
    const up = S.ease(0, S.limp > 0 ? 0 : S.tame || S.sun.y < 0.06 ? 1 : S.pd < 7 ? 0.1 : 0, 0.25), L = g.len, t = S.t * 0.5 * g.slow + S.ph * 40, y0 = S.local(S.x, S.z, S.y).y, d = L / N; S.glow = lerp(0.25, 1.25 + 0.5 * Math.sin(S.t * 0.7 + S.ph * 20), up);
    // Down: a loose coil, edge on, like a tape somebody dropped. Up: a curtain, hung from nothing, folding along its length.
    let cx = 0, cz = -L * 0.34, a = 0.9 * Math.sin(t * 0.3); const high = 5.5 + 2.2 * Math.sin(t * 0.23 + S.ph * 9); for (let i = 0; i <= N; i++) {
      const u = i / N, e = smoothstep(0, 1, clamp(up * 1.7 - (1 - u) * 0.7, 0, 1)), r = 0.34 + 0.95 * (1 - u), q = (1 - u) * 11 + S.ph * 6; a = 1.15 * Math.sin(t * 0.8 - u * 6.5) + 0.5 * Math.sin(t * 0.53 - u * 11 + 1); if (i) { cx += Math.sin(a) * d; cz += Math.cos(a) * d; }
      const gx = Math.sin(q) * r, gz = Math.cos(q) * r; line[i]!.set(lerp(gx, cx, e), y0 + lerp(0.1 + 0.02 * Math.sin(t * 2 + i), high + 0.5 * Math.sin(t * 0.9 - u * 5) + 0.9 * u, e) + 0.6 * Math.sin(e * Math.PI), lerp(gz, cz, e)); const lay = (1 - e) * 1.25; side[i]!.set(Math.sin(lay) * Math.sin(q) + 0.22 * Math.sin(t * 1.1 - u * 8) * e, Math.cos(lay), Math.sin(lay) * Math.cos(q)); }
    for (let i = 0; i < N; i++) P.seg(i, line[i]!, line[i + 1]!, t3().copy(side[i]!).lerp(side[i + 1]!, 0.5)); void f;
  },
  hits: () => [[N - 1, [0, 4, 3], 0.25, 1], [N >> 1, [0, 4, 0], 0.5, 0.4]], solid: () => {}, tall: () => 0.2,
};
export default plan;

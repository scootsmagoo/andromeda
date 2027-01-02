import { mixRgb, type Rgb } from '../../core/math';
import type { P3 } from '../life-mesh';
import type { LifePlan } from './kit/plan';
import { Frame, clamp, lerp, smoothstep, t3, turn } from './kit/pose';

/**
 * A puddle. It is thinking about you. Stand where it can see and it gets up, in the middle first, and grows what it takes to be a head, and
 * two arms, and stands there, dripping, about your height. It copies what you do. It has the walk nearly right.
 */
interface G { skin: Rgb; core: Rgb; lobes: number; seed: number; drip: number }
const BODY = 0, CHEST = 1, HEAD = 2, AR = 3, LG = 7, LOBE = 11, LN = 7, LEN = 0.24, f = new Frame(t3(0, 0, 0).clone());
const plan: LifePlan<G> = {
  id: 'standin', role: 'small', native: true, homes: { toxic: 1 }, voice: 'glop', cell: 0.03,
  notes: ['A puddle that does impressions. At present it does you.', 'Gets up if you stand still, and waves if you wave. Means nothing by it, as far as is known.', 'Has never seen anything with a face, and is doing its best.'],
  genes: (r, w) => ({ skin: mixRgb(r.pick([[0.28, 0.34, 0.06], [0.1, 0.3, 0.26], [0.36, 0.14, 0.26], [0.42, 0.26, 0.04]] as Rgb[]), w.glow, 0.12), core: mixRgb([0.8, 0.95, 0.3], w.glow, 0.5), lobes: LN, seed: r.next() * 9, drip: r.range(0.8, 1.2) }),
  form: (_g, _r, w) => ({ size: w.size(1, 1.25), group: [3, 7], often: 0.7, habitat: 'any', shy: 0, fast: 1.6, voice: 0.3, most: [12, 30], bulk: { arche: 'sprawler', T: 0.9, hip: 0.1, wide: 0.45, deep: 0.1 }, temper: [['docile', 1]], hide: { kind: 'hide', strong: 0 } }),
  bones: () => [{ a: [0, 0.9, 0], b: [0, 1.15, 0], up: [0, 0, 1] }, { a: [0, 1.15, 0], b: [0, 1.5, 0], up: [0, 0, 1] }, { a: [0, 1.52, 0], b: [0, 1.75, 0], up: [0, 0, 1] },
    ...[1, -1].flatMap((s) => [{ a: [s * 0.21, 1.42, 0] as P3, b: [s * 0.3, 1.12, 0] as P3, up: [0, 0, -1] as P3 }, { a: [s * 0.3, 1.12, 0] as P3, b: [s * 0.32, 0.82, 0.04] as P3, up: [0, 0, -1] as P3 }]), ...[1, -1].flatMap((s) => [{ a: [s * 0.1, 0.9, 0] as P3, b: [s * 0.12, 0.48, 0] as P3, up: [0, 0, 1] as P3 }, { a: [s * 0.12, 0.48, 0] as P3, b: [s * 0.13, 0.04, 0] as P3, up: [0, 0, 1] as P3 }]), ...Array.from({ length: LN }, (_, i) => { const a = (i / LN) * 6.283; return { a: [Math.sin(a) * 0.1, 0.03, Math.cos(a) * 0.1] as P3, b: [Math.sin(a) * (0.1 + LEN), 0.03, Math.cos(a) * (0.1 + LEN)] as P3, up: [0, 1, 0] as P3 }; })],
  build(c, g) {
    const J = { c: g.skin, gloss: 1, thin: 0.8, glow: 0.05 };
    c.limb([BODY, CHEST], [0, 0.88, 0], [0, 1.16, 0], 0.145, 0.135, { ...J, k: 0.1 }).egg(CHEST, [0, 1.34, 0], [0.19, 0.19, 0.125], { ...J, k: 0.1 }).limb([CHEST, HEAD], [0, 1.45, 0], [0, 1.58, 0], 0.07, 0.065, { ...J, k: 0.08 }).egg(HEAD, [0, 1.68, 0.005], [0.105, 0.13, 0.115], { ...J, k: 0.05 });
    c.both((s, i) => { const a = AR + i * 2, l = LG + i * 2; c.limb([CHEST, a], [s * 0.14, 1.42, 0], [s * 0.22, 1.38, 0], 0.085, 0.07, { ...J, k: 0.06 }).limb(a, [s * 0.215, 1.4, 0], [s * 0.3, 1.12, 0], 0.062, 0.05, { ...J, k: 0.04 }).limb(a + 1, [s * 0.3, 1.12, 0], [s * 0.32, 0.84, 0.04], 0.05, 0.04, { ...J, k: 0.04 }).egg(a + 1, [s * 0.325, 0.78, 0.05], [0.05, 0.075, 0.042], { ...J, k: 0.04 }); c.limb([BODY, l], [s * 0.07, 0.86, 0], [s * 0.1, 0.74, 0], 0.1, 0.09, { ...J, k: 0.06 }).limb(l, [s * 0.1, 0.8, 0], [s * 0.12, 0.48, 0], 0.09, 0.068, { ...J, k: 0.04 }).limb(l + 1, [s * 0.12, 0.48, 0], [s * 0.13, 0.06, 0], 0.068, 0.09, { ...J, k: 0.04 }).egg(l + 1, [s * 0.13, 0.035, 0.05], [0.1, 0.045, 0.14], { ...J, k: 0.05 });
      // Two lights, about where a face would have them.
      c.ball(HEAD, [s * 0.042, 1.7, 0.103], [0.02, 0.026, 0.014], { c: g.core, glow: 2.2, gloss: 1 }, 8); });
    c.ball(CHEST, [0, 1.33, 0.085], [0.05, 0.06, 0.05], { c: g.core, glow: 1.1, gloss: 1 }, 9);
    for (let i = 0; i < 9; i++) { const a = i * 2.4 + g.seed, y = 0.95 + ((i * 0.618) % 1) * 0.55; c.ball(y > 1.15 ? CHEST : BODY, [Math.sin(a) * 0.14, y, Math.cos(a) * 0.1], 0.016 + 0.012 * Math.abs(Math.sin(i * 3)), { c: mixRgb(g.skin, g.core, 0.6), gloss: 1, glow: 0.5 }, 6); }
    for (let i = 0; i < LN; i++) { const a = (i / LN) * 6.283, s = Math.sin(a), k = Math.cos(a), w = 0.3; c.sheet(6, 7, (u, v, o) => { const e = u * 2 - 1, r = 0.02 + v * (LEN + 0.16), W = w * Math.sin(Math.PI * clamp(0.18 + 0.78 * v, 0, 1)) * 0.95; o.set(s * r + k * e * W * 0.6, 0.02 + 0.055 * Math.sqrt(Math.max(0, 1 - e * e)) * (1 - v * v) + 0.006, k * r - s * e * W * 0.6); }, LOBE + i, (u, v) => ({ ...J, glow: Math.hypot((u - 0.5) * 2, v - 0.5) < 0.25 ? 0.5 : 0.04 })); }
  },
  steer({ w, h, S, pd, px, pz, life, walk, dt }) {
    w.tCrouch = w.tGraze = 0; if (h.mood === 'flee') h.mood = 'graze'; const me = life.player.speed; S.n[60] = clamp((S.n[60] ?? 0) + (pd < 11 && me < 2.6 ? dt / 2.5 : pd > 15 || me > 5 ? -dt * 0.8 : 0), 0, 1); const up = S.n[60] > 0.6; if (up !== (S.n[61] === 1)) { S.n[61] = up ? 1 : 0; S.say(up ? 'rise' : 'glop'); }
    // It turns to face you, stands off a little, and when you step to one side so does it, the other way round, as in a glass.
    if (up) { const a = Math.atan2(px, pz); let d = a - w.head; d = ((d + Math.PI) % 6.2832 + 6.2832) % 6.2832 - Math.PI; w.head += clamp(d, -0.16, 0.16); if (pd > 4.2 && pd < 11 && w.ph > 0.4) { w.dx = px / pd; w.dz = pz / pd; w.want = clamp((pd - 4) * 0.5, 0, walk * 1.3); } else if (pd < 1.7) { w.dx = -px / pd; w.dz = -pz / pd; w.want = walk * 0.8; } else w.want = 0; } else w.want = Math.min(w.want, walk * 0.45);
  },
  pose(P, S, g) {
    const sq = S.ease(0, S.limp > 0 ? 0 : S.tame ? 1 : (S.n[60] ?? 0) > 0.6 ? 1 : 0, 1.5), o = S.spring(1, sq, 0.9, 0.35), u = clamp(o, 0, 1.15), y0 = S.local(S.x, S.z, S.y).y, hill = (i: number, x: number, z: number) => S.rise(i, S.x + (z * Math.sin(S.head) - x * Math.cos(S.head)) * S.s, S.z + (z * Math.cos(S.head) + x * Math.sin(S.head)) * S.s, 6);
    // Your own walk, as understood by a puddle.
    const ph = (S.n[40] = ((S.n[40] ?? 0) + S.dt * S.v / S.s * 4.2) % 6283), go = clamp(S.v / S.walk, 0, 1.2), w = Math.sin(ph) * go, wob = 0.02 * Math.sin(S.t * 3.1 + S.ph * 9), T = Math.max(0.02, u), fat = lerp(1.9, 1, smoothstep(0, 0.9, u)), wave = S.ease(2, Math.max(S.n[62] ?? 0, S.tame ? 0 : S.now(14, 2.2)), 4); S.n[62] = Math.max(0, (S.n[62] ?? 0) - S.dt * 0.3);
    const hipY = y0 + 0.9 * T + 0.02 * Math.abs(w) * u - 0.06 * (1 - T), lean = S.spring(3, clamp(-S.spin * 0.1 + wob, -0.2, 0.2), 1.1, 0.25); f.rest.set(0, 0.9, 0); f.set(t3(0, hipY, 0), turn(0.06 * go + 0.05 * Math.sin(S.t * 0.9 + S.ph * 20), 0.12 * w, lean)); P.put(BODY, f.p, f.q, fat, Math.max(0.03, T), fat);
    const ch = f.at(0, 0.9 + 0.25 * T, 0); P.put(CHEST, ch, f.q, fat, Math.max(0.03, T), fat); const hd = f.at(0, 0.9 + 0.62 * T, 0.01), tilt = S.spring(4, 0.28 * Math.sin(S.t * 0.5 + S.ph * 40) * u, 0.8, 0.4); P.put(HEAD, hd, turn(0.08 * Math.sin(S.t * 0.7) - 0.1 * S.up, clamp(S.look, -0.8, 0.8) * u, lean + tilt), lerp(1.5, 1, clamp(u, 0, 1)), Math.max(0.04, T), lerp(1.5, 1, clamp(u, 0, 1)));
    for (const i of [0, 1]) { const s = i ? -1 : 1, sh = f.at(s * 0.215 * fat, 0.9 + 0.5 * T, 0), up = i === 0 ? wave : 0, sw = s * w * 0.4, side = s * (0.09 + 0.5 * up), el = t3(sh.x + side, lerp(y0 + 0.03, sh.y - 0.29 + 0.27 * up, T), sh.z + sw * 0.5), hn = t3(el.x + s * 0.03 * (1 - up) + s * up * (0.05 + 0.16 * Math.sin(S.t * 8)), lerp(y0 + 0.02, el.y - 0.29 + 0.6 * up, T), el.z + 0.06 + sw * 0.5); P.seg(AR + i * 2, sh, el, t3(0, 0, -1), lerp(1.3, 1, T)); P.seg(AR + i * 2 + 1, el, hn, t3(0, 0, -1), lerp(1.3, 1, T));
      const H = f.at(s * 0.1 * lerp(1.6, 1, T), 0.9 - 0.02 * T, 0), st = -s * w, F = t3(s * 0.14 * lerp(2, 1, T), y0 + 0.04 + Math.max(0, -s * Math.cos(ph)) * 0.07 * go * T, st * 0.26), K = t3((H.x + F.x) / 2, lerp(H.y, F.y, 0.5) + 0.002, (H.z + F.z) / 2 + 0.05 + 0.06 * go); P.seg(LG + i * 2, H, K, t3(0, 0, 1), lerp(1.3, 1, T)); P.seg(LG + i * 2 + 1, K, F, t3(0, 0, 1), lerp(1.3, 1, T)); }
    // What is left of the puddle it came out of.
    for (let i = 0; i < LN; i++) { const a = (i / LN) * 6.283 + 0.1 * Math.sin(S.t * 0.3 + i), r = (0.95 + 0.25 * Math.sin(S.t * 0.8 + i * 2.2 + S.ph * 9) + 0.22 * go * Math.cos(a)) * lerp(2.5, 1.1, clamp(u, 0, 1)) * g.drip, s = Math.sin(a), c = Math.cos(a), h = hill(i, s * r * LEN, c * r * LEN); P.seg(LOBE + i, t3(s * 0.08 * r, y0 + 0.02, c * 0.08 * r), t3(s * (0.08 + LEN) * r, h + 0.02, c * (0.08 + LEN) * r), t3(0, 1, 0), lerp(1.9, 1, clamp(u, 0, 1))); }
  },
  hits: () => [[CHEST, [0, 1.3, 0], 0.22, 0.8], [HEAD, [0, 1.68, 0], 0.13, 0.8], [LOBE, [0, 0.03, 0.2], 0.3, 0.5]], solid: () => {}, tall: (S) => ((S.n[60] ?? 0) > 0.6 ? 1.8 : 0.1),
};
export default plan;

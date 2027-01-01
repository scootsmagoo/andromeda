import { mixRgb, type Rgb } from '../../core/math';
import type { P3 } from '../life-mesh';
import type { LifePlan } from './kit/plan';
import { Legs, row, scale } from './kit/bits';
import { Feet, Frame, clamp, lerp, lie, points, smoothstep, t3, turn } from './kit/pose';

/**
 * Stands at the edge of the lava on one leg for as long as it takes. Then the neck goes, quicker than a door, and comes out white hot at the
 * end with something flapping in it. It holds that up until it has gone red, and then until it has gone grey, and then it is supper.
 */
interface G { plume: Rgb; wing: Rgb; bill: number; neck: number; crest: number; hot: Rgb; iris: Rgb; cape: number; legc: Rgb }
interface K { next: number; t: number; got: number }
const LEG = 1, NK = 5, NN = 6, HD = NK + NN, WG = HD + 1, FISH = WG + 2, f = new Frame(t3(0, 1, 0).clone()), nk = points(NN), legs = new Legs([[0.07, 0.95, -0.02], [-0.07, 0.95, -0.02]], [[0.1, 0.52, -0.1], [-0.1, 0.52, -0.1]], [[0.1, 0.02, 0.02], [-0.1, 0.02, 0.02]], [[0.05, 0, -1], [-0.05, 0, -1]]);
const plan: LifePlan<G> = {
  id: 'firecrane', role: 'shore', native: true, homes: { molten: 1 }, voice: 'croak', cell: 0.022,
  notes: ['Fishes in lava. There are fish. It is best not to think about it.', 'Waits until the catch has stopped glowing. It learned that once.', 'The beak is the hardest thing on the planet, including the planet.'],
  genes: (r, w) => ({ plume: mixRgb(r.pick([[0.09, 0.09, 0.11], [0.3, 0.3, 0.33], [0.22, 0.08, 0.07], [0.5, 0.44, 0.38]] as Rgb[]), w.coat.a, 0.12), wing: r.pick([[0.7, 0.18, 0.05], [0.75, 0.5, 0.1], [0.5, 0.08, 0.2], [0.12, 0.3, 0.4]] as Rgb[]), bill: r.range(0.36, 0.52), neck: r.range(0.13, 0.17), crest: r.int(3, 6), hot: [1, 0.55, 0.15], iris: [1, 0.75, 0.2], cape: r.int(7, 10), legc: [0.16, 0.13, 0.12] }),
  form: (_g, _r, w) => ({ size: w.size(1.5, 2.2), group: [2, 5], often: 0.9, habitat: 'shore', wade: [0.1, 1.2], shy: 6, fast: 3.5, voice: 0.5, most: [8, 22], bulk: { arche: 'stilt', T: 0.45, hip: 0.95, wide: 0.13, deep: 0.13 }, temper: [['skittish', 1], ['docile', 1]], hide: { kind: 'fur', fine: 1.4, strong: 0.4 } }),
  bones: (g) => [{ a: [0, 1, 0], b: [0, 1, 0.3] }, ...legs.bones(), ...row(NN, (i) => [0, 1.1 + g.neck * i, 0.18], [0, 0, -1]), { a: [0, 1.1 + g.neck * NN, 0.18], b: [0, 1.1 + g.neck * NN, 0.5] }, { a: [0.1, 1.08, 0.06], b: [0.16, 1, -0.5], up: [1, 0.2, 0] }, { a: [-0.1, 1.08, 0.06], b: [-0.16, 1, -0.5], up: [-1, 0.2, 0] }, { a: [0, 1.1 + g.neck * NN, 0.18 + 0.1 + g.bill], b: [0, 1 + g.neck * NN, 0.18 + 0.1 + g.bill], up: [0, 0, 1] }],
  build(c, g) {
    const P = { c: g.plume, skin: 0.4 }, hy = 1.1 + g.neck * NN; c.egg(0, [0, 1.02, -0.02], [0.13, 0.135, 0.25], { ...P, k: 0.08 }).egg(0, [0, 1.07, 0.13], [0.1, 0.12, 0.12], { ...P, k: 0.08 });
    c.tube(Array.from({ length: NN }, (_, i) => NK + i), Array.from({ length: NN + 1 }, (_, i): P3 => [0, 1.1 + g.neck * i - (i ? 0 : 0.05), 0.18]), [0.085, 0.055, 0.04, 0.034, 0.032, 0.034, 0.038], { ...P, sides: 9, sub: 3 }); c.egg(HD, [0, hy + 0.01, 0.21], [0.048, 0.05, 0.08], { ...P, k: 0.03 });
    c.cone(HD, [0, hy + 0.005, 0.26], [0, hy - 0.005, 0.28 + g.bill], 0.032, 0.006, { lookAt: (p) => ({ c: p.y > 0.28 * g.bill ? g.hot : p.y > 0.1 * g.bill ? [0.5, 0.12, 0.05] : [0.08, 0.08, 0.09], glow: p.y > 0.28 * g.bill ? 1.4 : p.y > 0.1 * g.bill ? 0.5 : 0, gloss: 0.8 }) }, 7); c.both((s) => c.eye(HD, [s * 0.041, hy + 0.027, 0.24], 0.017, [s, 0.1, 0.5], g.iris)); for (let i = 0; i < g.crest; i++) c.leaf(HD, [0, hy + 0.04, 0.17], [(i / Math.max(1, g.crest - 1) - 0.5) * 0.5, 0.35 - 0.08 * i, -1], [0, 1, 0], 0.3 + 0.05 * i, 0.024, { c: i % 2 ? g.wing : g.plume, thin: 0.4, bend: -0.15 });
    c.both((s, i) => {
      // Wings worn as a cape: the coloured side is kept for when it matters.
      for (let j = 0; j < g.cape; j++) { const t = j / (g.cape - 1); c.leaf(WG + i, [s * (0.1 + 0.02 * t), 1.1 - 0.1 * t, 0.08 - 0.16 * t], [s * (0.06 + 0.1 * t), -0.22 - 0.35 * (1 - t), -1], [s, 0.35, 0], 0.5 - 0.08 * t, 0.1, { lookAt: (q) => ({ c: q > 0.8 ? g.wing : j % 3 === 1 ? mixRgb(g.plume, g.wing, 0.35) : g.plume }), skin: 0.2, thin: 0.3, cup: 0.25 }); }
      const b = LEG + i * 2, k = legs.knee[i]!, p = legs.foot[i]!; c.limb([0, b], [s * 0.06, 0.98, -0.02], [s * 0.085, 0.76, -0.05], 0.075, 0.032, { ...P, k: 0.06 }); c.tube([b, b + 1], [[s * 0.08, 0.8, -0.05], k, [p[0], 0.03, p[2]]], [0.024, 0.02, 0.014], { c: g.legc, sides: 7, sub: 4, ribs: 0.15 }); for (let j = -1; j < 3; j++) { const a = j === 2 ? Math.PI : j * 0.5; c.cone(b + 1, [p[0], 0.02, p[2]], [p[0] + Math.sin(a) * 0.17, 0.006, p[2] + Math.cos(a) * 0.17], 0.014, 0.006, { c: scale(g.legc, 1.4) }, 5); } });
    for (let i = 0; i < 5; i++) c.leaf(0, [0, 1.04 - i * 0.01, -0.22], [(i - 2) * 0.16, -0.35, -1], [0, 1, 0], 0.3, 0.09, { c: i % 2 ? g.plume : g.wing, thin: 0.3 });
    const z = 0.28 + g.bill; c.ball(FISH, [0, hy - 0.05, z - 0.02], [0.03, 0.075, 0.022], { c: g.hot, glow: 2.2 }, 8); c.leaf(FISH, [0, hy - 0.11, z - 0.02], [0, -1, 0.2], [0, 0, 1], 0.07, 0.08, { c: g.hot, glow: 1.8, thin: 1 });
  },
  begin(S) { S.kept = { next: 6 + S.ph * 14, t: -1, got: 0 } satisfies K; },
  steer({ w, h, S, life, dt, walk }) {
    const k = S.kept as K; w.tGraze = w.tCrouch = 0; if (h.mood === 'flee') { k.t = -1; k.got = 0; w.want = walk * 3.4; return; } if (k.t >= 0) { w.want = 0; k.t += dt; if (k.t > 1 && k.got === 0) { k.got = (S.ph * 9.7 + life.time.value * 0.37) % 1 < 0.72 ? 1 : 2; S.say(k.got === 1 ? 'snap' : 'hiss'); } if (k.t > (k.got === 1 ? 11 : 2.4)) { if (k.got === 1) S.say('gulp'); k.t = -1; k.got = 0; k.next = 8 + 20 * ((S.ph * 5.1 + life.time.value * 0.21) % 1); } return; }
    const near = w.h0 < 1.6; k.next -= dt; const wander = Math.sin(life.time.value * 0.05 + S.ph * 40) > 0.75; if (!wander && near) { w.want = 0; const g2 = Math.hypot(w.ge, w.gn); if (g2 > 0.01) { const a = Math.atan2(-w.ge, -w.gn); let d = a - w.head; d = ((d + Math.PI) % 6.2832 + 6.2832) % 6.2832 - Math.PI; w.head += clamp(d, -0.06, 0.06); } if (k.next < 0) { k.t = 0; k.got = 0; } }
    else if (!near) { const q = Math.hypot(w.ge, w.gn); if (q > 0.01) { w.dx = -w.ge / q; w.dz = -w.gn / q; w.want = walk * 0.8; } }
  },
  pose(P, S, g) {
    const k = S.kept as K, F = (S.feet ??= new Feet(legs.home, { step: 0.62, lift: 0.22, time: 0.55, groups: [0, 1], slack: 0.25 })), at = F.step(S), L = F.plane(lie), still = S.ease(0, S.v < 0.1 && S.limp <= 0 && !S.tame ? 1 : 0, 0.9), one = still * (S.ph > 0.5 ? 1 : 0.999), leg = S.ph > 0.5 ? 0 : 1, sit = Math.max(S.low * 0.55, S.limp * 0.85), t = k.t, aim = t >= 0 && t < 0.72 ? smoothstep(0, 0.6, t) : 0, hit = t >= 0.72 && t < 1.15 ? 1 : 0, hold = t >= 1.15 && k.got === 1 ? 1 : 0;
    // One leg goes up into the warm.
    at[leg]!.lerp(t3(legs.hip[leg]![0] * 1.1, L.y + 0.62, 0.08), one * (t >= 0 && t < 1.3 ? 0.4 : 1)); const side = at[1 - leg]!.x * 0.55 * one, lean = S.spring(1, 0.1 * aim + 0.5 * hit - 0.12 * hold, hit ? 3 : 1, 0.6); f.set(t3(side, (L.y + 1 - 0.1 * hit - 0.03 * aim) * (1 - sit) + 0.18 * sit, 0), turn(lean - L.ahead * 0.2 + 0.05 * clamp(S.v, 0, 2), 0, -L.left * 0.3 + S.limp * 1.1)); P.hang(0, f); legs.pose(P, LEG, f, at, 0.02);
    // The neck: an S, drawn back like a bow, or straight, and there is not much in between.
    const root = f.at(0, 1.08, 0.16), hy = 1.1 + g.neck * NN, rest = f.at(Math.sin(S.look) * 0.22, hy - 0.22 + 0.16 * S.up + 0.015 * Math.sin(S.t * 1.1), 0.3 + 0.05 * Math.cos(S.look)), back = f.at(0, hy - 0.38, 0.06), strike = t3(0, L.y + 0.12 + 0.05 * Math.sin(S.t * 30) * hit, 0.62), high = f.at(0.1 * Math.sin(S.t * 7) * smoothstep(5, 1.2, t), hy - 0.08, 0.26), to = t3().copy(rest).lerp(back, aim).lerp(strike, hit).lerp(high, hold), w = hit ? 5 : 1.2, hx = S.spring(2, to.x, w, 0.7), hh = S.spring(3, to.y, w, 0.7), hz = S.spring(4, to.z, w, 0.7), E = t3(hx, hh, hz), D = t3().copy(E).sub(root), full = g.neck * NN * 0.99, l = D.length(); if (l > full) { D.multiplyScalar(full / l); E.copy(root).add(D); } const slack = Math.sqrt(Math.max(0, 1 - Math.min(1, l / full) ** 2)) * full * 0.44;
    for (let i = 0; i <= NN; i++) { const u = i / NN, s = Math.sin(u * 6.2832) * slack * (0.55 + 0.45 * u); nk[i]!.set(lerp(root.x, E.x, u), lerp(root.y, E.y, u), lerp(root.z, E.z, u) + s - Math.sin(u * 3.14) * slack * 0.25); } P.string(NK, nk, NN, f.dir(0, 0.1, -1)); const down = S.spring(5, 0.1 + 0.28 * aim + 1.15 * hit - (hold && t > 9.6 ? 0.9 : 0.05 * hold), hit ? 5 : 1.5, 0.6); P.put(HD, nk[NN]!, turn(down, S.ease(6, clamp(S.look, -1, 1) * (1 - aim - hit), 3), 0.12 * Math.sin(S.t * 0.6 + S.ph * 9) * (1 - aim)));
    for (const i of [0, 1]) { const s = i ? -1 : 1, o = S.spring(7 + i, clamp((S.mood === 'afraid' ? 0.9 + 0.5 * Math.sin(S.t * 9) : 0) + hit * 0.7 + S.now(23, 3) * 0.9 + S.flinch, 0, 1.4), 1.5, 0.45); P.seg(WG + i, f.at(s * 0.1, 1.08, 0.06), f.at(s * (0.14 + 0.5 * Math.sin(Math.min(1.5, o))), 1 + 0.28 * o, -0.5 * Math.cos(Math.min(1.4, o))), f.dir(s, 0.2 + o, 0.2 * o)); }
    const H = P.where(HD, [0, hy, 0.26 + g.bill], t3()), fish = k.got === 1 && t > 1 && t < 10.2; if (fish) { const fl = 0.7 * Math.sin(S.t * 17) * smoothstep(6, 1, t), e = t3(H.x + Math.sin(fl) * 0.1, H.y - Math.cos(fl) * 0.1, H.z); P.seg(FISH, H, e, t3(0, 0, 1)); } else P.gone(FISH, H);
  },
  hits: (g) => [[HD, [0, 1.1 + g.neck * NN, 0.22], 0.09, 1.8], [0, [0, 1.03, 0], 0.18]], solid: (_S, _g, put) => put(0, 0, 0.14), tall: (_S, g) => 1.1 + g.neck * NN,
};
export default plan;

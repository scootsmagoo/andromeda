import { mixRgb, type Rgb } from '../../core/math';
import type { P3 } from '../life-mesh';
import type { LifePlan } from './kit/plan';
import { Legs, scale } from './kit/bits';
import { Feet, Frame, clamp, lie, saturate, smoothstep, t3, turn } from './kit/pose';

/**
 * It grazes on sunlight, and wears ten mirrors to do it with. Each turns on its own stalk, all of them together, like a field of flowers with
 * a grudge. They walk after the sun as it goes, and when it has gone they fold up where they stand; and now and then one catches you with a
 * flash, twice, from across a crater, and somebody further off answers.
 */
interface G { foil: Rgb; body: Rgb; edge: Rgb; size: number; gap: number; iris: Rgb; feel: number; corner: number }
const ROWS = 5, LEG = 1, PN = 13, HD = PN + ROWS * 2, f = new Frame(t3(0, 0.3, 0).clone());
const legs = new Legs([0.38, 0, -0.38].flatMap((z): P3[] => [[0.14, 0.28, z], [-0.14, 0.28, z]]), [0.44, 0, -0.44].flatMap((z): P3[] => [[0.34, 0.34, z], [-0.34, 0.34, z]]), [0.48, 0, -0.48].flatMap((z): P3[] => [[0.42, 0.015, z], [-0.42, 0.015, z]])), pan = (i: number): P3 => [(i % 2 ? -1 : 1) * 0.13, 0.4, 0.44 - (i >> 1) * 0.23];
const plan: LifePlan<G> = {
  id: 'heliograph', role: 'big', native: true, homes: { barren: 1 }, voice: 'sole', cell: 0.026,
  notes: ['Eats sunlight and follows it round the moon. Folds up in the dark.', 'The flash is meant for you. Nobody has found out what it says.', 'Stand where its mirrors point and your shield will charge.'],
  genes: (r, w) => ({ foil: mixRgb(r.pick([[0.86, 0.88, 0.9], [0.92, 0.74, 0.36], [0.85, 0.55, 0.42], [0.6, 0.78, 0.85]] as Rgb[]), w.glow, 0.05), body: mixRgb([0.2, 0.2, 0.22], w.rock, 0.5), edge: r.pick([[0.12, 0.12, 0.14], [0.5, 0.12, 0.05], [0.06, 0.16, 0.24]] as Rgb[]), size: r.range(0.94, 1.1), gap: r.range(0.2, 0.3), iris: [0.03, 0.03, 0.04], feel: r.range(0.2, 0.36), corner: r.next() }),
  form: (_g, _r, w) => ({ size: Math.min(3.4, w.size(1.9, 2.6)), group: [5, 10], often: 0.7, habitat: 'open', shy: 0, fast: 2.5, voice: 0.2, young: true, most: [9, 28], bulk: { arche: 'sprawler', T: 1, hip: 0.3, wide: 0.28, deep: 0.1, shell: true }, temper: [['docile', 1]], hide: { kind: 'hide', strong: 0.3 } }),
  bones: () => [{ a: [0, 0.3, 0], b: [0, 0.3, 0.4] }, ...legs.bones(), ...Array.from({ length: ROWS * 2 }, (_, i) => { const p = pan(i); return { a: p, b: [p[0], p[1] + 0.3, p[2]] as P3, up: [0, 0, 1] as P3 }; }), { a: [0, 0.3, 0.55], b: [0, 0.34, 0.8] }],
  build(c, g) {
    for (let i = 0; i < 6; i++) c.egg(0, [0, 0.3, 0.46 - i * 0.19], [0.15 - 0.012 * i, 0.075, 0.13], { c: i % 2 ? scale(g.body, 1.25) : g.body, skin: 0.25, grain: 0.4, k: 0.03 }); c.egg(HD, [0, 0.33, 0.68], [0.1, 0.06, 0.12], { c: g.body, skin: 0.25, k: 0.05 });
    c.both((s) => { c.ball(HD, [s * 0.07, 0.365, 0.74], [0.035, 0.028, 0.035], { c: g.iris, gloss: 1 }, 9); c.tube(HD, [[s * 0.05, 0.34, 0.78], [s * 0.11, 0.3, 0.78 + g.feel * 0.6], [s * 0.15, 0.06, 0.8 + g.feel]], [0.014, 0.009, 0.014], { c: scale(g.body, 1.5), sides: 5, sub: 4 }); });
    for (let i = 0; i < 6; i++) { const b = LEG + i * 2; c.tube([b, b + 1], [legs.hip[i]!, legs.knee[i]!, legs.foot[i]!], [0.035, 0.026, 0.02], { c: g.body, sides: 6, sub: 4, skin: 0.2 }); const p = legs.foot[i]!; c.ball(b + 1, [p[0], 0.015, p[2]], [0.05, 0.015, 0.05], { c: scale(g.body, 1.4) }, 7); }
    // Mirrors, each of them not quite flat, so that no two flash at the same moment.
    for (let i = 0; i < ROWS * 2; i++) { const p = pan(i), b = PN + i, w = 0.255 * g.size, h = g.gap * 0.78, y = p[1] + 0.085; c.tube(b, [p, [p[0], y, p[2]]], [0.025, 0.018], { c: g.edge, sides: 5, sub: 1 });
      const S = (x: number, e: number): P3 => [p[0] + (p[0] > 0 ? 1 : -1) * 0.11 + x * w, y + 0.008 * Math.sin(x * 9 + i), p[2] + e * h * (1 - 0.16 * g.corner * x * x)]; c.sheet(5, 4, (u, v, o) => { o.set(...S((u - 0.5) * 1.06, (v - 0.5) * 1.06)); o.y -= 0.006; }, b, { c: g.edge, gloss: 0.3 }); c.sheet(8, 6, (u, v, o) => { o.set(...S((u - 0.5) * 0.98, (v - 0.5) * 0.96)); o.y += 0.005; }, b, (u, v) => { const seam = Math.abs(u - 0.5) < 0.05 || Math.abs(v - 0.5) < 0.06; const k = v + 0.14 * Math.sin(u * 5 + i * 2.3); return { c: seam ? scale(g.foil, 0.3) : k < 0.46 ? mixRgb([0.03, 0.035, 0.06], scale(g.foil, 0.5), k * 0.9) : scale(g.foil, 1.05 - 0.55 * (k - 0.46)), gloss: 1, glow: seam ? 0 : k < 0.46 ? 0.08 : 0.16 }; }); }
  },
  steer({ w, h, S, walk, life, pd }) {
    w.tGraze = w.tUp = 0; if (S.sun.y < -0.03) { w.want = 0; w.tCrouch = 1; return; } w.tCrouch = 0; if (h.mood === 'flee') return; if (pd < 6 && life.player.speed < 2) { w.want = 0; return; }
    // After the sun, as far as their own ground goes, and then along it.
    const l = Math.hypot(S.sun.x, S.sun.z) || 1, far = Math.hypot(h.cx, h.cz) > h.owner.size * 0.38, t = life.time.value * 0.01; w.dx = (far ? -h.cx * 0.02 : S.sun.x / l) + (h.cx + w.ox * 1.5 - w.x) * 0.06 + 0.3 * Math.sin(t + S.ph); w.dz = (far ? -h.cz * 0.02 : S.sun.z / l) + (h.cz + w.oz * 1.5 - w.z) * 0.06; const q = Math.hypot(w.dx, w.dz) || 1; w.dx /= q; w.dz /= q; w.want = Math.sin(life.time.value * 0.12 + S.ph * 9) > 0 ? walk * 0.5 : 0;
  },
  pose(P, S) {
    const F = (S.feet ??= new Feet(legs.home, { step: 0.34, lift: 0.08, time: 0.55, groups: [0, 1, 1, 0, 0, 1], slack: 0.3 })), at = F.step(S), L = F.plane(lie), dark = S.ease(0, S.sun.y < -0.03 && !S.tame ? 1 : 0, 0.5), sit = Math.max(dark * 0.5, S.low * 0.4, S.limp * 0.55);
    f.set(t3(0, (L.y + 0.3) * (1 - sit) + 0.09 * sit, 0), turn(-L.ahead * 0.9, 0, S.spring(1, S.spin * 0.05, 1, 0.5) - L.left * 0.9 + S.limp * 0.4)); P.hang(0, f); legs.pose(P, LEG, f, at, 0.01);
    // Where they want to point: at the sun to eat; half way between it and you, to be rude, or polite.
    const sun = S.into(S.sun.x, Math.max(0.12, S.sun.y), S.sun.z).normalize(), you = S.into(S.px, 1.2, S.pz).normalize(), say = S.tame || dark > 0.3 || S.pd > 420 ? 0 : S.now(17, 2.6, 1), to = S.ease(2, say > 0.05 && S.pd > 7 ? 1 : 0, 5), half = t3().copy(sun).add(you).normalize(), n = t3().copy(sun).lerp(half, to).normalize(), up = t3(0, 1, 0); n.lerp(up, clamp(S.v / S.walk, 0, 1) * 0.25).normalize();
    const ref = t3().copy(n).multiplyScalar(2 * n.dot(sun)).sub(sun), hit = S.pd < 500 ? Math.pow(saturate(ref.dot(you)), 220) : 0, wink = to > 0.6 ? (Math.sin(S.t * 9) > 0 ? 1 : 0.1) : 0.5; S.glow = (0.55 + 0.45 * smoothstep(0, 0.2, S.sun.y)) * (1 - dark) * (1 - 0.8 * S.limp) + 10 * hit * wink * (1 - dark);
    for (let i = 0; i < ROWS * 2; i++) { const p = pan(i), s = i % 2 ? -1 : 1, A = f.at(p[0], p[1], p[2]), late = clamp((1 - dark) * 1.5 - (i >> 1) * 0.1, 0, 1), fold = t3(-s * 0.95, 0.3, 0).applyQuaternion(f.q).normalize(), d = t3().copy(fold).lerp(n, late * (1 - S.limp)).normalize(), wob = 0.03 * Math.sin(S.t * 1.3 + i * 1.7 + S.ph * 9); d.x += wob; A.y += 0.03 * (i >> 1) * 0.3; P.seg(PN + i, A, t3().copy(A).addScaledVector(d, 0.3), f.dir(0, 0, 1)); }
    const look = S.ease(3, clamp(S.look, -0.8, 0.8), 2); P.seg(HD, f.at(0, 0.3, 0.55), f.at(Math.sin(look) * 0.2, 0.33 + 0.07 * S.up - 0.05 * S.down + 0.01 * Math.sin(S.t * 1.7), 0.55 + Math.cos(look) * 0.25), f.dir(0, 1, 0));
  },
  hits: () => [[HD, [0, 0.34, 0.7], 0.12, 1.6], [0, [0, 0.32, 0.2], 0.2], [0, [0, 0.32, -0.25], 0.2]], solid: (_S, _g, put) => { put(0, 0.25, 0.22); put(0, -0.25, 0.22); }, tall: () => 0.6,
  saddle: () => ({ bone: 0, at: [0, 0.42, 0.56], half: 0.14, nose: 0.6, brow: 0.5, deep: 0.08, speed: 1.3 }),
};
export default plan;

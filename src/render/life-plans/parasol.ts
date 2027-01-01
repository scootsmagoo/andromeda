import { mixRgb, type Rgb } from '../../core/math';
import type { P3 } from '../life-mesh';
import type { LifePlan } from './kit/plan';
import { Legs, row, scale } from './kit/bits';
import { Feet, Frame, bow, clamp, lerp, lie, points, smoothstep, t3, turn } from './kit/pose';

/**
 * A roof on six legs. Everything small in the desert knows somebody who knows a parasol: they walk in its shade, drink where it digs, and
 * nobody has ever been asked for anything. It can smell water through nine metres of sand. Ask, and it will take you.
 */
export interface Lead { /** Where the water is, map metres, and what it is doing about it: 0 nothing, 1 going, 2 digging, 3 done. */ x: number; z: number; go: 0 | 1 | 2 | 3; t: number }
interface G { rim: number; dome: number; a: Rgb; b: Rgb; lace: number; iris: Rgb; tassel: number; seed: number }
const LEG = 1, TR = 13, T = 7, trunk = points(T), HEAD = TR + T, f = new Frame(t3(0, 1.05, 0).clone());
const legs = new Legs(Array.from({ length: 6 }, (_, i): P3 => [(i % 2 ? -1 : 1) * 0.26, 0.98, ((i >> 1) - 1) * 0.36]), Array.from({ length: 6 }, (_, i): P3 => [(i % 2 ? -1 : 1) * 0.33, 0.52, ((i >> 1) - 1) * 0.42 + ((i >> 1) - 0.5) * 0.06]), Array.from({ length: 6 }, (_, i): P3 => [(i % 2 ? -1 : 1) * 0.34, 0.02, ((i >> 1) - 1) * 0.46]));
const plan: LifePlan<G> = {
  id: 'parasol', role: 'big', native: true, homes: { desert: 1 }, voice: 'hollow', cell: 0.04,
  notes: ['Carries its own shade, and everybody is welcome in it. Smells water through nine metres of sand.', 'Ask it nicely and it will show you where the water is.', 'Six legs, one roof, no walls. Has been called a village.'],
  genes: (r, w) => ({ rim: r.range(0.85, 1.1), dome: r.range(0.26, 0.42), a: mixRgb(w.coat.a, [0.5, 0.3, 0.16], 0.4), b: mixRgb(r.pick([[0.55, 0.14, 0.08], [0.1, 0.3, 0.32], [0.6, 0.4, 0.1]] as Rgb[]), w.coat.b, 0.25), lace: r.int(10, 16), iris: mixRgb([0.5, 0.3, 0.08], w.glow, 0.3), tassel: r.range(0.14, 0.26), seed: r.next() }),
  form: (_g, _r, w) => ({ size: w.size(2.7, 3.7), group: [2, 4], often: 0.55, habitat: 'any', shy: 0, fast: 3, voice: 0.5, young: true, most: [6, 18], bulk: { arche: 'colossus', T: 1, hip: 0.95, wide: 0.3, deep: 0.24 }, temper: [['docile', 1]], hide: { kind: 'hide', fine: 0.9, pupil: 1 } }),
  bones: () => [{ a: [0, 1.05, 0], b: [0, 1.05, 0.3] }, ...legs.bones(), ...row(T, (i) => [0, 0.98 - 0.09 * i, 0.72 + 0.04 * i]), { a: [0, 1.02, 0.52], b: [0, 1, 0.78] }],
  build(c, g) {
    c.egg(0, [0, 1.02, 0], [0.33, 0.24, 0.58], { k: 0.12 }).egg(HEAD, [0, 1, 0.66], [0.16, 0.15, 0.2], { k: 0.12 });
    for (let i = 0; i < 6; i++) { const b = LEG + i * 2, h = legs.hip[i]!, k = legs.knee[i]!, p = legs.foot[i]!; c.limb([b, b + 1], h, k, 0.13, 0.085, { k: 0.08 }).limb(b + 1, k, [p[0], 0.08, p[2]], 0.085, 0.1, { k: 0.06 }); for (let j = 0; j < 4; j++) { const a = (j - 1.5) * 0.5; c.ball(b + 1, [p[0] + Math.sin(a) * 0.1, 0.03, p[2] + Math.cos(a) * 0.1], [0.032, 0.035, 0.03], { c: [0.3, 0.24, 0.17], gloss: 0.4 }, 6); } }
    c.tube(Array.from({ length: T }, (_, i) => TR + i), Array.from({ length: T + 1 }, (_, i): P3 => [0, 0.98 - 0.09 * i, 0.72 + 0.04 * i]), [0.095, 0.08, 0.068, 0.058, 0.05, 0.045, 0.045, 0.06], { sides: 10, sub: 3, ribs: 0.07 });
    c.both((s) => { c.eye(HEAD, [s * 0.14, 1.03, 0.74], 0.03, [s, 0.05, 0.5], g.iris); c.tube(HEAD, [[s * 0.1, 0.92, 0.8], [s * 0.17, 0.72, 0.94], [s * 0.13, 0.62, 1.08]], [0.035, 0.028, 0.006], { sides: 7, sub: 4, c: [0.72, 0.64, 0.48], gloss: 0.5 }); });
    // The roof: two skins, so that it has an underside, painted, because that is the side people see.
    const R = (a: number) => g.rim * (1 + 0.1 * Math.cos(a * 2)) * (1 + 0.035 * Math.cos(a * g.lace)), Y = (r: number) => 1.2 + g.dome * (1 - r * r) - 0.1 * r * r * r;
    for (const top of [1, 0]) c.sheet(44, 8, (u, v, o) => { const a = u * 6.2832, r = 0.02 + v * 0.98, q = R(a) * r; o.set(Math.sin(a) * q * 0.92, Y(r) - (top ? 0 : 0.035 * (1 - v) + 0.006), Math.cos(a) * q * 1.12); }, 0, (u, v) => { const a = u * 6.2832, petal = Math.cos(a * g.lace), ribs = Math.abs(petal) > 0.93; return top ? { c: ribs ? scale(g.a, 0.7) : v > 0.88 ? g.b : mixRgb(g.a, [0.62, 0.52, 0.38], 0.35 * v), skin: 0.35, grain: 0.5, thin: 0.35 } : { c: v > 0.5 && petal * Math.cos(v * 14) > 0.15 ? g.b : ribs ? [0.7, 0.58, 0.4] : mixRgb(g.a, [0.7, 0.55, 0.35], 0.5), thin: 0.5, skin: 0, glow: v > 0.86 && petal > 0.8 ? 0.9 : 0.02 }; }, true);
    c.limb(0, [0, 1.1, 0], [0, 1.28, 0], 0.26, 0.2, { k: 0.1 });
    if (!c.far) for (let i = 0; i < g.lace * 2; i++) { const a = ((i + 0.5) / (g.lace * 2)) * 6.2832, q = R(a) * 0.985, x = Math.sin(a) * q * 0.92, z = Math.cos(a) * q * 1.12, l = g.tassel * (i % 2 ? 1 : 0.6); c.tube(0, [[x, 1.1, z], [x, 1.1 - l * 0.6, z], [x * 1.01, 1.1 - l, z * 1.01]], [0.008, 0.006, 0.016], { sides: 4, sub: 1, c: i % 2 ? g.b : [0.66, 0.55, 0.38], lookAt: (t) => ({ glow: t > 0.8 && i % 2 ? 1.1 : 0 }) }); }
  },
  begin(S) { S.kept = { x: 0, z: 0, go: 0, t: 0 } satisfies Lead; },
  steer({ w, h, S, seek, life, walk, pd, dt }) {
    const k = S.kept as Lead; w.tCrouch = Math.min(w.tCrouch, h.mood === 'rest' ? 1 : 0);
    if (k.go) { w.tCrouch = 0; if (h.mood === 'rest') h.mood = 'graze'; }
    if (k.go === 1) { h.bored = 20; h.until = Math.max(h.until, 4); const d = seek(k.x, k.z, 1.5 + w.s * 0.8, pd > 26 ? 0 : walk * 1.25); w.tGraze = 0; w.tUp = 0.4; if (pd > 26) { w.want = 0; w.tYaw = 0.6; if ((k.t -= dt) < 0) { k.t = 9; S.say('hollow'); } } if (d < 2.5 + w.s) { k.go = 2; k.t = 6.5; S.say('dig'); } return; }
    if (k.go === 2) { w.want = 0; w.tGraze = 1; k.t -= dt; if (w.d < 90 && Math.sin(life.time.value * 5) > 0) life.dust(w.p, 0.5); if (k.t < 0) { k.go = 3; k.t = 40; S.say('well'); } return; }
    if (k.go === 3) { w.want = 0; w.tGraze = 1; if ((k.t -= dt) < 0) k.go = 0; return; }
    // The little ones stay in the shade.
    if (w.s < h.owner.spec.size * 0.7) { let m = h.list[0]!; for (const q of h.list) if (q.s > m.s) m = q; if (m !== w) { const a = S.ph * 6.28, x = m.x + Math.sin(a) * 0.3 - S.sun.x * w.s * 0.5 - w.x, z = m.z + Math.cos(a) * 0.3 - S.sun.z * w.s * 0.5 - w.z, l = Math.hypot(x, z) || 1; w.dx = x / l; w.dz = z / l; w.want = clamp(m.v + (l - 1) * 0.7, 0, walk * 3); } }
  },
  pose(P, S, g) {
    const k = S.kept as Lead, F = (S.feet ??= new Feet(legs.home, { step: 0.5, lift: 0.11, time: 0.95, groups: [0, 1, 1, 0, 0, 1], slack: 0.3, heavy: 0.7 })), at = F.step(S), L = F.plane(lie), sit = Math.max(S.low * 0.55, S.limp * 0.62), dig = S.ease(0, k.go === 2 ? 1 : 0, 2), y = (L.y + 1.03) * (1 - sit) + 0.3 * sit + 0.008 * Math.sin(S.t * 0.9 + S.ph * 9);
    f.set(t3(S.spring(1, (at[0]!.x + at[1]!.x + at[4]!.x + at[5]!.x) * 0.12, 0.5), y, 0), turn(-L.ahead * 0.7 + 0.16 * dig + 0.05 * S.down, 0, S.spring(2, S.spin * 0.06 + (F.air[0]! - F.air[1]!) * 0.05, 0.5) - L.left * 0.6 + S.limp * 0.25)); P.hang(0, f); legs.pose(P, LEG, f, at, 0.01, 1);
    const look = S.ease(3, clamp(S.look, -0.8, 0.8), 2), nod = S.ease(4, S.up * 0.2 - S.down * 0.25 - dig * 0.3, 2), hd = f.at(Math.sin(look) * 0.14, 1 + nod * 0.5, 0.74); P.seg(HEAD, f.at(0, 1.02, 0.5), hd, f.dir(0, 1, 0));
    // The trunk: swinging, or asking, or up to the elbow in the ground.
    const root = f.at(Math.sin(look) * 0.14, 0.97 + nod * 0.5, 0.74), ask = S.ease(5, !S.tame && k.go === 0 && S.pd / S.s < 2.2 && S.v < S.walk * 0.4 && S.mood !== 'afraid' ? 1 : 0, 1.5), sw = Math.sin(S.t * 0.8 + S.ph * 9), to = t3(0.12 * sw + Math.sin(look) * 0.3, L.y + lerp(0.3 + 0.16 * S.up, 0.02, Math.max(S.down, k.go === 3 ? 1 : 0)), 0.95 + 0.08 * Math.sin(S.t * 0.63)); if (ask > 0.01) { const q = S.local(S.x + S.px, S.z + S.pz, S.y), d = Math.max(0.1, Math.hypot(q.x, q.z)), r = Math.min(1.35, Math.max(0.5, d - 0.25)); to.lerp(t3((q.x / d) * r, L.y + 1.35 / S.s + 0.03 * sw, Math.max(0.3, (q.z / d) * r)), ask); }
    if (dig > 0.01) to.lerp(t3(0.14 * Math.sin(S.t * 2.1), L.y - 0.1 + 0.16 * Math.max(0, Math.sin(S.t * 4.2)), 1.02), dig);
    const tip = t3(S.spring(6, to.x, 0.8, 0.5), S.spring(7, to.y, 0.8, 0.5), S.spring(8, to.z, 0.8, 0.5)); if (S.limp > 0) tip.lerp(t3(0.3, 0.06, 1), S.limp); bow(root, t3().copy(root).add(f.dir(0, -0.25, 0.12)), t3(tip.x * 0.8, tip.y + 0.22, tip.z - 0.02), tip, trunk, T); P.string(TR, trunk, T, t3(0, 0.2, 1)); void g; void smoothstep;
  },
  hits: () => [[HEAD, [0, 1, 0.72], 0.18, 1.6], [0, [0, 1, 0.1], 0.34], [0, [0, 1, -0.35], 0.3], [0, [0, 1.35, 0], 0.4, 0.4]],
  solid(S, _g, put) { if (S.feet) for (const p of S.feet.at) put(p.x, p.z, 0.1); }, tall: () => 1.5,
  saddle: (g) => ({ bone: 0, at: [0, 1.2 + ((g as G | null)?.dome ?? 0.34), 0], half: 0.16, nose: 1.1, brow: 1.1, deep: 0.3, speed: 0.95 }),
};
export default plan;

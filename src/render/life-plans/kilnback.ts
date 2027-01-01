import * as THREE from 'three';
import { mixRgb, type Rgb } from '../../core/math';
import type { LifePlan } from './kit/plan';
import { Legs, scale } from './kit/bits';
import { Feet, Frame, clamp, lerp, lie, smoothstep, t3, turn } from './kit/pose';

/**
 * Basalt cools into columns. This one wears them. There is a furnace under the columns, and it is never let out; by night the joints
 * between them are red, and everybody cold for a kilometre round comes and stands by it, as one does by a stove in a station.
 */
interface G { rock: Rgb; hot: Rgb; rows: number; crown: number; skin: Rgb; iris: Rgb; door: number; stack: number; seed: number }
const LEG = 1, NK = 9, JAW = 10, TL = 11, f = new Frame(t3(0, 0.5, 0).clone());
const legs = new Legs([[0.32, 0.42, 0.36], [-0.32, 0.42, 0.36], [0.32, 0.42, -0.38], [-0.32, 0.42, -0.38]], [[0.48, 0.3, 0.44], [-0.48, 0.3, 0.44], [0.48, 0.3, -0.46], [-0.48, 0.3, -0.46]], [[0.5, 0.02, 0.5], [-0.5, 0.02, 0.5], [0.5, 0.02, -0.52], [-0.5, 0.02, -0.52]]);
const plan: LifePlan<G> = {
  id: 'kilnback', role: 'big', native: true, homes: { molten: 1 }, voice: 'bellows', cell: 0.036,
  notes: ['There is a furnace in it. It has not gone out since it hatched.', 'Good for warming hands, drying socks and firing pots. Does not mind which.', 'Eats coal when it can get it and hills when it cannot.'],
  genes: (r, w) => ({ rock: mixRgb([0.13, 0.13, 0.145], w.rock, 0.3), hot: mixRgb([1, 0.3, 0.05], [1, 0.6, 0.12], r.next()), rows: r.int(3, 4), crown: r.range(0.34, 0.6), skin: mixRgb([0.2, 0.14, 0.11], w.coat.a, 0.35), iris: [1, 0.7, 0.2], door: r.int(5, 8), stack: r.int(1, 3), seed: r.next() * 9 }),
  form: (_g, _r, w) => ({ size: w.size(2.4, 3.6), group: [2, 5], often: 0.7, habitat: 'any', shy: 0, fast: 2, voice: 0.4, young: true, most: [7, 20], bulk: { arche: 'dome', T: 1.3, hip: 0.4, wide: 0.5, deep: 0.4, shell: true }, temper: [['docile', 3], ['defensive', 1]], hide: { kind: 'scale', fine: 0.8, strong: 0.4 } }),
  bones: () => [{ a: [0, 0.5, 0], b: [0, 0.5, 0.4] }, ...legs.bones(), { a: [0, 0.42, 0.55], b: [0, 0.46, 0.95] }, { a: [0, 0.4, 0.88], b: [0, 0.37, 1.1] }, { a: [0, 0.38, -0.62], b: [0, 0.2, -1.05] }],
  build(c, g) {
    const S = { c: g.skin, skin: 0.7 }; c.egg(0, [0, 0.42, 0], [0.44, 0.2, 0.62], { ...S, k: 0.08 }); c.limb([0, NK], [0, 0.42, 0.45], [0, 0.46, 0.9], 0.19, 0.13, { ...S, k: 0.08 }).egg(NK, [0, 0.49, 0.95], [0.135, 0.11, 0.17], { ...S, k: 0.06 }).egg(JAW, [0, 0.4, 0.99], [0.11, 0.05, 0.15], { ...S, k: 0.02 }); c.limb([0, TL], [0, 0.38, -0.55], [0, 0.22, -1.02], 0.13, 0.03, { ...S, k: 0.08 });
    c.ball(NK, [0, 0.435, 0.97], [0.1, 0.018, 0.14], { c: g.hot, glow: 1.9 }, 8); c.both((s, i) => { c.eye(NK, [s * 0.115, 0.53, 1], 0.03, [s, 0.2, 0.6], g.iris); c.ball(NK, [s * 0.05, 0.51, 1.11], 0.016, { c: g.hot, glow: 1.3 }, 6); void i; });
    for (let i = 0; i < 4; i++) { const b = LEG + i * 2, h = legs.hip[i]!, k = legs.knee[i]!, p = legs.foot[i]!; c.limb([b, b + 1], h, k, 0.15, 0.11, { ...S, k: 0.06 }).limb(b + 1, k, [p[0], 0.06, p[2]], 0.11, 0.105, { ...S, k: 0.05 }); for (let j = 0; j < 4; j++) { const a = (j - 1.5) * 0.45; c.cone(b + 1, [p[0] + Math.sin(a) * 0.09, 0.05, p[2] + Math.cos(a) * 0.09], [p[0] + Math.sin(a) * 0.17, 0.012, p[2] + Math.cos(a) * 0.17], 0.03, 0.01, { c: g.rock, gloss: 0.5 }, 6); } for (let j = 0; j < 3; j++) { const x = Math.sign(p[0]); c.solid(b, new THREE.CylinderGeometry(0.045, 0.055, 0.07, 6), new THREE.Matrix4().makeRotationZ(-x * 1.3).setPosition(h[0] + x * (0.13 + j * 0.03), h[1] + 0.05 - j * 0.07, h[2]), { c: g.rock, grain: 1 }); } }
    // The fire, and the columns standing in it with a gap between each and the next.
    c.sheet(20, 7, (u, v, o) => { const a = u * 6.2832, r = Math.sin(v * 1.5708); o.set(Math.sin(a) * r * 0.49, 0.46 + 0.36 * Math.cos(v * 1.5708), Math.cos(a) * r * 0.64); }, 0, (_u, v) => ({ c: g.hot, glow: 1.9 - v * 0.8 }), true);
    const d = 0.155; for (let q = -5; q <= 5; q++) for (let r = -5; r <= 5; r++) { const x = d * (q + r * 0.5), z = d * r * 0.866, e = (x / 0.53) ** 2 + (z / 0.68) ** 2; if (e > 1.06) continue; const j = Math.abs(Math.sin(q * 12.9 + r * 78.2 + g.seed)), top = 0.5 + 0.38 * Math.sqrt(Math.max(0, 1 - e)) + j * 0.085 + (e < 0.14 ? g.crown * 0.22 : 0), lo = 0.42 - 0.06 * (1 - e), R = d * 0.52, lean = 0.28 * e, far = c.far; if (far && (q + r) % 2) continue;
      c.solid(0, new THREE.CylinderGeometry(R * (far ? 1.5 : 1), R * (far ? 1.45 : 0.97), top - lo, 6, 1), new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler((z / 0.68) * lean * 1.5, 0.52, (-x / 0.53) * lean * 1.5)).setPosition(x * (1 + 0.1 * e), (top + lo) / 2, z * (1 + 0.1 * e)), { grain: 1, lookAt: (p) => ({ c: p.y > 0 ? scale(g.rock, 0.95 + 0.7 * j) : mixRgb(g.rock, g.hot, 0.3), glow: p.y > 0 ? 0 : 0.35, grain: 1 }) }); }
    for (let i = 0; i < g.stack; i++) { const x = (i - (g.stack - 1) / 2) * 0.17; c.tube(0, [[x, 0.9, -0.14], [x, 1.06, -0.15], [x, 1.2 + 0.05 * (i % 2), -0.19]], [0.085, 0.066, 0.075], { c: g.rock, sides: 7, sub: 1, grain: 1 }); c.ball(0, [x, 1.21 + 0.05 * (i % 2), -0.19], [0.055, 0.02, 0.055], { c: g.hot, glow: 2.2 }, 8); }
    // The door, in front, with a grate.
    c.ball(0, [0, 0.6, 0.66], [0.15, 0.11, 0.05], { c: g.hot, glow: 2.4 }, 10); for (let i = 0; i < g.door; i++) { const x = (i / (g.door - 1) - 0.5) * 0.27; c.cone(0, [x, 0.49, 0.71], [x * 0.9, 0.71, 0.69], 0.012, 0.01, { c: scale(g.rock, 0.7), gloss: 0.4 }, 5); }
  },
  steer({ w, S, walk, pd, life }) { if (w.want > 0) w.want = Math.min(w.want, walk * 0.9); if (pd < 5.5 && life.player.speed < 1.2) { w.want = 0; w.tUp = 0.4; } void S; },
  pose(P, S, g) {
    const F = (S.feet ??= new Feet(legs.home, { step: 0.42, lift: 0.1, time: 0.85, groups: [0, 1, 1, 0], slack: 0.35, heavy: 0.9 })), at = F.step(S), L = F.plane(lie), sit = Math.max(S.low * 0.24, S.limp * 0.3), breath = 0.5 + 0.5 * Math.sin(S.t * 0.62 + S.ph * 9), tuck = S.ease(0, Math.max(S.flinch, S.limp * 0.3), 4);
    S.glow = lerp(0.55, 1.15, breath) * (1 - 0.8 * S.limp) * lerp(0.8, 1.25, S.dark); f.set(t3(0, L.y + 0.5 - sit + 0.012 * breath, 0), turn(-L.ahead * 0.8, 0, S.spring(1, (F.air[0]! - F.air[1]! + F.air[2]! - F.air[3]!) * 0.035, 0.7, 0.5) - L.left * 0.8)); P.hang(0, f); legs.pose(P, LEG, f, at, 0.02, 1);
    const look = S.ease(2, clamp(S.look - S.spin * 0.4, -0.7, 0.7), 1.6), nod = S.ease(3, S.down * -0.2 + S.up * 0.12 + 0.015 * Math.sin(S.t * 0.9 + S.ph), 1.5), out = 0.42 * (1 - 0.55 * tuck), N = f.at(0, 0.42, 0.55), E = f.at(Math.sin(look) * out * 0.8, 0.46 + nod, 0.55 + Math.cos(look) * out); P.seg(NK, N, E, f.dir(0, 1, 0)); const chew = S.down * (0.5 + 0.5 * Math.sin(S.t * 3.4)) * 0.05 + 0.02 * breath; P.seg(JAW, t3(lerp(N.x, E.x, 0.83), lerp(N.y, E.y, 0.83) - 0.045, lerp(N.z, E.z, 0.83)), t3(E.x + Math.sin(look) * 0.17, E.y - 0.07 - chew, E.z + Math.cos(look) * 0.17), f.dir(0, 1, 0)); P.seg(TL, f.at(0, 0.38, -0.62), f.at(S.spring(4, 0.08 * Math.sin(S.t * 0.7 + S.ph * 9) + S.spin * 0.15, 0.5, 0.4), 0.2, -1.03), f.dir(0, 1, 0)); void g; void smoothstep;
  },
  hits: () => [[NK, [0, 0.49, 0.95], 0.15, 1.6], [0, [0, 0.62, 0.15], 0.45, 0.6], [0, [0, 0.62, -0.3], 0.42, 0.6]], solid: (_S, _g, put) => { put(0, 0.22, 0.46); put(0, -0.25, 0.46); }, tall: () => 1,
  saddle: () => ({ bone: 0, at: [0, 0.98, 0.16], half: 0.22, nose: 1.1, brow: 0.6, deep: 0.3, speed: 0.85 }),
};
export default plan;

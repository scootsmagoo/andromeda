import * as THREE from 'three';
import type { Rgb } from '../../core/math';
import { mixRgb } from '../../core/math';
import type { P3 } from '../life-mesh';
import type { Clay } from './kit/clay';
import type { LifePlan } from './kit/plan';
import { Feet, Frame, clamp, lerp, lie, t3, turn } from './kit/pose';

/**
 * Soft behind, and knows it. It lives in whatever it found: a boulder with the moss still on, the nose of somebody's ship, a hut with a
 * window and a chimney. Sit down near one and it is scenery. Walk past, and the scenery gets up and moves along.
 */
type House = 0 | 1 | 2;
interface G { homes: House[]; claw: number; stalk: number; legs: number; iris: Rgb; moss: Rgb; rock: Rgb; paint: Rgb; lamp: Rgb; seed: number }
const LEGS = 6, EYE = 13, CLAW = 15, HOME = 17, f = new Frame(t3(0, 0.34, 0).clone());
const SIDE = Array.from({ length: LEGS }, (_, i) => (i % 2 ? -1 : 1)), ROW = Array.from({ length: LEGS }, (_, i) => (i >> 1) - 1);
const hip = (i: number): P3 => [SIDE[i]! * 0.3, 0.32, ROW[i]! * 0.24 + 0.05], knee = (i: number): P3 => [SIDE[i]! * 0.72, 0.5, ROW[i]! * 0.42 + 0.05], foot = (i: number): P3 => [SIDE[i]! * 0.95, 0, ROW[i]! * 0.62 + 0.08];
const m = (p: P3, s: P3 = [1, 1, 1], e: P3 = [0, 0, 0]) => new THREE.Matrix4().compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...e)), new THREE.Vector3(...s));
function lump(c: Clay, on: number, at: P3, r: P3, seed: number, rock: Rgb, moss: Rgb) {
  const g = new THREE.IcosahedronGeometry(1, c.far ? 1 : 3), p = g.getAttribute('position'), v = new THREE.Vector3(), q = new THREE.Vector3(), cut = Array.from({ length: 11 }, (_, i) => { const a = i * 2.4 + seed, y = 1 - (i + 0.5) / 5.5; return new THREE.Vector4(Math.cos(a) * Math.sqrt(1 - y * y), y, Math.sin(a) * Math.sqrt(1 - y * y), 0.72 + 0.2 * Math.abs(Math.sin(i * 12.9 + seed * 7))); });
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).normalize(); let d = 1; for (const k of cut) { const w = v.x * k.x + v.y * k.y + v.z * k.z; if (w > 0.1) d = Math.min(d, k.w / w); } d += 0.02 * Math.sin(v.x * 9 + seed) * Math.sin(v.y * 11) * Math.sin(v.z * 8); p.setXYZ(i, v.x * d, v.y * d, v.z * d); }
  g.computeVertexNormals(); void q; c.solid(on, g, m(at, r), { grain: 1, lookAt: (p1) => { const k = clamp((p1.y - 0.35 + 0.25 * Math.sin(p1.x * 5 + seed) * Math.sin(p1.z * 6)) * 3, 0, 1); return { c: mixRgb(rock, moss, k), grain: 1 - 0.3 * k }; } });
}
const plan: LifePlan<G> = {
  id: 'hermit', role: 'herd', homes: { terran: 1, ocean: 1.1, exotic: 0.8 }, voice: 'clack', cell: 0.035,
  notes: ['Lives in what it finds. Has been looking at your ship.', 'Count the boulders. Count them again.', 'Moves house without leaving home.'],
  genes: (r, w) => ({ homes: r.chance(0.3) ? [0, 1, 2] : r.pick([[0, 2], [0, 1], [0, 0, 1, 2], [2, 1]] as House[][]), claw: r.range(0.8, 1.35), stalk: r.range(0.18, 0.34), legs: r.range(0.9, 1.15), iris: mixRgb(w.glow, [0.8, 0.5, 0.1], r.next()), moss: mixRgb(w.flora, [0.12, 0.16, 0.05], 0.4), rock: mixRgb(w.rock, [0.3, 0.28, 0.25], 0.5), paint: r.pick([[0.42, 0.09, 0.05], [0.07, 0.2, 0.26], [0.5, 0.34, 0.07], [0.5, 0.48, 0.42]] as Rgb[]), lamp: [1, 0.66, 0.3], seed: r.next() * 9 }),
  form: (_g, _r, w) => ({ size: w.size(1.3, 2.3), group: [3, 6], often: 0.42, shy: 1, fast: 2.6, voice: 0.3, young: true, bulk: { arche: 'dome', T: 0.9, hip: 0.5, wide: 0.55, deep: 0.5, shell: true }, temper: [['docile', 2], ['defensive', 1]], hide: { kind: 'scale', fine: 1.4 } }),
  bones: () => [{ a: [0, 0.34, 0], b: [0, 0.34, 0.4] }, ...Array.from({ length: LEGS }, (_, i) => [{ a: hip(i), b: knee(i), up: [0, 1, 0] as P3 }, { a: knee(i), b: foot(i), up: [SIDE[i]!, 0.3, 0] as P3 }]).flat(),
    { a: [0.1, 0.44, 0.42], b: [0.13, 0.74, 0.5] }, { a: [-0.1, 0.44, 0.42], b: [-0.13, 0.74, 0.5] }, { a: [0.24, 0.3, 0.42], b: [0.3, 0.24, 0.8] }, { a: [-0.24, 0.3, 0.42], b: [-0.3, 0.24, 0.8] }, ...[0, 1, 2].map(() => ({ a: [0, 0.34, -0.1] as P3, b: [0, 0.8, -0.1] as P3, up: [0, 0, 1] as P3 }))],
  build(c, g) {
    c.egg(0, [0, 0.34, 0.16], [0.34, 0.17, 0.4], { k: 0.1 }).egg(0, [0, 0.36, -0.2], [0.3, 0.2, 0.34], { k: 0.12 }).egg(0, [0, 0.35, 0.48], [0.18, 0.11, 0.13], { k: 0.08 });
    const shell = { gloss: 0.5, skin: 0.9 };
    for (let i = 0; i < LEGS; i++) { const a = hip(i), k = knee(i), e = foot(i), b = 1 + i * 2; c.tube([b, b + 1], [a, k, [lerp(k[0], e[0], 0.7), 0.2, lerp(k[2], e[2], 0.7)], e], [0.085, 0.075, 0.05, 0.018], { sides: 8, sub: 4, ...shell, lookAt: (t) => (t > 0.8 ? { c: [0.08, 0.06, 0.05], skin: 0 } : {}) }); }
    c.both((s, i) => {
      c.tube(EYE + i, [[s * 0.1, 0.42, 0.42], [s * 0.12, 0.58, 0.47], [s * 0.13, 0.5 + g.stalk, 0.5]], [0.032, 0.022, 0.026], { sides: 7, sub: 3 }).eye(EYE + i, [s * 0.13, 0.54 + g.stalk, 0.51], 0.062, [s * 0.2, 0.1, 1], g.iris);
      const k = i ? 0.78 : g.claw; c.tube(CLAW + i, [[s * 0.22, 0.3, 0.4], [s * 0.33, 0.27, 0.56], [s * 0.3, 0.24, 0.68]], [0.06, 0.07, 0.08 * k], { ...shell, sub: 3 }).ball(CLAW + i, [s * 0.29, 0.24, 0.76], [0.1 * k, 0.13 * k, 0.14], shell).cone(CLAW + i, [s * 0.3, 0.3, 0.8], [s * 0.22, 0.3, 1.02], 0.07 * k, 0.012, shell, 7).cone(CLAW + i, [s * 0.3, 0.17, 0.8], [s * 0.24, 0.22, 1.0], 0.055 * k, 0.012, shell, 7);
      if (!c.far) for (let j = 0; j < 2; j++) c.tube(0, [[s * 0.06, 0.36, 0.56], [s * (0.16 + j * 0.1), 0.36 + j * 0.1, 0.78], [s * (0.24 + j * 0.16), 0.3 + j * 0.24, 1.0]], [0.01, 0.006, 0.003], { sides: 4, sub: 3, c: [0.3, 0.12, 0.06] });
    });
    if (g.homes.includes(0)) { lump(c, HOME, [0, 0.82, -0.14], [0.86, 0.74, 0.9], g.seed, g.rock, g.moss); if (!c.far) for (let i = 0; i < 9; i++) { const a = i * 2.4, r = 0.18 + 0.06 * i, y = 1.44 - r * r * 0.55; for (let j = 0; j < 3; j++) c.leaf(HOME, [Math.cos(a) * r, y, -0.14 + Math.sin(a) * r], [Math.sin(a + j * 2), 1.4, Math.cos(a + j * 2)], [0, 0, 1], 0.16 + 0.05 * (i % 3), 0.045, { c: g.moss, thin: 0.5, bend: 0.3 }); } }
    if (g.homes.includes(1)) {
      // The front end of something that came down a good while ago.
      const hull: Rgb = [0.34, 0.35, 0.36], rust: Rgb = [0.2, 0.085, 0.035], worn = (p: THREE.Vector3) => { const k = Math.sin(p.x * 7 + g.seed) * Math.sin(p.y * 9 + 1) * Math.sin(p.z * 8 + g.seed); return { c: k > 0.25 ? rust : Math.abs(p.y - 0.15) < 0.12 ? g.paint : hull, gloss: k > 0.25 ? 0.1 : 0.45, grain: 0.35 }; };
      c.solid(HOME + 1, new THREE.LatheGeometry([[0.62, -0.85], [0.7, -0.5], [0.66, 0], [0.5, 0.5], [0.24, 0.92], [0.02, 1.02]].map((q) => new THREE.Vector2(...(q as [number, number]))), c.far ? 7 : 16), m([0, 0.84, -0.3], [1, 1, 1], [-1.15, 0, 0.16]), { lookAt: worn });
      c.solid(HOME + 1, new THREE.TorusGeometry(0.66, 0.05, c.far ? 3 : 6, c.far ? 7 : 16), m([-0.05, 0.62, 0.12], [1, 1, 1], [0.42, 0, 0.16]), { c: rust, grain: 0.5 }); c.ball(HOME + 1, [0.34, 1.16, -0.5], [0.16, 0.16, 0.16], { c: g.lamp, glow: 0.7, gloss: 0.9 }); c.box(HOME + 1, [-0.5, 1.1, -0.7], [0.06, 0.42, 0.5], { c: hull, grain: 0.3, gloss: 0.4 }, [0.3, 0, 0.7]); c.cone(HOME + 1, [0.1, 1.4, -0.75], [0.16, 2.0, -0.86], 0.018, 0.008, { c: hull }, 5).ball(HOME + 1, [0.16, 2.02, -0.86], 0.035, { c: [1, 0.2, 0.1], glow: 1.5 }, 6);
      for (let i = 0; i < (c.far ? 0 : 5); i++) { const a = i * 1.1; c.leaf(HOME + 1, [Math.cos(a) * 0.5, 1.1 + 0.2 * Math.sin(a), -0.6 + 0.3 * Math.sin(a * 2)], [Math.cos(a), 0.6, Math.sin(a)], [0, 1, 0], 0.22, 0.06, { c: g.moss, thin: 0.5, bend: -0.3 }); }
    }
    if (g.homes.includes(2)) {
      // Somebody built this. Somebody must have gone out for a walk, and come back to nothing.
      const wall: Rgb = [0.42, 0.35, 0.25], beam: Rgb = [0.13, 0.075, 0.04], h = HOME + 2, w = 0.62, d = 0.68, y0 = 0.46, y1 = 1.28;
      c.box(h, [0, (y0 + y1) / 2, -0.18], [w * 2, y1 - y0, d * 2], { c: wall, grain: 0.5 }); for (const x of [-1, 1]) for (const z of [-1, 1]) c.box(h, [x * w, (y0 + y1) / 2, -0.18 + z * d], [0.1, y1 - y0 + 0.06, 0.1], { c: beam, grain: 0.8 });
      c.box(h, [0, y0, -0.18], [w * 2.16, 0.1, d * 2.14], { c: beam, grain: 0.8 }); c.both((s) => { c.box(h, [s * 0.4, y1 + 0.24, -0.18], [0.98, 0.09, d * 2.5], { c: mixRgb(g.paint, beam, 0.45), grain: 0.7 }, [0, 0, -s * 0.72]); if (!c.far) for (let i = 0; i < 5; i++) c.box(h, [s * 0.44, y1 + 0.27, -0.18 - d * 1.1 + i * d * 0.55], [0.94, 0.05, 0.06], { c: beam, grain: 0.7 }, [0, 0, -s * 0.72]); });
      c.solid(h, new THREE.CylinderGeometry(0.001, w * 1.02, 0.58, 3, 1), m([0, y1 + 0.26, -0.18 + d - 0.03], [1, 1, 0.06], [0, 0, 0]), { c: wall, grain: 0.5 });
      c.box(h, [0.3, y1 + 0.55, -0.5], [0.2, 0.6, 0.2], { c: g.rock, grain: 1 }); c.box(h, [0.24, 0.92, 0.515], [0.3, 0.3, 0.03], { c: g.lamp, glow: 1.3 }).box(h, [0.24, 0.92, 0.535], [0.035, 0.34, 0.03], { c: beam }).box(h, [0.24, 0.92, 0.535], [0.34, 0.035, 0.03], { c: beam }); c.box(h, [-0.26, 0.84, 0.515], [0.34, 0.66, 0.05], { c: g.paint, grain: 0.5 }).ball(h, [-0.14, 0.84, 0.55], 0.025, { c: [0.6, 0.45, 0.15], gloss: 0.9 }, 6);
      c.box(h, [w + 0.03, 0.94, -0.3], [0.03, 0.28, 0.34], { c: g.lamp, glow: 1.3 }); c.box(h, [-w - 0.14, 0.72, -0.2], [0.22, 0.05, 0.5], { c: beam, grain: 0.7 }); if (!c.far) for (let i = 0; i < 4; i++) c.leaf(h, [-w - 0.14, 0.75, -0.38 + i * 0.12], [-0.3, 1, 0.1 * (i - 1.5)], [1, 0, 0], 0.2, 0.09, { c: i % 2 ? [0.6, 0.14, 0.1] : g.moss, thin: 0.4 });
    }
  },
  begin(S) { S.kept = 0; },
  steer({ w, h, S, life, walk, pd }) {
    // Nobody here but us boulders: until you have stood about, or gone by.
    const t = life.time.value, near = pd < 14 + 4 * w.s && h.wrath <= 0, k = (S.kept as number) || 0; if (near && h.mood !== 'flee') { const held = t - k < 7 + w.ph * 9; if (!k || t - k > 26 + w.ph * 14) S.kept = t; if (held || !k) { w.want = 0; w.tCrouch = 1; return; } w.want = Math.max(w.want, walk * 0.9); const d = pd || 1; w.dx = -(h.x(life.player.p) - w.x) / d; w.dz = -(h.z(life.player.p) - w.z) / d; w.tCrouch = 0; }
    else if (k) S.kept = 0;
  },
  pose(P, S, g) {
    const F = (S.feet ??= new Feet(Array.from({ length: LEGS }, (_, i) => [foot(i)[0] * g.legs, foot(i)[2]] as const), { step: 0.42, lift: 0.17, time: 0.3, groups: [0, 1, 1, 0, 0, 1], slack: 0.3 })), low = S.ease(0, Math.max(S.low, S.limp), S.low > 0.5 ? 3 : 1.2), at = F.step(S, 1 - 0.34 * low), L = F.plane(lie), go = Math.min(1, S.v / S.walk);
    const y = L.y + lerp(0.34 + 0.05 * go, 0.02, low) + Math.sin(S.t * 1.1 + S.ph * 9) * 0.008 * (1 - low), roll = S.spring(1, Math.sin(S.falls * 1.57) * 0.045 * go, 1.4, 0.3);
    f.set(t3(0, y, 0), turn(-L.ahead * 0.8 + 0.03 * go - S.flinch * 0.1, 0, L.left * -0.8 + roll)); P.hang(0, f);
    for (let i = 0; i < LEGS; i++) { const a = hip(i), e = at[i]!; P.reach(1 + i * 2, 2 + i * 2, f.at(a[0] * (1 - 0.3 * low), a[1], a[2]), e, t3(SIDE[i]! * 0.5, 1 - low * 0.5, 0)); }
    // The house has a mind of its own about corners.
    const house = g.homes[Math.floor(S.ph * 7.99) % g.homes.length]!, lag = S.spring(2, clamp(-S.spin * 0.12, -0.2, 0.2), 1.1, 0.25), nod = S.spring(3, clamp((S.v - S.ease(4, S.v, 2)) * -0.12, -0.15, 0.15), 1.2, 0.25);
    for (let i = 0; i < 3; i++) { const b = P.bones[HOME + i]!.a; if (i !== house) P.gone(HOME + i, f.p); else P.put(HOME + i, f.at(b[0], b[1] - low * 0.14, b[2]), t4(f.q, nod, roll + lag), lerp(1, 1.02, low)); }
    const peek = S.spring(5, low > 0.6 ? (S.now(5, 1.6, 2) > 0.2 ? 0.55 : 0.05) : 1, 1.6, 0.6), look = S.pd < 24 ? Math.atan2(S.local(S.x + S.px, S.z + S.pz, S.y).x, Math.max(0.2, S.local(S.x + S.px, S.z + S.pz, S.y).z)) : Math.sin(S.t * 0.4 + S.ph * 9) * 0.7;
    for (let i = 0; i < 2; i++) { const s = i ? -1 : 1, b = P.bones[EYE + i]!.a, c = P.bones[CLAW + i]!.a, w = Math.sin(S.t * 1.7 + i * 2 + S.ph * 9) * 0.1; P.put(EYE + i, f.at(b[0], b[1] - (1 - peek) * 0.12, b[2] - (1 - peek) * 0.1), t4(f.q, (1 - peek) * 1.25 + w * 0.5, s * -0.12 + w, clamp(look, -1, 1)), 1);
      const eat = S.down * (0.5 + 0.5 * Math.sin(S.t * 3 + i * 3.1)); P.put(CLAW + i, f.at(c[0], c[1], c[2] - low * 0.12), t4(f.q, 0.25 * S.down - eat * 0.55 + (S.mood === 'cross' ? -0.9 + 0.2 * Math.sin(S.t * 9 + i) : 0) + low * 0.5, 0, s * (0.15 - low * 0.9) - s * eat * 0.4)); }
  },
  hits: () => [[0, [0, 0.36, 0.5], 0.2, 1.9], [0, [0, 0.34, 0], 0.3, 1.2], [HOME, [0, 0.85, -0.15], 0.75, 0.25], [HOME + 1, [0, 0.85, -0.3], 0.7, 0.25], [HOME + 2, [0, 0.95, -0.18], 0.75, 0.25]],
  solid: (_S, _g, put) => put(0, -0.1, 0.72), tall: (S) => 1.45 - 0.2 * S.low,
};
const Q = new THREE.Quaternion(); const t4 = (q: THREE.Quaternion, x: number, z: number, y = 0) => Q.copy(q).multiply(turn(x, y, z));
export default plan;

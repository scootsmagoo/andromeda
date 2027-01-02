import { mixRgb, type Rgb } from '../../core/math';
import type { P3 } from '../life-mesh';
import type { LifePlan } from './kit/plan';
import { Feet, Frame, clamp, lerp, lie, t3, turn } from './kit/pose';

/** A mother and everybody she has ever had, each holding on to the tail of the one in front. Scatter them and they spend the next minute counting. */
interface G { fat: number; segs: number; ear: number; puff: Rgb; iris: Rgb; stripe: Rgb; grip: number }
const L = 3, LEGS = L * 2 * 2, HEAD = 3 + LEGS, TAILB = HEAD + 1, FEEL = HEAD + 2, f = new Frame(t3(0, 0.34, 0).clone()), b0 = new Frame(t3(0, 0.34, 0.42).clone()), b1 = new Frame(t3(0, 0.34, -0.42).clone());
const row = (i: number) => 0.46 - 0.46 * (i >> 1), sd = (i: number) => (i % 2 ? -1 : 1), hip = (i: number): P3 => [sd(i) * 0.15, 0.3, row(i)], knee = (i: number): P3 => [sd(i) * 0.31, 0.24, row(i) + 0.03], foot = (i: number): P3 => [sd(i) * 0.3, 0, row(i)];
const NOSE = 0.86, BACK = 0.92;
const plan: LifePlan<G> = {
  id: 'caravan', role: 'small', homes: { terran: 1, ocean: 0.9, exotic: 1 }, voice: 'peep', cell: 0.032,
  notes: ['Goes in single file, oldest first. Nobody lets go.', 'The one at the back can see where they have been, and nothing else.', 'Counts itself at every stop.'],
  genes: (r, w) => ({ fat: r.range(0.85, 1.2), segs: r.int(4, 6), ear: r.range(0.16, 0.34), puff: mixRgb([0.85, 0.8, 0.66], w.glow, r.range(0.3, 0.8)), iris: r.pick([[0.5, 0.3, 0.06], [0.16, 0.3, 0.3], [0.4, 0.1, 0.06]] as Rgb[]), stripe: w.coat.b, grip: r.range(0.9, 1.1) }),
  form: (_g, _r, w) => ({ size: w.size(0.75, 1.15), group: [5, 9], often: 0.42, shy: 5, fast: 4, voice: 0.3, most: [18, 50], bulk: { arche: 'heavy', T: 0.8, hip: 0.3, wide: 0.24, deep: 0.2 }, temper: [['docile', 3], ['skittish', 1]], hide: { kind: 'fur', fine: 1.6, pattern: 1 } }),
  bones: () => [{ a: [0, 0.34, 0], b: [0, 0.34, 0.3] }, { a: [0, 0.34, 0.42], b: [0, 0.34, 0.6] }, { a: [0, 0.34, -0.42], b: [0, 0.34, -0.6] }, ...Array.from({ length: L * 2 }, (_, i) => [{ a: hip(i), b: knee(i), up: [0, 1, 0] as P3 }, { a: knee(i), b: foot(i), up: [sd(i), 0.2, 0] as P3 }]).flat(), { a: [0, 0.38, 0.62], b: [0, 0.38, 0.9] }, { a: [0, 0.38, -0.66], b: [0, 0.46, -0.98] }, { a: [0.09, 0.56, 0.7], b: [0.16, 0.8, 0.74] }, { a: [-0.09, 0.56, 0.7], b: [-0.16, 0.8, 0.74] }],
  build(c, g) {
    const n = g.segs; for (let i = 0; i < n; i++) { const t = i / (n - 1), z = lerp(0.52, -0.56, t), r = (0.2 + 0.05 * Math.sin(t * 3.14)) * g.fat, b = z > 0.22 ? 1 : z < -0.22 ? 2 : 0; c.egg(b, [0, 0.35, z], [r, r * 0.95, 0.19], { k: 0.05 }); if (!c.far) c.both((s) => c.leaf(b, [s * r * 0.55, 0.35 + r * 0.72, z], [s * 0.7, 1, -0.3], [s, 0, 1], 0.13, 0.05, { c: g.stripe, thin: 0.3, bend: 0.3 })); }
    for (let i = 0; i < L * 2; i++) { const a = hip(i), k = knee(i), e = foot(i), b = 3 + i * 2; c.tube([b, b + 1], [[a[0] * 0.6, a[1], a[2]], k, [e[0], 0.02, e[2]]], [0.06, 0.05, 0.036], { sides: 7, sub: 3 }).ball(b + 1, [e[0], 0.025, e[2] + 0.02], [0.05, 0.03, 0.065], { c: [0.08, 0.06, 0.05] }, 7); }
    c.egg(HEAD, [0, 0.42, 0.72], [0.19 * g.fat, 0.18, 0.18], { k: 0.06 }).egg(HEAD, [0, 0.35, 0.85], [0.1, 0.075, 0.09], { k: 0.06 }); c.ball(HEAD, [0, 0.375, 0.935], [0.035, 0.026, 0.02], { c: [0.05, 0.03, 0.03], gloss: 0.8 }, 7);
    c.both((s, i) => { c.eye(HEAD, [s * 0.125 * g.fat, 0.47, 0.83], 0.062, [s * 0.55, 0.15, 0.85], g.iris); c.tube(FEEL + i, [[s * 0.08, 0.55, 0.7], [s * 0.11, 0.55 + g.ear * 0.6, 0.72], [s * 0.19, 0.57 + g.ear, 0.76]], [0.014, 0.01, 0.008], { sides: 5, sub: 3 }).ball(FEEL + i, [s * 0.19, 0.58 + g.ear, 0.76], 0.035, { c: g.puff, glow: 0.9 }, 8);
      // Two small hands by the chin, which is where the next tail goes.
      c.tube(HEAD, [[s * 0.1, 0.32, 0.72], [s * 0.15, 0.25, 0.84], [s * 0.05, 0.27, 0.95]], [0.035, 0.026, 0.03], { sides: 6, sub: 3 }); });
    c.tube(TAILB, [[0, 0.38, -0.62], [0, 0.42, -0.8], [0, 0.44, -0.95]], [0.06, 0.03, 0.026], { sides: 6, sub: 3 }).ball(TAILB, [0, 0.45, -1.02], 0.085 * g.grip, { c: g.puff, glow: 1, grain: 0.3 }, 9); if (!c.far) for (let i = 0; i < 12; i++) { const a = i * 2.4, y = 1 - (i + 0.5) / 6, r = Math.sqrt(1 - y * y); c.leaf(TAILB, [0, 0.45, -1.02], [Math.cos(a) * r, y, Math.sin(a) * r], [0.3, 1, 0.2], 0.15, 0.035, { c: g.puff, glow: 0.8, thin: 0.5 }); }
  },
  think(h) {
    if (h.list.length && !h.list[0]!.busy && !(h as unknown as { lined?: boolean }).lined) { (h as unknown as { lined?: boolean }).lined = true; const s = h.owner.spec.size; h.list.forEach((w, i) => { const k = (i ? lerp(0.78, 0.5, i / 9) : 1.35) * s; w.hp *= Math.pow(k / w.s, 1.4); w.mass *= (k / w.s) ** 3; w.s = k; }); }
  },
  begin(S) { S.kept = { held: false, loose: 0 }; },
  march(h, life, dt, _g, of) {
    const wild = h.mood === 'flee' && h.d < 16; for (let i = 1; i < h.list.length; i++) {
      const a = h.list[i - 1]!, w = h.list[i]!, K = of(w).kept as { held: boolean; loose: number }; if (!w.seen || w.fall || a.fall || w.rein) { K.held = false; continue; }
      const hx = a.x - Math.sin(a.head) * a.s * BACK, hz = a.z - Math.cos(a.head) * a.s * BACK, dx = hx - w.x, dz = hz - w.z, d = Math.hypot(dx, dz) || 1, want = w.s * NOSE; K.loose -= dt;
      if (wild && K.held && w.d < 11) { K.held = false; K.loose = 3 + w.ph * 3; } if (!K.held) { if (K.loose <= 0 && Math.abs(d - want) < 0.35 * w.s && h.mood !== 'flee') { K.held = true; of(w).say('peep'); } else continue; }
      if (d > want + 1.5 * w.s) { K.held = false; continue; }
      // As a trailer follows a cart.
      const k = Math.min(1, dt * 14), nx = hx - (dx / d) * want, nz = hz - (dz / d) * want, mx = (nx - w.x) * k, mz = (nz - w.z) * k; w.x += mx; w.z += mz; w.head = Math.atan2(dx, dz); w.want = 0; w.dx = 0; w.dz = 0; of(w).n[30] = lerp(of(w).n[30] ?? 0, Math.hypot(mx, mz) / dt, 0.2); w.v = 0; w.next = Math.max(w.next, 1);
    } void life;
  },
  steer({ w, h, S, walk, seek }) {
    const i = h.list.indexOf(w), K = S.kept as { held: boolean; loose: number }; if (!i) { if (h.mood === 'graze' && w.want > walk * 0.6) w.want = walk * (h.list.some((q) => q !== w && Math.hypot(q.x - w.x, q.z - w.z) > 14 * w.s) ? 0.15 : 0.9); return; } if (h.mood === 'flee' && !K.held && h.d < 14) return;
    if (!K.held) { const a = h.list[i - 1]!; seek(a.x - Math.sin(a.head) * (a.s * BACK + w.s * NOSE), a.z - Math.cos(a.head) * (a.s * BACK + w.s * NOSE), 0.1, walk * 2.6); w.want = Math.max(w.want, walk * 0.5); w.tGraze = 0; w.tUp = 0.7; } else { w.want = 0; if (w.tGraze > 0) w.tGraze = 0; }
  },
  pose(P, S, g) {
    const K = S.kept as { held: boolean }, F = (S.feet ??= new Feet(Array.from({ length: L * 2 }, (_, i) => [foot(i)[0] * g.fat, foot(i)[2]] as const), { step: 0.34, lift: 0.09, time: 0.24, groups: [0, 1, 1, 0, 0, 1], slack: 0.3 })), v = K.held ? (S.n[30] ?? 0) : S.v, had = S.v; S.v = v; const at = F.step(S), B = F.plane(lie); S.v = had;
    const low = S.ease(0, Math.max(S.low, S.limp), 2), go = clamp(v / S.walk, 0, 1.5), y = B.y + lerp(0.34, 0.2, low), ph = S.t * 9 * Math.min(1, go) + S.ph * 20, bend = S.spring(1, clamp(S.spin * 0.16, -0.3, 0.3), 1.5, 0.5);
    f.set(t3(0, y + 0.02 * Math.sin(ph) * go, 0), turn(-B.ahead * 0.85, 0, 0.05 * Math.sin(ph * 0.5) * go)); b0.set(f.at(0, 0.34 + 0.02 * Math.sin(ph + 1.2) * go, 0.42), turn(-B.ahead * 0.85 - 0.05 * go * Math.sin(ph), bend, 0)); b1.set(f.at(0, 0.34 + 0.025 * Math.sin(ph - 1.4) * go, -0.42), turn(-B.ahead * 0.85 + 0.05 * go * Math.sin(ph), -bend, 0)); P.hang(0, f); P.hang(1, b0); P.hang(2, b1);
    for (let i = 0; i < L * 2; i++) { const a = hip(i), fr = i < 2 ? b0 : i < 4 ? f : b1; P.reach(3 + i * 2, 4 + i * 2, fr.at(a[0], a[1], a[2]), at[i]!, t3(sd(i), 0.6, 0)); }
    const eat = S.down, alone = !K.held && S.mood !== 'calm' ? 1 : 0, peek = S.now(7, 2, 1) * (K.held ? 0.7 : 0.2), yaw = S.spring(2, S.look * 0.7 + peek * (S.ph > 0.5 ? 1 : -1) + alone * Math.sin(S.t * 5) * 0.4, 1.6, 0.5), nod = S.spring(3, eat * 0.75 - S.up * 0.3 + eat * 0.12 * Math.sin(S.t * 7), 1.4, 0.5);
    P.put(HEAD, b0.at(0, 0.38, 0.62), turn(nod - B.ahead * 0.5, yaw + bend, peek * 0.3)); for (let i = 0; i < 2; i++) { const s = i ? -1 : 1, q = P.where(HEAD, [s * 0.09, 0.56, 0.7], t3()); P.put(FEEL + i, q, turn(nod * 0.6 + 0.16 * Math.sin(S.t * 2.2 + i) + S.spring(4 + i, go * -0.35, 1.3, 0.25), yaw, s * -0.2 - S.up * s * 0.2)); }
    P.put(TAILB, b1.at(0, 0.38, -0.66), turn(0.1 * Math.sin(S.t * 2 + S.ph * 9) - B.ahead * 0.6, 0.24 * Math.sin(S.t * (3 + alone * 5) + S.ph * 20) * (1 - go * 0.5) - bend, 0));
  },
  hits: () => [[HEAD, [0, 0.42, 0.74], 0.19, 1.8], [0, [0, 0.35, 0], 0.27], [1, [0, 0.35, 0.4], 0.24], [2, [0, 0.35, -0.42], 0.24]],
  tall: () => 0.6,
};
export default plan;

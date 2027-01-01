import { clamp as cl, mixRgb, type Rgb } from '../../core/math';
import type { P3 } from '../life-mesh';
import type { LifePlan } from './kit/plan';
import { Frame, clamp, damp, lerp, t3, turn } from './kit/pose';
import { knock, roll, unrolled, type Rolling } from './kit/roll';

/** Seven plates, fourteen legs and one idea. They roll at each other, all afternoon, and the loser is whoever unrolls first. Come close and they shut; push one and see. */
interface G { edge: Rgb; iris: Rgb; bumps: number; horn: number; keel: number }
interface K { q: Rolling; curl: number; a: number }
const N = 7, LEN = 1.5, SP = LEN / (Math.PI * 2), R = 0.4, LEG = N, FEEL = LEG + N * 2, f = new Frame(t3(0, 0, 0).clone()), g1 = new Frame(t3(0, 0, 0).clone());
const zOf = (i: number) => (i - (N - 1) / 2) * (LEN / N), foot = (i: number): P3 => [(i % 2 ? -1 : 1) * 0.27, 0.01, zOf(i >> 1)];
const plan: LifePlan<G> = {
  id: 'bowler', role: 'small', homes: { terran: 1, ocean: 0.9, exotic: 1, desert: 1.2, ice: 0.5 }, voice: 'clack', cell: 0.03,
  notes: ['Shuts when it is worried, and when it is pleased.', 'Plays a game with rules. Nobody has worked out the rules.', 'Do not kick it uphill. It comes back.'],
  genes: (r, w) => ({ edge: mixRgb(w.coat.b, r.pick([[0.7, 0.35, 0.06], [0.12, 0.35, 0.4], [0.6, 0.12, 0.08], [0.65, 0.6, 0.45]] as Rgb[]), 0.7), iris: mixRgb([0.6, 0.4, 0.1], w.glow, r.next()), bumps: r.int(0, 3), horn: r.range(0, 1), keel: r.range(0, 0.05) }),
  form: (_g, _r, w) => ({ size: w.size(0.75, 1.25), group: [5, 9], often: 0.45, habitat: 'open', shy: 2, fast: 3, voice: 0.3, young: true, curious: true, most: [18, 50], bulk: { arche: 'sprawler', T: 0.7, hip: 0.14, wide: 0.28, deep: 0.16, shell: true }, temper: [['docile', 1]], hide: { kind: 'scale', fine: 1.5, strong: 1 } }),
  bones: () => [...Array.from({ length: N }, (_, i) => ({ a: [0, 0.18, zOf(i)] as P3, b: [0, 0.18, zOf(i) + 0.2] as P3 })), ...Array.from({ length: N * 2 }, (_, i) => ({ a: [foot(i)[0] * 0.5, 0.14, foot(i)[2]] as P3, b: foot(i), up: [0, 0, 1] as P3 })), { a: [0.07, 0.16, zOf(N - 1) + 0.16], b: [0.16, 0.22, zOf(N - 1) + 0.46] }, { a: [-0.07, 0.16, zOf(N - 1) + 0.16], b: [-0.16, 0.22, zOf(N - 1) + 0.46] }],
  build(c, g) {
    // Every plate is a slice of the same ball: shut, they make it; open, they lie over each other like tiles.
    const half = Math.PI / N + 0.1; for (let i = 0; i < N; i++) { const end = i === 0 || i === N - 1, z = zOf(i); c.sheet(14, 5, (u, v, o) => { const ph = (u * 2 - 1) * 1.28, al = (v * 2 - 1) * half, rr = (R + g.keel * Math.pow(Math.cos(ph), 8) + 0.008 * i * (1 - v)), rho = rr * Math.cos(ph) * (1 - 0.05 * v); o.set(rr * Math.sin(ph), 0.18 - SP + rho * Math.cos(al), z + rho * Math.sin(al)); }, i, (u, v) => { const a = Math.abs(u * 2 - 1), knob = g.bumps && Math.abs(((a * (g.bumps + 1)) % 1) - 0.5) < 0.16 && v > 0.3 && v < 0.65; return { c: v < 0.16 || a > 0.9 ? g.edge : knob ? mixRgb(g.edge, [0.9, 0.85, 0.7], 0.3) : undefined, skin: v < 0.16 || a > 0.9 || knob ? 0.1 : 1, gloss: 0.55 }; });
      c.egg(i, [0, 0.16, z], [0.2, 0.1, 0.15], { c: [0.34, 0.26, 0.2], k: 0.05 }); if (end && g.horn > 0.5) c.leaf(i, [0, 0.18 + R - SP, z], [0, 1, i ? 0.8 : -0.8], [0, 0.4, i ? -1 : 1], 0.13, 0.12, { c: g.edge, gloss: 0.5 }); }
    const h = zOf(N - 1); c.egg(N - 1, [0, 0.15, h + 0.17], [0.12, 0.085, 0.1], { c: [0.3, 0.22, 0.17], k: 0.03 }).both((s, i) => { c.eye(N - 1, [s * 0.085, 0.175, h + 0.225], 0.045, [s * 0.6, 0.25, 0.8], g.iris); c.tube(FEEL + i, [[s * 0.07, 0.16, h + 0.2], [s * 0.13, 0.23, h + 0.33], [s * 0.19, 0.21, h + 0.46]], [0.016, 0.011, 0.014], { sides: 5, sub: 3, c: g.edge }); });
    for (let i = 0; i < N * 2; i++) { const e = foot(i); c.tube(LEG + i, [[e[0] * 0.45, 0.14, e[2]], [e[0] * 1.02, 0.11, e[2]], [e[0], 0, e[2]]], [0.03, 0.024, 0.012], { sides: 5, sub: 2, c: [0.28, 0.2, 0.15], gloss: 0.3 }); }
  },
  begin(S) { S.kept = { q: unrolled(4 + S.ph * 8), curl: 0, a: 0 } satisfies K; },
  march(h, life, dt, _g, of) {
    const L = h.list; for (let i = 0; i < L.length; i++) {
      const w = L[i]!; if (!w.seen) continue; const S = of(w), k = S.kept as K, q = k.q; if (w.fall || w.rein) { q.on = false; w.lift = 0; continue; }
      const near = w.d < 3.2 && life.player.speed > 0.4; if (near && !q.on) { q.on = true; q.t = 0; q.vx = q.vz = 0; S.say('clack'); } if (!q.on) { q.rest -= dt; continue; } if (k.curl < 0.55 && q.t < 0.6) { q.t += dt; w.want = 0; w.v = 0; continue; }
      const v = roll(q, h, w, life, dt, R * w.s, 0.22); for (let j = 0; j < L.length; j++) { const o = L[j]!; if (o === w || !o.seen || o.fall || o.rein) continue; const p = of(o).kept as K; if ((j > i || !p.q.on) && knock(q, w, p.q, o, R * (w.s + o.s) * (p.q.on ? 1 : 1.3))) S.say('clack'); }
      if (q.hit > 0.5 && S.n[60] !== 1) { S.n[60] = 1; S.say('clack'); S.heavy = 0.15; } else if (q.hit < 0.3) S.n[60] = 0;
      if (v < 0.35 && q.t > 2.2 && w.d > 3.6) { q.on = false; w.lift = 0; q.rest = 4 + 14 * ((S.ph * 7.7 + life.time.value * 0.13) % 1); } w.next = Math.max(w.next, 0.5);
    }
  },
  steer({ w, h, S, life, walk }) {
    const k = S.kept as K, q = k.q; if (q.on) { w.want = 0; return; } w.tCrouch = 0; if (h.mood === 'flee' && w.d < 30) { q.on = true; q.t = 0; q.vx = -w.ge; q.vz = -w.gn; return; }
    // Its turn. It picks somebody, backs off a bit, and shuts.
    if (q.rest < 0 && life.mu > -0.05 && h.list.length > 1) { const o = h.list[Math.floor((S.ph * 97 + life.time.value) % h.list.length)]!; if (o === w || o.fall) { q.rest = 1; return; } const dx = o.x - w.x, dz = o.z - w.z, d = Math.hypot(dx, dz) || 1, v = cl(2 + d * 0.42, 2.5, 8); if (d > 2 && d < 22) { q.on = true; q.t = 0; w.head = Math.atan2(dx, dz); q.vx = (dx / d) * v; q.vz = (dz / d) * v; q.up = 0.8; q.air = 0.01; } else if (d >= 22) { w.dx = dx / d; w.dz = dz / d; w.want = walk * 1.5; } else { w.dx = -dx / d; w.dz = -dz / d; w.want = walk; } }
  },
  pose(P, S, g) {
    const k = S.kept as K, on = (k.q.on && !S.tame) || S.limp > 0.3; k.curl += ((on ? 1 : 0) - k.curl) * damp(on ? 7 : 2.6, S.dt); const u = k.curl, e = u * u * (3 - 2 * u), full = Math.PI * 2;
    if (u > 0.8) k.a = k.q.a; else { k.a += (Math.round(k.a / full) * full - k.a) * damp(6, S.dt); k.q.a = k.a; }
    const curv = (e * full) / LEN, wob = k.q.on ? 0 : Math.sin(S.t * 2.4 + S.ph * 9) * 0.008, py = lerp(0.18 + wob - S.low * 0.03, R, e), c = Math.cos(k.a), s = Math.sin(k.a), spin = clamp(S.spin * 0.05, -0.1, 0.1), sl = (1 - e) * (e > 0.95 ? 0 : clamp(S.rise(0, S.x + Math.sin(S.head) * S.s * 0.5, S.z + Math.cos(S.head) * S.s * 0.5) / 0.5, -0.8, 0.8));
    S.n[30] = ((S.n[30] ?? 0) + S.v * S.dt / S.s * 5) % 6283; const ph = S.n[30]!, go = clamp(S.v / S.walk, 0, 1.3);
    for (let i = 0; i < N; i++) {
      const z = zOf(i), th = curv * z; let y = curv > 1e-3 ? (Math.cos(th) - 1) / curv : 0, zz = curv > 1e-3 ? Math.sin(th) / curv : z; y += SP * e + (1 - e) * (sl * z + 0.012 * Math.sin(ph * 0.5 - i * 0.9) * go); const x = -spin * z * z * 4 * (1 - e), nod = i === N - 1 ? (1 - e) * (0.3 * S.down - 0.35 * S.up) : 0;
      const Y = py + y * c - zz * s * (e > 0.01 ? 1 : 0), Z = zz * c + y * s * (e > 0.01 ? 1 : 0); g1.set(t3(x, Y, Z), turn(th + k.a - Math.atan(sl) * (1 - e) + nod, -spin * z * 6 * (1 - e), 0)); P.put(i, g1.p, g1.q);
      for (let j = 0; j < 2; j++) { const n = i * 2 + j, q = foot(n), hip = g1.at(q[0] * 0.5, -0.04, 0), w = ph + i * 0.95 + j * Math.PI, out = t3(q[0] + x, sl * z + Math.max(0, Math.cos(w)) * 0.06 * Math.min(1, go), z + Math.sin(w) * 0.07 * Math.min(1, go)), tuck = g1.at(q[0] * 0.35, -0.13, 0.01); P.seg(LEG + n, hip, out.lerp(tuck, clamp(e * 2.2, 0, 1)), t3(0, 0, 1)); }
      if (i === N - 1) for (let j = 0; j < 2; j++) { const q = j ? -1 : 1, a = g1.at(q * 0.07, -0.02, 0.16), b = g1.at(q * (0.16 + 0.05 * Math.sin(S.t * 3.1 + j * 2 + S.ph * 9)), lerp(0.05 + 0.07 * Math.sin(S.t * 2.3 + j), -0.06, e), lerp(0.46, 0.12, e)); P.seg(FEEL + j, a, b, t3(0, 1, 0)); }
    } void f; void g;
  },
  hits: () => [[N - 1, [0, 0.16, zOf(N - 1) + 0.17], 0.13, 1.6], [3, [0, 0.2, 0], 0.28, 0.7], [1, [0, 0.2, zOf(1)], 0.26, 0.7], [5, [0, 0.2, zOf(5)], 0.26, 0.7]],
  solid: (_S, _g, put) => put(0, 0, 0.3), tall: () => 0.75,
};
export default plan;

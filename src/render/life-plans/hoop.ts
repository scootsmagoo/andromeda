import { mixRgb, type Rgb } from '../../core/math';
import type { P3 } from '../life-mesh';
import type { LifePlan } from './kit/plan';
import { Frame, clamp, damp, lerp, t3, turn } from './kit/pose';
import { roll, unrolled, type Rolling } from './kit/roll';

/** Long, many-legged and in no hurry, until the ground tips the right way. Then it takes its own tail in its mouth and is at the bottom. It spends the rest of the day walking up again. */
interface G { ring: Rgb; iris: Rgb; fin: number; fat: number; tuft: Rgb; horn: number }
interface K { q: Rolling; curl: number; a: number; climb: number }
const N = 14, LEN = 3.3, SP = LEN / (Math.PI * 2), TH = 0.15, R = SP + TH, LEGS = 10, LEG = N, CREST = LEG + LEGS * 2, f = new Frame(t3(0, 0, 0).clone());
const zOf = (i: number) => (i / N - 0.5) * LEN, legz = (i: number) => lerp(-1.3, 1.15, (i >> 1) / (LEGS - 1)), sd = (i: number) => (i % 2 ? -1 : 1), bone = (z: number) => clamp(Math.floor((z / LEN + 0.5) * N), 0, N - 1);
const plan: LifePlan<G> = {
  id: 'hoop', role: 'herd', homes: { terran: 1, ocean: 0.8, exotic: 1.1, desert: 1.1 }, voice: 'creak', cell: 0.05,
  notes: ['Goes down hills in a second and up them in a morning.', 'Bites its own tail, on purpose, and only on slopes.', 'Has never been seen to go round anything.'],
  genes: (r, w) => ({ ring: mixRgb(w.coat.b, r.pick([[0.66, 0.3, 0.06], [0.1, 0.3, 0.36], [0.55, 0.1, 0.1], [0.62, 0.58, 0.42]] as Rgb[]), 0.65), iris: mixRgb([0.8, 0.5, 0.1], w.glow, r.next()), fin: r.range(0.1, 0.2), fat: r.range(0.9, 1.15), tuft: mixRgb(w.glow, [0.6, 0.5, 0.35], 0.4), horn: r.range(0.1, 0.28) }),
  form: (_g, _r, w) => ({ size: w.size(1.25, 1.95), group: [3, 6], often: 0.45, habitat: 'any', shy: 7, fast: 3, voice: 0.3, most: [10, 30], bulk: { arche: 'heavy', T: 1.5, hip: 0.25, wide: 0.15, deep: 0.15 }, temper: [['docile', 2], ['skittish', 1]], hide: { kind: 'hide', fine: 1.3, pattern: 1, strong: 0.9 } }),
  bones: () => [...Array.from({ length: N }, (_, i) => ({ a: [0, 0.27, zOf(i)] as P3, b: [0, 0.27, zOf(i + 1)] as P3 })), ...Array.from({ length: LEGS * 2 }, (_, i) => ({ a: [sd(i) * 0.09, 0.22, legz(i)] as P3, b: [sd(i) * 0.24, 0, legz(i)] as P3, up: [0, 0, 1] as P3 })), { a: [0, 0.3, 1.5], b: [0, 0.3, 1.8] }],
  build(c, g) {
    const r = TH * g.fat; c.tube(Array.from({ length: N }, (_, i) => i), Array.from({ length: N + 1 }, (_, i): P3 => [0, 0.27, zOf(i)]), Array.from({ length: N + 1 }, (_, i) => r * (i === 0 ? 0.25 : i < 4 ? 0.45 + i * 0.13 : i > N - 2 ? 0.95 : 1)), { sides: 12, sub: 4, ribs: 0.045, flat: 1.15, gloss: 0.3, lookAt: (t) => (Math.abs(((t * N) % 1) - 0.5) < 0.13 ? { c: g.ring, skin: 0.25, gloss: 0.4 } : {}) });
    for (let i = 1; i < N; i++) { const z = zOf(i) + 0.12, k = 0.6 + 0.4 * Math.sin((i / N) * Math.PI); c.leaf(i, [0, 0.27 + r * 0.85, z], [0, 1, -0.9], [1, 0, 0], g.fin * 1.5 * k, 0.15 * k, { c: g.ring, thin: 0.6, bend: 0.1 }); if (i > 2 && !c.far) c.both((s) => c.ball(i, [s * r * 0.93, 0.3, z - 0.02], [0.02, 0.03, 0.05], { c: g.tuft, glow: 0.9 }, 7)); }
    for (let i = 0; i < LEGS * 2; i++) { const s = sd(i), z = legz(i); c.tube(LEG + i, [[s * 0.07, 0.22, z], [s * 0.25, 0.19, z], [s * 0.24, 0.0, z]], [0.045, 0.032, 0.024], { sides: 6, sub: 3 }); }
    // The head: made for holding on.
    c.egg(CREST, [0, 0.31, 1.66], [0.17, 0.15, 0.2], { k: 0.05 }).egg(CREST, [0, 0.23, 1.8], [0.12, 0.07, 0.13], { k: 0.05 }); c.both((s) => { c.eye(CREST, [s * 0.125, 0.37, 1.72], 0.062, [s * 0.8, 0.25, 0.6], g.iris); c.tube(CREST, [[s * 0.08, 0.43, 1.6], [s * 0.17, 0.5 + g.horn * 0.4, 1.5], [s * 0.2, 0.52 + g.horn, 1.32]], [0.035, 0.025, 0.008], { sides: 6, sub: 4, c: [0.5, 0.44, 0.34], gloss: 0.5 }); c.tube(CREST, [[s * 0.07, 0.2, 1.84], [s * 0.1, 0.13, 1.95], [s * 0.03, 0.12, 2.02]], [0.03, 0.02, 0.008], { sides: 5, sub: 3, c: [0.5, 0.44, 0.34], gloss: 0.5 }); });
    if (!c.far) for (let i = 0; i < 5; i++) c.leaf(0, [0, 0.27, -1.6], [(i - 2) * 0.35, 0.3, -1], [0, 1, 0], 0.32, 0.07, { c: g.tuft, glow: 0.35, thin: 0.6 });
  },
  begin(S) { S.kept = { q: unrolled(5 + S.ph * 15), curl: 0, a: 0, climb: 0 } satisfies K; },
  march(h, life, dt, _g, of) {
    for (const w of h.list) {
      if (!w.seen) continue; const S = of(w), k = S.kept as K, q = k.q; if (w.fall || w.rein) { q.on = false; w.lift = 0; continue; } if (!q.on) { q.rest -= dt; k.climb -= dt; continue; }
      if (k.curl < 0.9 && q.t < 1.4) { q.t += dt; w.want = 0; w.v = 0; const a = Math.atan2(q.vx, q.vz); w.head += (((a - w.head + Math.PI * 3) % (Math.PI * 2)) - Math.PI) * Math.min(1, dt * 3); continue; }
      const v = roll(q, h, w, life, dt, R * w.s, 0.1); if (v > 2 && w.d < 120 && Math.sin(life.time.value * 9 + w.ph * 40) > 1 - dt * 6) life.dust(w.p, w.s * 0.3);
      if ((v < 1.1 && q.t > 3) || q.t > 22) { q.on = false; w.lift = 0; w.v = v * 0.5; q.rest = 35 + 30 * S.ph; k.climb = 26 + 20 * S.ph; } w.next = Math.max(w.next, 0.6);
    }
  },
  steer({ w, h, S, walk, px, pz, pd }) {
    const k = S.kept as K, q = k.q, tilt = Math.hypot(w.ge, w.gn); if (q.on) { w.want = 0; return; } const fled = h.mood === 'flee' && pd < 30;
    if ((fled && q.rest < 20) || (q.rest < 0 && (tilt > 0.05 || S.ph < 0.6) && h.mood === 'graze')) { let x = -w.ge / (tilt || 1), z = -w.gn / (tilt || 1); if (fled || tilt < 0.05) { x = lerp(x * tilt * 4, -px / pd, 0.5); z = lerp(z * tilt * 4, -pz / pd, 0.5); } const l = Math.hypot(x, z) || 1, v = fled ? 7 : tilt > 0.05 ? 3 : 5.5; q.on = true; q.t = 0; q.vx = (x / l) * v; q.vz = (z / l) * v; S.say('creak'); return; }
    if (k.climb > 0 && tilt > 0.02 && !fled) { w.dx = w.ge / tilt; w.dz = w.gn / tilt; w.want = walk * 1.1; w.tGraze = 0; } w.tCrouch = Math.min(w.tCrouch, 0.6);
  },
  pose(P, S, _g) {
    const k = S.kept as K, on = k.q.on && !S.tame; k.curl += ((on ? 1 : 0) - k.curl) * damp(on ? 3.2 : 2, S.dt); const u = clamp(k.curl * 1.04, 0, 1), e = u * u * (3 - 2 * u), full = Math.PI * 2; if (u > 0.9) k.a = k.q.a; else { k.a += (Math.round(k.a / full) * full - k.a) * damp(5, S.dt); k.q.a = k.a; }
    const curv = (e * full) / LEN, low = Math.max(S.low, S.limp), h0 = lerp(0.27, 0.15, low), py = lerp(h0, R, e), c = Math.cos(k.a), s = Math.sin(k.a), lean = S.spring(1, clamp(S.spin * 0.3, -0.45, 0.45), 1, 0.5) * e, bend = S.spring(2, clamp(S.spin * 0.5, -0.7, 0.7), 1, 0.7);
    S.n[30] = ((S.n[30] ?? 0) + (S.v * S.dt / S.s) * 5.5) % 6283; const ph = S.n[30]!, go = clamp(S.v / S.walk, 0, 1.4) * (1 - e), sh = Math.sin(S.head), ch = Math.cos(S.head);
    // The ground, looked up in five places and guessed between.
    for (let j = 0; j < 5; j++) { const d = (j - 2) * 0.8 * S.s; S.n[70 + j] = e > 0.9 ? 0 : clamp((S.high(S.x + sh * d, S.z + ch * d) - S.y) / S.s, -1.2, 1.2); } const under = (z: number) => { const t = clamp(z / 0.8 + 2, 0, 3.999), i = Math.floor(t); return lerp(S.n[70 + i]!, S.n[71 + i]!, t - i); };
    const pt = (z: number, side: number, off: number) => { const th = curv * z; let y = curv > 1e-3 ? (Math.cos(th) - 1) / curv : 0, zz = curv > 1e-3 ? Math.sin(th) / curv : z; y += SP * e - off * Math.cos(th); zz -= off * Math.sin(th); const w = 1 - e, X = side + w * (-bend * z * Math.abs(z) * 0.28 + 0.05 * Math.sin(ph * 0.35 - z * 2.6) * Math.min(1, go)), Y = y * c - zz * s * (e > 0.01 ? 1 : 0), Z = zz * c + y * s * (e > 0.01 ? 1 : 0); return t3(X + (py + Y) * lean, py + Y + w * (under(z) + 0.025 * Math.sin(ph * 0.5 - z * 4) * Math.min(1, go) + Math.sin(S.t * 1.3 + S.ph * 9 + z) * 0.006), Z); };
    const upAt = (z: number) => { const th = curv * z + k.a; return t3(lean, Math.cos(th), Math.sin(th) * (e > 0.01 ? 1 : 0)); }; let prev = pt(zOf(0), 0, 0); for (let i = 0; i < N; i++) { const q = pt(zOf(i + 1), 0, 0); if (i === N - 1) q.y += (1 - e) * (0.1 * S.up - 0.1 * S.down); P.seg(i, prev, q, upAt((zOf(i) + zOf(i + 1)) / 2)); prev = q; }
    for (let i = 0; i < LEGS * 2; i++) { const q = sd(i), z = legz(i), a = pt(z, q * 0.09, 0.05), w = ph + (i >> 1) * 0.75 + (i % 2) * Math.PI, g = t3(q * (0.24 + 0.05 * low), 0, 0), home = pt(z, 0, 0); g.x += home.x; g.y = under(z) + Math.max(0, Math.cos(w)) * 0.08 * Math.min(1, go); g.z = z + Math.sin(w) * 0.13 * Math.min(1, go); g.lerp(pt(z + 0.05, q * 0.17, 0.12), clamp(e * 1.6, 0, 1)); P.seg(LEG + i, a, g, t3(0, 0, 1)); }
    void bone; const th = curv * 1.5 + k.a, q = pt(1.5, 0, 0), yaw = S.spring(4, S.look * 0.7 + 0.25 * Math.sin(S.t * 0.6 + S.ph * 9), 1.2, 0.5); f.set(q, turn(th + (1 - e) * (0.5 * S.down - 0.35 * S.up + 0.06 * Math.sin(S.t * 6) * S.down), yaw * (1 - e), 0)); P.put(CREST, f.at(0, 0.03, 0), f.q);
  },
  hits: () => [[CREST, [0, 0.31, 1.68], 0.2, 1.7], ...[2, 5, 8, 11].map((i) => [i, [0, 0.27, zOf(i) + 0.1], 0.22] as const)],
  solid(S, _g, put) { if (((S.kept as K | null)?.curl ?? 0) > 0.5) put(0, 0, 0.3); else { put(0, 0.9, 0.17); put(0, 0, 0.17); put(0, -0.9, 0.15); } }, tall: (S) => ((S.kept as K | null)?.curl ?? 0) > 0.5 ? 1.3 : 0.5,
};
export default plan;

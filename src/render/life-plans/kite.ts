import { mixRgb, type Rgb } from '../../core/math';
import type { P3 } from '../life-mesh';
import type { LifePlan } from './kit/plan';
import { Frame, Rope, bow, clamp, lerp, points, smoothstep, t3, turn } from './kit/pose';

/**
 * A kite that flies itself. One claw in the ground, twenty metres of tail, and a sail with a face on the underside that watches who goes by.
 * When it has had enough of a place, or of you, it lets go, and the wind decides.
 */
interface G { wide: number; long: number; rope: number; tails: number; eye: Rgb; a: Rgb; b: Rgb; ribs: number; face: number }
const N = 10, CLAW = 0, R0 = 1, BODY = R0 + N, LW = BODY + 1, RW = BODY + 2, T0 = BODY + 3, TN = 6, line = points(N), tail = points(TN), f = new Frame(t3(0, 9, 0).clone());
const plan: LifePlan<G> = {
  id: 'kite', role: 'air', homes: { terran: 1, ocean: 1, exotic: 1.2 }, voice: 'sail', cell: 0.05,
  notes: ['Holds on with one foot. The rest is weather.', 'The face is on the underside, where it is needed.', 'Lets go when it is bored. Nobody has seen one come down twice in the same field.'],
  genes: (r, w) => ({ wide: r.range(0.85, 1.25), long: r.range(1, 1.5), rope: r.range(6.5, 9.5), tails: r.int(1, 3), eye: mixRgb([0.95, 0.7, 0.2], w.glow, r.range(0, 0.6)), a: mixRgb(r.pick([[0.55, 0.12, 0.06], [0.55, 0.33, 0.06], [0.1, 0.25, 0.32], [0.3, 0.12, 0.34], [0.5, 0.47, 0.4]] as Rgb[]), w.coat.a, 0.25), b: mixRgb(w.coat.b, [0.6, 0.55, 0.45], 0.4), ribs: r.int(4, 7), face: r.range(0.16, 0.24) }),
  form: (_g, _r, w) => ({ size: w.size(1.7, 2.7), group: [3, 8], often: 0.4, habitat: 'open', shy: 6, fast: 5, voice: 0.3, young: true, most: [10, 30], bulk: { arche: 'dainty', T: 0.3, hip: 0.14, wide: 0.1, deep: 0.1 }, temper: [['skittish', 1], ['docile', 1]], hide: { kind: 'hide' } }),
  bones: (g) => [{ a: [0, 0, 0], b: [0, 0.2, 0], up: [0, 0, 1] }, ...Array.from({ length: N }, (_, i) => ({ a: [0, 0.15 + (i * 8.35) / N, 0] as P3, b: [0, 0.15 + ((i + 1) * 8.35) / N, 0] as P3, up: [0, 0, 1] as P3 })), { a: [0, 9, 0], b: [0, 9, 1] }, { a: [0.06, 9, 0], b: [g.wide, 9, 0] }, { a: [-0.06, 9, 0], b: [-g.wide, 9, 0] }, ...Array.from({ length: TN }, (_, i) => ({ a: [0, 9, -g.long * 0.62 - 0.4 * i] as P3, b: [0, 9, -g.long * 0.62 - 0.4 * (i + 1)] as P3 }))],
  build(c, g) {
    const horn: Rgb = [0.1, 0.07, 0.05]; c.tube(Array.from({ length: N }, (_, i) => R0 + i), Array.from({ length: N + 1 }, (_, i): P3 => [0, 0.15 + (i * 8.35) / N, 0]), [0.06, ...new Array<number>(N - 1).fill(0.022), 0.035], { sides: 6, sub: 3, skin: 0.6 });
    for (let i = 0; i < 4; i++) { const a = i * 1.57 + 0.78; c.tube(CLAW, [[0, 0.2, 0], [Math.sin(a) * 0.14, 0.16, Math.cos(a) * 0.14], [Math.sin(a) * 0.2, -0.06, Math.cos(a) * 0.2]], [0.05, 0.035, 0.012], { sides: 6, sub: 3, c: horn, gloss: 0.5 }); }
    const on = (u: number): readonly [number, number, number] => { const x = u * 2 - 1; return [BODY, x > 0 ? LW : RW, smoothstep(0.04, 0.3, Math.abs(x))]; }, z1 = -g.long * 0.62, z0 = g.long * 0.38;
    // The sail: a diamond, belled by the wind, ribbed, and coloured to be seen from the next valley.
    c.sheet(20, 14, (u, v, o) => { const x = u * 2 - 1, a = Math.abs(x), k = lerp(z0, 0, Math.pow(a, 1.1)), e = lerp(z1, -0.02, Math.pow(a, 0.85)); o.set(x * g.wide, 9 + 0.16 * (1 - x * x) * Math.sin(Math.PI * clamp(v * 0.9 + 0.05, 0, 1)) - 0.05, lerp(k, e, v)); }, (u) => on(u), (u, v) => { const x = Math.abs(u * 2 - 1), rib = Math.abs(((x * g.ribs) % 1) - 0.5) > 0.42, edge = v < 0.08 || v > 0.9 || x > 0.9; return { c: edge ? g.b : rib ? mixRgb(g.a, [0.03, 0.02, 0.02], 0.6) : x + v * 0.4 > 0.75 ? mixRgb(g.a, g.b, 0.5) : g.a, thin: rib ? 0.3 : 0.85, skin: 0.25, gloss: 0.2 }; });
    c.egg(BODY, [0, 9, 0], [0.08, 0.06, g.long * 0.42], { k: 0.05 }).egg(BODY, [0, 8.97, z0 * 0.8], [0.09, 0.06, 0.13], { k: 0.06 }); c.both((s, i) => { c.tube(i ? RW : LW, [[s * 0.03, 9.06, 0.02], [s * g.wide * 0.5, 9.05, 0.03], [s * g.wide, 8.96, 0]], [0.035, 0.022, 0.01], { sides: 5, sub: 4, skin: 0.5 });
      // It looks down.
      c.ball(BODY, [s * 0.17, 8.99, 0.08], [g.face * 0.75, 0.05, g.face * 0.75], { c: g.b }).eye(BODY, [s * 0.17, 8.95, 0.08], g.face * 0.5, [s * 0.15, -1, 0.15], g.eye); c.leaf(i ? RW : LW, [s * g.wide * 0.97, 8.96, 0], [s * 0.4, -0.5, -1], [s, 0.3, 0], 0.5, 0.08, { c: g.b, thin: 0.6 }); });
    c.tube(Array.from({ length: TN }, (_, i) => T0 + i), Array.from({ length: TN + 1 }, (_, i): P3 => [0, 9, z1 + 0.05 - 0.4 * i]), [0.03, 0.018, 0.014, 0.012, 0.01, 0.01, 0.008], { sides: 5, sub: 3, skin: 0.5 });
    for (let i = 1; i <= TN; i++) for (const s of [1, -1]) c.leaf(T0 + i - 1, [0, 9, z1 + 0.02 - 0.4 * i], [s, 0, -0.25], [0, 1, 0], 0.24 + 0.1 * (i % g.tails), 0.13, { c: i % 2 ? g.a : g.b, thin: 0.8, glow: i === TN ? 1.6 : 0.25 });
  },
  begin(S) { S.kept = { rope: new Rope(TN, 0.4), off: 0 }; },
  steer({ w, h, S, walk, px, pz, pd, life }) {
    const K = S.kept as { off: number }, t = life.time.value; if (h.mood === 'flee' || (pd < 5 && h.calm !== undefined && h.calm <= 0) || pd < 3.5) K.off = Math.max(K.off, t + 5 + w.ph * 3); if (h.mood === 'graze' && w.next > 0 && Math.sin(t * 0.031 + w.ph * 40) > 0.992) K.off = Math.max(K.off, t + 4);
    // Once it has let go it goes where the wind does, and a little to one side of you.
    if (t < K.off) { const a = wind(t); w.dx = Math.sin(a); w.dz = Math.cos(a); if (w.dx * px + w.dz * pz > 0 && pd < 20) { w.dx -= px / pd; w.dz -= pz / pd; } w.want = walk * 4.2; } else w.want = 0; w.tCrouch = 0;
  },
  pose(P, S, g) {
    const K = S.kept as { rope: Rope; off: number }, loose = S.ease(0, S.tame ? 0 : S.t < K.off ? 1 : 0, 1.6), a = wind(S.t) - S.head, gust = 1 + 0.25 * Math.sin(S.t * 0.6 + S.x * 0.03) + 0.12 * Math.sin(S.t * 1.7 + S.ph * 20), wx = Math.sin(a), wz = Math.cos(a), night = S.dark * 0.35, L = g.rope * (1 - 0.5 * loose) * (1 - night), el = lerp(0.95 + 0.14 * Math.sin(S.t * 0.37 + S.ph * 9), 0.55, loose), fig = S.t * 0.8 + S.ph * 20;
    const sx = Math.sin(fig) * 1.3 * gust, sy = Math.sin(fig * 2) * 0.55, flat = Math.cos(el) * L; let bx = -0 + wx * flat - wz * sx, by = Math.sin(el) * L + sy, bz = wz * flat + wx * sx; if (S.limp > 0) { const k = S.limp; bx = lerp(bx, wx * 2, k); by = lerp(by, 0.12, k * k); bz = lerp(bz, wz * 2, k); }
    const up = S.local(S.x, S.z, S.y).y + 0.9 * loose * (1 - S.limp), claw = t3(0, up, 0); const body = t3(S.spring(1, bx, 0.35, 0.6), Math.max(up + 0.15, S.spring(2, by, 0.35, 0.6)), S.spring(3, bz, 0.35, 0.6)); P.put(CLAW, claw, turn(loose * 0.8 * Math.sin(S.t * 2.3), 0, loose * 0.5 * Math.sin(S.t * 1.9)), lerp(1, 0.85, loose));
    const vx = S.n[21] === undefined ? 0 : (body.x - S.n[21]!) / Math.max(0.01, S.dt), bank = S.spring(5, clamp((-wz * vx) * 0.12 + Math.cos(fig) * 0.28, -0.7, 0.7), 1, 0.6) * (1 - S.limp); S.n[21] = body.x;
    // Nose to the wind, belly half turned to whoever is under it.
    f.set(body, turn(lerp(-0.62 + 0.1 * Math.sin(S.t * 2.1), 0, S.limp), a + Math.PI + bank * 0.4, bank)); P.hang(BODY, f); const flap = 0.13 * Math.sin(S.t * 4.3 + S.ph * 30) * gust + 0.05 * Math.sin(S.t * 13), fold = 0.28 * gust + loose * 0.25;
    P.seg(LW, f.at(0.06, 9, 0), f.at(0.06 + Math.cos(fold) * g.wide * 0.94, 9 + Math.sin(fold) * g.wide * 0.5 + flap, 0), f.dir(0, 1, 0)); P.seg(RW, f.at(-0.06, 9, 0), f.at(-0.06 - Math.cos(fold) * g.wide * 0.94, 9 + Math.sin(fold) * g.wide * 0.5 - flap * 0.6, 0), f.dir(0, 1, 0));
    const hold = f.at(0, 8.96, g.long * 0.12), foot = t3(claw.x, claw.y + 0.15, claw.z), sag = L * (0.1 + 0.25 * loose) + 0.2; bow(foot, t3(lerp(foot.x, hold.x, 0.35), lerp(foot.y, hold.y, 0.35) - sag * 0.4, lerp(foot.z, hold.z, 0.35)), t3(lerp(foot.x, hold.x, 0.75), lerp(foot.y, hold.y, 0.75) - sag, lerp(foot.z, hold.z, 0.75)), hold, line, N); P.string(R0, line, N, t3(0, 0, 1));
    const g1 = 5 + 4 * gust; K.rope.step(S, f.at(0, 9, -g.long * 0.6), tail, { fall: 2.5, air: 1.6, floor: true, push: t3(Math.sin(wind(S.t)) * g1, 0.4 * Math.sin(S.t * 5) * g1, Math.cos(wind(S.t)) * g1) }); P.string(T0, tail, TN, f.dir(0, 1, 0));
  },
  hits: (g) => [[BODY, [0, 9, 0.1], 0.32, 1.4], [LW, [g.wide * 0.5, 9, 0], 0.3], [RW, [-g.wide * 0.5, 9, 0], 0.3], [R0 + 2, [0, 2, 0], 0.1]],
  solid: () => {}, tall: () => 0.3,
};
/** Which way the wind goes, map radians: the same for all of them, and it backs and veers over the minutes. */
const wind = (t: number) => 0.9 * Math.sin(t * 0.011) + 0.35 * Math.sin(t * 0.037 + 1) + 0.7;
export default plan;

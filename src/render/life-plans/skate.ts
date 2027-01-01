import { mixRgb, type Rgb } from '../../core/math';
import type { P3 } from '../life-mesh';
import type { LifePlan } from './kit/plan';
import { Frame, Rope, clamp, lerp, points, smoothstep, t3, turn } from './kit/pose';

/** A ray that came ashore and did not bother with legs. It lies on a cushion of its own breath, and a family of them goes over the plain like one thought. */
interface G { sweep: number; span: number; horn: number; tail: number; spots: number; iris: Rgb; sting: boolean }
const f = new Frame(t3(0, 0.3, 0).clone()), TAIL = 5, T0 = 5, tail = points(TAIL);
const lead = (a: number, g: G) => 0.62 - g.sweep * Math.pow(a, 1.7) + 0.05 * Math.sin(a * 3.1), trail = (a: number, g: G) => -0.5 + 0.52 * Math.pow(a, 2.2) - 0.1 * Math.sin(a * 6.28) - g.sweep * 0.25 * a * a;
const plan: LifePlan<G> = {
  id: 'skate', role: 'herd', homes: { terran: 1, ocean: 1.2, exotic: 1 }, voice: 'hush', cell: 0.035,
  notes: ['Came out of the sea and kept the shape.', 'Nothing holds it up but air and habit.', 'Turns when the others turn. The others say the same.'],
  genes: (r, w) => ({ sweep: r.range(0.45, 0.95), span: r.range(0.95, 1.3), horn: r.range(0.08, 0.26), tail: r.range(0.16, 0.26), spots: r.int(5, 9), iris: mixRgb([0.7, 0.45, 0.1], w.glow, r.next()), sting: r.chance(0.5) }),
  form: (_g, _r, w) => ({ size: w.size(1.5, 2.5), group: [4, 8], often: 0.4, shy: 7, fast: 7, voice: 0.3, habitat: 'open', young: true, most: [10, 30], bulk: { arche: 'ostrich', T: 0.72, hip: 0.42, wide: 0.4, deep: 0.14 }, temper: [['docile', 2], ['skittish', 1]], hide: { fine: 1.3, kind: 'hide' } }),
  bones: (g) => [{ a: [0, 0.3, 0], b: [0, 0.3, 0.4] }, { a: [0.3, 0.3, 0], b: [0.75, 0.3, -0.1], up: [0, 1, 0] }, { a: [0.75, 0.3, -0.1], b: [g.span + 0.15, 0.3, -0.3] }, { a: [-0.3, 0.3, 0], b: [-0.75, 0.3, -0.1] }, { a: [-0.75, 0.3, -0.1], b: [-g.span - 0.15, 0.3, -0.3] }, ...Array.from({ length: TAIL }, (_, i) => ({ a: [0, 0.3, -0.45 - g.tail * i] as P3, b: [0, 0.3, -0.45 - g.tail * (i + 1)] as P3 }))],
  build(c, g) {
    const on = (u: number): readonly [number, number, number] => { const x = (u * 2 - 1) * g.span, a = Math.abs(x), s = x > 0 ? 1 : 3; return a < 0.75 ? [0, s, smoothstep(0.16, 0.6, a)] : [s, s + 1, smoothstep(0.62, 0.98, a)]; };
    const skin = (top: boolean) => (u: number, v: number) => { const a = Math.abs(u * 2 - 1), dot = top && Math.abs(a - 0.62 * (0.4 + v)) < 0.05 && Math.sin(v * g.spots * 6.28) > 0.55; return { thin: 0.45 * smoothstep(0.5, 1, a), gloss: 0.45, glow: dot ? 1.5 : 0, skin: 1 }; };
    for (const top of [1, -1]) c.sheet(26, 14, (u, v, o) => { const t = u * 2 - 1, a = Math.abs(t), z0 = lead(a, g), z1 = Math.min(z0 - 0.02, trail(a, g)), z = lerp(z0, z1, v), hump = Math.pow(Math.max(0, Math.sin(Math.PI * Math.pow(v, 0.72))), 0.7) * Math.pow(Math.max(0, 1 - a), 1.25); o.set(t * g.span, 0.3 + hump * (top > 0 ? 0.19 : -0.085) + 0.06 * a * a, z); }, (u) => on(u), top > 0 ? skin(true) : () => ({ c: mixRgb([0.62, 0.6, 0.54], g.iris, 0.05), gloss: 0.3, skin: 0.12 }));
    c.both((s) => { c.tube(0, [[s * 0.15, 0.31, 0.56], [s * 0.19, 0.3, 0.64 + g.horn], [s * 0.11, 0.25, 0.7 + g.horn * 1.4]], [0.05, 0.04, 0.015], { sides: 7, flat: 0.5, gloss: 0.4 }); c.ball(0, [s * 0.2, 0.41, 0.34], [0.07, 0.055, 0.09], { gloss: 0.4 }).eye(0, [s * 0.235, 0.43, 0.365], 0.042, [s * 0.8, 0.35, 0.55], g.iris);
      for (let i = 0; i < 4; i++) c.leaf(0, [s * 0.12, 0.24, 0.3 - i * 0.07], [s, -0.3, -0.25], [0, -1, 0], 0.13, 0.03, { c: [0.25, 0.08, 0.07], cup: 0.4 }); });
    for (let i = 0; i < 6; i++) c.leaf(0, [0, 0.47 - i * i * 0.005, 0.1 - i * 0.09], [0, 0.7, -1], [1, 0, 0], 0.11, 0.05, { skin: 0.5, gloss: 0.5 });
    c.tube([5, 6, 7, 8, 9], Array.from({ length: TAIL + 1 }, (_, i): P3 => [0, 0.3, -0.42 - g.tail * i]), [0.06, 0.035, 0.026, 0.02, 0.014, 0.008], { sides: 6, sub: 3, gloss: 0.4 });
    const e = -0.45 - g.tail * TAIL; if (g.sting) c.ball(9, [0, 0.3, e], [0.03, 0.03, 0.06], { c: [0.9, 0.9, 0.8], glow: 1.8, gloss: 0.8 }); else c.both((s) => c.leaf(9, [0, 0.3, e + 0.05], [s * 0.7, 0, -1], [0, 1, 0], 0.26, 0.1, { thin: 0.5, skin: 1 }));
  },
  think(h, life, _dt, _g) {
    // Long sweeps over the plain, all together, and then a while lying about.
    if (h.mood !== 'graze' || !h.list.length) return; const k = Math.floor((life.time.value + h.list[0]!.ph * 90) / 46), lazy = (k * 7 + Math.floor(h.list[0]!.ph * 99)) % 3 === 0; if (lazy) return;
    const a = life.time.value * 0.11 + h.list[0]!.ph * 6.3, r = h.owner.size * 0.24; h.gx = Math.sin(a) * r; h.gz = Math.sin(a * 2) * r * 0.6; h.until = Math.max(h.until, 3);
  },
  steer({ w, h, life, walk, dt }) {
    const d = Math.hypot(h.gx - w.x, h.gz - w.z); if (h.mood === 'graze' && d > 9) { const i = h.list.indexOf(w), b = h.list[0]!; w.want = clamp(d * 0.35, 3, 8.5) * (0.9 + 0.2 * w.ph); w.tGraze = 0; w.tCrouch = 0;
      if (i > 0) { const back = Math.ceil(i / 2) * w.s * 1.6, side = (i % 2 ? 1 : -1) * Math.ceil(i / 2) * w.s * 1.9, s = Math.sin(b.head), c = Math.cos(b.head), tx = b.x - s * back + c * side - w.x, tz = b.z - c * back - s * side - w.z, l = Math.hypot(tx, tz) || 1, near = smoothstep(7, 2, l); w.dx = lerp(tx / l, s, near); w.dz = lerp(tz / l, c, near); w.want = clamp(b.v + (l > 1 ? (tx * s + tz * c) * 0.5 : 0), 1, 11); } }
    else if (h.mood === 'graze' && w.want < walk * 0.3) { w.tCrouch = w.ph < 0.7 ? 1 : 0.2; w.tGraze = 0; }
    if (w.v > 5 && w.d < 120 && Math.sin(life.time.value * 3 + w.ph * 40) > 1 - dt * 4) life.dust(w.p, w.s * 0.35);
  },
  pose(P, S, g) {
    const low = S.ease(0, Math.max(S.low, S.limp), 1.6), go = clamp(S.v / 7, 0, 1), lift = S.spring(1, lerp(0.14 + 0.1 * go, -0.2, low), 0.8, 0.5) + Math.sin(S.t * 1.6 + S.ph * 20) * 0.025 * (1 - low), bank = S.spring(2, clamp(S.spin * 0.55, -0.6, 0.6) * (1 - low), 0.9, 0.5), nose = S.spring(3, clamp((S.ease(4, S.v, 1.5) - S.v) * 0.06, -0.25, 0.25) + S.up * -0.1 * (1 - low), 0.9, 0.5), slopeA = clamp((S.high(S.x + Math.sin(S.head) * S.s * 0.6, S.z + Math.cos(S.head) * S.s * 0.6) - S.y) / (0.6 * S.s), -0.8, 0.8);
    f.set(t3(0, 0.3 + lift + Math.abs(bank) * 0.2, 0), turn(-slopeA * 0.8 + nose, 0, bank)); P.hang(0, f);
    // A wave runs out along the edges, quicker when it hurries, and never quite stops.
    const beat = S.n[20] = ((S.n[20] ?? S.ph * 9) + S.dt * (1.5 + go * 5.5 + S.flinch * 8)) % 6283, amp = lerp(0.1 + 0.14 * go, 0.04, low) + S.flinch * 0.1;
    for (const s of [1, -1]) { const i = s > 0 ? 1 : 3, droop = -0.16 * low, a = f.at(s * 0.3, 0.3, 0), b = f.at(s * 0.74, 0.3 + droop * 0.5 + amp * Math.sin(beat + (s > 0 ? 0 : 0.5)) * 0.7, -0.1), c = f.at(s * (g.span + 0.13), 0.3 + droop + amp * 1.9 * Math.sin(beat - 1.15 + (s > 0 ? 0 : 0.5)), -0.3); const up = f.dir(0, 1, 0), tw = f.dir(0, 0.3 * Math.cos(beat - 0.5) * amp * 3, 0.15); P.seg(i, a, b, t3().copy(up)); P.seg(i + 1, b, c, up.add(tw)); }
    const R = (S.kept ??= new Rope(TAIL, g.tail)) as Rope; R.step(S, f.at(0, 0.3, -0.44), tail, { fall: 2, air: 2.5, floor: true, aim: f.dir(0.25 * Math.sin(S.t * 0.9 + S.ph * 9), 0.12, -1), stiff: 2.2 }); P.string(T0, tail, TAIL, t3(0, 1, 0));
  },
  hits: () => [[0, [0, 0.34, 0.35], 0.2, 1.7], [0, [0, 0.33, 0], 0.3], [1, [0.6, 0.3, -0.1], 0.22, 0.6], [3, [-0.6, 0.3, -0.1], 0.22, 0.6]],
  solid: (_S, _g, put) => put(0, 0, 0.45), tall: () => 0.6,
  saddle: () => ({ bone: 0, at: [0, 0.475, 0.02], half: 0.2, nose: 0.75, brow: 0.4, deep: 0.13, speed: 1.35 }),
};
export default plan;

import { mixRgb, type Rgb } from '../../core/math';
import type { P3 } from '../life-mesh';
import type { LifePlan } from './kit/plan';
import { row, shard } from './kit/bits';
import { Frame, clamp, lerp, points, smoothstep, t3, turn } from './kit/pose';

/**
 * A block of ice with a light in it. Stand by it a little while, or wait for the sun, and the block comes apart along a seam, and something
 * shakes out four panes of window glass and goes round your head. At night it folds itself up, pulls both halves shut, and freezes solid.
 */
interface G { wing: number; tail: number; glow: Rgb; body: Rgb; ice: Rgb; seed: number; loops: number; iris: Rgb }
interface K { t: number; out: number; hz: number }
const BODY = 0, T0 = 1, T = 5, WG = T0 + T, HEAD = WG + 4, HA = HEAD + 1, HB = HEAD + 2, tail = points(T), f = new Frame(t3(0, 0.4, 0).clone());
const plan: LifePlan<G> = {
  id: 'icefly', role: 'air', native: true, homes: { ice: 1 }, voice: 'pane', cell: 0.014,
  notes: ['Sleeps in a block of ice that it makes itself, and puts the door back afterwards.', 'If a lump of ice has a light in it, stand still. It will come out to see who that is.', 'Its wings are frozen dew. They melt indoors, so it does not go indoors.'],
  genes: (r, w) => ({ wing: r.range(0.75, 1.05), tail: r.range(0.12, 0.17), glow: mixRgb(r.pick([[0.2, 0.75, 1], [0.35, 1, 0.75], [0.75, 0.45, 1], [1, 0.6, 0.25]] as Rgb[]), w.glow, 0.2), body: mixRgb([0.06, 0.12, 0.2], w.coat.b, 0.25), ice: [0.5, 0.68, 0.78], seed: r.next() * 9, loops: r.range(1.6, 2.6), iris: [0.9, 0.95, 1] }),
  form: (_g, _r, w) => ({ size: w.size(1, 1.5), group: [3, 7], often: 0.7, habitat: 'any', shy: 0, fast: 1.2, voice: 0.3, curious: false, most: [10, 24], bulk: { arche: 'scuttler', T: 0.8, hip: 0.35, wide: 0.35, deep: 0.3, shell: true }, temper: [['docile', 1]], hide: { kind: 'hide', strong: 0 } }),
  bones: (g) => [{ a: [0, 0.4, 0], b: [0, 0.4, 0.2] }, ...row(T, (i) => [0, 0.4, -0.08 - g.tail * i]), ...[1, -1].flatMap((s) => [0.05, -0.05].map((z) => ({ a: [s * 0.04, 0.45, z] as P3, b: [s * (0.04 + g.wing), 0.45, z] as P3, up: [0, 1, 0] as P3 }))), { a: [0, 0.4, 0.1], b: [0, 0.4, 0.24] }, { a: [0.03, 0.05, 0], b: [0.03, 0.6, 0], up: [0, 0, 1] }, { a: [-0.03, 0.05, 0], b: [-0.03, 0.6, 0], up: [0, 0, 1] }],
  build(c, g) {
    const B: Rgb = g.body, lit = { c: g.glow, glow: 1.5, gloss: 0.9 };
    c.egg(BODY, [0, 0.4, 0], [0.06, 0.062, 0.11], { c: B, gloss: 0.9, k: 0.02 }).egg(BODY, [0, 0.44, -0.01], [0.04, 0.035, 0.08], { c: B, gloss: 0.9, k: 0.02 }); c.both((s) => c.ball(HEAD, [s * 0.05, 0.415, 0.15], [0.045, 0.05, 0.045], { c: g.glow, glow: 0.8, gloss: 1 }, 9)); c.ball(HEAD, [0, 0.395, 0.15], [0.04, 0.035, 0.05], { c: B, gloss: 0.8 }, 8);
    c.tube(Array.from({ length: T }, (_, i) => T0 + i), Array.from({ length: T + 1 }, (_, i): P3 => [0, 0.4, -0.06 - g.tail * i]), [0.045, 0.03, 0.027, 0.025, 0.027, 0.014], { sides: 8, sub: 3, c: B, gloss: 0.9, lookAt: (t) => (((t * 15) % 3) < 1 ? lit : {}) });
    for (const s of [1, -1]) c.leaf(T0 + T - 1, [0, 0.4, -0.06 - g.tail * T + 0.02], [s * 0.5, 0, -1], [0, 1, 0], 0.13, 0.035, { ...lit, thin: 0.6 });
    for (let i = 0; i < 6; i++) { const s = i % 2 ? -1 : 1, z = 0.07 - (i >> 1) * 0.06; c.tube(BODY, [[s * 0.03, 0.36, z], [s * 0.1, 0.33, z + 0.03], [s * 0.08, 0.22, z + 0.02]], [0.01, 0.007, 0.003], { sides: 4, sub: 2, c: B, gloss: 0.7 }); }
    for (let i = 0; i < 4; i++) { const s = i < 2 ? 1 : -1, z = i % 2 ? -0.05 : 0.05, w = i % 2 ? 0.27 : 0.21; c.sheet(6, 8, (u, v, o) => { const e = u * 2 - 1, q = Math.pow(Math.sin(Math.PI * Math.min(0.97, 0.1 + v * 0.86)), 0.55) * w * 0.5; o.set(s * (0.04 + g.wing * v), 0.45 + 0.012 * Math.sin(v * 9 + u * 7), z - 0.03 * v + e * q); }, WG + i, (u, v) => { const vein = Math.abs(((v * 6 + u * 1.5) % 1) - 0.5) > 0.4 || u < 0.06 || Math.abs(u - 0.45) < 0.09, spot = v > 0.8 && u > 0.3; return { c: spot ? g.glow : vein ? mixRgb(g.ice, g.glow, 0.5) : [0.72, 0.86, 0.94], thin: 1, gloss: 1, glow: spot ? 1 : vein ? 0.35 : 0.08 }; }); }
    // The block, in two halves, with the shape of somebody in it.
    for (const s of [1, -1]) { const on = s > 0 ? HA : HB, R = (a: number, y: number) => { let d = 0.52; for (let k = 0; k < 9; k++) { const q = k * 2.4 + g.seed, e = Math.sin(k * 5.3 + g.seed) * 0.8, n = Math.cos(a - q) * Math.cos(y) * Math.cos(e) + Math.sin(y) * Math.sin(e); if (n > 0.2) d = Math.min(d, (0.33 + 0.08 * Math.abs(Math.sin(k * 7 + g.seed))) / n); } return d; };
      c.sheet(18, 14, (u, v, o) => { const a = s * (0.02 + u * 3.1), y = lerp(-0.9, 1.5, v), r = R(a, y); o.set(Math.sin(a) * Math.cos(y) * r, 0.34 + Math.sin(y) * r * 1.15, Math.cos(a) * Math.cos(y) * r * 1.15); }, on, (u, v) => { const e = u < 0.04 || u > 0.96; return { c: e ? [0.85, 0.94, 1] : mixRgb(g.ice, [0.86, 0.93, 0.97], clamp(v * 1.3 - 0.3, 0, 1)), thin: 1, gloss: 0.95, glow: e ? 0.5 : 0.12 }; });
      c.sheet(10, 8, (u, v, o) => { const a = s * (0.02 + u * 3.1), y = lerp(-0.9, 1.5, v), r = R(a, y) * 0.72; o.set(Math.sin(a) * Math.cos(y) * r, 0.34 + Math.sin(y) * r * 1.15, Math.cos(a) * Math.cos(y) * r * 1.15); }, on, { c: mixRgb(g.ice, g.glow, 0.5), thin: 1, gloss: 1, glow: 0.55 }); for (let i = 0; i < 3; i++) shard(c, on, [s * (0.28 + 0.05 * i), 0.02, -0.2 + i * 0.2], [s * 0.5, 1, (i - 1) * 0.3], 0.2 + 0.1 * (i % 2), 0.05, { c: g.ice, thin: 1, gloss: 1, glow: 0.15 }); }
  },
  begin(S) { S.kept = { t: 0, out: 0, hz: 1 } satisfies K; },
  steer({ w, h, S, pd, dt, life }) {
    const k = S.kept as K; w.want = 0; w.tCrouch = w.tGraze = w.tHide = 0; h.mood = h.mood === 'flee' ? 'graze' : h.mood; const sun = smoothstep(0.02, 0.2, S.sun.y); k.t = pd < 9 && life.player.speed < 1.5 ? k.t + dt : Math.max(0, k.t - dt * (pd > 30 ? 1 : 0.1)); const was = k.out; k.out = h.wrath > 0 ? 0 : (sun > 0.3 && Math.sin(life.time.value * 0.05 + S.ph * 40) > -0.35) || k.t > 2.5 ? 1 : 0; if (k.out !== was) S.say(k.out ? 'crack' : 'shut');
  },
  pose(P, S, g) {
    const k = S.kept as K, o = S.ease(0, S.limp > 0 ? 0 : S.tame ? 1 : k.out, 0.8), open = smoothstep(0, 0.45, o), fly = smoothstep(0.35, 0.95, o), t = S.t * 0.55 + S.ph * 30, base = S.local(S.x, S.z, S.y).y;
    for (const s of [1, -1]) { const q = open * (1.05 + 0.06 * Math.sin(S.t * 0.7 + S.ph * 9)); P.put(s > 0 ? HA : HB, t3(s * (0.03 + 0.1 * open), base + 0.05, 0), turn(0, 0, -s * q)); }
    // Out: figures of eight over the open block, and a longer way round by way of anybody standing about.
    const near = S.ease(1, S.pd < 16 && !S.tame ? 1 : 0, 0.5), me = S.local(S.x + S.px, S.z + S.pz, S.y + 1.9), R = g.loops, ex = Math.sin(t) * R, ez = Math.sin(t * 2) * R * 0.5, ey = 1.7 + 0.5 * Math.sin(t * 1.3), cx = lerp(ex, me.x + Math.sin(t * 1.9) * 1.25 / S.s, near), cz = lerp(ez, me.z + Math.cos(t * 1.9) * 1.25 / S.s, near), cy = lerp(ey, me.y + 0.25 * Math.sin(t * 2.3), near);
    const px = S.n[40] ?? 0, py = S.n[41] ?? 0.34, pz = S.n[42] ?? 0, m = 1 - Math.exp(-S.dt * 2.2), tx = lerp(0, cx, fly), ty = lerp(0.34, cy, fly) + base, tz = lerp(0, cz, fly), dart = 1 + 2.5 * S.flinch, nx = px + (tx - px) * m * dart, ny = py + (ty - py) * m * dart, nz = pz + (tz - pz) * m * dart; S.n[40] = nx; S.n[41] = S.limp > 0 ? Math.max(base + 0.1, ny - S.limp * 0.05) : ny; S.n[42] = nz; const vx = (nx - px) / Math.max(0.01, S.dt), vz = (nz - pz) / Math.max(0.01, S.dt), v = Math.hypot(vx, vz);
    const want = v > 0.25 ? Math.atan2(vx, vz) : (S.n[43] ?? 0); let d = want - (S.n[43] ?? 0); d = ((d + Math.PI) % 6.2832 + 6.2832) % 6.2832 - Math.PI; S.n[43] = (S.n[43] ?? 0) + d * (1 - Math.exp(-S.dt * 5)); const yaw = S.n[43]!, curl = 1 - smoothstep(0.1, 0.6, o);
    f.set(t3(nx, S.n[41]!, nz), turn(clamp(-0.1 + v * 0.06, -0.3, 0.35) * fly, yaw, clamp(d * 0.7, -0.6, 0.6) * fly)); P.hang(BODY, f); P.put(HEAD, f.at(0, 0.4, 0.1), turn(0, yaw + 0.5 * Math.sin(S.t * 0.9 + S.ph * 20) * fly, 0.5 * Math.sin(S.t * 0.6 + S.ph) * fly));
    let a = Math.PI, e = 0; const p = f.at(0, 0.4, -0.08); tail[0]!.copy(p); let x = 0, y = 0.4, z = -0.08; for (let i = 1; i <= T; i++) { a += curl * 0.85; e = 0.06 * Math.sin(S.t * 2.2 - i * 0.8) * fly - 0.05 * fly; y += Math.sin(e + (curl > 0.01 ? -Math.sin(a) : 0) * curl) * g.tail; x += 0; z += Math.cos(a * curl + Math.PI * (1 - curl)) * g.tail; tail[i]!.copy(f.at(x, y, z)); } P.string(T0, tail, T, f.dir(0, 1, 0.01));
    const hum = S.t * 47 + S.ph * 9; for (let i = 0; i < 4; i++) { const s = i < 2 ? 1 : -1, back = i % 2, z = back ? -0.05 : 0.05, flap = (0.55 * Math.sin(hum + back * 2.1) + 0.12) * fly + (1 - fly) * 0.35, sweep = lerp(1.35, back ? 0.22 : -0.16, fly), c = Math.cos(flap), A = f.at(s * 0.04, 0.45, z), l = g.wing * lerp(0.3, 1, smoothstep(0.2, 0.75, o)); P.seg(WG + i, A, f.at(s * (0.04 + Math.cos(sweep) * c * l), 0.45 + Math.sin(flap) * l, z - Math.sin(sweep) * c * l), f.dir(0, 1, 0.02)); }
  },
  hits: () => [[BODY, [0, 0.4, 0], 0.13, 1.2], [HA, [0.2, 0.35, 0], 0.25, 0.1], [HB, [-0.2, 0.35, 0], 0.25, 0.1]],
  solid: (_S, _g, put) => put(0, 0, 0.36), tall: () => 0.75,
};
export default plan;

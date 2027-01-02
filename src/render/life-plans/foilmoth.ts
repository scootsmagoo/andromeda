import { mixRgb, type Rgb } from '../../core/math';
import type { P3 } from '../life-mesh';
import type { LifePlan } from './kit/plan';
import { scale } from './kit/bits';
import { Frame, clamp, lerp, smoothstep, t3, turn } from './kit/pose';

/**
 * There is no air to flap in, so the wings are not for that. They are for the light. It jumps, as anybody can here, opens four sheets of gold
 * leaf, and lets the sun lean on them; and comes down a minute later somewhere else, with no sound at all. In the dark they come to whatever
 * is warm. Tonight that is you.
 */
interface G { foil: Rgb; back: Rgb; ink: Rgb; hind: number; fore: number; tail: number; fur: Rgb; iris: Rgb; crink: number; eye: number }
export interface Leap { t: number; T: number; H: number; vx: number; vz: number; rest: number; /** Somewhere warm, map metres, from whoever knows where the ship is. */ warm: { x: number; z: number; r: number; y: number } | null }
const BODY = 0, AB = 1, W0 = 2, LEG = 6, AN = 12, f = new Frame(t3(0, 0.2, 0).clone());
const plan: LifePlan<G> = {
  id: 'foilmoth', role: 'air', native: true, homes: { barren: 1 }, voice: 'sole', cell: 0.014,
  notes: ['Gold leaf with legs. Jumps, opens its wings, and lets the sunlight push.', 'Comes to warm things in the dark. Lamps, engines, people.', 'Makes no noise. Nothing here does.'],
  genes: (r, w) => ({ foil: r.pick([[0.95, 0.7, 0.25], [0.88, 0.89, 0.92], [0.92, 0.5, 0.36], [0.72, 0.82, 0.95]] as Rgb[]), back: r.pick([[0.16, 0.06, 0.24], [0.05, 0.1, 0.16], [0.2, 0.03, 0.05], [0.04, 0.04, 0.05]] as Rgb[]), ink: [0.03, 0.03, 0.04], hind: r.range(0.55, 0.8), fore: r.range(0.9, 1.15), tail: r.range(0, 0.5), fur: mixRgb([0.6, 0.58, 0.55], w.rock, 0.3), iris: mixRgb(w.glow, [0.9, 0.9, 0.95], 0.4), crink: r.range(0.01, 0.025), eye: r.range(0.1, 0.17) }),
  form: (_g, _r, w) => ({ size: Math.min(1.8, w.size(0.8, 1.25)), group: [6, 12], often: 0.8, habitat: 'any', shy: 0, fast: 2, voice: 0.2, most: [14, 38], bulk: { arche: 'scuttler', T: 0.5, hip: 0.18, wide: 0.1, deep: 0.1 }, temper: [['docile', 1]], hide: { kind: 'fur', strong: 0.2 } }),
  bones: (g) => [{ a: [0, 0.2, 0], b: [0, 0.2, 0.2] }, { a: [0, 0.2, -0.05], b: [0, 0.17, -0.34] }, ...[1, -1].flatMap((s) => [{ a: [s * 0.03, 0.25, 0.04] as P3, b: [s * (0.03 + g.fore), 0.25, 0.04] as P3, up: [0, 1, 0] as P3 }, { a: [s * 0.03, 0.24, -0.04] as P3, b: [s * (0.03 + g.hind), 0.24, -0.04] as P3, up: [0, 1, 0] as P3 }]), ...Array.from({ length: 6 }, (_, i) => { const s = i % 2 ? -1 : 1, z = 0.1 - (i >> 1) * 0.09; return { a: [s * 0.05, 0.17, z] as P3, b: [s * 0.2, 0.01, z * 2.2] as P3, up: [0, 1, 0] as P3 }; }), { a: [0.02, 0.25, 0.17], b: [0.14, 0.38, 0.4] }, { a: [-0.02, 0.25, 0.17], b: [-0.14, 0.38, 0.4] }],
  build(c, g) {
    const F = { c: g.fur, skin: 0.3 }; c.egg(BODY, [0, 0.215, 0.02], [0.072, 0.072, 0.11], { ...F, k: 0.03 }).egg(BODY, [0, 0.235, 0.14], [0.055, 0.052, 0.055], { ...F, k: 0.02 }).egg(AB, [0, 0.19, -0.18], [0.055, 0.052, 0.17], { ...F, k: 0.04 }); for (let i = 0; i < 3; i++) c.tube(AB, Array.from({ length: 9 }, (_, j): P3 => { const a = (j / 8) * 6.2832, r = 0.057 - i * 0.008; return [Math.sin(a) * r, 0.19 + Math.cos(a) * r, -0.13 - i * 0.07]; }), 0.008, { c: g.foil, sides: 4, sub: 1, gloss: 1 }); for (let i = 0; i < 9; i++) { const a = i * 2.4; c.leaf(BODY, [Math.sin(a) * 0.05, 0.25 + 0.02 * Math.cos(a), 0.09 - i * 0.008], [Math.sin(a) * 0.7, 0.8, 0.4 * Math.cos(a)], [Math.cos(a), 0, Math.sin(a)], 0.08, 0.025, F); }
    c.both((s, i) => { c.ball(BODY, [s * 0.042, 0.25, 0.168], 0.032, { c: g.iris, gloss: 1, glow: 0.5 }, 9); c.tube(AN + i, [[s * 0.02, 0.26, 0.17], [s * 0.08, 0.35, 0.28], [s * 0.15, 0.37, 0.4]], [0.007, 0.005, 0.003], { c: g.fur, sides: 4, sub: 3 }); for (let j = 1; j < 7; j++) for (const e of [1, -1]) { const t = j / 7; c.leaf(AN + i, [s * (0.02 + 0.13 * t), 0.26 + 0.14 * t - 0.03 * t * t, 0.17 + 0.23 * t], [s * 0.4 + e * 0.5, 0.25, e * -0.3 + 0.4], [0, 1, 0], 0.075 * (1 - 0.5 * t), 0.012, { c: g.fur }); } });
    // Two sheets to a wing: bright to the light, dark to the cold, and creased, as foil is the first time anybody touches it.
    for (let i = 0; i < 4; i++) { const s = i < 2 ? 1 : -1, hind = i % 2, L = hind ? g.hind : g.fore, W = hind ? 0.62 : 0.66, z0 = hind ? -0.04 : 0.04; for (const top of [1, 0]) c.sheet(14, 12, (u, v, o) => { const sh = Math.pow(Math.sin(Math.PI * clamp(0.06 + v * (hind ? 0.84 : 0.8), 0, 1)), 0.6), e = u - (hind ? 0.18 : 0.72), cr = g.crink * (Math.abs(((v * 5 + u * 3) % 1) - 0.5) + Math.abs(((v * 3 - u * 4 + 9) % 1) - 0.5) - 0.5), drop = hind ? -g.tail * Math.pow(v, 3) * Math.max(0, 1 - Math.abs(u - 0.2) * 4) * 0.8 : 0.16 * v; o.set(s * (0.03 + L * v), (hind ? 0.24 : 0.25) + cr + (top ? 0.003 : -0.003), z0 + e * W * sh + drop + 0.014 * Math.sin(u * 30) * v); }, W0 + i, (u, v) => { const d = Math.hypot((u - 0.5) * W, (v - 0.62) * L), ring = d < g.eye && d > g.eye * 0.66, dot = d < g.eye * 0.38, rim = u < 0.05 || u > 0.95 || v > 0.95, crease = Math.abs(((v * 5 + u * 3) % 1) - 0.5) < 0.06; return top ? { c: ring || rim ? g.ink : dot ? g.iris : scale(g.foil, crease ? 0.6 : 0.85 + 0.2 * Math.sin(v * 13 + u * 9)), gloss: ring ? 0.3 : 1, thin: 0.35, glow: dot ? 0.9 : ring || rim ? 0 : 0.1 } : { c: dot ? g.iris : ring ? g.foil : rim ? g.foil : g.back, gloss: 0.8, glow: dot ? 1 : 0.02 }; }); }
    for (let i = 0; i < 6; i++) { const s = i % 2 ? -1 : 1, z = 0.1 - (i >> 1) * 0.09; c.tube(LEG + i, [[s * 0.05, 0.17, z], [s * 0.14, 0.19, z * 1.6], [s * 0.2, 0.01, z * 2.2]], [0.012, 0.009, 0.005], { c: scale(g.fur, 0.4), sides: 4, sub: 3 }); }
  },
  begin(S) { S.kept = { t: -1, T: 1, H: 1, vx: 0, vz: 0, rest: 1 + S.ph * 12, warm: null } satisfies Leap; },
  march(h, life, dt, _g, of) {
    if (h.d > 400) return; const g = Math.max(0.6, life.body.def.gravity); for (let i = 0; i < h.list.length; i++) {
      const w = h.list[i]!; if (!w.seen || w.fall) continue; const S = of(w), k = S.kept as Leap; if (w.rein) { k.t = -1; w.lift = 0; continue; } w.want = 0; w.v = 0;
      if (k.t < 0) { w.lift = 0; if ((k.rest -= dt) > 0 && !(w.d < 2.2 && life.player.speed > 2.5)) continue;
        const dark = life.mu < 0.02, W = dark ? k.warm : null, a = S.ph * 6.28 + Math.floor(life.time.value) * 1.7; let tx = h.gx * 0.5 + Math.sin(a) * 26, tz = h.gz * 0.5 + Math.cos(a) * 26; if (W) { tx = W.x + Math.sin(a) * W.r * (1 + 0.5 * S.ph); tz = W.z + Math.cos(a) * W.r * (1 + 0.5 * S.ph); } const dx = tx - w.x, dz = tz - w.z, l = Math.hypot(dx, dz) || 1, hop = Math.min(l, 16 + 22 * S.ph); k.H = (1.5 + hop * 0.16) * (W && l < 30 ? 0.7 : 1); k.T = clamp(1.5 * 2 * Math.sqrt((2 * k.H) / g), 3, 13); k.vx = ((dx / l) * hop) / k.T; k.vz = ((dz / l) * hop) / k.T; k.t = 0; k.rest = 3 + 9 * ((S.ph * 7.7 + life.time.value * 0.13) % 1); if (w.d < 60) life.dust(w.p, w.s * 0.12); }
      k.t += dt; const u = Math.min(1, k.t / k.T); w.x += k.vx * dt; w.z += k.vz * dt; w.lift = k.H * (u < 0.35 ? Math.sin((u / 0.35) * 1.5708) : Math.pow(1 - smoothstep(0.3, 1, u), 0.9)); const v = Math.hypot(k.vx, k.vz); if (v > 0.1) { const a = Math.atan2(k.vx, k.vz); let d = a - w.head; d = ((d + Math.PI) % 6.2832 + 6.2832) % 6.2832 - Math.PI; w.head += d * Math.min(1, dt * 2); } if (u >= 1) { k.t = -1; w.lift = 0; S.falls++; S.heavy = 0.06; }
    }
  },
  steer({ w, h }) { w.want = 0; w.tCrouch = w.tGraze = 0; if (h.mood === 'flee') h.mood = 'graze'; },
  pose(P, S, g) {
    const k = S.kept as Leap, air = S.ease(0, k.t >= 0 && !S.tame ? 1 : 0, 3), u = k.t >= 0 ? k.t / k.T : 0, kick = k.t >= 0 ? 1 - smoothstep(0, 0.16, u) : 0, dark = S.sun.y < 0 ? 1 : 0, y0 = S.rise(0, S.x, S.z, 9), sit = S.limp, sun = S.into(S.sun.x, Math.max(0.1, S.sun.y), S.sun.z);
    // Down, it sits square to the sun and warms up. Up, it hangs under its wings like washing.
    f.set(t3(0, y0 * (1 - air) + 0.2 - 0.05 * sit + 0.005 * Math.sin(S.t * 1.9 + S.ph * 9), 0), turn(lerp(-0.05 - 0.1 * S.up, -0.35 + 0.7 * u - 0.5 * kick, air), 0, 0.12 * Math.sin(S.t * 0.8 + S.ph * 9) * air + sit * 0.9)); P.hang(BODY, f); P.seg(AB, f.at(0, 0.2, -0.05), f.at(0.03 * Math.sin(S.t * 0.9), 0.17 - 0.12 * air + 0.012 * Math.sin(S.t * 2.3), -0.33), f.dir(0, 1, 0));
    const idle = dark ? 1.25 : 0.25 + 0.2 * Math.sin(S.t * 0.35 + S.ph * 20) + (S.now(11, 1.6) * 0.9), slow = 0.5 + 0.18 * Math.sin(S.t * 0.9 + S.ph * 9), up = S.spring(1, lerp(idle, kick > 0.3 ? 1.35 : slow * 0.75, air) - sit * 0.3 + S.flinch, 0.9, 0.5), tilt = clamp(sun.x * 0.25, -0.2, 0.2) * (1 - air);
    for (let i = 0; i < 4; i++) { const s = i < 2 ? 1 : -1, hind = i % 2, L = hind ? g.hind : g.fore, a = up * (hind ? 0.9 : 1) + s * tilt, sw = hind ? -0.35 + 0.2 * air : 0.12 - 0.1 * (1 - air), y = hind ? 0.24 : 0.25, z = hind ? -0.04 : 0.04, c = Math.cos(a); P.seg(W0 + i, f.at(s * 0.03, y, z), f.at(s * (0.03 + c * Math.cos(sw) * L), y + Math.sin(a) * L, z + Math.sin(sw) * L * c), f.dir(-s * Math.sin(a), c, 0.0)); }
    for (let i = 0; i < 6; i++) { const s = i % 2 ? -1 : 1, z = 0.1 - (i >> 1) * 0.09, A = f.at(s * 0.05, 0.17, z), hang = f.at(s * 0.1, -0.02, z * 1.5 - 0.1); P.seg(LEG + i, A, t3(s * 0.2, y0 + 0.01, z * 2.2).lerp(hang, clamp(air + sit, 0, 1)), f.dir(0, 1, 0)); }
    for (const i of [0, 1]) { const s = i ? -1 : 1; P.seg(AN + i, f.at(s * 0.02, 0.25, 0.17), f.at(s * (0.13 + 0.03 * Math.sin(S.t * 1.4 + i * 2)), 0.37 + 0.03 * Math.sin(S.t * 1.1 + i) - 0.1 * air, 0.39 - 0.12 * air), f.dir(0, 1, 0)); }
  },
  hits: () => [[BODY, [0, 0.22, 0.04], 0.13, 1.3], [AB, [0, 0.19, -0.18], 0.1]], solid: () => {}, tall: () => 0.5,
};
export default plan;

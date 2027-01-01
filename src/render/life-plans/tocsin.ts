import { mixRgb, type Rgb } from '../../core/math';
import type { LifePlan } from './kit/plan';
import type { P3 } from '../life-mesh';
import { Legs, ring, row, scale } from './kit/bits';
import { Feet, Frame, clamp, lerp, lie, points, smoothstep, t3, turn } from './kit/pose';

/**
 * A bell on three legs with somebody living in it. One of each party stands on guard with its neck right up. It feels a vent coming through
 * the soles of its feet, six seconds before anybody else, and rings, and they all sit down hard, and the bells shut out the weather.
 */
export const WARN = { /** When the next burst near them is, by the same clock as `life.time`; who set it. */ at: -1e9, x: 0, y: 0, z: 0 };
interface G { bronze: Rgb; patina: Rgb; tall: number; flare: number; neck: number; face: Rgb; iris: Rgb; rim: number; bands: number; crest: number }
const LEG = 1, NK = 7, NN = 4, HD = NK + NN, CL = HD + 1, f = new Frame(t3(0, 0.55, 0).clone()), nk = points(NN), legs = new Legs(ring(3, 0.14, 0.5), ring(3, 0.24, 0.26), ring(3, 0.27, 0.02));
const plan: LifePlan<G> = {
  id: 'tocsin', role: 'small', native: true, homes: { toxic: 1, molten: 1 }, voice: 'tink', cell: 0.022,
  notes: ['Rings when the ground is about to go off. If they sit down, so should you, and further away.', 'Lives in a bell and is the clapper. Six seconds’ notice, and never wrong.', 'One of them is always on guard. They draw lots, by the sound of it.'],
  genes: (r, w) => ({ bronze: mixRgb(r.pick([[0.45, 0.25, 0.08], [0.3, 0.3, 0.32], [0.5, 0.36, 0.14]] as Rgb[]), w.coat.a, 0.15), patina: mixRgb(r.pick([[0.14, 0.4, 0.32], [0.5, 0.2, 0.08], [0.35, 0.42, 0.14]] as Rgb[]), w.rock, 0.15), tall: r.range(0.5, 0.68), flare: r.range(0.1, 0.2), neck: r.range(0.42, 0.66), face: mixRgb([0.6, 0.45, 0.35], w.coat.belly, 0.4), iris: mixRgb([0.95, 0.7, 0.1], w.glow, 0.25), rim: r.int(8, 16), bands: r.int(2, 4), crest: r.int(3, 6) }),
  form: (_g, _r, w) => ({ size: w.size(0.95, 1.4), group: [5, 9], often: 0.8, habitat: 'any', shy: 0, fast: 3, voice: 0.4, curious: true, young: true, most: [14, 34], bulk: { arche: 'dome', T: 0.4, hip: 0.3, wide: 0.25, deep: 0.3, shell: true }, temper: [['docile', 1]], hide: { kind: 'hide', strong: 0.4 } }),
  bones: (g) => [{ a: [0, 0.55, 0], b: [0, 0.9, 0], up: [0, 0, 1] }, ...legs.bones(), ...row(NN, (i) => [0, 0.3 + g.tall + (g.neck / NN) * i, 0], [0, 0, 1]), { a: [0, 0.3 + g.tall + g.neck, 0], b: [0, 0.3 + g.tall + g.neck, 0.15] }, { a: [0, 0.6, 0], b: [0, 0.3, 0], up: [0, 0, 1] }],
  build(c, g) {
    const top = 0.3 + g.tall, prof = (v: number) => 0.1 + 0.11 * Math.sqrt(v) + (0.03 + g.flare * 0.5) * v + g.flare * Math.pow(v, 5);
    for (const out of [1, 0]) c.sheet(26, 12, (u, v, o) => { const a = u * 6.2832, r = (prof(v) + (out ? 0.012 * Math.cos(a * g.rim) * Math.pow(v, 3) : -0.018)) * (out && Math.abs(((v * g.bands) % 1) - 0.5) < 0.09 ? 1.05 : 1); o.set(Math.sin(a) * r, lerp(top, 0.3, v) - (v < 0.05 ? 0.015 : 0), Math.cos(a) * r); }, 0, (u, v) => { const band = Math.abs(((v * g.bands) % 1) - 0.5) < 0.1, run = Math.sin(u * 50) * Math.sin(u * 23 + 1) > 0.25 && v > 0.25; return out ? { c: band ? scale(g.bronze, 1.5) : run ? g.patina : g.bronze, gloss: band ? 0.85 : 0.5, skin: 0.1, grain: 0.35 } : { c: scale(g.bronze, 0.3) }; }, true);
    c.tube(0, Array.from({ length: 13 }, (_, i): P3 => { const a = (i / 12) * 6.2832; return [Math.sin(a) * 0.1, top, Math.cos(a) * 0.1]; }), 0.022, { sides: 5, sub: 1, c: scale(g.bronze, 1.4), gloss: 0.8 });
    for (let i = 0; i < 3; i++) { const b = LEG + i * 2, p = legs.foot[i]!; c.tube([b, b + 1], [legs.hip[i]!, legs.knee[i]!, [p[0], 0.05, p[2]]], [0.05, 0.035, 0.028], { sides: 7, sub: 4, c: g.face, skin: 0.5 }); for (let j = -1; j < 2; j++) { const a = Math.atan2(p[0], p[2]) + j * 0.6; c.ball(b + 1, [p[0] + Math.sin(a) * 0.055, 0.018, p[2] + Math.cos(a) * 0.055], [0.03, 0.02, 0.035], { c: scale(g.face, 0.6) }, 6); } }
    c.tube([NK, NK + 1, NK + 2, NK + 3], Array.from({ length: NN + 1 }, (_, i): P3 => [0, top - (i ? 0 : 0.1) + (g.neck / NN) * i, 0]), [0.07, 0.055, 0.046, 0.044, 0.05], { sides: 9, sub: 4, ribs: 0.12, c: g.face, skin: 0.6 }); const h = top + g.neck; c.egg(HD, [0, h + 0.03, 0.03], [0.075, 0.068, 0.1], { c: g.face, skin: 0.5, k: 0.03 }); c.cone(HD, [0, h + 0.015, 0.11], [0, h - 0.01, 0.2], 0.03, 0.005, { c: [0.15, 0.1, 0.06], gloss: 0.5 }, 6);
    c.both((s) => { c.eye(HD, [s * 0.058, h + 0.055, 0.065], 0.032, [s * 0.75, 0.2, 0.7], g.iris); }); for (let i = 0; i < g.crest; i++) { const t = (i / Math.max(1, g.crest - 1) - 0.5) * 1.2; c.leaf(HD, [0, h + 0.085, 0.02], [Math.sin(t), 1, -0.5], [0, 0.4, 1], 0.15, 0.03, { c: g.patina, thin: 0.5 }); }
    c.tube(CL, [[0, 0.62, 0], [0, 0.4, 0]], 0.012, { c: scale(g.face, 0.6), sides: 5, sub: 1 }); c.ball(CL, [0, 0.35, 0], 0.055, { c: scale(g.bronze, 1.3), gloss: 0.8 }, 9);
  },
  steer({ w, h, S, life, dt }) {
    const t = life.time.value, left = WARN.at - t, near = Math.hypot(WARN.x - w.p.x, WARN.y - w.p.y, WARN.z - w.p.z) < 130, off = near && left < 6 && left > -7, ring = off && left > 1.6; w.tCrouch = 0; if (h.mood === 'flee' && !off && h.wrath <= 0) h.mood = 'graze';
    if (off) { w.want = 0; w.tGraze = 0; h.until = Math.max(h.until, 2); S.n[60] = ring ? 1 : 2; if (ring) { S.n[61] = (S.n[61] ?? S.ph * 0.5) - dt; if (S.n[61] < 0) { S.n[61] = 0.62 + 0.1 * S.ph; S.n[62] = 1; S.say('bell2'); } } else if (S.n[63] !== 1) { S.n[63] = 1; S.say('clap'); S.falls++; S.heavy = 0.4; } return; } S.n[60] = 0; S.n[63] = 0;
    // Somebody has to keep a look out. It is whoever's turn it is.
    const L = h.list, duty = L[Math.floor(t / 23 + h.o.x) % L.length] === w; S.n[64] = duty ? 1 : 0; if (duty && h.mood !== 'flee') { w.want = 0; w.tGraze = 0; w.tYaw = 1.1 * Math.sin(t * 0.5 + S.ph * 9); w.tUp = 1; }
  },
  pose(P, S, g) {
    const F = (S.feet ??= new Feet(legs.home, { step: 0.3, lift: 0.09, time: 0.34, groups: [0, 1, 2], slack: 0.35 })), at = F.step(S), L = F.plane(lie), st = S.n[60] ?? 0, shut = S.spring(0, st === 2 || S.low > 0.7 ? 1 : S.mood === 'afraid' || S.flinch > 0.3 ? 0.6 : 0, 2.2, 0.5), ring = S.n[62] = Math.max(0, (S.n[62] ?? 0) - S.dt * 2.4), sw = st === 1 ? Math.sin(S.t * 10 + S.ph) * (0.16 + 0.1 * ring) : 0, y = L.y + 0.55 - 0.3 * clamp(shut, 0, 1.1);
    f.set(t3(0, lerp(y, 0.2, S.limp), 0), turn(-L.ahead * 0.5 * (1 - shut) + 0.12 * S.down, 0, S.spring(1, sw + S.spin * 0.07 + (F.air[1]! - F.air[2]!) * 0.1, 2.4, 0.3) + S.limp * 1.35)); P.hang(0, f); for (let i = 0; i < 3; i++) at[i]!.lerp(t3(legs.hip[i]![0] * 0.9, L.y + 0.03, legs.hip[i]![2] * 0.9), clamp(shut, 0, 1)); legs.pose(P, LEG, f, at, 0.03, 1);
    const duty = S.ease(2, S.n[64] === 1 || S.tame ? 1 : 0, 2), out = clamp((0.62 + 0.38 * duty + 0.15 * S.up - 0.1 * S.down) * (1 - clamp(shut, 0, 1) * 0.97), 0.03, 1.15) * (1 - 0.5 * S.limp), seg = (g.neck / NN) * out, look = S.ease(3, clamp(S.look, -1.1, 1.1), 3.5), b = S.ease(4, S.down * 0.55 * (1 - shut) - 0.06 * duty, 2); nk[0]!.copy(f.at(0, 0.3 + g.tall - 0.07, 0)); let a = 0; for (let i = 1; i <= NN; i++) { a += b + 0.05 * Math.sin(S.t * 1.1 + i + S.ph * 9) * (1 - duty * 0.6); nk[i]!.copy(nk[i - 1]!).add(f.dir(Math.sin(look) * Math.sin(a) * seg, Math.cos(a) * seg, Math.sin(a) * seg * (i < 3 ? 1 : 1))); } P.string(NK, nk, NN, f.dir(0, 0, 1)); P.put(HD, nk[NN]!, turn(b * 1.5 - 0.1 * duty, look, sw * -0.6), lerp(1, 0.9, clamp(shut, 0, 1)));
    const cw = S.spring(5, -sw * 2.4, 3.2, 0.12); P.seg(CL, f.at(0, 0.62, 0), f.at(Math.sin(cw) * 0.3, 0.62 - Math.cos(cw) * 0.3, 0), f.dir(0, 0, 1)); void smoothstep;
  },
  hits: (g) => [[HD, [0, 0.33 + g.tall + g.neck, 0.03], 0.11, 1.6], [0, [0, 0.55, 0], 0.26, 0.5]], solid: (_S, _g, put) => put(0, 0, 0.25), tall: () => 1,
};
export default plan;

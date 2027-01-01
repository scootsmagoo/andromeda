import { mixRgb, type Rgb } from '../../core/math';
import type { P3 } from '../life-mesh';
import type { LifePlan } from './kit/plan';
import { Legs, scale } from './kit/bits';
import { Feet, Frame, clamp, lerp, lie, smoothstep, t3, turn } from './kit/pose';

/**
 * With no air to hear by it listens to the ground. There is an ear underneath, as wide as a cartwheel, that it lays flat on the rock; and two
 * sticks in front, to ask with. It knocks three times and waits for what comes back. If what comes back is you, knocking, it is beside itself.
 */
export interface Knocks { /** When it last began to knock, and how many times; seconds it has left to be pleased. */ at: number; n: number; joy: number; /** Where it goes next, map metres, and what it is up to: 0 itself, 1 leading, 2 digging, 3 done. */ x: number; z: number; go: 0 | 1 | 2 | 3; t: number }
interface G { shell: Rgb; ear: Rgb; stick: Rgb; iris: Rgb; spots: number; len: number; dome: number; fringe: number }
const LEG = 1, ARM = 9, EAR = 13, EY = 14, f = new Frame(t3(0, 0.42, 0).clone());
const legs = new Legs([[0.24, 0.42, 0.16], [-0.24, 0.42, 0.16], [0.24, 0.42, -0.26], [-0.24, 0.42, -0.26]], [[0.5, 0.56, 0.22], [-0.5, 0.56, 0.22], [0.48, 0.56, -0.36], [-0.48, 0.56, -0.36]], [[0.62, 0.02, 0.28], [-0.62, 0.02, 0.28], [0.58, 0.02, -0.46], [-0.58, 0.02, -0.46]]);
const plan: LifePlan<G> = {
  id: 'sounder', role: 'small', native: true, homes: { barren: 1 }, voice: 'rap3', cell: 0.024,
  notes: ['Hears through its stomach. Knocks on the ground and waits for an answer.', 'Knock back. It has been asking for a very long time.', 'Knows where there are hollows, and what is in them.'],
  genes: (r, w) => ({ shell: mixRgb(r.pick([[0.5, 0.2, 0.12], [0.12, 0.14, 0.26], [0.5, 0.36, 0.1], [0.1, 0.3, 0.27]] as Rgb[]), w.rock, 0.15), ear: mixRgb([0.75, 0.55, 0.45], w.glow, 0.15), stick: [0.72, 0.7, 0.66], iris: mixRgb([0.95, 0.85, 0.5], w.glow, 0.3), spots: r.int(5, 9), len: r.range(0.5, 0.68), dome: r.range(0.16, 0.26), fringe: r.int(12, 20) }),
  form: (_g, _r, w) => ({ size: Math.min(1.9, w.size(0.9, 1.35)), group: [3, 6], often: 0.75, habitat: 'any', shy: 0, fast: 3, voice: 0.3, young: true, most: [10, 28], bulk: { arche: 'dome', T: 0.8, hip: 0.4, wide: 0.3, deep: 0.18, shell: true }, temper: [['docile', 1]], hide: { kind: 'scale', fine: 1.2, strong: 0.5 } }),
  bones: (g) => [{ a: [0, 0.42, 0], b: [0, 0.42, 0.3] }, ...legs.bones(), ...[1, -1].flatMap((s) => [{ a: [s * 0.14, 0.44, 0.34] as P3, b: [s * 0.2, 0.44 + g.len * 0.6, 0.55] as P3, up: [0, 0, -1] as P3 }, { a: [s * 0.2, 0.44 + g.len * 0.6, 0.55] as P3, b: [s * 0.16, 0.06, 0.78] as P3, up: [0, 0, -1] as P3 }]), { a: [0, 0.38, -0.02], b: [0, 0.2, -0.02], up: [0, 0, 1] }, { a: [0, 0.5, 0.34], b: [0, 0.6, 0.42], up: [0, 0, -1] }],
  build(c, g) {
    // A shell like a tea tray, an ear like a drum, and not much room between.
    for (const t of [1, 0]) c.sheet(32, 9, (u, v, o) => { const a = u * 6.2832, r = 0.01 + v, e = 1 + 0.03 * Math.cos(a * g.fringe) * v * v; o.set(Math.sin(a) * r * 0.4 * e, 0.46 + g.dome * (1 - r * r) - (t ? 0 : 0.03) - 0.03 * r * r * r, Math.cos(a) * r * 0.48 * e); }, 0, (u, v) => { const a = u * 6.2832, k = Math.abs(Math.cos(a * g.spots * 0.5)) < 0.16; return t ? { c: v > 0.9 ? scale(g.shell, 1.6) : k || Math.abs(v - 0.55) < 0.06 ? mixRgb(scale(g.shell, 1.9), [0.8, 0.76, 0.66], 0.5) : g.shell, skin: 0.5, gloss: 0.4, grain: 0.4, glow: 0 } : { c: scale(g.shell, 0.45) }; }, true); for (let i = 0; i < g.spots; i++) { const a = (i / g.spots) * 6.2832; c.ball(0, [Math.sin(a) * 0.23, 0.465 + g.dome * 0.64, Math.cos(a) * 0.28], [0.022, 0.012, 0.022], { c: g.iris, glow: 1.3 }, 7); } c.egg(0, [0, 0.42, 0], [0.27, 0.07, 0.33], { c: scale(g.shell, 0.9), skin: 0.4, k: 0.05 });
    c.sheet(26, 6, (u, v, o) => { const a = u * 6.2832, r = v * 0.33 * (1 + 0.025 * Math.cos(a * 12) * v); o.set(Math.sin(a) * r, 0.2 + 0.03 * Math.cos(v * 14) * (1 - v) + 0.1 * Math.pow(1 - v, 3), -0.02 + Math.cos(a) * r); }, EAR, (_u, v) => ({ c: mixRgb(g.ear, scale(g.ear, 0.5), Math.abs(Math.sin(v * 11))), thin: 0.8, gloss: 0.4, glow: 0.05 }), true); c.tube(EAR, [[0, 0.42, -0.02], [0, 0.26, -0.02]], [0.08, 0.05], { c: g.ear, sides: 8, sub: 2, ribs: 0.15 });
    for (let i = 0; i < 4; i++) { const b = LEG + i * 2, p = legs.foot[i]!; c.tube([b, b + 1], [legs.hip[i]!, legs.knee[i]!, p], [0.045, 0.032, 0.018], { c: scale(g.shell, 0.85), sides: 7, sub: 4, skin: 0.4, ribs: 0.1 }); c.ball(b + 1, [p[0], 0.018, p[2]], [0.04, 0.018, 0.04], { c: g.stick }, 7); }
    c.both((s, i) => { const b = ARM + i * 2, e: P3 = [s * 0.2, 0.44 + g.len * 0.6, 0.55]; c.tube([b, b + 1], [[s * 0.14, 0.44, 0.34], e, [s * 0.16, 0.1, 0.77]], [0.045, 0.032, 0.022], { c: scale(g.shell, 0.9), sides: 7, sub: 4, skin: 0.4 }); c.ball(b + 1, [s * 0.16, 0.075, 0.78], [0.052, 0.075, 0.052], { c: g.stick, gloss: 0.5 }, 9); c.tube(EY, [[s * 0.03, 0.5, 0.36], [s * 0.07, 0.6, 0.42]], [0.025, 0.02], { c: scale(g.shell, 1.1), sides: 6, sub: 2 }); c.eye(EY, [s * 0.075, 0.63, 0.44], 0.045, [s * 0.35, 0.15, 1], g.iris); });
  },
  begin(S) { S.kept = { at: -99, n: 3, joy: 0, x: 0, z: 0, go: 0, t: 0 } satisfies Knocks; },
  steer({ w, h, S, life, dt, seek, walk, pd }) {
    const k = S.kept as Knocks, t = life.time.value; w.tGraze = w.tCrouch = 0; k.joy = Math.max(0, k.joy - dt); if (h.mood === 'flee' && h.wrath <= 0) h.mood = 'graze'; if (h.mood === 'flee') return;
    if (k.go === 1) { h.until = Math.max(h.until, 3); const d = seek(k.x, k.z, 1.2, pd > 28 ? 0 : walk * 2); if (pd > 28) w.want = 0; if (d < 2) { k.go = 2; k.t = 5; } return; } if (k.go === 2) { w.want = 0; k.t -= dt; if (w.d < 90 && Math.sin(t * 6) > 0) life.dust(w.p, 0.4); if (t - k.at > 0.9) { k.at = t; k.n = 2; S.say('rap2'); } if (k.t < 0) { k.go = 3; k.t = 30; } return; } if (k.go === 3) { w.want = 0; if ((k.t -= dt) < 0) k.go = 0; return; }
    if (t - k.at < 6) { w.want = 0; return; } if (w.want < walk * 0.2 && Math.sin(t * 0.21 + S.ph * 50) > 0.86 && t - k.at > 14) { k.at = t; k.n = 3; S.say('rap3'); w.want = 0; } if (pd < 7 && life.player.speed < 1.5) w.want = 0;
  },
  pose(P, S) {
    const k = S.kept as Knocks, F = (S.feet ??= new Feet(legs.home, { step: 0.42, lift: 0.12, time: 0.4, groups: [0, 1, 1, 0], slack: 0.3 })), at = F.step(S), L = F.plane(lie), q = (S.t - k.at) / 0.46, knock = q >= 0 && q < k.n ? 1 : 0, hear = S.ease(0, (q > k.n && q < k.n + 9) || k.go === 2 ? 1 : S.v < 0.1 && !S.tame ? 0.45 : 0, 2), joy = S.ease(1, k.joy > 0 ? 1 : 0, 4), sit = Math.max(hear * 0.34, S.low * 0.45, S.limp * 0.7), hop = joy * 0.16 * Math.abs(Math.sin(S.t * 5));
    f.set(t3(0, (L.y + 0.42) * (1 - sit) + 0.13 * sit + hop, 0), turn(-L.ahead * 0.8 + 0.08 * knock - S.up * 0.08, 0.25 * joy * Math.sin(S.t * 5), S.spring(2, S.spin * 0.08, 1, 0.4) - L.left * 0.8 + S.limp * 0.9)); P.hang(0, f); for (const p of at) p.y += hop * 0.9; legs.pose(P, LEG, f, at, 0.02, 1);
    const ear = S.ease(3, hear, 3), e = f.at(0, 0.37, -0.02), down = t3(e.x, lerp(e.y - 0.13, L.y + 0.015 + hop, clamp(ear * 1.4, 0, 1)), e.z); P.put(EAR, down, turn(-L.ahead * ear, 0, -L.left * ear), lerp(0.72, 1.08 + 0.03 * Math.sin(S.t * 6) * ear, ear));
    for (const i of [0, 1]) { const s = i ? -1 : 1, ph = q - Math.floor(q), mine = Math.floor(q) % 2 === i || k.n === 2, up = knock && mine ? (ph < 0.72 ? smoothstep(0, 0.6, ph) : 1 - smoothstep(0.72, 0.86, ph)) : joy * (0.5 + 0.5 * Math.sin(S.t * 10 + i * 3)), A = f.at(s * 0.14, 0.44, 0.34), B = t3(s * 0.17, L.y + lerp(0.08, 0.7, up) + S.v * 0.06, 0.74 - 0.12 * up + L.ahead * 0.3); P.reach(ARM + i * 2, ARM + i * 2 + 1, A, B, t3(s * 0.2, 1, -0.2)); }
    const look = S.ease(4, clamp(S.look, -1, 1), 3); P.put(EY, f.at(0, 0.5 - 0.1 * ear * 0.5, 0.34), turn(0.1 * Math.sin(S.t * 1.1 + S.ph) + 0.4 * ear - 0.3 * S.up, look, 0), 1); S.glow = 0.5 + 1.2 * (knock && q - Math.floor(q) > 0.72 ? 1 : 0) + joy;
  },
  hits: () => [[0, [0, 0.5, 0.05], 0.34], [EY, [0, 0.62, 0.43], 0.1, 1.6]], solid: (_S, _g, put) => put(0, 0, 0.34), tall: () => 0.68,
  saddle: (g) => ({ bone: 0, at: [0, 0.46 + ((g as G | null)?.dome ?? 0.2), -0.04], half: 0.17, nose: 0.7, brow: 0.6, deep: 0.12, speed: 1.2 }),
};
export default plan;

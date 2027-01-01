import { mixRgb, type Rgb } from '../../core/math';
import type { LifePlan } from './kit/plan';
import { scale, windAt } from './kit/bits';
import { Frame, clamp, damp, lerp, smoothstep, t3, turn } from './kit/pose';

/**
 * One of them would be dead by morning. Thirty of them are a stove. They stand with their backs out, and whoever is on the windward side
 * shuffles round to the lee, and whoever is in the lee is let in, and everybody gets the middle for the same length of time. So do you.
 */
interface G { tall: number; cloak: Rgb; lining: Rgb; face: Rgb; beak: number; crest: number; chick: number; iris: Rgb; rows: number }
interface K { slot: number; a: number; walk: number }
const BODY = 0, HEAD = 1, FT = 2, AL = 4, CH = 6, f = new Frame(t3(0, 0.1, 0).clone()), hd = new Frame(t3(0, 0.95, 0).clone());
/** Rings of 1, 6, 12 and 18: how far from the middle, in body widths, and round. */
const slot = (i: number): [number, number, number] => { let r = 0, n = 1; while (i >= n) { i -= n; r++; n = r * 6; } return [r, i, n]; };
const plan: LifePlan<G> = {
  id: 'huddler', role: 'herd', native: true, homes: { ice: 1 }, voice: 'murmur', cell: 0.026,
  notes: ['Stands in a crowd and takes turns on the outside. The middle is warm, and there is a queue for it.', 'Will make room. Stand still near them and see.', 'Nobody is in charge. It has worked for a million years.'],
  genes: (r, w) => ({ tall: r.range(0.92, 1.2), cloak: mixRgb(r.pick([[0.1, 0.12, 0.16], [0.2, 0.13, 0.1], [0.16, 0.18, 0.14], [0.26, 0.24, 0.24]] as Rgb[]), w.coat.a, 0.2), lining: mixRgb([0.75, 0.72, 0.66], w.coat.belly, 0.2), face: r.pick([[0.8, 0.42, 0.06], [0.62, 0.12, 0.1], [0.15, 0.45, 0.6], [0.72, 0.62, 0.15]] as Rgb[]), beak: r.range(0.08, 0.2), crest: r.int(0, 2), chick: r.range(0.34, 0.42), iris: [0.35, 0.2, 0.08], rows: r.int(5, 7) }),
  form: (_g, _r, w) => ({ size: w.size(1.05, 1.5), group: [16, 30], often: 0.55, habitat: 'any', shy: 0, fast: 2.2, voice: 0.6, most: [20, 46], bulk: { arche: 'biped', T: 0.34, hip: 0.5, wide: 0.2, deep: 0.3 }, temper: [['docile', 1]], hide: { kind: 'fur', fine: 1.5, strong: 0.25 } }),
  bones: () => [{ a: [0, 0.1, 0], b: [0, 0.7, 0], up: [0, 0, 1] }, { a: [0, 0.82, 0.02], b: [0, 0.98, 0.04], up: [0, 0, 1] }, { a: [0.085, 0.05, 0.03], b: [0.085, 0.02, 0.15] }, { a: [-0.085, 0.05, 0.03], b: [-0.085, 0.02, 0.15] }, { a: [0.17, 0.72, 0], b: [0.24, 0.3, 0.02], up: [0, 0, 1] }, { a: [-0.17, 0.72, 0], b: [-0.24, 0.3, 0.02], up: [0, 0, 1] }, { a: [0, 0.08, 0.17], b: [0, 0.3, 0.17], up: [0, 0, 1] }],
  build(c, g) {
    c.egg(BODY, [0, 0.4, 0], [0.215, 0.34, 0.205], { c: g.cloak, skin: 0.35, k: 0.08 }).egg(BODY, [0, 0.72, 0.01], [0.135, 0.17, 0.13], { c: g.cloak, skin: 0.35, k: 0.1 }).egg(BODY, [0, 0.36, 0.075], [0.15, 0.28, 0.155], { c: g.lining, skin: 0, k: 0.05 });
    c.egg(HEAD, [0, 0.96, 0.03], [0.105, 0.1, 0.11], { c: g.cloak, skin: 0.2, k: 0.05 }); c.egg(HEAD, [0, 0.95, 0.07], [0.082, 0.075, 0.085], { c: g.face, k: 0.02, gloss: 0.3 }); c.cone(HEAD, [0, 0.94, 0.13], [0, 0.915, 0.14 + g.beak], 0.03, 0.004, { c: scale(g.face, 0.4), gloss: 0.5 }, 7);
    c.both((s, i) => { c.eye(HEAD, [s * 0.062, 0.985, 0.122], 0.019, [s * 0.5, 0.1, 1], g.iris); c.ball(FT + i, [s * 0.085, 0.03, 0.08], [0.055, 0.03, 0.095], { c: scale(g.face, 0.55), gloss: 0.3 }, 8);
      c.sheet(5, 6, (u, v, o) => { const w = 0.16 * Math.sin(Math.PI * (0.16 + 0.78 * v)); o.set(s * (0.15 + 0.085 * v + 0.02 * Math.sin(u * 3.1)), 0.76 - 0.5 * v, (u - 0.5) * w + 0.01); }, AL + i, (_u, v) => ({ c: v > 0.9 ? g.face : g.cloak, skin: 0.3 }));
      if (g.crest) for (let j = 0; j < 3; j++) c.leaf(HEAD, [s * 0.05, 1.03, 0.04 - j * 0.02], [s * (0.5 + j * 0.3), 0.6, -0.8], [0, 1, 0.5], 0.13 + 0.05 * g.crest, 0.022, { c: g.face, thin: 0.5 }); });
    // A cloak in tiers, like a roof, and it does the same work.
    for (let r = 0; r < g.rows; r++) { const y = 0.7 - r * (0.52 / (g.rows - 1)), R = 0.145 + 0.075 * Math.sin(Math.min(1, r / (g.rows - 1) * 0.9 + 0.1) * 1.9), n = c.far ? 7 : 13; for (let i = 0; i < n; i++) { const a = Math.PI + ((i - (n - 1) / 2) / n) * 4.5 + (r % 2) * 0.17; c.leaf(BODY, [Math.sin(a) * R, y, Math.cos(a) * R], [Math.sin(a) * 0.34, -1, Math.cos(a) * 0.34], [Math.sin(a), 0.25, Math.cos(a)], 0.15, 0.12, { c: r === g.rows - 1 ? mixRgb(g.cloak, g.lining, 0.5) : mixRgb(g.cloak, [0.5, 0.52, 0.56], 0.06 * r), skin: 0.2, fat: 0.68 }); } }
    // Somebody small, standing on somebody's feet, under the flap.
    const k = g.chick; c.egg(CH, [0, 0.08 + 0.3 * k, 0.19], [0.16 * k + 0.02, 0.3 * k, 0.15 * k + 0.02], { c: [0.6, 0.6, 0.6], skin: 0, k: 0.03 }).egg(CH, [0, 0.08 + 0.62 * k, 0.215], [0.066, 0.06, 0.06], { c: [0.7, 0.69, 0.66], skin: 0, k: 0.02 }); c.cone(CH, [0, 0.075 + 0.62 * k, 0.265], [0, 0.07 + 0.62 * k, 0.3], 0.014, 0.003, { c: [0.1, 0.1, 0.1] }, 5); c.both((s) => c.ball(CH, [s * 0.03, 0.095 + 0.62 * k, 0.262], 0.011, { c: [0.02, 0.02, 0.02], gloss: 1 }, 6));
  },
  begin(S) { S.kept = { slot: -1, a: 0, walk: 0 } satisfies K; },
  think(h, life, dt) {
    // The ring turns away from the wind: now and then somebody from outside changes places with somebody from further in.
    const L = h.list, n = L.length; if (n < 3) return; const any = h as unknown as { turn?: number }; any.turn = (any.turn ?? 0) + dt; if (any.turn > 2.4) { any.turn = 0; const i = Math.min(n - 1, Math.floor(n * (0.5 + 0.5 * ((life.time.value * 0.377) % 1)))), j = Math.floor(n * 0.5 * ((life.time.value * 0.619) % 1)); const q = L[i]!; L[i] = L[j]!; L[j] = q; }
  },
  steer({ w, h, S, px, pz, pd, life, walk }) {
    const L = h.list, n = L.length, t = life.time.value, cold = S.sun.y < 0.3 || Math.sin(t * 0.021 + h.o.x) > 0.1, a0 = windAt(t), still = life.player.speed < 0.7 && pd < 10; w.tGraze = 0; w.tCrouch = 0; if (h.mood === 'flee' && h.wrath <= 0) h.mood = 'graze'; if (h.mood === 'flee') return;
    const any = h as unknown as { hx?: number; hz?: number; stood?: number }; any.hx ??= h.cx; any.hz ??= h.cz; if (L[0] === w) { const X = px + w.x, Z = pz + w.z, d = Math.hypot(X - any.hx, Z - any.hz); any.stood = still && d < 9 ? (any.stood ?? 0) + 0.05 : 0; const go = any.stood > 1.2 ? 0.12 : 0; any.hx += (X - any.hx) * go * 0.3 + Math.sin(a0) * 0.002; any.hz += (Z - any.hz) * go * 0.3 + Math.cos(a0) * 0.002; if (!cold) { any.hx += (h.gx - any.hx) * 0.01; any.hz += (h.gz - any.hz) * 0.01; } }
    const i = L.indexOf(w), you = (any.stood ?? 0) > 1.2 ? 1 : 0, [r, j, m] = slot(i + you), sp = w.s * 0.46;
    if (cold) { const a = (j / m) * 6.2832 + t * 0.045 * (r % 2 ? 1 : -1) + r * 0.3, R = r * sp * 1.04, x = any.hx + Math.sin(a) * R - w.x, z = any.hz + Math.cos(a) * R - w.z, l = Math.hypot(x, z) || 1; w.dx = x / l; w.dz = z / l; w.want = l > 0.16 ? clamp(l * 1.3, 0.12, walk * (l > 6 ? 2 : 1)) : 0; w.tUp = -0.4; w.tYaw = 0; if (l < 0.16) { const k = Math.atan2(any.hx - w.x, any.hz - w.z); let d = k - w.head; d = ((d + Math.PI) % 6.2832 + 6.2832) % 6.2832 - Math.PI; if (r) w.head += clamp(d, -0.12, 0.12); } void n; }
    else if (i) { const b = L[i - 1]!, x = b.x - Math.sin(b.head) * w.s * 0.8 - w.x, z = b.z - Math.cos(b.head) * w.s * 0.8 - w.z, l = Math.hypot(x, z) || 1; w.dx = x / l; w.dz = z / l; w.want = l > 0.35 ? clamp(l * 0.8, 0, walk * 1.6) : 0; }
  },
  pose(P, S, g) {
    const go = clamp(S.v / S.walk, 0, 1.5), ph = (S.n[40] = ((S.n[40] ?? S.ph * 9) + S.dt * (S.v / S.s) * 11) % 6283), w = Math.sin(ph) * Math.min(1, go * 2), cold = S.ease(0, S.sun.y < 0.3 && go < 0.2 ? 1 : 0, 0.8), y = S.ease(1, clamp(S.rise(0, S.x, S.z, 9), -0.3, 0.3), 5), lie = S.limp, shiver = cold * 0.004 * Math.sin(S.t * 43 + S.ph * 90) * (Math.sin(S.t * 0.9 + S.ph * 20) > 0.3 ? 1 : 0), slide = S.mood === 'afraid' ? S.ease(5, smoothstep(1.4, 2, go), 3) : S.ease(5, 0, 3), T = g.tall;
    // From foot to foot; and when there is a hurry, on the belly.
    f.set(t3(0.035 * w + shiver, y + lerp(lerp(0.1, 0.07, cold) + 0.012 * Math.abs(Math.cos(ph)) * Math.min(1, go), 0.16, slide), 0), turn(0.06 * go + 0.1 * S.down + slide * 1.35 + lie * 0.2, 0, 0.17 * w + lie * 1.3)); P.put(BODY, f.p, f.q, 1, T * (1 - 0.06 * cold));
    const look = S.ease(2, clamp(S.look, -1, 1) * (1 - cold * 0.7), 3), tuck = cold * 0.55 * (S.pd < 4 && S.look !== 0 ? 0.3 : 1), cry = S.n[41] = Math.max(0, (S.n[41] ?? 0) - S.dt); void cry; hd.set(f.at(0, 0.1 + (0.72 + 0.008 * Math.sin(S.t * 1.7 + S.ph * 9)) * T - 0.03 * cold, 0.02 + 0.03 * tuck), turn(tuck - 0.25 * S.up * (1 - cold) + slide * 0.3 + lie * 0.2, look, 0.08 * Math.sin(S.t * 0.6 + S.ph * 30) + 0.17 * w - lie)); P.put(HEAD, hd.p, hd.q);
    for (const i of [0, 1]) { const s = i ? -1 : 1, k = Math.max(0, s * Math.sin(ph + 0.6)) * Math.min(1, go * 2) * (1 - slide), x = s * 0.085 * (1 - 0.3 * lie); P.put(FT + i, t3(x, y + 0.05 + 0.05 * k, 0.03 + 0.05 * Math.cos(ph) * s * Math.min(1, go) - 0.25 * slide), turn(-0.3 * k + slide * 1.5, s * 0.25, 0)); const out = 0.12 + 0.25 * Math.abs(w) * go + S.flinch * 0.7 + slide * 0.5 + lie * 0.6; P.seg(AL + i, f.at(s * 0.17, 0.1 + 0.6 * T, 0), f.at(s * (0.19 + Math.sin(out) * 0.4), 0.1 + 0.6 * T - Math.cos(out) * 0.42, 0.02), f.dir(0, 0, 1)); }
    // One in three has a passenger.
    if (S.ph < 0.34 && !lie) { const peep = S.ease(3, S.pd < 5 || Math.sin(S.t * 0.4 + S.ph * 50) > 0.5 ? 1 : 0.35, 2); P.put(CH, f.at(0, 0.07, 0.17 + 0.04 * peep), turn(0.05, 0.3 * Math.sin(S.t * 1.1 + S.ph * 9) * peep, 0.1 * w), lerp(0.78, 1, peep)); } else P.gone(CH, f.p); void damp;
  },
  hits: () => [[HEAD, [0, 0.96, 0.05], 0.12, 1.5], [BODY, [0, 0.45, 0], 0.24]], solid: (_S, _g, put) => put(0, 0, 0.13), tall: () => 1.05,
};
export default plan;

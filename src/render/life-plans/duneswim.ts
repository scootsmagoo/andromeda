import { mixRgb, type Rgb } from '../../core/math';
import type { LifePlan } from './kit/plan';
import { row, scale } from './kit/bits';
import { Frame, clamp, damp, lerp, points, smoothstep, t3, turn } from './kit/pose';

/**
 * Sand is water to somebody with enough patience and the right skin. All there is to see is a fin, cutting a line across the dune, and then
 * nine metres of animal, in the air, with the sand running off it. They come and swim beside anything that goes fast.
 */
interface G { fin: number; rake: number; beak: number; stripe: Rgb; belly: Rgb; iris: Rgb; fluke: number; spots: number; fat: number }
interface K { go: number; t: number; T: number; H: number; rest: number; d: number; wake: number; out: boolean; side: number }
const N = 7, Z0 = 0.62, STEP = 0.21, FL = N, FR = N + 1, FIN = N + 2, spine = points(N), f = new Frame(t3(0, 0, 0).clone()), zAt = (i: number) => Z0 - STEP * i;
const plan: LifePlan<G> = {
  id: 'duneswim', role: 'big', native: true, homes: { desert: 1 }, voice: 'dune', cell: 0.026,
  notes: ['Swims in sand as others do in water. Comes up for air and to show off.', 'Runs beside anything faster than a walk. Has never lost a race and would like another.', 'The fin is the friendly part. So is the rest.'],
  genes: (r, w) => ({ fin: r.range(0.22, 0.38), rake: r.range(0.1, 0.3), beak: r.range(0.12, 0.26), stripe: mixRgb(w.coat.b, [0.16, 0.07, 0.035], 0.6), belly: mixRgb(w.sand, [0.75, 0.66, 0.5], 0.6), iris: mixRgb(w.glow, [0.9, 0.55, 0.1], 0.6), fluke: r.range(0.26, 0.4), spots: r.int(3, 7), fat: r.range(0.9, 1.15) }),
  form: (_g, _r, w) => ({ size: w.size(3.6, 5.4), group: [3, 6], often: 0.6, shy: 0, fast: 6, habitat: 'open', hours: 'any', voice: 0.3, young: true, most: [8, 20], bulk: { arche: 'sprawler', T: 1, hip: 0.3, wide: 0.16, deep: 0.16 }, temper: [['docile', 1]], hide: { kind: 'hide', fine: 0.9, coat: { ...w.coat, a: mixRgb(w.coat.a, w.sand, 0.35) } } }),
  bones: (g) => [...row(N, (i) => [0, 0, zAt(i)]), { a: [0.11, -0.05, 0.3], b: [0.42, -0.08, 0.12] }, { a: [-0.11, -0.05, 0.3], b: [-0.42, -0.08, 0.12] }, { a: [0, 0.13, 0.08], b: [0, 0.13 + g.fin, -0.04 - g.rake], up: [0, 0, 1] }],
  build(c, g) {
    const r = [0.07, 0.135, 0.165, 0.16, 0.13, 0.085, 0.05, 0.03].map((q) => q * g.fat), dark = (x: number, y: number) => Math.abs(x) < 9 && y > 0;
    for (let i = 0; i < N; i++) c.limb([i, Math.min(N - 1, i + 1)], [0, 0, zAt(i)], [0, 0, zAt(i + 1)], r[i]!, r[i + 1]!, { k: 0.05, gloss: 0.55 }); void dark;
    c.egg(0, [0, -0.012, Z0 + 0.03], [0.07, 0.055, 0.1], { k: 0.06, gloss: 0.55 }).limb(0, [0, -0.02, Z0 + 0.06], [0, -0.03, Z0 + 0.08 + g.beak], 0.042, 0.016, { k: 0.05, c: g.stripe, skin: 0.3, gloss: 0.6 });
    // A ridge of plates to throw the sand aside, and the pale keel it all runs off by.
    for (let i = 0; i < 9; i++) { const z = 0.5 - i * 0.05, s = Math.min(N - 1, Math.floor((Z0 - z) / STEP)); c.leaf(s, [0, 0.13 * g.fat - Math.abs(i - 4) * 0.006, z], [0, 0.35, -1], [0, 1, 0.3], 0.085, 0.075, { c: scale(g.stripe, 1.1), gloss: 0.5, cup: 0.5, skin: 0.3 }); }
    for (let i = 0; i < 7; i++) c.both((s) => { const z = 0.34 - i * 0.12, q = Math.min(N - 1, Math.floor((Z0 - z) / STEP)), R = r[q]! * (i > 4 ? 0.75 : 1); c.leaf(q, [s * R * 0.93, -0.03, z], [0, -0.1, -1], [s, -0.25, 0], 0.12, 0.05, { c: i % 2 ? g.stripe : g.belly, gloss: 0.4, cup: 0.15 }); });
    for (let i = 0; i < g.spots; i++) c.both((s) => c.ball(1 + (i >> 1), [s * (0.115 + 0.02 * Math.sin(i)) * g.fat, 0.085, 0.36 - i * 0.085], 0.011, { c: [0.95, 0.85, 0.6], glow: 1.5, gloss: 0.8 }, 6));
    c.both((s, i) => {
      c.eye(0, [s * 0.066, 0.022, Z0 + 0.05], 0.019, [s, 0.25, 0.4], g.iris);
      c.sheet(5, 6, (u, v, o) => { const w = 0.17 * Math.pow(Math.sin(Math.PI * Math.min(0.98, 0.25 + v * 0.74)), 0.8) + 0.012; o.set(s * (0.1 + 0.36 * v), -0.05 - 0.04 * v * v, 0.34 - 0.24 * v + (0.5 - u) * w); }, [FL, FR][i]!, { gloss: 0.5, thin: 0.2 });
      c.sheet(5, 5, (u, v, o) => { const w = 0.11 * (1 - v) + 0.02; o.set(s * (0.01 + g.fluke * v), 0.004, zAt(N) + 0.05 - 0.16 * v * v + (0.5 - u) * w); }, N - 1, { gloss: 0.5, thin: 0.25, skin: 1 });
    });
    c.sheet(6, 7, (u, v, o) => { const w = 0.25 * (1 - v * v) + 0.03; o.set(0, 0.12 + g.fin * v, 0.06 - (g.rake + 0.02) * v + (0.5 - u) * w); }, FIN, (u, v) => ({ thin: 0.45 * v, gloss: 0.45, skin: 1, ...(v > 0.82 ? { c: g.stripe, skin: 0 } : {}), glow: Math.abs(u - 0.5) < 0.1 && v > 0.7 ? 0.5 : 0 }));
  },
  begin(S) { S.kept = { go: 0, t: -1, T: 1, H: 1, rest: 3 + S.ph * 16, d: 0, wake: 0, out: false, side: S.ph > 0.5 ? 1 : -1 } satisfies K; },
  march(h, life, dt, _g, of) {
    if (h.d > 320) return; const g = Math.max(2, life.body.def.gravity);
    for (const w of h.list) {
      if (!w.seen || w.fall) continue; const S = of(w), k = S.kept as K; if (w.rein) { k.t = -1; continue; } k.rest -= dt;
      if (k.t >= 0) { k.t += dt; if (k.t > k.T + 0.9) { k.t = -1; k.rest = 7 + 19 * ((S.ph * 7.7 + life.time.value * 0.17) % 1); } }
      else if (k.rest < 0 && w.v > 3.5 && life.mu > -0.2) { k.H = (1.1 + 0.9 * S.ph) * Math.min(1.4, 9 / g); k.T = 2 * Math.sqrt((2 * k.H * w.s * 0.8) / g); k.t = 0; }
      const out = k.t > 0.1 && k.t < k.T; if (out !== k.out) { k.out = out; if (w.d < 220) { for (let i = 0; i < 3; i++) life.dust(w.p, w.s * (0.55 + 0.2 * i)); } S.say(out ? 'burst' : 'splash'); S.heavy = out ? 0.3 : 1; S.falls++; }
      // The line the fin cuts.
      if (!out && w.v > 2 && w.d < 90 && (k.wake -= dt) < 0) { k.wake = 0.22 + w.d * 0.004; life.dust(w.p, w.s * 0.16); }
    }
  },
  steer({ w, h, S, life, walk, px, pz, pd }) {
    const k = S.kept as K, me = life.player, L = h.list, i = L.indexOf(w), lead = L[0]!; w.tCrouch = w.tGraze = w.tUp = 0; if (w.ge * w.ge + w.gn * w.gn > 0.5) return;
    // Something is moving. Anything that moves is a race.
    if (pd < 130 && me.speed > 3.2 && me.speed < 45 && h.mood !== 'flee') { const to = Math.atan2(px, pz), off = (4 + w.s * 0.8 + (i >> 1) * w.s) * (i % 2 ? 1 : -1), a = to, x = px + Math.cos(a) * off, z = pz - Math.sin(a) * off, l = Math.hypot(x, z) || 1; w.dx = x / l; w.dz = z / l; w.want = clamp(me.speed * (0.8 + l * 0.02), walk, Math.max(13, me.speed * 1.15)); h.bored = 20; if (k.rest > 6) k.rest = 1 + 5 * S.ph; return; }
    if (h.mood === 'flee') { w.want = walk * 5; return; }
    const t = life.time.value * 0.05 + h.o.x, doze = Math.sin(life.time.value * 0.019 + h.o.z) > 0.72; k.go = doze ? 0 : 1; if (doze) { w.want = 0; return; }
    const r = h.owner.size * 0.2 * (0.55 + 0.45 * Math.sin(t * 0.37)), gx = Math.sin(t) * r, gz = Math.cos(t) * r; if (i) { const s = Math.sin(lead.head), c = Math.cos(lead.head), b = Math.ceil(i / 2) * w.s * 0.9, q = (i % 2 ? 1 : -1) * Math.ceil(i / 2) * w.s * 0.75, x = lead.x - s * b + c * q - w.x, z = lead.z - c * b - s * q - w.z, l = Math.hypot(x, z) || 1, n = smoothstep(9, 2, l); w.dx = lerp(x / l, s, n); w.dz = lerp(z / l, c, n); w.want = clamp(lead.v + (x * s + z * c) * 0.4, 1, 13); }
    else { const x = gx - w.x, z = gz - w.z, l = Math.hypot(x, z) || 1; w.dx = x / l; w.dz = z / l; w.want = 7.5; }
  },
  pose(P, S, g) {
    const k = S.kept as K, v = Math.max(2.5 / S.s, S.v / S.s, 2.4 / k.T), still = S.ease(0, S.tame || S.limp > 0 ? 1 : clamp(1 - S.v / 2, 0, 1), 1.2), beat = (S.n[40] = ((S.n[40] ?? S.ph * 9) + S.dt * (1.2 + S.v * 0.55 + S.flinch * 5)) % 6283), amp = lerp(0.02 + 0.05 * clamp(S.v / 8, 0, 1), 0.004, still), base = lerp(-0.1 - 0.07 * Math.sin(S.t * 0.7 + S.ph * 20), S.tame ? 0.1 : -0.02, still), lo = S.limp, T = k.T;
    // Every part of it goes where the nose went: the same curve, a little later.
    const high = (z: number) => { let y = base + 0.05 * Math.sin(S.t * 1.1 + z * 2.2 + S.ph * 9) * (1 - still); if (k.t >= 0) { const u = (k.t + z / v) / T, near = clamp(1 - Math.max(0, -u, u - 1) * 2.2, 0, 1), arc = 4 * u * (1 - u), dip = smoothstep(0, 1, near); y = u > 0 && u < 1 ? Math.max(base - 0.3, (k.H + 0.35) * arc - 0.35) : lerp(y, base - 0.28, dip); } return lerp(y, 0.13, lo); };
    const hills = S.rise(0, S.x + Math.sin(S.head) * S.s * 0.6, S.z + Math.cos(S.head) * S.s * 0.6, 4) / 0.6, bend = S.ease(1, clamp(S.spin * 0.35, -0.6, 0.6), 3), tip = clamp(hills, -0.6, 0.6);
    for (let i = 0; i <= N; i++) { const z = zAt(i), q = z - 0.25; spine[i]!.set(-bend * q * q * Math.sign(q) * -0.6 + Math.sin(i * 1.1) * 0.05 * lo, high(z) + z * tip + Math.sin(beat - i * 0.75) * amp * (0.3 + i * 0.28), z); }
    const roll = S.ease(2, clamp(S.spin * 0.5, -0.7, 0.7) + (k.t > 0 && k.t < T ? k.side * 0.9 * Math.sin((k.t / T) * 3.1) : 0) + lo * 1.35, 4), up = t3(-Math.sin(roll), Math.cos(roll), 0); P.string(0, spine, N, up);
    f.p.copy(spine[2]!); const ry = Math.atan2(spine[1]!.x - spine[3]!.x, spine[1]!.z - spine[3]!.z), rx = -Math.atan2(spine[1]!.y - spine[3]!.y, 2 * STEP); f.q.copy(turn(rx, ry, roll)); f.rest.set(0, 0, zAt(2));
    const row0 = Math.sin(beat * 0.5) * 0.12, open = k.t > 0 && k.t < T ? 0.22 : 0; P.seg(FL, f.at(0.11, -0.05, 0.3), f.at(0.42, -0.08 + row0 + open, 0.12), f.dir(0, 1, 0)); P.seg(FR, f.at(-0.11, -0.05, 0.3), f.at(-0.42, -0.08 + row0 + open, 0.12), f.dir(0, 1, 0));
    const flop = S.spring(3, clamp(-S.spin * 0.12, -0.2, 0.2), 1.1, 0.3); P.seg(FIN, f.at(0, 0.11, 0.08), f.at(flop, 0.11 + g.fin, -0.04 - g.rake), f.dir(0, 0, 1)); void damp;
  },
  hits: () => [[0, [0, 0, Z0], 0.12, 1.5], [2, [0, 0, 0.15], 0.19], [4, [0, 0, -0.25], 0.16]],
  solid(S, _g, put) { if (Math.max(S.tame ? 1 : 0, 1 - S.v) > 0.5) put(0, 0.1, 0.14); }, tall: () => 0.25,
  saddle: () => ({ bone: 2, at: [0, 0.16, 0.16], half: 0.13, nose: 0.9, brow: 0.3, deep: 0.16, speed: 2.1 }),
};
export default plan;

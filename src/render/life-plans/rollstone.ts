import * as THREE from 'three';
import { mixRgb, type Rgb } from '../../core/math';
import type { LifePlan } from './kit/plan';
import { Frame, clamp, lerp, smoothstep, t3, turn } from './kit/pose';
import { knock, roll, unrolled, type Rolling } from './kit/roll';

/**
 * Boulders. All day they are only that. When the sun has been down a little while one of them moves, and then another; they roll to one
 * another over the dust, from as much as two hundred metres off, and knock, and settle in a ring, touching; and a light goes round and round
 * it until morning. If one of them has come to rest in a hole, it waits for somebody to push.
 */
interface G { rock: Rgb; dust: Rgb; seam: Rgb; seed: number; flats: number; long: number; seams: number }
interface K { q: Rolling; qx: number; qy: number; qz: number; qw: number; home: number }
const R = 0.5, f = new Frame(t3(0, 0, 0).clone()), Q = new THREE.Quaternion(), A = new THREE.Vector3();
const plan: LifePlan<G> = {
  id: 'rollstone', role: 'herd', native: true, homes: { barren: 1 }, voice: 'knock', cell: 0.05,
  notes: ['A boulder, by day. They meet after dark.', 'Rolls to its friends at night, and they sit in a ring with a light going round.', 'Some get stuck. A push is appreciated, as far as one can tell with a rock.'],
  genes: (r, w) => ({ rock: mixRgb([0.3, 0.29, 0.28], w.rock, 0.7), dust: mixRgb([0.42, 0.41, 0.39], w.sand, 0.6), seam: mixRgb(r.pick([[0.3, 0.75, 1], [1, 0.6, 0.25], [0.6, 1, 0.55], [0.85, 0.5, 1]] as Rgb[]), w.glow, 0.25), seed: r.next() * 9, flats: r.int(13, 20), long: r.range(0.92, 1.1), seams: r.int(2, 4) }),
  form: (_g, _r, w) => ({ size: w.size(1.1, 1.9), group: [7, 12], often: 0.7, habitat: 'open', shy: 0, fast: 1, voice: 0.2, most: [16, 46], bulk: { arche: 'dome', T: 0.9, hip: 0.5, wide: 0.45, deep: 0.45, shell: true }, temper: [['docile', 1]], hide: { kind: 'hide', strong: 0 } }),
  bones: () => [{ a: [0, 0, 0], b: [0, 0.5, 0], up: [0, 0, 1] }],
  build(c, g) { c.slow(function* () {
    const fine = c.far ? 4 : 13, G0 = new THREE.IcosahedronGeometry(1, fine), p = G0.getAttribute('position'), v = new THREE.Vector3(), cut = Array.from({ length: g.flats }, (_, i) => { const a = i * 2.4 + g.seed, y = 1 - (i + 0.5) / (g.flats / 2), q = Math.sqrt(Math.max(0, 1 - y * y)); return new THREE.Vector4(Math.cos(a) * q, y, Math.sin(a) * q, 0.84 + 0.13 * Math.abs(Math.sin(i * 12.9 + g.seed * 7))); }), ring = Array.from({ length: g.seams }, (_, i) => { const a = i * 2.1 + g.seed, y = Math.sin(i * 3.7 + g.seed) * 0.7; return new THREE.Vector3(Math.cos(a), y, Math.sin(a)).normalize(); });
    // Broken flat on many sides, pitted, and cracked right round in a few places. What is in the cracks only shows in the dark.
    const crack = (q: THREE.Vector3) => { let m = 1; for (const [i, n] of ring.entries()) m = Math.min(m, Math.abs(q.dot(n) + 0.055 * Math.sin(Math.atan2(q.x, q.z) * 5 + i * 2) + 0.04 * Math.sin(q.y * 13 + i))); return m; };
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).normalize(); let d = 1.03; for (const k of cut) { const w = v.x * k.x + v.y * k.y + v.z * k.z; if (w > 0.1) d = Math.min(d, k.w / w); } for (let j = 0; j < 7; j++) { const a = j * 2.4 + g.seed * 2, y = 0.9 - j * 0.28, s = Math.sqrt(Math.max(0, 1 - y * y)), e = Math.acos(clamp(v.x * Math.cos(a) * s + v.y * y + v.z * Math.sin(a) * s, -1, 1)), r = 0.16 + 0.09 * Math.abs(Math.sin(j * 5)); d += e < r ? -0.055 * (1 - (e / r) ** 2) : e < r * 1.35 ? 0.016 * (1 - (e - r) / (r * 0.35)) : 0; } d += 0.012 * Math.sin(v.x * 17 + g.seed) * Math.sin(v.y * 15) * Math.sin(v.z * 16); const c1 = crack(v); d -= 0.05 * smoothstep(0.05, 0.012, c1); p.setXYZ(i, v.x * d, v.y * d * g.long, v.z * d); if (i % 600 === 599) yield; }
    G0.computeVertexNormals(); yield; yield* c.hew(0, G0, new THREE.Matrix4().makeScale(R, R, R), { lookAt: (q) => { v.copy(q); v.y /= g.long; const l = v.length(); v.normalize(); const k = crack(v); return { c: k < 0.045 ? mixRgb(g.seam, [0, 0, 0], 0.45) : mixRgb(g.rock, g.dust, clamp((l - 0.84) * 3 + 0.3 * Math.sin(q.x * 6) * Math.sin(q.z * 5), 0, 1)), glow: k < 0.045 ? 3.4 : 0, grain: 1 }; } });
  }); },
  begin(S) { S.kept = { q: unrolled(S.ph * 9), qx: Math.sin(S.ph * 50) * 0.6, qy: 0.2, qz: Math.cos(S.ph * 50) * 0.6, qw: 0.5, home: S.ph * 6.28 } satisfies K; },
  march(h, life, dt, _g, of) {
    if (h.d > 320) return; const L = h.list, n = L.length, night = life.mu < -0.03, R0 = Math.max(1, (n * h.owner.spec.size * R * 1.06) / Math.PI);
    for (let i = 0; i < n; i++) {
      const w = L[i]!; if (!w.seen || w.fall) continue; const S = of(w), k = S.kept as K, q = k.q; if (w.rein) { w.want = 0; w.v = 0; }
      // Where its place in the ring is; by day, where it was before.
      const a = (i / n) * 6.2832 + h.o.x, far = 14 + 50 * S.ph, tx = night ? Math.sin(a) * R0 : Math.sin(k.home * 7 + i * 2.4) * far, tz = night ? Math.cos(a) * R0 : Math.cos(k.home * 7 + i * 2.4) * far, dx = tx - w.x, dz = tz - w.z, d = Math.hypot(dx, dz) || 1, stir = night ? smoothstep(-0.03, -0.12, life.mu) * 1.2 > S.ph : life.mu < 0.1 && life.mu > -0.03;
      const lost = S.ph > 0.84 && night && d > 6 && S.n[62] !== 1; S.n[61] = lost ? 1 : 0; if (stir && d > 0.35 && !lost && !w.rein) { if (!q.on) { q.on = true; q.t = 0; S.say('stir'); } const v = clamp(d * 0.45, 0.25, 3.4), ex = (dx / d) * v - q.vx, ez = (dz / d) * v - q.vz; q.vx += ex * Math.min(1, dt * 1.4) + w.ge * 1.1 * dt * 2; q.vz += ez * Math.min(1, dt * 1.4) + w.gn * 1.1 * dt * 2; }
      if (w.d < 2.5 * w.s + 1 && life.player.speed > 0.3) { q.on = true; if (lost) S.n[62] = 1; } if (!q.on) { S.n[60] = 0; continue; }
      const x0 = w.x, z0 = w.z, head = w.head, v = roll(q, h, w, life, dt, R * w.s, 0.22); w.head = head; const mx = w.x - x0, mz = w.z - z0, m = Math.hypot(mx, mz);
      // Turned about the way it is really going, so that it rolls and does not skate. Map axes: x east, z north; its own are turned by `head`, which a stone keeps.
      if (m > 1e-5) { const c = Math.cos(head), s = Math.sin(head), lx = (mz * s - mx * c) / m, lz = (mx * s + mz * c) / m; Q.setFromAxisAngle(A.set(lz, 0, -lx), m / (R * w.s)); const e = new THREE.Quaternion(k.qx, k.qy, k.qz, k.qw).premultiply(Q).normalize(); k.qx = e.x; k.qy = e.y; k.qz = e.z; k.qw = e.w; }
      for (let j = i + 1; j < n; j++) { const o = L[j]!; if (!o.seen || o.fall || Math.abs(o.x - w.x) + Math.abs(o.z - w.z) > 6) continue; if (knock(q, w, (of(o).kept as K).q, o, R * (w.s + o.s) * 0.97)) { S.say('knock'); S.n[63] = 1; } }
      if (v < 0.12 && (!stir || d < 0.6)) { q.on = false; w.lift = 0; if (night && d < 1) S.say('knock'); } S.n[60] = v;
    }
  },
  steer({ w, h }) { w.want = 0; w.tCrouch = w.tGraze = w.tHide = 0; if (h.mood === 'flee') h.mood = 'graze'; },
  pose(P, S) {
    const k = S.kept as K, night = S.ease(0, S.sun.y < -0.03 ? 1 : 0, 0.5), y = S.rise(0, S.x, S.z, 5), m = S.n[63] = Math.max(0, (S.n[63] ?? 0) - S.dt), hz = Math.atan2(S.x, S.z), chase = Math.pow(0.5 + 0.5 * Math.cos(hz - S.t * 0.9), 6);
    // The light goes round the ring. One that is stuck only blinks, twice, and waits.
    S.glow = (S.tame ? 0.8 : lerp(0.02, S.n[61] === 1 ? (Math.sin(S.t * 5) > 0.2 && Math.sin(S.t * 0.8) > 0.3 ? 1.8 : 0.1) : 0.25 + 1.5 * chase, night)) + m; const e = S.tame ? turn(0.02 * Math.sin(S.t), 0, 0) : Q.set(k.qx, k.qy, k.qz, k.qw).normalize(); f.set(t3(0, y * 0.5 + R * 0.92 - 0.14 * S.limp, 0), e); P.put(0, f.p, f.q);
  },
  hits: () => [[0, [0, 0, 0], 0.5, 0.35]], solid: (_S, _g, put) => put(0, 0, 0.47), tall: () => 0.95,
};
export default plan;

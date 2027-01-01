import * as THREE from 'three';
import { mixRgb, type Rgb } from '../../core/math';
import type { P3 } from '../life-mesh';
import type { LifePlan } from './kit/plan';
import { Frame, clamp, damp, lerp, smoothstep, t3, turn } from './kit/pose';

/** Lives under the lawn. What one sees is a ridge of earth going somewhere, and then an eye on a stalk, and then two more that do not agree with it. */
interface G { eyes: number; h: number[]; lid: number; iris: Rgb; soil: Rgb; turf: Rgb; fat: number; lash: number }
const ST = 3, PER = 4, MOUND = 0, WAKE = 1, f = new Frame(t3(0, 0, 0).clone()), AT: P3[] = [[0, 0, 0.22], [0.26, 0, -0.06], [-0.24, 0, -0.14]], SEG = 0.42;
const plan: LifePlan<G> = {
  id: 'delver', role: 'small', homes: { terran: 1, ocean: 0.7, exotic: 1 }, voice: 'pop', cell: 0.022,
  notes: ['One animal, three opinions.', 'The rest of it is underneath. There is a good deal of the rest of it.', 'Looks first, then arrives.'],
  genes: (r, w) => ({ eyes: r.range(0.085, 0.13), h: [r.range(0.85, 1), r.range(0.55, 0.8), r.range(0.6, 0.9)], lid: r.range(0.3, 0.9), iris: mixRgb(w.glow, [0.8, 0.5, 0.1], r.range(0.2, 0.8)), soil: mixRgb(w.sand, w.rock, 0.5).map((c) => c * 0.55) as Rgb, turf: mixRgb(w.flora, [0.1, 0.12, 0.03], 0.4), fat: r.range(0.85, 1.25), lash: r.int(3, 6) }),
  form: (_g, _r, w) => ({ size: w.size(0.95, 1.5), group: [2, 5], often: 0.42, habitat: 'open', shy: 2, fast: 4, voice: 0.3, curious: true, bulk: { arche: 'sprawler', T: 0.5, hip: 0.1, wide: 0.28, deep: 0.25 }, temper: [['docile', 1]], hide: { kind: 'hide', fine: 1.8 } }),
  bones: () => [{ a: [0, 0, 0], b: [0, 0, 0.5] }, { a: [0, 0, -0.5], b: [0, 0, -1.2] }, ...AT.flatMap((p) => Array.from({ length: PER }, (_, i) => ({ a: [p[0], i * SEG - 0.3, p[2]] as P3, b: [p[0], (i + 1) * SEG - 0.3, p[2]] as P3, up: [0, 0, 1] as P3 })))],
  build(c, g) {
    const clod = (on: number, at: P3, r: P3, seed: number) => { const q = new THREE.SphereGeometry(1, c.far ? 8 : 20, c.far ? 5 : 12), p = q.getAttribute('position'); for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 + 0.14 * Math.sin(x * 6 + seed) * Math.sin(z * 7 + seed * 2) + 0.07 * Math.sin(x * 17 + z * 13); p.setXYZ(i, x * k, y * k, z * k); } q.computeVertexNormals(); c.solid(on, q, new THREE.Matrix4().makeScale(...r).setPosition(...at), { c: g.soil, grain: 1 }); };
    clod(MOUND, [0, -0.06, 0], [0.5, 0.24, 0.56], 1); clod(WAKE, [0, -0.06, -0.72], [0.32, 0.17, 0.42], 4); clod(WAKE, [0.05, -0.07, -1.15], [0.24, 0.13, 0.3], 7); if (!c.far) { for (let i = 0; i < 9; i++) { const a = i * 2.4, r = 0.3 + 0.2 * ((i * 37) % 10) / 10; c.ball(MOUND, [Math.sin(a) * r, 0.1 - r * 0.1, Math.cos(a) * r], [0.07, 0.05, 0.06], { c: g.soil, grain: 1 }, 6); for (let j = 0; j < 2; j++) c.leaf(MOUND, [Math.sin(a) * r * 1.3, 0.02, Math.cos(a) * r * 1.3], [Math.sin(a + j) * 0.5, 1, Math.cos(a + j) * 0.5], [Math.sin(a), 0, Math.cos(a)], 0.24, 0.04, { c: g.turf, thin: 0.5, bend: 0.3 }); } }
    AT.forEach((p, k) => {
      const b = 2 + k * PER, r = 0.075 * g.fat * (k ? 0.8 : 1); c.tube([b, b + 1, b + 2, b + 3], Array.from({ length: PER + 1 }, (_, i): P3 => [p[0], i * SEG - 0.3, p[2]]), [r * 1.5, r * 1.15, r, r * 0.9, r * 1.1], { sides: 9, sub: 6, ribs: 0.1, gloss: 0.35 });
      const y = PER * SEG - 0.3, e = g.eyes * (k ? 0.85 : 1.15); c.ball(b + 3, [p[0], y + 0.02, p[2] - e * 0.2], [e * 1.2, e * 1.2, e * 1.05], { gloss: 0.3 }).eye(b + 3, [p[0], y + 0.03, p[2] + e * 0.3], e, [0, 0.05, 1], g.iris); c.sheet(8, 4, (u, v, o) => { const a = (u - 0.5) * 2.6, q = v * 1.5 * g.lid; o.set(p[0] + Math.sin(a) * e * 1.28 * Math.cos(q * 0.5), y + 0.03 + Math.sin(0.35 + q * 0.5) * e * 1.3, p[2] + e * 0.3 + Math.cos(a) * e * 1.1 * Math.cos(q * 0.6)); }, b + 3, { skin: 1, gloss: 0.3 });
      for (let i = 0; i < g.lash; i++) { const t = i / (g.lash - 1) - 0.5; c.leaf(b + 3, [p[0] + t * e * 1.4, y + 0.03 + e * 1.05, p[2]], [t * 1.3, 1, -0.3], [0, 0.2, 1], 0.17, 0.028, { thin: 0.5, c: g.iris, glow: 0.35, bend: 0.3 }); }
    });
  },
  steer({ w, h, S, walk, pd }) {
    // Up for a while, then off under the grass to somewhere else.
    if (w.hide > 0.01) w.tHide = 0; const k = Math.floor(S.t / 13 + w.ph * 5), go = (k * 31 + Math.floor(w.ph * 99)) % 3 === 0 || h.mood === 'flee'; S.kept = (go && h.mood !== 'graze') || h.mood === 'flee' || pd < 2.2 || (go && pd > 14) ? 1 : 0; if (!S.kept) { w.want = 0; } else w.want = Math.max(w.want, walk * (h.mood === 'flee' ? 4 : 2.2)); w.tCrouch = 0; w.tHide = 0;
  },
  pose(P, S, g) {
    const go = clamp(S.v / (S.walk * 1.2), 0, 1), duck = S.tame ? 0 : Math.max(S.kept ? 1 : 0, S.mood === 'afraid' && S.pd < 12 ? 1 : 0), base = S.local(S.x, S.z, S.y).y, heave = Math.sin(S.t * 7 + S.ph * 9) * 0.05 * go; S.n[65] = (S.n[65] ?? 0) + S.v * S.dt;
    f.set(t3(0, base - 0.02 + heave, 0), turn(0.05 * Math.sin(S.t * 5) * go, 0.1 * Math.sin(S.t * 3.1) * go, 0)); P.put(MOUND, f.p, f.q, 1, lerp(0.75, 1.25, go) + 0.15 * S.flinch); const wk = S.ease(1, go, 0.7), w0 = t3(-0.2 * S.spin * wk, base - 0.3 * (1 - wk), -0.5); P.put(WAKE, w0, turn(0, -0.3 * S.spin, 0), 1, Math.max(0.05, wk));
    for (let k = 0; k < ST; k++) {
      const p = AT[k]!, b = 2 + k * PER, near = S.pd < 20 && !S.tame, j = 10 + k * 4, tall = g.h[k]!;
      // Each comes up in its own time, looks along its own line, and is corrected.
      const slow = (S.n[60 + k] = lerp(S.n[60 + k] ?? 0, duck ? 0 : 1, damp(duck ? 7 - k : 0.9 + 0.8 * ((k * 0.37 + S.ph) % 1), S.dt))), bob = S.now(4, 0.7, k) * 0.3, want = clamp(slow * (1 - bob), 0, 1), rise = S.spring(j, lerp(go > 0.3 && !duck ? 0.2 : 0, tall, want) * (1 - S.limp), 1.4, 0.45);
      const t = Math.floor(S.t / (1.3 + k * 0.5) + S.ph * 9 + k), to = S.local(S.x + S.px, S.z + S.pz, S.y + 1.5), yaw0 = near && (S.pd < 12 || (t + k) % 3) ? Math.atan2(to.x - p[0], to.z - p[2]) : Math.sin(t * 12.9 + k * 4 + S.ph * 50) * 2.6, yaw = turnSpring(S, j + 1, yaw0), lean = S.spring(j + 2, near ? 0.28 : 0.08 + 0.1 * Math.sin(t * 7), 1, 0.45), sway = Math.sin(S.t * 1.1 + k * 2 + S.ph * 20) * 0.05, h = PER * SEG;
      const top = Math.max(0.02, rise) * 1.45, sx = Math.sin(yaw), cz = Math.cos(yaw); let prev = f.at(p[0], top - h - 0.06, p[2]); for (let i = 1; i <= PER; i++) { const y = top - h + i * SEG, u = smoothstep(0, 1.4, y), q = f.at(p[0] + (sx * lean * 0.9 + sway) * u * u, y - 0.06, p[2] + cz * lean * 0.9 * u * u); const nod = i === PER; P.seg(b + i - 1, prev, q, t3(sx, 0, cz)); if (nod) { const dy = near ? clamp((to.y - q.y) / Math.max(1, Math.hypot(to.x, to.z)), -0.7, 0.7) : 0; P.put(b + 3, prev, turn(0.1 - dy * 0.6, yaw, 0.15 * Math.sin(S.t * 0.8 + k * 2)), 1); } prev = q; }
    }
  },
  hits: () => [[5, [0, PER * SEG - 0.27, 0.22], 0.15, 1.8], [9, [0.26, PER * SEG - 0.27, -0.06], 0.13, 1.5], [13, [-0.24, PER * SEG - 0.27, -0.14], 0.13, 1.5], [MOUND, [0, 0, 0], 0.3, 0.5]],
  solid: (_S, _g, put) => put(0, 0, 0.3), tall: () => 0.3,
};
/** A heading that springs the short way round. */
function turnSpring(S: { spring(i: number, to: number, hz: number, hard?: number): number; n: number[] }, i: number, to: number) { const was = S.n[i * 2] ?? to, d = ((((to - was + Math.PI) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) - Math.PI; return S.spring(i, was + d, 1.5, 0.55); }
export default plan;

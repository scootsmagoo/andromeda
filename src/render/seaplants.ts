import * as THREE from 'three';
import { TAU, clamp, lerp, smoothstep } from '../core/math';
import { Rng } from '../core/rng';
import { bone, egg, sdfMesh, smin, type SdfJob } from './life-mesh';

/**
 * Shapes for the bottom of the sea, in metres, standing on y = 0. Each vertex knows three things about itself (`aT`): how far out it is
 * from root to tip, how much of it gives way to the water, and how much it glows. Colour is somebody else's decision (seabed.ts).
 */
export type SeaKind = 'kelp' | 'grass' | 'feather' | 'fan' | 'branch' | 'brain' | 'tubes' | 'barrel' | 'anemone' | 'stone' | 'stack' | 'star' | 'shell' | 'urchin' | 'worms' | 'grapes' | 'clam' | 'pearl' | 'eels';
type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
type Make = Generator<void, THREE.BufferGeometry>;

class Skin {
  p: number[] = []; n: number[] = []; t: number[] = []; i: number[] = [];
  at(p: V3, n: V3, tone: number, loose: number, glow = 0) { this.p.push(p.x, p.y, p.z); this.n.push(n.x, n.y, n.z); this.t.push(tone, loose, glow); return this.p.length / 3 - 1; }
  /** A strip along a line, `w` half wide at each point, lying across `side`. */
  ribbon(line: V3[], w: (t: number) => number, side: (t: number, tan: V3) => V3, tone: (t: number) => number, loose: (t: number) => number, glow = 0) {
    let a = -1, b = -1;
    line.forEach((q, k) => {
      const t = k / (line.length - 1), tan = V().copy(line[Math.min(k + 1, line.length - 1)]!).sub(line[Math.max(k - 1, 0)]!).normalize(), s = side(t, tan), n = V().crossVectors(s, tan).normalize(), c = this.at(V().copy(q).addScaledVector(s, w(t)), n, tone(t), loose(t), glow), d = this.at(V().copy(q).addScaledVector(s, -w(t)), n, tone(t), loose(t), glow);
      if (k) this.i.push(a, c, b, b, c, d); a = c; b = d;
    });
  }
  /** A round tube along a line. */
  tube(line: V3[], r: (t: number) => number, sides: number, tone: (t: number) => number, loose: (t: number) => number, glow: (t: number) => number = () => 0) {
    const x = V(), z = V(); let first = -1;
    line.forEach((q, k) => {
      const t = k / (line.length - 1), tan = V().copy(line[Math.min(k + 1, line.length - 1)]!).sub(line[Math.max(k - 1, 0)]!).normalize();
      if (!k) x.set(1, 0, 0.13); x.addScaledVector(tan, -x.dot(tan)).normalize(); z.crossVectors(tan, x);
      const o = this.p.length / 3; if (first < 0) first = o;
      for (let s = 0; s < sides; s++) { const a = (s / sides) * TAU, n = V().copy(x).multiplyScalar(Math.cos(a)).addScaledVector(z, Math.sin(a)); this.at(V().copy(q).addScaledVector(n, r(t)), k === line.length - 1 ? n.add(tan).normalize() : n, tone(t), loose(t), glow(t)); }
      if (k) for (let s = 0; s < sides; s++) { const u = (s + 1) % sides, a = o - sides + s, b = o - sides + u, c = o + s, d = o + u; this.i.push(a, c, b, b, c, d); }
      if (k === line.length - 1) { const tip = this.at(V().copy(q).addScaledVector(tan, r(t) * 0.8), tan.clone(), 1, loose(1), glow(1)); for (let s = 0; s < sides; s++) this.i.push(o + s, tip, o + ((s + 1) % sides)); }
    });
  }
  done() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('aT', new THREE.Float32BufferAttribute(this.t, 3)); g.setIndex(this.i);
    return g;
  }
}

/** Ten metres of kelp, three stems to a clump. Blades the length of an arm, each with a float where it joins. */
function* kelp(far: boolean): Make {
  const k = new Skin(), r = new Rng(41);
  for (let s = 0; s < 3; s++) {
    const a0 = (s / 3) * TAU + 0.4, base = V(Math.cos(a0) * 0.22, -0.1, Math.sin(a0) * 0.22), top = 10 - s * 1.7, twist = r.range(0.5, 0.9), line: V3[] = [], N = far ? 7 : 16;
    const stem = (y: number) => V(base.x + Math.sin(y * 0.42 + s * 2) * 0.16 + y * 0.035 * Math.cos(a0), y, base.z + Math.cos(y * 0.37 + s) * 0.16 + y * 0.035 * Math.sin(a0));
    for (let i = 0; i <= N; i++) line.push(stem(-0.1 + ((top + 0.1) * i) / N));
    k.tube(line, (t) => lerp(0.032, 0.012, t), far ? 3 : 5, (t) => t * 0.35, () => 1);
    const step = far ? 0.95 : 0.36;
    for (let y = 0.7, i = 0; y < top; y += step * r.range(0.85, 1.15), i++) {
      const o = stem(y), a = i * 2.4 * twist + s, crown = y > top - 1.6, len = (crown ? 1.7 : r.range(0.8, 1.2)) * (far ? 1.2 : 1), out = V(Math.cos(a), 0, Math.sin(a)), across = V(-out.z, 0, out.x), wd = (far ? 0.13 : 0.062) * r.range(0.85, 1.2), pts: V3[] = [], n = far ? 3 : 6, ph = r.range(0, 6), lift = crown ? 0.95 : r.range(0.2, 0.6);
      for (let j = 0; j <= n; j++) { const t = j / n; pts.push(V().copy(o).addScaledVector(out, len * (t * 0.8 + 0.03)).addScaledVector(across, Math.sin(t * 7 + ph) * 0.035).setY(o.y + len * (lift * t - 0.62 * t * t * (crown ? 0.35 : 1)) + Math.sin(t * 9 + ph) * 0.02)); }
      k.ribbon(pts, (t) => wd * Math.pow(Math.sin(Math.PI * clamp(t * 0.9 + 0.08, 0, 1)), 0.6), (t) => V().copy(across).applyAxisAngle(out, Math.sin(t * 6 + ph) * 0.4), (t) => 0.4 + 0.6 * t, (t) => 1 + 0.18 * t);
      if (!far) k.tube([V().copy(o).addScaledVector(out, 0.03), V().copy(o).addScaledVector(out, 0.075).setY(o.y + 0.015), V().copy(o).addScaledVector(out, 0.12).setY(o.y + 0.03)], (t) => 0.012 + 0.022 * Math.sin(t * Math.PI), 4, () => 0.75, () => 1);
      if (i % 12 === 11) yield;
    }
  }
  return k.done();
}
function* grass(far: boolean): Make {
  const k = new Skin(), r = new Rng(7);
  for (let i = 0; i < (far ? 9 : 22); i++) {
    const a = r.range(0, TAU), d = Math.sqrt(r.next()) * 0.34, h = r.range(0.4, 1) * 0.85, lean = r.range(0.05, 0.4), b = r.range(0, TAU), o = V(Math.cos(a) * d, -0.05, Math.sin(a) * d), out = V(Math.cos(b), 0, Math.sin(b)), across = V(-out.z, 0, out.x), pts: V3[] = [];
    for (let j = 0; j <= 4; j++) { const t = j / 4; pts.push(V().copy(o).addScaledVector(out, lean * h * t * t).setY(-0.05 + h * t * (1 - 0.15 * lean * t))); }
    k.ribbon(pts, (t) => (far ? 0.017 : 0.0105) * (1 - t * t * 0.85), () => across, (t) => t, (t) => t);
  }
  return k.done();
}
/** Red weed: soft fronds with fronds on them. */
function* feather(): Make {
  const k = new Skin(), r = new Rng(19);
  for (let f = 0; f < 9; f++) {
    const a = (f / 9) * TAU + r.range(-0.3, 0.3), h = r.range(0.45, 0.95), out = V(Math.cos(a), 0, Math.sin(a)), across = V(-out.z, 0, out.x), stem = (t: number) => V(0, h * t * (1 - 0.22 * t), 0).addScaledVector(out, 0.5 * h * t * t + 0.04), pts: V3[] = [];
    for (let j = 0; j <= 6; j++) pts.push(stem(j / 6));
    k.ribbon(pts, (t) => 0.012 * (1 - 0.7 * t), () => across, (t) => t * 0.5, (t) => t);
    for (let j = 1; j < 13; j++) for (const s of [-1, 1]) {
      const t = j / 13, o = stem(t), l = 0.2 * h * Math.sin(Math.PI * Math.pow(t, 0.7)) + 0.03, e = V().copy(across).multiplyScalar(s), q = [0, 0.5, 1].map((u) => V().copy(o).addScaledVector(e, l * u).setY(o.y + l * 0.55 * u - l * 0.25 * u * u));
      k.ribbon(q, (u) => 0.02 * (1 - 0.8 * u), (_u, tan) => V().crossVectors(tan, out).normalize(), (u) => 0.4 + 0.6 * u * t, () => t + 0.2);
    }
    yield;
  }
  return k.done();
}
/** Branching by halves until there is nothing left to halve: flat for a fan, all round for a bush. */
function* tree(flat: boolean, far: boolean): Make {
  const k = new Skin(), r = new Rng(flat ? 5 : 23); let n = 0;
  const grow = function* (o: V3, dir: V3, len: number, rad: number, gen: number): Generator<void> {
    const end = V().copy(o).addScaledVector(dir, len), bend = V(r.range(-1, 1), r.range(-0.2, 0.6), flat ? 0 : r.range(-1, 1)).multiplyScalar(len * 0.14), mid = V().copy(o).lerp(end, 0.5).add(bend), last = gen === 0, tone = 1 - (gen + 1) / (flat ? 7 : 6);
    k.tube([o, mid, end], (t) => lerp(rad, rad * (last ? 0.8 : 0.72), t), far ? 3 : flat ? 4 : 5, (t) => tone + (last ? 0.25 * t : 0.1 * t), () => (flat ? 1 : 0.15), (t) => (last ? t : 0));
    if (n++ % 10 === 9) yield;
    if (last) return;
    const kids = flat ? (r.chance(0.35) ? 3 : 2) : r.chance(0.5) ? 3 : 2;
    for (let i = 0; i < kids; i++) {
      const d = V().copy(dir);
      if (flat) d.applyAxisAngle(V(0, 0, 1), (i - (kids - 1) / 2) * r.range(0.5, 0.85) + r.range(-0.15, 0.15)); else { const a = (i / kids) * TAU + gen * 1.3 + r.range(-0.5, 0.5); d.addScaledVector(V(Math.cos(a), 0.25, Math.sin(a)), r.range(0.55, 0.95)).normalize(); }
      if (d.y < 0.05) d.setY(0.05).normalize();
      yield* grow(end.clone(), d, len * r.range(0.72, 0.9), rad * 0.72, gen - 1);
    }
  };
  if (flat) yield* grow(V(0, -0.08, 0), V(0.05, 1, 0).normalize(), 0.4, 0.032, far ? 4 : 5);
  else for (let i = 0; i < 5; i++) { const a = i * 1.257; yield* grow(V(Math.cos(a) * 0.1, -0.08, Math.sin(a) * 0.1), V(Math.cos(a) * 0.75, 1, Math.sin(a) * 0.75).normalize(), 0.3, 0.05, far ? 2 : 3); }
  return k.done();
}
function* anemone(): Make {
  const k = new Skin(), r = new Rng(31);
  k.tube([V(0, -0.1, 0), V(0, 0.12, 0), V(0, 0.24, 0), V(0, 0.27, 0)], (t) => [0.24, 0.17, 0.2, 0.05][Math.round(t * 3)]!, 12, (t) => t * 0.2, () => 0);
  for (let i = 0; i < 46; i++) {
    const a = i * 2.39996, d = 0.05 + 0.14 * Math.sqrt(i / 46), up = 1 - (d - 0.05) * 3.5, out = V(Math.cos(a), 0, Math.sin(a)), l = r.range(0.24, 0.36), o = V(0, 0.25, 0).addScaledVector(out, d), pts = [0, 0.35, 0.7, 1].map((t) => V().copy(o).addScaledVector(out, l * t * (0.75 - up * 0.4 + 0.3 * t)).setY(0.25 + l * t * (0.3 + 0.8 * up - 0.2 * t)));
    k.tube(pts, (t) => lerp(0.017, 0.011, t) + (t > 0.95 ? 0.004 : 0), 4, (t) => 0.3 + 0.7 * t, (t) => 1.6 * t, (t) => (t > 0.9 ? 1 : 0));
    if (i % 12 === 11) yield;
  }
  return k.done();
}
/** Those that live by a hot crack in the ground, or anywhere nobody comes: white tubes, red plumes, and a light of their own. */
function* worms(): Make {
  const k = new Skin(), r = new Rng(61);
  for (let i = 0; i < 13; i++) {
    const a = i * 2.39996, d = 0.075 * Math.sqrt(i), h = r.range(0.35, 1.1) * (1.1 - d), x = Math.cos(a) * d, z = Math.sin(a) * d, lx = r.range(-0.12, 0.12) + x * 0.6, lz = r.range(-0.12, 0.12) + z * 0.6, q = (t: number) => V(x + lx * t * t, -0.1 + (h + 0.1) * t, z + lz * t * t), top = q(1);
    k.tube([0, 0.33, 0.66, 1].map(q), (t) => 0.026 + 0.008 * t, 6, (t) => 0.25 * t, (t) => 0.12 * t);
    for (let j = 0; j < 6; j++) { const b = (j / 6) * TAU, o = V(Math.cos(b), 0, Math.sin(b)); k.ribbon([0, 0.5, 1].map((t) => V().copy(top).addScaledVector(o, 0.012 + 0.05 * Math.sin(t * 2)).setY(top.y + 0.17 * t)), (t) => 0.017 * (1 - 0.6 * t), () => V(-o.z, 0, o.x), () => 1, (t) => 0.3 + t, 1); }
    if (i % 4 === 3) yield;
  }
  return k.done();
}

const hash = (x: number, y: number, z: number) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };
const lump = (x: number, y: number, z: number) => { const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), f = (t: number) => t * t * (3 - 2 * t), u = f(x - X), v = f(y - Y), w = f(z - Z), q = (a: number, b: number, c: number) => hash(X + a, Y + b, Z + c); return lerp(lerp(lerp(q(0, 0, 0), q(1, 0, 0), u), lerp(q(0, 1, 0), q(1, 1, 0), u), v), lerp(lerp(q(0, 0, 1), q(1, 0, 1), u), lerp(q(0, 1, 1), q(1, 1, 1), u), v), w); };
let rough = 1;
const grown = (job: Omit<SdfJob, 'attrs'>, t: (x: number, y: number, z: number) => [number, number, number]) => sdfMesh({ ...job, cell: [job.cell[0] * rough, job.cell[1] * rough, job.cell[2] * rough], attrs: { aT: { size: 3, at: (x, y, z, o) => { const q = t(x, y, z); o[0] = q[0]; o[1] = q[1]; o[2] = q[2]; } } } });

const brain = () => grown({ sdf: (x, y, z) => { const n = lump(x * 4.2 + 3, y * 4.2, z * 4.2), g = Math.abs(Math.sin((n * 5 + x * 2.2 + z * 1.7) * 5.2)); return egg(x, y - 0.12, z, 0.52, 0.44, 0.5) * 0.9 + 0.022 * Math.pow(1 - g, 2) * 1.4 + (n - 0.5) * 0.05; }, min: [-0.6, -0.12, -0.6], max: [0.6, 0.62, 0.6], cell: [0.038, 0.038, 0.038] }, (x, y, z) => { const n = lump(x * 4.2 + 3, y * 4.2, z * 4.2), g = Math.abs(Math.sin((n * 5 + x * 2.2 + z * 1.7) * 5.2)); return [smoothstep(0.1, 0.75, g), 0, 0]; });
const pipes = (list: { x: number; z: number; h: number; r: number; lx: number; lz: number }[], cell: number, reach: number, high: number) => grown({
  sdf: (x, y, z) => { let d = 9, hole = 9; for (const p of list) { const a = [p.x, -0.1, p.z] as const, b = [p.x + p.lx, p.h, p.z + p.lz] as const, wob = 1 + 0.1 * Math.sin(y * 16 + p.x * 40); d = smin(d, bone(x, y, z, a, b, p.r * 0.75 * wob, p.r * wob), 0.05); hole = Math.min(hole, bone(x, y, z, [p.x + p.lx * 0.45, p.h * 0.45, p.z + p.lz * 0.45], [p.x + p.lx * 1.25, p.h * 1.25, p.z + p.lz * 1.25], p.r * 0.35, p.r * 0.86)); } return Math.max(d, -hole, y - high + 0.02) * 0.85 + (lump(x * 22, y * 22, z * 22) - 0.5) * 0.008; },
  min: [-reach, -0.12, -reach], max: [reach, high, reach], cell: [cell, cell * 1.2, cell],
}, (_x, y, _z) => [clamp(y / high, 0, 1), 0.06 * y, 0]);
const tubes = () => { const r = new Rng(3); return pipes(Array.from({ length: 7 }, (_, i) => { const a = i * 2.4, d = i ? 0.1 + 0.035 * i : 0; return { x: Math.cos(a) * d, z: Math.sin(a) * d, h: r.range(0.4, 0.92), r: r.range(0.055, 0.085), lx: Math.cos(a) * d * 0.7, lz: Math.sin(a) * d * 0.7 }; }), 0.031, 0.56, 0.98); };
const barrel = () => grown({ sdf: (x, y, z) => { const a = Math.atan2(z, x), r = 0.42 + 0.1 * Math.sin(clamp(y / 1.1, 0, 1) * 2.7) + 0.028 * Math.sin(a * 17), q = Math.hypot(x, z), out = Math.max(q - r, y - 1.05, -0.1 - y), hole = Math.max(q - r + 0.11 + 0.1 * (1 - clamp(y, 0, 1)), 0.25 - y); return Math.max(out, -hole) * 0.7 + (lump(x * 9, y * 9, z * 9) - 0.5) * 0.03; }, min: [-0.66, -0.12, -0.66], max: [0.66, 1.12, 0.66], cell: [0.055, 0.055, 0.055] }, (_x, y) => [clamp(y, 0, 1), 0, 0]);
const stone = () => grown({ sdf: (x, y, z) => (egg(x, y - 0.18, z, 0.62, 0.42, 0.5) + (lump(x * 2.4 + 9, y * 2.4, z * 2.4) - 0.5) * 0.34 + (lump(x * 7, y * 7, z * 7) - 0.5) * 0.09) * 0.75, min: [-0.85, -0.16, -0.8], max: [0.85, 0.8, 0.8], cell: [0.055, 0.052, 0.055] }, (x, y, z) => [smoothstep(0.35, 0.65, lump(x * 5 + 2, y * 5, z * 5)) * smoothstep(0.05, 0.5, y), 0, 0]);
/** A stub of something harder than what was round it: eight metres, with shelves. */
const stack = () => grown({ sdf: (x, y, z) => { const lean = 0.35 * Math.sin(y * 0.5), w = 2 + 0.45 * Math.sin(y * 1.35 + 1) + 0.25 * Math.sin(y * 3.1) - 0.1 * y + 1.6 * Math.pow(clamp(1 - y / 1.7, 0, 1), 2), q = Math.hypot((x - lean) * 0.9, z) - w; return Math.max(smin(q, 99, 0.1), y - 7.4 - 0.6 * lump(x, 1, z)) * 0.55 + (lump(x * 0.9 + 4, y * 1.4, z * 0.9) - 0.5) * 0.75 + (lump(x * 2.7, y * 2.9, z * 2.7) - 0.5) * 0.28; }, min: [-3.6, -0.7, -3.6], max: [3.6, 8.9, 3.6], cell: [0.25, 0.25, 0.25] }, (x, y, z) => [smoothstep(0.42, 0.62, lump(x * 1.4 + 2, y * 1.4, z * 1.4)) * 0.9, 0, 0]);
const star = () => grown({ sdf: (x, y, z) => { let d = egg(x, y - 0.02, z, 0.06, 0.035, 0.06); for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU + 0.2; d = smin(d, bone(x, y, z, [0, 0.02, 0], [Math.cos(a + 0.12) * 0.17, 0.008, Math.sin(a + 0.12) * 0.17], 0.035, 0.011), 0.025); } return d + 0.004 * Math.sin(x * 120) * Math.sin(z * 120); }, min: [-0.22, -0.03, -0.22], max: [0.22, 0.08, 0.22], cell: [0.016, 0.013, 0.016] }, (x, _y, z) => [smoothstep(0.02, 0.18, Math.hypot(x, z)), 0, 0]);
const valve = (x: number, y: number, z: number, s: number, open: number) => { const c = Math.cos(open), q = Math.sin(open), Y = y * c - z * q, Z = y * q + z * c, rib = 1 + 0.045 * Math.cos(Math.atan2(x, Z + s * 0.25) * 22); return Math.max(Math.abs(egg(x, Y, Z - s * 0.55, s * 0.62 * rib, s * 0.26, s * 0.62 * rib)) - s * 0.035, -Y - s * 0.02); };
const shell = () => grown({ sdf: (x, y, z) => valve(x, y, z, 0.14, 0), min: [-0.11, -0.02, -0.03], max: [0.11, 0.07, 0.19], cell: [0.011, 0.009, 0.011] }, (x, _y, z) => [0.5 + 0.5 * Math.sin(Math.hypot(x, z) * 130), 0, 0]);
/** Open, and as big as a suitcase. */
const clam = () => grown({ sdf: (x, y, z) => { const w = 0.022 * Math.sin(x * 26); return Math.min(valve(x, y - 0.13 - w, z, 0.5, 0.72), valve(x, -(y - 0.13 - w), z, 0.5, 0.04)) * 0.8; }, min: [-0.38, -0.02, -0.16], max: [0.38, 0.62, 0.62], cell: [0.024, 0.022, 0.024] }, (x, y, z) => [0.5 + 0.5 * Math.sin(Math.hypot(x, z, y) * 60), 0, 0]);
function* urchin(): Make {
  const k = new Skin();
  k.tube([V(0, -0.02, 0), V(0, 0.03, 0), V(0, 0.08, 0), V(0, 0.105, 0)], (t) => [0.05, 0.075, 0.06, 0.012][Math.round(t * 3)]!, 10, () => 0, () => 0);
  for (let i = 0; i < 70; i++) { const y = 1 - (i / 70) * 1.15, r = Math.sqrt(Math.max(0, 1 - y * y)), a = i * 2.39996, d = V(Math.cos(a) * r, y, Math.sin(a) * r), s = V(-d.z, 0, d.x).normalize(); k.ribbon([V(0, 0.05, 0).addScaledVector(d, 0.05), V(0, 0.05, 0).addScaledVector(d, 0.21)], (t) => 0.0055 * (1 - t), () => s, (t) => t, () => 0); }
  return k.done();
}
/** Strings of beads, in bunches. What is left when they are eaten is the string. */
function* grapes(): Make {
  const k = new Skin(), r = new Rng(77);
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4, h = r.range(0.22, 0.42), out = V(Math.cos(a), 0, Math.sin(a)), q = (t: number) => V(0, h * t, 0).addScaledVector(out, 0.05 + 0.2 * t * t);
    k.tube([0, 0.5, 1].map(q), () => 0.008, 4, () => 0, (t) => t);
    for (let j = 1; j < 9; j++) { const t = j / 9, o = q(t), b = j * 2.1, c = V().copy(o).add(V(Math.cos(b) * 0.032, 0, Math.sin(b) * 0.032)), rad = 0.021 * (1.15 - 0.4 * t); k.tube([-0.8, 0, 0.8].map((u) => V(c.x, c.y + u * rad, c.z)), (u) => rad * [0.6, 1, 0.55][Math.round(u * 2)]!, 6, () => 0.6 + 0.4 * t, () => t, () => 1); }
    if (i % 3 === 2) yield;
  }
  return k.done();
}
/** Half in a hole in the sand, and all of them facing the same way. */
function* eels(): Make {
  const k = new Skin(), pts = [0, 0.2, 0.45, 0.7, 0.86, 0.95, 1].map((t) => V(0, 0.62 * t - (t > 0.9 ? 0.02 * (t - 0.9) * 10 : 0), t > 0.7 ? 0.9 * (t - 0.7) ** 2 * 1.6 : 0));
  k.tube(pts, (t) => 0.014 + 0.006 * smoothstep(0.75, 0.92, t) - 0.008 * smoothstep(0.93, 1, t), 7, (t) => t, (t) => t * 1.2);
  for (const s of [-1, 1]) k.tube([V(s * 0.014, 0.592, 0.082), V(s * 0.0205, 0.594, 0.083)], () => 0.0052, 5, () => 0, () => 1.15);
  return k.done();
}
function* pearl(): Make { const g = new THREE.SphereGeometry(0.055, 14, 10), n = g.getAttribute('position').count; g.translate(0, 0.15, 0.24); g.setAttribute('aT', new THREE.Float32BufferAttribute(Array.from({ length: n * 3 }, (_, i) => (i % 3 === 1 ? 0 : 1)), 3)); g.deleteAttribute('uv'); return g; }

const MAKE: Record<SeaKind, (far: boolean) => Make> = { kelp, grass, feather, fan: (far) => tree(true, far), branch: (far) => tree(false, far), brain, tubes, barrel, anemone, stone, stack, star, shell, urchin, worms, grapes, clam, pearl, eels };
/** Drawn once and kept for good: every sea has the same shapes and none the same colours. */
const kept = new Map<string, THREE.BufferGeometry>();
export function* seaShape(kind: SeaKind, far = false): Make {
  const key = kind + (far ? '-' : ''); let g = kept.get(key);
  if (!g) { rough = far ? 1.9 : 1; const job = MAKE[kind](far); rough = 1; g = yield* job; kept.set(key, g); }
  return g;
}

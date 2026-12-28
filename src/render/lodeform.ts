import * as THREE from 'three';
import { TAU, lerp, saturate } from '../core/math';
import { Noise } from '../core/noise';
import { Rng, hash32 } from '../core/rng';
import { FORM_PIECES, type LodeForm } from '../universe/lodes';
import { SlowWork, bone, egg, sdfMesh, smin, type P3, type Sdf } from './life-mesh';

/**
 * The shapes ore comes in, cut into the pieces they will break into. Every piece is closed all round, so that when its neighbour goes there
 * is broken rock behind it and not a hole. Made once, a few milliseconds at a time, and kept: the same dozen do for every world.
 */
export interface Piece {
  /** Middle, reach along the ground, and how far up it starts and ends. */
  x: number; y: number; z: number; r: number; lo: number; hi: number;
  /** Where its triangles are in the index. */
  from: number; to: number;
  /** Sits on the ground, and which pieces it leans on. */
  foot: boolean; by: number[];
  /** Bigger pieces take longer. About 1. */
  bulk: number;
}
export interface Form { near: THREE.BufferGeometry; far: THREE.BufferGeometry; pieces: Piece[]; /** Metres from the middle to anything. */ reach: number; high: number }

/** What a bit of surface is, in `aInfo.x`. */
export const Stuff = { Rock: 0, Crystal: 1, Metal: 2, Rind: 3 } as const;

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const smax = (a: number, b: number, k: number) => -smin(-a, -b, k);

interface Prism { at: THREE.Vector3; dir: THREE.Vector3; len: number; rad: number; /** Filled in below unless it is a piece in itself. */ piece: number; spin: number; blunt: number }
interface Plan {
  rock: Sdf; min: P3; max: P3; cell: number; coarse: number;
  /** Pieces the rock is cut into; prisms make up the rest of FORM_PIECES. */
  cuts: number; prisms: Prism[];
  /** Kind of stuff, and a number for it: rock ignores it, rind wants how far out it is. */
  stuff(x: number, y: number, z: number): number; aux?: Sdf;
}

/** Lumps melted together, then struck with a very large chisel. */
function boulder(rng: Rng, lumps: { at: P3; r: P3 }[], faces: number, rough = 0.11, bite: readonly [number, number] = [0.68, 0.92]): Sdf {
  const n = new Noise(rng.seed()), cut = lumps.flatMap((l) => Array.from({ length: faces }, () => {
    const d = V(rng.gauss(), rng.gauss() * 0.75 + 0.1, rng.gauss()).normalize(), k = rng.range(bite[0], bite[1]);
    return { l, d, k: k * Math.hypot(d.x * l.r[0], d.y * l.r[1], d.z * l.r[2]) };
  }));
  return (x, y, z) => {
    let d = 9;
    for (const l of lumps) {
      const px = x - l.at[0], py = y - l.at[1], pz = z - l.at[2];
      let e = egg(px, py, pz, l.r[0], l.r[1], l.r[2]);
      if (e > 1.4) { d = Math.min(d, e); continue; }
      for (const c of cut) if (c.l === l) e = smax(e, px * c.d.x + py * c.d.y + pz * c.d.z - c.k, 0.05);
      d = d > 8 ? e : smin(d, e, 0.16);
    }
    return d > 0.6 ? d - rough : d + rough * (n.get(x * 0.8, y * 0.8, z * 0.8) * 0.9 + n.get(x * 2.1 + 5, y * 2.1, z * 2.1) * 0.5);
  };
}
const prism = (at: THREE.Vector3, dir: THREE.Vector3, len: number, rad: number, rng: Rng, piece = -1): Prism => ({ at, dir: dir.normalize(), len, rad, piece, spin: rng.range(0, 6), blunt: rng.range(0.1, 0.2) });

const PLANS: Record<LodeForm, (rng: Rng) => Plan> = {
  vein(rng) {
    const a = rng.range(0, TAU), lumps: { at: P3; r: P3 }[] = [
      { at: [0, 0.75, 0], r: [1.7, 1.75, 1.35] }, { at: [Math.cos(a) * 1.25, 0.25, Math.sin(a) * 1.1], r: [1.15, 1.05, 1.05] }, { at: [Math.cos(a + 2.4) * 1.3, 0.05, Math.sin(a + 2.4) * 1.2], r: [0.95, 0.75, 0.9] },
    ];
    return { rock: boulder(rng, lumps, 8), min: [-2.7, -1, -2.6], max: [2.7, 2.7, 2.6], cell: 0.125, coarse: 0.3, cuts: FORM_PIECES.vein, prisms: [], stuff: () => Stuff.Rock };
  },
  ledge(rng) {
    // Beds of rock, one on another, tipped up out of the ground and worn back unevenly.
    const n = new Noise(rng.seed()), tip = rng.range(0.22, 0.36), ct = Math.cos(tip), st = Math.sin(tip), beds = Array.from({ length: 8 }, (_, i) => ({ in: rng.range(-0.28, 0.3) + i * 0.1, x: rng.range(-0.2, 0.2), z: rng.range(-0.15, 0.15) })), T = 0.38;
    const core = boulder(rng, [{ at: [0, 0.5, 0], r: [2.5, 2.2, 1.6] }], 7, 0.08);
    const rock: Sdf = (x, y0, z) => {
      const X = x * ct + y0 * st, Y = -x * st + y0 * ct, i = (Y + 0.9) / T, k = Math.max(0, Math.min(7, Math.floor(i))), f = i - k, b = beds[k]!;
      const d = core(X * ct - Y * st + b.x, X * st + Y * ct, z + b.z) + b.in * 0.9 + 0.06 * n.get(X * 1.7, k * 3.1, z * 1.7);
      // A groove between one bed and the next.
      return Math.max(d * 0.8 + 0.09 * Math.exp(-Math.min(f, 1 - f) * T * 22), Y - 2.05, -Y - 1.6);
    };
    return { rock, min: [-2.9, -1, -2], max: [2.9, 2.6, 2], cell: 0.11, coarse: 0.24, cuts: FORM_PIECES.ledge, prisms: [], stuff: () => Stuff.Rock };
  },
  nodule(rng) {
    // Lumps the size of a cow, sitting in the rubble they weathered out of.
    const n = new Noise(rng.seed()), balls = [{ x: 0, y: 0.55, z: 0, r: 0.98 }];
    for (let i = 0; i < 40 && balls.length < 7; i++) {
      const on = rng.pick(balls), r = rng.range(0.38, 0.72), a = rng.range(0, TAU), up = rng.range(-0.35, 0.75), k = (on.r + r) * 0.86, q = { x: on.x + Math.cos(a) * Math.cos(up) * k, y: on.y + Math.sin(up) * k, z: on.z + Math.sin(a) * Math.cos(up) * k, r };
      if (q.y < 0.1 || Math.hypot(q.x, q.z) > 1.7 || balls.some((b) => Math.hypot(b.x - q.x, b.y - q.y, b.z - q.z) < (b.r + r) * 0.7)) continue;
      balls.push(q);
    }
    const warts = balls.flatMap((b) => Array.from({ length: 5 }, () => { const d = V(rng.gauss(), rng.gauss() + 0.5, rng.gauss()).normalize(); return { x: b.x + d.x * b.r * 0.86, y: b.y + d.y * b.r * 0.86, z: b.z + d.z * b.r * 0.86, r: b.r * rng.range(0.22, 0.42) }; }));
    const all = [...balls, ...warts], bed = boulder(rng, [{ at: [0, -0.15, 0], r: [2, 0.62, 1.75] }], 6, 0.12);
    const lump: Sdf = (x, y, z) => { let d = 9; for (const b of all) { const e = Math.hypot(x - b.x, y - b.y, z - b.z) - b.r; d = d > 8 ? e : smin(d, e, 0.09); } return d < 0.5 ? d + 0.018 * n.get(x * 4, y * 4, z * 4) : d; };
    return { rock: (x, y, z) => smin(lump(x, y, z), bed(x, y, z), 0.07), min: [-2.5, -0.9, -2.4], max: [2.5, 2.4, 2.4], cell: 0.1, coarse: 0.22, cuts: FORM_PIECES.nodule, prisms: [], stuff: (x, y, z) => (lump(x, y, z) < bed(x, y, z) + 0.02 ? Stuff.Metal : Stuff.Rock) };
  },
  crystal(rng) {
    const bed = boulder(rng, [{ at: [0, 0.02, 0], r: [1.55, 0.62, 1.4] }, { at: [rng.range(-0.9, 0.9), -0.05, rng.range(-0.9, 0.9)], r: [1.1, 0.5, 1] }], 6, 0.13), prisms: Prism[] = [], big = FORM_PIECES.crystal - 3;
    for (let i = 0; i < big; i++) {
      const a = (i / (big - 1)) * TAU + rng.range(-0.35, 0.35), lean = i ? rng.range(0.3, 0.85) : rng.range(0.03, 0.14), out = i ? rng.range(0.42, 0.72) : 0, len = i ? rng.range(1.5, 2.5) : rng.range(3, 3.5), at = V(Math.cos(a) * out, 0.02, Math.sin(a) * out);
      prisms.push(prism(at, V(Math.cos(a) * Math.sin(lean), Math.cos(lean), Math.sin(a) * Math.sin(lean)), len, len * rng.range(0.095, 0.135), rng, 3 + i));
      // Every one of them has children.
      for (let k = rng.int(2, 3); k > 0; k--) { const b = a + rng.range(-0.9, 0.9), l = rng.range(0.55, 1.25), o = out + rng.range(0.15, 0.6), t = rng.range(0.35, 1); prisms.push(prism(V(Math.cos(b) * o, 0.12, Math.sin(b) * o), V(Math.cos(b) * Math.sin(t), Math.cos(t), Math.sin(b) * Math.sin(t)), l, l * rng.range(0.11, 0.17), rng, 3 + i)); }
    }
    return { rock: bed, min: [-2.6, -0.9, -2.5], max: [2.6, 1.1, 2.5], cell: 0.11, coarse: 0.24, cuts: 3, prisms, stuff: () => Stuff.Rock };
  },
  geode(rng) {
    // A ball of plain stone with the lid off, and a good deal more going on inside than anybody expected.
    const n = new Noise(rng.seed()), R = 1.42, IN = 1.08, C = V(0, 0.92, 0), open = V(rng.range(-0.25, 0.25), 0.62, 1).normalize(), prisms: Prism[] = [], tries = 150, squash = 0.94;
    const lip = (x: number, y: number, z: number, l: number) => (x * open.x + y * open.y + z * open.z) - 0.4 * l - 0.12 * n.get(x * 2.6, y * 2.6, z * 2.6) - 0.05 * n.get(x * 7, y * 7, z * 7);
    const rock: Sdf = (x, y0, z) => {
      const y = (y0 - C.y) / squash, l = Math.hypot(x, y, z), rough = 0.07 * n.get(x * 1.6, y * 1.6, z * 1.6) + 0.03 * n.get(x * 5, y * 5, z * 5);
      return Math.max(l - R + rough, IN - l + 0.05 * n.get(x * 6, y * 6 + 9, z * 6), lip(x, y, z, l) - 0.03);
    };
    for (let i = 0; i < tries; i++) {
      const u = 1 - (2 * (i + 0.5)) / tries, w = Math.sqrt(1 - u * u), a = i * 2.39996 + rng.range(-0.1, 0.1), d = V(Math.cos(a) * w, u, Math.sin(a) * w), at = d.clone().multiplyScalar(IN + 0.06);
      if (lip(at.x, at.y, at.z, at.length()) > -0.1) continue;
      const len = rng.range(0.2, 0.44) * (rng.chance(0.12) ? 1.6 : 1);
      prisms.push(prism(V(at.x, at.y * squash + C.y, at.z), d.clone().negate().add(V(rng.gauss(), rng.gauss(), rng.gauss()).multiplyScalar(0.16)), len, len * rng.range(0.2, 0.3), rng));
    }
    const out: Sdf = (x, y, z) => (Math.hypot(x, (y - C.y) / squash, z) - IN) / (R - IN);
    return { rock, min: [-1.7, -0.7, -1.7], max: [1.7, 2.5, 1.7], cell: 0.085, coarse: 0.2, cuts: FORM_PIECES.geode, prisms, stuff: () => Stuff.Rind, aux: out };
  },
  mother(rng) {
    const a = rng.range(0, TAU), at = (r: number, b: number): [number, number] => [Math.cos(a + b) * r, Math.sin(a + b) * r], n = new Noise(rng.seed());
    // Three great blades of rock that came up together and have been leaning on each other ever since.
    const blades = [{ b: 0, r: 0.3, h: 7.4, w: 1.5, lean: 0.1 }, { b: 2.1, r: 1.7, h: 5.2, w: 1.35, lean: 0.24 }, { b: 4, r: 1.9, h: 3.9, w: 1.3, lean: 0.36 }].map((q) => { const [x, z] = at(q.r, q.b), [ox, oz] = at(q.r + q.h * q.lean, q.b); return { p: [x, -1.2, z] as P3, q: [ox, q.h * rng.range(0.92, 1.06), oz] as P3, w: q.w, face: Array.from({ length: 6 }, (_, i) => { const t = (i / 6) * TAU + rng.range(-0.3, 0.3); return { x: Math.cos(t), z: Math.sin(t), y: rng.range(0.02, 0.2), k: q.w * rng.range(0.55, 0.86) }; }), top: V(rng.range(-0.6, 0.6), 1, rng.range(-0.6, 0.6)).normalize() }; });
    const foot = boulder(rng, [{ at: [0, 0, 0], r: [3.3, 1.2, 3.1] }, { at: [at(2.3, 5.2)[0], 0.1, at(2.3, 5.2)[1]], r: [1.5, 1.1, 1.4] }], 7, 0.16);
    const rock: Sdf = (x, y, z) => {
      let d = foot(x, y, z);
      for (const q of blades) {
        let e = bone(x, y, z, q.p, q.q, q.w * 1.12, q.w * 0.62);
        if (e < 1.2) {
          const t = saturate((y - q.p[1]) / (q.q[1] - q.p[1])), cx = x - lerp(q.p[0], q.q[0], t), cz = z - lerp(q.p[2], q.q[2], t);
          for (const f of q.face) e = smax(e, cx * f.x + cz * f.z - f.k * lerp(1.12, 0.6, t), 0.07);
          e = smax(e, (x - q.q[0]) * q.top.x + (y - q.q[1]) * q.top.y + (z - q.q[2]) * q.top.z, 0.08);
        }
        d = smin(d, e, 0.22);
      }
      return d > 0.8 ? d - 0.2 : d + 0.17 * n.get(x * 0.55, y * 0.45, z * 0.55) + 0.08 * n.get(x * 1.5, y * 1.1, z * 1.5);
    };
    const prisms: Prism[] = [], cuts = FORM_PIECES.mother - 6, p = V(), g = V();
    // Stands of crystal wherever there is a face to grow from.
    for (let i = 0, t = 0; i < 6 && t < 400; t++) {
      const b = rng.range(0, TAU), y = rng.range(0.5, 4.6);
      p.set(Math.cos(b) * 5, y, Math.sin(b) * 5);
      for (let k = 0; k < 40; k++) { const d = rock(p.x, p.y, p.z); if (d < 0.04) break; p.x -= Math.cos(b) * d * 0.7; p.z -= Math.sin(b) * d * 0.7; }
      if (Math.abs(rock(p.x, p.y, p.z)) > 0.1 || prisms.some((q) => q.at.distanceTo(p) < 1.7)) continue;
      const e = 0.1; g.set(rock(p.x + e, p.y, p.z) - rock(p.x - e, p.y, p.z), rock(p.x, p.y + e, p.z) - rock(p.x, p.y - e, p.z), rock(p.x, p.y, p.z + e) - rock(p.x, p.y, p.z - e)).normalize();
      if (g.y < -0.3) continue;
      for (let k = 0; k < 8; k++) { const len = (k ? rng.range(0.6, 1.4) : 2.1) * rng.range(0.85, 1.15), off = V(rng.gauss(), rng.gauss(), rng.gauss()).multiplyScalar(k ? 0.27 : 0); prisms.push(prism(p.clone().add(off).addScaledVector(g, -0.3), g.clone().add(V(0, 0.45, 0)).add(V(rng.gauss(), rng.gauss(), rng.gauss()).multiplyScalar(k ? 0.42 : 0.08)), len, len * rng.range(0.1, 0.15), rng, cuts + i)); }
      i++;
    }
    return { rock, min: [-5, -1.2, -5], max: [5, 8.2, 5], cell: 0.21, coarse: 0.5, cuts, prisms, stuff: () => Stuff.Rock };
  },
};

/** Six flat sides and a point that is never quite in the middle. */
function addPrism(q: Prism, piece: number, out: { pos: number[]; nrm: number[]; info: number[]; idx: number[] }) {
  const z = V(0, 1, 0), m = new THREE.Quaternion().setFromUnitVectors(z, q.dir), n = V(), a = V(), b = V(), ring = (i: number, y: number, s: number) => V(Math.cos(q.spin + (i / 6) * TAU) * q.rad * s * (i % 2 ? 1 : 0.88), y, Math.sin(q.spin + (i / 6) * TAU) * q.rad * s * (i % 2 ? 1 : 0.88)).applyQuaternion(m).add(q.at);
  const tip = V(Math.cos(q.spin * 3) * q.rad * 0.35, q.len, Math.sin(q.spin * 3) * q.rad * 0.35).applyQuaternion(m).add(q.at);
  const face = (v: [THREE.Vector3, number][]) => {
    n.copy(a.copy(v[1]![0]).sub(v[0]![0])).cross(b.copy(v[2]![0]).sub(v[0]![0])).normalize();
    const o = out.pos.length / 3;
    for (const [p, along] of v) { out.pos.push(p.x, p.y, p.z); out.nrm.push(n.x, n.y, n.z); out.info.push(Stuff.Crystal, piece, 0, along); }
    for (let i = 2; i < v.length; i++) out.idx.push(o, o + i - 1, o + i);
  };
  for (let i = 0; i < 6; i++) {
    const top = q.len * (1 - q.blunt * (i % 2 ? 1.1 : 1.7)), next = q.len * (1 - q.blunt * ((i + 1) % 2 ? 1.1 : 1.7)), lo0 = ring(i, 0, 0.82), lo1 = ring(i + 1, 0, 0.82), hi0 = ring(i, top, 1), hi1 = ring(i + 1, next, 1);
    face([[lo1, 0], [lo0, 0], [hi0, 0.82], [hi1, 0.82]]);
    face([[hi1, 0.82], [hi0, 0.82], [tip, 1]]);
  }
}

function* grow(form: LodeForm, variant: number): Generator<void, void> {
  const rng = new Rng(hash32(0x10de, form.length * 31 + form.charCodeAt(0), variant)), P = PLANS[form](rng), out = { pos: [] as number[], nrm: [] as number[], info: [] as number[], idx: [] as number[] }, total = FORM_PIECES[form];
  const key = `${form}${variant}`, made: Partial<Form> = {}, g3 = (o: typeof out) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(o.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(o.nrm, 3)); g.setAttribute('aInfo', new THREE.Float32BufferAttribute(o.info, 4)); g.setIndex(o.idx); return g; };
  const take = (g: THREE.BufferGeometry, o: typeof out) => { const at = o.pos.length / 3, p = g.getAttribute('position').array, n = g.getAttribute('normal').array, a = g.getAttribute('aInfo').array; for (let i = 0; i < p.length; i++) { o.pos.push(p[i]!); o.nrm.push(n[i]!); } for (let i = 0; i < a.length; i++) o.info.push(a[i]!); for (const i of g.index!.array) o.idx.push(at + i); g.dispose(); };

  // From far off it is all one piece.
  const far = { pos: [] as number[], nrm: [] as number[], info: [] as number[], idx: [] as number[] };
  take(yield* sdfMesh({ sdf: P.rock, min: P.min, max: P.max, cell: [P.coarse, P.coarse, P.coarse], attrs: { aInfo: { size: 4, at: (x, y, z, o) => { o[0] = P.stuff(x, y, z); o[1] = 30; o[2] = 0; o[3] = P.aux ? P.aux(x, y, z) : 1; } } } }), far);
  for (const q of P.prisms) if (form !== 'geode' || q.len > 0.3) addPrism(q, 30, far);
  made.far = g3(far);
  yield;

  // Places for the pieces to be about: as far from each other as they can get.
  const inside: THREE.Vector3[] = [];
  for (let i = 0; i < 90000 && inside.length < 900; i++) { const x = rng.range(P.min[0], P.max[0]), y = rng.range(-0.25, P.max[1]), z = rng.range(P.min[2], P.max[2]); if (P.rock(x, y, z) < -0.05) inside.push(V(x, y, z)); if (i % 400 === 0) yield; }
  const seeds = [inside.reduce((a, b) => (b.y > a.y ? b : a))];
  while (seeds.length < P.cuts) { let best = inside[0]!, far = -1; for (const p of inside) { let d = 9e9; for (const s of seeds) d = Math.min(d, p.distanceToSquared(s)); d *= 0.6 + 0.4 * ((p.x * 7.7 + p.z * 3.3 + 100) % 1); if (d > far) { far = d; best = p; } } seeds.push(best); }
  // Broken along lines that are not quite straight.
  const bend = (x: number, y: number, z: number, o: THREE.Vector3) => o.set(x + 0.09 * Math.sin(y * 3.1 + z * 1.7), y + 0.08 * Math.sin(x * 2.7 + z * 2.2), z + 0.09 * Math.sin(x * 2.9 - y * 2.3)), w = V();
  const gap = seeds.map((s, i) => seeds.map((t, j) => (i === j ? null : { x: (t.x - s.x), y: (t.y - s.y), z: (t.z - s.z), l: s.distanceTo(t), m: (t.lengthSq() - s.lengthSq()) / 2 })));
  const cell = (i: number, x: number, y: number, z: number) => { bend(x, y, z, w); let d = -9; for (const q of gap[i]!) if (q) d = Math.max(d, (w.x * q.x + w.y * q.y + w.z * q.z - q.m) / q.l); return d; };
  const box = seeds.map(() => ({ lo: V(9, 9, 9), hi: V(-9, -9, -9) })), step = P.cell * 2.4;
  for (let z = P.min[2]; z < P.max[2]; z += step) { for (let y = P.min[1]; y < P.max[1]; y += step) for (let x = P.min[0]; x < P.max[0]; x += step) { if (P.rock(x, y, z) > step) continue; bend(x, y, z, w); let k = 0, d = 9e9; seeds.forEach((s, i) => { const e = s.distanceToSquared(w); if (e < d) { d = e; k = i; } }); w.set(x, y, z); box[k]!.lo.min(w); box[k]!.hi.max(w); } yield; }
  const pieces: Piece[] = [], blank = (from: number): Piece => ({ x: 0, y: 0, z: 0, r: 0, lo: 9, hi: -9, from, to: from, foot: false, by: [], bulk: 1 });
  for (let i = 0; i < total; i++) {
    const it = blank(out.idx.length), first = out.pos.length / 3;
    if (i < P.cuts) {
      const b = box[i]!, m = step * 1.1, c = P.cell;
      take(yield* sdfMesh({
        sdf: (x, y, z) => Math.max(P.rock(x, y, z), cell(i, x, y, z) + 0.008), min: [b.lo.x - m, b.lo.y - m, b.lo.z - m], max: [b.hi.x + m, b.hi.y + m, b.hi.z + m], cell: [c, c, c],
        attrs: { aInfo: { size: 4, at: (x, y, z, o) => { const d = cell(i, x, y, z) + 0.008, r = P.rock(x, y, z); o[0] = P.stuff(x, y, z); o[1] = i; o[2] = r < d - 0.02 ? 1 : 0; o[3] = P.aux ? P.aux(x, y, z) : saturate(-d / 0.22); } } },
      }), out);
    }
    for (const q of P.prisms) if (q.piece === i || (q.piece < 0 && i < P.cuts && seeds.reduce((a, s, k) => (s.distanceToSquared(q.at) < seeds[a]!.distanceToSquared(q.at) ? k : a), 0) === i)) addPrism(q, i, out);
    it.to = out.idx.length;
    const n = out.pos.length / 3 - first;
    for (let k = first; k < first + n; k++) { const y = out.pos[k * 3 + 1]!; it.x += out.pos[k * 3]! / n; it.y += y / n; it.z += out.pos[k * 3 + 2]! / n; it.lo = Math.min(it.lo, y); it.hi = Math.max(it.hi, y); }
    // As wide as most of it, not as the one corner that sticks out.
    let wide = 0; for (let k = first; k < first + n; k++) wide += Math.hypot(out.pos[k * 3]! - it.x, out.pos[k * 3 + 2]! - it.z) / Math.max(1, n);
    it.r = wide * 1.22; it.foot = i < P.cuts && it.lo < -0.12; it.bulk = i < P.cuts ? 1 : 0.7;
    pieces.push(it);
    yield;
  }
  const near = pieces.reduce((a, p) => a + p.r, 0) / pieces.length;
  pieces.forEach((p, i) => pieces.forEach((q, j) => { if (i !== j && (i < P.cuts || j < P.cuts) && Math.hypot(p.x - q.x, p.z - q.z) < Math.max(p.r + q.r, near) * 1.02 && p.lo < q.hi + 0.1 && q.lo < p.hi + 0.1) p.by.push(j); }));
  // Whatever stands on nothing by its own account stands on the nearest thing.
  pieces.forEach((p, i) => { if (!p.foot && !p.by.length) { const j = pieces.map((q, k) => ({ k, d: k === i ? 99 : Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z) })).sort((a, b) => a.d - b.d)[0]!.k; p.by.push(j); pieces[j]!.by.push(i); } });
  made.near = g3(out); made.pieces = pieces;
  made.reach = pieces.reduce((r, p) => Math.max(r, Math.hypot(p.x, p.z) + p.r), 0); made.high = pieces.reduce((r, p) => Math.max(r, p.hi), 0);
  DONE.set(key, made as Form); ASKED.delete(key);
}

const DONE = new Map<string, Form>(), ASKED = new Map<string, { rank: number }>(), WORK = new SlowWork();
/** A shape, or null while it is being made. `rank` is how badly it is wanted: less is sooner. */
export function lodeForm(form: LodeForm, variant: number, rank = 0): Form | null {
  const key = `${form}${variant}`, have = DONE.get(key);
  if (have) return have;
  const q = ASKED.get(key);
  if (q) q.rank = Math.min(q.rank, rank);
  else { const r = { rank }; ASKED.set(key, r); WORK.add(grow(form, variant), () => r.rank); }
  return null;
}
/** Gets on with it for a few milliseconds. */
export const growForms = (ms: number) => { if (!WORK.idle) WORK.run(ms); };
/** For tests, and for anybody who cannot wait. */
export function formNow(form: LodeForm, variant: number): Form { for (;;) { const f = lodeForm(form, variant); if (f) return f; WORK.run(1000); } }

// ---- Hitting them

const ab = V(), ac = V(), pv = V(), tv = V(), qv = V();
/** First triangle of what is still standing along a line, the form's own axes. `gone` has a bit for each piece that is not. */
export function castForm(f: Form, gone: number, from: THREE.Vector3, dir: THREE.Vector3, max: number, normal: THREE.Vector3): { d: number; piece: number } | null {
  const p = f.near.getAttribute('position').array as Float32Array, ix = f.near.index!.array;
  let best = max, hit = -1, tri = 0;
  f.pieces.forEach((q, i) => {
    if (gone & (1 << i) || q.to === q.from) return;
    // A ball round it first.
    const cx = q.x - from.x, cy = (q.lo + q.hi) / 2 - from.y, cz = q.z - from.z, t = cx * dir.x + cy * dir.y + cz * dir.z, r2 = (q.r * 1.75) ** 2 + ((q.hi - q.lo) / 2) ** 2 + 0.05, off = cx * cx + cy * cy + cz * cz - t * t;
    if (off > r2 || t + Math.sqrt(r2) < 0 || t - Math.sqrt(r2) > best) return;
    for (let k = q.from; k < q.to; k += 3) {
      const a = ix[k]! * 3, b = ix[k + 1]! * 3, c = ix[k + 2]! * 3;
      ab.set(p[b]! - p[a]!, p[b + 1]! - p[a + 1]!, p[b + 2]! - p[a + 2]!); ac.set(p[c]! - p[a]!, p[c + 1]! - p[a + 1]!, p[c + 2]! - p[a + 2]!);
      const det = ab.dot(pv.crossVectors(dir, ac));
      if (det < 1e-9) continue;
      const u = tv.set(from.x - p[a]!, from.y - p[a + 1]!, from.z - p[a + 2]!).dot(pv);
      if (u < 0 || u > det) continue;
      const v = dir.dot(qv.crossVectors(tv, ab));
      if (v < 0 || u + v > det) continue;
      const d = ac.dot(qv) / det;
      if (d > 0 && d < best) { best = d; hit = i; tri = k; }
    }
  });
  if (hit < 0) return null;
  const a = ix[tri]! * 3, b = ix[tri + 1]! * 3, c = ix[tri + 2]! * 3;
  ab.set(p[b]! - p[a]!, p[b + 1]! - p[a + 1]!, p[b + 2]! - p[a + 2]!); ac.set(p[c]! - p[a]!, p[c + 1]! - p[a + 1]!, p[c + 2]! - p[a + 2]!);
  normal.crossVectors(ab, ac).normalize();
  return { d: best, piece: hit };
}
/** Pieces with nothing left under them, as bits: whatever cannot be reached from the ground through its neighbours. */
export function hanging(f: Form, gone: number): number {
  let held = 0;
  const go = f.pieces.flatMap((p, i) => (p.foot && !(gone & (1 << i)) ? [i] : []));
  for (const i of go) held |= 1 << i;
  while (go.length) for (const j of f.pieces[go.pop()!]!.by) if (!((gone | held) & (1 << j))) { held |= 1 << j; go.push(j); }
  return ((1 << f.pieces.length) - 1) & ~gone & ~held;
}

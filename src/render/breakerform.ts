import * as THREE from 'three';
import { TAU, clamp, type Rgb, type Vec3 } from '../core/math';
import { Rng } from '../core/rng';
import { Kit, type Prof } from './stationkit';

/**
 * The body of a Quiet Engine: a broken shell of armour round a caged ember, petals toward its target, a halo and a
 * trailing stem. Everything is one mesh cut into pieces that move by themselves, so it can open, turn and fall apart
 * without costing more to draw. Forward is +Z.
 */

/** What the skin shader makes of a surface. */
export const S = { armour: 0, floor: 1, lining: 2, bar: 3, glow: 4, block: 5 } as const;
export const MAX_PIECES = 48;

type Surf = (a: number, b: number, h: number, out: THREE.Vector3) => THREE.Vector3;
/** A curved patch: a runs 0 to 1 along, b -1 to 1 across, h is height above it in metres. */
interface Sheet { at: Surf; mask: Uint8Array; na: number; nb: number; T: number }
export interface Piece {
  kind: 'frame' | 'ring' | 'halo' | 'petal' | 'emitter' | 'plate';
  /** Middle at rest, and which way it leaves when everything comes apart. */
  mid: THREE.Vector3;
  size: number;
  sheet?: Sheet;
  /** Rings and halos: radius, half width, half thickness, and the arc that is left. */
  band?: { r: number; w: number; t: number; a0: number; a1: number };
  axis: THREE.Vector3;
  pivot: THREE.Vector3;
}
/** A flat bit of armour that small machinery can stand on. */
export interface Lot { p: THREE.Vector3; up: THREE.Vector3; along: THREE.Vector3; w: number; d: number; piece: number; seed: number; bend: number }

export interface Look { R: number; seed: number; armour: Rgb; dark: Rgb; accent: Rgb; petals: number; tail: number; missing: number }

const v0 = new THREE.Vector3(), v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3(), n0 = new THREE.Vector3(), n1 = new THREE.Vector3();
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

export class Form {
  readonly main = new Kit();
  /** Second-size blocks, left out from far away. */
  readonly fine = new Kit();
  readonly pieces: Piece[] = [];
  readonly lots: Lot[] = [];
  /** Struts and spines as capsules, for keeping clear of. */
  readonly rods: { a: THREE.Vector3; b: THREE.Vector3; r: number }[] = [];
  private rng: Rng;
  private piece = 0;
  private k = this.main;

  constructor(readonly look: Look) { this.rng = new Rng(look.seed); }

  private add(kind: Piece['kind'], mid: THREE.Vector3, size: number, o: Partial<Piece> = {}): number {
    this.piece = this.pieces.length;
    this.pieces.push({ kind, mid, size, axis: V(0, 0, 1), pivot: V(), ...o });
    return this.piece;
  }
  /** Stamps piece number, place along the piece, shade and glow on what a Kit call just made. */
  private mark(from: number, along = 0.5, ao = 1) {
    const k = this.k;
    for (let i = from; i < k.nv; i++) { k.nor[i * 4 + 3] = this.piece; k.lit[i * 4] = along * 255; k.lit[i * 4 + 1] = ao * 255; k.lit[i * 4 + 2] = 0; }
  }
  private vert(p: THREE.Vector3, n: THREE.Vector3, u: number, v: number, along: number, ao: number): number {
    const k = this.k, i = k.vert(p.x, p.y, p.z, n.x, n.y, n.z, u, v);
    k.nor[i * 4 + 3] = this.piece;
    k.lit[i * 4] = clamp(along, 0, 1) * 255; k.lit[i * 4 + 1] = ao * 255; k.lit[i * 4 + 2] = 0;
    return i;
  }
  /** One quad facing `n`, whichever way round its corners come. */
  private quad(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3, na: THREE.Vector3, along: number, ao0 = 1, ao1 = ao0, u0 = 0) {
    const w = a.distanceTo(b), h = a.distanceTo(d), s = v3.copy(b).sub(a).cross(n1.copy(d).sub(a)).dot(na) >= 0;
    const i = this.vert(a, na, u0, 0, along, ao0);
    this.vert(b, na, u0 + w, 0, along, ao0); this.vert(c, na, u0 + w, h, along, ao1); this.vert(d, na, u0, h, along, ao1);
    if (s) { this.k.face(i, i + 1, i + 2); this.k.face(i, i + 2, i + 3); } else { this.k.face(i, i + 2, i + 1); this.k.face(i, i + 3, i + 2); }
  }

  /** A raised slab on a sheet: domed top, chamfered rim, walls. */
  private panel(at: Surf, a0: number, a1: number, b0: number, b1: number, h0: number, h1: number, bev: number, na: number, nb: number) {
    const am = (a0 + a1) / 2, bm = (b0 + b1) / 2, La = at(a0, bm, h1, V()).distanceTo(at(a1, bm, h1, v1)), Lb = at(am, b0, h1, V()).distanceTo(at(am, b1, h1, v1));
    const ia = (bev / La) * (a1 - a0), ib = (bev / Lb) * (b1 - b0), base = this.k.nv, up = V(), p = V();
    const flip = at(a1, bm, h1, V()).sub(at(a0, bm, h1, v1)).cross(at(am, b1, h1, V()).sub(at(am, b0, h1, v1))).dot(at(am, bm, h1 + 1, V()).sub(at(am, bm, h1, v1))) < 0;
    for (let j = 0; j <= nb; j++) for (let i = 0; i <= na; i++) {
      const a = a0 + ia + ((a1 - a0 - 2 * ia) * i) / na, b = b0 + ib + ((b1 - b0 - 2 * ib) * j) / nb;
      at(a, b, h1, p); at(a, b, h1 + 1, up).sub(p).normalize();
      this.vert(p, up, (i / na) * La, (j / nb) * Lb, a, 1);
    }
    for (let j = 0; j < nb; j++) for (let i = 0; i < na; i++) {
      const q = base + j * (na + 1) + i, r = q + na + 1;
      if (flip) { this.k.face(q, r + 1, q + 1); this.k.face(q, r, r + 1); } else { this.k.face(q, q + 1, r + 1); this.k.face(q, r + 1, r); }
    }
    // Round the rim, corner to corner.
    const rim: [number, number, number, number][] = [];
    for (let i = 0; i < na; i++) rim.push([i / na, 0, (i + 1) / na, 0]);
    for (let j = 0; j < nb; j++) rim.push([1, j / nb, 1, (j + 1) / nb]);
    for (let i = na; i > 0; i--) rim.push([i / na, 1, (i - 1) / na, 1]);
    for (let j = nb; j > 0; j--) rim.push([0, j / nb, 0, (j - 1) / nb]);
    const mid = at(am, bm, h1, V()), A = (s: number, i: number) => a0 + i + (a1 - a0 - 2 * i) * s, B = (t: number, i: number) => b0 + i + (b1 - b0 - 2 * i) * t;
    let run = 0;
    for (const [s0, t0, s1, t1] of rim) {
      const o0 = at(A(s0, 0), B(t0, 0), h1 - bev, V()), o1 = at(A(s1, 0), B(t1, 0), h1 - bev, V()), i0 = at(A(s0, ia), B(t0, ib), h1, V()), i1 = at(A(s1, ia), B(t1, ib), h1, V());
      const g0 = at(A(s0, 0), B(t0, 0), h0, V()), g1 = at(A(s1, 0), B(t1, 0), h0, V());
      const side = o1.clone().sub(o0).cross(v1.copy(g0).sub(o0)).normalize(); if (side.dot(v2.copy(o0).sub(mid)) < 0) side.negate();
      const top = v0.copy(side).add(at(A(s0, 0), B(t0, 0), h1 + 1, v1).sub(at(A(s0, 0), B(t0, 0), h1, v2))).normalize().clone(), al = A(s0, 0);
      this.quad(g0, g1, o1, o0, side, al, 0.35, 1, run);
      this.quad(o0, o1, i1, i0, top, al, 1, 1, run);
      run += o0.distanceTo(o1);
    }
  }

  /** A thick curved plate with some of it gone, dressed in panels on both faces. */
  private plate(at: Surf, T: number, na: number, nb: number, gone: (a: number, b: number) => boolean, grain: number, bend: number, dress: (a: number, b: number) => number = () => 1): Sheet {
    const { look, rng } = this, R = look.R, mask = new Uint8Array(na * nb), up = V();
    for (let i = 0; i < na; i++) for (let j = 0; j < nb; j++) mask[i * nb + j] = gone((i + 0.5) / na, ((j + 0.5) / nb) * 2 - 1) ? 0 : 1;
    const on = (i: number, j: number) => i >= 0 && j >= 0 && i < na && j < nb && mask[i * nb + j]!;
    const P = (i: number, j: number, h: number) => at(i / na, (j / nb) * 2 - 1, h, V());
    for (let i = 0; i < na; i++) for (let j = 0; j < nb; j++) {
      if (!on(i, j)) continue;
      const al = (i + 0.5) / na;
      at(al, ((j + 0.5) / nb) * 2 - 1, 1, up).sub(at(al, ((j + 0.5) / nb) * 2 - 1, 0, v1)).normalize();
      this.k.mat(look.dark, S.floor, rng.next());
      this.quad(P(i, j, 0), P(i + 1, j, 0), P(i + 1, j + 1, 0), P(i, j + 1, 0), up.clone(), al);
      this.k.mat(look.dark, S.lining, rng.next());
      this.quad(P(i, j, -T), P(i + 1, j, -T), P(i + 1, j + 1, -T), P(i, j + 1, -T), up.clone().negate(), al);
      const c = at(al, ((j + 0.5) / nb) * 2 - 1, -T / 2, V());
      for (const [di, dj, e0, e1] of [[-1, 0, [i, j], [i, j + 1]], [1, 0, [i + 1, j], [i + 1, j + 1]], [0, -1, [i, j], [i + 1, j]], [0, 1, [i, j + 1], [i + 1, j + 1]]] as const) {
        if (on(i + di, j + dj)) continue;
        const p = P(e0[0], e0[1], -T), q = P(e1[0], e1[1], -T), r = P(e1[0], e1[1], 0), s = P(e0[0], e0[1], 0), n = q.clone().sub(p).cross(v1.copy(s).sub(p)).normalize();
        if (n.dot(v2.copy(p).sub(c)) < 0) n.negate();
        this.quad(p, q, r, s, n, al);
      }
    }
    // Whole panels only: torn metal goes back to the last joint.
    const whole = (a0: number, a1: number, b0: number, b1: number) => {
      for (let i = Math.floor(a0 * na + 1e-3); i < Math.ceil(a1 * na - 1e-3); i++) for (let j = Math.floor(((b0 + 1) / 2) * nb + 1e-3); j < Math.ceil(((b1 + 1) / 2) * nb - 1e-3); j++) if (!on(i, j)) return false;
      return true;
    };
    for (const face of [1, -1]) {
      const sf: Surf = face > 0 ? at : (a, b, h, o) => at(a, b, -T - h, o), cut = grain * (face > 0 ? 1 : 1.7);
      const split = (a0: number, a1: number, b0: number, b1: number, d: number) => {
        const am = (a0 + a1) / 2, bm = (b0 + b1) / 2, wa = sf(am, bm, 0, v0).distanceTo(sf(a0, bm, 0, v1)) + v0.distanceTo(sf(a1, bm, 0, v1)), wb = sf(am, b0, 0, V()).distanceTo(sf(am, b1, 0, v1));
        if (Math.max(wa, wb) > cut * R * (d < 2 ? 0.8 : rng.range(0.75, 1.5)) * (0.7 + 0.6 * dress(am, bm))) {
          const t = rng.range(0.36, 0.64), g = (d < 1 ? 0.0085 : d < 3 ? 0.005 : 0.0028) * R;
          if (wa > wb) { const m = a0 + (a1 - a0) * t, e = (g / wa) * (a1 - a0); split(a0, m - e, b0, b1, d + 1); split(m + e, a1, b0, b1, d + 1); }
          else { const m = b0 + (b1 - b0) * t, e = (g / wb) * (b1 - b0); split(a0, a1, b0, m - e, d + 1); split(a0, a1, m + e, b1, d + 1); }
          return;
        }
        if (Math.min(wa, wb) < 0.012 * R || !whole(a0, a1, b0, b1)) return;
        const pit = rng.chance(face > 0 ? 0.075 : 0.3), hi = pit ? 0 : rng.pick([0.006, 0.009, 0.009, 0.014, 0.022]) * R * (face > 0 ? 1 : 0.7), seed = rng.next();
        if (!pit) {
          const c = rng.chance(0.045) ? look.accent : look.armour, q = face > 0 ? rng.range(0.72, 1.12) : rng.range(0.4, 0.75);
          this.k = this.main;
          this.k.mat([c[0] * q, c[1] * q, c[2] * q], face > 0 ? S.armour : S.lining, seed);
          this.panel(sf, a0, a1, b0, b1, -0.001 * R, hi, 0.0021 * R, Math.max(1, Math.min(4, Math.round(wa / (0.07 * R)))), Math.max(1, Math.min(4, Math.round(wb / (0.07 * R)))));
          if (face > 0) {
            const p = sf(am, bm, hi, V()), u = sf(am, bm, hi + 1, V()).sub(p).normalize(), al = sf(a1, bm, hi, V()).sub(sf(a0, bm, hi, v1)); al.addScaledVector(u, -al.dot(u)).normalize();
            this.lots.push({ p, up: u, along: al, w: wa * 0.94, d: wb * 0.94, piece: this.piece, seed: Math.floor(seed * 1e9), bend });
          }
        }
        // Big blocks on the armour, ranks of machinery in the gaps where a panel is missing.
        this.k = this.fine;
        const rows = pit && face > 0, n = rows ? 5 + Math.floor((wa / R) * 55) : Math.floor(rng.range(0, 3.4) * (face > 0 ? 1.7 : 1.1));
        for (let i = 0; i < n; i++) {
          const la = rows ? (0.62 * wa) / n / wa : rng.range(0.08, 0.34), lb = rows ? rng.range(0.7, 0.92) : rng.range(0.07, 0.3), ca = rows ? (i + 0.5) / n : rng.range(la * 0.6, 1 - la * 0.6), cb = rows ? 0.5 : rng.range(lb * 0.6, 1 - lb * 0.6);
          const h = rows ? rng.range(0.004, 0.012) * R : rng.range(0.0025, 0.011) * R * (rng.chance(0.1) ? 2.4 : 1), A = (t: number) => a0 + (a1 - a0) * t, B = (t: number) => b0 + (b1 - b0) * t;
          this.k.mat(rows ? look.dark : look.armour, S.block, rng.next());
          this.panel(sf, A(ca - la / 2), A(ca + la / 2), B(cb - lb / 2), B(cb + lb / 2), hi - 0.002 * R, hi + h, 0.0008 * R, 1, 1);
          if (!rows && rng.chance(0.4)) this.panel(sf, A(ca - la * 0.3), A(ca + la * 0.2), B(cb - lb * 0.25), B(cb + lb * 0.3), hi + h - 0.001 * R, hi + h * 1.8, 0.0006 * R, 1, 1);
        }
        this.k = this.main;
      };
      const e = 0.004;
      split(e, 1 - e, -1 + e * 2, 1 - e * 2, 0);
    }
    return { at, mask, na, nb, T };
  }

  /** A square bar bent through points, `ups` saying which way its thickness goes. */
  private bend(pts: THREE.Vector3[], ups: THREE.Vector3[], w: number, t: number) {
    const ring = pts.map((p, i) => {
      const d = V().copy(pts[Math.min(i + 1, pts.length - 1)]!).sub(pts[Math.max(i - 1, 0)]!).normalize(), s = d.cross(ups[i]!).normalize().multiplyScalar(w / 2), u = ups[i]!.clone().multiplyScalar(t / 2);
      return [p.clone().sub(s).sub(u), p.clone().add(s).sub(u), p.clone().add(s).add(u), p.clone().sub(s).add(u)];
    });
    let run = 0;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = ring[i]!, b = ring[i + 1]!, m = pts[i]!.clone().add(pts[i + 1]!).multiplyScalar(0.5);
      for (let j = 0; j < 4; j++) {
        const k = (j + 1) % 4, n = n0.copy(a[j]!).add(a[k]!).add(b[j]!).add(b[k]!).multiplyScalar(0.25).sub(m).normalize().clone();
        this.quad(a[j]!, b[j]!, b[k]!, a[k]!, n, i / pts.length, 1, 1, run);
      }
      run += pts[i]!.distanceTo(pts[i + 1]!);
    }
    for (const e of [0, pts.length - 1]) { const r = ring[e]!; this.quad(r[0]!, r[1]!, r[2]!, r[3]!, V().copy(pts[e]!).sub(pts[e ? e - 1 : 1]!).normalize(), 0); }
  }
  private rod(a: THREE.Vector3, b: THREE.Vector3, r: number, r2 = r, n = 8) {
    const from = this.k.nv;
    this.k.rod(a.toArray() as Vec3, b.toArray() as Vec3, r, n, r2, true);
    this.mark(from);
    this.rods.push({ a: a.clone(), b: b.clone(), r: Math.max(r, r2) });
  }
  private lathe(prof: Prof[], n: number, m: THREE.Matrix4, along = 0.5) {
    const from = this.k.nv;
    this.k.in(m, () => this.k.lathe(prof, n, { crease: 0.5 }));
    this.mark(from, along);
  }

  /** Outline of the shell: round behind, drawn to a point in front. th is the angle from +Z. */
  private rho(th: number) { return this.look.R * (1 + 0.3 * Math.exp(-((th / 0.6) ** 2)) + 0.1 * Math.exp(-(((Math.PI - th) / 0.5) ** 2))); }
  private polar(th: number, ph: number, h: number, o: THREE.Vector3) { const r = this.rho(th) + h, s = Math.sin(th); return o.set(Math.cos(ph) * s * r, Math.sin(ph) * s * r, Math.cos(th) * r); }

  *build(): Generator<void, void> {
    const { look, rng } = this, { R } = look;
    yield* this.frame();
    // Three rings turning inside, out of step.
    const ringAt = (r: number, w: number): Surf => (a, b, h, o) => { const t = a * TAU, q = r + h; return o.set(Math.cos(t) * q, Math.sin(t) * q, b * w); };
    [0.43, 0.565, 0.71].forEach((f, i) => {
      const r = f * R, w = (0.055 - i * 0.006) * R, t = 0.026 * R;
      const tilt = new THREE.Vector3(rng.range(-1, 1), rng.range(-1, 1), rng.range(-0.3, 0.3)).normalize();
      this.add('ring', V(), r, { band: { r: r - t / 2, w, t: t * 0.9, a0: 0, a1: 1 }, axis: tilt });
      this.plate(ringAt(r, w), t, 72, 2, () => false, 0.12, r);
    });
    yield;
    // The halo: too big for the rest of it, and no longer whole.
    const hr = 1.56 * R, hw = 0.05 * R, bits = [[0.02, 0.4], [0.425, 0.61], [0.66, 0.86]] as const;
    for (const [a0, a1] of bits) {
      const s: Surf = (a, b, h, o) => { const t = (a0 + (a1 - a0) * a) * TAU, q = hr + h; return o.set(Math.cos(t) * q, Math.sin(t) * q, -0.16 * R + b * hw * (1 - 0.25 * Math.sin(a * Math.PI))); };
      this.add('halo', s(0.5, 0, 0, V()), hr * (a1 - a0) * 3, { band: { r: hr - 0.014 * R, w: hw, t: 0.03 * R, a0, a1 } });
      const n = Math.round((a1 - a0) * 130), ragged = rng.range(0, 9);
      this.plate(s, 0.028 * R, n, 3, (a, b) => (a < 2.5 / n || a > 1 - 2.5 / n) && Math.sin((b + a) * 17 + ragged) > -0.1, 0.13, hr);
    }
    yield;
    // Petals, hinged at the waist, each with an emitter at its tip.
    const N = look.petals;
    for (let i = 0; i < N; i++) {
      const pc = (i / N) * TAU + 0.26, half = Math.PI / N;
      const s: Surf = (a, b, h, o) => { const th = 1.5 - 1.34 * a; return this.polar(th, pc + b * half * (0.965 - 0.12 * a - 0.55 * a ** 5), h, o); };
      const pivot = s(0, 0, -0.03 * R, V()), axis = V(-Math.sin(pc), Math.cos(pc), 0), hurt = rng.chance(0.35), bite = rng.range(0.25, 0.7), sd = rng.chance(0.5) ? 1 : -1;
      this.add('petal', s(0.5, 0, 0, V()), 0.62 * R, { pivot, axis });
      this.pieces[this.piece]!.sheet = this.plate(s, 0.05 * R, 18, 10, (a, b) => hurt && b * sd > 0.55 - 0.5 * Math.exp(-(((a - bite) / 0.07) ** 2)) && Math.abs(a - bite) < 0.13, 0.115, R);
      // A keel down the back of each.
      this.k.mat(look.armour, S.bar, rng.next());
      const line = Array.from({ length: 15 }, (_, q) => s(0.08 + (q / 14) * 0.9, 0, 0.026 * R, V())), ups = line.map((_, q) => s(0.08 + (q / 14) * 0.9, 0, 1, V()).sub(s(0.08 + (q / 14) * 0.9, 0, 0, v1)).normalize());
      this.bend(line, ups, 0.034 * R, 0.05 * R);
      this.emitter(s, pivot, axis);
      yield;
    }
    // Behind the waist, loose courses of plates that no longer quite meet.
    const rows = [[1.56, 2.02, 7, 0], [2.07, 2.52, 6, 0.4], [2.57, 2.95, 4, 0.1]] as const;
    let torn = 0;
    for (const [t0, t1, n, off] of rows) for (let i = 0; i < n; i++) {
      const pc = ((i + off) / n) * TAU + 0.26, half = (Math.PI / n) * 0.965, lift = rng.range(-0.02, 0.03) * R;
      const broken = rng.chance(look.missing) || (t0 > 2 && torn < 1), sx = rng.pick([1, -1]), lv = broken ? rng.range(0.12, 0.65) : 9, ph = rng.range(0, 9);
      if (broken) torn++;
      const s: Surf = (a, b, h, o) => this.polar(t0 + (t1 - t0) * a, pc + b * half, h + lift, o);
      const mid = s(0.5, 0, 0, V());
      this.add('plate', mid, (t1 - t0) * R * 0.8, { pivot: mid.clone(), axis: V(-Math.sin(pc), Math.cos(pc), 0) });
      this.pieces[this.piece]!.sheet = this.plate(s, 0.055 * R, 10, 14, (a, b) => a * 0.75 + b * sx * 0.45 + 0.17 * Math.sin(b * 9 + ph) + 0.12 * Math.sin(a * 21 + ph * 3) > lv, 0.12, R);
      // Ribs show where the armour has gone.
      this.k.mat(look.dark, S.bar, rng.next());
      for (let q = 0; q < 4; q++) {
        const b = -0.8 + q * 0.533, pts = Array.from({ length: 7 }, (_, j) => s(0.02 + (j / 6) * 0.96, b, -0.028 * R, V())), up = pts.map((p) => p.clone().normalize());
        this.bend(pts, up, 0.012 * R, 0.03 * R);
      }
      for (let q = 0; q < 3; q++) {
        const a = 0.12 + q * 0.38, pts = Array.from({ length: 9 }, (_, j) => s(a, -0.98 + (j / 8) * 1.96, -0.03 * R, V())), up = pts.map((p) => p.clone().normalize());
        this.bend(pts, up, 0.009 * R, 0.018 * R);
      }
      if (i % 3 === 2) yield;
    }
  }

  /** What holds it together: cage, axle, hub, struts, and the stem it drags behind. */
  private *frame(): Generator<void, void> {
    const { look, rng } = this, { R } = look;
    this.add('frame', V(0, 0, -0.5 * R), R);
    this.k.mat(look.dark, S.bar, 0.3);
    const cage = 0.255 * R;
    for (let i = 0; i < 8; i++) {
      const p = (i / 8) * TAU, pts: THREE.Vector3[] = [], ups: THREE.Vector3[] = [];
      for (let j = 0; j <= 12; j++) { const th = 0.42 + (j / 12) * 2.45, d = V(Math.cos(p + th * 0.5) * Math.sin(th), Math.sin(p + th * 0.5) * Math.sin(th), Math.cos(th)); pts.push(d.clone().multiplyScalar(cage)); ups.push(d); }
      this.bend(pts, ups, 0.013 * R, 0.02 * R);
    }
    for (const th of [0.42, 1.2, 2.1]) {
      const pts: THREE.Vector3[] = [], ups: THREE.Vector3[] = [];
      for (let j = 0; j <= 32; j++) { const p = (j / 32) * TAU, d = V(Math.cos(p) * Math.sin(th), Math.sin(p) * Math.sin(th), Math.cos(th)); pts.push(d.clone().multiplyScalar(cage * 1.03)); ups.push(d); }
      this.bend(pts, ups, 0.016 * R, 0.014 * R);
    }
    // Lathe runs along Y: lay it back along -Z.
    const back = new THREE.Matrix4().makeRotationX(-Math.PI / 2);
    this.k.mat(look.dark, S.block, 0.6);
    this.lathe([[0, 0.22 * R], [0.07 * R, 0.23 * R], [0.075 * R, 0.4 * R], [0.05 * R, 0.42 * R], [0.05 * R, 0.62 * R], [0.12 * R, 0.66 * R], [0.13 * R, 0.76 * R], [0.09 * R, 0.8 * R], [0.09 * R, 0.9 * R], [0.24 * R, 0.96 * R], [0.27 * R, 1.06 * R], [0.2 * R, 1.16 * R], [0.1 * R, 1.2 * R], [0, 1.2 * R]], 28, back);
    this.rods.push({ a: V(0, 0, -0.24 * R), b: V(0, 0, -0.9 * R), r: 0.1 * R }, { a: V(0, 0, -1.04 * R), b: V(0, 0, -1.08 * R), r: 0.25 * R });
    for (let i = 0; i < 12; i++) {
      const p = (i / 12) * TAU + 0.1, th = i % 2 ? 2.25 : 1.72, a = V(Math.cos(p) * 0.12 * R, Math.sin(p) * 0.12 * R, -0.71 * R), b = this.polar(th, p, -0.07 * R, V());
      this.k.mat(look.dark, S.bar, rng.next());
      this.rod(a, b, 0.014 * R, 0.009 * R);
    }
    yield;
    // Five spines, none the same length, as if something had been cut away.
    for (let i = 0; i < 5; i++) {
      const p = (i / 5) * TAU + 0.5, L = (0.35 + 0.75 * rng.next() ** 1.5) * look.tail * R, a = V(Math.cos(p) * 0.17 * R, Math.sin(p) * 0.17 * R, -1.1 * R), b = V(Math.cos(p) * (0.17 * R + L * 0.16), Math.sin(p) * (0.17 * R + L * 0.16), -1.1 * R - L);
      this.k.mat(look.armour, S.bar, rng.next());
      this.rod(a, b, 0.035 * R, 0.006 * R, 6);
      const n = Math.floor(L / (0.13 * R));
      for (let j = 1; j < n; j++) {
        const c = a.clone().lerp(b, j / n), s = 0.05 * R * (1 - (0.7 * j) / n), from = this.k.nv;
        this.k.mat(look.dark, S.block, rng.next());
        this.k.at(c.x, c.y, c.z, () => this.k.box(0, -s * 0.5, 0, s * rng.range(1.4, 2.6), s, s * 0.7, s * 0.1), rng.range(0, 1), 1.4, p);
        this.mark(from);
      }
    }
  }

  /** Three claws round a crystal, reaching past the tip of a petal. */
  private emitter(s: Surf, pivot: THREE.Vector3, axis: THREE.Vector3) {
    const { look, rng } = this, { R } = look, tip = s(1, 0, -0.012 * R, V()), along = s(1, 0, 0, V()).sub(s(0.93, 0, 0, v1)).normalize(), up = s(1, 0, 1, V()).sub(s(1, 0, 0, v1)).normalize();
    const dir = along.multiplyScalar(0.72).addScaledVector(up, 0.7).normalize(), mid = tip.clone().addScaledVector(dir, 0.115 * R);
    this.add('emitter', mid, 0.09 * R, { pivot, axis });
    const m = new THREE.Matrix4().compose(tip, new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), dir), V(1, 1, 1));
    this.k.mat(look.dark, S.block, rng.next());
    this.lathe([[0, -0.03 * R], [0.05 * R, -0.03 * R], [0.056 * R, 0], [0.04 * R, 0.022 * R], [0.024 * R, 0.028 * R], [0, 0.03 * R]], 18, m, 1);
    for (let i = 0; i < 3; i++) {
      const p = (i / 3) * TAU, pts: THREE.Vector3[] = [], ups: THREE.Vector3[] = [];
      for (let j = 0; j <= 8; j++) { const t = j / 8, r = (0.045 + 0.03 * Math.sin(t * 2.7)) * R * (1 - 0.35 * t * t); pts.push(V(Math.cos(p) * r, t * 0.2 * R, Math.sin(p) * r).applyMatrix4(m)); ups.push(V(Math.cos(p), 0.2, Math.sin(p)).normalize().transformDirection(m)); }
      this.k.mat(look.armour, S.bar, rng.next());
      this.bend(pts, ups, 0.014 * R, 0.011 * R);
    }
    this.k.mat([1, 1, 1], S.glow, rng.next());
    this.lathe([[0, 0.045 * R], [0.021 * R, 0.09 * R], [0.024 * R, 0.12 * R], [0, 0.2 * R]], 6, m, 1);
  }
}

/** Small machinery to scatter near the camera: a stepped block, a tank and a mast. One unit across, standing on y = 0. */
export function bits(): THREE.BufferGeometry[] {
  const mk = (f: (k: Kit) => void) => { const k = new Kit(); k.mat([1, 1, 1], S.block, 0); f(k); for (let i = 0; i < k.nv; i++) k.lit[i * 4 + 1] = clamp(0.4 + k.pos[i * 3 + 1]! * 2, 0, 1) * 255; return k.build(); };
  return [
    mk((k) => { k.box(0, -0.1, 0, 1, 0.75, 1, 0.05); k.box(0.14, 0.64, -0.1, 0.55, 0.36, 0.6, 0.04); }),
    mk((k) => { k.lathe([[0.5, -0.1], [0.5, 0.7], [0.36, 0.92], [0, 1]], 10); k.box(0.42, -0.1, 0.42, 0.24, 0.6, 0.24); }),
    mk((k) => { k.box(0, -0.1, 0, 0.62, 0.2, 0.62, 0.04); k.lathe([[0.1, 0], [0.05, 1]], 5, { flat: true }); k.box(0, 0.55, 0, 0.5, 0.04, 0.08); k.box(0, 0.78, 0, 0.08, 0.03, 0.36); }),
  ];
}

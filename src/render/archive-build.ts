import { TAU, type Rgb } from '../core/math';
import { Rng } from '../core/rng';
import { A, FRIEZE, LEAF_LAMP, page } from './archive-look';
import { BRIDGE, DESKS, GATE, HALL, LOCK, MAP, NAVE, NOOK, PASS, SLAB, SLABS, SLITS, STAGE } from './archive-plan';
import { Kit, type Prof, type Ring } from './stationkit';

/** Masonry and joinery of the Archive. Texture coordinates are metres; a cabinet's start at its lower left corner. */
type P = Ring[0];
/** A lamp for the glow pass: place, size, brightness. */
export interface Lamp { p: P; s: number; k: number }

const STONE: Rgb = [0.25, 0.25, 0.25], DARK: Rgb = [0.13, 0.13, 0.14], PALE: Rgb = [0.36, 0.34, 0.31], WOOD: Rgb = [0.075, 0.04, 0.02];
const stone = (k: Kit, c: Rgb = STONE, seed = 0) => k.mat(c, A.stone, seed);
const brass = (k: Kit) => k.mat([0.5, 0.35, 0.15], A.brass);
/** Profiles run downward for a surface seen from the axis. */
const back = (p: Prof[]) => p.reverse();
/** `own` lamps do not wait for the way in to light them. */
const glass = (k: Mason, power: number, own = false) => { k.glow([1, 1, 1], power, A.lamp); return k.seedLight(own); };

/** The station kit, with a seed that glowing pieces keep too. */
export class Mason extends Kit {
  seedLight(own: boolean) { (this as unknown as { p: { seed: number } }).p.seed = own ? 1.45 : 0; return this; }
  /** An upright cabinet front from a to b along the floor, seen from the side its left-to-right runs on. */
  panel(a: P, b: P, h: number, seed: number, kind: number = A.cabinet) {
    this.mat([1, 1, 1], kind, seed);
    this.quad(a, b, [b[0], b[1] + h, b[2]], [a[0], a[1] + h, a[2]], [0, 0, Math.hypot(b[0] - a[0], b[2] - a[2]), h]);
  }
  /** A round arch as rings of points: up one side, over, down the other. */
  static arch(w: number, spring: number, n = 20): [number, number][] {
    return [[w, 0], ...Array.from({ length: n + 1 }, (_, i) => { const t = (i / n) * Math.PI; return [Math.cos(t) * w, spring + Math.sin(t) * w] as [number, number]; }), [-w, 0]];
  }
  /** The inside of an arch, from z1 back to z0. */
  soffit(w: number, spring: number, z1: number, z0: number) {
    const a = Mason.arch(w, spring); let s = 0;
    for (let i = 0; i < a.length - 1; i++) { const [x, y] = a[i]!, [x1, y1] = a[i + 1]!, l = Math.hypot(x1 - x, y1 - y); this.quad([x, y, z0], [x, y, z1], [x1, y1, z1], [x1, y1, z0], [0, s, z1 - z0, s + l]); s += l; }
  }
  /** The face between two arches, looking toward +Z or -Z. */
  archFace(w0: number, s0: number, w1: number, s1: number, z: number, dir = 1) {
    const a = Mason.arch(w0, s0), b = Mason.arch(w1, s1);
    for (let i = 0; i < a.length - 1; i++) { const p: P = [...a[i]!, z], q: P = [...a[i + 1]!, z], r: P = [...b[i + 1]!, z], t: P = [...b[i]!, z]; if (dir > 0) this.quad(p, t, r, q); else this.quad(p, q, r, t); }
  }
  /** A wall with an arch through it. */
  archWall(w: number, spring: number, X: number, H: number, z: number, dir = 1) {
    const a = Mason.arch(w, spring), f = (x0: number, y0: number, x1: number, y1: number) => { if (x1 - x0 < 1e-3 || y1 - y0 < 1e-3) return; const uv: [number, number, number, number] = dir > 0 ? [x0, y0, x1, y1] : [x1, y0, x0, y1]; if (dir > 0) this.quad([x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z], uv); else this.quad([x1, y0, z], [x0, y0, z], [x0, y1, z], [x1, y1, z], uv); };
    f(-X, 0, -w, H); f(w, 0, X, H);
    for (let i = 1; i < a.length - 2; i++) {
      const [x, y] = a[i]!, [x1, y1] = a[i + 1]!, c: P[] = dir > 0 ? [[x1, y1, z], [x, y, z], [x, H, z], [x1, H, z]] : [[x, y, z], [x1, y1, z], [x1, H, z], [x, H, z]], k = this.nv;
      for (const q of c) this.vert(q[0], q[1], q[2], 0, 0, dir, q[0] * dir, q[1]);
      this.face(k, k + 1, k + 2); this.face(k, k + 2, k + 3);
    }
  }
}

const bowl = (k: Mason, x: number, y: number, z: number, power: number, own = false) => {
  brass(k).at(x, y, z, () => k.lathe([[0.02, -0.2], [0.09, -0.15], [0.15, -0.05], [0.16, 0]], 10));
  glass(k, power, own).at(x, y, z, () => k.lathe([[0.13, -0.02], [0.15, 0.07], [0.09, 0.19], [0.02, 0.24]], 10));
};

export function* buildNave(k: Mason, lamps: Lamp[], seed: number): Generator<void, void> {
  const rng = new Rng(seed), { w: W, pier: X, z1, z0, bay: B, bays: N } = NAVE;
  // The lock: a small plain room with a round door behind.
  stone(k, DARK, 0.1);
  k.quad([-LOCK.w, 0, LOCK.z1], [-LOCK.w, 0, LOCK.z0], [-LOCK.w, LOCK.h, LOCK.z0], [-LOCK.w, LOCK.h, LOCK.z1]);
  k.quad([LOCK.w, 0, LOCK.z0], [LOCK.w, 0, LOCK.z1], [LOCK.w, LOCK.h, LOCK.z1], [LOCK.w, LOCK.h, LOCK.z0]);
  k.quad([-LOCK.w, LOCK.h, LOCK.z0], [LOCK.w, LOCK.h, LOCK.z0], [LOCK.w, LOCK.h, LOCK.z1], [-LOCK.w, LOCK.h, LOCK.z1]);
  k.quad([LOCK.w, 0, LOCK.z1], [-LOCK.w, 0, LOCK.z1], [-LOCK.w, LOCK.h, LOCK.z1], [LOCK.w, LOCK.h, LOCK.z1]);
  k.archWall(1.2, 1.7, LOCK.w, LOCK.h, LOCK.z0, 1);
  stone(k, PALE, 0.2); k.soffit(1.2, 1.7, LOCK.z0 + 0.12, LOCK.z0 - 0.4); k.archFace(1.2, 1.7, 1.42, 1.7, LOCK.z0 + 0.12);
  k.at(0, 1.7, LOCK.z1 - 0.02, () => { brass(k).lathe([[1.5, 0], [1.5, 0.14], [1.32, 0.18], [1.3, 0.05]], 40); stone(k, DARK, 0.7).lathe([[1.3, 0.05], [0.5, 0.1], [0, 0.1]], 40); brass(k).lathe([[0.42, 0.1], [0.42, 0.2], [0.3, 0.22], [0, 0.22]], 24); for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; k.bar([Math.cos(a) * 0.4, 0.12, Math.sin(a) * 0.4], [Math.cos(a) * 1.3, 0.1, Math.sin(a) * 1.3], 0.07, 0.05); } }, 0, -Math.PI / 2);
  for (const s of [-1, 1]) { const p: P = [s * (LOCK.w - 0.22), 2.3, 100.6]; bowl(k, ...p, 9); brass(k).bar([s * LOCK.w, 2.05, 100.6], [p[0], 2.1, 100.6], 0.05); lamps.push({ p: [p[0], 2.42, p[2]], s: 0.5, k: 1 }); }
  yield;

  // The passage: tall, narrow, written on from end to end.
  for (const s of [-1, 1]) {
    const x = s * PASS.w, a = s < 0 ? PASS.z1 - 0.4 : PASS.z0, b = s < 0 ? PASS.z0 : PASS.z1 - 0.4;
    stone(k, STONE, 0.3); k.quad([x, 0, a], [x, 0, b], [x, 1.15, b], [x, 1.15, a]); k.quad([x, 3.15, a], [x, 3.15, b], [x, PASS.h, b], [x, PASS.h, a]);
    k.mat([1, 1, 1], A.script).quad([x, 1.15, a], [x, 1.15, b], [x, 3.15, b], [x, 3.15, a], [s * 0.2, FRIEZE.v0, s * 0.2 + 4.7, FRIEZE.v1]);
    brass(k); for (const y of [1.12, 3.15]) k.box(x, y, (a + b) / 2, 0.05, 0.04, 23.6);
    for (let i = 0; i < 6; i++) { stone(k, PALE, i); k.box(x, 0, 95 - i * 4, 0.3, PASS.h, 0.5, 0.05); }
    for (let i = 0; i < 6; i++) { const p: P = [s * 1.28, 0.55, 93 - i * 4]; brass(k).box(p[0], 0.4, p[2], 0.14, 0.05, 0.2); glass(k, 5).box(p[0], 0.45, p[2], 0.07, 0.16, 0.1, 0.02); lamps.push({ p, s: 0.34, k: 0.7 }); }
  }
  stone(k, DARK, 0.4); k.quad([-PASS.w, PASS.h, PASS.z0], [PASS.w, PASS.h, PASS.z0], [PASS.w, PASS.h, PASS.z1], [-PASS.w, PASS.h, PASS.z1]);
  k.quad([PASS.w, 0, PASS.z1 - 0.4], [-PASS.w, 0, PASS.z1 - 0.4], [-PASS.w, PASS.h, PASS.z1 - 0.4], [PASS.w, PASS.h, PASS.z1 - 0.4], [0, 0, 0.01, 0.01]);
  yield;

  // Shell of the stacks: end walls and a vault nobody has seen from close by.
  const top = NAVE.h, roof = Array.from({ length: 13 }, (_, i) => { const t = (i / 12) * Math.PI; return [Math.cos(t) * W, top + Math.sin(t) * W] as const; });
  stone(k, STONE, 0.5);
  k.archWall(PASS.w, PASS.h - 1.5, W, top, z1, -1);
  k.archWall(GATE.w + 1.5, GATE.spring, W, top, z0, 1);
  for (const [z, d] of [[z1, -1], [z0, 1]] as const) for (let i = 0; i < 12; i++) { const a = roof[i]!, b = roof[i + 1]!; if (d > 0) k.tri([0, top, z], [a[0], a[1], z], [b[0], b[1], z]); else k.tri([0, top, z], [b[0], b[1], z], [a[0], a[1], z]); }
  stone(k, DARK, 0.6);
  for (let i = 0; i < 12; i++) { const a = roof[i]!, b = roof[i + 1]!; k.quad([a[0], a[1], z0], [a[0], a[1], z1], [b[0], b[1], z1], [b[0], b[1], z0]); }
  yield;

  for (let i = 0; i <= N; i++) {
    const z = z1 - i * B;
    for (const s of [-1, 1]) {
      // Piers: a plinth, a core with a rounded shaft on its face, and a rib that carries on overhead.
      stone(k, PALE, i * 0.3 + s); k.box(s * (X + 0.45), 0, z, 1.2, 0.5, 1.9, 0.05); k.box(s * (X + 0.5), 0.5, z, 1.05, 0.18, 1.72, 0.06);
      stone(k, STONE, i * 0.7 + s); k.box(s * (X + 0.65), 0.6, z, 1.1, top - 0.6, 1.5, 0.12);
      k.at(s * (X + 0.12), 0.66, z, () => k.lathe([[0.34, 0], [0.34, 0.12], [0.26, 0.22], [0.26, top - 1], [0.3, top - 0.9]], 14));
      for (const e of [-1, 1]) k.at(s * (X + 0.2), 0.66, z + e * 0.52, () => k.lathe([[0.2, 0], [0.2, 0.1], [0.13, 0.18], [0.13, top - 1]], 8));
      for (let t = 1; t <= 5; t++) { stone(k, PALE, t); k.box(s * (X + 0.45), t * 10 - 0.55, z, 1.3, 0.3, 1.9, 0.08); }
      if (i > 0 && i < N) {
        for (let t = 0; t < 5; t++) { const y = t ? t * 10 + 2.4 : 3.45, p: P = [s * 5.82, y, z]; brass(k).bar([s * (X - 0.1), y - 0.42, z], [s * 5.82, y - 0.2, z], 0.05); k.bar([s * (X - 0.1), y + 0.1, z], [s * (X - 0.1), y - 0.6, z], 0.1, 0.03); bowl(k, ...p, t ? 7 : 12); lamps.push({ p: [p[0], y + 0.1, z], s: t ? 0.6 : 0.8, k: t ? 0.8 : 1.3 }); }
      }
    }
    stone(k, STONE, i); for (let j = 0; j < 12; j++) { const a = roof[j]!, b = roof[j + 1]!; k.bar([a[0] * 0.95, top + (a[1] - top) * 0.95, z], [b[0] * 0.95, top + (b[1] - top) * 0.95, z], 0.9, 0.8); }
    if (i % 3 === 2) yield;
  }

  for (let i = 0; i < N; i++) {
    const za = z1 - i * B - 0.75, zb = z1 - (i + 1) * B + 0.75, zm = (za + zb) / 2;
    for (const s of [-1, 1]) for (let t = 0; t < 5; t++) {
      const y = t * 10, x = s * W, nook = s > 0 && t === 0 && Math.abs(zm - NOOK.z) < 1, slit = s > 0 && t === 4 && SLITS.includes(i), l: P = [x, 0, s < 0 ? za : zb], r: P = [x, 0, s < 0 ? zb : za];
      const wall = (y0: number, y1: number, a = l[2], b = r[2]) => k.quad([x, y0, a], [x, y0, b], [x, y1, b], [x, y1, a]);
      stone(k, STONE, i + t); wall(y, y + 0.62); wall(y + 9.42, y + 10); brass(k).box(x, y + 0.6, zm, 0.12, 0.04, B - 1.5); k.box(x, y + 9.4, zm, 0.12, 0.04, B - 1.5);
      if (nook) { const q = Math.sign(r[2] - l[2]); k.panel([x, NOOK.h + 0.62, l[2]], [x, NOOK.h + 0.62, r[2]], 4.4, rng.next()); stone(k, PALE, 1); wall(NOOK.h, NOOK.h + 0.62); void q; }
      else if (slit) {
        stone(k, STONE, 3); wall(y + 0.62, y + 3.8); wall(y + 8.8, y + 9.42); wall(y + 3.8, y + 8.8, l[2], zm - 0.42); wall(y + 3.8, y + 8.8, zm + 0.42, r[2]);
        k.mat([0, 0, 0], A.day).quad([x + 0.3, y + 3.8, zm - 0.42], [x + 0.3, y + 3.8, zm + 0.42], [x + 0.3, y + 8.8, zm + 0.42], [x + 0.3, y + 8.8, zm - 0.42]);
        k.quad([x + 0.3, y + 3.8, zm + 0.42], [x + 0.3, y + 3.8, zm - 0.42], [x + 0.3, y + 8.8, zm - 0.42], [x + 0.3, y + 8.8, zm + 0.42]);
      } else k.panel([x, y + 0.62, l[2]], [x, y + 0.62, r[2]], 8.8, rng.next());
      // A gallery at the foot of every tier but the first, with a rail thin enough to look like an afterthought.
      if (t) {
        const ex = s * 6.1; stone(k, PALE, t); k.box(s * 6.75, y - 0.22, zm, 1.35, 0.22, B, 0.04);
        brass(k); for (const h of [0.5, 1.02]) k.box(ex, y + h, zm, 0.035, 0.035, B); for (let j = 0; j < 5; j++) k.box(ex, y, zm - B / 2 + 0.8 + j * 1.6, 0.03, 1.02, 0.03);
      }
      // Ladders where somebody last needed one.
      if (!nook && !slit && rng.chance(t ? 0.22 : 0.3)) {
        const lz = zm + rng.range(-1.8, 1.8), foot = s * (W - (t ? 0.75 : 0.95)), head = s * (W - 0.12); brass(k);
        for (const e of [-0.21, 0.21]) k.bar([foot, y, lz + e], [head, y + 8.9, lz + e], 0.045, 0.045);
        for (let j = 1; j < 26; j++) { const f = j / 26; k.bar([foot + (head - foot) * f, y + 8.9 * f, lz - 0.21], [foot + (head - foot) * f, y + 8.9 * f, lz + 0.21], 0.03); }
      }
    }
    yield;
  }
  // Footbridges high up, from gallery to gallery.
  for (const [i, t] of [[3, 2], [6, 3], [9, 2], [11, 4]] as const) {
    const z = z1 - (i + 0.5) * B, y = t * 10; stone(k, PALE, i);
    for (let j = 0; j < 12; j++) { const x0 = -6.1 + (j * 12.2) / 12, x1 = x0 + 12.2 / 12, f = (x: number) => 0.24 + 0.9 * Math.pow(Math.abs(x) / 6.1, 2.4), a = f(x0), b = f(x1); for (const e of [1, -1]) k.quad([e > 0 ? x0 : x1, y - (e > 0 ? a : b), z + e * 0.6], [e > 0 ? x1 : x0, y - (e > 0 ? b : a), z + e * 0.6], [e > 0 ? x1 : x0, y, z + e * 0.6], [e > 0 ? x0 : x1, y, z + e * 0.6]); k.quad([x0, y - a, z - 0.6], [x1, y - b, z - 0.6], [x1, y - b, z + 0.6], [x0, y - a, z + 0.6]); k.quad([x0, y, z + 0.6], [x1, y, z + 0.6], [x1, y, z - 0.6], [x0, y, z - 0.6]); }
    brass(k); for (const e of [-0.56, 0.56]) { for (const h of [0.5, 1.02]) k.box(0, y + h, z + e, 12.2, 0.035, 0.035); for (let j = 0; j <= 8; j++) k.box(-6 + j * 1.5, y, z + e, 0.03, 1.02, 0.03); }
  }
  yield;

  // The great door: three arches, one inside another, and the last edged in brass.
  const { w: G, spring: S } = GATE;
  stone(k, PALE, 0.8); k.archFace(G + 0.9, S, G + 1.7, S, z0 + 0.3); k.soffit(G + 0.9, S, z0 + 0.3, z0 - 0.7); k.archFace(G + 0.4, S, G + 0.9, S, z0 - 0.7); k.soffit(G + 0.4, S, z0 - 0.7, z0 - 1.5);
  brass(k); k.archFace(G, S, G + 0.4, S, z0 - 1.5); stone(k, STONE, 0.9); k.soffit(G, S, z0 - 1.5, GATE.z0 - 0.5);
  for (const s of [-1, 1]) { const p: P = [s * (G - 0.32), 3.3, -34.8]; brass(k).bar([s * G, 2.95, p[2]], [p[0], 3.1, p[2]], 0.05); bowl(k, ...p, 10); lamps.push({ p: [p[0], 3.4, p[2]], s: 0.7, k: 1.1 }); }
  // Over it, the thing the whole place is for, in outline.
  k.at(0, 33, z0 + 0.05, () => { brass(k); for (const [r, w] of [[5.4, 0.16], [5.05, 0.05], [3.2, 0.05], [1.1, 0.1]] as const) k.lathe(back([[r - w, 0], [r - w, 0.12], [r + w, 0.12], [r + w, 0]]), 64); for (let a = 0; a < 2; a++) for (let j = 0; j < 40; j++) { const f = (q: number): P => { const r = 1.1 + (q / 40) * 3.9, t = a * Math.PI + Math.log(r / 1.1) * 3.1; return [Math.cos(t) * r, 0.08, Math.sin(t) * r]; }; k.bar(f(j), f(j + 1), 0.05 + 0.16 * Math.sin((j / 40) * Math.PI), 0.08); } for (let j = 0; j < 24; j++) { const a = (j / 24) * TAU; k.bar([Math.cos(a) * 5.6, 0.05, Math.sin(a) * 5.6], [Math.cos(a) * (j % 6 ? 5.9 : 6.4), 0.05, Math.sin(a) * (j % 6 ? 5.9 : 6.4)], 0.05); } }, 0, Math.PI / 2);
  yield;

  // Five standing slabs, each under a lamp on a very long wire.
  SLABS.forEach(([x, z], i) => {
    stone(k, PALE, i); k.box(x, 0, z, SLAB.w + 0.3, 0.16, SLAB.d + 0.4, 0.03);
    const a = SLAB.w / 2, b = a * 0.93, d = SLAB.d / 2, H = SLAB.h, y = 0.16; k.mat([1, 1, 1], A.slab, (i + 0.5) / 5 / 0.618034);
    k.quad([x - a, y, z + d], [x + a, y, z + d], [x + b, H, z + d * 0.7], [x - b, H, z + d * 0.7], page(i));
    stone(k, DARK, i); k.quad([x + a, y, z - d], [x - a, y, z - d], [x - b, H, z - d * 0.7], [x + b, H, z - d * 0.7]); k.quad([x + a, y, z + d], [x + a, y, z - d], [x + b, H, z - d * 0.7], [x + b, H, z + d * 0.7]); k.quad([x - a, y, z - d], [x - a, y, z + d], [x - b, H, z + d * 0.7], [x - b, H, z - d * 0.7]); k.quad([x - b, H, z + d * 0.7], [x + b, H, z + d * 0.7], [x + b, H, z - d * 0.7], [x - b, H, z - d * 0.7]);
    brass(k); k.rod([x, LEAF_LAMP + 0.3, z + 1.5], [x, top + 2, z + 1.5], 0.012, 4); k.at(x, LEAF_LAMP, z + 1.5, () => { k.lathe([[0.3, -0.12], [0.2, 0.12], [0.05, 0.24], [0.02, 0.34]], 18); k.lathe([[0.04, 0.2], [0.18, 0.1], [0.28, -0.12]], 18); });
  });
  // The alcove: benches, a low table, and four cups.
  const { x0, x1, z0: n0, z1: n1, h: nh } = NOOK, warm: Rgb = [0.3, 0.27, 0.24];
  stone(k, warm, 0.35); k.quad([x0, 0, n0], [x1, 0, n0], [x1, nh, n0], [x0, nh, n0]); k.quad([x1, 0, n1], [x0, 0, n1], [x0, nh, n1], [x1, nh, n1]); k.quad([x0, nh, n0], [x1, nh, n0], [x1, nh, n1], [x0, nh, n1]);
  k.quad([x1, 0, n0], [x1, 0, n1], [x1, 1.1, n1], [x1, 1.1, n0]); k.panel([x1, 1.1, n0], [x1, 1.1, n1], 3.1, 0.9);
  stone(k, PALE, 0.45); for (const z of [n0 + 0.1, n1 - 0.1]) k.box(x0, 0, z, 0.5, nh, 0.4, 0.06); k.box(x0, nh - 0.1, NOOK.z, 0.5, 0.5, n1 - n0, 0.06);
  k.mat(WOOD, A.desk, 0.2); k.box(11.1, 0.32, NOOK.z, 0.62, 0.07, n1 - n0 - 0.1, 0.02); for (const z of [n0 + 0.5, NOOK.z, n1 - 0.5]) k.box(11.1, 0, z, 0.5, 0.32, 0.08);
  ([[0.13, 0.055, 0.03], [0.10, 0.085, 0.045], [0.05, 0.07, 0.085]] as Rgb[]).forEach((c, i) => { k.mat(c, A.plain, 0.1); k.box(11.08, 0.39, NOOK.z - 1.75 + i * 1.75, 0.55, 0.1, 1.5, 0.045); });
  // Somebody folded a blanket and left it for whoever was cold next.
  k.mat([0.2, 0.15, 0.09], A.plain, 0.05); k.box(11.05, 0.49, NOOK.z + 2.05, 0.42, 0.06, 0.6, 0.025); k.mat([0.23, 0.17, 0.1], A.plain, 0.05); k.box(11.05, 0.55, NOOK.z + 2.05, 0.4, 0.055, 0.57, 0.025);
  k.mat(WOOD, A.desk, 0.5); k.box(9.7, 0.38, NOOK.z, 1.1, 0.07, 1.1, 0.03); for (const a of [-0.42, 0.42]) for (const b of [-0.42, 0.42]) k.box(9.7 + a, 0, NOOK.z + b, 0.08, 0.38, 0.08);
  brass(k).at(9.7, 0.45, NOOK.z, () => k.lathe([[0.17, 0], [0.18, 0.015], [0, 0.015]], 24));
  ([[0.22, 0.24], [-0.27, 0.2], [0.25, -0.22], [-0.2, -0.3]] as const).forEach(([a, b], i) => { k.mat([[0.36, 0.3, 0.23], [0.22, 0.3, 0.32], [0.38, 0.2, 0.13], [0.33, 0.33, 0.3]][i] as Rgb, A.plain, 1.3); k.at(9.7 + a, 0.45, NOOK.z + b, () => k.lathe([[0.024, 0], [0.034, 0.008], [0.045, 0.045], [0.047, 0.085], [0.042, 0.085], [0.038, 0.03], [0, 0.022]], 18)); });
  k.mat([0.08, 0.08, 0.085], A.plain, 1.2); k.at(9.7, 0.465, NOOK.z, () => { k.lathe([[0.07, 0], [0.1, 0.04], [0.095, 0.1], [0.05, 0.135], [0.015, 0.15], [0.02, 0.17], [0, 0.175]], 20); k.bar([0.09, 0.06, 0], [0.165, 0.12, 0], 0.022); });
  brass(k).rod([9.7, 2.35, NOOK.z], [9.7, nh, NOOK.z], 0.012, 5); bowl(k, 9.7, 2.1, NOOK.z, 10); lamps.push({ p: [9.7, 2.2, NOOK.z], s: 0.6, k: 1 });
  yield;
  // Desks with the work still out.
  for (const d of DESKS) {
    const s = Math.sign(d.x); k.mat(WOOD, A.desk, 0.7); k.box(d.x, 0.78, d.z, 0.85, 0.06, 1.55, 0.02); for (const e of [-0.68, 0.68]) k.box(d.x, 0, d.z + e, 0.7, 0.78, 0.06);
    k.mat([0.42, 0.35, 0.24], A.plain, 0.05); k.at(d.x - s * 0.08, 0.842, d.z + 0.1, () => k.box(0, 0, 0, 0.44, 0.004, 0.62), 0.12); k.at(d.x - s * 0.02, 0.847, d.z - 0.18, () => k.box(0, 0, 0, 0.4, 0.004, 0.5), -0.3);
    k.mat([0.16, 0.06, 0.035], A.plain, 0.3); k.at(d.x + s * 0.2, 0.84, d.z + 0.55, () => { k.box(0, 0, 0, 0.24, 0.05, 0.32, 0.008); k.box(0.01, 0.05, 0.01, 0.22, 0.04, 0.3, 0.008); }, 0.2);
    brass(k); k.at(d.x + s * 0.25, 0.84, d.z - 0.5, () => k.lathe([[0.09, 0], [0.08, 0.02], [0.015, 0.03], [0.015, 0.34]], 14)); bowl(k, d.x + s * 0.25, 1.32, d.z - 0.5, 8); lamps.push({ p: [d.x + s * 0.25, 1.42, d.z - 0.5], s: 0.45, k: 0.9 });
  }
}

/** Everything walked on this side of the great door, kept apart because it reflects. */
export function buildFloor(k: Mason) {
  k.mat([1, 1, 1], A.floor);
  const f = (x0: number, x1: number, z0: number, z1: number, y = 0) => k.quad([x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], [x0, z0, x1, z1]);
  f(-LOCK.w, LOCK.w, LOCK.z0, LOCK.z1); f(-PASS.w, PASS.w, PASS.z0, PASS.z1); f(-NAVE.w, NAVE.w, NAVE.z0, NAVE.z1); f(NOOK.x0, NOOK.x1, NOOK.z0, NOOK.z1); f(-GATE.w - 1.6, GATE.w + 1.6, GATE.z0 - 0.3, GATE.z1);
}
export function buildWater(k: Mason) { k.mat([0, 0, 0], A.water).at(0, HALL.low, HALL.z, () => k.quad([-90, 0, 90], [90, 0, 90], [90, 0, -90], [-90, 0, -90])); }

export function* buildHall(k: Mason, lamps: Lamp[], seed: number): Generator<void, void> {
  const rng = new Rng(seed ^ 0x51), { r: R, bays: N, tier: T, low, high, dome } = HALL, w = TAU / N, tiers = (high - low) / T;
  // Bay 0 faces the way in. Angles run from +Z toward +X.
  const at = (a: number, r: number, y: number): P => [Math.sin(a) * r, y, HALL.z + Math.cos(a) * r];
  for (let b = 0; b < N; b++) {
    const a0 = (b - 0.5) * w, a1 = (b + 0.5) * w;
    for (let t = 0; t < tiers; t++) {
      const y = low + t * T; if (b === 0 && y >= 0 && y < 24) continue;
      const p = at(a1, R, y), q = at(a0, R, y); k.panel(p, q, T, rng.next());
    }
    // Ribs, which go on up the dome until they meet.
    const rib = at(a1, R - 0.2, 0); stone(k, PALE, b); k.at(rib[0], low, rib[2], () => { k.box(0, 0, 0, 1.7, high - low, 2, 0.15); }, a1);
    for (let t = 0; t < tiers; t++) { const y = low + t * T + 2.4, l = at(a1, R - 1.6, y); glass(k, 8).at(l[0], y, l[2], () => k.box(0, 0, 0, 0.24, 0.36, 0.24)); lamps.push({ p: [l[0], y + 0.18, l[2]], s: 1.4, k: 0.75 }); }
    if (b % 8 === 7) yield;
  }
  const flip = (a: number) => Math.PI / 2 - a;
  k.at(0, 0, HALL.z, () => {
    // Galleries and their rails, broken only by the door.
    for (let t = 0; t <= tiers; t++) { const y = low + t * T, o = y >= 0 && y < 24 ? { a0: flip(-w / 2) , a1: flip(w / 2 - TAU) } : {}; const [a0, a1] = o.a0 === undefined ? [0, TAU] : [Math.min(o.a0, o.a1!), Math.max(o.a0, o.a1!)];
      stone(k, PALE, t); k.lathe([[R + 0.4, y], [R - 1.9, y], [R - 1.9, y - 0.45], [R - 1.2, y - 0.8], [R + 0.4, y - 0.8]], 96, { a0, a1, flat: true }); brass(k); k.lathe([[R - 1.8, y + 0.98], [R - 1.86, y + 0.98], [R - 1.86, y + 1.06], [R - 1.8, y + 1.06], [R - 1.8, y + 0.98]], 96, { a0, a1 }); }
    // The dome, and the eye at the top where the daylight comes in.
    const prof: Prof[] = [], n = 18, e = Math.acos(HALL.eye / R); for (let i = 0; i <= n; i++) { const t = (1 - i / n) * e; prof.push([Math.cos(t) * R, high + Math.sin(t) * dome]); }
    k.mat([0, 0, 0], A.dome).lathe(prof, 96);
    for (let b = 0; b < 24; b++) { const a = (b + 0.5) * (TAU / 24) * 1 - w / 2, c = Math.sin(a), d = Math.cos(a); stone(k, STONE, b); for (let i = 0; i < n; i++) { const p = prof[i]!, q = prof[i + 1]!, s = 0.992; k.bar([c * p[0] * s, high + (p[1] - high) * s, d * p[0] * s], [c * q[0] * s, high + (q[1] - high) * s, d * q[0] * s], 0.5 + p[0] * 0.012, 0.9); } }
    const y = prof[0]![1]; brass(k).lathe(back([[HALL.eye + 1.2, y - 0.8], [HALL.eye - 0.2, y - 1.2], [HALL.eye - 0.4, y + 3]]), 64); k.lathe([[HALL.eye + 1.4, y], [HALL.eye + 1.2, y - 0.8]], 64);
    k.mat([0, 0, 0], A.day).lathe([[HALL.eye, y + 2.6], [0, y + 2.6]], 48);
  });
  yield;
  // The other side of the great door.
  const zc = HALL.z + R * Math.cos(w / 2), X = R * Math.sin(w / 2);
  stone(k, STONE, 0.7); k.archWall(GATE.w, GATE.spring, X, high, zc - 0.3, -1); brass(k); k.archFace(GATE.w, GATE.spring, GATE.w + 0.3, GATE.spring, zc - 0.42, -1); k.soffit(GATE.w, GATE.spring, GATE.z0, zc - 0.42);
  for (const s of [-1, 1]) { stone(k, PALE, s); k.box(s * (GATE.w + 0.02), -0.02, zc - 0.1, 0.02, 0.02, 0.02); }
  // The bridge: one long slab, thin at the edge, with a spine under it that lands on nothing much.
  const { w: B, z1, z0 } = BRIDGE, za = z1 - 0.3; k.mat([1, 1, 1], A.floor); k.quad([-B, 0, za], [B, 0, za], [B, 0, z0], [-B, 0, z0], [-B, z0, B, za]);
  stone(k, PALE, 0.2);
  for (const s of [-1, 1]) { const x = s * (B + 0.16); k.box(x, -0.3, (za + STAGE.z + 4.2) / 2, 0.34, 0.4, za - STAGE.z - 4.2, 0.05); }
  const deep = (f: number) => 0.55 + 5.5 * Math.pow(1 - f, 2.6), M = 16;
  for (let i = 0; i < M; i++) { const f0 = i / M, f1 = (i + 1) / M, p = za + (STAGE.z - za) * f0, q = za + (STAGE.z - za) * f1, d0 = -0.3 - deep(f0), d1 = -0.3 - deep(f1);
    k.quad([-B - 0.3, -0.3, p], [-0.35, d0, p], [-0.35, d1, q], [-B - 0.3, -0.3, q]); k.quad([0.35, d0, p], [B + 0.3, -0.3, p], [B + 0.3, -0.3, q], [0.35, d1, q]); k.quad([-0.35, d0, p], [0.35, d0, p], [0.35, d1, q], [-0.35, d1, q]); }
  for (let i = 0; i < 8; i++) for (const s of [-1, 1]) { const p: P = [s * (B + 0.16), 0.2, -42 - i * 4]; brass(k).box(p[0], 0.1, p[2], 0.16, 0.05, 0.16, 0.01); glass(k, 7).box(p[0], 0.15, p[2], 0.09, 0.12, 0.09, 0.02); lamps.push({ p, s: 0.36, k: 0.7 }); }
  // The stage at its end.
  k.at(0, 0, STAGE.z, () => {
    const r = STAGE.r + 0.3; stone(k, PALE, 0.6); k.lathe([[0.4, -5.2], [1.2, -3.2], [r - 0.6, -0.75], [r, -0.55], [r, 0.02], [r - 0.12, 0.08], [r - 0.3, 0.08], [r - 0.32, 0.005]], 72, { crease: 0.4 }); brass(k).lathe([[0.02, -6], [0.25, -5.6], [0.4, -5.2]], 24); k.lathe([[r + 0.03, -0.3], [r + 0.03, -0.2]], 72);
  });
  k.mat([1, 1, 1], A.floor); { const n = 48, r = STAGE.r + 0.02, c = k.vert(0, 0.004, STAGE.z, 0, 1, 0, 0, STAGE.z); for (let i = 0; i <= n; i++) { const a = (i / n) * TAU; k.vert(Math.sin(a) * r, 0.004, STAGE.z + Math.cos(a) * r, 0, 1, 0, Math.sin(a) * r, STAGE.z + Math.cos(a) * r); } for (let i = 0; i < n; i++) k.face(c, c + 1 + i, c + 2 + i); }
  yield;
  // The lectern: a stem, a sloping desk, and a rim worn bright by leaning.
  k.at(0, 0, -81.2, () => {
    stone(k, PALE, 0.9); k.lathe([[0.55, 0], [0.55, 0.08], [0.42, 0.14], [0.2, 0.3], [0.15, 0.7], [0.24, 0.98]], 28);
    k.at(0, 1.05, 0, () => { stone(k, DARK, 0.3); k.box(0, -0.08, 0, 1.4, 0.1, 0.78, 0.03); brass(k); k.box(0, 0.0, 0.4, 1.46, 0.07, 0.05, 0.015); k.box(0, 0.0, -0.4, 1.46, 0.05, 0.04, 0.01); for (const s of [-1, 1]) k.box(s * 0.71, 0, 0, 0.04, 0.05, 0.8, 0.01);
      k.mat([1, 1, 1], A.script); k.quad([-0.68, 0.026, 0.36], [0.68, 0.026, 0.36], [0.68, 0.026, -0.36], [-0.68, 0.026, -0.36], [0.3, 0.02, 0.62, 0.19]);
      brass(k); for (const x of [-0.42, 0, 0.42]) k.at(x, 0.03, -0.18, () => k.lathe([[0.085, 0], [0.085, 0.018], [0.07, 0.024], [0.065, 0.01]], 24)); }, 0, 0.42);
  });
  // Instrument rings: one in the plane of the Map, marked off in degrees, and one that stands across the hall.
  k.at(0, MAP.y, MAP.z, () => {
    const q = MAP.r + 3; brass(k); k.lathe(back([[q, -0.12], [q, 0.12], [q - 0.7, 0.12], [q - 0.7, -0.12], [q, -0.12]]), 180);
    for (let i = 0; i < 180; i++) { const a = (i / 180) * TAU, l = i % 15 ? (i % 5 ? 0.35 : 0.7) : 1.5; k.bar([Math.cos(a) * (q - 0.7), 0, Math.sin(a) * (q - 0.7)], [Math.cos(a) * (q - 0.7 - l), 0, Math.sin(a) * (q - 0.7 - l)], 0.06); }
  }, 0, MAP.lean);
  k.at(0, MAP.y, MAP.z, () => { const q = MAP.r + 5.6; brass(k); k.lathe(back([[q, -0.3], [q, 0.3], [q - 0.35, 0.3], [q - 0.35, -0.3], [q, -0.3]]), 180); }, 0, Math.PI / 2 - 0.12, 0.08);
}

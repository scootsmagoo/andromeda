import * as THREE from 'three';
import { TAU, clamp, lerp } from '../core/math';
import type { Tack } from '../universe/beasts';
import type { P3 } from './life-mesh';

/**
 * Saddlery, cut to fit. Every piece is laid on the hide of one particular beast, found by feeling outwards from the middle of it, so
 * that the same saddle sits on something shaped like a barrel and on something shaped like a lizard. All of it bends with the back it is on.
 */
export interface Frame {
  /** Where a line from inside comes out. Body units. */ hide(from: P3, dir: P3): P3;
  /** The middle of the body, as high as that is. */ axis(z: number): number;
  /** Metres to a body unit. */ size: number;
  /** Where the rider goes along the body, and in metres how wide it is there from the middle to one side. */ seat: number; half: number;
  /** Too wide to get a leg on either side of. */ broad: boolean;
  wings: boolean;
}
/** Top of whatever is sat on, in metres above the hide. */
export const padOf = (t: Tack) => (t.saddle ? 0.07 : t.straps ? 0.035 : 0) + (t.blanket >= 0 ? 0.014 : 0);
export const enum Stuff { Cloth, Leather, Metal, Glow, Canvas }

class Sewing {
  pos: number[] = []; tag: number[] = []; idx: number[] = [];
  vert(p: P3 | THREE.Vector3, u: number, v: number, k: Stuff, s = 0) { if (p instanceof THREE.Vector3) this.pos.push(p.x, p.y, p.z); else this.pos.push(...p); this.tag.push(u, v, k, s); return this.pos.length / 3 - 1; }
  /** A grid of points, `n` round and `m` along. `flip` turns it inside out. */
  sheet(n: number, m: number, at: (u: number, v: number) => P3 | THREE.Vector3, k: Stuff, flip = false, s = 0) {
    const o = this.pos.length / 3;
    for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) this.vert(at(i / n, j / m), i / n, j / m, k, s);
    for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const a = o + j * (n + 1) + i, b = a + 1, c = a + n + 1, d = c + 1; if (flip) this.idx.push(a, b, c, b, d, c); else this.idx.push(a, c, b, b, c, d); }
  }
  tube(pts: readonly THREE.Vector3[], r: number, k: Stuff, sides = 8, shut = false) {
    const u = new THREE.Vector3(), v = new THREE.Vector3(), t = new THREE.Vector3(), N = pts.length;
    this.sheet(sides, shut ? N : N - 1, (a, b) => {
      const i = Math.round(b * (shut ? N : N - 1)), p = pts[i % N]!, q = pts[shut ? (i + 1) % N : Math.min(N - 1, i + 1)]!, o = pts[shut ? (i + N - 1) % N : Math.max(0, i - 1)]!;
      t.subVectors(q, o).normalize(); u.set(0.31, 0.2, 0.93).cross(t).normalize(); v.crossVectors(t, u);
      return p.clone().addScaledVector(u, Math.cos(a * TAU) * r).addScaledVector(v, Math.sin(a * TAU) * r);
    }, k, true);
  }
  /** A block with its corners rubbed off, at `c`, its own axes given. */
  lump(c: THREE.Vector3, x: THREE.Vector3, y: THREE.Vector3, z: THREE.Vector3, k: Stuff, e = 0.45, s = 0) {
    const sg = (a: number) => Math.sign(a) * Math.pow(Math.abs(a), e);
    this.sheet(18, 12, (a, b) => { const p = b * Math.PI, q = a * TAU; return c.clone().addScaledVector(x, sg(Math.sin(p)) * sg(Math.cos(q))).addScaledVector(y, sg(Math.cos(p))).addScaledVector(z, sg(Math.sin(p)) * sg(Math.sin(q))); }, k, true, s);
  }
}

/** Where the lamp hangs, body units, or null. */
export const lampAt = (f: Frame): P3 => { const m = 1 / f.size, z = f.seat + (f.broad ? 0.62 : 0.42) * m, p = f.hide([0, f.axis(z), z], [0.9, 0.55, 0]); return [p[0] + 0.12 * m, p[1] + 0.02 * m, p[2]]; };

/** One mesh with everything it is wearing. Body units; null if that is nothing. */
export function sew(f: Frame, t: Tack): THREE.BufferGeometry | null {
  const S = new Sewing(), m = 1 / f.size, z0 = f.seat, V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  /** On the hide at `z`, `a` radians over from straight up, standing off it by `off` metres. */
  const skin = (z: number, a: number, off: number): THREE.Vector3 => { const d: P3 = [Math.sin(a), Math.cos(a), 0], p = f.hide([0, f.axis(z), z], d); return V(p[0] + d[0] * off * m, p[1] + d[1] * off * m, p[2]); };
  /** How far round `metres` along the hide goes, near enough. */
  const round = (metres: number) => clamp((metres * m) / Math.max(0.12 * m, f.half * m * 0.92), 0.2, 2.5);
  const big = f.broad ? 1.35 : 1, base = t.blanket >= 0 ? 0.016 : 0.004;
  if (t.blanket >= 0) {
    const a = Math.min(f.broad ? 0.95 : 1.95, round(0.62 * big)), front = 0.46 * big, back = -0.56 * big;
    // Hangs a little longer in the middle of each side, and is not quite straight, being the work of an android.
    S.sheet(26, 16, (u, v) => { const q = u * 2 - 1, z = z0 + lerp(back, front, v) * m, hem = 1 - 0.05 * Math.cos(v * 9 + q * 2); return skin(z, q * a * hem, 0.013 + 0.004 * Math.sin(v * 17 + q * 5) * Math.abs(q)); }, Stuff.Cloth);
  }
  if (t.saddle || t.straps) {
    const L = (t.saddle ? 0.33 : 0.2) * big, A = Math.min(1.25, round((t.saddle ? 0.24 : 0.17) * big)), pad = (t.saddle ? 0.05 : 0.022);
    // The seat: up at the front, up more at the back, and down to nothing round the edges.
    S.sheet(20, 18, (u, v) => {
      const q = u * 2 - 1, w = v * 2 - 1, edge = Math.min(1, (1 - Math.abs(q)) * 5) * Math.min(1, (1 - Math.abs(w)) * 6), c = 1 - q * q * 0.75;
      const h = t.saddle ? Math.exp(-(((w - 0.72) / 0.2) ** 2)) * 0.11 * c + Math.exp(-(((w + 0.74) / 0.22) ** 2)) * (f.broad ? 0.32 : 0.15) * c : 0.01 * c;
      return skin(z0 + w * L * m, q * A * (1 - 0.18 * w * w), base + (pad + h) * Math.pow(edge, 0.5) - (1 - edge) * 0.004);
    }, Stuff.Leather);
    const girth = (z: number, wide: number, off: number) => S.sheet(44, 2, (u, v) => skin(z + (v - 0.5) * wide * m, u * TAU, off + (Math.abs(v - 0.5) > 0.4 ? -0.006 : 0.004)), Stuff.Leather, false, 1);
    girth(z0 + (f.wings ? 0.02 : 0.05) * m, 0.075, base + 0.008);
    if (t.saddle && !f.broad) girth(z0 - 0.2 * m, 0.05, base + 0.006);
    // Something to hold.
    const w = (f.broad ? 0.17 : 0.11) * m, hz = z0 + (f.broad ? 0.5 : t.saddle ? 0.3 : 0.24) * m, h0 = skin(hz, 0, base + (t.saddle ? 0.05 : 0.01)).y, hh = (t.saddle ? 0.13 : 0.1) * m;
    S.tube(Array.from({ length: 13 }, (_, i) => { const a = (i / 12) * Math.PI; return V(Math.cos(a) * w, h0 - 0.02 * m + Math.pow(Math.sin(a), 0.6) * hh, hz + Math.sin(a) * 0.03 * m); }), 0.013 * m, Stuff.Leather, 7);
    if (t.saddle && !f.broad) for (const s of [-1, 1]) {
      // Flaps, and stirrups where an android's feet turn out to be.
      const a1 = Math.min(1.7, round(0.5)), a0 = A * 0.72;
      S.sheet(10, 10, (u, v) => skin(z0 + (0.02 + (v - 0.5) * lerp(0.3, 0.24, u)) * m, s * lerp(a0, a1, u), base + 0.012 + 0.012 * Math.sin(Math.PI * Math.min(1, v * 1.02)) * (1 - u * 0.4)), Stuff.Leather, s < 0);
      if (f.wings) continue;
      const top = skin(z0 + 0.06 * m, s * a0, base + 0.035), foot = V(s * (f.half + 0.085) * m, top.y - 0.6 * m, z0 + 0.13 * m);
      S.tube([top, skin(z0 + 0.08 * m, s * lerp(a0, a1, 0.7), base + 0.035), V(foot.x, foot.y + 0.17 * m, foot.z)], 0.011 * m, Stuff.Leather, 6);
      S.tube(Array.from({ length: 14 }, (_, i) => { const a = (i / 14) * TAU, sq = 0.9 + 0.1 * Math.cos(4 * a); return V(foot.x + Math.cos(a) * 0.068 * sq * m, foot.y + 0.07 * m + Math.sin(a) * 0.08 * sq * m, foot.z); }), 0.009 * m, Stuff.Metal, 6, true);
    }
    // Buckles.
    for (const s of [-1, 1]) { const p = skin(z0 + 0.05 * m, s * Math.min(1.75, A + 0.35), base + 0.022); S.lump(p, V(0.012 * m * s, 0, 0), V(0, 0.034 * m, 0), V(0, 0, 0.03 * m), Stuff.Metal, 0.3); }
  }
  if (t.bags) {
    const z = z0 - (f.broad ? 0.95 : 0.52) * m, a = Math.min(1.35, round(0.46 * big));
    for (const s of [-1, 1]) {
      const p = skin(z, s * a, 0.1), n = V(Math.sin(s * a * 1.05), Math.cos(a * 1.05), 0), y = V(0, 0, 1).cross(n).normalize().multiplyScalar(s > 0 ? -1 : 1); if (y.y < 0) y.negate();
      S.lump(p, V(0, 0, 0.165 * m), y.clone().multiplyScalar(0.15 * m), n.clone().multiplyScalar(0.085 * m), Stuff.Canvas, 0.42, s);
      S.lump(p.clone().addScaledVector(y, 0.075 * m).addScaledVector(n, 0.02 * m), V(0, 0, 0.172 * m), y.clone().multiplyScalar(0.088 * m), n.clone().multiplyScalar(0.082 * m), Stuff.Leather, 0.42);
      for (const e of [-0.08, 0.08]) S.lump(p.clone().addScaledVector(y, -0.03 * m).addScaledVector(n, 0.09 * m).add(V(0, 0, e * m)), V(0, 0, 0.014 * m), y.clone().multiplyScalar(0.06 * m), n.clone().multiplyScalar(0.012 * m), Stuff.Leather, 0.4);
    }
    S.sheet(20, 2, (u, v) => skin(z + (v - 0.5) * 0.09 * m, (u * 2 - 1) * a, base + 0.012), Stuff.Leather, false, 1);
    // Bedding, for whoever it is that sleeps.
    const top = skin(z + 0.02 * m, 0, 0.09), r = 0.082 * m, w = Math.min(0.3, f.half + 0.1) * m;
    S.sheet(14, 10, (u, v) => { const x = (v * 2 - 1) * w, k = Math.min(1, (1 - Math.abs(v * 2 - 1)) * 9 + 0.001), c = u * TAU; return V(x, top.y + Math.sin(c) * r * Math.pow(k, 0.4) - Math.abs(x) * 0.12, top.z + Math.cos(c) * r * Math.pow(k, 0.4)); }, Stuff.Canvas, false, 2);
    for (const x of [-0.5, 0.5]) S.tube(Array.from({ length: 12 }, (_, i) => { const c = (i / 12) * TAU; return V(x * w, top.y + Math.sin(c) * r * 1.06 - 0.06 * w, top.z + Math.cos(c) * r * 1.06); }), 0.011 * m, Stuff.Leather, 5, true);
  }
  if (t.lamp) {
    const p = lampAt(f), c = V(...p), up = V(0, m, 0);
    S.lump(c, V(0.045 * m, 0, 0), V(0, 0.062 * m, 0), V(0, 0, 0.045 * m), Stuff.Glow, 0.8);
    for (const y of [-0.07, 0.07]) S.lump(c.clone().addScaledVector(up, y), V(0.056 * m, 0, 0), V(0, 0.012 * m, 0), V(0, 0, 0.056 * m), Stuff.Metal, 0.7);
    for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + 0.78, x = Math.cos(a) * 0.052 * m, z = Math.sin(a) * 0.052 * m; S.tube([c.clone().add(V(x, -0.07 * m, z)), c.clone().add(V(x, 0.07 * m, z))], 0.005 * m, Stuff.Metal, 5); }
    S.tube([c.clone().addScaledVector(up, 0.07), c.clone().add(V(-0.03 * m, 0.14 * m, 0)), c.clone().add(V(-0.13 * m, 0.12 * m, 0))], 0.008 * m, Stuff.Metal, 6);
  }
  if (!S.idx.length) return null;
  const g = new THREE.BufferGeometry(), n = S.pos.length / 3;
  g.setAttribute('position', new THREE.Float32BufferAttribute(S.pos, 3)); g.setAttribute('aTack', new THREE.Float32BufferAttribute(S.tag, 4)); g.setIndex(S.idx); g.computeVertexNormals();
  for (const a of f.wings ? ['aWing'] : ['aRig', 'aBit']) g.setAttribute(a, new THREE.Float32BufferAttribute(new Float32Array(n * 4), 4));
  if (f.wings) g.setAttribute('aMat', new THREE.Float32BufferAttribute(new Float32Array(n), 1));
  return g;
}

export const TACK_PARS = /* glsl */ `uniform sampler2D uDetail; uniform vec3 uClothA, uClothB; varying vec4 vT; varying vec3 vW; float tkRough, tkMetal, tkGlow;`;
export const TACK_COLOR = /* glsl */ `
  {
    vec2 u = vT.xy; float k = floor(vT.z + 0.5); vec4 d = texture2D(uDetail, vW.xz * 1.9 + vW.y * 1.3), e = texture2D(uDetail, vW.zy * 7.0); tkRough = 0.85; tkMetal = 0.0; tkGlow = 0.0; vec3 c;
    if (k < 0.5) {
      // Woven: bands towards both ends, a row of diamonds between them, and a dark hem.
      float z = abs(u.y * 2.0 - 1.0), x = abs(u.x * 2.0 - 1.0), n = fract(u.x * 13.0) - 0.5, band = step(0.8, z) * step(z, 0.87) + step(0.5, z) * step(z, 0.53);
      float dia = step(abs(n) + abs(z - 0.665) * 5.2, 0.42) - step(abs(n) + abs(z - 0.665) * 5.2, 0.17);
      c = mix(uClothA, uClothB, clamp(band + dia, 0.0, 1.0)); c = mix(c, uClothB * 0.5, step(0.955, max(z, x)));
      c *= 0.72 + 0.4 * d.r + 0.16 * sin(u.x * 420.0) * sin(u.y * 300.0) * (1.0 - smoothstep(0.0, 0.02, fwidth(u.x)));
    } else if (k < 1.5) {
      c = mix(vec3(0.085, 0.036, 0.016), vec3(0.19, 0.088, 0.036), d.r * 0.7 + e.r * 0.3); float x = min(u.x, 1.0 - u.x), y = min(u.y, 1.0 - u.y), s = min(x, y);
      if (vT.w < 0.5) c = mix(c, vec3(0.42, 0.3, 0.16), step(0.035, s) * step(s, 0.045) * step(0.4, fract((u.x + u.y) * 34.0)) * 0.7);
      tkRough = 0.46 + 0.25 * e.r;
    } else if (k < 2.5) { c = vec3(0.46, 0.33, 0.14) * (0.7 + 0.5 * d.r); tkRough = 0.3 + 0.2 * e.r; tkMetal = 0.85; }
    else if (k < 3.5) { c = vec3(0.9, 0.55, 0.2); tkGlow = 1.0; }
    else { c = vT.w > 1.5 ? mix(uClothA, uClothB, 0.35) * (0.6 + 0.5 * e.r) : vec3(0.21, 0.175, 0.105) * (0.65 + 0.45 * d.r + 0.25 * e.r); tkRough = 0.92; }
    diffuseColor.rgb = max(c, vec3(0.003));
  }`;

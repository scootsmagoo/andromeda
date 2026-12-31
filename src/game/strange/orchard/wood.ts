import * as THREE from 'three';
import { TAU, clamp, hsl, lerp, mixRgb, smoothstep, type Rgb } from '../../../core/math';
import { Rng, hash32 } from '../../../core/rng';
import type { LitUniforms } from '../../../render/lit';
import type { World } from '../../../render/world';
import { Clay, wobble } from './clay';
import { v, type V3 } from './plan';
import { BLOOMS, HERE, type Bloom, type Fruit, type Tree } from './skeleton';
import { fruitMat, own, solid, tuftMat, type Glows, type Shared } from './stuff';

/** The tree as something to see, whichever side of it you are on. `o` is what stands at 0 0 0. In slices; everything goes in `bin`. */
export interface WoodParts { group: THREE.Group; bin: { dispose(): void }[] }
const BARK: Rgb = [0.2, 0.115, 0.085], DARK: Rgb = [0.075, 0.045, 0.06], MOSS: Rgb = [0.1, 0.16, 0.05];
/** How bright a blossom makes what is near it. */
class Near { private cells = new Map<number, Bloom[]>(); constructor(L: Bloom[]) { for (const b of L) { const k = this.key(b.p); (this.cells.get(k) ?? this.cells.set(k, []).get(k)!).push(b); } } private key(p: V3, x = 0, y = 0, z = 0) { return (Math.floor(p.x / 170) + x + 500) * 1e6 + (Math.floor(p.y / 170) + y + 500) * 1e3 + Math.floor(p.z / 170) + z + 500; }
  at(p: V3, out: number[]) { out[0] = out[1] = out[2] = 0; for (let x = -1; x < 2; x++) for (let y = -1; y < 2; y++) for (let z = -1; z < 2; z++) for (const b of this.cells.get(this.key(p, x, y, z)) ?? []) { const d = b.p.distanceTo(p) / b.r, k = 1.5 * Math.max(0, 1 - d / 8) ** 2 / (0.7 + d * d * 0.12); out[0] += b.col[0] * k; out[1]! += b.col[1] * k; out[2]! += b.col[2] * k; } return out; } }
/** Leaves on a twig, about one across, spreading along +y: `n` of them, `k` long. */
function sprig(n: number, k: number, fine = false): THREE.BufferGeometry {
  const c = new Clay(), g = new Rng(5); for (let i = 0; i < n; i++) { const x = i / n, a = i * 2.4, tip = i === n - 1, l = k * (0.42 + 0.2 * g.next()), out = n > 12 ? 0.34 * g.next() * (1 - 0.5 * x) : 0; c.at(Math.sin(a) * out, x * 0.7 - 0.28 + 0.06 * g.next(), Math.cos(a) * out, () => { const t = 0.42 + 0.62 * x * (0.8 + 0.4 * g.next()); c.mat('plain', [t, t, t]); const at = c.count, w = l * (fine ? 0.23 : 0.27), ny = 0.8, dip = -0.12 * l; if (fine) { c.vert(0, 0, 0, 0, ny, -0.6); c.vert(w, l * 0.36, 0.07 * l, 0.75, ny, -0.3); c.vert(w * 0.72, l * 0.7, 0.02, 0.6, ny, 0); c.vert(0, l, dip * 1.6, 0, 1, 0.3); c.vert(-w * 0.72, l * 0.7, 0.02, -0.6, ny, 0); c.vert(-w, l * 0.36, 0.07 * l, -0.75, ny, -0.3); c.vert(0, l * 0.5, -0.03 * l, 0, ny, -0.3); for (let j = 0; j < 6; j++) c.i.push(at + 6, at + j, at + ((j + 1) % 6)); return; } c.vert(0, 0, 0, 0, ny, -0.6); c.vert(w, l * 0.45, 0.05, 0.6, ny, -0.3); c.vert(0, l, dip, 0, 1, 0.3); c.vert(-w, l * 0.45, 0.05, -0.6, ny, -0.3); c.i.push(at, at + 1, at + 2, at, at + 2, at + 3); }, a, tip ? 0.1 : 1.05 + 0.4 * (g.next() - 0.5)); }
  const b = c.build(); b.deleteAttribute('aK'); return b;
}
/** What the skin of a far-off world is: two colours, its air, and four numbers. See `fruitMat`. */
const KINDS: readonly [Rgb, Rgb, Rgb, number, number, number, number][] = [
  [[0.03, 0.1, 0.24], [0.13, 0.24, 0.07], [0.35, 0.6, 1], 2.2, 1, 0.5, 0.86], [[0.5, 0.27, 0.13], [0.72, 0.47, 0.24], [1, 0.6, 0.35], 2.6, 2.6, 0.48, 1.3], [[0.55, 0.66, 0.8], [0.8, 0.85, 0.92], [0.6, 0.75, 1], 2.4, 1, 0.46, 0.6], [[0.6, 0.42, 0.3], [0.85, 0.72, 0.52], [1, 0.8, 0.55], 1.1, 7, 0.5, 1.4],
  [[0.05, 0.22, 0.2], [0.42, 0.5, 0.16], [0.5, 1, 0.7], 3, 1, 0.42, 1], [[0.3, 0.07, 0.09], [0.6, 0.22, 0.16], [1, 0.45, 0.4], 2.8, 1.4, 0.52, 1.3], [[0.02, 0.13, 0.22], [0.75, 0.66, 0.44], [0.3, 0.85, 1], 3.4, 1, 0.66, 0.9], [[0.2, 0.12, 0.36], [0.5, 0.36, 0.7], [0.75, 0.55, 1], 2, 1.8, 0.5, 1.1],
];
export function* wood(T: Tree, w: World, lit: LitUniforms, s: Shared, o: V3, glows: Glows, opt: { /** Worlds round enough to look at from close by. */ near: number; /** Seen from in among it: the far side can be plainer. */ within?: boolean; /** Worlds besides the ones that grow by themselves. */ more?: Fruit[]; skip?: (i: number) => boolean }): Generator<void, WoodParts> {
  void w; const bin: WoodParts['bin'] = [], group = new THREE.Group(), lamp = new Near(T.blooms), q = v(), e: number[] = [0, 0, 0], keep = <X extends { dispose(): void }>(x: X) => { bin.push(x); return x; };
  // Two cuts of bark, so that the grain of it suits the thickness.
  for (const big of [true, false]) {
    const c = new Clay(), mat = keep(solid(lit, s, own(0, [0, 0, 0], 0), big ? 46 : 13)); let n = 0;
    for (let li = 0; li < T.limbs.length; li++) {
      const L = T.limbs[li]!; if (L.depth < 2 !== big || opt.skip?.(li) || (opt.within && L.depth === 4 && L.pts[0]!.distanceTo(HERE) > 1500)) continue; const from = c.count; c.mat('bark', BARK);
      c.tube(L.pts.map((p) => p.clone().sub(o)), L.r, [40, 18, 9, 6, 4][L.depth], [0.16, 0.12, 0.08, 0, 0][L.depth], L.depth < 3);
      for (let i = from; i < c.count; i++) { q.set(c.p[i * 3]! + o.x, c.p[i * 3 + 1]! + o.y, c.p[i * 3 + 2]! + o.z); const up = c.n[i * 3 + 1]!, m = smoothstep(0.15, 0.75, up + 0.5 * wobble.get(q.x / 90, q.y / 90, q.z / 90)) * (q.y > -500 ? 0.8 : 0.25), in_ = clamp(1 - Math.hypot(q.x, (q.y - 900) * 0.8, q.z) / 1700, 0, 1), k = 1 - 0.45 * in_ * (L.depth ? 1 : 0.3); lamp.at(q, e); const b = mixRgb(mixRgb(DARK, BARK, clamp(0.6 + 0.5 * up, 0, 1)), MOSS, m); for (let j = 0; j < 3; j++) c.c[i * 3 + j] = b[j]! * k * (1 + 1.4 * e[j]!); }
      if (++n % (big ? 6 : 50) === 0) yield;
    }
    const m = new THREE.Mesh(keep(c.build()), mat); m.frustumCulled = false; group.add(m); yield;
  }
  // Leaves: deep and blue inside, gold where the light gets to them, and pink next to a flower.
  const mat = keep(tuftMat(lit, s)), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), up = v(0, 1, 0), S = v(), C = new THREE.Color(), rnd = new Rng(77), cuts = opt.within ? [[0, 380, 25, 0.5, 1.25], [380, 800, 14, 0.76, 1.3], [800, 1500, 5, 1.2, 1.45], [1500, 1e9, 3, 1.5, 1.6]] : [[0, 380, 34, 0.44, 1.25], [380, 900, 18, 0.7, 1.3], [900, 1e9, 8, 1, 1.4]];
  for (const [lo, hi, leaves, size, grow] of cuts as [number, number, number, number, number][]) {
    const list = T.tufts.filter((t) => { const d = t.p.distanceTo(HERE); return d >= lo && d < hi; }), geo = keep(sprig(leaves, size, hi === 380)), G = new Float32Array(list.length * 3), I = keep(new THREE.InstancedMesh(geo, mat, list.length));
    for (let i = 0; i < list.length; i++) {
      // Olive to gold by where the light gets, with a bough here and there gone over to rose.
      const t = list[i]!, r = Math.hypot(t.p.x, (t.p.y - 820) * 0.95, t.p.z), out = smoothstep(500, 1750, r + (t.p.y - 700) * 0.3), n = wobble.get(t.p.x / 260, t.p.y / 260, t.p.z / 260), rose = smoothstep(0.34, 0.6, wobble.get(t.p.x / 420 + 9, t.p.y / 420, t.p.z / 420)); lamp.at(t.p, e);
      Q.setFromUnitVectors(up, t.d); M.compose(q.copy(t.p).sub(o), Q, S.setScalar(t.s * grow)); I.setMatrixAt(i, M); const c = mixRgb(hsl(lerp(0.4, 0.235, out) + 0.045 * n + 0.03 * (rnd.next() - 0.5), lerp(0.5, 0.62, out), lerp(0.16, 0.36, out) * (0.75 + 0.5 * rnd.next())), hsl(0.02 + 0.03 * n, 0.62, 0.42), rose * 0.8); I.setColorAt(i, C.setRGB(c[0], c[1], c[2])); G.set([e[0]! * 1.5, e[1]! * 1.3, e[2]! * 1.3], i * 3); if (i % 1500 === 1499) yield;
    }
    geo.setAttribute('iG', new THREE.InstancedBufferAttribute(G, 3)); I.frustumCulled = false; group.add(I); yield;
  }
  // Worlds, on their stalks.
  const all = [...T.fruit, ...(opt.more ?? [])], far = all.map((f, i) => ({ f, i, d: f.p.distanceTo(o) })).sort((a, b) => a.d - b.d), lots = [far.slice(0, opt.near), far.slice(opt.near).filter((x) => !opt.within || x.d < 1500), opt.within ? far.slice(opt.near).filter((x) => x.d >= 1500) : []], fm = keep(fruitMat(lit, s)), st = new Clay();
  lots.forEach((L, k) => {
    if (!L.length) return; const g = keep(ballGeo([opt.within ? 6 : 8, 2, 1][k]!)), m = keep(new THREE.InstancedMesh(g, fm, L.length)), A = new Float32Array(L.length * 3), B = new Float32Array(L.length * 3), D = new Float32Array(L.length * 3), P = new Float32Array(L.length * 4);
    L.forEach(({ f, i }, j) => { const [a, b, d, ...p] = KINDS[f.kind]!, r = new Rng(hash32(0xf2, i)), tint = (c: Rgb): Rgb => [c[0] * r.range(0.75, 1.25), c[1] * r.range(0.8, 1.2), c[2] * r.range(0.75, 1.25)]; Q.setFromUnitVectors(up, v(r.range(-0.4, 0.4), 1, r.range(-0.4, 0.4)).normalize()); M.compose(q.copy(f.p).sub(o), Q, S.setScalar(f.r)); m.setMatrixAt(j, M); A.set(tint(a), j * 3); B.set(tint(b), j * 3); D.set(d, j * 3); P.set([p[0] * r.range(0.8, 1.4), p[1], p[2] + r.range(-0.05, 0.05), p[3]], j * 4); glows.add(q.clone(), f.r * 1.28, d, 0.34, 2); });
    g.setAttribute('iA', new THREE.InstancedBufferAttribute(A, 3)); g.setAttribute('iB', new THREE.InstancedBufferAttribute(B, 3)); g.setAttribute('iD', new THREE.InstancedBufferAttribute(D, 3)); g.setAttribute('iP', new THREE.InstancedBufferAttribute(P, 4)); m.frustumCulled = false; group.add(m);
  });
  st.mat('bark', [0.16, 0.13, 0.06]); for (const f of all) { const a = f.from.clone().sub(o), b = f.p.clone().sub(o); b.y += f.r * 0.97; const m = a.clone().lerp(b, 0.5); m.y += 6; st.tube([a, m, b], [f.r * 0.05 + 0.5, f.r * 0.035 + 0.4, f.r * 0.06 + 0.5], 4, 0, false); if (st.count % 900 < 15) yield; }
  // Stars in flower.
  st.mat('plain', [1, 1, 1]); for (const [i, b] of T.blooms.entries()) { flower(st, b.p.clone().sub(o), b.up, b.r, b.col, b.p.distanceTo(HERE) < 900 ? 4 : 2); glows.add(b.p.clone().sub(o), b.r * (opt.within ? 3.1 : 3.8), b.col, opt.within ? 0.8 : 1.15, 1); if (i % 40 === 39) yield; }
  const sm = new THREE.Mesh(keep(st.build()), keep(solid(lit, s, own(0, [0, 0, 0], 0), 4))); sm.frustumCulled = false; group.add(sm);
  return { group, bin };
}
/** Smooth ball, no seams. */
export function ballGeo(detail: number) { const g = new THREE.IcosahedronGeometry(1, detail); g.deleteAttribute('uv'); g.setAttribute('normal', g.attributes.position!.clone()); return g; }
/** Five petals and a star in the middle of them. */
export function flower(c: Clay, p: V3, up: V3, r: number, col: Rgb, seg = 3) {
  const pale = mixRgb(col, [1, 1, 1], 0.45); c.aim(p, up, () => { for (let ring = 0; ring < 2; ring++) for (let i = 0; i < 5; i++) { c.mat('glow', mixRgb(col, pale, ring), ring ? 1.5 : 0.8); c.at(0, -r * 0.1, 0, () => c.leaf(r * (ring ? 0.8 : 1.15), r * (ring ? 0.5 : 0.74), ring ? -0.8 : -0.5, -0.22, seg, pale), ((i + ring * 0.5) / 5) * TAU, ring ? 0.75 : 1.2, 0); } c.mat('glow', mixRgb(col, [1, 1, 1], 0.75), 9); c.ball(0, r * 0.12, 0, r * 0.2, seg > 3 ? 8 : 5); });
}
export { BLOOMS };

import * as THREE from 'three';
import { Rng, hash32 } from '../core/rng';
import { Noise } from '../core/noise';
import { mixRgb, smoothstep, type Rgb } from '../core/math';
import type { PlanetDef } from '../universe/types';
import type { ScatterResult } from '../workers/build';
import { KIND, dealt, type Hand, type PlantKind } from '../universe/plants';
import { CROWNS, SHAPES, shapeOf } from './flora-kinds';
import { patchLit, type LitUniforms } from './lit';
import type { SharedTextures } from './textures';

/** Accumulates triangles with colour, sway and glow for one merged plant mesh. */
export class MeshBuilder {
  p: number[] = []; n: number[] = []; uv: number[] = []; c: number[] = []; s: number[] = []; idx: number[] = [];
  /** Every stretch of stem, for whoever walks into it: both ends and how thick there. See game/solids.ts. */ limbs: number[] = [];
  vert(p: THREE.Vector3, n: THREE.Vector3, u: number, v: number, c: Rgb, sway: number, glow: number): number {
    this.p.push(p.x, p.y, p.z);
    this.n.push(n.x, n.y, n.z);
    this.uv.push(u, v);
    this.c.push(c[0], c[1], c[2]);
    this.s.push(sway, glow);
    return this.p.length / 3 - 1;
  }
  tri(a: number, b: number, c: number) {
    this.idx.push(a, b, c);
  }
  /** Tapered tube along a polyline. */
  tube(path: THREE.Vector3[], radii: number[], sides: number, c: Rgb, sway: (t: number) => number, glow = 0) {
    const rings: number[][] = [];
    const nrm = new THREE.Vector3(), up = new THREE.Vector3();
    for (let i = 1; i < path.length; i++) this.limbs.push(...path[i - 1]!.toArray(), ...path[i]!.toArray(), radii[i - 1]!, radii[i]!);
    for (let i = 0; i < path.length; i++) {
      const dir = path[Math.min(i + 1, path.length - 1)]!.clone().sub(path[Math.max(i - 1, 0)]!).normalize();
      up.set(0, 0, 1);
      if (Math.abs(dir.z) > 0.9) up.set(1, 0, 0);
      const a = up.clone().cross(dir).normalize(), b = dir.clone().cross(a);
      const ring: number[] = [];
      for (let k = 0; k <= sides; k++) {
        const th = (k / sides) * Math.PI * 2;
        nrm.copy(a).multiplyScalar(Math.cos(th)).addScaledVector(b, Math.sin(th));
        const pos = path[i]!.clone().addScaledVector(nrm, radii[i]!);
        const shade = 0.75 + 0.25 * (i / path.length);
        ring.push(this.vert(pos, nrm, 0.52 + 0.46 * (k / sides), (i * 0.37) % 1, [c[0] * shade, c[1] * shade, c[2] * shade], sway(i / (path.length - 1)), glow));
      }
      rings.push(ring);
    }
    for (let i = 0; i + 1 < rings.length; i++)
      for (let k = 0; k < sides; k++) {
        const a = rings[i]![k]!, b = rings[i]![k + 1]!, d = rings[i + 1]![k]!, e = rings[i + 1]![k + 1]!;
        this.tri(a, b, d);
        this.tri(b, e, d);
      }
  }
  /** A leafy card. Normals come from `out` so a crown shades like a solid mass. */
  card(center: THREE.Vector3, right: THREE.Vector3, up: THREE.Vector3, out: THREE.Vector3, c: Rgb, sway: number, glow: number) {
    const q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => {
      const pos = center.clone().addScaledVector(right, x!).addScaledVector(up, y!);
      const shade = 0.72 + 0.28 * (y! * 0.5 + 0.5);
      return this.vert(pos, out, 0.01 + 0.48 * (x! * 0.5 + 0.5), y! * 0.5 + 0.5, [c[0] * shade, c[1] * shade, c[2] * shade], sway, glow);
    });
    this.tri(q[0]!, q[1]!, q[2]!);
    this.tri(q[0]!, q[2]!, q[3]!);
  }
  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setAttribute('aSway', new THREE.Float32BufferAttribute(this.s, 2));
    g.setIndex(this.idx);
    g.userData.limbs = this.limbs;
    return g;
  }
}

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

/** Left half: a spray of leaves with alpha. Right half: bark. Neutral tones, tinted per plant. */
function foliageTexture(style: number, seed: number): THREE.CanvasTexture {
  const S = 512;
  const cv = document.createElement('canvas');
  cv.width = S * 2;
  cv.height = S;
  const g = cv.getContext('2d')!;
  const rng = new Rng(seed);
  g.save();
  g.beginPath();
  g.rect(0, 0, S, S);
  g.clip();
  const leaf = (x: number, y: number, a: number, len: number, wid: number, tone: number) => {
    g.save();
    g.translate(x, y);
    g.rotate(a);
    const grad = g.createLinearGradient(0, -wid, 0, wid);
    grad.addColorStop(0, `rgb(${tone + 24},${tone + 24},${tone + 18})`);
    grad.addColorStop(0.5, `rgb(${tone - 22},${tone - 20},${tone - 26})`);
    grad.addColorStop(1, `rgb(${tone + 6},${tone + 8},${tone})`);
    g.fillStyle = grad;
    g.beginPath();
    g.moveTo(0, 0);
    g.quadraticCurveTo(len * 0.45, -wid, len, 0);
    g.quadraticCurveTo(len * 0.45, wid, 0, 0);
    g.fill();
    g.restore();
  };
  if (style === 0) {
    // Needled boughs.
    for (let b = 0; b < 13; b++) {
      const y0 = S * (0.96 - b * 0.066), dir = b % 2 ? 1 : -1;
      const len = S * (0.46 - b * 0.021);
      for (let k = 0; k < 120; k++) {
        const t = k / 74;
        const x = S / 2 + dir * len * t, y = y0 + S * 0.11 * t * t;
        leaf(x, y, (dir > 0 ? 0 : Math.PI) + rng.range(-1.1, 1.1), rng.range(30, 58) * (1 - t * 0.5), 7.5, rng.int(120, 225));
      }
    }
  } else {
    const n = style === 1 ? 190 : 150;
    for (let k = 0; k < n; k++) {
      const r = Math.sqrt(rng.next()) * S * 0.4, a = rng.range(0, 6.28);
      const x = S / 2 + Math.cos(a) * r, y = S / 2 + Math.sin(a) * r;
      leaf(x, y, a + rng.range(-0.9, 0.9), rng.range(34, 66), rng.range(9, 17), 110 + Math.floor((k / n) * 110) + rng.int(-14, 14));
    }
  }
  g.restore();
  // Bark.
  g.fillStyle = '#9a9a9a';
  g.fillRect(S, 0, S, S);
  for (let k = 0; k < 900; k++) {
    const x = S + rng.range(0, S), y = rng.range(-40, S), t = rng.int(70, 215);
    g.strokeStyle = `rgba(${t},${t},${t},0.55)`;
    g.lineWidth = rng.range(1, 4.5);
    g.beginPath();
    g.moveTo(x, y);
    g.bezierCurveTo(x + rng.range(-9, 9), y + 20, x + rng.range(-9, 9), y + 46, x + rng.range(-6, 6), y + rng.range(50, 90));
    g.stroke();
  }
  // Bleed leaf colour into transparent texels so mipmaps have no dark halo.
  const img = g.getImageData(0, 0, S, S);
  for (let i = 0; i < img.data.length; i += 4)
    if (img.data[i + 3]! < 8) img.data[i] = img.data[i + 1] = img.data[i + 2] = 165;
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

export function tree(style: number, h: number, leafA: Rgb, leafB: Rgb, bark: Rgb, glow: number, seed: number, far: boolean): THREE.BufferGeometry {
  const rng = new Rng(seed);
  const m = new MeshBuilder();
  const sides = far ? 4 : 7;
  const leaf = () => mixRgb(leafA, leafB, rng.next());
  if (style === 0) {
    const lean = V(rng.range(-0.04, 0.04) * h, h, rng.range(-0.04, 0.04) * h);
    m.tube([V(0, 0, 0), lean.clone().multiplyScalar(0.5), lean], [h * 0.028, h * 0.017, 0.01], sides, bark, (t) => t * 0.25);
    const tiers = far ? 7 : 15, w = rng.range(0.2, 0.27);
    for (let i = 0; i < tiers; i++) {
      const t = i / (tiers - 1), y = h * (0.14 + 0.82 * t), r = h * w * Math.pow(1 - t, 0.8) + h * 0.02;
      const n = far ? 3 : 5;
      const off = rng.range(0, 6);
      for (let k = 0; k < n; k++) {
        const a = off + (k / n) * 6.283, o = V(Math.cos(a), 0, Math.sin(a));
        const dir = o.clone().multiplyScalar(0.9).add(V(0, -0.35 + t * 0.55, 0)).normalize();
        const right = V(-o.z, 0, o.x).multiplyScalar(r * (far ? 0.8 : 0.56));
        const c = V(0, y, 0).addScaledVector(dir, r * 0.52);
        // The bough texture hangs from its top edge; point that at the trunk.
        m.card(c, right, dir.clone().multiplyScalar(-r * 0.56), o.clone().multiplyScalar(0.75).add(V(0, 0.65, 0)).normalize(), leaf(), 0.35 + 0.65 * t, glow);
      }
    }
  } else if (style === 1) {
    const tips: THREE.Vector3[] = [];
    const flat = rng.range(0.32, 0.75);
    const grow = (from: THREE.Vector3, dir: THREE.Vector3, len: number, rad: number, depth: number) => {
      const mid = from.clone().addScaledVector(dir, len * 0.5).add(V(rng.range(-1, 1), 0, rng.range(-1, 1)).multiplyScalar(len * 0.09));
      const to = from.clone().addScaledVector(dir, len);
      m.tube([from, mid, to], [rad, rad * 0.8, rad * 0.58], Math.max(3, sides - depth), bark, (t) => (depth + t) * 0.12);
      if (depth >= (far ? 1 : 2)) {
        tips.push(to);
        return;
      }
      const n = depth === 0 ? 5 : 3, o = rng.range(0, 6);
      for (let k = 0; k < n; k++) {
        const a = o + (k / n) * 6.283 + rng.range(-0.3, 0.3), s = rng.range(0.55, 1);
        grow(to, V(Math.cos(a) * s, rng.range(0.35, 0.85) * (1.25 - flat), Math.sin(a) * s).normalize(), len * rng.range(0.48, 0.66), rad * 0.5, depth + 1);
      }
    };
    grow(V(), V(rng.range(-0.1, 0.1), 1, rng.range(-0.1, 0.1)).normalize(), h * 0.46, h * 0.034, 0);
    const mid = V(0, h * 0.62, 0);
    const sz = h * (far ? 0.26 : 0.14);
    for (const t of tips) {
      const n = far ? 2 : 6;
      for (let k = 0; k < n; k++) {
        const c = t.clone().add(V(rng.range(-1, 1), rng.range(-0.35, 0.6), rng.range(-1, 1)).multiplyScalar(h * 0.085));
        const out = c.clone().sub(mid).normalize().multiplyScalar(0.8).add(V(0, 0.55, 0)).normalize();
        const a = rng.range(0, 6.283), tilt = rng.range(-0.7, 0.7), s = sz * rng.range(0.7, 1.15);
        m.card(c, V(Math.cos(a), 0, Math.sin(a)).multiplyScalar(s), V(-Math.sin(a) * tilt, 1, Math.cos(a) * tilt).normalize().multiplyScalar(s * 0.85), out, leaf(), 0.7, glow);
      }
    }
  } else if (style === 2) {
    const bend = V(rng.range(-0.3, 0.3), 0, rng.range(-0.3, 0.3)).multiplyScalar(h);
    const path = Array.from({ length: far ? 4 : 8 }, (_, i, a = i / (far ? 3 : 7)) => V(bend.x * a * a, h * a, bend.z * a * a));
    m.tube(path, path.map((_, i) => h * 0.024 * (1.3 - 0.6 * (i / path.length))), sides, bark, (t) => t * 0.3);
    const top = path[path.length - 1]!;
    const n = far ? 8 : 15, L = h * rng.range(0.36, 0.5);
    for (let k = 0; k < n; k++) {
      const a = (k / n) * 6.283 + rng.range(-0.15, 0.15), o = V(Math.cos(a), 0, Math.sin(a)), side = V(-o.z, 0, o.x);
      const rise = rng.range(0.1, 0.85), seg = far ? 3 : 6, col = leaf();
      let prev: number[] | null = null;
      for (let i = 0; i <= seg; i++) {
        const t = i / seg;
        const c = top.clone().addScaledVector(o, L * t * (1 - 0.18 * t)).add(V(0, L * (rise * t - (0.55 + rise * 0.6) * t * t), 0));
        const w = L * 0.13 * Math.sin(Math.PI * Math.min(0.97, 0.12 + t * 0.86));
        const nn = V(0, 1, 0).addScaledVector(o, 0.3).normalize();
        const shade: Rgb = [col[0] * (0.65 + 0.4 * t), col[1] * (0.65 + 0.4 * t), col[2] * (0.65 + 0.4 * t)];
        // Solid patch of bark texture, folded along the rib.
        const row = [m.vert(c.clone().addScaledVector(side, -w).add(V(0, -w * 0.5, 0)), nn, 0.6, t, shade, 0.4 + t, glow * t), m.vert(c, nn, 0.75, t, shade, 0.4 + t, glow * t), m.vert(c.clone().addScaledVector(side, w).add(V(0, -w * 0.5, 0)), nn, 0.9, t, shade, 0.4 + t, glow * t)];
        if (prev) for (const j of [0, 1]) {
          m.tri(prev[j]!, prev[j + 1]!, row[j]!);
          m.tri(prev[j + 1]!, row[j + 1]!, row[j]!);
        }
        prev = row;
      }
    }
  } else {
    // Fleshy columns with swollen, glowing tips. Cactus on deserts, stranger elsewhere.
    const arms = far ? 3 : rng.int(4, 7);
    const col = (from: THREE.Vector3, dir: THREE.Vector3, len: number, rad: number) => {
      const N = far ? 5 : 10;
      const path: THREE.Vector3[] = [], rr: number[] = [];
      const d = dir.clone(), at = from.clone();
      for (let i = 0; i <= N; i++) {
        const t = i / N;
        path.push(at.clone());
        rr.push(rad * (0.8 + 0.35 * Math.sin(t * 9) * 0.3 + 0.35 * Math.sin(Math.PI * t)) * (t > 0.92 ? 0.35 : 1));
        d.lerp(V(0, 1, 0), 0.22).normalize();
        at.addScaledVector(d, len / N);
      }
      m.tube(path, rr, far ? 5 : 9, mixRgb(bark, leaf(), 0.75), (t) => t * 0.12, glow * 0.6);
      const tip = path[path.length - 1]!;
      m.tube([tip.clone().add(V(0, -rad * 0.2, 0)), tip.clone().add(V(0, rad * 0.7, 0)), tip.clone().add(V(0, rad * 1.5, 0))], [rad * 0.35, rad * 0.85, 0.01], far ? 5 : 8, leafB, () => 0.12, glow * 2);
    };
    col(V(), V(0, 1, 0), h, h * 0.075);
    for (let k = 0; k < arms; k++) {
      const a = (k / arms) * 6.283 + rng.range(-0.3, 0.3);
      col(V(0, h * rng.range(0.15, 0.55), 0), V(Math.cos(a), 0.25, Math.sin(a)).normalize(), h * rng.range(0.25, 0.55), h * rng.range(0.035, 0.055));
    }
  }
  return m.build();
}

export function rock(seed: number, detail: number): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(1, detail);
  const n = new Noise(seed), rng = new Rng(seed);
  const p = g.getAttribute('position') as THREE.BufferAttribute;
  const cuts = Array.from({ length: 6 }, () => ({ n: V(rng.gauss(), rng.gauss() * 0.7, rng.gauss()).normalize(), d: rng.range(0.55, 0.85) }));
  const v = V();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    // Chisel flat faces, then roughen.
    for (const c of cuts) {
      const e = v.dot(c.n) - c.d;
      if (e > 0) v.addScaledVector(c.n, -e * 0.85);
    }
    v.multiplyScalar(1 + n.fbm(v.x, v.y, v.z, 1.1, 4, 0) * 0.24);
    p.setXYZ(i, v.x, v.y * 0.85, v.z);
  }
  g.computeVertexNormals();
  // Icosahedron faces do not share vertices; average normals by position.
  const map = new Map<string, THREE.Vector3>();
  const nn = g.getAttribute('normal') as THREE.BufferAttribute;
  const key = (i: number) => `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`;
  for (let i = 0; i < p.count; i++) {
    const k = key(i);
    const a = map.get(k) ?? V();
    a.add(v.fromBufferAttribute(nn, i));
    map.set(k, a);
  }
  for (let i = 0; i < p.count; i++) {
    v.copy(map.get(key(i))!).normalize();
    nn.setXYZ(i, v.x, v.y, v.z);
  }
  g.deleteAttribute('uv');
  return g;
}

function grassClump(seed: number, a: Rgb, b: Rgb, glow: number, far = false, light = false): THREE.BufferGeometry {
  const rng = new Rng(seed), m = new MeshBuilder(), tuft = [0, 1, 2].map((i) => { const a = i * 2.1 + rng.next(), r = 0.16 + 0.3 * rng.next(); return { x: Math.cos(a) * r, z: Math.sin(a) * r, h: rng.range(0.75, 1.15) }; });
  for (let k = 0; k < (far ? 6 : light ? 18 : 15); k++) {
    // In tussocks, each a few blades falling outwards from one foot, with a stray here and there: one by one they look like nails in a board.
    const q = tuft[k % tuft.length]!, stray = k % 6 === 5, an = rng.range(0, 6.283), r = Math.sqrt(rng.next()) * (stray ? 0.62 : 0.085), h = rng.range(0.28, 0.6) * (stray ? 0.7 : q.h), w = rng.range(0.011, 0.021) * (far ? 2.3 : 1);
    const base = V((stray ? 0 : q.x) + Math.cos(an) * r, 0, (stray ? 0 : q.z) + Math.sin(an) * r), ya = an - 1.571 + rng.range(-0.7, 0.7), side = V(Math.cos(ya), 0, Math.sin(ya)), lean = V(-Math.sin(ya), 0, Math.cos(ya)).multiplyScalar(rng.range(0.12, 0.62) * h);
    const c = mixRgb(a, b, rng.next());
    const rows: number[][] = [];
    for (let i = 0; i < (light && !far ? 2 : 3); i++) {
      const t = i / (light && !far ? 1.8 : 2.6), p = base.clone().add(V(0, h * t, 0)).addScaledVector(lean, t * t);
      const sh = 0.42 + 0.72 * t, s: Rgb = [c[0] * sh, c[1] * sh, c[2] * sh];
      const nn = V(0, 1, 0).addScaledVector(side, 0.15).normalize();
      rows.push([m.vert(p.clone().addScaledVector(side, -w * (1 - t * 0.5)), nn, 0.7, t, s, t * 0.8, 0), m.vert(p.clone().addScaledVector(side, w * (1 - t * 0.5)), nn, 0.75, t, s, t * 0.8, 0)]);
    }
    if (far) {
      // Distant blades are single triangles.
      m.tri(rows[0]![0]!, rows[0]![1]!, rows[2]![0]!);
      continue;
    }
    const tip = m.vert(base.clone().add(V(0, h, 0)).add(lean), V(0, 1, 0), 0.72, 1, [c[0] * 1.14, c[1] * 1.14, c[2] * 1.08], 0.9, glow);
    const last = rows.length - 1;
    for (let i = 0; i < last; i++) {
      m.tri(rows[i]![0]!, rows[i]![1]!, rows[i + 1]![0]!);
      m.tri(rows[i]![1]!, rows[i + 1]![1]!, rows[i + 1]![0]!);
    }
    m.tri(rows[last]![0]!, rows[last]![1]!, tip);
  }
  return m.build();
}

function bloom(seed: number, stem: Rgb, petal: Rgb, glow: number): THREE.BufferGeometry {
  const rng = new Rng(seed), m = new MeshBuilder();
  for (let k = 0; k < 5; k++) {
    const a = rng.range(0, 6.283), r = rng.range(0.05, 0.4), h = rng.range(0.35, 0.8);
    const b = V(Math.cos(a) * r, 0, Math.sin(a) * r), top = b.clone().add(V(rng.range(-0.1, 0.1), h, rng.range(-0.1, 0.1)));
    m.tube([b, top], [0.012, 0.008], 3, stem, (t) => t * 0.7);
    const n = 6;
    for (let i = 0; i < n; i++) {
      const t = (i / n) * 6.283, o = V(Math.cos(t), 0.35, Math.sin(t)), s = V(-Math.sin(t), 0, Math.cos(t)).multiplyScalar(0.035);
      const p0 = m.vert(top, V(0, 1, 0), 0.7, 0, [petal[0] * 0.5, petal[1] * 0.5, petal[2] * 0.5], 0.7, glow);
      const p1 = m.vert(top.clone().addScaledVector(o, 0.07).add(s), V(0, 1, 0), 0.7, 0.5, petal, 0.7, glow);
      const p2 = m.vert(top.clone().addScaledVector(o, 0.07).sub(s), V(0, 1, 0), 0.8, 0.5, petal, 0.7, glow);
      const p3 = m.vert(top.clone().addScaledVector(o, 0.13), V(0, 1, 0), 0.75, 1, petal, 0.7, glow);
      m.tri(p0, p1, p2);
      m.tri(p1, p3, p2);
    }
  }
  return m.build();
}

export function crystal(seed: number): THREE.BufferGeometry {
  const rng = new Rng(seed);
  const pos: number[] = [], limbs: number[] = [];
  for (let k = 0; k < 7; k++) {
    const h = k ? rng.range(0.4, 1.1) : 1.5, r = h * rng.range(0.11, 0.17), tilt = k ? rng.range(0.2, 0.75) : 0.06, a = rng.range(0, 6.283);
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.cos(a) * tilt, rng.range(0, 6), Math.sin(a) * tilt));
    const pt = (i: number, y: number, s: number) => V(Math.cos((i / 6) * 6.283) * r * s, y, Math.sin((i / 6) * 6.283) * r * s).applyQuaternion(q);
    const tip = V(r * 0.2, h, 0).applyQuaternion(q);
    limbs.push(0, 0, 0, ...V(0, h * 0.8, 0).applyQuaternion(q).toArray(), r * 0.8, r * 0.95, ...V(0, h * 0.8, 0).applyQuaternion(q).toArray(), ...tip.toArray(), r * 0.85, 0.02);
    for (let i = 0; i < 6; i++) {
      const b0 = pt(i, -0.1, 0.8), b1 = pt(i + 1, -0.1, 0.8), t0 = pt(i, h * 0.78, 1), t1 = pt(i + 1, h * 0.78, 1);
      for (const v of [b0, t0, b1, b1, t0, t1, t0, tip, t1]) pos.push(v.x, v.y, v.z);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  g.userData.limbs = limbs;
  return g;
}

/** How many bodies at once plants make way for. */
export const TREADS = 5;
/** Everything in flora-kinds.ts: leaves that open, shut, shine, turn and get out of the way, all in the one material. Instances whose tint is negative have been picked. */
function verdant(lit: LitUniforms, u: Record<string, THREE.IUniform>): THREE.MeshStandardMaterial {
  return patchLit(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.72 }), lit, {
    key: 'verdant', uniforms: u,
    vertPars: `attribute vec2 aSway; attribute vec3 aShut, aMode; uniform float uTime, uRange, uDay; uniform vec4 uFeet[${TREADS}], uSeason; varying float vGlow;`,
    vertNormal: `
      vec3 ip = vec3(0.0); mat3 vim = mat3(modelViewMatrix); float isz = 1.0;
      #ifdef USE_INSTANCING
        ip = instanceMatrix[3].xyz; vim = vim * mat3(instanceMatrix); isz = max(length(instanceMatrix[0].xyz), 1e-3);
      #endif
      vec3 iv = (modelViewMatrix * vec4(ip, 1.0)).xyz; float gd = length(iv), close = 0.0, own = fract(ip.x * 7.3 + ip.z * 3.7); vec2 shove = vec2(0.0), face = vec2(0.0, 1.0);
      if (gd < 40.0) for (int i = 0; i < ${TREADS}; i++) {
        if (uFeet[i].w <= 0.0) continue;
        vec3 q = iv - uFeet[i].xyz; float l = length(q), r = uFeet[i].w; close = max(close, 1.0 - smoothstep(r + 0.5, r + 2.4, l));
        vec2 w = (q * vim).xz / isz; shove += w / max(length(w), 0.05) * (1.0 - smoothstep(r * 0.5, r + 0.55 * isz + 0.3, l));
      }
      if (aMode.x > 5.5 && uFeet[0].w > 0.0) { vec2 w = ((uFeet[0].xyz - iv) * vim).xz; float l = length(w) / isz; if (l > 0.2) { face = mix(face, w / (l * isz), 1.0 - smoothstep(9.0, 13.0, l)); face /= max(length(face), 1e-3); } objectNormal.xz = vec2(objectNormal.x * face.y + objectNormal.z * face.x, objectNormal.z * face.y - objectNormal.x * face.x); }`,
    vertBegin: `
      { float m = aMode.x, k = 0.0, gone = 0.0;
        #ifdef USE_INSTANCING_COLOR
          gone = instanceColor.r < 0.0 ? 1.0 : 0.0; vColor.rgb = abs(vColor.rgb);
        #endif
        float day = smoothstep(own * 0.55, own * 0.55 + 0.45, uDay);
        if (m > 0.5 && m < 2.5) k = max(m < 1.5 ? 1.0 - day : day, own < uSeason.a - 0.25 ? 1.0 : 0.0);
        else if (m > 2.5 && m < 3.5) k = close;
        else if (m > 3.5 && m < 4.5) k = gone;
        transformed += aShut * k;
        if (m > 5.5) transformed.xz = vec2(transformed.x * face.y + transformed.z * face.x, transformed.z * face.y - transformed.x * face.x);
        float gust = sin(uTime * 1.3 + ip.x * 0.06 + ip.z * 0.05) * 0.6 + sin(uTime * 2.9 + ip.x * 0.31 + ip.y * 0.27 + position.x * 1.7) * 0.4, give = min(aSway.x * 4.5, 0.42 * min(1.0, position.y * 1.4)), s = min(1.0, length(shove));
        transformed.xz += gust * aSway.x * vec2(0.8, 0.5) + shove * give; transformed.y -= s * give * 0.55;
        vGlow = aSway.y * (m > 4.5 && m < 5.5 ? 0.25 + 3.2 * close : 1.0);
        float reach = uRange * aMode.z; if (aMode.z > 0.0) transformed *= 1.0 - smoothstep(reach * 0.6, reach, gd + own * reach * 0.25);
        vColor.rgb = mix(vColor.rgb, dot(vColor.rgb, vec3(0.3, 0.6, 0.1)) * uSeason.rgb, uSeason.a * aMode.y);
      }`,
    fragPars: 'varying float vGlow;', normal: 'if (!gl_FrontFacing) normal = -normal;', thin: 'vec3(0.95, 0.95, 0.5)', emissive: 'totalEmissiveRadiance += diffuseColor.rgb * vGlow * 0.9;',
  });
}
/** Leaves in autumn and winter: what the painted ones turn, and the grass. */
/** Shrubs to be seen from across a valley; the rest are lost in the grass long before that. */
const TALL = new Set(['bramble', 'hedge', 'reed', 'log', 'gorse', 'barrel', 'paddle', 'rimebush', 'watcher', 'bellstalk', 'loftplum', 'popper']);
/** The same mesh with only the largest `part` of its triangles: for so far off that the small ones are less than a dot. */
function sparse(g: THREE.BufferGeometry, part: number): THREE.BufferGeometry {
  const ix = g.index; if (!ix) return g; const p = g.getAttribute('position'), n = ix.count / 3, a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), at = (v: THREE.Vector3, i: number) => v.fromBufferAttribute(p, ix.getX(i));
  const size = Array.from({ length: n }, (_, t) => { at(a, t * 3); at(b, t * 3 + 1).sub(a); at(c, t * 3 + 2).sub(a); return { t, k: b.cross(c).lengthSq() }; }).sort((q, w) => w.k - q.k).slice(0, Math.max(4, Math.round(n * part)));
  const out = new THREE.BufferGeometry(); for (const [k, v] of Object.entries(g.attributes)) out.setAttribute(k, v); out.setIndex(size.flatMap(({ t }) => [ix.getX(t * 3), ix.getX(t * 3 + 1), ix.getX(t * 3 + 2)])); out.boundingBox = g.boundingBox; out.boundingSphere = g.boundingSphere; return out;
}
interface Kit { near: THREE.BufferGeometry; far: THREE.BufferGeometry; mat: THREE.Material; /** Solid, and so throws one too. */ shadow: boolean; height: number; kind?: PlantKind; /** Throws a shadow without being in the way. */ soft?: boolean; /** Metres off at which the far model does. */ swap?: number; /** Farther off still, and how far. */ speck?: readonly [THREE.BufferGeometry, number]; /** Gone by this many times the range of the grass. */ reach?: number }

/** Meshes and materials for everything that grows or lies about on one planet. */
export class FloraKit {
  private geo = new Map<string, Kit>();
  private time = { value: 0 };
  readonly hand: Hand; private todo: string[] = []; private leafMat: THREE.Material | null = null; private verd: THREE.MeshStandardMaterial | null = null;
  /** 0 at night to 1 by day, for flowers; whoever walks among them, view space, and how wide they are; what leaves are turning, and how far. */
  readonly day = { value: 1 }; readonly feet = { value: Array.from({ length: TREADS }, () => new THREE.Vector4()) }; readonly season = { value: new THREE.Vector4(1, 1, 1, 0) };
  readonly grassRange = { value: 90 };
  private garbage: { dispose(): void }[] = [];

  constructor(private def: PlanetDef, private lit: LitUniforms, tex: SharedTextures, readonly lush = 0) {
    const f = def.flora; this.hand = dealt(def); if (lush > 0) this.todo = this.hand.kinds.map((k) => k.id);
    const wind = /* glsl */ `
      #ifdef USE_INSTANCING
        vec3 ip = instanceMatrix[3].xyz;
      #else
        vec3 ip = vec3(0.0);
      #endif
      float gust = sin(uTime * 1.3 + ip.x * 0.06 + ip.z * 0.05) * 0.6 + sin(uTime * 2.9 + ip.x * 0.31 + ip.y * 0.27 + position.x) * 0.4;
      vGlow = aSway.y;`;
    if (f) {
      const painted = (style: number) => { const map = foliageTexture(style, f.seed), plant = patchLit(new THREE.MeshStandardMaterial({ map, vertexColors: true, alphaTest: 0.3, side: THREE.DoubleSide, roughness: 0.85 }), lit, {
        key: style ? 'plant' : 'plant-needle', uniforms: { uTime: this.time },
        color: `if (uWxLeaf.w > 0.0 || uWx.w > 0.0) {
            float leafy = ${style === 2 ? '0.35' : style === 0 ? '0.22 * step(vMapUv.x, 0.5)' : 'step(vMapUv.x, 0.5)'}, tone = dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1));
            diffuseColor.rgb = mix(diffuseColor.rgb, uWxLeaf.rgb * tone * 3.2, leafy * uWxLeaf.w);
            if (leafy > 0.9) diffuseColor.a *= 1.0 - uWx.w * smoothstep(0.1, 0.35, abs(fract(vMapUv.x * 6.0 + vMapUv.y * 3.0) - 0.5) + 0.12);
          }
          diffuseColor.rgb *= 2.1;`,
        vertPars: 'attribute vec2 aSway; uniform float uTime; varying float vGlow;',
        vertBegin: `${wind} transformed.xz += gust * aSway.x * (0.03 + 0.012 * position.y);`,
        fragPars: 'varying float vGlow;',
        // Leaves let some light through; keep their normals facing the same way on both sides.
        normal: 'if (!gl_FrontFacing) normal = -normal; if (uWx.z > 0.0) diffuseColor.rgb = mix(diffuseColor.rgb, uWxCoat * 0.9, uWx.z * 0.8 * smoothstep(0.25, 0.8, dot(normal, uUpV)));',
        thin: `vec3(1.2, 1.12, 0.5) * ${style === 2 ? '0.8' : '(vMapUv.x < 0.5 ? 1.0 : 0.0)'}`,
        emissive: 'totalEmissiveRadiance += diffuseColor.rgb * vGlow * 0.55;',
      }); this.garbage.push(map, plant); return plant; }, plant = painted(f.style); this.broad = () => (this.leafMat ??= f.style === 1 ? plant : painted(1));
      const grassMat = patchLit(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.8 }), lit, {
        key: 'grass', uniforms: { uTime: this.time, uRange: this.grassRange, uFeet: this.feet },
        vertPars: `attribute vec2 aSway; uniform float uTime, uRange; uniform vec4 uFeet[${TREADS}]; varying float vGlow;`,
        vertBegin: `${wind} transformed.xz += gust * aSway.x * 0.13;
          #ifdef USE_INSTANCING
            float gd = length((modelViewMatrix * vec4(ip, 1.0)).xyz);
            transformed *= 1.0 - smoothstep(uRange * 0.55, uRange, gd + fract(ip.x * 7.3) * uRange * 0.25);
            // Trodden down, and up again behind them.
            if (gd < 30.0) for (int i = 0; i < ${TREADS}; i++) { if (uFeet[i].w <= 0.0) continue; vec3 q = (modelViewMatrix * instanceMatrix * vec4(position.x, 0.0, position.z, 1.0)).xyz - uFeet[i].xyz; float l = length(q), k = 1.0 - smoothstep(uFeet[i].w * 0.6, uFeet[i].w + 0.35, l); if (k > 0.0) { vec2 w = (q * mat3(modelViewMatrix) * mat3(instanceMatrix)).xz; transformed.xz += w / max(length(w), 0.05) * k * position.y * 0.55; transformed.y *= 1.0 - 0.62 * k; } }
          #endif`,
        fragPars: 'varying float vGlow;',
        color: 'if (uWxLeaf.w > 0.0) diffuseColor.rgb = mix(diffuseColor.rgb, uWxLeaf.rgb * dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1)) * 2.6, uWxLeaf.w * 0.9); diffuseColor.rgb = mix(diffuseColor.rgb, uWxCoat * 0.85, uWx.z * 0.75);',
        normal: 'if (!gl_FrontFacing) normal = -normal;',
        thin: 'vec3(0.72, 0.78, 0.34)',
        emissive: 'totalEmissiveRadiance += diffuseColor.rgb * vGlow * 0.9;',
      });
      this.garbage.push(grassMat);
      const rng = new Rng(f.seed);
      const shapes = [{ h: f.height, s: f.style }, { h: f.height * 0.62, s: f.style }, { h: f.height * 0.24, s: f.style === 2 ? 2 : f.style === 3 ? 3 : 1 }];
      shapes.forEach(({ h, s }, i) => {
        const seed = rng.seed();
        this.geo.set(`tree${i}`, { near: tree(s, h, f.leaf, f.leafAlt, f.bark, f.glow, seed, false), far: tree(s, h, f.leaf, f.leafAlt, f.bark, f.glow, seed, true), mat: plant, shadow: true, height: h * 1.4 });
      });
      const gs = rng.seed(), gc = mixRgb(def.palette.low, def.palette.grass, 0.5);
      const gr = grassClump(gs, gc, def.palette.grass, f.glow * 0.6, false, lush > 0), grFar = grassClump(gs, gc, def.palette.grass, f.glow * 0.6, true);
      this.geo.set('grass', { near: gr, far: grFar, mat: grassMat, shadow: false, height: 1 });
      const petals: Rgb[] = [[0.85, 0.75, 0.2], [0.7, 0.2, 0.32], [0.45, 0.35, 0.8], [0.85, 0.85, 0.8], [0.9, 0.4, 0.12]];
      const bl = bloom(rng.seed(), f.leaf, f.glow > 0 ? f.leafAlt : rng.pick(petals), f.glow * 2);
      this.geo.set('bloom', { near: bl, far: bl, mat: grassMat, shadow: false, height: 1 });
    }
    const rc = mixRgb(def.palette.rock, def.palette.low, def.type === 'molten' || def.type === 'barren' ? 0.7 : 0.25);
    const rockMat = patchLit(new THREE.MeshStandardMaterial({ color: new THREE.Color(...rc), roughness: 0.92 }), lit, {
      key: 'rock', uniforms: { uDetail: { value: tex.detail } },
      vertPars: 'varying vec3 vOP; varying vec3 vON;',
      vertBegin: `vON = normal; vOP = position;
        #ifdef USE_INSTANCING
          vOP *= length(instanceMatrix[0].xyz); vOP += fract(instanceMatrix[3].xyz * 0.137) * 7.0;
        #endif`,
      fragPars: 'uniform sampler2D uDetail; varying vec3 vOP; varying vec3 vON; uniform mat3 normalMatrix; vec4 rk; vec4 rk2;',
      color: `vec3 rw = pow(abs(normalize(vON)), vec3(4.0)); rw /= rw.x + rw.y + rw.z;
        rk = texture2D(uDetail, vOP.yz * 0.32) * rw.x + texture2D(uDetail, vOP.xz * 0.32) * rw.y + texture2D(uDetail, vOP.xy * 0.32) * rw.z;
        rk2 = texture2D(uDetail, vOP.yz * 1.7) * rw.x + texture2D(uDetail, vOP.xz * 1.7) * rw.y + texture2D(uDetail, vOP.xy * 1.7) * rw.z;
        diffuseColor.rgb *= 0.7 + 1.1 * rk.r + 0.8 * rk2.r; diffuseColor.rgb *= 0.8 + 0.35 * smoothstep(-0.4, 0.8, vON.y);`,
      normal: 'normal = normalize(normal + vec3((rk.gb - 0.5) * 1.3 + (rk2.gb - 0.5) * 1.1, 0.0)); diffuseColor.rgb *= 1.0 - 0.38 * uWx.x; roughnessFactor = mix(roughnessFactor, 0.38, uWx.x * 0.8); if (uWx.z > 0.0) diffuseColor.rgb = mix(diffuseColor.rgb, uWxCoat * 0.95, uWx.z * smoothstep(0.35, 0.75, dot(normal, uUpV) + (rk.r - 0.5) * 0.5));',
    });
    this.garbage.push(rockMat);
    const rr = new Rng(def.seed ^ 0x99), keep = (g: THREE.BufferGeometry) => { this.garbage.push(g); return g; };
    for (let i = 0; i < 3; i++) {
      const s = rr.seed();
      let near: THREE.BufferGeometry | null = null, far: THREE.BufferGeometry | null = null, speck: readonly [THREE.BufferGeometry, number] | null = null;
      // Not before one is wanted: all three at once were a hitch on the way to every planet.
      this.geo.set(`rock${i}`, { get near() { return (near ??= keep(rock(s, 6))); }, get far() { return (far ??= keep(rock(s, 2))); }, mat: rockMat, shadow: true, height: 6, ...(lush > 0 ? { swap: 70, get speck() { return (speck ??= [keep(rock(s, 1)), 190]); } } : {}) });
    }
    const cc: Rgb = def.type === 'exotic' ? def.palette.grass : def.type === 'ice' ? [0.35, 0.72, 0.95] : def.type === 'molten' ? [0.9, 0.25, 0.08] : [0.7, 0.85, 0.2];
    const crystalMat = patchLit(new THREE.MeshStandardMaterial({ color: new THREE.Color(...cc), roughness: 0.12, metalness: 0.1, flatShading: true, emissive: new THREE.Color(...cc), emissiveIntensity: 0.22 }), lit, { key: 'crystal' });
    const cg = crystal(rr.seed());
    this.garbage.push(crystalMat);
    this.geo.set('crystal', { near: cg, far: cg, mat: crystalMat, shadow: true, height: 8 });
  }

  private broad: (() => THREE.Material) | null = null;
  /** One kind, drawn the first time it is wanted. */
  private grow(id: string): Kit | undefined {
    const K = KIND[id]; if (!K || (!SHAPES[id] && !CROWNS[id])) return; const T = this.hand.tones, seed = hash32(this.def.seed, hash32(...[...id].map((q) => q.charCodeAt(0)))), tree = K.slot === 'tree' || K.slot === 'giant', crown = CROWNS[id], shrub = K.slot === 'shrub' || K.slot === 'odd', reach = tree ? 0 : shrub ? (TALL.has(id) ? 2.3 : 0.95) : K.slot === 'flower' ? 0.95 : id === 'moss' || id === 'creeper' || K.slot === 'herb' ? 0.55 : 0.42;
    this.verd ??= verdant(this.lit, { uTime: this.time, uRange: this.grassRange, uDay: this.day, uFeet: this.feet, uSeason: this.season });
    const draw = (far: boolean) => { if (!crown) return shapeOf(id, T, seed, far, reach); const m = new MeshBuilder(); crown(m, new Rng(seed), T, far, this.def.flora?.height ?? 11); return m.build(); };
    if (crown && !this.broad) return; const near = draw(false), far = draw(true); near.computeBoundingBox(); const tall = near.boundingBox!.max.y;
    const k: Kit = { near, far, mat: crown ? this.broad!() : this.verd, shadow: !!K.solid, soft: shrub, height: tree ? Math.max(9, tall * 1.2) : 2.5, kind: K, swap: tree ? (crown ? 62 : near.index && near.index.count > 3000 ? 28 : 36) : shrub ? 20 : K.slot === 'floor' ? 9 : 14, reach }; if (!crown && far.index && far.index.count > 54) { const m = sparse(far, tree ? 0.45 : 0.5); this.garbage.push(m); k.speck = [m, tree ? 85 : shrub ? 50 : 34]; } this.geo.set(id, k); return k;
  }
  /** What is not planted, but is drawn in the same way: see SHAPES. */
  loose(id: string, seed = 1): THREE.BufferGeometry { return shapeOf(id, this.hand.tones, hash32(this.def.seed, seed), false, 0); }
  get stuff() { return (this.verd ??= verdant(this.lit, { uTime: this.time, uRange: this.grassRange, uDay: this.day, uFeet: this.feet, uSeason: this.season })); }

  update(time: number) {
    this.time.value = time % 3600;
    // A kind at a time, before anything of it has to be planted.
    while (this.todo.length) { const id = this.todo.pop()!; if (this.geo.has(id)) continue; this.grow(id); break; }
  }

  instantiate(r: ScatterResult, size: number): THREE.Group {
    const group = new THREE.Group();
    group.position.set(...r.center);
    for (const s of r.sets) {
      const k = this.geo.get(s.mesh) ?? this.grow(s.mesh);
      if (!k) continue;
      const m = new THREE.InstancedMesh(k.near, k.mat, 0);
      m.count = s.matrices.length / 16;
      m.instanceMatrix = new THREE.InstancedBufferAttribute(s.matrices, 16);
      m.instanceColor = new THREE.InstancedBufferAttribute(s.tints, 3);
      m.userData.kit = k;
      // Generous bounds: the ground can sit well above or below the cell's datum.
      let lo = Infinity, hi = -Infinity;
      const up = new THREE.Vector3(...r.center).normalize();
      for (let i = 0; i < s.matrices.length; i += 16) {
        const a = s.matrices[i + 12]! * up.x + s.matrices[i + 13]! * up.y + s.matrices[i + 14]! * up.z;
        lo = Math.min(lo, a);
        hi = Math.max(hi, a);
      }
      m.boundingSphere = new THREE.Sphere(up.multiplyScalar((lo + hi) / 2), size * 0.75 + (hi - lo) / 2 + k.height * 1.5);
      m.castShadow = k.shadow && !k.soft;
      m.receiveShadow = true;
      group.add(m);
    }
    return group;
  }

  /** How far off things still throw a shadow: as far as somebody is drawing them. */
  static reach = 110;
  lod(group: THREE.Group, dist: number) {
    for (const c of group.children) {
      const m = c as THREE.InstancedMesh;
      const k = m.userData.kit as Kit;
      const g = k.speck && dist > k.speck[1] ? k.speck[0] : dist > (k.swap ?? (k.shadow ? 95 : 14)) ? k.far : k.near;
      if (k.reach) m.visible = dist < k.reach * this.grassRange.value; if (m.geometry !== g) m.geometry = g;
      // Sown in no order, so that leaving out the last of them thins the lot, one here and one there, where nobody could count them.
      if (this.lush > 0 && !k.shadow && m.visible) m.count = Math.ceil((m.instanceMatrix.count) * (1 - 0.62 * smoothstep(0.16, 0.8, dist / (this.grassRange.value * Math.max(1, k.reach ?? 1)))));
      m.castShadow = k.soft ? dist < 3 : k.shadow && dist < FloraKit.reach;
    }
  }

  dispose() {
    for (const [n, k] of this.geo) {
      if (n.startsWith('rock')) continue;
      k.near.dispose();
      k.far.dispose();
    }
    for (const g of this.garbage) g.dispose();
    this.verd?.dispose();
  }
}

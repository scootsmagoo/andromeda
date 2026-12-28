import * as THREE from 'three';
import { TAU, clamp, lerp, saturate, smoothstep, type Rgb } from '../core/math';
import { Noise } from '../core/noise';
import { Rng } from '../core/rng';
import { bone, egg, sdfMesh, smin, type P3, type Sdf } from './life-mesh';

/**
 * Everything that lies, hangs or grows in a cave, one mesh of each sort. Metres. Every corner knows its colour and how rough
 * it is (aC), and what it shines with (aE, the last of which is how much light gets through it). Made once and kept.
 */
export type Look = (x: number, y: number, z: number, n: THREE.Vector3) => { c: Rgb; rough: number; e?: Rgb; thin?: number };
const N = new Noise(0xca5e);

/** Says what every corner looks like. */
export function paint(g: THREE.BufferGeometry, look: Look): THREE.BufferGeometry {
  const p = g.getAttribute('position'), q = g.getAttribute('normal'), c = new Float32Array(p.count * 4), e = new Float32Array(p.count * 4), n = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { const l = look(p.getX(i), p.getY(i), p.getZ(i), n.fromBufferAttribute(q, i)); c.set([...l.c, l.rough], i * 4); e.set([...(l.e ?? [0, 0, 0]), l.thin ?? 0], i * 4); }
  g.setAttribute('aC', new THREE.BufferAttribute(c, 4)); g.setAttribute('aE', new THREE.BufferAttribute(e, 4)); g.deleteAttribute('uv');
  return g;
}
export function* grown(sdf: Sdf, min: P3, max: P3, cell: number, look: Look): Generator<void, THREE.BufferGeometry> { return paint(yield* sdfMesh({ sdf, min, max, cell: [cell, cell, cell] }), look); }
/** Several made into one. Each has to have been painted. */
export function join(list: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry(), idx: number[] = []; let at = 0;
  const data: Record<string, number[]> = { position: [], normal: [], aC: [], aE: [] };
  for (const x of list) {
    for (const k of Object.keys(data)) { const a = x.getAttribute(k).array; for (let i = 0; i < a.length; i++) data[k]!.push(a[i]!); }
    const n = x.getAttribute('position').count;
    if (x.index) for (let i = 0; i < x.index.count; i++) idx.push(x.index.getX(i) + at); else for (let i = 0; i < n; i++) idx.push(i + at);
    at += n; x.dispose();
  }
  for (const [k, v] of Object.entries(data)) g.setAttribute(k, new THREE.Float32BufferAttribute(v, k === 'position' || k === 'normal' ? 3 : 4));
  g.setIndex(idx);
  return g;
}

/** Hangs from the roof, point down, a metre long. */
function spike(seed: number, thin: number, ice: boolean): THREE.BufferGeometry {
  const r = new Rng(seed), R = 9, S = 14, pos: number[] = [], idx: number[] = [], drift = r.range(-0.05, 0.05), ph = r.range(0, 9);
  for (let j = 0; j <= S; j++) { const t = j / S, w = thin * Math.pow(1 - t, 0.8) * (1 + 0.14 * Math.sin(t * 19 + ph) * (1 - t)) + thin * 1.1 * Math.exp(-t * 11) + 0.004; for (let i = 0; i <= R; i++) { const a = (i / R) * TAU, k = 1 + 0.2 * N.get(Math.cos(a) * 1.4 + seed, t * 4, Math.sin(a) * 1.4); pos.push(Math.cos(a) * w * k + drift * t * t * 2, 0.06 - t * 1.06, Math.sin(a) * w * k); } }
  for (let j = 0; j < S; j++) for (let i = 0; i < R; i++) { const a = j * (R + 1) + i, b = a + R + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  return paint(g, (_x, y) => ({ c: ice ? [0.62, 0.8, 0.9] : [lerp(1, 1.35, -y), lerp(1, 1.3, -y), lerp(1, 1.22, -y)], rough: lerp(0.75, ice ? 0.08 : 0.25, saturate(-y * 1.4)), thin: ice ? 0.8 : 0 }));
}

/** Six sides and a point, standing on its end. */
function prism(a: THREE.Matrix4, r: number, h: number, look: Look): THREE.BufferGeometry {
  const pos: number[] = [], ring = (y: number, k: number) => Array.from({ length: 6 }, (_, i) => new THREE.Vector3(Math.cos((i / 6) * TAU) * r * k * (i % 2 ? 1 : 0.84), y, Math.sin((i / 6) * TAU) * r * k * (i % 2 ? 1 : 0.84)));
  const lo = ring(0, 0.82), mid = ring(h * 0.5, 1.02), hi = ring(h * 0.84, 0.94), tip = new THREE.Vector3(r * 0.22, h, -r * 0.1), tri = (p: THREE.Vector3, q: THREE.Vector3, s: THREE.Vector3) => { pos.push(...p.toArray(), ...q.toArray(), ...s.toArray()); };
  for (let i = 0; i < 6; i++) { const j = (i + 1) % 6; for (const [u, v] of [[lo, mid], [mid, hi]] as const) { tri(u[i]!, v[i]!, u[j]!); tri(u[j]!, v[i]!, v[j]!); } tri(hi[i]!, tip, hi[j]!); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
  paint(g, (x, y, z, n) => look(x, y / h, z, n)); g.applyMatrix4(a);
  return g;
}
/** A handful of them, going every way that is roughly up. White: the tint is given to each one. */
function cluster(seed: number, count: number, spread: number): THREE.BufferGeometry {
  const r = new Rng(seed), list: THREE.BufferGeometry[] = [];
  for (let i = 0; i < count; i++) {
    const a = i * 2.4 + r.range(-0.4, 0.4), k = i / count, tilt = spread * Math.sqrt(k) * r.range(0.7, 1.15), h = lerp(1, 0.32, k) * r.range(0.8, 1.1), w = h * r.range(0.11, 0.17) + 0.02, m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(Math.cos(a) * tilt, r.range(0, 6), Math.sin(a) * tilt));
    m.setPosition(Math.sin(a) * -0.16 * Math.sqrt(k), -0.1, Math.cos(a) * 0.16 * Math.sqrt(k));
    list.push(prism(m, w, h, (_x, y) => ({ c: [1, 1, 1], rough: 0.12, e: [lerp(0.5, 0.12, y), lerp(0.5, 0.12, y), lerp(0.5, 0.12, y)], thin: 1 })));
  }
  return join(list);
}

/** Cap, gills and a stalk, a metre high. The gills are where the light is. */
function* shroom(kind: number): Generator<void, THREE.BufferGeometry> {
  const wide = [0.46, 0.3, 0.62][kind]!, tall = [0.86, 0.94, 0.7][kind]!, dome = [0.26, 0.42, 0.12][kind]!, stalk = [0.075, 0.05, 0.11][kind]!, lean = [0.08, -0.12, 0.04][kind]!;
  const sdf: Sdf = (x, y, z) => {
    const cx = x - lean * Math.pow(saturate(y / tall), 2), a = Math.atan2(z, cx), q = Math.hypot(cx, z), cap = Math.max(egg(cx, y - tall + 0.02, z, wide * (1 + 0.05 * Math.sin(a * 3 + kind)), dome, wide), -(y - tall + 0.03 + 0.12 * Math.pow(q / wide, 2) * (kind === 2 ? -1 : 1)) * 0.8);
    const gill = Math.max(egg(cx, y - tall + 0.03, z, wide * 0.8, dome * 0.4, wide * 0.8), 0) + 0.012 * Math.sin(a * 26);
    return smin(smin(cap, gill, 0.03), bone(x, y, z, [0, -0.08, 0], [lean, tall, 0], stalk * 1.5, stalk * 0.8) + 0.006 * Math.sin(Math.atan2(z, x) * 7), 0.09);
  };
  return yield* grown(sdf, [-0.8, -0.14, -0.8], [0.8, 1.24, 0.8], 0.045, (x, y, z, n) => {
    const q = Math.hypot(x - lean, z), under = saturate(-n.y * 1.6 + 0.1) * smoothstep(tall - 0.2, tall - 0.06, y) * smoothstep(stalk, stalk + 0.08, q), top = n.y > 0.1 && y > tall - 0.12, spot = top ? smoothstep(0.24, 0.42, N.get(x * 7, kind * 9, z * 7)) : 0;
    return { c: top ? [lerp(0.55, 1.3, spot), lerp(0.42, 1.25, spot), lerp(0.5, 1.2, spot)] : [0.95, 0.92, 0.84], rough: top ? 0.35 : 0.8, e: [under * 1.5 + spot * 0.5 + 0.02, under * 1.5 + spot * 0.5 + 0.02, under * 1.5 + spot * 0.5 + 0.02], thin: 0.6 };
  });
}

function rubble(seed: number): THREE.BufferGeometry {
  const g0 = new THREE.IcosahedronGeometry(1, 2), p = g0.getAttribute('position'), r = new Rng(seed), planes = Array.from({ length: 9 }, () => { const v = new THREE.Vector3(r.gauss(), r.gauss(), r.gauss()).normalize(); return { v, d: r.range(0.55, 0.85) }; }), q = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { q.fromBufferAttribute(p, i); for (const { v, d } of planes) { const k = q.dot(v) - d; if (k > 0) q.addScaledVector(v, -k * 0.92); } q.multiplyScalar(1 + 0.05 * N.get(q.x * 3, q.y * 3, q.z * 3)); q.y *= 0.72; p.setXYZ(i, q.x, q.y, q.z); }
  g0.computeVertexNormals();
  return paint(g0, (x, y, z) => { const k = 0.8 + 0.4 * N.get(x * 2, y * 2, z * 2 + seed); return { c: [k, k, k], rough: 0.9 }; });
}

const IVORY = (x: number, y: number, z: number): Rgb => { const k = 0.75 + 0.35 * N.get(x * 6, y * 6, z * 6), d = smoothstep(-0.1, 0.35, N.get(x * 2.3, y * 2.3, z * 2.3 + 4)); return [lerp(0.62, 0.34, d) * k, lerp(0.54, 0.25, d) * k, lerp(0.41, 0.15, d) * k]; };
/** A skull nobody will claim: a metre long, snout along -Z. */
function* skull(): Generator<void, THREE.BufferGeometry> {
  const sdf: Sdf = (x, y, z) => {
    const ax = Math.abs(x); let d = egg(x, y - 0.24, z - 0.2, 0.25, 0.22, 0.32);
    d = smin(d, bone(ax, y, z, [0.07, 0.2, 0.05], [0.05, 0.11, -0.52], 0.13, 0.065), 0.09); d = smin(d, bone(ax, y, z, [0.24, 0.17, 0.2], [0.12, 0.1, -0.14], 0.05, 0.05), 0.05);
    d = smin(d, bone(ax, y, z, [0.17, 0.38, 0.22], [0.4, 0.52, 0.42], 0.06, 0.012), 0.07); d = Math.max(d, -egg(ax - 0.19, y - 0.25, z + 0.02, 0.09, 0.085, 0.1)); d = Math.max(d, -egg(ax - 0.035, y - 0.17, z + 0.54, 0.03, 0.03, 0.07));
    for (let i = 0; i < 5; i++) d = Math.min(d, bone(ax, y, z, [0.085 - i * 0.004, 0.06, -0.5 + i * 0.1], [0.09, -0.02 - 0.02 * (i === 1 ? 2 : 0), -0.52 + i * 0.1], 0.02, 0.004));
    return d;
  };
  return yield* grown(sdf, [-0.55, -0.12, -0.72], [0.55, 0.66, 0.66], 0.034, (x, y, z) => ({ c: IVORY(x, y, z), rough: 0.7 }));
}
/** One side of something's chest, standing up out of the floor: three metres. */
function* ribs(): Generator<void, THREE.BufferGeometry> {
  const spine = (z: number) => 0.18 + 0.1 * Math.sin(z * 1.4), sdf: Sdf = (x, y, z) => {
    let d = bone(x, y, z, [0, spine(-1.6), -1.6], [0, spine(1.6), 1.6], 0.09, 0.12) + 0.035 * Math.sin(z * 15);
    const i = clamp(Math.round((z + 1.35) / 0.45), 0, 6), z0 = i * 0.45 - 1.35, big = 1 - 0.09 * Math.abs(i - 2.6) ** 1.5, lost = i === 4;
    const ax = Math.abs(x), a = Math.atan2(y - 0.75 * big, ax) + 0, R = 0.78 * big, ring = Math.hypot(Math.hypot(ax, y - 0.75 * big) - R, z - z0 - 0.12 * (a + 1.5)), cut = a - (lost && x > 0 ? -0.6 : 1.05 - 0.05 * i);
    d = smin(d, Math.max(ring - 0.05 * (1 - 0.35 * saturate((a + 1.5) / 2.6)), cut * 0.5), 0.06);
    return d;
  };
  return yield* grown(sdf, [-1, -0.05, -1.9], [1, 1.65, 1.9], 0.055, (x, y, z) => ({ c: IVORY(x, y, z), rough: 0.72 }));
}
function* longBones(): Generator<void, THREE.BufferGeometry> {
  const one = (x: number, y: number, z: number, a: P3, b: P3, r: number) => { const d = bone(x, y, z, a, b, r, r * 0.9); return smin(smin(d, Math.hypot(x - a[0], y - a[1], z - a[2]) - r * 1.8, 0.03), Math.hypot(x - b[0], y - b[1], z - b[2]) - r * 1.6, 0.03); };
  return yield* grown((x, y, z) => Math.min(one(x, y, z, [-0.4, 0.05, -0.1], [0.35, 0.05, 0.12], 0.035), one(x, y, z, [-0.1, 0.1, 0.32], [0.18, 0.07, -0.3], 0.026), one(x, y, z, [0.3, 0.035, -0.25], [0.48, 0.03, 0.2], 0.022)), [-0.55, -0.05, -0.42], [0.62, 0.22, 0.46], 0.022, (x, y, z) => ({ c: IVORY(x, y, z), rough: 0.7 }));
}
/** Not empty. Not yet. */
function* clutch(): Generator<void, THREE.BufferGeometry> {
  const at: [number, number, number, number][] = [[0, 0.2, 0, 0.2], [0.27, 0.15, 0.08, 0.16], [-0.23, 0.14, 0.14, 0.15], [0.05, 0.13, -0.28, 0.15], [-0.2, 0.12, -0.17, 0.13], [0.22, 0.1, -0.2, 0.11]];
  const sdf: Sdf = (x, y, z) => { let d = Math.max(egg(x, y + 0.02, z, 0.5, 0.09, 0.46), -y - 0.1); for (const [a, b, c, r] of at) d = smin(d, egg(x - a, y - b, z - c, r * 0.8, r * 1.12, r * 0.8), 0.05); return d; };
  return yield* grown(sdf, [-0.6, -0.12, -0.6], [0.6, 0.5, 0.6], 0.032, (x, y, z) => { const v = smoothstep(0.06, 0.0, Math.abs(N.get(x * 6, y * 6, z * 6))), k = smoothstep(0.02, 0.12, y); return { c: [lerp(0.08, 0.26, k) * (1 - 0.6 * v), lerp(0.04, 0.15, k) * (1 - 0.6 * v), lerp(0.03, 0.09, k) * (1 - 0.6 * v)], rough: 0.2, e: [k * (0.24 - 0.21 * v), k * (0.09 - 0.08 * v), k * (0.03 - 0.027 * v)], thin: 1 }; });
}
/** Somebody in a survey suit, sitting against the wall, who has been doing so for years. Back at +Z. */
function* sitter(): Generator<void, THREE.BufferGeometry> {
  const B = (x: number, y: number, z: number, a: P3, b: P3, ra: number, rb: number) => bone(x, y, z, a, b, ra, rb), sdf: Sdf = (x, y, z) => {
    let d = B(x, y, z, [0, 0.16, 0.06], [0.02, 0.5, 0.12], 0.17, 0.19); d = smin(d, Math.max(Math.abs(x) - 0.17, Math.abs(y - 0.42) - 0.24, Math.abs(z - 0.3) - 0.09) - 0.03, 0.03);
    d = smin(d, B(x, y, z, [0.1, 0.13, 0], [0.17, 0.42, -0.42], 0.1, 0.075), 0.05); d = smin(d, B(x, y, z, [0.17, 0.42, -0.42], [0.2, 0.09, -0.68], 0.075, 0.065), 0.03); d = smin(d, B(x, y, z, [0.2, 0.06, -0.68], [0.23, 0.07, -0.86], 0.07, 0.06), 0.03);
    d = smin(d, B(x, y, z, [-0.1, 0.12, 0], [-0.22, 0.1, -0.5], 0.1, 0.075), 0.05); d = smin(d, B(x, y, z, [-0.22, 0.1, -0.5], [-0.3, 0.08, -0.95], 0.075, 0.06), 0.03); d = smin(d, B(x, y, z, [-0.3, 0.08, -0.96], [-0.34, 0.2, -1], 0.07, 0.055), 0.03);
    d = smin(d, B(x, y, z, [0.21, 0.56, 0.12], [0.33, 0.3, 0.0], 0.075, 0.06), 0.04); d = smin(d, B(x, y, z, [0.33, 0.3, 0], [0.22, 0.3, -0.26], 0.055, 0.05), 0.03); d = smin(d, B(x, y, z, [-0.21, 0.55, 0.12], [-0.36, 0.28, 0.05], 0.075, 0.06), 0.04); d = smin(d, B(x, y, z, [-0.36, 0.28, 0.05], [-0.42, 0.06, -0.14], 0.055, 0.05), 0.03);
    const hx = x - 0.05, hy = y - 0.8, hz = z - 0.02; d = smin(d, Math.hypot(hx, hy, hz) - 0.165, 0.02); return Math.max(d, -(Math.hypot(hx + 0.02, hy + 0.03, hz + 0.1) - 0.12));
  };
  const suit = yield* grown(sdf, [-0.6, -0.05, -1.12], [0.52, 1.04, 0.5], 0.034, (x, y, z) => {
    const inside = Math.hypot(x - 0.03, y - 0.77, z + 0.08) < 0.14, seam = smoothstep(0.02, 0, Math.abs(((y * 7 + z * 3) % 1) - 0.5) - 0.44), dirt = smoothstep(0.5, 0, y) * 0.5 + 0.3 * N.get(x * 5, y * 5, z * 5);
    if (inside) return { c: [0.01, 0.01, 0.012], rough: 0.15 };
    if (z > 0.2 && Math.abs(x) < 0.21 && y > 0.16) return { c: [0.12, 0.13, 0.14], rough: 0.5 };
    const k = clamp(1 - dirt, 0.25, 1.1) * (1 - seam * 0.4); return y > 0.66 ? { c: [0.5 * k, 0.49 * k, 0.45 * k], rough: 0.35 } : { c: [0.62 * k, 0.26 * k, 0.07 * k], rough: 0.8 };
  });
  return suit;
}
const box = (w: number, h: number, d: number, x: number, y: number, z: number, c: Rgb, rough: number, e?: Rgb, r = 0.015) => {
  const g = new THREE.BoxGeometry(w, h, d, 3, 3, 3), p = g.getAttribute('position'), v = new THREE.Vector3(), i = new THREE.Vector3();
  for (let k = 0; k < p.count; k++) { v.fromBufferAttribute(p, k); i.set(clamp(v.x, -w / 2 + r, w / 2 - r), clamp(v.y, -h / 2 + r, h / 2 - r), clamp(v.z, -d / 2 + r, d / 2 - r)); const o = v.clone().sub(i); if (o.lengthSq() > 1e-9) v.copy(i).add(o.normalize().multiplyScalar(r)); else if (Math.abs(v.x) < w / 2 - 1e-4 && Math.abs(v.y) < h / 2 - 1e-4) { /* flat */ } p.setXYZ(k, v.x, v.y, v.z); }
  g.computeVertexNormals(); paint(g, (px, py, pz) => { const k = 0.82 + 0.3 * N.get(px * 5 + x, py * 5 + y, pz * 5 + z); return { c: [c[0] * k, c[1] * k, c[2] * k], rough, e }; }); g.translate(x, y, z); return g;
};
/** A surveyor's strongbox: front at -Z. The lid is another piece. */
const chest = () => join([box(0.96, 0.36, 0.58, 0, 0.24, 0, [0.16, 0.19, 0.17], 0.5), ...[-0.36, 0.36].map((x) => box(0.09, 0.4, 0.62, x, 0.23, 0, [0.42, 0.36, 0.22], 0.35)), box(1, 0.07, 0.62, 0, 0.05, 0, [0.07, 0.07, 0.075], 0.6), box(0.18, 0.13, 0.05, 0, 0.32, -0.3, [0.4, 0.34, 0.2], 0.3), box(0.05, 0.035, 0.03, 0, 0.33, -0.325, [0.05, 0.05, 0.05], 0.3, [0.1, 1.4, 1.1])]);
const lid = () => join([box(0.98, 0.16, 0.6, 0, 0.08, -0.3, [0.18, 0.21, 0.19], 0.5), ...[-0.36, 0.36].map((x) => box(0.09, 0.19, 0.64, x, 0.085, -0.3, [0.42, 0.36, 0.22], 0.35)), box(0.4, 0.03, 0.06, 0, 0.17, -0.3, [0.4, 0.34, 0.2], 0.3)]);
/** What a camp leaves: bedroll, a stove, tins, a lamp on a stand that has outlasted everybody. */
const camp = () => join([box(0.62, 0.07, 1.8, -0.9, 0.05, 0, [0.12, 0.17, 0.2], 0.95, undefined, 0.03), box(0.5, 0.13, 0.28, -0.9, 0.13, 0.72, [0.3, 0.12, 0.05], 0.95, undefined, 0.05), box(0.34, 0.2, 0.34, 0.2, 0.11, 0.1, [0.11, 0.11, 0.12], 0.45), box(0.2, 0.12, 0.2, 0.2, 0.27, 0.1, [0.3, 0.3, 0.3], 0.35, undefined, 0.05), box(0.62, 0.36, 0.42, 0.85, 0.2, 0.62, [0.36, 0.2, 0.06], 0.6), box(0.5, 0.3, 0.4, 0.92, 0.52, 0.6, [0.16, 0.18, 0.17], 0.6), box(0.1, 0.13, 0.1, -0.2, 0.07, -0.42, [0.4, 0.4, 0.4], 0.3, undefined, 0.02), box(0.1, 0.1, 0.13, 0.05, 0.05, -0.5, [0.4, 0.38, 0.3], 0.3, undefined, 0.02), box(0.035, 1.25, 0.035, 0.45, 0.62, -0.55, [0.12, 0.12, 0.13], 0.4), box(0.17, 0.22, 0.17, 0.45, 1.32, -0.55, [0.5, 0.4, 0.2], 0.4, [5, 2.9, 1.1], 0.03), box(0.21, 0.04, 0.21, 0.45, 1.45, -0.55, [0.1, 0.1, 0.1], 0.4)]);
/** A line hanging from the roof with drops of light on it. A metre long. */
function thread(seed: number): THREE.BufferGeometry {
  const r = new Rng(seed), list: THREE.BufferGeometry[] = [];
  const s = new THREE.CylinderGeometry(0.0035, 0.0035, 1, 3, 1, true); s.translate(0, -0.5, 0); list.push(paint(s, () => ({ c: [0.3, 0.3, 0.3], rough: 0.3, e: [0.05, 0.05, 0.05] })));
  for (let i = 0; i < 9; i++) { const g = new THREE.IcosahedronGeometry(r.range(0.007, 0.016) * (i === 8 ? 1.5 : 1), 0); g.translate(0, -(i + 1) / 9.2, 0); list.push(paint(g, () => ({ c: [0.6, 0.6, 0.6], rough: 0.1, e: [2.2, 2.2, 2.2] }))); }
  return join(list);
}
/** Ore: a knob of dark rock with the good part showing through. The tint colours only what shines (rough under 0.4). */
function* ore(): Generator<void, THREE.BufferGeometry> {
  const vein = (x: number, y: number, z: number) => smoothstep(0.1, 0.24, N.get(x * 3.6 + 7, y * 3.6, z * 3.6) + 0.35 * N.get(x * 9, y * 9, z * 9)), sdf: Sdf = (x, y, z) => egg(x, y - 0.12, z, 0.5, 0.42, 0.46) + 0.14 * N.get(x * 2.6, y * 2.6, z * 2.6) - 0.05 * vein(x, y, z);
  return yield* grown(sdf, [-0.75, -0.3, -0.75], [0.75, 0.75, 0.75], 0.05, (x, y, z) => { const k = vein(x, y, z), d = 0.05 + 0.03 * N.get(x * 5, y * 5, z * 5); return { c: [lerp(d, 1, k), lerp(d, 1, k), lerp(d, 1, k)], rough: lerp(0.9, 0.24, k), e: [k * 0.18, k * 0.18, k * 0.18] }; });
}
/** The front end of a ship that arrived faster than it meant to. Nose along -Y and through the roof; four metres of it. */
function* hull(): Generator<void, THREE.BufferGeometry> {
  const sdf: Sdf = (x, y, z) => { const t = saturate((y + 0.3) / 4.4), r = lerp(0.42, 1.55, Math.pow(t, 0.62)), q = Math.hypot(x, z * 1.25), rib = 0.05 * smoothstep(0.08, 0.02, Math.abs(((y * 0.9) % 1) - 0.5) - 0.02); let d = Math.max(q - r - rib, -y - 0.3, y - 4.2) * 0.8; d = Math.max(d, -(Math.hypot(x - 0.6 - t, (y - 1.9) * 0.8, z - 1.1) - 0.62)); d = Math.max(d, -(Math.max(Math.hypot(x, z * 1.25) - r + 0.12, -y))); return d; };
  return yield* grown(sdf, [-1.8, -0.5, -1.6], [1.8, 4.3, 1.6], 0.085, (x, y, z) => { const p = N.get(Math.floor(y * 0.9) * 3, Math.floor(Math.atan2(z, x) * 2) * 3.7, 1), soot = smoothstep(1.8, -0.2, y) * 0.8 + 0.3 * N.get(x * 2, y * 2, z * 2), k = clamp(1 - soot, 0.12, 1), stripe = y > 2.4 && y < 2.75; return { c: stripe ? [0.5 * k, 0.13 * k, 0.04 * k] : [(0.36 + 0.08 * p) * k, (0.37 + 0.08 * p) * k, (0.38 + 0.08 * p) * k], rough: 0.42 }; });
}
/** Lives in the lake and has never been told about the surface. Four metres, head along -Z. */
function* swimmer(): Generator<void, THREE.BufferGeometry> {
  const sdf: Sdf = (x, y, z) => { const t = (z + 1) / 3.2, w = z < -1 ? 0 : 0.26 * Math.pow(saturate(1 - t), 0.7); let d = z < -0.6 ? egg(x, y, z + 0.7, 0.3, 0.17, 0.5) : Math.hypot(x, y * 1.4) - w - 0.015; d = smin(d, egg(Math.abs(x) - 0.42, y, z + 0.35 + Math.abs(x) * 0.4, 0.4, 0.025, 0.24), 0.08); d = smin(d, egg(x, y - 0.12, z - 0.4, 0.02, 0.2, 1.3), 0.05); return d; };
  return yield* grown(sdf, [-0.95, -0.35, -1.35], [0.95, 0.45, 2.3], 0.06, (_x, y, z) => { const row = smoothstep(0.045, 0.02, Math.abs(y - 0.02)) * smoothstep(0.3, 0.48, Math.sin(z * 14) * 0.5 + 0.5); return { c: [0.5, 0.56, 0.6], rough: 0.15, e: [row * 1.2 + 0.05, row * 1.2 + 0.07, row * 1.2 + 0.09], thin: 1 }; });
}

const MAKE: Record<string, () => Generator<void, THREE.BufferGeometry> | THREE.BufferGeometry> = {
  spike0: () => spike(3, 0.11, false), spike1: () => spike(11, 0.07, false), spike2: () => spike(23, 0.17, false), ice0: () => spike(5, 0.09, true), ice1: () => spike(19, 0.055, true),
  crystal0: () => cluster(4, 9, 0.75), crystal1: () => cluster(17, 6, 0.5), crystal2: () => cluster(31, 14, 1.1),
  shroom0: () => shroom(0), shroom1: () => shroom(1), shroom2: () => shroom(2), rubble0: () => rubble(3), rubble1: () => rubble(8),
  skull, ribs, bones: longBones, clutch, sitter, chest, lid, camp, thread0: () => thread(2), thread1: () => thread(7), ore, hull, swimmer,
};
export type ShapeId = string;
const made = new Map<string, THREE.BufferGeometry>();
/** Kept for good: there are two dozen of them, and every cave wants most of the same ones. */
export function* shape(id: ShapeId): Generator<void, THREE.BufferGeometry> {
  let g = made.get(id);
  if (!g) { const m = MAKE[id]!(); g = 'next' in m ? yield* m : m; g.computeBoundingSphere(); const was = made.get(id); if (was) { g.dispose(); return was; } made.set(id, g); }
  return g;
}

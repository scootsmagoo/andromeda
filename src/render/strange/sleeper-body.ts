import * as THREE from 'three';
import { TAU, clamp, lerp, saturate, smoothstep } from '../../core/math';
import { Rng } from '../../core/rng';
import { sdfMesh, smin } from '../life-mesh';

/**
 * The Sleeper's body, worked out once and kept: a real face from the people of the towns, its lids shut, smoothed until it can be a mile high;
 * hair, pillow, blanket and one hand grown round it. Axes: a person of ordinary size lying along +x with the middle of the head at 0,
 * right ear up (+y), face to -z. `SPAN` metres to each of their metres.
 */
export const SPAN = 12500;
type V3 = THREE.Vector3;
const v = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const TURN = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(v(0, 1, 0), v(-1, 0, 0), v(0, 0, 1)));
/** From how heads are kept (upright, face to -z) to how this one lies: a little on its back, chin tucked in. */
export const LIE = new THREE.Quaternion().setFromAxisAngle(v(1, 0, 0), 0.42).multiply(TURN).multiply(new THREE.Quaternion().setFromAxisAngle(v(1, 0, 0), -0.12));
const MID = v(0, 0.035, 0);
export const lay = (p: V3) => p.sub(MID).applyQuaternion(LIE);
export const stand = (p: V3) => p.applyQuaternion(LIE.clone().invert()).add(MID);

/** Which way the night light is: it hangs there, in front and over the crown, and is where all the light comes from. */
export const MOON = v(-0.62, 0.56, -0.62).normalize();

export interface Piece { geo: THREE.BufferGeometry; pos: Float32Array; nrm: Float32Array; idx: ArrayLike<number>; /** Fewer, bigger triangles of the same points, for shade that need not be exact. */ rough?: ArrayLike<number> }
export interface Eye { at: V3; r: number }
export interface Shape { head: Piece; hair: Piece; lash: Piece; pillow: Piece; bed: Piece; blanket: Piece; shirt: Piece; hand: Piece; eyes: Eye[]; ear: V3; earOut: V3; nose: V3; camp: V3; campUp: V3 }

export const PIECES = ['head', 'hair', 'lash', 'pillow', 'bed', 'blanket', 'shirt', 'hand'] as const;
const piece = (pos: Float32Array, nrm: Float32Array, idx: ArrayLike<number>, extra: Record<string, [Float32Array, number]> = {}): Piece => {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
  for (const k in extra) g.setAttribute(k, new THREE.BufferAttribute(extra[k]![0], extra[k]![1])); g.setIndex(idx instanceof Uint32Array ? new THREE.BufferAttribute(idx, 1) : Array.from(idx)); g.computeBoundingSphere();
  return { geo: g, pos, nrm, idx };
};
const normals = (pos: Float32Array, idx: ArrayLike<number>) => {
  const n = new Float32Array(pos.length);
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t]! * 3, b = idx[t + 1]! * 3, c = idx[t + 2]! * 3, ux = pos[b]! - pos[a]!, uy = pos[b + 1]! - pos[a + 1]!, uz = pos[b + 2]! - pos[a + 2]!, wx = pos[c]! - pos[a]!, wy = pos[c + 1]! - pos[a + 1]!, wz = pos[c + 2]! - pos[a + 2]!;
    const x = uy * wz - uz * wy, y = uz * wx - ux * wz, z = ux * wy - uy * wx; for (const i of [a, b, c]) { n[i]! += x; n[i + 1]! += y; n[i + 2]! += z; }
  }
  for (let i = 0; i < n.length; i += 3) { const l = Math.hypot(n[i]!, n[i + 1]!, n[i + 2]!); if (l > 1e-20) { n[i]! /= l; n[i + 1]! /= l; n[i + 2]! /= l; } else n[i + 1] = 1; }
  return n;
};

// ---- The face

/** Position lids shut, how far each point goes to open them, how far the jaw takes it, and where on the picture it is. */
const K = 11;
interface Net { p: Float32Array; t: Uint32Array }
/** One round of Loop's subdivision, `K` numbers to a point. */
function* finer({ p, t }: Net): Generator<void, Net> {
  const n = p.length / K, E = new Map<number, number>(), ends: number[] = [], opp: number[] = [];
  const edge = (a: number, b: number, c: number) => { const k = a < b ? a * n + b : b * n + a; let e = E.get(k); if (e === undefined) { e = ends.length / 2; E.set(k, e); ends.push(a, b); opp.push(c, -1); } else opp[e * 2 + 1] = opp[e * 2 + 1]! < 0 ? c : -2; return e; };
  const te = new Uint32Array(t.length);
  for (let i = 0; i < t.length; i += 3) { const a = t[i]!, b = t[i + 1]!, c = t[i + 2]!; te[i] = edge(a, b, c); te[i + 1] = edge(b, c, a); te[i + 2] = edge(c, a, b); if (i % 9000 === 0) yield; }
  const m = ends.length / 2, out = new Float32Array((n + m) * K), sum = new Float32Array(n * K), deg = new Uint16Array(n), rim = new Float32Array(n * K), rims = new Uint8Array(n);
  for (let e = 0; e < m; e++) {
    const a = ends[e * 2]!, b = ends[e * 2 + 1]!, c = opp[e * 2]!, d = opp[e * 2 + 1]!, o = (n + e) * K; deg[a]!++; deg[b]!++;
    for (let k = 0; k < K; k++) { const x = p[a * K + k]!, y = p[b * K + k]!; sum[a * K + k]! += y; sum[b * K + k]! += x; out[o + k] = d < 0 || k > 8 ? (x + y) / 2 : 0.375 * (x + y) + 0.125 * (p[c * K + k]! + p[d * K + k]!); if (d < 0) { rim[a * K + k]! += y; rim[b * K + k]! += x; } }
    if (d < 0) { rims[a]!++; rims[b]!++; }
    if (e % 6000 === 0) yield;
  }
  for (let i = 0; i < n; i++) {
    const g = deg[i]! || 1, c = 0.375 + 0.25 * Math.cos(TAU / g), beta = (0.625 - c * c) / g;
    for (let k = 0; k < K; k++) { const x = p[i * K + k]!; out[i * K + k] = k > 8 ? x : rims[i] === 2 ? 0.75 * x + 0.125 * rim[i * K + k]! : rims[i] ? x : (1 - g * beta) * x + beta * sum[i * K + k]!; }
  }
  yield;
  const nt = new Uint32Array(t.length * 4);
  for (let i = 0, o = 0; i < t.length; i += 3) { const a = t[i]!, b = t[i + 1]!, c = t[i + 2]!, x = n + te[i]!, y = n + te[i + 1]!, z = n + te[i + 2]!; nt.set([a, x, z, x, b, y, z, y, c, x, y, z], o); o += 12; }
  return { p: out, t: nt };
}
/** 1 where hair grows, on a head stood upright. */
export const scalp = (x: number, y: number, z: number) => {
  const front = smoothstep(-0.015, -0.082, z), line = z < 0.012 ? lerp(0.03, 0.112, front) + 0.012 * smoothstep(0.03, 0.07, Math.abs(x)) * front : lerp(0.03, -0.07, smoothstep(0.012, 0.05, z));
  return smoothstep(-0.006, 0.008, y - line) * (1 - smoothstep(0.077, 0.08, Math.abs(x)) * smoothstep(0.045, 0.03, y));
};
/** The one thing that is not made up here: a head, out of the people of the towns, with its picture. */
export interface Clay { at: Float32Array; blink: Float32Array; talk: Float32Array; uv: Float32Array; tri: Uint32Array; pic: Uint8Array; w: number; h: number }
function* face(P: Clay): Generator<void, { head: Piece; eyes: Eye[]; lids: V3[][]; net: Net; upright: Float32Array }> {
  const A = new THREE.BufferAttribute(P.at, 4), B = new THREE.BufferAttribute(P.blink, 4), T = new THREE.BufferAttribute(P.talk, 4), U = new THREE.BufferAttribute(P.uv, 2), I = P.tri, id = new Map<string, number>(), to = new Int32Array(A.count).fill(-1), rows: number[] = [], tri: number[] = [];
  const box = [new THREE.Box3(), new THREE.Box3()];
  for (let i = 0; i < A.count; i++) {
    const w = Math.round(A.getW(i)), x = A.getX(i), y = A.getY(i), z = A.getZ(i); if (w === 5) box[x > 0 ? 0 : 1]!.expandByPoint(v(x, y, z)); if (w !== 0) continue;
    const key = `${Math.round(x * 2e4)},${Math.round(y * 2e4)},${Math.round(z * 2e4)}`; let k = id.get(key);
    if (k === undefined) { k = rows.length / K; id.set(key, k); const b = [B.getX(i) / 50, B.getY(i) / 50, B.getZ(i) / 50]; rows.push(x + b[0]!, y + b[1]!, z + b[2]!, -b[0]!, -b[1]!, -b[2]!, T.getX(i) / 25, T.getY(i) / 25, T.getZ(i) / 25, U.getX(i), U.getY(i)); }
    to[i] = k;
  }
  const eyes = box.map((b) => { const r = (b.max.x - b.min.x) / 2; return { at: v((b.max.x + b.min.x) / 2, (b.max.y + b.min.y) / 2, b.min.z + r), r }; });
  for (let i = 0; i < I.length; i += 3) { const a = to[I[i]!]!, b = to[I[i + 1]!]!, c = to[I[i + 2]!]!; if (a >= 0 && b >= 0 && c >= 0 && a !== b && b !== c && a !== c) tri.push(a, b, c); }
  yield;
  let net: Net = { p: Float32Array.from(rows), t: Uint32Array.from(tri) }, rough = net.t; for (let k = 0; k < 3; k++) { net = yield* finer(net); if (!k) rough = net.t; }
  const n = net.p.length / K, up = new Float32Array(n * 3), wide = new Float32Array(n * 3), open = new Float32Array(n * 3), jaw = new Float32Array(n * 3), tone = new Float32Array(n * 4), pic = { data: P.pic, width: P.w, height: P.h }, layer = 0, q = v(), lids: { p: V3; k: number }[][] = [[], []];
  // The picture of the face gives lips and lids their colour; the rest of what is on it is too small to see from here.
  const at = (x: number, y: number) => { const i = (layer * pic.width * pic.height + clamp(y | 0, 0, pic.height - 1) * pic.width + clamp(x | 0, 0, pic.width - 1)) * 4; return [pic.data[i]!, pic.data[i + 1]!, pic.data[i + 2]!] as const; };
  let top = 0; for (let i = 0; i < n; i++) top = Math.max(top, Math.hypot(net.p[i * K + 3]!, net.p[i * K + 4]!, net.p[i * K + 5]!));
  for (let i = 0; i < n; i++) {
    const o = i * K, x = net.p[o]!, y = net.p[o + 1]!, z = net.p[o + 2]!; up.set([x, y, z], i * 3); wide.set([x + net.p[o + 3]!, y + net.p[o + 4]!, z + net.p[o + 5]!], i * 3);
    const m = Math.hypot(net.p[o + 3]!, net.p[o + 4]!, net.p[o + 5]!) / top, s = x > 0 ? 0 : 1; if (m > 0.35) lids[s]!.push({ p: v(x, y, z), k: m });
    const c = at(net.p[o + 9]! * pic.width, net.p[o + 10]! * pic.height), red = saturate((c[0] - (c[1] + c[2]) / 2) / 90 - 0.12);
    tone.set([scalp(x, y, z), z < 0 && y < 0.02 && Math.abs(x) < 0.04 ? red : 0, m, 0], i * 4);
    q.set(net.p[o + 3]!, net.p[o + 4]!, net.p[o + 5]!).applyQuaternion(LIE); open.set([q.x, q.y, q.z], i * 3); q.set(net.p[o + 6]!, net.p[o + 7]!, net.p[o + 8]!).applyQuaternion(LIE); jaw.set([q.x, q.y, q.z], i * 3);
    if (i % 3000 === 0) yield;
  }
  const n0 = normals(up, net.t); yield; const n1 = normals(wide, net.t); yield;
  const pos = new Float32Array(n * 3); for (let i = 0; i < n; i++) { lay(q.set(up[i * 3]!, up[i * 3 + 1]!, up[i * 3 + 2]!)); pos.set([q.x, q.y, q.z], i * 3); for (const N of [n0, n1]) { q.set(N[i * 3]!, N[i * 3 + 1]!, N[i * 3 + 2]!).applyQuaternion(LIE); N.set([q.x, q.y, q.z], i * 3); } }
  const head = piece(pos, n0, net.t, { aOpen: [open, 3], aJaw: [jaw, 3], aWide: [n1, 3], aTone: [tone, 4] }); head.rough = rough;
  // The edge of each lid, from the inner corner to the outer.
  const line = lids.map((l) => { const best = new Map<number, { p: V3; y: number }>(); for (const { p } of l.filter((e) => e.k > 0.62)) { const b = Math.round(Math.abs(p.x) * 900), w = best.get(b); if (!w || p.y < w.y) best.set(b, { p, y: p.y }); } return [...best.entries()].sort((a, b) => a[0] - b[0]).map((e) => e[1].p); });
  return { head, eyes, lids: line, net, upright: up };
}

// ---- The rest of them. Everything below is in lying axes.

type Cap = readonly [ax: number, ay: number, az: number, bx: number, by: number, bz: number, ra: number, rb: number];
const cap = (x: number, y: number, z: number, [ax, ay, az, bx, by, bz, ra, rb]: Cap) => { const ux = bx - ax, uy = by - ay, uz = bz - az, px = x - ax, py = y - ay, pz = z - az, t = saturate((px * ux + py * uy + pz * uz) / (ux * ux + uy * uy + uz * uz)); return Math.hypot(px - ux * t, py - uy * t, pz - uz * t) - lerp(ra, rb, t); };
const TRUNK: Cap[] = [[0.2, 0.0, 0.05, 0.36, -0.03, 0.1, 0.09, 0.125], [0.36, -0.03, 0.1, 0.56, -0.05, 0.12, 0.125, 0.11], [0.56, -0.05, 0.12, 0.7, -0.05, 0.1, 0.11, 0.13]];
const SHOULDER: Cap[] = [[0.18, 0.03, 0.04, 0.235, 0.13, 0.03, 0.055, 0.066], [0.235, 0.135, 0.02, 0.42, 0.06, -0.15, 0.062, 0.046]];
const LEGS: Cap[] = [[0.7, 0.03, 0.08, 0.64, 0.02, -0.33, 0.085, 0.062], [0.64, 0.02, -0.33, 0.98, -0.06, -0.12, 0.06, 0.042], [0.98, -0.06, -0.12, 1.09, -0.07, -0.19, 0.042, 0.03], [0.72, -0.11, 0.08, 0.84, -0.13, -0.3, 0.085, 0.06], [0.84, -0.13, -0.3, 1.14, -0.14, 0.02, 0.058, 0.042]];
const ARM: Cap[] = [[0.42, 0.06, -0.15, 0.25, -0.045, -0.27, 0.044, 0.026]];
/** How high the cloud they lie on is, and the top of the pillow. */
const BED = -0.17;
const lumps = (seed: number, n: number, f: (r: Rng) => [number, number, number, number]) => { const r = new Rng(seed); return Array.from({ length: n }, () => f(r)); };
const PILLOW = lumps(7, 74, (r) => { const a = r.next() * TAU, d = Math.sqrt(r.next()), x = -0.02 + Math.cos(a) * d * 0.27, z = 0.03 + Math.sin(a) * d * 0.23, s = r.range(0.04, 0.085) * (1 - 0.3 * d); return [x, -0.155 - 0.02 * d + r.range(-0.03, 0.02) - 0.05 * Math.exp(-(x * x + (z - 0.02) ** 2) / 0.006), z, s]; });
const MATTRESS = lumps(8, 210, (r) => { const a = r.next() * TAU, d = Math.sqrt(r.next()), x = 0.56 + Math.cos(a) * d * 1.16, z = -0.04 + Math.sin(a) * d * 0.78; return [x, BED - 0.13 + 0.05 * d * d + r.range(-0.06, 0.03), z, r.range(0.06, 0.16) * (1 - 0.35 * d)]; });
const puff = (L: [number, number, number, number][], x: number, y: number, z: number, k: number) => { let d = 9; for (const s of L) { const q = Math.hypot(x - s[0], (y - s[1]) * 1.15, z - s[2]) - s[3]; if (q < d + k) d = smin(d, q, k); } return d; };
/** Every ball that makes the shape under the blanket. */
const under = (() => { const o: [number, number, number, number][] = []; for (const c of [...TRUNK, ...SHOULDER, ...LEGS, ...ARM]) { const l = Math.hypot(c[3] - c[0], c[4] - c[1], c[5] - c[2]), n = Math.ceil(l / 0.018); for (let i = 0; i <= n; i++) { const t = i / n; o.push([lerp(c[0], c[3], t), lerp(c[1], c[4], t), lerp(c[2], c[5], t), lerp(c[6], c[7], t)]); } } return o; })();
const drape = (x: number, z: number) => {
  let h = BED - 0.02, m = -9; const k = 0.03; for (const s of under) { const d = Math.hypot(x - s[0], z - s[2]), r = s[3] + 0.016, y = s[1] + (d < r * 0.8 ? Math.sqrt(r * r - d * d) : r * 0.6 - (d - r * 0.8) * 1.05); if (y > m) m = y; if (y > h - k) h = -smin(-h, -y, k); }
  return h;
};
/** Where the blanket begins, up by the chest. */
const hem = (z: number) => 0.315 + 0.1 * smoothstep(0.02, -0.32, z) - 0.05 * smoothstep(0.05, 0.3, z) + 0.008 * Math.sin(z * 31);
const wave = (x: number, y: number) => Math.sin(x + 1.7 * Math.sin(y * 0.7 + x * 0.31)) * 0.5 + Math.sin(x * 2.13 + 2 + y * 0.9) * 0.3 + Math.sin(x * 4.7 + 1.1 * Math.sin(y * 1.9)) * 0.2;
function* blanket(): Generator<void, Piece> {
  const W = 300, H = 230, n = (W + 1) * (H + 1), pos = new Float32Array(n * 3), aux = new Float32Array(n * 4), idx = new Uint32Array(W * H * 6), top = new Float32Array(n);
  for (let j = 0; j <= H; j++) { for (let i = 0; i <= W; i++) {
    const v0 = j / H, u = i / W, z = lerp(-0.66, 0.5, v0), x0 = hem(z), x = x0 + (1.62 + 0.1 * Math.sin(z * 9) - x0) * (u * u * 0.35 + u * 0.65), o = j * (W + 1) + i, h = drape(x, z);
    top[o] = h; pos.set([x, h, z], o * 3);
  } if (j % 2 === 0) yield; }
  for (let k = 0; k < 3; k++) { const was = top.slice(); for (let j = 1; j < H; j++) for (let i = 1; i < W; i++) { const o = j * (W + 1) + i; top[o] = (was[o]! * 2 + was[o - 1]! + was[o + 1]! + was[o - W - 1]! + was[o + W + 1]!) / 6; } yield; }
  for (let j = 0; j <= H; j++) for (let i = 0; i <= W; i++) {
    const o = j * (W + 1) + i, x = pos[o * 3]!, z = pos[o * 3 + 2]!, h = top[o]!, gx = (top[j * (W + 1) + Math.min(W, i + 1)]! - top[j * (W + 1) + Math.max(0, i - 1)]!), gz = top[Math.min(H, j + 1) * (W + 1) + i]! - top[Math.max(0, j - 1) * (W + 1) + i]!, steep = Math.hypot(gx, gz) / 0.012, off = smoothstep(0.02, 0.3, 0.13 - h);
    // Folds run down the slope: across it they are close together, along it they hardly change.
    const sl = Math.hypot(gx, gz) + 1e-5, ux = -gz / sl, uz = gx / sl, along = x * ux + z * uz, down = x * uz - z * ux; void along;
    const drop = saturate(steep) * off, f1 = wave(x * 46 + z * 9, z * 14) * Math.abs(uz) + wave(z * 52 - x * 7, x * 12) * Math.abs(ux), f2 = wave(x * 17 - z * 23 + down * 3, x * 9 + z * 5);
    let y = h + drop * 0.0125 * f1 + 0.0042 * f2 + 0.0016 * wave(x * 70 + z * 90, z * 40);
    const d = x - hem(z), band = smoothstep(0.075, 0.062, d); y += band * 0.007 + 0.006 * smoothstep(0.012, 0.0, Math.abs(d - 0.068)) - 0.02 * smoothstep(0.006, 0, d);
    // Out at the edge it comes loose and drifts.
    const qx = Math.max(0, (x - 0.95) / 0.66), qz = Math.max(0, z < -0.1 ? (-0.24 - z) / 0.42 : (z - 0.12) / 0.38), e = smoothstep(0.35, 1.02, Math.hypot(qx, qz) + 0.07 * wave(x * 13, z * 17)); y += e * (0.05 * wave(x * 9 + 2, z * 11) + 0.02);
    pos[o * 3 + 1] = y; const chest = Math.exp(-((x - 0.42) ** 2 / 0.035 + (z - 0.02) ** 2 / 0.06)); aux.set([band, e, chest, saturate(steep)], o * 4);
  }
  yield;
  for (let j = 0, o = 0; j < H; j++) for (let i = 0; i < W; i++) { const a = j * (W + 1) + i, b = a + 1, c = a + W + 1, d = c + 1; idx.set([a, c, b, b, c, d], o); o += 6; }
  const q: number[] = []; for (let j = 0; j + 3 <= H; j += 3) for (let i = 0; i + 3 <= W; i += 3) { const a = j * (W + 1) + i, b = a + 3, c = a + 3 * (W + 1), d = c + 3; q.push(a, c, b, b, c, d); }
  const o = piece(pos, normals(pos, idx), idx, { aAux: [aux, 4] }); o.rough = q; return o;
}
const grown = (g: THREE.BufferGeometry): Piece => ({ geo: g, pos: g.attributes.position!.array as Float32Array, nrm: g.attributes.normal!.array as Float32Array, idx: g.index!.array });

/** One hand, half open, lying in front of the mouth. */
const FINGERS: Cap[] = (() => {
  const o: Cap[] = [], wrist = v(0.25, -0.045, -0.27), palm = v(0.165, -0.085, -0.285), fwd = palm.clone().sub(wrist).normalize(), side = v(0.12, 0.2, -1).addScaledVector(fwd, -v(0.12, 0.2, -1).dot(fwd)).normalize(), dn = v().crossVectors(fwd, side).normalize(); if (dn.y > 0) dn.negate();
  o.push([wrist.x, wrist.y, wrist.z, palm.x, palm.y, palm.z, 0.024, 0.026]);
  for (let f = 0; f < 4; f++) { const s = (f - 1.5) * 0.0185, b = palm.clone().addScaledVector(side, s).addScaledVector(fwd, 0.018 - Math.abs(f - 1.3) * 0.004); o.push([wrist.x, wrist.y, wrist.z, b.x, b.y, b.z, 0.018, 0.0125]); let a = b, bend = 0.12 + f * 0.07; const L = [0.04, 0.027, 0.02], R = [0.0098, 0.0088, 0.0078, 0.0062], big = [0.93, 1.03, 1, 0.82][f]!; for (let k = 0; k < 3; k++) { const d = fwd.clone().multiplyScalar(Math.cos(bend)).addScaledVector(dn, Math.sin(bend) * 0.75).addScaledVector(side, s * 1.6).normalize(), c = a.clone().addScaledVector(d, L[k]! * big); o.push([a.x, a.y, a.z, c.x, c.y, c.z, R[k]! * big, R[k + 1]! * big]); a = c; bend += 0.5 + 0.06 * f; } }
  { const b = wrist.clone().addScaledVector(fwd, 0.03).addScaledVector(side, -0.024); let a = b; for (const [l, r0, r1, t] of [[0.038, 0.0135, 0.011, 0.5], [0.032, 0.011, 0.007, 0.25]] as const) { const c = a.clone().addScaledVector(fwd, l * Math.cos(t)).addScaledVector(side, -l * Math.sin(t)).addScaledVector(dn, 0.006); o.push([a.x, a.y, a.z, c.x, c.y, c.z, r0, r1]); a = c; } }
  return o;
})();

function* hair(F: { net: Net; upright: Float32Array }): Generator<void, Piece> {
  const r = new Rng(0x5ea), roots: { p: V3; n: V3 }[] = [], tone: number[] = [], U = F.upright, all = U.length / 3, nn = normals(U, F.net.t); yield;
  for (let i = 0; i < all; i++) if (scalp(U[i * 3]!, U[i * 3 + 1]!, U[i * 3 + 2]!) > 0.6) tone.push(i);
  // Evenly over the head: whoever is furthest from the rest goes next, more or less.
  for (let k = 0; k < 600; k++) { let best = -1, bd = -1; for (let q = 0; q < 7; q++) { const i = tone[r.int(0, tone.length - 1)]!, p = v(U[i * 3]!, U[i * 3 + 1]!, U[i * 3 + 2]!); let d = 9; for (const o of roots) d = Math.min(d, o.p.distanceToSquared(p)); if (d > bd) { bd = d; best = i; } } roots.push({ p: v(U[best * 3]!, U[best * 3 + 1]!, U[best * 3 + 2]!), n: v(nn[best * 3]!, nn[best * 3 + 1]!, nn[best * 3 + 2]!) }); if (k % 20 === 0) yield; }
  const S = 46, R = 4, n = roots.length * (S + 1) * R, pos = new Float32Array(n * 3), nrm = new Float32Array(n * 3), aT = new Float32Array(n * 3), aH = new Float32Array(n * 4), idx: number[] = [], few: number[] = [];
  const c0 = v(0, 0.045, 0.008), rad = v(0.076, 0.104, 0.098), Y = v(0, 1, 0);
  for (let k = 0; k < roots.length; k++) {
    const q = roots[k]!, pts: V3[] = [], luck = r.next(), long = lerp(0.7, 1.9, r.next() ** 1.5), step = long / S, dir = v(-0.35, 0, 1).normalize(), at = lay(q.p.clone().addScaledVector(q.n, -0.002)), rise = r.range(-0.03, 0.07);
    // Combed back off the face, over the skull; and then everything goes the way of its neighbours, like water finding the sea.
    const side = at.y, fan = saturate(0.55 - at.z * 4.5 + r.range(-0.16, 0.16)), goal = v(-lerp(0.3, 1, fan), 0, lerp(1, -0.12, fan)).normalize();
    for (let i = 0; i <= S; i++) {
      pts.push(at.clone()); const s = i / S, out = smoothstep(0.1, 0.45, s), st = step * lerp(0.3, 1.36, smoothstep(0, 0.4, s));
      const u = stand(at.clone()).sub(c0), e = Math.hypot(u.x / rad.x, u.y / rad.y, u.z / rad.z), near = smoothstep(1.3, 1.02, e), nl = v(u.x / rad.x ** 2, u.y / rad.y ** 2, u.z / rad.z ** 2).normalize().applyQuaternion(LIE);
      const bend = (Math.sin(at.x * 5.2 + at.z * 3.1 + 0.6) * 0.5 + Math.sin(at.x * 11.3 - at.z * 9.1) * 0.3 + (luck - 0.5) * 0.35) * out, m = goal.clone().applyAxisAngle(Y, bend);
      const dp = Math.hypot(at.x + 0.02, (at.z - 0.03) * 1.15), pil = dp < 0.33 ? -0.1 - 0.35 * Math.max(0, dp - 0.2) + 0.014 * luck : -9, low = pil > -5 ? pil : BED - 0.02 + rise + side * 0.3 + 0.05 * Math.sin(at.x * 6 + at.z * 4) * out;
      m.y = clamp((low - at.y) * 6, -1.3, 0.8); if (near > 0) m.addScaledVector(nl, -m.dot(nl) * near);
      dir.lerp(m.normalize(), 0.32).normalize(); at.addScaledVector(dir, st);
      const u2 = stand(at.clone()).sub(c0), e2 = Math.hypot(u2.x / rad.x, u2.y / rad.y, u2.z / rad.z), hold = 1.004 + 0.05 * luck * smoothstep(0, 0.05, s); if (e2 < hold) at.copy(lay(u2.multiplyScalar(hold / Math.max(e2, 0.1)).add(c0)));
      if (pil > -5 && at.y < pil) at.y = pil;
    }
    const fat = lerp(0.0042, 0.0078, r.next()), base = k * (S + 1) * R;
    for (let i = 0; i <= S; i++) {
      const s = i / S, t = pts[Math.min(S, i + 1)]!.clone().sub(pts[Math.max(0, i - 1)]!).normalize(), u = stand(pts[i]!.clone()).sub(c0), nl = v(u.x / rad.x ** 2, u.y / rad.y ** 2, u.z / rad.z ** 2).normalize().applyQuaternion(LIE).lerp(Y, smoothstep(0.1, 0.35, s)).normalize(), b = v().crossVectors(t, nl); if (b.lengthSq() < 1e-6) b.set(0, 0, 1); b.normalize(); nl.crossVectors(b, t).normalize();
      const wd = fat * (0.3 + 0.7 * smoothstep(0, 0.1, s)) * (1 + 0.6 * Math.sin(s * Math.PI)) * (1 - s ** 1.6) + 1.5e-4, th = wd * 0.5;
      for (let a = 0; a < R; a++) { const g = (a / R) * TAU, cs = Math.cos(g), sn = Math.sin(g), o = base + i * R + a, x = pts[i]!; pos.set([x.x + b.x * cs * wd + nl.x * sn * th, x.y + b.y * cs * wd + nl.y * sn * th, x.z + b.z * cs * wd + nl.z * sn * th], o * 3); const N = v().addScaledVector(b, cs * 0.5).addScaledVector(nl, sn + 0.02).normalize(); nrm.set([N.x, N.y, N.z], o * 3); aT.set([t.x, t.y, t.z], o * 3); aH.set([s * long, a / R, luck, s], o * 4); }
      if (i < S) for (let a = 0; a < R; a++) { const o = base + i * R + a, o2 = base + i * R + ((a + 1) % R); idx.push(o, o2, o + R, o2, o2 + R, o + R); }
      if (i % 5 === 0 && i + 5 <= S) { const a = base + i * R, c = a + 2, d = a + 5 * R, f = d + 2; few.push(a, c, d, c, f, d); }
    }
    if (k % 12 === 0) yield;
  }
  const o = piece(pos, nrm, Uint32Array.from(idx), { aT: [aT, 3], aH: [aH, 4] }); o.rough = few; return o;
}
/** How many there are of each, both sides. */
export const LASHES = 220, BROWS = 600;
/** Lashes and brows: a wood of them. */
function lashes(lids: V3[][], F: { upright: Float32Array }, eyes: Eye[]): Piece {
  const pos: number[] = [], idx: number[] = [], aH: number[] = [], r = new Rng(0x1a5), U = F.upright;
  const blade = (p: V3, d: V3, curl: V3, long: number, fat: number) => { const S = 7, R = 4, base = pos.length / 3; for (let i = 0; i <= S; i++) { const s = i / S, c = p.clone().addScaledVector(d, long * s).addScaledVector(curl, long * s * s * 0.5), t = d.clone().addScaledVector(curl, s).normalize(), a = v().crossVectors(t, v(1, 0.3, 0.2)).normalize(), b = v().crossVectors(t, a), w = fat * (1 - s * 0.92); for (let k = 0; k < R; k++) { const g = (k / R) * TAU, q = lay(c.clone().addScaledVector(a, Math.cos(g) * w).addScaledVector(b, Math.sin(g) * w)); pos.push(q.x, q.y, q.z); aH.push(s); } if (i < S) for (let k = 0; k < R; k++) { const o = base + i * R + k, e = base + i * R + ((k + 1) % R); idx.push(o, e, o + R, e, e + R, o + R); } } };
  lids.forEach((l, s) => { const m = s ? -1 : 1; if (l.length < 3) return; for (let i = 0; i < 110; i++) { const u = i / 109, f = u * (l.length - 1), a = l[Math.floor(f)]!, b = l[Math.min(l.length - 1, Math.floor(f) + 1)]!, p = a.clone().lerp(b, f - Math.floor(f)); p.z -= 0.0002; const out = lerp(-0.25, 0.75, u) * m + r.range(-0.12, 0.12); blade(p, v(out * 0.75, -0.72, -0.72).normalize(), v(out * 0.3, 0.62, -0.3), 0.0068 * (0.65 + 0.6 * Math.sin(u * 2.6 + 0.35)) * r.range(0.8, 1.12), 0.00024); } });
  // Brows: the front of the face at a height over each eye.
  const front = (x: number, y: number) => { let z = 0, d = 1; for (let i = 0; i < U.length; i += 3) { if (U[i + 2]! > -0.03) continue; const q = Math.hypot(U[i]! - x, U[i + 1]! - y); if (q < d) { d = q; z = U[i + 2]!; } } return v(x, y, z); };
  eyes.forEach((e, s) => { const m = s ? -1 : 1; for (let i = 0; i < 300; i++) { const u = r.next(), x = m * lerp(0.013, 0.057, u), y = e.at.y + 0.0205 + 0.0065 * Math.sin(u * 2.5) - 0.007 * u * u + r.range(-1, 1) * 0.0026 * (1 - 0.65 * u), p = front(x, y); blade(p, v(m * (0.35 + 0.75 * u), 0.75 - 1.05 * u, -0.22).normalize(), v(m * 0.4, -0.35, 0.25), 0.0056 * r.range(0.7, 1.1), 0.00015); } });
  const P = Float32Array.from(pos), I = Uint32Array.from(idx); return piece(P, normals(P, I), I, { aH: [Float32Array.from(aH), 1] });
}

export function* work(P: Clay): Generator<void, Shape> {
  const F = yield* face(P), H = yield* hair(F), L = lashes(F.lids, F, F.eyes); yield;
  const pillow = grown(yield* sdfMesh({ sdf: (x, y, z) => { const d = puff(PILLOW, x, y, z, 0.022); return d < 0.04 ? d + 0.004 * wave(x * 60 + y * 31, z * 55) + 0.0022 * wave(z * 130 + x * 40, y * 120 + x * 90) : d; }, min: [-0.4, -0.32, -0.32], max: [0.36, 0.0, 0.38], cell: [0.0098, 0.0098, 0.0098] }));
  const bed = grown(yield* sdfMesh({ sdf: (x, y, z) => { const d = puff(MATTRESS, x, y, z, 0.05); return d < 0.1 ? d + 0.012 * wave(x * 23 + y * 13, z * 21) + 0.006 * wave(z * 51 + x * 17, y * 44 + x * 33) : d; }, min: [-0.8, -0.6, -1.0], max: [1.9, 0.0, 0.92], cell: [0.028, 0.022, 0.028] }));
  const cloth = yield* blanket();
  const shirt = grown(yield* sdfMesh({ sdf: (x, y, z) => { let d = 9; for (const c of TRUNK) d = smin(d, cap(x, y, z, c), 0.05); for (const c of SHOULDER) d = smin(d, cap(x, y, z, c), 0.045); d -= 0.008; const tight = Math.hypot(x - 0.24, y - 0.13, z - 0.02); return d + 0.0045 * wave(x * 52 - z * 38 + y * 20, y * 24) * smoothstep(0.02, 0.12, tight) + 0.0016 * wave(x * 130 + y * 60, z * 90) + 0.03 * smoothstep(0.175, 0.13, x); }, min: [0.1, -0.2, -0.24], max: [0.5, 0.25, 0.26], cell: [0.0085, 0.0085, 0.0085] }));
  const hand = grown(yield* sdfMesh({ sdf: (x, y, z) => { let d = cap(x, y, z, ARM[0]!); for (const c of FINGERS) d = smin(d, cap(x, y, z, c), 0.0045); const k = [0.035, 0.0, 0.012, 0.21, 0.01, 0.045, 0.052, 0.066] as Cap; return smin(d, cap(x, y, z, k), 0.02); }, min: [0.0, -0.18, -0.36], max: [0.36, 0.1, 0.12], cell: [0.0042, 0.0042, 0.0042] }));
  // The right ear, and the nostrils.
  const ear = lay(v(0.0815, 0.004, 0.006)), out = v(1, 0, 0).applyQuaternion(LIE); let nose = v(0, 0, 0), z = 0; for (let i = 0; i < F.upright.length; i += 3) if (Math.abs(F.upright[i]!) < 0.006 && F.upright[i + 1]! < 0.01 && F.upright[i + 1]! > -0.04 && F.upright[i + 2]! < z) { z = F.upright[i + 2]!; nose = v(0, F.upright[i + 1]! - 0.01, z + 0.012); }
  lay(nose); 
  // The camp is where the shoulder leans towards the face, so that they can see it. Up, there, is straight off the skin.
  const from = v(0.235, 0.133, 0.02), want = v(-0.56, 0.76, -0.34).normalize(), camp = v(), campUp = v(); { let best = -1; const p = v(); for (let i = 0; i < shirt.pos.length; i += 3) { const k = p.set(shirt.pos[i]!, shirt.pos[i + 1]!, shirt.pos[i + 2]!).clone().sub(from).normalize().dot(want); if (k > best && p.distanceTo(from) < 0.12) { best = k; camp.copy(p); } } for (let i = 0; i < shirt.pos.length; i += 3) if (p.set(shirt.pos[i]!, shirt.pos[i + 1]!, shirt.pos[i + 2]!).distanceTo(camp) < 0.022) campUp.add(p.set(shirt.nrm[i]!, shirt.nrm[i + 1]!, shirt.nrm[i + 2]!)); campUp.normalize(); }
  const S: Shape = { head: F.head, hair: H, lash: L, pillow, bed, blanket: cloth, shirt, hand, eyes: F.eyes, ear, earOut: out, nose, camp, campUp };
  yield* bake([S.head, S.hair, S.pillow, S.bed, S.blanket, S.shirt, S.hand], S);
  return S;
}
// ---- Shade. The light never moves, so it need only be worked out once: how much of it, and how much of the sky, every point sees.

type Skin = Pick<Piece, 'pos' | 'nrm' | 'idx' | 'rough'>;
export interface View { d: V3; n: number; r: number; c: V3 }
/** Ways to look at a thing from all over the sky, more of them from above. */
export const heavens = (count: number, n: number, r: number, c: V3, low = 1.75): View[] => Array.from({ length: count }, (_, i) => { const y = 1 - ((i + 0.5) / count) * low, a = i * 2.39996, q = Math.sqrt(1 - y * y); return { d: v(Math.cos(a) * q, y, Math.sin(a) * q), n, r, c }; });
function* bake(cast: Piece[], S: Shape): Generator<void> {
  const mid = v(0.45, -0.05, -0.05), R = 1.45, all = [...cast, S.lash], o = yield* shade(cast, all, [{ d: MOON, n: 1500, r: 0.62, c: v(0.12, 0, 0) }, { d: MOON, n: 700, r: R, c: mid }], heavens(26, 420, R, mid), 0.0022, 0.012);
  all.forEach((p, i) => p.geo.setAttribute('aShade', new THREE.BufferAttribute(o[i]!, 2)));
}
/** For every point of `all`: how much of the light reaches it (the finest of `moons` it is inside), and how much of the sky. By looking at `cast` from out there and seeing who is in front. */
export function* shade(cast: readonly Skin[], all: readonly Skin[], moons: View[], skies: View[], fine: number, coarse: number): Generator<void, Float32Array[]> {
  const lit = all.map((p) => new Float32Array(p.pos.length / 3).fill(-1)), sky = lit.map((l) => new Float32Array(l.length)), tot = lit.map((l) => new Float32Array(l.length)), dirs = [...moons, ...skies], M = moons.length;
  const buf = new Float32Array(Math.max(...dirs.map((q) => q.n)) ** 2);
  for (let D = 0; D < dirs.length; D++) {
    const { d, n, r, c } = dirs[D]!, x = v(0, 1, 0).cross(d); if (x.lengthSq() < 1e-4) x.set(1, 0, 0); x.normalize(); const y = v().crossVectors(d, x), k = n / (2 * r); buf.fill(-9, 0, n * n); let w = 0;
    for (const m of cast) {
      const P = m.pos, I = D >= M ? m.rough ?? m.idx : m.idx, c3 = P.length / 3, sx = new Float32Array(c3), sy = new Float32Array(c3), sz = new Float32Array(c3); for (let i = 0; i < c3; i++) { const a = P[i * 3]! - c.x, b = P[i * 3 + 1]! - c.y, e = P[i * 3 + 2]! - c.z; sx[i] = (a * x.x + b * x.y + e * x.z + r) * k; sy[i] = (a * y.x + b * y.y + e * y.z + r) * k; sz[i] = a * d.x + b * d.y + e * d.z; }
      for (let t = 0; t < I.length; t += 3) {
        const a = I[t]!, b = I[t + 1]!, e = I[t + 2]!, x0 = sx[a]!, y0 = sy[a]!, x1 = sx[b]!, y1 = sy[b]!, x2 = sx[e]!, y2 = sy[e]!, lx = Math.max(0, Math.ceil(Math.min(x0, x1, x2) - 0.5)), hx = Math.min(n - 1, Math.floor(Math.max(x0, x1, x2) - 0.5)), ly = Math.max(0, Math.ceil(Math.min(y0, y1, y2) - 0.5)), hy = Math.min(n - 1, Math.floor(Math.max(y0, y1, y2) - 0.5)); if (lx > hx || ly > hy) continue;
        const ar = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0); if (Math.abs(ar) < 1e-6) continue; const z0 = sz[a]!, z1 = sz[b]!, z2 = sz[e]!;
        for (let j = ly; j <= hy; j++) for (let i = lx; i <= hx; i++) { const px = i + 0.5, py = j + 0.5, u = ((px - x0) * (y2 - y0) - (x2 - x0) * (py - y0)) / ar, q = ((x1 - x0) * (py - y0) - (px - x0) * (y1 - y0)) / ar; if (u < 0 || q < 0 || u + q > 1) continue; const zz = z0 + u * (z1 - z0) + q * (z2 - z0), o = j * n + i; if (zz > buf[o]!) buf[o] = zz; }
        if (++w % 4000 === 0) yield;
      }
    }
    const moon = D < M, bias = moon ? fine * (1 + 1.7 * D) : coarse, wide = moon ? 2 + D : 1;
    for (let m = 0; m < all.length; m++) {
      const P = all[m]!.pos, N = all[m]!.nrm;
      for (let i = 0; i < P.length / 3; i++) {
        const f = N[i * 3]! * d.x + N[i * 3 + 1]! * d.y + N[i * 3 + 2]! * d.z; if (!moon && f <= 0.02) continue;
        const a = P[i * 3]! + N[i * 3]! * bias - c.x, b = P[i * 3 + 1]! + N[i * 3 + 1]! * bias - c.y, e = P[i * 3 + 2]! + N[i * 3 + 2]! * bias - c.z, px = Math.floor((a * x.x + b * x.y + e * x.z + r) * k), py = Math.floor((a * y.x + b * y.y + e * y.z + r) * k), z = a * d.x + b * d.y + e * d.z + bias; let s = 0, q = 0;
        for (let j = -wide; j <= wide; j++) for (let h = -wide; h <= wide; h++) { const X = px + h, Y = py + j; if (X < 0 || Y < 0 || X >= n || Y >= n) { s++; q++; continue; } q++; if (buf[Y * n + X]! <= z) s++; }
        if (moon) { if (lit[m]![i]! < 0 && (D === M - 1 || Math.hypot(px / n - 0.5, py / n - 0.5) < 0.47)) lit[m]![i] = s / q; } else { sky[m]![i]! += (s / q) * f; tot[m]![i]! += f; }
        if (++w % 6000 === 0) yield;
      }
    }
    yield;
  }
  return all.map((p, m) => { const n = p.pos.length / 3, o = new Float32Array(n * 2); for (let i = 0; i < n; i++) { o[i * 2] = lit[m]![i]! < 0 ? 1 : lit[m]![i]!; o[i * 2 + 1] = tot[m]![i]! > 0 ? sky[m]![i]! / tot[m]![i]! : 0.3; } return o; });
}

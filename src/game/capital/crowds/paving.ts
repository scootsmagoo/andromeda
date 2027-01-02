import * as THREE from 'three';
import { clamp } from '../../../core/math';
import { Rng, hash32 } from '../../../core/rng';
import type { ThingId } from '../../../render/capital/crowds-things';
import type { ClipId } from '../../../render/capital/crowds-bank';
import { partOf, wardAt, type WardId } from '../../../universe/capital';
import type { Kind } from '../../../universe/capital/crowds/plan';
import { walkWidth, type Block, type CityLayout } from '../../../universe/citylayout';
import type { CityLook } from '../../../universe/citylook';
import { whose } from '../../../universe/passers';
import type { PeopleId } from '../../../universe/peoples';
import { streetPlan, type Fit } from '../../../universe/streetplan';
import { inDoorway } from '../../../universe/capital/guide/doorway';
import { inClear } from '../../../universe/transit';

/**
 * Where there is to walk round one block: four pavements with lanes worn into them that go round the trees and the kiosks, some ways
 * across whatever is open in the middle, and the places where people stand about. Worked out once for a block, in slices, and kept while it is near.
 */
export const STEP = 1.5;
export interface Side { /** Along it, block metres, corners included. */ p0: number; p1: number; /** Ends of the building line. */ lo: number; hi: number; edge: number; /** Which way is out, and wide how. */ out: 1 | -1; w: number; /** The middle of the pavement every STEP metres, from the block's middle, planet axes. */ mid: Float32Array; along: THREE.Vector3; away: THREE.Vector3; /** How far out each lane is, every STEP. */ lanes: Float32Array[]; n: number; /** The line of the grid it lies on. */ line: number }
/** A way over open ground between two of a yard's corners. */
export interface Path { a: number; b: number; pts: Float32Array; n: number; len: number; dir: THREE.Vector3 }
/** Somewhere somebody stands. Block metres, and which way they look in them. */
export interface Stand { x: number; z: number; dx: number; dz: number; lift?: number; clip: ClipId; kind?: Kind; has1?: ThingId | null; has2?: ThingId | null; seed: number; small?: boolean; /** Goes with the one before: all or none. */ with?: boolean; /** In the rain, home. */ dry?: boolean; who: number; /** From the block's middle, planet axes. */ at: THREE.Vector3; face: THREE.Vector3 }
export interface Pave { key: number; o: Block; where: string | null; ward: WardId | null; look: CityLook; folk: PeopleId | null; mid: THREE.Vector3; eu: THREE.Vector3; ev: THREE.Vector3; up: THREE.Vector3; sides: Side[]; knots: THREE.Vector3[]; paths: Path[]; stands: Stand[]; area: number; yard: number; /** Nobody lives here, and nobody may ask why. */ shut: boolean; have: number; want: number; d: number; stood: number; wantStood: number; /** From the crowd's own middle, and which way each side runs there: written by flow.ts whenever that moves. */ off: THREE.Vector3; ang: number[]; /** Which of `stands` go together, in the order they fill, and how many of those are there. */ groups: [number, number, /** Side it is on, 4 for the middle. */ number, /** How full it has to be for them to be there, 0 to 1. */ number][]; /** How much of a side is to be seen from where the player is, 0 to 1, and how far it is filled; and the middle. */ sw: number[]; share: number; turn: number; /** Whether something stands on a side there: side, metres along, metres out. */ full(s: number, p: number, q: number): boolean }

const q3: [number, number, number] = [0, 0, 0], tp = new THREE.Vector3();
export function* pave(L: CityLayout, o: Block, height: (x: number, y: number, z: number) => number, solid: (p: THREE.Vector3) => boolean): Generator<void, Pave> {
  const where = partOf(L, o.face, o.cx, o.cy), ward = wardAt(L, o.face, o.cx, o.cy), look = L.look(o), folk = o.zone?.enclave ? o.zone.enclave.people : whose(L, o)?.people ?? null, R = L.R, [x0, x1, z0, z1] = o.lot, r = new Rng(hash32(o.key & 0x7fffffff, 0xc40d)); yield;
  const spot = (x: number, z: number, out: THREE.Vector3) => { L.at(o, x, z, q3); return out.set(...q3).multiplyScalar(R + height(q3[0], q3[1], q3[2])); };
  const mid = spot(0, 0, new THREE.Vector3()).clone(), up = mid.clone().normalize(), eu = new THREE.Vector3(...o.eu), ev = new THREE.Vector3(...o.ev), rel = (x: number, z: number) => spot(x, z, tp).sub(mid).clone();
  const P: Pave = { key: o.key, o, where, ward, look, folk, mid, eu, ev, up, sides: [], knots: [], paths: [], stands: [], area: 0, yard: 0, shut: o.plot?.def.id === 'reserve', have: 0, want: 0, d: 0, stood: 0, wantStood: 0, off: new THREE.Vector3(), ang: [0, 0, 0, 0], groups: [], sw: [1, 1, 1, 1, 1], share: 0, turn: 0, full: () => false };
  const fits = streetPlan(o, look, L.style).filter((f) => (f.y ?? 0) < 2.4); yield; const ww = [walkWidth(o.cx), walkWidth(o.cx + 1), walkWidth(o.cy), walkWidth(o.cy + 1)] as const;
  const hard = fits.filter((f) => f.t > 0.25 || f.k === 'tree').map((f) => ({ x: f.x, z: f.z, r: f.k === 'tree' ? 0.55 : 0, c: Math.cos(f.a), s: Math.sin(f.a), hx: f.hx, hz: f.hz, R: Math.hypot(f.hx, f.hz) }));
  /** Whether a body at (x, z) would be in something. */
  const hits = (x: number, z: number, m = 0.32) => { for (const h of hard) { const dx = x - h.x, dz = z - h.z; if (dx * dx + dz * dz > (h.R + m + 0.6) ** 2) continue; if (h.r) { if (dx * dx + dz * dz < (h.r + m) ** 2) return true; continue; } const u = h.c * dx + h.s * dz, v = -h.s * dx + h.c * dz; if (Math.abs(u) < h.hx + m && Math.abs(v) < h.hz + m) return true; } return inClear(o.clear, x, z, 0.4); };
  const sideXZ = (s: number, p: number, q: number): [number, number] => (s === 0 ? [x0 - q, p] : s === 1 ? [x1 + q, p] : s === 2 ? [p, z0 - q] : [p, z1 + q]);
  P.full = (s, p, q) => hits(...sideXZ(s, p, q), 0.25);
  // ---- People who are not going anywhere. First, so that those who are can go round them.
  const add = (x: number, z: number, dx: number, dz: number, clip: ClipId, o2: Partial<Stand> = {}) => { if (inDoorway(o, x, z, 0.5)) return; const l = Math.hypot(dx, dz) || 1; P.stands.push({ x, z, dx: dx / l, dz: dz / l, clip, seed: r.seed(), who: -1, at: rel(x, z), face: new THREE.Vector3(), ...o2 }); };
  const taken: { x: number; z: number; r: number }[] = [], free = (x: number, z: number, rr: number) => !hits(x, z, 0.3) && taken.every((t) => (t.x - x) ** 2 + (t.z - z) ** 2 > (t.r + rr) ** 2);
  for (const f of fits) { const dx = -Math.sin(f.a), dz = Math.cos(f.a); if (f.k === 'bench') { const n = r.weighted([[0, 1], [1, 2], [2, 4]] as const); for (let j = 0; j < n; j++) { const u = n === 1 ? r.range(-0.4, 0.4) : j ? 0.42 : -0.42; add(f.x + dz * u + dx * 0.12, f.z - dx * u + dz * 0.12, dx + (n > 1 ? (j ? -dz : dz) * 0.25 : 0), dz + (n > 1 ? (j ? dx : -dx) * 0.25 : 0), n > 1 && j === 0 ? 'chairtalk' : 'chair', { dry: true, with: j > 0 }); } } else if ((f.k === 'stall' || f.k === 'cart' || f.k === 'kiosk') && r.chance(0.85)) { const n = r.int(2, 6); for (let j = 0; j < n; j++) add(f.x + dx * (1.6 + j * 0.8) + dz * r.range(-0.2, 0.2), f.z + dz * (1.6 + j * 0.8) - dx * r.range(-0.2, 0.2), -dx, -dz, r.pick(['stand', 'folded', 'read', 'stand2', 'behind'] as ClipId[]), { has2: j % 3 === 1 ? 'shopping' : undefined }); } }
  for (let s = 0; s < 4; s++) {
    const w = ww[s]!, along = s < 2, a = along ? z0 : x0, b = along ? z1 : x1, D = (p: number, q: number): [number, number] => (s === 0 ? [-q, p] : s === 1 ? [q, p] : s === 2 ? [p, -q] : [p, q]), n = Math.round((b - a) / 5.4);
    for (let i = 0; i < n; i++) {
      const p = a + 2 + ((i + r.range(0.1, 0.9)) / n) * (b - a - 4), out = r.chance(0.55), what = r.weighted([['knot', 5], ['alone', 4], ['window', 2.6], ['steps', 1.4], ['queue', 0.8], ['vendor', w > 4 ? 0.9 : 0.4], ['sweep', 0.5], ['music', w > 4 ? 0.35 : 0.1], ['board', 0.3]] as const);
      const put = (q: number, rr: number, pp = p) => { const [x, z] = sideXZ(s, pp, q); if (!free(x, z, rr)) return null; taken.push({ x, z, r: rr }); return [x, z] as const; };
      if (what === 'knot') { const m = r.weighted([[2, 5], [3, 3], [4, w > 4 ? 2 : 0]] as const), c = put(out ? w - 0.95 : 0.95, 0.85); if (!c) continue; const a0 = r.range(0, 6.28), rr = 0.38 + m * 0.11; for (let j = 0; j < m; j++) { const t = a0 + (j / m) * 6.283 + r.range(-0.2, 0.2); add(c[0] + Math.cos(t) * rr, c[1] + Math.sin(t) * rr, -Math.cos(t), -Math.sin(t), r.pick(['talk', 'talk2', 'folded', 'stand'] as ClipId[]), { with: j > 0, small: j > 1 && r.chance(0.3) }); } }
      else if (what === 'alone') { const c = put(out ? w - 0.5 : 0.35, 0.4); if (!c) continue; const [dx, dz] = D(r.range(-0.7, 0.7), out && r.chance(0.4) ? -1 : 1), k = r.pick(['phone', 'phone', 'read', 'folded', 'behind', 'stand2'] as ClipId[]); add(c[0], c[1], dx, dz, k, { has2: k === 'phone' ? 'slate' : k === 'read' ? (r.chance(0.5) ? 'paper' : 'slate') : undefined }); }
      else if (what === 'window') { const m = r.int(1, 3); for (let j = 0; j < m; j++) { const c = put(0.55, 0.3, p + j * 0.75); if (!c) break; const [dx, dz] = D(r.range(-0.3, 0.3), -1); add(c[0], c[1], dx, dz, r.pick(['behind', 'stand', 'folded', 'stand2'] as ClipId[]), { small: j === 1 && r.chance(0.35), has2: r.chance(0.4) ? 'bag' : undefined, with: j > 0 }); } }
      else if (what === 'steps') { const m = r.int(1, 3); for (let j = 0; j < m; j++) { const c = put(0.3, 0.35, p + j * 0.8); if (!c) break; const [dx, dz] = D(r.range(-0.2, 0.2), 1); add(c[0], c[1], dx, dz, r.chance(0.12) ? 'sleep' : 'ground', { dry: true, with: j > 0 }); } }
      else if (what === 'queue') { const m = r.int(4, 9), q = r.chance(0.5) ? 1 : -1; for (let j = 0; j < m; j++) { const c = put(0.7 + r.range(-0.1, 0.1), 0.3, p + j * 0.78 * q); if (!c) break; const [dx, dz] = D(-q, r.range(-0.2, 0.2)); add(c[0], c[1], dx, dz, r.pick(['stand', 'folded', 'read', 'stand2', 'behind'] as ClipId[]), { with: j > 0, has2: r.chance(0.3) ? 'bag' : undefined }); } }
      else if (what === 'vendor') { const c = put(w * 0.5, 0.75); if (!c) continue; const [dx, dz] = D(r.chance(0.5) ? 1 : -1, r.range(-0.3, 0.3)); add(c[0], c[1], dx, dz, 'tray', { kind: 'vendor', has2: 'tray' }); }
      else if (what === 'sweep') { const c = put(w - 0.8, 0.6); if (c) { const [dx, dz] = D(1, -0.6); add(c[0], c[1], dx, dz, 'sweep', { kind: 'sweeper', has2: 'broom', dry: true }); } }
      else if (what === 'music') { const c = put(0.6, 0.6); if (!c) continue; const [dx, dz] = D(0, 1); add(c[0], c[1], dx, dz, 'strum', { kind: 'student', has2: 'lute', dry: true }); const m = r.int(2, 5); for (let j = 0; j < m; j++) { const t = ((j + 0.5) / m - 0.5) * 2, [ex, ez] = D(Math.sin(t) * 2.1, Math.cos(t) * 2.1); if (!free(c[0] + ex, c[1] + ez, 0.3)) continue; taken.push({ x: c[0] + ex, z: c[1] + ez, r: 0.3 }); add(c[0] + ex, c[1] + ez, -ex, -ez, r.pick(['folded', 'behind', 'stand'] as ClipId[]), { with: true, dry: true }); } }
      else { const c = put(w - 0.9, 0.5); if (c) { const [dx, dz] = D(r.chance(0.5) ? 1 : -1, 0); add(c[0], c[1], dx, dz, 'stand2', { kind: 'worker', has2: 'board', dry: true }); } }
    }
    yield;
  }
  // ---- The lanes.
  for (let s = 0; s < 4; s++) {
    const w = ww[s]!, along = s < 2, lo = along ? z0 : x0, hi = along ? z1 : x1, p0 = lo - ww[along ? 2 : 0]!, p1 = hi + ww[along ? 3 : 1]!, n = Math.ceil((p1 - p0) / STEP) + 1, pts = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { const [x, z] = sideXZ(s, p0 + i * STEP, w / 2); spot(x, z, tp).sub(mid).toArray(pts, i * 3); } yield;
    const S: Side = { p0, p1, lo, hi, edge: [x0, x1, z0, z1][s]!, out: s & 1 ? 1 : -1, w, mid: pts, along: along ? ev : eu, away: (along ? eu : ev).clone().multiplyScalar(s & 1 ? 1 : -1), lanes: [], n, line: (along ? o.cx : o.cy) + (s & 1) }, k = w > 6 ? 7 : w > 4 ? 6 : 4;
    const near = taken.filter((t) => { const q = s === 0 ? x0 - t.x : s === 1 ? t.x - x1 : s === 2 ? z0 - t.z : t.z - z1; return q > -0.5 && q < w + 0.5; });
    for (let t = 0; t < k; t++) {
      const lane = new Float32Array(n), base = 0.45 + ((t + 0.5) / k) * (w - 0.75); let was = base;
      for (let i = 0; i < n; i++) { const p = p0 + i * STEP; let best = base, cost = 1e9; for (let c = 0; c <= 14; c++) { const q = clamp(base + (c & 1 ? -1 : 1) * ((c + 1) >> 1) * 0.42, 0.35, w - 0.2), e = Math.abs(q - base) + Math.abs(q - was) * 0.6; if (e >= cost) continue; const [x, z] = sideXZ(s, p, q); if (hits(x, z) || (p > lo && p < hi && near.some((u) => (u.x - x) ** 2 + (u.z - z) ** 2 < (u.r + 0.2) ** 2))) continue; cost = e; best = q; } lane[i] = was = best; }
      // Nobody turns on a sixpence.
      const soft = new Float32Array(n); for (let i = 0; i < n; i++) soft[i] = (lane[Math.max(0, i - 1)]! + lane[i]! * 2 + lane[Math.min(n - 1, i + 1)]!) / 4; S.lanes.push(soft); if (t & 1) yield;
    }
    P.sides.push(S); P.area += (hi - lo) * w;
  }
  // ---- Over the open ground, where there is any: corners of it that can be walked to and from, and the ways between them.
  const open = (x: number, z: number, m = 0.9) => { if (hits(x, z, 0.5)) return false; for (const [a, b] of [[0, 0], [m, 0], [-m, 0], [0, m], [0, -m]] as const) { L.at(o, x + a, z + b, q3); if (L.roof(...q3) > -Infinity) return false; } return true; };
  const deep = o.plot ? (ward === 'garrison' || ward === 'motor' || ward === 'launch' ? 0 : 24) : 1e9, inside = (x: number, z: number) => Math.min(x - x0, x1 - x, z - z0, z1 - z) < deep;
  if (deep && o.kind !== 'port' && o.kind !== 'quarter' && !P.shut) {
    const knots: [number, number][] = []; let tries = 0, got = 0; for (; tries < 60; tries++) { const x = r.range(x0 + 2, x1 - 2), z = r.range(z0 + 2, z1 - 2); if (tries % 6 === 5) yield; if (!inside(x, z) || !open(x, z)) continue; got++; if (knots.length < 14 && knots.every((k) => Math.hypot(k[0] - x, k[1] - z) > 9) && !solid(spot(x, z, tp))) knots.push([x, z]); }
    const way = new Map<number, number>(); for (let i = 0; i < knots.length; i++) for (let j = i + 1; j < knots.length; j++) {
      const [ax, az] = knots[i]!, [bx, bz] = knots[j]!, d = Math.hypot(bx - ax, bz - az); if (d > 70 || (way.get(i) ?? 0) > 3 || (way.get(j) ?? 0) > 3) continue; const m = Math.ceil(d / STEP); let clear = true; for (let c = 1; c < m && clear; c++) { const x = ax + ((bx - ax) * c) / m, z = az + ((bz - az) * c) / m; clear = open(x, z, 0.6) && !(c % 2 === 0 && solid(spot(x, z, tp))); } if ((i * 3 + j) % 4 === 0) yield; if (!clear) continue;
      const n = m + 1, pts = new Float32Array(n * 3); for (let c = 0; c < n; c++) rel(ax + ((bx - ax) * c) / m, az + ((bz - az) * c) / m).toArray(pts, c * 3); way.set(i, (way.get(i) ?? 0) + 1); way.set(j, (way.get(j) ?? 0) + 1); P.paths.push({ a: i, b: j, pts, n, len: d, dir: eu.clone().multiplyScalar((bx - ax) / d).addScaledVector(ev, (bz - az) / d) });
    }
    P.knots = knots.map((k) => rel(...k)); P.yard = ((x1 - x0) * (z1 - z0) * got) / Math.max(1, tries);
    // And those who are only standing in it.
    for (let i = 0, n = Math.round(Math.min(5000, P.yard) / 90); i < n; i++) { const x = r.range(x0 + 2, x1 - 2), z = r.range(z0 + 2, z1 - 2); if (i % 5 === 4) yield; if (!inside(x, z) || !free(x, z, 0.9) || !open(x, z, 1.1) || solid(spot(x, z, tp))) continue; taken.push({ x, z, r: 0.9 }); const m = r.int(1, 4), a0 = r.range(0, 6.28), sit = o.lawn && r.chance(0.4); for (let j = 0; j < m; j++) { const t = a0 + (j / m) * 6.283, rr = m === 1 ? 0 : (0.38 + m * 0.11) * (sit ? 1.6 : 1); add(x + Math.cos(t) * rr, z + Math.sin(t) * rr, m === 1 ? Math.cos(t) : -Math.cos(t), m === 1 ? Math.sin(t) : -Math.sin(t), sit ? 'ground' : r.pick(['talk', 'talk2', 'folded', 'behind', 'stand2'] as ClipId[]), { with: j > 0, dry: sit, small: j > 1 && r.chance(0.35) }); } }
  }
P.stands.forEach((s, i) => { if (s.with && P.groups.length) { P.groups[P.groups.length - 1]![1]++; return; } const k = s.x < x0 ? 0 : s.x > x1 ? 1 : s.z < z0 ? 2 : s.z > z1 ? 3 : 4; P.groups.push([i, 1, k, r.next()]); });
  for (const s of P.stands) s.face.copy(eu).multiplyScalar(s.dx).addScaledVector(ev, s.dz);
  return P;
}
/** Middle of the pavement `p` along a side, `q` out from the houses, from the block's middle. */
export function onSide(S: Side, p: number, q: number, out: { x: number; y: number; z: number }) { const f = clamp((p - S.p0) / STEP, 0, S.n - 1.001), i = Math.floor(f), t = f - i, M = S.mid, a = i * 3, k = q - S.w / 2, e = p < S.p0 ? p - S.p0 : p > S.p1 ? p - S.p1 : 0; out.x = M[a]! + (M[a + 3]! - M[a]!) * t + S.away.x * k + S.along.x * e; out.y = M[a + 1]! + (M[a + 4]! - M[a + 1]!) * t + S.away.y * k + S.along.y * e; out.z = M[a + 2]! + (M[a + 5]! - M[a + 2]!) * t + S.away.z * k + S.along.z * e; }
export function laneAt(S: Side, t: number, p: number) { const L = S.lanes[t % S.lanes.length]!, f = clamp((p - S.p0) / STEP, 0, S.n - 1.001), i = Math.floor(f); return L[i]! + (L[i + 1]! - L[i]!) * (f - i); }
export type { Fit };

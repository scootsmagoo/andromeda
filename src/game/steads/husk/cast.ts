import * as THREE from 'three';
import { TAU, clamp, damp, type Rgb } from '../../../core/math';
import { ACT, Crowd, type Walkers } from '../../../render/crowd';
import { K, type Kit } from '../../../render/stationkit';
import type { HuskDeck } from '../../../render/steads/husk-deck';
import type { HuskPlan } from '../../../universe/husk';

type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), a = V(), b = V();
export type Pose = 'stand' | 'chair' | 'floor' | 'lie' | 'work' | 'wave';
export interface Body { /** Seconds of getting nowhere. Past a second and a half, politeness stops. */ stuck?: number; pos: V3; /** Way they face: (sin a, cos a). */ a: number; pose: Pose; seed: number; cast: number; cloth: Rgb; trim: Rgb; name: string; title: string; curious: boolean; speed: number; path: { x: number; z: number }[]; pace: number; there: (() => void) | null; hidden: boolean; lift: number }

/** The way from one spot to another by the passages, door to door. */
export function wayTo(H: HuskPlan, D: HuskDeck, fx: number, fz: number, tx: number, tz: number, pass: (id: string) => boolean = () => true): { x: number; z: number }[] | null {
  const A = D.roomAt(fx, fz), B = D.roomAt(tx, tz); if (!B) return null; const L0 = A ? null : D.linkAt(fx, fz); if (!A && !L0) return null; if (A === B) return [{ x: tx, z: tz }];
  const from = new Map<string, { l: (typeof H.links)[number]; r: string } | null>(), q: string[] = A ? [A.id] : [L0!.a, L0!.b]; for (const r of q) from.set(r, null);
  while (q.length) { const r = q.shift()!; if (r === B.id) break; for (const l of H.links) { if ((l.a !== r && l.b !== r) || !pass(l.id)) continue; const o = l.a === r ? l.b : l.a; if (!from.has(o)) { from.set(o, { l, r }); q.push(o); } } }
  if (!from.has(B.id)) return null; const out: { x: number; z: number }[] = [{ x: tx, z: tz }]; let r = B.id; for (;;) { const s = from.get(r); if (!s) break; const X = s.l.axis === 'x', near = H.rooms.find((o) => o.id === r)!, far = X ? Math.abs(s.l.e0 - near.x) < Math.abs(s.l.e1 - near.x) : Math.abs(s.l.e0 - near.z) < Math.abs(s.l.e1 - near.z), e = [far ? s.l.e0 - 0.4 : s.l.e1 + 0.4, far ? s.l.e1 + 0.4 : s.l.e0 - 0.4]; for (const t of e) out.push(X ? { x: t, z: s.l.c } : { x: s.l.c, z: t }); r = s.r; }
  out.push({ x: fx, z: fz }); out.reverse(); const way: { x: number; z: number }[] = []; for (let i = 1; i < out.length; i++) leg(D, out[i - 1]!, out[i]!, way); return way;
}
const GRID = 0.3;
/** From one point to the next round the furniture, if there is any in the way. */
function leg(D: HuskDeck, p: { x: number; z: number }, q: { x: number; z: number }, into: { x: number; z: number }[]) {
  const clear = (x0: number, z0: number, x1: number, z1: number) => { const n = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 0.2); for (let i = 1; i < n; i++) if (!D.free(x0 + ((x1 - x0) * i) / n, z0 + ((z1 - z0) * i) / n)) return false; return true; };
  if (clear(p.x, p.z, q.x, q.z)) { into.push(q); return; }
  const at = (v: number) => Math.round(v / GRID), key = (i: number, j: number) => (i + 2000) * 4096 + j + 2000, i0 = at(Math.min(p.x, q.x)) - 12, i1 = at(Math.max(p.x, q.x)) + 12, j0 = at(Math.min(p.z, q.z)) - 12, j1 = at(Math.max(p.z, q.z)) + 12, from = new Map<number, number>(), l: [number, number][] = [[at(p.x), at(p.z)]], end = [at(q.x), at(q.z)]; from.set(key(l[0]![0], l[0]![1]), -1); let best = 1e9, last = l[0]!;
  for (let h = 0; h < l.length; h++) { const c = l[h]!, d = Math.hypot(c[0] - end[0]!, c[1] - end[1]!); if (d < best) { best = d; last = c; if (d < 1) break; } for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) { const i = c[0] + a, j = c[1] + b, k = key(i, j); if (i < i0 || i > i1 || j < j0 || j > j1 || from.has(k) || !D.free(i * GRID, j * GRID)) continue; from.set(k, key(c[0], c[1])); l.push([i, j]); } }
  const cells: { x: number; z: number }[] = []; for (let k = key(last[0], last[1]); k !== -1; k = from.get(k)!) cells.unshift({ x: (Math.floor(k / 4096) - 2000) * GRID, z: ((k % 4096) - 2000) * GRID });
  let c = p; for (let i = 0; i < cells.length;) { let j = i; while (j + 1 < cells.length && j - i < 14 && clear(c.x, c.z, cells[j + 1]!.x, cells[j + 1]!.z)) j++; c = cells[j]!; into.push(c); i = j + 1; } into.push(q);
}

/** Whoever is in there and has legs. */
export class Cast {
  readonly list: Body[] = []; private crowd: Crowd | null = null; private w: Walkers | null = null; private t = 0;
  constructor(private deck: HuskDeck, private world: ConstructorParameters<typeof Crowd>[0]) {}
  add(o: Partial<Body> & { pos: V3; seed: number }): Body { const q: Body = { a: 0, pose: 'stand', cast: 1, cloth: [0.3, 0.28, 0.24], trim: [0.4, 0.2, 0.06], name: '', title: '', curious: true, speed: 0, path: [], pace: 1.25, there: null, hidden: false, lift: 0, ...o }; this.list.push(q); return q; }
  go(q: Body, x: number, z: number, there?: () => void, pass?: (id: string) => boolean): boolean { const p = wayTo(this.deck.H, this.deck, q.pos.x, q.pos.z, x, z, pass); if (!p) return false; q.path = p; q.pose = 'stand'; q.there = there ?? null; return true; }
  update(dt: number, feet: V3 | null, cam: V3) {
    this.t += dt; if (!this.list.length) return; const max = 12;
    if (!this.crowd) { this.crowd = new Crowd(this.world, this.world.self, this.deck.group, max); this.crowd.ambient.setRGB(0.012, 0.012, 0.014); this.w = { count: 0, pos: new Float32Array(max * 3), dir: new Float32Array(max * 3), up: new Float32Array(max * 3), speed: new Float32Array(max), seed: new Uint32Array(max), scale: new Float32Array(max).fill(1), uniform: new Float32Array(max * 3), trim: new Float32Array(max * 3), cast: new Uint8Array(max), act: new Float32Array(max * ACT), tumble: new Float32Array(max * 5) }; }
    const w = this.w!; let i = 0;
    for (const q of this.list) {
      q.speed = 0; if (q.path.length) { const g = q.path[0]!; a.set(g.x - q.pos.x, 0, g.z - q.pos.z); const d = a.length(); if (d < 0.25) { q.path.shift(); if (!q.path.length) { const f = q.there; q.there = null; f?.(); } } else { const s = Math.min(d, q.pace * dt); const bx = q.pos.x, bz = q.pos.z; q.pos.addScaledVector(a, s / d); if ((q.stuck ?? 0) < 1.5) this.deck.collide(q.pos, 0.24); q.stuck = Math.hypot(q.pos.x - bx, q.pos.z - bz) < s * 0.3 ? (q.stuck ?? 0) + dt : Math.max(0, (q.stuck ?? 0) - dt * 0.7); q.speed = q.pace; const to = Math.atan2(a.x, a.z); q.a += Math.atan2(Math.sin(to - q.a), Math.cos(to - q.a)) * damp(7, dt); } }
      else if (q.curious && feet && (q.pose === 'stand' || q.pose === 'wave') && q.pos.distanceTo(feet) < 6) { const to = Math.atan2(feet.x - q.pos.x, feet.z - q.pos.z); q.a += Math.atan2(Math.sin(to - q.a), Math.cos(to - q.a)) * damp(3, dt); }
      if (q.hidden || i >= max) continue; const o = i * 3, s = i * ACT, A = w.act!; w.pos[o] = q.pos.x; w.pos[o + 1] = q.pos.y + q.lift; w.pos[o + 2] = q.pos.z; w.dir[o] = Math.sin(q.a); w.dir[o + 1] = 0; w.dir[o + 2] = Math.cos(q.a); w.up[o + 1] = 1; w.speed[i] = q.speed; w.seed[i] = q.seed; w.cast![i] = q.cast; w.uniform!.set(q.cloth, o); w.trim!.set(q.trim, o); A.fill(0, s, s + ACT); w.tumble!.fill(0, i * 5, i * 5 + 5); const k = Math.sin(this.t * 3 + i) * 0.05;
      if (q.pose === 'chair') A[s + 8] = 3; else if (q.pose === 'floor') A[s + 8] = 2; else if (q.pose === 'work' && !q.path.length) { A[s] = 0.14 + k; A[s + 1] = 1.12; A[s + 2] = -0.42; A[s + 3] = 1; A[s + 4] = -0.12; A[s + 5] = 1.05; A[s + 6] = -0.4; A[s + 7] = 1; A[s + 9] = 0.1; } else if (q.pose === 'wave' && !q.path.length) { A[s] = 0.34 + Math.sin(this.t * 7) * 0.12; A[s + 1] = 1.92; A[s + 2] = -0.12; A[s + 3] = 1; } else if (q.pose === 'lie') w.tumble!.set([-Math.SQRT1_2 * Math.cos(q.a) * -1, 0, Math.SQRT1_2 * Math.sin(q.a) * -1, Math.SQRT1_2, -0.66], i * 5);
      i++;
    }
    w.count = i; this.crowd.update(dt, this.t, w, cam);
  }
  dispose() { this.crowd?.dispose(); }
}

// ---- Things that are not people

const STEEL: Rgb = [0.34, 0.35, 0.36], DK: Rgb = [0.05, 0.05, 0.055];
/** A watering machine, called Bucket, because that is most of it. */
export function drawBucket(k: Kit) {
  k.mat([0.3, 0.42, 0.4], K.metal, 2).at(0, 0.34, 0, () => k.lathe([[0, 0], [0.24, 0], [0.32, 0.5], [0.34, 0.5], [0.34, 0.55], [0.29, 0.55], [0.26, 0.46], [0, 0.46]], 24)); k.mat([0.03, 0.06, 0.08], K.glass).at(0, 0.82, 0, () => k.lathe([[0.27, 0], [0, 0]], 20));
  for (const s of [-1, 1]) { k.mat(DK, K.leaf).at(s * 0.3, 0.2, 0, () => k.at(0, -0.05, 0, () => k.lathe([[0, 0], [0.19, 0], [0.2, 0.03], [0.2, 0.08], [0.19, 0.11], [0, 0.11]], 18)), 0, 0, Math.PI / 2); k.mat(STEEL).rod([s * 0.3, 0.2, 0], [s * 0.22, 0.45, 0], 0.03, 6); } k.mat(STEEL).ball(0, 0.1, -0.28, 0.09, 10);
  k.rod([0, 0.8, -0.28], [0, 1.25, -0.2], 0.025, 6); k.mat([0.5, 0.42, 0.14], K.metal, 1).box(0, 1.2, -0.12, 0.34, 0.2, 0.22, 0.05); for (const s of [-1, 1]) k.glow([1, 0.8, 0.45], 6).ball(s * 0.08, 1.31, 0.0, 0.035, 10); k.mat([0.42, 0.34, 0.16], K.leaf).at(0, 1.4, -0.12, () => k.lathe([[0.3, 0], [0.29, 0.015], [0.15, 0.03], [0.13, 0.12], [0, 0.14]], 20));
  k.mat(STEEL).rod([0.28, 0.75, 0.1], [0.34, 1, 0.45], 0.022, 6); k.mat([0.5, 0.42, 0.14]).at(0.34, 0.98, 0.45, () => k.lathe([[0, 0], [0.07, 0.01], [0.03, 0.08], [0, 0.08]], 12), 0, 0.9);
}
/** One of the fitters: three legs, two hands, and a chair it has not decided about. */
export function drawFitter(k: Kit, chair: boolean) {
  k.mat([0.5, 0.33, 0.06], K.metal, 1).at(0, 1.05, 0, () => k.lathe([[0, -0.2], [0.2, -0.16], [0.28, 0], [0.2, 0.16], [0, 0.2]], 20)); k.glow([0.5, 0.85, 1], 6).at(0, 1.08, 0.25, () => k.lathe([[0.07, 0], [0, 0.03]], 14), 0, Math.PI / 2); for (let i = 0; i < 3; i++) { const g = (i / 3) * TAU + 0.5, c = Math.cos(g), s = Math.sin(g); k.mat(STEEL).rod([c * 0.2, 1, s * 0.2], [c * 0.5, 1.15, s * 0.5], 0.03, 7); k.rod([c * 0.5, 1.15, s * 0.5], [c * 0.58, 0.02, s * 0.58], 0.026, 7, 0.014); k.ball(c * 0.5, 1.15, s * 0.5, 0.05, 8); }
  for (const s of [-1, 1]) { k.mat(DK).rod([s * 0.2, 1.05, 0.15], [s * 0.3, 1.2, 0.5], 0.022, 6); k.mat(STEEL).ball(s * 0.3, 1.2, 0.5, 0.05, 8); } if (chair) k.at(0, 0.95, 0.72, () => { k.mat([0.55, 0.5, 0.42], K.leaf).box(0, 0.2, 0, 0.44, 0.05, 0.42, 0.02); k.box(0, 0.42, 0.2, 0.36, 0.34, 0.03, 0.01); k.mat([0.45, 0.3, 0.1]); for (const x of [-1, 1]) for (const z of [-1, 1]) k.rod([x * 0.18, 0.2, z * 0.18], [x * 0.18, -0.24, z * 0.18], 0.013, 5); }, 0, 0.3);
}
/** Her, left to right: a dress, a lot of hair, and a wheel. */
export function drawHer(k: Kit) {
  const n = 22; k.mat([0.42, 0.42, 0.4], K.leaf, 3); for (let j = 0; j < 7; j++) for (let i = 0; i < n; i++) { const P = (u: number, v: number): [number, number, number] => { const g = (u / n) * TAU, r = (0.13 + 0.3 * (1 - v) ** 1.3) * (1 + 0.13 * Math.sin(g * 7 + v * 3)), y = 0.12 + 1.35 * v + (v < 0.05 ? 0.06 * Math.sin(g * 5) : 0); return [Math.cos(g) * r, y, Math.sin(g) * r * 0.8]; }; k.quad(P(i + 1, j / 7), P(i, j / 7), P(i, (j + 1) / 7), P(i + 1, (j + 1) / 7)); }
  for (const s of [-1, 1]) { k.rod([s * 0.15, 1.4, 0], [s * 0.3, 1.05, 0.3], 0.05, 8, 0.035); k.mat([0.5, 0.45, 0.4], K.leaf).rod([s * 0.3, 1.05, 0.3], [s * 0.24, 1.12, 0.52], 0.02, 6, 0.008); k.mat([0.42, 0.42, 0.4], K.leaf, 3); } k.mat([0.5, 0.46, 0.42], K.leaf).ball(0, 1.62, 0.02, 0.12, 14, 0.15); k.mat([0.015, 0.014, 0.014], K.leaf); for (let i = 0; i < 30; i++) { const g = Math.PI + (i / 29 - 0.5) * 5.2, c = Math.sin(g), s = Math.cos(g); k.rod([c * 0.06, 1.78, s * 0.05], [c * 0.16, 1.55, s * 0.15], 0.022, 4); k.rod([c * 0.16, 1.55, s * 0.15], [c * 0.2, 1.05 + 0.15 * Math.sin(i * 3), s * 0.18], 0.022, 4, 0.006); } k.mat(STEEL).rod([0, 0.02, 0], [0, 0.4, 0], 0.03, 6); k.box(0, 0, 0, 0.4, 0.05, 0.12, 0.01);
}
/** What was in the ice: eleven metres of it, if it were ever straight. Follows its own nose. */
export class Beast {
  readonly pos = V(); readonly trail: V3[] = []; private seg: THREE.Mesh[] = []; private t = 0; private eyes; readonly lamp; speed = 0; /** Towards where. */ goal: V3 | null = null; private path: { x: number; z: number }[] = []; private think = 0; gone = false; alarm = 0; private heading = 0;
  constructor(private deck: HuskDeck, at: V3, readonly fierce: boolean) {
    this.pos.copy(at); for (let i = 0; i < 90; i++) this.trail.push(at.clone());
    const skin: Rgb = fierce ? [0.085, 0.07, 0.1] : [0.16, 0.24, 0.27], belly: Rgb = fierce ? [0.2, 0.09, 0.07] : [0.4, 0.45, 0.42], glow: Rgb = fierce ? [1, 0.32, 0.08] : [0.25, 0.85, 1];
    for (let i = 0; i < 15; i++) { const r = 0.42 * Math.sin(Math.min(1, (i + 2.4) / 5) * 1.57) * (1 - (i / 15) ** 2 * 0.8); this.seg.push(deck.draw((k) => { k.mat(skin, K.leaf, i).at(0, r * 0.9 + 0.1, 0, () => k.loft([-1, -0.7, -0.2, 0.3, 0.75, 1].map((v) => { const w = r * (1 - 0.55 * Math.abs(v) ** 2.4); return Array.from({ length: 16 }, (_, j) => { const g = (j / 16) * TAU; return [Math.cos(g) * w * 1.15, Math.sin(g) * w * 0.95 + (Math.sin(g) > 0.8 ? 0.05 : 0), v * 0.36] as [number, number, number]; }); })));
      k.mat(belly, K.leaf).at(0, 0.1 + r * 0.25, 0, () => k.ball(0, 0, 0, r * 0.75, 12, r * 0.3)); for (const s of [-1, 1]) { if (i % 2 === 0) { k.mat(skin, K.leaf); k.rod([s * r * 0.9, r * 0.9, 0], [s * (r + 0.34), r * 0.9 + 0.2, 0.06], 0.07, 7, 0.05); k.rod([s * (r + 0.34), r * 0.9 + 0.2, 0.06], [s * (r + 0.42), 0.02, 0.16], 0.05, 7, 0.02); } k.glow(glow, 3.2); k.ball(s * r * 1.02, r * 1.2 + 0.1, 0.1, 0.03 + 0.02 * (i % 2), 8); k.ball(s * r * 0.92, r * 1.45 + 0.1, -0.12, 0.02, 8); }
      if (!i) { k.mat(skin, K.leaf).at(0, 0.52, 0.42, () => k.ball(0, 0, 0, 0.3, 18, 0.22)); for (const s of [-1, 1]) { k.glow(glow, 8); k.ball(s * 0.17, 0.62, 0.6, 0.055, 12); k.ball(s * 0.24, 0.55, 0.5, 0.03, 10); k.mat(belly, K.leaf).rod([s * 0.1, 0.42, 0.66], [s * 0.26, 0.24, 0.86], 0.035, 6, 0.01); for (let j = 0; j < 3; j++) k.rod([s * 0.2, 0.7, 0.3], [s * (0.5 + j * 0.06), 0.85 - j * 0.2, 0.1 - j * 0.1], 0.02, 5, 0.006); } } })); }
    this.eyes = glow; this.lamp = deck.lampAt(at.x, 0.8, at.z, 5, glow, 0.5);
  }
  get near() { return this.seg; }
  set(x: number, z: number) { this.pos.set(x, 0, z); for (const q of this.trail) q.copy(this.pos); this.path = []; this.goal = null; }
  update(dt: number, pass: (id: string) => boolean, still: boolean) {
    this.t += dt; if (this.gone) { for (const m of this.seg) m.visible = false; this.lamp.p = 0; return; }
    if ((this.think -= dt) < 0 && this.goal) { this.think = 0.6; this.path = wayTo(this.deck.H, this.deck, this.pos.x, this.pos.z, this.goal.x, this.goal.z, pass) ?? []; }
    if (!still && this.path.length) { const g = this.path[0]!; a.set(g.x - this.pos.x, 0, g.z - this.pos.z); const d = a.length(); if (d < 0.35) this.path.shift(); else { a.multiplyScalar(Math.min(d, this.speed * dt) / d); this.pos.add(a); this.deck.collide(this.pos, 0.4); const h = Math.atan2(a.x, a.z); this.heading += Math.atan2(Math.sin(h - this.heading), Math.cos(h - this.heading)) * damp(6, dt); if (this.trail[0]!.distanceTo(this.pos) > 0.11) { const l = this.trail.pop()!; l.copy(this.pos); this.trail.unshift(l); } } }
    const S = this.seg; for (let i = 0; i < S.length; i++) { const q = this.trail[Math.min(89, i * 5)]!, p = this.trail[Math.max(0, i * 5 - 3)]!, n = this.trail[Math.min(89, i * 5 + 3)]!; S[i]!.position.set(q.x, 0.03 * Math.sin(this.t * 2.2 - i * 0.7), q.z); if (!i) S[i]!.rotation.y = this.heading; else if (p.distanceTo(n) > 0.05) S[i]!.rotation.y = Math.atan2(p.x - n.x, p.z - n.z); S[i]!.visible = i === 0 || q.distanceTo(this.trail[Math.max(0, i * 5 - 5)]!) > 0.02 || i < 3; }
    b.copy(this.pos); this.lamp.x = b.x; this.lamp.z = b.z; this.lamp.p = (0.5 + 0.25 * Math.sin(this.t * 1.7)) * (1 + this.alarm * 3); this.alarm = clamp(this.alarm - dt, 0, 3); this.lamp.c = this.eyes;
  }
  /** Turned to look at somebody. */ stare(p: V3, dt: number) { const h = Math.atan2(p.x - this.pos.x, p.z - this.pos.z); this.heading += Math.atan2(Math.sin(h - this.heading), Math.cos(h - this.heading)) * damp(2, dt); }
}

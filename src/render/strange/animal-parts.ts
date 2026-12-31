import * as THREE from 'three';
import { TAU, lerp, smoothstep, type Rgb } from '../../core/math';
import { Rng } from '../../core/rng';
import { BAY, type Blocks, FOOT, HEART, RIB0, RIBS, midX, midY, spot, wall, wide } from '../../game/strange/animal/plan';
import { Organ } from './animal-flesh';

/** What grows in there: bones, the nerve down the middle, the wood that breathes, the heart, and whatever it thinks with. */
type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const mid = (s: number, o = V()) => o.set(midX(s), midY(s), s);
const bow = (a: V3, b: V3, c: V3, d: V3, n: number) => new THREE.CubicBezierCurve3(a, b, c, d).getPoints(n);
const IVORY: Rgb = [0.78, 0.72, 0.6], GOLD: Rgb = [1, 0.66, 0.28], ICE: Rgb = [0.4, 0.75, 1], ROSE: Rgb = [1, 0.5, 0.5];

/** The nerve everything is lit by, from the lamp at the back of the mouth to the lantern room, with stays to hold it. */
export function drawNerve(): Organ {
  const g = new Organ(), cord = (a: number, b: number, r: number, col: Rgb, glow: number, w = 0) => { const p: V3[] = []; for (let s = a; s <= b; s += 4) p.push(mid(s).add(V(Math.sin(s * 0.13 + w) * (w ? 1.5 : 0.35), Math.cos(s * 0.11 + w * 2) * (w ? 1.5 : 0.35), 0))); g.as('nerve', col, glow, w * 0.21).tube(p, (k) => r * (0.8 + 0.3 * Math.sin(k * 90 + w)), 7); };
  for (const [a, b, col, r, glow] of [[118, 356, GOLD, 0.62, 4.6], [352, 662, ICE, 0.5, 2.9], [658, 912, ROSE, 0.6, 3.4], [908, HEART - 25, [1, 0.3, 0.12], 0.7, 3.6], [HEART + 25, 1120, [1, 0.28, 0.16], 0.7, 3.2], [1116, 1186, [0.55, 0.45, 1], 0.5, 2.4]] as [number, number, Rgb, number, number][]) { cord(a, b, r, col, glow); for (const w of [1, 2.4, 4]) cord(a, b, r * 0.24, col, glow * 0.45, w); }
  // The lamp at the back of the mouth, hung from the roof.
  const c = mid(116); g.as('nerve', GOLD, 5.2, 0.4).ball(c.clone().add(V(0, -3, 0)), 4.2, 0, 18, 12, (d) => 1 + 0.18 * Math.cos(Math.atan2(d.z, d.x) * 6) * (1 - d.y * d.y) + Math.max(0, d.y) * 0.5); g.as('bark', [0.6, 0.28, 0.26]); g.tube(bow(c.clone().add(V(0, 0, 0)), c.clone().add(V(0, 12, 0)), c.clone().add(V(0, 26, 4)), spot(124, Math.PI / 2, -1, V()), 14), (k) => lerp(3.4, 7, k * k), 10);
  const r = new Rng(5); for (let s = 180; s < 1240; s += 31) { if (s > 640 && s < 690 || s > 890 && s < 930 || s > 975 && s < 1050) continue; const n = 3; for (let i = 0; i < n; i++) { const a = r.range(0, TAU), e = spot(s + r.range(-9, 9), a, -0.5, V()), m = mid(s); g.as('bark', [0.42, 0.24, 0.26]).tube(bow(m, m.clone().lerp(e, 0.3).add(V(0, 0, r.range(-3, 3))), m.clone().lerp(e, 0.7), e, 9), (k) => 0.07 + 0.5 * k ** 5, 5); } }
  return g;
}

/** Baleen across the way in, seen from behind, with the light coming through it; and what stands about in the wet. */
export function drawMouth(solid: Blocks): Organ {
  const g = new Organ(), r = new Rng(31);
  for (let i = 0; i < 76; i++) { const a = (i / 76) * TAU + 0.02, up = Math.sin(a), s = -41 + 5 * Math.sin(i * 1.9), R = wall(s, a), hang = up > -0.2 ? lerp(12, 31, smoothstep(-0.2, 0.9, up)) : 7 + 3 * Math.sin(i * 2.7); if (up < -0.93) continue; const p = [0, 0.25, 0.5, 0.75, 1].map((k) => { const e = R + 0.8 - hang * k; return V(midX(s) + Math.cos(a) * e, midY(s) + Math.sin(a) * e - k * k * 5 * (up > 0 ? 1 : 0), s - 6 * k * k); }); g.as('bone', [0.55, 0.45, 0.36]).tube(p, (k) => 1.35 * (1 - k) ** 0.6 + 0.12, 5, (k) => k * k * 0.7); }
  // Teats of the tongue, with a light in some. They mark the way in.
  for (let i = 0; i < 70; i++) { const s = r.range(-18, 108), side = i % 2 ? 1 : -1, a = FOOT + side * r.range(0.13, 0.36), h = r.range(0.8, 2.6), q = spot(s, a, -0.3, V()), t = spot(s + r.range(-0.6, 0.6), a, h, V()), lit = i % 5 === 0; g.as('bark', [0.7, 0.36, 0.38]).tube(bow(q, q.clone().lerp(t, 0.4), q.clone().lerp(t, 0.8), t, 6), (k) => 0.42 * (1 - k * 0.55), 7, (k) => k * 0.12); g.as(lit ? 'nerve' : 'sac', lit ? [0.4, 0.85, 1] : [0.85, 0.45, 0.45], lit ? 3 : 0.3, r.next()).ball(t, lit ? 0.34 : 0.42, 0.12, 8, 6); if (h > 1.4) solid.add({ s, a, w: 0.4, l: 0.4, lo: 0, hi: h, yaw: 0, r: 0.35 }); }
  // Weed and coral under water all the way round, for whoever swims; and overhead for whoever looks up.
  for (let i = 0; i < 150; i++) { const s = r.range(-22, 108), a = FOOT + r.range(0.62, TAU - 0.62), n = r.int(3, 6), c: Rgb = r.pick([[0.2, 0.5, 0.42], [0.6, 0.25, 0.4], [0.75, 0.5, 0.25]]); for (let k = 0; k < n; k++) { const q = spot(s + r.range(-1.6, 1.6), a + r.range(-0.03, 0.03), -0.2, V()), h = r.range(1.2, 4.4), t = spot(q.z + r.range(-1, 1), a + r.range(-0.03, 0.03), h, V()); g.as('hair', c, r.chance(0.25) ? 1.6 : 0.2, r.next()).tube([q, q.clone().lerp(t, 0.35), q.clone().lerp(t, 0.7), t], (e) => 0.16 * (1 - e) + 0.03, 4, (e) => e * e * 0.7); } }
  return g;
}

/** Ribs, sprung from the ground to a ring overhead and vaulted between, the same whichever way up one is. */
export function* drawRibs(solid: Blocks): Generator<void, Organ> {
  const g = new Organ(), N = 10, r = new Rng(77), pt = (s: number, a: number, h: number) => spot(s, a, h, V());
  for (let i = 0; i < RIBS; i++) {
    const s = RIB0 + i * BAY, H = 15 + 1.5 * Math.sin(i * 1.3); const ring: V3[] = []; for (let k = 0; k <= 72; k++) { const a = (k / 72) * TAU, w = ((k / 72) * N) % 1, arch = Math.abs(w - 0.5) * 2; const R = wide(s) - H + 2.4 * arch * arch; ring.push(V(midX(s) + Math.cos(a) * R, midY(s) + Math.sin(a) * R, s)); }
    g.as('bone', IVORY).tube(ring, () => 0.62, 7);
    for (let k = 0; k < N; k++) { const a = (k / N) * TAU, x = TAU / N; g.as('bone', [IVORY[0] * r.range(0.86, 1.05), IVORY[1] * r.range(0.86, 1.02), IVORY[2] * r.range(0.84, 1)]);
      g.tube([pt(s, a, -0.7), pt(s, a, 1), pt(s, a, 3), pt(s, a, 6), pt(s, a, 9.5), pt(s, a, H - 2)], (e) => 1.35 - 1.05 * Math.sin(Math.min(1, e * 1.35) * Math.PI) * 0.45 + 0.5 * smoothstep(0.75, 1, e) + 0.7 * Math.exp(-e * 14), 9); solid.add({ s, a, w: 1.3, l: 1.3, lo: 0, hi: H - 2, yaw: 0, r: 1.25 });
      for (const m of [1, -1]) g.tube(bow(pt(s, a, 6), pt(s, a + m * x * 0.1, 11), pt(s, a + m * x * 0.28, H - 1.6), pt(s, a + m * x * 0.5, H - 0.4), 9), (e) => 0.62 - 0.22 * e, 6);
      // Along to the next one, over the windows.
      if (i < RIBS - 1) { for (const m of [1, -1]) g.tube(bow(pt(s, a, 8), pt(s + 4, a + m * x * 0.12, 12.5), pt(s + BAY / 2, a + m * x * 0.3, H + 0.6), pt(s + BAY / 2, a + m * x * 0.5, H + 1), 9), (e) => 0.4 - 0.14 * e, 5); for (const m of [1, -1]) g.tube(bow(pt(s + BAY, a, 8), pt(s + BAY - 4, a + m * x * 0.12, 12.5), pt(s + BAY / 2, a + m * x * 0.3, H + 0.6), pt(s + BAY / 2, a + m * x * 0.5, H + 1), 9), (e) => 0.4 - 0.14 * e, 5); }
    }
    yield;
  }
  return g;
}

export interface Tree { s: number; a: number; h: number; r: number }
/** The wood: pipes that branch, with little bags on the ends that fill and empty. Air for a mile of animal comes through here. */
export function* drawLungs(solid: Blocks, biters: readonly { s: number; a: number }[]): Generator<void, { g: Organ; hair: Organ; trees: Tree[] }> {
  const g = new Organ(), hair = new Organ(), r = new Rng(0x1a9), trees: Tree[] = [];
  const free = (s: number, a: number, d: number) => Math.abs(Math.atan2(Math.sin(a - FOOT), Math.cos(a - FOOT))) * wide(s) > 3.4 && trees.every((t) => Math.hypot(t.s - s, Math.atan2(Math.sin(t.a - a), Math.cos(t.a - a)) * wide(s)) > d);
  for (const b of biters) trees.push({ s: b.s, a: b.a, h: 21, r: 1.5 });
  for (let k = 0; k < 900 && trees.length < 84; k++) { const s = r.range(690, 886), a = r.range(0, TAU), h = r.range(12, 25) * (wide(s) > 50 ? 1 : 0.65); if (free(s, a, 12.5)) trees.push({ s, a, h, r: h * 0.062 }); }
  let n = 0; for (const t of trees) {
    const ill = n < biters.length, base = spot(t.s, t.a, -0.8, V()), up = V(midX(t.s) - base.x, midY(t.s) - base.y, 0).normalize(), side = V(-up.y, up.x, 0), lean = r.range(-0.12, 0.12), lz = r.range(-0.12, 0.12), bark: Rgb = [lerp(0.5, 0.66, r.next()), lerp(0.22, 0.32, r.next()), lerp(0.28, 0.34, r.next())];
    const at = (h: number, x: number, z: number) => base.clone().addScaledVector(up, h).addScaledVector(side, x + lean * h).add(V(0, 0, z + lz * h)), crown = t.h * 0.42; g.as('bark', bark, 0, r.next()); g.tube([at(0, 0, 0), at(1.2, 0, 0), at(t.h * 0.2, 0.2, 0), at(t.h * 0.36, 0, 0.2), at(crown + 1, 0, 0)], (e) => t.r * (1 - 0.42 * e + 0.8 * Math.exp(-e * 12)), 9);
    solid.add({ s: t.s, a: t.a, w: t.r, l: t.r, lo: 0, hi: crown, yaw: 0, r: t.r });
    const arms = r.int(5, 7); for (let i = 0; i < arms; i++) {
      const th = (i / arms) * TAU + r.range(-0.3, 0.3), out = t.h * r.range(0.2, 0.34), hi = t.h * r.range(0.68, 0.98), h0 = crown * r.range(0.78, 1), e = at(hi, Math.cos(th) * out, Math.sin(th) * out), sway = (k: number) => 0.55 * k * k; g.as('bark', bark, 0, g.phase); g.tube(bow(at(h0, 0, 0), at(h0 + 1.5, Math.cos(th) * out * 0.5, Math.sin(th) * out * 0.5), at(hi - 2, Math.cos(th) * out * 0.95, Math.sin(th) * out * 0.95), e, 7), (k) => t.r * 0.5 * (1 - k * 0.72), 6, sway);
      const bags = r.int(3, 5); for (let b = 0; b < bags; b++) { const q = e.clone().add(V(r.range(-1.6, 1.6), r.range(-1.6, 1.6), r.range(-1.6, 1.6))), hue = r.next(); const low = Math.cos(Math.atan2(q.y - midY(q.z), q.x - midX(q.z)) - FOOT) < 0.25; g.as('sac', ill ? [0.36, 0.33, 0.27] : hue < 0.62 ? [0.95, 0.42 + 0.14 * hue, 0.44] : hue < 0.85 ? [0.98, 0.68, 0.5] : [0.45, 0.85, 0.8], ill ? 0 : r.range(0.15, 0.9), r.next()).ball(q, r.range(0.95, 1.9), 0.55, low ? 7 : 9, low ? 5 : 7); }
    }
    if (++n % 5 === 0) yield;
  }
  // Hairs, which lean whichever way the air is going, in drifts, with paths left between.
  for (let k = 0; k < 9000; k++) { const s = r.range(676, 896), a = r.range(0, TAU), road = Math.abs(Math.atan2(Math.sin(a - FOOT), Math.cos(a - FOOT))) * wide(s); if (road < 2.6 || Math.sin(s * 0.17 + a * 5) + Math.sin(a * 13 - s * 0.07) < -0.4) continue; const h = r.range(0.5, 1.5), q = spot(s, a, -0.1, V()), x = r.range(-1, 1), t = spot(s + r.range(-0.3, 0.3), a, h, V()), w = V(-Math.sin(a) * x, Math.cos(a) * x, Math.sqrt(1 - x * x)).multiplyScalar(0.07 + 0.05 * h), nn = V(midX(s) - q.x, midY(s) - q.y, 0).normalize(), c = r.next(); hair.as('hair', c < 0.6 ? [0.95, 0.5, 0.5] : c < 0.85 ? [0.98, 0.72, 0.55] : [0.4, 0.8, 0.76], c > 0.85 ? 1.6 : 0.25, r.next()); const o = hair.count; hair.vert(q.clone().add(w), nn, 0, 0, 0); hair.vert(q.clone().sub(w), nn, 0, 0, 1); hair.vert(t, nn, 0.5 * h, 1, 0.5); hair.i.push(o, o + 1, o + 2); if (k % 1500 === 0) yield; }
  return { g, hair, trees };
}

export const HEARTED = { r: 27, at: () => mid(HEART) };
/** How far out the heart is, in a direction, against its size. Two halves and a groove, a point one end and pipes the other. */
export const heartShape = (d: V3) => { const g = Math.abs(d.x * 0.8 + d.y * 0.35), z = d.z; return (0.98 - 0.2 * Math.exp(-(g * g) / 0.02) * (0.5 + 0.5 * z) + 0.16 * Math.max(0, z) * Math.abs(d.x) - 0.24 * Math.max(0, -z) ** 3 + 0.05 * Math.sin(d.x * 9) * Math.sin(d.y * 8 + z * 5)) * (1 + 0.16 * z); };
export const PIPES: readonly [number, number, number][] = [[-0.55, -52, 5.2], [0.75, -40, 4], [2.4, -46, 4.6], [3.55, 44, 5.4], [5.35, 48, 4.4], [1.65, 40, 4.8]];
export function drawHeart(solid: Blocks): Organ {
  const g = new Organ(), c = mid(HEART); g.as('heart', [0.5, 0.06, 0.05]).ball(c, HEARTED.r, 0, 72, 48, heartShape);
  for (const [a, ds, R] of PIPES) { const s = HEART + ds, foot = spot(s, a, -1.5, V()), out = V(Math.cos(a), Math.sin(a), ds > 0 ? 0.75 : -0.62).normalize(), root = c.clone().addScaledVector(out, HEARTED.r * 0.7); g.as('heart', [0.42, 0.07, 0.07]).tube(bow(root, root.clone().addScaledVector(out, 17), foot.clone().lerp(V(midX(s), midY(s), s), 0.42), foot, 22), (k) => R * (0.78 + 0.2 * Math.sin(k * 16) * 0.4 + 0.75 * k ** 6 + 0.4 * (1 - k) ** 5), 16, () => 0, 0.03); solid.add({ s, a, w: R, l: R, lo: 0, hi: 30, yaw: 0, r: R * 1.12 }); }
  // Strings, as in any heart, from the ground up into it.
  const r = new Rng(8); for (let i = 0; i < 46; i++) { const a = r.range(0, TAU), s = HEART + r.range(-34, 34), e = spot(s, a, -0.5, V()), d = V(Math.cos(a + r.range(-0.3, 0.3)), Math.sin(a), (s - HEART) / 44).normalize(), t = c.clone().addScaledVector(d, HEARTED.r * 0.9); g.as('bark', [0.62, 0.34, 0.27], 0, r.next()).tube(bow(e, e.clone().lerp(t, 0.35), e.clone().lerp(t, 0.7), t, 8), (k) => 0.2 + 0.9 * (Math.exp(-k * 9) + Math.exp(-(1 - k) * 9)), 6); }
  return g;
}

/** What it thinks with: stalks, and threads between them, and a light at the end of every thread. */
export function* drawMind(solid: Blocks): Generator<void, Organ> {
  const g = new Organ(), r = new Rng(0x3d), tips: V3[] = []; const V1: Rgb = [0.55, 0.42, 1], GO: Rgb = [1, 0.7, 0.3], CY: Rgb = [0.3, 0.75, 1];
  for (let i = 0; i < 46; i++) {
    const s = lerp(1138, 1238, ((i * 0.618) % 1)), a = i * 2.4 + r.range(-0.2, 0.2); if (Math.abs(Math.atan2(Math.sin(a - FOOT), Math.cos(a - FOOT))) * wide(s) < 4) continue; const h = r.range(5, 13), at = (hh: number, x: number, z: number) => spot(s + z, a + x / wide(s), hh, V()); g.as('bark', [0.24, 0.19, 0.4], 0, r.next()).tube([at(-0.6, 0, 0), at(0.8, 0, 0), at(h * 0.5, 0.3, 0.2), at(h, 0, 0)], (k) => 0.95 * (1 - 0.7 * k) + 0.9 * Math.exp(-k * 9), 8); solid.add({ s, a, w: 0.9, l: 0.9, lo: 0, hi: h, yaw: 0, r: 0.8 });
    g.as('nerve', r.pick([V1, CY, V1]), 2.1, r.next()).ball(at(h + 0.6, 0, 0), 0.9, 0, 18, 12);
    const n = r.int(4, 7); for (let k = 0; k < n; k++) { const th = (k / n) * TAU + r.next(), l = r.range(3, 7), e = at(h + r.range(1, 5), Math.cos(th) * l, Math.sin(th) * l); tips.push(e); g.as('nerve', V1, 0.55, r.next()).tube(bow(at(h, 0, 0), at(h + 2.5, Math.cos(th) * 0.8, Math.sin(th) * 0.8), at(h + 2, Math.cos(th) * l * 0.7, Math.sin(th) * l * 0.7), e, 8), (q) => 0.24 * (1 - q * 0.75), 5); g.as('nerve', r.chance(0.3) ? GO : CY, 3.4, r.next()).ball(e, r.range(0.1, 0.24), 0, 6, 4); }
    if (i % 8 === 0) yield;
  }
  for (let i = 0; i < 150; i++) { const a = r.pick(tips), b = r.pick(tips), l = a.distanceTo(b); if (l < 4 || l > 30) continue; const m = a.clone().lerp(b, 0.5), c = V(midX(m.z), midY(m.z), m.z), q = m.clone().lerp(c, 0.2); g.as('nerve', r.chance(0.2) ? GO : V1, r.range(0.5, 1.2), r.next()).tube(bow(a, a.clone().lerp(q, 0.6), b.clone().lerp(q, 0.6), b, 10), () => 0.045, 4); }
  // Threads that hang in the way in, both ends.
  for (const s of [1122, 1248]) for (let i = 0; i < 40; i++) { const a = r.range(0, TAU); const e = spot(s + r.range(-6, 6), a, -0.2, V()), t = spot(e.z + r.range(-2, 2), a, r.range(2, 9), V()); g.as('nerve', CY, 0.8, r.next()).tube([e, e.clone().lerp(t, 0.4), e.clone().lerp(t, 0.75), t], (k) => 0.09 * (1 - k * 0.7), 4, (k) => k * 0.5); }
  return g;
}

/** Behind the eye: the iris from the back, and the ropes that turn it. */
export const PUPIL = 24;
export function drawEye(): Organ {
  const g = new Organ(), S = END_S, r = new Rng(12), N = 420;
  // A lid of dark flesh behind, so that nothing shows between the threads; then the threads, in two layers, gold near the hole and green away from it.
  { const o = g.count, M = 96; g.as('sac', [0.07, 0.1, 0.07]); for (let j = 0; j <= 4; j++) for (let i = 0; i <= M; i++) { const a = (i / M) * TAU, c = midC(S), rho = lerp(PUPIL + 0.2, wall(S, a) + 1.5, j / 4); g.vert(V(c.x + Math.cos(a) * rho, c.y + Math.sin(a) * rho, S + 2.1 - j * 0.5), V(0, 0, -1), 0, j, i / 8); } for (let j = 0; j < 4; j++) for (let i = 0; i < M; i++) { const q = o + j * (M + 1) + i, k = q + M + 1; g.i.push(q, k, q + 1, q + 1, k, k + 1); } }
  for (let i = 0; i < N; i++) {
    const a = (i / N) * TAU + r.range(-0.004, 0.004), R = wall(S, a) + 0.6, c = midC(S), top = i % 3 === 0, at = (rho: number, z: number, da = 0) => V(c.x + Math.cos(a + da) * rho, c.y + Math.sin(a + da) * rho, S + z), gold = r.chance(0.22), wave = r.range(-0.045, 0.045), k0 = top ? PUPIL + 9 + 3 * Math.sin(a * 11) : PUPIL + r.range(0.1, 0.9);
    g.as('nerve', top ? [0.12, r.range(0.32, 0.5), 0.36] : gold ? [1, 0.62, 0.2] : [r.range(0.5, 0.75), r.range(0.42, 0.55), 0.16], top ? 0.22 : gold ? 0.75 : 0.26, r.next());
    g.tube(bow(at(R, top ? -3.4 : -2), at(R - 3, top ? -1.6 : -0.7, wave), at(lerp(R, k0, 0.7), top ? -0.6 : 0.4, -wave), at(k0, top ? 0.2 : 1.5), 8), (k) => (top ? 0.36 : 0.27) * (1.1 - 0.6 * k), 4);
  }
  const ring: V3[] = []; for (let i = 0; i <= 96; i++) { const a = (i / 96) * TAU, c = midC(S); ring.push(V(c.x + Math.cos(a) * (PUPIL + 0.4), c.y + Math.sin(a) * (PUPIL + 0.4), S + 1.6)); } g.as('bone', [0.05, 0.06, 0.06]).tube(ring, () => 0.55, 8);
  for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU + 0.13; if (Math.abs(Math.atan2(Math.sin(a - FOOT), Math.cos(a - FOOT))) < 0.25) continue; const e = spot(1268 + r.range(0, 7), a, -0.6, V()), f = spot(S - 5, a, 0.8, V()), h = e.clone().lerp(f, 0.5), c = midC(h.z); h.lerp(c, 0.2); g.as('bark', [0.4, 0.22, 0.24]).tube(bow(e, h, h, f, 12), (k) => 0.75 + 0.65 * Math.sin(k * Math.PI), 8); }
  return g;
}
const END_S = 1329, midC = (s: number) => mid(s);
/** Water in the mouth: a sheet all the way round, `r` from the middle; made for r 1 and stretched. */
export function drawSea(s0: number, s1: number): THREE.BufferGeometry { const W = 128, H = 52, p: number[] = [], i: number[] = []; for (let j = 0; j <= H; j++) for (let k = 0; k <= W; k++) p.push(Math.cos((k / W) * TAU), Math.sin((k / W) * TAU), lerp(s0, s1, j / H)); for (let j = 0; j < H; j++) for (let k = 0; k < W; k++) { const o = j * (W + 1) + k, q = o + W + 1; i.push(o, q, o + 1, o + 1, q, q + 1); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(p.map((x, k) => (k % 3 === 2 ? 0 : -x)), 3)); g.setIndex(i); return g; }

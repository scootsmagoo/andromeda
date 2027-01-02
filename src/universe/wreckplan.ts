import { clamp, lerp } from '../core/math';
import { Rng, hash32 } from '../core/rng';
import type { Ground, Prop } from './openplan';
import { SIZE, solidify } from './openplan';
import { Solids, hides, outOf, paths, type Hide } from './solids';

/** A ship that came down harder than it meant to: in two pieces, lying in the ground, with a way through. Pure; the shape of the hull is handed in. */

/** Inside of a hull: how far out the skin is from the middle at each station, by angle, counted from +x towards up. */
export interface Shape { z0: number; z1: number; dz: number; n: number; r: number[][] }
/** Skin at a place along the keel, `t` turns round. */
export function skin(s: Shape, z: number, t: number): number {
  const i = clamp((z - s.z0) / s.dz, 0, s.r.length - 1.001), a = Math.floor(i), k = ((t % 1) + 1) % 1 * s.n, j = Math.floor(k), A = s.r[a]!, B = s.r[a + 1]!;
  return lerp(lerp(A[j % s.n]!, A[(j + 1) % s.n]!, k - j), lerp(B[j % s.n]!, B[(j + 1) % s.n]!, k - j), i - a);
}
/** Half the room there is at a height over the middle. */
export function half(s: Shape, z: number, y: number, side: 1 | -1): number { let t = 0, x = 0; for (let i = 0; i <= 12; i++) { const a = (i / 12) * 0.24 * Math.sign(y || 1), r = skin(s, z, side > 0 ? a : 0.5 - a), h = Math.sin(a * Math.PI * 2) * r; if (Math.abs(h) >= Math.abs(y)) { t = a; x = Math.cos(t * Math.PI * 2) * r; break; } x = Math.cos(a * Math.PI * 2) * r; } return x; }

/** One piece: hull metres to patch metres by `out`. `y` is where its deck is at the pivot; the deck rises by `sx` and `sz` a metre. */
export interface Piece { x: number; z: number; y: number; r: number; pitch: number; roll: number; /** Pivot along the keel. */ zm: number; /** What of the keel it has. */ z0: number; z1: number; sx: number; sz: number; floor: number }
export type WreckAge = 'burning' | 'cold' | 'old';
export type Lodgers = 'none' | 'survivors' | 'scavengers' | 'mites';
export interface WreckPlan {
  age: WreckAge; who: Lodgers; front: Piece; rear: Piece; cut: number; /** Hull z of the wall with the door in it, and of the hole in the side: and which side. */ wall: number; hole: number; holeSide: 1 | -1; end: number; nose: number;
  /** Hull metres over the middle where the deck is. */ deck: number;
  props: Prop[]; debris: { x: number; z: number; r: number; tilt: number; s: number; k: number; seed: number }[]; solids: Solids; cover: Hide[]; nodes: ReturnType<typeof paths>;
  /** Patch metres, on the deck: things to do. */
  spot: { box: Spot; coil: Spot; door: Spot; lockers: Spot[]; cargo: Spot[]; people: Spot[] };
  /** Whether the reactor is still thinking about it. */
  live: boolean; stands: { x: number; z: number; a: number }[]; furrow: { x: number; z: number; w: number; h: number }[];
}
export interface Spot { x: number; y: number; z: number; r: number }

/** Hull metres (deck-relative y) into the patch. */
export function outP(p: Piece, x: number, y: number, z: number): [number, number, number] {
  const v = z - p.zm, [X, Z] = outOf(p, x - y * p.sx, v - y * p.sz);
  return [X, p.y + p.sx * x + p.sz * v + y, Z];
}
/** Lays a piece along the ground: as level as the ground lets it, and never with the ground over its deck. */
function settle(ground: Ground, x: number, z: number, r: number, zm: number, z0: number, z1: number, w: number, floor: number, rng: Rng): Piece {
  const at = (u: number, v: number) => ground(...outOf({ x, z, r }, u, v)), a = z0 - zm, b = z1 - zm, vs = [a, a / 2, 0, b / 2, b];
  let sz = 0, sx = 0, n = 0;
  for (const v of vs) { sz += (at(0, v) - at(0, 0)) * v; n += v * v; sx += (at(w, v) - at(-w, v)) / (2 * w * vs.length); }
  sz = clamp(sz / n + rng.range(-0.02, 0.02), -0.17, 0.17); sx = clamp(sx + rng.range(-0.045, 0.045), -0.12, 0.12);
  let y = -Infinity;
  for (const v of vs) for (const u of [-w * 0.7, 0, w * 0.7]) y = Math.max(y, at(u, v) - sx * u - sz * v);
  return { x, z, r, zm, z0, z1, sx, sz, pitch: -Math.atan(sz), roll: Math.atan(sx), y: y + 0.14, floor };
}

export function planWreck(o: { seed: number; tier: 1 | 2 | 3; air: boolean; radius?: number }, shape: Shape, ground: Ground): WreckPlan {
  const rng = new Rng(hash32(o.seed, 0x3ec4)), S = new Solids(), L0 = shape.z0, L1 = shape.z1, len = L1 - L0;
  const age = rng.weighted(o.air ? ([['burning', 3], ['cold', 3], ['old', 3]] as const) : ([['cold', 4], ['old', 3], ['burning', 1]] as const)) as WreckAge;
  const who = rng.weighted(age === 'burning' ? ([['survivors', 4], ['none', 2.4], ['scavengers', 2]] as const) : age === 'cold' ? ([['scavengers', 3.4], ['none', 2], ['mites', 2.4], ['survivors', 1]] as const) : ([['mites', 3.6], ['none', 2.2], ['scavengers', 2.2]] as const)) as Lodgers;
  // The deck goes where there is most room to stand on it and over it.
  const mid = (L0 + L1) / 2, low = Math.min(...[-0.25, 0, 0.2].map((k) => skin(shape, mid + k * len, 0.75))), deck = -clamp(low * 0.62, 0.9, 2.2);
  const cut = mid + len * rng.range(-0.13, -0.02), nose = L0 + len * 0.13, end = L1 - len * 0.1, wall = L1 - len * 0.31, holeSide = rng.chance(0.5) ? 1 : -1 as 1 | -1, hole = (cut + wall) / 2 + rng.range(-0.8, 0.8);
  const gap = rng.range(3, 5.5), bend = rng.range(0.12, 0.5) * (rng.chance(0.5) ? 1 : -1), w = Math.min(half(shape, cut, deck, 1), half(shape, cut, deck, -1));
  // The back half lies where the furrow ends. The front went on a little without it.
  const zr = 3 + (end - cut) / 2, rear = settle(ground, 0, zr, rng.range(-0.05, 0.05), (cut + end) / 2, cut, end, w, deck, rng);
  const [cx, cz] = outOf(rear, 0, cut - rear.zm), fm = (nose + cut) / 2, reach = (cut - nose) / 2 + gap, front = settle(ground, cx - Math.sin(bend) * reach, cz - Math.cos(bend) * reach, bend, fm, nose, cut, w, deck, rng);

  for (const p of [front, rear]) {
    const step = 1.5, n = Math.ceil((p.z1 - p.z0) / step);
    for (let i = 0; i < n; i++) {
      const za = p.z0 + ((i + 0.5) / n) * (p.z1 - p.z0), hz = (p.z1 - p.z0) / n / 2 + 0.03, L = half(shape, za, deck + 1.1, -1), Rr = half(shape, za, deck + 1.1, 1), low1 = Math.max(0.6, half(shape, za, deck, 1) - 0.1), low0 = Math.max(0.6, half(shape, za, deck, -1) - 0.1);
      const inR = Math.min(Rr - 0.25, low1 + 0.25), inL = Math.min(L - 0.25, low0 + 0.25);
      for (const s of [1, -1] as const) {
        if (p === rear && s === holeSide && Math.abs(za - hole) < 1.35) continue;
        const inn = s > 0 ? inR : inL, out = Math.max(inn + 0.3, half(shape, za, deck + 0.6, s) + 0.1), [x, y, z] = outP(p, s * (inn + out) / 2, 0, za);
        S.box({ x, z, r: p.r, hx: (out - inn) / 2, hz, y0: y - 4, y1: y + 3.4 });
      }
      const [x, y, z] = outP(p, (inR - inL) / 2, 0, za);
      S.slab({ x, z, r: p.r, hx: (inR + inL) / 2 + 0.3, hz, y, sx: p.sx, sz: p.sz });
      S.lid({ x, z, r: p.r, hx: (inR + inL) / 2 + 0.2, hz, y: y + Math.max(2.1, skin(shape, za, 0.25) - deck - 0.35), sx: p.sx, sz: p.sz });
    }
    // The end that is not open.
    const ze = p === front ? p.z0 : p.z1, sgn = p === front ? -1 : 1, [x, y, z] = outP(p, 0, 0, ze + sgn * 0.6);
    S.box({ x, z, r: p.r, hx: Math.max(1, half(shape, ze, deck + 0.6, 1)) + 0.2, hz: 0.7, y0: y - 4, y1: y + 3 });
    // Something bent to walk up.
    const zo = p === front ? p.z1 : p.z0, so = p === front ? 1 : -1, rampAt = (u: number, v: number, turn: number) => { const [ax, ay, az] = outP(p, u, 0, v), [bx, bz] = outOf({ x: ax, z: az, r: p.r + turn }, 0, 1.9), g = ground(bx, bz) - 0.08, k = clamp((g - ay) / 1.9, -0.75, 0.75), q = { x: (ax + bx) / 2, z: (az + bz) / 2, r: p.r + turn }; S.slab({ ...q, hx: 1.05, hz: 1.0, y: ay + k * 0.95, sz: k }); return q; };
    rampAt(0, zo + so * 0.1, so > 0 ? 0 : Math.PI);
    if (p === rear) rampAt(holeSide * (half(shape, hole, deck, holeSide) - 0.1), hole, (holeSide * Math.PI) / 2);
  }
  // The wall across the back, and the door in it.
  const wl = half(shape, wall, deck + 1, -1), wr = half(shape, wall, deck + 1, 1), door = 0.62;
  for (const [u0, u1, id] of [[-wl, -door, ''], [door, wr, ''], [-door, door, 'door']] as const) { const [x, y, z] = outP(rear, (u0 + u1) / 2, 0, wall); S.box({ x, z, r: rear.r, hx: Math.max(0.05, (u1 - u0) / 2), hz: 0.12, y0: y - 1, y1: y + 3, ...(id ? { id } : {}) }); }

  const spot = (p: Piece, x: number, z: number, r = 0): Spot => { const [X, y, Z] = outP(p, x, 0, z); return { x: X, y, z: Z, r: p.r + r }; }, room = (z: number, s: 1 | -1) => Math.min(half(shape, z, deck + 1.1, s) - 0.25, half(shape, z, deck, s) + 0.15), solid = (q: Spot, hx: number, hz: number, h: number) => S.box({ x: q.x, z: q.z, r: q.r, hx, hz, y0: q.y - 1, y1: q.y + h, top: h < 1.4 });
  const box = spot(front, 0, nose + 1.1), coil = spot(rear, 0, (wall + end) / 2 + 0.4), lockers: Spot[] = [], cargo: Spot[] = [];
  solid(box, 0.8, 0.35, 1.1); solid(coil, 0.62, 0.62, 2.2);
  for (const [i, s] of ([1, -1] as const).entries()) { const z = lerp(nose, cut, 0.5 + i * 0.12), q = spot(front, s * (room(z, s) - 0.36), z, (-s * Math.PI) / 2); lockers.push(q); solid(q, 0.45, 0.3, 1.9); }
  { const z = wall - 1.1, s = -holeSide as 1 | -1, q = spot(rear, s * (room(z, s) - 0.36), z, (-s * Math.PI) / 2); lockers.push(q); solid(q, 0.45, 0.3, 1.9); }
  for (let i = 0; i < 2 + o.tier; i++) { const z = lerp(cut + 1.6, wall - 1.6, (i + 0.5) / (2 + o.tier)), s = (i % 2 ? 1 : -1) as 1 | -1; if (s === holeSide && Math.abs(z - hole) < 2.1) continue; const q = spot(rear, s * (room(z, s) - 0.62), z, rng.range(-0.25, 0.25) + (-s * Math.PI) / 2); if (cargo.length < 3) cargo.push(q); solid(q, 0.6, 0.42, 0.66); }
  const people = [spot(front, 0.9, cut - 1.6, Math.PI), spot(front, -0.8, cut - 2.6, 0.4)];

  // What came off on the way: strewn along behind and ahead.
  const R = (o.radius ?? 46) - 2, debris: WreckPlan['debris'] = [], props: Prop[] = [], busy = (x: number, z: number, r: number) => [front, rear].some((p) => { for (let i = 0; i <= 6; i++) { const [a, , b] = outP(p, 0, 0, lerp(p.z0 - 2, p.z1 + 2, i / 6)); if (Math.hypot(a - x, b - z) < 5.4 + r) return true; } return false; });
  for (let i = 0; i < 60 && debris.length < 20 + o.tier * 3; i++) {
    const back = rng.chance(0.6), z = back ? rng.range(8, 44) : rng.range(-40, 10), x = rng.gauss() * (back ? 6 + z * 0.12 : 11), s = rng.range(0.35, 1.9) * (debris.length < 5 ? 1.5 : 1);
    if (Math.hypot(x, z) > R || busy(x, z, s)) continue;
    const q = { x, z, r: rng.range(0, 6.28), tilt: rng.range(-0.5, 0.5), s, k: rng.int(0, 4), seed: rng.seed() };
    debris.push(q);
    if (s > 1.15) S.box({ x, z, r: q.r, hx: s * [0.76, 0.76, 1.15, 0.36, 0.74][q.k]!, hz: s * [0.76, 0.76, 0.12, 0.66, 0.44][q.k]!, y0: ground(x, z) - 1, y1: ground(x, z) + 0.55 + s * 0.35 });
  }
  if (who === 'scavengers') for (const [k, a, d] of [['lamp', 0.5, 13], ['stack', 1.2, 12], ['rover', 2, 17], ['bench', 0.9, 10.5], ['barrels', -1.1, 13], ['sacks', 0.75, 14.5]] as const) { const t = a + rng.range(-0.2, 0.2), x = holeSide * Math.cos(t) * d * 0.95, z = zr - 5 + Math.sin(t) * d * 0.5; if (busy(x, z, Math.hypot(SIZE[k][0], SIZE[k][1]) - 2.4)) continue; const p: Prop = { k, x, z, r: rng.range(0, 6.28), n: 0, seed: rng.seed() }; props.push(p); solidify(S, p, ground); }
  if (who === 'survivors') { const x = -holeSide * 9.5, z = zr - 9; if (!busy(x, z, 0)) for (const [k, u, v] of [[o.air ? 'fire' : 'heater', 0, 0], ['bedroll', 1.7, 0.6], ['bedroll', -1.6, 0.9], ['lean', 0, -3.4]] as const) { const p: Prop = { k, x: x + u, z: z + v, r: k === 'lean' ? 0 : rng.range(-0.4, 0.4), n: 0, seed: rng.seed() }; props.push(p); solidify(S, p, ground); } }
  const stands: WreckPlan['stands'] = [];
  if (who === 'scavengers') for (let i = 0, n = 2 + o.tier; i < n; i++) { const t = rng.range(-1.2, 1.4), d = 9 + i * 1.6; let x = holeSide * Math.cos(t) * d, z = zr - 4 + Math.sin(t) * d; for (let j = 0; j < 8; j++) { const to = S.shove(x, ground(x, z), z, 0.5); if (!to) break; [x, z] = to; } stands.push({ x, z, a: rng.range(0, 6.28) }); }
  // The furrow: a bank thrown up either side of where it slid, deepest where it stopped.
  const furrow = Array.from({ length: 15 }, (_, i) => { const t = i / 14, z = zr + 3 + t * (R + 16 - zr); return { x: Math.sin(t * 2.1 + o.seed % 7) * 2.4 * t, z, w: lerp(4.4, 2.1, t), h: lerp(1.35, 0.1, Math.pow(t, 0.8)) * rng.range(0.75, 1.15) }; });
  const ring = (n: number, d: number, off = 0): [number, number][] => Array.from({ length: n }, (_, i) => { const t = ((i + off) / n) * 6.283; return [Math.sin(t) * d, zr * 0.4 + Math.cos(t) * d]; });
  return { age, who, front, rear, cut, wall, hole, holeSide, end, nose, deck, props, debris, solids: S, cover: hides(S, R, ground), nodes: paths(S, [...stands.map((s): [number, number] => [s.x, s.z]), ...ring(14, 16), ...ring(12, 24, 0.5), [(front.x + rear.x) / 2 - holeSide * -4, front.z + (cut - nose) / 2 + 1]], ground, 15), spot: { box, coil, door: spot(rear, 0, wall), lockers, cargo, people }, live: age === 'burning' || (age === 'cold' && rng.chance(0.75)) || rng.chance(0.3), stands, furrow };
}

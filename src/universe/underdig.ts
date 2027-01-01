import { clamp, lerp, saturate, smoothstep, type Rgb } from '../core/math';
import { Noise } from '../core/noise';
import { Rng, hash32 } from '../core/rng';
import { Hollow, skin } from './hollow';
import { planUnder, shapeOf, type P3, type Put, type Sort, type Under } from './underland';

/** One of everything strewn about: where, how turned (a quaternion), how large, what colour, what it shines with and what falls on it. */
export const ROW = 20;
export interface Crop { id: string; n: number; rows: Float32Array }
export interface Patch { pos: Float32Array; nrm: Float32Array; idx: Uint32Array; /** Light, and the share of it that is the roof's or the sky's. */ L: Float32Array; /** Which way it comes from. */ D: Float32Array; /** Dimness in corners, wetness, growth. */ M: Float32Array }
export interface Dug { sort: Sort; seed: number; data: Int16Array; patches: Patch[]; crops: Crop[]; spots: Record<string, P3>; /** Cylinders to walk into: x, z, r, y0, y1. */ walls: Float32Array; /** Lights in the roof: x, y, z, and how bright. */ worms: Float32Array; /** Ways worked out, metres on and off the ground: where each leads, and how far out. */ nodes: { at: P3; to: number; far: number }[] }

/** What falls on a spot from everything that shines, shadows included: colour, the open share, direction. */
export function shineOn(R: Hollow, u: Under, x: number, y: number, z: number, nx: number, ny: number, nz: number, o: Float32Array) {
  o.fill(0); let dx = 0, dy = 0, dz = 0;
  for (const g of u.lamps) {
    const ux = g.x - x, uy = g.y - y, uz = g.z - z, l = Math.hypot(ux, uy, uz); if (l >= g.reach) continue;
    const f = 1 - l / g.reach, c = l > 0.01 ? (ux * nx + uy * ny + uz * nz) / l : 1; let k = (f * f * (0.1 + 0.9 * Math.max(0, c * 0.8 + 0.2))) / (1 + (l * l) / (g.size * g.size)); if (k < 0.003) continue;
    let open = 1; for (let t = 1.2; t < l - 2.2;) { const p = t / l, d = R.at(x + ux * p + nx * 0.7, y + uy * p + ny * 0.7, z + uz * p + nz * 0.7); if (d < 0.05) { open = 0; break; } open = Math.min(open, (d * 3.2) / Math.min(t, l - t) + 0.15); t += clamp(d * 0.85, 1.1, 9); }
    k *= saturate(open); if (k <= 0) continue; o[0]! += g.c[0] * k; o[1]! += g.c[1] * k; o[2]! += g.c[2] * k; const w = k * (g.c[0] + g.c[1] + g.c[2]); dx += (ux / l) * w; dy += (uy / l) * w; dz += (uz / l) * w;
  }
  // The roof, or the sky: how much of it there is to be seen from here.
  let sky = 0; for (const [a, b, c] of UP) { const k = a * nx + b * ny + c * nz; if (k < -0.35) continue; let t = 1.4; for (let i = 0; i < 9 && t < 48; i++) { const d = R.at(x + a * t + nx * 0.6, y + b * t + ny * 0.6, z + c * t + nz * 0.6); if (d < 0.1) break; t += Math.max(1.2, d * 0.95); } sky += saturate((t - 4) / 36) * (0.35 + 0.65 * Math.max(0, k)); }
  o[3] = sky / 4; const s = o[3] * 1.4; dy += s; const n = Math.hypot(dx, dy, dz), all = o[0]! + o[1]! + o[2]! + s; if (n > 1e-6) { o[4] = dx / Math.max(all, n); o[5] = dy / Math.max(all, n); o[6] = dz / Math.max(all, n); }
}
const UP: readonly P3[] = [[0, 1, 0], [0.64, 0.77, 0], [-0.64, 0.77, 0], [0, 0.77, 0.64], [0, 0.77, -0.64]];

/** Where the named places came out. One that fell in a crack is moved to the nearest spot with elbow room. */
export function settled(u: Under, R: Hollow): Record<string, P3> {
  const out: Record<string, P3> = {}; for (const [k, p] of Object.entries(u.spots)) {
    if (!Number.isNaN(p[1])) { out[k] = [...p]; continue; } const at = (x: number, z: number) => R.floor(x, Math.min(u.t(x, z) - 4, u.h(x, z) + 7), z, 90); let best: P3 | null = null;
    for (let i = 0; i < 40 && !best; i++) { const a = i * 2.4, q = 1.35 * Math.sqrt(i), x = p[0] + Math.cos(a) * q, z = p[2] + Math.sin(a) * q, y = at(x, z); if (y !== null && R.at(x, y + 1.2, z) > 0.95 && R.ceiling(x, y + 0.3, z, 90) - y > 2.6 && R.normal(x, y + 0.3, z, { x: 0, y: 1, z: 0 }).y > 0.72) best = [x, y, z]; }
    out[k] = best ?? [p[0], at(p[0], p[2]) ?? u.h(p[0], p[2]), p[2]];
  } return out;
}

/** The whole of one, a little at a time: a worker does it in one go, and where there are no workers, whoever has time. */
export function* dig(sort: Sort, seed: number): Generator<void, Dug> {
  const u = planUnder(sort, seed), R = new Hollow(u.min, u.max, u.cell); yield; yield* R.fill(shapeOf(u));
  const spots = settled(u, R); yield;
  const o = new Float32Array(7), patches: Patch[] = [], ceil: number[] = [], grow = new Noise(hash32(seed, 0x99)); let n = 0;
  for (const p of yield* skin(R, 48)) {
    const c = p.pos.length / 3, L = new Float32Array(c * 4), D = new Float32Array(c * 3), M = new Float32Array(c * 4);
    for (let i = 0; i < c; i++) {
      const x = p.pos[i * 3]!, y = p.pos[i * 3 + 1]!, z = p.pos[i * 3 + 2]!, a = p.nrm[i * 3]!, b = p.nrm[i * 3 + 1]!, d = p.nrm[i * 3 + 2]!; shineOn(R, u, x, y, z, a, b, d, o); L.set(o.subarray(0, 4), i * 4); D.set(o.subarray(4, 7), i * 3);
      let ao = 1; for (const q of [1.5, 3.6, 8]) ao -= (Math.max(0, q - R.at(x + a * q, y + b * q, z + d * q)) / q) * 0.3; const m = grow.get(x * 0.045, y * 0.05, z * 0.045);
      M[i * 4] = saturate(ao); M[i * 4 + 1] = saturate(0.32 + 0.4 * (1 - Math.abs(b)) + 0.5 * m + (u.sea !== undefined ? 0.7 * smoothstep(2.5, 0.2, y) : 0)); M[i * 4 + 2] = saturate(b * 0.85 + 0.15 + m * 0.7); if (b < -0.35 && y > lerp(u.door[1], u.max[1], 0.2)) ceil.push(x, y, z, a, b, d); if (++n % 90 === 0) yield;
    }
    patches.push({ pos: p.pos, nrm: p.nrm, idx: p.idx, L, D, M });
  }
  // What grows, lies and hangs.
  const rows = new Map<string, number[]>(), walls: number[] = [], r = new Rng(hash32(seed, 0x5eed)), segs = u.roads.flatMap((q) => q.at.slice(1).map((b, i) => [q.at[i]!, b, q.w] as const));
  const clear = (x: number, y: number, z: number, off: number) => { for (const [a, b, w] of segs) { const dx = b[0] - a[0], dz = b[2] - a[2], k = clamp(((x - a[0]) * dx + (z - a[2]) * dz) / (dx * dx + dz * dz || 1), 0, 1); if (Math.hypot(x - a[0] - dx * k, z - a[2] - dz * k) < off + w - 2.4 && Math.abs(y - lerp(a[1], b[1], k)) < 9) return false; } for (const k in spots) { const s = spots[k]!; if (k !== 'sun' && Math.hypot(x - s[0], z - s[2]) < off + 2.4 && Math.abs(y - s[1]) < 12) return false; } for (const s of u.pads) if (Math.hypot(x - s.x, z - s.z) < s.r + off - 2.4 && Math.abs(y - s.y) < 9) return false; for (const s of u.lifts) if (Math.hypot(x - s.x, z - s.z) < s.r + off - 1) return false; return true; };
  const push = (id: string, x: number, y: number, z: number, yaw: number, tx: number, tz: number, s: P3, t: Rgb, g: Rgb, up: number, hang: boolean) => {
    const cy = Math.cos(yaw / 2), sy = Math.sin(yaw / 2), l = Math.hypot(tx, tz), h = Math.sin(l / 2), cw = Math.cos(l / 2), ax = l > 1e-5 ? (tx / l) * h : 0, az = l > 1e-5 ? (tz / l) * h : 0; shineOn(R, u, x, y + (hang ? -up : up), z, 0, hang ? -0.2 : 1, 0, o); const k = 9 / Math.max(9, o[0]! + o[1]! + o[2]!);
    let q = rows.get(id); if (!q) rows.set(id, (q = [])); q.push(x, y, z, ax * cy + az * sy * -1, cw * sy, az * cy + ax * sy, cw * cy, s[0], s[1], s[2], t[0], t[1], t[2], g[0], g[1], g[2], o[0]! * k, o[1]! * k, o[2]! * k, o[3]!);
  };
  const by = (p: Put) => { const t = p.tint ?? [1, 1, 1], g = p.glow ?? [0, 0, 0], s: P3 = typeof p.s === 'number' ? [p.s, p.s, p.s] : p.s, y = p.y ?? R.floor(p.x, p.from ?? u.h(p.x, p.z) + 6, p.z, 90) ?? u.h(p.x, p.z); push(p.id, p.x, y, p.z, p.r ?? 0, p.tilt ?? 0, 0, s, t, g, 1.6, false); if (p.wall) walls.push(p.x, p.z, p.wall[0], y - 1, y + p.wall[1]); };
  for (const p of u.puts) by(p); yield;
  for (const q of u.strew) {
    let left = q.n; for (let i = 0; i < q.n * 7 && left > 0; i++) {
      if (i % 24 === 23) yield; const x = r.range(u.min[0] + 6, u.max[0] - 6), z = r.range(u.min[2] + 6, -3), yy = r.next(), s = r.range(0, 1) ** 1.7, size = lerp(q.s[0], q.s[1], s), tall = q.tall ? lerp(q.tall[0], q.tall[1], clamp(s * 0.8 + r.range(0, 0.2), 0, 1)) : size, tint = r.pick(q.tint), v = r.range(0.75, 1.2), yaw = r.range(0, 6.28), ta = r.range(0, 6.28), lean = (q.lean ?? 0.06) * r.range(0, 1), ok = !q.ok || q.ok(x, z, r);
      if (!ok || (grow.get(x * 0.03 + q.id.length * 3, 5, z * 0.03) < r.range(-0.7, 0.25) && q.n > 100)) continue;
      const roof = q.on === 'roof', from = roof ? lerp(u.h(x, z) + 8, u.t(x, z) - 6, yy) : q.y ? lerp(Math.max(q.y[0], u.h(x, z) + 1), Math.min(q.y[1], u.t(x, z)), yy) : lerp(u.h(x, z) + 1.5, u.t(x, z) * 0.9, yy * yy), at = R.at(x, from, z); if (at < 0.8) continue;
      const y = roof ? R.ceiling(x, from, z, 90) : R.floor(x, from, z, 90); if (y === null || !Number.isFinite(y) || (q.y && (y < q.y[0] || y > q.y[1]))) continue; const nrm = R.normal(x, y + (roof ? -0.3 : 0.3), z, { x: 0, y: 1, z: 0 }); if (roof ? nrm.y > -0.45 : nrm.y < (q.flat ?? 0.78)) continue;
      const room = roof ? y - (R.floor(x, y - 1, z, 99) ?? 0) : R.ceiling(x, y + 0.5, z, 99) - y, high = Math.min(tall, room * (roof ? 0.55 : 0.8)); if (high < tall * 0.35) continue; if (!clear(x, roof ? y - high * 0.5 : y, z, q.off ?? 1.5)) continue; const k = high / tall, w = size * lerp(1, k, 0.7);
      const gl = q.glow === undefined ? ([0, 0, 0] as Rgb) : typeof q.glow === 'number' ? ([tint[0] * q.glow, tint[1] * q.glow, tint[2] * q.glow] as Rgb) : q.glow, b = r.range(0.45, 1.15); push(q.id, x, roof ? y + 0.4 : y - (q.sink ?? 0.05) * Math.min(high, 3), z, yaw, Math.cos(ta) * lean, Math.sin(ta) * lean, [w, high, w], [tint[0] * v, tint[1] * v, tint[2] * v], [gl[0] * b, gl[1] * b, gl[2] * b], Math.min(high * 0.6, 7), roof); left--;
      if (q.wall) walls.push(x, z, w * q.wall[0], y - 1, y + high * q.wall[1]);
    }
    yield;
  }
  // The lights overhead lie in drifts, with lanes between them.
  const worms: number[] = [], nc = ceil.length / 6; if (u.worms && nc) for (let i = 0; i < u.worms * 9 && worms.length < u.worms * 4; i++) { const k = Math.floor(r.next() * nc) * 6, x = ceil[k]! + r.range(-0.8, 0.8), z = ceil[k + 2]! + r.range(-0.8, 0.8), q = Math.abs(grow.fbm(x, 2, z, 42, 3, 4)); if (r.next() > 0.14 + 1.1 * smoothstep(0.34, 0.02, q)) continue; worms.push(x, ceil[k + 1]! - r.range(0.2, 1.6), z, Math.pow(r.next(), 3.2)); if (i % 200 === 0) yield; }
  // The way back: every road, walked outwards, and joined to the one it came off.
  const nodes: Dug['nodes'] = [{ at: [0, u.door[1], -3], to: -1, far: 0 }, { at: [0, u.door[1], -14], to: 0, far: 11 }]; const away = (p: P3) => { let b = 1e9; for (const n of nodes) b = Math.min(b, Math.hypot(n.at[0] - p[0], (n.at[1] - p[1]) * 2, n.at[2] - p[2])); return b; }, todo = [...u.roads]; /* The nearest road is joined on first: taken as they come, a street begins at the door and its own bridge leads nowhere. */ while (todo.length) { let k = 0, kd = 1e9; todo.forEach((o, i) => { const d = away(o.at[0]!); if (d < kd - 0.01) { kd = d; k = i; } }); const q = todo.splice(k, 1)[0]!; let prev = -1; for (const p of q.at) { if (prev < 0) { let b = 1, bd = 1e9; nodes.forEach((s, i) => { const d = Math.hypot(s.at[0] - p[0], (s.at[1] - p[1]) * 2, s.at[2] - p[2]); if (d < bd) { bd = d; b = i; } }); prev = b; } const a = nodes[prev]!; nodes.push({ at: p, to: prev, far: a.far + Math.hypot(a.at[0] - p[0], a.at[1] - p[1], a.at[2] - p[2]) }); prev = nodes.length - 1; } }
  return { sort, seed, data: R.data, patches, crops: [...rows].map(([id, q]) => ({ id, n: q.length / ROW, rows: new Float32Array(q) })), spots, walls: new Float32Array(walls), worms: new Float32Array(worms), nodes };
}
/** The same grid again, from the numbers that came back from the worker. */
export function hollowOf(u: Under, data: Int16Array): Hollow { const h = Object.create(Hollow.prototype) as Hollow, empty = new Hollow([u.min[0], u.min[1], u.min[2]], [u.min[0] + 1, u.min[1] + 1, u.min[2] + 1], u.cell); Object.assign(h, empty); const S = 16, n = [0, 1, 2].map((a) => Math.ceil((u.max[a]! - u.min[a]!) / u.cell / S) * S), sy = n[0]! + 1; Object.assign(h, { n, max: n.map((q, a) => u.min[a]! + q * u.cell), data, sy, sz: sy * (n[1]! + 1) }); return h; }
export const buffers = (d: Dug): ArrayBuffer[] => [d.data, d.walls, d.worms, ...d.patches.flatMap((p) => [p.pos, p.nrm, p.idx, p.L, p.D, p.M]), ...d.crops.map((c) => c.rows)].map((a) => a.buffer as ArrayBuffer);

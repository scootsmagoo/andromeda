import { TAU, clamp, lerp, smoothstep } from '../../core/math';
import { Noise } from '../../core/noise';
import { Rng } from '../../core/rng';

/**
 * Where everything in a comet is. Metres, in the comet’s own axes: the head is at nought, x runs down the tail and away from the star, y is up out of the
 * sheet, z is across it. Pure sums, no drawing: the shader in comet-sea.ts does the wave sums again, word for word, from `WAVES` below.
 */
export type P3 = { x: number; y: number; z: number };
/** How long the tail is, how far down it the middle of the whole thing lies, and where the ride starts and stops. */
export const TAIL = 200e3, MIDDLE = 60e3, START = 138e3, LIP = 13e3;
/** Metres from the top of one long ridge to the next, and of the rollers that come down across them. */
export const LANE = 3400, ROLL = 5200;

/** The dust falls behind as it goes: how far to one side the middle of the river is. */
export const bend = (x: number) => 0.9e-6 * x * x;
export const half = (x: number) => 4200 + x * 0.045;
/** The ridges wander from side to side, and the way up the tail is along one of them. */
export const wander = (x: number) => 700 * Math.sin(x / 2900) + 150 * Math.sin(x / 1100 + 1.3);
/** 0 to 1: how wild the water is. */
export const rough = (x: number) => (0.36 + 0.64 * smoothstep(130e3, 26e3, x)) * smoothstep(7e3, 12e3, x) * smoothstep(185e3, 160e3, x);
const pow3 = (v: number) => v * v * v;
/** Height of the river there, and nothing else. `big`: 1 on an ordinary day. */
export function wave(x: number, z: number, t: number, big = 1): number {
  const u = z - bend(x), a = (TAU * (u - wander(x) + 17 * t)) / LANE, b = (TAU * (x - 260 * t + 0.22 * u)) / ROLL, r = 0.5 + 0.5 * Math.cos(a), q = 0.5 + 0.5 * Math.cos(b), e = Math.abs(u) / half(x);
  return rough(x) * big * (430 * r * r + 470 * pow3(q) * (0.6 + 0.4 * Math.sin(x / 9000 + u / 2500)) + 16 * Math.sin(x / 230 + u / 310 + t * 1.2566)) - 2600 * smoothstep(0.72, 1.08, e);
}
export const WAVES = /* glsl */ `
float waveAt(vec2 p, float t, float big) {
  float x = p.x, u = p.y - 0.9e-6 * x * x, a = 6.2831853 * (u - 700.0 * sin(x / 2900.0) - 150.0 * sin(x / 1100.0 + 1.3) + 17.0 * t) / ${LANE}.0, b = 6.2831853 * (x - 260.0 * t + 0.22 * u) / ${ROLL}.0;
  float r = 0.5 + 0.5 * cos(a), q = 0.5 + 0.5 * cos(b), e = abs(u) / (4200.0 + x * 0.045);
  float k = (0.36 + 0.64 * (1.0 - smoothstep(26e3, 130e3, x))) * smoothstep(7e3, 12e3, x) * (1.0 - smoothstep(160e3, 185e3, x));
  return k * big * (430.0 * r * r + 470.0 * q * q * q * (0.6 + 0.4 * sin(x / 9000.0 + u / 2500.0)) + 16.0 * sin(x / 230.0 + u / 310.0 + t * 1.2566)) - 2600.0 * smoothstep(0.72, 1.08, e);
}
vec2 crests(vec2 p, float t) { float x = p.x, u = p.y - 0.9e-6 * x * x; return vec2(0.5 + 0.5 * cos(6.2831853 * (u - 700.0 * sin(x / 2900.0) - 150.0 * sin(x / 1100.0 + 1.3) + 17.0 * t) / ${LANE}.0), 0.5 + 0.5 * cos(6.2831853 * (x - 260.0 * t + 0.22 * u) / ${ROLL}.0)); }`;
/** The sums above come round again after so many seconds. */
export const TIDE = 200 * 5;
/** Which ridge is nearest, and where the top of a ridge is. */
export const ridgeOf = (x: number, z: number, t: number) => Math.round((z - bend(x) - wander(x) + 17 * t) / LANE);
export const ridgeZ = (x: number, m: number, t: number) => bend(x) + wander(x) + m * LANE - 17 * t;
/** The ridge that is in the middle of the river just now. */
export const midRidge = (t: number) => Math.round((17 * t) / LANE);
/** 1 on top of a ridge, 0 in the trough. */
export const crest = (x: number, z: number, t: number) => 0.5 + 0.5 * Math.cos((TAU * (z - bend(x) - wander(x) + 17 * t)) / LANE);
/** Which way is up off the water. */
export function slope(x: number, z: number, t: number, big: number, out: P3) { const e = 6, hx = (wave(x + e, z, t, big) - wave(x - e, z, t, big)) / (2 * e), hz = (wave(x, z + e, t, big) - wave(x, z - e, t, big)) / (2 * e), l = Math.hypot(hx, 1, hz); out.x = -hx / l; out.y = 1 / l; out.z = -hz / l; return out; }

// ------------------------------------------------------------ the head
/** Dots along each edge of a cube wrapped round it, the hollow in the middle, and how deep the Long Crack is. */
export const ROOM = 1200, DEEP = 640, WIDE = 430;
export const GATES = { arches: [0.42, 0.86, 1.22, 1.66, 2.1, 2.5, 2.98, 3.42], caps: [1.02, 2.3, 3.2], doors: [1.44, 2.74, 3.6], mouth: 3.92, begin: 0.05 } as const;

/** The nucleus: a ball with a different height every way one looks, a crack all round the middle of it, a way down and a hollow. Its own axes: the crack lies round y. */
export class Head {
  readonly n: number; readonly r: Float32Array; private noise: Noise; private pits: { x: number; y: number; z: number; a: number }[] = []; private ph: [number, number, number, number];
  /** The way down: places and lengths. */ readonly way: P3[] = []; readonly far: number[] = []; long = 0; readonly mouth: P3 = { x: 0, y: 0, z: 0 };
  constructor(readonly seed: number, n = 128) {
    this.n = n; this.r = new Float32Array(6 * (n + 1) ** 2); const g = new Rng(seed ^ 0x5eed); this.noise = new Noise(seed ^ 0x77); this.ph = [g.range(0, TAU), g.range(0, TAU), g.range(0, TAU), g.range(0, TAU)];
    for (let i = 0; i < 24; i++) { const y = g.range(-1, 1), a = g.range(0, TAU), q = Math.sqrt(1 - y * y); this.pits.push({ x: Math.cos(a) * q, y, z: Math.sin(a) * q, a: 0.07 + 0.2 * g.next() ** 2.4 }); }
  }
  /** How far to one side of the middle the crack runs, metres. */
  crook(th: number) { return 300 * Math.sin(3 * th + this.ph[0]) + 110 * Math.sin(7 * th + this.ph[1]); }
  /** The long way of working out how far out the ground is. */
  raw(x: number, y: number, z: number): number {
    const N = this.noise; let r = 1 / Math.sqrt((x / 4900) ** 2 + (y / 3500) ** 2 + (z / 3850) ** 2); const px = x * r; r *= 1 - 0.19 * Math.exp(-(((px - 500) / 950) ** 2)) * (1 - x * x);
    const th = Math.atan2(z, x), w = Math.abs(Math.asin(clamp(y, -1, 1)) * r - this.crook(th)), calm = 0.2 + 0.8 * smoothstep(250, 900, w);
    r += calm * (N.fbm(x * 4000, y * 4000, z * 4000, 3600, 3, 300) * 330 + (N.ridged(x * 4000, y * 4000, z * 4000, 1500, 4, 120) - 0.5) * 230);
    for (const p of this.pits) { const c = x * p.x + y * p.y + z * p.z; if (c < 0.9) continue; const k = Math.acos(clamp(c, -1, 1)) / p.a; if (k < 1.6) r += calm * p.a * 4000 * (k < 1 ? 0.24 * (k * k - 1) + 0.055 : 0.055 * Math.exp(-(((k - 1) / 0.22) ** 2))); }
    return r - DEEP * (1 - smoothstep(110, WIDE, w)) + 45 * Math.exp(-(((w - WIDE - 40) / 90) ** 2));
  }
  /** Which way a dot of one side of the cube looks. */
  dir(f: number, u: number, v: number, o: P3) { const a = Math.tan(u * 0.7853981634), b = Math.tan(v * 0.7853981634), l = 1 / Math.sqrt(1 + a * a + b * b); switch (f) { case 0: o.x = l; o.y = b * l; o.z = -a * l; break; case 1: o.x = -l; o.y = b * l; o.z = a * l; break; case 2: o.x = a * l; o.y = l; o.z = -b * l; break; case 3: o.x = a * l; o.y = -l; o.z = b * l; break; case 4: o.x = a * l; o.y = b * l; o.z = l; break; default: o.x = -a * l; o.y = b * l; o.z = -l; } return o; }
  *build(): Generator<void> {
    const n = this.n, o = { x: 0, y: 0, z: 0 }; let i = 0; for (let f = 0; f < 6; f++) for (let b = 0; b <= n; b++) { for (let a = 0; a <= n; a++) { this.dir(f, (a / n) * 2 - 1, (b / n) * 2 - 1, o); this.r[i++] = this.raw(o.x, o.y, o.z); } yield; }
    // Down from the floor of the crack, round and in.
    const th = GATES.mouth, turn = this.ph[2] < Math.PI ? 1 : -1; this.floor(th, 40, this.mouth); const top = Math.hypot(this.mouth.x, this.mouth.y, this.mouth.z), P: P3[] = []; const lat0 = Math.asin(this.mouth.y / top);
    for (let k = 0; k <= 9; k++) { const u = k / 9, r = lerp(top + 260, ROOM * 0.8, u), s = smoothstep(0.12, 0.8, u), a = th + s * 1.25, la = lat0 * (1 - u) + turn * 0.62 * Math.sin(s * Math.PI * 1.2) * (1 - 0.3 * u); P.push({ x: Math.cos(a) * Math.cos(la) * r, y: Math.sin(la) * r, z: Math.sin(a) * Math.cos(la) * r }); }
    for (let k = 0; k < 9; k++) for (let j = 0; j < (k === 8 ? 9 : 8); j++) { const u = j / 8, p = P[Math.max(0, k - 1)]!, q = P[k]!, s = P[k + 1]!, w = P[Math.min(9, k + 2)]!, c = (a: number, b: number, d: number, e: number) => b + 0.5 * u * (d - a + u * (2 * a - 5 * b + 4 * d - e + u * (3 * (b - d) + e - a))); this.way.push({ x: c(p.x, q.x, s.x, w.x), y: c(p.y, q.y, s.y, w.y), z: c(p.z, q.z, s.z, w.z) }); }
    for (let k = 0; k < this.way.length; k++) { this.far.push(this.long); const a = this.way[k]!, b = this.way[k + 1]; if (b) this.long += Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z); }
  }
  /** Metres from the middle to the ground that way, off the grid. */
  ground(x: number, y: number, z: number): number {
    const ax = Math.abs(x), ay = Math.abs(y), az = Math.abs(z); let f, u, v; if (ax >= ay && ax >= az) { if (ax === 0) return 4000; f = x > 0 ? 0 : 1; u = -z / x; v = y / ax; } else if (ay >= az) { f = y > 0 ? 2 : 3; u = x / ay; v = -z / y; } else { f = z > 0 ? 4 : 5; u = x / z; v = y / az; }
    const n = this.n, a = clamp((Math.atan(u) / 0.7853981634 + 1) * 0.5 * n, 0, n - 1e-6), b = clamp((Math.atan(v) / 0.7853981634 + 1) * 0.5 * n, 0, n - 1e-6), i = Math.floor(a), j = Math.floor(b), p = a - i, q = b - j, o = f * (n + 1) ** 2 + j * (n + 1) + i, R = this.r;
    return (R[o]! * (1 - p) + R[o + 1]! * p) * (1 - q) + (R[o + n + 1]! * (1 - p) + R[o + n + 2]! * p) * q;
  }
  /** A place in the crack: so far round, so high off the floor. */
  floor(th: number, h: number, o: P3): P3 { let la = this.crook(th) / 3600; const c = Math.cos(th), s = Math.sin(th); for (let i = 0; i < 2; i++) la = this.crook(th) / Math.max(1500, this.ground(c * Math.cos(la), Math.sin(la), s * Math.cos(la))); const x = c * Math.cos(la), y = Math.sin(la), z = s * Math.cos(la), r = this.ground(x, y, z) + h; o.x = x * r; o.y = y * r; o.z = z * r; return o; }
  /** How wide the way down is there. */
  bore(s: number) { return 138 + 30 * Math.sin(s / 260) + 70 * smoothstep(500, 0, s) + 60 * smoothstep(this.long - 500, this.long, s); }
  /** The nearest part of the way down: metres along it, and how far off its middle. */
  near(p: P3, o: { s: number; d: number }) {
    const W = this.way; let bd = 1e30, bs = 0; for (let i = 0; i < W.length - 1; i++) { const a = W[i]!, b = W[i + 1]!, x = b.x - a.x, y = b.y - a.y, z = b.z - a.z, px = p.x - a.x, py = p.y - a.y, pz = p.z - a.z, l = x * x + y * y + z * z || 1, t = clamp((px * x + py * y + pz * z) / l, 0, 1), d = (px - x * t) ** 2 + (py - y * t) ** 2 + (pz - z * t) ** 2; if (d < bd) { bd = d; bs = this.far[i]! + t * (this.far[i + 1]! - this.far[i]!); } }
    o.s = bs; o.d = Math.sqrt(bd); return o;
  }
  /** So many metres down the way in. */
  down(s: number, o: P3): P3 { const F = this.far, W = this.way; let i = 0; while (i < F.length - 2 && F[i + 1]! < s) i++; const t = clamp((s - F[i]!) / Math.max(1, F[i + 1]! - F[i]!), 0, 1), a = W[i]!, b = W[i + 1]!; o.x = lerp(a.x, b.x, t); o.y = lerp(a.y, b.y, t); o.z = lerp(a.z, b.z, t); return o; }
  private nr = { s: 0, d: 0 };
  /** Metres to ice or rock from anywhere, less than nothing inside it. */
  gap(p: P3): number {
    const r = Math.hypot(p.x, p.y, p.z); if (r > 9000) return r - 6200; if (r < 1) return ROOM; const out = (r - this.ground(p.x, p.y, p.z)) * 0.72; if (out > 300 || !this.way.length) return out; const q = this.near(p, this.nr);
    return Math.max(out, ROOM * 0.97 - r, this.bore(q.s) * 0.94 - q.d);
  }
}

/** A bar of ice from wall to wall across the way down. */
export interface Bar { a: P3; b: P3; r: number }
/** Something to stand in the crack: a place on its middle line, and which ways are up, on and across. */
export interface Stand { th: number; at: P3; up: P3; on: P3; side: P3 }
const cross = (a: P3, b: P3): P3 => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x });
const unit = (a: P3): P3 => { const l = Math.hypot(a.x, a.y, a.z) || 1; return { x: a.x / l, y: a.y / l, z: a.z / l }; };
const less = (a: P3, b: P3): P3 => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
export const along = (a: P3, d: P3, k: number): P3 => ({ x: a.x + d.x * k, y: a.y + d.y * k, z: a.z + d.z * k });
export function stand(h: Head, th: number, high = 0): Stand { const o = { x: 0, y: 0, z: 0 }, at = { ...h.floor(th, high, o) }, up = unit(at), on = unit(less({ ...h.floor(th + 0.02, high, o) }, h.floor(th - 0.02, high, { x: 0, y: 0, z: 0 }))), side = unit(cross(on, up)); return { th, at, up, on: cross(up, side), side }; }
/** Everything there is to fly round between the first arch and the hollow. */
export class Run {
  readonly arches: Stand[]; readonly caps: Stand[]; readonly doors: Stand[]; readonly bars: Bar[] = []; /** Half of how far the doors stand open. */ readonly open = [260, 260, 260]; shut = true; /** Only ever one way: the caps, broken or not. */ readonly broken = [false, false, false];
  constructor(readonly h: Head) {
    const r = new Rng(h.seed ^ 0xba5); this.arches = GATES.arches.map((t) => stand(h, t)); this.caps = GATES.caps.map((t) => stand(h, t)); this.doors = GATES.doors.map((t) => stand(h, t));
    for (let i = 0; i < 9; i++) { const s = 620 + (i * (h.long - 1300)) / 8, o = { x: 0, y: 0, z: 0 }, c = { ...h.down(s, o) }, d = unit(less({ ...h.down(s + 30, o) }, c)), u = unit(cross(d, Math.abs(d.y) < 0.8 ? { x: 0, y: 1, z: 0 } : { x: 1, y: 0, z: 0 })), v = cross(d, u), a = r.range(0, TAU), w = h.bore(s) * 1.1, off = r.range(0.28, 0.5) * h.bore(s) * (i % 2 ? 1 : -1), e = { x: u.x * Math.cos(a) + v.x * Math.sin(a), y: u.y * Math.cos(a) + v.y * Math.sin(a), z: u.z * Math.cos(a) + v.z * Math.sin(a) }, f = cross(d, e), m = along(c, f, off); this.bars.push({ a: along(m, e, -w), b: along(m, e, w), r: r.range(9, 17) }); }
  }
  /** Doors that open and close as the ground breathes. */
  breathe(t: number, easy: boolean) { for (let i = 0; i < 3; i++) { const k = 0.5 + 0.5 * Math.sin(t * (0.7 + 0.12 * i) + i * 2.1); this.open[i] = lerp(easy ? 120 : 62, 300, smoothstep(0.08, 0.7, k)); } }
  /** Metres to any of it. */
  gap(p: P3): number {
    const r = Math.hypot(p.x, p.y, p.z); let g = 1e9; if (r > 6200) return g;
    for (const s of this.arches) { const d = less(p, s.at); if (Math.abs(d.x) + Math.abs(d.y) + Math.abs(d.z) > 2200) continue; const u = d.x * s.up.x + d.y * s.up.y + d.z * s.up.z - 300, w = d.x * s.side.x + d.y * s.side.y + d.z * s.side.z, n = d.x * s.on.x + d.y * s.on.y + d.z * s.on.z; if (u > -200) g = Math.min(g, Math.hypot(Math.hypot(u, w) - 440, n) - 46); }
    this.doors.forEach((s, i) => { const d = less(p, s.at); if (Math.abs(d.x) + Math.abs(d.y) + Math.abs(d.z) > 2200) return; const u = Math.abs(d.x * s.up.x + d.y * s.up.y + d.z * s.up.z - 250) - 420, w = this.open[i]! - Math.abs(d.x * s.side.x + d.y * s.side.y + d.z * s.side.z), n = Math.abs(d.x * s.on.x + d.y * s.on.y + d.z * s.on.z) - 45, q = Math.max(u, w, n); g = Math.min(g, q < 0 ? q : Math.hypot(Math.max(u, 0), Math.max(w, 0), Math.max(n, 0))); });
    if (this.shut) g = Math.min(g, Math.hypot(p.x - this.h.mouth.x, p.y - this.h.mouth.y, p.z - this.h.mouth.z) - 190);
    if (r < 4200) for (const b of this.bars) { const x = b.b.x - b.a.x, y = b.b.y - b.a.y, z = b.b.z - b.a.z, px = p.x - b.a.x, py = p.y - b.a.y, pz = p.z - b.a.z, t = clamp((px * x + py * y + pz * z) / (x * x + y * y + z * z), 0, 1); g = Math.min(g, Math.hypot(px - x * t, py - y * t, pz - z * t) - b.r); }
    return g;
  }
}

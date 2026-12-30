/**
 * Things that run into each other. A flat frame, metres and seconds, y up; no planets and no rendering in here.
 * Everything is a box as seen by its neighbours: an outline on the ground, and a height from and to. That is exact for a car
 * on its wheels and close enough for one on its roof, and it never lets a corner into a wall.
 */

/** Something that stays where it is, until it is hit harder than it is fixed. */
export interface Solid {
  x: number; z: number; y0: number; y1: number;
  /** Outline round its middle, x and z in turn, anticlockwise seen from below (x toward z). */
  pts: Float64Array;
  /** Furthest corner, and how much narrower the top is than the foot. */
  r: number; taper: number;
  /** Metres a second it takes to knock it off its feet, and what it weighs then. Infinity for what does not. */
  snap: number; mass: number;
  gone: boolean;
  /** Whoever put it here knows what this is. */
  ref: unknown;
}
export interface Touch { a: Body; /** One of these two. */ b: Body | null; s: Solid | null; /** Impulse, and the speed they met at. */ j: number; v: number; /** How fast they slide along each other. */ slide: number; x: number; y: number; z: number; /** Away from the other, toward `a`. */ nx: number; ny: number; nz: number; broke: boolean }

/** Low steps are driven over. */
const STEP = 0.45;
/** Longest step in seconds, and in metres. */
const TICK = 1 / 120, STRIDE = 0.35;

let ids = 0;
export class Body {
  readonly id = ++ids;
  /** The middle. */
  x = 0; y = 0; z = 0;
  qx = 0; qy = 0; qz = 0; qw = 1;
  vx = 0; vy = 0; vz = 0;
  wx = 0; wy = 0; wz = 0;
  /** One over the weight, and over the moments about its own axes. */
  im = 0; ix = 0; iy = 0; iz = 0; r = 0;
  hx = 1; hy = 1; hz = 1; mass = 1;
  /** Kept level by its own engine: turns about the vertical only, and does not fall. */
  upright = false;
  /** On rails of some kind: it keeps the speed it has until somebody changes that. */
  kin = false;
  awake = true;
  grounded = false;
  still = 0;
  bounce = 0.22; grip = 0.5;
  /** Passed by without a word. */
  ghost = false;
  ref: unknown = null;
  /** Rows of the turning matrix: side, up and forward, as columns. */
  readonly m = new Float64Array([1, 0, 0, 0, 1, 0, 0, 0, 1]);
  /** Outline and height as others meet it. */
  readonly hull = new Float64Array(12); n = 0; lo = 0; hi = 0;
  constructor(hx: number, hy: number, hz: number, mass: number) { this.size(hx, hy, hz, mass); }
  /** Half sizes and weight. Infinity cannot be moved. */
  size(hx: number, hy: number, hz: number, mass: number) {
    this.hx = hx; this.hy = hy; this.hz = hz; this.mass = mass;
    this.im = mass < Infinity ? 1 / mass : 0;
    const k = 3 * this.im;
    this.ix = k / (hy * hy + hz * hz); this.iy = k / (hx * hx + hz * hz); this.iz = k / (hx * hx + hy * hy);
    this.r = Math.hypot(hx, hy, hz);
    this.shape();
    return this;
  }
  turn(x: number, y: number, z: number, w: number) { const l = Math.hypot(x, y, z, w) || 1; this.qx = x / l; this.qy = y / l; this.qz = z / l; this.qw = w / l; this.shape(); }
  /** Level, facing (x, z). */
  face(x: number, z: number) { const a = Math.atan2(x, z) / 2; this.turn(0, Math.sin(a), 0, Math.cos(a)); }
  place(x: number, y: number, z: number) { this.x = x; this.y = y; this.z = z; }
  wake() { this.awake = true; this.still = 0; }
  get energy() {
    if (!this.im) return 0;
    const m = this.m, q = (k: number) => m[k]! * this.wx + m[k + 3]! * this.wy + m[k + 6]! * this.wz;
    return 0.5 * this.mass * (this.vx ** 2 + this.vy ** 2 + this.vz ** 2) + this.spin(q(0), q(1), q(2));
  }
  private spin(a: number, b: number, c: number) { return 0.5 * ((a * a) / this.ix + (b * b) / this.iy + (c * c) / this.iz); }
  shape() {
    const { qx: x, qy: y, qz: z, qw: w, m, hull: h } = this;
    m[0] = 1 - 2 * (y * y + z * z); m[1] = 2 * (x * y - w * z); m[2] = 2 * (x * z + w * y);
    m[3] = 2 * (x * y + w * z); m[4] = 1 - 2 * (x * x + z * z); m[5] = 2 * (y * z - w * x);
    m[6] = 2 * (x * z - w * y); m[7] = 2 * (y * z + w * x); m[8] = 1 - 2 * (x * x + y * y);
    this.hi = Math.abs(m[3]!) * this.hx + Math.abs(m[4]!) * this.hy + Math.abs(m[5]!) * this.hz;
    this.lo = -this.hi;
    // The shadow of a box is its three edges added up, in order of direction.
    let n = 0, sx = 0, sz = 0;
    for (let k = 0; k < 3; k++) {
      const l = k ? (k === 1 ? this.hy : this.hz) : this.hx;
      let gx = m[k]! * l, gz = m[k + 6]! * l;
      if (gx * gx + gz * gz < 1e-4) continue;
      if (gz < 0 || (gz === 0 && gx < 0)) { gx = -gx; gz = -gz; }
      const a = Math.atan2(gz, gx);
      let i = n++;
      for (; i > 0 && ga[i - 1]! > a; i--) { ga[i] = ga[i - 1]!; g2[i * 2] = g2[i * 2 - 2]!; g2[i * 2 + 1] = g2[i * 2 - 1]!; }
      ga[i] = a; g2[i * 2] = gx; g2[i * 2 + 1] = gz;
      sx -= gx; sz -= gz;
    }
    this.n = n * 2;
    for (let i = 0; i < n * 2; i++) { h[i * 2] = sx; h[i * 2 + 1] = sz; const s = i < n ? 2 : -2, k = i % n; sx += s * g2[k * 2]!; sz += s * g2[k * 2 + 1]!; }
  }
  /** Pushes at a point. `inv` turned into this body's own axes and back. */
  push(jx: number, jy: number, jz: number, px: number, py: number, pz: number) {
    if (!this.im) return;
    this.vx += jx * this.im; this.vy += jy * this.im; this.vz += jz * this.im;
    const rx = px - this.x, ry = py - this.y, rz = pz - this.z;
    this.twist(ry * jz - rz * jy, rz * jx - rx * jz, rx * jy - ry * jx);
    this.wx += tw[0]!; this.wy += tw[1]!; this.wz += tw[2]!;
  }
  /** What a turning push does to the spin, left in `tw`. */
  twist(tx: number, ty: number, tz: number) {
    if (this.upright || !this.im) { tw[0] = tw[2] = 0; tw[1] = ty * this.iy; return; }
    const m = this.m, a = (m[0]! * tx + m[3]! * ty + m[6]! * tz) * this.ix, b = (m[1]! * tx + m[4]! * ty + m[7]! * tz) * this.iy, c = (m[2]! * tx + m[5]! * ty + m[8]! * tz) * this.iz;
    tw[0] = m[0]! * a + m[1]! * b + m[2]! * c; tw[1] = m[3]! * a + m[4]! * b + m[5]! * c; tw[2] = m[6]! * a + m[7]! * b + m[8]! * c;
  }
  /** How readily a point of it gives in a direction. */
  give(nx: number, ny: number, nz: number, px: number, py: number, pz: number) {
    if (!this.im) return 0;
    const rx = px - this.x, ry = py - this.y, rz = pz - this.z, tx = ry * nz - rz * ny, ty = rz * nx - rx * nz, tz = rx * ny - ry * nx;
    this.twist(tx, ty, tz);
    return this.im + tx * tw[0]! + ty * tw[1]! + tz * tw[2]!;
  }
  move(dt: number) {
    this.x += this.vx * dt; this.y += this.vy * dt; this.z += this.vz * dt;
    if (!(this.wx || this.wy || this.wz)) return;
    const m = this.m, e = (k: number) => m[k]! * this.wx + m[k + 3]! * this.wy + m[k + 6]! * this.wz, e0 = this.spin(e(0), e(1), e(2)), { qx, qy, qz, qw } = this, x = this.wx * dt / 2, y = this.wy * dt / 2, z = this.wz * dt / 2;
    this.turn(qx + x * qw + y * qz - z * qy, qy + y * qw + z * qx - x * qz, qz + z * qw + x * qy - y * qx, qw - x * qx - y * qy - z * qz);
    // An uneven box that keeps its spin while it turns would gain by it.
    const e1 = this.im ? this.spin(e(0), e(1), e(2)) : 0;
    if (e1 > e0 && e1 > 0) { const k = Math.sqrt(e0 / e1); this.wx *= k; this.wy *= k; this.wz *= k; }
  }
}
const rv = new Float64Array(3), goal = new Float64Array(2), had = new Float64Array(2), give = new Float64Array(2);
/** How fast a point of one moves past the same point of the other, left in `rv`. */
function rel(a: Body, b: Body | null, x: number, y: number, z: number) {
  rv[0] = a.vx + a.wy * (z - a.z) - a.wz * (y - a.y); rv[1] = a.vy + a.wz * (x - a.x) - a.wx * (z - a.z); rv[2] = a.vz + a.wx * (y - a.y) - a.wy * (x - a.x);
  if (!b) return;
  rv[0] -= b.vx + b.wy * (z - b.z) - b.wz * (y - b.y); rv[1] -= b.vy + b.wz * (x - b.x) - b.wx * (z - b.z); rv[2] -= b.vz + b.wx * (y - b.y) - b.wy * (x - b.x);
}
const tw = new Float64Array(3), ga = new Float64Array(3), g2 = new Float64Array(6);

/** The outline of a house, or of anything with `n` sides alike: 4, 6, 8, or round. */
export function outline(n: number, hx: number, hz: number, a = 0): Float64Array {
  const round = n > 8, m = round ? 24 : n, r = round ? 1 : 1 / Math.cos(Math.PI / n), out = new Float64Array(m * 2), c = Math.cos(a), s = Math.sin(a);
  for (let i = 0; i < m; i++) { const t = ((i + 0.5) / m) * 2 * Math.PI, x = Math.cos(t) * r * hx, z = Math.sin(t) * r * hz; out[i * 2] = x * c - z * s; out[i * 2 + 1] = x * s + z * c; }
  return out;
}
export function solid(x: number, z: number, y0: number, y1: number, pts: Float64Array, more: Partial<Solid> = {}): Solid {
  let r = 0;
  for (let i = 0; i < pts.length; i += 2) r = Math.max(r, Math.hypot(pts[i]!, pts[i + 1]!));
  return { x, z, y0, y1, pts, r, taper: 1, snap: Infinity, mass: Infinity, gone: false, ref: null, ...more };
}

/** What `meet` found: which way out, how far, and up to two places where they touch. */
const hit = { nx: 0, nz: 0, d: 0, n: 0, p: new Float64Array(4) };
/** Two outlines. True if they overlap; the way out is for the first of them. */
function meet(ax: number, az: number, A: Float64Array, an: number, bx: number, bz: number, B: Float64Array, bn: number, k: number): boolean {
  const dx = bx - ax, dz = bz - az;
  let best = Infinity, from = 0, edge = 0, ex = 0, ez = 0;
  for (let side = 0; side < 2; side++) {
    const P = side ? B : A, pn = side ? bn : an, Q = side ? A : B, qn = side ? an : bn, pk = side ? k : 1, qk = side ? 1 : k, ox = side ? -dx : dx, oz = side ? -dz : dz;
    for (let i = 0; i < pn; i++) {
      const j = i + 1 < pn ? i + 1 : 0, x0 = P[i * 2]! * pk, z0 = P[i * 2 + 1]! * pk, ux = P[j * 2]! * pk - x0, uz = P[j * 2 + 1]! * pk - z0, l = Math.hypot(ux, uz);
      if (l < 1e-6) continue;
      const nx = uz / l, nz = -ux / l;
      let low = Infinity;
      for (let q = 0; q < qn; q++) { const e = (Q[q * 2]! * qk + ox - x0) * nx + (Q[q * 2 + 1]! * qk + oz - z0) * nz; if (e < low) low = e; }
      if (low >= 0) return false;
      // Slightly in favour of whichever came first, so that it does not flicker between two.
      if (-low < best - 1e-5) { best = -low; from = side; edge = i; ex = nx; ez = nz; }
    }
  }
  // Out of `b`, for `a`.
  hit.nx = from ? ex : -ex; hit.nz = from ? ez : -ez; hit.d = best; hit.n = 0;
  // The touching edge of the other one, cut to the length of this one.
  const P = from ? B : A, pn = from ? bn : an, pk = from ? k : 1, Q = from ? A : B, qn = from ? an : bn, qk = from ? 1 : k, px = from ? bx : ax, pz = from ? bz : az, qx = from ? ax : bx, qz = from ? az : bz;
  const j = edge + 1 < pn ? edge + 1 : 0, x0 = P[edge * 2]! * pk + px, z0 = P[edge * 2 + 1]! * pk + pz, tx = -ez, tz = ex, len = (P[j * 2]! * pk + px - x0) * tx + (P[j * 2 + 1]! * pk + pz - z0) * tz;
  let most = Infinity, at = 0;
  for (let i = 0; i < qn; i++) { const n = i + 1 < qn ? i + 1 : 0, ux = Q[n * 2]! - Q[i * 2]!, uz = Q[n * 2 + 1]! - Q[i * 2 + 1]!, l = Math.hypot(ux, uz) || 1, e = (uz * ex - ux * ez) / l; if (e < most) { most = e; at = i; } }
  const n = at + 1 < qn ? at + 1 : 0;
  let cx = Q[at * 2]! * qk + qx - x0, cz = Q[at * 2 + 1]! * qk + qz - z0, fx = Q[n * 2]! * qk + qx - x0, fz = Q[n * 2 + 1]! * qk + qz - z0, s0 = cx * tx + cz * tz, s1 = fx * tx + fz * tz;
  const cut = (lim: number, sign: number) => {
    const a = (s0 - lim) * sign, b = (s1 - lim) * sign;
    if (a <= 0 && b <= 0) return true;
    if (a > 0 && b > 0) return false;
    const t = a / (a - b), x = cx + (fx - cx) * t, z = cz + (fz - cz) * t;
    if (a > 0) { cx = x; cz = z; s0 = lim; } else { fx = x; fz = z; s1 = lim; }
    return true;
  };
  if (cut(Math.max(len, 0), 1) && cut(Math.min(len, 0), -1)) {
    if (cx * ex + cz * ez < 0) { hit.p[0] = cx + x0; hit.p[1] = cz + z0; hit.n = 1; }
    if (fx * ex + fz * ez < 0 && Math.hypot(fx - cx, fz - cz) > 0.02) { hit.p[hit.n * 2] = fx + x0; hit.p[hit.n * 2 + 1] = fz + z0; hit.n++; }
  }
  if (!hit.n) { hit.p[0] = Q[at * 2]! * qk + qx; hit.p[1] = Q[at * 2 + 1]! * qk + qz; hit.n = 1; }
  return true;
}

/** Whether a point, with some room round it, is inside somebody's outline; if so how to get out of it. */
export function inside(b: Body, x: number, z: number, room: number, out: { nx: number; nz: number; d: number }): boolean {
  // Nearest side of the box in its own frame: right for people, who are round.
  let best = -Infinity;
  const dx = x - b.x, dz = z - b.z;
  for (let i = 0; i < b.n; i++) {
    const j = i + 1 < b.n ? i + 1 : 0, ux = b.hull[j * 2]! - b.hull[i * 2]!, uz = b.hull[j * 2 + 1]! - b.hull[i * 2 + 1]!, l = Math.hypot(ux, uz);
    if (l < 1e-6) continue;
    const nx = uz / l, nz = -ux / l, e = (dx - b.hull[i * 2]!) * nx + (dz - b.hull[i * 2 + 1]!) * nz - room;
    if (e >= 0) return false;
    if (e > best) { best = e; out.nx = nx; out.nz = nz; out.d = -e; }
  }
  return best > -Infinity;
}

/** Everything that moves, and what it can run into. */
export class Crash {
  readonly bodies: Body[] = [];
  gravity = 9.8;
  /** Adds whatever stands near a body to the list. */
  near: (b: Body, reach: number, out: Solid[]) => void = () => {};
  /** Lie of the land under a body: height, and slope along x and z. */
  ground: (b: Body, out: Float64Array) => void = (_b, o) => { o[0] = o[1] = o[2] = 0; };
  /** Somebody touched something. Say false to let it pass through. */
  onTouch: (t: Touch) => void = () => {};
  private t: Touch = { a: null as unknown as Body, b: null, s: null, j: 0, v: 0, slide: 0, x: 0, y: 0, z: 0, nx: 0, ny: 0, nz: 0, broke: false };
  private lists = new Map<number, Solid[]>();
  private land = new Map<number, Float64Array>();

  add(b: Body) { this.bodies.push(b); return b; }
  remove(b: Body) { const i = this.bodies.indexOf(b); if (i >= 0) this.bodies.splice(i, 1); this.lists.delete(b.id); this.land.delete(b.id); }
  clear() { this.bodies.length = 0; this.lists.clear(); this.land.clear(); }

  step(dt: number) {
    if (!(dt > 0)) return;
    const B = this.bodies;
    let fast = 0;
    for (const b of B) {
      if (!b.awake) continue;
      const v = Math.hypot(b.vx, b.vy, b.vz);
      fast = Math.max(fast, v + Math.hypot(b.wx, b.wy, b.wz) * b.r * 0.5);
      if (b.im) {
        let l = this.lists.get(b.id);
        if (!l) this.lists.set(b.id, (l = []));
        l.length = 0;
        if (!b.kin) this.near(b, b.r + v * dt * 1.3 + 1, l);
        if (!b.upright && !b.kin) { let g = this.land.get(b.id); if (!g) this.land.set(b.id, (g = new Float64Array(5))); this.ground(b, g); g[3] = b.x; g[4] = b.z; }
      }
    }
    const n = Math.min(90, Math.max(1, Math.ceil(dt / TICK - 1e-6), Math.ceil((fast * dt) / STRIDE))), h = dt / n;
    for (let i = 0; i < n; i++) this.tick(h);
  }
  private tick(h: number) {
    const B = this.bodies;
    for (const b of B) {
      if (!b.awake) continue;
      if (!b.kin && !b.upright && b.im) b.vy -= this.gravity * h;
      b.move(h);
    }
    for (let i = 0; i < B.length; i++) for (let j = i + 1; j < B.length; j++) this.pair(B[i]!, B[j]!);
    for (const b of B) {
      if (!b.awake || !b.im || b.kin) continue;
      const l = this.lists.get(b.id);
      if (l) for (let i = 0; i < l.length; i++) if (!l[i]!.gone) this.wall(b, l[i]!);
      if (!b.upright) this.rest(b, h);
    }
  }

  private pair(a: Body, b: Body) {
    if ((!a.awake && !b.awake) || (!a.im && !b.im) || a.ghost || b.ghost || (a.kin && b.kin)) return;
    const dx = b.x - a.x, dz = b.z - a.z, r = a.r + b.r;
    if (dx * dx + dz * dz > r * r) return;
    const top = Math.min(a.y + a.hi, b.y + b.hi), foot = Math.max(a.y + a.lo, b.y + b.lo), tall = top - foot;
    if (tall <= 0.02 || !meet(a.x, a.z, a.hull, a.n, b.x, b.z, b.hull, b.n, 1)) return;
    let { nx, nz, d } = hit, ny = 0;
    // One on top of the other.
    if (tall < d * 0.8) { ny = a.y > b.y ? 1 : -1; nx = nz = 0; d = tall; }
    // A sleeper is as good as fixed until it has been hit; a push shares out by weight.
    const w = a.im + b.im, ka = a.im / w, kb = b.im / w;
    a.x += nx * d * ka; a.y += ny * d * ka; a.z += nz * d * ka;
    b.x -= nx * d * kb; b.y -= ny * d * kb; b.z -= nz * d * kb;
    this.bump(a, b, null, nx, ny, nz, (top + foot) / 2, Infinity);
  }
  private wall(b: Body, s: Solid) {
    const dx = s.x - b.x, dz = s.z - b.z, r = s.r + b.r, lo = b.y + b.lo, hi = b.y + b.hi;
    if (dx * dx + dz * dz > r * r || s.y1 <= lo + (s.snap < Infinity ? 0.1 : STEP) || s.y0 >= hi) return;
    const at = (y: number) => 1 + (s.taper - 1) * Math.min(1, Math.max(0, (y - s.y0) / (s.y1 - s.y0 || 1))), k = s.taper === 1 ? 1 : Math.max(at(lo), at(hi));
    if (!meet(b.x, b.z, b.hull, b.n, s.x, s.z, s.pts, s.pts.length / 2, k)) return;
    let { nx, nz, d } = hit, ny = 0;
    const under = hi - s.y0, over = s.y1 - lo;
    if (under < d && under < 1) { ny = -1; nx = nz = 0; d = under; } else if (over < d && over < 0.8) { ny = 1; nx = nz = 0; d = over; }
    const y = (Math.max(lo, s.y0) + Math.min(hi, s.y1)) / 2;
    if (s.snap < Infinity && -(b.vx * nx + b.vy * ny + b.vz * nz) > s.snap) { s.gone = true; this.bump(b, null, s, nx, ny, nz, y, s.mass); return; }
    b.x += nx * d; b.y += ny * d; b.z += nz * d;
    this.bump(b, null, s, nx, ny, nz, y, Infinity);
  }

  /** Impulses at the places `meet` found. `mass` is for something standing about loose. */
  private bump(a: Body, b: Body | null, s: Solid | null, nx: number, ny: number, nz: number, y: number, mass: number) {
    const t = this.t, n = hit.n, im = mass < Infinity ? 1 / mass : 0, e = s ? a.bounce : Math.min(a.bounce, b!.bounce), mu = b ? Math.min(a.grip, b.grip) : a.grip * 0.8;
    let sum = 0, fast = 0, slide = 0, sx = 0, sz = 0;
    const px = (i: number) => hit.p[i * 2]!, pz = (i: number) => hit.p[i * 2 + 1]!;
    for (let i = 0; i < n; i++) {
      rel(a, b, px(i), y, pz(i));
      const vn = rv[0]! * nx + rv[1]! * ny + rv[2]! * nz;
      goal[i] = vn < -1.5 ? -e * vn : 0; had[i] = 0;
      if (-vn > fast) fast = -vn;
      give[i] = a.give(nx, ny, nz, px(i), y, pz(i)) + (b ? b.give(nx, ny, nz, px(i), y, pz(i)) : im);
    }
    if (!fast) return;
    // Two places at once settle between them who carries what, or a square hit would send the car spinning.
    for (let round = im || n < 2 ? 1 : 10; round > 0; round--) for (let i = 0; i < (im ? 1 : n); i++) {
      rel(a, b, px(i), y, pz(i));
      const j = Math.max(-had[i]!, (goal[i]! - (rv[0]! * nx + rv[1]! * ny + rv[2]! * nz)) / give[i]!);
      had[i]! += j;
      a.push(j * nx, j * ny, j * nz, px(i), y, pz(i));
      b?.push(-j * nx, -j * ny, -j * nz, px(i), y, pz(i));
    }
    for (let i = 0; i < n; i++) {
      const j = had[i]!;
      sum += j; sx += px(i) * j; sz += pz(i) * j;
      if (!j || im) continue;
      // Rubbing.
      rel(a, b, px(i), y, pz(i));
      const w = rv[0]! * nx + rv[1]! * ny + rv[2]! * nz, tx = rv[0]! - nx * w, ty = rv[1]! - ny * w, tz = rv[2]! - nz * w, v = Math.hypot(tx, ty, tz);
      if (v < 1e-4) continue;
      slide = Math.max(slide, v);
      const ux = tx / v, uy = ty / v, uz = tz / v, f = Math.min(mu * j, v / (a.give(ux, uy, uz, px(i), y, pz(i)) + (b ? b.give(ux, uy, uz, px(i), y, pz(i)) : 0)));
      a.push(-f * ux, -f * uy, -f * uz, px(i), y, pz(i));
      b?.push(f * ux, f * uy, f * uz, px(i), y, pz(i));
    }
    if (!sum) return;
    // Leaning on something is not being hit by it, or nothing that came to rest against a kerb would ever sleep.
    for (const q of [a, b]) if (q?.im) { if (fast > 0.35) q.wake(); else if (!q.awake) q.vx = q.vy = q.vz = q.wx = q.wy = q.wz = 0; }
    t.a = a; t.b = b; t.s = s; t.j = sum; t.v = fast; t.slide = slide; t.x = sx / sum; t.y = y; t.z = sz / sum; t.nx = nx; t.ny = ny; t.nz = nz; t.broke = im > 0;
    this.onTouch(t);
  }

  /** Falling, landing, sliding and coming to rest. */
  private rest(b: Body, h: number) {
    const g = this.land.get(b.id);
    if (!g) return;
    const sx = g[1]!, sz = g[2]!, l = 1 / Math.hypot(sx, 1, sz), nx = -sx * l, ny = l, nz = -sz * l, m = b.m;
    let deep = 0, fast = 0, sum = 0;
    for (let i = 0; i < 8; i++) {
      const u = i & 1 ? b.hx : -b.hx, v = i & 2 ? b.hy : -b.hy, w = i & 4 ? b.hz : -b.hz, px = b.x + m[0]! * u + m[1]! * v + m[2]! * w, py = b.y + m[3]! * u + m[4]! * v + m[5]! * w, pz = b.z + m[6]! * u + m[7]! * v + m[8]! * w;
      const d = g[0]! + sx * (px - g[3]!) + sz * (pz - g[4]!) - py;
      if (d <= 0) continue;
      deep = Math.max(deep, d);
      const vel = (k: 0 | 1 | 2) => k === 0 ? b.vx + b.wy * (pz - b.z) - b.wz * (py - b.y) : k === 1 ? b.vy + b.wz * (px - b.x) - b.wx * (pz - b.z) : b.vz + b.wx * (py - b.y) - b.wy * (px - b.x);
      let rx = vel(0), ry = vel(1), rz = vel(2);
      const vn = rx * nx + ry * ny + rz * nz;
      if (vn >= 0) continue;
      const j = (-(1 + (vn < -2.5 ? b.bounce : 0)) * vn) / b.give(nx, ny, nz, px, py, pz);
      b.push(j * nx, j * ny, j * nz, px, py, pz);
      sum += j; if (-vn > fast) fast = -vn;
      rx = vel(0); ry = vel(1); rz = vel(2);
      const q = rx * nx + ry * ny + rz * nz, tx = rx - q * nx, ty = ry - q * ny, tz = rz - q * nz, s = Math.hypot(tx, ty, tz);
      if (s < 1e-5) continue;
      const f = Math.min(b.grip * j, s / b.give(tx / s, ty / s, tz / s, px, py, pz));
      b.push((-f * tx) / s, (-f * ty) / s, (-f * tz) / s, px, py, pz);
    }
    b.grounded = deep > 0;
    if (deep > 0.004) b.y += (deep - 0.004) * ny;
    if (fast > 2.5) { const t = this.t; t.a = b; t.b = null; t.s = null; t.j = sum; t.v = fast; t.slide = Math.hypot(b.vx, b.vz); t.x = b.x; t.y = b.y + b.lo; t.z = b.z; t.nx = nx; t.ny = ny; t.nz = nz; t.broke = false; this.onTouch(t); }
    if (b.grounded) {
      // Rolling and rocking die down.
      const k = Math.exp(-h * 1.6); b.wx *= k; b.wy *= k; b.wz *= k;
      const v2 = b.vx * b.vx + b.vy * b.vy + b.vz * b.vz, w2 = b.wx * b.wx + b.wy * b.wy + b.wz * b.wz;
      b.still = v2 < 0.06 && w2 < 0.08 ? b.still + h : 0;
      if (b.still > 0.5) { b.awake = false; b.vx = b.vy = b.vz = b.wx = b.wy = b.wz = 0; }
    } else b.still = 0;
  }
}

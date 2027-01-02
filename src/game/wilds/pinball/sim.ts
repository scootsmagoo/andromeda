import { BUMP, BUMPERS, DECK, DROPS, FLIPPERS, FOOT, GATE, R, ROLLS, SCOOP, WAIT, WALLS, WAYS, type FlipperPlan, type P3, type RollId, type Wall } from './plan';

/** Turns a second, metres a second per second down the table, and the same straight down for ramps and falls. A real table made twelve kilometres long at half the pace. */
export const HZ = 480, PULL = 2600, DROP = 11000, FASTEST = 13500;
const H = 1 / HZ;

/** A smooth way through some points, as many short straight ones. */
export class Track {
  readonly p: Float64Array; readonly s: Float64Array; readonly n: number; readonly long: number;
  constructor(pts: readonly P3[], per = 10) {
    const m = pts.length, n = (this.n = (m - 1) * per + 1), p = (this.p = new Float64Array(n * 3)), at = (i: number) => pts[Math.max(0, Math.min(m - 1, i))]!;
    for (let i = 0; i < n; i++) { const k = Math.min(m - 2, Math.floor(i / per)), t = i / per - k, a = at(k - 1), b = at(k), c = at(k + 1), d = at(k + 2); for (let j = 0; j < 3; j++) p[i * 3 + j] = 0.5 * (2 * b[j]! + (c[j]! - a[j]!) * t + (2 * a[j]! - 5 * b[j]! + 4 * c[j]! - d[j]!) * t * t + (3 * b[j]! - a[j]! - 3 * c[j]! + d[j]!) * t * t * t); }
    this.s = new Float64Array(n); for (let i = 1; i < n; i++) this.s[i] = this.s[i - 1]! + Math.hypot(p[i * 3]! - p[i * 3 - 3]!, p[i * 3 + 1]! - p[i * 3 - 2]!, p[i * 3 + 2]! - p[i * 3 - 1]!);
    this.long = this.s[n - 1]!;
  }
  /** Place and direction `s` metres along. */
  at(s: number, o: { x: number; y: number; z: number }, t?: { x: number; y: number; z: number }) {
    const S = this.s, p = this.p; let a = 0, b = this.n - 1; while (b - a > 1) { const m = (a + b) >> 1; if (S[m]! <= s) a = m; else b = m; }
    const l = S[b]! - S[a]! || 1, f = Math.max(0, Math.min(1, (s - S[a]!) / l)), i = a * 3, j = b * 3;
    o.x = p[i]! + (p[j]! - p[i]!) * f; o.y = p[i + 1]! + (p[j + 1]! - p[i + 1]!) * f; o.z = p[i + 2]! + (p[j + 2]! - p[i + 2]!) * f;
    if (t) { t.x = (p[j]! - p[i]!) / l; t.y = (p[j + 1]! - p[i + 1]!) / l; t.z = (p[j + 2]! - p[i + 2]!) / l; }
  }
}
export const TRACKS = WAYS.map((w) => new Track(w.pts));

/** 0 is the player. */
export interface Ball {
  who: number; x: number; y: number; z: number; vx: number; vy: number; vz: number; lvl: 0 | 1;
  /** On a ramp or wire: which, how far along, how fast. */ way: number; s: number; v: number; made: boolean;
  /** Down the hole, or behind the scenes: does nothing until told. */ held: boolean;
  /** Still in the plunger lane. */ lane: boolean; /** Coming out through the gate. */ gate: boolean;
  /** Thrown back into play. */ kick?: boolean;
  /** Just struck by a flipper. */ hot?: boolean;
  /** Seconds without going anywhere. */ still: number; /** How it has rolled, for whoever draws it: a quaternion. */ q: [number, number, number, number];
}
export interface Flipper { p: FlipperPlan; a: number; w: number; on: boolean }
export type Hit =
  | { t: 'bumper' | 'sling' | 'drop' | 'gold' | 'gem'; id: number; b: Ball; v: number } | { t: 'roll'; id: RollId; b: Ball; v: number } | { t: 'ramp'; id: number; b: Ball } | { t: 'rampIn' | 'rampBack' | 'rampOut'; id: number; b: Ball } | { t: 'scoop'; b: Ball } | { t: 'drain'; b: Ball } | { t: 'flip'; id: number; on: boolean } | { t: 'knock'; b: Ball; v: number; soft: boolean } | { t: 'clack'; b: Ball; o: Ball; v: number } | { t: 'fell'; b: Ball } | { t: 'laneBack'; b: Ball } | { t: 'out'; b: Ball };

/** What there is to aim at. A shot that is nearly right is helped to be right: nobody can see it, and everybody plays better for it. */
const AIMS: [number, number][] = [[-2520, -700], [-1490, -650], [-520, -1000], [380, -1150], [1330, -800], [2520, -700]], HELP = 0.075;

/** What a wall gives back of a hard blow. */
const GIVE = { wall: 0.42, rubber: 0.62, sling: 0.6, drop: 0.3, gold: 0.5, gem: 0.5, gate: 0.25, ramp: 0.35, post: 0.5 } as const;
const tmp = { x: 0, y: 0, z: 0 }, dir = { x: 0, y: 0, z: 0 };
interface Box { w: Wall; x0: number; x1: number; z0: number; z1: number; dx: number; dz: number; l2: number }

const up = (f: Flipper) => f.on && f.w !== 0;
/** The table and every ball on it. Knows how things move and what they bump into, and nothing at all about points. */
export class Sim {
  readonly balls: Ball[] = [];
  readonly flippers: Flipper[] = FLIPPERS.map((p) => ({ p, a: p.rest, w: 0, on: false }));
  /** Which of the four targets are down. */ readonly down = [false, false, false, false];
  /** Nobody home in the flippers; nor in the one in the gallery. */ dead = false; shut = false;
  /** Leaves one of them on, for whoever wants the kick at the bottom left. */ kickback = false;
  private boxes: Box[] = WALLS.map((w) => ({ w, x0: Math.min(w.a[0], w.b[0]) - w.r - R, x1: Math.max(w.a[0], w.b[0]) + w.r + R, z0: Math.min(w.a[1], w.b[1]) - w.r - R, z1: Math.max(w.a[1], w.b[1]) + w.r + R, dx: w.b[0] - w.a[0], dz: w.b[1] - w.a[1], l2: (w.b[0] - w.a[0]) ** 2 + (w.b[1] - w.a[1]) ** 2 }));
  private spare = 0; private rng: () => number;
  constructor(private on: (h: Hit) => void, rng: () => number = Math.random) { this.rng = rng; }

  add(who: number, x: number = WAIT[0], z: number = WAIT[1], vx = 0, vz = 0): Ball {
    const b: Ball = { who, x, y: 0, z, vx, vy: 0, vz, lvl: 0, way: -1, s: 0, v: 0, made: false, held: false, lane: x > 2800, gate: false, still: 0, q: [0, 0, 0, 1] }; this.balls.push(b); return b;
  }
  drop(b: Ball) { const i = this.balls.indexOf(b); if (i >= 0) this.balls.splice(i, 1); }
  clear() { this.balls.length = 0; }
  flip(side: 0 | 1, on: boolean) { let any = false; this.flippers.forEach((f, i) => { if (f.p.side !== side || f.on === on) return; f.on = on; if (!any && !this.dead) { any = true; this.on({ t: 'flip', id: i, on }); } }); }
  /** Lets go of the plunger, pulled back so far (0 to 1). */
  plunge(k: number) { let any = false; for (const b of this.balls) if (b.lane && b.z > WAIT[1] - 90 && Math.abs(b.vz) < 400) { b.vz = -(3200 + 8600 * Math.min(1, Math.max(0, k))); any = true; } return any; }
  get waiting() { return this.balls.find((b) => b.lane && b.z > WAIT[1] - 90 && Math.abs(b.vz) < 400) ?? null; }
  nudge(dx: number, dz: number) { for (const b of this.balls) if (b.way < 0 && !b.held) { b.vx += dx; b.vz += dz; } }
  /** Out of the hole again. */
  spit(b: Ball) { b.held = false; b.lvl = 0; b.x = SCOOP[0] + 30; b.z = SCOOP[1] + 330; b.y = 0; b.vx = 330 + 160 * this.rng(); b.vz = 2300; }

  step(dt: number) { this.spare = Math.min(this.spare + dt, 0.1); while (this.spare >= H) { this.spare -= H; this.tick(); } }
  private tick() {
    for (const f of this.flippers) {
      // A coil pulls it up hard and stops dead; a spring brings it back.
      const up = f.on && !this.dead && !(this.shut && f.p.lvl), to = up ? f.p.up : f.p.rest, way = Math.sign(f.p.up - f.p.rest) * (up ? 1 : -1), top = up ? 10.6 : 9; f.w += way * (up ? 420 : 190) * H; if (Math.abs(f.w) > top) f.w = way * top;
      f.a += f.w * H; if ((to - f.a) * way <= 0) { f.a = to; f.w = 0; }
    }
    for (let i = this.balls.length - 1; i >= 0; i--) { const b = this.balls[i]; if (b && !b.held) this.move(b); }
    for (let i = 0; i < this.balls.length; i++) for (let j = i + 1; j < this.balls.length; j++) this.meet(this.balls[i]!, this.balls[j]!);
  }
  private meet(a: Ball, b: Ball) {
    if (a.held || b.held || a.way >= 0 || b.way >= 0 || a.lvl !== b.lvl || Math.abs(a.y - b.y) > R) return; const dx = b.x - a.x, dz = b.z - a.z, d2 = dx * dx + dz * dz; if (d2 >= 4 * R * R) return;
    const d = Math.sqrt(d2) || 1, nx = d2 ? dx / d : 1, nz = d2 ? dz / d : 0, k = (2 * R - d) / 2; a.x -= nx * k; a.z -= nz * k; b.x += nx * k; b.z += nz * k;
    const v = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz; if (v <= 0) return; const j = v * 0.96; a.vx -= nx * j; a.vz -= nz * j; b.vx += nx * j; b.vz += nz * j; if (v > 250) this.on({ t: 'clack', b: a, o: b, v });
  }
  private move(b: Ball) {
    if (b.way >= 0) return this.ride(b);
    const x0 = b.x, z0 = b.z; b.vz += PULL * H;
    // Not much slows a steel ball, but something does.
    const drag = 1 - 0.05 * H; b.vx *= drag; b.vz *= drag;
    const sp = Math.hypot(b.vx, b.vz); if (sp > FASTEST) { b.vx *= FASTEST / sp; b.vz *= FASTEST / sp; }
    b.x += b.vx * H; b.z += b.vz * H; this.roll(b, (b.x - x0) / R, (b.z - z0) / R);
    if (b.y > 0 && b.lvl === 0) { b.vy -= DROP * H; b.y += b.vy * H; if (b.y <= 0) { b.y = 0; const v = -b.vy; b.vy = v > 700 ? v * 0.28 : 0; if (v > 700) this.on({ t: 'knock', b, v: v * 0.6, soft: false }); } }
    else if (b.lvl === 1) b.y = DECK;
    this.walls(b); if (b.y < 260 || b.lvl === 1) { if (b.lvl === 0) this.bumpers(b); this.paddles(b); }
    if (b.lvl === 1) { if (b.z > -3440) { b.lvl = 0; b.y = DECK - 1; b.vy = 0; b.vz = Math.min(b.vz, 700); this.on({ t: 'fell', b }); } return; }
    if (b.lane && b.x < 2790 && b.z < -2900) { b.lane = false; this.on({ t: 'out', b }); }
    if (b.hot && b.z < 3700) { b.hot = false; this.aid(b); }
    if (b.y > 100) return;
    for (const r of ROLLS) if (b.x > r.x0 && b.x < r.x1 && (z0 - r.z) * (b.z - r.z) < 0 && (!r.up || b.vz < 0)) this.on({ t: 'roll', id: r.id, b, v: Math.abs(b.vz) });
    if (Math.hypot(b.x - SCOOP[0], b.z - SCOOP[1]) < 175) { b.held = true; b.vx = b.vz = 0; this.on({ t: 'scoop', b }); return; }
    // Behind the targets there is nothing but works. Nobody is meant to be in there.
    if (b.y < 1 && b.z < -1620 && b.z > -1980 + Math.abs(b.x) * 0.183 && Math.abs(b.x) < 1000) this.spit(b);
    for (const w of WAYS) {
      const m = w.mouth, dx = b.x - m.at[0], dz = b.z - m.at[1], along = dx * m.dir[0] + dz * m.dir[1], off = Math.abs(dx * m.dir[1] - dz * m.dir[0]), v = b.vx * m.dir[0] + b.vz * m.dir[1];
      if (along > 0 && along < 400 && off < m.half - R + 60 && v > 0) { b.way = w.id; b.s = along; b.v = Math.hypot(b.vx, b.vz) * 0.35 + v * 0.65; b.made = false; this.on({ t: 'rampIn', id: w.id, b }); return; }
    }
    if (b.z > 5330 && Math.abs(b.x) < 1000) { b.held = true; this.on({ t: 'drain', b }); return; }
    if (b.z > FOOT + 500 || b.z < -6600 || Math.abs(b.x) > 4000 || !Number.isFinite(b.x + b.z)) { b.x = 0; b.z = 5400; b.held = true; this.on({ t: 'drain', b }); return; }
    // The table shakes itself when a ball will not come down.
    const asleep = Math.hypot(b.vx, b.vz) < 60 && !(b.lane && b.z > 4500) && !this.flippers.some((f) => f.on); b.still = asleep ? b.still + H : Math.max(0, b.still - H * 0.3);
    if (b.still > 2.5) { b.still = 0; const a = this.rng() * 6.283; b.vx += Math.cos(a) * 1500; b.vz += -900 + Math.sin(a) * 900; }
    if (b.kick) { if (!b.lane && b.x > -2290) b.kick = false; }
    if (this.kickback && b.x < -2300 && b.z > 3900 && b.vz > 0 && !b.lane) { b.vz = -9200; b.vx = 0; b.x = -2545; b.kick = true; this.kickback = false; this.on({ t: 'sling', id: 2, b, v: 9000 }); }
  }
  private aid(b: Ball) {
    const v = Math.hypot(b.vx, b.vz), a = Math.atan2(b.vx, -b.vz); if (v < 5000 || b.vz > 0) return; let turn = 9, n = 0;
    // Whichever of the four are still standing.
    for (let i = 0; i < 4; i++) if (!this.down[i]) { n++; if (n === 1 || this.rng() < 1 / n) AIMS[2]![0] = (DROPS[i]![0][0] + DROPS[i]![1][0]) / 2; }
    for (const [x, z] of AIMS) { const far = Math.hypot(x - b.x, z - b.z), t = far / (v * 0.93), want = Math.atan2(x - b.x, b.z - z + 0.5 * PULL * t * t); if (Math.abs(want - a) < Math.abs(turn)) turn = want - a; }
    if (Math.abs(turn) > HELP) return; const k = a + turn * 0.8; b.vx = Math.sin(k) * v; b.vz = -Math.cos(k) * v;
  }
  private ride(b: Ball) {
    const T = TRACKS[b.way]!, w = WAYS[b.way]!, x = b.x, z = b.z; T.at(b.s, tmp, dir); b.v += (PULL * dir.z - DROP * dir.y) * H; b.v *= 1 - 0.1 * H; if (b.made) b.v = Math.min(Math.max(b.v, 1500), 5200);
    b.s += b.v * H;
    if (b.s <= 0) { const m = w.mouth; b.way = -1; b.x = m.at[0] - m.dir[0] * 5; b.z = m.at[1] - m.dir[1] * 5; b.y = 0; b.vx = m.dir[0] * b.v; b.vz = m.dir[1] * b.v; this.on({ t: 'rampBack', id: w.id, b }); return; }
    if (!b.made && b.s > w.made) { b.made = true; this.on({ t: 'ramp', id: w.id, b }); }
    T.at(Math.min(b.s, T.long), tmp, dir); b.x = tmp.x; b.y = tmp.y; b.z = tmp.z; b.vx = dir.x * b.v; b.vz = dir.z * b.v; b.vy = 0; this.roll(b, (b.x - x) / R, (b.z - z) / R);
    if (b.s >= T.long) { b.way = -1; b.lvl = w.to; b.y = w.to ? DECK : tmp.y; const v = Math.min(b.v, 1500); b.vx = dir.x * v; b.vz = dir.z * v; b.vy = 0; this.on({ t: 'rampOut', id: w.id, b }); }
  }
  private roll(b: Ball, dx: number, dz: number) {
    const a = Math.hypot(dx, dz); if (a < 1e-6) return; const s = Math.sin(a / 2) / a, c = Math.cos(a / 2), ux = dz * s, uz = -dx * s, [x, y, z, w] = b.q;
    const X = c * x + ux * w - uz * y, Y = c * y + uz * x - ux * z, Z = c * z + uz * w + ux * y, W = c * w - ux * x - uz * z, l = 1 / Math.hypot(X, Y, Z, W); b.q[0] = X * l; b.q[1] = Y * l; b.q[2] = Z * l; b.q[3] = W * l;
  }
  private walls(b: Ball) {
    const high = b.lvl === 0 && b.y > 330; let near = false;
    for (let i = 0; i < this.boxes.length; i++) {
      const B = this.boxes[i]!; if (b.x < B.x0 || b.x > B.x1 || b.z < B.z0 || b.z > B.z1) continue; const w = B.w; if (w.lvl !== b.lvl || (high && w.h < 300)) continue;
      if (w.kind === 'drop' && this.down[w.id]) continue;
      let t = ((b.x - w.a[0]) * B.dx + (b.z - w.a[1]) * B.dz) / B.l2; t = t < 0 ? 0 : t > 1 ? 1 : t; const px = b.x - w.a[0] - B.dx * t, pz = b.z - w.a[1] - B.dz * t, d2 = px * px + pz * pz, r = w.r + R; if (d2 >= r * r) continue;
      if (w.kind === 'gate') { near = true; if (b.gate) continue; const side = (b.x - GATE[0][0]) * B.dz - (b.z - GATE[0][1]) * B.dx; if (side < 0) { b.gate = true; continue; } }
      const d = Math.sqrt(d2) || 1, nx = px / d, nz = pz / d, vn = this.push(b, nx, nz, r - d, GIVE[w.kind], w.kind === 'wall' ? 0.015 : 0.05);
      if (vn < 0) {
        if (w.kind === 'sling' && vn < -260 && t > 0.08 && t < 0.92 && !this.dead) { b.vx += nx * 3300; b.vz += nz * 3300; this.on({ t: 'sling', id: w.id, b, v: -vn }); }
        else if (w.kind === 'drop' && vn < -200) { this.down[w.id] = true; this.on({ t: 'drop', id: w.id, b, v: -vn }); }
        else if ((w.kind === 'gold' || w.kind === 'gem') && vn < -200) this.on({ t: w.kind, id: w.id, b, v: -vn });
        else if (vn < -500) this.on({ t: 'knock', b, v: -vn, soft: w.kind === 'rubber' || w.kind === 'post' });
      }
    }
    if (!near) b.gate = false;
  }
  /** Out of something solid, and back off it. Returns how fast it was going in, less than nothing if it was. */
  private push(b: Ball, nx: number, nz: number, deep: number, give: number, rub: number, wx = 0, wz = 0): number {
    b.x += nx * deep; b.z += nz * deep; const rx = b.vx - wx, rz = b.vz - wz, vn = rx * nx + rz * nz; if (vn >= 0) return vn;
    // A soft landing does not bounce, or nothing would ever lie still on a flipper.
    const e = give * Math.min(1, Math.max(0, (-vn - 90) / 700)), tx = rx - vn * nx, tz = rz - vn * nz; b.vx = wx + tx * (1 - rub * Math.min(1, -vn / 300)) - vn * e * nx; b.vz = wz + tz * (1 - rub * Math.min(1, -vn / 300)) - vn * e * nz; return vn;
  }
  private bumpers(b: Ball) {
    for (let i = 0; i < BUMPERS.length; i++) {
      const [x, z] = BUMPERS[i]!, dx = b.x - x, dz = b.z - z, r = BUMP + R, d2 = dx * dx + dz * dz; if (d2 >= r * r) continue; const d = Math.sqrt(d2) || 1, nx = dx / d, nz = dz / d, vn = this.push(b, nx, nz, r - d, 0.3, 0);
      if (this.dead) continue; const out = b.vx * nx + b.vz * nz, want = 4300 + 700 * this.rng(); if (out < want) { b.vx += nx * (want - out); b.vz += nz * (want - out); } this.on({ t: 'bumper', id: i, b, v: Math.abs(vn) });
    }
  }
  private paddles(b: Ball) {
    for (const f of this.flippers) {
      const p = f.p; if (p.lvl !== b.lvl) continue; const x = b.x - p.at[0], z = b.z - p.at[1], reach = p.len + p.r0 + R; if (x * x + z * z > reach * reach) continue;
      const c = Math.cos(f.a), s = Math.sin(f.a); let t = (x * c + z * s) / p.len; t = t < 0 ? 0 : t > 1 ? 1 : t; const r = p.r0 + (p.r1 - p.r0) * t + R, qx = c * p.len * t, qz = s * p.len * t, dx = x - qx, dz = z - qz, d2 = dx * dx + dz * dz; if (d2 >= r * r) continue;
      const d = Math.sqrt(d2) || 1, nx = dx / d, nz = dz / d, cx = qx + nx * (r - R), cz = qz + nz * (r - R), fast = p.lvl ? 0.62 : 1, wx = -f.w * cz * fast, wz = f.w * cx * fast;
      const vn = this.push(b, nx, nz, r - d, f.on ? 0.42 : 0.5, 0.03, wx, wz); if (up(f) && b.vz < -4500 && !p.lvl) b.hot = true; if (vn < -500) this.on({ t: 'knock', b, v: -vn, soft: true });
    }
  }
}

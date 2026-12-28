import { clamp, lerp } from '../core/math';
import { Rng, hash32 } from '../core/rng';
import { Bulk, outOf3, turned, type Frame, type P3 } from './bulk';

/**
 * A ship of the sort that floats, or did: in two pieces on the bed, leaning, with holds, a corridor, cabins, an engine room and
 * a room somebody locked. In the ship's own metres the keel is y 0, the bow is towards -z and x goes across. Everything solid is
 * a panel, and the panels are what is drawn, so nothing can be swum through that looks shut or the other way about. Pure.
 */

export type Rig = 'steel' | 'timber';
export type Dweller = 'eels' | 'jellies' | 'crabs';
export type PanelKind = 'hull' | 'deck' | 'bulk' | 'wall' | 'house';
/** Ship's metres. */
export interface Panel { stern: boolean; kind: PanelKind; x0: number; x1: number; y0: number; y1: number; z0: number; z1: number; id?: string }
interface Gap { a0: number; a1: number; b0: number; b1: number }
export interface Lines { L: number; B: number; D: number; rig: Rig; /** Top of the floor of the holds, of the deck between, and of the house. */ low: number; tween: number; house: number; bridge: number; cut: number; b1: number; b2: number; b3: number; end: number }
export interface Crated { stern: boolean; x: number; z: number; r: number; /** Patch metres: where it lies, and what it goes up through. */ at: P3; path: P3[]; rare: boolean }
export interface Fitting { stern: boolean; x: number; y: number; z: number; r: number; at: P3; k: string }
export interface SunkPlan {
  rig: Rig; lines: Lines; panels: Panel[]; solids: Bulk; bow: Frame; stern: Frame;
  /** Frame of a panel or fitting. */ frame(stern: boolean): Frame;
  cargo: Crated[]; fittings: Fitting[]; spot: Record<'safe' | 'log' | 'bell' | 'strong' | 'engine' | 'strongroom' | 'pocket' | 'peak', P3>; lockers: P3[];
  /** Ways in, patch metres. */ ways: P3[]; dens: { at: P3; out: P3 }[]; lodger: Dweller;
  /** Where the air is, ship's metres of the stern piece, and the level it stands at, patch metres. */ pocket: { x: number; z: number; hx: number; hz: number; level: number };
  /** The hole in her side that did for her. */ breach: { x: number; y: number; z: number; r: number; side: 1 | -1 };
  rivals: boolean; berth: P3; hatches: { stern: boolean; x0: number; x1: number; z0: number; z1: number }[]; posts: { stern: boolean; a: [number, number, number]; b: [number, number, number]; r: number; r2: number }[]; cabins: { stern: boolean; x0: number; x1: number; z0: number; z1: number; k: number }[];
}

/** Half her width at a place along her and a height. */
export function beam(q: Lines, z: number, y: number): number {
  const u = z / (q.L / 2), t = clamp(y / q.D, 0, 1.25), bow = clamp((-u - 0.42) / 0.58, 0, 1), aft = clamp((u - 0.55) / 0.45, 0, 1);
  const plan = Math.pow(Math.max(0, 1 - Math.pow(bow, 2.2)), 0.72) * (1 - 0.24 * aft * aft), v = q.rig === 'steel' ? (t < 0.22 ? Math.sqrt(Math.max(0, 1 - Math.pow(1 - t / 0.22, 2) * 0.62)) : 1) : Math.pow(Math.sin(1.5708 * clamp((t + 0.16) / 1.02, 0, 1)), 0.62);
  // A bow is sharp at the foot and flares at the top.
  return (q.B / 2) * plan * v * lerp(1, 0.42 + 0.62 * Math.min(1, t * 1.05), Math.max(bow, aft * 0.75));
}

const WALL = 0.28;
export function planSunk(o: { seed: number; tier: 1 | 2 | 3 }, ground: (x: number, z: number) => number): SunkPlan {
  const r = new Rng(hash32(o.seed, 0x5a4c)), rig: Rig = r.chance(0.6) ? 'steel' : 'timber', st = rig === 'steel', L = st ? 62 + o.tier * 4 : 48 + o.tier * 2, B = st ? 13.4 : 11.4, D = st ? 9 : 8.2, low = 1, tween = st ? 5.1 : 4.7;
  const cut = -L * 0.04, q: Lines = { L, B, D, rig, low, tween, house: D, bridge: D + 3, cut, b1: -L * 0.32, b2: cut + L * 0.17, b3: cut + L * 0.35, end: L / 2 - 1.2 }, panels: Panel[] = [], hatches: SunkPlan['hatches'] = [], posts: SunkPlan['posts'] = [], S = new Bulk();
  const P = (stern: boolean, kind: PanelKind, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, id?: string) => { if (x1 - x0 > 0.03 && y1 - y0 > 0.03 && z1 - z0 > 0.03) panels.push({ stern, kind, x0, x1, y0, y1, z0, z1, id }); };
  /** What is left of a rectangle with holes in it, in as few pieces as is no trouble. */
  const holed = (a0: number, a1: number, b0: number, b1: number, gaps: readonly Gap[], put: (a0: number, a1: number, b0: number, b1: number) => void) => {
    const cuts = [b0, b1, ...gaps.flatMap((g) => [g.b0, g.b1])].filter((v) => v >= b0 && v <= b1).sort((m, n) => m - n);
    for (let i = 0; i + 1 < cuts.length; i++) { const lo = cuts[i]!, hi = cuts[i + 1]!; if (hi - lo < 0.02) continue; const m = (lo + hi) / 2; let at = a0; for (const g of gaps.filter((g) => g.b0 < m && g.b1 > m && g.a1 > a0 && g.a0 < a1).sort((s, t) => s.a0 - t.a0)) { if (g.a0 > at) put(at, g.a0, lo, hi); at = Math.max(at, g.a1); } if (at < a1) put(at, a1, lo, hi); }
  };
  /** A floor from one place along her to another, as wide as she is, with holes. Top at `y`. */
  const floor = (stern: boolean, y: number, z0: number, z1: number, gaps: Gap[], kind: PanelKind = 'deck', wide = 0) => { const n = Math.max(1, Math.round((z1 - z0) / 2)); for (let i = 0; i < n; i++) { const a = lerp(z0, z1, i / n), b = lerp(z0, z1, (i + 1) / n), w = wide || Math.min(beam(q, a, y), beam(q, b, y)) + 0.1; holed(-w, w, a, b, gaps, (x0, x1, c, d) => P(stern, kind, x0, x1, y - WALL, y, c, d)); } };
  /** A wall across her. */
  const across = (stern: boolean, z: number, y0: number, y1: number, gaps: Gap[], kind: PanelKind = 'bulk', wide = 0) => { const n = Math.max(1, Math.round((y1 - y0) / 2)); for (let i = 0; i < n; i++) { const a = lerp(y0, y1, i / n), b = lerp(y0, y1, (i + 1) / n), w = wide || Math.min(beam(q, z, a), beam(q, z, b)) + 0.1; holed(-w, w, a, b, gaps, (x0, x1, c, d) => P(stern, kind, x0, x1, c, d, z - WALL / 2, z + WALL / 2)); } };
  const along = (stern: boolean, x: number, y0: number, y1: number, z0: number, z1: number, gaps: Gap[], kind: PanelKind = 'wall') => holed(z0, z1, y0, y1, gaps, (a, b, c, d) => P(stern, kind, x - WALL / 2, x + WALL / 2, c, d, a, b));
  const door = (x: number, y: number, w = 0.85, h = 2.45): Gap => ({ a0: x - w, a1: x + w, b0: y, b1: y + h }), hole = (x: number, z: number, hx: number, hz: number): Gap => ({ a0: x - hx, a1: x + hx, b0: z - hz, b1: z + hz });

  // Her sides, a strip at a time. Something came in through one of them.
  const side = r.pick([1, -1] as const), breach = { side, x: 0, y: tween + 1.7, z: lerp(q.b2, q.b3, 0.5), r: 1.55 }; breach.x = side * beam(q, breach.z, breach.y);
  const tiers = [0, 0.9, 2.2, 4.2, 6.2, D + (st ? 1.05 : 0.9)], z0 = -L / 2 + 0.6, strips = Math.round((L / 2 - z0) / 1.6);
  for (let i = 0; i < strips; i++) {
    const a = lerp(z0, L / 2, i / strips), b = lerp(z0, L / 2, (i + 1) / strips), m = (a + b) / 2, stern = m > cut; if (Math.abs(m - cut) < 0.9) continue;
    for (let t = 0; t + 1 < tiers.length; t++) for (const s of [-1, 1] as const) {
      const y0 = tiers[t]!, y1 = tiers[t + 1]!, w = [beam(q, a, y0), beam(q, b, y0), beam(q, a, y1), beam(q, b, y1)], lo = Math.min(...w), hi = Math.max(...w) + 0.32; if (hi < 0.5) continue;
      const cutOut = stern && s === side && b > breach.z - breach.r && a < breach.z + breach.r && y1 > breach.y - breach.r && y0 < breach.y + breach.r;
      if (!cutOut) P(stern, 'hull', s > 0 ? lo : -hi, s > 0 ? hi : -lo, y0, y1, a, b);
      else for (const [c, d] of [[y0, Math.min(y1, breach.y - breach.r)], [Math.max(y0, breach.y + breach.r), y1]] as const) P(stern, 'hull', s > 0 ? lo : -hi, s > 0 ? hi : -lo, c, d, a, b);
    }
  }
  across(true, L / 2 - 0.2, 0, D + 0.6, [], 'hull');

  // Holds: one either side of where she broke, open to the sky.
  const h1 = hole(0, (q.b1 + cut) / 2 - 0.5, st ? 3.4 : 2.4, st ? 4.6 : 3), h2 = hole(0, (q.b2 + cut) / 2 + 0.6, st ? 3 : 2.1, st ? 2.8 : 2.2), stair = hole(st ? 0 : 0.2, q.b3 - 2.4, 1.15, 1.35), grate = hole(0, q.b2 + 3.6, 0.95, 1.05);
  for (const [s, g] of [[false, h1], [true, h2]] as const) hatches.push({ stern: s, x0: g.a0, x1: g.a1, z0: g.b0, z1: g.b1 });
  floor(false, low, z0 + 2, cut - 0.7, []); floor(true, low, cut + 0.7, q.end, []);
  floor(false, D, z0 + 0.6, cut - 0.9, [h1]); floor(true, D, cut + 0.9, L / 2 - 0.3, [h2, stair]);
  across(false, q.b1, low, D, [door(0, low)]); floor(false, tween, z0 + 1.2, q.b1, [hole(0, (q.b1 + z0) / 2 + 2, 1, 1)]);
  // From here aft it is cabins over engines.
  const way = 1.32; floor(true, tween, q.b2, q.end, [grate]);
  across(true, q.b2, low, D, [door(0, tween), { a0: -3.6, a1: -1.9, b0: low, b1: low + 2.45 }]); P(true, 'bulk', -3.6, -1.9, low, low + 2.45, q.b2 - 0.1, q.b2 + 0.1, 'engine');
  across(true, q.b3, low, tween - WALL, [door(1.2, low)]); P(true, 'bulk', 0.35, 2.05, low, low + 2.45, q.b3 - 0.16, q.b3 + 0.16, 'strong');
  across(true, q.end, low, D, [], 'bulk');
  const cabins: SunkPlan['cabins'] = [], n = 3, zs = Array.from({ length: n + 1 }, (_, i) => lerp(q.b2, q.end, i / n));
  for (const s of [-1, 1] as const) { along(true, s * way, tween, D - WALL, q.b2, q.end, zs.slice(0, n).map((z, i) => door((z + zs[i + 1]!) / 2 + (i % 2 ? 0.7 : -0.7) * s, tween, 0.8))); for (let i = 0; i < n; i++) { if (i) holed(s > 0 ? way : -beam(q, zs[i]!, tween + 1.5) - 0.1, s > 0 ? beam(q, zs[i]!, tween + 1.5) + 0.1 : -way, tween, D - WALL, [], (a, b, c, d) => P(true, 'wall', a, b, c, d, zs[i]! - WALL / 2, zs[i]! + WALL / 2)); cabins.push({ stern: true, x0: s > 0 ? way : -beam(q, zs[i]!, tween + 1), x1: s > 0 ? beam(q, zs[i]!, tween + 1) : -way, z0: zs[i]!, z1: zs[i + 1]!, k: r.int(0, 3) }); } }
  // The house on top, and what they steered from.
  const hw = B * 0.37, hz0 = q.b2 + 1.8, hz1 = Math.min(q.end - 0.6, hz0 + (st ? 14.5 : 12)), top = D + (st ? 3 : 2.9), up = hole(-1.7, hz0 + 3.2, 1.05, 1.15), sideDoor = r.pick([-1, 1] as const);
  across(true, hz0, D, top, [door(0.9, D)], 'house', hw); across(true, hz1, D, top, st ? [] : [{ a0: -1.9, a1: 1.9, b0: D + 0.45, b1: top - 0.35 }], 'house', hw);
  for (const s of [-1, 1]) along(true, s * hw, D, top, hz0, hz1, s === sideDoor ? [door(hz1 - 2.4, D)] : [{ a0: hz0 + 4.4, a1: hz0 + 6.2, b0: D + 0.5, b1: top - 0.4 }], 'house');
  floor(true, top + WALL, hz0 - 0.4, hz1 + 0.3, st ? [up] : [hole(1.6, hz0 + 3.5, 0.9, 0.9)], 'house', hw + 0.15);
  if (st) {
    const b0 = hz0 - 0.1, b1 = hz0 + 7.2, y0 = top + WALL, y1 = y0 + 2.9; q.bridge = y0;
    // All of the front was glass.
    across(true, b0, y0, y1, [{ a0: -hw + 0.6, a1: hw - 0.6, b0: y0 + 0.95, b1: y1 - 0.25 }], 'house', hw); across(true, b1, y0, y1, [door(1.6, y0)], 'house', hw);
    for (const s of [-1, 1]) along(true, s * hw, y0, y1, b0, b1, [door(b0 + 3.4, y0, 1, 2.4)], 'house');
    floor(true, y1 + 0.2, b0 - 0.5, b1 + 0.4, [], 'house', hw + 0.4);
    posts.push({ stern: true, a: [0, y1, b1 - 1.6], b: [0.4, y1 + 5.5, b1 - 1], r: 0.22, r2: 0.12 }, { stern: true, a: [0, top + 0.2, hz1 - 3.2], b: [0, top + 4.6, hz1 - 2.8], r: 1.45, r2: 1.5 });
    posts.push({ stern: false, a: [0, D, q.b1 + 0.6], b: [0.5, D + 7, q.b1 + 0.4], r: 0.34, r2: 0.26 }, { stern: false, a: [0.5, D + 1.6, q.b1 + 1], b: [r.range(3, 5) * side, D + 5.4, q.b1 + 9], r: 0.2, r2: 0.14 });
  } else {
    posts.push({ stern: false, a: [0, D - 1, q.b1 + 2.5], b: [r.range(-2.5, 2.5), D + 11, q.b1 + 1], r: 0.38, r2: 0.24 }, { stern: true, a: [0, low, q.b2 - 1.6], b: [r.range(-1, 1), D + 4.2, q.b2 - 1.2], r: 0.42, r2: 0.36 }, { stern: false, a: [0, D + 0.8, z0 + 2], b: [0, D + 4, z0 - 6.5], r: 0.28, r2: 0.16 }, { stern: true, a: [-1, D + 4.4, q.b2 - 1.6], b: [beam(q, 0, D) + 6 * 1, 1.4, q.b2 - 7], r: 0.33, r2: 0.2 });
  }

  // How they lie. The stern fell first, being the heavier end, and the bow went where it liked.
  const lean = r.range(0.08, st ? 0.2 : 0.26) * r.pick([-1, 1]), lay = (x: number, z: number, yaw: number, roll: number, a: number, b: number): Frame => {
    const mid = (a + b) / 2, c = Math.cos(yaw), s = Math.sin(yaw), G = (u: number, v: number) => ground(x + c * u + s * (v - mid), z - s * u + c * (v - mid)), ga = (G(-2, a) + G(2, a) + G(0, lerp(a, mid, 0.4))) / 3, gb = (G(-2, b) + G(2, b) + G(0, lerp(b, mid, 0.4))) / 3, pitch = -Math.atan(clamp((gb - ga) / (b - a) / 0.86, -0.3, 0.3)) + r.range(-0.025, 0.025), t = turned(yaw, pitch, roll);
    // Settled into the bed as far as her floors, and no further.
    const f: Frame = { x, y: 0, z, t }, need: number[] = []; for (let i = 0; i <= 8; i++) for (const u of [-3, 0, 3]) { const [X, Y, Z] = outOf3(f, u, low - 0.25, lerp(a, b, i / 8) - mid); need.push(ground(X, Z) - Y); } need.sort((m, n) => m - n); f.y = need[Math.floor(need.length * 0.95)]!;
    // Measured from the keel at the middle of the ship, wherever that has got to.
    const [X, Y, Z] = outOf3(f, 0, 0, -mid); return { x: X, y: Y, z: Z, t };
  };
  const mid2 = (cut + L / 2) / 2, zs0 = L * 0.24, stern = lay(0, zs0, r.range(-0.08, 0.08), lean, cut, L / 2), broken = outOf3(stern, 0, 0, cut), bend = r.range(0.18, 0.55) * r.pick([-1, 1]), gapW = r.range(4.5, 7), lenB = cut + L / 2; void mid2;
  const bow = lay(broken[0] - Math.sin(bend) * (gapW + lenB / 2) + r.range(-2, 2), broken[2] - Math.cos(bend) * (gapW + lenB / 2), bend, -lean * r.range(0.3, 1.2), -L / 2, cut), F = (s: boolean) => (s ? stern : bow), put = (s: boolean, x: number, y: number, z: number): P3 => { const [a, b, c] = outOf3(F(s), x, y, z); return { x: a, y: b, z: c }; };
  for (const p of panels) S.box({ ...put(p.stern, (p.x0 + p.x1) / 2, (p.y0 + p.y1) / 2, (p.z0 + p.z1) / 2), t: F(p.stern).t }, (p.x1 - p.x0) / 2, (p.y1 - p.y0) / 2, (p.z1 - p.z0) / 2, p.id);
  for (const p of posts) S.bone(put(p.stern, ...p.a), put(p.stern, ...p.b), p.r, p.r2);

  // What she carried, wherever the bed has not got at it.
  const cargo: Crated[] = [], want = 2 + o.tier, tryAt = (s: boolean, x: number, z: number, h: typeof h1) => { const at = put(s, x, low, z); if (cargo.length >= want || ground(at.x, at.z) > at.y + 0.35 || cargo.some((c) => c.stern === s && Math.hypot(c.x - x, c.z - z) < 3)) return; cargo.push({ stern: s, x, z, r: r.range(-0.3, 0.3), at, rare: false, path: [put(s, x, low + 1.6, z), put(s, clamp(x, h.a0 + 1.5, h.a1 - 1.5), D - 2.5, clamp(z, h.b0 + 1.2, h.b1 - 1.2)), put(s, clamp(x, h.a0 + 1.5, h.a1 - 1.5), D + 2, clamp(z, h.b0 + 1.2, h.b1 - 1.2))] }); };
  for (let i = 0; i < 60 && cargo.length < want; i++) { const s = r.chance(0.4), h = s ? h2 : h1, za = s ? cut + 2.6 : q.b1 + 2.2, zb = s ? q.b2 - 2 : cut - 2.6, z = r.range(za, zb), w = Math.max(0.6, beam(q, z, low + 0.5) - 1.9); tryAt(s, r.range(-w, w), z, h); }
  // If both holds are silted up, there is always some that fell out on the way.
  for (let i = 0; i < 60 && cargo.length < want; i++) { const a = r.range(0, 6.28), d = r.range(14, 30), x = broken[0] + Math.cos(a) * d, z = broken[2] + Math.sin(a) * d, y = ground(x, z); if (!S.fits(x, y + 0.2, z, 1.3) || S.ceiling(x, y, z, 14) < 99 || cargo.some((c) => Math.hypot(c.at.x - x, c.at.z - z) < 4)) continue; cargo.push({ stern: false, x: 0, z: 0, r: a, at: { x, y, z }, rare: false, path: [{ x, y: y + 2, z }, { x, y: y + 4, z }] }); }
  if (cargo.length) cargo[r.int(0, cargo.length - 1)]!.rare = true;
  for (const [i, c] of cargo.entries()) S.box({ x: c.at.x + F(c.stern).t[3] * 0.62, y: c.at.y + F(c.stern).t[4] * 0.62, z: c.at.z + F(c.stern).t[5] * 0.62, t: F(c.stern).t }, 0.8, 0.6, 0.6, `cargo${i}`);

  const fittings: Fitting[] = [], fit = (k: string, s: boolean, x: number, y: number, z: number, t: number, hx = 0, hy = 0, hz = 0): P3 => { const at = put(s, x, y, z), f = F(s); fittings.push({ k, stern: s, x, y, z, r: t, at }); if (hx) { const c = Math.abs(Math.cos(t)), e = Math.abs(Math.sin(t)); S.box({ ...put(s, x, y + hy, z), t: f.t }, hx * c + hz * e, hy, hz * c + hx * e, k); } return at; };
  const zE = (q.b2 + q.b3) / 2 - 0.2; fit('engine', true, 1.9, low, zE, 0, 1.15, 1.25, st ? 2.2 : 1.8);
  const safe = fit('safe', true, -1.6, low, q.end - 0.75, Math.PI, 0.55, 0.65, 0.45), log = st ? fit('helm', true, 0, q.bridge, hz0 + 1.25, Math.PI, 1.3, 0.5, 0.35) : fit('desk', true, -1.8, D, hz1 - 1.1, Math.PI, 0.8, 0.4, 0.4), bell = fit('bell', false, 0, D, q.b1 + 3.2, 0), lockers: P3[] = [];
  const box = (c: SunkPlan['cabins'][number], i: number) => { const s = c.x0 > 0 ? 1 : -1, w = Math.min(Math.abs(s > 0 ? c.x1 : c.x0), beam(q, c.z0 + 1, tween + 1), beam(q, c.z1 - 1, tween + 1)) - 0.55; if (w < 2.4) return; if (i % 2 === 0) lockers.push(fit('locker', true, s * w, tween, c.z0 + 1.1, (-s * Math.PI) / 2, 0.45, 0.95, 0.3)); fit(c.k === 0 ? 'galley' : 'bunk', true, s * (w - 0.35), tween, c.z1 - 1.5, (-s * Math.PI) / 2, 0.95, 0.4, 0.42); };
  cabins.forEach(box); lockers.push(fit('locker', false, 0.9, low, z0 + 7.5, 0, 0.45, 0.95, 0.3));
  // Air collects in the highest corner there is: the cabin on the upper side, aft.
  const hi = put(true, 5, D, q.end - 3).y > put(true, -5, D, q.end - 3).y ? 1 : -1, pc = cabins.filter((c) => (c.x0 > 0 ? 1 : -1) === hi)[n - 1]!, px = (pc.x0 + pc.x1) / 2, pz = (pc.z0 + pc.z1) / 2, ceil = put(true, px, D - WALL, pz).y, pocket = { x: px, z: pz, hx: (pc.x1 - pc.x0) / 2, hz: (pc.z1 - pc.z0) / 2, level: ceil - 0.72 };
  const dens = [cabins[0]!, cabins[n + 1]!].map((c) => { const s = c.x0 > 0 ? 1 : -1, x = s * (way + 2.4), z = (c.z0 + c.z1) / 2; return { at: put(true, x, tween + 0.9, z), out: { x: stern.t[0] * -s, y: 0, z: stern.t[2] * -s } }; });
  const lodger = r.weighted([['eels', o.tier > 1 ? 3 : 1.5], ['jellies', 2], ['crabs', 2]] as const) as Dweller, away = put(true, 0, D, q.b2), a = r.range(0, 6.28);
  return { rig, lines: q, panels, solids: S, bow, stern, frame: F, cargo, fittings, lockers, breach, posts, hatches, cabins, pocket, dens, lodger, rivals: o.tier > 1 && r.chance(0.6),
    spot: { safe, log, bell, strong: put(true, 1.2, low, q.b3 - 0.6), engine: put(true, -2.75, low, q.b2 - 0.7), strongroom: put(true, 1.2, low + 0.1, q.b3 + 2.2), pocket: put(true, px, tween + 0.6, pz), peak: put(false, 0, low + 0.2, q.b1 - 1.8) },
    ways: [put(false, 0, D + 1.2, (h1.b0 + h1.b1) / 2), put(true, 0, D + 1.2, (h2.b0 + h2.b1) / 2), put(true, breach.x, breach.y - 0.9, breach.z), put(true, 0, tween + 0.2, q.b2 + 1), put(true, stair.a0 + 1, tween + 0.4, (stair.b0 + stair.b1) / 2)],
    berth: { x: away.x + Math.cos(a) * 21, y: away.y + 4, z: away.z + Math.sin(a) * 21 } };
}

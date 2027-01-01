import * as THREE from 'three';
import { clamp } from '../../core/math';
import { Rng } from '../../core/rng';

/**
 * The Long Patience, as numbers: what is solid, what is hollow, and where everything stands. Metres, her own axes: bow toward -Z, +Y up,
 * starboard +X. No drawing here, so that it can be tested and asked a hundred times a frame.
 */
export const BOW = -4500, STERN = 4500, /** Where her back breaks. */ BREAK = -100;
/** Half her outline amidships, from the middle of the deck round to the keel. */
export const HALF: readonly [number, number][] = [[0, 330], [235, 330], [430, 70], [430, -60], [250, -380], [110, -470], [0, -470]];
const KZ = [-4500, -4150, -3500, -2600, -1500, 0, 2200, 3400, 4000, 4300, 4500], KK = [0.36, 0.46, 0.62, 0.8, 0.94, 1, 1, 1, 0.9, 0.8, 0.72], KY = [84, 72, 52, 30, 10, 0, 0, 0, 10, 18, 22];
/** How big that outline is at a station, and how far up it sits. */
export const girth = (z: number): [k: number, y: number] => {
  let i = 0; while (i < KZ.length - 2 && z > KZ[i + 1]!) i++;
  const t = clamp((z - KZ[i]!) / (KZ[i + 1]! - KZ[i]!), 0, 1); return [KK[i]! + (KK[i + 1]! - KK[i]!) * t, KY[i]! + (KY[i + 1]! - KY[i]!) * t];
};
export const TRENCH = { x: 85, floor: 175, z0: -2600, z1: 3000 } as const;
/** The great gun she is built round: a tube from the heart to the bow. */
export const BORE = { y: 60, r: 95, z0: -4600, z1: 3100 } as const;
export const HALL = { x: 225, y0: -360, y1: -52, z0: 1720, z1: 2920 } as const;
export const HEART = { x: 0, y: -20, z: 3350, room: 320, r: 95 } as const;
/** What the ship’s bell hangs from, on what is left of her bridge. */
export const BELL = { x: 0, y: 795, z: 3470 } as const;
export const BREACH = { x: 420, y: -70, z: -900, ry: 125, rz: 185 } as const;
/** The way in, from the hole in her side to the hall. */
export const WAY: readonly (readonly [x: number, y: number, z: number, r: number])[] = [[560, -70, -940, 118], [250, -90, -800, 105], [110, -190, -380, 86], [-100, -230, 120, 84], [0, -200, 640, 84], [0, -200, 1740, 84]];
/** From the hall to the heart. */
export const DOOR = [[0, -200, 2880, 92], [0, -140, 3130, 92]] as const;
export interface Box { x: number; y: number; z: number; hx: number; hy: number; hz: number; /** Not there just now. */ off?: boolean; /** Kind, for whoever draws it. */ k?: number }
const box = (x: number, y: number, z: number, hx: number, hy: number, hz: number, k = 0): Box => ({ x, y, z, hx, hy, hz, k });

export interface Seat { x: number; y: number; z: number; /** Straight up from the skin there. */ n: [number, number, number]; ghost: boolean; name: string }
const on = (z: number, s: number, where: 'deck' | 'shoulder', ghost: boolean, name: string): Seat => { const [k, y0] = girth(z), [x, y, nx, ny] = where === 'deck' ? [165, 330, 0, 1] : [332, 200, 0.8, 0.6]; return { x: s * x * k, y: y * k + y0, z, n: [s * nx, ny, 0], ghost, name }; };
export const TURRETS: readonly Seat[] = [
  on(-3350, 1, 'deck', false, 'Bow gun'), on(-2300, -1, 'shoulder', false, 'Port forward gun'), on(-1650, 1, 'shoulder', true, 'Ghost gun, starboard'), on(-450, -1, 'deck', false, 'Port deck gun'),
  on(450, 1, 'deck', true, 'Ghost gun, deck'), on(1250, -1, 'shoulder', false, 'Port after gun'), on(2350, 1, 'shoulder', false, 'Starboard after gun'), on(4020, -1, 'deck', true, 'Ghost gun, stern'),
];
export const BAYS = [{ x: -430, y: 5, z: -1150, s: -1 }, { x: 430, y: 5, z: 1350, s: 1 }] as const;
export const BAY = { hy: 42, hz: 95, deep: 130 } as const;
export const PYLONS: readonly { x: number; z: number }[] = [-2050, -1500, -950, -350, 250, 850, 1500, 2200].map((z, i) => ({ x: i % 2 ? -46 : 46, z }));
/** Beams across the trench, some to go under and some to go over. */
export const BRIDGES: readonly Box[] = [[-1780, 262], [-1220, 306], [-650, 240], [-60, 300], [560, 236], [1180, 300], [1850, 246], [2600, 304]].map(([z, y]) => box(0, y!, z!, 90, 9, 13));
/** Sliding bulkheads: two leaves each. `flat` ones close from above and below. */
export const DOORS: readonly { z: number; flat: boolean; at: number }[] = [{ z: 850, flat: false, at: 0 }, { z: 1080, flat: true, at: 0.36 }, { z: 1310, flat: false, at: 0.62 }, { z: 1540, flat: true, at: 0.1 }];
export const CYCLE = 5.2;
/** How far open a bulkhead is, 0 to 1, and how soon it shuts. */
export const ajar = (i: number, t: number) => { const f = (((t / CYCLE + DOORS[i]!.at) % 1) + 1) % 1; return f < 0.1 ? f / 0.1 : f < 0.62 ? 1 : f < 0.78 ? 1 - (f - 0.62) / 0.16 : 0; };
const halfWay = (z: number, r: number, side: number, from: number, thick: number, x = 0, y = 0): Box => { const h = (r + 4 - from) / 2, o = from + h, a = side * Math.PI / 2, c = Math.round(Math.cos(a)), s = Math.round(Math.sin(a)); return box(x + c * o, y + s * o, z, c ? h : r + 4, s ? h : r + 4, thick); };
/** Decks that have come down across the way in. */
export const FALLEN: readonly Box[] = ([[-600, 1], [-420, 2], [-210, 3], [10, 0], [220, 1], [430, 2]] as const).map(([z, side]) => { const p = wayAt(z); return halfWay(z, 86, side, 22, 11, p[0], p[1]); });
/** Shutters left half closed in the barrel of the great gun. */
export const GATES: readonly Box[] = ([[2350, 3], [1450, 0], [620, 1], [-380, 2], [-1150, 3], [-1900, 0], [-2650, 1], [-3450, 2]] as const).map(([z, side]) => halfWay(z, BORE.r, side, 12, 17, 0, BORE.y));
export const COLUMNS: readonly { x: number; z: number }[] = [0, 1, 2, 3, 4, 5].flatMap((i) => [-1, 1].map((s) => ({ x: s * 122, z: 1840 + i * 190 })));
/** The middle of the way in at a station. */
export function wayAt(z: number): [number, number] { let i = 1; while (i < WAY.length - 2 && z > WAY[i + 1]![2]) i++; const a = WAY[i]!, b = WAY[i + 1]!, t = clamp((z - a[2]) / (b[2] - a[2]), 0, 1); return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; }

/** Everything standing on her deck: `y` is the middle of each. */
export const TOWERS: readonly Box[] = (() => {
  const r = new Rng(0x9a71e), out: Box[] = [];
  // The citadel, stump and all. What used to be above it comes with the green light.
  out.push(box(0, 385, 3480, 190, 75, 400), box(0, 520, 3520, 130, 65, 290), box(0, 650, 3470, 84, 70, 170), box(0, 610, 3660, 60, 100, 70), box(0, 470, 3240, 96, 40, 90));
  for (const s of [-1, 1]) {
    out.push(box(s * 170, 480, 3560, 34, 60, 130));
    for (let z = -2560; z < 2960;) {
      const l = r.range(34, 105), h = r.chance(0.16) ? r.range(60, 105) : r.range(12, 46), w = r.range(22, 46), x = r.range(120, 178), c = z + l;
      z += l * 2 + r.range(12, 70); const [k, y0] = girth(c);
      if (TURRETS.some((t) => t.x * s > 0 && Math.abs(t.z - c) < l + 125) || r.chance(0.12)) continue;
      out.push(box(s * Math.min(x * k, 232 * k - w), 330 * k + y0 + h - 3, c, w, h, l));
    }
  }
  // A blade under the keel.
  out.push(box(0, -560, 1100, 13, 105, 620), box(0, -655, 1150, 26, 22, 240), box(0, -520, -1500, 10, 60, 330));
  return out;
})();
/** The upper works that are not there any more. */
export const SPIRE: readonly Box[] = [box(0, 790, 3470, 74, 72, 150), box(0, 905, 3480, 50, 46, 95), box(0, 965, 3440, 150, 13, 42), box(0, 1080, 3500, 12, 120, 14), box(-60, 1010, 3520, 6, 60, 6), box(60, 1010, 3520, 6, 60, 6), box(0, 760, 3700, 40, 90, 44)];

// ------------------------------------------------------------ what is solid

/** Signed distance to her outline at a station, for `x` either side. */
export function outline(x: number, y: number, z: number): number {
  const [k, y0] = girth(z); const px = Math.abs(x) / k, py = (y - y0) / k; let best = Infinity, inside = true;
  for (let i = 0; i < HALF.length - 1; i++) {
    const a = HALF[i]!, b = HALF[i + 1]!, ex = b[0] - a[0], ey = b[1] - a[1], wx = px - a[0], wy = py - a[1], t = clamp((wx * ex + wy * ey) / (ex * ex + ey * ey), 0, 1), dx = wx - ex * t, dy = wy - ey * t;
    best = Math.min(best, dx * dx + dy * dy); if (ey * wx - ex * wy < 0) inside = false;
  }
  return Math.sqrt(best) * k * (inside ? -1 : 1);
}
const inBox = (x: number, y: number, z: number, b: Box) => { const dx = Math.abs(x - b.x) - b.hx, dy = Math.abs(y - b.y) - b.hy, dz = Math.abs(z - b.z) - b.hz; return dx > 0 || dy > 0 || dz > 0 ? Math.hypot(Math.max(dx, 0), Math.max(dy, 0), Math.max(dz, 0)) : Math.max(dx, dy, dz); };
const capsule = (x: number, y: number, z: number, a: readonly number[], b: readonly number[]) => { const ex = b[0]! - a[0]!, ey = b[1]! - a[1]!, ez = b[2]! - a[2]!, t = clamp(((x - a[0]!) * ex + (y - a[1]!) * ey + (z - a[2]!) * ez) / (ex * ex + ey * ey + ez * ez), 0, 1); return Math.hypot(x - a[0]! - ex * t, y - a[1]! - ey * t, z - a[2]! - ez * t) - (a[3]! + (b[3]! - a[3]!) * t); };
const HALL_BOX = box(0, (HALL.y0 + HALL.y1) / 2, (HALL.z0 + HALL.z1) / 2, HALL.x, (HALL.y1 - HALL.y0) / 2, (HALL.z1 - HALL.z0) / 2);
const TRENCH_BOX = box(0, TRENCH.floor + 400, (TRENCH.z0 + TRENCH.z1) / 2, TRENCH.x, 400, (TRENCH.z1 - TRENCH.z0) / 2);
const BAY_BOXES = BAYS.map((b) => box(b.x, b.y, b.z, BAY.deep, BAY.hy, BAY.hz));

/** Signed distance to the nearest hollow, less than nothing inside it. `deep` leaves out the trench and the bays, which are only dents. */
export function hollow(x: number, y: number, z: number, deep = false): number {
  let d = Infinity;
  if (!deep) { d = inBox(x, y, z, TRENCH_BOX); for (const b of BAY_BOXES) d = Math.min(d, inBox(x, y, z, b)); }
  if (z < 1900) for (let i = 0; i < WAY.length - 1; i++) d = Math.min(d, capsule(x, y, z, WAY[i]!, WAY[i + 1]!));
  if (z > 1500) d = Math.min(d, inBox(x, y, z, HALL_BOX), capsule(x, y, z, DOOR[0], DOOR[1]), Math.hypot(x - HEART.x, y - HEART.y, z - HEART.z) - HEART.room);
  // Flat at the muzzle end, or she could not be flown out of.
  const b = Math.hypot(x, y - BORE.y) - BORE.r; return Math.min(d, Math.max(b, z - BORE.z1));
}

/** What moves, or comes and goes. Whoever runs the fight keeps this up to date. */
export class Moving {
  /** The two leaves of each bulkhead. */ readonly leaves: Box[] = DOORS.flatMap((d) => [0, 1].map(() => box(0, -200, d.z, d.flat ? 90 : 46, d.flat ? 46 : 90, 9)));
  /** The shield over the hole in her side. */ readonly shield = box(BREACH.x + 6, BREACH.y, BREACH.z, 14, 150, 210);
  /** The cover on the muzzle, and the block that shuts the barrel off from the heart. */ readonly cap = box(0, BORE.y, -4420, 100, 100, 20); readonly block = box(0, BORE.y, 3015, 100, 100, 22);
  readonly pylons: Box[] = PYLONS.map((p) => box(p.x, TRENCH.floor + 45, p.z, 9, 46, 9));
  readonly guns: { x: number; y: number; z: number; r: number; off: boolean }[] = TURRETS.map((t) => ({ x: t.x + t.n[0] * 26, y: t.y + t.n[1] * 26, z: t.z, r: 52, off: false }));
  /** The heart itself. */ core = true;
  /** How far her two halves have come apart, 0 to 1. */ broken = 0;
  time(t: number) { DOORS.forEach((d, i) => { const o = ajar(i, t) * 84; for (const s of [0, 1]) { const l = this.leaves[i * 2 + s]!, c = (s ? 1 : -1) * (46 + o); if (d.flat) { l.x = 0; l.y = -200 + c; } else { l.x = c; l.y = -200; } } }); }
}

const V = () => new THREE.Vector3();
/** Where each half has got to: fore, then aft. */
export function halves(k: number, fore: { p: THREE.Vector3; q: THREE.Quaternion }, aft: { p: THREE.Vector3; q: THREE.Quaternion }) {
  const pivot = pv.set(0, -380, BREAK); fore.q.setFromEuler(eu.set(-0.27 * k, 0.17 * k, -0.1 * k)); aft.q.setFromEuler(eu.set(0.19 * k, -0.1 * k, 0.2 * k));
  fore.p.copy(pivot).applyQuaternion(fore.q).negate().add(pivot); fore.p.z -= 430 * k; fore.p.y += 60 * k; aft.p.copy(pivot).applyQuaternion(aft.q).negate().add(pivot); aft.p.z += 340 * k; aft.p.y += 40 * k;
}
const pv = V(), eu = new THREE.Euler(), H0 = { p: V(), q: new THREE.Quaternion() }, H1 = { p: V(), q: new THREE.Quaternion() }, l0 = V(), qi = new THREE.Quaternion();

function whole(x: number, y: number, z: number, m: Moving): number {
  const dz = Math.max(BOW - 40 - z, z - STERN - 30); let d = outline(x, y, clamp(z, BOW, STERN)) * 0.97; d = dz > 0 ? (d > 0 ? Math.hypot(d, dz) : dz) : Math.max(d, dz);
  // Holes only matter to somebody at the skin or under it.
  if (d < 90) d = Math.max(d, -hollow(x, y, z));
  for (const b of TOWERS) if (Math.abs(z - b.z) - b.hz < d) d = Math.min(d, inBox(x, y, z, b));
  if (Math.abs(x) < 110 && y > 170) { for (const b of BRIDGES) d = Math.min(d, inBox(x, y, z, b)); for (const b of m.pylons) if (!b.off) d = Math.min(d, inBox(x, y, z, b)); }
  if (y > 680) d = Math.min(d, Math.hypot(x - BELL.x, y - BELL.y + 30, z - BELL.z) - 42);
  for (const g of m.guns) if (!g.off) d = Math.min(d, Math.hypot(x - g.x, y - g.y, z - g.z) - g.r);
  if (!m.shield.off) d = Math.min(d, inBox(x, y, z, m.shield));
  if (Math.abs(x) < 480 && y < 330) {
    if (z < 700) for (const b of FALLEN) d = Math.min(d, inBox(x, y, z, b));
    if (z > 600 && z < 1800) for (const b of m.leaves) d = Math.min(d, inBox(x, y, z, b));
    if (z > 1700 && y < 0) for (const c of COLUMNS) d = Math.min(d, Math.hypot(x - c.x, z - c.z) - 17);
    if (y > -60) { for (const b of GATES) d = Math.min(d, inBox(x, y, z, b)); if (!m.cap.off) d = Math.min(d, inBox(x, y, z, m.cap)); if (!m.block.off) d = Math.min(d, inBox(x, y, z, m.block)); }
    if (m.core) d = Math.min(d, Math.hypot(x - HEART.x, y - HEART.y, z - HEART.z) - HEART.r - 6);
  }
  return d;
}
/** Metres from a point to anything solid of hers, less than nothing inside it. */
export function solid(p: THREE.Vector3, m: Moving): number {
  const far = Math.hypot(p.x, p.y - 200, Math.max(0, Math.abs(p.z) - 4600)) - 1150; if (far > 1500) return far;
  if (m.broken < 0.001) return whole(p.x, p.y, p.z, m);
  halves(m.broken, H0, H1);
  l0.copy(p).sub(H0.p).applyQuaternion(qi.copy(H0.q).invert()); const a = Math.max(whole(l0.x, l0.y, Math.min(l0.z, BREAK), m), l0.z - BREAK);
  l0.copy(p).sub(H1.p).applyQuaternion(qi.copy(H1.q).invert()); const b = Math.max(whole(l0.x, l0.y, Math.max(l0.z, BREAK), m), BREAK - l0.z);
  return Math.min(a, b);
}
/** How far along a line until something of hers stops it, or Infinity. */
export function stops(from: THREE.Vector3, dir: THREE.Vector3, range: number, m: Moving): number {
  // Nowhere near her: said at once, because every shot asks.
  const t = clamp(-(from.x * dir.x + (from.y - 200) * dir.y) / Math.max(dir.x * dir.x + dir.y * dir.y, 1e-6), 0, range); if (Math.hypot(from.x + dir.x * t, from.y - 200 + dir.y * t) > 1200) return Infinity;
  const q = pr; let s = 0; for (let i = 0; i < 44 && s < range; i++) { q.copy(from).addScaledVector(dir, s); const g = solid(q, m); if (g < 1.5) { if (i > 0 || g > -2) return i ? s : Infinity; } s += Math.max(g * 0.95, 4); }
  return Infinity;
}
const pr = V();

/** Something lies across the way ahead: which way round it is, and how badly wanted, 0 to 1. Nobody should be stopped dead by a beam they were nearly past. */
export function aside(x: number, y: number, z: number, vz: number, size: number, out: [number, number]): number {
  const way = Math.sign(vz); if (!way) return 0;
  const near = (b: Box, up: number, side: number) => { const d = (b.z - z) * way - b.hz; if (d < -b.hz || d > 170) return 0; const cx = side ? (b.hx + size - Math.abs(x - b.x)) : b.hx + size - Math.abs(x - b.x), cy = b.hy + size - Math.abs(y - b.y); if (cx <= 0 || cy <= 0) return 0; out[0] = side; out[1] = up; return Math.min(1, 1.25 - d / 170); };
  if (y > 170) { for (const b of BRIDGES) { const k = near(b, y >= b.y ? 1 : -1, 0); if (k) return k; } return 0; }
  const [cx, cy] = Math.hypot(x, y - BORE.y) < BORE.r + 10 ? [0, BORE.y] : wayAt(z); for (const b of cy === BORE.y ? GATES : z < 700 ? FALLEN : []) { const wide = b.hx > b.hy, k = near(b, wide ? Math.sign(cy - b.y) : 0, wide ? 0 : Math.sign(cx - b.x)); if (k) return k; } return 0;
}

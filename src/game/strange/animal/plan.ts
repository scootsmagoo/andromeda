import type * as THREE from 'three';
import { TAU, clamp, smoothstep } from '../../../core/math';

/**
 * The lie of the land inside the Long Animal, and no drawing. Everything is measured by `s`, metres in from the lips, and `a`, the way
 * round: down is outwards, so the ground is wherever the wall is, and height is less the further one is from the middle.
 */
type V3 = THREE.Vector3;
export type PartId = 'mouth' | 'town' | 'ribs' | 'lungs' | 'heart' | 'mind' | 'eye';
export interface Part { id: PartId; name: string; from: number; to: number }
export const PARTS: readonly Part[] = [
  { id: 'mouth', name: 'The mouth', from: -80, to: 146 }, { id: 'town', name: 'Low Tide', from: 146, to: 357 }, { id: 'ribs', name: 'The long gallery', from: 357, to: 660 }, { id: 'lungs', name: 'The breathing wood', from: 660, to: 910 },
  { id: 'heart', name: 'The heart', from: 910, to: 1117 }, { id: 'mind', name: 'The lantern room', from: 1117, to: 1258 }, { id: 'eye', name: 'The window', from: 1258, to: 1400 },
];
export const partAt = (s: number): Part => PARTS.find((p) => s < p.to) ?? PARTS[PARTS.length - 1]!;
/** Underfoot at the very front, and at the lens: nobody gets past either. */
export const FRONT = -34, END = 1327;
/** Which way round is down when one comes in. */
export const FOOT = -Math.PI / 2;
const KEYS: readonly (readonly [number, number])[] = [[-80, 30], [-55, 36], [-30, 47], [0, 56], [60, 60], [112, 50], [142, 20], [151, 20], [178, 33], [205, 38], [300, 38], [330, 32], [352, 19], [362, 19], [392, 35], [425, 42], [600, 42], [630, 34], [655, 20], [665, 20], [700, 50], [740, 62], [830, 62], [872, 46], [905, 19], [915, 19], [950, 55], [985, 74], [1040, 74], [1078, 55], [1112, 18], [1122, 18], [1150, 39], [1180, 46], [1222, 40], [1254, 17], [1263, 17], [1290, 30], [1322, 34], [1400, 34]];
const bell = (x: number, at: number, w: number) => { const k = (x - at) / w; return Math.exp(-k * k); };
const memo = new Map<number, number>();
/** How wide it is at rest, before any lumps. */
export function wide(s: number): number {
  let i = 1; while (i < KEYS.length - 1 && s > KEYS[i]![0]) i++;
  const a = KEYS[i - 1]!, b = KEYS[i]!, p = KEYS[i - 2] ?? a, n = KEYS[i + 1] ?? b, h = b[0] - a[0], t = clamp((s - a[0]) / h, 0, 1), d = (b[1] - a[1]) / h;
  const slope = (x: number, y: number) => (x * y <= 0 ? 0 : (2 * x * y) / (x + y)), m0 = p === a ? d : slope((a[1] - p[1]) / (a[0] - p[0]), d), m1 = n === b ? d : slope(d, (n[1] - b[1]) / (n[0] - b[0])), t2 = t * t, t3 = t2 * t;
  return a[1] * (2 * t3 - 3 * t2 + 1) + m0 * h * (t3 - 2 * t2 + t) + b[1] * (3 * t2 - 2 * t3) + m1 * h * (t3 - t2);
}
/** The middle of it, which wanders a bit, as anything does that is swimming. The same sums are done on the card: see GUT in animal-flesh.ts. */
export const midX = (s: number) => 26 * Math.sin(s / 190 + 0.4), midY = (s: number) => 18 * Math.sin(s / 150 + 1.9);
/** Over the tongue the ground is dry at any tide. */
export const TONGUE = { half: 0.4, high: 6.6 };
const round = (a: number, at: number) => { let d = (a - at) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };
export { round as turnOf };
/** How far the ground stands in from `wide`, metres: lumps, tongue, ridges, folds. */
export function lump(s: number, a: number): number {
  const town = smoothstep(168, 186, s) * smoothstep(338, 322, s), lungs = bell(s, 785, 95), mind = bell(s, 1187, 46), mouth = smoothstep(146, 118, s), heart = bell(s, 1010, 70), eye = smoothstep(1258, 1280, s);
  let h = (0.42 * Math.sin(3 * a + s * 0.11) * Math.sin(s * 0.07 + a) + 0.3 * Math.sin(7 * a - s * 0.19) + 0.22 * Math.sin(5 * a + s * 0.31)) * (1 - 0.85 * town) * (1 - 0.7 * eye);
  h += lungs * (1.1 * Math.sin(4 * a + s * 0.045) * Math.sin(s * 0.083 - 2 * a) + 0.5 * Math.sin(9 * a + s * 0.16));
  if (heart > 0.02) h += heart * 0.9 * Math.abs(Math.sin(6 * a + s * 0.06)) * Math.sin(s * 0.05 + 2 * a);
  if (mind > 0.02) { const k = Math.sin(6 * a + 2.2 * Math.sin(s * 0.09 + a * 2)) * Math.cos(s * 0.13 + 1.4 * Math.sin(a * 3)); h += mind * 1.5 * (Math.sqrt(Math.abs(k)) - 0.6); }
  if (mouth > 0) {
    const t = round(a, FOOT) / TONGUE.half, up = Math.sin(a), body = Math.exp(-(t ** 4)) * smoothstep(-52, -26, s) * smoothstep(136, 104, s);
    h = h * (1 - 0.8 * body) + body * (TONGUE.high - 0.5 * Math.exp(-((t / 0.12) ** 2)));
    h += smoothstep(0.1, 0.5, up) * 1.5 * Math.sqrt(Math.abs(Math.sin(s * 0.2))) * smoothstep(-40, -10, s) * smoothstep(120, 90, s) * mouth;
  }
  return h;
}
/** Things about it that change with time, the same for the picture as for the feet. */
export interface Tick { /** How far through a breath, and through a beat, counted in whole ones. */ breath: number; beat: number; /** How strongly it lives: 1 as found, more afterwards. */ vital: number }
/** One heartbeat against a fraction of one: two thumps and a rest. */
export const kick = (f: number) => { f -= Math.floor(f); const a = (f - 0.09) / 0.05, b = (f - 0.32) / 0.06; return Math.exp(-a * a) + 0.55 * Math.exp(-b * b); };
export const HEART = 1012;
/** How far the ground is pushed up just now. */
export function heave(s: number, t: Tick): number {
  const lungs = bell(s, 785, 80), heart = bell(s, HEART, 70), mind = bell(s, 1187, 60);
  return t.vital * ((0.15 + 1.15 * lungs - 0.08 * mind) * Math.sin(t.breath * TAU - s * 0.022) + (0.05 + 0.62 * heart) * kick(t.beat - Math.abs(s - HEART) * 0.0035));
}
/** Which way the air goes, metres a second along `s`: in, and out again. */
export const wind = (s: number, t: Tick) => Math.cos(t.breath * TAU) * (0.5 + 5.2 * bell(s, 785, 90)) * t.vital;
/** Sea level in the mouth, as height, and nothing like it anywhere else. */
export const tide = (time: number) => -(55 + 1.1 * Math.sin(time * 0.16));
export const wet = (s: number) => s < 118;

export const wallAt = (s: number, a: number) => { const k = Math.round(s * 8) * 4096 + Math.round((((a % TAU) + TAU) % TAU) * 640); let v = memo.get(k); if (v === undefined) { if (memo.size > 60000) memo.clear(); memo.set(k, (v = wide(Math.round(s * 8) / 8) - lump(Math.round(s * 8) / 8, Math.round((((a % TAU) + TAU) % TAU) * 640) / 640))); } return v; };
export const wall = (s: number, a: number) => wide(s) - lump(s, a);
export const angle = (p: V3) => Math.atan2(p.y - midY(p.z), p.x - midX(p.z)), off = (p: V3) => Math.hypot(p.x - midX(p.z), p.y - midY(p.z));
/** A place on the ground, or so far over it. */
export function spot(s: number, a: number, high: number, out: V3, t?: Tick): V3 { const r = wall(s, a) - high - (t ? heave(s, t) : 0); return out.set(midX(s) + Math.cos(a) * r, midY(s) + Math.sin(a) * r, s); }

/** Something solid standing on the ground: across, along and up from where it stands, turned by `yaw`. Round if it has an `r`. */
export interface Block { s: number; a: number; w: number; l: number; lo: number; hi: number; yaw: number; r?: number }
const CELL = 12;
/** Everything solid that is not the animal itself. */
export class Blocks {
  private cells = new Map<number, Block[]>(); readonly all: Block[] = [];
  add(b: Block) { this.all.push(b); const reach = b.r ?? Math.hypot(b.w, b.l); for (let k = Math.floor((b.s - reach - 1) / CELL); k <= Math.floor((b.s + reach + 1) / CELL); k++) { let c = this.cells.get(k); if (!c) this.cells.set(k, (c = [])); c.push(b); } return b; }
  near(s: number): readonly Block[] { return this.cells.get(Math.floor(s / CELL)) ?? []; }
  /** Where a point is from the foot of one: across, along, and up. */
  static from(b: Block, s: number, a: number, rho: number, out: { x: number; z: number; y: number }) { const R = wallAt(b.s, b.a), x = round(a, b.a) * R, z = s - b.s, c = Math.cos(b.yaw), k = Math.sin(b.yaw); out.x = c * x - k * z; out.z = k * x + c * z; out.y = R - rho; return out; }
  /** Pushes a body `tall` high out sideways: metres across and along, or null if it was not in anything. */
  push(s: number, a: number, rho: number, radius: number, tall: number): { x: number; z: number } | null {
    let X = 0, Z = 0, any = false; const q = { x: 0, y: 0, z: 0 }, R = Math.max(rho, 1);
    for (const b of this.near(s)) {
      Blocks.from(b, s + Z, a + X / R, rho, q); if (q.y > b.hi - 0.72 || q.y + tall < b.lo) continue; let dx = 0, dz = 0;
      if (b.r !== undefined) { const d = Math.hypot(q.x, q.z), k = b.r + radius - d; if (k <= 0) continue; dx = (d > 1e-4 ? q.x / d : 1) * k; dz = (d > 1e-4 ? q.z / d : 0) * k; }
      else { const ex = b.w + radius - Math.abs(q.x), ez = b.l + radius - Math.abs(q.z); if (ex <= 0 || ez <= 0) continue; if (ex < ez) dx = ex * (q.x < 0 ? -1 : 1); else dz = ez * (q.z < 0 ? -1 : 1); }
      const c = Math.cos(b.yaw), k = Math.sin(b.yaw); X += c * dx + k * dz; Z += -k * dx + c * dz; any = true;
    }
    return any ? { x: X, z: Z } : null;
  }
  /** The top of whatever is under a point, metres over the ground it stands on, with that ground's radius; or null. */
  top(s: number, a: number, rho: number): number | null { let best: number | null = null; const q = { x: 0, y: 0, z: 0 }; for (const b of this.near(s)) { Blocks.from(b, s, a, rho, q); if (q.y < b.hi - 0.75) continue; if (b.r !== undefined ? q.x * q.x + q.z * q.z > b.r * b.r : Math.abs(q.x) > b.w || Math.abs(q.z) > b.l) continue; const h = -(wallAt(b.s, b.a) - b.hi); if (best === null || h > best) best = h; } return best; }
  in(s: number, a: number, rho: number, more = 0): boolean { const q = { x: 0, y: 0, z: 0 }; for (const b of this.near(s)) { Blocks.from(b, s, a, rho, q); if (q.y > b.hi + more || q.y < b.lo - more) continue; if (b.r !== undefined ? Math.hypot(q.x, q.z) < b.r + more : Math.abs(q.x) < b.w + more && Math.abs(q.z) < b.l + more) return true; } return false; }
}

/** Is there a window in the skin here? The gallery has them between the ribs. 1 in the middle of one, 0 outside. The card has the same sum. */
export const BAY = 20, RIB0 = 410, RIBS = 11;
export function pane(s: number, a: number): number { if (s < RIB0 || s > RIB0 + BAY * (RIBS - 1)) return 0; const f = (s - RIB0) / BAY, u = (f - Math.floor(f) - 0.5) * 2, w = (((a / TAU) * 5 + 0.25) % 1 + 1) % 1, v = (w - 0.5) * 2; return Math.max(0, 1 - Math.max(u * u * u * u * 1.9 + v * v * 1.25, 0)); }

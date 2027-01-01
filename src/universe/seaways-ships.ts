import { clamp, lerp, saturate } from '../core/math';
import type { ShipKind } from './seaways';
import { Solids } from './solids';

/**
 * The lines of a ship, and where one can stand in her. Ship's axes: the bow is at -z, starboard is +x, and y 0 is the water she was drawn to
 * float in. The same few sums make the hull that is drawn, the deck that is walked on and the side that is bumped into, so they cannot fall out.
 */
export interface Form {
  /** Length, breadth, depth under water, side above it amidships, and how much of that is rail above the deck. */ L: number; B: number; D: number; F: number; rail: number;
  /** How much higher the sides run up to bow and stern. */ bow: number; stern: number;
  /** Where she is broadest, 0 the bow to 1 the stern; how bluff the bow is, 0.4 blunt to 1.2 a knife; and how broad she is cut off behind, of her beam. */ wide: number; fine: number; cut: number;
  /** How round amidships, 0.3 a box to 1 a wedge; and how far stem and sternpost lean out, metres. */ round: number; rake: number; over: number;
}
export interface Post { x: number; z: number; /** Facing, radians: 0 towards the bow, and round to starboard. */ a: number; does: 'helm' | 'haul' | 'look' | 'stand' | 'sit' | 'mend' | 'ride'; /** Only one of the passengers. */ guest?: boolean }
export interface Raised { z0: number; z1: number; /** Over the water, and half its breadth if it is not the ship's own. */ y: number; w?: number; x?: number }
export interface Spec extends Form {
  kind: ShipKind; one: string; what: string; sails: boolean;
  /** How slowly she rolls, seconds; how far a breeze lays her over, radians. */ roll: number; heel: number;
  /** Solid lumps on deck: middle x, z, half sizes, height from the deck, and whether one may stand on it. */ lumps: readonly (readonly [x: number, z: number, hx: number, hz: number, h: number, top?: 1])[];
  raised?: readonly Raised[]; /** Stairs: x, half breadth, from z to z, from y to y. */ stairs?: readonly (readonly [x: number, w: number, z0: number, z1: number, y0: number, y1: number])[];
  /** Where somebody steps aboard, where the helm is, where the chart or bunk is, somewhere to lean and fish. */ gate: readonly [number, number]; helm: readonly [number, number]; bunk: readonly [number, number]; rail1: readonly [number, number];
  crew: readonly Post[]; /** Lanterns and lit windows: x, y over the water, z, how strong, 1 an ordinary lamp. */ lamps: readonly (readonly [number, number, number, number])[];
  /** Metres from deck to truck of the tallest thing in her, and how much of a wake she pulls. */ tall: number; wash: number; engine: number;
}
const H = Math.PI / 2;
const G = (x: number, z: number, a: number, does: Post['does'] = 'stand'): Post => ({ x, z, a, does, guest: true }), P = (x: number, z: number, a: number, does: Post['does']): Post => ({ x, z, a, does });
export const SPEC: Record<ShipKind, Spec> = {
  smack: { kind: 'smack', one: 'Fishing smack', what: 'One mast, three hands and a smell.', sails: true, L: 11.4, B: 3.7, D: 1.3, F: 1.25, rail: 0.5, bow: 0.75, stern: 0.2, wide: 0.44, fine: 0.72, cut: 0.62, round: 0.62, rake: 0.7, over: 0.7, roll: 2.6, heel: 0.15, tall: 10.5, wash: 0.55, engine: 0,
    lumps: [[0, -2.5, 0.72, 0.95, 0.75, 1], [0, 0.9, 0.7, 0.75, 0.42, 1], [0, -1.3, 0.14, 0.14, 9]], gate: [1.1, 2.6], helm: [0, 4.3], bunk: [0, -0.55], rail1: [-1.2, 2.2], crew: [P(0.35, 4.2, 0, 'helm'), P(-0.95, 2.4, -H, 'haul'), P(0.9, 0.3, 2.4, 'mend')], lamps: [[0, 3.4, -1.05, 0.9], [0, 2.1, 4.9, 0.6]] },
  clipper: { kind: 'clipper', one: 'Three-master', what: 'Eleven sails, a cook, and nobody who will admit to being in charge.', sails: true, L: 33, B: 7.5, D: 2.9, F: 2.95, rail: 0.95, bow: 1.35, stern: 0.75, wide: 0.42, fine: 0.86, cut: 0.7, round: 0.5, rake: 3, over: 2, roll: 4.6, heel: 0.1, tall: 25, wash: 1, engine: 0,
    lumps: [[0, -10, 0.34, 0.34, 20], [0, 0.2, 0.36, 0.36, 20], [0, 9.1, 0.3, 0.3, 20], [0, -5.2, 1.4, 2.3, 2.1, 1], [0, 4.5, 1.2, 1.3, 0.55, 1], [0, -13, 0.4, 0.4, 0.95]], raised: [{ z0: 10.6, z1: 16.4, y: 3.9 }], stairs: [[-2.1, 0.55, 7.9, 10.7, 2, 3.9], [2.1, 0.55, 7.9, 10.7, 2, 3.9]], gate: [2.9, 2.2], helm: [0, 13.4], bunk: [0, 7.4], rail1: [-3, -2],
    crew: [P(0.3, 13.5, 0, 'helm'), P(-2.6, -8.2, -H, 'haul'), P(2.7, -0.8, H, 'haul'), P(0.9, -13.4, 0, 'look'), P(1.9, 4.4, -H, 'mend'), P(1.6, 12, 0.3, 'stand'), G(-2.9, 4.5, -H), G(-2.9, 5.5, -2), G(2.8, -4.2, H)], lamps: [[0, 5.9, 16, 1.6], [-2.6, 4.6, 10.7, 0.8], [2.6, 4.6, 10.7, 0.8], [0, 4.3, -7.6, 1], [0, 4.3, -2.7, 1]] },
  junk: { kind: 'junk', one: 'Junk', what: 'Sails like a fan and a stern like a house. Nobody has ever sunk one on purpose.', sails: true, L: 24, B: 7.2, D: 1.9, F: 2.3, rail: 0.75, bow: 1.15, stern: 1.5, wide: 0.55, fine: 0.5, cut: 0.78, round: 0.5, rake: 2.2, over: 1.6, roll: 3.8, heel: 0.08, tall: 17, wash: 0.8, engine: 0,
    lumps: [[0, -7.6, 0.26, 0.26, 12], [0, -0.3, 0.32, 0.32, 15], [0, 6.1, 2.0, 1.9, 2.1, 1], [0, -3.7, 1.2, 1.5, 0.6, 1], [1.5, 2.2, 0.5, 0.5, 0.85, 1]], raised: [{ z0: 8.2, z1: 11.7, y: 3.55 }], stairs: [[-2.45, 0.45, 5.9, 8.3, 1.75, 3.55]], gate: [2.7, 1.2], helm: [0, 10], bunk: [0, 3.9], rail1: [-2.8, -1.5],
    crew: [P(0.35, 10, 0, 'helm'), P(-2.5, -6, -2, 'haul'), P(1.5, -2, 3, 'mend'), P(0.3, -10, 0, 'look'), G(2.6, -1.2, H), G(-2.7, 1.2, -H), G(-1.9, 2, 1, 'sit'), G(1.9, 9.2, 2)], lamps: [[-1.5, 4.5, 4.1, 1], [1.5, 4.5, 4.1, 1], [0, 5.6, 11.3, 1.4], [0, 4, -7.9, 0.8]] },
  paddle: { kind: 'paddle', one: 'Paddle ferry', what: 'Two wheels, one funnel, and a tea urn older than either.', sails: false, L: 31, B: 6.6, D: 1.7, F: 2.2, rail: 0.95, bow: 0.55, stern: 0.35, wide: 0.48, fine: 0.8, cut: 0.72, round: 0.4, rake: 1.5, over: 1.3, roll: 3.6, heel: 0.015, tall: 11, wash: 1.15, engine: 1,
    lumps: [[0, 3.3, 2.05, 5.6, 2.35], [0, -4.2, 1.3, 1.1, 2.35], [0, -0.9, 0.75, 0.75, 9.5]], raised: [{ z0: -6.2, z1: 9.6, y: 3.75, w: 2.95 }], stairs: [[-2.45, 0.45, 9.5, 12.4, 3.75, 1.35]], gate: [2.7, -7.6], helm: [0, -4.5], bunk: [1.5, 9.9], rail1: [-2.8, 11.2],
    crew: [P(0, -4.6, 0, 'helm'), P(1.2, -12.6, 0.2, 'look'), P(2.5, -7.9, H, 'stand'), G(-2.2, 2.4, -H), G(-2.2, 3.4, -H), G(2.2, 5.4, H), G(1.4, 8.3, 2.6, 'sit'), G(-1, 8.4, 3, 'sit'), G(-1.6, -9.5, -1), G(0.8, -10.4, 0), G(0.4, 12.6, 3)], lamps: [[-2.5, 3.5, -6, 1], [2.5, 3.5, -6, 1], [-2.5, 3.5, 2, 1], [2.5, 3.5, 2, 1], [-2.5, 3.5, 9.2, 1], [2.5, 3.5, 9.2, 1], [0, 6.1, -5.8, 0.6]] },
  barge: { kind: 'barge', one: 'Grain barge', what: 'Flat underneath, red on top, and full of somebody’s supper.', sails: true, L: 26, B: 6.6, D: 1.2, F: 1.55, rail: 0.5, bow: 0.7, stern: 0.45, wide: 0.5, fine: 0.5, cut: 0.72, round: 0.28, rake: 0.6, over: 0.5, roll: 3.4, heel: 0.07, tall: 19, wash: 0.7, engine: 0,
    lumps: [[0, -5.9, 0.28, 0.28, 13], [0, -2.4, 1.75, 2.5, 0.75, 1], [0, 4, 1.95, 2.5, 0.75, 1], [0, 8.6, 1.5, 1.15, 0.85, 1], [0, -9.9, 0.5, 0.35, 0.75]], gate: [2.6, 7.4], helm: [0, 11], bunk: [0, 7], rail1: [-2.7, 0.9], crew: [P(0.3, 11, 0, 'helm'), P(-2.5, -4.6, -2, 'haul'), P(1, -3, 2.6, 'sit'), G(2.5, 0.8, H)], lamps: [[0, 3.2, 7.3, 0.9], [0, 3.3, -6.2, 0.9], [0.8, 2.9, 12, 0.6]] },
  proa: { kind: 'proa', one: 'Outrigger', what: 'A log, a smaller log, and a sail like a wing. Nothing afloat is quicker for the money.', sails: true, L: 13, B: 1.7, D: 0.7, F: 1.1, rail: 0.3, bow: 1.15, stern: 0.95, wide: 0.5, fine: 0.95, cut: 0.06, round: 0.75, rake: 1.3, over: 1.1, roll: 1.9, heel: 0.07, tall: 9.5, wash: 0.4, engine: 0,
    lumps: [[0, -1.9, 0.09, 0.09, 7.5], [2.3, 0.5, 0.75, 0.85, 1.05, 1]], raised: [{ z0: -2, z1: 2.5, y: 1.02, x: 1.7, w: 1.75 }], gate: [1.2, 2], helm: [0, 3.4], bunk: [1.5, -0.7], rail1: [0.9, 2.1], crew: [P(0, 3.4, 0, 'helm'), P(1.2, -1.2, H, 'haul')], lamps: [[0, 2.6, 4.5, 0.6], [1.6, 2.2, 1.4, 0.6]] },
  foil: { kind: 'foil', one: 'Hydrofoil', what: 'Stands up out of the water when it is in a hurry, and it is always in a hurry.', sails: false, L: 21, B: 5.6, D: 1.3, F: 1.75, rail: 0.8, bow: 0.4, stern: 0.05, wide: 0.6, fine: 0.92, cut: 0.9, round: 0.55, rake: 2.6, over: 0.1, roll: 3, heel: -0.05, tall: 5.5, wash: 1.2, engine: 2,
    lumps: [[0, 0.6, 1.9, 5.3, 2.25]], gate: [2.1, 7.4], helm: [0, -6], bunk: [-0.9, 6.9], rail1: [-2.1, 8.6], crew: [P(0.6, -6.6, 0, 'look'), P(1.9, 7.7, H, 'stand'), G(-1.6, 8.3, -2), G(0.4, 9, 3, 'sit')], lamps: [[-1.2, 3, 6.3, 1], [1.2, 3, 6.3, 1], [0, 2.7, -5.5, 0.6]] },
  tramp: { kind: 'tramp', one: 'Tramp freighter', what: 'Mostly rust, all of it loyal.', sails: false, L: 33.5, B: 7.9, D: 2.6, F: 2.85, rail: 0.95, bow: 1.25, stern: 0.5, wide: 0.5, fine: 0.62, cut: 0.6, round: 0.32, rake: 1.3, over: 1.5, roll: 4.4, heel: 0.01, tall: 13, wash: 1.05, engine: 1,
    lumps: [[0, 9.9, 2.5, 2.6, 4.7], [0, -7.6, 1.9, 2.5, 0.95, 1], [0, 1.5, 1.9, 2.7, 0.95, 1], [0, -3.1, 0.3, 0.3, 10], [-2.2, 5.6, 0.7, 0.7, 1.2, 1]], gate: [3.1, 5.9], helm: [0, 6.9], bunk: [1.2, 7], rail1: [-3.1, -2.6], crew: [P(0.6, 6.9, 0, 'stand'), P(2.9, -3.4, H, 'haul'), P(-1.1, 1, 2, 'sit'), P(0.8, -13, 0, 'look'), G(-3.1, 4, -H)], lamps: [[-2.2, 4.7, 7.1, 1], [2.2, 4.7, 7.1, 1], [0, 6, -3.1, 1.5], [0, 7.5, 7.2, 0.6]] },
  watcher: { kind: 'watcher', one: 'Whale-watcher', what: 'She used to hunt them. Now she apologises to them, twice a day, with tea.', sails: false, L: 24, B: 6, D: 1.9, F: 2, rail: 0.9, bow: 1.5, stern: 0.3, wide: 0.46, fine: 0.78, cut: 0.62, round: 0.5, rake: 1.8, over: 1.4, roll: 3.4, heel: 0.015, tall: 12.5, wash: 0.85, engine: 1,
    lumps: [[0, 0.5, 1.35, 1.7, 2.5], [0, 4, 0.72, 0.72, 5], [0, -5.1, 0.22, 0.22, 10.5], [0, 7, 0.45, 1.5, 0.5, 1]], raised: [{ z0: -11.2, z1: -8.2, y: 2.75, w: 1.25 }], stairs: [[0, 0.5, -6.2, -8.3, 1.2, 2.75]], gate: [2.3, 5.4], helm: [0, -1.55], bunk: [0, 5.3], rail1: [-2.3, -3],
    crew: [P(0, -1.6, 0, 'stand'), P(0.5, -9.2, 0.2, 'look'), P(1.9, 5.6, H, 'stand'), G(-2.1, -4.4, -H), G(-2.1, -3.4, -H), G(2, -4, H), G(0, 7.1, H, 'sit'), G(0, 8, -H, 'sit'), G(2, 2.6, H)], lamps: [[0, 3.9, 9.6, 1], [0, 4.2, -5.4, 1], [-1.3, 3.4, 2.5, 0.8], [1.3, 3.4, 2.5, 0.8]] },
  dory: { kind: 'dory', one: 'Dory', what: 'One sail and one person. Goes where you look.', sails: true, L: 6.2, B: 2.2, D: 0.45, F: 0.78, rail: 0.46, bow: 0.5, stern: 0.2, wide: 0.48, fine: 0.72, cut: 0.6, round: 0.5, rake: 0.55, over: 0.3, roll: 1.6, heel: 0.2, tall: 6, wash: 0.35, engine: 0.3, lumps: [[0, -1.35, 0.07, 0.07, 5], [0, -2.1, 0.5, 0.25, 0.3, 1]], gate: [0.5, 0.6], helm: [0, 1.9], bunk: [0, -1.5], rail1: [-0.45, 0.4], crew: [], lamps: [[0, 1.7, 2.9, 0.6]] },
  cutter: { kind: 'cutter', one: 'Cutter', what: 'Big enough to sleep in, small enough to sail by yourself.', sails: true, L: 10.4, B: 3.3, D: 1.2, F: 1.2, rail: 0.45, bow: 0.65, stern: 0.2, wide: 0.45, fine: 0.8, cut: 0.6, round: 0.6, rake: 0.9, over: 0.9, roll: 2.4, heel: 0.2, tall: 11.5, wash: 0.55, engine: 0.3, lumps: [[0, -0.9, 0.85, 1.5, 0.72, 1], [0, -2.75, 0.12, 0.12, 9]], gate: [1, 1.9], helm: [0, 3.5], bunk: [0, 0.95], rail1: [-1.05, 1.8], crew: [], lamps: [[0, 2.5, 0.75, 0.9], [0, 1.9, 4.6, 0.6]] },
  raider: { kind: 'raider', one: 'Raider', what: 'Black sails and no manners.', sails: true, L: 18, B: 4.4, D: 1.2, F: 1.7, rail: 0.6, bow: 0.9, stern: 0.8, wide: 0.5, fine: 0.85, cut: 0.5, round: 0.5, rake: 2, over: 1.6, roll: 2.8, heel: 0.12, tall: 13, wash: 0.8, engine: 0, lumps: [[0, -4, 0.18, 0.18, 9], [0, 3, 0.18, 0.18, 9], [0, -0.6, 0.9, 1, 0.7, 1]], gate: [1.6, 1.2], helm: [0, 7], bunk: [0, 1.2], rail1: [-1.6, -2], crew: [P(0.3, 7, 0, 'helm'), P(1.2, 0.7, 0.5, 'stand'), P(-1.3, -3, -0.4, 'stand'), P(0.8, -5.8, 0, 'look'), P(-1, 4.4, 0, 'stand')], lamps: [[0, 2.9, 8.3, 0.9], [0, 2.8, -4.3, 0.6]] },
};
export const tOf = (f: Form, z: number) => z / f.L + 0.5;
/** Half the breadth at the rail. */
export function half(f: Form, t: number): number { if (t <= 0 || t > 1) return 0; return f.B * 0.5 * (t < f.wide ? (1 - (1 - t / f.wide) ** 2) ** f.fine : 1 - (1 - f.cut) * ((t - f.wide) / (1 - f.wide)) ** 2.4); }
/** Height of the rail over the water. */
export const sheer = (f: Form, t: number) => f.F + (t < 0.5 ? f.bow * (1 - t * 2) ** 2.2 : f.stern * (t * 2 - 1) ** 2.2);
export const deckY = (f: Form, z: number) => sheer(f, clamp(tOf(f, z), 0, 1)) - f.rail;
/** A point of the skin: `t` bow to stern, `a` keel to rail, starboard side. */
export function skin(f: Form, t: number, a: number): [number, number, number] {
  const end = Math.max(1 - t / 0.34, 0), run = Math.max((t - 0.62) / 0.38, 0), top = sheer(f, t), deep = -f.D * (1 - end ** 3 * 0.55) * (1 - run ** 2.2 * 0.75), y = lerp(deep, top, a), e = lerp(lerp(f.round, 1.5, end ** 1.3), 1.25, run ** 1.6 * 0.8), x = half(f, t) * Math.sin(Math.min(1, a * lerp(1.45, 1.02, Math.max(end, run * 0.7))) * H) ** e;
  return [x, y, (t - 0.5) * f.L + f.rake * (1 - a) ** 1.3 * (1 - t) ** 5 - f.over * (1 - a) ** 1.4 * t ** 7];
}
/** What she is to walk about in. */
export class Decks {
  readonly S = new Solids(); readonly reach: number;
  constructor(readonly f: Spec) {
    this.reach = Math.hypot(f.L / 2, f.B / 2) + 4; for (const [x, z, hx, hz, h, top] of f.lumps) { const y = deckY(f, z); this.S.box({ x, z, r: 0, hx, hz, y0: y - 0.5, y1: y + h, top: !!top }); }
    for (const r of f.raised ?? []) { const w = r.w ?? half(f, tOf(f, (r.z0 + r.z1) / 2)) - 0.15; this.S.slab({ x: r.x ?? 0, z: (r.z0 + r.z1) / 2, r: 0, hx: w, hz: (r.z1 - r.z0) / 2, y: r.y }); if (r.y - deckY(f, (r.z0 + r.z1) / 2) > 1.9) this.S.lid({ x: 0, z: (r.z0 + r.z1) / 2, r: 0, hx: w, hz: (r.z1 - r.z0) / 2, y: r.y - 0.2 }); }
    for (const [x, w, z0, z1, y0, y1] of f.stairs ?? []) this.S.slab({ x, z: (z0 + z1) / 2, r: 0, hx: w, hz: Math.abs(z1 - z0) / 2, y: (y0 + y1) / 2, sz: (y1 - y0) / (z1 - z0) });
  }
  /** Whether a spot is over her at all, give or take. */
  over(x: number, z: number, r = 0) { const t = tOf(this.f, z); if (t < -r / this.f.L || t > 1 + r / this.f.L) return false; if (Math.abs(x) < half(this.f, clamp(t, 0.03, 1)) + r) return true; return (this.f.raised ?? []).some((q) => q.x !== undefined && Math.abs(x - q.x) < q.w! + r && z > q.z0 - r && z < q.z1 + r); }
  floor(x: number, y: number, z: number) { let h = -Infinity; if (this.over(x, z, 0.02)) { const d = half(this.f, tOf(this.f, z)) > Math.abs(x) ? deckY(this.f, z) : -Infinity; if (y > d - 1.1) h = d; } return Math.max(h, this.S.floor(x, y, z)); }
  /** Where a body whose feet are at `y` ends up instead, or null. On deck the rail keeps people in; from the water the side keeps them out. */
  shove(x: number, y: number, z: number, r: number): [number, number] | null {
    const f = this.f, t = tOf(f, z); if (Math.abs(z) > f.L / 2 + r + 0.5 || Math.abs(x) > this.reach) return null; const deck = deckY(f, z), to = this.S.shove(x, y, z, r); let moved = !!to; if (to) [x, z] = to;
    const wing = (f.raised ?? []).find((q) => q.x !== undefined && z > q.z0 - 0.3 && z < q.z1 + 0.3);
    if (y > deck - 0.7) {
      // Over the rail is over the rail: somebody who has jumped that high means it.
      const up = (f.raised ?? []).some((q) => y > q.y - 0.5 && z > q.z0 - 0.4 && z < q.z1 + 0.4 && q.y > deck + 0.5), top = (up ? (f.raised ?? [])[0]!.y + 0.9 : deck + Math.max(0.55, f.rail)) - 0.12; if (y > top) return moved ? [x, z] : null;
      const w = Math.max(0.15, half(f, clamp(t, 0.02, 1)) - 0.1 - r), hi = wing ? wing.x! + wing.w! - r * 0.6 : w, lo = -w, e = 0.35 / f.L + r / f.L; if (Math.abs(x) < half(f, clamp(t, 0.02, 1)) + 0.35 || (wing && x < hi + 0.5)) { if (x > hi) { x = hi; moved = true; } else if (x < lo) { x = lo; moved = true; } if (wing && x > w) { const z2 = Math.min(wing.z1 - 0.12, Math.max(wing.z0 + 0.12, z)); if (z2 !== z) { z = z2; moved = true; } } if (t < 0.05 + e && t > -0.02) { z = (0.05 + e - 0.5) * f.L; moved = true; } else if (t > 1 - e && t < 1.03) { z = (1 - e - 0.5) * f.L; moved = true; } }
    } else if (y < sheer(f, clamp(t, 0, 1)) && t > 0 && t < 1) { const w = half(f, t) * 0.95 + r; if (Math.abs(x) < w) { x = Math.sign(x || 1) * w; moved = true; } }
    return moved ? [x, z] : null;
  }
  inside(x: number, y: number, z: number) { const t = tOf(this.f, z), w = half(this.f, t), d = deckY(this.f, z); if (w > 0 && y < d && y > -this.f.D && Math.abs(x) < w) return true; if (y < d + this.f.rail && y > d && Math.abs(Math.abs(x) - w) < 0.14 && t > 0 && t < 1) return true; return this.S.inside(x, y, z); }
}
/** Boats one can have: what they cost to hire for the day and to keep, and how they go. */
export interface Own { kind: ShipKind; hire: number; price: number; /** Metres a second with everything right; how quickly she answers; under engine alone. */ best: number; turn: number; motor: number; note: string }
export const OWN: readonly Own[] = [
  { kind: 'dory', hire: 25, price: 380, best: 10.5, turn: 1.15, motor: 5.5, note: 'Light and quick to turn' }, { kind: 'cutter', hire: 60, price: 1900, best: 13.5, turn: 0.75, motor: 6.5, note: 'Steady in a sea, with a bunk and a winch for the net' }, { kind: 'proa', hire: 80, price: 2600, best: 19, turn: 0.8, motor: 4.5, note: 'The fastest thing under sail' },
];
/** How well a hull goes by how far off the wind she points: nothing straight into it, best across it. `a` radians, 0 dead into the wind. */
export function polar(a: number): number { const k = Math.abs(a) / Math.PI; return saturate((k - 0.17) / 0.16) * (k < 0.6 ? lerp(0.74, 1, saturate((k - 0.3) / 0.25)) : lerp(1, 0.72, (k - 0.6) / 0.4)); }

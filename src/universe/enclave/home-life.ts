import type { Rng } from '../../core/rng';
import type { Block } from '../cityvol';
import type { PeopleId } from '../peoples';
import type { Fit } from '../streetplan';
import { ashore } from './homeware';
import { bars } from './lay';

/**
 * Who is at home in a quarter and what they are about: somebody behind every other counter, people eating at the fires, on the
 * seats and at the shrines, at whatever work the place is known for, and at the heart of it the thing this people does together.
 * Worked out from the plan of the street, so whatever is put out there has somebody at it. game/streetlife.ts gives them bodies.
 */

/** What their hands are at. The poses are in game/homework.ts. */
export type Doing = 'serve' | 'stir' | 'eat' | 'hammer' | 'pray' | 'tend' | 'mend' | 'sway' | 'stamp' | 'trade' | 'drill' | 'clap' | 'tell' | 'draw' | 'kite';
export interface HomeSpot { x: number; z: number; /** Unit, the way they look. */ dx: number; dz: number; idle: number; /** As StreetLife has it: 2 on the ground, 3 on a bench. */ sit?: number; small?: boolean; plays?: boolean; does?: Doing; /** One of the people whose quarter it is, whoever else is about. */ own?: boolean }
/** `turn`: metres a second they go round their middle, all together. */
export interface HomeScene { spots: HomeSpot[]; at: readonly [number, number]; room: number; turn?: number; /** Something the whole quarter comes for. */ rite?: boolean }

type Side = -1 | 0 | 1;
/** By the end of a thing's name: what somebody of the house does there and on which side of it, how often there is anybody, and how many others stop in front. */
interface Post { re: RegExp; does?: Doing; side: Side; often: number; guests?: readonly [number, number]; what?: Doing; sit?: number }
const USUAL: readonly Post[] = [
  { re: /grill$/, does: 'stir', side: -1, often: 0.95, guests: [1, 4], what: 'eat' },
  { re: /(stall|counter)$/, does: 'serve', side: -1, often: 0.72, guests: [0, 3] },
  { re: /shrine$/, does: 'pray', side: 1, often: 0.85 },
  { re: /(seat|bench)$/, side: 0, often: 0.5, sit: 3 },
];
/** The craft of each: which of their things is worked at, and how. */
const CRAFT: Record<PeopleId, readonly Post[]> = {
  veshi: [{ re: /(creels|rack|tub)$/, does: 'mend', side: 1, often: 0.7 }, { re: /boat$/, does: 'draw', side: 1, often: 0.4 }],
  korrum: [{ re: /anvil$/, does: 'hammer', side: 1, often: 0.95 }, { re: /(stack|coal)$/, does: 'tend', side: 1, often: 0.35 }],
  ithiri: [{ re: /pots$/, does: 'tend', side: 1, often: 0.4 }, { re: /perch\.seat$/, does: 'kite', side: 1, often: 0.55 }],
  tessar: [{ re: /rug\.stall$/, does: 'trade', side: -1, often: 1, guests: [1, 3], what: 'trade' }, { re: /jars$/, does: 'draw', side: 1, often: 0.4 }],
  nuumi: [{ re: /(shroom|jar|bed)$/, does: 'tend', side: 1, often: 0.32 }],
  thessil: [{ re: /(bed|fern|pot)$/, does: 'tend', side: 1, often: 0.4 }],
  kyth: [{ re: /(bed|pot)$/, does: 'tend', side: 1, often: 0.32 }],
  unowned: [{ re: /(crate|dock|lift)$/, does: 'mend', side: 1, often: 0.45 }],
};
/**
 * What they do together at the heart, evening after evening: `n` of them `r` metres out from the middle of the open ground,
 * looking in, along or out, and with how many of the neighbours looking on.
 */
interface Rite { n: number; r: number; does: Doing; look: 'in' | 'along' | 'out' | 'one way'; turn?: number; sit?: number; small?: boolean; /** Somebody in the middle, at what. */ mid?: Doing | 'plays'; watch: number }
export const RITE: Record<PeopleId, Rite> = {
  veshi: { n: 9, r: 3.1, does: 'sway', look: 'in', mid: 'plays', watch: 5 },
  korrum: { n: 8, r: 2.7, does: 'stamp', look: 'in', mid: 'hammer', watch: 6 },
  ithiri: { n: 8, r: 2.9, does: 'kite', look: 'along', turn: 1.5, small: true, mid: 'clap', watch: 5 },
  tessar: { n: 7, r: 2.6, does: 'clap', look: 'in', mid: 'trade', watch: 4 },
  nuumi: { n: 9, r: 2.8, does: 'clap', look: 'in', sit: 2, mid: 'tell', watch: 3 },
  thessil: { n: 7, r: 2.4, does: 'tend', look: 'in', watch: 4 },
  kyth: { n: 12, r: 3.3, does: 'sway', look: 'along', turn: 0.8, watch: 3 },
  unowned: { n: 9, r: 1.5, does: 'drill', look: 'one way', watch: 4 },
};

const TAU = Math.PI * 2;
/** Whether somebody could stand there: no wall, nothing solid, nothing wet. */
export function stander(o: Block, plan: readonly Fit[]) {
  const wall = o.vols.filter((v) => v.b < 2 && (bars(v) || v.t > 0.9)), dry = ashore(o), solid = plan.filter((f) => f.solid || /(pool|canal|basin|pit|blaze)/.test(f.k)), [x0, x1, z0, z1] = o.lot;
  return (x: number, z: number, r: number) => {
    if (x < x0 + r || x > x1 - r || z < z0 + r || z > z1 - r || !dry(x, z)) return false;
    for (const v of wall) if (Math.abs(x - v.x) < v.hx + r && Math.abs(z - v.z) < v.hz + r) return false;
    for (const f of solid) { const c = Math.abs(Math.cos(f.a)), s = Math.abs(Math.sin(f.a)); if (Math.abs(x - f.x) < c * f.hx + s * f.hz + r && Math.abs(z - f.z) < s * f.hx + c * f.hz + r) return false; }
    return true;
  };
}

/** Everybody at home on a block. `heart`: the one at the middle of the quarter, where more goes on. */
export function homely(o: Block, plan: readonly Fit[], people: PeopleId, heart: boolean, r: Rng): HomeScene[] {
  const out: HomeScene[] = [], free = stander(o, plan), posts = [...CRAFT[people], ...USUAL], most = heart ? 46 : 26, mx = (o.lot[0] + o.lot[1]) / 2, mz = (o.lot[2] + o.lot[3]) / 2;
  const add = (spots: HomeSpot[], room = 0.1, more: Partial<HomeScene> = {}) => { if (spots.length) out.push({ spots, at: [spots[0]!.x, spots[0]!.z], room, ...more }); };
  if (heart) for (const s of rite(people, mx, mz, free, r)) add(s.spots, 0.1, s);
  // Nearest the middle first: that is where the quarter is meant to be full.
  const list = plan.filter((f) => f.k[1] === ':').map((f) => ({ f, d: Math.hypot(f.x - mx, f.z - mz) * (heart ? 1 : r.range(0.6, 1.4)) })).sort((a, b) => a.d - b.d);
  let n = 0;
  for (const { f } of list) {
    if (n >= most) break;
    const p = posts.find((q) => q.re.test(f.k)); if (!p || !r.chance(p.often)) continue;
    const fx = -Math.sin(f.a), fz = Math.cos(f.a), at = (u: number, v: number): [number, number] => [f.x + fz * u + fx * v, f.z - fx * u + fz * v], spots: HomeSpot[] = [];
    if (p.sit) {
      // One by themselves, or two with something to say to each other.
      const two = r.chance(0.55); for (const u of two ? [-0.4, 0.4] : [r.range(-0.3, 0.3)]) { const [x, z] = at(u, 0.1), t = two ? Math.sign(u) * 0.3 : 0; spots.push({ x, z, dx: fx - fz * t, dz: fz + fx * t, idle: two ? 1 : r.pick([3, 0]), sit: 3, own: true, does: people !== 'unowned' && r.chance(0.3) ? 'eat' : undefined }); }
      add(spots, 0.1); n += spots.length; continue;
    }
    // Against a wall there is no behind: they come round the front instead.
    const deep = f.hz + 0.42; let side = p.side; let [x, z] = at(0, side * deep); if (!free(x, z, 0.25) && side < 0) { side = 1; [x, z] = at(f.hx * 0.6, deep); } if (!free(x, z, 0.25)) continue;
    spots.push({ x, z, dx: -side * fx, dz: -side * fz, idle: 0, does: p.does, own: true });
    if (p.does === 'pray') for (const u of [-0.95, 0.95]) if (r.chance(0.45)) { const [a, b] = at(u, deep + r.range(0.3, 0.8)); if (free(a, b, 0.25)) spots.push({ x: a, z: b, dx: -fx, dz: -fz, idle: 4, does: 'pray', own: true }); }
    if (p.guests && side < 0) for (let i = r.int(...p.guests), j = 0; j < i; j++) { const [a, b] = at((j - (i - 1) / 2) * 0.85 + r.range(-0.1, 0.1), deep + r.range(0.05, 0.3)); if (free(a, b, 0.25)) spots.push({ x: a, z: b, dx: -fx + r.range(-0.2, 0.2), dz: -fz + r.range(-0.2, 0.2), idle: r.pick([2, 4, 1]), does: p.what && r.chance(0.8) ? p.what : undefined }); }
    add(spots); n += spots.length;
  }
  return out;
}

/** Where on a heart they do it: the open ground nearest the middle, with some room left round it. Metres out from there that are theirs. */
export function gathering(o: Block, plan: readonly Fit[], people: PeopleId) {
  const mx = (o.lot[0] + o.lot[1]) / 2, mz = (o.lot[2] + o.lot[3]) / 2, at = ground(RITE[people].r + 1, mx, mz, stander(o, plan));
  // Its front is towards the middle, as theirs is.
  return at && { x: at[0], z: at[1], r: RITE[people].r + 0.8, a: Math.atan2(at[0] - mx, mz - at[1]) };
}
type Free = (x: number, z: number, r: number) => boolean;
function ground(d: number, mx: number, mz: number, free: Free): [number, number] | null {
  const fits = (x: number, z: number) => { if (!free(x, z, 0.5)) return false; for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; if (!free(x + Math.cos(a) * d, z + Math.sin(a) * d, 0.4) || !free(x + Math.cos(a) * d * 0.5, z + Math.sin(a) * d * 0.5, 0.4)) return false; } return true; };
  for (let i = 0; i < 700; i++) { const t = i * 2.39996, q = 7 + Math.sqrt(i / 700) * 42, x = mx + Math.cos(t) * q, z = mz + Math.sin(t) * q; if (fits(x, z)) return [x, z]; }
  return null;
}
/** The thing they do together. */
function rite(people: PeopleId, mx: number, mz: number, free: Free, r: Rng): HomeScene[] {
  const R = RITE[people], c = ground(R.r + 1, mx, mz, free);
  if (!c) return [];
  const [x, z] = c, spots: HomeSpot[] = [], h = Math.hypot(mx - x, mz - z) || 1, ux = (mx - x) / h, uz = (mz - z) / h;
  if (R.look === 'one way') { const w = Math.ceil(Math.sqrt(R.n)); for (let i = 0; i < R.n; i++) { const u = ((i % w) - (w - 1) / 2) * 1.35, v = (Math.floor(i / w) - (w - 1) / 2) * 1.35; spots.push({ x: x + uz * u + ux * v, z: z - ux * u + uz * v, dx: ux, dz: uz, idle: 0, does: R.does, own: true }); } }
  else for (let i = 0; i < R.n; i++) { const a = (i / R.n) * TAU, p = Math.cos(a), q = Math.sin(a), [dx, dz] = R.look === 'in' ? [-p, -q] : [-q, p]; spots.push({ x: x + p * R.r, z: z + q * R.r, dx, dz, idle: 0, does: R.does, own: true, sit: R.sit, small: R.small && i % 3 !== 0 }); }
  const out: HomeScene[] = [{ spots, at: c, room: 0.1, turn: R.turn, rite: true }];
  if (R.mid) out.push({ spots: [{ x, z, dx: ux, dz: uz, idle: 0, own: true, ...(R.mid === 'plays' ? { plays: true } : { does: R.mid }) }, ...(R.mid === 'trade' ? [{ x: x + ux * 1.15, z: z + uz * 1.15, dx: -ux, dz: -uz, idle: 0, does: 'trade' as const }] : [])], at: c, room: 0.1, rite: true });
  // The neighbours look on from a little way off, families among them.
  const watch: HomeSpot[] = []; for (let i = 0; i < R.watch * 3 && watch.length < R.watch; i++) { const a = r.range(0, TAU), d = R.r + r.range(1.5, 2.6), p = x + Math.cos(a) * d, q = z + Math.sin(a) * d; if (free(p, q, 0.3) && !watch.some((w) => Math.hypot(w.x - p, w.z - q) < 0.8)) watch.push({ x: p, z: q, dx: -Math.cos(a), dz: -Math.sin(a), idle: r.pick([2, 4, 2, 1]), small: r.chance(0.25) }); }
  if (watch.length) out.push({ spots: watch, at: c, room: 0.1, rite: true });
  return out;
}

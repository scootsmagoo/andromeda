import * as THREE from 'three';
import type { Rgb } from '../../../core/math';
import { Rng, hash32 } from '../../../core/rng';
import type { World } from '../../../render/world';
import { kinTalk } from '../../../universe/kinlines';
import { properName } from '../../../universe/names';
import { PEOPLES, PEOPLE_IDS, kinCast, kinOf, type PeopleId } from '../../../universe/peoples';
import type { Purpose } from '../../../universe/character';
import type { Footing } from '../../footing';
import { People, type Company, type Guest, type Path } from '../../people';
import type { InsideOf } from './index';

type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** Who has business in such a building: more of these than of anybody else. As in universe/passers.ts, but these came in on purpose. */
const TRADE: Partial<Record<Purpose, Partial<Record<PeopleId, number>>>> = { harbour: { veshi: 3, kyth: 2, unowned: 1.2 }, bazaar: { tessar: 3, veshi: 1.4, thessil: 1 }, forge: { korrum: 4, unowned: 2 }, breakers: { unowned: 3, korrum: 2, kyth: 1.6 }, court: { tessar: 2, ithiri: 2, nuumi: 1 }, observatory: { nuumi: 3, ithiri: 1.6, thessil: 1 } };
export type Doing = NonNullable<Path['act']>;
const hands = (A: Float32Array, o: number, k: number, r: readonly [number, number, number], l: readonly [number, number, number], lean = 0, twist = 0, crouch = 0) => { A[o] = r[0]; A[o + 1] = r[1]; A[o + 2] = r[2]; A[o + 3] = k; A[o + 4] = l[0]; A[o + 5] = l[1]; A[o + 6] = l[2]; A[o + 7] = k; A[o + 8] = crouch; A[o + 9] = lean * k; A[o + 10] = twist * k; };
/** What people do with their hands all day. */
export const DO = {
  hammer: ((t, k, A, o) => { const u = (t * 0.9) % 1, up = u < 0.6 ? Math.sin((u / 0.6) * 1.57) : Math.max(0, 1 - (u - 0.6) / 0.1), y = 0.92 + 0.85 * up; hands(A, o, k, [0.2, y, -0.42 + 0.2 * up], [-0.14, 0.95, -0.46], 0.3 - 0.25 * up); }) as Doing,
  haul: ((t, k, A, o) => { const a = t * 1.3; hands(A, o, k, [0.2, 1.1 + Math.sin(a) * 0.28, -0.45 + Math.cos(a) * 0.1], [-0.2, 1.1 + Math.sin(a + 2.2) * 0.28, -0.45 + Math.cos(a + 2.2) * 0.1], 0.18); }) as Doing,
  sort: ((t, k, A, o) => { const s = Math.sin(t * 1.7), c = Math.sin(t * 2.3 + 1); hands(A, o, k, [0.2 + 0.16 * s, 0.98 + 0.05 * c, -0.5], [-0.2 + 0.16 * c, 0.98 + 0.05 * s, -0.48], 0.24, 0.15 * s); }) as Doing,
  write: ((t, k, A, o) => hands(A, o, k, [0.16 + 0.04 * Math.sin(t * 0.7), 1.08 + 0.01 * Math.sin(t * 9), -0.42], [-0.18, 1.06, -0.4], 0.2)) as Doing,
  point: ((t, k, A, o) => { const u = Math.max(0, Math.sin(t * 0.5)); A[o] = 0.3; A[o + 1] = 1.1 + 0.6 * u; A[o + 2] = -0.55; A[o + 3] = k * u; A[o + 10] = 0.2 * Math.sin(t * 0.3) * k; }) as Doing,
  carry: ((t, k, A, o) => hands(A, o, k, [0.24, 1.02, -0.38], [-0.24, 1.02, -0.38], 0.06, 0.04 * Math.sin(t))) as Doing,
  mind: ((t, k, A, o) => { A[o + 9] = (0.12 + 0.05 * Math.sin(t * 0.4)) * k; A[o + 10] = 0.35 * Math.sin(t * 0.23) * k; }) as Doing,
  /** Sitting and listening, hands in the lap. */
  sit: ((t, k, A, o) => { hands(A, o, 0.8 + 0.2 * k, [0.11, 0.7, -0.3], [-0.11, 0.7, -0.3], 0.05 + 0.04 * Math.sin(t * 0.2), 0.12 * Math.sin(t * 0.17)); A[o + 8] = 3; }) as Doing,
} as const;

interface One { cast: number; scale: number; cloth: Rgb; trim: Rgb; seed: number; name: string; title?: string; line?: string }
/** Everybody inside one building: who they are and where they are. The room says how many and where; who turns up is up to the town. */
export class Folks implements Company {
  readonly paths: Path[] = []; readonly guests: Guest[] = [];
  /** Cloth those who work here wear, if they are given any. */
  private all: One[] = []; private odds: (readonly [PeopleId, number])[]; people: People | null = null; private strollers = 0;
  constructor(readonly of: InsideOf, private cloth: Rgb, private trim: Rgb) { const T = TRADE[of.purpose] ?? {}; this.odds = PEOPLE_IDS.map((p) => [p, (PEOPLES[p].among[of.style] ?? 0.4) * (T[p] ?? 0.45)] as const); }
  /** Somebody, from a number. `staff` wear the house's colours. */
  who(n: number, staff = false, title?: string, line?: string, kin?: PeopleId | null): One {
    const seed = hash32(this.of.seed, n, 0xf01c), r = new Rng(seed), p = kin === undefined ? (r.next() < 0.62 ? r.weighted(this.odds) : null) : kin, C = (): Rgb => { const l = p ? PEOPLES[p].cloth : [[0.2, 0.12, 0.07], [0.09, 0.14, 0.2], [0.24, 0.2, 0.12], [0.16, 0.05, 0.05], [0.12, 0.16, 0.09]] as Rgb[]; return [...r.pick(l as Rgb[])] as Rgb; };
    return { seed, cast: p ? kinCast(p) : r.pick([0, 0, 1, 3, 4]), scale: r.range(0.94, 1.05), cloth: staff ? this.cloth : C(), trim: staff ? this.trim : C(), name: p ? kinTalk(p, seed, 0).name.split(',')[0]! : properName(r), title, line };
  }
  /** Somebody with a name and something to say, who stays put. `meet` is what comes of speaking to them. */
  guest(n: number, id: string, note: string, x: number, z: number, a: number, meet: () => void, o: { y?: number; reach?: number; staff?: boolean; kin?: PeopleId | null } = {}): Guest {
    const w = this.who(n, o.staff ?? true, undefined, undefined, o.kin), face = V(Math.sin(a), 0, Math.cos(a)), pos = V(x, o.y ?? 0, z), g: Guest = { id: `in-${this.of.purpose}-${id}`, name: w.name, note, look: { cast: w.cast, scale: w.scale, cloth: w.cloth, trim: w.trim, seed: w.seed }, post: { pos, face, front: pos.clone().addScaledVector(face, 1.2) }, reach: o.reach ?? 2.6, meet };
    this.guests.push(g); return g;
  }
  /** Somebody at work, or sitting about. Faces `a`: 0 is +z. */
  hand(n: number, x: number, z: number, a: number, act: Doing | null, o: { y?: number; sit?: boolean; staff?: boolean; title?: string; line?: string; kin?: PeopleId | null } = {}) {
    this.all.push(this.who(n, o.staff ?? true, o.title, o.line, o.kin)); this.paths.push({ pos: V(x, o.y ?? 0, z), dir: V(Math.sin(a), 0, Math.cos(a)), length: 0, post: String(this.all.length - 1), sit: o.sit, act: act ?? undefined });
  }
  /** A stretch to stroll along, by its ends. */
  way(x0: number, z0: number, x1: number, z1: number, y = 0) { const p = V(x0, y, z0), d = V(x1 - x0, 0, z1 - z0), l = d.length(); this.paths.push({ pos: p, dir: d.divideScalar(l || 1), length: l }); }
  stroll(n: number) { this.strollers = n; for (let i = 0; i < n; i++) this.all.push(this.who(500 + i)); }
  open(world: World, on: Footing): People { const jobs = this.paths.filter((p) => p.post).length; return (this.people = new People(world, on, world.sys.civ.faction?.id ?? 0, () => this.paths, jobs + this.strollers, this.of.seed, this, null, this.of.seed, [], this.guests)); }

  // ---- As `People` asks
  private next = 0;
  pick(_p: V3, _r: Rng, post?: string) { if (post !== undefined) return +post; const jobs = this.all.length - this.strollers; return this.strollers ? jobs + (this.next++ % this.strollers) : 0; }
  look(id: number) { const w = this.all[id]!; return { seed: w.seed, scale: w.scale, cast: w.cast, uniform: w.cloth, trim: w.trim }; }
  talk(id: number) {
    const w = this.all[id]!, p = kinOf(w.cast), t = p ? kinTalk(p, w.seed, this.next++) : null; if (w.line && !(this.next++ % 3)) return { name: `${w.name}${w.title ? `, ${w.title}` : ''}`, line: w.line };
    const own = LINES[this.of.purpose] ?? []; return { name: w.title ? `${w.name}, ${w.title}` : t?.name ?? w.name, line: t && this.next % 2 ? t.line : own[(w.seed + this.next) % Math.max(1, own.length)] ?? t?.line ?? 'Good day.' };
  }
  posted() { return 0.3; }
}
/** What people say in there, when asked nothing in particular. */
const LINES: Partial<Record<Purpose, readonly string[]>> = {
  harbour: ['Forty tonnes of lamps and not one of them switched on. I checked. You would, too.', 'The board says on time. The board has always been an optimist.', 'If it is not on the manifest it does not exist, and if it does not exist I am not lifting it.', 'I had money on the Patient Heron. She was exactly that.', 'Mind the hook. It minds nobody.', 'They weigh the ship, then the cargo, then the ship again. I like the part where the numbers agree.'],
  bazaar: ['I came in for one spoon. That was this morning.', 'The first price is a greeting. Do not take it personally.', 'That one bids with an ear. Watch the ear.', 'They swept the roof last year and found three stalls up there, trading.', 'Never look at the thing you want. Look at the thing beside it, and sigh.', 'My stall is the one next to the one everybody goes to.'],
  forge: ['You get used to the heat. The rest of the world gets cold instead.', 'Listen to the hammer. If it stops, run, or have lunch. It depends on the hour.', 'Every bell in town was poured on this floor. One of them is a little sorry about it.', 'Bronze forgives. Iron remembers. Steel takes notes.', 'Do not touch anything that looks cold.', 'I have poured nine thousand hinges. Somewhere nine thousand doors open, and nobody writes.'],
  breakers: ['She carried eleven hundred people once. Now she is mostly door.', 'We found a piano in the last one. In a fuel tank. In tune.', 'Cut on the seam and she comes apart like an orange. Cut off the seam and she comes apart like a neighbour.', 'Nobody cries at a breaking. They just come and stand for a while.', 'I keep one bolt from each. My house is very heavy.', 'If it ticks, it is a clock. If it stops ticking, walk away briskly.'],
  court: ['Both sides were certain. That is how one knows it was worth coming.', 'The clerk has read every law in the building. There are two she likes.', 'It is a small matter. It has always been a small matter. We are in the fourth year of it.', 'I only came in for the quiet, and then there was a vote.', 'You may sit anywhere behind the rail. In front of it one has to have an opinion.', 'They changed the law about fences and now nobody can find the fence.'],
  observatory: ['We photograph it every night. So far it has done nothing, and we have proof.', 'Please do not lean on the sky.', 'That one is called after me. It is very small, and it is going the other way.', 'If you see something move, write down the time first and be amazed after.', 'It is never the lens. It is always the lens.', 'They ask what use it is. I say, look up, and then they stop asking for a bit.'],
};
export { V as at };

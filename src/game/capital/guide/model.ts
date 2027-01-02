import * as THREE from 'three';
import { clamp } from '../../../core/math';
import { hash32 } from '../../../core/rng';
import type { PlanetBody } from '../../../render/planet';
import { AVENUE, DISTRICT } from '../../../universe/citylayout';
import { DEEDS, WARDS, WARD_IDS, type Deed, type PlotAt, type WardId } from '../../../universe/capital';
import { MOONS } from '../../../universe/capital/moons/plan';
import type { Ctx } from '../../field';
import { hourAt } from '../../steads/kit';
import { nexts, onAt, showings, type Showing } from '../next';
import { LOOSE, gripWord, reignOf, type Reign } from '../reign';
import { SIDE, place, primeOf, type Hold } from './relief';

/** What the player has seen of Venar Prime, for as long as the save lasts. */
export interface Seen { /** Plots one has stood in, in order. */ been: string[]; /** How far up the prizes one has been given. */ won: number; /** Been told what the place is. */ told: number; /** Whoever hosts a ward knows one. */ met: string[] }
export const freshSeen = (): Seen => ({ been: [], won: 0, told: 0, met: [] });
export function mendSeen(x: Seen): Seen { const l = (v: unknown, n: number) => (Array.isArray(v) ? [...new Set(v.filter((s): s is string => typeof s === 'string' && s.length < 24))].slice(0, n) : []), n = (v: unknown) => (typeof v === 'number' && v >= 0 && v < 99 ? Math.floor(v) : 0); x.been = l(x.been, 200); x.met = l(x.met, 16); x.won = n(x.won); x.told = n(x.told); return x; }
const mended = new WeakSet<object>();
export function seenOf(c: Pick<Ctx, 'bag'>): Seen { const b = c.bag<Seen>('prime-guide', freshSeen); if (!mended.has(b)) { mendSeen(b); mended.add(b); } return b; }

export const plots = (): readonly PlotAt[] => primeOf().M.plots;
export const plotBy = (id: string) => plots().find((p) => p.def.id === id) ?? null;
export const holdOf = (g: number): Hold => (g >= 60 ? 'his' : g >= LOOSE ? 'slack' : 'free');
export const keyOf = (plot: string) => `f${primeOf().def.id}:sward${plot}`;
/** Whoever the player is, and where: null off the planet. */
export function bodyHere(c: Ctx): PlanetBody | null { const b = c.world.planets.find((p) => p.def.prime); return b && c.near.length() < b.def.radius * 1.5 && c.world.nearest === b ? b : null; }
const V = () => new THREE.Vector3(), q = new THREE.Quaternion(), f = V();
/** A point of the planet on the map, in blocks, which may be off it; and how far it is from the middle, metres. */
export function onMap(p: THREE.Vector3): { x: number; y: number; in: boolean; far: number } {
  const { L, M } = primeOf(), A = axes(), d = f.copy(p).normalize(), far = Math.acos(clamp(d.dot(A.mid), -1, 1)) * L.R, a = L.toCell(d.x, d.y, d.z);
  if (a.face !== M.face || far > 60_000) { const dx = d.dot(A.eu), dy = d.dot(A.ev), l = Math.hypot(dx, dy) || 1; return { x: 16 + (dx / l) * 40, y: 16 - (dy / l) * 40, in: false, far }; }
  const X = a.u - M.x0, Y = SIDE - (a.v - M.y0); return { x: X, y: Y, in: X >= 0 && Y >= 0 && X <= SIDE && Y <= SIDE, far };
}
let ax: { mid: THREE.Vector3; eu: THREE.Vector3; ev: THREE.Vector3 } | null = null;
/** The middle of the map, and right and up on it, planet axes. */
function axes() { if (ax) return ax; const { L, M } = primeOf(), at = (x: number, y: number) => V().set(...L.spot(M.face, M.x0 + x, M.y0 + y)), mid = at(16, 16), e = at(17, 16).sub(mid), n = at(16, 17).sub(mid); return (ax = { mid, eu: e.addScaledVector(mid, -e.dot(mid)).normalize(), ev: n.addScaledVector(mid, -n.dot(mid)).normalize() }); }
/** Which way the player is looking, radians from up the page, clockwise. */
export function facing(c: Ctx, b: PlanetBody): number { const A = axes(); f.copy(c.look).applyQuaternion(q.copy(b.quat).invert()); return Math.atan2(f.dot(A.eu), f.dot(A.ev)); }
/** The middle of a plot, planet axes, on the ground. */
export function plotPos(p: PlotAt): THREE.Vector3 { const { L, M } = primeOf(), d = L.spot(M.face, p.cx, p.cy); return V().set(...d).multiplyScalar(L.R + L.terrain!.height(...d)); }
export const midOf = (p: PlotAt): [number, number] => { const [x, y] = place(primeOf().M, p.cx, p.cy); return [x + 0.5, y - 0.5]; };
/** The hour in the Metropole, or noon from another star, where nobody knows. */
export function hourThere(c: Ctx): number | null { const b = c.world.planets.find((p) => p.def.prime); return b ? hourAt(b, axes().mid) : null; }
export const clock = (h: number) => { const m = Math.floor((((h % 24) + 24) % 24) * 60); return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`; };

/** When somewhere is at its best, for those with a favourite hour: from, till. Everything else is good at any time. */
const BEST: Record<string, readonly [number, number]> = { velvet: [18, 5], underhat: [18, 4], lateshift: [19, 7], alley: [17, 5], hourglass: [20, 9], festival: [17, 4], nightgarden: [19, 6], tidestair: [17, 1], grandcasino: [17, 6], arcadia: [17, 6], eventemper: [18, 5], stillwaters: [17, 2], floor: [9, 17], vault: [9, 17], weights: [9, 17], galleria: [8, 21], bazaar: [8, 23], ministry: [9, 17], court: [7, 20], mile: [17, 22], showroom: [8, 20], halftrack: [7, 19], archive: [9, 18], terminal: [6, 23], fair: [9, 23], lobby: [16, 1], longharp: [6, 19], teahouse: [7, 22], hotel: [17, 24], terraces: [8, 20], stalks: [20, 4], organ: [18, 23], crookstreet: [9, 20], bend: [8, 20], harbour: [10, 23], farewell: [7, 22], backrow: [9, 23], lake: [17, 24], glasshouse: [9, 18], menagerie: [9, 18], arena: [14, 23], school: [8, 18], walkers: [7, 21], press: [20, 5] };
export const inHours = (id: string, h: number) => { const b = BEST[id]; if (!b) return null; const len = (b[1] - b[0] + 24) % 24; return (h - b[0] + 24) % 24 < len; };
/** What is on at a plot this hour, and what will be before long. */
export interface On { s: Showing; /** Hours from now: 0 is now. */ in: number }
export const programme = (c: Ctx): On[] => { const h = hourThere(c); return h === null ? [] : showings(c).filter((s) => plotBy(s.plot)).map((s) => ({ s, in: onAt(s, h) })).sort((a, b) => a.in - b.in); };

/** How long to walk it. */
export const walk = (m: number) => ((n) => `${n} ${n === 1 ? 'minute' : 'minutes'}`)(Math.max(1, Math.round(m / 75)));
export interface Tip { plot: PlotAt; why: string }
/** Three places for somebody with no plans: near, new to them, and right for the hour. Changes as the hours do. */
export function tips(c: Ctx, n = 3): Tip[] {
  const h = hourThere(c), S = seenOf(c), R = reignOf(c), b = bodyHere(c), me = b ? onMap(c.near) : null, on = programme(c), pick: { t: Tip; k: number }[] = [], salt = Math.floor((h ?? 12) / 2);
  for (const p of plots()) {
    const id = p.def.id, new_ = !S.been.includes(id), good = h === null ? null : inHours(id, h), show = on.find((o) => o.s.plot === id && o.in === 0), m = midOf(p), far = me?.in ? Math.hypot(m[0] - me.x, m[1] - me.y) * 190 : Infinity, jobs = R.end ? 0 : DEEDS.filter((d) => d.plot === id && !R.did(d.key) && (R.side === 'none' || d.side === R.side)).length;
    if (far < 90) continue; let k = (new_ ? 3 : 0) + (good ? 2.4 : good === false ? -4 : 0) + (show ? 3 : 0) + (jobs ? 0.8 : 0) + (far < 800 ? 2.2 : far < 1600 ? 1 : 0) + ((hash32(p.cx, p.cy, salt) & 255) / 255) * 2.2 - (p.def.risk ?? 0) * 0.5; if (id === 'throne') k -= 1;
    pick.push({ k, t: { plot: p, why: [show ? `On now: ${show.s.name}` : good ? 'At its best at this hour' : new_ ? 'New to you' : jobs ? 'There is a job here' : 'Worth another look', far < 1600 ? (far < 220 ? 'just across the street' : `${walk(far)} on foot`) : ''].filter(Boolean).join(', ') } });
  }
  pick.sort((a, z) => z.k - a.k); const out: Tip[] = []; for (const { t } of pick) { if (out.length >= n) break; if (out.some((o) => o.plot.ward === t.plot.ward)) continue; out.push(t); } return out;
}

/** What one is in the middle of. Without a story, both ways into one. */
export interface Step { from: string; title: string; todo: string; plot?: string; moon?: number; key?: string; far?: number; side?: 'rising' | 'regime' }
export function steps(c: Ctx): Step[] {
  const R = reignOf(c), l: Step[] = nexts(c).slice(0, 3); if (R.end) return l; if (l.length && R.side !== 'none') return l;
  const open = (side: 'rising' | 'regime') => [...DEEDS].filter((d) => d.side === side && d.ward && !R.did(d.key) && plotBy(d.plot)).sort((a, b) => Math.abs(b.sway) - Math.abs(a.sway) || a.key.localeCompare(b.key))[0];
  const as = (d: Deed, from: string): Step => ({ from, title: d.name, todo: whole(d.todo), plot: d.plot, side: d.side });
  if (R.side !== 'none') { const d = open(R.side); return d ? [as(d, R.side === 'rising' ? 'Getting him out' : 'In his service')] : l; }
  return l.length ? l : [
    { from: 'To get him out', title: 'Have tea at The Bent Spoon', todo: 'In the last crooked lane of Old Crook Street. The people there would like the Paramount gone.', plot: 'teahouse', side: 'rising' },
    { from: 'To work for him', title: 'Fall in with the guard', todo: 'Ask the sergeant in the Court of Attention, under the palace balcony, for a place in the guard.', plot: 'court', side: 'regime' },
  ];
}
/** With its full stop, which some leave to whoever prints it. */
export const whole = (t: string) => (/[.!?]$/.test(t) ? t : `${t}.`);
/** How it stands, in a sentence. */
export function stands(R: Reign): string {
  if (R.end === 'free') return 'The Paramount is gone. The city belongs to the people who live in it.'; if (R.end === 'straight') return 'The Paramount has the whole city, and you helped him to it.'; if (R.end === 'usurped') return 'The Paramount is gone, and you sit where he sat.';
  const loose = R.loose, slack = WARD_IDS.filter((w) => holdOf(R.grip(w)) === 'slack').length, his = 16 - loose.length - slack, n = (k: number, one: string, many: string) => `${k} ${k === 1 ? one : many}`;
  return `${n(his, 'ward is his', 'wards are his')}, ${n(slack, 'is wavering', 'are wavering')}, ${loose.length ? `${n(loose.length, 'is free of him', 'are free of him')}` : 'and none is free of him yet'}.`;
}
/** What the whole thing is, for somebody who has never heard of it. */
export const ABOUT = 'A planet that is one city, run by one man: Paramount Cassius Strutt. You can help the people who want him out, work for him, or leave all that alone and enjoy the town.';
export const MOON_STATE = ['His', 'Out of action', 'Gone', 'Yours'] as const;
/** Prizes for getting about: how many places, and what one is given. Handed over by whoever is at the ports. */
export const PRIZES: readonly { at: number; what: string; money?: number; good?: string }[] = [{ at: 5, what: '500 credits', money: 500 }, { at: 15, what: '2,500 credits', money: 2500 }, { at: 30, what: '8,000 credits', money: 8000 }, { at: 45, what: '25,000 credits, and the key to the city', money: 25_000 }];
/** Everything done of a side, out of all there is. */
export const deedsDone = (R: Reign, side: Deed['side']) => { const l = DEEDS.filter((d) => d.side === side); return { n: l.filter((d) => R.did(d.key)).length, of: l.length }; };
export { AVENUE, DISTRICT, MOONS, WARDS, WARD_IDS, gripWord };
export type { WardId };

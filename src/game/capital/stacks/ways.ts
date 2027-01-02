import * as THREE from 'three';
import { Seat } from '../../../render/seat';
import type { Act, Ctx } from '../../field';
import type { PlotPlace } from '../kit';
import { rollOf } from '../../steads/roll';
import { stacks } from './save';

/**
 * Ways into other wards from below. Each is a grating in the undercity that the player has to get open once, from this side; after that it is
 * in `c.bag('prime-stacks').ways` by its name, and `wayOpen(c, 'bank')` says so. Coming up by one puts the player on foot behind that
 * plot, and `cameBy(c)` answers its name for a minute, so that whoever runs the place can have a back door that only opens from there.
 */
export const WAYS = { palace: { plot: 'throne', name: 'the palace', at: 112 }, bank: { plot: 'vault', name: 'the bank', at: 88 }, casino: { plot: 'grandcasino', name: 'the Golden Mean', at: 88 }, belvedere: { plot: 'reserve', name: 'Belvedere', at: 70 } } as const;
export type Way = keyof typeof WAYS;
export const wayOpen = (c: Pick<Ctx, 'bag'>, w: Way) => stacks(c).ways.includes(w);
export function unlock(c: Ctx, w: Way) { const s = stacks(c); if (s.ways.includes(w)) return; s.ways.push(w); c.keep(); }
let last: { w: Way; t: number } | null = null; const ears = new Set<(w: Way) => void>();
/** By which grating the player came up, if it was within the last minute. */
export const cameBy = (c: Pick<Ctx, 'time'>): Way | null => (last && c.time - last.t < 60 && c.time >= last.t ? last.w : null);
/** Hears of somebody coming up by one. Returns the way to stop. */
export function onWay(f: (w: Way) => void) { ears.add(f); return () => void ears.delete(f); }
/** Out of the undercity and up behind the plot. False if there is no such place. */
export function surface(c: Ctx, w: Way): boolean {
  const b = c.world.nearest, q = WAYS[w], s = b && rollOf(b).finish().find((p) => p.plot?.def.id === q.plot); if (!b || !s) return false; if (!c.walker) return false;
  const S = new Seat(b, s.dir, s.h, s.turn), p = w === 'belvedere' ? S.global(38, 0, -70, new THREE.Vector3()) : S.global(0, 0, -q.at, new THREE.Vector3()); /* Not in somebody's face: along the wall, if there is a person where the grating lifts. */ if (w !== 'belvedere') for (const x of [0, 5, -5, 10, -10]) { S.global(x, 0, -q.at, p); if (!c.people?.nearest(new THREE.Vector3().copy(p).applyQuaternion(b.quat).add(b.pos), 5)) break; } p.setLength(b.def.radius + b.heightAt(p.clone().normalize()) + 0.1); const to = S.global(0, 0, 0, new THREE.Vector3()).sub(p); to.addScaledVector(p, -to.dot(p) / p.lengthSq()).normalize();
  // Whoever leaves a room gets a new pair of feet, so the place has to go out with the leaving.
  if (c.room) c.leave({ pos: p, face: to }); else { const me = c.walker; me.pos.copy(p); me.vel.set(0, 0, 0); me.turnTo(to, 0.1); } last = { w, t: c.time }; for (const f of ears) f(w); c.audio.grind(0.8, 0.8); return true;
}
/** What is at the grating behind a plot once its bolt is drawn, for whoever runs the place to add to its acts: back down to the line, and a hatch of the place's own beside it that nobody watches. */
export function gratings(P: PlotPlace, w: Exclude<Way, 'belvedere'>, hatch?: { label: string; do(): void }): Act[] {
  const c = P.c, z = -WAYS[w].at; if (c.room || !wayOpen(c, w) || Math.hypot(P.me.x, P.me.z - z) > 7) return []; const act = (key: string, x: number, label: string, go: () => void): Act => { const pos = P.seat.global(x, 0, z, new THREE.Vector3()); pos.setLength(P.body.def.radius + P.body.heightAt(pos.clone().normalize())); return { key: `${P.site.id}${key}`, pos, reach: 2.8, label, do: go }; };
  return [act('line', -2.4, 'Climb down to the line', () => { void import('./line').then((m) => { if (!c.room && c.walker) c.enter(m.halt(c, P, w), P.site); }); }), ...(hatch ? [act('hatch', 2.4, hatch.label, hatch.do)] : [])];
}

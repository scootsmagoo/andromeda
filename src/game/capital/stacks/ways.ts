import * as THREE from 'three';
import { Seat } from '../../../render/seat';
import type { Ctx } from '../../field';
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
  const S = new Seat(b, s.dir, s.h, s.turn), p = w === 'belvedere' ? S.global(38, 0, -70, new THREE.Vector3()) : S.global(0, 0, -q.at, new THREE.Vector3()); p.setLength(b.def.radius + b.heightAt(p.clone().normalize()) + 0.1); const to = S.global(0, 0, 0, new THREE.Vector3()).sub(p); to.addScaledVector(p, -to.dot(p) / p.lengthSq()).normalize();
  // Whoever leaves a room gets a new pair of feet, so the place has to go out with the leaving.
  if (c.room) c.leave({ pos: p, face: to }); else { const me = c.walker; me.pos.copy(p); me.vel.set(0, 0, 0); me.turnTo(to, 0.1); } last = { w, t: c.time }; for (const f of ears) f(w); c.audio.grind(0.8, 0.8); return true;
}

import * as THREE from 'three';
import { Seat } from '../../../render/seat';
import { PEN } from '../../../universe/capital/garrison/forms';
import { INMATES } from '../../../universe/capital/garrison/people';
import type { Site } from '../../../universe/sites';
import { rollOf } from '../../steads/roll';
import type { Live } from '../../steads/layers/nightlife/club';
import { raise } from '../../towns/inside/two-host';
import type { Ctx } from '../kit';
import { reignOf } from '../reign';
import { garrison } from './save';

/**
 * In and out of the Correctional, for whoever has business there: the gate, the queue, the police (`Custody.sent`, set by street.ts) and the break.
 * `enterGaol(c, how)` opens it; `outside(c, at)` puts the player down somewhere round it, on foot, out of whatever room they are in.
 */
export type Why = /** At the grille. */ 'visit' | /** Brought in. */ 'jailed' | /** Come in with the washing. */ 'break';
export interface Charge { what: string; fine: number; /** Everything is forgiven and given back. */ free: () => void }
/** How the one going in has come, for the room to read. */
export const going: { why: Why; charge: Charge | null } = { why: 'visit', charge: null };
/** Where one comes out, patch metres: in front of the gate, by the laundry hatch, up out of the river, through the hole, and on top of the square. */
export const OUT = { gate: [3, 54, 0, 80], laundry: [-66, 56, 0, 80], river: [34, 62, 10, 80], roof: [PEN.roof.x, PEN.roof.z, 0, 60] } as const;
export type Way = keyof typeof OUT;
let busy = false;
export const gaolSeat = (c: Ctx) => { const b = c.world.nearest, s = b && rollOf(b).finish().find((p) => p.plot?.def.id === 'prison'); return b && s ? { b, s, S: new Seat(b, s.dir, s.h, s.turn) } : null; };
/** The cells were emptied a little while ago, and nobody has been caught since. */
export const emptied = (c: Ctx) => { const g = garrison(c); return g.empty > 0 && c.deals.p.clock - g.empty < 1500 || !reignOf(c).flies('garrison'); };
export function enterGaol(c: Ctx, why: Why, charge: Charge | null = null): boolean {
  const q = gaolSeat(c); if (!q || busy) return false; busy = true; going.why = why; going.charge = charge;
  void import('./rooms/block').then((m) => {
    const w = c.law.feet(); if (!w) { charge?.free(); return; } if (c.room) c.leave(); c.talk.close();
    // Whoever is brought in from the other side of the planet walks out of here.
    if (why === 'jailed') { const [x, z] = OUT.gate, p = q.S.global(x, 0, z, new THREE.Vector3()); p.setLength(q.b.def.radius + q.b.heightAt(p.clone().normalize()) + 0.1); w.pos.copy(p); w.vel.set(0, 0, 0); c.walker = w; c.feet = w.pos; }
    const room = raise(c, { what: 'great', purpose: 'court', name: 'The Correctional', town: 'The Garrison', style: 'clean', seed: q.s.seed, scheme: { key: 'gaol' } as never, block: null as never }, (d, r) => { r.each(() => { if (c.armed.drawn && c.walker) c.armed.draw(false, c.walker); }); return m.default(d, r as Live, c); });
    c.enter(room, { id: 'gaol', kind: 'outpost', seed: q.s.seed, name: 'The Correctional', hint: '', radius: 20, dir: q.s.dir.clone(), h: q.s.h, turn: 0, tier: 1 } as unknown as Site);
  }).catch((e) => { console.error(e); charge?.free(); c.say('The gate is stuck', 'This part of the game could not be fetched. Check the connection and try again', true); }).finally(() => { busy = false; });
  return true;
}
export function outside(c: Ctx, at: Way) {
  const q = gaolSeat(c), [x, z, fx, fz] = OUT[at]; if (!q) { if (c.room) c.leave(); return; } const p = q.S.global(x, 0, z, new THREE.Vector3()), h = q.b.def.radius + q.b.heightAt(p.clone().normalize()); p.setLength(at === 'roof' ? Math.max(h, q.b.def.radius + q.s.h + PEN.roof.y + 2.4) : h + 0.1);
  const to = q.S.global(fx, 0, fz, new THREE.Vector3()).sub(p); to.addScaledVector(p, -to.dot(p) / p.lengthSq()).normalize(); if (c.room) c.leave({ pos: p, face: to }); else if (c.walker) { c.walker.pos.copy(p); c.walker.vel.set(0, 0, 0); c.walker.turnTo(to, 0.1); }
}
const ears = new Set<(way: string) => void>();
/** Hears that the cells have been emptied. Returns the way to stop. */
export function onBreak(f: (way: string) => void) { ears.add(f); return () => void ears.delete(f); }
const HOW: Record<string, string> = { gate: 'They walked out of the front gate behind the Paramount, and the warders saluted', river: 'They went out by a river that is not on the map', roof: 'They came down off the top of the square on a piano wire', riot: 'They walked out while every warder in the house was watching a cook', wall: 'They walked out through the wall' };
/** They are out: `n` of them, by such and such a way. What it comes to. */
export function broken(c: Ctx, n: number, way: string) {
  const g = garrison(c), R = reignOf(c), all = n > INMATES.length, times = R.do('garrison.break'), first = times === 1, pay = (first ? 420 : 140) * n; g.freed += n; g.empty = c.deals.p.clock; g.way = way; c.keep();
  R.sway('garrison', (first ? -25 : -9) * (all ? 1 : 0.7), 'The Correctional is empty. People keep walking past it to look.'); c.audio.discover(); c.announce(all ? 'The Correctional is empty' : `${n} people are out`, HOW[way] ?? '', 6);
  c.deals.earn(pay); c.audio.coin(); c.say(`${pay.toLocaleString('en-GB')} cr`, 'The queue outside had been saving up for lawyers'); for (const f of ears) f(way);
}

import type { PlanetBody } from '../../../../render/planet';
import { fareOf, sailingsFrom, vesselOf, type ShipKind } from '../../../../universe/seaways';
import { OWN, SPEC } from '../../../../universe/seaways-ships';
import { BERTHS, PIERS, type Stead } from '../../../../universe/steads';
import type { Ctx } from '../../../field';
import { V, type Vessel } from './fleet';
import { seas } from './sealife';
import { hours } from './voyage';

/** For whoever runs an office on a quay: what sails from here, a ticket for it, and a boat of one's own. Everything says its own piece when it is done. */
export interface Passage { /** Give this back to `buyPassage`. */ id: string; ship: string; kind: ShipKind; /** "Paddle ferry". */ one: string; line: string; trade: 'ferry' | 'freight' | 'fast' | 'sights'; to: string; toId: string; /** Goes out and comes home again. */ round: boolean; /** Index into BERTHS. */ berth: number; /** Seconds until she goes, and whether she lies there now. */ leaves: number; here: boolean; /** "40 minutes". */ takes: string; fare: number; paid: boolean }
/** The next to leave, soonest first. Empty while the sea is still being charted, and for a harbour on a pond. */
export function sailings(c: Ctx, body: PlanetBody, s: Pick<Stead, 'id'>, most = 6): Passage[] {
  const S = seas.get(body), W = S?.seas; if (!S || !W) return []; const port = W.ports.findIndex((p) => p.s.id === s.id); if (port < 0) return [];
  return sailingsFrom(W, port, c.time, most).map((x) => { const v = vesselOf(x.line, x.i), live = S.fleet.ships.get(`${x.line.id}:${x.i}`) as Vessel | undefined, kind = live?.kind ?? v.kind, to = W.ports[x.to]!.s, t = S.bag.ticket; return { id: `${x.line.id}:${x.i}/${x.leg}`, ship: v.name, kind, one: SPEC[kind].one, line: x.line.name, trade: x.line.trade as Passage['trade'], to: to.name, toId: to.id, round: x.to === port, berth: x.berth, leaves: Math.max(0, x.leaves), here: x.here, takes: hours(x.secs), fare: fareOf(x.line, x.leg), paid: !!t && t[0] === `${x.line.id}:${x.i}` && t[1] === x.leg }; });
}
/** Takes the fare and keeps the ticket. Returns why not, or null. */
export function buyPassage(c: Ctx, body: PlanetBody, s: Pick<Stead, 'id'>, id: string): string | null { const p = sailings(c, body, s, 40).find((x) => x.id === id), S = seas.get(body); if (!p || !S) return 'That one has gone'; if (p.paid) return 'You have that ticket already'; if (c.deals.p.credits < p.fare) return `The fare is ${p.fare} credits`; c.deals.earn(-p.fare); c.audio.coin(); const [k, leg] = id.split('/'); S.bag.ticket = [k!, +leg!]; c.keep(); c.say(`A ticket for the ${p.ship}`, `${p.here ? 'It is at' : 'It comes in to'} pier ${(BERTHS[p.berth]?.pier ?? 0) + 1}, and leaves in ${Math.max(1, Math.round(p.leaves / 60))} min.`); return null; }

export interface Boat { kind: ShipKind; one: string; what: string; note: string; hire: number; price: number; /** The player's own already, or theirs for the day. */ owned: boolean; hired: boolean }
export function boats(c: Ctx, body: PlanetBody): Boat[] { const g = seas.get(body)?.bag; void c; return OWN.map((o) => ({ kind: o.kind, one: SPEC[o.kind].one, what: SPEC[o.kind].what, note: o.note, hire: o.hire, price: o.price, owned: g?.boat === o.kind, hired: g?.hire?.[0] === o.kind })); }
function hand(c: Ctx, body: PlanetBody, s: Pick<Stead, 'id'>, kind: ShipKind, how: 'hire' | 'buy'): string | null {
  const S = seas.get(body), o = OWN.find((x) => x.kind === kind); if (!S || !o) return 'There is no boat to be had here'; const cost = how === 'buy' ? o.price : o.hire; if (how === 'buy' && S.bag.boat === kind) return 'You have one of those already'; if (c.deals.p.credits < cost) return `It costs ${cost} credits`; c.deals.earn(-cost); c.audio.coin(); const q = S.seas?.ports.find((p) => p.s.id === s.id)?.quay, off = PIERS.to + SPEC[kind].L / 2 + 1.2; S.boat.get(kind, how, q ? q.at(PIERS.x[1]!, off, V()) : null, q ? q.face(0, V()) : null);
  c.say(how === 'buy' ? `The ${SPEC[kind].one.toLowerCase()} is yours` : `The ${SPEC[kind].one.toLowerCase()} is yours for the day`, `${q ? 'It lies off the end of the middle pier.' : ''} Stand by any deep water and press E to call it.`.trim()); return null;
}
export const hireBoat = (c: Ctx, body: PlanetBody, s: Pick<Stead, 'id'>, kind: ShipKind) => hand(c, body, s, kind, 'hire');
/** One boat is kept at a time: a new one takes the old one in part, at a third. */
export function buyBoat(c: Ctx, body: PlanetBody, s: Pick<Stead, 'id'>, kind: ShipKind): string | null { const g = seas.get(body)?.bag, old = OWN.find((o) => o.kind === g?.boat), no = hand(c, body, s, kind, 'buy'); if (!no && old) c.deals.earn(Math.round(old.price / 3)); return no; }
/** To fish from somewhere that stays put: the end of a pier, a rock. `at` and `out` in the planet's axes. */
export function fishFrom(body: PlanetBody, at: ReturnType<typeof V>, out: ReturnType<typeof V>, name = 'Pier') { const p = at.clone(), f = out.clone(); seas.get(body)?.angling.begin({ at: (o) => o.copy(p), face: (o) => o.copy(f), name }); }

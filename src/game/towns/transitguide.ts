import * as THREE from 'three';
import type { Halt } from '../../render/transit';
import type { CityLayout } from '../../universe/citylayout';
import { gridAt } from '../../universe/citymap';
import { KEEN, alighting, boarding, type Alight, type Ride } from '../../universe/journey';
import { FARE, MODE_WORD, nextAt, type Line, type Net } from '../../universe/transit';
import type { Ctx, Sight } from '../field';

type V3 = THREE.Vector3;
const V = () => new THREE.Vector3(), me = { x: 0, y: 0 }, to = { x: 0, y: 0 }, a = V();
/** Metres a stop is worth a name in the air from. */
const NEAR = 170;
export const metres = (d: number) => (d < 1000 ? `${Math.round(d / 10) * 10} m` : `${(d / 1000).toFixed(1)} km`);
const stops = (n: number) => `${n} ${n === 1 ? 'stop' : 'stops'}`;
/** Where one goes in from the street, or steps up to a tram: planet axes. */
export const wayIn = (h: Halt, out: V3) => out.copy(h.pos).addScaledVector(h.x, h.W.way[0]).addScaledVector(h.z, h.W.way[1]).addScaledVector(h.y, -h.H);

/** Finds the player a stop, and, once they have marked a place on the map, says which line, which platform, and where to get off. Asks universe/journey.ts afresh whenever something has changed. */
export class Guide {
  private ride: Ride | null = null; private off: Alight | null = null; private wait: Halt | null = null; private near: Halt | null = null;
  private key = ''; private at = V().set(1e12, 0, 0); private rode = -1e9; private t = 0;
  clear() { this.ride = this.off = this.wait = this.near = null; this.key = ''; this.at.set(1e12, 0, 0); }

  update(dt: number, c: Ctx, L: CityLayout, nets: readonly Net[], halts: readonly Halt[], aboard: { net: Net; line: Line; call: number; open: boolean } | null, feet: V3 | null) {
    if (aboard) this.rode = c.time;
    if ((this.t -= dt) > 0) return; this.t = 0.4;
    this.near = null; let bd = NEAR; if (feet && !aboard) for (const h of halts) { if (h.d > NEAR + h.H + 60) continue; const d = wayIn(h, a).distanceTo(feet); if (d < bd) { bd = d; this.near = h; } }
    const b = c.bound; if (!feet || !b || b.body !== c.city?.body) { this.ride = this.off = this.wait = null; this.key = ''; return; }
    const key = `${b.pos.x | 0},${b.pos.z | 0}:${aboard ? `${aboard.net.key}:${aboard.line.id}:${aboard.call}:${aboard.open}` : 'foot'}:${nets.length}`; if (key === this.key && (aboard || this.at.distanceToSquared(feet) < 45 * 45)) return;
    this.key = key; this.at.copy(feet); this.ride = this.off = this.wait = null;
    const n0 = nets.find((n) => n.lines.length); if (!n0) return; const F = aboard?.net.face ?? n0.face, N = L.N; a.copy(feet).normalize(); if (!gridAt(N, F, a.x, a.y, a.z, me)) return; a.copy(b.pos).normalize(); if (!gridAt(N, F, a.x, a.y, a.z, to)) return;
    const own = nets.filter((n) => n.face === F);
    if (aboard) { this.off = alighting(own, aboard.net, aboard.line, aboard.call, aboard.open, to.x, to.y); return; }
    // Having got off to change, one does not give up half way for the sake of a walk.
    const r = (this.ride = boarding(own, me.x, me.y, to.x, to.y, c.time - this.rode < 240 ? KEEN : 0.8)); if (r) this.wait = halts.find((h) => h.net === r.net && h.line === r.line && h.call === r.call) ?? null;
  }

  /** `there` is the platform being stood on, which needs no pointing at. */
  sights(c: Ctx, feet: V3, there: Halt | null): Sight[] {
    const r = this.ride, w = this.wait;
    if (r && w && w !== there) {
      const p = wayIn(w, V()), d = p.distanceTo(feet), up = feet.dot(w.y) > w.pos.dot(w.y) - 3; p.addScaledVector(w.y, up ? w.H + 3 : 3.6);
      return [{ key: 'transit:go', pos: p, label: `${r.line.name}, ${r.from.name}`, sub: `${d < 40 && w.H > 3 && !up ? (w.W.shafts.length ? 'Take the lift up. ' : 'Up the stairs. ') : ''}${stops(r.stops)} to ${r.to.name}, next in ${Math.ceil(nextAt(r.line, w.call, c.time).wait)} s, ${metres(d)}`, css: r.line.css, edge: true }];
    }
    const h = this.near; if (!h || h === there || r) return [];
    return [{ key: 'transit:stop', pos: wayIn(h, V()).addScaledVector(h.y, 3.6), label: h.station.name, sub: `${MODE_WORD[h.line.mode]}, ${metres(wayIn(h, a).distanceTo(feet))}`, css: h.line.css }];
  }
  /** What to do now, for the corner of the screen. */
  goal(c: Ctx): { title: string; step: string } | null {
    const b = c.bound, o = this.off, r = this.ride; if (!b) return null; const title = b.name ? `To ${b.name}` : 'To the place you marked';
    if (o) {
      const where = o.stops ? `Get off at ${o.station.name}, ${o.stops === 1 ? 'the next stop' : `in ${stops(o.stops)}`}` : `Get off here, at ${o.station.name}`;
      return { title, step: o.wrong ? `This one is going the other way. ${where}, and take the ${o.then!.line.name} from the platform across the street` : o.then ? `${where}, and change to the ${o.then.line.name}` : `${where}, and walk from there` };
    }
    return r ? { title, step: `Take the ${r.line.name} from ${r.from.name}, ${stops(r.stops)}, to ${r.to.name}` } : null;
  }
}
/** What there is to say about tickets, wherever a line of text about trains is up. */
export const ticketWords = (left: number, aboard: boolean) => (left > 0 ? `Ticket good for ${left > 60 ? `${Math.ceil(left / 60)} min` : `${Math.ceil(left)} s`}` : aboard ? `No ticket. Buy one by the doors, ${FARE} credits` : `Ticket, ${FARE} credits: at the lit post or on board`);

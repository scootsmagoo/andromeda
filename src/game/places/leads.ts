import * as THREE from 'three';
import { Rng, hash32 } from '../../core/rng';
import type { PlanetBody } from '../../render/planet';
import { SITE, type Site, type SiteKind } from '../../universe/sites';
import { STORIES, storyFor, type Shelf } from '../../universe/stories';
import type { Act, Ctx, Layer, Sight } from '../field';
import { rarest } from './favours';

type V3 = THREE.Vector3;
const V = () => new THREE.Vector3();
/** Seconds before the first word, between words, and how long one lead stands before it is let go. */
const FIRST = 25, GAP = 240, STALE = 900;
const AIR: Partial<Record<SiteKind, readonly string[]>> = {
  camp: ['Chatter on an open channel. Somebody is arguing about soup', 'A drive, warm, and no flight plan', 'Smoke, or something like it', 'Radio, badly scrambled. The password appears to be password'],
  wreck: ['A transponder, asking for help very slowly', 'Hull metal, a lot of it, and in the wrong shape', 'Weak signal. It has been saying the same thing for a while', 'A ship’s bell, on the emergency band'],
  outpost: ['A carrier wave with nobody on it', 'Weak signal. Station idents, every hour, on the hour', 'Somebody’s dish is pointing at the ground'],
  pod: ['A beacon. Pod, one seat', 'Distress call, small and regular', 'Something came down here not long ago'],
};
const REST = ['Unknown signal', 'Built by somebody', 'Weak signal, not on any chart'];
const ROSE = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'] as const;

/** Which way one place is from another, by the pole, in a word. */
export function bearing(from: V3, to: V3): string {
  const u = from.clone().normalize(), n = V().set(0, 1, 0).addScaledVector(u, -u.y);
  if (n.lengthSq() < 1e-6) return 'south';
  n.normalize();
  const e = n.clone().cross(u), d = to.clone().sub(from);
  return ROSE[((Math.round((Math.atan2(d.dot(e), d.dot(n)) / (Math.PI * 2)) * 8) % 8) + 8) % 8]!;
}
export const howFar = (m: number) => (m < 950 ? `${Math.round(m / 50) * 50} m` : `${(m / 1000).toFixed(1)} km`);

/** Reads whatever is on a data log, or opens a survey chart. For a pack to offer; `Leads` offers it too, for a while after one is found. */
export function openData(c: Ctx, id: 'log' | 'chart'): boolean {
  if (!c.pack.count(id)) return false;
  const F = c.deals.p.field, read = (F.read ??= []);
  if (id === 'log') {
    // Read, it is still worth something to somebody. Once, that is.
    const shelf = (['wreck', 'pod', 'outpost', 'camp'] as Shelf[])[(read.length * 7 + 3) % 4]!, s = storyFor(hash32(read.length, 0x106), shelf, read);
    if (!read.includes(s.id)) read.push(s.id);
    c.read(s.title, s.text); c.audio.blip();
    c.pack.take('log'); c.deals.earn(40);
    c.say(`Log ${Math.min(read.length, STORIES.length)} of ${STORIES.length}`, 'You sold a copy for 40 credits.');
    return true;
  }
  const s = rarest(c, 14000);
  if (!s) { c.say('The chart does not match', 'It covers another area. Try it somewhere else.', true); return false; }
  c.pack.take('chart'); c.done(s, 'seen'); c.done(s, 'led');
  c.say(s.name, `${s.hint}. ${howFar(s.dir.distanceTo(V().copy(c.near).normalize()) * c.near.length())}, ${bearing(c.near, s.dir.clone().multiplyScalar(c.near.length()))}`);
  c.audio.discover();
  return true;
}

/** Now and then, a word about something worth walking to. Never two at once, and never while there is something going on. */
export class Leads implements Layer {
  private next = FIRST;
  private lead: Site | null = null;
  private since = 0;
  private had: Record<string, number> = {};
  private offer: { id: 'log' | 'chart'; t: number } | null = null;
  private rng: Rng;
  private c: Ctx;
  constructor(private body: PlanetBody, c: Ctx) { this.c = c; this.rng = new Rng(hash32(body.def.id, 0x1ead, c.world.sys.star.seed)); this.had = { log: c.pack.count('log'), chart: c.pack.count('chart') }; }

  update(dt: number, c: Ctx) {
    for (const id of ['log', 'chart'] as const) { const n = c.pack.count(id); if (n > this.had[id]!) this.offer = { id, t: 18 }; this.had[id] = n; }
    if (this.offer && ((this.offer.t -= dt) <= 0 || !c.pack.count(this.offer.id))) this.offer = null;
    const R = this.body.def.radius, high = c.near.length() - R - Math.max(0, this.body.heightAt(V().copy(c.near).normalize()));
    if (this.lead) { this.since += dt; const d = this.dist(this.lead); if (d < this.lead.radius + 30 || c.has(this.lead, 'been')) { this.lead = null; this.next = Math.max(this.next, GAP * 0.6); } else if (this.since > STALE || d > 9000) this.lead = null; }
    if (high > 900 || c.room || !(c.free || !c.feet)) return;
    // The wilds can wait while there is a town to look at.
    if (this.inTown()) return;
    if ((this.next -= dt) > 0 || this.lead) return;
    this.next = 6;
    // A walk, for somebody walking. A hop, for somebody in a ship.
    const near = c.around(c.feet ? 3200 : 6500);
    // Whoever is already somewhere has enough to do.
    if ((c.armed.fight?.alarmed && !c.armed.fight.won) || near.some((s) => this.dist(s) < s.radius + 90)) return;
    const fresh = (l: readonly Site[]) => l.filter((s) => !c.has(s, 'been') && !c.has(s, 'led') && this.dist(s) > 250);
    let list = fresh(near); if (!list.length) list = fresh(c.around(6500));
    if (!list.length) { this.next = 60; return; }
    // People first, and near ones before far ones.
    const s = this.rng.weighted(list.map((q) => [q, (AIR[q.kind] ? 3 : 1) * (1 + q.tier * 0.4) * 1500 / (900 + this.dist(q))] as const));
    this.tell(s);
  }
  private dist(s: Site) { return V().copy(s.dir).multiplyScalar(this.c.near.length()).distanceTo(this.c.near); }
  private tell(s: Site) {
    const c = this.c; this.lead = s; this.since = 0; this.next = GAP * this.rng.range(0.85, 1.3);
    c.done(s, 'led');
    c.say(this.rng.pick(AIR[s.kind] ?? REST), `${howFar(this.dist(s))}, ${bearing(c.near, s.dir.clone().multiplyScalar(c.near.length()))}`);
    c.audio.scan();
  }

  acts(feet: V3): Act[] {
    const o = this.offer;
    if (!o) return [];
    // Always a little further off than anything one might really be reaching for.
    const pos = feet.clone().addScaledVector(V().copy(feet).normalize(), 2.9);
    return [{ key: 'data', pos, reach: 3, label: o.id === 'log' ? 'Read the data log' : 'Open the survey chart', hold: 0.4, do: () => { this.offer = null; openData(this.c, o.id); this.had[o.id] = this.c.pack.count(o.id); } }];
  }
  /** Out of the ship, with streets round them. */
  private inTown() { const c = this.c, T = this.body.terrain; if (!c.feet || !T) return false; const u = V().copy(c.near).normalize(); return !!T.cityWorld || !!T.cityAt(u.x, u.y, u.z); }
  sights(): Sight[] {
    const s = this.lead;
    if (!s || this.since > 75 || this.inTown()) return [];
    return [{ key: `lead${s.id}`, pos: V().copy(s.dir).multiplyScalar(this.body.def.radius + s.h + 14 + this.dist(s) * 0.016), label: 'Signal', sub: `${SITE[s.kind].hint}, ${howFar(this.dist(s))}`, edge: true }];
  }
  dispose() { /* Nothing of it is anywhere. */ }
}

import * as THREE from 'three';
import { paintOf } from '../../render/lodebed';
import type { PlanetBody } from '../../render/planet';
import { scanReach } from '../../universe/bench';
import { encodeAddress } from '../../universe/galaxy';
import { FORM_PIECES, Lodes, minedBits, noteMined, type LodeSpec } from '../../universe/lodes';
import { Sites, type Site } from '../../universe/sites';
import { Cutter } from '../cutter';
import type { Ctx, Layer } from '../field';
import { PLACES } from '.';
import { Workings, outdoors, turnOf, type Lode } from '../workings';

/** How far off deposits stand about, and are taken down again; and how far F marks them with an ordinary scanner. */
const SHOWN = 430, DROPPED = 520, MARKED = 260;
const V = () => new THREE.Vector3();

/** Ore on the ground of one planet, for as far as anybody can see it, and the beam to cut it with. */
class Mining implements Layer {
  private lodes: Lodes;
  private works: Workings;
  private up = new Map<string, Lode>();
  private cutter: Cutter;
  private wait = 0;
  /** Something was taken: seconds until that is written down for good. */
  private owe = 0;
  private sites: Sites;
  private near: Site[] = []; private from = V();

  constructor(private body: PlanetBody, private c: Ctx) {
    this.sites = new Sites(body.terrain!, Object.keys(PLACES) as Site['kind'][]);
    this.lodes = new Lodes(body.terrain!, (dir) => this.taken(dir));
    this.works = new Workings(c, outdoors(body), paintOf(body.def));
    this.cutter = new Cutter(c);
  }
  /** Somebody else's business: a ruin, a camp, a crash. */
  private taken(dir: THREE.Vector3) { const R = this.body.def.radius; return this.near.some((s) => s.dir.distanceTo(dir) * R < s.radius + 8); }
  /** Under somebody’s town: a place that has cleared its ground has carted the ore off too. */
  private paved(p: THREE.Vector3) { for (const q of this.body.cleared) if (!q.tall && q.pos.distanceToSquared(p) < (q.r + 3) ** 2) return true; return false; }
  /** The player has built here since. */
  private built(s: LodeSpec) {
    const star = encodeAddress(this.c.world.sys.star), R = this.body.def.radius;
    return this.c.deals.p.colonies?.some((k) => k.star === star && k.planet === this.body.def.id && Math.hypot(k.dir[0] - s.dir.x, k.dir[1] - s.dir.y, k.dir[2] - s.dir.z) * R < 70) ?? false;
  }
  private key(s: LodeSpec) { return `${encodeAddress(this.c.world.sys.star)}/${this.body.def.id}/${s.id}`; }

  private stock() {
    const c = this.c, R = this.body.def.radius, dir = V().copy(c.near).normalize(), high = c.near.length() - R - Math.max(0, this.body.heightAt(dir)), P = c.deals.p;
    if (high > 900) { if (this.up.size) { for (const l of this.up.values()) this.works.remove(l); this.up.clear(); } return; }
    if (this.from.distanceTo(dir) * R > 900 || !this.near.length) { this.from.copy(dir); this.near = this.sites.around(dir, 2200); }
    for (const [id, l] of this.up) if (l.slot.pos.distanceTo(c.near) > DROPPED || (l.done && l.slot.pos.distanceTo(c.near) > 40) || (this.body.cleared.length && !l.done && this.paved(l.slot.pos))) { this.works.remove(l); this.up.delete(id); }
    for (const s of this.lodes.around(dir, SHOWN, 10).list) {
      if (this.up.has(s.id)) continue;
      const key = this.key(s), gone = minedBits(P.mined, key, P.clock, s.form);
      if (gone === 2 ** FORM_PIECES[s.form] - 1 || this.built(s)) continue;
      const at = V().copy(s.dir).multiplyScalar(R + s.h - 0.06 * s.size); if (this.paved(at)) continue;
      const l = this.works.add(s, at, turnOf(s.dir, s.turn), { gone, onChange: (g) => { noteMined(P.mined, key, P.clock, g); this.owe = 2; } });
      this.up.set(s.id, l);
    }
  }
  update(dt: number, c: Ctx) {
    this.c = c;
    if ((this.wait -= dt) <= 0) { this.wait = 0.45; this.stock(); }
    this.works.update(dt, c);
    this.cutter.update(dt, c);
    if (this.owe > 0 && (this.owe -= dt) <= 0) c.deals.earn(0);
  }
  acts(feet: THREE.Vector3) { return this.works.acts(feet); }
  sights(feet: THREE.Vector3) { return this.works.sights(feet); }
  collide(p: THREE.Vector3, r: number) { this.works.collide(p, r); }
  floor(p: THREE.Vector3) { const t = this.works.top(p); return t === -Infinity ? t : p.length() - this.body.def.radius + t; }
  blocked(p: THREE.Vector3) { return this.works.blocked(p); }
  get quarry() { return this.works.quarry; }
  scan(feet: THREE.Vector3) { return this.works.scan(feet, MARKED * scanReach(this.c.deals.p.suit)); }
  dispose() { this.works.dispose(); this.cutter.dispose(); if (this.owe > 0) this.c.deals.earn(0); }
}
export const mining = (body: PlanetBody, c: Ctx): Layer => new Mining(body, c);

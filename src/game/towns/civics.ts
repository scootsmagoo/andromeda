import type * as THREE from 'three';
import type { PlanetBody } from '../../render/planet';
import type { Ctx, Layer } from '../field';
import { PURPOSES } from '../../universe/character';
import { districtName } from '../../universe/citymap';
import { WARDS, wardAt } from '../../universe/capital';
import { CivicLives } from './civic-live/stand';
import { CivicLayers } from './civic-live/layers';

/** Public buildings: what a town is for. The parts of them that move or curve; the walls are the town's own (universe/civic). */
export class Civics implements Layer {
  readonly lives: CivicLives; readonly works: CivicLayers;
  constructor(private body: PlanetBody, c: Ctx) { this.lives = new CivicLives(c.world, body); this.works = new CivicLayers(body); }
  update(dt: number, c: Ctx) { this.lives.update(dt, c.time, c.near, c.city); this.works.update(dt, c); if ((this.wait -= dt) <= 0) { this.wait = 1; this.greet(c); } }
  private wait = 3; private met = new Set<number>(); private last = -1e9;
  /** On a city world every district is a town of its own, and says so to whoever comes into it low down for the first time. Other towns are the game's to announce. */
  private greet(c: Ctx) {
    const L = c.city?.layout; if (!L?.world || c.time - this.last < 45 || c.room || c.near.length() - this.body.def.radius > 1500) return;
    const d = c.near.clone().normalize(); if (c.near.length() - this.body.heightAt(d) - this.body.def.radius > 260) return;
    const k = L.toCell(d.x, d.y, d.z), s = L.scheme({ ...k, site: null }); if (this.met.has(s.key)) return;
    this.met.add(s.key); this.last = c.time; const w = wardAt(L, k.face, k.cx, k.cy); c.announce(districtName(L, k.face, k.cx, k.cy), w ? WARDS[w].about : PURPOSES[s.purpose].line);
  }
  collide(p: THREE.Vector3, r: number) { this.lives.collide(p, r); this.works.collide(p, r); }
  floor(p: THREE.Vector3) { return Math.max(this.lives.floor(p), this.works.floor(p)); }
  ceiling(p: THREE.Vector3) { return Math.min(this.lives.ceiling(p), this.works.ceiling(p)); }
  blocked(p: THREE.Vector3) { return this.lives.blocked(p) || this.works.blocked(p); }
  acts(feet: THREE.Vector3) { return this.works.acts(feet); }
  dispose() { this.lives.clear(); this.works.dispose(); }
}

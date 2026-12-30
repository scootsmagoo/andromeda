import * as THREE from 'three';
import type { PlanetBody } from '../../render/planet';
import { FRAME } from '../../universe/smallarms';
import { BOOSTS, BRISK, HONED, HUSH, PLATED, type BoostId, type KinSave } from '../../universe/enclave-life';
import type { Ctx } from '../field';
import { scent } from '../taming';
import { blessed } from './inside/two-play';

type Lamp = PlanetBody['lamps'][number];

/** What has been eaten goes on working after the quarter is out of sight, on any world, and wears off by the clock. */
export class Boosts {
  private fuel = 1; private lamp: Lamp | null = null;
  constructor(private body: PlanetBody) {}
  update(dt: number, c: Ctx, k: KinSave | undefined) {
    const w = c.walker, now = c.deals.p.clock, on = (b: BoostId) => (k?.boosts[b] ?? 0) > now;
    if (k) for (const b in k.boosts) if (k.boosts[b as BoostId]! <= now) { delete k.boosts[b as BoostId]; c.say(BOOSTS[b as BoostId].over); }
    c.armed.padding = (on('plated') ? PLATED : 0) + blessed(k?.blest);
    scent.k = on('hush') ? HUSH : 1;
    c.armed.kit.edge = on('honed') ? HONED : 1; c.law.mum = on('mum');
    if (w) {
      w.brisk = on('brisk') ? BRISK : 1;
      if (w.jetting && w.fuel < this.fuel) { if (on('glide')) w.fuel = this.fuel; else if (on('float')) w.fuel = (w.fuel + this.fuel) / 2; }
      this.fuel = w.fuel;
    }
    const kit = c.armed.kit;
    if (on('quick') && kit.shield < kit.room && kit.quiet > 0.8) kit.shield = Math.min(kit.room, kit.shield + FRAME.regain * 2.5 * dt);
    if (c.feet && !c.room && on('glow')) {
      if (!this.lamp) this.body.lamps.push((this.lamp = { pos: new THREE.Vector3(), rgb: [0.9, 1.5, 2.6], reach: 15 }));
      this.lamp.pos.copy(c.feet).setLength(c.feet.length() + 1.3);
    } else this.douse();
  }
  private douse() { if (!this.lamp) return; const l = this.body.lamps, i = l.indexOf(this.lamp); if (i >= 0) l.splice(i, 1); this.lamp = null; }
  dispose() { this.douse(); scent.k = 1; }
}

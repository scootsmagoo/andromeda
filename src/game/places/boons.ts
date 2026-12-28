import * as THREE from 'three';
import type { PlanetBody } from '../../render/planet';
import { FxFollow } from '../../render/life-mesh';
import { Rays } from '../../render/ruinfx';
import { COLD } from '../../render/ruinstone';
import { FRAME } from '../../universe/smallarms';
import type { Ctx, Layer } from '../field';

/** What a shrine leaves on somebody for a while. Kept in the save by the clock that prices run on, so it lasts through doors, naps and restarts. */
export const BOONS = { light: { name: 'Lighter', note: 'Your jets carry you further and faster', secs: 600 }, ward: { name: 'Looked after', note: 'Your shield comes back at once, and quicker', secs: 600 } } as const;
export type Boon = keyof typeof BOONS;
export function bless(c: Ctx, kind: Boon) {
  const p = c.deals.p, B = BOONS[kind];
  p.field.boon = { kind, until: p.clock + B.secs };
  c.say(B.name, `${B.note}, for ${Math.round(B.secs / 60)} minutes`);
}
/** Whichever is on just now. */
export const boonOf = (c: Ctx): Boon | null => { const b = c.deals.p.field.boon; return b && b.until > c.deals.p.clock ? b.kind : null; };

const v = new THREE.Vector3(), up = new THREE.Vector3();
class Boons implements Layer {
  private rays: Rays | null = null; private sky: FxFollow; private time = 0; private last = 1;
  constructor(body: PlanetBody, private c: Ctx) { this.sky = new FxFollow(body.group); }
  update(dt: number, c: Ctx) {
    const F = c.deals.p.field, b = F.boon, w = c.walker;
    this.time += dt;
    if (b && b.until <= c.deals.p.clock) { delete F.boon; c.say('It has worn off', BOONS[b.kind].name === 'Lighter' ? 'You weigh what you always did' : 'You are on your own again'); }
    const on = boonOf(c);
    if (on && !this.rays) { this.rays = new Rays(c.world); this.sky.add(this.rays.mesh); c.world.fx.add(this.sky); }
    const r = this.rays;
    if (!r) return;
    r.begin();
    if (on && w && c.feet && dt > 0) {
      if (on === 'light') {
        if (w.jetting) {
          // Three parts in five of what is burnt comes back, and whichever way they are going they go more so.
          if (w.fuel < this.last) w.fuel = Math.min(1, w.fuel + (this.last - w.fuel) * 0.6);
          w.on.up(w.pos, up); v.copy(w.vel).addScaledVector(up, -w.vel.dot(up));
          const s = v.length(); if (s > 1 && s < 15) w.vel.addScaledVector(v, (15 * dt) / s);
        }
      } else { const k = c.armed.kit; if (k.quiet > 0.8 && k.shield < FRAME.shield) k.shield = Math.min(FRAME.shield, k.shield + 14 * dt); }
      const rate = on === 'light' ? (w.jetting ? 40 : 2) : c.armed.kit.shield < FRAME.shield ? 16 : 2;
      if (!c.room) {
        // Close to the planet's middle numbers get coarse, so the sparks are laid out from the feet.
        const o = r.mesh.position; if (o.distanceToSquared(c.feet) > 60 * 60) o.copy(c.feet);
        w.on.up(w.pos, up); v.copy(c.feet).sub(o);
        if (Math.random() < dt * rate) { const q = () => (Math.random() - 0.5) * 0.6, k = on === 'light' ? 0.1 : 0.9 + Math.random() * 0.6; r.mote(v.x + up.x * k + q(), v.y + up.y * k + q(), v.z + up.z * k + q(), up.x * (on === 'light' ? -0.6 : 0.4), up.y * (on === 'light' ? -0.6 : 0.4), up.z * (on === 'light' ? -0.6 : 0.4), 0.9, 0.07, COLD, 2); }
      }
    }
    this.last = w?.fuel ?? 1;
    r.end(dt, this.time);
  }
  dispose() { this.c.world.fx.remove(this.sky); this.rays?.dispose(); }
}
export const boons = (body: PlanetBody, c: Ctx): Layer => new Boons(body, c);

import * as THREE from 'three';
import type { Ctx } from '../field';
import type { Hunt } from './pursuit-drive';

/** Somebody the town minds a great deal has got into a ship. So have two of theirs. They come from beyond the roofs, and they give up at the edge of space, or a little after. */
const WAVES = 3, LOW = 9_000, LOSE = 26_000;
export class Interceptors {
  private ids: string[] = [];
  private wait = 6; private sent = 0;
  get out() { return this.ids.length; }

  update(dt: number, h: Hunt) {
    const c = h.c, T = c.ships;
    if (!T || dt <= 0) return;
    const alive = this.ids.filter((id) => T.contacts.some((s) => s.id === id));
    if (alive.length < this.ids.length && !alive.length) this.wait = 16;
    this.ids = alive;
    if (!h.on || h.level < 4) { this.calm(c, false); return; }
    if (c.craft.parked) { this.wait = Math.max(this.wait, 5); return; }
    if (alive.length) { if (h.alt > LOSE) { this.calm(c, false); this.sent = WAVES; c.say('The police ships have turned back', 'They do not follow anybody out of the air.'); } return; }
    if (this.sent >= WAVES || h.alt > LOW || (this.wait -= dt) > 0) return;
    // From low behind them, far enough off to be seen coming.
    const q = h.city.body.quat, up = v0.copy(h.pos).normalize().applyQuaternion(q), back = v1.copy(c.look).addScaledVector(up, -c.look.dot(up)).normalize().multiplyScalar(-2600), at = new THREE.Vector3().copy(c.craft.pos).add(back).addScaledVector(up, 500);
    const came = T.raise({ faction: h.city.faction.id, classes: h.level > 4 ? ['gunship', 'interceptor', 'interceptor'] : ['interceptor', 'interceptor'], at, from: 'here', against: 'player', skill: [1, 0] });
    if (!came.length) { this.wait = 8; return; }
    for (const s of came) { s.name = 'Police'; s.kind = s.cls === 'gunship' ? 'Police gunship' : 'Police interceptor'; this.ids.push(s.id); }
    this.sent++; this.wait = 16;
    c.say(`${came.length} police ships are after you`, 'Shoot them down, or climb out of the air to lose them.', true);
  }
  /** Nobody is to be chased any more. `on` keeps count of how many there have been. */
  calm(c: Ctx, on: boolean) { for (const id of this.ids.splice(0)) c.ships?.strand(id, false); if (!on) { this.sent = 0; this.wait = 6; } }
  clear(c: Ctx) { this.calm(c, false); }
}
const v0 = new THREE.Vector3(), v1 = new THREE.Vector3();

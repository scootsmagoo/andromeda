import * as THREE from 'three';
import { clamp } from '../../../core/math';
import type { WildId } from '../../../universe/wilds';
import type { Foe } from '../../combat';
import type { Gear, GearCtx, GearWork } from '../kit';
import { Site, Visit } from './guests';
import { FRIEND, FRIENDS } from './words';

const V = () => new THREE.Vector3(), a = V(), b = V(), REACH = 2600, HURT = 85;
/** Everybody at once. Three at a time, in truth, and the next one in as soon as there is room; each of them in a great hurry. */
class Last implements GearWork {
  private site: Site; private on: Visit[] = []; private todo: WildId[]; private n: number; private mark: Foe | null; private t = 0; private wait = 0;
  constructor(c: GearCtx, who: WildId[]) {
    this.todo = who; this.n = who.length; this.mark = c.foe && c.foe.hull > 0 && c.foe.pos.distanceTo(c.here) < 9000 ? c.foe : near(c); this.site = new Site(c, 0.1, false); const S = this.site; b.set(0, 0, -1).applyQuaternion(c.flight.quat); S.at.copy(this.mark ? this.mark.pos : a.copy(c.here).addScaledVector(b, 1500)); S.face(a.copy(c.here).sub(S.at).addScaledVector(b.set(0, 1, 0).applyQuaternion(c.flight.quat), 120), b); S.sun.copy(c.world.nearest.sunDir); if (!this.mark) S.vel.copy(c.flight.vel);
    c.announce('The last word', who.length === 1 ? `${FRIEND[who[0]!].name} is coming` : 'Everybody is coming', 3); c.audio.discover?.();
  }
  step(dt: number, c: GearCtx) {
    const S = this.site; this.t += dt; this.wait -= dt; if (this.mark && (this.mark.hull <= 0 || !c.foes.includes(this.mark))) this.mark = near(c, S.at) ?? null; if (this.mark) { a.copy(this.mark.pos).sub(S.at); S.vel.copy(this.mark.vel); S.at.addScaledVector(a, clamp(dt * 3, 0, 1)); } else S.vel.multiplyScalar(Math.exp(-dt * 0.5));
    if (this.todo.length && this.on.length < 3 && this.wait <= 0) { this.wait = 0.55; const id = this.todo.shift()!; this.on.push(new Visit(id, S, this.mark, 0, 2)); if (this.todo.length % 4 === 0 || this.n < 8) c.shout(FRIEND[id].who, FRIEND[id].come); }
    S.begin(dt); for (let i = this.on.length; i--;) { const v = this.on[i]!, n = v.step(dt); if (v.wait > 8) v.end(); for (let j = 0; j < n; j++) for (const f of [...c.foes]) { const l = f.pos.distanceTo(S.at); if (l < REACH && f.hull > 0) c.harm(f, HURT * (1 - 0.5 * (l / REACH)), f.pos); } if (v.over) this.on.splice(i, 1); } S.flush();
    return this.todo.length > 0 || this.on.length > 0 || this.t < 1;
  }
  left() { return clamp((this.todo.length + this.on.length * 0.5) / Math.max(1, this.n), 0, 1); }
  end() { for (const v of this.on) v.end(); this.on.length = 0; this.site.dispose(); }
}
function near(c: GearCtx, at = c.here): Foe | null { let best: Foe | null = null, d = 7000; for (const f of c.foes) { const l = f.pos.distanceTo(at); if (f.hull > 0 && l < d) { d = l; best = f; } } return best; }
const gear: Gear = { start(c) { const who = FRIENDS.filter((f) => c.knows(f.id, 'over')).map((f) => f.id); if (!who.length) return 'There is nobody to call yet'; for (let i = who.length; i-- > 1;) { const j = Math.floor(Math.random() * (i + 1)); [who[i], who[j]] = [who[j]!, who[i]!]; } return new Last(c, who); } };
export default gear;

import * as THREE from 'three';
import { clamp, damp, lerp, smoothstep } from '../../../core/math';
import { DeepSky } from '../../../render/wilds/deep-sky';
import type { WildCtx, Wonder } from '../kit';
import { BED, deepPlan, type DeepPlan } from './plan';
import { Site } from './site';

type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

export class Deep implements Wonder {
  readonly plan: DeepPlan; readonly site: Site; readonly sky: DeepSky;
  /** The ship, round the eye. */ readonly me = V(); alt = 1e6;
  private air: { r: V3; m: number };
  constructor(private c: WildCtx) {
    const body = c.world.planets.find((p) => p.def.id === c.spot.planet)!; this.plan = deepPlan(body.def, c.spot.seed); this.site = new Site(body); body.still = true;
    this.seat(); this.air = { r: body.view.betaR.clone(), m: body.view.betaM };
    this.sky = new DeepSky(c.world, body, this.plan, this.site.turn, (o) => { this.site.local(c.world.camPos, o); return this.site.alt(c.world.camPos); });
    this.sky.light.uSun.value.copy(body.sunDir).applyQuaternion(this.site.inv);
  }
  /** The eye is where the player comes in, or as near to that as the sun shines: nobody can tell which way a giant was facing. */
  private seat() {
    const b = this.site.body, up = V().copy(this.c.here).sub(b.pos).normalize(), s = b.sunDir, most = 0.92, far = up.angleTo(s);
    // High sun is flat and low sun is dark. A slant is best.
    const want = clamp(far, 0.55, most); if (far < 0.05) up.set(-s.y, s.x, 0.1).normalize();
    const ax = V().crossVectors(s, up); if (ax.lengthSq() < 1e-6) ax.set(0, 1, 0); up.copy(s).applyAxisAngle(ax.normalize(), want); this.site.seat(up, V().copy(s).negate());
    b.storm(V().copy(up).applyQuaternion(b.quat.clone().invert()), 0.075);
  }
  get ready() { return true; }
  floor() { return BED; }
  limit(_p: V3) { const h = this.alt; return h > 20e3 ? Infinity : lerp(1000, 95 + 80e3 * 0.21, smoothstep(2e3, 30e3, h)); }
  readonly calm = true;
  update(_dt: number, c: WildCtx) {
    const S = this.site, b = S.body; S.local(c.here, this.me); this.alt = S.alt(c.here);
    this.sky.open = smoothstep(95e3, 40e3, this.alt); this.sky.mesh.visible = this.sky.open > 0.002;
    // The blue of the air goes as the clouds close over.
    const k = Math.max(1e-3, smoothstep(-17e3, -5e3, this.alt)); b.view.betaR.copy(this.air.r).multiplyScalar(k); b.view.betaM = this.air.m * k;
    const m = c.world.pipe.mute; if (this.alt < -4e3) m.add('shafts'); else m.delete('shafts');
  }
  dispose() { const b = this.site.body; b.still = false; b.view.betaR.copy(this.air.r); b.view.betaM = this.air.m; this.c.world.pipe.mute.delete('shafts'); this.sky.dispose(); }
}
export default (c: WildCtx): Wonder => new Deep(c);
void damp;

import * as THREE from 'three';
import { smoothstep } from '../core/math';
import type { LitUniforms } from './lit';
import type { World } from './world';

const v = new THREE.Vector3();
/** Sun and sky as they fall on smoke near the camera: what sunAt and skyAt in shaders/common.ts say, worked out once a frame. */
export class Daylight {
  readonly uSunE = { value: new THREE.Color() };
  readonly uSkyAmb = { value: new THREE.Color() };
  update(world: World) {
    const n = world.nearest, L: LitUniforms = world.lit, r = v.copy(world.camPos).sub(n.pos).length(), high = (r - n.def.radius) / n.def.radius;
    this.uSunE.value.copy(L.uSunE.value); this.uSkyAmb.value.copy(L.uSkyAmb.value);
    if (high > 0.3) return;
    const mu = v.divideScalar(r).dot(n.sunDir), low = 1 - smoothstep(0.05, 0.3, high), day = smoothstep(-0.18, 0.35, mu), t = L.uTau.value, H = L.uAtmoH.value, m = Math.max(mu, 0), air = (low * (H > 0 ? Math.exp(-Math.max(r - n.def.radius, 0) / H) : 0)) / (m + 0.085 * Math.exp(-6 * m)), up = 1 - low * (1 - smoothstep(-0.02, 0.03, mu)), c = this.uSunE.value;
    c.r *= up * Math.exp(-t.x * air); c.g *= up * Math.exp(-t.y * air); c.b *= up * Math.exp(-t.z * air);
    this.uSkyAmb.value.multiplyScalar(1 - low * (1 - day));
  }
}

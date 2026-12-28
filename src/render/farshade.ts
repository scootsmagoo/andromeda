import * as THREE from 'three';
import type { PlanetBody } from './planet';

/**
 * A second, wider shadow map round the first: trees on the next rise, and the houses across the square.
 * Things that far off hardly move in the picture, so it is drawn every few frames and carried along with
 * the ground in between. `lit.ts` blends the two.
 */
export class FarShade {
  readonly light: THREE.DirectionalLight;
  private base = new THREE.Matrix4();
  private quat = new THREE.Quaternion();
  private at = new THREE.Vector3();
  private cam = new THREE.Vector3();
  private body: PlanetBody | null = null;
  private span = 0;
  private wait = 0;
  private q = new THREE.Quaternion();
  private m = new THREE.Matrix4();
  private v = new THREE.Vector3();
  private x = new THREE.Vector3();
  private y = new THREE.Vector3();

  constructor(size: number) {
    this.light = farLight(size);
    this.light.shadow.autoUpdate = false;
  }

  /** `every`: how many frames between drawings. */
  place(n: PlanetBody, cam: THREE.Vector3, focus: THREE.Vector3, span: number, on: boolean, every: number) {
    const s = this.light.shadow, S = n.sunDir;
    s.intensity = on ? 1 : 0;
    if (!on) { this.body = null; return; }
    if (this.body !== n || this.span !== span || --this.wait <= 0 || focus.distanceToSquared(this.at) > (span * 0.12) ** 2) {
      this.wait = every; this.span = span; this.body = n;
      const c = s.camera, t = (span * 2) / s.mapSize.x;
      if (c.right !== span) { c.left = c.bottom = -span; c.right = c.top = span; c.near = 1; c.far = 3600; c.updateProjectionMatrix(); s.normalBias = t * 1.1; }
      // Whole texels in the planet's own axes, so that nothing crawls from one drawing to the next.
      n.toLocal(focus, this.v);
      this.q.copy(n.quat).invert(); const L = this.x.copy(S).applyQuaternion(this.q), X = new THREE.Vector3(0, 1, 0).cross(L).normalize(), Y = L.clone().cross(X);
      const dx = this.v.dot(X), dy = this.v.dot(Y), p = focus.clone().sub(cam).addScaledVector(X.applyQuaternion(n.quat), Math.round(dx / t) * t - dx).addScaledVector(this.y.copy(Y).applyQuaternion(n.quat), Math.round(dy / t) * t - dy);
      this.light.target.position.copy(p); this.light.position.copy(p).addScaledVector(S, 1800);
      this.light.updateMatrixWorld(); this.light.target.updateMatrixWorld();
      s.updateMatrices(this.light);
      this.base.copy(s.matrix); this.quat.copy(n.quat); this.at.copy(focus); this.cam.copy(cam);
      s.needsUpdate = true;
      return;
    }
    // Where each point was, seen from the camera of that moment: back round with the planet, then across.
    this.q.copy(this.quat).multiply(this.m1(n.quat));
    this.v.copy(cam).sub(n.pos).applyQuaternion(this.q).add(n.pos).sub(this.cam);
    s.matrix.copy(this.base).multiply(this.m.makeRotationFromQuaternion(this.q).setPosition(this.v));
  }
  private inv = new THREE.Quaternion();
  private m1(q: THREE.Quaternion) { return this.inv.copy(q).invert(); }
}

/** The light behind it, which gives no light. Small ones stand in wherever a picture is taken in a scene of its own, so that materials need no second compiling. */
export function farLight(size = 16): THREE.DirectionalLight {
  const l = new THREE.DirectionalLight(0, 0);
  l.castShadow = true;
  l.shadow.mapSize.set(size, size); l.shadow.bias = -0.0003; l.shadow.radius = 1.6;
  return l;
}

import * as THREE from 'three';
import { Rng } from '../../core/rng';
import { patchLit } from '../lit';
import { Glints } from '../stationkit';
import type { World } from '../world';

type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** A lift ship: a long box with a nose, a tail and a tower. About a hundred and sixty metres. */
function lifter(): THREE.BufferGeometry {
  const P: number[] = [], N: number[] = [], C: number[] = [], q = (a: V3, b: V3, c: V3, d: V3, k: number) => { const n = b.clone().sub(a).cross(c.clone().sub(a)).normalize(); for (const p of [a, b, c, a, c, d]) { P.push(p.x, p.y, p.z); N.push(n.x, n.y, n.z); C.push(k); } };
  const box = (x: number, y: number, z: number, w: number, h: number, l: number, k: number, nose = 1, drop = 0) => { const p = (i: number) => { const f = i & 4 ? 1 : 0, s = f ? 1 : nose; return V(x + (i & 1 ? 0.5 : -0.5) * w * s, y + (i & 2 ? 0.5 : -0.5) * h * s + (f ? 0 : drop), z + (f ? 0.5 : -0.5) * l); }; q(p(0), p(2), p(3), p(1), k); q(p(5), p(7), p(6), p(4), k === 1 ? 1 : 3); q(p(4), p(6), p(2), p(0), k); q(p(1), p(3), p(7), p(5), k); q(p(2), p(6), p(7), p(3), k); q(p(4), p(0), p(1), p(5), k); };
  box(0, 0, 10, 34, 30, 110, 0); box(0, -3, -58, 34, 30, 30, 1, 0.45, -4); for (let i = -2; i <= 2; i++) box(0, 19, i * 20 + 4, 27, 9, 16, 2); box(0, 24, 54, 20, 26, 20, 1); for (const s of [-1, 1]) box(s * 23, -2, 52, 14, 16, 40, 1); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('aK', new THREE.Float32BufferAttribute(C, 1)); return g;
}
/** Traffic between the moons and the city, and the patrols round them. Drawn in one go, and from far away only as lights on a string. */
export class MoonLife {
  private mesh: THREE.InstancedMesh; private glints: Glints; private time = { value: 0 }; private group = new THREE.Group(); private bin: { dispose(): void }[] = []; private m = new THREE.Matrix4(); private seeds: { lane: number; at: number; off: number; way: number; v: number }[] = [];
  private p = V(); private d = V(); private x = V(); private y = V(); private cam = V();
  constructor(private world: World, readonly per = 22) {
    const r = new Rng(0x11f7), n = per * 3 + 45, g = lifter(), mat = patchLit(new THREE.MeshStandardMaterial({ roughness: 0.6, metalness: 0.25 }), world.lit, { key: 'moonlift', uniforms: {}, vertPars: 'attribute float aK; varying float vLk; varying vec3 vLp;', vertBegin: 'vLk = aK; vLp = position;', fragPars: 'varying float vLk; varying vec3 vLp;', color: 'float gl0 = step(0.5, fract(vLp.z * 0.11)) * step(0.4, fract(vLp.y * 0.2)); diffuseColor.rgb = vLk < 0.5 ? vec3(0.17) : vLk < 1.5 ? vec3(0.11, 0.1, 0.1) : vLk < 2.5 ? vec3(0.42, 0.05, 0.05) : vec3(0.05);', emissive: 'totalEmissiveRadiance += vLk > 2.5 ? vec3(2.2, 1.1, 0.5) : vLk < 1.5 ? vec3(1.0, 0.75, 0.45) * gl0 * 0.5 : vec3(0.0);' });
    this.mesh = new THREE.InstancedMesh(g, mat, n); this.mesh.frustumCulled = false; this.glints = new Glints(n, world.pipe.depthUniforms, this.time); this.group.add(this.glints.mesh); world.scene.add(this.mesh); world.fx.add(this.group); this.bin.push(g, mat, this.mesh, this.glints);
    for (let i = 0; i < n; i++) this.seeds.push({ lane: i < per * 3 ? i % 3 : 3 + (((i - per * 3) / 5) | 0), at: i < per * 3 ? Math.floor(i / 3) / per : (i - per * 3) % 5, off: r.range(-1, 1), way: i % 2 ? 1 : -1, v: r.range(0.9, 1.1) });
  }
  /** `docks`: where each moon's lifts leave from, and `foot` where they come down; `up` how the whole thing lies. Everything from the middle of the planet, and that from the camera. `on`: how much each moon still does. */
  update(time: number, origin: V3, cam: V3, docks: readonly V3[], foot: readonly V3[], mids: readonly V3[], on: readonly number[], near: number) {
    this.time.value = time % 3600; this.cam.copy(cam).sub(origin); const g = this.glints, c = this.cam; g.reset(); this.group.position.set(0, 0, 0); let k = 0; const hide = near > 400e3;
    for (let i = 0; i < this.seeds.length; i++) {
      const s = this.seeds[i]!, p = this.p, d = this.d; let size = 1, lit = 1;
      if (s.lane < 3) {
        if (!on[s.lane]) continue; const a = docks[s.lane]!, b = foot[s.lane]!; let t = (s.at + (time * 0.0016 * s.v * s.way)) % 1; if (t < 0) t += 1; d.copy(b).sub(a); p.copy(a).addScaledVector(d, t); this.x.set(d.y, -d.x, 0).normalize(); const out = Math.sin(t * Math.PI); p.addScaledVector(this.x, (s.way * 9000 + s.off * 3500) * out); this.y.crossVectors(d, this.x).normalize(); p.addScaledVector(this.y, 46e3 * out * (s.lane - 1) + s.off * 2500 * out); d.multiplyScalar(s.way).normalize();
      } else { const q = s.lane - 3, m = mids[q % 3]!; if (!on[q % 3]) continue; const r = 66e3 + (q % 4) * 7e3, a = time * (0.012 - 0.001 * q) * (q % 2 ? 1 : -1) + q * 2.1, dir = q % 2 ? 1 : -1, j = s.at, wing = (Math.ceil(j / 2) * (j % 2 ? 1 : -1)), tilt = 0.35 * (q - 4); p.set(Math.cos(a), Math.sin(a) * Math.sin(tilt), Math.sin(a) * Math.cos(tilt)); d.set(-Math.sin(a), Math.cos(a) * Math.sin(tilt), Math.cos(a) * Math.cos(tilt)).multiplyScalar(dir); this.y.crossVectors(d, p).normalize(); p.multiplyScalar(r + Math.abs(wing) * 260).addScaledVector(d, -Math.abs(wing) * 420).addScaledVector(this.y, wing * 420).add(m); size = 0.55; lit = 0.7; }
      const far = p.distanceTo(c); p.sub(c); g.add(p.x, p.y, p.z, Math.min(620, 110 + far * 0.0006) * size, 2.3 * lit, (s.way > 0 ? 1.85 : 0.5) * lit, (s.way > 0 ? 1.25 : 0.3) * lit, s.lane > 2 ? 1 + (i % 10) / 10 : 0);
      if (!hide && far < 220e3) { this.x.set(0, 1, 0).cross(d).normalize(); if (this.x.lengthSq() < 0.1) this.x.set(1, 0, 0); this.y.crossVectors(d, this.x).normalize(); const z = d.multiplyScalar(-size); this.m.makeBasis(this.x.multiplyScalar(size), this.y.multiplyScalar(size), z).setPosition(p); this.mesh.setMatrixAt(k++, this.m); }
    }
    g.flush(); this.mesh.count = k; this.mesh.visible = k > 0; if (k) this.mesh.instanceMatrix.needsUpdate = true;
  }
  /** Everything above is in the planet's axes: this turns it as they hang. */
  turn(q: THREE.Quaternion) { this.mesh.quaternion.copy(q); this.group.quaternion.copy(q); }
  dispose() { this.world.scene.remove(this.mesh); this.world.fx.remove(this.group); for (const b of this.bin) b.dispose(); }
}

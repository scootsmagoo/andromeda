import * as THREE from 'three';
import { clamp, smoothstep } from '../../core/math';
import { Floating } from '../stationkit';
import type { World } from '../world';
import { pane } from './mirrors-cage';
import { Light } from './mirrors-light';
import { basis } from './mirrors-plan';
import { skin } from './mirrors-skin';

type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), R = 520;
const n = V(), x = V(), y = V(), o = V(), d = V(), p = V(), b = V(), m = V();

/** Seven of the thousand, folded up small, and what comes out of them when they are let out. Places are metres from `at`. */
export class Sail {
  readonly light: Light; private group: Floating; private fx: Floating; private mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>; private P: THREE.InstancedBufferAttribute; private N: THREE.InstancedBufferAttribute; private trash: { dispose(): void }[] = [];
  constructor(world: World, at: V3) {
    this.light = new Light(world, at, false); this.group = new Floating(world, at); this.fx = new Floating(world, at); const q = pane(true).build(), g = new THREE.InstancedBufferGeometry(); g.setIndex(q.index); for (const s of ['position', 'normal', 'uv', 'aCol', 'aL']) g.setAttribute(s, q.getAttribute(s));
    this.P = new THREE.InstancedBufferAttribute(new Float32Array(28), 4).setUsage(THREE.DynamicDrawUsage); this.N = new THREE.InstancedBufferAttribute(new Float32Array(28), 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute('aP', this.P); g.setAttribute('aN', this.N); g.instanceCount = 7;
    const mat = skin(this.light, world.tex.detail, 'glass'); this.mesh = new THREE.Mesh(g, mat); this.mesh.frustumCulled = false; this.mesh.onBeforeRender = this.light.sync; this.group.add(this.mesh); this.fx.add(this.light.beams); this.trash.push(g, q, mat); world.scene.add(this.group); world.fx.add(this.fx);
  }
  /** `home` is the middle of it, `aim` where the light is to go, `sun` the way to the star; `open` and `on` 0 to 1. */
  draw(time: number, home: V3, aim: V3, sun: V3, open: number, on: number, ship: V3) {
    d.subVectors(aim, home).normalize(); n.copy(d).add(sun).normalize(); basis(n, 0, x, y); const A = this.P.array as Float32Array, B = this.N.array as Float32Array;
    for (let i = 0; i < 7; i++) {
      // The middle one first, and then the six round it, swinging out from behind like petals.
      const k = smoothstep(0, 1, clamp(open * 2.2 - (i ? 0.5 + i * 0.1 : 0), 0, 1)), w = ((i - 0.5) / 6) * Math.PI * 2, s = i ? R * 1.84 * k : 0, tilt = (1 - k) * 1.5; o.copy(x).multiplyScalar(Math.cos(w)).addScaledVector(y, Math.sin(w)); p.copy(home).addScaledVector(o, s).addScaledVector(n, i ? -90 * (1 - k) : 0); m.copy(n).multiplyScalar(Math.cos(tilt)).addScaledVector(o, i ? Math.sin(tilt) : 0).normalize(); A.set([p.x, p.y, p.z, Math.max(1, R * (i ? k : Math.min(1, open * 3)))], i * 4); B.set([m.x, m.y, m.z, 0], i * 4);
    }
    this.P.needsUpdate = this.N.needsUpdate = true; this.mesh.visible = open > 0.01; const L = this.light; L.reset();
    if (on > 0) { const h = 5.5 * on, r = 30 + 55 * on; b.copy(aim).addScaledVector(d, 9000); L.add(home, aim, R * 1.5 * on, r, h, h * 0.86, h * 0.62, 1.6); L.add(aim, b, r, 190, h, h * 0.86, h * 0.62, 1.6); }
    L.flush(time, ship);
  }
  dispose() { this.group.removeFromParent(); this.fx.removeFromParent(); this.light.dispose(); for (const t of this.trash) t.dispose(); }
}

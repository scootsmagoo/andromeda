import * as THREE from 'three';
import { clamp, smoothstep } from '../core/math';
import type { Body } from './ordnance';
import type { World } from './world';

const V = () => new THREE.Vector3();
const a = V(), b = V(), d = V(), side = V(), up = V(), UP = new THREE.Vector3(0, 1, 0);
const LINES = 4;

/** Four cables with claws on the end, from one ship to another. */
export class Grapple {
  private group = new THREE.Group();
  private lines: { rope: THREE.Mesh; claw: THREE.Mesh; to: THREE.Vector3 }[] = [];
  /** Where each has hold, in system space. */
  get ends() { return this.lines.map((l) => l.to); }

  constructor(private world: World) {
    const steel = new THREE.MeshStandardMaterial({ color: 0xb8b4ac, metalness: 0.35, roughness: 0.5, emissive: 0xffc880, emissiveIntensity: 0.5 }), hot = new THREE.MeshStandardMaterial({ color: 0x6a6258, metalness: 0.6, roughness: 0.5, emissive: 0xff8a30, emissiveIntensity: 1.6 });
    const rope = new THREE.CylinderGeometry(1, 1, 1, 6, 1, true), claw = new THREE.ConeGeometry(1, 2.2, 5);
    for (let i = 0; i < LINES; i++) {
      const l = { rope: new THREE.Mesh(rope, steel), claw: new THREE.Mesh(claw, hot), to: V() };
      l.rope.frustumCulled = l.claw.frustumCulled = false;
      this.group.add(l.rope, l.claw);
      this.lines.push(l);
    }
    this.group.visible = false;
    world.scene.add(this.group);
  }

  hide() { this.group.visible = false; }
  /** `out` is how far the claws have flown, 0 to 1. Call once the camera has settled. */
  show(from: { pos: THREE.Vector3; quat: THREE.Quaternion; radius: number }, c: Body, out: number, time: number) {
    const cam = this.world.camPos;
    this.group.visible = true;
    d.copy(c.pos).sub(from.pos).normalize();
    side.copy(UP).applyQuaternion(from.quat).cross(d);
    if (side.lengthSq() < 1e-3) side.set(1, 0, 0).cross(d);
    side.normalize();
    up.copy(d).cross(side);
    this.lines.forEach((l, i) => {
      const x = i % 2 ? 1 : -1, y = i < 2 ? 0.45 : -0.55, r = from.radius, wide = Math.min(c.radius * 0.32, r * 1.6 + 12);
      a.copy(from.pos).addScaledVector(d, r * 0.45).addScaledVector(side, x * r * 0.5).addScaledVector(up, y * r * 0.5);
      // Along the way across, to wherever the skin is.
      l.to.copy(c.pos).addScaledVector(side, x * wide).addScaledVector(up, y * wide * 0.5);
      const far = skin(a, l.to, c, b), loose = (1 - smoothstep(0.85, 1, out)) * Math.sin(time * 19 + i * 2) * 1.5;
      l.to.copy(a).lerp(b, clamp(out * (1.15 - i * 0.05), 0, 1)).addScaledVector(up, loose);
      const n = l.to.distanceTo(a), thick = clamp(far * 0.0014, 0.1, 0.6);
      l.rope.scale.set(thick, Math.max(n, 0.01), thick);
      l.rope.position.copy(a).lerp(l.to, 0.5).sub(cam);
      b.copy(l.to).sub(a).normalize();
      l.rope.quaternion.setFromUnitVectors(UP, b);
      l.claw.scale.setScalar(thick * 3.6);
      l.claw.position.copy(l.to).sub(cam);
      l.claw.quaternion.copy(l.rope.quaternion);
    });
  }
  dispose() {
    this.group.removeFromParent();
    for (const l of this.lines) for (const m of [l.rope, l.claw]) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); }
  }
}

/** Walks from `p` towards `q` until it reaches the hull. Returns how far that was. */
export function skin(p: THREE.Vector3, q: THREE.Vector3, c: Body & { hollow?(p: THREE.Vector3): number }, out: THREE.Vector3): number {
  const dir = V().copy(q).sub(p), all = dir.length() || 1;
  dir.divideScalar(all);
  let t = 0;
  for (let i = 0; i < 40; i++) {
    out.copy(p).addScaledVector(dir, t);
    const g = c.hollow ? c.hollow(out) : c.gap ? c.gap(out) : out.distanceTo(c.pos) - c.radius;
    if (g < 0.3 || t >= all) break;
    t = Math.min(all, t + g * 0.9);
  }
  return t;
}

import * as THREE from 'three';
import { Rng, hash32 } from '../../../core/rng';
import type { Outland } from './place';

/** Blocks of ice off a lip, or stones out of a mountain. Each has a spot marked on the ground for as long as it takes to step out of it. */
export class Falls {
  private one: { mesh: THREE.Mesh; mark: THREE.Mesh; t: number; x: number; z: number; y: number; spin: number; r: number; lain: number }[] = []; private wait = 1; private rng: Rng; private red: THREE.MeshBasicMaterial; private ring = new THREE.RingGeometry(0.82, 1, 28).rotateX(-Math.PI / 2);
  constructor(private P: Outland, n: number, geo: () => THREE.Mesh, private o: { /** Where the next comes down; null for nowhere just now. */ at(r: Rng): [number, number] | null; from: number; secs: number; every: number; hurt: number; say: string; fix: string; sound: 'metal' | 'stone' }) {
    this.rng = new Rng(hash32(P.stead.seed, 0xfa)); this.red = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 0.35, 0.12), transparent: true, opacity: 0, depthWrite: false }); P.own2(this.red); P.own2(this.ring);
    for (let i = 0; i < n; i++) { const mesh = geo(), mark = new THREE.Mesh(this.ring, this.red); mesh.visible = mark.visible = false; P.group.add(mark); this.one.push({ mesh, mark, t: -1, x: 0, z: 0, y: 0, spin: this.rng.range(1, 4), r: this.rng.range(0.7, 1.25), lain: 0 }); }
  }
  tick(dt: number, on: boolean) {
    const P = this.P, o = this.o; let any = false;
    if (on && (this.wait -= dt) < 0) { this.wait = o.every * this.rng.range(0.5, 1.4); const f = this.one.find((q) => q.t < 0), at = f && o.at(this.rng); if (f && at) { [f.x, f.z] = at; f.y = P.g(f.x, f.z); f.t = 0; f.lain = 0; f.mark.position.set(f.x, f.y + 0.14, f.z); f.mark.scale.setScalar(1.5 * f.r); f.mesh.scale.setScalar(f.r); } }
    for (const f of this.one) {
      if (f.t < 0) continue; f.t += dt; const u = f.t / o.secs;
      if (u < 1) { any = true; f.mark.visible = true; f.mesh.visible = u > 0.35; const v = Math.max(0, (u - 0.35) / 0.65); f.mesh.position.set(f.x, f.y + o.from * (1 - v * v) + 0.3, f.z); f.mesh.rotation.set(f.t * f.spin, f.t, 0); }
      else if (!f.lain) { f.lain = 1; f.mark.visible = false; f.mesh.position.y = f.y + 0.25 * f.r; const d = Math.hypot(P.me.x - f.x, P.me.z - f.z), c = P.c; c.audio.rap(o.sound, Math.max(0.1, 1.2 - d / 40), 0.4); if (d < 30) c.shake(0.35 * (1 - d / 30)); if (c.feet && d < 1.5 * f.r && Math.abs(P.me.y - f.y) < 2.5) { c.hurt(14); c.say(o.say, o.fix, true); } }
      else if (u > 5) { f.t = -1; f.mesh.visible = false; } else if (u > 4) f.mesh.position.y -= dt * 1.2;
    }
    this.red.opacity = any ? 0.55 + 0.35 * Math.sin(P.time2 * 9) : 0;
  }
}

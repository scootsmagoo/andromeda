import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Rgb } from '../../core/math';
import { patchLit } from '../lit';
import type { PlanetBody } from '../planet';

/** Things an event in the street has with it: a broken car, a camera on legs, a table with a pan on it. Boxes and rods in one mesh, x along the pavement, y up, z towards the road. */
export type Part = readonly [kind: 'box' | 'rod' | 'ball' | 'arc' | 'cone', size: Rgb, at: Rgb, tone: Rgb, glow?: number, turn?: Rgb];
const mats = new WeakMap<PlanetBody, { m: THREE.MeshStandardMaterial; n: number }>();
export class Stuff {
  readonly mesh: THREE.Mesh; private own = new THREE.Vector3(); private gone = false;
  constructor(private body: PlanetBody, readonly at: THREE.Vector3, away: THREE.Vector3, parts: readonly Part[]) {
    const gs = parts.map(([k, s, p, c, glow = 0, r]) => {
      let g: THREE.BufferGeometry = k === 'box' ? new THREE.BoxGeometry(...s) : k === 'rod' ? new THREE.CylinderGeometry(s[0], s[2] || s[0], s[1], 10, 1) : k === 'cone' ? new THREE.ConeGeometry(s[0], s[1], 10) : k === 'ball' ? new THREE.SphereGeometry(1, 12, 8).scale(...s) : new THREE.TorusGeometry(s[0], s[1], 6, 24, s[2]); if (r) g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...r))); g.translate(...p); if (!g.index) g = g.toNonIndexed(); g.deleteAttribute('uv');
      const n = g.getAttribute('position').count, a = new Float32Array(n * 4); for (let i = 0; i < n; i++) a.set([c[0], c[1], c[2], glow], i * 4); g.setAttribute('aTone', new THREE.BufferAttribute(a, 4)); return g;
    }), all = mergeGeometries(gs)!; for (const g of gs) g.dispose(); let M = mats.get(body);
    if (!M) { const m = patchLit(new THREE.MeshStandardMaterial({ roughness: 0.55, metalness: 0.1 }), body.lit, { key: 'crowdstuff', vertPars: 'attribute vec4 aTone; varying vec4 vTone;', vertBegin: 'vTone = aTone;', fragPars: 'varying vec4 vTone;', color: 'diffuseColor.rgb = vTone.rgb;', emissive: 'totalEmissiveRadiance += vTone.rgb * vTone.a;' }); mats.set(body, (M = { m, n: 0 })); } M.n++;
    this.mesh = new THREE.Mesh(all, M.m); this.mesh.castShadow = this.mesh.receiveShadow = true; this.place(at, away); body.group.add(this.mesh);
  }
  /** Somewhere else, facing another way. */
  place(at: THREE.Vector3, away: THREE.Vector3) { const u = this.own.copy(at).normalize(), z = away.clone().addScaledVector(u, -away.dot(u)).normalize(), x = u.clone().cross(z); this.at.copy(at); this.mesh.position.copy(at); this.mesh.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, u, z)); this.mesh.updateMatrixWorld(); }
  /** Keeps a round body out. */
  solid = 0; collide(p: THREE.Vector3, r: number) { if (!this.solid) return; const d = this.own.copy(p).sub(this.at), u = this.at.length() ? d.dot(this.at) / this.at.length() : 0; d.addScaledVector(this.at, -u / this.at.length()); const l = d.length(), w = this.solid + r; if (u < -1 || u > 2 || l > w || l < 1e-3) return; p.addScaledVector(d, (w - l) / l); }
  dispose() { if (this.gone) return; this.gone = true; this.mesh.removeFromParent(); this.mesh.geometry.dispose(); const M = mats.get(this.body); if (M && --M.n <= 0) { M.m.dispose(); mats.delete(this.body); } }
}

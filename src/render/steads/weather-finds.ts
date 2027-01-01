import * as THREE from 'three';
import { Rng } from '../../core/rng';
import { openMaterial } from '../openkit';
import type { PlanetBody } from '../planet';
import { K, Kit, hullUniforms, livery } from '../stationkit';

/** What weather leaves lying about: glass where the lightning went in, and stones that fell out of the sky. */
export class Finds {
  private mat: THREE.MeshStandardMaterial; private geo = new Map<string, THREE.BufferGeometry>(); private heat = { value: 0 };
  constructor(private body: PlanetBody, detail: THREE.Texture) { this.mat = openMaterial(body.lit, hullUniforms(detail as THREE.DataTexture, livery(null), null), { value: new THREE.Vector4(0.3, 0.3, 0.3, 0) }, this.heat); }
  private shape(kind: 'glass' | 'stone'): THREE.BufferGeometry {
    let g = this.geo.get(kind); if (g) return g; const k = new Kit(), r = new Rng(kind === 'glass' ? 11 : 12);
    if (kind === 'glass') { k.mat([0.2, 0.22, 0.2], K.metal).lathe([[0.55, 0.0], [0.34, 0.05], [0.1, 0.07], [0, 0.07]], 11, { flat: true }); for (let i = 0; i < 6; i++) { const a = i * 1.05 + r.range(-0.2, 0.2), h = r.range(0.25, 0.62), x = Math.cos(a) * 0.12, z = Math.sin(a) * 0.12; k.glow([0.4, 0.7, 1], 0.5 + 0.5 * (i % 2)).rod([x * 0.4, 0, z * 0.4], [x * 1.6 + r.range(-0.06, 0.06), h, z * 1.6], 0.05, 5, 0.012, true); } }
    else { k.mat([0.07, 0.06, 0.06], K.metal).lathe([[1.9, -0.25], [1.35, 0.42], [0.95, 0.22], [0.2, 0.02], [0, 0]], 17, { flat: true }); k.at(0.05, 0.28, 0, () => { k.mat([0.06, 0.055, 0.06], K.metal).ball(0, 0, 0, 0.36, 9, 0.28); for (let i = 0; i < 7; i++) { const a = i * 0.9, y = r.range(-0.1, 0.2); k.glow([1, 0.3, 0.06], 7).ball(Math.cos(a) * 0.27, y, Math.sin(a) * 0.27, 0.1, 6, 0.08); } }, 0.4, 0.3, 0.2); }
    g = k.build(); this.geo.set(kind, g); return g;
  }
  put(kind: 'glass' | 'stone', at: THREE.Vector3, turn: number): THREE.Mesh { const m = new THREE.Mesh(this.shape(kind), this.mat); m.position.copy(at); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), at.clone().normalize()).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), turn)); m.castShadow = m.receiveShadow = true; this.body.group.add(m); return m; }
  take(m: THREE.Mesh) { this.body.group.remove(m); }
  dispose() { for (const g of this.geo.values()) g.dispose(); this.mat.dispose(); }
}

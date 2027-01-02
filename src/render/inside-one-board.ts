import * as THREE from 'three';
import type { Hall } from './inside-one-hall';

/** Something with writing on it that changes: a board of arrivals, the lot in hand, a clock. Drawn on a canvas, and only when there is news. */
export class Board {
  readonly mesh: THREE.Mesh; readonly g: CanvasRenderingContext2D; readonly W: number; readonly H: number; private tex: THREE.CanvasTexture; private last = '';
  /** `w` by `h` metres, by its middle, facing `a` (0 is +z). */
  constructor(d: Hall, x: number, y: number, z: number, a: number, w: number, h: number, dots = 96, glow = 0.8) {
    const c = document.createElement('canvas'); c.width = this.W = Math.min(1536, Math.round(w * dots)); c.height = this.H = Math.round((this.W * h) / w); this.g = c.getContext('2d')!; this.tex = new THREE.CanvasTexture(c); this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.anisotropy = 4;
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: this.tex, color: new THREE.Color(glow, glow, glow) })); this.mesh.position.set(x, y, z); this.mesh.rotation.y = a; d.group.add(this.mesh);
    d.s.keep(() => { this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); this.tex.dispose(); this.mesh.removeFromParent(); });
  }
  /** Draws again if `state` is not what it was. */
  show(state: string, draw: (g: CanvasRenderingContext2D, W: number, H: number) => void) { if (state === this.last) return; this.last = state; draw(this.g, this.W, this.H); this.tex.needsUpdate = true; }
}
/** Ground, edge and ink of a board in each way of building. */
export const SLATE = { brass: ['#14100a', '#c8943c', '#f4dfae'], clean: ['#0d1b22', '#4fb6c6', '#eaf6f8'], patched: ['#17120e', '#c4662a', '#f0cf9a'], crystal: ['#0f0c1e', '#8f8ae8', '#e4e2ff'], organic: ['#10160c', '#8fae4c', '#ecf0cc'], iron: ['#120a0b', '#c8242c', '#f3ece6'] } as const;
export const FACE = '600 {}px "Space Grotesk", "Segoe UI", system-ui, sans-serif';
export const font = (px: number) => FACE.replace('{}', String(Math.round(px)));

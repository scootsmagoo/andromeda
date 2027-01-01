import * as THREE from 'three';
import type { Rgb } from '../../core/math';
import type { Front, Venue } from '../../universe/nightlife';
import { VENUES } from '../../universe/nightlife';
import { K, Kit } from '../stationkit';
import { torus } from '../things';

/** What a place of entertainment has over its door: a porch with bulbs round it, a blade of a sign up the wall, and on top of that something nobody takes for anything else. */
type P3 = [number, number, number];
const DARK: Rgb = [0.05, 0.045, 0.05], BRASS: Rgb = [0.55, 0.36, 0.12];
export const scale = (c: Rgb, k: number): Rgb => [c[0] * k, c[1] * k, c[2] * k];

/** The emblem, about a metre and a half across, its middle at 0. Seen from both sides. */
export function emblem(k: Kit, v: Venue, c: Rgb) {
  const lit = (p = 3.2, q: Rgb = c) => k.glow(q, p), W: Rgb = [1, 0.93, 0.8];
  switch (v) {
    case 'ring': lit(); k.at(0, 0, 0, () => torus(k, 0.7, 0.07, 28, 6), 0, Math.PI / 2); lit(2.6, W); for (const s of [-1, 1]) { k.ball(s * 0.2, 0.28, 0, 0.13, 8); k.bar([s * 0.3, -0.42, 0], [s * 0.17, 0.12, 0], 0.16, 0.12); k.bar([s * 0.15, 0.06, 0], [-s * 0.04, 0.1, 0], 0.07); } break;
    case 'casino': lit(2.8, W); for (const s of [-1, 0, 1]) k.at(s * 0.36, -Math.abs(s) * 0.1, s * 0.05, () => k.box(0, -0.42, 0, 0.5, 0.86, 0.05, 0.03), 0, 0, -s * 0.32); lit(4, [1, 0.12, 0.08]); k.at(0, 0.02, 0.06, () => k.box(-0.11, -0.11, 0, 0.22, 0.22, 0.06), 0, 0, Math.PI / 4); k.at(0, 0.02, -0.06, () => k.box(-0.11, -0.11, 0, 0.22, 0.22, 0.06), 0, 0, Math.PI / 4); break;
    case 'theatre': for (const s of [-1, 1]) k.at(s * 0.36, s * 0.12, s * 0.06, () => { lit(2.6, s > 0 ? W : c); k.at(0, 0, 0, () => k.ball(0, 0, 0, 0.42, 14, 0.52), 0, 0, 0, 1); k.mat(DARK); for (const t of [-1, 1]) for (const z of [-1, 1]) k.at(t * 0.15, 0.1, z * 0.38, () => k.ball(0, 0, 0, 0.075, 6, 0.1)); for (const z of [-1, 1]) for (let i = -3; i <= 3; i++) k.box(i * 0.055, -0.24 + s * 0.009 * i * i, z * 0.36, 0.06, 0.07, 0.1); }, 0, 0, -s * 0.16); break;
    case 'track': lit(3.4); for (let i = 0; i < 3; i++) { const x = -0.55 + i * 0.45; k.bar([x, 0.45, 0], [x + 0.38, 0, 0], 0.15, 0.1); k.bar([x + 0.38, 0, 0], [x, -0.45, 0], 0.15, 0.1); } lit(2.6, W); k.box(-0.95, -0.05, 0, 0.5, 0.09, 0.08); k.box(-1.0, 0.25, 0, 0.3, 0.07, 0.08); k.box(-1.0, -0.35, 0, 0.3, 0.07, 0.08); break;
    case 'club': for (let i = 0; i < 9; i++) { const x = (i % 3) - 1, y = Math.floor(i / 3) - 1; lit(i % 2 ? 1.6 : 4, [c, [0.2, 0.7, 1] as Rgb, [1, 0.8, 0.2] as Rgb][i % 3]!); k.box(x * 0.42, y * 0.42 - 0.18, 0, 0.36, 0.36, 0.12, 0.03); } break;
    case 'museum': lit(2.6); k.box(0, -0.62, 0, 1.3, 0.12, 0.3); k.box(0, 0.24, 0, 1.3, 0.1, 0.3); for (let i = -1.5; i <= 1.5; i++) k.box(i * 0.34, -0.5, 0, 0.13, 0.74, 0.14); k.tri([-0.7, 0.36, 0.1], [0.7, 0.36, 0.1], [0, 0.72, 0.1]); k.tri([0.7, 0.36, -0.1], [-0.7, 0.36, -0.1], [0, 0.72, -0.1]); break;
    case 'kitchen': lit(2.8); k.at(0, -0.4, 0, () => k.lathe([[0, 0], [0.5, 0], [0.6, 0.1], [0.6, 0.55], [0, 0.55]], 18)); for (const s of [-1, 1]) k.bar([s * 0.58, 0, 0], [s * 0.82, 0, 0], 0.1, 0.12); lit(2.4, W); for (let i = -1; i <= 1; i++) { k.bar([i * 0.26, 0.28, 0], [i * 0.26 + 0.09, 0.45, 0], 0.06); k.bar([i * 0.26 + 0.09, 0.45, 0], [i * 0.26 - 0.03, 0.66, 0], 0.06); } break;
    case 'market': lit(3); k.at(0, -0.38, 0, () => k.lathe([[0.16, 0], [0.42, 0.14], [0.52, 0.38], [0.42, 0.62], [0.16, 0.76]], 14)); k.mat(DARK); for (const y of [-0.48, 0.38]) k.at(0, y, 0, () => k.lathe([[0, 0], [0.22, 0], [0.22, 0.1], [0, 0.1]], 12)); lit(2.4, W); for (let i = -6; i < 6; i++) { const a = (i / 6) * 1.25, b = ((i + 1) / 6) * 1.25; k.bar([Math.sin(a) * 0.95, Math.cos(a) * 0.95 - 0.16, 0], [Math.sin(b) * 0.95, Math.cos(b) * 0.95 - 0.16, 0], 0.09); } break;
    case 'auction': lit(3); k.at(0.1, 0.16, 0, () => { k.box(0, -0.2, 0, 0.84, 0.4, 0.34, 0.05); k.box(-0.47, -0.25, 0, 0.1, 0.5, 0.42, 0.03); k.box(0.47, -0.25, 0, 0.1, 0.5, 0.42, 0.03); }, 0, 0, 0.5); lit(2.4, W); k.bar([0.18, 0, 0], [0.62, -0.68, 0], 0.11); k.box(-0.35, -0.72, 0, 0.8, 0.14, 0.34, 0.03); break;
    case 'zoo': lit(3); k.at(0, -0.24, 0, () => k.ball(0, 0, 0, 0.34, 12, 0.28)); for (const [x, y] of [[-0.45, 0.12], [-0.17, 0.38], [0.17, 0.38], [0.45, 0.12]] as const) k.ball(x, y, 0, 0.15, 10, 0.19); lit(1.5, W); for (const x of [-0.72, 0.72]) k.box(x, -0.62, 0, 0.06, 1.3, 0.06); k.box(0, 0.68, 0, 1.5, 0.07, 0.07); k.box(0, -0.66, 0, 1.5, 0.07, 0.07); break;
  }
}

/** Porch and blade in the door's own axes: the wall is the plane z 0, the street +z, the sill y 0. */
export function *porch(k: Kit, v: Venue, f: Front, wall: Rgb): Generator<void, void> {
  const c = VENUES[v].light as unknown as Rgb, W: Rgb = [1, 0.86, 0.62], deep = f.wall ? 0.5 : 2.6, top = 3.5;
  // The way in: dark doors with light behind them, in a frame that stands out from the wall.
  k.mat(DARK); for (const s of [-1, 1]) k.box(s * 1.62, -0.6, deep / 2 - 0.05, 0.44, top + 0.6, deep + 0.1, 0.03);
  k.box(0, 2.75, deep / 2 - 0.05, 3.3, top - 2.75, deep + 0.1, 0.03); if (!f.wall) { k.mat(wall).box(0, -0.6, -0.15, 3.7, top + 0.7, 0.3, 0.03); k.box(0, top, 1.2, 3.9, 0.24, 2.9, 0.04); }
  k.mat([0.28, 0.07, 0.05], K.leaf).box(0, -0.35, deep / 2 + 1.3, 2.1, 0.37, deep + 2.5, 0.01); // the carpet, which has the slope of the street under it
  k.glow(scale(c, 0.8), 0.9).box(0, 0.02, 0.06, 2.8, 2.72, 0.04); k.mat(DARK); k.box(0, 0.02, 0.1, 0.1, 2.72, 0.06); for (const s of [-1, 1]) { k.box(s * 1.2, 0.02, 0.1, 0.5, 2.72, 0.05); k.box(s * 0.55, 0.02, 0.1, 1, 0.5, 0.05); k.box(s * 0.55, 2.4, 0.1, 1, 0.34, 0.05); k.mat(BRASS).rod([s * 0.16, 0.9, 0.2], [s * 0.16, 1.5, 0.2], 0.025, 6); k.mat(DARK); }
  yield;
  // The marquee: a box of light over the pavement, bulbs along its edge.
  const z1 = deep + 1.5, y0 = 2.95, h = 0.86, w = 5.2; k.mat(DARK).box(0, y0, z1 / 2, w, h, z1, 0.03); k.mat(BRASS); k.box(0, y0 - 0.05, z1 / 2, w + 0.08, 0.07, z1 + 0.05); k.box(0, y0 + h - 0.02, z1 / 2, w + 0.08, 0.07, z1 + 0.05);
  k.glow(W, 1.1).quad([-w / 2 + 0.3, y0 - 0.06, 0.4], [w / 2 - 0.3, y0 - 0.06, 0.4], [w / 2 - 0.3, y0 - 0.06, z1 - 0.15], [-w / 2 + 0.3, y0 - 0.06, z1 - 0.15]);
  k.glow(W, 5); const n = 17; for (let i = 0; i <= n; i++) for (const y of [y0 + 0.02, y0 + h + 0.03]) { const x = -w / 2 + (w * i) / n; k.box(x, y - 0.03, z1 + 0.04, 0.075, 0.075, 0.075, 0.02); } for (const s of [-1, 1]) for (let i = 0; i < 6; i++) for (const y of [y0 + 0.02, y0 + h + 0.03]) k.box(s * (w / 2 + 0.04), y - 0.03, (z1 * (i + 0.5)) / 6, 0.075, 0.075, 0.075, 0.02);
  yield;
  // The blade, and the thing on top of it. Against a low wall it goes up past the roof on its own post.
  const x = 2.95, b0 = 3.1, b1 = Math.max(7.6, Math.min(11, f.h * 0.6)), zc = 0.95; k.mat(DARK).box(x, b0, zc, 0.26, b1 - b0, 1.1, 0.04); for (const y of [b0 + 0.5, b1 - 0.5]) k.mat([0.1, 0.1, 0.11]).bar([x, y, zc - 0.5], [x, y, -0.05], 0.09);
  if (!f.wall || f.h < b1) k.mat([0.1, 0.1, 0.11]).box(x, -0.6, 0.35, 0.18, b1 + 0.4, 0.18);
  for (const s of [-1, 1]) { k.glow(c, 2.6); const m = Math.floor((b1 - b0 - 0.5) / 0.42); for (let i = 0; i < m; i++) { const y = b0 + 0.3 + i * 0.42, q = (i % 3) * 0.16; k.box(x + s * 0.15, y, zc, 0.04, 0.16, 0.36 + q, 0.01); } k.glow(W, 3.5); for (const e of [-1, 1]) k.box(x + s * 0.14, b0 + 0.12, zc + e * 0.5, 0.05, b1 - b0 - 0.24, 0.045); }
  yield; k.at(x, b1 + 1.05, zc, () => emblem(k, v, c), Math.PI / 2, 0, 0, 1.25); yield;
  k.at(0, y0 + h + 0.95, z1 - 0.3, () => emblem(k, v, c), 0, 0, 0, 0.95);
  // Rope, for the queue there never is.
  k.mat(BRASS); for (const s of [-1, 1]) for (const z of [deep + 1.3, deep + 2.9]) k.at(s * 1.35, -0.3, z, () => k.lathe([[0.17, 0], [0.17, 0.32], [0.03, 0.36], [0.03, 1.2], [0.06, 1.24], [0, 1.3]], 8)); k.mat([0.35, 0.03, 0.04], K.leaf); for (const s of [-1, 1]) for (let i = 0; i < 5; i++) { const q = (j: number): P3 => [s * 1.35, 0.86 - 0.22 * Math.sin((j / 5) * Math.PI), deep + 1.3 + (1.6 * j) / 5]; k.rod(q(i), q(i + 1), 0.03, 5); }
}

/** The name in lights. One small canvas for each. */
export function nameplate(name: string, venue: Venue): { mesh: THREE.Mesh; dispose(): void } {
  const c = document.createElement('canvas'); c.width = 768; c.height = 112; const g = c.getContext('2d')!, l = VENUES[venue].light, css = `rgb(${l.map((v) => Math.round(255 * Math.pow(v, 0.45))).join(',')})`; g.fillStyle = '#0c0a0d'; g.fillRect(0, 0, 768, 112);
  let px = 78; g.textAlign = 'center'; g.textBaseline = 'middle'; do g.font = `700 ${px}px "Space Grotesk", "Segoe UI", system-ui, sans-serif`; while (g.measureText(name).width > 730 && (px -= 3) > 30);
  g.shadowColor = css; g.shadowBlur = 20; g.fillStyle = '#fff4de'; g.fillText(name, 384, 60); g.shadowBlur = 0; g.fillText(name, 384, 60);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4; const mat = new THREE.MeshBasicMaterial({ map: tex, color: new THREE.Color(1.5, 1.5, 1.5) }), geo = new THREE.PlaneGeometry(4.9, 0.72), mesh = new THREE.Mesh(geo, mat);
  return { mesh, dispose() { geo.dispose(); mat.dispose(); tex.dispose(); } };
}
/** A thin beam straight up, for finding the place at night from the other end of town. */
export class Beacon {
  readonly mesh: THREE.Mesh; private geo: THREE.CylinderGeometry; private mat: THREE.ShaderMaterial;
  constructor(c: readonly number[]) {
    this.geo = new THREE.CylinderGeometry(2.6, 0.5, 90, 14, 1, true); this.geo.translate(0, 45, 0);
    this.mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uC: { value: new THREE.Color(c[0], c[1], c[2]) }, uOn: { value: 0 } },
      vertexShader: '#include <common>\n#include <logdepthbuf_pars_vertex>\nvarying float vY; varying float vE; void main() { vY = clamp(position.y / 90.0, 0.0, 1.0); vec4 p = modelViewMatrix * vec4(position, 1.0); vec3 n = normalize(normalMatrix * vec3(normal.x, 0.0, normal.z)); vE = abs(dot(n, normalize(p.xyz))); gl_Position = projectionMatrix * p;\n#include <logdepthbuf_vertex>\n}',
      fragmentShader: '#include <common>\n#include <logdepthbuf_pars_fragment>\nuniform vec3 uC; uniform float uOn; varying float vY; varying float vE; void main() {\n#include <logdepthbuf_fragment>\nfloat a = vE * vE * (1.0 - vY) * (1.0 - vY) * smoothstep(0.0, 0.06, vY) * uOn; gl_FragColor = vec4(uC * a * 0.5, 1.0); }' });
    this.mesh = new THREE.Mesh(this.geo, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 6;
  }
  set on(k: number) { this.mat.uniforms.uOn!.value = k; this.mesh.visible = k > 0.01; }
  dispose() { this.geo.dispose(); this.mat.dispose(); }
}

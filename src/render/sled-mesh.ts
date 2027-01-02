import * as THREE from 'three';
import { BLACK, DARK, GOLD, GRAPHITE, NO_GLOW, SHADE, STEEL, Soup, WHITE, beam, cbox, lathe, pipe, rod, v3, type Glow, type Rgb } from './craft-kit';
import { patchLit, type LitUniforms } from './lit';

/**
 * A sea sled: two ducted screws, a battery, a windscreen the size of a tea tray and something to hold on to. Its middle is at the origin
 * and it goes towards -Z; the rider hangs on behind, hands at `GRIP`.
 */
export const GRIP = v3(0.27, 0.13, 0.62), MUZZLE = v3(0, -0.3, -1.15), LAMP = v3(0, 0.02, -1.22), SCREW = v3(0.6, -0.02, 0.5);
const LIT: Glow = [9, 8.4, 7.2, 1], DIAL: Glow = [0.03, 0.16, 0.15, 0], RED: Glow = [3, 0.15, 0.06, 0], GREEN: Glow = [0.1, 2.4, 0.5, 0];
export interface SledParts { body: THREE.BufferGeometry; screw: THREE.BufferGeometry; bolt: THREE.BufferGeometry }

/** An egg-shaped body out of rings: half width, half height, z. */
const hull = (rows: readonly (readonly [number, number, number, number])[], col: (i: number, a: number) => Rgb) => {
  const s = new Soup(), n = 28, ring = rows.map(([w, h, z, y]) => Array.from({ length: n }, (_, j) => { const a = (j / n) * 6.28318, c = Math.cos(a), q = Math.sin(a), e = 0.82; return v3(Math.sign(c) * Math.abs(c) ** e * w, y + Math.sign(q) * Math.abs(q) ** e * h, z); }));
  for (let i = 0; i < ring.length - 1; i++) for (let j = 0; j < n; j++) { const k = (j + 1) % n; s.quad(ring[i]![j]!, ring[i]![k]!, ring[i + 1]![k]!, ring[i + 1]![j]!, col(i, ((j + 0.5) / n) * 6.28318)); }
  return s;
};
export function sledParts(): SledParts {
  const s = new Soup();
  // Pale above, dark below, and a band of yellow so that it can be found again.
  s.add(hull([[0.02, 0.02, -1.2, 0], [0.2, 0.14, -1.17, 0], [0.31, 0.21, -1.02, 0], [0.37, 0.25, -0.75, 0], [0.385, 0.265, -0.4, 0], [0.375, 0.26, -0.3, 0], [0.36, 0.25, 0, 0], [0.31, 0.22, 0.3, 0.005], [0.22, 0.16, 0.5, 0.01], [0.02, 0.02, 0.54, 0.01]],
    (i, a) => { const y = Math.sin(a); return i === 4 ? BLACK : i < 1 ? BLACK : y < -0.25 ? GRAPHITE : i === 5 ? GOLD : y < 0.02 ? SHADE : WHITE; }));
  // Battery hatch and its catches, spine, keel with the thrower in it.
  s.add(cbox(0.3, 0.05, 0.42, 0.018, SHADE).at(0, 0.245, -0.1)); for (const x of [-1, 1]) s.add(cbox(0.05, 0.03, 0.07, 0.008, GOLD).at(x * 0.11, 0.272, 0.13));
  s.add(cbox(0.12, 0.13, 1.5, 0.03, GRAPHITE).at(0, -0.26, -0.2)); s.add(lathe([[0.045, -0.2], [0.05, 0], [0.05, 0.9], [0, 0.9]], 14, STEEL).at(0, -0.3, -0.92)); s.add(lathe([[0, 0], [0.032, 0]], 14, BLACK).at(0, -0.3, -1.115));
  // Two lamps under a brow.
  for (const x of [-1, 1]) {
    s.add(lathe([[0.085, 0], [0.1, 0.03], [0.1, 0.2], [0.05, 0.24], [0, 0.24]], 18, (i) => (i < 1 ? STEEL : DARK)).at(x * 0.17, 0.03, -1.21)); s.add(lathe([[0, 0], [0.08, 0]], 18, BLACK, () => LIT).at(x * 0.17, 0.03, -1.205));
  }
  // Ducts on stub wings, with vanes that somebody has bent back straight.
  for (const x of [-1, 1]) {
    const W = SCREW.x * x;
    s.add(cbox(0.34, 0.045, 0.3, 0.02, WHITE).at(x * 0.36, -0.01, 0.2)); s.add(cbox(0.05, 0.05, 0.31, 0.02, GOLD).at(x * 0.44, -0.01, 0.2));
    s.add(lathe([[0.2, 0.44], [0.235, 0.42], [0.255, 0.22], [0.245, 0.06], [0.22, 0.02], [0.2, 0.05], [0.19, 0.2], [0.2, 0.44]], 26, (i) => (i < 1 ? GOLD : i < 4 ? (i === 2 ? GRAPHITE : WHITE) : BLACK)).at(W, -0.02, 0.02));
    for (const a of [0.5, 2.6, 4.7]) s.add(cbox(0.2, 0.012, 0.09, 0.004, STEEL).at(0.1, 0, 0).at(W, -0.02, 0.36, 0, 0, a)); s.add(lathe([[0.02, -0.04], [0.05, 0.02], [0.05, 0.12], [0, 0.17]], 12, DARK).at(W, -0.02, 0.33));
    s.add(cbox(0.03, 0.03, 0.05, 0.008, BLACK, x < 0 ? RED : GREEN).at(W + x * 0.255, -0.02, 0.14));
    // What it stands on, on a deck; and a rail to be hoisted by.
    s.add(pipe([v3(x * 0.2, -0.2, -0.6), v3(x * 0.3, -0.4, -0.56), v3(x * 0.3, -0.42, 0.2), v3(x * 0.2, -0.2, 0.26)], 0.018, STEEL)); s.add(pipe([v3(x * 0.24, 0.2, -0.86), v3(x * 0.26, 0.29, -0.8), v3(x * 0.25, 0.29, -0.4), v3(x * 0.23, 0.2, -0.34)], 0.014, GOLD));
    // The part one holds.
    s.add(rod(v3(x * 0.16, 0.06, 0.4), v3(x * GRIP.x, GRIP.y, GRIP.z - 0.02), 0.018, STEEL)); s.add(rod(v3(x * GRIP.x, GRIP.y - 0.07, GRIP.z), v3(x * GRIP.x, GRIP.y + 0.08, GRIP.z - 0.03), 0.021, BLACK, 10)); s.add(rod(v3(x * GRIP.x, GRIP.y + 0.08, GRIP.z - 0.03), v3(x * GRIP.x, GRIP.y + 0.1, GRIP.z - 0.034), 0.018, GOLD, 8));
  }
  s.add(rod(v3(-GRIP.x, GRIP.y - 0.06, GRIP.z), v3(GRIP.x, GRIP.y - 0.06, GRIP.z), 0.014, STEEL));
  // Dials, tilted at whoever is reading them, and a tail fin.
  s.add(cbox(0.26, 0.02, 0.13, 0.008, BLACK).at(0, 0.235, 0.36, 0.55)); for (const [x, r] of [[-0.075, 0.04], [0.02, 0.028], [0.09, 0.028]] as const) s.add(lathe([[0, 0], [r, 0]], 16, BLACK, () => DIAL).at(0, 0, 0, 1.5708).at(x, 0.0115, 0).at(0, 0.235, 0.36, 0.55));
  s.add(beam([v3(0, 0.22, -0.74), v3(0, 0.3, -0.66), v3(0, 0.335, -0.58)], [v3(0, 0, 1), v3(0, 0, 1), v3(0, 0, 1)], 0.4, 0.012, GRAPHITE));
  const p = new Soup(); p.add(lathe([[0, -0.05], [0.035, -0.02], [0.045, 0.05], [0, 0.07]], 12, STEEL));
  for (let i = 0; i < 5; i++) p.add(cbox(0.135, 0.012, 0.07, 0.004, i ? DARK : GOLD).at(0.11, 0, 0, 0.62).at(0, 0, 0, 0, 0, (i / 5) * 6.28318));
  const b = new Soup(); b.add(rod(v3(0, 0, 0.75), v3(0, 0, 0), 0.011, STEEL, 8)); b.add(rod(v3(0, 0, 0.02), v3(0, 0, -0.14), 0.02, BLACK, 8, 0.002)); for (const a of [0, 2.09, 4.19]) b.add(cbox(0.008, 0.055, 0.1, 0.002, STEEL).at(0, 0.03, 0.03, -0.5).at(0, 0, 0, 0, 0, a)); b.add(cbox(0.035, 0.035, 0.05, 0.008, GOLD).at(0, 0, 0.72)); void NO_GLOW;
  return { body: s.build(1), screw: p.build(1), bolt: b.build(1) };
}
/** Painted metal that has been in salt water. `uOn` is the lamps. */
export function sledPaint(lit: LitUniforms, detail: THREE.Texture, on: THREE.IUniform<number>) {
  return patchLit(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.25, side: THREE.DoubleSide }), lit, {
    key: 'sea-sled', uniforms: { uDetail: { value: detail }, uOn: on },
    vertPars: 'attribute float aWear; attribute vec4 aGlow; varying float vWear; varying vec3 vGlow, vHull, vHN; uniform float uOn;', vertBegin: 'vWear = aWear; vGlow = aGlow.rgb * (aGlow.a > 0.5 ? 0.06 + uOn : 1.0); vHull = position; vHN = normal;',
    fragPars: 'varying float vWear; varying vec3 vGlow, vHull, vHN; uniform sampler2D uDetail; vec4 sl1, sl2;',
    color: `vec3 sw = pow(abs(normalize(vHN)), vec3(4.0)); sw /= sw.x + sw.y + sw.z;
      sl1 = texture2D(uDetail, vHull.zy * 1.3) * sw.x + texture2D(uDetail, vHull.xz * 1.3) * sw.y + texture2D(uDetail, vHull.xy * 1.3) * sw.z;
      sl2 = texture2D(uDetail, vHull.zy * 6.0) * sw.x + texture2D(uDetail, vHull.xz * 6.0) * sw.y + texture2D(uDetail, vHull.xy * 6.0) * sw.z;
      float chip = smoothstep(0.62, 0.7, sl1.r * 0.6 + sl2.g * 0.4 + vWear * 0.12), salt = smoothstep(0.45, 0.8, sl1.b) * 0.18;
      diffuseColor.rgb = mix(diffuseColor.rgb * (0.86 + 0.28 * sl2.r), vec3(0.2, 0.19, 0.18), chip * 0.8); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.42, 0.42, 0.38), salt * max(normalize(vHN).y, 0.0));`,
    rough: 'roughnessFactor = mix(0.34 + 0.3 * sl2.b, 0.5, 0.3);', emissive: 'totalEmissiveRadiance += vGlow;',
  });
}

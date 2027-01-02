import * as THREE from 'three';
import { globe } from '../ball';
import { TAU, type Rgb } from '../../core/math';
import { Rng } from '../../core/rng';
import { buildHull, shipSkin, type ShipClass } from '../hulls';
import { makeLit, type LitUniforms } from '../lit';
import { K, Kit, hullUniforms, type HullUniforms, type Livery, type Prof } from '../stationkit';
import type { World } from '../world';
import { HOOP, LAMP, LEGS, R } from '../../game/wilds/nova/plan';

/** What people have built round the old star: a hoop, towns on stilts that turn out to be ships, a lamp house on the longest leg, shields, and every boat that floats. Metres. */
type V3 = THREE.Vector3; type P = [number, number, number];
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const OLD: Livery = { style: 'patched', main: [0.4, 0.33, 0.25], alt: [0.2, 0.16, 0.13], trim: [0.6, 0.26, 0.05], dark: [0.05, 0.04, 0.04], steel: [0.28, 0.25, 0.23], light: [1, 0.74, 0.42], patch: 0.6 };
const IRON: Rgb = [0.13, 0.115, 0.11], COPPER: Rgb = [0.52, 0.22, 0.1], BRASS: Rgb = [0.5, 0.33, 0.12], CREAM: Rgb = [0.58, 0.5, 0.38], BRICK: Rgb = [0.38, 0.14, 0.08], SLATE: Rgb = [0.14, 0.15, 0.18], GREEN: Rgb = [0.1, 0.2, 0.07], GOLD: Rgb = [0.8, 0.52, 0.16], YELLOW: Rgb = [0.85, 0.5, 0.03], ORANGE: Rgb = [0.75, 0.2, 0.03];
const WARM: Rgb = [1, 0.66, 0.3];

/** Paint and plate in the light of a star that is right there, and not off at infinity: from its own direction and as strong as it is just here. */
export class Skin {
  readonly lit: LitUniforms = makeLit(); readonly u: HullUniforms; readonly mat: THREE.MeshStandardMaterial; readonly glow = { value: new THREE.Color() }; readonly star = { value: V() }; private size = { value: R };
  constructor(private world: World, private at: V3) {
    const u = (this.u = hullUniforms(world.tex.detail, OLD, null)), m = (this.mat = shipSkin(this.lit, u)), base = m.onBeforeCompile.bind(m); Object.assign(u, { uStarV: this.star, uStarE: this.glow, uStarR: this.size });
    m.onBeforeCompile = (s, r) => { base(s, r); s.fragmentShader = s.fragmentShader.replace('uniform vec3 uLight, uTrim, uShineE,', 'uniform vec3 uStarV, uStarE; uniform float uStarR; uniform vec3 uLight, uTrim, uShineE,').replace('E += uShineE * smoothstep(-0.45, 1.0, dot(normal, uShineV)) * gSky;', `{ vec3 sl = uStarV - vp; float sr = max(length(sl), 1.0), wide = min(uStarR / sr, 0.95); float rim = 1.0 - abs(dot(normal, normalize(vp))); E += uStarE * (0.05 + pow(wide, 1.25)) * smoothstep(-wide * 0.8, 1.0, dot(normal, sl / sr)) * gSky; E += (uStarE * vec3(1.0, 1.25, 1.7) * (0.14 + 0.24 * (0.5 + 0.5 * normal.y) + 0.5 * rim * rim * rim) + vec3(0.5, 0.6, 0.9)) * (0.25 + wide) * gSky; }`); if (!s.fragmentShader.includes('uStarR / sr')) throw new Error('the hull shader has moved its shine'); };
    m.customProgramCacheKey = () => 'nova-skin';
  }
  /** `glow`: what its light is just now, on something right up against it. */
  update(time: number, glow: THREE.Color, sun = 1) {
    const L = this.lit, w = this.world.lit; L.uPC.value.copy(w.uPC.value); L.uPR.value = w.uPR.value; L.uSunV.value.copy(w.uSunV.value); L.uSunE.value.copy(w.uSunE.value).multiplyScalar(0.45 * sun); L.uStarAmb.value.setRGB(0.05 + glow.r * 0.008, 0.045 + glow.g * 0.008, 0.05 + glow.b * 0.008).multiplyScalar(sun); L.uUpV.value.copy(w.uUpV.value); this.glow.value.copy(glow); this.u.uTime!.value = time % 3600;
    this.star.value.copy(this.at).sub(this.world.camPos).applyMatrix4(this.world.camera.matrixWorldInverse);
  }
  aim(o: THREE.Mesh) { o.onBeforeRender = (_r, _s, cam) => { this.star.value.copy(this.at).sub(this.world.camPos).applyMatrix4(cam.matrixWorldInverse); }; }
  dispose() { this.mat.dispose(); }
}
/** How many have to be drawn for the last that is wanted to be among them. */
const last = (on: Uint8Array) => on.lastIndexOf(1) + 1;
/** Several of one thing. Whatever is not wanted is put away with a size of nothing. */
export class Lot {
  readonly mesh: THREE.InstancedMesh; readonly inst: THREE.InstancedBufferAttribute; private m = new THREE.Matrix4(); private one = V(1, 1, 1); private on: Uint8Array;
  constructor(s: Skin, geo: THREE.BufferGeometry, readonly n: number, parent: THREE.Object3D) { this.on = new Uint8Array(n); this.inst = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); geo.setAttribute('aInst', this.inst); this.mesh = new THREE.InstancedMesh(geo, s.mat, n); this.mesh.frustumCulled = false; s.aim(this.mesh); parent.add(this.mesh); for (let i = 0; i < n; i++) { this.hide(i); this.look(i, 1, 1, (i * 0.37 + 0.11) % 1, 0); } }
  put(i: number, p: V3, q: THREE.Quaternion, s = 1) { this.on[i] = 1; if (this.mesh.count <= i) this.mesh.count = i + 1; this.mesh.setMatrixAt(i, this.m.compose(p, q, this.one.setScalar(s))); this.mesh.instanceMatrix.needsUpdate = true; }
  hide(i: number) { this.on[i] = 0; this.mesh.count = last(this.on); this.mesh.setMatrixAt(i, this.m.makeScale(1e-4, 1e-4, 1e-4).setPosition(0, 0, 0)); this.mesh.instanceMatrix.needsUpdate = true; }
  /** Engines, windows, a seed and damage. */
  look(i: number, engines: number, windows: number, seed: number, damage: number) { this.inst.setXYZW(i, engines, windows, seed, damage); this.inst.needsUpdate = true; }
  dispose() { this.mesh.removeFromParent(); this.mesh.dispose(); this.mesh.geometry.dispose(); }
}

/** A lattice for things there are dozens of: four chords and a zigzag up each side, a quarter of the work of a proper one. */
function girder(k: Kit, a: P, b: P, w: number, t: number, slim = false) {
  k.toward(a, b, (l) => { const n = Math.max(1, Math.round(l / (w * (slim ? 3 : 1.5)))), h = w / 2, c = [[-h, -h], [h, -h], [h, h], [-h, h]] as const; for (const [x, z] of c) k.rod([x, 0, z], [x, l, z], t * 0.62, slim ? 3 : 4); for (let i = 0; i < n; i++) for (let j = 0; j < 4; j++) { const f = (i + j) % 2, p = c[(j + f) % 4]!, q = c[(j + 1 - f) % 4]!; k.rod([p[0], (i / n) * l, p[1]], [q[0], ((i + 1) / n) * l, q[1]], t * 0.45, 3); } });
}
export const SEGS = 72;
/** One piece of the hoop: its middle at the origin, X out from the star, Z along. It wears its shields on the inside, and people have hung things on the outside. */
export function piece(slim = false): THREE.BufferGeometry {
  const k = new Kit(), L = (TAU * HOOP) / SEGS, r = new Rng(8), sag = (z: number) => HOOP - Math.sqrt(HOOP * HOOP - z * z);
  const n = 6; for (let i = 0; i < n; i++) { const z0 = -L / 2 + (L * i) / n + 6, z1 = -L / 2 + (L * (i + 1)) / n - 6, x0 = -26 - sag(z0), x1 = -26 - sag(z1);
    for (const s of [-1, 1]) { k.mat(i % 2 ? COPPER : BRASS, K.radiator, i + s); k.quad([x0, s > 0 ? 10 : -150, z0], [x1, s > 0 ? 10 : -150, z1], [x1, s > 0 ? 150 : -10, z1], [x0, s > 0 ? 150 : -10, z0]); k.mat(IRON, K.hull, i); k.quad([x1 + 9, s > 0 ? 10 : -150, z1], [x0 + 9, s > 0 ? 10 : -150, z0], [x0 + 9, s > 0 ? 150 : -10, z0], [x1 + 9, s > 0 ? 150 : -10, z1]); }
    const y = (z: number): P => [-sag(z), 0, z]; k.mat(IRON, K.metal); girder(k, y(z0 - 6), y(z1 + 6), 44, 5, slim); for (const s of [-1, 1]) { k.mat(IRON, K.metal).bar([x0 + 14, s * 150, z0 - 6], [x1 + 14, s * 150, z1 + 6], 12, 9); k.glow(WARM, 5).box(x0 + 20, s * 150 - 2, (z0 + z1) / 2, 5, 5, 14); k.mat(IRON, K.metal).rod([x0 + 12, s * 146, z0], [0 - sag(z0), 0, z0], 4, slim ? 3 : 5); } }
  // Sheds, tanks and somebody's washing.
  for (let i = 0; i < 9; i++) { const z = r.range(-L / 2 + 40, L / 2 - 40), y = r.range(-90, 90), s = r.range(14, 34); k.at(24 - sag(z), y, z, () => { if (i % 3) k.mat(i % 2 ? CREAM : BRICK, K.windows, i).box(0, 0, 0, s, s * r.range(0.6, 1.6), s * 1.4, 2); else k.mat(BRASS, K.metal, i).ball(0, 0, 0, s * 0.6, slim ? 5 : 8); }, 0, 0, -Math.PI / 2); }
  return k.build();
}

/** Houses on a deck, thickest in the middle: `Y` up, away from the star. */
function houses(k: Kit, r: Rng, wide: number, n: number, wall: readonly Rgb[], roof: readonly Rgb[]) {
  const had: [number, number, number][] = []; for (let i = 0; i < n * 3 && had.length < n; i++) {
    const a = r.range(0, TAU), d = wide * Math.sqrt(r.range(0.03, 0.9)), x = Math.cos(a) * d, z = Math.sin(a) * d, w = r.range(16, 30), l = r.range(16, 40), h = r.range(14, 30) + 60 * Math.max(0, 1 - d / wide) ** 2 * r.next(); if (had.some((q) => Math.hypot(q[0] - x, q[1] - z) < q[2] + Math.max(w, l) * 0.62)) continue; had.push([x, z, Math.max(w, l) * 0.62]);
    k.at(x, 0, z, () => { k.mat(wall[i % wall.length]!, K.windows, i).box(0, 0, 0, w, h, l, 0.6); const p = h + w * r.range(0.35, 0.75); k.mat(roof[i % roof.length]!, K.tile, i); k.quad([w / 2 + 1.6, h - 1, l / 2 + 1.6], [w / 2 + 1.6, h - 1, -l / 2 - 1.6], [0, p, -l / 2 - 1.6], [0, p, l / 2 + 1.6]); k.quad([-w / 2 - 1.6, h - 1, -l / 2 - 1.6], [-w / 2 - 1.6, h - 1, l / 2 + 1.6], [0, p, l / 2 + 1.6], [0, p, -l / 2 - 1.6]); k.mat(wall[i % wall.length]!, K.hull); k.tri([-w / 2, h, l / 2], [w / 2, h, l / 2], [0, p, l / 2]); k.tri([w / 2, h, -l / 2], [-w / 2, h, -l / 2], [0, p, -l / 2]);
      if (i % 2) k.mat(BRICK, K.hull).box(w * 0.24, h, l * 0.2, 3.4, w * 0.8, 3.4); if (i % 3 === 0) k.glow(WARM, 9).box(w / 2 + 1, 5, 0, 1.2, 2, 1.2); }, r.range(0, TAU));
  }
}
export const DECK = 330;
/** A town: deck on top, a copper bowl underneath to keep the heat off its feet, and round the edge the engines nobody has started for four hundred years. */
export function town(kind: number): THREE.BufferGeometry {
  const k = new Kit(), r = new Rng(41 + kind * 17), D = DECK, main = [CREAM, BRICK, SLATE][kind]!, n = 48;
  k.mat(main, K.hull, kind + 1).lathe([[0, -150, K.radiator, COPPER], [90, -146], [210, -112], [D - 40, -52, K.hull, IRON], [D + 8, -30, K.windows, main], [D + 12, -6, K.hazard, [0.5, 0.33, 0.05]], [D + 12, 0, K.metal, BRASS], [D + 4, 6], [D - 6, 6], [D - 8, 0, K.deck, [0.24, 0.2, 0.16]], [0, 0]], n, { crease: 0.4 });
  houses(k, r, D - 44, kind === 2 ? 74 : 62, [[CREAM, BRICK, [0.46, 0.36, 0.22]], [[0.5, 0.3, 0.2], CREAM, [0.36, 0.4, 0.38]], [SLATE, CREAM, [0.3, 0.16, 0.14]]][kind] as Rgb[], [[BRICK, SLATE], [COPPER, SLATE], [[0.1, 0.24, 0.24], BRICK]][kind] as Rgb[]);
  // Something tall in the middle, and each town thinks its own is the best.
  if (kind === 0) { k.mat(CREAM, K.windows, 3).lathe([[26, 0], [22, 90, K.metal, BRASS], [27, 94], [27, 100, K.hull, CREAM], [15, 106], [13, 150, K.metal, COPPER], [19, 153], [0, 196]], 20); for (const s of [0, 1, 2, 3]) k.at(0, 118, 0, () => k.glow([1, 0.9, 0.7], 5).box(0, 0, 14.6, 15, 15, 0.8, 0.3), (s * Math.PI) / 2); }
  else if (kind === 1) { for (let i = 0; i < 4; i++) { const a = i * 1.57 + 0.4, x = Math.cos(a) * 44, z = Math.sin(a) * 44, h = 130 + i * 26; k.at(x, 0, z, () => k.mat(BRICK, K.hull, i).lathe([[12, 0], [8, h - 8, K.hazard, CREAM], [9.6, h - 4], [9.6, h], [6, h], [6, h - 14]], 14)); } k.mat(COPPER, K.radiator).lathe([[60, 0], [60, 26], [50, 48], [0, 60]], 24); }
  else { k.mat(COPPER, K.metal, 5).lathe([[0, 40], [44, 42], [60, 70], [56, 112], [34, 138], [16, 144], [18, 150], [8, 160], [0, 163]], 28, { crease: 1 }); k.mat(COPPER, K.metal).rod([50, 100, 0], [104, 146, 0], 11, 12, 6); let p: P = [-52, 126, 0]; for (let i = 1; i <= 8; i++) { const a = (i / 8) * Math.PI, q: P = [-52 - 34 * Math.sin(a), 92 + 34 * Math.cos(a), 0]; k.rod(p, q, 6, 8); p = q; } for (let i = 0; i < 6; i++) { const a = i * TAU / 6; k.mat(IRON, K.metal).bar([Math.cos(a) * 40, 0, Math.sin(a) * 40], [Math.cos(a) * 30, 46, Math.sin(a) * 30], 5); } }
  // Trees, because they tried; lamps on strings, because they liked them.
  for (let i = 0; i < 46; i++) { const a = r.range(0, TAU), d = r.range(D - 38, D - 16), x = Math.cos(a) * d, z = Math.sin(a) * d, s = r.range(5, 9); k.mat([0.14, 0.08, 0.04], K.metal).rod([x, 0, z], [x, s, z], 0.9, 5); k.mat(i % 3 ? GREEN : [0.3, 0.17, 0.04], K.leaf, i).ball(x, s * 1.5, z, s * 0.8, 8); }
  for (let i = 0; i < 24; i++) { const a = (i / 24) * TAU, b = ((i + 1) / 24) * TAU; k.mat(IRON, K.metal).rod([Math.cos(a) * (D - 4), 6, Math.sin(a) * (D - 4)], [Math.cos(a) * (D - 4), 26, Math.sin(a) * (D - 4)], 1, 5); for (let j = 0; j < 5; j++) { const u = (j + 0.5) / 5, c = a + (b - a) * u, y = 26 - 9 * Math.sin(u * Math.PI); k.glow(j % 2 ? WARM : [1, 0.42, 0.22], 9).box(Math.cos(c) * (D - 4), y, Math.sin(c) * (D - 4), 2.6, 2.6, 2.6); } }
  // Engines, folded in under the rim.
  for (let i = 0; i < 8; i++) { const a = ((i + 0.5) / 8) * TAU; k.at(Math.cos(a) * (D - 6), -40, Math.sin(a) * (D - 6), () => { k.mat(IRON, K.hull, i).lathe([[0, 34], [22, 30], [30, 10], [30, -40, K.hazard, [0.5, 0.33, 0.05]], [30, -52, K.metal, BRASS], [22, -62], [34, -112], [30, -112], [18, -66]], 20); k.glow([1, 0.6, 0.3], 16, K.engine).lathe([[19, -76], [0, -76]], 16); }); }
  return k.build();
}
/** What a town stands on: six long legs, from the hoop at the origin up to its deck. */
export function legs(): THREE.BufferGeometry {
  const k = new Kit(); for (let i = 0; i < 6; i++) { const a = ((i + 0.5) / 6) * TAU, c = Math.cos(a), s = Math.sin(a); k.mat(IRON, K.metal); girder(k, [c * 30, 0, s * 90], [c * 250, LEGS - 70, s * 250], 17, 2.2); k.mat(BRASS, K.hazard).at(c * 250, LEGS - 74, s * 250, () => k.lathe([[0, 0], [20, 0], [24, 8], [24, 24], [14, 30], [0, 30]], 14)); }
  for (const u of [0.34, 0.68]) { const w = 30 + 220 * u, w2 = 90 + 160 * u; for (let i = 0; i < 6; i++) { const a = ((i + 0.5) / 6) * TAU, b = ((i + 1.5) / 6) * TAU; k.mat(BRASS, K.metal).rod([Math.cos(a) * w, u * (LEGS - 70), Math.sin(a) * w2], [Math.cos(b) * w, u * (LEGS - 70), Math.sin(b) * w2], 3, 6); } }
  k.mat(IRON, K.windows, 4).box(0, -20, 0, 90, 56, 210, 6); k.mat(IRON, K.metal); girder(k, [0, 20, 0], [0, LEGS - 140, 0], 13, 1.4); return k.build();
}
/** The longest leg of all, going down: X is along it, toward the star, from the hoop. The house is not part of it. */
export function longleg(): THREE.BufferGeometry { const k = new Kit(), L = HOOP - LAMP - 120; k.mat(IRON, K.metal); girder(k, [0, 0, 0], [0, L, 0], 46, 5); for (let i = 1; i < 9; i++) { k.mat(BRASS, K.metal).lathe([[40, (i * L) / 9 - 4], [46, (i * L) / 9], [40, (i * L) / 9 + 4], [36, (i * L) / 9], [40, (i * L) / 9 - 4]], 18); k.glow([1, 0.4, 0.2], 14).box(44, (i * L) / 9 - 3, 0, 6, 6, 6); } return k.build(); }
/** The lamp house. Y is up, away from the star; it hangs with its feet to the fire. */
export function lamphouse(): THREE.BufferGeometry {
  const k = new Kit(); k.mat(COPPER, K.radiator, 2).lathe([[0, -34], [38, -31], [66, -18], [74, -4, K.metal, BRASS], [74, 0], [70, 2, K.deck, [0.26, 0.21, 0.16]], [0, 2]], 40, { crease: 0.4 });
  k.mat(CREAM, K.hull, 1).lathe([[21, 2, K.windows, CREAM], [19, 26, K.hull, BRICK], [18, 40, K.windows, CREAM], [16.6, 66, K.metal, BRASS], [23, 70], [23, 73, K.deck, BRASS], [13, 73, K.glass, [0.1, 0.1, 0.1]], [13, 90, K.metal, COPPER], [17, 91], [12, 99], [3, 105], [2, 112], [0, 118]], 28, { crease: 0.4 }); k.glow([1, 0.82, 0.5], 26).lathe([[0, 76], [5, 77], [6, 82], [5, 87], [0, 88]], 14);
  k.at(34, 2, 16, () => { k.mat(BRICK, K.windows, 6).box(0, 0, 0, 24, 15, 18, 0.5); k.mat(SLATE, K.tile); k.quad([-13, 14, 10], [13, 14, 10], [13, 23, 0], [-13, 23, 0]); k.quad([13, 14, -10], [-13, 14, -10], [-13, 23, 0], [13, 23, 0]); k.mat(BRICK, K.hull).box(7, 15, 0, 3, 13, 3); });
  // Two chairs, side by side, turned to the fire. And tomatoes.
  for (const s of [-1, 1]) k.at(-56, 2, s * 3.2, () => { k.mat([0.3, 0.13, 0.05], K.metal).box(0, 1.4, 0, 3, 0.5, 3); k.box(1.4, 1.6, 0, 0.5, 4, 3); for (const x of [-1.2, 1.2]) for (const z of [-1.2, 1.2]) k.box(x, 0, z, 0.35, 1.5, 0.35); }, 0.05 * s); k.glow(WARM, 10).box(-55, 5, 0, 0.9, 1.2, 0.9);
  for (let i = 0; i < 7; i++) k.at(-6 + i * 6, 2, -50 + i * 0.8, () => { k.mat([0.2, 0.12, 0.07], K.hull).box(0, 0, 0, 4.4, 2, 3); k.mat(GREEN, K.leaf, i).ball(0, 4, 0, 2.6, 8); k.mat([0.6, 0.05, 0.02], K.paint).ball(1.6, 4.4, 1.6, 0.8, 6); });
  for (let i = 0; i < 30; i++) { const a = (i / 30) * TAU, b = ((i + 1) / 30) * TAU; k.mat(IRON, K.metal).rod([Math.cos(a) * 71, 2, Math.sin(a) * 71], [Math.cos(a) * 71, 7, Math.sin(a) * 71], 0.35, 4); k.rod([Math.cos(a) * 71, 7, Math.sin(a) * 71], [Math.cos(b) * 71, 7, Math.sin(b) * 71], 0.45, 4); }
  k.mat(IRON, K.metal).lathe([[0, 118], [9, 119], [12, 124], [9, 129], [0, 130]], 12); return k.build();
}
/** A round shield, one metre across the half of it: Y is to the star. */
export function shield(): THREE.BufferGeometry {
  const k = new Kit(); k.fine = 900; const n = 64; k.mat(GOLD, K.radiator, 3).lathe([[1, -0.075, K.metal, BRASS], [1.012, -0.05], [0.985, -0.03, K.radiator, GOLD], [0.7, 0.012, K.radiator, COPPER], [0.36, 0.04, K.radiator, GOLD], [0, 0.05]], n); k.mat(IRON, K.hull, 5).lathe([[0, 0.02], [0.4, 0.005], [0.97, -0.055], [1, -0.075]].map(([a, b]) => [a!, b!] as Prof), n);
  k.fine = 900; for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU, c = Math.cos(a), s = Math.sin(a); k.mat(IRON, K.metal); girder(k, [c * 0.97, -0.075, s * 0.97], [c * 0.09, -0.16, s * 0.09], 0.03, 0.004); k.glow(WARM, 8).box(c * 0.99, -0.09, s * 0.99, 0.01, 0.01, 0.01); }
  for (const w of [0.34, 0.66]) k.mat(IRON, K.metal).lathe([[w - 0.008, -0.1], [w + 0.008, -0.1], [w + 0.008, -0.085], [w - 0.008, -0.085], [w - 0.008, -0.1]], 40); k.mat(BRICK, K.windows, 3).lathe([[0, -0.21], [0.05, -0.21], [0.09, -0.19], [0.09, -0.13], [0, -0.13]], 20); return k.build();
}
/** A lifeboat: something round, orange, and full of people holding on. -Z is forward. */
export function pod(): THREE.BufferGeometry {
  const k = new Kit(); k.at(0, 0, 0, () => k.mat(ORANGE, K.hull, 1).lathe([[0, -11], [6, -10.4], [9.4, -7.4], [10.6, -3, K.hazard, CREAM], [10.6, -1, K.windows, ORANGE], [10.6, 4, K.hull, ORANGE], [9, 9], [5.4, 12, K.metal, IRON], [5.4, 13.4], [0, 14]], 26, { crease: 0.7 }), 0, -Math.PI / 2);
  k.mat(IRON, K.metal).at(0, 0, 11, () => k.lathe([[3, 0], [4.6, 3], [4, 3], [2.4, 0]], 14), 0, Math.PI / 2); k.glow([0.6, 0.8, 1], 16, K.engine).box(0, -1.6, 12.6, 3.4, 3.4, 0.6); k.glow([1, 0.9, 0.6], 26).box(0, 10, -1, 1.6, 1.6, 1.6); for (let i = 0; i < 6; i++) { const a = i * TAU / 6 + 0.5; k.mat(CREAM, K.metal).rod([Math.cos(a) * 10.8, Math.sin(a) * 10.8, -4], [Math.cos(a) * 10.8, Math.sin(a) * 10.8, 7], 0.5, 5); } return k.build();
}
/** Number nine. -Z is forward. */
export function bus(): THREE.BufferGeometry {
  const k = new Kit(), W = 13, L = 62, H = 19; k.mat(YELLOW, K.hull, 2).box(0, -H / 2, 0, W * 2, H, L, 4.5); k.mat([0.03, 0.03, 0.035], K.hull).box(0, -H / 2 + 3.4, 0, W * 2 + 0.6, 1.2, L - 9); k.box(0, H / 2 - 6.6 - 6, 0, W * 2 + 0.5, 0.9, L - 9);
  for (const s of [-1, 1]) for (let i = 0; i < 7; i++) { const z = -L / 2 + 10 + i * 7.2; k.glow([1, 0.84, 0.56], 2.6).box(s * (W + 0.15), -1.8, z, 0.5, 6.4, 5, 0.2); /* Whoever got the window seat. */ if ((i * 5 + (s > 0 ? 2 : 0)) % 7 !== 3) { k.mat([[0.1, 0.05, 0.03], [0.42, 0.25, 0.14], [0.2, 0.1, 0.05]][i % 3] as Rgb, K.paint).ball(s * (W + 0.35), 0.1, z + (i % 2 ? 0.7 : -0.6), 1.35, 8); k.mat([[0.1, 0.24, 0.5], [0.5, 0.08, 0.1], [0.08, 0.34, 0.16]][(i + 1) % 3] as Rgb, K.paint).box(s * (W + 0.3), -1.8, z + (i % 2 ? 0.7 : -0.6), 0.5, 1.5, 3); } }
  k.glow([1, 0.9, 0.72], 2.2).box(0, -1.6, -L / 2 - 0.2, W * 1.55, 7, 0.5, 0.2); for (const s of [-1, 1]) { k.glow([1, 0.95, 0.85], 26).box(s * 8.6, -6.4, -L / 2 - 0.5, 3, 3, 0.8); k.mat(IRON, K.hull, 3).at(s * 11, -4, L / 2 - 9, () => { k.lathe([[0, -10], [5, -9], [6.6, -5], [6.6, 8, K.metal, BRASS], [5.2, 10], [7, 17], [6, 17], [4.4, 11]], 18); k.glow([0.6, 0.8, 1], 16, K.engine).lathe([[4.8, 12], [0, 12]], 14); }, 0, Math.PI / 2); k.glow([1, 0.1, 0.05], 12).box(s * 8, H / 2 + 0.4, -L / 2 + 6, 2.4, 1.4, 2.4); }
  k.mat(CREAM, K.hull).box(0, H / 2, 6, 14, 2.4, 30, 1); k.mat(BRICK, K.paint).box(-6, H / 2 + 2, -4, 7, 4, 5, 0.6); k.mat(SLATE, K.paint).box(3, H / 2 + 2, 4, 6, 3.4, 8, 0.6); return k.build();
}
/** The sail: gold leaf on hoops. Y is to the star; one metre is half of it. */
export function sail(): THREE.BufferGeometry { const k = new Kit(); k.fine = 120; k.mat([0.95, 0.66, 0.24], K.metal, 3).lathe([[1, -0.12], [0.8, -0.05], [0.5, 0], [0.2, 0.03], [0, 0.035]], 48); k.mat([0.5, 0.3, 0.12], K.radiator).lathe([[0, 0.02], [0.2, 0.015], [0.5, -0.015], [0.8, -0.065], [1, -0.135]], 48); for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU, c = Math.cos(a), s = Math.sin(a); k.mat(IRON, K.metal).rod([0, -0.02, 0], [c, -0.13, s], 0.007, 5); k.glow([1, 0.8, 0.5], 20).box(c, -0.14, s, 0.02, 0.02, 0.02); } k.mat(BRASS, K.metal).lathe([[0.985, -0.14], [1.015, -0.14], [1.015, -0.11], [0.985, -0.11], [0.985, -0.14]], 48); return k.build(); }

/** The ferry: five hundred and sixty metres of old steamer with four funnels, the bow along -Z, and a door in each side big enough to fly a lifeboat in at. */
export function ferry(): THREE.BufferGeometry {
  const k = new Kit(), N = 22, H = 280, wide = (z: number) => { const u = z / H; return u < 0 ? 46 * Math.sqrt(Math.max(0, 1 - (-u) ** 2.3)) + 0.6 : 46 * (1 - 0.3 * u ** 4); }, side = (z: number, s: number): P[] => { const w = wide(z), sheer = 9 * (z / H) ** 2; return [[s * w, 16 + sheer, z], [s * w * 0.98, -2 + sheer * 0.5, z], [s * w * 0.86, -24, z], [s * w * 0.42, -42, z], [0, -46, z]]; };
  const q = (a: P, b: P, c: P, e: P) => { const n = V(b[0] - a[0], b[1] - a[1], b[2] - a[2]).cross(V(c[0] - a[0], c[1] - a[1], c[2] - a[2])), out = n.x * (a[0] + c[0]) + n.y * (a[1] + c[1] + 24) > 0; if (out) k.quad(a, b, c, e); else k.quad(e, c, b, a); };
  for (const s of [-1, 1]) for (let i = 0; i < N; i++) { const z0 = -H + (2 * H * i) / N, z1 = z0 + (2 * H) / N, a = side(z0, s), b = side(z1, s); for (let j = 0; j < 4; j++) { if (j === 0) k.mat(CREAM, K.windows, 3 + (i >> 2)); else k.mat(j === 1 ? SLATE : BRICK, K.hull, j); q(a[j]!, b[j]!, b[j + 1]!, a[j + 1]!); } k.mat([0.3, 0.2, 0.12], K.hull, 1); if (s > 0) k.quad([-wide(z0), 15 + 9 * (z0 / H) ** 2, z0], [-wide(z1), 15 + 9 * (z1 / H) ** 2, z1], [wide(z1), 15 + 9 * (z1 / H) ** 2, z1], [wide(z0), 15 + 9 * (z0 / H) ** 2, z0]); }
  { const a = side(H, 1), b = side(H, -1); k.mat(SLATE, K.hull, 2); for (let j = 0; j < 4; j++) k.quad(a[j]!, b[j]!, b[j + 1]!, a[j + 1]!); for (const x of [-22, 22]) k.at(x, -12, H + 4, () => { k.mat(IRON, K.metal).lathe([[9, -8], [14, 6]], 16); k.mat([0, 0, 0], K.engine).lathe([[13, 5], [0, 5]], 16); }, Math.PI / 2); }
  // Four decks of cabins, each shorter than the one under it, and everybody's washing.
  for (let j = 0; j < 4; j++) { const l = 400 - j * 52, w = 74 - j * 9, y = 21 + j * 13; k.mat(CREAM, K.windows, 5 + j).box(0, y, 12 - j * 6, w, 12, l, 2); k.mat([0.3, 0.2, 0.12], K.hull).box(0, y + 6.6, 12 - j * 6, w + 7, 1.2, l + 9, 0); for (const s of [-1, 1]) for (let i = 0; i < 9; i++) k.glow(WARM, 4).box(s * (w / 2 + 3), y + 5.2, 12 - j * 6 - l / 2 + ((i + 0.5) * l) / 9, 1.2, 1, 3); }
  k.mat(CREAM, K.windows, 12).box(0, 74, -118, 70, 10, 26, 2); k.mat([0.05, 0.05, 0.06], K.glass).box(0, 75, -131.5, 66, 5, 1, 0); for (let i = 0; i < 4; i++) k.at(0, 70, -62 + i * 54, () => { k.mat(ORANGE, K.hull, i).lathe([[12, 0], [12, 44], [11.6, 44]], 20); k.mat([0.06, 0.05, 0.05], K.hull).lathe([[12.6, 44], [12.6, 58], [10, 58], [10, 46], [0, 46]], 20); k.mat(CREAM, K.hull).lathe([[12.4, 30], [12.4, 36]], 20); }, -0.16);
  for (const s of [-1, 1]) { k.glow([0.5, 1, 0.65], 3.2).box(s * 45.6, -6, 30, 2.4, 1.6, 64); k.glow([0.5, 1, 0.65], 3.2).box(s * 42.6, -27, 30, 2.4, 1.6, 64); k.glow(WARM, 2.2).box(s * 41.5, -16, 30, 7, 18, 58); for (let i = 0; i < 12; i++) k.mat(CREAM, K.hull).at(s * 41, 30, -130 + i * 26, () => k.mat(i % 2 ? CREAM : ORANGE, K.hull).ball(0, 0, 0, 4.4, 8)); }
  for (const z of [-205, 205]) { k.mat(IRON, K.metal).rod([0, 15, z], [0, 104, z], 1.6, 6); k.glow(WARM, 6).ball(0, 105, z, 2.6, 8); }
  return k.build();
}

/** Ready-made hulls for the rest of them. */
export const FLEET: readonly [ShipClass, number, number][] = [['shuttle', 0, 1.5], ['courier', 2, 1.4], ['hauler', 1, 1.2], ['barge', 3, 1.6]];
export const fleetHull = (i: number, hi: boolean) => { const [c, f] = FLEET[i]!; return buildHull(c, f, 0, hi).geo.build(); };

// ---------------------------------------------------------------- moons, and the great balls of dust
const ROCK_V = /* glsl */ `
attribute vec4 aSeed; varying vec3 vN, vL, vP, vC, vV; varying vec4 vS; uniform highp sampler3D uVol; uniform vec3 uHome;
#include <common>
#include <logdepthbuf_pars_vertex>
void main() {
  vec3 n = normalize(position); vS = aSeed; float lump = (textureLod(uVol, n * 0.27 + aSeed.xyz, 0.0).b - 0.5) * mix(0.42, 0.16, aSeed.w) + (textureLod(uVol, n * 0.8 + aSeed.zxy, 0.0).a - 0.5) * 0.14; vec3 p = n * (1.0 + lump);
  vL = n; mat3 m = mat3(instanceMatrix); vN = normalize(m * n); vec4 q = instanceMatrix * vec4(p, 1.0); vC = q.xyz; vec4 v = modelViewMatrix * q; vP = v.xyz; vV = normalMatrix * vN; gl_Position = projectionMatrix * v;
  #include <logdepthbuf_vertex>
}`;
const ROCK_F = /* glsl */ `
precision highp sampler3D;
uniform sampler3D uVol, uCell; uniform vec3 uLit, uSunE, uSunD; uniform float uTime, uBlow; varying vec3 vN, vL, vP, vC, vV; varying vec4 vS;
#include <common>
#include <logdepthbuf_pars_fragment>
void main() {
  #include <logdepthbuf_fragment>
  vec3 p = vL + vS.xyz * 3.0; vec2 A = texture(uCell, p * 0.2).rg, B = texture(uCell, p * 0.71).rg; float g = texture(uVol, p * 1.6).g, m = texture(uVol, p * 0.4).b, f = texture(uVol, p * 5.0).r;
  // Slopes, from how the light falls on it a little way along.
  vec3 l = normalize(-vC), n = normalize(vN); float e = 0.02, dust = vS.w; vec3 t = p + l * e; vec2 A2 = texture(uCell, t * 0.2).rg, B2 = texture(uCell, t * 0.71).rg; float g2 = texture(uVol, t * 1.6).g;
  float bowl = smoothstep(0.1, 0.34, A.x) - smoothstep(0.1, 0.34, A2.x) + 0.5 * (smoothstep(0.1, 0.34, B.x) - smoothstep(0.1, 0.34, B2.x)) + (g - g2) * 0.6;
  float d = dot(n, l), day = clamp(d + mix(0.05, 0.3, dust) + bowl * (1.0 - dust) * 2.2 + (g - g2) * dust * 3.0, 0.0, 1.0), r = max(length(vC), 1.0), near = pow(min(${R.toFixed(1)} / r, 0.95), 1.25);
  vec3 base = mix(vec3(0.17, 0.14, 0.13), vec3(0.3, 0.24, 0.2), m) * (0.6 + 0.8 * f); base = mix(base, mix(vec3(0.3, 0.13, 0.07), vec3(0.55, 0.38, 0.26), smoothstep(0.3, 0.7, g * 0.6 + m * 0.5)), dust);
  vec3 sunD = uSunD; float sun = clamp(dot(n, sunD), 0.0, 1.0), v = clamp(-dot(normalize(vP), normalize(vV)), 0.0, 1.0);
  vec3 col = base * (uLit * day * (0.05 + near) + uSunE * sun * 0.25) * 0.3183 + base * vec3(0.012, 0.012, 0.016);
  // A ball of dust with a great light coming up: dark belts and pale ones, and then it catches, along the cracks first and round the edge.
  if (dust > 0.5) {
    vec3 w = vec3(texture(uVol, p * 0.33).b, texture(uVol, p * 0.31 + 0.4).a, 0.0) - 0.5; float y = vL.y + w.x * 0.34, belt = texture(uVol, vec3(vS.x + w.y * 0.1, y * 1.15, vS.z)).b * 0.55 + texture(uVol, vec3(p.x * 0.3 + w.y * 0.5, y * 2.6, p.z * 0.3)).g * 0.5, k = smoothstep(0.34, 0.68, belt), fine = texture(uVol, vec3(p.x * 1.3, y * 7.0, p.z * 1.3) + w * 1.4).r;
    float a = 1.0 - abs(texture(uVol, p * 0.62 + w * 0.7).a * 2.0 - 1.0), b = 1.0 - abs(texture(uVol, p * 1.9 + w).b * 2.0 - 1.0), back = clamp(1.0 - v, 0.0, 1.0), face = smoothstep(-0.25, 0.9, d);
    col = mix(vec3(0.05, 0.016, 0.022), vec3(0.62, 0.24, 0.085), k) * (0.55 + 0.9 * fine) * (0.1 + 1.5 * face * uBlow) * (0.35 + 0.65 * v);
    col += uBlow * vec3(1.0, 0.36, 0.08) * (pow(a, 9.0) * 3.4 + pow(b, 12.0) * 1.5 * a) * face * (0.3 + 0.7 * v); col += uBlow * mix(vec3(1.0, 0.3, 0.1), vec3(1.0, 0.72, 0.45), back) * pow(back, 2.6) * 3.2 * smoothstep(-0.8, 0.35, d);
  }
  gl_FragColor = vec4(min(max(col, vec3(0.0)), vec3(30.0)), 1.0);
}`;
/** Round things that nobody built. They are lit by the star, whatever it is up to. */
export class Rocks {
  readonly mesh: THREE.InstancedMesh; readonly u: { uLit: { value: THREE.Color }; uBlow: { value: number }; uSunE: { value: THREE.Color }; uSunD: { value: V3 } }; private m = new THREE.Matrix4(); private seeds: THREE.InstancedBufferAttribute; private on: Uint8Array;
  constructor(private world: World, cells: THREE.Texture, readonly n: number, parent: THREE.Object3D, fine = 20) {
    this.on = new Uint8Array(n); const low = world.tier === 'least' || world.tier === 'low', g = globe(1, low ? fine >> 1 : fine); this.seeds = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); g.setAttribute('aSeed', this.seeds); this.u = { uLit: { value: new THREE.Color() }, uBlow: { value: 0 }, uSunE: { value: new THREE.Color() }, uSunD: { value: V(1, 0, 0) } };
    this.mesh = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({ uniforms: { ...this.u, uVol: { value: world.tex.volume }, uCell: { value: cells }, uTime: { value: 0 }, uHome: { value: V() } }, vertexShader: ROCK_V, fragmentShader: ROCK_F }), n); this.mesh.frustumCulled = false; parent.add(this.mesh); for (let i = 0; i < n; i++) this.hide(i);
  }
  seed(i: number, s: number, dust: boolean) { this.seeds.setXYZW(i, s, (s * 7.13) % 1, (s * 3.77) % 1, dust ? 1 : 0); this.seeds.needsUpdate = true; }
  put(i: number, p: V3, q: THREE.Quaternion, s: number) { this.on[i] = 1; if (this.mesh.count <= i) this.mesh.count = i + 1; this.mesh.setMatrixAt(i, this.m.compose(p, q, one.setScalar(s))); this.mesh.instanceMatrix.needsUpdate = true; }
  hide(i: number) { this.on[i] = 0; this.mesh.count = last(this.on); this.mesh.setMatrixAt(i, this.m.makeScale(1e-4, 1e-4, 1e-4)); this.mesh.instanceMatrix.needsUpdate = true; }
  /** `inv`: from system axes to the star's own. */
  update(glow: THREE.Color, inv: THREE.Quaternion) { this.u.uLit.value.copy(glow); this.u.uSunE.value.copy(this.world.nearest.lit.uSunE.value); this.u.uSunD.value.copy(this.world.nearest.sunDir).applyQuaternion(inv); }
  dispose() { this.mesh.removeFromParent(); this.mesh.dispose(); this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); }
}
const one = V();

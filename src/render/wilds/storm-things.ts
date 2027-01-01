import * as THREE from 'three';
import { TAU } from '../../core/math';
import { Rng } from '../../core/rng';
import { buildHull, shipSkin, type ShipClass } from '../hulls';
import { makeLit, patchLit, type LitUniforms } from '../lit';
import { Floating, K, Kit, hullUniforms, type HullUniforms, type Livery, type Prof } from '../stationkit';
import type { World } from '../world';

/** What is in there that somebody built: four old buoys, a dead convoy, the engine in the eye. And something nobody built. Metres. */
type V3 = THREE.Vector3; type Rgb = [number, number, number];
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const OLD: Livery = { style: 'patched', main: [0.34, 0.3, 0.25], alt: [0.16, 0.15, 0.14], trim: [0.5, 0.2, 0.05], dark: [0.04, 0.04, 0.045], steel: [0.25, 0.24, 0.23], light: [1, 0.78, 0.5], patch: 0.9 };
const IRON: Rgb = [0.12, 0.118, 0.125], BRASS: Rgb = [0.42, 0.27, 0.11], BONE: Rgb = [0.5, 0.47, 0.4], RUST: Rgb = [0.27, 0.12, 0.06], DARK: Rgb = [0.04, 0.04, 0.045];

/** Light where these things are: the sun as far as the cloud lets it, and the last flash. */
export class Gloom {
  readonly lit: LitUniforms = makeLit(); readonly u: HullUniforms; readonly skin: THREE.MeshStandardMaterial; private flashE = new THREE.Color(); private flashD = V(0, 1, 0);
  constructor(private world: World) { const u = this.u = hullUniforms(world.tex.detail, OLD, null); this.skin = shipSkin(this.lit, u); }
  /** `sun` 0 to 1; `glow` what comes from all round; `flash` from `dir`, system axes. */
  update(sun: number, glow: THREE.Color, flash: THREE.Color, dir: V3, time: number) {
    const L = this.lit, w = this.world.lit; L.uPC.value.copy(w.uPC.value); L.uPR.value = w.uPR.value; L.uSunV.value.copy(w.uSunV.value); L.uSunE.value.copy(w.uSunE.value).multiplyScalar(sun); L.uStarAmb.value.copy(glow); L.uUpV.value.copy(w.uUpV.value); this.flashE.copy(flash); this.flashD.copy(dir); this.u.uTime!.value = time % 3600;
  }
  aim(o: THREE.Mesh) { o.onBeforeRender = (_r, _s, cam) => { (this.u.uShineE!.value as THREE.Color).copy(this.flashE); (this.u.uShineV!.value as V3).copy(this.flashD).transformDirection(cam.matrixWorldInverse); }; }
  dispose() { this.skin.dispose(); }
}
/** Several of one thing. `inst`: engines, windows, seed, damage. */
export class Lot {
  readonly mesh: THREE.InstancedMesh; readonly inst: THREE.InstancedBufferAttribute; private m = new THREE.Matrix4(); private one = V(1, 1, 1);
  constructor(g: Gloom, geo: THREE.BufferGeometry, readonly n: number) { this.inst = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); geo.setAttribute('aInst', this.inst); this.mesh = new THREE.InstancedMesh(geo, g.skin, n); this.mesh.frustumCulled = false; g.aim(this.mesh); }
  put(i: number, p: V3, q: THREE.Quaternion, s = 1) { this.mesh.setMatrixAt(i, this.m.compose(p, q, this.one.setScalar(s))); this.mesh.instanceMatrix.needsUpdate = true; }
  look(i: number, engines: number, windows: number, seed: number, damage: number) { this.inst.setXYZW(i, engines, windows, seed, damage); this.inst.needsUpdate = true; }
  dispose() { this.mesh.removeFromParent(); this.mesh.dispose(); this.mesh.geometry.dispose(); }
}
const place = (world: World, at: V3) => { const f = new Floating(world, at); world.scene.add(f); return f; };

/** A weather buoy, stood up in the middle of the weather and left. The tip is `TIP` metres over its middle. */
export const TIP = 236;
export function buoy(): THREE.BufferGeometry {
  const k = new Kit(), r = new Rng(5);
  k.mat(BONE, K.hull, 1).lathe([[0, -96], [10, -94], [26, -70], [30, -58, K.hazard, [0.5, 0.36, 0.05]], [30, -50, K.hull, BONE], [31, -20, K.metal, IRON], [34, -18], [34, -10, K.windows, BONE], [32, 6, K.hull, BONE], [27, 14, K.metal, IRON], [12, 20], [0, 22]], 28);
  for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU, c = Math.cos(a), s = Math.sin(a); k.mat(IRON, K.metal).rod([c * 31, -48, s * 31], [c * 31, -22, s * 31], 1.1, 6); if (i % 3 === 0) { k.mat(i ? RUST : BONE, K.solar); k.at(c * 31, -34, s * 31, () => { k.truss([0, 0, 0], [0, 0, 62], 4, 0.7); k.mat(DARK, K.solar).box(0, -13, 40, 1.2, 26, 40, 0.3); }, Math.PI / 2 - a, 0, r.range(-0.3, 0.3)); } }
  k.mat(IRON, K.metal).truss([0, 20, 0], [0, 128, 0], 9, 1.1);
  for (const [y, R] of [[62, 22], [88, 17], [112, 12]] as const) { k.mat(BRASS, K.metal).lathe([[R - 2.4, y - 2], [R, y - 3], [R + 2.6, y], [R, y + 3], [R - 2.4, y + 2], [R - 2.4, y - 2]], 30); for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; k.mat(IRON, K.metal).rod([0, y - 6, 0], [Math.cos(a) * R, y, Math.sin(a) * R], 0.6, 5); } }
  k.mat(BONE, K.tile).lathe([[4, 126], [7, 129], [4.4, 132], [6.6, 135], [4, 138], [6, 141], [3.6, 144], [2.6, 150], [1.6, 200], [0.5, TIP], [0, TIP]], 14); k.mat(BRASS, K.metal).ball(0, 152, 0, 6, 16);
  k.mat(IRON, K.metal).rod([0, -96, 0], [0, -190, 0], 1.3, 6); k.mat(RUST, K.metal).lathe([[0, -214], [14, -208], [17, -196], [10, -186], [0, -184]], 18);
  return k.build();
}

/** The engine in the eye. Its arms are made one at a time, so that one can be broken. */
export const ARM = 1240, COIL = 420, HEART = 300;
export function works(): THREE.BufferGeometry {
  const k = new Kit(), n = 56, prof = (s: number): Prof[] => [[0, s * 330], [90, s * 330], [250, s * 372], [330, s * 440, K.metal, BRASS], [345, s * 470, K.hull, IRON], [300, s * 560, K.windows, IRON], [296, s * 640, K.hull, IRON], [215, s * 700, K.metal, RUST], [205, s * 830, K.hull, IRON], [150, s * 900, K.radiator, IRON], [148, s * 1180, K.metal, BRASS], [190, s * 1200], [186, s * 1240, K.hull, IRON], [90, s * 1330], [70, s * 1720, K.metal, BRASS], [26, s * 1760], [9, s * 2150], [0, s * 2150]];
  k.mat(IRON, K.hull, 3).lathe(prof(1), n); k.mat(IRON, K.hull, 4).lathe(prof(-1).reverse(), n);
  // The cage round the heart, and the big wheel.
  for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU, c = Math.cos(a), s = Math.sin(a); k.mat(i % 2 ? IRON : RUST, K.metal); let p: [number, number, number] = [c * 300, -420, s * 300]; for (let j = 1; j <= 8; j++) { const u = j / 8, w = 300 + 190 * Math.sin(u * Math.PI), q: [number, number, number] = [c * w, -420 + 840 * u, s * w]; k.bar(p, q, 26, 44); p = q; } }
  const ring = (R: number, w: number, h: number, y: number, kind: number, col: Rgb) => k.mat(col, kind, 6).lathe([[R - w, y - h], [R + w, y - h, K.metal, BRASS], [R + w + 14, y, K.metal, BRASS], [R + w, y + h, kind, col], [R - w, y + h, K.windows, IRON], [R - w, y - h]], 96, { crease: 0.4 });
  ring(820, 46, 62, 0, K.hull, IRON); ring(560, 18, 20, 210, K.metal, BRASS); ring(560, 18, 20, -210, K.metal, BRASS);
  for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU + 0.13, c = Math.cos(a), s = Math.sin(a); k.mat(IRON, K.metal).truss([c * 330, 440, s * 330], [c * 790, 30, s * 790], 30, 4.5); k.truss([c * 330, -440, s * 330], [c * 790, -30, s * 790], 30, 4.5); if (i % 3 === 0) k.mat(BONE, K.hull, i).at(c * 868, -50, s * 868, () => k.box(0, 0, 0, 90, 100, 70, 12), -a + Math.PI / 2); }
  return k.build();
}
/** One arm, lying along +X from the wheel, with its coil standing on the end. */
export function coil(): THREE.BufferGeometry {
  const k = new Kit(); k.mat(IRON, K.metal).truss([860, 0, 0], [ARM - 60, 0, 0], 74, 8, 96); k.mat(RUST, K.metal).rod([860, 0, 0], [ARM - 40, 0, 0], 13, 10);
  k.at(ARM, 0, 0, () => {
    k.mat(IRON, K.hull, 8).lathe([[0, -210], [40, -204], [86, -150], [96, -96, K.hazard, [0.5, 0.36, 0.05]], [96, -74, K.hull, IRON], [110, -60], [110, 40, K.metal, BRASS], [120, 52], [100, 70, K.metal, IRON], [44, 84]], 34);
    const P: Prof[] = []; for (let i = 0; i < 13; i++) { const y = 84 + i * 18, r = 62 - i * 1.6; P.push([40, y], [r, y + 4, K.metal, i % 2 ? BRASS : BONE], [r, y + 10], [40, y + 14]); } k.mat(BRASS, K.metal).lathe(P, 30); k.mat(BRASS, K.metal).lathe([[34, 318], [90, 330], [122, 356], [122, 372], [90, 398], [34, 410], [0, COIL - 6]], 36, { crease: 1.2 });
    for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + 0.4; k.mat(BONE, K.hull, i).at(Math.cos(a) * 116, -40, Math.sin(a) * 116, () => k.box(0, 0, 0, 40, 70, 30, 6), -a); }
  });
  return k.build();
}

/** Who was in the convoy: how big, whereabouts, and which way they have swung. The first is the one that calls. */
export interface Hulk { cls: ShipClass; at: V3; q: THREE.Quaternion; half: V3; radius: number; size: number }
export class Convoy {
  readonly ships: Hulk[] = []; private lots: { lot: Lot; of: number[] }[] = []; private group: Floating; private kits: [ShipClass, number[]][];
  constructor(private world: World, private g: Gloom, readonly at: V3, seed: number) {
    const r = new Rng(seed ^ 0x5a5a); this.group = place(world, at); const want: [ShipClass, number, number, number, number][] = [['freighter', 0, 0, 0, 5.2], ['barge', 1650, 260, -900, 4.6], ['hauler', -1500, -380, -1300, 5], ['freighter', 900, -520, 1700, 4.4], ['hauler', -2300, 300, 900, 4.6], ['barge', 2700, -200, 1100, 5], ['courier', -700, 520, 2300, 5]];
    for (const [cls, x, y, z, size] of want) { const h = buildHull(cls, 0); this.ships.push({ cls, at: V(x + r.range(-150, 150), y, z + r.range(-150, 150)), q: new THREE.Quaternion().setFromEuler(new THREE.Euler(r.range(-0.35, 0.35), r.range(-0.5, 0.5) + 0.6, this.ships.length ? r.range(-0.9, 0.9) : 0.16)), half: V(...h.half).multiplyScalar(size), radius: h.radius * size, size }); }
    this.kits = [...new Set(want.map((w) => w[0]))].map((c) => [c, want.flatMap((w, i) => (w[0] === c ? [i] : []))]);
  }
  /** One kind of hull at a time. True when they are all there. */
  build(): boolean { const n = this.kits.shift(); if (!n) return true; const [cls, of] = n, lot = new Lot(this.g, buildHull(cls, 0, 0, this.world.quality !== 'low').geo.build(), of.length); of.forEach((s, i) => { const h = this.ships[s]!; lot.put(i, h.at, h.q, h.size); lot.look(i, 0, 0, s * 0.137 + 0.05, s ? 0.9 : 0.55); }); this.group.add(lot.mesh); this.lots.push({ lot, of }); return !this.kits.length; }
  /** Engines and windows, 0 to 1. */
  wake(i: number, engines: number, windows: number) { for (const { lot, of } of this.lots) { const k = of.indexOf(i); if (k >= 0) lot.look(k, engines, windows, i * 0.137 + 0.05, i ? 0.9 : 0.55); } }
  /** Puts one somewhere else, convoy axes. */
  shift(i: number) { const h = this.ships[i]!; for (const { lot, of } of this.lots) { const k = of.indexOf(i); if (k >= 0) lot.put(k, h.at, h.q, h.size); } }
  private p = V(); private iq = new THREE.Quaternion();
  /** Metres from a hull, near enough. System space. */
  gap(p: V3): number { let g = this.p.copy(p).sub(this.at).length() - 4200; if (g > 600) return g; g = 1e9; for (const h of this.ships) { const q = this.p.copy(p).sub(this.at).sub(h.at); if (q.lengthSq() > (h.radius + 700) ** 2) { g = Math.min(g, q.length() - h.radius); continue; } q.applyQuaternion(this.iq.copy(h.q).invert()); const x = Math.abs(q.x) - h.half.x, y = Math.abs(q.y) - h.half.y, z = Math.abs(q.z) - h.half.z; g = Math.min(g, Math.hypot(Math.max(x, 0), Math.max(y, 0), Math.max(z, 0)) + Math.min(Math.max(x, y, z), 0)); } return g; }
  set seen(on: boolean) { this.group.visible = on; }
  dispose() { this.group.removeFromParent(); for (const { lot } of this.lots) lot.dispose(); }
}

/** It goes round and round in there. As wide as a town, and as thin as it can manage. */
export const SPAN_M = 3000;
export class Ray {
  readonly pos = V(); readonly quat = new THREE.Quaternion(); private group: Floating; private mesh: THREE.Mesh; private mat: THREE.MeshStandardMaterial; private u = { uFlap: { value: 0 }, uGlow: { value: 0 }, uTint: { value: new THREE.Color(0.4, 0.8, 1) }, uWave: { value: -1 } };
  constructor(world: World, lit: LitUniforms, tint: Rgb) {
    const P: number[] = [], S: number[] = [], I: number[] = [], W = 56, C = 34, N = 14; this.u.uTint.value.setRGB(...tint);
    // Across the wings, then nose to tail; the top and then the belly.
    for (const side of [1, -1]) { const at = P.length / 3; for (let j = 0; j <= C; j++) for (let i = -W; i <= W; i++) {
      const s = i / W, a = Math.abs(s), c = j / C, lead = -0.33 + 0.36 * a ** 1.35 - 0.05 * Math.exp(-((a - 0.09) ** 2) * 900), trail = 0.23 + 0.14 * a ** 2.2 - 0.1 * Math.sin(Math.min(a * 1.25, 1) * Math.PI) , z = lead + (trail - lead) * c, fat = 0.074 * Math.exp(-a * a * 26) + 0.02 * (1 - a) ** 1.3, h = fat * Math.sin(Math.PI * Math.min(1, c ** 0.62)) * (side > 0 ? 1 : 0.55);
      P.push(s * 0.5 * SPAN_M, h * side * SPAN_M, z * SPAN_M * 0.62); S.push(s, c, side); }
      for (let j = 0; j < C; j++) for (let i = 0; i < W * 2; i++) { const o = at + j * (W * 2 + 1) + i, k = o + W * 2 + 1; if (side > 0) I.push(o, k, o + 1, o + 1, k, k + 1); else I.push(o, o + 1, k, o + 1, k + 1, k); } }
    // A tail, and two horns to steer the soup in with.
    const tube = (path: (t: number) => V3, r: (t: number) => number, n: number, s0: number) => { const at = P.length / 3; for (let j = 0; j <= n; j++) { const p = path(j / n), w = r(j / n); for (let i = 0; i < N; i++) { const a = (i / N) * TAU; P.push(p.x + Math.cos(a) * w, p.y + Math.sin(a) * w, p.z); S.push(s0, 1 + j / n, 0); } } for (let j = 0; j < n; j++) for (let i = 0; i < N; i++) { const a = at + j * N + i, b = at + j * N + ((i + 1) % N); I.push(a, a + N, b, b, a + N, b + N); } };
    tube((t) => V(0, 12, 330 + t * 2500), (t) => 30 * (1 - t) ** 1.7 + 2.5, 44, 0); for (const s of [1, -1]) tube((t) => V(s * (150 + 40 * Math.sin(t * 2.4)), -20 - 90 * t * t, -560 - 330 * t), (t) => 34 * (1 - t * 0.75), 8, s * 0.09);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aS', new THREE.Float32BufferAttribute(S, 3)); g.setIndex(I); g.computeVertexNormals();
    this.mat = patchLit(new THREE.MeshStandardMaterial({ roughness: 0.55, side: THREE.DoubleSide }), lit, { key: 'storm-ray', uniforms: this.u, vertPars: 'attribute vec3 aS; varying vec3 vS; uniform float uFlap;',
      vertBegin: 'vS = aS; { float a = abs(aS.x), c = aS.y; if (c > 1.0 && aS.z == 0.0 && aS.x == 0.0) { float t = c - 1.0; transformed.y += sin(uFlap * 1.0 - t * 5.0) * 150.0 * t; transformed.x += sin(uFlap * 0.5 - t * 4.0) * 260.0 * t * t; } else { float up = sin(uFlap - a * 1.7 - c * 0.7); transformed.y += up * 560.0 * a * a + 160.0 * a * a * a; transformed.x *= 1.0 - 0.13 * a * abs(up); } }',
      fragPars: 'varying vec3 vS; uniform float uGlow, uFlap, uWave; uniform vec3 uTint; uniform float uTimeR;'.replace(' uniform float uTimeR;', ''),
      color: `float back = step(0.5, vS.z), tail = 1.0 - step(0.01, abs(vS.z)); vec2 hide = vec2(vS.x * 7.0, vS.y * 3.2);
        float mott = sin(hide.x * 3.1 + sin(hide.y * 4.3) * 1.7) * sin(hide.y * 5.7 + sin(hide.x * 2.3) * 1.9), fold = sin(sqrt(abs(vS.x)) * 44.0 - vS.y * vS.y * 10.0 + sin(vS.y * 9.0) * 0.4);
        diffuseColor.rgb = mix(vec3(0.34, 0.35, 0.4), mix(vec3(0.018, 0.026, 0.05), vec3(0.06, 0.09, 0.14), 0.5 + 0.5 * mott), max(back, tail)) * (0.82 + 0.18 * fold);`,
      emissive: `{ float a = abs(vS.x), run = 0.25 + 0.75 * pow(0.5 + 0.5 * sin(uFlap * 2.0 - a * 9.0 - vS.y * 3.0), 3.0), w = exp(-pow((a - uWave) * 7.0, 2.0));
        // Lights along the edges of it, and one string of them down each rib.
        float rib = abs(fract(sqrt(a) * 7.0 - vS.y * vS.y * 1.6) - 0.5) * 2.0, bead = pow(0.5 + 0.5 * cos(vS.y * 120.0), 4.0), vein = smoothstep(0.90, 0.99, rib) * (0.12 + bead) * smoothstep(1.02, 0.5, a) * smoothstep(0.12, 0.5, vS.y) * step(vS.y, 1.0);
        vein += exp(-pow((vS.y - 0.05 - a * 0.1) * 34.0, 2.0)) * 0.8 + smoothstep(0.965, 1.0, vS.y) * step(vS.y, 1.0) * 0.7; if (vS.z == 0.0) vein = pow(0.5 + 0.5 * cos(vS.y * 95.0), 24.0) * 1.3;
        totalEmissiveRadiance += uTint * (vein * (run * uGlow * 2.6 + w * 9.0 * step(0.0, uWave)) + w * step(0.0, uWave) * 0.35); }` });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.group = place(world, this.pos); this.group.add(this.mesh);
  }
  update(flap: number, glow: number, wave = -1) { this.u.uFlap.value = flap % (TAU * 100); this.u.uGlow.value = glow; this.u.uWave.value = wave; this.mesh.quaternion.copy(this.quat); }
  set seen(on: boolean) { this.group.visible = on; }
  dispose() { this.group.removeFromParent(); this.mesh.geometry.dispose(); this.mat.dispose(); }
}

import * as THREE from 'three';
import type { Rgb } from '../core/math';
import type { HullStyle } from '../universe/civ';
import { LAMPS, type LitUniforms } from './lit';
import { RoomDeck, type RoomHit } from './roomdeck';
import { K, Kit } from './stationkit';
import { thingMat } from './things';
import { LIVERY } from './uniforms';
import type { World } from './world';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), a = V();
/** Something in the way: middle, half sizes, top. Bars stop people and nothing else. */
interface Lump { x: number; z: number; hx: number; hz: number; b: number; t: number; bars?: boolean; door?: number }
/** Inside a precinct: a public room, a counter, what is behind it, and six cells down a passage. Metres; the way in is at +z. */
export const HALL = { x: 9, z0: -16, z1: 10, h: 3.5 } as const;
/** Each cell by its middle; the first is the player's. Its door is on the passage, at the same `z` a little off the middle. */
export const CELLS: readonly { x: number; z: number; s: 1 | -1 }[] = [-9.6, -5.2, -14].flatMap((z) => [{ x: -4.2, z, s: -1 as const }, { x: 4.2, z, s: 1 as const }]);
export const PASS = 1.5, DOOR_Z = 1.1;
export const SPOT = { cell: V(-4.6, 0, -9.6), bunk: V(-6.6, 0, -9.6), bars: V(-1.5, 0, -10.3), lock: V(-1.5, 0, -8.5), locker: V(7.7, 0, -0.6), desk: V(0, 0, 4.7), clerk: V(0, 0, 2.2), beat: [V(0, 0, -15), V(0, 0, -4.4), V(3, 0, 1), V(-5.5, 0, 0.6), V(6.6, 0, 6.2)] } as const;
export const NODES: { pos: THREE.Vector3; to: number[] }[] = [[0, 8, [1, 2, 3]], [-6.5, 6.5, [0, 2, 3]], [6.6, 6.6, [0, 1, 3, 4]], [0, 5.6, [0, 1, 2]], [6.6, 2.6, [2, 5, 6]], [2.6, 1, [4, 6, 7, 8]], [4, -1.4, [4, 5, 7]], [0, -1.6, [5, 6, 8, 9]], [-5.5, 0.8, [5, 7]], [0, -4.6, [7, 12]], [0, -9.6, [11, 12]], [0, -14.6, [10]], [0, -8.5, [9, 10, 13]], [-2.6, -8.5, [12]]].map(([x, z, to]) => ({ pos: V(x as number, 0, z as number), to: to as number[] }));
export const COVER = [[-4.9, 3.0, 0, 1, 1], [0.9, 2.9, 0, 1, 1], [-2.6, 2.9, 0, 1, 1], [1.2, -2.5, 0, -1, 0], [-1.2, -2.5, 0, -1, 0], [4.1, 0.4, 1, 0, 0], [-7.6, 8.1, 0, -1, 1], [7.6, 8.1, 0, -1, 1]].map(([x, z, ax, az, low]) => ({ pos: V(x, 0, z), away: V(ax, 0, az), low: !!low }));

const LAMP: [number, number, number, number][] = [[-4.5, 7, 10, 7], [4.5, 7, 10, 7], [0, 2.4, 9, 7], [-5.5, 0, 9, 6], [6.6, -0.8, 7, 5], [0, -5, 9, 5], [0, -9.6, 9, 5.5], [0, -14, 9, 5], [-4.6, -9.6, 6, 3]];
const LOOK: Record<HullStyle, { wall: Rgb; dado: Rgb; floor: Rgb; lamp: Rgb; kind: number }> = {
  brass: { wall: [0.5, 0.43, 0.32], dado: [0.13, 0.06, 0.03], floor: [0.2, 0.13, 0.08], lamp: [1, 0.78, 0.5], kind: K.tile }, clean: { wall: [0.62, 0.64, 0.64], dado: [0.12, 0.28, 0.31], floor: [0.3, 0.31, 0.31], lamp: [0.95, 0.97, 1], kind: K.tile },
  patched: { wall: [0.36, 0.3, 0.24], dado: [0.2, 0.08, 0.03], floor: [0.13, 0.12, 0.11], lamp: [1, 0.82, 0.55], kind: K.deck }, crystal: { wall: [0.36, 0.34, 0.46], dado: [0.1, 0.05, 0.18], floor: [0.12, 0.11, 0.16], lamp: [0.8, 0.8, 1], kind: K.tile },
  organic: { wall: [0.46, 0.42, 0.3], dado: [0.12, 0.075, 0.035], floor: [0.17, 0.12, 0.07], lamp: [1, 0.86, 0.62], kind: K.deck },
  iron: { wall: [0.34, 0.33, 0.32], dado: [0.2, 0.01, 0.012], floor: [0.07, 0.07, 0.072], lamp: [1, 0.84, 0.72], kind: K.tile },
};

class Lamps extends THREE.Object3D {
  constructor(private world: World, private rgb: Rgb) { super(); }
  override updateMatrixWorld(force?: boolean) {
    super.updateMatrixWorld(force);
    const L: LitUniforms = this.world.self, view = this.world.camera.matrixWorldInverse, c = this.rgb;
    LAMP.slice(0, LAMPS).forEach(([x, z, r, p], i) => { a.set(x, HALL.h - 0.35, z).applyMatrix4(this.matrixWorld).applyMatrix4(view); L.uLamp.value[i]!.set(a.x, a.y, a.z, r); L.uLampC.value[i]!.set(c[0] * p * 1.6, c[1] * p * 1.6, c[2] * p * 1.6); });
    L.uLampN.value = Math.min(LAMPS, LAMP.length);
  }
}

export class PrecinctDeck extends RoomDeck {
  readonly door = { pos: V(0, 0, 8.7), face: V(0, 0, -1) };
  private lumps: Lump[] = [];
  private gates: THREE.Mesh[] = [];
  /** How far each cell's door has swung, 0 to 1, and how far it should. */
  readonly open = new Float32Array(CELLS.length); readonly want = new Float32Array(CELLS.length);
  private trash: THREE.BufferGeometry[] = [];
  private lid: THREE.Mesh; lidOpen = 0;
  constructor(world: World, style: HullStyle, id: string, name: string, seed: number) {
    super(world, { id, name, seed }, 30);
    const k = new Kit(), S = LOOK[style], L = LIVERY[style], H = HALL.h, dim = (c: Rgb, q: number): Rgb => [c[0] * q, c[1] * q, c[2] * q], STEEL: Rgb = [0.09, 0.095, 0.105];
    this.glow.setRGB(0.1, 0.1, 0.105);
    const solid = (x: number, z: number, hx: number, hz: number, t: number = H, b = 0) => this.lumps.push({ x, z, hx, hz, b, t });
    const wall = (x: number, z: number, hx: number, hz: number) => {
      solid(x, z, hx, hz); k.mat(S.wall, K.wall).box(x, 1.05, z, hx * 2, H - 1.05, hz * 2); k.mat(S.dado, style === 'clean' || style === 'crystal' ? K.tile : K.wall).box(x, 0, z, hx * 2 + 0.03, 1.02, hz * 2 + 0.03); k.mat(L.trim, K.metal).box(x, 1.02, z, hx * 2 + 0.05, 0.05, hz * 2 + 0.05);
    };
    const mid = (HALL.z0 + HALL.z1) / 2, len = HALL.z1 - HALL.z0;
    k.mat(S.floor, S.kind).box(0, -0.2, mid, HALL.x * 2 + 1, 0.2, len + 1); k.mat(dim(S.wall, 0.8), K.wall).box(0, H, mid, HALL.x * 2 + 1, 0.2, len + 1);
    // Outside walls, with the way in.
    for (const s of [-1, 1]) wall(s * (HALL.x + 0.15), mid, 0.15, len / 2);
    wall(0, HALL.z0 - 0.15, HALL.x, 0.15); for (const s of [-1, 1]) wall(s * 5.15, HALL.z1 + 0.15 - 0.6, 3.85, 0.15); solid(0, HALL.z1 - 0.1, 1.4, 0.15);
    for (const s of [-1, 1]) { k.mat(dim(L.cloth, 1.5), K.paint).box(s * 0.65, 0, HALL.z1 - 0.15, 1.24, 2.5, 0.1, 0.02); k.glow(S.lamp, 1.2).box(s * 0.65, 1.5, HALL.z1 - 0.21, 0.7, 0.7, 0.02); k.mat(L.trim, K.metal).box(s * 0.16, 1, HALL.z1 - 0.24, 0.05, 0.4, 0.05); }
    k.mat(S.wall, K.wall).box(0, 2.5, HALL.z1 - 0.15, 2.6, H - 2.5, 0.12);
    // The counter, with a flap at one end that nobody ever puts down.
    solid(-1.8, 3.6, 7.2, 0.35, 1.12); k.mat(S.dado, K.wall).box(-1.8, 0, 3.6, 14.3, 1.02, 0.6); k.mat(dim(S.dado, 1.7), K.deck).box(-1.8, 1.02, 3.6, 14.5, 0.09, 0.85, 0.02); k.mat(L.trim, K.metal).box(-1.8, 0.12, 3.93, 14.3, 0.05, 0.05);
    for (const x of [-6.2, -2.6, 2.4]) { k.glow([0.35, 0.65, 1], 1.4, K.screen).box(x, 1.24, 3.42, 0.5, 0.32, 0.03); k.mat(STEEL).box(x, 1.11, 3.4, 0.2, 0.14, 0.14); k.mat([0.55, 0.52, 0.42], K.paint).box(x + 0.6, 1.11, 3.6, 0.3, 0.05, 0.4); }
    k.mat(L.trim, K.metal).box(0.8, 1.11, 3.85, 0.13, 0.07, 0.13, 0.02);
    // The public side: benches, a board of notices with nothing funny on it, colours on the wall.
    for (const s of [-1, 1]) { solid(s * 7.6, 8.7, 1.1, 0.28, 0.46); k.mat(S.dado, K.deck).box(s * 7.6, 0.38, 8.7, 2.2, 0.08, 0.52, 0.02); k.mat(STEEL); for (const e of [-0.9, 0.9]) k.box(s * 7.6 + e, 0, 8.7, 0.07, 0.38, 0.44); }
    k.mat([0.16, 0.1, 0.05], K.paint).box(-8.94, 1.25, 6.4, 0.05, 1.3, 2.2); for (let i = 0; i < 8; i++) k.mat([0.58, 0.55, 0.46], K.paint).box(-8.9, 1.38 + (i % 2) * 0.58, 5.6 + (i >> 1) * 0.52, 0.02, 0.44, 0.34);
    for (const x of [-6.8, 6.8]) { k.mat(dim(L.cloth, 1.6), K.paint).box(x, 1.5, -2.72, 1.1, 1.7, 0.03); k.mat(L.trim, K.metal).box(x, 1.62, -2.7, 1.1, 0.12, 0.03); k.box(x, 3.18, -2.68, 1.3, 0.05, 0.05); }
    // Behind it: two desks, filing, and the wall the passage goes through.
    for (const s of [-1, 1]) { wall(s * 5.3, -3, 3.7, 0.13); }
    k.mat(S.wall, K.wall).box(0, 2.5, -3, 3.3, H - 2.5, 0.26); for (const s of [-1, 1]) k.mat(STEEL).box(s * 1.6, 0, -3, 0.12, 2.5, 0.34);
    for (const [x, z] of [[-5.8, -0.6], [-2.8, -0.9]] as const) { solid(x, z, 0.8, 0.42, 0.78); k.mat(dim(S.dado, 1.5), K.deck).box(x, 0.72, z, 1.6, 0.06, 0.84, 0.015); k.mat(STEEL).box(x - 0.6, 0, z, 0.36, 0.72, 0.7); k.box(x + 0.72, 0, z, 0.06, 0.72, 0.7); k.glow([0.35, 0.65, 1], 1.2, K.screen).box(x + 0.2, 0.86, z - 0.12, 0.46, 0.3, 0.03); k.mat(STEEL).box(x + 0.2, 0.78, z - 0.14, 0.12, 0.1, 0.1); }
    solid(-8.6, 0.2, 0.35, 1.6, 1.5); for (let i = 0; i < 4; i++) { k.mat(dim(STEEL, 1.8), K.hull).box(-8.6, 0, -1 + i * 0.8, 0.66, 1.5, 0.76, 0.01); k.mat(L.trim, K.metal); for (const y of [0.3, 0.8, 1.3]) k.box(-8.25, y, -1 + i * 0.8, 0.03, 0.03, 0.24); }
    // Where things are kept that belong to somebody else.
    wall(4.75, -1.75, 0.12, 1.12); solid(8.45, -0.6, 0.45, 1.9, 2.3);
    k.mat(dim(STEEL, 1.3), K.hull).box(8.6, 0, -0.6, 0.6, 2.3, 3.7, 0.02); k.mat(STEEL); for (const y of [0.1, 0.8, 1.5]) for (const z of [-1.72, 0.55]) k.box(8.28, y, z, 0.08, 0.05, 1.3);
    for (let i = 0; i < 9; i++) k.mat([[0.35, 0.24, 0.12], [0.2, 0.22, 0.25], [0.42, 0.4, 0.34]][i % 3] as Rgb, K.paint).box(8.24, 0.18 + (i % 3) * 0.7, -2.1 + Math.floor(i / 3) * 0.38 + (i > 5 ? 1.6 : 0), 0.24, 0.3, 0.3, 0.02);
    // Cells. Walls between, bars in front, a shelf to sleep on and a window too small to matter.
    for (const s of [-1, 1]) for (const z of [-7.4, -11.8]) wall(s * 5.25, z, 3.75, 0.13);
    CELLS.forEach(({ z, s }, i) => {
      const x = s * PASS, z0 = z - 2.1, z1 = z + 2.1, dz = z + DOOR_Z, bars = (u: number, v: number) => { const c = (u + v) / 2, h = (v - u) / 2; if (h < 0.05) return; this.lumps.push({ x, z: c, hx: 0.06, hz: h, b: 0, t: H, bars: true }); k.mat(STEEL).box(x, 0, c, 0.07, 0.07, h * 2); k.box(x, 2.3, c, 0.07, 0.07, h * 2); for (let q = u + 0.07; q < v; q += 0.145) k.rod([x, 0, q], [x, H, q], 0.017, 6); };
      bars(z0 - 0.1, dz - 0.5); bars(dz + 0.5, z1 + 0.1); k.mat(S.wall, K.wall).box(x, 2.55, dz, 0.1, H - 2.55, 1);
      this.lumps.push({ x, z: dz, hx: 0.06, hz: 0.5, b: 0, t: H, bars: true, door: i });
      const bx = s * 7.9; solid(bx, z, 0.95, 0.42 + 0.5, 0.48); k.mat(STEEL).box(bx, 0.3, z, 1.9, 0.06, 1.84); k.mat(dim(L.cloth, style === 'clean' ? 0.35 : 1.3), K.paint).box(bx, 0.36, z, 1.84, 0.12, 1.76, 0.04); k.mat([0.5, 0.49, 0.45], K.paint).box(s * 8.55, 0.48, z, 0.36, 0.09, 1.1, 0.03);
      k.glow([0.3, 0.42, 0.6], 1.6).box(s * 8.98, 2.35, z, 0.04, 0.42, 0.9); k.mat(STEEL); for (let q = -2; q < 3; q++) k.box(s * 8.94, 2.33, z + q * 0.2, 0.04, 0.46, 0.03);
      k.mat([0.5, 0.5, 0.48], K.tile).box(s * 5.4, 0, z1 - 0.38, 0.42, 0.42, 0.46, 0.04); solid(s * 5.4, z1 - 0.38, 0.22, 0.24, 0.42);
    });
    for (const [x, z] of LAMP) { k.glow(S.lamp, 5).box(x, H - 0.06, z, 1.1, 0.04, 0.22); k.mat(STEEL).box(x, H - 0.03, z, 1.24, 0.05, 0.34); }
    const mat = thingMat(world, world.self).mat, put = (g: THREE.BufferGeometry) => { const m = new THREE.Mesh(g, mat); m.castShadow = m.receiveShadow = false; this.trash.push(g); this.group.add(m); return m; };
    put(k.build());
    const gate = new Kit(); gate.mat(STEEL).box(0, 0.04, 0.5, 0.06, 0.07, 1); gate.box(0, 1.05, 0.5, 0.07, 0.16, 1); gate.box(0, 2.42, 0.5, 0.06, 0.07, 1); for (let q = 0.05; q < 1; q += 0.15) gate.rod([0, 0.05, q], [0, 2.45, q], 0.017, 6); gate.mat(L.trim, K.metal).box(0, 1.0, 0.86, 0.13, 0.26, 0.16, 0.02);
    const gg = gate.build(); CELLS.forEach(({ z, s }) => { const m = put(gg); m.position.set(s * PASS, 0, z + DOOR_Z - 0.5); this.gates.push(m); });
    const lid = new Kit(); lid.mat(dim(L.cloth, 1.5), K.hull).box(0, 0, 0.95, 0.05, 2.2, 1.88, 0.01); lid.mat(L.trim, K.metal).box(-0.05, 1, 1.72, 0.05, 0.3, 0.08); lid.glow([1, 0.35, 0.1], 2).box(-0.04, 1.4, 1.72, 0.03, 0.05, 0.05);
    this.lid = put(lid.build()); this.lid.position.set(8.1, 0.05, -2.5); this.lidOpen = 0;
    this.group.add(new Lamps(world, S.lamp));
  }
  get ready() { return true; }
  floor(x: number, y: number, z: number) { if (Math.abs(x) > HALL.x + 0.4 || z < HALL.z0 - 0.4 || z > HALL.z1 + 0.4) return null; let f = 0; for (const l of this.lumps) if (l.t < 1.6 && l.t <= y + 0.3 && Math.abs(x - l.x) < l.hx && Math.abs(z - l.z) < l.hz) f = Math.max(f, l.t); return f; }
  ceiling() { return HALL.h; }
  private shut(l: Lump) { return l.door === undefined || this.open[l.door]! < 0.6; }
  collide(p: THREE.Vector3, r: number) {
    for (let n = 0; n < 2; n++) for (const l of this.lumps) {
      if (p.y > l.t - 0.25 || !this.shut(l)) continue;
      const dx = p.x - l.x, dz = p.z - l.z, ox = l.hx + r - Math.abs(dx), oz = l.hz + r - Math.abs(dz);
      if (ox <= 0 || oz <= 0) continue;
      if (ox < oz) p.x += (Math.sign(dx) || 1) * ox; else p.z += (Math.sign(dz) || 1) * oz;
    }
    p.x = Math.max(-HALL.x + r, Math.min(HALL.x - r, p.x)); p.z = Math.max(HALL.z0 + r, Math.min(HALL.z1 - 0.25 - r, p.z));
  }
  ray(from: THREE.Vector3, dir: THREE.Vector3, max: number): RoomHit | null {
    let best = max, n: THREE.Vector3 | null = null;
    const slab = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) => {
      let t0 = 0, t1 = best, ax = -1, sg = 1; const o = [from.x, from.y, from.z], d = [dir.x, dir.y, dir.z], lo = [x0, y0, z0], hi = [x1, y1, z1];
      for (let i = 0; i < 3; i++) {
        if (Math.abs(d[i]!) < 1e-9) { if (o[i]! < lo[i]! || o[i]! > hi[i]!) return; continue; }
        let u = (lo[i]! - o[i]!) / d[i]!, v = (hi[i]! - o[i]!) / d[i]!, s = -1; if (u > v) { [u, v] = [v, u]; s = 1; }
        if (u > t0) { t0 = u; ax = i; sg = s; } t1 = Math.min(t1, v); if (t0 > t1) return;
      }
      if (ax < 0 || t0 >= best) return; best = t0; n = V(ax === 0 ? sg : 0, ax === 1 ? sg : 0, ax === 2 ? sg : 0);
    };
    for (const l of this.lumps) if (!l.bars) slab(l.x - l.hx, l.x + l.hx, l.b, l.t, l.z - l.hz, l.z + l.hz);
    slab(-20, 20, -1, 0, -30, 30); slab(-20, 20, HALL.h, HALL.h + 1, -30, 30);
    return n ? { d: best, normal: n } : null;
  }
  override update(dt: number, time: number, cam: THREE.Vector3) {
    super.update(dt, time, cam);
    CELLS.forEach(({ s }, i) => { this.open[i]! += (this.want[i]! - this.open[i]!) * Math.min(1, dt * 5); this.gates[i]!.rotation.y = s * this.open[i]! * 1.75; });
    this.lid.rotation.y += (-this.lidOpen * 1.9 - this.lid.rotation.y) * Math.min(1, dt * 4);
  }
  override dispose() { this.world.self.uLampN.value = 0; for (const g of this.trash) g.dispose(); super.dispose(); }
}

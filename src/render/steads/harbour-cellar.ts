import * as THREE from 'three';
import { damp, type Rgb } from '../../core/math';
import { Rng } from '../../core/rng';
import { CELLS, GATE, SEA_Y, airAt, floorAt, floorOf, outside, roofAt, type Cell } from '../../universe/harbourcellar';
import { Solids } from '../../universe/solids';
import { RoomDeck, type RoomHit } from '../roomdeck';
import { K, hullUniforms, livery, Signs } from '../stationkit';
import type { World } from '../world';
import { M, portMaterial } from './harbour-mat';
import { BRASS, CHALK, IRON, ROPE, PortKit, dull, type P3, type PortLook } from './harbour-kit';
import { dory } from './harbour-town';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const n1 = (x: number, y: number, z: number) => Math.sin(x * 1.7 + y * 2.3 + Math.sin(z * 1.9)) * 0.5 + Math.sin(z * 2.1 - y * 1.3 + Math.sin(x * 2.7)) * 0.5;
/** A lump of the hill, pushed in the same way for everybody who asks about the same spot, so that corners stay shut. `t` is how far up the wall it is. */
const lump = (c: Cell, x: number, y: number, z: number, t: number): P3 => { const k = c.kind === 'store' ? 0 : c.kind === 'dug' ? 0.07 : 0.34, q = (n1(x, y, z) * 0.5 + 0.5) * k, e = 1e-3, dx = x - c.x, dz = z - c.z; return [x - (Math.abs(dx) > c.hx - e ? Math.sign(dx) * q : 0), y - (t > c.h - e ? q : 0), z - (Math.abs(dz) > c.hz - e ? Math.sign(dz) * q : 0)]; };

/** The smugglers' cellar, as somewhere to walk about in. */
export class CellarDeck extends RoomDeck {
  readonly door: { pos: THREE.Vector3; face: THREE.Vector3 }; open: boolean; private lift = 0; private gate: THREE.Mesh; private bin: { dispose(): void }[] = []; private S = new Solids(); private u; private water: THREE.Mesh; private wheel: THREE.Mesh;
  constructor(world: World, look: PortLook, seed: number, sea: boolean, open: boolean, water: Rgb) {
    super(world, { id: `cellar${seed}`, name: 'Under the warehouse', seed }, 60); this.open = open; this.lift = open ? 1 : 0; this.door = sea ? { pos: V(2.5, -3.1, 34.6), face: V(0, 0, -1) } : { pos: V(3.4, 0, -2.2), face: V(-1, 0, 0.5).normalize() };
    const signs = new Signs(256, 128), u = (this.u = hullUniforms(world.tex.detail, livery(null), signs.tex)); (u.uDim!.value as THREE.Color).setScalar(0.5); const mat = portMaterial(world.self, u, { value: new THREE.Vector4(0, 0, 0, 0) }, { value: new THREE.Vector4() }, 0); this.bin.push(mat, signs);
    const r = new Rng(seed ^ 0xce11a), p = new PortKit(this.S, look, r), k = p.k;
    for (const c of CELLS) this.cell(p, c, look);
    const at = (x: number, z: number, fn: () => void, t = 0) => p.at({ x, y: floorAt(x, z, true) ?? 0, z, r: t }, fn);
    // The store: what came in, and has not gone out.
    at(4.1, -2.2, () => { k.mat(dull(look.wood, 1.3), M.board, 2); for (const e of [-0.28, 0.28]) k.rod([0, 0, e], [-0.35, 3, e], 0.04, 6); for (let i = 1; i < 9; i++) k.rod([-i * 0.04, i * 0.33, -0.28], [-i * 0.04, i * 0.33, 0.28], 0.025, 5); }); for (const [x, z, n] of [[-3.8, -2.8, 3], [-2.6, -2.9, 2], [-3.9, -1.5, 1], [3.9, 2.7, 2]] as const) { let y = 0; for (let i = 0; i < n; i++) { const h = r.range(0.65, 0.85); p.crate(x, y, z, 1, h, 1, r.range(-0.1, 0.1), i % 2 ? dull(look.paint[1], 0.5) : dull(look.wood, 1.3)); y += h; } } for (let i = 0; i < 3; i++) p.barrel(-1.2 + i * 0.75, 0, -3.1);
    at(0, 0, () => p.lantern(-0.6, 2.2, 0.4, { c: WARM, p: 15.6, r: 10, hang: 0.4 })); at(-6.6, 11.2, () => p.lantern(0.4, 2, 0.3, { c: WARM, p: 13, r: 8.125, hang: 0.3 })); at(0.6, 12, () => p.lantern(0.8, 1.6, 0, { c: WARM, p: 8.84, r: 7.5 })); at(-4.6, 20, () => p.lantern(0, 2, -0.9, { c: WARM, p: 18.2, r: 13.75 })); at(7.9, 22.6, () => p.lantern(0.4, 2.2, 0, { c: WARM, p: 18.2, r: 15 }));
    // A counter with a shutter in it, and a bell.
    at(-8.3, 11.2, () => { k.mat(dull(look.wood, 0.9), M.board, 3).box(0, 0, 0, 0.55, 1.05, 3.4); k.mat(dull(look.wood, 1.6), M.plank, 2).box(0, 1.05, 0, 0.75, 0.06, 3.5); k.mat(dull(look.wood, 0.7), M.board, 5).box(-0.95, 0, 0, 0.12, 2.6, 5); k.mat(look.paint[0], M.plank, 4).box(-0.86, 1.15, 0, 0.08, 1, 1.5); k.mat(BRASS).at(0.1, 1.11, 1.1, () => k.lathe([[0.1, 0], [0.09, 0.03], [0.05, 0.09], [0, 0.1]], 12)); k.mat(CHALK, K.leaf); for (let i = 0; i < 5; i++) k.box(-0.88, 1.5 - i * 0.13, 1.5, 0.02, 0.03, r.range(0.3, 0.6)); p.solid(0, 0, 0.35, 1.75, 0, 1.1); for (const z of [-2, 2.1]) p.crate(0.3, 0, z, 0.8, 0.7, 0.8, 0.1, dull(look.paint[2], 0.5)); });
    // The cave: a quay of sorts, a boat, and the thing that winds the gate up.
    at(-4.6, 22.2, () => { p.crate(0, 0, 0.9, 1.1, 0.8, 0.9, 0.2, dull(look.wood, 1.2)); p.barrel(0.1, 0, -0.5); p.rope(1.1, 0, -0.2); p.rope(1.2, 0, 1, 0.28); p.barrel(-0.6, 0, -1.1); }); k.at(4.6, SEA_Y - 0.28, 27, () => dory(k, look.paint[0], 1.9, 0.75), 0.25); p.line([4.3, SEA_Y + 0.5, 25.2], [5.2, -1.5, 24.4], 0.1); p.solid(4.6, 27, 0.7, 1.8, -3.2, -1.7, { turn: 0.25, top: true });
    at(8, 23.4, () => { k.mat(look.wood, M.board, 3); for (const e of [-0.5, 0.5]) k.box(0, 0, e, 0.5, 1.3, 0.14); k.mat(IRON); p.solid(0, 0, 0.3, 0.6, 0, 1.3); }); k.mat(ROPE, K.leaf); p.line([8, -0.6, 23.4], [GATE.x + 1.6, 1.2, 29.6], 0.15, 0.03, IRON); k.mat(look.wood, M.board, 2); for (const e of [-1, 1]) k.box(GATE.x + e * 1.9, -3.1, GATE.z - 0.5, 0.3, 4.2, 0.3); k.box(GATE.x, 0.95, GATE.z - 0.5, 4.2, 0.3, 0.34); for (let i = 0; i < 5; i++) { k.mat(CHALK, K.leaf).box(-5.9, -0.6 + i * 0.001, 21.4 + i * 0.13, 0.02, 0.3, 0.025); }
    const g = p.bake(); let out = g.next(); while (!out.done) out = g.next(); const geo = k.build(); geo.setAttribute('aTorn', new THREE.BufferAttribute(Float32Array.from({ length: k.nv * 4 }, (_, i) => (i % 4 === 3 ? 0.06 : 0)), 4)); this.add(new THREE.Mesh(geo, mat)); this.S.lids = [];
    const gk = new PortKit(new Solids(), look, r); gk.k.mat(IRON, K.metal, 2); for (let i = 0; i < 9; i++) gk.k.rod([-1.75 + i * 0.44, 0, 0], [-1.75 + i * 0.44, 3.9, 0], 0.05, 6); for (let i = 0; i < 5; i++) gk.k.box(0, 0.4 + i * 0.8, 0, 3.7, 0.09, 0.09); this.gate = new THREE.Mesh(gk.k.build(), mat); this.gate.position.set(GATE.x, -3.1, GATE.z - 0.5); this.add(this.gate);
    const wk = new PortKit(new Solids(), look, r); wk.k.mat(IRON, K.metal, 1).rod([0, 0, -0.55], [0, 0, 0.55], 0.09, 8); for (let i = 0; i < 4; i++) { const t = (i / 4) * 6.283; wk.k.rod([0, 0, 0.66], [Math.cos(t) * 0.5, Math.sin(t) * 0.5, 0.66], 0.03, 5); wk.k.rod([Math.cos(t) * 0.5, Math.sin(t) * 0.5, 0.6], [Math.cos(t) * 0.5, Math.sin(t) * 0.5, 0.85], 0.035, 5); } this.wheel = new THREE.Mesh(wk.k.build(), mat); this.wheel.position.set(8, -0.45, 23.4); this.add(this.wheel);
    const wg = new THREE.PlaneGeometry(12.4, 14, 24, 28).rotateX(-Math.PI / 2), wm = new THREE.ShaderMaterial({ uniforms: { uTime: u.uTime!, uC: { value: new THREE.Color(...water) } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, vertexShader: 'varying vec3 vL, vV; uniform float uTime; void main() { vL = position; vec3 p = position; p.y += 0.035 * sin(p.x * 1.3 + uTime) + 0.03 * sin(p.z * 1.7 - uTime * 1.3); vec4 v = modelViewMatrix * vec4(p, 1.0); vV = v.xyz; gl_Position = projectionMatrix * v; }', fragmentShader: 'varying vec3 vL, vV; uniform float uTime; uniform vec3 uC; void main() { float r = sin(vL.x * 5.0 + uTime * 1.1 + sin(vL.z * 3.0)) * sin(vL.z * 6.0 - uTime * 1.4 + sin(vL.x * 4.0)), f = pow(clamp(1.0 - abs(normalize(vV).y), 0.0, 1.0), 3.0), day = smoothstep(-1.0, 7.0, vL.z); gl_FragColor = vec4(uC * (0.05 + 0.9 * day * day) + vec3(1.0, 0.7, 0.4) * smoothstep(0.75, 0.98, r) * 0.05 * (1.0 - day) + uC * f * 0.12, 0.8); }' });
    this.water = new THREE.Mesh(wg, wm); this.water.position.set(2.5, SEA_Y, 30.6); this.group.add(this.water); this.bin.push(wg, wm);
  }
  private add(m: THREE.Mesh) { m.receiveShadow = false; this.group.add(m); this.bin.push(m.geometry); }
  /** The inside of one box, less whatever is open to the others. */
  private cell(p: PortKit, c: Cell, look: PortLook) {
    const k = p.k, rock = dull(look.stone, 0.75), face = (kd: number, col: Rgb) => k.mat(col, kd, 3), N = (q: number, s: number) => Math.max(1, Math.round(q / s)), st = c.kind === 'cave' ? 0.8 : 0.65, nx = N(c.hx * 2, st), nz = N(c.hz * 2, st), ny = N(c.h, st), X = (i: number) => c.x - c.hx + (i / nx) * c.hx * 2, Z = (j: number) => c.z - c.hz + (j / nz) * c.hz * 2, F = (z: number) => floorOf(c, z), first = (x: number, z: number) => CELLS.find((q) => Math.abs(x - q.x) < q.hx && Math.abs(z - q.z) < q.hz) === c;
    // Wound so that it is seen from within, whichever way round the corners come.
    const quad = (A: P3, B: P3, C: P3, D: P3, n: P3, uv: [number, number, number, number]) => { const ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2], vx = D[0] - A[0], vy = D[1] - A[1], vz = D[2] - A[2], d = (uy * vz - uz * vy) * n[0] + (uz * vx - ux * vz) * n[1] + (ux * vy - uy * vx) * n[2]; if (d > 0) k.quad(A, B, C, D, uv); else k.quad(B, A, D, C, [uv[2], uv[1], uv[0], uv[3]]); };
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) { const x0 = X(i), x1 = X(i + 1), z0 = Z(j), z1 = Z(j + 1), mx = (x0 + x1) / 2, mz = (z0 + z1) / 2; if (first(mx, mz)) { face(c.kind === 'store' ? M.cobble : M.block, c.kind === 'store' ? dull(look.stone, 0.9) : dull(rock, 0.8)); quad([x0, F(z1), z1], [x1, F(z1), z1], [x1, F(z0), z0], [x0, F(z0), z0], [0, 1, 0], [x0, -z1, x1, -z0]); }
      const y = F(mz) + c.h; if (!airAt(mx, y + 0.06, mz, c)) { if (c.kind === 'store') face(M.plank, dull(look.wood, 0.8)); else face(K.leaf, rock); const q = (x: number, z: number) => lump(c, x, F(z) + c.h, z, c.h); quad(q(x0, z0), q(x1, z0), q(x1, z1), q(x0, z1), [0, -1, 0], [x0, z0, x1, z1]); } }
    const side = (n: number, at: (i: number) => [number, number], nx2: number, nz2: number) => { for (let i = 0; i < n; i++) for (let j = 0; j < ny; j++) { const [ax, az] = at(i), [bx, bz] = at(i + 1), mx = (ax + bx) / 2, mz = (az + bz) / 2, t0 = (j / ny) * c.h, t1 = ((j + 1) / ny) * c.h, ym = F(mz) + (t0 + t1) / 2; if (c.out && mz > c.z + c.hz - 0.01) continue; if (airAt(mx - nx2 * 0.06, ym, mz - nz2 * 0.06, c)) continue; if (c.kind === 'store') face(M.brick, dull(blendC(look.stone), 0.9)); else face(c.kind === 'dug' && j % 3 === 0 ? M.block : K.leaf, dull(rock, 0.9 + 0.1 * (j % 2))); const q = (x: number, z: number, t: number) => lump(c, x, F(z) + t, z, t); quad(q(ax, az, t0), q(bx, bz, t0), q(bx, bz, t1), q(ax, az, t1), [nx2, 0, nz2], [ax + az, t0, bx + bz, t1]); } };
    side(nz, (i) => [c.x - c.hx, Z(i)], 1, 0); side(nz, (i) => [c.x + c.hx, Z(i)], -1, 0); side(nx, (i) => [X(i), c.z - c.hz], 0, 1); side(nx, (i) => [X(i), c.z + c.hz], 0, -1);
    if (c.kind === 'dug' && !c.out) { k.mat(dull(look.wood, 0.9), M.board, 4); const long = c.hz > c.hx; for (let t = -0.6; t < 0.7; t += 0.6) { const x = long ? c.x : c.x + t * c.hx, z = long ? c.z + t * c.hz : c.z, y = F(z); if (long) { if (outside(c.x - c.hx - 0.3, z, true) < 0 || outside(c.x + c.hx + 0.3, z, true) < 0) continue; for (const e of [-1, 1]) k.box(c.x + e * (c.hx - 0.1), y - 0.1, z, 0.18, c.h, 0.2); k.box(c.x, y + c.h - 0.3, z, c.hx * 2, 0.2, 0.24); } else { if (outside(x, c.z - c.hz - 0.3, true) < 0 || outside(x, c.z + c.hz + 0.3, true) < 0) continue; for (const e of [-1, 1]) k.box(x, y - 0.1, c.z + e * (c.hz - 0.1), 0.2, c.h, 0.18); k.box(x, y + c.h - 0.3, c.z, 0.24, 0.2, c.hz * 2); } } }
  }
  get ready() { return true; }
  floor(x: number, y: number, z: number) { const f = floorAt(x, z, this.open); return f === null ? null : Math.max(f, this.S.floor(x, y, z)); }
  ceiling(x: number, _y: number, z: number) { return roofAt(x, z); }
  collide(p: THREE.Vector3, r: number) {
    const to = this.S.shove(p.x, p.y, p.z, r); if (to) { p.x = to[0]; p.z = to[1]; }
    for (let k = 0; k < 3; k++) { const d = outside(p.x, p.z, this.open) + r; if (d <= 1e-3) return; const e = 0.03, gx = outside(p.x + e, p.z, this.open) - outside(p.x - e, p.z, this.open), gz = outside(p.x, p.z + e, this.open) - outside(p.x, p.z - e, this.open), l = Math.hypot(gx, gz); if (l < 1e-6) return; p.x -= (gx / l) * Math.min(d, 0.6); p.z -= (gz / l) * Math.min(d, 0.6); }
  }
  ray(o: THREE.Vector3, d: THREE.Vector3, max: number): RoomHit | null {
    for (let t = 0; t < max; t += 0.12) { const x = o.x + d.x * t, y = o.y + d.y * t, z = o.z + d.z * t, f = floorAt(x, z, this.open); if (f !== null && y > f && y < roofAt(x, z) && !this.S.inside(x, y, z)) continue; const s = Math.max(0, t - 0.12), n = f !== null && y <= f ? V(0, 1, 0) : f !== null && y >= roofAt(x, z) ? V(0, -1, 0) : V(outside(x - 0.03, z, this.open) - outside(x + 0.03, z, this.open), 0, outside(x, z - 0.03, this.open) - outside(x, z + 0.03, this.open)); if (n.lengthSq() < 1e-9) n.copy(d).negate(); return { d: s, normal: n.normalize() }; } return null;
  }
  override update(dt: number, time: number, cam: THREE.Vector3) { super.update(dt, time, cam); this.u.uTime!.value = time % 3600; const was = this.lift; this.lift += ((this.open ? 1 : 0) - this.lift) * damp(0.9, dt); this.gate.position.y = -3.1 + this.lift * 3.3; this.wheel.rotation.z += (this.lift - was) * 30; }
  override dispose() { super.dispose(); for (const b of this.bin) b.dispose(); }
}
const WARM: Rgb = [1, 0.62, 0.3], blendC = (c: Rgb): Rgb => [c[0] * 1.1 + 0.03, c[1] * 0.9, c[2] * 0.78];

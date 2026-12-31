import * as THREE from 'three';
import { Rng, hash32 } from '../core/rng';
import type { Rgb } from '../core/math';
import { FACTIONS } from '../universe/civ';
import type { CityLayout } from '../universe/citylayout';
import { cornerDir, type Corner } from '../universe/siegemap';
import { Solids, hides, type Hide } from '../universe/solids';
import type { ShipClass } from './hulls';
import { buildHull } from './hulls';
import type { PlanetBody } from './planet';
import { Seat } from './seat';
import { K, Kit, type Glints } from './stationkit';
import { lump, thingGeo, thingMat } from './things';
import type { World } from './world';

type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), a = V(), IDENT = new THREE.Matrix4();
const mul = (c: Rgb, k: number): Rgb => [c[0] * k, c[1] * k, c[2] * k];
const SACK: Rgb = [0.24, 0.19, 0.12], STEEL: Rgb = [0.12, 0.125, 0.13], DARK: Rgb = [0.03, 0.03, 0.034], WOOD: Rgb = [0.2, 0.12, 0.06];

/** What a street is blocked with. Along x, facing z, standing on nothing. Half length, half depth and height go with each. */
const BLOCKS: readonly { name: string; hx: number; hz: number; h: number; draw(k: Kit, r: Rng): void }[] = [
  { name: 'bags', hx: 2.3, hz: 0.42, h: 1.12, draw(k, r) {
    for (let y = 0; y < 5; y++) for (let i = 0, n = 7 - (y > 3 ? 1 : 0); i < n; i++) { const c = mul(SACK, r.range(0.75, 1.2)); k.mat(c, K.leaf, r.int(0, 99)).at((i - (n - 1) / 2 + (y & 1 ? 0.3 : -0.12)) * 0.64, 0.12 + y * 0.215, r.range(-0.04, 0.04), () => lump(k, 0.3, r.seed(), { sq: [1.15, 0.46, 0.95], rough: 0.07, sharp: 0.1, n: 7 }), r.range(-0.14, 0.14)); }
    for (let i = 0; i < 5; i++) k.mat(mul(SACK, r.range(0.7, 1.1)), K.leaf, i).at((i - 2) * 0.86, 0.13, r.chance(0.5) ? 0.44 : -0.44, () => lump(k, 0.29, r.seed(), { sq: [1.15, 0.5, 0.9], rough: 0.07, sharp: 0.1, n: 7 }), r.range(-0.4, 0.4));
  } },
  { name: 'plates', hx: 2.1, hz: 0.38, h: 1.3, draw(k, r) {
    for (const x of [-1.42, 0, 1.42]) { const lean = r.range(-0.06, 0.06); k.mat(mul(STEEL, r.range(0.7, 1.3)), K.hull, r.int(0, 99)).at(x, 0, 0, () => { k.box(0, 0.04, 0, 1.34, 1.22, 0.09, 0.012); k.mat([0.5, 0.33, 0.03], K.hazard).box(0, 0.9, 0.05, 1.3, 0.22, 0.012); }, lean, -0.1); }
    k.mat(DARK, K.metal); for (const x of [-1.9, -0.72, 0.72, 1.9]) { k.bar([x, 0.95, -0.06], [x, 0.03, -0.5], 0.07); k.box(x, 0, -0.42, 0.24, 0.05, 0.26); }
    k.rod([-2.1, 1.28, 0.1], [2.1, 1.26, 0.1], 0.035, 7); 
  } },
  { name: 'crates', hx: 1.9, hz: 0.55, h: 1.35, draw(k, r) {
    const box = (x: number, y: number, z: number, w: number, h: number, d: number, c: Rgb) => k.at(x, y, z, () => { k.mat(c, K.metal, r.int(0, 99)).box(0, 0, 0, w, h, d, 0.02); k.mat(mul(c, 0.45), K.metal); for (const q of [-1, 1]) { k.box(q * (w / 2 - 0.06), 0.02, 0, 0.07, h - 0.02, d + 0.03); } }, r.range(-0.07, 0.07));
    box(-1.2, 0, 0, 1.3, 0.72, 1, [0.13, 0.15, 0.09]); box(0.2, 0, 0.04, 1.35, 0.85, 1.02, WOOD); box(1.42, 0, -0.03, 0.95, 0.7, 0.95, [0.1, 0.13, 0.15]); box(-0.7, 0.72, 0, 1.1, 0.6, 0.85, WOOD); box(0.95, 0.78, 0, 1, 0.55, 0.8, [0.15, 0.09, 0.05]);
  } },
];
const blockGeo = (i: number, n: number) => thingGeo(`war:${i}:${n}`, (k) => { k.fine = 3; BLOCKS[i]!.draw(k, new Rng(hash32(i, n, 0xba6))); });
const poleGeo = () => thingGeo('war:pole', (k) => {
  k.mat(STEEL, K.metal).lathe([[0, 0], [0.5, 0], [0.52, 0.05], [0.44, 0.22], [0.12, 0.3], [0.075, 0.5], [0.06, 9.4], [0, 9.4]], 14); k.ball(0, 9.46, 0, 0.12, 12);
  for (let i = 0; i < 9; i++) { const t = (i / 9) * 6.283; k.mat(mul(SACK, 0.8 + (i % 3) * 0.16), K.leaf, i).at(Math.sin(t) * 0.86, 0.13, Math.cos(t) * 0.86, () => lump(k, 0.29, i * 77, { sq: [1.15, 0.5, 0.9], rough: 0.07, sharp: 0.1, n: 7 }), t); }
});
/** Metres of cloth, and how finely it is cut. */
const FW = 3.1, FH = 1.9, CU = 14, CV = 4;
/** A flag of its own, since each hangs differently: hull colour with a band of trim and the light of the house in the middle. */
function flagGeo(f: number): THREE.BufferGeometry {
  const F = FACTIONS[f]!, k = new Kit();
  k.fine = 2;
  for (const s of [1, -1]) for (let i = 0; i < CU; i++) for (let j = 0; j < CV; j++) {
    const x0 = (i / CU) * FW, x1 = ((i + 1) / CU) * FW, y0 = (j / CV) * FH, y1 = ((j + 1) / CV) * FH, band = j === 0 || j === CV - 1, mid = !band && i >= 5 && i <= 7;
    k.mat(mid ? mul(F.light, 0.8) : band ? mul(F.trim, 0.9) : mul(F.hull, 0.8), K.leaf, 7);
    const z = s * 0.006, q: [number, number, number][] = [[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]]; if (s > 0) k.quad(q[0]!, q[1]!, q[2]!, q[3]!); else k.quad(q[1]!, q[0]!, q[3]!, q[2]!);
  }
  return k.build();
}

/** One crossing that is being fought over: what is built across the streets that meet there, and whose flag is over it. Metres, z along the street toward the defenders. */
export class Crossing {
  readonly seat: Seat; readonly group = new THREE.Group(); readonly S = new Solids(); readonly hides: Hide[];
  private cloths = new Map<number, THREE.Mesh>(); private rest: Float32Array | null = null; private up = 0; private who = -1;
  constructor(private world: World, private body: PlanetBody, L: CityLayout, readonly c: Corner, along: V3, seed: number, half: number) {
    const dir = V(...cornerDir(L.N, c)), h = body.heightAt(dir), flat = new Seat(body, dir, h, 0).dirLocal(along, V());
    this.seat = new Seat(body, dir, h, Math.atan2(flat.x, flat.z));
    this.group.position.copy(this.seat.origin); this.group.quaternion.copy(this.seat.quat); body.group.add(this.group);
    const M = thingMat(world, body.lit).mat, r = new Rng(hash32(seed, c.x, c.y)), put = (g: THREE.BufferGeometry, x: number, z: number, t: number) => { const m = new THREE.Mesh(g, M); m.position.set(x, this.seat.ground(x, z) - 0.04, z); m.rotation.y = t; m.castShadow = m.receiveShadow = true; this.group.add(m); return m; };
    const free = (x: number, z: number) => { this.seat.global(x, 0, z, a).normalize(); return L.roof(a.x, a.y, a.z) === -Infinity; };
    const wall = (x: number, z: number, t: number) => {
      const i = r.weighted([[0, 4], [1, 2.5], [2, 2.5]] as const), B = BLOCKS[i]!, turn = t + r.range(-0.16, 0.16), cs = Math.cos(turn), sn = Math.sin(turn);
      if (![-1, 0, 1].every((k) => free(x + cs * B.hx * k, z - sn * B.hx * k))) return;
      put(blockGeo(i, r.int(0, 2)), x, z, turn); const y = this.seat.ground(x, z); this.S.box({ x, z, r: turn, hx: B.hx, hz: B.hz, y0: y - 0.3, y1: y + B.h, top: true });
    };
    // Across the street that matters, staggered so that people can run through; then a pair in each side street, and odds and ends on the corners.
    for (const s of [-1, 1]) {
      const k = r.chance(0.5) ? 1 : -1;
      wall(-k * half * 0.5, s * (half + 3), s > 0 ? 0 : Math.PI); wall(k * half * 0.55, s * (half + 8), s > 0 ? 0 : Math.PI); wall(-k * half * 0.4, s * (half + 17), s > 0 ? 0 : Math.PI);
      wall(s * (half + 5), k * half * 0.45, Math.PI / 2); wall(s * (half + 11), -k * half * 0.5, Math.PI / 2);
      wall(s * half * 0.45, s * k * half * 0.4, r.range(0, 3.1));
    }
    put(poleGeo(), 0, 0, 0); this.S.box({ x: 0, z: 0, r: 0, hx: 0.75, hz: 0.75, y0: -0.5, y1: 0.5 });
    this.hides = hides(this.S, 60, this.seat.ground);
  }
  get at() { return this.seat.origin; }
  /** Planet axes to metres across, up and along. */
  local(p: V3, out: V3) { return this.seat.local(p, out); }
  global(x: number, z: number, out: V3) { return this.seat.global(x, this.seat.ground(x, z), z, out); }

  /** `hold` from -1 to 1 as in universe/siege.ts, and the two sides' numbers. */
  update(dt: number, time: number, hold: number, holds: number, comes: number, wind: number) {
    const who = hold > 0 ? comes : holds, want = Math.min(1, Math.abs(hold));
    this.up += (want - this.up) * Math.min(1, dt * 3);
    if (who !== this.who) { this.who = who; for (const [f, m] of this.cloths) m.visible = f === who; }
    let m = this.cloths.get(who);
    if (!m) { m = new THREE.Mesh(flagGeo(who), thingMat(this.world, this.body.lit).mat); m.castShadow = true; m.frustumCulled = false; this.cloths.set(who, m); this.group.add(m); this.rest ??= new Float32Array(m.geometry.getAttribute('position').array); }
    m.position.set(0.06, 1.7 + 5.6 * this.up, 0); m.rotation.y = wind;
    const P = m.geometry.getAttribute('position') as THREE.BufferAttribute, R = this.rest!, A = P.array as Float32Array;
    for (let i = 0; i < R.length; i += 3) { const u = R[i]! / FW, w = Math.sin(u * 7 - time * 6.5 + R[i + 1]! * 0.9) * 0.2 * u + Math.sin(u * 13 - time * 9.4) * 0.05 * u; A[i] = R[i]! * (0.97 - 0.05 * u); A[i + 1] = R[i + 1]! - u * u * 0.28 + Math.sin(time * 3.1 + u * 4) * 0.05 * u; A[i + 2] = R[i + 2]! + w; }
    P.needsUpdate = true;
  }
  collide(p: V3, r: number) { this.seat.local(p, a); const to = this.S.shove(a.x, a.y, a.z, r); if (to) this.seat.global(to[0], a.y, to[1], p); }
  floor(p: V3) { this.seat.local(p, a); return this.S.floor(a.x, a.y, a.z) + this.seat.h; }
  blocked(p: V3) { this.seat.local(p, a); return this.S.inside(a.x, a.y, a.z); }
  dispose() { this.group.removeFromParent(); for (const m of this.cloths.values()) m.geometry.dispose(); }
}

/** Something overhead that belongs to one side: brings people, or makes a pass down the street. Planet axes. */
export class Flyer {
  readonly pos = V(); readonly fwd = V(0, 0, 1); t = 0; private mesh: THREE.Mesh; private h: ReturnType<typeof buildHull>; private m4 = new THREE.Matrix4(); private was = V(); private bank = 0;
  /** `path` gives a place for a time; `act` is told how long it has been. */
  constructor(world: World, body: PlanetBody, cls: ShipClass, side: number, readonly secs: number, private path: (t: number, out: V3, feet: number) => void, private act: (t: number, was: number) => void, private size = 1) {
    this.h = buildHull(cls, side, 1);
    this.mesh = new THREE.Mesh(thingGeo(`war:${cls}:${side}`, (k) => k.merge(this.h.geo, IDENT)), thingMat(world, body.lit).mat); this.mesh.castShadow = true; this.mesh.frustumCulled = false; this.mesh.scale.setScalar(size); body.group.add(this.mesh);
    this.path(0, this.pos, this.h.feet * size); this.path(0.1, this.was, this.h.feet * size); this.fwd.copy(this.was).sub(this.pos).normalize(); this.was.copy(this.pos);
  }
  get radius() { return this.h.radius * this.size; }
  /** False once it has gone. */
  update(dt: number): boolean {
    const t0 = this.t; this.t += dt; this.path(this.t, this.pos, this.h.feet * this.size);
    const up = a.copy(this.pos).normalize(), v = V().copy(this.pos).sub(this.was), speed = v.length() / Math.max(dt, 1e-3); this.was.copy(this.pos);
    if (speed > 6) { const was = this.fwd.clone(); this.fwd.lerp(v.normalize(), Math.min(1, dt * 3)).normalize(); const side = V().crossVectors(up, this.fwd); this.bank += (THREE.MathUtils.clamp(was.sub(this.fwd).dot(side) / Math.max(dt, 1e-3) * 0.5, -0.7, 0.7) - this.bank) * Math.min(1, dt * 2); }
    // Noses point down -z. Hanging in the air, they are level.
    const lvl = Math.min(1, speed / 25), f = V().copy(this.fwd).addScaledVector(up, -this.fwd.dot(up) * (1 - lvl)).normalize(), z = f.clone().negate(), x = V().crossVectors(up, z).normalize(), y = V().crossVectors(z, x);
    this.mesh.position.copy(this.pos); this.mesh.quaternion.setFromRotationMatrix(this.m4.makeBasis(x, y, z)); this.mesh.rotateZ(this.bank);
    this.act(this.t, t0); return this.t < this.secs;
  }
  glow(g: Glints, base: V3, k: number) { for (const [x, y, z, r] of this.h.engines) { const p = V(x, y, z).multiplyScalar(this.size).applyQuaternion(this.mesh.quaternion).add(this.pos).sub(base); g.add(p.x, p.y, p.z, r * 2.6 * this.size, 2.4 * k, 1.5 * k, 0.8 * k); } }
  dispose() { this.mesh.removeFromParent(); }
}

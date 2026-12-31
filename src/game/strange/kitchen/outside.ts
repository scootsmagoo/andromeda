import * as THREE from 'three';
import { smoothstep } from '../../../core/math';
import { Rng } from '../../../core/rng';
import type { Outside, StrangeCtx } from '../kit';
import { AT, PAL, kitchen, man } from './build';
import { Cat, HOLDS, catSkin } from './cat';
import { LAMPS, street } from './folk';
import { Beam, Blobs } from './glow';
import { Kit } from './kit3';
import { BULB, LampEye, Look } from './look';
import { Model } from './model';
import { SHEET, drawInk } from './pen';
import { Props } from './props';

type V3 = THREE.Vector3; const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), MID = V(0, 118, -10);
/** What the ship may not fly through: middles and half sizes, centimetres. In at the front and out by the window is allowed. */
export const WALLS: readonly (readonly [number, number, number, number, number, number])[] = [
  [0, -10, -4, 212, 10, 178], [0, 258, -62, 212, 9, 122], [-133, 125, -187, 79, 125, 8], [143, 125, -187, 69, 125, 8], [10, 52, -187, 68, 52, 8], [10, 227, -187, 68, 23, 8], [-217, 125, -10, 8, 125, 172], [217, 125, -90, 8, 125, 92], [0, 73, 20, 111, 3, 56], [-39, 45, -148, 171, 45, 32], [171, 77, -147, 34, 77, 34], [0, 160, 20, 20, 12, 20], [-137, 148, -170, 68, 12, 12],
];
/** How far a point is from the nearest of them, less than 0 inside. */
export const clearOf = (x: number, y: number, z: number) => { let d = 1e9; for (const [a, b, c, w, h, l] of WALLS) { const u = Math.abs(x - a) - w, v = Math.abs(y - b) - h, q = Math.abs(z - c) - l; d = Math.min(d, Math.hypot(Math.max(u, 0), Math.max(v, 0), Math.max(q, 0)) + Math.min(Math.max(u, v, q), 0)); } return d; };

/** A kitchen torn out of a house, with the lamp on, going nowhere. */
export class Adrift implements Outside {
  readonly enter = 'Fly in and land on the window sill'; readonly door: { pos: V3; reach: number }; private root = new THREE.Group(); private air = new THREE.Group(); private S: number; private look: Look; private eye: LampEye; private beam: Beam; private blobs: Blobs; private bin: { dispose(): void }[] = []; private work: Generator<void, void> | null; private built = false; private cat: Cat | null = null; private rubble: Model[] = []; private spare: [Model, V3, V3, number][] = []; private t = 0; private turn = new THREE.Quaternion(); private back = new THREE.Quaternion(); private lit = 0;
  constructor(private c: StrangeCtx, private at: V3) {
    const s = (this.S = c.def.size / 250), keep = <T extends { dispose(): void }>(x: T): T => { this.bin.push(x); return x; };
    // The side that is missing towards whoever is coming, and a little askew.
    const d = V().copy(c.craft.pos).sub(at); if (d.lengthSq() < 1) d.set(0, 0, 1); d.normalize(); const yaw = Math.atan2(d.x, d.z) + 0.5; this.turn.setFromEuler(new THREE.Euler(0.1, yaw, -0.09, 'YXZ')); this.back.copy(this.turn).invert();
    for (const g of [this.root, this.air]) { g.quaternion.copy(this.turn); g.scale.setScalar(s); } this.root.visible = this.air.visible = false; c.world.scene.add(this.root); c.world.fx.add(this.air);
    this.door = { pos: V(0, 125, 120).sub(MID).multiplyScalar(s).applyQuaternion(this.turn).add(at), reach: 190 * s };
    const cv = document.createElement('canvas'); cv.width = cv.height = SHEET; drawInk(cv.getContext('2d')!); const ink = keep(new THREE.CanvasTexture(cv)); ink.colorSpace = THREE.SRGBColorSpace; ink.anisotropy = 4;
    this.look = keep(new Look(c.world, c.world.lit, true, s, ink)); this.look.u.uLampE.value.setRGB(17, 11.4, 5.8); this.look.u.uAmb.value.setRGB(0.95, 0.7, 0.48); this.eye = keep(new LampEye(c.world, this.look)); this.beam = keep(new Beam(c.world)); this.blobs = keep(new Blobs(c.world, 160)); this.air.add(this.beam.mesh, this.blobs.mesh); this.work = this.make(keep);
  }
  private *make(keep: <T extends { dispose(): void }>(x: T) => T): Generator<void, void> {
    const k = new Kit(); yield* kitchen(k); street(k); yield; keep(new Model(k, this.look, this.root, this.eye)); yield; const P = keep(new Props(this.look, this.root, this.eye)), over = this.c.has('over'); if (over) { P.moved(); P.hall.group.visible = true; P.door.group.rotation.y = -1.75; this.look.u.uHall.value.setRGB(5.2, 3.5, 1.8); } yield;
    // What came away with it, and has not gone far.
    const r = new Rng(4417); for (let n = 0; n < 3; n++) { const q = new Kit(); for (let i = 0; i < 34; i++) { const a = r.range(0, 6.283), side = r.next() < 0.7, x = side ? (r.next() < 0.5 ? -1 : 1) * r.range(222, 330) : r.range(-200, 200), y = r.range(-60, 330), z = side ? r.range(-200, 230) : r.range(195, 330) * (r.next() < 0.75 ? 1 : -1); if (!side && Math.abs(x) < 130 && z > 0 && y > 20 && y < 230) continue; const w = r.next(); q.at(x, y, z, () => { if (w < 0.6) q.mat('tile', [PAL.brick[0] * r.range(0.7, 1.2), PAL.brick[1], PAL.brick[2]], 2).box(0, 0, 0, 21 * r.range(0.4, 1), 6.7, 10, 0.6); else if (w < 0.8) q.mat('wood', PAL.dark, r.next()).box(0, 0, 0, r.range(20, 70), 2.6, 9, 0.3); else q.mat('wall', PAL.sage, 0.5).box(0, 0, 0, r.range(10, 26), r.range(8, 22), 1.6, 0.3); }, a, a * 1.7, a * 2.3); } const m = keep(new Model(q, this.look, this.root)); this.rubble.push(m); yield; }
    const lone = (f: (k: Kit) => void, p: V3, s = 1) => { const q = new Kit(); f(q); const m = keep(new Model(q, this.look, this.root)); m.group.position.copy(p); m.group.scale.setScalar(s); this.spare.push([m, p, V(r.range(-1, 1), r.range(-1, 1), r.range(-1, 1)).normalize(), r.range(0.05, 0.16)]); };
    lone((q) => { q.mat('metal', PAL.steel, 0.1); q.tube([[-9, 0, 0], [0, 0.5, 0], [5, 0, 0]], (t) => 0.55 - 0.2 * Math.sin(t * 3), 10, true, 6); q.box(6, -0.2, 0, 3, 0.4, 2.4, 0.2); for (const z of [-0.9, -0.3, 0.3, 0.9]) q.box(9, -0.15, z, 5, 0.3, 0.32, 0.1); }, V(146, 96, 214), 2); lone((q) => { q.mat('glaze', PAL.white, 0.7); q.lathe([[0, 0], [3.6, 0], [3.9, 0.3], [7.4, 1], [7.5, 1.15], [7.2, 1.15], [4, 0.6], [0, 0.4]], 40); }, V(-150, 60, 236), 1.8); lone((q) => { q.mat('glaze', PAL.red, 0.7); q.lathe([[0, 0], [2.8, 0], [3.2, 0.8], [3.8, 2.2], [3.8, 8.2], [3.6, 8.4], [3.5, 8.2], [3.5, 1.6], [0, 0.8]], 34); q.tube([[3.7, 6.6, 0], [6, 6.6, 0], [6.6, 4, 0], [3.7, 2.2, 0]], 0.5, 8, true, 5); }, V(178, 206, 176), 1.8); lone((q) => man(q, true), V(-96, 170, 226), 2.6); yield;
    const g = yield* catSkin(true), cat = (this.cat = keep(new Cat(this.look, this.eye, g, this.root, 6))), b = cat.body; this.root.add(cat.group); const asleep = this.c.has('cat') || over; b.to = asleep ? 'sleep' : 'sit'; Object.assign(b.hold, HOLDS[b.to]); if (asleep) { b.pos.set(AT.chairT.x, 50.2, AT.chairT.z + 3); b.yaw = Math.PI; } else { b.pos.set(-6, 75, 6); b.yaw = Math.PI + 0.3; b.lids = 0.92; b.lash = 0.5; } this.built = true;
  }
  get ready() { return this.built; }
  private here(p: V3, out: V3) { return out.copy(p).sub(this.at).applyQuaternion(this.back).divideScalar(this.S).add(MID); }
  update(dt: number, c: StrangeCtx) {
    const t0 = performance.now(); if (this.work) while (performance.now() - t0 < (this.c.craft.pos.distanceTo(this.at) < 3e4 ? 12 : 4)) if (this.work.next().done) { this.work = null; break; }
    if (!this.built) return; this.t += dt; this.root.visible = this.air.visible = true; const o = V().copy(MID).multiplyScalar(-this.S).applyQuaternion(this.turn).add(this.at).sub(c.world.camPos); this.root.position.copy(o); this.air.position.copy(o); this.look.u.uTime.value = c.time % 3600;
    const s = this.look.star.value.copy(c.world.nearest.sunDir).applyQuaternion(this.back); for (const a of ['x', 'y', 'z'] as const) if (Math.abs(s[a]) < 1e-3) s[a] = 1e-3;
    this.rubble.forEach((m, i) => m.group.rotation.set(0.05 * Math.sin(this.t * 0.05 + i * 2), 0.09 * Math.sin(this.t * 0.04 + i), 0.04 * Math.cos(this.t * 0.045 + i))); for (const [m, p, ax, v] of this.spare) { m.group.quaternion.setFromAxisAngle(ax, this.t * v); m.group.position.copy(p).addScaledVector(ax, 5 * Math.sin(this.t * 0.2 + p.x)); }
    const b = this.cat!.body, me = this.here(c.craft.pos, V()), asleep = b.to === 'sleep'; b.look = asleep ? null : me; b.lash = 0.35 + 0.65 * smoothstep(300, 90, me.distanceTo(b.pos)); b.pupil = asleep ? 0 : smoothstep(420, 120, me.distanceTo(b.pos)); this.cat!.update(dt);
    if (this.lit < 3 || !asleep) { this.lit++; this.eye.render(); }
    // Steam goes up from the kettle, finds there is no ceiling worth the name, and keeps going.
    const B = this.blobs, t = this.t, S = AT.spout; B.start(); for (let i = 0; i < 44; i++) { const k = (t * 0.035 + i / 44) % 1, e = k * k, w = 2 + k * 30, a = i * 2.4 + t * 0.1, q = 0.15 * smoothstep(0, 0.05, k) * (1 - k) ** 1.6; B.put(S.x + Math.cos(a) * k * 10 + e * 26, S.y + k * 78, S.z + Math.sin(a) * k * 8 + e * 330, w, q * 0.85, q * 0.75, q * 0.66, q * 0.5); }
    const fl = 0.9 + 0.1 * Math.sin(t * 11) * Math.sin(t * 7.7); if (this.c.has('candle')) { B.put(AT.candle.x + 0.1, 113.2, AT.candle.z, 0.9, 5 * fl, 2.5 * fl, 0.7, 2.6); B.put(AT.candle.x, 114, AT.candle.z, 26, 0.42 * fl, 0.2 * fl, 0.06); B.put(AT.candle.x, 114, AT.candle.z, 90, 0.06 * fl, 0.028 * fl, 0.009); } for (const [x, z] of LAMPS) B.put(x, 96.4, z, 3, 0.5, 0.23, 0.07); for (let i = 0; i < 12; i++) B.put(AT.kettle.x + Math.cos(i * 0.52) * 4.6, 92, AT.kettle.z + Math.sin(i * 0.52) * 4.6, 0.7, 0.1, 0.4, 1.7, 2.1); B.put(BULB.x, 146, BULB.z, 46, 0.2, 0.12, 0.05); B.put(BULB.x, 130, BULB.z, 210, 0.035, 0.02, 0.009); B.send(); this.beam.update(t, 2.2);
  }
  gap(p: V3) { const q = this.here(p, V()); return clearOf(q.x, q.y, q.z) * this.S; }
  dispose() { this.work = null; this.root.removeFromParent(); this.air.removeFromParent(); for (const b of this.bin) b.dispose(); this.bin.length = 0; }
}

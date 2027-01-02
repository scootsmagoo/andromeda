import * as THREE from 'three';
import { clamp, damp, smoothstep } from '../../core/math';
import { spend } from '../../core/spare';
import { ENGINE, ENGINES, FALLS, FANS, HALF, R, RIM, SHADE_HALF, SHADE_R, SHADES, SUN_R, THICK, WALL, bake, dayAt, heightAt, near, tubeGap, type Baked } from '../../game/wilds/ring/plan';
import { Floating } from '../stationkit';
import type { World } from '../world';
import { Air } from './ring-air';
import BakeWorker from './ring-bake.worker?worker&inline';
import { Bore } from './ring-bore';
import { Sun, Works, fanBlade, ribs, shades, shell, worksBody } from './ring-hull';
import { Land } from './ring-land';
import { RingLight } from './ring-light';
import { Skins } from './ring-skin';
import { Rockets, Ropes, Things, Wake, falls } from './ring-things';

type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), a = V(), b = V(), m4 = new THREE.Matrix4(), q0 = new THREE.Quaternion(), TAU = Math.PI * 2;
/** Tells every part where the frame is, once the camera has been settled for the frame and before anything is drawn. */
class Hook extends THREE.Object3D { constructor(private run: () => void) { super(); } override updateMatrixWorld(f?: boolean) { super.updateMatrixWorld(f); this.run(); } }

/** All of the Hoop that can be seen, and where its solid parts are. Points are ring axes unless it says otherwise. */
export class Ring {
  ready = false; readonly quat = new THREE.Quaternion(); private inv = new THREE.Quaternion(); private scene: Floating; private fx: Floating; private inS = new THREE.Group(); private inF = new THREE.Group(); private hook!: Hook;
  L!: RingLight; S!: Skins; land!: Land; air!: Air; things!: Things; sun!: Sun; wake!: Wake; rockets!: Rockets; ropes!: Ropes; bore!: Bore; works: Works[] = []; private shade!: THREE.Mesh; private solid = new THREE.Group(); readonly soft = new THREE.Group(); readonly props = new THREE.Group(); private h: Float32Array | null = null; private work: (() => void)[] = []; private hands: Worker | null = null; private geos: THREE.BufferGeometry[] = []; private eye = V();
  /** How much the ship is inside it all, 0 to 1. */ inside = 0; /** Light on the ship: day where it is. */ day = 1; /** Where the ship is, system space. */ readonly ship = V(); private gone = false;
  constructor(private world: World, private at: V3) {
    this.scene = new Floating(world, at); this.fx = new Floating(world, at); world.scene.add(this.scene); world.fx.add(this.fx); this.scene.add(this.solid, this.inS, this.props); this.fx.add(this.soft, this.inF); this.inS.matrixAutoUpdate = this.inF.matrixAutoUpdate = false; this.scene.visible = this.fx.visible = false;
    try { const w = (this.hands = new BakeWorker()); w.onmessage = (e: MessageEvent<Baked>) => { if (!this.gone) this.build(e.data); this.hands = null; }; w.onerror = (e) => { e.preventDefault(); this.hands?.terminate(); this.hands = null; if (!this.gone) this.build(bake()); }; w.postMessage(0); } catch { this.build(bake()); }
  }
  /** Which way it lies. */
  face(q: THREE.Quaternion) { this.quat.copy(q); this.inv.copy(q).invert(); this.scene.quaternion.copy(q); this.fx.quaternion.copy(q); }
  private build(k: Baked) {
    const w = this.world, keep = <T extends THREE.Mesh>(m: T) => { this.geos.push(m.geometry); return m; }; this.h = k.h; this.L = new RingLight(w, k); this.S = new Skins(this.L); this.work.push(
      () => { this.land = new Land(w, this.L); this.inS.add(this.land.mesh); }, () => { this.solid.add(keep(shell(this.S))); }, () => { const r = ribs(this.S); this.solid.add(r); this.geos.push(r.geometry); }, () => { this.shade = keep(shades(this.S)); this.solid.add(this.shade); },
      () => { this.sun = new Sun(this.S); this.solid.add(this.sun.ball, this.sun.cage); this.soft.add(this.sun.halo, this.sun.loops); }, () => { this.things = new Things(w, this.S); this.inS.add(this.things.inFrame); this.bore = new Bore(this.S, this.L, w.lean); this.inS.add(this.bore.wall); this.inF.add(this.bore.spray); },
      () => { const body = worksBody().done(), fan = fanBlade().done(), mat = this.S.make({ both: true, paint: 'gloss = 0.35; { float r = length(vM.xy); if (r < 780.0) amb = 0.35; vec2 g = vec2(atan(vM.y, vM.x) * 700.0, vM.z); vec2 fw = max(fwidth(g), vec2(1e-3)); if (fw.x > 500.0) fw.x = 5.0; col *= 1.0 - 0.45 * grid(g / 160.0, 0.03, fw / 160.0) - 0.2 * grid(g / 40.0, 0.03, fw / 40.0); col *= 0.7 + 0.6 * textureLod(uDet, g / 900.0, 1.0).r; }' }), fm = this.S.make({ both: true, paint: 'gloss = 0.7; amb = 0.9;' }); this.geos.push(body, fan);
        for (const e of ENGINES) { const g = new THREE.Group(), k = new Works(this.S, body, mat, e.id === 'fans' ? { g: fan, m: fm } : null, FANS, g); this.seat(e.th, e.side, k.group); this.seat(e.th, e.side, g); this.solid.add(k.group); this.soft.add(g); this.works.push(k); } },
      () => { this.soft.add(keep(falls(this.S))); this.wake = new Wake(this.S, w); this.soft.add(this.wake.mesh); this.rockets = new Rockets(this.S, w); this.inF.add(this.rockets.mesh); this.ropes = new Ropes(this.S, 46); this.soft.add(this.ropes.mesh); },
      () => { this.air = new Air(w, this.L); this.air.quat.copy(this.quat); this.hook = new Hook(() => this.settle()); w.scene.add(this.hook); this.scene.visible = this.fx.visible = true; });
  }
  /** An engine's axes: x up toward the sun, y out from the rim. */
  private seat(th: number, side: number, g: THREE.Object3D) { const x = V(-Math.cos(th), 0, -Math.sin(th)), y = V(0, side, 0), z = V().crossVectors(x, y); g.quaternion.setFromRotationMatrix(m4.makeBasis(x, y, z)); g.position.copy(x).multiplyScalar(-(R - ENGINE.h)).setY(side * ENGINE.off); g.updateMatrix(); }
  /** Building, a crumb at a time. */
  tick() { if (this.ready || !this.h) return; if (spend(6, () => { this.work.shift()?.(); return !this.work.length; })) this.ready = true; }
  toWorld(p: V3, out: V3) { return out.copy(p).applyQuaternion(this.quat).add(this.at); }
  toLocal(p: V3, out: V3) { return out.copy(p).sub(this.at).applyQuaternion(this.inv); }
  dirWorld(p: V3, out: V3) { return out.copy(p).applyQuaternion(this.quat); }
  dirLocal(p: V3, out: V3) { return out.copy(p).applyQuaternion(this.inv); }
  /** A place on the ring, by how far round, how far across and how high. */
  place(th: number, y: number, h: number, out: V3) { const r = R - h; return out.set(Math.cos(th) * r, y, Math.sin(th) * r); }
  /** Stands something on the ring, facing along the river or whichever way it is told. */
  stand(o: THREE.Object3D, th: number, y: number, h: number, face = 0) { this.place(th, y, h, o.position); const al = V(-Math.sin(th), 0, Math.cos(th)), up = V(-Math.cos(th), 0, -Math.sin(th)); o.quaternion.setFromRotationMatrix(m4.makeBasis(al, up, V(0, -1, 0))).multiply(q0.setFromAxisAngle(V(0, 1, 0), face)); }
  /** Which way is up there, and along. */
  up(p: V3, out: V3) { out.set(-p.x, 0, -p.z); return out.lengthSq() > 1 ? out.normalize() : out.set(0, 1, 0); }
  along(p: V3, out: V3) { out.set(-p.z, 0, p.x); return out.lengthSq() > 1 ? out.normalize() : out.set(1, 0, 0); }
  level(th: number, y: number) { const w = this.L.u.uWave!.value as THREE.Vector4, t = this.world.time % 3600; return w.x * Math.cos(th - w.y) + w.z * Math.sin(th * 9 - t * 0.9) * (0.4 + 0.6 * Math.sin(th * 23 + t * 0.5)) - (w.w * y) / HALF + this.surge(th); }
  private surge(th: number) { const s = this.L.u.uSurge!.value as THREE.Vector4; if (s.y < 0.5) return 0; const e = near(th - s.x) / s.z; return s.y * Math.exp(-e * e * (e < 0 ? 60 : 0.9)); }
  /** The top of the ground or of the water. */
  floor(th: number, y: number) { return this.h ? Math.max(heightAt(this.h, th, y), this.level(th, y)) : 0; }
  ground(th: number, y: number) { return this.h ? heightAt(this.h, th, y) : 0; }
  notch(th: number, side: number) { for (const f of FALLS) if (f.side === side && Math.abs(near(th - f.th)) * R < f.w) return true; return false; }
  dayOf(p: V3) { return dayAt(p.x, p.z, this.L.sun.x, this.L.sun.z, this.L.turn); }

  /** Metres to anything solid that does not move about by itself. */
  gap(p: V3): number {
    const r = Math.hypot(p.x, p.z), h = R - r, ay = Math.abs(p.y); if (!this.ready) return Infinity; let g = p.distanceTo(this.L.sun) - SUN_R * 1.02;
    // The shades: thin, and a long way up.
    if (Math.abs(r - SHADE_R) < 9000) { const st = TAU / SHADES, w = Math.atan2(p.z, p.x) - this.L.turn, q = Math.abs(w - st * Math.round(w / st)), dx = Math.max(0, (q - SHADE_HALF) * SHADE_R), dy = Math.max(0, ay - 6900); g = Math.min(g, Math.hypot(dx, dy, Math.max(0, Math.abs(r - SHADE_R) - 260)) - 30); }
    if (r < R - 14e3 || ay > 60e3 || r > R + 60e3) return Math.min(g, Math.max(3000, Math.min(Math.abs(h), 60e3) * 0.6)); const th = Math.atan2(p.z, p.x), side = p.y > 0 ? 1 : -1;
    if (ay < HALF && h > -600) g = Math.min(g, (h - this.floor(th, p.y)) * (h < 6000 ? 0.86 : 1));
    // The shell, and the walls at the edges, but for where the water goes over.
    const top = this.notch(th, side) && this.notch(th - 0.002, side) && this.notch(th + 0.002, side) ? 0 : RIM, box = (x: number, y: number, hx: number, hy: number) => { const dx = Math.abs(x) - hx, dy = Math.abs(y) - hy; return dx > 0 && dy > 0 ? Math.hypot(dx, dy) : Math.max(dx, dy); };
    g = Math.min(g, box(ay - HALF - WALL / 2, h - (top - THICK) / 2, WALL / 2, (top + THICK) / 2)); if (h < 0) g = Math.min(g, box(p.y, h + THICK / 2 + 330, HALF + WALL, THICK / 2 + 330));
    if (ay > HALF) for (let i = 0; i < ENGINES.length; i++) { const e = ENGINES[i]!; if (e.side !== side || Math.abs(near(th - e.th)) * R > 9000) continue; this.intoWorks(i, p, a); g = Math.min(g, tubeGap(a.x, a.y, a.z)); }
    if (h < 420 && ay < 9000) for (const s of this.things.spans) { const dx = near(th - s.th) * R; if (Math.abs(dx) > 1200) continue; const dy = p.y - s.y, c = Math.cos(s.face), n = Math.sin(s.face), x = c * dx + n * dy, z = Math.abs(-n * dx + c * dy); g = Math.min(g, Math.hypot(Math.max(0, Math.abs(x) - 26), Math.max(0, Math.abs(h - 258) - 18), Math.max(0, z - 750)) || -1); if (z > 500 && z < 760) g = Math.min(g, Math.hypot(Math.max(0, Math.abs(x) - 26), Math.max(0, h - 258), Math.max(0, Math.abs(z - 640) - 118)) || -1); }
    return g;
  }
  /** Into an engine's own axes. */
  intoWorks(i: number, p: V3, out: V3) { const g = this.works[i]!.group; return out.copy(p).sub(g.position).applyQuaternion(q0.copy(g.quaternion).invert()); }
  fromWorks(i: number, p: V3, out: V3) { const g = this.works[i]!.group; return out.copy(p).applyQuaternion(g.quaternion).add(g.position); }

  /** Once a frame, before the camera is quite settled. `cam` system space. */
  update(dt: number, cam: V3) { this.toLocal(cam, this.eye); const e = this.eye, r = Math.hypot(e.x, e.z), up = R - r; if (!this.ready) return; this.things.update(dt, this.world.time, r > R || Math.abs(e.y) > HALF + 9000 ? 1e6 : up, (t, y) => this.level(t, y)); this.bore.update(); for (const w of this.works) w.plume.visible = w.on.value > 0.01; this.rockets.now.value += dt; }
  private settle() {
    const w = this.world, L = this.L; if (!this.ready) return; this.toLocal(w.camPos, this.eye); L.update(this.eye, w.time); this.air.quat.copy(this.quat); this.inS.matrix.copy(L.frame); this.inF.matrix.copy(L.frame); this.shade.rotation.y = -L.turn; for (const o of [this.sun.ball, this.sun.cage, this.sun.halo, this.sun.loops]) o.position.copy(L.sun); this.sun.cage.rotation.y = -w.time * 0.012; this.sun.loops.rotation.y = this.sun.ball.rotation.y = -w.time * 0.004;
    this.scene.updateMatrixWorld(true); this.fx.updateMatrixWorld(true); this.S.w2f.copy(this.inS.matrixWorld).invert(); m4.multiplyMatrices(w.camera.matrixWorldInverse, this.inS.matrixWorld); this.land.update(m4, w.camera.projectionMatrix);
    // The star outside, for the outside.
    const n = w.nearest; this.S.star.copy(n.sunDir).applyQuaternion(this.inv).transformDirection(L.toFrame); (this.S.u.uStarC!.value as THREE.Color).copy(n.sunE); this.relight(this.ship);
  }
  /** Lights the ship, and whoever else is flying about in here, by the sun that is in here. */
  relight(ship: V3) {
    const w = this.world; if (this.inside < 0.004 || w.sealed) return; const p = this.toLocal(ship, a), day = this.dayOf(p), k = this.inside, dir = this.dirWorld(b.copy(this.L.sun).sub(p).normalize(), b); this.day = day; const E = (this.L.u.uSunC!.value as THREE.Color), force = day * this.L.force(p) * 0.92, warm = smoothstep(0, 0.62, day);
    for (const l of [w.lit, w.self]) { const s = l.uSunE.value; s.setRGB(lerp(s.r, E.r * force, k), lerp(s.g, E.g * force * (0.36 + 0.64 * warm), k), lerp(s.b, E.b * force * (0.12 + 0.88 * warm), k)); if (k > 0.5) { l.uSunV.value.copy(dir).transformDirection(w.camera.matrixWorldInverse); l.uTau.value.set(0, 0, 0); l.uPR.value = 1; l.uPC.value.set(0, 0, 0).addScaledVector(l.uSunV.value, -1e9); l.uSkyAmb.value.setRGB(0, 0, 0); } const z = l.uStarAmb.value, A = clamp(day, 0, 1); z.set(lerp(z.r, 0.2 + 0.5 * A, k), lerp(z.g, 0.25 + 0.68 * A, k), lerp(z.b, 0.36 + 0.95 * A, k)); }
    if (k > 0.5) { const s = w.sun; s.position.copy(s.target.position).addScaledVector(dir, 350); s.updateMatrixWorld(true); }
  }
  dispose() {
    this.gone = true; this.hands?.terminate(); const w = this.world; w.scene.remove(this.scene); w.fx.remove(this.fx); if (this.hook) w.scene.remove(this.hook); this.land?.dispose(); this.air?.dispose(); this.things?.dispose(); this.bore?.dispose(); this.sun?.dispose(); this.wake?.dispose(); this.rockets?.dispose(); this.ropes?.dispose(); for (const k of this.works) k.dispose(); for (const g of this.geos) g.dispose(); this.S?.dispose(); this.L?.dispose();
  }
}
const lerp = (x: number, y: number, k: number) => x + (y - x) * k; void damp;

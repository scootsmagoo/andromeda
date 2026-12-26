import * as THREE from 'three';
import { clamp, damp, lerp, smoothstep, type Rgb } from '../core/math';
import { SlowWork } from './life';
import { beamMesh, haloMesh, moteMesh, sparkMesh } from './archive-air';
import { Mason, buildFloor, buildHall, buildNave, buildWater, type Lamp } from './archive-build';
import { FREE, archiveMaterial, archiveUniforms, scriptTexture, type Uniforms } from './archive-look';
import { GalaxyMap } from './archive-map';
import { ArchivePlan, DESKS, GATE, HALL, LAST, LOCK, MAP, NAVE, NOOK, PASS, SLABS, keyAt, type Stand } from './archive-plan';
import type { Deck } from './flagship';
import type { Hit } from './prize-solid';
import type { Dock } from './station';
import { Floating } from './stationkit';
import type { World } from './world';

/** 'amend': the living are drawn on the Map. 'silence': the Engine stops, the Map stays. 'keep': the Map goes with the visitor. */
export type Ending = 'amend' | 'silence' | 'keep';
export interface ArchiveSpec { id: string; name: string; seed: number; ember: Rgb; /** The visitor's ship, so that it hangs clear of the lock. */ guestRadius?: number; guestClearance?: number }

/** Seconds an ending takes, how far ahead of a visitor the lamps run, and how fast. */
const PLAY = 10, AHEAD = 38, RUN = 13;
/** Outside of the whole thing, deck axes. */
const X = HALL.r + 3, TOP = HALL.high + HALL.dome + 6, LOW = HALL.low - 3, FAR = HALL.z - HALL.r - 3, NEAR = LOCK.z1 + 1;
/** The Map's own light on the stone, and the gold the hall is left with when it has gone. */
const MAPLIGHT = new THREE.Color(1, 0.84, 0.66), GOLD = new THREE.Color(1, 0.66, 0.26);
const eye = new THREE.Vector3(), tmp = new THREE.Vector3(), lamp = new THREE.Color();
const ease = (a: number, b: number, t: number) => smoothstep(a, b, t);

/** The inside of a Quiet Engine: the surveyors' archive, and at the far end of it the Map. Way in at +Z, floor at y 0. */
export class ArchiveDeck implements Deck {
  readonly def: Deck['def'];
  readonly pos = new THREE.Vector3();
  readonly quat = new THREE.Quaternion();
  readonly radius = Math.hypot(X, TOP, -FAR);
  readonly side = 1;
  readonly offset = new THREE.Vector3();
  readonly docks: Dock[] = [];
  readonly slots: Dock[] = [];
  readonly berths: { pos: THREE.Vector3; dir: THREE.Vector3 }[] = [];
  readonly approach: THREE.Vector3;
  readonly walks: { pos: THREE.Vector3; dir: THREE.Vector3; length: number }[] = [];
  guest: THREE.Vector3 | null = null;
  /** Where the visitor comes in and leaves, where the choice is made, the five slabs, and the four cups. */
  readonly lock: Stand;
  readonly lectern: Stand;
  readonly leaves: Stand[];
  readonly cup: Stand;
  /** Draw even if the camera is not in any room. */
  inside = false;
  /** Feet of the visitor, deck axes, if the game cares to say: for the shadow under them, and for what they are handed. */
  visitor: THREE.Vector3 | null = null;

  private plan = new ArchivePlan();
  private inv = new THREE.Quaternion();
  private group: Floating;
  private fx: Floating;
  private work = new SlowWork();
  private stage = 0;
  private dead = false;
  private u: Uniforms;
  private lampC: THREE.Color;
  private map: GalaxyMap | null = null;
  private spark: ReturnType<typeof sparkMesh> | null = null;
  private solid: { mesh: THREE.Mesh; eye: THREE.Vector3; flip: number | null; hall: boolean | null }[] = [];
  private trash: { dispose(): void }[] = [];
  private front = -6;
  private lit = SLABS.map(() => 0);
  private read = SLABS.map(() => false);
  private ending: Ending | null = null;
  private played = 0;

  constructor(private world: World, private o: ArchiveSpec) {
    const p = this.plan, r = o.guestRadius ?? 11;
    this.lock = p.lock; this.lectern = p.lectern; this.leaves = p.leaves; this.cup = p.cup;
    this.def = { id: o.id, name: o.name, kind: 'flagship', faction: 0, seed: o.seed, planet: 0, pos: [0, 0, 0], radius: this.radius };
    this.docks.push({ pos: new THREE.Vector3(0, o.guestClearance ?? 2.65, NEAR + r + 5), quat: new THREE.Quaternion() });
    this.approach = this.docks[0]!.pos.clone().add(new THREE.Vector3(0, 0, 160));
    this.u = archiveUniforms(world.tex?.detail, new THREE.Color(...o.ember));
    this.lampC = (this.u.uLampC!.value as THREE.Color).clone();
    this.group = new Floating(world, this.pos);
    this.fx = new Floating(world, this.pos);
    this.group.visible = this.fx.visible = false;
    world.scene.add(this.group);
    world.fx.add(this.fx);
  }

  /** True once there is something to see. The floor is solid from the start. */
  get ready() { return this.stage === 2; }
  /** 0 as it was left, 1 with every lamp burning. */
  get wake() { return clamp(this.front / LAST, 0, 1); }
  /** The ending asked for has finished. */
  get settled() { return this.ending !== null && this.played >= PLAY; }

  toLocal(p: THREE.Vector3, out: THREE.Vector3): THREE.Vector3 { return out.copy(p).sub(this.pos).applyQuaternion(this.inv.copy(this.quat).invert()); }
  toWorld(p: THREE.Vector3, out: THREE.Vector3): THREE.Vector3 { return out.copy(p).applyQuaternion(this.quat).add(this.pos); }

  /** Its lamp goes out. It was only ever lit for that. */
  readLeaf(i: number) { if (i in this.read) this.read[i] = true; }
  resolve(e: Ending) { if (!this.ending) this.ending = e; }

  // ------------------------------------------------------------ building

  private add(k: Mason, o: { flip?: number; clear?: boolean; hall: boolean | null }, g = k.build()): THREE.BufferGeometry {
    const mat = archiveMaterial(this.u, o), m = new THREE.Mesh(g, mat);
    if (o.flip !== undefined) { m.scale.y = -1; m.position.y = 2 * o.flip; }
    if (o.clear) m.renderOrder = -4;
    m.updateMatrix(); m.matrixAutoUpdate = false;
    this.trash.push(g, mat);
    this.group.add(m);
    this.solid.push({ mesh: m, eye: mat.uniforms.uEyeA!.value as THREE.Vector3, flip: o.flip ?? null, hall: o.hall });
    return g;
  }
  private *raise(): Generator<void, void> {
    const { world, o, u } = this, lamps: Lamp[] = [];
    const nave = new Mason(); yield* buildNave(nave, lamps, o.seed); if (this.dead) return;
    // The reflection is the same room again, upside down, seen through the polish.
    const g = this.add(nave, { hall: null }); this.add(nave, { flip: 0, hall: false }, g); yield;
    const hall = new Mason(); yield* buildHall(hall, lamps, o.seed); if (this.dead) return;
    const h = this.add(hall, { hall: null }); this.add(hall, { flip: HALL.low, hall: null }, h); yield;
    const floor = new Mason(); buildFloor(floor); this.add(floor, { clear: true, hall: null });
    const water = new Mason(); buildWater(water); this.add(water, { clear: true, hall: null }); yield;
    const t = yield* scriptTexture(o.seed ^ 0x5c); this.trash.push(t); u.uScript!.value = t; yield;
    this.map = yield* GalaxyMap.make(world, u, 0x3a9); if (this.dead) return; yield;
    this.spark = sparkMesh(world, u);
    const air = [beamMesh(world, u), haloMesh(world, u, lamps), moteMesh(world, u, o.seed), this.spark];
    for (const m of air) this.trash.push(m.geometry, m.material as THREE.Material);
    this.fx.add(...this.map.parts, ...air);
    this.stage = 2;
  }

  // ------------------------------------------------------------ every frame

  /** Lamps, slabs and endings, without drawing. `update` calls it. */
  tick(dt: number, at: THREE.Vector3 | null) {
    if (at) {
      // Lamps run ahead of whoever is walking in. Once the hall is reached they go all the way round it.
      const want = at.z < GATE.z0 + 3 ? LAST + 6 : Math.min(LAST + 6, LOCK.z1 - at.z + AHEAD);
      if (want > this.front) this.front = Math.min(want, this.front + dt * RUN * (at.z < GATE.z0 ? 1.6 : 1));
    }
    if (this.ending) this.played = Math.min(PLAY, this.played + dt);
    const gone = this.ending === 'silence' ? ease(0, 2.5, this.played) : 0;
    this.lit.forEach((v, i) => { const [x, z] = SLABS[i]!, on = !this.read[i] && this.front > keyAt(x, 0, z) + 3 ? 1 - gone : 0; this.lit[i] = v + (on - v) * damp(on ? 1.1 : 1.6, dt); });
  }

  /** Call before the world is drawn, with the camera in system space, after `pos` and `quat` are set. */
  update(dt: number, time: number, cam: THREE.Vector3) {
    this.toLocal(cam, eye);
    const within = this.sheltered(eye);
    this.tick(dt, within ? eye : null);
    if (this.stage === 0) { this.stage = 1; this.work.add(this.raise()); }
    if (!this.work.idle) this.work.run(6);
    const on = this.stage === 2 && (this.inside || within);
    this.group.visible = this.fx.visible = on;
    if (!on) return;
    this.group.quaternion.copy(this.quat);
    this.fx.quaternion.copy(this.quat);
    const inHall = eye.z < GATE.z0;
    for (const s of this.solid) {
      s.mesh.visible = s.hall === null || s.hall === inHall;
      s.eye.copy(eye); if (s.flip !== null) s.eye.y = 2 * s.flip - eye.y;
    }
    this.shine(time);
  }

  private shine(time: number) {
    const u = this.u, t = this.played, e = this.ending, m = this.map!.u, amend = e === 'amend' ? t : 0, hush = e === 'silence' ? t : 0, keep = e === 'keep' ? t : 0;
    (u.uEyeD!.value as THREE.Vector3).copy(eye);
    u.uTime!.value = time % 3600;
    // The eye of the game opens and shuts with the ground outside. In here it should not.
    u.uGain!.value = clamp(0.56 / Math.max(this.world.pipe.exposure, 0.05), 0.2, 2.2);
    u.uFront!.value = this.front;
    // The stacks go dark quickly, a long way behind; the lamps of the hall are given time.
    u.uOut!.value = hush ? (hush < 2.2 ? lerp(-3, 140, hush / 2.2) : lerp(140, LAST + 4, (hush - 2.2) / 7.2)) : -50;
    u.uDay!.value = 1 + 0.9 * ease(5, PLAY, hush) - 0.75 * ease(2, 8, keep);
    u.uWarm!.value = Math.max(ease(6.4, PLAY, amend), 0.75 * ease(3, 9, keep));
    const dim = 1 + 0.35 * ease(6.4, PLAY, amend) - 0.4 * ease(1, 7, keep);
    lamp.copy(this.lampC).lerp(GOLD, Math.max(0.75 * ease(5, PLAY, amend), ease(1, 7, keep))).multiplyScalar(dim);
    (u.uLampC!.value as THREE.Color).copy(lamp);
    const leaf = u.uLeaf!.value as number[]; this.lit.forEach((v, i) => { leaf[i] = v * (1 - 0.7 * ease(1, 7, keep)); });

    const near = ease(70, 175, this.front), fold = ease(0.4, 6, keep), glow = lerp(0.42, 1, near) * (1 - 0.12 * ease(6, PLAY, hush));
    m.uSpin.value = -time * 0.0085 % (Math.PI * 2);
    m.uGlow.value = glow; m.uFold.value = fold; m.uNew.value = e === 'amend' ? t : -1;
    const left = Math.pow(1 - fold, 0.7), C = u.uMapC!.value as THREE.Color;
    C.copy(MAPLIGHT).multiplyScalar(3600 * glow * left * (1 + 0.25 * ease(5, PLAY, amend)));
    if (hush) C.lerp(tmpC.setRGB(0.8, 0.92, 1).multiplyScalar(3600 * glow), 0.55 * ease(5, PLAY, hush));
    this.map!.update(eye, true);

    // The spark: born where the Map was, handed over at the lectern.
    const S = this.spark!, s = S.material.uniforms, feet = this.visitor, at = s.uAt!.value as THREE.Vector3, go = ease(5.2, 9.6, keep);
    S.visible = keep > 1;
    if (S.visible) {
      tmp.copy(feet ?? this.lectern.pos).addScaledVector(this.lectern.face, 0.72); tmp.y += 1.38;
      at.set(0, MAP.y, MAP.z).lerp(tmp, go); at.y += Math.sin(go * Math.PI) * 3 + Math.sin(time * 1.1) * 0.015 * go;
      s.uK!.value = Math.pow(ease(1, 6, keep), 2) * lerp(2.2, 0.5, go); s.uSize!.value = lerp(16, 0.32, Math.pow(go, 0.6));
    }

    // Loose lamps: the lock, the passage, the alcove, the desks, the lectern, and whatever is in the visitor's hands.
    const F = u.uFree!.value as THREE.Vector4[], K = u.uFreeC!.value as THREE.Vector3[]; let n = 0;
    const put = (x: number, y: number, z: number, reach: number, k: number, c: THREE.Color = lamp) => { if (n >= FREE) return; const key = keyAt(x, y, z), b = k * ease(key, key + 5, this.front) * (hush ? 1 - ease(key, key + 1.2, u.uOut!.value as number) : 1); F[n]!.set(x, y, z, reach); K[n++]!.set(c.r * b, c.g * b, c.b * b); };
    if (eye.z > PASS.z0 - 45) { put(0, 2.6, 100.6, 9, 30); for (let i = 0; i < 6; i++) put(0, 0.7, 93 - i * 4, 14, 8); }
    put(9.7, 1.98, NOOK.z, 8, 20);
    for (const d of DESKS) put(d.x + Math.sign(d.x) * 0.25 * -1, 1.45, d.z - 0.5, 5, 6);
    put(0, 3.6, -34.8, 13, 26);
    put(0, 1.75, -80.95, 4, 0.8);
    if (S.visible) { const b = (s.uK!.value as number); F[n]!.set(at.x, at.y, at.z, lerp(140, 9, go)); K[n++]!.set(1, 0.74, 0.42).multiplyScalar(lerp(900, 3.4, Math.pow(go, 0.35)) * b); }
    for (; n < FREE; n++) F[n]!.set(0, -999, 0, 0.1);
    const f = u.uFeet!.value as THREE.Vector4; if (feet) f.set(feet.x, feet.y, feet.z, 1); else f.w = 0;
  }

  /** Rough light at a place, deck axes, for a body to stand in: something for `world.self.uStarAmb`, which is far too bright for in here. */
  lightAt(p: THREE.Vector3, out: THREE.Color): THREE.Color {
    const u = this.u, out0 = u.uOut!.value as number, key = keyAt(p.x, Math.min(p.y, 4), p.z), on = ease(key, key + 5, this.front) * (1 - ease(key, key + 1.2, out0)), C = u.uMapC!.value as THREE.Color;
    pour(out.setRGB(0.012, 0.015, 0.02), u.uLampC!.value as THREE.Color, (p.z > GATE.z0 ? 0.42 : 0.12) * on + 0.25 * (u.uWarm!.value as number));
    const d2 = p.z > GATE.z0 ? 1e5 : 700 + (p.z - MAP.z) ** 2; pour(out, C, 0.35 / d2);
    this.lit.forEach((v, i) => { const [x, z] = SLABS[i]!, r2 = (p.x - x) ** 2 + (p.z - z - 1.5) ** 2; pour(out, WARM, v * 0.9 * Math.exp(-r2 * 0.4)); });
    return out;
  }

  // ------------------------------------------------------------ solid ground

  whereIs(p: THREE.Vector3): string | null { return this.plan.whereIs(p); }
  floor(x: number, y: number, z: number): number | null { return this.plan.floor(x, y, z); }
  /** Nobody can fall off anything in here, whatever it looks like. */
  collide(p: THREE.Vector3, r: number) { this.plan.collide(p, r); }
  ceiling(x: number, y: number, z: number): number { return this.plan.ceiling(x, y, z); }
  sight(a: THREE.Vector3, b: THREE.Vector3): boolean { return this.plan.solids.sight(a, b); }
  ray(from: THREE.Vector3, dir: THREE.Vector3, max: number): Hit | null { return this.plan.solids.ray(from, dir, max); }
  /** Metres from the outside of it, negative within. */
  clearance(at: THREE.Vector3): number {
    const x = Math.abs(at.x) - X, y = Math.max(LOW - at.y, at.y - TOP), z = Math.max(FAR - at.z, at.z - NEAR);
    return Math.hypot(Math.max(x, 0), Math.max(y, 0), Math.max(z, 0)) + Math.min(0, Math.max(x, y, z));
  }
  /** Anywhere within the walls, floor or no floor. */
  sheltered(p: THREE.Vector3): boolean {
    if (p.z > LOCK.z0) return p.z < LOCK.z1 + 0.5 && Math.abs(p.x) < LOCK.w + 0.5 && p.y > -1 && p.y < LOCK.h + 0.5;
    if (p.z > PASS.z0) return Math.abs(p.x) < PASS.w + 0.5 && p.y > -1 && p.y < PASS.h + 0.5;
    if (p.z > GATE.z0) return p.x > -NAVE.w - 0.6 && p.x < NOOK.x1 + 0.6 && p.y > -1 && p.y < NAVE.h + 9;
    return Math.hypot(p.x, p.z - HALL.z) < HALL.r + 1 && p.y > HALL.low - 1 && p.y < TOP;
  }

  dispose() {
    this.dead = true;
    this.work.clear();
    for (const t of this.trash) t.dispose();
    this.map?.dispose();
    this.trash.length = this.solid.length = 0;
    this.stage = 3;
    this.world.scene.remove(this.group);
    this.world.fx.remove(this.fx);
  }
}
const tmpC = new THREE.Color(), WARM = new THREE.Color(1, 0.78, 0.5);
const pour = (out: THREE.Color, c: THREE.Color, k: number) => out.setRGB(out.r + c.r * k, out.g + c.g * k, out.b + c.b * k);

import * as THREE from 'three';
import { TAU, clamp, damp, hex, lerp, saturate, smoothstep } from '../core/math';
import { Rng, hash32 } from '../core/rng';
import { BURN, type Engine, type Where } from '../universe/breaker';
import { Form, bits, type Look, type Lot, type Piece } from './breakerform';
import { Beams, Bolts, Fires, emberMesh, hazeMesh, skyMesh } from './breakerfx';
import { shadowMaterial, skin, skinUniforms, type SkinUniforms } from './breakerskin';
import { SlowWork } from './life-mesh';
import type { PlanetBody } from './planet';
import { Floating, Glints, planetshine } from './stationkit';
import type { World } from './world';

export interface BreakerPart {
  id: string; name: string;
  /** System space, live. */
  pos: THREE.Vector3;
  radius: number; hull: number; hullMax: number; alive: boolean;
}
/** `misfire`: too much damage to shoot, so the shot is off. `bare`: the last emitter is gone and the core can be hit. */
export type BreakerEvent = 'emitter' | 'misfire' | 'bare' | 'dying' | 'burst' | 'fire' | 'impact';

export const EMITTER_HULL = 2400, CORE_HULL = 9000;
/** Emitters that have to go before it cannot fire. */
export const MISFIRE = 3;
/** Seconds from the core failing to the break-up, and to the end of it. */
const FUSE = 13, DYING = 18;
const LOOKS: readonly Omit<Look, 'seed'>[] = [
  { R: 11_600, armour: hex('#a99c86'), dark: hex('#4a4038'), accent: hex('#7a4a2c'), petals: 6, tail: 1, missing: 0.3 },
  { R: 12_300, armour: hex('#6f7c8c'), dark: hex('#2c323c'), accent: hex('#b9b2a0'), petals: 6, tail: 1.35, missing: 0.2 },
  { R: 10_800, armour: hex('#7f7569'), dark: hex('#33302e'), accent: hex('#3f7a68'), petals: 6, tail: 0.8, missing: 0.42 },
];
const RINGS = [0.013, -0.0095, 0.007], BITS = 2300, NEAR = 3200;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const t0 = V(), t1 = V(), t2 = V(), q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), SPIN = V(0, 0, 1);
interface Pose { p: THREE.Vector3; q: THREE.Quaternion; glow: number }

/**
 * One Quiet Engine beside the world it has come for. It holds still in space, picked so that the ground it is after
 * turns to face it just as it fires.
 */
export class Breaker {
  /** Middle of the shell, system space. Moves only while it comes and goes. */
  readonly pos = V();
  /** Somebody is inside, where there is a different view. */
  hollow = false;
  /** Its +Z looks at the planet. */
  readonly quat = new THREE.Quaternion();
  /** Everything but the open petals and the stem, metres. */
  readonly radius: number;
  readonly parts: BreakerPart[] = [];
  onEvent: ((e: BreakerEvent, part?: BreakerPart) => void) | null = null;
  /** Seconds since the core failed, or -1. */
  dying = -1;
  private R: number;
  private look: Look;
  private home = V();
  private away = V();
  private form: Form;
  private pose: Pose[] = [];
  private work = new SlowWork();
  private built = false;
  private gone = false;
  private group: Floating;
  private fx: Floating;
  /** Same place, but not turned: for things flung about in system space. */
  private free: Floating;
  private sky: Floating;
  private u: SkinUniforms;
  private time = { value: 0 };
  private ember: { value: THREE.Color };
  private heat = { value: 0.2 };
  private shotHeat = { value: 1.5 };
  private haze = { uHaze: { value: [new THREE.Vector4(), new THREE.Vector4()] }, uHazeE: { value: new THREE.Vector2() } };
  private hit = { uAim: { value: new THREE.Vector4() }, uSince: { value: -1 }, uBurn: { value: 0 } };
  private main: THREE.Mesh | null = null;
  private fine: THREE.Mesh | null = null;
  private small: THREE.Mesh<THREE.InstancedBufferGeometry>[] = [];
  private core; private shot; private hazeM; private skyM; private beams; private bolts; private fires; private lights; private flares;
  private shade: THREE.WebGLRenderTarget | null = null;
  private shadeMat: THREE.ShaderMaterial | null = null;
  private shadeAge = 9;
  private shadeKey = -1;
  private trash: { dispose(): void }[] = [];
  private lastFrame = -1;
  private inv = new THREE.Quaternion();
  private shineDir = V();
  private open = 0;
  private charge = 0;
  private burn = 0;
  private bare = 0;
  private jolt = 0;
  private spin = 0;
  private wind = 0;
  private boltAt = 0;
  private bitsAt = V(1e12, 0, 0);
  private laid: Float32Array[] = [];
  private wasFiring = false;
  private struck = false;
  private strikes: { from: number; to: THREE.Vector3; t: number }[] = [];
  private nextBang = 0;
  private nextPlume = 0;

  constructor(private world: World, readonly engine: Engine, readonly planet: PlanetBody, where: Where) {
    const look = (this.look = { ...LOOKS[engine.id % LOOKS.length]!, seed: hash32(engine.seed, 0xf0f) });
    this.R = look.R;
    this.radius = look.R * 1.6;
    // Where the ground it wants will be when half the burn is done.
    const d = planet.def, up = V(...where.aim).applyQuaternion(q0.copy(planet.quat)), lead = ((where.fires + BURN / 2) / d.day) * TAU;
    up.applyAxisAngle(planet.axis, lead);
    let high = clamp(d.radius * 0.75, 200e3, 420e3);
    const busy = [...world.sys.civ.stations.map((s) => ({ p: V(...s.pos), r: 60e3 })), ...world.planets.filter((p) => p !== planet).map((p) => ({ p: p.pos, r: p.def.radius * 1.15 + 60e3 }))];
    for (let i = 0; i < 12; i++, high *= 0.93) { this.home.copy(up).multiplyScalar(d.radius + high).add(planet.pos); if (!busy.some((b) => b.p.distanceTo(this.home) < b.r + this.radius)) break; }
    this.pos.copy(this.home);
    // Comes in, and leaves, along the edge of the world and outward.
    this.away.set(0, 1, 0).cross(up).normalize().addScaledVector(up, 0.55).addScaledVector(planet.axis, 0.25).normalize();
    const z = up.clone().negate(), x = V(0, 1, 0).cross(z).normalize();
    this.quat.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, z.clone().cross(x), z)).multiply(q0.setFromAxisAngle(SPIN, new Rng(look.seed).range(0, TAU)));
    this.inv.copy(this.quat).invert();

    this.ember = { value: new THREE.Color(...engine.ember) };
    const deep = world.pipe.depthUniforms, common = { uTime: this.time, uEmber: this.ember };
    this.u = skinUniforms(world.tex.detail, this.ember.value, new THREE.Color(...look.accent));
    this.u.uTime = this.time;
    this.form = new Form(look);
    this.group = new Floating(world, this.pos); this.fx = new Floating(world, this.pos); this.free = new Floating(world, this.pos); this.sky = new Floating(world, planet.pos);
    this.group.quaternion.copy(this.quat); this.fx.quaternion.copy(this.quat);
    this.core = emberMesh(this.R * 0.2, { ...common, uHeat: this.heat });
    this.shot = emberMesh(this.R * 0.1, { ...common, uHeat: this.shotHeat });
    this.group.add(this.core, this.shot);
    this.hazeM = hazeMesh(this.R, deep, { ...common, ...this.haze });
    this.beams = new Beams(8, deep, this.time, this.ember);
    this.bolts = new Bolts(26, deep, this.time, this.ember);
    this.lights = new Glints(64, deep, this.time);
    this.fires = new Fires(48, deep, this.time, this.ember);
    this.flares = new Glints(24, deep, this.time);
    this.skyM = skyMesh(d.radius * 1.012 + 2500, !!d.atmosphere, deep, { ...common, ...this.hit });
    this.hazeM.renderOrder = 1; this.bolts.mesh.renderOrder = 2; this.beams.mesh.renderOrder = 3;
    this.fx.add(this.hazeM, this.beams.mesh, this.bolts.mesh, this.lights.mesh);
    this.free.add(this.fires.mesh, this.flares.mesh);
    this.sky.add(this.skyM);
    for (const m of [this.core, this.shot, this.hazeM, this.skyM]) this.trash.push(m.geometry, m.material);
    for (const m of [this.beams.mesh, this.bolts.mesh, this.fires.mesh]) this.trash.push(m.geometry, m.material);
    world.scene.add(this.group);
    world.fx.add(this.sky, this.fx, this.free);

    for (let i = 0; i < look.petals; i++) this.parts.push({ id: `e${i}`, name: `Emitter ${i + 1}`, pos: this.pos.clone(), radius: this.R * 0.11, hull: EMITTER_HULL, hullMax: EMITTER_HULL, alive: true });
    this.parts.push({ id: 'core', name: 'Core', pos: this.pos.clone(), radius: this.R * 0.21, hull: CORE_HULL, hullMax: CORE_HULL, alive: true });
    this.work.add(this.raise());
  }

  /** True once it is all there to look at. */
  get ready() { return this.built; }
  /** Enough emitters left to shoot. */
  get armed() { return this.dying < 0 && this.parts.filter((p) => p.alive && p.id !== 'core').length > this.look.petals - MISFIRE; }
  /** The core can be hit. */
  get exposed() { return this.dying < 0 && !this.parts.some((p) => p.alive && p.id !== 'core'); }
  /** Broken up. The wreckage stays until this is disposed of. */
  get dead() { return this.dying >= DYING; }
  /** Where the beam lands, system space. */
  impact(out = V()): THREE.Vector3 { const a = this.hit.uAim.value; return out.set(a.x, a.y, a.z).applyQuaternion(this.planet.quat).multiplyScalar(this.planet.def.radius).add(this.planet.pos); }

  private *raise(): Generator<void, void> {
    const f = this.form, mat = skin(this.world.lit, this.u);
    yield* f.build();
    if (this.gone) return;
    const mesh = (k: typeof f.main) => {
      const g = k.build(), m = new THREE.Mesh(g, mat);
      // The same buffer under a second name: three reads three numbers of it, the skin all four.
      g.setAttribute('aN4', g.getAttribute('normal'));
      m.frustumCulled = false; m.onBeforeRender = this.sync;
      this.trash.push(g);
      return m;
    };
    this.pose = f.pieces.map(() => ({ p: V(), q: new THREE.Quaternion(), glow: 0 }));
    this.main = mesh(f.main);
    yield;
    this.fine = mesh(f.fine);
    this.group.add(this.main, this.fine);
    yield;
    const mat2 = skin(this.world.lit, this.u, true);
    this.trash.push(mat, mat2);
    this.small = bits().map((b) => {
      const g = new THREE.InstancedBufferGeometry();
      g.setIndex(b.index); for (const n of ['position', 'normal', 'uv', 'aCol', 'aL']) g.setAttribute(n, b.getAttribute(n));
      for (const [n, s] of [['aAt', 4], ['aTurn', 4], ['aSize', 4], ['aTone', 3]] as const) g.setAttribute(n, new THREE.InstancedBufferAttribute(new Float32Array(BITS * s), s).setUsage(THREE.DynamicDrawUsage));
      g.instanceCount = 0;
      const m = new THREE.Mesh(g, mat2); m.frustumCulled = false; m.onBeforeRender = this.sync;
      this.group.add(m); this.trash.push(g);
      return m;
    });
    const S = this.world.pipe.spec.shadow >= 2048 ? 2048 : 1024;
    this.shade = new THREE.WebGLRenderTarget(S, S, { depthBuffer: true, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    this.shade.depthTexture = new THREE.DepthTexture(S, S, THREE.FloatType);
    this.shade.depthTexture.minFilter = this.shade.depthTexture.magFilter = THREE.NearestFilter;
    this.shadeMat = shadowMaterial(this.u);
    this.u.uShadowPx!.value = 1 / S;
    this.built = true;
  }

  /** View-space lights, brought up to date by whichever part is drawn first. */
  private sync = (r: THREE.WebGLRenderer, _s: THREE.Scene, cam: THREE.Camera) => {
    if (this.lastFrame === r.info.render.frame && r.info.render.frame) return;
    this.lastFrame = r.info.render.frame;
    const put = (v: THREE.Vector4, z: number, reach: number) => { t0.set(0, 0, z).applyMatrix4(this.group.matrixWorld).applyMatrix4(cam.matrixWorldInverse); v.set(t0.x, t0.y, t0.z, reach); };
    put(this.u.uCoreV!.value as THREE.Vector4, 0, this.R * 0.62);
    put(this.u.uShotV!.value as THREE.Vector4, this.focus, this.R * 0.7);
    (this.u.uShineV!.value as THREE.Vector3).copy(this.shineDir).applyQuaternion(q0.setFromRotationMatrix(cam.matrixWorldInverse));
  };
  /** How far ahead of the middle the shot gathers. */
  private get focus() { return this.R * 1.78; }

  /** Engine axes to system space, and back. */
  toWorld(p: THREE.Vector3, out: THREE.Vector3) { return out.copy(p).applyQuaternion(this.quat).add(this.pos); }
  toLocal(p: THREE.Vector3, out: THREE.Vector3) { return out.copy(p).sub(this.pos).applyQuaternion(this.inv); }
  /** Where a point of a piece at rest is now, engine axes. */
  private live(i: number, p: THREE.Vector3, out: THREE.Vector3) { const s = this.pose[i]!; return out.copy(p).applyQuaternion(s.q).add(s.p); }

  /** Shots land here. Returns what they did: nothing gets through to the core while an emitter stands. */
  hurt(partId: string, damage: number): 'none' | 'hit' | 'broken' {
    const p = this.parts.find((q) => q.id === partId);
    if (!p?.alive || this.dying >= 0 || (partId === 'core' && !this.exposed)) return 'none';
    p.hull = Math.max(0, p.hull - damage);
    if (p.hull > 0) return 'hit';
    p.alive = false;
    if (partId === 'core') {
      this.dying = 0; this.nextBang = 0;
      this.onEvent?.('dying', p);
      return 'broken';
    }
    const was = this.parts.filter((q) => !q.alive).length, at = p.pos.clone().sub(this.pos), out = at.clone().normalize();
    for (let i = 0; i < 6; i++) this.fires.add(at.clone().addScaledVector(V(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5), this.R * 0.14 * (i ? 1 : 0)), out.clone().multiplyScalar(90 + 120 * Math.random()), this.R * (i ? 0.12 : 0.3) * (0.7 + 0.6 * Math.random()), 3 + 3 * Math.random(), 1.6);
    this.jolt = 1;
    this.onEvent?.('emitter', p);
    if (was === MISFIRE) this.onEvent?.('misfire');
    if (this.exposed) this.onEvent?.('bare');
    return 'broken';
  }
  /** Lightning from the nearest standing emitter (or the bare core) to a point in system space: how it answers. */
  strike(at: THREE.Vector3) {
    let best = -1, bd = Infinity;
    this.parts.forEach((p, i) => { const d = p.pos.distanceTo(at); if (p.alive && d < bd && (p.id !== 'core' || this.exposed)) { bd = d; best = i; } });
    if (best >= 0 && this.dying < 0) { this.strikes = this.strikes.slice(-1); this.strikes.push({ from: best, to: at.clone(), t: 0 }); }
  }

  /** Call before the world is drawn, with the camera in system space. `where` is null once the schedule says it is destroyed. */
  update(dt: number, time: number, where: Where | null, cam: THREE.Vector3) {
    this.time.value = time % 3600;
    if (!this.work.idle) this.work.run(cam.distanceTo(this.pos) < 400e3 ? 9 : 4);
    this.behave(dt, where);
    const d = cam.distanceTo(this.pos), R = this.R, on = this.built && d < 9e6;
    if (this.built) {
      this.arrange(dt);
      if (d < R * 60) this.cast(dt);
      this.scatter(cam);
    }
    this.group.visible = on && !this.hollow;
    if (this.fine) this.fine.visible = d < R * 14;
    planetshine(this.planet, this.pos, this.u.uShineE!.value as THREE.Color, this.shineDir);
    this.light(dt, where, d);
  }

  /** What it is up to: how open, how full, how far along the shot is. */
  private behave(dt: number, w: Where | null) {
    const ph = w?.phase, t = w?.t ?? 0, hot = this.dying < 0 && this.armed;
    let open = 0.04, charge = 0.06, burn = 0;
    if (ph === 'charging') { open = 0.04 + 0.96 * smoothstep(0, 0.8, t) ; charge = 0.06 + 0.94 * Math.pow(t, 1.4); }
    if (ph === 'firing') {
      const s = t * BURN; open = 1; charge = 1;
      burn = smoothstep(0, 2.2, s) * (1 - smoothstep(BURN - 3, BURN - 0.2, s));
    }
    if (ph === 'cooling') { open = w!.spoiled ? 0.45 : lerp(1, 0.04, smoothstep(0.1, 0.8, t)); charge = w!.spoiled ? 0.05 : 0.5 * Math.exp(-t * 9); }
    if (!hot) { burn = 0; if (this.dying < 0) { charge *= 0.25; } }
    if (ph === 'firing' && hot && !this.wasFiring) { this.wasFiring = true; this.onEvent?.('fire'); }
    if (ph !== 'firing') { this.wasFiring = false; this.struck = false; }
    if (this.wasFiring && !this.struck && w!.t * BURN > 2.9 && hot) { this.struck = true; this.onEvent?.('impact'); }
    this.bare += ((this.exposed || this.dying >= 0 ? 1 : 0) - this.bare) * damp(0.35, dt);
    // Big things start and stop slowly. On the first look there is nothing to catch up from.
    this.open += (Math.max(open, this.bare) - this.open) * (this.spin ? damp(0.8, dt) : 1);
    this.charge += (charge - this.charge) * (this.spin ? damp(2.5, dt) : 1);
    this.burn = burn;
    this.jolt *= Math.exp(-dt * 0.9);
    this.spin += dt || 1e-9;
    // Coming and going, it falls in from nowhere and brakes, or the other way about.
    const off = ph === 'arriving' ? (1 - t) ** 5 * 5e6 : ph === 'cooling' && w!.left < 14 ? ((14 - w!.left) / 14) ** 4 * 5e6 : ph === 'travelling' ? 5e8 : 0;
    this.pos.copy(this.home).addScaledVector(this.away, off);
    if (this.dying >= 0) this.die(dt);
  }

  private die(dt: number) {
    const was = this.dying, d = (this.dying += dt), R = this.R;
    if (d < FUSE) {
      // It comes apart from the inside, slowly and then not.
      this.charge = 0.7 + 0.5 * Math.sin(d * d * 0.9) + d / FUSE;
      this.jolt = 0.3 + (d / FUSE) * 0.9;
      if ((this.nextBang -= dt) <= 0 && this.built) {
        this.nextBang = lerp(0.75, 0.13, d / FUSE);
        const i = 1 + Math.floor(Math.random() * (this.form.pieces.length - 1)), at = this.live(i, this.form.pieces[i]!.mid, V()).applyQuaternion(this.quat);
        at.addScaledVector(V(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5), R * 0.35);
        this.fires.add(at, at.clone().normalize().multiplyScalar(160), R * lerp(0.12, 0.34, Math.random() * (0.4 + d / FUSE)), 2.5 + 2 * Math.random(), 1.7);
      }
    }
    if (was < FUSE && d >= FUSE) {
      for (let i = 0; i < 26; i++) { const v = V(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize(); this.fires.add(v.clone().multiplyScalar(R * (i ? 0.25 + 0.9 * Math.random() : 0)), v.multiplyScalar(R * 0.055 * (0.3 + Math.random())), R * (i ? 0.35 + 0.6 * Math.random() : 2), i ? 6 + 7 * Math.random() : 5, i ? 2 : 2.6); }
      this.fires.add(V(), null, R * 26, 9, 1.4, true);
      this.fires.add(V(), null, R * 11, 14, 0.8, true);
      this.onEvent?.('burst');
    }
    if (d >= FUSE) { this.charge = 1.8 * Math.exp(-(d - FUSE) * 0.5); this.jolt = Math.exp(-(d - FUSE)); }
  }

  /** Puts every piece where it belongs this moment. */
  private arrange(dt: number) {
    const P = this.u.uPP!.value as THREE.Vector4[], Q = this.u.uPQ!.value as THREE.Vector4[], R = this.R, T = this.time.value, blown = this.dying - FUSE;
    let petal = -1, em = 0, ring = 0;
    this.form.pieces.forEach((s, i) => {
      const o = this.pose[i]!; o.p.set(0, 0, 0); o.q.identity(); o.glow = 0;
      if (s.kind === 'petal') petal++;
      if (s.kind === 'petal' || s.kind === 'emitter') {
        const part = this.parts[petal]!, limp = part.alive ? 0 : 0.16 * Math.sin(petal * 2.3), a = (this.open * 1.02 + this.bare * 0.32 + limp + 0.012 * Math.sin(T * 0.21 + petal * 1.7) * this.open + this.jolt * 0.02 * Math.sin(T * 11 + petal * 2));
        this.hinge(o, s, a);
        if (s.kind === 'emitter') { em = petal; o.glow = part.alive ? 0.12 + this.charge * (0.9 + 0.2 * Math.sin(T * 9 + petal)) + this.burn * 0.8 : 0; }
      } else if (s.kind === 'ring') {
        const w = RINGS[ring]!, a = this.spin * w + ring * 2 + this.wind * w;
        o.q.setFromUnitVectors(SPIN, t0.copy(s.axis)).premultiply(q0.setFromAxisAngle(t1.set(ring === 1 ? 1 : 0.3, ring === 1 ? 0.2 : 1, 0).normalize(), a)).multiply(q1.setFromAxisAngle(SPIN, a * 2.3));
        ring++;
      } else if (s.kind === 'halo') o.q.setFromAxisAngle(SPIN, this.spin * 0.0021);
      else if (s.kind === 'plate') {
        // The courses breathe apart as it opens, and further once the core is bare.
        const out = (0.012 + 0.05 * this.charge * (0.6 + 0.4 * Math.sin(i * 3.7)) + 0.16 * this.bare) * R; o.p.copy(s.mid).normalize().multiplyScalar(out);
        if (this.jolt > 0.01) o.p.addScaledVector(t0.set(Math.sin(T * 13 + i), Math.sin(T * 11 + i * 2), Math.sin(T * 17 + i * 3)), this.jolt * R * 0.004);
      }
      if (blown > 0) {
        // Everything leaves along its own line, quick at first, tumbling. It never quite stops.
        const h = hash32(i, 77) / 4294967296, h2 = hash32(i, 78) / 4294967296, c = t0.copy(s.mid).applyQuaternion(o.q).add(o.p);
        const dir = t1.copy(c).normalize(); if (s.kind === 'frame') dir.set(0, 0, -0.4); if (s.kind === 'ring') dir.set(h - 0.5, h2 - 0.5, 0.3).normalize();
        const far = R * (s.kind === 'halo' ? 0.5 : 0.75) * (0.5 + h) * (1 - Math.exp(-blown / 7)) + blown * (6 + 16 * h2);
        const ax = t2.set(h - 0.5, h2 - 0.5, Math.sin(i * 9)).normalize(), turn = (h2 * 0.9 + 0.3) * (1 - Math.exp(-blown / 9)) + blown * 0.006 * (h + 0.2);
        q0.setFromAxisAngle(ax, turn);
        // Tumble about its own middle, not the engine's.
        o.p.sub(c).applyQuaternion(q0).add(c).addScaledVector(dir, far); o.q.premultiply(q0);
        o.glow *= Math.exp(-blown);
      }
      P[i]!.set(o.p.x, o.p.y, o.p.z, o.glow); Q[i]!.set(o.q.x, o.q.y, o.q.z, o.q.w);
      if (s.kind === 'emitter') this.toWorld(this.live(i, s.mid, t0), this.parts[em]!.pos);
    });
    // The rings hurry as it fills.
    this.wind += dt * this.charge * 5;
    this.toWorld(t0.set(0, 0, 0), this.parts[this.parts.length - 1]!.pos);
  }
  private hinge(o: Pose, s: Piece, a: number) {
    o.q.setFromAxisAngle(s.axis, a);
    o.p.copy(s.pivot).sub(t0.copy(s.pivot).applyQuaternion(o.q));
  }

  /** The star never moves against it, but its own parts do: its shadow on itself is redrawn a few times a second. */
  private cast(dt: number) {
    this.shadeAge += dt;
    const key = Math.round(this.open * 400) + this.dying;
    if (this.shadeAge < (key !== this.shadeKey ? 0.1 : 0.5) || !this.shade) return;
    this.shadeAge = 0; this.shadeKey = key;
    const r = this.world.renderer, E = this.R * (this.dying > FUSE ? 3.4 : 2.35), cam = new THREE.OrthographicCamera(-E, E, E, -E, 0, E * 2), sun = t0.copy(this.pos).negate().normalize().applyQuaternion(this.inv), sc = new THREE.Scene();
    cam.position.copy(sun).multiplyScalar(E); cam.position.z -= this.R * 0.2;
    cam.up.set(0, 1, 0.01); cam.lookAt(0, 0, -this.R * 0.2); cam.updateMatrixWorld();
    const m = new THREE.Mesh(this.main!.geometry, this.shadeMat!); m.frustumCulled = false; sc.add(m);
    const old = r.getRenderTarget();
    r.setRenderTarget(this.shade); r.clear(); r.render(sc, cam); r.setRenderTarget(old);
    this.u.uShadow!.value = this.shade.depthTexture;
    (this.u.uShadowM!.value as THREE.Matrix4).makeTranslation(0.5, 0.5, 0.5).multiply(new THREE.Matrix4().makeScale(0.5, 0.5, 0.5)).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);
    this.u.uShadowOn!.value = 1;
  }

  /** Where the machinery on one lot stands: kind, place, turn, size, tone and seed, fifteen numbers each. Worked out once. */
  private lay(l: Lot): Float32Array {
    const rng = new Rng(l.seed), side = V().copy(l.up).cross(l.along), quat = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(l.along, l.up, side.clone().negate()));
    // In rows along the plates, thick in some places and bare in others.
    const count = Math.min(420, Math.round(((l.w * l.d) / 3700) * rng.range(0.3, 1.3))), lanes = Math.max(2, Math.round(l.d / 150)), out = new Float32Array(count * 15);
    for (let i = 0; i < count; i++) {
      const kind = rng.weighted([[0, 7], [1, 2], [2, 1.3]] as const), x = (rng.next() - 0.5) * l.w, z = ((Math.floor(rng.next() * lanes) + 0.5 + rng.gauss() * 0.1) / lanes - 0.5) * l.d * 0.94;
      const w = rng.range(9, 26) * (rng.chance(0.14) ? 2.2 : 1), d = rng.range(9, 24) * (rng.chance(0.2) ? 2 : 1), h = kind === 2 ? rng.range(40, 150) : rng.range(5, 26) * (rng.chance(0.08) ? 2.6 : 1), c = rng.chance(0.4) ? this.look.dark : this.look.armour, tone = rng.range(0.6, 1.1);
      const p = t0.copy(l.p).addScaledVector(l.along, x).addScaledVector(side, z).addScaledVector(l.up, -(x * x + (l.bend === this.R ? z * z : 0)) / (2 * l.bend));
      q1.copy(quat).multiply(q0.setFromAxisAngle(t1.set(0, 1, 0), rng.chance(0.5) ? 0 : Math.PI / 2));
      out.set([kind, p.x, p.y, p.z, q1.x, q1.y, q1.z, q1.w, kind === 2 ? 26 : kind === 1 ? w : w * 1.5, h, kind === 2 ? 26 : kind === 1 ? w : d * 1.5, Math.sqrt(c[0] * tone), Math.sqrt(c[1] * tone), Math.sqrt(c[2] * tone), rng.next()], i * 15);
    }
    return out;
  }
  /** Small machinery on the armour round the camera. */
  private scatter(cam: THREE.Vector3) {
    const at = this.toLocal(cam, V());
    if (at.length() > this.R * 3.4 || this.dying > FUSE) { for (const m of this.small) m.visible = false; return; }
    if (at.distanceToSquared(this.bitsAt) < 160 * 160) return;
    this.bitsAt.copy(at);
    const n = [0, 0, 0], eye = this.pose.map((o) => at.clone().sub(o.p).applyQuaternion(q0.copy(o.q).invert())), near: { i: number; d: number }[] = [];
    this.form.lots.forEach((l, i) => { const d = eye[l.piece]!.distanceTo(l.p) - Math.hypot(l.w, l.d) / 2; if (d < NEAR) near.push({ i, d }); });
    near.sort((a, b) => a.d - b.d);
    const buf = this.small.map((m) => ['aAt', 'aTurn', 'aSize', 'aTone'].map((a) => m.geometry.getAttribute(a) as THREE.InstancedBufferAttribute));
    const raw = buf.map((q) => q.map((a) => a.array) as [Float32Array, Float32Array, Float32Array, Float32Array]);
    // A few new lots at a time: at speed the nearest come first and the rest soon after.
    let fresh = 6;
    for (const { i: li } of near) {
      const l = this.form.lots[li]!;
      let b = this.laid[li];
      if (!b) { if (!fresh--) { this.bitsAt.x += 1e6; break; } b = this.laid[li] = this.lay(l); }
      const e = eye[l.piece]!;
      for (let i = 0; i < b.length; i += 15) {
        const k = b[i]!, m = n[k]!, dx = b[i + 1]! - e.x, dy = b[i + 2]! - e.y, dz = b[i + 3]! - e.z, d = Math.sqrt(dx * dx + dy * dy + dz * dz);
        if (m >= BITS || d > NEAR) continue;
        n[k] = m + 1;
        const [A, T, S, C] = raw[k]!, j = m * 4;
        A[j] = b[i + 1]!; A[j + 1] = b[i + 2]!; A[j + 2] = b[i + 3]!; A[j + 3] = l.piece;
        T[j] = b[i + 4]!; T[j + 1] = b[i + 5]!; T[j + 2] = b[i + 6]!; T[j + 3] = b[i + 7]!;
        S[j] = b[i + 8]!; S[j + 1] = b[i + 9]! * smoothstep(NEAR, NEAR * 0.72, d); S[j + 2] = b[i + 10]!; S[j + 3] = b[i + 14]!;
        C[m * 3] = b[i + 11]!; C[m * 3 + 1] = b[i + 12]!; C[m * 3 + 2] = b[i + 13]!;
      }
    }
    this.small.forEach((m, i) => { m.geometry.instanceCount = n[i]!; m.visible = n[i]! > 0; for (const a of buf[i]!) { a.clearUpdateRanges(); a.addUpdateRange(0, n[i]! * a.itemSize); a.needsUpdate = true; } });
  }

  /** Everything that shines. */
  private light(dt: number, w: Where | null, d: number) {
    const R = this.R, T = this.time.value, c = this.charge, blown = this.dying - FUSE, out = blown > 0 ? Math.exp(-blown * 0.35) : 1, em = this.ember.value, F = this.focus;
    // The shot only gathers late in the charge.
    const gather = this.dying < 0 && this.armed && (w?.phase === 'charging' || w?.phase === 'firing') ? smoothstep(0.12, 1, c) : 0, beat = 1 + 0.1 * Math.sin(T * 7.3) * Math.sin(T * 3.1), burn = this.burn * beat;
    // The place where it was goes on glowing for a few minutes.
    const u = this.u, dead = this.dying >= 0, smoulder = blown > 0 ? Math.exp(-blown / 150) : 0;
    u.uCharge!.value = clamp(c * 0.8 + burn * 0.5, 0, 1.8) * out;
    u.uLife!.value = blown > 0 ? 0.13 + Math.exp(-blown * 0.6) * (0.6 + 0.4 * Math.sin(T * 23)) : dead ? 0.6 + 0.4 * Math.sin(T * 19) * Math.sin(T * 7) : 1;
    u.uCoreE!.value = (1.6 + 5.5 * c + 5 * this.bare * (0.8 + 0.2 * Math.sin(T * 5))) * out + 2.5 * smoulder * (0.8 + 0.2 * Math.sin(T * 3.1) * Math.sin(T * 1.7));
    u.uOpen!.value = blown > 0 ? 2 : saturate(this.open);
    u.uShotE!.value = gather * gather * 7 * beat + burn * 26;
    this.heat.value = blown > 0 ? 0 : 0.12 + c * 0.9 + burn * 0.5;
    this.core.visible = blown < 0.4;
    const s = gather * (0.35 + 0.65 * c) * (1 + 0.05 * Math.sin(T * 31)) * (1 + burn * 0.5);
    this.shot.visible = s > 0.03; this.shot.scale.setScalar(Math.max(s, 0.01)); this.shot.position.set(0, 0, F); this.shotHeat.value = 1 + 0.8 * burn;
    this.haze.uHaze.value[0]!.set(0, 0, 0, R * 0.26); this.haze.uHaze.value[1]!.set(0, 0, F, R * 0.2);
    this.haze.uHazeE.value.set((0.05 + 0.16 * c + 0.12 * this.bare) * out + 0.06 * smoulder, gather * gather * 0.13 * beat + burn * 0.4);
    this.hazeM.visible = d < R * 200 && out + smoulder > 0.02;
    const live = this.built && !(w?.phase === 'travelling');
    this.fx.visible = this.free.visible = live;

    // Emitters feed the gathering point; the gathering point feeds the planet.
    this.beams.reset(); this.lights.reset(); this.flares.reset();
    const hole = this.impact(V()), end = this.toLocal(hole, V()), sec = w?.phase === 'firing' ? w.t * BURN : 0;
    t1.set(0, 0, F);
    if (this.built && this.dying < FUSE) this.parts.forEach((p) => {
      if (p.id === 'core' || !p.alive) return;
      const a = this.toLocal(p.pos, V()), k = p.hull / p.hullMax;
      this.beams.add(a, t1, R * (0.006 + 0.012 * burn), smoothstep(0.55, 1, gather) * 0.35 * (0.8 + 0.2 * Math.sin(T * 13 + a.x)) + burn * 0.8, 1, 0.5);
      const g = 1.5 + 26 * c * c + 22 * burn; this.lights.add(a.x, a.y, a.z, R * (0.16 + 0.24 * c), em.r * g, em.g * g, em.b * g, k < 0.5 && !dead ? 0.3 : 0);
    });
    if (burn > 0) {
      const reach = saturate((sec - 2.1) / 0.8);
      if (reach > 0) this.beams.add(t1, end, R * 0.21 * (0.25 + 0.75 * burn), burn, reach, 1);
      const g = 26 * burn; this.lights.add(0, 0, F, R * 2.6, em.r * g + 4, em.g * g + 4, em.b * g + 4);
    } else if (gather > 0.3) { const g = 10 * gather * gather; this.lights.add(0, 0, F, R * 1.1, em.r * g, em.g * g, em.b * g); }
    // Beacons on the halo and the stem, slow and out of step. Nobody is meant to see them.
    if (this.built && blown < 0 && d < R * 30) this.form.pieces.forEach((s, i) => { if (s.kind === 'halo') { this.live(i, s.mid, t0); this.lights.add(t0.x, t0.y, t0.z, R * 0.05, 5, 5.4, 6, 1.1 + i * 0.13); } });
    if (this.dying >= 0 && blown < 6) { const g = blown > 0 ? 300 * Math.exp(-blown * 1.3) : (this.dying / FUSE) ** 2 * 40 * (0.7 + 0.3 * Math.sin(T * 29)); this.lights.add(0, 0, 0, R * (blown > 0 ? 9 : 2.2), em.r * g + g * 0.4, em.g * g + g * 0.4, em.b * g + g * 0.4); }
    // The wound, as seen from far off.
    const since = w && w.fires <= 0 && !(w.spoiled && !this.struck) ? -w.fires : -1, hot = burn > 0 ? smoothstep(2.8, 5, sec) * burn : 0;
    if (w) this.hit.uAim.value.set(w.aim[0], w.aim[1], w.aim[2], clamp(100e3 / this.planet.def.radius, 0.1, 0.23));
    this.hit.uSince.value = since; this.hit.uBurn.value = hot + (since > BURN - 3 && since < 200 ? 0.35 * Math.exp(-(since - BURN + 3) / 14) * (1 - hot) : 0);
    this.skyM.quaternion.copy(this.planet.quat);
    this.sky.visible = since > 2 && since < 95;
    if (hot > 0) {
      const r = this.planet.def.radius, up = t2.copy(hole).sub(this.planet.pos).normalize(), g = 17 * hot; t0.copy(hole).addScaledVector(up, r * 0.035).sub(this.pos);
      this.flares.add(t0.x, t0.y, t0.z, r * 0.5, em.r * g + 5 * hot, em.g * g + 5 * hot, em.b * g + 5 * hot);
      // What used to be ground goes up, and keeps going.
      if ((this.nextPlume -= dt) <= 0) {
        this.nextPlume = 0.55;
        const v = V(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).addScaledVector(up, 1.5).normalize().multiplyScalar(r * (0.004 + 0.008 * Math.random()));
        this.fires.add(t0.copy(hole).sub(this.pos).addScaledVector(v, 1.5), v, r * (0.05 + 0.07 * Math.random()), 11 + 7 * Math.random(), 2.1);
      }
    }
    // Seen from the other side of the system it is one ember among the stars.
    if (d > 2.2e6 && this.dying < 0) { const g = clamp(9e6 / d, 0.15, 1) * (1.4 + 4 * c); this.flares.add(0, 0, 0, d * 0.009, em.r * g, em.g * g, em.b * g); }
    this.beams.flush(); this.lights.flush(); this.flares.flush();
    this.fires.update(dt);
    this.crackle(dt, gather, d);
  }

  private crackle(dt: number, gather: number, d: number) {
    const mad = this.dying >= 0 && this.dying < FUSE ? 1 : 0, power = Math.max(gather, this.bare * 0.5, mad), R = this.R, B = this.bolts, N = this.look.petals;
    B.mesh.visible = this.built && this.dying < FUSE && d < R * 60 && (power > 0.05 || this.strikes.length > 0);
    if (!B.mesh.visible) { this.strikes.length = 0; return; }
    this.boltAt += dt;
    const tips = this.parts.filter((p) => p.id !== 'core').map((p) => ({ at: this.toLocal(p.pos, V()), alive: p.alive }));
    for (let b = 0; b < B.cap - 4; b++) {
      B.dim(b, Math.exp(-dt * 7));
      // Each path lives a tenth of a second or so.
      if (Math.floor((this.boltAt + b * 0.037) * 9) === Math.floor((this.boltAt - dt + b * 0.037) * 9) && dt < 0.09 && dt > 0) continue;
      const i = b % N, a = tips[i]!, c = tips[(i + 1) % N]!, r = Math.random(), go = r < 0.25 + 0.75 * power;
      if (b < N) B.path(b, a.at, c.at, 60, go && a.alive && c.alive && !mad ? power * (0.3 + r) : 0, 0.13);
      else if (b < N * 2) B.path(b, a.at, t0.set(0, 0, this.focus), 75, go && a.alive && !mad ? power * power * (0.3 + 1.1 * r) : 0, 0.1);
      else {
        // Off the ember, to whatever is nearest.
        const s = this.form.pieces[1 + Math.floor(Math.random() * (this.form.pieces.length - 1))]!, u = t0.copy(s.mid).normalize();
        if (s.kind === 'ring') u.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize();
        const far = R * (mad ? 1.05 : 0.45 + 0.35 * Math.random());
        B.path(b, t1.copy(u).multiplyScalar(R * 0.2), t2.copy(u).addScaledVector(V(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5), 0.7).normalize().multiplyScalar(far), 34, r < 0.2 + power * 0.7 ? 0.25 + power * r : 0, 0.2);
      }
    }
    for (let i = 0; i < 4; i++) {
      const b = B.cap - 4 + i, s = this.strikes[i >> 1];
      if (!s) { B.dim(b, 0); continue; }
      const p = this.parts[s.from]!; this.toLocal(p.pos, t1);
      B.path(b, t1, this.toLocal(s.to, t2), i & 1 ? 22 : 45, (i & 1 ? 0.5 : 1.3) * Math.exp(-s.t * 4), 0.07);
    }
    for (const s of this.strikes) s.t += dt;
    this.strikes = this.strikes.filter((s) => s.t < 0.55);
    B.flush();
  }

  /** Metres to the ball that holds all of it, system space. Cheap: for speed limits and for far away. */
  gap(p: THREE.Vector3): number { return p.distanceTo(this.pos) - this.radius * (this.dying > FUSE ? 2 : 1); }

  /** Metres to the nearest solid part, system space, negative inside it. Knows the gaps: one can fly in between the petals. */
  clearance(p: THREE.Vector3): number {
    const at = this.toLocal(p, V()), R = this.R, L = at.length();
    if (!this.built || L > R * 3.2) return Math.max(L - R * 2.4, L > R * 3.2 ? 0 : L - R * 1.6);
    let d = this.dying > FUSE ? Infinity : L - R * 0.2;
    const e = V(), n = V();
    for (const [i, s] of this.form.pieces.entries()) {
      const o = this.pose[i]!;
      e.copy(at).sub(o.p).applyQuaternion(q0.copy(o.q).invert());
      if (s.kind === 'emitter') { d = Math.min(d, e.distanceTo(s.mid) - R * 0.07); continue; }
      if (s.kind === 'frame') {
        for (const r of this.form.rods) { const l = n.copy(r.b).sub(r.a), k = clamp(t0.copy(e).sub(r.a).dot(l) / l.lengthSq(), 0, 1); d = Math.min(d, t0.copy(r.a).addScaledVector(l, k).distanceTo(e) - r.r); }
        continue;
      }
      if (s.band) {
        const b = s.band; let a = Math.atan2(e.y, e.x) / TAU; if (a < 0) a++;
        if (a < b.a0 || a > b.a1) { const u = (x: number) => Math.min(Math.abs(a - x), 1 - Math.abs(a - x)); a = u(b.a0) < u(b.a1) ? b.a0 : b.a1; }
        n.set(Math.cos(a * TAU), Math.sin(a * TAU), 0);
        const r = e.x * n.x + e.y * n.y - b.r, z = e.z - (s.kind === 'halo' ? -0.16 * R : 0), k = Math.abs(-e.x * n.y + e.y * n.x), qr = Math.abs(r) - b.t / 2 - 0.02 * R, qz = Math.abs(z) - b.w;
        d = Math.min(d, Math.hypot(Math.max(qr, 0), Math.max(qz, 0), k) + (k < 1 ? Math.min(Math.max(qr, qz), 0) : 0));
        continue;
      }
      if (e.distanceTo(s.mid) - s.size * 1.6 > d) continue;
      // Nearest point of the sheet, by stepping a and b toward it. The sheets are gentle, so it settles at once.
      const S = s.sheet!; let a = 0.5, b = 0;
      for (let k = 0; k < 6; k++) {
        S.at(a, b, -S.T / 2, n); const h = 0.02; t0.copy(e).sub(n);
        S.at(a + h, b, -S.T / 2, t1).sub(n); S.at(a, b + h, -S.T / 2, t2).sub(n);
        a = clamp(a + (h * t0.dot(t1)) / t1.lengthSq(), 0, 1); b = clamp(b + (h * t0.dot(t2)) / t2.lengthSq(), -1, 1);
      }
      const whole = S.mask[Math.min(S.na - 1, Math.floor(a * S.na)) * S.nb + Math.min(S.nb - 1, Math.floor(((b + 1) / 2) * S.nb))];
      S.at(a, b, -S.T / 2, n); S.at(a, b, 1, t1).sub(n).normalize(); t0.copy(e).sub(n);
      const up = t0.dot(t1), flat = Math.sqrt(Math.max(0, t0.lengthSq() - up * up)), q = Math.abs(up) - S.T / 2 - 0.02 * R;
      d = Math.min(d, (flat < 5 ? q : Math.hypot(flat, Math.max(q, 0))) + (whole ? 0 : R * 0.06));
    }
    return d;
  }

  dispose() {
    this.gone = true;
    this.work.clear();
    this.world.scene.remove(this.group);
    this.world.fx.remove(this.fx, this.free, this.sky);
    this.lights.dispose(); this.flares.dispose();
    for (const t of this.trash) t.dispose();
    this.shade?.depthTexture?.dispose(); this.shade?.dispose(); this.shadeMat?.dispose();
    this.u.uShadow!.value = null; this.u.uShadowOn!.value = 0;
  }
}

import * as THREE from 'three';
import './unseen';
import { FxFollow } from './life-mesh';
import { Scaler } from './scaler';
import { Judge, learn, type Lesson, type Tier } from './tier';
import { inTown } from './weather';
import { damp, saturate, smoothstep } from '../core/math';
import { generateSystem } from '../universe/system';
import type { StarRef, SystemDef } from '../universe/types';
import { BuildPool } from '../workers/pool';
import { paintCity } from './city';
import { soundSums } from './sums';
import { NEAR, canTurn, eyeSource, openCard, turned } from './depth';
import { Sky, StarBody, bakeGalaxyMap } from './celestial';
import { FloraKit } from './flora';
import { makeLit } from './lit';
import { Daylight } from './daylight';
import { FarShade } from './farshade';
import { FAR, Pipeline, type PlanetView, type Quality } from './pipeline';
import { PlanetBody } from './planet';
import type { Grain } from './early';
import { detailTexture, volumeTexture, type SharedTextures } from './textures';

/** Light bouncing about a station hall. */
const ROOM = new THREE.Color(1.5, 1.38, 1.22);

/**
 * The visible universe around the player. The camera never leaves the origin: everything else is
 * placed relative to it from double-precision positions, so a pebble and a planet both stay steady.
 */
export class World {
  readonly renderer: THREE.WebGLRenderer;
  readonly pipe: Pipeline;
  readonly scene = new THREE.Scene();
  readonly fx = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(62, 1, NEAR, FAR);
  readonly pool = new BuildPool();
  readonly tex: SharedTextures;
  readonly sky: Sky;
  /** How much of the night sky there is to be seen, 0 to 1: for whoever is putting it out. */ night = 1;
  readonly sun = new THREE.DirectionalLight(0xffffff, 1);
  /** Shadows past the reach of the sharp ones. Left out on low, for good: adding a light later would compile everything again. */
  readonly far: FarShade | null;
  readonly lamp = new THREE.SpotLight(0xfff2dd, 0, 140, 0.5, 0.6, 1.4);
  sys!: SystemDef;
  star!: StarBody;
  planets: PlanetBody[] = [];
  /** Real camera position in system space, metres. */
  readonly camPos = new THREE.Vector3();
  nearest!: PlanetBody;
  /** Light and air at the nearest body, for things that travel between worlds: the ship, the player's props. */
  readonly lit = makeLit();
  /** The same for the player's own ship and body, which can be under a roof. */
  readonly self = makeLit();
  /** 0 under the sky to 1 inside a station. */
  indoors = 0;
  /** Under the ground, or as good as: nothing outside is drawn, and `glow` is all the light there is. */
  sealed: THREE.Color | null = null;
  /** A sun of its own in there, if it has one: `dir` towards it, system space. */
  sealedSun: { dir: THREE.Vector3; color: THREE.Color } | null = null;
  private hid = new Set<THREE.Object3D>();
  /** What the eye settles on in there, if the room knows better than the hour of the day does. */
  eye: number | null = null;
  /** Tighter, crisper shadows when walking. */
  onFoot = false;
  time = 0;
  private viewRot = new THREE.Matrix4();
  autoScale = true;

  constructor(canvas: HTMLCanvasElement, readonly quality: Quality, grain?: Grain, readonly least = false, private lesson: Lesson | null = null) {
    this.scaler = new Scaler(lesson?.rung);
    const context = openCard(canvas), turn = canTurn(context);
    this.renderer = new THREE.WebGLRenderer({ canvas, context, antialias: false, reversedDepthBuffer: turn, logarithmicDepthBuffer: !turn, stencil: false });
    soundSums(this.renderer.getContext() as WebGL2RenderingContext, eyeSource(turned(this.renderer)));
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.autoClear = false;
    this.renderer.info.autoReset = false;
    this.renderer.setClearColor(0, 1);
    // Asking whether each shader came out right makes the browser stop and wait for it. Only worth it while they are being written.
    this.renderer.debug.checkShaderErrors = import.meta.env.DEV;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.tex = { detail: detailTexture(grain?.detail), volume: volumeTexture(grain?.volume) };
    // How hard the card looks at ground seen at a slant. It is what most of the picture is made of.
    if (quality === 'low') this.tex.detail.anisotropy = least ? 2 : 4;
    this.pipe = new Pipeline(this.renderer, this.tex, quality, least);
    this.fine = { splitK: this.pipe.spec.splitK, grass: this.pipe.spec.grass };
    this.spare = least; this.thin();
    const gal = bakeGalaxyMap(this.renderer, quality === 'low' ? 1024 : 2048);
    if (this.pipe.spec.far) FloraKit.reach = 420;
    this.sky = new Sky(this.renderer, gal, this.tex, this.pipe.spec);
    this.scene.add(this.sky.box, this.sky.points, this.sun, this.sun.target, this.lamp, this.lamp.target);
    this.far = this.pipe.spec.far ? new FarShade(this.pipe.spec.far) : null;
    if (this.far) this.scene.add(this.far.light, this.far.light.target);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(this.pipe.spec.shadow, this.pipe.spec.shadow);
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.06;
    this.sun.shadow.radius = 2.2;
    this.resize();
  }

  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const area = w * h * dpr * dpr;
    // Cap internal resolution near 1440p; past that the pixels cost more than they show.
    const cap = Math.min(1, Math.sqrt(3.9e6 / area));
    const s = dpr * cap * this.pipe.spec.scale * this.scaler.scale;
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(Math.floor(w * s), Math.floor(h * s), false);
    this.pipe.setSize(w * s, h * s);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.sky.setPixelRatio(Math.max(0.8, (h * s) / 1080));
  }

  loadSystem(star: StarRef) {
    if (this.star) {
      this.scene.remove(this.star.group);
      this.star.dispose();
    }
    this.sky.moveTo(star.pos, star);
    this.build(star);
    this.star = new StarBody(this.sys, this.sky.cube.texture);
    this.scene.add(this.star.group);
  }
  /** The worlds again, after something has happened to one of them. The star and the sky are as they were. */
  rebuild() { this.build(this.sys.star); }
  private build(star: StarRef) {
    for (const p of this.planets) {
      this.scene.remove(p.group);
      p.dispose();
    }
    this.sys = generateSystem(star);
    this.pool.setSystem(this.sys.planets);
    const col = new THREE.Color(...star.color);
    this.planets = this.sys.planets.map((d) => new PlanetBody(d, col, star.lum, this.tex, this.pipe.spec));
    for (const p of this.planets) {
      p.spin(this.time);
      this.scene.add(p.group);
    }
    this.nearest = this.planets[0]!;
    for (const p of this.planets) paintCity(this, p);
  }

  spinPlanets(time: number) {
    this.time = time;
    for (const p of this.planets) p.spin(time);
  }

  findNearest(pos: THREE.Vector3): PlanetBody {
    let best = this.planets[0]!, bd = Infinity;
    for (const p of this.planets) {
      const d = pos.distanceTo(p.pos) / p.def.radius;
      if (d < bd) {
        bd = d;
        best = p;
      }
    }
    return best;
  }

  /** Lines everything up for a camera at `pos` looking along `quat`. */
  private dry = new THREE.Vector4();
  /** Metres of sea over the camera, 0 in the dry. */
  get deep() { const n = this.nearest; return n?.def.ocean && !this.sealed ? Math.max(0, -n.view.alt) : 0; }
  /** How far into a town the camera is, 0 to 1. */
  town = 0;
  private spot = new THREE.Vector3();
  place(pos: THREE.Vector3, quat: THREE.Quaternion, focus: THREE.Vector3, dt: number) {
    this.camPos.copy(pos);
    this.camera.position.set(0, 0, 0);
    this.camera.quaternion.copy(quat);
    this.camera.updateMatrixWorld();
    this.viewRot.copy(this.camera.matrixWorldInverse);
    this.nearest = this.findNearest(pos);
    for (const p of this.planets) p.update(pos, this.viewRot, this.time, this.pool, p === this.nearest);
    for (const k of ['uPC', 'uSunV', 'uSunE', 'uTau', 'uSkyAmb', 'uStarAmb'] as const) (this.lit[k].value as THREE.Vector3).copy(this.nearest.lit[k].value as THREE.Vector3);
    const over = pos.distanceTo(this.nearest.pos) - this.nearest.def.radius;
    this.town = over < 9000 ? inTown(this.nearest, this.nearest.toLocal(pos, this.spot)) * smoothstep(9000, 2500, over) : 0;
    this.lit.uTown.value = this.self.uTown.value = this.nearest.lit.uTown.value = this.town;
    this.lit.uPR.value = this.nearest.lit.uPR.value;
    this.lit.uSea.value.copy(this.nearest.lit.uSea.value); this.self.uSea.value.copy(this.sealed ? this.dry : this.nearest.lit.uSea.value);
    this.lit.uAtmoH.value = this.nearest.lit.uAtmoH.value;
    for (const k of ['uPC', 'uSunV', 'uSunE', 'uTau', 'uSkyAmb', 'uStarAmb'] as const) (this.self[k].value as THREE.Vector3).copy(this.lit[k].value as THREE.Vector3);
    this.self.uPR.value = this.lit.uPR.value;
    this.self.uAtmoH.value = this.lit.uAtmoH.value;
    this.self.uSunE.value.multiplyScalar(1 - this.indoors);
    this.self.uStarAmb.value.lerp(ROOM, this.indoors);
    if (this.sealed) {
      for (const p of this.planets) p.group.visible = false;
      // Whatever glows and drifts about out there is not in here either.
      for (const q of this.fx.children) if (q instanceof FxFollow && q.visible) { q.visible = false; this.hid.add(q); }
      this.self.uSunE.value.set(0, 0, 0); this.self.uSkyAmb.value.set(0, 0, 0); this.self.uStarAmb.value.set(this.sealed.r, this.sealed.g, this.sealed.b);
      const L = this.sealedSun; if (L) { this.self.uSunE.value.copy(L.color); this.self.uSunV.value.copy(L.dir).transformDirection(this.viewRot); this.self.uTau.value.set(0, 0, 0); this.self.uPC.value.set(0, -1e9, 0); this.self.uPR.value = 1; }
    }
    else if (this.deep > 0.12) { for (const q of this.fx.children) if (q instanceof FxFollow && !q.wet && q.visible) { q.visible = false; this.hid.add(q); } }
    else if (this.hid.size) { for (const q of this.hid) q.visible = true; this.hid.clear(); }
    this.sky.box.visible = this.sky.points.visible = this.star.group.visible = !this.sealed;
    this.pool.pump();
    this.star.update(pos, this.time);
    this.placeSun(pos, focus);
    this.shine();
    this.expose(pos, dt);
    this.finish(pos, dt);
  }

  /** Radius of the ship being flown, so that its shadow covers it. */
  girth = 10;
  private anchor = new THREE.Vector3();
  private placeSun(cam: THREE.Vector3, focus: THREE.Vector3) {
    const n = this.nearest, S = this.sealed && this.sealedSun ? this.sealedSun.dir : n.sunDir;
    const alt = focus.distanceTo(n.pos) - n.def.radius;
    const span = this.onFoot ? 30 : Math.max(alt < 12_000 ? 70 : 26, this.girth);
    const c = this.sun.shadow.camera;
    if (c.right !== span) {
      c.left = c.bottom = -span;
      c.right = c.top = span;
      c.near = 1;
      c.far = 700;
      c.updateProjectionMatrix();
    }
    // Snap to whole shadow texels in the planet's frame so edges do not crawl as you walk.
    const local = n.toLocal(focus, new THREE.Vector3());
    if (local.distanceToSquared(this.anchor) > 400 * 400) this.anchor.copy(local);
    const d = local.sub(this.anchor).applyQuaternion(n.quat);
    const z = S, x = new THREE.Vector3(0, 1, 0).cross(z).normalize(), y = z.clone().cross(x);
    const t = (span * 2) / this.sun.shadow.mapSize.x;
    const dx = d.dot(x), dy = d.dot(y);
    const target = focus.clone().sub(cam).addScaledVector(x, Math.round(dx / t) * t - dx).addScaledVector(y, Math.round(dy / t) * t - dy);
    this.sun.target.position.copy(target);
    this.sun.position.copy(target).addScaledVector(S, 350);
    this.sun.target.updateMatrixWorld();
    this.far?.place(n, cam, focus, this.onFoot ? 380 : 900, alt < 5000 && this.indoors < 0.5 && !n.giant && !this.pipe.mute.has('far'), this.town > 0.1 && this.onFoot ? 2 : 6);
  }

  /** The colour alone: how much of the world is lit and how big it looks is worked out where the light falls. */
  private shine() {
    const c = this.self.uShine.value, d = this.nearest.def, b = d.bands[1] ?? d.palette.low, k = d.clouds?.coverage ?? 0;
    c.setRGB(b[0] * 0.7 + 0.1 + k * 0.25, b[1] * 0.7 + 0.12 + k * 0.25, b[2] * 0.7 + (d.ocean ? 0.22 : 0.09) + k * 0.25).multiplyScalar(1.6 * (1 - this.indoors));
  }

  private day = new Daylight();
  private wasAt = new THREE.Vector3();
  private wasOn: PlanetBody | null = null;
  /** Metres from the eye that belong to the player: their ship, their car. Nothing in there is ever smeared. */
  keep = 0;
  /** 0 to 1: how much of a rush the player should feel. */
  rush = 0;
  /** Up from the floor the player is on, when that is not the planet's idea of it. */
  floorUp: THREE.Vector3 | null = null;
  private go = new THREE.Vector3();
  /** Everything the last passes over the picture want to know. */
  private finish(pos: THREE.Vector3, dt: number) {
    const f = this.pipe.finish, n = this.nearest, up = this.spot.copy(pos).sub(n.pos), r = up.length(), near = 1 - smoothstep(0.02, 0.2, (r - n.def.radius) / n.def.radius);
    up.divideScalar(r);
    const mu = up.dot(n.sunDir), sunlit = this.sealed && this.eye !== null ? 0 : smoothstep(-0.12, 0.2, mu) * near;
    f.up.copy(this.indoors > 0.5 && this.floorUp ? this.floorUp : up).transformDirection(this.viewRot);
    for (const l of [this.lit, this.self, n.lit]) l.uUpV.value.copy(f.up);
    f.sun.copy(n.sunDir).transformDirection(this.viewRot);
    this.day.update(this);
    f.sky.copy(this.day.uSkyAmb.value).add(n.view.starAmb).multiplyScalar(0.3183 * (1 - 0.7 * this.indoors));
    f.glow.copy(this.day.uSunE.value).multiplyScalar(0.12);
    // By day the picture is let up to where white things are white; by night it stays a night.
    f.gain = 1.18 + 0.42 * sunlit * (n.giant ? 0.3 : 1) - 0.12 * this.indoors;
    f.warm = smoothstep(0.45, 0.02, mu) * sunlit * (1 - this.indoors);
    f.shafts = this.airDensity(pos) * smoothstep(-0.06, 0.02, mu) * (1 - this.indoors) * (0.16 + 0.12 * smoothstep(0.6, 0.1, mu));
    // How far the ground has gone by since the last frame, as it would look in an exposure of a hundredth of a second.
    const here = n.toLocal(pos, this.anchor2);
    if (dt > 0.001) {
      if (this.wasOn === n && here.distanceTo(this.wasAt) < 6000 * dt) this.go.copy(here).sub(this.wasAt).multiplyScalar(0.0105 / dt).applyQuaternion(n.quat).applyMatrix4(this.viewRot);
      else this.go.set(0, 0, 0);
      this.wasAt.copy(here); this.wasOn = n;
    }
    f.go.copy(this.go).multiplyScalar(this.rush * (1 - smoothstep(2500, 6000, r - n.def.radius)));
    f.keep = this.keep;
  }
  private anchor2 = new THREE.Vector3();

  /** Eye adaptation from sun height and air, rather than reading pixels back. */
  private expose(pos: THREE.Vector3, dt: number) {
    const n = this.nearest;
    const r = pos.distanceTo(n.pos), alt = r - n.def.radius;
    const mu = pos.clone().sub(n.pos).divideScalar(r).dot(n.sunDir);
    const near = 1 - smoothstep(n.def.radius * 0.02, n.def.radius * 0.35, alt);
    const day = smoothstep(-0.12, 0.22, mu);
    // In town the eye settles on the shady side of the street.
    let ground = 2.3 * (1 - day) + (0.6 + 0.14 * this.town) * day;
    // The eye opens as the light goes with depth, as it does at dusk.
    if (this.deep > 0) ground += (1.9 - ground) * (1 - Math.exp(-this.deep * n.lit.uSea.value.y * 0.75)) * day;
    const base = 0.36 + 0.2 * this.indoors;
    const target = this.sealed && this.eye !== null ? this.eye : base + (ground - base) * near * (n.giant ? 0.3 : 1);
    this.pipe.exposure += (target - this.pipe.exposure) * (dt > 0 ? damp(1.6, dt) : 1);
    // Daylight drowns the stars.
    this.sky.brightness.value = this.night * (1 - 0.96 * smoothstep(-0.1, 0.12, mu) * Math.sqrt(this.airDensity(pos)));
  }

  /** Bodies whose air, sea or clouds are worth compositing, far to near. */
  private views(): PlanetView[] {
    if (this.sealed) return [];
    return this.planets
      .filter((p) => (p.def.atmosphere || p.def.ocean) && p.def.radius / p.group.position.length() > 0.0025)
      .sort((a, b) => b.group.position.length() / b.def.radius - a.group.position.length() / a.def.radius)
      .slice(-2)
      .sort((a, b) => b.group.position.length() - a.group.position.length())
      .map((p) => p.view);
  }

  draw() {
    this.renderer.info.reset();
    if (this.deep > 0) {
      const u = this.nearest.view.under, L = this.lamp, on = L.intensity > 0;
      u.uTorch.value.set(L.position.x, L.position.y, L.position.z, L.intensity);
      if (on) { const d = this.spot.copy(L.target.position).sub(L.position).normalize(); u.uTorchD.value.set(d.x, d.y, d.z, Math.cos(L.angle)); }
    }
    this.shade();
    this.pipe.render(this.scene, this.fx, this.camera, this.views(), this.time);
    this.renderer.shadowMap.autoUpdate = true;
  }

  /** How far out, and how many, of the things a town is made of: a share of what the quality says. */
  get lean() { return this.least ? 0.62 : 1; }
  /** Whether to do with fewer of everything: on low and on least. `lean` is a number and never nothing, so it is no good for asking. */
  get thrifty() { return this.quality === 'low'; }
  get tier(): Tier { return this.least ? 'least' : this.quality; }
  /** In a room with no sun in it: nothing there casts a shadow that anybody could see, so none is drawn. */ shut = false;
  /** Shadows are a second drawing of everything near. Where time is short, somebody on foot gets a new one every other frame. */
  private spare = false; private cast = false; private castOn: PlanetBody | null = null; private castAt = new THREE.Vector3(); private shift = new THREE.Matrix4();
  private shade() {
    if (this.shut && this.sealed && !this.sealedSun && this.sun.shadow.map) { this.cast = false; this.renderer.shadowMap.autoUpdate = false; return; }
    const n = this.nearest, here = n.toLocal(this.camPos, this.spot), step = here.distanceTo(this.castAt), old = this.cast && this.spare && this.onFoot && !this.sealed && this.castOn === n && step < 0.35 && this.sun.shadow.map;
    this.cast = !old; this.renderer.shadowMap.autoUpdate = !old;
    // The world is drawn as seen from the eye, so last frame's shadows are out by as far as the eye has gone since.
    if (old) { const d = here.clone().sub(this.castAt).applyQuaternion(n.quat); this.sun.shadow.matrix.multiply(this.shift.makeTranslation(d.x, d.y, d.z)); }
    else { this.castAt.copy(here); this.castOn = n; }
  }

  /** A frame took `ms`: trades how fine the picture is for how smoothly it moves, and back. */
  adapt(ms: number) {
    if (!this.autoScale || document.hidden || ms > 400) return;
    const l = this.lesson, turned = this.scaler.feed(ms);
    if (l && this.judge.feed(ms, this.scaler.avg, this.scaler.rung, this.scaler.spent)) { l.down = Math.min(2, l.down + 1); l.rung = 0; learn(l); this.lesson = null; }
    if ((this.noted += ms) > 20_000) { this.noted = 0; this.remember(); }
    this.spare = this.least || this.scaler.idle || this.scaler.rung > 5;
    if (!turned) return;
    this.thin();
    this.resize();
  }
  private thin() {
    const n = this.scaler.rung, q = this.pipe.spec, m = this.pipe.mute;
    // The finish goes before the resolution has to go far: what the eye misses least first. On the last rungs the ground and grass thin out too.
    (['shafts', 'mirror', 'far', 'ao'] as const).forEach((k, i) => { if (n > i + 2) m.add(k); else m.delete(k); });
    q.splitK = n > 6 ? Math.max(this.fine.splitK, Math.min(0.75, this.fine.splitK * 1.15 ** (n - 6))) : this.fine.splitK;
    q.grass = n > 6 ? Math.min(this.fine.grass, Math.max(35, this.fine.grass * 0.7 ** (n - 6))) : this.fine.grass;
  }
  private scaler: Scaler;
  private judge = new Judge();
  /** What this visit has shown the computer to be capable of, for the next one. */
  private remember() {
    const l = this.lesson, r = this.judge.rung; if (!l || r === null || r === l.rung) return;
    l.rung = r; learn(l);
  }
  private noted = 0;
  private fine: { splitK: number; grass: number };

  /** 0 in vacuum to 1 at the surface of a thick atmosphere. */
  airDensity(pos: THREE.Vector3): number {
    const n = this.nearest, a = n.def.atmosphere;
    if (!a) return 0;
    return saturate(Math.exp(-(pos.distanceTo(n.pos) - n.def.radius) / a.scaleHeight));
  }
}

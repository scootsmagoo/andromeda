import * as THREE from 'three';
import { hsl, mixRgb, saturate, type Rgb } from '../core/math';
import { Rng, hash32 } from '../core/rng';
import { speciesName } from '../universe/names';
import { dangerOf, dread, natureOf, swoops, words, type Danger } from '../universe/temperament';
import type { SurfaceSample } from '../universe/terrain';
import { Flyers, Murmuration, wingShape, type AirSpec } from './life-air';
import { dress } from './life-beast';
import { genome, heritage, type Arche } from './life-body';
import { Peepers } from './life-burrow';
import { awake, m4, vp, vx, vy, vz, type BodyCall, type Coat, type Hours, type Species, type Swarm } from './life-core';
import { Ground, type Beastie, type GroundSpec, type Herd } from './life-ground';
import { FxFollow, SlowWork, sdfMesh, type SdfJob } from './life-mesh';
import { SMALL_NOTES, airNote, choose, groundNote, podNote } from './life-notes';
import { SKIN_GLOW, SKIN_NORMAL, SKIN_PARS, SKIN_ROUGH } from './life-skin';
import { Jellies, SHADE_FRAG, Titans } from './life-sky';
import { seaFolk } from './life-deep';
import { Fireflies, Flutters, Hoppers } from './life-small';
import { NATIVE, settle } from './life-plans';
import { Foam, Pods, Shoals, type PodSpec, type SwimShape } from './life-water';
import { patchLit } from './lit';
import type { PlanetBody } from './planet';
import type { World } from './world';

export { FxFollow, SlowWork, cellsAround, sdfMesh, smin, tangents, type Cell, type Sdf, type SdfJob } from './life-mesh';

/** How many kinds each sort of world carries, at most and at least. Worlds not listed are quiet. */
const RICH: Partial<Record<string, [number, number]>> = { terran: [9, 14], ocean: [9, 14], exotic: [9, 14], toxic: [2, 3], desert: [2, 3], ice: [2, 3] };

/** Coats seen in nature or near it: base, marking, belly. */
const COATS: [Rgb, Rgb, Rgb][] = [
  [[0.36, 0.2, 0.085], [0.07, 0.035, 0.018], [0.62, 0.52, 0.38]], [[0.5, 0.36, 0.19], [0.16, 0.075, 0.03], [0.7, 0.62, 0.48]], [[0.58, 0.55, 0.48], [0.03, 0.027, 0.025], [0.7, 0.68, 0.62]],
  [[0.13, 0.12, 0.11], [0.42, 0.38, 0.32], [0.38, 0.35, 0.3]], [[0.34, 0.095, 0.035], [0.05, 0.02, 0.014], [0.6, 0.42, 0.26]], [[0.19, 0.2, 0.1], [0.055, 0.06, 0.03], [0.5, 0.5, 0.3]],
  [[0.13, 0.17, 0.21], [0.03, 0.04, 0.055], [0.48, 0.52, 0.54]], [[0.44, 0.27, 0.07], [0.05, 0.035, 0.02], [0.66, 0.55, 0.3]], [[0.24, 0.17, 0.14], [0.5, 0.42, 0.34], [0.52, 0.42, 0.35]],
  [[0.05, 0.045, 0.045], [0.32, 0.12, 0.05], [0.18, 0.15, 0.13]], [[0.3, 0.33, 0.3], [0.09, 0.12, 0.11], [0.56, 0.58, 0.5]], [[0.26, 0.12, 0.16], [0.06, 0.025, 0.05], [0.55, 0.42, 0.42]],
];

const rw = new THREE.Vector3();
/** Everything that moves by itself on one world. */
export class Life {
  readonly R: number;
  readonly time = { value: 0 };
  readonly trash: { dispose(): void }[] = [];
  /** Terrain lookups left this frame. */
  budget = 0;
  frame = 0;
  /** Sine of the sun's height where the player is. */
  mu = 1;
  /** Which way the sun is, planet axes. */
  readonly sun = new THREE.Vector3(0, 1, 0);
  /** The player or the ship, in planet axes, and how fast it is going in m/s. */
  readonly player = { p: new THREE.Vector3(), r: 1, speed: 0 };
  /** Those presently after something, and everyone they might be after. */
  hunters: { h: Ground['herds'][0]; w: Ground['herds'][0]['list'][0] }[] = [];
  grazers: Ground[] = [];
  /** Everybody on legs within sixty metres of the player, as of the last frame: what there is to walk into. */
  readonly close: { h: Herd; w: Beastie }[] = [];
  /** Those of them who are after the player just now: see game/fauna.ts. */
  readonly foes: { h: Herd; w: Beastie }[] = [];
  /** Whether anything here would eat an android. */
  readonly danger: Danger;
  /** Which way the camera looks, in planet axes. */
  readonly gaze = new THREE.Vector3();
  foam!: Foam;
  /** What runs in everybody here. Red is a local custom, not a law. */
  blood: Rgb = [0.11, 0.004, 0.004];
  /** Something has reached the player and is cross: damage, which way it was going (planet axes), and how hard it shoves. */
  onMaul: (damage: number, dir: THREE.Vector3, shove: number) => void = () => {};
  /** Dust, and the other thing: whoever draws those listens here. Planet axes. */
  onDust: (p: THREE.Vector3, size: number) => void = () => {};
  onSplat: (p: THREE.Vector3, size: number) => void = () => {};
  readonly sea: boolean;
  /** Green worlds, where bare ground means nobody is home. */
  readonly lush: boolean;
  /** Origin of the instance matrices, in planet axes, and how often it has moved. */
  readonly anchorAt = new THREE.Vector3();
  anchors = 0;
  private root = new THREE.Group();
  private sky: FxFollow;
  private skyRoot = new THREE.Group();
  private species: Species[] = [];
  private packs: Ground[] = [];
  private work = new SlowWork();
  private shade: THREE.Mesh | null = null;
  private f = new THREE.Vector3();
  private was = new THREE.Vector3();
  private dead = false;
  private noise = { calls: 0, swarm: 0 };
  private smp: SurfaceSample = { r: 0, g: 0, b: 0, rock: 0, snow: 0, green: 0, lava: 0, urban: 0 };

  constructor(readonly world: World, readonly body: PlanetBody) {
    const def = body.def;
    this.R = def.radius;
    this.sea = !!def.ocean;
    this.danger = dangerOf(def.seed);
    this.lush = def.type === 'terran' || def.type === 'ocean' || def.type === 'exotic';
    this.sky = new FxFollow(body.group);
    this.sky.add(this.skyRoot);
    body.group.add(this.root);
    world.fx.add(this.sky);
    if (body.giant || def.rubble || (!RICH[def.type] && !NATIVE.has(def.type))) return;
    this.foam = new Foam(this);
    // Where nothing ought to live there are only those made for it.
    if (RICH[def.type]) this.populate(new Rng(hash32(def.seed, 0x11fe)));
    settle(this);
    const t = this.species.find((s) => s instanceof Titans);
    if (t) this.shade = this.makeShade((t as Titans).manta);
  }

  /** One more kind, after everybody already here, who are none the different for it. `make` is given its salt. */
  admit(make: (salt: number) => Species) {
    const salt = this.species.length + 1, s = make(salt), r = new Rng(hash32(this.body.def.seed, salt, 77));
    do s.name = speciesName(r); while (this.species.some((q) => q.name === s.name));
    this.species.push(s);
    if (s instanceof Ground) (s.spec.hunts ? this.packs : this.grazers).push(s);
    return s;
  }

  /** Decides who lives here. One heritage, many variations. */
  private populate(rng: Rng) {
    const { body } = this, def = body.def, g = Math.max(2.5, def.gravity), lush = this.lush;
    const H = heritage(rng), used = new Set<string>(), names = new Set<string>();
    if (!lush) H.hide = def.type === 'ice' ? 'fur' : rng.pick(['plate', 'scale', 'hide'] as const);
    const [lo, hi] = RICH[def.type]!;
    let room = Math.round(lo + (hi - lo) * saturate((def.creatures || rng.next()) * 0.75 + rng.next() * 0.3));
    const family = [rng.int(0, COATS.length - 1), rng.int(0, COATS.length - 1), rng.int(0, COATS.length - 1)], hue = rng.next();
    if (def.type === 'exotic') this.blood = hsl(hue, 0.85, 0.09);
    if (def.type === 'toxic') this.blood = [0.07, 0.11, 0.006];
    const glowHue = rng.pick([0.48, 0.55, 0.08, 0.95, 0.74, 0.13, 0.33]) + rng.range(-0.03, 0.03), wild = def.type === 'exotic';
    let salt = 1;
    const enlist = (s: Species) => {
      const r = new Rng(hash32(def.seed, salt, 77));
      do s.name = speciesName(r); while (names.has(s.name));
      names.add(s.name);
      this.species.push(s);
      salt++;
      room--;
    };
    const coat = (r: Rng): Coat => {
      const c = COATS[family[r.int(0, 2)]!]!, p = def.palette, k = r.range(0.42, 0.72);
      let a = mixRgb(c[0], p.rock, r.range(0, 0.16)), b = c[1];
      if (wild) {
        a = mixRgb(a, def.flora?.leaf ?? hsl(hue, 0.5, 0.4), r.range(0, 0.3));
        if (r.chance(0.4)) b = mixRgb(b, hsl(glowHue + 0.5, 0.6, 0.4), 0.45);
      }
      if (def.type === 'ice') a = mixRgb(a, [0.72, 0.73, 0.74], r.range(0.55, 0.85));
      if (def.type === 'desert') a = mixRgb(a, p.sand, 0.45);
      if (def.type === 'toxic') a = mixRgb(a, [0.23, 0.22, 0.07], 0.35);
      a = [a[0] * k, a[1] * k, a[2] * k];
      return { a, b, belly: mixRgb(a, mixRgb(c[2], p.sand, 0.15), 0.62), glow: hsl(glowHue + r.range(-0.05, 0.05), 0.72, 0.55) };
    };

    const beast = (arche: Arche, o: Partial<GroundSpec> & { size: number }) => {
      const r = new Rng(rng.seed()), body1 = genome(arche, H, r), c = coat(r);
      if (o.size > 2.6) c.a = mixRgb(c.a, [0.16, 0.14, 0.125], 0.5);
      const spec: GroundSpec = {
        plan: 'herd', g: body1, seed: r.seed(), dress: dress(H, c, r, wild && r.chance(0.6) ? r.range(0.3, 0.9) : 0), group: [4, 9], often: 0.32, hours: 'day', habitat: 'open', shy: 6 + o.size * 4.5,
        fast: 5, curious: false, burrows: false, hops: false, hunts: 0, voice: 0.4, ...o,
      };
      if (o.size > 2.2 && spec.dress.hide === 'fur') spec.dress.hide = 'hide';
      if (o.size > 2.2) spec.dress.strength *= 0.6;
      if (body1.leg === 'arch') spec.dress.hide = 'hide';
      // Its manners come out of its own number, so that nobody's looks depend on them. Theirs depend on their manners, a little.
      const N = spec.nature = natureOf(spec.seed, { arche, size: spec.size, hunts: spec.hunts, first: spec.hunts ? !this.packs.length : !this.grazers.length, lush }, this.danger);
      if (N.kind === 'docile' && spec.size < 2.2 && spec.seed % 3) spec.curious = true;
      if (N.bold) {
        // Fair warning, in the colours that have always meant it.
        const D = spec.dress; D.coat = { ...D.coat, b: mixRgb(D.coat.b, [[0.62, 0.12, 0.02], [0.66, 0.36, 0.02], [0.5, 0.03, 0.03]][spec.seed % 3]! as Rgb, 0.8) }; D.strength = 1; D.show = 1; D.iris = [0.75, 0.3, 0.02];
        if (N.kind !== 'ambusher' && arche !== 'hopper' && arche !== 'scuttler') body1.back = 'spines';
        if (arche === 'cat' || arche === 'biped' || arche === 'heavy') body1.tusk = Math.max(body1.tusk, arche === 'heavy' ? 0.34 : 0.15);
      }
      const s = new Ground(this, spec, `${words(N)} ${dread(N)} ${groundNote(spec, r, used)}`.replace(/  +/g, ' '), salt);
      if (spec.hunts) this.packs.push(s); else this.grazers.push(s);
      enlist(s);
    };
    const bird = (o: Partial<AirSpec> & { size: number }) => {
      const r = new Rng(rng.seed()), kind = o.darts ? 'glass' : H.hide === 'fur' || H.hide === 'plate' ? r.pick(['skin', 'skin', 'feather'] as const) : r.pick(['feather', 'feather', 'skin'] as const);
      const spec: AirSpec = { plan: 'flock', shape: wingShape(kind, H.limbs - 2, r), coat: coat(r), pattern: r.next(), glow: 0, group: [14, 34], often: 0.45, hours: 'day', alt: [18, 60], lands: true, water: this.sea && r.chance(0.5), darts: false, shy: 20, voice: 0.7, ...o };
      enlist(new Flyers(this, spec, `${spec.plan === 'soarer' && swoops(Math.round(spec.shape.span * 1e6), spec.size, this.danger) ? 'Dives at people on foot. ' : ''}${airNote(spec, r, used)}`, salt));
    };
    const pod = (o: Pick<PodSpec, 'plan' | 'size' | 'group' | 'often'> & Partial<PodSpec>, kind: SwimShape['kind']) => {
      const r = new Rng(rng.seed()), c = coat(r);
      c.a = mixRgb(c.a, r.pick([[0.05, 0.07, 0.09], [0.06, 0.06, 0.065], [0.04, 0.07, 0.07]] as Rgb[]), 0.75);
      const whale = kind === 'whale';
      const spec: PodSpec = { shape: { kind, deep: r.range(0.85, 1.25), fin: o.plan === 'fin' ? r.range(0.13, 0.2) : whale ? r.range(0.02, 0.06) : r.range(0.05, 0.12), pec: whale ? r.range(0.12, 0.3) : r.range(0.1, 0.2), tail: r.range(0.13, 0.19), snout: r.range(0.3, 0.6), lumps: r.next() }, hours: 'any', coat: c, pattern: r.int(0, 2), voice: whale ? 0.5 : 0.1, ...o };
      enlist(new Pods(this, spec, podNote(spec, r, used), salt));
    };
    const small = (k: keyof typeof SMALL_NOTES, r: Rng) => choose(SMALL_NOTES[k], r, used);
    const size = (a: number, b: number) => a * Math.pow(b / a, rng.next()) * Math.pow(9.8 / g, 0.18);

    const under = () => { if (this.sea) seaFolk(this, new Rng(hash32(def.seed, 0x5ea11fe)), coat, hsl(glowHue, 0.75, 0.55), (make) => enlist(make(salt))); };

    if (!lush) {
      // Hard places keep two or three of the stubborn.
      const cold = def.type === 'ice', day: Hours = def.type === 'desert' ? 'dusk' : 'any';
      beast(rng.pick(cold ? ['heavy', 'dainty'] : ['sprawler', 'dome', 'heavy'] as Arche[]), { size: size(0.8, 1.9), group: [2, 6], often: 0.34, habitat: 'any', hours: 'any' });
      const next = rng.int(0, 3);
      if (next === 0) enlist(new Peepers(this, new Rng(rng.seed()), coat(rng), salt));
      else if (next === 1) bird({ size: size(1.5, 3.8), plan: 'soarer', group: [1, 2], alt: [50, 130], lands: false, often: 0.6, hours: 'any' });
      else beast(rng.pick(['hopper', 'sprawler', 'scuttler'] as Arche[]), { plan: 'small', size: size(0.25, 0.5), group: [1, 4], often: 0.4, habitat: 'any', hours: day, burrows: rng.chance(0.6), fast: 6 });
      if (room > 0) {
        if (def.type === 'toxic') enlist(new Jellies(this, new Rng(rng.seed()), coat(rng), salt));
        else if (rng.chance(0.5)) enlist(new Titans(this, new Rng(rng.seed()), this.titanCoat(coat(rng)), salt));
        else beast('cat', { plan: 'hunter', size: size(0.6, 1), group: [1, 2], often: 0.16, hunts: 2.4, habitat: 'any', hours: 'any', fast: 6.5, shy: 6, voice: 0.25 });
      }
      under();
      return;
    }

    // The reliable residents first: something grazing, something small, something overhead.
    const main = rng.pick(['dainty', 'dainty', 'heavy', 'stilt', 'ostrich'] as Arche[]);
    beast(main, { size: main === 'stilt' ? size(2, 3.6) : size(1, 1.9), group: [6, 14], often: 0.6, fast: main === 'heavy' ? 4.2 : 5.5 });
    const day = def.type === 'ocean';
    bird({ size: size(0.35, 0.8), group: [14, 34], water: day || rng.chance(0.4) });
    if (rng.chance(0.5)) enlist(new Peepers(this, new Rng(rng.seed()), coat(rng), salt));
    else beast('hopper', { plan: 'small', size: size(0.24, 0.5), group: [3, 8], often: 0.5, habitat: 'any', burrows: true, hops: true, fast: 6.5, shy: 9, voice: 0.15 });
    enlist(rng.chance(0.55) ? new Titans(this, new Rng(rng.seed()), this.titanCoat(coat(rng)), salt) : new Jellies(this, new Rng(rng.seed()), coat(rng), salt));
    beast(rng.pick(['cat', 'cat', 'biped'] as Arche[]), { plan: 'hunter', size: size(0.85, 1.6), group: [1, 3], often: 0.26, hunts: 2.6, habitat: 'any', hours: rng.pick(['any', 'dusk', 'day'] as Hours[]), fast: 6.4, shy: 6, voice: 0.3 });
    const giants = rng.pick(['colossus', 'heavy', 'colossus', 'stilt'] as Arche[]);
    beast(giants, { size: size(2.7, 4.6), group: [3, 6], often: 0.42, fast: 3, shy: 14, voice: 0.6 });

    // Then the rest, in whatever order this world dealt them.
    const bag: (() => void)[] = [
      () => beast(rng.pick(['hopper', 'dainty', 'sprawler', 'ostrich'] as Arche[]), { plan: 'small', size: size(0.3, 0.6), group: [2, 5], often: 0.4, habitat: 'any', curious: true, fast: 5.5, shy: 4, voice: 0.35 }),
      () => beast(rng.pick(['dainty', 'heavy', 'hopper'] as Arche[]), { plan: 'crag', size: size(0.55, 1), group: [3, 7], often: 0.4, habitat: 'crag', fast: 4.5 }),
      () => beast(rng.pick(['dome', 'sprawler', 'heavy'] as Arche[]), { size: size(0.6, 1.5), group: [1, 3], often: 0.34, habitat: 'any', hours: rng.pick(['any', 'day'] as Hours[]), fast: 2.6, shy: 4, voice: 0.2 }),
      () => beast(rng.pick(['dainty', 'sprawler', 'hopper'] as Arche[]), { size: size(0.5, 1.2), group: [2, 5], often: 0.4, habitat: 'wood', hours: rng.pick(['night', 'dusk'] as Hours[]), fast: 5 }),
      () => bird({ size: size(2.1, 4.4), plan: 'soarer', group: [1, 3], alt: [55, 150], lands: false, often: 0.7, voice: 0.3 }),
      () => bird({ size: size(0.3, 0.7), group: [8, 22], hours: rng.pick(['night', 'dusk'] as Hours[]), lands: false, alt: [8, 30] }),
      () => { const r = new Rng(rng.seed()); enlist(new Murmuration(this, coat(r), r, small('murmur', r), salt)); },
      () => bird({ size: size(0.16, 0.45), darts: true, group: [3, 8], alt: [1.6, 3.6], lands: false, often: 0.6, voice: 0.2 }),
    ];
    if (this.sea) {
      beast('scuttler', { plan: 'shore', size: size(0.22, 0.6), group: [5, 12], often: 0.75, habitat: 'shore', hours: 'any', burrows: true, fast: 4.5, shy: 6, voice: 0.05 });
      const sea: (() => void)[] = [
        () => { const r = new Rng(rng.seed()), c = coat(r); c.a = mixRgb(c.a, [0.03, 0.045, 0.05], 0.6); c.belly = mixRgb(c.belly, [0.5, 0.55, 0.56], 0.7); enlist(new Shoals(this, { kind: 'fish', deep: r.range(0.8, 1.6), fin: r.range(0.05, 0.13), pec: 0.12, tail: r.range(0.13, 0.2), snout: r.range(0.3, 0.6), lumps: 0 }, c, r.int(0, 2), size(0.32, 0.8), small('shoal', r), salt)); },
        () => pod({ plan: 'leaper', size: size(1.6, 4.5), group: [4, 9], often: 0.55 }, rng.chance(0.6) ? 'whale' : 'fish'),
        () => pod({ plan: 'fin', size: size(2.5, 7), group: [1, 3], often: 0.4 }, 'shark'),
        () => pod({ plan: 'deep', size: size(16, 42), group: [1, 3], often: 0.5 }, 'whale'),
      ];
      const want = day ? 4 : rng.int(2, 3);
      for (let i = 0; i < want; i++) sea.splice(rng.int(0, sea.length - 1), 1)[0]!();
    }
    if (rng.chance(0.75)) bag.shift()!();
    while (room > 2 && bag.length) bag.splice(rng.int(0, bag.length - 1), 1)[0]!();
    // The very small are always there, and cost nearly nothing.
    { const r = new Rng(rng.seed()); enlist(new Flutters(this, coat(r), r.range(0.1, 0.22), small('flutter', r), salt)); }
    { const r = new Rng(rng.seed()); enlist(new Fireflies(this, hsl(glowHue, 0.75, 0.6), small('firefly', r), salt)); }
    { const r = new Rng(rng.seed()); enlist(new Hoppers(this, coat(r), r.range(0.07, 0.14), small('hopper', r), salt)); }
    // Last, so that nobody else is any different for it: something overhead that is big enough to have opinions about.
    if (rng.chance(wild ? 0.75 : 0.45) && !this.species.some((s) => s.plan === 'soarer')) bird({ size: size(2.5, 4.4), plan: 'soarer', group: [1, 3], alt: [55, 150], lands: false, often: 0.7, voice: 0.3 });
    under();
  }
  // -------------------------------------------------------------------------------------------
  // For whoever comes with a gun.

  dust(p: THREE.Vector3, size: number, _r = 0) { this.onDust(p, size); }
  splat(p: THREE.Vector3, size: number) { this.onSplat(p, size); }
  private each1(cb: BodyCall, fine = false) { if (this.root.visible) for (const s of this.species) s.bodies(cb, fine); }
  /** The first creature along a line in planet axes. */
  ray(from: THREE.Vector3, dir: THREE.Vector3, max: number): { d: number; hurt: Parameters<BodyCall>[4]; who: object; p: THREE.Vector3; r: number } | null {
    let best = max, got: Parameters<BodyCall>[4] | null = null, is: object = this, r1 = 0; const mid = new THREE.Vector3();
    this.each1((p, along, half, r, hurt, who) => {
      // Line against capsule, by way of the nearest pair of points.
      rw.copy(from).sub(p);
      const b = along ? dir.dot(along) : 0, d = rw.dot(dir), e = along ? rw.dot(along) : 0, k = 1 - b * b;
      const s = along ? Math.max(-half, Math.min(half, k > 1e-4 ? (e - b * d) / k : 0)) : 0, t = s * b - d;
      if (t < 0 || t - r > best) return;
      rw.addScaledVector(dir, t);
      if (along) rw.addScaledVector(along, -s);
      const m = rw.lengthSq();
      if (m > r * r) return;
      const at = Math.max(0, t - Math.sqrt(r * r - m));
      if (at < best) { best = at; got = hurt; is = who; mid.copy(p); r1 = r + half * 0.5; }
    }, true);
    return got ? { d: best, hurt: got, who: is, p: mid, r: r1 } : null;
  }
  /** Everyone whose middle is within `r` metres of a point, and how far off its hide is. */
  within(at: THREE.Vector3, r: number, cb: (p: THREE.Vector3, d: number, hurt: Parameters<BodyCall>[4], who: object, size: number) => void) {
    const got: [THREE.Vector3, number, Parameters<BodyCall>[4], object, number][] = [];
    this.each1((p, _a, half, thick, hurt, who) => { const d = Math.max(0, p.distanceTo(at) - thick - half * 0.5); if (d < r) got.push([p.clone(), d, hurt, who, thick + half * 0.5]); });
    for (const g of got) cb(...g);
  }
  /** Gunfire carries. */
  startle(at: THREE.Vector3, r: number, by: 'gun' | 'horn' = 'gun') { if (this.root.visible) for (const s of this.species) if (s instanceof Ground || s instanceof Flyers) s.startle(at, r, by); }

  private titanCoat(c: Coat): Coat {
    const a = mixRgb(c.a, [0.06, 0.068, 0.08], 0.75);
    return { a, b: mixRgb(a, [0.02, 0.016, 0.014], 0.7), belly: mixRgb(c.belly, a, 0.3), glow: c.glow };
  }

  /** Every kind here, for whoever wants to meet one. */
  get everyone(): readonly Species[] { return this.root.visible ? this.species : []; }
  get kinds(): { plan: string; name: string; note: string }[] {
    return this.species.map((s) => ({ plan: s.plan, name: s.name, note: s.note }));
  }

  // -------------------------------------------------------------------------------------------
  // What the ground is like, for those about to stand on it.

  height(dir: THREE.Vector3): number {
    this.budget--;
    return this.body.heightAt(dir);
  }
  /** Tree cover, 0 to 1, from the same noise the scatter uses. */
  stand(d: THREE.Vector3): number {
    const t = this.body.terrain, fl = this.body.def.flora;
    if (!t || !fl || fl.trees < 0.1) return 0;
    const x = (t.noise.fbm(d.x * this.R + 4000, d.y * this.R, d.z * this.R, 900, 3, 20, 0.55) + 0.12) / 0.5, k = saturate(x);
    return k * k * (3 - 2 * k) * (0.45 + 0.6 * fl.trees);
  }
  urban(d: THREE.Vector3): number {
    return this.settled(d, 90) ? 1 : this.body.terrain?.urban(d.x, d.y, d.z) ?? 0;
  }
  /** The middle of the player's colony, if it is on this world. Not the first of `body.cleared`, which may as well be a geyser. */
  colony: THREE.Vector3 | null = null;
  /** Within `m` metres of it. */
  private settled(d: THREE.Vector3, m: number) { const p = this.colony; return !!p && d.dot(p) / p.length() > Math.cos((m + 60) / this.R); }
  nearCity(d: THREE.Vector3): boolean {
    return this.settled(d, 400) || !!this.body.terrain?.cityAt(d.x, d.y, d.z, 1.4);
  }
  /** Too near a city or a colony for anything with an appetite. */
  tame(d: THREE.Vector3): boolean { return this.settled(d, 1100) || !!this.body.terrain?.cityAt(d.x, d.y, d.z, 2.2); }
  site(d: THREE.Vector3): { h: number; slope: number; green: number; urban: number; lava: number } {
    const h = this.height(d), e = 4, up = vp.copy(d);
    vx.set(0, 1, 0); if (Math.abs(up.y) > 0.9) vx.set(1, 0, 0);
    vx.cross(up).normalize(); vz.crossVectors(up, vx);
    const a = (this.height(vy.copy(up).multiplyScalar(this.R).addScaledVector(vx, e).normalize()) - h) / e, b = (this.height(vy.copy(up).multiplyScalar(this.R).addScaledVector(vz, e).normalize()) - h) / e;
    this.budget--;
    const s = this.body.terrain!.surface(d.x, d.y, d.z, h, 1 / Math.sqrt(1 + a * a + b * b), this.smp);
    return { h, slope: Math.hypot(a, b), green: s.green, urban: s.urban, lava: s.lava };
  }
  /** A spot near `d` where the ground stands at `want` metres, on whichever side of the waterline that is. */
  shore(d: THREE.Vector3, e: THREE.Vector3, n: THREE.Vector3, rng: Rng, reach: number, want: number): THREE.Vector3 | null {
    // Lava has a shore too.
    if (!this.sea && this.body.def.type !== 'molten') return null;
    const h0 = this.height(d) - want;
    if (Math.abs(h0) > reach * 0.8 + 5) return null;
    const a0 = rng.range(0, 6.28), at = (t: number, a: number) => vp.copy(d).multiplyScalar(this.R).addScaledVector(e, Math.cos(a) * t).addScaledVector(n, Math.sin(a) * t).normalize();
    for (let k = 0; k < 4; k++) {
      const a = a0 + k * 1.57;
      if (this.height(at(reach, a)) - want > 0 === h0 > 0) continue;
      let lo = 0, hi = reach;
      for (let i = 0; i < 8; i++) { const m = (lo + hi) / 2; if (this.height(at(m, a)) - want > 0 === h0 > 0) lo = m; else hi = m; }
      return at(lo, a).clone();
    }
    return null;
  }

  // -------------------------------------------------------------------------------------------
  // Meshes and materials.

  skin(key: string, vert: string, color: string, coat: Coat, scale: number, mark: THREE.Vector4, extra: Record<string, THREE.IUniform>, more: { pars?: string; emissive?: string; rough?: string; side?: THREE.Side } = {}): THREE.MeshStandardMaterial {
    const c = (v: Rgb) => ({ value: new THREE.Color(...v) });
    const m = patchLit(new THREE.MeshStandardMaterial({ roughness: 0.8, side: more.side ?? THREE.FrontSide }), this.body.lit, {
      key: `life-${key}`,
      uniforms: { uDetail: { value: this.world.tex.detail }, uCA: c(coat.a), uCB: c(coat.b), uCC: c(coat.belly), uGlowC: c(coat.glow), uTime: this.time, uSkin: { value: scale }, uMark: { value: mark }, ...extra },
      vertPars: vert,
      vertNormal: 'vec3 rp = position; rig(rp, objectNormal);',
      vertBegin: 'transformed = rp;',
      fragPars: SKIN_PARS + (more.pars ?? ''),
      color, normal: SKIN_NORMAL, rough: more.rough ?? SKIN_ROUGH, emissive: SKIN_GLOW + (more.emissive ?? ''),
    });
    this.trash.push(m);
    return m;
  }
  /** Shadows have to pose the same way the body does. */
  depthMat(key: string, vert: string, uniforms: Record<string, THREE.IUniform>): THREE.Material {
    const m = new THREE.MeshDepthMaterial();
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, uniforms, { uTime: this.time });
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${vert}`).replace('#include <begin_vertex>', '#include <begin_vertex>\nvec3 dn = normal; rig(transformed, dn);');
    };
    m.customProgramCacheKey = () => `life-depth-${key}`;
    this.trash.push(m);
    return m;
  }

  grow(job: SdfJob, done: (g: THREE.BufferGeometry) => void, rank?: () => number) {
    this.growWith(sdfMesh(job), done, rank);
  }
  growWith(make: Generator<void, THREE.BufferGeometry>, done: (g: THREE.BufferGeometry) => void, rank?: () => number) {
    const self = this;
    this.work.add((function* () {
      const g = yield* make;
      if (!self.dead) done(g);
      else g.dispose();
    })(), rank);
  }

  /** An instanced crowd. `more` adds further vec4s per body, named as the beast shader expects. */
  swarm(g: THREE.BufferGeometry, mat: THREE.Material, max: number, depth: THREE.Material | null, fx: boolean, more = 0): Swarm {
    const attr = () => new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage);
    const pose = attr(), rest = Array.from({ length: more }, attr);
    g.setAttribute('aPose', pose);
    rest.forEach((a, i) => g.setAttribute(['aMood', 'aSlope'][i]!, a));
    const mesh = new THREE.InstancedMesh(g, mat, max);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.count = 0;
    mesh.visible = false;
    mesh.frustumCulled = false;
    mesh.receiveShadow = !fx;
    if (depth) {
      mesh.castShadow = true;
      mesh.customDepthMaterial = depth;
    }
    (fx ? this.skyRoot : this.root).add(mesh);
    this.trash.push(g, mesh);
    return { mesh, pose, more: rest, max };
  }
  /** Writes one instance's place from the shared basis vectors vx, vy, vz and position vp. */
  place(s: Swarm, i: number, k: number) {
    const m = s.mesh.instanceMatrix.array as Float32Array, a = this.anchorAt;
    let o = i * 16;
    m[o++] = vx.x * k; m[o++] = vx.y * k; m[o++] = vx.z * k; m[o++] = 0;
    m[o++] = vy.x * k; m[o++] = vy.y * k; m[o++] = vy.z * k; m[o++] = 0;
    m[o++] = vz.x * k; m[o++] = vz.y * k; m[o++] = vz.z * k; m[o++] = 0;
    m[o++] = vp.x - a.x; m[o++] = vp.y - a.y; m[o++] = vp.z - a.z; m[o] = 1;
  }
  put(s: Swarm, i: number, scale: number, x: number, y: number, z: number, w: number) {
    this.place(s, i, scale);
    s.pose.setXYZW(i, x, y, z, w);
  }
  flush(s: Swarm, n: number) {
    n = Math.min(n, s.max);
    s.mesh.count = n;
    s.mesh.visible = n > 0;
    if (!n) return;
    // Send only the part in use.
    for (const a of [s.mesh.instanceMatrix, s.pose, ...s.more]) {
      a.clearUpdateRanges();
      a.addUpdateRange(0, n * a.itemSize);
      a.needsUpdate = true;
    }
  }

  private makeShade(manta: boolean): THREE.Mesh {
    const arr = <T>(f: () => T) => Array.from({ length: 4 }, f);
    const m = new THREE.ShaderMaterial({
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: SHADE_FRAG,
      uniforms: { ...this.body.lit, ...this.world.pipe.depthUniforms, uInvProj: { value: this.world.camera.projectionMatrixInverse }, uTC: { value: arr(() => new THREE.Vector4()) }, uTF: { value: arr(() => new THREE.Vector3()) }, uTR: { value: arr(() => new THREE.Vector3()) }, uUpV: { value: new THREE.Vector3() }, uManta: { value: manta ? 1 : 0 } },
      transparent: true, depthTest: false, depthWrite: false,
    });
    const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m);
    q.frustumCulled = false;
    q.renderOrder = -5;
    q.visible = false;
    q.onBeforeRender = (_r, _s, cam) => {
      // Set at draw time, when this frame's camera and planet are both final.
      const mv = m4.multiplyMatrices(cam.matrixWorldInverse, this.body.group.matrixWorld);
      const near = (this.species.find((s) => s instanceof Titans) as Titans).at;
      const u = m.uniforms;
      for (let i = 0; i < 4; i++) {
        const t = near[i], c = (u.uTC!.value as THREE.Vector4[])[i]!;
        if (!t || t.s <= 0) { c.set(0, 0, 0, 0); continue; }
        vp.copy(t.p).applyMatrix4(mv);
        c.set(vp.x, vp.y, vp.z, t.s);
        (u.uTF!.value as THREE.Vector3[])[i]!.copy(t.f).transformDirection(mv);
        (u.uTR!.value as THREE.Vector3[])[i]!.copy(t.r).transformDirection(mv);
      }
      (u.uUpV!.value as THREE.Vector3).copy(this.f).normalize().transformDirection(mv);
      m.uniformsNeedUpdate = true;
    };
    this.world.fx.add(q);
    this.trash.push(m, q.geometry);
    return q;
  }

  update(dt: number, time: number, focusWorld: THREE.Vector3) {
    if (!this.species.length) return;
    this.time.value = time % 36_000;
    this.frame++;
    const f = this.body.toLocal(focusWorld, this.f), me = this.player;
    me.r = f.length();
    const alt = me.r - this.R;
    const on = alt < 16_000 && this.body === this.world.nearest;
    this.root.visible = this.sky.visible = on;
    if (this.shade) this.shade.visible = on && alt < 1500 && !!(this.species.find((s) => s instanceof Titans) as Titans).at.length;
    if (!on) return;
    if (dt > 0) me.speed += (Math.min(5000, f.distanceTo(this.was) / dt) - me.speed) * Math.min(1, dt * 4);
    if (this.frame < 3) me.speed = 0;
    this.was.copy(f);
    me.p.copy(f);
    this.mu = this.sun.copy(this.body.sunDir).applyQuaternion(this.back.copy(this.body.quat).invert()).dot(f) / me.r;
    this.gaze.set(0, 0, -1).applyQuaternion(this.world.camera.quaternion).applyQuaternion(this.back);
    // Eager at first, so the nearest are there almost at once; modest afterwards.
    this.work.run(this.frame < 90 ? 5 : me.speed > 15 ? 2.2 : 1.5);
    if (f.distanceToSquared(this.anchorAt) > 1200 * 1200) {
      this.anchorAt.copy(f);
      this.root.position.copy(f);
      this.skyRoot.position.copy(f);
      this.anchors++;
    }
    this.budget = this.frame < 90 ? 110 : 26;
    this.hunters.length = 0;
    for (const p of this.packs) for (const h of p.herds) if (h.mood === 'chase' || h.mood === 'stalk') for (const w of h.list) if (w.seen) this.hunters.push({ h, w });
    this.foam.begin();
    // Clearance, not altitude: the plateaus are inhabited too.
    const clear = alt - Math.max(0, this.height(vp.copy(f).normalize()));
    // Take turns going first, so no species starves another of terrain lookups. Too fast to look, too fast to populate.
    for (let i = 0; i < this.species.length; i++) {
      const s = this.species[(this.frame + i) % this.species.length]!;
      if (clear < s.range * 1.2 + 4 && me.speed < s.range * 0.6) s.roam(f);
    }
    for (let i = 0; i < this.species.length; i++) this.species[(this.frame + i) % this.species.length]!.update(dt, time, f);
    this.foam.end();
    this.close.length = 0;
    if (clear < 120) for (const s of this.species) if (s instanceof Ground && s.closest < 60) s.closeTo(this.close, 60);
    if (this.frame % 20 === 0) this.listen();
  }
  private back = new THREE.Quaternion();

  private listen() {
    let calls = 0, swarm = 0;
    for (const s of this.species) {
      const near = saturate(1 - s.closest / 350), up = awake(s.hours, this.mu);
      if (s.plan === 'hopper' || s.plan === 'firefly') swarm += up * 0.35 * (s.plan === 'hopper' ? 0.4 + 0.6 * saturate(0.4 - this.mu * 2) : 1);
      else if (s.plan === 'murmur') swarm += s.closest < 1e8 ? up * 0.4 : 0;
      else calls += near * up * s.voice * 0.55;
    }
    const low = saturate(1 - (this.player.r - this.R - 200) / 1500);
    this.noise.calls += (saturate(calls) * low - this.noise.calls) * 0.25;
    this.noise.swarm += (saturate(swarm) * low - this.noise.swarm) * 0.25;
  }
  /** How vocal the surroundings are, 0 to 1: voices, and the hum of the very small. */
  sound(): { calls: number; swarm: number } {
    return this.root.visible ? this.noise : { calls: 0, swarm: 0 };
  }

  nearby(focusWorld: THREE.Vector3, max: number): { kind: 'creature'; name: string; note: string; dist: number; pos: THREE.Vector3 }[] {
    const f = this.body.toLocal(focusWorld, new THREE.Vector3());
    const all: { s: Species; d: number; p: THREE.Vector3 }[] = [];
    if (this.root.visible) for (const s of this.species) s.each((p) => {
      const d = p.distanceTo(f);
      if (d < s.range * 1.1) all.push({ s, d, p: p.clone() });
    });
    all.sort((a, b) => a.d - b.d);
    // One of each kind first, then more of the same.
    const seen = new Set<Species>(), first = all.filter((a) => !seen.has(a.s) && !!seen.add(a.s)), lead = new Set(first), rest = all.filter((a) => !lead.has(a));
    const got = [...first, ...rest].slice(0, max).sort((a, b) => a.d - b.d);
    return got.map(({ s, d, p }) => ({ kind: 'creature', name: s.name, note: s.note, dist: d, pos: p.applyQuaternion(this.body.quat).add(this.body.pos) }));
  }

  dispose() {
    this.dead = true;
    this.work.clear();
    this.body.group.remove(this.root);
    this.world.fx.remove(this.sky);
    if (this.shade) this.world.fx.remove(this.shade);
    for (const t of this.trash) t.dispose();
    this.species.length = this.packs.length = this.grazers.length = this.hunters.length = this.close.length = this.foes.length = 0;
  }
}

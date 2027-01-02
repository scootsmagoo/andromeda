import * as THREE from 'three';
import { TAU, clamp, damp, saturate, smoothstep } from '../../../../core/math';
import { Rng, hash32 } from '../../../../core/rng';
import { CrashFx, Puff } from '../../../../render/crashfx';
import type { PlanetBody } from '../../../../render/planet';
import { WeatherFall, Lines, Whirl, type FallId } from '../../../../render/steads/weather-fall';
import { Finds } from '../../../../render/steads/weather-finds';
import { WeatherSky, ease } from '../../../../render/steads/weather-sky';
import { explorable } from '../../../../universe/sites';
import { HOMES, type Stead } from '../../../../universe/steads';
import type { PlanetDef } from '../../../../universe/types';
import { Forecast, IDS, SORTS, clockOf, dressAt, hourOf, middle, rose, snowLine, span, swell, type Air, type Event, type Visit, type WeatherId } from '../../../../universe/weather';
import { WeatherChip, type AlmanacView } from '../../../../ui/weather';
import type { Act, Ctx, Layer, Sight } from '../../../field';
import { sky as out } from '../../../shelter';
import { standing } from '../../../solids';
import { LOTS, type WorldLayer } from '../../kit';
import { seas } from '../seaways/sealife';
import { WeatherPost, postSite } from './post';
import { Voice } from './voice';
import { ICONS, OVER, named, outlook, season, when } from './words';

/**
 * The weather of the world the player is on. What happens when is worked out in universe/weather.ts; this looks at the clock, and sees
 * to it: clouds and thick air, light, wet and white ground, what falls, what strikes, what it does to people, and a word beforehand.
 */
type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), a = V(), b = V(), q = new THREE.Quaternion(), col = new THREE.Color();
interface WxBag { seen: string[]; told: string[]; lights: number }
const fresh = (): WxBag => ({ seen: [], told: [], lights: 0 });
/** How far off a front is drawn from, metres, and how long beforehand one is told of it, seconds. */
const SIGHT = 92e3, WARN = 200;
const THICK: Partial<Record<WeatherId, { top: number; soft: number; puff: number; lump: number; tall: number; cap: number; rgb: readonly [number, number, number] }>> = {
  drizzle: { top: 0, soft: 300, puff: 0.5, lump: 3200, tall: 8, cap: 0.7, rgb: [0.62, 0.66, 0.72] }, rain: { top: 0, soft: 300, puff: 0.75, lump: 3000, tall: 9, cap: 0.9, rgb: [0.5, 0.55, 0.62] }, storm: { top: 0, soft: 300, puff: 0.8, lump: 3000, tall: 9, cap: 0.93, rgb: [0.4, 0.45, 0.54] }, hail: { top: 0, soft: 300, puff: 0.6, lump: 2600, tall: 9, cap: 0.85, rgb: [0.66, 0.7, 0.76] },
  snow: { top: 0, soft: 400, puff: 0.5, lump: 2600, tall: 5, cap: 0.92, rgb: [0.84, 0.88, 0.94] }, blizzard: { top: 0, soft: 400, puff: 0.8, lump: 1500, tall: 2, cap: 1, rgb: [0.88, 0.92, 0.98] }, sand: { top: 1500, soft: 420, puff: 1, lump: 1900, tall: 1, cap: 1, rgb: [0.6, 0.36, 0.18] },
  acid: { top: 0, soft: 300, puff: 0.7, lump: 2800, tall: 9, cap: 0.88, rgb: [0.52, 0.6, 0.26] }, ash: { top: 0, soft: 300, puff: 0.7, lump: 2600, tall: 5, cap: 0.95, rgb: [0.27, 0.25, 0.25] }, ember: { top: 900, soft: 300, puff: 0.9, lump: 1700, tall: 1.4, cap: 0.9, rgb: [0.3, 0.16, 0.1] },
};
interface Bolt { line: Lines; t: number; at: V3; loud: number; late: number; size: number }
interface Lying { kind: 'glass' | 'stone'; mesh: THREE.Mesh; pos: V3; hot: number }
interface Streak { a: V3; d: V3; len: number; t: number; for: number; k: number; land: V3 | null }

export class Skies implements Layer {
  readonly forecast: Forecast; readonly voice: Voice; readonly sky: WeatherSky; readonly fall: WeatherFall; private c: Ctx; private gone = false;
 
  private list: Event[] = []; private asked = 0; private from = V(); private look = 0; /** What it is like where the player is. */ air: Air; /** The worst thing on its way or here. */ danger: Visit | null = null; /** Where the wind goes, planet axes, a unit. */ readonly to = V(1, 0, 0);
  /** Set by scripts: weather made to order. */ private staged: Event[] = [];
  private slots: { e: Event | null; k: number }[] = [{ e: null, k: 0 }, { e: null, k: 0 }]; private low: Event | null = null; private lowK = 0; private lowTop = 0; private pits = 0;
  private dark = 0; private ecl = 0; private flash = 0; private wet = 0; private coat = 0; private coatOf: WeatherId | null = null; private hollow = 0; /** How high the country lies, more or less. */ private land0 = 0; private roofed = false; private eye = 1.7; private high = 0;
  private base: { sun: THREE.Color; sky: THREE.Color; star: THREE.Color; wave: number; cloud: boolean }; private nighted = false;
  private chip = new WeatherChip(); private told = new Set<number>(); private passed = new Set<number>(); private news: { v: { icon: ReturnType<typeof iconOf>; title: string; sub: string; bad: boolean }; t: number } | null = null; private had = new Set<WeatherId>();
  private bolts: Bolt[] = []; private slot = -1; private doom: { at: V3; t: number; tall: { mesh: THREE.InstancedMesh; i: number; at: V3 } | null; top: number; mast: boolean } | null = null; private nextDoom = 25; private puffs: CrashFx | null = null; private finds: Finds | null = null; private lying: Lying[] = [];
  private whirls: { w: Whirl; a: number; way: number; life: number; hit: number }[] = []; private streaks: Streak[] = []; private trail: Lines | null = null; private nextStar = 1; private nextStone = 40; private bare = 0; private sting = 0;
  private ghost: { at: V3; wide: number; left: boolean } | null = null; private nextGhost = 8; private calls = 0; private callT = 0; private answer = 0; private pulseT = 0; private asking = 20; private glad = 0;
  /** Seconds waited for the house here to say where it stands. */ private patience = 0;
  private post: WeatherPost | null = null; private postOf: Stead | null = null; private postT = 0; private riding = 0; private was = V(); private go = V();
  constructor(readonly body: PlanetBody, c: Ctx) {
    this.c = c; const d = body.def;
    this.forecast = new Forecast(d, c.deals.p.clock - this.now); this.voice = new Voice(c.audio); this.sky = new WeatherSky(c.world, body); this.fall = new WeatherFall(c.world, body); this.air = this.forecast.at([], { x: 0, y: 1, z: 0 }, 0, 0);
    this.base = { sun: body.sunE.clone(), sky: body.view.skyAmb.clone(), star: body.view.starAmb.clone(), wave: body.view.wave, cloud: body.view.cloud }; const hue = (hash32(d.seed, 0xa0) % 100) / 100; if (d.type === 'exotic') { this.sky.low.setRGB(0.3, 0.5 + 0.5 * hue, 1); this.sky.tall.setRGB(1, 0.25, 0.7 * hue + 0.3); } else if (d.type === 'toxic') { this.sky.low.setRGB(0.7, 1, 0.15); this.sky.tall.setRGB(1, 0.5, 0.1); } else if (hue > 0.6) this.sky.tall.setRGB(1, 0.15, 0.3);
  }
  /** Seconds on the clock the sky goes by. */
  get now() { return this.c.time; }
  get bag(): WxBag { const g = this.c.bag<WxBag>('weather', fresh); if (!Array.isArray(g.seen)) g.seen = []; if (!Array.isArray(g.told)) g.told = []; if (!Number.isFinite(g.lights)) g.lights = 0; return g; }
  private saw(id: WeatherId) { const g = this.bag; if (g.seen.includes(id)) return false; g.seen.push(id); this.c.keep(); return true; }
  private tell(key: string, title: string, sub: string) { const g = this.bag; if (g.told.includes(key)) return; g.told.push(key); this.c.keep(); this.c.say(title, sub); }

  /** Weather to order, for scripts: `phase` -1 on its way, 0 overhead, 1 just gone, or anything between; `far` metres to one side. */
  stage(id: WeatherId, phase = 0, far = 0, k = 1) {
    const s = SORTS[id], p = a.copy(this.c.near).normalize().clone(), [e, n] = rose(p), R = this.forecast.R, t = this.now, r = (((s.wide[0] + s.wide[1]) / 2) * 1e3) / R, w = V(e.x + n.x * 0.3, e.y + n.y * 0.3, e.z + n.z * 0.3).normalize(), side = V().copy(p).cross(w), axis = side.clone(), pace = s.pace ? (s.pace[0] + s.pace[1]) / 2 / R : 0, len = s.how === 'front' ? 900 : 600;
    const at = p.clone().addScaledVector(side, far / R).normalize().applyAxisAngle(axis, s.how === 'front' ? phase * r * (phase > 0 ? 1.25 : 1.7) : 0); this.staged = this.staged.filter((x) => x.to > t - 400 && x.sort.how === 'hour'); this.staged.push({ id, sort: s, seed: 777, from: t - len / 2, to: t + len / 2, mid: at, axis, spin: pace, r, k, name: s.danger > 1 ? 'Ottoline' : null }); this.asked = 0; this.look = 0; this.told.clear(); this.had.clear();
  }
  clearStage() { this.staged = []; this.asked = 0; }

  update(dt: number, c: Ctx) {
    this.c = c; const B = this.body, R = B.def.radius, t = this.now, up = a.copy(c.near).normalize().clone(), ground = Math.max(B.def.ocean ? 0 : -1e9, B.heightAt(up)), alt = c.near.length() - R; this.high = alt - ground; this.land0 = this.land0 === 0 ? ground : ease(this.land0, ground, 0.05, dt); const room = !!c.room, here = c.world.nearest === B;
    this.go.copy(c.near).sub(this.was); this.was.copy(c.near); if (dt > 1e-4 && this.go.length() < 900 * dt) this.go.divideScalar(dt); else this.go.set(0, 0, 0);
    // What is about: a list that will do for some minutes, and the sum of it ten times a second.
    if ((this.asked -= dt) <= 0 || this.from.distanceTo(c.near) > 9000) { this.asked = 25; this.from.copy(c.near); this.list = this.staged.length ? this.staged : this.high < 90e3 ? [...this.forecast.near(up, t - 460, t + 400, 50e3), ...this.forecast.shadows(t, t + 400)] : []; }
    if ((this.look -= dt) <= 0) { this.look = 0.1; this.air = this.forecast.at(this.list, up, t, alt); if (this.high > 60e3) Object.assign(this.air, { dark: 0, wind: 0 }); this.to.copy(this.air.to as V3); }
    const A = this.air, sun = b.copy(B.sunDir).applyQuaternion(q.copy(B.quat).invert()).clone(), high = sun.dot(up), day = smoothstep(-0.06, 0.1, high), base = B.view.cloud && B.def.clouds ? B.def.clouds.base : 2600, under = 1 - smoothstep(base * 0.7, base * 1.2, alt);
    const W = c.walker; this.roofed = room || c.snug || (!!W && !!c.feet && W.on.ceiling(c.feet) < W.on.height(c.feet) + 9); const shut = this.roofed || (!c.feet && !!c.craft.parked); this.hollow = ease(this.hollow, this.roofed ? 1 : 0, 2.5, dt);
    this.light(dt, A, sun, high, day, under, here); this.fronts(dt, up, sun, high, alt, base); this.ground(dt, A, up, alt); this.drops(dt, A, up, day, room, under, here);
    const loud = here ? under * (1 - smoothstep(3000, 9000, this.high)) * (room ? 0.15 : 1) : 0, open = this.roofed ? 0.3 : 1, wet = Math.max(A.rain, A.acid * 0.9, A.hail * 0.8); this.voice.set(dt, { rain: wet * loud * open, roof: (shut ? wet : 0) * loud, wind: saturate((A.wind - 6) / 17) * loud * (this.roofed ? 0.45 : 1), fizz: (Math.max(A.sand, A.acid * 0.5, A.ember * 0.6) * open + A.static * 0.5) * loud }, 0.7 + 0.5 * Math.sin(t * 0.37) * Math.sin(t * 0.83));
    this.thunder(dt, A, up, alt, room); this.dance(dt, A, up, room, high); this.stars(dt, A, up, high, room); this.lights(dt, A, high, room); this.lies(dt, A, up, high, room); this.body_(dt, A, up, room);
    this.posts(dt, c); this.words(dt, A, up, room, high); if (this.puffs) this.puffs.update(dt, B.def.gravity); this.sky.near = 5 * this.hollow; this.sky.update(t); for (const l of this.lying) l.hot = Math.max(0, l.hot - dt);
  }

  // ---- What it looks like

  private light(dt: number, A: Air, sun: V3, high: number, day: number, under: number, here: boolean) {
    const B = this.body, L = B.lit, S = this.sky; this.dark = ease(this.dark, A.dark * under, 0.9, dt); this.flash *= Math.exp(-dt * 5.5); if (this.flash < 0.003) this.flash = 0;
    // The companion goes over the sun: how far its middle is off, in units of both of them just touching.
    const size = this.c.world.sys.starRadius / B.pos.length(), off = Math.hypot(...A.shade), on = A.eclipse > 0.001 && off < 1.15; let cov = 0; if (on) cov = smoothstep(1, 0.03, off);
    this.ecl = cov; const E = 1 - 0.965 * cov ** 1.6, D = 1 - 0.93 * this.dark; B.sunE.copy(this.base.sun).multiplyScalar(E); L.uSunE.value.copy(B.sunE).multiplyScalar(D); B.view.skyAmb.copy(this.base.sky).multiplyScalar(E); L.uSkyAmb.value.copy(B.view.skyAmb).multiplyScalar(1 - 0.42 * this.dark); const f = this.flash * (out.calm ? 0.25 : 1); L.uStarAmb.value.setRGB(this.base.star.r + f * 1.5, this.base.star.g + f * 1.7, this.base.star.b + f * 2.1);
    if (here && cov > 0.02 && !this.c.world.sealed) { this.c.world.night = 1 + 22 * smoothstep(0.75, 1, cov); this.nighted = true; } else if (this.nighted) { this.c.world.night = 1; this.nighted = false; }
    S.eclipse = on ? 1 : 0; if (on) { const [e, n] = rose(sun); S.discR = size * 1.05; S.disc.copy(sun).addScaledVector(e as V3, A.shade[0] * 2 * size).addScaledVector(n as V3, A.shade[1] * 2 * size).normalize(); S.discC.copy(B.view.skyAmb).multiplyScalar(0.12); S.corona = smoothstep(0.93, 1, cov) * 1.6; }
    // A bow wants low sun behind one and rain in front.
    const bow = A.bow * smoothstep(0.02, 0.14, high) * smoothstep(0.66, 0.5, high) * (1 - this.dark); S.bow = ease(S.bow, bow, 0.7, dt) < 0.004 && bow === 0 ? 0 : ease(S.bow, bow, 0.7, dt); S.twice = A.twice ? 1 : 0; S.bowC.copy(B.sunE).multiplyScalar(0.1 * (0.5 + 0.5 * day));
    const halo = A.halo * smoothstep(0.02, 0.12, high); S.halo = Math.abs(S.halo - halo) < 0.003 ? halo : ease(S.halo, halo, 0.6, dt); S.haloC.copy(B.sunE).multiplyScalar(0.085);
  }
  /** How air that thick looks, by this light. */
  private lit(rgb: readonly [number, number, number], high: number, into: THREE.Color, k = 1, sunny = 1) { const B = this.body, s = sunny * smoothstep(-0.08, 0.2, high) * (0.045 + 0.1 * Math.max(0, high)), f = this.flash * (out.calm ? 0.25 : 1); return into.copy(B.sunE).multiplyScalar(s * (1 - 0.5 * this.dark)).add(col.copy(B.view.skyAmb).multiplyScalar(0.24 * smoothstep(-0.15, 0.2, high))).add(col.copy(B.view.starAmb).multiplyScalar(0.07)).add(col.setRGB(0.25, 0.29, 0.36).multiplyScalar(f)).multiply(col.setRGB(...rgb)).multiplyScalar(k); }
  private fronts(dt: number, up: V3, sun: V3, high: number, alt: number, base: number) {
    void sun; const t = this.now, R = this.forecast.R, B = this.body, far = (e: Event) => { const m = middle(e, t); return Math.hypot(m.x - up.x, m.y - up.y, m.z - up.z) * R - e.r * R; }, show = this.high < 90e3;
    // The two nearest are drawn. One that has to make room for a nearer one goes first, and it is far enough off for nobody to see it go.
    const best: [number, Event][] = []; if (show) for (const e of this.list) { if (e.sort.how !== 'front' || e.id === 'gale' || t < e.from || t > e.to) continue; const d = far(e) - (this.slots.some((s) => s.e === e) ? 9e3 : 0); if (d < SIGHT) best.push([d, e]); } best.sort((x, y) => x[0] - y[0]); best.length = Math.min(2, best.length);
    for (const s of this.slots) if (s.e && !best.some((x) => x[1] === s.e) && (s.k = ease(s.k, 0, 2.5, dt)) < 0.01) s.e = null; for (const [, e] of best) if (!this.slots.some((s) => s.e === e)) { const s = this.slots.find((x) => !x.e); if (s) { s.e = e; s.k = 0; } }
    let clouds = false; this.slots.forEach((s, i) => {
      const e = s.e, m = this.sky.murk[i]!, F = B.view.front[i]!, K = B.view.frontK[i]!; if (!e) { m.sigma = 0; K.set(0, 0, 0, 0); return; } const gone = far(e), want = best.some((x) => x[1] === e); if (want) s.k = Math.min(1, s.k + dt * 0.25); const S = e.sort, k = swell(e, t) * s.k * e.k * smoothstep(SIGHT, SIGHT * 0.75, gone), mid = middle(e, t) as V3, T = THICK[e.id]!;
      F.set(mid.x, mid.y, mid.z, e.r * 1.12); K.set(e.id === 'sand' ? 0 : S.cover * k, S.dark * k, Math.min(0.6, S.edge + 0.1), 0); if (K.x > 0.01) clouds = true; m.mid.copy(mid); m.r = e.r * R; m.edge = e.id === 'sand' ? S.edge : Math.max(0.68, S.edge); m.sigma = S.see ? ((e.id === 'sand' || e.id === 'blizzard' ? 2.6 : 2) / S.see) * k : 0; m.top = T.top ? T.top + this.land0 : base * 1.02; m.soft = T.soft; m.puff = T.puff; m.lump = T.lump; m.tall = T.tall; m.cap = T.cap;
      const P = B.def.palette.sand, rgb: [number, number, number] = e.id === 'sand' ? [0.25 + P[0] * 0.55, 0.14 + P[1] * 0.55, 0.05 + P[2] * 0.55] : [...T.rgb]; this.lit(rgb, high, m.rgb, 1 - 0.35 * S.dark * smoothstep(4000, 0, gone), 1 - 0.9 * S.dark); if (e.id === 'ember') m.rgb.add(col.setRGB(0.05, 0.012, 0.002).multiplyScalar(k));
    });
    if (!this.base.cloud) B.view.cloud = clouds && !!B.def.atmosphere; if (clouds && !B.def.clouds) { B.view.cBase = 2600; B.view.cThick = 1500; B.view.cloudCol.setRGB(...(THICK[this.slots.find((s) => s.e)?.e?.id ?? 'rain']!.rgb)).lerp(col.setRGB(1, 1, 1), 0.35); }
    // What lies in the low ground: where that is, by the lowest of a ring of places round about.
    const A = this.air, want = A.fog > A.spores ? 'fog' : 'bloom', k = Math.max(A.fog, A.spores * 0.9); if (!this.low || this.low.id !== want) { if (this.lowK < 0.01) this.low = this.list.find((e) => e.id === want && t > e.from && t < e.to) ?? null; else this.lowK = ease(this.lowK, 0, 1.5, dt); } else this.lowK = ease(this.lowK, this.high < 40e3 ? k : 0, 0.5, dt);
    const m = this.sky.murk[2]!, l = this.low; if (!l || this.lowK < 0.004) { m.sigma = 0; this.lowTop = 0; return; } if ((this.pits -= dt) < 0) { this.pits = 2; const [e, n] = rose(up), h: number[] = []; for (let i = 0; i < 22; i++) { const r = 250 + i * 150, w = i * 2.4; h.push(Math.max(B.def.ocean ? 0 : -1e9, B.heightAt(b.copy(up).multiplyScalar(R).addScaledVector(e as V3, Math.cos(w) * r).addScaledVector(n as V3, Math.sin(w) * r).normalize()))); } h.sort((x, y) => x - y); const top = h[5]! + (want === 'fog' ? 34 : 60); this.lowTop = this.lowTop ? this.lowTop + (top - this.lowTop) * 0.35 : top; } void alt;
    m.r = 0; m.sigma = (want === 'fog' ? 3.2 / 190 : 2 / 900) * this.lowK; m.top = this.lowTop; m.soft = want === 'fog' ? 24 : 45; m.puff = 0.9; m.lump = want === 'fog' ? 620 : 300; m.tall = 0.35; m.cap = 1; this.lit(want === 'fog' ? [0.86, 0.9, 0.96] : [0.5, 0.75, 0.4], high, m.rgb); if (want === 'bloom') m.rgb.add(col.setRGB(0.008, 0.02, 0.007).multiplyScalar(this.lowK));
  }
  private ground(dt: number, A: Air, up: V3, alt: number) {
    const B = this.body, d = B.def, L = B.lit, W = L.uWx.value, first = W.x === 0 && this.wet === 0 && A.wet > 0.02; this.wet = first ? A.wet : ease(this.wet, A.wet, A.wet > this.wet ? 0.12 : 0.05, dt); if (this.wet < 0.004) this.wet = 0; W.x = d.type === 'molten' ? 0 : Math.max(this.wet, B.damp);
    // A coat of whatever it is builds up while that falls, and goes again after.
    const on: [WeatherId, number][] = [['snow', A.snow], ['ash', A.ash], ['sand', A.sand * 0.45], ['hail', A.hail * 0.5]]; let id: WeatherId | null = null, most = 0.02; for (const [i, k] of on) if (k > most) { most = k; id = i; } if (id && (this.coat < 0.02 || this.coatOf === id)) this.coatOf = id; this.coat = id && id === this.coatOf ? Math.min(0.85 * Math.min(1, most * 1.5), this.coat + dt * 0.011) : Math.max(0, this.coat - dt * (this.coatOf === 'hail' ? 0.02 : 0.0035) * (id ? 6 : 1)); W.z = this.coat;
    const C = L.uWxCoat.value; if (this.coatOf === 'ash') C.setRGB(0.12, 0.115, 0.115); else if (this.coatOf === 'sand') C.setRGB(...d.palette.sand); else C.setRGB(0.8, 0.84, 0.9);
    const y = this.forecast.year(up, this.now), line = snowLine(d, up.y, y); W.y = d.type !== 'ice' && line < d.snowLine - 40 ? line + smoothstep(25e3, 110e3, this.high) * 9000 : 1e9; if (W.y < 1e8) W.z = Math.max(W.z, 0.55 * smoothstep(line - 100, line + 350, alt) * (1 - smoothstep(2e3, 6e3, this.high))); const D = dressAt(d, up.y, y), F = L.uWxLeaf.value; F.set(D.tint[0], D.tint[1], D.tint[2], D.k); W.w = D.bare;
    if (d.ocean) { B.view.wave = this.base.wave * (1 + clamp((A.wind - 5) / 16, 0, 1) * 0.9); }
  }
  private want: Partial<Record<FallId, number>> = {}; private e = V(); private s = V();
  private drops(dt: number, A: Air, up: V3, day: number, room: boolean, under: number, here: boolean) {
    const B = this.body, c = this.c, k = room || !here || (B.def.ocean && this.high < -0.5) ? 0 : under, w = this.want, cold = A.snow; w.drizzle = A.id === 'drizzle' ? Math.min(1, A.rain * 2.6) * k : 0; w.rain = A.id === 'drizzle' ? 0 : A.rain * k; w.acid = A.acid * k; const white = this.slots.some((s) => s.e?.id === 'blizzard') ? smoothstep(0.3, 0.7, A.wind / 19) : 0; w.snow = cold * (1 - white) * k; w.blizzard = cold * white * k; w.hail = A.hail * k; w.ash = A.ash * k; w.ember = A.ember * k; w.sand = A.sand * k; w.grit = Math.max(A.sand, B.def.type === 'desert' ? saturate((A.wind - 11) / 12) * 0.6 : 0) * k; w.spores = A.spores * k; w.dust = A.glitter * k * day; w.sparks = A.static * k;
    const on = Object.values(w).some((v) => v! > 0) || this.fall.busy; if (!on) return; const W = c.walker; this.eye = c.world.camPos.distanceTo(B.pos) - B.def.radius - B.heightAt(b.copy(B.toLocal(c.world.camPos, b)).normalize()); this.fall.roofs.look(W && c.feet && !room ? c.feet : null, (p) => W!.on.ceiling(p), B.def.radius, c.world.thrifty ? 10 : 20);
    const wind = b.copy(this.to).multiplyScalar(A.wind * (0.85 + 0.3 * Math.sin(c.time * 0.7) * Math.sin(c.time * 0.31))), inside = !c.feet && c.world.camPos.distanceTo(c.craft.pos) < c.craft.radius ? c.craft.radius * 0.85 : 0; this.fall.step(dt, c.time, w, wind, up, this.eye, B.def.palette.sand, c.feet ? ZERO : this.go, inside);
    this.e.set(up.z, 0, -up.x).normalize(); if (this.e.lengthSq() < 0.5) this.e.set(1, 0, 0); this.s.copy(this.e).cross(up); const P = W?.on; this.fall.crowns(dt, c.feet && P ? Math.max(w.rain, w.acid, w.hail, w.drizzle * 0.4) : 0, A.acid > A.rain ? 1 : 0, A.acid > A.rain ? [0.75, 0.9, 0.5] : [0.8, 0.86, 0.95], c.near, this.e, this.s, (p) => { const g = B.heightAt(a.copy(p).normalize()); p.setLength(B.def.radius + g + 1.2); if (P!.ceiling(p) < g + 14) return -Infinity; p.setLength(B.def.radius + g + 2.4); const f = P!.floor(p); return Math.max(f, B.def.ocean ? 0 : -1e9); });
  }

  // ---- Lightning

  private bolt(from: V3, foot: V3, seed: number, wide: number, size: number) { let x = this.bolts.find((q) => q.t > 1.2 && q.late < 0); if (!x) { if (this.bolts.length >= 4) return; x = { line: new Lines(this.c.world, this.body, 130, [0.72, 0.8, 1], wide), t: 9, at: V(), loud: 0, late: -1, size: 1 }; this.bolts.push(x); } x.line.wide = wide; x.line.fork(seed, from, foot); x.t = 0; x.at.copy(foot); x.size = size; const d = foot.distanceTo(this.c.near); x.loud = clamp(1.15 - d / 9000, 0.06, 1); x.late = Math.min(9, d / 340); const near = smoothstep(7000, 300, d); this.flash = Math.max(this.flash, 0.25 + 0.75 * near); this.body.view.bolt.set(...foot.clone().normalize().toArray(), 9); }
  /** Lets go at a spot, planet axes. */
  strike(at: V3, seed: number, near: boolean, top = 0) { const R = this.body.def.radius, up = b.copy(at).normalize().clone(), base = this.body.def.clouds?.base ?? 2600, r = new Rng(seed), [e, n] = rose(up), hi = up.clone().multiplyScalar(R + Math.min(base, 2600)).addScaledVector(e as V3, r.range(-700, 700)).addScaledVector(n as V3, r.range(-700, 700)); this.bolt(hi, at.clone().addScaledVector(up, top), seed, near ? 0.14 : 2, near ? 120 : 60); }
  private thunder(dt: number, A: Air, up: V3, alt: number, room: boolean) {
    const c = this.c, B = this.body, R = B.def.radius, t = this.now, V4 = B.view.bolt; V4.w *= Math.exp(-dt * 7); if (V4.w < 0.02) V4.w = 0;
    for (const x of this.bolts) { x.t += dt; x.line.k = x.t < 0.5 ? 95 * Math.exp(-x.t * 8) * (out.calm ? 0.35 : 1) : 0; if (x.t < 0.6) x.line.place(); if (x.late >= 0 && (x.late -= dt) < 0) { c.audio.rumble(x.size, x.loud * (this.roofed ? 0.55 : 1), 'crack'); if (x.loud > 0.95) c.shake(0.25); } }
    const e = this.slots.map((s) => s.e).find((x) => x && x.sort.bolts && swell(x, t) > 0.3) ?? null, s = Math.floor(t / 3.1); if (e && s !== this.slot) {
      const r = new Rng(hash32(e.seed, 0xb017, s)); const m = middle(e, t) as V3, gap = Math.hypot(m.x - up.x, m.y - up.y, m.z - up.z) * R; if (r.chance(0.42) && gap < 70e3) { const over = gap < e.r * R * 0.8, [x, n] = rose(over ? up : m), w = r.range(0, TAU), d = over ? 700 + 5200 * r.next() ** 1.3 : e.r * R * 0.7 * Math.sqrt(r.next()), p = V().copy(over ? up : m).multiplyScalar(R).addScaledVector(x as V3, Math.cos(w) * d).addScaledVector(n as V3, Math.sin(w) * d).normalize(); p.multiplyScalar(R + Math.max(B.def.ocean ? 0 : -1e9, B.heightAt(p))); if (this.high < 9000) this.strike(p, r.seed(), false); }
    } this.slot = s;
    // And the near ones: trees, masts, and whoever stands out. Those are announced.
    if (this.doom) { const D = this.doom; D.t -= dt; if (D.t <= 0) { this.doom = null; this.land(D, room); } else if (D.t < 1.6 && Math.random() < dt * 30) this.spark(D.at, 3 + D.top * 0.5, 1); return; }
    if (!c.feet || room || A.bolts < 3 || alt > 6000) { this.nextDoom = Math.max(this.nextDoom, 8); return; } if ((this.nextDoom -= dt) > 0) return; const r = new Rng(hash32(Math.floor(t), 0xd00d)); this.nextDoom = r.range(24, 52); const feet = c.feet, post = this.post, P = W3(feet); let tall: NonNullable<Skies['doom']>['tall'] = null, top = 0, mast = false; const at = V();
    if (post && post.tip.distanceTo(feet) < 150) { at.copy(post.tip); mast = true; } else { let best = 4; for (const x of standing(B).list(P, 75)) if (x.kind === 'tree' && x.h > best && x.at.distanceTo(feet) > 3) { best = x.h; tall = x; at.copy(x.at); top = x.h; } if (!tall) { if (this.roofed || r.chance(0.35)) { const [x, n] = rose(up), w = r.range(0, TAU), d = r.range(22, 60); at.copy(feet).addScaledVector(x as V3, Math.cos(w) * d).addScaledVector(n as V3, Math.sin(w) * d); at.setLength(R + B.heightAt(a.copy(at).normalize())); } else at.copy(feet); } }
    this.doom = { at, t: 3, tall, top, mast }; const d = at.distanceTo(feet) - top * 0; if (d < 14 && !this.roofed) { c.say(tall ? 'That tree is humming' : 'The hair on your neck stands up', 'Lightning. Get away from here, now.', true); c.audio.alarm(); c.shake(0.08); }
  }
  private fx() { if (!this.puffs) this.puffs = new CrashFx(this.c.world, this.body); return this.puffs; }
  private spark(at: V3, hi: number, n: number) { const P = this.fx(), u = b.copy(at).normalize(); P.lay(at, q.setFromUnitVectors(UP, u)); for (let i = 0; i < n; i++) P.put(Puff.Spark, Math.random() - 0.5, Math.random() * hi, Math.random() - 0.5, (Math.random() - 0.5) * 2, 2, (Math.random() - 0.5) * 2, 0.6, 0.5); }
  private land(D: NonNullable<Skies['doom']>, room: boolean) {
    const c = this.c, B = this.body, up = b.copy(D.at).normalize().clone(); this.strike(D.at, hash32(Math.floor(this.now * 10), 7), true, D.mast ? 0 : D.top); c.audio.boom(50, clamp(1.2 - D.at.distanceTo(c.near) / 260, 0.2, 1)); const P = this.fx(); P.lay(D.at, q.setFromUnitVectors(UP, up)); for (let i = 0; i < 26; i++) P.put(Puff.Spark, 0, D.mast ? 0 : D.top * Math.random(), 0, (Math.random() - 0.5) * 9, 2 + Math.random() * 7, (Math.random() - 0.5) * 9, 1, 1.2); for (let i = 0; i < 7; i++) P.put(Puff.Smoke, 0, 0.5 + D.top * Math.random() * 0.8, 0, (Math.random() - 0.5) * 1.5, 1.2, (Math.random() - 0.5) * 1.5, 1.1, 1.5);
    if (D.mast) { this.post?.struck(this.danger); this.tell('mast', 'The mast took it', 'There is a charge in the jar at the foot of it.'); return; } if (D.tall) { const way = V().copy(c.near).sub(D.at).negate(); standing(B).fell(D.tall, way.lengthSq() > 1 ? way.normalize() : rose(up)[0] as V3); }
    const g = V().copy(D.at); if (B.heightAt(a.copy(D.at).normalize()) > (B.def.ocean ? 0.5 : -1e9)) this.leave('glass', g.addScaledVector(rose(up)[0] as V3, D.tall ? 1.6 : 0), 3); if (room || this.roofed || !c.feet) return; const d = D.at.distanceTo(c.feet); if (d < 11) { const k = 1 - d / 11; c.hurt(8 + 30 * k); c.shove(V().copy(c.feet).sub(D.at).addScaledVector(up, 2).setLength(4 + 7 * k), 0.5 * k); c.say('Struck by lightning', 'Under a roof it cannot find you.', true); }
  }
  private leave(kind: Lying['kind'], at: V3, hot: number) { this.finds ??= new Finds(this.body, this.c.world.tex.detail); const R = this.body.def.radius; at.setLength(R + this.body.heightAt(a.copy(at).normalize())); this.lying.push({ kind, pos: at.clone(), hot, mesh: this.finds.put(kind, at, (this.now * 7) % 6.28) }); if (this.lying.length > 7) this.finds.take(this.lying.shift()!.mesh); }

  // ---- Things that go about

  private dance(dt: number, A: Air, up: V3, room: boolean, high: number) {
    const c = this.c, B = this.body, want = A.devils * smoothstep(0.1, 0.25, high) > 0.25 && this.high < 400 && !room ? (c.world.thrifty ? 2 : 3) : 0, R = B.def.radius, [e, n] = rose(up) as [V3, V3];
    if (this.whirls.length < want && Math.random() < dt * 0.5) { const r = new Rng(hash32(Math.floor(this.now), this.whirls.length)), P = B.def.palette.sand, w = new Whirl(c.world, B, r.range(24, 64), [P[0] * 0.8 + 0.1, P[1] * 0.8 + 0.08, P[2] * 0.8 + 0.06]), an = r.range(0, TAU), d = r.range(60, 190); w.pos.copy(c.near).addScaledVector(e, Math.cos(an) * d).addScaledVector(n, Math.sin(an) * d); this.whirls.push({ w, a: an + 3 + r.range(-0.7, 0.7), way: r.range(0, 9), life: r.range(40, 90), hit: 0 }); }
    this.whirls = this.whirls.filter((x) => {
      x.life -= dt; x.way += dt; x.a += Math.sin(x.way * 0.31) * dt * 0.5; x.w.pos.addScaledVector(e, Math.cos(x.a) * 5.5 * dt).addScaledVector(n, Math.sin(x.a) * 5.5 * dt); const u = a.copy(x.w.pos).normalize(), h = B.heightAt(u); x.w.pos.setLength(R + h); if (B.def.ocean && h < 0.5) x.life = Math.min(x.life, 2); const d = x.w.pos.distanceTo(c.near); if (d > 420 || want === 0) x.life = Math.min(x.life, 2.5); x.w.k = clamp(x.w.k + dt * (x.life > 2.5 ? 0.4 : -0.5), 0, 1); x.w.place(c.time); x.hit -= dt;
      if (d < 4.2 && x.hit <= 0 && x.w.k > 0.5 && !room) { const r = c.riding as unknown as { id: string; sim?: { vel: V3 } } | null; if (c.free && c.walker?.on.body) { x.hit = 3; c.walker.push(V().copy(up).multiplyScalar(13 + x.w.tall * 0.09)); c.audio.whoosh(1); c.shake(0.15); this.tell('devil', 'Up you go', 'Hold Space to come down gently.'); } else if (r?.sim) { x.hit = 3; r.sim.vel.addScaledVector(up, 5); c.audio.whoosh(1); } }
      if (d < 40 && Math.random() < dt * 1.2) c.audio.whoosh(0.5 * (1 - d / 40)); if (x.life <= 0 && x.w.k <= 0) { x.w.dispose(); return false; } return true;
    });
  }
  private stars(dt: number, A: Air, up: V3, high: number, room: boolean) {
    const c = this.c, k = A.meteors * smoothstep(-0.05, -0.18, high) * (1 - A.cover), on = k > 0.15 && !room && this.high < 20e3; if (!on && !this.streaks.length) return; const B = this.body, [e, n] = rose(up) as [V3, V3]; this.trail ??= new Lines(c.world, B, 24, [0.85, 0.95, 1], 6);
    if (on) { const ev = this.list.find((x) => x.id === 'meteors' && x.from < this.now && x.to > this.now), seed = ev?.seed ?? 1, dir = (seed % 628) / 100, fromX = Math.cos(dir), fromY = Math.sin(dir);
      if ((this.nextStar -= dt) < 0) { this.nextStar = (0.5 + 3.2 * Math.random() ** 2) / k; const w = Math.random() * TAU, r = 20e3 + 55e3 * Math.sqrt(Math.random()), H = 24e3 + Math.random() * 9e3; this.streaks.push({ a: V().copy(up).multiplyScalar(H).addScaledVector(e, Math.cos(w) * r).addScaledVector(n, Math.sin(w) * r), d: V().addScaledVector(e, fromX).addScaledVector(n, fromY).addScaledVector(up, -0.45).normalize(), len: 9e3 + 16e3 * Math.random(), t: 0, for: 0.5 + 0.6 * Math.random(), k: 2 + 7 * Math.random() ** 2, land: null }); }
      if ((this.nextStone -= dt) < 0 && c.feet && this.lying.filter((l) => l.kind === 'stone').length < 3) { const r = new Rng(hash32(seed, Math.floor(this.now / 30))); this.nextStone = r.range(80, 150); for (let i = 0; i < 6; i++) { const w = r.range(0, TAU), d = r.range(170, 420), p = V().copy(c.near).addScaledVector(e, Math.cos(w) * d).addScaledVector(n, Math.sin(w) * d).normalize(), h = B.heightAt(p); if (B.def.ocean && h < 1) continue; p.multiplyScalar(B.def.radius + h); const back = V().addScaledVector(e, -fromX).addScaledVector(n, -fromY).addScaledVector(up, 1.1).normalize(); this.streaks.push({ a: p.clone().addScaledVector(back, 9000), d: back.negate(), len: 9000, t: 0, for: 2.6, k: 34, land: p }); this.voice.fall(0.8); break; } } }
    const L = this.trail; L.clear(); L.at.copy(c.near); this.streaks = this.streaks.filter((s) => { s.t += dt / s.for; const h = Math.min(1, s.t), g = s.land ? 0.28 : 0.55, from = s.land ? b.copy(s.a).sub(c.near).clone() : s.a; if (s.t < 1) { const x = from.clone().addScaledVector(s.d, s.len * h), y = from.clone().addScaledVector(s.d, s.len * Math.max(0, h - g)), f = s.land ? 1 : Math.sin(Math.PI * Math.min(1, h * 1.02)); L.seg(y, x, 0, s.k * Math.max(0, f), s.land ? 0.3 : 0.3, s.land ? 2 : 1.6); return true; } if (s.land) this.crash(s.land, up); return false; }); L.flush(); L.k = L.n ? 1 : 0; L.place();
  }
  private crash(at: V3, up: V3) { const c = this.c, d = at.distanceTo(c.near), P = this.fx(); P.lay(at, q.setFromUnitVectors(UP, b.copy(at).normalize())); for (let i = 0; i < 22; i++) { P.put(Puff.Spark, 0, 0.3, 0, (Math.random() - 0.5) * 16, 5 + Math.random() * 12, (Math.random() - 0.5) * 16, 1.4, 1.6); if (i < 12) P.put(Puff.Dust, 0, 0.3, 0, (Math.random() - 0.5) * 7, 2 + Math.random() * 4, (Math.random() - 0.5) * 7, 1.6, 1.8); } this.flash = Math.max(this.flash, 0.35); void up; c.audio.boom(40, clamp(1 - d / 700, 0.25, 1)); c.shake(0.12); this.leave('stone', at, 14); c.say('One came down', `${Math.round(d / 10) * 10} m off. Let it cool first.`); }
  /** The lights to north or south: now and then they blink, so many times, and wait. */
  private lights(dt: number, A: Air, high: number, room: boolean) {
    const S = this.sky, c = this.c, k = A.aurora * smoothstep(-0.04, -0.2, high) * (1 - 0.85 * A.cover), ev = this.list.find((x) => x.id === 'aurora' && x.from < this.now && x.to > this.now); S.aurora = Math.abs(S.aurora - k) < 0.003 ? k : ease(S.aurora, k * (1 + this.glad), 0.5, dt); if (ev) S.over.copy(ev.mid as V3); this.glad = Math.max(0, this.glad - dt * 0.05);
    this.pulseT += dt; S.pulse *= Math.exp(-dt * 1.5); S.wave += dt * 0.9; if (S.wave > 400) S.wave -= 400; if (k < 0.3 || room || !c.feet) { this.calls = 0; this.asking = Math.max(this.asking, 12); return; } const blink = (i: number) => { S.pulse = 1; S.wave = 0; this.voice.glass(i, 0.8); };
    if (this.calls > 0) {
      const gap = 1.1; if (this.callT < this.calls) { if (this.pulseT > gap) { this.pulseT = 0; blink(this.callT); this.callT++; } return; }
      // It waits. A lamp on and off is one; so is a wave.
      if (c.input.pressed('KeyH') || c.input.pressed('KeyG')) { this.answer++; this.pulseT = 0; } if (this.answer && this.pulseT > 1.8) { if (this.answer === this.calls) { this.glad = Math.min(2.2, this.glad + 0.7); S.pulse = 1.4; for (let i = 0; i < 3; i++) this.voice.glass(i + this.calls - 1, 0.7); const g = this.bag; g.lights++; c.keep(); if (g.lights === 1) c.say('It counted with you', 'The whole sky brightens.'); if (g.lights % 3 === 0) { c.pack.add('lumen', 1); c.say('Something drifts down', 'Lumen crystal. It is warm.'); } this.asking = 14; } else { this.voice.tick(0.5); this.asking = 7; } this.calls = 0; } else if (this.pulseT > 14) { this.calls = 0; this.asking = 35; } return;
    }
    if ((this.asking -= dt) < 0) { this.calls = 1 + (hash32(Math.floor(this.now), 3) % 3); this.callT = 0; this.answer = 0; this.pulseT = 9; this.tell('aurora', 'The lights are blinking', 'Count them, and blink back as often: H is your lamp.'); }
  }
  /** What is not there. */
  private lies(dt: number, A: Air, up: V3, high: number, room: boolean) {
    const S = this.sky, c = this.c, k = A.mirage * smoothstep(0.1, 0.35, high) * (this.high < 120 && !room ? 1 : 0); S.heat = Math.abs(S.heat - k) < 0.004 ? k : ease(S.heat, k, 0.8, dt); const G = this.ghost; if (!G) { S.ghostK = Math.max(0, S.ghostK - dt * 0.6); if (k > 0.3 && c.near && (this.nextGhost -= dt) < 0) { this.nextGhost = 30; const r = new Rng(hash32(Math.floor(this.now / 60), 0x6057)), [e, n] = rose(up) as [V3, V3]; let best: V3 | null = null, flat = 60; for (let i = 0; i < 7; i++) { const w = r.range(0, TAU), d = r.range(900, 1500), p = V().copy(c.near).addScaledVector(e, Math.cos(w) * d).addScaledVector(n, Math.sin(w) * d).normalize(), h = B0(this.body, p), g = Math.abs(h - this.body.heightAt(up)) + 1; if (g < flat) { flat = g; best = p.multiplyScalar(this.body.def.radius + h); } } if (best) { this.ghost = { at: best, wide: r.range(0.1, 0.2), left: false }; S.ghost.copy(best); S.ghostSeed = r.int(1, 90); } } return; }
    const d = G.at.distanceTo(c.near), want = k * smoothstep(260, 620, d) * smoothstep(3200, 2400, d); S.ghostW = G.wide * clamp(1200 / Math.max(300, d), 0.5, 1.8); S.ghostK = ease(S.ghostK, want, 0.7, dt); if (d < 620 && !G.left && S.ghostK < 0.12 && c.feet) { G.left = true; this.tell('mirage', 'There is nothing here', 'Hot air over hot ground. It can do a whole town on a good day.'); } if (k < 0.05 || d > 3300 || (G.left && d < 620)) { if (S.ghostK < 0.02) { this.ghost = null; this.nextGhost = 70; } }
  }

  // ---- What it does to people

  private body_(dt: number, A: Air, up: V3, room: boolean) {
    const c = this.c, W = c.walker, on = !!W?.on.body && !!c.feet, wind = A.wind, low = 1 - smoothstep(1500, 3500, this.high); out.gale.copy(this.to).applyQuaternion(this.body.quat).multiplyScalar(Math.max(0, wind - 6) * low * (c.feet ? 0 : 1)); out.blow = clamp((wind - 5) * 0.55, 0, 8) * (seas.get(this.body) ? 1 : 0); out.rain = low * saturate(Math.max(A.rain, A.snow)); out.hide = room ? 0 : saturate(Math.max(A.sand, A.snow * saturate(wind / 15), A.rain * 0.45, A.ash * 0.5, A.ember * 0.5, this.lowK && this.sky.murk[2]!.top > c.near.length() - this.body.def.radius ? A.fog * 0.8 : 0)); const D = this.danger; out.cover = (!!D && D.from - this.now < 45) || A.rain > 0.5 || A.acid > 0.15;
    // Jump into a good wind, keep Space down, and it carries.
    const carried = on && c.free && !W!.grounded && !W!.swimming && !this.roofed && wind > 13 && c.input.held('Space'); this.riding = carried ? Math.min(1, this.riding + dt * 1.6) : Math.max(0, this.riding - dt * 3); if (carried) { const v = W!.vel, vy = v.dot(up), f = damp(6 * this.riding, dt); b.copy(v).addScaledVector(up, -vy); a.copy(this.to).multiplyScalar(wind * 1.05).addScaledVector(W!.look, 9); a.addScaledVector(up, -a.dot(up)); b.lerp(a, f); const fl = 1.6 - 2.2 * clamp(W!.lookPitch, -0.6, 0.6) + (this.high > 90 ? 1.5 : 0); v.copy(b).addScaledVector(up, Math.max(vy, -Math.max(0.3, fl) - (1 - this.riding) * 6)); if (this.high < 70) W!.fuel = Math.min(1, W!.fuel + dt * 0.24); if (this.riding > 0.6) this.tell('glide', 'The wind has you', 'Look where you want to go. Let go of Space to drop.'); }
    const r = c.riding as unknown as { id: string; sim?: { vel: V3; parked: boolean } } | null; if (r?.id === 'rover' && r.sim && wind > 10) r.sim.vel.addScaledVector(this.to, ((wind - 8) / 12) * 0.9 * dt);
    if (A.static > 0.3 && on && !room && this.high < 400) { W!.fuel = Math.min(1, W!.fuel + dt * 0.22 * A.static); this.tell('static', 'The dust is charged', 'Your jetpack fills by itself while this lasts.'); if (Math.random() < dt * 1.6) this.voice.tick(0.25); }
    // Out in the worst of it, after fair warning, it stings. It never kills anybody.
    const harm = !on || room || this.roofed || r?.id === 'rover' ? 0 : Math.max(A.acid > 0.45 ? 3 : 0, A.ember > 0.5 ? 3 : 0, A.hail > 0.5 ? 2 : 0); this.bare = harm ? this.bare + dt : Math.max(0, this.bare - dt * 2); if (harm && this.bare > 12 && (this.sting -= dt) < 0) { this.sting = 6; c.hurt(harm); const g = A.acid > 0.45 ? 'acid' : A.ember > 0.5 ? 'ember' : 'hail'; if (!this.told.has(-IDS.indexOf(g))) { this.told.add(-IDS.indexOf(g)); c.say(g === 'acid' ? 'The rain burns' : g === 'ember' ? 'The sparks burn' : 'The hail hurts', SORTS[g].way, true); } }
    if (A.hail > 0.3 && !room && Math.random() < dt * 14 * A.hail) this.voice.tick(this.roofed ? 0.9 : 0.35);
  }

  // ---- Telling

  private words(dt: number, A: Air, up: V3, room: boolean, high: number) {
    const c = this.c, t = this.now, day = this.body.def.day; if (this.news && (this.news.t -= dt) < 0) this.news = null; const low = this.high < 4000 && !room;
    let D: Visit | null = null; for (const e of this.list) { if (!e.sort.danger || e.from > t + WARN + 60 || e.to < t) continue; const v = this.forecast.visit(e, up); if (!v || v.k < 0.3 || v.from > t + WARN || v.to < t) continue; if (!D || (v.e.sort.danger - D.e.sort.danger || D.from - v.from) > 0) D = v; } const was = this.danger; this.danger = D;
    if (D && low && !this.told.has(D.e.seed)) { this.told.add(D.e.seed); c.say(`${named(D)} ${D.from > t + 8 ? `coming${D.out ? ` from the ${D.out}` : ''}` : 'is here'}`, D.e.sort.way, D.e.sort.danger > 1); if (D.e.sort.danger > 1) c.audio.alarm(); }
    if (was && !D && low && t > was.to - 30 && !this.passed.has(was.e.seed)) { this.passed.add(was.e.seed); const o = OVER[was.e.id]; if (o && this.had.has(was.e.id)) c.say(o[0], o[1]); }
    // Something worth looking up for. The first time in a life it is told in full, and after that only named.
    const night = high < -0.12, now: [WeatherId, boolean][] = [['storm', A.id === 'storm' && A.k > 0.3], ['rain', A.id === 'rain' && A.rain > 0.4], ['drizzle', A.id === 'drizzle' && A.k > 0.4], ['snow', A.id === 'snow' && A.k > 0.4], ['blizzard', A.id === 'blizzard' && A.k > 0.4], ['hail', A.hail > 0.3], ['gale', A.id === 'gale' && A.k > 0.35], ['sand', A.sand > 0.4], ['acid', A.acid > 0.3], ['ash', A.ash > 0.3], ['ember', A.ember > 0.3], ['fog', A.fog > 0.5], ['halo', A.halo > 0.4 && high > 0.1], ['mirage', A.mirage > 0.5 && high > 0.3], ['devils', this.whirls.some((w) => w.w.k > 0.6)], ['bloom', A.spores > 0.4], ['aurora', A.aurora > 0.4 && night && A.cover < 0.5], ['meteors', A.meteors > 0.4 && night && A.cover < 0.5], ['static', A.static > 0.4], ['eclipse', this.ecl > 0.05]];
    if (low) for (const [id, on] of now) { if (!on || this.had.has(id)) continue; this.had.add(id); const S = SORTS[id], first = this.saw(id); if (S.danger > 0) continue; if (first) c.say(S.name, S.what); this.news = { v: { icon: iconOf(id), title: S.name, sub: id === 'gale' ? 'Jump, and hold Space' : id === 'eclipse' ? `Over in ${span(Math.max(60, (this.list.find((e) => e.id === 'eclipse' && e.to > t)?.to ?? t) - t), day)}` : id === 'aurora' ? 'Look up' : id === 'meteors' ? 'Watch where they land' : '', bad: false }, t: 16 }; }
    if (this.sky.bow > 0.35 && !this.had.has('bow' as WeatherId)) { this.had.add('bow' as WeatherId); this.news = { v: { icon: 'bow', title: A.twice ? 'Double rainbow' : 'Rainbow', sub: 'With your back to the sun', bad: false }, t: 14 }; } if (this.sky.bow < 0.02) this.had.delete('bow' as WeatherId); if (!A.id && this.had.size && A.k < 0.02) for (const id of [...this.had]) if (!this.list.some((e) => e.id === id && e.from < t && e.to > t)) this.had.delete(id);
    if (!low) this.chip.show(null); else if (D && D.from < t + WARN) this.chip.show({ icon: iconOf(D.e.id), title: named(D), sub: D.from > t + 5 ? `${D.out ? `From the ${D.out}, in` : 'In'} ${span(D.from - t, day)}` : this.roofed || (!c.feet && c.craft.parked) ? `You are out of it. ${cap(span(Math.max(40, D.to - t), day))} to go` : D.e.sort.way!, bad: D.e.sort.danger > 1 }); else this.chip.show(this.news?.v ?? null);
  }
  /** What a weather post has pinned up. */
  pages(p: V3, name: string): AlmanacView {
    const d = this.body.def, t = this.now, F = this.forecast, seen = this.bag.seen, l = this.ahead(p, t, t + d.day * 2).slice(0, 9), e = F.shadows(t, t + d.day * 12)[0], y = F.year(p, t);
    return { title: `Almanac of ${name}`, season: season(y, p.y, d), days: l.map((v) => ({ when: v.from < t ? 'Now' : when(d, p, v.from, t), name: named(v), note: `${v.out ? `From the ${v.out}. ` : ''}Until ${clockOf(hourOf(d, p, v.to))}.${v.e.sort.way ? ` ${v.e.sort.way}` : ''}`, bad: v.e.sort.danger > 1 })), sky: e ? `The sun goes dark in ${span(Math.max(60, (e.from + e.to) / 2 - t), d.day)}, somewhere on this world.` : '', sorts: IDS.filter((i) => (SORTS[i].on[d.type] ?? 0) > 0 || (i === 'eclipse' && F.eclipses)).map((i) => ({ name: SORTS[i].name, what: SORTS[i].what, seen: seen.includes(i) })) };
  }
  /** Everything a place has coming between two times, in order. */
  ahead(p: V3, t0: number, t1: number): Visit[] { const l = this.forecast.ahead(p, t0, t1); return this.staged.length ? [...this.staged.map((e) => this.forecast.visit(e, p)).filter((v): v is Visit => !!v && v.to > t0 && v.from < t1), ...l] : l; }
  scan(f: V3): string | null { const d = this.body.def; if (!d.atmosphere) return null; const t = this.now; return outlook(this.ahead(a.copy(f).normalize().clone(), t, t + d.day * 0.6), t, d.day); }

  private posts(dt: number, c: Ctx) {
    if ((this.postT -= dt) < 0) { this.postT = 1; const near = c.steads().find((s) => HOMES.has(s.kind)), B = this.body, d = near ? a.copy(near.dir).sub(b.copy(c.near).normalize()).length() * B.def.radius - near.radius : 1e9; if (this.post && (near !== this.postOf ? d < 500 : d > 900 || this.high > 1500)) { this.post.dispose(); this.post = null; this.postOf = null; } if (!this.post && near && near !== this.postOf && d < 600 && this.high < 900 && B.def.atmosphere && (LOTS.has(B) || this.patience++ > 8)) { const lot = LOTS.get(B); this.postOf = near; const s = postSite(near, B, lot?.(near) ?? null); if (s) this.post = new WeatherPost(near, s, B, c, this); } } this.post?.update(dt, c);
  }
  acts(feet: V3): Act[] {
    const o = this.post?.acts(feet) ?? []; for (const l of this.lying) if (l.pos.distanceTo(feet) < 4) o.push({ key: `wx${l.pos.x}`, pos: l.pos.clone().addScaledVector(a.copy(l.pos).normalize(), 0.3), reach: 2.5, label: l.kind === 'glass' ? 'Pick up the lightning glass' : 'Pick up the sky iron', off: l.hot > 0 ? 'Still too hot to hold' : null, hold: 0.5, do: () => { const id = l.kind === 'glass' ? 'stormglass' : 'skyiron'; this.c.pack.add(id, 1); this.c.audio.pick(1); this.lying = this.lying.filter((x) => x !== l); this.finds?.take(l.mesh); } }); return o;
  }
  sights(feet: V3): Sight[] { const o: Sight[] = []; for (const l of this.lying) { const d = l.pos.distanceTo(feet); if (d > (l.kind === 'stone' ? 900 : 60) || d < 3) continue; o.push({ key: `wx${l.pos.x}`, pos: l.pos.clone().addScaledVector(a.copy(l.pos).normalize(), 1.2 + d * 0.01), label: l.kind === 'glass' ? 'Something shiny' : 'Fallen star', sub: `${Math.round(d)} m`, edge: l.kind === 'stone' }); } if (this.post && this.post.tip.distanceTo(feet) < 220 && this.post.tip.distanceTo(feet) > 14) o.push({ key: 'wxpost', pos: this.post.tip.clone(), label: 'Weather post', sub: `${Math.round(this.post.tip.distanceTo(feet))} m` }); return o; }
  collide(p: V3, r: number) { this.post?.collide(p, r); } floor(p: V3) { return this.post?.floor(p) ?? -Infinity; } ceiling(p: V3) { return this.post?.ceiling(p) ?? Infinity; } blocked(p: V3) { return this.post?.blocked(p) ?? false; }
  prompts(): [string, string][] { const c = this.c; return this.air.wind > 14 && c.free && c.walker?.on.body && !this.roofed ? [['Space', this.riding > 0.3 ? 'Ride the wind' : 'Jump and hold']] : []; }
  dispose() {
    if (this.gone) return; this.gone = true; const B = this.body, L = B.lit; B.sunE.copy(this.base.sun); L.uSunE.value.copy(this.base.sun); B.view.skyAmb.copy(this.base.sky); L.uSkyAmb.value.copy(this.base.sky); L.uStarAmb.value.copy(this.base.star); B.view.wave = this.base.wave; B.view.cloud = this.base.cloud; for (const v of [...B.view.front, ...B.view.frontK, B.view.bolt]) v.set(0, 0, 0, 0); L.uWx.value.set(0, 1e9, 0, 0); L.uWxLeaf.value.set(0, 0, 0, 0); if (this.nighted) this.c.world.night = 1; out.cover = false; out.hide = out.blow = out.rain = 0; out.gale.set(0, 0, 0);
    this.sky.dispose(); this.fall.dispose(); this.voice.dispose(); this.chip.dispose(); for (const x of this.bolts) x.line.dispose(); this.trail?.dispose(); for (const w of this.whirls) w.w.dispose(); this.puffs?.dispose(); for (const l of this.lying) this.finds!.take(l.mesh); this.finds?.dispose(); this.post?.dispose();
  }
}
const UP = V(0, 1, 0), ZERO = V(), W3 = (p: V3) => V().copy(p), B0 = (b: PlanetBody, p: V3) => b.heightAt(p), iconOf = (id: WeatherId) => ICONS[id], cap = (s: string) => s[0]!.toUpperCase() + s.slice(1);
const layer: WorldLayer = { suits: (d: PlanetDef) => explorable(d) || d.type === 'city', make: (body, c) => new Skies(body, c) };
export default layer;

import * as THREE from 'three';
import { damp, type Rgb } from '../../../../core/math';
import { Rng, hash32 } from '../../../../core/rng';
import type { PlanetBody } from '../../../../render/planet';
import { K, Kit, livery } from '../../../../render/stationkit';
import { cultureOf } from '../../../../universe/culture';
import { properName } from '../../../../universe/names';
import type { Site } from '../../../../universe/sites';
import type { Stead } from '../../../../universe/steads';
import { hourOf, type Visit } from '../../../../universe/weather';
import { almanac } from '../../../../ui/weather';
import type { Act, Ctx } from '../../../field';
import { OpenPlace, V, type Soul } from '../../../places/open';
import { nearest } from '../../../../universe/economy-routes';
import { tracksOf } from '../../economy';
import { regardOf } from '../../regard';
import type { Skies } from '.';
import { QUIET, keeper } from './words';

/** A weather post: a roof on four legs just outside a village, with a mast, a bell, a barrel and somebody who has an opinion. */
type V3 = THREE.Vector3;
const MAST = 12.5, MX = 3.6, MZ = -1.6;
/** Boxes by their middles, which is how one thinks of a board. */
class Bench extends Kit { override box(x: number, y: number, z: number, sx: number, sy: number, sz: number, b = 0) { return super.box(x, y - sy / 2, z, sx, sy, sz, b); } }
/** Level ground beside a stead that nobody is using. */
export function postSite(s: Stead, b: PlanetBody, house: V3 | null = null): Site | null {
  const R = b.def.radius, e = V(s.dir.z, 0, -s.dir.x).normalize(), f = V().copy(e).cross(s.dir), p = V(), q = V(), r = s.radius + 26, roads = tracksOf(b)?.list ?? []; let best: V3 | null = null, cost = 0.9;
  for (let i = 0; i < 18; i++) { const a = i * 2.399 + (s.seed % 7), x = Math.cos(a) * r, z = Math.sin(a) * r, H = (u: number, v: number) => b.heightAt(q.copy(s.dir).multiplyScalar(R).addScaledVector(e, x + u).addScaledVector(f, z + v).normalize()), h = H(0, 0); if (b.def.ocean && h < 2.5) continue;
    // Not in the garden of the house that stands here, nor in the road, nor in the carriers' yard at the end of it.
    const u = V().copy(s.dir).multiplyScalar(R).addScaledVector(e, x).addScaledVector(f, z).normalize(); if (house && house.distanceTo(u) * R < 40) continue;
    if (roads.some((t) => nearest(t, u, R).d < 15 || [t.at[0]!, t.at[t.at.length - 1]!].some((g) => Math.hypot(g.x - u.x, g.y - u.y, g.z - u.z) * R < 38))) continue;
    const k = (Math.abs(H(5, 0) - h) + Math.abs(H(-5, 0) - h) + Math.abs(H(0, 5) - h) + Math.abs(H(0, -5) - h)) / 20 + (b.terrain!.cityAt(p.copy(s.dir).multiplyScalar(R).addScaledVector(e, x).addScaledVector(f, z).normalize().x, p.y, p.z, 1.02) ? 1 : 0); if (k < cost) { cost = k; best = p.copy(s.dir).multiplyScalar(R).addScaledVector(e, x).addScaledVector(f, z).normalize().clone(); } }
  return best && ({ id: `wx${s.id}`, kind: 'outpost', seed: hash32(s.seed, 0x3ea7), name: `${s.name} weather post`, hint: 'A mast and a bell', dir: best, h: b.heightAt(best), turn: (s.seed % 628) / 100, radius: 12, tier: 1 } as unknown as Site);
}
export class WeatherPost extends OpenPlace {
  private arms = new THREE.Group(); private vane = new THREE.Group(); private bell = new THREE.Group(); private water!: THREE.Mesh; private spin = 0; private swing = 0; private rung = 0; private knell = 0; private keeperSoul: Soul; private who: string; private charged: Visit | null = null; private full = 0; private asked = 0; readonly tip = V(); ringing = false;
  constructor(readonly stead: Stead, site: Site, body: PlanetBody, c: Ctx, private sky: Skies) {
    super(site, body, c, livery(null), { light: [1, 0.72, 0.42] as Rgb }); const rng = new Rng(site.seed), C = cultureOf(body.def), k = new Bench(), wood: Rgb = [0.2, 0.125, 0.07], pale: Rgb = [0.34, 0.25, 0.16], iron: Rgb = [0.12, 0.125, 0.14], n = parseInt(C.colours[site.seed % 3]!.slice(1), 16), paint = [n >> 16, (n >> 8) & 255, n & 255].map((v) => (v / 255) ** 2.2 * 0.8) as unknown as Rgb; this.who = properName(rng);
    const S = this.S, lo = Math.max(...[[0, 0], [-2, -2], [2, -2], [2, 2], [-2, 2]].map(([x, z]) => this.ground(x!, z!))), F = lo + 0.16;
    this.clear([{ x: 0, z: 0, r: 5.5 }, { x: MX, z: MZ, r: 1.6 }]);
    this.later(() => {
      for (let i = 0; i < 9; i++) k.mat(i % 2 ? pale : wood, K.wall, i).box(0, F - 0.09, -1.9 + i * 0.475, 4.6, 0.14, 0.46, 0.015); k.mat([0.2, 0.19, 0.18], K.metal).box(0, F - 1.1, 0, 4.3, 1.9, 4); S.slab({ x: 0, z: 0, r: 0, hx: 2.3, hz: 2.15, y: F });
      for (const [x, z] of [[-2, -1.8], [2, -1.8], [-2, 1.8], [2, 1.8]] as const) { k.mat(wood, K.wall, 3).box(x, F + 1.3, z, 0.17, 2.6, 0.17, 0.02); S.box({ x, z, r: 0, hx: 0.1, hz: 0.1, y0: F - 1, y1: F + 2.6 }); k.bar([x, F + 2.0, z], [x * 0.68, F + 2.55, z], 0.08); }
      // A back wall, and a roof with a good overhang. It pays to be dry when one says that it will rain.
      for (let i = 0; i < 10; i++) k.mat(i % 3 ? pale : wood, K.wall, i * 7).box(-1.8 + i * 0.4, F + 1.2, -1.84, 0.385, 2.4, 0.05, 0.01); S.box({ x: 0, z: -1.84, r: 0, hx: 2, hz: 0.07, y0: F, y1: F + 2.5 });
      for (const s of [-1, 1]) for (let i = 0; i < 5; i++) { const t = (i + 0.5) / 5, z = s * (2.55 - t * 2.5), y = F + 2.62 + t * 1.15; k.at(0, y, z, () => k.mat(i % 2 ? paint : [paint[0] * 0.75, paint[1] * 0.75, paint[2] * 0.75], K.tile, i).box(0, 0, 0, 5.3, 0.07, 0.66, 0.01), 0, s * 0.43); } k.mat(wood, K.wall).box(0, F + 3.84, 0, 5.4, 0.12, 0.2, 0.02); for (const x of [-2.02, 2.02]) { k.mat(pale, K.wall, 2); for (let i = 0; i < 4; i++) k.box(x, F + 2.66 + i * 0.27, 0, 0.05, 0.25, 4 - i * 1.02, 0.01); } S.lid({ x: 0, z: 0, r: 0, hx: 2.65, hz: 2.6, y: F + 2.66 });
    });
    this.later(() => {
      // A desk with the instruments on it, a stool, and the almanac on its board.
      k.mat(wood, K.wall, 9).box(-0.75, F + 0.82, -1.42, 2.1, 0.07, 0.68, 0.015); for (const x of [-1.7, 0.2]) k.box(x, F + 0.4, -1.42, 0.07, 0.8, 0.55); S.box({ x: -0.75, z: -1.42, r: 0, hx: 1.06, hz: 0.36, y0: F, y1: F + 0.86, top: true });
      k.at(-1.35, F + 0.86, -1.45, () => { k.mat([0.42, 0.26, 0.08], K.metal).lathe([[0.13, 0], [0.13, 0.03], [0.045, 0.05], [0.045, 0.16], [0.17, 0.19], [0.17, 0.27], [0.15, 0.285], [0, 0.285]], 20); k.mat([0.7, 0.68, 0.6], K.paint).lathe([[0.145, 0.287], [0, 0.29]], 20); }); k.at(-0.55, F + 0.86, -1.5, () => { k.mat([0.42, 0.26, 0.08], K.metal).rod([0, 0, 0], [0, 0.5, 0], 0.016, 7); k.glow([1, 0.1, 0.06], 0.25).rod([0.05, 0.05, 0], [0.05, 0.34, 0], 0.011, 6); }); k.mat([0.68, 0.63, 0.5], K.paint).box(-0.05, F + 0.875, -1.36, 0.36, 0.025, 0.27); k.mat([0.25, 0.06, 0.04], K.paint).box(0.1, F + 0.9, -1.36, 0.05, 0.02, 0.27);
      k.mat(wood, K.wall, 5).box(1.25, F + 1.5, -1.79, 0.98, 1.05, 0.05, 0.01); k.mat([0.7, 0.65, 0.52], K.paint).box(1.06, F + 1.58, -1.755, 0.42, 0.62, 0.012); k.box(1.52, F + 1.68, -1.755, 0.34, 0.42, 0.012); for (let i = 0; i < 6; i++) k.mat([0.16, 0.14, 0.12], K.paint).box(1.06, F + 1.82 - i * 0.09, -1.747, 0.32 - (i % 3) * 0.07, 0.014, 0.006); k.mat([0.3, 0.3, 0.3], K.metal).rod([-2.02, F + 2.35, 1.8], [-2.55, F + 2.35, 1.8], 0.025, 6);
      k.mat(pale, K.wall, 8).lathe([[0.2, F + 0.46], [0.2, F + 0.51], [0, F + 0.51]], 14); k.at(1.0, 0, 0.5, () => { k.mat(wood, K.wall, 4).lathe([[0.21, F + 0.44], [0.21, F + 0.5], [0, F + 0.5]], 14); for (let i = 0; i < 3; i++) { const a = i * 2.09; k.rod([Math.cos(a) * 0.17, F, Math.sin(a) * 0.17], [Math.cos(a) * 0.1, F + 0.45, Math.sin(a) * 0.1], 0.02, 5); } });
      this.lamps.push({ x: 0, y: F + 2.3, z: 0.2, c: [1, 0.7, 0.38], p: 1.5, r: 7, far: true }); k.mat(iron, K.metal).rod([0, F + 2.6, 0.2], [0, F + 2.42, 0.2], 0.012, 5); k.glow([1, 0.7, 0.38], 7).ball(0, F + 2.34, 0.2, 0.075, 10);
      // The barrel, under the end of the gutter.
      const bx = 2.72, bz = 2.25, g = this.ground(bx, bz); k.mat(iron, K.metal).rod([-2.6, F + 2.6, 2.6], [2.66, F + 2.52, 2.6], 0.05, 7); k.rod([2.66, F + 2.52, 2.6], [bx, g + 1.3, bz], 0.035, 7); k.at(bx, g - 0.1, bz, () => { k.mat(wood, K.wall, 11).lathe([[0.36, 0], [0.43, 0.3], [0.45, 0.55], [0.43, 0.82], [0.37, 1.08], [0.33, 1.08], [0.38, 0.8], [0.38, 0.1]], 18, { flat: true }); k.mat(iron, K.metal).lathe([[0.445, 0.27], [0.455, 0.27], [0.465, 0.35], [0.445, 0.35]], 18); k.lathe([[0.44, 0.78], [0.45, 0.78], [0.44, 0.86], [0.43, 0.86]], 18); }); S.box({ x: bx, z: bz, r: 0, hx: 0.38, hz: 0.38, y0: g - 1, y1: g + 1 });
      this.water = new THREE.Mesh(new THREE.CircleGeometry(0.37, 18).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x0a1216, roughness: 0.06, metalness: 0 })); this.water.position.set(bx, g, bz); this.group.add(this.water); this.bin.push(this.water.geometry, this.water.material as THREE.Material); this.barrel = V(bx, g, bz);
    });
    this.later(() => {
      // The mast: a rod for the lightning, down a thick wire into a jar.
      const g = this.ground(MX, MZ); this.foot = V(MX, g, MZ); this.top = g + MAST; k.mat([0.24, 0.23, 0.22], K.metal).lathe([[0.55, g - 0.6], [0.5, g + 0.16], [0.42, g + 0.2], [0, g + 0.2]].map(([r, h]) => [r!, h!] as const), 10, { flat: true });
      k.at(MX, 0, MZ, () => { k.mat(wood, K.wall, 6).rod([0, g, 0], [0, g + 8.6, 0], 0.12, 9, 0.07); k.mat([0.45, 0.22, 0.1], K.metal).rod([0, g + 8.4, 0], [0, g + MAST, 0], 0.03, 7, 0.008); k.rod([0.13, g + 1.1, 0], [0.09, g + 8.5, 0], 0.016, 6); for (const h of [2.4, 4.6, 6.8]) k.mat([0.5, 0.46, 0.4], K.paint).lathe([[0.05, g + h], [0.06, g + h + 0.05], [0.05, g + h + 0.1]], 8); k.mat(iron, K.metal).box(0.5, g + 0.42, 0, 0.5, 0.5, 0.5, 0.03); });
      for (const a of [0.6, 2.7, 4.8]) { const x = MX + Math.cos(a) * 3.1, z = MZ + Math.sin(a) * 3.1, y = this.ground(x, z); k.mat(iron, K.metal).rod([MX, g + 7.4, MZ], [x, y, z], 0.014, 4); k.mat(wood, K.wall).rod([x, y - 0.2, z], [x, y + 0.25, z], 0.05, 6); } S.box({ x: MX, z: MZ, r: 0, hx: 0.16, hz: 0.16, y0: g - 1, y1: g + 8 }); S.box({ x: MX + 0.5, z: MZ, r: 0, hx: 0.26, hz: 0.26, y0: g - 1, y1: g + 0.68, top: true });
      this.seat.global(MX, this.top, MZ, this.tip); const A = new Bench(); for (let i = 0; i < 3; i++) { const a = i * 2.094, x = Math.cos(a) * 0.52, z = Math.sin(a) * 0.52; A.mat(iron, K.metal).rod([0, 0, 0], [x, 0, z], 0.012, 5); A.mat(paint, K.paint).ball(x, 0, z, 0.1, 8, 0.1); } this.mesh(A, this.arms); this.arms.position.set(MX, g + 9.3, MZ); this.group.add(this.arms);
      const W = new Bench(); W.mat([0.42, 0.26, 0.08], K.metal).rod([0, 0, -0.75], [0, 0, 0.6], 0.018, 6); W.lathe([[0.03, -0.06], [0.03, 0.06]], 8); W.at(0, 0, 0.82, () => W.lathe([[0.075, 0], [0, 0.24]], 8), 0, Math.PI / 2); W.mat(paint, K.paint).box(0, 0.02, -0.72, 0.02, 0.32, 0.42); this.mesh(W, this.vane); this.vane.position.set(MX, g + 8.95, MZ); this.group.add(this.vane);
      const B = new Bench(); B.mat([0.46, 0.27, 0.08], K.metal).lathe([[0.15, -0.36], [0.135, -0.28], [0.1, -0.14], [0.08, -0.06], [0, -0.03]], 18); B.mat(iron, K.metal).ball(0, -0.34, 0, 0.032, 8); B.rod([0, -0.34, 0], [0, 0, 0], 0.01, 5); this.mesh(B, this.bell); this.bell.position.set(-2.45, F + 2.35, 1.8); this.group.add(this.bell);
      this.jar = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 9).scale(1, 1.3, 1), new THREE.MeshBasicMaterial({ color: 0x000000 })); this.jar.position.set(MX + 0.5, g + 0.82, MZ); this.group.add(this.jar); this.bin.push(this.jar.geometry, this.jar.material as THREE.Material);
    });
    this.finish(k); this.keeperSoul = this.add({ pos: V(0.2, F, 0.6), face: V(0, 0, 1), seed: rng.seed(), hat: 1, cloth: paint, trim: pale });
  }
  private barrel = V(); private foot = V(); private top = 0; private jar!: THREE.Mesh;
  /** Whether a bolt that lands here goes for the mast, and where the wire ends. */
  struck(v: Visit | null) { if (v && !this.has(`j${v.e.seed % 46656}`)) this.charged = v; this.asked = 30; }
  private look2(wait: number) {
    this.asked = wait; const t = this.sky.now, p = this.site.dir, F = this.sky.forecast, mine = this.sky.ahead(p, t - this.body.def.day, t + 1).filter((v) => v.e.sort.bolts && v.k > 0.4 && v.from + 20 < t).at(-1) ?? null; this.charged = mine && !this.has(`j${mine.e.seed % 46656}`) ? mine : null; const b = F.barrel(p, t); this.full = this.has(`w${Math.floor(t / (this.body.def.day * 0.5))}`) ? 0 : b;
  }
  tick(dt: number) {
    const A = this.sky.air, c = this.c; if ((this.asked -= dt) < 0) this.look2(7); this.spin += dt * (0.6 + A.wind * 0.55); this.arms.rotation.y = this.spin % 6.2832; const l = this.seat.dirLocal(this.sky.to, V()); let d = Math.atan2(-l.x, -l.z) - this.vane.rotation.y + Math.sin(c.time * 2.3) * 0.02 * A.wind * 0.3; d = Math.atan2(Math.sin(d), Math.cos(d)); this.vane.rotation.y += d * damp(1.4, dt);
    this.ringing = !!this.sky.danger && this.sky.danger.from - this.sky.now < 130 && this.sky.danger.from - this.sky.now > -25; if (this.ringing && (this.rung -= dt) < 0) { this.rung = 1.15; this.knell = 1; this.sky.voice.bell(Math.max(0, 1 - this.far / 170) * (c.room ? 0.2 : 0.8)); } this.knell *= Math.exp(-dt * 0.9); this.swing += dt * 5.5; this.bell.rotation.z = Math.sin(this.swing) * 0.55 * this.knell + Math.sin(c.time * 1.7) * 0.002 * A.wind;
    if (this.jar) (this.jar.material as THREE.MeshBasicMaterial).color.setRGB(0.25, 0.55, 1).multiplyScalar(this.charged ? (2.2 + Math.sin(c.time * 3.1) * 0.5) * (0.6 / Math.max(0.3, c.world.pipe.exposure)) : 0.012); if (this.water) { this.water.visible = this.full > 0.02; this.water.position.y = this.barrel.y + 0.04 + 0.86 * this.full; }
  }
  acts(feet: V3): Act[] {
    if (!this.ready || this.seat.local(feet, V()).length() > 9) return []; const o: Act[] = [], F = this.keeperSoul; if (F.hp > 0) o.push(this.act('ask', F.pos.x, F.pos.y, F.pos.z, 2.4, `Talk to ${this.who}`, () => this.chat()));
    o.push(this.act('book', 1.25, this.keeperSoul.pos.y, -1.45, 1.9, 'Read the almanac', () => this.read())); const B = this.barrel; o.push(this.act('barrel', B.x, B.y, B.z, 1.9, 'Drink from the rain barrel', () => { this.done(`w${Math.floor(this.sky.now / (this.body.def.day * 0.5))}`); this.full = 0; const k = this.c.armed.kit; k.hull = Math.min(100, k.hull + 40); this.c.audio.scoop(); this.c.say('You drink the rain', 'Cold, and a little like roof. You feel better.'); }, { hold: 0.8, off: this.full < 0.15 ? 'The barrel is empty. It fills when it rains.' : null }));
    const J = this.foot; o.push(this.act('jar', J.x + 0.5, J.y, J.z, 1.8, 'Take the charge from the jar', () => { const v = this.charged; if (!v) return; this.done(`j${v.e.seed % 46656}`); this.charged = null; this.c.pack.add('charge', 1); this.c.pack.add('powercell', 1); this.c.audio.confirm(); this.c.say('Lightning, bottled', 'Shield charge, Power cell'); }, { hold: 1, off: this.charged ? null : 'The jar is flat. It fills when lightning hits the mast.' })); return o;
  }
  private read() { this.c.audio.blip(); this.c.sheet.open(almanac(this.sky.pages(this.site.dir, this.stead.name), () => this.c.sheet.close())); }
  private chat() {
    const s = this.sky, d = this.body.def, C = cultureOf(d), p = this.site.dir, t = s.now, next = s.ahead(p, t, t + d.day * 1.6).filter((v) => v.to > t + 20), R = regardOf(this.c, this.stead, this.body), r = new Rng(hash32(this.site.seed, Math.floor(t / 300))), who = { name: this.who, title: 'Weather-wise', at: this.seat.global(this.keeperSoul.pos.x, this.keeperSoul.pos.y, this.keeperSoul.pos.z, V()) };
    const menu = (line: string): void => this.say(who, line, [
      { label: 'What is coming?', pick: () => menu(next[0] ? keeper(next[0], t, d.day) : r.pick(QUIET)) }, ...(next.length > 1 ? [{ label: 'And after that?', pick: () => menu(next.slice(1, 3).map((v) => keeper(v, t, d.day)).join(' ')) }] : []),
      { label: 'How do you know?', pick: () => menu(r.pick([`${C.minder.name} tells me. That, and the glass drops.`, 'You look at the sky, then you look at the goats, and you believe the goats.', `My mother kept this post, and hers. We have been wrong twice. ${C.oath} One of those was a wedding.`])) },
      ...(this.c.pack.count('stormglass') ? [{ label: 'Give a piece of lightning glass', pick: () => { if (!this.c.pack.take('stormglass')) return; R.add(4); this.c.audio.confirm(); menu(`${C.thanks} That goes on the shelf with the others. Each one has the sound still in it, if you hold it right.`); } }] : []), { label: 'Read the almanac', pick: () => { this.c.talk.close(); this.read(); } },
    ], 'That is all'); const night = ((h) => h < 5 || h > 22)(hourOf(d, p, t)); menu(s.danger && s.danger.from - t < 200 ? `${C.hello} And stay in out of it. ${s.danger.from > t ? 'It is nearly here.' : 'Hear that?'}` : night ? `${C.hello} No, I do not sleep. Weather does not.` : C.hello);
  }
}

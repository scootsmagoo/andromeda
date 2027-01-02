import * as THREE from 'three';
import { clamp, hex, lerp, mixRgb, type Rgb } from '../core/math';
import { inTheDark } from '../core/spare';
import { Rng } from '../core/rng';
import { FACTIONS, type Faction, type HullStyle } from '../universe/civ';
import { CityLayout, STYLE, Skin, domeHeight, type Block, type Vol } from '../universe/citylayout';
import { sidesOf } from '../universe/cityvol';
import { dirToFace } from '../universe/cubesphere';
import { folkOf } from '../universe/zoning';
import { districtCode, lateness } from '../universe/districts';
import { FLAVOURS, WARDS, greenOf, knotOf, metropole, wardAt } from '../universe/capital';
import { FLAVOUR_SHAPE, GIANT, WARD_SHAPE, WEAVE, weaveAt, type Shape } from '../universe/capital/skyline/shape';
import { BOOK, cityPaint, type CityPaint } from './citypaint';
import { PrismBag, CityStuff, freeTile, type KitUniforms } from './citykit';
import type { Fit } from '../universe/streetplan';
import { CityStreet, type Cut } from './citystreet';
import { kinTint, yardOf } from './kinskin';
import { CityTrees, type TreeSpot } from './citytrees';
import { CityTraffic, carReach } from './citytraffic';
import type { Skyline } from './capital/skyline';
import { SlowWork } from './life';
import { pale } from '../universe/civic/streets';
import { Soup, poolMaterial, wipe } from './streetkit';
import { Prowlers, perches, type Perch } from './prowlers';
import type { PlanetBody } from './planet';
import type { World } from './world';

/** Wall colours, then metal. Linear once parsed; varied per building. */
const oddX = [0, 0, 0], oddZ = [0, 0, 0];
const WALLS: Record<HullStyle, { walls: readonly Rgb[]; metal: Rgb; plain: Rgb }> = {
  brass: { walls: ['#c9ad82', '#b8926a', '#a87f5c', '#d3c0a0', '#8f6a4d', '#b59b7e'].map(hex), metal: hex('#b07a34'), plain: hex('#9c8b76') },
  clean: { walls: ['#e4e6e6', '#d3d8da', '#c2cacf', '#e9e4da', '#a9b4bc', '#8b98a3'].map(hex), metal: hex('#b9c2c8'), plain: hex('#b7bcc0') },
  patched: { walls: ['#94644a', '#857462', '#66756f', '#a08258', '#77736d', '#80513f', '#938f82', '#8b8078'].map(hex), metal: hex('#8a5b3c'), plain: hex('#77706a') },
  crystal: { walls: ['#7d74b8', '#5f63a8', '#9a86c4', '#5a6f9e'].map(hex), metal: hex('#6d6a86'), plain: hex('#4b4860') },
  organic: { walls: ['#cbbd98', '#b8ab88', '#a99c7c', '#d8cfb4', '#8f8a6a'].map(hex), metal: hex('#8f8455'), plain: hex('#a39a80') },
  iron: { walls: ['#8f8d8a', '#76746f', '#a5a29c', '#5c5a58', '#6a6765', '#b4b0a8'].map(hex), metal: hex('#3a3839'), plain: hex('#6d6b69') },
};

interface Ring {
  /** Blocks per tile side, a power of two. */
  tile: number;
  range: number;
  kit: CityStuff;
  /** Which prisms belong here, by roof height. */
  low: number; high: number;
  trim: boolean;
  tiles: Map<number, Tile>;
}
/** Blocks of quarters, two by two, with a mesh of their own: they are ten times as much to draw as others, and mostly behind somebody's back. */
interface Part { at: THREE.Vector3; full: THREE.Mesh[]; plain: THREE.Mesh[] }
interface Tile { key: number; group: THREE.Group; geos: THREE.BufferGeometry[]; full: THREE.Mesh[]; plain: THREE.Mesh[]; dist: number; /** Built. */ up?: boolean; dead: boolean; soup: THREE.BufferGeometry | null; lamps: PlanetBody['lamps']; pools: THREE.InstancedMesh | null; parts?: Part[]; /** Where small beasts sit. */ perches?: Perch[]; /** Where each thing on the pavement went, and which have been knocked down. */ cuts?: Map<number, Cut>; bag?: PrismBag; gone?: number[]; /** Shown until this one is ready. */ old?: Tile; /** Smallest triangle worth drawing on its pavements, metres. */ fine?: number }

/**
 * Buildings, streets' furniture and traffic around the player. Prisms are sorted by height into rings:
 * street lamps show for a few hundred metres, houses for a few kilometres, giants for tens. Each sinks
 * into the painted ground at the end of its range, so rings never swap places and nothing pops.
 */
const cityFaction = (world: World, body: PlanetBody) => FACTIONS[body.def.cities[0]?.faction ?? world.sys.civ.faction?.id ?? 1]!;
const streetGlow = (f: Faction) => mixRgb(f.light, [1, 0.8, 0.58], { brass: 0, clean: 0.1, patched: 0.25, crystal: 0.4, organic: 0.65, iron: 0.72 }[f.style]);

/** Tells the ground shader about a world's cities, so their lights show from the far side of the system. */
export function paintCity(world: World, body: PlanetBody) {
  const t = body.terrain;
  if (!t || (!t.cityWorld && !t.cities.length)) return;
  const f = cityFaction(world, body), paint = cityPaint(body.lit), st = STYLE[f.style], hi = t.cityWorld ? st.world : st.town, pal = WALLS[f.style];
  const mean = pal.walls.reduce<Rgb>((a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], [0, 0, 0]).map((v) => (v / pal.walls.length) * 0.62) as Rgb;
  paint.uCityH.value.set(hi[0], hi[1], st.park, t.cityWorld && (f.style === 'iron' || f.style === 'clean' || f.style === 'brass') ? 1 : 0);
  if (t.cityWorld) paintWorld(new CityLayout(t, f.style), paint);
  paint.uCityLight.value.setRGB(...streetGlow(f));
  paint.uCityTone.value.setRGB(...mean);
  if (!t.cities.length) return;
  const L = new CityLayout(t, f.style);
  t.cities.slice(0, 6).forEach((c, i) => {
    const p = L.plan(c);
    paint.uCitySites.value[i]!.set(c.x, c.y, c.z, c.radius);
    paint.uCityPlan.value[i]!.set(p.face * 8192 + p.cx, p.cy, p.size * p.tall, p.peak);
    paint.uCityLand.value[i]!.set(p.land, c.dome ? domeHeight(c) * 0.5 : 0, p.garden);
  });
}

/** The same for a world that is all one town: which part of it is which, and where its middle is. */
function paintWorld(L: CityLayout, p: CityPaint) {
  WEAVE[L.style].forEach((c, i) => p.uWeave.value[i]!.setRGB(...c));
  const K = knotOf(L); p.uKnot.value.set(...K.dir, -1);
  const M = metropole(L); if (!M) return; p.uPrime.value.set(M.x0, M.y0, M.face, GIANT.prime); p.uKnot.value.w = K.cx + 0.5;
  const a = p.uBook.value.image.data as Float32Array, put = (i: number, s: Shape, walls: readonly Rgb[], green: number) => { const m = walls.reduce<Rgb>((q, c) => [q[0] + c[0] / walls.length, q[1] + c[1] / walls.length, q[2] + c[2] / walls.length], [0, 0, 0]), row = (r: number, ...v: number[]) => a.set(v, (r * BOOK + i) * 4); row(0, s.tall, s.giants, s.core, s.mount); row(1, s.park, s.even, green, s.bright); row(2, ...m, 1); row(3, ...s.glow, 1); };
  for (let i = 0; i < 16; i++) { const w = wardAt(L, M.face, M.x0 + (i & 3) * 8, M.y0 + (i >> 2) * 8)!; put(i, WARD_SHAPE[w], WARDS[w].look.walls ?? WARD_SHAPE[w].walls, greenOf(w) ?? -1); }
  FLAVOURS.forEach((f, i) => put(16 + i, FLAVOUR_SHAPE[f], FLAVOUR_SHAPE[f].walls, FLAVOUR_SHAPE[f].green)); p.uBook.value.needsUpdate = true;
}

const cluster = (o: Block) => (o.face * 8192 + (o.cx >> 5)) * 8192 + (o.cy >> 5);

/** In the picture or out of it altogether: what is only hidden still has its place worked out every frame, and there are thousands. */
const hang = (g: THREE.Group, m: THREE.Mesh, on: boolean) => { if (on && !m.userData.none) { if (m.parent !== g) g.add(m); } else if (m.parent) m.removeFromParent(); };

export class City {
  readonly layout: CityLayout;
  readonly faction: Faction;
  private root = new THREE.Group();
  private rings: Ring[] = [];
  private work = new SlowWork();
  private trees: CityTrees | null = null;
  private street: CityStreet | null = null;
  traffic: CityTraffic | null = null;
  /** Rivers of traffic, lamps on towers and searchlights of a city world. */
  private skyline: Skyline | null = null; private heads = new Map<number, Block[]>(); private gone = false;
  private prowl: Prowlers | null = null;
  private prowlAt = 0;
  readonly kit: KitUniforms;
  private focus = new THREE.Vector3();
  private up = new THREE.Vector3();
  private last = new THREE.Vector3(1e12, 0, 0);
  private thinned = new THREE.Vector3(1e12, 0, 0);
  private live: boolean;
  /** Metres off at which a thing a metre across is too small to draw. Slower machines draw more coarsely. */
  private fine: number;

  constructor(private world: World, readonly body: PlanetBody) {
    const t = body.terrain;
    this.faction = cityFaction(world, body);
    this.layout = new CityLayout(t, this.faction.style);
    this.live = !!t && !this.layout.empty;
    this.fine = { low: 190, medium: 260, high: 360 }[world.quality] * world.lean;
    // Streets are lit for eyes: strong house colours are calmed toward white.
    const glow = streetGlow(this.faction);
    this.kit = { uClock: { value: 0 }, uLate: { value: 0 }, uCLight: { value: new THREE.Color(...glow) }, uDetail: { value: world.tex.detail } };
    if (!this.live) return;
    const wide = t!.cityWorld;
    const ring = (tile: number, range: number, low: number, high: number, trim = false): Ring => ({ tile, range, low, high, trim, tiles: new Map(), kit: new CityStuff(body.lit, this.kit, range * 0.72, range * 0.97, trim ? THREE.DoubleSide : THREE.FrontSide, !trim, trim ? 0 : this.fine) });
    // Street furniture and window frames are most of the triangles, so slower machines draw them less far.
    const trim = { low: 260, medium: 380, high: 520 }[world.quality] * world.lean;
    // Where the town never ends a plain picture shows less of it: each tile is some fifteen calls, and there are as many as the square of how far one looks.
    const plain = wide && world.quality === 'low' ? 0.78 : 1; this.fine *= plain;
    this.rings = [ring(2, trim, 0, 0, true), ring(8, (wide ? 4600 : 5200) * world.lean * plain, 0, wide ? 150 : 70), ring(32, 13_000 * world.lean * plain, wide ? 150 : 70, wide ? 480 : 170), ring(wide ? 64 : 32, (wide ? 62_000 : 46_000) * (plain < 1 ? 0.7 : 1), wide ? 480 : 170, 1e9)];
    body.group.add(this.root);
    this.trees = new CityTrees(body, this.faction.style, world.tex.detail);
    this.root.add(this.trees.group);
    this.prowl = new Prowlers(body.lit, body.def.seed);
    this.root.add(this.prowl.mesh);
    this.street = new CityStreet(this.layout, this.faction, this.kit, body.lit, body.def.seed, trim, world.quality === 'low');
    this.work.add(this.street.signs.draw());
    this.street.signs.refine((g) => this.work.add(g));
    this.traffic = new CityTraffic(world, body, this.layout, this.faction, this.kit);
    // Only a world that is all one town has them, so they are only fetched for one: whatever giants are up by then are told to it all at once.
    if (wide) void import('./capital/skyline').then(({ Skyline }) => { if (this.gone) return; const S = (this.skyline = new Skyline(world, body, this.layout, this.faction, carReach(world))); this.root.add(S.group); for (const l of this.heads.values()) for (const o of l) S.note(cluster(o), o); this.heads.clear(); }).catch(() => { /* Dark roofs, then. */ });
  }

  /** The town's written things, for whoever hangs signs of their own. */
  get signs() { return this.street!.signs; }
  /** Shop fronts one can walk up to, by block key: citystreet.ts. */ get fronts() { return this.street?.fronts ?? null; }

  /** The giants of a tile, as the skyline knows them: by clusters of 32 blocks, four to a tile. */
  private forget(key: number) { const S = this.skyline; if (!S) return; const f = Math.floor(key / 67108864), x = (Math.floor(key / 8192) % 8192) * 2, y = (key % 8192) * 2; for (let i = 0; i < 4; i++) S.note((f * 8192 + x + (i & 1)) * 8192 + y + (i >> 1)); }
  /** True while there is a hole where one would look first: houses within a few streets, and what is on the pavement outside the door. */
  get raw() { const [r0, r1] = this.rings; if (this.busy && r0 && r1) { for (const t of r1.tiles.values()) if (!t.up && t.dist < 900) return true; for (const t of r0.tiles.values()) if (!t.up && t.dist < 140) return true; } return false; }
  /** Houses in the next few streets, then the pavement here, then outwards. */
  private rank(ring: Ring, t: Tile) { const i = this.rings.indexOf(ring); return i === 1 && t.dist < 900 ? t.dist / 1e4 : i === 0 ? 1 + t.dist / 1e4 : 1 + i + t.dist / 1e6; }
  private *lay(ring: Ring, t: Tile): Generator<void, void> { yield* this.fill(ring, t); t.up = true; }
  /** True while blocks near the player are still being built. */
  get busy() {
    return !this.work.idle;
  }

  update(dt: number, time: number, focusWorld: THREE.Vector3) {
    if (!this.live) return;
    this.kit.uClock.value = time % 3600;
    this.kit.uLate!.value = lateness(this.up.copy(focusWorld).sub(this.body.pos).normalize(), this.body.sunDir, this.body.axis);
    const f = this.body.toLocal(focusWorld, this.focus), alt = f.length() - this.body.def.radius;
    const near = alt < 70_000 && alt > -20_000;
    this.root.visible = near;
    this.traffic!.update(dt, time, f, near);
    if (!near) return;
    this.skyline?.update(dt, time, f, alt - this.body.heightAt(this.up.copy(f).normalize()), this.up.copy(focusWorld).sub(this.body.pos).normalize().dot(this.body.sunDir));
    if (this.last.distanceToSquared(f) > 60 * 60) {
      this.last.copy(f);
      this.sweep(f);
    }
    if (this.thinned.distanceToSquared(f) > 8 * 8) { this.thinned.copy(f); for (const t of this.rings[0]!.tiles.values()) if (t.soup) this.thin(t); }
    this.work.run(inTheDark() ? 26 : 5);
    this.light(f, focusWorld);
    if (alt < 9000 && this.prowl) { if (time > this.prowlAt || time < this.prowlAt - 5) { this.prowlAt = time + 2; this.prowl.settle(this.perched(), f, time); } this.prowl.update(dt, time, f); }
  }

  private *perched() { for (const t of this.rings[0]!.tiles.values()) if (t.perches && t.dist < 200) yield* t.perches; }

  private night = poolMaterial();
  private disc = new THREE.PlaneGeometry(2, 2);
  private shine(t: Tile, soup: Soup, anchor: THREE.Vector3, span: number) {
    const lit = soup.glows.filter((l) => l.h > 0), up = anchor.clone().normalize(), q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), up), M = new THREE.Matrix4(), c = new THREE.Color();
    if (!lit.length && !soup.spills.length) return;
    const m = (t.pools = new THREE.InstancedMesh(this.disc, this.night, lit.length + soup.spills.length));
    lit.forEach((l, i) => { M.compose(new THREE.Vector3(l.x, l.y, l.z).addScaledVector(up, 0.09 - l.h), q, new THREE.Vector3(l.r * 0.72, l.r * 0.72, 1)); m.setMatrixAt(i, M); m.setColorAt(i, c.setRGB(...l.c).multiplyScalar(0.0042 * l.p)); });
    // Before a lit window it lies long, brightest at the sill.
    const X = new THREE.Vector3(), Z = new THREE.Vector3(), O = new THREE.Vector3();
    soup.spills.forEach((l, i) => { X.set(...l.ax); Z.set(...l.az); M.makeBasis(X, Z, up).setPosition(O.set(l.x, l.y, l.z)); m.setMatrixAt(lit.length + i, M); m.setColorAt(lit.length + i, c.setRGB(...l.c).multiplyScalar(l.p)); });
    m.boundingSphere = new THREE.Sphere(new THREE.Vector3(), span);
    m.visible = false;
    m.matrixAutoUpdate = false;
    t.group.add(m);
  }

  private lit = new THREE.Vector3(1e12, 0, 0);
  private lamps: PlanetBody['lamps'] = [];
  /** After dark the nearest lamps light what is near them, unless a settlement next door has brought its own. */
  private light(f: THREE.Vector3, at: THREE.Vector3) {
    const b = this.body, dark = clamp((0.1 - at.clone().sub(b.pos).normalize().dot(b.sunDir)) / 0.14, 0, 1);
    this.night.uniforms.uNight!.value = dark;
    for (const t of this.rings[0]!.tiles.values()) if (t.pools) t.pools.visible = dark > 0;
    if (b.lamps.length && b.lamps !== this.lamps) return;
    if (!dark) { if (b.lamps.length) b.lamps = this.lamps = []; this.lit.set(1e12, 0, 0); return; }
    b.dim = dark * clamp(1.5 * (0.6 / this.world.pipe.exposure) ** 1.45, 0.16, 1.6);
    if (this.lit.distanceToSquared(f) < 16) return;
    this.lit.copy(f);
    const near: { l: PlanetBody['lamps'][number]; d: number }[] = [];
    for (const t of this.rings[0]!.tiles.values()) for (const l of t.lamps) { const d = l.pos.distanceTo(f) - l.reach; if (d < 90) near.push({ l, d }); }
    b.lamps = this.lamps = near.sort((p, q) => p.d - q.d).slice(0, 16).map((q) => q.l);
  }

  /** Lists the tiles each ring needs around here and drops those left behind. */
  private sweep(f: THREE.Vector3) {
    const L = this.layout, R = L.R, up = f.clone().normalize();
    const e = new THREE.Vector3(Math.abs(up.y) < 0.9 ? 0 : 1, Math.abs(up.y) < 0.9 ? 1 : 0, 0).cross(up).normalize(), n = up.clone().cross(e), q = new THREE.Vector3();
    const h = Math.max(0, f.length() - R - this.body.heightAt(up));
    for (const ring of this.rings) {
      const side = (ring.tile * R * Math.PI * 0.5) / L.N, half = side * 0.75, want = new Map<number, number>();
      const flat = ring.range > h ? Math.sqrt(ring.range ** 2 - h * h) : -1;
      if (flat > 0) {
        const step = side * 0.45, m = Math.ceil((flat + half) / step);
        for (let i = -m; i <= m; i++) for (let j = -m; j <= m; j++) {
          const d = Math.hypot(i, j) * step;
          if (d > flat + half) continue;
          q.copy(up).addScaledVector(e, (i * step) / R).addScaledVector(n, (j * step) / R).normalize();
          if (!L.world && !L.terrain.cityAt(q.x, q.y, q.z, 1 + side / 1000)) continue;
          const c = dirToFace(q.x, q.y, q.z), tx = Math.min(Math.floor(((c.u + 1) * L.N) / 2 / ring.tile), Math.ceil(L.N / ring.tile) - 1), ty = Math.min(Math.floor(((c.v + 1) * L.N) / 2 / ring.tile), Math.ceil(L.N / ring.tile) - 1);
          const k = (c.face * 8192 + tx) * 8192 + ty;
          want.set(k, Math.min(want.get(k) ?? 1e9, d));
        }
      }
      for (const [k, t] of ring.tiles) if (!want.has(k)) {
        this.drop(t); if (ring.low >= 480) { this.forget(k); this.heads.delete(k); }
        ring.tiles.delete(k);
      }
      for (const [k] of [...want].filter(([k]) => !ring.tiles.has(k)).sort((a, b) => a[1] - b[1])) {
        const t: Tile = { key: k, group: new THREE.Group(), geos: [], full: [], plain: [], dist: want.get(k)!, dead: false, soup: null, lamps: [], pools: null };
        ring.tiles.set(k, t);
        this.work.add(this.lay(ring, t), () => this.rank(ring, t));
      }
      for (const [k, t] of ring.tiles) {
        t.dist = want.get(k)! + h;
        this.show(ring, t);
      }
    }
    this.trees!.sweep(f);
  }

  private *fill(ring: Ring, t: Tile): Generator<void, void> {
    const L = this.layout, n = ring.tile, face = Math.floor(t.key / 67108864), tx = (Math.floor(t.key / 8192) % 8192) * n, ty = (t.key % 8192) * n;
    const mid = L.block(face, tx + n / 2, ty + n / 2), anchor = new THREE.Vector3(), bag = new PrismBag(ring.trim), spots: TreeSpot[] = [], cuts = new Map<number, Cut>(), soup = ring.trim ? new Soup() : null, tint = (b: Block, v: Vol) => this.tint(b, v);
    const d = mid?.dir ?? null;
    const a = d ?? L.at({ face, cx: tx + n / 2, cy: ty + n / 2, lu: 1, lv: 1 } as Block, 0, 0, [0, 0, 0]);
    anchor.set(a[0], a[1], a[2]).multiplyScalar(L.R + (mid?.ground ?? 0));
    const giants = ring.low >= 480, heads: Block[] = [], dense = new Map<number, { bag: PrismBag; at: THREE.Vector3; n: number }>();
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        if (t.dead) return;
        if (giants ? !L.maybeGiant(face, tx + i, ty + j) : ring.low > 0 && L.skyline(face, tx + i, ty + j) < ring.low) continue;
        const o = L.block(face, tx + i, ty + j);
        if (!o) continue;
        const r = L.R + o.ground, x = o.dir[0] * r - anchor.x, y = o.dir[1] * r - anchor.y, z = o.dir[2] * r - anchor.z;
        if (soup) { yield* this.street!.dress(o, x, y, z, bag, soup, spots, tint, cuts); if (t.dead) return; }
        else if (n === 8 && folkOf(o)) { const k = (i >> 1) * 4 + (j >> 1), p = dense.get(k) ?? { bag: new PrismBag(false), at: new THREE.Vector3(), n: 0 }; dense.set(k, p); p.at.x += x; p.at.y += y; p.at.z += z; p.n++; this.raise(o, x, y, z, p.bag, ring); }
        else this.raise(o, x, y, z, bag, ring);
        if (giants && o.kind === 'mega') { this.bridges(o, x, y, z, bag); heads.push(o); }
        // A block of somebody's quarter is a few milliseconds by itself.
        if (o.zone) yield;
      }
      if (!giants || (i & (n > 32 ? 1 : 3)) === (n > 32 ? 1 : 3)) yield;
    }
    if (soup) yield* soup.sort();
    yield;
    if (t.dead) return;
    // The trees of a tile go by its key, so the old ones have to go first.
    if (t.old) { const o = t.old; t.old = undefined; this.drop(o); /* Nobody has been away: what was run over stays so. */ for (const id of o.gone ?? []) this.broken.add(id); }
    if (giants) { if (this.skyline) { this.forget(t.key); for (const o of heads) this.skyline.note(cluster(o), o); } else if (L.world) this.heads.set(t.key, heads); }
    if (!bag.size && !spots.length && !dense.size) return;
    t.group.position.copy(anchor);
    t.group.matrixAutoUpdate = false;
    t.group.updateMatrix();
    const span = (n * L.R * Math.PI * 0.5) / L.N;
    Object.assign(t, bag.meshes(ring.kit, span * 0.72 + (ring.trim ? 60 : Math.min(ring.high, 2800) * 0.5), t.geos));
    for (const p of dense.values()) {
      const at = p.at.multiplyScalar(1 / p.n), m = p.bag.meshes(ring.kit, (span / n) * 1.5 + 45, t.geos);
      for (const q of [...m.full, ...m.plain]) { q.geometry.boundingSphere!.center.copy(at); q.onBeforeShadow = () => PrismBag.fine(q, Math.max(1.2, q.userData.least ?? 0)); q.onAfterShadow = () => PrismBag.fine(q, q.userData.least ?? 0); }
      (t.parts ??= []).push({ at: at.clone().add(anchor), ...m });
    }
    if (soup) { this.shine(t, soup, anchor, span); t.perches = perches(soup, anchor, t.key); }
    if (soup) t.lamps = soup.glows.map((l) => ({ pos: new THREE.Vector3(l.x, l.y, l.z).add(anchor), rgb: [l.c[0] * l.p, l.c[1] * l.p, l.c[2] * l.p] as const, reach: l.r }));
    this.lit.set(1e12, 0, 0);
    t.soup = soup?.build(span * 0.72 + 60) ?? null;
    if (t.soup) {
      const m = new THREE.Mesh(t.soup, this.street!.mat);
      m.receiveShadow = true;
      m.matrixAutoUpdate = false;
      // Shadows are drawn on squares far wider than a wire.
      m.onBeforeShadow = () => Soup.fine(t.soup!, Math.max(0.2, t.fine ?? 0)); m.onAfterShadow = () => Soup.fine(t.soup!, t.fine ?? 0);
      t.group.add(m);
    }
    this.show(ring, t);
    if (spots.length) this.trees!.plant(t.key, anchor, spots, span);
    if (soup) { t.cuts = cuts; t.bag = bag; for (const id of this.broken) this.take(t, id); }
    this.root.add(t.group);
  }

  /** What has been run over, by `kerbs.ts` number. It is put back once nobody is there to see it. */
  readonly broken = new Set<number>();
  private take(t: Tile, id: number) {
    const c = t.cuts?.get(id);
    if (!c) return null;
    if (t.soup) wipe(t.soup, c.v0, c.v1);
    t.bag!.wipe(c.b0, c.b1);
    t.cuts!.delete(id);
    (t.gone ??= []).push(id);
    return { tree: c.tree ? this.trees!.fell(c.tree) : null };
  }
  /** Takes one thing off the pavement and hands it over loose: its foot at nothing, x along it, y up, z out behind. */
  knock(id: number, o: Block, f: Fit): THREE.Group | null {
    if (this.broken.has(id) || !this.live) return null;
    this.broken.add(id);
    const g = new THREE.Group(), trash: THREE.BufferGeometry[] = [];
    let tree: THREE.InstancedMesh | null = null;
    for (const t of this.rings[0]!.tiles.values()) tree = this.take(t, id)?.tree ?? tree;
    if (tree) g.add(tree);
    else if (f.k !== 'tree') {
      const { soup, bag } = this.street!.loose(o, f, f.k === 'lamp'), s = soup.build(6);
      if (s) { const m = new THREE.Mesh(s, this.street!.mat); m.castShadow = m.receiveShadow = true; g.add(m); }
      for (const m of bag.meshes(this.rings[0]!.kit, 6, trash).plain) g.add(m);
      g.userData.soup = s;
    }
    g.userData.free = () => { g.removeFromParent(); (g.userData.soup as THREE.BufferGeometry | undefined)?.dispose(); trash.forEach(freeTile); tree?.dispose(); };
    return g;
  }

  /** Parapets and shadows are for tiles you could throw a ball at. */
  private show(ring: Ring, t: Tile) {
    const side = (ring.tile * this.layout.R * Math.PI * 0.5) / this.layout.N, near = t.dist < Math.min(ring.tile, 8) * 60 + 250, full = near && t.full.length > 0;
    // How far off the nearest of it can be, until the next time this is asked. `dist` is to one of the spots `sweep` tried.
    const away = Math.max(0, t.dist - side * 0.32 - 60);
    if (ring.trim) { if (t.soup) this.thin(t); } else for (const m of full ? t.full : t.plain) PrismBag.fine(m, away / this.fine);
    for (const m of t.full) hang(t.group, m, full);
    for (const m of t.plain) hang(t.group, m, !full);
    for (const m of t.group.children) if (m !== t.pools) m.castShadow = t.dist < (ring.trim ? 190 : Math.min(ring.tile, 32) * 95 + 130);
    if (!t.parts) return;
    for (const p of t.parts) {
      const d = Math.max(0, p.at.distanceTo(this.last) - side * 0.19 - 60);
      p.full.forEach((m, i) => {
        // Their roofs have no parapet to lose, only a few corners.
        const whole = d < (m.userData.bare ? 90 : 330), q = p.plain[i]!, on = whole ? m : q;
        PrismBag.fine(on, (on.userData.least = d / this.fine)); hang(t.group, m, whole); hang(t.group, q, !whole); m.castShadow = q.castShadow = d < 260;
      });
    }
  }
  /** Leaves out what is too small to see on the pavements of a tile, going by where the player is now. */
  private thin(t: Tile) { Soup.fine(t.soup!, (t.fine = Math.max(0, t.group.position.distanceTo(this.focus) - this.wide - 8) / (this.fine * 3.2))); }
  /** Half a tile of pavement from corner to corner. */
  private get wide() { return (this.rings[0]!.tile * this.layout.R * Math.PI * 0.354) / this.layout.N; }

  private tint(o: Block, v: Vol): Rgb {
    if (v.hue) return v.hue;
    if (v.skin >= Skin.Cap || (v.skin === Skin.Metal && o.zone?.enclave?.people === 'unowned')) return kinTint(v, o.zone?.enclave?.people);
    const pal = WALLS[this.faction.style], walls = this.layout.look(o).walls, folk = folkOf(o), r = new Rng(v.seed ^ 0x33);
    if (v.skin === Skin.Pad && o.slab) return [o.slab.qx, o.slab.qz, 0];
    if (v.skin === Skin.Metal) return mixRgb(pal.metal, [0.3, 0.3, 0.3], r.range(0, 0.35));
    if (v.skin === Skin.Board || v.skin === Skin.Sign) return r.pick(this.layout.look(o).neon);
    if (v.skin === Skin.Lamp) return mixRgb(this.layout.look(o).neon[0]!, [1, 0.85, 0.65], 0.5);
    if (v.skin === Skin.Water) return [0.03, 0.07, 0.08];
    if (v.skin === Skin.Hedge || v.skin === Skin.Green) return [0.04, 0.075, 0.022];
    if (v.skin === Skin.Solid && o.kind !== 'landmark' && !pale(o)) {
      const k = r.range(0.6, 0.95), q = folk ? walls[walls.length - 1]! : pal.plain;
      return [q[0] * k, q[1] * k, q[2] * k];
    }
    // Landmarks are built of the best the town could get: paler, and all of a piece.
    if (o.kind === 'landmark' || pale(o)) { const w = walls[0]!, k = v.skin === Skin.Brick ? 0.8 : 1; return mixRgb([w[0] * k, w[1] * k, w[2] * k], v.skin === Skin.Crystal ? [0.42, 0.5, 0.62] : [0.72, 0.68, 0.6], v.skin === Skin.Brick ? 0.15 : 0.55); }
    // Districts of a city world lean to one sort of stone, as the ground does from high up: render/citypaint.ts.
    const lean = this.layout.world && !folk ? WEAVE[this.faction.style][weaveAt(o.face, o.cx, o.cy)]! : null;
    // Neighbours in a block share a taste. Some of every town is plain stone, which lets its own colours sing.
    const taste = new Rng(o.key), a = taste.pick(walls), raw = r.chance(0.5) ? a : r.pick(walls), k = r.range(0.66, 1), grey = (raw[0] + raw[1] + raw[2]) / 3;
    const c = mixRgb(raw, [grey * 1.08, grey, grey * 0.9], folk ? 0.05 : r.chance(0.3) ? r.range(0.5, 0.8) : 0.22), b = lean ? mixRgb(c, lean, 0.3) : c;
    if (v.skin === Skin.Wood) { const w = r.range(0.7, 1.15), d = r.next(); return [lerp(0.15, 0.24, d) * w, lerp(0.075, 0.085, d) * w, lerp(0.05, 0.045, d) * w]; }
    if (v.skin === Skin.Brick) return mixRgb([b[0] * k, b[1] * k, b[2] * k], [0.3, 0.13, 0.08], 0.45);
    return [b[0] * k, b[1] * k, b[2] * k];
  }

  /** Streets in the air between neighbouring giants. */
  private bridges(o: Block, x: number, y: number, z: number, bag: PrismBag) {
    const { eu, ev } = o, walls = WALLS[this.faction.style].walls;
    for (const v of this.layout.spans(o)) {
      const c = v.tone < 0 ? null : walls[Math.floor(v.tone * walls.length)]!;
      bag.add(x + eu[0] * v.x + ev[0] * v.z, y + eu[1] * v.x + ev[1] * v.z, z + eu[2] * v.x + ev[2] * v.z, eu, v.hx, ev, v.hz, v.b, v.t, v.n, v.taper, v.skin, v.seed, c ? c[0] * 0.7 : 0.1, c ? c[1] * 0.7 : 0.1, c ? c[2] * 0.7 : 0.11, 40);
    }
  }

  /** The solid parts of a block that fall in this ring. */
  private raise(o: Block, x: number, y: number, z: number, bag: PrismBag, ring: Ring) {
    const { eu, ev } = o, canyon = this.canyon(o);
    if (o.slab && ring.low === 0) {
      const s = o.slab;
      bag.add(x, y, z, eu, s.hx, ev, s.hz, s.t - 9, s.t, 4, 1, Skin.Pad, o.key, s.qx, s.qz, 0, canyon);
    }
    const q = ring.low === 0 && yardOf(o); if (q) bag.add(x + eu[0] * q.x + ev[0] * q.z, y + eu[1] * q.x + ev[1] * q.z, z + eu[2] * q.x + ev[2] * q.z, eu, q.hx, ev, q.hz, -0.4, 0.045, 4, 1, Skin.Yard, o.key, q.c[0], q.c[1], q.c[2], q.who);
    for (const v of o.vols) {
      if (v.wreck) continue;
      // A landmark is seen whole or not at all.
      const top = o.kind === 'landmark' ? Math.max(v.t, 480) : o.kind === 'mega' ? Math.max(v.t, v.b > 60 ? 480 : v.t) : v.t;
      if (top < ring.low || top >= ring.high) continue;
      const c = this.tint(o, v);
      const odd = !!(v.a || v.lean); if (odd) sidesOf(v, eu, ev, o.dir, oddX, oddZ);
      bag.add(x + eu[0] * v.x + ev[0] * v.z, y + eu[1] * v.x + ev[1] * v.z, z + eu[2] * v.x + ev[2] * v.z, odd ? oddX : eu, v.hx, odd ? oddZ : ev, v.hz, v.b > 0 ? v.b : -14, v.t, v.n, v.taper, v.skin, v.seed, c[0], c[1], c[2], v.skin === Skin.Lamp ? 3 : canyon);
    }
  }

  /** How deep the street before a block is, in whole metres; behind the point, what sort of street. */
  private canyon(o: Block) { return Math.round(this.layout.world ? 20 + 90 * o.density : 6 + 45 * o.density) + districtCode(o, this.layout.look(o)); }

  /** Colour of a prism and how deep the street before it is, for whoever draws it instead. */
  paint(o: Block, v: Vol): [number, number, number, number] { const c = this.tint(o, v); return [c[0], c[1], c[2], v.skin === Skin.Lamp ? 3 : this.canyon(o)]; }
  get reach() { return this.rings[1]?.range ?? 0; }
  /** Takes prisms out of whatever tiles hold them, at once: somebody else draws them from now on. */
  conceal(o: Block, vols: readonly Vol[]) {
    const seeds = new Set(vols.map((v) => Math.fround((v.seed >>> 0) / 4294967296)));
    for (const ring of this.rings) {
      if (ring.trim) continue;
      const t = ring.tiles.get((o.face * 8192 + Math.floor(o.cx / ring.tile)) * 8192 + Math.floor(o.cy / ring.tile));
      if (!t) continue;
      // Still being built: it may already have been past this block, so it starts over.
      if (!t.full.length && !t.plain.length && !t.parts) { this.again(ring, t); continue; }
      const p = t.group.position, r = this.layout.R + o.ground, x = o.dir[0] * r - p.x, y = o.dir[1] * r - p.y, z = o.dir[2] * r - p.z;
      for (const m of [...t.full, ...(t.parts?.flatMap((q) => q.full) ?? [])]) {
        const b = (m.geometry.getAttribute('aPos') as THREE.InterleavedBufferAttribute).data, a = b.array as Float32Array;
        for (let i = 0; i < a.length; i += 20) if (seeds.has(a[i + 15]!) && Math.hypot(a[i]! - x, a[i + 1]! - y, a[i + 2]! - z) < 160 && vols.some((v) => Math.abs(a[i + 7]! - v.hx) < 1e-3 && Math.abs(a[i + 12]! - v.t) < 1e-2)) { a[i + 7] = a[i + 11] = 1e-4; a[i + 12] = a[i + 3]! + 1e-3; b.addUpdateRange(i, 20); b.needsUpdate = true; }
      }
    }
  }
  /** Lays the street before a block out afresh, now that its houses have changed. The old one stays until the new one is ready. */
  redress(o: Block) {
    const ring = this.rings[0], t = ring?.tiles.get((o.face * 8192 + Math.floor(o.cx / ring.tile)) * 8192 + Math.floor(o.cy / ring.tile));
    if (ring && t) this.again(ring, t);
  }
  /** Raises a block's houses again in every ring, once they have been mended. */
  rebuild(o: Block) {
    for (const ring of this.rings) { const t = ring.trim ? undefined : ring.tiles.get((o.face * 8192 + Math.floor(o.cx / ring.tile)) * 8192 + Math.floor(o.cy / ring.tile)); if (t) this.again(ring, t); }
  }
  private again(ring: Ring, old: Tile) {
    const t: Tile = { key: old.key, group: new THREE.Group(), geos: [], full: [], plain: [], dist: old.dist, dead: false, soup: null, lamps: [], pools: null, old };
    ring.tiles.set(t.key, t);
    this.work.add(this.fill(ring, t));
  }

  private drop(t: Tile) {
    if (t.old) { const o = t.old; t.old = undefined; this.drop(o); }
    t.dead = true;
    this.root.remove(t.group);
    t.geos.forEach(freeTile);
    t.geos.length = 0;
    t.soup?.dispose();
    // The council has been by the time anybody comes back.
    for (const id of t.gone ?? []) this.broken.delete(id);
    t.pools?.dispose();
    this.trees?.clear(t.key);
  }

  /** Trees of somebody else's, in with the town's own: `key` under 0, one lot each, in metres from `anchor`. */
  plant(key: number, anchor: THREE.Vector3, spots: TreeSpot[], span: number) { this.trees?.clear(key); this.trees?.plant(key, anchor, spots, span); }
  unplant(key: number) { this.trees?.clear(key); }

  dispose() {
    this.work.clear();
    if (this.body.lamps === this.lamps) this.body.lamps = [];
    for (const r of this.rings) {
      for (const t of r.tiles.values()) this.drop(t);
      r.tiles.clear();
      r.kit.dispose();
    }
    this.trees?.dispose();
    this.prowl?.dispose();
    this.street?.dispose();
    this.night.dispose();
    this.disc.dispose();
    this.traffic?.dispose();
    this.skyline?.dispose(); this.gone = true;
    this.body.group.remove(this.root);
    this.live = false;
  }
}

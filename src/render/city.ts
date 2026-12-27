import * as THREE from 'three';
import { clamp, hex, lerp, mixRgb, type Rgb, type Vec3 } from '../core/math';
import { Rng, hash32 } from '../core/rng';
import { FACTIONS, type Faction, type HullStyle } from '../universe/civ';
import { CityLayout, LAMPS, STYLE, Skin, domeHeight, roadHalf, walkWidth, type Block, type SkinId, type Vol } from '../universe/citylayout';
import { dirToFace } from '../universe/cubesphere';
import { cityPaint } from './citypaint';
import { PrismBag, cityMaterial, freeTile, type KitUniforms } from './citykit';
import { CityTrees, type TreeSpot } from './citytrees';
import { CityTraffic } from './citytraffic';
import { SlowWork } from './life';
import type { PlanetBody } from './planet';
import type { World } from './world';

/** Wall colours, then metal. Linear once parsed; varied per building. */
const WALLS: Record<HullStyle, { walls: readonly Rgb[]; metal: Rgb; plain: Rgb }> = {
  brass: { walls: ['#c9ad82', '#b8926a', '#a87f5c', '#d3c0a0', '#8f6a4d', '#b59b7e'].map(hex), metal: hex('#b07a34'), plain: hex('#9c8b76') },
  clean: { walls: ['#e4e6e6', '#d3d8da', '#c2cacf', '#e9e4da', '#a9b4bc', '#8b98a3'].map(hex), metal: hex('#b9c2c8'), plain: hex('#b7bcc0') },
  patched: { walls: ['#94644a', '#857462', '#66756f', '#a08258', '#77736d', '#80513f', '#938f82', '#8b8078'].map(hex), metal: hex('#8a5b3c'), plain: hex('#77706a') },
  crystal: { walls: ['#7d74b8', '#5f63a8', '#9a86c4', '#5a6f9e'].map(hex), metal: hex('#6d6a86'), plain: hex('#4b4860') },
  organic: { walls: ['#cbbd98', '#b8ab88', '#a99c7c', '#d8cfb4', '#8f8a6a'].map(hex), metal: hex('#8f8455'), plain: hex('#a39a80') },
};

const pick = <T>(a: readonly T[], r: Rng) => a[Math.floor(r.next() * a.length)]!;

interface Ring {
  /** Blocks per tile side, a power of two. */
  tile: number;
  range: number;
  kit: { mat: THREE.MeshStandardMaterial; depth: THREE.MeshDepthMaterial };
  /** Which prisms belong here, by roof height. */
  low: number; high: number;
  trim: boolean;
  tiles: Map<number, Tile>;
}
interface Tile { key: number; group: THREE.Group; geos: THREE.BufferGeometry[]; full: THREE.Mesh[]; plain: THREE.Mesh[]; dist: number; dead: boolean }

/**
 * Buildings, streets' furniture and traffic around the player. Prisms are sorted by height into rings:
 * street lamps show for a few hundred metres, houses for a few kilometres, giants for tens. Each sinks
 * into the painted ground at the end of its range, so rings never swap places and nothing pops.
 */
const cityFaction = (world: World, body: PlanetBody) => FACTIONS[body.def.cities[0]?.faction ?? world.sys.civ.faction?.id ?? 1]!;
const streetGlow = (f: Faction) => mixRgb(f.light, [1, 0.8, 0.58], { brass: 0, clean: 0.1, patched: 0.25, crystal: 0.4, organic: 0.65 }[f.style]);

/** Tells the ground shader about a world's cities, so their lights show from the far side of the system. */
export function paintCity(world: World, body: PlanetBody) {
  const t = body.terrain;
  if (!t || (!t.cityWorld && !t.cities.length)) return;
  const f = cityFaction(world, body), paint = cityPaint(body.lit), st = STYLE[f.style], hi = t.cityWorld ? st.world : st.town, pal = WALLS[f.style];
  const mean = pal.walls.reduce<Rgb>((a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], [0, 0, 0]).map((v) => (v / pal.walls.length) * 0.62) as Rgb;
  paint.uCityH.value.set(hi[0], hi[1], st.park, 0);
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

export class City {
  readonly layout: CityLayout;
  readonly faction: Faction;
  private root = new THREE.Group();
  private rings: Ring[] = [];
  private work = new SlowWork();
  private trees: CityTrees | null = null;
  traffic: CityTraffic | null = null;
  private kit: KitUniforms;
  private focus = new THREE.Vector3();
  private last = new THREE.Vector3(1e12, 0, 0);
  private live: boolean;

  constructor(world: World, readonly body: PlanetBody) {
    const t = body.terrain;
    this.faction = cityFaction(world, body);
    this.layout = new CityLayout(t, this.faction.style);
    this.live = !!t && !this.layout.empty;
    // Streets are lit for eyes: strong house colours are calmed toward white.
    const glow = streetGlow(this.faction);
    this.kit = { uClock: { value: 0 }, uCLight: { value: new THREE.Color(...glow) }, uDetail: { value: world.tex.detail } };
    if (!this.live) return;
    const wide = t!.cityWorld;
    const ring = (tile: number, range: number, low: number, high: number, trim = false): Ring => ({ tile, range, low, high, trim, tiles: new Map(), kit: cityMaterial(body.lit, this.kit, range * 0.72, range * 0.97, !trim) });
    // Street furniture and window frames are most of the triangles, so slower machines draw them less far.
    const trim = { low: 260, medium: 380, high: 520 }[world.quality];
    this.rings = [ring(2, trim, 0, 0, true), ring(8, wide ? 4600 : 5200, 0, wide ? 150 : 70), ring(32, 13_000, wide ? 150 : 70, wide ? 480 : 170), ring(32, wide ? 62_000 : 46_000, wide ? 480 : 170, 1e9)];
    body.group.add(this.root);
    this.trees = new CityTrees(body, this.faction.style, world.tex.detail);
    this.root.add(this.trees.group);
    this.traffic = new CityTraffic(world, body, this.layout, this.faction, this.kit);
  }

  /** True while blocks near the player are still being built. */
  get busy() {
    return !this.work.idle;
  }

  update(dt: number, time: number, focusWorld: THREE.Vector3) {
    if (!this.live) return;
    this.kit.uClock.value = time % 3600;
    const f = this.body.toLocal(focusWorld, this.focus), alt = f.length() - this.body.def.radius;
    const near = alt < 70_000 && alt > -20_000;
    this.root.visible = near;
    this.traffic!.update(dt, time, f, near);
    if (!near) return;
    if (this.last.distanceToSquared(f) > 60 * 60) {
      this.last.copy(f);
      this.sweep(f);
    }
    this.work.run(5);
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
          const c = dirToFace(q.x, q.y, q.z), tx = Math.min(Math.floor(((c.u + 1) * L.N) / 2 / ring.tile), L.N / ring.tile - 1), ty = Math.min(Math.floor(((c.v + 1) * L.N) / 2 / ring.tile), L.N / ring.tile - 1);
          const k = (c.face * 8192 + tx) * 8192 + ty;
          want.set(k, Math.min(want.get(k) ?? 1e9, d));
        }
      }
      for (const [k, t] of ring.tiles) if (!want.has(k)) {
        this.drop(t);
        ring.tiles.delete(k);
      }
      for (const [k] of [...want].filter(([k]) => !ring.tiles.has(k)).sort((a, b) => a[1] - b[1])) {
        const t: Tile = { key: k, group: new THREE.Group(), geos: [], full: [], plain: [], dist: want.get(k)!, dead: false };
        ring.tiles.set(k, t);
        this.work.add(this.fill(ring, t));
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
    const mid = L.block(face, tx + n / 2, ty + n / 2), anchor = new THREE.Vector3(), bag = new PrismBag(ring.trim), spots: TreeSpot[] = [];
    const d = mid?.dir ?? null;
    const a = d ?? L.at({ face, cx: tx + n / 2, cy: ty + n / 2, lu: 1, lv: 1 } as Block, 0, 0, [0, 0, 0]);
    anchor.set(a[0], a[1], a[2]).multiplyScalar(L.R + (mid?.ground ?? 0));
    const giants = ring.low >= 480;
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        if (t.dead) return;
        if (giants ? !L.maybeGiant(face, tx + i, ty + j) : ring.low > 0 && L.skyline(face, tx + i, ty + j) < ring.low) continue;
        const o = L.block(face, tx + i, ty + j);
        if (!o) continue;
        const r = L.R + o.ground, x = o.dir[0] * r - anchor.x, y = o.dir[1] * r - anchor.y, z = o.dir[2] * r - anchor.z;
        if (ring.trim) this.dress(o, x, y, z, bag, spots);
        else this.raise(o, x, y, z, bag, ring);
        if (giants && o.kind === 'mega') this.bridges(o, x, y, z, bag);
      }
      if (!giants || (i & 3) === 3) yield;
    }
    if (t.dead || (!bag.size && !spots.length)) return;
    t.group.position.copy(anchor);
    t.group.matrixAutoUpdate = false;
    t.group.updateMatrix();
    const span = (n * L.R * Math.PI * 0.5) / L.N;
    Object.assign(t, bag.meshes(ring.kit, span * 0.72 + (ring.trim ? 60 : Math.min(ring.high, 2800) * 0.5), t.geos));
    t.group.add(...t.full, ...t.plain);
    this.show(ring, t);
    if (spots.length) this.trees!.plant(t.key, anchor, spots, span);
    this.root.add(t.group);
  }

  /** Parapets and shadows are for tiles you could throw a ball at. */
  private show(ring: Ring, t: Tile) {
    const near = t.dist < Math.min(ring.tile, 8) * 60 + 250, full = near && t.full.length > 0;
    for (const m of t.full) m.visible = full;
    for (const m of t.plain) m.visible = !full;
    for (const m of t.group.children) m.castShadow = t.dist < (ring.trim ? 190 : ring.tile * 95 + 130);
  }

  private tint(o: Block, v: Vol): Rgb {
    const pal = WALLS[this.faction.style], walls = this.layout.look(o).walls, r = new Rng(v.seed ^ 0x33);
    if (v.skin === Skin.Pad && o.slab) return [o.slab.qx, o.slab.qz, 0];
    if (v.skin === Skin.Metal) return mixRgb(pal.metal, [0.3, 0.3, 0.3], r.range(0, 0.35));
    if (v.skin === Skin.Board || v.skin === Skin.Sign) return r.pick(this.layout.look(o).neon);
    if (v.skin === Skin.Lamp) return mixRgb(this.layout.look(o).neon[0]!, [1, 0.85, 0.65], 0.5);
    if (v.skin === Skin.Water) return [0.03, 0.07, 0.08];
    if (v.skin === Skin.Hedge || v.skin === Skin.Green) return [0.04, 0.075, 0.022];
    if (v.skin === Skin.Solid && o.kind !== 'landmark') {
      const k = r.range(0.6, 0.95);
      return [pal.plain[0] * k, pal.plain[1] * k, pal.plain[2] * k];
    }
    // Landmarks are built of the best the town could get: paler, and all of a piece.
    if (o.kind === 'landmark') { const w = walls[0]!, k = v.skin === Skin.Brick ? 0.8 : 1; return mixRgb([w[0] * k, w[1] * k, w[2] * k], v.skin === Skin.Crystal ? [0.42, 0.5, 0.62] : [0.72, 0.68, 0.6], v.skin === Skin.Brick ? 0.15 : 0.55); }
    // Neighbours in a block share a taste. Some of every town is plain stone, which lets its own colours sing.
    const taste = new Rng(o.key), a = taste.pick(walls), raw = r.chance(0.5) ? a : r.pick(walls), k = r.range(0.66, 1), grey = (raw[0] + raw[1] + raw[2]) / 3;
    const c = mixRgb(raw, [grey * 1.08, grey, grey * 0.9], r.chance(0.3) ? r.range(0.5, 0.8) : 0.22);
    if (v.skin === Skin.Wood) { const w = r.range(0.7, 1.15), d = r.next(); return [lerp(0.15, 0.24, d) * w, lerp(0.075, 0.085, d) * w, lerp(0.05, 0.045, d) * w]; }
    if (v.skin === Skin.Brick) return mixRgb([c[0] * k, c[1] * k, c[2] * k], [0.3, 0.13, 0.08], 0.45);
    return [c[0] * k, c[1] * k, c[2] * k];
  }

  /** Streets in the air between neighbouring giants. To look at only: physics does not know them. */
  private bridges(o: Block, x: number, y: number, z: number, bag: PrismBag) {
    const r = new Rng(o.key ^ 0xb21d);
    for (const side of [0, 1]) {
      if (!this.layout.maybeGiant(o.face, o.cx + (side ? 0 : 1), o.cy + (side ? 1 : 0)) || !r.chance(0.6)) continue;
      const p = this.layout.block(o.face, o.cx + (side ? 0 : 1), o.cy + (side ? 1 : 0));
      if (p?.kind !== 'mega') continue;
      const top = (b: Block) => Math.max(...b.vols.filter((v) => v.hx > 20).map((v) => v.t)), low = Math.min(top(o), top(p));
      const len = (side ? o.lv : o.lu) / 2, n = r.int(1, 3), d = side ? o.ev : o.eu, px = x + d[0] * len, py = y + d[1] * len, pz = z + d[2] * len;
      for (let i = 0; i < n; i++) {
        const h = low * r.range(0.12, 0.55), w = r.range(5, 11), a = side ? w : len * 0.8, b = side ? len * 0.8 : w, c = pick(WALLS[this.faction.style].walls, r);
        bag.add(px, py, pz, o.eu, a, o.ev, b, h, h + 11, 4, 1, Skin.Ribbon, r.seed(), c[0] * 0.7, c[1] * 0.7, c[2] * 0.7, 40);
        bag.add(px, py, pz, o.eu, a * 0.5, o.ev, b * 0.5, h - 7, h, 4, 2, Skin.Metal, r.seed(), 0.1, 0.1, 0.11, 40);
      }
    }
  }

  /** The solid parts of a block that fall in this ring. */
  private raise(o: Block, x: number, y: number, z: number, bag: PrismBag, ring: Ring) {
    const { eu, ev } = o, canyon = this.layout.world ? 20 + 90 * o.density : 6 + 45 * o.density;
    if (o.slab && ring.low === 0) {
      const s = o.slab;
      bag.add(x, y, z, eu, s.hx, ev, s.hz, s.t - 9, s.t, 4, 1, Skin.Pad, o.key, s.qx, s.qz, 0, canyon);
    }
    for (const v of o.vols) {
      // A landmark is seen whole or not at all.
      const top = o.kind === 'landmark' ? Math.max(v.t, 480) : o.kind === 'mega' ? Math.max(v.t, v.b > 60 ? 480 : v.t) : v.t;
      if (top < ring.low || top >= ring.high) continue;
      const c = this.tint(o, v);
      bag.add(x + eu[0] * v.x + ev[0] * v.z, y + eu[1] * v.x + ev[1] * v.z, z + eu[2] * v.x + ev[2] * v.z, eu, v.hx, ev, v.hz, v.b > 0 ? v.b : -14, v.t, v.n, v.taper, v.skin, v.seed, c[0], c[1], c[2], v.skin === Skin.Lamp ? 3 : canyon);
    }
  }

  /** Lamps, awnings, balconies, rooftop plant, signs, trees: what you see from the pavement. */
  private dress(o: Block, x: number, y: number, z: number, bag: PrismBag, spots: TreeSpot[]) {
    const { eu, ev, lot, lu, lv } = o, rng = new Rng(hash32(o.key, 0xd2)), pal = WALLS[this.faction.style], light = this.kit.uCLight.value.toArray() as Rgb;
    const put = (px: number, pz: number, hx: number, hz: number, b: number, t: number, n: number, taper: number, skin: SkinId, c: Rgb, w = 0) =>
      bag.add(x + eu[0] * px + ev[0] * pz, y + eu[1] * px + ev[1] * pz, z + eu[2] * px + ev[2] * pz, eu, hx, ev, hz, b, t, n, taper, skin, rng.seed(), c[0], c[1], c[2], w);
    // City worlds are not flat: ask the ground at the corners and lean between them.
    const q: Vec3 = [0, 0, 0], g = [0, 0, 0, 0], T = this.layout.terrain;
    if (this.layout.world) for (let i = 0; i < 4; i++) {
      this.layout.at(o, (i & 1 ? 0.5 : -0.5) * lu, (i & 2 ? 0.5 : -0.5) * lv, q);
      g[i] = T.height(q[0], q[1], q[2]) - o.ground;
    }
    const ground = (px: number, pz: number) => {
      const s = px / lu + 0.5, t = pz / lv + 0.5;
      return (g[0]! * (1 - s) + g[1]! * s) * (1 - t) + (g[2]! * (1 - s) + g[3]! * s) * t;
    };
    const steel: Rgb = this.faction.style === 'brass' ? [0.12, 0.075, 0.03] : [0.06, 0.062, 0.066], warm: Rgb = mixRgb([1, 0.62, 0.3], light, 0.35);
    const tree = (px: number, pz: number, s: number) => spots.push({ x: x + eu[0] * px + ev[0] * pz + o.dir[0] * ground(px, pz), y: y + eu[1] * px + ev[1] * pz + o.dir[1] * ground(px, pz), z: z + eu[2] * px + ev[2] * pz + o.dir[2] * ground(px, pz), s, seed: rng.seed() });

    for (let side = 0; side < 4; side++) {
      const along = side < 2, line = along ? o.cx + side : o.cy + side - 2, s = side & 1 ? 1 : -1;
      const crossA = along ? o.cy : o.cx, L = along ? lv : lu, W = along ? lu : lv, w = roadHalf(line), at = s * (W / 2 - w - 0.8);
      for (const f of LAMPS) {
        const p = (f - 0.5) * L;
        if (f * L < roadHalf(crossA) + 1 || (1 - f) * L < roadHalf(crossA + 1) + 1) continue;
        const px = along ? at : p, pz = along ? p : at, h = w > 8 ? 9.5 : 7.2, gy = ground(px, pz), ox = along ? s * 1.1 : 0, oz = along ? 0 : s * 1.1;
        put(px, pz, 0.16, 0.16, gy - 0.4, gy + 0.9, 8, 0.8, Skin.Solid, steel);
        put(px, pz, 0.075, 0.075, gy + 0.9, gy + h, 8, 0.7, Skin.Solid, steel);
        put(px + ox * 0.5, pz + oz * 0.5, along ? 0.62 : 0.05, along ? 0.05 : 0.62, gy + h - 0.06, gy + h + 0.05, 4, 1, Skin.Solid, steel);
        put(px + ox, pz + oz, along ? 0.34 : 0.13, along ? 0.13 : 0.34, gy + h - 0.13, gy + h - 0.06, 4, 1, Skin.Lamp, warm, 11);
        // Street trees between lamps where the pavement is wide enough.
        if (o.kind !== 'port' && f < 0.8 && rng.chance(this.faction.style === 'organic' ? 0.9 : walkWidth(line) > 4 ? 0.75 : 0.28)) {
          const pt = p + 0.06 * L, tx = along ? s * (W / 2 - w - 1.3) : pt, tz = along ? pt : s * (W / 2 - w - 1.3);
          put(tx, tz, 0.75, 0.75, ground(tx, tz) - 0.3, ground(tx, tz) + 0.12, 4, 1, Skin.Solid, [0.05, 0.045, 0.04]);
          tree(tx, tz, rng.range(5.5, 9));
        }
        if (rng.chance(0.3)) {
          const pb = p + 0.03 * L, bx = along ? s * (W / 2 - w - 2.2) : pb, bz = along ? pb : s * (W / 2 - w - 2.2), gb = ground(bx, bz);
          if (rng.chance(0.6)) {
            put(bx, bz, along ? 0.24 : 0.95, along ? 0.95 : 0.24, gb + 0.38, gb + 0.46, 4, 1, Skin.Solid, [0.13, 0.08, 0.045]);
            put(bx, bz, along ? 0.18 : 0.7, along ? 0.7 : 0.18, gb - 0.1, gb + 0.38, 4, 0.9, Skin.Solid, steel);
          } else put(bx, bz, 0.27, 0.27, gb - 0.1, gb + 0.95, 8, 1, Skin.Solid, [0.07, 0.08, 0.075]);
        }
      }
    }
    if (o.slab) {
      const { hx, hz, t } = o.slab;
      for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
        put(a * (hx - 0.6), b * (hz - 0.6), 0.14, 0.14, t, t + 13, 8, 0.6, Skin.Solid, steel);
        put(a * (hx - 1), b * (hz - 1), 0.5, 0.5, t + 13, t + 13.25, 4, 1, Skin.Lamp, [1, 0.9, 0.78], 16);
      }
    }
    if (o.kind === 'park') {
      const m = Math.min(lot[1] - lot[0], lot[3] - lot[2]) * 0.5;
      for (let i = 0; i < 46; i++) {
        const px = rng.range(lot[0] + 4, lot[1] - 4), pz = rng.range(lot[2] + 4, lot[3] - 4), l = Math.hypot(px, pz), k = Math.min(lu, lv) * 0.24;
        const dg = Math.min(Math.abs(px * 0.8 + pz * 0.6 + Math.sin(pz * 0.07) * 6), Math.abs(px * 0.6 - pz * 0.8 + Math.sin(px * 0.06) * 7));
        if (Math.abs(l - k) < 4 || dg < 3.5 || l < m * 0.12) continue;
        tree(px, pz, rng.range(7, 15));
      }
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * 6.283, k = Math.min(lu, lv) * 0.24 + 2.6, px = Math.cos(a) * k, pz = Math.sin(a) * k, gy = ground(px, pz);
        put(px, pz, 0.05, 0.05, gy - 0.3, gy + 3.4, 8, 1, Skin.Solid, steel);
        put(px, pz, 0.2, 0.2, gy + 3.4, gy + 3.75, 8, 0.7, Skin.Lamp, warm, 5);
      }
    }
    if (o.kind === 'plaza') for (let i = 0; i < 12; i++) {
      const a = (i / 12) * 6.283, k = Math.min(lu, lv) * 0.27, px = Math.cos(a) * k, pz = Math.sin(a) * k, gy = ground(px, pz);
      put(px, pz, 1.5, 1.5, gy - 0.3, gy + 0.5, 20, 1, Skin.Solid, pal.plain.map((c) => c * 0.8) as Rgb);
      tree(px, pz, rng.range(5, 8));
    }

    for (const v of o.vols) {
      if (v.skin === Skin.Metal || v.skin === Skin.Solid || v.skin === Skin.Crystal || v.skin === Skin.Green) continue;
      const c = this.tint(o, v), r = new Rng(v.seed ^ 0x77), H = v.t - v.b;
      // Ducts, tanks and lift heads on flat roofs.
      if (v.n === 4 && v.taper > 0.96 && v.t < 320) {
        const n = clamp(Math.floor((v.hx * v.hz) / 60), 1, 9);
        for (let i = 0; i < n; i++) {
          const w = r.range(0.7, 2.1), d = r.range(0.7, 1.8);
          const px = v.x + r.range(-1, 1) * Math.max(0, v.hx - w - 1.2), pz = v.z + r.range(-1, 1) * Math.max(0, v.hz - d - 1.2);
          // Not where the next storey stands.
          if (o.vols.some((u) => u !== v && u.b < v.t + 1 && u.t > v.t + 0.5 && Math.abs(px - u.x) < u.hx + w && Math.abs(pz - u.z) < u.hz + d)) continue;
          const k = r.range(0.16, 0.36);
          put(px, pz, w, d, v.t, v.t + r.range(0.9, 2.4), r.chance(0.8) ? 4 : 8, 1, r.chance(0.6) ? Skin.Metal : Skin.Solid, [k, k * 0.99, k * 0.97]);
        }
        if (r.chance(0.5)) put(v.x + v.hx * r.range(-0.7, 0.7), v.z + v.hz * r.range(-0.7, 0.7), 0.05, 0.05, v.t, v.t + r.range(3, 9), 8, 0.6, Skin.Solid, steel);
      }
      if (v.n !== 4 || v.taper < 0.98) {
        // Rings round anything that is not a box.
        if (v.n > 4 && H > 12 && v.skin !== Skin.Terrace) for (let h = v.b + 7.8; h < Math.min(v.t, v.b + 90); h += 11.7) put(v.x, v.z, v.hx + 0.35, v.hz + 0.35, h, h + 0.35, v.n, 1, Skin.Solid, c);
        continue;
      }
      const g0 = v.b > 0 ? v.b : 0;
      if (v.skin === Skin.Punched && H > 6) {
        put(v.x, v.z, v.hx + 0.42, v.hz + 0.42, v.t - 0.75, v.t - 0.1, 4, 1, Skin.Solid, [c[0] * 1.05, c[1] * 1.05, c[2] * 1.05]);
        if (v.b <= 0) put(v.x, v.z, v.hx + 0.22, v.hz + 0.22, 4.35, 4.8, 4, 1, Skin.Solid, c);
      }
      if (v.skin === Skin.Ribbon && H < 60) for (let h = g0 + 3.9; h < v.t; h += 7.8) put(v.x, v.z, v.hx + 0.3, v.hz + 0.3, h - 0.18, h + 0.12, 4, 1, Skin.Solid, c);
      if (v.t > 200) continue;
      // Per side: awnings and signs at the bottom, balconies above.
      for (let s = 0; s < 4; s++) {
        const alongZ = s < 2, sg = s & 1 ? 1 : -1, len = alongZ ? v.hz : v.hx, out = alongZ ? v.hx : v.hz;
        const face = (p: number, off: number, a: number, b: number, h0: number, h1: number, sk: SkinId, col: Rgb, w = 0) => put(v.x + (alongZ ? sg * (out + off) : p), v.z + (alongZ ? p : sg * (out + off)), alongZ ? b : a, alongZ ? a : b, h0, h1, 4, 1, sk, col, w);
        if (v.b <= 0 && len > 3) {
          const gy = alongZ ? ground(v.x + sg * out, v.z) : ground(v.x, v.z + sg * out), n = Math.max(1, Math.round(len / 7));
          for (let i = 0; i < n; i++) {
            const p = ((i + 0.5) / n - 0.5) * 2 * len + r.range(-0.6, 0.6), k = r.next();
            if (k < 0.42) {
              const a = r.range(1.4, 2.6), col = mixRgb(r.pick(pal.walls), this.faction.trim, 0.5);
              face(p, 0.75, a, 0.75, gy + 3.1, gy + 3.22, Skin.Solid, [col[0] * 0.7, col[1] * 0.7, col[2] * 0.7]);
              face(p, 0.7, a * 0.8, 0.06, gy + 3.02, gy + 3.1, Skin.Lamp, warm, 3);
            }
            if (k > 0.72 && k < 0.8) face(p, 0.12, 0.9 + r.next() * 1.4, 0.1, gy + 3.5, gy + 4.3, Skin.Sign, mixRgb(light, r.chance(0.5) ? [1, 0.55, 0.3] : [0.55, 0.8, 1], 0.5));
            else if (k > 0.93) face(p, 0.7, 0.09, 0.55, gy + 4.6, gy + 4.6 + r.range(2.5, 5), Skin.Sign, mixRgb(light, [1, 0.8, 0.6], 0.4));
          }
        }
        if (v.skin === Skin.Punched && H > 9 && v.t < 90 && r.chance(0.7)) {
          const bays = Math.max(1, Math.floor(len / 5.2)), top = Math.min(v.t - 3, g0 + 32), col: Rgb = [c[0] * 0.8, c[1] * 0.8, c[2] * 0.8];
          for (let h = g0 + 5.3; h < top; h += 3.65) for (let i = 0; i < bays; i++) {
            if (r.chance(0.45)) continue;
            const p = ((i + 0.5) / bays - 0.5) * 2 * len;
            face(p, 0.6, 1.35, 0.6, h - 0.16, h, Skin.Solid, col);
            face(p, 1.17, 1.35, 0.03, h + 0.9, h + 0.98, Skin.Solid, steel);
            for (const e of [-1.3, -0.65, 0, 0.65, 1.3]) face(p + e, 1.17, 0.02, 0.02, h, h + 0.9, Skin.Solid, steel);
            if (r.chance(0.25)) face(p + r.range(-0.7, 0.7), 0.8, 0.5, 0.22, h, h + r.range(0.5, 0.95), Skin.Green, [0.05, 0.08, 0.02]);
          }
        }
      }
    }
  }

  private drop(t: Tile) {
    t.dead = true;
    this.root.remove(t.group);
    t.geos.forEach(freeTile);
    t.geos.length = 0;
    this.trees?.clear(t.key);
  }

  dispose() {
    this.work.clear();
    for (const r of this.rings) {
      for (const t of r.tiles.values()) this.drop(t);
      r.tiles.clear();
      r.kit.mat.dispose();
      r.kit.depth.dispose();
    }
    this.trees?.dispose();
    this.traffic?.dispose();
    this.body.group.remove(this.root);
    this.live = false;
  }
}

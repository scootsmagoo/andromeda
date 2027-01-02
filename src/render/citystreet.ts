import { inDoorway } from '../universe/capital/guide/doorway';
import * as THREE from 'three';
import { THREAD, CRIMSON, bills, drape, himself, screen } from './regalia';
import { isPrime } from '../universe/capital';
import { clamp, mixRgb, type Rgb, type Vec3 } from '../core/math';
import { Rng, hash32 } from '../core/rng';
import type { Faction, HullStyle } from '../universe/civ';
import { inClear, plotted } from '../universe/transit';
import { LAMPS, Skin, roadHalf, type Block, type CityLayout, type SkinId, type Vol } from '../universe/citylayout';
import type { CityLook } from '../universe/citylook';
import { folkOf } from '../universe/zoning';
import { floorAt, onPath, orphan, streetPlan, type Fit } from '../universe/streetplan';
import { PrismBag, type KitUniforms } from './citykit';
import { CitySigns } from './citysigns';
import type { TreeSpot } from './citytrees';
import type { LitUniforms } from './lit';
import { Mat, Soup, streetMaterial } from './streetkit';
import { across, bustle, fireEscape, hangingSign, lane, let_, quiet, tallSign, tankside } from './fronts';
import { rooftop } from './rooftops';
import { lampId, thingId } from '../universe/kerbs';
import { FITS } from './fits';
import { LAMP_DRESS, lampScale } from './fits/lamps';
import { dressed, purposeBy } from '../universe/civic/streets';
import './fits/all';

/** Draws one thing by the name of its kind: a method of Draw, or an entry of fits/ for the `x:` ones. */
const put = (d: Draw, f: Fit, S: CitySigns) => { if (f.k[1] === ':') FITS[f.k.slice(2)]?.(d, f, S); else (d[f.k as 'bin'] as (f: Fit, S: CitySigns) => void).call(d, f, S); };

/** The street lamp of a block: a people's own (`<people>-lamp`) in their quarter, the town's everywhere else. */
const post = (d: Draw, o: Block, style: string, f: Fit, S: CitySigns) => { const folk = folkOf(o), own = folk && (FITS[`${folk}-lamp`] ?? FITS[`lamp.${folk}`]); if (own) own(d, f, S); else d.lamp(style, f.t, f.t > 8); };

type Tint = (o: Block, v: Vol) => Rgb;
const CREAM: Rgb = [0.72, 0.67, 0.55], DARK: Rgb = [0.025, 0.026, 0.028], WOOD: Rgb = [0.16, 0.09, 0.045], STONE: Rgb = [0.3, 0.285, 0.26], SOIL: Rgb = [0.045, 0.032, 0.022], GRASS: Rgb = [0.05, 0.085, 0.024], LEAF: Rgb = [0.05, 0.09, 0.025], FIRE: Rgb = [1, 0.62, 0.3];
const FLOWERS: readonly Rgb[] = [[0.7, 0.08, 0.06], [0.8, 0.55, 0.06], [0.55, 0.12, 0.45], [0.75, 0.72, 0.65], [0.8, 0.28, 0.1], [0.2, 0.2, 0.7]];
const GOODS: readonly Rgb[] = [[0.6, 0.07, 0.04], [0.75, 0.4, 0.04], [0.2, 0.36, 0.06], [0.55, 0.45, 0.2], [0.35, 0.05, 0.2], [0.7, 0.62, 0.45], [0.1, 0.25, 0.3], [0.3, 0.16, 0.07]];
const dim = (c: Rgb, k: number): Rgb => [c[0] * k, c[1] * k, c[2] * k];

/** Where one thing went, so that it can be taken out again when somebody drives over it. */
export interface Cut { v0: number; v1: number; b0: number[]; b1: number[]; tree: TreeSpot | null }

/** Hands furniture to a tile: prisms go in the bag with the buildings' small fittings, everything else in the soup. */
/** One shop front: the middle of its foot in its block's metres, `y` over the block's ground, looking along (-sin a, cos a), `w` half its width. */
export interface ShopFront { x: number; z: number; a: number; w: number; y: number; name: string; trade: string }
export class CityStreet {
  readonly signs: CitySigns;
  readonly mat: THREE.MeshStandardMaterial;
  /** On Venar Prime whatever is his is put up, and taken down, by game/capital/insignia. */ private readonly prime: boolean;

  constructor(private L: CityLayout, private faction: Faction, private kit: KitUniforms, lit: LitUniforms, seed: number, range: number, small: boolean) {
    this.prime = isPrime(L); this.signs = new CitySigns(faction.style, seed, small ? 1024 : 2048);
    this.mat = streetMaterial(lit, kit, this.signs.tex, range * 0.74, range * 0.97);
  }
  dispose() { this.signs.dispose(); this.mat.dispose(); }

  /** Everything you see from the pavement of one block that is not a wall. Pauses often: it is a lot. */
  /** Shop fronts on the pavement of each block drawn lately, in order, for whoever has something behind them. */ readonly fronts = new Map<number, ShopFront[]>();
  *dress(o: Block, x: number, y: number, z: number, bag: PrismBag, soup: Soup, spots: TreeSpot[], tint: Tint, cuts: Map<number, Cut>): Generator<void, void> {
    const { L, faction } = this, { eu, ev, lu, lv } = o, style = faction.style, look = L.look(o), rng = new Rng(hash32(o.key, 0xd2)), light = this.kit.uCLight.value.toArray() as Rgb;
    this.fronts.delete(o.key); this.fronts.set(o.key, []); if (this.fronts.size > 160) this.fronts.delete(this.fronts.keys().next().value!);
    // City worlds are not flat: ask the ground at the corners and lean between them.
    const q: Vec3 = [0, 0, 0], g = [0, 0, 0, 0], T = L.terrain;
    if (L.world) for (let i = 0; i < 4; i++) { L.at(o, (i & 1 ? 0.5 : -0.5) * lu, (i & 2 ? 0.5 : -0.5) * lv, q); g[i] = T.height(q[0], q[1], q[2]) - o.ground; }
    const ground = (px: number, pz: number) => { const s = px / lu + 0.5, t = pz / lv + 0.5; return (g[0]! * (1 - s) + g[1]! * s) * (1 - t) + (g[2]! * (1 - s) + g[3]! * s) * t; };
    // Where the lines stop has to be known before anything is stood at a kerb.
    yield* plotted(L, o);
    soup.block(x, y, z, eu, ev, o.dir);
    // The frame things are set down in: place, turn and level, and prisms given in it.
    let fx = 0, fz = 0, ca = 1, sa = 0, by = 0;
    let e1: ArrayLike<number> = eu, e2: ArrayLike<number> = ev;
    const at = (px: number, pz: number, a: number, base = ground(px, pz)) => {
      fx = px; fz = pz; by = base; ca = Math.cos(a); sa = Math.sin(a);
      e1 = a ? [eu[0] * ca + ev[0] * sa, eu[1] * ca + ev[1] * sa, eu[2] * ca + ev[2] * sa] : eu;
      e2 = a ? [ev[0] * ca - eu[0] * sa, ev[1] * ca - eu[1] * sa, ev[2] * ca - eu[2] * sa] : ev;
      soup.at(px, pz, a, base);
    };
    const box = (lx: number, lz: number, hx: number, hz: number, b: number, t: number, skin: SkinId, c: Rgb, n = 4, taper = 1, w = 0) => {
      const px = fx + lx * ca - lz * sa, pz = fz + lx * sa + lz * ca;
      bag.add(x + eu[0] * px + ev[0] * pz, y + eu[1] * px + ev[1] * pz, z + eu[2] * px + ev[2] * pz, e1, hx, e2, hz, by + b, by + t, n, taper, skin, rng.seed(), c[0], c[1], c[2], w);
    };
    const tree = (px: number, pz: number, s: number, k: number) => { const h = ground(px, pz); spots.push({ x: x + eu[0] * px + ev[0] * pz + o.dir[0] * h, y: y + eu[1] * px + ev[1] * pz + o.dir[1] * h, z: z + eu[2] * px + ev[2] * pz + o.dir[2] * h, s, seed: rng.seed(), k }); };
    const steel: Rgb = style === 'brass' ? [0.13, 0.085, 0.04] : style === 'organic' ? [0.09, 0.075, 0.05] : style === 'patched' ? [0.12, 0.1, 0.085] : [0.09, 0.095, 0.105], metal: Rgb = style === 'brass' ? [0.42, 0.24, 0.08] : style === 'patched' ? [0.22, 0.17, 0.13] : [0.32, 0.34, 0.36];
    const warm = mixRgb(FIRE, folkOf(o) ? look.neon[0]! : light, 0.3), S = folkOf(o) ? this.signs.of(folkOf(o)!) : this.signs, d = new Draw(rng, look, box, soup, steel, metal, warm, style, this.prime);
    const top = (f: Fit) => { const c = Math.abs(Math.cos(f.a)), s = Math.abs(Math.sin(f.a)), a = c * f.hx + s * f.hz, b = s * f.hx + c * f.hz; return Math.max(ground(f.x - a, f.z - b), ground(f.x + a, f.z - b), ground(f.x - a, f.z + b), ground(f.x + a, f.z + b)); };

    // ---- Lamps, and what hangs from them
    const folk = folkOf(o), poorly = !folk && (style === 'patched' || look.temper === 'works'), strung = look.temper === 'neon' || look.temper === 'market' || look.temper === 'old' ? 0.5 : 0.2;
    for (let side = 0; side < 4; side++) {
      const along = side < 2, line = along ? o.cx + side : o.cy + side - 2, s = side & 1 ? 1 : -1, crossA = along ? o.cy : o.cx, len = along ? lv : lu, W = along ? lu : lv, w = roadHalf(line), off = s * (W / 2 - w - 0.8);
      const a = along ? Math.atan2(-s, 0) : Math.atan2(0, s), h = (w > 8 ? 9 : 6.4) * lampScale(look);
      // A whole stretch of street is hung with the same thing, and only once: by the block on its low side.
      const hr = new Rng(hash32(line, crossA >> 1, along ? 1 : 2, o.face)), far = along ? [o.cx + 1, o.cy] as const : [o.cx, o.cy + 1] as const;
      const hung = !folk && w < 8 && s > 0 && o.kind !== 'port' && hr.chance(strung) && L.skyline(o.face, far[0], far[1]) > 0 ? hr.weighted([['bulbs', 4], ['flags', look.temper === 'neon' ? 0 : 2.5], ['lanterns', 2]] as const) : null, banner = !folk && o.kind !== 'port' && w > 8 && hr.chance(style === 'iron' ? (this.prime ? 0 : 0.34) : 0.75) && look.temper !== 'works', cloth = style === 'iron' ? CRIMSON : hr.pick(look.cloth);
      let last: [number, number] | null = null;
      for (const [li, f] of LAMPS.entries()) {
        const p = (f - 0.5) * len;
        if (f * len < roadHalf(crossA) + 1 || (1 - f) * len < roadHalf(crossA + 1) + 1) { last = null; continue; }
        const px = along ? off : p, pz = along ? p : off;
        if (inClear(o.clear, px, pz, 0.6) || inDoorway(o, px, pz, 0.3)) { last = null; continue; }
        at(px, pz, a);
        const v0 = soup.points, b0 = bag.mark();
        post(d, o, style, { k: 'lamp', x: px, z: pz, a, hx: w > 8 ? 1 : 0, hz: 0, t: h, s: o.key, solid: false }, S);
        d.prime = this.prime; if (!folk) LAMP_DRESS[purposeBy(look)]?.(d, h, w > 8, style, S);
        soup.glow(0, h - 0.9, 1.05, folk ? mixRgb(warm, look.neon[0]!, 0.75) : warm, 11, 17, 0);
        if (banner && style === 'iron') { const y1 = h * 0.8, y0 = h * 0.34; for (const e of w > 8 ? [-1, 1] : [-1]) { d.metal(); soup.rod(0, y1, 0, e * 1.55, y1, 0, 0.03); const m = e * 0.83; soup.use(Mat.Cloth, CRIMSON, CRIMSON); soup.quad(m - 0.66, y1, 0, m + 0.66, y1, 0, m + 0.66, y0 + 0.5, 0, m - 0.66, y0 + 0.5, 0); soup.quad(m + 0.66, y1, 0, m - 0.66, y1, 0, m - 0.66, y0 + 0.5, 0, m + 0.66, y0 + 0.5, 0); const a = soup.v(m - 0.66, y0 + 0.5, 0, 0, 0, 1), b = soup.v(m + 0.66, y0 + 0.5, 0, 0, 0, 1), c = soup.v(m, y0, 0, 0, 0, 1); soup.tri(a, c, b); soup.tri(a, b, c); soup.use(Mat.Painted, CRIMSON, THREAD, 2.4); for (const k of [0, Math.PI]) soup.sign(m, (y0 + y1) / 2 + 0.3, k ? -0.03 : 0.03, 0.6, 0.6, S.emblem, k); } }
        else if (banner) { soup.use(Mat.Loose, cloth, cloth); soup.quad(-0.12, h * 0.72, 0, -0.95, h * 0.72, 0, -0.95, h * 0.42, 0, -0.12, h * 0.42, 0); soup.use(Mat.Painted, cloth, CREAM, style === 'iron' ? 2.4 : 1); for (const k of [0, Math.PI]) soup.sign(-0.53, h * 0.57, k ? -0.02 : 0.02, 0.36, 0.36, S.emblem, k); d.metal(); soup.rod(0, h * 0.72, 0, -1, h * 0.72, 0, 0.018); soup.rod(0, h * 0.42, 0, -1, h * 0.42, 0, 0.018); }
        cuts.set(lampId(o, side, li), { v0, v1: soup.points, b0, b1: bag.mark(), tree: null });
        if (hung) {
          const y1 = h * 0.86, zz = w * 2 + 1.6;
          d.metal(DARK);
          const each: [number, number, number][] = [];
          soup.sag(0, y1, 0, 0, y1 + ground(along ? px + zz : px, along ? pz : pz + zz) - by, zz, 0.9, 0.012, hung === 'bulbs' ? 13 : hung === 'flags' ? 15 : 5, (ex, ey, ez) => each.push([ex, ey, ez]));
          each.forEach(([ex, ey, ez], i) => {
            if (hung === 'bulbs') { soup.use(Mat.Lamp, look.temper === 'neon' ? look.neon[i % look.neon.length]! : warm, warm, 7); soup.bulb(ex, ey - 0.1, ez, 0.075); }
            else if (hung === 'flags') { soup.use(Mat.Cloth, look.cloth[i % look.cloth.length]!); const k = soup.v(ex, ey, ez - 0.3, 1, 0, 0), b = soup.v(ex, ey, ez + 0.3, 1, 0, 0), c = soup.v(ex + 0.05, ey - 0.62, ez, 1, 0, 0); soup.tri(k, b, c); }
            else d.lantern(ex, ey - 0.4, ez, 0.3, rng.pick(look.neon));
          });
        }
        // Poor towns run their wires along the street from post to post.
        if (poorly && last) for (const j of [0, 0.35]) { const [lx, lz] = last, dd = Math.hypot(px - lx, pz - lz); d.metal(DARK); soup.sag(0, h - 0.5 - j, 0, (along ? -s : s) * -dd * 1, h - 0.5 - j + ground(lx, lz) - by, 0, 0.5 + j, 0.014); }
        last = [px, pz];
      }
      yield;
    }
    if (o.slab) {
      const { hx, hz, t } = o.slab;
      for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
        at(a * (hx - 0.6), b * (hz - 0.6), 0, t);
        box(0, 0, 0.14, 0.14, 0, 13, Skin.Solid, steel, 8, 0.6);
        box(-a * 0.4, -b * 0.4, 0.5, 0.5, 13, 13.25, Skin.Lamp, [1, 0.9, 0.78], 4, 1, 16);
      }
    }

    // ---- What the plan says
    const plan = streetPlan(o, look, style), port = plan.some((f) => f.k === 'sign') ? L.pad(o.dir[0], o.dir[1], o.dir[2], 6000) : null;
    yield;
    // Which way the port lies, in block metres, for the posts that point there.
    const way: [number, number] | null = port ? [0, 1].map((k) => { const e = k ? ev : eu; return ((port.dir[0] - o.dir[0]) * e[0] + (port.dir[1] - o.dir[1]) * e[1] + (port.dir[2] - o.dir[2]) * e[2]) * L.R; }) as [number, number] : null;
    let n = 0;
    for (const [fi, f] of plan.entries()) {
      const v0 = soup.points, b0 = bag.mark(), t0 = spots.length;
      const flat = f.k === 'pool' || f.k === 'lawn' || f.k === 'mat' || f.k === 'inlay' || f.k === 'x:inlay' || f.k === 'board8' || f.k === 'bed' || f.k === 'stage' || f.k === 'pavilion';
      at(f.x, f.z, f.a, f.y ?? (flat ? top(f) : folk ? Math.max(ground(f.x, f.z), floorAt(o, f.x, f.z)) : undefined));
      d.r = new Rng(f.s);
      if (f.k === 'tree') {
        const kerb = f.t === 0.1, park = o.kind === 'park';
        if (kerb && f.hx < 0.65) box(0, 0, 0.62, 0.62, -0.4, 0.09, Skin.Solid, SOIL);
        tree(f.x, f.z, park ? d.r.range(6, 15) : d.r.range(4.8, 7.6), d.r.chance(park ? 0.35 : 0.12) ? 1 : 0);
      } else if (f.k === 'sign') d.wayfinder(S, f, way);
      else if (f.k === 'pool') d.pool(f);
      else if (f.k === 'lamp') { d.lamp(style, 4.4, false); soup.glow(0, 3.7, 1, warm, 22, 17); }
      else if (!folk || !orphan(o, f)) put(d, f, S);
      cuts.set(thingId(o, fi), { v0, v1: soup.points, b0, b1: bag.mark(), tree: spots.length > t0 ? spots[t0]! : null });
      if ((++n & 15) === 15) yield;
    }
    d.r = rng;
    if (o.kind === 'park') for (let i = 0; i < 80; i++) {
      // Rough grass and wild flowers in drifts, where nobody mows.
      const px = rng.range(o.lot[0] + 3, o.lot[1] - 3), pz = rng.range(o.lot[2] + 3, o.lot[3] - 3), bloom = rng.chance(0.5);
      if (onPath(o, px, pz, 2) || plan.some((f) => f.solid && Math.abs(f.x - px) < f.hx + 2 && Math.abs(f.z - pz) < f.hz + 2)) continue;
      for (let j = 0; j < 8; j++) { const a = j * 2.4, l = 0.32 * j; at(px + Math.cos(a) * l, pz + Math.sin(a) * l, a); d.tuft(0, 0, rng.range(0.3, 0.75), bloom); }
      if ((i & 15) === 15) yield;
    }
    yield;

    // ---- Buildings: shop fronts, doors, balconies, roofs
    const pal = tint;
    for (const v of o.vols) {
      if (v.whole || v.site || v.bare || v.skin >= Skin.Scales || (v.skin !== Skin.Shop && dressed(o))) continue;
      if (v.skin === Skin.Metal || v.skin === Skin.Solid || v.skin === Skin.Crystal || v.skin === Skin.Green || v.skin === Skin.Water || v.skin === Skin.Hedge || v.skin === Skin.Wood || v.skin === Skin.Cloth || v.skin === Skin.Board || v.skin === Skin.Lamp) {
        if (v.skin === Skin.Metal && v.b <= 0 && v.n > 6 && v.hx > 3 && v.t > 5 && v.taper > 0.9) { d.r = new Rng(v.seed ^ 0x7a); tankside(d, v, (t) => { const X = v.x + Math.cos(t) * v.hx, Z = v.z + Math.sin(t) * v.hz; at(X, Z, Math.atan2(-Math.cos(t), Math.sin(t)), ground(X, Z)); }); yield; }
        // Spires have plinths: people still trade at their feet.
        if (!(v.skin === Skin.Solid && v.b <= 0 && v.t < 2 && v.hx > 9 && o.kind === 'built')) continue;
        yield* this.plinth(o, v, d, at, ground);
        continue;
      }
      const c = pal(o, v), r = new Rng(v.seed ^ 0x77), H = v.t - v.b;
      d.r = r;
      if (v.n === 4 && v.taper > 0.96 && v.t < 320) this.roof(o, v, r, d, at, box);
      if (v.n !== 4 || v.taper < 0.98) {
        // Rings round anything that is not a box.
        at(v.x, v.z, 0, 0);
        if (v.n > 4 && H > 12 && v.skin !== Skin.Terrace) for (let h = v.b + 7.8; h < Math.min(v.t, v.b + 90); h += 11.7) box(0, 0, v.hx + 0.35, v.hz + 0.35, h, h + 0.35, Skin.Solid, c, v.n);
        if (v.b <= 0 && v.n > 4 && v.t > 5) this.rotunda(o, v, r, d, at, ground);
        yield;
        continue;
      }
      const g0 = v.b > 0 ? v.b : 0;
      at(v.x, v.z, 0, 0);
      if (v.skin === Skin.Punched && H > 6) {
        box(0, 0, v.hx + 0.42, v.hz + 0.42, v.t - 0.75, v.t - 0.1, Skin.Solid, dim(c, 1.05));
        if (v.b <= 0) box(0, 0, v.hx + 0.22, v.hz + 0.22, 4.35, 4.8, Skin.Solid, c);
      }
      if (v.skin === Skin.Ribbon && H < 60) for (let h = g0 + 3.9; h < v.t; h += 7.8) box(0, 0, v.hx + 0.3, v.hz + 0.3, h - 0.18, h + 0.12, Skin.Solid, c);
      if (v.t > 200 && v.b > 0) continue;
      for (let s = 0; s < 4; s++) {
        const alongZ = s < 2, sg = s & 1 ? 1 : -1, half = alongZ ? v.hz : v.hx, out = alongZ ? v.hx : v.hz, a = alongZ ? Math.atan2(-sg, 0) : Math.atan2(0, sg), px = v.x + (alongZ ? sg * out : 0), pz = v.z + (alongZ ? 0 : sg * out);
        const edge = alongZ ? (sg > 0 ? o.lot[1] - px : px - o.lot[0]) : sg > 0 ? o.lot[3] - pz : pz - o.lot[2], street = edge < 3 || o.kind === 'plaza';
        if (v.b <= 0 && half > 3 && v.t > 4) { yield* this.front(o, v, r, d, at, ground, a, px, pz, half, street); yield; }
        at(px, pz, a, 0);
        if (v.b <= 0 && !street && half > 4 && v.t > 4) { lane(d, v, half, (x) => across(o, px + x * Math.cos(a), pz + x * Math.sin(a), -Math.sin(a), Math.cos(a), 5), style); yield; }
        if (v.b <= 0 && (v.skin === Skin.Punched || v.skin === Skin.Brick) && H > 12 && v.t < 48 && half > 5 && style !== 'clean' && style !== 'crystal' && style !== 'iron' && r.chance(street ? 0.12 : 0.5)) fireEscape(d, r.range(-0.5, 0.5) * half, 5.25, v.t);
        if (street && v.b <= 0 && H > 11 && look.lively > 0.6 && look.temper !== 'old' && look.temper !== 'grand' && r.chance(look.temper === 'neon' ? 0.75 : 0.25)) tallSign(d, this.signs, r.pick([-1, 1]) * (half - 0.7), 5.4, Math.min(3.4, (H - 6.5) / 2));
        if (style === 'iron') { if (!this.prime && v.b <= 8 && H > 14 && r.chance(street ? 0.24 : 0.03)) hangings(d, this.signs, half, g0, Math.min(v.t, 120), r); continue; }
        if (v.skin === Skin.Punched && H > 9 && v.t < 90 && r.chance(0.7)) {
          const bays = Math.max(1, Math.floor(half / 5.2)), lid = Math.min(v.t - 3, g0 + 32), col = dim(c, 0.8);
          for (let h = g0 + 5.3; h < lid; h += 3.65) for (let i = 0; i < bays; i++) {
            if (r.chance(0.45)) continue;
            const p = ((i + 0.5) / bays - 0.5) * 2 * half;
            box(p, 0.6, 1.35, 0.6, h - 0.16, h, Skin.Solid, col);
            soup.use(Mat.Rail, steel, steel, 0.9);
            soup.quad(p - 1.33, h + 0.95, 1.17, p + 1.33, h + 0.95, 1.17, p + 1.33, h, 1.17, p - 1.33, h, 1.17);
            for (const e of [-1.33, 1.33]) soup.quad(p + e, h + 0.95, 0, p + e, h + 0.95, 1.17, p + e, h, 1.17, p + e, h, 0);
            d.metal(steel); soup.rod(p - 1.35, h + 0.97, 1.17, p + 1.35, h + 0.97, 1.17, 0.025, 0.025, 3);
            const life = r.next();
            if (life < 0.35 * look.green + 0.1) d.flowers(p + r.range(-0.6, 0.6), h + 0.75, 1.05, r.range(0.4, 0.7), 0.35, r);
            else if (life > 0.86) d.laundry(p - 1.2, p + 1.2, h + 1.7, 0.95, 4);
            else if (life > 0.8) { soup.use(Mat.Cloth, r.pick(look.cloth), CREAM, 0.4); soup.quad(p - 1.5, h + 2.75, 0.05, p + 1.5, h + 2.75, 0.05, p + 1.5, h + 2.2, 1.3, p - 1.5, h + 2.2, 1.3); }
          }
          yield;
        }
        // Laundry, flags and vines on plain wall.
        if (H > 11 && v.b < 6) {
          const big = Math.floor(half / 11);
          for (let i = 0; i < big; i++) {
            const p = ((i + r.range(0.2, 0.8)) / big - 0.5) * 2 * half, k = r.next(), h0 = Math.max(g0, 0) + 5.4;
            if (k > 0.9 && look.temper !== 'neon' && style !== 'clean') d.laundry(p - 3, p + 3, h0 + r.range(1, 4), 0.7, 9);
            else if (k > 0.78) d.flag(p, h0 + 2.5);
          }
        }
        if (street && v.b <= 0 && H > 10 && r.chance(0.06)) { d.scaffold(half, Math.min(v.t, 17)); yield; }
      }
    }
  }

  /** One thing by itself, standing at nothing, to be knocked about: x along, y up, and the grid's other way round for z. */
  loose(o: Block, f: Fit, lamp: boolean): { soup: Soup; bag: PrismBag } {
    const { faction } = this, style = faction.style, look = this.L.look(o), soup = new Soup(), bag = new PrismBag(true), light = this.kit.uCLight.value.toArray() as Rgb, X = [1, 0, 0], Z = [0, 0, -1], rng = new Rng(hash32(f.s, 7));
    soup.block(0, 0, 0, X, Z, [0, 1, 0]);
    const steel: Rgb = style === 'brass' ? [0.13, 0.085, 0.04] : style === 'organic' ? [0.09, 0.075, 0.05] : style === 'patched' ? [0.12, 0.1, 0.085] : [0.09, 0.095, 0.105], metal: Rgb = style === 'brass' ? [0.42, 0.24, 0.08] : style === 'patched' ? [0.22, 0.17, 0.13] : [0.32, 0.34, 0.36];
    const d = new Draw(new Rng(f.s), look, (lx, lz, hx, hz, b, t, skin, c, n = 4, taper = 1, w = 0) => bag.add(lx, 0, -lz, X, hx, Z, hz, Math.max(b, -0.05), t, n, taper, skin, rng.seed(), c[0], c[1], c[2], skin === Skin.Lamp ? 0.4 : w), soup, steel, metal, lamp ? dim(mixRgb(FIRE, light, 0.3), 0.12) : mixRgb(FIRE, light, 0.3), style, this.prime);
    const folk = folkOf(o);
    if (f.k === 'lamp') post(d, o, style, { ...f, hx: f.t > 8 ? 1 : 0 }, this.signs); else if (f.k === 'sign') d.wayfinder(this.signs, f, null); else put(d, f, folk ? this.signs.of(folk) : this.signs);
    return { soup, bag };
  }

  private *front(o: Block, v: Vol, r: Rng, d: Draw, at: At, ground: Ground, a: number, px: number, pz: number, half: number, street: boolean): Generator<void, void> {
    const look = d.look, n = Math.max(1, Math.round((half * 2) / 7)), w = half / n, ca = Math.cos(a), sa = Math.sin(a), door = r.int(0, n - 1), busy = street ? 0.5 + 0.5 * look.lively : 0.08, long = Math.abs(ca) > 0.5, [x0, x1, z0, z1] = o.lot, lo = long ? x0 : z0, hi = long ? x1 : z1, line = long ? (ca > 0 ? o.cy + 1 : o.cy) : (sa < 0 ? o.cx + 1 : o.cx);
    for (let i = 0; i < n; i++) {
      const p = (2 * i + 1) * w - half, X = px + p * ca, Z = pz + p * sa;
      at(X, Z, a, ground(X, Z));
      if (i === door) { d.entrance(w, street); continue; }
      // Trade gathers at the corners; half way along people have their front doors.
      const u = long ? X : Z, s = Math.min(u - lo, hi - u) / Math.max(1, (hi - lo) / 2);
      if (r.chance(busy * (street ? bustle(s, line % 8 === 0) : 1))) { const sh = d.shop(this.signs, w, v.t, street); if (street) this.fronts.get(o.key)?.push({ x: X, z: Z, a, w, y: ground(X, Z), name: sh.name, trade: sh.trade }); }
      else if (d.style === 'iron') { if (!this.prime && r.chance(street ? 0.07 : 0.02)) bills(d, this.signs, r); else if (street && r.chance(0.6)) quiet(d, w, d.style); }
      else if (street && r.chance(0.75)) quiet(d, w, d.style);
      else if (r.chance(0.18)) d.wallThings(w);
      if ((i & 3) === 3) yield;
    }
  }
  /** Round and many-sided houses keep a few stalls and doors at the quarters. */
  private rotunda(o: Block, v: Vol, r: Rng, d: Draw, at: At, ground: Ground) {
    const n = v.n > 8 ? Math.max(4, Math.round((v.hx + v.hz) / 2.9)) : v.n;
    for (let i = 0; i < n; i++) {
      const t = (i / n) * 6.2832, X = v.x + Math.cos(t) * v.hx, Z = v.z + Math.sin(t) * v.hz, a = Math.atan2(-Math.cos(t) / v.hx, Math.sin(t) / v.hz);
      if (o.vols.some((u) => u !== v && u.b < 3 && Math.abs(X - u.x) < u.hx + 1 && Math.abs(Z - u.z) < u.hz + 1)) continue;
      at(X, Z, a, ground(X, Z));
      if (i % 7 === 0) d.entrance(2.6, true); else if (r.chance(0.35 + 0.5 * d.look.lively)) d.shop(this.signs, 2.6, v.t, false); else if (r.chance(0.6)) d.planter({ hx: 1.4, hz: 0.45 } as Fit);
    }
  }
  /** Low pavilions along the street edge of a spire's plinth. */
  private *plinth(o: Block, v: Vol, d: Draw, at: At, ground: Ground): Generator<void, void> {
    const r = new Rng(v.seed ^ 0x51);
    for (let s = 0; s < 4; s++) {
      const alongZ = s < 2, sg = s & 1 ? 1 : -1, half = alongZ ? v.hz : v.hx, a = alongZ ? Math.atan2(-sg, 0) : Math.atan2(0, sg), n = Math.floor(half / 5);
      for (let i = 0; i < n; i++) {
        const p = ((i + 0.5) / n - 0.5) * 2 * half * 0.92, q = sg * ((alongZ ? v.hx : v.hz) - 2.2), X = v.x + (alongZ ? q : p), Z = v.z + (alongZ ? p : q), k = r.next();
        if (o.vols.some((u) => u !== v && u.b < 3 && u.t > v.t && Math.abs(X - u.x) < u.hx * 0.9 + 2 && Math.abs(Z - u.z) < u.hz * 0.9 + 2)) continue;
        at(X, Z, a, Math.max(v.t, ground(X, Z)));
        if (k < 0.45 * (0.5 + d.look.lively)) d.booth(this.signs); else if (k < 0.62) d.planter({ hx: 1.6, hz: 0.6 } as Fit); else if (k < 0.78) d.bench({ hx: 1.1 } as Fit); else if (k < 0.9) d.statue({ t: r.range(2, 4), s: r.seed() } as Fit);
        yield;
      }
    }
  }

  private roof(o: Block, v: Vol, r: Rng, d: Draw, at: At, box: Box) {
    const clearOf = (px: number, pz: number, w: number, e: number) => !o.vols.some((u) => u !== v && u.b < v.t + 1 && u.t > v.t + 0.5 && Math.abs(px - u.x) < u.hx + w && Math.abs(pz - u.z) < u.hz + e);
    // Ducts, tanks and lift heads.
    const n = clamp(Math.floor((v.hx * v.hz) / 90), 1, 6);
    at(v.x, v.z, 0, v.t);
    for (let i = 0; i < n; i++) {
      const w = r.range(0.7, 2.1), e = r.range(0.7, 1.8), lx = r.range(-1, 1) * Math.max(0, v.hx - w - 1.2), lz = r.range(-1, 1) * Math.max(0, v.hz - e - 1.2), k = r.range(0.16, 0.36);
      if (clearOf(v.x + lx, v.z + lz, w, e)) box(lx, lz, w, e, 0, r.range(0.9, 2.4), r.chance(0.6) ? Skin.Metal : Skin.Solid, [k, k * 0.99, k * 0.97], r.chance(0.8) ? 4 : 8);
    }
    if (r.chance(0.5)) { d.metal(); d.g.rod(v.hx * r.range(-0.7, 0.7), 0, v.hz * r.range(-0.7, 0.7), v.hx * 0.3, r.range(3, 9), 0, 0.05, 0.02, 3); }
    if (v.t > 75 || v.t < 5 || Math.min(v.hx, v.hz) < 4) return;
    rooftop(d, v, d.style, clearOf, (x, z, a) => at(x, z, a, v.t));
    if (Math.min(v.hx, v.hz) < 5) return;
    // Which street this roof looks down on.
    const [x0, x1, z0, z1] = o.lot, gaps = [v.x - v.hx - x0, x1 - v.x - v.hx, v.z - v.hz - z0, z1 - v.z - v.hz], s = gaps.indexOf(Math.min(...gaps)), alongZ = s < 2, sg = s & 1 ? 1 : -1, out = alongZ ? v.hx : v.hz, half = alongZ ? v.hz : v.hx, a = alongZ ? Math.atan2(-sg, 0) : Math.atan2(0, sg);
    const spot = (p: number, back: number): [number, number] => alongZ ? [v.x + sg * (out - back), v.z + p] : [v.x + p, v.z + sg * (out - back)];
    const k = r.next(), p = r.range(-0.4, 0.4) * half;
    if (k > 0.72) { const [tx, tz] = spot(p, 3); if (clearOf(tx, tz, 2.4, 2.4)) { at(tx, tz, a, v.t); d.tower(); } }
    else if (k > 0.45 && v.t < 50) {
      // Somebody's roof garden.
      at(...spot(0, 0), a, v.t);
      d.g.use(Mat.Rail, d.steel, d.steel, 1.2); d.g.quad(-half + 0.5, 1.05, -0.5, half - 0.5, 1.05, -0.5, half - 0.5, 0, -0.5, -half + 0.5, 0, -0.5);
      for (let i = 0; i < Math.min(6, half / 2.5); i++) { const q = r.range(-0.85, 0.85) * half, [tx, tz] = spot(q, r.range(1.6, 4)); if (!clearOf(tx, tz, 1.4, 1.4)) continue; at(tx, tz, r.range(0, 3), v.t); if (r.chance(0.5)) d.planter({ hx: 1.2, hz: 0.45 } as Fit); else d.table({} as Fit); }
      const [sx, sz] = spot(0, 2.6);
      if (r.chance(0.6)) { at(sx, sz, a, v.t); d.string({ hx: half * 0.85, t: 2.9 } as Fit); }
    }
  }
}
/** Down the front of a house that looks on a street: cloth between the windows, or a screen where there is wall enough. */
function hangings(d: Draw, S: CitySigns, half: number, foot: number, top: number, r: Rng) {
  const k = r.next(), H = top - foot; if (half < 2.6) return; // One front in a few, and then properly.
  if (k < 0.16 && H > 20 && half > 6) { const h = Math.min(H * 0.5, half * 1.7, 22); screen(d, S, 0, Math.max(foot + 7, top - h - 3), h, r.int(0, 4)); if (half > 11) for (const e of [-1, 1]) drape(d, S, e * (half - 1.8), top - 1.6, foot + 6, 1.1); return; }
  if (k > 0.88) return;
  const n = half > 9 ? (half > 20 && k > 0.6 ? 5 : 3) : 1, w = Math.min(half / n * 0.36, H > 40 ? 2.8 : 1.5), a = top - 1.6, b = Math.max(foot + 5.6, a - Math.max(H * 0.72, w * 5));
  for (let i = 0; i < n; i++) if (n < 3 || i % 2 === 0) drape(d, S, ((i + 0.5) / n - 0.5) * 2 * half, a, b, w);
}
type At = (px: number, pz: number, a: number, base?: number) => void;
type Ground = (px: number, pz: number) => number;
type Box = (lx: number, lz: number, hx: number, hz: number, b: number, t: number, skin: SkinId, c: Rgb, n?: number, taper?: number, w?: number) => void;

/** Draws one thing at a time in whatever frame has been set. Every method named after a kind of fitting draws that kind. */
export class Draw {
  constructor(public r: Rng, readonly look: CityLook, readonly box: Box, readonly g: Soup, readonly steel: Rgb, readonly brass: Rgb, readonly warm: Rgb, readonly style: HullStyle = 'brass', /** No statues of him of its own. */ private plain_ = false) {}
  /** On Venar Prime, where nothing of the town's own is in his colours. */ prime = false;
  metal(c: Rgb = this.steel) { this.g.use(Mat.Metal, c); }
  plain(c: Rgb) { this.g.use(Mat.Plain, c); }
  cloth() { return this.r.pick(this.look.cloth); }
  neon() { return this.r.pick(this.look.neon); }

  lamp(style: string, h: number, wide: boolean) {
    const { g, box, steel, warm } = this;
    if (style === 'brass') {
      // Cast posts with a lantern, two on the wide streets.
      box(0, 0, 0.11, 0.11, -0.4, 0.5, Skin.Solid, steel, 8, 0.5);
      this.metal(); g.rod(0, 0.5, 0, 0, h - 0.6, 0, 0.042, 0.028, 6);
      for (const s of wide ? [-1, 1] : [1]) {
        g.bend([[0, h - 0.8, 0], [0, h - 0.35, s * 0.35], [0, h - 0.3, s * 0.8], [0, h - 0.42, s * 1.05]], 0.02, 0.02, 3);
        g.use(Mat.Lamp, warm, warm, 9); g.turned(0, h - 1.02, s * 1.05, [[0.09, 0], [0.17, 0.45], [0, 0.46]], 6);
        this.metal(); g.turned(0, h - 0.57, s * 1.05, [[0.24, 0], [0.09, 0.14], [0.03, 0.24]], 6);
      }
    } else if (style === 'clean') {
      box(0, 0, 0.09, 0.09, -0.4, 0.35, Skin.Solid, steel); this.metal([0.2, 0.21, 0.22]);
      g.bend([[0, 0, 0], [0, h - 0.7, 0], [0, h - 0.2, 0.25], [0, h, 0.8], [0, h, 1.7]], 0.055, 0.03, 5);
      box(0, 1.35, 0.11, 0.5, h - 0.1, h - 0.03, Skin.Solid, steel); box(0, 1.35, 0.075, 0.44, h - 0.13, h - 0.1, Skin.Lamp, warm, 4, 1, 11);
    } else if (style === 'patched') {
      this.metal(); g.rod(0, -0.3, 0, 0.05, h + 0.4, 0, 0.075, 0.05, 5); g.rod(0, h - 0.9, 0, 0, h - 0.25, 1.1, 0.03); g.rod(-0.7, h - 0.5, 0, 0.7, h - 0.5, 0, 0.035);
      box(0, 0.02, 0.14, 0.1, 1.3, 1.85, Skin.Metal, this.brass);
      g.turned(0, h - 0.42, 1.1, [[0.3, 0], [0.16, 0.16], [0.05, 0.2]], 7); g.use(Mat.Lamp, warm, warm, 9); g.egg(0, h - 0.46, 1.1, 0.11, 0.14, 0.11, 5, 3);
    } else if (style === 'crystal') {
      box(0, 0, 0.15, 0.15, -0.4, 0.25, Skin.Solid, steel, 6); this.metal([0.12, 0.11, 0.17]); g.rod(0, 0, 0, 0, h * 0.62, 0, 0.05, 0.03, 3);
      const c = mixRgb(warm, this.look.neon[0]!, 0.35); g.use(Mat.Lamp, c, c, 5);
      g.turned(0, h * 0.62, 0, [[0.015, 0], [0.13, h * 0.13], [0, h * 0.36]], 4); g.turned(0.17, h * 0.6, 0.06, [[0.01, 0], [0.06, 0.4], [0, 1.2]], 3);
    } else {
      this.plain([0.13, 0.1, 0.06]);
      g.bend([[0, -0.3, 0], [0.04, h * 0.45, -0.15], [0, h * 0.8, 0.05], [0, h * 0.95, 0.5], [0, h * 0.93, 1.05], [0, h * 0.86, 1.25]], 0.085, 0.025, 5);
      g.use(Mat.Lamp, warm, warm, 7); g.egg(0, h * 0.86 - 0.3, 1.25, 0.17, 0.3, 0.17, 6, 4); g.use(Mat.Leaf, LEAF); g.turned(0, h * 0.86 - 0.12, 1.25, [[0.3, 0], [0.14, 0.17], [0, 0.2]], 6);
    }
  }
  lantern(x: number, y: number, z: number, r: number, c: Rgb) { const { g } = this; g.use(Mat.Lamp, c, c, 3.2); g.egg(x, y, z, r, r * 1.05, r, 6, 3); this.metal(DARK); g.rod(x, y + r, z, x, y + r + 0.12, z, r * 0.3, r * 0.3, 4); }
  flowers(x: number, y: number, z: number, w: number, h: number, r = this.r) { this.g.use(Mat.Flower, dim(LEAF, r.range(0.8, 1.3)), r.pick(FLOWERS)); this.g.egg(x, y, z, w, h, Math.min(w, 0.35), 6, 3); }
  tuft(x: number, z: number, h: number, bloom: boolean) {
    const { g, r } = this, c: Rgb = dim(GRASS, r.range(0.8, 1.5));
    if (bloom) g.use(Mat.Flower, c, r.pick(FLOWERS)); else this.plain(c);
    for (let i = 0; i < 6; i++) { const a = i * 1.05 + r.next(), s = r.range(0.1, 0.3), l = r.range(0.7, 1) * h, cx = x + Math.cos(a) * s * 0.4, cz = z + Math.sin(a) * s * 0.4, p = g.v(cx - Math.sin(a) * 0.04, 0, cz + Math.cos(a) * 0.04, 0, 1, 0.3), q = g.v(cx + Math.sin(a) * 0.04, 0, cz - Math.cos(a) * 0.04, 0, 1, 0.3), t = g.v(x + Math.cos(a) * (s + l * 0.45), l, z + Math.sin(a) * (s + l * 0.45), 0, 1, 0); g.tri(p, q, t); }
  }
  bush(f: Fit) { const { g, r } = this, h = f.t; g.use(r.chance(0.3) ? Mat.Flower : Mat.Leaf, dim(LEAF, r.range(0.7, 1.4)), r.pick(FLOWERS)); g.egg(0, h * 0.42, 0, h * 0.62, h * 0.55, h * 0.56, 7, 4); g.egg(h * 0.4, h * 0.3, h * 0.15, h * 0.4, h * 0.36, h * 0.42, 6, 3); }

  // ---- Shops

  shop(S: CitySigns, w: number, top: number, street: boolean) {
    const { g, r, box, look, warm } = this, shop = let_(r, S, look), neon = look.temper === 'neon' || r.chance(0.2 * look.lively), lit = neon || r.chance(0.45), hw = Math.min(w * 0.86, 2.9), hh = hw / 8, y = 3.42;
    const c = this.cloth(), paint = r.chance(0.6) ? dim(c, 0.55) : r.pick([[0.03, 0.05, 0.045], [0.04, 0.035, 0.05], [0.07, 0.02, 0.018], [0.5, 0.46, 0.38]] as Rgb[]), pale = paint[0] + paint[1] + paint[2] > 0.9, ink: Rgb = pale ? [0.06, 0.05, 0.045] : r.chance(0.35) ? [0.75, 0.5, 0.16] : CREAM;
    if (top > 4) {
      box(0, 0.09, hw + 0.08, 0.09, y - hh - 0.06, y + hh + 0.06, Skin.Solid, neon ? DARK : dim(paint, 0.8));
      if (neon) g.use(Mat.Neon, DARK, this.neon(), 4.5); else if (lit) g.use(Mat.Lightbox, mixRgb(paint, [1, 0.9, 0.7], pale ? 0.6 : 0.1), pale ? ink : mixRgb(ink, [1, 0.95, 0.8], 0.5), 2.4); else g.use(Mat.Painted, paint, ink);
      g.sign(0, y, 0.2, hw, hh, shop.cell);
      if (!lit && !neon) for (const e of [-0.6, 0, 0.6]) { this.metal(); g.bend([[e * hw, y + hh + 0.05, 0.05], [e * hw, y + hh + 0.24, 0.3], [e * hw, y + hh + 0.16, 0.5]], 0.014, 0.014, 3); g.use(Mat.Lamp, warm, warm, 6); g.bulb(e * hw, y + hh + 0.12, 0.5, 0.06); }
    }
    const kind = r.weighted([['slope', 5], ['barrel', 2], ['flat', neon ? 3 : 1.2], ['round', 1.2], ['none', 2]] as const), ay = y - hh - 0.12, deep = street ? 1.35 : 1.1, aw = Math.min(w * 0.92, 3.1), stripe = r.range(0.22, 0.45), two = r.chance(0.65) ? CREAM : dim(c, 0.55);
    if (kind === 'slope' || kind === 'barrel') {
      g.use(Mat.Cloth, c, two, stripe);
      const seg = kind === 'slope' ? 1 : 4, P = (t: number): [number, number] => kind === 'slope' ? [ay - 0.55 * t, 0.06 + deep * t] : [ay - 0.62 + 0.62 * Math.cos(t * 1.5708), 0.06 + deep * Math.sin(t * 1.5708)];
      for (let i = 0; i < seg; i++) { const [y0, z0] = P(i / seg), [y1, z1] = P((i + 1) / seg); g.quad(-aw, y0, z0, aw, y0, z0, aw, y1, z1, -aw, y1, z1); }
      const [ye, ze] = P(1); g.quad(-aw, ye, ze, aw, ye, ze, aw, ye - 0.2, ze + 0.01, -aw, ye - 0.2, ze + 0.01);
      for (const s of [-1, 1]) { const a = g.v(s * aw, ay, 0.06, s, 0, 0), b = g.v(s * aw, ye, ze, s, 0, 0), e = g.v(s * aw, ye, 0.06, s, 0, 0); g.tri(a, b, e); }
      this.metal(); g.rod(-aw, ye, ze - 0.04, aw, ye, ze - 0.04, 0.016, 0.016, 3);
    } else if (kind === 'flat') { box(0, deep * 0.45, aw, deep * 0.45, ay - 0.12, ay, Skin.Metal, dim(c, 0.6)); g.use(Mat.Lamp, neon ? this.neon() : warm, warm, neon ? 5 : 3); g.quad(-aw, ay - 0.05, deep * 0.9 + 0.02, aw, ay - 0.05, deep * 0.9 + 0.02, aw, ay - 0.09, deep * 0.9 + 0.02, -aw, ay - 0.09, deep * 0.9 + 0.02); }
    else if (kind === 'round') for (const e of [-0.5, 0.5]) { g.use(Mat.Cloth, c, two, stripe); const n = 6; for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI, b = ((i + 1) / n) * Math.PI, q = 0.95, u = (i % 2 ? 0.5 : 1.5) * stripe / 64, t = g.v(e * aw, ay, 0.05, 0, 1, 0.3, u, 0), k = g.v(e * aw + Math.cos(a) * q, ay - 0.6, 0.05 + Math.sin(a) * q, Math.cos(a), 1, Math.sin(a), u, 0), m = g.v(e * aw + Math.cos(b) * q, ay - 0.6, 0.05 + Math.sin(b) * q, Math.cos(b), 1, Math.sin(b), u, 0); g.tri(t, k, m); } }
    g.spill(0, 0.1, w * 1.05, 4.4, neon ? mixRgb(warm, this.neon(), 0.35) : warm, 0.11);
    if (!street) return shop;
    if (r.chance(0.55)) hangingSign(this, S, r.pick([-1, 1]) * w * 0.94, shop.trade, neon);
    // What the shopkeeper has put out by the door.
    for (const e of [-1, 1]) if (r.chance(0.45)) {
      const lx = e * w * 0.7, k = r.next();
      if (k < 0.35) { box(lx, 0.3, 0.55, 0.24, 0, 0.55, Skin.Wood, WOOD); this.goods(lx, 0.6, 0.3, 0.5, 0.2, 5); }
      else if (k < 0.65) { box(lx, 0.28, 0.22, 0.22, 0, 0.42, Skin.Solid, r.pick(look.cloth), 8, 1.2); this.flowers(lx, 0.72, 0.28, 0.32, 0.4, r); }
      else { this.plain(WOOD); for (const q of [-0.3, 0.3]) g.rod(lx + q, 0, 0.3, lx + q, 0.45, 0.3, 0.02, 0.02, 3); box(lx, 0.3, 0.42, 0.18, 0.42, 0.47, Skin.Wood, WOOD); }
    }
    return shop;
  }
  goods(x: number, y: number, z: number, w: number, d: number, n: number) { const { g, r } = this; for (let i = 0; i < n; i++) { this.plain(dim(r.pick(GOODS), r.range(0.8, 1.2))); g.bulb(x + ((i + 0.5) / n - 0.5) * 2 * w, y, z + r.range(-1, 1) * d, r.range(0.09, 0.14)); } }
  entrance(w: number, street: boolean) {
    const { g, r, box, warm } = this, c = this.cloth(), k = r.next(), q = Math.min(1.5, w * 0.5);
    box(0, 0.2, q + 0.25, 0.3, -0.4, 0.14, Skin.Solid, STONE); 
    box(0, 0.05, q, 0.06, 0.1, 2.75, Skin.Solid, dim(c, 0.3));
    if (!street) { box(0, 0.1, q * 0.8, 0.06, 0.2, 2.45, Skin.Wood, dim(mixRgb(WOOD, c, 0.4), 0.8)); box(0, 0.35, q + 0.2, 0.35, 2.85, 2.95, Skin.Solid, STONE); g.use(Mat.Lamp, warm, warm, 5); g.bulb(q + 0.3, 2.3, 0.15, 0.09); return; }
    for (const s of [-1, 1]) { box(s * q * 0.5, 0.09, q * 0.42, 0.05, 0.2, 2.45, Skin.Wood, dim(mixRgb(WOOD, c, 0.6), 1.1)); this.metal(this.brass); g.rod(s * 0.12, 0.95, 0.17, s * 0.12, 1.45, 0.17, 0.018, 0.018, 3); box(s * (q + 0.14), 0.1, 0.14, 0.14, -0.2, 3.1, Skin.Solid, STONE); }
    g.use(Mat.Lamp, warm, warm, 0.8); for (const e of [-1, 1]) g.quad(e * q * 0.5 - q * 0.26, 2.25, 0.15, e * q * 0.5 + q * 0.26, 2.25, 0.15, e * q * 0.5 + q * 0.26, 1.35, 0.15, e * q * 0.5 - q * 0.26, 1.35, 0.15);
    g.use(Mat.Lamp, warm, warm, 1.6); g.quad(-q, 2.75, 0.13, q, 2.75, 0.13, q, 2.5, 0.13, -q, 2.5, 0.13);
    if (k < 0.35) { box(0, 0.65, q + 0.4, 0.65, 3.1, 3.28, Skin.Solid, STONE); g.use(Mat.Lamp, warm, warm, 3); g.quad(-0.5, 3.08, 0.4, 0.5, 3.08, 0.4, 0.5, 3.08, 0.8, -0.5, 3.08, 0.8); }
    else if (k < 0.65 && street) { g.use(Mat.Cloth, c, c); const n = 5; for (let i = 0; i < n; i++) { const P = (t: number) => [Math.cos(t * Math.PI) * -(q + 0.2), 2.75 + Math.sin(t * Math.PI) * 0.6] as const, [ax, ay] = P(i / n), [bx, by] = P((i + 1) / n); g.quad(ax, ay, 0, bx, by, 0, bx, by, 1.5, ax, ay, 1.5); } this.metal(this.brass); }
    else { box(0, 0.35, q + 0.35, 0.35, 3.1, 3.2, Skin.Metal, dim(this.brass, 0.7)); }
    if (r.chance(0.7)) for (const s of [-1, 1]) { const lx = s * (q + 0.6); if (r.chance(0.6)) { box(lx, 0.32, 0.26, 0.26, 0, 0.5, Skin.Solid, dim(c, 0.4), 8, 1.2); this.g.use(Mat.Leaf, LEAF); g.turned(lx, 0.45, 0.32, [[0.06, 0], [0.3, 0.3], [0.22, 0.9], [0, 1.5]], 6); } else { this.metal(this.brass); g.rod(lx, 2.2, 0, lx, 2.35, 0.2, 0.02); g.use(Mat.Lamp, warm, warm, 5); g.egg(lx, 2.45, 0.2, 0.1, 0.15, 0.1, 5, 3); } }
  }
  wallThings(w: number) {
    const { g, r, box } = this, k = r.next();
    if (k < 0.4) { box(0, 0.22, 0.5, 0.2, 1.9, 2.7, Skin.Metal, [0.3, 0.3, 0.29]); this.metal(); g.rod(0.7, 0, 0.08, 0.7, 4.2, 0.08, 0.05); }
    else { this.g.use(Mat.Leaf, dim(LEAF, r.range(0.8, 1.3))); for (let i = 0; i < 4; i++) g.egg(r.range(-0.7, 0.7) * w, r.range(0.4, 3.4), 0.05, r.range(0.6, 1.4), r.range(0.6, 1.2), 0.2, 6, 3); }
  }
  /** A free-standing shop for people whose houses have no fronts. */
  booth(S: CitySigns) {
    this.g.glow(0, 2.2, 2, this.warm, 10, 9);
    const { g, r, box, warm } = this, c = this.cloth(), shop = r.pick(S.shops), n = this.neon();
    box(0, 0, 2.2, 1.3, -0.4, 2.7, Skin.Solid, dim(c, 0.35)); box(0, 0.1, 2.5, 1.7, 2.7, 2.85, Skin.Metal, this.steel);
    g.use(Mat.Lamp, warm, warm, 0.55); g.quad(-1.9, 2.25, 1.33, 1.9, 2.25, 1.33, 1.9, 1.05, 1.33, -1.9, 1.05, 1.33); for (const y of [1.45, 1.85]) { this.plain(DARK); g.quad(-1.9, y, 1.35, 1.9, y, 1.35, 1.9, y - 0.05, 1.35, -1.9, y - 0.05, 1.35); this.goods(0, y + 0.1, 1.38, 1.8, 0.01, 9); }
    box(0, 1.5, 2, 0.25, 0.9, 1, Skin.Wood, WOOD); this.goods(0, 1.1, 1.5, 1.7, 0.1, 9);
    g.use(Mat.Neon, DARK, n, 4); g.sign(0, 3.2, 1.6, 2.2, 0.275, shop.cell);
    g.use(Mat.Lamp, n, n, 5); g.rod(-2.45, 2.78, 1.82, 2.45, 2.78, 1.82, 0.03, 0.03, 3);
  }
  laundry(x0: number, x1: number, y: number, z: number, n: number) {
    const { g, r } = this; this.metal(DARK);
    const hang: [number, number][] = [];
    g.sag(x0, y, z, x1, y, z, 0.18, 0.008, n, (x, h) => hang.push([x, h]));
    for (const [x, h] of hang) { if (r.chance(0.2)) continue; const w = r.range(0.14, 0.3), l = r.range(0.4, 1), c = r.chance(0.5) ? CREAM : r.pick(GOODS); g.use(Mat.Loose, c, r.chance(0.3) ? this.cloth() : c, 0.12); g.quad(x - w, h, z, x + w, h, z, x + w * 0.95, h - l, z + r.range(-0.12, 0.12), x - w * 0.95, h - l, z + r.range(-0.12, 0.12)); }
  }
  flag(x = 0, y = 0) {
    const { g } = this, up = typeof x !== 'number', c = this.cloth(), e = this.cloth();
    if (up) { this.metal([0.4, 0.4, 0.38]); g.rod(0, -0.2, 0, 0, 7, 0, 0.05, 0.03, 5); g.use(Mat.Loose, c, e, 0.55); g.quad(0.05, 6.8, 0, 0.05, 4, 0, 0.75, 3.9, 0.18, 0.8, 6.75, 0.12); return; }
    this.metal(); g.rod(x, y, 0, x, y + 1.6, 1.7, 0.03, 0.02, 4); g.use(Mat.Loose, c, e, 0.4); g.quad(x, y + 0.3, 0.3, x, y - 1.3, 0.35, x + 0.1, y - 0.1, 1.68, x, y + 1.55, 1.65);
  }
  scaffold(half: number, h: number) {
    const { g, box, r } = this, w = Math.min(half - 0.5, 9), n = Math.round(w / 1.4), c = r.pick([[0.55, 0.3, 0.06], [0.25, 0.27, 0.28]] as Rgb[]);
    this.metal(c);
    for (let i = 0; i <= n; i++) for (const q of [0.15, 1.25]) g.rod(-w + (i * 2 * w) / n, 2.4 * (q > 1 ? 0 : 0), q, -w + (i * 2 * w) / n, h, q, 0.03, 0.03, 3);
    for (let y = 2.8; y < h; y += 2.1) { box(0, 0.7, w, 0.55, y, y + 0.06, Skin.Wood, WOOD); this.metal(c); g.rod(-w, y + 1, 1.25, w, y + 1, 1.25, 0.025, 0.025, 3); }
    g.use(Mat.Rail, [0.08, 0.2, 0.14], DARK, 0.3); g.quad(-w, h, 1.3, w, h, 1.3, w, h * 0.55, 1.3, -w, h * 0.55, 1.3);
  }
  /** Water tank on legs. */
  tower() {
    const { g, r, box } = this, w = r.range(1.3, 1.9), h = r.range(2.2, 3.2), c = r.chance(0.6) ? WOOD : [0.2, 0.2, 0.2] as Rgb;
    this.metal(); for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) { g.rod(a * w * 0.75, 0, b * w * 0.75, a * w * 0.7, h, b * w * 0.7, 0.07); g.rod(a * w * 0.75, 0.2, b * w * 0.75, -b * w * 0.7, h - 0.2, a * w * 0.7, 0.03, 0.03, 3); }
    box(0, 0, w * 1.05, w * 1.05, h, h + 0.15, Skin.Solid, this.steel); box(0, 0, w, w, h + 0.15, h + 0.15 + w * 1.9, Skin.Wood, c, 20, 0.96);
    this.metal([0.14, 0.13, 0.12]); g.turned(0, h + 0.1 + w * 1.9, 0, [[w * 1.1, 0], [0.1, w * 0.7], [0, w * 0.75]], 10);
  }

  // ---- Kerbside

  bench(f: Partial<Fit>) {
    const { g, box } = this, w = f.hx ?? 1;
    box(0, 0, w, 0.24, 0.4, 0.46, Skin.Wood, WOOD); this.metal();
    for (const s of [-0.8, 0.8]) { g.rod(s * w, 0, 0.18, s * w, 0.42, 0.18, 0.025); g.bend([[s * w, 0, -0.2], [s * w, 0.45, -0.2], [s * w, 0.9, -0.32]], 0.025); }
    this.plain(WOOD); g.quad(-w, 0.92, -0.33, w, 0.92, -0.33, w, 0.72, -0.27, -w, 0.72, -0.27); g.quad(-w, 0.66, -0.26, w, 0.66, -0.26, w, 0.52, -0.21, -w, 0.52, -0.21);
  }
  bin() { this.box(0, 0, 0.26, 0.26, -0.1, 0.85, Skin.Solid, dim(this.steel, 1.3), 8, 1.08); this.metal(); this.g.turned(0, 0.98, 0, [[0.33, 0], [0.2, 0.12], [0, 0.15]], 7); this.g.rod(0.24, 0.8, 0, 0.24, 1, 0, 0.02, 0.02, 3); this.g.rod(-0.24, 0.8, 0, -0.24, 1, 0, 0.02, 0.02, 3); }
  planter(f: Partial<Fit>) {
    const { g, r, box } = this, w = f.hx ?? 1, d = f.hz ?? 0.45, c = r.pick([WOOD, STONE, dim(this.cloth(), 0.4)]);
    box(0, 0, w, d, -0.2, 0.55, c === WOOD ? Skin.Wood : Skin.Solid, c, 4, 1.03); box(0, 0, w * 0.93, d * 0.86, 0.5, 0.56, Skin.Solid, SOIL);
    const n = Math.round(w * 1.7);
    for (let i = 0; i < n; i++) { const x = ((i + 0.5) / n - 0.5) * 1.8 * w; if (r.chance(0.55)) this.flowers(x, 0.72, 0, r.range(0.35, 0.5), r.range(0.24, 0.4)); else { g.use(Mat.Leaf, dim(LEAF, r.range(0.8, 1.3))); g.turned(x, 0.5, 0, [[0.05, 0], [0.32, 0.25], [0.24, 0.7], [0, r.range(0.9, 1.5)]], 6); } }
  }
  /** A rim and two spokes, flat: turned 0 it rolls along z, a quarter turn along x. */
  wheel(x: number, y: number, z: number, R: number, a: number) {
    const { g } = this, c = Math.cos(a), s = Math.sin(a), n = 7, P = (i: number, k: number) => { const t = (i / n) * 6.2832; return g.v(x + Math.cos(t) * k * s, y + Math.sin(t) * k, z + Math.cos(t) * k * c, c, 0, s); };
    this.metal(DARK);
    for (let i = 0; i < n; i++) { const p = P(i, R), q = P(i + 1, R), u = P(i + 1, R * 0.8), v = P(i, R * 0.8); g.tri(p, q, u); g.tri(p, u, v); }
    this.metal(); for (const t of [0, 3, 6]) { const p = P(t, R * 0.8), q = P(t + 4.4, R * 0.8), u = P(t + 4.6, R * 0.8); g.tri(p, q, u); }
  }
  bikes() {
    const { g, r } = this;
    for (let i = 0; i < 4; i++) {
      const x = -1.5 + i; this.metal([0.3, 0.3, 0.3]); g.bend([[x, 0, 0.35], [x, 0.75, 0.3], [x, 0.75, -0.3], [x, 0, -0.35]], 0.022, 0.022, 3);
      if (r.chance(0.28)) continue;
      const c = r.pick(this.look.cloth), b = x + 0.22;
      // Two wheels, a stem, a deck: enough to know it by.
      for (const z of [-0.5, 0.5]) this.wheel(b, 0.31, z, 0.3, 0);
      this.plain(c); g.rod(b, 0.3, 0.5, b, 1, 0.38, 0.025, 0.025, 3); g.rod(b, 0.34, -0.1, b, 0.75, 0.42, 0.03, 0.03, 3); g.rod(b, 0.34, -0.1, b, 0.3, -0.5, 0.025, 0.025, 3); g.rod(b, 0.34, -0.1, b, 0.82, -0.22, 0.02, 0.02, 3); g.rod(b - 0.25, 1, 0.36, b + 0.25, 1, 0.36, 0.018, 0.018, 3); this.plain(DARK); g.quad(b - 0.08, 0.86, -0.38, b + 0.08, 0.86, -0.38, b + 0.05, 0.88, -0.1, b - 0.05, 0.88, -0.1);
    }
  }
  post() { const c = this.cloth(); this.box(0, 0, 0.25, 0.25, -0.1, 1.15, Skin.Solid, dim(c, 0.6), 8); this.plain(dim(c, 0.7)); this.g.turned(0, 1.15, 0, [[0.32, 0], [0.3, 0.08], [0.16, 0.24], [0, 0.28]], 8); this.plain(DARK); this.g.quad(-0.15, 1.02, 0.255, 0.15, 1.02, 0.255, 0.15, 0.97, 0.255, -0.15, 0.97, 0.255); }
  hydrant() { const { g } = this; this.plain(dim(this.cloth(), 0.8)); g.turned(0, 0, 0, [[0.17, 0], [0.17, 0.06], [0.11, 0.08], [0.11, 0.5], [0.15, 0.52], [0.13, 0.62], [0, 0.74]], 8); g.rod(-0.2, 0.42, 0, 0.2, 0.42, 0, 0.055, 0.055, 5); }
  cabinet() { const { r } = this, c: Rgb = r.chance(0.5) ? [0.12, 0.16, 0.13] : [0.2, 0.2, 0.19]; this.box(0, 0, 0.62, 0.24, -0.1, 1.35, Skin.Metal, c); }
  vent() { this.metal([0.08, 0.08, 0.08]); this.g.quad(-1, 0.03, -0.35, 1, 0.03, -0.35, 1, 0.03, 0.35, -1, 0.03, 0.35); this.g.use(Mat.Rail, [0.2, 0.2, 0.2], DARK, 0.6); this.g.quad(-1, 0.05, -0.35, 1, 0.05, -0.35, 1, 0.05, 0.35, -1, 0.05, 0.35); if (this.r.chance(0.5)) { this.plain([0.55, 0.22, 0.04]); this.g.turned(0.4, 0, 0, [[0.42, 0], [0.34, 0.9], [0.26, 1.9]], 9); this.plain(CREAM); this.g.turned(0.4, 0.9, 0, [[0.348, 0], [0.31, 0.45]], 9); } }
  charger() { this.box(0, 0, 0.16, 0.12, -0.1, 1.5, Skin.Solid, [0.45, 0.46, 0.46]); const c = this.neon(); this.g.use(Mat.Lamp, c, c, 3); this.g.quad(-0.1, 1.4, 0.13, 0.1, 1.4, 0.13, 0.1, 1.15, 0.13, -0.1, 1.15, 0.13); this.plain(DARK); this.g.bend([[0.15, 1, 0], [0.32, 0.45, 0.1], [0.24, 0.3, 0.12], [0.18, 0.7, 0.1]], 0.02, 0.02, 3); }
  kiosk(_f: Fit, S: CitySigns) {
    this.g.glow(0, 1.9, 1.3, this.warm, 9, 8);
    const { g, box, r, warm } = this, c = this.cloth(), shop = r.pick(S.shops), dark = dim(c, 0.3);
    box(0, -0.1, 1.55, 0.85, -0.3, 0.98, Skin.Solid, dark); box(0, -0.85, 1.55, 0.1, 0.98, 2.4, Skin.Solid, dark); for (const s of [-1, 1]) box(s * 1.45, -0.1, 0.1, 0.85, 0.98, 2.4, Skin.Solid, dark);
    g.use(Mat.Lamp, warm, warm, 1.3); g.quad(-1.35, 2.38, -0.7, 1.35, 2.38, -0.7, 1.35, 1, -0.72, -1.35, 1, -0.72); for (const y of [1.35, 1.75]) { this.goods(0, y + 0.12, -0.6, 1.2, 0.04, 8); box(0, -0.6, 1.35, 0.12, y - 0.03, y, Skin.Wood, WOOD); }
    box(0, 0.75, 1.6, 0.22, 0.98, 1.04, Skin.Wood, WOOD); this.goods(-0.4, 1.14, 0.75, 0.9, 0.08, 6);
    box(0, 0, 1.75, 1.1, 2.4, 2.95, Skin.Solid, c); g.use(Mat.Lightbox, dim(c, 0.6), CREAM, 2); for (const s of [0, Math.PI]) g.sign(0, 2.68, s ? -1.12 : 1.12, 1.6, 0.2, shop.cell, s);
    g.use(Mat.Cloth, c, CREAM, 0.3); g.quad(-1.7, 2.45, 1.1, 1.7, 2.45, 1.1, 1.7, 2.12, 1.75, -1.7, 2.12, 1.75);
    this.metal(dim(this.brass, 0.7)); g.turned(0, 2.95, 0, [[1.5, 0], [0.9, 0.4], [0.25, 0.6], [0, 0.95]], 8, 1, 0.65);
  }
  shelter(_f: Fit, S: CitySigns) {
    this.g.glow(0, 2.3, 0, this.warm, 9, 8, 0);
    const { g, box } = this;
    for (const s of [-2.3, 0, 2.3]) box(s, -0.6, 0.05, 0.05, -0.1, 2.5, Skin.Metal, this.steel); 
    g.use(Mat.Rail, dim(this.steel, 1.5), DARK, 0.7); g.quad(-2.3, 2.2, -0.6, 1.2, 2.2, -0.6, 1.2, 0.5, -0.6, -2.3, 0.5, -0.6);
    box(0, 0, 2.6, 0.78, 2.5, 2.62, Skin.Metal, this.steel); g.use(Mat.Lamp, [1, 0.95, 0.85], this.warm, 4); g.quad(-2.2, 2.48, -0.1, 2.2, 2.48, -0.1, 2.2, 2.48, 0.05, -2.2, 2.48, 0.05);
    box(-0.5, -0.35, 1.5, 0.2, 0.42, 0.48, Skin.Wood, WOOD); box(1.85, -0.2, 0.09, 0.5, 0.3, 2.3, Skin.Solid, this.steel);
    g.use(Mat.Lightbox, [0.02, 0.06, 0.12], CREAM, 2); g.sign(-1.2, 2.82, 0.6, 0.8, 0.2, S.ways[1]!.cell); g.sign(-1.2, 2.82, 0.56, 0.8, 0.2, S.ways[1]!.cell, Math.PI);
  }
  /** Food cart under an umbrella. */
  cart(_f: Fit, S: CitySigns) {
    const { g, box, r } = this, c = this.cloth(), two = r.chance(0.7) ? CREAM : this.cloth();
    box(0, 0, 0.95, 0.5, 0.42, 1.02, Skin.Solid, dim(c, 0.55)); box(0, 0, 1.02, 0.56, 1.02, 1.07, Skin.Wood, WOOD); 
    for (const s of [-0.6, 0.6]) for (const z of [-0.52, 0.52]) this.wheel(s, 0.33, z, 0.33, Math.PI / 2);
    this.goods(0, 1.16, 0.2, 0.85, 0.2, 9); this.metal(this.brass); g.turned(-0.5, 1.07, -0.2, [[0.2, 0], [0.2, 0.3], [0.1, 0.36], [0, 0.4]], 7); g.rod(0.35, 1, -0.2, 0.35, 2.6, -0.2, 0.025);
    g.use(Mat.Cloth, c, two, 0.6); g.parasol(0.1, 2.15, 0, 1.35, 0.5); g.use(Mat.Painted, dim(c, 0.55), CREAM, 1.2); g.sign(0, 0.72, 0.52, 0.85, 0.106, r.pick(S.shops).cell);
    g.use(Mat.Lamp, this.warm, this.warm, 5); g.bulb(0.1, 2.1, 0.3, 0.07);
  }
  /** A few parking spaces' worth of cafe at the kerb. */
  parklet() {
    const { box, g } = this; box(0, 0, 3.2, 0.6, -0.2, 0.08, Skin.Wood, WOOD);
    for (const s of [-1, 1]) { box(s * 2.9, 0, 0.22, 0.5, 0, 0.6, Skin.Solid, dim(this.cloth(), 0.4)); this.flowers(s * 2.9, 0.75, 0, 0.42, 0.3); }
    for (const s of [-1.4, 1.1]) { this.metal(); g.rod(s, 0, 0, s, 0.74, 0, 0.03); this.plain(CREAM); g.turned(s, 0.74, 0, [[0.36, 0], [0, 0.03]], 8); for (const e of [-0.68, 0.68]) this.chair(s + e, 0, e > 0 ? Math.PI / 2 : -Math.PI / 2); }
    const c = this.cloth(); g.use(Mat.Cloth, c, this.r.chance(0.5) ? c : CREAM, 0.6); this.metal(); g.rod(-1.4, 0.7, 0, -1.4, 2.5, 0, 0.022); g.use(Mat.Cloth, c, CREAM, 0.6); g.parasol(-1.4, 2.2, 0, 1.15, 0.45);
  }
  /** Seat, back and legs; `a` turns its front. */
  chair(x: number, z: number, a: number) {
    const { g } = this, c = Math.cos(a), s = Math.sin(a), P = (lx: number, y: number, lz: number) => [x + lx * c - lz * s, y, z + lx * s + lz * c] as const;
    this.plain(dim(this.look.cloth[0]!, 0.45)); g.quad(...P(-0.2, 0.45, -0.2), ...P(0.2, 0.45, -0.2), ...P(0.2, 0.45, 0.2), ...P(-0.2, 0.45, 0.2)); g.quad(...P(-0.2, 0.9, -0.26), ...P(0.2, 0.9, -0.26), ...P(0.2, 0.55, -0.21), ...P(-0.2, 0.55, -0.21));
    this.metal(); for (const [i, j] of [[-0.18, -0.2], [0.18, -0.2], [0.18, 0.2], [-0.18, 0.2]] as const) g.rod(...P(i, 0, j * 1.15), ...P(i, j < 0 ? 0.88 : 0.45, j * (j < 0 ? 1.25 : 1)), 0.014, 0.014, 3);
  }
  table(_f: Partial<Fit>) {
    const { g, r } = this, c = this.cloth(); this.metal(); g.rod(0, 0, 0, 0, r.chance(0.8) ? 2.7 : 0.74, 0, 0.026); this.plain(r.chance(0.5) ? CREAM : WOOD); g.turned(0, 0.72, 0, [[0.44, 0], [0.44, 0.03], [0, 0.031]], 8);
    const n = r.int(2, 4), a0 = r.range(0, 6); for (let i = 0; i < n; i++) { const a = a0 + (i / n) * 6.2832; this.chair(Math.cos(a) * 0.82, Math.sin(a) * 0.82, a + Math.PI / 2); }
    g.use(Mat.Cloth, c, r.chance(0.4) ? c : CREAM, 0.6); g.parasol(0, 2.25, 0, 1.45, 0.5); if (r.chance(0.5)) { g.use(Mat.Lamp, this.warm, this.warm, 4); g.bulb(0.12, 0.84, 0.05, 0.05); }
  }
  signal(f: Fit) {
    const { g, box } = this, h = f.t, wide = h > 5, phase = Math.abs(Math.sin(f.a)) > 0.5 ? 0 : 8 / 3;
    this.metal(DARK); g.rod(0, -0.2, 0, 0, wide ? h : h - 0.9, 0, 0.055, 0.045, 6);
    const head = (x: number, y: number, k: number) => { box(x, 0.1, 0.15 * k, 0.1, y, y + 0.95 * k, Skin.Solid, DARK); for (const [i, c, a, b] of [[2, [1, 0.05, 0.03], 0, 0.5], [1, [1, 0.5, 0.05], 0.44, 0.5], [0, [0.05, 1, 0.35], 0.5, 0.94]] as const) { g.use(Mat.Signal, c as unknown as Rgb, c as unknown as Rgb, phase); const q = y + (0.17 + i * 0.3) * k, z = 0.215, e = 0.1 * k, m = g.v(x, q, z, 0, 0, 1, a, b), ring = Array.from({ length: 7 }, (_, j) => g.v(x + Math.cos(j * 0.8976) * e, q + Math.sin(j * 0.8976) * e, z, 0, 0, 1, a, b)); for (let j = 0; j < 7; j++) g.tri(m, ring[j]!, ring[(j + 1) % 7]!); } };
    if (wide) { this.metal(DARK); head(0, h - 1.4, 1.2); head(0, 2.5, 0.8); } else head(0, h - 1, 1);
  }
  bollard() { this.metal(this.steel); this.g.turned(0, -0.1, 0, [[0.07, 0], [0.065, 0.95], [0.04, 1.04]], 6); this.plain(CREAM); this.g.turned(0, 0.68, 0, [[0.072, 0], [0.071, 0.09]], 6); }
  /** Knows the way to the port. */
  wayfinder(S: CitySigns, f: Fit, port: [number, number] | null) {
    const { g } = this; this.metal(); g.rod(0, -0.2, 0, 0, 3.3, 0, 0.05, 0.045, 6); this.metal(this.brass); g.egg(0, 3.36, 0, 0.09, 0.09, 0.09, 6, 4);
    if (!port) return;
    // The finger points along local x at angle b; its front is read from the near side.
    const b = Math.atan2(port[1] - f.z, port[0] - f.x) - f.a, y = 3, cc = Math.cos(b), ss = Math.sin(b), w = 0.68, X = cc * (w + 0.08), Z = ss * (w + 0.08);
    // Turned both ways so that nobody reads it from behind; the arrow always leads.
    for (const s of [0, Math.PI]) { const n = b + s, off = 0.022; g.use(Mat.Painted, dim(this.look.cloth[1]!, 0.6), CREAM, 1.6); const nx = -Math.sin(n) * off, nz = Math.cos(n) * off; g.sign(X - cc * 0.12 + nx, y, Z - ss * 0.12 + nz, w * 0.8, 0.15, S.ways[0]!.cell, n); const lead = s ? 1 : -1, m = S.arrow; g.sign(X + cc * (w - 0.1) + nx, y, Z + ss * (w - 0.1) + nz, 0.16, 0.15, lead > 0 ? m : [m[2], m[1], m[0], m[3]], n); }
  }

  // ---- Squares and parks

  stall(f: Fit, S: CitySigns) {
    const { g, r, box, look } = this, w = f.hx, d = f.hz, c = this.cloth(), two = r.chance(0.75) ? CREAM : this.cloth(), night = look.temper === 'neon' || r.chance(0.3), kind = r.int(0, 2);
    this.plain(WOOD); for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) g.rod(a * w * 0.96, 0, b * d * 0.9, a * w * 0.96, b > 0 ? 2.15 : 2.35, b * d * 0.9, 0.035, 0.035, 3);
    box(0, d * 0.42, w * 0.94, 0.42, -0.1, 0.82, r.chance(0.5) ? Skin.Wood : Skin.Cloth, r.chance(0.5) ? WOOD : dim(c, 0.8));
    // Produce in tilted trays, or crockery, or cloth.
    if (kind < 2) { const n = Math.round(w * 2.4); for (let i = 0; i < n; i++) { const p = r.pick(GOODS), lx = ((i + 0.5) / n - 0.5) * 1.8 * w; this.plain(p); g.quad(lx - 0.18, 1.04, d * 0.42 - 0.34, lx + 0.18, 1.04, d * 0.42 - 0.34, lx + 0.18, 0.88, d * 0.42 + 0.38, lx - 0.18, 0.88, d * 0.42 + 0.38); for (let j = 0; j < 3; j++) { this.plain(dim(p, r.range(0.8, 1.3))); g.bulb(lx + r.range(-0.12, 0.12), 1.08 - j * 0.055, d * 0.42 - 0.22 + j * 0.24, 0.1); } } }
    else for (let i = 0; i < 6; i++) { const lx = (i / 5 - 0.5) * 1.7 * w; g.use(Mat.Cloth, r.pick(look.cloth), r.pick(GOODS), 0.1); g.quad(lx - 0.17, 1.95, -d * 0.5, lx + 0.17, 1.95, -d * 0.5, lx + 0.17, 0.9, -d * 0.45, lx - 0.17, 0.9, -d * 0.45); this.goods(lx, 0.92, d * 0.4, 0.15, 0.25, 2); }
    g.use(Mat.Cloth, c, two, r.range(0.2, 0.42));
    if (r.chance(0.65)) { g.quad(-w - 0.1, 2.75, -d * 0.1, w + 0.1, 2.75, -d * 0.1, w + 0.1, 2.12, d + 0.35, -w - 0.1, 2.12, d + 0.35); g.quad(-w - 0.1, 2.75, -d * 0.1, w + 0.1, 2.75, -d * 0.1, w + 0.1, 2.35, -d - 0.05, -w - 0.1, 2.35, -d - 0.05); } else g.quad(-w - 0.1, 2.6, -d - 0.05, w + 0.1, 2.6, -d - 0.05, w + 0.1, 2.12, d + 0.35, -w - 0.1, 2.12, d + 0.35);
    g.quad(-w - 0.1, 2.12, d + 0.35, w + 0.1, 2.12, d + 0.35, w + 0.1, 1.94, d + 0.36, -w - 0.1, 1.94, d + 0.36);
    if (night) { this.lantern(-w * 0.8, 1.85, d + 0.25, 0.15, this.neon()); this.lantern(w * 0.8, 1.85, d + 0.25, 0.15, this.neon()); } else { g.use(Mat.Lamp, this.warm, this.warm, 5); g.bulb(0, 2.1, 0, 0.07); }
    if (r.chance(0.4)) { g.use(night ? Mat.Neon : Mat.Painted, night ? DARK : dim(c, 0.4), night ? this.neon() : CREAM, night ? 3.4 : 1); g.sign(0, 0.45, d * 0.42 + 0.44, w * 0.8, w * 0.1, r.pick(S.shops).cell); }
  }
  /** Poles and a wire between them with lights along it. */
  string(f: Partial<Fit>) {
    const { g, look, r } = this, w = f.hx!, h = f.t!, lan = look.temper === 'neon' || r.chance(0.35), n = Math.round(w * (lan ? 0.8 : 1.6)), at: [number, number, number][] = [];
    this.metal(); for (const s of [-1, 1]) g.rod(s * w, 0, 0, s * w, h, 0, 0.045, 0.035, 5);
    g.glow(0, h - 0.8, 0, lan ? mixRgb(this.neon(), this.warm, 0.4) : this.warm, 26, Math.min(22, 10 + w * 0.6));
    g.sag(-w, h - 0.05, 0, w, h - 0.05, 0, Math.min(0.9, w * 0.09), 0.01, n, (x, y, z) => at.push([x, y, z]));
    at.forEach(([x, y, z], i) => { if (lan) this.lantern(x, y - 0.26, z, 0.17, look.neon[i % look.neon.length]!); else { g.use(Mat.Lamp, this.warm, this.warm, 6); g.bulb(x, y - 0.07, z, 0.06); } });
  }
  hedge(f: Fit) { const { box } = this; box(0, 0, f.hx, f.hz, -0.4, f.t, Skin.Hedge, LEAF); }
  bed(f: Fit) {
    const { box, g, r } = this, n = clamp(Math.round((f.hx * f.hz) / 0.55), 3, 26), c = r.pick(FLOWERS), e = r.pick(FLOWERS), long = f.hx > f.hz;
    box(0, 0, f.hx, f.hz, -0.5, 0.16, Skin.Solid, STONE); box(0, 0, f.hx - 0.12, f.hz - 0.12, 0.1, 0.2, Skin.Solid, SOIL);
    for (let i = 0; i < n; i++) { const t = ((i + 0.5) / n - 0.5) * 1.8, q = r.range(-0.7, 0.7); g.use(Mat.Flower, dim(LEAF, r.range(0.8, 1.4)), i % 3 ? c : e); g.egg(long ? t * f.hx : q * f.hx, 0.28, long ? q * f.hz : t * f.hz, r.range(0.35, 0.6), r.range(0.22, 0.4), r.range(0.35, 0.55), 6, 3); }
  }
  /** Bands and squares of other stone let into the paving. */
  inlay(f: Fit) { this.box(0, 0, f.hx, f.hz, -0.3, f.t, Skin.Solid, this.r.pick([[0.12, 0.115, 0.11], [0.34, 0.31, 0.26], [0.22, 0.12, 0.085]] as Rgb[])); }
  lawn(f: Fit) { this.box(0, 0, f.hx, f.hz, -0.6, f.t - 0.04, Skin.Solid, STONE); this.box(0, 0, f.hx - 0.22, f.hz - 0.22, f.t - 0.1, f.t, Skin.Green, GRASS); for (let i = 0; i < Math.min(10, f.hx * f.hz * 0.12); i++) this.at0(f, () => this.tuft(this.r.range(-0.85, 0.85) * f.hx, this.r.range(-0.85, 0.85) * f.hz, this.r.range(0.15, 0.35), this.r.chance(0.35))); }
  /** Grass roots sit on the bed's own top. */
  private at0(f: Fit, run: () => void) { const g = this.g as unknown as { by: number }; g.by += f.t; run(); g.by -= f.t; }
  pool(f: Fit) {
    const { box, g, r } = this, round = f.a > 0.005, wild = f.a > 0.015, n = round ? 20 : 4;
    if (wild) { box(0, 0, f.hx * 1.06, f.hz * 1.06, -0.8, f.t - 0.03, Skin.Solid, [0.1, 0.085, 0.06], n); box(0, 0, f.hx, f.hz, -0.8, f.t, Skin.Water, [0.02, 0.05, 0.05], n); for (let i = 0; i < 7; i++) { const a = r.range(0, 6.28), k = r.range(0.2, 0.85), q = r.range(0.18, 0.34); this.plain(dim(LEAF, 1.3)); g.turned(Math.cos(a) * k * f.hx, f.t + 0.01, Math.sin(a) * k * f.hz, [[q, 0], [0, 0.015]], 7); if (r.chance(0.3)) { this.plain([0.75, 0.4, 0.55]); g.turned(Math.cos(a) * k * f.hx, f.t + 0.02, Math.sin(a) * k * f.hz, [[0.03, 0], [0.13, 0.12], [0, 0.05]], 6); } } return; }
    const rim = 0.38;
    if (round) { box(0, 0, f.hx, f.hz, -0.6, f.t, Skin.Solid, STONE, n); this.plain(STONE); } else for (const s of [-1, 1]) { box(s * (f.hx - rim / 2), 0, rim / 2, f.hz, -0.6, f.t, Skin.Solid, STONE); box(0, s * (f.hz - rim / 2), f.hx - rim, rim / 2, -0.6, f.t, Skin.Solid, STONE); }
    box(0, 0, f.hx - rim, f.hz - rim, -0.6, round ? f.t + 0.015 : f.t - 0.14, Skin.Water, [0.02, 0.055, 0.065], n);
    const c = mixRgb(this.neon(), [0.7, 0.9, 1], 0.5); g.use(Mat.Lamp, c, c, 1.6);
    if (!round) for (const s of [-1, 1]) g.quad(-f.hx + rim, f.t - 0.03, s * (f.hz - rim - 0.01), f.hx - rim, f.t - 0.03, s * (f.hz - rim - 0.01), f.hx - rim, f.t - 0.08, s * (f.hz - rim - 0.01), -f.hx + rim, f.t - 0.08, s * (f.hz - rim - 0.01));
  }
  jet(f: Fit) { const { g } = this, h = f.t, big = h > 3; this.metal(this.brass); g.turned(0, 0.1, 0, big ? [[0.5, 0], [0.24, 0.3], [0.2, 0.9], [0.85, 1.15], [0.9, 1.25], [0, 1.2]] : [[0.1, 0], [0.05, 0.4], [0, 0.42]], 9); g.use(Mat.Jet, CREAM); const b = big ? 1.2 : 0.35; g.turned(0, b, 0, [[0.05, 0], [0.09, h * 0.55], [0.2, h * 0.85], [0.03, h]], 6); g.turned(0, 0.35, 0, [[big ? 1.3 : 0.75, 0], [big ? 1.05 : 0.6, b + h * 0.35], [big ? 0.6 : 0.33, b + h * 0.68], [0.08, b + h * 0.78]], 9); }
  statue(f: Fit) {
    if (this.style === 'iron' && !this.plain_) { himself(this, f.t); return; }
    const { g, r, box } = this, h = f.t, p = clamp(h * 0.26, 0.6, 1.6), w = clamp(h * 0.16, 0.45, 1), kind = r.int(0, 5), c: Rgb = r.pick([[0.12, 0.2, 0.17], [0.42, 0.4, 0.36], [0.2, 0.12, 0.06], [0.05, 0.05, 0.055]] as Rgb[]), y = p, k = h - p;
    box(0, 0, w * 1.25, w * 1.25, -0.4, 0.22, Skin.Solid, STONE); box(0, 0, w, w, 0.22, p, Skin.Solid, dim(STONE, 1.15), kind % 2 ? 4 : 8, 0.94);
    if (c[0] > 0.3) this.plain(c); else this.metal(dim(c, 1.6));
    const s = k / 2;
    if (kind <= 1) {
      // Somebody in a long coat, pointing at something important.
      g.turned(0, y, 0, [[0.34 * s, 0], [0.27 * s, 0.5 * s], [0.2 * s, 0.95 * s], [0.28 * s, 1.4 * s], [0.24 * s, 1.55 * s], [0.07 * s, 1.63 * s], [0.07 * s, 1.7 * s]], 8, 1, 0.72); g.egg(0, y + 1.84 * s, 0.02 * s, 0.13 * s, 0.17 * s, 0.14 * s, 7, 5);
      if (kind) { g.bend([[0.26 * s, y + 1.48 * s, 0], [0.5 * s, y + 1.6 * s, 0.2 * s], [0.7 * s, y + 1.98 * s, 0.5 * s]], 0.075 * s, 0.04 * s, 5); g.bend([[-0.26 * s, y + 1.48 * s, 0], [-0.4 * s, y + 1.1 * s, 0.05 * s], [-0.24 * s, y + 0.85 * s, 0.2 * s]], 0.075 * s, 0.05 * s, 5); } else { g.rod(0.42 * s, y, 0.18 * s, 0.42 * s, y + 2.2 * s, 0.18 * s, 0.025 * s); g.bend([[0.26 * s, y + 1.48 * s, 0], [0.4 * s, y + 1.2 * s, 0.1 * s], [0.42 * s, y + 1.35 * s, 0.18 * s]], 0.07 * s, 0.05 * s, 5); }
    } else if (kind === 2) for (let j = 0; j < 3; j++) { const R = k * (0.46 - j * 0.1), n = 14, t = j * 1.05; const P = (i: number) => { const a = (i / n) * 6.2832; return [Math.cos(a) * R * Math.cos(t), y + k * 0.5 + Math.sin(a) * R, Math.cos(a) * R * Math.sin(t)] as const; }; for (let i = 0; i < n; i++) g.rod(...P(i), ...P(i + 1), 0.045 * s + 0.02, 0.045 * s + 0.02, 5); if (j === 2) g.egg(0, y + k * 0.5, 0, k * 0.11, k * 0.11, k * 0.11, 8, 6); }
    else if (kind === 3) { let q = y; for (let j = 0; j < 5; j++) { const e = k * (0.2 - j * 0.024) * r.range(0.85, 1.1); g.egg(r.range(-0.06, 0.06) * k, q + e * 0.62, r.range(-0.06, 0.06) * k, e * r.range(1.1, 1.5), e * 0.64, e * 1.1, 8, 5); q += e * 1.2; } }
    else if (kind === 4) { const n = 26; const P = (i: number, o: number) => { const a = i * 0.42 + o; return [Math.cos(a) * k * 0.17 * (1 - i / n * 0.7), y + (i / n) * k, Math.sin(a) * k * 0.17 * (1 - i / n * 0.7)] as const; }; for (const o of [0, 3.14]) for (let i = 0; i < n; i++) g.rod(...P(i, o), ...P(i + 1, o), 0.06 * s, 0.06 * s, 4); }
    else { // A ship leaving.
      g.rod(0, y, 0, 0.12 * k, y + k * 0.55, 0, 0.05 * s, 0.09 * s, 6); const a = [-0.1 * k, y + 0.45 * k, 0] as const, b = [0.34 * k, y + k, 0] as const; g.rod(...a, ...b, 0.13 * k, 0.015 * k, 6); for (const e of [-1, 1]) { const m = g.v(0.02 * k, y + 0.58 * k, e * 0.08 * k, 0.4, -0.4, 0), n2 = g.v(0.17 * k, y + 0.78 * k, e * 0.05 * k, 0.4, -0.4, 0), t = g.v(-0.1 * k, y + 0.52 * k, e * 0.4 * k, 0.4, -0.4, 0); g.tri(m, n2, t); } }
  }
  urn() { this.box(0, 0, 0.42, 0.42, -0.3, 0.3, Skin.Solid, STONE); this.plain(dim(STONE, 1.2)); this.g.turned(0, 0.3, 0, [[0.2, 0], [0.12, 0.12], [0.36, 0.45], [0.46, 0.62], [0.36, 0.6]], 9); this.flowers(0, 1, 0, 0.42, 0.34); this.g.egg(0.1, 1.05, 0.1, 0.3, 0.42, 0.36, 6, 3); }
  tier(f: Fit) { this.box(0, 0, f.hx, f.hz, -0.4, f.t, Skin.Solid, dim(STONE, 0.9 + 0.12 * (Math.round(f.t / 0.42) % 2))); this.box(0, f.hz * 0.3, f.hx * 0.96, f.hz * 0.55, f.t, f.t + 0.05, Skin.Wood, WOOD); }
  /** Round roof on posts: a bandstand in parks, a shell for shows on squares. */
  stage(f: Fit) {
    this.g.glow(0, 3.8, f.hz * 0.4, this.warm, 26, 16);
    const { g, box, r } = this, c = this.cloth(), round = Math.abs(f.hx - f.hz) < 0.1, w = f.hx, d = f.hz;
    if (round) {
      box(0, 0, w, w, -0.5, 0.75, Skin.Solid, STONE, 8); box(0, 0, w * 1.18, w * 1.18, -0.5, 0.38, Skin.Solid, STONE, 8); box(0, 0, w * 0.96, w * 0.96, 0.75, 0.8, Skin.Wood, WOOD, 8);
      for (let i = 0; i < 8; i++) { const a = (i / 8 + 0.0625) * 6.2832, X = Math.cos(a) * w * 0.94, Z = Math.sin(a) * w * 0.94, b = a + 0.7854, X2 = Math.cos(b) * w * 0.94, Z2 = Math.sin(b) * w * 0.94; this.metal(this.brass); g.rod(X, 0.7, Z, X, 4, Z, 0.07, 0.055, 6); if (i !== 1 && i !== 5) { g.use(Mat.Rail, this.steel, this.steel, 1.2); g.quad(X, 1.7, Z, X2, 1.7, Z2, X2, 0.8, Z2, X, 0.8, Z); } g.use(Mat.Lamp, this.warm, this.warm, 6); g.bulb((X + X2) / 2, 3.9, (Z + Z2) / 2, 0.08); }
      this.metal(dim(mixRgb(c, this.brass, 0.4), 0.7)); g.turned(0, 3.95, 0, [[w * 1.08, 0], [w * 1.06, 0.15], [w * 0.6, 1.1], [w * 0.2, 1.7], [0.12, 2.5], [0, 3.3]], 8); return;
    }
    box(0, 0, w, d, -0.4, 1, Skin.Solid, dim(STONE, 0.7)); box(0, 0, w * 0.98, d * 0.98, 1, 1.05, Skin.Wood, WOOD);
    // Ribs of a shell, cloth between them.
    const n = 8, m = 4, P = (i: number, j: number) => { const t = (i / n) * Math.PI, k = j / m, s = 1 - 0.55 * k * k; return [-Math.cos(t) * w * 0.98 * s, 1 + Math.sin(t) * 5.6 * s, d * 0.9 - k * d * 1.8] as const; };
    for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { g.use(Mat.Cloth, j % 2 ? CREAM : c, j % 2 ? CREAM : c); g.quad(...P(i, j), ...P(i + 1, j), ...P(i + 1, j + 1), ...P(i, j + 1)); }
    this.metal(); for (let i = 0; i < n; i++) g.rod(...P(i, 0), ...P(i + 1, 0), 0.08, 0.08, 4); for (let i = 1; i < n; i++) { const [X, Y, Z] = P(i, 0), e = this.neon(); g.use(Mat.Lamp, e, e, 6); g.bulb(X * 0.96, Y - 0.2, Z - 0.1, 0.13); }
    for (const s of [-1, 1]) box(s * w * 0.82, d * 0.5, 0.45, 0.4, 1.05, 2.7, Skin.Solid, DARK); if (r.chance(0.7)) { this.metal(); g.rod(0, 1, d * 0.4, 0, 2.5, d * 0.45, 0.02, 0.02, 3); }
  }
  pavilion(f: Fit, S: CitySigns) {
    this.g.glow(0, 2.7, f.hz * 1.2, this.warm, 22, 14);
    const { g, box, r, warm } = this, w = f.hx, d = f.hz, c = this.cloth(), shop = r.pick(S.shops.filter((s) => s.trade === 'cup' || s.trade === 'bowl' || s.trade === 'loaf'));
    box(0, -d * 0.25, w * 0.9, d * 0.7, -0.4, 3.1, Skin.Ribbon, dim(this.look.walls[0]!, 0.8)); box(0, 0, w * 1.08, d * 1.25, 3.1, 3.4, Skin.Wood, WOOD); box(0, 0, w * 1.02, d * 1.18, 3.4, 3.5, Skin.Green, GRASS);
    this.plain(WOOD); for (const s of [-1, -0.34, 0.34, 1]) g.rod(s * w, 0, d * 1.15, s * w, 3.1, d * 1.15, 0.07);
    box(0, d * 0.75, w * 0.6, 0.35, 0, 1.05, Skin.Wood, WOOD); this.goods(0, 1.15, d * 0.75, w * 0.5, 0.15, 10); g.use(Mat.Lamp, warm, warm, 1.4); g.quad(-w * 0.8, 2.7, d * 0.47, w * 0.8, 2.7, d * 0.47, w * 0.8, 1.2, d * 0.47, -w * 0.8, 1.2, d * 0.47);
    g.use(Mat.Lightbox, dim(c, 0.5), CREAM, 2.2); g.sign(0, 3.85, d * 1.15, 2.8, 0.35, shop.cell); this.metal(DARK); for (const s of [-2, 2]) g.rod(s, 3.4, d * 1.1, s, 4.1, d * 1.1, 0.03, 0.03, 3);
    for (let i = 0; i < 5; i++) { g.use(Mat.Lamp, warm, warm, 6); g.bulb(((i + 0.5) / 5 - 0.5) * 1.9 * w, 2.75, d * 0.95, 0.09); }
  }
  swing() { const { g } = this, c = this.cloth(); g.use(Mat.Plain, c); for (const s of [-2.6, 2.6]) for (const e of [-0.9, 0.9]) g.rod(s, 0, e, s, 2.7, 0, 0.05); g.rod(-2.7, 2.7, 0, 2.7, 2.7, 0, 0.05); for (const s of [-1.4, 0, 1.4]) { this.metal(); const l = this.r.range(-0.4, 0.4); for (const e of [-0.22, 0.22]) g.rod(s + e, 2.7, 0, s + e, 0.55, l, 0.01, 0.01, 3); this.box(s, l, 0.26, 0.13, 0.5, 0.55, Skin.Solid, DARK); } }
  slide() { const { g, box } = this, c = this.cloth(), e = this.cloth(); box(-1.4, 0, 0.8, 0.8, 1.7, 1.8, Skin.Wood, WOOD); this.plain(e); for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) g.rod(-1.4 + a * 0.75, 0, b * 0.75, -1.4 + a * 0.75, 3, b * 0.75, 0.05); g.use(Mat.Cloth, c, CREAM, 0.6); g.parasol(-1.4, 2.95, 0, 1.25, 0.7, 4, 0); this.plain(c); g.quad(-0.6, 1.8, -0.35, -0.6, 1.8, 0.35, 1.9, 0.35, 0.35, 1.9, 0.35, -0.35); for (const s of [-0.35, 0.35]) g.quad(-0.6, 2.05, s, 1.9, 0.6, s, 1.9, 0.35, s, -0.6, 1.8, s); g.quad(1.9, 0.35, -0.35, 1.9, 0.35, 0.35, 2.5, 0.28, 0.35, 2.5, 0.28, -0.35); this.metal(); for (let i = 0; i < 6; i++) g.rod(-2.5, 0.25 + i * 0.28, -0.3, -2.5, 0.25 + i * 0.28, 0.3, 0.02, 0.02, 3); for (const s of [-0.3, 0.3]) g.rod(-2.6, 0, s, -2.2, 1.8, s, 0.03); }
  dome() { const { g } = this; g.use(Mat.Plain, this.cloth()); const n = 8, P = (i: number, j: number) => { const a = ((i + j * 0.5) / n) * 6.2832, b = (j / 3) * 1.45; return [Math.cos(a) * Math.cos(b) * 2.4, Math.sin(b) * 2, Math.sin(a) * Math.cos(b) * 2.4] as const; }; for (let j = 0; j < 3; j++) for (let i = 0; i < n; i++) { g.rod(...P(i, j), ...P(i, j + 1), 0.03, 0.03, 3); g.rod(...P(i + 1, j), ...P(i, j + 1), 0.03, 0.03, 3); g.rod(...P(i, j + 1), ...P(i + 1, j + 1), 0.03, 0.03, 3); } }
  mat(f: Fit) { const { box, r } = this, c = dim(this.cloth(), 0.45), e = dim(this.cloth(), 0.5); box(0, 0, f.hx, f.hz, -0.5, 0.05, Skin.Solid, c, 8); for (let i = 0; i < 4; i++) { const k = r.range(1.6, 3.6); box(r.range(-0.6, 0.6) * f.hx, r.range(-0.6, 0.6) * f.hz, k, k, -0.3, 0.065 + i * 0.012, Skin.Solid, i % 2 ? e : dim(CREAM, 0.6), 20); } }
  sail(f: Fit) { const { g, r } = this, c = this.cloth(); const p: [number, number, number][] = [[-f.hx, 5, -f.hz], [f.hx, 3.6, -f.hz * 0.8], [f.hx * 0.8, 5.4, f.hz], [-f.hx * 0.9, 3.5, f.hz * 0.9]], m: [number, number, number] = [0, 3.7, 0]; for (let i = 0; i < 4; i++) { const a = p[i]!, b = p[(i + 1) % 4]!, h = [(a[0] + b[0]) * 0.42, (a[1] + b[1]) / 2 - 0.2, (a[2] + b[2]) * 0.42] as [number, number, number]; g.use(Mat.Cloth, c, r.chance(0.5) ? CREAM : c, 1.2); for (const [q, t] of [[a, h], [h, b]] as const) { const v = [m, q, t].map((e) => g.v(...e, e[0] * 0.03, 1, e[2] * 0.03, Math.abs(e[0]) / 64, 0)) as [number, number, number]; g.tri(...v); } this.metal([0.5, 0.5, 0.48]); g.rod(a[0] * 1.06, 0, a[2] * 1.06, a[0], a[1] + 0.2, a[2], 0.07, 0.05, 5); } }
  board8(f: Fit) { this.box(0, 0, 8.3, 8.3, -0.5, f.t - 0.02, Skin.Solid, dim(STONE, 0.6)); for (let i = 0; i < 64; i++) if ((i + (i >> 3)) & 1) this.box(-7 + 2 * (i & 7), -7 + 2 * (i >> 3), 1, 1, -0.2, f.t, Skin.Solid, [0.5, 0.47, 0.4]); }
  piece(f: Fit) { const { g } = this, h = f.t, k = 0.42; this.plain(f.a ? [0.04, 0.035, 0.035] : [0.62, 0.57, 0.46]); g.turned(0, 0.06, 0, [[k, 0], [k, 0.12], [k * 0.62, 0.2], [k * 0.36, h * 0.6], [k * 0.7, h * 0.68], [k * 0.5, h * 0.76], [k * 0.62, h * 0.88], [k * 0.3, h * 0.98], [0, h]], 10); if (h > 1.8) { g.rod(0, h, 0, 0, h + 0.3, 0, 0.05); g.rod(-0.12, h + 0.2, 0, 0.12, h + 0.2, 0, 0.05); } }
  rock(f: Fit) { this.plain(dim(STONE, this.r.range(0.6, 1))); this.g.egg(0, 0.08, 0, f.t * 0.7, f.t * 0.4, f.t * 0.5, 6, 4); }
  reeds() { const { g, r } = this; for (let i = 0; i < 9; i++) { const x = r.range(-0.5, 0.5), z = r.range(-0.5, 0.5), h = r.range(0.7, 1.7); this.plain(dim(GRASS, r.range(1, 1.7))); g.rod(x, -0.1, z, x + r.range(-0.2, 0.2), h, z + r.range(-0.2, 0.2), 0.022, 0.006, 3); if (i % 3 === 0) { this.plain([0.1, 0.05, 0.02]); g.rod(x, h * 0.8, z, x, h, z, 0.035, 0.03, 4); } } }
  rug() { const { g, r, box } = this, c = this.cloth(); g.use(Mat.Cloth, c, CREAM, 0.18); g.quad(-1, 0.03, -0.75, 1, 0.03, -0.75, 1, 0.03, 0.75, -1, 0.03, 0.75); box(0.5, 0.3, 0.24, 0.16, 0, 0.26, Skin.Wood, WOOD); this.goods(0, 0.1, 0, 0.5, 0.4, 5); if (r.chance(0.3)) { g.use(Mat.Cloth, this.cloth(), CREAM, 0.6); this.metal(); g.rod(-0.7, 0, 0.5, -0.8, 1.9, 0.6, 0.02); g.use(Mat.Cloth, c, CREAM, 0.6); g.parasol(-0.8, 1.6, 0.6, 1.1, 0.4); } }

  // ---- Yards

  crates() { const { box, r } = this; for (let i = 0; i < 4; i++) { const w = r.range(0.35, 0.55), h = r.range(0.4, 0.7), x = -0.65 + (i % 2) * 1.15, y = i > 1 ? 0.62 : 0; if (i > 1 && r.chance(0.35)) continue; box(x + r.range(-0.08, 0.08), r.range(-0.1, 0.1), w, w * 0.85, y - (y ? 0 : 0.1), y + (y ? h : 0.62), Skin.Wood, dim(WOOD, r.range(0.8, 1.7))); if (r.chance(0.4)) this.goods(x, y + (y ? h : 0.62) + 0.05, 0, 0.3, 0.2, 4); } }
  barrels() { const { g, r } = this; for (const [x, z] of [[-0.45, 0], [0.3, 0.25], [0.35, -0.42]] as const) { const c = r.chance(0.5) ? WOOD : dim(this.cloth(), 0.5); this.plain(c); g.turned(x, 0, z, [[0.27, 0], [0.33, 0.25], [0.34, 0.5], [0.28, 0.9], [0, 0.88]], 8); this.metal(); g.turned(x, 0.2, z, [[0.335, 0], [0.345, 0.07]], 8); g.turned(x, 0.65, z, [[0.335, 0], [0.33, 0.07]], 8); } }
  skip() { const { box, r } = this, c = dim(this.cloth(), 0.5); box(0, 0, 1.45, 0.8, 0.12, 1.2, Skin.Metal, c, 4, 1.12); box(0, 0, 1.5, 0.82, 1.0, 1.14, Skin.Solid, DARK); for (let i = 0; i < 3; i++) box(r.range(-0.9, 0.9), r.range(-0.3, 0.3), 0.4, 0.3, 1, 1.25 + r.range(0, 0.3), Skin.Solid, r.pick(GOODS)); }
  washing() { this.metal(); for (const s of [-2.5, 2.5]) this.g.rod(s, 0, 0, s, 2.2, 0, 0.04); this.laundry(-2.5, 2.5, 2.1, 0, 8); }
  tank() { const { box, g } = this; box(0, 0, 1, 1, 0.5, 2.6, Skin.Metal, dim(this.brass, 0.8), 20); this.metal(); for (let i = 0; i < 4; i++) g.rod(Math.cos(i * 1.57) * 0.8, 0, Math.sin(i * 1.57) * 0.8, Math.cos(i * 1.57) * 0.8, 0.6, Math.sin(i * 1.57) * 0.8, 0.06); this.metal(this.brass); g.turned(0, 2.6, 0, [[1, 0], [0.7, 0.3], [0, 0.42]], 10); g.bend([[1, 0.8, 0], [1.25, 0.8, 0], [1.25, 0, 0]], 0.06, 0.06, 5); }
}

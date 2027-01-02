import { Rng, hash32 } from '../core/rng';
import type { HullStyle } from './civ';
import type { CityLook } from './citylook';
import { civicForm } from './civic';
import { habit } from './civic/streets';
import { FORMS } from './enclave';
import { gathering } from './enclave/home-life';
import { inClear } from './transit';
import { LAMPS, roadHalf, walkWidth, type Block } from './citylayout';
import { folkOf } from './zoning';
import { inDoorway } from './capital/guide/doorway';
import type { Vol } from './cityvol';

/**
 * What stands on the pavements, squares, parks and yards of a block. Pure and seeded, so that what is
 * drawn (render/citystreet.ts) and what stops a walker come from the same list.
 */
export type FitKind =
  | 'tree' | 'bush' | 'bench' | 'bin' | 'planter' | 'bikes' | 'kiosk' | 'shelter' | 'post' | 'hydrant' | 'cabinet' | 'vent' | 'cart' | 'parklet' | 'sign' | 'charger' | 'signal' | 'bollard'
  | 'stall' | 'table' | 'string' | 'lamp' | 'hedge' | 'bed' | 'lawn' | 'pool' | 'jet' | 'statue' | 'urn' | 'tier' | 'stage' | 'pavilion' | 'swing' | 'slide' | 'dome' | 'mat' | 'board8' | 'piece' | 'rock' | 'reeds' | 'rug' | 'sail'
  | `x:${string}` | 'inlay' | 'crates' | 'barrels' | 'skip' | 'washing' | 'tank' | 'flag';
/** Something standing at x, z in block metres, turned by `a`: its front looks along (-sin a, cos a). Half sizes are its own. */
export interface Fit { k: FitKind; x: number; z: number; a: number; hx: number; hz: number; t: number; s: number; solid: boolean; /** Metres over the block that it stands, if not on the ground, and numbers its own kind knows the meaning of. */ y?: number; p?: readonly number[] }
export interface Solid { x: number; z: number; hx: number; hz: number; t: number }
interface Zone { x: number; z: number; hx: number; hz: number }

/** Kerb things along a pavement: half length, half depth, height, solid, narrowest pavement. */
const KERB: Partial<Record<FitKind, readonly [number, number, number, boolean, number]>> = {
  tree: [0.6, 0.6, 0.1, false, 0], planter: [1.5, 0.45, 0.6, false, 0], bench: [0.95, 0.3, 0.5, false, 0], bin: [0.3, 0.28, 1, true, 0], bikes: [1.9, 0.5, 1, true, 0], post: [0.3, 0.26, 1.3, true, 0], hydrant: [0.18, 0.18, 0.8, false, 0],
  cabinet: [0.7, 0.26, 1.5, true, 0], vent: [1.1, 0.4, 0.1, false, 0], parklet: [3.2, 0.6, 1, false, 0], charger: [0.22, 0.2, 1.6, true, 0], sign: [0.12, 0.12, 3, false, 0],
  kiosk: [1.7, 1.05, 3, true, 6], shelter: [2.6, 0.75, 2.7, true, 6], cart: [1.2, 0.7, 2.4, true, 6],
};
type Mix = readonly (readonly [FitKind, number])[];
/** A people's own habits first, then what the temper of the town adds. */
const HABIT: Record<HullStyle, Mix> = {
  brass: [['tree', 3], ['bench', 2], ['post', 1.2], ['planter', 2], ['kiosk', 2.5], ['hydrant', 1], ['bin', 1.4], ['cart', 2], ['bikes', 1]],
  clean: [['tree', 3], ['bikes', 2], ['bench', 1.8], ['charger', 1.5], ['planter', 2.6], ['shelter', 2.5], ['bin', 1.4], ['kiosk', 1.6], ['cabinet', 0.6]],
  patched: [['cabinet', 2], ['cart', 3], ['vent', 2], ['hydrant', 1.2], ['bin', 2], ['bikes', 2], ['kiosk', 3], ['tree', 0.8], ['planter', 0.8]],
  crystal: [['tree', 2.4], ['bench', 1.6], ['planter', 2.4], ['shelter', 2], ['bin', 1], ['charger', 1], ['bikes', 0.8]],
  organic: [['tree', 6], ['planter', 4], ['bench', 2.6], ['bikes', 1.4], ['cart', 1.6], ['bin', 1], ['shelter', 1.4], ['kiosk', 1.4], ['post', 0.6]],
  iron: [['post', 4], ['cabinet', 1.6], ['bin', 1], ['planter', 1], ['shelter', 1], ['hydrant', 0.8], ['tree', 0.7]],
};
const EXTRA: Record<CityLook['temper'], Mix> = {
  market: [['cart', 3], ['parklet', 2.4]], garden: [['planter', 3], ['tree', 3], ['bench', 1.5]], works: [['cabinet', 2], ['vent', 2], ['bin', 1]],
  neon: [['vent', 1.4], ['kiosk', 1.5], ['parklet', 1.4]], old: [['parklet', 2.4], ['post', 1.2], ['bench', 1], ['planter', 1.4]], grand: [['planter', 2], ['bench', 1.4], ['shelter', 1]],
};

/** Height of the deck or paving a quarter has laid at a spot, over the block's own ground. */
export function floorAt(o: Block, x: number, z: number): number {
  let h = 0;
  if (o.zone?.enclave) for (const v of o.vols) if (v.t < 1.5 && v.t > h && v.b <= h + 0.6 && Math.abs(x - v.x) <= v.hx && Math.abs(z - v.z) <= v.hz) h = v.t;
  return h;
}
/** Whether a thing that a people fixed to a house has lost the house: a door with nothing behind it, a rope with one end. */
export function orphan(o: Block, f: Fit): boolean {
  if (!o.intact || f.solid || f.k[1] !== ':') return false;
  const at = (vs: readonly Vol[], x: number, z: number) => vs.some((v) => v.t > Math.min(f.t, 3) && v.t - v.b > 0.8 && v.b < Math.max(f.t, 1) && Math.abs(x - v.x) < v.hx + 0.7 && Math.abs(z - v.z) < v.hz + 0.7), c = Math.cos(f.a) * f.hx, s = Math.sin(f.a) * f.hx;
  return (/\.over$/.test(f.k) ? [-1, 1] : [0]).some((e) => at(o.intact!, f.x + e * c, f.z + e * s) && !at(o.vols, f.x + e * c, f.z + e * s));
}
/** Angle whose front looks along a direction. */
const toward = (dx: number, dz: number) => Math.atan2(-dx, dz);

/** Middle of the paths the ground shader paints through a park. */
export const onPath = (o: Block, x: number, z: number, r: number) =>
  Math.abs(Math.hypot(x, z) - Math.min(o.lu, o.lv) * 0.24) < 1.8 + r || Math.min(Math.abs(x * 0.8 + z * 0.6 + Math.sin(z * 0.07) * 6), Math.abs(x * 0.6 - z * 0.8 + Math.sin(x * 0.06) * 7)) < 1.5 + r;

export class Plan {
  out: Fit[] = [];
  constructor(readonly o: Block, readonly look: CityLook, readonly style: HullStyle, readonly r: Rng) {}
  /** Clear of buildings, and of anything already placed if `mind`. */
  free(x: number, z: number, hx: number, hz: number, mind = false, gap = 0.4): boolean {
    for (const v of this.o.intact ?? this.o.vols) if (v.b < 5 && v.t > 0.2 && Math.abs(x - v.x) < v.hx + hx + gap && Math.abs(z - v.z) < v.hz + hz + gap) return false;
    if (mind) for (const f of this.out) if (f.k !== 'lawn' && f.k !== 'string' && f.k !== 'inlay' && Math.abs(x - f.x) < f.hx + hx + gap && Math.abs(z - f.z) < f.hz + hz + gap) return false;
    return true;
  }
  put(k: FitKind, x: number, z: number, hx: number, hz: number, t: number, solid = false, a = 0) {
    this.out.push({ k, x, z, a, hx, hz, t, s: this.r.seed(), solid });
  }
  /** Only where there is room among the buildings. */
  try(k: FitKind, x: number, z: number, hx: number, hz: number, t: number, solid = false, a = 0, mind = false) {
    const c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a));
    if (!this.free(x, z, c * hx + s * hz, s * hx + c * hz, mind)) return false;
    this.put(k, x, z, hx, hz, t, solid, a);
    return true;
  }

  // ---- Pavements

  pavements() {
    const { o, r, look } = this, busy = o.kind === 'port' || o.kind === 'quarter' ? 0.5 : 0.68 + 0.3 * look.lively + 0.1 * o.density;
    const all: Mix = [...HABIT[this.style].map(([k, w]) => [k, k === 'tree' ? w * (0.4 + 1.6 * look.green) : w] as const), ...EXTRA[look.temper]], own = habit(look).kerb ?? [];
    // What the town is for shows here and there among the rest: civic/streets.ts.
    const share = all.reduce((n, [, w]) => n + w, 0) * 0.045; for (const q of own) (all as (readonly [FitKind, number])[]).push([q[0], q[1] * share]);
    const size = (k: FitKind) => { const q = own.find((e) => e[0] === k); return q ? [q[2], q[3], q[4], q[5], q[6]] as const : KERB[k]!; };
    for (let side = 0; side < 4; side++) {
      const along = side < 2, line = along ? o.cx + side : o.cy + side - 2, s = side & 1 ? 1 : -1, crossA = along ? o.cy : o.cx, L = along ? o.lv : o.lu, W = along ? o.lu : o.lv, rh = roadHalf(line), w = walkWidth(line);
      const at = (p: number, kerb: number): [number, number] => { const q = s * (W / 2 - rh - kerb); return along ? [q, p] : [p, q]; };
      const inward = along ? toward(-s, 0) : toward(0, -s), room = w - w * 0.42 - 1;
      const mix = all.filter(([k]) => size(k)[4] <= w);
      // Between lamps, in threes; the middle one is a tree wherever the street has trees.
      const leafy = r.next() < look.green * 0.8 + (w > 4 ? 0.35 : 0.05) && o.kind !== 'port' && !o.plot; /* A plot is there to be seen, and its yard has trees of its own. */
      let was: FitKind | null = null;
      for (let i = 0; i < 6; i++) for (let j = 0; j < 3; j++) {
        const f = LAMPS[i]! + (j + 1) * 0.03, p = (f - 0.5) * L;
        if (f * L < roadHalf(crossA) + 7.5 || (1 - f) * L < roadHalf(crossA + 1) + 7.5) continue;
        let k: FitKind = leafy && j === 1 ? 'tree' : r.weighted(mix);
        if (k === was && k !== 'planter' && k !== 'tree') k = r.weighted(mix);
        was = k;
        if (!(leafy && j === 1) && !r.chance(busy)) continue;
        const [hx, hz, t, solid] = size(k), deep = Math.min(0.35 + hz, room - hz);
        const [x, z] = at(p + r.range(-0.5, 0.5), k === 'tree' ? Math.min(1.15, room - 0.5) : deep);
        this.put(k, x, z, hx, hz, t, solid, k === 'shelter' ? inward + Math.PI : inward);
      }
      // Corners: a signal facing whoever drives up, bollards, and now and then a post that points to the port.
      for (const e of [-1, 1]) {
        const c = roadHalf(crossA + (e > 0 ? 1 : 0)), p = e * (L / 2 - c - 4.7), [x, z] = at(p, 0.45);
        this.put('signal', x, z, 0.1, 0.1, rh > 8 ? 6.4 : 3.6, false, along ? toward(0, -e) : toward(-e, 0));
        for (let i = 0; i < 2; i++) { const [bx, bz] = at(e * (L / 2 - c - 6.2 - i * 2), 0.3); this.put('bollard', bx, bz, 0.09, 0.09, 0.95); }
        if (e * s > 0 && r.chance(0.2)) { const [sx, sz] = at(e * (L / 2 - c - 11.2), 0.6); this.put('sign', sx, sz, 0.12, 0.12, 3.2, false, inward); }
      }
    }
  }

  // ---- Squares

  square() {
    const { o, r, look } = this, [x0, x1, z0, z1] = o.lot, mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, W = (x1 - x0) / 2, D = (z1 - z0) / 2;
    // A walk round the edge under trees, open at the middle of each side.
    for (let side = 0; side < 4; side++) {
      const along = side < 2, s = side & 1 ? 1 : -1, len = along ? D : W, n = 4 * Math.round((len * 2 - 8) / 19), a = along ? toward(s, 0) : toward(0, s);
      for (let i = 0; i <= n; i++) {
        const p = -len + 4 + ((len * 2 - 8) * i) / n, q = s * ((along ? W : D) - 2.6);
        if (Math.abs(p) < 5.5) continue;
        const x = along ? mx + q : mx + p, z = along ? mz + p : mz + q;
        if (i % 4 === 0) this.try('lamp', x, z, 0.2, 0.2, 4.2);
        else if (i % 4 === 2) this.try('tree', x, z, 0.9, 0.9, 0.1);
        else { this.try('hedge', x, z, along ? 0.55 : 1.5, along ? 1.5 : 0.55, 0.65, true); if (r.chance(0.8)) { const e = s * 1.05; this.try('bench', along ? x - e : x, along ? z : z - e, 1.1, 0.35, 0.5, false, a + Math.PI); } }
      }
    }
    // Ring about the monument.
    for (let i = 0; i < 16; i++) {
      const a = ((i + 0.5) / 16) * 6.2832, k = 14.6, x = mx + Math.cos(a) * k, z = mz + Math.sin(a) * k;
      this.put(i % 4 === 0 ? 'flag' : i % 2 ? 'bench' : 'urn', x, z, i % 2 ? 1.1 : 0.5, i % 2 ? 0.35 : 0.5, 0.7, false, a - Math.PI / 2);
    }
    // The walks that cross there are lined too.
    for (const s of [-1, 1]) for (const [half, turned] of [[W, false], [D, true]] as const) for (let i = 0; i * 8 < half - 24; i++) for (const e of [-1, 1]) {
      const p = e * (22 + i * 8), x = mx + (turned ? s * 3.2 : p), z = mz + (turned ? p : s * 3.2);
      this.try((['urn', 'flag', 'urn', 'lamp'] as const)[i % 4]!, x, z, 0.4, 0.4, 0.8, false, turned ? toward(-s, 0) : toward(0, -s));
    }
    const lead = r.weighted(({
      market: [['market', 5], ['cafe', 2], ['night', 2]], garden: [['garden', 5], ['pool', 3], ['grove', 2]], works: [['market', 3], ['sculpture', 2], ['play', 2], ['amphi', 2]],
      neon: [['night', 5], ['cafe', 2], ['amphi', 2], ['pool', 1]], old: [['market', 3], ['garden', 2], ['cafe', 3], ['sculpture', 1]], grand: [['pool', 4], ['garden', 3], ['sculpture', 3], ['amphi', 2]],
    } as const)[look.temper] as readonly (readonly [Room, number])[]);
    const mates: Record<Room, Room[]> = { market: ['cafe', 'grove', 'market', 'play', 'chess'], night: ['cafe', 'amphi', 'night', 'grove', 'chess'], cafe: ['garden', 'market', 'pool', 'chess', 'sculpture'], garden: ['pool', 'cafe', 'sculpture', 'grove', 'play'], pool: ['garden', 'cafe', 'sculpture', 'grove'], sculpture: ['garden', 'pool', 'grove', 'cafe', 'chess'], amphi: ['cafe', 'market', 'grove', 'garden'], grove: ['cafe', 'garden'], play: ['cafe', 'garden'], chess: ['cafe', 'garden'] };
    const zones: Zone[] = [], bx = W - 5.5, bz = D - 5.5;
    if (r.chance(0.55)) for (const sx of [-1, 1]) for (const sz of [-1, 1]) zones.push({ x: mx + sx * (bx + 4) / 2, z: mz + sz * (bz + 4) / 2, hx: (bx - 4) / 2, hz: (bz - 4) / 2 });
    else {
      // Three bands: the great room lies along one side and the small ones share the rest.
      const k = bz * 0.3;
      zones.push({ x: mx, z: mz + (bz + k) / 2, hx: bx, hz: (bz - k) / 2 }, { x: mx - (bx + 18) / 2, z: mz, hx: (bx - 18) / 2, hz: k - 3 }, { x: mx + (bx + 18) / 2, z: mz, hx: (bx - 18) / 2, hz: k - 3 }, { x: mx - (bx + 3) / 2, z: mz - (bz + k) / 2, hx: (bx - 3) / 2, hz: (bz - k) / 2 }, { x: mx + (bx + 3) / 2, z: mz - (bz + k) / 2, hx: (bx - 3) / 2, hz: (bz - k) / 2 });
    }
    // Paving with a pattern: a band round every room, chequers down the walks between, a sill about the edge.
    for (const q of zones) for (const s of [-1, 1]) { this.put('inlay', q.x, q.z + s * (q.hz + 1), q.hx + 1.2, 0.2, 0.035); this.put('inlay', q.x + s * (q.hx + 1), q.z, 0.2, q.hz + 0.8, 0.035); }
    for (let i = -Math.floor(W / 5); i <= W / 5; i++) if (Math.abs(i * 5) > 16) this.put('inlay', mx + i * 5, mz, 1.1, 1.1, 0.037, false, Math.PI / 4);
    for (let i = -Math.floor(D / 5); i <= D / 5; i++) if (Math.abs(i * 5) > 16) this.put('inlay', mx, mz + i * 5, 1.1, 1.1, 0.037, false, Math.PI / 4);
    for (let i = 0; i < 24; i++) { const a = (i / 24) * 6.2832; this.put('inlay', mx + Math.cos(a) * 18.2, mz + Math.sin(a) * 18.2, i % 2 ? 1.9 : 0.5, i % 2 ? 0.22 : 0.5, 0.035, false, a - Math.PI / 2); }
    const rest = mates[lead].slice();
    zones.forEach((q, i) => {
      const room = i === 0 || (i === 3 && zones.length === 4) ? lead : rest.length ? rest.splice(Math.floor(r.next() * rest.length), 1)[0]! : 'grove';
      this.room(room, q);
    });
    // Whatever is still bare after that gets something small: a table, a tree in a tub, a cart, a likeness of somebody.
    for (let i = 0; i < 260; i++) {
      const x = r.range(x0 + 5, x1 - 5), z = r.range(z0 + 5, z1 - 5), k = r.weighted([['table', 4], ['planter', 2], ['tree', 3], ['cart', 1], ['statue', 0.7], ['bench', 1.5], ['urn', 1]] as const);
      if (Math.abs(x - mx) < 4 || Math.abs(z - mz) < 4 || !this.free(x, z, 1.2, 1.2, true, 2.1)) continue;
      this.put(k, x, z, k === 'planter' ? 1.5 : 0.62, 0.62, k === 'statue' ? 3 : k === 'tree' ? 0.1 : 0.8, k === 'cart' || k === 'statue', r.range(0, 6.28));
    }
  }

  room(k: Room, q: Zone) {
    const { r } = this;
    // No room is bigger than people can fill: planting takes up what is left.
    const most = { market: 34, night: 30, cafe: 23, garden: 40, pool: 40, sculpture: 34, amphi: 27, grove: 40, play: 22, chess: 15 }[k];
    let { hx, hz } = q;
    if (hx > most + 5) { const e = (hx - most) / 2; this.verge({ x: q.x - most - e, z: q.z, hx: e - 1.2, hz }); this.verge({ x: q.x + most + e, z: q.z, hx: e - 1.2, hz }); hx = most; } else if (hx > most) hx = most;
    if (hz > most + 5) { const e = (hz - most) / 2; this.verge({ x: q.x, z: q.z - most - e, hx, hz: e - 1.2 }); this.verge({ x: q.x, z: q.z + most + e, hx, hz: e - 1.2 }); hz = most; } else if (hz > most) hz = most;
    const { x, z } = q;
    if (k === 'market' || k === 'night') {
      const night = k === 'night', pitch = night ? 10.5 : 12.5, rows = Math.max(1, Math.floor((hz * 2) / pitch)), w = night ? 3.4 : 4.3, n = Math.floor((hx * 2 - 3) / w);
      for (let i = 0; i < rows; i++) {
        const cz = z - hz + (i + 0.5) * ((hz * 2) / rows);
        for (let j = 0; j < n; j++) {
          // A way through the middle of every long row.
          if (n > 9 && Math.abs(j - (n - 1) / 2) < 0.8) continue;
          const cx = x + (j - (n - 1) / 2) * w;
          for (const s of [-1, 1]) {
            if (r.chance(0.1)) { this.try(r.chance(0.5) ? 'crates' : 'barrels', cx, cz + s * 1.35, 0.9, 0.7, 1.1, true); continue; }
            this.try('stall', cx, cz + s * 1.45, w * 0.5 - (night ? 0.25 : 0.4), 1.15, 2.6, true, s > 0 ? 0 : Math.PI);
          }
        }
        for (const e of [-1, 1]) if (r.chance(0.6)) this.try('cart', x + e * (hx - 0.4), cz, 1.2, 0.7, 2.4, true, r.range(-0.4, 0.4), true);
        if (i) for (let j = -1; j <= 1; j++) this.put('string', x + j * hx * 0.66, cz - hz / rows, hx * 0.33, 0.1, night ? 4.4 : 4.8, false, 0);
      }
    } else if (k === 'cafe') {
      this.try('pavilion', x, z - hz + 4, 6.5, 3, 4, true, 0);
      const n = Math.floor((hx * 2) / 5.4), m = Math.floor((hz * 2 - 9) / 5.4);
      for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) if (r.chance(0.84)) this.try('table', x + (i - (n - 1) / 2) * 5.4 + r.range(-0.6, 0.6), z - hz + 12 + j * 5.4 + r.range(-0.6, 0.6), 1.1, 1.1, 0.8, false, r.range(0, 6.28));
      for (let j = 0; j <= m; j++) this.put('string', x, z - hz + 9.3 + j * 5.4, hx, 0.1, 5, false, 0);
      this.hem({ x, z, hx, hz });
    } else if (k === 'garden') {
      const n = Math.max(1, Math.round(hx / 11)), m = Math.max(1, Math.round(hz / 11)), w = hx / n, d = hz / m;
      for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) {
        const cx = x - hx + (2 * i + 1) * w, cz = z - hz + (2 * j + 1) * d, mid = (i + j) % 2 === 1;
        if (!this.free(cx, cz, w - 1.6, d - 1.6)) continue;
        if (mid && r.chance(0.6)) {
          // Water inside a border of flowers, with a jet at each corner bowing to the middle one.
          const a = w - 4.4, b = d - 4.4;
          this.put('pool', cx, cz, a, b, 0.5, true); this.put('jet', cx, cz, 0.6, 0.6, 3.6);
          for (const s of [-1, 1]) { this.put('jet', cx + s * a * 0.6, cz + b * 0.6, 0.2, 0.2, 1.7); this.put('jet', cx + s * a * 0.6, cz - b * 0.6, 0.2, 0.2, 1.7); this.put('bed', cx, cz + s * (b + 1.5), a + 1.8, 0.75, 0.3); this.put('bed', cx + s * (a + 1.5), cz, 0.75, b - 0.4, 0.3); this.put('urn', cx + s * (a + 1.5), cz + b + 1.5, 0.4, 0.4, 0.8); this.put('urn', cx + s * (a + 1.5), cz - b - 1.5, 0.4, 0.4, 0.8); }
        }
        else {
          this.put('lawn', cx, cz, w - 1.6, d - 1.6, 0.22);
          this.put('hedge', cx, cz - d + 2.1, w - 2.4, 0.45, 0.9, true); this.put('hedge', cx, cz + d - 2.1, w - 2.4, 0.45, 0.9, true);
          this.put('bed', cx - w * 0.45, cz, w * 0.22, d * 0.42, 0.3); this.put('bed', cx + w * 0.45, cz, w * 0.22, d * 0.42, 0.3);
          this.put(r.chance(0.5) ? 'statue' : 'tree', cx, cz, 0.7, 0.7, 2.6, false, r.range(0, 6.28));
        }
        if (i + 1 < n) this.put('bench', cx + w, cz + r.range(-2, 2), 1.1, 0.35, 0.5, false, r.chance(0.5) ? Math.PI / 2 : -Math.PI / 2);
      }
    } else if (k === 'pool') {
      const long = hx > hz, a = long ? hx : hz, b = Math.min(long ? hz : hx, 13), n = 2 * Math.round(a / 7);
      if (this.free(x, z, long ? a - 4 : b, long ? b : a - 4)) {
        this.put('pool', x, z, long ? a - 5 : b, long ? b : a - 5, 0.5, true);
        for (let i = 0; i < n; i++) for (const s of [-1, 1]) { const p = (i - (n - 1) / 2) * (((a - 7) * 2) / n); this.put('jet', x + (long ? p : s * b * 0.55), z + (long ? s * b * 0.55 : p), 0.3, 0.3, 2.2 + 1.6 * Math.cos((p / a) * 1.5)); }
        this.put('statue', x, z, 1.4, 1.4, 5.5, false, r.range(0, 6.28));
      }
      for (const s of [-1, 1]) for (let i = 0; i < n; i++) {
        const p = (i - (n - 1) / 2) * ((a * 2) / n), q2 = s * (b + 4), px = x + (long ? p : q2), pz = z + (long ? q2 : p), f = long ? toward(0, -s) : toward(-s, 0);
        if (i % 3 === 1) this.try('bench', px, pz, 1.1, 0.35, 0.5, false, f); else if (i % 3 === 0) this.try('tree', px, pz, 0.9, 0.9, 0.1); else this.try('lamp', px, pz, 0.2, 0.2, 4.2);
        const e = (long ? hz : hx) - b - 9;
        if (e > 2 && i % 2 === 0) this.try('lawn', x + (long ? p + a / n : s * (b + 8 + e / 2)), z + (long ? s * (b + 8 + e / 2) : p + a / n), long ? (a * 1.7) / n : e / 2, long ? e / 2 : (a * 1.7) / n, 0.35);
        if (e > 2 && i % 2 === 0) this.try('tree', x + (long ? p + a / n : s * (b + 8 + e / 2)), z + (long ? s * (b + 8 + e / 2) : p + a / n), 0.9, 0.9, 0.1);
      }
    } else if (k === 'sculpture') {
      const n = Math.max(1, Math.round(hx / 8)), m = Math.max(1, Math.round(hz / 8)), w = hx / n, d = hz / m;
      for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) {
        const cx = x - hx + (2 * i + 1) * w, cz = z - hz + (2 * j + 1) * d;
        if (!this.free(cx, cz, w - 1.4, d - 1.4)) continue;
        if ((i + j) % 2) { this.put('statue', cx, cz, 1.2, 1.2, r.range(3, 6.5), true, r.range(0, 6.28)); for (const s of [-1, 1]) this.put('bench', cx + s * (w - 2), cz, 1, 0.35, 0.5, false, toward(-s, 0)); }
        else { this.put('lawn', cx, cz, w - 1.4, d - 1.4, 0.4); for (let t = r.int(1, 3); t--;) this.put(r.chance(0.7) ? 'tree' : 'bush', cx + r.range(-0.6, 0.6) * w, cz + r.range(-0.6, 0.6) * d, 0.6, 0.6, 1.4); }
      }
    } else if (k === 'amphi') {
      const R = Math.min(hx, hz) - 1, a0 = r.pick([0, 1, 2, 3]) * (Math.PI / 2), fx = -Math.sin(a0), fz = Math.cos(a0), ox = x - fx * R * 0.35, oz = z - fz * R * 0.35;
      this.try('stage', ox, oz, 7.5, 4.5, 6, true, a0);
      for (let i = 0; i < 6; i++) {
        const rr = 10.5 + i * 1.7, n = 11;
        if (rr > R * 1.4) break;
        for (let j = 0; j < n; j++) {
          if (j === 2 || j === 8) continue;
          const b = a0 + ((j + 0.5) / n - 0.5) * 2.7;
          this.try('tier', ox - Math.sin(b) * rr, oz + Math.cos(b) * rr, (rr + 0.85) * (1.35 / n) * 1.02, 0.87, 0.42 * (i + 1), false, b);
        }
      }
      for (let j = 0; j < 9; j++) { const b = a0 + (j / 8 - 0.5) * 2.8, rr = 23.2; this.try(j % 2 ? 'tree' : 'flag', ox - Math.sin(b) * rr, oz + Math.cos(b) * rr, 0.6, 0.6, 0.1); }
    } else if (k === 'chess') {
      this.put('board8', x, z, 8, 8, 0.08);
      for (let i = 0; i < 18; i++) this.put('piece', x - 7 + 2 * r.int(0, 7), z - 7 + 2 * (i % 2 ? r.int(0, 3) : r.int(4, 7)), 0.45, 0.45, r.pick([1.1, 1.1, 1.5, 1.7, 1.9]), false, i % 2);
      for (const s of [-1, 1]) for (let i = -1; i <= 1; i++) { this.try('bench', x + i * 5, z + s * 11, 1.1, 0.35, 0.5, false, toward(0, -s)); this.try('tree', x + i * 6 + 2.5, z + s * 13.5, 0.9, 0.9, 0.1); }
    } else if (k === 'play') this.play({ x, z, hx, hz });
    else {
      const n = Math.round(hx / 4.2), m = Math.round(hz / 4.2);
      for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) {
        const cx = x + (i - (n - 1) / 2) * 8.4, cz = z + (j - (m - 1) / 2) * 8.4;
        if ((i + j) % 2 === 0) { if (this.try('lawn', cx, cz, 2.6, 2.6, 0.42)) this.put('tree', cx, cz, 0.9, 0.9, 0.1); } else if (r.chance(0.75)) this.try(r.pick(['table', 'bench', 'lamp', 'bench'] as const), cx, cz, 1, 0.9, 0.8, false, r.int(0, 3) * 1.5708);
      }
    }
  }
  /** Planted ground that takes up what a room leaves over. */
  verge(q: Zone) {
    if (q.hx < 1 || q.hz < 1) return;
    const { r } = this, long = q.hx > q.hz, a = long ? q.hx : q.hz, n = Math.max(1, Math.round(a / 7));
    for (let i = 0; i < n; i++) {
      const p = (i - (n - 1) / 2) * ((a * 2) / n), hw = a / n - 1.1, x = q.x + (long ? p : 0), z = q.z + (long ? 0 : p), hx = long ? hw : q.hx, hz = long ? q.hz : hw;
      if (!this.try('lawn', x, z, hx, hz, 0.4)) continue;
      const b = Math.min(hx, hz);
      if (b > 1.6) this.put('tree', x + r.range(-0.4, 0.4) * hx, z + r.range(-0.4, 0.4) * hz, 0.9, 0.9, 0.1);
      this.put('bed', x + r.range(-0.3, 0.3) * hx, z + (r.chance(0.5) ? -1 : 1) * hz * 0.6, hx * 0.55, Math.min(1.1, hz * 0.3), 0.5);
      for (let j = 0; j < Math.min(5, (hx * hz) / 9); j++) this.put('bush', x + r.range(-0.8, 0.8) * hx, z + r.range(-0.8, 0.8) * hz, 0.6, 0.6, r.range(0.7, 1.5));
    }
  }
  /** A low hedge round a room, with openings. */
  hem(q: Zone) {
    for (const s of [-1, 1]) for (const e of [-1, 1]) {
      this.try('hedge', q.x + e * (q.hx * 0.5 + 1.5), q.z + s * (q.hz + 0.7), q.hx * 0.5 - 1.5, 0.42, 1, true, 0, true);
      this.try('hedge', q.x + s * (q.hx + 0.7), q.z + e * (q.hz * 0.5 + 1.5), 0.42, q.hz * 0.5 - 1.5, 1, true, 0, true);
    }
  }
  play({ x, z, hx, hz }: Zone) {
    const { r } = this;
    this.put('mat', x, z, hx * 0.92, hz * 0.92, 0.06);
    this.try('slide', x - hx * 0.45, z - hz * 0.4, 2.6, 1.1, 3, true, r.range(0, 0.5)); this.try('swing', x + hx * 0.4, z - hz * 0.42, 3, 1, 2.8, false, 0); this.try('dome', x, z + hz * 0.38, 2.6, 2.6, 2, false, 0);
    if (hx > 14) { this.try('slide', x + hx * 0.55, z + hz * 0.45, 2.6, 1.1, 3, true, 2.4); this.try('swing', x - hx * 0.55, z + hz * 0.5, 3, 1, 2.8, false, 1.57); }
    for (const s of [-1, 1]) for (const e of [-1, 0, 1]) this.try('bench', x + e * hx * 0.6, z + s * hz * 0.98, 1.1, 0.35, 0.5, false, toward(0, -s));
    this.sail(x, z, hx);
  }
  sail(x: number, z: number, h: number) { this.put('sail', x + h * 0.1, z, Math.min(9, h * 0.6), Math.min(7, h * 0.5), 5.2, false, this.r.range(0, 1)); }

  // ---- Parks

  park() {
    const { o, r, look } = this, [x0, x1, z0, z1] = o.lot, ring = Math.min(o.lu, o.lv) * 0.24, clear = (x: number, z: number, e: number) => x - e > x0 + 2 && x + e < x1 - 2 && z - e > z0 + 2 && z + e < z1 - 2 && !onPath(o, x, z, e);
    // The middle, where the paths meet.
    const heart = r.weighted([['pavilion', 3], ['pool', 3], ['statue', 2]] as const);
    if (heart === 'pavilion') this.put('stage', 0, 0, 5, 5, 6, true, 0);
    else if (heart === 'pool') { this.put('pool', 0, 0, 5.5, 5.5, 0.6, true, 0.01); this.put('jet', 0, 0, 0.8, 0.8, 5); } else this.put('statue', 0, 0, 1.8, 1.8, 7, true, r.range(0, 6.28));
    // Between the paths, inside the ring and out, a different garden in each corner.
    const kinds = ['pond', 'play', 'beds', 'cafe', 'pond', 'meadow', 'court', 'beds'] as const, first = r.int(0, 7);
    for (let i = 0; i < 8; i++) {
      const a = 1.431 + (i % 4) * 1.5708, inner = i < 4, k = inner ? ring * 0.58 : ring + 21, x = Math.cos(a) * k, z = Math.sin(a) * k, e = Math.min(inner ? 9 : 13, x1 - 3 - x, x - x0 - 3, z1 - 3 - z, z - z0 - 3);
      if (e < 6) continue;
      const kind = e < 9 && kinds[(first + i * 3) % 8] === 'court' ? 'meadow' : kinds[(first + i * 3) % 8]!;
      if (kind === 'pond') {
        const n = 3;
        for (let j = 0; j < n; j++) { const b = r.range(0, 6.28); this.put('pool', x + Math.cos(b) * e * 0.32, z + Math.sin(b) * e * 0.32, e * r.range(0.45, 0.66), e * r.range(0.4, 0.6), 0.05 + j * 0.035, false, 0.02); }
        for (let j = 0; j < 20; j++) { const b = (j / 20) * 6.28 + r.range(-0.1, 0.1), l = e * r.range(0.86, 1.04); this.put(r.chance(0.45) ? 'reeds' : r.chance(0.6) ? 'rock' : 'bush', x + Math.cos(b) * l, z + Math.sin(b) * l, 0.5, 0.5, r.range(0.4, 1.2), false, r.range(0, 6.28)); }
        this.put('bench', x + Math.cos(a) * (e + 1.6), z + Math.sin(a) * (e + 1.6), 1.1, 0.35, 0.5, false, toward(-Math.cos(a), -Math.sin(a)));
      } else if (kind === 'play') this.play({ x, z, hx: e, hz: e });
      else if (kind === 'beds') for (let j = -2; j <= 2; j++) { const w = Math.sqrt(1 - (j / 3) ** 2) * e; this.put('bed', x, z + j * e * 0.34, w, e * 0.11, 0.35); if (Math.abs(j) === 1) for (const s of [-1, 1]) this.put('urn', x + s * (w + 1), z + j * e * 0.34, 0.5, 0.5, 0.8); }
      else if (kind === 'cafe') { this.put('pavilion', x, z - e * 0.55, 5, 2.6, 4, true); for (let j = 0; j < 9; j++) this.put('table', x + ((j % 3) - 1) * 5 + r.range(-0.5, 0.5), z + (Math.floor(j / 3) - 0.1) * 4.2, 1.1, 1.1, 0.8, false, r.range(0, 6)); this.put('string', x, z + 2, e * 0.9, 0.1, 4.6); this.put('string', x, z + 7, e * 0.9, 0.1, 4.6); }
      else if (kind === 'court') { this.put('board8', x, z, 8, 8, 0.1); for (let j = 0; j < 14; j++) this.put('piece', x - 7 + 2 * r.int(0, 7), z - 7 + 2 * (j % 2 ? r.int(0, 3) : r.int(4, 7)), 0.45, 0.45, r.pick([1.1, 1.1, 1.5, 1.9]), false, j % 2); }
      else for (let j = 0; j < 9; j++) this.put(r.chance(0.6) ? 'rug' : 'bush', x + r.range(-1, 1) * e, z + r.range(-1, 1) * e, 1, 0.8, r.range(0.5, 1), false, r.range(0, 6));
    }
    // Hedge all round with gates where the pavement meets a path, lamps and seats along the paths.
    for (let side = 0; side < 4; side++) {
      const along = side < 2, s = side & 1 ? 1 : -1, len = along ? z1 - z0 : x1 - x0, n = Math.floor(len / 9);
      for (let i = 0; i < n; i++) {
        const p = (along ? z0 : x0) + ((i + 0.5) / n) * len, q = along ? (s > 0 ? x1 : x0) - s * 1.1 : (s > 0 ? z1 : z0) - s * 1.1, x = along ? q : p, z = along ? p : q;
        if (!onPath(o, x, z, len / n / 2 + 0.4)) this.put('hedge', x, z, along ? 0.5 : len / n / 2, along ? len / n / 2 : 0.5, 1.15, true);
      }
    }
    for (let i = 0; i < 22; i++) {
      const a = (i / 22) * 6.2832, k = ring + (i % 2 ? 2.7 : -2.7), x = Math.cos(a) * k, z = Math.sin(a) * k;
      if (Math.min(Math.abs(x * 0.8 + z * 0.6 + Math.sin(z * 0.07) * 6), Math.abs(x * 0.6 - z * 0.8 + Math.sin(x * 0.06) * 7)) > 3) this.put(i % 2 ? 'lamp' : 'bench', x, z, i % 2 ? 0.2 : 1.1, 0.35, i % 2 ? 4.2 : 0.5, false, toward(Math.cos(a) * (i % 2 ? -1 : 1), Math.sin(a) * (i % 2 ? -1 : 1)));
    }
    // The two that cross are lit and seated as well.
    for (const [ux, uz, nx, nz, f] of [[0.6, -0.8, 0.8, 0.6, 0], [0.8, 0.6, 0.6, -0.8, 1]] as const) for (let i = -8; i <= 8; i++) {
      const t = i * 11.5, s = i % 2 ? 1 : -1, px = ux * t, pz = uz * t, off = f ? -7 * Math.sin(px * 0.06) : -6 * Math.sin(pz * 0.07), x = px + nx * (off + s * 2.7), z = pz + nz * (off + s * 2.7);
      if (Math.abs(t) < 9 || x < x0 + 3 || x > x1 - 3 || z < z0 + 3 || z > z1 - 3 || Math.abs(Math.hypot(x, z) - ring) < 4) continue;
      this.put(i % 3 ? 'lamp' : 'bench', x, z, i % 3 ? 0.2 : 1.1, 0.35, i % 3 ? 4.2 : 0.5, false, toward(-nx * s, -nz * s));
    }
    // Thickets: a few trees that grew up together, with shrubs at their feet.
    for (let i = 0; i < 11; i++) {
      const cx = r.range(x0 + 9, x1 - 9), cz = r.range(z0 + 9, z1 - 9);
      if (!clear(cx, cz, 5) || this.out.some((f) => f.k !== 'string' && Math.abs(f.x - cx) < f.hx + 5 && Math.abs(f.z - cz) < f.hz + 5)) continue;
      for (let j = 0; j < 9; j++) { const a = j * 2.4, l = 1.3 + j * 0.42; this.put(j % 3 ? 'bush' : 'tree', cx + Math.cos(a) * l, cz + Math.sin(a) * l, 0.6, 0.6, j % 3 ? r.range(0.8, 1.8) : 0); }
    }
    // The rest by a loose grid, so that no lawn is left bare: a tree, a shrub or two, a bed of flowers.
    const had = this.out.filter((f) => f.k !== 'string'), n = Math.round((x1 - x0) / 9.5), m = Math.round((z1 - z0) / 9.5);
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) {
      const x = x0 + ((i + r.range(0.15, 0.85)) / n) * (x1 - x0), z = z0 + ((j + r.range(0.15, 0.85)) / m) * (z1 - z0), room = (e: number) => clear(x, z, e) && !had.some((f) => Math.abs(f.x - x) < f.hx + e && Math.abs(f.z - z) < f.hz + e), k = r.next();
      if (k < 0.3 + 0.25 * look.green && room(1.6)) { this.put('tree', x, z, 0.5, 0.5, 0); if (r.chance(0.4)) this.put('bush', x + 1.1, z + r.range(-1, 1), 0.6, 0.6, r.range(0.6, 1.2)); }
      else if (k < 0.75 && room(2.8)) this.put('bed', x, z, 2.4, 1.1, 0.3, false, r.range(0, 3.14));
      else if (room(2)) for (let q = r.int(2, 3); q--;) this.put('bush', x + r.range(-1.2, 1.2), z + r.range(-1.2, 1.2), 0.6, 0.6, r.range(0.7, 1.6));
    }
  }

  // ---- Yards and lanes behind the street fronts

  /** Trees for blocks that are mostly garden. */
  grove(n: number) {
    const { o, r } = this, [x0, x1, z0, z1] = o.lot;
    for (let i = 0; i < n; i++) this.try('tree', r.range(x0 + 2, x1 - 2), r.range(z0 + 2, z1 - 2), 0.8, 0.8, 0.1, false, 0, true);
  }
  yards() {
    const { o, r, look, style } = this, [x0, x1, z0, z1] = o.lot, poor = style === 'patched' || look.temper === 'works';
    for (let i = 0; i < 80; i++) {
      const x = r.range(x0 + 2, x1 - 2), z = r.range(z0 + 2, z1 - 2);
      const k = r.weighted([['crates', poor ? 4 : 1.6], ['barrels', poor ? 3 : 0.8], ['skip', poor ? 1.6 : 0.7], ['cart', 1], ['tree', 1 + 2 * look.green], ['planter', 1 + 2 * look.green], ['table', style === 'clean' ? 2.5 : 1.4], ['bench', 1.4], ['washing', style === 'brass' || poor ? 1.8 : 0.3], ['tank', poor ? 1.4 : 0.4], ['bikes', 1], ['bush', 2 * look.green]] as const);
      const [hx, hz, t, solid] = ({ crates: [1.1, 0.8, 1.5, true], barrels: [0.9, 0.7, 1, true], skip: [1.6, 0.9, 1.4, true], cart: [1.2, 0.7, 2.4, true], tree: [0.7, 0.7, 0.1, false], planter: [1.5, 0.5, 0.6, false], table: [1.1, 1.1, 0.8, false], bench: [1, 0.35, 0.5, false], washing: [2.6, 0.3, 2.3, false], tank: [1.2, 1.2, 2.6, true], bikes: [1.9, 0.5, 1, true], bush: [0.6, 0.6, 1.2, false] } as const)[k];
      this.try(k, x, z, hx, hz, t, solid, r.int(0, 3) * 1.5707963, true);
    }
    const { yard = [], tries = 0 } = habit(look);
    for (let i = 0; i < tries && yard.length; i++) { const [k, , hx, hz, t, solid] = r.weighted(yard.map((q) => [q, q[1]] as const)); this.try(k, r.range(x0 + 4, x1 - 4), r.range(z0 + 4, z1 - 4), hx, hz, t, solid, r.int(0, 1) * 1.5707963, true); }
  }
}
type Room = 'market' | 'night' | 'cafe' | 'garden' | 'pool' | 'sculpture' | 'amphi' | 'grove' | 'play' | 'chess';

/** Everything that stands about in a block outside its buildings. The same every time it is asked. */
export function streetPlan(o: Block, look: CityLook, style: HullStyle): Fit[] {
  const all = planned(o, look, style);
  // Nobody leaves a bench on the steps of the railway, or a tree where people stand to look at something.
  const shut = o.plot ? (f: Fit) => f.t > 0.5 && inDoorway(o, f.x, f.z, 0.4) || f.k === 'tree' && inDoorway(o, f.x, f.z, 1.2) : null;
  return o.clear || shut ? all.filter((f) => !inClear(o.clear, f.x, f.z, 0.5) && !shut?.(f)) : all;
}
function planned(o: Block, look: CityLook, style: HullStyle): Fit[] {
  const p = new Plan(o, look, style, new Rng(hash32(o.key, 0x57ee)));
  p.pavements();
  furnish(p);
  // A park or a public building inside a quarter still has the other leg of its gates to stand on.
  if (o.host && !folkOf(o)) FORMS[o.host.people].gate(p, o.host);
  return p.out;
}
function furnish(p: Plan) {
  const { o } = p, z = o.zone;
  if (z?.civic === 'plot') { o.plot?.def.fit?.(p); return; }
  if (z?.civic && z.civic !== 'heart') { civicForm(z.civic, o.scheme!).fit?.(p, o.scheme!); return; }
  if (z?.enclave) { FORMS[z.enclave.people].fit?.(p, z.enclave, z.civic === 'heart'); if (z.civic === 'heart') { const g = gathering(o, p.out, z.enclave.people); if (g) p.put(`x:rite.${z.enclave.people}`, g.x, g.z, g.r - 0.8, g.r - 0.8, 0.1, false, g.a); } return; }
  if (o.kind === 'plaza') p.square();
  else if (o.kind === 'park') p.park();
  else if (o.kind === 'built' || o.kind === 'landmark') {
    if (o.lawn || o.kind === 'landmark') p.grove(o.kind === 'landmark' ? 26 : 34);
    p.yards();
  }
}

/** What of that a walker cannot pass through, as upright boxes in block metres, tops above the block's own ground. */
export function streetSolids(o: Block, look: CityLook, style: HullStyle): Solid[] {
  return streetPlan(o, look, style).filter((f) => f.solid).map((f) => {
    const c = Math.abs(Math.cos(f.a)), s = Math.abs(Math.sin(f.a));
    return { x: f.x, z: f.z, hx: c * f.hx + s * f.hz, hz: s * f.hx + c * f.hz, t: f.t };
  });
}

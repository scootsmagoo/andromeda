import * as THREE from 'three';
import type { Rgb } from '../../../../core/math';
import { Rng, hash32 } from '../../../../core/rng';
import { seatOf } from '../../../../render/civic/live';
import type { PlanetBody } from '../../../../render/planet';
import { muralCell, MURALS, YOU } from '../../../../render/steads/streets-sheet';
import * as K from '../../../../render/steads/streets-kit';
import { Mat, Soup } from '../../../../render/streetkit';
import type { Block, CityLayout } from '../../../../universe/citylayout';
import type { Vol } from '../../../../universe/cityvol';
import type { Culture, Dish } from '../../../../universe/culture';
import { HOOD, SORT, annals, catNames, front, hoodOf, pitches, roofRoute, garden, bell, wareOf, slots, type CatSort, type Figure, type Hood, type Pitch, type Plank, type Route, type Shift, type Slot } from '../../../../universe/streets';
import { Ground } from '../../../towns/enclave-ground';

/** One block as the streets see it: what has been put out on it, where its walls and roofs can be used, and how to get about on it. */
type V3 = THREE.Vector3;
const V = () => new THREE.Vector3(), d3: [number, number, number] = [0, 0, 0], q = V();
export interface Ware { paint: K.Paint; mat: THREE.Material; culture: Culture; cats: CatSort; figures: readonly Figure[]; seed: number; lean: boolean; /** Whether the street had the player painted on this block. */ wall(o: Block): boolean }
export interface Solid { x: number; z: number; a: number; hx: number; hz: number; t: number; b: number }
export interface Wall { x: number; z: number; /** Out from it. */ fx: number; fz: number; wide: number; top: number; low: number; /** On to the street, or round the back. */ street: boolean }
export interface CatSpot { x: number; z: number; y: number; a: number; n: number }
const SHIFTS: readonly Shift[] = ['always', 'day', 'late', 'night'];
export const dishOf = (c: Culture, p: Pitch): Dish => c.dishes[p.seed % c.dishes.length]!;
/** What each kind of busker carries: see music.ts. */
export const BANDS = ['drums', 'harp', 'horn', 'box', 'strings', 'thumb', 'flute', 'ska'] as const;
export type Band = (typeof BANDS)[number];
const LOCAL: Record<string, Band> = { 'bone flute': 'flute', 'two-string': 'strings', 'kettle drum': 'drums', 'glass harp': 'harp', squeezebox: 'box', 'nose whistle': 'ska', 'long horn': 'horn', 'thumb piano': 'thumb' };
/** No two on neighbouring blocks play the same, and one in four plays what everybody here grew up with. */
export const bandOf = (o: Block, c: Culture, p: Pitch): Band => (p.seed % 4 === 0 ? LOCAL[c.music] ?? 'strings' : BANDS[(((o.cx + o.cy * 3) % 8) + 8) % 8]!);

export class Patch {
  readonly G: Ground; readonly hood: Hood; readonly R: number; readonly group = new THREE.Group(); readonly solids: Solid[] = []; readonly lamps: PlanetBody['lamps'] = [];
  list: Pitch[] = []; spare: Slot[] = []; walls: Wall[] = []; route: Route | null = null; cats: CatSpot[] = []; mural: { wall: Wall; n: number; x: number; z: number } | null = null; ready = false; meshes: Partial<Record<Shift, THREE.Mesh>> = {};
  private det: number; private g: number; private geos: THREE.BufferGeometry[] = []; private inv: THREE.Matrix4; /** Pavement outside each side of the lot: how far out one walks. */ private out = 1.6;
  constructor(readonly L: CityLayout, readonly o: Block, readonly body: PlanetBody, readonly w: Ware) {
    this.R = body.def.radius; this.G = new Ground(L, o, body); this.hood = hoodOf(o, w.seed); this.g = o.eu[0] * o.ev[0] + o.eu[1] * o.ev[1] + o.eu[2] * o.ev[2]; this.det = 1 / (1 - this.g * this.g);
    this.group.matrixAutoUpdate = false; this.group.matrix.copy(seatOf(o, this.R, 0, 0)); this.inv = this.group.matrix.clone().invert(); body.group.add(this.group);
  }
  /** Block metres of a point in planet axes: x, height over the block, z. */
  local(p: V3, out = q): V3 { const { o, R, g } = this, l = p.length(), s = R / l, X = p.x * s - o.dir[0] * R, Y = p.y * s - o.dir[1] * R, Z = p.z * s - o.dir[2] * R, a = X * o.eu[0] + Y * o.eu[1] + Z * o.eu[2], b = X * o.ev[0] + Y * o.ev[1] + Z * o.ev[2]; return out.set((a - g * b) * this.det, l - R - o.ground, (b - g * a) * this.det); }
  /** Planet axes of a spot, `y` metres over the block's own level. */
  at(x: number, y: number, z: number, out = V()): V3 { const { o, R } = this; return out.set(o.dir[0] * R + o.eu[0] * x + o.ev[0] * z, o.dir[1] * R + o.eu[1] * x + o.ev[1] * z, o.dir[2] * R + o.eu[2] * x + o.ev[2] * z).setLength(R + o.ground + y); }
  way(x: number, z: number, out = V()): V3 { const { o } = this; return out.set(o.eu[0] * x + o.ev[0] * z, o.eu[1] * x + o.ev[1] * z, o.eu[2] * x + o.ev[2] * z).normalize(); }
  /** Ground there, metres over the block's level. */
  high(x: number, z: number) { return this.G.high(x, z) - this.o.ground; }
  /** The same, in the flat frame the meshes are in. */
  private flat(x: number, y: number, z: number) { return this.at(x, y, z, q).applyMatrix4(this.inv).y; }
  /** A place on a pitch: across, up and out from its middle. */
  on(p: Pick<Pitch, 'x' | 'z' | 'a'>, x: number, z: number): [number, number] { const c = Math.cos(p.a), s = Math.sin(p.a); return [p.x + x * c - z * s, p.z + x * s + z * c]; }

  // ---- Getting about: round the block on the pavement

  private get ringBox() { const [x0, x1, z0, z1] = this.o.lot, e = this.out; return [x0 - e, x1 + e, z0 - e, z1 + e] as const; }
  get ring() { const [a, b, c, d] = this.ringBox; return 2 * (b - a + d - c); }
  /** So many metres round. */
  round(s: number): [number, number] { const [a, b, c, d] = this.ringBox, W = b - a, D = d - c, l = 2 * (W + D); s = ((s % l) + l) % l; return s < W ? [a + s, c] : s < W + D ? [b, c + s - W] : s < 2 * W + D ? [b - (s - W - D), d] : [a, d - (s - 2 * W - D)]; }
  nearest(x: number, z: number): number { const [a, b, c, d] = this.ringBox, W = b - a, D = d - c, X = Math.min(b, Math.max(a, x)), Z = Math.min(d, Math.max(c, z)), e = [Math.abs(z - c), Math.abs(x - b), Math.abs(z - d), Math.abs(x - a)], k = e.indexOf(Math.min(...e)); return k === 0 ? X - a : k === 1 ? W + Z - c : k === 2 ? W + D + b - X : 2 * W + D + d - Z; }
  free(ax: number, az: number, bx: number, bz: number, r = 0.35) { const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 1.2); for (let i = 1; i < n; i++) if (!this.G.clear(ax + ((bx - ax) * i) / n, az + ((bz - az) * i) / n, r, false)) return false; return true; }
  /** Straight there if nothing is in the way, or else out to the pavement, round, and in again. */
  path(ax: number, az: number, bx: number, bz: number): [number, number][] {
    if (this.free(ax, az, bx, bz)) return [[bx, bz]];
    const l = this.ring, s = this.nearest(ax, az), e = this.nearest(bx, bz), d = ((((e - s) % l) + l * 1.5) % l) - l / 2, n = Math.ceil(Math.abs(d) / 6), out: [number, number][] = []; for (let i = 0; i <= n; i++) out.push(this.round(s + (d * i) / (n || 1))); out.push([bx, bz]); return out;
  }

  // ---- Building it

  *build(): Generator<void, void> {
    const { o, w, G, hood } = this, kin = hood.q === 'kin'; yield;
    if (o.kind === 'port' || o.kind === 'landmark' || o.ruins?.length) { this.ready = true; return; }
    const all = kin ? [] : yield* slots(o, (x, z, r) => G.clear(x, z, r)); yield;
    this.list = pitches(o, hood.q, all); for (const p of this.list) for (let i = 0; i < p.n; i++) G.take(p.x + Math.cos(p.a) * i * 4.6, p.z + Math.sin(p.a) * i * 4.6, p.r + 0.6);
    this.spare = all.filter((s) => s.r >= 1.6 && !this.list.some((p) => Math.hypot(p.x - s.x, p.z - s.z) < p.r + 2.4 + (p.n - 1) * 4.6)); yield;
    yield* this.look(); if (!kin) { this.route = yield* roofRoute(o, (x, z, r) => !o.vols.some((v) => v.b < 2.4 && v.t > 0.45 && Math.abs(x - v.x) < v.hx + r && Math.abs(z - v.z) < v.hz + r) && !G.fits.some((f) => f.solid && Math.abs(x - f.x) < 9 && Math.hypot(x - f.x, z - f.z) < Math.max(f.hx, f.hz) + r)); yield; }
    const soups = Object.fromEntries(SHIFTS.map((s) => { const g = new Soup(); g.block(0, 0, 0, [1, 0, 0], [0, 0, 1], [0, 1, 0]); return [s, g]; })) as Record<Shift, Soup>;
    for (const p of this.list) { this.draw(soups, p); yield; }
    yield* this.hang(soups.always); if (this.route) { this.roofs(soups.always, this.route); yield; }
    for (const s of SHIFTS) { const g = soups[s].build(130); if (g) { this.geos.push(g); const m = new THREE.Mesh(g, w.mat); m.matrixAutoUpdate = false; m.castShadow = s !== 'night'; m.receiveShadow = true; m.visible = false; this.group.add(m); this.meshes[s] = m; } yield; }
    this.seatCats(); this.ready = true;
  }
  private draw(S: Record<Shift, Soup>, p: Pitch) {
    const { w, o } = this, P = w.paint, r = new Rng(p.seed), g = S[SORT[p.k].on], y = this.flat(p.x, this.high(p.x, p.z), p.z), solid = (x: number, z: number, hx: number, hz: number, t: number) => { const [X, Z] = this.on(p, x, z); this.solids.push({ x: X, z: Z, a: p.a, hx, hz, t: this.high(p.x, p.z) + t, b: this.high(p.x, p.z) - 1 }); };
    g.at(p.x, p.z, p.a, y); const seat = (x: number, z: number) => { const [X, Z] = this.on(p, x, z); g.at(X, Z, p.a, this.flat(X, this.high(X, Z), Z)); };
    const lamp = (x: number, h: number, z: number, k = 1.5, reach = 8) => { const [X, Z] = this.on(p, x, z); this.lamps.push({ pos: this.at(X, this.high(X, Z) + h, Z), rgb: [k, k * 0.66, k * 0.34], reach }); };
    switch (p.k) {
      case 'food': K.food(g, r, P, dishOf(w.culture, p).kind); solid(0, 0.62, 1.55, 0.35, 0.95); lamp(0, 2, 1.1); break;
      case 'market': for (let i = 0; i < p.n; i++) { seat(i * 4.6, 0); K.stall(g, r, P, i + (p.seed % 5), wareOf(p.seed, i)); solid(i * 4.6, 0.5, 1.75, 0.45, 0.85); } break;
      case 'busker': { K.busker(g, r, P); K.instrument(g, P, bandOf(o, w.culture, p)); break; }
      case 'chess': seat(-1.3, 0); K.gameTable(g, r, P); seat(1.3, 0.3); K.gameTable(g, r, P); solid(-1.3, 0, 0.42, 0.42, 0.75); solid(1.3, 0.3, 0.42, 0.42, 0.75); break;
      case 'speaker': K.soapbox(g, r, P); solid(0, 0, 0.45, 0.36, 0.42); break;
      case 'statue': K.statue(g, r, P, this.figure); solid(0, 0, 0.85, 0.85, 1.48); break;
      case 'fountain': K.fountain(g, r, P); solid(0, 0, 1.55, 1.55, 0.6); break;
      case 'shrine': K.shrine(g, r, P); solid(0, -0.3, 0.6, 0.45, 0.9); lamp(0, 1.3, 0.5, 0.8, 5); break;
      case 'piano': K.piano(g, r, P); solid(0, 0.1, 0.76, 0.42, 1.2); break;
      case 'board': K.board(g, r, P); solid(0, 0, 0.9, 0.1, 2); break;
      case 'barber': K.barber(g, r, P); solid(-1.05, -0.55, 0.32, 0.24, 0.9); break;
      case 'painter': K.easel(g, r, P); solid(0, 0.1, 0.35, 0.3, 1.6); break;
      case 'books': K.bookCart(g, r, P); solid(0, 0, 1.12, 0.34, 1.7); break;
      case 'mender': K.bench(g, r, P); solid(0, 0.5, 1.05, 0.34, 0.82); break;
      case 'puppets': K.puppets(g, r, P); solid(0, -0.3, 0.78, 0.5, 1.3); lamp(0, 1.5, 0.8, 0.9, 6); break;
      case 'teller': K.tent(g, r, P); solid(0, 0.2, 0.45, 0.45, 0.72); lamp(0, 1.1, 0.5, 1, 6); break;
      case 'brazier': K.brazier(g, r, P); solid(0, 0, 0.34, 0.34, 0.8); lamp(0, 1.1, 0, 2.2, 10); break;
      case 'plot': K.plot(g, r, P); solid(0, 0, 1.8, 1.3, 0.3); break;
      case 'cargo': K.cargo(g, r, P); solid(-0.1, -1.0, 1.85, 0.42, 1.4); lamp(2, 3.3, -0.6, 1.6, 10); break;
      case 'wrestle': K.barrelTable(g, r, P); solid(0, 0, 0.42, 0.42, 1); lamp(1.3, 0.5, -0.7, 0.9, 6); break;
      case 'debate': K.busker(g, r, P); K.stool(g, P.own[0]!, 1.4, 1.2); K.stool(g, P.own[1]!, -1.5, 1.4); K.stool(g, P.own[2]!, 0.3, 2.0); break;
      case 'scrap': K.scrap(g, r, P); solid(0, -0.5, 0.5, 0.5, 2); break;
      case 'cats': K.catCourt(g, r, P); solid(-0.25, -0.55, 0.95, 0.36, 0.6); break;
      case 'dice': K.rug(g, r, P); lamp(0.6, 0.4, -0.3, 1, 6); break;
      case 'flowers': K.flowers(g, r, P); solid(0, 0.05, 1.45, 0.75, 0.6); break;
    }
  }
  /** Whoever stands on the corner. The same six all over the world; neighbours have different ones. */
  get figure(): Figure { return this.w.figures[(((this.o.cx * 2 + this.o.cy * 3) % 6) + 6) % 6]!; }

  private *look(): Generator<void, void> {
    const { o } = this, [x0, x1, z0, z1] = o.lot, inside = (x: number, z: number, y: number, me: Vol) => o.vols.some((v) => v !== me && v.b < y && v.t > y && Math.abs(v.x - x) < v.hx && Math.abs(v.z - z) < v.hz); let n = 0;
    for (const v of o.vols) {
      if (v.n !== 4 || v.taper < 0.98 || v.t - v.b < 5 || v.bare || v.hx < 2 || v.hz < 2) continue;
      for (const [fx, fz] of [[0, 1], [0, -1], [1, 0], [-1, 0]] as const) {
        if (++n % 12 === 0) yield; const x = v.x + fx * v.hx, z = v.z + fz * v.hz, wide = fx ? v.hz : v.hx, y = Math.max(v.b + 1.5, 4.5); if (y > v.t - 1 || inside(x + fx * 0.8, z + fz * 0.8, y, v)) continue;
        const e = 3.2; this.walls.push({ x, z, fx, fz, wide, top: v.t, low: v.b, street: x + fx * e < x0 || x + fx * e > x1 || z + fz * e < z0 || z + fz * e > z1 });
      }
    }
  }
  private *hang(g: Soup): Generator<void, void> {
    const { w, o, hood, walls } = this, P = w.paint, r = new Rng(hash32(o.key, 0x3a5)), { q } = hood, base = this.flat(0, 0, 0), many = { old: 1, docks: 0.6, market: 0.7, works: 0.4, students: 0.7, hill: 0.15, middle: 0.35, kin: 0.5 }[q];
    // Lines go where two walls look at each other.
    let lines = 0, seen = 0; g.at(0, 0, 0, base);
    for (let i = 0; i < walls.length && lines < 9 * many; i++) for (let j = i + 1; j < walls.length && lines < 9 * many; j++) {
      if (++seen % 3000 === 0) yield; const a = walls[i]!, b = walls[j]!; if (a.fx + b.fx || a.fz + b.fz) continue;
      const gap = a.fx ? (b.x - a.x) * a.fx : (b.z - a.z) * a.fz; if (gap < 3 || gap > 15) continue;
      const lo = a.fx ? Math.max(a.z - a.wide, b.z - b.wide) : Math.max(a.x - a.wide, b.x - b.wide), hi = a.fx ? Math.min(a.z + a.wide, b.z + b.wide) : Math.min(a.x + a.wide, b.x + b.wide), top = Math.min(a.top, b.top) - 0.8, low = Math.max(a.low, b.low, 3.6) + 0.6; if (hi - lo < 1.5 || top < low || !r.chance(0.3 + many * 0.6)) continue;
      const n = 1 + (r.chance(0.5) ? 1 : 0); for (let k = 0; k < n; k++) { const t = r.range(lo + 0.5, hi - 0.5), y = Math.min(top, low + k * 2.9 + r.range(0, 1.2)); if (a.fx) K.washing(g, r, P, a.x, t, b.x, t, y); else K.washing(g, r, P, t, a.z, t, b.z, y); lines++; } yield;
    }
    // Windows with something growing in them, on the walls that have none to speak of.
    let bays = 0; const most = { hill: 16, old: 13, students: 7, market: 8, middle: 6, docks: 3, works: 2, kin: 0 }[q];
    for (const v of walls) { if (bays >= most || v.street || v.wide < 1.7) continue; for (let t = -v.wide + 1.5; t < v.wide - 1.3 && bays < most; t += 2.9) for (let y = Math.max(v.low + 1.9, 4.9); y < Math.min(v.top - 1.4, 11.5) && bays < most; y += 3.4) { if (!r.chance(0.55)) continue; g.at(v.x + (v.fz ? t : 0), v.z + (v.fx ? t : 0), Math.atan2(-v.fx, v.fz), base); K.windowBay(g, r, P, y); bays++; } yield; }
    // One wall in most blocks was given to somebody with a ladder and an idea.
    yield; const wide = walls.filter((v) => !v.street && v.wide > 4 && v.top > 7.4 && v.low < 1).sort((a, b) => b.wide - a.wide).slice(0, 24); let fits: Wall | undefined; for (const v of wide) { if (!fits && this.G.clear(v.x + v.fx * 3.4, v.z + v.fz * 3.4, 1, false)) fits = v; yield; } const big = fits ?? walls.filter((v) => v.wide > 4.4 && v.top > 11.5 && v.low < 5)[0];
    if (big && (r.chance(q === 'hill' ? 0.5 : 0.85) || w.wall(o))) { const y0 = big.street ? Math.max(6.2, big.low + 0.6) : 1.1, hw = Math.min(5.6, big.wide - 0.5, ((big.top - y0 - 0.5) / 2) * 1.6), hh = hw / 1.6, n = w.wall(o) ? YOU : (((o.cx + o.cy * 2) % MURALS) + MURALS) % MURALS, x = big.x + big.fx * 0.09, z = big.z + big.fz * 0.09; g.at(x, z, Math.atan2(-big.fx, big.fz), base); const c = P.own[n % 3]!, e = P.own[(n + 1) % 3]!, lift = (q: Rgb): Rgb => [Math.min(0.85, q[0] * 1.5 + 0.06), Math.min(0.85, q[1] * 1.5 + 0.06), Math.min(0.85, q[2] * 1.5 + 0.06)]; g.use(Mat.Poster, lift(e), lift(c), 0.12); g.sign(0, y0 + hh, 0, hw, hh, muralCell(n)); this.mural = { wall: big, n, x: big.x + big.fx * 2.4, z: big.z + big.fz * 2.4 }; }
  }
  private roofs(g: Soup, R: Route) {
    const P = this.w.paint, r = new Rng(hash32(this.o.key, 0x100f)), base = this.flat(0, 0, 0); g.at(0, 0, 0, base); K.ladder(g, P, R); for (const p of R.planks) K.plank(g, P, p);
    const mid = garden(R), end = bell(R); g.at(mid.x, mid.z, 0, base + mid.t); K.roofGarden(g, r, P, mid); if (end !== mid) { g.at(end.x, end.z, 0, base + end.t); K.roofBell(g, P); }
    this.lamps.push({ pos: this.at(mid.x, mid.t + 2, mid.z), rgb: [1.5, 1, 0.55], reach: 9 });
  }
  private seatCats() {
    const r = new Rng(hash32(this.o.key, 0xca75)), n9 = HOOD * HOOD, here = (((this.o.cx % HOOD) + HOOD) % HOOD) * HOOD + (((this.o.cy % HOOD) + HOOD) % HOOD), at = new Set<number>(); void catNames;
    const court = this.list.find((p) => p.k === 'cats'), free = this.list.filter((p) => p.k === 'food' || p.k === 'brazier' || p.k === 'statue' || p.k === 'books');
    // Seven to a neighbourhood of nine blocks; each keeps to its own.
    for (let n = 0; n < 7; n++) { if (hash32(this.hood.seed, n, 0xca7) % n9 !== here) continue; at.add(n); const c = court && at.size === 1 ? court : r.pick(free.length ? free : this.list.length ? this.list : [null]); if (!c) continue; const s = r.chance(0.5) ? 1 : -1, [x, z] = c === court ? this.on(c, 0.15, -0.5) : this.on(c, s * (c.r + 0.25), r.range(0.2, 1)); this.cats.push({ x, z, y: this.high(x, z) + (c === court ? 0.72 : 0), a: c.a + r.range(-0.8, 0.8), n }); }
  }

  // ---- What it is to walk into

  collide(p: V3, r: number, shift: (k: Shift) => boolean) {
    const l = this.local(p); let hit = false;
    for (const [i, s] of this.solids.entries()) { if (l.y > s.t - 0.1 || l.y < s.b) continue; const dx = l.x - s.x, dz = l.z - s.z; if (Math.abs(dx) + Math.abs(dz) > s.hx + s.hz + r + 1) continue; if (!shift(this.of(i))) continue; const c = Math.cos(s.a), n = Math.sin(s.a), u = dx * c + dz * n, v = -dx * n + dz * c, X = s.hx + r - Math.abs(u), Z = s.hz + r - Math.abs(v); if (X <= 0 || Z <= 0) continue; const U = X < Z ? Math.sign(u || 1) * (s.hx + r) : u, W = X < Z ? v : Math.sign(v || 1) * (s.hz + r); l.x = s.x + U * c - W * n; l.z = s.z + U * n + W * c; hit = true; }
    if (hit) this.at(l.x, l.y, l.z, p);
  }
  private owner: Shift[] | null = null;
  private of(i: number): Shift { this.owner ??= this.solids.map((s) => { let b: Pitch | null = null, d = 1e9; for (const p of this.list) for (let k = 0; k < p.n; k++) { const e = Math.hypot(p.x + Math.cos(p.a) * k * 4.6 - s.x, p.z + Math.sin(p.a) * k * 4.6 - s.z); if (e < d) { d = e; b = p; } } return b ? SORT[b.k].on : 'always'; }); return this.owner[i]!; }
  /** Planks, for whoever is at their height. */
  floor(p: V3): number {
    if (!this.route) return -Infinity; const l = this.local(p); if (l.y < 4) return -Infinity; let f = -Infinity;
    for (const k of this.route.planks) { const h = on(k, l.x, l.z); if (h !== null && h < l.y + 0.8 && h > f) f = h; }
    return f + this.o.ground;
  }
  dispose() { this.group.removeFromParent(); for (const g of this.geos) g.dispose(); for (const l of this.lamps) { const i = this.body.lamps.indexOf(l); if (i >= 0) this.body.lamps.splice(i, 1); } }
}
/** Height of a plank under a spot, or null beside it. */
export function on(k: Plank, x: number, z: number): number | null { const dx = k.bx - k.ax, dz = k.bz - k.az, l2 = dx * dx + dz * dz, t = ((x - k.ax) * dx + (z - k.az) * dz) / l2; if (t < 0 || t > 1) return null; const e = Math.abs((x - k.ax) * dz - (z - k.az) * dx) / Math.sqrt(l2); return e > 0.72 ? null : k.ay + (k.by - k.ay) * t + 0.1; }
export { d3, front, annals };

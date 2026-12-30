import { faceDir } from '../universe/cubesphere';
import { AVENUE, DISTRICT, PAD_RADIUS, Skin, roadHalf, walkWidth, type Block, type CityLayout, type Vol } from '../universe/citylayout';
import { gridAt, railed } from '../universe/citymap';
import { SHAPE, outof } from '../universe/colonyplan';
import { planQuarter, type House } from '../universe/quarter';
import { streetPlan } from '../universe/streetplan';
import type { Vec3 } from '../core/math';

/** The town in ink: blocks painted once into small canvases, and laid down turned and scaled as often as anybody likes. */

const INK = {
  land: '#1e2229', sea: '#1d4058', block: '#2a2e38', lawn: '#2a3a32', walk: '#363a45', square: '#4b463d', park: '#2f5840', path: '#8f9a78', water: '#3a7ba6', deck: '#34445a', pad: '#8db6d8', quarter: '#40372c',
  street: '#777b86', avenue: '#a09d99', boulevard: '#cabfa9', rail: '#3a3d47', house: '#a07a50', shade: 'rgba(9,10,14,0.42)', bush: '#4a8558', brick: '#c79a64',
} as const;
const road = (line: number) => (line % DISTRICT === 0 ? INK.boulevard : line % AVENUE === 0 ? INK.avenue : INK.street);
const mix = (a: readonly number[], b: readonly number[], t: number) => `rgb(${a.map((v, i) => Math.round(v + (b[i]! - v) * t)).join()})`;
/** Roofs by height: low ones nearly the colour of the block, towers pale. */
const ROOF = Array.from({ length: 24 }, (_, i) => mix([66, 71, 84], [150, 157, 173], Math.pow(i / 23, 0.8)));
const GOLD = Array.from({ length: 24 }, (_, i) => mix([124, 98, 62], [242, 202, 136], i / 23));
const tone = (t: number) => Math.min(23, Math.floor(Math.sqrt(Math.max(0, t) / 260) * 24));
type Ink = CanvasRenderingContext2D;

/** Outline of a prism seen from above. */
function outline(c: Ink, v: Vol, dx = 0, dz = 0) {
  if (v.n === 4 || v.n === 5) return c.rect(v.x - v.hx + dx, v.z - v.hz + dz, v.hx * 2, v.hz * 2);
  if (v.n > 8) { c.moveTo(v.x + v.hx + dx, v.z + dz); return c.ellipse(v.x + dx, v.z + dz, v.hx, v.hz, 0, 0, 6.2832); }
  const k = 1 / Math.cos(Math.PI / v.n);
  for (let i = 0; i < v.n; i++) { const a = ((i + 0.5) / v.n) * 6.2832, x = v.x + Math.cos(a) * v.hx * k + dx, z = v.z + Math.sin(a) * v.hz * k + dz; if (i) c.lineTo(x, z); else c.moveTo(x, z); }
  c.closePath();
}
const box = (c: Ink, x0: number, z0: number, x1: number, z1: number, r = 0) => { c.beginPath(); if (r) c.roundRect(x0, z0, x1 - x0, z1 - z0, r); else c.rect(x0, z0, x1 - x0, z1 - z0); c.fill(); };

/** Houses that stand at angles of their own: an old quarter, or a colony. Metres, any axes. */
export function houses(c: Ink, list: readonly House[], ready: (h: House) => boolean = () => true) {
  for (const pass of [0, 1, 2]) for (const h of list) {
    const s = SHAPE[h.k], tree = h.k === 'tree', green = h.k === 'garden' || tree, flat = h.k === 'pad' || h.k === 'garden';
    if (h.k === 'lamp' || pass !== (flat ? 0 : tree ? 2 : 1)) continue;
    const at = (x: number, z: number, first = false, d = 0) => { const [a, b] = outof(h, x, z); if (first) c.moveTo(a + d, b + d); else c.lineTo(a + d, b + d); };
    const plan = (d = 0) => { c.beginPath(); if (tree) c.arc(h.x + d, h.z + d, 2.6, 0, 7); else if (s.round) c.arc(h.x + d, h.z + d, s.hw, 0, 7); else { at(-s.hw, -s.hd, true, d); at(s.hw, -s.hd, false, d); at(s.hw, s.hd, false, d); at(-s.hw, s.hd, false, d); c.closePath(); } };
    c.globalAlpha = ready(h) ? 1 : 0.4;
    if (!flat) { c.fillStyle = INK.shade; plan(1); c.fill(); }
    c.fillStyle = h.k === 'pad' ? INK.deck : tree ? INK.bush : green ? INK.park : h.v || h.k === 'post' || h.k === 'market' || h.k === 'canteen' ? INK.brick : h.k === 'statue' ? '#e6d6b4' : INK.house;
    plan(); c.fill();
    if (h.k === 'pad') { c.strokeStyle = INK.pad; c.lineWidth = 1.6; c.stroke(); }
    c.globalAlpha = 1;
  }
}

/** One block or several, on a canvas with a little spare all round so that neighbours overlap. */
interface Tile { can: HTMLCanvasElement; /** The town as it was when painted. */ version: number; used: number }
/** Sizes of tile, by how large a block is on the screen: blocks along a side, pixels to a block, and up to what size they will do. */
const LODS = [{ n: 8, px: 30, upto: 38 }, { n: 4, px: 96, upto: 118 }, { n: 1, px: 320, upto: Infinity }] as const;
/** Share of a tile that is spare on each side. */
const SPARE = 1 / 64;
/** Most pixels to keep. About 60 MB. */
const KEEP = 15e6;

/** Something the map can point to that belongs to the ground: ports, quarters, landmarks. */
export interface Fixture { kind: 'port' | 'quarter' | 'landmark'; face: number; x: number; y: number; key: number }

export class Atlas {
  private tiles = new Map<string, Tile>();
  private want: { k: string; lod: number; face: number; x: number; y: number; far: number }[] = [];
  private turn = 0;
  private held = 0;
  readonly fixtures = new Map<number, Fixture>();
  /** Metres to a block. */
  readonly S: number;
  /** Goes up when something new has been painted. */
  fresh = 0;

  /** `seed` is the planet's own, which the quarters are planned from: see game/downtown.ts. */
  constructor(readonly L: CityLayout, private seed: number, private wet: boolean, private quarterSeed: (planet: number, block: number) => number) {
    this.S = (L.R * Math.PI * 0.5) / L.N;
  }

  /** Lays the ground out under a view. `lens` says where it is seen from. Asks for tiles that are missing; `work` paints them. */
  draw(c: Ink, lens: Lens, w: number, h: number) {
    const { L } = this, N = L.N;
    this.turn++;
    this.want.length = 0;
    c.fillStyle = INK.land;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.fillRect(0, 0, w, h);
    if (L.empty) return;
    c.imageSmoothingEnabled = true;
    const o = lens.o, l = Math.hypot(o.x, o.y, o.z), x = o.x / l, y = o.y / l, z = o.z / l, e = 0.25 / N;
    for (let face = 0; face < 6; face++) {
      if (!gridAt(N, face, x, y, z, at)) continue;
      const gx = at.x, gy = at.y, u = (gx * 2) / N - 1, v = (gy * 2) / N - 1;
      if (Math.abs(u) > 1.6 || Math.abs(v) > 1.6) continue;
      // How a step of one block along each street shows on the screen.
      faceDir(face, u - e, v, p); faceDir(face, u + e, v, q);
      const k = l / (e * N), ux = (q[0] - p[0]) * k, uy = (q[1] - p[1]) * k, uz = (q[2] - p[2]) * k;
      faceDir(face, u, v - e, p); faceDir(face, u, v + e, q);
      const vx = (q[0] - p[0]) * k, vy = (q[1] - p[1]) * k, vz = (q[2] - p[2]) * k, s = lens.s, R = lens.r, D = lens.d;
      const a = (ux * R.x + uy * R.y + uz * R.z) * s, b = (ux * D.x + uy * D.y + uz * D.z) * s, cc = (vx * R.x + vy * R.y + vz * R.z) * s, d = (vx * D.x + vy * D.y + vz * D.z) * s, det = a * d - b * cc;
      if (Math.abs(det) < 1e-9) continue;
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      for (let i = 0; i < 4; i++) {
        const sx = (i & 1 ? w : 0) - lens.x, sy = (i & 2 ? h : 0) - lens.y, i0 = gx + (sx * d - sy * cc) / det, j0 = gy + (sy * a - sx * b) / det;
        x0 = Math.min(x0, i0); x1 = Math.max(x1, i0); y0 = Math.min(y0, j0); y1 = Math.max(y1, j0);
      }
      const size = Math.hypot(a, b);
      let lod = 0;
      while (size > LODS[lod]!.upto) lod++;
      const n = LODS[lod]!.n;
      x0 = Math.max(0, Math.floor(x0 / n)); y0 = Math.max(0, Math.floor(y0 / n)); x1 = Math.min(N / n - 1, Math.floor(x1 / n)); y1 = Math.min(N / n - 1, Math.floor(y1 / n));
      if (x0 > x1 || y0 > y1) continue;
      // Counted from the corner nearest the player: big numbers would shake.
      const bx = Math.floor(gx), by = Math.floor(gy);
      c.setTransform(a, b, cc, d, lens.x + a * (bx - gx) + cc * (by - gy), lens.y + b * (bx - gx) + d * (by - gy));
      for (let i = x0; i <= x1; i++) for (let j = y0; j <= y1; j++) {
        const far = Math.hypot((i + 0.5) * n - gx, (j + 0.5) * n - gy), r = Math.hypot(w, h) / 2 / size;
        if (far > r + n + 2 && lens.x > 0) continue;
        const t = this.get(lod, face, i, j, far);
        if (t) c.drawImage(t.can, (i - SPARE) * n - bx, (j - SPARE) * n - by, n * (1 + 2 * SPARE), n * (1 + 2 * SPARE));
        else {
          // The next size down will do until it is ready.
          for (let m = lod - 1; m >= 0; m--) {
            const N2 = LODS[m]!.n, X = Math.floor((i * n) / N2), Y = Math.floor((j * n) / N2), t2 = this.tiles.get(name(m, face, X, Y));
            if (!t2) continue;
            const px = t2.can.width / (N2 * (1 + 2 * SPARE));
            c.drawImage(t2.can, (i * n - X * N2 + SPARE * N2) * px, (j * n - Y * N2 + SPARE * N2) * px, n * px, n * px, i * n - bx, j * n - by, n, n);
            t2.used = this.turn;
            break;
          }
        }
      }
    }
    c.setTransform(1, 0, 0, 1, 0, 0);
  }
  private get(lod: number, face: number, x: number, y: number, far: number): Tile | null {
    const k = name(lod, face, x, y), t = this.tiles.get(k), version = this.L.version;
    if (t) t.used = this.turn;
    if (!t || t.version !== version) this.want.push({ k, lod, face, x, y, far: far + (t ? 50 : 0) });
    return t ?? null;
  }
  /** Paints tiles that were asked for, nearest first, for about so many milliseconds. True if there is more to do. */
  work(ms: number): boolean {
    if (!this.want.length) return false;
    const t0 = performance.now();
    this.want.sort((a, b) => b.far - a.far);
    while (this.want.length) {
      const { k, lod, face, x, y } = this.want.pop()!, old = this.tiles.get(k);
      if (old) this.held -= old.can.width ** 2;
      const t = this.paint(lod, face, x, y, old?.can ?? document.createElement('canvas'));
      this.tiles.set(k, t);
      this.held += t.can.width ** 2;
      this.fresh++;
      if (performance.now() - t0 > ms) break;
    }
    if (this.held > KEEP) for (const [k, t] of [...this.tiles].sort((a, b) => a[1].used - b[1].used)) {
      if (this.held < KEEP * 0.8 || t.used >= this.turn - 2) break;
      this.held -= t.can.width ** 2;
      t.can.width = 0;
      this.tiles.delete(k);
    }
    return this.want.length > 0;
  }

  private paint(lod: number, face: number, X: number, Y: number, can: HTMLCanvasElement): Tile {
    const { L, S } = this, { n, px } = LODS[lod]!, spare = Math.round(n * px * SPARE), c = can.getContext('2d')!;
    can.width = can.height = n * px + 2 * spare;
    const M = n + 2, has: (Block | null)[] = [];
    for (let i = -1; i <= n; i++) for (let j = -1; j <= n; j++) has.push(L.block(face, X * n + i, Y * n + j));
    const at = (i: number, j: number) => has[(i + 1) * M + j + 1]!;
    if (this.wet && has.some((o) => !o)) this.coast(c, face, X * n, Y * n, n, can.width);
    // Streets first, right across, then the blocks on top of them.
    for (const wide of [0, 1, 2]) for (let i = 0; i < n + 1; i++) for (const axis of [0, 1]) {
      const line = (axis ? Y : X) * n + i, rank = line % DISTRICT === 0 ? 2 : line % AVENUE === 0 ? 1 : 0;
      if (rank !== wide) continue;
      const half = roadHalf(line) / S, walk = half + walkWidth(line) / S;
      const there = (j: number) => (axis ? at(j, i) || at(j, i - 1) : at(i, j) || at(i - 1, j));
      // All of the kerb before any of the road, or it shows as hairlines at the corners.
      for (const [w, ink] of [[walk, INK.walk], [half, road(line)]] as const) for (let j = -1; j <= n; j++) {
        if (!there(j)) continue;
        // Corners belong to both streets.
        c.fillStyle = ink;
        const a = spare + (i - w) * px, b = 2 * w * px, e = roadHalf((axis ? X : Y) * n + j) / S, f = roadHalf((axis ? X : Y) * n + j + 1) / S, g = spare + (j - e) * px, l = (1 + e + f) * px;
        if (axis) c.fillRect(g, a, l, b); else c.fillRect(a, g, b, l);
      }
      if (rank === 1 && railed(L, face, axis, line)) for (let j = -1; j <= n; j++) if (there(j)) { c.fillStyle = INK.rail; const a = spare + i * px - Math.max(0.5, (1.6 / S) * px), b = Math.max(1, (3.2 / S) * px), g = spare + j * px; if (axis) c.fillRect(g, a, px, b); else c.fillRect(a, g, b, px); }
    }
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const o = at(i, j);
      if (!o) continue;
      c.setTransform(px / o.lu, 0, 0, px / o.lv, spare + (i + 0.5) * px, spare + (j + 0.5) * px);
      this.block(c, o, lod);
      if (o.kind === 'port' || o.kind === 'quarter' || o.kind === 'landmark') this.fixtures.set(o.key, { kind: o.kind, face, x: o.cx + 0.5, y: o.cy + 0.5, key: o.key });
    }
    c.setTransform(1, 0, 0, 1, 0, 0);
    return { can, version: L.version, used: this.turn };
  }

  /** One block inside its pavements, in metres from its middle. */
  private block(c: Ink, o: Block, lod: number) {
    const [x0, x1, z0, z1] = o.lot, L = this.L, r = lod ? 3 : 0;
    // The pavement, over the ragged ends of the streets.
    c.fillStyle = INK.walk;
    box(c, x0 - walkWidth(o.cx), z0 - walkWidth(o.cy), x1 + walkWidth(o.cx + 1), z1 + walkWidth(o.cy + 1), r * 2);
    c.fillStyle = o.kind === 'park' ? INK.park : o.kind === 'plaza' || o.kind === 'landmark' ? INK.square : o.kind === 'port' ? INK.deck : o.kind === 'quarter' ? INK.quarter : o.lawn ? INK.lawn : INK.block;
    box(c, x0, z0, x1, z1, r);
    if (o.kind === 'park') {
      c.save(); c.beginPath(); c.rect(x0, z0, x1 - x0, z1 - z0); c.clip();
      c.strokeStyle = INK.path; c.lineWidth = 3;
      // The paths the ground shader paints: a ring, and two that cross and wander.
      c.beginPath(); c.arc(0, 0, Math.min(o.lu, o.lv) * 0.24, 0, 7); c.stroke();
      for (const f of [0, 1]) {
        c.beginPath();
        for (let t = -130; t <= 130; t += 10) { const x = f ? 0.8 * t : 0.6 * t, z = f ? 0.6 * t : -0.8 * t, off = f ? -7 * Math.sin(x * 0.06) : -6 * Math.sin(z * 0.07), X = x + (f ? 0.6 : 0.8) * off, Z = z + (f ? -0.8 : 0.6) * off; if (t === -130) c.moveTo(X, Z); else c.lineTo(X, Z); }
        c.stroke();
      }
      c.restore();
    }
    if (lod && (o.kind === 'park' || o.kind === 'plaza' || o.kind === 'landmark')) {
      const fits = streetPlan(o, L.look(o), L.style);
      for (const [ink, kinds, grow] of [[INK.park, ['lawn', 'bed'], 0], [INK.bush, ['hedge'], 0.2], [INK.water, ['pool'], 0.4], [INK.house, ['pavilion', 'stage', 'stall'], 0.2], [INK.bush, ['tree'], 1.7]] as const) {
        if (lod < 2 && (grow === 1.7 || ink === INK.bush)) continue;
        c.fillStyle = ink;
        for (const f of fits) {
          if (!(kinds as readonly string[]).includes(f.k)) continue;
          const w = f.hx + grow, h = f.hz + grow;
          if (Math.abs(f.x) > o.lu / 2 || f.x < x0 || f.x > x1 || f.z < z0 || f.z > z1) continue;
          c.beginPath();
          if (f.k === 'tree') c.arc(f.x, f.z, w, 0, 7);
          else if (f.k === 'pool' && o.kind === 'park') c.ellipse(f.x, f.z, w, h, 0, 0, 7);
          else if (!f.a) c.rect(f.x - w, f.z - h, w * 2, h * 2);
          else { const s = Math.sin(f.a), k = Math.cos(f.a); for (const [a, b] of [[-w, -h], [w, -h], [w, h], [-w, h]] as const) c.lineTo(f.x + a * k - b * s, f.z + a * s + b * k); c.closePath(); }
          c.fill();
        }
      }
    }
    if (o.kind === 'quarter') this.quarter(c, o);
    if (o.slab) {
      const { hx, hz, qx, qz } = o.slab;
      c.fillStyle = '#42556e'; box(c, -hx, -hz, hx, hz, 5);
      c.strokeStyle = INK.pad; c.lineWidth = lod ? 2 : 4;
      for (const a of [-qx, qx]) for (const b of [-qz, qz]) {
        c.fillStyle = '#2a3546';
        c.beginPath(); c.arc(a, b, PAD_RADIUS - 2, 0, 7); c.fill(); c.stroke();
        if (lod) { c.beginPath(); for (const s of [-1, 1]) { c.moveTo(a + s * 5, b - 7); c.lineTo(a + s * 5, b + 7); } c.moveTo(a - 5, b); c.lineTo(a + 5, b); c.stroke(); }
      }
    }
    const great = o.kind === 'landmark' ? GOLD : ROOF, small = lod === 2 ? 0.7 : lod ? 2 : 5;
    for (const v of o.vols) {
      // Courtyards are slabs one can step on to.
      if (v.t < 1.5 && v.b < 1 && v.hx > 9 && v.hz > 9) { c.fillStyle = v.skin === Skin.Water ? INK.water : v.b ? '#5b5a55' : '#4b4c4c'; c.beginPath(); outline(c, v); c.fill(); continue; }
      if (v.hx < small || v.hz < small || v.t < 1.5 || v.skin === Skin.Sign || v.skin === Skin.Board || v.skin === Skin.Lamp || v.skin === Skin.Cloth) continue;
      if (lod && v.t > 4 && v.b < 30) { const d = Math.min(5, 0.8 + (v.t - v.b) * 0.05); c.fillStyle = INK.shade; c.beginPath(); outline(c, v, d, d); c.fill(); }
      c.fillStyle = v.skin === Skin.Water ? INK.water : v.skin === Skin.Green || v.skin === Skin.Hedge ? '#4d7a55' : great[tone(o.kind === 'landmark' ? v.t * 0.5 : v.t)]!;
      c.beginPath(); outline(c, v); c.fill();
    }
  }
  /** Low houses round a square, in the quarter's own metres: long side along the longer streets. */
  private quarter(c: Ink, o: Block) {
    const [x0, x1, z0, z1] = o.lot, wide = x1 - x0 > z1 - z0, A = wide ? o.eu : o.ev, B = wide ? o.ev : o.eu, d = o.dir;
    // Its z runs along the line's own right hand, which is one street direction or the other way along it.
    const s = (A[1] * d[2] - A[2] * d[1]) * B[0] + (A[2] * d[0] - A[0] * d[2]) * B[1] + (A[0] * d[1] - A[1] * d[0]) * B[2] > 0 ? 1 : -1;
    c.save();
    c.translate((x0 + x1) / 2, (z0 + z1) / 2);
    if (wide) c.transform(1, 0, 0, s, 0, 0); else c.transform(0, 1, s, 0, 0, 0);
    c.fillStyle = '#6b5c47'; box(c, -36, -21, 36, 22, 4);
    c.fillStyle = INK.park;
    for (const [a, b, e, f] of [[-32, -5, -17, -3], [5, 32, -17, -3], [-32, -5, 5, 18], [5, 32, 5, 18]] as const) box(c, a, e, b, f, 2);
    houses(c, planQuarter(this.quarterSeed(this.seed, o.key)).built);
    c.restore();
  }
  /** Where the sea comes in between the blocks and beyond them. */
  private coast(c: Ink, face: number, X: number, Y: number, n: number, size: number) {
    const m = n === 1 ? 8 : 24, { L } = this, img = new ImageData(m, m), [r, g, b] = [29, 64, 88];
    for (let i = 0; i < m; i++) for (let j = 0; j < m; j++) {
      const e = n * (1 + 2 * SPARE), f = -n * SPARE;
      faceDir(face, ((X + f + ((i + 0.5) / m) * e) * 2) / L.N - 1, ((Y + f + ((j + 0.5) / m) * e) * 2) / L.N - 1, p);
      const h = L.terrain.height(p[0], p[1], p[2], 40), k = (j * m + i) * 4;
      img.data[k] = r; img.data[k + 1] = g; img.data[k + 2] = b;
      img.data[k + 3] = Math.max(0, Math.min(255, 128 - h * 24));
    }
    const small = document.createElement('canvas');
    small.width = small.height = m;
    small.getContext('2d')!.putImageData(img, 0, 0);
    c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high';
    c.drawImage(small, 0, 0, size, size);
  }
  /** Whether anything on show is still to be painted. */
  get pending() { return this.want.length > 0; }
  /** Unit direction of a spot on the grid. */
  spot(face: number, x: number, y: number) { const d = faceDir(face, (x * 2) / this.L.N - 1, (y * 2) / this.L.N - 1, [0, 0, 0]); return { x: d[0], y: d[1], z: d[2] }; }
  dispose() {
    for (const t of this.tiles.values()) t.can.width = 0;
    this.tiles.clear();
    this.fixtures.clear();
    this.held = 0;
  }
}
const name = (lod: number, face: number, x: number, y: number) => `${lod}.${face}.${x}.${y}`;
const p: Vec3 = [0, 0, 0], q: Vec3 = [0, 0, 0], at = { x: 0, y: 0 };

type V3 = { x: number; y: number; z: number };
/** A flat view of the ground from straight above: what is looked at, which way is right and which is down the screen, and how large. */
export class Lens {
  readonly o: V3 = { x: 0, y: 1, z: 0 };
  readonly r: V3 = { x: 1, y: 0, z: 0 };
  readonly d: V3 = { x: 0, y: 0, z: 1 };
  /** Pixels to a metre, and where `o` is on the canvas. */
  s = 1;
  x = 0;
  y = 0;
  /** The last point asked about. */
  px = 0;
  py = 0;
  /** Looks down on a point with some direction at the top. */
  aim(o: V3, fx: number, fy: number, fz: number) {
    const l = Math.hypot(o.x, o.y, o.z), ux = o.x / l, uy = o.y / l, uz = o.z / l, k = fx * ux + fy * uy + fz * uz;
    fx -= ux * k; fy -= uy * k; fz -= uz * k;
    const m = Math.hypot(fx, fy, fz) || 1;
    fx /= m; fy /= m; fz /= m;
    this.o.x = o.x; this.o.y = o.y; this.o.z = o.z;
    this.r.x = fy * uz - fz * uy; this.r.y = fz * ux - fx * uz; this.r.z = fx * uy - fy * ux;
    this.d.x = -fx; this.d.y = -fy; this.d.z = -fz;
  }
  /** Puts a point on the canvas: the answer is left in px and py. */
  to(x: number, y: number, z: number) { this.by(x - this.o.x, y - this.o.y, z - this.o.z); }
  /** The same for an offset from the middle. */
  by(x: number, y: number, z: number) {
    this.px = this.x + (x * this.r.x + y * this.r.y + z * this.r.z) * this.s;
    this.py = this.y + (x * this.d.x + y * this.d.y + z * this.d.z) * this.s;
  }
}

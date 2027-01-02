import type { Rgb } from '../../../core/math';
import { hash32 } from '../../../core/rng';
import { AVENUE, CityLayout, roadHalf, walkWidth, type Block } from '../../../universe/citylayout';
import { Skin, type Vol } from '../../../universe/cityvol';
import { WARD_GRID, WARD_IDS, corner, metropole, type Metropole, type WardId } from '../../../universe/capital';
import { DOMINION, capitalStars } from '../../../universe/civ';
import { generateSystem } from '../../../universe/system';
import { Terrain } from '../../../universe/terrain';
import type { PlanetDef, StarRef } from '../../../universe/types';

/**
 * The Metropole as a picture: every building of it, from the plan the streets are built from, seen from above with its front showing.
 * The ground is true to scale and height goes straight up the page, so a place is where it looks as if it is. Painted in slices.
 */
export interface Prime { star: StarRef; def: PlanetDef; L: CityLayout; M: Metropole }
let prime: Prime | null = null, home: { star: StarRef; def: PlanetDef } | null = null;
/** Which star, and which of its planets: the cheap half of `primeOf`. */
export const homeOf = () => (home ??= (() => { const star = capitalStars().find((c) => c.faction.id === DOMINION)!.star; return { star, def: generateSystem(star).planets.find((p) => p.prime)! }; })());
/** The planet, its plan and its middle, from any star. Some tenths of a second the first time. */
export function primeOf(): Prime { if (prime) return prime; const { star, def } = homeOf(), L = new CityLayout(new Terrain(def), 'iron'); return (prime = { star, def, L, M: metropole(L)! }); }
/** Side of the whole thing, blocks. */
export const SIDE = 4 * AVENUE;
/** How a ward stands. */
export type Hold = 'his' | 'slack' | 'free';
export const HOLD: Record<Hold, { css: string; ground: Rgb; wall: Rgb; roof: Rgb }> = {
  his: { css: '#e0503f', ground: [44, 17, 19], wall: [150, 62, 50], roof: [214, 112, 84] },
  slack: { css: '#e8b04a', ground: [42, 32, 18], wall: [146, 108, 52], roof: [224, 176, 96] },
  free: { css: '#58c9b4', ground: [14, 38, 38], wall: [52, 122, 114], roof: [132, 208, 190] },
};
/** Where a block of the grid lies on the map: right and down from the corner, in blocks. North is up. */
export const place = (M: Metropole, cx: number, cy: number): [number, number] => [cx - M.x0, SIDE - (cy - M.y0)];
/** The ward at a spot of the map, and where a ward's own corner is. */
export const wardBox = (M: Metropole, w: WardId): [number, number] => { const [x, y] = corner(M, w); return [x - M.x0, SIDE - AVENUE - (y - M.y0)]; };
/** The ward next door, that way on the map. */
export function beside(M: Metropole, w: WardId, dx: number, dy: number): WardId { const [x, y] = wardBox(M, w), X = x + dx * AVENUE, Y = y + dy * AVENUE; return WARD_IDS.find((q) => { const b = wardBox(M, q); return b[0] === X && b[1] === Y; }) ?? w; }

const mix = (a: Rgb, b: Rgb, k: number): Rgb => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k], css = (c: Rgb, k = 1) => `rgb(${Math.min(255, c[0] * k) | 0},${Math.min(255, c[1] * k) | 0},${Math.min(255, c[2] * k) | 0})`;
/** Linear light to what a page shows. */ const shown = (c: Rgb): Rgb => c.map((v) => 255 * Math.min(1, Math.max(0, v)) ** 0.4545) as unknown as Rgb;
/** Height on the page for so many metres up, in metres of ground: the tallest are let down gently, or there would be no town to see round them. */
const lift = (h: number) => { const t = Math.max(0, h); return (t < 260 ? t : 260 + (t - 260) * 0.34) * 0.5; };
const WATER: Rgb = [46, 112, 138], LEAF: Rgb = [62, 110, 66], GLOW = new Set<number>([Skin.Lamp, Skin.Board, Skin.Sign, Skin.Show, Skin.Glow]), GREENS = new Set<number>([Skin.Green, Skin.Hedge, Skin.Bark, Skin.Crown]);

export interface View { /** Corner of what is shown, map blocks, and how many across and down. */ x: number; y: number; w: number; h: number; /** Pixels to a block. */ s: number; hold(w: WardId): Hold; /** A plot to pick out from what is round it. */ bright?: { cx: number; cy: number } }
/** Paints it into a canvas already the right size, `v.y` being at the top. Each step is a few milliseconds. */
export function* paint(c: CanvasRenderingContext2D, P: Prime, v: View): Generator<void, void> {
  const { L, M } = P, k = v.s / 190, X = (x: number) => (x - v.x) * v.s, Y = (y: number) => (y - v.y) * v.s;
  c.lineJoin = 'round'; c.fillStyle = '#0c0a0d'; c.fillRect(0, 0, c.canvas.width, c.canvas.height);
  // Tall things south of the picture still stand up into it.
  const x0 = Math.max(0, Math.floor(v.x) - 1), x1 = Math.min(SIDE - 1, Math.ceil(v.x + v.w)), y0 = Math.max(0, Math.floor(v.y) - 1), y1 = Math.min(SIDE - 1, Math.ceil(v.y + v.h) + 2), rows: { o: Block; x: number; y: number; w: WardId; lit: boolean }[][] = [];
  for (let j = y0; j <= y1; j++) { const row: (typeof rows)[number] = []; for (let i = x0; i <= x1; i++) { const o = L.block(M.face, M.x0 + i, M.y0 + SIDE - 1 - j); if (o) row.push({ o, x: i + 0.5, y: j + 0.5, w: wardOn(M, i, j), lit: !v.bright || (v.bright.cx === o.cx && v.bright.cy === o.cy) }); if (i % 6 === 5) yield; } rows.push(row); yield; }
  // Streets are what is left between the blocks; the avenues between wards carry light.
  for (const row of rows) for (const { o, x, y, w, lit } of row) {
    const H = HOLD[v.hold(w)], g = o.kind === 'park' ? mix(H.ground, LEAF, 0.5) : o.kind === 'plaza' || o.plot ? mix(H.ground, H.wall, 0.34) : H.ground, side = (i: number) => roadHalf(i) * k, l = side(o.cx), r = side(o.cx + 1), b = side(o.cy), t = side(o.cy + 1);
    c.fillStyle = css(g, lit ? 1 : 0.7); c.fillRect(X(x - 0.5) + l, Y(y - 0.5) + t, v.s - l - r, v.s - t - b); if (k > 0.45) { c.fillStyle = css(g, lit ? 1.35 : 0.9); const q = walkWidth(o.cx) * k; c.fillRect(X(x - 0.5) + l + q, Y(y - 0.5) + t + q, v.s - l - r - 2 * q, v.s - t - b - 2 * q); }
    if (o.slab) { c.fillStyle = css(mix(H.ground, H.roof, 0.4)); c.fillRect(X(x) - o.slab.hx * k, Y(y) - o.slab.hz * k, o.slab.hx * 2 * k, o.slab.hz * 2 * k); c.fillStyle = css(H.roof); for (const [u, n] of [[1, 1], [1, -1], [-1, 1], [-1, -1]] as const) { c.beginPath(); c.arc(X(x) + u * o.slab.qx * k, Y(y) + n * o.slab.qz * k, Math.max(1.2, 13 * k), 0, 7); c.stroke(); c.globalAlpha = 0.5; c.fill(); c.globalAlpha = 1; } }
  }
  yield; c.fillStyle = 'rgba(255,206,140,0.2)'; for (let i = 0; i <= 4; i++) { const t = (i === 0 || i === 4 ? 1.5 : 1) * Math.max(1, 8 * k); c.fillRect(X(i * AVENUE) - t / 2, Y(0), t, SIDE * v.s); c.fillRect(X(0), Y(i * AVENUE) - t / 2, SIDE * v.s, t); }
  // Shadows first, all of them, so that none falls on a roof it should be under.
  c.fillStyle = 'rgba(4,3,8,0.42)'; const small = k < 0.2 ? 46 : k < 0.5 ? 9 : 1.2; let n = 0;
  for (const row of rows) { for (const { o, x, y } of row) for (const q of o.vols) { if (q.hx * q.hz < small || q.b > 2 || q.skin === Skin.Water || q.skin === Skin.Flags || q.skin === Skin.Yard) continue; const px = X(x) + q.x * k, py = Y(y) - q.z * k, d = Math.min(90, q.t) * k * 0.42; c.beginPath(); c.moveTo(px - q.hx * k, py + q.hz * k); c.lineTo(px + q.hx * k, py + q.hz * k); c.lineTo(px + q.hx * k + d, py + q.hz * k + d * 0.5); c.lineTo(px + q.hx * k + d, py - q.hz * k + d * 0.5); c.lineTo(px + q.hx * k, py - q.hz * k); c.lineTo(px - q.hx * k, py - q.hz * k); c.fill(); if (++n % 1500 === 0) yield; } }
  for (const row of rows) for (const { o, x, y, w, lit } of row) {
    const H = HOLD[v.hold(w)], look = L.look(o), walls = look.walls.map(shown), neon = look.neon.map(shown), ox = X(x), oy = Y(y), by = new Map<number, Vol[]>(); for (const q of o.vols) { if (q.hx * q.hz > 1600 && q.t < 9 && q.skin !== Skin.Water && !GREENS.has(q.skin)) { const a = q.hue ? shown(q.hue) : H.wall, g2 = mix(mix(a, H.ground, 0.72), H.wall, 0.12); c.fillStyle = css(g2, lit ? 1 : 0.6); c.fillRect(ox + (q.x - q.hx) * k, oy - (q.z + q.hz) * k, q.hx * 2 * k, q.hz * 2 * k); continue; } if (q.hx * q.hz < small && !(GLOW.has(q.skin) && q.hx * q.hz > small * 0.2)) continue; const l = by.get(q.seed); if (l) l.push(q); else by.set(q.seed, [q]); }
    // Buildings from the back of the block to the front, and each from the ground up.
    const all = [...by.values()].map((l) => ({ l: l.sort((a, b) => a.b - b.b || b.z - a.z), z: Math.min(...l.map((q) => q.z - q.hz)) })).sort((a, b) => b.z - a.z);
    for (const { l } of all) for (const q of l) { const s = hash32(q.seed, 3), own = q.hue ? shown(q.hue) : walls[s % Math.max(1, walls.length)] ?? H.wall; prism(c, q, ox, oy, k, own, H, o.plot ? 0.3 : 0.55, lit ? 1 : 0.55, neon[s % Math.max(1, neon.length)] ?? H.roof, s); if (++n % 700 === 0) yield; }
  }
  // Who has which, over everything: seen from far enough off, that is what matters.
  if (!v.bright && k < 0.3) { c.globalCompositeOperation = 'color'; c.globalAlpha = 0.42; for (const w of WARD_IDS) { const [a, b] = wardBox(M, w); c.fillStyle = HOLD[v.hold(w)].css; c.fillRect(X(a), Y(b), AVENUE * v.s, AVENUE * v.s); } c.globalAlpha = 1; c.globalCompositeOperation = 'source-over'; }
  // A little haze from above, which is most of what makes it look like evening and not like a diagram.
  const g = c.createLinearGradient(0, 0, 0, c.canvas.height); g.addColorStop(0, 'rgba(28,22,46,0.34)'); g.addColorStop(0.55, 'rgba(28,22,46,0)'); g.addColorStop(1, 'rgba(255,170,100,0.05)'); c.fillStyle = g; c.fillRect(0, 0, c.canvas.width, c.canvas.height);
}
const wardOn = (M: Metropole, i: number, j: number): WardId => { const x = i >> 3, y = 3 - (j >> 3); return WARD_GRID[M.fy ? 3 - y : y]![M.fx ? 3 - x : x]!; };
const P2 = new Float64Array(64);
function prism(c: CanvasRenderingContext2D, q: Vol, ox: number, oy: number, k: number, own: Rgb, H: (typeof HOLD)[Hold], tint: number, dim: number, neon: Rgb, s: number) {
  const px = ox + q.x * k, py = oy - q.z * k, b = lift(q.b) * k, t = lift(q.t) * k, hx = q.hx * k, hz = q.hz * k, glow = GLOW.has(q.skin), wet = q.skin === Skin.Water, green = GREENS.has(q.skin);
  let wall = glow ? (q.hue ? own : neon) : wet ? WATER : green ? LEAF : mix(own, H.wall, tint), roof = glow ? wall : wet ? WATER : green ? mix(LEAF, [140, 170, 110], 0.3) : mix(mix(own, H.roof, tint), [255, 236, 210], 0.12); const up = (0.62 + 0.5 * Math.min(1, q.t / 240)) * dim; if (glow) { wall = mix(wall, [255, 255, 255], 0.15); roof = wall; }
  const box = q.n <= 5, tx = box && q.n === 5 && q.hx > q.hz ? 1 : q.taper, tz = box && q.n === 5 && q.hx <= q.hz ? 1 : q.taper, lit = glow ? 1.1 * dim : up;
  if (box) {
    const ax = hx * tx, az = hz * tz;
    // Front, and the sides where they lean in.
    if (t - b > 0.4) {
      const f = css(wall, lit * 0.78); c.fillStyle = f; c.beginPath(); c.moveTo(px - hx, py + hz - b); c.lineTo(px + hx, py + hz - b); c.lineTo(px + ax, py + az - t); c.lineTo(px - ax, py + az - t); c.fill();
      if (tx < 0.97) { c.fillStyle = css(wall, lit * 1.08); c.beginPath(); c.moveTo(px - hx, py + hz - b); c.lineTo(px - ax, py + az - t); c.lineTo(px - ax, py - az - t); c.lineTo(px - hx, py - hz - b); c.fill(); c.fillStyle = css(wall, lit * 0.55); c.beginPath(); c.moveTo(px + hx, py + hz - b); c.lineTo(px + ax, py + az - t); c.lineTo(px + ax, py - az - t); c.lineTo(px + hx, py - hz - b); c.fill(); }
      // Windows, once there is room for any.
      const tall = t - b, step = Math.max(2.2, 7 * k * 0.5 * 2); if (!glow && !wet && !green && tall > step * 1.5 && hx > 3 && q.skin !== Skin.Solid && q.skin !== Skin.Flags) { c.fillStyle = `rgba(255,214,150,${0.34 * dim})`; const nx = Math.min(14, Math.floor((hx * 2) / step)), ny = Math.min(40, Math.floor(tall / step)); for (let j = 0; j < ny; j++) { const m = 1 + (tx - 1) * ((j + 0.5) / ny), y = py + hz + (az - hz) * ((j + 0.5) / ny) - b - ((j + 0.6) * tall) / ny; for (let i = 0; i < nx; i++) if ((hash32(s, i, j) & 7) < 3) c.fillRect(px + ((i + 0.3) / nx - 0.5) * 2 * hx * m, y, Math.max(0.8, step * 0.42), Math.max(0.7, step * 0.4)); } }
    }
    if (ax > 0.3 && az > 0.3) { c.fillStyle = css(roof, lit); c.fillRect(px - ax, py - az - t, ax * 2, az * 2); if (ax > 3 && az > 3 && !glow) { c.strokeStyle = css(roof, lit * 1.22); c.lineWidth = Math.max(0.5, k * 1.2); c.strokeRect(px - ax, py - az - t, ax * 2, az * 2); } }
    return;
  }
  // Round and many-sided: the foot and the top, and everything between the two outermost lines.
  const m = Math.min(16, Math.max(6, q.n)), A = P2; for (let i = 0; i < m; i++) { const a = ((i + 0.5) / m) * Math.PI * 2; A[i * 2] = Math.cos(a); A[i * 2 + 1] = Math.sin(a); } const ax = hx * q.taper, az = hz * q.taper;
  if (t - b > 0.4) { for (let pass = 0; pass < 2; pass++) for (let i = 0; i < m; i++) { const j = (i + 1) % m, x0 = A[i * 2]!, y0 = A[i * 2 + 1]!, x1 = A[j * 2]!, y1 = A[j * 2 + 1]!, front = y0 + y1 > 0; if (front !== !!pass || (!front && q.taper > 0.9)) continue; c.fillStyle = css(wall, lit * (0.8 - 0.3 * (x0 + x1) * 0.5)); c.beginPath(); c.moveTo(px + x0 * hx, py + y0 * hz - b); c.lineTo(px + x1 * hx, py + y1 * hz - b); c.lineTo(px + x1 * ax, py + y1 * az - t); c.lineTo(px + x0 * ax, py + y0 * az - t); c.fill(); } }
  if (ax > 0.3) { c.fillStyle = css(roof, lit); c.beginPath(); for (let i = 0; i < m; i++) { const x = px + A[i * 2]! * ax, y = py + A[i * 2 + 1]! * az - t; if (i) c.lineTo(x, y); else c.moveTo(x, y); } c.fill(); }
}

const shots = new Map<string, HTMLCanvasElement>();
/** One place by itself, out of the same plan its street is built from, painted while one looks at the page. CSS pixels. */
export function portrait(plot: string, h: Hold, W = 340, H = 210): HTMLCanvasElement {
  const k = Math.min(2, devicePixelRatio || 1), key = `${plot}${h}${k}${W}`, had = shots.get(key); if (had) { shots.delete(key); shots.set(key, had); return had; }
  const can = document.createElement('canvas'); can.width = W * k; can.height = H * k; can.style.opacity = '0'; shots.set(key, can); while (shots.size > 24) shots.delete(shots.keys().next().value!);
  let g: Generator<void, void> | null = null; const step = () => {
    if (!can.isConnected) { if (g || asked++ > 20) { shots.delete(key); return; } return void requestAnimationFrame(step); }
    if (!g) { const P = primeOf(), p = P.M.plots.find((q) => q.def.id === plot); if (!p) return; const top = Math.max(30, ...(P.L.fetch(P.M.face, p.cx, p.cy)?.vols.map((v) => v.t) ?? [])), s = Math.min(205, Math.max(70, (H * 0.95) / (1 + Math.min(1.5, lift(top) / 190)))) * k, w = can.width / s, hh = can.height / s, [x, y] = place(P.M, p.cx, p.cy); g = paint(can.getContext('2d')!, P, { x: x + 0.5 - w / 2, y: y + 0.08 - hh, w, h: hh, s, hold: () => h, bright: p }); }
    const end = performance.now() + 9; while (performance.now() < end) if (g.next().done) { can.style.opacity = '1'; return; } requestAnimationFrame(step);
  }; let asked = 0; requestAnimationFrame(step); return can;
}

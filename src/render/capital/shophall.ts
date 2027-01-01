import * as THREE from 'three';
import { TAU, type Rgb } from '../../core/math';
import { Rng } from '../../core/rng';
import { dim, mix } from '../../universe/civic/lay';
import type { Good } from '../../universe/goods';
import type { HallDeck } from '../inside-two-deck';
import { pendant, rail } from '../inside-two-parts';
import { css, fit, font } from '../steads/nightlife-room';
import { K, type Kit } from '../stationkit';
import { bill } from '../strutt';
import { drawGood } from './shopgoods';
import { goodGeo } from './shoproom';

/** The Great Galleria and whatever else has many shops under one roof: fronts, plates, moving stairs, a lift, and windows with something going on in them. */
export const HALL = { hx: 15, hz: 30, edge: 5.6, front: 8.5, up: 5.2, spring: 15.2, rise: 6.5, pitch: 9.4 } as const;
export const MARBLE: Rgb = [0.62, 0.58, 0.5], GREEN: Rgb = [0.03, 0.11, 0.07], BRASS: Rgb = [0.56, 0.36, 0.11], IRONY: Rgb = [0.05, 0.055, 0.055], CREAM: Rgb = [0.7, 0.64, 0.52];

type P3 = [number, number, number];
/** Written things, all on one sheet and in one mesh. */
export class Plates {
  private list: { at: P3; a: number; w: number; h: number; text: string; right?: string; bg: string; fg: string }[] = []; private cv = document.createElement('canvas'); private tex: THREE.CanvasTexture | null = null; /** Once built. */ mat: THREE.MeshBasicMaterial | null = null;
  constructor(private d: { group: THREE.Object3D; own<T extends { dispose(): void }>(t: T): T }, private cols: number, private rows: number, private px = 2048) {}
  put(at: P3, a: number, w: number, h: number, text: string, bg: Rgb, fg: Rgb = [0.9, 0.82, 0.62], right?: string) { if (this.list.length < this.cols * this.rows) this.list.push({ at, a, w, h, text, right, bg: css(bg), fg: css(fg) }); return this.list.length - 1; }
  /** Puts something else on one of them. */ say(i: number, text: string, right?: string) { const q = this.list[i]; if (!q || (q.text === text && q.right === right)) return; q.text = text; q.right = right; this.one(i); if (this.tex) this.tex.needsUpdate = true; }
  private one(i: number) { const g = this.cv.getContext('2d')!, q = this.list[i]!, W = this.cv.width / this.cols, H = this.cv.height / this.rows, x = (i % this.cols) * W, y = Math.floor(i / this.cols) * H; g.textBaseline = 'middle'; g.fillStyle = q.bg; g.fillRect(x, y, W, H); g.strokeStyle = q.fg; g.globalAlpha = 0.5; g.lineWidth = H * 0.04; g.strokeRect(x + H * 0.08, y + H * 0.08, W - H * 0.16, H * 0.84); g.globalAlpha = 1; g.fillStyle = q.fg; if (q.right) { g.font = font(H * 0.44, 700); const r = g.measureText(q.right).width; g.textAlign = 'right'; g.fillText(q.right, x + W - H * 0.28, y + H * 0.53); g.textAlign = 'left'; fit(g, q.text, x + H * 0.28, y + H * 0.53, H * 0.44, W - r - H * 0.8, 600); } else { g.textAlign = 'center'; fit(g, q.text, x + W / 2, y + H * 0.53, H * 0.58, W - H * 0.5, 600); } }
  build(glow = 0.7) {
    const { d, list, cols, rows } = this; this.cv.width = this.px; this.cv.height = this.px; list.forEach((_, i) => this.one(i)); const t = this.tex = d.own(new THREE.CanvasTexture(this.cv)); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; const P: number[] = [], U: number[] = [], I: number[] = [];
    list.forEach((q, i) => { const c = Math.cos(q.a), s = Math.sin(q.a), u0 = (i % cols) / cols, v1 = 1 - Math.floor(i / cols) / rows, b = P.length / 3; for (const [e, f] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) { P.push(q.at[0] + c * e * q.w / 2, q.at[1] + (f * q.h) / 2, q.at[2] - s * e * q.w / 2); U.push(u0 + (e > 0 ? 1 / cols : 0), v1 - (f > 0 ? 0 : 1 / rows)); } I.push(b, b + 1, b + 2, b, b + 2, b + 3); });
    const g = d.own(new THREE.BufferGeometry()); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); const m = new THREE.Mesh(g, (this.mat = d.own(new THREE.MeshBasicMaterial({ map: t, color: new THREE.Color(glow, glow, glow) })))); m.frustumCulled = false; d.group.add(m);
  }
}
/** Where a thing lies in a unit, and where one stands to look at it, hall metres. */
export interface Lot { good: Good; at: P3; stand: P3 }
export interface Unit { x: number; y: number; z: number; a: number; w: number; deep: number; keeper: P3; counter: P3; lots: Lot[] }
const turned = (x: number, z: number, a: number, u: number, v: number): [number, number] => [x + u * Math.cos(a) + v * Math.sin(a), z - u * Math.sin(a) + v * Math.cos(a)];
/** One shop in a row of them, open to the front: `a` is the way it faces. Its walls, its counter, and a place for each of its goods with the thing on it. */
export function unit(d: HallDeck, P: Plates, T: Plates, o: { x: number; y: number; z: number; a: number; w: number; name: string; tint: Rgb; light: Rgb; goods: readonly Good[]; price(g: Good): number; seed: number; dark?: boolean }): Unit {
  const k = d.k, { x, y, z, a, w } = o, deep = 6, r = new Rng(o.seed), lots: Lot[] = [], at = (u: number, v: number): [number, number] => turned(x, z, a, u, v), solid = (u: number, v: number, hx: number, hz: number, h: number, b = 0) => { const [X, Z] = at(u, v); d.solid({ x: X, z: Z, hx, hz, a, b: y + b, t: y + b + h }); }, back = mix(CREAM, o.tint, 0.35);
  k.at(x, y, z, () => {
    // Piers and the board between them.
    for (const s of [-1, 1]) { k.mat(GREEN).box(s * (w / 2 - 0.16), 0, 0, 0.44, 3.55, 0.5, 0.03); k.mat(BRASS, K.metal).box(s * (w / 2 - 0.16), 0.5, 0.26, 0.24, 2.6, 0.03, 0.01); k.mat(mix(MARBLE, o.tint, 0.25)).box(s * (w / 2 - 0.08), 0, -deep / 2, 0.16, 4.8, deep); }
    k.mat(GREEN).box(0, 3.45, 0.02, w, 0.85, 0.42, 0.03); k.mat(BRASS, K.metal).box(0, 3.4, 0.06, w, 0.06, 0.46, 0.01); k.box(0, 4.28, 0.06, w, 0.07, 0.5, 0.01); k.mat(CREAM).box(0, 4.35, -0.1, w, 0.5, 0.2);
    k.mat(mix(o.tint, [0.1, 0.07, 0.05], 0.3), K.leaf).sheet([-w / 2 + 0.16, 0.012, 0], [w - 0.32, 0, 0], [0, 0, -deep], 1); k.mat(back, K.leaf).box(0, 0, -deep + 0.05, w - 0.3, 4.8, 0.06); k.mat(dim(o.tint, 0.8), K.leaf); for (let i = 0; i < 9; i++) k.box(-w / 2 + 0.9 + (i * (w - 1.8)) / 8, 0, -deep + 0.09, 0.16, 4.8, 0.02);
    // Counter, and shelves behind it.
    k.mat([0.2, 0.1, 0.045]).box(0, 0, -4, w * 0.56, 0.98, 0.6, 0.03); k.mat(MARBLE, K.tile).box(0, 0.98, -4, w * 0.58, 0.05, 0.72, 0.015); k.mat([0.2, 0.1, 0.045]); for (const h of [1.35, 1.95, 2.55]) k.box(0, h, -deep + 0.24, w - 1.4, 0.04, 0.34);
  }, a);
  solid(0, -4, w * 0.28, 0.32, 1.04); for (const s of [-1, 1]) { solid(s * (w / 2 - 0.08), -deep / 2, 0.14, deep / 2, 4.8); }
  const gs = o.goods, bl = (g: Good) => { const e = goodGeo(g); e.computeBoundingBox(); const b = e.boundingBox!; return { h: b.max.y - b.min.y, m: Math.max(b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z), y: b.min.y, n: e.getAttribute('position').count }; };
  // By the front on both sides, along the walls, and one by the till.
  const SPOT: readonly (readonly [u: number, v: number, ra: number, su: number, sv: number])[] = [[-w / 2 + 1.25, -0.75, 0, 0, 1.15], [w / 2 - 1.25, -0.75, 0, 0, 1.15], [-w / 2 + 0.75, -2.55, Math.PI / 2, 1.1, 0], [w / 2 - 0.75, -2.55, -Math.PI / 2, -1.1, 0], [w * 0.17, -4, 0, 0, 1.0]];
  gs.slice(0, 5).forEach((g, i) => {
    const [u, v, ra, su, sv] = SPOT[i]!, M = bl(g), tall = M.h > 0.6, q = Math.min(tall ? 1 : 2.4, Math.max(1, 0.36 / M.m)), top = i === 4 ? 1.03 : tall ? 0.25 : 0.95, [X, Z] = at(u, v), [sx, sz] = at(u + su, v + sv); if (i < 4) { k.at(x, y, z, () => k.at(u, 0, v, () => { k.mat([0.22, 0.11, 0.05]).box(0, 0, 0, 0.72, top - 0.04, 0.62, 0.02); k.mat(BRASS, K.metal).box(0, top * 0.4, 0, 0.735, 0.02, 0.635); k.mat(MARBLE, K.tile).box(0, top - 0.04, 0, 0.8, 0.04, 0.7, 0.01); }, ra), a); solid(u, v, 0.4, 0.38, top); }
    k.at(X, y + top - M.y * q, Z, () => drawGood(k, g, i + 1), a + ra + 0.15, 0, 0, q); if (M.n < 1500 && M.m * q < 0.5) k.at(x, y, z, () => { for (const s of [-1, 1]) k.at(u + (i === 4 ? s * 0.45 : ra ? 0 : s * 0.26), top - M.y, v + (i === 4 ? 0 : ra ? s * 0.24 : -0.16), () => drawGood(k, g, i + 7), ra + s * 0.5, 0, 0, Math.min(1, 0.22 / M.m)); }, a);
    const [tx, tz] = at(u + (ra ? Math.sign(ra) * 0.42 : 0), v + (ra ? 0 : i === 4 ? 0.375 : 0.37)); T.put([tx, y + top - 0.1, tz], a + ra, 0.74, 0.0925 * 1.35, g.name, [0.85, 0.78, 0.62], [0.02, 0.015, 0.01], `${o.price(g).toLocaleString('en-US')} cr`); lots.push({ good: g, at: [X, y + top, Z], stand: [sx, y, sz] });
  });
  // More of it on the shelves, small things only.
  const small = gs.filter((g) => { const m = bl(g); return m.n < 900 && m.m < 0.45; }); if (small.length) k.at(x, y, z, () => { for (let i = 0; i < 12; i++) { const g = small[(i * 3 + r.int(0, 2)) % small.length]!, M = bl(g), q = Math.min(1.5, 0.3 / M.m); k.at(-w / 2 + 1.2 + (i % 4) * ((w - 2.4) / 3), 1.39 + Math.floor(i / 4) * 0.6 - M.y * q, -deep + 0.26, () => drawGood(k, g, i), r.range(-0.6, 0.6), 0, 0, q); } }, a);
  const [lx, lz] = at(0, -2.3); pendant(d, lx, y + 3.1, lz, y + 4.8, o.light, BRASS, 0.2, 3.4, 2.6, 4); const [mx, mz] = at(0, 0.24); P.put([mx, y + 3.87, mz], a, Math.min(w - 1, 6), 0.62, o.name, dim(o.tint, 0.5)); const [kx, kz] = at(-0.3, -4.95), [cx, cz] = at(-0.3, -3.1);
  return { x, y, z, a, w, deep, keeper: [kx, y, kz], counter: [cx, y, cz], lots };
}
/** Shut, or to let: a shutter with a notice on it; or a window with something worth stopping for, `what` put in by the caller's own hand. */
export function blank(d: HallDeck, P: Plates, o: { x: number; y: number; z: number; a: number; w: number; name: string; note: string; tint: Rgb; glass?: boolean }) {
  const k = d.k, { x, y, z, a, w } = o, at = (u: number, v: number) => turned(x, z, a, u, v); k.at(x, y, z, () => {
    for (const s of [-1, 1]) k.mat(GREEN).box(s * (w / 2 - 0.16), 0, 0, 0.44, 3.55, 0.5, 0.03); k.mat(GREEN).box(0, 3.45, 0.02, w, 0.85, 0.42, 0.03); k.mat(BRASS, K.metal).box(0, 3.4, 0.06, w, 0.06, 0.46, 0.01); k.box(0, 4.28, 0.06, w, 0.07, 0.5, 0.01); k.mat(CREAM).box(0, 4.35, -0.1, w, 0.5, 0.2);
    if (o.glass) { k.mat(GREEN).box(0, 0, -0.05, w - 0.5, 0.75, 0.34, 0.02); k.mat(mix(o.tint, [0.02, 0.02, 0.03], 0.35), K.leaf).box(0, 0.75, -2.6, w - 0.4, 2.7, 0.06); k.mat(dim(o.tint, 0.5), K.leaf).box(0, 0.7, -1.3, w - 0.4, 0.05, 2.6); for (const s of [-1, 1]) k.box(s * (w / 2 - 0.3), 0.75, -1.3, 0.06, 2.7, 2.6); k.mat(BRASS, K.metal); for (const s of [-1, 1]) k.rod([s * w * 0.17, 0.75, 0.05], [s * w * 0.17, 3.4, 0.05], 0.018, 6); }
    else { k.mat([0.16, 0.17, 0.17], K.metal); for (let i = 0; i < 17; i++) k.box(0, i * 0.2, -0.08, w - 0.5, 0.17, 0.05 + (i % 2) * 0.03, 0.01); }
  }, a); const [sx, sz] = at(0, -0.1); d.solid({ x: sx, z: sz, hx: w / 2, hz: 0.22, a, b: y, t: y + 4.8 }); const [mx, mz] = at(0, 0.24); P.put([mx, y + 3.87, mz], a, Math.min(w - 1, 6), 0.62, o.name, o.glass ? dim(o.tint, 0.5) : [0.05, 0.05, 0.05]); if (!o.glass) { const [nx, nz] = at(0, 0.06); P.put([nx, y + 1.75, nz], a, 2.6, 0.42, o.note, [0.72, 0.66, 0.52], [0.02, 0.015, 0.012]); } else { const [lx, lz] = at(0, -0.9); d.bulb(lx, y + 3.1, lz, [1, 0.85, 0.62], 3, 1.6, true); }
}

/** Moving stairs: where they start, going `way` (-1 is towards -z) up from y0 to y1, and whether they run up or down. Solid as stairs are; the caller moves whoever stands on them. */
export interface Mover { x: number; z: number; y0: number; y1: number; len: number; up: boolean; steps: THREE.Mesh; run: number; rise: number }
export function escalator(d: HallDeck, x: number, z: number, y0: number, y1: number, up: boolean, mk: () => Kit): Mover {
  const n = Math.ceil((y1 - y0) / 0.24), run = 0.4, rise = (y1 - y0) / n, len = n * run, k = d.k; for (let i = 0; i < n; i++) d.solid({ x, z: z - (i + 0.5) * run, hx: 0.6, hz: run / 2 + 0.03, b: y0, t: y0 + rise * (i + 1) });
  for (const s of [-1, 1]) { const X = x + s * 0.68, a: P3 = [X, y0, z + 0.5], b: P3 = [X, y0, z], c: P3 = [X, y1, z - len], e: P3 = [X, y1, z - len - 0.5], up1 = (p: P3, h: number): P3 => [p[0], p[1] + h, p[2]]; k.mat(BRASS, K.metal); for (const [p, q] of [[a, b], [b, c], [c, e]] as const) { k.bar(up1(p, 0.12), up1(q, 0.12), 0.1, 0.4); k.mat(IRONY, K.leaf).bar(up1(p, 1), up1(q, 1), 0.1, 0.07); k.mat(BRASS, K.metal); } k.mat([0.18, 0.24, 0.22], K.glass); for (const [p, q] of [[a, b], [b, c], [c, e]] as const) { k.quad(up1(p, 0.3), up1(q, 0.3), up1(q, 0.95), up1(p, 0.95)); k.quad(up1(p, 0.95), up1(q, 0.95), up1(q, 0.3), up1(p, 0.3)); } k.glow([1, 0.75, 0.42], 2.4).bar(up1(b, 0.34), up1(c, 0.34), 0.02, 0.03); d.solid({ x: X, z: z - len / 2, hx: 0.05, hz: len / 2, b: y0, t: y1 + 1, thin: true }); }
  // The underside, closed.
  k.mat(MARBLE).quad([x - 0.68, y0, z], [x - 0.68, y1 - 0.4, z - len], [x + 0.68, y1 - 0.4, z - len], [x + 0.68, y0, z]); for (const s of [-1, 1]) { const X = x + s * 0.68, a: P3 = [X, y0 - 0.02, z], b: P3 = [X, y1 + 0.02, z - len], c: P3 = [X, y1 - 0.45, z - len]; k.mat(GREEN); k.tri(a, b, c); k.tri(c, b, a); }
  const q = mk(); for (let i = 0; i < n; i++) { q.mat([0.2, 0.2, 0.21], K.metal).box(0, (i + 1) * rise - 0.2, -(i + 0.5) * run, 1.14, 0.2, run + 0.005); q.mat([0.5, 0.36, 0.05], K.metal).box(0, (i + 1) * rise - 0.005, -i * run - 0.02, 1.12, 0.008, 0.03); } const m = d.part(q, x, y0, z); return { x, z, y0, y1, len, up, steps: m, run, rise };
}
/** Floors, edges, pillars, roof: the hall with nothing in it yet. `his` hangs his banners. */
export function* galleriaShell(d: HallDeck, o: { day: number; his: boolean; free: boolean; seed: number }): Generator<void, void> {
  const { hx, hz, edge, up, spring, rise } = HALL, k = d.k, r = new Rng(o.seed), L2 = up * 2;
  for (const y of [up, L2]) for (const s of [-1, 1]) { const cx = (s * (edge + hx)) / 2, w = hx - edge; k.mat(MARBLE, K.tile).box(cx, y - 0.34, 0, w, 0.34, hz * 2); d.solid({ x: cx, z: 0, hx: w / 2, hz, b: y - 0.34, t: y }); k.mat(BRASS, K.metal).box(s * (edge - 0.02), y - 0.3, 0, 0.05, 0.1, hz * 2); k.mat(CREAM).box(s * edge, y - 0.44, 0, 0.3, 0.44, hz * 2, 0.03); }
  // Ends and bridges: where one can cross.
  for (const y of [up, L2]) { const cross = (z0: number, z1: number) => { k.mat(MARBLE, K.tile).box(0, y - 0.34, (z0 + z1) / 2, edge * 2, 0.34, z1 - z0); d.solid({ x: 0, z: (z0 + z1) / 2, hx: edge, hz: (z1 - z0) / 2, b: y - 0.34, t: y }); }; cross(-hz, -24.4); cross(25.5, hz); if (y === up) cross(-2.3, 2.3); else cross(-14.6, -11.1); } yield;
  const R = (a: P3, b: P3) => rail(d, a, b, BRASS, IRONY, 1.02, 1.3); const cut = { [up]: [[-24.4, -2.3], [2.3, 25.5]], [L2]: [[-24.4, -14.6], [-11.1, 25.5]] } as Record<number, number[][]>;
  for (const y of [up, L2]) { for (const s of [-1, 1]) for (const [a, b] of cut[y]!) R([s * edge, y, a!], [s * edge, y, b!]); R([-edge, y, 25.5], [edge, y, 25.5]); for (const s of [-1, 1]) R([s * 1.5, y, -24.4], [s * edge, y, -24.4]); yield; }
  // The bridge over the fountain side is where the stairs come up; the rest of its edge is railed.
  for (const s of [-1, 1]) { R([s * 2.9, up, 2.3], [s * edge, up, 2.3]); R([s * 2.9, up, -2.3], [s * edge, up, -2.3]); R([s * 2.9, L2, -11.1], [s * edge, L2, -11.1]); } R([-0.8, up, 2.3], [0.8, up, 2.3]); R([-0.8, up, -2.3], [0.8, up, -2.3]); R([-0.8, L2, -11.1], [0.8, L2, -11.1]); R([-edge, L2, -14.6], [edge, L2, -14.6]); yield;
  for (const s of [-1, 1]) for (let z = -23.5; z <= 23.6; z += HALL.pitch) { const x = s * (edge + 0.35); k.mat(GREEN); k.at(x, 0, z, () => { k.lathe([[0.3, 0], [0.3, 0.5], [0.17, 0.6], [0.13, 4.2], [0.3, 4.75]], 12); for (const y of [up, L2]) k.lathe([[0.2, y], [0.2, y + 0.3], [0.1, y + 0.4], [0.1, y + 4.2], [0.26, y + 4.8]], 12); k.mat(BRASS, K.metal); for (const y of [0.55, 4.25, up + 0.35, up + 4.2, L2 + 0.35]) k.lathe([[0.19, y - 0.03], [0.21, y], [0.19, y + 0.03]], 12); }); d.solid({ x, z, hx: 0.3, hz: 0.3, r: 0.28, b: 0, t: 15 }); } yield;
  // The roof: iron and sky.
  const sky: Rgb = mix([0.03, 0.035, 0.09], [0.55, 0.72, 0.95], o.day), N = 14, M = 20, pt = (i: number, z: number, q = 0): P3 => { const a = (i / N) * Math.PI; return [-Math.cos(a) * (hx - q), spring + Math.sin(a) * (rise - q), z]; }; for (let j = 0; j < M; j++) { const z0 = -hz + (j * 2 * hz) / M, z1 = z0 + (2 * hz) / M; for (let i = 0; i < N; i++) { k.glow(dim(sky, r.range(0.82, 1.15)), 0.7 + 1.5 * o.day); k.quad(pt(i, z0), pt(i + 1, z0), pt(i + 1, z1), pt(i, z1)); } if (j % 4 === 3) yield; }
  k.mat(IRONY, K.metal); for (let j = 0; j <= M; j++) { const z = -hz + (j * 2 * hz) / M, t = j % 4 === 0 ? 0.26 : 0.1; for (let i = 0; i < N; i++) k.bar(pt(i, z, t / 2), pt(i + 1, z, t / 2), t, t); } for (let i = 1; i < N; i++) k.bar(pt(i, -hz, 0.05), pt(i, hz, 0.05), 0.07, 0.07); yield;
  // A floor one would rather not walk on with wet shoes.
  const tile = (c: Rgb, x: number, z: number, n: number, q: number, a0 = 0) => { k.mat(c, K.tile); for (let i = 0; i < n; i++) { const a = a0 + (i / n) * TAU, b = a0 + ((i + 0.5) / n) * TAU, e = a0 + ((i - 0.5) / n) * TAU; k.quad([x, 0.014, z], [x + Math.cos(e) * q * 0.42, 0.014, z + Math.sin(e) * q * 0.42], [x + Math.cos(a) * q, 0.014, z + Math.sin(a) * q], [x + Math.cos(b) * q * 0.42, 0.014, z + Math.sin(b) * q * 0.42]); } }; for (const z of [18, -19]) { tile(GREEN, 0, z, 16, 4.9, 0.2); tile([0.34, 0.07, 0.05], 0, z, 8, 4.4); tile([0.5, 0.34, 0.12], 0, z, 8, 3, 0.39); }
  k.mat(GREEN, K.tile); for (const s of [-1, 1]) { k.sheet([s * 5 - 0.12, 0.013, hz - 0.4], [0.24, 0, 0], [0, 0, -2 * hz + 0.8], 1); k.sheet([s * 7.9 - 0.06, 0.013, hz - 0.4], [0.12, 0, 0], [0, 0, -2 * hz + 0.8], 1); } yield;
  // Way in: three doors and a clock over them.
  const out = mix([0.14, 0.11, 0.2], [0.75, 0.82, 0.92], o.day); k.at(0, 0, hz, () => { for (const x of [-3.4, 0, 3.4]) { k.glow(out, 0.8 + 1.5 * o.day).box(x, 0.1, -0.04, 2.5, 3, 0.03); k.mat(BRASS, K.metal); for (const s of [-1, 0, 1]) k.box(x + s * 1.25, 0, -0.08, 0.1, 3.2, 0.12, 0.01); k.box(x, 3.1, -0.08, 2.6, 0.12, 0.12); } });
  // Banners down the middle: his, or everybody's.
  for (const [i, z] of [14, 4.5, -7, -17.5].entries()) { const col: Rgb = o.his ? [0.36, 0.025, 0.03] : ([[0.6, 0.36, 0.05], [0.04, 0.3, 0.32], [0.45, 0.08, 0.2], [0.1, 0.3, 0.1]] as Rgb[])[i]!; k.mat(BRASS, K.metal).rod([-1.2, 14.6, z], [1.2, 14.6, z], 0.03, 6); for (const s of [-1, 1]) k.rod([s * 1.1, 14.6, z], [s * 1.1, 20.5, z], 0.008, 3); k.mat(col, K.leaf); for (const e of [0.01, -0.01]) { const a: P3 = [-1, 14.55, z + e], b: P3 = [1, 14.55, z + e], c: P3 = [1, 11.3, z + e], f: P3 = [0, 10.7, z + e], g: P3 = [-1, 11.3, z + e]; if (e > 0) { k.quad(g, c, b, a); k.tri(g, f, c); } else { k.quad(a, b, c, g); k.tri(c, f, g); } }
    // The diamond and its three chevrons, in cream: small, and only his own.
    if (o.his) for (const e of [1, -1]) k.at(0, 12.9, z + e * 0.02, () => { k.mat([0.02, 0.018, 0.018], K.leaf).quad([-0.55, 0, 0], [0, -0.75, 0], [0.55, 0, 0], [0, 0.75, 0]); k.mat(CREAM, K.leaf); for (let j = 0; j < 3; j++) { const y = 0.16 - j * 0.24, w = 0.3; k.quad([-w, y, 0.01], [0, y - 0.2, 0.01], [0, y - 0.1, 0.01], [-w, y + 0.1, 0.01]); k.quad([0, y - 0.2, 0.01], [w, y, 0.01], [w, y + 0.1, 0.01], [0, y - 0.1, 0.01]); } }, e > 0 ? 0 : Math.PI); }
  if (o.free) for (let i = 0; i < 26; i++) { const x = r.range(-4.6, 4.6), z = r.range(-20, 20), y = r.range(11.5, 15), c = r.pick([[0.55, 0.05, 0.04], [0.05, 0.32, 0.34], [0.66, 0.46, 0.05], [0.5, 0.14, 0.28], [0.12, 0.34, 0.1]] as Rgb[]); k.mat(c, K.leaf).at(x, y, z, () => { k.lathe([[0.85, 0], [0.5, 0.26], [0, 0.4]], 8); k.lathe([[0, 0.39], [0.5, 0.25], [0.85, -0.01]], 8); k.mat(BRASS, K.metal).rod([0, 0.3, 0], [0, -0.5, 0], 0.012, 4); }, r.range(0, 3), r.range(-0.3, 0.3)); } yield;
  for (const y of [3.6, up + 3.9, L2 + 4.1]) for (const s of [-1, 1]) for (const z of [-14, 0, 14]) pendant(d, s * (edge + 1.6), y, z, y > 12 ? 19 : Math.ceil(y / up) * up - 0.34, [1, 0.8, 0.52], BRASS, 0.17, y > 12 ? 5 : 2.6, 4, 4); for (const z of [20, 8, -8, -20]) { d.bulb(0, 13, z, mix([1, 0.78, 0.5], [0.85, 0.92, 1], o.day), 5 + 6 * o.day, 8); } yield;
}
/** One of his bills, as large as a house, on the end wall. */
export function hugeBill(d: HallDeck, n: number, x: number, y: number, z: number, a: number, w: number) { const cv = document.createElement('canvas'); cv.width = 480; cv.height = 640; bill(cv.getContext('2d')!, n, 480, 640); const t = d.own(new THREE.CanvasTexture(cv)); t.colorSpace = THREE.SRGBColorSpace; const m = new THREE.Mesh(d.own(new THREE.PlaneGeometry(w, (w * 4) / 3)), d.own(new THREE.MeshBasicMaterial({ map: t, color: new THREE.Color(0.55, 0.55, 0.55) }))); m.position.set(x, y, z); m.rotation.y = a; d.group.add(m); return m; }

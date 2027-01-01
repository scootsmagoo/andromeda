import * as THREE from 'three';
import { TAU, type Rgb } from '../../core/math';
import { Rng } from '../../core/rng';
import { dim, mix } from '../../universe/civic/lay';
import { type Good, type Trade } from '../../universe/goods';
import type { HallDeck } from '../inside-two-deck';
import { LEAF, block, bush, pendant, rug, stool, tree } from '../inside-two-parts';
import { Board, css, fit, font } from '../steads/nightlife-room';
import { K, type Kit } from '../stationkit';
import { mark } from '../strutt';
import { thingGeo } from '../things';
import { SHAPE, drawGood } from './shopgoods';

/**
 * The inside of a shop, for game/capital/shop.ts: a room with a door in front, a counter at the back, and a bay with a lamp of its own for
 * everything that is sold. Each bay has one of the thing to take up and, where they are small, more of it behind; its name and price are on the lip.
 */
/** How it is done up. `panel`: dark wood, paper and brass. `white`: pale, one colour. `den`: low, dark, coloured lamps. `vault`: brick under a barrel roof. */
export type Dress = 'panel' | 'white' | 'den' | 'vault';
export interface RoomLook { dress: Dress; /** Its colour. */ tint: Rgb; /** Of its lamps. */ light: Rgb; size: 's' | 'm' | 'l' }
/** Where a thing is, which way its bay faces, where one stands to look at it. */
export interface Bay { good: Good; at: [number, number, number]; a: number; stand: [number, number]; mesh: THREE.Mesh; home: THREE.Vector3; scale: number; /** How big it is, held up. */ big: number }
export interface Shop3 { bays: Bay[]; hx: number; hz: number; h: number; counter: { z: number; y: number; w: number }; keeper: [number, number, number]; mirror: { x: number; z: number; a: number }; parcel: THREE.Mesh; tags: () => void }
export const SIZES = { s: [4.2, 6], m: [5.6, 7.6], l: [7.4, 9.6] } as const;
/** How many things there is room for. */
export const ROOMS = { s: 8, m: 14, l: 20 } as const;
const CREAM: Rgb = [0.72, 0.67, 0.56], DARK: Rgb = [0.03, 0.03, 0.034], BRASS: Rgb = [0.55, 0.35, 0.11], WOOD: Rgb = [0.2, 0.1, 0.045];
export const goodGeo = (g: Good) => thingGeo(g.id.startsWith('own:') ? `ware:${g.id}` : `item:${g.id}`, (k) => drawGood(k, g));
/** How big it is as drawn, and how much larger it stands on a shelf: a ring has to be seen from the door. */
function measure(g: Good) { const e = goodGeo(g); if (!e.boundingBox) e.computeBoundingBox(); const b = e.boundingBox!, w = b.max.x - b.min.x, h = b.max.y - b.min.y, l = b.max.z - b.min.z, m = Math.max(w, h, l); return { w, h, l, y: b.min.y, s: Math.min(2.3, Math.max(1, 0.3 / m)), n: e.getAttribute('position').count }; }

/** What the walls and wood are, by how it is done up. */
function palette(o: RoomLook) {
  const t = o.tint; switch (o.dress) {
    case 'white': return { wall: [0.62, 0.61, 0.58] as Rgb, dado: mix([0.55, 0.54, 0.5], t, 0.25), floor: [0.5, 0.47, 0.42] as Rgb, roof: [0.66, 0.65, 0.62] as Rgb, wood: [0.5, 0.46, 0.4] as Rgb, back: mix([0.6, 0.58, 0.54], t, 0.5), metal: [0.5, 0.5, 0.52] as Rgb, amb: [0.34, 0.33, 0.32] as Rgb, h: 4.1, power: 1 };
    case 'den': return { wall: mix([0.05, 0.045, 0.05], t, 0.2), dado: [0.05, 0.035, 0.03] as Rgb, floor: [0.1, 0.07, 0.055] as Rgb, roof: [0.05, 0.045, 0.045] as Rgb, wood: [0.11, 0.06, 0.035] as Rgb, back: mix([0.1, 0.07, 0.06], t, 0.45), metal: BRASS, amb: [0.09, 0.085, 0.09] as Rgb, h: 3.1, power: 0.75 };
    case 'vault': return { wall: [0.34, 0.2, 0.13] as Rgb, dado: [0.22, 0.13, 0.09] as Rgb, floor: [0.3, 0.27, 0.23] as Rgb, roof: [0.42, 0.28, 0.19] as Rgb, wood: [0.24, 0.14, 0.07] as Rgb, back: mix([0.3, 0.2, 0.13], t, 0.5), metal: [0.09, 0.09, 0.1] as Rgb, amb: [0.16, 0.14, 0.12] as Rgb, h: 3.2, power: 0.95 };
    default: return { wall: mix([0.16, 0.13, 0.1], t, 0.55), dado: WOOD, floor: [0.22, 0.13, 0.07] as Rgb, roof: [0.5, 0.46, 0.38] as Rgb, wood: WOOD, back: mix(CREAM, t, 0.35), metal: BRASS, amb: [0.2, 0.18, 0.15] as Rgb, h: 3.9, power: 0.95 };
  }
}
export type Pal = ReturnType<typeof palette>;
/** One bay against a wall: a console below, the thing at the height of a hand, and a shelf or two of the same above. */
function bay(d: HallDeck, P: Pal, g: Good, x: number, z: number, a: number, w: number, light: Rgb, rng: Rng, place: Place) {
  const k = d.k, M = measure(g), tall = M.h * M.s > 0.52, top = tall ? 0.34 : 0.98, deep = 0.56, H = P.h > 3.5 ? 2.75 : 2.5;
  k.at(x, 0, z, () => {
    k.mat(P.back, K.leaf).box(0, top, -deep / 2 + 0.02, w - 0.1, H - top, 0.03); k.mat(P.wood); for (const s of [-1, 1]) k.box(s * (w / 2 - 0.035), 0, 0, 0.07, H, deep, 0.01); k.box(0, H, 0.02, w + 0.02, 0.1, deep + 0.08, 0.02); k.box(0, top - 0.06, 0.05, w - 0.06, 0.06, deep + 0.1, 0.012);
    k.mat(dim(P.wood, 0.8)).box(0, 0.08, 0, w - 0.14, top - 0.14, deep - 0.06); k.mat(P.metal, K.metal); if (!tall) for (const s of [-1, 1]) { k.mat(P.wood).box((s * w) / 4, 0.16, deep / 2 - 0.02, w / 2 - 0.16, top - 0.34, 0.03, 0.008); k.mat(P.metal, K.metal).ball(s * 0.07, top * 0.55, deep / 2 + 0.01, 0.022, 8); }
    k.glow(light, 5).box(0, H - 0.05, deep / 2 - 0.05, w - 0.3, 0.03, 0.05); k.mat(P.metal, K.metal).box(0, H - 0.09, deep / 2 - 0.01, w - 0.2, 0.1, 0.02);
    // More of the same, where there is room for it, each a little out of line.
    const s = Math.min(M.s, 1.5), ww = Math.max(M.w, M.l * 0.6) * s + 0.06, n = M.n > 5200 ? 0 : Math.min(M.n > 2200 ? 2 : 4, Math.floor((w - 0.3) / ww)), put = (px: number, py: number, pz: number, ry: number, q: number) => k.at(px, py - M.y * q, pz, () => drawGood(k, g, rng.int(1, 999)), ry, 0, 0, q);
    if (tall) { if (M.n < 5200 && M.w * M.s < 0.7) for (const e of [-1, 1]) put(e * (w / 2 - 0.1 - (M.w * M.s) / 2) * 0.86, top, -0.12, rng.range(-0.4, 0.4), M.s * 0.92); }
    else for (const [y, m] of H > 2.6 ? [[1.62, n], [2.1, n]] as const : [[1.66, n]] as const) { k.mat(P.wood).box(0, y - 0.03, -0.08, w - 0.14, 0.03, deep - 0.22, 0.006); if (M.h * s < 0.42) for (let i = 0; i < m; i++) put((i - (m - 1) / 2) * ((w - 0.3) / Math.max(m, 1)), y, -0.08, rng.range(-0.5, 0.5), s); }
  }, a);
  d.solid({ x, z, hx: w / 2, hz: deep / 2 + 0.04, a, b: 0, t: 2.4 }); const s = Math.sin(a), c = Math.cos(a); d.bulb(x + s * 0.55, tall ? 2.3 : 2.1, z + c * 0.55, light, 1.5 * P.power, 1.15, true); place(g, M, [x + s * 0.06, top, z + c * 0.06], a, [x + s * 1.15, z + c * 1.15], tall, [x + s * (deep / 2 + 0.105), top - 0.03, z + c * (deep / 2 + 0.105)]);
}
type Place = (g: Good, M: ReturnType<typeof measure>, at: [number, number, number], a: number, stand: [number, number], tall: boolean, tag: [number, number, number]) => void;

/** A lamp of its own for each trade, and a thing or two about the room that could not be in any other. */
function dressing(d: HallDeck, k: Kit, P: Pal, t: Trade, o: RoomLook, rng: Rng, hx: number, hz: number) {
  const corner = (x: number, z: number) => { if (t === 'flowers' || t === 'cafe' || t === 'gifts' || rng.chance(0.5)) { k.mat(mix(P.wall, [0.3, 0.16, 0.1], 0.5)); k.at(x, 0, z, () => k.lathe([[0.2, 0], [0.28, 0.42], [0.3, 0.45], [0.26, 0.45], [0.24, 0.4], [0, 0.4]], 14)); d.solid({ x, z, hx: 0.3, hz: 0.3, r: 0.3, b: 0, t: 0.45 }); if (rng.chance(0.4)) tree(d, rng, x, 0.4, z, 1.7); else bush(k, rng, x, 0.85, z, 0.55, LEAF); } else stool(d, x, z, P.wood, o.tint); };
  corner(hx - 0.55, hz - 0.6); corner(-hx + 0.55, hz - 0.6);
  // Hung from the roof, where the trade has something that hangs.
  const over = (n: number, f: (x: number, y: number, z: number, i: number) => void) => { for (let i = 0; i < n; i++) f(rng.range(-hx * 0.7, hx * 0.7), P.h - rng.range(0.5, 0.9), rng.range(-hz * 0.5, hz * 0.7), i); }, cord = (x: number, y: number, z: number) => k.mat(DARK, K.metal).rod([x, y, z], [x, P.h, z], 0.004, 3);
  if (t === 'umbrellas') over(9, (x, y, z, i) => { cord(x, y + 0.1, z); const c: Rgb = [[0.5, 0.05, 0.035], [0.04, 0.3, 0.32], [0.7, 0.5, 0.06], [0.5, 0.12, 0.25]][i % 4] as Rgb; k.at(x, y - 0.95, z, () => SHAPE.parasol!(k, c, mix(c, CREAM, 0.6), 0, rng), rng.range(0, 6)); });
  if (t === 'music') over(5, (x, y, z) => { cord(x, y, z); k.mat(BRASS, K.metal).at(x, y - 0.3, z, () => k.lathe([[0.02, 0.3], [0.03, 0.2], [0.05, 0.12], [0.16, 0]], 16), 0, rng.range(-0.4, 0.4)); });
  if (t === 'pets') over(4, (x, y, z) => { cord(x, y, z); k.mat(BRASS, K.metal); for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU, c = Math.cos(a) * 0.17, s = Math.sin(a) * 0.17; k.rod([x + c, y - 0.42, z + s], [x + c, y - 0.14, z + s], 0.004, 3); k.rod([x + c, y - 0.14, z + s], [x, y, z], 0.004, 3); } k.at(x, y - 0.44, z, () => k.lathe([[0, 0], [0.18, 0], [0.18, 0.02], [0, 0.02]], 16)); });
  if (t === 'lamps') over(8, (x, y, z, i) => { cord(x, y, z); k.glow(([[1, 0.6, 0.25], [1, 0.35, 0.2], [0.5, 0.85, 0.7], [1, 0.8, 0.45]] as Rgb[])[i % 4]!, 3).at(x, y - 0.26, z, () => k.lathe([[0.03, 0], [0.13, 0.07], [0.15, 0.14], [0.1, 0.22], [0.03, 0.26]], 14)); });
  if (t === 'arms' || t === 'tools') { k.mat([0.5, 0.32, 0.02], K.hazard).box(0, 0.004, hz - 1.5, 3.2, 0.006, 0.5); }
}

/** Builds one. Areas and the door come before the first breath, as raise() wants it. */
export function* shopRoom(d: HallDeck, o: { look: RoomLook; goods: readonly Good[]; trade: Trade; name: string; seed: number; /** What is over the counter, in large. */ over?: Good; /** What the Ministry has to say here: 2 his picture and his list, 1 a pale place where they hung, 0 nothing. */ his: number; /** What comes in at the window, and how bright. */ dayish: number; /** What things are drawn with. */ mat: THREE.Material; price(g: Good): number }, give: (s: Shop3) => void): Generator<void, void> {
  const [hx, hz] = SIZES[o.look.size], P = palette(o.look), rng = new Rng(o.seed), L = o.look.light, k = d.k, barrel = o.look.dress === 'vault', h = P.h;
  d.area({ x: 0, z: 0, hx, hz, h, ...(barrel ? { roof: 'barrel' as const, rise: 1.3, along: 'z' as const } : {}), coat: { wall: P.wall, dado: P.dado, dh: 1, trim: P.metal, floor: P.floor, fk: o.look.dress === 'panel' ? K.leaf : K.tile, roof: P.roof, rk: o.look.dress === 'white' ? K.wall : K.leaf }, amb: P.amb });
  d.door = { pos: new THREE.Vector3(0, 0, hz - 1.1), face: new THREE.Vector3(0, 0, -1) }; d.u.uMist!.value.set(P.amb[0] * 0.2, P.amb[1] * 0.2, P.amb[2] * 0.2, 0); yield;
  const bays: Bay[] = [], tags: { at: [number, number, number]; a: number; g: Good; w: number }[] = [], mat = o.mat;
  const place: Place = (g, M, at, a, stand, tall, tag) => { const m = new THREE.Mesh(goodGeo(g), mat); m.scale.setScalar(M.s); m.position.set(at[0], at[1] - M.y * M.s, at[2]); m.rotation.y = a; d.group.add(m); bays.push({ good: g, at: [stand[0], tall ? 1.1 : at[1], stand[1]], a, stand, mesh: m, home: m.position.clone(), scale: M.s, big: Math.max(M.w, M.h, M.l) * M.s }); tags.push({ at: tag, a, g, w: 0.78 }); };
  // ---- Front: the door, and a window on each side of it with the street in it.
  const out = mix([0.16, 0.13, 0.22], [0.75, 0.82, 0.9], o.dayish); k.at(0, 0, hz, () => { k.mat(P.wood); for (const s of [-1, 1]) k.box(s * 0.85, 0, -0.06, 0.16, 2.6, 0.2, 0.02); k.box(0, 2.6, -0.06, 1.9, 0.16, 0.22, 0.02); k.mat(dim(P.wood, 0.8)).box(0, 0, -0.03, 1.56, 2.6, 0.06); k.glow(out, 1 + 1.4 * o.dayish).box(0, 1, -0.07, 1.1, 1.35, 0.02); k.mat(P.metal, K.metal).rod([0.58, 0.95, -0.12], [0.58, 1.3, -0.12], 0.018, 7);
    const w = hx - 1.9, x = 1.15 + w / 2 + 0.15; for (const s of [-1, 1]) { k.glow(out, 0.9 + 1.5 * o.dayish).box(s * x, 0.85, -0.03, w, 1.9, 0.02); k.mat(P.wood); k.box(s * x, 0.7, -0.22, w + 0.2, 0.15, 0.5, 0.02); k.box(s * x, 2.75, -0.06, w + 0.2, 0.13, 0.18, 0.02); for (const e of [-1, 0, 1]) k.box(s * x + (e * w) / 2, 0.85, -0.05, 0.07, 1.9, 0.08); } });
  for (const s of [-1, 1]) d.bulb(s * hx * 0.55, 1.9, hz - 1, out, 0.5 + 1.6 * o.dayish, 2.6);
  yield;
  // ---- Along the walls, then the tables in the middle.
  const goods = [...o.goods], W = 1.72, side = Math.floor((2 * hz - 5.4) / W), z0 = hz - 1.9 - W / 2, isles = o.look.size === 's' ? 1 : o.look.size === 'm' ? 2 : 3; let n = 0;
  for (let i = 0; i < side * 2 && n < goods.length; i++) { const s = i % 2 ? 1 : -1; bay(d, P, goods[n++]!, s * (hx - 0.32), z0 - (i >> 1) * W, s > 0 ? -Math.PI / 2 : Math.PI / 2, W - 0.06, L, rng, place); yield; }
  for (let i = 0; i < isles * 2 && n < goods.length; i++) {
    const g = goods[n++]!, M = measure(g), tall = M.h * M.s > 0.52, top = tall ? 0.3 : 0.94, s = i % 2 ? 1 : -1, z = (isles === 1 ? 0.4 : hz * 0.42 - (i >> 1) * (hz * 0.86) / isles) - 0.2, x = s * (o.look.size === 's' ? 0.62 : 0.78), a = s * Math.PI / 2; k.at(x, 0, z, () => { k.mat(P.wood).box(0, 0, 0, 0.7, top - 0.05, 0.7, 0.02); k.mat(P.metal, K.metal).box(0, top * 0.5, 0, 0.72, 0.02, 0.72); k.mat(mix(P.back, CREAM, 0.3), K.leaf).box(0, top - 0.05, 0, 0.8, 0.05, 0.8, 0.012); });
    d.solid({ x, z, hx: 0.4, hz: 0.4, b: 0, t: top }); d.bulb(x + s * 0.4, 2.3, z, L, 1.5 * P.power, 1.2, true); place(g, M, [x, top, z], a, [x + s * 1, z], tall, [x + s * 0.406, top - 0.075, z]); yield;
  }
  // ---- The counter, whoever is behind it, and what is behind them.
  const cz = -hz + 2.35, cw = Math.min(hx * 1.15, 6.4), ky = 1.02; block(d, 0, 0, cz, cw, ky - 0.05, 0.62, 0.02); k.mat(P.wood); k.at(0, 0, cz, () => { k.box(0, ky - 0.05, 0, cw + 0.12, 0.06, 0.78, 0.015); const m = Math.round(cw / 0.8); for (let i = 0; i < m; i++) { k.mat(i % 2 ? P.back : dim(P.back, 0.75), K.leaf).box((i - (m - 1) / 2) * (cw / m), 0.14, 0.315, cw / m - 0.1, ky - 0.32, 0.02, 0.006); } k.mat(P.metal, K.metal).rod([-cw / 2, 0.16, 0.46], [cw / 2, 0.16, 0.46], 0.022, 8);
    // A till, and a lamp to read the small print by.
    k.at(cw * 0.34, ky + 0.01, -0.05, () => { k.mat(P.metal, K.metal).box(0, 0, 0, 0.42, 0.14, 0.36, 0.02); k.at(0, 0.14, -0.05, () => k.box(0, 0, 0, 0.38, 0.2, 0.18, 0.03), 0, -0.25); for (let i = 0; i < 12; i++) k.mat(CREAM, K.leaf).ball(-0.12 + (i % 4) * 0.08, 0.2 - Math.floor(i / 4) * 0.035, 0.1 + Math.floor(i / 4) * 0.045, 0.014, 6, 0.008); k.glow([1, 0.75, 0.35], 2).box(0, 0.37, -0.1, 0.24, 0.05, 0.02); }, Math.PI); });
  pendant(d, -cw * 0.28, 2.15, cz, h, L, P.metal, 0.17, 2.6 * P.power, 3); pendant(d, cw * 0.28, 2.15, cz, h, L, P.metal, 0.17, 2.6 * P.power, 3); yield;
  k.at(0, 0, -hz, () => { const bw = hx * 2 - 1.2, cols = Math.round(bw / 1.1); k.mat(P.wood); for (let i = 0; i <= 4; i++) k.box(0, 0.4 + i * 0.48, 0.17, bw, 0.035, 0.32); for (let i = 0; i <= cols; i++) k.box(-bw / 2 + (i * bw) / cols, 0, 0.17, 0.05, 2.36, 0.34);
    const S = goods.filter((g) => { const m = measure(g); return m.h * Math.min(1.4, m.s) < 0.4 && m.n < 2600; }); if (S.length) { let t = 0; for (let i = 0; i < cols * 4; i++) { if (rng.chance(0.12)) continue; const g = S[(i * 7 + 3) % S.length]!, m = measure(g), q = Math.min(1.4, m.s), x = -bw / 2 + ((i % cols) + 0.5) * (bw / cols), y = 0.42 + Math.floor(i / cols) * 0.48; if ((t += m.n) > 30000) break; for (const e of m.w * q < 0.36 ? [-0.24, 0.24] : [0]) k.at(x + e, y - m.y * q, 0.18, () => drawGood(k, g, i), rng.range(-0.6, 0.6), 0, 0, q); } } }); yield;
  // What they sell, in large, over the counter.
  const G = o.over ?? goods[0]; if (G) { const m = measure(G), q = 1.05 / Math.max(m.w, m.h, 0.01), y = Math.min(h - 0.35 - m.h * q, 2.5); k.mat(DARK, K.metal).rod([0, y + m.h * q * 0.9, cz - 0.9], [0, h + (barrel ? 1.2 : 0), cz - 0.9], 0.02, 5); k.at(0, y - m.y * q, cz - 0.9, () => drawGood(k, G, 1), 0, 0, 0, q); d.bulb(0, y + 0.2, cz + 0.9, L, 2, 1.6, true); }
  const name = new Board(d, 0, h - 0.32, cz + 0.12, 0, Math.min(cw, 4.6), 0.46, 170, 0.9); name.show('n', (g, w, H) => { g.fillStyle = css(dim(o.look.tint, o.look.dress === 'white' ? 0.9 : 0.5)); g.fillRect(0, 0, w, H); g.strokeStyle = css(mix(L, BRASS, 0.4)); g.lineWidth = 4; g.strokeRect(6, 6, w - 12, H - 12); g.fillStyle = '#fff3da'; g.textAlign = 'center'; fit(g, o.name, w / 2, H / 2 + 2, H * 0.6, w - 50, 600); });
  k.mat(DARK, K.metal); for (const s of [-1, 1]) k.rod([s * 1.2, h - 0.1, cz + 0.1], [s * 1.2, h + (barrel ? 1 : 0), cz + 0.1], 0.008, 4); k.mat(P.wood).box(0, h - 0.57, cz + 0.085, Math.min(cw, 4.6) + 0.1, 0.5, 0.05, 0.01);
  dressing(d, k, P, o.trade, o.look, rng, hx, hz); rug(d, 0, hz * 0.1, 0, o.look.size === 's' ? 0.9 : 1.1, hz * 1.35, dim(o.look.tint, 0.75), mix(o.look.tint, BRASS, 0.5)); yield;
  // ---- A glass to see oneself in, and the Ministry's corner.
  const mx = -hx + 1.15, mz = -hz + 0.55; k.at(hx - 0.9, 0, -hz + 1.05, () => { k.mat(P.metal, K.metal).box(0, 0.1, 0, 0.9, 2.05, 0.06, 0.02); k.glow(mix([0.42, 0.46, 0.5], P.wall, 0.45), 0.55).box(0, 0.18, 0.035, 0.76, 1.88, 0.01); k.mat([0.7, 0.72, 0.74], K.metal).box(-0.17, 0.5, 0.042, 0.05, 1.3, 0.002); k.mat(P.metal, K.metal); for (const s of [-1, 1]) k.box(s * 0.35, 0, 0.05, 0.08, 0.14, 0.4, 0.02); }, -Math.PI / 4); d.solid({ x: hx - 0.9, z: -hz + 1.05, hx: 0.45, hz: 0.1, a: -Math.PI / 4, b: 0, t: 2.1 });
  if (o.his) { const b = new Board(d, mx, 1.75, mz - 0.52, 0, 0.62, 0.84, 260, 0.62); b.show(`h${o.his}`, (g, w, H) => { if (o.his === 1) { g.fillStyle = css(dim(P.wall, 1.7)); g.fillRect(0, 0, w, H); g.fillStyle = css(dim(P.wall, 0.5)); g.beginPath(); g.arc(w / 2, 9, 4, 0, TAU); g.fill(); return; } g.fillStyle = '#e9e0c8'; g.fillRect(0, 0, w, H); g.save(); g.translate(w / 2, H * 0.24); mark(g, 0, 0, H * 0.17, '#e9e0c8', '#8d1a14'); g.restore(); g.fillStyle = '#1a1612'; g.textAlign = 'center'; fit(g, 'APPROVED GOODS', w / 2, H * 0.5, 22, w - 20, 700); g.font = font(11, 500); ['Hats, in order of height', 'Books, as listed', 'Toys, facing forward', 'Cloth, straight', 'Noise, none after nine'].forEach((s, i) => g.fillText(s, w / 2, H * 0.6 + i * 15)); }); k.mat(P.metal, K.metal).box(mx, 1.3, mz - 0.545, 0.68, 0.9, 0.03, 0.01); }
  // ---- Ceiling lamps, by size.
  const rows = o.look.size === 's' ? 2 : 3; for (let i = 0; i < rows; i++) for (const s of o.look.size === 'l' ? [-1, 1] : [0]) pendant(d, s * hx * 0.4, h - 0.95, hz * 0.62 - (i * hz * 1.1) / rows, h + (barrel ? 1.25 : 0), L, P.metal, o.look.dress === 'white' ? 0.3 : 0.24, 4.6 * P.power, 5, 4); yield;
  // ---- The tags: one sheet for the lot.
  const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 1024; const g2 = cv.getContext('2d')!, tex = d.own(new THREE.CanvasTexture(cv)); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8; const CH = 1024 / 12, CW = 512;
  const draw = () => { g2.textBaseline = 'middle'; tags.forEach((t, i) => { const x = (i % 2) * CW, y = Math.floor(i / 2) * CH; g2.fillStyle = '#f3ead2'; g2.fillRect(x, y, CW, CH); g2.strokeStyle = css(o.look.tint, 0.8); g2.lineWidth = 5; g2.strokeRect(x + 5, y + 5, CW - 10, CH - 10); g2.fillStyle = '#1c1712'; g2.textAlign = 'left'; const pr = `${o.price(t.g).toLocaleString('en-US')} cr`; g2.font = font(38, 700); const pw = g2.measureText(pr).width; fit(g2, t.g.name, x + 20, y + CH / 2 + 2, 38, CW - 58 - pw, 600); g2.textAlign = 'right'; g2.font = font(38, 700); g2.fillStyle = css(dim(o.look.tint, 0.55)); g2.fillText(pr, x + CW - 20, y + CH / 2 + 2); }); tex.needsUpdate = true; }; draw();
  const pos: number[] = [], uv: number[] = [], ix: number[] = []; tags.forEach((t, i) => { const c = Math.cos(t.a), s = Math.sin(t.a), hw = t.w / 2, hh = (t.w * CH) / CW / 2, u0 = ((i % 2) * CW) / 1024, v1 = 1 - (Math.floor(i / 2) * CH) / 1024, b = pos.length / 3; for (const [e, f] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) { pos.push(t.at[0] + c * e * hw + s * 0.012, t.at[1] + f * hh, t.at[2] - s * e * hw + c * 0.012); uv.push(u0 + (e > 0 ? CW / 1024 : 0), v1 - (f > 0 ? 0 : CH / 1024)); } ix.push(b, b + 1, b + 2, b, b + 2, b + 3); });
  const tg = d.own(new THREE.BufferGeometry()); tg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); tg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); tg.setIndex(ix); d.group.add(new THREE.Mesh(tg, d.own(new THREE.MeshBasicMaterial({ map: tex, color: new THREE.Color(0.62, 0.62, 0.62) }))));
  const parcel = new THREE.Mesh(thingGeo('shop:parcel', (q) => { q.mat([0.42, 0.28, 0.15], K.leaf).box(0, 0, 0, 0.34, 0.2, 0.26, 0.012); q.mat([0.5, 0.05, 0.035], K.leaf).box(0, 0, 0, 0.346, 0.204, 0.025); q.box(0, 0, 0, 0.025, 0.206, 0.266); for (const s of [-1, 1]) q.at(s * 0.035, 0.22, 0, () => q.ball(0, 0, 0, 0.035, 9, 0.016), 0, 0, s * 0.5); }), mat); parcel.position.set(0, ky, cz); parcel.visible = false; d.group.add(parcel);
  give({ bays, hx, hz, h, counter: { z: cz, y: ky, w: cw }, keeper: [0, 0, cz - 0.85], mirror: { x: hx - 1.55, z: -hz + 1.75, a: -Math.PI / 4 }, parcel, tags: draw });
}

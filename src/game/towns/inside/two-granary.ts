import * as THREE from 'three';
import type { Rgb } from '../../../core/math';
import { falls, specks, water } from '../../../render/inside-two-air';
import { LEAF, SOIL, WOOD, bench, block, coat, column, crate, crop, frame, gate, pendant, planter, rail, sack, stairs, table, tree, tube } from '../../../render/inside-two-parts';
import type { HallDeck } from '../../../render/inside-two-deck';
import { K, Kit } from '../../../render/stationkit';
import { dim, mix } from '../../../universe/civic/lay';
import { GROW } from '../../../universe/civic/granary';
import { feedStable } from './two-give';
import { POSE, raise, type Host } from './two-host';
import type { InsideMaker } from './index';
import { FAMILY, SEEDS, seedOf, sortPay, type Seed } from './two-play';

/** Under the glass of the Terraces: a long house of beds and gangways, the palm court at the end of it, the vault where the seeds are kept, and the store that feeds things. */

const SKY = (d: number): Rgb => [0.42 + 0.3 * d, 0.6 + 0.3 * d, 1];
/** The bent glass over a house: bars, panes that hold the light of whatever is outside, and what light that lets in. */
export function glassRoof(d: HallDeck, h: Host, z0: number, z1: number, hx: number, y: number, rise: number, point: number, gap = 2) {
  const k = d.k, T = h.T, n = 12, day = h.day, sky = SKY(day), at = (q: number): [number, number] => { const a = (q / n) * Math.PI, s = Math.sin(a), u = -Math.cos(a) * hx; return [u, y + rise * (point > 1.1 ? (1 - Math.abs(u) / hx) * 0.6 + s * 0.4 : s)]; };
  for (let j = 0; j < n; j++) { const [x0, y0] = at(j), [x1, y1] = at(j + 1), up = Math.sin(((j + 0.5) / n) * Math.PI); k.glow(sky, 0.05 + day * (0.5 + 0.75 * up)); k.quad([x0, y0, z1], [x0, y0, z0], [x1, y1, z0], [x1, y1, z1]); }
  k.mat(mix(T.metal, [0.8, 0.8, 0.78], T.style === 'clean' ? 0.6 : 0.15)); for (let z = z0, i = 0; z <= z1 + 0.01; z += gap, i++) for (let j = 0; j < n; j++) { const a = at(j), b = at(j + 1); k.bar([a[0], a[1], z], [b[0], b[1], z], i % 3 ? 0.07 : 0.24, i % 3 ? 0.1 : 0.32); }
  for (let j = 1; j < n; j++) { const a = at(j); k.bar([a[0], a[1], z0], [a[0], a[1], z1], j === n / 2 ? 0.3 : 0.08); }
  if (day > 0.02) for (let z = z0 + 4; z < z1; z += 8) for (const s of [-1, 1]) d.bulb(s * hx * 0.4, y + rise * 0.45, z, sky, 7 * day, 9);
}
/** A lamp that plants think is the sun. */
const sunlamp = (d: HallDeck, x: number, y: number, z: number, l: number, c: Rgb, p: number) => { const k = d.k; k.mat([0.2, 0.2, 0.2]).box(x, y, z, 0.5, 0.12, l, 0.03); k.glow(c, 3.2).box(x, y - 0.03, z, 0.36, 0.03, l - 0.15); for (const s of [-1, 1]) k.mat([0.1, 0.1, 0.1]).rod([x, y, z + (s * l) / 3], [x, y + 4, z + (s * l) / 3], 0.012, 4); d.bulb(x, y - 0.5, z, c, p, 3.4); };

export const granaryGreat: InsideMaker = (c, of) => raise(c, of, function* (d, h) {
  const T = h.T, r = h.rng, k = d.k, day = h.day, iron = T.dark, H = 5, RISE = T.style === 'clean' ? 4.6 : 7, WARM: Rgb = mix([1, 0.78, 0.5], T.glow, 0.3), PINK: Rgb = mix([1, 0.72, 0.6], GROW, 0.15), flip = r.chance(0.5) ? 1 : -1;
  const C = coat(T, { wall: mix(T.pale, T.stone, 0.4), dado: mix(T.stone, T.dark, 0.35), dh: 1.4, floor: mix(T.stone, [0.35, 0.33, 0.28], 0.5), fk: K.tile });
  d.area({ x: 0, z: 2, hx: 12, hz: 20, h: H, roof: 'barrel', rise: RISE, along: 'z', dim: 0.62, coat: C, amb: [0.24 + 0.3 * day, 0.26 + 0.36 * day, 0.28 + 0.34 * day], bare: { roof: true } });
  d.area({ x: 0, z: -27, hx: 11.5, hz: 11.5, r: 11.5, h: 7, roof: 'dome', rise: 8, dim: 0.72, coat: { ...C, dado: undefined, floor: mix(T.stone, T.pale, 0.5) }, amb: [0.3 + 0.26 * day, 0.33 + 0.32 * day, 0.35 + 0.3 * day], bare: { roof: true } });
  const cold = coat(T, { wall: mix([0.55, 0.62, 0.68], T.pale, 0.3), dado: [0.16, 0.2, 0.25], floor: [0.3, 0.33, 0.36], roof: [0.4, 0.46, 0.52] }), store = coat(T, { wall: mix(T.wood, T.pale, 0.35), dado: T.wood, floor: mix(T.wood, T.stone, 0.4), fk: K.deck, roof: mix(T.wood, T.stone, 0.3) });
  d.area({ x: flip * 13, z: 3, hx: 2, hz: 1.4, h: 3, along: 'x', link: true, coat: cold }); d.area({ x: flip * 21.5, z: 3, hx: 7.5, hz: 8, h: 4.6, coat: cold, amb: [0.32, 0.42, 0.52] });
  d.area({ x: -flip * 13, z: 3, hx: 2, hz: 1.4, h: 3, along: 'x', link: true, coat: store }); d.area({ x: -flip * 21, z: 3, hx: 7, hz: 7, h: 4.4, roof: 'gable', rise: 1.6, along: 'z', coat: store, amb: [0.4, 0.34, 0.26] });
  d.door = { pos: new THREE.Vector3(0, 0, 20.4), face: new THREE.Vector3(0, 0, -1) }; d.glow.setRGB(0.28 + 0.4 * day, 0.3 + 0.45 * day, 0.3 + 0.42 * day); d.u.uMist!.value.set(0.12 + 0.2 * day, 0.15 + 0.25 * day, 0.14 + 0.22 * day, 0.0035);
  yield;
  gate(d, 0, 21.8, Math.PI, 3.6, 4, T, day > 0.4 ? [0.8, 0.9, 1] : WARM); glassRoof(d, h, -18, 22, 12, H, RISE, T.point);
  for (const s of [-1, 1]) frame(d, s * 11.85, 3, Math.PI / 2, 2.8, 3, T.pale, T.metal, { deep: 0.4 });
  yield;
  // The palm court: a dome of glass, a rock with water down it, and trees older than the town.
  { const n = 16, m = 8, sky = SKY(day), R = 11.5, P = (a: number, b: number): [number, number, number] => [Math.cos(a) * R * Math.cos(b), 7 + 8 * Math.sin(b), -27 + Math.sin(a) * R * Math.cos(b)]; for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const a0 = (i / n) * 6.2832, a1 = ((i + 1) / n) * 6.2832, b0 = (j / m) * 1.5708, b1 = ((j + 1) / m) * 1.5708; k.glow(sky, 0.05 + day * (0.45 + 0.8 * (j / m))).quad(P(a0, b0), P(a1, b0), P(a1, b1), P(a0, b1)); k.mat(T.metal).bar(P(a0, b0), P(a0, b1), 0.12); if (j) k.bar(P(a0, b0), P(a1, b0), 0.08); }
    if (day > 0.02) for (const [x, z] of [[-4, -24], [4, -24], [0, -32]] as const) d.bulb(x, 11, z, sky, 8 * day, 9); }
  { const rock = mix(T.stone, [0.25, 0.24, 0.22], 0.6); for (let i = 0; i < 16; i++) { const a = -1.5708 + (i - 7.5) * 0.17, q = 9.6 + 0.5 * Math.sin(i * 2.7), t = 1.2 + 3.6 * Math.exp(-(((i - 7.5) / 3.2) ** 2)) + r.range(-0.3, 0.4), s = r.range(1.4, 2.2); k.mat(dim(rock, r.range(0.8, 1.2)), K.leaf); block(d, Math.cos(a) * q, -0.2, -27 + Math.sin(a) * q, s, t, s, 0.35, r.range(0, 3)); if (i % 2) crop(k, r, Math.cos(a) * (q - 0.5), t - 0.25, -27 + Math.sin(a) * (q - 0.5), 0, dim(LEAF, 1.4), LEAF, 2.4); }
    k.mat(rock, K.leaf); block(d, 0, 0, -36.4, 3, 5.2, 1.6, 0.3); falls(d, [{ x: 0, z: -35.55, y0: 0.45, y1: 5, w: 2.2, a: 0, out: 0.7 }], [0.75, 0.9, 0.95]);
    k.mat(T.pale); k.at(0, 0, -33.2, () => k.lathe([[3.1, 0], [3.1, 0.55], [2.8, 0.6], [2.75, 0.1], [0, 0.1]], 28)); d.solid({ x: 0, z: -33.2, hx: 3, hz: 3, r: 3.1, ri: 2.75, b: 0, t: 0.6 }); water(d, [{ x: 0, z: -33.2, y: 0.46, r: 2.8 }], [0.05, 0.13, 0.12], [0.5, 0.75, 0.75], { on: { value: 0.45 + 0.5 * day } }); }
  yield;
  for (const [x, z, t, palm] of [[-7.2, -24, 9.5, 1], [7, -23.2, 8, 1], [-7.4, -31, 7, 0], [7.6, -30.6, 10, 1], [4.6, -34.6, 6, 0], [-4.8, -34.8, 8.5, 1]] as const) { k.mat(T.stone).at(x, 0, z, () => k.lathe([[1.25, 0], [1.25, 0.5], [1.05, 0.5], [1.05, 0.4], [0, 0.42]], 12, { flat: true })); d.solid({ x, z, hx: 1.2, hz: 1.2, r: 1.25, b: 0, t: 0.5 }); tree(d, r, x, 0.4, z, t, dim(LEAF, r.range(0.9, 1.4)), { palm: !!palm, fruit: palm ? undefined : [0.8, 0.35, 0.05] }); for (let i = 0; i < 5; i++) crop(k, r, x + Math.cos(i * 1.26) * 0.8, 0.42, z + Math.sin(i * 1.26) * 0.8, i % 2 ? 2 : 0, dim(LEAF, 1.5), [0.8, 0.25, 0.4], 1.3); yield; }
  for (const a of [-0.9, 0.9]) bench(d, Math.sin(a) * 4.6, -27 + Math.cos(a) * 3.6, a + Math.PI, 1.9, T.wood, true);
  // Beds down both sides, a second row above them on a gangway, and lamps for the nights.
  const BLOOM: Rgb[] = [[0.85, 0.15, 0.1], [0.95, 0.6, 0.08], [0.75, 0.2, 0.6], [0.9, 0.85, 0.7], [0.45, 0.2, 0.75]], rows = [17.4, 12.4, 7.4, -2, -7, -12];
  let bed = 0; const ripe: { mesh: THREE.Mesh; at: THREE.Vector3; key: string }[] = [];
  for (const s of [-1, 1]) for (const z of rows) {
    const kind = (bed + (of.seed % 4)) % 4, bloom = BLOOM[(bed * 2 + (of.seed >>> 3)) % 5]!, x = s * 4.6; planter(d, x, z, 2.4, 3.9, 0.62, mix(T.stone, T.pale, 0.4), 0, SOIL);
    for (let i = 0; i < 5; i++) for (const e of [-0.72, 0, 0.72]) crop(k, r, x + e, 0.54, z + (i - 2) * 0.72, kind, dim(LEAF, r.range(0.9, 1.5)), bloom, kind === 1 ? 1.1 : 1.25);
    // What is ready: it goes when it is picked, and grows again.
    const f = new Kit(); for (let i = 0; i < 5; i++) for (const e of [-0.72, 0.72]) { const b = r.range(-0.12, 0.12); f.mat(bloom).ball(e + b, (kind === 1 ? 1.35 : kind === 3 ? 1.1 : 0.86) + r.range(-0.1, 0.1), (i - 2) * 0.72 + b, 0.105, 8); f.mat(dim(LEAF, 1.8), K.leaf).ball(e + b, (kind === 1 ? 1.46 : kind === 3 ? 1.21 : 0.97), (i - 2) * 0.72 + b, 0.05, 5, 0.03); }
    ripe.push({ mesh: d.part(f, x, 0, z), at: new THREE.Vector3(s * 3, 0, z), key: `ripe${bed}` }); sunlamp(d, x, 3.7, z, 3.4, PINK, 2.6 + 2.4 * (1 - day)); bed++; yield;
  }
  // The gangways: up a stair at the door end, along over the outer beds.
  for (const s of [-1, 1]) {
    const g: Rgb = mix(T.metal, iron, 0.4), y = 2.9; for (const [z0, z1] of [[14, -17.8]] as const) { k.mat(g, K.deck).box(s * 10.4, y - 0.16, (z0 + z1) / 2, 2.6, 0.16, z0 - z1, 0.02); d.solid({ x: s * 10.4, z: (z0 + z1) / 2, hx: 1.3, hz: (z0 - z1) / 2, b: y - 0.16, t: y }); rail(d, [s * 9.15, y, z0], [s * 9.15, y, z1], g, iron); rail(d, [s * 9.15, y, z1], [s * 11.6, y, z1], g, iron); for (let z = z0; z >= z1; z -= 5.2) { k.mat(iron); k.rod([s * 9.2, 0, z], [s * 9.2, y, z], 0.07, 8); d.solid({ x: s * 9.2, z, hx: 0.08, hz: 0.08, r: 0.09, b: 0, t: y }); } }
    const run = stairs(d, s * 10.4, 14 + 12.1 * 0.34 + 0.0, 0, 2.2, 0, y, g); void run; rail(d, [s * 9.2, 0.1, 18.1], [s * 9.2, y, 14.1], g, iron, 0.95, 0.9);
    for (const z of [10.4, 6.8, -0.8, -5, -9.4, -13.6]) { for (let i = 0; i < 3; i++) { k.mat(mix(T.wood, T.stone, 0.4)).box(s * 11.55, y, z + (i - 1) * 1.05, 0.7, 0.5, 0.95, 0.03); crop(k, r, s * 11.55, y + 0.48, z + (i - 1) * 1.05, i === 1 ? 3 : 0, dim(LEAF, 1.3), r.pick(BLOOM), 1.2); } d.solid({ x: s * 11.55, z, hx: 0.38, hz: 1.6, b: y, t: y + 0.5 }); if (z !== 3) { k.mat(mix(T.wood, T.stone, 0.3)); block(d, s * 11.3, 0, z, 1.1, 0.7, 3, 0.03); for (let i = 0; i < 3; i++) crop(k, r, s * 11.3, 0.66, z + (i - 1) * 0.9, 0, dim(LEAF, r.range(0.7, 1.2)), LEAF, 1.5); } }
    for (let z = 12; z > -17; z -= 3.4) { k.mat(dim(LEAF, 1.3), K.leaf); tube(k, [[s * 9.2, y - 0.1, z], [s * 9.05, y - 0.7, z + 0.1], [s * 9.15, y - 1.3 - r.range(0, 0.5), z]], 0.05, 0.02, 4); crop(k, r, s * 9.1, y - 0.5, z, 0, dim(LEAF, 1.3), LEAF, 1.4); }
    yield;
  }
  // A channel down the middle, all the way from the falls.
  for (const s of [-1, 1]) { k.mat(T.pale).box(s * 0.62, 0, -5, 0.16, 0.16, 24, 0.02); } k.mat([0.05, 0.12, 0.11]).box(0, 0, -5, 1.1, 0.03, 24); water(d, [{ x: 0, z: -5, y: 0.1, hx: 0.55, hz: 12 }], [0.04, 0.12, 0.1], [0.4, 0.65, 0.6], { flow: -0.5, on: { value: 0.45 + 0.5 * day } });
  specks(d, { x: 0, y: 4, z: 0, hx: 9, hy: 4, hz: 19 }, 170, day > 0.4 ? [1, 0.95, 0.7] : [0.6, 1, 0.5], { size: 0.02, rise: 0.05, k: 0.9 });
  yield;
  yield* vault(d, h, flip * 21.5, 3, flip); yield* larder(d, h, -flip * 21, 3, -flip);
  // ---- Who is about
  const X = flip; h.folks = { max: 16, idle: 0.3, kin: [T.style === 'crystal' ? 'nuumi' : 'thessil', 0, 'thessil', 'veshi', 1, 'kyth', 3], cloth: [[0.12, 0.2, 0.08], [0.3, 0.22, 0.1], [0.4, 0.36, 0.26]], trades: ['grower', 'grafter', 'visitor', 'water keeper', 'student of roots'], lines: ['Mind the gangway. It is wet, and so is everything else.', 'Half the bread in this system started in that bed there. The other half started in the one next to it.', 'They lower the lamps at midnight so that the plants can sleep. The growers do not get a midnight.', 'The big palm was a seed when the first ship landed. It is the oldest thing in town that still takes visitors.', 'If a bed is ripe you may help pick it. A third of the basket is yours. That is the rule and it is older than the roof.'] };
  h.walk(-2, 19, -2, -15); h.walk(2, 18, 2, -15); h.walk(-7, 13, -7, -15); h.walk(7, 13, 7, -15); h.walk(-2, -21, 2, -22); h.walk(-3, -19, -6, -27); h.walk(X * 11, 3, X * 17, 3); h.walk(-10.2, 13, -10.2, -17, 2.9); h.walk(10.2, 13, 10.2, -17, 2.9);
  h.person({ id: 'gr1', at: [3, 0, 12], to: [4.6, 12], pose: POSE.tend, note: 'Grower' }); h.person({ id: 'gr2', at: [-3, 0, -7.6], to: [-4.6, -7.4], pose: POSE.tend, note: 'Grower' }); h.person({ id: 'gr3', kin: 'thessil', at: [6.4, 0, -2.4], to: [4.6, -2], pose: POSE.tend, note: 'Grower' });
  h.person({ id: 'rest1', at: [-3.6, 0, -24.76], to: [0, -30], pose: POSE.sit });
  // ---- Picking
  const basket = { n: 0 }, AGAIN = 900, ready = (key: string) => h.wait(key, AGAIN) <= 0;
  for (const b of ripe) h.spot(b.key, [b.at.x, 0, b.at.z], 'Pick what is ripe', () => { h.stamp(b.key); basket.n++; c.audio.munch(); c.say(`${basket.n} ${basket.n > 1 ? 'beds' : 'bed'} picked`, 'Take the basket to the weighing table in the store'); }, { reach: 1.9, hold: 1.2, when: () => ready(b.key) });
  h.each(() => { for (const b of ripe) b.mesh.visible = ready(b.key); });
  h.person({ id: 'weigh', name: 'Osk Tamarrow', note: 'Weighs the baskets', kin: 'korrum', at: [-X * 23.4, 0, 3], to: [0, 3], reach: 3, pose: POSE.work, meet: () => weigh() });
  const weigh = () => {
    const n = basket.n, purse = c.deals.p, home = purse.colonies, hungry = purse.beasts.list.length; if (!n) return h.ask('Osk Tamarrow', 'Weighs the baskets', 'Nothing in the basket. Pick a ripe bed or two out in the long house and bring them here. A third of what you pick is yours, in whatever form you like it.', [h.bye('Right')]);
    const paid = (what: string) => { basket.n = 0; c.audio.confirm(); c.talk.close(); c.say('Basket weighed', what); };
    h.ask('Osk Tamarrow', 'Weighs the baskets', `${n} ${n > 1 ? 'beds' : 'bed'}, and not bruised. Your third. How do you want it?`, [
      { label: `Credits`, note: `${n * 26} cr`, pick: () => { c.deals.earn(n * 26); paid(`${n * 26} cr for your share`); } },
      { label: 'To eat', note: `${n * 2} lamp berries, ${n} plant fibre`, pick: () => { c.pack.add('berry', n * 2); c.pack.add('fibre', n); paid(`${n * 2} lamp berries and ${n} plant fibre`); } },
      { label: home.length ? `Send it to ${home[0]!.name}` : 'Send it to a colony', off: home.length ? undefined : 'You have no colony', note: 'Food for the people there', pick: () => { for (const q of home) q.food += n * 5; paid(`${n * 5} meals are on their way to ${home.length > 1 ? 'each of your colonies' : home[0]!.name}`); } },
      { label: 'Feed for my animals', off: hungry ? undefined : 'You have no animals', note: 'They will all be full', pick: () => { feedStable(purse.beasts); paid(`Your ${hungry > 1 ? 'animals have' : 'animal has'} been sent a very good dinner`); } },
    ]);
  };
  h.mark('m1', [X * 12, 2.6, 3], 'Seed vault', 'Help sort the seeds'); h.mark('m2', [-X * 12, 2.6, 3], 'Store', 'Where the baskets are weighed');
});

/** The cold room: walls of drawers and jars, and the long table where seeds are told apart by hand. */
export function* vault(d: HallDeck, h: Host, X: number, Z: number, s: number): Generator<void, void> {
  const { k } = d, r = h.rng, T = h.T, c = h.c, ICE: Rgb = [0.6, 0.85, 1], steel: Rgb = [0.34, 0.38, 0.42];
  for (const e of [-1, 1]) { const z = Z + e * 7.4; for (let i = 0; i < 7; i++) { const x = X + (i - 3) * 2.05; k.mat(steel).box(x, 0, z, 1.95, 3.7, 0.8, 0.03); for (let q = 0; q < 5; q++) for (const o of [-0.62, 0, 0.62]) { k.mat(mix(steel, T.accent, q === 2 ? 0.35 : 0.08)).box(x + o, 0.3 + q * 0.64, z - e * 0.42, 0.56, 0.56, 0.05, 0.02); k.mat(T.metal).box(x + o, 0.52 + q * 0.64, z - e * 0.47, 0.2, 0.05, 0.05); k.glow(r.chance(0.86) ? GROW : [1, 0.5, 0.1], 1.3).box(x + o + 0.2, 0.74 + q * 0.64, z - e * 0.455, 0.04, 0.03, 0.01); } } d.solid({ x: X, z, hx: 7.3, hz: 0.45, b: 0, t: 3.7 }); }
  yield;
  // Jars on the end wall, each with a light in the lid and something alive and asleep in it.
  { const x = X + s * 7, n = 7; k.mat(steel); block(d, x, 0, Z, 0.8, 0.9, 11.6, 0.03); for (let q = 0; q < 3; q++) { if (q) k.mat(steel).box(x, 0.9 + q * 0.9 - 0.06, Z, 0.7, 0.06, 11.4); for (let i = 0; i < n * 2; i++) { const z = Z + (i - n + 0.5) * 0.8, y = 0.9 + q * 0.9, col = r.pick([[0.5, 0.3, 0.12], [0.2, 0.32, 0.1], [0.55, 0.45, 0.25], [0.3, 0.1, 0.14], [0.65, 0.6, 0.5]] as Rgb[]); k.at(x - s * 0.05, y, z, () => { k.mat(dim(col, r.range(0.7, 1.3)), K.leaf).lathe([[0.24, 0], [0.25, 0.1], [0.25, r.range(0.25, 0.5)], [0, 0.52]], 10); k.mat([0.5, 0.6, 0.65], K.glass); k.mat(T.metal).lathe([[0.27, 0.6], [0.27, 0.68], [0, 0.7]], 10); k.glow(ICE, 2.2).lathe([[0.255, 0.57], [0.255, 0.6]], 10); }); } } d.bulb(x - s * 1.4, 2.4, Z - 3, ICE, 2.6, 3.4); d.bulb(x - s * 1.4, 2.4, Z + 3, ICE, 2.6, 3.4); d.solid({ x, z: Z, hx: 0.4, hz: 5.8, b: 0, t: 3.6 }); }
  for (const [x, z] of [[-3.4, -3.5], [3.4, -3.5], [-3.4, 3.5], [3.4, 3.5]] as const) { k.mat(steel).box(X + x, 4.5, Z + z, 1.8, 0.1, 0.5); k.glow(ICE, 3.4).box(X + x, 4.46, Z + z, 1.6, 0.04, 0.34); d.bulb(X + x, 4.1, Z + z, ICE, 4.2, 4); }
  yield;
  // The table: a tray under a lens in the middle, four bowls to put things in.
  k.mat(T.pale); block(d, X, 0, Z, 1.5, 0.92, 5.2, 0.04); k.mat(T.metal).box(X, 0.92, Z, 1.56, 0.03, 5.26, 0.01); FAMILY.forEach((f, i) => { const z = Z + (i - 1.5) * 1.15; k.at(X + s * 0.42, 0.95, z, () => { k.mat(f.c).lathe([[0.16, 0], [0.27, 0.12], [0.29, 0.2], [0.25, 0.2], [0.16, 0.08], [0, 0.06]], 16); }); });
  k.at(X - s * 0.4, 0.95, Z, () => { k.mat([0.75, 0.76, 0.76]).box(0, 0, 0, 0.5, 0.03, 0.5, 0.01); k.mat(T.metal).rod([0.22 * s, 0, -0.3], [0.22 * s, 0.9, -0.3], 0.02, 6); k.rod([0.22 * s, 0.9, -0.3], [0, 0.95, 0], 0.015, 6); k.lathe([[0.18, 0.72], [0.2, 0.76], [0.14, 0.8]], 16); k.glow([1, 0.97, 0.9], 4).lathe([[0.17, 0.72], [0.1, 0.72]], 16); }); d.bulb(X - s * 0.4, 1.6, Z, [1, 0.97, 0.9], 2, 1.4, true);
  yield;
  const shown = SEEDS.map((q) => { const m = d.part(seedKit(q), X - s * 0.4, 1.12, Z); m.visible = false; return m; }); let now = -1; h.each((_dt, _c, t) => shown.forEach((m, i) => { m.visible = i === now; if (m.visible) { m.rotation.y = t * 0.9; m.position.y = 1.12 + 0.015 * Math.sin(t * 2); } }));
  const name = 'Ilmen Quay', title = 'Keeper of the seed vault';
  const start = () => {
    const w = h.wait('sort', 1200); if (w) return h.ask(name, title, `The tray is empty. Another ${Host_span(w)} and they will have sieved more. Everything you sorted is in its drawer and asleep.`, [h.bye('All right')]);
    const deal = Array.from({ length: 8 }, (_, i) => seedOf(h.rng.int(0, SEEDS.length - 1) + i)); let i = 0, right = 0;
    const rules = 'Striped is grain, whatever else it is. Of the rest: wings mean timber. No wings and round, fruit. No wings and long, medicine.';
    const next = (before: string) => {
      if (i >= deal.length) { now = -1; h.stamp('sort'); return finish(right); }
      const q = deal[i]!; now = SEEDS.indexOf(q);
      h.ask(name, `Seed ${i + 1} of ${deal.length}`, `${before}${before ? ' ' : ''}Under the lens: ${q.says}. Which bowl?`, FAMILY.map((f, j) => ({ label: f.name, pick: () => { const ok = q.f === j; if (ok) right++; i++; if (ok) c.audio.tinkle(3 + right); else c.audio.deny(); next(ok ? 'Yes.' : `No, that is ${FAMILY[q.f]!.name.toLowerCase()}.`); } })));
    };
    h.ask(name, title, `A sack came up with four families in it, and machines cannot tell them apart. We can. ${rules} Eight seeds. Will you?`, [{ label: 'Sort them', note: 'Paid by how many you get right', pick: () => next('') }, h.bye()]);
  };
  const finish = (n: number) => {
    const p = sortPay(n), purse = c.deals.p, home = purse.colonies; c.deals.earn(p.cr); if (n < 5) { c.audio.blip(); return h.ask(name, title, `${n} out of eight. I will go through those again tonight, quietly. Here is ${p.cr} cr for the company.`, [h.bye('Thank you')]); }
    c.audio.confirm(); const give = (what: string) => { c.talk.close(); c.say('Seeds sorted', what); };
    h.ask(name, title, `${n} out of eight.${n === 8 ? ' All of them. You have the eye.' : ''} That is ${p.cr} cr, and you may take a packet with you.`, [
      { label: 'Bread grain', off: home.length ? undefined : 'You have no colony to plant it in', note: `Feeds your colony: ${p.meals} meals`, pick: () => { for (const q of home) q.food += p.meals; give(`${p.meals} meals for ${home.map((q) => q.name).join(' and ')}`); } },
      { label: 'Resin pine', note: `${p.n} amber resin`, pick: () => { c.pack.add('resin', p.n); give(`${p.n} amber resin`); } },
      { label: 'Fodder', off: purse.beasts.list.length ? undefined : 'You have no animals', note: 'Fills up every animal you keep', pick: () => { feedStable(purse.beasts); give('Your animals have been fed'); } },
      { label: 'Just the credits', pick: () => give(`${p.cr} cr`) },
    ]);
  };
  h.person({ id: 'vault', name, note: 'Keeper of the seed vault', kin: 'nuumi', at: [X + s * 1.6, 0, Z], to: [X, Z], pose: POSE.work, reach: 3.2, meet: start, cloth: [0.55, 0.6, 0.62] }); h.spot('sort', [X - s * 1.1, 0, Z], 'Sort seeds', start, { reach: 1.7 });
  h.person({ id: 'vault2', at: [X - 3.4, 0, Z + 6.2], to: [X - 3.4, Z + 8], pose: POSE.work, cloth: [0.55, 0.6, 0.62] }); h.walk(X - s * 3.6, Z - 5.2, X - s * 3.6, Z + 5.2); h.walk(X + s * 4, Z + 5, X + s * 4, Z - 5);
  void K;
}
const Host_span = (s: number) => (s > 90 ? `${Math.ceil(s / 60)} minutes` : `${Math.ceil(s)} seconds`);
/** One seed, large, as under a lens. */
function seedKit(q: Seed): Kit { const k = new Kit(), s = 0.075, col = q.c; k.mat(col); if (q.round) k.ball(0, 0, 0, s, 14, s * 0.9); else k.at(0, 0, 0, () => k.ball(0, 0, 0, s * 0.55, 12, s * 1.35), 0, 0, 1.2); if (q.stripe) { k.mat([0.08, 0.05, 0.03]); for (let i = 0; i < 6; i++) k.at(0, 0, 0, () => k.lathe([[(q.round ? s : s * 0.55) * 1.02, -0.006], [(q.round ? s : s * 0.55) * 1.03, 0.006]], 14), 0, Math.PI / 2, i * 0.52); } if (q.wing) { k.mat([0.62, 0.52, 0.34], K.leaf); for (const e of [-1, 1]) { k.quad([e * s * 0.6, 0, 0], [e * s * 1.6, 0.02, 0.05], [e * s * 3, 0.05, 0], [e * s * 1.6, 0.03, -0.06]); k.quad([e * s * 1.6, 0.03, -0.06], [e * s * 3, 0.05, 0], [e * s * 1.6, 0.02, 0.05], [e * s * 0.6, 0, 0]); } } return k; }

/** Where the baskets go: sacks to the rafters, a scale, and the feed. */
function* larder(d: HallDeck, h: Host, X: number, Z: number, s: number): Generator<void, void> {
  const { k } = d, r = h.rng, T = h.T, W: Rgb = [1, 0.74, 0.42];
  table(d, X + s * 1.2, Z, 0, 1.1, 3.4, T.wood, 0.9); k.mat(T.metal); k.at(X + s * 1.2, 0.9, Z - 0.8, () => { k.lathe([[0.2, 0], [0.18, 0.05], [0.03, 0.08], [0.03, 0.75]], 10); k.rod([0, 0.72, -0.4], [0, 0.72, 0.4], 0.02, 6); for (const e of [-1, 1]) { k.rod([0, 0.72, e * 0.38], [0, 0.35, e * 0.38], 0.006, 3); k.at(0, 0.3, e * 0.38, () => k.lathe([[0.02, 0], [0.18, 0.05], [0.17, 0.06], [0, 0.02]], 12)); } });
  for (let i = 0; i < 9; i++) { const z = Z - 5.9 + (i % 5) * 0.72, y = Math.floor(i / 5) * 0.6; sack(d, r, X + s * (6.1 - (i > 4 ? 0.1 : 0)), y, z + (i > 4 ? 0.36 : 0)); } for (let i = 0; i < 8; i++) sack(d, r, X + s * 5.4 - s * Math.floor(i / 4) * 0.7, 0, Z - 5.9 + (i % 4) * 0.72);
  for (let i = 0; i < 7; i++) crate(d, X + s * (5.9 - (i % 2) * 1.15), Math.floor(i / 4) * 0.8, Z + 5.9 - (i % 4 > 1 ? 1.15 : 0), 1, mix(T.wood, [0.5, 0.36, 0.2], r.next()), r.range(-0.08, 0.08)); yield;
  // Bins along the other walls, fruit in them.
  for (let i = 0; i < 6; i++) { const x = X - s * 5 + s * i * 1.55, z = Z - 6.4, col = r.pick([[0.8, 0.3, 0.06], [0.6, 0.08, 0.05], [0.85, 0.7, 0.2], [0.3, 0.42, 0.08]] as Rgb[]); if (i > 3) continue; k.mat(T.wood); block(d, x, 0, z, 1.4, 0.75, 1, 0.02); for (let j = 0; j < 26; j++) k.mat(dim(col, r.range(0.7, 1.2))).ball(x + r.range(-0.55, 0.55), 0.76 + r.range(0, 0.1), z + r.range(-0.36, 0.36), 0.11, 7); }
  for (let i = 0; i < 9; i++) { const x = X + r.range(-5.5, 5.5), z = Z + r.range(-6, 6); k.mat([0.3, 0.22, 0.12]).rod([x, 4.1, z], [x, 3.5, z], 0.01, 3); for (let j = 0; j < 5; j++) k.mat(r.pick([[0.45, 0.32, 0.1], [0.3, 0.3, 0.1], [0.5, 0.12, 0.08]] as Rgb[]), K.leaf).ball(x + r.range(-0.08, 0.08), 3.5 - j * 0.11, z + r.range(-0.08, 0.08), 0.09, 6); }
  for (const [x, z] of [[-3, -3], [3, -3], [-3, 3], [3, 3], [0, 0]] as const) pendant(d, X + x, 3.5, Z + z, 5, W, T.metal, 0.2, 5, 4); for (const z of [-6.7, 6.7]) column(d, X, Z + z, 0.16, 0, 5, T.wood, T.metal, { bare: true, n: 6 });
  h.person({ id: 'load', at: [X + s * 4.2, 0, Z - 3.2], to: [X + s * 6, Z - 4.5], pose: POSE.work }); h.walk(X - s * 3, Z - 4.4, X - s * 3, Z + 5); h.walk(X, Z + 4.4, X + s * 3.6, Z + 3.2); void WOOD;
}

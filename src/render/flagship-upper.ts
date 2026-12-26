import * as THREE from 'three';
import { TAU, type Rgb } from '../core/math';
import { CLOTHS, CREAM, DAY, INK, PALE, Room, WARM, WOOD, type P3 } from './flagship-rooms';
import { plantTree } from './stationdeck';
import { K, type Prof } from './stationkit';

/** The rooms that need a view: the bridge, the garden and the engine gallery. Each in its own axes. */

/** Captain's chair, and the platform it stands on. */
export const CHAIR: P3 = [0, 3.6, -8.8];
export const UPPER = 3.6;
/** Where the garden's walls stop and its glass begins. */
export const EAVES = 5.8;

export class Bridge extends Room {
  *build(): Generator<void, void> {
    const { k, L, rng } = this, X = 21, Z0 = -16, Z1 = 16, H = 11.4, U = UPPER, blue: Rgb = [0.55, 0.8, 1];
    this.shell(-X, X, Z0, Z1, H, { wall: [0.19, 0.2, 0.22], low: [0.1, 0.105, 0.12], floor: [0.1, 0.105, 0.115], ceil: [0.09, 0.095, 0.11], amb: [1.3, 1.34, 1.42], skip: 'n', step: 1.4 });
    // The great window: leaning mullions, a sill, a brow. The middle bay is widest, for the captain.
    const lean = (y: number) => Z0 - 0.4 - (y - 0.3) * 0.47;
    for (const x of [-20.6, -15.6, -10.4, -4.6, 4.6, 10.4, 15.6, 20.6]) { const big = Math.abs(x) > 20; k.mat([0.12, 0.125, 0.14], K.metal, x).toward([x, 0.2, lean(0.2)], [x, H + 0.4, lean(H + 0.4)], (l) => k.box(0, 0, 0, big ? 0.9 : 0.26, l, big ? 0.9 : 0.5, 0.05)); }
    k.mat([0.12, 0.125, 0.14], K.metal).box(0, 0, Z0 - 0.3, X * 2, 0.3, 0.8, 0.05); k.box(0, 7.2, lean(7.2), X * 2, 0.16, 0.34, 0.03); k.box(0, H - 0.2, lean(H) + 0.6, X * 2, 0.7, 2, 0.1);
    for (const s of [-1, 1]) { k.mat([0.12, 0.125, 0.14], K.wall).quad([s * X, 0, s > 0 ? lean(0) : Z0], [s * X, 0, s > 0 ? Z0 : lean(0)], [s * X, H, s > 0 ? Z0 : lean(H)], [s * X, H, s > 0 ? lean(H) : Z0]); }
    k.mat([0.09, 0.095, 0.11], K.wall).quad([-X, H, lean(H) - 0.3], [X, H, lean(H) - 0.3], [X, H, Z0], [-X, H, Z0]);
    k.glow([0.5, 0.75, 1], 2.4).box(0, 0.32, Z0 + 0.04, X * 2 - 2, 0.04, 0.06);
    this.blocks.push({ x0: -X, x1: X, z0: Z0, z1: Z0 + 0.5, y0: 0, y1: 6 });
    // Command deck above, with a bay that carries the chair out over the pit.
    const deck = (x0: number, x1: number, z0: number, z1: number) => { k.mat([0.13, 0.13, 0.14], K.tile).sheet([x0, U, z1], [x1 - x0, 0, 0], [0, 0, z0 - z1], 1.2); this.blocks.push({ x0, x1, z0, z1, y0: 0, y1: U }); };
    deck(-X, X, 3, Z1); deck(-3.4, 3.4, -10.4, 3);
    // Its front face looks forward, and the bay's sides look across the pit.
    k.mat([0.15, 0.155, 0.175], K.wall, 6);
    k.sheet([X, 0, 3], [3.4 - X, 0, 0], [0, U, 0], 1.2); k.sheet([-3.4, 0, 3], [3.4 - X, 0, 0], [0, U, 0], 1.2);
    k.sheet([3.4, 0, 3], [0, 0, -13.4], [0, U, 0], 1.2); k.sheet([-3.4, 0, -10.4], [0, 0, 13.4], [0, U, 0], 1.2);
    k.sheet([3.4, 0, -10.4], [-6.8, 0, 0], [0, U, 0], 1.2);
    for (const [x0, z0, x1, z1] of [[-3.4, 3, -3.4, -8.2], [3.4, -8.2, 3.4, 3], [3.4, 3, 14, 3], [18, 3, X, 3], [-14, 3, -3.4, 3], [-X, 3, -18, 3]] as const) { this.rail(x0, z0, x1, z1, U); k.glow(L.light, 5).box((x0 + x1) / 2, U - 0.14, (z0 + z1) / 2, Math.abs(x1 - x0) + 0.06, 0.05, Math.abs(z1 - z0) + 0.06); }
    // Only a low sill in front of the chair: nothing gets between the captain and the bow.
    k.mat([0.12, 0.125, 0.14], K.metal).box(0, U, -10.34, 6.8, 0.12, 0.12, 0.03); for (const q of [-1, 1]) k.box(q * 3.34, U, -9.3, 0.12, 0.12, 2.1, 0.03);
    k.glow(L.light, 5).box(0, U - 0.14, -10.4, 6.86, 0.05, 0.06);
    this.blocks.push({ x0: -3.4, x1: 3.4, z0: -10.4, z1: -10.25, y0: U, y1: U + 1.1 }, ...[-1, 1].map((q) => ({ x0: q * 3.34 - 0.08, x1: q * 3.34 + 0.08, z0: -10.4, z1: -8.2, y0: U, y1: U + 1.1 })));
    // Two stairs.
    for (const s of [-1, 1]) for (let i = 0; i < 12; i++) { const y = ((i + 1) / 12) * U, z = -3.6 + (i + 0.5) * 0.55; k.mat([0.16, 0.165, 0.18], K.tile).box(s * 16, 0, z, 3.6, y, 0.56); k.glow(L.light, 3.4).box(s * 16, y - 0.05, z - 0.285, 3.2, 0.025, 0.012); this.blocks.push({ x0: s * 16 - 1.8, x1: s * 16 + 1.8, z0: z - 0.28, z1: 3, y0: 0, y1: y }); }
    for (const s of [-1, 1]) for (const q of [-1.86, 1.86]) { k.mat(L.steel, K.metal).rod([s * 16 + q, 1, -3.6], [s * 16 + q, U + 1.06, 3], 0.035, 6); this.blocks.push({ x0: s * 16 + q - 0.06, x1: s * 16 + q + 0.06, z0: -3.6, z1: 3, y0: 0, y1: U + 1.06 }); }
    yield;
    // The pit: helm and guns by the glass, everyone else in two shallow arcs.
    const row = (r: number, n: number, z: number, w: number, tones: Rgb[], names: string[], part = 0) => { for (let i = 0; i < n; i++) { const u = i - (n - 1) / 2, x = u * w + Math.sign(u) * part, zz = z + Math.abs(u) * r, ry = -u * 0.09; this.console(x, 0, zz, ry, w - 0.9, tones[i % tones.length]!, true, z > -10); if (names[i]) this.sign(names[i]!, [x, 0.52, zz + 0.37], 0, 0.13, DAY, 3); if (Math.abs(x + 0.9) > 3.9 || zz < -12.8) this.walk(x + 0.9, zz + 1.7, 0, -1); } };
    row(0.35, 6, -12.4, 4.2, [blue, [0.6, 1, 0.75], blue], ['HELM', 'DRIVES', 'NAVIGATION', 'SENSORS', 'GUNNERY', 'GUNNERY']);
    row(0.3, 4, -8.4, 4.8, [[1, 0.72, 0.4], blue], ['SIGNALS', 'FLIGHT DECK', 'MEDICAL', 'DAMAGE'], 3.9);
    this.lamps.push(...[-12, 0, 12].map((x) => ({ x, y: 4, z: -10, c: blue, p: 5, r: 9 })));
    // Captain's chair.
    const [cx, cy, cz] = CHAIR;
    k.at(cx, cy, cz, () => {
      k.mat(L.alt, K.metal, 4).lathe([[0.95, 0], [0.9, 0.12], [0.3, 0.2], [0.24, 0.42]], 28); k.glow(L.light, 6).lathe([[0.97, 0.02], [0.97, 0.05]], 28);
      k.mat([0.13, 0.055, 0.035], K.leaf).box(0, 0.4, 0, 0.74, 0.16, 0.7, 0.06); k.box(0, 0.52, 0.33, 0.7, 0.95, 0.16, 0.06); k.box(0, 1.42, 0.36, 0.42, 0.26, 0.14, 0.05);
      k.mat([0.12, 0.125, 0.14], K.metal); for (const s of [-1, 1]) { k.box(s * 0.47, 0.42, 0.02, 0.18, 0.3, 0.78, 0.04); k.glow(s > 0 ? WARM : blue, 4).box(s * 0.47, 0.722, -0.2, 0.11, 0.012, 0.24); k.mat([0.12, 0.125, 0.14], K.metal); k.box(s * 0.41, 0.5, 0.36, 0.06, 1.0, 0.24, 0.03); }
      // A mug, and a drawing someone small insisted on.
      k.mat([0.4, 0.12, 0.05], K.metal).at(0.47, 0.72, 0.18, () => k.lathe([[0.035, 0], [0.04, 0.09], [0.033, 0.09], [0, 0.07]], 10));
    });
    this.drawing([cx, cy + 1.02, cz + 0.42], 0, 6, 0.36, 0.7);
    this.solid(cx, cz + 0.06, 1.1, 0.9, 1.6, cy, 0); this.lamp(cx, cy + 3.4, cz - 0.4, DAY, 7, 6);
    for (const s of [-1, 1]) { this.console(s * 2.2, U, -9.2, s * -0.7, 1.1, s > 0 ? [1, 0.72, 0.4] : blue, false); }
    // Plot table on the command deck, a planet turning in it.
    k.mat([0.12, 0.125, 0.14], K.metal).at(0, U, 8.6, () => k.lathe([[1.9, 0], [1.5, 0.1], [1.4, 0.72], [2, 0.86], [2, 0.96], [1.84, 0.98], [1.8, 0.9], [0, 0.9]], 36)); k.glow(blue, 2.2).at(0, U + 0.905, 8.6, () => k.lathe([[1.78, 0], [0, 0.002]], 36));
    k.glow(blue, 1.4).at(0, U + 1.9, 8.6, () => { for (let i = 1; i < 8; i++) { const a = (i / 8) * Math.PI; k.lathe([[Math.sin(a) * 0.62, -Math.cos(a) * 0.62], [Math.sin(a) * 0.62, -Math.cos(a) * 0.62 + 0.012]], 36); } });
    for (let i = 0; i < 6; i++) k.glow(blue, 1.6).at(0, U + 1.9, 8.6, () => k.lathe(Array.from({ length: 13 }, (_, q) => [Math.sin((q / 12) * Math.PI) * 0.62, -Math.cos((q / 12) * Math.PI) * 0.62] as Prof), 1, { a0: -0.008, a1: 0.008 }), (i / 6) * TAU);
    for (const [r, t] of [[1.05, 0.3], [1.4, -0.2]] as const) k.glow(WARM, 2.4).at(0, U + 1.9, 8.6, () => k.lathe([[r, 0], [r + 0.015, 0.003]], 60), 0, t, 0.1);
    this.solid(0, 8.6, 3.8, 3.8, 1, U, 0); this.lamp(0, U + 1.6, 8.6, blue, 8, 7);
    for (const a of [0.4, 2, 3.6, 5.2]) this.walks.push({ x: Math.cos(a) * 2.9, z: 8.6 + Math.sin(a) * 2.9, dx: -Math.cos(a), dz: -Math.sin(a), len: 0 });
    // Wall stations along the back, a plant that has outlived two captains, and the lift.
    for (const s of [-1, 1]) { for (let i = 0; i < 2; i++) this.console(s * 19.6, U, 6.4 + i * 4.6, (-s * Math.PI) / 2, 3.4, i ? [0.6, 1, 0.75] : blue); this.console(s * 11.5, U, Z1 - 1.1, Math.PI, 5, s > 0 ? [1, 0.72, 0.4] : blue); this.pot(s * 5.2, Z1 - 0.9, 1.6, U, true); }
    this.lifts.push({ name: 'Bridge', p: [0, U, Z1 - 1.7], d: [0, 0, -1] }); this.calls.push({ p: [0, U, Z1 - 1.7] });
    k.at(0, U, Z1 - 0.1, () => { k.mat(L.alt, K.metal).box(0, 0, 0.05, 3.4, 3.5, 0.5, 0.12); k.mat([0.4, 0.38, 0.36], K.metal).box(-0.66, 0.06, 0.24, 1.28, 2.7, 0.2, 0.03); k.box(0.66, 0.06, 0.24, 1.28, 2.7, 0.2, 0.03); k.glow(L.light, 9).box(0, 2.92, 0.3, 2.3, 0.1, 0.08); k.text(this.signs, 'LIFT', 0, 3.18, 0.32, 0.26, DAY, 6); }, Math.PI);
    this.lamp(0, U + 3, Z1 - 1.4, DAY, 9, 7);
    k.mat([0.5, 0.36, 0.13], K.metal).box(0, U + 4.6, Z1 - 0.1, 9, 1.7, 0.1, 0.04); this.sign('SOVEREIGN', [0, U + 5.62, Z1 - 0.18], Math.PI, 0.8, DAY, 3); this.sign('BRING THEM ALL HOME', [0, U + 4.95, Z1 - 0.18], Math.PI, 0.34, DAY, 2.4);
    for (let i = 0; i < 9; i++) this.drawing([4.2 + i * 0.62, U + 1.5 + (i % 2) * 0.12, Z1 - 0.03], Math.PI, i * 5 + 6, 0.44, 0.35);
    // Ceiling: ribs running to the window, dim strips between, so the view stays the brightest thing.
    for (let i = -4; i <= 4; i++) { k.mat([0.12, 0.125, 0.14], K.metal, i).box(i * 4.8, H - 0.6, 0, 0.5, 0.6, Z1 - Z0, 0.08); if (i < 4) { k.glow([1, 0.9, 0.78], 1.7).box(i * 4.8 + 2.4, H - 0.12, 5, 0.3, 0.06, 18); this.lamp(i * 4.8 + 2.4, H - 1, 9, [1, 0.9, 0.78], 6, 12); } }
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const z = -12 + i * 4.4; k.mat([0.12, 0.125, 0.14], K.metal).box(s * (X - 0.12), 1.2, z, 0.2, 3.4, 3.8, 0.05); const art = this.dials(), [u0, v0, u1, v1] = art.uv, w = (u1 - u0) / 6, q = rng.int(0, 5); k.glow(i % 2 ? WARM : blue, 1.5, K.screen).at(s * (X - 0.24), 2.9, z, () => k.quad([-1.75, -1.5, 0], [1.75, -1.5, 0], [1.75, 1.5, 0], [-1.75, 1.5, 0], [u0 + w * q + 0.001, v0, u0 + w * (q + 1) - 0.001, v1]), (-s * Math.PI) / 2); this.lamp(s * (X - 1.4), 2.8, z, i % 2 ? WARM : blue, 3.4, 5); }
    for (const [x, z, dx, dz, l] of [[-12, 5, 1, 0, 24], [2.2, -4, 0, 1, 5], [8, 12, -1, 0, 6], [-9, 11, 1, 0, 5], [-19, -14.6, 1, 0, 0]] as const) this.walk(x, z, dx, dz, l);
    yield* this.bake();
  }
}

export class Garden extends Room {
  *build(): Generator<void, void> {
    const { k, L, rng } = this, X = 34, Z = 56, soil: Rgb = [0.045, 0.03, 0.02], path: Rgb = [0.36, 0.3, 0.21], grass: Rgb[] = [[0.08, 0.18, 0.036], [0.11, 0.22, 0.045], [0.06, 0.135, 0.034]];
    this.shell(-X, X, -Z, Z, EAVES, { wall: [0.36, 0.35, 0.32], low: [0.2, 0.19, 0.17], floor: [0.075, 0.15, 0.036], kind: K.leaf, ceil: null, amb: [2.3, 2.2, 1.95], step: 2 });
    // Glass vault, ribbed. The glass itself is drawn with the outside lights.
    const N = 14, arc = (i: number): [number, number] => [Math.cos((i / N) * Math.PI) * 35, EAVES + Math.sin((i / N) * Math.PI) * 20];
    for (let q = 0; q <= 14; q++) for (let i = 0; i < N; i++) { const a = arc(i), b = arc(i + 1), z = -Z + q * 8; k.mat(CREAM, K.metal, 1).bar([a[0], a[1], z], [b[0], b[1], z], q % 2 ? 0.26 : 0.5, q % 2 ? 0.3 : 0.7); }
    for (let i = 1; i < N; i++) { const a = arc(i); k.mat(CREAM, K.metal).box(a[0], a[1] - 0.12, 0, 0.18, 0.24, Z * 2); }
    for (const s of [-1, 1]) for (let i = 2; i < N; i += 2) { const a = arc(i); k.mat(CREAM, K.metal).bar([a[0], EAVES, s * Z], [a[0], a[1], s * Z], 0.3); }
    // Growing lights along the big ribs: full day at noon, off by bedtime.
    for (let q = 0; q <= 14; q += 2) for (let i = 2; i < N - 2; i++) { const a = arc(i), b = arc(i + 1), z = -Z + q * 8; k.glow([1, 0.95, 0.84], 5).bar([a[0] * 0.982, a[1] - 0.42, z], [b[0] * 0.982, b[1] - 0.42, z], 0.16, 0.1); }
    yield;
    // Paths: an oval walk, a cross path, stepping stones to the pond.
    const at = (a: number, r: number): [number, number] => [Math.cos(a) * 24 * r, Math.sin(a) * 45 * r];
    for (let i = 0; i < 96; i++) { const a = (i / 96) * TAU, b = ((i + 1) / 96) * TAU, [x0, z0] = at(a, 0.95), [x1, z1] = at(a, 1.05), [x2, z2] = at(b, 1.05), [x3, z3] = at(b, 0.95); k.mat(path, K.leaf, 5).quad([x0, 0.02, z0], [x3, 0.02, z3], [x2, 0.02, z2], [x1, 0.02, z1]); }
    k.mat(path, K.leaf, 5).sheet([-23, 0.024, 1.3], [46, 0, 0], [0, 0, -2.6], 2); k.sheet([-1.3, 0.026, Z], [2.6, 0, 0], [0, 0, -13], 2); k.sheet([-1.3, 0.026, -43], [2.6, 0, 0], [0, 0, -13], 2);
    // Grass in tufts where feet do not go.
    const onPath = (x: number, z: number) => Math.abs(Math.hypot(x / 24, z / 45) - 1) < 0.075 || (Math.abs(z) < 1.7 && Math.abs(x) < 24) || (Math.abs(x) < 1.7 && Math.abs(z) > 42), pond = (x: number, z: number) => Math.hypot((x + 8) / 8, (z - 18) / 10.5);
    for (let i = 0; i < 15000; i++) {
      const x = rng.range(-X + 0.3, X - 0.3), z = rng.range(-Z + 0.3, Z - 0.3); if (onPath(x, z) || pond(x, z) < 1.05) continue;
      const a = rng.range(0, TAU), h = rng.range(0.08, 0.24) * (Math.abs(x) > 27 ? 1.8 : 1), c = Math.cos(a) * 0.045, s = Math.sin(a) * 0.045, lx = x + rng.range(-0.08, 0.08), lz = z + rng.range(-0.08, 0.08);
      k.mat(grass[i % 3]!, K.leaf, i); k.tri([x - c, 0, z - s], [x + c, 0, z + s], [lx, h, lz]); k.tri([x + c, 0, z + s], [x - c, 0, z - s], [lx, h, lz]);
      if (i % 26 === 0) k.mat(rng.pick([[0.5, 0.42, 0.1], [0.5, 0.48, 0.46], [0.36, 0.16, 0.42], [0.46, 0.12, 0.1]] as Rgb[]), K.leaf).ball(x, h, z, 0.045, 5);
      if (i % 3000 === 2999) yield;
    }
    // Pond with lilies and a plank bridge.
    k.mat([0.02, 0.05, 0.055], K.glass).in(new THREE.Matrix4().makeScale(8, 1, 10.5).setPosition(-8, 0.05, 18), () => k.lathe([[1, 0], [0, 0.001]], 44));
    for (let i = 0; i < 46; i++) { const a = (i / 46) * TAU, q = rng.range(0.25, 0.7); k.mat([0.24 + rng.next() * 0.1, 0.24, 0.23], K.leaf, i).ball(-8 + Math.cos(a) * 8.2, 0.06, 18 + Math.sin(a) * 10.7, q, 7, q * 0.6); }
    for (let i = 0; i < 26; i++) { const a = rng.range(0, TAU), r = rng.range(0.35, 0.9); k.mat([0.05, 0.13, 0.04], K.leaf, i).at(-8 + Math.cos(a) * 8 * r, 0.07, 18 + Math.sin(a) * 10.5 * r, () => k.lathe([[rng.range(0.2, 0.4), 0], [0, 0.01]], 9)); if (i % 4 === 0) k.mat([0.5, 0.3, 0.36], K.leaf).ball(-8 + Math.cos(a) * 8 * r, 0.15, 18 + Math.sin(a) * 10.5 * r, 0.1, 7); }
    this.solid(-8, 18, 12.6, 16.8, 0.5, 0, 0); this.solid(-8, 18, 15.6, 9, 0.5, 0, 0);
    yield;
    // Trees: an orchard one side, tall wood the other.
    const wood = (x: number, z: number, h: number, leaf?: readonly Rgb[]) => { if (onPath(x, z) || pond(x, z) < 1.2) return; plantTree(k, rng, x, 0, z, h, leaf, h > 8 ? 78 : 60, h > 8 ? 2.7 : 1.5); this.solid(x, z, 0.5, 0.5, 3, 0, 2.4); };
    let n = 0;
    for (const [x, z, h] of [[-28, -48, 10], [-28.6, -36, 11], [-27.4, -22, 10], [-28.8, -8, 12], [-28, 6, 10], [-28.6, 34, 11], [-27.4, 48, 10], [-17, 36, 13], [27.6, 50, 10], [28.6, 36, 11], [27.6, 22, 10], [28.6, 8, 12], [16, 30, 12], [8, 40, 13], [-9, 3.4, 11], [13, 4, 13], [28, -50, 9]] as const) { wood(x, z, h); if (++n % 3 === 0) yield; }
    const blossom: Rgb[] = [[0.46, 0.24, 0.28], [0.5, 0.36, 0.38], [0.1, 0.16, 0.05]];
    for (let i = 0; i < 9; i++) { wood(-15.5 + (i % 3) * 6.6, -33 + Math.floor(i / 3) * 8.6, rng.range(5.4, 6.6), i % 2 ? blossom : undefined); if (i % 3 === 2) yield; }
    // Vegetable beds along starboard: hydroponics began as a science project.
    for (let i = 0; i < 7; i++) {
      const z = -46 + i * 6.4, x = 29.4;
      if (i > 5) break;
      k.mat(WOOD, K.metal, i).box(x, 0, z, 5, 0.5, 3.4, 0.03); k.mat(soil, K.leaf, i).box(x, 0.42, z, 4.8, 0.1, 3.2); this.solid(x, z, 5, 3.4, 0.6);
      for (let q = 0; q < 28; q++) { const px = x - 2.1 + (q % 7) * 0.7, pz = z - 1.2 + Math.floor(q / 7) * 0.8, kind = i % 4; if (kind === 0) k.mat([0.1, 0.2, 0.05], K.leaf, q).ball(px, 0.6, pz, 0.24, 8, 0.17); else if (kind === 1) { k.mat([0.05, 0.13, 0.03], K.leaf, q).ball(px, 0.86, pz, 0.24, 7, 0.4); k.mat([0.46, 0.06, 0.03], K.metal).ball(px + 0.18, 0.9, pz + 0.1, 0.07, 7); } else if (kind === 2) { k.mat([0.08, 0.17, 0.04], K.leaf); for (let u = 0; u < 5; u++) k.rod([px, 0.5, pz], [px + rng.range(-0.2, 0.2), 1, pz + rng.range(-0.2, 0.2)], 0.02, 4, 0.005); } else { k.mat([0.07, 0.15, 0.04], K.leaf, q).ball(px, 0.58, pz, 0.3, 7, 0.12); if (q % 5 === 0) k.mat([0.5, 0.2, 0.03], K.metal).ball(px + 0.2, 0.66, pz, 0.17, 10, 0.13); } }
      this.walk(x - 3.1, z, 1, 0);
    }
    this.sign('CLASS 3 GREW THESE', [26.6, 0.82, -46], -Math.PI / 2, 0.16, DAY, 2);
    // Bandstand, for concerts and arguments.
    const bx = 11, bz = -8;
    k.mat(PALE, K.metal).at(bx, 0, bz, () => k.lathe([[3.9, 0], [3.9, 0.34], [0, 0.36]], 8, { flat: true })); this.blocks.push({ x0: bx - 2.9, x1: bx + 2.9, z0: bz - 2.9, z1: bz + 2.9, y0: 0, y1: 0.36 });
    for (let i = 0; i < 8; i++) { const a = ((i + 0.0) / 8) * TAU, x = bx + Math.cos(a) * 3.6, z = bz + Math.sin(a) * 3.6; k.mat(CREAM, K.metal).box(x, 0.3, z, 0.16, 3, 0.16, 0.02); this.solid(x, z, 0.22, 0.22, 3, 0, 0); k.glow(WARM, 12).ball(x, 3.1, z, 0.09, 7); this.lamp(x, 3, z, WARM, 4, 7); }
    k.mat(L.trim, K.metal).at(bx, 3.3, bz, () => k.lathe([[4.3, 0], [2.2, 1], [0.5, 1.5], [0.2, 1.9], [0, 2]], 8, { flat: true })); k.mat(CREAM, K.metal).at(bx, 3.28, bz, () => k.lathe([[0, 0.02], [4.2, 0]], 8, { flat: true }));
    for (const s of [-1, 1]) this.walk(bx + s * 1.1, bz + 0.6, -s, 0.2);
    // Playground: swings, a slide shaped like a small freighter, a climbing dome.
    const px = -14, pz = -8;
    k.mat([0.36, 0.3, 0.2], K.leaf, 8).at(px, 0.03, pz, () => k.lathe([[6, 0], [0, 0.004]], 32));
    k.mat(L.trim, K.metal); for (const s of [-1, 1]) for (const q of [-1, 1]) k.rod([px + s * 2.2, 0, pz - 3 + q * 0.9], [px + s * 2.2, 2.5, pz - 3], 0.05, 7); k.rod([px - 2.2, 2.5, pz - 3], [px + 2.2, 2.5, pz - 3], 0.05, 7);
    for (const [x, a] of [[-1.2, 0.3], [0, -0.12], [1.2, 0.06]] as const) { for (const s of [-0.2, 0.2]) k.mat(L.steel).rod([px + x + s, 2.5, pz - 3], [px + x + s, 0.5, pz - 3 + a * 2], 0.01, 4); k.mat([0.42, 0.1, 0.05], K.metal).box(px + x, 0.46, pz - 3 + a * 2, 0.46, 0.04, 0.22, 0.01); } this.solid(px, pz - 3, 4.6, 1.2, 2, 0, 0);
    k.mat([0.42, 0.3, 0.05], K.metal).box(px + 2.6, 0, pz + 1.6, 1.1, 1.7, 1.1, 0.06); k.mat([0.06, 0.18, 0.26], K.metal).box(px + 2.6, 1.7, pz + 1.6, 1.2, 0.8, 1.2, 0.1); k.bar([px + 2.6, 1.6, pz + 1], [px + 2.6, 0.2, pz - 1.4], 0.6, 0.06); for (let i = 0; i < 5; i++) k.mat(L.steel).box(px + 2.6, 0.3 + i * 0.3, pz + 2.3 + (4 - i) * 0.1, 0.6, 0.05, 0.16); this.solid(px + 2.6, pz + 0.9, 1.3, 3.6, 2.4, 0, 0.3);
    for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; for (let q = 0; q < 4; q++) { const u = (q / 4) * 1.5, v = ((q + 1) / 4) * 1.5; k.mat(CLOTHS[q]!, K.metal).rod([px - 2.4 + Math.cos(a) * Math.cos(u) * 1.6, Math.sin(u) * 1.6, pz + 2 + Math.sin(a) * Math.cos(u) * 1.6], [px - 2.4 + Math.cos(a) * Math.cos(v) * 1.6, Math.sin(v) * 1.6, pz + 2 + Math.sin(a) * Math.cos(v) * 1.6], 0.03, 6); } } this.solid(px - 2.4, pz + 2, 2.4, 2.4, 1.6, 0, 0.6);
    for (const [x, z, dx, dz] of [[1.4, -0.4, 0, 1], [-3.6, -0.6, 0, 1], [0.4, 3.4, -1, 0], [4.4, -3, -1, 0], [-4.6, 3, 1, 0]] as const) this.walk(px + x, pz + z, dx, dz);
    // Benches on the walk, picnic rugs, lamps.
    for (let i = 0; i < 12; i++) { const a = ((i + 0.5) / 12) * TAU, [x, z] = at(a, 1.15), side = Math.abs(Math.cos(a)) > 0.7; if (Math.abs(x) > 23.5 && z < -8 && x > 0) continue; if (i % 2) { this.bench(x, z, 2.2, !side, WOOD, 0, side ? Math.sign(x) : Math.sign(z)); this.walk(...at(a, 1.06), -Math.cos(a), -Math.sin(a)); } }
    for (let i = 0; i < 16; i++) { const [x, z] = at((i / 16) * TAU + 0.1, 0.9); k.mat(INK, K.metal).rod([x, 0, z], [x, 2.6, z], 0.05, 7); k.glow([1, 0.8, 0.52], 13).ball(x, 2.75, z, 0.15, 10); this.lamp(x, 2.7, z, [1, 0.8, 0.52], 11, 11); this.solid(x, z, 0.16, 0.16, 2.6, 0, 0.2); }
    for (const [x, z, c] of [[8, 20, 0], [17, 14, 1], [6, 29, 2], [15, -24, 3]] as const) { k.mat(CLOTHS[c]!, K.leaf, c).at(x, 0.05, z, () => k.box(0, 0, 0, 2.2, 0.03, 1.8), c); k.mat(PALE, K.metal).box(x + 0.4, 0.08, z, 0.5, 0.28, 0.34, 0.04); for (let i = 0; i < 4; i++) k.mat(CLOTHS[(i + 2) % 6]!, K.metal).ball(x - 0.4 + i * 0.16, 0.12, z + 0.4, 0.06, 7); this.solid(x + 0.4, z, 0.5, 0.4, 0.4, 0, 0.2); this.walk(x - 1.5, z, 1, 0); this.walk(x + 0.2, z + 1.4, 0, -1); }
    // The lift house, and walls softened with ivy.
    this.lift('Garden', 0, Z - 0.1, Math.PI, 'LIFT'); this.sign('THE GARDEN', [0, 4.75, Z - 0.05], Math.PI, 0.9, [0.8, 1, 0.7], 5); this.sign('PLEASE DO WALK ON THE GRASS', [0, 3.95, Z - 0.05], Math.PI, 0.4, DAY, 3);
    this.lift(null, 0, -Z + 0.1, 0, 'TO THE BRIDGE', 'Bridge');
    for (let i = 0; i < 3400; i++) { const s = rng.int(0, 3), u = rng.range(-1, 1), y = EAVES - 0.2 - 5.4 * rng.next() ** 2 * (0.4 + 0.6 * Math.abs(Math.sin(u * 23 + s))), r = rng.range(0.16, 0.4), [x, z, nx, nz] = s < 2 ? [(s ? 1 : -1) * (X - 0.12), u * Z, s ? -1 : 1, 0] as const : [u * X, (s > 2 ? 1 : -1) * (Z - 0.12), 0, s > 2 ? -1 : 1] as const; if (s >= 2 && Math.abs(x) < 9) continue; k.mat(grass[i % 3]!, K.leaf, i); const o = rng.range(0, 0.25), X0 = x + nx * o, Z0 = z + nz * o; k.tri([X0 + nz * r, y, Z0 - nx * r], [X0 - nz * r, y, Z0 + nx * r], [X0 + nx * 0.12, y - r * 1.5, Z0 + nz * 0.12]); }
    for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU, [x, z] = at(a, 1), d = Math.hypot(24 * Math.sin(a), 45 * Math.cos(a)); this.walk(x, z, (-24 * Math.sin(a)) / d, (45 * Math.cos(a)) / d, 7); }
    this.walk(-20, 0, 1, 0, 40); this.walk(-0.6, 46, 0, 1, 6);
    yield* this.bake();
  }
}

export class Reactor extends Room {
  *build(): Generator<void, void> {
    const { k, L, rng } = this, X = 46, Z0 = -40, Z1 = 42, LO = -22, HI = 34, hot: Rgb = [0.45, 0.75, 1];
    // The gallery, with rooms' worth of air beyond its rail.
    this.shell(-30, 30, Z0, -30, 6, { wall: [0.3, 0.29, 0.27], low: [0.42, 0.27, 0.05], floor: [0.13, 0.135, 0.14], kind: K.deck, ceil: [0.2, 0.2, 0.2], amb: [0.9, 0.88, 0.86], skip: 's' });
    this.rail(-30, -30.1, -3, -30.1); this.rail(3, -30.1, 30, -30.1);
    k.mat(L.alt, K.metal).box(0, -1, -35, 60.4, 0.98, 10.6, 0.1); k.box(0, 6.05, -35, 60.4, 0.95, 10.6, 0.1); k.mat([0.42, 0.28, 0.04], K.hazard).box(0, -0.5, -29.7, 60, 0.42, 0.2);
    // The chamber.
    const big = (o: P3, u: P3, v: P3, seed: number, c: Rgb = [0.15, 0.155, 0.17]) => k.mat(c, K.wall, seed).sheet(o, u, v, 3.5);
    big([-X, LO, Z1], [X * 2, 0, 0], [0, 0, Z0 - Z1], 11); big([-X, HI, Z0], [X * 2, 0, 0], [0, 0, Z1 - Z0], 12);
    big([X, LO, Z1], [-X * 2, 0, 0], [0, HI - LO, 0], 13); big([-X, LO, Z1], [0, 0, Z0 - Z1], [0, HI - LO, 0], 14); big([X, LO, Z0], [0, 0, Z1 - Z0], [0, HI - LO, 0], 15);
    big([-X, LO, Z0], [X * 2, 0, 0], [0, -1 - LO, 0], 16); big([-X, 7, Z0], [X * 2, 0, 0], [0, HI - 7, 0], 17); for (const s of [-1, 1]) big([s < 0 ? -X : 30, -1, Z0], [X - 30, 0, 0], [0, 8, 0], 18);
    for (let i = 0; i < 6; i++) for (const s of [-1, 1]) { const z = Z0 + 8 + i * 14; k.mat(L.alt, K.metal, i).box(s * (X - 1), LO, z, 2, HI - LO, 2.4, 0.3); k.glow(WARM, 6).box(s * (X - 2.1), 4, z, 0.2, 3, 0.8, 0.05); this.lamp(s * (X - 4), 5, z, WARM, 26, 18); }
    yield;
    // Three columns of caught lightning, ringed.
    for (const [x, z] of [[0, 2], [-26, 14], [26, 14]] as const) {
      const r = x ? 3.4 : 4.6;
      k.glow(hot, x ? 5 : 8, K.engine).at(x, 0, z, () => k.lathe([[r * 0.62, LO + 6], [r * 0.45, 2], [r * 0.45, 10], [r * 0.62, HI - 6]], 28));
      k.mat(L.steel, K.metal).at(x, 0, z, () => { k.lathe([[r * 2.4, LO], [r * 2.2, LO + 4], [r * 1.3, LO + 7], [r, LO + 7]], 32); k.lathe([[r, HI - 7], [r * 1.3, HI - 7], [r * 2.2, HI - 3], [r * 2.4, HI]], 32); });
      for (let i = 0; i < 7; i++) { const y = LO + 10 + i * 6.2, q = 1 + 0.25 * Math.sin(i * 1.3); k.mat(i % 2 ? L.alt : L.trim, K.metal, i).at(x, y, z, () => k.lathe([[r * q, -0.7], [r * q * 1.5, -0.5], [r * q * 1.5, 0.5], [r * q, 0.7], [r * q * 0.9, 0], [r * q, -0.7]], 32, { flat: true })); k.glow(hot, 4, K.engine).at(x, y, z, () => k.lathe([[r * q * 1.51, -0.1], [r * q * 1.51, 0.1]], 32)); }
      for (let i = 0; i < 4; i++) { const a = i * 1.571 + 0.785; k.mat(L.alt, K.metal).truss([x + Math.cos(a) * r * 1.9, LO, z + Math.sin(a) * r * 1.9], [x + Math.cos(a) * r * 1.9, HI, z + Math.sin(a) * r * 1.9], 1.3, 0.2); }
      for (let y = LO + 6; y < HI; y += 7) this.lamp(x, y, z - r * 1.6, hot, x ? 60 : 110, 40);
    }
    yield;
    // Turbines on the chamber floor, pipes over everything.
    for (let i = 0; i < 6; i++) { const x = -37.5 + i * 15; k.mat(i % 2 ? L.main : L.alt, K.hull, i).at(x, LO + 5, -17, () => k.lathe([[0, -9], [3.6, -8], [4.4, -5], [4.4, 5], [3.6, 8], [0, 9]], 24), 0, Math.PI / 2); k.mat(L.steel, K.metal).box(x, LO, -17, 7, 3, 14, 0.4); k.glow([0.5, 1, 0.6], 4).box(x, LO + 9.5, -17, 0.4, 0.2, 9); }
    for (let i = 0; i < 26; i++) { const y = rng.range(12, HI - 3), z = rng.range(Z0 + 4, Z1 - 2), r = rng.range(0.25, 1); k.mat(rng.pick([L.steel, L.alt, L.trim, [0.36, 0.2, 0.08]] as Rgb[]), K.metal, i); i % 2 ? k.rod([-X, y, z], [X, y, z], r, 10) : k.rod([rng.range(-44, 44), LO, Z1 - 1.5], [rng.range(-44, 44), HI, Z1 - 1.5], r, 10); }
    // A walkway out to the middle, for people without vertigo.
    this.floor(-2, 2, -31, -8, 9); k.mat([0.2, 0.2, 0.2], K.radiator).box(0, -0.3, -19, 4, 0.29, 22); k.mat(L.steel, K.metal).truss([0, -1.4, -30], [0, -1.4, -8], 2.6, 0.2, 1.6);
    this.rail(-1.95, -30, -1.95, -8.1); this.rail(1.95, -30, 1.95, -8.1); this.rail(-1.95, -8.1, 1.95, -8.1); this.console(0, 0, -9.4, 0, 2.4, hot, false);
    for (let i = 0; i < 5; i++) { const x = -24 + i * 12; if (i === 2) continue; this.console(x, 0, -31.4, Math.PI, 3.2, i % 2 ? WARM : hot, false); this.walk(x + 0.4, -33, 0, 1); }
    for (let i = 0; i < 6; i++) { const x = -25 + i * 10; k.glow(DAY, 6).box(x, 5.9, -35, 3, 0.08, 0.5); this.lamp(x, 5.4, -35, DAY, 15, 9); }
    this.lift('Engine room', 0, Z0 + 0.1, 0, 'LIFT'); this.sign('ENGINEERING', [0, 4.3, Z0 + 0.06], 0, 0.8, [1, 0.8, 0.45], 7); this.sign('DAYS SINCE LAST INTERESTING NOISE: 11', [-14, 3.2, Z0 + 0.06], 0, 0.4, DAY, 4, 12); this.sign('IF IT GLOWS GREEN, FETCH AN ADULT', [14, 3.2, Z0 + 0.06], 0, 0.4, [0.6, 1, 0.7], 4, 12);
    for (let i = 0; i < 5; i++) this.drawing([8 + i * 0.7, 1.6, Z0 + 0.03], 0, i * 2, 0.5, 0.5);
    k.mat([0.4, 0.05, 0.03], K.metal).box(-20, 0, Z0 + 0.5, 2.4, 1.9, 0.8, 0.05); this.solid(-20, Z0 + 0.5, 2.4, 0.9, 1.9); this.bench(20, Z0 + 0.7, 3, true, WOOD, 0, -1); this.pot(24, Z0 + 0.8, 1.4, 0, true); k.mat(CREAM, K.metal).at(20.8, 0.47, Z0 + 0.7, () => k.lathe([[0.04, 0], [0.045, 0.1], [0, 0.09]], 9));
    this.walk(-28, -36, 1, 0, 56); this.walk(27, -34, -1, 0, 50); this.walk(0.8, -12, 0, 1); this.walk(18, Z0 + 2, 0, 1); this.walk(-0.7, -28, 0, 1, 12);
    yield* this.bake();
  }
}

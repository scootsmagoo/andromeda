import { Rng } from '../core/rng';
import { BLACK, BRONZE, DARK, GOLD, GRAPHITE, Loft, MARK, type Rgb, SHADE, STEEL, Soup, WHITE, cbox, lathe, lay, pipe, rod, v3 } from './craft-kit';
import { Yard, bridge, clutter, container, dish, gunhouse, heavyLeg, plate, plating, sec, stick, tint, truss, windows } from './craft-parts';
import type { Design } from './craft-rig';

/** Drayhorse: a 58 m tug with a small town strapped to its back. Wheelhouse, girder, sixteen boxes, two very large engines. */

const FEET = 6.4, EYE = v3(0, 4.2, -22.7);
const OCHRE: Rgb = [0.52, 0.27, 0.035], CREAM: Rgb = [0.56, 0.53, 0.46], INK: Rgb = [0.05, 0.05, 0.056];
const FREIGHT: readonly Rgb[] = [[0.38, 0.075, 0.04], [0.06, 0.16, 0.27], [0.42, 0.4, 0.36], [0.08, 0.2, 0.14], [0.19, 0.2, 0.215], [0.34, 0.12, 0.05], [0.1, 0.13, 0.2]];
const head = new Loft([
  sec(-28.6, 0.9, 3.4, 4.3, 0.2, -2.0, 3.0, -3.0), sec(-27.4, 1.7, 4.0, 5.2, 0.7, -2.3, 3.7, -3.6), sec(-24, 2.1, 4.3, 5.8, 1.0, -2.4, 4.2, -3.9), sec(-17.6, 2.1, 4.3, 5.8, 1.0, -2.4, 4.2, -3.9), sec(-15.8, 1.6, 3.6, 4.8, 0.7, -2.0, 3.4, -3.3),
], { bevel: 0.42, grooves: [-26.6, -22.2, -18.4], breaks: [-26.2, -16.9], centre: [0, 0], step: 1.2, wide: 2.2 });
const house = new Loft([
  { z: -26.4, c: [[0, 1.6], [2.2, 1.6], [2.9, 1.4], [2.9, 0.8], [0, 0.8]] }, { z: -25.7, c: [[0, 3.1], [2.5, 3.1], [3.3, 2.2], [3.3, 1.0], [0, 1.0]] }, { z: -24.9, c: [[0, 5.2], [2.7, 5.15], [3.5, 4.5], [3.5, 1.4], [0, 1.4]] },
  { z: -24.2, c: [[0, 5.75], [2.8, 5.65], [3.6, 4.8], [3.6, 1.4], [0, 1.4]] }, { z: -19.4, c: [[0, 5.75], [2.8, 5.65], [3.6, 4.8], [3.6, 1.4], [0, 1.4]] }, { z: -17.6, c: [[0, 4.4], [2.4, 4.3], [3.1, 3.7], [3.1, 1.4], [0, 1.4]] },
], { bevel: 0.3, grooves: [-21.6], breaks: [-25.65, -24.85, -23.9, -23.3], centre: [0, 0], step: 0.9, uv0: [2, 3], wide: 2 });
const block = new Loft([
  sec(14.2, 2.2, 3.4, 5.0, 1.4, -1.8, 3.4, -3.0), sec(15.6, 3.4, 5.6, 8.4, 2.0, -2.2, 5.4, -3.9), sec(21.5, 3.4, 5.6, 8.8, 2.0, -2.2, 5.4, -3.9), sec(24.4, 2.9, 5.0, 8.0, 1.7, -1.9, 4.8, -3.4),
], { bevel: 0.45, grooves: [17.0, 21.2], breaks: [16.2, 22.4], centre: [0, 0], step: 1.2, wide: 2.2 });
const shroud = new Loft([
  { z: 12.5, c: [[0, 1.4], [0.9, 1.4], [1.7, 0.7], [1.7, -0.7], [0.9, -1.4], [0, -1.4]] }, { z: 15.5, c: [[0, 3.1], [1.8, 3.1], [3.2, 1.6], [3.2, -1.6], [1.8, -3.1], [0, -3.1]] },
  { z: 23.4, c: [[0, 3.2], [1.9, 3.2], [3.3, 1.7], [3.3, -1.7], [1.9, -3.2], [0, -3.2]] }, { z: 25.6, c: [[0, 2.7], [1.6, 2.7], [2.8, 1.45], [2.8, -1.45], [1.6, -2.7], [0, -2.7]] },
], { bevel: 0.5, grooves: [17.4, 21], breaks: [23.9], centre: [9.2, -0.2], step: 1.2, uv0: [4, 1], wide: 2.2 });

export function drayhorse(): Design {
  const y = new Yard(), { parts: P } = y, rng = new Rng(5804);
  y.paint(head.skin((z, seg) => (z < -26.2 ? GRAPHITE : z > -16.9 ? DARK : seg === 0 ? SHADE : seg === 2 ? OCHRE : seg === 1 ? CREAM : seg === 3 ? CREAM : GRAPHITE), GRAPHITE, DARK));
  plating(y, head, 2, -25.9, -17.2, 4, 2, 0.09, OCHRE, rng);
  plating(y, head, 1, -25.8, -17.2, 5, 1, 0.08, CREAM, rng);
  plating(y, head, 3, -25.8, -17.2, 4, 1, 0.08, tint(CREAM, 0.85), rng);
  // Wheelhouse, glazed on three sides.
  const glazed = (z: number, seg: number) => z > -25.65 && z < -24.2 && seg < 3;
  y.paint(house.skin((z, seg) => (glazed(z, seg) ? null : seg === 0 ? SHADE : seg === 1 ? CREAM : z < -25.65 ? GRAPHITE : OCHRE), null, DARK));
  P.glass.add(house.skin((z, seg) => (glazed(z, seg) ? BLACK : null), null, null, -0.05));
  y.paint(cbox(6.4, 0.22, 1.5, 0.08, GRAPHITE).at(0, 5.55, -25.0, 0.1));
  windows(y, house, 2, -22.9, -19.9, 0.28, 0.42, 0.5, 0.75, rng);
  windows(y, head, 1, -25.4, -17.4, 0.5, 0.4, 0.4, 0.8, rng, 0.5);
  bridge(P, EYE, { w: 2.9, up: 0.95, down: 0.75, ahead: 2.5, lean: -0.6, panes: 3 });
  // Fenders: this ship pushes things.
  for (const x of [-3.0, -1.0, 1.0, 3.0]) {
    y.paint(cbox(1.35, 3.9, 0.9, 0.28, BLACK).at(x, -0.95, -28.85));
    for (const v of [-2.7, 0.8]) y.mech(cbox(1.5, 0.28, 0.98, 0.06, GOLD).at(x, v, -28.85));
  }
  y.mech(cbox(8.2, 0.5, 0.7, 0.15, GRAPHITE).at(0, 1.05, -28.3));
  for (const s of [-1, 1]) y.mech(cbox(1.1, 0.34, 0.06, 0.02, BLACK, [9, 8.2, 7, 3]).at(s * 2.0, 1.05, -28.68));

  // Girder, with the fuel lines down the middle of it.
  y.mech(truss(v3(0, -0.4, -16), v3(0, -0.4, 14.6), 3.2, 0.16, OCHRE));
  y.mech(lathe([[0, -14.8], [0.8, -14.6], [1.15, -13.6], [1.15, -3.2], [0.8, -2.2], [0, -2.1]], 20, WHITE, undefined, 0.2).at(0, -0.4, 0));
  y.mech(lathe([[0, 0.6], [0.8, 0.8], [1.15, 1.8], [1.15, 12.2], [0.8, 13.2], [0, 13.4]], 20, WHITE, undefined, 0.2).at(0, -0.4, 0));
  for (const z of [-11, -5.5, 4, 10]) y.mech(lathe([[1.22, z - 0.2], [1.22, z + 0.2]], 20, GOLD).at(0, -0.4, 0));
  // Boxes in four bays, two high, held by portal frames.
  const D = 6.9, W = 5.7, H = 3.05, Z = [-12.1, -4.6, 2.9, 10.4], kinds = new Map<Rgb, Soup>();
  for (const s of [-1, 1]) for (const z of Z) for (const v of [0, 1]) {
    const col = rng.pick(FREIGHT);
    if (!kinds.has(col)) kinds.set(col, container(W, H, D, col));
    P.paint.add(new Soup().add(kinds.get(col)!).at(s * (2.0 + W / 2), -1.95 + v * (H + 0.1), z));
  }
  for (const z of [-15.85, -8.35, -0.85, 6.65, 14.15]) {
    y.paint(cbox(16.4, 0.5, 0.5, 0.1, GRAPHITE).at(0, -3.75, z));
    y.paint(cbox(16.4, 0.42, 0.5, 0.1, OCHRE).at(0, 2.95, z));
    y.both('paint', cbox(0.42, 7.1, 0.5, 0.1, OCHRE).at(8.02, -0.4, z));
    y.both('mech', rod(v3(7.8, -3.5, z), v3(1.6, 1.2, z), 0.12, STEEL, 8));
    for (const v of [-0.4, 2.62]) y.both('mech', cbox(0.36, 0.3, 0.8, 0.06, GOLD).at(8.16, v, z));
  }
  for (const s of [-1, 1]) y.paint(cbox(0.4, 0.4, 30.4, 0.09, GRAPHITE).at(s * 8.02, -3.75, -0.85));

  // Yard crane on a rail along the top, folded.
  y.mech(cbox(0.24, 0.2, 29, 0.05, STEEL).at(-0.8, 3.2, -0.8));
  y.mech(cbox(0.24, 0.2, 29, 0.05, STEEL).at(0.8, 3.2, -0.8));
  y.paint(cbox(2.6, 1.2, 2.4, 0.2, OCHRE).at(0, 3.9, 9.8));
  y.mech(lathe([[0.85, 0], [0.85, 0.35], [0.6, 0.5], [0, 0.5]], 20, GRAPHITE).at(0, 4.5, 9.8, -1.5708));
  y.mech(truss(v3(0, 5.2, 10.6), v3(0, 5.6, -5.5), 0.95, 0.08, OCHRE));
  y.mech(truss(v3(0, 5.6, -5.5), v3(0, 3.95, -11.5), 0.7, 0.07, OCHRE));
  y.mech(rod(v3(0, 4.9, 8.8), v3(0, 5.45, 3.2), 0.13, STEEL, 10));
  y.mech(cbox(1.3, 0.5, 1.0, 0.12, GRAPHITE).at(0, 3.7, -11.7));
  for (const s of [-1, 1]) y.mech(cbox(0.16, 0.7, 0.3, 0.05, GOLD).at(s * 0.5, 3.4, -11.7));

  // Engine block and its two great shrouds.
  y.paint(block.skin((z, seg) => (z < 16.2 ? DARK : z > 22.4 ? GRAPHITE : seg === 0 ? SHADE : seg === 1 ? CREAM : seg === 4 ? GRAPHITE : OCHRE), DARK, BLACK));
  plating(y, block, 1, 16.4, 22.2, 3, 1, 0.09, CREAM, rng);
  const s = shroud.skin((z, seg) => (z > 23.9 ? GRAPHITE : z < 15.4 ? GRAPHITE : seg === 0 ? CREAM : seg === 4 ? GRAPHITE : OCHRE), GRAPHITE, BLACK);
  for (const [k, c] of [[0, CREAM], [1, OCHRE], [2, OCHRE], [3, OCHRE]] as const) for (const [a, b] of [[15.7, 17.2], [17.7, 20.8], [21.3, 23.6]] as const) s.add(plate(shroud, k, a, b, k ? 0.08 : 0.05, k ? 0.92 : 0.9, 0.1, tint(c, rng.range(0.85, 1.08))));
  y.both('paint', s);
  y.engine(9.2, -0.2, 25.6, 3.0);
  y.engine(2.6, 0.9, 24.4, 1.5);
  y.drive(0, -1.5, 24.2, 1.8);
  // Radiators standing on the block like sails.
  for (const x of [1.6, 3.4]) {
    y.both('paint', cbox(0.16, 2.8, 5.4, 0.05, GRAPHITE).at(x, 4.9, 19.2));
    for (let i = 0; i < 9; i++) for (const e of [-1, 1]) y.both('mech', cbox(0.05, 2.4, 0.34, 0.015, i % 4 === 3 ? BRONZE : STEEL).at(x + e * 0.12, 4.95, 17.0 + i * 0.55));
  }
  clutter(y, block, 0, 16.5, 23.5, 0.75, 0.98, 8, 0.9, rng);
  clutter(y, block, 4, 16, 23.5, 0.1, 0.9, 16, 1.0, rng);
  clutter(y, head, 0, -23, -16.5, 0.85, 0.98, 6, 0.6, rng);
  clutter(y, head, 4, -26, -17, 0.4, 0.95, 14, 0.9, rng);
  clutter(y, house, 0, -23, -18.5, 0.15, 0.95, 8, 0.7, rng);
  for (const [dx, c, r] of [[0, STEEL, 0.13], [0.34, BRONZE, 0.08], [0.6, GRAPHITE, 0.1]] as const) y.both('mech', pipe([v3(1.0 + dx, 2.0, -16.6), v3(1.0 + dx, 1.7, -14.5), v3(1.0 + dx, 1.6, 0), v3(1.0 + dx, 1.7, 13), v3(1.0 + dx, 2.4, 15.6)], r, c));
  y.mech(dish(1.3, 0.9, 2.4).at(1.5, 5.7, -20.2));
  y.mech(rod(v3(-1.7, 5.7, -20.8), v3(-1.7, 9.6, -20.2), 0.07, STEEL, 8, 0.02));
  y.mech(rod(v3(-2.2, 5.7, -20.4), v3(-2.2, 8.0, -20.0), 0.05, STEEL, 8, 0.015));
  y.mech(cbox(1.6, 0.06, 0.06, 0.01, STEEL).at(-1.7, 8.3, -20.4));
  y.rcs([[4.9, 1.6, -25.4, -0.4], [12.55, 0.6, 21.8, 0]], 2.8);

  y.paint(cbox(1.3, 1.0, 4.2, 0.25, GRAPHITE).at(0, -4.1, -25.4));
  y.gun(0, -4.25, -26.6, 4.6, 0.2);
  y.mount(0, 5.62, -18.9 + 0.4, 1.25, v3(0, 1, 0.55), v3(0, 0, 1));
  y.mount(0, -3.95, 19.0, 1.5, v3(0, -1, 0), v3(0, 0, 1));

  for (const e of [-1, 1]) {
    lay(P.decal, head, 2, e, -25.6, -19.0, 0.12, 0.62, MARK.name, INK, 0.16);
    lay(P.decal, shroud.o.centre[0] ? new Loft(shroud.secs, { ...shroud.o, centre: [e * 9.2, -0.2] }) : shroud, 2, e, 17.9, 20.6, 0.2, 0.62, MARK.number, INK, 0.13);
    lay(P.decal, house, 2, e, -23.0, -19.7, 0.62, 0.78, MARK.tick, CREAM, 0.03);
    lay(P.decal, new Loft(shroud.secs, { ...shroud.o, centre: [e * 9.2, -0.2] }), 2, e, 24.0, 25.4, 0.1, 0.24, MARK.hazard, GOLD, 0.03);
  }
  // Working lights along the frames, so the load can be seen at night.
  for (const z of [-15.85, -0.85, 14.15]) y.both('mech', cbox(0.12, 0.3, 0.9, 0.04, BLACK, [4, 3.2, 2.1, 5]).at(8.28, 2.4, z));

  y.lamp(12.6, 1.6, 22.6, 'side', 1.5);
  y.lamp(8.2, 3.3, -15.8, 'side', 1.2);
  y.lamp(0, 9.7, -20.1, 'strobe', 1.8);
  y.lamp(0, -4.4, 10, 'beacon', 1.8);
  const leg = heavyLeg(FEET - 2.6, 1.35);
  y.legs([v3(3.0, -2.6, -20.8), v3(-3.0, -2.6, -20.8), v3(9.2, -2.6, 17.4), v3(-9.2, -2.6, 17.4)], leg, [1.0, 4.4, -3.93]);
  const foot = y.gangway(1.0, -3.95, -22.6, 2.2, FEET - 3.95);
  y.mech(stick(cbox(0.6, 0.1, 1.2, 0.03, STEEL), head, 0, -18.6, 0.2));

  return {
    id: 'drayhorse', parts: P, tile: [9, 3.4], number: 'M31-40', name: 'DRAYHORSE', clearance: FEET, eye: EYE, ramp: foot, lamp: v3(0, 1, -29),
    chase: { dist: 70, height: 19 }, k: 2.8, movers: y.movers, nozzles: y.nozzles, pulse: y.pulse, nav: y.nav, rcs: [[4.9, 1.6, -25.4, -0.4], [12.55, 0.6, 21.8, 0]],
    heat: { across: 2.5, along: 3.2, z: -31.5 }, guns: y.guns, turret: gunhouse(OCHRE, CREAM, 2, 2.3), mounts: y.mounts,
    wounds: [v3(9, 2.8, 19), v3(-4.5, 3, 2), v3(-9, 2.6, 22), v3(5, 1.6, -12), v3(2.5, 5, -20), v3(-8, 0, -8)],
  };
}

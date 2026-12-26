import { Rng } from '../core/rng';
import { BLACK, BRONZE, CH, DARK, GRAPHITE, Loft, MARK, type Rgb, SHADE, STEEL, type Span, along, cbox, lathe, lay, layFin, pipe, rod, v3, wing } from './craft-kit';
import { Yard, bridge, clutter, dish, gunhouse, heavyLeg, plate, plating, sec, tint, windows } from './craft-parts';
import type { Design } from './craft-rig';

/** Palatine: an 88 m corvette. Clipper bow, stepped decks, a bridge that can see over its own guns, and lights on in the galley. */

const FEET = 9.6;
const GREY: Rgb = [0.19, 0.215, 0.24], PALE: Rgb = [0.27, 0.295, 0.32], NAVY: Rgb = [0.03, 0.045, 0.085], TRIM: Rgb = [0.62, 0.38, 0.12], INK: Rgb = [0.03, 0.04, 0.07];
const hull = new Loft([
  sec(-45, 3.3, 0.25, 0.4, 2.7, 1.5, 0.2, 0.9), sec(-42, 3.0, 0.9, 1.4, 2.0, 0.0, 0.6, -1.6), sec(-34, 2.5, 2.3, 3.2, 1.2, -1.2, 1.6, -3.7), sec(-22, 2.1, 3.9, 5.2, 0.7, -1.7, 2.7, -4.9),
  sec(-4, 2.0, 5.2, 6.9, 0.5, -1.8, 3.6, -5.4), sec(16, 2.0, 5.6, 7.5, 0.5, -1.8, 3.9, -5.4), sec(32, 2.1, 5.2, 7.0, 0.6, -1.7, 3.6, -4.9), sec(39.5, 2.2, 4.4, 5.9, 0.7, -1.5, 3.1, -4.1),
], { bevel: 0.36, grooves: [-36, -28, -18, -8, 4, 16, 27, 35], breaks: [-43.2, -42.4, 36.6], centre: [0, 0], step: 1.8, wide: 2.6 });
const step = (z0: number, z1: number, w: number, y0: number, y1: number, front: number, back: number, g: number[]) => new Loft([
  { z: z0, c: [[0, y0 + 0.1], [w * 0.62, y0 + 0.1], [w * 0.8, y0], [w * 0.8, y0 - 0.6], [0, y0 - 0.6]] }, { z: z0 + front, c: [[0, y1], [w * 0.8, y1], [w, y1 - 0.8], [w, y0 - 0.6], [0, y0 - 0.6]] },
  { z: z1 - back, c: [[0, y1], [w * 0.8, y1], [w, y1 - 0.8], [w, y0 - 0.6], [0, y0 - 0.6]] }, { z: z1, c: [[0, y0 + 0.1], [w * 0.62, y0 + 0.1], [w * 0.8, y0], [w * 0.8, y0 - 0.6], [0, y0 - 0.6]] },
], { bevel: 0.24, grooves: g, breaks: [], centre: [0, 0], step: 1.8, uv0: [z0, 1], wide: 2 });
const deck1 = step(-9, 30.5, 4.6, 2.0, 5.0, 2.6, 2.4, [2, 12, 22]), deck2 = step(-4.5, 14.5, 3.7, 5.0, 7.8, 1.9, 2.2, [6]);
const tower = new Loft([
  { z: -2.6, c: [[0, 7.7], [2.2, 7.7], [3.0, 7.6], [3.0, 7.2], [0, 7.2]] }, { z: -2.9, c: [[0, 9.2], [2.7, 9.2], [3.7, 9.1], [3.7, 7.2], [0, 7.2]] }, { z: -2.2, c: [[0, 10.6], [2.9, 10.6], [3.9, 10.5], [3.9, 7.2], [0, 7.2]] },
  { z: -1.6, c: [[0, 11.2], [2.9, 11.2], [3.9, 10.5], [3.9, 7.2], [0, 7.2]] }, { z: 3.4, c: [[0, 11.2], [2.8, 11.2], [3.6, 10.5], [3.6, 7.2], [0, 7.2]] }, { z: 6.2, c: [[0, 9.2], [2.0, 9.2], [2.8, 8.7], [2.8, 7.2], [0, 7.2]] },
], { bevel: 0.2, breaks: [], centre: [0, 0], step: 0.8, uv0: [1, 4], wide: 1.8 });
const EX = 9.6, EY = -0.9;
const pod = new Loft([
  { z: 14.5, c: [[0, 0.7], [0.6, 0.7], [1.1, 0.4], [1.1, -0.4], [0.6, -0.7], [0, -0.7]] }, { z: 19, c: [[0, 2.2], [1.3, 2.2], [2.4, 1.1], [2.4, -1.1], [1.3, -2.2], [0, -2.2]] },
  { z: 34, c: [[0, 2.5], [1.5, 2.5], [2.7, 1.3], [2.7, -1.3], [1.5, -2.5], [0, -2.5]] }, { z: 38.6, c: [[0, 2.1], [1.25, 2.1], [2.2, 1.1], [2.2, -1.1], [1.25, -2.1], [0, -2.1]] },
], { bevel: 0.42, grooves: [22, 28, 34.2], breaks: [17.6, 18.2, 36.6], centre: [EX, EY], step: 1.6, uv0: [3, 2], wide: 2.4 });
const wingf: readonly [Span, Span] = [{ at: v3(11.6, -0.4, 0), z0: 23, z1: 36.6, t: 0.5 }, { at: v3(17.2, 4.6, 0), z0: 34.6, z1: 41, t: 0.18 }];
const keel: readonly [Span, Span] = [{ at: v3(2.4, -4.6, 0), z0: 25, z1: 37, t: 0.4 }, { at: v3(3.8, -8.1, 0), z0: 32.6, z1: 39, t: 0.16 }];

export function palatine(): Design {
  const y = new Yard(), { parts: P } = y, rng = new Rng(8810);
  y.paint(hull.skin((z, seg) => (z < -43.2 ? GRAPHITE : z < -42.4 ? TRIM : z > 36.6 ? DARK : seg === 0 ? SHADE : seg === 2 ? NAVY : seg === 4 ? GRAPHITE : seg === 3 ? tint(GREY, 0.8) : GREY), GRAPHITE, BLACK));
  plating(y, hull, 1, -40, 36, 15, 2, 0.13, GREY, rng);
  plating(y, hull, 3, -38, 36, 13, 2, 0.12, tint(GREY, 0.8), rng);
  plating(y, hull, 0, -39, -12, 6, 2, 0.1, SHADE, rng, 0.24);
  // A narrow brass line the length of the ship, because somebody asked for one.
  for (const [a, b] of [[-40, -14], [-13.6, 9.4], [9.8, 36]] as const) y.both('paint', plate(hull, 2, a, b, 0.04, 0.12, 0.12, TRIM));

  // Decks stepping up to the bridge.
  for (const [d, c] of [[deck1, PALE], [deck2, GREY]] as const) y.paint(d.skin((_, seg) => (seg === 0 ? SHADE : c), null, DARK));
  const glazed = (z: number, seg: number) => z > -2.9 && z < -2.2 && seg < 3;
  // The bridge front leans out over the deck, so its rings run backwards there; build it from the second ring on.
  const crown = new Loft(tower.secs.slice(1), tower.o);
  y.paint(crown.skin((z, seg) => (glazed(z, seg) ? null : seg === 0 ? SHADE : seg === 1 ? NAVY : PALE), null, DARK));
  P.glass.add(crown.skin((z, seg) => (glazed(z, seg) ? BLACK : null), null, null, -0.05));
  y.paint(cbox(6.6, 1.7, 0.6, 0.1, PALE).at(0, 8.3, -2.75, 0.12));
  y.paint(cbox(8.0, 0.24, 1.3, 0.08, GRAPHITE).at(0, 10.85, -2.35, 0.1));
  bridge(P, v3(0, 9.75, -0.6), { w: 3.1, up: 0.72, down: 0.62, ahead: 2.05, lean: -0.55, panes: 5, helm: true });
  // Bridge wings with a rail to lean on.
  for (const s of [-1, 1]) {
    y.paint(cbox(2.2, 0.2, 1.8, 0.06, SHADE).at(s * 4.8, 8.9, -0.4));
    for (const z of [-1.2, 0.4]) y.mech(rod(v3(s * 5.8, 8.9, z), v3(s * 5.8, 10, z), 0.04, STEEL, 6));
    y.mech(rod(v3(s * 5.8, 10, -1.25), v3(s * 5.8, 10, 0.45), 0.04, STEEL, 6));
    y.mech(rod(v3(s * 4.0, 8.4, -0.4), v3(s * 5.6, 8.85, -0.4), 0.1, GRAPHITE, 6));
  }
  // Mast, dishes, aerials.
  y.paint(cbox(1.3, 4.2, 1.7, 0.3, GREY).at(0, 12.6, 2.6, -0.1));
  y.paint(cbox(4.6, 0.26, 0.6, 0.08, GRAPHITE).at(0, 13.8, 2.7));
  y.paint(cbox(3.0, 0.22, 0.5, 0.07, GRAPHITE).at(0, 15.0, 2.8));
  y.mech(cbox(3.8, 1.1, 0.2, 0.06, STEEL).at(0, 12.9, 1.6, -0.12));
  for (let i = 0; i < 9; i++) y.mech(cbox(0.06, 1.0, 0.1, 0.02, DARK).at(-1.6 + i * 0.4, 12.92, 1.48, -0.12));
  y.mech(rod(v3(0, 14.4, 2.9), v3(0, 19.4, 3.6), 0.11, STEEL, 8, 0.03));
  for (const s of [-1, 1]) y.mech(rod(v3(s * 2.1, 13.9, 2.7), v3(s * 2.1, 16.4, 3.0), 0.05, STEEL, 6, 0.015));
  y.mech(dish(1.5, 1.1, 2.2).at(2.0, 7.8, 9.6));
  y.mech(dish(1.0, 0.9, -2.0).at(-2.1, 7.8, 11.2));
  y.mech(lathe([[1.1, 0], [1.1, 0.3], [0.9, 1.0], [0.4, 1.45], [0, 1.5]], 20, (i) => (i ? PALE : GRAPHITE)).at(-1.9, 7.7, 7.8, -1.5708));

  // Cabins, three decks of them. Lights on wherever somebody is home.
  windows(y, deck1, 2, -5.6, 27.4, 0.3, 0.5, 0.42, 1.0, rng);
  windows(y, deck2, 2, -2.1, 12, 0.3, 0.5, 0.42, 1.0, rng, 0.75);
    windows(y, hull, 1, -6, 34, 0.5, 0.42, 0.36, 1.15, rng, 0.62);
  // The galley: a long bright window on the port side, and you can smell the onions.
  windows(y, hull, 3, 6, 15, 0.22, 1.1, 0.6, 1.5, rng, 1);

  // Boat bay each side, open and lit.
  for (const s of [-1, 1]) {
    y.mech(cbox(0.3, 2.1, 5.2, 0.08, BLACK, [0.03, 0.024, 0.016, CH.window]).at(s * 7.0, -0.6, 0.5));
    y.paint(lathe([[0, -1.9], [0.5, -1.6], [0.75, -0.8], [0.75, 1.3], [0.55, 1.6], [0, 1.65]], 12, (i) => (i === 2 ? TRIM : PALE), undefined, 0.3).at(s * 7.0, -0.95, 0.5));
    for (const [yy, h] of [[0.62, 0.3], [-1.82, 0.3]] as const) y.paint(cbox(0.7, h, 6.0, 0.08, TRIM).at(s * 7.15, yy, 0.5));
    for (const z of [-2.4, 3.4]) y.paint(cbox(0.7, 2.6, 0.4, 0.08, TRIM).at(s * 7.15, -0.6, z));
    for (const z of [-1.2, 0.5, 2.2]) y.mech(cbox(0.1, 0.12, 0.9, 0.03, BLACK, [3, 2.4, 1.6, CH.window]).at(s * 7.24, 0.3, z));
  }

  // Lances: three a side behind the bow, in a recess of their own.
  y.both('paint', cbox(1.7, 2.3, 8.5, 0.35, GRAPHITE).at(4.0, -0.4, -27.2, 0, -0.11));
  y.both('paint', cbox(1.8, 0.3, 7.2, 0.1, TRIM).at(4.1, 0.86, -26.8, 0, -0.11));
  for (const [i, dy] of [[0, 0.42], [1, -0.38], [2, -1.18]] as const) y.gun(4.15 + (i === 1 ? 0.28 : 0), dy, -29.8, 5.4, 0.24);

  // Engine pods on stubs, three big bells in the stern.
  y.both('paint', wing([{ at: v3(5.6, -0.9, 0), z0: 17.5, z1: 36, t: 1.2 }, { at: v3(8.0, -0.9, 0), z0: 18.5, z1: 35.4, t: 1.05 }], (_, c) => (c < 0.05 ? GRAPHITE : SHADE), DARK));
  const s = pod.skin((z, seg) => (z < 17.6 ? GRAPHITE : z < 18.2 ? TRIM : z > 36.6 ? DARK : seg === 0 ? SHADE : seg === 2 ? NAVY : seg === 4 ? GRAPHITE : GREY), GRAPHITE, BLACK);
  for (const [k, c] of [[0, SHADE], [1, GREY], [2, NAVY], [3, GREY]] as const) for (const [a, b] of [[22.3, 27.7], [28.3, 33.8]] as const) s.add(plate(pod, k, a, b, k ? 0.08 : 0.06, 0.92, 0.12, tint(c, rng.range(0.9, 1.1))));
  y.both('paint', s);
  y.engine(EX, EY, 38.6, 2.3);
  y.engine(3.0, -1.0, 39.5, 1.9);
  y.engine(0, 0.6, 39.6, 1.2);
  y.drive(0, -2.7, 39.2, 1.7);
  y.both('paint', wing(along(...wingf, [0, 0.3, 0.7, 0.76, 0.82, 1]), (i, c) => (i === 3 ? TRIM : i > 3 ? NAVY : c < 0.04 ? GRAPHITE : c > 0.72 ? SHADE : GREY), NAVY));
  y.both('paint', wing(along(...keel, [0, 0.5, 0.8, 1]), (i, c) => (i > 1 ? NAVY : c < 0.05 ? GRAPHITE : GREY), NAVY));

  // Radiators abaft the decks, machinery wherever there was room.
  for (let i = 0; i < 6; i++) for (const e of [-1, 1]) {
    y.paint(cbox(0.2, 2.6, 6.2, 0.06, GRAPHITE).at(e * (0.8 + i * 0.62), 6.2, 21.4, 0, 0, -e * 0.1));
    y.mech(cbox(0.26, 0.16, 6.3, 0.04, i % 2 ? STEEL : BRONZE).at(e * (0.8 + i * 0.62) + e * 0.13, 7.5, 21.4));
  }
  for (const [d, c, r] of [[0, STEEL, 0.18], [0.45, BRONZE, 0.11], [0.75, GRAPHITE, 0.14]] as const) y.both('mech', pipe([-9, 0, 10, 20, 30].map((z) => v3(5.0 + d * 0.8, 2.12, z)), r, c));
  clutter(y, hull, 2, -20, 35, 0.2, 0.9, 40, 0.8, rng);
  clutter(y, hull, 0, -36, -10, 0.5, 0.96, 16, 0.8, rng);
  clutter(y, hull, 4, -30, 34, 0.2, 0.9, 30, 1.3, rng);
  clutter(y, deck1, 0, 15, 27, 0.05, 0.95, 10, 0.9, rng);
  clutter(y, deck2, 0, 4, 12, 0.3, 0.95, 6, 0.8, rng);
  // Missile cells either side of the superstructure's foot.
  for (let i = 0; i < 5; i++) for (const x of [1.0, 2.1, 3.2]) y.both('paint', cbox(0.92, 0.14, 0.92, 0.04, i % 2 ? GREY : SHADE).at(x, 2.12, -12.0 + i * 1.02));
  // Boats, each big enough for eight and a cat.
  for (const z of [17, 20.4, 23.8]) {
    y.both('paint', lathe([[0, -1.4], [0.35, -1.25], [0.55, -0.7], [0.55, 1.0], [0.4, 1.3], [0, 1.35]], 12, (i) => (i === 2 ? TRIM : PALE), undefined, 0.2).at(5.15, 3.1, z));
    y.both('mech', cbox(0.9, 0.16, 0.2, 0.04, GRAPHITE).at(5.0, 2.5, z));
  }
  // Anchor lights and a jackstaff.
  y.mech(rod(v3(0, 3.2, -43.6), v3(0, 5.6, -44.2), 0.05, STEEL, 6, 0.02));
  for (const e of [-1, 1]) y.mech(cbox(0.7, 0.3, 0.1, 0.02, BLACK, [9, 8.2, 7, CH.gear]).at(e * 1.4, -2.0, -40.3));
  y.rcs([[2.9, 1.6, -35, -0.4], [12.4, -0.9, 33, 0]], 3.2);

  // Main battery fore and aft, two a side, one below.
  const up = v3(0, 1, 0), fore = v3(0, 0, -1), aft = v3(0, 0, 1);
  y.mount(0, 2.15, -26.5, 2.5, up, fore);
  y.paint(lathe([[3.0, 0], [3.0, 1.9], [2.7, 2.2], [0, 2.2]], 28, (i) => (i ? SHADE : GREY), undefined, 0.3).at(0, 1.95, -15.8, -1.5708));
  y.mount(0, 4.15, -15.8, 2.5, up, fore);
  y.mount(0, 2.2, 34.8, 2.3, up, aft);
  y.mount(6.1, 1.35, -7.4, 1.4, v3(0.45, 1, 0), v3(0.5, 0, -1));
  y.mount(6.5, 1.35, 13.4, 1.4, v3(0.45, 1, 0), v3(0.5, 0, 1));
  y.mount(0, -5.35, -9, 1.6, v3(0, -1, 0), fore);

  for (const e of [-1, 1]) {
    lay(P.decal, hull, 1, e, -38.4, -31.4, 0.12, 0.9, MARK.number, INK, 0.2);
    lay(P.decal, hull, 3, e, 18, 30, 0.16, 0.62, MARK.name, INK, 0.17);
    lay(P.decal, deck2, 2, e, 3, 9, 0.52, 0.8, MARK.tick, INK, 0.03);
  }
  layFin(P.decal, wingf, 0.2, 0.64, 0.24, 0.64, MARK.spiral, TRIM);

  y.lamp(17.4, 4.8, 36.5, 'side', 1.8);
  y.lamp(5.9, 10.1, -1.4, 'side', 1);
  y.lamp(0, 19.5, 3.6, 'strobe', 2.2);
  y.lamp(0, -5.9, 12, 'beacon', 2.2);
  const leg = heavyLeg(FEET - 3.6, 1.9);
  y.legs([v3(0, -3.6, -25), v3(3.0, -3.6, 1), v3(-3.0, -3.6, 1)], leg, [1.4, 6, -5.42]);
  y.legs([v3(EX, -2.2, 24), v3(-EX, -2.2, 24)], heavyLeg(FEET - 2.2, 1.9), [1.3, 6, EY - 2.52]);
  const foot = y.gangway(2.6, -5.48, -14.5, 2.6, FEET - 5.48);

  return {
    id: 'palatine', parts: P, tile: [11, 4], number: 'M31-01', name: 'PALATINE', clearance: FEET, eye: v3(0, 9.75, -0.6), ramp: foot, lamp: v3(0, 0, -45),
    chase: { dist: 104, height: 30 }, k: 4.2, movers: y.movers, nozzles: y.nozzles, pulse: y.pulse, nav: y.nav, rcs: [[2.9, 1.6, -35, -0.4], [12.4, -0.9, 33, 0]],
    heat: { across: 3.6, along: 4.8, z: -48 }, guns: y.guns, turret: gunhouse(GREY, NAVY, 2, 2.9), mounts: y.mounts,
    wounds: [v3(5, 2.4, 10), v3(-9.6, 1.8, 26), v3(-4, 5, 18), v3(3, 2.4, -20), v3(9.6, 1.8, 34), v3(-2.5, 8, 4)],
  };
}

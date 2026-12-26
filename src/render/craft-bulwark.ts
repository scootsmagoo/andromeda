import { Rng } from '../core/rng';
import { BLACK, BRONZE, DARK, GOLD, GRAPHITE, Loft, MARK, type Rgb, SHADE, STEEL, type Span, along, cbox, lathe, lay, layWing, pipe, rod, v3, wing } from './craft-kit';
import { Yard, bridge, clutter, dish, gunhouse, heavyLeg, plate, plating, sec, tint, windows } from './craft-parts';
import type { Design } from './craft-rig';

/** Bulwark: 38 m of armour with a wedge for a face. Three guns a side in slab-fronted sponsons, turrets above and below. */

const FEET = 6.2, EYE = v3(0, 3.98, -5.3);
const OLIVE: Rgb = [0.135, 0.16, 0.1], DRAB: Rgb = [0.2, 0.215, 0.165], RUST: Rgb = [0.5, 0.13, 0.03], INK: Rgb = [0.04, 0.042, 0.04], PALE: Rgb = [0.55, 0.53, 0.44];
const body = new Loft([
  sec(-18.2, -0.9, 1.7, 2.6, -1.4, -2.1, 1.7, -2.5), sec(-17.2, -0.3, 2.2, 3.4, -1.1, -2.3, 2.3, -3.0), sec(-11, 2.2, 3.0, 4.9, 0.4, -2.2, 3.4, -3.8), sec(-8, 2.9, 3.2, 5.4, 0.9, -2.1, 3.7, -3.9),
  sec(6, 3.0, 3.3, 5.6, 1.0, -2.0, 3.8, -3.9), sec(13, 2.8, 3.1, 5.2, 0.9, -1.9, 3.5, -3.6), sec(15.6, 2.2, 2.7, 4.4, 0.6, -1.6, 3.0, -3.0),
], { bevel: 0.32, grooves: [-8.6, -1.0, 6.2, 12.4], breaks: [-16.4, 13.6], centre: [0, 0], step: 1, wide: 2 });
const tower = new Loft([
  { z: -8.9, c: [[0, 2.5], [1.6, 2.5], [2.3, 2.3], [2.3, 1.8], [0, 1.8]] }, { z: -7.9, c: [[0, 3.6], [1.8, 3.55], [2.6, 3.0], [2.6, 1.9], [0, 1.9]] }, { z: -7.35, c: [[0, 4.45], [1.9, 4.4], [2.7, 3.75], [2.7, 1.9], [0, 1.9]] },
  { z: -6.6, c: [[0, 5.0], [2.0, 4.9], [2.8, 4.1], [2.8, 1.9], [0, 1.9]] }, { z: -2.0, c: [[0, 5.0], [2.0, 4.9], [2.8, 4.1], [2.8, 1.9], [0, 1.9]] }, { z: 1.0, c: [[0, 3.6], [1.8, 3.5], [2.6, 3.1], [2.6, 1.9], [0, 1.9]] },
], { bevel: 0.26, grooves: [-4.2], breaks: [-7.9, -7.35], centre: [0, 0], step: 0.8, uv0: [2, 3], wide: 1.8 });
const SX = 8.3, SY = -0.5;
const side = new Loft([
  { z: -13.4, c: [[0, 1.0], [1.3, 1.0], [1.9, 0.4], [1.9, -1.2], [1.1, -1.9], [0, -1.9]] }, { z: -11.4, c: [[0, 2.0], [1.7, 2.0], [2.6, 1.0], [2.6, -1.5], [1.5, -2.6], [0, -2.6]] },
  { z: 6, c: [[0, 2.1], [1.7, 2.1], [2.7, 1.05], [2.7, -1.5], [1.5, -2.65], [0, -2.65]] }, { z: 11.2, c: [[0, 1.8], [1.4, 1.8], [2.2, 0.9], [2.2, -1.2], [1.3, -2.2], [0, -2.2]] },
], { bevel: 0.34, grooves: [-5.5, 0.6, 6.4], breaks: [-11.0, 9.6], centre: [SX, SY], step: 1.2, uv0: [3, 1.5], wide: 2 });
const stub: readonly [Span, Span] = [{ at: v3(4.2, -0.5, 0), z0: -7.6, z1: 9.4, t: 1.3 }, { at: v3(6.6, -0.5, 0), z0: -7.0, z1: 9.0, t: 1.15 }];
const fin: readonly [Span, Span] = [{ at: v3(10.3, -0.6, 0), z0: 2.4, z1: 10.2, t: 0.34 }, { at: v3(13.4, -1.8, 0), z0: 6.8, z1: 11.0, t: 0.16 }];

export function bulwark(): Design {
  const y = new Yard(), { parts: P } = y, rng = new Rng(3807);
  y.paint(body.skin((z, seg) => (z < -16.4 ? GRAPHITE : z > 13.6 ? DARK : seg === 2 || seg === 4 ? GRAPHITE : seg === 3 ? DARK : OLIVE), GRAPHITE, BLACK));
  // Armour in slabs, thickest on the slope that faces trouble.
  for (const [a, b] of [[-16.2, -13.4], [-13.2, -10.2]] as const) for (const [s, e] of [[0.06, 0.94]] as const) y.both('paint', plate(body, 0, a, b, s, e, 0.24, tint(DRAB, rng.range(0.9, 1.05))));
  for (const [a, b] of [[-16.0, -12.6], [-12.3, -8.9], [-8.3, -4.9], [-4.6, -1.3], [-0.7, 2.6], [2.9, 5.9], [6.5, 9.3], [9.6, 12.2]] as const) y.both('paint', plate(body, 1, a, b, 0.07, 0.93, 0.26, tint(OLIVE, rng.range(0.85, 1.2))));
  for (const [a, b] of [[-15.6, -12.2], [-11.9, -8.9], [-8.2, -1.4], [-0.6, 5.8], [6.6, 12]] as const) y.both('paint', plate(body, 3, a, b, 0.07, 0.93, 0.2, tint(DRAB, rng.range(0.75, 0.95))));
  y.both('paint', plate(body, 1, -12.05, -11.45, 0.07, 0.93, 0.29, RUST));

  // Conning tower with a slit to see out of.
  const slit = (z: number) => z > -7.9 && z < -7.35;
  y.paint(tower.skin((z, seg) => (slit(z) && seg < 3 ? null : seg === 0 ? OLIVE : seg === 1 ? DRAB : OLIVE), null, DARK));
  P.glass.add(tower.skin((z, seg) => (slit(z) && seg < 3 ? BLACK : null), null, null, -0.05));
  y.paint(cbox(4.2, 0.26, 1.0, 0.1, DRAB).at(0, 4.78, -7.25, -0.5));
  y.both('paint', plate(tower, 2, -6.2, -2.4, 0.1, 0.8, 0.16, tint(DRAB, 1.05)));
  windows(y, tower, 1, -6.1, -2.6, 0.5, 0.34, 0.26, 0.7, rng, 0.8);
  bridge(P, EYE, { w: 2.2, up: 0.6, down: 0.62, ahead: 2.3, lean: -0.6, panes: 3 });

  // Gun sponsons on thick stubs.
  y.both('paint', wing(along(...stub, [0, 1]), (_, c) => (c < 0.05 ? GRAPHITE : SHADE), DARK));
  const pod = side.skin((z, seg) => (z < -11 ? GRAPHITE : z > 9.6 ? DARK : seg === 0 ? OLIVE : seg === 2 ? DRAB : seg === 4 ? GRAPHITE : OLIVE), GRAPHITE, BLACK);
  for (const [k, h] of [[0, 0.16], [1, 0.2], [2, 0.28], [3, 0.2]] as const) for (const [a, b] of [[-10.8, -5.8], [-5.2, 0.3], [0.9, 6.1], [6.7, 9.4]] as const) pod.add(plate(side, k, a, b, k ? 0.07 : 0.1, k ? 0.93 : 0.88, h, tint(k === 2 ? DRAB : OLIVE, rng.range(0.85, 1.15))));
  pod.add(plate(side, 1, -10.9, -10.3, 0.05, 0.95, 0.24, RUST)).add(plate(side, 2, -10.9, -10.3, 0.05, 0.95, 0.32, RUST)).add(plate(side, 3, -10.9, -10.3, 0.05, 0.95, 0.24, RUST));
  y.both('paint', pod);
  // A shield plate on the front of each, with three barrels through it.
  y.both('paint', cbox(3.5, 2.9, 0.5, 0.35, DRAB).at(SX, SY - 0.4, -13.6, -0.1));
  y.both('paint', cbox(2.7, 0.24, 0.56, 0.08, RUST).at(SX, SY + 0.72, -13.55, -0.1));
  for (const [dx, dy, len] of [[-0.85, -0.05, 4.4], [0.85, -0.05, 4.4], [0, -1.1, 3.7]] as const) {
    y.both('mech', lathe([[0.42, 0], [0.42, 0.5], [0.3, 0.62], [0, 0.62]], 16, (i) => (i ? DARK : STEEL), undefined, 0.5).at(0, 0, 0, 0, 3.1416).at(SX + dx, SY + dy, -13.7));
    y.gun(SX + dx, SY + dy, -13.6, len, 0.22);
  }
  y.engine(SX, SY - 0.1, 11.2, 1.75);
  // Four engines in an armoured box.
  y.engine(2.05, 1.05, 15.6, 1.35);
  y.engine(2.05, -1.6, 15.6, 1.35);
  y.drive(0, -0.3, 15.5, 1.1);
  for (const [x, yy, w, h] of [[0, 3.0, 9.1, 0.42], [0, -3.7, 9.1, 0.42], [4.6, -0.35, 0.42, 7.0], [-4.6, -0.35, 0.42, 7.0]] as const) y.paint(cbox(w, h, 3.0, 0.12, OLIVE).at(x, yy, 15.8));
  y.both('paint', wing(along(...fin, [0, 0.25, 0.72, 0.8, 1]), (s, c) => (s === 2 ? RUST : c < 0.05 ? GRAPHITE : s === 3 ? GRAPHITE : c > 0.72 ? SHADE : OLIVE), GRAPHITE));
  y.both('paint', wing(along({ at: v3(3.0, 2.6, 0), z0: 9.2, z1: 14.6, t: 0.3 }, { at: v3(4.5, 5.6, 0), z0: 12.6, z1: 15.4, t: 0.14 }, [0, 0.4, 0.74, 0.82, 1]), (s, c) => (s === 2 ? RUST : c < 0.05 || s === 3 ? GRAPHITE : c > 0.72 ? SHADE : OLIVE), GRAPHITE));

  // Radiator deck, pipes, stowage.
  y.mech(cbox(4.4, 0.16, 5.0, 0.05, DARK).at(0, 2.95, 10.6));
  for (let i = 0; i < 13; i++) for (const s of [-1, 1]) y.mech(cbox(1.9, 0.06, 0.26, 0.015, i % 4 === 3 ? BRONZE : STEEL).at(s * 1.05, 3.12, 8.5 + i * 0.35, -0.42));
  for (const s of [-1, 1]) for (const [r, d, c] of [[0.14, 0, STEEL], [0.09, 0.3, BRONZE]] as const) y.mech(pipe([v3(s * (2.7 + d), 3.05, -1), v3(s * (2.7 + d), 3.12, 1.5), v3(s * (2.7 + d), 3.12, 5), v3(s * (2.7 + d), 3.05, 8.6)], r, c));
  clutter(y, body, 2, -10, 13, 0.1, 0.9, 40, 0.7, rng);
  clutter(y, body, 0, 1.5, 7.6, 0.72, 0.95, 5, 0.7, rng);
  clutter(y, body, 4, -12, 12, 0.35, 0.9, 20, 0.9, rng);
  plating(y, body, 4, -12, 12, 5, 1, 0.12, GRAPHITE, rng, 0.3, 0.9);
  for (const z of [1.9, 3.9]) y.both('mech', cbox(0.5, 0.9, 1.7, 0.1, z > 3 ? SHADE : DARK).at(SX + 2.98, SY + 0.15, z));
  y.mech(dish(0.9, 0.7, 2.5).at(-1.1, 4.95, -3.0));
  y.mech(rod(v3(1.2, 4.9, -2.8), v3(1.2, 8.2, -2.2), 0.05, STEEL, 8, 0.015));
  y.mech(rod(v3(1.6, 4.9, -2.6), v3(1.6, 6.8, -2.2), 0.04, STEEL, 8, 0.012));
  for (const s of [-1, 1]) y.mech(cbox(0.9, 0.24, 0.06, 0.02, BLACK, [9, 8.2, 7, 3]).at(s * 0.9, -1.9, -18.22));
  for (let i = 0; i < 6; i++) y.both('mech', cbox(0.42, 0.3, 0.42, 0.08, GOLD).at(1.0 + i * 0.36, -2.75 + i * 0.03, -17.0));
  y.rcs([[4.6, 1.0, -10.6, -0.5], [11.1, 0.9, 7.6, 0]], 2.2);

  y.mount(0, 3.05, 4.6, 1.75, v3(0, 1, 0), v3(0, 0, -1));
  y.mount(SX - 0.2, SY + 2.15, 1.6, 1.25, v3(0, 1, 0), v3(0, 0, -1));

  for (const e of [-1, 1]) {
    const l = new Loft(side.secs, { ...side.o, centre: [e * SX, SY] });
    lay(P.decal, l, 2, e, -4.9, 0.0, 0.2, 0.72, MARK.name, PALE, 0.31);
    lay(P.decal, l, 2, e, -10.0, -6.6, 0.24, 0.74, MARK.number, PALE, 0.31);
    lay(P.decal, body, 1, e, -8.1, -5.1, 0.3, 0.72, MARK.number, PALE, 0.29);
    lay(P.decal, l, 0, e, -10.4, -6.2, 0.2, 0.4, MARK.hazard, GOLD, 0.19);
  }
  layWing(P.decal, fin, 0.12, 0.62, 0.42, 0.62, MARK.small, INK);

  y.lamp(13.5, -1.7, 8.2, 'side', 1.4);
  y.lamp(4.55, 5.7, 14.9, 'strobe', 1.6);
  y.lamp(0, -4.1, 5, 'beacon', 1.5);
  const leg = heavyLeg(FEET - 2.2, 1.3);
  y.legs([v3(1.9, -2.2, -11.6), v3(-1.9, -2.2, -11.6), v3(SX, -2.2, 2.4), v3(-SX, -2.2, 2.4)], leg, [0.9, 3.8, -3.2]);
  const foot = y.gangway(1.6, -3.98, -4.8, 2.0, FEET - 3.98);

  return {
    id: 'bulwark', parts: P, tile: [7.5, 3], number: 'M31-92', name: 'BULWARK', clearance: FEET, eye: EYE, ramp: foot, lamp: v3(0, -2, -18.6),
    chase: { dist: 50, height: 15 }, k: 2.1, movers: y.movers, nozzles: y.nozzles, pulse: y.pulse, nav: y.nav, rcs: [[4.6, 1.0, -10.6, -0.5], [11.1, 0.9, 7.6, 0]],
    heat: { across: 2.2, along: 2.1, z: -20.5 }, guns: y.guns, turret: gunhouse(DRAB, RUST, 2, 2.6), mounts: y.mounts,
    wounds: [v3(8, 1.6, 4), v3(-3, 3, 6), v3(-9, 1.5, -4), v3(2.5, 2.8, 13), v3(-8.4, 1, 10)],
  };
}

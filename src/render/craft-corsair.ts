import { lerp, smoothstep } from '../core/math';
import { Rng } from '../core/rng';
import { BLACK, BRONZE, DARK, GRAPHITE, Loft, MARK, type Rgb, SHADE, STEEL, type Span, along, beam, cbox, fanFace, intake, lathe, lay, layFin, layWing, n6, pipe, rod, v3, wing } from './craft-kit';
import { Yard, clutter, cockpitTub, dish, gunhouse, lightLeg, plate, sec, stick, tint } from './craft-parts';
import type { Design } from './craft-rig';

/** Corsair: 27 m of blade. Low raked cabin, four engines in a row, cranked wings that droop, one shark's fin. */

const FEET = 3.7;
const OX: Rgb = [0.25, 0.034, 0.025], BONE: Rgb = [0.56, 0.5, 0.4], INK: Rgb = [0.05, 0.05, 0.056], BRASS: Rgb = [0.6, 0.36, 0.12];
const body = new Loft([
  sec(-13.5, -0.46, 0.4, 0.7, -0.52, -0.62, 0.4, -0.72), sec(-12.6, -0.22, 0.75, 1.25, -0.44, -0.68, 0.8, -0.95), sec(-9.5, 0.2, 1.3, 2.1, -0.24, -0.72, 1.3, -1.32),
  sec(-5, 0.6, 1.7, 2.9, -0.1, -0.72, 1.8, -1.6), sec(1, 0.8, 1.8, 3.2, 0, -0.66, 1.9, -1.66), sec(7, 0.75, 1.7, 3.0, 0, -0.62, 1.7, -1.5), sec(11.6, 0.5, 1.3, 2.3, 0, -0.52, 1.3, -1.12),
], { bevel: 0.16, grooves: [-11.4, -6.4, -1.6, 3.4, 8.2], breaks: [-12.2, -11.9, 10.4], centre: [0, 0], step: 0.7, wide: 1.4 });
const cab = new Loft([
  { z: -10.6, c: [[0, 0.1], [0.6, 0.08], [1.0, -0.06], [1.0, -0.3]] }, { z: -9.2, c: [[0, 0.86], [0.66, 0.8], [1.16, 0.2], [1.16, -0.1]] }, { z: -7.6, c: [[0, 1.6], [0.74, 1.52], [1.34, 0.46], [1.34, 0]] },
  { z: -5.6, c: [[0, 2.0], [0.82, 1.9], [1.5, 0.66], [1.5, 0.2]] }, { z: -1, c: [[0, 2.02], [0.84, 1.92], [1.6, 0.74], [1.6, 0.3]] }, { z: 4, c: [[0, 1.7], [0.72, 1.62], [1.4, 0.76], [1.4, 0.3]] }, { z: 9, c: [[0, 1.05], [0.5, 1.0], [0.9, 0.7], [0.9, 0.3]] }, { z: 11.3, c: [[0, 0.62], [0.3, 0.6], [0.5, 0.52], [0.5, 0.2]] },
], { bevel: 0.18, breaks: [-6.5, -5.9, 0.6], grooves: [-3.4, 0.6, 5.6], step: 0.5, uv0: [2.3, 3.1], centre: [0, 0], wide: 1.3 });
const NX = 4.75, NY = -0.2;
const pod = new Loft([
  { z: -3.6, c: n6(1.12, 1.0) }, { z: -2.7, c: n6(1.34, 1.2) }, { z: 0, c: n6(1.46, 1.32) }, { z: 6.6, c: n6(1.46, 1.32) }, { z: 8.6, c: n6(1.36, 1.26, 0.5, 0.46) }, { z: 9.6, c: n6(1.2, 1.16, 0.46, 0.46) },
], { bevel: 0.24, grooves: [-0.4, 3.2, 6.7], breaks: [-2.4, -2.1, 8.4], uv0: [5.1, 0.6], centre: [NX, NY], rake: (z, y) => -y * 1.1 * (1 - smoothstep(-3.6, -0.6, z)), step: 0.6, wide: 1.3 });
const outer: readonly [Span, Span] = [{ at: v3(5.9, -0.2, 0), z0: 0.4, z1: 8.4, t: 0.36 }, { at: v3(11.6, -2.15, 0), z0: 8.0, z1: 11.3, t: 0.1 }];
const tail: readonly [Span, Span] = [{ at: v3(0, 1.3, 0), z0: 2.6, z1: 10.6, t: 0.24 }, { at: v3(0, 6.1, 0), z0: 10.4, z1: 13.4, t: 0.07 }];

export function corsair(): Design {
  const y = new Yard(), { parts: P } = y, rng = new Rng(1721);
  y.paint(body.skin((z, seg) => {
    if (z < -11.9) return z < -12.2 ? GRAPHITE : BRASS;
    if (z > 10.4) return DARK;
    return seg === 0 ? OX : seg === 1 ? OX : seg === 2 ? GRAPHITE : seg === 3 ? BONE : GRAPHITE;
  }, GRAPHITE, BLACK));
  y.paint(cab.skin((z, seg) => (z < -6.5 ? null : z < -5.9 ? GRAPHITE : seg === 0 ? (z > 0.6 ? GRAPHITE : OX) : seg === 1 ? OX : GRAPHITE), null, DARK));
  P.glass.add(cab.skin((z) => (z < -6.5 ? BLACK : null), null, null, -0.035));
  for (const [k, w] of [[1, 0.08], [2, 0.14]] as const) {
    const path = Array.from({ length: 9 }, (_, i) => { const z = lerp(-10.4, -6.4, i / 8), c = cab.corner(k, z); return v3(c[0] - 0.035, c[1] - 0.045, z); });
    y.both('paint', beam(path, path.map(() => (k === 1 ? v3(0.62, 0.8, 0) : v3(0.95, 0.3, 0))), w, 0.06, GRAPHITE));
  }
  for (const [z, w] of [[-7.2, 0.08], [-6.5, 0.16]] as const) {
    const keep = cab.ring(z, 0).slice(0, 14), path = [...keep.slice(1).reverse().map((p) => v3(-p.x, p.y, p.z)), ...keep];
    y.paint(beam(path, path.map((p) => v3(p.x * 1.1, p.y - 0.2, 0).normalize()), w, 0.08, GRAPHITE));
  }
  y.paint(cbox(1.9, 0.1, 0.3, 0.03, GRAPHITE).at(0, 0.06, -10.5, -0.3));

  // Engines: a pod either side and a pair in the tail between them.
  const nac = pod.skin((z, seg, side) => (z < -2.4 ? GRAPHITE : z < -2.1 ? BRASS : z > 8.4 ? DARK : z > 6.6 ? SHADE : seg === 0 ? (z > -0.4 ? GRAPHITE : OX) : seg === 4 ? GRAPHITE : seg === 2 && side < 0 ? DARK : seg === 3 ? BONE : OX), null, DARK);
  nac.add(intake(pod.ring(-3.6), NX, NY, -3.6, 1.4));
  y.both('paint', nac);
  y.both('mech', fanFace().at(0, 0, 2.75).scale(1.4).at(NX, NY, -3.6));
  y.engine(NX, NY, 9.6, 1.46);
  y.engine(1.3, -0.3, 11.6, 1.0);
  y.drive(0, 0.62, 11.2, 0.5);
  for (const [k, z0, z1] of [[1, -0.1, 3.0], [1, 3.4, 6.4], [3, -0.2, 6.2]] as const) y.both('paint', plate(pod, k, z0, z1, 0.08, 0.92, 0.05, k === 1 ? tint(OX, 0.85) : tint(BONE, 0.9)));
  y.both('mech', cbox(1.15, 0.06, 3.6, 0.02, DARK).at(NX, NY + 1.33, 3.0));
  for (let i = 0; i < 16; i++) y.both('mech', cbox(0.96, 0.03, 0.18, 0.008, i % 5 === 4 ? BRONZE : STEEL).at(NX, NY + 1.4, 1.35 + i * 0.22, -0.42));

  // Bow chines running back into the wing, then the drooping outer panels.
  const edge = (s: number, c: number) => (c < 0.05 ? BRASS : s > 9 ? GRAPHITE : c > 0.72 ? SHADE : OX);
  y.both('paint', wing([{ at: v3(1.3, -0.46, 0), z0: -11.6, z1: 0, t: 0.16 }, { at: v3(2.9, -0.42, 0), z0: -7.2, z1: 0, t: 0.15 }, { at: v3(3.9, -0.36, 0), z0: -3.6, z1: 0, t: 0.13 }], (_, c) => (c < 0.05 ? BRASS : GRAPHITE), GRAPHITE));
  y.both('paint', wing(along({ at: v3(2.6, -0.3, 0), z0: -1.6, z1: 9.4, t: 0.5 }, { at: v3(3.8, -0.24, 0), z0: -1.2, z1: 9.0, t: 0.44 }, [0, 0.5, 1]), (_, c) => (c < 0.1 ? GRAPHITE : SHADE), DARK));
  y.both('paint', wing(along(...outer, [0, 0.1, 0.3, 0.5, 0.64, 0.69, 0.74, 1]), (s, c) => (s === 4 || s === 6 ? (s === 6 ? GRAPHITE : BONE) : edge(s, c)), GRAPHITE));
  y.both('paint', wing(along({ at: v3(11.6, -2.2, 0), z0: 8.2, z1: 11.4, t: 0.09 }, { at: v3(12.5, -0.3, 0), z0: 10.6, z1: 12.3, t: 0.035 }, [0, 0.7, 0.8, 1]), (s, c) => (s === 1 ? BRASS : c < 0.05 ? GRAPHITE : OX), GRAPHITE));
  y.paint(wing(along(...tail, [0, 0.15, 0.45, 0.66, 0.7, 0.76, 1]), (s, c) => (s === 3 || s === 5 ? (s === 5 ? GRAPHITE : BRASS) : s === 4 ? GRAPHITE : c < 0.05 ? GRAPHITE : c > 0.72 ? SHADE : OX), GRAPHITE));
  y.both('paint', wing(along({ at: v3(4.9, -1.35, 0), z0: 5.0, z1: 8.8, t: 0.1 }, { at: v3(5.5, -2.7, 0), z0: 7.6, z1: 9.4, t: 0.04 }, [0, 0.5, 1]), (_, c) => (c < 0.05 ? BRASS : GRAPHITE), GRAPHITE));

  // Skin: a few plates, conduits in the shoulder, and things that look as if they were added at night.
  for (const [z0, z1, t0, t1] of [[-6.2, -3.6, 0.35, 0.92], [-3.3, -0.4, 0.42, 0.92], [0, 3.2, 0.42, 0.92], [3.7, 7.8, 0.4, 0.92]] as const) y.both('paint', plate(body, 1, z0, z1, t0, t1, 0.05, tint(OX, rng.range(0.8, 1.15))));
  for (const [z0, z1] of [[-9.2, -6.6], [-6.2, -1.8], [-1.4, 3.2], [3.6, 8]] as const) y.both('paint', plate(body, 3, z0, z1, 0.08, 0.7, 0.05, tint(BONE, rng.range(0.85, 1.05))));
  for (const [r, off, c] of [[0.07, 0, STEEL], [0.045, 0.15, BRONZE], [0.04, 0.26, DARK]] as const)
    y.both('mech', pipe([-5, -2, 1, 4, 7.5].map((z) => v3(cab.corner(2, z)[0] + 0.06 + off, body.corner(1, z)[1] + 0.06 - off * 0.25, z)), r, c));
  clutter(y, body, 2, -4.5, 10, 0.1, 0.9, 34, 0.42, rng);
  clutter(y, body, 0, 5, 10.5, 0.55, 0.95, 10, 0.4, rng);
  clutter(y, body, 4, -5, 9, 0.35, 0.9, 16, 0.6, rng);
  y.mech(lathe([[0.62, 0], [0.6, 0.09], [0.52, 0.12], [0.44, 0.1], [0.42, 0.03], [0, 0.05]], 32, (i) => (i < 3 ? STEEL : BLACK), undefined, 0.3).at(0, 2.0, -4.6, -1.5708));
  y.mech(dish(0.55, 0.45, 2.6).at(0.5, 1.5, 4.7));
  y.mech(rod(v3(-0.4, 1.7, 3.6), v3(-0.4, 3.3, 4.6), 0.02, STEEL, 6, 0.008));
  y.mech(rod(v3(-0.55, 1.7, 3.8), v3(-0.55, 2.6, 4.4), 0.016, STEEL, 6, 0.006));
  y.mech(cbox(1.3, 0.24, 5.5, 0.08, DARK).at(0, -1.7, 2.4));
  for (let i = 0; i < 7; i++) y.mech(cbox(1.0, 0.06, 0.4, 0.02, i % 2 ? STEEL : GRAPHITE).at(0, -1.83, 0.2 + i * 0.75));
  for (const s of [-1, 1]) y.mech(cbox(0.5, 0.12, 0.03, 0.01, BLACK, [9, 8.2, 7, 3]).at(s * 0.45, -0.86, -13.0, 0.3));
  y.rcs([[1.75, 0.12, -9.2, -0.5], [6.15, 0.75, 7.4, 0.2]], 1.4);

  // One gun under the chin, two in the roots of the chines, a twin turret on the spine.
  y.paint(cbox(0.7, 0.5, 2.8, 0.16, GRAPHITE).at(0, -1.2, -9.9, -0.08));
  y.gun(0, -1.28, -10.6, 3.4, 0.14);
  y.both('paint', cbox(0.6, 0.55, 3.0, 0.16, GRAPHITE).at(2.75, -0.5, -5.9));
  y.gun(2.75, -0.5, -7.1, 3.0, 0.12);
  y.mech(stick(cbox(0.4, 0.05, 1.4, 0.015, STEEL), body, 1, -4.8, 0.7, 0.05));
  y.mount(0, 1.93, -1.6, 0.92, v3(0, 1, 0.03), v3(0, 0, -1));

  const tub = cockpitTub();
  for (const s of [tub.mech, tub.screen]) {
    for (let i = 0; i < s.p.length; i += 3) s.p[i]! *= 1.2;
    s.at(0, 0.32, -3.6);
  }
  P.mech.add(tub.mech);
  P.screen.add(tub.screen);

  for (const s of [-1, 1]) {
    lay(P.decal, body, 3, s, -5.9, -2.1, 0.16, 0.62, MARK.name, INK, 0.065);
    lay(P.decal, cab, 1, s, -4.4, -2.0, 0.42, 0.8, MARK.number, BONE, 0.01);
    lay(P.decal, cab, 1, s, -5.8, -4.7, 0.25, 0.4, MARK.rescue, BONE, 0.01);
  }
  layFin(P.decal, tail, 0.2, 0.52, 0.22, 0.62, MARK.spiral, BONE, 0.012, [1]);
  layWing(P.decal, outer, 0.08, 0.5, 0.3, 0.62, MARK.number, BONE);

  y.lamp(11.7, -2.1, 8.4, 'side', 1.3);
  y.lamp(0, 6.2, 12.6, 'strobe', 2);
  y.lamp(0, -1.9, 5.6, 'beacon', 1.6);
  y.legs([v3(0, -0.9, -8.6)], lightLeg(FEET - 0.9, 1.25, false), [0.45, 2.8, -1.4]);
  y.legs([v3(NX, -0.8, 1.6), v3(-NX, -0.8, 1.6)], lightLeg(FEET - 0.8, 1.45), [0.55, 3.0, NY - 1.34]);
  const foot = y.gangway(1.5, -1.68, -3.4, 1.5, FEET - 1.68);

  return {
    id: 'corsair', parts: P, tile: [6, 2.6], number: 'M31-66', name: 'CORSAIR', clearance: FEET, eye: v3(0, 1.27, -7.7), ramp: foot, lamp: v3(0, -0.9, -13),
    chase: { dist: 32, height: 8 }, k: 1.5, movers: y.movers, nozzles: y.nozzles, pulse: y.pulse, nav: y.nav, rcs: [[1.75, 0.12, -9.2, -0.5], [6.15, 0.75, 7.4, 0.2]],
    heat: { across: 1.5, along: 1.6, z: -15 }, guns: y.guns, turret: gunhouse(OX, BRASS, 2, 2.2), mounts: y.mounts,
    wounds: [v3(4.6, 1.1, 4), v3(-1.0, 1.6, 3), v3(-5.0, 0.8, 7.5), v3(1.4, 0.6, -4), v3(-7.5, -0.6, 6)],
  };
}

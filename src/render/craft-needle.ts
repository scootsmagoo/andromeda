import { lerp, smoothstep } from '../core/math';
import { BLACK, DARK, GRAPHITE, Loft, MARK, type Rgb, SHADE, STEEL, Soup, type Span, WHITE, along, beam, cbox, fanFace, intake, lathe, lay, layFin, layWing, rod, v3, wing, n6 } from './craft-kit';
import { Yard, cockpitTub, lightLeg, sec, stick } from './craft-parts';
import type { Design } from './craft-rig';

/** Needle: 13 m of nose, one big engine and four guns, two of them out at the tips of wings that lean forward. */

const FEET = 2.05;
const RED: Rgb = [0.52, 0.05, 0.028], INK: Rgb = [0.05, 0.05, 0.056], PALE: Rgb = [0.62, 0.6, 0.56];
const body = new Loft([
  sec(-7.3, -0.14, 0.03, 0.07, -0.18, -0.22, 0.03, -0.25), sec(-6.5, 0.0, 0.13, 0.23, -0.1, -0.23, 0.13, -0.33), sec(-4.8, 0.2, 0.3, 0.48, -0.02, -0.3, 0.3, -0.53),
  sec(-2.6, 0.4, 0.46, 0.76, 0.1, -0.32, 0.46, -0.7), sec(0, 0.5, 0.56, 0.98, 0.16, -0.32, 0.56, -0.78), sec(2.6, 0.52, 0.6, 1.02, 0.16, -0.34, 0.6, -0.78),
  sec(4.6, 0.46, 0.6, 0.94, 0.16, -0.32, 0.56, -0.72), sec(5.3, 0.38, 0.52, 0.84, 0.12, -0.3, 0.5, -0.62),
], { bevel: 0.09, grooves: [-5.2, -3.4, 0.9, 3.5], breaks: [-6.3, -5.95, 4.7], centre: [0, 0], step: 0.4 });
const canopy = new Loft([
  { z: -3.15, c: [[0, 0.32], [0.26, 0.31], [0.4, 0.24], [0.4, 0.05]] }, { z: -2.4, c: [[0, 0.8], [0.27, 0.74], [0.56, 0.36], [0.56, 0.1]] }, { z: -1.5, c: [[0, 1.17], [0.3, 1.08], [0.63, 0.44], [0.63, 0.1]] },
  { z: -0.5, c: [[0, 1.24], [0.31, 1.15], [0.66, 0.48], [0.66, 0.1]] }, { z: 0.7, c: [[0, 1.12], [0.29, 1.04], [0.62, 0.48], [0.62, 0.1]] }, { z: 2.8, c: [[0, 0.86], [0.22, 0.8], [0.46, 0.46], [0.46, 0.1]] }, { z: 4.8, c: [[0, 0.5], [0.14, 0.48], [0.26, 0.4], [0.26, 0.1]] },
], { bevel: 0.1, breaks: [-0.35, 0.1], grooves: [1.6], step: 0.25, uv0: [2.3, 3.1], centre: [0, 0] });
const duct = new Loft([
  { z: -1.5, c: n6(0.33, 0.36) }, { z: -1.1, c: n6(0.39, 0.42) }, { z: 0.8, c: n6(0.42, 0.44) }, { z: 2.8, c: n6(0.38, 0.4) }, { z: 3.9, c: n6(0.32, 0.33) },
], { bevel: 0.09, grooves: [0.2, 2.9], breaks: [-1.0, -0.85], uv0: [4.4, 1.2], centre: [1.16, -0.08], rake: (z, y) => -y * 0.7 * (1 - smoothstep(-1.5, -0.5, z)), step: 0.3 });
const TIP = v3(4.35, -0.62, 0);
const blade: readonly [Span, Span] = [{ at: v3(1.2, -0.02, 0), z0: 0.5, z1: 4.0, t: 0.15 }, { at: TIP, z0: -1.5, z1: 0.15, t: 0.06 }];
const fin: readonly [Span, Span] = [{ at: v3(0.62, 0.4, 0), z0: 3.0, z1: 5.3, t: 0.09 }, { at: v3(1.55, 2.1, 0), z0: 5.1, z1: 6.35, t: 0.035 }];

export function needle(): Design {
  const y = new Yard(), { parts: P } = y;
  y.paint(body.skin((z, seg) => {
    if (z < -5.95) return z < -6.3 ? BLACK : RED;
    if (z > 4.7) return DARK;
    if (seg === 0) return z < -3.2 ? GRAPHITE : z > -3.2 && z < -0.35 ? null : RED;
    return seg === 2 || seg === 4 ? GRAPHITE : seg === 3 ? SHADE : WHITE;
  }, BLACK, BLACK));
  y.paint(canopy.skin((z, seg) => (z < -0.35 ? null : seg === 0 ? RED : z < 0.1 ? GRAPHITE : WHITE), null, DARK));
  P.glass.add(canopy.skin((z) => (z < -0.35 ? BLACK : null), null, null, -0.025));
  for (const [k, w] of [[1, 0.045], [2, 0.08]] as const) {
    const path = Array.from({ length: 9 }, (_, i) => { const z = lerp(-3.05, -0.3, i / 8), c = canopy.corner(k, z); return v3(c[0] - 0.02, c[1] - 0.03, z); });
    y.both('paint', beam(path, path.map(() => (k === 1 ? v3(0.6, 0.8, 0) : v3(0.95, 0.3, 0))), w, 0.04, GRAPHITE));
  }
  for (const [z, w] of [[-0.85, 0.05], [-0.36, 0.11]] as const) {
    const keep = canopy.ring(z, 0).slice(0, 14), path = [...keep.slice(1).reverse().map((p) => v3(-p.x, p.y, p.z)), ...keep];
    y.paint(beam(path, path.map((p) => v3(p.x * 1.1, p.y - 0.1, 0).normalize()), w, 0.055, GRAPHITE));
  }

  // Shoulder intakes, faired back into two small engines.
  const pod = duct.skin((z, seg, side) => (z < -1.0 ? GRAPHITE : z < -0.85 ? RED : seg === 0 ? GRAPHITE : seg === 2 && side < 0 ? DARK : seg === 4 ? GRAPHITE : z > 2.9 ? SHADE : WHITE), null, DARK);
  pod.add(intake(duct.ring(-1.5), 1.16, -0.08, -1.5, 0.45));
  y.both('paint', pod);
  y.both('mech', fanFace().at(0, 0, 2.75).scale(0.42).at(1.16, -0.08, -1.5));
  y.engine(1.16, -0.08, 3.9, 0.36);
  y.engine(0, -0.1, 5.3, 0.94);
  y.drive(0, 0.62, 4.75, 0.3);

  // Forward-swept wings with a gun pod on each tip, canards, and four fins.
  y.both('paint', wing(along(...blade, [0, 0.12, 0.35, 0.6, 0.72, 0.77, 1]), (s, c) => (s === 4 ? RED : c < 0.05 ? GRAPHITE : s > 4 ? GRAPHITE : c > 0.72 ? SHADE : WHITE), GRAPHITE));
  y.both('paint', lathe([[0, -2.35], [0.1, -2.3], [0.17, -1.9], [0.2, -1.2], [0.2, 0.4], [0.15, 0.9], [0.05, 1.25], [0, 1.27]], 16, (i) => (i < 2 ? GRAPHITE : i === 2 ? RED : i > 3 ? SHADE : WHITE), undefined, 0.25).at(TIP.x, TIP.y, 0));
  y.gun(TIP.x, TIP.y, -2.0, 2.5, 0.075);
  y.both('mech', cbox(0.12, 0.09, 1.1, 0.03, GRAPHITE).at(TIP.x, TIP.y + 0.2, -0.5));
  y.both('paint', cbox(0.3, 0.32, 1.9, 0.09, SHADE).at(0.5, -0.62, -3.0, -0.07));
  y.gun(0.56, -0.62, -3.6, 2.5, 0.075);
  y.both('paint', wing(along({ at: v3(0.45, 0.02, 0), z0: -5.0, z1: -3.9, t: 0.05 }, { at: v3(1.55, 0.12, 0), z0: -4.1, z1: -3.55, t: 0.018 }, [0, 0.75, 0.85, 1]), (s, c) => (s === 1 ? RED : c < 0.05 || s > 1 ? GRAPHITE : WHITE), GRAPHITE));
  y.both('paint', wing(along(...fin, [0, 0.3, 0.7, 0.78, 1]), (s, c) => (s >= 2 ? (s === 2 ? WHITE : RED) : c < 0.05 ? GRAPHITE : c > 0.72 ? SHADE : WHITE), RED));
  y.both('paint', wing(along({ at: v3(0.62, -0.6, 0), z0: 3.2, z1: 5.0, t: 0.07 }, { at: v3(1.15, -1.4, 0), z0: 4.7, z1: 5.6, t: 0.03 }, [0, 0.5, 1]), (_, c) => (c < 0.05 ? GRAPHITE : SHADE), GRAPHITE));

  // Radiators over the engine, belly keel, probes and small fittings.
  for (let i = 0; i < 9; i++) y.both('mech', stick(cbox(0.42, 0.03, 0.1, 0.008, STEEL).at(0, 0.02, 0, -0.4), body, 1, 1.4 + i * 0.15, 0.45));
  y.mech(cbox(0.5, 0.14, 2.2, 0.05, DARK).at(0, -0.8, 1.0));
  for (let i = 0; i < 4; i++) y.mech(cbox(0.38, 0.04, 0.22, 0.012, i % 2 ? STEEL : GRAPHITE).at(0, -0.88, 0.3 + i * 0.4));
  for (const z of [-0.9, 0.3, 2.2]) y.both('mech', stick(cbox(0.2, 0.05, 0.34, 0.015, z > 2 ? SHADE : DARK), body, 3, z, 0.5));
  y.mech(rod(v3(0.05, -0.18, -7.2), v3(0.05, -0.18, -8.1), 0.012, STEEL, 6, 0.005));
  y.mech(rod(v3(0, 0.95, 2.5), v3(0, 1.65, 3.0), 0.012, STEEL, 6, 0.005));
  for (const s of [-1, 1]) y.mech(cbox(0.14, 0.07, 0.02, 0.006, BLACK, [9, 8.2, 7, 3]).at(s * 0.13, -0.38, -5.95));
  y.rcs([[0.4, -0.14, -5.3, -0.4], [1.0, 0.36, 4.2, 0.4]], 0.7);

  const tub = cockpitTub(), slim = (s: Soup) => { for (let i = 0; i < s.p.length; i += 3) { const up = s.p[i + 1]! > 0.6; s.p[i]! *= up ? 0.4 : 0.62; s.p[i + 1] = Math.min(s.p[i + 1]!, 1.2); } return s.at(0, -0.05, 3.0); };
  P.mech.add(slim(tub.mech));
  P.screen.add(slim(tub.screen));

  for (const s of [-1, 1]) {
    lay(P.decal, body, 1, s, -2.7, -1.1, 0.35, 0.85, MARK.tick, INK);
    lay(P.decal, body, 3, s, -2.4, -0.2, 0.25, 0.75, MARK.name, PALE);
    lay(P.decal, canopy, 1, s, 0.5, 1.5, 0.45, 0.85, MARK.number, INK);
  }
  layFin(P.decal, fin, 0.2, 0.62, 0.2, 0.66, MARK.spiral, GRAPHITE);
  layWing(P.decal, blade, 0.16, 0.62, 0.36, 0.62, MARK.number, INK);

  y.lamp(TIP.x + 0.21, TIP.y, 0.3, 'side', 0.8);
  y.lamp(1.57, 2.13, 6.2, 'strobe', 1.2);
  y.lamp(0, 1.2, 0.9, 'beacon', 0.9);
  y.legs([v3(0, -0.35, -3.9)], lightLeg(FEET - 0.35, 0.62, false), [0.22, 1.4, -0.6]);
  y.legs([v3(1.0, -0.4, 1.7), v3(-1.0, -0.4, 1.7)], lightLeg(FEET - 0.4, 0.72), [0.26, 1.6, -0.62]);
  // A ladder that hooks over the sill and rolls away under the wing root.
  const ladder = new Soup(), L = 2.35;
  for (const z of [-0.2, 0.2]) ladder.add(rod(v3(0, 0, z), v3(-L, 0, z), 0.025, STEEL, 8));
  for (let i = 0; i < 7; i++) ladder.add(rod(v3(-0.25 - i * 0.31, 0, -0.2), v3(-0.25 - i * 0.31, 0, 0.2), 0.02, i === 6 ? RED : DARK, 8));
  y.movers.push({ soup: ladder, skin: 'mech', at: v3(-0.72, 0.18, -1.5), axis: 'z', shut: 2.2, open: 1.22, part: 'hatch', hide: true });

  return {
    id: 'needle', parts: P, tile: [4, 2], number: 'M31-13', name: 'NEEDLE', clearance: FEET, eye: v3(0, 0.9, -1.1), ramp: v3(-1.9, -FEET, -1.5), lamp: v3(0, -0.6, -6.6),
    chase: { dist: 18, height: 4.4 }, k: 0.8, movers: y.movers, nozzles: y.nozzles, pulse: y.pulse, nav: y.nav, rcs: [[0.4, -0.14, -5.3, -0.4], [1.0, 0.36, 4.2, 0.4]],
    heat: { across: 0.68, along: 0.78, z: -8.0 }, guns: y.guns, mounts: y.mounts, wounds: [v3(0.5, 0.6, 3.2), v3(-1.2, 0.3, 1.6), v3(1.1, -0.2, 3.4), v3(-0.4, 0.6, 0.6)],
  };
}

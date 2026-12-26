import { lerp, smoothstep } from '../core/math';
import { Rng } from '../core/rng';
import {
  BLACK, BRONZE, CH, DARK, GOLD, GRAPHITE, Loft, MARK, NO_GLOW, SHADE, STEEL, Soup, WHITE, along, ball, beam, buildLeg, cbox, engineBell, fanFace, intake, lathe, lay, layFin, n6, pipe, pulseDrive, rcsBlock, rod, v3, wing,
  type Glow, type P2, type Parts, type Rgb, type Span, type V,
} from './craft-kit';
import { cannon, cockpitTub } from './craft-parts';
import { type Design, type Lamp, type Mover, Rig, type Stage } from './craft-rig';
import type { World } from './world';

/** The ship you start with: a 17 m twin-nacelle explorer. Nose toward -Z, up +Y, metres. */

// ---------------------------------------------------------------- the design

const NAC: P2 = [3.3, -0.05];
const DOOR_Z = -3.35;
const FEET = 2.65;
/** Hinge of each leg, and its length. */
const LEGS = [{ x: 0, y: -0.78, z: -5.3 }, { x: NAC[0], y: -0.46, z: 2.5 }, { x: -NAC[0], y: -0.46, z: 2.5 }] as const;

const hull = new Loft([
  { z: -8.75, c: [[0, -0.4], [0.2, -0.4], [0.36, -0.47], [0.36, -0.57], [0.2, -0.66], [0, -0.66]] },
  { z: -8.45, c: [[0, -0.24], [0.42, -0.24], [0.7, -0.38], [0.7, -0.62], [0.44, -0.8], [0, -0.8]] },
  { z: -7.4, c: [[0, 0], [0.66, 0], [1.08, -0.2], [1.08, -0.66], [0.72, -1.04], [0, -1.04]] },
  { z: -5.9, c: [[0, 0.27], [0.94, 0.27], [1.42, -0.02], [1.42, -0.66], [0.95, -1.24], [0, -1.24]] },
  { z: -3.6, c: [[0, 0.42], [1.12, 0.42], [1.66, 0.08], [1.66, -0.62], [1.1, -1.28], [0, -1.28]] },
  { z: 0.5, c: [[0, 0.46], [1.14, 0.46], [1.7, 0.1], [1.7, -0.6], [1.12, -1.28], [0, -1.28]] },
  { z: 4, c: [[0, 0.44], [1.02, 0.44], [1.5, 0.08], [1.5, -0.5], [0.95, -1.12], [0, -1.12]] },
  { z: 6.3, c: [[0, 0.4], [0.72, 0.4], [1.02, 0.08], [1.02, -0.42], [0.66, -0.82], [0, -0.82]] },
], { bevel: 0.13, grooves: [-7.42, -2.3, 1.7, 4.7], breaks: [-7.2, -7.1, -6.02, -3.1, 5.4], centre: [0, 0] });

const cab = new Loft([
  { z: -6.6, c: [[0, 0.26], [0.7, 0.24], [0.92, 0.1], [0.92, -0.1]] },
  { z: -5.7, c: [[0, 0.86], [0.72, 0.8], [1.02, 0.2], [1.02, -0.1]] },
  { z: -4.7, c: [[0, 1.42], [0.72, 1.34], [1.08, 0.3], [1.08, 0]] },
  { z: -3.3, c: [[0, 1.64], [0.72, 1.56], [1.12, 0.36], [1.12, 0.1]] },
  { z: -0.8, c: [[0, 1.64], [0.68, 1.57], [1.1, 0.4], [1.1, 0.1]] },
  { z: 2.2, c: [[0, 1.4], [0.58, 1.34], [0.98, 0.4], [0.98, 0.1]] },
  { z: 4.8, c: [[0, 0.92], [0.44, 0.88], [0.74, 0.36], [0.74, 0.1]] },
  { z: 6, c: [[0, 0.5], [0.34, 0.48], [0.5, 0.3], [0.5, 0.1]] },
], { bevel: 0.14, grooves: [-0.35, 2.7], breaks: [-6.2, -4.7, -3.24, -2.7, 0.15], step: 0.32, uv0: [2.3, 3.1], centre: [0, 0] });

/** Airlock cheeks: a second skin that swells out of the shoulders behind the cabin and fades away again. */
const cheek = new Loft([
  { z: -5.3, c: [[0, 0.3], [0.98, 0.3], [1.36, 0.02], [1.36, -0.7], [0.96, -1.14], [0, -1.14]] },
  { z: -4.05, c: [[0, 0.66], [1.02, 0.66], [1.8, 0.5], [1.94, -1.0], [1.5, -1.24], [0, -1.24]] },
  { z: -2.65, c: [[0, 0.72], [1.02, 0.72], [1.8, 0.54], [1.94, -1.0], [1.5, -1.24], [0, -1.24]] },
  { z: -0.9, c: [[0, 0.4], [1.06, 0.4], [1.6, 0.05], [1.6, -0.6], [1.06, -1.2], [0, -1.2]] },
], { bevel: 0.12, step: 0.3, breaks: [-4.02, -2.68], grooves: [-4.12, -2.55], uv0: [1.2, 2.2], centre: [0, 0] });

const nacelle = new Loft([
  { z: -2.75, c: n6(0.8, 0.76) },
  { z: -2.2, c: n6(0.93, 0.88) },
  { z: -0.6, c: n6(1, 0.95) },
  { z: 4.9, c: n6(1, 0.95) },
  { z: 6.2, c: n6(0.93, 0.9, 0.5, 0.46) },
  { z: 6.95, c: n6(0.8, 0.8, 0.45, 0.45) },
], { bevel: 0.16, grooves: [-0.7, 4.95], breaks: [-1.95, -1.78, 1.6, 6.1], uv0: [5.1, 0.6], centre: NAC, rake: (z, y) => -y * 0.62 * (1 - smoothstep(-2.75, -0.9, z)) });

const FIN: [Span, Span] = [{ at: v3(3.72, 0.55, 0), z0: 3.5, z1: 6.35, t: 0.13 }, { at: v3(4.55, 2.55, 0), z0: 5.55, z1: 7.15, t: 0.045 }];
function buildBody(): Parts {
  const P: Parts = { paint: new Soup(), mech: new Soup(), glass: new Soup(), decal: new Soup(), screen: new Soup() };
  const { paint, mech, glass } = P;
  const both = (b: Soup, s: Soup) => {
    b.add(s);
    b.add(s.mirror());
  };
  const rng = new Rng(77);

  // Fuselage: pale upper works, a dark waistline, dark belly, black radome.
  paint.add(hull.skin((z, seg) => {
    if (seg === 0 && z > -6.05 && z < -3.2) return null;
    if (z < -7.42) return GRAPHITE;
    if (z < -7.2 && seg < 4) return GOLD;
    if (z > 5.4) return DARK;
    if (seg === 2) return GRAPHITE;
    if (seg === 4) return GRAPHITE;
    if (seg === 3) return z > -3.1 && z < 1.7 ? SHADE : WHITE;
    return WHITE;
  }, GRAPHITE, BLACK));

  // Cabin: glass ahead, solid spine behind, one shape.
  paint.add(cab.skin((z, seg) => {
    if (z < -3.24) return null;
    if (seg === 0) return z > -2.7 && z < 2.7 ? GRAPHITE : z >= 2.7 ? SHADE : WHITE;
    return WHITE;
  }, null, DARK));
  glass.add(cab.skin((z) => (z < -3.24 && z > -6.6 ? BLACK : null), null, null, -0.035));
  const rail = (k: number, w: number, z0: number, z1: number) => {
    const path: V[] = [], out: V[] = [], m = 9;
    for (let i = 0; i <= m; i++) {
      const z = lerp(z0, z1, i / m), c = cab.corner(k, z);
      path.push(v3(c[0] - 0.035, c[1] - 0.045, z));
      out.push(v3(k === 1 ? 0.62 : 0.95, k === 1 ? 0.8 : 0.3, 0).normalize());
    }
    both(paint, beam(path, out, w, 0.05, GRAPHITE));
  };
  rail(1, 0.06, -6.5, -3.2);
  rail(2, 0.11, -6.5, -3.2);
  for (const [z, w] of [[-4.62, 0.07], [-3.26, 0.13]] as const) {
    const keep = cab.ring(z, -0.01).slice(0, 14);
    const path = [...keep.slice(1).reverse().map((p) => v3(-p.x, p.y, p.z)), ...keep];
    paint.add(beam(path, path.map((p) => v3(p.x * 1.1, p.y - 0.2, 0).normalize()), w, 0.07, GRAPHITE));
  }
  // Windscreen base fairing.
  paint.add(cbox(1.75, 0.09, 0.2, 0.03, GRAPHITE).at(0, 0.215, -6.52, -0.22));

  // Nacelles.
  const nac = nacelle.skin((z, seg, side) => {
    if (z < -1.95) return GRAPHITE;
    if (z < -1.78) return GOLD;
    if (z > 6.1) return DARK;
    if (z > 4.95) return SHADE;
    if (seg === 0 && z > -0.7 && z < 4.9) return GRAPHITE;
    if (seg === 4) return GRAPHITE;
    if (seg === 2 && side < 0) return DARK;
    return WHITE;
  }, null, DARK);
  const cx = NAC[0], cy = NAC[1], fan = fanFace();
  nac.add(intake(nacelle.ring(-2.75), cx, cy, -2.75));
  fan.at(cx, cy, 0);
  both(mech, fan);
  both(paint, nac);

  // Radiator louvres along the nacelle crown, in a raised frame.
  const top = cy + 0.95;
  const rad = new Soup().add(cbox(0.86, 0.05, 3.1, 0.02, DARK).at(cx, top + 0.012, 2.15));
  for (let i = 0; i < 17; i++) rad.add(cbox(0.7, 0.022, 0.15, 0.006, i % 6 === 5 ? BRONZE : STEEL).at(cx, top + 0.06, 0.77 + i * 0.17, -0.42));
  for (const s of [-1, 1]) rad.add(cbox(0.05, 0.1, 3.16, 0.018, GRAPHITE).at(cx + s * 0.4, top + 0.045, 2.15));
  for (const z of [0.56, 3.74]) rad.add(cbox(0.84, 0.1, 0.06, 0.018, GRAPHITE).at(cx, top + 0.045, z));
  both(mech, rad);

  // Engine bells.
  both(mech, engineBell().at(cx, cy, 0));

  // Long-range drive in the tail.
  mech.add(pulseDrive().at(0, -0.21, 0.06));

  // Structure between hull and nacelles, then the outer wings.
  const stub = along({ at: v3(1.3, -0.12, 0), z0: -1.5, z1: 5.1, t: 0.4 }, { at: v3(2.6, -0.08, 0), z0: -1.0, z1: 5.1, t: 0.34 }, [0, 0.35, 0.7, 1]);
  both(paint, wing(stub, (_, c) => (c < 0.16 ? GRAPHITE : SHADE), DARK));
  const outer = along({ at: v3(4.05, -0.06, 0), z0: 0.1, z1: 5.5, t: 0.24 }, { at: v3(7.25, -0.6, 0), z0: 3.75, z1: 6.55, t: 0.075 }, [0, 0.1, 0.3, 0.5, 0.7, 0.735, 0.775, 1]);
  both(paint, wing(outer, (s, c) => (s === 5 ? GOLD : c < 0.05 ? GRAPHITE : s > 5 ? GRAPHITE : c > 0.72 ? SHADE : WHITE), GRAPHITE));
  // Wingtip sensor rails.
  both(mech, new Soup()
    .add(lathe([[0, 2.55], [0.012, 2.56], [0.018, 3.2], [0.06, 3.32], [0.085, 3.6], [0.085, 6.3], [0.06, 6.62], [0, 6.66]], 14, (i) => (i > 3 && i < 5 ? DARK : STEEL), undefined, 0.2))
    .add(cbox(0.05, 0.2, 0.9, 0.02, GRAPHITE).at(0, 0.02, 5.4))
    .at(7.29, -0.605, 0));
  // Flap actuator fairings under the wing.
  for (const t of [0.28, 0.56]) {
    const x = lerp(4.05, 7.25, t), y = lerp(-0.06, -0.6, t) - lerp(0.24, 0.075, t) * 0.8, z = lerp(5.5, 6.55, t);
    both(paint, lathe([[0, -1.2], [0.05, -1.1], [0.085, -0.6], [0.07, 0], [0, 0.22]], 10, SHADE).at(x, y, z - 0.1));
  }
  // Canted tail fins.
  const fin = along(...FIN, [0, 0.2, 0.45, 0.72, 0.8, 0.86, 1]);
  both(paint, wing(fin, (s, c) => (s === 4 ? GOLD : s > 4 ? GRAPHITE : c < 0.05 ? GRAPHITE : c > 0.72 ? SHADE : WHITE), GRAPHITE));
  both(mech, cbox(0.3, 0.18, 2.7, 0.07, GRAPHITE).at(3.74, 0.66, 5.0, 0.03, 0, -0.35));
  // Ventral strakes.
  const strake = along({ at: v3(3.85, -0.75, 0), z0: 4.2, z1: 6.3, t: 0.07 }, { at: v3(4.25, -1.5, 0), z0: 5.4, z1: 6.55, t: 0.03 }, [0, 0.5, 1]);
  both(paint, wing(strake, (_, c) => (c < 0.05 ? GRAPHITE : SHADE), GRAPHITE));

  // Airlock cheeks either side, behind the cabin.
  paint.add(cheek.skin((z, seg) => (seg === 0 || seg === 4 ? null : seg === 3 ? GRAPHITE : z > -4.02 && z < -2.68 ? SHADE : WHITE), null, null));
  // Starboard: sealed hatch, handles, bottles. The flank leans in a little, and so do the doors.
  const lean = 0.0915, dy = -0.25, dh = 1.36;
  const door = (sx: number, sy: number, sz: number, c: number, col: Rgb, out: number, y: number, z: number, glow?: Glow) => cbox(sx, sy, sz, c, col, glow).at(out, y, z).at(1.873, dy, DOOR_Z, 0, 0, lean);
  const flank = new Soup();
  for (const z of [-0.5, 0.5]) flank.add(door(0.06, dh + 0.1, 0.07, 0.02, GRAPHITE, 0.005, 0, z));
  for (const y of [-1, 1]) flank.add(door(0.06, 0.07, 1.06, 0.02, GRAPHITE, 0.005, (y * (dh + 0.06)) / 2, 0));
  both(mech, flank);
  mech.add(door(0.03, dh, 0.92, 0.012, SHADE, 0.004, 0, 0));
  mech.add(door(0.05, 0.3, 0.28, 0.02, BLACK, 0.006, 0.4, 0));
  for (const z of [-0.32, 0.32]) mech.add(rod(v3(0.06, -0.45, z), v3(0.06, 0.12, z), 0.017, GOLD).at(1.873, dy, DOOR_Z, 0, 0, lean));
  // Port: the open doorway, lit inside, that the stair folds into.
  const open = new Soup().add(door(0.02, dh, 0.92, 0.008, BLACK, 0.004, 0, 0));
  open.add(door(0.015, 0.05, 0.6, 0.004, BLACK, 0.016, dh / 2 - 0.09, 0, [5, 3.9, 2.7, CH.gear]));
  for (const z of [-0.41, 0.41]) open.add(door(0.012, dh - 0.3, 0.03, 0.004, BLACK, 0.014, 0, z, [1.1, 0.85, 0.55, CH.gear]));
  mech.add(open.mirror());

  // Spine: docking ring, vents, antennas, conduits in the shoulder.
  const roof = (z: number) => cab.corner(0, z)[1];
  mech.add(lathe([[0.58, 0], [0.56, 0.08], [0.5, 0.11], [0.44, 0.1], [0.42, 0.03], [0.4, 0.03], [0.36, 0.06], [0, 0.075]], 36, (i) => (i < 4 ? STEEL : i < 6 ? BLACK : SHADE), undefined, 0.25).at(0, roof(-1.5) - 0.01, -1.55, -1.5708));
  for (let i = 0; i < 6; i++) mech.add(cbox(0.09, 0.05, 0.06, 0.015, GOLD).at(0.5, 0.1, 0).at(0, 0, 0, 0, (i / 6) * 6.2832).at(0, roof(-1.5) - 0.01, -1.55));
  mech.add(cbox(0.1, 0.36, 0.75, 0.04, GRAPHITE).at(0, roof(0.55) + 0.12, 0.55, 0.1));
  mech.add(rod(v3(0, roof(0.8) + 0.2, 0.85), v3(0, roof(0.8) + 1.25, 1.35), 0.014, STEEL, 8, 0.006));
  mech.add(rod(v3(0.16, roof(1.1), 1.2), v3(0.16, roof(1.1) + 0.62, 1.42), 0.011, STEEL, 8, 0.006));
  mech.add(lathe([[0.27, 0], [0.27, 0.1], [0.22, 0.2], [0.12, 0.27], [0, 0.29]], 20, (i) => (i === 0 ? GRAPHITE : WHITE)).at(0, roof(1.9) - 0.03, 1.95, -1.5708));
  for (let i = 0; i < 7; i++) mech.add(cbox(0.62, 0.035, 0.11, 0.012, STEEL).at(0, roof(3.0 + i * 0.17) + 0.005, 3.0 + i * 0.17, -0.3));
  for (const [r, off, c] of [[0.05, 0, STEEL], [0.032, 0.1, BRONZE], [0.026, 0.17, DARK]] as const) {
    const pts = [-2.55, -1, 1, 3, 4.6].map((z) => {
      const b = cab.corner(2, z);
      return v3(b[0] + 0.03 + off, Math.max(hull.corner(1, z)[1] + r * 0.7, 0), z);
    });
    both(mech, pipe(pts, r, c));
  }
  for (const z of [-1.7, -0.1, 1.6, 3.2]) both(mech, cbox(0.32, 0.12, 0.09, 0.02, GRAPHITE).at(cab.corner(2, z)[0] + 0.1, hull.corner(1, z)[1] + 0.02, z));
  // Shoulder boxes, hatches and handrails break up the big flats.
  both(mech, cbox(0.3, 0.16, 0.8, 0.04, SHADE).at(1.28, 0.42, 0.9, 0, 0, -0.52));
  both(mech, cbox(0.22, 0.12, 0.5, 0.03, DARK).at(1.24, 0.42, 2.5, 0, 0, -0.52));
  for (const z of [-1.4, -0.1]) {
    const a = cab.on(1, 1, z, 0.32, 0.07), b = cab.on(1, 1, z + 0.95, 0.32, 0.07);
    both(mech, rod(a, b, 0.014, GOLD, 8));
    for (const q of [a, b]) both(mech, rod(q, q.clone().add(v3(-0.09, -0.03, 0)), 0.012, GOLD, 8));
  }
  // Greeble field on the inboard nacelle flank and hull tail.
  for (let i = 0; i < 26; i++) {
    const z = rng.range(-0.4, 4.6), y = rng.range(-0.3, 0.28), h = rng.range(0.08, 0.26);
    both(mech, cbox(rng.range(0.05, 0.13), h, rng.range(0.12, 0.6), 0.015, rng.pick([DARK, STEEL, GRAPHITE, SHADE])).at(cx - 1.02, cy + 0.02 + y, z));
  }
  for (let i = 0; i < 18; i++) {
    const z = rng.range(5.2, 6.1), k = hull.corner(2, z)[0];
    both(mech, cbox(0.08, rng.range(0.05, 0.16), rng.range(0.1, 0.32), 0.012, rng.pick([DARK, STEEL, BRONZE])).at(k + 0.01, rng.range(-0.36, 0.04), z));
  }
  // Waistline equipment: a service strip recessed between two rails.
  for (const y of [0.03, -0.56]) both(mech, cbox(0.05, 0.03, 4.6, 0.01, STEEL).at(1.69, y, 0.4));
  for (let i = 0; i < 11; i++) both(mech, cbox(0.05, rng.range(0.14, 0.34), rng.range(0.18, 0.44), 0.014, rng.pick([DARK, SHADE, STEEL, DARK])).at(1.7, -0.27 + rng.range(-0.06, 0.06), -1.75 + i * 0.42));

  // Chin turret, landing lights, pitot probes.
  mech.add(lathe([[0.3, 0.12], [0.3, 0], [0.24, -0.1]], 20, GRAPHITE).at(0, -1.0, -7.05, -1.5708));
  mech.add(ball(0.2, STEEL).at(0, -1.2, -7.05));
  mech.add(lathe([[0, -0.03], [0.09, -0.03], [0.1, 0], [0.1, 0.08]], 16, (i) => (i < 1 ? BLACK : STEEL)).at(0, -1.21, -7.24));
  for (const x of [-0.13, 0.13]) mech.add(rod(v3(x, -1.17, -7.05), v3(x, -1.17, -7.21), 0.036, BLACK, 10));
  for (const s of [-1, 1]) {
    mech.add(cbox(0.4, 0.17, 0.24, 0.04, GRAPHITE).at(s * 0.7, -0.86, -7.75, 0.3));
    mech.add(cbox(0.3, 0.1, 0.02, 0.008, BLACK, [9, 8.2, 7, CH.gear]).at(s * 0.7, -0.89, -7.87, 0.3));
    mech.add(rod(v3(s * 0.62, -0.55, -8.45), v3(s * 0.66, -0.55, -9.25), 0.016, STEEL, 8, 0.007));
  }
  // Nose sensor window.
  mech.add(cbox(0.42, 0.13, 0.05, 0.02, BLACK).at(0, -0.53, -8.755));
  // Belly: keel box, lift thrusters, hatches, gear bays.
  mech.add(cbox(0.9, 0.2, 2.6, 0.07, DARK).at(0, -1.33, 0.4));
  for (let i = 0; i < 5; i++) mech.add(cbox(0.7, 0.05, 0.3, 0.02, i % 2 ? STEEL : GRAPHITE).at(0, -1.44, -0.55 + i * 0.47));
  const lift = lathe([[0.36, 0], [0.38, 0.06], [0.33, 0.09], [0.3, 0.02], [0.24, -0.05], [0, -0.05]], 24, (i) => (i < 3 ? STEEL : BLACK), (i) => (i > 3 ? [2.6, 1.5, 0.8, CH.gear] : NO_GLOW), 0.3).at(0, 0, 0, 1.5708);
  both(mech, new Soup().add(lift).at(cx, cy - 0.95, 0.4));
  both(mech, new Soup().add(lift).at(cx, cy - 0.95, 5.0 - 0.45));
  mech.add(new Soup().add(lift).at(0, -1.25, -2.6));
  mech.add(cbox(0.74, 0.02, 2.15, 0.006, BLACK).at(0, -1.262, -4.55, 0.02));
  both(mech, cbox(0.8, 0.02, 2.4, 0.006, BLACK).at(cx, cy - 0.952, 2.75));

  // Guns under the wing roots, added at some point by somebody sensible.
  both(mech, cannon(2.7, 0.085).at(GUN.x, GUN.y, GUN.z).add(cbox(0.24, 0.3, 1.2, 0.07, GRAPHITE).at(GUN.x, GUN.y + 0.06, GUN.z + 0.3)));

  // Manoeuvring thruster blocks.
  for (const [x, y, z, r] of RCS_BLOCKS) both(mech, rcsBlock().at(x, y, z, 0, 0, r));

  // Lamp housings for the navigation lights.
  for (const l of NAV) mech.add(cbox(0.07, 0.05, 0.13, 0.015, BLACK, [l.c[0] * 5, l.c[1] * 5, l.c[2] * 5, CH.steady]).at(...l.p));

  const tub = cockpitTub();
  mech.add(tub.mech);
  P.screen.add(tub.screen);
  buildMarks(P);
  return P;
}
/** x, y, z, roll of the port-side-mirrored thruster blocks. */
const RCS_BLOCKS: readonly (readonly [number, number, number, number])[] = [[1.02, -0.02, -6.75, -0.5], [4.3, 0.32, 4.4, 0.05]];
const GUN = v3(4.55, -0.42, 1.6);
const NAV: Lamp[] = [
  { p: [-7.34, -0.52, 4.15], c: [1, 0.05, 0.03], kind: 0, size: 0.9 },
  { p: [7.34, -0.52, 4.15], c: [0.05, 1, 0.25], kind: 0, size: 0.9 },
  { p: [-4.57, 2.6, 6.9], c: [1, 0.95, 0.88], kind: 1, size: 1.5 },
  { p: [4.57, 2.6, 6.9], c: [1, 0.95, 0.88], kind: 1, size: 1.5 },
  { p: [0, -1.46, 1.5], c: [1, 0.12, 0.05], kind: 2, size: 1.3 },
  { p: [0, 1.76, 0.3], c: [1, 0.12, 0.05], kind: 2, size: 1.2 },
];

function buildMarks(P: Parts) {
  const { decal } = P;
  layFin(decal, FIN, 0.24, 0.66, 0.2, 0.66, MARK.spiral, GRAPHITE);
  const ink: Rgb = [0.05, 0.05, 0.056], pale: Rgb = [0.62, 0.6, 0.56];
  const port = new Loft(nacelle.secs, { ...nacelle.o, centre: [-NAC[0], NAC[1]] });
  for (const s of [-1, 1]) {
    lay(decal, hull, 2, s, -6.85, -4.75, 0.14, 0.82, MARK.name, pale);
    lay(decal, cab, 1, s, -2.45, -0.75, 0.62, 0.9, MARK.tick, ink);
    lay(decal, cab, 1, s, -3.1, -2.5, 0.3, 0.42, MARK.rescue, ink);
    const n = s > 0 ? nacelle : port;
    lay(decal, n, 1, s, -0.4, 1.3, 0.12, 0.9, MARK.number, ink);
    lay(decal, n, 2, s, -1.6, -0.75, 0.3, 0.6, MARK.small, ink);
    lay(decal, n, 3, s, 5.1, 6.0, 0.25, 0.4, MARK.hazard, ink);
  }
}

const SILL = -0.95, STAIR = 1.86, STAIR_DOWN = Math.asin((FEET + SILL - 0.03) / STAIR), STAIR_UP = -Math.PI / 2 - 0.0915;
/** The port hatch: a door that is also the way down. Hinge at the origin, running toward -X. */
function buildStair(): { paint: Soup; mech: Soup } {
  const paint = cbox(STAIR, 0.05, 0.94, 0.018, WHITE).at(-STAIR / 2, -0.035, 0), mech = new Soup();
  for (let i = 0; i < 6; i++) mech.add(cbox(0.22, 0.03, 0.78, 0.01, i === 5 ? GOLD : DARK).at(-0.25 - i * 0.28, 0.075, 0, 0, 0, -STAIR_DOWN));
  for (const z of [-0.43, 0.43]) {
    mech.add(cbox(STAIR - 0.05, 0.12, 0.04, 0.012, GRAPHITE).at(-STAIR / 2, 0.04, z));
    mech.add(cbox(1.5, 0.012, 0.012, 0.003, BLACK, [1.6, 1.25, 0.85, CH.gear]).at(-STAIR / 2, 0.104, z * 0.98));
  }
  return { paint, mech };
}

export function wayfarer(): Design {
  const movers: Mover[] = [];
  const nose = buildLeg(LEGS[0].y + FEET, false), main = buildLeg(LEGS[1].y + FEET, true);
  LEGS.forEach((l, i) => {
    movers.push({ soup: i ? main : nose, skin: 'mech', at: v3(l.x, l.y, l.z), axis: 'x', shut: -1.545, open: 0, part: 'leg' });
    const w = i ? 0.78 : 0.72, s = i === 1 ? 1 : -1;
    movers.push({ soup: new Soup().add(cbox(w, 0.035, i ? 2.36 : 2.12, 0.014, GRAPHITE).at((-s * w) / 2, 0, 0)), skin: 'paint', at: v3(l.x + (s * w) / 2, i ? NAC[1] - 0.985 : -1.29, i ? 2.75 : -4.55), axis: 'z', shut: 0, open: s * -1.66, part: 'door' });
  });
  const st = buildStair(), hinge = v3(-1.96, SILL, DOOR_Z);
  for (const skin of ['paint', 'mech'] as const) movers.push({ soup: st[skin], skin, at: hinge, axis: 'z', shut: STAIR_UP, open: STAIR_DOWN, part: 'hatch' });
  return {
    id: 'wayfarer', parts: buildBody(), tile: [5, 2], number: 'M31-07', name: 'PERSEID',
    clearance: FEET, eye: v3(0, 0.95, -4.1), ramp: v3(-3.8, -FEET, DOOR_Z), lamp: v3(0, -0.95, -8), chase: { dist: 22, height: 5.2 }, k: 1,
    movers, nozzles: [-1, 1].map((s) => ({ at: v3(s * NAC[0], NAC[1], 7.75), r: 0.56 })), pulse: { at: v3(0, -0.21, 6.5), r: 0.5 },
    nav: NAV, rcs: RCS_BLOCKS, heat: { across: 1, along: 1, z: -9.9 },
    guns: [-1, 1].map((s) => v3(s * GUN.x, GUN.y, GUN.z - 2.7)), mounts: [],
    wounds: [v3(3.4, 0.9, 3.2), v3(-0.7, 1.3, 1.2), v3(-3.6, 0.6, 5.4), v3(1.5, 0.2, -3.6)],
  };
}

export class Ship extends Rig {
  constructor(world: World, stage?: Stage) {
    super(world, wayfarer(), stage);
  }
}

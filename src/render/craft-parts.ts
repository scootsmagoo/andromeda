import * as THREE from 'three';
import { lerp } from '../core/math';
import type { Rng } from '../core/rng';
import {
  BLACK, BRONZE, CH, DARK, GOLD, GRAPHITE, type Glow, type Loft, type P2, type Parts, type Rgb, SHADE, STEEL, Soup, type V, WHITE,
  beam, block, buildLeg, cbox, engineBell, lathe, pulseDrive, rcsBlock, rod, screenFace, skin, v3,
} from './craft-kit';
import type { Design, Lamp, Mount, Mover, TurretKind } from './craft-rig';

/** Fittings the bigger hulls share, and the yard that puts them together. */

/** A cross-section with six corners: flat top `a` wide, waist `w` between `sh` and `wa`, belly `b` wide. */
export const sec = (z: number, top: number, a: number, w: number, sh: number, wa: number, b: number, bot: number) => ({ z, c: [[0, top], [a, top], [w, sh], [w, wa], [b, bot], [0, bot]] as P2[] });
export const tint = (c: Rgb, k: number): Rgb => [c[0] * k, c[1] * k, c[2] * k];

/** Collects a ship as it is laid down. */
export class Yard {
  readonly parts: Parts = { paint: new Soup(), mech: new Soup(), glass: new Soup(), decal: new Soup(), screen: new Soup() };
  readonly movers: Mover[] = [];
  readonly nozzles: Design['nozzles'] = [];
  readonly nav: Lamp[] = [];
  readonly guns: V[] = [];
  readonly mounts: Mount[] = [];
  pulse = { at: v3(0, 0, 0), r: 0.5 };

  paint(s: Soup) {
    this.parts.paint.add(s);
  }
  mech(s: Soup) {
    this.parts.mech.add(s);
  }
  /** The part and its mirror image. */
  both(k: 'paint' | 'mech', s: Soup) {
    this.parts[k].add(s).add(s.mirror());
  }
  /** Engine of size `k` (1 is 0.8 m in radius) on a bulkhead at `z`; off the centreline there are two. */
  engine(x: number, y: number, z: number, k: number) {
    const s = engineBell().at(0, 0, -7).scale(k).at(x, y, z);
    this.mech(s);
    if (x) this.mech(s.mirror());
    for (const e of x ? [-1, 1] : [1]) this.nozzles.push({ at: v3(e * x, y, z + 0.75 * k), r: 0.56 * k });
  }
  drive(x: number, y: number, z: number, k: number) {
    this.mech(pulseDrive().at(0, 0, -6.2).scale(k).at(x, y, z));
    this.pulse = { at: v3(x, y, z + 0.3 * k), r: 0.5 * k };
  }
  /** Navigation lamps, red to port and green to starboard, or a white strobe or red beacon. */
  lamp(x: number, y: number, z: number, kind: 'side' | 'strobe' | 'beacon', size: number) {
    for (const s of x ? [-1, 1] : [1]) {
      const c: Rgb = kind === 'strobe' ? [1, 0.95, 0.88] : kind === 'beacon' ? [1, 0.12, 0.05] : s < 0 ? [1, 0.05, 0.03] : [0.05, 1, 0.25];
      this.nav.push({ p: [s * x, y, z], c, kind: kind === 'side' ? 0 : kind === 'strobe' ? 1 : 2, size });
      const k = Math.max(1, size * 0.8);
      this.mech(cbox(0.07 * k, 0.05 * k, 0.13 * k, 0.015, BLACK, [c[0] * 5, c[1] * 5, c[2] * 5, CH.steady]).at(s * x, y - 0.04, z));
    }
  }
  rcs(blocks: Design['rcs'], k: number) {
    for (const [x, y, z, r] of blocks) this.both('mech', rcsBlock().scale(k).at(x, y, z, 0, 0, r));
  }
  /** Fixed gun with its breech at the point given. */
  gun(x: number, y: number, z: number, len: number, r: number) {
    const s = cannon(len, r).at(x, y, z);
    this.mech(s);
    if (x) this.mech(s.mirror());
    for (const e of x ? [-1, 1] : [1]) this.guns.push(v3(e * x, y, z - len));
  }
  mount(x: number, y: number, z: number, k: number, up: V, rest: V) {
    for (const s of x ? [-1, 1] : [1]) this.mounts.push({ at: v3(s * x, y, z), up: v3(s * up.x, up.y, up.z).normalize(), rest: v3(s * rest.x, rest.y, rest.z), k });
  }
  /** Legs at the hinge points, folding aft into the hull, with a door each side of the well. */
  legs(at: readonly V[], leg: Soup, door: readonly [number, number, number]) {
    const [w, len, y] = door, panel = [1, -1].map((s) => cbox(w, 0.035 * Math.max(1, w), len, 0.014, GRAPHITE).at((-s * w) / 2, 0, 0));
    for (const p of at) {
      this.movers.push({ soup: leg, skin: 'mech', at: p, axis: 'x', shut: -1.545, open: 0, part: 'leg' });
      [1, -1].forEach((s, i) => this.movers.push({ soup: panel[i]!, skin: 'paint', at: v3(p.x + s * w, y, p.z + len * 0.38), axis: 'z', shut: 0, open: s * -1.75, part: 'door' }));
      this.mech(cbox(w * 2 * 0.98, 0.02, len, 0.006, BLACK).at(p.x, y + 0.02, p.z + len * 0.38));
    }
  }
  /** A lit ramp in the belly that lets down to port. Hinge at `x`, sill at `y`; `drop` is the way to the ground. Returns its foot. */
  gangway(x: number, y: number, z: number, wide: number, drop: number): V {
    const lean = 0.7, L = drop / Math.sin(lean), t = 0.09, n = Math.round(L / 0.42);
    const slab = cbox(L, t, wide, 0.03, SHADE).at(-L / 2, -t / 2, 0);
    const steps = new Soup();
    for (let i = 0; i < n; i++) steps.add(cbox(0.07, 0.035, wide * 0.86, 0.01, i % 4 ? DARK : GOLD).at(-0.3 - (i * (L - 0.5)) / n, 0.015, 0));
    for (const s of [-1, 1]) {
      steps.add(cbox(L - 0.2, 0.03, 0.03, 0.006, BLACK, [1.8, 1.4, 0.95, CH.gear]).at(-L / 2, 0.02, s * wide * 0.47));
      for (const u of [0.3, 0.72]) steps.add(rod(v3(-L * u, 0, s * wide * 0.5), v3(-L * u - 0.1, 0.95, s * wide * 0.5), 0.025, STEEL, 6));
      steps.add(rod(v3(-L * 0.22, 0.86, s * wide * 0.5), v3(-L * 0.9, 1.0, s * wide * 0.5), 0.025, GOLD, 6));
    }
    this.movers.push({ soup: slab, skin: 'paint', at: v3(x, y, z), axis: 'z', shut: 0, open: lean, part: 'hatch' }, { soup: steps, skin: 'mech', at: v3(x, y, z), axis: 'z', shut: 0, open: lean, part: 'hatch', hide: true });
    // The way in: dark, with a warm light over it.
    this.mech(cbox(L * 0.96, 0.02, wide * 0.94, 0.006, BLACK).at(x - L / 2, y + 0.005, z));
    this.mech(cbox(L * 0.6, 0.02, 0.12, 0.006, BLACK, [6, 4.7, 3.2, CH.gear]).at(x - L * 0.4, y - 0.008, z));
    return v3(x - L * Math.cos(lean), y - drop, z);
  }
}

/** A gun along -Z: breech at the origin, muzzle at -len. */
export function cannon(len: number, r: number, n = 14): Soup {
  const s = lathe([[0, -len + r * 1.5], [r * 0.55, -len + r * 1.4], [r * 0.55, -len], [r * 0.92, -len], [r, -len + r * 0.3], [r, -len + r * 2.6], [r * 0.62, -len + r * 3], [r * 0.62, -len * 0.55], [r * 0.95, -len * 0.53], [r, -len * 0.2], [r * 1.5, -len * 0.16], [r * 1.6, 0], [0, 0]], n, (i) => (i < 2 ? BLACK : i < 5 ? DARK : i < 7 ? STEEL : GRAPHITE), undefined, 0.5);
  for (let i = 0; i < 4; i++) s.add(cbox(r * 2.12, r * 0.24, r * 0.9, r * 0.08, BLACK).at(0, 0, -len * 0.5 + (i * len) / 14));
  s.add(rod(v3(r * 0.9, r * 0.7, -len * 0.5), v3(r * 1.1, r * 0.9, 0), r * 0.2, BRONZE, 6));
  return s;
}

/** An armoured gunhouse about 2 m across, with `n` barrels. */
export function gunhouse(col: Rgb, band: Rgb, n: 1 | 2 | 3, reach: number): TurretKind {
  const head = lathe([[1.02, 0], [1.02, 0.16], [0.9, 0.2], [0.9, 0.34]], 20, (i) => (i === 1 ? STEEL : GRAPHITE), undefined, 0.4).at(0, 0, 0, -1.5708);
  // Gunhouse: sloped face, bevelled cheeks, bustle behind.
  const ring = (y: number, w: number, f: number, b: number, c: number) => ([[w - c, f], [w, f + c * 1.6], [w, b - c], [w - c, b], [-w + c, b], [-w, b - c], [-w, f + c * 1.6], [-w + c, f]] as P2[]).map(([x, z]) => v3(x, y, z));
  head.add(skin([ring(0.28, 0.9, -0.92, 1.25, 0.2), ring(0.42, 0.98, -1.0, 1.32, 0.22), ring(0.78, 0.92, -0.82, 1.28, 0.22), ring(1.08, 0.7, -0.4, 1.02, 0.18)], { col: (i, j) => (i === 1 && j === 3 ? band : col), capA: DARK, capB: tint(col, 0.8), wear: () => 0.62 }));
  head.add(cbox(1.5, 0.05, 0.1, 0.015, band).at(0, 1.02, 0.62, 0.12));
  head.add(lathe([[0.2, 0], [0.2, 0.1], [0.12, 0.18], [0, 0.2]], 14, SHADE).at(-0.32, 1.07, 0.35, -1.5708));
  head.add(cbox(0.26, 0.2, 0.42, 0.05, GRAPHITE).at(0.42, 1.12, 0.15)).add(cbox(0.18, 0.1, 0.02, 0.005, BLACK, [0.5, 0.06, 0.03, CH.steady]).at(0.42, 1.13, -0.07));
  for (const x of [-1, 1]) head.add(cbox(0.1, 0.3, 0.9, 0.03, DARK).at(x * 0.99, 0.6, 0.45)).add(rod(v3(x * 0.5, 0.95, 1.18), v3(x * 0.5, 0.62, 1.36), 0.03, GOLD, 6));
  const gun = new Soup(), gap = n === 1 ? 0 : n === 2 ? 0.34 : 0.42;
  for (let i = 0; i < n; i++) gun.add(cannon(reach, n === 1 ? 0.15 : 0.115, 9).at((i - (n - 1) / 2) * gap * (n === 3 ? 1 : 1.4), 0, 0));
  gun.add(cbox(gap * n + 0.42, 0.44, 0.5, 0.12, GRAPHITE).at(0, 0, -0.12));
  return { head, gun, pivot: v3(0, 0.66, -0.68), reach };
}

/** Thick leg for heavy ships: a jacketed column, two braces and a broad jointed foot. */
export function heavyLeg(len: number, k: number): Soup {
  const L = len / k, s = new Soup();
  s.add(rod(v3(-0.6, 0, 0), v3(0.6, 0, 0), 0.17, DARK, 12));
  s.add(cbox(0.62, L * 0.55, 0.7, 0.1, SHADE).at(0, -L * 0.27, 0));
  s.add(cbox(0.7, 0.16, 0.78, 0.05, GOLD).at(0, -L * 0.42, 0));
  s.add(rod(v3(0, -L * 0.5, 0), v3(0, -L + 0.3, 0), 0.21, [0.5, 0.5, 0.5], 18));
  s.add(rod(v3(0, -L * 0.53, 0), v3(0, -L * 0.6, 0), 0.29, GRAPHITE, 18));
  for (const x of [-0.26, 0.26]) s.add(rod(v3(x, -0.05, 0.95), v3(x * 0.8, -L * 0.52, 0.3), 0.07, STEEL, 8)).add(rod(v3(x * 1.35, -0.3, -0.2), v3(x * 1.2, -L * 0.86, -0.16), 0.03, BRONZE, 6));
  s.add(cbox(0.44, 0.3, 0.5, 0.08, GRAPHITE).at(0, -L + 0.36, 0));
  const foot = (y: number, w: number, d: number, c: number) => ([[w - c, -d], [w, -d + c], [w, d - c], [w - c, d], [-w + c, d], [-w, d - c], [-w, -d + c], [-w + c, -d]] as P2[]).map(([x, z]) => v3(x, y, z));
  s.add(skin([foot(-L, 0.66, 0.9, 0.24), foot(-L + 0.1, 0.72, 0.98, 0.26), foot(-L + 0.24, 0.42, 0.6, 0.16), foot(-L + 0.3, 0.3, 0.4, 0.1)], { col: (i) => (i ? SHADE : DARK), capA: DARK, capB: DARK, wear: () => 0.75 }));
  for (const x of [-0.45, 0.45]) for (const z of [-0.62, 0.62]) s.add(cbox(0.14, 0.12, 0.34, 0.03, STEEL).at(x, -L + 0.18, z));
  return s.scale(k);
}
/** The light leg of the 17 m ship at another size. */
export const lightLeg = (len: number, k: number, main = true) => buildLeg(len / k, main).scale(k);

/** Stands something on flat `k` of a loft, its +Y along the surface normal. */
export function stick(s: Soup, l: Loft, k: number, z: number, t: number, lift = 0): Soup {
  const p = l.on(k, 1, z, t, lift), q = l.on(k, 1, z, t, lift + 1), n = q.sub(p);
  return s.at(p.x, p.y, p.z, 0, 0, Math.atan2(-n.x, n.y));
}
/** A raised armour plate that follows the hull. Starboard side only: mirror it. */
export function plate(l: Loft, k: number, z0: number, z1: number, t0: number, t1: number, h: number, col: Rgb): Soup {
  const n = Math.max(1, Math.ceil((z1 - z0) / 5)), zs = [z0, z0 + h * 1.2];
  for (let i = 1; i <= n; i++) zs.push(lerp(z0 + h * 1.2, z1 - h * 1.2, i / n));
  zs.push(z1);
  const w = l.on(k, 1, (z0 + z1) / 2, t0, 0).distanceTo(l.on(k, 1, (z0 + z1) / 2, t1, 0)) || 1, e = Math.min((h * 1.2) / w, 0.3) * (t1 - t0);
  return skin(zs.map((z, i) => {
    const up = i === 0 || i === zs.length - 1 ? h * 0.15 : h;
    return [l.on(k, 1, z, t0, -0.02), l.on(k, 1, z, t0 + e, up), l.on(k, 1, z, t1 - e, up), l.on(k, 1, z, t1, -0.02)];
  }), { col, capA: col, capB: col, wear: (_, j) => (j === 1 || j === 2 ? 0.7 : 0.45) });
}
/** Rows of plates over a flat, with the odd one missing or a shade off. */
export function plating(y: Yard, l: Loft, k: number, z0: number, z1: number, nz: number, nt: number, h: number, col: Rgb, rng: Rng, t0 = 0.04, t1 = 0.96) {
  for (let i = 0; i < nz; i++) for (let j = 0; j < nt; j++) {
    const a = lerp(z0, z1, i / nz), b = lerp(z0, z1, (i + 1) / nz), s = lerp(t0, t1, j / nt), e = lerp(t0, t1, (j + 1) / nt), g = (b - a) * 0.03, q = (e - s) * 0.03;
    if (rng.chance(0.1)) continue;
    y.both('paint', plate(l, k, a + g, b - g, s + q, e - q, h * rng.range(0.7, 1.2), tint(col, rng.chance(0.18) ? rng.range(0.6, 0.8) : rng.range(0.94, 1.06))));
  }
}
/** Boxes, pipes and domes scattered over a flat, denser machinery for bigger ships. */
export function clutter(y: Yard, l: Loft, k: number, z0: number, z1: number, t0: number, t1: number, n: number, size: number, rng: Rng) {
  for (let i = 0; i < n; i++) {
    const z = rng.range(z0, z1), t = rng.range(t0, t1), r = rng.next(), c = rng.pick([DARK, SHADE, STEEL, GRAPHITE, GRAPHITE]);
    const s = r < 0.45 ? block(size * rng.range(0.3, 1), size * rng.range(0.2, 0.7), size * rng.range(0.4, 1.7), c) : r < 0.7 ? cbox(size * rng.range(0.3, 1), size * rng.range(0.12, 0.45), size * rng.range(0.4, 1.7), size * 0.05, c)
      : r < 0.85 ? rod(v3(0, 0, -size), v3(0, 0, size * rng.range(0.4, 1.6)), size * 0.09, c === DARK ? BRONZE : STEEL, 7).at(0, size * 0.1, 0)
        : lathe([[size * 0.3, 0], [size * 0.3, size * 0.14], [size * 0.16, size * 0.26], [0, size * 0.28]], 12, c).at(0, 0, 0, -1.5708);
    y.both('mech', stick(s, l, k, z, t));
  }
}
/** A row of cabin windows sunk in a dark strip. Some are lit, and not all by the same lamp. */
export function windows(y: Yard, l: Loft, k: number, z0: number, z1: number, t: number, w: number, h: number, gap: number, rng: Rng, lit = 0.66) {
  const span = l.on(k, 1, z0, 0, 0).distanceTo(l.on(k, 1, z0, 1, 0)), dt = h / span / 2;
  y.both('paint', plate(l, k, z0 - gap * 0.4, z1 + gap * 0.4, t - dt * 1.7, t + dt * 1.7, 0.05, GRAPHITE));
  const n = Math.floor((z1 - z0) / gap);
  for (const side of [-1, 1]) for (let i = 0; i < n; i++) {
    const z = z0 + (i + 0.5) * ((z1 - z0) / n), b = rng.range(0.5, 1.5), g: Glow = rng.chance(lit) ? (rng.chance(0.75) ? [1.25 * b, 0.8 * b, 0.4 * b, CH.window] : [0.55 * b, 0.75 * b, 0.95 * b, CH.window]) : [0.04, 0.045, 0.05, CH.window];
    const at = (dz: number, d: number) => l.on(k, side, z + dz, t + d, 0.062), a = at(-w / 2, -dt), c = at(w / 2, -dt), d = at(w / 2, dt), e = at(-w / 2, dt);
    if (side > 0) y.parts.mech.quad(a, c, d, e, BLACK, g);
    else y.parts.mech.quad(a, e, d, c, BLACK, g);
  }
}

/** Ribbed freight box, centred, long side along Z. */
export function container(w: number, h: number, d: number, col: Rgb): Soup {
  const s = cbox(w, h, d, 0.08, col), frame = tint(col, 0.55), n = Math.round(d / 0.7), m = Math.round(w / 0.8);
  for (let i = 1; i < n; i++) for (const x of [-1, 1]) s.add(rib(0.1, h - 0.7, 0.3, tint(col, 0.86), 'x', x).at((x * w) / 2, 0, -d / 2 + (i * d) / n));
  for (let i = 1; i < m; i++) s.add(rib(0.3, 0.1, d - 0.7, tint(col, 0.86), 'y', 1).at(-w / 2 + (i * w) / m, h / 2, 0));
  for (const x of [-1, 1]) for (const y of [-1, 1]) s.add(block(0.24, 0.24, d + 0.06, frame).at(x * (w / 2 - 0.08), y * (h / 2 - 0.08), 0));
  for (const z of [-1, 1]) {
    for (const x of [-1, 1]) s.add(block(0.26, h, 0.26, frame).at(x * (w / 2 - 0.08), 0, z * (d / 2 - 0.08)));
    for (const x of [-0.28, -0.08, 0.08, 0.28]) s.add(strut(v3(x * w, -h * 0.42, z * (d / 2 + 0.07)), v3(x * w, h * 0.42, z * (d / 2 + 0.07)), 0.04, STEEL));
  }
  return s;
}
/** Three faces of a pressed rib, open at the back. */
function rib(sx: number, sy: number, sz: number, col: Rgb, face: 'x' | 'y', out: number): Soup {
  const s = new Soup(), h = face === 'x' ? sx : sy;
  // Drawn as a ridge on the XZ plane, `len` along Z and `wide` across, then turned to its face.
  const [len, wide] = face === 'x' ? [sy, sz] : [sz, sx];
  const a = wide / 2, b = wide * 0.3, L = len / 2;
  s.quad(v3(-b, h, -L), v3(-b, h, L), v3(b, h, L), v3(b, h, -L), col);
  s.quad(v3(-a, 0, -L), v3(-a, 0, L), v3(-b, h, L), v3(-b, h, -L), col);
  s.quad(v3(b, h, -L), v3(b, h, L), v3(a, 0, L), v3(a, 0, -L), col);
  if (face === 'y') return s;
  return s.at(0, 0, 0, 0, 1.5708).at(0, 0, 0, 0, 0, out * -1.5708);
}

/** Plain square bar whose ends are buried in something. */
const strut = (a: V, b: V, r: number, col: Rgb) => lathe([[r, 0], [r, a.distanceTo(b)]], 4, col, undefined, 0.3).apply(new THREE.Matrix4().compose(a, new THREE.Quaternion().setFromUnitVectors(v3(0, 0, 1), b.clone().sub(a).normalize()), v3(1, 1, 1)));
/** Box girder between two points with crossed bracing. */
export function truss(a: V, b: V, w: number, r: number, col: Rgb): Soup {
  const s = new Soup(), L = a.distanceTo(b), n = Math.max(2, Math.round(L / w)), h = w / 2;
  const c: P2[] = [[h, h], [h, -h], [-h, -h], [-h, h]];
  for (const [x, y] of c) s.add(cbox(r * 2, r * 2, L, r * 0.5, col).at(x, y, L / 2));
  for (let i = 0; i < n; i++) c.forEach(([x, y], j) => {
    const [u, v] = c[(j + 1) % 4]!, z0 = (i * L) / n, z1 = ((i + 1) * L) / n;
    s.add(strut(i % 2 ? v3(x, y, z0) : v3(u, v, z0), i % 2 ? v3(u, v, z1) : v3(x, y, z1), r * 0.6, STEEL)).add(strut(v3(x, y, z0), v3(u, v, z0), r * 0.65, col));
  });
  return s.apply(new THREE.Matrix4().compose(a, new THREE.Quaternion().setFromUnitVectors(v3(0, 0, 1), b.clone().sub(a).normalize()), v3(1, 1, 1)));
}
/** Dish on a stalk, looking along `yaw`. */
export function dish(r: number, stalk: number, yaw: number, tilt = 0.35): Soup {
  const s = lathe([[0, 0], [r * 0.5, -r * 0.1], [r, -r * 0.42], [r * 0.98, -r * 0.46], [r * 0.5, -r * 0.18], [0, -r * 0.08]], 22, (i) => (i < 2 ? SHADE : WHITE));
  s.add(rod(v3(0, 0, 0), v3(0, 0, -r * 0.7), r * 0.035, STEEL, 6)).add(cbox(r * 0.12, r * 0.12, r * 0.14, r * 0.03, DARK).at(0, 0, -r * 0.7)).add(cbox(r * 0.3, r * 0.34, r * 0.24, r * 0.06, GRAPHITE).at(0, 0, r * 0.1));
  return s.at(0, 0, 0, tilt, yaw).at(0, stalk, 0).add(rod(v3(0, 0, 0), v3(0, stalk, 0), r * 0.09, STEEL, 8));
}

/** Single seat, side consoles, two pages of instruments and a stick. Built for an eye at (0, 0.95, -4.1). */
export function cockpitTub(): { mech: Soup; screen: Soup } {
  const mech = new Soup(), screen = new Soup();
  const dim: Glow = [0.02, 0.019, 0.019, CH.cabin];
  const box = (sx: number, sy: number, sz: number, c: number, col: Rgb, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) => mech.add(cbox(sx, sy, sz, c, col, dim).at(x, y, z, rx, ry, rz));
  // Tub.
  box(1.9, 0.05, 3.1, 0.01, GRAPHITE, 0, -0.6, -4.75);
  for (const s of [-1, 1]) {
    box(0.05, 0.95, 3.0, 0.01, DARK, s * 0.98, -0.14, -4.7);
    // Side consoles with a padded sill.
    box(0.34, 0.6, 1.7, 0.05, GRAPHITE, s * 0.78, -0.2, -4.35);
    box(0.13, 0.07, 2.5, 0.03, DARK, s * 0.96, 0.33, -4.75, -0.03);
    for (let i = 0; i < 5; i++) box(0.05, 0.02, 0.05, 0.008, i === 2 ? GOLD : STEEL, s * 0.86, 0.11, -4.95 + i * 0.14);
  }
  box(1.8, 2.0, 0.06, 0.02, DARK, 0, 0.35, -3.16);
  for (let i = 0; i < 6; i++) box(0.22, 0.5, 0.05, 0.02, i % 2 ? GRAPHITE : SHADE, -0.62 + i * 0.25, 1.05, -3.2);
  // Glareshield and instrument panel.
  box(1.5, 0.045, 0.5, 0.018, DARK, 0, 0.5, -5.72, 0.12);
  box(1.5, 0.06, 0.045, 0.02, BLACK, 0, 0.472, -5.47, 0.12);
  box(1.56, 0.7, 0.08, 0.03, GRAPHITE, 0, 0.12, -5.52, -0.4);
  box(0.34, 0.55, 0.3, 0.05, DARK, 0, -0.1, -5.3, -0.4);
  // Two screens in bezels, angled at the pilot.
  const face = (w: number, h: number, u: readonly [number, number, number, number], x: number, y: number, z: number, rx: number, ry: number) => {
    screen.add(screenFace(w, h, u).at(x, y, z, rx, ry));
  };
  for (const s of [-1, 1]) {
    const x = s * 0.33, y = 0.335, z = -5.345, rx = -0.5, ry = -s * 0.16;
    box(0.5, 0.33, 0.035, 0.015, BLACK, x, y, z, rx, ry);
    face(0.455, 0.284, s < 0 ? [0, 0, 0.5, 0.625] : [0.5, 0, 1, 0.625], x + Math.sin(ry) * 0.022, y + 0.01, z + 0.019, rx, ry);
  }
  face(0.26, 0.09, [0.02, 0.63, 0.4, 0.99], 0, 0.125, -5.17, -0.4, 0);
  // Stick, throttle, seat.
  mech.add(rod(v3(0.62, 0.08, -4.72), v3(0.6, 0.27, -4.78), 0.02, DARK, 10));
  box(0.05, 0.13, 0.06, 0.02, GRAPHITE, 0.6, 0.31, -4.79, -0.2);
  box(0.07, 0.12, 0.05, 0.02, GRAPHITE, -0.64, 0.17, -4.7, 0.35);
  box(0.09, 0.03, 0.06, 0.012, GOLD, -0.64, 0.235, -4.68, 0.35);
  box(0.56, 0.16, 0.62, 0.06, GRAPHITE, 0, -0.12, -4.05);
  box(0.54, 0.95, 0.15, 0.06, GRAPHITE, 0, 0.36, -3.62, 0.14);
  box(0.3, 0.22, 0.12, 0.05, BRONZE, 0, 0.93, -3.5, 0.14);
  for (const s of [-1, 1]) box(0.1, 0.8, 0.2, 0.04, DARK, s * 0.27, 0.36, -3.66, 0.14);
  return { mech, screen };
}

export interface BridgeOpt { /** Half width at the windows. */ w: number; /** Window heads above the eye, and sills below. */ up: number; down: number; /** Windows ahead of the eye at sill height, and how far they lean out at the top. */ ahead: number; lean: number; panes: number; helm?: boolean }
/** Inside of a bridge: window frames, a console of screens under them, overheads and, on a big one, two helm seats ahead. */
export function bridge(P: Parts, eye: V, o: BridgeOpt) {
  const { mech, screen } = P, dim: Glow = [0.02, 0.019, 0.019, CH.cabin];
  const put = (sx: number, sy: number, sz: number, c: number, col: Rgb, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, g: Glow = dim) => mech.add(cbox(sx, sy, sz, c, col, g).at(eye.x + x, eye.y + y, eye.z + z, rx, ry, rz));
  const post = (x0: number, z0: number, x1: number, z1: number, w: number) => {
    const a = v3(x0, -o.down, z0), b = v3(x1, o.up, z1), out = v3(x0 * 0.4, 0, -1).normalize();
    mech.add(beam([a, a.clone().lerp(b, 0.5), b].map((p) => p.add(eye)), [out, out, out], w, 0.12, GRAPHITE));
  };
  const zs = -o.ahead, zt = zs - o.lean, side = o.w * 0.72;
  for (let i = 0; i <= o.panes; i++) {
    const x = lerp(-side, side, i / o.panes);
    post(x, zs, x, zt, i === 0 || i === o.panes ? 0.16 : 0.09);
  }
  for (const s of [-1, 1]) {
    post(s * o.w, zs * 0.35, s * o.w, zs * 0.35 - o.lean * 0.5, 0.16);
    // Side walls below and above the glass.
    put(0.1, 0.5, o.ahead + 2.2, 0.03, DARK, s * (o.w + 0.02), -o.down - 0.25, 0.4);
    put(0.1, 0.4, o.ahead + 2.4, 0.03, DARK, s * (o.w + 0.02), o.up + 0.2, 0.2);
  }
  // Sill, desk, floor, ceiling with a strip light.
  put(o.w * 2.1, 0.12, 0.5, 0.04, GRAPHITE, 0, -o.down - 0.02, zs + 0.12);
  put(o.w * 1.9, 0.7, 0.1, 0.03, DARK, 0, -o.down - 0.38, zs + 0.4, -0.3);
  put(o.w * 2.1, 0.08, o.ahead + 3, 0.02, GRAPHITE, 0, -1.55, 0.2);
  put(o.w * 1.85, 0.08, o.ahead + o.lean + 2.4, 0.03, DARK, 0, o.up + 0.3, 0.3);
  put(o.w * 1.7, 0.28, 0.14, 0.05, GRAPHITE, 0, o.up + 0.12, zt + 0.16, 0.35);
  put(o.w * 1.2, 0.02, 0.05, 0.005, BLACK, 0, o.up + 0.02, zt + 0.32, 0, 0, 0, [0.5, 0.38, 0.24, CH.cabin]);
  put(o.w * 2.2, o.up + 2, 0.1, 0.03, DARK, 0, -0.6, 1.7);
  const n = o.helm ? 4 : 3;
  for (let i = 0; i < n; i++) {
    const x = ((i + 0.5) / n - 0.5) * o.w * 1.5, w = Math.min(0.56, (o.w * 1.5) / n - 0.06), y = -o.down - 0.2, z = zs + 0.52;
    put(w + 0.05, w * 0.62 + 0.05, 0.05, 0.015, BLACK, x, y, z, -0.55);
    screen.add(screenFace(w, w * 0.62, i % 2 ? [0.5, 0, 1, 0.625] : [0, 0, 0.5, 0.625]).at(eye.x + x, eye.y + y + 0.014, eye.z + z + 0.027, -0.55));
  }
  if (!o.helm) return;
  // Two seats and their desks a step down in front of the captain.
  for (const s of [-1, 1]) {
    put(0.5, 0.75, 0.14, 0.06, DARK, s * 0.85, -0.95, zs + 1.55, 0.12);
    put(0.28, 0.2, 0.11, 0.05, BRONZE, s * 0.85, -0.52, zs + 1.6, 0.12);
    put(0.5, 0.14, 0.5, 0.05, DARK, s * 0.85, -1.3, zs + 1.25);
    for (const e of [-1, 1]) put(0.07, 0.07, 0.4, 0.02, GRAPHITE, s * 0.85 + e * 0.3, -1.05, zs + 1.3);
  }
}

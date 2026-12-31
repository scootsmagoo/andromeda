import * as THREE from 'three';
import { ARENA, BEAM, WALLS, CELL, DOOR, GATES, GONG, LEVEL, PATH, PILLARS, STEP, TABLE, VOID, WIDE, cellAt, reach, GAP, type Done } from '../../game/strange/mirror/plan';
import { AMBER, FIN, MINT } from './mirror-look';

type RGB = readonly [number, number, number];
type Fin = (typeof FIN)[keyof typeof FIN];
/** Yours are silver on black; theirs are black on white. */
export const SILVER: RGB = [0.72, 0.76, 0.8], PEARL: RGB = [0.5, 0.53, 0.56], JET: RGB = [0.022, 0.026, 0.032], INK: RGB = [0.05, 0.058, 0.066];
const amber = AMBER.toArray() as [number, number, number], mint = MINT.toArray() as [number, number, number];
const e0 = new THREE.Euler(), q0 = new THREE.Quaternion(), m4 = new THREE.Matrix4(), v0 = new THREE.Vector3(), v1 = new THREE.Vector3(), n3 = new THREE.Matrix3();

/** Puts simple shapes together into one. Everything in here is a simple shape. */
export class Stock {
  private pos: number[] = []; private nor: number[] = []; private col: number[] = []; private idx: number[] = [];
  /** Adds one and throws the pattern away. `at` its middle, `r` turned by x, y, z. */
  put(g: THREE.BufferGeometry, at: RGB, c: RGB, fin: Fin = FIN.matte, r: RGB = [0, 0, 0], s: RGB = [1, 1, 1]) {
    m4.compose(v0.set(...at), q0.setFromEuler(e0.set(...r)), v1.set(...s)); n3.getNormalMatrix(m4);
    const P = g.getAttribute('position'), N = g.getAttribute('normal'), b = this.pos.length / 3, flip = m4.determinant() < 0;
    for (let i = 0; i < P.count; i++) { v0.fromBufferAttribute(P, i).applyMatrix4(m4); this.pos.push(v0.x, v0.y, v0.z); v0.fromBufferAttribute(N, i).applyMatrix3(n3).normalize(); this.nor.push(v0.x, v0.y, v0.z); this.col.push(...c, fin); }
    const I = g.index; for (let i = 0; i < (I ? I.count : P.count); i += 3) { const a = I ? I.getX(i) : i, d = I ? I.getX(i + 1) : i + 1, e = I ? I.getX(i + 2) : i + 2; this.idx.push(b + a, b + (flip ? e : d), b + (flip ? d : e)); }
    g.dispose(); return this;
  }
  /** Between two corners. */
  box(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, c: RGB, fin: Fin = FIN.matte) { return this.put(new THREE.BoxGeometry(Math.abs(x1 - x0), y1 - y0, Math.abs(z1 - z0)), [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], c, fin); }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3)); g.setAttribute('aCol', new THREE.Float32BufferAttribute(this.col, 4)); g.setIndex(this.idx);
    g.computeBoundingSphere(); return g;
  }
}
const cyl = (r0: number, r1: number, h: number, n = 48, open = false) => new THREE.CylinderGeometry(r0, r1, h, n, 1, open), ball = (r: number, d = 64) => new THREE.SphereGeometry(r, d, d / 2), ring = (r: number, t: number, arc = Math.PI * 2) => new THREE.TorusGeometry(r, t, 16, 120, arc);
/** A flat ring lying on the water. */
const hoop = (r0: number, r1: number) => { const g = new THREE.RingGeometry(r0, r1, 72); g.rotateX(-Math.PI / 2); return g; };

/** Fins of a gate from one distance out to another. Theirs have not all lasted. */
function fins(k: Stock, side: number, m0: number, m1: number, z: number, seed: number) {
  const n = Math.round((m1 - m0) / 0.72), w = (m1 - m0) / n;
  for (let i = 0; i < n; i++) {
    const m = m0 + (i + 0.5) * w, h = 9 + 5.5 * Math.pow(Math.max(0, (m - 8) / 6), 2), old = side < 0 && Math.sin(seed * 7.7 + i * 12.9 + m) > 0.93 && m > DOOR[1];
    k.put(new THREE.BoxGeometry(w * 0.46, old ? h * 0.42 : h, 0.62), [side * m, (old ? h * 0.42 : h) / 2, z], side > 0 ? SILVER : JET, side > 0 ? FIN.chrome : FIN.matte);
  }
}

/** Everything that stays where it is, a piece at a time. `low` is for what is under the water line, which nothing reflects. */
export function* buildHall(k: Stock, low: Stock): Generator<void, void> {
  for (const s of [1, -1]) {
    const c = s > 0 ? SILVER : JET, soft = s > 0 ? PEARL : INK, fin = s > 0 ? FIN.chrome : FIN.matte, light = s > 0 ? amber : mint;
    // The edges of the causeway: a hair of light, and nothing past it.
    k.box(s * (WIDE + 0.36), s * (WIDE + 0.42), -0.02, 0.05, 11, ARENA.z + ARENA.half, light, FIN.glow);
    let was: [number, number] | null = null;
    for (let i = 0; i <= 40; i++) { const z = ARENA.z + ARENA.half - (i / 40) * (ARENA.half * 2), t = (z - ARENA.z) / ARENA.half, m = Math.max(WIDE, ARENA.wide * Math.sqrt(Math.max(0, 1 - t * t * 0.6))) + 0.39; if (was) { const dx = m - was[0], dz = z - was[1], l = Math.hypot(dx, dz); k.put(new THREE.BoxGeometry(0.06, 0.07, l + 0.03), [s * (m + was[0]) / 2, 0.015, (z + was[1]) / 2], light, FIN.glow, [0, s * Math.atan2(dx, dz), 0]); } was = [m, z]; }
    for (const [i, g] of GATES.entries()) {
      if (g.by !== 'gong') { fins(k, s, 0.35, DOOR[0], g.z, i); fins(k, s, DOOR[1], 14.2, g.z, i); }
    }
    yield;
    // The wall with a window in it, on one side. On the other, only the shape of one.
    const z = GONG.z + 2.2; k.box(s * 0.35, s * DOOR[0], 0, 9, z - 0.35, z + 0.35, c);
    if (s > 0) { k.box(DOOR[1], 14.2, 0, 9, z - 0.35, z + 0.35, c); k.put(ring(GONG.window, 0.035), [GONG.m, GONG.y, z + 0.36], amber, FIN.glow); }
    else {
      const sh = new THREE.Shape([new THREE.Vector2(-14.2, 0), new THREE.Vector2(-DOOR[1], 0), new THREE.Vector2(-DOOR[1], 9), new THREE.Vector2(-14.2, 9)]), h = new THREE.Path(); h.absarc(-GONG.m, GONG.y, GONG.window, 0, Math.PI * 2, true); sh.holes.push(h);
      k.put(new THREE.ExtrudeGeometry(sh, { depth: 0.7, bevelEnabled: false, curveSegments: 48 }), [0, 0, z - 0.35], c); k.put(ring(GONG.window, 0.035), [-GONG.m, GONG.y, z + 0.36], mint, FIN.glow);
      k.put(cyl(0.05, 0.05, 7), [-GONG.m, GONG.y + GONG.r + 3.4, GONG.z], soft); k.box(-GONG.m - 2.2, -GONG.m + 2.2, 7.4, 7.7, GONG.z - 0.15, GONG.z + 0.15, soft);
    }
    yield;
    // Your steps go up and theirs go down.
    for (let i = 0; i < LEVEL.n; i++) {
      const y = (i + 1) * STEP, z0 = LEVEL.z0 - i * LEVEL.run, z1 = LEVEL.z1 + i * LEVEL.run;
      if (s > 0) { k.box(0.06, 14, i * STEP, y, z1, z0, PEARL); for (const q of [z0, z1]) k.box(0.06, 14, y - 0.035, y + 0.004, q - 0.02, q + 0.02, amber, FIN.glow); }
      else {
        const lo = i === LEVEL.n - 1; low.box(-14, -0.06, -y - 0.02, -y, z1, z0, lo ? [0.36, 0.40, 0.41] : [0.44, 0.48, 0.49]);
        for (const q of [[z0, -1], [z1, 1]] as const) { low.box(-14, -0.06, -y, -y + STEP, q[0] - 0.01, q[0] + 0.01, INK); low.box(-14, -0.06, -y + STEP - 0.035, -y + STEP + 0.006, q[0] - 0.02, q[0] + 0.02, mint, FIN.glow); }
      }
    }
    if (s < 0) { low.box(-14.06, -14, -1.24, 0, LEVEL.z1, LEVEL.z0, INK); low.box(-0.06, 0, -1.24, 0.01, LEVEL.z1, LEVEL.z0, INK); }
    // Where there is no floor: its edges, and what little there is, which goes a long way down.
    low.box(s * 0.05, s * 14, -0.5, -0.02, VOID.z0, VOID.z0 + 0.25, soft); low.box(s * 0.05, s * 14, -0.5, -0.02, VOID.z1 - 0.25, VOID.z1, soft);
    k.box(s * 0.05, s * 14, -0.03, 0.02, VOID.z0, VOID.z0 + 0.05, light, FIN.glow); k.box(s * 0.05, s * 14, -0.03, 0.02, VOID.z1 - 0.05, VOID.z1, light, FIN.glow);
    if (s < 0) {
      for (const [a, b] of PATH) { const q = cellAt(a, b); post(low, -q.m, q.z, reach(a, b)); }
      const q = cellAt(GAP[0], GAP[1]); low.put(new THREE.BoxGeometry(1.5, 30, 1.7), [-q.m - 0.4, -17.4, q.z + 0.3], JET, FIN.matte, [0.03, 0.4, 0.05]);
    }
    yield;
    // Panes to turn, on their posts, and the lamp and the eye at either end of the light.
    k.put(cyl(0.34, 0.46, 0.5, 40), [s * BEAM.m, 0.25, BEAM.z], c, fin); k.put(hoop(1.25, 1.31), [s * BEAM.m, 0.02, BEAM.z], light, FIN.glow);
    k.box(s * 13.2, s * 14, 0, 2.6, BEAM.z - 0.6, BEAM.z + 0.6, c); k.put(ring(0.34, 0.05), [s * 13.18, BEAM.y, BEAM.z], soft, FIN.matte, [0, Math.PI / 2, 0]);
    if (s > 0) { k.put(cyl(0.3, 0.7, 0.6, 40), [BEAM.m, 0.3, BEAM.eye], SILVER, FIN.chrome); k.put(ring(0.62, 0.1), [BEAM.m, BEAM.y, BEAM.eye], SILVER, FIN.chrome); k.put(ring(0.44, 0.02), [BEAM.m, BEAM.y, BEAM.eye + 0.06], amber, FIN.glow); }
    // The table, half and half, and somewhere to sit.
    k.box(0, s * TABLE.half, 0.88, 1, TABLE.z - TABLE.long, TABLE.z + TABLE.long, c, fin); k.box(0, s * 0.5, 0, 0.88, TABLE.z - TABLE.long + 0.7, TABLE.z + TABLE.long - 0.7, soft);
    k.box(s * (TABLE.seat - 0.3), s * (TABLE.seat + 0.34), 0, 0.46, TABLE.z - 0.42, TABLE.z + 0.42, c, fin);
    k.put(cyl(0.05, 0.04, 0.1, 24), [s * 1.1, 1.05, TABLE.z - 0.55], s > 0 ? JET : SILVER, s > 0 ? FIN.matte : FIN.chrome);
    for (const p of PILLARS) { k.put(cyl(p.r, p.r, 26, 72), [s * p.m, 13, p.z], c, fin); k.put(cyl(p.r + 0.35, p.r + 0.35, 0.18, 72), [s * p.m, 0.09, p.z], soft); }
    // Walls that only one side has.
    for (const b of WALLS) if (b.side === s) { const y = Math.max(b.y0, 0); k.box(s * Math.max(b.m0, 0.1), s * Math.min(b.m1, 14), y, b.y1, b.z0, b.z1, c); if (b.y0 < 0) low.box(s * Math.max(b.m0, 0.1), s * b.m1, b.y0, 0, b.z0, b.z1, c); k.box(s * Math.max(b.m0, 0.1), s * Math.min(b.m1, 14), b.y1, b.y1 + 0.03, b.z0, b.z1, light, FIN.glow); }
    yield;
  }
  // Round the arena, a clock with no numbers on it.
  for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2 + Math.PI / 24, x = Math.sin(a) * 11, z = ARENA.z + Math.cos(a) * 11; k.put(new THREE.BoxGeometry(0.07, 0.02, i % 6 ? 0.9 : 2.2), [x, 0.012, z], x > 0 ? amber : mint, FIN.glow, [0, a, 0]); }
}
/** Something square to stand on, on something square that goes down out of sight. */
export function post(k: Stock, x: number, z: number, e = { near: CELL / 2, far: CELL / 2 }) { const s = x > 0 ? 1 : -1; k.put(new THREE.BoxGeometry(CELL - 0.16, 0.34, e.near + e.far - 0.16), [x, -0.17, z + (e.near - e.far) / 2], s > 0 ? SILVER : JET, s > 0 ? FIN.chrome : FIN.matte).put(new THREE.BoxGeometry(CELL * 0.62, 44, CELL * 0.62), [x, -22.3, z], s > 0 ? PEARL : INK, FIN.matte, [0, 0, 0]); }

/** What stands about in the distance: a pair of everything, and one of each pair not quite. */
export function* buildFar(k: Stock): Generator<void, void> {
  const P = (x: number, y: number, z: number): RGB => [x, y, z], S = FIN.chrome, M = FIN.matte;
  k.put(ball(9), P(38, 9, -34), SILVER, S).put(ball(9), P(-38, 5.4, -34), JET);
  k.put(cyl(0.01, 8, 30, 72), P(64, 15, -76), SILVER, S).put(cyl(8, 0.01, 30, 72), P(-64, 15, -76), JET); yield;
  k.put(new THREE.BoxGeometry(7, 46, 2.4), P(31, 23, -92), SILVER, S).put(new THREE.BoxGeometry(7, 31, 2.4), P(-31, 15, -92), JET, M, [0, 0, 0.09]).put(new THREE.BoxGeometry(7, 11, 2.4), P(-40, 2.6, -88), JET, M, [0.2, 0.5, 1.35]);
  k.put(ring(17, 1.5), P(52, 15, -138), SILVER, S, [0, -0.5, 0]).put(ring(17, 1.5, 4.9), P(-52, 15, -138), JET, M, [0, 0.5, -0.4]); yield;
  k.put(new THREE.BoxGeometry(13, 13, 13), P(36, 12, -178), SILVER, S, [Math.PI / 4, 0, 0.6155]).put(new THREE.BoxGeometry(13, 13, 13), P(-36, 6.5, -178), JET, M, [0, 0.35, 0]);
  for (let i = 0; i < 9; i++) { k.box(58 + i * 3, 61 + i * 3, 0, 2.4 * (i + 1), -196, -184, SILVER, S); if (i < 6) k.box(-61 - i * 3, -58 - i * 3, 0, 2.4 * (6 - i), -196, -184, JET); }
  for (let i = 0; i < 4; i++) { k.put(cyl(1.4, 2.3, 34, 4), P(27 + i * 11, 17, -222), SILVER, S, [0, Math.PI / 4, 0]); if (i !== 2) k.put(cyl(1.4, 2.3, 34, 4), P(-27 - i * 11, 17, -222), JET, M, [0, Math.PI / 4, 0]); else k.put(cyl(2.05, 2.3, 9, 4), P(-49, 4.5, -222), JET, M, [0, Math.PI / 4, 0]); } yield;
  for (let i = 0; i < 4; i++) { const r = 8 - i * 1.9, y = [8, 21.9, 31.9, 38.1][i]!; k.put(ball(r, 48), P(56, y, -282), SILVER, S); if (i !== 1) k.put(ball(r, 48), P(-56, i ? y : 8, -282), JET); }
  k.put(ring(30, 0.7), P(96, 34, -330), SILVER, S, [0.3, -0.7, 0]).put(ring(30, 0.7), P(-96, 22, -330), JET, M, [0.3, 0.7, 0]); yield;
  // Behind, for whoever looks back.
  k.put(new THREE.BoxGeometry(5, 70, 5), P(48, 35, 66), SILVER, S).put(new THREE.BoxGeometry(5, 52, 5), P(-48, 26, 66), JET); k.put(cyl(14, 14, 7, 96), P(30, 3.5, 44), SILVER, S).put(cyl(14, 14, 7, 96), P(-30, 1.6, 44), JET, M, [0.05, 0, 0.07]);
  // The one thing there is only one of. It is on the line, so half of it is anybody's.
  for (const s of [1, -1]) { const g = new THREE.SphereGeometry(96, 96, 96, s > 0 ? Math.PI / 2 : -Math.PI / 2, Math.PI); k.put(g, P(0, 74, -520), s > 0 ? [0.86, 0.88, 0.9] : [0.012, 0.015, 0.02], FIN.far); }
  k.put(ring(96.3, 0.42), P(0, 74, -520), [1, 1, 1], FIN.glow, [0, Math.PI / 2, 0]); yield;
}
/** The part of a gate that goes away. */
export function buildGate(by: Done): THREE.BufferGeometry {
  const k = new Stock(), g = GATES.find((q) => q.by === by)!, i = GATES.indexOf(g);
  for (const s of [1, -1]) if (by === 'gong') k.box(s * DOOR[0], s * DOOR[1], 0, 9, g.z - 0.35, g.z + 0.35, s > 0 ? SILVER : JET); else fins(k, s, DOOR[0], DOOR[1], g.z, i);
  return k.build();
}
/** Two rings on the water: one that is always there and one for when somebody is standing in it. */
export function buildPlate(side: number, r: number, on: boolean): THREE.BufferGeometry {
  const k = new Stock(), c = side > 0 ? amber : mint;
  if (on) k.put(cyl(r, r, 0.03, 72), [0, 0.03, 0], c.map((v) => v * 0.45) as unknown as RGB, FIN.glow); else k.put(cyl(r + 0.1, r + 0.14, 0.05, 72), [0, 0.012, 0], side > 0 ? PEARL : INK).put(hoop(r - 0.05, r + 0.02), [0, 0.042, 0], c, FIN.glow).put(hoop(r - 0.42, r - 0.4), [0, 0.042, 0], c, FIN.glow);
  return k.build();
}
/** The water itself, with the places cut out of it that have none. */
export function buildWater(): THREE.BufferGeometry {
  const far = 900, s = new THREE.Shape([new THREE.Vector2(-far, -far), new THREE.Vector2(far, -far), new THREE.Vector2(far, far), new THREE.Vector2(-far, far)]);
  const cut = (x0: number, x1: number, z0: number, z1: number) => { const h = new THREE.Path([new THREE.Vector2(x0, -z0), new THREE.Vector2(x1, -z0), new THREE.Vector2(x1, -z1), new THREE.Vector2(x0, -z1)]); s.holes.push(h); };
  cut(-14, 14, VOID.z0, VOID.z1); cut(-14, 0, LEVEL.z0, LEVEL.z1);
  const g = new THREE.ShapeGeometry(s); g.rotateX(-Math.PI / 2); return g;
}

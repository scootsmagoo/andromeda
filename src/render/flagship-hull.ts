import * as THREE from 'three';
import { TAU, clamp, lerp, type Rgb } from '../core/math';
import { Rng } from '../core/rng';
import { HALL } from './stationdeck';
import { K, Kit, type Livery, type Prof, type Ring, type Signs } from './stationkit';

/**
 * The Sovereign from outside. Bow toward -Z, up +Y, metres, origin amidships. A long armoured hull in
 * stepped plates, split by a trench of windows; a city along its spine; a keel below that holds the hangar,
 * whose door looks aft under half a kilometre of overhang.
 */

type P3 = [number, number, number];
/** Where the rooms sit: the hangar deck, bridge, garden and engine gallery, each by its own origin. */
export const DECK: P3 = [0, -140, 150], BRIDGE: P3 = [0, 300, 282], GARDEN: P3 = [0, 56, -360], REACTOR: P3 = [0, -24, 600];
export const LENGTH = 1650;

const RED: Rgb = [1, 0.07, 0.04], GREEN: Rgb = [0.1, 1, 0.35], WHITE: Rgb = [1, 0.96, 0.88], GOLD: Rgb = [0.42, 0.27, 0.04];

/** Half beam, deck height at the spine's foot, spine half width and top, belly depth and half width. */
const SECT: readonly (readonly [z: number, W: number, yu: number, sw: number, st: number, yl: number, kw: number])[] = [
  [-700, 72, 26, 24, 32, 28, 28], [-600, 96, 32, 30, 44, 34, 36], [-430, 128, 40, 40, 62, 44, 46], [-300, 156, 45, 40, 62, 50, 58], [-184, 178, 50, 44, 70, 54, 68],
  [-172, 226, 52, 46, 74, 55, 70], [0, 258, 57, 58, 88, 60, 90], [112, 272, 59, 62, 92, 62, 100], [126, 322, 60, 64, 94, 62, 104], [300, 336, 62, 72, 99, 62, 104], [428, 330, 62, 74, 100, 61, 104],
  [442, 262, 61, 74, 99, 60, 102], [548, 256, 58, 70, 95, 58, 100], [562, 296, 57, 68, 92, 56, 98], [700, 282, 50, 60, 82, 50, 90],
];
function sect(z: number) {
  let i = 1;
  while (i < SECT.length - 1 && z > SECT[i]![0]) i++;
  const a = SECT[i - 1]!, b = SECT[i]!, t = clamp((z - a[0]) / (b[0] - a[0]), 0, 1);
  return { W: lerp(a[1], b[1], t), yu: lerp(a[2], b[2], t), sw: lerp(a[3], b[3], t), st: lerp(a[4], b[4], t), yl: lerp(a[5], b[5], t), kw: lerp(a[6], b[6], t) };
}
const around = (r: [number, number][]): [number, number][] => [...r, ...r.map(([x, y]) => [-x, y] as [number, number]).reverse()];
/** The hull's outline at one station, clockwise from the top right. */
function hullAt(z: number): [number, number][] {
  const { W, yu, sw, st, yl, kw } = sect(z);
  return around([[sw - 5, st], [sw, st - 4], [sw + 3, yu], [W * 0.84, yu * 0.44], [W, 11], [W - 16, 8], [W - 16, -9], [W, -12], [W * 0.8, -yl * 0.72], [kw, -yl]]);
}
/** The keel: half width and lowest point. Its windows line up with the concourse. */
const KEEL: readonly (readonly [z: number, w: number, yb: number])[] = [[-600, 9, -58], [-430, 42, -104], [-240, 66, -152], [-60, 74, -160], [-46, 90, -162], [14, 108, -163], [26, 108, -163], [256, 108, -163]];
function keelAt(z: number): [number, number][] {
  let i = 1;
  while (i < KEEL.length - 1 && z > KEEL[i]![0]) i++;
  const a = KEEL[i - 1]!, b = KEEL[i]!, t = clamp((z - a[0]) / (b[0] - a[0]), 0, 1), w = lerp(a[1], b[1], t), yb = lerp(a[2], b[2], t), top = lerp(-26, -44, clamp((z + 600) / 200, 0, 1)), y = (v: number) => lerp(top, yb, (v + 44) / -119);
  return around([[w, top], [w, y(-126.6)], [w, y(-141)], [w - Math.min(18, w * 0.4), yb]]);
}
const rings = (at: (z: number) => [number, number][], zs: readonly number[]): Ring[] => zs.map((z) => at(z).map(([x, y]) => [x, y, z] as Ring[0]));

/** Signed distance to a closed outline. */
function outline(p: readonly [number, number][], x: number, y: number) {
  let d = Infinity, inside = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [ax, ay] = p[j]!, [bx, by] = p[i]!, ex = bx - ax, ey = by - ay, wx = x - ax, wy = y - ay, t = clamp((wx * ex + wy * ey) / (ex * ex + ey * ey || 1), 0, 1);
    d = Math.min(d, (wx - ex * t) ** 2 + (wy - ey * t) ** 2);
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside;
  }
  return Math.sqrt(d) * (inside ? -1 : 1);
}
/** Outline run between two stations, as a distance. */
function prism(at: (z: number) => [number, number][], z0: number, z1: number, x: number, y: number, z: number) {
  const a = outline(at(clamp(z, z0, z1)), x, y), b = Math.max(z0 - z, z - z1);
  return Math.hypot(Math.max(a, 0), Math.max(b, 0)) + Math.min(Math.max(a, b), 0);
}
type Box = readonly [P3, P3];
const boxGap = ([a, b]: Box, x: number, y: number, z: number) => {
  const dx = Math.max(a[0] - x, x - b[0]), dy = Math.max(a[1] - y, y - b[1]), dz = Math.max(a[2] - z, z - b[2]);
  return Math.hypot(Math.max(dx, 0), Math.max(dy, 0), Math.max(dz, 0)) + Math.min(Math.max(dx, dy, dz), 0);
};

export class ShipHull {
  /** Shape that reads from any distance; fittings within 40 km; small stuff close by. */
  readonly main = new Kit();
  readonly mid = new Kit();
  readonly detail = new Kit();
  readonly lamps: { p: P3; size: number; c: Rgb; blink: number }[] = [];
  readonly floods: { p: P3; c: Rgb; w: number }[] = [];
  readonly engines: { p: P3; r: number }[] = [];
  readonly turrets: P3[] = [];
  readonly guns: P3[] = [];
  /** Doors small craft leave by, with the way they face. */
  readonly bays: { p: P3; d: P3 }[] = [];
  /** Points on the skin where a fire could take hold, with the way out. */
  readonly sores: { p: P3; n: P3 }[] = [];
  private boxes: Box[] = [];
  private rng: Rng;

  constructor(readonly L: Livery, readonly signs: Signs, readonly name: string, seed: number) {
    this.rng = new Rng(seed);
  }

  *build(): Generator<void, void> {
    this.core();
    yield;
    this.plates();
    yield;
    this.keel();
    yield;
    this.prow();
    this.stern();
    yield;
    this.city();
    yield;
    this.tower();
    yield;
    this.batteries();
    yield;
    this.lights();
    this.trench();
    yield;
    this.crust();
  }

  private lamp(p: P3, size: number, c: Rgb, blink = 0) { this.lamps.push({ p, size, c, blink }); }

  /** A point on the upper or lower deck: `t` runs from the spine's foot to the shoulder. */
  private skin(z: number, t: number, s: number, h = 0, under = false): { p: P3; n: THREE.Vector3 } {
    const o = hullAt(z), a = under ? o[9]! : o[2]!, b = under ? o[8]! : o[3]!, o2 = hullAt(z + 4), a2 = under ? o2[9]! : o2[2]!, b2 = under ? o2[8]! : o2[3]!;
    const x = lerp(a[0], b[0], t), y = lerp(a[1], b[1], t);
    const n = new THREE.Vector3(b[0] - a[0], b[1] - a[1], 0).cross(new THREE.Vector3(lerp(a2[0], b2[0], t) - x, lerp(a2[1], b2[1], t) - y, 4)).normalize();
    if (n.y < 0 !== under) n.negate();
    n.x *= s;
    return { p: [x * s + n.x * h, y + n.y * h, z + n.z * h], n };
  }

  private core() {
    const { main: k, L } = this, zs = [...SECT.map((q) => q[0]), -650, -520, -416, -304, -90, 60, 210, 370, 495, 630].sort((a, b) => a - b), r = rings(hullAt, zs);
    k.mat(L.main, K.hull, 1).loft(r, {
      crease: 0.35,
      paint: (i, j) => {
        const q = Math.min(j, 18 - j), z = zs[i]!;
        // The garden's roof is glass, set into the spine.
        if (j === 19) return !(z >= -416 && z < -304);
        if (q === 1) k.mat(L.main, K.windows, 3);
        else if (q === 5) k.mat(L.main, K.windows, 5);
        else if (q === 4 || q === 6) k.mat(L.dark, K.hull, 7);
        else if (q >= 8 || j === 9) k.mat(L.alt, K.hull, 9);
        else if (q === 3 || q === 7) k.mat(L.main, K.hull, 11);
        return undefined;
      },
    });
  }

  /** Slabs of armour laid over the decks with gaps between them. */
  private plates() {
    const { main: k, L, rng } = this;
    const runs: [number, number][] = [[-690, -606], [-598, -520], [-512, -436], [-426, -308], [-298, -190], [-166, -88], [-80, 4], [12, 106], [132, 214], [222, 304], [312, 422], [448, 542], [568, 634], [640, 696]];
    runs.forEach(([z0, z1], i) => {
      for (const s of [1, -1]) for (const under of [false, true]) {
        const lanes: [number, number][] = i < 4 ? [[0.08, 0.97]] : i % 3 === 0 ? [[0.05, 0.36], [0.4, 0.97]] : i % 3 === 1 ? [[0.05, 0.62], [0.66, 0.97]] : [[0.05, 0.3], [0.34, 0.68], [0.72, 0.97]];
        lanes.forEach(([t0, t1], q) => {
          const h = 3 + ((i * 5 + q * 3) % 4), skew = q === lanes.length - 1 ? 9 : 0, ring = (z: number, e: number): Ring => [[t0, -1], [t0 + 0.012, h - e], [t1 - 0.03, h - e], [t1, -1]].map(([t, y]) => this.skin(z + (t! > 0.6 ? skew * 0.5 : 0), t!, s, y!, under).p);
          const trim = q === 0 && i % 4 === 2 && !under;
          k.mat(trim ? L.trim : under ? L.alt : (i + q) % 5 === 0 ? L.alt : L.main, K.hull, i * 3 + q);
          k.loft([ring(z0, h), ring(z0 + 3, 0), ring((z0 + z1) / 2, 0), ring(z1 - 3, 0), ring(z1, h)], { crease: 0.3 });
          if (!under && i > 1) this.sores.push({ p: this.skin((z0 + z1) / 2 + rng.range(-20, 20), (t0 + t1) / 2, s, h).p, n: [0, 1, 0] });
        });
      }
    });
    // Coaming round the garden and a crest line down the spine.
    for (const s of [-1, 1]) k.mat(L.trim, K.hull, 5).box(s * 37, 61, -360, 4, 4, 120, 1);
    for (const z of [-419, -301]) k.box(0, 61, z, 78, 4, 5, 1);
    for (const [z0, z1] of [[-690, -470], [-296, -190]] as const) k.mat(L.alt, K.hull, 8).loft([z0, z0 + 6, z1 - 6, z1].map((z, i) => { const y = sect(z).st, h = i % 3 ? 7 : 0; return [[-9, y - 1, z], [-6, y + h, z], [6, y + h, z], [9, y - 1, z]] as Ring; }), { crease: 0.3 });
  }

  private keel() {
    const { main: k, L, signs } = this, zs = KEEL.map((q) => q[0]), O = DECK;
    k.mat(L.main, K.hull, 21).loft(rings(keelAt, zs), {
      crease: 0.35, caps: [true, false],
      paint: (i, j) => {
        if (j === 7) return false;
        if (j === 1 && zs[i]! >= 26) return false; // The promenade looks out here.
        if (j === 1 || j === 5) k.mat(L.main, K.windows, 23);
        else if (j === 2 || j === 3 || j === 4) k.mat(L.alt, K.hull, 24);
        return undefined;
      },
    });
    // Aft face, with the hangar door in it.
    const z = 256, W = 108;
    k.mat(L.main, K.windows, 26);
    k.quad([54, -106, z], [W, -106, z], [W, -44, z], [54, -44, z]);
    k.quad([-W, -106, z], [-54, -106, z], [-54, -44, z], [-W, -44, z]);
    k.mat(L.main, K.hull, 27);
    k.quad([54, -145, z], [W, -145, z], [W, -106, z], [54, -106, z]);
    k.quad([-W, -145, z], [-54, -145, z], [-54, -106, z], [-W, -106, z]);
    k.quad([-54, -106, z], [54, -106, z], [54, -44, z], [-54, -44, z]);
    k.mat(L.alt, K.hull, 28).quad([-W + 18, -163, z], [W - 18, -163, z], [W, -145, z], [-W, -145, z]);
    k.at(...O, () => {
      const lit: Rgb = [1, 0.8, 0.5];
      for (const s of [-1, 1]) {
        k.mat(L.alt, K.hull, 29).box(s * 57.5, -4, 99, 11, 44, 22, 1.6);
        k.mat(GOLD, K.hazard).box(s * 52.2, 0, 105, 1, 32, 10, 0.2);
        for (let i = 0; i < 8; i++) k.glow(i % 2 ? L.light : WHITE, 12).box(s * 54.4, 2 + i * 3.8, 110.1, 1.4, 2, 0.6, 0.2);
        k.glow(GREEN, 9).box(s * 60, 10, 110.1, 1.6, 14, 0.5, 0.2);
      }
      k.mat(L.alt, K.hull, 30).box(0, 32, 99, 126, 13, 24, 1.8);
      k.mat(GOLD, K.hazard).box(0, 31, 106, 104, 1.2, 8, 0.2);
      for (let i = -6; i <= 6; i++) k.glow(WHITE, 16).box(i * 8, 30.8, 108, 3, 0.3, 1.2, 0.1);
      k.at(0, 38.8, 111.2, () => k.text(signs, this.name, 0, 0, 0, 7, lit, 9, 100));
      k.mat([0.15, 0.155, 0.165], K.deck).box(0, -5, 119.8, 110, 4.99, 60.4, 0.02);
      k.mat(L.alt, K.hull, 31).box(0, -16, 122, 96, 11, 52, 4);
      k.mat([0.42, 0.28, 0.04], K.hazard).box(0, -3.4, 150.2, 110, 3.6, 0.6, 0.1);
      for (const s of [-1, 1]) k.box(s * 55.2, -3.4, 126.5, 0.6, 3.6, 47, 0.1);
      k.mat([0.5, 0.31, 0.04], K.paint).quad([-0.3, 0.015, 149], [0.3, 0.015, 149], [0.3, 0.015, 90], [-0.3, 0.015, 90]);
    });
    // Her name along both sides of the keel, and lips over and under the long window.
    for (const s of [-1, 1]) k.at(s * 108.5, -92, 140, () => k.text(signs, this.name, 0, 0, 0, 26, [1, 0.86, 0.62], 5, 210), (s * Math.PI) / 2);
    for (const y of [-125.8, -142.6]) for (const s of [-1, 1]) k.mat(L.trim, K.hull, 32).box(s * 108.6, y, 141, 2.4, 1.4, 232, 0.4);
    // Launch slots for the fighters, forward in the keel's cheeks.
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) {
      const bz = -215 + i * 38, w = keelAt(bz)[0]![0], d: P3 = [s, -0.15, -0.35];
      k.at(s * (w - 2), -116, bz, () => { k.mat(L.alt, K.hull, 33).box(0, -8, 0, 12, 18, 27, 2); k.mat(L.dark, K.metal).box(s * 4, -5, 0, 5, 12, 21, 0.5); k.glow(L.light, 6).box(s * 5.4, -5.6, 0, 2, 0.5, 21); k.glow([1, 0.6, 0.25], 5).box(s * 5.4, 7.2, 0, 2, 0.4, 21); });
      this.bays.push({ p: [s * (w + 12), -117, bz], d });
      this.lamp([s * (w + 7), -106, bz + 12], 7, L.light, 2 + i * 0.2);
    }
  }

  /** A split bow: a long upper blade, a short ram below, and the great gun between. */
  private prow() {
    const { main: k, L } = this, blade = (z: number, w: number, y0: number, y1: number): Ring => [[w, (y0 + y1) / 2 - 1, z], [w * 0.55, y0, z], [-w * 0.55, y0, z], [-w, (y0 + y1) / 2 - 1, z], [-w * 0.4, y1, z], [w * 0.4, y1, z]];
    k.mat(L.main, K.hull, 41).loft([blade(-704, 71, 9, 32), blade(-740, 60, 10, 30), blade(-800, 36, 12, 24), blade(-850, 12, 14, 18)], { crease: 0.3 });
    k.mat(L.alt, K.hull, 42).loft([blade(-704, 62, -28, -8), blade(-740, 48, -27, -9), blade(-790, 14, -20, -12)], { crease: 0.3 });
    for (const s of [-1, 1]) { k.mat(L.trim, K.hull, 43).toward([s * 66, 21, -716], [s * 14, 17, -846], (l) => k.box(0, 0, 0, 1.6, l, 5, 0.4)); }
    k.mat(L.steel, K.metal);
    k.at(0, 0, -690, () => {
      k.lathe([[8, 0], [8, 30], [6.4, 34], [6.4, 84], [8.4, 88], [8.4, 104], [6.6, 108], [6.6, 128], [5, 128], [4.6, 100]] as Prof[], 20);
      k.glow([0.45, 0.75, 1], 10, K.engine).lathe([[4.8, 104], [0, 100]], 20);
      for (let i = 0; i < 5; i++) k.glow([0.45, 0.75, 1], 5, K.engine).lathe([[6.7, 42 + i * 8], [6.7, 43.4 + i * 8]], 20);
    }, 0, -Math.PI / 2);
    this.guns.push([0, 0, -822]);
    this.turrets.push([0, 0, -760]);
    this.boxes.push([[-60, 10, -740], [60, 31, -700]], [[-36, 12, -800], [36, 25, -740]], [[-12, 13, -850], [12, 19, -800]], [[-50, -28, -750], [50, -8, -700]], [[-9, -9, -818], [9, 9, -700]]);
  }

  private stern() {
    const { main: k, L } = this, nozzle = (x: number, y: number, r: number, z0: number, l: number) => {
      k.at(x, y, z0, () => {
        k.mat(L.alt, K.hull, x + 90).lathe([[r * 0.96, -70], [r * 1.16, -40], [r * 1.16, l * 0.35], [r * 1.02, l * 0.45]], 32);
        k.mat(L.steel, K.metal).lathe([[r * 1.02, l * 0.45], [r * 1.05, l], [r * 0.95, l], [r * 0.82, l * 0.5], [r * 0.6, l * 0.38]], 32);
        for (let i = 0; i < 12; i++) k.at(0, 0, 0, () => k.mat(L.dark, K.metal).box(r * 1.07, l * 0.45, 0, r * 0.09, l * 0.5, r * 0.12), (i / 12) * TAU);
        for (let i = 0; i < 3; i++) k.glow([0.35, 0.62, 1], 1.6, K.engine).lathe([[r * (0.86 + i * 0.03), l * (0.62 + i * 0.13)], [r * (0.85 + i * 0.03), l * (0.59 + i * 0.13)]], 32);
        k.glow([0.42, 0.7, 1], 15, K.engine).lathe([[r * 0.66, l * 0.44], [r * 0.3, l * 0.38]], 32);
        k.glow([0.85, 0.93, 1], 26, K.engine).lathe([[r * 0.3, l * 0.38], [0, l * 0.36]], 32);
      }, 0, Math.PI / 2);
      this.engines.push({ p: [x, y, z0 + l * 0.8], r });
      this.boxes.push([[x - r * 1.1, y - r * 1.1, z0 - 40], [x + r * 1.1, y + r * 1.1, z0 + l]]);
    };
    nozzle(0, 14, 46, 694, 96);
    for (const s of [-1, 1]) { nozzle(s * 108, 2, 38, 694, 84); nozzle(s * 196, -4, 28, 690, 70); }
    for (const s of [-1, 1]) for (const [x, y] of [[56, 54], [56, -34], [156, 32], [156, -36]] as const) k.at(s * x, y, 690, () => { k.mat(L.steel, K.metal).lathe([[10, 0], [10, 14], [12, 34], [10.6, 34], [7, 16]], 18); k.glow([0.42, 0.7, 1], 13, K.engine).lathe([[7.6, 17], [0, 15]], 18); }, 0, Math.PI / 2);
    // Shrouds over and under, so she is armoured to the last metre.
    for (const s of [-1, 1]) {
      k.mat(L.main, K.hull, 51).loft([[610, 0], [622, 6], [742, 6], [752, 0]].map(([z, h]) => [[s * 60, 58, z], [s * 64, 66 + h!, z], [s * 236, 40 + h!, z], [s * 246, 30, z]] as unknown as Ring), { crease: 0.3 });
      k.mat(L.alt, K.hull, 52).loft([[610, 0], [622, 5], [722, 5], [732, 0]].map(([z, h]) => [[s * 40, -46, z], [s * 44, -50 - h!, z], [s * 226, -42 - h!, z], [s * 236, -34, z]] as unknown as Ring), { crease: 0.3 });
      k.mat(L.trim, K.hull, 53).loft([[600, 10], [680, 34], [762, 64], [790, 66]].map(([z, h]) => [[s * 252, 8, z], [s * 256, 18 + h!, z! + 12], [s * 261, 18 + h!, z! + 12], [s * 268, 8, z]] as unknown as Ring), { crease: 0.3 });
      k.loft([[610, 8], [690, 24], [750, 42], [772, 44]].map(([z, h]) => [[s * 252, -8, z], [s * 256, -16 - h!, z! + 10], [s * 260, -16 - h!, z! + 10], [s * 266, -8, z]] as unknown as Ring), { crease: 0.3 });
      this.lamp([s * 259, 86, 800], 26, s > 0 ? GREEN : RED);
    }
  }

  private city() {
    const { main: k, mid, L, rng } = this;
    const terrace = (hx: number, y0: number, y1: number, z0: number, z1: number, seed: number) => {
      k.mat(L.main, K.windows, seed).loft([[y0, 0], [y1 - 5, 0], [y1, 4]].map(([y, i]) => [[hx - i!, y, z0 + 24 + i!], [hx - i!, y, z1 - i!], [-hx + i!, y, z1 - i!], [-hx + i!, y, z0 + 24 + i!], [-hx + 20, y, z0 + i!], [hx - 20, y, z0 + i!]] as unknown as Ring), { crease: 0.3, caps: [false, true] });
      this.boxes.push([[-hx, y0, z0], [hx, y1, z1]]);
      k.mat(L.trim, K.hull, seed).box(0, y1 - 9, (z0 + z1) / 2 + 14, hx * 2 + 1.6, 2, z1 - z0 - 30, 0.4);
    };
    terrace(60, 86, 122, 104, 640, 61);
    terrace(47, 120, 150, 172, 560, 62);
    terrace(36, 148, 184, 240, 470, 63);
    const free = (x: number, z: number, y: number) => !(Math.abs(x) < 26 && z > 270 && z < 430 && y > 120);
    // Blocks of quarters, workshops and stores, taller toward the tower.
    const block = (x: number, y: number, z: number, w: number, d: number, h: number, i: number) => {
      const kit = h > 16 ? k : mid;
      kit.mat(rng.chance(0.75) ? L.main : L.alt, K.windows, i).box(x, y - 6, z, w, h + 6, d, 1.2);
      if (h > 22) { kit.mat(L.main, K.windows, i + 0.5).box(x + rng.range(-2, 2), y + h, z, w * 0.66, h * rng.range(0.25, 0.6), d * 0.66, 1); this.boxes.push([[x - w / 2, y - 6, z - d / 2], [x + w / 2, y + h, z + d / 2]]); }
      if (rng.chance(0.5)) mid.mat(L.steel, K.metal).lathe([[0.5, 0], [0.2, h * 0.7 + 8]].map(([r, yy]) => [r!, yy!] as Prof), 5);
    };
    let n = 0;
    const row = (y: (z: number) => number, x: (z: number) => number, z0: number, z1: number, hi: number, w: number) => {
      for (let z = z0; z < z1; ) {
        const d = rng.range(12, 30), near = Math.exp(-(((z - 330) / 260) ** 2)), h = rng.range(6, 14) + hi * near * rng.range(0.3, 1);
        for (const s of [-1, 1]) if (free(x(z), z, y(z) + 1)) block(s * x(z + d / 2), y(z + d / 2), z + d / 2, w * rng.range(0.75, 1), d * 0.86, h, n++);
        z += d + rng.range(1.5, 5);
      }
    };
    row((z) => sect(z).st, (z) => sect(z).sw * 0.68, -176, 100, 12, 19);
    row((z) => sect(z).st, (z) => sect(z).sw * 0.27, -170, 92, 20, 16);
    row(() => 122, () => 53.5, 140, 632, 10, 10);
    row(() => 150, () => 41, 205, 552, 12, 8.5);
    row(() => 122, () => 26, 566, 636, 14, 30);
    row(() => 150, () => 20, 480, 556, 30, 24);
    row(() => 184, () => 28, 246, 466, 22, 11);
    row((z) => this.skin(z, 0.1, 1).p[1], (z) => this.skin(z, 0.1, 1).p[0], -160, 690, 16, 17);
    row((z) => this.skin(z, 0.25, 1).p[1] + 4, (z) => this.skin(z, 0.25, 1).p[0], 40, 540, 6, 20);
    // Aft of the tower, two radiator sails.
    for (const s of [-1, 1]) {
      k.mat([0.42, 0.42, 0.42], K.radiator, 70 + s).loft([[478, 0], [540, 40], [600, 40], [612, 12]].map(([z, h]) => [[s * 36, 122, z], [s * (40 + h! * 0.5), 150 + h!, z! + 12], [s * (42 + h! * 0.5), 150 + h!, z! + 12], [s * 40, 122, z]] as unknown as Ring), { crease: 0.3 });
    }
  }

  private tower() {
    const { main: k, mid, L } = this;
    const leaf = (y: number, hx: number, hz: number, zc: number): Ring => [[hx * 0.35, y, zc - hz], [hx, y, zc - hz * 0.55], [hx, y, zc + hz * 0.5], [hx * 0.3, y, zc + hz], [-hx * 0.3, y, zc + hz], [-hx, y, zc + hz * 0.5], [-hx, y, zc - hz * 0.55], [-hx * 0.35, y, zc - hz]];
    k.mat(L.main, K.windows, 81).loft([leaf(180, 30, 78, 352), leaf(204, 24, 66, 352), leaf(212, 19, 56, 352), leaf(292, 15, 46, 350), leaf(322, 14, 44, 352)], { crease: 0.3 });
    k.mat(L.alt, K.hull, 82).loft([leaf(322, 13, 42, 354), leaf(348, 9, 36, 362), leaf(396, 4, 22, 378), leaf(420, 1.4, 10, 390)], { crease: 0.3 });
    // The bridge: a crescent of glass slung forward of the tower.
    const cut = (x: number): Ring => {
      const e = Math.max(0, Math.abs(x) - 22), q = 1 - e * 0.0125, dz = e * 0.62, P = (y: number, z: number): Ring[0] => [x, 307 + (y - 307) * q, 300 + (z - 300) * q + dz];
      return [P(300.2, 263.3), P(311.8, 257.5), P(317, 264), P(319, 304), P(297, 314), P(293.5, 276)];
    }, xs = [-64, -44, -28, -21.4, 21.4, 28, 44, 64];
    k.mat(L.main, K.hull, 83).loft(xs.map(cut), { crease: 0.3, paint: (i, j) => { if (j === 0) { if (i === 3) return false; k.mat(L.main, K.windows, 84); } return undefined; } });
    k.mat(L.trim, K.hull, 85).loft(xs.map((x) => cut(x).slice(1, 3).flatMap((p, i) => (i ? [[p[0], p[1] + 1.4, p[2]], [p[0], p[1] - 1, p[2] + 2]] : [[p[0], p[1] - 0.4, p[2] + 1.6], [p[0], p[1] + 0.6, p[2] - 1.6]])) as Ring), { crease: 0.3 });
    for (const s of [-1, 1]) {
      // Shoulders carrying the crescent, and sensor domes at its tips.
      k.mat(L.main, K.windows, 86).loft([[262, 14, 330], [280, 19, 312], [297, 26, 300]].map(([y, x, z]) => [[s * 6, y, z], [s * x!, y, z! + 4], [s * x!, y, 372], [s * 6, y, 372]] as unknown as Ring), { crease: 0.3 });
      mid.mat(L.alt, K.hull, 87).ball(s * 64, 312, 330, 7, 16, 6);
      mid.mat(L.steel, K.metal).rod([s * 64, 316, 330], [s * 66, 352, 336], 0.8, 6, 0.2);
      this.lamp([s * 66, 353, 336], 20, s > 0 ? GREEN : RED, 0.4);
      for (let i = 0; i < 5; i++) mid.mat(L.steel, K.metal).rod([s * 9, 340 + i * 13, 366 + i * 3], [s * (30 - i * 4), 344 + i * 13, 372 + i * 3], 0.7, 5, 0.25);
    }
    this.boxes.push([[-24, 180, 300], [24, 300, 400]], [[-15, 300, 306], [15, 350, 396]], [[-6, 350, 340], [6, 418, 400]], [[-30, 294, 260], [30, 318, 312]], [[-64, 298, 290], [-28, 316, 334]], [[28, 298, 290], [64, 316, 334]]);
    this.lamp([0, 422, 391], 34, RED, 1.4);
    k.glow(L.light, 8).box(0, 291.8, 290, 30, 0.5, 26);
  }

  /** Three great turrets on the foredeck, eight a side, and a scatter of light guns. */
  private batteries() {
    const { main: k, mid, L } = this;
    const turret = (p: P3, s: number, ry: number, tilt = 0) => {
      const m = new THREE.Matrix4().compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, tilt, 'ZYX')), new THREE.Vector3(1, 1, 1));
      k.in(m, () => {
        k.mat(L.alt, K.hull, 91).lathe([[8.4 * s, -3 * s], [8.4 * s, 2.4 * s], [7.4 * s, 3 * s], [0, 3 * s]], 20);
        k.mat(L.main, K.hull, 92).loft([[3, 6.6, -9, 9], [6, 6.8, -10, 9.4], [9.4, 5.4, -5.5, 8.4]].map(([y, x, z0, z1]) => [[x! * s, y! * s, z0! * s * 0.7], [x! * s * 0.6, y! * s, z0! * s], [-x! * s * 0.6, y! * s, z0! * s], [-x! * s, y! * s, z0! * s * 0.7], [-x! * s, y! * s, z1! * s], [x! * s, y! * s, z1! * s]] as Ring), { crease: 0.3 });
        k.mat(L.trim, K.hull, 93).box(0, 9.3 * s, 3 * s, 7 * s, 0.7 * s, 7 * s, 0.2 * s);
        for (const x of [-3.2, 0, 3.2]) {
          k.mat(L.steel, K.metal).rod([x * s, 6 * s, -7 * s], [x * s, 7.6 * s, -28 * s], 0.86 * s, 9, 0.62 * s);
          k.mat(L.dark, K.metal).rod([x * s, 7.4 * s, -25.6 * s], [x * s, 7.7 * s, -29 * s], 0.95 * s, 9, 0.95 * s);
          this.guns.push(new THREE.Vector3(x * s, 7.8 * s, -30 * s).applyMatrix4(m).toArray());
        }
      });
      this.turrets.push(new THREE.Vector3(0, 6 * s, 0).applyMatrix4(m).toArray());
      this.boxes.push([[p[0] - 9 * s, p[1] - 2, p[2] - 12 * s], [p[0] + 9 * s, p[1] + 10 * s, p[2] + 10 * s]]);
    };
    for (const [z, up] of [[-655, 6], [-590, 13], [-515, 20]] as const) {
      const y = sect(z).st;
      k.mat(L.alt, K.hull, 94).at(0, y - 3, z, () => k.lathe([[19, 0], [18, up], [0, up]], 24));
      turret([0, y - 3 + up, z], 1.7, 0);
    }
    for (const z of [-470, -350, -235, -110, 40, 180, 270, 385]) for (const s of [-1, 1]) {
      const q = this.skin(z, 0.8, s, 5), out = Math.abs(q.p[0]);
      turret([q.p[0], q.p[1], q.p[2]], z < -200 ? 1 : 1.25, -s * clamp(0.25 + (z + 470) / 1100, 0, 1), -s * Math.atan2(sect(z).yu * 0.56, out) * 0.8);
    }
    for (let i = 0; i < 44; i++) {
      const s = i % 2 ? 1 : -1, z = -640 + Math.floor(i / 2) * 58, under = i % 4 > 1, t = 0.5, q = this.skin(z, t, s, 5, under);
      mid.in(new THREE.Matrix4().compose(new THREE.Vector3(...q.p), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), q.n), new THREE.Vector3(1, 1, 1)), () => {
        mid.mat(L.alt, K.hull, i).lathe([[3.2, -1], [3.2, 1.6], [2.4, 3], [0, 3.6]], 12);
        for (const x of [-0.8, 0.8]) mid.mat(L.steel, K.metal).rod([x, 2.4, 0], [x + s * 2.5, 4.4, -7], 0.28, 5);
      });
    }
  }

  private lights() {
    const { main: k, L } = this;
    this.lamp([0, 18, -852], 30, WHITE, 0.3);
    for (const s of [-1, 1]) {
      this.lamp([s * 338, 4, 300], 34, s > 0 ? GREEN : RED);
      this.lamp([s * 228, 4, -170], 24, s > 0 ? GREEN : RED);
      this.lamp([s * 338, 4, 420], 26, WHITE, 0.62);
      this.lamp([s * 55, -139.5, 300], 14, s > 0 ? GREEN : RED);
      // A lane of lights under the overhang, running toward the hangar.
      for (let i = 0; i < 16; i++) { const z = 300 + i * 26, x = s * 62; k.mat(L.steel, K.metal).rod([x, -56, z], [x, -72, z], 0.6, 5); this.lamp([x, -73, z], 11, s > 0 ? [0.3, 1, 0.5] : [1, 0.3, 0.15], 2 + ((i * 0.09) % 1)); }
      for (let i = 0; i < 13; i++) this.lamp([s * (sect(-690 + i * 60).sw + 4), sect(-690 + i * 60).yu + 6, -690 + i * 60], 7, L.light);
    }
    for (let i = 0; i < 9; i++) k.glow([1, 0.8, 0.55], 9).box(0, -62.6, 300 + i * 44, 60, 0.6, 3);
    const warm: Rgb = [1, 0.84, 0.62], f = (p: P3, c: Rgb, power: number, w: number) => this.floods.push({ p, c: [c[0] * power, c[1] * power, c[2] * power], w });
    f([0, -84, 300], warm, 13, 40);
    f([0, -112, 296], warm, 11, 26);
    for (const s of [-1, 1]) { f([s * 170, -118, 140], warm, 9, 60); f([s * 60, 214, 300], warm, 8, 46); }
    f([0, 118, -40], warm, 6, 44);
    f([0, 336, 250], warm, 5, 34);
  }

  /** Ribs, pipes and light strips in the window trench. */
  private trench() {
    const { mid: k, L, rng } = this;
    for (const s of [-1, 1]) for (let z = -684; z < 690; z += 14) {
      const W = sect(z).W, big = Math.round((z + 684) / 14) % 4 === 0;
      if (Math.abs(sect(z + 8).W - sect(z - 8).W) > 12) continue;
      k.mat(big ? L.alt : L.steel, big ? K.hull : K.metal, z).box(s * (W - 13), -10, z, big ? 9 : 5, 19, big ? 4 : 1.4, 0.4);
      if (rng.chance(0.4)) k.mat(L.main, K.windows, z).box(s * (W - 14), -9.6, z + 7, 9, rng.range(5, 12), 8, 0.5);
      if (big) k.glow(rng.chance(0.7) ? [1, 0.78, 0.5] : L.light, 8).box(s * (W - 5), 9.6, z, 1.4, 0.5, 9);
    }
  }

  private crust() {
    const { detail: k, L, rng } = this, m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1);
    const bit = (p: P3, n: THREE.Vector3, i: number) => {
      const s = 1.6 + 8 * rng.next() ** 3, r = rng.next(), c = rng.pick([L.steel, L.dark, L.alt, L.main, L.main]);
      k.in(m.compose(new THREE.Vector3(...p), q.setFromUnitVectors(up, n), one), () => {
        if (r < 0.62) k.mat(c, rng.chance(0.5) ? K.hull : K.metal, i).box(0, -0.4, 0, s * rng.range(0.6, 1.6), s * rng.range(0.25, 0.7) + 0.4, s * rng.range(0.6, 2));
        else if (r < 0.8) k.mat(c, K.metal, i).lathe([[s * 0.35, -0.4], [s * 0.35, s * 0.5], [0, s * 0.62]], 10);
        else { k.mat(L.steel, K.metal); for (const x of [0, 0.35]) k.box(x * s, 0, 0, s * 0.14, s * 0.18, s * rng.range(3, 7)); }
      });
    };
    for (let i = 0; i < 1900; i++) {
      const z = rng.range(-695, 695), a = this.skin(z, rng.range(0.03, 0.97), rng.chance(0.5) ? 1 : -1, rng.range(0, 5), rng.chance(0.4));
      if (Math.abs(sect(z + 8).W - sect(z - 8).W) < 12) bit(a.p, a.n, i);
    }
    for (let i = 0; i < 260; i++) { const z = rng.range(-180, 104), { sw, st } = sect(z); bit([rng.range(-sw + 6, sw - 6), st, z], up, i); }
    for (let i = 0; i < 320; i++) { const t = rng.int(0, 2), hx = [58, 45, 34][t]!; bit([rng.range(-hx, hx), [122, 150, 184][t]!, rng.range([130, 200, 262][t]!, [632, 552, 462][t]!)], up, i); }
    for (let i = 0; i < 300; i++) bit([rng.range(-86, 86), -sect(500).yl + 1, rng.range(262, 640)], new THREE.Vector3(0, -1, 0), i);
    for (let i = 0; i < 200; i++) bit([rng.range(-88, 88), -163, rng.range(-40, 250)], new THREE.Vector3(0, -1, 0), i);
  }

  /** Metres from the skin, ship axes: negative inside. The hangar counts as solid here. */
  gap(x: number, y: number, z: number): number {
    // Far off, a box will do.
    const far = boxGap([[-340, -165, -852], [340, 420, 800]], x, y, z);
    if (far > 400) return far;
    let d = Math.min(prism(hullAt, -700, 700, x, y, z), prism(keelAt, -600, 256, x, y, z), boxGap([[-55, -156, 256], [55, -140, 300]], x, y, z));
    for (const b of this.boxes) d = Math.min(d, boxGap(b, x, y, z));
    return d;
  }
  /** The same with the hangar open for whoever is flying in. */
  clearance(x: number, y: number, z: number): number {
    const lx = x - DECK[0], ly = y - DECK[1], lz = z - DECK[2];
    const open = Math.min(HALL.open - Math.abs(lx), ly, HALL.lintel - ly), aft = lz - 150;
    if (open > 0 && lz > HALL.back && lz < 156) return Math.max(0.5, Math.min(open, lz - HALL.back)) + Math.max(aft, 0);
    return this.gap(x, y, z);
  }
}

import * as THREE from 'three';
import { TAU, type Rgb } from '../core/math';
import { Rng } from '../core/rng';
import type { StationDef } from '../universe/civ';
import { CARGO, buildHull } from './hulls';
import { HALL } from './stationdeck';
import { K, Kit, type Livery, type Prof, type Ring, type Signs } from './stationkit';

/** The outsides: four kinds of station, each wrapped round the same docking hall and dressed by its owners. */

type P3 = [number, number, number];
export type Solid = { box: readonly [P3, P3] } | { rod: readonly [P3, P3, number] } | { wheel: readonly [number, number] };
export interface Shape {
  /** Where the hall's own origin sits in station axes. */
  offset: P3;
  main: Kit;
  detail: Kit;
  /** Turns about Z. */
  rotor: Kit;
  rotorDetail: Kit;
  floods: { p: P3; c: Rgb; w: number }[];
  lamps: { p: P3; size: number; c: Rgb; blink: number }[];
  /** Holding points for big ships, with the direction they face. */
  berths: { p: P3; d: P3 }[];
  solids: Solid[];
}

const RED: Rgb = [1, 0.07, 0.04], WHITE: Rgb = [1, 0.96, 0.88];

export class Builder implements Shape {
  offset: P3 = [0, 0, 0];
  readonly main: Kit;
  readonly detail: Kit;
  readonly rotor: Kit;
  readonly rotorDetail: Kit;
  readonly floods: Shape['floods'] = [];
  readonly lamps: Shape['lamps'] = [];
  readonly berths: Shape['berths'] = [];
  readonly solids: Solid[] = [];
  private rng: Rng;
  /** Sides of a turned drum in this style. */
  private n: number;
  private flat: boolean;

  /** Plans are drawn with the concourse at +X; `mirror` builds the kits the other way round. Points stay in plan axes. */
  constructor(readonly def: StationDef, readonly L: Livery, readonly signs: Signs, mirror: boolean) {
    [this.main, this.detail, this.rotor, this.rotorDetail] = [new Kit(mirror), new Kit(mirror), new Kit(mirror), new Kit(mirror)];
    this.rng = new Rng(def.seed);
    this.n = { brass: 36, clean: 48, patched: 16, crystal: 8, organic: 40 }[L.style];
    this.flat = L.style === 'crystal' || L.style === 'patched';
  }
  *build(): Generator<void, void> {
    const go = { ring: () => this.ring(), spindle: () => this.spindle(), yard: () => this.yard(), spire: () => this.spire() }[this.def.kind];
    yield* go();
    yield;
    this.shell();
    yield;
  }

  private lamp(p: P3, size: number, c: Rgb, blink = 0) {
    this.lamps.push({ p, size, c, blink });
  }
  private flood(p: P3, c: Rgb, power: number, w: number) {
    // Work lights carry only a tinge of the house colour.
    c = [c[0] * 0.35 + 0.65, c[1] * 0.35 + 0.6, c[2] * 0.35 + 0.52];
    this.floods.push({ p, c: [c[0] * power, c[1] * power, c[2] * power], w });
  }

  // ------------------------------------------------------------ parts

  /** Plant, vents, tanks, ducts and huts scattered over a flat patch. */
  private crust(k: Kit, n: number, o: P3, u: P3, v: P3, lo: number, hi: number, tall = 0.7) {
    const { L, rng } = this, U = new THREE.Vector3(...u).normalize(), N = new THREE.Vector3(...u).cross(new THREE.Vector3(...v)).normalize(), m = new THREE.Matrix4().makeBasis(U, N, U.clone().cross(N));
    for (let i = 0; i < n; i++) {
      const a = rng.next(), b = rng.next(), s = lo + (hi - lo) * rng.next() ** 2, r = rng.next();
      m.setPosition(o[0] + u[0] * a + v[0] * b, o[1] + u[1] * a + v[1] * b, o[2] + u[2] * a + v[2] * b);
      const c = rng.pick([L.steel, L.dark, L.alt, L.main, L.main]);
      k.in(m, () => {
        if (r < 0.5) k.mat(c, rng.chance(0.6) ? K.hull : K.metal, i).box(0, -s * 0.1, 0, s * rng.range(0.6, 2), s * tall * rng.range(0.3, 1), s * rng.range(0.5, 1.3), s * 0.05);
        else if (r < 0.64) k.mat(L.main, K.windows, i).box(0, -s * 0.1, 0, s * rng.range(0.8, 1.8), Math.max(5, s * tall), s, s * 0.05);
        else if (r < 0.76) k.mat(c, K.hull, i).lathe([[s * 0.4, -1], [s * 0.4, s * tall * 0.8], [s * 0.25, s * tall], [0, s * tall]], 12);
        else if (r < 0.88) { const l = s * rng.range(2, 6), q = rng.range(-0.1, 0.1) * s; k.mat(rng.pick([L.steel, L.alt, L.trim]), K.metal).box(q, 0, 0, s * 0.18, s * 0.2, l); k.box(q + s * 0.4, 0, 0, s * 0.12, s * 0.16, l * 0.8); }
        else if (r < 0.95) k.mat(L.steel, K.metal).lathe([[s * 0.06, 0], [s * 0.03, s * 3]], 4, { flat: true });
        else k.mat([0.4, 0.4, 0.4], K.radiator, i).box(0, 0, 0, s * 1.8, s * 0.16, s * 1.2);
      });
    }
  }
  private dish(k: Kit, x: number, y: number, z: number, r: number, ry: number, rx: number) {
    const { L } = this;
    k.mat(L.steel, K.metal).rod([x, y - r * 1.1, z], [x, y, z], r * 0.09, 8);
    k.at(x, y, z, () => {
      k.mat(L.main, K.hull, 4).lathe([[0, -r * 0.06], [r * 0.5, r * 0.06], [r * 0.85, r * 0.26], [r, r * 0.42], [r * 0.985, r * 0.43], [r * 0.83, r * 0.29], [r * 0.5, r * 0.1], [0, 0]], 28);
      for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU; k.mat(L.steel).rod([Math.cos(a) * r * 0.85, r * 0.3, Math.sin(a) * r * 0.85], [0, r * 0.85, 0], r * 0.015, 4); }
      k.mat(L.dark).box(0, r * 0.8, 0, r * 0.14, r * 0.16, r * 0.14);
    }, ry, rx);
  }
  /** Mast with panel blankets either side, running from a along unit d. */
  private wing(k: Kit, a: P3, d: P3, len: number, w: number, side: P3, kind: number = K.solar, bays = 6) {
    const { L } = this, D = new THREE.Vector3(...d).normalize(), S = new THREE.Vector3(...side).normalize(), N = D.clone().cross(S);
    const at = (t: number, s: number, n = 0): P3 => [a[0] + D.x * t + S.x * s + N.x * n, a[1] + D.y * t + S.y * s + N.y * n, a[2] + D.z * t + S.z * s + N.z * n];
    k.mat(L.steel, K.metal).truss(at(0, 0), at(len, 0), 9, 1.1);
    const g = len * 0.12, l = (len - g) / bays, col: Rgb = kind === K.solar ? [0.05, 0.06, 0.1] : [0.52, 0.52, 0.51];
    for (let i = 0; i < bays; i++) for (const s of [-1, 1]) {
      const t0 = g + i * l + 3, t1 = g + (i + 1) * l - 3, s0 = s * 9, s1 = s * w;
      k.mat(col, kind, i * 2 + s);
      const q: P3[] = [at(t0, s0, 0.5), at(t1, s0, 0.5), at(t1, s1, 0.5), at(t0, s1, 0.5)], r: P3[] = [at(t0, s0, -0.5), at(t1, s0, -0.5), at(t1, s1, -0.5), at(t0, s1, -0.5)];
      if (s > 0) { k.quad(q[0]!, q[1]!, q[2]!, q[3]!); k.quad(r[1]!, r[0]!, r[3]!, r[2]!); } else { k.quad(q[1]!, q[0]!, q[3]!, q[2]!); k.quad(r[0]!, r[1]!, r[2]!, r[3]!); }
      k.mat(L.steel, K.metal);
      for (const e of [t0, t1]) k.bar(at(e, 0), at(e, s1 + s * 2), 1.2);
      k.bar(at(t0, s1), at(t1, s1), 1.4);
      k.bar(at(t0, s0), at(t1, s0), 1.2);
    }
    this.lamp(at(len + 3, 0), 26, RED, 1.2);
  }
  /** Small signature of the owners, about `s` metres across, growing along +Y. */
  private flourish(k: Kit, x: number, y: number, z: number, s: number, rx = 0, rz = 0, ry = 0) {
    const { L, rng } = this;
    k.at(x, y, z, () => {
      switch (L.style) {
        case 'brass':
          k.mat(L.alt, K.metal).lathe([[s * 0.56, -s * 0.1], [s * 0.56, s * 0.06], [s * 0.5, s * 0.08]], 24);
          k.mat(L.main, K.windows, s).lathe([[s * 0.5, 0], [s * 0.5, s * 0.22]], 24);
          k.mat(L.main, K.hull, 5).lathe(Array.from({ length: 9 }, (_, i) => [Math.cos((i / 8) * 1.45) * s * 0.52, s * 0.22 + Math.sin((i / 8) * 1.45) * s * 0.42] as Prof), 24);
          for (let i = 0; i < 8; i++) k.mat(L.alt).at(0, s * 0.22, 0, () => k.lathe(Array.from({ length: 7 }, (_, j) => [Math.cos((j / 6) * 1.4) * s * 0.535, Math.sin((j / 6) * 1.4) * s * 0.43] as Prof), 1, { a0: -0.04, a1: 0.04 }), (i / 8) * TAU);
          k.mat(L.steel).rod([0, s * 0.6, 0], [0, s * 0.95, 0], s * 0.02, 6);
          k.glow(L.light, 9).ball(0, s, 0, s * 0.06, 10);
          break;
        case 'clean':
          k.mat(L.main, K.hull, 2).lathe([[s * 0.5, -s * 0.1], [s * 0.5, s * 0.1], [s * 0.46, s * 0.14], [s * 0.36, s * 0.14]], 32);
          k.mat(L.trim, K.hull, 2).lathe([[s * 0.505, 0.02 * s], [s * 0.505, 0.06 * s]], 32);
          k.mat([0.55, 0.56, 0.57], K.hull, 7).ball(0, s * 0.32, 0, s * 0.33, 28);
          break;
        case 'patched':
          for (let i = 0; i < 12; i++) k.mat(rng.pick(CARGO), K.box, i).box(((i % 3) - 1) * s * 0.26, Math.floor(i / 6) * s * 0.14, (Math.floor(i / 3) % 2 - 0.5) * s * 0.5 + rng.range(-0.03, 0.03) * s, s * 0.23, s * 0.13, s * 0.46);
          k.mat([0.38, 0.24, 0.04], K.metal).truss([s * 0.5, 0, 0], [s * 0.5, s * 0.9, 0], s * 0.07, s * 0.012);
          k.truss([s * 0.6, s * 0.86, 0], [-s * 0.5, s * 0.86, 0], s * 0.055, s * 0.01);
          k.mat(L.dark).rod([-s * 0.3, s * 0.84, 0], [-s * 0.3, s * 0.4, 0], s * 0.005, 4);
          break;
        case 'crystal':
          for (let i = 0; i < 7; i++) { const a = i * 2.4, r = i ? s * 0.2 : 0, h = s * (i ? rng.range(0.4, 0.95) : 1.4), w = s * rng.range(0.07, 0.13); k.at(Math.cos(a) * r, 0, Math.sin(a) * r, () => k.mat(i % 3 ? L.main : L.alt, i % 2 ? K.hull : K.windows, i).lathe([[w * 0.7, -s * 0.1], [w, h * 0.3], [w * 0.75, h * 0.7], [0.02, h]], 6, { flat: true }), 0, Math.sin(a) * (i ? 0.3 : 0), -Math.cos(a) * (i ? 0.3 : 0)); }
          k.glow(L.light, 5).lathe([[s * 0.36, 0], [s * 0.37, s * 0.015], [s * 0.36, s * 0.03]], 24);
          break;
        default: {
          k.mat(L.trim, K.metal).lathe([[s * 0.5, -s * 0.12], [s * 0.6, 0], [s * 0.56, s * 0.07], [s * 0.48, s * 0.05]], 28);
          k.mat([0.03, 0.06, 0.018], K.leaf, 1).lathe([[s * 0.49, s * 0.03], [s * 0.3, s * 0.1], [0, s * 0.12]], 20);
          for (let i = 0; i < 26; i++) { const a = i * 2.4, r = Math.sqrt(i / 26) * s * 0.42; k.mat(rng.pick([[0.035, 0.075, 0.02], [0.06, 0.09, 0.024], [0.022, 0.055, 0.02]] as Rgb[]), K.leaf, i).ball(Math.cos(a) * r, s * 0.12, Math.sin(a) * r, s * rng.range(0.05, 0.1), 7); }
          for (let i = 0; i < 8; i++) k.mat(L.trim, K.metal).at(0, 0, 0, () => k.lathe(Array.from({ length: 11 }, (_, j) => [Math.cos((j / 10) * 1.5708) * s * 0.53, Math.sin((j / 10) * 1.5708) * s * 0.48] as Prof), 1, { a0: -0.025, a1: 0.025 }), (i / 8) * TAU);
          k.glow([1, 0.9, 0.7], 4).lathe([[s * 0.505, s * 0.05], [s * 0.495, s * 0.07]], 28);
        }
      }
    }, ry, rx, rz);
  }
  /** A freighter in the clamps: `p` its middle, nose along `d`. */
  private moored(p: P3, d: P3, up: P3, variant = 0, faction = this.def.faction) {
    const D = new THREE.Vector3(...d).normalize(), z = D.clone().negate(), y = new THREE.Vector3(...up), x = y.clone().cross(z).normalize();
    y.copy(z).cross(x);
    const h = buildHull('freighter', faction, variant);
    this.main.merge(h.geo, new THREE.Matrix4().makeBasis(x, y, z).setPosition(...p));
    for (const n of h.navs) { const q = new THREE.Vector3(...n.p); this.lamp([p[0] + x.x * q.x + y.x * q.y + z.x * q.z, p[1] + x.y * q.x + y.y * q.y + z.y * q.z, p[2] + x.z * q.x + y.z * q.y + z.z * q.z], n.size, n.c, n.blink); }
    this.solids.push({ rod: [[p[0] - D.x * 70, p[1] - D.y * 70, p[2] - D.z * 70], [p[0] + D.x * 70, p[1] + D.y * 70, p[2] + D.z * 70], 24] });
  }
  /** Docking boom from the hull, with a freighter lying against its end. */
  private boom(a: P3, d: P3, len: number, lie: P3, ship: boolean, variant = 0) {
    const { main: k, L } = this, D = new THREE.Vector3(...d).normalize(), b: P3 = [a[0] + D.x * len, a[1] + D.y * len, a[2] + D.z * len];
    k.mat(L.steel, K.metal).truss(a, b, 13, 1.6);
    k.mat(L.main, K.windows, len).toward(a, b, (l) => { k.box(0, 0, 0, 7, l, 7, 1); k.mat(L.alt, K.hull, 3).box(0, l - 14, 0, 26, 18, 26, 3); k.mat([0.4, 0.27, 0.04], K.hazard).box(0, l + 4, 0, 16, 3, 16, 0.8); });
    this.lamp([b[0] + D.x * 8, b[1] + D.y * 8, b[2] + D.z * 8], 18, WHITE, 0.3 + this.rng.next() * 0.5);
    const c: P3 = [b[0] + D.x * 24, b[1] + D.y * 24, b[2] + D.z * 24];
    if (ship) this.moored(c, lie, [-D.x, -D.y, -D.z], variant);
    else this.berths.push({ p: c, d: lie });
    this.solids.push({ rod: [a, b, 14] });
  }

  // ------------------------------------------------------------ the hall from outside

  private shell() {
    const O = this.offset, { main: k, detail: q, L, signs } = this, W = HALL.w, H = HALL.h;
    const inHall = (kit: Kit, fn: () => void) => kit.at(O[0], O[1], O[2], fn);
    inHall(k, () => {
      const side = W + 5.5;
      k.mat(L.main, K.hull, 1).box(0, H + 0.05, 0, 140, 11, 200, 3);
      k.mat(L.alt, K.hull, 2).box(0, -15, 16, 128, 14.9, 266, 4);
      k.mat(L.main, K.windows, 3).box(-side, -1, 0, 10, H + 1.1, 196, 0.6);
      k.mat(L.main, K.windows, 4).box(side, 15, 0, 10, H - 15.2, 196, 0.6);
      k.mat(L.main, K.hull, 5).box(0, -1, -99, 140, H + 1.1, 16, 2);
      // Portal frame, deep and lit from inside its rim.
      for (const s of [-1, 1]) {
        k.mat(L.alt, K.hull, 6).box(s * 61.5, -6, 97, 19, H + 14, 13, 2.5);
        k.mat([0.4, 0.27, 0.04], K.hazard).box(s * 52.4, 0, 100, 1.4, 32, 4, 0.2);
        for (let i = 0; i < 7; i++) k.glow(i % 2 ? L.light : WHITE, 12).box(s * 53.2, 2.2 + i * 4.4, 103.2, 1, 2.2, 0.8, 0.2);
        k.glow([0.2, 1, 0.45], 12).box(s * 61.5, 14, 103.6, 2.4, 12, 0.6, 0.2);
      }
      k.mat(L.alt, K.hull, 7).box(0, 32, 97, 142, 16, 13, 2.5);
      k.mat([0.4, 0.27, 0.04], K.hazard).box(0, 31, 100, 104, 1.4, 4, 0.2);
      for (let i = -6; i <= 6; i++) k.glow(WHITE, 16).box(i * 8, 30.7, 101, 3, 0.4, 1.2, 0.1);
      k.at(0, 40.2, 103.62, () => { k.mat(L.dark, K.metal).box(0, -5, -0.4, 122, 10, 0.5, 0.2); k.at(0, 0, 0.16, () => k.text(signs, this.def.name, 0, 0, 0, 8, L.light, 8, 112)); });
      // Apron outside the curtain.
      k.mat([0.15, 0.155, 0.165], K.deck).box(0, -4, 126.5, 110, 3.99, 47, 0.02);
      k.mat([0.42, 0.28, 0.04], K.hazard).box(0, -3.4, 150.2, 110, 3.6, 0.6, 0.1);
      for (const s of [-1, 1]) k.box(s * 55.2, -3.4, 126.5, 0.6, 3.6, 47, 0.1);
      k.mat([0.5, 0.31, 0.04], K.paint).quad([-0.3, 0.015, 149], [0.3, 0.015, 149], [0.3, 0.015, 90], [-0.3, 0.015, 90]);
      for (let i = 0; i < 9; i++) for (const s of [-1, 1]) k.glow(i % 2 ? WHITE : L.light, 14).at(s * 53.6, 0, 106 + i * 5.2, () => k.lathe([[0.4, 0], [0.34, 0.14], [0, 0.18]], 10));
      // The concourse: floor and roof slabs with the glass between.
      k.mat(L.main, K.hull, 8).box(87.6, 13.06, 0, 33, 6, 226, 2);
      k.mat(L.alt, K.hull, 9).box(87.6, -8, 0, 33, 7.95, 226, 2.5);
      for (const s of [-1, 1]) k.mat(L.main, K.hull, 10).box(87.6, -0.5, s * 111, 32, 14, 5.6, 0.8);
      k.glow(L.light, 6).box(103.9, 13.6, 0, 0.5, 0.5, 218);
      k.glow(L.light, 4).box(103.6, -1.4, 0, 0.5, 0.4, 218);
      k.at(104.2, 16.4, 0, () => k.text(signs, this.def.name, 0, 0, 0, 4, WHITE, 5, 120), Math.PI / 2);
      // Tower and huts on the roof.
      k.mat(L.main, K.windows, 11).box(-34, H + 9, 30, 30, 34, 34, 3);
      k.mat(L.dark, K.glass).box(-34, H + 43, 30, 38, 6, 42, 1.5);
      k.mat(L.main, K.hull, 12).box(-34, H + 49, 30, 36, 4, 40, 1.5);
      k.glow(L.light, 7).box(-34, H + 48.6, 30, 38.4, 0.5, 42.4);
      this.dish(k, -34, H + 66, 24, 12, 0.6, 0.7);
      this.dish(k, 38, H + 24, -58, 15, 2.2, 0.8);
      for (let i = 0; i < 4; i++) this.flourish(k, 30 - (i % 2) * 34 + 14, H + 10.5, 62 - i * 38, 30 - i * 3);
    });
    inHall(q, () => {
      this.crust(q, 150, [-64, H + 11, 92], [128, 0, 0], [0, 0, -184], 1.4, 9, 0.6);
      this.crust(q, 70, [73, 19, 108], [28, 0, 0], [0, 0, -216], 1, 5, 0.5);
      this.crust(q, 60, [60, -15, 140], [-120, 0, 0], [0, 0, -250], 2, 9, 0.6);
      this.crust(q, 60, [-70.6, 2, -94], [0, 0, 184], [0, 36, 0], 1, 5, 0.4);
      for (const s of [-1, 1]) {
        q.mat(L.steel, K.metal);
        for (let i = 0; i <= 20; i++) q.box(s * 54.6, 0, 104 + i * 2.25, 0.08, 1.1, 0.08);
        for (const h of [0.4, 0.75, 1.1]) q.rod([s * 54.6, h, 104], [s * 54.6, h, 149], 0.04, 5);
        for (let i = 0; i < 3; i++) { q.mat(L.steel).rod([s * 53.8, 0, 112 + i * 17], [s * 53.8, 7, 112 + i * 17], 0.14, 6); q.glow(WHITE, 26).box(s * 53.2, 6.8, 112 + i * 17, 1.2, 0.3, 0.5); }
      }
      for (let i = 0; i < 24; i++) q.mat(L.steel, K.metal).box(-62 + i * 5.4, -13, 149.6, 1.2, 9, 1, 0.2);
    });
    const at = (x: number, y: number, z: number): P3 => [O[0] + x, O[1] + y, O[2] + z];
    this.flood(at(0, 24, 146), [1, 0.9, 0.75], 15, 30);
    this.flood(at(0, 52, 122), L.light, 12, 24);
    this.flood(at(0, H + 46, 40), [1, 0.9, 0.78], 9, 44);
    for (const s of [-1, 1]) { this.lamp(at(s * 70, 48, 104), 30, WHITE, 0.2); this.lamp(at(s * 55, 0.5, 150), 16, s > 0 ? [0.1, 1, 0.35] : RED); }
    this.lamp(at(-34, H + 80, 30), 26, RED, 1.5);
    // Buoys that lead a pilot in.
    for (let i = 0; i < 7; i++) for (const s of [-1, 1]) for (const t of [-1, 1]) {
      const z = 230 + i * 150;
      if (t > 0 || i % 2 === 0) { k.mat(L.main, K.metal).at(...at(s * 72, 14 + t * 34, z), () => { k.lathe([[0, -1.3], [0.5, -0.8], [0.5, 0.5], [0.2, 0.8], [0.2, 1.4], [0, 1.4]], 10); k.mat([0.05, 0.06, 0.1], K.solar).box(0, -0.4, 0, 3.4, 0.8, 0.08); }, 0, 0, 0); this.lamp(at(s * 72, 15.6 + t * 34, z), 8, s > 0 ? [0.15, 1, 0.4] : RED, 2 + ((i * 0.13) % 1)); }
    }
    this.solids.push(
      { box: [at(-72, H, -108), at(72, H + 12, 104)] }, { box: [at(-66, -15, -118), at(66, 0, 150)] }, { box: [at(-72, -1, -108), at(-60, H, 104)] },
      { box: [at(-72, -1, -108), at(72, H, -90)] }, { box: [at(60, -8, -114), at(104, 19, 114)] }, { box: [at(60, 0, -108), at(72, H, 104)] }, { box: [at(-72, 32, 90), at(72, H + 12, 104)] }, { box: [at(-53, H + 9, 9), at(-15, H + 56, 51)] },
    );
  }

  // ------------------------------------------------------------ the great wheel

  private *ring(): Generator<void, void> {
    const { main: k, detail: q, rotor: r, rotorDetail: rq, L, rng, def } = this, R = def.radius, C = R - 66, st = L.style;
    this.offset = [-14, -18, 172];
    const sectors = 24, gone = (i: number) => st === 'patched' && (i === 5 || i === 6 || i === 17);
    const w = 88, t = 62, prof: Prof[] = [
      [C + t, -58, K.hull, L.alt], [C + t, -20, K.windows, L.main], [C + t, 20, K.hull, L.alt], [C + t, 58, K.hull, L.main], [C + t - 22, w, K.windows, L.main], [C + 6, w, K.hull, st === 'clean' ? L.trim : L.alt], [C - 4, w, K.windows, L.main], [C - t + 22, w, K.hull, L.main],
      [C - t, 58, K.hull, L.alt], [C - t, 42, st === 'organic' ? K.leaf : K.windows, st === 'organic' ? [0.035, 0.075, 0.02] : L.dark], [C - t, -42, K.hull, L.alt], [C - t, -58, K.hull, L.main],
      [C - t + 22, -w, K.windows, L.main], [C - 4, -w, K.hull, st === 'clean' ? L.trim : L.alt], [C + 6, -w, K.windows, L.main], [C + t - 22, -w, K.hull, L.main], [C + t, -58],
    ];
    const turn = new THREE.Matrix4().makeRotationX(Math.PI / 2);
    const per = st === 'crystal' ? 1 : 5;
    for (let i = 0; i < sectors; i++, yield) r.in(turn, () => {
        const a0 = (i / sectors) * TAU, a1 = ((i + 1) / sectors) * TAU;
        if (gone(i)) {
          r.mat(L.steel, K.metal);
          for (const [e, y] of [[C + 42, -56], [C + 42, 56], [C - 44, -56], [C - 44, 56]] as const) r.truss([Math.cos(a0) * e, y, Math.sin(a0) * e], [Math.cos(a1) * e, y, Math.sin(a1) * e], 9, 1.3);
          for (let j = 0; j < 6; j++) { const a = a0 + ((j + 0.5) / 6) * (a1 - a0); if (rng.chance(0.6)) r.at(Math.cos(a) * C, -20, Math.sin(a) * C, () => r.mat(rng.pick(CARGO), K.box, j).box(0, 0, 0, 34, 26, 22), -a); }
          return;
        }
        r.mat(L.main, K.hull, i * 3).lathe(prof, per, { a0, a1, flat: st === 'crystal' });
    });
    yield;
    // Frames, bulkheads and hatches along the rim.
    for (let i = 0; i < 72; i++) {
      if (i % 6 === 5) yield;
      const a = (i / 72) * TAU;
      if (gone(Math.floor(i / 3))) continue;
      const big = i % 6 === 0;
      r.at(0, 0, 0, () => {
        r.mat(big ? L.alt : L.main, K.hull, i);
        const z = big ? w * 2 + 6 : w * 2 + 1, th = big ? 13 : 4;
        r.at(C + t, 0, 0, () => r.box(big ? 2 : 0.6, -th / 2, 0, big ? 9 : 4, th, 118, 0.8));
        for (const s of [-1, 1]) r.at(C, 0, (s * z) / 2, () => r.box(0, -th / 2, 0, t * 2 - 40, th, big ? 8 : 3, 0.6));
        if (big) r.at(C - t, 0, 0, () => r.box(-2, -th / 2, 0, 7, th, 118, 0.8));
        if (big) for (const s of [-1, 1]) { r.glow(L.light, 9).box(C, -0.7, s * (z / 2 + 4.2), t * 1.1, 1.4, 0.8); r.glow(WHITE, 12).box(C + t + 7, -1, s * 40, 1, 2, 5); }
      }, 0, 0, a);
    }
    for (let i = 0; i < 12; i++, yield) {
      const a = ((i + 0.5) / 12) * TAU;
      if (gone(Math.floor((i + 0.5) * 2)) || st === 'patched' && i % 3) continue;
      r.at(0, 0, 0, () => this.flourish(r, C - t + 2, 0, 0, st === 'crystal' ? 84 : 70, 0, Math.PI / 2), 0, 0, a);
      if (st === 'crystal') r.at(0, 0, 0, () => this.flourish(r, C + t - 2, 0, 0, 90, 0, -Math.PI / 2), 0, 0, a);
    }
    yield;
    // Six spokes with lift shafts, braced to an inner service ring.
    const S = 6, ri = R * 0.46;
    for (let i = 0; i < S; i++, yield) r.at(0, 0, 0, () => {
      r.loft([112, 200, C - t - 60, C - t + 6].map((x, j) => { const a = [17, 11, 10, 20][j]!, b = [26, 15, 14, 30][j]!; return ([[-a, -b * 0.6], [-a * 0.6, -b], [a * 0.6, -b], [a, -b * 0.6], [a, b * 0.6], [a * 0.6, b], [-a * 0.6, b], [-a, b * 0.6]] as const).map(([y, z]) => [x, y, z] as Ring[0]); }), { crease: 0.4, caps: false, paint: (_, j) => void r.mat(L.main, j % 2 ? K.hull : K.windows, i) });
      r.mat(L.steel, K.metal);
      for (const s of [-1, 1]) r.truss([118, s * 24, 0], [C - t, s * 24, 0], 8, 1);
      for (let j = 0; j < 7; j++) r.bar([150 + j * ((C - 220) / 6), -26, 0], [150 + j * ((C - 220) / 6), 26, 0], 3);
      for (const s of [-1, 1]) r.glow(L.light, 5).box(C * 0.55, -0.5, s * 15.4, C * 0.72, 1, 0.5);
    }, 0, 0, (i / S) * TAU);
    r.in(turn, () => {
      r.mat(L.alt, K.hull, 5).lathe([[ri + 12, -9], [ri + 12, 9], [ri + 5, 14], [ri - 6, 14, K.windows, L.main], [ri - 12, 8, K.hull, L.main], [ri - 12, -8], [ri - 6, -14, K.windows, L.main], [ri + 5, -14, K.hull, L.alt], [ri + 12, -9]], st === 'crystal' ? 24 : 96, { flat: st === 'crystal' });
      // Bearing drum.
      r.mat(L.main, K.hull, 6).lathe([[104, -56], [132, -52, K.windows, L.main], [132, -26, K.hull, L.alt], [138, -22], [138, 18], [132, 22, K.windows, L.main], [132, 40, K.hull, L.main], [104, 46]], 72, { flat: this.flat });
    });
    {
      for (let i = 0; i < sectors; i++, yield) {
        if (gone(i)) continue;
        const a = ((i + 0.5) / sectors) * TAU, l = (TAU / sectors) * C * 0.8;
        rq.at(0, 0, 0, () => {
          this.crust(rq, 26, [C + t - 1.5, -l / 2, -56], [0, l, 0], [0, 0, 112], 2, 15, 0.6);
          for (const s of [-1, 1]) this.crust(rq, 13, s > 0 ? [C - 38, -l / 2, w - 0.6] : [C + 38, -l / 2, -w + 0.6], [s * 76, 0, 0], [0, l, 0], 1.6, 7, 0.45);
        }, 0, 0, a);
      }
    }
    yield;

    // The still part: core, stores and power aft of the wheel; the hall forward.
    k.in(turn, () => {
      k.mat(L.main, K.hull, 9).lathe([[0, -372], [36, -372], [44, -360], [44, -316, K.radiator, [0.5, 0.5, 0.49]], [60, -312], [60, -262, K.hull, L.alt], [92, -250], [98, -240, K.windows, L.main], [98, -176, K.hull, L.alt], [106, -172], [106, -160, K.windows, L.main], [98, -156], [98, -92, K.hull, L.main], [101, -56]], this.n, { flat: this.flat });
      k.mat(L.alt, K.hull, 10).lathe([[101, 44], [122, 50, K.windows, L.main], [122, 58, K.hull, L.main], [112, 64], [0, 64]], this.n, { flat: this.flat });
      for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU + 0.2; k.mat(i % 2 ? L.main : L.alt, K.hull, i).at(Math.cos(a) * 82, -318, Math.sin(a) * 82, () => k.lathe([[0, -34], [14, -30], [20, -20], [20, 22], [14, 32], [0, 36]], 20)); }
    });
    // The face of the drum: ring corridors, plant and a crown of masts round the hall.
    for (let i = 0; i < 18; i++, yield) {
      const a = (i / 18) * TAU;
      k.at(0, 0, 0, () => { k.mat(i % 3 ? L.alt : L.main, i % 3 ? K.hull : K.windows, i).box(104, -5, 62, 34, 10, i % 3 ? 10 : 22, 1.5); k.glow(i % 3 ? L.light : WHITE, 9).box(122.8, -1.5, 58, 0.6, 3, 1); }, 0, 0, a);
      q.at(0, 0, 0, () => this.crust(q, 9, [60, -14, 63], [58, 0, 0], [0, 28, 0], 2, 11, 0.8), 0, 0, a);
    }
    // A neck joins the drum to the back of the hall.
    k.mat(L.main, K.hull, 12).box(-14, -40, 52, 150, 84, 26, 8);
    k.mat(L.steel, K.metal).rod([0, 0, -372], [0, 0, -520], 2.6, 8, 0.6);
    this.lamp([0, 0, -524], 40, RED, 1.1);
    for (const s of [-1, 1]) {
      this.wing(k, [0, s * 58, -290], [0, s, 0], R * 0.62, 74, [1, 0, 0]);
      this.wing(k, [s * 58, 0, -290], [s, 0, 0], R * 0.36, 46, [0, 0, 1], K.radiator, 4);
      yield;
    }
    yield;
    for (let i = 0; i < 4; i++, yield) { const a = (i / 4) * TAU + 0.78; this.boom([Math.cos(a) * 92, Math.sin(a) * 92, -206], [Math.cos(a), Math.sin(a), 0], 110 + (i % 2) * 40, [0, 0, 1], i !== 2, i % 2); }
    for (let i = 0; i < 10; i++, yield) { const a = (i / 10) * TAU; q.at(0, 0, 0, () => this.crust(q, 9, [97, -20, -238], [0, 40, 0], [0, 0, 130], 2, 9, 0.7), 0, 0, a); }
    this.dish(k, 60, 112, -190, 34, 1.2, 0.5);
    this.flood([0, 210, -40], [1, 0.9, 0.78], 7, 90);
    this.flood([0, -210, -60], L.light, 6, 90);
    this.flood([120, 60, 130], [1, 0.88, 0.72], 8, 50);
    this.solids.push({ wheel: [C, 98] }, { rod: [[0, 0, -370], [0, 0, 60], 124] });
    for (const s of [-1, 1]) this.solids.push({ box: [[-76, s > 0 ? 58 : -58 - R * 0.62, -294], [76, s > 0 ? 58 + R * 0.62 : -58, -286]] });
  }

  // ------------------------------------------------------------ the spindle

  private *spindle(): Generator<void, void> {
    const { main: k, detail: q, L, rng, def } = this, R = def.radius, st = L.style, n = this.n, o = { flat: this.flat };
    this.offset = [-14, -18, 214];
    const W = K.windows, B = K.hull;
    const up = R * 0.95;
    // Trunk from keel to crown: drums, waists and decks.
    k.mat(L.main, B, 1).lathe([
      [0, -up], [7, -up], [9, -R * 0.82], [30, -R * 0.8, B, L.alt], [46, -R * 0.76, K.radiator, [0.48, 0.48, 0.47]], [46, -R * 0.62, B, L.alt], [80, -R * 0.585], [96, -R * 0.55, W, L.main], [96, -R * 0.45, B, L.alt], [74, -R * 0.42, W, L.main], [74, -R * 0.36, B, L.main],
      [104, -R * 0.3], [104, -R * 0.24, W, L.main], [94, -R * 0.22], [94, R * 0.14, B, L.main], [118, R * 0.17], [118, R * 0.2, W, L.main], [118, R * 0.34, B, L.alt], [92, R * 0.37], [84, R * 0.38, W, L.main], [84, R * 0.52, B, L.alt], [62, R * 0.55, W, L.main], [56, R * 0.68, B, L.main], [30, R * 0.71], [22, R * 0.73, W, L.main], [18, R * 0.82, B, L.alt], [6, R * 0.84], [4, up], [0, up + 4],
    ], n, o);
    yield;
    // Wide decks above and below the hall, like brims.
    const self = this, brim = function* (y: number, r: number, h: number, seed: number, gard: boolean): Generator<void, void> {
      k.mat(L.main, B, seed).at(0, y, 0, () => k.lathe([[80, -h * 1.6], [r * 0.55, -h * 1.1, B, L.alt], [r * 0.82, -h * 0.62], [r * 0.97, -h * 0.3, W, L.main], [r, h * 0.12, B, L.trim], [r * 1.012, h * 0.16], [r * 1.012, h * 0.3], [r * 0.985, h * 0.36, B, L.main], [r * 0.86, h * 0.44], [r * 0.85, h * 0.8, W, L.main], [r * 0.6, h * 0.95, B, L.alt], [80, h * 1.5]], n * 2, o));
      yield;
      const m = 28;
      for (let i = 0; i < m; i++) { const a = (i / m) * TAU; k.at(0, y, 0, () => { k.mat(L.alt, B, i).box(r * 0.94, -h * 0.5, 0, r * 0.14, h * 0.95, 4, 0.8); if (i % 7 === 0) self.lamps.push({ p: [Math.cos(a) * r * 1.02, y + h * 0.3, -Math.sin(a) * r * 1.02], size: 24, c: i ? WHITE : RED, blink: 0.1 + (i / m) * 0.8 }); }, a); }
      yield;
      for (let i = 0; i < (gard ? 9 : 5); i++, yield) { const a = (i / (gard ? 9 : 5)) * TAU + seed; self.flourish(k, Math.cos(a) * r * 0.71, y + h * 0.84, Math.sin(a) * r * 0.71, 50); }
      for (let i = 0; i < 12; i++, yield) q.at(0, y, 0, () => { self.crust(q, 12, [r * 0.62, h * 0.86, 40], [r * 0.24, 0, 0], [0, 0, -80], 2, 10, 0.8); self.crust(q, 9, [r * 0.9, -h * 0.55, 30], [-r * 0.34, -h * 0.36, 0], [0, 0, -60], 2, 9, 0.6); }, (i / 12) * TAU);
      self.solids.push({ rod: [[0, y - 6, 0], [0, y + 6, 0], r] });
    };
    yield* brim(R * 0.24, R * 0.44, 26, 1, true);
    yield* brim(-R * 0.33, R * 0.34, 20, 2, false);
    yield;
    if (st !== 'organic') yield* brim(R * 0.6, R * 0.16, 11, 3, false);
    else for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; k.at(Math.cos(a) * 88, R * 0.5, Math.sin(a) * 88, () => k.mat(i % 2 ? L.main : L.alt, K.windows, i).lathe([[0, -52], [18, -38], [30, -8], [26, 22], [10, 44], [0, 50]], 24)); }
    // Buttress shafts tie the brims together behind the hall.
    for (let i = 0; i < 7; i++, yield) {
      const a = Math.PI * 0.95 + (i / 6 - 0.5) * 3.6 + Math.PI * 0.55, x = Math.cos(a) * 150, z = Math.sin(a) * 150;
      if (z > 60) continue;
      k.mat(i % 2 ? L.main : L.alt, i % 2 ? W : B, i).at(x, -R * 0.32, z, () => k.lathe([[17, 0], [17, R * 0.56]], st === 'crystal' ? 5 : 14, { flat: this.flat }));
    }
    k.mat(L.main, B, 14).box(-14, -40, 78, 150, 84, 54, 9);
    // Power: panels fanned off the crown, radiators off the keel.
    for (let i = 0; i < 4; i++, yield) {
      const a = (i / 4) * TAU + 0.5, c = Math.cos(a), s = Math.sin(a);
      this.wing(k, [c * 52, R * 0.64, s * 52], [c, 0.16, s], R * 0.4, 38, [0, 1, 0]);
      this.wing(k, [c * 44, -R * 0.69, s * 44], [c, 0, s], R * 0.17, 40, [0, 1, 0], K.radiator, 3);
    }
    yield;
    // Tanks hang in a bunch round the keel.
    for (let i = 0; i < 7; i++, yield) { const a = (i / 7) * TAU; k.mat(i % 2 ? L.main : L.alt, B, i).at(Math.cos(a) * 124, -R * 0.5, Math.sin(a) * 124, () => k.lathe([[0, -44], [16, -39], [25, -24], [25, 24], [16, 39], [0, 44]], 20)); k.mat(L.steel, K.metal).truss([Math.cos(a) * 80, -R * 0.5, Math.sin(a) * 80], [Math.cos(a) * 110, -R * 0.5, Math.sin(a) * 110], 10, 1.2); }
    for (let i = 0; i < 5; i++, yield) { const a = 2.3 + i * 0.62; this.boom([Math.cos(a) * 110, R * 0.27 - 78 - (i % 2) * 40, Math.sin(a) * 110], [Math.cos(a), 0, Math.sin(a)], 170 + (i % 2) * 60, [-Math.sin(a), 0, Math.cos(a)], i !== 1 && i !== 4, i % 2); }
    for (let i = 0; i < 10; i++, yield) q.at(0, 0, 0, () => { this.crust(q, 10, [117, R * 0.2, -26], [0, R * 0.13, 0], [0, 0, 52], 2, 8, 0.6); this.crust(q, 8, [83, R * 0.39, -20], [0, R * 0.12, 0], [0, 0, 40], 2, 7, 0.6); }, (i / 10) * TAU);
    for (let i = 0; i < 4; i++) { const a = rng.range(0, TAU); this.dish(k, Math.cos(a) * 40, R * 0.735 + i * 7, Math.sin(a) * 40, 16 + i * 3, -a, 0.9); }
    this.lamp([0, up + 6, 0], 60, RED, 1.2);
    this.lamp([0, -up - 4, 0], 60, RED, 1.7);
    this.flood([0, R * 0.24 + 90, R * 0.3], [1, 0.9, 0.78], 9, 80);
    this.flood([0, R * 0.12, 180], L.light, 8, 80);
    this.flood([-160, -R * 0.33 + 60, -60], [1, 0.9, 0.78], 8, 70);
    this.flood([90, R * 0.5, 120], [1, 0.9, 0.78], 6, 80);
    this.solids.push({ rod: [[0, -up, 0], [0, up, 0], 122] });
  }

  // ------------------------------------------------------------ the yard

  private *yard(): Generator<void, void> {
    const { main: k, detail: q, L, rng, def } = this, R = def.radius, F = 8, z0 = 118, step = (R + 60) / (F - 1), hw = 170, hh = 148;
    this.offset = [-14, -18, 262];
    const steel: Rgb = [L.steel[0] * 0.9, L.steel[1] * 0.9, L.steel[2] * 0.9], gold: Rgb = [0.4, 0.25, 0.04];
    // Slipway: eight great frames on eight rails.
    for (let i = 0; i < F; i++, yield) {
      const z = z0 - i * step;
      k.mat(steel, K.metal);
      for (const s of [-1, 1]) { k.truss([s * hw, -hh, z], [s * hw, hh, z], 20, 2.6); k.truss([-hw, s * hh, z], [hw, s * hh, z], 20, 2.6); }
      for (const s of [-1, 1]) for (const t of [-1, 1]) {
        k.mat(L.alt, K.hull, i).box(s * hw, t * hh - 17, z, 36, 34, 36, 5);
        k.mat(L.main, K.windows, i + 3).box(s * (hw + 22), t * hh - 11, z, 18, 22, 24, 2);
        this.lamp([s * (hw + 20), t * (hh + 20), z], 20, i % 2 ? WHITE : RED, 0.05 + i * 0.12);
        k.mat(steel, K.metal);
        k.bar([s * hw, t * (hh - 60), z], [s * (hw - 60), t * hh, z], 7);
      }
    }
    const zl = z0 - (F - 1) * step;
    for (const s of [-1, 1]) for (const t of [-1, 1]) { k.mat(steel, K.metal).truss([s * hw, t * hh, z0], [s * hw, t * hh, zl], 16, 2.2); k.truss([s * hw, t * hh * 0.35, z0], [s * hw, t * hh * 0.35, zl], 9, 1.5); }
    yield;
    // The keel being laid: a capital hull with plates still missing and its ribs showing.
    const hull = buildHull('capital', def.faction);
    yield;
    const part = new Kit(), scale = Math.min(1, (R * 0.86) / 900), from = hull.geo, pick = new Uint32Array(from.ni);
    let c = 0;
    for (let i = 0; i < from.ni; i += 3) {
      const a = from.idx[i]! * 3, b = from.idx[i + 1]! * 3, d = from.idx[i + 2]! * 3, z = (from.pos[a + 2]! + from.pos[b + 2]! + from.pos[d + 2]!) / 3, x = (from.pos[a]! + from.pos[b]! + from.pos[d]!) / 3, y = (from.pos[a + 1]! + from.pos[b + 1]! + from.pos[d + 1]!) / 3;
      const cell = Math.sin(Math.floor(z / 46) * 12.9 + Math.floor((x + 400) / 38) * 78.2 + Math.floor((y + 400) / 30) * 37.7) * 43758.5, open = cell - Math.floor(cell);
      if (z > -40 ? open < 0.32 + (z + 40) / 900 : open < 0.1) continue;
      pick[c++] = from.idx[i]!; pick[c++] = from.idx[i + 1]!; pick[c++] = from.idx[i + 2]!;
    }
    Object.assign(part, { pos: from.pos, nor: from.nor, uv: from.uv, col: from.col, lit: from.lit, nv: from.nv, idx: pick, ni: c });
    const mid = (z0 + zl) / 2 - 20;
    yield;
    k.merge(part, new THREE.Matrix4().makeScale(scale, scale, scale).setPosition(0, -6, mid));
    this.solids.push({ rod: [[0, -6, mid - 380 * scale], [0, -6, mid + 380 * scale], 80] });
    yield;
    for (let i = 0; i < 40; i++) {
      if (i % 5 === 4) yield;
      const z = mid + (-400 + i * 20) * scale, f = Math.sqrt(Math.max(0.05, 1 - ((i - 20) / 22) ** 2));
      k.mat(i % 5 ? [0.2, 0.1, 0.06] : gold, K.metal);
      const N = 14, w = 60 * f * scale * (def.faction === 1 || def.faction === 4 ? 1.35 : 1), h = 50 * f * scale;
      for (let j = 0; j < N; j++) { const a = (j / N) * TAU, b = ((j + 1) / N) * TAU; k.bar([Math.cos(a) * w, -6 + Math.sin(a) * h, z], [Math.cos(b) * w, -6 + Math.sin(b) * h, z], 2.4); }
      if (i % 3 === 0) k.box(0, -6 - h, z, w * 1.8, 1, 9);
    }
    for (const [x, y] of [[-40, 0], [40, 0], [0, 34], [0, -40]] as const) k.mat([0.2, 0.1, 0.06], K.metal).truss([x * scale, y - 6, mid - 330 * scale], [x * scale, y - 6, mid + 360 * scale], 7, 1);
    yield;
    // Gantries with arms reaching in, scaffolds, and welders at work.
    for (let i = 0; i < 6; i++, yield) {
      const z = z0 - step * (0.5 + i * 1.05), s = i % 2 ? 1 : -1, y = rng.range(-40, 60);
      k.mat(gold, K.metal).truss([s * hw, y, z], [s * 78, y + rng.range(-20, 20), z + rng.range(-20, 20)], 11, 1.4);
      k.mat(gold, K.hull, i).box(s * (hw - 14), y - 10, z, 26, 20, 26, 3);
      k.mat(L.dark, K.glass).box(s * (hw - 30), y + 2, z, 9, 7, 10, 1);
      k.mat(gold, K.metal).truss([-hw, hh - 26, z + 30], [hw, hh - 26, z + 30], 12, 1.4);
      const tx = rng.range(-90, 90);
      k.mat(L.alt, K.hull).box(tx, hh - 46, z + 30, 22, 13, 18, 2);
      k.mat(L.dark, K.metal).rod([tx, hh - 46, z + 30], [tx, 70, z + 30], 0.7, 4);
      k.mat(rng.pick(CARGO), K.hull, i).box(tx, 62, z + 30, 26, 2.4, 16, 0.4);
      this.lamp([s * 66, y + 4, z], 34, [0.7, 0.85, 1], 0.15 + i * 0.13);
      this.lamp([-s * 58, -y * 0.6, z + 40], 26, [0.7, 0.85, 1], 0.52 + i * 0.07);
    }
    // Workers' town along the -X side, stores and tanks below.
    const tx = -hw - 96;
    k.mat(L.alt, K.hull, 5).box(tx, -36, -170, 130, 14, 480, 5);
    for (let i = 0; i < 26; i++, yield) {
      const h = rng.range(26, 130) * (i % 2 ? 1 : 0.75), w = rng.range(22, 44), x = tx + rng.range(-44, 44), z = -388 + i * 17.4, below = i % 2;
      k.mat(rng.pick([L.main, L.main, L.alt]), K.windows, i).box(x, below ? -34 - h : -24, z, w, h, rng.range(20, 34), 2.5);
      if (!below) { this.crust(q, 5, [x - w * 0.4, h - 24, z + 9], [w * 0.8, 0, 0], [0, 0, -18], 2, 8); if (i % 6 === 0) this.lamp([x, h - 10, z], 24, RED, 1 + i * 0.04); }
    }
    for (let i = 0; i < 4; i++, yield) this.flourish(k, tx + (i % 2 ? 34 : -34), -22, 30 - i * 134, 58);
    for (const z of [-20, -190, -360]) k.mat(steel, K.metal).truss([tx + 60, -30, z], [-hw, -52, z], 16, 2);
    for (let i = 0; i < 9; i++, yield) { const z = 60 - i * 66; k.mat(i % 3 ? L.main : L.alt, K.hull, i).at(40 - (i % 2) * 100, -hh - 46, z, () => (i % 2 ? k.ball(0, 0, 0, 30, 24) : k.lathe([[0, -34], [20, -30], [28, -14], [28, 14], [20, 30], [0, 34]], 20))); k.mat(steel, K.metal).truss([40 - (i % 2) * 100, -hh - 24, z], [40 - (i % 2) * 100, -hh, z], 10, 1.2); }
    yield;
    for (let i = 0; i < 90; i++) k.mat(rng.pick(CARGO), K.box, i).box(46 + (i % 5) * 13, hh + 12 + Math.floor(i / 45) * 3.2 + rng.int(0, 2) * 3.05, -30 - (Math.floor(i / 5) % 9) * 32, 12.2, 2.9, 24);
    k.mat(L.alt, K.hull, 8).box(72, hh + 6, -160, 82, 5.5, 330, 1.5);
    k.mat(L.main, K.hull, 14).box(-14, -56, 140, 190, 98, 30, 9);
    k.mat(L.main, K.windows, 15).box(-120, -70, 176, 80, 130, 96, 6);
    this.dish(k, -120, 88, 176, 24, 0.8, 0.8);
    yield;
    for (const s of [-1, 1]) this.wing(k, [s > 0 ? 40 : -60, hh + 10, zl + 60], [s * 0.35, 1, 0], R * 0.4, 48, [0, 0, 1]);
    this.wing(k, [0, -hh - 10, zl + 90], [0, -1, 0], R * 0.34, 50, [0, 0, 1], K.radiator, 4);
    yield;
    this.boom([hw + 10, 40, -260], [1, 0, 0], 120, [0, 0, -1], true, 1);
    yield;
    this.boom([hw + 10, -60, -470], [1, 0, 0], 90, [0, 0, 1], true, 0);
    yield;
    this.boom([hw + 10, 40, -640], [1, 0.1, 0], 130, [0, 0, 1], false);
    yield;
    this.moored([-60, hh + 76, zl + 230], [0, 0, 1], [0, 1, 0], 1, 2);
    yield;
    for (let i = 0; i < 6; i++, yield) this.crust(q, 16, [-hw - 12, hh + 9, z0 - i * step], [24, 0, 0], [0, 0, -step], 2, 8);
    this.flood([0, 120, mid + 240], [1, 0.93, 0.82], 22, 70);
    this.flood([110, 90, mid], [1, 0.93, 0.82], 22, 66);
    this.flood([-110, 90, mid - 200], [1, 0.93, 0.82], 22, 66);
    this.flood([0, -120, mid + 60], [1, 0.75, 0.45], 16, 70);
    this.flood([tx - 40, 110, -200], [1, 0.88, 0.7], 8, 90);
    this.solids.push({ box: [[-hw - 20, -hh - 80, zl - 20], [hw + 20, -hh + 20, z0 + 20]] }, { box: [[-hw - 20, hh - 20, zl - 20], [hw + 20, hh + 24, z0 + 20]] }, { box: [[-hw - 170, -170, -420], [-hw + 20, 110, 80]] }, { box: [[hw - 20, -hh, zl - 20], [hw + 20, hh, z0 + 20]] }, { box: [[-162, -72, 124], [84, 62, 226]] });
  }

  // ------------------------------------------------------------ the spire

  private *spire(): Generator<void, void> {
    const { main: k, detail: q, L, rng, def } = this, R = def.radius, st = L.style, W = K.windows, B = K.hull;
    const n = { brass: 12, clean: 24, patched: 8, crystal: 6, organic: 32 }[st], flat = st !== 'organic' && st !== 'clean';
    this.offset = [-14, -14, 258];
    /** One tower: height above and depth below its root, and greatest radius. */
    const tower = (h: number, d: number, r: number, seed: number, plain = false) => {
      const alt: Rgb = L.alt, w = plain ? B : W;
      const p: Prof[] = st === 'organic'
        ? [[0.3, -d], [r * 0.3, -d * 0.7, B, alt], [r * 0.78, -d * 0.32, w, L.main], [r, 0, B, L.trim], [r * 1.02, h * 0.02, w, L.main], [r * 0.86, h * 0.16], [r * 0.6, h * 0.36, B, alt], [r * 0.64, h * 0.39, w, L.main], [r * 0.44, h * 0.56], [r * 0.26, h * 0.76, B, alt], [r * 0.3, h * 0.79], [r * 0.12, h * 0.9], [0.1, h]]
        : [[0.3, -d], [r * 0.36, -d * 0.56, w, L.main], [r * 0.86, -d * 0.12, B, alt], [r, -d * 0.04, w, L.main], [r, h * 0.09, B, L.trim], [r * 0.9, h * 0.1, w, L.main], [r * 0.7, h * 0.3, B, alt], [r * 0.76, h * 0.305], [r * 0.74, h * 0.325, w, L.main], [r * 0.52, h * 0.52, B, alt], [r * 0.56, h * 0.525], [r * 0.52, h * 0.54, w, L.main], [r * 0.3, h * 0.74, B, L.main], [r * 0.14, h * 0.88, B, alt], [0.1, h]];
      k.mat(L.main, w, seed).lathe(p, plain ? Math.min(n, 10) : n, { flat, crease: st === 'organic' ? 1 : 0.5 });
      if (st === 'crystal' || st === 'brass') for (let i = 0; i < n; i++) { const a = (i / n) * TAU, e = (q0: number) => q0 * 1.012; k.mat(st === 'brass' ? L.alt : L.dark, K.metal); const pts = p.filter((x) => x[1] > -d * 0.1); for (let j = 0; j < pts.length - 1; j++) k.bar([Math.cos(a) * e(pts[j]![0]), pts[j]![1], Math.sin(a) * e(pts[j]![0])], [Math.cos(a) * e(pts[j + 1]![0]), pts[j + 1]![1], Math.sin(a) * e(pts[j + 1]![0])], Math.max(0.6, r * 0.022)); }
    };
    tower(R * 1.02, R * 0.66, 126, 1);
    yield;
    const m = 9;
    for (let i = 0; i < m; i++, yield) {
      // The seat facing the hall is left clear.
      const a = Math.PI / 2 + ((i + 1) / (m + 1)) * TAU, d = 196 + (i % 2) * 34, h = R * (0.34 + 0.3 * rng.next()), r = rng.range(30, 46), x = Math.cos(a) * d, z = Math.sin(a) * d;
      k.at(x, -40, z, () => tower(h, h * rng.range(0.3, 0.6), r, i + 2, i % 3 === 2), 0, Math.sin(a) * 0.05, -Math.cos(a) * 0.05);
      this.solids.push({ rod: [[x, -40 - h * 0.4, z], [x, -40 + h, z], r] });
      this.lamp([x + Math.cos(a) * h * 0.05, -36 + h, z + Math.sin(a) * h * 0.05], 26, i % 3 ? L.light : RED, 1 + i * 0.1);
      // Flying arches back to the core.
      for (const [y0, y1, w] of [[h * 0.28, h * 0.28 + 60, 7], [-10, 10, 10]] as const) {
        let last: P3 | null = null;
        for (let j = 0; j <= 8; j++) { const t = j / 8, e = d - 24 - t * (d - 24 - 88), p: P3 = [Math.cos(a) * e, y0 - 40 + (y1 - y0) * Math.sin(t * 1.5708), Math.sin(a) * e]; if (last) k.mat(L.alt, K.hull, j).bar(last, p, w, w * 1.6); last = p; }
      }
    }
    yield;
    // Cloister: a wide terrace at the foot, with gardens and a rim of lamps.
    const T = 306;
    k.at(0, -64, 0, () => {
      k.mat(L.main, B, 30).lathe([[100, -34], [T * 0.6, -26, B, L.alt], [T * 0.94, -9, W, L.main], [T, 0, B, L.trim], [T, 4], [T - 9, 4.4, K.tile, [0.2, 0.19, 0.2]], [100, 5]], n * 4, { flat });
      for (let i = 0; i < 48; i++) { const a = (i / 48) * TAU; k.mat(L.alt, K.metal).box(Math.cos(a) * (T - 3), 4, Math.sin(a) * (T - 3), 2, 9, 2, 0.3); k.glow(L.light, 12).ball(Math.cos(a) * (T - 3), 14.4, Math.sin(a) * (T - 3), 1.7, 8); }
      for (let i = 0; i < 10; i++) { const a = Math.PI / 2 + ((i + 0.5) / 10) * TAU; if (Math.sin(a) > 0.8) continue; this.flourish(k, Math.cos(a) * 262, 4, Math.sin(a) * 262, 44); }
      for (let i = 0; i < 10; i++) q.at(0, 0, 0, () => this.crust(q, 14, [190, 4.6, 50], [80, 0, 0], [0, 0, -100], 2, 9, 0.7), (i / 10) * TAU);
    });
    this.solids.push({ rod: [[0, -84, 0], [0, -62, 0], T] }, { rod: [[0, -R * 0.4, 0], [0, R * 0.5, 0], 112] }, { rod: [[0, R * 0.5, 0], [0, R, 0], 50] });
    // Halo near the crown, held by blades.
    const hy = R * 0.6, hr = 150;
    k.at(0, hy, 0, () => {
      k.mat(L.alt, B, 3).lathe([[hr + 7, -6], [hr + 7, 6], [hr, 9], [hr - 7, 6], [hr - 7, -6], [hr, -9], [hr + 7, -6]], flat ? n * 4 : 96, { flat });
      k.glow(L.light, 9).lathe([[hr - 7.3, -2], [hr - 7.3, 2]].reverse() as unknown as Prof[], 96);
      k.glow(L.light, 7).lathe([[hr + 7.3, -1.4], [hr + 7.3, 1.4]], 96);
      for (let i = 0; i < 6; i++) k.mat(L.steel, K.metal).at(0, 0, 0, () => { k.bar([38, 0, 0], [hr - 6, 0, 0], 3, 6); k.bar([36, -60, 0], [hr - 6, -4, 0], 2); }, (i / 6) * TAU);
      for (let i = 0; i < 12; i++) this.lamp([Math.cos((i / 12) * TAU) * (hr + 8), hy, Math.sin((i / 12) * TAU) * (hr + 8)], 18, L.light, 2 + i / 12);
    });
    yield;
    k.mat(L.main, B, 14).box(-14, -58, 126, 150, 92, 44, 9);
    yield;
    for (let i = 0; i < 4; i++, yield) { const a = Math.PI * 1.1 + i * 0.62; this.boom([Math.cos(a) * 280, -84, Math.sin(a) * 280], [Math.cos(a), -0.1, Math.sin(a)], 100 + (i % 2) * 40, [-Math.sin(a), 0, Math.cos(a)], i !== 1, i % 2); }
    for (const s of [-1, 1]) this.wing(k, [s * 60, -R * 0.3, -50], [s, -0.3, -0.4], R * 0.42, 44, [0, 1, 0]);
    this.dish(k, 0, -R * 0.2, -150, 30, Math.PI, 1.2);
    this.lamp([0, R * 1.03, 0], 70, L.light, 1.2);
    this.lamp([0, -R * 0.67, 0], 50, RED, 1.6);
    this.flood([90, -10, 170], L.light, 12, 60);
    this.flood([-130, -20, 90], [1, 0.9, 0.8], 9, 66);
    this.flood([0, 0, -300], L.light, 9, 100);
    this.flood([0, hy + 30, 150], L.light, 9, 60);
    this.flood([0, -120, 150], [1, 0.9, 0.8], 6, 90);
  }
}

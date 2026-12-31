import * as THREE from 'three';
import { TAU, smoothstep, type Rgb } from '../../../core/math';
import { Rng } from '../../../core/rng';
import type { Works } from '../../../render/strange/office-kit';
import { PROPS, type Prop } from '../../../render/strange/office-props';
import { STRANGE_BY, strangeStars } from '../../../universe/strange';
import { findHome } from '../../game';
import type { Act, Sight } from '../../field';
import { Bays } from './bays';
import { Clerk } from './clerk';
import { doorway } from './outside';
import { BAY, BAYS, CREAM, DARKWOOD, GOLD, HALL, ISLES, LADDER, LAST, LINO, WOOD } from './plan';
import { EIGHT, OWN, held, jobsDone, missing, ripe, waiting, type Away, type Own } from './quest';
import type { Office, Part } from './realm';
import { ding, ping, puff, rustle, stamp, thud } from './sound';
import { Stage } from './stage';
import { CLERK_HANDED, CLERK_IDLE, CLERK_OFF, CLERK_OVER, HELLO, LAST as LAST_FORM, NAMED, OPENED, OPEN_AFTER, RETURNS, WAITERS } from './words';

type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), H = HALL.half, TALL = HALL.tall, G = HALL.gallery;
const COATS: readonly Rgb[] = [[0.3, 0.05, 0.04], [0.05, 0.11, 0.17], [0.32, 0.2, 0.08], [0.07, 0.15, 0.09], [0.36, 0.31, 0.23], [0.16, 0.06, 0.15], [0.05, 0.05, 0.06], [0.42, 0.28, 0.1]];

/** The long hall: a heap to land on, benches to wait on, eight bays, a counter, and the clerk. */
export class Hall implements Part {
  readonly clerk: Clerk; readonly bays: Bays; private board!: ReturnType<Office['sign']>; private word!: THREE.Object3D; private ladder!: THREE.Group; private wheel = 0; private idle = 0; private bell!: THREE.Group; private rung = 9; private dust: { mesh: THREE.InstancedMesh; seeds: number[] }[] = []; private item: THREE.Mesh | null = null; private shown = 2; private off = false;
  constructor(private o: Office) { this.clerk = new Clerk(o); this.bays = new Bays(o); this.clerk.root.position.set(HALL.clerk.x, 0.0, HALL.clerk.z); }
  get c() { return this.o.c; }
  private has = (w: string) => this.c.has(w);

  *build(): Generator<void> {
    const o = this.o, s = o.stage(), g = o.ground, S = HALL.south, N = HALL.north, L = S - N, mid = (S + N) / 2;
    // The floor, and what it stands on: one shelf among the others, seen from outside.
    s.dye('floor', LINO); for (let z = N; z < S; z += 14) for (const x of [-7.5, 7.5]) { const e = Math.min(S, z + 14); s.quad([x - 7.5, 0, e], [x + 7.5, 0, e], [x + 7.5, 0, z], [x - 7.5, 0, z], 1); } g.box(0, -4, mid, 112, 4, L); yield;
    s.dye('cloth', [0.17, 0.022, 0.024]).quad([-1.5, 0.025, 28], [1.5, 0.025, 28], [1.5, 0.025, -35.6], [-1.5, 0.025, -35.6], 1); for (const x of [-1.24, 1.24]) s.dye('cloth', [0.34, 0.22, 0.07]).quad([x - 0.05, 0.03, 28], [x + 0.05, 0.03, 28], [x + 0.05, 0.03, -35.6], [x - 0.05, 0.03, -35.6], 1.5); for (let z = 27; z > -35; z -= 1.5) { const k = Math.round(z / 1.5) % 2; s.dye('cloth', k ? [0.3, 0.19, 0.07] : [0.06, 0.1, 0.07]).quad([-0.42, 0.031, z], [0, 0.031, z + 0.6], [0.42, 0.031, z], [0, 0.031, z - 0.6], 3); s.dye('cloth', [0.17, 0.022, 0.024]).quad([-0.2, 0.033, z], [0, 0.033, z + 0.3], [0.2, 0.033, z], [0, 0.033, z - 0.3], 3); } s.dye('brass', GOLD); for (const x of [-1.62, 1.62]) s.box(x, 0, -3.8, 0.09, 0.035, 63.6, 1.2); s.dye('brass', GOLD, 0.8).box(0, -0.25, N - 0.1, 30, 0.3, 0.24, 1.5);
    const shelf = (a: readonly [number, number, number], b: readonly [number, number, number], c: readonly [number, number, number], d: readonly [number, number, number]) => s.dye('shelf', CREAM).quad([...a], [...b], [...c], [...d], 400);
    shelf([-55, -300, N], [55, -300, N], [55, -0.3, N], [-55, -0.3, N]);
    for (const q of [-1, 1] as const) {
      const X = q * H, wall = (z0: number, z1: number, y0: number, y1: number) => { if (q < 0) shelf([X, y0, z1], [X, y0, z0], [X, y1, z0], [X, y1, z1]); else shelf([X, y0, z0], [X, y0, z1], [X, y1, z1], [X, y1, z0]); }, block = (z0: number, z1: number) => { g.box(q * (H + 20), 0, (z0 + z1) / 2, 40, TALL, z1 - z0); };
      wall(N, S, BAY.h, TALL); shelf([X, -300, N], [X + q * 40, -300, N], [X + q * 40, TALL, N], [X, TALL, N]);
      const zs = Object.values(BAYS).filter((b) => b.side === q).map((b) => b.z).sort((a, b) => a - b); let z = N; const door = q > 0 ? LAST.door : null;
      for (const e of [...zs, null]) { const end = e === null ? S : e - BAY.w / 2; if (z === N && door !== null) { wall(z, door - 1.2, 0, BAY.h); wall(door + 1.2, end, 0, BAY.h); wall(door - 1.2, door + 1.2, 2.7, BAY.h); block(z, LAST.z0); g.box(q * (H + 0.6), 0, (LAST.z0 + door - 1.2) / 2, 1.2, 6, door - 1.2 - LAST.z0); g.box(q * (H + 0.6), 0, (door + 1.2 + LAST.z1) / 2, 1.2, 6, LAST.z1 - door - 1.2); g.box(q * (H + 0.6), 2.7, door, 1.2, 4, 2.4); g.box(q * (H + 20), LAST.h, (LAST.z0 + LAST.z1) / 2, 40, 60, LAST.z1 - LAST.z0); g.box(q * (LAST.x1 + 5), 0, (LAST.z0 + LAST.z1) / 2, 10, 6, LAST.z1 - LAST.z0); block(LAST.z1, end); } else { wall(z, end, 0, BAY.h); block(z, end); } if (e !== null) { z = e + BAY.w / 2; g.box(q * (H + BAY.d + 10), 0, e, 20, BAY.h, BAY.w); g.box(q * (H + 20), BAY.h, e, 40, 60, BAY.w); } }
      yield;
      for (const [i, e] of zs.entries()) {
        for (const k of [-1, 1]) { const pz = e + k * (BAY.w / 2 + 0.5); s.dye('wood', DARKWOOD, 1.4); s.box(X - q * 0.3, 0, pz, 0.6, BAY.h, 1, 1.5); s.box(X - q * 0.42, 0, pz, 0.85, 0.7, 1.25, 1.2); s.box(X - q * 0.42, BAY.h - 0.8, pz, 0.85, 0.5, 1.25, 1.2); s.dye('brass', GOLD).box(X - q * 0.62, 1.2, pz, 0.04, 6.2, 0.1, 1.5); }
        // A round head to each, with a plate under a small lamp.
        s.dye('wood', DARKWOOD, 1.7); const R = BAY.w / 2, y0 = BAY.h - 3.4; for (const face of [0, 1]) s.sheet(26, 3, (a, b) => { const t = Math.PI * (1 - a / 26), zz = Math.cos(t) * R, yy = y0 + Math.sin(t) * 2.7; return [X - q * (0.16 - face * 0.16), yy + (BAY.h - yy) * (b / 3), e + zz * q]; }); s.sheet(26, 1, (a, b) => { const t = Math.PI * (1 - a / 26); return [X - q * 0.16 * b, y0 + Math.sin(t) * 2.7, e + Math.cos(t) * R * q]; }); s.dye('brass', GOLD).sheet(26, 1, (a, b) => { const t = Math.PI * (1 - a / 26); return [X - q * 0.18, y0 - 0.02 + Math.sin(t) * (2.7 + b * 0.14), e + Math.cos(t) * (R - 0.06 + b * 0.1) * q]; });
        s.dye('brass', GOLD); s.rod([X - q * 0.3, BAY.h - 0.12, e], [X - q * 1.1, BAY.h - 0.02, e], 0.03, 0.03, 6); s.at(X - q * 1.1, BAY.h - 0.12, e, () => { s.lathe([[0.02, 0.1], [0.17, 0]], 12); s.dye('lamp', [1.3, 0.95, 0.5]).ball(0, 0.02, 0, 0.07, 8); }); s.glow(X - q * 1.1, BAY.h - 0.3, e, 7, [9, 6.4, 3.4]); s.dye('brass', GOLD, 0.7).box(X - q * 0.2, BAY.h - 1.05, e, 0.06, 0.62, 3.6, 1); void i;
      } yield;
      // The gallery, and its rail.
      s.dye('wood', WOOD, 1.2); const gx = q * (H - 1.3); s.solid(gx, G - 0.3, 5, 2.6, 0.3, 77, 1.5); s.dye('wood', DARKWOOD, 1.4); s.box(gx, G - 0.55, 5, 2.4, 0.26, 77, 1.6); for (let zz = -32; zz <= 42; zz += 4) { s.box(q * (H - 0.9), G - 1.5, zz, 1.8, 1, 0.22, 1.5); } const rx = q * (H - 2.55); s.rail([rx, G, -33.4], [rx, G, q < 0 ? -17.9 : 43.5]); if (q < 0) { s.rail([rx, G, -14.1], [rx, G, 43.5]); } s.rail([q * H, G, -33.4], [rx, G, -33.4]); s.glow(gx, G + 2.6, 22, 11, [8, 5.4, 2.8]); s.glow(gx, G + 2.6, 2, 11, [8, 5.4, 2.8]); s.glow(gx, G + 2.6, -24, 11, [8, 5.4, 2.8]);
    } yield;
    // The south wall, with the way back up in it.
    shelf([15, 0, S], [1.25, 0, S], [1.25, TALL, S], [15, TALL, S]); shelf([-1.25, 0, S], [-15, 0, S], [-15, TALL, S], [-1.25, TALL, S]); shelf([1.25, 3.6, S], [-1.25, 3.6, S], [-1.25, TALL, S], [1.25, TALL, S]); g.box(0, 0, S + 4, 32, TALL, 8); s.at(0, 0, S - 0.05, () => doorway(s), Math.PI, 0, 0, 0.098); g.box(0, 0, S - 0.3, 5, 3.6, 0.5); s.glow(0.9, 3, S - 1.4, 9, [13, 8.6, 4.2]);
    // Lamps, in two rows, on cords that go up until nobody can see what they are tied to.
    for (let z = 30; z >= -34; z -= 8) for (const x of [-6.4, 6.4]) s.hanging(x + (z % 16 ? 0.7 : -0.7), 6 + ((z * 7) % 5) * 0.16, z, 90); s.hanging(-3.4, 4.6, -39.2, 90, 0.8); s.hanging(3.4, 4.6, -39.2, 90, 0.8); s.hanging(-9.4, 7, -53, 90, 1.1); s.hanging(8, 6.5, -56, 90, 1.1); s.hanging(9.8, 5.6, -46, 90); s.hanging(0, 9, -58.4, 90, 0.9); o.lamps.push({ x: 0.9, y: 3.9, z: -39.4, r: 9, rgb: [24, 17, 9.5], dark: true, first: 26 }); yield;
    this.furnish(s); yield; this.heap(s); yield; o.mesh(s, { shade: true }); yield;
    this.signs(); this.loose(); yield; yield* this.bays.build(); this.snow(); this.people(); if (this.has('open')) this.shown = 4;
  }

  private furnish(s: Stage) {
    const g = this.o.ground, C = HALL.counter;
    // The counter: panels, a brass foot-rail, and a top that forty centuries of elbows have been at.
    s.dye('wood', WOOD, 1.25); s.solid(0, 0, C, 16, 1.06, 1.3, 1); s.dye('wood', [0.27, 0.12, 0.05]); s.box(0, 1.06, C + 0.06, 16.5, 0.09, 1.72, 0.9); for (let x = -7.2; x <= 7.3; x += 1.6) { s.dye('wood', DARKWOOD, 1.5).box(x, 0.18, C + 0.66, 1.3, 0.74, 0.05, 0.8); s.dye('wood', [0.24, 0.105, 0.045]).box(x, 0.28, C + 0.69, 1.02, 0.54, 0.04, 0.8); } s.dye('brass', GOLD).rod([-8, 0.16, C + 1], [8, 0.16, C + 1], 0.035, 0.035, 8); for (let x = -7.5; x <= 7.6; x += 3) s.rod([x, 0, C + 1], [x, 0.16, C + 1], 0.03, 0.03, 6);
    s.dye('wood', DARKWOOD, 1.3); s.solid(0, 0, C - 3.8, 7, 0.22, 3.4, 1.2);
    for (const x of [-5.4, 5]) s.banker(x, 1.15, C + 0.1, 0); const r = new Rng(0x77); const pile = (x: number, z: number, n: number, y = 1.15) => { for (let i = 0; i < n; i++) { const k = r.range(0.42, 0.62); s.dye('paper', [k, k * 0.9, k * 0.7]).at(x + r.range(-0.02, 0.02), y + i * 0.035, z, () => s.box(0, 0, 0, 0.3, 0.03, 0.42, 2), r.range(-0.22, 0.22)); } }; pile(-6.8, C, 14); pile(-6.3, C - 0.1, 6); pile(3.5, C - 0.2, 9); pile(6.6, C, 17); pile(7.1, C + 0.15, 5); s.dye('wood', DARKWOOD).box(4.3, 1.15, C, 0.6, 0.05, 0.5); pile(4.3, C, 3, 1.2);
    // The ledger, on a slope.
    s.at(HALL.ledger.x, 1.15, C, () => { s.dye('wood', DARKWOOD, 1.6); s.at(0, 0.1, 0, () => s.box(0, 0, 0, 1.5, 0.05, 0.95), 0, 0.3); s.box(0, 0, -0.3, 1.3, 0.24, 0.1); s.at(0, 0.16, 0, () => { s.dye('cloth', [0.24, 0.04, 0.035]).box(0, 0, 0, 1.34, 0.03, 0.86); for (const q of [-1, 1]) s.dye('paper', CREAM).sheet(8, 1, (i, j) => { const u = i / 8; return [q * u * 0.63, 0.035 + 0.075 * Math.sin(Math.min(1, u * 3) * 1.57) * (1 - u * 0.4), (j - 0.5) * 0.8]; }, () => false, q > 0); s.dye('paper', [0.08, 0.07, 0.09]); for (let i = 0; i < 15; i++) for (const q of [-1, 1]) s.box(q * 0.33, 0.106 - 0.0, -0.32 + i * 0.045, 0.42 - ((i * 37) % 10) * 0.02, 0.003, 0.008, 2); s.dye('cloth', [0.5, 0.06, 0.05]).box(0.02, 0.1, 0.42, 0.04, 0.004, 0.2); }, 0, 0.3); });
    // Behind: pigeonholes, waist high to a heron.
    s.dye('wood', DARKWOOD, 1.5); s.solid(0, 0, -47.2, 11, 2.5, 0.7, 1.2); s.dye('shelf', CREAM); s.quad([-5.5, 0.1, -46.84], [5.5, 0.1, -46.84], [5.5, 2.45, -46.84], [-5.5, 2.45, -46.84], 40); s.dye('wood', WOOD).box(0, 2.5, -47.2, 11.4, 0.12, 0.95, 1.2); for (let i = 0; i < 12; i++) s.at(-5 + i * 0.92 + r.range(-0.15, 0.15), 2.62, -47.2, () => { const id = (['case', 'hat', 'book', 'horn', 'teapot', 'case', 'bear', 'hat'] as Prop[])[i % 8]!; PROPS[id](s); }, r.range(-0.5, 0.5));
    // Somewhere to wait.
    for (const [x, z] of [[-6.6, 14], [6.6, 10], [-6.6, -2], [6.6, -6], [-6.6, -20], [6.6, -22]] as const) s.set(x, 0, z, () => { s.dye('wood', WOOD, 1.5); s.box(0, 0.42, 0, 0.55, 0.06, 4.2, 1); s.box(-0.3, 0.55, 0, 0.05, 0.42, 4.2, 1); for (const q of [-1.9, 0, 1.9]) { s.box(0, 0, q, 0.5, 0.42, 0.09); s.box(-0.3, 0.4, q, 0.07, 0.62, 0.09); s.dye('brass', GOLD).ball(-0.3, 1.05, q, 0.045, 8); s.dye('wood', WOOD, 1.5); } s.wall(-0.05, 0, 0, 0.6, 0.45, 4.2); }, x > 0 ? 0 : Math.PI);
    for (const [x, z] of [[-10, 16], [10, 0], [-10, -16], [10.5, 32]] as const) { s.dye('brass', GOLD, 0.8).at(x, 0, z, () => s.lathe([[0.001, 0], [0.34, 0], [0.46, 0.5], [0.5, 0.52], [0.44, 0.54], [0.001, 0.5]], 20)); g.drum(x, 0, z, 0.5, 0.6); for (let i = 0; i < 13; i++) { const a = i * 2.4, l = 1.3 + (i % 4) * 0.25; s.dye('cloth', [0.05, 0.15 + (i % 3) * 0.03, 0.05]).sheet(2, 8, (p, q) => { const u = q / 8, wd = 0.13 * Math.sin(Math.min(1, u * 1.05 + 0.04) * Math.PI) * (p - 1), rr = l * u * 0.75, yy = 0.5 + l * 1.25 * Math.sin(u * 2) * 0.8; return [x + Math.cos(a) * rr - Math.sin(a) * wd, yy + (p === 1 ? -0.03 : 0), z + Math.sin(a) * rr + Math.cos(a) * wd]; }); } }
    // Trolleys, half unloaded, and what has not been put away.
    const cart = (x: number, z: number, t: number) => s.set(x, 0, z, () => { s.dye('wood', [0.24, 0.13, 0.06]).box(0, 0.34, 0, 1.1, 0.08, 2, 1); s.dye('brass', GOLD, 0.6); for (const a of [-0.45, 0.45]) { s.rod([a, 0.4, -0.95], [a, 1.35, -1.1], 0.025, 0.025, 6); for (const b of [-0.7, 0.7]) s.at(a, 0.17, b, () => s.lathe([[0.17, -0.03], [0.17, 0.03], [0.001, 0.04], [0.001, -0.04], [0.17, -0.03]], 14), 0, 0, 1.57); } s.rod([-0.45, 1.35, -1.1], [0.45, 1.35, -1.1], 0.03, 0.03, 6); s.at(-0.1, 0.42, 0.5, () => PROPS.case(s), 0.1); s.at(0.05, 0.88, 0.46, () => PROPS.case(s, [0.05, 0.12, 0.1]), -0.16, 0, 0, 0.8); s.at(0, 0.42, -0.35, () => PROPS.horn(s), 0.7, 0, 0, 1.1); s.at(0.25, 1.26, 0.45, () => PROPS.hat(s)); s.wall(0, 0, 0, 1.2, 1.1, 2.1); }, t);
    cart(11.2, 16, 0.3); cart(-11, -33, 1.1); cart(10.8, -31, -0.4);
    for (let i = 0; i < 46; i++) { const q = i % 2 ? 1 : -1, z = [16, 0, -16, 31.5, -34][i % 5]! + r.range(-1.6, 1.6), x = q * r.range(12.4, 14.2), id = (['case', 'umbrella', 'case', 'chair', 'horn', 'book', 'lamp', 'shoe', 'teapot', 'bear', 'case'] as Prop[])[i % 11]!; s.at(x, (i % 3 === 0 && id === 'case') ? 0.46 : 0, z, () => PROPS[id](s), r.range(0, TAU), id === 'umbrella' ? 1.9 : 0, 0, id === 'shoe' || id === 'teapot' ? 1.2 : 1); }
    for (const z of [16, 0, -16]) for (const q of [-1, 1]) g.box(q * 13.4, 0, z, 2.2, 0.8, 3.2);
  }
  /** What people land on. */
  private heap(s: Stage) {
    const r = new Rng(0xea9), { x, z } = HALL.heap; for (let i = 0; i < 190; i++) { const a = r.range(0, TAU), d = 4.4 * Math.sqrt(r.next()), y = 1.22 * (1 - (d / 4.6) ** 2), c = r.pick(COATS), k = r.range(0.7, 1.3); s.dye('cloth', c, k).at(x + Math.cos(a) * d, y - 0.12, z + Math.sin(a) * d, () => { const w = r.range(0.35, 0.8), l = r.range(0.45, 1), h = r.range(0.12, 0.3), f = r.range(0, 9); s.sheet(7, 7, (u, v) => { const p = u / 3.5 - 1, q = v / 3.5 - 1, e = Math.max(0, 1 - Math.max(Math.abs(p), Math.abs(q)) ** 3); return [p * w, h * e + 0.04 * Math.sin(p * 5 + f) * Math.sin(q * 4 + f), q * l]; }, () => false, true); }, r.range(0, TAU), Math.sin(a) * d * 0.07, -Math.cos(a) * d * 0.07); }
    for (let i = 0; i < 30; i++) { const a = r.range(0, TAU), d = r.range(1.6, 5.2), y = Math.max(0, 1.25 * (1 - (d / 4.6) ** 2)); const id = r.pick(['umbrella', 'shoe', 'hat', 'book', 'bear', 'shoe', 'umbrella', 'case'] as Prop[]); s.at(x + Math.cos(a) * d, y + 0.05, z + Math.sin(a) * d, () => PROPS[id](s, id === 'umbrella' ? r.pick(COATS) : undefined), r.range(0, TAU), r.range(-0.5, 1.6), 0, id === 'shoe' ? 1.3 : 1); }
  }
  private signs() {
    const o = this.o, serif = (px: number) => `${px}px Georgia, "Times New Roman", serif`;
    // Now serving. It has said the same for a very long time.
    const f = o.stage(); f.dye('wood', DARKWOOD, 1.4).box(0, -0.75, -0.08, 4.4, 1.5, 0.14); f.dye('brass', GOLD).rod([-1.9, 0.75, -0.05], [-1.9, 40, -0.05], 0.02, 0.02, 4, false); f.rod([1.9, 0.75, -0.05], [1.9, 40, -0.05], 0.02, 0.02, 4, false); for (const y of [-0.77, 0.73]) f.box(0, y, 0, 4.5, 0.05, 0.05); const m = o.mesh(f, { lamps: [{ x: 0, y: -1.5, z: 1, r: 6, rgb: [8, 5.5, 3], dark: true }] }); o.lamps.pop(); m.position.set(0, 6.3, HALL.counter - 0.6);
    this.board = o.sign(4.1, 1.3, (g, W, h) => { g.fillStyle = '#0d120f'; g.fillRect(0, 0, W, h); g.textAlign = 'center'; g.fillStyle = '#d9c08a'; g.font = serif(h * 0.24); g.fillText('Now serving', W / 2, h * 0.3); g.fillStyle = '#ffd982'; g.font = `bold ${serif(h * (this.shown > 3 ? 0.36 : 0.52))}`; g.fillText(this.shown === 2 ? '2' : this.shown === 3 ? '3' : this.c.has('over') ? 'everybody' : '4,000,000,107', W / 2, h * 0.82); }, { k: 1 }); this.board.position.set(0, 6.3, HALL.counter - 0.5);
    const w = this.word = o.sign(5.4, 1.1, (g, W, h) => { g.textAlign = 'center'; g.font = `bold ${serif(h * 0.86)}`; g.lineWidth = 3; g.strokeStyle = '#5a3a10'; g.fillStyle = '#ffd27a'; g.fillText('WELCOME', W / 2, h * 0.8); g.strokeText('WELCOME', W / 2, h * 0.8); }, { clear: true, k: 1.1 }); w.position.set(0, 5.1, HALL.south - 0.12); w.rotation.y = Math.PI; w.visible = this.has('gave-word');
    for (const id of EIGHT) { const b = BAYS[id], p = o.sign(3.4, 0.5, (g, W, h) => { g.fillStyle = '#6b4a1a'; g.fillRect(0, 0, W, h); g.fillStyle = '#1c1206'; g.textAlign = 'center'; g.font = serif(h * 0.6); g.fillText(STRANGE_BY[id].name, W / 2, h * 0.7); }, { k: 0.75 }); p.position.set(b.side * (H - 0.29), BAY.h - 0.74, b.z); p.rotation.y = -b.side * Math.PI / 2; }
  }
  /** Things in the hall that move: a ladder, a bell, a ticket machine. */
  private loose() {
    const o = this.o, l = o.stage(); l.dye('wood', [0.3, 0.15, 0.065]); for (const z of [-0.3, 0.3]) { l.rod([1.1, 0, z], [0, G + 0.6, z], 0.05, 0.045, 8); l.at(1.1, 0.09, z, () => { l.dye('brass', GOLD).lathe([[0.09, -0.03], [0.09, 0.03], [0.001, 0.03]], 12); l.dye('wood', [0.3, 0.15, 0.065]); }, 0, 0, 1.57); } for (let i = 1; i < 44; i++) { const u = i / 44; l.rod([1.1 * (1 - u), u * (G + 0.4), -0.3], [1.1 * (1 - u), u * (G + 0.4), 0.3], 0.022, 0.022, 6); } l.dye('brass', GOLD).box(-0.1, G + 0.3, 0, 0.12, 0.12, 0.8);
    this.ladder = new THREE.Group(); this.ladder.position.set(LADDER.x - 0.35, 0, -29); o.mesh(l, { move: true, parent: this.ladder }); o.group.add(this.ladder); const r = o.stage(); r.dye('brass', GOLD).rod([LADDER.x - 0.62, G + 0.25, LADDER.z0 - 1], [LADDER.x - 0.62, G + 0.25, -18.2], 0.03, 0.03, 6, false); r.rod([LADDER.x - 0.62, G + 0.25, -13.8], [LADDER.x - 0.62, G + 0.25, LADDER.z1 + 2], 0.03, 0.03, 6, false); o.mesh(r);
    const b = new Stage(o.ground); b.dye('wood', DARKWOOD).lathe([[0.001, 0.03], [0.13, 0.03], [0.14, 0]], 18); b.dye('brass', GOLD, 1.2).lathe([[0.115, 0.03], [0.11, 0.07], [0.075, 0.115], [0.02, 0.135], [0.001, 0.137]], 22); b.rod([0, 0.13, 0], [0, 0.165, 0], 0.012, 0.012, 8); b.ball(0, 0.168, 0, 0.02, 8); this.bell = new THREE.Group(); this.bell.position.set(HALL.bell.x, 1.15, HALL.bell.z + 0.25); o.mesh(b, { move: true, parent: this.bell }); o.group.add(this.bell);
    const t = o.stage(), M = HALL.machine; t.set(M.x, 0, M.z, () => { t.dye('brass', GOLD, 0.8).lathe([[0.001, 0], [0.24, 0], [0.26, 0.04], [0.06, 0.1], [0.045, 0.2], [0.045, 1], [0.07, 1.03]], 18); t.dye('wood', [0.4, 0.05, 0.04]).box(0, 1.02, 0, 0.42, 0.5, 0.3, 0.5); t.dye('brass', GOLD).box(0, 1.5, 0, 0.46, 0.05, 0.34); t.at(0, 1.27, 0, () => t.lathe([[0.17, 0.15], [0.19, 0.17], [0.17, 0.19]], 20), 0, 1.57); t.dye('paper', CREAM); t.at(0, 1.27, 0.16, () => t.lathe([[0.001, 0.01], [0.15, 0.01]], 20), 0, 1.57); t.box(0, 1.0, 0.18, 0.13, 0.11, 0.006); t.dye('wood', DARKWOOD).box(0, 1.1, 0.16, 0.2, 0.03, 0.05); t.post(0, 0, 0, 0.3, 1.5); t.glow(0, 2.2, 0.8, 5, [5, 3.4, 1.8], true); }); o.mesh(t);
  }
  /** Small things, still on their way down. */
  private snow() {
    const r = new Rng(0x50f); for (const [id, n, k] of [['shoe', 16, 1.5], ['key', 26, 1.8], ['umbrella', 18, 1.1], ['hat', 12, 1.2], ['book', 20, 1.3], ['watch', 12, 2]] as [Prop, number, number][]) { const w = new Stage(this.o.ground); PROPS[id](w, id === 'umbrella' ? r.pick(COATS) : undefined); const mesh = this.o.many(w, n); this.dust.push({ mesh, seeds: Array.from({ length: n }, () => r.next() * 1000) }); mesh.userData.k = k; }
  }
  private people() {
    const F = this.o.folk, w = (id: 'three' | 'brolly' | 'tall') => () => { const q = WAITERS[id], l = this.has('over') ? q.over : this.has('open') ? q.open : q.before; this.o.say(id, l[this.idle++ % l.length]!); };
    F.add({ who: 'three', at: V(-6.55, 0, 12.6), turn: Math.PI / 2, cast: 0, cloth: [0.12, 0.11, 0.1], trim: [0.4, 0.3, 0.1], pose: 'sit', talk: w('three') }); F.add({ who: 'brolly', at: V(6.55, 0, 9), turn: -Math.PI / 2, cast: 2, cloth: [0.06, 0.13, 0.2], trim: [0.5, 0.36, 0.12], pose: 'sit', talk: w('brolly') }); F.add({ who: 'tall', at: V(6.55, 0, -7.2), turn: -Math.PI / 2, cast: 4, cloth: [0.2, 0.07, 0.06], trim: [0.5, 0.4, 0.2], pose: 'sit', talk: w('tall') });
  }

  /** The player has just come in. */
  begin() {
    const c = this.c; this.off = c.has('over') && c.has('signed') && !c.has('off'); if (c.has('over') && c.has('signed')) { if (this.off) c.done('off'); else c.undo('off'); } if (this.off) { const L = ISLES.lake; this.clerk.root.position.set(L.at.x - 9, L.at.y - 0.18, L.at.z + 18); this.clerk.root.rotation.y = 0.5; const p = this.o.folk.body('pim'); if (p) { p.at.set(0, 0.22, HALL.clerk.z + 0.6); p.turn = 0; } }
    this.clerk.tall = c.has('named') || c.has('name-given') ? 1 : 0;
  }

  redraw() { this.shown = 5; this.board.redraw(); }

  // ---- The counter

  private get atWork() { return !this.off; }
  private ring() { const o = this.o; this.rung = 0; ding(o.d); if (this.off) return; if (!this.has('met')) { o.play('clerk', HELLO, (w) => { if (w === 'met') { this.c.done('met'); this.c.done('ticket'); } }); return; } this.speak(); }
  /** Whatever the clerk has to say, in order of how much it matters. */
  speak() {
    const o = this.o, c = this.c, B = o.book; if (!this.has('met')) return this.ring();
    const got = held(B); if (got.length) return this.hand(got[0]!); if (this.has('card') && !this.has('name-given')) return o.play('clerk', NAMED, (w) => { if (w === 'named') { c.done('name'); c.done('name-given'); this.clerk.tall = 1; c.audio.discover(); c.announce('Barnaby Brook', 'The clerk has a name again', 5); } });
    if (jobsDone(B) && !this.has('open')) return o.play('clerk', OPENED, (w) => { if (w === 'open') this.open(); });
    const back = waiting(B); if (back.length) return this.receive(back[0]!); if (ripe(B)) return o.finale.resume() ? undefined : o.play('clerk', LAST_FORM, (w) => { if (w.startsWith('by-')) c.done(w); if (w === 'ticket') o.finale.ticket(); });
    const over = this.has('over'), idle = over ? CLERK_OVER : CLERK_IDLE, left = missing(B), line = idle[this.idle++ % idle.length]!, own = OWN.filter((q) => !this.has(q));
    o.say('clerk', line, [...(over ? [] : [{ label: 'What are you still missing?', note: own.length ? 'The office’s own things' : 'Nothing. The office is open', pick: () => this.wants(own) }]), { label: 'Where are the eight places?', note: left.length ? 'Name, star and distance' : 'All eight have been put right', pick: () => this.ledger() }, { label: 'How are things sorted here?', pick: () => o.say('clerk', idle[this.idle++ % idle.length]!, [{ label: 'Go on', pick: () => this.speak() }]) }]);
  }
  private wants(own: Own[]) { const say: Record<Own, string> = { stamp: 'My stamp is in Gloves', ink: 'the red ink is in Tempers', word: 'the word is in the aviary, with Corin', pim: 'Pim is in one of the pools, by the lake', key: 'the key is through the little door to your right', name: 'and my name is in the long drawer, up the ladder' }; this.o.say('clerk', own.length ? `${own.map((q) => say[q]).join(', ').replace(/^./, (x) => x.toUpperCase())}. The tubes and the train are behind me.` : 'Nothing at all. It is a very odd feeling. I keep patting my pockets.', [{ label: 'Something else', pick: () => this.speak() }]); }
  private hand(what: Own) {
    const o = this.o, c = this.c; if (what === 'name') return; const again = held(o.book).length > 1 || (this.has('card') && !this.has('name-given')); this.show(what); c.audio.confirm();
    o.say('clerk', CLERK_HANDED[what], [{ label: again ? 'And there is this' : 'You are welcome', pick: () => { this.show(null); if (again) this.speak(); else c.talk.close(); } }], null); c.done(`gave-${what}`); if (what === 'word') { this.word.visible = true; ping(o.d, 523, 0.12, 2, 'triangle'); ping(o.d, 784, 0.1, 2.4, 'triangle', 0.15); }
  }
  private open() {
    const o = this.o, c = this.c; ding(o.d); this.rung = 0; let n = 0; const flip = () => { if (o.air.uT.value < 0 || n > 6) return; n++; puff(o.d, 2400, 0.2, 0.05); if (n === 2) { this.shown = 3; this.board.redraw(); } if (n === 6) { this.shown = 4; this.board.redraw(); ding(o.d); } else setTimeout(flip, n === 2 ? 900 : 220); }; setTimeout(flip, 500);
    c.done('open'); c.audio.discover(); c.announce('The office is open', 'Now serving: you', 6); o.say('clerk', OPEN_AFTER, [{ label: 'Show me the ledger', pick: () => this.ledger() }], 'In a moment');
  }
  /** Something has come back. It goes on the counter, is looked at, and is stamped. */
  private receive(id: Away) {
    const o = this.o, c = this.c, R = RETURNS[id]; this.show(id); rustle(o.d);
    o.play('clerk', R.scene, (w) => { if (w !== 'stamp') return; o.busy = 1.6; this.clerk.stamp(() => { stamp(o.d); c.shake(0.25); c.done(`in-${id}`); this.show(null); this.bays.light(id); setTimeout(() => { if (o.ready && this.o.c.walker) thud(o.d, 0.4); }, 700); c.audio.discover(); c.announce(STRANGE_BY[id].name, `${R.item}. Received, and stamped`, 5); const more = waiting(o.book).length; if (more) c.say('More has come in', 'Speak to the clerk again.'); else if (!ripe(o.book)) c.say(`A light has come on in the bay for ${STRANGE_BY[id].name}`, missing(o.book).length ? 'Ask the clerk where the others are.' : 'The clerk still needs the office’s own things.'); }); });
  }
  private show(what: Own | Away | null) {
    if (this.item) { this.o.group.remove(this.item); this.item = null; } if (!what) return; const w = new Stage(this.o.ground); SMALL[what]?.(w); if (w.empty) return; const m = (this.item = this.o.mesh(w, { move: true })); m.position.set(0, 1.17, HALL.counter + 0.35);
  }

  /** The eight: what each is, where it is, and how it stands. */
  ledger() {
    const o = this.o; o.say('clerk', this.has('open') ? 'Here we are. Eight entries. Which one?' : 'I cannot open it, but I know it by heart. Which one?', EIGHT.map((id) => ({ label: STRANGE_BY[id].name, note: this.has(`in-${id}`) ? 'Put right, and stamped in' : o.book.right(id) ? 'Put right. Ask the clerk to stamp it in' : this.where(id), pick: () => this.entry(id) })), 'Close the book');
  }
  private where(id: Away) { const s = strangeStars(findHome()).get(id)!, a = this.o.w.sys.star.pos, d = Math.hypot(s.pos[0] - a[0], s.pos[1] - a[1], s.pos[2] - a[2]); return `At ${s.name}, ${d.toFixed(0)} light years from here`; }
  entry(id: Away) { const d = STRANGE_BY[id], back = () => this.ledger(), done = this.o.book.right(id); this.o.say('clerk', `“${d.ticket}” ${d.what} ${done ? 'You have put it right.' : `${this.where(id).replace('At', 'It is at')}. ${d.todo}`}`, [{ label: 'Another entry', pick: back }], 'Close the book'); }
  private plate(id: Away) { const d = STRANGE_BY[id], done = this.o.book.right(id), s = strangeStars(findHome()).get(id)!; this.o.page(d.name, `${d.ticket}\n\n${d.what}\n\n${this.has(`in-${id}`) ? `Returned: ${RETURNS[id].item.toLowerCase()}. Received, and stamped.` : done ? 'It has been put right. Ask the clerk to stamp it in.' : `Not yet put right. ${this.where(id)}. Press M in your ship for the galaxy map, and look for ${s.name}.\n\n${d.todo}`}`); }

  acts(f: V3): Act[] {
    const out: Act[] = [], o = this.o, c = this.c; if (f.y > 2000 || (Math.abs(f.x) > 40 && !this.off)) return out;
    if (this.off) { const p = this.clerk.root.position; if (p.distanceTo(f) < 5) out.push({ key: 'clerk-off', pos: p, reach: 4.6, label: 'Talk to Barnaby Brook', do: () => { o.say('clerk', CLERK_OFF); } }); }
    else if (f.y < 3) { out.push({ key: 'bell', pos: V(HALL.bell.x, 0, HALL.counter + 1.3), reach: 2.2, label: this.has('met') ? 'Ring the bell' : 'Ring the bell on the counter', do: () => this.ring() }); if (this.has('met')) { out.push({ key: 'clerk', pos: V(-0.1, 0, HALL.counter + 1.3), reach: 2.4, label: waiting(o.book).length ? 'Speak to the clerk. Something has come in' : this.has('name-given') ? 'Speak to Barnaby Brook' : 'Speak to the clerk', do: () => this.speak() }, { key: 'ledger', pos: V(HALL.ledger.x - 0.3, 0, HALL.counter + 1.3), reach: 1.9, label: 'Look at the ledger', do: () => this.ledger() }); } }
    if (f.y < 3 && !this.has('took')) out.push({ key: 'machine', pos: V(HALL.machine.x, 0, HALL.machine.z), reach: 2, label: 'Take a ticket', do: () => { c.done('took'); rustle(o.d, 0.2); ping(o.d, 988, 0.06, 0.4, 'triangle', 0.05); o.page('Your ticket', 'Number 4,000,000,107\n\nThere are 4,000,000,105 people in front of you.\n\nPlease have ready: your name, what you have lost, and where you had it last. If you know where you had it last, please go back and look there first.'); } });
    if (f.y < 3) for (const id of EIGHT) { const b = BAYS[id]; if (Math.abs(f.z - b.z) < 6 && Math.sign(f.x) === b.side) out.push({ key: `plate-${id}`, pos: V(b.side * (H - 0.8), 0, b.z), reach: 3.4, label: `Read the plate: ${STRANGE_BY[id].name}`, do: () => this.plate(id) }); }
    const l = this.ladder.position; if (f.y < 3) out.push({ key: 'ladder', pos: V(LADDER.x + 0.6, 0, l.z), reach: 2.2, label: 'Climb the ladder', do: () => this.climb(true) }); else if (f.y > G - 1 && f.x < 0) out.push({ key: 'down', pos: V(LADDER.x - 1.1, G, l.z), reach: 1.9, label: 'Climb down the ladder', do: () => this.climb(false) }); return out;
  }
  private climb(up: boolean) {
    const o = this.o, z = this.ladder.position.z, a = V(LADDER.x + 0.75, 0, z), b = V(LADDER.x - 0.55, G + 0.02, z), T = 2.6; let step = 0; o.ride = { t: 0, floor: 'stand', step(_dt, f) { const u = Math.min(1, this.t / T), k = up ? u : 1 - u; f.lerpVectors(a, b, k); f.y = Math.max(0, (G + 0.05) * k); if (this.t > step) { step += 0.21; ping(o.d, 180 + Math.random() * 40, 0.08, 0.08, 'triangle'); } return u < 1; }, over: () => { const w = o.c.walker; if (w) { w.pos.set(up ? LADDER.x - 1.5 : LADDER.x + 1.2, up ? G : 0, z); } } };
  }
  sights(f: V3): Sight[] {
    const out: Sight[] = []; if (f.y > 2000) return out; const p = this.clerk.root.position; if (this.has('met') && p.distanceTo(f) < 30) out.push({ key: 'clerk', pos: V(p.x, p.y + 4.1, p.z), label: this.has('name-given') ? 'Barnaby Brook' : 'The Clerk', sub: this.off ? 'Having an afternoon off' : 'Lost property', css: '#ffe0a0' });
    if (f.y < 6 && Math.abs(f.x) < 16) for (const id of EIGHT) { const b = BAYS[id]; if (Math.abs(f.z - b.z) < 9 && !this.has(`in-${id}`)) out.push({ key: `bay-${id}`, pos: V(b.side * (H - 0.5), 5.6, b.z), label: STRANGE_BY[id].name, sub: this.o.book.right(id) ? 'Put right. Not yet stamped in' : 'Not yet put right', css: STRANGE_BY[id].css }); } return out;
  }
  mark(k: string): V3 | null { return k === 'bell' ? V(HALL.bell.x, 1.7, HALL.bell.z) : k === 'machine' ? V(HALL.machine.x, 1.9, HALL.machine.z) : k === 'clerk' ? (this.atWork ? V(0, 2.2, HALL.counter) : V(0, 2, HALL.counter)) : k === 'ledger' ? V(HALL.ledger.x, 1.9, HALL.ledger.z) : k === 'home' ? V(0, 2, HALL.home.z) : null; }

  private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private p = V(); private x = V(); private v = V();
  update(dt: number, f: V3 | null) {
    const t = this.o.time, K = this.clerk; K.look = f && f.distanceTo(K.root.position) < 26 && this.has('met') ? this.v.copy(f) : f && this.rung < 6 ? this.v.copy(f) : f && f.distanceTo(K.root.position) < 7 && this.o.c.talk.isOpen ? this.v.copy(f) : null; if (f && f.distanceTo(K.root.position) < 90) K.update(dt); this.bays.update(dt, t);
    this.rung += dt; this.bell.scale.y = 1 - 0.12 * Math.max(0, 1 - this.rung * 7); if (this.o.has('over') && this.shown !== 5 && !this.o.finale.playing) { this.shown = 5; this.board.redraw(); }
    // The ladder comes along the wall to whoever is standing by it, like a dog that is not sure it is allowed.
    if (f && !this.o.ride && f.x < -7 && f.x > -16 && f.z > LADDER.z0 - 3 && f.z < LADDER.z1 + 3 && f.y < 20) { const l = this.ladder.position, up = f.y > G - 1, want = Math.max(LADDER.z0, Math.min(LADDER.z1, f.z)), shy = want > -18.6 && want < -13.4 ? (want < -16 ? -18.6 : -13.4) : want, d = shy - l.z; if (Math.abs(d) > (up ? 1 : 1.4)) { const v = Math.sign(d) * Math.min(Math.abs(d), dt * 7); l.z += v; if ((this.wheel += Math.abs(v)) > 0.9) { this.wheel = 0; ping(this.o.d, 900 + Math.random() * 200, 0.012, 0.09, 'triangle'); } } }
    if (f && Math.abs(f.x) < 90 && f.y < 60) for (const { mesh, seeds } of this.dust) { seeds.forEach((s, i) => { const x = ((s * 7.31) % 26) - 13, z = ((s * 3.77) % 92) - 54, v = 1.1 + (s % 1) * 1.3, y = TALL * 0.7 - ((t * v + s * 9) % (TALL * 0.7)), k = smoothstep(9, 15, y) * smoothstep(TALL * 0.7, TALL * 0.6, y) * mesh.userData.k; this.q.setFromAxisAngle(this.x.set(Math.sin(s), Math.cos(s * 2), Math.sin(s * 3)).normalize(), t * (0.4 + (s % 0.7)) + s); mesh.setMatrixAt(i, this.m.compose(this.p.set(x + Math.sin(t * 0.3 + s) * 1.2, y, z), this.q, this.x.setScalar(Math.max(1e-3, k)))); }); mesh.instanceMatrix.needsUpdate = true; }
  }
}
/** What is handed over the counter, near enough life size. */
const SMALL: Partial<Record<Own | Away, (w: Works) => void>> = {
  stamp: (w) => { w.ink('wood', [0.26, 0.1, 0.04]).lathe([[0.001, 0.26], [0.045, 0.24], [0.03, 0.15], [0.022, 0.08], [0.07, 0.05], [0.075, 0]], 16); }, ink: (w) => { w.ink('glass', [0.6, 0.04, 0.03]).lathe([[0.001, 0], [0.09, 0], [0.1, 0.02], [0.1, 0.13], [0.04, 0.17], [0.04, 0.2]], 18); w.ink('wood', [0.2, 0.1, 0.05]).lathe([[0.036, 0.19], [0.036, 0.25], [0.001, 0.255]], 12); }, word: (w) => { w.ink('brass', [0.7, 0.48, 0.18]); for (let i = 0; i < 7; i++) w.box(-0.36 + i * 0.12, 0, 0, 0.08, 0.16 + (i % 2) * 0.03, 0.03); }, key: (w) => w.at(0, 0.03, 0, () => PROPS.key(w), 0, 1.57, 0, 2), pim: (w) => PROPS.hat(w, [0.2, 0.1, 0.04]),
  kitchen: (w) => w.ink('wood', [0.05, 0.05, 0.055]).lathe([[0.2, 0], [0.34, 0], [0.35, 0.04], [0.34, 0.08], [0.2, 0.08], [0.2, 0]], 28), orchard: (w) => { w.ink('paper', [0.62, 0.55, 0.42]).lathe([[0.001, 0.01], [0.1, 0.01], [0.18, 0.05]], 24); w.ink('wood', [0.16, 0.06, 0.02]).ball(0, 0.07, 0, 0.06, 14, 1.4); w.ink('lamp', [0.1, 0.4, 0.6]).ball(0.022, 0.09, 0.03, 0.035, 10); }, animal: (w) => { w.ink('paper', [0.5, 0.52, 0.55]); w.rod([-0.12, 0.05, 0], [0.1, 0.05, 0], 0.045, 0.045, 14); w.ball(0.12, 0.05, 0, 0.07, 14); w.ink('cloth', [0.5, 0.05, 0.04]).rod([0.18, 0.05, 0], [0.3, 0.01, 0.12], 0.008, 0.008, 5); }, house: (w) => { w.ink('brass', [0.62, 0.42, 0.15]).lathe([[0.1, 0], [0.1, 0.02], [0.03, 0.03], [0.03, 0.09], [0.08, 0.12], [0.09, 0.17], [0.05, 0.21], [0.001, 0.215]], 20); },
  tuesday: (w) => { w.ink('paper', [0.66, 0.6, 0.46]).box(0, 0, 0, 0.34, 0.012, 0.44); w.ink('paper', [0.5, 0.05, 0.04]).box(0, 0.012, -0.15, 0.34, 0.004, 0.12); }, song: (w) => { w.ink('glass', [0.28, 0.1, 0.2]).lathe([[0.001, 0], [0.1, 0], [0.11, 0.03], [0.11, 0.2], [0.08, 0.24]], 20); w.ink('lamp', [0.9, 0.35, 0.65]).ball(0, 0.1, 0, 0.05, 12); w.ink('brass', [0.62, 0.42, 0.15]).lathe([[0.09, 0.24], [0.09, 0.28], [0.001, 0.285]], 18); }, sleeper: (w) => { w.ink('cloth', [0.55, 0.55, 0.62]); for (let i = 0; i < 4; i++) w.box(0, i * 0.05, 0, 0.6 - i * 0.02, 0.045, 0.4 - i * 0.02); }, mirror: (w) => PROPS.hat(w),
};

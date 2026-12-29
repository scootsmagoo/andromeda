import { TAU, type Rgb } from '../core/math';
import { Grand } from './evil-upper';
import type { P3 } from './flagship-rooms';
import { CHAIR, UPPER } from './flagship-upper';
import { device, pennant } from './grim';
import { K, type Prof } from './stationkit';

/** Where the orders come from: a black balcony over two pits of officers, each with one thing to do and somebody behind them to see it done. */

const COLD: Rgb = [0.78, 0.9, 1], RED: Rgb = [1, 0.07, 0.035], HOT: Rgb = [1, 0.2, 0.12], GREEN: Rgb = [0.2, 1, 0.42], BLACK: Rgb = [0.024, 0.025, 0.03], SLATE: Rgb = [0.1, 0.105, 0.122], RIB: Rgb = [0.052, 0.054, 0.064], CLOTH: Rgb = [0.22, 0.008, 0.01];
/** The pit: what each desk is for, who sits at it, where, and the colour of its glass. */
const DESKS: readonly (readonly [sign: string, post: string, x: number, z: number, tone: Rgb])[] = [
  ['HELM', 'helm', -2.1, -12.4, COLD], ['DRIVES', 'drives', 2.1, -12.4, COLD], ['NAVIGATION', 'navigation', -6.4, -11.9, COLD], ['SENSORS', 'sensors', 6.4, -11.9, COLD], ['PORT BATTERY', 'gunnery', -10.7, -11.4, HOT], ['STARBOARD BATTERY', 'gunnery', 10.7, -11.4, HOT],
  ['SIGNALS', 'signals', -6.4, -7.6, HOT], ['FLEET', 'flight', 6.4, -7.6, HOT], ['SHIELDS', 'shields', -11, -7.1, COLD], ['WINGS', 'flight', 11, -7.1, HOT],
  ['INTERCEPTS', 'signals', -6.4, -3.3, HOT], ['DAMAGE', 'drives', 6.4, -3.3, COLD], ['MISSILES', 'gunnery', -11, -2.8, HOT], ['WATCH', 'sensors', 11, -2.8, COLD],
];

export class WarBridge extends Grand {
  protected override amb = { up: [2.6, 2.75, 3.2] as Rgb, side: [2.7, 2.85, 3.3] as Rgb, down: [1.5, 0.42, 0.36] as Rgb };

  *build(): Generator<void, void> {
    const { k } = this, X = 21, Z0 = -16, Z1 = 16, H = 11.4, U = UPPER;
    this.shell(-X, X, Z0, Z1, H, { wall: SLATE, low: BLACK, floor: [0.056, 0.058, 0.068], ceil: [0.06, 0.062, 0.072], amb: [1, 1, 1], skip: 'n', step: 1.2 });
    this.window(X, Z0, H);
    this.balcony(X, Z1, U);
    yield;
    for (const [sign, job, x, z, tone] of DESKS) this.desk(sign, job, x, z, tone);
    // Light in the floor of the pit, so that boots cast shadows upwards.
    for (const s of [-1, 1]) { k.glow(RED, 4.5); for (const z of [-9.9, -5.4, -1]) k.box(s * 8.7, 0, z, 9, 0.02, 0.09); for (const z of [-10, -5]) this.pool(s * 8.7, 7.4, z, COLD, 5, 13); this.pool(s * 8, 0.8, 1.6, RED, 3, 8); this.walk(s * 4.3, -13.6, 0, 1, 14); }
    yield;
    this.seat();
    this.plot(8.6);
    yield;
    this.back(Z1, U);
    this.sides(X, U);
    yield;
    this.roof(X, Z0, Z1, H);
    yield* this.bake();
  }

  /** The view, and what holds it up. The middle bay is widest, for one person in particular. */
  private window(X: number, Z0: number, H: number) {
    const { k } = this, lean = (y: number) => Z0 - 0.4 - (y - 0.3) * 0.47;
    for (const x of [-20.6, -15.6, -10.4, -4.6, 4.6, 10.4, 15.6, 20.6]) {
      const big = Math.abs(x) > 20 || Math.abs(x) < 5, w = big ? 0.8 : 0.3;
      k.mat(RIB, K.metal, x).toward([x, 0.2, lean(0.2)], [x, H + 0.4, lean(H + 0.4)], (l) => { k.box(0, 0, 0, w, l, big ? 0.9 : 0.5, 0.06); if (big) k.glow(RED, 6).box(0, 0, 0.48, 0.07, l, 0.04); });
    }
    k.mat(RIB, K.metal).box(0, 0, Z0 - 0.3, X * 2, 0.4, 0.9, 0.05); k.box(0, H - 0.4, lean(H) + 0.7, X * 2, 0.9, 2.2, 0.1); k.box(0, 8.1, lean(8.1), X * 2, 0.14, 0.4, 0.03);
    for (const s of [-1, 1]) k.mat(RIB, K.wall).quad([s * X, 0, s > 0 ? lean(0) : Z0], [s * X, 0, s > 0 ? Z0 : lean(0)], [s * X, H, s > 0 ? Z0 : lean(H)], [s * X, H, s > 0 ? lean(H) : Z0]);
    k.mat(RIB, K.wall).quad([-X, H, lean(H) - 0.3], [X, H, lean(H) - 0.3], [X, H, Z0], [-X, H, Z0]);
    k.glow(RED, 6).box(0, 0.42, Z0 + 0.12, X * 2 - 1, 0.05, 0.06); this.pool(0, 1.2, Z0 + 1.6, RED, 2.4, 12);
    this.blocks.push({ x0: -X, x1: X, z0: Z0, z1: Z0 + 0.5, y0: 0, y1: 6 });
  }

  /** The deck above the pits, the arm of it that carries the chair, and two stairs down. */
  private balcony(X: number, Z1: number, U: number) {
    const { k } = this;
    const deck = (x0: number, x1: number, z0: number, z1: number) => { k.mat([0.056, 0.058, 0.068], K.tile).sheet([x0, U, z1], [x1 - x0, 0, 0], [0, 0, z0 - z1], 0.9); this.blocks.push({ x0, x1, z0, z1, y0: 0, y1: U }); };
    deck(-X, X, 3, Z1); deck(-3.4, 3.4, -10.4, 3);
    // Two red lines from the lift to the chair, round the table. Nobody has ever needed the hint.
    k.glow(RED, 5); for (const s of [-1, 1]) { k.box(s * 2.6, U, -3.2, 0.09, 0.016, 13.4); k.at(0, U, 8.6, () => k.lathe([[3.72, 0.012], [3.62, 0.012]], 30, { a0: s > 0 ? 0.77 : Math.PI + 0.77, a1: s > 0 ? Math.PI - 0.77 : TAU - 0.77 })); k.box(s * 2.6, U, 12.7, 0.09, 0.016, 3); }
    k.mat(SLATE, K.hull, 6);
    k.sheet([X, 0, 3], [3.4 - X, 0, 0], [0, U, 0], 1.2); k.sheet([-3.4, 0, 3], [3.4 - X, 0, 0], [0, U, 0], 1.2);
    k.sheet([3.4, 0, 3], [0, 0, -13.4], [0, U, 0], 1.2); k.sheet([-3.4, 0, -10.4], [0, 0, 13.4], [0, U, 0], 1.2); k.sheet([3.4, 0, -10.4], [-6.8, 0, 0], [0, U, 0], 1.2);
    // Buttresses under it, and a hem of light along its lip.
    for (const s of [-1, 1]) for (let i = 0; i < 5; i++) { const z = -9.4 + i * 2.9; k.mat(RIB, K.metal, i).box(s * 3.55, 0, z, 0.34, U - 0.3, 0.5, 0.06); }
    for (const [x0, z0, x1, z1] of [[-3.4, 3, -3.4, -8.2], [3.4, -8.2, 3.4, 3], [3.4, 3, 14, 3], [18, 3, X, 3], [-14, 3, -3.4, 3], [-X, 3, -18, 3]] as const) {
      this.rail(x0, z0, x1, z1, U); k.glow(RED, 7).box((x0 + x1) / 2, U - 0.2, (z0 + z1) / 2, Math.abs(x1 - x0) + 0.1, 0.08, Math.abs(z1 - z0) + 0.1);
    }
    k.mat(RIB, K.metal).box(0, U, -10.34, 6.8, 0.12, 0.12, 0.03); for (const q of [-1, 1]) k.box(q * 3.34, U, -9.3, 0.12, 0.12, 2.1, 0.03);
    k.glow(RED, 7).box(0, U - 0.2, -10.4, 6.9, 0.08, 0.08);
    this.blocks.push({ x0: -3.4, x1: 3.4, z0: -10.4, z1: -10.25, y0: U, y1: U + 1.1 }, ...[-1, 1].map((q) => ({ x0: q * 3.34 - 0.08, x1: q * 3.34 + 0.08, z0: -10.4, z1: -8.2, y0: U, y1: U + 1.1 })));
    for (const s of [-1, 1]) {
      for (let i = 0; i < 12; i++) { const y = ((i + 1) / 12) * U, z = -3.6 + (i + 0.5) * 0.55; k.mat([0.07, 0.073, 0.085], K.tile).box(s * 16, 0, z, 3.6, y, 0.56); k.glow(RED, 4).box(s * 16, y - 0.05, z - 0.285, 3.2, 0.025, 0.012); this.blocks.push({ x0: s * 16 - 1.8, x1: s * 16 + 1.8, z0: z - 0.28, z1: 3, y0: 0, y1: y }); }
      for (const q of [-1.86, 1.86]) { k.mat(this.L.steel, K.metal).rod([s * 16 + q, 1, -3.6], [s * 16 + q, U + 1.06, 3], 0.045, 6); this.blocks.push({ x0: s * 16 + q - 0.06, x1: s * 16 + q + 0.06, z0: -3.6, z1: 3, y0: 0, y1: U + 1.06 }); }
      this.pool(s * 16, 7, -1.5, COLD, 4, 10);
      this.post('guard', s * 13.4, 3.7, 0, 1, false, U + 0.4); this.post('guard', s * 18.6, 3.7, 0, 1, false, U + 0.4);
    }
  }

  override pool(x: number, y: number, z: number, c: Rgb, p: number, r: number) { super.pool(x, y, z, c, p * 1.7, r); }
  /** One desk, its name, a tall back to the chair, and the officer in it. */
  private desk(sign: string, job: string, x: number, z: number, tone: Rgb) {
    const { k } = this, ry = -x * 0.022, s = Math.sin(ry), c = Math.cos(ry);
    this.console(x, 0, z, ry, 3.2, tone, true);
    k.at(x, 0, z, () => { k.glow(RED, 5).box(0, 0.06, 0.36, 3.1, 0.04, 0.03); k.mat(CLOTH, K.leaf).box(0, 0.56, 1.13, 0.36, 0.5, 0.035, 0.01); k.mat(BLACK, K.metal).box(0, 0.5, 0.36, 2.1, 0.2, 0.03); this.sign(sign, [0, 0.53, 0.385], 0, 0.14, COLD, 5, 1.9); }, ry);
    this.pool(x, 3, z + 0.8, COLD, 1.3, 4.5);
    this.post(job, x + s * 0.93, z + c * 0.93, -s, -c, true, 0.1);
  }

  /** The chair. It has no brakes, no belt, and no doubt about whose it is. */
  private seat() {
    const { k } = this, [cx, cy, cz] = CHAIR;
    k.at(cx, cy, cz, () => {
      k.mat(BLACK, K.metal, 4).lathe([[1.15, 0], [1.08, 0.1], [0.42, 0.17], [0.3, 0.42]], 8, { flat: true }); k.glow(RED, 8).lathe([[1.17, 0.02], [1.17, 0.06]], 40);
      k.mat(CLOTH, K.leaf).box(0, 0.42, 0, 0.72, 0.13, 0.7, 0.05); k.box(0, 0.54, 0.31, 0.56, 1.06, 0.1, 0.04);
      k.mat(BLACK, K.metal).box(0, 0.36, 0.02, 0.98, 0.1, 0.86, 0.04); k.box(0, 0.45, 0.42, 0.9, 1.34, 0.14, 0.05); k.box(0, 1.74, 0.43, 0.62, 0.42, 0.12, 0.05); k.box(0, 2.1, 0.44, 0.3, 0.34, 0.1, 0.04);
      for (const s of [-1, 1]) {
        k.mat(BLACK, K.metal).box(s * 0.49, 0.42, 0.0, 0.18, 0.28, 0.84, 0.04); k.glow(s > 0 ? GREEN : HOT, 5).box(s * 0.49, 0.702, -0.24, 0.1, 0.012, 0.2);
        for (let i = 0; i < 3; i++) k.mat(RIB, K.metal, i).toward([s * (0.44 + i * 0.05), 0.9 + i * 0.16, 0.5], [s * (0.86 + i * 0.2), 2.35 - i * 0.5, 0.72], (l) => k.box(0, 0, 0, 0.13, l, 0.07, 0.02));
      }
      k.glow(RED, 6).box(0, 0.62, 0.502, 0.05, 1.5, 0.02); for (const s of [-1, 1]) k.box(s * 0.462, 0.5, 0.42, 0.015, 1.24, 0.04);
    });
    this.solid(cx, cz + 0.06, 1.1, 0.9, 1.6, cy, 0); this.pool(cx, cy + 5, cz + 0.6, COLD, 5, 9);
    this.post('adjutant', 2, cz + 2.4, -0.25, -1, false, cy + 0.4); this.post('greatgun', -2.45, cz + 0.55, 0.5, -1, false, cy + 0.4);
    // The key to the great gun has a stand of its own, where the chair can keep an eye on it.
    k.at(-2.75, cy, cz - 0.15, () => { k.mat(BLACK, K.metal).box(0, 0, 0, 0.5, 0.95, 0.36, 0.05); k.glow(GREEN, 6, K.engine).at(0, 0.96, 0, () => k.lathe([[0.15, 0], [0.13, 0.05], [0, 0.06]], 16)); k.glow(GREEN, 5).box(0, 0.3, 0.185, 0.3, 0.03, 0.02); }, 0.46);
    this.solid(-2.75, cz - 0.15, 0.6, 0.5, 1, cy, 0); this.pool(-2.6, cy + 1.6, cz, GREEN, 1.1, 3.5);
  }

  /** The table on the command deck: this ship, and everything that has the bad luck to be near it. */
  private plot(Z: number) {
    const { k, rng } = this, U = UPPER, y = U + 2.35;
    k.mat(BLACK, K.metal).at(0, U, Z, () => { k.lathe([[2.5, 0], [2.1, 0.12], [1.9, 0.74], [2.55, 0.9], [2.55, 1.02], [2.36, 1.04], [2.3, 0.96], [0, 0.96]], 12, { flat: true }); });
    k.glow(RED, 1.1).at(0, U + 0.965, Z, () => k.lathe([[2.28, 0], [0, 0.002]], 48)); for (const r of [0.7, 1.3, 1.9]) k.glow(HOT, 5).at(0, U + 0.972, Z, () => k.lathe([[r + 0.02, 0], [r, 0.002]], 48));
    k.glow(RED, 6).at(0, U, Z, () => k.lathe([[2.565, 0.93], [2.565, 0.99]], 48));
    // The moon in it, drawn in lines, with the dish where it should be.
    const ball = (x: number, yy: number, zz: number, R: number, c: Rgb, p: number, n = 7) => {
      for (let i = 1; i < n; i++) { const a = (i / n) * Math.PI, r = Math.sin(a) * R, h = -Math.cos(a) * R; k.glow(c, i * 2 === n ? p * 2.4 : p).at(x, yy, zz, () => k.lathe([[r, h - 0.008], [r, h + 0.008]], 40)); }
      for (let i = 0; i < 10; i++) k.glow(c, p * 0.8).at(x, yy, zz, () => k.lathe(Array.from({ length: 15 }, (_, q) => [Math.sin((q / 14) * Math.PI) * R, -Math.cos((q / 14) * Math.PI) * R] as Prof), 1, { a0: -0.011, a1: 0.011 }), (i / 10) * TAU);
    };
    ball(0, y, Z, 0.78, HOT, 2.6, 8);
    k.glow(GREEN, 7).at(0.36, y + 0.4, Z - 0.56, () => k.lathe([[0.2, 0], [0.22, 0.01], [0.05, -0.06], [0.03, -0.06]], 20), -0.57, Math.PI / 2 - 0.7);
    for (const [r, t] of [[1.35, 0.16], [1.75, -0.1]] as const) k.glow(COLD, 2).at(0, y, Z, () => k.lathe([[r, 0], [r + 0.014, 0.003]], 60), 0, t, 0.08);
    ball(1.62, y + 0.32, Z - 0.5, 0.17, COLD, 3, 5); ball(-1.2, y - 0.16, Z + 0.62, 0.11, COLD, 3, 5);
    for (let i = 0; i < 22; i++) { const a = rng.range(0, TAU), r = rng.range(1.05, 2.2), mine = i % 3 > 0; k.glow(mine ? HOT : COLD, 7).at(Math.cos(a) * r, y + rng.range(-0.7, 0.7), Z + Math.sin(a) * r, () => k.lathe([[0.035, 0], [0, 0.11]], 3, { flat: true }), a); }
    this.solid(0, Z, 4.6, 4.6, 1.1, U, 0); this.pool(0, U + 2, Z, HOT, 3.4, 7); this.pool(0, U + 6, Z, COLD, 4, 10);
    for (const [a, job] of [[0.15, 'plot'], [2.0, 'legions'], [3.3, 'plot'], [4.35, 'legions'], [5.2, 'plot']] as const) this.post(job, Math.cos(a) * 3.05, Z + Math.sin(a) * 3.05, -Math.cos(a), -Math.sin(a), false, U + 0.4);
  }

  /** The wall behind: the lift, the guard on it, and the device over it, for anybody who had forgotten where they were. */
  private back(Z1: number, U: number) {
    const { k } = this, H = 11.4;
    this.lifts.push({ name: 'Bridge', p: [0, U, Z1 - 1.9], d: [0, 0, -1] }); this.calls.push({ p: [0, U, Z1 - 1.9] });
    k.at(0, U, Z1 - 0.1, () => {
      k.mat(RIB, K.metal).box(0, 0, 0.05, 3.8, 3.3, 0.6, 0.12); k.mat([0.075, 0.078, 0.09], K.metal).box(-0.66, 0.06, 0.32, 1.28, 2.7, 0.14, 0.03); k.box(0.66, 0.06, 0.32, 1.28, 2.7, 0.14, 0.03);
      k.glow(RED, 9).box(0, 2.88, 0.36, 2.6, 0.09, 0.08); for (const s of [-1, 1]) k.box(s * 1.62, 0.1, 0.36, 0.06, 2.8, 0.06); this.k.text(this.signs, 'LIFT', 0, 3.0, 0.37, 0.2, COLD, 6);
    }, Math.PI);
    this.pool(0, U + 4.2, Z1 - 2.4, COLD, 4, 8);
    k.at(0, U + 5.5, Z1 - 0.12, () => { device(k, 1.75, 1.7); k.mat(RIB, K.metal); for (let i = 0; i < 24; i++) { const a = (i / 24) * TAU; k.at(Math.sin(a) * 2.45, Math.cos(a) * 2.45, 0.05, () => k.box(0, -0.12, 0, 0.16, i % 6 ? 0.34 : 0.8, 0.14, 0.02), 0, 0, -a); } }, Math.PI);
    for (const s of [-1, 1]) {
      pennant(k, s * 5.2, H - 0.7, Z1 - 0.3, 1.9, 4.6, Math.PI); pennant(k, s * 14.8, H - 0.7, Z1 - 0.3, 1.9, 4.6, Math.PI);
      k.mat(RIB, K.hull, s).box(s * 3.4, U, Z1 - 0.4, 0.8, H - U, 0.9, 0.1); k.glow(RED, 7).box(s * 3.4, U + 0.2, Z1 - 0.88, 0.08, H - U - 0.4, 0.04);
      this.post('guard', s * 2.7, Z1 - 1.5, 0, -1, false, U + 0.4);
      // Clerks' desks, for writing down what was ordered and at what time.
      this.console(s * 10, U, Z1 - 1.1, Math.PI, 5, s > 0 ? HOT : COLD, false); this.post('clerk', s * 9.2, Z1 - 2.05, 0, 1, false, U + 0.4); this.pool(s * 10, U + 4, Z1 - 3, COLD, 3.4, 8);
    }
    this.walk(-12, 12.6, 1, 0, 7); this.walk(12, 5.4, -1, 0, 6);
  }

  /** The great gun on one side and the legions on the other, each with a wall of its own. */
  private sides(X: number, U: number) {
    const { k } = this, art = this.dials(), [u0, v0, u1, v1] = art.uv, du = (u1 - u0) / 6;
    const glass = (x: number, y: number, z: number, w: number, h: number, ry: number, q: number, c: Rgb, p: number) => k.at(x, y, z, () => { k.mat(BLACK, K.metal).box(0, -h / 2 - 0.1, -0.05, w + 0.24, h + 0.2, 0.1, 0.03); k.glow(c, p, K.screen).quad([-w / 2, -h / 2, 0.02], [w / 2, -h / 2, 0.02], [w / 2, h / 2, 0.02], [-w / 2, h / 2, 0.02], [u0 + du * q + 0.001, v0, u0 + du * (q + 1) - 0.001, v1]); }, ry);
    for (const s of [-1, 1]) {
      const ry = (-s * Math.PI) / 2, tone = s < 0 ? GREEN : HOT;
      for (let i = 0; i < 2; i++) { const z = 6.4 + i * 5; this.console(s * 19.5, U, z, ry, 3.8, tone, false); glass(s * (X - 0.14), U + 3.3, z, 4.2, 2.5, ry, s < 0 ? (i ? 1 : 0) : i ? 5 : 3, tone, 2); this.post(s < 0 ? 'gunnery' : i ? 'adjutant' : 'legions', s * 18.55, z, s, 0, false, U + 0.4); this.pool(s * 18.4, U + 4.4, z, COLD, 3, 7); }
      k.mat(BLACK, K.metal).box(s * (X - 0.12), U + 5.05, 8.9, 0.12, 0.7, 6, 0.03); this.sign(s < 0 ? 'GREAT GUN' : 'LEGIONS', [s * (X - 0.2), U + 5.2, 8.9], ry, 0.42, s < 0 ? GREEN : COLD, 6);
      // Down in the pit the walls are all glass between ribs.
      for (let i = 0; i < 4; i++) { const z = -13.6 + i * 4.2; glass(s * (X - 0.14), 3, z, 3.4, 2.7, ry, (i * 2 + (s > 0 ? 1 : 0)) % 6, i % 2 ? HOT : COLD, 1.7); k.mat(RIB, K.hull, i).box(s * (X - 0.3), 0, z + 2.1, 0.7, 11.4, 0.5, 0.08); k.glow(RED, 6).box(s * (X - 0.67), 0.3, z + 2.1, 0.04, 10.6, 0.08); this.pool(s * (X - 2), 6.6, z, COLD, 2.6, 7); }
    }
  }

  /** Beams running at the window, and a crown of light over the table. */
  private roof(X: number, Z0: number, Z1: number, H: number) {
    const { k } = this;
    for (let i = -4; i <= 4; i++) {
      k.mat(RIB, K.hull, i).box(i * 4.8, H - 0.8, 0, 0.7, 0.8, Z1 - Z0, 0.1); k.glow(RED, 4).box(i * 4.8, H - 0.82, 0, 0.1, 0.03, Z1 - Z0 - 1);
      if (i < 4 && i !== -1 && i !== 0) for (const z of [-9, 1, 11]) { k.glow(COLD, 7).box(i * 4.8 + 2.4, H - 0.14, z, 0.5, 0.08, 6.4); this.pool(i * 4.8 + 2.4, H - 0.6, z, COLD, 3.2, 12); }
    }
    for (let j = 0; j < 4; j++) k.mat(RIB, K.hull, j).box(0, H - 0.5, -11 + j * 8, X * 2, 0.5, 0.6, 0.08);
    const ring = (r: number, y: number, w: number) => { k.mat(BLACK, K.metal).at(0, y, 8.6, () => this.hoop(r, w, 0.16, 48)); k.at(0, y, 8.6, () => { this.thread(r, w, RED, 7, 0.05, 48); k.glow(COLD, 7).lathe([[r - w * 0.5, -0.17], [r + w * 0.5, -0.17]], 48); }); };
    ring(3.7, H - 1.5, 0.24); ring(2.2, H - 2.1, 0.18);
    for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU, at = (r: number, y: number): P3 => [Math.cos(a) * r, y, 8.6 + Math.sin(a) * r]; k.mat(this.L.steel, K.metal).rod(at(3.7, H - 1.5), at(3.7, H), 0.035, 5); k.rod(at(2.2, H - 2.1), at(3.7, H - 1.5), 0.03, 5); }
    this.pool(0, H - 2.2, 8.6, COLD, 5, 12); this.pool(0, H - 1, -4, COLD, 4, 13);
  }
}

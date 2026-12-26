import { TAU, type Rgb } from '../core/math';
import { CLOTHS, COOL, CREAM, DAY, INK, PALE, Room, WARM, WOOD, type Gap, type P3 } from './flagship-rooms';
import { plantTree } from './stationdeck';
import { K } from './stationkit';

/** The family deck, forward of the hangar on the same level: Main Street and what opens off it. Hangar deck axes. */

export const STREET = { w: 11, z0: -334, z1: -124, h: 15 } as const;
const HOME: readonly Rgb[] = [[0.42, 0.34, 0.24], [0.3, 0.33, 0.31], [0.4, 0.37, 0.32], [0.36, 0.25, 0.2], [0.28, 0.31, 0.36], [0.4, 0.32, 0.18]];
const NAMES = ['Ota & Bel', 'The Marrows', '3 Lantern Row', 'Quill, Quill & Pip', 'Please knock', 'Night shift: shh', 'Dovetail', 'The Ansems', 'Cat lives here', 'Halloran + 4', 'Tamsin and Io', 'No. 12 and a half'];

export class Street extends Room {
  *build(): Generator<void, void> {
    const { k, L, rng } = this, { w: W, z0, z1, h: H } = STREET;
    // The lobby: out of the promenade, turn left for home.
    this.shell(-14, 100, z1, -108, 13, { wall: [0.4, 0.38, 0.35], low: [0.2, 0.2, 0.21], floor: [0.26, 0.25, 0.23], ceil: [0.26, 0.25, 0.24], amb: [2.1, 1.88, 1.58], step: 2.2, skip: 'e', s: [[86, 27.2, 12.8]], n: [[0, W * 2, 13]] });
    this.floor(72.8, 98.6, -112, -104, 12); this.floor(-W + 0.2, W - 0.2, z1 - 3, z1 + 3, 12);
    this.glazing();
    k.mat(L.alt, K.metal).box(86, 11.6, -108, 28, 1.5, 1, 0.2);
    this.sign('PROMENADE', [86, 10.6, -108.7], Math.PI, 1.1, [1, 0.86, 0.6], 8);
    this.sign('MAIN STREET', [0, 11.7, z1 + 0.3], 0, 1.7, [1, 0.8, 0.5], 9);
    this.sign('HANGAR  •  MARKET', [86, 9.4, -108.7], Math.PI, 0.6, DAY, 4);
    for (let i = 0; i < 8; i++) { const x = -4 + i * 14; k.mat([0.12, 0.12, 0.12], K.metal).box(x, 12.4, -116, 8, 0.5, 5, 0.1); k.glow(DAY, 6).box(x, 12.3, -116, 7, 0.1, 4); this.lamp(x, 11.6, -116, DAY, 26, 16); k.mat(L.alt, K.metal, i).box(x + 7, 11.9, -116, 0.7, 1.1, 16, 0.1); }
    this.lift('Main Street', 22, -108.1, Math.PI);
    ['Bridge', 'Garden', 'Engine room'].forEach((s, i) => this.lift(null, 31 + i * 9, -108.1, Math.PI, `TO THE ${s}`, s));
    for (const x of [30, 52, 70]) { this.pot(x, z1 + 1, 1.9, 0, true); this.bench(x - 5, z1 + 0.7, 3, true, WOOD, 0, -1); this.walk(x - 5, z1 + 1.9, 0, 1); }
    this.mural(60, z1 + 0.06);
    this.walk(4, -116, 1, 0, 86); this.walk(86, -112, 0, -1); this.walk(92, -120, -1, 0, 70);
    yield;

    // The street itself. A strip of false sky keeps ship's time.
    const gaps = (s: number): Gap[] => (s > 0 ? [[-154, 3.4, 3.2], [-206, 4, 3.4]] : [[-158, 4.4, 3.6], [-178, 4.4, 3.6]]);
    this.shell(-W, W, z0, z1, H, { wall: [0.38, 0.35, 0.31], floor: [0.24, 0.23, 0.21], ceil: [0.2, 0.21, 0.24], amb: [2, 1.86, 1.62], step: 1.8, skip: 's', e: gaps(1), w: gaps(-1) });
    k.glow([0.72, 0.88, 1], 3.6).quad([-3.6, H - 0.25, z0 + 1], [3.6, H - 0.25, z0 + 1], [3.6, H - 0.25, z1 - 1], [-3.6, H - 0.25, z1 - 1]);
    for (let z = z0 + 5; z < z1; z += 10) { k.mat(L.alt, K.metal, z).box(0, H - 0.9, z, W * 2, 0.9, 0.7, 0.1); this.lamp(0, H - 1.6, z + 5, [0.9, 0.96, 1], 34, 19); for (const s of [-1, 1]) k.mat(L.alt, K.metal, z).toward([s * W, 11.4, z], [s * (W - 3.4), H - 0.6, z], (l) => k.box(0, 0, 0, 0.4, l, 0.5, 0.06)); }
    for (const s of [-1, 1]) { k.mat(L.steel, K.metal).rod([s * 4.4, H - 0.6, z0], [s * 4.4, H - 0.6, z1], 0.16, 7); k.mat(L.trim, K.metal).rod([s * 4.9, H - 0.55, z0], [s * 4.9, H - 0.55, z1], 0.1, 6); k.mat([0.3, 0.27, 0.21], K.tile).sheet([s * 6.6 - 0.25, 0.008, z1], [0.5, 0, 0], [0, 0, z0 - z1], 3); }
    yield;
    // Fronts, two storeys of them.
    const M = 10.5, n = Math.round((z1 - z0) / M);
    let shop = 0, home = 0;
    const shops: [string, Rgb][] = [['Bakery', WARM], ['Library', DAY], ['Mended Things', WARM], ['Sickbay', COOL], ['Barber', DAY], ['Seed Swap', [0.7, 1, 0.6]], ['Tea', WARM], ['Post Room', DAY], ['Instruments', WARM], ['Toys, Lent', [1, 0.6, 0.45]]];
    for (let i = 0; i < n; i++) for (const s of [-1, 1]) {
      const z = z1 - (i + 0.5) * M, open = gaps(s).some((g) => Math.abs(g[0] - z) < M / 2 + g[1] / 2);
      this.balcony(s, z, M, i * 2 + s);
      if (open) { this.gateway(s, z, M, gaps(s)); continue; }
      if ((i + (s > 0 ? 1 : 0)) % 2) { const q = shops[shop++ % shops.length]!; this.shopfront(s, z, M, q[0], q[1]); } else this.doorstep(s, z, NAMES[home++ % NAMES.length]!, home);
      if (i % 3 === 2) yield;
    }
    this.sign('MESS HALL', [-W + 0.25, 4.4, -158], Math.PI / 2, 0.75, [1, 0.72, 0.4], 9); this.sign('MESS HALL', [-W + 0.25, 4.4, -178], Math.PI / 2, 0.75, [1, 0.72, 0.4], 9);
    this.sign('SCHOOL', [W - 0.25, 4.0, -154], -Math.PI / 2, 0.7, [1, 0.86, 0.45], 9); this.sign('LANTERN ROW  1 - 36', [W - 0.25, 4.2, -206], -Math.PI / 2, 0.55, DAY, 7);
    for (let i = 0; i < 5; i++) this.drawing([W - 0.06, 1.3, -158.2 - i * 0.62], -Math.PI / 2, i + 2);
    yield;
    // Down the middle: trees, benches, lamps, a fountain where the street widens in everyone's mind.
    for (let i = 0; i < 8; i++) {
      const z = z1 - 14 - i * 25;
      if (i === 4) { this.fountain(0, z); continue; }
      k.mat([0.34, 0.33, 0.3], K.wall, i).box(0, 0, z, 3, 0.55, 5.4, 0.1); k.mat([0.035, 0.024, 0.016], K.leaf).box(0, 0.5, z, 2.7, 0.1, 5.1);
      for (let q = 0; q < 34; q++) k.mat(q % 4 ? [0.045, 0.1, 0.028] : rng.pick([[0.34, 0.1, 0.13], [0.4, 0.3, 0.07], [0.26, 0.14, 0.34]] as Rgb[]), K.leaf, q).ball(rng.range(-1.2, 1.2), 0.62, z + rng.range(-2.4, 2.4), rng.range(0.1, 0.22), 6);
      plantTree(k, rng, 0, 0.55, z, rng.range(7, 9.5));
      this.solid(0, z, 3, 5.4, 0.9);
      for (const s of [-1, 1]) { this.bench(s * 2.1, z, 3.2, false); this.walk(s * 3.1, z + 0.5, s, 0); }
      this.streetlamp(2.2, z - 6); this.streetlamp(-2.2, z + 6);
    }
    // Bunting, and somebody's washing.
    for (let z = z1 - 24; z > z0 + 10; z -= 25) for (let i = 0; i < 22; i++) {
      const t = (i + 0.5) / 22, x = -W + 1.4 + t * (W * 2 - 2.8), y = 9.4 - Math.sin(t * Math.PI) * 1.5;
      k.mat(CLOTHS[i % CLOTHS.length]!, K.metal, i); const a: P3 = [x - 0.24, y, z], b: P3 = [x + 0.24, y, z], c: P3 = [x, y - 0.5, z]; k.tri(c, b, a); k.tri(c, a, b);
    }
    for (const [z, y] of [[-190, 8.4], [-262, 8.8]] as const) { k.mat(L.steel).rod([-W + 1.3, y, z], [W - 1.3, y - 0.2, z], 0.012, 4); for (let i = 0; i < 9; i++) { const small = i % 3 === 0; k.mat(rng.pick(CLOTHS), K.metal, i).box(-5.4 + i * 1.3, y - (small ? 0.55 : 1), z, small ? 0.42 : 0.7, small ? 0.5 : 0.95, 0.02); if (small) k.box(-5.4 + i * 1.3, y - 0.3, z, 0.7, 0.2, 0.022); } }
    // Chalk games, a parked tricycle, footballs.
    for (let i = 0; i < 8; i++) k.mat([0.5, 0.48, 0.44], K.paint, i).box(5.2 + (i % 3 === 1 ? 0.24 : i % 3 === 2 ? -0.24 : 0), 0.006, -232 - i * 0.5, 0.44, 0.008, 0.44);
    this.trike(5.6, -170, 0.7); this.trike(-6.2, -243, 2.4);
    for (const [x, z] of [[4.8, -226], [-5.2, -285], [7.4, -262]] as const) k.mat([0.4, 0.1, 0.04], K.metal).ball(x, 0.12, z, 0.12, 12);
    yield;
    // The far end: the ship's family tree, and lifts.
    const e = z0 + 0.06;
    k.mat([0.12, 0.17, 0.2], K.wall, 9).box(0, 3.6, z0, 15, 8.6, 0.2, 0.05);
    for (let i = 0; i < 150; i++) { const a = i * 2.39996, r = Math.sqrt(i / 150) * 3.7, x = Math.cos(a) * r * 1.6, y = 8.2 + Math.sin(a) * r * 0.95; k.mat(rng.pick([[0.08, 0.2, 0.06], [0.14, 0.28, 0.08], [0.34, 0.26, 0.05]] as Rgb[]), K.metal, i).box(x, y, e + 0.1, 0.52, 0.26, 0.05, 0.02); }
    k.mat(WOOD, K.metal).box(0, 3.8, e + 0.08, 0.7, 3, 0.1, 0.02);
    this.sign('EVERY NAME ABOARD', [0, 3.2, e + 0.15], 0, 0.5, DAY, 5);
    for (const s of [-1, 1]) this.lift(s > 0 ? null : 'Street end', s * 5.6, z0 + 0.1, 0, s > 0 ? 'TO THE GARDEN' : 'LIFT', s > 0 ? 'Garden' : undefined);
    this.lamp(0, 9, z0 + 4, DAY, 20, 14);
    for (const [x, l] of [[4.6, 190], [-4.6, 190], [6.4, 190], [-6.4, 190]] as const) this.walk(x, z1 - 8, 0, -1, l);
    this.walk(2, z0 + 4, -1, 0); this.walk(-6, z0 + 6, 1, 0, 12);
    yield* this.bake();
  }

  /** The lobby's own stretch of the long window. */
  private glazing() {
    const { k, L } = this;
    for (const z of [-108.4, -116, -123.6]) k.mat(L.alt, K.metal, z).box(99.5, 0, z, 1, 13, 0.8, 0.12);
    for (const [y, h] of [[0, 0.62], [4.7, 0.16], [8.9, 0.16], [12.4, 0.6]] as const) k.mat(L.alt, K.metal, y).box(99.5, y, -116, 0.5, h, 16, 0.05);
    this.blocks.push({ x0: 98.6, x1: 100, z0: -124, z1: -104, y0: 0, y1: 1.1 });
  }
  private mural(x: number, z: number) {
    const { k, rng } = this;
    k.mat([0.03, 0.05, 0.09], K.wall, 2).box(x, 3.6, z, 22, 6.6, 0.16, 0.04);
    for (let i = 0; i < 260; i++) { const a = i * 0.21, r = 0.4 + i * 0.034, s = rng.range(0.05, 0.22); k.glow(rng.pick([[1, 0.75, 0.45], [0.6, 0.8, 1], [1, 0.9, 0.8], [0.9, 0.5, 0.7]] as Rgb[]), rng.range(0.4, 2)).box(x + Math.cos(a + (i % 2) * Math.PI) * r + rng.range(-0.5, 0.5), 6.9 + Math.sin(a + (i % 2) * Math.PI) * r * 0.32 + rng.range(-0.25, 0.25), z + 0.1, s, s, 0.02); }
    this.sign('HOME IS WHERE THE HULL IS', [x, 2.9, z + 0.1], 0, 0.55, DAY, 4);
  }
  /** Upper storey: a door, lit windows, a balcony somebody lives on. */
  private balcony(s: number, z: number, M: number, i: number) {
    const { k, L, rng } = this, W = STREET.w, x = s * W, ry = (-s * Math.PI) / 2, col = HOME[(i + 40) % HOME.length]!, y = 5.6;
    k.mat(col, K.wall, i).box(x, y, z, 0.24, 6.2, M - 0.5, 0.05);
    k.mat(L.alt, K.metal, i).box(x - s * 0.7, y - 0.32, z, 1.5, 0.3, M - 0.3, 0.08);
    k.box(x - s * 0.15, y + 6.2, z, 0.7, 0.35, M - 0.3, 0.08);
    k.at(x - s * 0.13, y, z, () => {
      for (const [wx, ww] of [[-3.4, 1.7], [2.9, 2.6]] as const) {
        const on = rng.chance(0.72);
        on ? k.glow(rng.pick([WARM, WARM, DAY, COOL] as Rgb[]), rng.range(1.1, 2.6)) : k.mat(INK, K.glass);
        k.quad([wx - ww / 2, 0.9, 0], [wx + ww / 2, 0.9, 0], [wx + ww / 2, 2.6, 0], [wx - ww / 2, 2.6, 0]);
        k.mat(CREAM, K.metal).box(wx, 0.8, 0.02, ww + 0.3, 0.12, 0.16, 0.02); k.box(wx, 2.6, 0.02, ww + 0.3, 0.14, 0.12, 0.02);
        for (const q of [-1, 0, 1]) k.box(wx + (q * ww) / 2, 0.9, 0.02, 0.09, 1.7, 0.08);
        const c = rng.pick(CLOTHS); for (const q of [-1, 1]) k.mat(c, K.metal).box(wx + q * (ww / 2 - 0.16), 0.95, -0.0, 0.34, 1.6, 0.06, 0.02);
      }
      k.mat(rng.pick(CLOTHS), K.metal).box(0, 0, 0.03, 1.1, 2.3, 0.08, 0.02); k.glow(WARM, 9).box(0.95, 2.1, 0.08, 0.14, 0.24, 0.12, 0.03);
      if (i % 3 === 0) this.boxgarden(-3.4, 0.62, 0.24);
    }, ry);
    this.lamp(x - s * 1, y + 2.2, z, WARM, 6, 7);
    k.at(0, 0, 0, () => this.rail(x - s * 1.4, z - M / 2 + 0.2, x - s * 1.4, z + M / 2 - 0.2, y, false));
    if (rng.chance(0.7)) this.pot(x - s * 0.95, z + rng.range(-4, 4), rng.range(0.5, 0.78), y, true);
    if (rng.chance(0.5)) for (let q = 0; q < 14; q++) { const pz = z - 3 + q * 0.42, l = rng.range(0.3, 1.2); k.mat([0.05, 0.12, 0.035], K.leaf, q).ball(x - s * 1.46, y + 0.9 - l * 0.5, pz, 0.16, 6, l * 0.5); }
    if (rng.chance(0.35)) { k.mat(rng.pick(CLOTHS), K.metal, i).box(x - s * 1.44, y + 0.2, z + rng.range(-3, 3), 0.05, 0.9, 1.1, 0.02); }
  }
  /** Beside the big doorways: a painted front, cut to fit, with a trellis and something growing on it. */
  private gateway(s: number, z: number, M: number, gaps: Gap[]) {
    const { k, rng } = this, x = s * (STREET.w - 0.02), g = gaps.find((q) => Math.abs(q[0] - z) < M / 2 + q[1] / 2)!, a = z - M / 2 + 0.3, b = z + M / 2 - 0.3, col = HOME[Math.abs(Math.round(g[0])) % HOME.length]!;
    k.mat(col, K.wall, 3).box(x, Math.max(g[2] + 0.3, 3.7), z, 0.14, 1.5, b - a, 0.03);
    for (const [p, q] of [[a, Math.min(b, g[0] - g[1] / 2 - 0.4)], [Math.max(a, g[0] + g[1] / 2 + 0.4), b]] as const) {
      if (q - p < 0.8) continue;
      const m = (p + q) / 2, l = q - p;
      k.mat(col, K.wall, 3).box(x, 0, m, 0.14, 3.7, l, 0.03);
      k.mat(WOOD, K.metal);
      for (let i = 0; i <= Math.floor(l / 0.5); i++) k.box(x - s * 0.12, 0.5, p + 0.2 + i * 0.5, 0.04, 2.9, 0.04);
      for (let i = 0; i < 6; i++) k.box(x - s * 0.12, 0.7 + i * 0.5, m, 0.04, 0.04, l - 0.2);
      for (let i = 0; i < l * 26; i++) k.mat(i % 9 ? [0.05, 0.12, 0.035] : rng.pick([[0.42, 0.3, 0.4], [0.44, 0.12, 0.14]] as Rgb[]), K.leaf, i).ball(x - s * 0.2, 0.5 + 3 * rng.next() ** 1.4, p + rng.range(0.1, l - 0.1), rng.range(0.06, 0.16), 5);
      k.mat([0.3, 0.13, 0.07], K.metal).box(x - s * 0.35, 0, m, 0.5, 0.5, l - 0.3, 0.05); this.solid(x - s * 0.3, m, 0.6, l, 0.6, 0, 0.3);
      this.lamp(x - s * 1.2, 3, m, WARM, 6, 6);
    }
  }
  private boxgarden(x: number, y: number, z: number) {
    const { k, rng } = this;
    k.mat(WOOD, K.metal).box(x, y, z, 1.8, 0.22, 0.3, 0.03);
    for (let q = 0; q < 9; q++) k.mat(q % 3 ? [0.05, 0.11, 0.03] : rng.pick([[0.42, 0.09, 0.06], [0.44, 0.33, 0.05], [0.4, 0.38, 0.42]] as Rgb[]), K.leaf, q).ball(x - 0.75 + q * 0.19, y + 0.28, z, 0.11, 6);
  }
  private shopfront(s: number, z: number, M: number, name: string, tone: Rgb) {
    const { k, L, rng } = this, W = STREET.w, x = s * (W - 0.02), ry = (-s * Math.PI) / 2, hw = M / 2 - 0.9, cloth = rng.pick(CLOTHS);
    k.at(x, 0, z, () => {
      // Window painted in depth: shelves and goods in a shallow lit case.
      k.mat([0.2, 0.15, 0.1], K.wall, z).box(0, 0, 0.0, M - 0.8, 5.1, 0.16, 0.04);
      k.glow(tone, 0.55).quad([-hw, 0.8, 0.1], [hw - 1.7, 0.8, 0.1], [hw - 1.7, 3.3, 0.1], [-hw, 3.3, 0.1]);
      for (let q = 0; q < 3; q++) {
        k.mat(WOOD, K.metal).box(-0.85, 0.78 + q * 0.82, 0.3, hw * 2 - 1.75, 0.05, 0.42);
        for (let r = 0; r < 13; r++) if (rng.chance(0.85)) { const h = rng.range(0.14, 0.5), gx = -hw + 0.25 + r * ((hw * 2 - 2.1) / 13); k.mat(rng.pick([...CLOTHS, WOOD, CREAM]), K.metal, r); rng.chance(0.5) ? k.box(gx, 0.83 + q * 0.82, 0.3, rng.range(0.14, 0.32), h, 0.24, 0.02) : k.at(gx, 0.83 + q * 0.82, 0.3, () => k.lathe([[0.1, 0], [0.12, h * 0.4], [0.07, h * 0.8], [0.08, h], [0, h]], 9)); }
        k.glow(tone, 7).box(-0.85, 1.52 + q * 0.82, 0.12, hw * 2 - 1.8, 0.03, 0.03);
      }
      k.mat(L.alt, K.metal, z); for (const q of [-hw - 0.1, hw - 1.6, hw + 0.1]) k.box(q, 0, 0.3, 0.2, 3.7, 0.5, 0.05); k.box(0, 3.55, 0.3, M - 1.4, 0.24, 0.5, 0.05); k.box(-0.85, 0, 0.3, hw * 2 - 1.7, 0.78, 0.48, 0.05);
      k.mat(rng.pick(CLOTHS), K.metal).box(hw - 0.75, 0.02, 0.14, 1.4, 2.7, 0.12, 0.03); k.glow(tone, 1.6).quad([hw - 1.2, 1.2, 0.21], [hw - 0.3, 1.2, 0.21], [hw - 0.3, 2.4, 0.21], [hw - 1.2, 2.4, 0.21]);
      k.mat(cloth, K.metal, z); const a: P3 = [-hw, 3.1, 1.5], b: P3 = [hw, 3.1, 1.5], c: P3 = [hw, 3.75, 0.4], d: P3 = [-hw, 3.75, 0.4]; k.quad(a, b, c, d); k.quad(b, a, d, c); k.box(0, 2.88, 1.5, hw * 2, 0.24, 0.03);
      this.k.text(this.signs, name, 0, 4.45, 0.12, 0.72, tone, 8, hw * 1.8);
    }, ry);
    this.lamp(x - s * 1.2, 3.9, z, tone, 13, 9); this.lamp(x - s * 1, 1.8, z, tone, 7, 6);
    this.solid(x - s * 0.2, z, 0.8, M - 1, 3.6, 0, 0.4);
    this.walk(x - s * 1.7, z - 0.1, s, 0);
    if (rng.chance(0.6)) for (const q of [-1.6, 1.4]) { this.table(x - s * 2.5, z + q, 0.8, 0.8, PALE, 0.8); this.chair(x - s * 2.5, z + q + 0.75, 0, cloth); this.chair(x - s * 2.5, z + q - 0.75, Math.PI, cloth); }
  }
  /** A front door with a life behind it. */
  private doorstep(s: number, z: number, who: string, i: number) {
    const { k, rng } = this, W = STREET.w, x = s * (W - 0.02), ry = (-s * Math.PI) / 2, col = HOME[i % HOME.length]!, at = (lx: number, lz: number): [number, number] => [x - s * lz, z + s * lx];
    k.at(x, 0, z, () => {
      k.mat(col, K.wall, i).box(0, 0, 0, 9.7, 5.2, 0.16, 0.04);
      k.mat([0.32, 0.31, 0.29], K.tile).box(0, 0, 0.7, 2.2, 0.16, 1.3, 0.04);
      k.mat(rng.pick(CLOTHS), K.metal).box(0, 0.16, 0.08, 1.15, 2.3, 0.1, 0.03); k.mat(CREAM, K.metal).box(-0.68, 0.16, 0.08, 0.16, 2.5, 0.2, 0.03); k.box(0.68, 0.16, 0.08, 0.16, 2.5, 0.2, 0.03); k.box(0, 2.5, 0.08, 1.52, 0.18, 0.24, 0.03);
      k.glow(WARM, 2).quad([-0.3, 1.6, 0.14], [0.3, 1.6, 0.14], [0.3, 2.2, 0.14], [-0.3, 2.2, 0.14]);
      k.mat([0.5, 0.36, 0.12]).ball(0.42, 1.25, 0.16, 0.045, 8); k.glow(WARM, 12).box(0.98, 2.2, 0.14, 0.16, 0.28, 0.14, 0.04);
      k.text(this.signs, who, 0, 2.86, 0.12, 0.24, DAY, 5, 3);
      for (const wx of [-3, 3]) {
        const on = rng.chance(0.7);
        on ? k.glow(WARM, rng.range(1.2, 2.4)) : k.mat(INK, K.glass); k.quad([wx - 0.95, 1.1, 0.09], [wx + 0.95, 1.1, 0.09], [wx + 0.95, 2.7, 0.09], [wx - 0.95, 2.7, 0.09]);
        k.mat(CREAM, K.metal).box(wx, 1, 0.12, 2.3, 0.12, 0.2, 0.02); k.box(wx, 2.7, 0.1, 2.3, 0.14, 0.14, 0.02); for (const q of [-1, 0, 1]) k.box(wx + q * 0.95, 1.1, 0.1, 0.1, 1.6, 0.08);
        k.mat(rng.pick(CLOTHS), K.metal); for (const q of [-1, 1]) k.box(wx + q * 0.74, 1.12, 0.095, 0.36, 1.56, 0.03, 0.01);
        this.boxgarden(wx, 0.76, 0.24);
      }
    }, ry);
    // Shoes in a row, large to small.
    for (let q = 0; q < 2 + (i % 3); q++) this.shoes(...at(-1.6 - q * 0.36, 0.42), ry + Math.PI + rng.range(-0.2, 0.2), 1.1 - q * 0.2, rng.pick(CLOTHS));
    this.pot(...at(1.6, 0.55), 1.2, 0, i % 2 === 0);
    this.drawing([x - s * 0.1, 1.7, at(-1.3, 0)[1]], ry, i, 0.36);
    this.lamp(x - s * 1.1, 2.3, z, WARM, 8, 7);
    this.solid(x, z, 0.4, 9.7, 5, 0, 0);
    this.walk(x - s * 2.1, z + 0.4, rng.chance(0.5) ? s : -s, 0);
    if (i % 2) { this.bench(...at(3, 0.7), 1.8, false, WOOD, 0, 0); }
  }
  private streetlamp(x: number, z: number) {
    const { k, L } = this;
    k.mat(L.alt, K.metal).at(x, 0, z, () => k.lathe([[0.2, 0], [0.16, 0.3], [0.06, 0.4], [0.05, 3.3], [0.1, 3.36], [0, 3.36]], 10));
    k.glow([1, 0.82, 0.55], 14).ball(x, 3.55, z, 0.19, 12); k.mat(L.alt, K.metal).at(x, 3.74, z, () => k.lathe([[0.26, 0], [0.05, 0.14], [0, 0.2]], 12));
    this.lamp(x, 3.4, z, [1, 0.82, 0.55], 14, 10);
    this.solid(x, z, 0.24, 0.24, 3.5, 0, 0.3);
  }
  private fountain(x: number, z: number) {
    const { k, L } = this;
    k.mat([0.38, 0.37, 0.34], K.wall, 4).at(x, 0, z, () => k.lathe([[3.1, 0], [3.2, 0.1], [3.2, 0.5], [3, 0.58], [2.7, 0.56], [2.66, 0.3]], 36));
    k.mat([0.03, 0.075, 0.085], K.glass).at(x, 0.42, z, () => k.lathe([[2.68, 0], [0, 0.01]], 30));
    k.mat(L.trim, K.metal).at(x, 0, z, () => k.lathe([[0.5, 0.3], [0.3, 0.9], [0.24, 1.7], [1.2, 2.05], [1.26, 2.14], [0.3, 2.02], [0.2, 2.9], [0, 3]], 24));
    // A small bronze of the ship, polished at the bow by children's hands.
    k.mat([0.5, 0.33, 0.13], K.metal).loft([[-1.3, 0.05, 0.04], [-0.4, 0.34, 0.1], [0.7, 0.5, 0.14], [1.1, 0.4, 0.12]].map(([zz, w, h]) => [[w!, 3.3, zz], [w! * 0.4, 3.3 + h!, zz], [-w! * 0.4, 3.3 + h!, zz], [-w!, 3.3, zz], [0, 3.3 - h!, zz]].map((p) => [x + p[0]!, p[1]!, z + p[2]!]) as P3[]), { crease: 0.3 });
    k.box(x, 3.42, z + 0.4, 0.12, 0.42, 0.24, 0.03);
    for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU; k.glow([0.6, 0.85, 1], 2).ball(x + Math.cos(a) * 2.4, 0.44, z + Math.sin(a) * 2.4, 0.08, 6); k.mat([0.3, 0.42, 0.46], K.glass).rod([x + Math.cos(a) * 1.2, 2.1, z + Math.sin(a) * 1.2], [x + Math.cos(a) * 1.75, 0.45, z + Math.sin(a) * 1.75], 0.03, 5, 0.05); }
    this.lamp(x, 1.2, z, [0.6, 0.85, 1], 9, 7);
    this.solid(x, z, 5.6, 5.6, 0.6, 0, 0.8); this.solid(x, z, 2, 2, 3.4, 0, 0);
    for (const a of [0.6, 2.4, 4.2, 5.4]) this.walk(x + Math.cos(a) * 4.6, z + Math.sin(a) * 4.6, -Math.cos(a), -Math.sin(a));
  }
  private trike(x: number, z: number, ry: number) {
    const { k } = this;
    k.at(x, 0, z, () => { for (const [a, b, r] of [[0, -0.36, 0.2], [-0.2, 0.22, 0.13], [0.2, 0.22, 0.13]] as const) k.mat(INK, K.metal).at(a, r, b, () => k.lathe([[r - 0.04, -0.03], [r, -0.03], [r, 0.03], [r - 0.04, 0.03]], 14), 0, 0, Math.PI / 2); k.mat([0.45, 0.06, 0.04], K.metal).rod([0, 0.26, 0.22], [0, 0.44, -0.3], 0.03, 7); k.rod([0, 0.2, -0.36], [0, 0.62, -0.26], 0.025, 7); k.rod([-0.18, 0.64, -0.25], [0.18, 0.64, -0.25], 0.02, 6); k.box(0, 0.36, 0.14, 0.2, 0.05, 0.22, 0.02); }, ry);
  }
}

export class Mess extends Room {
  *build(): Generator<void, void> {
    const { k, L, rng } = this, X0 = -52, X1 = -12, Z0 = -190, Z1 = -146, H = 7.2;
    for (const z of [-158, -178]) this.way('x', z, X1, -11, 4.4, 3.6, [0.3, 0.24, 0.18]);
    this.shell(X0, X1, Z0, Z1, H, { wall: [0.4, 0.33, 0.24], low: [0.2, 0.13, 0.08], floor: [0.23, 0.19, 0.15], ceil: [0.2, 0.18, 0.16], amb: [1.8, 1.42, 1.02], e: [[-158, 4.4, 3.6], [-178, 4.4, 3.6]] });
    for (let i = 0; i < 6; i++) { k.mat(WOOD, K.metal).box((X0 + X1) / 2, H - 0.6, Z0 + 4 + i * 7.2, X1 - X0, 0.6, 0.5, 0.05); }
    // Long tables, so nobody eats alone.
    for (let r = 0; r < 5; r++) for (let c = 0; c < 3; c++) {
      const x = -41.5 + c * 10.4, z = -183 + r * 7.8;
      this.table(x, z, 7.4, 1.1, r % 2 ? PALE : [0.3, 0.19, 0.1], 0.6);
      for (const s of [-1, 1]) this.bench(x, z + s * 0.95, 7.2, true);
      for (const q of [-2.2, 2.2]) { k.mat(INK).rod([x + q, H, z], [x + q, 2.75, z], 0.014, 4); k.mat(L.trim, K.metal).at(x + q, 2.4, z, () => k.lathe([[0.42, 0], [0.14, 0.3], [0.04, 0.4]], 14)); k.glow(WARM, 16).ball(x + q, 2.44, z, 0.12, 8); this.lamp(x + q, 2.3, z, WARM, 14, 8); }
      if ((r + c) % 4 === 1) { this.highchair(x + 4.3, z, -Math.PI / 2); }
      this.walk(x - 1.6, z + 1.55, 0, -1); this.walk(x + 1.8, z - 1.55, 0, 1);
      if (c === 2) yield;
    }
    // The galley hatch along the port wall.
    const gx = X0 + 0.1;
    k.mat([0.42, 0.42, 0.41], K.metal, 3).box(X0 + 2.4, 0, -168, 1.1, 1, 26, 0.05); k.mat([0.5, 0.5, 0.49], K.metal).box(X0 + 2.4, 1, -168, 1.3, 0.06, 26.2, 0.02);
    this.solid(X0 + 2.4, -168, 1.3, 26, 1.06);
    for (let i = 0; i < 12; i++) { const z = -180 + i * 2.1; k.mat([0.3, 0.3, 0.3], K.metal).box(X0 + 2.4, 1.06, z, 0.8, 0.09, 1.5, 0.02); for (let q = 0; q < 6; q++) k.mat(rng.pick([[0.4, 0.2, 0.05], [0.12, 0.22, 0.05], [0.42, 0.34, 0.2], [0.34, 0.08, 0.04]] as Rgb[]), K.leaf, q).ball(X0 + 2.2 + (q % 2) * 0.36, 1.16, z - 0.5 + Math.floor(q / 2) * 0.5, 0.18, 7, 0.07); }
    k.glow(WARM, 9).box(X0 + 2.4, 2.3, -168, 0.3, 0.08, 25); k.mat([0.4, 0.4, 0.4], K.metal).box(X0 + 2.4, 2.4, -168, 1.2, 0.2, 26, 0.05);
    for (let i = 0; i < 6; i++) this.lamp(X0 + 3, 2.2, -179 + i * 4.4, WARM, 12, 7);
    k.glow([1, 0.8, 0.58], 1.1).quad([gx, 1.1, -156], [gx, 1.1, -180], [gx, 2.9, -180], [gx, 2.9, -156]);
    for (let i = 0; i < 40; i++) { k.mat(rng.pick([L.steel, INK, [0.4, 0.2, 0.08]] as Rgb[]), K.metal).at(gx + 0.24, rng.pick([1.2, 1.9]), -179 + i * 0.58, () => k.lathe([[0.14, 0], [0.16, 0.24], [0, 0.25]], 10)); }
    this.sign('TODAY: NOODLES. TOMORROW: ALSO NOODLES', [gx + 0.1, 3.9, -168], Math.PI / 2, 0.62, [1, 0.86, 0.62], 5, 24);
    this.sign('CLEAN PLATES GET SECONDS', [-32, 4.3, Z0 + 0.1], 0, 0.6, [1, 0.8, 0.5], 4);
    for (let i = 0; i < 16; i++) this.drawing([-46 + i * 1.9, 2.1 + ((i * 7) % 3) * 0.25, Z0 + 0.03], 0, i, 0.7);
    for (let i = 0; i < 14; i++) k.mat(CLOTHS[i % 6]!, K.metal).box(-48 + i * 2.5, 4.4, Z1 - 0.06, 1.3, 1.7, 0.05);
    for (const [x, z] of [[-14, -148], [-14, -168], [-14, -188], [-50, -148]] as const) this.pot(x, z, 1.9, 0, true);
    this.walk(-48, -152, 0, -1, 32); this.walk(X0 + 1.1, -174, 1, 0); this.walk(X0 + 1.1, -163, 1, 0); this.walk(-15, -150, 0, -1, 36);
    yield* this.bake();
  }
  private highchair(x: number, z: number, ry: number) {
    const { k } = this;
    k.at(x, 0, z, () => { k.mat(PALE, K.metal).box(0, 0.66, 0, 0.36, 0.04, 0.34, 0.01); k.box(0, 0.7, 0.16, 0.36, 0.36, 0.03, 0.01); k.box(0, 0.88, -0.2, 0.42, 0.03, 0.22, 0.01); for (const a of [-1, 1]) for (const b of [-1, 1]) k.rod([a * 0.24, 0, b * 0.24], [a * 0.16, 0.68, b * 0.15], 0.018, 5); k.mat([0.4, 0.12, 0.05]).ball(0.05, 0.94, -0.2, 0.05, 7); }, ry);
    this.solid(x, z, 0.5, 0.5, 0.9, 0, 0.2);
  }
}

export class School extends Room {
  *build(): Generator<void, void> {
    const { k, L, rng } = this, X0 = 12, X1 = 34, Z0 = -168, Z1 = -142, H = 4.8;
    this.way('x', -154, 11, X0, 3.4, 3.2, [0.4, 0.33, 0.16]);
    this.shell(X0, X1, Z0, Z1, H, { wall: [0.44, 0.42, 0.36], low: [0.1, 0.24, 0.27], floor: [0.34, 0.25, 0.15], ceil: [0.4, 0.4, 0.38], amb: [2.1, 1.96, 1.72], w: [[-154, 3.4, 3.2]] });
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) { const x = 16.5 + i * 6.5, z = -163.5 + j * 8.4; k.glow(DAY, 5).box(x, H - 0.12, z, 2.4, 0.08, 1.2, 0.02); this.lamp(x, H - 0.4, z, DAY, 14, 9); }
    // Teacher's end: board, globe, a map of where the ship has been.
    k.mat(WOOD, K.metal).box(X1 - 0.08, 1, -155, 0.1, 2.3, 9.4, 0.03);
    const board = this.signs.art('board', 700, 110, (g) => {
      g.fillStyle = '#12241f'; g.fillRect(0, 0, 700, 110); g.fillStyle = g.strokeStyle = '#eef3ea'; g.font = '600 25px "Barlow Semi Condensed", sans-serif'; g.lineWidth = 2;
      g.fillText('Good morning, Sovereigns!', 16, 32); g.font = '500 19px "Barlow Semi Condensed", sans-serif'; g.fillText('1. Why is there no down in space?', 20, 62); g.fillText('2. Who has the class beetle?', 20, 90);
      g.beginPath(); g.arc(440, 56, 18, 0, 7); g.stroke(); for (let i = 1; i < 5; i++) { g.beginPath(); g.ellipse(440, 56, 22 + i * 24, 9 + i * 9, 0, 0, 7); g.stroke(); g.beginPath(); g.arc(440 + Math.cos(i * 2) * (22 + i * 24), 56 + Math.sin(i * 2) * (9 + i * 9), 4, 0, 7); g.fill(); }
      g.fillText('7 x 8 = 56', 590, 40); g.fillText('(still)', 612, 66);
    });
    k.glow([1, 1, 1], 1.5, K.screen).at(X1 - 0.15, 2.15, -155, () => k.quad([-4.5, -0.98, 0], [4.5, -0.98, 0], [4.5, 0.98, 0], [-4.5, 0.98, 0], board.uv), -Math.PI / 2);
    this.table(31, -160.4, 0.9, 2, WOOD, 0); k.mat([0.06, 0.16, 0.3], K.metal).ball(31, 1.12, -160.9, 0.24, 18); k.mat(L.steel).at(31, 0.77, -160.9, () => k.lathe([[0.16, 0], [0.02, 0.05], [0.02, 0.12]], 10));
    for (let i = 0; i < 5; i++) k.mat(CLOTHS[i]!, K.metal).box(30.9 + (i % 2) * 0.03, 0.77 + i * 0.05, -159.9, 0.26, 0.048, 0.34, 0.01);
    this.walk(30, -156, -1, 0); this.walk(30.4, -152, -1, 0);
    // Little desks, little chairs.
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
      const x = 18 + i * 2.7, z = -165.4 + j * 2.7, c = CLOTHS[(i * 3 + j) % 6]!;
      k.mat(PALE, K.metal).box(x, 0.52, z, 0.6, 0.04, 1.1, 0.02); k.mat(L.steel); for (const a of [-0.24, 0.24]) for (const b of [-0.48, 0.48]) k.box(x + a, 0, z + b, 0.03, 0.52, 0.03);
      this.solid(x, z, 0.6, 1.1, 0.56, 0, 0.3);
      for (const q of [-0.28, 0.28]) { this.chair(x - 0.52, z + q, -Math.PI / 2, c, 0.7); this.drawing([x, 0.57, z + q], 0, 0, 0.01); k.mat([0.5, 0.48, 0.44]).box(x + 0.04, 0.561, z + q, 0.2, 0.006, 0.28); k.mat(rng.pick(CLOTHS)).rod([x + 0.16, 0.575, z + q - 0.08], [x + 0.18, 0.575, z + q + 0.08], 0.008, 5); }
      if ((i + j) % 2) this.walk(x - 0.55, z + 0.95, 1, 0);
    }
    yield;
    // Story corner: rug, cushions, a low shelf of books, a very large bear.
    for (let r = 0; r < 5; r++) k.mat(CLOTHS[(r * 2 + 1) % 6]!, K.leaf, r).at(20, 0.012 + r * 0.004, -147.5, () => k.lathe([[3.2 - r * 0.62, 0], [0, 0.002]], 36));
    for (let i = 0; i < 9; i++) { const a = i * 0.7; k.mat(CLOTHS[i % 6]!, K.leaf, i).ball(20 + Math.cos(a) * 2.5, 0.12, -147.5 + Math.sin(a) * 2.3, 0.33, 10, 0.13); }
    for (const [x, y, r] of [[0, 0.42, 0.42], [0, 1.02, 0.29], [-0.22, 1.27, 0.1], [0.22, 1.27, 0.1], [-0.4, 0.5, 0.16], [0.4, 0.5, 0.16], [-0.24, 0.12, 0.17], [0.24, 0.12, 0.17]] as const) k.mat([0.3, 0.17, 0.08], K.leaf, 1).ball(15 + x, y, -144 - (y < 0.2 ? 0.34 : 0), r, 12);
    for (const s of [-1, 1]) k.mat(INK, K.metal).ball(15 + s * 0.09, 1.07, -144.27, 0.028, 8); k.ball(15, 0.98, -144.29, 0.04, 8);
    this.solid(15, -144, 1, 0.9, 1.3); this.walk(18.6, -147, 1, 0); this.walk(21.8, -148.2, -1, 0); this.walk(20.4, -145.4, 0, -1);
    k.mat(WOOD, K.metal).box(27, 0, Z1 - 0.3, 7, 1.3, 0.5, 0.03); this.solid(27, Z1 - 0.3, 7, 0.6, 1.3);
    for (let q = 0; q < 2; q++) { k.mat(INK).box(27, 0.14 + q * 0.58, Z1 - 0.54, 6.7, 0.46, 0.04); for (let i = 0; i < 70; i++) { const h = rng.range(0.24, 0.42); k.mat(rng.pick(CLOTHS), K.metal, i).box(23.8 + i * 0.093, 0.15 + q * 0.58, Z1 - 0.57, 0.07, h, 0.08); } }
    // Coat pegs with everything small.
    k.mat(WOOD, K.metal).box(X0 + 0.08, 1.25, -147, 0.06, 0.12, 6.4, 0.02);
    for (let i = 0; i < 9; i++) { const z = -149.8 + i * 0.7, c = rng.pick(CLOTHS); k.mat(c, K.metal, i).box(X0 + 0.2, 0.55, z, 0.16, 0.7, 0.34, 0.05); k.box(X0 + 0.22, 0.7, z - 0.2, 0.1, 0.5, 0.1, 0.03); k.box(X0 + 0.22, 0.7, z + 0.2, 0.1, 0.5, 0.1, 0.03); this.shoes(X0 + 0.32, z, -Math.PI / 2, 0.72, rng.pick(CLOTHS)); }
    for (let i = 0; i < 22; i++) this.drawing([13.4 + i * 0.92, 1.7 + ((i * 5) % 3) * 0.5, Z0 + 0.03], 0, i * 3 + 1, 0.62, 0.9);
    this.sign('ALL OUR FAMILIES', [23, 3.65, Z0 + 0.04], 0, 0.42, [1, 0.8, 0.4], 5);
    this.sign('CLASS OF THE LONG WAY ROUND', [23, 3.9, Z1 - 0.04], Math.PI, 0.4, [1, 0.8, 0.4], 4);
    // Planets on strings.
    k.glow([1, 0.75, 0.35], 6).ball(24, 3.6, -156, 0.34, 16); this.lamp(24, 3.4, -156, WARM, 4, 5);
    for (let i = 0; i < 7; i++) { const a = i * 2.1, r = 1 + i * 0.52, x = 24 + Math.cos(a) * r, z = -156 + Math.sin(a) * r, y = 3.6 - (i % 3) * 0.16; k.mat(INK).rod([x, y, z], [x, H, z], 0.006, 3); k.mat([[0.3, 0.2, 0.12], [0.4, 0.3, 0.12], [0.06, 0.2, 0.36], [0.4, 0.12, 0.05], [0.42, 0.3, 0.18], [0.4, 0.34, 0.2], [0.14, 0.3, 0.36]][i] as Rgb, K.metal).ball(x, y, z, 0.1 + (i % 4) * 0.045, 14); if (i === 5) k.mat([0.4, 0.34, 0.22]).at(x, y, z, () => { k.lathe([[0.36, 0], [0.24, 0.004]], 24); k.lathe([[0.24, 0], [0.36, -0.004]], 24); }, 0, 0.4); }
    this.pot(32.6, -143.6, 1.6, 0, true); this.pot(13.2, -166.8, 1.3);
    this.walk(15.2, -157, 0, -1, 8);
    yield* this.bake();
  }
}

export class Quarters extends Room {
  *build(): Generator<void, void> {
    const { k, L } = this, X0 = 35, X1 = 39, Z0 = -308, Z1 = -188, H = 3.3, carpet: Rgb = [0.16, 0.07, 0.05];
    this.way('x', -206, 11, X0, 4, 3.4, [0.4, 0.36, 0.3], [1.15, 0.98, 0.76]);
    k.mat(carpet, K.leaf, 1).sheet([12, 0.012, -204.9], [23, 0, 0], [0, 0, -2.2], 1.2);
    for (let i = 0; i < 4; i++) { const x = 14 + i * 5.8; k.glow(DAY, 6).box(x, 3.34, -206, 1.4, 0.05, 0.5); this.lamp(x, 3, -206, DAY, 9, 7); this.drawing([x + 1.6, 1.6, -207.97], 0, i * 3, 0.55); this.drawing([x + 2.4, 1.5, -204.03], Math.PI, i * 3 + 1, 0.5); }
    this.pot(33.6, -204.5, 1.3, 0, true); this.sign('1 - 18', [X0 + 0.02, 2.95, -203], Math.PI / 2, 0.2, DAY, 4); this.sign('MIND THE PRAMS', [33, 2.5, -207.95], 0, 0.22, DAY, 3);
    const cab = -243; // One door is open: come in, says the mat.
    this.shell(X0, X1, Z0, Z1, H, { wall: [0.44, 0.39, 0.32], low: [0.25, 0.15, 0.085], floor: [0.24, 0.22, 0.19], ceil: [0.38, 0.36, 0.33], amb: [1.6, 1.35, 1.05], step: 1.2, w: [[-206, 4, 3.4 > H ? H : 3.4]], e: [[cab, 1.5, 2.3]] });
    k.mat(carpet, K.leaf, 2).sheet([X0 + 0.9, 0.012, Z1 - 0.4], [2.2, 0, 0], [0, 0, Z0 - Z1 + 0.8], 1.2);
    for (const s of [-1, 1]) k.mat([0.42, 0.3, 0.12], K.leaf, 3).sheet([37 + s * 1.02 - 0.05, 0.016, Z1 - 0.4], [0.1, 0, 0], [0, 0, Z0 - Z1 + 0.8], 3);
    let n = 0;
    for (let z = Z1 - 4; z > Z0 + 3; z -= 6) for (const s of [-1, 1]) {
      n++;
      if ((s < 0 && Math.abs(z + 206) < 4) || (s > 0 && Math.abs(z - cab) < 3)) continue;
      this.cabin(s, z, n);
      if (n % 9 === 0) yield;
    }
    for (let z = Z1 - 1; z > Z0; z -= 6) { k.mat(L.alt, K.metal, z).box(37, H - 0.22, z, 4, 0.24, 0.3, 0.04); k.glow([1, 0.86, 0.66], 6).box(37, H - 0.08, z - 3, 0.5, 0.06, 2.2, 0.01); this.lamp(37, H - 0.4, z - 3, [1, 0.86, 0.66], 10, 7); }
    // Pipes the children are told not to climb.
    for (const y of [2.9, 3.06]) k.mat(y > 3 ? L.trim : L.steel, K.metal).rod([X0 + 0.14, y, Z0], [X0 + 0.14, y, Z1], 0.055, 7);
    this.lift('Quarters', 37, Z0 + 0.1, 0, 'LIFT');
    this.pot(35.7, Z1 - 0.7, 1.5, 0, true); this.pot(38.3, Z1 - 0.7, 1.1); for (let i = 0; i < 4; i++) this.drawing([35.7 + i * 0.85, 1.6, Z1 - 0.03], Math.PI, i + 3, 0.6, 0.8);
    // A pram, a toy ship mid-voyage, chalked height marks.
    this.k.at(35.8, 0, -221, () => { k.mat([0.06, 0.12, 0.18], K.metal).at(0, 0.62, 0, () => k.lathe([[0.1, 0], [0.24, 0.06], [0.3, 0.3], [0.28, 0.3], [0.2, 0.1]], 14)); for (const a of [-0.2, 0.2]) for (const b of [-0.26, 0.26]) k.mat(INK).at(a, 0.16, b, () => k.lathe([[0.13, -0.02], [0.16, -0.02], [0.16, 0.02], [0.13, 0.02]], 12), 0, 0, Math.PI / 2); k.mat(L.steel).rod([0, 0.3, -0.2], [0, 1.05, 0.5], 0.02, 6); }, 0.3);
    this.solid(35.8, -221, 0.6, 0.8, 0.9);
    k.mat([0.5, 0.48, 0.44]).box(37.5, 0.05, -255, 0.16, 0.12, 0.6, 0.04); k.mat([0.42, 0.08, 0.05]).box(37.5, 0.17, -254.9, 0.07, 0.12, 0.16, 0.02);
    this.walk(37.6, Z1 - 6, 0, -1, 108); this.walk(36.4, Z0 + 6, 0, 1, 104); this.walk(16, -206.8, 1, 0, 16);
    yield;
    this.home(cab);
    yield* this.bake();
  }
  private cabin(s: number, z: number, n: number) {
    const { k, L, rng } = this, x = s < 0 ? 35 : 39, ry = (-s * Math.PI) / 2, sx = -s, col = CLOTHS[(n * 5) % 6]!;
    k.at(x, 0, z, () => {
      k.mat(L.alt, K.metal, n).box(0, 0, 0.04, 1.6, 2.5, 0.2, 0.05); k.mat([0.36, 0.34, 0.31], K.wall, n).box(0, 0.02, 0.12, 1.2, 2.24, 0.1, 0.02);
      k.mat(col, K.metal).box(0, 1.3, 0.18, 1.2, 0.1, 0.02); k.mat([0.5, 0.4, 0.2]).box(0.46, 1.05, 0.2, 0.05, 0.2, 0.05, 0.01);
      k.glow(rng.chance(0.7) ? [0.4, 1, 0.55] : [1, 0.45, 0.2], 7).box(0.94, 1.3, 0.06, 0.07, 0.12, 0.05); k.text(this.signs, `${n}`, -0.98, 1.72, 0.02, 0.2, DAY, 4);
    }, ry);
    this.lamp(x + sx * 0.6, 2.4, z, WARM, 2.6, 4);
    k.mat(col, K.leaf, n).box(x + sx * 0.5, 0.01, z, 0.62, 0.02, 1, 0);
    const kids = n % 4;
    for (let q = 0; q < kids; q++) this.shoes(x + sx * 0.2, z - 1 - q * 0.26, ry + Math.PI, q ? 0.62 : 0.85, rng.pick(CLOTHS));
    if (kids > 1) this.drawing([x + sx * 0.02, 1.32, z - 1.5], ry, n, 0.4, 0.6);
    if (kids > 0) this.drawing([x + sx * 0.02, 1.62, z + 1.52], ry, n * 3 + 1, 0.36, 0.6);
    if (n % 3 === 0) this.pot(x + sx * 0.34, z + 1.3, 0.85, 0, n % 2 === 0);
    if (n % 5 === 2) { k.mat(WOOD, K.metal).box(x + sx * 0.2, 0, z + 2, 0.36, 0.5, 0.8, 0.03); this.solid(x + sx * 0.2, z + 2, 0.4, 0.8, 0.5); this.pot(x + sx * 0.2, z + 2, 0.4, 0.5); }
    if (n % 7 === 3) k.mat([0.4, 0.12, 0.04]).ball(x + sx * 0.5, 0.1, z - 1.9, 0.1, 10);
    if (n % 6 === 0) this.walk(x + sx * 1.1, z + 0.5, s, 0);
  }
  /** Somebody's cabin with the door open: bunks, a table for four, too many blankets. */
  private home(z: number) {
    const { k, rng, L } = this, X0 = 39.8, X1 = 48.4, Z0 = z - 3.6, Z1 = z + 3.6, H = 3;
    this.way('x', z, 39, X0, 1.5, 2.3, [0.3, 0.2, 0.13], [1, 0.85, 0.62]);
    this.shell(X0, X1, Z0, Z1, H, { wall: [0.42, 0.36, 0.28], low: [0.13, 0.19, 0.19], floor: [0.28, 0.18, 0.1], ceil: [0.4, 0.38, 0.35], amb: [1.5, 1.2, 0.86], step: 0.8, w: [[z, 1.5, 2.3]] });
    k.mat([0.28, 0.08, 0.05], K.leaf).sheet([42, 0.014, z + 1.6], [3.4, 0, 0], [0, 0, -3.2], 1);
    this.table(43.8, z, 1.5, 0.9, PALE, 1); for (const s of [-1, 1]) { this.chair(43.4, z + s * 0.8, s > 0 ? 0 : Math.PI, [0.1, 0.2, 0.22]); this.chair(44.3, z + s * 0.8, s > 0 ? 0 : Math.PI, [0.34, 0.22, 0.06], s > 0 ? 1 : 0.8); }
    k.mat(INK).rod([43.8, H, z], [43.8, 1.95, z], 0.01, 4); k.mat([0.36, 0.2, 0.06], K.metal).at(43.8, 1.75, z, () => k.lathe([[0.3, 0], [0.24, 0.16], [0.04, 0.24]], 16)); k.glow(WARM, 14).ball(43.8, 1.78, z, 0.08, 8); this.lamp(43.8, 1.7, z, WARM, 11, 7);
    // Bunks against the far wall, the lower one a fort.
    for (const y of [0.35, 1.6]) { k.mat(WOOD, K.metal).box(47.6, y, z - 2.4, 1.4, 0.14, 2.2, 0.03); k.mat([0.46, 0.44, 0.4], K.leaf).box(47.6, y + 0.14, z - 2.4, 1.24, 0.16, 2.06, 0.06); k.mat(y > 1 ? CLOTHS[1]! : CLOTHS[0]!, K.leaf, y).box(47.58, y + 0.24, z - 2.1, 1.3, 0.1, 1.5, 0.05); k.mat([0.5, 0.48, 0.44], K.leaf).box(47.6, y + 0.3, z - 3.2, 0.7, 0.12, 0.36, 0.05); }
    for (const a of [46.95, 48.25]) for (const b of [z - 3.48, z - 1.34]) k.mat(WOOD, K.metal).box(a, 0, b, 0.09, 2.3, 0.09); this.solid(47.6, z - 2.4, 1.5, 2.3, 2.2);
    k.mat(CLOTHS[2]!, K.leaf, 4).box(46.93, 0.4, z - 2.9, 0.03, 1.2, 1); k.glow(WARM, 3).ball(47.4, 0.8, z - 1.7, 0.07, 6);
    k.mat(WOOD, K.metal).box(47.5, 0.3, z + 2.3, 1.7, 0.2, 2.1, 0.04); k.mat(CREAM, K.leaf).box(47.5, 0.5, z + 2.3, 1.6, 0.18, 2, 0.07); k.mat(CLOTHS[4]!, K.leaf).box(47.3, 0.58, z + 2.3, 1.2, 0.16, 2.06, 0.07); for (const q of [-0.5, 0.5]) k.mat(CREAM, K.leaf).box(48.05, 0.68, z + 2.3 + q, 0.36, 0.14, 0.7, 0.06); this.solid(47.5, z + 2.3, 1.8, 2.2, 0.7);
    // A screen pretending to be a window over somebody's home world.
    k.mat(WOOD, K.metal).box(X1 - 0.05, 1.15, z, 0.1, 1.2, 1.9, 0.03); const v = this.signs.art('view', 300, 110, (g) => { const s = g.createLinearGradient(0, 0, 0, 110); s.addColorStop(0, '#5f8fc4'); s.addColorStop(0.55, '#f2c48e'); s.addColorStop(0.56, '#3f6a5a'); s.addColorStop(1, '#1f3a30'); g.fillStyle = s; g.fillRect(0, 0, 300, 110); g.fillStyle = '#ffe2ac'; g.beginPath(); g.arc(210, 52, 10, 0, 7); g.fill(); g.fillStyle = '#4d6f8e'; g.beginPath(); g.moveTo(0, 62); for (let i = 0; i <= 12; i++) g.lineTo(i * 25, 62 - ((i * 37) % 23)); g.lineTo(300, 62); g.fill(); });
    k.glow([1, 1, 1], 2.4, K.screen).at(X1 - 0.12, 1.75, z, () => k.quad([-0.85, -0.5, 0], [0.85, -0.5, 0], [0.85, 0.5, 0], [-0.85, 0.5, 0], v.uv), -Math.PI / 2); this.lamp(X1 - 0.7, 1.8, z, [1, 0.86, 0.7], 4, 5);
    k.mat(WOOD, K.metal).box(41.6, 0, Z0 + 0.25, 2.4, 1.9, 0.44, 0.03); this.solid(41.6, Z0 + 0.25, 2.4, 0.5, 1.9); for (let r = 0; r < 4; r++) { k.mat(INK).box(41.6, 0.1 + r * 0.45, Z0 + 0.46, 2.24, 0.38, 0.03); for (let i = 0; i < 20; i++) k.mat(rng.pick([...CLOTHS, CREAM]), K.metal).box(40.6 + i * 0.105, 0.11 + r * 0.45, Z0 + 0.48, 0.07, rng.range(0.14, 0.33), 0.06); }
    k.mat(L.steel, K.metal).box(41.4, 0, Z1 - 0.35, 2.2, 0.9, 0.6, 0.04); k.mat(PALE).box(41.4, 0.9, Z1 - 0.35, 2.3, 0.05, 0.66); this.solid(41.4, Z1 - 0.35, 2.3, 0.7, 0.95); for (let i = 0; i < 6; i++) k.mat(rng.pick(CLOTHS), K.metal).at(40.5 + i * 0.34, 0.95, Z1 - 0.3, () => k.lathe([[0.06, 0], [0.08, 0.12], [0.05, 0.16], [0, 0.16]], 9));
    for (let i = 0; i < 7; i++) this.drawing([42.9 + i * 0.52, 1.3 + ((i * 3) % 4) * 0.28, Z0 + 0.02], 0, i, 0.42, 0.6);
    for (let i = 0; i < 9; i++) k.mat(CLOTHS[i % 6]!, K.metal, i).box(44.9 + (i % 3) * 0.15 + rng.range(-0.02, 0.02), Math.floor(i / 3) * 0.12, z + 2.4, 0.12, 0.12, 0.12, 0.01);
    for (let q = 0; q < 4; q++) this.shoes(40.1, z + 1.3 + q * 0.3, Math.PI / 2, [1.1, 1, 0.75, 0.55][q]!, rng.pick(CLOTHS));
    this.walk(42, z + 1.5, 1, 0); this.walk(45.8, z - 0.6, -1, 0);
  }
}

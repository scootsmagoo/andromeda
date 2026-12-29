import { TAU, clamp, lerp, mixRgb, smoothstep, type Rgb } from '../core/math';
import { Noise } from '../core/noise';
import { Rng, hash32 } from '../core/rng';
import type { Relic } from '../universe/lost';
import { EVIL, Vast } from './citadel';
import type { P3 } from './flagship-rooms';
import { EAVES } from './flagship-upper';
import type { Muster } from './legion';
import { K, type Livery, type Prof, type Signs } from './stationkit';

/** Two rooms with a view that a battle moon has other uses for: the gallery under the glass, and the works of the great gun. */

const COLD: Rgb = [0.78, 0.9, 1], RED: Rgb = [1, 0.07, 0.035], GREEN: Rgb = [0.2, 1, 0.42], EMBER: Rgb = [1, 0.32, 0.07], BLACK: Rgb = [0.026, 0.027, 0.032], SLATE: Rgb = [0.105, 0.11, 0.127], PALE: Rgb = [0.19, 0.195, 0.215], RIB: Rgb = [0.055, 0.057, 0.066];

/** A hall lit like the city, with nobody on parade in it. */
export abstract class Grand extends Vast {
  readonly muster: Muster = { cohorts: [], sentries: [], round: null };
  constructor(_: Livery, signs: Signs, seed: number) { super(signs, seed); }
  /** Square-edged ring about Y: middle radius, half its width, half its height. */
  protected hoop(r: number, w: number, h: number, n = 64) { this.k.lathe([[r - w, -h], [r + w, -h], [r + w, h], [r - w, h], [r - w, -h]], n, { crease: 0.3 }); }
  /** A thread of light round the outside and the inside of one. */
  protected thread(r: number, w: number, c: Rgb, p: number, t = 0.05, n = 64, kind: number = K.lamp) { this.k.glow(c, p, kind).lathe([[r + w + 0.015, -t], [r + w + 0.015, t]], n); this.k.lathe([[r - w - 0.015, t], [r - w - 0.015, -t]], n); }
}

// ---------------------------------------------------------------- pieces of worlds

/** What the ground is like at a point on a piece: height over sea level in planet radii, colour, and light of its own. */
interface Ground { h: number; c: Rgb; glow?: number }
/** `hot` is the colour of the middle, `lit` that of anything on the ground that shines. */
interface Look { rock: Rgb; hot: Rgb; lit: Rgb; ground(x: number, y: number, z: number): Ground }

function lookOf(r: Pick<Relic, 'type' | 'rock' | 'crust'>, seed: number): Look {
  const n = new Noise(seed), rng = new Rng(seed), o = rng.range(0, 60), f = (x: number, y: number, z: number, s: number) => n.get(x * s + o, y * s, z * s - o), hills = (x: number, y: number, z: number) => f(x, y, z, 2.1) + 0.5 * f(x, y, z, 5) + 0.25 * f(x, y, z, 11);
  const { rock, crust } = r, dark = mixRgb(crust, [0, 0, 0], 0.5), snow: Rgb = [0.72, 0.77, 0.82], look = (ground: Look['ground'], hot = EMBER, lit = hot): Look => ({ rock, hot, lit, ground });
  /** 1 in the bottom of a crack, 0 a little way off it. */
  const crack = (x: number, y: number, z: number, s: number, w: number) => 1 - smoothstep(0, w, Math.abs(f(x, y, z, s)));
  const pits = Array.from({ length: 11 }, () => [rng.range(-0.75, 0.75), rng.range(-0.75, 0.75), rng.range(0.07, 0.24)] as const);
  switch (r.type) {
    case 'terran': case 'ocean': {
      const sea = r.type === 'ocean' ? 0.42 : 0.02, deep: Rgb = r.type === 'ocean' ? [0.012, 0.13, 0.25] : [0.014, 0.08, 0.2], shoal: Rgb = [0.05, 0.36, 0.42];
      return look((x, y, z) => { const h = hills(x, y, z) - sea; return h < 0 ? { h: 0, c: mixRgb(shoal, deep, smoothstep(0, 0.28, -h)) } : { h: 0.012 + h * 0.13, c: h < 0.045 ? [0.5, 0.42, 0.27] : h < 0.42 ? mixRgb(crust, dark, clamp(0.5 + f(x, y, z, 9), 0, 1)) : h < 0.6 ? rock : snow }; });
    }
    case 'ice': return look((x, y, z) => { const h = hills(x, y, z), c = crack(x, y, z, 3.2, 0.09); return { h: 0.05 * h - 0.05 * c, c: mixRgb(mixRgb(crust, snow, 0.5 + 0.5 * h), [0.05, 0.24, 0.4], c), glow: c > 0.72 ? 1.5 : 0 }; }, [1, 0.42, 0.14], [0.22, 0.72, 1]);
    case 'desert': return look((x, y, z) => { const h = f(x, y, z, 1.7), d = Math.abs(Math.sin((x * 0.9 + z * 0.4 + 0.2 * h) * 17)); return { h: 0.09 * Math.max(0, h) + 0.026 * d, c: mixRgb(h > 0.32 ? rock : crust, dark, 0.55 * (1 - d)) }; });
    case 'molten': return look((x, y, z) => { const h = hills(x, y, z), c = crack(x, y, z, 2.8, 0.13); return { h: 0.1 * Math.max(0, h) - 0.02 * c, c: mixRgb(crust, [0.2, 0.05, 0.02], c), glow: c > 0.55 ? 7 * c : 0 }; });
    case 'toxic': return look((x, y, z) => { const h = hills(x, y, z); return h < -0.12 ? { h: 0, c: [0.3, 0.4, 0.04], glow: 0.9 } : { h: 0.02 + 0.1 * (h + 0.12), c: mixRgb(crust, rock, clamp(h * 1.4, 0, 1)) }; }, [1, 0.5, 0.08], [0.62, 1, 0.1]);
    case 'exotic': return look((x, y, z) => { const h = hills(x, y, z), c = crack(x, y, z, 2.4, 0.1); return { h: 0.08 * h, c: mixRgb(crust, rock, clamp(0.5 + h, 0, 1)), glow: c > 0.7 ? 2.4 : 0 }; }, [1, 0.24, 0.62], [0.7, 0.3, 1]);
    case 'city': return look((x, y, z) => ({ h: 0.012 * f(x, y, z, 3), c: mixRgb(crust, [0.05, 0.05, 0.06], 0.45 + 0.4 * f(x, y, z, 8)) }), EMBER, [1, 0.76, 0.42]);
    default: return look((x, y, z) => { let h = 0.05 * hills(x, y, z), d = 0; for (const [a, b, s] of pits) { const q = Math.hypot(x - a, z - b) / s; if (q < 1.25) { h += s * (q < 1 ? 0.3 * (q * q - 0.8) : 0.24 * (1.25 - q)); d = Math.max(d, 1 - q); } } return { h, c: mixRgb(mixRgb(crust, rock, clamp(0.35 + f(x, y, z, 7) * 0.8, 0, 1)), d > 0.3 ? [0.05, 0.045, 0.045] : snow, d > 0.3 ? 0.7 : d > 0 ? 0.3 : 0) }; });
  }
}

const PEOPLE = (n: number) => (n >= 1e9 ? `${(n / 1e9).toFixed(1)} billion people` : n >= 1e6 ? `${(n / 1e6).toFixed(1)} million people` : n >= 1 ? `${Math.round(n).toLocaleString('en-US')} people` : 'Uninhabited');
const ROMAN = (n: number) => ([[10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']] as const).reduce((s, [v, c]) => { while (n >= v) { s += c; n -= v; } return s; }, '');

// ---------------------------------------------------------------- the plates

const PLACES = 24, CELL = { w: 250, h: 88, row: 8 } as const;
/** What is on every plate in a gallery. The plates share one patch of the ship's lettering for good, and are painted over when something is added. */
const PLATES = new WeakMap<Signs, { list: readonly (Relic | undefined)[]; g: CanvasRenderingContext2D | null; paint(g: CanvasRenderingContext2D): void }>();
function plates(signs: Signs, list: readonly (Relic | undefined)[]) {
  const font = '"Barlow Semi Condensed", "Arial Narrow", sans-serif', w = CELL.w * CELL.row, h = CELL.h * Math.ceil(PLACES / CELL.row), old = PLATES.get(signs);
  const own = old ?? { list, g: null as CanvasRenderingContext2D | null, paint(g: CanvasRenderingContext2D) {
    own.g = g; g.fillStyle = '#000'; g.fillRect(0, 0, w, h); g.textBaseline = 'middle'; g.textAlign = 'center';
    for (let i = 0; i < PLACES; i++) {
      const r = own.list[i], x = (i % CELL.row) * CELL.w, y = Math.floor(i / CELL.row) * CELL.h, m = x + CELL.w / 2, put = (s: string, at: number, px: number, c: string, sp = 1) => { g.font = `600 ${px}px ${font}`; g.letterSpacing = `${sp}px`; g.fillStyle = c; g.fillText(s.toUpperCase(), m, y + at, CELL.w - 26); };
      g.fillStyle = '#0a0506'; g.fillRect(x + 3, y + 3, CELL.w - 6, CELL.h - 6); g.fillStyle = r ? '#ff5a42' : '#8a1410'; g.fillRect(x + 12, y + 8, CELL.w - 24, 2); g.fillRect(x + 12, y + CELL.h - 10, CELL.w - 24, 2);
      if (r) { put(r.name, 29, 29, '#fff'); put(r.star, 52, 17, '#c9d6e6'); put(PEOPLE(r.souls), 69, 16, '#ff9a80'); } else put(ROMAN(i + 1), CELL.h / 2 + 1, 40, '#b3231c', 4);
    }
  } };
  own.list = list;
  const c = signs.art('trophies', w, h, (g) => own.paint(g));
  if (old?.g) { const g = old.g; g.save(); g.translate(Math.round(c.uv[0] * signs.S), Math.round((1 - c.uv[3]) * signs.H)); g.beginPath(); g.rect(0, 0, w, h); g.clip(); own.paint(g); g.restore(); signs.tex.needsUpdate = true; }
  PLATES.set(signs, own);
  const [u0, v0, u1, v1] = c.uv, du = (u1 - u0) / CELL.row, dv = (v1 - v0) / Math.ceil(PLACES / CELL.row);
  return (i: number): [number, number, number, number] => { const a = i % CELL.row, b = Math.floor(i / CELL.row); return [u0 + a * du + 0.0008, v1 - (b + 1) * dv + 0.0008, u0 + (a + 1) * du - 0.0008, v1 - b * dv - 0.0008]; };
}

// ---------------------------------------------------------------- the gallery

export class Trophies extends Grand {
  protected override amb = { up: [1.5, 1.6, 1.95] as Rgb, side: [1.5, 1.6, 2] as Rgb, down: [1.3, 0.4, 0.34] as Rgb };
  constructor(L: Livery, signs: Signs, seed: number, protected relics: readonly Relic[]) { super(L, signs, seed); }

  *build(): Generator<void, void> {
    const { k } = this, X = 34, Z = 56;
    this.shell(-X, X, -Z, Z, EAVES, { wall: SLATE, low: BLACK, floor: [0.036, 0.037, 0.044], kind: K.tile, ceil: null, amb: [1, 1, 1], step: 1.5 });
    this.vault(X, Z);
    yield;
    // The way: paler stone, a red line down each side of it, and a bar across it at every pair of stands.
    k.mat([0.1, 0.103, 0.118], K.tile).sheet([-4, 0.012, Z - 2.4], [8, 0, 0], [0, 0, -(Z - 2.4) - 17], 1.3);
    for (const s of [-1, 1]) { k.glow(RED, 5); k.quad([s * 4.1 - 0.06, 0.018, Z - 2.4], [s * 4.1 + 0.06, 0.018, Z - 2.4], [s * 4.1 + 0.06, 0.018, -17], [s * 4.1 - 0.06, 0.018, -17]); k.glow(COLD, 1.3); for (const x of [16, 28.5]) k.quad([s * x - 0.03, 0.018, 46], [s * x + 0.03, 0.018, 46], [s * x + 0.03, 0.018, -50], [s * x - 0.03, 0.018, -50]); }
    this.walls(X);
    yield;
    // Four files of stands. The newest pieces are the first ones anybody comes to.
    const spots = [...Array.from({ length: 12 }, (_, i) => [i % 2 ? 10 : -10, 38 - Math.floor(i / 2) * 10] as const), ...Array.from({ length: 12 }, (_, i) => [i % 2 ? 22.4 : -22.4, 33 - Math.floor(i / 2) * 10] as const)];
    const shown = this.relics.slice(-PLACES).reverse(), list = spots.map((_, i) => shown[i]), uv = plates(this.signs, list);
    for (const [i, [x, z]] of spots.entries()) { this.place(x, z, uv(i), list[i], i); yield; }
    yield* this.heart(0, -32);
    this.hangings();
    this.people(Z);
    yield* this.bake();
  }

  /** Black ribs over the glass, and the lamps that hang from them. */
  private vault(X: number, Z: number) {
    const { k } = this, N = 14, arc = (i: number): [number, number] => [Math.cos((i / N) * Math.PI) * 35, EAVES + Math.sin((i / N) * Math.PI) * 20];
    for (let q = 0; q <= 14; q++) for (let i = 0; i < N; i++) {
      const a = arc(i), b = arc(i + 1), z = -Z + q * 8, big = q % 2 === 0;
      k.mat(big ? RIB : [0.075, 0.078, 0.09], K.metal, 1).bar([a[0], a[1], z], [b[0], b[1], z], big ? 0.7 : 0.26, big ? 0.9 : 0.3);
      if (big) k.glow(i > 4 && i < 9 ? COLD : RED, i > 4 && i < 9 ? 9 : 5).bar([a[0] * 0.985, a[1] - 0.36, z], [b[0] * 0.985, b[1] - 0.36, z], 0.12, i > 4 && i < 9 ? 0.34 : 0.1);
    }
    for (let i = 1; i < N; i++) { const a = arc(i); k.mat(RIB, K.metal).box(a[0], a[1] - 0.12, 0, 0.18, 0.24, Z * 2); }
    for (const s of [-1, 1]) for (let i = 2; i < N; i += 2) { const a = arc(i); k.mat(RIB, K.metal).bar([a[0], EAVES, s * Z], [a[0], a[1], s * Z], 0.34); }
    for (const s of [-1, 1]) {
      k.mat(BLACK, K.metal).box(s * (X - 0.7), EAVES - 0.35, 0, 1.6, 0.5, Z * 2, 0.08); k.glow(RED, 7).box(s * (X - 1.52), EAVES - 0.28, 0, 0.06, 0.09, Z * 2); k.glow(COLD, 6).box(s * (X - 0.5), EAVES + 0.15, 0, 0.3, 0.05, Z * 2 - 2);
      for (const q of [-1, 1]) { k.mat(BLACK, K.metal).box(q * 19.4, EAVES - 0.35, s * (Z - 0.5), 29, 0.5, 1.1, 0.08); k.glow(RED, 7).box(q * 19.4, EAVES - 0.28, s * (Z - 1.07), 29, 0.09, 0.06); }
    }
    for (let q = 0; q < 7; q++) { this.pool(0, 21, -48 + q * 16, COLD, 11, 40); for (const s of [-1, 1]) this.pool(s * 24, 12, -48 + q * 16, COLD, 8, 26); }
  }

  /** Bay by bay down both sides: a black sentinel with the light behind it, then a panel, and the panels tell one short story. */
  private walls(X: number) {
    const { k } = this;
    for (const s of [-1, 1]) for (let q = 0; q < 14; q++) {
      const z = 52 - q * 8;
      if (q) { k.mat(SLATE, K.hull, q).box(s * (X - 0.7), 0, z + 4, 1.5, EAVES - 0.35, 1.3, 0.12); k.glow(RED, 4).box(s * (X - 1.47), 0.5, z + 4, 0.04, EAVES - 1.6, 0.07); this.solid(s * (X - 0.7), z + 4, 1.5, 1.3, EAVES, 0, 0.3); }
      if (q % 2) {
        k.mat([0.09, 0.012, 0.012], K.wall, q).sheet(s > 0 ? [X - 0.06, 0.3, z - 3.2] : [-X + 0.06, 0.3, z + 3.2], [0, 0, s * 6.4], [0, 4.9, 0], 0.8);
        for (const e of [-1, 1]) k.glow(COLD, 8).box(s * (X - 0.14), 0.7, z + e * 1.7, 0.08, 4.2, 0.12);
        k.mat(BLACK, K.metal).box(s * (X - 0.95), 0, z, 1.7, 0.45, 2.6, 0.06); k.glow(RED, 6).box(s * (X - 1.81), 0.3, z, 0.03, 0.05, 2.3);
        this.colossus(s * (X - 0.95), 0.45, z, 4.4, s * Math.PI / 2); this.solid(s * (X - 0.95), z, 1.7, 2.6, 4.6); this.pool(s * (X - 3.6), 5, z, COLD, 7, 8); this.pool(s * (X - 0.5), 1, z, RED, 5, 5);
      } else this.panel(s, X, z, q / 2);
    }
    // The end walls are only sentinels.
    for (const e of [-1, 1]) for (const s of [-1, 1]) for (let q = 0; q < 4; q++) {
      const zw = e * 56, x = s * (7 + q * 8), m = x + s * 4;
      k.mat(SLATE, K.hull, q).box(x, 0, zw - e * 0.7, 1.3, EAVES - 0.35, 1.5, 0.12); k.glow(RED, 4).box(x, 0.5, zw - e * 1.47, 0.07, EAVES - 1.6, 0.04); this.solid(x, zw - e * 0.7, 1.3, 1.5, EAVES, 0, 0.3);
      if (q === 3) continue;
      k.mat([0.09, 0.012, 0.012], K.wall, q).sheet([m + e * 3.3, 0.3, zw - e * 0.06], [-e * 6.6, 0, 0], [0, 4.9, 0], 0.8); for (const o of [-1.7, 1.7]) k.glow(COLD, 8).box(m + o, 0.7, zw - e * 0.14, 0.12, 4.2, 0.08);
      k.mat(BLACK, K.metal).box(m, 0, zw - e * 0.95, 2.6, 0.45, 1.7, 0.06); k.glow(RED, 6).box(m, 0.3, zw - e * 1.81, 2.3, 0.05, 0.03);
      this.colossus(m, 0.45, zw - e * 0.95, 4.4, e > 0 ? 0 : Math.PI); this.solid(m, zw - e * 0.95, 2.6, 1.7, 4.6); this.pool(m, 5, zw - e * 3.6, COLD, 7, 8); this.pool(m, 1, zw - e * 0.5, RED, 5, 5);
    }
  }
  /** A world in seven pictures. By the last there is only the circle it went round in. */
  private panel(s: number, X: number, z: number, step: number) {
    const { k } = this, n = [1, 2, 3, 5, 8, 13, 0][step]!, e = [0, 0.07, 0.17, 0.32, 0.55, 0.85, 0][step]!, r = 1.5;
    k.at(s * (X - 0.02), 2.95, z, () => {
      k.mat(BLACK, K.metal).box(0, -2.35, 0.05, 6.1, 4.7, 0.1, 0.03); k.mat([0.075, 0.078, 0.09], K.metal, step).sheet([-2.85, -2.15, 0.11], [5.7, 0, 0], [0, 4.3, 0], 0.7);
      k.at(0, 0, 0.12, () => {
        k.mat(PALE, K.metal).lathe([[2, 0], [2, 0.09], [1.92, 0.09], [1.92, 0]], 48);
        for (let i = 0; i < n; i++) {
          const a0 = (i / n) * TAU + 0.6, a1 = ((i + 1) / n) * TAU + 0.6, m = (a0 + a1) / 2, d = n > 1 ? e * (0.7 + 0.6 * ((i * 0.618) % 1)) : 0, q = r * (1 - e * 0.45);
          k.mat(PALE, K.metal, i).at(Math.cos(m) * d, 0, Math.sin(m) * d, () => k.lathe([[q, 0], [q, 0.12], [q * 0.8, 0.26], [q * 0.4, 0.34], [0, 0.36]], Math.max(4, Math.round(40 / n)), { a0, a1 }), 0, (n > 4 ? Math.sin(i * 5) * 0.12 : 0));
        }
        if (n > 1) k.glow(RED, 5 - step * 0.5).lathe([[0.2 + e * 1.1, 0.03], [0, 0.05]], 24);
      }, 0, Math.PI / 2);
      if (step === 1) k.glow(GREEN, 6).bar([-2.8, 1.9, 0.5], [-0.9, 0.6, 0.42], 0.06);
      k.glow(COLD, 7).box(0, 2.2, 0.36, 4.6, 0.06, 0.1); k.mat(BLACK, K.metal).box(0, 2.24, 0.24, 5, 0.1, 0.44, 0.02);
    }, -s * Math.PI / 2);
    this.pool(s * (X - 2.2), 5.2, z, COLD, 6, 7); this.solid(s * (X - 0.1), z, 0.3, 6, 5, 0, 0);
  }

  /** One stand, with whatever there is to put on it. */
  private place(x: number, z: number, uv: [number, number, number, number], r: Relic | undefined, i: number) {
    const { k } = this, ry = -Math.sign(x) * (Math.PI / 2 - 0.55), dx = Math.sin(ry), dz = Math.cos(ry), top = EAVES + 20 * Math.sqrt(1 - (x / 35) ** 2) - 0.2;
    k.at(x, 0, z, () => {
      k.mat(SLATE, K.metal, i).lathe([[2.5, 0], [2.5, 0.26], [2.42, 0.34], [0, 0.34]], 8, { flat: true, a0: TAU / 16, a1: TAU * 17 / 16 }); k.glow(RED, 6).lathe([[2.525, 0.1], [2.525, 0.16]], 8, { flat: true, a0: TAU / 16, a1: TAU * 17 / 16 });
      k.mat(BLACK, K.metal, i).lathe([[1.55, 0.34], [1.35, 0.5], [1.25, 1.1], [1.6, 1.28], [1.6, 1.44], [1.45, 1.44], [1.38, 1.38], [0, 1.38]], 32); k.glow(r ? COLD : RED, r ? 5 : 9).lathe([[1.615, 1.33], [1.615, 1.39]], 32);
      k.glow(r ? COLD : RED, r ? 0.5 : 1.3).lathe([[1.36, 1.39], [0, 1.392]], 32); for (const q of [0.4, 0.85]) k.glow(r ? COLD : RED, r ? 3 : 8).lathe([[q + 0.03, 1.4], [q - 0.03, 1.401]], 32);
      // Four claws round the place where something is, or is going to be.
      const claw: [number, number, number][] = [[2.15, 0.3, 0.24], [2.42, 1.7, 0.18], [2.46, 3.1, 0.15], [2.1, 4.4, 0.11], [1.45, 5.3, 0.06]];
      for (let q = 0; q < 4; q++) k.at(0, 0, 0, () => { for (let j = 0; j < 4; j++) { const [a, y0, w] = claw[j]!, [b, y1] = claw[j + 1]!; k.mat(EVIL.steel, K.metal, j).bar([a, y0, 0], [b, y1, 0], w, w * 0.8); k.glow(RED, r ? 3 : 7).bar([a - w * 0.52, y0 + 0.1, 0], [b - w * 0.45, y1 - 0.1, 0], 0.025, 0.03); } }, q * TAU / 4 + TAU / 8);
      // The plate, on a slant, for reading.
      k.mat(BLACK, K.metal).box(0, 0, 3.05, 0.34, 1.05, 0.2, 0.04); k.at(0, 1.18, 3.1, () => { k.mat(EVIL.steel, K.metal).box(0, -0.4, -0.08, 2.1, 0.8, 0.08, 0.02); k.glow([1, 1, 1], r ? 3.4 : 2.6, K.screen).quad([-0.99, -0.35, 0.005], [0.99, -0.35, 0.005], [0.99, 0.35, 0.005], [-0.99, 0.35, 0.005], uv); }, 0, -0.75);
      // An empty place has the outline of a world in it.
      if (!r) for (const [a, b, q] of [[0, 0, 1.36], [0, Math.PI / 2, 1.3], [Math.PI / 2, Math.PI / 2, 1.33], [0, 0.5, 1.62]] as const) k.at(0, 3.35, 0, () => { k.glow(RED, q > 1.6 ? 4 : 6); k.lathe([[q - 0.01, -0.013], [q + 0.016, 0], [q - 0.01, 0.013], [q - 0.01, -0.013]], 36); }, a, b);
      if (r) k.at(0, 3.35, 0, () => (r.type === 'gas' || r.type === 'icegiant' ? this.bottle(r, hash32(i, r.name.length)) : this.piece(r)));
    }, ry);
    // Its own lamp, on a long rod from the glass.
    k.mat(EVIL.steel, K.metal).rod([x, 9.3, z], [x, top, z], 0.035, 5); k.mat(BLACK, K.metal).at(x, 8.7, z, () => k.lathe([[1.3, 0], [1.42, 0.12], [1.2, 0.36], [0.2, 0.62], [0, 0.62]], 28)); k.glow(r ? COLD : RED, r ? 15 : 13).at(x, 8.69, z, () => k.lathe([[0, 0], [1.22, 0]], 28));
    if (r) { this.pool(x, 8.4, z, COLD, 11, 13); this.pool(x + dx * 5, 5, z + dz * 5, COLD, 5, 8); this.pool(x, 1.9, z, EMBER, 4, 5); } else { this.pool(x, 8.4, z, RED, 22, 13); this.pool(x, 2.6, z, RED, 5, 7); this.pool(x + dx * 5, 7, z + dz * 5, COLD, 5, 11); }
    this.solid(x, z, 4.4, 4.4, 1.5, 0, 0.8); this.solid(x + dx * 3.05, z + dz * 3.05, 1.6, 1.6, 1.4, 0, 0.2);
  }

  /** The best bit of a world, turned to be looked at. */
  private piece(r: Relic) {
    const { k } = this, seed = hash32(r.name.length * 77 + r.name.charCodeAt(0), r.name.charCodeAt(r.name.length >> 1), Math.round(r.crust[0] * 999), 5), rng = new Rng(seed), look = lookOf(r, seed), R = 2.15, a = rng.range(0.82, 0.95);
    k.at(0, 0, 0, () => k.at(0, -R * 0.66, 0, () => {
      this.shard(look, R, a, seed);
      const up = (t: number, p: number, h: number): P3 => [Math.sin(t) * Math.cos(p) * h, Math.cos(t) * h, Math.sin(t) * Math.sin(p) * h];
      if (r.type === 'city') for (let i = 0; i < 150; i++) {
        const t = a * 0.86 * Math.sqrt(rng.next()), p = rng.range(0, TAU), h = (1 - t / a) * rng.range(0.06, 0.34) + 0.05, w = rng.range(0.035, 0.09);
        k.mat(mixRgb(r.crust, BLACK, rng.range(0.2, 0.8)), K.metal, i).toward(up(t, p, R - 0.02), up(t, p, R + h), (l) => { k.box(0, 0, 0, w, l, w); if (i % 3) k.glow(i % 5 ? look.lit : COLD, 2.6).box(0, l * 0.25, w * 0.5, w * 0.24, l * 0.6, 0.006); });
      }
      if (r.type === 'exotic' || r.type === 'ice') for (let i = 0; i < 26; i++) { const t = a * 0.88 * Math.sqrt(rng.next()), p = rng.range(0, TAU), h = rng.range(0.12, r.type === 'ice' ? 0.3 : 0.62), w = h * 0.2; k.mat(mixRgb(r.crust, look.lit, 0.45), K.metal, i); if (i % 4 === 0) k.glow(look.lit, 1.6); k.toward(up(t, p, R - 0.05), up(t + rng.range(-0.1, 0.1), p, R + h), (l) => k.lathe([[w, 0], [w * 0.9, l * 0.65], [0, l]], 5, { flat: true })); }
      if (r.type === 'terran' || r.type === 'ocean') for (let i = 0; i < 9; i++) { const t = a * rng.range(0.1, 0.85), p = i * 2.4; for (let q = 0; q < 4; q++) { const [x, y, z] = up(t + q * 0.05, p + q * 0.11, R * 1.1); k.mat([0.62, 0.65, 0.7], K.leaf, q); k.toward([x, y, z], [x * 1.1, y * 1.1, z * 1.1], () => k.ball(0, 0, 0, rng.range(0.08, 0.2), 8, 0.035)); } }
      // The sea goes on running off the edge for some time.
      if (r.type === 'ocean') for (let i = 0; i < 26; i++) { const p = (i / 26) * TAU, [x, y, z] = up(this.edge(seed, a, p), p, R + 0.01), l = rng.range(0.3, 1.1), w = 0.17, c = Math.cos(p), s = Math.sin(p); k.glow([0.2, 0.62, 0.85], rng.range(0.35, 0.9)); const A: P3 = [x - s * w, y, z + c * w], B: P3 = [x + s * w, y, z - c * w], C: P3 = [x + s * w * 0.5 + c * 0.12, y - l, z - c * w * 0.5 + s * 0.12], D: P3 = [x - s * w * 0.5 + c * 0.12, y - l, z + c * w * 0.5 + s * 0.12]; k.quad(A, B, C, D); k.quad(B, A, D, C); }
    }), rng.range(-0.4, 0.4), rng.range(0.34, 0.56), rng.range(-0.34, 0.34));
    this.crumbs(rng, r.rock, look.hot, 13, 1.3, 2.05, -1.35, 0.5);
  }
  private crumbs(rng: Rng, rock: Rgb, hot: Rgb, n: number, r0: number, r1: number, y0: number, y1: number) {
    const { k } = this;
    for (let i = 0; i < n; i++) { const p = i * 2.4 + rng.next(), r = rng.range(r0, r1) * (i % 3 ? 1 : 0.5), s = rng.range(0.05, 0.17); if (i % 4) k.mat(rock, K.leaf, i); else k.glow(hot, 5); k.at(Math.cos(p) * r, rng.range(y0, y1), Math.sin(p) * r, () => k.lathe([[0, -s], [s * 0.9, -s * 0.2], [s * 0.6, s * 0.6], [0, s * 0.8]], 5, { flat: true }), p, r * 3); }
  }

  /** How far the skin of a piece goes on one side of it. The same for the same seed, so things can be hung from it. */
  private edge(seed: number, a: number, p: number) { const o = seed % 17; return a * (0.87 + 0.13 * Math.sin(p * 2 + o) + 0.07 * Math.sin(p * 5 + o * 2) + 0.06 * Math.sin(p * 11 + o * 3) * Math.sin(p * 3)); }
  /**
   * A lump broken out of a planet, its skin toward +Y and the planet's middle at the origin: `R` the size of the planet,
   * `a` how far round it the skin goes, radians. Plates of rock lie on something that has not cooled, and draw apart toward the middle.
   */
  private shard(l: Look, R: number, a: number, seed: number, nu = 44, nv = 15, m = 7, deep = 0.64) {
    const { k } = this, rng = new Rng(seed ^ 0x51), dir = (t: number, p: number): P3 => [Math.sin(t) * Math.cos(p), Math.cos(t), Math.sin(t) * Math.sin(p)], tint: Rgb = l.lit;
    const skin = (i: number, j: number) => { const p = ((i % nu) / nu) * TAU, t = this.edge(seed, a, p) * (j / nv), d = dir(t, p), g = l.ground(...d), h = R * (1 + g.h); return { p: [d[0] * h, d[1] * h, d[2] * h] as P3, g }; };
    const G = Array.from({ length: nv + 1 }, (_, j) => Array.from({ length: nu }, (_, i) => skin(i, j))), sub = (p: P3, q: P3): P3 => [p[0] - q[0], p[1] - q[1], p[2] - q[2]], cross = (u: P3, v: P3): P3 => [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const at = G.map((row, j) => row.map((q, i) => {
      const N = j ? cross(sub(G[j]![(i + 1) % nu]!.p, G[j]![(i + nu - 1) % nu]!.p), sub(G[Math.min(nv, j + 1)]![i]!.p, G[j - 1]![i]!.p)) : [0, 1, 0] as P3, s = N[1] * q.p[1] + N[0] * q.p[0] + N[2] * q.p[2] < 0 ? -1 : 1;
      return k.mat(q.g.c, K.leaf).vert(...q.p, N[0] * s, N[1] * s, N[2] * s, i * 0.13, j * 0.13);
    }));
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const e = (i + 1) % nu, v = [at[j]![i]!, at[j]![e]!, at[j + 1]![e]!, at[j + 1]![i]!] as const, q = [G[j]![i]!, G[j]![e]!, G[j + 1]![e]!, G[j + 1]![i]!] as const, glow = Math.max(q[0].g.glow ?? 0, q[2].g.glow ?? 0);
      if (glow) k.glow(tint, glow).quad(q[0].p, q[1].p, q[2].p, q[3].p); else { k.face(v[0], v[1], v[2]); k.face(v[0], v[2], v[3]); }
    }
    // The break. Row 0 is the edge of the skin; the last closes up near the middle.
    const B: P3[][] = Array.from({ length: m + 1 }, (_, j) => Array.from({ length: nu }, (_, i) => {
      if (!j) return G[nv]![i]!.p;
      const u = j / m, p = ((i + rng.range(-0.3, 0.3)) / nu) * TAU, t = this.edge(seed, a, p) * (1 - 0.42 * u ** 1.5), h = R * (1 - deep * u ** 1.2) + (j < m ? rng.range(-0.07, 0.07) * R : 0), d = dir(t + rng.range(-0.07, 0.07), p); return [d[0] * h, d[1] * h, d[2] * h];
    }));
    const low = R * (1 - deep) * Math.cos(a * 0.58), mid: P3 = [0, low * 0.82, 0];
    for (let j = 0; j < m; j++) for (let i = 0; i < nu; i++) {
      const e = (i + 1) % nu, q = [B[j]![i]!, B[j]![e]!, B[j + 1]![e]!, B[j + 1]![i]!], u = (j + 0.5) / m, c: P3 = [0, 1, 2].map((x) => (q[0]![x]! + q[1]![x]! + q[2]![x]! + q[3]![x]!) / 4) as P3, heart: P3 = [0, lerp(low, c[1], 0.7), 0];
      const heat = 0.25 + 9 * u ** 2.2; k.glow([l.hot[0], l.hot[1] * (0.45 + 0.9 * u), l.hot[2] * (0.4 + 1.5 * u * u)], heat); const w = q.map((p) => p.map((v, x) => lerp(v, heart[x]!, 0.035)) as P3); k.quad(w[0]!, w[1]!, w[2]!, w[3]!);
      if (u > 0.62 + 0.42 * rng.next()) continue;
      const s = (j ? 1 - 0.09 - 0.3 * u * u : 1) * (rng.chance(0.15) ? 0.86 : 1), f = rng.range(0, 0.03) * (j ? 1 : 0), o = q.map((p, n) => p.map((v, x) => { const z = j === 0 && n < 2 ? v : lerp(c[x]!, v, s); return z + (z - heart[x]!) * f; }) as P3);
      const tone = rng.range(0.72, 1.25), col = j === 0 ? mixRgb(l.rock, G[nv]![i]!.g.c, 0.45) : j % 3 === 1 ? l.rock : mixRgb(l.rock, [0.05, 0.035, 0.03], 0.42); k.mat([col[0] * tone, col[1] * tone, col[2] * tone], K.leaf, i * 7 + j); k.quad(o[0]!, o[1]!, o[2]!, o[3]!);
    }
    k.glow([l.hot[0], l.hot[1] * 1.35, l.hot[2] * 2], 9.5); for (let i = 0; i < nu; i++) k.tri(B[m]![i]!, B[m]![(i + 1) % nu]!, mid);
  }

  /** Weather, kept in a jar. There was nothing else to keep. */
  private bottle(r: Relic, seed: number) {
    const { k } = this, n = new Noise(seed), R = 1.42, nu = 48, nv = 46, light = mixRgb(r.crust, [1, 0.96, 0.9], 0.3), deep = mixRgb(r.rock, [0, 0, 0], 0.35), storm = [0.9, 0.25] as const, row: number[][] = [];
    for (let j = 0; j <= nv; j++) { row.push([]); for (let i = 0; i <= nu; i++) {
      const v = (j / nv) * Math.PI, p = (i / nu) * TAU, x = Math.sin(v) * Math.cos(p), y = -Math.cos(v), z = Math.sin(v) * Math.sin(p), curl = n.get(x * 2.6, y * 5, z * 2.6) * 0.16 + n.get(x * 7, y * 9, z * 7) * 0.05, b = smoothstep(-0.5, 0.5, Math.sin((y + curl) * 17)), c = smoothstep(-0.6, 0.6, Math.sin((y + curl) * 7 + 2));
      const d = Math.hypot((p - Math.PI * 0.5 - storm[1]) * 1.1, (v - Math.PI * 0.42) * 2.6), eye = smoothstep(0.62, 0.3, d); let col = mixRgb(mixRgb(deep, r.rock, c), mixRgb(r.crust, light, c), b); col = mixRgb(col, d < 0.16 ? light : [r.rock[0] * 0.9 + 0.12, r.rock[1] * 0.5, r.rock[2] * 0.45], eye * (0.6 + 0.4 * Math.sin(d * 34 + p * 3)));
      row[j]!.push(k.glow(col, 0.85 + 0.2 * b).vert(x * R, y * R, z * R, x, y, z, 0, 0));
    } }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = row[j]![i]!, b = row[j]![i + 1]!, c = row[j + 1]![i + 1]!, d = row[j + 1]![i]!; k.face(a, c, b); k.face(a, d, c); }
    // The jar: a cap, a foot, thin staves, and where the glass catches the light.
    for (const s of [-1, 1]) { k.at(0, s * 1.36, 0, () => { k.mat(BLACK, K.metal).lathe([[0, -0.12], [0.86, -0.12], [0.94, 0], [0.86, 0.16], [0.5, 0.34], [0, 0.38]], 28); k.mat([0.3, 0.29, 0.27], K.metal).lathe([[0.97, -0.03], [0.97, 0.05]], 28); }, 0, s < 0 ? Math.PI : 0); }
    const stave = (rad: number, from: number, to: number): Prof[] => Array.from({ length: 13 }, (_, i) => { const v = lerp(from, to, i / 12); return [Math.sin(v) * rad, -Math.cos(v) * rad] as Prof; });
    for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU + 0.39; k.mat([0.3, 0.29, 0.27], K.metal).lathe(stave(1.62, 0.55, Math.PI - 0.55), 1, { a0: a - 0.014, a1: a + 0.014 }); }
    for (const [a, w, f, t] of [[1.05, 0.03, 0.9, 1.9], [1.16, 0.012, 1, 2.2], [2.3, 0.02, 1.2, 1.7]] as const) k.glow(COLD, 1.6).lathe(stave(1.61, f, t), 1, { a0: a - w, a1: a + w });
    k.mat(BLACK, K.metal); this.hoop(1.66, 0.04, 0.05, 40); this.thread(1.66, 0.04, RED, 6, 0.018, 40);
    if (r.type === 'icegiant') k.at(0, 0, 0, () => { for (const [q, c] of [[1.86, 0.8], [2.0, 0.5], [2.08, 0.9]] as const) { k.glow([0.6, 0.8, 1], c); k.lathe([[q + 0.05, 0], [q, 0.003]], 48); k.lathe([[q, 0], [q + 0.05, -0.003]], 48); } }, 0, 0.3, 0.12);
  }

  /** The end of the way: rings of black metal round a world, going off, for ever. */
  private *heart(cx: number, cz: number): Generator<void, void> {
    const { k } = this, Y = 13.1;
    for (let i = 0; i < 3; i++) { const w = 15 - i * 1.3, y = (i + 1) * 0.3; this.mass(cx, y - 0.3, cz, w * 2, 0.3, w * 2, { col: i % 2 ? SLATE : BLACK, kind: K.tile, step: 1.6, top: false }); k.mat([0.075, 0.077, 0.088], K.tile, i).sheet([cx - w, y, cz + w], [w * 2, 0, 0], [0, 0, -w * 2], 1.5); k.glow(RED, 7); for (const s of [-1, 1]) { k.box(cx, y - 0.09, cz + s * (w + 0.015), w * 2, 0.05, 0.03); k.box(cx + s * (w + 0.015), y - 0.09, cz, 0.03, 0.05, w * 2); } }
    k.at(cx, 0.9, cz, () => {
      k.mat(BLACK, K.hull, 3).lathe([[5.6, 0], [5.6, 0.5], [5, 0.7], [3.1, 1.2], [2.3, 2], [2.1, 2.6], [2.9, 3.1], [3.1, 3.5], [2.6, 3.6], [0, 3.6]], 40); k.glow(RED, 9).lathe([[5.62, 0.2], [5.62, 0.3]], 40); k.glow(RED, 9).lathe([[3.12, 3.2], [3.12, 3.3]], 40);
      for (let i = 0; i < 8; i++) k.mat(SLATE, K.metal, i).at(0, 0, 0, () => { k.bar([5.1, 0, 0], [2.6, 2.9, 0], 0.5, 0.35); }, i * TAU / 8 + 0.39);
    });
    this.solid(cx, cz, 11, 11, 4, 0.9, 0);
    yield;
    k.at(cx, Y, cz, () => {
      const ring = (r: number, w: number, h: number, ry: number, rx: number, rz: number, seed: number, notches = 0) => k.at(0, 0, 0, () => { k.mat(seed % 2 ? [0.06, 0.062, 0.072] : SLATE, K.metal, seed); this.hoop(r, w, h, 88); this.thread(r, w, RED, 9, 0.045, 88); if (notches) k.mat(PALE, K.metal); for (let i = 0; i < notches; i++) k.at(0, 0, 0, () => k.box(r - w - 0.09, -h * 0.7, 0, 0.18, h * (i % 6 ? 0.7 : 1.4), 0.07), (i / notches) * TAU); }, ry, rx, rz);
      ring(9.9, 0.34, 0.46, 0, Math.PI / 2, 0, 0, 72); ring(9.1, 0.24, 0.34, 0.5, 0.42, 0.1, 1, 48); ring(8.4, 0.2, 0.28, 0, -0.5, 0.42, 2); ring(7.6, 0.16, 0.5, 0.2, 1.2, 0.6, 3, 36); ring(6.8, 0.13, 0.18, 0, 0.1, -0.35, 4);
      // The axle it all turns on, and small worlds that are next.
      for (const s of [-1, 1]) k.mat(PALE, K.metal).at(0, 0, 0, () => { k.rod([0, s * 5.4, 0], [0, s * 9.7, 0], 0.16, 10, 0.08); k.ball(0, s * 5.3, 0, 0.3, 12); }, 0, 0.0, 0.3);
      const small: [number, number, number, number, Rgb][] = [[9.1, 0.7, 0.55, 0, [0.3, 0.17, 0.09]], [9.1, 2.6, 0.42, 1, [0.12, 0.22, 0.3]], [8.4, 4.3, 0.6, 0, [0.34, 0.3, 0.22]], [8.4, 1.5, 0.36, 1, [0.3, 0.34, 0.38]], [6.8, 2.9, 0.34, 0, [0.2, 0.09, 0.07]]];
      for (const [r, a, s, q, c] of small) k.at(0, 0, 0, () => k.mat(c, K.leaf, q).ball(Math.cos(a) * r, 0, Math.sin(a) * r, s, 20), r === 9.1 ? 0.5 : 0, r === 9.1 ? 0.42 : r === 8.4 ? -0.5 : 0.1, r === 9.1 ? 0.1 : r === 8.4 ? 0.42 : -0.35);
    });
    yield;
    // The world itself, in sixteen parts and a great many more.
    const look = lookOf({ type: 'terran', rock: [0.2, 0.17, 0.15], crust: [0.16, 0.24, 0.09] }, 4242), rng = new Rng(77), n = 16, R = 3.5;
    for (let i = 0; i < n; i++) {
      const y = 1 - (2 * (i + 0.5)) / n, r = Math.sqrt(1 - y * y), a = i * 2.39996 + 0.5, d: P3 = [Math.cos(a) * r, y, Math.sin(a) * r], out = 0.45 + 1.2 * rng.next() ** 1.5 + Math.max(0, d[0] * 0.6 + d[1] * 0.4 + d[2] * 0.6) * 1.5;
      k.toward([cx + d[0] * out, Y + d[1] * out, cz + d[2] * out], [cx + d[0] * 9, Y + d[1] * 9, cz + d[2] * 9], () => k.at(0, 0, 0, () => this.shard(look, R, rng.range(0.44, 0.52), 900 + i * 31, 26, 6, 5, 0.46), 0, rng.range(-0.14, 0.14), rng.range(-0.14, 0.14))); if (i % 4 === 3) yield;
    }
    k.glow([1, 0.5, 0.16], 13).ball(cx, Y, cz, 1.35, 24); k.at(cx, Y, cz, () => { this.crumbs(rng, [0.2, 0.17, 0.15], EMBER, 90, 3.6, 6.2, -3.6, 4.2); });
    this.pool(cx, Y, cz, EMBER, 14, 30); this.pool(cx, 20, cz + 17, COLD, 20, 38); for (const s of [-1, 1]) { this.pool(s * 13, 3, cz + 13, RED, 10, 20); this.pool(s * 15, 16, cz + 4, COLD, 10, 26); }
  }

  private hangings() {
    const { k } = this;
    for (const s of [-1, 1]) for (const z of [40, 24, 8, -8]) { const x = s * 16.2, top = EAVES + 20 * Math.sqrt(1 - (x / 35) ** 2); this.banner(x, 18.5, z + 0.12, 3.6, 7.2, 0); this.banner(x, 18.5, z - 0.12, 3.6, 7.2, Math.PI); for (const q of [-1.8, 1.8]) k.mat(EVIL.steel, K.metal).rod([x + q, 18.5, z], [x + q, top + 0.1 - Math.sign(q * s) * 0.7, z], 0.04, 5); this.pool(x, 15, z + 6, COLD, 2.4, 12); this.pool(x, 15, z - 6, COLD, 2.4, 12); }
  }

  private people(Z: number) {
    this.lift('Garden', 0, Z - 0.1, Math.PI, 'LIFT'); this.sign('GALLERY OF LOST WORLDS', [0, 4.8, Z - 0.05], Math.PI, 0.72, COLD, 6);
    this.lift(null, 0, -Z + 0.1, 0, 'TO THE BRIDGE', 'Bridge');
    for (const s of [-1, 1]) { this.pool(0, 6, s * (Z - 5), COLD, 8, 13); for (const q of [-1, 1]) this.pool(q * 17, 8, s * (Z - 8), COLD, 11, 19); }
    this.console(13, 0, 49, Math.PI / 2, 3, RED); this.post('clerk', 13.95, 49, -1, 0, true); this.sign('REGISTRY', [12.72, 0.5, 49], -Math.PI / 2, 0.24, COLD, 5);
    this.post('curator', -3, 46.4, 0.5, 1);
    for (const s of [-1, 1]) { this.post('guard', s * 3.6, Z - 1.6, 0, -1); this.post('guard', s * 5.4, -16.2, 0, 1); this.post('guard', s * 3.6, -Z + 1.6, 0, 1); this.walk(s * 2.6, 44, 0, -1, 58); this.walk(s * 16.2, 40, 0, -1, 54); this.walk(s * 28.5, 44, 0, -1, 90); this.walk(s * 5.4, 41.4, s, -0.8); this.walk(s * 5, 21, s, -0.75); this.walk(s * 17.2, 26.4, s, -0.8); this.walk(s * 2.2, -13.6, -s * 0.1, -1); this.walk(s * 30.4, 36, s, 0); }
    this.walk(-24, 43, 1, 0, 34); this.walk(-24, -50, 1, 0, 48);
  }
}

// ---------------------------------------------------------------- the great gun

/** Middle of the breech, how far out and how far back the eight shafts begin, and the floor and roof of the pit. */
const CORE: P3 = [0, 5, 14], DISH = { r: 23.5, z: 9 } as const, LO = -22, HI = 34;

export class GunWorks extends Grand {
  protected override amb = { up: [1.5, 1.7, 1.75] as Rgb, side: [1.0, 1.2, 1.3] as Rgb, down: [0.5, 1, 0.7] as Rgb };

  *build(): Generator<void, void> {
    this.chamber();
    yield;
    this.dish();
    yield;
    this.breech();
    yield;
    this.accumulators();
    yield;
    this.gallery();
    this.pulpit();
    yield;
    yield* this.bake();
  }

  private chamber() {
    const { k } = this, X = 46, Z0 = -40, Z1 = 42, H = HI - LO, D = Z1 - Z0, big = (o: P3, u: P3, v: P3, seed: number, c: Rgb = [0.08, 0.083, 0.096]) => k.mat(c, K.wall, seed).sheet(o, u, v, 2.8);
    big([-X, LO, Z1], [X * 2, 0, 0], [0, 0, -D], 11, [0.07, 0.073, 0.083]); big([-X, HI, Z0], [X * 2, 0, 0], [0, 0, D], 12, BLACK);
    big([X, LO, Z1], [-X * 2, 0, 0], [0, H, 0], 13); big([-X, LO, Z1], [0, 0, -D], [0, H, 0], 14); big([X, LO, Z0], [0, 0, D], [0, H, 0], 15);
    big([-X, LO, Z0], [X * 2, 0, 0], [0, -1 - LO, 0], 16); big([-X, 7, Z0], [X * 2, 0, 0], [0, HI - 7, 0], 17); for (const s of [-1, 1]) big([s < 0 ? -X : 30, -1, Z0], [X - 30, 0, 0], [0, 8, 0], 18);
    // Buttresses with a red thread in each, and roof beams between them.
    for (let i = 0; i < 6; i++) { const z = Z0 + 6 + i * 14; for (const s of [-1, 1]) { this.mass(s * (X - 1.1), LO, z, 2.2, H, 3, { col: [0.075, 0.078, 0.09], step: 4, solid: false, top: false, seed: i }); k.glow(RED, 8).box(s * (X - 2.24), LO + 2, z, 0.08, H - 6, 0.22); } this.mass(0, HI - 3, z, X * 2, 3, 2.4, { col: [0.075, 0.078, 0.09], step: 5, solid: false, top: false, seed: i }); }
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { const x = s * 23, z = -26 + i * 21; k.mat(BLACK, K.metal).box(x, HI - 4.6, z, 13, 0.9, 2.6, 0.2); k.glow(COLD, 15).box(x, HI - 4.7, z, 12, 0.12, 1.8); this.pool(x, HI - 5, z, COLD, 13, 52); }
    // Over the gallery, for whoever is at the far end looking back.
    for (const x of [-20, 0, 20]) { this.banner(x, 25.5, Z0 + 0.5, 6, 12, 0); this.pool(x, 24, Z0 + 14, COLD, 8, 24); } k.glow(RED, 7); for (const y of [8.6, 27]) k.box(0, y, Z0 + 0.1, X * 2 - 6, 0.16, 0.1);
    // Mains, in pairs, along both sides.
    for (const s of [-1, 1]) for (const [y, r] of [[13, 0.9], [15.4, 0.6], [24, 1.1]] as const) { k.mat(r > 1 ? EVIL.main : EVIL.steel, K.metal, y).rod([s * 42.6, y, Z0], [s * 42.6, y, Z1], r, 14); for (let i = 0; i < 6; i++) { k.mat(BLACK, K.metal).rod([s * 42.6, y, -28 + i * 14], [s * 42.6, y, -26.8 + i * 14], r + 0.25, 14, r + 0.25, true); if (r > 1) k.glow(GREEN, 4, K.engine).rod([s * 42.6, y, -26.5 + i * 14], [s * 42.6, y, -26.2 + i * 14], r + 0.03, 14); } }
    for (const s of [-1, 1]) { this.pool(s * 34, LO + 5, -24, RED, 14, 34); this.pool(s * 34, LO + 5, 26, RED, 14, 34); }
  }

  /** The far wall: a bowl as big as a square in town, with eight throats in it, all pointing at one place. */
  private dish() {
    const { k } = this, [cx, cy, cz] = CORE, zb = cz + DISH.z;
    k.at(cx, cy, zb, () => {
      k.mat([0.06, 0.063, 0.074], K.hull, 4).lathe([[5, 7], [12, 6.4], [20, 4], [27, 0.6], [29.6, -1.4]], 72); k.mat([0.06, 0.063, 0.073], K.hull, 6).lathe([[29.6, -1.4], [30.6, -1], [30.6, 19]], 72); k.mat(BLACK, K.metal).lathe([[0, 6.9], [5, 6.9]], 32);
      for (const [r, y] of [[11.6, 6.2], [28.4, -0.6]] as const) k.at(0, y, 0, () => { k.mat(BLACK, K.metal); this.hoop(r, 0.5, 0.45, 72); this.thread(r, 0.5, r > 20 ? RED : GREEN, 8, 0.09, 72); k.glow(r > 20 ? RED : GREEN, r > 20 ? 6 : 3).lathe([[r - 0.09, -0.46], [r + 0.09, -0.46]], 72); });
      for (let i = 0; i < 16; i++) k.at(0, 0, 0, () => { k.mat([0.06, 0.063, 0.073], K.metal, i).bar([12.2, 6, 0], [28, -0.4, 0], 0.8, i % 2 ? 1.4 : 0.6); if (i % 2) k.glow(RED, 5).bar([13, 5.1, 0], [27, -0.55, 0], 0.09, 0.14); }, (i / 16) * TAU);
      
    }, 0, Math.PI / 2);
    for (let i = 0; i < 8; i++) {
      const a = ((i + 0.5) / 8) * TAU, e: P3 = [cx + Math.cos(a) * DISH.r, cy + Math.sin(a) * DISH.r, zb], on = (t: number): P3 => [lerp(e[0], cx, t), lerp(e[1], cy, t), lerp(e[2], cz, t)];
      k.toward(e, CORE, (l) => {
        k.mat([0.075, 0.078, 0.09], K.hull, i).lathe([[3.3, -3.4], [3.3, 0.6], [2.7, 1.4], [2.7, 2.6], [2, 3.4], [1.5, 5.4], [1.05, 5.6], [0.95, 5]], 24); k.glow(RED, 9).lathe([[2.72, 1.8], [2.72, 2.1]], 24); k.glow(GREEN, 7, K.engine).lathe([[1.53, 5.0], [1.5, 5.3]], 24);
        k.glow([0.2, 1, 0.4], 7, K.engine).lathe([[0.95, 4.6], [0.72, l * 0.5], [0.6, l - 2]], 16);
        for (const [t, r] of [[0.3, 1.25]] as const) k.at(0, l * t, 0, () => { k.mat(BLACK, K.metal, i); this.hoop(r, 0.2, 0.3, 24); });
      });
      const p = on(0.4); this.pool(p[0], p[1], p[2] - 5, GREEN, 4, 22);
    }
    // One hoop to hold all eight in line.
    k.at(cx, cy, cz + DISH.z * 0.42 + 2.4, () => { k.mat([0.075, 0.078, 0.09], K.hull, 3); this.hoop(DISH.r * 0.42 + 2.6, 0.6, 0.8, 80); this.thread(DISH.r * 0.42 + 2.6, 0.6, RED, 9, 0.12, 80); }, 0, Math.PI / 2);
  }

  /** Where the eight become one, and the one goes down. */
  private breech() {
    const { k } = this, [cx, cy, cz] = CORE, shell = (r0: number, r1: number, t0: number, t1: number, n = 12): Prof[] => { const on = (r: number, t: number): Prof => [Math.sin(t) * r, -Math.cos(t) * r], q = Array.from({ length: n + 1 }, (_, i) => lerp(t0, t1, i / n)); return [...q.map((t) => on(r1, t)), ...q.reverse().map((t) => on(r0, t)), on(r1, t0)]; };
    k.glow([0.42, 1, 0.58], 13, K.engine).ball(cx, cy, cz, 3, 32);
    k.at(cx, cy, cz, () => {
      // Armour in bands round the line from the pulpit to the dish. Angles are from the pulpit's side.
      k.mat(SLATE, K.hull, 2).lathe(shell(4.6, 5.6, 0.62, 1.02), 48, { crease: 0.4 }); k.mat([0.07, 0.073, 0.084], K.hull, 5).lathe(shell(4.8, 6.1, 1.16, 1.86), 48, { crease: 0.4 }); k.mat(SLATE, K.hull, 7).lathe(shell(4.6, 5.4, 2.0, 2.22), 48, { crease: 0.4 });
      k.glow(GREEN, 6, K.engine).lathe([[Math.sin(1.09) * 5, -Math.cos(1.09) * 5 - 0.32], [Math.sin(1.09) * 5, -Math.cos(1.09) * 5 + 0.32]], 48); k.glow(RED, 10).lathe([[6.13, -0.12], [6.13, 0.12]], 48);
      for (let i = 0; i < 16; i++) k.at(0, 0, 0, () => { k.mat(i % 2 ? BLACK : [0.075, 0.078, 0.09], K.metal, i).bar([4.1, -5.1, 0], [1.75, -4.1, 0], 0.75, 0.4); if (i % 2) k.glow(RED, 7).bar([3.9, -5.32, 0], [2.4, -4.68, 0], 0.09, 0.04); }, (i / 16) * TAU);
      for (let i = 0; i < 12; i++) k.at(0, 0, 0, () => k.mat(BLACK, K.metal, i).box(6.1, -0.9, 0, 0.7, 1.8, 0.9, 0.14), ((i + 0.5) / 12) * TAU);
      // Two great rings, tilted, so that it looks held rather than hung.
      for (const [r, w, h, rx, rz, s] of [[7.5, 0.36, 0.55, 0.0, 0.0, 1], [8.8, 0.26, 0.36, 0.4, 0.0, 2]] as const) k.at(0, 0, 0, () => { k.mat(s % 2 ? SLATE : [0.06, 0.063, 0.073], K.hull, s); this.hoop(r, w, h, 80); this.thread(r, w, s === 2 ? GREEN : RED, 8, 0.07, 80, s === 2 ? K.engine : K.lamp); k.glow(s === 2 ? GREEN : RED, 5).lathe([[r - 0.06, -h - 0.015], [r + 0.06, -h - 0.015]], 80); }, 0, rx, rz);
    }, 0, Math.PI / 2);
    this.pool(cx, cy, cz, GREEN, 20, 62); this.pool(cx, cy + 1, cz - 9, GREEN, 9, 26);
    // Trunnions out to both walls, and a king post to the roof.
    for (const s of [-1, 1]) { this.mass(s * 27.3, cy - 1.7, cz, 37.4, 3.4, 3.8, { col: [0.075, 0.078, 0.09], step: 2.4, solid: false, seed: s }); for (const y of [-1.1, 1.0]) k.glow(RED, 6).box(s * 27.3, cy + y, cz - 1.93, 36, 0.1, 0.05); for (let i = 0; i < 5; i++) k.mat(BLACK, K.metal, i).box(s * (12 + i * 7), cy - 2.1, cz, 1.2, 4.2, 4.6, 0.25); }
    this.mass(cx, cy + 8.6, cz, 3.8, HI - cy - 8.6, 3.8, { col: [0.075, 0.078, 0.09], step: 2.4, solid: false, seed: 4 }); for (const s of [-1, 1]) k.glow(RED, 6).box(cx + s * 1.2, cy + 9.4, cz - 1.93, 0.1, HI - cy - 13, 0.05);
    // The barrel: down through collars and through the floor. What it points at is somebody else's.
    k.glow([0.34, 1, 0.52], 10, K.engine).at(cx, 0, cz, () => k.lathe([[2.1, LO], [1.5, LO + 8], [1.3, cy - 3]], 24));
    for (const [y, r] of [[-3.4, 3.2], [-8.4, 4.1], [-13, 5.2]] as const) k.at(cx, y, cz, () => { k.mat([0.075, 0.078, 0.09], K.hull, y).lathe([[r - 1.2, -0.9], [r, -1.3], [r + 0.8, -0.8], [r + 0.8, 0.8], [r, 1.3], [r - 1.2, 0.9], [r - 1.5, 0], [r - 1.2, -0.9]], 40, { crease: 0.4 }); k.glow(RED, 8).lathe([[r + 0.82, -0.12], [r + 0.82, 0.12]], 40); k.glow(GREEN, 4, K.engine).lathe([[r - 0.6, 1.11], [r - 1, 0.98]], 40); });
    for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + 0.52; k.mat(EVIL.steel, K.metal, i).rod([cx + Math.cos(a) * 9, LO + 4, cz + Math.sin(a) * 9], [cx + Math.cos(a) * 4.2, cy - 5, cz + Math.sin(a) * 4.2], 0.45, 10); }
    k.at(cx, LO, cz, () => { k.mat([0.08, 0.084, 0.096], K.hull, 9).lathe([[15, 0], [14.4, 1.6], [11.5, 2.2], [10.6, 4.6], [7.6, 5.4], [6.4, 5.4], [5.4, 2]], 56); k.glow(GREEN, 5, K.engine).lathe([[5.6, 2.4], [2, 2.2]], 40); k.glow(GREEN, 6, K.engine).lathe([[11.62, 2.24], [11.3, 2.6]], 56); k.glow(RED, 8).lathe([[14.8, 0.6], [14.7, 0.9]], 56); });
    this.pool(cx, LO + 9, cz, GREEN, 15, 34); this.pool(cx, -8, cz - 8, GREEN, 8, 30);
  }

  /** Eight tanks of trouble under the ledges, and the ledges. */
  private accumulators() {
    const { k } = this;
    for (const s of [-1, 1]) {
      for (let i = 0; i < 4; i++) {
        const x = s * 37.4, z = -20 + i * 14.5;
        k.at(x, 0, z, () => { k.mat(i % 2 ? SLATE : [0.08, 0.084, 0.096], K.hull, i).lathe([[4.6, LO], [4.6, LO + 1.6], [3.7, LO + 2.4], [3.7, -5.4], [3, -3.6], [1.4, -2.7], [0, -2.6]], 28); for (let q = 0; q < 5; q++) { k.glow(GREEN, 5.5, K.engine).lathe([[3.72, LO + 4.4 + q * 2.4], [3.72, LO + 5.5 + q * 2.4]], 28); } for (let q = 0; q < 7; q++) k.mat(BLACK, K.metal, q).at(0, 0, 0, () => k.box(3.8, LO + 3, 0, 0.5, 13.4, 0.7, 0.1), (q / 7) * TAU); k.glow(RED, 7).lathe([[4.62, LO + 0.6], [4.62, LO + 0.85]], 28); });
        this.pool(x - s * 6, LO + 9, z, GREEN, 6, 17);
      }
      // The ledge over them, a rail, and a door that is not for visitors.
      const x = s * 41.6; k.mat([0.085, 0.088, 0.1], K.deck).sheet([x - 3.6, 0, 33], [7.2, 0, 0], [0, 0, -72.6], 1.8); this.mass(x, -0.8, -3.3, 7.2, 0.78, 72.6, { col: BLACK, step: 4, solid: false, top: false }); k.glow(RED, 7).box(s * 37.96, -0.4, -3.3, 0.06, 0.14, 72.6);
      this.floor(s * 41.6 - 3.5, s * 41.6 + 3.5, -39, 32.8, 14); this.rail(s * 38.1, -39.4, s * 38.1, 32.8);
      for (let i = 0; i < 4; i++) { const z = -22 + i * 14; this.console(s * 38.9, 0, z, s * Math.PI / 2, 3, i % 2 ? RED : GREEN, false); this.post(i % 2 ? 'gunlayer' : 'stoker', s * 40.2, z, -s, 0); }
      this.walk(s * 41.8, -36, 0, 1, 66); for (let i = 0; i < 5; i++) this.pool(s * 41, 7, -34 + i * 15, COLD, 7, 13);
    }
    // Pumps on the floor of the pit, for something to look down at.
    for (const x of [-25, -13, 13, 25]) { k.mat(SLATE, K.hull, x).at(x, LO + 4.4, -16, () => { k.lathe([[0, -9], [3, -8.4], [3.8, -6], [3.8, 6], [3, 8.4], [0, 9]], 26); for (const y of [-5, 0, 5]) { k.glow(y ? RED : GREEN, 7).lathe([[3.83, y - 0.16], [3.83, y + 0.16]], 26); } }, 0, Math.PI / 2); this.mass(x, LO, -16, 6.4, 2.6, 14, { col: BLACK, solid: false, step: 3 }); this.pool(x, LO + 13, -16, COLD, 6, 18); }
  }

  private gallery() {
    const { k } = this, Z0 = -40;
    this.shell(-30, 30, Z0, -30, 6, { wall: [0.125, 0.13, 0.148], low: BLACK, floor: [0.09, 0.093, 0.105], kind: K.deck, ceil: [0.06, 0.063, 0.073], amb: [1, 1, 1], skip: 's', step: 1.2 });
    this.rail(-30, -30.1, -3, -30.1); this.rail(3, -30.1, 30, -30.1); this.rail(-3, -30.1, -2, -30.1); this.rail(2, -30.1, 3, -30.1);
    this.mass(0, -1.02, -35, 60.4, 1, 10.6, { col: [0.075, 0.078, 0.09], solid: false, top: false, step: 3 }); this.mass(0, 6.02, -35, 60.4, 1, 10.6, { col: [0.075, 0.078, 0.09], solid: false, step: 3 });
    for (const y of [-0.5, 6.45]) k.glow(RED, 8).box(0, y, -29.67, 60.4, 0.1, 0.06);
    // Lines on the floor: yellow, then white. After that there is a rail.
    k.glow([1, 0.62, 0.08], 1.5).quad([-29.6, 0.016, -33.5], [-2.4, 0.016, -33.5], [-2.4, 0.016, -33.62], [-29.6, 0.016, -33.62]); k.quad([2.4, 0.016, -33.5], [29.6, 0.016, -33.5], [29.6, 0.016, -33.62], [2.4, 0.016, -33.62]);
    k.glow(COLD, 1.6).quad([-29.6, 0.016, -30.45], [-2.2, 0.016, -30.45], [-2.2, 0.016, -30.53], [-29.6, 0.016, -30.53]); k.quad([2.2, 0.016, -30.45], [29.6, 0.016, -30.45], [29.6, 0.016, -30.53], [2.2, 0.016, -30.53]);
    for (let i = 0; i < 8; i++) { const x = -26.25 + i * 7.5; k.mat(BLACK, K.metal).box(x, 5.72, -35.4, 5, 0.28, 0.9, 0.05); k.glow(COLD, 13).box(x, 5.7, -35.4, 4.6, 0.05, 0.5); this.pool(x, 5.5, -35.4, COLD, 8, 11); }
    for (const x of [-30, -22.5, -15, -7.5, 7.5, 15, 22.5, 30]) { const e = Math.abs(x) > 29 ? Math.sign(x) * 0.35 : 0; k.mat([0.075, 0.078, 0.09], K.hull, x).box(x - e, 0, Z0 + 0.4, 0.9, 6, 0.8, 0.1); k.glow(RED, 6).box(x - e, 0.6, Z0 + 0.82, 0.08, 4.8, 0.04); this.solid(x - e, Z0 + 0.4, 0.9, 0.8, 6, 0, 0.3); }
    // Hatches along the back, where it is fed, and the people who feed it.
    for (const x of [-26.2, -18.75, -11.25, 11.25, 18.75, 26.2]) {
      k.mat([0.07, 0.073, 0.084], K.hull, x).box(x, 0, Z0 + 0.7, 4.4, 4.3, 1.4, 0.2);
      k.at(x, 2.1, Z0 + 1.4, () => { k.mat(BLACK, K.metal).lathe([[1.25, 0], [1.6, 0], [1.55, 0.26], [1.2, 0.3], [1.1, -0.1]], 28); k.glow([0.3, 1, 0.5], 4.5, K.engine).lathe([[1.14, 0.03], [0, 0.04]], 28); k.mat(BLACK, K.metal); for (let i = 0; i < 3; i++) k.at(0, 0.1, 0, () => k.box(0, 0, 0, 2.4, 0.14, 0.16, 0.02), (i / 3) * Math.PI); k.lathe([[0.3, 0.02], [0.3, 0.34], [0, 0.38]], 14); k.glow(RED, 7).lathe([[1.62, 0.08], [1.59, 0.16]], 28); }, 0, Math.PI / 2);
      k.mat(EVIL.steel, K.metal).box(x + 1.75, 1.2, Z0 + 1.45, 0.4, 0.7, 0.14, 0.03); k.glow(GREEN, 5).box(x + 1.75, 1.6, Z0 + 1.53, 0.2, 0.08, 0.02); k.glow(RED, 5).box(x + 1.75, 1.4, Z0 + 1.53, 0.2, 0.08, 0.02);
      this.solid(x, Z0 + 0.8, 4.4, 1.6, 4.3); this.post('stoker', x - 0.5, -36.9, 0.15, -1); this.pool(x, 2.3, Z0 + 3.4, GREEN, 5, 6);
    }
    for (const s of [-1, 1]) this.banner(s * 4.6, 5.2, Z0 + 0.14, 1.9, 3, 0);
    const names = ['CHARGE', 'FOCUS', 'COOLANT', 'RANGE', 'AIM', 'YIELD'];
    for (let i = 0; i < 6; i++) { const x = [-23, -15.5, -8, 8, 15.5, 23][i]!; this.console(x, 0, -31.5, Math.PI, 3.6, i % 2 ? RED : GREEN); this.post('gunlayer', x, -32.45, 0, 1, true); k.mat(BLACK, K.metal).box(x, 1.5, -31.22, 1.9, 0.36, 0.06, 0.02); this.sign(names[i]!, [x, 1.68, -31.26], Math.PI, 0.27, COLD, 6, 1.8); }
    this.lift('Engine room', 0, Z0 + 0.1, 0, 'LIFT'); this.sign('GREAT GUN', [0, 4.55, Z0 + 0.06], 0, 0.95, [0.45, 1, 0.6], 7);
    for (const s of [-1, 1]) { this.post('guard', s * 2.5, -38.2, 0, 1); this.post('guard', s * 2.7, -31.2, 0, -1); this.walk(s * 28, -34.9, -s, 0, 52); }
    this.walk(4.6, -33.2, 0, 1); this.walk(-4.8, -33.2, 0, 1); this.walk(27.4, -31.6, 0, 1);
  }

  /** Out over the pit to the one desk that matters. */
  private pulpit() {
    const { k } = this, A = -13, B = -6.2, W = 4;
    this.floor(-2, 2, -31, A + 0.5, 9); this.floor(-W, W, A, B, 9);
    k.mat([0.1, 0.104, 0.118], K.deck).sheet([-2, 0, A], [4, 0, 0], [0, 0, -30 - A], 1); k.sheet([-W, 0, B], [W * 2, 0, 0], [0, 0, A - B], 1);
    this.mass(0, -0.62, (A - 30) / 2, 4.1, 0.6, -30 - A < 0 ? 30 + A : 0, { col: BLACK, solid: false, top: false, step: 2 }); this.mass(0, -1.4, (A + B) / 2, W * 2 + 0.1, 1.38, B - A + 0.1, { col: [0.075, 0.078, 0.09], solid: false, top: false, step: 1.4 });
    for (const s of [-1, 1]) { k.glow(RED, 8).box(s * 2.07, -0.3, (A - 30) / 2, 0.05, 0.12, 30 + A); k.glow(RED, 8).box(s * (W + 0.07), -0.55, (A + B) / 2, 0.05, 0.12, B - A); this.rail(s * 1.95, -30.1, s * 1.95, A); this.rail(s * 1.95, A, s * W, A); this.rail(s * W, A, s * W, B); k.glow(COLD, 2).quad([s * 1.5 - 0.04, 0.014, A], [s * 1.5 + 0.04, 0.014, A], [s * 1.5 + 0.04, 0.014, -30], [s * 1.5 - 0.04, 0.014, -30]); }
    k.glow(RED, 8).box(0, -0.55, B + 0.07, W * 2 + 0.1, 0.12, 0.05); this.rail(-W, B, W, B);
    k.mat(EVIL.steel, K.metal).truss([0, -1.7, -30], [0, -1.7, A], 2.4, 0.2, 1.6); for (const s of [-1, 1]) k.mat([0.075, 0.078, 0.09], K.hull, s).toward([s * 1.6, -14, -39.6], [s * 1.6, -1.2, -14], (l) => k.box(0, 0, 0, 0.7, l, 1, 0.1));
    // The desk, with a key at each hand.
    this.console(0, 0, -7.4, Math.PI, 2.6, GREEN, false); this.post('greatgun', 0, -8.75, 0, 1);
    for (const s of [-1, 1]) { k.mat(BLACK, K.metal).box(s * 1.75, 0, -7.4, 0.5, 1.15, 0.5, 0.06); k.glow(RED, 10).box(s * 1.75, 1.15, -7.4, 0.3, 0.07, 0.3); this.solid(s * 1.75, -7.4, 0.5, 0.5, 1.2); this.console(s * 3.35, 0, -9.6, -s * Math.PI / 2, 1.7, RED); this.post('gunlayer', s * 2.4, -9.6, s, 0, true); this.post('guard', s * 3.2, -12.2, 0, -1); }
    this.pool(0, 7, -10, COLD, 8, 12); for (const z of [-18, -26]) this.pool(0, 7, z, COLD, 6, 12);
  }
}

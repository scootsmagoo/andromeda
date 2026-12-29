import { TAU, type Rgb } from '../core/math';
import { Room, type Gap, type P3 } from './flagship-rooms';
import { STREET } from './flagship-decks';
import { EMPTY, device, pennant, statue } from './grim';
import { guardsman, type Slab } from './legion';
import { K } from './stationkit';

/** The decks between the hangar and the bridge as a battle moon has them: nobody's children, nobody's washing. Hangar deck axes. */

const COLD: Rgb = [0.78, 0.9, 1], RED: Rgb = [1, 0.07, 0.035], SLATE: Rgb = [0.17, 0.175, 0.2], PLATE: Rgb = [0.1, 0.103, 0.118], BLACK: Rgb = [0.026, 0.027, 0.032], FLOOR: Rgb = [0.055, 0.056, 0.064], IRON: Rgb = [0.2, 0.205, 0.225], CLOTH: Rgb = [0.24, 0.008, 0.01], PALE: Rgb = [0.4, 0.41, 0.43];
const AMB: Rgb = [2.5, 2.65, 3.1];
const HELMET = guardsman().filter((q) => q.part === 2), BOOTS = guardsman().filter((q) => Math.abs(q.part ?? 0) === 1 && q.top < 0.48);
const slab = (x: number, y: number, z: number, w: number, d: number, top: number, W = w, D = d, tone = 0): Slab => ({ x, y, z, w, d, top, W, D, tone });
/** Dress uniform with nobody in it: skirts, belt, shoulders, and the hat over the top. */
const TUNIC: readonly Slab[] = [
  slab(0, 0.42, 0, 0.54, 0.36, 1, 0.37, 0.25), slab(0, 1, 0, 0.39, 0.27, 1.06, 0.39, 0.27, 4), slab(0, 1.06, 0, 0.37, 0.25, 1.48, 0.48, 0.28), slab(0, 1.48, 0, 0.48, 0.28, 1.56, 0.2, 0.18), slab(0, 1.55, 0, 0.17, 0.17, 1.62, 0.16, 0.16, 2),
  ...[-1, 1].flatMap((s) => [slab(s * 0.3, 0.84, -0.01, 0.12, 0.15, 1.5, 0.14, 0.17), slab(s * 0.3, 0.84, -0.01, 0.13, 0.16, 0.92, 0.13, 0.16, 2), slab(s * 0.29, 1.5, 0, 0.19, 0.18, 1.54, 0.17, 0.16, 2)]),
  slab(0, 0.5, -0.17, 0.03, 0.02, 1.46, 0.03, 0.02, 2), slab(-0.13, 1.3, -0.14, 0.12, 0.02, 1.34, 0.12, 0.02, 2),
  slab(0, 1.72, 0, 0.24, 0.27, 1.79, 0.24, 0.27, 2), slab(0, 1.79, -0.01, 0.25, 0.28, 1.88, 0.35, 0.36), slab(0, 1.7, -0.17, 0.23, 0.12, 1.73, 0.2, 0.08, 4),
];

type Trade = 'arms' | 'tailor' | 'desk' | 'ward' | 'signals' | 'stores' | 'club' | 'charts' | 'shells';
type Case = 'rifles' | 'boots' | 'helmets' | 'honours';

/** A room with the comforts taken out. */
abstract class Grim extends Room {
  /** Two of them, `half` either side of a doorway, looking along (dx, dz). */
  protected guards(x: number, z: number, dx: number, dz: number, half: number, y?: number) { for (const s of [-1, 1]) this.post('guard', x + dz * s * half, z + dx * s * half, dx, dz, false, y); }
  protected red(x: number, y: number, z: number, sx: number, sy: number, sz: number, p = 5) { this.k.glow(RED, p).box(x, y, z, sx, sy, sz); }
  protected bar(x: number, y: number, z: number, sx: number, sz: number, p = 9) { this.k.glow(COLD, p).box(x, y, z, sx, 0.08, sz); }
  protected block(x: number, z: number, w: number, d: number, h: number, y0 = 0) { this.solid(x, z, w, d, h, y0, 0); }
  protected line(x: number, z0: number, z1: number, w: number, p: number, c: Rgb = RED) { this.k.glow(c, p).quad([x - w, 0.013, z1], [x + w, 0.013, z1], [x + w, 0.013, z0], [x - w, 0.013, z0]); }

  override way(...a: Parameters<Room['way']>) { super.way(...a); const [ax, at, p, q, w] = a, { k } = this; k.mat(FLOOR, K.tile); if (ax === 'x') k.sheet([p, 0.01, at + w / 2], [q - p, 0, 0], [0, 0, -w], 1.2); else k.sheet([at - w / 2, 0.01, q], [w, 0, 0], [0, 0, p - q], 1.2); }
  /** Black doors with a red edge. They open for one person first and everybody else afterwards. */
  override lift(name: string | null, x: number, z: number, ry: number, label = 'LIFT', to?: string) {
    const { k } = this, dx = Math.sin(ry), dz = Math.cos(ry), p: P3 = [x + dx * 1.7, 0, z + dz * 1.7];
    k.at(x, 0, z, () => {
      k.mat(PLATE, K.metal, x).box(0, 0, 0.05, 3.4, 3.7, 0.5, 0.14);
      for (const s of [-1, 1]) { k.mat(IRON, K.metal, s).box(s * 0.65, 0.05, 0.26, 1.26, 2.74, 0.16, 0.04); k.mat(BLACK, K.metal).box(s * 0.65, 0.5, 0.36, 0.9, 0.7, 0.04, 0.02); k.box(s * 0.65, 1.5, 0.36, 0.9, 0.9, 0.04, 0.02); k.glow(RED, 7).box(s * 1.38, 0.05, 0.31, 0.06, 2.8, 0.04); }
      k.glow(RED, 7).box(0, 2.85, 0.31, 2.82, 0.06, 0.04); k.glow(COLD, 11).box(0, 3.02, 0.34, 2.4, 0.07, 0.1);
      k.mat(BLACK, K.metal).box(1.98, 1, 0.16, 0.24, 0.5, 0.12, 0.03); k.glow(COLD, 8).box(1.98, 1.3, 0.23, 0.1, 0.06, 0.02); k.glow(RED, 7).box(1.98, 1.12, 0.23, 0.1, 0.06, 0.02);
      k.text(this.signs, label, 0, 3.36, 0.32, 0.3, COLD, 7, 3);
      k.glow(RED, 3).quad([-1.3, 0.014, 1.9], [1.3, 0.014, 1.9], [1.3, 0.014, 1.84], [-1.3, 0.014, 1.84]);
    }, ry);
    this.lamp(x + dx * 1.1, 3.2, z + dz * 1.1, COLD, 15, 9);
    this.solid(x, z, 0.6 + Math.abs(dz) * 2.9, 0.6 + Math.abs(dx) * 2.9, 3.6, 0, 0);
    this.calls.push({ p, to });
    if (name) this.lifts.push({ name, p, d: [dx, 0, dz] });
  }
  /** A rifle on its side, muzzle toward +X before turning. */
  protected rifle(x: number, y: number, z: number, ry: number, rz = 0) {
    const { k } = this;
    k.at(x, y, z, () => { k.mat(BLACK, K.metal, x).box(0, -0.05, 0, 0.42, 0.13, 0.05, 0.01); k.box(-0.33, -0.09, 0, 0.26, 0.12, 0.04, 0.01); k.box(0.06, -0.21, 0, 0.07, 0.17, 0.035); k.box(-0.13, -0.17, 0, 0.05, 0.13, 0.035); k.mat(IRON, K.metal).rod([0.2, 0.015, 0], [0.72, 0.015, 0], 0.016, 6); k.box(0.34, -0.03, 0, 0.3, 0.07, 0.05, 0.01); k.box(0, 0.09, 0, 0.2, 0.05, 0.035, 0.01); k.glow(RED, 5).box(0.05, 0.0, 0.028, 0.08, 0.02, 0.006); }, ry, 0, rz);
  }
  /** Something to wear, on a pole. */
  protected stand(x: number, z: number, ry: number, what: 'armour' | 'dress', col: Rgb = PLATE, y = 0) {
    const { k } = this;
    k.mat(BLACK, K.metal).at(x, y, z, () => { k.lathe([[0.36, 0], [0.36, 0.1], [0.3, 0.13], [0, 0.13]], 16); if (what === 'dress') k.lathe([[0.035, 0.13], [0.035, 1.75]], 6); }); k.glow(RED, 4).at(x, y, z, () => k.lathe([[0.365, 0.05], [0.365, 0.08]], 16));
    statue(k, x, y + 0.12, z, 1.9, ry, { list: what === 'armour' ? EMPTY : [...TUNIC], armour: col });
  }
  /** Drawers from floor to eye level, each with something on somebody. `s` is the way the wall behind it faces away. */
  protected files(x: number, z: number, s: number, l: number, h = 2.7) {
    const { k, rng } = this, n = Math.round(l / 0.62);
    k.mat(BLACK, K.metal).box(x, 0, z, 0.55, h, l, 0.03); this.block(x, z, 0.6, l, h);
    for (let i = 0; i < n; i++) for (let q = 0; q < 6; q++) { const zz = z - l / 2 + (i + 0.5) * (l / n), y = 0.1 + q * (h - 0.16) / 6; k.mat(IRON, K.metal, i + q).box(x - s * 0.29, y, zz, 0.04, (h - 0.16) / 6 - 0.04, l / n - 0.04); k.mat(BLACK).box(x - s * 0.32, y + 0.16, zz, 0.03, 0.03, 0.2); if (rng.chance(0.3)) this.red(x - s * 0.315, y + 0.29, zz, 0.012, 0.035, 0.12, 5); }
  }
  /** A counter along z, its public side toward -s. */
  protected counter(x: number, z: number, s: number, l: number) { const { k } = this; k.mat(BLACK, K.metal).box(x, 0, z, 0.7, 1, l, 0.04); k.mat(IRON, K.metal).box(x, 1, z, 0.86, 0.06, l + 0.12, 0.02); this.red(x - s * 0.36, 0.84, z, 0.03, 0.05, l - 0.2, 5); this.solid(x, z, 0.8, l, 1.06, 0, 0.3); }
  protected crate(x: number, y: number, z: number, w: number, h: number, d: number, n: number) { const { k } = this; k.mat(([[0.12, 0.13, 0.145], [0.16, 0.03, 0.025], [0.07, 0.074, 0.084], [0.2, 0.205, 0.215]] as Rgb[])[n % 4]!, K.box, n).box(x, y, z, w, h, d, 0.03); if (n % 3 === 0) k.mat(PALE, K.metal).box(x, y + h * 0.4, z, w + 0.012, 0.09, d + 0.012); }
  /** A world drawn in light, with a sight laid over it. Whoever is to be impressed stands toward (dx, dz). */
  protected target(x: number, y: number, z: number, r: number, ry: number) {
    const { k } = this, ring = (c: P3, R: number, u: P3, v: P3, n: number, t: number) => { const at = (a: number): P3 => [c[0] + (u[0] * Math.cos(a) + v[0] * Math.sin(a)) * R, c[1] + (u[1] * Math.cos(a) + v[1] * Math.sin(a)) * R, c[2] + (u[2] * Math.cos(a) + v[2] * Math.sin(a)) * R]; for (let i = 0; i < n; i++) k.rod(at((i / n) * TAU), at(((i + 1) / n) * TAU), t, 4); };
    k.at(x, y, z, () => {
      k.glow([0.1, 0.34, 0.56], 0.2).ball(0, 0, 0, r * 0.985, 32);
      k.glow([0.55, 0.85, 1], 1.7); for (let i = -3; i <= 3; i++) { const h = Math.sin(i * 0.42) * r; ring([0, h, 0], Math.cos(i * 0.42) * r, [1, 0, 0], [0, 0, 1], 28, 0.007); } for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI; ring([0, 0, 0], r, [Math.cos(a), 0, Math.sin(a)], [0, 1, 0], 28, 0.007); }
      // Land, more or less, and the towns on it, for the moment.
      const wave = (a: number, b: number) => Math.sin(a * 2.1 + 0.6) * Math.cos(b * 2.7 - 0.5) + 0.55 * Math.sin(a * 4.3 - b * 3.1) + 0.3 * Math.cos(a * 7.1 + b * 6.3);
      for (let i = -12; i <= 12; i++) { const b = i * 0.115, m = Math.round(Math.cos(b) * 54); for (let j = 0; j < m; j++) { const a = (j / m) * TAU; if (wave(a, b) < 0.28) continue; const town = (i * 31 + j * 17) % 29 === 0; k.glow(town ? RED : [0.4, 0.8, 1], town ? 11 : 0.8).at(0, 0, 0, () => k.box(0, -r * 0.05, r, r * 0.1, r * 0.1, town ? 0.02 : 0.012), a, -b); } }
      // The sight.
      k.glow(RED, 7); ring([0, 0, r * 1.12], r * 0.62, [1, 0, 0], [0, 1, 0], 44, 0.014); ring([0, 0, r * 1.12], r * 1.3, [1, 0, 0], [0, 1, 0], 64, 0.02); ring([0, 0, 0], r * 1.55, [1, 0, 0], [0, 0.26, 0.965], 64, 0.014);
      for (let i = 0; i < 4; i++) { const a = i * TAU / 4, c = Math.cos(a), s = Math.sin(a); k.rod([c * r * 0.3, s * r * 0.3, r * 1.12], [c * r * 1.5, s * r * 1.5, r * 1.12], 0.013, 4); }
    }, ry);
  }
  /** Where a target like that comes out of. */
  protected projector(x: number, z: number, r: number, h = 0.7) {
    const { k } = this;
    k.mat(BLACK, K.metal).at(x, 0, z, () => k.lathe([[r * 1.2, 0], [r * 1.2, 0.16], [r, 0.2], [r * 0.8, h * 0.8], [r, h], [r * 0.9, h + 0.06], [r * 0.7, h + 0.04], [0, h + 0.04]], 12, { flat: true }));
    k.glow(RED, 6).at(x, 0, z, () => k.lathe([[r * 1.21, 0.06], [r * 1.21, 0.1]], 24)); k.glow([0.6, 0.86, 1], 7).at(x, h + 0.062, z, () => k.lathe([[r * 0.86, 0], [r * 0.74, 0.004]], 32)); this.solid(x, z, r * 2.1, r * 2.1, h, 0, 0.6);
  }
  /** The sector and what is to be done about it, on a wall. */
  protected chart(x: number, y: number, z: number, ry: number, w: number, h: number) {
    const { k } = this, map = this.signs.art('sector', 480, 110, (g) => {
      g.fillStyle = '#050a10'; g.fillRect(0, 0, 480, 110); g.strokeStyle = '#1d3646'; g.lineWidth = 1; for (let i = 0; i <= 24; i++) { g.beginPath(); g.moveTo(i * 20, 0); g.lineTo(i * 20, 110); g.stroke(); } for (let i = 0; i <= 5; i++) { g.beginPath(); g.moveTo(0, 5 + i * 20); g.lineTo(480, 5 + i * 20); g.stroke(); }
      g.fillStyle = 'rgba(190, 14, 6, 0.42)'; g.beginPath(); g.moveTo(0, 0); [[210, 0], [190, 22], [236, 44], [204, 70], [250, 96], [232, 110], [0, 110]].forEach(([a, b]) => g.lineTo(a!, b!)); g.fill();
      for (let i = 0; i < 70; i++) { const a = (i * 97) % 480, b = 6 + ((i * 53) % 98); g.fillStyle = a < 220 ? '#ff5038' : '#bfe4ff'; g.beginPath(); g.arc(a, b, 1.4 + (i % 4) * 0.7, 0, 7); g.fill(); }
      g.strokeStyle = '#ff4028'; g.lineWidth = 2.5; for (const [a, b, c, d] of [[120, 60, 330, 30], [150, 80, 380, 78], [190, 40, 300, 58]] as const) { g.beginPath(); g.moveTo(a, b); g.lineTo(c, d); g.stroke(); g.beginPath(); g.arc(c, d, 9, 0, 7); g.stroke(); g.beginPath(); g.moveTo(c - 14, d); g.lineTo(c + 14, d); g.moveTo(c, d - 14); g.lineTo(c, d + 14); g.stroke(); }
    });
    k.at(x, y, z, () => { k.mat(BLACK, K.metal).box(0, -h / 2 - 0.1, 0, w + 0.24, h + 0.2, 0.12, 0.03); k.glow([1, 1, 1], 1.7, K.screen).quad([-w / 2, -h / 2, 0.07], [w / 2, -h / 2, 0.07], [w / 2, h / 2, 0.07], [-w / 2, h / 2, 0.07], map.uv); }, ry);
    this.lamp(x + Math.sin(ry) * 1.4, y, z + Math.cos(ry) * 1.4, [0.7, 0.8, 1], 5, 6);
  }
}

/** Bays along the avenue: how far apart, where the first pier stands, and the height of the gallery. */
const BAY = { m: 12, first: -126.5, n: 17, half: 5, h: 4.3, deep: 7.6, up: 6.2 } as const;
type Front = readonly [name: string, what: Trade | Case | 'shut', job?: string] | null;
const SHUT = (name: string): Front => [name, 'shut'], CASES: readonly string[] = ['rifles', 'boots', 'helmets', 'honours'];
/** What there is down either side, from the lobby. `null` is a way through to somewhere else. */
const WEST: readonly Front[] = [['Armoury', 'arms', 'armourer'], ['Rifles', 'rifles'], null, ['Boots', 'boots'], null, ['Honours', 'honours'], ['Quartermaster', 'stores', 'clerk'], ['Paymaster', 'desk', 'clerk'], ["Officers' Club", 'club', 'offduty'], SHUT('Magazine'), ['Records', 'desk', 'clerk'], SHUT('Stores'), ['Charts', 'charts', 'plot'], SHUT('Vault'), ['Gunnery', 'shells', 'gunlayer'], SHUT('Magazine')];
const EAST: readonly Front[] = [['Tailor', 'tailor', 'clerk'], ['Helmets', 'helmets'], null, ['Honours', 'honours'], ['Signals', 'signals', 'signals'], ['Infirmary', 'ward', 'surgeon'], null, ['Provost', 'desk', 'provost'], ['Armour', 'arms', 'armourer'], SHUT('Vault'), ['Dispatches', 'signals', 'signals'], SHUT('Stores'), ['Uniforms', 'tailor', 'clerk'], SHUT('Magazine'), ['Supply', 'stores', 'clerk'], SHUT('Stores')];

/** The way to everywhere, made wide enough that whoever walks down it has time to think about where they are going. */
export class Mile extends Grim {
  *build(): Generator<void, void> {
    const { k } = this, { w: W, z0, z1, h: H } = STREET;
    this.lobby();
    yield;
    const doors = (s: number): Gap[] => (s > 0 ? [[-154, 3.4, 3.2], [-206, 4, 3.4]] : [[-158, 4.4, 3.6], [-178, 4.4, 3.6]]), mid = (i: number) => BAY.first - (i + 0.5) * BAY.m;
    const gaps = (s: number): Gap[] => [...doors(s), ...(s > 0 ? EAST : WEST).flatMap((f, i): Gap[] => (!f || f[1] === 'shut' ? [] : CASES.includes(f[1]) ? [[mid(i), 8.8, 3.6, 0.8]] : [[mid(i), BAY.half * 2, BAY.h]]))];
    this.shell(-W, W, z0, z1, H, { wall: SLATE, floor: FLOOR, ceil: PLATE, amb: AMB, step: 1.8, skip: 's', e: gaps(1), w: gaps(-1) });
    // Two rows of lamps and nothing to look at between them but the far end.
    for (const s of [-1, 1]) {
      k.mat(BLACK, K.metal).box(s * 4.6, H - 0.4, (z0 + z1) / 2, 1.7, 0.4, z1 - z0, 0.05); k.glow(COLD, 12); for (let i = 0; i <= BAY.n; i++) { const a = i ? BAY.first - (i - 1) * BAY.m - 0.7 : z1, b = Math.max(z0, BAY.first - i * BAY.m + 0.7); if (a - b > 1) k.box(s * 4.6, H - 0.5, (a + b) / 2, 1.1, 0.12, a - b); }
      this.line(s * 3.3, z0 + 9, z1, 0.07, 4); this.line(s * 8.2, z0 + 5, z1, 0.05, 1.8, COLD); k.mat([0.1, 0.102, 0.114], K.tile).sheet([s * 9.6 - 1.4, 0.008, z1], [2.8, 0, 0], [0, 0, z0 - z1], 2);
      // The gallery, with a wall in front of it chest high and somebody behind that.
      k.mat(PLATE, K.hull, s).box(s * (W - 0.9), BAY.up - 0.5, (z0 + z1) / 2, 1.8, 0.5, z1 - z0, 0.06); k.mat(IRON, K.hull, s + 4); if (s > 0) k.sheet([W - 1.9, BAY.up - 0.6, z0], [0, 0, z1 - z0], [0, 1.6, 0], 2); else k.sheet([-W + 1.9, BAY.up - 0.6, z1], [0, 0, z0 - z1], [0, 1.6, 0], 2);
      k.mat(BLACK, K.metal).box(s * (W - 1.8), BAY.up + 1, (z0 + z1) / 2, 0.3, 0.12, z1 - z0, 0.03); this.red(s * (W - 1.94), BAY.up - 0.46, (z0 + z1) / 2, 0.06, 0.12, z1 - z0, 7); this.floor(Math.min(s * W, s * (W - 1.8)), Math.max(s * W, s * (W - 1.8)), z0, z1, 8, BAY.up);
      this.blocks.push({ x0: s > 0 ? W - 2 : -W, x1: s > 0 ? W : -W + 2, z0, z1, y0: BAY.up - 0.6, y1: BAY.up });
    }
    this.line(0, z0 + 9, z1, 0.045, 2.4, COLD);
    yield;
    for (let i = 0; i <= BAY.n; i++) { this.pier(BAY.first - i * BAY.m, i); if (i % 4 === 3) yield; }
    for (let i = 0; i < BAY.n; i++) for (const s of [-1, 1]) {
      const f = (s > 0 ? EAST : WEST)[i], z = mid(i);
      this.upper(s, z, i);
      if (f) { if (f[1] === 'shut') this.gate(s, z, f[0]); else if (CASES.includes(f[1])) this.showcase(s, z, f[0], f[1] as Case); else this.shop(s, z, f[0], f[1] as Trade, f[2]!); }
      yield;
    }
    for (const [s, z, w, h, name] of [[-1, -158, 4.4, 3.6, 'MESS HALL'], [-1, -178, 4.4, 3.6, 'MESS HALL'], [1, -154, 3.4, 3.2, 'WAR COLLEGE'], [1, -206, 4, 3.4, 'BARRACKS']] as const) this.portal(s, z, w, h, name);
    this.end();
    for (const x of [1.9, -1.9, 5.6, -5.6, 7.2, -7.2]) this.walk(x, z1 - 8, 0, -1, 186);
    yield* this.bake();
  }

  /** Out of the promenade, left for the avenue. */
  private lobby() {
    const { k } = this, { w: W, z1 } = STREET, H = 13;
    this.shell(-14, 100, z1, -108, H, { wall: SLATE, floor: FLOOR, ceil: PLATE, amb: AMB, step: 2, skip: 'e', s: [[86, 27.2, 12.8]], n: [[0, W * 2, 13]] });
    this.floor(72.8, 98.6, -112, -104, 12); this.floor(-W + 0.2, W - 0.2, z1 - 3, z1 + 3, 12);
    for (const z of [-108.4, -116, -123.6]) k.mat(PLATE, K.hull, z).box(99.5, 0, z, 1, 13, 0.8, 0.12);
    for (const [y, h] of [[0, 0.62], [4.7, 0.16], [8.9, 0.16], [12.4, 0.6]] as const) k.mat(PLATE, K.metal, y).box(99.5, y, -116, 0.5, h, 16, 0.05);
    this.blocks.push({ x0: 98.6, x1: 100, z0: -124, z1: -104, y0: 0, y1: 1.1 });
    k.mat(PLATE, K.hull).box(86, 11.6, -108, 28, 1.5, 1, 0.2); this.red(86, 11.5, -108.55, 27, 0.1, 0.06, 8);
    this.sign('PROMENADE', [86, 10.4, -108.7], Math.PI, 1.1, COLD, 8, 20); this.sign('HANGAR', [86, 9.2, -108.7], Math.PI, 0.6, COLD, 5);
    k.mat(PLATE, K.hull, 3).box(0, 12, z1, W * 2 + 1.5, 3, 1, 0.1); this.red(0, 11.9, z1 + 0.55, W * 2, 0.12, 0.06, 9); this.sign('MAIN STREET', [0, 12.45, z1 + 0.56], 0, 0.8, COLD, 9);
    for (let i = 0; i < 8; i++) {
      const x = -4 + i * 14;
      k.mat(BLACK, K.metal).box(x, 12.5, -116, 12.6, 0.4, 3.2, 0.08); for (const s of [-1, 1]) this.bar(x, 12.42, -116 + s * 0.9, 12, 0.6, 12); this.lamp(x, 11.4, -116, COLD, 54, 19); k.mat(PLATE, K.hull, i).box(x + 7, 11.7, -116, 0.9, 1.3, 16, 0.1);
      if (i) for (const e of [-1, 1]) { const q = -116 + e * 7.5, px = x + 7; if (px < 13 || (e > 0 && (px < 55 || px > 72))) continue; k.mat(PLATE, K.hull, i + e).box(px, 0, q, 1.4, 12, 1.1, 0.15); this.red(px, 1, q - e * 0.56, 0.1, 9.6, 0.05, 6); this.block(px, q, 1.4, 1.2, 12); }
    }
    k.glow(RED, 4).quad([-9, 0.013, -115.94], [72, 0.013, -115.94], [72, 0.013, -116.06], [-9, 0.013, -116.06]);
    this.lift('Main Street', 22, -108.1, Math.PI); Object.assign(this.lifts.at(-1)!, { p: [19.4, 0, -111.6], d: [-0.79, 0, -0.61] });
    (['Bridge', 'Garden', 'Engine room'] as const).forEach((s, i) => this.lift(null, 31 + i * 9, -108.1, Math.PI, ['BRIDGE', 'GALLERY', 'GREAT GUN'][i]!, s));
    // The end wall has somebody on it who has been watching the lifts for years.
    k.mat(PLATE, K.hull, 9).box(-12, 0, -116, 3.4, 1.7, 5, 0.12); this.red(-10.26, 1.5, -116, 0.05, 0.08, 5, 7); this.block(-12, -116, 3.4, 5, 1.7); statue(k, -12.2, 1.7, -116, 8.4, -Math.PI / 2); this.lamp(-6, 8.5, -116, COLD, 46, 13); for (const e of [-1, 1]) pennant(k, -13.8, 11.6, -116 + e * 5, 2.6, 6.6, Math.PI / 2);
    for (const x of [-7, 0, 7]) { pennant(k, x, 11.6, -108.15, 2.6, 6.6, Math.PI); this.lamp(x, 7.5, -112, COLD, 24, 9); }
    // The long wall opposite: the device, a statue, the device, until it has sunk in.
    for (const [i, x] of [24, 38, 52, 66, 80].entries()) {
      if (i % 2) { k.mat(PLATE, K.hull, i).box(x, 0, z1 + 1.7, 4, 1.5, 3, 0.12); this.red(x, 1.3, z1 + 3.22, 4, 0.08, 0.05, 7); this.block(x, z1 + 1.6, 4, 3.2, 1.5); statue(k, x, 1.5, z1 + 1.7, 8.2, Math.PI); this.lamp(x, 8.5, z1 + 6.5, COLD, 46, 12); for (const s of [-1, 1]) pennant(k, x + s * 4.6, 10.6, z1 + 0.12, 2, 6.4, 0); }
      else { k.at(x, 6.2, z1 + 0.06, () => { k.mat(BLACK, K.hull).box(0, -4.2, 0.0, 9, 8.4, 0.2, 0.05); k.at(0, 0, 0.1, () => device(k, 2.8, 1.2)); }); this.lamp(x, 6, z1 + 4, RED, 16, 9); this.guards(x, z1 + 1.1, 0, 1, 3.6); }
    }
    this.walk(4, -116.8, 1, 0, 84); this.walk(6, -114.4, 1, 0, 80); this.walk(92, -120, -1, 0, 76); this.walk(86, -112, 0, -1);
    this.guards(0, z1 + 1.4, 0, 1, W + 1.4);
  }

  /** One pair of buttresses and the rib they hold up. */
  private pier(z: number, i: number) {
    const { k } = this, { w: W, h: H } = STREET;
    k.mat(PLATE, K.hull, i).box(0, H - 1.5, z, W * 2, 1.5, 1.3, 0.12); this.red(0, H - 1.54, z, 6.4, 0.06, 0.14, 7);
    this.lamp(0, H - 1.8, z - 6, COLD, 60, 20); this.lamp(0, H - 1.8, z, COLD, 16, 12);
    for (const s of [-1, 1]) {
      const x = s * (W - 1.15);
      k.mat(PLATE, K.hull, i + s).box(x, 0, z, 2.5, BAY.up + 0.3, 1.5, 0.16); k.mat(IRON, K.hull, i).box(x, 0, z, 2.7, 0.5, 1.7, 0.1); k.mat(PLATE, K.hull, i).box(s * (W - 0.8), BAY.up, z, 1.7, H - BAY.up, 1.2, 0.12);
      k.mat(PLATE, K.hull, i + 2).toward([s * (W - 1), 11, z], [s * (W - 5), H - 0.8, z], (l) => k.box(0, 0, 0, 1.1, l, 1, 0.12));
      this.red(s * (W - 2.42), 0.9, z, 0.05, 4.4, 0.12, 8); this.red(s * (W - 1.68), BAY.up + 1.6, z, 0.05, 4.2, 0.1, 5);
      this.block(x, z, 2.5, 1.5, BAY.up);
      if (i % 2) for (const r of [0, Math.PI]) pennant(k, s * 7.1, H - 1.6, z + (r ? -0.66 : 0.66), 1.9, 4.2, r);
    }
  }
  /** Over the gallery: slits, some of them lit, and every so often a guard. */
  private upper(s: number, z: number, i: number) {
    const { k } = this, { w: W } = STREET, x = s * (W - 0.03);
    k.mat(PLATE, K.hull, i).box(x, BAY.up + 6, z, 0.4, 0.5, 10.6, 0.08);
    for (let q = 0; q < 6; q++) { const u = -4.25 + q * 1.7, on = (i * 5 + q * 3 + (s > 0 ? 2 : 0)) % 7; k.mat(BLACK, K.metal).box(x, BAY.up + 1.4, z + u, 0.16, 4.2, 0.95, 0.03); if (on < 5) k.glow(on < 2 ? RED : COLD, on < 2 ? 1.6 : 2.4).box(x, BAY.up + 1.6, z + u, 0.2, 3.8, 0.5); }
    this.lamp(s * (W - 1.4), BAY.up + 4, z, COLD, 9, 7); this.bar(s * (W - 1), BAY.up - 0.56, z, 0.4, 10, 8); this.lamp(s * (W - 2.1), BAY.up - 1.1, z, COLD, 17, 9);
    if (i % 3 === 1) this.post('guard', s * (W - 1.1), z, -s, 0, false, BAY.up);
  }
  /** Round a way through: a deep black frame, the name over it, and two who have been told to stay there. */
  private portal(s: number, z: number, w: number, h: number, name: string) {
    const { k } = this, { w: W } = STREET, x = s * (W - 0.25);
    for (const q of [-1, 1]) { k.mat(BLACK, K.hull, z).box(x, 0, z + q * (w / 2 + 0.42), 0.8, h + 0.3, 0.5, 0.06); this.red(s * (W - 0.67), 0.1, z + q * (w / 2 + 0.2), 0.04, h, 0.07, 9); }
    k.mat(BLACK, K.hull, z).box(x, h + 0.2, z, 0.8, 1.35, w + 1.3, 0.06); this.red(s * (W - 0.67), h + 0.16, z, 0.04, 0.07, w + 0.5, 9);
    this.sign(name, [s * (W - 0.67), h + 0.95, z], -s * Math.PI / 2, 0.62, COLD, 9, w + 0.9); this.guards(s * (W - 1.9), z, -s, 0, w / 2 + 0.1); this.lamp(s * (W - 2), h - 0.3, z, COLD, 14, 8);
  }
  private header(s: number, z: number, name: string, l: number) {
    const { k } = this, { w: W } = STREET;
    k.mat(BLACK, K.hull, z).box(s * (W - 0.1), BAY.h - 0.1, z, 0.7, 1.25, l, 0.08); this.red(s * (W - 0.46), BAY.h - 0.06, z, 0.04, 0.06, l - 0.3, 7); this.sign(name, [s * (W - 0.46), BAY.h + 0.55, z], -s * Math.PI / 2, 0.66, COLD, 8, l - 1);
  }
  /** Doors as thick as a person is tall. */
  private gate(s: number, z: number, name: string) {
    const { k } = this, { w: W } = STREET, x = s * (W - 0.1);
    this.header(s, z, name, 10.3);
    for (const q of [-1, 1]) {
      k.mat(IRON, K.hull, z + q).box(x, 0, z + q * 1.9, 0.5, BAY.h - 0.1, 3.7, 0.08); for (const y of [0.5, 1.9, 3.2]) k.mat(PLATE, K.metal, y).box(s * (W - 0.4), y, z + q * 1.95, 0.2, 0.45, 3.2, 0.06);
      k.mat(PLATE, K.hull, q).box(s * (W - 0.25), 0, z + q * 4.45, 0.9, BAY.h - 0.1, 1.4, 0.1); this.red(s * (W - 0.72), 0.4, z + q * 4.45, 0.04, 3.2, 0.1, 6);
    }
    this.red(s * (W - 0.36), 0.1, z, 0.04, BAY.h - 0.3, 0.08, 11); this.block(x, z, 1, 10, 4.2); this.guards(s * (W - 1.5), z, -s, 0, 3);
    this.lamp(s * (W - 1.6), 2, z, RED, 7, 5);
  }
  /** One window in a wall, and what is in it. */
  private showcase(s: number, z: number, name: string, what: Case) {
    const { k } = this, { w: W } = STREET, X = (v: number) => s * (W + v), out = (-s * Math.PI) / 2;
    this.header(s, z, name, 10.3);
    this.shell(Math.min(X(0), X(0.95)), Math.max(X(0), X(0.95)), z - 4.4, z + 4.4, 3.6, { wall: [0.11, 0.11, 0.125], floor: BLACK, ceil: PLATE, amb: [3.4, 3.5, 3.9], step: 1, skip: s > 0 ? 'w' : 'e' });
    k.mat(BLACK, K.metal).box(X(0.35), 0, z, 1.1, 0.82, 9, 0.04); this.red(X(-0.22), 0.7, z, 0.03, 0.06, 8.8, 7);
    for (const u of [-4.45, -1.5, 1.5, 4.45]) k.mat(BLACK, K.metal).box(X(-0.05), 0.8, z + u, 0.14, 2.85, 0.1); this.bar(X(0.25), 3.5, z, 0.2, 8.6, 14);
    for (const u of [-3, 0, 3]) this.lamp(X(0.15), 3.2, z + u, COLD, 16, 5);
    this.block(X(0.1), z, 0.7, 9.2, 4);
    if (what === 'rifles') for (let i = 0; i < 5; i++) for (let q = 0; q < 6; q++) this.rifle(X(0.8), 1.15 + q * 0.4, z - 3.5 + i * 1.72, out);
    else if (what === 'honours') for (let i = 0; i < 7; i++) for (let q = 0; q < 2; q++) k.at(X(0.7), 1.2 + q * 1.25, z - 3.75 + i * 1.25, () => {
      k.mat([0.14, 0.008, 0.01], K.leaf, i).box(0, 0, 0, 0.92, 0.92, 0.08, 0.02); k.at(0, 0.62, 0.02, () => device(k, 0.15, 3)); k.mat(IRON, K.metal); for (let n = 0; n < 6; n++) { const a = (n / 6) * TAU; k.at(Math.sin(a) * 0.22, 0.62 + Math.cos(a) * 0.22, 0.06, () => k.box(0, -0.05, 0, 0.05, 0.1, 0.02, 0.005), 0, 0, -a); } k.mat(PALE, K.metal).box(0, 0.12, 0.05, 0.4, 0.06, 0.02);
    }, out);
    else for (let i = 0; i < 6; i++) for (let q = 0; q < (what === 'boots' ? 3 : 2); q++) {
      const y = 0.95 + q * (what === 'boots' ? 0.82 : 1.2), u = z - 3.6 + i * 1.44; k.mat(IRON, K.metal).box(X(0.55), y - 0.06, u, 0.6, 0.05, 1.3, 0.01); this.red(X(0.26), y - 0.05, u, 0.02, 0.03, 1.2, 4);
      if (what === 'boots') for (const n of [-0.33, 0.33]) statue(k, X(0.5), y, u + n, 1.9, s > 0 ? Math.PI / 2 : -Math.PI / 2, { list: BOOTS, armour: i % 2 ? BLACK : PLATE });
      else { k.mat(BLACK, K.metal).at(X(0.5), y, u, () => k.lathe([[0.13, 0], [0.07, 0.05], [0.07, 0.22], [0, 0.22]], 10)); statue(k, X(0.5), y + 0.2 - 1.56 * 1.35, u, 1.9 * 1.35, s > 0 ? Math.PI / 2 : -Math.PI / 2, { list: HELMET, armour: ([PLATE, [0.2, 0.012, 0.012], IRON] as Rgb[])[(i + q) % 3], eyes: 6 }); }
    }
  }
  /** Something with a door in it and a person behind a counter. */
  private shop(s: number, z: number, name: string, what: Trade, job: string) {
    const { k, rng } = this, { w: W } = STREET, B = BAY, X = (v: number) => s * (W + v), D = B.deep, out = (-s * Math.PI) / 2, look = s > 0 ? Math.PI / 2 : -Math.PI / 2;
    this.header(s, z, name, 10.3);
    this.shell(Math.min(X(0), X(D)), Math.max(X(0), X(D)), z - B.half, z + B.half, B.h, { wall: [0.15, 0.155, 0.175], low: [0.075, 0.077, 0.088], floor: what === 'club' ? [0.13, 0.012, 0.013] : [0.08, 0.082, 0.092], kind: what === 'club' ? K.leaf : K.tile, ceil: PLATE, amb: [2.7, 2.8, 3.2], step: 1.4, skip: s > 0 ? 'w' : 'e' });
    this.floor(Math.min(X(-1.5), X(1.5)), Math.max(X(-1.5), X(1.5)), z + 1.85, z + 4.45, 4);
    // The front: a sill, bars where the glass is, and a doorway at one end.
    k.mat(BLACK, K.metal, z).box(X(0), 0, z - 1.45, 0.5, 0.7, 7.1, 0.05); this.red(X(-0.27), 0.58, z - 1.45, 0.03, 0.06, 6.8, 7); k.mat(BLACK, K.metal, z).box(X(0), 0, z + 4.75, 0.5, B.h, 0.5, 0.05);
    for (let i = 0; i < 5; i++) k.mat(BLACK, K.metal).box(X(0), 0.7, z - 4.95 + i * 1.75, 0.16, B.h - 0.7, i % 4 ? 0.09 : 0.24); k.box(X(0), 3.2, z - 1.45, 0.12, 0.08, 7);
    this.red(X(-0.27), 0.1, z + 2.2, 0.04, 3.5, 0.07, 8); this.red(X(-0.27), 0.1, z + 4.45, 0.04, 3.5, 0.07, 8); this.red(X(-0.27), 3.6, z + 3.32, 0.04, 0.07, 2.3, 8); k.mat(BLACK, K.metal).box(X(0), 3.68, z + 3.32, 0.4, 0.55, 2.4);
    this.block(X(0), z - 1.45, 0.6, 7.2, 4.2); this.block(X(0), z + 4.75, 0.6, 0.6, 4.2);
    for (const v of [1.7, 5]) { this.bar(X(v), B.h - 0.1, z, 0.35, 8.4, 11); for (const u of [-2.6, 2.6]) this.lamp(X(v), B.h - 0.5, z + u, COLD, 21, 9); }
    // Something in the window.
    if (what === 'arms' || what === 'tailor') this.solid(X(1.1), z - 1.5, 0.8, 6.2, 2, 0, 0.3);
    if (what === 'arms' || what === 'tailor') for (let i = 0; i < 4; i++) this.stand(X(1.1), z - 4.05 + i * 1.72, look, what === 'arms' ? 'armour' : 'dress', what === 'arms' ? ([PLATE, [0.2, 0.012, 0.012], PLATE, IRON] as Rgb[])[i]! : ([BLACK, [0.17, 0.008, 0.01], [0.09, 0.095, 0.12], PALE] as Rgb[])[i]!);
   
    if (what === 'arms') {
      this.counter(X(4.3), z - 1.2, s, 5.6); this.post(job, X(5.3), z - 1.2, -s, 0); this.rifle(X(4.3), 1.12, z - 2.4, 0.3 + out, 0); this.walk(X(3.2), z - 0.2, s, 0);
      k.mat(BLACK, K.metal).box(X(D - 0.1), 0.3, z, 0.12, 3.3, 9.4); for (let i = 0; i < 5; i++) for (let q = 0; q < 6; q++) this.rifle(X(D - 0.3), 0.85 + q * 0.5, z - 3.7 + i * 1.85, out); this.red(X(D - 0.2), 3.55, z, 0.04, 0.06, 9.2, 6);
      for (let i = 0; i < 3; i++) this.crate(X(6.6 - i * 0.05), 0, z + 2.8 + i * 0.75, 0.8, 0.6 + (i % 2) * 0.3, 0.65, i + 1); this.block(X(6.6), z + 3.5, 0.9, 2.3, 0.9);
    } else if (what === 'tailor') {
      this.counter(X(4.3), z - 1.2, s, 5.2); this.post(job, X(5.3), z - 1.2, -s, 0); this.walk(X(3.2), z - 0.4, s, 0);
      for (const y of [1.75, 3.3]) { k.mat(IRON, K.metal).rod([X(D - 0.45), y, z - 4.6], [X(D - 0.45), y, z + 4.6], 0.025, 6); for (let i = 0; i < 34; i++) { const c = ([BLACK, [0.16, 0.008, 0.01], [0.08, 0.084, 0.105], BLACK, PALE] as Rgb[])[Math.floor(i / 7)]!; k.mat(c, K.leaf, i).box(X(D - 0.45), y - 1.25, z - 4.45 + i * 0.27, 0.46, 1.2, 0.15, 0.05); } }
      for (let i = 0; i < 4; i++) { k.mat(([BLACK, CLOTH, PALE] as Rgb[])[i % 3]!, K.leaf, i).box(X(4.3), 1.06, z - 3.2 + i * 0.7, 0.5, 0.1 + (i % 2) * 0.08, 0.42, 0.03); }
    } else if (what === 'desk') {
      this.files(X(D - 0.35), z, s, 9.2, 3);
      for (const u of [-3, 0.2]) { k.mat(BLACK, K.metal).box(X(3), 0, z + u, 0.9, 0.7, 2.3, 0.04); k.mat(IRON, K.metal).box(X(3), 0.7, z + u, 1.1, 0.05, 2.5, 0.02); this.red(X(2.52), 0.56, z + u, 0.03, 0.05, 2.1, 5); this.solid(X(3), z + u, 1.1, 2.5, 0.8, 0, 0.4); this.seat(X(4), z + u, -s); this.post(u < 0 ? job : 'clerk', X(4), z + u, -s, 0, true); k.mat(BLACK, K.metal).box(X(2.85), 0.75, z + u - 0.7, 0.05, 0.42, 0.62, 0.02); k.glow(COLD, 2.4).box(X(2.9), 0.8, z + u - 0.7, 0.02, 0.32, 0.54); for (let i = 0; i < 3; i++) k.mat(PALE, K.metal, i).box(X(3.1), 0.75 + i * 0.05, z + u + 0.75, 0.3, 0.045, 0.22 + (i % 2) * 0.02); }
    } else if (what === 'ward') {
      for (let i = 0; i < 4; i++) { const u = z - 3.9 + i * 2.1; k.mat(IRON, K.metal).box(X(5.9), 0.1, u, 1.8, 0.45, 0.7, 0.04); k.mat(PALE, K.leaf, i).box(X(5.9), 0.55, u, 2.1, 0.18, 0.95, 0.06); k.mat([0.16, 0.012, 0.012], K.leaf).box(X(5.5), 0.7, u, 1.2, 0.05, 1, 0.02); k.mat(PALE, K.leaf).box(X(6.7), 0.72, u, 0.36, 0.12, 0.7, 0.05); k.mat(BLACK, K.metal).box(X(7.4), 1.3, u, 0.12, 0.9, 1.3, 0.03); k.glow(COLD, 3).box(X(7.33), 1.4, u, 0.02, 0.7, 1.1); this.red(X(7.32), 1.5, u - 0.2, 0.02, 0.05, 0.6, 6); this.solid(X(5.9), u, 2.1, 0.95, 0.8, 0, 0.3); }
      this.post(job, X(3.9), z - 2.8, s, 0); this.post(job, X(3.6), z + 1.4, s, 0); k.mat(IRON, K.metal).box(X(2), 0, z - 3, 0.6, 0.9, 1.4, 0.04); this.solid(X(2), z - 3, 0.6, 1.4, 0.95); for (let i = 0; i < 6; i++) k.mat(PALE, K.metal).box(X(2), 0.9, z - 3.5 + i * 0.2, 0.3, 0.02, 0.05); k.glow(COLD, 10).at(X(3), 3.4, z - 0.6, () => k.lathe([[0, 0], [0.5, 0.02]], 20)); k.mat(IRON, K.metal).at(X(3), 3.4, z - 0.6, () => k.lathe([[0.5, 0], [0.52, 0.12], [0.1, 0.3], [0.05, 0.9]], 20));
    } else if (what === 'signals') {
      this.chart(X(D - 0.1), 2.65, z, out, 9, 2.1);
      for (const u of [-3, 0.6]) { this.console(X(5.6), 0, z + u, out, 3, u < 0 ? RED : COLD, true, false); this.post(job, X(4.65), z + u, s, 0, true); }
      for (const u of [-3.2, -1.2, 0.8]) { k.mat(BLACK, K.metal, u).box(X(1.1), 0, z + u, 0.8, 1.9, 1.5, 0.05); for (let q = 0; q < 6; q++) for (let n = 0; n < 5; n++) if (rng.chance(0.6)) k.glow(rng.chance(0.4) ? RED : COLD, 5).box(X(0.68), 0.35 + q * 0.25, z + u - 0.55 + n * 0.27, 0.02, 0.05, 0.12); this.solid(X(1.1), z + u, 0.8, 1.5, 1.9, 0, 0.3); }
    } else if (what === 'stores') {
      this.counter(X(3.6), z - 1.4, s, 5.6); this.post(job, X(4.6), z - 1.4, -s, 0); this.walk(X(2.5), z - 0.6, s, 0);
      for (const v of [D - 0.6]) { k.mat(IRON, K.metal); for (const y of [0.15, 1.35, 2.55]) k.box(X(v), y, z, 1, 0.06, 9.4); for (let i = 0; i <= 5; i++) k.box(X(v), 0, z - 4.7 + i * 1.88, 1, 3.5, 0.08); for (let i = 0; i < 10; i++) for (let q = 0; q < 3; q++) this.crate(X(v), 0.21 + q * 1.2, z - 4.25 + i * 0.94, 0.8, rng.range(0.5, 1), 0.78, i * 3 + q); this.block(X(v), z, 1, 9.4, 3.5); }
      for (let i = 0; i < 3; i++) for (let q = 0; q < 2 - (i % 2); q++) this.crate(X(1.3), q * 0.95, z - 4 + i * 1.6, 1.2, 0.92, 1.3, i + q * 2); this.solid(X(1.3), z - 2.4, 1.2, 4.6, 1.8, 0, 0.3);
    } else if (what === 'club') {
      k.mat(BLACK, K.metal).box(X(D - 0.25), 0, z - 0.6, 0.4, 3.4, 7.4, 0.04); for (let q = 0; q < 4; q++) { k.glow(RED, 0.8).box(X(D - 0.46), 1.12 + q * 0.6, z - 0.6, 0.02, 0.5, 7); k.mat(IRON, K.metal).box(X(D - 0.6), 1.05 + q * 0.6, z - 0.6, 0.3, 0.05, 7.1); for (let i = 0; i < 20; i++) k.mat(([BLACK, [0.2, 0.02, 0.015], IRON] as Rgb[])[(i + q) % 3]!, K.metal, i).at(X(D - 0.6), 1.1 + q * 0.6, z - 3.9 + i * 0.34, () => k.lathe([[0.06, 0], [0.06, 0.24], [0.02, 0.32], [0.02, 0.4], [0, 0.4]], 7)); }
      this.counter(X(5.5), z - 0.6, s, 6.4); this.post('cook', X(6.35), z - 0.6, -s, 0); this.lamp(X(6), 2.4, z - 0.6, RED, 9, 5);
      for (const u of [-3.1, 0.2]) { k.mat(BLACK, K.metal).at(X(2.6), 0, z + u, () => k.lathe([[0.4, 0], [0.38, 0.05], [0.07, 0.08], [0.07, 0.68], [0.62, 0.7], [0.62, 0.76], [0, 0.76]], 20)); this.red(X(2.6), 0.76, z + u, 0.16, 0.02, 0.16, 5); this.solid(X(2.6), z + u, 1.2, 1.2, 0.8, 0, 0.5); for (const q of [-1, 1]) { this.seat(X(2.6), z + u + q * 1.15, 0, -q, CLOTH); this.post(job, X(2.6), z + u + q * 1.15, 0, -q, true); } }
    } else if (what === 'charts') {
      this.chart(X(D - 0.1), 2.65, z, out, 9, 2.1); k.mat(BLACK, K.metal).box(X(3.9), 0, z - 1, 2.6, 0.92, 5, 0.1); k.glow([0.3, 0.6, 0.85], 1).box(X(3.9), 0.92, z - 1, 2.3, 0.03, 4.7); this.red(X(3.9), 0.7, z - 1, 2.66, 0.06, 5.06, 5); this.solid(X(3.9), z - 1, 2.6, 5, 1, 0, 0.5);
      for (let i = 0; i < 26; i++) k.glow(i % 4 ? [0.6, 0.86, 1] : RED, i % 4 ? 3 : 8).at(X(2.95 + ((i * 7) % 19) * 0.1), 0.98, z - 3.1 + ((i * 5) % 26) * 0.165, () => k.lathe([[0.05 + (i % 3) * 0.02, 0], [0, 0.12]], 6)); this.lamp(X(3.9), 1.8, z - 1, [0.6, 0.8, 1], 8, 5);
      this.post(job, X(5.8), z - 1.8, -s, 0); this.post(job, X(5.8), z + 0.4, -s, 0); this.post('legions', X(2), z - 0.9, s, 0);
    } else {
      for (let i = 0; i < 7; i++) for (let q = 0; q < 2; q++) { const r = i % 3 === 1 ? 0.34 : 0.28, h = i % 3 === 1 ? 2.5 : 1.9; k.mat(i % 2 ? PLATE : IRON, K.metal, i).at(X(5.9 + q * 0.95), 0.1, z - 4.3 + i * 1.08, () => { k.lathe([[r, 0], [r, h * 0.62], [r * 0.86, h * 0.78], [r * 0.4, h * 0.95], [0, h]], 16); k.mat([0.3, 0.015, 0.012], K.metal).lathe([[r + 0.01, h * 0.5], [r + 0.01, h * 0.57]], 16); }); } this.block(X(6.4), z - 1, 1.9, 7.4, 2.4);
      this.counter(X(3.9), z - 1.4, s, 5.4); this.post(job, X(4.75), z - 1.4, -s, 0); for (let i = 0; i < 3; i++) this.crate(X(1.4), 0, z - 4 + i * 1.7, 1, 0.7, 1.4, i); this.solid(X(1.4), z - 2.3, 1, 5, 0.75, 0, 0.3); this.walk(X(2.6), z - 0.4, s, 0);
    }
  }
  /** A square chair for sitting up straight in, looking along (dx, dz). */
  protected seat(x: number, z: number, dx: number, dz = 0, col: Rgb = BLACK, y = 0) { const { k } = this; k.at(x, y, z, () => { k.mat(BLACK, K.metal).box(0, 0, 0.04, 0.5, 0.42, 0.46, 0.04); k.mat(col, K.leaf).box(0, 0.42, 0, 0.52, 0.08, 0.52, 0.03); k.box(0, 0.5, 0.27, 0.52, 0.72, 0.09, 0.03); }, Math.atan2(-dx, -dz)); }

  /** What all of it has been leading up to. */
  private end() {
    const { k } = this, { z0 } = STREET, z = z0 + 5.2;
    k.mat(PLATE, K.hull, 2).box(0, 0, z, 6, 1.4, 6, 0.2); k.mat(BLACK, K.hull, 5).box(0, 1.4, z, 5, 0.8, 5, 0.12); this.red(0, 1.2, z + 3.02, 6, 0.1, 0.05, 9); this.red(0, 2.02, z + 2.52, 5, 0.08, 0.05, 9); this.red(-3.02, 1.2, z, 0.05, 0.1, 6, 9); this.red(3.02, 1.2, z, 0.05, 0.1, 6, 9); this.solid(0, z, 6, 6, 2.2, 0, 0.8);
    statue(k, 0, 2.2, z, 11.2, Math.PI);
    k.mat(BLACK, K.hull, 7).box(0, 3.9, z0 + 0.05, 21, 10.4, 0.3, 0.05);
    k.at(0, 9, z0 + 0.3, () => { for (const [a, b, p] of [[5.6, 5.1, 9], [4.5, 4.42, 5], [4.1, 0, 0.55]] as const) k.glow(RED, p).lathe([[a, 0], [b, 0]], 72); for (let i = 0; i < 40; i++) { const t = (i / 40) * TAU; k.at(Math.sin(t) * 6.1, 0.01, Math.cos(t) * 6.1, () => k.glow(COLD, 3).box(0, 0, 0, 0.07, 0.02, i % 5 ? 0.35 : 0.8), t); } }, 0, Math.PI / 2);
    for (const s of [-1, 1]) { this.lift(s > 0 ? null : 'Street end', s * 5.6, z0 + 0.1, 0, s > 0 ? 'GALLERY' : 'LIFT', s > 0 ? 'Garden' : undefined); pennant(k, s * 8.7, 13.4, z0 + 0.24, 2.4, 7, 0); this.lamp(s * 5.5, 12.4, z + 8, COLD, 110, 20); this.lamp(s * 7, 4, z + 4, COLD, 22, 11); }
    this.lamp(0, 9, z0 + 2, RED, 40, 13); this.guards(0, z + 3.9, 0, 1, 2.2); this.guards(0, z + 3.9, 0, 1, 4.4);
    for (const s of [-1, 1]) for (const q of [-318.9, -321.6, -324.3, -327]) pennant(k, s * 10.94, 5.4, q, 1.8, 3.7, -s * Math.PI / 2);
    this.walk(-7.6, z0 + 14, 1, 0, 15);
  }
}

/** Everybody eats the same thing at the same time, in rows. */
export class Refectory extends Grim {
  *build(): Generator<void, void> {
    const { k } = this, X0 = -52, X1 = -12, Z0 = -190, Z1 = -146, H = 7.2, zc = -168;
    for (const z of [-158, -178]) this.way('x', z, X1, -11, 4.4, 3.6, PLATE, AMB);
    this.shell(X0, X1, Z0, Z1, H, { wall: SLATE, low: PLATE, floor: FLOOR, ceil: PLATE, amb: AMB, e: [[-158, 4.4, 3.6], [-178, 4.4, 3.6]] });
    for (let i = 0; i < 6; i++) { const x = -47 + i * 6.8; k.mat(PLATE, K.hull, i).box(x, H - 0.8, zc, 0.9, 0.8, Z1 - Z0, 0.1); for (const s of [-1, 1]) { const z = s < 0 ? Z0 + 0.5 : Z1 - 0.5; k.mat(PLATE, K.hull, i + s).box(x, 0, z, 1.1, H, 1, 0.12); this.red(x, 0.8, z - s * 0.52, 0.09, 5, 0.04, 6); this.block(x, z, 1.1, 1, H); } }
    for (const z of [-158, -178]) { k.glow(RED, 3.4); for (const q of [-1.7, 1.7]) k.quad([-44, 0.013, z + q + 0.05], [-13, 0.013, z + q + 0.05], [-13, 0.013, z + q - 0.05], [-44, 0.013, z + q - 0.05]); this.bar(-29, H - 0.9, z, 30, 0.5, 11); for (let i = 0; i < 4; i++) this.lamp(-41 + i * 8, H - 1.2, z, COLD, 34, 13); this.walk(-42, z + 0.7, 1, 0, 25); this.guards(-13.4, z, -1, 0, 2.9); }
    yield;
    // Long black tables, two to a rank.
    let n = 0;
    for (const z of [-186.3, -182.3, -173.8, -170, -166, -162.2, -153.7, -149.7]) {
      this.bar(-30.8, 3.5, z, 22.6, 0.14, 13); k.mat(BLACK, K.metal).box(-30.8, 3.58, z, 23, 0.12, 0.34, 0.03); for (const x of [-41, -34, -27.6, -20.6]) k.rod([x, 3.7, z], [x, H - 0.4, z], 0.025, 4);
      for (const x of [-36.6, -25]) {
        const l = 10.2; k.mat(BLACK, K.metal, z).box(x, 0.7, z, l, 0.08, 1.15, 0.03); k.mat(IRON, K.metal).box(x, 0.66, z, l - 0.3, 0.04, 0.9); for (const q of [-4, 0, 4]) k.mat(PLATE, K.metal).box(x + q, 0, z, 0.3, 0.66, 0.8, 0.05); this.red(x, 0.66, z + 0.585, l - 0.2, 0.03, 0.012, 4); this.red(x, 0.66, z - 0.585, l - 0.2, 0.03, 0.012, 4); this.solid(x, z, l, 1.15, 0.8, 0, 0.4);
        for (const s of [-1, 1]) {
          k.mat(BLACK, K.metal).box(x, 0.42, z + s * 1.06, l, 0.08, 0.42, 0.02); for (const q of [-4.2, 0, 4.2]) k.box(x + q, 0, z + s * 1.06, 0.12, 0.42, 0.34); this.solid(x, z + s * 1.06, l, 0.42, 0.5, 0, 0.2);
          for (let i = 0; i < 10; i++) { const px = x - 4.6 + i * 1.02; k.mat(IRON, K.metal, i).box(px, 0.78, z + s * 0.33, 0.44, 0.018, 0.32, 0.006); k.mat(PALE, K.metal).at(px - 0.08, 0.798, z + s * 0.33, () => k.lathe([[0.05, 0], [0.09, 0.05], [0.075, 0.045], [0, 0.03]], 8)); k.mat(BLACK, K.metal).box(px + 0.13, 0.798, z + s * 0.3, 0.07, 0.1, 0.07, 0.01); if ((n = (n * 5 + 3 + i) % 17) < 2) this.post(n ? 'offduty' : 'cadet', px, z + s * 1.06, 0, -s, true); }
        }
        this.lamp(x - 2.6, 3.3, z, COLD, 13, 7); this.lamp(x + 2.6, 3.3, z, COLD, 13, 7);
      }
      yield;
    }
    // The high table. Those at it can see everybody, which is what it is for.
    for (const [i, x] of [-45.4, -45.8].entries()) { k.mat(i ? FLOOR : PLATE, K.tile, i).box((X0 + x) / 2, i * 0.3, zc, x - X0, 0.3, 26 - i * 0.8, 0.02); this.red(x + 0.01, i * 0.3 + 0.22, zc, 0.03, 0.07, 25.8 - i * 0.8, 7); this.blocks.push({ x0: X0, x1: x, z0: zc - 13 + i * 0.4, z1: zc + 13 - i * 0.4, y0: 0, y1: 0.3 * (i + 1) }); }
    k.mat(BLACK, K.hull, 3).box(-47.4, 0.6, zc, 1.3, 0.68, 17, 0.06); k.mat(IRON, K.metal).box(-47.4, 1.28, zc, 1.5, 0.07, 17.3, 0.02); this.red(-46.74, 1.1, zc, 0.03, 0.07, 16.6, 9); this.block(-47.4, zc, 1.5, 17.3, 0.8, 0.6);
    for (const [i, job] of ['surgeon', 'gunnery', 'provost', 'legions', 'instructor', 'flight', 'plot'].entries()) {
      const z = zc + (i - 3) * 2.4, big = i === 3; k.at(-48.6, 0.6, z, () => { k.mat(BLACK, K.metal).box(0, 0, 0.02, 0.62, 0.42, 0.56, 0.04); k.mat(CLOTH, K.leaf).box(0, 0.42, 0, 0.6, 0.08, 0.54, 0.02); k.mat(BLACK, K.metal).box(0, 0.4, 0.34, big ? 0.9 : 0.66, big ? 2 : 1.3, 0.12, 0.04); this.red(0, 0.7, 0.27, 0.05, big ? 1.4 : 0.8, 0.02, 8); }, -Math.PI / 2);
      this.post(job, -48.6, z, 1, 0, true, 0.6); k.mat(PALE, K.metal).at(-47.5, 1.35, z, () => k.lathe([[0.1, 0], [0.16, 0.02], [0, 0.012]], 14)); k.mat(IRON, K.metal).at(-47.3, 1.35, z + 0.34, () => k.lathe([[0.05, 0], [0.012, 0.02], [0.012, 0.1], [0.05, 0.14], [0.045, 0.22], [0, 0.16]], 9));
    }
    for (const s of [-1, 1]) { this.lamp(-44.5, 6, zc + s * 5, COLD, 60, 13); this.post('guard', -46.4, zc + s * 11.4, 1, 0, false, 0.6); for (const q of [8.4, 13.4]) pennant(k, X0 + 0.1, 6.7, zc + s * q, 1.9, 4.4, Math.PI / 2); }
    k.at(X0 + 0.1, 4.2, zc, () => { k.mat(BLACK, K.hull).box(0, -2.7, -0.02, 11, 5.5, 0.12, 0.04); k.at(0, 0, 0.06, () => device(k, 2, 2)); }, Math.PI / 2); this.lamp(X0 + 3, 4.4, zc, RED, 16, 8);
    // Between the doors: what there is, and those who decide how much of it.
    k.mat(PLATE, K.hull, 4).box(-14.6, 0, zc, 1.2, 1, 13, 0.06); k.mat(IRON, K.metal).box(-14.6, 1, zc, 1.4, 0.06, 13.2, 0.02); this.red(-15.24, 0.84, zc, 0.03, 0.06, 12.8, 7); this.solid(-14.6, zc, 1.4, 13.2, 1.06);
    for (let i = 0; i < 7; i++) { const z = zc - 5.4 + i * 1.8; k.mat(IRON, K.metal, i).box(-14.55, 1.06, z, 0.9, 0.1, 1.4, 0.02); k.mat(([[0.05, 0.035, 0.03], [0.2, 0.03, 0.02], [0.32, 0.31, 0.28]] as Rgb[])[i % 3]!, K.leaf, i).box(-14.55, 1.12, z, 0.78, 0.07, 1.28, 0.02); if (i % 2) this.post('cook', -13.2, z, -1, 0); else { k.mat(BLACK, K.metal).at(-12.7, 0, z, () => k.lathe([[0.45, 0], [0.45, 1.1], [0.4, 1.16], [0.1, 1.2], [0, 1.26]], 14)); this.block(-12.6, z, 0.9, 0.9, 1.2); } }
    k.mat(BLACK, K.metal).box(-14.6, 2.5, zc, 1.3, 0.24, 13, 0.05); this.bar(-14.6, 2.42, zc, 0.5, 12.6, 13); this.red(-15.27, 2.58, zc, 0.03, 0.06, 12.8, 7); for (const z of [-6.4, 6.4]) k.mat(PLATE, K.metal).box(-14.6, 1.06, zc + z, 0.2, 1.5, 0.2); for (let i = 0; i < 4; i++) this.lamp(-14.7, 2.3, zc - 5 + i * 3.3, COLD, 16, 6);
    k.mat(BLACK, K.metal).box(-12.1, 1.5, zc, 0.12, 1.6, 12.4); for (let i = 0; i < 12; i++) k.mat(IRON, K.metal, i).box(-12.3, 1.7 + (i % 2) * 0.7, zc - 5.8 + i * 1.05, 0.3, 0.42, 0.7, 0.04);
    for (let i = 0; i < 4; i++) this.walk(-16.2, zc - 4.6 + i * 2.6, 1, 0);
    yield* this.bake();
  }
}

/** Where officers come from. The first lesson is who sits up straight. */
export class Academy extends Grim {
  *build(): Generator<void, void> {
    const { k } = this, X0 = 12, X1 = 34, Z0 = -168, Z1 = -142, H = 4.8, za = -154;
    this.way('x', za, 11, X0, 3.4, 3.2, PLATE, AMB);
    this.shell(X0, X1, Z0, Z1, H, { wall: SLATE, low: PLATE, floor: FLOOR, ceil: PLATE, amb: [2.8, 2.95, 3.5], step: 1.3, w: [[za, 3.4, 3.2]] });
    for (let i = 0; i < 3; i++) { const x = 14.6 + i * 4; k.mat(PLATE, K.hull, i).box(x + 2, H - 0.45, -155, 0.7, 0.45, 26, 0.06); this.bar(x, H - 0.1, -155, 0.5, 24, 9); for (let q = 0; q < 4; q++) this.lamp(x, H - 0.6, Z0 + 3.4 + q * 6.4, COLD, 26, 10); }
    // Three tiers of desks either side of the way in, all looking at one thing.
    const T = [[20.3, 0], [17.2, 0.38], [14.1, 0.76]] as const;
    for (const [i, [x, y]] of T.entries()) for (const [a, b] of [[Z0 + 0.1, za - 2], [za + 2, Z1 - 0.1]] as const) {
      const m = (a + b) / 2, l = b - a - 0.9, z0 = a + 0.8;
      if (y) { k.mat(PLATE, K.tile, i).box((X0 + x + 1.4) / 2, y - 0.38, m, x + 1.4 - X0, 0.38, b - a, 0.02); this.red(x + 1.41, y - 0.1, m, 0.03, 0.05, b - a - 0.1, 6); this.blocks.push({ x0: X0, x1: x + 1.4, z0: a, z1: b, y0: 0, y1: y }); }
      k.mat(BLACK, K.metal, i).box(x + 0.75, y, m, 0.6, 0.72, l, 0.04); k.mat(IRON, K.metal).box(x + 0.7, y + 0.72, m, 0.8, 0.05, l + 0.1, 0.02); this.red(x + 1.06, y + 0.55, m, 0.02, 0.05, l - 0.2, 6); this.block(x + 0.75, m, 0.7, l, 0.78, y);
      for (let q = 0; q < Math.floor(l / 1.45); q++) {
        const z = z0 + 0.3 + q * 1.45; k.at(x + 0.62, y + 0.77, z, () => { k.mat(BLACK, K.metal).box(0, 0, -0.18, 0.62, 0.3, 0.03, 0.01); k.glow(q % 3 ? COLD : RED, 1.8).quad([-0.28, 0.02, -0.16], [0.28, 0.02, -0.16], [0.28, 0.28, -0.16], [-0.28, 0.28, -0.16]); }, -Math.PI / 2, -0.35); this.seatAt(x, z, y);
        if ((q * 3 + i * 2) % 4) this.post('cadet', x, z, 1, 0, true, y);
      }
    }
    yield;
    // The lesson.
    this.projector(28, -155, 1.5, 0.6); this.target(28, 2.65, -155, 1.28, -Math.PI / 2); this.lamp(28, 2.6, -158, [0.5, 0.78, 1], 14, 9); this.lamp(26, 2.8, -152.6, [0.5, 0.78, 1], 14, 9); this.lamp(25.4, 3.6, -155, COLD, 10, 7);
    k.glow(RED, 4).at(28, 0.013, -155, () => { k.lathe([[3.3, 0], [3.22, 0]], 56); k.lathe([[2.5, 0], [2.47, 0]], 48); });
    this.chart(X1 - 0.12, 2.6, -155, -Math.PI / 2, 14, 2.9);
    this.post('instructor', 25, -150.9, -1, 0); this.post('instructor', 31, -160.4, -1, 0);
    k.mat(BLACK, K.metal).box(24.2, 0, -150.9, 0.6, 1.1, 1, 0.05); this.red(23.88, 0.2, -150.9, 0.03, 0.7, 0.08, 8); this.solid(24.2, -150.9, 0.6, 1, 1.1);
    for (const s of [-1, 1]) { const z = -155 + s * 12.9; for (const x of [25, 31.4]) pennant(k, x, 4.4, z, 1.3, 2.7, s < 0 ? 0 : Math.PI); this.lamp(28, 4, z - s * 2, COLD, 18, 9); k.mat(BLACK, K.metal).box(28.2, 0, z - s * 0.35, 3.4, 1, 0.8, 0.05); this.red(28.2, 0.8, z - s * 0.76, 3.2, 0.05, 0.02, 6); this.solid(28.2, z - s * 0.35, 3.4, 0.8, 1); for (const q of [-1.1, 0, 1.1]) statue(k, 28.2 + q, 1 - 1.56, z - s * 0.4, 1.9, s < 0 ? Math.PI : 0, { list: HELMET, armour: ([IRON, [0.2, 0.012, 0.012], PLATE] as Rgb[])[q + 1.1 > 1.5 ? 2 : q < 0 ? 0 : 1], eyes: 5 }); }
    this.guards(X0 + 0.9, za, 1, 0, 1.35); this.walk(22.6, -163, 0, 1, 15);
    yield* this.bake();
  }
  private seatAt(x: number, z: number, y: number) { const { k } = this; k.mat(BLACK, K.metal).box(x, y, z, 0.12, 0.42, 0.12); k.box(x, y + 0.42, z, 0.44, 0.08, 0.5, 0.03); k.mat(CLOTH, K.leaf).box(x - 0.24, y + 0.6, z, 0.06, 0.5, 0.48, 0.02); }
}

/** Four hundred beds, and you could rule a line along the pillows. */
export class Barracks extends Grim {
  *build(): Generator<void, void> {
    const { k } = this, X0 = 21, X1 = 53, Z0 = -308, Z1 = -198, H = 5.4, mid = 37, door = -206;
    this.way('x', door, 11, X0, 4, 3.4, PLATE, AMB); for (let i = 0; i < 2; i++) { const x = 13.6 + i * 4.8; this.bar(x, 3.3, door, 2.6, 0.4, 10); this.lamp(x, 3, door, COLD, 13, 7); }
    this.shell(X0, X1, Z0, Z1, H, { wall: SLATE, low: PLATE, floor: FLOOR, ceil: PLATE, amb: [3, 3.15, 3.7], step: 1.8, w: [[door, 4, 3.4]] });
    for (const s of [-1, 1]) { this.line(mid + s * 1.9, Z0 + 3, Z1 - 2, 0.06, 4); k.mat(BLACK, K.metal).box(mid + s * 1.5, H - 0.24, (Z0 + Z1) / 2, 0.9, 0.24, Z1 - Z0 - 2); k.glow(COLD, 11).box(mid + s * 1.5, H - 0.3, (Z0 + Z1) / 2, 0.5, 0.08, Z1 - Z0 - 2); }
    this.line(mid, Z0 + 3, Z1 - 2, 0.03, 2, COLD);
    yield;
    // Six men to a stack of two, four stacks to a row, and rows until the far wall.
    const pitch = 2.7, rows = 33; let n = 0;
    for (let i = 0; i < rows; i++) {
      const z = -212.4 - i * pitch;
      if (i % 4 === 0) { k.mat(PLATE, K.hull, i).box(mid, H - 0.6, z + pitch / 2, X1 - X0, 0.6, 0.6, 0.08); this.lamp(mid, H - 0.9, z - pitch, COLD, 46, 14); for (const s of [-1, 1]) { this.lamp(mid + s * 9.5, H - 0.9, z - pitch, COLD, 46, 14); this.bar(mid + s * 9.4, H - 0.12, z - pitch * 1.5 + pitch / 2, 0.4, 8.6, 9); } }
      for (const s of [-1, 1]) {
        for (const x of [4.2, 9.2]) this.bunk(mid + s * x, z, s, i);
        if (i % 4 === 1) this.stand(mid + s * 2.55, z + pitch / 2, s > 0 ? Math.PI / 2 : -Math.PI / 2, 'armour', i % 8 === 1 ? PLATE : IRON);
        k.mat(IRON, K.metal, i).box(mid + s * 15.6, 0, z, 0.7, 2.2, pitch - 0.06, 0.03); k.mat(BLACK, K.metal); for (const q of [-0.86, 0, 0.86]) { k.mat(PLATE, K.metal, q + i).box(mid + s * 15.22, 0.1, z + q, 0.05, 2, 0.8, 0.015); k.mat(BLACK).box(mid + s * 15.19, 1.5, z + q, 0.02, 0.24, 0.5); this.red(mid + s * 15.18, 1.1, z + q + 0.28, 0.02, 0.06, 0.05, 7); }
        if (i % 5 === 2 && n < 8) { n++; this.post('offduty', mid + s * 6.7, z + 1.35, -s, 0); }
      }
      if (i % 3 === 2) yield;
    }
    for (const s of [-1, 1]) { this.block(mid + s * 15.6, -212.4 - ((rows - 1) * pitch) / 2, 0.8, rows * pitch, 2.2); this.red(mid + s * 15.24, 2.24, -212.4 - ((rows - 1) * pitch) / 2, 0.04, 0.06, rows * pitch, 5); }
    // Rifles by the door, in the order their owners sleep.
    for (const s of [-1, 1]) {
      const x = mid + s * 7.4, z = Z1 - 0.3; k.mat(BLACK, K.metal).box(x, 0, z, 9.6, 2.5, 0.36, 0.04); this.red(x, 2.52, z, 9.4, 0.06, 0.3, 6); this.block(x, z, 9.6, 0.6, 2.5); for (let i = 0; i < 24; i++) this.rifle(x - 4.5 + i * 0.39, 0.95, z - 0.27, Math.PI, Math.PI / 2);
      this.lamp(x, 4, z - 3, COLD, 30, 12); this.post('sergeant', mid + s * 2.6, -203.6, s < 0 ? 0 : -1, s < 0 ? -1 : 0);
      pennant(k, mid + s * 9, 5, Z0 + 0.12, 1.7, 3.3, 0); pennant(k, mid + s * 5, 5, Z0 + 0.12, 1.7, 3.3, 0);
    }
    k.at(mid, 3.1, Z1 - 0.04, () => { k.mat(BLACK, K.hull).box(0, -2.2, -0.02, 4.6, 4.4, 0.12, 0.03); k.at(0, 0, 0.05, () => device(k, 1.5, 2)); }, Math.PI); this.lamp(mid, 3, Z1 - 3, RED, 9, 7);
    this.guards(X0 + 0.9, door, 1, 0, 2.8);
    this.lift('Quarters', mid, Z0 + 0.1, 0, 'LIFT');
    this.walk(mid + 0.9, Z1 - 9, 0, -1, 94); this.walk(mid - 0.9, Z0 + 6, 0, 1, 94); this.walk(mid + 6.7, Z1 - 12, 0, -1, 88); this.walk(mid - 6.7, Z0 + 8, 0, 1, 88); this.walk(X0 + 3, door + 0.6, 1, 0, 26);
    yield* this.bake();
  }
  /** Three high, feet to the aisle, corners folded. */
  private bunk(x: number, z: number, s: number, n: number) {
    const { k } = this;
    k.mat(BLACK, K.metal); for (const a of [-1, 1]) for (const b of [-1, 1]) k.box(x + a * 1.07, 0, z + b * 0.5, 0.08, 3.1, 0.08);
    for (const y of [0.35, 1.3, 2.25]) { k.mat(IRON, K.metal).box(x, y, z, 2.14, 0.09, 1.02); k.mat([0.13, 0.135, 0.15], K.leaf, n).box(x, y + 0.09, z, 2.04, 0.13, 0.92, 0.04); k.mat([0.17, 0.012, 0.012], K.leaf, y).box(x - s * 0.42, y + 0.19, z, 1.2, 0.05, 0.95, 0.02); k.mat(PALE, K.leaf).box(x + s * 0.8, y + 0.2, z, 0.34, 0.1, 0.66, 0.04); }
    k.mat(PLATE, K.box, n).box(x - s * 0.62, 0, z, 0.7, 0.33, 0.8, 0.02); this.solid(x, z, 2.2, 1.06, 3.1, 0, 0.25);
  }
}

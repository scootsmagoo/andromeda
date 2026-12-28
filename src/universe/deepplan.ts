import { Rng, hash32 } from '../core/rng';
import { Bulk, type Lump, type P3 } from './bulk';
import { Rock, bit, knobs, lump, melt, toBit, type Bit } from './rock';

/**
 * A mountain that is only the outside of a hole. The sea bed is not dug: the hole stands on it, and whoever wants to see the
 * bottom goes in over the rim and keeps going. Metres of the site, y 0 at the bed in the middle. Pure.
 */
export interface Nook { mouth: P3; back: P3; out: P3; /** What is in the back of it. */ ore: string }
export interface DeepPlan {
  shaft: Shaft; floor: number; rim: number; nooks: Nook[]; gate: { in: P3; out: P3 }; lair: { mouth: P3; back: P3; out: P3 };
  vents: { x: number; y: number; z: number; h: number; r: number; rock: Rock }[]; nodes: { x: number; y: number; z: number; r: number; ore: string; n: number }[];
  stone: P3 & { r: number }; solids: Bulk;
}
const TAU = Math.PI * 2, ORES = [['cobalt', 'gold', 'lumen'], ['gold', 'lumen', 'uranium'], ['lumen', 'voidglass', 'gold']] as const;

/** The rock itself. */
export class Shaft {
  readonly add: Bit[] = []; readonly cut: Bit[] = [];
  readonly x0: number; readonly x1: number; readonly z0: number; readonly z1: number; readonly y1: number;
  constructor(readonly s: number, readonly floor: number, readonly rim: number, readonly y0: number) { this.x0 = this.z0 = -72; this.x1 = this.z1 = 72; this.y1 = rim + 6; }
  private f(y: number) { return Math.max(0, Math.min(1, (y - this.floor) / (this.rim - this.floor))); }
  /** Metres from the middle to the wall, looking out from inside. */
  inner(a: number, y: number) { const t = this.f(y); return 34 - 9 * t * t * (3 - 2 * t) + 1.6 * Math.sin(a * 3 + this.s + y * 0.05) + 1.1 * Math.sin(a * 5 - y * 0.09 + this.s * 2) + 0.8 * Math.sin(y * 0.31 + Math.sin(a * 2 + this.s)); }
  outer(a: number, y: number) { const t = this.f(y); return 63 - 22 * t ** 0.75 + 2.6 * Math.sin(a * 4 + this.s * 3 + y * 0.03) + 1.6 * Math.sin(a * 9 + this.s + Math.sin(y * 0.1)); }
  lip(a: number) { return this.rim + 2.4 * Math.sin(a * 2 + this.s) + 1.7 * Math.sin(a * 5 + this.s * 4); }
  /** Down to the sand. */
  bottom(x: number, z: number) { return this.floor + 0.5 * Math.sin(x * 0.21 + this.s) * Math.sin(z * 0.24 - this.s); }
  readonly d = (x: number, y: number, z: number): number => {
    const r = Math.hypot(x, z), a = Math.atan2(z, x), i = this.inner(a, y), o = this.outer(a, y);
    let d = Math.max(i - r, r - o, y - this.lip(a));
    if (y < this.floor + 8) d = melt(d, Math.max(y - this.bottom(x, z), r - o), 3);
    if (r < i + 4) for (const q of this.add) if (Math.abs(y - q.a.y) < 6) d = melt(d, toBit(q, x, y, z), 1.6);
    d += knobs(x * 0.62, y * 0.62, z * 0.62, this.s) * 0.75;
    for (const q of this.cut) { const c = -toBit(q, x, y, z); if (c > d - 0.9) d = -melt(-d, -c, 0.9); }
    return d * 0.82;
  };
  get lump(): Lump { return { d: this.d, x0: this.x0, x1: this.x1, y0: this.y0, y1: this.y1, z0: this.z0, z1: this.z1 }; }
}

export function planDeep(o: { seed: number; tier: 1 | 2 | 3; /** Height of the surface. */ top: number }, ground: (x: number, z: number) => number): DeepPlan {
  const r = new Rng(hash32(o.seed, 0xdee9)); let hi = -1e9, lo = 1e9;
  for (let i = 0; i < 24; i++) for (const q of [0, 12, 24, 34, 50, 66]) { const g = ground(Math.cos((i / 24) * TAU) * q, Math.sin((i / 24) * TAU) * q); if (q < 30) hi = Math.max(hi, g); lo = Math.min(lo, g); }
  const rim = Math.min(o.top - 11, hi + 118), floor = Math.min(hi + 0.4, rim - 22), H = rim - floor, S = new Shaft(r.range(0, 6), floor, rim, Math.min(lo, floor) - 4), at = (a: number, d: number, y: number): P3 => ({ x: Math.cos(a) * d, y, z: Math.sin(a) * d }), B = new Bulk();
  const way = r.range(0, TAU), home = way + Math.PI + r.range(-0.5, 0.5), turn = r.chance(0.5) ? 1 : -1, ores = ORES[o.tier - 1]!;
  // In at the bottom for whoever finds the crack, and out again for whoever is in a hurry.
  const gate = { in: at(way, S.inner(way, floor + 4) - 3, floor + 3.4), out: at(way, 74, Math.max(floor + 3.4, ground(Math.cos(way) * 70, Math.sin(way) * 70) + 4)) }; S.cut.push(bit(gate.in.x, gate.in.y, gate.in.z, gate.out.x, gate.out.y, gate.out.z, 3, 3.6));
  const li = S.inner(home, floor + 5), lair = { mouth: at(home, li - 1, floor + 4.4), back: at(home, li + 8.5, floor + 4.2), out: at(home + Math.PI, 1, 0) }; S.cut.push(bit(lair.mouth.x, lair.mouth.y, lair.mouth.z, lair.back.x, lair.back.y, lair.back.z, 4.6, 5.4));
  const nooks: Nook[] = [], n = Math.max(4, Math.min(9, Math.round(H / 11)));
  for (let i = 0; i < n; i++) {
    const y = rim - 9 - ((H - 21) * (i + r.range(0, 0.35))) / n, a = way + 1.1 + turn * i * 2.1 + r.range(-0.25, 0.25), q = S.inner(a, y), mouth = at(a, q - 1, y), back = at(a, q + 6.4, y + 0.3); if (y < floor + 13 && [way, home].some((w) => Math.cos(w - a) > 0.6)) continue;
    S.cut.push(bit(mouth.x, y, mouth.z, back.x, back.y, back.z, 1.75, 2.5)); S.add.push(lump(Math.cos(a) * (q + 0.5), y - 2.5, Math.sin(a) * (q + 0.5), 3.6, 0.3)); nooks.push({ mouth, back, out: at(a + Math.PI, 1, 0), ore: ores[i % ores.length]! });
  }
  // Shelves: something to grow on, and something to be behind.
  for (let i = 0; i < 6 + H / 7; i++) { const a = r.range(0, TAU), y = rim - 5 - r.next() * (H - 16), w = r.range(2.4, 5), q = S.inner(a, y) + 0.6; if (nooks.some((k) => Math.hypot(k.mouth.x - Math.cos(a) * q, (k.mouth.y - y) * 1.2, k.mouth.z - Math.sin(a) * q) < w + 4)) continue; S.add.push(lump(Math.cos(a) * q, y, Math.sin(a) * q, w, 0.28)); }
  B.add(S.lump);
  const free = (x: number, z: number, d: number) => Math.hypot(x - lair.mouth.x, z - lair.mouth.z) > 7 + d && Math.hypot(x - gate.in.x, z - gate.in.z) > 6 + d, vents: DeepPlan['vents'] = [];
  for (let k = 0; k < 40 && vents.length < 3 + o.tier; k++) {
    const a = r.range(0, TAU), d = r.range(20, 26), x = Math.cos(a) * d, z = Math.sin(a) * d, h = r.range(3.4, Math.min(8.5, H * 0.3)), w = r.range(0.8, 1.25), y = S.bottom(x, z); if (!free(x, z, 2) || vents.some((v) => Math.hypot(v.x - x, v.z - z) < 7)) continue;
    const add: Bit[] = [lump(x, y, z, w * 2.3, 0.5)]; let px = x, pz = z; for (let i = 0; i < 4; i++) { const nx = px + r.range(-0.4, 0.4), nz = pz + r.range(-0.4, 0.4); add.push(bit(px, y + (h * i) / 4, pz, nx, y + (h * (i + 1)) / 4, nz, w * (1 - i * 0.13), w * (0.87 - i * 0.13))); if (i && r.chance(0.6)) { const b = r.range(0, TAU); add.push(bit(px, y + (h * i) / 4, pz, px + Math.cos(b) * w * 1.7, y + (h * i) / 4 + w * 1.5, pz + Math.sin(b) * w * 1.7, w * 0.42, w * 0.3)); } px = nx; pz = nz; }
    const rock = new Rock(add, [bit(px, y + h - 0.6, pz, px, y + h + 1.4, pz, w * 0.3, w * 0.42)], 0.22, k, 0.5); B.add(rock.lump); vents.push({ x: px, y: y + h, z: pz, h, r: w, rock });
  }
  const nodes = vents.slice(0, 2 + o.tier).map((v, i) => { const a = Math.atan2(v.z, v.x) + 0.17 * (i % 2 ? 1 : -1), d = Math.hypot(v.x, v.z) - 1.5, x = Math.cos(a) * d, z = Math.sin(a) * d; return { x, y: S.bottom(x, z) + 0.1, z, r: a, ore: ores[(i + 1) % ores.length]!, n: 2 + r.int(0, 1 + o.tier) }; });
  const stone = { x: 0, y: S.bottom(0, 0), z: 0, r: r.range(0, TAU) }; B.box({ x: 0, y: stone.y + 2.6, z: 0, t: [Math.cos(stone.r), 0, -Math.sin(stone.r), 0, 1, 0, Math.sin(stone.r), 0, Math.cos(stone.r)] }, 1.15, 3.2, 0.62);
  return { shaft: S, floor, rim, nooks, gate, lair, vents, nodes, stone, solids: B };
}

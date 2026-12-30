import { describe, expect, it } from 'vitest';
import { FITS } from '../src/render/fits';
import '../src/render/fits/all';
import { CityLayout } from '../src/universe/citylayout';
import { FACTIONS } from '../src/universe/civ';
import { Skin, type Block } from '../src/universe/cityvol';
import * as granary from '../src/universe/civic/granary';
import * as pilgrim from '../src/universe/civic/pilgrim';
import * as pleasure from '../src/universe/civic/pleasure';
import * as signal from '../src/universe/civic/signal';
import * as spa from '../src/universe/civic/spa';
import * as university from '../src/universe/civic/university';
import { lotOf } from '../src/universe/civic/lay';
import { starsNear } from '../src/universe/galaxy';
import { generateSystem } from '../src/universe/system';
import { Terrain } from '../src/universe/terrain';

const MINE = { granary, pilgrim, pleasure, signal, spa, university }, KINDS = ['great', 'lesser'] as const;
type What = keyof typeof MINE;
const found: { p: What; w: (typeof KINDS)[number]; o: Block; L: CityLayout; name: string }[] = [], count: Record<string, number> = {};
for (const f of FACTIONS) for (const s of starsNear(f.seat, 90).slice(0, 12)) for (const d of generateSystem(s).planets) {
  if (!d.cities.length || d.type === 'city') continue; const L = new CityLayout(new Terrain(d), f.style);
  for (const site of L.terrain.cities) { const q = L.toCell(site.x, site.y, site.z), S = L.scheme({ ...q, site }), p = S.purpose as What; if (!MINE[p]) continue; for (const w of KINDS) { const c = S.civic[w], k = `${p}.${w}.${L.style}`; if (!c || (count[k] ??= 0) >= 2) continue; count[k]!++; found.push({ p, w, o: L.block(S.face, c[0], c[1])!, L, name: `${k} ${site.name}` }); } }
}
/** Feet on a block, by the rules the game walks by: a step is 0.6 at most, a wall stops you, an overhang does not. */
class Feet {
  y = 0; hit = ''; private l; constructor(readonly o: Block, public x: number, public z: number) { this.l = lotOf(o); }
  /** Prisms within `r` of a spot: all the way round for a wall, right under for the ground. */
  private *here(x: number, z: number, r: number) { for (const v of this.o.vols) { const a = Math.abs(x + this.l.x - v.x), b = Math.abs(z + this.l.z - v.z); if (a > v.hx + r || b > v.hz + r || v.skin === Skin.Water) continue; if (v.n === 4 ? Math.hypot(Math.max(0, a - v.hx), Math.max(0, b - v.hz)) <= r : v.n === 8 ? Math.max(a - v.hx, b - v.hz, (a + b) * Math.SQRT1_2 - v.hx) <= r : Math.hypot(a, b) <= v.hx + r) yield v; } }
  /** Goes there in a straight line. False if something is in the way. */
  to(x: number, z: number): boolean {
    const n = Math.ceil(Math.hypot(x - this.x, z - this.z) / 0.08), x0 = this.x, z0 = this.z;
    for (let i = 1; i <= n; i++) { const px = x0 + ((x - x0) * i) / n, pz = z0 + ((z - z0) * i) / n; let g = 0; for (const v of this.here(px, pz, 0)) if (v.t <= this.y + 0.6) g = Math.max(g, v.t); for (const v of this.here(px, pz, 0.35)) if (v.t > g + 0.6 && v.b < g + 2.2) { this.hit = `${px.toFixed(2)},${this.y.toFixed(2)},${pz.toFixed(2)} ${JSON.stringify(v)}`; return false; } this.x = px; this.z = pz; this.y = g; }
    return true;
  }
}
const each = (p: What, w: (typeof KINDS)[number], f: (o: Block, name: string) => void) => { const l = found.filter((q) => q.p === p && q.w === w); expect(l.length, `${p}.${w}`).toBeGreaterThan(0); for (const q of l) f(q.o, q.name); };

describe('public buildings of six sorts', () => {
  it('stand on their own lots, and are not made of too many pieces', () => {
    if (process.env.SHOW) for (const { name, o } of found) console.log(name, o.vols.length, Math.round(Math.max(...o.vols.map((v) => v.t))), o.lot.map(Math.round).join(' '));
    for (const { o, name } of found) { const [x0, x1, z0, z1] = o.lot; expect(o.vols.length, name).toBeLessThan(900); for (const v of o.vols) { expect(Number.isFinite(v.x + v.z + v.hx + v.hz + v.b + v.t), name).toBe(true); if (v.b < 5) expect(Math.min(v.x - v.hx - x0, x1 - v.x - v.hx, v.z - v.hz - z0, z1 - v.z - v.hz), `${name} ${JSON.stringify(v)}`).toBeGreaterThan(-0.6); } }
  });
  it('have a door with eight flat metres in front of it, that can be reached from the street', () => {
    for (const { p, w, o, name } of found) {
      const d = MINE[p].DOOR[w](o), l = lotOf(o), out = [-Math.sin(d.a), Math.cos(d.a)] as const, at = (r: number, s: number) => [d.x - l.x + out[0] * r - out[1] * s, d.z - l.z + out[1] * r + out[0] * s] as const;
      for (const s of [-1, 0, 1]) { const f = new Feet(o, ...at(1.6, s)); f.y = d.y; expect(f.to(...at(1.7, s)), name).toBe(true); const y = f.y; expect(Math.abs(y - d.y), `${name} sill`).toBeLessThan(0.2); expect(f.to(...at(8, s)), name).toBe(true); expect(Math.abs(f.y - y), `${name} flat ${f.y} ${y}`).toBeLessThan(0.12); }
      if (name.startsWith('university.lesser')) { const f = new Feet(o, 0, l.D); expect(f.to(0, l.D - 26) && f.to(8, l.D - 34) && f.to(8, 0) && f.to(0, d.z - l.z + 6) && f.to(0, d.z - l.z + 1.7), name).toBe(true); }
      else if (p === 'spa' && w === 'great') { const f = new Feet(o, 5, l.D); expect(f.to(5, d.z - l.z + 13) && f.to(0, d.z - l.z + 11) && f.to(0, d.z - l.z + 1.7), name + f.hit).toBe(true); } else { const e = p === 'pilgrim' && w === 'great' ? l.W - d.x + l.x : l.D - d.z + l.z, f = new Feet(o, ...at(e, 0)); expect(f.to(...at(1.7, 0)), `${name} from the street ${f.hit}`).toBe(true); }
    }
  });
  it('can be climbed where they look it', () => {
    each('pilgrim', 'great', (o, n) => { const q = pilgrim.steps(o); for (const s of [1, -1]) { const f = new Feet(o, s, s * q.D); expect(f.to(s, s * 14) && f.to(s, s * 5), n + f.hit).toBe(true); expect(f.y, n).toBeCloseTo(q.sill, 1); } const f = new Feet(o, 0, q.D); f.to(0, q.half[0]! - 1); expect(f.to(q.half[0]! - 1.2, q.half[0]! - 1), n + f.hit).toBe(true); expect(f.y).toBeCloseTo(q.up, 1); });
    each('granary', 'great', (o, n) => { const q = granary.terraces(o); for (const s of [-1, 1]) { const f = new Feet(o, s * 11.7, q.D); expect(f.to(s * 11.7, q.zTop - q.run - 2), n + f.hit).toBe(true); expect(f.y, n).toBeCloseTo(q.top, 1); } });
    each('spa', 'great', (o, n) => { const q = spa.baths(o), f = new Feet(o, 3, q.F); expect(f.to(5, q.zh + 4.6) && f.to(8.5 + q.wide * 2 + 2, q.zh + 4.6), n + f.hit).toBe(true); expect(f.y, n).toBeCloseTo(4.8, 1); });
    each('pilgrim', 'lesser', (o, n) => { const q = pilgrim.hospice(o), x = q.xi - 1.1, f = new Feet(o, q.pass, q.D); expect(f.to(q.pass, q.zi1 - 2.5) && f.to(x, q.zi1 - 2.5) && f.to(x, q.zi0 + 2) , n).toBe(false); const g = new Feet(o, q.pass, q.D); expect(g.to(q.pass, q.zi1 - 2.5) && g.to(-q.xi + 3.8, q.zi1 - 2.5) && g.to(-q.xi + 3.8, q.zi0 + 2) && g.to(-x, q.zi0 + 2) && g.to(-x, q.zi0 + 12), n + g.hit).toBe(true); expect(g.y, n).toBeCloseTo(q.up, 1); });
    each('pleasure', 'lesser', (o, n) => { const q = pleasure.house(o), f = new Feet(o, q.X + 2.4, q.D - 7); expect(f.to(q.X + 2.4, q.z1 - 19) && f.to(q.X - 6, q.z1 - 19), n + f.hit).toBe(true); expect(f.y, n).toBeCloseTo(q.H, 1); });
    each('signal', 'great', (o, n) => { const q = signal.relay(o), f = new Feet(o, q.R + 12, q.z); expect(f.to(q.R - 6, q.z), n + f.hit).toBe(true); expect(f.y, n).toBeCloseTo(q.H, 1); });
  });
  it('has seats to climb and ways out from under them in the arena', () => each('pleasure', 'great', (o) => {
    const q = pleasure.bowl(o); let y = 0; for (let r = 0; r < q.R - 3; r += 0.1) { const { h } = pleasure.seats(q, r, 0.01); expect(h - y).toBeLessThan(0.6); y = h; } expect(y).toBeCloseTo(q.top, 5); let ways = 0; for (let i = 0; i < 3600; i++) { const a = (i / 3600) * 6.2832, on = pleasure.seats(q, Math.cos(a) * q.R * 0.7, Math.sin(a) * q.R * 0.7).way; if (on && !pleasure.seats(q, Math.cos(a + 0.00175) * q.R * 0.7, Math.sin(a + 0.00175) * q.R * 0.7).way) ways++; } expect(ways).toBe(q.gates);
    // Nothing of the outer wall comes down into a way out.
    for (let i = 0; i < q.gates; i++) { const a = ((i + 0.5) * 6.2832) / q.gates, f = new Feet(o, Math.cos(a) * (q.R + 5), q.z + Math.sin(a) * (q.R + 5)); expect(f.to(Math.cos(a) * 12, q.z + Math.sin(a) * 12)).toBe(true); }
  }));
  it('know how to draw everything they ask for', () => { for (const [p, m] of Object.entries(MINE)) { expect(m.STREET.length, p).toBeGreaterThan(2); expect(m.STREET.length).toBeLessThan(6); for (const s of m.STREET) expect(FITS[s.k.slice(2)], s.k).toBeTypeOf('function'); } });
  it('puts up the same thing twice', () => { for (const { o, L } of found.slice(0, 8)) expect(new CityLayout(L.terrain, L.style).block(o.face, o.cx, o.cy)!.vols).toEqual(o.vols); });
});

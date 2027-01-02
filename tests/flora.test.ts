import { describe, expect, it } from 'vitest';
import { generateSystem } from '../src/universe/system';
import { starsNear } from '../src/universe/galaxy';
import { ITEM } from '../src/universe/items';
import { EAT, GATHERED, KIND, KINDS, PRESSED, dealt } from '../src/universe/plants';
import { Terrain } from '../src/universe/terrain';
import { blank, verdureOf } from '../src/universe/verdure';
import { SHAPES, CROWNS, shapeOf } from '../src/render/flora-kinds';
import { mendPressed } from '../src/ui/pressed';
import type { PlanetDef } from '../src/universe/types';

const worlds: PlanetDef[] = starsNear([53619, -344, 38631], 22).slice(0, 40).flatMap((s) => generateSystem(s).planets), first = (t: string) => worlds.find((d) => d.type === t && d.atmosphere)!;
describe('plants', () => {
  it('are many, and each has a shape and a name of its own', () => { expect(KINDS.length).toBeGreaterThanOrEqual(30); expect(new Set(KINDS.map((k) => k.id)).size).toBe(KINDS.length); expect(new Set(KINDS.map((k) => k.name)).size).toBe(KINDS.length); for (const k of KINDS) expect(SHAPES[k.id] ?? CROWNS[k.id], k.id).toBeTruthy(); });
  it('are dealt the same way twice and not the same to every world', () => {
    const t = worlds.filter((d) => d.type === 'terran' && d.atmosphere), hands = new Set(t.map((d) => dealt({ ...d }).kinds.map((k) => k.id).join())); for (const d of t) expect(dealt({ ...d }).kinds.map((k) => k.id)).toEqual(dealt(d).kinds.map((k) => k.id)); if (t.length > 3) expect(hands.size).toBeGreaterThan(2);
    for (const d of worlds) if (d.atmosphere && ['terran', 'ocean', 'exotic', 'desert', 'ice', 'toxic'].includes(d.type)) { const h = dealt(d); expect(h.kinds.filter((k) => k.slot === 'odd').length).toBeGreaterThanOrEqual(2); expect(h.kinds.length).toBeGreaterThan(9); }
  });
  it('give things that exist, and every thing that can be gathered grows somewhere', () => { for (const k of KINDS) if (k.pick) { expect(ITEM[k.pick.item], k.pick.item).toBeTruthy(); expect(GATHERED.some((g) => g.id === k.pick!.item)).toBe(true); } for (const g of GATHERED) { expect(g.from.length, g.id).toBeGreaterThan(0); expect(ITEM[g.id]!.worth).toBeGreaterThan(0); } for (const id of Object.keys(EAT)) expect(ITEM[id]).toBeTruthy(); });
  it('have no holes in them', () => { const T = dealt(first('terran')).tones; for (const id of Object.keys(SHAPES)) for (const far of [false, true]) { const g = shapeOf(id, T, 5, far, 1); for (const a of Object.values(g.attributes)) for (const v of a.array as Float32Array) if (!Number.isFinite(v)) throw new Error(`${id} ${far}`); const n = g.index!.count / 3; expect(n, id).toBeGreaterThan(0); expect(n, `${id} ${far}`).toBeLessThan(far ? 900 : 3600); } });
  it('keep out of water and off bare rock', () => {
    for (const t of ['terran', 'ocean']) { const d = first(t), T = new Terrain(d), V = verdureOf(T), l = blank(), s = { r: 0, g: 0, b: 0, rock: 0, snow: 0, green: 1, lava: 0, urban: 0 }; let sea = 0;
      for (let i = 0; i < 300; i++) { const a = i * 2.4, y = 1 - (i + 0.5) / 150, q = Math.sqrt(1 - y * y), L = V.at(Math.cos(a) * q, y, Math.sin(a) * q, -3, 1, s, l); if (d.ocean) { expect(L.turf).toBe(0); expect(L.wood).toBe(0); sea++; } const M = V.at(Math.cos(a) * q, y, Math.sin(a) * q, 60, 1, s, l); for (const v of Object.values(M)) { expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThanOrEqual(1); } expect(M.wood * M.glade === 0 || M.wood + M.glade <= 1.01).toBe(true); } void sea; }
  });
  it('mends the book', () => { const b = mendPressed({ dayeye: 'Somewhere', nonsense: 'x', poppy: 3 as never }); expect(b).toEqual({ dayeye: 'Somewhere' }); expect(PRESSED.length).toBeGreaterThan(10); expect(KIND.dayeye).toBeTruthy(); });
});

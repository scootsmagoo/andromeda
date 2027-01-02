import { describe, expect, it } from 'vitest';
import { cultureOf } from '../src/universe/culture';
import { starsNear } from '../src/universe/galaxy';
import { Country } from '../src/universe/outskirts';
import { explorable } from '../src/universe/sites';
import { BERTHS, PIERS, STEAD, enrol, isStead, type Stead } from '../src/universe/steads';
import { generateSystem } from '../src/universe/system';
import { Terrain } from '../src/universe/terrain';
import { tangents } from '../src/render/life-mesh';

const all = (g: Generator<void, Stead[]>) => { let n = g.next(); while (!n.done) n = g.next(); return n.value; };
const worlds = starsNear([24000, 30, 9000], 25).slice(0, 9).flatMap((s) => generateSystem(s).planets).filter((p) => explorable(p) && p.type !== 'city').slice(0, 26);
describe('the roll of a world', () => {
  const rolls = worlds.map((d) => { const T = new Terrain(d); return { d, T, l: all(enrol(new Country(T))) }; });
  it('is the same every time', () => { const { d, l } = rolls[0]!; expect(all(enrol(new Country(new Terrain(d)))).map((s) => `${s.id}${s.name}${s.dir.x}`)).toEqual(l.map((s) => `${s.id}${s.name}${s.dir.x}`)); });
  it('has something on every world, and ids that are its own', () => { for (const { l } of rolls) { expect(l.length).toBeGreaterThan(2); expect(new Set(l.map((s) => s.id)).size).toBe(l.length); expect(l.every((s) => isStead(s.id))).toBe(true); } });
  it('keeps them apart, and off the towns', () => { for (const { d, T, l } of rolls) for (const [i, s] of l.entries()) { expect(T.cityAt(s.dir.x, s.dir.y, s.dir.z, 1.2)).toBeFalsy(); for (const o of l.slice(i + 1)) expect(o.dir.distanceTo(s.dir) * d.radius).toBeGreaterThan(1200); } });
  it('puts harbours on the water, facing out', () => {
    let n = 0; for (const { T, l } of rolls) for (const s of l.filter((q) => q.kind === 'harbour')) { n++; expect(Math.abs(T.height(s.dir.x, s.dir.y, s.dir.z))).toBeLessThan(3); const [e, f] = tangents(s.dir), out = e.clone().multiplyScalar(Math.sin(s.turn)).addScaledVector(f, -Math.cos(s.turn)), at = (m: number) => { const p = s.dir.clone().multiplyScalar(T.R).addScaledVector(out, m).normalize(); return T.height(p.x, p.y, p.z); }; expect(at(90)).toBeLessThan(0); expect(at(-40)).toBeGreaterThan(-1); }
    expect(n).toBeGreaterThan(0); expect(BERTHS.length).toBe(PIERS.x.length * 4);
  });
  it('tells what there is', () => { const count: Record<string, number> = {}; for (const { l } of rolls) for (const s of l) count[s.kind] = (count[s.kind] ?? 0) + 1; console.log(JSON.stringify(count), rolls.map((r) => `${r.d.type}:${r.l.length}`).join(' ')); expect(Object.keys(count).sort()).toEqual(Object.keys(STEAD).filter((k) => k !== 'ward').sort()); });
});
it('a culture agrees with itself', () => { for (const d of worlds) { const c = cultureOf(d); expect(cultureOf(d)).toBe(c); expect(c.dishes.length).toBe(4); expect(c.feast.on).toBeLessThan(c.feast.every); expect(c.tale).not.toMatch(/undefined/); } const c = cultureOf(worlds[3]!); console.log(c.one, c.home, c.feast.name, c.dishes.map((x) => x.name), c.tale); });

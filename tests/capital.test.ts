import { describe, expect, it } from 'vitest';
import { freshReign, mendReign, reignOf, type ReignSave } from '../src/game/capital/reign';
import { WARDS, WARD_IDS, corner, metropole, plotOn, wardAt } from '../src/universe/capital';
import { CityLayout } from '../src/universe/citylayout';
import { districtName } from '../src/universe/citymap';
import { DOMINION, capitalStars } from '../src/universe/civ';
import { Country } from '../src/universe/outskirts';
import { enrol, type Stead } from '../src/universe/steads';
import { generateSystem } from '../src/universe/system';
import { Terrain } from '../src/universe/terrain';

const star = capitalStars()[DOMINION]!.star, d = generateSystem(star).planets.find((p) => p.prime)!, T = new Terrain(d), L = new CityLayout(T, 'iron'), M = metropole(L)!;
const roll = (() => { const g = enrol(new Country(T)); let n = g.next(); while (!n.done) n = g.next(); return n.value as Stead[]; })(), defs = WARD_IDS.flatMap((w) => WARDS[w].plots);
describe('Venar Prime', () => {
  it('is the Dominion’s and nobody else’s', () => { expect(d.type).toBe('city'); for (const c of capitalStars()) expect(generateSystem(c.star).planets.some((p) => p.prime)).toBe(c.faction.id === DOMINION); });
  it('gives every plot a block of its own in its ward, and the same one each time', () => {
    expect(M.plots.length).toBe(defs.length); expect(new Set(M.plots.map((p) => `${p.cx},${p.cy}`)).size).toBe(defs.length); expect(new Set(defs.map((p) => p.id)).size).toBe(defs.length);
    for (const p of M.plots) { expect(wardAt(L, M.face, p.cx, p.cy)).toBe(p.ward); expect(plotOn(L, M.face, p.cx, p.cy)).toBe(p); const b = L.block(M.face, p.cx, p.cy)!; expect(b.plot).toBe(p); expect(b.zone?.civic).toBe('plot'); }
    expect(metropole(new CityLayout(new Terrain(d), 'iron'))!.plots.map((p) => [p.cx, p.cy])).toEqual(M.plots.map((p) => [p.cx, p.cy]));
  });
  it('has the great tower for a palace, and a port and a name in every ward', () => {
    const t = M.plots.find((p) => p.def.at === 'mark')!; expect(L.plain(M.face, t.cx, t.cy)).toBe('landmark');
    for (const w of WARD_IDS) { const [x, y] = corner(M, w); let n = 0; for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) if (L.plain(M.face, x + i, y + j) === 'port') n++; expect(n).toBe(1); expect(districtName(L, M.face, x + 3, y + 3)).toBe(WARDS[w].name); }
  });
  it('gives the peoples their quarters', () => { const s = L.scheme({ face: M.face, cx: M.x0 + 3, cy: M.y0 + 3, site: null }); expect(s.enclaves.length).toBe(8); expect(new Set(s.enclaves.map((e) => e.people)).size).toBe(8); });
  it('puts them all on the roll', () => { expect(roll.length).toBe(defs.length); for (const s of roll) expect(s.id).toBe(`sward${s.plot!.def.id}`); });
  it('has deeds that point at real plots', () => { const keys = new Set<string>(); for (const w of WARD_IDS) for (const q of WARDS[w].deeds ?? []) { expect(q.key.startsWith(`${w}.`)).toBe(true); expect(keys.has(q.key)).toBe(false); keys.add(q.key); expect(defs.some((p) => p.id === q.plot)).toBe(true); expect(Math.sign(q.sway)).toBe(q.side === 'rising' ? -1 : 1); } });
});
describe('who holds it', () => {
  const hand = () => { const bags: Record<string, object> = {}, said: string[] = []; return { said, bags, bag: <T extends object>(n: string, f: () => T) => (bags[n] ??= f()) as T, keep: () => {}, say: (t: string) => void said.push(t), deals: { p: { clock: 5 } } as never }; };
  it('moves a ward at a time, and says so when it matters', () => { const h = hand(), R = reignOf(h); R.sway('palace', -5); expect(h.said.length).toBe(0); R.sway('palace', -15); expect(R.grip('palace')).toBe(80); expect(h.said.length).toBe(1); R.sway('palace', -200); expect(R.grip('palace')).toBe(0); expect(R.flies('palace')).toBe(false); expect(R.flies('strip')).toBe(true); });
  it('ends', () => { const R = reignOf(hand()); R.over('free'); expect(WARD_IDS.every((w) => R.grip(w) === 0)).toBe(true); expect(R.his).toBe(false); });
  it('mends nonsense', () => { const x = mendReign({ side: 9, grip: { palace: NaN, nowhere: 4, strip: 400 }, moons: 'x', deeds: { a: -1, b: 2 }, step: 'q' } as unknown as ReignSave); expect(x.side).toBe('none'); expect(x.grip).toEqual({ palace: 0, strip: 100 }); expect(x.moons).toEqual([0, 0, 0]); expect(x.deeds).toEqual({ b: 2 }); expect(mendReign(freshReign())).toEqual(freshReign()); });
});

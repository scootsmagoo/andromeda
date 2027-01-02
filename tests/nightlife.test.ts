import { describe, expect, it } from 'vitest';
import { Rng } from '../src/core/rng';
import { CityLayout } from '../src/universe/citylayout';
import { FACTIONS } from '../src/universe/civ';
import { starsNear } from '../src/universe/galaxy';
import { cultureOf } from '../src/universe/culture';
import { ITEM } from '../src/universe/items';
import { PATHS, PAYS, VENUE_IDS, burnsAt, mendMark, nightsOf, pegsWorth, seasonOf, table, placeOf } from '../src/universe/nightlife';
import { SONGS, mark, steps } from '../src/universe/nightlife-beat';
import { LOOKS, lotsOf, pointsFor } from '../src/universe/nightlife-lots';
import { PLAYS, playFor } from '../src/universe/nightlife-plays';
import { Loop, order, ride, sled, steer } from '../src/universe/nightlife-race';
import { pusher, round } from '../src/universe/nightlife-ring';
import { GOODS, LAST, fair, fewest } from '../src/universe/nightlife-swap';
import { generateSystem } from '../src/universe/system';
import { Terrain } from '../src/universe/terrain';

describe('the house of games', () => {
  it('pays out exactly what it takes in at the pegs', () => { expect(PATHS.reduce((a, n) => a + n, 0)).toBe(256); expect(PAYS).toHaveLength(PATHS.length); expect(pegsWorth()).toBeCloseTo(1, 9); });
  it('has a lantern that is fair wherever one lets go of it', () => { for (const x of [1.5, 2, 5, 20]) { let n = 0; for (let i = 0; i < 100000; i++) if (burnsAt((i + 0.5) / 100000) >= x) n++; expect((n / 100000) * x).toBeCloseTo(1, 1); } });
});
describe('what is written down', () => {
  it('mends whatever it finds', () => { for (const bad of [undefined, null, {}, { n: NaN, p: -4, s: 'x' }, 7]) { const m = mendMark(bad as never); for (const v of Object.values(m)) expect(Number.isFinite(v)).toBe(true); expect(m.p).toBeGreaterThanOrEqual(0); } });
  it('puts somebody with enough points at the top, and somebody with none nearer the bottom', () => { const names = ['a', 'b', 'c', 'd', 'e', 'f', 'g'], m = mendMark({ s: 0 }); expect(placeOf(table(5, names, 5000, { ...m, p: 9999 }))).toBe(1); expect(placeOf(table(5, names, 5000, m))).toBeGreaterThan(4); expect(seasonOf(0)).toBe(0); });
});
describe('games with rules', () => {
  it('lets two equal pushers win about as often as one another, and ends', () => { let w = 0, n = 0; for (let i = 0; i < 200; i++) { const x = round(pusher(0, 1.6, 0.5), pusher(0, -1.6, 0.5), new Rng(i * 7 + 1)); if (x === null) n++; else if (x) w++; } expect(n).toBeLessThan(50); expect(w).toBeGreaterThan(50); expect(w).toBeLessThan(150); });
  it('has songs with steps in order that a good dancer gets full marks for', () => { for (const s of SONGS) { const l = steps({ ...s, seed: 3 }); expect(l.length).toBeGreaterThan(20); for (let i = 1; i < l.length; i++) expect(l[i]!.at).toBeGreaterThan(l[i - 1]!.at); expect(mark(l.length, 0, l.length)).toBe(100); } });
  it('gets six sleds round any track', () => { for (const seed of [1, 2, 3, 4]) { const L = new Loop(seed), r = new Rng(seed), all = Array.from({ length: 6 }, (_, i) => sled(i, 0.4 + i * 0.1, r)); let t = 0; while (t < 240 && all.some((o) => !o.done)) { t += 1 / 30; for (const o of all) ride(L, o, steer(L, o, all, r), all, 1 / 30, t); } expect(all.every((o) => o.done > 0 && Number.isFinite(o.u))).toBe(true); expect(order(all)).toHaveLength(6); } });
  it('can always swap a button for a boat, in five or six goes, with two to spare', () => { for (let i = 0; i < 300; i++) { const f = fair(i * 31 + 7, i % 5); expect(f.stalls).toHaveLength(10); expect(new Set(f.stalls.map((s) => s.has)).size).toBe(10); expect(fewest(f.stalls)).toBe(f.best); expect([5, 6]).toContain(f.best); expect(f.most).toBe(f.best + 2); for (const s of f.stalls) { expect(s.wants).not.toContain(s.has); expect(s.wants[0]).not.toBe(s.wants[1]); expect(s.wants).not.toContain(LAST); expect(GOODS[s.has]).toBeTruthy(); } } });
  it('sells five lots, two of them wrong, and the one who knows never bids on those', () => { for (let i = 0; i < 200; i++) { const l = lotsOf(i, 2); expect(l).toHaveLength(5); expect(new Set(l.map((q) => q.id)).size).toBe(5); expect(l.filter((q) => q.fake)).toHaveLength(2); expect(LOOKS).toBeLessThan(10); for (const q of l) { const w = ITEM[q.id]!.worth; expect(w).toBeGreaterThan(0); if (q.fake) expect(q.most[2]).toBe(0); else expect(q.most[2]).toBeLessThan(w); expect(pointsFor(q, w, w * 2, true)).toBeLessThan(10); } } });
});
describe('in real towns', () => {
  const towns: { L: CityLayout; S: ReturnType<CityLayout['scheme']> }[] = [], plays = new Set<string>();
  for (const f of FACTIONS.slice(0, 4)) for (const s of starsNear(f.seat, 50).slice(0, 5)) for (const d of generateSystem(s).planets) { if (!d.cities.length || d.type === 'city') continue; const L = new CityLayout(new Terrain(d), f.style), cu = cultureOf(d); for (const site of L.terrain.cities) towns.push({ L, S: L.scheme({ ...L.toCell(site.x, site.y, site.z), site }) }); for (let n = 0; n < PLAYS; n++) { const p = playFor(cu, 9, n); plays.add(p.title); for (const q of p.cues) { expect(q.right).toBeGreaterThanOrEqual(0); expect(q.right).toBeLessThan(q.options.length); expect(new Set(q.options).size).toBe(q.options.length); } } }
  it('has two to five in each, never two of a sort, always the same ones, and never on a plot that is spoken for', () => { const all = new Set<string>(); expect(towns.length).toBeGreaterThan(5); for (const { L, S } of towns) { const a = nightsOf(L, S); expect(a.length).toBeLessThanOrEqual(5); expect(new Set(a.map((n) => n.venue)).size).toBe(a.length); for (const n of a) { all.add(n.venue); const b = L.brief(n.face, n.cx, n.cy); expect(b?.kind).toBe('built'); expect(b?.zone).toBeFalsy(); expect(Math.hypot(...n.step)).toBeCloseTo(1, 5); } } expect(all.size).toBe(VENUE_IDS.length); });
  it('has four in the middle of a district of a city world', () => { let n = 0; for (const f of FACTIONS) for (const s of starsNear(f.seat, 60)) if (n < 2) for (const d of generateSystem(s).planets) { if (d.type !== 'city') continue; n++; const L = new CityLayout(new Terrain(d), f.style), q = L.toCell(0.3, 0.9, 0.2), a = nightsOf(L, L.scheme({ ...q, site: null })); expect(a.length).toBe(4); expect(a.every((v) => !L.brief(v.face, v.cx, v.cy)?.zone)).toBe(true); } expect(n).toBeGreaterThan(0); }, 60000);
  it('has more than one play', () => expect(plays.size).toBeGreaterThan(2));
});

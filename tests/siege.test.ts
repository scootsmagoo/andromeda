import { afterEach, describe, expect, it } from 'vitest';
import { Siege } from '../src/universe/siege';
import { cornerDir, faceSpan, warStreet } from '../src/universe/siegemap';
import { battleAt, callBattle, decide, freshWar, siegeOf, wage, atWar } from '../src/universe/war';
import { starsNear } from '../src/universe/galaxy';
import { generateSystem } from '../src/universe/system';
import { Terrain } from '../src/universe/terrain';
import { CityLayout } from '../src/universe/citylayout';
import { FACTIONS } from '../src/universe/civ';
import { War, theirs } from '../src/game/war';

afterEach(() => wage(null));
const run = (s: Siege, secs: number, n: readonly [number, number] | null) => { for (let t = 0; t < secs && s.over === null; t += 0.1) s.step(0.1, n && { i: s.goal(n[1] > n[0] ? 1 : 0), n }); };

describe('a battle for a town', () => {
  it('starts with the street divided and crossings taken in order', () => {
    const s = new Siege(4, 1); expect([s.held(0), s.held(1)]).toEqual([2, 2]);
    expect(s.goal(1)).toBe(2); expect(s.goal(0)).toBe(1); expect(s.brink(0)).toBe(2); expect(s.open(3, 1)).toBe(false);
    s.step(10, { i: 3, n: [0, 4] }); expect(s.points[3]!.owner).toBe(0);
  });
  it('turns a crossing to whoever has more people on it, and not when they are even', () => {
    const s = new Siege(4, 1), turned: number[][] = []; s.onTurn = (i, to) => turned.push([i, to]);
    for (let i = 0; i < 100; i++) s.step(0.1, { i: 2, n: [3, 3] }); expect(turned).toEqual([]);
    for (let i = 0; i < 70; i++) s.step(0.1, { i: 2, n: [0, 4] }); expect(turned).toEqual([[2, 1]]); expect(s.goal(1)).toBe(3);
  });
  it('is lost by whoever runs out of soldiers first', () => {
    const s = new Siege(3, 5); s.fell(0, 100); expect(s.over).toBe(1); const at = s.left[1]; s.fell(1, 100); expect(s.over).toBe(1); expect(s.left[1]).toBe(at);
  });
  it('ends by itself in minutes, not hours, either way', () => {
    const won = new Set<number>();
    for (let k = 0; k < 40; k++) { const s = new Siege(5, k); run(s, 3600, null); expect(s.over).not.toBeNull(); expect(s.t).toBeGreaterThan(180); expect(s.t).toBeLessThan(1500); won.add(s.over!); }
    expect(won.size).toBe(2);
  });
  it('can be settled at once when nobody stays to watch', () => { const s = new Siege(3, 5), r = s.finish(); expect([0, 1]).toContain(r); expect(s.finish()).toBe(r); });
});

const town = () => {
  for (const star of starsNear([-60_000, 0, -6000] as never, 60)) { const sys = generateSystem(star), front = sys.civ.faction && callBattle(star, sys.civ), at = front && siegeOf(front, sys); if (at) return { star, sys, at }; }
  throw new Error('no town to fight for');
};
describe('where and what for', () => {
  it('is a straight row of crossings, a block apart', () => {
    wage(freshWar()); const { at } = town(), T = new Terrain(at.planet), site = T.cities.find((c) => c.seed === at.city.seed)!, L = new CityLayout(T, FACTIONS[at.city.faction]!.style);
    for (const n of [3, 4, 5]) {
      const row = warStreet(L, site, n, 7)!; expect(row.length).toBe(n); expect(warStreet(L, site, n, 7)).toEqual(row);
      for (let i = 1; i < n; i++) { const a = cornerDir(L.N, row[i - 1]!), b = cornerDir(L.N, row[i]!), d = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) * L.R; expect(d).toBeGreaterThan(faceSpan(L) * 0.4); expect(d).toBeLessThan(faceSpan(L) * 1.6); }
    }
  });
  it('is not followed by another in the same town at once', () => {
    wage(freshWar(), () => 1000);
    for (const star of starsNear([-60_000, 0, -6000] as never, 40)) { const sys = generateSystem(star), f = battleAt(star, sys.civ); if (!siegeOf(f, sys)) continue; decide(f!, star, f!.b, 'town', true); expect(battleAt(star, generateSystem(star).civ)).toBeNull(); return; }
    throw new Error('no battle');
  });
  const war = () => { const w = freshWar(); wage(w); const { star, sys } = town(), told: string[] = []; let paid = 0; const W = new War({ p: { score: { battles: 0 } }, earn: (n: number) => { paid += n; }, regard: () => {} } as never, { star: () => star, sys: () => sys, say: (t) => told.push(t), announce: (t) => told.push(t), changed: () => told.push('changed'), store: () => {}, cheer: () => {} }); return { w, W, sys, told, paid: () => paid }; };
  it('gives the town, the system and the pay to whoever won', () => {
    const { w, W, sys, told, paid } = war(), B = W.meet()!; W.join(1); W.earn(50); B.siege.fell(0, 100); W.update(0.1);
    expect(sys.civ.faction!.id).toBe(B.at.comes); expect(told).toContain('Victory'); expect(told).toContain('changed'); expect(paid()).toBeGreaterThan(5000); expect(w.merit[B.at.comes]).toBeGreaterThan(100); expect(w.news[0]!.text).toContain(theirs(B.at.holds));
    const had = paid(); W.update(0.1); expect(paid()).toBe(had);
  });
  it('pays nothing to somebody who leaves without lifting a finger', () => {
    const { w, W, paid } = war(); W.meet(); W.join(0); W.leave(); expect(paid()).toBe(0); expect(w.won + w.lost).toBe(1); expect(W.live).toBeNull();
  });
  it('keeps merit when somebody resigns, and joins them to their side when they enlist', () => {
    const { w, W } = war(), B = W.meet()!; w.merit[B.at.comes] = 350; W.enlist(B.at.comes); expect(B.side).toBe(1); expect(W.rank).toBe(2); W.enlist(null); expect(W.rank).toBe(-1); expect(w.merit[B.at.comes]).toBe(350); expect(atWar()).toBe(w);
  });
});

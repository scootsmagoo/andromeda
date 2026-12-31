import { afterEach, describe, expect, it } from 'vitest';
import { FACTIONS, holdAt } from '../src/universe/civ';
import { starsNear } from '../src/universe/galaxy';
import { generateSystem, pristine } from '../src/universe/system';
import { ZONE, annex, atWar, battleAt, battlePay, decide, freshWar, gain, heldAt, lines, mendWar, rankFor, rankNow, RANKS, shove, siegeOf, wage } from '../src/universe/war';
import type { StarRef } from '../src/universe/types';
import type { Vec3 } from '../src/core/math';

const EDGE = [-60_000, 0, -6000] as unknown as Vec3;
const near = (): StarRef[] => starsNear(EDGE as never, 30).slice(0, 260);
const busy = (now = 0) => near().map((star) => { const sys = generateSystem(star), front = battleAt(star, sys.civ, now); return { star, sys, front, siege: siegeOf(front, sys) }; });
afterEach(() => wage(null));

describe('the war', () => {
  it('changes nothing until somebody declares it', () => {
    expect(atWar()).toBeNull();
    for (const s of near().slice(0, 40)) expect(generateSystem(s).civ.faction?.id).toBe(pristine(s).civ.faction?.id);
    expect(heldAt(EDGE as never)).toEqual(holdAt(EDGE as never));
  });
  it('leaves a patchwork along a border, with a town to fight over in many places', () => {
    wage(freshWar());
    const all = busy(), lived = all.filter((s) => s.sys.civ.faction), sides = new Set(lived.map((s) => s.sys.civ.faction!.id)), sieges = all.filter((s) => s.siege);
    expect(sides.size).toBeGreaterThan(1);
    expect(sieges.length).toBeGreaterThan(5);
    for (const { sys } of lived) { const by = sys.civ.faction!.id; for (const s of sys.civ.stations) expect(s.faction).toBe(by); for (const p of sys.planets) for (const c of p.cities) { expect(c.owner ?? c.faction).toBe(by); expect(c.faction).toBe(pristine(sys.star).civ.faction!.id); } if (sys.civ.rival) expect(sys.civ.rival.id).not.toBe(by); }
    for (const { siege } of sieges) expect(siege!.holds).not.toBe(siege!.comes);
  });
  it('moves the line when somebody wins, and the other way when they lose', () => {
    const w = freshWar(); wage(w);
    const was = gain(4, 0); shove(4, 0, 900);
    expect(gain(4, 0) - was).toBeCloseTo(900); expect(gain(0, 4)).toBeCloseTo(-gain(4, 0));
    const count = () => near().filter((s) => generateSystem(s).civ.faction?.id === 4).length;
    shove(0, 4, 3400); const few = count(); shove(4, 0, 5000);
    expect(count()).toBeGreaterThan(few);
    shove(4, 0, 1e9); expect(Math.abs(w.push['0-4']!)).toBeLessThanOrEqual(7000);
    expect(lines()[0]!.ly).toBeGreaterThanOrEqual(lines()[9]!.ly);
  });
  it('gives a system to whoever takes its town, for good', () => {
    const w = freshWar(); wage(w);
    const { star, siege } = busy().find((s) => s.siege)!, S = siege!;
    expect(decide(S.front, star, S.comes, 'town', true)).toBe(true);
    const now = generateSystem(star);
    expect(now.civ.faction!.id).toBe(S.comes); expect(now.civ.rival!.id).toBe(S.holds);
    expect(battleAt(star, now.civ, 0)).toBeNull();
    shove(S.holds, S.comes, 5000); expect(generateSystem(star).civ.faction!.id).toBe(S.comes);
    // The same again with the system already on the screen.
    const live = generateSystem(star); annex(live, S.holds); expect(live.civ.faction!.id).toBe(S.holds); expect(live.civ.rival!.id).toBe(S.comes);
    expect(live.planets.flatMap((p) => p.cities).every((c) => c.owner === S.holds)).toBe(true);
  });
  it('keeps those who defended it where they were', () => {
    wage(freshWar()); const { star, siege } = busy().find((s) => s.siege)!;
    expect(decide(siege!.front, star, siege!.holds, 'town', true)).toBe(false);
    expect(generateSystem(star).civ.faction!.id).toBe(siege!.holds);
  });
  it('drifts, but not so that anybody loses a night’s work', () => {
    wage(freshWar()); let most = 0;
    for (let t = 0; t < 40 * 3600; t += 1800) most = Math.max(most, Math.abs(gain(4, 0, t + 1800) - gain(4, 0, t)));
    expect(most).toBeGreaterThan(20); expect(most).toBeLessThan(ZONE / 3);
  });
  it('promotes people who turn up', () => {
    const w = freshWar(); expect(rankNow(w)).toBe(-1); w.side = 2; expect(rankNow(w)).toBe(0); w.merit[2] = 700; expect(RANKS[rankNow(w)]!.name).toBe('Sergeant'); expect(rankFor(1e9)).toBe(RANKS.length - 1);
    expect(battlePay(3, 100, true, 7)).toBeGreaterThan(battlePay(3, 100, true, 0)); expect(battlePay(1, 0, false, -1)).toBeGreaterThan(0);
  });
  it('reads any save', () => {
    for (const bad of [undefined, null, 7, 'war', [], { push: 3, held: { a: 1, b: { by: 9, at: 0 } }, done: [1], side: 12, merit: ['x', -4], news: [{}], known: { a: 'b' } }]) expect(mendWar(bad)).toEqual(freshWar());
    const w = freshWar(); w.side = 1; w.merit[1] = 40; w.push['0-1'] = 300; w.held['5'] = { by: 1, at: 9 }; w.done.push({ id: 'f1.2', won: 1 }); expect(mendWar(JSON.parse(JSON.stringify(w)))).toEqual(w);
    expect(FACTIONS.length).toBe(w.merit.length);
  });
});

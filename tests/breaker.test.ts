import { describe, expect, it } from 'vitest';
import { BURN, ENGINES, scarsOn, shotKey, whereIs } from '../src/universe/breaker';
import { distLy, encodeAddress } from '../src/universe/galaxy';
import { generateSystem, isGiant } from '../src/universe/system';

const START: [number, number, number] = [-20_500, 0, 25_800], first = ENGINES[0]!;
describe('the Quiet Engines', () => {
  it('begin with one close enough to hear about, and time to get there', () => {
    const w = whereIs(first, 0)!, p = generateSystem(w.star).planets[w.planet]!;
    expect(distLy(w.star.pos, START)).toBeLessThan(60);
    expect(w.fires).toBeGreaterThan(20 * 60);
    expect(p.cities.length).toBeGreaterThan(0);
  });
  it('keep to the schedule: solid worlds, a long charge, 25 to 40 minutes a stop', () => {
    for (const e of ENGINES) {
      let stop = -1, began = 0;
      for (let c = 0; c < 40_000; c += 20) {
        const w = whereIs(e, c)!;
        expect(w.t).toBeGreaterThanOrEqual(0);
        expect(w.t).toBeLessThanOrEqual(1);
        if (w.stop === stop) continue;
        const p = generateSystem(w.star).planets[w.planet]!;
        expect(isGiant(p)).toBe(false);
        expect(distLy(w.star.pos, e.beat)).toBeLessThan(e.leash);
        expect(encodeAddress(w.star)).not.toBe('64R-7PS-9PJ-0');
        if (stop > 40) { expect(c - began).toBeGreaterThan(25 * 60 - 40); expect(c - began).toBeLessThan(42 * 60); }
        stop = w.stop; began = c;
      }
    }
  });
  it('go where they said they would, and leave a mark that cools', () => {
    const w = whereIs(first, 100)!, hit = 100 + w.fires, on = (c: number) => scarsOn(w.star, w.planet, c);
    expect(on(hit)).toEqual([]);
    expect(on(hit + 20)[0]!.heat).toBeGreaterThan(1);
    expect(on(hit + 20)[0]!.size).toBeLessThan(on(hit + BURN)[0]!.size);
    expect(on(hit + 90_000).at(-1)!.heat).toBeLessThan(0.1);
    expect(on(hit + 20)[0]!.dir).toEqual(w.aim);
    const after = whereIs(first, hit + 1200)!;
    expect(after.star.seed).toBe(w.next.seed);
    expect(after.from.seed).toBe(w.star.seed);
  });
  it('have been at it for a long time already', () => {
    // Ask in any order: history does not depend on who looks first.
    const w = whereIs(first, 60_000)!, late = scarsOn(w.star, w.planet, 1e6);
    whereIs(first, 0);
    expect(scarsOn(w.star, w.planet, 1e6)).toEqual(late);
    expect(scarsOn(whereIs(first, 0)!.from, scarredPlanet(), 0).length).toBeGreaterThan(0);
    function scarredPlanet() { const s = whereIs(first, 0)!.from; return generateSystem(s).planets.findIndex((p) => scarsOn(s, p.id, 0).length); }
  });
  it('can be stopped, or put off one shot', () => {
    const w = whereIs(first, 0)!, hit = w.fires;
    const dead = { [first.id]: hit - 100 };
    expect(whereIs(first, hit - 101, dead)!.phase).toBe('charging');
    expect(whereIs(first, hit, dead)).toBeNull();
    expect(scarsOn(w.star, w.planet, hit + 500, dead)).toEqual([]);
    const spoilt = { [shotKey(first, w.stop)]: hit - 100 }, s = whereIs(first, hit + 5, spoilt)!;
    expect([s.phase, s.spoiled]).toEqual(['cooling', true]);
    expect(scarsOn(w.star, w.planet, hit + 500, spoilt)).toEqual([]);
    expect(whereIs(first, hit + 1500, spoilt)!.stop).toBeGreaterThan(w.stop);
    // Killed halfway through the burn, it leaves half a wound.
    const half = scarsOn(w.star, w.planet, hit + 500, { [first.id]: hit + 20 })[0]!, whole = scarsOn(w.star, w.planet, hit + 500)[0]!;
    expect(half.size).toBeLessThan(whole.size);
  });
});

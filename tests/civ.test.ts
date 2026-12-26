import { describe, expect, it } from 'vitest';
import { FACTIONS, capitalStars, holdAt } from '../src/universe/civ';
import { starsNear } from '../src/universe/galaxy';
import { generateSystem } from '../src/universe/system';

describe('peoples', () => {
  it('each have a capital in their own space, with a city world and somewhere to dock', () => {
    const seats = capitalStars();
    expect(seats.map((c) => c.faction.id).sort()).toEqual(FACTIONS.map((f) => f.id).sort());
    for (const { star, faction } of seats) {
      expect(holdAt(star.pos).faction?.id).toBe(faction.id);
      const sys = generateSystem(star);
      expect(sys.civ.faction?.id).toBe(faction.id);
      expect(sys.planets.some((p) => p.type === 'city')).toBe(true);
      expect(sys.civ.stations.length).toBeGreaterThan(0);
    }
  });
  it('settle the same way every time', () => {
    for (const { star } of capitalStars()) expect(generateSystem(star)).toEqual(generateSystem(star));
  });
  it('leave most of the galaxy wild, and settle some of what they hold', () => {
    const { star } = capitalStars()[0]!, near = starsNear(star.pos, 30).map(generateSystem);
    const lived = near.filter((s) => s.civ.stations.length || s.planets.some((p) => p.cities.length)).length;
    expect(lived).toBeGreaterThan(near.length * 0.1);
    let held = 0, all = 0;
    for (let x = -75_000; x <= 75_000; x += 5000) for (let z = -75_000; z <= 75_000; z += 5000) { all++; if (holdAt([x, 0, z]).faction) held++; }
    expect(held / all).toBeGreaterThan(0.05);
    expect(held / all).toBeLessThan(0.6);
  });
  it('build stations in open space', () => {
    for (const { star } of capitalStars()) for (const s of generateSystem(star).civ.stations)
      for (const p of generateSystem(star).planets)
        expect(Math.hypot(s.pos[0] - p.pos[0], s.pos[1] - p.pos[1], s.pos[2] - p.pos[2])).toBeGreaterThan(p.radius * 1.05 + s.radius);
  });
});

import { describe, expect, it } from 'vitest';
import { PASS, THRALE, CRAKE } from '../src/game/capital/moons/words';
import { HANDS, SAY, SUSPECTS, tibbSaw } from '../src/game/capital/moons/level-words';
import { metropole } from '../src/universe/capital';
import { BARS, BAR_HALF, BOB, CORE, DEEP, FLAT, HANG, MOONS, MOON_DEEDS, MOTORS, SLANT, TRENCH, UNDER, gapBob, gapFitting, gapSquare, isMoon, stations } from '../src/universe/capital/moons/plan';
import { CityLayout } from '../src/universe/citylayout';
import { DOMINION, capitalStars } from '../src/universe/civ';
import { strangeAt } from '../src/universe/strange';
import { generateSystem } from '../src/universe/system';
import { Terrain } from '../src/universe/terrain';

const star = capitalStars()[DOMINION]!.star, sys = generateSystem(star), d = sys.planets.find((p) => p.prime)!, S = stations(d.axis, d.radius), R0 = MOONS[0].r;
const len = (p: readonly number[]) => Math.hypot(...p), sub = (a: readonly number[], b: readonly number[]) => a.map((x, i) => x - b[i]!), dot = (a: readonly number[], b: readonly number[]) => a.reduce((n, x, i) => n + x * b[i]!, 0);
describe('the three moons', () => {
  it('hang where everybody in the Metropole can see them', () => {
    const L = new CityLayout(new Terrain(d), 'iron'), M = metropole(L)!, m = L.spot(M.face, M.x0 + 16, M.y0 + 16); expect(len(sub(m, UNDER))).toBeLessThan(1e-3);
    const me = UNDER.map((x) => x * d.radius); for (const p of S) { expect(len(p)).toBeCloseTo(HANG, -1); const way = sub(p, me), up = Math.asin(dot(way, UNDER) / len(way)) * 57.3; expect(up).toBeGreaterThan(20); expect(up).toBeLessThan(80); }
    // In a line, and well apart.
    const w = S.map((p) => { const q = sub(p, me), l = len(q); return q.map((x) => x / l); }), a = Math.acos(dot(w[0]!, w[1]!)), b = Math.acos(dot(w[1]!, w[2]!)), c = Math.acos(dot(w[0]!, w[2]!)); expect(a + b - c).toBeLessThan(1e-6); expect(a).toBeGreaterThan(0.25);
  });
  it('has the middle one on the sun’s way', () => {
    const l = len(d.pos), sun = d.pos.map((x) => -x / l), me = UNDER.map((x) => x * d.radius), way = sub(S[1], me), ax = d.axis, k = len(ax); expect(Math.abs(Math.asin(dot(way, ax) / len(way) / k) - Math.asin(dot(sun, ax) / k))).toBeLessThan(MOONS[1].r / len(way));
  });
  it('is in nobody’s way, whichever way round the planet is', () => {
    for (const s of sys.civ.stations.filter((q) => q.planet === d.id)) expect(Math.abs(len(sub(s.pos, d.pos)) - HANG)).toBeGreaterThan(120e3);
    for (const o of strangeAt(star, star)) if (o.def.id === 'parade') expect(Math.abs(len(sub(o.pos, d.pos)) - HANG)).toBeGreaterThan(120e3);
    for (const p of sys.planets) if (p.id !== d.id) expect(len(sub(p.pos, d.pos)) - p.radius).toBeGreaterThan(HANG * 1.2);
  });
  it('can be flown along, into and out of', () => {
    // Down the trench, over and under every bar between the way in and the last motor.
    for (let a = MOTORS[0]! - 0.34; a < MOTORS[3]!; a += 0.002) { let best = -1e9; for (let q = R0 - DEEP; q < R0 - 100; q += 50) best = Math.max(best, gapFitting(Math.sin(a) * q, 0, Math.cos(a) * q, SLANT.rest)); expect(best).toBeGreaterThan(200); }
    for (const b of BARS) { const q = (b.lo + b.hi) / 2; expect(gapFitting(Math.sin(b.a) * q, 0, Math.cos(b.a) * q, SLANT.rest)).toBeLessThan(0); } expect(BAR_HALF).toBeLessThan(TRENCH);
    // In between the slats once they are open, and not before.
    const way = (tilt: number) => { let wide = 1e9; for (let r = R0 * 1.1; r > R0 * (CORE + 0.1); r -= 100) { let g = -1e9; for (let la = 0.15; la < 0.6; la += 0.01) g = Math.max(g, gapFitting(Math.sin(2) * Math.cos(la) * r, Math.sin(la) * r, Math.cos(2) * Math.cos(la) * r, tilt)); wide = Math.min(wide, g); } return wide; }; expect(way(SLANT.wide)).toBeGreaterThan(700); expect(way(0.1)).toBeLessThan(150);
  });
  it('is solid where it looks solid', () => {
    expect(gapBob(0, 0, 0)).toBeLessThan(-20e3); expect(gapBob(0, -MOONS[1].r * 2.5, 0)).toBeGreaterThan(1000); expect(gapBob(MOONS[1].r + 500, 0, 0)).toBeGreaterThan(300); expect(BOB[0]![1]).toBeLessThan(-MOONS[1].r * 2);
    expect(gapSquare(0, 0, FLAT + 10)).toBeCloseTo(10); expect(gapSquare(0, 0, 0)).toBeLessThan(0); expect(gapFitting(0, 0, R0 * (CORE + 0.3), SLANT.rest)).toBeGreaterThan(3000); expect(gapFitting(0, 0, 0, 0.3)).toBeLessThan(0);
  });
  it('says what there is to do, plainly', () => {
    expect(new Set(MOON_DEEDS.map((q) => q.key)).size).toBe(6); for (const q of MOON_DEEDS) { expect(isMoon(q.plot)).toBe(true); expect(Math.sign(q.sway)).toBe(q.side === 'rising' ? -1 : 1); }
    const all = JSON.stringify([PASS, THRALE, CRAKE, SAY, HANDS, MOONS, MOON_DEEDS, SUSPECTS.map(tibbSaw)]); expect(all).not.toMatch(/—|\w'\w/); expect(SUSPECTS.every((s) => tibbSaw(s).split('.')[1]!.length > 0)).toBe(true);
  });
});

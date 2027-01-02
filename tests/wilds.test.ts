import { describe, expect, it } from 'vitest';
import { strangeStars, strangeAt } from '../src/universe/strange';
import { encodeAddress, starsNear } from '../src/universe/galaxy';
import { generateSystem } from '../src/universe/system';
import { WILD, WILD_BY, commonAt, isWild, nearestWild, wildAt, wildKey, wildStars, wildsNear, type WildId } from '../src/universe/wilds';
import { findHome } from '../src/game/game';

const home = findHome(), about = starsNear(home.pos, 14), far = (a: readonly number[], b: readonly number[]) => Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!);

describe('wild space', () => {
  it('has a home for every kind, one star each for those there is one of, and none on top of the lost places', () => {
    const at = wildStars(home), lost = new Set([...strangeStars(home).values()].map((s) => s.seed));
    for (const d of WILD) { const s = nearestWild(d.id, home, home); expect(s, d.id).toBeTruthy(); expect(wildAt(s!, home).some((q) => q.def.id === d.id), d.id).toBe(true); }
    const one = WILD.filter((d) => d.ly !== undefined); expect(at.size).toBe(one.length); expect(new Set([...at.values()].map((s) => s.seed)).size).toBe(one.length);
    for (const d of one) { const s = at.get(d.id)!, ly = far(s.pos, home.pos); expect(ly).toBeGreaterThan(d.ly! * 0.79); expect(ly).toBeLessThan(d.ly! * 1.4 + 4); expect(lost.has(s.seed)).toBe(false); }
  });
  it('gives a new game something to fly to at once, and everybody something', () => {
    expect(commonAt(home, home)).toEqual(['belt', 'whales', 'prix']); for (const s of about) expect(commonAt(s, home).length).toBeGreaterThan(0);
  });
  it('is clear of worlds, stations, the star and one another', () => {
    const stars = [...new Map([home, ...wildStars(home).values(), ...about].map((s) => [encodeAddress(s), s])).values()], bad: string[] = [];
    for (const star of stars) {
      const sys = generateSystem(star), l = wildAt(star, home).filter((q) => q.def.id !== 'deep'), lost = strangeAt(star, home);
      l.forEach((a, i) => {
        const say = (what: string, gap: number) => { if (gap < 0) bad.push(`${star.name}: ${a.def.id} ${what} ${Math.round(gap / 1e3)} km`); }, r = a.def.size;
        say('star', far(a.pos, [0, 0, 0]) - sys.starRadius - r);
        for (const p of sys.planets) say(p.name, far(a.pos, p.pos) - (p.ring ? p.ring.outer : p.radius) - r);
        for (const s of sys.civ.stations) say(s.name, far(a.pos, s.pos) - r - 5e3);
        for (const o of lost) say(o.def.id, far(a.pos, o.pos) - r - o.def.size);
        for (const o of l.slice(i + 1)) say(o.def.id, far(a.pos, o.pos) - r - o.def.size);
        expect(a.pos.every(Number.isFinite)).toBe(true); expect(sys.planets.some((p) => p.id === a.planet)).toBe(true); expect(a.reach).toBeGreaterThan(a.stand);
      });
    }
    expect(bad).toEqual([]);
  });
  it('is the same for everyone', () => { for (const s of about.slice(0, 12)) expect(wildAt(s, home)).toEqual(wildAt(s, home)); });
  it('has a deep sky for each giant, and keys that say which', () => {
    const s = about.find((q) => generateSystem(q).planets.filter((p) => p.type === 'gas' || p.type === 'icegiant').length > 1)!, l = wildAt(s, home), keys = l.map((q) => wildKey(q.def.id, q.planet));
    expect(l.filter((q) => q.def.id === 'deep').length).toBeGreaterThan(1); expect(new Set(keys).size).toBe(keys.length); expect(keys.every(isWild)).toBe(true);
  });
  it('finds the nearest of all of them a crumb at a time, and the same ones as asking for each', () => {
    for (const here of [home, about[9]!]) {
      let worst = 0; const got = new Map<WildId, string>(), gen = wildsNear(here, home, WILD.map((d) => d.id));
      for (;;) { const t = performance.now(), n = gen.next(); worst = Math.max(worst, performance.now() - t); if (n.done) break; if (n.value) got.set(n.value.spot.def.id, encodeAddress(n.value.star)); }
      expect(got.size).toBe(WILD.length); for (const d of WILD) expect(got.get(d.id), d.id).toBe(encodeAddress(nearestWild(d.id, here, home)!));
      expect(worst).toBeLessThan(120);
    }
  });
  it('says what each is, what to do and what it gives, in words fit to print', () => {
    for (const d of WILD) for (const t of [d.name, d.what, d.todo, d.rumour, d.gear.name, d.gear.does]) { expect(t.length).toBeGreaterThan(4); expect(t).not.toMatch(/['"—–]/); }
    expect(WILD_BY.belt.gear.wait).toBeGreaterThan(0);
  });
});

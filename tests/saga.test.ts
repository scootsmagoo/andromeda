import { describe, expect, it } from 'vitest';
import { ENGINES, scarsOn, whereIs } from '../src/universe/breaker';
import { capitalStars } from '../src/universe/civ';
import { HAND, HANDS, TRADE_NOTE, bunks, seekers } from '../src/universe/hands';
import { MODELS, prizeId } from '../src/universe/arms';
import * as S from '../src/universe/saga';
import { generateSystem } from '../src/universe/system';
import { stationPorts, type Port } from '../src/universe/trade';

const scenes: Record<string, S.Scene> = { call: S.CALL, meeting: S.MEETING, recorder: S.RECORDER, listen: S.LISTEN, bellCall: S.BELL_CALL, cousins: S.COUSINS, report: S.REPORT, lectern: S.LECTERN, ...Object.fromEntries(Object.entries(S.FAREWELL).map(([k, v]) => [`farewell ${k}`, v])) };

describe('the story', () => {
  it.each(Object.entries(scenes))('every line of "%s" can be reached, and it can be left', (_, scene) => {
    const seen = new Set(['start']), todo = ['start'];
    let ends = 0;
    while (todo.length) {
      const b = scene[todo.pop()!]!;
      expect(b.say.length).toBeGreaterThan(0);
      expect(b.say.length).toBeLessThanOrEqual(9);
      for (const s of b.say) {
        if (!s.to) { ends++; continue; }
        expect(scene[s.to], s.to).toBeDefined();
        if (!seen.has(s.to)) { seen.add(s.to); todo.push(s.to); }
      }
    }
    expect([...seen].sort()).toEqual(Object.keys(scene).sort());
    expect(ends).toBeGreaterThan(0);
  });
  it('marks what moves it along', () => {
    const does = (s: S.Scene) => new Set(Object.values(s).flatMap((b) => b.say.flatMap((x) => x.does ?? [])));
    expect(does(S.CALL)).toEqual(new Set(['begin']));
    expect(does(S.MEETING)).toEqual(new Set(['hunt']));
    expect(does(S.LISTEN)).toEqual(new Set(['heard']));
    expect(does(S.COUSINS)).toEqual(new Set(['open']));
    expect(does(S.REPORT)).toEqual(new Set(['door']));
    expect(does(S.LECTERN)).toEqual(new Set(['amend', 'silence', 'keep']));
  });
  it('has somewhere for the two of them to wait', () => {
    for (const c of capitalStars()) expect(stationPorts(generateSystem(c.star)).some((p) => p.kind !== 'city' && p.kind !== 'world'), c.star.name).toBe(true);
    expect(stationPorts(generateSystem(capitalStars().find((c) => c.faction.id === 3)!.star)).some((p) => p.kind === 'spire')).toBe(true);
  });
  it('stops the Engines firing once they have been asked', () => {
    for (const e of ENGINES) for (let t = 5000; t < 14000; t += 40) expect(whereIs(e, t, { peace: 5000 })!.phase === 'firing' && t > 5100, `${e.name} at ${t}`).toBe(false);
  });
  it('leaves old scars alone', () => {
    const e = ENGINES[0]!;
    let t = 0;
    while (whereIs(e, t)!.phase !== 'firing') t += 10;
    const w = whereIs(e, t)!, after = t + 200;
    expect(scarsOn(w.star, w.planet, after, { peace: after }).length).toBe(scarsOn(w.star, w.planet, after, {}).length);
  });
});

describe('people looking for a ship', () => {
  it('are all different, and have something to say', () => {
    expect(new Set(HANDS.map((h) => h.id)).size).toBe(HANDS.length);
    for (const h of HANDS) {
      expect(HAND[h.id]).toBe(h);
      expect(h.past.length).toBe(5);
      expect(h.hello.length).toBeGreaterThan(1);
      expect(Object.keys(h.says).length).toBeGreaterThan(1);
      expect(TRADE_NOTE[h.trade]).toBeTruthy();
    }
  });
  it('turn up at ports, never twice, never once hired', () => {
    const port: Port = stationPorts(generateSystem(capitalStars()[0]!.star))[0]!, met = new Set<string>();
    for (let t = 0; t < 200_000; t += 300) {
      const s = seekers(port, t, ['bran'], true);
      expect(new Set(s.map((h) => h.id)).size).toBe(s.length);
      s.forEach((h) => met.add(h.id));
    }
    expect(met.has('bran')).toBe(false);
    expect(met.size).toBe(HANDS.length - 1);
    for (let t = 0; t < 50_000; t += 300) expect(seekers(port, t, [], false).some((h) => h.id === 'kevin')).toBe(false);
  });
  it('need a bunk', () => {
    for (const m of MODELS) expect(bunks(m.id)).toBeGreaterThan(0);
    expect(bunks('needle')).toBe(1);
    expect(bunks('wayfarer')).toBe(3);
    expect(bunks(prizeId('gunship', 100, 1, 'abc-1'))).toBeGreaterThan(0);
  });
});

import { describe, expect, it } from 'vitest';
import { POWER, POWERS } from '../src/game/strange/powers';
import { cast, lift, napNow, sizeNow, spellOn } from '../src/game/strange/spell';
import { hearsay, odds, whichOdd } from '../src/game/strange/word';
import { encodeAddress, starsNear } from '../src/universe/galaxy';
import { STRANGE, STRANGE_BY, isStrange, strangeKey, type StrangeId } from '../src/universe/strange';

const home = starsNear([-20_500, 0, 25_800], 45).filter((s) => s.kind === 'G')[0]!, names = Object.fromEntries(STRANGE.map((d) => [d.id, POWER[d.id].name])) as Record<StrangeId, string>;

describe('the nine powers', () => {
  it('are one for each place, and every one works somewhere and charges in a reasonable time', () => {
    expect(POWERS.map((p) => p.id).sort()).toEqual(STRANGE.map((s) => s.id).sort());
    for (const p of POWERS) { expect(p.foot || p.ship, p.id).toBe(true); expect(p.wait).toBeGreaterThan(3); expect(p.wait).toBeLessThanOrEqual(180); expect(`${p.name}${p.does}`).not.toMatch(/\u2014/); expect(p.does.endsWith('.')).toBe(true); }
  });
  it('put a spell on anything and take it off again without a trace', () => {
    const o = {}; expect(sizeNow(o)).toBe(1); expect(napNow(o)).toBe(0);
    cast(o).size = 0.16; cast(o).nap = 0.5; expect(sizeNow(o)).toBe(0.16); expect(napNow(o)).toBe(0.5); lift(o); expect(spellOn(o)).toBeUndefined(); expect(sizeNow(o)).toBe(1);
  });
});
describe('finding the lost places', () => {
  it('lists all nine from anywhere, with where they are and how things stand', () => {
    const l = odds({ kitchen: ['been', 'over', 'gift'], house: ['been'] }, home, home); expect(l).toHaveLength(9);
    expect(l.find((o) => o.def.id === 'kitchen')).toMatchObject({ ly: 0, over: true, gift: true }); expect(l.find((o) => o.def.id === 'house')).toMatchObject({ been: true, over: false });
    expect(new Set(l.map((o) => encodeAddress(o.star))).size).toBe(9); for (const o of l) { expect(isStrange(o.key)).toBe(true); if (o.def.ly) expect(o.ly).toBeGreaterThan(0); }
    const far = l.find((o) => o.def.id === 'office')!.star, there = odds({}, far, home); expect(there.find((o) => o.def.id === 'office')!.ly).toBe(0); expect(there.find((o) => o.def.id === 'kitchen')!.ly).toBeGreaterThan(0);
  });
  it('has people talk only of places nobody has been to, nearest first', () => {
    const save: Record<string, string[]> = {}, first = hearsay(odds(save, home, home), 0)!; expect(first.odd.def.id).toBe('kitchen'); expect(first.line).toContain(STRANGE_BY.kitchen.rumour); expect(first.line).toContain('in this system');
    save.kitchen = ['been']; for (let n = 0; n < 6; n++) expect(hearsay(odds(save, home, home), n)!.odd.def.id).not.toBe('kitchen');
    for (const d of STRANGE) save[d.id] = ['been']; expect(hearsay(odds(save, home, home), 3)).toBeNull();
  });
  it('knows them by any name a person would type', () => {
    for (const [said, id] of [['kitchen', 'kitchen'], ['The Long Animal', 'animal'], ['yawn', 'sleeper'], ['the pocket watch', 'tuesday'], ['staff key', 'office'], ['other side', 'mirror'], ['six downs', 'house']] as const) expect(whichOdd(said, names), said).toBe(id);
    for (const s of ['', 'zz', 'potato']) expect(whichOdd(s, names)).toBeNull(); for (const d of STRANGE) expect(whichOdd(strangeKey(d.id).slice(4), names)).toBe(d.id);
  });
});

import { describe, expect, it } from 'vitest';
import { freshNowhere, mendNowhere } from '../src/game/radio-nowhere';
import { record, records, whichWild, wildsay, type WildPlace } from '../src/game/wilds/word';
import { A, BEEN, CALL, EVERY_LINE, OVER, WHO } from '../src/universe/nowhere';
import { WILD } from '../src/universe/wilds';

const place = (i: number, more: Partial<WildPlace> = {}): WildPlace => ({ def: WILD[i]!, key: `wild-${WILD[i]!.id}`, name: WILD[i]!.name, star: { name: 'Sorrel' } as WildPlace['star'], ly: i, been: false, over: false, gear: false, best: [], ...more });

describe('Radio Nowhere', () => {
  it('has plenty to say, and never the same thing twice in the book', () => {
    const l = EVERY_LINE(); expect(l.length).toBeGreaterThanOrEqual(200); expect(new Set(l).size).toBe(l.length);
  });
  it('is written properly', () => {
    const known = new Set(['a', 'wild', 'star', 'far', 'rumour', 'where', 'what', 'best', 'score', 'news', 'system', 'station', 'world', 'n', 'giant', 'ringed', 'ocean', 'molten', 'ice', 'toxic', 'desert', 'storm', 'belt', 'kills', 'crew', 'over', 'lost']);
    for (const t of EVERY_LINE()) {
      expect(t, t).not.toMatch(/['"—–]|\s\s|undefined/); expect(t.length, t).toBeLessThan(330); expect(t, t).toMatch(/[.?!”}]$/);
      for (const m of t.matchAll(/\{(\w+)\}/g)) expect(known.has(m[1]!), m[0]).toBe(true);
    }
  });
  it('has something to say of every wild thing, before and after', () => {
    for (const d of WILD) { expect(A[d.id], d.id).toBeTruthy(); expect(CALL[d.id].length, d.id).toBeGreaterThan(0); expect(BEEN[d.id], d.id).toBeTruthy(); expect(OVER[d.id].length, d.id).toBeGreaterThan(0); }
    expect(WHO.length).toBeGreaterThan(8);
  });
  it('remembers from a save in any state', () => {
    for (const x of [undefined, null, 7, 'x', [], {}]) expect(mendNowhere(x)).toEqual(freshNowhere());
    const m = mendNowhere({ met: true, n: -3, who: NaN, heard: [1, 'a', null], told: [2, 'over-belt'], best: { a: 1, b: 'x' }, hull: 4 });
    expect(m).toEqual({ met: true, n: 0, who: 0, known: false, heard: [1], told: ['over-belt'], best: { a: 1 }, hull: '' }); expect(mendNowhere(JSON.parse(JSON.stringify(m)))).toEqual(m);
  });
});

describe('word of wild space', () => {
  it('reads and writes records', () => {
    expect(records(['been', 'lap=61.3', 'high=12000', 'x=', 'over'])).toEqual([['lap', 61.3], ['high', 12000]]);
    expect(record('lap', 83.4)).toEqual({ name: 'Best lap', value: '1:23.4' }); expect(record('time', 59.98).value).toBe('1:00.0'); expect(record('high', 12000).name).toBe('Best score'); expect(record('high', 12000).value).toMatch(/12.?000/);
  });
  it('knows them by any name', () => {
    for (const d of WILD) for (const n of [d.id, d.name, d.name.toUpperCase(), d.gear.name]) expect(whichWild(n), n).toBe(d.id);
    expect(whichWild('')).toBeNull(); expect(whichWild('teapot')).toBeNull();
  });
  it('is passed on until somebody has been there', () => {
    const all = [place(0, { ly: 0 }), place(1), place(2, { been: true })];
    expect(wildsay(all, 0)!.line).toContain('in this system'); expect(wildsay(all, 1)!.line).toContain('Sorrel'); expect(wildsay(all, 2)!.place.def.id).toBe('belt');
    expect(wildsay([place(2, { been: true })], 5)).toBeNull(); expect(wildsay([], 0)).toBeNull();
  });
});

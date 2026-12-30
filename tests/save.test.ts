import { beforeEach, describe, expect, it } from 'vitest';
import { loadSave, mendKin, mendLaw, storeSave } from '../src/game/save';
import { freshPurse } from '../src/game/dealings';
import { freshLaw } from '../src/game/law';
import { freshKin } from '../src/universe/enclave-life';

const box = new Map<string, string>(), KEY = 'andromeda.save';
(globalThis as { localStorage?: unknown }).localStorage = { getItem: (k: string) => box.get(k) ?? null, setItem: (k: string, v: string) => void box.set(k, v) };
const put = (purse: Record<string, unknown>) => box.set(KEY, JSON.stringify({ v: 1, purse: { ...freshPurse(), credits: 777, ...purse } }));

describe('saves', () => {
  beforeEach(() => box.clear());
  it('from before there was any law or any kin come up with a clean slate', () => {
    put({}); const p = loadSave().purse;
    expect(p.credits).toBe(777); expect(p.law).toEqual(freshLaw()); expect(p.kin).toBeUndefined();
  });
  it('come back as they were put away', () => {
    const s = loadSave(); s.purse.law = { warrants: { a: { name: 'Selradan', owed: 2, fine: 90, what: { theft: 1 }, at: 40, alias: true } }, held: { town: 'a', name: 'Selradan', arms: ['pistol'] }, served: 2, purse: 30 };
    s.purse.kin = { mind: { veshi: 12 }, boosts: {}, plots: { x: { k: 'reed', t: 3, wet: true } }, lost: { q: 1 }, said: { veshi: ['gift'] }, last: { z: 4 } };
    storeSave(s); expect(loadSave()).toEqual(s);
  });
  it('with half of the new parts missing, or of the wrong kind, still load', () => {
    for (const bad of [null, 0, 'x', [], {}, { warrants: null, held: {}, served: null }, { warrants: { a: null, b: {}, c: 3 }, held: { town: 'a' } }]) { put({ law: bad }); expect(loadSave().purse.law).toEqual(freshLaw()); expect(mendLaw(bad)).toEqual(freshLaw()); }
    for (const bad of [null, 0, 'x', [], {}, { mind: null }, { boosts: { nosuch: 9 } }, { mind: { veshi: null }, plots: { a: null, b: {} }, said: { veshi: null }, last: 4 }]) { put({ kin: bad }); loadSave(); expect(mendKin(bad)).toEqual(freshKin()); }
    expect(mendLaw({ warrants: { a: { owed: 1 } } }).warrants.a).toEqual({ name: 'this town', owed: 1, fine: 0, what: {}, at: 0 });
  });
});

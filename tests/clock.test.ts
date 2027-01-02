import { beforeEach, describe, expect, it, vi } from 'vitest';

/** The worlds turn on from where they were: morning, feasts and weather do not start again because the page did. */
describe('the clock in a save', () => {
  const box = new Map<string, string>();
  beforeEach(() => { box.clear(); vi.stubGlobal('localStorage', { getItem: (k: string) => box.get(k) ?? null, setItem: (k: string, v: string) => void box.set(k, v), removeItem: (k: string) => void box.delete(k) }); });
  const load = async (raw: unknown) => { const { loadSave, storeSave } = await import('../src/game/save'); const s = loadSave(); storeSave(s); const [k] = [...box.keys()]; box.set(k!, JSON.stringify(raw)); return loadSave(); };
  it('is kept', async () => { expect((await load({ v: 1, time: 5e4 })).time).toBe(5e4); });
  it('starts from the time played in a save that has none, and from nothing in a broken one', async () => {
    expect((await load({ v: 1, purse: { clock: 900 } })).time).toBe(900); expect((await load({ v: 1, time: 'noon' })).time).toBe(0); expect((await load({ v: 1, time: -5 })).time).toBe(0);
  });
});

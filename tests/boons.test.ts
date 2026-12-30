import { describe, expect, it } from 'vitest';
import { BOONS, CLOTH, FRIEND, KNOWN, boonCost, boonOff, clothBids, nameCost } from '../src/universe/enclave-boons';
import { BOOSTS, LIFE, regardOf } from '../src/universe/enclave-life';
import { ITEM } from '../src/universe/items';
import { Law } from '../src/game/law';
import { PEOPLE_IDS } from '../src/universe/peoples';
import * as THREE from 'three';

describe('what each people does for somebody they know', () => {
  it('is eight different things, each with somebody there to see to it', () => {
    expect(new Set(PEOPLE_IDS.map((p) => BOONS[p].id)).size).toBe(8); expect(new Set(PEOPLE_IDS.map((p) => BOONS[p].does)).size).toBe(8);
    for (const p of PEOPLE_IDS) { const b = BOONS[p]; expect(LIFE[p].residents.some((r) => r.id === b.by), p).toBe(true); for (const s of [b.label, b.does, b.offer, b.done]) expect(s).not.toMatch(/[—]|[!]{2}/); }
  });
  it('is for people who are known, and free to a friend', () => {
    expect(regardOf(KNOWN)).toBe('known'); expect(regardOf(FRIEND)).toBe('friend');
    for (const p of PEOPLE_IDS) { const b = BOONS[p]; expect(boonOff(b, KNOWN - 1, 1e9, 1e6)).toBeTruthy(); expect(boonOff(b, KNOWN, 1e9, 1e6)).toBeUndefined(); expect(boonCost(b, FRIEND, 500)).toBe(0); expect(boonOff(b, FRIEND, 1e9, 0)).toBeUndefined(); if (b.cost) expect(boonOff(b, KNOWN, 1e9, b.cost - 1)).toBe('Not enough credits'); if (b.rest) expect(boonOff(b, FRIEND, b.rest - 1, 1e6)).toMatch(/minute/); }
  });
  it('pays over the odds behind the cloth', () => { const id = Object.keys(ITEM)[0]!, b = clothBids({ [id]: 3, nonsense: 2 }); expect(b.length).toBe(1); expect(b[0]!.pay).toBe(Math.round(ITEM[id]!.worth * 3 * CLOTH)); expect(clothBids({})).toEqual([]); });
  it('costs less than the fine it wipes out, if the fine is worth the trouble', () => { for (const f of [600, 1500, 5000]) expect(BOONS.unowned.cost + nameCost(f)).toBeLessThan(f); });
  it('hushes witnesses but not officers, and hides somebody without forgetting them', () => {
    const store = { warrants: {}, held: null, served: 0 }, L = new (Law as never as new (s: () => unknown) => Law)(() => store), p = new THREE.Vector3(1, 2, 3);
    L.visit({ key: 'a', name: 'A', order: 0.5 } as never); L.update(0.1, 1, p, 1);
    L.witnesses = () => [{ who: null, secs: 4 }]; L.mum = true; L.report('murder', p); expect(L.calls).toBe(0); L.mum = false; L.report('murder', p); expect(L.calls).toBe(1);
    L.mum = true; L.witnesses = () => [{ who: null, secs: 0 }]; L.report('murder', p); L.report('murder', p); expect(L.level).toBeGreaterThan(1);
    L.spot(p); expect(L.state).toBe('chase'); expect(L.hide()).toBe(true); expect(L.level).toBe(0); expect(L.warrant).toBeTruthy(); expect(L.hide()).toBe(false); L.clear(); expect(L.warrant).toBeNull();
  });
  it('wears off by the clock', () => { for (const b of ['honed', 'mum', 'glide'] as const) expect(BOOSTS[b].secs).toBeGreaterThan(60); });
});

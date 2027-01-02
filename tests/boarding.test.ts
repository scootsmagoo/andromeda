import { describe, expect, it } from 'vitest';
import { Dealings, freshPurse } from '../src/game/dealings';
import { menace, welcomes } from '../src/game/hail';
import type { SaveData } from '../src/game/save';
import { MODELS, modelOf, prizeId, resale, tooBig } from '../src/universe/arms';
import type { Port } from '../src/universe/trade';

const port = (kind: Port['kind']): Port => ({ id: 'x/s0', key: 's0', star: 'x', system: 'X', pos: [0, 0, 0], name: 'Port', faction: 0, seed: 5, kind, souls: 100 });
const make = () => {
  const said: string[] = [], swaps: boolean[] = [], d = new Dealings({ purse: freshPurse() } as SaveData, (t) => said.push(t), () => {});
  d.onShip = (s) => swaps.push(s);
  return { d, said, swaps };
};
const ship = (o = {}) => ({ id: 't4', cls: 'freighter' as const, side: 0, hull: 500, hullMax: 500, shield: 200, role: 'freight' as const, hostile: false, ...o });

describe('talking a ship to a stop', () => {
  it('takes a bigger stick for warships and pirates, and a smaller one once they are hurt', () => {
    const me = make().d.stats;
    expect(menace(me, ship({ hull: 100, shield: 0 }))).toBeGreaterThan(menace(me, ship()));
    expect(menace(me, ship({ side: 100 }))).toBeLessThan(menace(me, ship()));
    expect(menace(me, ship({ cls: 'capital' }))).toBeLessThan(menace(me, ship()));
    expect(menace(me, ship())).toBeLessThan(1);
    const { d } = make();
    d.p.ships.palatine = d.fitout;
    d.p.ship = 'palatine';
    expect(menace(d.stats, ship())).toBeGreaterThan(1);
  });
  it('is not needed with friends', () => {
    expect(welcomes(ship(), 0)).toBe(true);
    expect(welcomes(ship(), -40)).toBe(false);
    expect(welcomes(ship({ role: 'patrol' }), 0)).toBe(false);
    expect(welcomes(ship({ side: 100 }), 100)).toBe(false);
    expect(welcomes(ship({ hostile: true }), 100)).toBe(false);
  });
});

describe('ships that used to be somebody else’s', () => {
  const id = prizeId('courier', 0, 1, 'a1'), big = prizeId('hauler', 2, 0, 'b2');
  it('become the ship being flown, scars, cargo and all', () => {
    const { d, swaps } = make();
    expect(d.seize(id, 0.4, [{ good: 'tea', n: 5 }, { good: 'ore', n: 400 }])).toEqual({ cramped: false, kept: d.room });
    expect(d.p.ship).toBe(id);
    expect(d.fitout.hull).toBeCloseTo(0.4);
    expect(d.used).toBe(d.room);
    expect(swaps).toEqual([true]);
    expect(d.p.score.prizes).toBe(1);
  });
  it('are flown whether or not what the player carries fits', () => {
    const { d } = make();
    d.p.hold = 1;
    d.stow('ore', d.room);
    const small = prizeId('shuttle', 0, 0, 's');
    const had = d.used;
    expect(d.seize(small, 1, [{ good: 'tea', n: 3 }])).toEqual({ cramped: true, kept: 0 });
    expect(d.p.ship).toBe(small);
    expect(d.used).toBe(had);
  });
  it('sell once, at a port, and never from under the player', () => {
    const { d } = make(), was = d.p.credits;
    d.seize(id, 1, []);
    d.sellShip(id);
    expect(d.p.ships[id]).toBeDefined();
    d.port = port('ring');
    d.sellShip(id);
    expect(d.p.ships[id]).toBeDefined();
    d.fly('wayfarer');
    d.sellShip(id);
    d.sellShip(id);
    expect(d.p.ships[id]).toBeUndefined();
    expect(d.p.credits - was).toBe(resale(id));
    d.sellShip('wayfarer');
    expect(d.p.ships.wayfarer).toBeDefined();
  });
  it('stay in space if they are too big to land', () => {
    const { d } = make();
    d.p.ships[big] = { ...d.fitout };
    d.port = port('city');
    expect(d.whyNotFly(big)).toMatch(/station/i);
    d.port = port('ring');
    expect(d.whyNotFly(big)).toBeNull();
    expect([tooBig(big), tooBig(id), tooBig('palatine')]).toEqual([true, false, false]);
  });
  it('are never a way to buy low and sell high', () => {
    for (const m of MODELS) expect(resale(m.id)).toBeLessThanOrEqual(m.cost);
    expect(modelOf(id).length).toBe(39);
  });
});

describe('the armourer', () => {
  it('wants paying, once', () => {
    const { d } = make();
    d.port = port('ring');
    expect(d.buyArm('carbine')).toBe(false);
    d.p.credits = 5000;
    expect(d.buyArm('carbine')).toBe(true);
    expect(d.buyArm('carbine')).toBe(false);
    expect(d.p.credits).toBe(1800);
    expect(d.p.arms).toEqual({ owned: ['sidearm', 'carbine'], current: 'carbine' });
  });
});

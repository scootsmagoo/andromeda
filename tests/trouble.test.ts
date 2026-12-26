import { describe, expect, it } from 'vitest';
import { Dealings, freshPurse } from '../src/game/dealings';
import type { SaveData } from '../src/game/save';
import { MODEL, MODELS } from '../src/universe/arms';
import { capitalStars } from '../src/universe/civ';
import { encodeAddress } from '../src/universe/galaxy';
import { generateSystem } from '../src/universe/system';
import { neighbours, stationPorts } from '../src/universe/trade';
import { HUNT, WATCH, bountiesAt, frontAt, lonelySpot } from '../src/universe/trouble';

const seat = capitalStars()[0]!.star, sys = generateSystem(seat), ports = stationPorts(sys), far = neighbours(seat), here = { star: encodeAddress(seat), system: seat.name };
const setup = (credits = 5e6) => {
  const said: string[] = [], purse = freshPurse();
  purse.credits = credits;
  const d = new Dealings({ purse } as SaveData, (t) => said.push(t), () => {});
  d.arrive(seat, encodeAddress(seat), ports);
  d.berth(ports[0]!);
  return { d, purse, said };
};

describe('trouble', () => {
  it('posts the same bounties to everyone, and new ones later', () => {
    const at = (clock: number) => bountiesAt(ports[0]!, clock, here, far);
    expect(at(10)).toEqual(at(HUNT - 1));
    expect(at(10).map((b) => b.id)).not.toEqual(at(HUNT + 1).map((b) => b.id));
    for (let e = 0; e < 40; e++) {
      const list = at(e * HUNT);
      expect(list[0]!.ly).toBe(0);
      expect(list[0]!.level).toBe(1);
      for (const b of list) expect(b.pay).toBeGreaterThan(700 * b.level);
    }
  });
  it('has battles now and then, but not always', () => {
    let on = 0;
    for (let e = 0; e < 400; e++) {
      const f = frontAt(seat, sys.civ, e * WATCH + 5);
      if (!f) continue;
      on++;
      expect(f.a).not.toBe(f.b);
      expect(f.until).toBeGreaterThan(e * WATCH + 5);
    }
    expect(on).toBeGreaterThan(40);
    expect(on).toBeLessThan(300);
  });
  it('meets well away from worlds and stations', () => {
    for (let k = 0; k < 60; k++) {
      const { pos } = lonelySpot(sys.planets, sys.civ.stations, sys.starRadius, k * 7919);
      expect(pos.every(Number.isFinite)).toBe(true);
      expect(Math.hypot(...pos)).toBeGreaterThan(sys.starRadius * 1.5);
      for (const s of sys.civ.stations) expect(Math.hypot(pos[0] - s.pos[0], pos[1] - s.pos[1], pos[2] - s.pos[2])).toBeGreaterThan(15_000);
    }
  });
});

describe('the shipyard', () => {
  it('sells every ship once, at its price', () => {
    const { d, purse } = setup();
    for (const m of MODELS) {
      if (purse.ships[m.id]) continue;
      const was = purse.credits;
      d.buyShip(m.id, 'Second Wind');
      expect(was - purse.credits, m.id).toBe(m.cost);
      d.buyShip(m.id);
      expect(was - purse.credits, m.id).toBe(m.cost);
    }
    expect(purse.flag?.name).toBe('Second Wind');
    expect(purse.ship).not.toBe('sovereign');
  });
  it('does not sell on credit, or in open space', () => {
    const poor = setup(100);
    poor.d.buyShip('needle');
    poor.d.upgrade('shield');
    expect(poor.purse.credits).toBe(100);
    expect(poor.purse.ship).toBe('wayfarer');
    const away = setup();
    away.d.berth(null);
    away.d.buyShip('needle');
    expect(away.purse.credits).toBe(5e6);
  });
  it('makes each upgrade count, up to the last', () => {
    const { d } = setup();
    for (const id of ['shield', 'armour', 'engine', 'reactor', 'rack'] as const) {
      let n = 0;
      while (d.upgradeCost(id) !== null && n < 20) {
        const was = { ...d.stats };
        d.upgrade(id);
        const now = d.stats;
        expect(now.hull + now.shield + now.energy + now.missiles + now.speed).toBeGreaterThan(was.hull + was.shield + was.energy + was.missiles + was.speed);
        n++;
      }
      expect(n).toBeGreaterThan(2);
      expect(n).toBeLessThan(6);
    }
  });
  it('will not strand cargo in a smaller ship', () => {
    const { d, purse } = setup();
    d.buyShip('drayhorse');
    purse.cargo.ore = { n: MODEL.needle.hold + 60, paid: 0 };
    d.buyShip('needle');
    expect(purse.ship).toBe('drayhorse');
    expect(d.whyNotFly('needle')).toBeTruthy();
  });
  it('pays a bounty once and takes the cargo when the ship is lost', () => {
    const { d, purse } = setup(1000);
    const b = d.wanted()[0]!;
    d.hunt(b);
    expect(d.wanted().some((q) => q.id === b.id)).toBe(false);
    d.claim(b);
    expect(purse.credits).toBe(1000 + b.pay);
    purse.cargo.ore = { n: 3, paid: 0 };
    expect(d.lose()).toBeLessThanOrEqual(purse.credits);
    expect(d.used).toBe(0);
  });
});

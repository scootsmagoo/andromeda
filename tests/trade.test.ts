import { describe, expect, it } from 'vitest';
import { Dealings, freshPurse } from '../src/game/dealings';
import type { SaveData } from '../src/game/save';
import { capitalStars } from '../src/universe/civ';
import { encodeAddress } from '../src/universe/galaxy';
import { generateSystem } from '../src/universe/system';
import { GOOD, GOODS, deals, jobsAt, neighbours, quote, stationPorts, stockOf } from '../src/universe/trade';

const seat = capitalStars()[0]!.star, ports = stationPorts(generateSystem(seat)), far = neighbours(seat);
const setup = () => {
  const said: string[] = [], purse = freshPurse();
  const d = new Dealings({ purse } as SaveData, (t) => said.push(t), () => {});
  d.arrive(seat, encodeAddress(seat), ports);
  return { d, purse, said };
};

describe('trade', () => {
  it('finds plenty of ports at a capital and next door', () => {
    expect(ports.length).toBeGreaterThan(5);
    expect(far.length).toBeGreaterThan(3);
    expect(new Set([...ports, ...far.flatMap((n) => n.ports)].map((p) => p.id)).size).toBe(ports.length + far.reduce((n, x) => n + x.ports.length, 0));
  });
  it('never pays for buying and selling on the spot', () => {
    for (const p of ports) for (const g of GOODS) for (const n of [1, 5, 40]) for (const edge of [-0.08, 0, 0.03]) {
      const cost = quote(p, g, n, true, 100, 0, edge), back = quote(p, g, n, false, 100, -n, edge);
      expect(back, `${p.name} ${g.id} ${n}`).toBeLessThanOrEqual(cost);
    }
  });
  it('has a worthwhile run between ports of one system', () => {
    let best = 0;
    for (const a of ports) for (const b of ports) for (const g of GOODS) if (g.kind !== 'hot' && stockOf(a, g) >= 10) best = Math.max(best, quote(b, g, 10, false, 0) / quote(a, g, 10, true, 0));
    expect(best).toBeGreaterThan(1.25);
    expect(best).toBeLessThan(4);
  });
  it('buys and sells within the hold, stock and purse', () => {
    const { d, purse } = setup();
    d.berth(ports[0]!);
    for (const g of GOODS) d.buy(g, 1000);
    expect(d.used).toBeLessThanOrEqual(d.room);
    expect(purse.credits).toBeGreaterThanOrEqual(0);
    for (const g of GOODS) d.sell(g, 1000);
    for (const id in purse.cargo) expect(deals(ports[0]!, GOOD[id]!)).toBe(false);
  });
  it('offers work that can be taken, carried and paid', () => {
    const { d, purse } = setup();
    d.berth(ports[0]!);
    const job = d.board().find((j) => !d.whyNot(j) && ports.some((p) => p.id === j.to.id))!;
    expect(job).toBeTruthy();
    d.take(job);
    expect(d.used).toBe(job.units);
    expect(d.board().some((j) => j.id === job.id)).toBe(false);
    d.berth(ports.find((p) => p.id === job.to.id)!);
    expect(purse.credits).toBe(600 + job.pay);
    expect(purse.jobs).toHaveLength(0);
  });
  it('always has a small job on the board, never to the same port', () => {
    for (const p of ports) for (let e = 0; e < 20; e++) {
      const jobs = jobsAt(p, e * 900, ports, far);
      expect(jobs.length).toBeGreaterThan(3);
      expect(jobs.some((j) => j.units <= 16)).toBe(true);
      for (const j of jobs) expect(j.to.id).not.toBe(p.id);
    }
  });
  it('lets a patrol take exposed contraband but not what is in the locker', () => {
    for (const locker of [0, 1]) {
      const { d, purse } = setup();
      purse.locker = locker;
      purse.cargo.relics = { n: 6, paid: 3000 };
      const by = { name: 'Patrol', pos: {} } as never;
      const s = { traffic: { contacts: [by], intercept: () => by, standDown() {} } as never, pos: { distanceTo: () => 200 }, flying: true, pulsing: false, settled: 0, watched: true };
      for (let t = 0; t < 900; t++) d.update(0.5, s);
      if (locker) expect(purse.cargo.relics?.n).toBe(6);
      else expect(purse.cargo.relics).toBeUndefined();
    }
  });
  it('hidden space holds only hot cargo', () => {
    const { d, purse } = setup();
    purse.locker = 1;
    expect(d.freeFor({ kind: 'raw' })).toBe(16);
    expect(d.freeFor({ kind: 'hot' })).toBe(22);
    purse.cargo.relics = { n: 10, paid: 1 };
    expect(d.freeFor({ kind: 'raw' })).toBe(12);
    expect(d.freeFor({ kind: 'hot' })).toBe(12);
  });
  it('membership needs a reason and works at the right port', () => {
    const { d, purse } = setup();
    d.port = ports[0]!;
    d.join(0);
    expect(purse.group).toBeNull();
    purse.standing[0] = 5;
    d.join(0);
    expect(purse.group?.id).toBe(0);
    d.join(1);
    expect(purse.group?.id).toBe(0);
  });
});

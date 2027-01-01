import { describe, expect, it } from 'vitest';
import type { PlanetBody } from '../src/render/planet';
import type { Ctx } from '../src/game/field';
import { Trade, economyOf, ledgerOf, settleBet } from '../src/game/steads/economy';
import { starsNear } from '../src/universe/galaxy';
import { explorable } from '../src/universe/sites';
import { generateSystem } from '../src/universe/system';
import { Terrain } from '../src/universe/terrain';
import type { Ware } from '../src/universe/economy';

/** What takes a player an evening to come to: a wager won and lost, a famine ended, a corner made. At a real world's counters, with nobody at the keys. */
const def = starsNear([24000, 30, 9000], 40).flatMap((s) => generateSystem(s).planets).find((p) => explorable(p) && p.type === 'terran')!;
const body = { def, terrain: new Terrain(def) } as unknown as PlanetBody, E = economyOf(body, true)!;
const life = () => {
  const bags: Record<string, unknown> = {}, p = { clock: 9000, credits: 50000, cargo: {}, beasts: { list: [] }, standing: {} as Record<number, number> }, said: string[] = [], quiet = new Proxy({}, { get: () => () => {} });
  const c = { star: 7, time: 0, near: {}, parked: { distanceTo: () => 0 }, riding: null, audio: quiet, war: { clashes: [] }, deals: { p, free: 500, earn: (n: number) => { p.credits += n; }, has: () => false, regard: () => {} }, bag: (k: string, f: () => unknown) => (bags[k] ??= f()), keep: () => {}, say: (t: string) => said.push(t), done: () => {} } as unknown as Ctx;
  const at = (h = E.homes[0]!) => new Trade(c, body, E, h, (t) => said.push(t.title)), hold = (t: Trade, w: Ware, n: number) => { const l = ((bags.trade as { load: Record<string, Record<string, unknown>> }).load.ship ??= {}); l[t.key(w)] = { n, paid: n * w.base, name: w.name, base: w.base, from: 'W' }; };
  return { c, p, said, at, hold };
};
describe('an evening’s trading', () => {
  it('a wager is won by bringing things, not by selling one of them over and over', () => {
    const { at, hold, p, said } = life(), t = at(); t.L.rival.stage = 3; const d = t.dare!; t.bet(); expect(t.L.rival.bet!.n).toBe(d.n); const u = at(d.home);
    hold(u, d.ware, 1); for (let i = 0; i < d.n + 3; i++) { u.sell(d.ware, 1); u.buy(d.ware, 1); } expect(t.L.rival.won).toBe(0); expect(t.L.rival.bet!.got).toBeLessThan(2);
    const was = p.credits; hold(u, d.ware, d.n); u.sell(d.ware, d.n); expect(t.L.rival).toMatchObject({ won: 1, bet: null, stage: 3 }); expect(p.credits).toBeGreaterThan(was + d.stake); expect(said.length).toBeGreaterThan(3);
    const e = at().dare!; at().bet(); const v = at(e.home); hold(v, e.ware, e.n); v.give(e.ware, e.n); expect(v.L.rival.stage).toBe(8); v.partner(true); expect(v.L.rival.stage).toBe(9);
  });
  it('a wager forgotten about is lost, once, and takes no more than there is', () => { const { at, c, p } = life(), t = at(); t.L.rival.stage = 3; t.bet(); p.credits = 40; p.clock += 1300; settleBet(c, body, () => {}); settleBet(c, body, () => {}); expect(t.L.rival).toMatchObject({ lost: 1, bet: null }); expect(p.credits).toBe(0); });
  it('a famine ends when enough has come, and is thanked for once', () => {
    const { at, hold, c, p } = life(); let x = null; for (let i = 0; i < 60 && !x; i++) { p.clock = 9000 + i * 300; x = at().E.crisis(at().now, ledgerOf(c, body)); } const t = at(x!.home!), w = E.wares.find((q) => x!.cls!.includes(q.cls))!; expect(t.crisis).toBeTruthy();
    hold(t, w, 1); for (let i = 0; i < x!.want! + 2; i++) { t.sell(w, 1); t.buy(w, 1); } expect(t.L.thanks[t.h.id]).toBeUndefined();
    hold(t, w, x!.want! + 4); t.give(w, x!.want!); expect(t.L.thanks[t.h.id]).toBe(1); t.give(w, 2); expect(t.L.thanks[t.h.id]).toBe(1);
  });
  it('a corner lifts the price, pays, and lets go', () => {
    const { at, hold, p } = life(), t = at(), w = E.wares.find((q) => !E.makes(t.h).includes(q))!, n = Math.ceil(Math.max(30, E.supply(w)) * 0.6), was = t.bid(w); hold(t, w, n + 1); t.sell(w, 1); expect(t.L.corner[w.id]).toBeDefined();
    p.clock += 900; const up = t.bid(w); expect(up).toBeGreaterThan(was); expect(up).toBeLessThan(was * 6); t.sell(w, n); expect(t.L.corner[w.id]).toBeUndefined();
  });
  it('standing with the carriers is not to be had by turning one sack over', () => { const { at, hold } = life(), t = at(), w = t.E.wares.find((q) => t.stock(q) > 5)!; t.L.guild = 0; hold(t, w, 1); t.sell(w, 1); const g = t.L.guild; for (let i = 0; i < 30; i++) { t.buy(w, 1); t.sell(w, 1); } expect(t.L.guild).toBe(g); });
});

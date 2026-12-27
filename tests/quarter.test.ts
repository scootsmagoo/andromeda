import { describe, expect, it } from 'vitest';
import { CityLayout } from '../src/universe/citylayout';
import { FACTIONS, capitalStars } from '../src/universe/civ';
import { clash, into, outof, outside, placed, seat, shove, SHAPE } from '../src/universe/colonyplan';
import type { Colony } from '../src/universe/colony';
import { FAVOURS, endOf, noteOf, offers } from '../src/universe/favours';
import { starsNear } from '../src/universe/galaxy';
import { QUARTER, SCRIPT, TRADES, planQuarter, type Trade } from '../src/universe/quarter';
import { generateSystem } from '../src/universe/system';
import { Terrain } from '../src/universe/terrain';
import { GOOD } from '../src/universe/trade';

const flat = () => 0;
const capital = generateSystem(capitalStars()[1]!.star).planets.find((p) => p.type === 'city')!;
const layouts = [new CityLayout(new Terrain(capital), 'clean'), ...FACTIONS.flatMap((f) => starsNear(f.seat, 90).flatMap((s) => generateSystem(s).planets).filter((p) => p.cities.length).slice(0, 4).map((p) => new CityLayout(new Terrain(p), f.style)))];

describe('the old quarter', () => {
  it('stands beside the port of every city, on open ground', () => {
    for (const L of layouts) {
      const c = L.terrain.cities[0] ?? { x: 0.6, y: 0, z: 0.8 }, q = L.quarter(c.x, c.y, c.z, 14_000);
      expect(q).toBeTruthy();
      expect(q!.vols).toHaveLength(0);
      const pad = L.pad(...q!.dir, 600);
      expect(pad).toBeTruthy();
      // Everything in the plan fits between the pavements.
      const [hz, hx] = [(q!.lot[1] - q!.lot[0]) / 2, (q!.lot[3] - q!.lot[2]) / 2].sort((a, b) => a - b) as [number, number];
      expect(hx).toBeGreaterThan(QUARTER[0]); expect(hz).toBeGreaterThan(QUARTER[1]);
      for (const b of planQuarter(5).built) {
        const s = SHAPE[b.k];
        for (const [u, v] of [[s.hw, s.hd], [-s.hw, s.hd], [s.hw, -s.hd], [-s.hw, -s.hd]] as const) { const [x, z] = outof(b, u, v); expect(Math.abs(x), b.k).toBeLessThan(QUARTER[0]); expect(Math.abs(z), b.k).toBeLessThan(QUARTER[1]); }
      }
    }
  });
  it('has nothing standing in anything else, or across a door', () => {
    for (let seed = 0; seed < 12; seed++) {
      const { built } = planQuarter(seed);
      for (let i = 0; i < built.length; i++) for (let j = i + 1; j < built.length; j++) {
        const a = built[i]!, b = built[j]!;
        expect(clash(a.k, a, seat(a.k, a, flat).run, b.k, b, seat(b.k, b, flat).run), `${a.k} ${a.x},${a.z} and ${b.k} ${b.x},${b.z}`).toBe(false);
      }
    }
  });
  it('gives everybody room to stand and customers room to reach them', () => {
    const { venues, built, corners } = planQuarter(3), list = placed({ built } as unknown as Colony, flat);
    for (const v of venues) for (const spot of [v.stand, v.front]) {
      const [x, z] = outof(v, spot[0], spot[1]), y = list.find((p) => p.q.x === v.x && p.q.z === v.z)!.at.y, to = shove(list, x, y, z, 0.35);
      expect(to && Math.hypot(to[0] - x, to[1] - z) > 0.02, `${v.trade} ${spot}`).toBeFalsy();
    }
    for (const v of venues) expect(Math.hypot(v.stand[0] - v.front[0], v.stand[1] - v.front[1]), v.trade).toBeLessThan(2.9);
    for (const [x, z] of corners) expect(built.every((b) => outside(SHAPE[b.k], ...into(b, x, z)) > 0.4), `${x},${z}`).toBe(true);
  });
  it('has every trade once, with something to say', () => {
    const { venues } = planQuarter(9);
    expect(new Set(venues.map((v) => v.trade)).size).toBe(Object.keys(TRADES).length);
    expect(planQuarter(9)).toEqual(planQuarter(9));
    for (const t of Object.keys(TRADES) as Trade[]) {
      expect(SCRIPT[t].hello.length).toBeGreaterThan(1);
      expect(SCRIPT[t].asks.length).toBeGreaterThan(1);
      for (const w of SCRIPT[t].wares) if (w.cargo) expect(GOOD[w.cargo[0]], w.id).toBeTruthy();
    }
    expect(JSON.stringify([SCRIPT, FAVOURS])).not.toContain('—');
  });
});

describe('favours', () => {
  it('lead somewhere, whatever is chosen', () => {
    for (const f of FAVOURS) {
      expect(f.steps.at(-1)!.do, f.id).toBe('talk');
      expect(f.from === 'stranger').toBe(!!f.who);
      // Every choice at the end has an ending of its own, or the ending is the same for all.
      const last = [...f.steps].reverse().find((s) => s.do === 'talk' && s.pick);
      if (!f.end['']) for (const p of (last as { pick: { flag: string }[] }).pick) expect(f.end[p.flag], `${f.id} ${p.flag}`).toBeTruthy();
      expect(endOf(f, [])).toBeTruthy();
      expect(noteOf({ id: f.id, at: '', seed: 0, city: '', star: '', key: '', step: 0, got: [], flags: [] })).toBeTruthy();
    }
  });
  it('are offered four at a time, and not twice', () => {
    for (let s = 0; s < 30; s++) {
      const a = offers(s, []);
      expect(a).toHaveLength(4);
      expect(offers(s, [a[0]!.id]).some((f) => f.id === a[0]!.id)).toBe(false);
      expect(offers(s, [])).toEqual(a);
    }
    expect(offers(1, FAVOURS.map((f) => f.id))).toHaveLength(0);
    expect(new Set(Array.from({ length: 60 }, (_, s) => offers(s, [])).flat().map((f) => f.id)).size).toBe(FAVOURS.length);
  });
});

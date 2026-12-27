import { describe, expect, it } from 'vitest';
import { generateSystem } from '../src/universe/system';
import { starsNear } from '../src/universe/galaxy';
import { BUILD, advance, afterRaid, found, needs, speak, tally, unfit, who, yieldsOf, type BuildKind, type Colony, type Happening } from '../src/universe/colony';
import { SHAPE, floorAt, into, lidAt, outof, outside, placed, seat, shove, ways, whyNotHere } from '../src/universe/colonyplan';
import { GOOD } from '../src/universe/trade';

const planets = starsNear([26_000, 0, 4000], 30).slice(0, 25).flatMap((s) => generateSystem(s).planets.map((p) => ({ p, lum: s.lum })));
const home = planets.find(({ p }) => !unfit(p) && p.flora)!;
const start = (o: Partial<Parameters<typeof found>[0]> = {}): Colony => found({ id: 'c', star: 'x', system: 'X', planet: home.p, lum: 1, dir: [0, 1, 0], h: 10, turn: 0, clock: 0, seed: 5, ...o });
const add = (c: Colony, k: BuildKind, n = 1, x = 0) => { for (let i = 0; i < n; i++) c.built.push({ k, x: x + i * 30, z: 30, r: 0, done: c.clock }); };

describe('colonies', () => {
  it('takes no settlers without a pad, and fills its beds with one', () => {
    const c = start();
    advance(c, 1800);
    expect(c.folk.length).toBe(0);
    add(c, 'pad'); add(c, 'solar');
    advance(c, 3000);
    expect(c.folk.length).toBe(tally(c).beds);
  });
  it('grows when it is looked after and pays its way', () => {
    const c = start();
    for (const k of ['pad', 'solar', 'solar', 'solar', 'solar', 'solar', 'farm', 'farm', 'home', 'home', 'home', 'canteen', 'garden', 'mine', 'store'] as BuildKind[]) add(c, k);
    c.yields.sun = 1;
    const seen: Happening[] = [];
    advance(c, 3600, (h) => seen.push(h));
    expect(c.folk.length).toBeGreaterThan(12);
    expect(c.mood).toBeGreaterThan(55);
    expect(c.till).toBeGreaterThan(1500);
    expect(c.till).toBeLessThan(40_000);
    expect(seen.some((h) => h.kind === 'freight')).toBe(true);
    expect(seen.some((h) => h.kind === 'grew')).toBe(true);
  });
  it('empties again when there is nothing to eat', () => {
    const c = start();
    for (const k of ['pad', 'solar', 'solar', 'farm', 'farm', 'home', 'home'] as BuildKind[]) add(c, k);
    advance(c, 2400);
    const full = c.folk.length;
    c.built = c.built.filter((q) => q.k !== 'farm' && q.k !== 'solar');
    expect(needs(c).map((n) => n.k)).toContain('farm');
    advance(c, 6000);
    expect(c.folk.length).toBeLessThan(full);
  });
  it('comes out the same however often it is looked at', () => {
    const a = start(), b = start();
    for (const c of [a, b]) for (const k of ['pad', 'solar', 'farm', 'home', 'mine', 'store'] as BuildKind[]) add(c, k);
    advance(a, 3000);
    for (let t = 0; t <= 3000; t += 7) advance(b, t);
    advance(b, 3000);
    expect(b).toEqual(a);
    expect(JSON.parse(JSON.stringify(a))).toEqual(a);
  });
  it('never makes more than it can keep, nor goods nobody has heard of', () => {
    for (const { p, lum } of planets) if (!unfit(p)) { const y = yieldsOf(p, lum); expect(GOOD[y.mine]).toBeTruthy(); expect(GOOD[y.lab]).toBeTruthy(); }
    const c = start();
    for (const k of ['pad', 'home', 'home', 'home', 'mine', 'mine', 'works', 'lab', 'farm', 'farm', 'reactor', 'solar', 'solar', 'solar', 'solar', 'solar'] as BuildKind[]) add(c, k);
    c.sell = false;
    for (let t = 0; t < 9000; t += 60) { advance(c, t); const q = tally(c); expect(q.stocked).toBeLessThanOrEqual(q.store); for (const g in c.stock) expect(c.stock[g]).toBeGreaterThanOrEqual(0); }
    expect(Object.keys(c.stock).length).toBeGreaterThan(1);
  });
  it('takes a raid badly without guns', () => {
    const c = start();
    add(c, 'home', 3); c.till = 1000; c.stock = { ore: 20 };
    afterRaid(c, false, 2, 100);
    expect(c.till).toBe(700);
    expect(c.stock.ore).toBe(12);
    expect(c.built.filter((q) => q.hurt).length).toBe(2);
    expect(c.raid).toBeGreaterThan(1000);
  });
  it('has people with something to say', () => {
    const c = start();
    for (let i = 0; i < 40; i++) c.folk.push(i * 7919 + 3);
    for (const f of c.folk) for (let n = 0; n < 4; n++) { const s = speak(c, f, n); expect(s.line.length).toBeGreaterThan(10); expect(s.line).not.toMatch(/undefined|—/); expect(s.name).toContain(who(f).name); }
  });
});

const flat = () => 0, hill = (x: number, z: number) => x * 0.12 + Math.sin(z * 0.1) * 0.5;
describe('colony buildings', () => {
  it('turn both ways', () => {
    const q = { x: 5, z: -3, r: 1.1 }, [x, z] = outof(q, 2, 7), [u, v] = into(q, x, z);
    expect(u).toBeCloseTo(2); expect(v).toBeCloseTo(7);
  });
  it('keep out of each other and off cliffs', () => {
    const c = start();
    expect(whyNotHere(c, 'home', { x: 3, z: 2, r: 0 }, flat)).toContain('In the way');
    expect(whyNotHere(c, 'home', { x: 0, z: 7.5, r: 0 }, flat)).toContain('In the way');
    expect(whyNotHere(c, 'home', { x: 20, z: 2, r: 0 }, flat)).toBeNull();
    expect(whyNotHere(c, 'home', { x: 20, z: 2, r: 0 }, (x) => x)).toBe('Too steep');
    expect(whyNotHere(c, 'home', { x: 500, z: 2, r: 0 }, flat)).toContain('Too far');
  });
  it('let somebody in by the door and not through the wall', () => {
    for (const ground of [flat, hill]) for (const k of Object.keys(SHAPE) as BuildKind[]) {
      const s = SHAPE[k];
      if (!s.room) continue;
      const c = start();
      c.built = [{ k, x: 12, z: 4, r: 0.8, done: 0 }];
      const list = placed(c, ground), at = list[0]!.at;
      // Walks a straight line in the building's own metres, a centimetre-accurate version of what the game does.
      const walk = (a: [number, number], b: [number, number]) => {
        let [x, z] = outof(c.built[0]!, ...a), y = Math.max(ground(x, z), floorAt(list, x, 99, z) > ground(x, z) + 3 ? -99 : -99);
        const [tx, tz] = outof(c.built[0]!, ...b);
        for (let i = 0; i < 900; i++) {
          const d = Math.hypot(tx - x, tz - z);
          if (d < 0.1) break;
          x += ((tx - x) / d) * 0.08; z += ((tz - z) / d) * 0.08;
          const p = shove(list, x, y, z, 0.4);
          if (p) [x, z] = p;
          y = Math.max(ground(x, z), floorAt(list, x, y, z));
          expect(lidAt(list, x, y, z) - y).toBeGreaterThan(1.9);
        }
        const [u, v] = into(c.built[0]!, x, z);
        return { u, v, y };
      };
      const door = walk([0, s.hd + at.run + 3], [0, s.hd - 1.4]);
      expect(door.v, `${k} door`).toBeLessThan(s.hd - 1);
      expect(door.y).toBeCloseTo(at.y, 3);
      const wall = walk([s.hw + 3, 0], [0, 0]);
      expect(outside(s, wall.u, wall.v), `${k} wall`).toBeGreaterThan(0.3);
    }
  });
  it('give people somewhere to stand that is not inside the furniture', () => {
    for (const k of Object.keys(SHAPE) as BuildKind[]) {
      const c = start();
      c.built = [{ k, x: 0, z: 0, r: 0, done: 0 }];
      const list = placed(c, flat);
      for (const [x, z] of SHAPE[k].spots) { const y = list[0]!.at.y; expect(shove(list, x, y, z, 0.3), `${k} ${x},${z}`).toBeNull(); }
    }
  });
  it('join up with paths nobody has to walk through a wall for', () => {
    const c = start();
    c.built.push({ k: 'home', x: 20, z: 0, r: 0, done: 0 }, { k: 'farm', x: 0, z: 30, r: 0.4, done: 0 }, { k: 'pad', x: -30, z: 10, r: 1.5, done: 0 });
    const list = placed(c, hill), w = ways(list, 1);
    expect(w.some((p) => p.len > 4)).toBe(true);
    for (const p of w) if (p.len > 1) for (let t = 0; t < p.len; t += 0.5) expect(shove(list, p.x + p.dx * t, hill(p.x + p.dx * t, p.z + p.dz * t), p.z + p.dz * t, 0.3)).toBeNull();
    expect(seat('home', c.built[1]!, hill).y).toBeGreaterThan(hill(20, 0));
    expect(BUILD.home.beds).toBe(6);
  });
});

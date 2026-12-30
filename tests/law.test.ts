import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { MANNERS } from '../src/game/towns/policing';
import { MOST, PATIENCE, STEPS, Law, fineOf, freshLaw, levelOf, words } from '../src/game/law';
import { NODES } from '../src/render/precinct-deck';

const at = (x = 0) => new Vector3(x, 0, 0);
const make = (order = 0.5) => { const l = new Law(), s = freshLaw(); l.store = () => s; l.visit({ key: 'a', name: 'Anywhere', order }); l.update(0.01, 1, at(), 1); return { l, s }; };
const run = (l: Law, secs: number, where: Vector3 | null, t0 = 100, clock = 100) => { for (let t = 0; t < secs; t += 0.5) l.update(0.5, t0 + t, where, clock + t); };

describe('law', () => {
  it('climbs with what is done, and a shipbreaking town shrugs at a fight', () => {
    const { l } = make(0.15); l.report('assault', at()); expect(l.level).toBe(0);
    const { l: c } = make(1); c.report('assault', at()); expect(c.level).toBe(1);
    for (let i = 0; i < 8; i++) c.report('murder', at(i * 20));
    expect(c.level).toBe(5); expect(STEPS.map((s) => levelOf(s))).toEqual([0, 1, 2, 3, 4, 5]);
  });
  it('counts one scuffle once', () => { const { l } = make(); l.report('assault', at()); const s = l.score; l.report('assault', at(1)); expect(l.score).toBe(s); });
  it('only counts what somebody saw and lived to tell', () => {
    const { l } = make(), who = {}; l.witnesses = () => []; l.report('murder', at()); run(l, 60, at()); expect(l.level).toBe(0);
    l.witnesses = () => [{ who, secs: 5 }]; l.report('murder', at()); run(l, 3, at()); expect(l.level).toBe(0); expect(l.telling(who)).toBe(true); l.hush(who); run(l, 30, at()); expect(l.level).toBe(0);
    l.report('murder', at()); run(l, 7, at()); expect(l.level).toBe(2); expect(l.state).toBe('looking');
  });
  it('chases, loses, searches, gives up and keeps a warrant', () => {
    const { l, s } = make(); l.report('murder', at()); l.report('murder', at(40)); expect(l.level).toBe(3);
    l.spot(at(), 1); expect(l.state).toBe('chase'); run(l, 5, at()); expect(l.state).toBe('search'); expect(l.circle).toBeGreaterThan(20);
    l.spot(at(5), 106); expect(l.state).toBe('chase');
    run(l, PATIENCE[3]! + 8, at(), 200); expect(l.level).toBe(0); expect(l.state).toBe('calm'); expect(s.warrants.a!.fine).toBeGreaterThan(500);
    l.recognise(at()); expect(l.level).toBe(3); expect(l.state).toBe('chase');
  });
  it('gives up sooner on somebody who has gone', () => {
    const time = (where: Vector3 | null) => { const { l } = make(); l.report('murder', at()); let t = 0; while (l.level && t < 200) l.update(0.5, 100 + (t += 0.5), where, 100 + t); return t; };
    expect(time(at(5000))).toBeLessThan(time(at()) * 0.7);
  });
  it('is fooled by other clothes, but not while it is looking', () => {
    const { l, s } = make(); l.report('murder', at()); l.spot(at(), 2); expect(l.dressed()).toBe(false); run(l, 5, at()); expect(l.dressed()).toBe(true); expect(l.level).toBe(0);
    l.recognise(at()); expect(l.level).toBe(0); l.report('murder', at()); expect(s.warrants.a!.alias).toBe(false);
  });
  it('forgets what is paid for, and what is old', () => {
    const { l, s } = make(); l.report('murder', at()); expect(l.fine).toBe(fineOf({ murder: 1 }, 0.5)); l.clear(); expect(l.fine).toBe(0); expect(s.warrants).toEqual({});
    l.report('murder', at()); run(l, 60, at()); expect(s.warrants.a).toBeTruthy(); l.visit(null); run(l, 1, null, 300, 20000); expect(l.town).toBe(null); l.visit({ key: 'b', name: 'B', order: 1 }); expect(s.warrants.a).toBeUndefined();
  });
  it('minds nothing out in the wilds, and breaking out is a serious matter', () => {
    const { l } = make(); l.visit(null); l.report('murder', at()); expect(l.level).toBe(0);
    const { l: c } = make(); c.report('theft', at()); c.arrest(); c.report('murder', at()); expect(c.book.length).toBe(1); c.escape(at()); expect(c.level).toBe(3); expect(c.state).toBe('chase');
  });
  it('asks everybody who has eyes', () => {
    const { l } = make(); l.eyes.push(() => [], () => [{ who: null, secs: 0 }]); l.report('assault', at()); expect(l.level).toBe(1);
    const { l: m } = make(); m.eyes.push(() => []); m.report('assault', at()); expect(m.level).toBe(0); expect(m.calls).toBe(0);
  });
  it('makes more of somebody who will not stop', () => { const { l } = make(); l.report('theft', at()); l.report('assault', at(50)); expect(l.level).toBe(1); l.spot(at(), 2); l.resist(); expect(l.level).toBe(2); l.arrest(); l.resist(); expect(l.level).toBe(2); });
  it('takes what cars and guns do for a matter of its own in town, and nowhere else', () => {
    const { l } = make(); expect(l.street('kill', at())).toBe(true); expect(l.level).toBeGreaterThan(1);
    l.visit(null); l.clear(); expect(l.street('kill', at())).toBe(false); expect(l.robbed(0.5, at())).toBe(null);
  });
  it('says what somebody is wanted for in plain words', () => { expect(words({ theft: 1 })).toBe('theft'); expect(words({ theft: 1, murder: 2, assault: 1 })).toBe('killing, assault and theft'); expect(words({})).toBe('nothing much'); });
});

describe('how towns differ', () => {
  const town = (id: keyof typeof MANNERS, order: number) => { const l = new Law(), s = freshLaw(); l.store = () => s; l.visit({ key: id, name: id, order, ways: MANNERS[id] }); l.update(0.01, 1, at(), 1); return l; };
  it('shrugs at theft in a pleasure city and comes running for a gun', () => { const l = town('pleasure', 0.45); l.report('theft', at()); expect(l.level).toBe(0); l.report('weapon', at(50), 1.8); expect(l.level).toBe(2); });
  it('fines a drawn weapon in the capital, and in a breakers yard nobody looks up', () => { const l = town('court', 1); l.report('weapon', at()); expect(l.level).toBe(1); const b = town('breakers', 0.15); for (let i = 0; i < 4; i++) b.report('theft', at(i * 30)); expect(b.level).toBe(0); });
  it('gives up sooner where there are two of them', () => { const secs = (l: Law) => { l.report('murder', at()); l.report('murder', at(40)); let t = 0; while (l.level && t < 300) l.update(0.5, 100 + (t += 0.5), at(), 100 + t); return t; }; expect(secs(town('breakers', 0.5))).toBeLessThan(secs(town('court', 0.5)) * 0.5); });
  it('has enough officers for every level and never fewer for a worse one', () => { for (const m of Object.values(MANNERS)) for (const q of [m.many, m.cars, m.drones]) { expect(q.length).toBe(6); for (let i = 1; i < 6; i++) expect(q[i]!).toBeGreaterThanOrEqual(q[i - 1]!); } });
  it('sends no gunship for lamp posts or fists, however many', () => {
    for (const k of ['reckless', 'fare', 'theft', 'assault'] as const) { const { l } = make(1); for (let i = 0; i < 80; i++) { l.report(k, at(i * 30)); l.update(5, 100 + i * 5, at(), 100 + i * 5); l.spot(at()); } expect(l.level).toBeLessThanOrEqual(MOST[k]); }
  });
  it('is not looked for so hard outside the circle, nor in a car nobody knows', () => {
    const { l } = make(); l.report('assault', at()); l.report('assault', at(20)); l.spot(at(), 101); expect(l.keen).toBe(1);
    for (let t = 101; t < 106; t += 0.5) l.update(0.5, t, at(400), t); expect(l.state).toBe('search'); expect(l.keen).toBeCloseTo(0.55);
    l.other = true; expect(l.keen).toBeLessThan(0.2); l.spot(at(400), 107); l.other = false; expect(l.keen).toBe(1);
  });
  it('counts one burst of bad driving, and one falling house, once', () => {
    const { l } = make(); for (let i = 0; i < 6; i++) l.report('reckless', at(i * 30)); expect(l.book.length).toBe(1);
    const { l: w } = make(); w.report('wreckage', at(), 1); w.report('wreckage', at(), 3); w.report('wreckage', at(), 3); expect(w.book.reduce((n, b) => n + b.n, 0)).toBe(3);
  });
});

describe('inside a precinct', () => {
  it('has a way from every post to every other, and none out of a cell', () => {
    const seen = new Set([0]), q = [0]; while (q.length) for (const n of NODES[q.pop()!]!.to) if (!seen.has(n)) { seen.add(n); q.push(n); } expect(seen.size).toBe(NODES.length);
    for (const [i, n] of NODES.entries()) for (const m of n.to) expect(NODES[m]!.to).toContain(i);
  });
});

import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { PATIENCE, STEPS, Law, fineOf, freshLaw, levelOf } from '../src/game/law';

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
});

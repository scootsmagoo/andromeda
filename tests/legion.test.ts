import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { Dealings, freshPurse } from '../src/game/dealings';
import { Legion, tribute } from '../src/game/legion';
import { Pursuit } from '../src/game/pursuit';
import type { SaveData } from '../src/game/save';
import type { Traffic } from '../src/render/traffic';
import { alarmed, muster, type Posse } from '../src/universe/deathstar';

const rig = () => { const p = freshPurse(), d = new Dealings({ purse: p } as SaveData, () => {}, () => {}); p.flag = { name: 'Last Word', hull: 1, shield: 1, morale: null, moon: true }; return { p, d }; };
const HERE = { pos: new THREE.Vector3(), quat: new THREE.Quaternion(), vel: new THREE.Vector3() };
/** Space with nobody in it until somebody turns up. */
const sky = () => {
  const contacts: { id: string; name: string; kind: string; hostile: boolean }[] = []; let n = 0;
  return { contacts, raise: (r: { classes: string[] }) => r.classes.map(() => { const c = { id: `c${n++}`, name: '', kind: 'ship', hostile: true }; contacts.push(c); return c; }), sortie: () => [], ships: [] } as unknown as Traffic & { contacts: { id: string; name: string }[] };
};

describe('people who follow a death star', () => {
  it('come in greater numbers for a peopled world than for a rock', () => { expect(alarmed(1e6, 0).length).toBeGreaterThan(alarmed(0, 1).length); expect(alarmed(0, 1).length).toBeGreaterThan(alarmed(0, 0).length); });
  it('are more every time, and never two of the same name', () => {
    const p: Posse = { faction: 1, worlds: 0, ships: [], met: 0, lost: 0 }; let was = 0;
    for (let w = 1; w < 9; w++) { p.worlds = w; muster(p); expect(p.ships.length).toBeGreaterThanOrEqual(was); was = p.ships.length; expect(new Set(p.ships.map((s) => s.name)).size).toBe(was); if (w % 2) { p.ships.splice(0, 5); p.lost += 5; was -= 5; } }
    expect(was).toBeLessThan(20);
  });
  it('turn up in the next system as well, short of whoever was shot down, and through a save', () => {
    const { p, d } = rig(), t = sky(), says: string[] = [], a = new Pursuit(d, (s) => says.push(s), () => {});
    a.update(60, t, HERE); expect(t.contacts).toHaveLength(0);
    a.wrong(2); a.update(5, t, HERE); expect(t.contacts).toHaveLength(0); a.update(5, t, HERE);
    const n = t.contacts.length; expect(n).toBeGreaterThan(4); expect(a.near).toBe(n);
    const dead = t.contacts[0]!; a.fell(dead.id); expect(p.posse!.lost).toBe(1); expect(p.posse!.ships.some((s) => s.name === dead.name)).toBe(false);
    d.p.posse = JSON.parse(JSON.stringify(p.posse)); const u = sky(), b = new Pursuit(d, (s) => says.push(s), () => {}); b.moved(); b.update(10, u, HERE);
    expect(u.contacts.length).toBe(n); expect(u.contacts.some((c) => c.name === t.contacts[1]!.name)).toBe(true); expect(says).toContain('The fleet hunting you has caught up');
    b.forgive(); expect(p.posse).toBeNull();
  });
});

describe('the legions', () => {
  const aim = (people: number) => ({ kind: 'world', key: 'p1', name: 'Biscuit II', pos: new THREE.Vector3(0, 0, -1e6), body: { def: { cities: people ? [{ population: people }] : [], rubble: undefined } } }) as never;
  const does = (l: Legion, re: RegExp, a: never, star = 'A') => l.orders(a, star, 1, sky(), HERE).find((o) => re.test(o.label))!.run();
  it('strip a rock once and bring the money home', () => {
    const { p, d } = rig(), l = new Legion(d, () => {}, () => {}), was = p.credits;
    expect(does(l, /^Strip/, aim(0))).toBeNull(); expect(does(l, /^Strip/, aim(0))).toMatch(/on its way/); expect(p.credits).toBe(was);
    for (let i = 0; i < 100; i++) l.update(1, null, null);
    expect(p.credits).toBeGreaterThan(was + 3000); expect(l.host.jobs).toEqual([]);
  });
  it('are four, and no more', () => { const { d } = rig(), l = new Legion(d, () => {}, () => {}); for (const s of 'ABCD') expect(does(l, /^Strip/, aim(0), s)).toBeNull(); expect(does(l, /^Strip/, aim(0), 'E')).toMatch(/All four/); });
  it('hold what they take, and stop being paid for it when it is blown up', () => {
    const { p, d } = rig(), l = new Legion(d, () => {}, () => {});
    l.host.realm.push({ star: 'A', key: 'p1', name: 'Biscuit II', pay: tribute(1e6) }, { star: 'B', key: 'p1', name: 'Elsewhere', pay: 100 });
    expect(l.holds('A', 'p1')).toBe(true); const was = p.credits; for (let i = 0; i < 61; i++) l.update(1, null, null); expect(p.credits).toBe(was + tribute(1e6) + 100);
    d.bereave('A', (k) => k === 'p1', () => false); expect(l.holds('A', 'p1')).toBe(false); expect(l.income).toBe(100);
  });
});

describe('the armada', () => {
  it('lends out a ship without losing the one you came in', () => { const { p, d } = rig(), was = p.ship; d.draw('palatine'); expect(p.ship).toBe('palatine'); expect(p.ships[was]).toBeTruthy(); expect(p.ships.palatine).toBeTruthy(); });
});

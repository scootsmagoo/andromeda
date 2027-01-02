import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { berthing, prizeLength } from '../src/render/craft-prize';
import { fitsHall } from '../src/render/craft';
import { PIRATES, buildHull, type ShipClass } from '../src/render/hulls';
import { BULK, CRATED, KNOWN, TANKED, type Ship, type Traffic } from '../src/render/traffic';
import { CRIPPLED, LABELS, Prizes, crewOf, manifest } from '../src/render/traffic-prize';
import { prizeId } from '../src/universe/arms';
import { GOOD } from '../src/universe/trade';

const ALL: ShipClass[] = ['shuttle', 'courier', 'interceptor', 'gunship', 'freighter', 'hauler', 'barge', 'capital'];
const aboard = (cls: ShipClass, seed: number, faction = 0, cargo = '') => ({ cls, seed, faction, cargo, variant: 0 });

describe('what is aboard', () => {
  it('knows every cargo the traders name', () => {
    for (const c of [...CRATED, ...BULK, ...TANKED, ...Object.values(KNOWN).flat()]) expect(GOOD[LABELS[c]!], c).toBeDefined();
  });
  it('is made of goods the market deals in, once each, and is the same every time', () => {
    for (const cls of ALL) for (const f of [0, 3, PIRATES]) for (let seed = 1; seed < 60; seed++) {
      const s = aboard(cls, seed * 7919, f, cls === 'hauler' ? 'grain' : ''), m = manifest(s);
      expect(manifest(s)).toEqual(m);
      expect(new Set(m.map((l) => l.good)).size).toBe(m.length);
      for (const l of m) { expect(GOOD[l.good], l.good).toBeDefined(); expect(l.n).toBeGreaterThan(0); expect(Number.isInteger(l.n)).toBe(true); }
    }
  });
  it('puts the named cargo in the hold of a freighter', () => {
    const m = manifest(aboard('freighter', 5, 1, 'iron ore'));
    expect(m.find((l) => l.good === 'ore')!.n).toBeGreaterThanOrEqual(38);
  });
  it('has somebody flying it, and more of them on bigger ships', () => {
    for (const cls of ALL) for (let i = 0; i < 50; i++) expect(crewOf(aboard(cls, i))).toBeGreaterThanOrEqual(1);
    expect(crewOf(aboard('capital', 1))).toBeGreaterThan(crewOf(aboard('freighter', 1)));
  });
});

describe('a ship to fly afterwards', () => {
  const id = (c: ShipClass, f = 0, v = 0) => prizeId(c, f, v, 't');
  it('fits a docking hall up to a gunship and no further', () => {
    for (const f of [0, 1, 2, 3, 4, PIRATES]) for (const c of ALL) expect(fitsHall(id(c, f)), `${c}/${f}`).toBe(['shuttle', 'courier', 'interceptor', 'gunship'].includes(c));
    expect(fitsHall('sovereign')).toBe(false);
  });
  it('is as long as the hull it was, and needs more room the bigger it is', () => {
    const len = (['shuttle', 'gunship', 'freighter', 'capital'] as const).map((c) => prizeLength(id(c)));
    expect([...len].sort((a, b) => a - b)).toEqual(len);
    expect(berthing(id('freighter')).high).toBeGreaterThan(berthing(id('shuttle')).high);
  });
  it('leaves turret rings empty only when asked', () => {
    expect(buildHull('capital', 0, 1).seats).toHaveLength(0);
    expect(buildHull('capital', 0, 1, true, 1).seats.length).toBeGreaterThan(buildHull('capital', 0, 1, true, 2).seats.length);
  });
});

describe('stopping a ship', () => {
  const setup = (o: Partial<Ship> = {}) => {
    const tr = { ordnance: null, player: { pos: new THREE.Vector3() }, detach: vi.fn(), frame: vi.fn(), export: vi.fn(), axes: vi.fn(), brace: vi.fn(), solid: vi.fn(), onAdrift: vi.fn() };
    const s = { cls: 'freighter', faction: 0, seed: 9, job: 'lane', leg: 0, here: 1, going: false, age: 0, out: 0, radius: 80, hull: 500, hullMax: 500, shield: 100, thrust: 1, hostile: true, fight: null, rail: null, body: null, station: null, home: null, adrift: false, hove: false, held: false, hidden: false,
      p: new THREE.Vector3(), v: new THREE.Vector3(0, 0, -200), pos: new THREE.Vector3(), vel: new THREE.Vector3(), spin: new THREE.Vector3(), goal: new THREE.Vector3(), own: new THREE.Quaternion(), at: new THREE.Quaternion(), ...o } as unknown as Ship;
    const p = new Prizes(tr as unknown as Traffic);
    return { tr, s, p, run: (t: number) => { for (let i = 0; i < t * 60; i++) p.rest(s, 1 / 60); } };
  };
  it('spares everything but interceptors, and nothing twice', () => {
    expect(Prizes.spared(setup().s)).toBe(true);
    expect(Prizes.spared(setup({ cls: 'interceptor' }).s)).toBe(false);
    expect(Prizes.spared(setup({ adrift: true }).s)).toBe(false);
    expect(CRIPPLED('capital')).toBeLessThan(CRIPPLED('freighter'));
  });
  it('cripples: engines out, quarrel over, tumbling to rest', () => {
    const { tr, s, p, run } = setup();
    p.cripple(s);
    expect(tr.onAdrift).toHaveBeenCalledExactlyOnceWith(s);
    expect(s).toMatchObject({ adrift: true, hostile: false, shield: 0, hull: 150 });
    run(1);
    expect(s.own.angleTo(new THREE.Quaternion())).toBeGreaterThan(0.01);
    run(14);
    const q = s.own.clone(), at = s.p.clone();
    run(5);
    expect(s.v.length()).toBe(0);
    expect(s.own.angleTo(q)).toBeLessThan(1e-6);
    expect(s.p.distanceTo(at)).toBe(0);
  });
  it('heaves to when told, and carries on when let go', () => {
    const { tr, s, p, run } = setup();
    expect(p.heave(s, true)).toBe(true);
    run(12);
    expect(s.v.length()).toBe(0);
    p.heave(s, false);
    expect(p.stopped(s)).toBe(false);
    expect(tr.axes).toHaveBeenCalledOnce();
  });
  it('holds dead still at once, and does not start a crippled one again', () => {
    const { tr, s, p } = setup();
    p.cripple(s);
    expect(p.hold(s, true)).toBe(true);
    expect(s.v.length()).toBe(0);
    p.hold(s, false);
    expect(s.adrift).toBe(true);
    expect(tr.axes).not.toHaveBeenCalled();
  });
  it('hauls a ship out of its dock before anybody ties up to it', () => {
    const st = { pos: new THREE.Vector3(), quat: new THREE.Quaternion(), slots: [{ pos: new THREE.Vector3(10, 0, 0) }], toLocal: (v: THREE.Vector3, o: THREE.Vector3) => o.copy(v), toWorld: (v: THREE.Vector3, o: THREE.Vector3) => o.copy(v) };
    const { tr, s, p, run } = setup({ job: 'parked', slot: 0, tow: null, station: st as unknown as Ship['station'], p: new THREE.Vector3(10, 0, 0), v: new THREE.Vector3(), hostile: false });
    Object.defineProperty(s, 'snug', { get: () => !!s.tow || Prizes.docked(s) });
    tr.detach.mockImplementation(() => { s.slot = -1; });
    expect(p.hold(s, true)).toBe(false);
    expect(p.heave(s, true)).toBe(true);
    expect(s.snug).toBe(true);
    run(1);
    // Up before out.
    expect(s.p.z).toBeLessThan(20);
    expect(p.hold(s, true)).toBe(false);
    run(12);
    expect(s.snug).toBe(false);
    expect(s.p.z).toBeGreaterThan(370);
    expect(s.p.y).toBeCloseTo(14, 0);
    expect(p.hold(s, true)).toBe(true);
  });
});

import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { Rng } from '../src/core/rng';
import { rackOf } from '../src/game/dealings';
import { LOCK, Lock, Picker, between, lockTime, type Choice } from '../src/game/locking';
import { spoils } from '../src/game/spoils';
import { Ordnance, type Body, type Shot } from '../src/render/ordnance';
import type { World } from '../src/render/world';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), AHEAD = V(0, 0, -1);
const ship = (id: string, pos: THREE.Vector3, o: Partial<Choice> = {}): Choice => ({ id, side: 100, pos, vel: V(), radius: 10, hostile: true, ...o }) as unknown as Choice;
const hold = (l: Lock, foe: Body, secs: number, nose = AHEAD, orbs: { pos: THREE.Vector3; radius: number }[] = []) => { const said: string[] = []; for (let t = 0; t < secs; t += 0.05) { const w = l.update(0.05, V(), nose, foe, orbs); if (w) said.push(w); } return said; };

describe('locking on', () => {
  it('is quicker near and in the middle', () => {
    expect(lockTime(800, 0, 10)).toBeLessThan(lockTime(6000, 0, 10));
    expect(lockTime(800, 0, 10)).toBeLessThan(lockTime(800, 0.4, 10));
    expect(lockTime(LOCK.range, LOCK.cone, 10)).toBeLessThan(7);
  });
  it('is made once, kept through a wobble, and lost behind you', () => {
    const l = new Lock(), foe = ship('a', V(0, 0, -2000));
    expect(hold(l, foe, 2.5)).toEqual(['made']); expect(l.on).toBe(true);
    expect(hold(l, foe, 1, V(0.7, 0, -0.7).normalize())).toEqual([]); expect(l.on).toBe(true);
    expect(hold(l, foe, 2, V(0, 0, 1))).toEqual(['lost']); expect(l.on).toBe(false);
  });
  it('cannot be made through a planet, from too far, or on somebody else by surprise', () => {
    const foe = ship('a', V(0, 0, -5000)), l = new Lock(), moon = [{ pos: V(0, 100, -2500), radius: 700 }];
    expect(between(V(), foe.pos, moon)).toBe(true); expect(between(V(), V(0, 0, -900), moon)).toBe(false);
    hold(l, foe, 5, AHEAD, moon); expect(l.k).toBe(0); expect(l.state).toBe('hidden');
    hold(l, ship('b', V(0, 0, -20e3)), 5); expect(l.state).toBe('far');
    hold(l, foe, 5); expect(l.on).toBe(true); hold(l, ship('c', V(0, 0, -5000)), 0.1); expect(l.on).toBe(false);
  });
});

describe('T', () => {
  it('goes round everybody in view, the middle one first, and starts again', () => {
    const a = ship('a', V(20, 0, -2000)), b = ship('b', V(300, 0, -2000)), c = ship('c', V(-500, 0, -2000)), p = new Picker(), got: string[] = [];
    let cur: Choice | null = null;
    for (let i = 0; i < 4; i++) { cur = p.next([c, a, b], V(), AHEAD, cur, i); got.push(String(cur?.id)); }
    expect(got.slice(0, 3)).toEqual(['a', 'b', 'c']); expect(got[3]).not.toBe('c');
  });
  it('finds whoever is shooting when nobody is in front, and leaves the peaceful alone', () => {
    const p = new Picker(), behind = ship('x', V(0, 0, 3000)), calm = ship('y', V(0, 100, 2000), { hostile: false });
    expect(p.next([calm, behind], V(), AHEAD, null, 0)?.id).toBe('x'); expect(new Picker().next([calm], V(), AHEAD, null, 0)).toBeNull();
  });
});

function range(bodies: Body[]) {
  const any = { value: null }, near = { pos: V(1e9), quat: new THREE.Quaternion(), def: { radius: 1 } };
  const world = { pipe: { depthUniforms: {}, exposure: 1, size: new THREE.Vector2(1, 1) }, tex: {}, lit: { uSunV: any, uStarAmb: any }, camPos: V(), nearest: near, planets: [], scene: new THREE.Scene(), fx: new THREE.Scene() } as unknown as World;
  const ord = new Ordnance(world), hurt = new Map<string, number>(), spoiled: string[] = [];
  (ord as unknown as { draw: () => void }).draw = () => {};
  ord.onHit = (b, n) => hurt.set(String(b.id), (hurt.get(String(b.id)) ?? 0) + n); ord.onSpoil = (_s, how) => { spoiled.push(how); };
  const go = (secs: number) => { for (let t = 0; t < secs; t += 1 / 30) { for (const b of bodies) b.pos.addScaledVector(b.vel, 1 / 30); ord.update(1 / 30, t, bodies, V()); } };
  const missile = (o: Partial<Shot>) => ord.fire({ by: 'player', side: -2, kind: 'missile', pos: V(), vel: V(), dir: AHEAD.clone(), damage: 50, range: 9000, speed: 680, turn: 3.8, ...o } as Shot);
  go(0.05);
  return { ord, hurt, spoiled, go, missile, near };
}

describe('missiles', () => {
  it('come round for a ship they are locked to, and fly past one they are not', () => {
    const a = ship('a', V(1400, 300, -2500)), r = range([a]); a.vel.set(150, 0, 60);
    r.missile({}); r.go(10); expect(r.hurt.size).toBe(0);
    r.missile({ target: a, locked: true }); r.go(12); expect(r.hurt.get('a')).toBe(50);
  });
  it('are announced, with how long there is', () => {
    const me = ship('player', V(), { side: -2 }), r = range([me]);
    r.missile({ by: 'x', side: 100, pos: V(0, 0, -3000), dir: V(0, 0, 1), target: me, speed: 430 }); r.go(1);
    const m = r.ord.inbound('player'); expect(m.length).toBe(1); expect(m[0]!.eta).toBeGreaterThan(3); expect(m[0]!.eta).toBeLessThan(9);
    r.go(9); expect(r.hurt.get('player')).toBe(50); expect(r.ord.inbound('player').length).toBe(0);
  });
  it('mostly go for flares thrown in good time', () => {
    let fooled = 0;
    for (let i = 0; i < 30; i++) { const me = ship('player', V(), { side: -2 }), r = range([me]); r.missile({ by: 'x', side: 100, pos: V(0, 0, -1500), dir: V(0, 0, 1), target: me, speed: 430 }); r.go(1); fooled += r.ord.flare(me, V(0, 0, 1), 7); }
    expect(fooled).toBeGreaterThan(20);
  });
  it('can be shot down', () => {
    const me = ship('player', V(), { side: -2 }), r = range([me]);
    r.missile({ by: 'x', side: 100, pos: V(0, 0, -900), dir: V(0, 0, 1), target: me, speed: 430 }); r.go(0.3);
    for (let i = 0; i < 6; i++) { r.ord.fire({ by: 'player', side: -2, kind: 'pulse', pos: V(), vel: V(), dir: AHEAD.clone(), damage: 5, range: 2600, speed: 1300 } as Shot); r.go(0.1); }
    r.go(1); expect(r.spoiled).toContain('shot'); expect(r.hurt.has('player')).toBe(false);
  });
});

it('a shot fired just after the world has turned leaves from where the gun is', () => {
  // Rounds used to be turned with the planet twice in their first frame, and every one went wide low over a world.
  const r = range([]), p = r.near; p.pos.set(0, -1000, 0); p.def.radius = 900; r.ord.carry(V());
  p.quat.setFromAxisAngle(V(0, 0, 1), 0.02); r.ord.carry(V());
  r.ord.fire({ by: 'player', side: -2, kind: 'pulse', pos: V(), vel: V(), dir: AHEAD.clone(), damage: 5, range: 2600, speed: 1300 } as Shot);
  r.ord.update(0, 1, [], V());
  const b = (r.ord as unknown as { bolts: { x: number }[] }).bolts[0]!; expect(Math.abs(b.x)).toBeLessThan(0.01);
});

describe('what falls out', () => {
  it('is always something, more from bigger ships, and the same for the same seed', () => {
    const need = { missiles: false, hull: false }, n = (c: Parameters<typeof spoils>[1]) => { let k = 0; for (let i = 0; i < 40; i++) k += spoils(new Rng(i), c, 1, need).length; return k / 40; };
    expect(n('interceptor')).toBeGreaterThanOrEqual(1); expect(n('gunship')).toBeGreaterThan(n('interceptor')); expect(n('capital')).toBeGreaterThan(n('gunship'));
    expect(spoils(new Rng(7), 'gunship', 2, need)).toEqual(spoils(new Rng(7), 'gunship', 2, need));
  });
  it('leans toward missiles when the rack is empty', () => {
    const n = (missiles: boolean) => { let k = 0; for (let i = 0; i < 300; i++) k += spoils(new Rng(i), 'gunship', 1, { missiles, hull: false }).filter((s) => s.kind === 'missiles').length; return k; };
    expect(n(true)).toBeGreaterThan(n(false) * 1.3);
  });
  it('a starting ship carries enough to be going on with', () => expect(rackOf(2, 0)).toBe(8));
});

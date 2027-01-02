import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import type { Audio } from '../src/game/audio';
import { Combat, type Foe } from '../src/game/combat';
import type { Dealings } from '../src/game/dealings';
import type { Flight } from '../src/game/flight';
import { Picker } from '../src/game/locking';
import { ShipCam, type Ride } from '../src/game/shipcam';
import type { PlayerCraft } from '../src/render/craft';
import type { Body, Shot } from '../src/render/ordnance';
import type { World } from '../src/render/world';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), AHEAD = V(0, 0, -1), DT = 1 / 30;
const foe = (id: string, pos: THREE.Vector3, o: Partial<Foe> = {}): Foe => ({ id, name: id, kind: '', side: 100, pos, vel: V(), radius: 11, hull: 100, hullMax: 100, shield: 0, shieldMax: 0, hostile: true, ...o });

/** The player's end of a fight with nothing round it: a ship standing at the origin, guns out on wide wings. */
function pit(weapon = 'pulse') {
  const any = { value: null }, near = { pos: V(1e9), quat: new THREE.Quaternion(), def: { radius: 1 } };
  const world = { pipe: { depthUniforms: {}, exposure: 1, size: new THREE.Vector2(1, 1) }, tex: {}, lit: { uSunV: any, uStarAmb: any }, camPos: V(), nearest: near, planets: [], scene: new THREE.Scene(), fx: new THREE.Scene() } as unknown as World;
  const deals = { stats: { shield: 100, energy: 100, hull: 100, missiles: 8, punch: 1 }, fitout: { weapon, weapons: [weapon], hull: 1, missiles: 8, fits: { rack: 0 } }, cheats: {} } as unknown as Dealings;
  const audio = new Proxy({}, { get: () => () => {} }) as unknown as Audio, C = new Combat(world, deals, audio), shots: Shot[] = [], hits: Body[] = [];
  (C.ord as unknown as { draw: () => void }).draw = () => {};
  const fire = C.ord.fire.bind(C.ord); C.ord.fire = (s) => { shots.push(s); fire(s); }; C.ord.onHit = (b) => { hits.push(b); };
  const flight = { pos: V(), vel: V(), quat: new THREE.Quaternion() } as unknown as Flight, craft = { guns: [V(-9, -1, -3), V(9, -1, -3)], turrets: [], radius: 12, damage: 0, aim() {} } as unknown as PlayerCraft;
  let t = 0;
  const go = (secs: number, foes: Foe[], trigger = false, each?: (t: number) => void) => { for (let s = 0; s < secs - 1e-6; s += DT) { t += DT; each?.(t); for (const o of foes) o.pos.addScaledVector(o.vel, DT); C.energy = 100; C.update(DT, { flight, craft, traffic: null, foes, free: true, trigger, missile: false }); C.ord.update(DT, t, foes, V()); } };
  return { C, flight, shots, hits, go };
}
const aimAt = (f: Flight, C: Combat, off = 0) => { const d = C.lead.clone().normalize(); f.quat.setFromUnitVectors(AHEAD, d).multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), off)); };

describe('the marks', () => {
  it('mean a hit, on somebody crossing and jinking', () => {
    for (const w of ['pulse', 'cannon', 'mortar']) {
      const p = pit(w), o = foe('a', V(-200, 0, -1500), { vel: V(220, 0, 0) });
      p.C.hold(o); p.go(DT, [o]);
      p.go(1.5, [o], true, (t) => { o.vel.y = 120 * Math.sin(t * 2.4); aimAt(p.flight, p.C, 0.05); if (p.shots.length) expect(p.C.onIt).toBe(true); });
      p.go(5, [o]); expect(p.shots.length).toBeGreaterThan(0); expect(p.hits.length).toBe(p.shots.length);
    }
  });
  it('are off when the round could not get there, or a planet is in the way', () => {
    const p = pit(), o = foe('a', V(0, 0, -2500), { vel: V(0, 0, -900) }); p.C.hold(o); p.go(DT, [o]); expect(p.C.onIt).toBe(false);
    const q = pit(), u = foe('b', V(0, 0, -2000)); q.C.hold(u); q.go(DT, [u]); expect(q.C.onIt).toBe(true); q.C.orbs = [{ pos: V(0, 0, -1000), radius: 300 }]; q.go(DT, [u]); expect(q.C.onIt).toBe(false);
  });
  it('have the wing guns cross where the target is, when pointing past it', () => {
    const p = pit(), o = foe('a', V(200, 0, -800)); p.C.hold(o); p.go(1, [o]); p.shots.length = 0; p.go(0.4, [o], true); expect(p.C.onIt).toBe(false);
    for (const s of p.shots) { const at = s.pos.clone().addScaledVector(s.dir, p.C.focus / -s.dir.z); expect(Math.hypot(at.x, at.y)).toBeLessThan(0.6); }
    expect(p.C.focus).toBeCloseTo(o.pos.length(), -1);
  });
});

describe('the target', () => {
  it('is kept while it is being shot at, whoever flies across', () => {
    const p = pit(), a = foe('a', V(60, 0, -1500)), b = foe('b', V(-60, 0, -300)); p.go(DT, [a]); aimAt(p.flight, p.C); p.go(0.6, [a], true); p.go(2, [a, b]); expect(p.C.foe?.id).toBe('a');
    a.hull = 0; p.go(DT, [a, b]); expect(p.C.foe?.id).toBe('b');
  });
  it('hands over when a chosen one is beaten, but not to nobody, and never for a peaceful one picked on purpose', () => {
    const p = pit(), a = foe('a', V(0, 0, -900)), b = foe('b', V(300, 0, -900)); p.C.hold(a); p.go(0.1, [a, b]); a.hostile = false; a.adrift = true; p.go(DT, [a, b]); expect(p.C.foe?.id).toBe('b');
    const q = pit(), c = foe('c', V(0, 0, -900)); q.C.hold(c); q.go(0.1, [c]); c.hostile = false; c.adrift = true; q.go(0.2, [c]); expect(q.C.foe?.id).toBe('c');
    const r = pit(), d = foe('d', V(0, 0, -900), { hostile: false }), e = foe('e', V(300, 0, -900)); r.go(0.1, [d, e]); expect(r.C.foe?.id).toBe('e'); r.C.hold(d); r.go(0.5, [d, e]); expect(r.C.foe?.id).toBe('d');
  });
});

describe('T in a fight', () => {
  const a = foe('a', V(0, 0, -2000)), b = foe('b', V(500, 0, -2000)), trader = foe('t', V(-200, 0, -1500), { hostile: false });
  it('leaves traders out of it unless looked straight at', () => {
    const p = new Picker(); let cur: Foe | null = a; const got: string[] = []; for (let i = 0; i < 4; i++) { cur = p.next([a, b, trader], V(), AHEAD, cur, i); got.push(cur!.id); } expect(got).toEqual(['b', 'a', 'b', 'a']);
    expect(new Picker().next([a, b, trader], V(), trader.pos.clone().normalize(), a, 0)?.id).toBe('t');
  });
  it('keeps the only enemy there is, and starts again after a look elsewhere', () => {
    expect(new Picker().next([a, trader], V(), AHEAD, a, 0)?.id).toBe('a');
    const p = new Picker(); p.next([a, b], V(), AHEAD, null, 0); p.next([a, b], V(), AHEAD, a, 1); expect(p.next([a, b], V(), b.pos.clone().normalize(), a, 2)?.id).toBe('b');
  });
});

describe('the view', () => {
  const ride = (o: Partial<Ride> = {}): Ride => ({ pos: V(), quat: new THREE.Quaternion(), vel: V(), free: true, parked: false, boost: 0, pulse: 0, near: 1, stick: { x: 0, y: 0 }, recoil: 0, jolt: V(), ...o });
  it('keeps to the nose through a hard turn, a shade into it, and settles at once', () => {
    const c = new ShipCam(), r = ride(), pos = V(), quat = new THREE.Quaternion(), step = new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), 1 / 60), look = () => { const l = AHEAD.clone().applyQuaternion(quat).applyQuaternion(r.quat.clone().invert()); return Math.atan2(-l.x, -l.z); };
    c.watch(0, r); c.chase(0, { dist: 22, height: 5 }, r, pos, quat);
    const go = (n: number, turn: boolean) => { for (let i = 0; i < n; i++) { if (turn) r.quat.multiply(step); c.watch(1 / 60, r); c.chase(1 / 60, { dist: 22, height: 5 }, r, pos, quat); } };
    go(60, true); expect(look()).toBeGreaterThan(0.01); expect(look()).toBeLessThan(0.08); go(24, false); expect(Math.abs(look())).toBeLessThan(0.01);
  });
  it('is shoved by the guns and by nothing else, and comes back', () => {
    const c = new ShipCam(), pos = V(), quat = new THREE.Quaternion(), still = ride(); c.watch(0, still); c.seat(V(0, 1, -4), still, pos, quat); expect(pos.distanceTo(V(0, 1, -4))).toBeLessThan(1e-6);
    c.seat(V(0, 1, -4), ride({ recoil: 1 }), pos, quat); expect(pos.z).toBeGreaterThan(-4); expect(pos.distanceTo(V(0, 1, -4))).toBeLessThan(0.08); expect(quat.angleTo(still.quat)).toBeLessThan(0.02);
  });
  it('does not mind being put somewhere else, or going very fast', () => {
    const c = new ShipCam(), r = ride({ vel: V(0, 0, -9e6) }); c.watch(0, ride()); r.quat.setFromAxisAngle(V(0, 1, 0), 2); c.watch(1 / 60, r); expect(c.turn.length()).toBe(0); expect(c.head.length()).toBeLessThan(0.1);
  });
});

describe('a kill', () => {
  it('slows the clock for a moment, once, and gives it back', () => {
    const { C } = pit(), o = foe('a', V(0, 0, -500), { hull: 0 }); C.tempo(DT, true); C.landed(o, 10, false, true); let real = 0, game = 0; for (let i = 0; i < 30; i++) { const k = C.tempo(DT, true); expect(k).toBeGreaterThan(0.3); real += DT; game += DT * k; } expect(real - game).toBeGreaterThan(0.03); expect(real - game).toBeLessThan(0.15);
    C.landed(o, 10, false, true); expect(C.tempo(DT, true)).toBe(1);
  });
});

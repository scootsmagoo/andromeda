import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { Ordnance, type Body, type Shot } from '../src/render/ordnance';
import type { World } from '../src/render/world';
import { WEAPONS, type ShotKind } from '../src/universe/arms';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const ship = (id: string, pos: THREE.Vector3, side = 100): Body => ({ id, side, pos, vel: V(), radius: 10 }) as unknown as Body;

/** Open space, with nothing in it but who is given. */
function range(bodies: Body[]) {
  const any = { value: null }, far = { pos: V(1e9), quat: new THREE.Quaternion(), def: { radius: 1 } };
  const world = { pipe: { depthUniforms: {}, exposure: 1, size: new THREE.Vector2(1, 1) }, tex: {}, lit: { uSunV: any, uStarAmb: any }, camPos: V(), nearest: far, planets: [], scene: new THREE.Scene(), fx: new THREE.Scene() } as unknown as World;
  const ord = new Ordnance(world), hurt = new Map<string | number, number>();
  (ord as unknown as { draw: () => void }).draw = () => {};
  ord.onHit = (b, n) => hurt.set(b.id, (hurt.get(b.id) ?? 0) + n);
  const go = (secs: number) => { for (let t = 0; t < secs; t += 1 / 30) { for (const b of bodies) b.pos.addScaledVector(b.vel, 1 / 30); ord.update(1 / 30, t, bodies, V()); } };
  go(0.05);
  const fire = (kind: ShotKind, o: Partial<Shot> = {}) => { const w = WEAPONS.find((q) => q.id === kind)!; ord.fire({ by: 'player', side: -2, kind, pos: V(), vel: V(), dir: V(0, 0, -1), damage: w.damage, range: w.range, speed: w.speed, splash: w.splash, ...o }); };
  return { ord, hurt, go, fire };
}

describe('the guns a ship can buy', () => {
  it('are all different, priced, and worth about their money', () => {
    expect(new Set(WEAPONS.map((w) => w.id)).size).toBe(WEAPONS.length);
    expect(new Set(WEAPONS.map((w) => w.tag)).size).toBe(WEAPONS.length);
    for (const w of WEAPONS) { const dps = w.damage * w.rate * (w.salvo ?? 1); expect(dps, w.id).toBeGreaterThan(20); expect(dps, w.id).toBeLessThan(170); if (w.id !== 'pulse') expect(w.cost, w.id).toBeGreaterThan(5000); }
  });
  it('mortars catch everybody near, and nobody far', () => {
    const a = ship('a', V(0, 0, -600)), b = ship('b', V(70, 0, -600)), c = ship('c', V(400, 0, -600)), r = range([a, b, c]);
    r.fire('mortar'); r.go(1.5);
    expect(r.hurt.get('a')).toBeGreaterThan(40); expect(r.hurt.get('b')).toBeGreaterThan(15); expect(r.hurt.has('c')).toBe(false);
    expect(b.vel.x).toBeGreaterThan(5);
  });
  it('lightning goes from one to the next, less each time, and leaves passers-by out of it', () => {
    const all = [0, 1, 2].map((i) => ship(`f${i}`, V(i * 300, 0, -700))), out = ship('bystander', V(150, 60, -700)), r = range([...all, out]);
    r.fire('arc', { fair: (o) => o !== out });
    const got = all.map((f) => r.hurt.get(f.id) ?? 0);
    expect(got[0]).toBeGreaterThan(got[1]!); expect(got[1]).toBeGreaterThan(got[2]!); expect(got[2]).toBeGreaterThan(0); expect(r.hurt.has('bystander')).toBe(false);
  });
  it('the siege lance goes through one ship and into the next', () => {
    const r = range([ship('a', V(0, 0, -500)), ship('b', V(3, 0, -1500)), ship('c', V(200, 0, -900))]);
    r.fire('nova'); r.go(1);
    expect(r.hurt.get('a')).toBe(210); expect(r.hurt.get('b')).toBe(210); expect(r.hurt.has('c')).toBe(false);
  });
  it('hornets find their own way round', () => {
    const a = ship('a', V(500, 200, -1200)), r = range([a]);
    r.fire('swarm', { target: a, dir: V(-0.4, 0.3, -1).normalize() }); r.go(5);
    expect(r.hurt.get('a')).toBe(15);
  });
  it('the singularity gathers a wing together before it goes off', () => {
    const all = [V(500, 0, -1500), V(-450, 200, -1500), V(0, -500, -1600), V(0, 0, -1500)].map((p, i) => ship(`f${i}`, p)), wide = () => all[0]!.pos.distanceTo(all[1]!.pos), was = wide(), r = range(all);
    r.fire('well'); r.go(4.5);
    expect(wide()).toBeLessThan(was * 0.6);
    r.go(2);
    for (const f of all.slice(0, 3)) expect(r.hurt.get(f.id), String(f.id)).toBeGreaterThan(10);
  });
  it('mines sleep, wake, and go after enemies only', () => {
    const foe = ship('foe', V(0, 0, 420)), out = ship('bystander', V(0, 0, -160)), r = range([foe, out]);
    r.fire('mine', { dir: V(0, 0, 1), fair: (o) => o === foe }); r.go(0.7);
    expect(r.hurt.size).toBe(0);
    r.go(4);
    expect(r.hurt.get('foe')).toBeGreaterThan(50); expect(r.hurt.has('bystander')).toBe(false);
  });
  it('never hurt whoever fired them', () => {
    const me = ship('player', V(), -2), r = range([me, ship('a', V(0, 0, -60))]);
    for (const w of WEAPONS) if (w.id !== 'beam') r.fire(w.id); r.go(8);
    expect(r.hurt.has('player')).toBe(false);
  });
});

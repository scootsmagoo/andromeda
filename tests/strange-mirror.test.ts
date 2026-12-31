import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { ARENA, BEAM, CELL, GAP, GATES, GONG, LEVEL, PATH, PLATES, Plan, STEP, VOID, beamWay, cellAt, reach, type Done } from '../src/game/strange/mirror/plan';
import { QUESTION, facts, howLong, lives } from '../src/game/strange/mirror/lines';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z), ALL = GATES.map((g) => g.by) as Done[], upTo = (n: number) => new Plan(ALL.slice(0, n));
/** Two bodies and one pair of feet: walks the player from corner to corner, and the reflection does the same where its own walls let it. */
function walk(plan: Plan, way: [number, number][]) {
  const me = V(way[0]![0], 0, way[0]![1]), its = V(-me.x, 0, me.z);
  for (const [x, z] of way.slice(1)) for (let i = 0; i < 4000; i++) {
    const dx = x - me.x, dz = z - me.z, l = Math.hypot(dx, dz); if (l < 0.06) break; const was = me.clone(), k = Math.min(0.05, l) / l;
    me.x += dx * k; me.z += dz * k; plan.collide(me, 0.4); me.y = plan.floor({ ...me, y: me.y + 0.3 }); its.x -= me.x - was.x; its.z += me.z - was.z; plan.collide(its, 0.4); its.y = plan.floor({ ...its, y: its.y + 0.3 });
  }
  return { me, its };
}

describe('the ground of the Other Side', () => {
  it('always has a floor, however far down', () => {
    for (const turn of [1, -1] as const) { const p = upTo(7); p.turn = turn; for (let x = -40; x <= 40; x += 1.7) for (let z = 14; z > -300; z -= 1.3) expect(Number.isFinite(p.floor({ x, y: 0, z }))).toBe(true); }
  });
  it('goes up on one side by as much as it goes down on the other', () => {
    const p = new Plan(); for (let z = LEVEL.z0; z > LEVEL.z1; z -= 0.4) expect(p.ground(1, z) + p.ground(-1, z)).toBeCloseTo(0);
    expect(p.ground(1, -78)).toBeCloseTo(LEVEL.n * STEP); p.turn = -1; expect(p.ground(1, -78)).toBeCloseTo(-LEVEL.n * STEP);
  });
  it('keeps each of them on their own side until the last room', () => {
    const p = upTo(7), a = V(0.01, 0, -40), b = V(0.05, 0, ARENA.z); p.collide(a, 0.4); p.collide(b, 0.4); expect(a.x).toBeGreaterThan(0.3); expect(b.x).toBeCloseTo(0.05);
    p.glass = true; p.collide(b, 0.4); expect(b.x).toBeGreaterThan(0.3);
  });
  it('lets nobody past a gate that has not been opened', () => {
    GATES.forEach((g, i) => { for (const [n, past] of [[i, false], [i + 1, true]] as const) { const p = upTo(n); expect(p.room).toBe(n); const { me } = walk(p, [[5, g.z + 3], [5, g.z - 3]]); expect(me.z < g.z).toBe(past); } });
  });
});

describe('what has to be done there', () => {
  it('cannot be done by standing opposite', () => { for (const q of Object.values(PLATES)) expect(Math.hypot(q.mine.m - q.its.m, q.mine.z - q.its.z)).toBeGreaterThan(3); });
  it('can be done on the plates, by leaving the other one behind a wall', () => {
    const p = upTo(1), { me, its } = walk(p, [[4, -30], [4, -38], [8.9, -38], [8.9, -51]]); expect(p.on('plates', 'mine', me)).toBe(true); expect(p.on('plates', 'its', its)).toBe(true);
  });
  it('can be done again with one of them upstairs', () => {
    const p = upTo(2), { me, its } = walk(p, [[5, -63], [5, -81.5], [10, -81.5], [10, -86.6]]); expect(p.on('levels', 'mine', me)).toBe(true); expect(p.on('levels', 'its', its)).toBe(true);
  });
  it('has a way over the room with no floor, with one jump in it that anybody can make', () => {
    const p = upTo(3); let jumps = 0;
    PATH.forEach(([c, r], i) => { const q = cellAt(c, r); expect(p.floor({ x: q.m, y: 0, z: q.z })).toBe(0); expect(p.floor({ x: -q.m, y: 0, z: q.z })).toBe(0); const n = PATH[i + 1]; if (n && Math.abs(n[0] - c) + Math.abs(n[1] - r) !== 1) { jumps++; expect(CELL * 2 - reach(c, r).far - reach(...n).near).toBeLessThan(2.4); } });
    expect(jumps).toBe(1); const g = cellAt(...GAP); expect(p.floor({ x: g.m, y: 0, z: g.z })).toBeLessThan(-20); expect(cellAt(...PATH.at(-1)!).z - CELL / 2).toBeCloseTo(VOID.z1);
  });
  it('rings the gong with a shot from their side, and never from yours', () => {
    const p = upTo(4), from = V(-7, 1.4, -146), dir = V(-GONG.m, GONG.y, GONG.z).sub(from).normalize(); expect(p.cast(from, dir, 60).gong).toBe(true);
    from.x *= -1; dir.x *= -1; expect(p.cast(from, dir, 60).gong).toBe(false); expect(p.cast(V(5, 1.4, -146), V(-1, 0, 0), 60).d).toBeLessThan(5.2);
  });
  it('lights the eye only with their pane out of the way and yours across it', () => {
    expect([[false, false], [true, false], [true, true], [false, true]].map(([a, b]) => beamWay(a!, b!).lit)).toEqual([false, false, false, true]);
    const { me, its } = walk(upTo(5), [[6, -161], [6, -174]]); expect(Math.hypot(me.x - BEAM.m, me.z - BEAM.z)).toBeLessThan(BEAM.reach); expect(Math.hypot(its.x + BEAM.m, its.z - BEAM.z)).toBeGreaterThan(BEAM.reach + 0.3);
  });
});

describe('what it knows', () => {
  it('has something to say about anybody, and nothing it has made up', () => {
    for (const p of [null, undefined, {}, { credits: NaN, hands: [], colonies: [], score: undefined } as never]) { const f = facts(p), said = [...lives(f), howLong(f), ...QUESTION(f)]; expect(lives(f).length).toBeGreaterThanOrEqual(4); for (const s of said) { expect(s).not.toMatch(/undefined|null|NaN|—/); expect(s.length).toBeLessThan(330); } }
  });
  it('counts properly', () => { const f = { ...facts(null), kills: 1, jobs: 3, credits: '12 credits', hours: 1.2 }; const all = lives(f).join(' '); expect(all).toContain('one ship.'); expect(all).toContain('3 cargoes'); expect(howLong(f)).toContain('about an hour'); });
});

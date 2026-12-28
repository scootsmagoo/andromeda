import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { Rng } from '../src/core/rng';
import { freshField } from '../src/game/field-save';
import { findKind } from '../src/game/finds';
import { Ring, TURN } from '../src/game/lockring';
import { LOOSE, throwHurt, throwSpeed, type LooseKind } from '../src/game/loose';
import { skullSdf } from '../src/game/places/bones';
import { spoutAt, spoutHeight } from '../src/game/places/geyser';
import { REGROW, Touched } from '../src/game/touched';
import { body, knock, tumble, under, wake, type Ground } from '../src/game/tumble';

const UP = new THREE.Vector3(0, 1, 0);
const flat = (gravity: number, o: Partial<Ground> = {}): Ground => ({ gravity, sea: -Infinity, up: (_p, out) => out.copy(UP), height: (p) => p.y, setHeight: (p, h) => { p.y = h; }, floor: () => 0, ceiling: () => Infinity, collide: () => {}, ...o });
/** Runs until it stops, and says how long that took. */
const settle = (kind: LooseKind, g: Ground, v: THREE.Vector3, y = 1.2, max = 120) => {
  const b = body(LOOSE[kind].shape, new THREE.Vector3(0, y, 0)), k = knock(); let t = 0, high = 0, hard = 0;
  b.vel.copy(v);
  while (!b.still && t < max) { tumble(b, g, 1 / 60, k); t += 1 / 60; high = Math.max(high, b.pos.y); hard = Math.max(hard, k.speed); expect(b.pos.y - under(b, UP)).toBeGreaterThan(-0.02); }
  return { b, t, high, hard };
};

describe('tumble', () => {
  it('everything thrown comes to rest on the ground, whatever the gravity', () => {
    for (const kind of Object.keys(LOOSE) as LooseKind[]) for (const g of [0.98, 3.7, 9.8, 14]) {
      const r = settle(kind, flat(g), new THREE.Vector3(5, 3, 1));
      expect(r.b.still, `${kind} at ${g}`).toBe(true);
      expect(Math.abs(r.b.pos.y - under(r.b, UP)), `${kind} at ${g}`).toBeLessThan(0.03);
      expect(Number.isFinite(r.b.quat.x)).toBe(true);
    }
  });
  it('goes a good deal further on a small moon', () => {
    const v = new THREE.Vector3(8, 4, 0), far = settle('rock', flat(0.98), v), near = settle('rock', flat(9.8), v);
    expect(far.b.pos.x).toBeGreaterThan(near.b.pos.x * 4);
    expect(far.high).toBeGreaterThan(near.high * 3);
  });
  it('a ball bounces and rolls, and a crate does not', () => {
    const v = new THREE.Vector3(6, 2, 0), ball = settle('ball', flat(9.8), v), crate = settle('crate', flat(9.8), v);
    expect(ball.b.pos.x).toBeGreaterThan(crate.b.pos.x * 2);
  });
  it('rolls downhill', () => {
    const b = body(LOOSE.ball.shape, new THREE.Vector3(0, 0.17, 0)), g = flat(9.8, { floor: (p) => -p.x * 0.3 }), k = knock();
    wake(b); for (let i = 0; i < 120; i++) tumble(b, g, 1 / 60, k);
    expect(b.pos.x).toBeGreaterThan(2);
  });
  it('comes back off a wall, and stays in the room', () => {
    const g = flat(9.2, { collide: (p, r) => { if (p.x > 3 - r) p.x = 3 - r; }, floor: (p) => (p.x < -4 ? -Infinity : 0), ceiling: () => 2.6 });
    const r = settle('ball', g, new THREE.Vector3(14, 5, 0));
    expect(r.b.pos.x).toBeLessThan(3); expect(r.b.pos.x).toBeGreaterThan(-4.5);
    expect(r.high).toBeLessThan(2.7);
  });
  it('floats', () => {
    const b = body(LOOSE.gourd.shape, new THREE.Vector3(0, 2, 0)), g = flat(9.8, { sea: 0, floor: () => -8 }), k = knock();
    for (let i = 0; i < 900; i++) tumble(b, g, 1 / 60, k);
    expect(b.pos.y).toBeGreaterThan(-0.6); expect(b.pos.y).toBeLessThan(0.6);
  });
  it('light things fly faster, and heavy ones hurt more', () => {
    expect(throwSpeed(0.3, 1)).toBeGreaterThan(throwSpeed(24, 1));
    expect(throwSpeed(24, 1)).toBeGreaterThan(throwSpeed(24, 0) * 2);
    expect(throwHurt(24, throwSpeed(24, 1))).toBeGreaterThan(throwHurt(0.3, throwSpeed(0.3, 1)) * 2);
    // A crate has to be thrown to break. Dropping it is not enough.
    expect(throwSpeed(24, 1)).toBeGreaterThan(LOOSE.crate.frail!); expect(settle('crate', flat(9.8), new THREE.Vector3(), 1.4).hard).toBeLessThan(LOOSE.crate.frail!);
  });
});

describe('locks', () => {
  it('opens for somebody who waits for the gap, and not for somebody who does not', () => {
    for (let s = 1; s < 60; s++) {
      const rng = new Rng(s), r = new Ring(() => rng.next(), 3, 1 + (s % 3)); let t = 0;
      while (!r.done && t < 60) { r.tick(1 / 60); t += 1 / 60; if (r.in && Math.abs((((r.at - r.gap + Math.PI * 3) % TURN) + TURN) % TURN - Math.PI) < 0.1) r.strike(); }
      expect(r.done).toBe(true); expect(r.lost).toBe(0); expect(t).toBeLessThan(12);
    }
    const rng = new Rng(3), r = new Ring(() => rng.next()); while (!r.jammed && !r.done) if (!r.in) r.strike(); else r.tick(0.1);
    expect(r.jammed).toBe(true);
  });
  it('never starts a gap on top of the light', () => { for (let s = 1; s < 200; s++) { const rng = new Rng(s); expect(new Ring(() => rng.next()).in).toBe(false); } });
});

describe('touched', () => {
  it('remembers what was taken, and forgets the oldest', () => {
    const save = freshField(), T = new Touched(() => save, () => 0);
    for (let i = 0; i < 1600; i++) T.take(i);
    expect(save.taken!.length).toBe(1500); expect(T.taken(1599)).toBe(true); expect(T.taken(3)).toBe(false);
    // Loading a game changes the list under it.
    const other = freshField(); other.taken = [7]; let s = save; const U = new Touched(() => s, () => 0);
    expect(U.taken(1599)).toBe(true); s = other; expect(U.taken(1599)).toBe(false); expect(U.taken(7)).toBe(true);
  });
  it('plants grow back', () => {
    const save = freshField(); let clock = 100; const T = new Touched(() => save, () => clock);
    expect(T.grown(5)).toBe(1); T.pick(5); expect(T.grown(5)).toBe(0); clock += REGROW / 2; expect(T.grown(5)).toBeCloseTo(0.5, 1); clock += REGROW; expect(T.grown(5)).toBe(1);
    T.pick(6); expect(save.picked!.length).toBe(1);
  });
});

describe('wonders and finds', () => {
  it('a vent keeps to its timetable, and says when it goes next', () => {
    for (let seed = 1; seed < 9; seed++) for (const i of [0, 1, 3]) for (const t of [0, 11.5, 400, 9000.25]) {
      const q = spoutAt(seed, i, t);
      expect(q.from).toBeLessThanOrEqual(t); expect(q.from + q.every).toBeGreaterThan(t); expect(q.last).toBeLessThan(q.every * 0.4);
      expect(spoutAt(seed, i, q.from + q.every + 0.01).from).toBeCloseTo(q.from + q.every, 4);
    }
  });
  it('goes higher where there is less holding it down, within reason', () => {
    expect(spoutHeight(1.5, true)).toBeGreaterThan(spoutHeight(9.8, true)); expect(spoutHeight(0.1, true)).toBeLessThan(80); expect(spoutHeight(9.8, false)).toBeLessThan(spoutHeight(9.8, true));
  });
  it('the skull is hollow, with a way in and bone over it', () => {
    expect(skullSdf(-3.4, 1.2, -0.5)).toBeGreaterThan(0.3); // room for a chest
    let bone = false; for (let y = 1.5; y < 12; y += 0.1) bone ||= skullSdf(-3, y, 0) < 0;
    expect(bone).toBe(true); expect(skullSdf(0, 30, 0)).toBeGreaterThan(10);
  });
  it('the same ground always has the same thing on it, and some of it has nothing', () => {
    const all = Array.from({ length: 400 }, (_, i) => findKind(i * 7919, 'barren'));
    expect(all).toEqual(Array.from({ length: 400 }, (_, i) => findKind(i * 7919, 'barren')));
    const none = all.filter((k) => k === null).length; expect(none).toBeGreaterThan(20); expect(none).toBeLessThan(110); expect(new Set(all).size).toBeGreaterThan(6);
  });
});

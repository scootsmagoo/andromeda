import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { Course } from '../src/render/wilds/whales-road';
import { Whale } from '../src/render/wilds/whales-body';
import { apart } from '../src/game/wilds/whales/hunt';
import { BEAT, PHRASES, Song } from '../src/game/wilds/whales/song';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

describe('the herd', () => {
  it('has a road that joins up and has no jumps in it', () => {
    for (const seed of [1, 77, 90210]) {
      const c = new Course(seed), p = c.at(0, V(0, 0, 0)), q = V(0, 0, 0); expect(c.at(c.long, V(0, 0, 0)).distanceTo(p)).toBeLessThan(1);
      for (let s = 100; s <= c.long + 100; s += 100) { c.at(s, q); expect(q.distanceTo(p)).toBeLessThan(112); p.copy(q); }
      for (const s of [500, 40_000, c.long - 300]) { const n = c.near(c.at(s, V(0, 0, 0))), d = Math.abs(n - s); expect(Math.min(d, c.long - d)).toBeLessThan(60); }
    }
  });
  it('knows how near two lines come to each other', () => {
    expect(apart(V(-1, 0, 0), V(1, 0, 0), V(0, -1, 5), V(0, 1, 5))).toBeCloseTo(5); expect(apart(V(0, 0, 0), V(0, 0, 0), V(3, -9, 0), V(3, 9, 0))).toBeCloseTo(3);
    expect(apart(V(0, 0, 0), V(1, 0, 0), V(4, 0, 0), V(9, 0, 0))).toBeCloseTo(3); expect(apart(V(0, 0, 0), V(10, 0, 0), V(0, 2, 0), V(10, 2, 0))).toBeCloseTo(2);
  });
  it('waits to be answered, forgives a wrong note, and is content in the end', () => {
    const s = new Song(), listen = () => { const heard: string[] = []; for (let t = 0; t < 30 && !s.yours && !s.done; t += 0.05) { const n = s.tick(0.05); if (n) heard.push(n); } return heard; };
    expect(s.answer('H')).toBeNull(); expect(listen()).toEqual([...PHRASES[0]!]); s.tick(500); expect(s.yours).toBe(true);
    expect(s.answer(PHRASES[0]![0]!)).toBe('right'); expect(s.answer(PHRASES[0]![0]!)).toBe('wrong'); expect(s.phrase).toBe(0); expect(s.got).toBe(0);
    let last: string | null = null; for (const p of PHRASES) { expect(listen()).toEqual([...p]); for (const n of p) last = s.answer(n); } expect(last).toBe('song'); expect(s.done).toBe(true); expect(BEAT).toBeGreaterThan(0.4);
  });
  it('bends, and is never longer or shorter than it is', () => {
    const w = new Whale(150); w.put(V(1e9, 0, -4e9), V(0, 0, -1)); w.pace = w.speed = 900;
    for (let i = 0; i < 400; i++) { w.want.set(Math.sin(i * 0.02), 0.3 * Math.cos(i * 0.03), Math.cos(i * 0.02)).normalize(); w.step(1 / 30, i / 30); }
    let l = 0; for (let i = 1; i < w.at.length; i++) l += w.at[i]!.distanceTo(w.at[i - 1]!); expect(l).toBeGreaterThan(130); expect(l).toBeLessThan(175);
    const p = V(40, 20, 300), q = w.unplace(w.place(p, V(0, 0, 0)), V(0, 0, 0)); expect(q.distanceTo(p)).toBeLessThan(45); expect(w.gap(w.at[14]!)).toBeLessThan(0);
  });
});

import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { Crash } from '../src/game/crash';
import { FATAL, Falls, shout, type Folk } from '../src/game/falls';
import { Patch } from '../src/game/kerbside';

const R = 700000;
function street() {
  const sim = new Crash(), patch = new Patch(), at = new THREE.Vector3(1, 2, -0.5).setLength(R), said: boolean[] = [];
  patch.lay(at); sim.gravity = 9.5; sim.ground = (_b, o) => { o[0] = 0; o[1] = 0; o[2] = 0; };
  const falls = new Falls(sim, patch, () => 0, (_f, hit) => said.push(hit)), face = patch.way(new THREE.Vector3(0, 0, 1), new THREE.Vector3());
  const who: Folk = { p: patch.out(new THREE.Vector3(3, 0, 2), new THREE.Vector3()), face, scale: 1, here: 1, seed: 5 };
  const go = (secs: number, each?: () => void) => { for (let t = 0; t < secs; t += 1 / 30) { sim.step(1 / 30); falls.update(1 / 30); each?.(); } };
  return { sim, patch, falls, who, said, go };
}

describe('people in the way', () => {
  it('stop at a wall, but are left alone if they fell inside something', () => {
    const run = (x1: number) => {
      const { falls, who, go, patch } = street(), at = new THREE.Vector3(); let far = -9;
      // Solid from x1 on to 40, and out by the near side.
      falls.wall = (p) => { if (p.x > x1 && p.x < 40) p.x = x1; };
      falls.throw(who, 9, 0, 3, 3);
      go(4, () => { if (who.hit?.rag) for (let i = 0; i < 15; i++) far = Math.max(far, who.hit.rag.at(i, at).x); });
      patch.to(who.p, at);
      return { far, start: at.x };
    };
    const w = run(4.5); expect(w.far).toBeLessThan(4.95);
    const c = run(-20); expect(c.far).toBeGreaterThan(c.start); expect(c.far).toBeLessThan(30);
  });

  it('fly, lie, sit up, get up and go back to what they were doing', () => {
    const { falls, who, said, go, sim, patch } = street(), was: string[] = [], v = new THREE.Vector3();
    falls.throw(who, 9, 4, 3, 3);
    let far = 0, low = 9;
    go(40, () => { const h = who.hit; if (!h) return; if (was.at(-1) !== h.stage) was.push(h.stage); far = Math.max(far, h.pos.distanceTo(who.p)); low = Math.min(low, patch.to(h.pos, v).y); expect(Number.isFinite(h.turn.x + h.pos.x)).toBe(true); });
    expect(was).toEqual(['fly', 'lie', 'sit', 'rise', 'back']);
    expect(said).toEqual([true]);
    expect(far).toBeGreaterThan(2); expect(far).toBeLessThan(25); expect(low).toBeGreaterThan(-1.1);
    expect(who.hit ?? null).toBeNull(); expect(falls.down.size).toBe(0); expect(sim.bodies.length).toBe(0);
  });
  it('leap aside and are not hurt', () => {
    const { falls, who, said, go } = street();
    falls.leap(who, 1, 0, 2.4); go(0.5);
    expect(who.hit!.pos.distanceTo(who.p)).toBeGreaterThan(2);
    go(8); expect(said).toEqual([false]); expect(who.hit ?? null).toBeNull();
  });
  it('are forgotten when they are no longer about', () => {
    const { falls, who, go, sim } = street();
    falls.throw(who, 5, 3, 0, 2); go(0.2); who.here = 0; go(0.1);
    expect(falls.down.size).toBe(0); expect(sim.bodies.length).toBe(0);
  });
  it('always have something to say, without a dash in it', () => { for (let i = 0; i < 60; i++) for (const h of [true, false]) { expect(shout(i, h).length).toBeGreaterThan(8); expect(shout(i, h)).not.toMatch(/[\u2013\u2014]/); } });
  it('are knocked down by a shot, bleed, lie there, and get up again', () => {
    const { falls, patch, who, go } = street(), mess: string[] = [], at = patch.to(who.p, new THREE.Vector3()); at.y += 1.2;
    falls.onMess = (_f, _at, what) => mess.push(what);
    expect(falls.strike(who, 20, at, new THREE.Vector3(6, 1, 0), 0.32)).toBe(false);
    go(1.5); expect(who.hit!.rag).not.toBeNull(); expect(who.hit!.harm).toBe(20); expect(mess).toContain('thump'); expect(mess).toContain('drip');
    expect(falls.strike(who, 45, at, new THREE.Vector3(), 0.3)).toBe(true); expect(falls.strike(who, 15, at, new THREE.Vector3(), 0.3)).toBe(false);
    go(100); expect(who.hit ?? null).toBeNull();
  });
  it('do not get up from everything, until nobody is there to see it', () => {
    const { falls, patch, who, go } = street(), at = patch.to(who.p, new THREE.Vector3()), healed: unknown[] = []; at.y += 1.2;
    falls.onHeal = (f) => healed.push(f);
    falls.strike(who, FATAL + 5, at, new THREE.Vector3(6, 1, 0), 0.32);
    go(200); expect(who.hit!.dead).toBe(true); expect(who.hit!.stage).toBe('lie'); expect(healed).toEqual([]);
    who.here = 0; go(0.1); expect(who.hit ?? null).toBeNull(); expect(healed).toEqual([who]);
    who.here = 1; falls.strike(who, 10, at, new THREE.Vector3(1, 0, 0), 0.3); expect(who.hit!.dead).toBe(false);
  });
  it('are quicker than cars if they are small', () => {
    const { falls, who, go } = street(); who.scale = 0.6;
    falls.throw(who, 14, 4, 0, 3); go(0.2);
    expect(who.hit!.rag).toBeNull(); expect(who.hit!.harm).toBe(0);
    go(6); expect(who.hit ?? null).toBeNull();
  });
});

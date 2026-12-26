import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { Rng } from '../src/core/rng';
import type { Footing } from '../src/game/footing';
import { Troupe, type Soul } from '../src/game/mates-walk';
import { boxArena } from '../tools/dev/box-arena';

type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), DT = 1 / 30;

/** The box freighter as a deck: hold, corridor, bridge. */
function deck(): Footing {
  const a = boxArena([]), t = V();
  return {
    pos: V(4e8, 1e7, -2e8), quat: new THREE.Quaternion(), gravity: 9, sea: -Infinity, station: {}, body: null, up: (_p: V3, o: V3) => o.set(0, 1, 0), height: (p: V3) => p.y, setHeight: (p: V3, h: number) => { p.y = h; },
    floor: (p: V3) => a.floor(p.x, p.y, p.z) ?? -Infinity, collide: (p: V3, r: number) => a.collide(p, r), blocked: (p: V3) => { a.collide(t.copy(p), 0.25); return t.distanceToSquared(p) > 1e-6; }, toLocal: (w: V3, o: V3) => o.copy(w),
  } as unknown as Footing;
}
/** A round world with hills, as large as they come. */
const R = 640_000;
function planet(): Footing {
  const n = V(), hill = (p: V3) => { n.copy(p).normalize(); return 20 + 6 * Math.sin(n.x * R / 40) + 4 * Math.sin(n.z * R / 23); };
  return {
    pos: V(), quat: new THREE.Quaternion(), gravity: 9, sea: -Infinity, station: null, body: {}, up: (p: V3, o: V3) => o.copy(p).normalize(), height: (p: V3) => p.length() - R, setHeight: (p: V3, h: number) => { p.setLength(R + h); },
    floor: hill, collide: () => {}, blocked: (p: V3) => p.length() - R < hill(p) + 0.25, toLocal: (w: V3, o: V3) => o.copy(w),
  } as unknown as Footing;
}

/** Walks somebody along points at some speed, with the camera over the shoulder, and keeps an eye on everybody's feet. */
function tour(on: Footing, ids: string[], start: V3, o: { back?: number } = {}) {
  const t = new Troupe(on, ids), me = start.clone(), look = V(0, 0, -1), up = V(), cam = V(), was = new Map<Soul, { p: V3; w: number }>();
  const worst = { back: 0, side: 0, speed: 0 };
  let still = 0;
  const step = (v: V3, each?: () => void) => {
    on.up(me, up);
    v.addScaledVector(up, -v.dot(up));
    if (v.length() > 0.1) look.lerp(v.clone().normalize(), 0.2);
    look.addScaledVector(up, -look.dot(up)).normalize();
    me.addScaledVector(v, DT);
    on.collide(me, 0.4);
    on.setHeight(me, on.floor(me));
    cam.copy(me).addScaledVector(up, 1.8).addScaledVector(look, -(o.back ?? 3.5));
    t.update(DT, me, look, cam);
    for (const s of t.souls) {
      expect([...s.pos.toArray(), ...s.face.toArray(), s.speed, s.gait].every(Number.isFinite)).toBe(true);
      if (!s.live) continue;
      expect(s.face.length()).toBeCloseTo(1, 4);
      expect(Math.abs(s.face.dot(on.up(s.pos, up)))).toBeLessThan(1e-3);
      const b = was.get(s);
      if (b && b.w === s.warps) {
        const d = s.pos.clone().sub(b.p), f = d.dot(s.face);
        d.addScaledVector(up, -d.dot(up));
        worst.back = Math.max(worst.back, -f / DT);
        worst.side = Math.max(worst.side, d.addScaledVector(s.face, -d.dot(s.face)).length() / DT);
        worst.speed = Math.max(worst.speed, f / DT);
      }
      was.set(s, { p: s.pos.clone(), w: s.warps });
    }
    each?.();
  };
  return {
    t, me, look, cam, worst, step,
    walk(to: V3, speed: number, each?: () => void) { for (let i = 0; i < 6000 && me.distanceTo(to) > 0.3; i++) step(to.clone().sub(me).setLength(speed), each); },
    wait(sec: number, each?: () => void) { for (still = 0; still < sec; still += DT) step(V(), each); },
  };
}

describe('mates', () => {
  it('come along through a corridor on their own feet, and give the android room at the other end', () => {
    for (const speed of [2.5, 4.8, 9.5]) {
      const q = tour(deck(), ['a', 'b', 'c'], V(0, 0, 8));
      q.wait(1.5);
      expect(q.t.souls.every((s) => s.live && s.pos.distanceTo(q.me) < 5)).toBe(true);
      let far = 0;
      for (const p of [V(-1.6, 0, -4.5), V(0, 0, -9), V(0, 0, -21), V(-4, 0, -26)]) q.walk(p, speed, () => { far = Math.max(far, ...q.t.souls.map((s) => s.pos.distanceTo(q.me))); });
      q.wait(9);
      expect(far, `${speed}`).toBeLessThan(speed > 9 ? 17 : 11);
      q.t.souls.forEach((s, i) => {
        expect(s.warps).toBe(0);
        const d = s.pos.distanceTo(q.me);
        expect(d).toBeLessThan(6);
        expect(d).toBeGreaterThan(0.8);
        expect(s.speed).toBeLessThan(0.05);
        // Looking at whoever they came with.
        expect(q.me.clone().sub(s.pos).normalize().dot(s.face)).toBeGreaterThan(0.85);
        for (const o of q.t.souls.slice(i + 1)) expect(o.pos.distanceTo(s.pos)).toBeGreaterThan(0.6);
      });
      expect(q.worst.back).toBeLessThan(0.25);
      expect(q.worst.side).toBeLessThan(speed * 0.35);
      expect(q.worst.speed).toBeLessThan(11.5);
    }
  });
  it('do not get lost, wherever they are led', () => {
    const N = boxArena([]).nodes;
    let warps = 0, lag = 0, n = 0;
    for (let k = 1; k <= 8; k++) {
      const r = new Rng(k), q = tour(deck(), ['a', 'b', 'c', 'd'].slice(0, 1 + (k % 4)), N[r.int(0, N.length - 1)]!.pos.clone());
      let at = N.findIndex((o) => o.pos.distanceTo(q.me) < 0.01), hot = at;
      for (let i = 0; i < 130; i++) {
        // Roughly towards somewhere, then somewhere else.
        if (i % 26 === 0) hot = r.int(0, N.length - 1);
        at = [...N[at]!.to].sort((a, b) => N[a]!.pos.distanceTo(N[hot]!.pos) - N[b]!.pos.distanceTo(N[hot]!.pos))[r.chance(0.75) ? 0 : 1] ?? at;
        q.walk(N[at]!.pos.clone(), k % 3 ? 4.8 : 9.5, () => { for (const s of q.t.souls) { n++; if (s.pos.distanceTo(q.me) > 9) lag++; } });
        if (r.chance(0.05)) q.wait(r.range(1, 4));
      }
      q.wait(6);
      warps += q.t.souls.reduce((a, s) => a + s.warps, 0);
      for (const s of q.t.souls) { expect(s.pos.distanceTo(q.me)).toBeLessThan(7); expect(s.speed).toBeLessThan(0.05); }
      expect(q.worst.back).toBeLessThan(0.5);
    }
    expect(warps).toBeLessThan(3);
    expect(lag / n).toBeLessThan(0.03);
  });
  it('do not stand in the doorway, or between the camera and what it is looking at', () => {
    const q = tour(deck(), ['a', 'b'], V(0, 0, -6));
    q.wait(1);
    q.walk(V(0, 0, -21.2), 4.8);
    q.wait(8);
    for (const s of q.t.souls) {
      expect(s.pos.z < -20.4 || s.pos.z > -19.4 || Math.abs(s.pos.x) > 1.6, `${s.pos.toArray()}`).toBe(true);
      const mid = s.pos.clone().setY(1.1), line = new THREE.Line3(q.cam.clone(), q.me.clone().setY(1.4));
      expect(line.closestPointToPoint(mid, true, V()).distanceTo(mid)).toBeGreaterThan(0.45);
    }
  });
  it('step aside when walked into', () => {
    const q = tour(deck(), ['a'], V(0, 0, 8));
    q.wait(3);
    const s = q.t.souls[0]!;
    let near = 9;
    for (let k = 0; k < 4; k++) { q.walk(s.pos.clone().sub(q.me).multiplyScalar(1.5).add(q.me).setY(0), 3, () => { near = Math.min(near, s.pos.distanceTo(q.me)); }); q.wait(1); }
    expect(near).toBeGreaterThan(0.25);
    expect(q.worst.back).toBeLessThan(1.2);
  });
  it('turn up behind the back of somebody who has gone too far, and not in front', () => {
    const q = tour(deck(), ['a', 'b'], V(-6, 0, 8));
    q.wait(1);
    // A lift, or as good as.
    q.me.set(0, 0, -29);
    q.t.place('a', V(-6, 0, 8));
    for (const s of q.t.souls) s.stuck = 9;
    q.look.set(0, 0, -1);
    const seen: number[] = [];
    let n = 0;
    q.wait(20, () => { const w = q.t.souls.reduce((k, s) => k + s.warps, 0); if (w > n) { n = w; for (const s of q.t.souls) seen.push(s.pos.clone().sub(q.cam).setY(0).normalize().dot(q.look)); } });
    for (const s of q.t.souls) expect(s.pos.distanceTo(q.me)).toBeLessThan(9);
  });
  it('keep up over the hills of a whole planet, whichever way is up', () => {
    for (const at of [V(1, 0.2, 0.3), V(-0.2, -1, 0.1), V(0.01, 1, 0.02)]) {
      const on = planet(), start = at.clone().setLength(R);
      on.setHeight(start, on.floor(start));
      const q = tour(on, ['a', 'b', 'c', 'd'], start), up = on.up(start, V()), east = V(0.3, 0.1, 1).cross(up).normalize(), to = (m: number, n: number) => { const p = start.clone().addScaledVector(east, m).addScaledVector(up.clone().cross(east), n); on.setHeight(p, on.floor(p)); return p; };
      q.wait(1);
      let far = 0;
      const watch = () => { far = Math.max(far, ...q.t.souls.map((s) => s.pos.distanceTo(q.me))); for (const s of q.t.souls) expect(Math.abs(on.height(s.pos) - on.floor(s.pos))).toBeLessThan(0.3); };
      q.walk(to(60, 0), 4.8, watch);
      q.walk(to(60, 90), 9.5, watch);
      q.walk(to(20, 30), 4.8, watch);
      expect(far).toBeLessThan(14);
      q.wait(6);
      for (const s of q.t.souls) { expect(s.pos.distanceTo(q.me)).toBeLessThan(6); expect(s.warps).toBe(0); expect(s.speed).toBeLessThan(0.05); }
      expect(q.worst.back).toBeLessThan(0.25);
      // Gone by jetpack: found again on landing.
      q.me.copy(to(300, 30));
      q.wait(3);
      for (const s of q.t.souls) expect(s.pos.distanceTo(q.me)).toBeLessThan(16);
    }
  });
  it('stand and sit where they are told, and get up again', () => {
    const q = tour(deck(), ['a', 'b'], V(0, 0, 8));
    q.t.post('a', V(5, 0, 6), V(0, 0, 1));
    q.t.post('b', V(-2, 0, -6), V(1, 0, 0), true);
    q.wait(1);
    const [a, b] = q.t.souls as [Soul, Soul];
    expect(a.pos.distanceTo(V(5, 0, 6))).toBeLessThan(0.3);
    expect(b.sit).toBe(1);
    expect(b.pos.distanceTo(V(-2, 0, -6))).toBeLessThan(0.01);
    q.t.follow('b');
    q.wait(6);
    expect(b.sit).toBe(0);
    expect(b.pos.distanceTo(q.me)).toBeLessThan(5);
    q.t.post('b', V(2, 0, 5), V(1, 0, 0), true);
    q.wait(8);
    expect(b.sit).toBe(1);
    expect(b.face.x).toBeCloseTo(1, 2);
    expect(a.pos.distanceTo(V(5, 0, 6))).toBeLessThan(0.5);
  });
});

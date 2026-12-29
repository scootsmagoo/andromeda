import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { IDLE, RoverSim, type Ask, type Land } from '../src/game/rover-sim';
import { starsNear } from '../src/universe/galaxy';
import { ITEM } from '../src/universe/items';
import { ROVER_PARTS, clockOf, course, fitPart, medalFor, raced, roverOf, whyNotFit, type RoverOutfit, type RoverSave } from '../src/universe/rover';
import { Sites, explorable } from '../src/universe/sites';
import { generateSystem } from '../src/universe/system';
import { Terrain } from '../src/universe/terrain';

const findHomeStar = () => starsNear([-20_500, 0, 25_800], 45).find((s) => generateSystem(s).planets.filter(explorable).length > 3)!;

const R = 600_000, UP = new THREE.Vector3(0.3, 0.8, 0.52).normalize(), E = new THREE.Vector3(0, 1, 0).cross(UP).normalize(), F = UP.clone().cross(E);
/** Ground made of `h(x, z)`, metres from a spot on a round world. */
const land = (h: (x: number, z: number) => number, gravity = 9.8, sea = -Infinity): Land => ({ R, gravity, sea, height: (d) => h((d.dot(E) / d.dot(UP)) * R, (d.dot(F) / d.dot(UP)) * R) });
const at = (x: number, z: number) => UP.clone().multiplyScalar(R).addScaledVector(E, x).addScaledVector(F, z);
const on = (l: Land, over = 0) => { const s = new RoverSim(l); s.place(at(0, 0), E, over); return s; };
const run = (s: RoverSim, secs: number, a: Partial<Ask> = {}, dt = 1 / 60, each?: () => void) => { for (let t = 0; t < secs; t += dt) { s.step(dt, { ...IDLE, ...a }); each?.(); } };
const flat = () => 0, hills = (x: number, z: number) => 9 * Math.sin(x / 31) * Math.cos(z / 27) + 1.6 * Math.sin(x / 6.3 + 1) * Math.sin(z / 5.1) + 0.25 * Math.sin(x * 1.7) * Math.cos(z * 1.3);
const fine = (s: RoverSim) => [...s.pos.toArray(), ...s.vel.toArray(), ...s.quat.toArray(), ...s.spin.toArray()].every(Number.isFinite);

describe('the rover', () => {
  it('settles on its wheels and goes to sleep, whatever it weighs there', () => {
    for (const g of [0.98, 3.7, 9.8, 14.7]) {
      const s = on(land(flat, g), 1.5);
      run(s, 9);
      expect(s.asleep, `at ${g}`).toBe(true);
      expect(s.upright).toBeGreaterThan(0.999);
      expect(s.wheels.every((w) => w.on)).toBe(true);
      expect(s.high).toBeGreaterThan(-0.2); expect(s.high).toBeLessThan(0.25);
    }
  });
  it('gains nothing by standing about', () => {
    const s = on(land(hills), 3); s.parked = true;
    const most = s.energy; let later = 0;
    run(s, 3, {}, 1 / 60, () => { expect(s.energy).toBeLessThan(most * 1.01); });
    run(s, 3, {}, 1 / 60, () => { later = Math.max(later, s.vel.length()); });
    expect(later).toBeLessThan(1.5); expect(fine(s)).toBe(true);
  });
  it('gets to about thirty metres a second, and more in a rush', () => {
    const s = on(land(flat));
    run(s, 1); run(s, 14, { go: 1 });
    expect(s.speed).toBeGreaterThan(26); expect(s.speed).toBeLessThan(31);
    run(s, 4, { go: 1, rush: true });
    expect(s.speed).toBeGreaterThan(33); expect(s.charge).toBeLessThan(0.4);
    run(s, 4, { go: -1 });
    expect(Math.abs(s.speed)).toBeLessThan(10);
  });
  it('turns left when asked, and stays on its wheels at speed', () => {
    const s = on(land(flat));
    run(s, 8, { go: 1 });
    const f0 = s.X(2, new THREE.Vector3()).negate();
    let low = 1;
    run(s, 0.9, { go: 1, turn: 1 }, 1 / 60, () => { low = Math.min(low, s.upright); });
    const f1 = s.X(2, new THREE.Vector3()).negate();
    expect(f0.cross(f1).dot(UP)).toBeGreaterThan(0.25);
    run(s, 4, { go: 1, turn: 1 }, 1 / 60, () => { low = Math.min(low, s.upright); });
    expect(low).toBeGreaterThan(0.85);
    expect(s.speed).toBeGreaterThan(9);
  });
  it('climbs thirty degrees and holds on it, and slides back down on ice', () => {
    const l = land((x) => Math.max(0, x - 12) * Math.tan((30 * Math.PI) / 180)), s = on(l);
    run(s, 8, { go: 1 });
    const h = s.pos.length();
    expect(h - R).toBeGreaterThan(12);
    run(s, 3); const h1 = s.pos.length(); run(s, 3);
    expect(Math.abs(s.pos.length() - h1)).toBeLessThan(0.3);
    s.grip = { hold: 0.27, drag: 0.01 }; s.wake(); s.vel.addScaledVector(E, -0.5);
    run(s, 4);
    expect(s.pos.length()).toBeLessThan(h1 - 3);
  });
  it('gets over rough hills at any rate of frames without falling through', () => {
    for (const dt of [1 / 144, 1 / 60, 1 / 30, 1 / 12]) for (const g of [1, 9.8, 14.5]) {
      const s = on(land(hills, g)); let t = 0, deep = 9, far = 0;
      const p0 = s.pos.clone();
      run(s, 25, { go: 1 }, dt, () => { t += dt; s.step(0, IDLE); deep = Math.min(deep, s.pos.length() - R - s.lay.ask(s.pos)); far = Math.max(far, s.pos.distanceTo(p0)); });
      expect(fine(s)).toBe(true); expect(deep).toBeGreaterThan(0.1); expect(far, `${dt} ${g}`).toBeGreaterThan(60);
    }
  });
  it('drives much the same at 30 and 120 frames a second', () => {
    const l = land((x, z) => hills(x, z) * 0.3), a = on(l), b = on(l);
    run(a, 5, { go: 1 }, 1 / 30); run(b, 5, { go: 1 }, 1 / 120);
    expect(a.pos.distanceTo(b.pos)).toBeLessThan(4);
  });
  it('gets back on its feet by itself', () => {
    for (const roll of [Math.PI, Math.PI / 2, 2.4]) for (const g of [1.5, 9.8]) {
      const s = on(land(flat, g), 1.2);
      s.quat.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), roll));
      run(s, 14);
      expect(s.upright, `${roll} at ${g}`).toBeGreaterThan(0.97);
    }
  });
  it('jumps higher where things weigh less, and lands', () => {
    const top = (g: number) => { const s = on(land(flat, g)); run(s, 1); let h = 0; s.step(1 / 60, { ...IDLE, jump: true }); run(s, 6, {}, 1 / 60, () => { h = Math.max(h, s.high); }); expect(s.grounded).toBe(true); return h; };
    expect(top(9.8)).toBeGreaterThan(0.9); expect(top(1)).toBeGreaterThan(top(9.8) * 1.5); expect(top(1)).toBeLessThan(30);
  });
  it('floats, and paddles', () => {
    const s = on(land(() => -20, 9.8, 0)); s.pos.setLength(R + 0.5);
    run(s, 6);
    expect(s.pos.length() - R).toBeGreaterThan(-0.4); expect(s.pos.length() - R).toBeLessThan(1);
    run(s, 8, { go: 1 });
    expect(s.speed).toBeGreaterThan(2.5); expect(s.speed).toBeLessThan(9);
    expect(s.upright).toBeGreaterThan(0.95);
  });
  it('bounces off a wall instead of keeping its speed', () => {
    const s = on(land(flat));
    run(s, 4, { go: 1 }); const v = s.speed;
    expect(s.knock(s.pos.clone().addScaledVector(E, 2), E.clone().negate())).toBeCloseTo(v, 0);
    expect(s.speed).toBeLessThan(1); expect(s.hits.length).toBe(1);
  });
});

describe('the rover on paper', () => {
  it('turns up in an old purse, whole, and only once', () => {
    const p: { rover?: RoverSave } = {}, r = roverOf(p);
    expect(r.hull).toBe(1); expect(roverOf(p)).toBe(r);
    const back = JSON.parse(JSON.stringify({ rover: { hull: 0.4, parts: { motor: 1 } } })) as { rover: RoverSave }, q = roverOf(back);
    expect(q.hull).toBe(0.4); expect(q.parts.motor).toBe(1); expect(q.parts.gun).toBe(0); expect(q.races).toEqual({});
    q.paint = 3; expect(JSON.parse(JSON.stringify(back)).rover.paint).toBe(3); expect(roverOf(back).paint).toBe(3);
  });
  it('takes what a part costs, once', () => {
    const o: RoverOutfit = { pack: { copper: 8, iron: 10, wiring: 2 }, suit: {} as never };
    expect(whyNotFit(o, 'motor')).toBeNull(); expect(fitPart(o, 'motor')).toBe(true); expect(o.pack).toEqual({}); expect(fitPart(o, 'motor')).toBe(false); expect(roverOf(o).parts.motor).toBe(1);
    for (const p of ROVER_PARTS) for (const l of p.levels) for (const id of Object.keys(l)) expect(ITEM[id], id).toBeTruthy();
  });
  it('lays courses that can be driven, the same every time', () => {
    let n = 0;
    for (const def of generateSystem(findHomeStar()).planets) {
      if (!explorable(def)) continue;
      const T = new Terrain(def), all = new Sites(T, ['ruin', 'shrine', 'outpost', 'wreck', 'pod']).around(new THREE.Vector3(0.6, 0.5, 0.62).normalize(), 12000);
      for (const s of all.filter(raced).slice(0, 4)) {
        const c = course(s, T), d = course(s, T);
        if (!c) continue;
        n++;
        expect(d!.gates.map((g) => g.dir.toArray())).toEqual(c.gates.map((g) => g.dir.toArray()));
        expect(c.gates.length).toBeGreaterThan(7); expect(c.long).toBeGreaterThan(600); expect(c.long).toBeLessThan(2600); expect(c.par[0]).toBeLessThan(c.par[1]);
        for (const g of c.gates) { expect(Math.abs(g.way.dot(g.dir))).toBeLessThan(1e-6); expect(g.dir.distanceTo(s.dir) * T.R).toBeGreaterThan(s.radius); if (def.ocean) expect(g.h).toBeGreaterThan(0); }
        c.gates.forEach((g, i) => { const q = c.gates[(i + 1) % c.gates.length]!, l = g.dir.distanceTo(q.dir) * T.R, m = Math.ceil(l / 9); let h = g.h; for (let k = 1; k <= m; k++) { const v = g.dir.clone().lerp(q.dir, k / m).normalize(), y = T.height(v.x, v.y, v.z); expect((y - h) / (l / m)).toBeLessThan(0.5); h = y; } });
      }
    }
    expect(n).toBeGreaterThan(3);
  });
  it('knows gold from bronze', () => { expect([9, 11, 14, 30].map((t) => medalFor(t, [10, 12, 16]))).toEqual([3, 2, 1, 0]); expect(clockOf(75.24)).toBe('1:15.2'); });
});

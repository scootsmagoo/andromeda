import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { Rng } from '../src/core/rng';
import { Firefight, GroundArena, Kit, openArena, type FightInput, type FightOptions, type Guard } from '../src/game/firefight';
import type { Footing } from '../src/game/footing';
import { FRAME, SMALL_ARM, SMALL_ARMS, type ArmId, type GuardRank } from '../src/universe/smallarms';
import { dress } from '../src/render/guards';
import { boxArena } from '../tools/dev/box-arena';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0);
const idle = (feet = V(), look = V(0, 0, -1)): FightInput => ({ eye: feet.clone().setY(feet.y + 1.6), look, feet, trigger: false, pressed: false, aim: false, reload: false, moving: false, sprint: false });
const gone = (g: Guard) => g.state === 'down' || g.state === 'surrender';

/** Plays like somebody who has done this a few times: walks in, shoots what is there, backs off when it hurts. */
function play(seed: number, o: { ranks?: GuardRank[]; arm?: ArmId; difficulty?: number; limit?: number; check?: (f: Firefight, dt: number) => void } = {}) {
  const arena = boxArena(o.ranks), kit = new Kit(), r = new Rng(seed * 77 + 5);
  if (o.arm) { kit.give(o.arm); kit.current = o.arm; }
  const f = new Firefight(arena, { seed, kit, difficulty: o.difficulty ?? 1 } satisfies FightOptions), feet = V(0, 0, 8.5), look = V(0, 0, -1), dt = 1 / 30;
  let side = 1, sideT = 0, seen = 0, ex = 0, ey = 0, errT = 0, trig = 0, hide = false;
  let path: number[] = [], walkT = 0;
  const near = (p: THREE.Vector3) => arena.nodes.reduce((b, n, i) => (n.pos.distanceTo(p) < arena.nodes[b]!.pos.distanceTo(p) ? i : b), 0);
  const way = (a: number, b: number) => {
    const via = new Map<number, number>([[a, -1]]), q = [a];
    while (q.length) { const c = q.shift()!; if (c === b) { const out = [c]; while (via.get(out[0]!)! >= 0) out.unshift(via.get(out[0]!)!); return out; } for (const n of arena.nodes[c]!.to) if (!via.has(n)) { via.set(n, c); q.push(n); } }
    return [];
  };
  const limit = o.limit ?? 240;
  while (f.time < limit && !f.won && !f.lost) {
    const eye = feet.clone().setY(1.65), foes = f.guards.filter((g) => !gone(g));
    const foe = foes.filter((g) => arena.sight(eye, g.pos.clone().setY(g.pos.y + (g.look.crouch > 0.5 ? 0.8 : 1.35)))).sort((a, b) => a.pos.distanceTo(feet) - b.pos.distanceTo(feet))[0];
    seen = foe ? seen + dt : 0;
    if (kit.shield <= 0 && kit.hull < 65) hide = true;
    if (kit.shield > 45) hide = false;
    errT -= dt;
    if (errT < 0) { errT = 0.25; ex = r.gauss() * 0.05; ey = r.gauss() * 0.03; }
    const wish = V();
    if (foe) {
      const to = foe.pos.clone().setY(foe.pos.y + (foe.look.crouch > 0.5 ? 0.8 : 1.2)).sub(eye).normalize();
      to.applyAxisAngle(UP, ex);
      to.y += ey;
      look.lerp(to, 1 - Math.exp(-dt * 7)).normalize();
      sideT -= dt;
      if (sideT < 0) { sideT = r.range(0.6, 1.5); side = -side; }
      wish.copy(look).cross(UP).setY(0).normalize().multiplyScalar(side * 3);
      if (hide) wish.addScaledVector(look, -4.5);
    } else if (!hide && foes.length) {
      walkT -= dt;
      if (walkT <= 0 || !path.length) { walkT = 2; path = way(near(feet), near(foes.sort((a, b) => a.pos.distanceTo(feet) - b.pos.distanceTo(feet))[0]!.pos)).slice(1); }
      const n = path[0];
      if (n !== undefined) {
        wish.copy(arena.nodes[n]!.pos).sub(feet).setY(0);
        if (wish.length() < 0.5) path.shift();
        wish.normalize().multiplyScalar(4);
        look.lerp(wish.clone().normalize(), 0.2).normalize();
      }
    }
    feet.addScaledVector(wish, dt);
    arena.collide(feet, 0.4);
    if (arena.floor(feet.x, 0, feet.z) === null) feet.addScaledVector(wish, -dt);
    trig -= dt;
    const fire = !!foe && seen > 0.38 && !hide || (!!foe && hide && seen > 0.8), press = fire && trig <= 0;
    if (press) trig = Math.max(0.3, 1.05 / f.arm!.rate) * r.range(0.95, 1.3);
    f.update(dt, { eye, look: look.clone(), feet, /* The rail goes off when it is let go of. */ trigger: fire && f.arm!.auto && !(f.arm!.way === 'rail' && f.charge >= 1), pressed: press, aim: !!foe && foe.pos.distanceTo(feet) > 6, reload: !foe && kit.rounds() < f.arm!.mag * 0.5, moving: wish.lengthSq() > 0.1, sprint: false });
    o.check?.(f, dt);
  }
  return f;
}

describe('a boarding', () => {
  it('is won by an average player with the starting pistol about four times in five', () => {
    let won = 0, time = 0, yields = 0;
    const N = 40;
    for (let s = 1; s <= N; s++) {
      const f = play(s);
      if (f.won) { won++; time += f.time; }
      yields += f.guards.filter((g) => g.state === 'surrender').length;
    }
    expect(won / N).toBeGreaterThan(0.68);
    expect(won / N).toBeLessThan(0.95);
    expect(yields).toBeGreaterThan(N * 0.5);
  }, 30_000);
  it('gets harder with the dial and easier with a better gun', () => {
    const rate = (o: Parameters<typeof play>[1]) => { let w = 0; for (let s = 1; s <= 12; s++) if (play(s + 100, o).won) w++; return w / 12; };
    const easy = rate({ difficulty: 0.5 }), hard = rate({ difficulty: 2 }), better = rate({ arm: 'carbine' });
    expect(easy).toBeGreaterThan(0.9);
    expect(hard).toBeLessThan(easy - 0.25);
    expect(better).toBeGreaterThan(0.8);
  }, 60_000);
  it('ends: nobody gets stuck, leaves the floor or stands in a crate', () => {
    for (let s = 200; s < 206; s++) {
      const f = play(s, { ranks: ['guard', 'guard', 'heavy', 'hand', 'hand', 'guard', 'captain', 'hand', 'heavy', 'guard'], limit: 400, check: (q) => {
        for (const g of q.guards) {
          expect(q.arena.floor(g.pos.x, g.pos.y, g.pos.z), `${s} ${g.name}`).not.toBeNull();
          const p = g.pos.clone();
          q.arena.collide(p, 0.2);
          expect(p.distanceTo(g.pos), `${s} ${g.name}`).toBeLessThan(0.05);
        }
      } });
      expect(f.won || f.lost, `seed ${s} still going`).toBe(true);
    }
  }, 60_000);
  it('can be fought with every weapon in the shop', () => {
    for (const w of SMALL_ARMS) {
      let hurt = 0;
      for (let s = 1; s <= 3 && !hurt; s++) { const f = play(s + 40, { arm: w.id, difficulty: 0.6, limit: 60 }); hurt = f.guards.filter((g) => gone(g) || g.hull < g.hullMax).length; for (const g of f.guards) expect(Number.isFinite(g.pos.x + g.pos.y + g.pos.z), w.id).toBe(true); }
      expect(hurt, w.id).toBeGreaterThan(0);
    }
  }, 30_000);
  it('is the same fight for the same seed', () => {
    const a = play(9), b = play(9);
    expect(a.time).toBe(b.time);
    expect(a.guards.map((g) => g.hull)).toEqual(b.guards.map((g) => g.hull));
  });
});

describe('crews', () => {
  it('mind their own business until they see or hear trouble', () => {
    const quiet = new Firefight(boxArena(['hand', 'guard']), { seed: 3 }), far = V(7, 0, 9.4);
    for (let i = 0; i < 60; i++) quiet.update(1 / 30, idle(far, V(0, 0, 1)));
    // Behind the back of nobody in particular, then a bang.
    expect(quiet.guards.every((g) => g.state === 'calm') || quiet.alarmed).toBe(true);
    const loud = new Firefight(boxArena(['hand', 'guard']), { seed: 3 });
    loud.update(1 / 30, { ...idle(far, V(0, 0, 1)), pressed: true, trigger: true });
    expect(loud.alarmed).toBe(true);
  });
  it('come looking, and never all shoot at once', () => {
    const f = new Firefight(boxArena(['guard', 'guard', 'guard', 'guard', 'guard', 'guard']), { seed: 8 }), feet = V(0, 0, 8);
    let first = Infinity, hits = 0;
    f.onHurt = () => hits++;
    const shots: { t: number; by: number }[] = [];
    f.onShot = (_a, p) => { first = Math.min(first, f.time); shots.push({ t: f.time, by: f.guards.reduce((b, g) => (g.pos.distanceTo(p) < f.guards[b]!.pos.distanceTo(p) ? g.id : b), 0) }); };
    f.alarm(feet);
    for (let i = 0; i < 300 && !f.lost; i++) f.update(1 / 30, idle(feet));
    expect(shots.length).toBeGreaterThan(8);
    expect(first).toBeGreaterThan(0.6);
    expect(hits).toBeGreaterThan(0);
    for (const s of shots) expect(new Set(shots.filter((o) => Math.abs(o.t - s.t) < 0.05).map((o) => o.by)).size).toBeLessThanOrEqual(3);
  });
  it('yield when told, drop their guns, and are left alone', () => {
    const f = new Firefight(boxArena(), { seed: 5 });
    let clear = 0;
    f.onClear = () => clear++;
    f.alarm(V(0, 0, 8));
    for (let i = 0; i < 30; i++) f.update(1 / 30, idle(V(0, 0, 8)));
    f.yieldAll();
    expect(f.guards.every((g) => g.state === 'surrender')).toBe(true);
    expect(clear).toBe(1);
    expect(f.drops).toHaveLength(f.guards.length);
    const n = f.kit.hull, i = f.drops.findIndex((d) => d.arm === 'carbine');
    expect(f.take(i)).toBe('carbine');
    expect(f.take(i)).toBeNull();
    expect(f.kit.has('carbine')).toBe(true);
    for (let k = 0; k < 200; k++) f.update(1 / 30, idle(V(0, 0, 8)));
    expect(f.kit.hull).toBe(n);
    expect(clear).toBe(1);
  });
  it('go back to work when it is called off', () => {
    const f = new Firefight(boxArena(), { seed: 6 }), feet = V(0, 0, 8);
    f.alarm(feet);
    for (let i = 0; i < 90; i++) f.update(1 / 30, idle(feet));
    f.callOff();
    for (let i = 0; i < 60; i++) f.update(1 / 30, idle(feet));
    expect(f.guards.every((g) => g.state === 'calm')).toBe(true);
    expect(f.bolts).toHaveLength(0);
  });
});

describe('Claude’s side', () => {
  const range = () => { const f = new Firefight(openArena(), { seed: 2 }); return f; };
  it('counts rounds, reloads by itself and keeps to the rate of fire', () => {
    const f = range(), a = SMALL_ARM.sidearm;
    let shots = 0, reloads = 0;
    f.onShot = () => shots++;
    f.onReload = () => reloads++;
    for (let i = 0; i < 60; i++) f.update(1 / 60, { ...idle(), pressed: true, trigger: true });
    expect(shots).toBeGreaterThanOrEqual(a.rate);
    expect(shots).toBeLessThanOrEqual(a.rate + 1);
    for (let i = 0; i < 260; i++) f.update(1 / 60, { ...idle(), pressed: true, trigger: true });
    expect(reloads).toBeGreaterThanOrEqual(1);
    const g = range();
    g.kit.give('carbine');
    g.swap('carbine');
    let auto = 0;
    g.onShot = () => auto++;
    for (let i = 0; i < 30; i++) g.update(1 / 60, idle());
    for (let i = 0; i < 20; i++) g.update(1 / 10, { ...idle(), trigger: true });
    expect(auto).toBeGreaterThan(17);
    expect(auto).toBeLessThan(21);
  });
  it('spends the shield first, gets it back in peace, and is given one second chance', () => {
    const f = range(), k = f.kit;
    let falls = 0;
    f.onFall = () => falls++;
    f.update(1 / 60, idle());
    f.hurt(30, V(0, 1, -5));
    expect([k.shield, k.hull]).toEqual([30, 100]);
    for (let i = 0; i < 60 * 7; i++) f.update(1 / 60, idle());
    expect(k.shield).toBe(FRAME.shield);
    f.hurt(170, V(0, 1, -5));
    expect(f.lost).toBe(false);
    for (let i = 0; i < 120; i++) f.update(1 / 60, idle());
    f.hurt(500, V(0, 1, -5));
    expect(f.lost).toBe(true);
    expect(falls).toBe(1);
  });
  it('opens doors with the breacher without ending itself', () => {
    const f = new Firefight(boxArena(['hand', 'hand', 'hand']), { seed: 4 });
    f.kit.give('breacher');
    f.swap('breacher');
    f.kit.shield = 0;
    f.kit.hull = 5;
    const feet = V(0, 0, 9), down = V(0, -1, -0.15).normalize();
    for (let i = 0; i < 40; i++) f.update(1 / 30, idle(feet));
    for (let i = 0; i < 20; i++) f.update(1 / 30, { ...idle(feet, down), pressed: i === 0 });
    expect(f.lost).toBe(false);
    expect(f.kit.hull).toBeGreaterThan(0);
  });
  it('keeps its weapons between fights', () => {
    const k = new Kit();
    k.give('arc');
    k.current = 'arc';
    expect(Kit.load(JSON.parse(JSON.stringify(k.save()))).save()).toEqual({ owned: ['sidearm', 'arc'], current: 'arc' });
    expect(Kit.load(null).owned).toEqual(['sidearm']);
  });
});

it('stands on a round planet and still shoots at the ground', () => {
  const R = 5000, on: Footing = {
    pos: V(1e7, 2e6, -3e6), quat: new THREE.Quaternion().setFromAxisAngle(V(0.3, 1, 0.2).normalize(), 1.1), gravity: 9, sea: -Infinity, station: null, body: {} as object,
    up: (p: THREE.Vector3, o: THREE.Vector3) => o.copy(p).normalize(), height: (p: THREE.Vector3) => p.length() - R, setHeight: (p: THREE.Vector3, h: number) => { p.setLength(R + h); },
    floor: () => 12, collide: () => {}, blocked: () => false,
    toLocal: (w: THREE.Vector3, o: THREE.Vector3): THREE.Vector3 => o.copy(w).sub(on.pos).applyQuaternion(on.quat.clone().invert()),
  } as unknown as Footing;
  const feet = V(3, 4, 1).setLength(R + 12).applyQuaternion(on.quat).add(on.pos), g = new GroundArena(on, feet), f = new Firefight(g, { frame: g });
  const at = f.toLocal(feet, V());
  expect(at.length()).toBeLessThan(0.01);
  expect(g.floor(0, 0, 0)).toBeCloseTo(0, 3);
  expect(g.floor(80, 0, 0)!).toBeLessThan(-0.5);
  const hit = g.ray(V(0, 1.6, 0), V(0.8, -0.6, 0).normalize(), 50)!;
  expect(hit.d).toBeCloseTo(1.6 / 0.6, 1);
  expect(hit.normal.y).toBeGreaterThan(0.99);
  expect(f.toWorld(at, V()).distanceTo(feet)).toBeLessThan(0.01);
});

it('dresses every rank of every faction, whatever the seed', () => {
  for (const f of [0, 1, 2, 3, 4, 100]) for (const r of ['hand', 'guard', 'heavy', 'captain'] as const) for (let i = 0; i < 400; i++) {
    const d = dress(f, r, (i * 2654435761) >>> 0);
    expect([...d.cloth, ...d.trim, d.cast].every(Number.isFinite)).toBe(true);
  }
});

describe('the crosshair', () => {
  /** One guard, some way off, who does nothing about it. */
  const range = (d: number, seed: number, arm: ArmId) => {
    const kit = new Kit(); kit.give(arm); kit.current = arm; kit.safe = true;
    const f = new Firefight(openArena(), { seed, kit, guards: [{ pos: V(0, 0, -d), face: V(0, 0, 1), rank: 'heavy', room: 0 }] }); f.lead = () => true; f.guards[0]!.hull = f.guards[0]!.hullMax = 1e6;
    return f;
  };
  it('is red only when the first shot would land, from the hip as well', () => {
    for (const arm of ['sidearm', 'carbine', 'longrifle', 'gatling', 'arc'] as ArmId[]) for (const d of [4, 15, 40, 55]) for (let n = 0; n < 24; n++) {
      if (d > SMALL_ARM[arm].range) continue;
      const f = range(d, n + 1, arm); let got = 0, shots = 0; f.onHit = () => { got++; }; f.onShot = () => { shots++; };
      const off = ((n - 12) / 12) * Math.min(0.2, 1.2 / d), look = V(Math.sin(off), -0.5 / d, -Math.cos(off)).normalize(), inp = { ...idle(), look };
      f.update(1 / 60, inp);
      const red = f.over === 'foe';
      for (let q = 0; q < 90 && !shots; q++) f.update(1 / 60, { ...inp, trigger: true, pressed: !q });
      expect(shots, arm).toBe(1); if (red) expect(got, `${arm} at ${d} m, ${off.toFixed(3)} off`).toBeGreaterThan(0);
    }
  });
  it('says nothing about somebody out of range, or behind a wall', () => {
    const f = range(40, 1, 'scatter'); f.update(1 / 60, { ...idle(), look: V(0, -0.01, -1).normalize() }); expect(f.over).toBeNull();
    const kit = new Kit(), g = new Firefight(openArena({ ray: (from) => (from.z > -3 ? { d: 3, normal: V(0, 0, 1) } : null) }), { kit, guards: [{ pos: V(0, 0, -8), face: V(0, 0, 1), rank: 'guard', room: 0 }] });
    g.update(1 / 60, { ...idle(), look: V(0, -0.05, -1).normalize() }); expect(g.over).toBeNull();
  });
  it('helps with whatever else means harm, and only warns about whoever does not', () => {
    let hurt = 0;
    const ball = (foe: boolean) => { const t = { key: {}, mid: V(0.35, 1.2, -12), r: 0.3, dead: false, foe, soul: true, blow: () => { hurt++; } }; return { line: (p: THREE.Vector3, d: THREE.Vector3, m: number) => { const o = t.mid.clone().sub(p), k = o.dot(d); return k > 0 && k < m && o.lengthSq() - k * k < t.r ** 2 ? { d: k - 0.2, head: false, t } : null; }, near: (_: THREE.Vector3, __: number, out: unknown[]) => { out.push(t); } }; };
    const go = (foe: boolean, x: number) => { const f = new Firefight(openArena(), { kit: new Kit(), guards: [] }); f.quarry = ball(foe); const inp = { ...idle(), look: V(x, -0.033, -1).normalize() }; hurt = 0; f.update(0.3, inp); const over = f.over; f.update(1 / 60, { ...inp, pressed: true }); return [over, hurt]; };
    expect(go(true, 0)).toEqual(['foe', 1]); expect(go(false, -0.06)).toEqual([null, 0]); expect(go(false, 0.029)).toEqual(['other', 1]); expect(go(true, -0.06)).toEqual([null, 0]);
  });
  it('forgives a trigger pulled during a reload or a change of weapon', () => {
    const f = range(10, 1, 'carbine'); let shots = 0; f.onShot = () => { shots++; };
    f.kit.mags.carbine = 10; f.startReload(); f.update(0.3, idle()); f.update(1 / 60, { ...idle(), pressed: true }); expect(shots).toBe(1); expect(f.reload).toBe(0);
    f.swap('sidearm'); f.update(1 / 60, { ...idle(), pressed: true }); for (let i = 0; i < 30; i++) f.update(1 / 60, idle()); expect(shots).toBe(2);
  });
});

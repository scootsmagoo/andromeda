import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { Rng } from '../src/core/rng';
import { Firefight, Kit, openArena, type Ally, type FightInput, type Guard } from '../src/game/firefight';
import { boxArena } from '../tools/dev/box-arena';
import type { ArmId, GuardRank } from '../src/universe/smallarms';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0);
const idle = (feet = V(), look = V(0, 0, -1)): FightInput => ({ eye: feet.clone().setY(feet.y + 1.6), look, feet, trigger: false, pressed: false, aim: false, reload: false, moving: false, sprint: false });
const gone = (g: Guard) => g.state === 'down' || g.state === 'surrender';
const pal = (i: number, skill = 0.5, arm: ArmId = 'sidearm'): Ally => ({ id: `pal${i}`, name: `Pal ${i}`, seed: 900 + i, arm, pos: V(i ? 1.6 : -1.6, 0, 9), face: V(0, 0, -1), skill });

/** The same average player as in firefight.test.ts, with company. */
function play(seed: number, o: { pals?: Ally[]; ranks?: GuardRank[]; difficulty?: number; limit?: number; check?: (f: Firefight, feet: THREE.Vector3) => void } = {}) {
  const arena = boxArena(o.ranks), kit = new Kit(), r = new Rng(seed * 77 + 5), dt = 1 / 30, limit = o.limit ?? 240;
  const f = new Firefight(arena, { seed, kit, difficulty: o.difficulty ?? 1, allies: o.pals }), feet = V(0, 0, 8.5), look = V(0, 0, -1);
  let side = 1, sideT = 0, seen = 0, ex = 0, ey = 0, errT = 0, trig = 0, hide = false, path: number[] = [], walkT = 0;
  const near = (p: THREE.Vector3) => arena.nodes.reduce((b, n, i) => (n.pos.distanceTo(p) < arena.nodes[b]!.pos.distanceTo(p) ? i : b), 0);
  const way = (a: number, b: number) => {
    const via = new Map<number, number>([[a, -1]]), q = [a];
    while (q.length) { const c = q.shift()!; if (c === b) { const out = [c]; while (via.get(out[0]!)! >= 0) out.unshift(via.get(out[0]!)!); return out; } for (const n of arena.nodes[c]!.to) if (!via.has(n)) { via.set(n, c); q.push(n); } }
    return [];
  };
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
    f.update(dt, { eye, look: look.clone(), feet, trigger: fire && f.arm!.auto, pressed: press, aim: !!foe && foe.pos.distanceTo(feet) > 6, reload: !foe && kit.rounds() < f.arm!.mag * 0.5, moving: wish.lengthSq() > 0.1, sprint: false });
    o.check?.(f, feet);
  }
  return f;
}
const rate = (n: number, o: () => Parameters<typeof play>[1], from = 1) => {
  let won = 0, time = 0, downs = 0;
  for (let s = from; s < from + n; s++) { const f = play(s, o()); if (f.won) { won++; time += f.time; } downs += f.allies.filter((a) => a.hull < a.hullMax * 0.36).length; }
  return { won: won / n, time: time / Math.max(1, won), downs: downs / n };
};

describe('friends in a fight', () => {
  it('help, without winning it alone', () => {
    // A hard boarding, where there is room to be of use.
    const alone = rate(24, () => ({ difficulty: 1.6 })), one = rate(24, () => ({ difficulty: 1.6, pals: [pal(0)] }));
    expect(one.won).toBeGreaterThan(alone.won + 0.05);
    expect(one.won).toBeLessThan(0.93);
    // With Claude standing about unarmed, it does not end well for anybody else either.
    const f = new Firefight(boxArena(), { seed: 3, difficulty: 1.15, allies: [pal(0)] }), feet = V(0, 0, 8.5);
    f.alarm(feet);
    for (let i = 0; i < 30 * 60 && !f.won && !f.lost; i++) f.update(1 / 30, idle(feet));
    expect(f.won).toBe(false);
  }, 60_000);
  it('stay near, stand on the floor, and hold their fire until the alarm', () => {
    let far = 0, steps = 0, away = 0;
    for (let s = 1; s <= 6; s++) play(s, { pals: [pal(0), pal(1, 0.9, 'carbine')], check: (f, feet) => {
      if (!f.alarmed) expect(f.bolts.some((b) => b.pal)).toBe(false);
      expect(f.standing).toBeLessThanOrEqual(f.guards.length);
      for (const a of f.allies) {
        expect([...a.pos.toArray(), ...a.face.toArray(), ...Object.values(a.look)].every(Number.isFinite)).toBe(true);
        expect(f.arena.floor(a.pos.x, a.pos.y, a.pos.z)).not.toBeNull();
        const p = a.pos.clone();
        f.arena.collide(p, 0.2);
        expect(p.distanceTo(a.pos)).toBeLessThan(0.05);
        if (a.state === 'down') continue;
        const d = a.pos.distanceTo(feet);
        far = Math.max(far, d);
        steps++;
        if (d > 11) away++;
      }
    } });
    expect(far).toBeLessThan(22);
    expect(away / steps).toBeLessThan(0.05);
  }, 60_000);
  it('never hit Claude or each other, and are never hit by Claude', () => {
    const f = new Firefight(openArena(), { seed: 2, allies: [pal(0), pal(1)] }), [a, b] = f.allies as [typeof f.allies[0], typeof f.allies[0]];
    a.pos.set(0, 0, -5);
    for (let i = 0; i < 90; i++) f.update(1 / 30, { ...idle(), pressed: i % 10 === 0 });
    expect([a.hull, a.shield]).toEqual([a.hullMax, a.shieldMax]);
    expect(f.marked).toBeNull();
    f.bolts.push({ arm: 'sidearm', look: 'bolt', pos: V(0, 1, 3), was: V(0, 1, 3), dir: V(0, 0, -1), speed: 46, left: 20, damage: 50, by: null, warned: true, pal: b });
    const had = f.kit.shield;
    for (let i = 0; i < 20; i++) f.update(1 / 30, idle());
    expect(f.kit.shield).toBe(had);
    expect(a.shield).toBe(a.shieldMax);
  });
  it('draw fire, sit down when they have had enough, and get up when it is over', () => {
    const f = new Firefight(boxArena(['guard', 'guard', 'heavy', 'guard']), { seed: 11, difficulty: 1.6 }), feet = V(7.5, 0, 9), said: string[] = [];
    let downs = 0, ups = 0, clear = 0;
    f.onAllyDown = () => downs++;
    f.onAllyUp = () => ups++;
    f.onAllyLine = (_a, t) => said.push(t);
    f.onClear = () => clear++;
    // Late, and in the thick of it.
    const a = f.addAlly({ ...pal(0, 0.1), pos: V(0, 0, 0), hull: 20, shield: 0 });
    f.alarm(a.pos);
    for (let i = 0; i < 30 * 40 && a.state !== 'down'; i++) { f.kit.shield = 60; a.pos.set(0, 0, 0); f.update(1 / 30, idle(feet)); }
    expect(a.state).toBe('down');
    for (let i = 0; i < 60; i++) f.update(1 / 30, idle(feet));
    expect([a.hull, a.look.sit, downs, f.lost, f.drops.length]).toEqual([0, 1, 1, false, 0]);
    f.yieldAll();
    for (let i = 0; i < 90; i++) f.update(1 / 30, idle(feet));
    expect([clear, ups, a.state, a.look.sit]).toEqual([1, 1, 'calm', 0]);
    expect(a.hull).toBeGreaterThan(0);
    expect(said.length).toBeGreaterThan(1);
  });
  it('are the same for the same seed', () => {
    const [a, b] = [0, 1].map(() => play(4, { pals: [pal(0)] })) as [Firefight, Firefight];
    expect(a.time).toBe(b.time);
    expect(a.allies[0]!.pos).toEqual(b.allies[0]!.pos);
  });
});

/** Set BALANCE to a number of fights to print the table. */
const env = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {}, BALANCE = +(env.BALANCE ?? 0);
it.runIf(BALANCE)('balance table', () => {
  const N = BALANCE, big: GuardRank[] = ['guard', 'guard', 'hand', 'hand', 'heavy', 'guard', 'hand', 'captain', 'hand'];
  for (const [name, difficulty, ranks] of [['usual', 1, undefined], ['boarding', 1.15, undefined], ['scaled', 1.15, undefined], ['hard', 1.6, undefined], ['big ship', 1.15, big]] as const) {
    if (env.ROWS && !['boarding', 'hard'].includes(name)) continue;
    const row = [['none', []], ['one 0.2', [0.2]], ['one 0.5', [0.5]], ['one 0.9', [0.9]], ['two 0.5', [0.5, 0.5]]] as const;
    console.log(name, row.filter(([k]) => !env.ROWS || k === 'one 0.5').map(([k, l]) => { const q = rate(N, () => ({ difficulty: difficulty + (name === 'scaled' ? 0.2 * l.length : 0), ranks: ranks && [...ranks], pals: l.map((s, i) => pal(i, s)) })); return `${k}: ${Math.round(q.won * 100)}% ${Math.round(q.time)}s downs ${q.downs.toFixed(2)}`; }).join(' | '));
  }
}, 600_000);

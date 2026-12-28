import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { Brood, STATS, type Foe, type Host } from '../src/game/brood';
import type { Lair } from '../src/game/brood-rig';
import { digCave, planCave } from '../src/universe/cave';
import { densOf } from '../src/universe/cave-dens';
import { finish } from '../src/universe/hollow';
import { SMALL_ARMS } from '../src/universe/smallarms';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), DT = 1 / 30;
const dig = (seed: number, tier: 1 | 2 | 3) => finish(digCave(planCave(seed, tier, 'crystal')));
const lairOf = (c: ReturnType<typeof dig>): Lair => { const R = c.rock; return { dist: (x, y, z) => R.at(x, y, z), normal: (x, y, z, o) => R.normal(x, y, z, o), ray: (p, v, m) => R.ray(p, v, m), floor: (x, y, z) => R.floor(x, y, z, 14), ceiling: (x, y, z) => R.ceiling(x, y, z), nodes: c.nodes, push: (p, r) => { R.push(p, Math.min(r, 1.35)); } }; };
/** Nobody is really hurt. */
class Dummy implements Host {
  me: Foe = { pos: V(), vel: V(), ally: null }; hurts = 0; dead: string[] = []; said = new Set<string>();
  foes() { return [this.me]; } lamp() { return true; } hurt(_w: Foe, d: number) { this.hurts += d; } told() {} voice(w: string) { this.said.add(w); } boom() {} shake() {} crunch() {} died(b: { kind: string }) { this.dead.push(b.kind); }
}
const sound = (B: Brood, L: Lair) => { for (const x of B.all) { const p = x.rig.pos; expect(Number.isFinite(p.x + p.y + p.z + x.rig.up.x + x.rig.fwd.x), `${x.kind} is somewhere`).toBe(true); expect(L.dist(p.x, p.y, p.z), `${x.kind} ${x.state} is out of the rock`).toBeGreaterThan(-0.35); for (const l of x.rig.legs) expect(l.foot.distanceTo(p), `${x.kind} ${x.state} keeps its feet`).toBeLessThan(9); } };

describe('what lives in caves', () => {
  it('starts in the open, on something, and nowhere near the door', () => {
    for (let s = 1; s < 9; s++) for (const tier of [1, 3] as const) { const c = dig(s * 71, tier), L = lairOf(c), D = densOf(c); expect(D.length).toBeGreaterThan(4); expect(new Set(D.map((d) => d.id)).size).toBe(D.length); expect(D.some((d) => d.kind === 'mother')).toBe(tier === 3); for (const d of D) { expect(L.dist(...d.at), d.id).toBeGreaterThan(-0.3); expect(Math.hypot(d.at[0], d.at[2]), d.id).toBeGreaterThan(8); } }
  }, 60_000);
  for (const kind of ['skitter', 'hanger', 'spitter', 'ram', 'wing', 'mother'] as const) it(`${kind}: finds somebody in the next hall, gets at them, and dies of it`, () => {
    const c = dig(kind === 'mother' ? 5 : 11, 3), L = lairOf(c), H = new Dummy(), B = new Brood(L, H, { seed: 3, tier: 3, hue: [1, 1, 1], hue2: [1, 1, 1] }, null, null), halls = c.plan.halls.filter((h) => h.kind === 'hall' || h.kind === 'end'), h = halls[halls.length - 1]!;
    const y = (x: number, z: number) => c.rock.floor(x, h.y + 1, z, 9)!; H.me.pos.set(h.x, y(h.x, h.z), h.z);
    const at = V(h.x + 5, y(h.x + 5, h.z), h.z), x = B.add({ id: 'x', kind, at: kind === 'wing' ? at.setY(at.y + 2) : at, den: h.id, up: V(0, 1, 0) }, true);
    for (let t = 0; t < 30 && !H.hurts; t += DT) { B.update(DT, t); sound(B, L); } expect(H.hurts, 'it got there').toBeGreaterThan(0);
    // It follows somebody who has gone further off, too.
    const n = c.nodes[c.path[c.path.length - 9]!]!.pos; if (kind !== 'mother') { H.me.pos.set(...n); x.seen.copy(H.me.pos); x.seenAt = 30; let near = 99; for (let t = 30; t < 60; t += DT) { x.seenAt = t; x.seen.copy(H.me.pos); B.update(DT, t); sound(B, L); near = Math.min(near, x.rig.pos.distanceTo(H.me.pos)); } expect(near, 'and kept up').toBeLessThan(kind === 'spitter' ? 22 : 6); }
    const arm = SMALL_ARMS[0]!; let shots = 0; while (x.state !== 'dead' && shots++ < 600) { x.mark.blow({ damage: 15, dir: V(0, 0, -1), at: x.rig.pos.clone(), punch: 2, how: 'shot', arm }); B.update(DT, 60 + shots * DT); } expect(x.state).toBe('dead'); expect(H.dead).toContain(kind); expect(shots).toBeGreaterThan(kind === 'skitter' ? 0 : 1);
    for (let t = 0; t < 4; t += DT) B.update(DT, 90 + t); sound(B, L); expect(STATS[kind].name.length).toBeGreaterThan(2);
  }, 60_000);
  it('minds being shoved, frozen, lifted, burned and pulled', () => {
    const c = dig(11, 2), L = lairOf(c), H = new Dummy(), B = new Brood(L, H, { seed: 3, tier: 2, hue: [1, 1, 1], hue2: [1, 1, 1] }, null, null), h = c.plan.halls.find((q) => q.kind === 'end')!, y = c.rock.floor(h.x, h.y + 1, h.z, 9)!, arm = SMALL_ARMS[0]!; H.me.pos.set(h.x, y, h.z + 6);
    const make = (k: 'skitter' | 'spitter') => B.add({ id: `${k}${B.all.length}`, kind: k, at: V(h.x, y, h.z), den: h.id, up: V(0, 1, 0) }, true), hit = (x: ReturnType<typeof make>, how: 'shove' | 'cold' | 'lift' | 'fire' | 'pull', damage: number, punch: number) => x.mark.blow({ damage, dir: V(1, 0.3, 0).normalize(), at: x.rig.pos.clone(), punch, how, arm });
    let x = make('spitter'); hit(x, 'shove', 4, 12); expect(x.state).toBe('tumble'); for (let i = 0; i < 90; i++) { B.update(DT, i * DT); sound(B, L); } expect(x.state).not.toBe('tumble');
    x = make('skitter'); for (let i = 0; i < 20; i++) hit(x, 'cold', 0.3, 0); expect(x.state).toBe('frozen'); x.mark.blow({ damage: 15, dir: V(0, 0, 1), at: x.rig.pos.clone(), punch: 1, how: 'shot', arm }); expect(x.state).toBe('dead');
    x = make('spitter'); hit(x, 'lift', 0, 0); const was = x.rig.pos.y; for (let i = 0; i < 60; i++) B.update(DT, 9 + i * DT); expect(x.rig.pos.y).toBeGreaterThan(was + 0.4);
    x = make('skitter'); hit(x, 'fire', 1, 0); for (let i = 0; i < 90; i++) B.update(DT, 12 + i * DT); expect(x.state).toBe('dead');
  }, 60_000);
});

import { describe, expect, it } from 'vitest';
import { KINDS, kindOf, grow, plan, type Shape } from '../src/render/wilds/belt-shape';
import { along, river } from '../src/render/wilds/belt-field';
import { RIVER } from '../src/render/wilds/belt-look';
import { CORE, dig } from '../src/render/wilds/belt-route';
import { SOFTLY, ORE } from '../src/game/wilds/belt/words';
import { GOOD } from '../src/universe/trade';
import { ITEM } from '../src/universe/items';
import * as THREE from 'three';

const all = <T>(g: Generator<void, T>): T => { let r = g.next(); while (!r.done) r = g.next(); return r.value; };

describe('The Shoals', () => {
  it('comes in every kind, and the same seed is the same kind', () => {
    const got = new Set(Array.from({ length: 200 }, (_, i) => kindOf(i * 7919))); expect(got.size).toBe(KINDS.length); expect(kindOf(42)).toBe(kindOf(42));
  });
  it('digs up only things that exist', () => { for (const k of KINDS) { for (const g of ORE[k].goods) expect(GOOD[g], g).toBeTruthy(); for (const i of ORE[k].items) expect(ITEM[i as keyof typeof ITEM], i).toBeTruthy(); } expect(SOFTLY.clamp).toHaveLength(4); });
  it('is thickest along its own bend', () => {
    const p = new THREE.Vector3(); for (const s of [-30e3, 0, 30e3]) { along(s, 0, 0, p); expect(river(p.x / 1e3, p.y / 1e3, p.z / 1e3)).toBeGreaterThan(0.95); along(s, RIVER.wide * 2500, 0, p); expect(river(p.x / 1e3, p.y / 1e3, p.z / 1e3)).toBeLessThan(0.05); }
  });
  it('carves rocks that are solid in the middle and closed all round', () => {
    for (const [kind, how] of [['iron', 0], ['ice', 1], ['carbon', 2]] as const) {
      const S = all(grow(plan(kind, 5, how), false, [0.2])) as Shape; expect(S.at(0, 0, 0)).toBeLessThan(-0.2);
      for (let i = 0; i < 40; i++) { const z = (i / 39) * 2 - 1, a = i * 2.4, k = Math.sqrt(1 - z * z), g = S.at(Math.cos(a) * k * 1.6, z * 1.6, Math.sin(a) * k * 1.6); expect(g).toBeGreaterThan(0); expect(Number.isFinite(g)).toBe(true); }
    }
  });
  it('has two tunnels that a ship can fly and that keep out of each other’s way', () => {
    for (let seed = 1; seed < 7; seed++) {
      const { way, back } = dig(seed, () => 5200), p = { x: 0, y: 0, z: 0 }, q = { x: 0, y: 0, z: 0 }, d = { x: 0, y: 0, z: 0 }, e = { x: 0, y: 0, z: 0 }; expect(way.length).toBeGreaterThan(back.length); let least = 1e9;
      for (const R of [way, back]) { const n = { s: 0, d: 0 }; R.at(R.length, p); expect(Math.hypot(p.x, p.y, p.z)).toBeLessThan(CORE); R.at(0, p); expect(Math.hypot(p.x, p.y, p.z)).toBeGreaterThan(5000); for (let s = 400; s < R.length - 200; s += 100) { R.dir(s, d); R.dir(s + 100, e); expect(d.x * e.x + d.y * e.y + d.z * e.z).toBeGreaterThan(0.93); R.at(s, p); R.near(p.x, p.y, p.z, n); expect(n.d).toBeLessThan(2); expect(Math.abs(n.s - s)).toBeLessThan(5); expect(R.wide(s)).toBeGreaterThan(90); } }
      for (let s = 0; s < way.length; s += 200) { way.at(s, p); if (Math.hypot(p.x, p.y, p.z) < CORE + 700) continue; for (let t = 0; t < back.length; t += 200) { back.at(t, q); if (Math.hypot(q.x, q.y, q.z) > CORE + 700) least = Math.min(least, Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z)); } } expect(least).toBeGreaterThan(500);
    }
  });
});

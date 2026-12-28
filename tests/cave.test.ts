import { describe, expect, it } from 'vitest';
import { cutCave, planCave, type Cave, type P3, type Theme } from '../src/universe/cave';
import { finish, skin } from '../src/universe/hollow';

const THEMES: Theme[] = ['crystal', 'ice', 'lava', 'fungal', 'flooded', 'bone'];
const all = Array.from({ length: 24 }, (_, i) => ({ seed: 1000 + i * 7919, tier: ((i % 3) + 1) as 1 | 2 | 3, theme: THEMES[i % 6]! }));
const known = new Map<number, Cave>(), cave = (i: number) => { let c = known.get(i); if (!c) known.set(i, (c = cutCave(all[i]!.seed, all[i]!.tier, all[i]!.theme))); return c; };

/** Feet, as the game has them: a step at a time, pushed out of walls, never through one. True if it got there. */
function walk(c: Cave, from: P3, to: P3, jet: boolean): string | null {
  const p = { x: from[0], y: from[1], z: from[2] }, R = c.rock;
  if (jet) p.y = Math.max(p.y, Math.min(to[1] + 0.4, R.ceiling(p.x, p.y, p.z) - 1.9));
  for (let i = 0; i < 400; i++) {
    const dx = to[0] - p.x, dz = to[2] - p.z, d = Math.hypot(dx, dz);
    if (d < 0.2) { p.x = to[0]; p.z = to[2]; p.y = R.floor(p.x, p.y, p.z) ?? 99; } if (d < 0.2) return Math.abs(p.y - to[1]) < 1 ? null : `ended ${(p.y - to[1]).toFixed(1)} m off`;
    p.x += (dx / d) * 0.15; p.z += (dz / d) * 0.15;
    if (jet) p.y = Math.min(p.y + 0.4, Math.max(to[1] + 0.4, p.y), R.ceiling(p.x, p.y, p.z) - 1.9);
    R.push(p, 0.4);
    const f = R.floor(p.x, p.y, p.z), top = R.ceiling(p.x, p.y, p.z);
    if (f === null) return 'no floor';
    if (!jet || p.y < f) p.y = f;
    if (top - f < 1.85) return `low ceiling ${(top - f).toFixed(2)}`;
  }
  return 'stuck';
}

describe('caves', () => {
  it('are the same for everybody', () => { expect(planCave(5, 2, 'ice')).toEqual(planCave(5, 2, 'ice')); });
  it('have an end, a door and pockets, whatever the seed', () => {
    for (let s = 0; s < 300; s++) { const p = planCave(s * 31 + 1, ((s % 3) + 1) as 1, THEMES[s % 6]!); expect(p.halls.filter((h) => h.kind === 'end').length).toBe(1); expect(p.halls[0]!.kind).toBe('entry'); expect(p.max[0] - p.min[0]).toBeLessThan(220); }
  });
  it('can be walked, or jetted, from the door to the end and back', () => {
    const bad: string[] = [];
    all.forEach((o, i) => {
      const c = cave(i);
      if (c.path.length < 8) bad.push(`${o.seed} no path`);
      c.nodes.forEach((n, k) => { if (n.door === Infinity && n.to.length) bad.push(`${o.seed} ${o.theme} node ${k} cut off`); for (const j of n.to) { const m = c.nodes[j]!, r = walk(c, n.pos, m.pos, !!n.hop?.includes(j) && m.pos[1] > n.pos[1] + 1); if (r) bad.push(`${o.seed} ${o.theme} ${k}>${j} hall ${n.hall}: ${r}`); } });
    });
    expect(bad.slice(0, 20)).toEqual([]);
  }, 120000);
  it('has no way out but the way out', () => {
    for (let i = 0; i < all.length; i += 5) {
      const R = cave(i).rock, [nx, ny, nz] = R.n, sy = nx + 1, sz = sy * (ny + 1);
      let open = 0;
      for (let k = 0; k <= nz; k++) for (let j = 0; j <= ny; j++) for (let x = 0; x <= nx; x += j === 0 || j === ny || k === 0 || k === nz ? 1 : nx) if (R.data[x + j * sy + k * sz]! > 0) open++;
      expect(open).toBe(0);
    }
  });
  it('looks the way it feels: every corner of the mesh lies on the wall that bullets and feet know', () => {
    for (let i = 0; i < 6; i++) {
      const R = cave(i).rock, P = finish(skin(R)); let worst = 0, sum = 0, n = 0, edges = 0; const once = new Map<string, number>();
      for (const p of P) {
        for (let v = 0; v < p.pos.length; v += 3) { const d = Math.abs(R.at(p.pos[v]!, p.pos[v + 1]!, p.pos[v + 2]!)); worst = Math.max(worst, d); sum += d; n++; }
        const at = (a: number) => `${p.pos[a * 3]!.toFixed(3)},${p.pos[a * 3 + 1]!.toFixed(3)},${p.pos[a * 3 + 2]!.toFixed(3)}`;
        for (let t = 0; t < p.idx.length; t += 3) for (const [a, b] of [[0, 1], [1, 2], [2, 0]] as const) { const x = at(p.idx[t + a]!), y = at(p.idx[t + b]!), k = x < y ? `${x}|${y}` : `${y}|${x}`; once.set(k, (once.get(k) ?? 0) + 1); }
      }
      // Watertight: no edge belongs to one triangle only.
      for (const c of once.values()) if (c === 1) edges++;
      expect(sum / n).toBeLessThan(0.04); expect(worst).toBeLessThan(0.4); expect(edges).toBe(0);
    }
  }, 60000);
  it('answers alike whether asked by eye or by foot', () => {
    const c = cave(2), R = c.rock;
    for (const n of c.nodes) { const y = n.pos[1] + 1.2, h = R.ray({ x: n.pos[0], y, z: n.pos[2] }, { x: 0, y: -1, z: 0 }, 9), f = R.floor(n.pos[0], n.pos[1], n.pos[2])!; expect(h).not.toBeNull(); expect(Math.abs(y - h!.d - f)).toBeLessThan(0.06); }
  });
  it('is dug quickly enough', () => { const t = performance.now(); cutCave(77, 3, 'crystal'); expect(performance.now() - t).toBeLessThan(6000); });
});

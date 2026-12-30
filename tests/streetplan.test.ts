import { describe, expect, it } from 'vitest';
import { CityLayout, roadHalf, walkWidth, type Block, type BlockKind } from '../src/universe/citylayout';
import { capitalStars } from '../src/universe/civ';
import { streetPlan, streetSolids } from '../src/universe/streetplan';
import { generateSystem } from '../src/universe/system';
import { Terrain } from '../src/universe/terrain';

const ground = new Terrain(generateSystem(capitalStars()[1]!.star).planets.find((p) => p.type === 'city')!);
const STYLES = ['brass', 'clean', 'patched', 'crystal', 'organic'] as const;
const some = (L: CityLayout, kind: BlockKind, n: number) => {
  const out: Block[] = [];
  for (let i = 0; i < 60000 && out.length < n; i++) { const o = L.block(i % 6, Math.floor(((i * 0.618) % 1) * L.N), Math.floor(((i * 0.7548) % 1) * L.N)); if (o?.kind === kind) out.push(o); }
  return out;
};

describe('street furniture', () => {
  it('is finite, the same each time, and leaves the middle of every pavement and the crossings free', () => {
    for (const style of STYLES) {
      const L = new CityLayout(ground, style);
      for (const kind of ['built', 'plaza', 'park', 'port'] as const) for (const o of some(L, kind, 5)) {
        const look = L.look(o), plan = streetPlan(o, look, style);
        expect(plan.length).toBeGreaterThan(20);
        expect(streetPlan(o, look, style)).toEqual(plan);
        for (const f of plan) if (!Number.isFinite(f.x + f.z + f.a + f.hx + f.hz + f.t) || f.hx <= 0 || f.hz <= 0) throw new Error(`${style} ${kind} ${JSON.stringify(f)}`);
        // Where people walk, as CityLayout.walks has it, from outside each lot.
        const w = [walkWidth(o.cx), walkWidth(o.cx + 1), walkWidth(o.cy), walkWidth(o.cy + 1)].map((v) => v * 0.42), line = [o.lot[0] - w[0]!, o.lot[1] + w[1]!, o.lot[2] - w[2]!, o.lot[3] + w[3]!];
        for (const s of streetSolids(o, look, style)) {
          const gap = Math.min(Math.abs(s.x - line[0]!) - s.hx, Math.abs(s.x - line[1]!) - s.hx, Math.abs(s.z - line[2]!) - s.hz, Math.abs(s.z - line[3]!) - s.hz);
          if (gap < 0.95) throw new Error(`${style} ${kind} in the way ${JSON.stringify(s)} by ${gap}`);
          // Nothing solid within a crossing.
          const ax = o.lu / 2 - Math.abs(s.x) - s.hx, az = o.lv / 2 - Math.abs(s.z) - s.hz, rx = roadHalf(o.cx + (s.x > 0 ? 1 : 0)), rz = roadHalf(o.cy + (s.z > 0 ? 1 : 0));
          if (ax < rx || az < rz || (ax < rx + 4 && az < rz + 4)) throw new Error(`${style} ${kind} on the crossing ${JSON.stringify(s)}`);
        }
      }
    }
    // Blocks from all over a planet, so a hundred transit networks to plan as well.
  }, 60000);
  it('furnishes a square from end to end', () => {
    const L = new CityLayout(ground, 'brass');
    for (const o of some(L, 'plaza', 12)) {
      const plan = streetPlan(o, L.look(o), 'brass').filter((f) => f.k !== 'inlay' && f.k !== 'string');
      let bare = 0, n = 0;
      for (let x = o.lot[0] + 4; x < o.lot[1] - 4; x += 4) for (let z = o.lot[2] + 4; z < o.lot[3] - 4; z += 4) { n++; if (!plan.some((f) => Math.abs(f.x - x) < f.hx + 7 && Math.abs(f.z - z) < f.hz + 7) && !o.vols.some((v) => Math.abs(v.x - x) < v.hx + 7 && Math.abs(v.z - z) < v.hz + 7)) bare++; }
      expect(bare / n).toBeLessThan(0.06);
    }
  });
});

import { describe, expect, it } from 'vitest';
import { Rng } from '../src/core/rng';
import { enlist, everyLine, isSoldier, report, uniform } from '../src/game/legionnaires';
import { Armada, BERTHS, Citadel, YARD, berths, type Vast } from '../src/render/citadel';
import { along, stands } from '../src/render/legion';
import type { Signs } from '../src/render/stationkit';

const signs = { cell: (s: string) => ({ aspect: s.length * 0.5, uv: [0, 0, 1, 1] }), art: () => ({ uv: [0, 0, 1, 1] }) } as unknown as Signs;
const built = <T extends Vast & { build(): Generator<void, void> }>(r: T): T => { for (const _ of r.build()); return r; };
const city = built(new Citadel(signs, 7)), yard = built(new Armada(signs, 8));

/** The same rules as the ship's own: highest thing under the feet that a step will reach, and nothing in the way at shin or chest. */
const ground = (r: Vast, x: number, y: number, z: number) => {
  let h = -Infinity;
  for (const f of r.floors) if (y > f.y - 3 && y < f.y + f.h + 2 && x >= f.x0 && x <= f.x1 && z >= f.z0 && z <= f.z1 && f.y > h) h = f.y;
  if (h > -Infinity) for (const b of r.blocks) if (b.y1 > h && b.y1 <= y + 0.42 && x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1) h = b.y1;
  return h;
};
const wall = (r: Vast, x: number, y: number, z: number, R = 0.3) => r.blocks.find((b) => x > b.x0 - R && x < b.x1 + R && z > b.z0 - R && z < b.z1 + R && b.y1 > y + 0.42 && b.y0 < y + 1.75);

/** Every place that can be walked to from a point, on a two-metre grid with a finer step up stairs. */
function flood(r: Vast, x0: number, y0: number, z0: number) {
  const S = 0.75, seen = new Map<string, number>(), key = (i: number, j: number, y: number) => `${i},${j},${Math.round(y / 2)}`, list: [number, number, number][] = [[0, 0, y0]];
  seen.set(key(0, 0, y0), y0);
  for (let n = 0; n < list.length; n++) {
    const [i, j, y] = list[n]!;
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const x = x0 + (i + a) * S, z = z0 + (j + b) * S, h = ground(r, x, y, z);
      if (h === -Infinity || h < y - 1 || wall(r, x, h, z)) continue;
      const k = key(i + a, j + b, h);
      if (!seen.has(k)) { seen.set(k, h); list.push([i + a, j + b, h]); }
    }
  }
  const pts = list.map(([i, j, y]) => [x0 + i * S, y, z0 + j * S] as const);
  return (x: number, y: number, z: number, near = 1.6) => pts.some((p) => Math.abs(p[0] - x) < near && Math.abs(p[2] - z) < near && Math.abs(p[1] - y) < 0.7);
}
const lift = (r: Vast, n: string) => r.lifts.find((l) => l.name === n)!.p;
const small = (r: Vast) => { r.blocks.sort((a, b) => b.x1 - b.x0 - (a.x1 - a.x0)); return r; };

describe('the citadel', () => {
  small(city);
  const can = flood(city, ...lift(city, 'Citadel')), up = flood(city, ...lift(city, 'Throne'));
  it('can be walked from the lifts to every shop, street and the top of the steps', () => {
    for (const c of city.calls) expect(can(...c.p) || up(...c.p), c.p.join()).toBe(true);
    for (const p of city.posts) expect(can(p.fx, 0, p.fz), p.role).toBe(true);
    for (const [x, y, z] of [[0, 0, 0], [111, 0, 0], [-111, 0, 180], [195, 0, 200], [-195, 0, -200], [0, 12, -250]] as const) expect(can(x, y, z), `${x} ${y} ${z}`).toBe(true);
    for (const s of [-1, 1]) for (const z of [-191, -100, 0, 100, 191]) expect(can(s * 59, 0, z - 4), `room ${s} ${z}`).toBe(true);
  });
  it('has a throne to reach from its own lift, and a table to stand at', () => { expect(up(...city.seat)).toBe(true); expect(up(...city.map)).toBe(true); expect(wall(city, ...city.map)).toBeUndefined(); });
  it('keeps people on the balcony', () => { expect(up(0, 0, -100)).toBe(false); expect(up(0, 46, -250, 1)).toBe(false); });
});
describe('the armada', () => {
  small(yard);
  const can = flood(yard, ...lift(yard, 'Armada'));
  it('lets you walk round every ship', () => { for (const p of berths()) { const b = BERTHS.find((q) => q.model === p.model)!; for (const [dx, dz] of [[p.dx * (b.nose + 2), 0], [-p.dx * (b.tail + 2), 0], [0, b.half + 1.5], [0, -b.half - 1.5]] as const) expect(can(p.x + dx, 0, p.z + dz, 2.4), `${p.model} ${dx} ${dz}`).toBe(true); } });
  it('parks nothing on top of anything else', () => {
    const box = berths().map((p) => { const b = BERTHS.find((q) => q.model === p.model)!, a = p.x + p.dx * b.nose, c = p.x - p.dx * b.tail; return { x0: Math.min(a, c), x1: Math.max(a, c), z0: p.z - b.half, z1: p.z + b.half }; });
    expect(box.length).toBe(12);
    box.forEach((a, i) => { expect(Math.min(Math.abs(a.x0), Math.abs(a.x1))).toBeGreaterThan(YARD.lane); expect(Math.max(Math.abs(a.x0), Math.abs(a.x1))).toBeLessThan(148); expect(a.z1).toBeLessThan(YARD.z1 - 40); for (const b of box.slice(i + 1)) expect(a.x0 < b.x1 && b.x0 < a.x1 && a.z0 < b.z1 && b.z0 < a.z1).toBe(false); });
  });
  it('serves', () => { for (const p of yard.posts) expect(can(p.fx, 0, p.fz), p.role).toBe(true); for (const c of yard.calls) expect(can(...c.p)).toBe(true); });
});
describe('the legions', () => {
  it('stand on something and not in it', () => {
    for (const r of [city, yard]) for (const s of stands(r.muster)) {
      if (wall(r, s.x, s.y, s.z, 0.05) && !(r === yard && s.y > 1)) throw new Error(`in a wall: ${JSON.stringify(s)} ${JSON.stringify(wall(r, s.x, s.y, s.z, 0.05))}`);
      if (s.y < 59 && !(r === yard && s.y > 1)) expect(Math.abs(ground(r, s.x, s.y, s.z) - s.y), JSON.stringify(s)).toBeLessThan(0.25);
    }
    expect(stands(city.muster).length).toBeGreaterThan(3500);
  });
  it('march round without going through anything', () => {
    for (const r of [city, yard]) { const o = { x: 0, z: 0, ry: 0 }, q = r.muster.round!, L = 2 * (q.x1 - q.x0 + q.z1 - q.z0); for (let a = 0; a < L; a += 2) for (const off of [-1.9, 1.9]) { along(q, a, off, o); expect(wall(r, o.x, 0, o.z, 0.1), `${o.x} ${o.z}`).toBeUndefined(); for (const c of r.muster.cohorts) expect(Math.abs(o.x - c.x) < c.ranks * 0.85 && Math.abs(o.z - c.z) < c.files * 0.72, `cohort ${o.x} ${o.z}`).toBe(false); } }
  });
  it('and everybody else has room as well', () => { for (const r of [city, yard]) for (const w of r.walks) for (const t of [0, 0.5, 1]) { const x = w.x + w.dx * w.len * t, z = w.z + w.dz * w.len * t, y = w.y ?? 0; if (wall(r, x, y, z, 0.1)) throw new Error(`walk ${JSON.stringify(w)} ${JSON.stringify(wall(r, x, y, z, 0.1))}`); } });
  it('have names, ranks and something to say, and always the same ones', () => {
    const rng = new Rng(3), seen = new Set<string>();
    for (let i = 0; i < 300; i++) { const id = enlist(i % 2 ? 'armada' : 'citadel', rng); expect(isSoldier(id)).toBe(true); expect(uniform(id).scale).toBeGreaterThanOrEqual(1); const a = report(id, 'citadel', 0); expect(report(id, 'citadel', 0)).toEqual(a); expect(report(id, 'citadel', 1).line).not.toBe(a.line); seen.add(a.line); }
    expect(seen.size).toBeGreaterThan(25);
    for (const l of everyLine()) { expect(l).not.toMatch(/[!–—]/); expect(l.length).toBeLessThan(170); }
  });
});

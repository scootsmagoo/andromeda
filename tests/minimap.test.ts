import { describe, expect, it } from 'vitest';
import { FACTIONS, capitalStars } from '../src/universe/civ';
import { AVENUE, CityLayout, DISTRICT } from '../src/universe/citylayout';
import { Streets, along, districtName, faceOf, gridAt, placeName, railed, streetName, wardName } from '../src/universe/citymap';
import { faceDir } from '../src/universe/cubesphere';
import { starsNear } from '../src/universe/galaxy';
import { generateSystem } from '../src/universe/system';
import { Terrain } from '../src/universe/terrain';
import type { Vec3 } from '../src/core/math';

const towns = FACTIONS.slice(0, 3).map((f) => { const p = starsNear(f.seat, 90).flatMap((s) => generateSystem(s).planets).find((q) => q.cities.length)!; return new CityLayout(new Terrain(p), f.style); });
const world = new CityLayout(new Terrain(generateSystem(capitalStars()[1]!.star).planets.find((p) => p.type === 'city')!), 'clean');
const middle = (L: CityLayout) => { const c = L.terrain.cities[0] ?? { x: 0.6, y: 0.1, z: 0.79 }; const at = { x: 0, y: 0 }, face = faceOf(L.N, c.x, c.y, c.z, at); return { face, cx: Math.floor(at.x), cy: Math.floor(at.y) }; };

describe('the grid', () => {
  it('finds the spot a direction came from, on every face', () => {
    const at = { x: 0, y: 0 }, N = world.N;
    for (let f = 0; f < 6; f++) for (const [x, y] of [[1.5, 2.25], [N * 0.4, N * 0.7], [N - 3.1, 8]] as const) {
      const d = faceDir(f, (x * 2) / N - 1, (y * 2) / N - 1, [0, 0, 0]);
      expect(gridAt(N, f, ...d, at)).toBe(true);
      expect(at.x).toBeCloseTo(x, 4); expect(at.y).toBeCloseTo(y, 4);
      expect(faceOf(N, ...d, at)).toBe(f);
    }
  });
  it('agrees with the blocks that are built', () => {
    for (const L of [...towns, world]) {
      const m = middle(L);
      for (let i = -9; i < 9; i++) for (let j = -9; j < 9; j++) {
        const a = L.brief(m.face, m.cx + i, m.cy + j), b = L.block(m.face, m.cx + i, m.cy + j);
        expect(a?.kind).toBe(b?.kind); expect(!!a?.lawn).toBe(!!b?.lawn);
      }
    }
  });
});

describe('names', () => {
  it('are the same every time, and never wear an em dash', () => {
    for (const L of [...towns, world]) {
      const m = middle(L), twin = new CityLayout(L.terrain, L.style);
      for (let i = -40; i <= 40; i++) for (const axis of [0, 1] as const) {
        const line = (axis ? m.cy : m.cx) + i, at = axis ? m.cx : m.cy, n = streetName(L, m.face, axis, line, at);
        expect(n).toBe(streetName(twin, m.face, axis, line, at));
        expect(n).toMatch(/^[A-Z][^\u2013\u2014]{3,34}$/);
      }
      for (const k of ['park', 'plaza', 'landmark'] as const) expect(placeName(L, k, 99)).toMatch(/^[A-Z][^\u2014]+$/);
      expect(placeName(L, 'built', 99)).toBeNull();
      expect(wardName(L.brief(m.face, m.cx, m.cy)?.ward as never)).toBeTruthy();
    }
  });
  it('are not used twice for streets of one neighbourhood', () => {
    for (const L of towns) {
      const m = middle(L), seen = new Set<string>();
      for (let i = -12; i < 12; i++) { seen.add(streetName(L, m.face, 0, m.cx + i, m.cy)); seen.add(streetName(L, m.face, 1, m.cy + i, m.cx)); }
      expect(seen.size).toBe(48);
    }
  });
  it('differ from one district of a city world to the next', () => {
    const m = middle(world), a = districtName(world, m.face, m.cx, m.cy);
    expect(a).toBeTruthy();
    expect(new Set([0, 1, 2, 3].map((i) => districtName(world, m.face, m.cx + i * DISTRICT, m.cy))).size).toBe(4);
  });
});

describe('the way there', () => {
  /** Every step runs along a street that exists. */
  const walk = (S: Streets, face: number, r: number[]) => {
    let far = 0;
    for (let i = 2; i < r.length; i += 2) {
      const x0 = r[i - 2]!, y0 = r[i - 1]!, x1 = r[i]!, y1 = r[i + 1]!, axis = Math.abs(x1 - x0) > 1e-6 ? 1 : 0;
      if (axis) expect(Math.abs(y1 - y0)).toBeLessThan(1e-6);
      const line = axis ? y0 : x0, a = Math.min(axis ? x0 : y0, axis ? x1 : y1), b = Math.max(axis ? x0 : y0, axis ? x1 : y1);
      expect(Math.abs(line - Math.round(line))).toBeLessThan(1e-6);
      for (let at = Math.floor(a + 1e-6); at < b - 1e-6; at++) expect(S.road(face, axis, Math.round(line), at)).toBe(true);
      far += b - a;
    }
    return far;
  };
  it('keeps to the streets and does not dawdle', () => {
    for (const L of [...towns, world]) {
      const S = new Streets(L), m = middle(L);
      for (const [dx, dy] of [[4, 3], [-5, 2], [0, 6], [3, -4]] as const) {
        const a = S.snap(m.face, m.cx + 0.4, m.cy + 0.1), b = S.snap(m.face, m.cx + dx + 0.5, m.cy + dy + 0.9), r = S.route(m.face, m.cx + 0.4, m.cy + 0.1, m.cx + dx + 0.5, m.cy + dy + 0.9)!;
        expect(r).toBeTruthy();
        expect([r[0], r[1]]).toEqual([a!.x, a!.y]);
        expect(r.slice(-2)).toEqual([b!.x, b!.y]);
        expect(walk(S, m.face, r)).toBeLessThan(Math.abs(dx) + Math.abs(dy) + 4.5);
        // Straight on where it can: an L on a full grid has no more than a few corners.
        expect(r.length / 2).toBeLessThan(14);
      }
    }
  });
  it('still answers across a whole city world', () => {
    const S = new Streets(world), m = middle(world), r = S.route(m.face, 20.4, 30.1, world.N - 40.5, world.N - 20.2)!, t = performance.now();
    expect(r.length).toBeGreaterThanOrEqual(4);
    expect(performance.now() - t).toBeLessThan(200);
  });
  it('knows how far along it one is', () => {
    const r = [0, 0, 5, 0, 5, 4], out: Vec3 = [0, 0, 0];
    expect(along(r, 2, 0.1, out)).toBe(0); expect(out[0]).toBeCloseTo(2); expect(out[2]).toBeCloseTo(0.1);
    expect(along(r, 5.2, 3, out)).toBe(1); expect(out[1]).toBeCloseTo(3);
  });
  it('puts trains on avenues only', () => {
    const m = middle(world);
    for (let i = 0; i < 70; i++) if (railed(world, m.face, 0, m.cx + i)) expect((m.cx + i) % AVENUE).toBe(0);
  });
});

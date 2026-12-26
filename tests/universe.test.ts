import { describe, expect, it } from 'vitest';
import { dirToFace, faceDir } from '../src/universe/cubesphere';
import { CORE_STAR, GALAXY_RADIUS, SECTOR, decodeAddress, encodeAddress, getStar, sectorCount, starDensity, starsNear } from '../src/universe/galaxy';
import { generateSystem } from '../src/universe/system';
import { Terrain } from '../src/universe/terrain';
import { GRID, buildChunk, buildScatter, chunkIndex } from '../src/workers/build';

const near = starsNear([-20_500, 0, 25_800], 45);

describe('galaxy', () => {
  it('gives the same stars every time', () => {
    expect(starsNear([-20_500, 0, 25_800], 45)).toEqual(near);
    expect(near.length).toBeGreaterThan(50);
  });
  it('round-trips addresses', () => {
    for (const s of [...near.slice(0, 40), CORE_STAR]) expect(decodeAddress(encodeAddress(s))).toEqual(s);
    expect(decodeAddress('nonsense')).toBeNull();
    expect(decodeAddress('000-000-000-0')).toBeNull();
  });
  it('is dense in the core and empty outside the disc', () => {
    expect(sectorCount(1, 0, 1)).toBeGreaterThan(20);
    expect(starDensity(GALAXY_RADIUS * 1.2, 0, 0)).toBe(0);
    expect(getStar(9000, 0, 0, 0)).toBeNull();
  });
  it('keeps stars inside their sector', () => {
    for (const s of near) expect(Math.floor(s.pos[0] / SECTOR)).toBe(s.sx);
  });
});

describe('systems', () => {
  it('are deterministic and sane', () => {
    for (const s of near) {
      const a = generateSystem(s);
      expect(generateSystem(s)).toEqual(a);
      expect(a.planets.length).toBeGreaterThan(0);
      for (const p of a.planets) {
        const r = Math.hypot(...p.pos);
        expect(r).toBeGreaterThan(a.starRadius * 2);
        expect(p.radius).toBeGreaterThan(5e4);
        for (const o of a.planets) {
          if (o === p) continue;
          const gap = Math.hypot(o.pos[0] - p.pos[0], o.pos[1] - p.pos[1], o.pos[2] - p.pos[2]);
          expect(gap).toBeGreaterThan((o.radius + p.radius) * 1.15);
        }
      }
    }
  }, 30_000);
});

describe('terrain', () => {
  const worlds = near.flatMap((s) => generateSystem(s).planets).filter((p) => p.type !== 'gas' && p.type !== 'icegiant');
  it('is finite, bounded and continuous on every kind of world', () => {
    const kinds = new Set<string>();
    for (const p of worlds) {
      if (kinds.has(p.type)) continue;
      kinds.add(p.type);
      const t = new Terrain(p);
      let prev = NaN;
      for (let i = 0; i < 4000; i++) {
        const a = (i * 2) / p.radius;
        const h = t.height(Math.cos(a) * 0.8, 0.6, Math.sin(a) * 0.8);
        expect(Number.isFinite(h)).toBe(true);
        expect(Math.abs(h)).toBeLessThan(14_000);
        if (i) expect(Math.abs(h - prev)).toBeLessThan(25);
        prev = h;
      }
    }
    expect(kinds.size).toBeGreaterThanOrEqual(7);
  });
  it('maps cube faces both ways', () => {
    for (let f = 0; f < 6; f++) {
      const d = faceDir(f, 0.31, -0.72, [0, 0, 0]);
      const r = dirToFace(...d);
      expect(r.face).toBe(f);
      expect(r.u).toBeCloseTo(0.31);
      expect(r.v).toBeCloseTo(-0.72);
    }
  });
  it('matches at chunk borders, faces outward, and agrees with physics', () => {
    const p = worlds.find((w) => w.type === 'terran')!;
    const t = new Terrain(p);
    const a = buildChunk(t, { kind: 'chunk', planet: p.id, face: 4, level: 12, x: 2000, y: 2100 });
    const b = buildChunk(t, { kind: 'chunk', planet: p.id, face: 4, level: 12, x: 2001, y: 2100 });
    const V = GRID + 1;
    for (let j = 0; j < V; j++)
      for (let k = 0; k < 3; k++) {
        const pa = a.position[(j * V + GRID) * 3 + k]! + a.center[k]!;
        const pb = b.position[j * V * 3 + k]! + b.center[k]!;
        expect(Math.abs(pa - pb)).toBeLessThan(0.02);
      }
    const o = 700;
    const w = [0, 1, 2].map((k) => a.position[o * 3 + k]! + a.center[k]!);
    const r = Math.hypot(...w);
    const up = [0, 1, 2].reduce((s, k) => s + (a.normal[o * 4 + k]! / 32767) * (w[k]! / r), 0);
    expect(up).toBeGreaterThan(0.2);
    expect(Math.abs(t.height(w[0]! / r, w[1]! / r, w[2]! / r) - (r - p.radius))).toBeLessThan(6);
    expect(Math.max(...chunkIndex())).toBe(V * V + V * 4 - 1);
    const s = buildScatter(t, { kind: 'scatter', planet: p.id, face: 4, level: 12, x: 2000, y: 2100 });
    for (const set of s.sets) expect(set.matrices.length / 16).toBe(set.tints.length / 3);
  });
});

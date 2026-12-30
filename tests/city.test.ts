import { describe, expect, it } from 'vitest';
import type { Vec3 } from '../src/core/math';
import { Rng } from '../src/core/rng';
import { CityLayout, type Pad } from '../src/universe/citylayout';
import { FACTIONS, capitalStars } from '../src/universe/civ';
import { starsNear } from '../src/universe/galaxy';
import { generateSystem } from '../src/universe/system';
import { Terrain } from '../src/universe/terrain';

const capital = generateSystem(capitalStars()[1]!.star).planets.find((p) => p.type === 'city')!;
const metropolis = new CityLayout(new Terrain(capital), 'clean');
const towns = FACTIONS.flatMap((f) => starsNear(f.seat, 90).flatMap((s) => generateSystem(s).planets).filter((p) => p.cities.length).slice(0, 5).map((p) => new CityLayout(new Terrain(p), f.style)));

const unit = (x: number, y: number, z: number): Vec3 => { const l = Math.hypot(x, y, z); return [x / l, y / l, z / l]; };
/** A direction moved by metres along two tangents. */
const move = (d: Vec3, R: number, a: number, b: number): Vec3 => {
  const e = unit(d[2], 0, -d[0]), n = unit(d[1] * e[2] - d[2] * e[1], d[2] * e[0] - d[0] * e[2], d[0] * e[1] - d[1] * e[0]);
  return unit(d[0] + (e[0] * a + n[0] * b) / R, d[1] + (e[1] * a + n[1] * b) / R, d[2] + (e[2] * a + n[2] * b) / R);
};
const rng = new Rng(11);
const anywhere = () => unit(rng.range(-1, 1), rng.range(-1, 1), rng.range(-1, 1) || 1);
const middle = (L: CityLayout): Vec3 => { const c = L.terrain.cities[0]!; return [c.x, c.y, c.z]; };

function clear(L: CityLayout, p: Pad) {
  expect(p.dir[0] * p.heading[0] + p.dir[1] * p.heading[1] + p.dir[2] * p.heading[2]).toBeCloseTo(0, 5);
  for (let i = 0; i < 60; i++) {
    const a = i * 2.4, r = 17 * Math.sqrt(i / 59), d = move(p.dir, L.R, Math.cos(a) * r, Math.sin(a) * r);
    // Nothing above the deck, and the deck is above the ground.
    expect(Math.abs(L.roof(...d) - p.h)).toBeLessThan(0.05);
    expect(L.terrain.height(...d)).toBeLessThan(p.h + 0.05);
    expect(L.collide({ x: d[0] * (L.R + p.h), y: d[1] * (L.R + p.h), z: d[2] * (L.R + p.h) }, 0.4, p.h)).toBe(false);
  }
}

describe('cities', () => {
  it('found towns to test', () => expect(towns.length).toBeGreaterThan(8));

  it('are the same every time, whatever was asked before', () => {
    const again = new CityLayout(new Terrain(capital), 'clean'), at = Array.from({ length: 200 }, anywhere);
    const first = at.map((d) => metropolis.roof(...d));
    expect(at.slice().reverse().map((d) => again.roof(...d)).reverse()).toEqual(first);
    expect(again.pad(...at[0]!, 3000)).toEqual(metropolis.pad(...at[0]!, 3000));
  });

  it('answer no on worlds without any', () => {
    const none = new CityLayout(null, 'clean');
    expect(none.roof(0, 1, 0)).toBe(-Infinity);
    expect(none.pad(0, 1, 0, 1e6)).toBeNull();
    expect(none.walks(0, 1, 0, 1000, 5)).toEqual([]);
    expect(none.collide({ x: 0, y: 1, z: 0 }, 1, 0)).toBe(false);
  });

  it('build in every style, block after block', () => {
    for (const style of ['clean', 'brass', 'patched', 'crystal', 'organic'] as const) {
      const L = new CityLayout(metropolis.terrain, style);
      for (let i = 0; i < 6000; i++) {
        const o = L.block(i % 6, Math.floor(((i * 0.618) % 1) * L.N), Math.floor(((i * 0.7548) % 1) * L.N))!;
        for (const v of o.vols) if (!(v.t > v.b && v.hx > 0 && v.hz > 0 && Number.isFinite(v.x + v.z + v.t) && v.t < 4000)) throw new Error(`${style} ${JSON.stringify(v)}`);
      }
    }
  }, 30000);

  it('shrug off a broken position', () => {
    expect(metropolis.roof(NaN, 0, 1)).toBe(-Infinity);
    expect(metropolis.collide({ x: NaN, y: NaN, z: NaN }, 1, 0)).toBe(false);
  });

  it('have a clear pad within 3 km of anywhere on a city world', () => {
    for (let i = 0; i < 60; i++) {
      const p = metropolis.pad(...anywhere(), 3000);
      expect(p).not.toBeNull();
      clear(metropolis, p!);
    }
  });

  it('have several clear pads in every town', () => {
    for (const L of towns) for (const c of L.terrain.cities) {
      const found = new Map<string, Pad>();
      for (let i = 0; i < 150; i++) {
        const r = c.radius * Math.sqrt(i / 150), p = L.pad(...move([c.x, c.y, c.z], L.R, Math.cos(i * 2.4) * r, Math.sin(i * 2.4) * r), c.radius * 2);
        if (p) found.set(p.dir.join(), p);
      }
      expect(found.size).toBeGreaterThanOrEqual(3);
      for (const p of found.values()) clear(L, p);
    }
  });

  it('push a body out sideways and leave one on the roof alone', () => {
    for (const L of [metropolis, ...towns.slice(0, 6)]) {
      const c = L.world ? anywhere() : middle(L);
      let walls = 0;
      for (let i = 0; i < 600; i++) {
        const d = move(c, L.R, rng.range(-500, 500), rng.range(-500, 500)), g = L.terrain.height(...d), top = L.roof(...d);
        if (top < g + 4) continue;
        const at = (h: number) => ({ x: d[0] * (L.R + h), y: d[1] * (L.R + h), z: d[2] * (L.R + h) });
        const p = at(g + 0.05), r0 = Math.hypot(p.x, p.y, p.z);
        if (L.collide(p, 0.4, g + 0.05)) walls++;
        expect(Math.hypot(p.x, p.y, p.z)).toBeCloseTo(r0, 3);
        // Sloping flanks are not floors: something may well lean out over them.
        if ([[0.4, 0], [-0.4, 0], [0, 0.4], [0, -0.4]].some(([a, b]) => Math.abs(L.roof(...move(d, L.R, a!, b!)) - top) > 0.01)) continue;
        const q = at(top);
        L.collide(q, 0.05, top);
        const o = at(top);
        expect(Math.hypot(q.x - o.x, q.y - o.y, q.z - o.z)).toBeLessThan(0.3);
      }
      expect(walls).toBeGreaterThan(20);
    }
  });

  it('keep a walker who runs at every wall outside', () => {
    let bumps = 0;
    for (const L of [metropolis, ...towns.slice(0, 6)]) {
      const c = L.world ? anywhere() : middle(L);
      for (const w of L.walks(...c, 400, 25)) {
        let d = w.dir, a = rng.range(0, 6.28), on = L.terrain.height(...d);
        for (let i = 0; i < 500; i++) {
          if (i % 100 === 0) a = rng.range(0, 6.28);
          d = move(d, L.R, Math.cos(a) * 0.12, Math.sin(a) * 0.12);
          // Lawns, kerbs and steps are walked up onto, as the game does.
          const ground = L.terrain.height(...d), top = L.roof(...d);
          on = top > ground && top < on + 0.7 ? top : ground;
          const h = on + 0.02, r = L.R + h, p = { x: d[0] * r, y: d[1] * r, z: d[2] * r }, was = { ...p };
          if (L.collide(p, 0.35, h)) bumps++;
          // Never thrown about, never through.
          expect(Math.hypot(p.x - was.x, p.y - was.y, p.z - was.z)).toBeLessThan(0.8);
          d = unit(p.x, p.y, p.z);
          expect(L.collide({ ...p }, 0.05, h)).toBe(false);
        }
      }
    }
    expect(bumps).toBeGreaterThan(2000);
  });

  it('give people somewhere to walk that is not inside a building', () => {
    for (const L of [metropolis, ...towns.slice(0, 6)]) {
      const c = L.world ? anywhere() : middle(L), walks = L.walks(...c, 500, 40);
      expect(walks.length).toBeGreaterThan(10);
      for (const w of walks) for (const t of [0, 0.5, 1]) {
        const s = (w.length * t) / L.R, d = unit(w.dir[0] + w.along[0] * s, w.dir[1] + w.along[1] * s, w.dir[2] + w.along[2] * s);
        const h = Math.max(L.terrain.height(...d), t ? -Infinity : w.h), p = { x: d[0] * L.R, y: d[1] * L.R, z: d[2] * L.R };
        if (!t) expect(Math.abs(L.terrain.height(...d) - w.h)).toBeLessThan(1);
        expect(L.collide(p, 0.3, h + 0.1)).toBe(false);
      }
    }
  });

  it('stand inside their plots, whatever the style, and stay affordable', () => {
    for (const style of ['clean', 'brass', 'patched', 'crystal', 'organic'] as const) {
      const L = new CityLayout(metropolis.terrain, style), n = 4000;
      let vols = 0;
      for (let i = 0; i < n; i++) {
        const o = L.block(i % 6, Math.floor(((i * 0.618) % 1) * L.N), Math.floor(((i * 0.7548) % 1) * L.N))!, [x0, x1, z0, z1] = o.lot;
        if (!o.zone?.enclave) vols += o.vols.length;
        for (const v of o.vols) {
          // Hexagons reach further across than along. The peoples' eaves may hang over the pavement, above everybody's heads.
          const k = Math.max(1, v.taper), hx = v.hx * k, hz = v.hz * k * (v.n === 6 ? 1.1547 : 1);
          if (Math.max(x0 - v.x + hx, v.x + hx - x1, z0 - v.z + hz, v.z + hz - z1) > (o.zone?.enclave ? (v.b < 2.4 ? 0.3 : 2) : v.b < 6 ? 0.3 : 1.5)) throw new Error(`${style} ${o.kind} ${o.ward} ${JSON.stringify(v)}`);
        }
      }
      expect(vols / n).toBeLessThan(55);
    }
  });

  it('raise one landmark over every town, higher than its towers, clear of the ports', () => {
    for (const L of towns) for (const c of L.terrain.cities) {
      const p = L.plan(c), o = L.block(p.face, p.cx, p.cy)!, top = Math.max(...o.vols.map((v) => v.t));
      expect(o.kind).toBe('landmark');
      expect(o.vols.length).toBeLessThan(200);
      expect(top).toBeGreaterThan(p.peak);
      expect(L.block(p.face, p.cx, p.cy + 1)!.kind).toBe('plaza');
    }
  });

  it('are quick to ask', () => {
    const d = anywhere(), at = Array.from({ length: 4000 }, () => move(d, metropolis.R, rng.range(-150, 150), rng.range(-150, 150)));
    for (const q of at) metropolis.roof(...q);
    const t = performance.now(), p = { x: 0, y: 0, z: 0 };
    for (const q of at) {
      const top = metropolis.roof(...q);
      p.x = q[0] * metropolis.R; p.y = q[1] * metropolis.R; p.z = q[2] * metropolis.R;
      metropolis.collide(p, 0.4, top > 0 ? 0 : 1);
    }
    const each = ((performance.now() - t) * 1000) / at.length;
    console.log(`roof and collide: ${each.toFixed(1)} us`);
    expect(each).toBeLessThan(60);
  });
});

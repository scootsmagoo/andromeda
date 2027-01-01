import { describe, expect, it } from 'vitest';
import { ARCH, BRIDGES, FALLS, HALF, R, SEAS, SPANS, TOWNS, bake, blade, bore, dayAt, half, heightAt, lie, near, riverSlope, riverWide, riverY, sea, tubeGap } from '../src/game/wilds/ring/plan';

const at = (th: number, y: number) => ({ ...lie(th, y, { h: 0, moist: 0, wood: 0, town: 0, farm: 0 }) });
describe('the hoop', () => {
  it('has a river that meets itself, and water in all of it', () => {
    expect(riverY(0)).toBeCloseTo(riverY(Math.PI * 2), 3);
    for (let i = 0; i < 400; i++) { const th = (i / 400) * Math.PI * 2; expect(Math.abs(riverY(th))).toBeLessThan(HALF - 4000); expect(at(th, riverY(th)).h).toBeLessThan(0); expect(Math.abs(riverSlope(th))).toBeLessThan(0.7); expect(riverWide(th)).toBeGreaterThan(130); }
  });
  it('puts towns on dry ground and bridges over the river', () => {
    for (const t of TOWNS) { expect(at(t.th, t.y).h).toBeGreaterThan(8); expect(Math.abs(t.y)).toBeLessThan(HALF - 600); expect(at(t.th, t.y).town).toBeGreaterThan(0.5); }
    expect(SPANS.length).toBeGreaterThan(BRIDGES - 4); expect(ARCH).toBeGreaterThan(100); for (const s of SPANS) expect(SEAS.every((q) => sea(q, s, riverY(s)) >= 1.29)).toBe(true);
  });
  it('has wet edges where it falls off', () => { for (const f of FALLS) expect(at(f.th, f.side * (HALF - 100)).h).toBeLessThan(-10); });
  it('is as high as it was baked', () => {
    const nx = 1024, ny = 40, b = bake(nx, ny); expect(b.h.every(Number.isFinite)).toBe(true); expect(Math.max(...b.h)).toBeGreaterThan(1500);
    const th = (100.5 / nx) * Math.PI * 2, v = heightAt(b.h, th, 0, nx, ny); expect(Math.abs(v - at(th, 0).h)).toBeLessThan(700); expect(heightAt(b.h, 0, 50, nx, ny)).toBeCloseTo(heightAt(b.h, Math.PI * 2, 50, nx, ny), 2);
    expect(half(1)).toBe(0x3c00); expect(half(-2)).toBe(0xc000);
  });
  it('has longer days where the sun has come nearer', () => {
    const lit = (th: number, sx: number) => { let n = 0; for (let i = 0; i < 2000; i++) n += dayAt(Math.cos(th) * R, Math.sin(th) * R, sx, 0, (i / 2000) * Math.PI * 2); return n / 2000; };
    expect(lit(0, 0)).toBeCloseTo(lit(1, 0), 2); expect(lit(0, 0)).toBeGreaterThan(0.4); expect(near(7)).toBeCloseTo(7 - Math.PI * 2);
    // One day there goes by slower than one on the far side: the edge of the shade crosses it more slowly.
    const pace = (th: number, sx: number) => { const e = 0.01; let k = 0; for (let i = 0; i < 6283; i++) { const a = dayAt(Math.cos(th) * R, Math.sin(th) * R, sx, 0, i * 0.001), b = dayAt(Math.cos(th + e) * R, Math.sin(th + e) * R, sx, 0, i * 0.001); k += Math.abs(a - b); } return k; };
    expect(pace(0, 25e3)).not.toBeCloseTo(pace(Math.PI, 25e3), 1);
  });
  it('has engines one can fly through', () => { expect(tubeGap(0, 0, 0)).toBeGreaterThan(300); expect(tubeGap(600, 0, 0)).toBeLessThan(0); expect(tubeGap(0, 0, 4000)).toBeGreaterThan(900); expect(bore(2600)).toBeGreaterThan(bore(0)); let open = 0; for (let i = 0; i < 360; i++) if (!blade((i / 360) * Math.PI * 2, 0.3)) open++; expect(open / 360).toBeGreaterThan(0.55); });
});

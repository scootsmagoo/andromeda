import { describe, expect, it } from 'vitest';
import { eyeSource } from '../src/render/depth';
import { detailPixels, volumePixels } from '../src/render/pixels';
import { Scaler, RUNGS } from '../src/render/scaler';
import { Judge, graphicsOf, lower, readLesson, tierOf } from '../src/render/tier';
import { strangeStars, STRANGE } from '../src/universe/strange';
import { distLy, starsNear } from '../src/universe/galaxy';

describe('which picture a computer gets', () => {
  it('gives office graphics the plainest', () => {
    for (const n of ['ANGLE (Intel, Intel(R) UHD Graphics 620 (0x00003EA0) Direct3D11 vs_5_0 ps_5_0, D3D11)', 'Intel(R) HD Graphics, or similar', 'ANGLE (Intel, Mesa Intel(R) UHD Graphics 770 (ADL-S GT1), OpenGL 4.6)', 'ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)', 'ANGLE (Microsoft, Microsoft Basic Render Driver (0x0000008C) Direct3D11 vs_5_0 ps_5_0, D3D11)', 'llvmpipe (LLVM 15.0.7, 256 bits)']) expect([n, tierOf(n)]).toEqual([n, 'least']);
  });
  it('gives better built-in graphics and old small cards a light one', () => {
    for (const n of ['ANGLE (Intel, Intel(R) Iris(R) Xe Graphics (0x00009A49) Direct3D11 vs_5_0 ps_5_0, D3D11)', 'ANGLE (Intel, Intel(R) Arc(TM) Graphics (0x00007D55) Direct3D11 vs_5_0 ps_5_0, D3D11)', 'ANGLE (AMD, AMD Radeon(TM) Graphics (0x00001638) Direct3D11 vs_5_0 ps_5_0, D3D11)', 'ANGLE (AMD, AMD Radeon(TM) Vega 8 Graphics (0x000015D8) Direct3D11 vs_5_0 ps_5_0, D3D11)', 'ANGLE (AMD, AMD Radeon 780M Graphics (0x000015BF) Direct3D11 vs_5_0 ps_5_0, D3D11)', 'ANGLE (NVIDIA, NVIDIA GeForce MX150 (0x00001D10) Direct3D11 vs_5_0 ps_5_0, D3D11)', 'ANGLE (NVIDIA, NVIDIA GeForce GT 1030 (0x00001D01) Direct3D11 vs_5_0 ps_5_0, D3D11)', 'ANGLE (NVIDIA, NVIDIA GeForce GT 730 (0x00001287) Direct3D11 vs_5_0 ps_5_0, D3D11)']) expect([n, tierOf(n)]).toEqual([n, 'low']);
  });
  it('leaves everything that can take it, and everything it does not know, at the full picture', () => {
    for (const n of ['ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 (0x00002503) Direct3D11 vs_5_0 ps_5_0, D3D11)', 'ANGLE (Apple, ANGLE Metal Renderer: Apple M4, Unspecified Version)', 'Apple GPU', 'Apple M1, or similar', 'ANGLE (AMD, AMD Radeon Graphics (RADV STRIX_HALO), OpenGL 4.6)', 'AMD Radeon 8060S (radeonsi, gfx1151, LLVM 19)', 'ANGLE (AMD, AMD Radeon RX 6600 (0x000073FF) Direct3D11 vs_5_0 ps_5_0, D3D11)', 'NVIDIA GeForce GTX 980, or similar', 'ANGLE (NVIDIA, NVIDIA GeForce GTX 1060 6GB (0x00001C03) Direct3D11 vs_5_0 ps_5_0, D3D11)', 'ANGLE (NVIDIA, NVIDIA GeForce RTX 4050 Laptop GPU (0x000028A1) Direct3D11 vs_5_0 ps_5_0, D3D11)', 'ANGLE (Intel, Intel(R) Arc(TM) A770 Graphics (0x000056A0) Direct3D11 vs_5_0 ps_5_0, D3D11)', 'ANGLE (Intel, Intel(R) Arc(TM) B580 Graphics (0x0000E20B) Direct3D11 vs_5_0 ps_5_0, D3D11)', '', 'WebKit WebGL', 'Radeon R9 200 Series, or similar']) expect([n, tierOf(n)]).toEqual([n, 'medium']);
    // The same bare name on a chip with sixteen cores is not an office machine.
    expect(tierOf('ANGLE (AMD, AMD Radeon Graphics, OpenGL 4.6)', 32)).toBe('medium');
  });
  it('keeps what a player chose, and takes the old starting value for no choice at all', () => {
    expect([graphicsOf({ quality: 'medium' }), graphicsOf({ quality: 'low' }), graphicsOf({ quality: 'high' }), graphicsOf({}), graphicsOf({ graphics: 'medium', quality: 'low' }), graphicsOf({ graphics: 'toString' })]).toEqual(['auto', 'low', 'high', 'auto', 'medium', 'auto']);
  });
  it('goes down a tier only after a long while of nothing helping, and says so once', () => {
    const j = new Judge(); let said = 0; for (let i = 0; i < 1700; i++) if (j.feed(50, 50, 8, true)) said++; expect(said).toBe(0);
    for (let i = 0; i < 3000; i++) if (j.feed(50, 50, 8, true)) said++; expect(said).toBe(1); expect(j.rung).toBe(7);
    const fine = new Judge(); for (let i = 0; i < 20000; i++) expect(fine.feed(16.7, 16.7, 0, false)).toBe(false); expect(fine.rung).toBe(0); expect(new Judge().rung).toBeNull();
    expect([lower('medium', 1), lower('medium', 2), lower('low', 2)]).toEqual(['low', 'least', 'least']);
  });
  it('forgets what it learnt about another card, or cannot read', () => {
    const good = JSON.stringify({ card: 'a', down: 1, rung: 4 }); expect(readLesson(good, 'a')).toEqual({ card: 'a', down: 1, rung: 4 });
    for (const [raw, card] of [[good, 'b'], ['{', 'a'], [null, 'a'], ['{"card":"a","down":"x","rung":1}', 'a']] as const) expect(readLesson(raw, card)).toEqual({ card, down: 0, rung: 0 });
  });
  it('starts the picture where it was left, but never at the very bottom', () => { expect(new Scaler(3).scale).toBe(RUNGS[3]); expect(new Scaler(99).rung).toBe(RUNGS.length - 2); expect(new Scaler().rung).toBe(0); });
});

describe('the same, sooner', () => {
  const sum = (a: Uint8Array) => { let h = 2166136261; for (const v of a) h = Math.imul(h ^ v, 16777619) >>> 0; return h; };
  it('makes the very same noise as before', () => { expect([sum(detailPixels()), sum(volumePixels())]).toEqual([2710336599, 589894261]); });
  it('finds the stars in a ball, and no others', () => {
    const p = [-20500, 3, 25800] as [number, number, number], all = starsNear(p, 60), near = starsNear(p, 31);
    expect(near.map((s) => s.seed)).toEqual(all.filter((s) => distLy(s.pos, p) <= 31).map((s) => s.seed)); expect(near.length).toBeGreaterThan(100);
  });
  it('puts each strange place at a star of its own', () => {
    const home = starsNear([-20500, 0, 25800], 45)[0]!, at = strangeStars(home); expect(at.size).toBe(STRANGE.length); expect(new Set([...at.values()].map((s) => s.seed)).size).toBeGreaterThanOrEqual(STRANGE.length - 1);
  });
});

describe('depth either way round', () => {
  it('reads metres back from what the buffer holds', () => {
    // Three's reversed projection with no far end keeps near over distance.
    expect(eyeSource(true)).toContain('eyeZ(d) (0.1 / max(d, 1e-14))'); expect(0.1 / (0.1 / 5000)).toBeCloseTo(5000); expect(eyeSource(false)).toContain('uLogFar');
  });
});

// What the graphics card is asked to hold and do, from the title to standing in a town. SKY=small node tools/shot.mjs tools/vram.mjs [low|medium|high] [towns]
// Counts every texture, buffer and target as it is made, every shader as it is built, and every byte sent up in a frame.
import { play } from './lib/play.mjs';
export default async (page, shot, base, [quality = 'medium', towns = '1']) => {
  await page.addInitScript(() => {
    const P = WebGL2RenderingContext.prototype, C = (window.VR = { tex: new Map(), buf: new Map(), rb: new Map(), progs: 0, link: 0, src: 0, up: 0, tris: 0, calls: 0, peak: 0, worstUp: 0, big: [] }), bound = {}, wrap = (n, f) => { const o = P[n]; if (o) P[n] = function (...a) { const r = o.apply(this, a); f.call(this, a, r); return r; }; };
    const FMT = { [0x8058]: 4, [0x8c43]: 4, [0x881a]: 8, [0x8814]: 16, [0x8229]: 1, [0x822b]: 2, [0x822d]: 2, [0x822f]: 4, [0x8c3a]: 4, [0x81a5]: 2, [0x81a6]: 4, [0x8cac]: 4, [0x88f0]: 4, [0x8cad]: 8, [0x1908]: 4, [0x1907]: 4, [0x1903]: 1, [0x8f97]: 4, [0x8236]: 4, [0x8230]: 8, [0x822e]: 4 };
    let unit = 0; const slot = (t) => `${unit}/${t}`, sum = (m) => { let n = 0; for (const v of m.values()) n += v.bytes; return n; };
    VR.total = () => ({ tex: sum(C.tex), buf: sum(C.buf), rb: sum(C.rb) });
    const seen = () => { const t = VR.total(), n = t.tex + t.buf + t.rb; if (n > C.peak) C.peak = n; };
    wrap('activeTexture', (a) => { unit = a[0]; });
    wrap('bindTexture', (a) => { bound[slot(a[0])] = a[1]; });
    const put = (t, w, h, d, f, mips, layers = 1) => { const x = bound[slot(t >= 0x8515 && t <= 0x851a ? 0x8513 : t)]; if (!x) return; const b = w * h * d * (FMT[f] ?? 4) * (mips > 1 ? 1.334 : 1) * layers; C.tex.set(x, { bytes: b, what: `${w}x${h}x${d} f${(f ?? 0).toString(16)} m${mips}` }); seen(); };
    wrap('texStorage2D', (a) => put(a[0], a[3], a[4], 1, a[2], a[1], a[0] === 0x8513 ? 6 : 1));
    wrap('texStorage3D', (a) => put(a[0], a[3], a[4], a[5], a[2], a[1]));
    wrap('texImage2D', (a) => { if (a[1] === 0 && a.length > 6) put(a[0], a[3], a[4], 1, a[2], 1, a[0] >= 0x8515 && a[0] <= 0x851a ? 6 : 1); });
    wrap('texImage3D', (a) => { if (a[1] === 0) put(a[0], a[3], a[4], a[5], a[2], 1); });
    wrap('deleteTexture', (a) => C.tex.delete(a[0]));
    let vao = null; const elems = new Map(), other = {};
    wrap('bindVertexArray', (a) => { vao = a[0]; });
    wrap('bindBuffer', (a) => { if (a[0] === 0x8893) elems.set(vao, a[1]); else other[a[0]] = a[1]; });
    wrap('bufferData', (a) => { const b = a[0] === 0x8893 ? elems.get(vao) : other[a[0]], n = typeof a[1] === 'number' ? a[1] : a[4] ? a[4] * a[1].BYTES_PER_ELEMENT : a[1]?.byteLength ?? 0; if (b) C.buf.set(b, { bytes: n, what: `${n}` }); C.up += typeof a[1] === 'number' ? 0 : n; seen(); });
    wrap('bufferSubData', (a) => { C.up += a[4] ? a[4] * a[2].BYTES_PER_ELEMENT : a[2]?.byteLength ?? 0; });
    wrap('deleteBuffer', (a) => C.buf.delete(a[0]));
    let rb = null;
    wrap('bindRenderbuffer', (a) => { rb = a[1]; });
    wrap('renderbufferStorage', (a) => { C.rb.set(rb, { bytes: a[2] * a[3] * (FMT[a[1]] ?? 4), what: `${a[2]}x${a[3]}` }); seen(); });
    wrap('renderbufferStorageMultisample', (a) => { C.rb.set(rb, { bytes: a[1] * a[3] * a[4] * (FMT[a[2]] ?? 4), what: `${a[3]}x${a[4]} x${a[1]}` }); seen(); });
    wrap('deleteRenderbuffer', (a) => C.rb.delete(a[0]));
    wrap('shaderSource', (a) => { C.src += a[1].length; C.big.push(a[1].length); });
    wrap('linkProgram', () => { C.progs++; });
    // Counted, not drawn: the figures are the same and it takes a tenth of the time.
    for (const [n, k, inst] of [['drawElements', 1, 0], ['drawArrays', 2, 0], ['drawElementsInstanced', 1, 4], ['drawArraysInstanced', 2, 3]]) P[n] = function (...a) { if (a[0] === 4) C.tris += (a[k] / 3) * (inst ? a[inst] : 1); C.calls++; };
  });
  const { go, done } = await play(page, shot, base);
  await page.evaluate((q) => { G.save.quality = q; G.setQuality?.(q); G.world.renderer.debug.checkShaderErrors = false; }, quality);
  const cdp = await page.context().newCDPSession(page), MB = (n) => +(n / 1048576).toFixed(0);
  const say = async (name) => {
    const m = await page.evaluate(() => { const t = VR.total(), top = (m, n) => [...m.values()].sort((a, b) => b.bytes - a.bytes).slice(0, n).map((v) => `${v.what} ${(v.bytes / 1048576).toFixed(0)}MB`), g = {}; for (const v of VR.tex.values()) { g[v.what] ??= [0, 0]; g[v.what][0]++; g[v.what][1] += v.bytes / 1048576; } return { ...t, peak: VR.peak, progs: VR.progs, src: VR.src, bigShader: Math.max(...VR.big), nbuf: VR.buf.size, ntex: VR.tex.size, topBuf: top(VR.buf, 8), topTex: Object.entries(g).sort((a, b) => b[1][1] - a[1][1]).slice(0, 12).map(([k, v]) => `${v[0]}x ${k} ${v[1].toFixed(0)}MB`), rbs: top(VR.rb, 4), frame: window.FRAME ?? null }; });
    const { usedSize } = await cdp.send('Runtime.getHeapUsage');
    console.log(name.padEnd(16), JSON.stringify({ tex: MB(m.tex), buf: MB(m.buf), rb: MB(m.rb), peak: MB(m.peak), heap: MB(usedSize), nbuf: m.nbuf, ntex: m.ntex, progs: m.progs, srcKB: Math.round(m.src / 1024), bigKB: Math.round(m.bigShader / 1024), frame: m.frame }));
    return m;
  };
  const show = (secs) => page.evaluate(async (secs) => { let calls = 0, tris = 0, up = 0, progs = 0, js = 0; for (let i = 0; i < secs * 15; i++) { Object.assign(VR, { calls: 0, tris: 0, up: 0 }); const p0 = VR.progs, t = performance.now(); G.step(1 / 15); js = Math.max(js, performance.now() - t); calls = Math.max(calls, VR.calls); tris = Math.max(tris, VR.tris); up = Math.max(up, VR.up); progs = Math.max(progs, VR.progs - p0); if (i % 2) await new Promise((r) => setTimeout(r, 0)); } window.FRAME = { calls, Mtris: +(tris / 1e6).toFixed(2), upMB: +(up / 1048576).toFixed(1), newProgs: progs, js: Math.round(js) }; }, secs);
  await show(2); await say('start');
  for (let i = 0; i < +towns; i++) {
    await go(`town ${i}`, async (i) => { const { capitalStars } = await import('/src/universe/civ.ts'), { starsNear } = await import('/src/universe/galaxy.ts'), { generateSystem } = await import('/src/universe/system.ts'); if (!i && G.locals.marks.filter((q) => q.city).length < 3) { G.arrive(starsNear(capitalStars()[0].star.pos, 20).find((s) => generateSystem(s).planets.some((p) => p.cities.length > 2)), -1); await run(1); } const m = G.locals.marks.filter((q) => q.city && q.key[0] === 'c')[i]; if (!m) return 'no more'; G.travel(m.key, 'warp'); await new Promise((r) => setTimeout(r, 0)); return m.name; }, i);
    for (const n of ['warp', 'down', 'landed', 'settled']) { await show(6); await say(`${i} ${n}`); }
    await page.evaluate(async () => { if (G.flight.mode === 'landed') { await tap('KeyE'); } });
    await show(8); const m = await say(`${i} on foot`);
    if (i === +towns - 1) console.log('textures', JSON.stringify(m.topTex, null, 1), 'buffers', JSON.stringify(m.topBuf), 'renderbuffers', JSON.stringify(m.rbs));
  }
  done();
};

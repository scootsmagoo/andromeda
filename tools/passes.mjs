// Where the graphics card's time goes: every pass of a frame timed by itself, in a few places. Without a card it is the software renderer's time, which is a fair stand-in for a weak one: compare, don't quote.
// VW=1366 VH=768 Q=low node tools/shot.mjs tools/passes.mjs [space high ground town fight]
import { play } from './lib/play.mjs';
export default async (page, shot, base, args) => {
  const { go, look, done } = await play(page, shot, base), want = (p) => !args.length || args.includes(p);
  await page.evaluate(() => {
    const w = G.world, P = w.pipe, gl = w.renderer.getContext(), px = new Uint8Array(4), sync = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    const names = new Map(Object.entries(P).filter(([k, m]) => m?.isMaterial).map(([k, m]) => [m, k])); let T = null; const add = (k, t) => { T[k] = (T[k] ?? 0) + performance.now() - t; };
    const finish = () => { const f = w.renderer.getRenderTarget(); w.renderer.setRenderTarget(null); gl.bindFramebuffer(gl.FRAMEBUFFER, null); sync(); w.renderer.setRenderTarget(f); };
    const pass = P.pass.bind(P); P.pass = (m, t) => { if (!T) return pass(m, t); const a = performance.now(); pass(m, t); finish(); add(names.get(m) ?? 'other', a); };
    const R = w.renderer, render = R.render.bind(R); R.render = (s, c) => { if (!T || (s !== w.scene && s !== w.fx)) return render(s, c); finish(); const a = performance.now(); if (s === w.scene) { const on = R.shadowMap.autoUpdate; const sm = R.shadowMap.render; R.shadowMap.render = (...x) => { const b = performance.now(); sm.apply(R.shadowMap, x); finish(); T.shadow = (T.shadow ?? 0) + performance.now() - b; }; render(s, c); R.shadowMap.render = sm; finish(); T.scene = (T.scene ?? 0) + performance.now() - a - (T.shadow ?? 0); } else { render(s, c); finish(); add('fx', a); } };
    window.passes = async (n = 3) => { await see(); await see(); w.draw(); finish(); const sum = {}; let all = 0; for (let i = 0; i < n; i++) { G.step(1 / 60); T = {}; const a = performance.now(); w.draw(); finish(); all += performance.now() - a; for (const k in T) sum[k] = (sum[k] ?? 0) + T[k] / n; T = null; } return [`${P.size.x}x${P.size.y} all ${Math.round(all / n)}`, ...Object.entries(sum).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v.toFixed(1)}`)].join(', ') + ` | calls ${R.info.render.calls} tris ${(R.info.render.triangles / 1e6).toFixed(2)}M`; };
  });
  // BY=1: what in the scene costs what, by material, at full size and at a quarter of it each way (what is left then is the triangles).
  const by = process.env.BY ? (n) => go(`${n}: by material`, async () => {
    const w = G.world, P = w.pipe, R = w.renderer, gl = R.getContext(), px = new Uint8Array(4), out = [];
    const sync = () => { const r = gl.getParameter(gl.READ_FRAMEBUFFER_BINDING), f = gl.getParameter(gl.DRAW_FRAMEBUFFER_BINDING); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, r); void f; };
    const size = P.size.clone(), was = R.renderBufferDirect;
    for (const k of [1, 0.25]) {
      P.setSize(size.x * k, size.y * k); w.draw(); sync(); const T = {};
      R.renderBufferDirect = function (c, s, g, m, o, gr) { const t0 = R.info.render.triangles, t = performance.now(); was.call(R, c, s, g, m, o, gr); sync(); if (m.isShaderMaterial && m.vertexShader?.includes('vUv = ') && !o.name && g.type === 'PlaneGeometry' && g.parameters?.width === 2) return; const keys = []; for (let q = o; q && keys.length < 3; q = q.parent) if (q.name) keys.push(q.name); const n = `${m.isMeshDepthMaterial ? 'SHADOW ' : ''}${m.name || m.type}/${g.name || keys.join('<') || (g.attributes.position?.count ?? '')}/${String(m.customProgramCacheKey?.() ?? '').slice(0, 24).replace(/\s+/g, ' ')}`; const e = (T[n] ??= [0, 0, 0]); e[0] += performance.now() - t; e[1]++; e[2] += R.info.render.triangles - t0; };
      w.draw(); R.renderBufferDirect = was; delete R.renderBufferDirect; R.renderBufferDirect = was;
      out.push(`${P.size.x}: ` + Object.entries(T).sort((a, b) => b[1][0] - a[1][0]).slice(0, 26).map(([n, e]) => `\n   ${Math.round(e[0])} ms  ${e[1]} calls  ${(e[2] / 1e3).toFixed(0)}k  ${n}`).join(''));
    }
    P.setSize(size.x, size.y); console.info(out.join('\n'));
  }) : async () => {};
  if (want('space')) { await go('space', () => passes()); await by('space'); await look('space'); }
  const land = async () => { const { starsNear } = await import('/src/universe/galaxy.ts'), { generateSystem } = await import('/src/universe/system.ts'), { FACTIONS } = await import('/src/universe/civ.ts'); for (const s of starsNear(FACTIONS[0].seat, 60)) if (generateSystem(s).planets.some((p) => p.cities.length && !p.cities[0].dome && p.type === 'terran')) { G.arrive(s, -1); await run(0.2); const m = G.locals.marks.find((q) => q.city && /^c/.test(q.key) && q.body.def.type === 'terran'); if (!m) continue; hour(m.body, new V(m.city.x, m.city.y, m.city.z), 0.5); G.travel(m.key, 'appear'); await until((g) => g.flight.mode === 'landed', 40); return m.name; } };
  if (want('town') || want('ground') || want('high')) await go('land', land);
  if (want('town')) { await go('out', async () => { await tap('KeyE'); await until((g) => g.mode === 'foot', 10); await run(5); return G.mode; }); await go('town', () => passes()); await by('town'); await look('town'); await go('back', async () => { G.board(); await run(0.5); }); }
  if (want('ground') || want('high')) { await go('up', async () => { G.flight.takeoff(); await until((g) => g.flight.mode === 'fly', 20); G.flight.throttle = 0.7; G.input.fake('Space', true); await run(12); G.input.fake('Space', false); return Math.round(G.flight.clear); }); await go('ground', () => passes()); await by('ground'); await look('ground'); }
  await done();
};

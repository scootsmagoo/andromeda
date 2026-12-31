// What is being drawn in a town, call by call: how many, how many triangles, and how many things there are that are not drawn. SKY=small node tools/shot.mjs tools/calls.mjs [quality]
import { play } from './lib/play.mjs';
export default async (page, shot, base) => {
  await page.addInitScript(() => { let s = 12345; Math.random = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; });
  const { go, done } = await play(page, shot, base);
  await go('land', async () => { const { starsNear } = await import('/src/universe/galaxy.ts'), { generateSystem } = await import('/src/universe/system.ts'), { FACTIONS } = await import('/src/universe/civ.ts'); for (const s of starsNear(FACTIONS[0].seat, 60)) if (generateSystem(s).planets.some((p) => p.cities.length && !p.cities[0].dome && p.type === 'terran')) { G.arrive(s, -1); await run(0.2); const m = G.locals.marks.find((q) => q.city && /^[pc]\d/.test(q.key)); if (m) { G.travel(m.key, 'appear'); break; } } await until((g) => g.flight.mode === 'landed', 30); await tap('KeyE'); await until((g) => g.mode === 'foot', 10); const gl = G.world.renderer.getContext(); for (const k of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) gl[k] = () => {}; for (let i = 0; i < 25 * 60; i++) { G.step(1 / 60); if (i % 8 === 0) await new Promise((r) => setTimeout(r, 1)); } return G.mode; });
  await go('calls', async (detail) => {
    const w = G.world, R = w.renderer, was = R.renderBufferDirect, T = {}, sm = R.shadowMap.render; let sh = 0; R.shadowMap.render = (...a) => { sh = 1; sm.apply(R.shadowMap, a); sh = 0; };
    const who = (o) => { const k = []; for (let q = o; q; q = q.parent) { if (q.name) k.push(q.name); else if (q === w.scene) k.push('scene'); } return `${o.material?.customProgramCacheKey?.().slice(0, 26) || o.material?.type} ${k.slice(0, 3).join('<')}`; };
    R.renderBufferDirect = function (c, s, g, m, o, gr) { const t0 = R.info.render.triangles; was.call(R, c, s, g, m, o, gr); const e = (T[(sh ? 'SHADOW ' : '') + who(o)] ??= [0, 0]); e[0]++; e[1] += R.info.render.triangles - t0; };
    w.draw(); R.renderBufferDirect = was; R.shadowMap.render = sm;
    // DETAIL=citycar,city names the biggest single things of a kind.
    if (detail) { const L = []; R.renderBufferDirect = function (c, sc, g, m, o, gr) { const t0 = R.info.render.triangles; was.call(R, c, sc, g, m, o, gr); if (!sh && detail.split(',').some((d) => who(o).startsWith(`lit-${d} `))) { const at = o.getWorldPosition(new V()).length() | 0; L.push([R.info.render.triangles - t0, `${who(o).split(' ')[0]} ${at} m, instances ${g.instanceCount ?? '-'} index ${g.index?.count / 3} range ${g.drawRange.count}`]); } }; w.draw(); R.renderBufferDirect = was; console.info(L.sort((a, b) => b[0] - a[0]).slice(0, 60).map((l) => l.join(' ')).join('\n')); }
    let all = 0, vis = 0, auto = 0; const by = {}; const walk = (o, v) => { all++; v = v && o.visible; if (v) vis++; if (o.matrixAutoUpdate) auto++; for (const c of o.children) walk(c, v); }; walk(w.scene, true);
    for (const c of w.scene.children) { let n = 0, d = 0; c.traverse((o) => { n++; if (o.isMesh) d++; }); if (n > 8) by[`${c.name || c.type}#${c.id} vis=${c.visible}`] = `${n}/${d}`; for (const e of c.children) { let m = 0; e.traverse(() => m++); if (m > 25) by[`   ${c.id}>${e.name || e.type}#${e.id} vis=${e.visible}`] = m; } }
    console.info(Object.entries(T).sort((a, b) => b[1][0] - a[1][0]).slice(0, 45).map(([k, e]) => `${e[0]} calls ${(e[1] / 1e3) | 0}k ${k}`).join('\n')); console.info(JSON.stringify({ all, vis, auto, by }, null, 1));
    return 'ok';
  }, process.env.DETAIL);
  done();
};

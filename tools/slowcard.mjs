// A landing in a town on a graphics driver as slow at shaders as Windows is, by times measured there. Says for how long the browser would have stood still,
// which is what makes it give the card up for dead, and photographs what there is to see meanwhile. SHOTS=dir node tools/shot.mjs tools/slowcard.mjs [slowness, 1]
import { play } from './lib/play.mjs';
export default async (page, shot, base, [slow = '1']) => {
  await page.addInitScript((slow) => {
    const P = WebGL2RenderingContext.prototype, src = new WeakMap(), att = new WeakMap(), due = new WeakMap(), name = new WeakMap(); window.HELD = []; window.ASKED = 0;
    const secs = (f) => slow * (/#define SHOP 1/.test(f) ? 14 : /#define KIT 7/.test(f) ? 0.4 : /#define KIT/.test(f) ? 3.5 : /void skinBody/.test(f) ? 90 : /#define TOWNS 1/.test(f) ? 9 : /#define TOWNS 0/.test(f) ? 1 : /void cityGround/.test(f) ? 9 : /uniform int uKin/.test(f) ? 12 : /uKin/.test(f) ? 2.5 : /uHasOcean/.test(f) ? 4 : /SHADER_TYPE MeshS/.test(f) ? 0.3 : 0.05);
    const o1 = P.shaderSource; P.shaderSource = function (s, t) { src.set(s, t); return o1.call(this, s, t); };
    const o2 = P.attachShader; P.attachShader = function (p, s) { att.set(p, src.get(s)); return o2.call(this, p, s); };
    const o3 = P.linkProgram; P.linkProgram = function (p) { const f = att.get(p) ?? ''; ASKED++; due.set(p, performance.now() + secs(f) * 1000); name.set(p, (/#define SHADER_TYPE (\w+)/.exec(f)?.[1] ?? '') + ' ' + (f.match(/#define (KIT|SHOP|RUIN|TOWNS|CRATERS|KIN) \d+/g) ?? []).map((x) => x.slice(8)).join(' ')); return o3.call(this, p); };
    // Anything that needs the finished program makes the browser wait for it.
    const need = (p, what) => { const left = (due.get(p) ?? 0) - performance.now(); if (left > 0) { HELD.push({ at: window.WHERE ?? 'title', ms: Math.round(left), what: `${what} ${name.get(p)}` }); due.set(p, 0); } };
    const o4 = P.useProgram; P.useProgram = function (p) { if (p) need(p, 'use'); return o4.call(this, p); };
    const o5 = P.getProgramParameter; P.getProgramParameter = function (p, k) { if (k === 0x91b1) return performance.now() > (due.get(p) ?? 0); need(p, 'ask'); return o5.call(this, p, k); };
    const ext = P.getExtension; P.getExtension = function (n) { return n === 'KHR_parallel_shader_compile' ? { COMPLETION_STATUS_KHR: 0x91b1 } : ext.call(this, n); };
    // Drawing takes a processor for ever: only while a picture is taken.
    for (const n of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) { const o = P[n]; P[n] = function (...a) { if (window.SEE) return o.apply(this, a); }; }
  }, +slow);
  const { go, done } = await play(page, shot, base);
  await page.evaluate(() => { G.world.renderer.debug.checkShaderErrors = false; });
  const show = (secs) => page.evaluate(async (secs) => { const t = performance.now(); while (performance.now() - t < secs * 1000) { G.step(1 / 20); await new Promise((r) => setTimeout(r, 0)); } return G.world.pipe.warm.waiting; }, secs);
  await show(5);
  await go('to town', async () => { window.WHERE = 'landing'; const { capitalStars } = await import('/src/universe/civ.ts'), { starsNear } = await import('/src/universe/galaxy.ts'), { generateSystem } = await import('/src/universe/system.ts'); G.arrive(starsNear(capitalStars()[0].star.pos, 20).find((s) => generateSystem(s).planets.some((p) => p.cities.length > 1)), -1); await run(1); const m = G.locals.marks.find((q) => q.city && q.key[0] === 'c'); G.travel(m.key, 'warp'); return m.name; });
  const see = async (n) => { await page.evaluate(() => { window.SEE = 1; G.step(1 / 60); G.step(1 / 60); }); await shot(n); await page.evaluate(() => { window.SEE = 0; }); };
  for (const [i, s] of [8, 4, 4, 14].entries()) { console.log('still waiting for', await show(s), 'programs'); if (process.env.PICS) await see(`slow-${i}`); }
  const r = await page.evaluate(() => ({ held: HELD, asked: ASKED })), by = {}; for (const h of r.held) (by[h.at] ??= { times: 0, ms: 0, worst: 0, what: '' }, by[h.at].times++, by[h.at].ms += h.ms, h.ms > by[h.at].worst && (by[h.at].worst = h.ms, by[h.at].what = h.what));
  console.log(r.asked, 'programs; stood still:', JSON.stringify(by, null, 1));
  done();
};

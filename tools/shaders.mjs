// Which shaders a landing in a town asks for, how big each is, and how long it takes to build. SHOTS=dir node tools/shot.mjs tools/shaders.mjs [low|medium|high]
// Writes every pair to $SHOTS/glsl/<n>-<name>.{vert,frag}, to be tried in ANGLE on Windows, where the big ones hurt.
import { mkdirSync, writeFileSync } from 'node:fs';
import { play } from './lib/play.mjs';
export default async (page, shot, base, [quality = 'medium']) => {
  await page.addInitScript(() => {
    const P = WebGL2RenderingContext.prototype, src = new WeakMap(), att = new WeakMap(); window.PR = [];
    const o1 = P.shaderSource; P.shaderSource = function (s, t) { src.set(s, t); return o1.call(this, s, t); };
    const o2 = P.attachShader; P.attachShader = function (p, s) { att.set(p, [...(att.get(p) ?? []), src.get(s)]); return o2.call(this, p, s); };
    const o3 = P.linkProgram; P.linkProgram = function (p) { const [v, f] = att.get(p) ?? []; PR.push({ v, f, name: /#define SHADER_NAME (.*)/.exec(f)?.[1] ?? '', type: /#define SHADER_TYPE (.*)/.exec(f)?.[1] ?? '', at: window.WHERE ?? 'title' }); return o3.call(this, p); };
    for (const n of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) P[n] = () => {};
  });
  const { go, done } = await play(page, shot, base);
  const show = (secs) => page.evaluate(async (secs) => { for (let i = 0; i < secs * 15; i++) { G.step(1 / 15); if (i % 2) await new Promise((r) => setTimeout(r, 0)); } }, secs);
  await page.evaluate((q) => { G.save.quality = q; G.world.renderer.debug.checkShaderErrors = false; window.WHERE = 'space'; }, quality);
  await show(2);
  await go('to town', async () => { window.WHERE = 'landing'; const { capitalStars } = await import('/src/universe/civ.ts'), { starsNear } = await import('/src/universe/galaxy.ts'), { generateSystem } = await import('/src/universe/system.ts'); if (!G.locals.marks.some((q) => q.city)) { G.arrive(starsNear(capitalStars()[0].star.pos, 20).find((s) => generateSystem(s).planets.some((p) => p.cities.length > 1)), -1); await run(1); } const m = G.locals.marks.find((q) => q.city && q.key[0] === 'c'); G.travel(m.key, 'warp'); return m.name; });
  await show(26); await page.evaluate(async () => { window.WHERE = 'foot'; await tap('KeyE'); }); await show(12);
  const bad = await page.evaluate(() => { const gl = document.createElement('canvas').getContext('webgl2'), out = []; for (const [i, p] of PR.entries()) for (const [t, x] of [[gl.VERTEX_SHADER, p.v], [gl.FRAGMENT_SHADER, p.f]]) { const s = gl.createShader(t); gl.shaderSource(s, x); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { const l = gl.getShaderInfoLog(s), n = +(/ERROR: 0:(\d+)/.exec(l)?.[1] ?? 0); out.push(`${i} ${l.slice(0, 200)} >> ${x.split('\n')[n - 1]?.slice(0, 160)}`); } gl.deleteShader(s); } return out; });
  for (const b of bad.slice(0, 8)) console.log('BROKEN', b);
  const all = await page.evaluate(() => PR), dir = `${process.env.SHOTS ?? 'shots'}/glsl`; mkdirSync(dir, { recursive: true });
  const rows = all.map((p, i) => { const f = `${String(i).padStart(3, '0')}-${(p.name || p.type || 'x').replace(/\W+/g, '_')}`; writeFileSync(`${dir}/${f}.vert`, p.v); writeFileSync(`${dir}/${f}.frag`, p.f); return { f, at: p.at, v: p.v.length, fr: p.f.length }; });
  writeFileSync(`${dir}/list.json`, JSON.stringify(rows));
  for (const r of rows.sort((a, b) => b.fr + b.v - a.fr - a.v).slice(0, 25)) console.log(r.f.padEnd(40), r.at.padEnd(8), 'vert', r.v, 'frag', r.fr);
  done();
};

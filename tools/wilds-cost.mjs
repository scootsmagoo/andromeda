// What the wild things cost. SKY=small Q=medium node tools/shot.mjs tools/wilds-cost.mjs hitch|draw|fill|leak [which ones]
//   hitch: the longest steps while one is made and first flown into (less what the software driver took to link, which a real one does by the side), and programs drawn with in the same frame they were asked for (a stall on a real card). PROFILE=1 names what the longest step was doing.
//   draw: triangles and calls that are its own, by material, from first sight and from inside.   fill: each pass and each of its own things timed by the software renderer.   leak: there and back four times.
// GLSL=dir writes its programs out, to be tried in the compiler of Windows.
import { mkdirSync, writeFileSync } from 'node:fs';
import { play } from './lib/play.mjs';
export default async (page, shot, base, [what = 'hitch', ...ids]) => {
  const mute = what === 'hitch' || what === 'leak';
  await page.addInitScript((mute) => {
    const P = WebGL2RenderingContext.prototype, src = new WeakMap(), att = new WeakMap(); window.PR = []; window.N = 0; window.WHERE = ''; const born = new WeakMap();
    const o1 = P.shaderSource; P.shaderSource = function (s, t) { src.set(s, t); return o1.call(this, s, t); };
    const o2 = P.attachShader; P.attachShader = function (p, s) { att.set(p, [...(att.get(p) ?? []), src.get(s)]); return o2.call(this, p, s); };
    const o3 = P.linkProgram; P.linkProgram = function (p) { const [v, f] = att.get(p) ?? [], e = { v, f, at: WHERE, step: N, stall: false }; PR.push(e); born.set(p, e); return o3.call(this, p); };
    // A driver that takes three frames over each.
    const o4 = P.getProgramParameter; P.getProgramParameter = function (p, k) { if (k === 0x91b1 && mute) return N - (born.get(p)?.step ?? 0) >= 3; const t = performance.now(), r = o4.call(this, p, k); window.LINK += performance.now() - t; return r; }; window.LINK = 0;
    const o6 = P.getExtension; P.getExtension = function (n) { return o6.call(this, n) ?? (mute && n === 'KHR_parallel_shader_compile' ? { COMPLETION_STATUS_KHR: 0x91b1 } : null); };
    const o5 = P.useProgram; P.useProgram = function (p) { const e = p && born.get(p); if (e && !e.used) { e.used = true; e.stall = N - e.step < 3; } return o5.call(this, p); };
    for (const n of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) { const o = P[n]; P[n] = function (...a) { if (!window.MUTE) o.apply(this, a); }; }
    window.LT = []; new PerformanceObserver((l) => { for (const e of l.getEntries()) LT.push([e.startTime, e.duration]); }).observe({ entryTypes: ['longtask'] });
  }, mute);
  const { go, done } = await play(page, shot, base), cdp = await page.context().newCDPSession(page);
  if (!ids.length) ids = await page.evaluate(async () => (await import('/src/universe/wilds.ts')).WILD.map((d) => d.id).filter((i) => i !== 'eater'));
  await page.evaluate((mute) => {
    const g = G; G.world.renderer.debug.checkShaderErrors = false; window.MUTE = mute; const upd = (window.UPD = g.wild.update.bind(g.wild));
    window.idle = (ms = 0) => new Promise((r) => setTimeout(r, ms));
    /** To its star without it, and then it: the star's own hitches are not its. */
    window.near = async (id) => { const at = g.wild.where(id); g.wild.update = () => {}; g.travel(at.key, 'appear', at.star); for (let i = 0; i < 90; i++) { g.step(1 / 60); N++; await idle(i % 3 ? 0 : 20); } return at; };
    window.live = (id) => g.wild.live.find((q) => q.spot.def.id === id);
    window.frame = (S, dt = 1 / 60) => { N++; let u = 0, d = 0; g.wild.update = (...a) => { const t = performance.now(); upd(...a); u = performance.now() - t; }; const dr = g.world.draw; g.world.draw = function (...a) { const t = performance.now(); dr.apply(this, a); d = performance.now() - t; }; const t = performance.now(), l = LINK; g.step(dt); const wait = LINK - l, ms = performance.now() - t - wait; d -= wait; g.world.draw = dr; S.push([ms, u, d, N, t]); return ms; };
  }, mute);
  const top = (S, i) => [...S].sort((a, b) => b[i] - a[i]).slice(0, 4).map((s) => +s[i].toFixed(0)).join(' ');
  for (const id of ids) {
    if (what === 'hitch') {
      if (process.env.PROFILE) { await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 400 }); }
      await page.evaluate(async (id) => { window.WHERE = 'star'; await near(id); window.WHERE = id; }, id);
      if (process.env.PROFILE) await cdp.send('Profiler.start');
      const r = await page.evaluate(async (id) => {
        const A = [], B = [], C = [], p0 = PR.length; LT.length = 0; const t0 = performance.now(); frame(A); while (!live(id)?.thing && performance.now() - t0 < 20000) await idle(5); await idle(30); const birth = LT.map((l) => Math.round(l[1]));
        let n = 0; while (!live(id)?.thing?.ready && n < 1500) { frame(A); n++; await idle(n % 4 ? 0 : 12); } const ready = n; for (let i = 0; i < 240; i++) { frame(B); await idle(i % 4 ? 0 : 12); }
        const l = live(id); if (!l) return null; aim(l.at); G.flight.throttle = 1; G.input.fake('KeyW', true); for (let i = 0; i < 600; i++) { frame(C, 1 / 30); await idle(i % 4 ? 0 : 6); } G.input.fake('KeyW', false); G.flight.throttle = 0;
        const own = PR.slice(p0), nm = (p) => (/#define SHADER_NAME (.*)/.exec(p.f)?.[1] || '?') + ':' + p.f.length + ':' + (/(?:uniform|varying) \w+ (u[A-Z]\w+|v[A-Z]\w+)[^;]*;[^]*?$/.exec(p.f.slice(-3000))?.[1] ?? ''); return { birth, ready, A, B, C, programs: own.length, stalls: own.filter((p) => p.stall).map((p) => p.f.length + ' ' + p.f.slice(-260).replace(/\s+/g, ' ')) , mode: G.mode };
      }, id).catch((e) => ({ err: String(e).slice(0, 300) }));
      if (!r || r.err) { console.log(id, 'NOT MADE', r?.err); continue; }
      console.log(`${id.padEnd(9)} birth ${JSON.stringify(r.birth)} ready after ${r.ready} | making: step ${top(r.A, 0)}, its own ${top(r.A, 1)}, draw ${top(r.A, 2)} | first sight: step ${top(r.B, 0)}, own ${top(r.B, 1)}, draw ${top(r.B, 2)} | flying in: step ${top(r.C, 0)}, own ${top(r.C, 1)}, draw ${top(r.C, 2)} | programs ${r.programs}, stalls ${r.stalls.length} ${r.mode}`);
      if (process.env.STALLS) for (const s of r.stalls) console.log('   stall', s);
      if (process.env.PROFILE) {
        // Chrome counts both clocks from the same moment, near enough: the longest runs of samples without a pause are the longest steps.
        const { profile: P } = await cdp.send('Profiler.stop'), by = new Map(P.nodes.map((q) => [q.id, q])), up = new Map(); for (const q of P.nodes) for (const c of q.children ?? []) up.set(c, q.id);
        const name = (q) => `${q.callFrame.functionName || '(anon)'} ${q.callFrame.url.replace(/.*\//, '').replace(/\?.*/, '')}:${q.callFrame.lineNumber + 1}`, root = (i) => { let j = i; while (up.get(j) !== undefined && by.get(up.get(j)).callFrame.functionName !== '(root)') j = up.get(j); return name(by.get(j)); };
        const runs = []; let cur = null, t = P.startTime; P.samples.forEach((s, i) => { t += P.timeDeltas[i]; const q = root(s), rest = /^\((idle|program)\)/.test(q); if (rest) { cur = null; return; } let fr = s, key = ''; for (let j = s; j; j = up.get(j)) if (name(by.get(j)).startsWith('frame ')) { key = 'f'; break; } if (!cur || cur.key !== key) { cur = { key, ms: 0, all: new Map() }; runs.push(cur); } const d = P.timeDeltas[i] / 1000; cur.ms += d; const seen = new Set(); for (let j = s; j; j = up.get(j)) { const n = name(by.get(j)); if (!seen.has(n)) { seen.add(n); cur.all.set(n, (cur.all.get(n) ?? 0) + d); } } });
        for (const c of runs.filter((c) => !c.all.has('onFirstUse three.module') && ![...c.all.keys()].some((k) => k.startsWith('onFirstUse'))).sort((a, b) => b.ms - a.ms).slice(0, +process.env.PROFILE)) console.log(`   ${c.ms.toFixed(0)} ms:`, [...c.all].filter(([n]) => !/^(frame|step|g\.step|\(root|\(anon\) :|g\.wild|update index.ts:9|window)/.test(n)).sort((a, b) => b[1] - a[1]).slice(0, 14).map(([n, v]) => `${v.toFixed(0)} ${n}`).join(', '));
      }
    }
    if (what === 'draw' || what === 'fill') {
      await go(`${id}`, async ([id, what]) => {
        const w = G.world, R = w.renderer, gl = R.getContext(), px = new Uint8Array(4), a = await wild(id); if (!a.name) return a; await run(4); const fill = what === 'fill', out = [];
        const sync = () => { const r = gl.getParameter(gl.READ_FRAMEBUFFER_BINDING); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, r); };
        window.MUTE = !fill; const size = w.pipe.size;
        const count = (tag) => {
          const T = {}, was = R.renderBufferDirect; let calls = 0, tris = 0; if (fill) sync(); const t00 = performance.now();
          R.renderBufferDirect = function (c, s, g, m, o, gr) { const t0 = R.info.render.triangles, t = performance.now(); was.call(R, c, s, g, m, o, gr); if (fill) sync(); const keys = []; for (let q = o; q && keys.length < 2; q = q.parent) if (q.name) keys.push(q.name); const pass = !o.name && g.attributes.position?.count <= 4 && !g.isInstancedBufferGeometry; const k = `${m.isMeshDepthMaterial ? 'SHADOW ' : ''}${pass ? 'PASS ' : ''}${m.name || m.type} ${pass ? m.fragmentShader?.length : ''} ${g.name || keys.join('<') || (g.attributes.position?.count ?? '')} ${String(m.customProgramCacheKey?.() ?? '').slice(0, 22).replace(/\s+/g, ' ')}`; const e = (T[k] ??= [0, 0, 0]), dt = R.info.render.triangles - t0; e[0]++; e[1] += dt; e[2] += performance.now() - t; calls++; tris += dt; };
          try { w.draw(); } finally { R.renderBufferDirect = was; } if (fill) sync(); const all = performance.now() - t00;
          out.push(`  ${id} ${tag}: ${size.x}x${size.y} ${calls} calls, ${(tris / 1e3).toFixed(0)}k${fill ? `, ${all.toFixed(0)} ms` : ''}\n` + Object.entries(T).sort((a, b) => fill ? b[1][2] - a[1][2] : b[1][1] + b[1][0] * 4000 - a[1][1] - a[1][0] * 4000).slice(0, +(window.TOP ?? 9)).map(([k, e]) => `      ${fill ? e[2].toFixed(1) + ' ms ' : ''}${e[0]} calls ${(e[1] / 1e3).toFixed(1)}k ${k}`).join('\n')); return [calls, Math.round(tris / 1e3), Math.round(all)];
        };
        await see(); G.step(1 / 60); G.step(1 / 60); const o1 = count('first sight'); aim(WC.at); G.flight.throttle = 1; await keep('KeyW', 12); await run(4); G.flight.throttle = 0; await see(); G.step(1 / 60); G.step(1 / 60); const o2 = count('inside'); let base = 0;
        console.info(out.join('\n')); return { sight: o1, inside: o2, far: F(WC.far / 1e3), mode: G.mode };
      }, [id, what]);
      if (process.env.LOOK) await page.evaluate(() => { window.MUTE = false; G.step(1e-5); G.world.renderer.getContext().finish(); }).then(() => shot(`cost-${id}-${process.env.Q ?? 'low'}`));
    }
    if (what === 'leak') {
      const log = [], n = +(process.env.ROUNDS ?? 4);
      for (let i = 0; i < n; i++) {
        const r = await page.evaluate(async (id) => { const S = []; const a = await wild(id); const made = !!a.name; for (let i = 0; i < 90; i++) { frame(S, 1 / 30); await idle(0); } G.wild.update = UPD; aim(WC.at); G.flight.throttle = 1; G.input.fake('KeyW', true); for (let i = 0; i < 240; i++) { frame(S, 1 / 30); if (i % 4 === 0) await idle(4); } G.input.fake('KeyW', false); G.flight.throttle = 0; G.wild.update = UPD; window.W = window.WC = null; if (G.talk.isOpen) await tap('Escape'); if (G.walker) G.board?.(); const s = G.world.sys.star, away = (window.AWAY ??= (await import('/src/universe/galaxy.ts')).starsNear(s.pos, 40).find((q) => q.seed !== s.seed)); G.travel('', 'appear', away); await run(2); for (let i = 0; i < 90; i++) { frame(S, 1 / 30); await idle(0); } G.wild.update = UPD; return [made, G.mode, G.wild.live.length]; }, id).catch((e) => String(e).slice(0, 300));
        await cdp.send('HeapProfiler.collectGarbage'); const { nodes, jsEventListeners } = await cdp.send('Memory.getDOMCounters'), { usedSize } = await cdp.send('Runtime.getHeapUsage');
        log.push(await page.evaluate(([MB, dom, lis, r]) => { let n = 0; G.world.scene.traverse(() => n++); G.world.fx.traverse(() => n++); const I = G.world.renderer.info; return { geo: I.memory.geometries, tex: I.memory.textures, prog: I.programs.length, objects: n, over: G.world.pipe?.over?.size, dom, lis, MB, r: r.toString() }; }, [+(usedSize / 1048576).toFixed(1), nodes, jsEventListeners, r]));
      }
      await page.evaluate(() => { window.AWAY = undefined; });
      console.log(id.padEnd(9), Object.keys(log[0]).filter((k) => k !== 'r').map((k) => `${k} ${log.map((l) => l[k]).join(' ')}`).join(' | '), '|', log.at(-1).r);
    }
  }
  if (process.env.GLSL) {
    const all = await page.evaluate(() => PR.filter((p) => p.at && p.at !== 'star')); mkdirSync(process.env.GLSL, { recursive: true }); let i = 0;
    for (const p of all) { const f = `${process.env.GLSL}/${p.at}-${String(i++).padStart(3, '0')}-${p.stall ? 'S' : 'w'}`; writeFileSync(`${f}.vert`, p.v); writeFileSync(`${f}.frag`, p.f); }
  }
  done();
};

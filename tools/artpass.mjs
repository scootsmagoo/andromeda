// One short voyage as pictures, the same every time, for comparing how two builds look and what a frame costs.
//   SHOTS=shots Q=medium node tools/shot.mjs tools/artpass.mjs space cruise fast wood shore dusk bare step
// Set BASE to another checkout's server for the other half of the pair. MUTE=ao,far,... turns off parts of the finish.
// COST=1 also times each scene as it stands and with each part of the finish left out, over six frames each.
import { writeFileSync } from 'node:fs';
export default async (page, shot, base, args) => {
  await page.routeWebSocket(/.*/, () => {});
  await page.addInitScript(() => { let s = 7; Math.random = () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; });
  await page.goto(`${base}/?manual&quality=${process.env.Q ?? 'medium'}`);
  await page.waitForFunction(() => window.andromeda, null, { timeout: 120000 });
  await page.evaluate((mute) => {
    const g = window.andromeda, w = g.world, f = g.flight, draw = w.draw.bind(w);
    w.autoScale = false; window.V = f.pos.constructor;
    if (w.pipe.mute) for (const m of mute) w.pipe.mute.add(m);
    window.run = async (secs, dt = 1 / 30) => { w.draw = () => {}; for (let t = 0; t < secs; t += dt) { g.step(dt); if (w.pool.pending > 12) await new Promise((r) => setTimeout(r, 3)); } };
    window.key = (c, on) => g.input.fake(c, on);
    window.tap = async (c) => { key(c, true); await run(0.04); key(c, false); };
    window.until = async (cond, max = 90) => { let t = 0; while (!cond() && t < max) { await run(0.5); t += 0.5; } return t; };
    // Waits for the ground without letting the scene move on, then two real frames so that anything remembered between frames is right.
    window.see = async (moving) => {
      w.draw = () => {}; const p = f.pos.clone(), v = f.vel.clone();
      for (let i = 0; i < 500; i++) { g.step(1e-4); await new Promise((r) => setTimeout(r, 6)); if (!w.pool.pending && i > 12) break; }
      if (moving) { f.vel.copy(v); }
      g.fade = 1; w.draw = draw; const d = moving ? 1 / 60 : 1e-4; g.step(d); const t = performance.now(); g.step(d); const px = new Uint8Array(4), gl = w.renderer.getContext(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      const ms = performance.now() - t; window.pic = w.renderer.domElement.toDataURL('image/jpeg', 0.92);
      return { ms: Math.round(ms), tris: w.renderer.info.render.triangles, calls: w.renderer.info.render.calls, exposure: +w.pipe.exposure.toFixed(2), mode: g.mode, fly: f.mode, clear: Math.round(f.clear), speed: Math.round(f.speed) };
    };
    /** Mean time of a frame, whole and then with each part left out. Only good for comparing builds on one machine. */
    window.cost = async () => {
      const gl = w.renderer.getContext(), px = new Uint8Array(4), out = {};
      for (const part of ['warm', 'all', ...(w.pipe.mute ? ['far', 'ao', 'mirror', 'shafts', 'rush'] : [])]) {
        w.pipe.mute?.clear(); if (part !== 'all' && part !== 'warm') w.pipe.mute?.add(part);
        g.step(1e-4); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); const t = performance.now();
        for (let i = 0; i < 6; i++) { g.step(1e-4); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); }
        out[part] = Math.round((performance.now() - t) / 6);
      }
      w.pipe.mute?.clear(); delete out.warm; return out;
    };
    /** Somewhere on a kind of world with the sun at a height: land of a kind underfoot. */
    window.find = async (type, mu, want) => {
      const { starsNear } = await import('/src/universe/galaxy.ts'), { generateSystem } = await import('/src/universe/system.ts');
      window.stars ??= starsNear([-20500, 0, 25800], 45);
      let b = null;
      for (const s of window.stars) { const p = generateSystem(s).planets.find((p) => p.type === type && p.parent < 0 && (want !== 'wood' || p.flora)); if (p) { if (w.sys.star.seed !== s.seed) g.arrive(s, p.id); b = w.planets[p.id]; break; } }
      const S = b.sunDir, ax = new V(0, 1, 0).cross(S).normalize(); let up, h, best = null;
      for (let i = 0; i < 6000; i++) {
        up = S.clone().multiplyScalar(mu).addScaledVector(ax.clone().applyAxisAngle(S, i * 0.317), Math.sqrt(1 - mu * mu)).normalize(); h = b.groundHeight(b.pos.clone().addScaledVector(up, b.def.radius));
        if (want === 'peak' ? h > 1400 : want === 'shore' ? h > 1 && h < 5 : h > 25 && h < 700) { best = { up, h }; break; }
      }
      return { b, ...(best ?? { up, h }) };
    };
    g.start?.(true);
    document.head.insertAdjacentHTML('beforeend', '<style>body>*:not(canvas):not(script){display:none!important}</style>');
  }, (process.env.MUTE ?? '').split(',').filter(Boolean));
  const scenes = {
    space: async () => { const { b } = await find('terran', 0.55, 'any'), S = b.sunDir, side = new V(0, 1, 0).cross(S).normalize(), R = b.def.radius, at = b.pos.clone().addScaledVector(S, R * 1.5).addScaledVector(side, R * 1.9); f().place(at, b.pos.clone().addScaledVector(side, -R * 0.2), new V(0, 1, 0)); f().vel.set(0, 0, 0); f().throttle = 0.6; await run(2); },
    cruise: async () => { const { b, up, h } = await find('terran', 0.5, 'peak'), side = new V(0, 1, 0).cross(up).normalize(), at = b.pos.clone().addScaledVector(up, b.def.radius + h + 500); f().place(at, at.clone().addScaledVector(side, 5000).addScaledVector(up, -900), up); f().throttle = 0.4; await run(1.5); },
    fast: async () => { const { b, up, h } = await find('desert', 0.4, 'peak'), side = new V(0, 1, 0).cross(up).normalize(), at = b.pos.clone().addScaledVector(up, b.def.radius + h + 260); f().place(at, at.clone().addScaledVector(side, 5000).addScaledVector(up, -250), up); f().throttle = 1; key('KeyW', true); key('ShiftLeft', true); await run(2.2); key('KeyW', false); return true; },
    wood: async () => { const { b, up, h } = await find('terran', 0.5, 'wood'); await ashore(b, up, h, 0.9); },
    shore: async () => { const { b, up, h } = await find('terran', 0.45, 'shore'); await ashore(b, up, h, 2.4); },
    dusk: async () => { const { b, up, h } = await find('terran', 0.09, 'shore'); await ashore(b, up, h, 0.25); },
    bare: async () => { const { b, up, h } = await find('desert', 0.35, 'any'); await ashore(b, up, h, 0.8); },
    step: async () => { const { b, up, h } = await find('desert', 0.35, 'any'); await ashore(b, up, h, 0.8); key('KeyW', true); key('ShiftLeft', true); await run(1.4); key('KeyW', false); key('ShiftLeft', false); },
  };
  await page.evaluate(() => {
    const g = window.andromeda; window.f = () => { if (g.mode === 'foot') g.board(); return g.flight; };
    // Set the ship down there, step out, and look so many radians off the sun.
    window.ashore = async (b, up, h, turn) => {
      const F = window.f(), at = b.pos.clone().addScaledVector(up, b.def.radius + h + 60), S = b.sunDir;
      const look = S.clone().addScaledVector(up, -S.dot(up)).normalize().applyAxisAngle(up, turn);
      F.place(at, at.clone().addScaledVector(look, 100), up); F.vel.set(0, 0, 0); F.throttle = 0; await run(1);
      for (let i = 0; i < 12 && F.mode === 'fly'; i++) { await tap('KeyL'); await run(0.5); }
      await until(() => F.mode === 'landed', 60); await tap('KeyE'); await run(1);
      const w = g.walker; if (!w) return; const u = F.pos.clone().sub(b.pos).normalize();
      const l2 = S.clone().addScaledVector(u, -S.dot(u)).normalize().applyAxisAngle(u, turn), p = F.pos.clone().addScaledVector(l2, 26); p.sub(b.pos).normalize(); const dir = p.clone(); p.multiplyScalar(b.def.radius + b.groundHeight(b.pos.clone().addScaledVector(dir, b.def.radius)) + 0.1).add(b.pos);
      w.enter(p, l2); await run(1.2);
    };
  });
  await page.evaluate(`window.scenes = { ${Object.entries(scenes).map(([k, fn]) => `${k}: ${fn}`).join(', ')} }`);
  for (const a of args.length ? args : Object.keys(scenes)) {
    const t0 = Date.now();
    try { const moving = await page.evaluate(scenes[a]); console.log(a, JSON.stringify(await page.evaluate((m) => see(m), !!moving)), `${Math.round((Date.now() - t0) / 1000)}s`); writeFileSync(`${process.env.SHOTS ?? 'shots'}/${a}${process.env.TAG ?? ''}.jpg`, Buffer.from((await page.evaluate(() => pic)).split(',')[1], 'base64')); if (process.env.COST) console.log(a, 'ms', JSON.stringify(await page.evaluate(() => cost()))); } catch (e) { console.log(a, 'FAILED', e.message.slice(0, 400)); }
  }
};

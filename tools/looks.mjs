// Stills of worlds without the ship or HUD. Args: type:altitude:sunHeight:pitch[:seedSkip]
//   SHOTS=shots node tools/shot.mjs tools/looks.mjs terran:3:0.5:0 ice:2000:0.4:-0.2
export default async (page, shot, base, args) => {
  await page.routeWebSocket(/.*/, () => {});
  await page.goto(`${base}/?manual&quality=${process.env.Q ?? 'medium'}`);
  await page.waitForFunction(() => window.andromeda, null, { timeout: 120000 });
  await page.addStyleTag({ content: '.hud,.sheet,.loading{display:none!important}' });
  for (const a of args) {
    const t0 = Date.now();
    const r = await page.evaluate(async (a) => {
      const { starsNear } = await import('/src/universe/galaxy.ts');
      const { generateSystem } = await import('/src/universe/system.ts');
      const g = window.andromeda, W = g.world;
      W.autoScale = false; g.leaveBody();
      const V = g.flight.pos.constructor, Q = g.flight.quat.constructor;
      // A trailing 'shore' looks for a beach, 'peak' for high mountains.
      const [type, altS, muS, pitch, skip = '0', where] = a.split(':');
      const shore = where === 'shore';
      window.stars ??= starsNear([-20500, 0, 25800], 45);
      let n = +skip, id = -1;
      for (const s of window.stars) {
        const p = generateSystem(s).planets.find((p) => p.type === type && p.parent < 0);
        if (p && n-- <= 0) { if (W.sys.star.seed !== s.seed) W.loadSystem(s); id = p.id; break; }
      }
      const b = W.planets[id]; W.spinPlanets(100); W.time = 100;
      const S = b.sunDir, mu = +muS, alt = +altS;
      const ax = new V(0, 1, 0).cross(S).normalize();
      let up, h = 0;
      for (let i = 0; i < 4000; i++) {
        up = S.clone().multiplyScalar(mu).addScaledVector(ax.clone().applyAxisAngle(S, i * 0.31), Math.sqrt(1 - mu * mu)).normalize();
        h = b.groundHeight(b.pos.clone().addScaledVector(up, b.def.radius));
        const want = where === 'peak' ? h > 2600 : shore ? h > 1.5 && h < 9 : h > 6 && h < 1200;
        if (alt > 2e4 || b.giant || want) break;
      }
      const pos = b.pos.clone().addScaledVector(up, b.def.radius + Math.max(h, 0) + alt);
      const fwd = S.clone().addScaledVector(up, -S.dot(up)).normalize().applyAxisAngle(up, 1.1);
      const right = fwd.clone().cross(up);
      fwd.applyAxisAngle(right, +pitch);
      const quat = new Q().setFromRotationMatrix(new W.camera.matrix.constructor().makeBasis(right, right.clone().cross(fwd), fwd.clone().negate()));
      const t = performance.now();
      let k = 0;
      do { W.place(pos, quat, pos, 0); await new Promise((r) => setTimeout(r, 25)); k++; } while ((W.pool.pending || k < 5) && performance.now() - t < 60000);
      g.ship.group.visible = g.ship.fx.visible = false; W.pipe.fade = 1; W.pipe.scan = -1;
      W.place(pos, quat, pos, 0); W.draw(); W.renderer.getContext().finish();
      return { name: b.def.name, ground: Math.round(h), tris: W.renderer.info.render.triangles, calls: W.renderer.info.render.calls, ex: W.pipe.exposure };
    }, a);
    console.log(a, JSON.stringify(r), Date.now() - t0);
    await shot(a.replace(/[:.]/g, '_'));
  }
};

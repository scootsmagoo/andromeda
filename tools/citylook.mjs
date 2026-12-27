// Stills of cities as a visitor sees them, one per people: node tools/shot.mjs tools/citylook.mjs [style ...] with SUN and VIEW set.
// VIEW: any of port street road sky air low plaza plaza2 park shops yard corner over shop wall far high heart (the town from 3 km out, from 1.5 km up, and its middle), comma separated. STYLE names: brass clean patched crystal organic, or a style with "-world".
import { writeFileSync } from 'node:fs';
export default async (page, shot, base, args) => {
  page.on('pageerror', (e) => console.log('PAGE ERROR', e.stack ?? e.message));
  page.on('console', (m) => { if (m.type() === 'error' || m.text().includes('THREE.')) console.log('CONSOLE', m.text().slice(0, 900)); });
  await page.routeWebSocket(/.*/, () => {});
  await page.goto(`${base}/?manual&quality=${process.env.Q ?? 'medium'}`);
  await page.waitForFunction(() => window.andromeda, null, { timeout: 120000 });
  await page.evaluate(() => {
    const g = window.andromeda, w = g.world, draw = w.draw.bind(w), f = g.flight;
    w.autoScale = false; window.V = f.pos.constructor; document.head.insertAdjacentHTML('beforeend', '<style>.hud{display:none!important}</style>');
    window.run = async (secs, dt = 1 / 30) => { w.draw = () => {}; let n = 0; for (let t = 0; t < secs; t += dt) { g.step(dt); if (++n % 20 === 0 || w.pool.pending > 20 || g.locals.city?.busy) await new Promise((r) => setTimeout(r, 1)); } w.draw = draw; };
    window.see = async () => {
      document.querySelectorAll('.hud-banner.on').forEach((e) => e.classList.remove('on')); document.querySelectorAll('.hud-toast').forEach((e) => e.remove()); w.draw = () => {};
      const t0 = performance.now(); let n = 0; for (let i = 0; i < 1500 && performance.now() - t0 < 25e3; i++) { n = i; g.step(1e-4); await new Promise((r) => setTimeout(r, 4)); if (!w.pool.pending && !g.locals.city?.busy && i > 40) break; }
      g.fade = 1; w.draw = draw; const t1 = performance.now(); g.step(1e-4); window.pic = w.renderer.domElement.toDataURL('image/jpeg', 0.9);
      return { waited: [n, Math.round(t1 - t0), w.pool.pending, g.locals.city?.busy], drew: Math.round(performance.now() - t1), mode: g.mode, lamps: [w.pipe.exposure.toFixed(2), g.walker.on?.body?.dim?.toFixed(2), g.walker.on?.body?.lamps?.length, g.walker.on?.body?.lit.uLampN.value], street: (() => { let t = 0, d = 0, soup = 0, blocks = 0; const c = g.locals.city; if (!c) return null; for (const i of c.rings[0]?.tiles.values() ?? []) { blocks += 4; for (const m of i.group.children) { const n = m.geometry.index.count / 3 * (m.geometry.instanceCount && m.geometry.isInstancedBufferGeometry ? m.geometry.instanceCount : 1); t += n; d++; if (i.soup === m.geometry) soup += n; } } let trees = 0; for (const a of c.trees?.tiles.values() ?? []) for (const m of [a].flat()) { trees += m.count * m.geometry.index.count / 3; d++; } return { perBlock: Math.round(t / blocks), soup: Math.round(soup / blocks), trees: Math.round(trees / blocks), drawsPerTile: +(d / (blocks / 4)).toFixed(1), tiles: blocks / 4 }; })(), tris: w.renderer.info.render.triangles, calls: w.renderer.info.render.calls };
    };
    window.hour = (b, d, want) => { let best = 0, bm = 9; for (let i = 0; i < 90; i++) { w.spinPlanets(g.time + (i / 90) * b.def.day); const u = d.clone().normalize().applyQuaternion(b.quat).dot(b.sunDir); if (Math.abs(u - want) < bm) { bm = Math.abs(u - want); best = (i / 90) * b.def.day; } } g.time += best; w.spinPlanets(g.time); return bm; };
    // A camera held where `fixed` says, in planet axes: from, to, up.
    const place = w.place.bind(w), M4 = new (Object.getPrototypeOf(w.camera.matrixWorld).constructor)(), Q = w.camera.quaternion.clone();
    w.place = (p, q, ...r) => { if (!window.fixed) return place(p, q, ...r); const b = VIEWS.b, [a, t, u] = window.fixed, A = a.clone().applyQuaternion(b.quat), T = t.clone().applyQuaternion(b.quat); Q.setFromRotationMatrix(M4.lookAt(A, T, u.clone().applyQuaternion(b.quat))); return place(A.add(b.pos), Q, ...r); };
    g.start?.(true);
  });
  const go = async (name, fn, arg) => { const t = Date.now(); const r = await page.evaluate(fn, arg).catch((e) => `FAILED ${e.message.split('\n')[0]}`); console.log(name, JSON.stringify(r), `${((Date.now() - t) / 1000).toFixed(0)}s`); return r; };
  const sun = +(process.env.SUN ?? 0.45), views = (process.env.VIEW ?? 'street,air').split(',');
  for (const want of args.length ? args : ['clean']) {
    const at = await go(`land ${want}`, async ([want, sun, nth]) => {
      const { decodeAddress } = await import('/src/universe/galaxy.ts'), { FACTIONS } = await import('/src/universe/civ.ts'), g = andromeda, [style, world] = want.split('-');
      window.fixed = null; window.SKIP = nth; if (g.mode === 'foot') g.board();
      let m = null;
      const look = () => g.locals.marks.find((m) => (world ? !m.city && !m.station && m.body.terrain?.cityWorld : m.city) && FACTIONS[m.body.def.cities[0]?.faction ?? g.world.sys.civ.faction?.id ?? 1].style === style);
      const homes = g.save.places.map((p) => decodeAddress(p.address)); for (const n of homes) { g.arrive(n, -1); m = look(); if (m) break; }
      if (!m) for (const h of homes) { g.arrive(h, -1); await run(0.2); for (const n of g.deals.neighbours.slice(0, 14)) { g.arrive(n.star, -1); m = look(); if (m) break; } if (m) break; }
      if (!m) return 'no such city'; await run(1); m = look();
      hour(m.body, m.city ? new V(m.city.x, m.city.y, m.city.z) : g.ashore(m.body), sun);
      g.travel(m.key, 'appear'); await run(3); g.input.fake('KeyE', true); await run(0.05); g.input.fake('KeyE', false); await run(1);
      const b = g.walker.on.body, L = g.locals.city.layout, up = g.walker.pos.clone().normalize(), W = L.walks(up.x, up.y, up.z, 700, 200).filter((q) => q.length > 90);
      window.VIEWS = { b, up, W, L, size: m.city?.radius, heart: m.city && new V(m.city.x, m.city.y, m.city.z) }; g.save.third = g.walker.third = false; return [m.name, g.world.sys.star.name, g.mode, W.length, b.def.radius, m.city?.radius];
    }, [want, sun, +(process.env.NTH ?? 0)]);
    if (!Array.isArray(at)) continue;
    for (const v of views) {
      await go(v, async (v) => {
        const g = andromeda, w = g.walker, { b, W, up } = VIEWS, R = b.def.radius; window.fixed = null;
        // Stand inside the nearest square, park or yard, or face a row of shops.
        const KIND = { plaza: 'plaza', plaza2: 'plaza', over: 'plaza', park: 'park', shops: 'built', yard: 'built', corner: 'built' }[v];
        if (KIND) {
          const L = VIEWS.L, c = L.toCell(up.x, up.y, up.z), found = [];
          for (let i = -24; i <= 24; i++) for (let j = -24; j <= 24; j++) found.push([Math.hypot(i, j), i, j]);
          found.sort((a, b) => a[0] - b[0]); let o = null, skip = +(window.SKIP ?? 0) + (v === 'plaza2' ? 1 : 0);
          for (const [, i, j] of found) { const q = L.block(c.face, c.cx + i, c.cy + j); if (q?.kind === KIND && (KIND !== 'built' || q.density > 0.4 || i * i + j * j > 60) && skip-- <= 0) { o = q; break; } }
          if (!o) return `no ${KIND}`;
          const X = o.lu / 2, Z = o.lv / 2, [fx, fz, tx, tz, h, ty] = { plaza: [o.lot[0] + 6, o.lot[2] + 22, 10, 30, 1.8, 1], plaza2: [o.lot[1] - 6, o.lot[3] - 12, 0, 0, 1.8, 1.5], over: [o.lot[0] - 10, o.lot[2] - 10, 0, 0, 38, 0], park: [o.lot[0] + 16, o.lot[2] + 30, 10, 10, 1.8, 1.4], shops: [-20, o.lot[2] - 10.5, 6, o.lot[2], 1.8, 2.6], yard: [0, o.lot[2] + 20, 8, 60, 1.8, 1], corner: [o.lot[0] - 14, o.lot[2] - 14, 40, o.lot[2] + 6, 1.9, 3] }[v], T = L.terrain;
          const spot = (x, z, y) => { const d = L.at(o, x, z, [0, 0, 0]); return new V(...d).multiplyScalar(R + T.height(...d) + y); }, a = spot(fx, fz, 0.2), b2 = spot(tx, tz, ty), u = a.clone().normalize();
          w.pos.copy(a); w.enter(a.clone().applyQuaternion(b.quat).add(b.pos), b2.clone().sub(a).normalize().applyQuaternion(b.quat)); w.pos.copy(a); await run(1.5);
          window.fixed = [spot(fx, fz, h), b2, u]; await run(0.3); const look = L.look(o); return [o.cx, o.cy, look.temper, +look.lively.toFixed(2)];
        }
        const q = v === 'port' ? null : W[{ street: 30, road: 60, sky: 45, low: 80, air: 30, shop: 30, wall: 30, far: 30, high: 30 }[v] ?? 30] ?? W[0];
        const out = v === 'wild' && andromeda.world.nearest.terrain.cities.length ? up.clone().multiplyScalar(R).addScaledVector(new V(0, 1, 0).cross(up).normalize(), (VIEWS.size ?? 1200) * 2.4).normalize() : null;
        // A square or a park near where they landed, from its edge.
        const sq = v === 'square' ? await (async () => { const { dirToFace } = await import('/src/universe/cubesphere.ts'), L = VIEWS.L, c = dirToFace(up.x, up.y, up.z), cx = Math.floor((c.u + 1) * L.N / 2), cy = Math.floor((c.v + 1) * L.N / 2); let s = null, sd = 1e9; for (let i = -7; i <= 7; i++) for (let j = -7; j <= 7; j++) { const o = L.block(c.face, cx + i, cy + j); if (o && (o.kind === 'plaza' || o.kind === 'park') && i * i + j * j < sd) { sd = i * i + j * j; s = o; } } return s; })() : null;
        if (sq) { const at = (x, z) => { const p = VIEWS.L.at(sq, x, z, [0, 0, 0]), n = new V(...p); return n.multiplyScalar(R + b.heightAt(n)); }, a = at(sq.lot[0] * 0.8, sq.lot[2] * 0.6), m = at(0, 0), n = a.clone().normalize(); w.pos.copy(a).addScaledVector(n, 0.2); w.enter(w.pos.clone().applyQuaternion(b.quat).add(b.pos), m.clone().sub(a).applyQuaternion(b.quat)); w.pos.copy(a).addScaledVector(n, 0.2); await run(2); const p = a.clone().addScaledVector(n, 2.2); window.fixed = [p, m.clone().addScaledVector(n, 2), n]; await run(0.3); return [sq.kind]; }
        // Somebody playing, or somebody with a dog, from across the pavement.
        if (v === 'busker' || v === 'dog') { const S = g.locals.people.street, near = (a, p) => a.sort((x, y) => p(x).distanceTo(w.pos) - p(y).distanceTo(w.pos))[0]; for (let i = 0; i < 40 && !(v === 'dog' ? S.parties : S.near.flatMap((s) => s.scenes)).some((q) => (v === 'dog' ? q.pet : !q.dud && q.spots[0].plays)); i++) await run(0.2);
          const s = v === 'dog' ? near(S.parties.filter((q) => q.pet && q.who.length), (q) => q.p) : near(S.near.flatMap((s) => s.scenes).filter((q) => q.spots[0].plays && !q.dud), (q) => q.at); if (!s) return 'nobody'; const c = (v === 'dog' ? s.p : s.at).clone(), n = c.clone().normalize(), e = new V(0, 1, 0).cross(n).normalize(); w.pos.copy(c).addScaledVector(e, 24).addScaledVector(n, 0.3); await run(3);
          const at = v === 'dog' ? s.p.clone() : s.who?.[0]?.p ?? c, fd = v === 'dog' ? s.dir.clone() : s.who?.[0]?.face ?? e, side = fd.clone().cross(n), p = at.clone().addScaledVector(fd, 4.2).addScaledVector(side, 2.6).addScaledVector(n, 1.5); window.fixed = [p, at.clone().addScaledVector(n, 0.9), n]; await run(0.05); return [s.who?.length]; }
        // Beside the elevated line, if there is one.
        if (v === 'rail') { const { dirToFace, faceDir } = await import('/src/universe/cubesphere.ts'), L = VIEWS.L, T = g.locals.city.traffic, c = dirToFace(up.x, up.y, up.z), P = [(c.u + 1) * L.N / 2, (c.v + 1) * L.N / 2].map(Math.floor); let best = null, bd = 1e9;
          for (const ax of [0, 1]) for (let l = P[ax] - 14; l <= P[ax] + 14; l++) if (l % 8 === 0 && T.railed(c.face, ax, l)) for (let k = P[1 - ax] - 8; k <= P[1 - ax] + 8; k++) { const run = T.stretch(c.face, ax, l, k); if (!run || run[1] - run[0] < 4 || k <= run[0] || k >= run[1]) continue; const d = Math.abs(l - P[ax]) + Math.abs(k - P[1 - ax]); if (d < bd) { bd = d; best = [ax, l, k]; } }
          if (!best) return 'no line'; const [ax, l, k] = best, at = (x, y) => { const n = new V(...faceDir(c.face, (ax ? y : x) * 2 / L.N - 1, (ax ? x : y) * 2 / L.N - 1, [0, 0, 0])); return n.multiplyScalar(R + b.heightAt(n)); }, a = at(l + 0.085, k + 0.2), m = at(l + 0.02, k + 1), n = a.clone().normalize();
          w.pos.copy(a).addScaledVector(n, 0.2); w.enter(w.pos.clone().applyQuaternion(b.quat).add(b.pos), m.clone().sub(a).applyQuaternion(b.quat)); w.pos.copy(a).addScaledVector(n, 0.2); await run(4); const p = a.clone().addScaledVector(n, 2.2); window.fixed = [p, m.clone().addScaledVector(n, 16), n]; await run(0.3); return best; }
        const pos = out ? out.multiplyScalar(R + b.heightAt(out)) : q ? new V(...q.dir).multiplyScalar(R + q.h) : w.pos.clone(), u = pos.clone().normalize(), along = q ? new V(...q.along) : new V(0, 1, 0).cross(u).normalize(), side = u.clone().cross(along);
        if (q) pos.addScaledVector(along, 12);
        if (v === 'road') pos.addScaledVector(side, -7);
        const near = v === 'shop' || v === 'wall'; if (near) pos.addScaledVector(side, -4); // Stand in the road and face the houses.
        const lift = { air: 260, low: 60, far: 420, high: 1500, heart: 150 }[v] ?? 0, look = along.clone().addScaledVector(u, { sky: 0.7, air: -0.35, low: -0.12, street: 0.12, road: 0.1 }[v] ?? 0.05);
        // The whole town from outside, or its tallest building from a few streets away.
        if (v === 'far' || v === 'high' || v === 'heart') { const c = VIEWS.heart ?? up, o = v === 'far' ? 3200 : v === 'high' ? 2200 : 520; u.copy(c); along.addScaledVector(u, -along.dot(u)).normalize(); pos.copy(c).multiplyScalar(R + b.terrain.height(c.x, c.y, c.z)).addScaledVector(along, -o); look.copy(along).multiplyScalar(o).addScaledVector(u, v === 'far' ? -300 : v === 'high' ? -1400 : 0).normalize(); }
        if (near) look.copy(along).multiplyScalar(0.55).addScaledVector(side, 1).addScaledVector(u, v === 'wall' ? 0.65 : 0.08);
        w.pos.copy(pos).addScaledVector(u, 0.2); w.enter(w.pos.clone().applyQuaternion(b.quat).add(b.pos), look.clone().applyQuaternion(b.quat)); w.pos.copy(pos).addScaledVector(u, 0.2); await run(1.5);
        if (lift || near || v === 'road' || v === 'street' || v === 'sky' || v === 'wild') { const p = pos.clone().addScaledVector(u, lift || 1.8); window.fixed = [p, p.clone().add(look.multiplyScalar(100)), u]; await run(0.3); }
        return [q?.length, +(g.focus().length?.() ?? 0)];
      }, v);
      if (process.env.EVAL) console.log('eval', JSON.stringify(await page.evaluate(process.env.EVAL).catch((e) => e.message)));
      console.log(v, JSON.stringify(await page.evaluate(() => see()).catch((e) => e.message)));
      writeFileSync(`${process.env.SHOTS ?? 'shots'}/${want}-${v}${process.env.TAG ?? ''}.jpg`, Buffer.from((await page.evaluate(() => pic)).split(',')[1], 'base64'));
    }
  }
};

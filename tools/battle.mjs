// Fights, on the station test page. Run a dev server, then: SHOTS=shots node tools/shot.mjs tools/battle.mjs [part ...]
// Parts: duel fleet boom safe day arms guns hulls
export default async (page, shot, base, args) => {
  const part = (p) => !args.length || args.includes(p);
  await page.routeWebSocket(/.*/, () => {});
  await page.goto(`${base.replace(/\/$/, '')}/tools/dev/station.html`);
  await page.waitForFunction(() => window.dev);
  const go = async (name, fn, arg, pic = true) => { console.log(name, JSON.stringify(await page.evaluate(fn, arg))); if (pic) await shot(name); };
  await page.evaluate(async () => {
    const { Ordnance } = await import('/src/render/ordnance.ts'), { leadPoint } = await import('/src/render/traffic-war.ts'), { WEAPONS } = await import('/src/universe/arms.ts');
    const V = dev.THREE.Vector3, W = dev.W, Q = dev.THREE.Quaternion;
    let time = 100;
    window.V3 = V; window.WEAPONS = WEAPONS;
    dev.capital(0); dev.station(0);
    /** Moves the test somewhere, with fresh traffic. Stations keep still, so by default it is out in the open beyond one. */
    window.scene = (at, vel = new V()) => {
      dev.me.copy(at); dev.mv.copy(vel); dev.traffic();
      window.ord?.dispose(); window.ord = new Ordnance(W);
      const tr = dev.tr; tr.ordnance = ord;
      window.me = Object.assign(tr.player, { pos: at.clone(), vel: vel.clone(), radius: 10, side: -2, alive: true, at: new Q(), half: new V(9, 5, 12), hull: 120, shield: 100, took: 0, hits: 0, quiet: 9 });
      window.log = { kills: [], shots: 0, landed: 0, rough: [] };
      ord.onHit = (t, d, p, s) => {
        if (t === me) { me.took += d; me.hits++; me.quiet = 0; if (me.shield > 0) ord.shieldHit(me, p, 0.7); else ord.hullHit(p, me.vel); const k = Math.min(me.shield, d); me.shield -= k; me.hull -= d - k; if (me.hull <= 0 && !log.died) log.died = log.t; }
        else { if (s.by === 'player') log.landed++; tr.hurt(t.id, d, s.by, p); }
      };
      tr.onKill = (v, by) => log.kills.push([v.kind, v.title, by, +(log.t ?? 0).toFixed(1)]);
      tr.onProvoke = (v) => log.rough.push(v.kind);
      log.t = 0;
    };
    /** Steps the world. `pilot` may change me.at and me.vel first. */
    window.run = (secs, dt = 1 / 30, pilot = null) => {
      let sum = 0, worst = 0, n = 0, o = 0;
      for (let t = 0; t < secs; t += dt) {
        time += dt; log.t += dt; W.spinPlanets(time);
        me.quiet += dt; if (me.quiet > 6) me.shield = Math.min(100, me.shield + 8 * dt);
        if (pilot) pilot(dt);
        me.pos.addScaledVector(me.vel, dt); dev.eye.copy(me.pos); dev.me.copy(me.pos); dev.mv.copy(me.vel);
        const a = performance.now(); dev.tr.update(dt, time, me.pos, me.vel); const b = performance.now(); ord.update(dt, time, [me, ...dev.tr.bodies()], dev.eye); const c = performance.now();
        sum += c - a; o += c - b; worst = Math.max(worst, c - a); n++;
      }
      return { cpu: +(sum / n).toFixed(2), shots: +(o / n).toFixed(2), worst: +worst.toFixed(1) };
    };
    window.see = async (from, to, fov = 62, up) => {
      W.camera.fov = fov; W.camera.updateProjectionMatrix(); dev.look(from, to, up); W.nearest = W.findNearest(from);
      for (let i = 0; i < 200; i++) { W.place(dev.eye, dev.quat, dev.eye, i ? 0 : 0); if (!W.pool.pending && i > 2) break; await new Promise((r) => setTimeout(r, 20)); }
      W.place(dev.eye, dev.quat, dev.eye, 0); dev.tr.update(0, time, me.pos, me.vel); ord.update(0, time, [me, ...dev.tr.bodies()], dev.eye); dev.st?.update(0, time, dev.eye); W.place(dev.eye, dev.quat, dev.eye, 0); W.draw();
      W.renderer.getContext().readPixels(0, 0, 1, 1, 6408, 5121, new Uint8Array(4));
      return { calls: W.renderer.info.render.calls, tris: W.renderer.info.render.triangles, ...ord.load };
    };
    /** Somebody with ordinary hands: turns at a fixed rate, leads the nearest enemy, shoots when it looks about right. */
    window.hands = (skill = 0.02) => {
      const nose = new V(0, 0, -1).applyQuaternion(me.at), want = new V(), aim = new V(), w = WEAPONS[0]; let cool = 0, wob = new V(), next = 0;
      return (dt) => {
        const foe = dev.tr.contacts.filter((c) => c.hostile).sort((a, b) => a.pos.distanceTo(me.pos) - b.pos.distanceTo(me.pos))[0];
        if ((next -= dt) < 0) { next = 0.5; wob.randomDirection().multiplyScalar(skill); }
        if (foe) { leadPoint(me.pos, me.vel, foe.pos, foe.vel, w.speed, aim); want.copy(aim).sub(me.pos).normalize().add(wob).normalize(); const o = nose.angleTo(want); if (o > 1e-4) nose.lerp(want, Math.min(1, (1.3 * dt) / o)).normalize(); }
        me.at.setFromRotationMatrix(new dev.THREE.Matrix4().lookAt(new V(), nose, new V(0, 1, 0)));
        me.vel.lerp(want.copy(nose).multiplyScalar(130), Math.min(1, dt * 1.4));
        cool -= dt;
        if (foe && cool <= 0 && foe.pos.distanceTo(me.pos) < 1500 && want.copy(aim).sub(me.pos).normalize().dot(nose) > 0.997) { cool = 1 / w.rate; for (const x of [-2.4, 2.4]) { log.shots++; ord.fire({ by: 'player', side: -2, kind: 'pulse', pos: new V(x, -0.6, -6).applyQuaternion(me.at).add(me.pos), vel: me.vel, dir: aim.clone().sub(me.pos).normalize().lerp(nose, 0.6), damage: w.damage, range: w.range, speed: w.speed, css: '#7fd0ff' }); } }
      };
    };
    window.open = (k = 1) => dev.st.pos.clone().add(new V(-42e3 * k, 21e3, 30e3));
    window.foes = () => dev.tr.contacts.filter((c) => c.hostile);
  });
  if (part('hulls')) for (const [name, cls, facs, gap, cam] of [['h-pirates', 'interceptor', [100], 30, [11, 8, 21]], ['h-gunships', 'gunship', [1, 100, 3], 44, [40, 24, 96]], ['h-warships', 'capital', [100, 1], 620, [500, 330, 900]]])
    await go(name, async ([cls, facs, gap, cam]) => { dev.home.copy(open()); const i = dev.hulls(cls, facs, gap, cls === 'capital' ? 1 : 0); const s = new V3().copy(dev.home).normalize().negate(), side = new V3(0, 1, 0).cross(s).normalize(); dev.look(dev.home.clone().addScaledVector(s, cam[2]).addScaledVector(side, cam[0]).add(new V3(0, cam[1], 0)), dev.home); return [i, await dev.draw()]; }, [cls, facs, gap, cam]);
  await page.evaluate(() => { dev.hulls('shuttle', [], 1); });
  if (part('duel')) {
    // How long does a raider last, how much do three of them do to somebody flying straight, and to somebody fighting back?
    await go('duel-one', () => {
      const out = [];
      for (let i = 0; i < 6; i++) { scene(open()); run(0.5); dev.tr.raise({ faction: 100, classes: ['interceptor'], at: me.pos.clone().add(new V3(0, 200, -2200)), against: 'player', wanted: 500 }); const f = hands(); let first = 0, dealt = 0; for (let t = 0; t < 90 && !log.kills.length; t += 0.5) { run(0.5, 1 / 30, f); if (!first && log.landed) first = log.t; } out.push({ kill: log.kills[0]?.[3], since: +(log.t - first).toFixed(1), hitRate: +(log.landed / log.shots).toFixed(2), firing: +(log.shots / 10).toFixed(1), took: me.took | 0 }); }
      return out;
    }, null, false);
    await go('duel-steady', () => {
      const out = [];
      for (const n of [1, 2, 3, 3]) { scene(open()); run(0.5); me.vel.set(40, 0, -140); let fired = 0; const fire = ord.fire.bind(ord); ord.fire = (s) => { if (s.side === 100) fired++; fire(s); }; dev.tr.raise({ faction: 100, classes: Array(n).fill('interceptor'), at: me.pos.clone().add(new V3(0, 200, -2500)), against: 'player' }); let half = 0; run(60, 1 / 30, () => { if (!half && me.took > 110) half = log.t; }); out.push({ n, fired, hits: me.hits, rate: +(me.hits / fired).toFixed(2), took: me.took | 0, died: log.died ?? null, half }); }
      return out;
    }, null, false);
    await go('duel-fight', () => { const out = []; for (let i = 0; i < 4; i++) { scene(open()); run(0.5); dev.tr.raise({ faction: 100, classes: ['interceptor', 'interceptor', 'interceptor'], at: me.pos.clone().add(new V3(600, 300, -2500)), against: 'player' }); const f = hands(); for (let t = 0; t < 120 && log.kills.length < 3 && !log.died; t++) run(1, 1 / 30, f); out.push([log.kills.length, log.t | 0, me.took | 0, log.died ?? 'alive']); } return out; }, null, false);
    await go('duel', async () => {
      scene(open()); run(0.5); dev.tr.raise({ faction: 100, classes: ['interceptor', 'interceptor', 'gunship'], at: me.pos.clone().add(new V3(0, 200, -1500)), against: 'player' }); const f = hands();
      let c; for (let i = 0; i < 900; i++) { run(1 / 30, 1 / 30, f); c = foes().sort((a, b) => a.pos.distanceTo(me.pos) - b.pos.distanceTo(me.pos))[0]; if (c && i > 60 && c.pos.distanceTo(me.pos) < 420 && ord.load.bolts > 3 && ord.load.ripples) break; }
      const n = new V3(0, 0, -1).applyQuaternion(me.at); return [log.t, await see(me.pos.clone().addScaledVector(n, -30).add(new V3(0, 9, 0)), c.pos.clone().lerp(me.pos.clone().addScaledVector(n, 200), 0.4))];
    });
    await go('raider', async () => { const c = foes().find((q) => q.cls === 'interceptor') ?? foes()[0]; const v = c.vel.clone().normalize(), s = new V3().copy(c.pos).normalize().negate(); return see(c.pos.clone().addScaledVector(s, 32).addScaledVector(v, 24).add(new V3(0, 10, 0)), c.pos); });
  }
  if (part('fleet')) {
    await go('fleet', async () => {
      const at = open(1.3); scene(at.clone().add(new V3(0, 900, 5200))); run(0.5);
      const t0 = performance.now(), k = window.war = dev.tr.skirmish(1, 2, at, 3), built = performance.now() - t0;
      window.mid = at; dev.eye.copy(me.pos);
      const r = run(26); let i = 0; while (i++ < 240 && !(ord.load.rays > 1)) run(1 / 30, 1 / 30); run(1.1, 1 / 30);
      const caps = dev.tr.contacts.filter((c) => c.cls === 'capital'); window.caps = caps;
      return [built | 0, r, k.left(), k.over(), caps.map((c) => [c.kind, c.hull | 0, c.shield | 0, c.pos.distanceTo(at) | 0]), await see(at.clone().add(new V3(500, 1300, 4300)), at, 52)];
    });
    await go('fleet-close', async () => { const c = caps[0], s = new V3().copy(c.pos).normalize().negate(), foe = caps.find((q) => q.side !== c.side); const away = c.pos.clone().sub(foe.pos).normalize(); let i = 0; while (i++ < 500 && !(ord.load.rays > 0)) run(1 / 30, 1 / 30); run(1.15, 1 / 30); return see(c.pos.clone().addScaledVector(away, 900).addScaledVector(s, 500).add(new V3(0, 420, 0)), c.pos.clone().lerp(foe.pos, 0.35), 60); });
    await go('fleet-end', () => { const t = [], r = []; for (let i = 0; i < 40 && war.over() === null; i++) { r.push(run(10, 1 / 20)); t.push(war.left().join('/')); } return [log.t | 0, war.over(), t.join(' '), r.reduce((a, b) => (a.cpu > b.cpu ? a : b)), log.kills.length]; }, null, false);
    await go('fleet-side', () => { scene(open()); run(0.5); const at = me.pos.clone().add(new V3(0, 0, -3000)), k = dev.tr.skirmish(0, 3, at, 2); run(4); const v = dev.tr.contacts.find((c) => c.side === 3 && c.cls === 'gunship'); for (let i = 0; i < 4; i++) dev.tr.hurt(v.id, 7, 'player'); run(1); return { enemies: foes().map((c) => c.side), rough: log.rough, ids: k.ids.length }; }, null, false);
  }
  if (part('boom')) {
    await go('boom-0', async () => {
      scene(open()); run(0.5); const p = me.pos.clone().add(new V3(0, 0, -110)); window.bp = p;
      ord.explode(p, new V3(20, 0, 0), 14); run(0.12); return see(me.pos, p);
    });
    for (const [i, t] of [[1, 0.35], [2, 0.9]]) await go(`boom-${i}`, async (t) => { run(t); return see(me.pos, bp); }, t);
    await go('boom-shield', async () => {
      scene(open()); run(0.5); const [c] = dev.tr.raise({ faction: 100, classes: ['gunship'], at: me.pos.clone().add(new V3(0, 0, -120)), from: 'here', against: null }); run(0.05); window.gs = c;
      const s = new V3().copy(c.pos).normalize().negate(), p = c.pos.clone().addScaledVector(s, 70).addScaledVector(c.vel.clone().normalize(), 48).add(new V3(0, 22, 0)); window.gp = p;
      for (const o of [[0, 6, 12], [14, 2, -6]]) dev.tr.hurt(c.id, 7, 'player', c.pos.clone().addScaledVector(s, 12).add(new V3(...o))); run(0.14); return see(p.add(c.vel.clone().multiplyScalar(0.14)), c.pos, 50);
    });
    await go('boom-gunship', async () => { const c = gs, at = c.pos.clone(); dev.tr.hurt(c.id, 2000, 'player', at.clone()); run(1.1); return see(at.clone().add(gp.clone().sub(at).multiplyScalar(2.2)), at.addScaledVector(c.vel, 1.1), 50); });
    await go('cap-0', async () => {
      scene(open()); run(0.5); const [c] = dev.tr.raise({ faction: 1, classes: ['capital'], at: me.pos.clone().add(new V3(0, 0, -1800)), from: 'here', against: null }); run(0.2); window.cp = c;
      const s = new V3().copy(c.pos).normalize().negate(), v = c.vel.clone().normalize(), side = new V3(0, 1, 0).cross(v).normalize(); if (side.dot(s) < 0) side.negate();
      window.from = () => c.pos.clone().addScaledVector(side, 1150).addScaledVector(v, 420).add(new V3(0, 380, 0)); c.vel.multiplyScalar(0.4);
      dev.tr.hurt(c.id, 9e4, 'player', c.pos.clone()); run(2.6); return see(from(), c.pos);
    });
    for (const [i, t] of [[1, 1.25], [2, 1.6], [3, 4], [4, 9]]) await go(`cap-${i}`, async (t) => { run(t); return see(from(), cp.pos); }, t);
  }
  if (part('arms')) await go('arms', async () => {
    // One of everything at a gunship that does not mind, then a bounty who waits to be found.
    scene(open()); run(0.5); const [c] = dev.tr.raise({ faction: 100, classes: ['gunship'], at: me.pos.clone().add(new V3(0, 0, -420)), from: 'here', against: null }); c.hullMax = c.hull = 1e6; run(0.1);
    const got = {}; const hit = ord.onHit; ord.onHit = (t, d, p, s) => { got[s.kind] = +((got[s.kind] ?? 0) + d).toFixed(1); hit(t, d, p, s); };
    const at = c.pos.clone(), keep = () => { c.pos.copy(at); c.p.copy(at); c.v.set(0, 0, 0); };
    let n = 0; const fire = (kind, x, y, o) => { const pos = me.pos.clone().add(new V3(x, y, -10)); ord.fire({ by: 'player', side: -2, kind, pos, vel: me.vel, dir: at.clone().sub(pos).normalize(), damage: 10, range: 3000, speed: 1000, target: c, gun: 0, ...o }); };
    const pilot = () => { keep(); if (n % 6 === 0) fire('pulse', -14, 0, { css: '#7fd0ff' }); if (n % 14 === 0) fire('cannon', 16, 3, { speed: 1300 }); if (n % 12 === 0) fire('flak', -22, 14, { speed: 600 }); if (n % 3 === 0) fire('beam', 5, -9, { gun: 1 }); if (n % 34 === 0) fire('missile', 26, 10, { speed: 330, dir: new V3(0.5, 0.45, -1) }); n++; };
    run(2.6, 1 / 30, pilot); const pic = await see(me.pos.clone().add(new V3(8, 14, 22)), at, 48);
    scene(open()); run(0.5); const spot = me.pos.clone().add(new V3(0, 0, -9000)), [w] = dev.tr.raise({ faction: 100, classes: ['interceptor'], at: spot, hold: true, against: 'player', wanted: 1200 }); run(40, 1 / 20);
    const waits = [w.fight.mode, w.pos.distanceTo(spot) | 0]; me.pos.add(new V3(0, 0, -6000)); run(6); return [got, w.title, waits, w.fight.mode, pic];
  });
  if (part('guns')) {
    // Every gun in the shop at a small, patient crowd: what lands, on how many, and how it looks at its best.
    const at = { pulse: 1, cannon: 1, beam: 1, flak: 1.2, gatling: 1, mortar: 1.25, arc: 0.55, swarm: 0.62, mine: 1.7, well: 2.4, nova: 0.12 };
    for (const id of Object.keys(at).filter((k) => !args.some((q) => q in at) || args.includes(k))) await go(`gun-${id}`, async ([id, when]) => {
      scene(open()); run(0.3); const w = WEAPONS.find((q) => q.id === id), sum = {}, pals = dev.tr.raise({ faction: 100, classes: Array(6).fill('interceptor'), at: me.pos.clone().add(new V3(0, 0, -620)), from: 'here', against: null });
      const spots = pals.map((c, i) => me.pos.clone().add(new V3((i % 3 - 1) * 110, Math.floor(i / 3) * 90 - 40, -560 - i * 45))); pals.forEach((c, i) => { c.pos.copy(spots[i]); c.p.copy(spots[i]); c.v.set(0, 0, 0); c.vel.set(0, 0, 0); c.hullMax = c.hull = 1e6; });
      const hit = ord.onHit; ord.onHit = (t, d, p, s) => { sum[t.id] = (sum[t.id] ?? 0) + d; hit(t, d, p, s); };
      let next = 0, gun = 0; const T = 0.9 * when; const shots = w.salvo ? w.salvo : 1; let left = when;
      const pilot = (dt) => {
        if (id !== 'well' && id !== 'swarm' && id !== 'mortar') for (const [i, c] of pals.entries()) { c.pos.copy(spots[i]); c.p.copy(spots[i]); c.v.set(0, 0, 0); c.vel.set(0, 0, 0); }
        next -= dt;
        while (next <= 0) {
          next += 1 / (w.rate * (w.single ? 1 : 2));
          for (let k = 0; k < shots; k++) {
            const side = gun++ % 2 ? 1 : -1, pos = me.pos.clone().add(new V3(side * 4, -3, -8)), mark = pals[id === 'swarm' ? k % 6 : 1], dir = mark.pos.clone().sub(pos).normalize();
            if (id === 'swarm') dir.set(Math.cos(k * 0.785) * 0.5, Math.sin(k * 0.785) * 0.42, -1).normalize();
            if (id === 'mine') pos.copy(spots[1]).add(new V3(-90, 40, 330));
            ord.fire({ by: 'player', side: -2, kind: id, pos, vel: me.vel, dir, damage: w.damage, range: w.range, speed: w.speed, splash: w.splash, target: mark, gun: gun % 2, css: { gatling: '#ffd36b', mortar: '#6dff8f', arc: '#b79bff', swarm: '#ffc08a', nova: '#9fe4ff', well: '#a274ff', mine: '#ff6d5a' }[id] ?? '#7fd0ff' });
          }
        }
      };
      run(when, 1 / 30, pilot); const pic = await see(me.pos.clone().add(new V3(14, 16, 34)), spots[1], 40);
      const drawn = pals.map((c, i) => c.pos.distanceTo(spots[i]) | 0); run(5, 1 / 30); return { hurt: Object.values(sum).map(Math.round), drawn, bolts: ord.load.bolts, pic };
    }, [id, at[id]]);
  }
  if (part('safe')) await go('safe', () => {
    // Ordinary traffic with nobody hostile: same crowd, nobody fighting, nobody shooting.
    scene(dev.st.toWorld(new V3(-300 * dev.st.side, 700, 4200), new V3())); let fired = 0; const fire = ord.fire.bind(ord); ord.fire = (s) => { fired++; fire(s); };
    const r = run(90, 1 / 20), jobs = {}; for (const c of dev.tr.contacts) jobs[c.job] = (jobs[c.job] ?? 0) + 1;
    const hot = dev.tr.contacts.filter((c) => c.hostile || c.fight || c.hull < c.hullMax).length;
    // Then three pirates turn up by the front door: who comes?
    const p = me.pos.clone().add(new V3(0, 600, 2500)); dev.tr.raise({ faction: 100, classes: ['interceptor', 'interceptor', 'interceptor'], at: p, against: 'player' }); const f = run(40, 1 / 30);
    const helpers = dev.tr.contacts.filter((c) => c.fight && c.side >= 0 && c.side < 100).length, state = { helpers, kills: log.kills, took: me.took | 0 };
    dev.tr.calm(); run(30, 1 / 20); const after = dev.tr.contacts.filter((c) => c.hostile).length;
    // And what happens to somebody who shoots a freighter?
    const v = dev.tr.contacts.find((c) => c.rail && c.cls !== 'interceptor') ?? dev.tr.contacts.find((c) => c.role === 'freight' && c.job !== 'moored'); log.rough = []; dev.tr.hurt(v.id, 10, 'player'); const slip = v.hostile; dev.tr.hurt(v.id, 10, 'player'); dev.tr.hurt(v.id, 10, 'player'); run(20);
    return { calm: r, n: Object.values(jobs).reduce((a, b) => a + b, 0), jobs, fired, hot, fight: f, state, after, crime: [v.kind, slip, v.job, v.fight?.mode, foes().map((c) => c.kind), log.rough] };
  }, null, false);
  if (part('day')) await go('day', async () => {
    // Low over a city world in daylight: colours have to hold up against the sky, and nobody may fly through a hill.
    const p = dev.W.planets.find((q) => q.def.type === 'city') ?? dev.W.planets[0], d = p.sunDir.clone().add(new V3(0.4, 0.5, 0)).normalize(), l = d.clone().applyQuaternion(p.quat.clone().invert()), h = p.def.radius + p.terrain.height(l.x, l.y, l.z) + 1500;
    dev.W.nearest = p; scene(p.pos.clone().addScaledVector(d, h)); const place = () => { me.pos.copy(l).multiplyScalar(h).applyQuaternion(p.quat).add(p.pos); }; run(0.5, 1 / 30, place);
    const up = () => l.clone().applyQuaternion(p.quat), e = new V3(0, 1, 0).cross(up()).normalize();
    dev.tr.raise({ faction: 100, classes: ['interceptor', 'interceptor', 'gunship'], at: me.pos.clone().addScaledVector(e, 1800).addScaledVector(up(), 200), against: 'player' });
    let low = 1e9; const dip = () => { place(); for (const c of foes()) { const q = c.pos.clone().sub(p.pos).applyQuaternion(p.quat.clone().invert()), r = q.length(); q.divideScalar(r); low = Math.min(low, r - p.def.radius - p.terrain.height(q.x, q.y, q.z)); } };
    run(25, 1 / 30, dip); let c; for (let i = 0; i < 600; i++) { run(1 / 30, 1 / 30, dip); c = foes().sort((a, b) => a.pos.distanceTo(me.pos) - b.pos.distanceTo(me.pos))[0]; if (c && c.pos.distanceTo(me.pos) < 700 && ord.load.bolts > 2) break; }
    const s = c.pos.clone().sub(me.pos).normalize(); for (let i = 0; i < 4; i++) ord.fire({ by: 'player', side: -2, kind: i > 1 ? 'cannon' : 'pulse', pos: me.pos.clone().addScaledVector(up(), i * 4 - 8), vel: me.vel, dir: s, damage: 1, range: 3000, speed: 900, css: '#7fd0ff' });
    ord.explode(c.pos.clone().addScaledVector(up(), 60), c.vel, 16); run(0.24, 1 / 30, dip); return [low | 0, me.hits, await see(me.pos.clone().addScaledVector(s, -30).addScaledVector(up(), 10), c.pos, 55, up())];
  });
};

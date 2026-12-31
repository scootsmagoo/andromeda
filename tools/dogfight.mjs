// Measures the shooting, rather than admiring it: do the marks tell the truth, does the target stay put, how long from finger to bang.
// Run a dev server, then: SHOTS=shots node tools/shot.mjs tools/dogfight.mjs [part ...]   Parts: guns marks camera hull lock swap pick finger duel look seats
export default async (page, shot, base, args) => {
  const part = (p) => (args.length ? args.includes(p) : p !== 'look' && p !== 'seats');
  page.on('pageerror', (e) => console.log('PAGE ERROR', e.stack ?? e.message));
  await page.routeWebSocket(/.*/, () => {});
  await page.goto(`${base}/?manual&quality=low`);
  await page.waitForFunction(() => window.andromeda, null, { timeout: 120000 });
  await page.evaluate(() => {
    const g = window.andromeda, w = g.world, draw = w.draw.bind(w), f = g.flight, C = g.combat, i = g.input, V = f.pos.constructor, Q = f.quat.constructor, R2D = 180 / Math.PI;
    w.autoScale = false;
    // The same dice every time, or nothing can be compared with anything.
    window.seed = (n) => { let s = n >>> 0; Math.random = () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
    window.run = async (secs, dt = 1 / 30, each) => { w.draw = () => {}; let n = 0; for (let t = 0; t < secs - 1e-6; t += dt) { each?.(g, t); g.step(dt); if (++n % 20 === 0 || w.pool.pending > 20 || g.locals.city?.busy) await new Promise((r) => setTimeout(r, 1)); } return n; };
    window.see = async () => { document.querySelectorAll('.hud-banner.on').forEach((e) => e.classList.remove('on')); w.draw = () => {}; for (let k = 0; k < 250; k++) { g.step(1e-4); await new Promise((r) => setTimeout(r, 4)); if (!w.pool.pending && !g.locals.city?.busy && k > 20) break; } w.draw = draw; g.fade = 1; g.step(1e-4); w.renderer.getContext().finish(); };
    window.until = async (cond, max = 60, each, dt = 1 / 30) => { let t = 0; while (!cond(g) && t < max) { await window.run(dt, dt, each); t += dt; } return cond(g) ? +t.toFixed(2) : `gave up after ${t.toFixed(0)}`; };
    window.tap = async (c) => { i.fake(c, true); await window.run(0.04); i.fake(c, false); };
    window.ace = () => {
      if (g.mode !== 'ship' || !C.foe) { i.fake('Mouse0', false); i.stick.x = i.stick.y = 0; return; }
      const to = (C.leads ? C.lead : C.foe.pos).clone().sub(f.pos), d = to.length(), l = to.applyQuaternion(f.quat.clone().invert()).normalize();
      const yaw = Math.atan2(l.x, -l.z), up = Math.atan2(l.y, Math.hypot(l.x, l.z)), c = (v) => Math.max(-1, Math.min(1, v));
      i.stick.x = c(yaw * 2.2); i.stick.y = c(-up * 2.2);
      i.fake('Mouse0', d < 2400 && Math.hypot(yaw, up) < 0.13);
      f.throttle = d > 900 ? 1 : 0.45;
    };
    window.trail = () => { ace(); i.fake('Mouse0', false); };
    window.ring = async (classes, far, o = {}) => {
      const t = g.locals.traffic, fit = g.deals.fitout, n = w.nearest;
      for (const c of ['Mouse0', 'KeyR', 'KeyY']) i.fake(c, false); i.stick.x = i.stick.y = 0;
      if (g.talk.isOpen) await tap('Escape');
      t.clear?.(); for (const c of [...t.contacts]) t.remove(c.id);
      f.place(n.pos.clone().addScaledVector(n.sunDir, n.def.radius * 3.2).add(new V(0, n.def.radius, 0)), n.pos); f.vel.set(0, 0, -200).applyQuaternion(f.quat); f.throttle = 0.3; f.auto = false;
      fit.hull = 1; fit.missiles = g.deals.stats.missiles; C.clear(); C.rest(); g.gunnery.salvage.clear(); g.trouble.rest();
      if (classes.length) t.raise({ faction: 100, classes, at: new V(o.x ?? 0, o.y ?? 0, -far).applyQuaternion(f.quat).add(f.pos), from: 'here', against: 'player', skill: o.skill ?? [1, 1], hold: o.hold });
      await run(0.1);
    };
    /** Somebody made of nothing who flies exactly as told, among the things that can be aimed at. */
    window.dummy = (id, pos, vel = new V(), o = {}) => ({ id, name: id, kind: 'Target', pos, vel, radius: 11, side: 100, hull: 1e9, hullMax: 1e9, shield: 0, shieldMax: 0, hostile: true, ...o });
    window.stage = (list) => { if (list) g.doom.foes = () => list; else delete g.doom.foes; };
    window.view = (inside) => { g.ship.cockpit = inside; };
    const m = w.camera;
    /** Where a point in space is on the screen, pixels, measured at 1600 by 900 whatever the window is. */
    window.px = (p) => { const v = p.clone().sub(w.camPos).applyQuaternion(m.quaternion.clone().invert()), ty = Math.tan((m.fov * Math.PI) / 360); return { x: 800 + (v.x / -v.z / ty) * 450, y: 450 - (v.y / -v.z / ty) * 450, front: v.z < 0 }; };
    window.face = (dir, up = new V(0, 1, 0)) => { const z = dir.clone().negate().normalize(), x = up.clone().cross(z).normalize(); return new Q().setFromRotationMatrix(m.matrix.clone().makeBasis(x, z.clone().cross(x), z)); };
    Object.assign(window, { V, Q, R2D, seed0: seed(7) });
  });
  const go = async (label, fn, arg) => { const r = await page.evaluate(fn, arg); console.log(label, JSON.stringify(r)); return r; };
  const see = async (name) => { await page.evaluate(() => see()); await shot(name); };
  let bad = 0;
  const ok = (what, yes) => { if (!yes) bad++; console.log(yes ? '  ok  ' : '  BAD ', what); };
  await page.evaluate(() => run(1));
  await page.click('#launch');
  await page.evaluate(() => run(3));

  if (part('guns')) {
    // Straight at the guns, without the game round them: a mark that crosses at a steady speed, or weaves, and a nose held so many degrees off the lead.
    const r = await page.evaluate(async () => {
      const g = andromeda, f = g.flight, C = g.combat, fit = g.deals.fitout, craft = g.ship, dt = 1 / 30, out = {};
      await ring([], 1000); const was = C.ord.onHit, fire = C.ord.fire, keep = [...fit.weapons], held = fit.weapon, home = f.pos.clone();
      const shots = []; C.ord.fire = function (s) { if (s.by === 'player') { s = { ...s, tag: { on: C.onIt, hit: 0 } }; shots.push(s.tag); } return fire.call(this, s); }; C.ord.onHit = (_b, _d, _p, s) => { if (s.tag) s.tag.hit = 1; };
      for (const [id, range] of [['pulse', 2600], ['cannon', 3800], ['beam', 1900], ['flak', 1500], ['gatling', 2300], ['mortar', 3000], ['arc', 1700], ['swarm', 5200], ['nova', 5200], ['well', 2600]]) {
        fit.weapons = ['pulse', id]; fit.weapon = id; const row = {}, all = { on: [0, 0], off: [0, 0] };
        for (const [k, share] of [['near', 0.15], ['mid', 0.5], ['far', 0.92]]) for (const speed of [40, 260]) for (const weave of [0, 1]) {
          const at = [0, 0];
          for (const off of [0, 3, 6, 8, 11, 16]) {
            seed(11); C.ord.clear(); C.clear(); C.rest(); shots.length = 0; f.pos.copy(home); f.vel.set(0, 0, -200);
            const R = range * share, d = dummy('mark', f.pos.clone().add(new V(-speed * 0.8, 40, -R)), new V(speed, 0, -200)), aim = new V();
            for (let t = 0, n = 0; t < 1.6 + 9; t += dt, n++) {
              // A weave is what an interceptor does: it leans one way for a second, then the other.
              if (weave) d.vel.y = 120 * Math.sin(t * 2.4);
              d.pos.addScaledVector(d.vel, dt); f.pos.addScaledVector(f.vel, dt);
              const go = t < 1.6; C.energy = 100; C.foe = d; C.held = true;
              aim.copy(C.leads ? C.lead : d.pos).sub(f.pos); f.quat.copy(face(aim)).multiply(new Q().setFromAxisAngle(new V(0, 1, 0), (off / 180) * Math.PI));
              C.update(dt, { flight: f, craft, traffic: null, foes: [d], free: true, trigger: go && (id !== 'nova' || n < 47), missile: false, me: g.me });
              C.ord.update(dt, t, [d], f.pos);
              if (!go && !C.ord.bolts.length) break;
            }
            for (const s of shots) { all[s.on ? 'on' : 'off'][0] += s.hit; all[s.on ? 'on' : 'off'][1]++; if (s.on) { at[0] += s.hit; at[1]++; } }
          }
          row[`${k}${speed}${weave ? 'w' : ''}`] = at[1] ? Math.round((100 * at[0]) / at[1]) : '-';
          await new Promise((r) => setTimeout(r, 0));
        }
        const pc = ([h, n]) => (n ? `${Math.round((100 * h) / n)}% of ${n}` : 'none'); out[id] = { on: pc(all.on), off: pc(all.off), row, onK: all.on[1] ? all.on[0] / all.on[1] : 1 };
      }
      C.ord.fire = fire; C.ord.onHit = was; fit.weapons = keep; fit.weapon = held; C.clear(); return out;
    });
    console.log('guns: hits when the sights say yes, hits when they say no, and by range and crossing speed (w weaves)');
    for (const [k, v] of Object.entries(r)) console.log(' ', k.padEnd(8), 'on', v.on.padEnd(13), 'off', v.off.padEnd(13), JSON.stringify(v.row));
    ok('the mark means a hit, for every gun', Object.values(r).every((v) => v.onK >= 0.9));
  }

  if (part('marks')) for (const inside of [false, true]) {
    // The cross should be where an unaided round goes at the distance of the target, and the ring where an aided one does.
    const r = await page.evaluate(async (inside) => {
      const g = andromeda, f = g.flight, C = g.combat, fire = C.ord.fire, out = []; await ring([], 1000); view(inside); await run(1, 1 / 30, () => { f.throttle = 0; f.vel.clampLength(0, 100); });
      for (const far of [250, 700, 1500, 2400]) for (const [name, off, turn] of [['ahead', 0, 0], ['aside', 12, 0], ['turning', 12, 1]]) {
        const d = dummy('mark', new V(0, 0, -far).applyQuaternion(f.quat).add(f.pos)), errs = [], worst = []; stage([d]); C.hold(d); let from = null;
        C.ord.fire = function (s) { if (s.by === 'player') from = { at: s.pos.clone().sub(f.pos), dir: s.dir.clone() }; return fire.call(this, s); };
        await run(1.2, 1 / 30, () => {
          if (from) { const S = g.gunnery.sight(g.time, d, { pos: f.pos, quat: f.quat }), go = px(f.pos.clone().add(from.at).addScaledVector(from.dir, far)), mark = px(off ? S.nose : S.lead ?? d.pos); errs.push(Math.hypot(go.x - mark.x, go.y - mark.y)); from = null; }
          const q = new Q().setFromAxisAngle(new V(0, 1, 0), (off / 180) * Math.PI); d.pos.set(0, 0, -far).applyQuaternion(q).applyQuaternion(f.quat).add(f.pos); d.vel.copy(f.vel);
          C.held = true; C.energy = 100; g.input.fake('Mouse0', true); g.input.stick.x = turn; f.throttle = 0.4;
        });
        g.input.fake('Mouse0', false); g.input.stick.x = 0; errs.splice(0, 3); await run(0.6); out.push([far, name, +(errs.reduce((a, b) => a + b, 0) / Math.max(1, errs.length)).toFixed(1), +Math.max(0, ...errs).toFixed(1), errs.length]);
      }
      C.ord.fire = fire; stage(null); C.clear(); view(false); return out;
    }, inside);
    console.log(inside ? 'marks, cockpit' : 'marks, chase', '[range, case, mean px off, worst px off, shots]', JSON.stringify(r));
    ok('marks are within 12 px of where shots go', r.every((x) => x[3] <= 12));
  }

  if (part('camera')) await go('camera, full stick for a second, then let go [t, camera behind the nose in degrees, cross from the middle in px of 1600]', async () => {
    const g = andromeda, f = g.flight, out = {}; await ring([], 1000);
    for (const inside of [false, true]) {
      view(inside); await run(2); const log = []; let peak = 0, settle = null;
      await run(2.2, 1 / 60, (_g, t) => { g.input.stick.x = t < 1 ? 1 : 0; const n = new V(0, 0, -1).applyQuaternion(f.quat), c = new V(0, 0, -1).applyQuaternion(g.camQuat), a = n.angleTo(c) * R2D, p = px(n.multiplyScalar(4000).add(f.pos)); peak = Math.max(peak, Math.abs(p.x - 800)); if (t >= 1 && settle === null && a < 1) settle = +(t - 1).toFixed(2); if (Math.round(t * 60) % 15 === 0) log.push([+t.toFixed(2), +a.toFixed(1), Math.round(p.x - 800)]); });
      out[inside ? 'cockpit' : 'chase'] = { peak: Math.round(peak), settle, log };
    }
    view(false); return out;
  });

  if (part('hull')) await go('hull in the way: [top edge of the own ship under the middle in px of 900, half its width, bottom edge], and what the cockpit blocks within 12 and 25 degrees', async () => {
    const g = andromeda, out = {}, had = g.deals.p.ship; await ring([], 1000); g.deals.p.credits = 5e6;
    const { Raycaster } = await import('/node_modules/.vite/deps/three.js').catch(() => ({}));
    for (const id of ['wayfarer', 'needle', 'corsair', 'bulwark', 'drayhorse', 'palatine']) {
      if (id !== g.deals.p.ship) { g.deals.p.ships[id] ??= structuredClone(g.deals.p.ships[had]); g.deals.p.ship = id; g.refit(true); } view(false); await run(2, 1 / 30, () => { g.input.stick.x = g.input.stick.y = 0; });
      const s = g.ship, box = () => { let top = 1e9, low = -1e9, wide = 0; s.group.updateMatrixWorld(true); s.group.traverse((o) => { if (!o.isMesh || o.isInstancedMesh || !o.visible) return; const p = o.geometry.attributes.position, v = new V(); for (let k = 0; k < p.count; k += 3) { v.fromBufferAttribute(p, k).applyQuaternion(s.group.quaternion).add(g.flight.pos); const q = px(v); top = Math.min(top, q.y); low = Math.max(low, q.y); wide = Math.max(wide, Math.abs(q.x - 800)); } }); return [Math.round(top - 450), Math.round(wide), Math.round(low - 450)]; };
      const r = { chase: box() }; await run(0.8, 1 / 30, () => { g.input.stick.y = 1; }); r.diving = box(); await run(0.8, 1 / 30, () => { g.input.stick.y = -1; }); r.climbing = box(); g.input.stick.y = 0; await run(1.2);
      if (Raycaster) {
        view(true); await run(1); s.group.updateMatrixWorld(true); const ray = new Raycaster(), hit = (yaw, up) => { ray.set(s.eye.clone().applyQuaternion(g.flight.quat).add(s.group.position), new V(Math.sin(yaw) * Math.cos(up), Math.sin(up), -Math.cos(yaw) * Math.cos(up)).applyQuaternion(g.flight.quat)); ray.near = 0.05; return ray.intersectObject(s.group, true).some((h) => h.object.visible && h.object !== s.glass); };
        for (const lim of [12, 25]) { let n = 0, b = 0; for (let y = -lim; y <= lim; y += lim / 6) for (let u = -lim; u <= lim; u += lim / 6) { if (Math.hypot(y, u) > lim) continue; n++; if (hit(y / R2D, u / R2D)) b++; } r[`cockpit${lim}`] = `${Math.round((100 * b) / n)}%`; }
      }
      out[id] = r;
    }
    g.deals.p.ship = had; g.refit(true); view(false); return out;
  });

  if (part('lock')) {
    const r = await page.evaluate(async () => {
      const g = andromeda, C = g.combat, f = g.flight, out = [];
      for (const [cls, far, skill] of [['interceptor', 1200, 1], ['interceptor', 3400, 1], ['interceptor', 6500, 1], ['gunship', 3400, 2]]) {
        seed(5); await ring([cls], far, { skill: [skill, skill] }); C.quiet = 0; let lost = 0, on = 0, front = 0, was = false; const foe = C.foe ?? g.foes.find((o) => o.hostile);
        const t = await until(() => C.lock.on, 30, () => { trail(); C.shield = 100; });
        await run(25, 1 / 30, () => { trail(); C.shield = 100; g.deals.fitout.hull = 1; const o = C.lock.of; if (!o) return; const off = new V(0, 0, -1).applyQuaternion(f.quat).angleTo(o.pos.clone().sub(f.pos)); if (off < 0.55) { front++; if (C.lock.on) on++; } if (was && !C.lock.on && off < 0.55) lost++; was = C.lock.on; });
        out.push({ cls, far, toLock: t, lostInFront: lost, lockedWhileInFront: `${Math.round((100 * on) / Math.max(1, front))}%`, same: C.foe === foe, still: g.foes.includes(foe), hull: foe.hull | 0 });
      }
      return out;
    });
    console.log('lock', JSON.stringify(r)); ok('no lock drops while the target is in front', r.every((x) => !x.lostInFront));
  }

  if (part('swap')) {
    const r = await page.evaluate(async () => {
      const g = andromeda, C = g.combat, out = { swaps: 0, underFire: 0, kills: 0, handover: [], secs: 0, dead: 0 };
      for (let k = 0; k < 3; k++) {
        seed(40 + k); await ring(['interceptor', 'interceptor', 'interceptor', 'gunship'], 2200, { skill: [1, 1] }); let was = C.foe, hitAt = -9, wait = null, t = 0; const l = C.landed; C.landed = function (o, ...a) { if (o === C.foe) hitAt = t; return l.call(this, o, ...a); };
        const fell = (o) => !g.foes.includes(o) || !o.hostile || o.adrift || o.hull <= 0 || o.spun > 0;
        await run(45, 1 / 30, () => {
          ace(); C.shield = 100; g.deals.fitout.hull = 1; t += 1 / 30; const now = C.foe, more = g.foes.some((o) => o.hostile && !fell(o));
          if (was && now !== was && !fell(was)) { out.swaps++; if (t - hitAt < 4) out.underFire++; }
          if (was && fell(was) && wait === null && more) { wait = t; out.kills++; }
          if (wait !== null && now && !fell(now)) { out.handover.push(+(t - wait).toFixed(2)); wait = null; }
          was = now;
        });
        delete C.landed; out.secs += 45;
      }
      return out;
    });
    // And set up on purpose: shooting at one while another flies across in front of it, near enough to touch.
    const x = await page.evaluate(async () => {
      const g = andromeda, f = g.flight, C = g.combat; await ring([], 1000); const A = dummy('mine', new V(), new V()), B = dummy('other', new V(), new V()), seen = new Set(); stage([A]); let t = 0;
      const pose = () => { t += 1 / 30; A.pos.set(120, 0, -1500).applyQuaternion(f.quat).add(f.pos); B.pos.set((t - 3) * 220, 0, -320).applyQuaternion(f.quat).add(f.pos); A.vel.copy(f.vel); B.vel.copy(f.vel); g.input.fake('Mouse0', t < 2.5); C.energy = 100; seen.add(C.foe?.id); };
      await run(1.2, 1 / 30, pose); stage([A, B]); seen.clear(); await run(4, 1 / 30, pose); const r = [...seen]; A.hull = 0; A.hostile = false; await run(0.07, 1 / 30, pose); stage(null); g.input.fake('Mouse0', false); const after = C.foe?.id; C.clear(); return { during: r, after };
    });
    ok(`one crossing in front does not take over, and gets its turn when the first is beaten ${JSON.stringify(x)}`, x.during.join() === 'mine' && x.after === 'other');
    console.log('swap', JSON.stringify(r)); ok('nobody is swapped from under the guns', r.underFire === 0); ok('the dead hand over within a tenth of a second', r.handover.length > 0 && r.handover.every((x) => x <= 0.11));
  }

  if (part('pick')) for (const inside of [false, true]) {
    const r = await page.evaluate(async (inside) => {
      const g = andromeda, f = g.flight, C = g.combat, at = (deg, up, far, o) => ({ deg, up, far, ...o }), out = {}; await ring([], 1000); view(inside); await run(1);
      const set = (list) => { const L = list.map((s, k) => ({ s, d: dummy(`${'abcdef'[k]}`, new V(), new V(), { hostile: s.calm ? false : true }) })); stage(L.map((x) => x.d)); C.clear(); window.pose = () => { for (const c of [...g.locals.traffic.contacts]) g.locals.traffic.remove(c.id); for (const { s, d } of L) { d.pos.set(0, 0, -s.far).applyQuaternion(new Q().setFromAxisAngle(new V(0, 1, 0), (-s.deg / 180) * Math.PI).multiply(new Q().setFromAxisAngle(new V(1, 0, 0), (s.up / 180) * Math.PI))).applyQuaternion(window.fix ?? f.quat).add(f.pos); d.vel.copy(f.vel); } }; };
      const press = async () => { g.input.fake('KeyT', true); await run(1 / 30, 1 / 30, pose); g.input.fake('KeyT', false); await run(1 / 30, 1 / 30, pose); return C.foe?.id; };
      // Dead ahead beats near, near the middle, or already picked.
      set([at(0.4, 0, 3000), at(6, 0, 600), at(-9, 2, 1200)]); await run(0.2, 1 / 30, pose); out.auto = C.foe?.id; out.first = await press(); out.round = [await press(), await press(), await press()];
      // A quiet trader in the middle, a raider five degrees off.
      await run(6, 1 / 30, pose); set([at(0.3, 0, 2000, { calm: true }), at(5, 0, 2000)]); await run(0.2, 1 / 30, pose); out.trader = await press();
      // Went round once already, then looked hard at one of them.
      set([at(0, 0, 2000), at(14, 0, 2000), at(-14, 0, 2000)]); await run(0.2, 1 / 30, pose); await press(); await press(); await press(); window.fix = f.quat.clone(); const q0 = f.quat.clone(), turned = q0.clone().multiply(new Q().setFromAxisAngle(new V(0, 1, 0), (-14 / 180) * Math.PI)); C.hold(C.foes.find((o) => o.id === 'a')); await run(0.8, 1 / 30, () => { f.quat.copy(turned); pose(); }); f.quat.copy(turned); out.lookedAt = await press(); window.fix = null;
      stage(null); C.clear(); view(false); return out;
    }, inside);
    console.log(`T, ${inside ? 'cockpit' : 'chase'}`, JSON.stringify(r)); ok('T takes the one in the middle', r.trader === 'a' && r.lookedAt === 'b' && (r.auto === 'a' ? r.first !== 'a' : r.first === 'a'));
  }

  if (part('finger')) await go('from finger, in frames of a sixtieth', async () => {
    const g = andromeda, C = g.combat, f = g.flight, fit = g.deals.fitout, keep = fit.weapon, out = {}; await ring([], 1000); let n = 0, got = null; const fire = C.ord.fire; C.ord.fire = function (s) { if (s.by === 'player' && got === null) got = n; return fire.call(this, s); };
    for (const id of ['pulse', 'cannon', 'gatling', 'swarm']) { const had = [...fit.weapons]; fit.weapons = [id]; fit.weapon = id; await run(2, 1 / 60); n = 0; got = null; await run(1.2, 1 / 60, () => { n++; g.input.fake('Mouse0', true); }); g.input.fake('Mouse0', false); out[id] = got; fit.weapons = had; }
    fit.weapon = keep; n = 0; got = null; await run(1, 1 / 60); await run(0.5, 1 / 60, () => { n++; g.input.fake('KeyR', true); }); g.input.fake('KeyR', false); out.missile = got; C.ord.fire = fire;
    // Stick hard over: how soon the nose is moving, and at half and nine tenths of its full rate.
    await run(1.5, 1 / 60); const q = f.quat.clone(), rate = []; await run(1.5, 1 / 60, () => { g.input.stick.x = 1; rate.push(f.quat.angleTo(q) * 60 * R2D); q.copy(f.quat); }); g.input.stick.x = 0; const full = rate.at(-1); out.nose = { moves: rate.findIndex((r) => r > full * 0.05), half: rate.findIndex((r) => r > full / 2), most: rate.findIndex((r) => r > full * 0.9), degreesASecond: Math.round(full) };
    const s0 = f.quat.clone(); let last = 0, stop = 0, k = 0; await run(1.5, 1 / 60, () => { k++; const r = f.quat.angleTo(q) * 60 * R2D; q.copy(f.quat); if (r > full * 0.1) stop = k; last = r; }); out.nose.stops = stop; out.nose.overrun = +(s0.angleTo(f.quat) * R2D).toFixed(1); return out;
  });

  if (part('duel')) for (const inside of [false, true]) await go(`duel, ${inside ? 'cockpit' : 'chase'}`, async (inside) => {
    const g = andromeda, C = g.combat, out = [], was = C.ord.onHit, fire = C.ord.fire;
    for (const skill of [0, 1, 2]) {
      seed(90 + skill); await ring(['interceptor'], 2400, { skill: [skill, skill] }); view(inside); const s = g.save.purse.score, k0 = s.kills, shots = []; let on = 0, n = 0;
      C.ord.fire = function (q) { if (q.by === 'player' && q.kind !== 'missile') { q = { ...q, tag: { on: C.onIt, far: C.foe ? C.foe.pos.distanceTo(g.flight.pos) : 0, hit: 0, t: g.time } }; shots.push(q.tag); } return fire.call(this, q); }; C.ord.onHit = (b, d, p, q) => { if (q.tag) q.tag.hit = 1; was(b, d, p, q); };
      const t = await until(() => s.kills > k0 || !g.locals.traffic.contacts.some((c) => c.hostile && !c.adrift), 60, () => { ace(); n++; if (C.onIt) on++; C.shield = 100; g.deals.fitout.hull = 1; });
      // Whatever was still on its way when they blew up is nobody's miss.
      const end = g.time; for (let k = shots.length; k--;) if (!shots[k].hit && end - shots[k].t < shots[k].far / 1500 + 0.1) shots.splice(k, 1);
      const pc = (l) => (l.length ? `${Math.round((100 * l.filter((x) => x.hit).length) / l.length)}% of ${l.length}` : 'none'); out.push({ skill, t, onIt: `${Math.round((100 * on) / Math.max(1, n))}%`, on: pc(shots.filter((x) => x.on)), near: pc(shots.filter((x) => x.on && x.far < 900)), far: pc(shots.filter((x) => x.on && x.far >= 900)), off: pc(shots.filter((x) => !x.on)) });
      C.ord.fire = fire; C.ord.onHit = was; g.input.fake('Mouse0', false);
    }
    view(false); return out;
  }, inside);

  if (part('seats')) for (const id of ['needle', 'corsair', 'bulwark', 'drayhorse', 'palatine', 'prize:interceptor:1:0:x']) {
    await go(id, async (id) => { seed(3); const g = andromeda, C = g.combat; if (id) { g.deals.p.ships[id] ??= structuredClone(g.deals.p.ships.wayfarer); g.deals.p.ship = id; g.refit(true); } await ring(['interceptor', 'interceptor'], 1300, { skill: [1, 1] }); return await until(() => C.hitK > 0.4, 12, () => { ace(); C.shield = 100; }); }, id);
    await see(`seat-${id.replace(/:/g, '-')}-chase`); await page.evaluate(async () => { view(true); await run(0.1, 1 / 30, ace); }); await see(`seat-${id.replace(/:/g, '-')}-cockpit`); await page.evaluate(() => view(false));
  }
  if (part('look')) for (const [name, inside] of [['chase', false], ['cockpit', true]]) {
    await go(`${name}`, async (inside) => { seed(3); const g = andromeda, C = g.combat; await ring(['interceptor', 'interceptor', 'gunship'], 1300, { skill: [1, 1] }); view(inside); await run(1, 1 / 30, trail); return [await until(() => C.hitK > 0.5 && C.foe?.pos.distanceTo(g.flight.pos) < 900 && C.lock.on, 25, () => { ace(); C.shield = 100; }), C.hitShield]; }, inside);
    await see(`${name}-1-hit`);
    await go('  hurt', async () => { const g = andromeda, C = g.combat; await run(0.4, 1 / 30, ace); C.shield = 0; C.take(6, g.flight.pos.clone().add(new V(9, 2, 1).applyQuaternion(g.flight.quat)), g.me); await run(0.07, 1 / 30, ace); return C.blows.length; });
    await see(`${name}-2-hurt`);
    await go('  kill', async () => { const g = andromeda, C = g.combat; const k = g.save.purse.score.kills; const o = C.foe; g.flight.place(o.pos.clone().add(new V(40, 20, 420)), o.pos); await run(0.2, 1 / 30, ace); o.shield = 0; o.hull = Math.min(o.hull, 6); const t = await until(() => C.hitLast && C.hitK > 0.3, 15, () => { ace(); C.shield = 100; }); await run(0.2, 1 / 30, ace); return [t, g.save.purse.score.kills - k]; });
    await see(`${name}-3-kill`);
    await go('  boost', async () => { const g = andromeda; g.input.fake('Mouse0', false); await run(0.9, 1 / 30, () => { g.input.fake('ShiftLeft', true); g.input.stick.x = 0.7; }); g.input.fake('ShiftLeft', false); g.input.stick.x = 0; return g.world.camera.fov; });
    await see(`${name}-4-boost`);
    await page.evaluate(() => view(false));
  }
  console.log(bad ? `${bad} BAD` : 'all well');
};

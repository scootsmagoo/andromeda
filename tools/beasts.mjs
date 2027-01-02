// Beasts: taming them, riding them, and everything they get up to. `node tools/shot.mjs tools/beasts.mjs [part] [...]`
//   tame [nth ...]     walks up to something on the nth world with something to walk up to, by the keys, until it is ridden
//   fly                calls something large down out of the sky, rides it off the ground, climbs, dives, glides, lands
//   ride               hills, a jump, a cliff it will not have, the sea, a gun going off, a whistle, something dug up
//   keep               the page, the saddle, a paddock beside a colony, into the ship, out on another world, saved and loaded
//   last               what it costs a frame, a fight, falling with one under you, and flying off on the spot
//   look [arche ...]   one of every body plan with the player on it, standing and at a gallop
import { play } from './lib/play.mjs';

export default async (page, shot, base, args) => {
  const { go, look, ok, done } = await play(page, shot, base), [part = "all", ...more] = args;
  await page.evaluate(async () => {
    const body = await import('/src/render/life-body.ts'), { Rng } = await import('/src/core/rng.ts'), B = await import('/src/universe/beasts.ts'), { generateSystem } = await import('/src/universe/system.ts'), { starsNear, decodeAddress, encodeAddress } = await import('/src/universe/galaxy.ts');
    window.AT = '6PS-7P3-BKO-0'; window.BEASTS = B; window.WILD = await import('/src/game/wild.ts'); window.ranch = () => G.field.layers.find((l) => l.whistle) ?? null;
    /** Out of the ship on the first world that suits, by day, on dry open ground. */
    window.outside = async (want = (d) => d.creatures && d.type === 'terran', sun = 0.55, nth = 0) => {
      const g = G, w = g.world, from = decodeAddress(window.AT ?? '') ?? w.sys.star;
      for (const s of [from, ...starsNear(from.pos, 60)]) { const sys = generateSystem(s); for (const [i, d] of sys.planets.entries()) {
        if (!d.atmosphere || !want(d) || nth-- > 0) continue;
        if (g.walker) { g.board?.(); await run(0.2); }
        if (w.sys.star.seed !== s.seed) g.arrive(s, i); await run(0.5);
        const b = w.planets[i], R = b.def.radius, f = g.flight; let dir = null, best = 9;
        for (let k = 0; k < 400; k++) { const z = 0.8 - k * 0.004, a = k * 2.4, r = Math.sqrt(1 - z * z), q = new V(Math.cos(a) * r, z, Math.sin(a) * r), h = b.heightAt(q); if (b.def.ocean && h < 4 || h > 900 || b.terrain.urban(q.x, q.y, q.z) > 0) continue; const e = new V(0, 1, 0).cross(q).normalize(), n = q.clone().cross(e); let c = 0; for (const [x, y] of [[60, 0], [-60, 0], [0, 60], [0, -60], [20, 20]]) c += Math.abs(b.heightAt(q.clone().multiplyScalar(R).addScaledVector(e, x).addScaledVector(n, y).normalize()) - h) / 60; if (c < best) { best = c; dir = q; } if (best < 0.12) break; }
        hour(b, dir, sun);
        g.put({ key: 'x', name: 'x', kind: 'x', pos: dir.clone().multiplyScalar(R).applyQuaternion(b.quat).add(b.pos), radius: 0, body: b, city: { index: -1, wild: true, seed: 1, name: 'x', faction: -1, radius: 120, dome: false, x: dir.x, y: dir.y, z: dir.z, h: b.heightAt(dir) } }, true);
        await until(() => f.mode === 'landed', 90); if (g.talk.isOpen) await tap('Escape'); await tap('KeyE'); await until(() => g.mode === 'foot', 12); await until(() => !!ranch(), 10); await run(1);
        return { at: encodeAddress(s), world: d.name, type: d.type, mode: g.mode, kinds: g.near.life.everyone.map((s) => `${s.plan} ${s.name} ${s.spec?.g?.arche ?? s.spec?.shape?.kind ?? ''} ${F(s.spec?.size ?? 0)}`) };
      } }
      return 'nowhere';
    };
    /** Somebody new, made to order, standing `m` metres off. */
    window.beast = async (spec, size, m = 9, more = {}) => {
      const R = ranch(), W = G.walker, S = R.stable, seed = more.seed ?? 7, u = W.pos.clone().normalize(), at = W.pos.clone().addScaledVector(W.fwd, m).addScaledVector(W.fwd.clone().cross(u), more.side ?? 0);
      const b = { id: S.next++, name: B.suggestName(seed + S.next, S.list.map((q) => q.name)), species: 'thing', note: '', build: spec, size, ph: 0.3, shade: 0.5, seed, temper: 'brave', tastes: B.tastesOf(seed), trust: 0.6, hp: 1, full: 0.7, sleek: 1, from: { world: 'Lulilar II', type: R.body.def.type, tempK: R.body.def.tempK, star: '' }, at: { in: 'ship' }, follow: false, tack: { straps: true, saddle: true, bags: true, lamp: true, blanket: seed % 5 }, far: 0, since: 0, dig: 1e9, ...more };
      S.list.push(b); R.place(b, at); const p = R.make(b); lens(p); p.put(at, W.fwd.clone().cross(u)); await until(() => p.steed.ready, 30); return p;
    };
    window.away = (p) => { const R = ranch(); if (p.ridden) G.dismount(); R.stable.list.splice(R.stable.list.indexOf(p.rec), 1); R.forget(p); };
    /** A picture from beside something. `k` which side, metres off and up. */
    window.specOf0 = () => { const r = new Rng(47), H = body.heritage(r); const c = { a: [0.36, 0.2, 0.085], b: [0.07, 0.035, 0.018], belly: [0.62, 0.52, 0.38], glow: [0, 0, 0] }; return { kind: 'ground', spec: { ...LIKE, g: body.genome('heavy', H, r), seed: 47, hunts: 0, dress: LIKE.dress ?? c } }; };
    window.beside = (p, right = 1, off = 1, high = 0.3, fore = 0) => { const u = p.pos.clone().normalize(), s = p.face.clone().cross(u), q = G.near.body.quat, o = G.near.body.pos, h = p.steed.back; const eye = p.pos.clone().addScaledVector(s, right * off).addScaledVector(p.face, fore).addScaledVector(u, h * high + 0.4), to = p.pos.clone().addScaledVector(u, h * 0.85 + 0.25).sub(eye).normalize();
      window.EYE = () => { const x = to.clone().cross(u).normalize(), y = x.clone().cross(to), M = new (G.camera?.matrix ?? G.world.camera.matrix).constructor().makeBasis(x, y, to.clone().negate()); return { eye: eye.clone().applyQuaternion(q).add(o), quat: G.camQuat.clone().setFromRotationMatrix(M).premultiply(q) }; }; };
    /** Lets a picture be taken from somewhere other than where the player is looking from. */
    window.lens = (p) => { const P = p.constructor.prototype; if (P.lens) return; P.lens = true; const cam = P.camera; P.camera = function (pos, quat, on, dt) { cam.call(this, pos, quat, on, dt); if (window.EYE) { const e = window.EYE(); pos.copy(e.eye); quat.copy(e.quat); } }; };
    window.ARCHES = ['dainty', 'heavy', 'colossus', 'stilt', 'cat', 'biped', 'ostrich', 'sprawler', 'hopper', 'scuttler', 'dome'];
    window.specOf = (arche, seed, limbs) => { const like = window.LIKE = G.near.life.everyone.find((s) => s.spec?.g).spec, r = new Rng(seed), H = body.heritage(r); if (limbs) H.limbs = limbs; return { kind: 'ground', spec: { ...like, g: body.genome(arche, H, r), seed, hunts: 0 } }; };
  });
  const run = (p) => part === 'all' || part === p; void run;
  await page.evaluate(() => {
    /** The nearest one that could be ridden: stands the player `m` metres in front of it. */
    window.meet = async (m = 24, side = 0, arche = null) => {
      const T = ranch().taming, W = G.walker, { around } = WILD; let w = null, bd = 1e9;
      for (let i = 0; i < 90 && !w; i++) { around(G.near.life, W.pos, 1500, 0, (q, d) => { if (!q.up && d < bd && (!arche || q.build.spec.g?.arche === arche)) { bd = d; w = q; } }); if (!w) { const u = W.pos.clone().normalize(); const p = W.pos.clone().addScaledVector(W.fwd, 260); stand(p, W.fwd.clone().applyAxisAngle(u, i % 8 === 7 ? 1.4 : 0)); await run(1.5); } }
      if (!w) return null;
      const at = w.at(new V()), f = w.facing(new V()), u = at.clone().normalize(); stand(at.clone().addScaledVector(f, m).addScaledVector(f.clone().cross(u), side), f.clone().negate()); face(w.at(new V())); await run(0.8); return w;
    };
    /** Does what a person with patience does, on the keys alone. Gives back what happened. */
    window.befriend = async (w, max = 120, stopAt = 'ride') => {
      const T = ranch().taming, log = [], t0 = G.time; let last = '', worst = 0, went = false;
      const prompts = () => document.querySelector('.hud-prompt')?.textContent ?? ''; const eye = (o) => { const a = w.at(new V()); face(a.addScaledVector(a.clone().normalize(), w.size * 0.7)); };
      while (G.time - t0 < max) {
        if (G.mount?.buck || G.mount) break;
        const on = T.who?.key === w.key, n = on ? T.nerve : 0, d = w.at(new V()).distanceTo(G.walker.pos) - w.wide; worst = Math.max(worst, n);
        eye(); const m = T.meeting(w), say = toasts().at(-1) ?? ''; if (say !== last) { last = say; log.push(`${F(G.time - t0, 0)}s ${say}`); }
        if (m.rush > 0) { G.input.fake('KeyW', false); await keep('KeyD', 0.5); continue; }
        const act = G.outdoors?.act ?? null, p = prompts();
        if (d < 2.4 || (m.bluffs > 0 && /Throw/.test(p))) { G.input.fake('KeyW', false); went = false; if (stopAt === 'near') break; if (n < 0.6 && /Offer|Touch|Climb|Throw/.test(p) && !/no food|five beasts|stands still/.test(p)) { await keep('KeyE', /Climb|Throw/.test(p) ? 0.1 : 1.7); await run(0.4); } else await run(0.3); if (d > 2) went = true; }
        else went = m.gone > T.t ? false : went ? n < 0.55 : n < 0.25;
        if (went && d > 1.6) { G.input.fake('KeyW', true); await run(0.1); } else { G.input.fake('KeyW', false); await run(0.1); }
      }
      G.input.fake('KeyW', false); return { secs: F(G.time - t0, 0), bond: F(T.meeting(w).bond), nerve: F(worst), on: !!G.mount, log, prompts: prompts() };
    };
    /** Stays on, or does not. `wit` 1 leans against every lurch, -1 with it. */
    window.stay = async (wit = 1) => { const p = G.mount, B = p?.buck; if (!B) return 'not being thrown'; let hi = 0; while (G.mount === p && p.buck) { const k = (B.lean * 2 + B.v * 0.7) * wit; G.input.fake('KeyA', k > 0.12); G.input.fake('KeyD', k < -0.12); await run(0.066); hi = Math.max(hi, Math.abs(B.lean)); } G.input.fake('KeyA', false); G.input.fake('KeyD', false); return { secs: F(B.t), of: F(B.secs), hard: F(B.hard), lean: F(hi), thrown: B.thrown, on: G.mount === p }; };
  });

  if (run('fly')) {
    await go('outside', async () => { for (let i = 0; i < 20; i++) { const r = await outside((d) => d.creatures, 0.55, i); if (/soarer/.test(r.kinds)) return r; } return 'none'; });
    await go('stock', () => { for (const k of ['berry', 'fibre', 'resin', 'egg', 'frost', 'sulphur', 'copper', 'silicate']) G.pack.add(k, 6); });
    await go('look up', async () => {
      window.W1 = null; for (let i = 0; i < 80 && !W1; i++) { let bd = 1e9; WILD.around(G.near.life, G.walker.pos, 40, 700, (w, d) => { if (w.up && d < bd) { bd = d; window.W1 = w; } }); if (!W1) { stand(G.walker.pos.clone().addScaledVector(G.walker.fwd, 260), G.walker.fwd); await run(1); } }
      if (!W1) return 'nothing up there'; const a = W1.at(new V()), u = a.clone().normalize(); stand(a.clone().addScaledVector(G.walker.fwd, -90), G.walker.fwd);
      const t = await until(() => { face(W1.at(new V())); return /Put down/.test(document.querySelector('.hud-prompt').textContent); }, 20); return { name: W1.name, kind: W1.build.spec.shape.kind, size: F(W1.size), d: F(W1.at(new V()).distanceTo(G.walker.pos)), t, says: document.querySelector('.hud-prompt').textContent };
    });
    await look('fly-lure');
    await go('put it down', async () => { let n = 0; for (; n < 8 && !ranch().taming.bait; n++) await keep('KeyE', 1.4, () => face(W1.at(new V()))); return { n, toasts: toasts(), bait: !!ranch().taming.bait }; });
    await go('coming', async () => { const t = await until(() => { face(W1.at(new V())); return !W1.up; }, 50); return { t, d: F(W1.at(new V()).distanceTo(G.walker.pos)), says: toasts() }; }); await look('fly-down');
    await go('befriend', () => befriend(W1, 120)); await go('stay', () => stay(1)); await look('fly-won');
    ok('something with wings is ours', await page.evaluate(() => !!G.mount?.flies && !G.mount.buck));
  }
  if (run('fly') || part === 'wings') {
    if (part === 'wings') { await go('outside', () => outside()); await go('made', async (k) => { const A = await import('/src/render/life-air.ts'), { Rng } = await import('/src/core/rng.ts'), coat = { a: [0.2, 0.12, 0.06], b: [0.04, 0.025, 0.02], belly: [0.5, 0.42, 0.3], glow: [0, 0, 0] }; const p = await beast({ kind: 'air', spec: { plan: 'soarer', shape: A.wingShape(k, 2, new Rng(5)), coat, pattern: 0.4, glow: 0, size: 3, group: [1, 2], often: 1, hours: 'day', alt: [50, 90], lands: false, water: false, darts: false, shy: 20, voice: 0.3 } }, 3, 9, { seed: 4 }); beside(p, 1, 5, 0.5); return { half: F(p.steed.half), back: F(p.steed.back), stand: F(p.steed.stand) }; }, more[0] ?? 'feather'); await look('wing-ground'); await go('on', async () => { window.EYE = null; await run(0.3); return G.outdoors.ride([...ranch().pets.values()][0]); }); }
    const state = () => page.evaluate(() => { const p = G.mount; return p && { v: F(p.speed), high: F(p.high), wind: F(p.wind), wing: !!p.wing, bank: F(p.bank) }; });
    const side = (r = 1, off = 6, hi = 0.5, fore = 0) => page.evaluate(([r, off, hi, fore]) => { lens(G.mount); beside(G.mount, r, off, hi, fore); G.step(1e-5); }, [r, off, hi, fore]), eye = () => page.evaluate(() => { window.EYE = null; });
    await go('seat', async () => { await run(0.5); }); await side(1, 5, 0.6); await look('wing-sit'); await eye();
    await go('take off', async () => { await tap('Space'); await run(1.2); }); console.log(await state()); await look('wing-off'); await side(1, 6, 0.5, 1); await look('wing-off-side'); await eye();
    await go('climb', async () => { G.input.fake('KeyW', true); G.input.fake('Space', true); await run(9); G.input.fake('Space', false); await run(0.5); }); console.log(await state()); await look('wing-climb');
    await go('level', async () => { await run(3); }); console.log(await state()); await look('wing-level');
    await go('turn', async () => { G.input.fake('KeyD', true); await run(1.6); G.input.fake('KeyD', false); }); console.log(await state()); await look('wing-turn'); await side(1, 7, 1.5, 3); await look('wing-turn-side'); await eye();
    await go('glide', async () => { G.input.fake('KeyW', false); await run(6); }); console.log(await state()); await look('wing-glide');
    await go('dive', async () => { G.input.fake('KeyC', true); await run(1.6); }); console.log(await state()); await look('wing-dive'); await side(1, 6, 0.4, 1); await look('wing-dive-side'); await eye(); await go('pull up', async () => { G.input.fake('KeyC', false); await run(2); }); console.log(await state());
    await go('land', async () => { G.input.fake('KeyS', true); let t = 0; while (G.mount?.wing && t < 60) { await run(0.5); t += 0.5; if (G.mount?.wing && G.mount.high < 4) G.mount.tilt = -0.1; else if (G.mount) G.mount.tilt = -0.5; } G.input.fake('KeyS', false); await run(1); return { t, on: !!G.mount, says: toasts() }; }); console.log(await state()); await look('wing-landed');
    ok('landed with somebody still on it', await page.evaluate(() => !!G.mount && !G.mount.wing));
  }
  if (run('ride')) {
    await go('outside', () => outside());
    await go('made', async () => { const p = window.P1 = await beast(specOf('dainty', 47, 6), 1.7, 9, { seed: 13, trust: 0.35, temper: 'nosy' }); G.outdoors.ride(p); await run(0.5); return p.paces; });
    await go('over the hills', async () => {
      // Looks for the roughest ground about and goes at it.
      const b = G.near.body, u = G.walker.pos.clone().normalize(); let best = null, k0 = 0;
      for (let i = 0; i < 700; i++) { const a = i * 2.4, r = 300 + i * 22, e = P1.face.clone().cross(u), p = u.clone().multiplyScalar(b.def.radius).addScaledVector(P1.face, Math.cos(a) * r).addScaledVector(e, Math.sin(a) * r).normalize(), h = b.heightAt(p); if (h < 8) continue; const h2 = b.heightAt(p.clone().multiplyScalar(b.def.radius).addScaledVector(P1.face, 60).normalize()), k = Math.min(0.55, Math.abs(h2 - h) / 60); if (k > k0 && h2 > 6) { k0 = k; best = p.clone(); } }
      P1.put(best.multiplyScalar(b.def.radius + 2), P1.face.clone()); await run(1.5); let air = 0, off = 0, hi = -1e9, lo = 1e9, sink = 0; G.input.fake('KeyW', true); G.input.fake('ShiftLeft', true);
      await run(9, 1 / 30, () => { if (!G.mount) { off++; return; } if (P1.aloft) air++; const h = P1.pos.length() - b.def.radius; hi = Math.max(hi, h); lo = Math.min(lo, h); sink = Math.min(sink, P1.high); });
      return { slope: F(k0), climbed: F(hi - lo), airborne: F(air / 30), deepest: F(sink), v: F(P1.speed), off, wind: F(P1.wind) };
    }); await look('ride-hill'); await go('side', () => { if (G.mount) { beside(P1, 1, 4.5, 0.4, 0.4); G.step(1e-5); } }); await look('ride-hill-side');
    await go('jump', async () => { window.EYE = null; if (!G.mount) G.outdoors.ride(P1); await run(1); let top = 0; await until(() => !P1.aloft, 3); await tap('Space'); const vy = P1.vy, g = P1.body.def.gravity; await run(0.45, 1 / 30, () => { top = Math.max(top, P1.high); }); window.TOP = top; beside(P1, 1, 4.5, 0.4, 0.4); G.step(1e-5); return { top: F(top), vy: F(vy), g: F(g), aloft: P1.aloft }; }); await look('ride-jump');
    await go('cliff', async () => {
      window.EYE = null; await run(1.5); G.input.fake('KeyW', false); G.input.fake('ShiftLeft', false); await run(1); if (!G.mount) G.outdoors.ride(P1);
      // A cliff made to order: ten metres down, twenty-five metres on.
      const W = G.walker.on, was = W.floor.bind(W), o = P1.pos.clone(), f = P1.face.clone(); W.floor = (p) => was(p) - (p.clone().sub(o).dot(f) > 40 ? 12 : 0);
      G.input.fake('KeyW', true); G.input.fake('ShiftLeft', true); let most = 0; await run(6, 1 / 30, () => { most = Math.max(most, P1.pos.clone().sub(o).dot(f)); }); G.input.fake('KeyW', false); G.input.fake('ShiftLeft', false); W.floor = was; const on = !!G.mount; await run(2.5); return { stoppedAt: F(most), still: on, says: toasts() };
    });
    ok('it would not go over', await page.evaluate(() => toasts().some((t) => /will not go there|stopped at a drop/.test(t))));
    await go('bang', async () => { if (!G.mount) { stand(P1.pos.clone().addScaledVector(P1.face, 3), P1.face); G.outdoors.ride(P1); } await run(0.5); let n = 0; for (let i = 0; i < 12 && P1.fright <= 0 && G.mount; i++) { ranch().quarry.noise(P1.pos, 1); n++; await run(0.1); } const f = P1.fright; await run(0.4); return { shots: n, fright: F(f), on: !!G.mount }; }); await look('ride-fright');
    await go('trusted', async () => { await run(3); if (!G.mount) { stand(P1.pos.clone().addScaledVector(P1.face, 3), P1.face); G.outdoors.ride(P1); } P1.rec.trust = 0.95; let n = 0; for (let i = 0; i < 30; i++) { P1.fright = 0; ranch().quarry.noise(P1.pos, 1); if (P1.fright > 0) n++; } return `${n} of 30 bangs`; });
    await go('off', async () => { P1.fright = 0; await run(1); await tap('KeyE'); await run(0.6); return { on: !!G.mount, gap: F(P1.pos.distanceTo(G.walker.pos)) }; }); await look('ride-off');
    await go('brush', async () => { P1.rec.sleek = 0.2; const t = P1.rec.trust = 0.5; const h = P1.muzzle(new V()), u = h.clone().normalize(); stand(h.addScaledVector(P1.face, 0.6), P1.face.clone().negate()); face(P1.muzzle(new V())); await run(0.5); const s = document.querySelector('.hud-prompt').textContent; await keep('KeyE', 2.4); await run(0.3); return { s, by: F(P1.rec.trust - t, 3), says: toasts() }; }); await look('ride-brush');
    await go('whistle', async () => { const W = G.walker; stand(W.pos.clone().addScaledVector(P1.face, 95), P1.face.clone().negate()); await run(0.5); const d = P1.pos.distanceTo(W.pos); await tap('KeyY'); const s = toasts().at(-1), t = await until(() => P1.pos.distanceTo(W.pos) < 6.5, 30); return { from: F(d), secs: t, says: s, d: F(P1.pos.distanceTo(W.pos)) }; }); await look('ride-whistle');
    ok('it can jump', await page.evaluate(() => TOP > 0.8)); ok('it came', await page.evaluate(() => P1.pos.distanceTo(G.walker.pos) < 7));
    await go('come along', async () => { await run(1); await tap('KeyY'); const s = toasts().at(-1), f = P1.rec.follow; if (!f) await tap('KeyY'); G.input.fake('KeyW', true); await run(14); G.input.fake('KeyW', false); await run(2); return { s, d: F(P1.pos.distanceTo(G.walker.pos)), mind: P1.mind }; }); await look('ride-follow');
    await go('dig', async () => { P1.rec.dig = 1; const t = await until(() => P1.mind === 'dig', 30), u = await until(() => P1.mind !== 'dig', 30); return { t, u, says: toasts() }; });
    await go('swim', async () => { const b = G.near.body; if (!b.def.ocean) return 'no sea'; G.outdoors.ride(P1); const u = P1.pos.clone().normalize(); let best = null; for (let i = 0; i < 9000 && !best; i++) { const a = i * 2.4, r = 200 + i * 9, p = u.clone().multiplyScalar(b.def.radius).addScaledVector(P1.face, Math.cos(a) * r).addScaledVector(P1.face.clone().cross(u), Math.sin(a) * r).normalize(), h = b.heightAt(p); if (h < -3 && h > -30) best = p; } if (!best) return 'no sea near'; P1.put(best.multiplyScalar(b.def.radius), P1.face.clone()); G.input.fake('KeyW', true); await run(4); G.input.fake('KeyW', false); beside(P1, 1, 5, 1.25); G.step(1e-5); return { swims: P1.paces.swims, swimming: P1.swimming, v: F(P1.speed), on: !!G.mount }; }); await look('ride-swim');
    await go('done', async () => { window.EYE = null; if (G.mount) G.outdoors.dismount(); away(P1); });
  }
  if (run('keep')) {
    await go('outside', () => outside());
    await go('three of them', async () => { const bare = { straps: true, saddle: false, bags: false, lamp: false, blanket: -1 }; window.P1 = await beast(specOf('heavy', 47, 6), 1.7, 9, { seed: 13, tack: { ...bare } }); window.P2 = await beast(specOf('ostrich', 61), 1.6, 9, { seed: 21, side: 6, tack: { ...bare } }); window.P3 = await beast(specOf('cat', 77), 1.5, 9, { seed: 33, side: -6, tack: { ...bare } }); for (const k of ['saddle', 'panniers', 'beastlamp', 'blanket']) G.pack.add(k, 1); ranch().stable.known.thing = { berry: 2, fibre: 1, frost: -1 }; await run(1); return ranch().stable.list.map((b) => b.name); });
    await go('page', async () => { G.openDesk('beasts'); const btn = (t) => [...document.querySelectorAll('.beasts article:first-child button')].find((b) => b.textContent === t); for (const t of ['Saddle', 'Saddlebags', 'Lamp']) btn(t).click(); document.querySelectorAll('.beasts article:first-child .cloth')[1].click(); const n = document.querySelector('.beasts input'); n.value = 'Marjorie'; n.dispatchEvent(new Event('change')); G.desk.refresh(); for (let i = 0; i < 400 && document.querySelectorAll('.beasts canvas').length < 3; i++) await new Promise((r) => setTimeout(r, 50)); return { pictures: document.querySelectorAll('.beasts canvas').length, name: P1.rec.name, tack: P1.rec.tack, left: ['saddle', 'panniers', 'beastlamp', 'blanket'].map((k) => G.pack.count(k)) }; });
    await shot('keep-page'); await page.evaluate(() => { document.querySelector('.desk-body').scrollTop = 330; }); await shot('keep-page2'); await go('shut', async () => { G.closeDesk(); await run(0.3); });
    await go('claim', async () => { G.deals.p.credits = 90000; const c = async () => { await tap('KeyC'); await tap('KeyC'); await run(0.5); return !!G.homes.here; }; let i = 0; while (!(await c()) && i++ < 12) { if (G.homes.building) await tap('KeyC'); stand(G.walker.pos.clone().addScaledVector(G.walker.fwd, 260), G.walker.fwd); await run(2); } await run(1); const y = ranch().yardAt; return { i, home: !!G.homes.here, says: toasts(), yard: !!y && F(y.distanceTo(G.walker.pos)) }; });
    await go('paddock', async () => { const R = ranch(), y = R.yardAt; if (!y) return 'no paddock'; if (G.homes.building) await tap('KeyC'); for (const p of [...R.pets.values()]) if (p !== P1) R.stable1(p.rec, true); const g = R.yard.gateAt(13); stand(g, y.clone().sub(g)); face(y.clone().addScaledVector(y.clone().normalize(), 1)); await run(7); return [...R.pets.values()].map((p) => [p.name, F(p.pos.distanceTo(y)), p.mind]); }); await look('keep-paddock');
    await go('off inside', async () => { const R = ranch(), y = R.yardAt; P1.put(y.clone().addScaledVector(P1.face, 3), P1.face.clone()); stand(P1.off(), P1.face); G.outdoors.ride(P1); await run(0.5); await tap('KeyE'); await run(1); return { home: P1.rec.at.home, says: toasts() }; }); await look('keep-inside');
    ok('it lives here now', await page.evaluate(() => P1.rec.at.home === true));
    await go('one comes', async () => { const R = ranch(); R.stable1(P1.rec, false); await run(4); window.N1 = P1.rec; window.SPEC = JSON.stringify(P1.rec.build); return P1.mind; });
    await go('aboard', async () => { const f = G.flight, b = G.near.body; P1.put(b.toLocal(f.pos, new V()).addScaledVector(P1.face, 14), P1.face.clone()); stand(P1.pos.clone().addScaledVector(P1.face, 3), P1.face); await run(0.5); G.board(); await run(1); f.takeOff?.(); G.input.fake('Space', true); await run(5); G.input.fake('Space', false); return { mode: f.mode, at: N1.at, says: toasts() }; });
    ok('in the hold', await page.evaluate(() => N1.at.in === 'ship'));
    await go('elsewhere', () => outside((d) => d.creatures && d.type !== 'terran', 0.55, 2));
    await go('whistle', async () => { await tap('KeyY'); await run(1); await until(() => ranch().pets.get(N1.id), 12); const p = window.P1 = ranch().pets.get(N1.id); if (!p) { window.P1 = null; return toasts(); } await until(() => p.steed.ready && p.mind !== 'come', 20); face(p.pos.clone().addScaledVector(p.pos.clone().normalize(), 1)); return { says: toasts(), same: JSON.stringify(p.rec.build) === SPEC, name: p.name, d: F(p.pos.distanceTo(G.walker.pos)) }; }); await look('keep-elsewhere');
    ok('out on another world', await page.evaluate(() => !!P1));
    const was = await page.evaluate(() => { G.deals.earn(0); G.persist?.(); return JSON.stringify(ranch().stable.list.map((b) => [b.name, b.build, b.size, b.ph, b.shade, b.seed, b.temper, b.tastes, b.tack])); });
    await page.evaluate(() => { dispatchEvent(new Event('beforeunload')); dispatchEvent(new Event('pagehide')); }); await page.reload(); await page.waitForFunction(() => window.andromeda, null, { timeout: 180000 });
    const now = await page.evaluate(async () => { const g = window.andromeda; g.start(false); for (let i = 0; i < 30; i++) { g.step(1 / 30); await new Promise((r) => setTimeout(r, 2)); } const l = g.deals.p.beasts.list; return { same: JSON.stringify(l.map((b) => [b.name, b.build, b.size, b.ph, b.shade, b.seed, b.temper, b.tastes, b.tack])), at: l.map((b) => [b.name, b.at]) }; });
    ok('the same three after a reload', now.same === was); console.log(JSON.stringify(now.at));
    return done();
  }
  if (run('last')) {
    await go('outside', () => outside());
    await go('five', async () => { for (const [i, a] of ['dainty', 'cat', 'ostrich', 'scuttler', 'heavy'].entries()) window[`P${i + 1}`] = await beast(specOf(a, 47 + i * 9, i % 2 ? 4 : 6), 1.6, 9, { seed: 13 + i, side: (i - 2) * 5, follow: true, hp: i === 4 ? 0.9 : 1 }); });
    await go('cost', async () => { const R = ranch(), up = R.update.bind(R); let ms = 0, n = 0, most = 0; R.update = (dt, c) => { const t = performance.now(); up(dt, c); const d = performance.now() - t; ms += d; most = Math.max(most, d); n++; }; G.input.fake('KeyW', true); await run(8); G.input.fake('KeyW', false); R.update = up; window.COST = ms / n; const i = G.world.renderer.info; await see(); const c = i.render.calls; const v = [...R.pets.values()].map((p) => p.steed.group); v.forEach((g) => g.parent.remove(g)); await see(); const c0 = i.render.calls; v.forEach((g) => R.body.group.add(g)); return { ms: F(COST, 3), most: F(most, 2), calls: c - c0 }; });
    ok('cheap enough', await page.evaluate(() => COST < 1.5));
    await go('own fire', async () => { const h = [...ranch().pets.values()].map((p) => p.rec.hp); await arm(ARMS[0].id); await shoot(() => P1.pos.clone().addScaledVector(P1.pos.clone().normalize(), 1.2), 2); await run(0.5); G.armed.draw(false, G.walker); return { before: h, after: [...ranch().pets.values()].map((p) => F(p.rec.hp)) }; });
    ok('nobody shot their own', await page.evaluate(() => [...ranch().pets.values()].every((p) => p.rec.hp > 0.89)));
    await go('fall', async () => { await run(3); for (const p of ranch().pets.values()) p.fright = 0; G.outdoors.ride(P1); await run(0.5); const on = !!G.mount; G.fall(); await run(1); const m = G.mode; await until(() => G.mode === 'foot' || G.mode === 'helm' || G.mode === 'fly', 25); await run(2); return { on, m, mode: G.mode, mount: !!G.mount, list: ranch()?.stable.list.map((b) => [b.name, b.at.in, F(b.hp)]) }; }); await look('last-fallen');
    ok('all five are still somewhere', await page.evaluate(() => G.deals.p.beasts.list.length === 5 && !G.mount));
    await go('away on the spot', async () => { if (G.mode === 'foot') { const p = [...ranch().pets.values()][0]; if (p) G.outdoors.ride(p); await run(0.5); } const on = !!G.mount, s = G.world.sys.star, L = BEASTS; void L; const n = (await import('/src/universe/galaxy.ts')).starsNear(s.pos, 30).find((q) => q.seed !== s.seed); G.board?.(); await run(0.3); G.arrive(n, -1); await run(2); return { on, mode: G.mode, mount: !!G.mount, list: G.deals.p.beasts.list.map((b) => [b.name, b.at.in]) }; });
    await go('camp', () => site('camp', { back: 34, air: true }));
    await go('a brave one', async () => { G.deals.p.beasts.list.length = 0; await run(1); window.P1 = await beast(specOf0(), 1.9, 5, { seed: 5, trust: 0.9, follow: true, temper: 'brave' }); await arm(ARMS[0].id); const f = G.armed.fight; if (!f) return 'no fight'; const n0 = f.standing; let guard = 0, near = 99; const minds = {}; for (let i = 0; i < 24; i++) { G.armed.kit.shield = 999; const g = f.guards.find((q) => q.state !== 'down'); if (i < 3) await keep('Mouse0', 0.3); await run(1); minds[P1.mind] = (minds[P1.mind] ?? 0) + 1; if (P1.mind === 'guard') guard++; if (i === 8) { const at = P1.pos.clone(); face(at.addScaledVector(at.clone().normalize(), 1.5)); await see(); } } return { guards: n0, left: f.standing, minds, hp: F(P1.rec.hp), says: toasts() }; }); await look('last-fight');
    ok('not still riding', await page.evaluate(() => !G.mount));
  }
  if (part === 'worlds') for (let i = 0; i < 14; i++) await go('outside', (n) => outside((d) => d.creatures, 0.55, n), i);
  if (part === 'look') {
    await go('outside', () => outside());
    const SIZE = { dainty: 1.25, heavy: 1.7, colossus: 3, stilt: 1.9, cat: 1.5, biped: 1.6, ostrich: 1.5, sprawler: 1.8, hopper: 1.7, scuttler: 2.2, dome: 1.9 };
    for (const [i, a] of (more.length ? more : Object.keys(SIZE)).entries()) {
      await go(a, async ([a, i, size]) => { const p = window.P1 = await beast(specOf(a, 40 + i * 7, i % 3 === 1 ? 6 : 4), size, 9, { seed: 11 + i }); await run(0.5); G.outdoors.ride(p); await run(0.6); beside(p, 1, 3.2 + size * 1.5, 0.5, 1); return { half: F(p.steed.half), broad: p.steed.broad, back: F(p.steed.back), seat: F(p.steed.seatZ), T: F(p.build.spec.g.T), rows: p.build.spec.g.rows, paces: p.paces }; }, [a, i, SIZE[a]]);
      await look(`${a}-stand`);
      await go('gallop', async () => { window.EYE = null; const p = P1; G.input.fake('KeyW', true); G.input.fake('ShiftLeft', true); await run(3.2); const s = p.speed; beside(p, 1, 3.2 + p.size * 1.6, 0.2, 0.6); G.step(1e-5); return { v: F(s), stride: F(p.steed.bear.stride), beta: F(p.steed.beta.value), aloft: p.aloft }; });
      await look(`${a}-gallop`);
      await go('off', async () => { window.EYE = null; G.input.fake('KeyW', false); G.input.fake('ShiftLeft', false); away(P1); await run(0.3); });
    }
  }

  if (part === 'tame') for (const [nth, kind] of (more.length ? more : ['0']).map((m) => [+m.split(':')[0], m.split(':')[1] ?? null])) {
    await go('outside', (n) => outside((d) => d.creatures, 0.55, n), nth);
    await go('stock', () => { for (const [k, n] of [['berry', 6], ['fibre', 6], ['resin', 4], ['egg', 3], ['frost', 3], ['sulphur', 3], ['copper', 3], ['silicate', 3]]) G.pack.add(k, n); return G.pack.count('berry'); });
    await go('meet', async (kind) => { window.N0 = ranch().stable.list.length; window.W1 = await meet(26, 0, kind); return W1 && { name: W1.name, size: F(W1.size), fierce: W1.fierce, calm: W1.calm, shy: W1.shy, arche: W1.build.spec.g?.arche, wide: F(W1.wide), long: F(W1.long) }; }, kind);
    await go('near', () => befriend(W1, 60, 'near')); await look(`tame${nth}-near`);
    await go('befriend', () => befriend(W1, 160)); await look(`tame${nth}-buck`);
    await go('lose', () => stay(-1)); await go('fallen', async () => { await run(0.5); return toasts(); }); await look(`tame${nth}-thrown`);
    await go('again', async () => { const w = W1, tell = () => [w.here, F(w.at(new V()).distanceTo(G.walker.pos)), ranch().taming.who?.key === w.key, F(ranch().taming.meeting(w).gone - ranch().taming.t)]; const a = tell(); await run(3); const b = tell(), r = await befriend(W1, 60); return { a, b, c: tell(), ...r }; });
    await go('stay', () => stay(1)); await look(`tame${nth}-won`);
    ok('it is ours', await page.evaluate(() => ranch().stable.list.length === N0 + 1 && G.mount?.rec === ranch().stable.list.at(-1)));
  }
  done();
};

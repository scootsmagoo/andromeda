// Beasts: taming them, riding them, and everything they get up to. `node tools/shot.mjs tools/beasts.mjs [part] [...]`
//   tame [nth ...]     walks up to something on the nth world with something to walk up to, by the keys, until it is ridden
//   fly                calls something large down out of the sky, rides it off the ground, climbs, dives, glides, lands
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
      const b = { id: S.next++, name: B.suggestName(seed + S.next, S.list.map((q) => q.name)), species: 'thing', note: '', build: spec, size, ph: 0.3, shade: 0.5, seed, temper: 'brave', tastes: B.tastesOf(seed), trust: 0.6, hp: 1, full: 0.7, sleek: 1, from: { world: '', type: R.body.def.type, tempK: R.body.def.tempK, star: '' }, at: { in: 'ship' }, follow: false, tack: { straps: true, saddle: true, bags: true, lamp: true, blanket: seed % 5 }, far: 0, since: 0, dig: 1e9, ...more };
      S.list.push(b); R.place(b, at); const p = R.make(b); lens(p); p.put(at, W.fwd.clone().cross(u)); await until(() => p.steed.ready, 30); return p;
    };
    window.away = (p) => { const R = ranch(); if (p.ridden) G.dismount(); R.stable.list.splice(R.stable.list.indexOf(p.rec), 1); R.forget(p); };
    /** A picture from beside something. `k` which side, metres off and up. */
    window.beside = (p, right = 1, off = 1, high = 0.3, fore = 0) => { const u = p.pos.clone().normalize(), s = p.face.clone().cross(u), q = G.near.body.quat, o = G.near.body.pos, h = p.steed.back; const eye = p.pos.clone().addScaledVector(s, right * off).addScaledVector(p.face, fore).addScaledVector(u, h * high + 0.4), to = p.pos.clone().addScaledVector(u, h * 0.85 + 0.25).sub(eye).normalize();
      window.EYE = () => { const x = to.clone().cross(u).normalize(), y = x.clone().cross(to), M = new (G.camera?.matrix ?? G.world.camera.matrix).constructor().makeBasis(x, y, to.clone().negate()); return { eye: eye.clone().applyQuaternion(q).add(o), quat: G.camQuat.clone().setFromRotationMatrix(M).premultiply(q) }; }; };
    /** Lets a picture be taken from somewhere other than where the player is looking from. */
    window.lens = (p) => { const P = p.constructor.prototype; if (P.lens) return; P.lens = true; const cam = P.camera; P.camera = function (pos, quat, on, dt) { cam.call(this, pos, quat, on, dt); if (window.EYE) { const e = window.EYE(); pos.copy(e.eye); quat.copy(e.quat); } }; };
    window.ARCHES = ['dainty', 'heavy', 'colossus', 'stilt', 'cat', 'biped', 'ostrich', 'sprawler', 'hopper', 'scuttler', 'dome'];
    window.specOf = (arche, seed, limbs) => { const like = G.near.life.everyone.find((s) => s.spec?.g).spec, r = new Rng(seed), H = body.heritage(r); if (limbs) H.limbs = limbs; return { kind: 'ground', spec: { ...like, g: body.genome(arche, H, r), seed, hunts: 0 } }; };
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
        const on = T.who === w, n = on ? T.nerve : 0, d = w.at(new V()).distanceTo(G.walker.pos) - w.wide; worst = Math.max(worst, n);
        eye(); const m = T.meeting(w), say = toasts().at(-1) ?? ''; if (say !== last) { last = say; log.push(`${F(G.time - t0, 0)}s ${say}`); }
        if (m.rush > 0) { G.input.fake('KeyW', false); await keep('KeyD', 0.5); continue; }
        const act = G.outdoors?.act ?? null, p = prompts();
        if (d < 2.4 || (m.bluffs > 0 && /Throw/.test(p))) { G.input.fake('KeyW', false); went = false; if (stopAt === 'near') break; if (n < 0.6 && /Hold out|Lay|Climb|Throw/.test(p) && !/nothing|even|round/.test(p)) { await keep('KeyE', /Climb|Throw/.test(p) ? 0.1 : 1.7); await run(0.4); } else await run(0.3); if (d > 2) went = true; }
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
    await go('again', async () => { const w = W1, tell = () => [w.here, F(w.at(new V()).distanceTo(G.walker.pos)), ranch().taming.who === w, F(ranch().taming.meeting(w).gone - ranch().taming.t)]; const a = tell(); await run(3); const b = tell(), r = await befriend(W1, 60); return { a, b, c: tell(), ...r }; });
    await go('stay', () => stay(1)); await look(`tame${nth}-won`);
    ok('it is ours', await page.evaluate(() => ranch().stable.list.length === N0 + 1 && G.mount?.rec === ranch().stable.list.at(-1)));
  }
  done();
};

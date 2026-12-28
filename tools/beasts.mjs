// Beasts: taming them, riding them, and everything they get up to. `node tools/shot.mjs tools/beasts.mjs [part] [...]`
//   look [arche ...]   one of every body plan with the player on it, standing and at a gallop
import { play } from './lib/play.mjs';

export default async (page, shot, base, args) => {
  const { go, look, ok, done } = await play(page, shot, base), [part = "all", ...more] = args;
  await page.evaluate(async () => {
    const body = await import('/src/render/life-body.ts'), { Rng } = await import('/src/core/rng.ts'), B = await import('/src/universe/beasts.ts'), { generateSystem } = await import('/src/universe/system.ts'), { starsNear } = await import('/src/universe/galaxy.ts');
    window.BEASTS = B; window.ranch = () => G.field.layers.find((l) => l.whistle) ?? null;
    /** Out of the ship on the first world that suits, by day, on dry open ground. */
    window.outside = async (want = (d) => d.creatures && d.type === 'terran', sun = 0.55, nth = 0) => {
      const g = G, w = g.world;
      for (const s of [w.sys.star, ...starsNear(w.sys.star.pos, 60)]) { const sys = generateSystem(s); for (const [i, d] of sys.planets.entries()) {
        if (!d.atmosphere || !want(d) || nth-- > 0) continue;
        if (g.walker) { g.board?.(); await run(0.2); }
        if (w.sys.star.seed !== s.seed) g.arrive(s, i); await run(0.5);
        const b = w.planets[i], R = b.def.radius, f = g.flight; let dir = null, best = 9;
        for (let k = 0; k < 400; k++) { const z = 0.8 - k * 0.004, a = k * 2.4, r = Math.sqrt(1 - z * z), q = new V(Math.cos(a) * r, z, Math.sin(a) * r), h = b.heightAt(q); if (b.def.ocean && h < 4 || h > 900 || b.terrain.urban(q.x, q.y, q.z) > 0) continue; const e = new V(0, 1, 0).cross(q).normalize(), n = q.clone().cross(e); let c = 0; for (const [x, y] of [[60, 0], [-60, 0], [0, 60], [0, -60], [20, 20]]) c += Math.abs(b.heightAt(q.clone().multiplyScalar(R).addScaledVector(e, x).addScaledVector(n, y).normalize()) - h) / 60; if (c < best) { best = c; dir = q; } if (best < 0.12) break; }
        hour(b, dir, sun);
        g.put({ key: 'x', name: 'x', kind: 'x', pos: dir.clone().multiplyScalar(R).applyQuaternion(b.quat).add(b.pos), radius: 0, body: b, city: { index: -1, wild: true, seed: 1, name: 'x', faction: -1, radius: 120, dome: false, x: dir.x, y: dir.y, z: dir.z, h: b.heightAt(dir) } }, true);
        await until(() => f.mode === 'landed', 90); if (g.talk.isOpen) await tap('Escape'); await tap('KeyE'); await until(() => g.mode === 'foot', 12); await until(() => !!ranch(), 10); await run(1);
        return { world: d.name, type: d.type, mode: g.mode, kinds: g.near.life.everyone.map((s) => `${s.plan} ${s.name} ${s.spec?.g?.arche ?? s.spec?.shape?.kind ?? ''} ${F(s.spec?.size ?? 0)}`) };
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
  const run = (p) => part === 'all' || part === p;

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
  void ok; void run;
  done();
};

// Body plans of their own (src/render/life-plans). `tools/shot.sh` or `node tools/shot.mjs tools/beastplans.mjs <part> [...]`
//   see <id[:seed]> ...   one group of each, stood in front of you: from some way off, from close by, moving, and at night
//   world [nth] [type]    what the nth living world was dealt, and a look at every kind where it lives
//   shoot <id> ...        shoots one until it lies down      ram <id> ...   drives into one
//   ride <id>             tames one by decree, gets on, and goes for a run
//   cost [nth]            what all of them together cost a frame
import { play } from './lib/play.mjs';
export default async (page, shot, base, args) => {
  const { go, look, ok, done } = await play(page, shot, base), [part = 'see', ...more] = args ?? [];
  await page.evaluate(async () => {
    const P = await import('/src/render/life-plans/index.ts'), { generateSystem } = await import('/src/universe/system.ts'), { starsNear, decodeAddress } = await import('/src/universe/galaxy.ts'), { tangents } = await import('/src/render/life-mesh.ts'), { Rng } = await import('/src/core/rng.ts'); window.PL = P; window.RNG = Rng;
    window.outside = async (nth = 0, type = null, sun = 0.5, wet = false) => {
      const g = G, w = g.world, from = decodeAddress('6PS-7P3-BKO-0') ?? w.sys.star;
      for (const s of [from, ...starsNear(from.pos, 60)]) { const sys = generateSystem(s); for (const [i, d] of sys.planets.entries()) {
        if (!d.atmosphere || !(type ? d.type === type : ['terran', 'ocean', 'exotic'].includes(d.type)) || nth-- > 0) continue;
        if (w.sys.star.seed !== s.seed) g.arrive(s, i); await run(0.5);
        const b = w.planets[i], R = b.def.radius, f = g.flight; let dir = null, best = 9;
        for (let k = 0; k < 900; k++) { const z = 0.8 - k * 0.0017, a = k * 2.4, r = Math.sqrt(1 - z * z), q = new V(Math.cos(a) * r, z, Math.sin(a) * r), h = b.heightAt(q); if (b.def.ocean && (h < 4 || h > 60) || h > 1500 || b.terrain.urban(q.x, q.y, q.z) > 0) continue; const e = new V(0, 1, 0).cross(q).normalize(), n = q.clone().cross(e); let c = 0; for (const [x, y] of [[60, 0], [-60, 0], [0, 60], [0, -60], [20, 20]]) c += Math.abs(b.heightAt(q.clone().multiplyScalar(R).addScaledVector(e, x).addScaledVector(n, y).normalize()) - h) / 60; if (wet) { const at = (x, y) => b.heightAt(q.clone().multiplyScalar(R).addScaledVector(e, x).addScaledVector(n, y).normalize()), lo = Math.min(at(140, 0), at(-140, 0), at(0, 140), at(0, -140)); if (lo > -1) continue; } if (c < best) { best = c; dir = q; } if (best < 0.14) break; }
        hour(b, dir, sun);
        g.put({ key: 'x', name: 'x', kind: 'x', pos: dir.clone().multiplyScalar(R).applyQuaternion(b.quat).add(b.pos), radius: 0, body: b, city: { index: -1, wild: true, seed: 1, name: 'x', faction: -1, radius: 120, dome: false, x: dir.x, y: dir.y, z: dir.z, h: b.heightAt(dir) } }, true);
        await until(() => f.mode === 'landed', 90); if (g.talk.isOpen) await tap('Escape'); await tap('KeyE'); await until(() => g.mode === 'foot', 12); await run(1);
        // Away from the ship.
        const W = g.walker; stand(W.pos.clone().addScaledVector(W.fwd, 70), W.fwd); await run(0.5); g.armed.kit.safe = true;
        return { world: d.name, type: d.type, mode: g.mode, kinds: g.near.life.everyone.map((q) => `${q.plan}${q.kin ? ':' + q.kin.id : ''} ${q.name}`) };
      } }
      return 'nowhere';
    };
    /** A group of a plan, `m` metres ahead. */
    window.bring = async (id, seed = 1, m = 14, side = 0, n = 0) => {
      const life = G.near.life, W = G.walker, sp = PL.summon(life, id, seed), u = W.pos.clone().normalize(), p = W.pos.clone().addScaledVector(W.fwd, m).addScaledVector(W.fwd.clone().cross(u), side), dir = p.clone().normalize(), [e] = tangents(dir); void e;
      const lush = life.lush, size = sp.size; sp.roam = () => {}; Object.defineProperty(sp, 'size', { value: 0.01, configurable: true }); const had = { ...sp.spec }; Object.assign(sp.spec, { often: 1, habitat: 'any', group: n ? [n, n] : sp.spec.group }); Object.defineProperty(life, 'lush', { value: false, configurable: true });
      const site = life.site; life.site = () => ({ h: 50, slope: 0, green: 1, urban: 0, lava: 0 }); sp.spawn({ key: `t${id}${seed}`, dir, seed: 1 }, new RNG(seed * 7 + 3)); life.site = site; Object.defineProperty(sp, 'size', { value: size, configurable: true }); Object.defineProperty(life, 'lush', { value: lush, configurable: true }); Object.assign(sp.spec, { habitat: had.habitat });
      window.SP = sp; window.H1 = sp.herds[0]; if (!H1) return 'nobody came'; H1.until = 30; window.W1 = H1.list[0]; await until(() => sp.close && W1.seen, 60); let t = 0; while (!sp.close && t++ < 800) { await run(0.03); await new Promise((r) => setTimeout(r, 1)); }
      return { name: sp.name, note: sp.note, n: H1.list.length, size: F(sp.spec.size), kind: sp.spec.nature?.kind, tris: sp.close && sp.close.mesh.geometry.index.count / 3, far: sp.wide && sp.wide.mesh.geometry.index.count / 3, mass: F(W1.mass, 0), hp: F(W1.hp, 0) };
    };
    /** Looks at one from `m` metres, `a` round it, at the height of its middle. */
    window.from = async (m, a = 0.6, hi = 0, w = W1) => {
      const u = w.p.clone().normalize(), b = G.near.body, sun = b.sunDir.clone().applyQuaternion(b.quat.clone().invert()), s = level(sun, w.p), x = s.dot(H1.e), z = s.dot(H1.n), q = Math.atan2(x, z) + 0.5, f = H1.e.clone().multiplyScalar(Math.sin(q)).addScaledVector(H1.n, Math.cos(q)); w.head = q - a; const mid = () => w.p.clone().addScaledVector(u, hi || (SP.height(w) ?? w.s) * 0.5);
      G.save.third = G.walker.third = false; if (G.armed.drawn) G.armed.draw(false, G.walker); stand(w.p.clone().addScaledVector(f, m), f.clone().negate()); face(mid()); G.walker.vel.set(0, 0, 0); await run(0.5, 1 / 30, () => { w.head = q - a; }); stand(w.p.clone().addScaledVector(f, m), f.clone().negate()); face(mid()); await run(0.034); face(mid()); };
    window.gone = () => { const l = G.near.life; if (!window.SP) return; SP.herds.length = 0; l.species.splice(l.species.indexOf(SP), 1); for (const k of ['close', 'wide']) if (SP[k]) SP[k].mesh.count = 0, SP[k].mesh.visible = false; };
  });
  await page.addStyleTag({ content: '.hud, [class^="hud"] { visibility: hidden !important; }' });
  if (part === 'see') {
    await go('outside', ([t]) => outside(0, t), [process.env.TYPE || null]);
    for (const q of more) {
      const [id, seed = '1'] = q.split(':'), r = await go(q, ([i, s]) => bring(i, +s, 16), [id, seed]); ok(`${id} is there`, !!r?.tris); const big = r?.size > 4;
      await go('far', async (b) => { await run(1.5); await from(b ? 26 : 12, 0.9, b ? 5 : 1); }, big); await look(`plan-${id}-far`);
      await go('near', async (b) => { await run(1); await from(b ? 12 : 3.4 + W1.s * 1.4, 0.45); return { y: SP.height(W1), s: W1.s }; }, big); await look(`plan-${id}-near`);
      if (!process.env.QUICK) { await go('walk', async (b) => { const u = W1.p.clone(); H1.calm = 0; W1.rein = { dx: 0.3, dz: 1, want: SP.pace * 1.4, down: 0, crouch: 0, look: 0, up: 0 }; await run(2.2); await from(b ? 22 : 4 + W1.s * 2, 1.5); return { went: F(W1.p.distanceTo(u)), v: F(W1.v) }; }, big); await look(`plan-${id}-walk`); await go('rest', () => { W1.rein = null; }); }
      if (process.env.NIGHT) { await go('night', async () => { const t = G.time; window.T0 = t; hour(G.near.body, W1.p, -0.25); await run(1.5); await from(4 + W1.s * 1.8, 0.5); }); await look(`plan-${id}-night`); await go('day', () => hour(G.near.body, W1.p, 0.5)); }
      await go('gone', () => gone());
    }
  }
  done();
};

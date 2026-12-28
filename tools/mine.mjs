// Digs for a living: finds ore on several sorts of world, cuts it with real input, bangs it, opens the pack, makes things and sells the rest.
// Run a dev server, then: SKY=small SHOTS=shots node tools/shot.mjs tools/mine.mjs [look|cut|bomb|pack|sell ...] [type=ice,molten]
import { play } from './lib/play.mjs';
export default async (page, shot, base, args) => {
  const { go, look, ok, done } = await play(page, shot, base);
  const types = (args.find((a) => a.startsWith('type=')) ?? 'type=desert,ice,molten,terran').slice(5).split(','), want = args.filter((a) => !a.includes('=')), all = !want.length, on = (k) => all || want.includes(k);
  await page.evaluate(async () => {
    const { explorable } = await import('/src/universe/sites.ts'), { generateSystem } = await import('/src/universe/system.ts'), { starsNear } = await import('/src/universe/galaxy.ts');
    /** Gets out somewhere on a world of a sort. */
    window.world = async (type, nth = 0, sun = 0.5) => {
      const g = G, w = g.world;
      for (const s of [w.sys.star, ...starsNear(w.sys.star.pos, 40)]) for (const [i, d] of generateSystem(s).planets.entries()) {
        if (d.type !== type || !explorable(d) || nth-- > 0) continue;
        if (g.walker) { g.board?.(); await run(0.2); }
        if (g.world.sys.star.seed !== s.seed) { g.arrive(s, i); await run(0.5); }
        const b = w.planets[i], f = g.flight, R = b.def.radius;
        let dir = null;
        for (let k = 0; k < 400 && !dir; k++) { const a = k * 2.4 + 1, z = 0.6 - k * 0.003, r = Math.sqrt(1 - z * z), q = new V(Math.cos(a) * r, z, Math.sin(a) * r), h = b.heightAt(q); if (h > 20 && h < 500 && !b.terrain.cityAt(q.x, q.y, q.z, 3)) { const e = new V(0, 1, 0).cross(q).normalize(), t = q.clone().addScaledVector(e, 25 / R).normalize(); if (Math.abs(b.heightAt(t) - h) < 4) dir = q; } }
        hour(b, dir, sun);
        const h = b.heightAt(dir), city = { index: -1, wild: true, seed: 1, name: 'Nowhere', faction: -1, radius: 120, dome: false, x: dir.x, y: dir.y, z: dir.z, h };
        g.put({ key: 'fz', name: 'Nowhere', kind: '', pos: dir.clone().multiplyScalar(R + h).applyQuaternion(b.quat).add(b.pos), radius: 0, body: b, city }, true);
        await until(() => f.mode === 'landed', 90); if (f.mode !== 'landed') return ['did not land', f.mode];
        if (g.talk.isOpen) await tap('Escape'); await tap('KeyE'); await until(() => g.mode === 'foot', 12);
        window.MINE = g.field.layers.find((l) => l.works); await run(6);
        return { world: b.def.name, type, gravity: F(b.def.gravity), lodes: MINE.works.lodes.size, forms: tally() };
      }
      return 'none found';
    };
    window.tally = () => { const n = {}; for (const l of MINE.works.lodes) { const k = l.name; n[k] = (n[k] ?? 0) + 1; } return n; };
    window.lodes = (f = () => true) => [...MINE.works.lodes].filter((l) => !l.done && f(l)).sort((a, b) => a.slot.pos.distanceTo(G.walker.pos) - b.slot.pos.distanceTo(G.walker.pos));
    /** Stands `back` metres from one, on the sunny side. */
    window.before = async (l, back = 6, up = 0.7) => {
      const b = G.world.nearest, u = l.up, sun = b.sunDir.clone().applyQuaternion(b.quat.clone().invert()), e = level(sun, l.slot.pos).applyAxisAngle(u, 0.7);
      stand(l.slot.pos.clone().addScaledVector(e, back + l.reach), e.clone().negate()); face(l.slot.pos.clone().addScaledVector(u, up)); await until(() => l.form, 20); await run(0.7); face(l.slot.pos.clone().addScaledVector(u, up)); await run(0.1);
      window.L = l; return { name: l.name, left: l.left, far: F(l.slot.pos.distanceTo(G.walker.pos)) };
    };
    /** Keeps the crosshair on the bright seam, or on the rock, for as long as the button is down, and lets go when it is getting hot. */
    window.dig = async (l, secs, well = true) => {
      const M = MINE, C = M.cutter; let down = false, t = 0, well1 = 0, n = 0;
      while (t < secs && !l.done) {
        const go = !C.stuck && (down ? C.heat < 0.93 : C.heat < 0.15); if (go !== down) { G.input.fake('Mouse0', go); down = go; }
        const i = l.hp.findIndex((_, k) => !(l.gone & (1 << k))), p = well && C.seam.lode === l && C.seam.k > 0.3 ? C.seam.at : l.mid(i, new V());
        const c = G.walker.pos.clone().addScaledVector(l.up, 0); void c; aimAt(p); await run(1 / 30); t += 1 / 30; if (C.cutting) n++; if (C.fx.flow > 0.3) well1++;
      }
      G.input.fake('Mouse0', false); await run(0.05); return { secs: F(t), left: l.left, onSeam: F(well1 / Math.max(1, n)) };
    };
    /** Points the camera, wherever it is, at something. */
    window.aimAt = (p) => { const W = G.walker, on = W.on, u = on.up(W.pos, new V()), from = on.toLocal(G.camPos, new V()), to = p.clone().sub(from).normalize(); W.fwd.copy(to).addScaledVector(u, -to.dot(u)).normalize(); W.pitch = Math.asin(Math.max(-1, Math.min(1, to.dot(u)))); };
    window.pack = () => ({ ...G.pack.all });
  });
  if (on('look')) for (const t of types) {
    const r = await go(t, (t) => world(t), t);
    ok(`ore on the ${t} world`, r?.lodes > 5);
    await go('a walk', () => { const l = lodes(); const u = G.walker.pos.clone().normalize(); face(l[0].slot.pos.clone().addScaledVector(u, 1)); return l.slice(0, 6).map((x) => `${x.name} ${F(x.slot.pos.distanceTo(G.walker.pos), 0)} m`); });
    await look(`mine-${t}-far`);
    const seen = await go('kinds', () => { const k = {}; for (const l of lodes()) k[l.spec.form] ??= l.spec.id; return k; });
    for (const [form, id] of Object.entries(seen)) { await go(form, async (id) => before(lodes((l) => l.spec.id === id)[0]), id); await look(`mine-${t}-${form}`); }
  }
  if (on('close')) for (const t of types) {
    await go(t, (t) => world(t), t);
    const seen = await go('kinds', () => { const k = {}; for (const l of lodes()) k[l.name] ??= l.spec.id; return Object.values(k).slice(0, 14); });
    await page.evaluate(() => { G.save.third = G.walker.third = false; document.querySelector('.hud').style.visibility = 'hidden'; });
    for (const [i, id] of seen.entries()) { await go(`${i}`, async (id) => before(lodes((l) => l.spec.id === id)[0], 2.6, 1), id); await look(`close-${t}-${i}`); }
  }
  if (on('cut')) for (const t of types) {
    await go(t, (t) => world(t), t);
    await go('before one', async () => before(lodes((l) => l.spec.tier === 1)[0], 5, 0.9));
    await look(`cut-${t}-0`);
    const a = await go('cut', async () => { const p0 = pack(), r = await dig(L, 2.4); G.input.fake('Mouse0', true); aimAt(MINE.cutter.seam.at); await run(0.2, 1 / 30, () => aimAt(MINE.cutter.seam.at)); return { ...r, p0, heat: F(MINE.cutter.heat) }; });
    await look(`cut-${t}-1`);
    await go('from the side', async () => { const W = G.walker; W.on.up(W.pos, new V()); return F(MINE.cutter.fx.on); });
    await page.evaluate(() => { G.save.third = G.walker.third = false; });
    await go('from inside', async () => { await run(0.5, 1 / 30, () => aimAt(MINE.cutter.seam.at)); return { cutting: MINE.cutter.cutting, heat: F(MINE.cutter.heat) }; });
    await look(`cut-${t}-2`);
    const b = await go('a piece off', async () => { const n = L.left; let t = 0; while (L.left === n && t < 12) { await dig(L, 0.1); t += 0.1; } await run(0.12); return { t: F(t), left: L.left }; });
    await look(`cut-${t}-3`);
    await page.evaluate(() => { G.save.third = G.walker.third = true; });
    const c = await go('the rest', async () => { const r = await dig(L, 60); await run(4); return { ...r, pack: pack(), units: L.spec.units, pops: document.querySelector('.pops')?.textContent, mined: Object.values(G.save.purse.mined) }; });
    await look(`cut-${t}-4`);
    ok(`all of it came to the player on the ${t} world`, c?.left === 0 && Object.values(c.pack).reduce((x, y) => x + y, 0) >= c.units);
    void a; void b;
  }
};

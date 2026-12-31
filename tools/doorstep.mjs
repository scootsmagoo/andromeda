// Walks up to every ship from all round, as somebody who wants to get in would, and says where the feet stop and whether E is offered.
// Run a dev server, then: SHOTS=shots node tools/shot.mjs tools/doorstep.mjs [wild|town] [ship ...]
import { play } from './lib/play.mjs';
export default async (page, shot, base, [where = 'wild', ...ships]) => {
  const { go, look, ok, done } = await play(page, shot, base);
  if (!ships.length) ships = ['wayfarer', 'needle', 'corsair', 'drayhorse', 'bulwark', 'palatine'];
  await page.evaluate(() => {
    /** From `R` metres off along a bearing, straight at the ship. */
    window.approach = async (deg, R) => {
      const W = G.walker, b = W.on.body, at = b.toLocal(G.flight.pos, new V()), u = at.clone().normalize(), e = new V(0, 1, 0).cross(u).normalize(), n = u.clone().cross(e), a = deg * Math.PI / 180, d = e.multiplyScalar(Math.cos(a)).addScaledVector(n, Math.sin(a));
      stand(at.clone().addScaledVector(d, R), d.clone().negate()); await run(0.1); const from = W.pos.clone(); let seen = null, still = 0, last = W.pos.clone();
      G.input.fake('KeyW', true);
      for (let t = 0; t < 30 && still < 0.6; t += 0.1) { face(at); W.pitch = 0; await run(0.1); if (W.pos.distanceTo(last) < 0.05) still += 0.1; else still = 0; last.copy(W.pos); if (seen === null && /Board the ship/.test(prompts())) seen = F(W.pos.distanceTo(at), 1); if (W.pos.distanceTo(at) < 1.5) break; }
      G.input.fake('KeyW', false); await run(0.1);
      const p = at.clone().sub(W.pos), up = p.dot(u); return { deg, stop: F(Math.sqrt(Math.max(0, p.lengthSq() - up * up)), 1), seen, door: F(G.doorway(W.pos.clone().applyQuaternion(b.quat).add(b.pos)), 1), says: prompts().slice(0, 60) };
    };
  });
  for (const id of ships) {
    const r = await go(id, async (a) => {
      if (G.walker) G.board(); await run(0.3); G.save.purse.ship = a.id; G.refit(false); await run(0.5);
      if (a.where === 'town') { const { capitalStars } = await import('/src/universe/civ.ts'), { starsNear } = await import('/src/universe/galaxy.ts'), { generateSystem } = await import('/src/universe/system.ts'); G.arrive(starsNear(capitalStars()[0].star.pos, 20).find((s) => generateSystem(s).planets.some((p) => p.cities.length > 1)), -1); await run(1); const m = G.locals.marks.find((q) => q.city && q.key[0] === 'c'); hour(m.body, new V(m.city.x, m.city.y, m.city.z), 0.5); G.travel(m.key, 'appear'); await until((g) => g.flight.mode === 'landed', 60); await run(2); await tap('KeyE'); await until((g) => g.mode === 'foot', 12); }
      else await site('ruin', { back: 200 });
      await run(3); const W = G.walker, f = G.flight, rows = []; for (let k = 0; k < 12; k++) rows.push(await approach(k * 30, G.ship.radius + 14));
      await tap('KeyE'); await run(0.5);
      return { ship: G.save.purse.ship, boarded: G.mode === 'ship', mode: f.mode, radius: F(G.ship.radius, 1), ramp: G.ship.ramp.toArray().map((v) => F(v, 1)), rows };
    }, { id, where });
    if (r?.rows) { console.log(id, r.mode, 'radius', r.radius, 'ramp', r.ramp.join(',')); for (const q of r.rows) console.log('  ', JSON.stringify(q)); ok(`${id}: E is offered from every side, bar one with a rock or a car in the way`, r.rows.filter((q) => q.seen === null || !/Board the ship/.test(q.says)).length <= 1); if (r?.rows) ok(`${id}: and E gets in`, r.boarded); }
    await go('look', async () => { await see(); }); await look(`door-${where}-${id}`);
  }
  await done();
};

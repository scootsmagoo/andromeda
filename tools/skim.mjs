// The ship and the walker among trees, stones and walls out in the open. Walks through the thickest wood there is with a clock on it,
// flies the ship into trees, a boulder and a wreck at several speeds, lands in a wood, and looks at what is left.
// Run a dev server, then: SKY=small SHOTS=shots node tools/shot.mjs tools/skim.mjs
import { play } from './lib/play.mjs';
export default async (page, shot, base) => {
  const { go, look, ok, done } = await play(page, shot, base);
  const r = await go('there', async () => { let r; for (let nth = 0; nth < 7; nth++) { r = await site('wreck', { type: 'terran', nth }); if (!r?.built) break; await run(3); window.ST = (await import('/src/game/solids.ts')).standing(G.walker.on.body); if (ST.list(G.walker.pos, 260).filter((t) => t.kind === 'tree' && t.h > 5).length > 150) break; } return { ...r, patches: ST.patches.length, field: !!ST.field }; });
  ok('stands', !!r.patches && r.field);
  const w = await go('wood', async () => {
    const B = G.walker.on.body, p = G.walker.pos.clone(), u = p.clone().normalize(), e = new V(0, 1, 0).cross(u).normalize(), f = u.clone().cross(e); let best = 0, at = null, rock = null;
    for (let x = -700; x <= 700; x += 14) for (let z = -700; z <= 700; z += 14) { if (Math.hypot(x, z) < 90) continue; const q = p.clone().addScaledVector(e, x).addScaledVector(f, z); q.setLength(B.def.radius + B.heightAt(q.clone().normalize())); const l = ST.list(q, 14), n = l.filter((t) => t.kind === 'tree').length; if (n > best) { best = n; at = q; } for (const t of l) if (t.kind === 'rock' && t.h > (rock?.h ?? 2)) rock = t; }
    window.ROCKY = rock; window.WOOD = at; window.ROCK = rock && { at: rock.at.clone(), h: rock.h, r: rock.r }; return { best, rock: rock && { h: F(rock.h), r: F(rock.r) } };
  });
  if (w.best) {
    ok('walks a wood', !(await go('walk the wood', async () => {
      const B = G.walker.on.body; stand(WOOD.clone(), new V(1, 0.3, 0.2)); await run(2); const W = G.walker, plain = Object.getPrototypeOf(W).update; let ms = 0, n = 0, inn = 0, worst = 0; const cam = Object.getPrototypeOf(W).camera;
      W.update = function (...a) { const t = performance.now(), r = plain.apply(this, a), d = performance.now() - t; ms += d; worst = Math.max(worst, d); n++; return r; }; let cs = 0; if (cam) W.camera = function (...a) { const t = performance.now(), r = cam.apply(this, a); cs += performance.now() - t; return r; };
      let far = 0; const from = W.pos.clone(), c = new V(); let camIn = 0;
      for (let k = 0; k < 8; k++) { stand(WOOD.clone(), level(new V(Math.cos(k * 0.8), Math.sin(k * 0.8) * 0.8, Math.sin(k * 0.8)), WOOD)); G.input.fake('KeyW', true); G.input.fake('ShiftLeft', true); await run(4, 1 / 60, () => { for (const t of ST.list(W.pos, 2)) if (t.kind === 'tree' && !t.small && W.pos.distanceTo(t.at) < t.r * 0.6) inn++; B.toLocal(G.world.camPos, c); if (ST.blocked(c)) camIn++; }); far = Math.max(far, W.pos.distanceTo(WOOD)); }
      G.input.fake('KeyW', false); G.input.fake('ShiftLeft', false); delete W.update; delete W.camera; window.INN = inn;
      return { frames: n, walkerMs: F(ms / n, 4), cameraMs: F(cs / n, 4), worst: F(worst), insideTrunk: inn, cameraInside: camIn, far: F(far) };
    })).insideTrunk);
    await look('skim-wood');
  }
  // `at`: what to fly at. `v`: how fast. Starts 90 m short of it, `up` metres over its foot.
  await page.evaluate(() => {
    window.skim = async (at, v, up, secs = 3) => {
      if (G.mode === 'foot') { G.board(); await run(0.3); } await until(() => G.mode === 'ship', 6); const f = G.flight, B = f.attached ?? G.world.nearest, u = at.clone().normalize(), e = new V(0, 1, 0).cross(u).normalize(); f.mode = 'fly'; f.auto = false; f.berth = null; f.gear = 0; const pos = at.clone().addScaledVector(e, -60); pos.setLength(Math.max(at.length() + up, B.def.radius + B.heightAt(pos.clone().normalize()) + 5));
      f.pos.copy(B.toWorld ? B.toWorld(pos, new V()) : pos.clone().applyQuaternion(B.quat).add(B.pos)); const d = at.clone().addScaledVector(u, up).sub(pos).normalize(), m = new G.world.camera.matrix.constructor().lookAt(new V(), d, u); f.quat.setFromRotationMatrix(m).premultiply(B.quat); f.vel.copy(d).multiplyScalar(v).applyQuaternion(B.quat); f.throttle = v / 300; const C = G.combat; C.shield = G.deals.stats.shield; const s0 = C.shield + C.hull; let v1 = v, lo = 1e9;
      const down0 = [...B.group.children].flatMap((g) => g.children).reduce((n, k) => n + (k.userData.down?.size ?? 0), 0); let shake = 0; f.up?.(new V());
      for (let t = 0; t < secs && G.mode === 'ship'; t += 1 / 60) { const D = d.clone().applyQuaternion(B.quat), k = f.vel.dot(D); if (G.combat.shield + G.combat.hull >= s0 && t < 90 / v) { const to = B.toLocal(f.pos, new V()).negate().add(at).addScaledVector(u, up); if (to.dot(e) > 4) f.vel.copy(to.normalize().multiplyScalar(v)).applyQuaternion(B.quat); } void k; void D; G.world.draw = () => {}; G.step(1 / 60); lo = Math.min(lo, f.vel.length()); shake = Math.max(shake, f.shake); if (t % 0.2 < 0.01) await new Promise((r) => setTimeout(r, 1)); const l = B.toLocal(f.pos, new V()); window.PASS = l.sub(at).dot(e) > 25; }
      const down = [...B.group.children].flatMap((g) => g.children).reduce((n, k) => n + (k.userData.down?.size ?? 0), 0) - down0; return { mode: G.mode, passed: window.PASS, slowest: F(lo), lost: F(s0 - C.shield - C.hull), whole: F(s0), felled: down, shake: F(shake) };
    };
  });
  if (w.best) { const a = await go('into the wood at 45', () => skim(WOOD, 45, 7, 2.6)); ok('trees go over', a.felled > 0 && a.mode === 'ship'); await look('skim-trees'); }
  if (w.rock) { const a = await go('at the boulder at 22', () => skim(ROCK.at, 22, 1.5, 4)); ok('bumps', a.lost > 0 && a.mode === 'ship'); await look('skim-rock'); }
  const x = await go('at the wreck at 20', async () => skim(await at(0, 0, 6), 20, 4, 4)); ok('the wreck is there', x.lost > 0); await look('skim-wreck');
  if (w.best) {
    const l = await go('landing in the wood', async () => { const f = G.flight, B = f.attached; const p = WOOD.clone().setLength(WOOD.length() + 70); f.pos.copy(p.applyQuaternion(B.quat).add(B.pos)); f.vel.set(0, 0, 0); f.mode = 'fly'; const s = G.flight.land; const say = G.flight.autoland?.() ?? null; await tap('KeyL'); void s; const t = await until(() => f.mode === 'landed', 50); await run(2); const c = B.toLocal(f.pos, new V()), near = ST.list(c, 5).filter((q) => q.kind === 'rock' && q.h > 1).length; return { say, t, mode: f.mode, rocks: near, ship: ST.ship }; });
    ok('lands', l.mode === 'landed'); await look('skim-landed');
    const o = await go('round the ship', async () => {
      await tap('KeyE'); await until(() => G.mode === 'foot', 12); await run(1.5); const B = G.walker.on.body, c = B.toLocal(G.flight.pos, new V()), start = F(G.walker.pos.distanceTo(c)); let inn = 0, stuck = 0; const from = G.walker.pos.clone(), H = ST.hull;
      for (let k = 0; k < 10; k++) { const u = c.clone().normalize(), e = new V(0, 1, 0).cross(u).normalize(), f = u.clone().cross(e), p = c.clone().addScaledVector(e, Math.cos(k * 0.628) * (G.flight.perf.radius + 5)).addScaledVector(f, Math.sin(k * 0.628) * (G.flight.perf.radius + 5)); stand(p, level(c.clone().sub(p), p)); G.input.fake('KeyW', true); let last = null; await run(6, 1 / 30, () => { const w = G.walker; if (!w) return; const l = w.pos.clone().sub(H.pos).applyQuaternion(H.inv), to = H.S.shove(l.x, l.y, l.z, 0.2); if (to && Math.hypot(to[0] - l.x, to[1] - l.z) > 0.15) inn++; }); G.input.fake('KeyW', false); void last; void stuck; }
      return { mode: G.mode, start, insideShip: inn, hull: !!H };
    }); ok('nobody walks into the ship', o.insideShip === 0 && o.hull); await look('skim-ship');
  }
  done();
};

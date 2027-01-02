// Hand weapons in both views: whether the crosshair, the shot and the hit mark agree, what a reload forgives, and what V does everywhere.
// Run a dev server, then: SHOTS=shots node tools/shot.mjs tools/gunplay.mjs [part ...]   Parts: aim feel views keys wheels
import { play } from './lib/play.mjs';
export default async (page, shot, base, args) => {
  const part = (p) => !args.length || args.includes(p), { go, look, ok, done } = await play(page, shot, base), J = JSON.stringify;
  await page.evaluate(() => {
    const g = window.andromeda;
    window.bring = async (cls) => { const f = g.flight; f.vel.set(0, 0, 0); f.throttle = 0; f.auto = false; g.trouble.rest(); const at = new V(0, 0, -700).applyQuaternion(f.quat).add(f.pos), c = g.locals.traffic.raise({ faction: 100, classes: [cls], at, from: 'here', against: null })[0]; await run(1.5); return c; };
    /** Everybody stands where they are put and does nothing about it. */
    window.dummies = () => { const F = g.armed.fight; F.lead = () => true; F.kit.safe = true; for (const x of F.guards) { x.state = 'fight'; x.hull = x.hullMax = 1e5; x.shield = 0; x.look.crouch = 0; } F.alarmed = true; return F; };
    /** Points the picture's middle at a place, footing axes, whichever view is up. */
    window.point = async (p) => { const w = g.walker; for (let i = 0; i < 14; i++) { await run(1 / 60, 1 / 60); const c = w.on.toLocal(g.camPos, new V()), d = p.clone().sub(c).normalize(), u = w.on.up(w.pos, new V()); w.pitch = Math.asin(Math.max(-1, Math.min(1, d.dot(u)))); w.fwd.copy(d).addScaledVector(u, -d.dot(u)).normalize(); } };
  });
  const aboard = () => go('aboard', async () => {
    const c = await bring('hauler'); G.locals.traffic.cripple(c.id); await run(3); G.armed.kit.give('carbine'); G.armed.kit.give('scatter'); G.armed.kit.give('longrifle'); G.armed.kit.current = 'carbine';
    const f = G.flight; f.pos.copy(c.pos).add(new V(-c.radius - 120, 30, 60)); f.vel.set(0, 0, 0); f.throttle = 0; await run(0.2); G.radio.open(c); await run(0.1); await tap('Digit2'); await tap('KeyL');
    const t = await until(() => f.mode === 'landed', 90); await until(() => G.boarding.deck?.ready, 30); await tap('KeyE'); await run(0.8); return [t, G.mode, G.armed.drawn, G.armed.fight?.guards.length];
  });
  if (part('aim') || part('feel') || part('views')) await aboard();
  if (part('aim')) {
    const r = await go('aim', async () => {
      const F = dummies(), D = G.boarding.deck, w = G.walker, out = {}, nodes = D.nodes;
      // Pairs of places that can see each other, near and far.
      const pairs = [];
      for (const [lo, hi] of [[1.5, 3], [4, 7], [9, 14], [16, 40]]) { let n = 0; for (let i = 0; i < 4000 && n < 5; i++) { const a = nodes[(i * 37) % nodes.length].pos, b = nodes[(i * 101 + 13) % nodes.length].pos, d = a.distanceTo(b); if (d < lo || d > hi || Math.abs(a.y - b.y) > 0.3 || !D.sight(a.clone().setY(a.y + 1.6), b.clone().setY(b.y + 1.2))) continue; pairs.push([a, b, d]); n++; } }
      const g = F.guards[0]; F.guards.slice(1).forEach((x) => { x.state = 'down'; x.gone = true; });
      for (const third of [true, false]) for (const ads of [false, true]) {
        const T = { n: 0, on: 0, hitOn: 0, off: 0, hitOff: 0, head: 0, heads: 0, inside: 0 };
        for (const [a, b] of pairs) for (const [dx, y] of [[0, 1.2], [0, 1.62], [0.22, 1.0], [0.5, 1.2], [1.3, 1.2]]) {
          g.pos.copy(b); g.vel.set(0, 0, 0); g.hull = 1e5; G.save.third = w.third = third; F.kit.mags.carbine = 36;
          const face = b.clone().sub(a).setY(0).normalize(), side = new V(-face.z, 0, face.x); stand(a, face); G.input.fake('Mouse2', ads); await run(0.35);
          await point(b.clone().addScaledVector(side, dx).setY(b.y + y)); g.pos.copy(b);
          let hit = null; const was = F.onHit; F.onHit = (k, ...r) => { if (k !== 'wall') hit = k; was(k, ...r); }; await run(1 / 60, 1 / 60); const on = F.over === 'foe'; G.input.fake('Mouse0', true); await run(1 / 30, 1 / 60); G.input.fake('Mouse0', false); F.onHit = was;
          if (on && !hit) { const A = F.arena, s = F.toLocal ? null : null, eye = w.on.toLocal(G.camPos, new V()); (T.miss ??= []).push([+a.distanceTo(b).toFixed(1), dx, y, w.outside, F.marked ? 'g' : 'q', F.rags?.size ?? 0]); } T.n++; if (third && !w.outside) T.inside++; if (on) { T.on++; T.hitOn += +!!hit; } else { T.off++; T.hitOff += +!!hit; } if (y > 1.5) { T.head++; T.heads += +(hit === 'head'); }
          await run(0.4);
        }
        out[`${third ? 'third' : 'first'}${ads ? ' aimed' : ''}`] = T;
      }
      G.input.fake('Mouse2', false); return out;
    });
    for (const [k, T] of Object.entries(r)) ok(`${k}: ${T.hitOn} of ${T.on} shots landed with the crosshair red, ${T.hitOff} of ${T.off} without, ${T.heads} of ${T.head} heads, ${T.inside} from inside the head`, T.on > 30 && T.hitOn >= T.on * 0.96 && T.heads > T.head * 0.7);
  }
  if (part('feel')) {
    const r = await go('feel', async () => {
      const X = dummies(), out = {}; await run(0.5); let shots = 0; const was = X.onShot; X.onShot = (...a) => { shots++; was(...a); };
      const count = async (n) => { let k = 0; while (!shots && k < n) { await run(1 / 60, 1 / 60); k++; } const r = shots ? k : `none in ${n}`; shots = 0; return r; };
      G.input.fake('Mouse0', true); out.trigger = await count(30); await run(0.5); G.input.fake('Mouse0', false); const top = G.walker.pitch; await run(0.8); out.settles = +(top - G.walker.pitch).toFixed(4); shots = 0;
      X.kit.mags.carbine = 20; await tap('KeyR'); await run(0.3); G.input.fake('Mouse0', true); out.cancel = await count(20); G.input.fake('Mouse0', false); await run(0.4); shots = 0;
      await tap('Digit1'); await run(0.05); await tap('Mouse0'); out.swap = await count(40); await tap('Digit2'); await run(0.6); return out;
    });
    ok(`shot ${r.trigger} frames after the trigger, ${r.cancel} out of a reload, ${r.swap} out of a change of weapon`, r.trigger <= 2 && r.cancel <= 2 && r.swap <= 26);
  }
  if (part('views')) {
    await go('stage', async () => {
      const F = dummies(), D = G.boarding.deck; let best = null;
      for (const a of D.nodes) for (const b of D.nodes) { const d = a.pos.distanceTo(b.pos); if (d > 7 && d < 11 && Math.abs(a.pos.y - b.pos.y) < 0.2 && D.sight(a.pos.clone().setY(a.pos.y + 1.6), b.pos.clone().setY(b.pos.y + 1)) && a.to.length + b.to.length > (best?.[2] ?? 0)) best = [a.pos, b.pos, a.to.length + b.to.length]; }
      window.stage = best; F.guards.forEach((x, i) => { x.state = i < 3 ? 'fight' : 'down'; x.gone = i >= 3; if (i < 3) { x.pos.copy(best[1]).x += [0, 1.2, -1.2][i]; D.collide?.(x.pos, 0.35); x.hull = 60; x.hullMax = 100; x.shield = 30; x.shieldMax = 60; x.face.copy(best[0]).sub(x.pos).setY(0).normalize(); x.look.aim = 1; x.look.drawn = 1; } });
      stand(best[0], best[1].clone().sub(best[0]).setY(0).normalize()); G.save.third = G.walker.third = true; await run(0.6);
    });
    const pose = async (name, third, ads, fire) => {
      await go(name, async ([third, ads, fire]) => { const w = G.walker; if (w.third !== third) await tap('KeyV'); G.input.fake('Mouse2', ads); await run(0.7); await point(window.stage[1].clone().setY(window.stage[1].y + 1.25)); if (fire) { G.input.fake('Mouse0', true); await run(1 / 30, 1 / 60); G.input.fake('Mouse0', false); } return [w.outside, G.armed.fight.over, G.save.third]; }, [third, ads, fire]);
      await look(name); await page.evaluate(() => { G.input.fake('Mouse2', false); });
    };
    await pose('g1-third', true, false, false); await pose('g2-third-aim', true, true, true); await pose('g3-first', false, false, true); await pose('g4-first-aim', false, true, false);
    await go('hurt', async () => { const w = G.walker, r = new V(1, 0, 0).applyQuaternion(G.camQuat); G.armed.struck(r, 9); G.armed.struck(r.clone().applyAxisAngle(new V(0, 1, 0), 2.2), 9); G.armed.hurt = 0.3; G.armed.hitDown = true; G.armed.hit = 1; return G.armed.from(G.camQuat, w.on.quat).map((b) => Math.round(b.deg)); });
    await look('g5-hurt');
  }
  if (part('keys')) {
    // V in every seat there is, and whether it is remembered.
    const flip = async (name, prep, read) => { const r = await go(name, async ([p, q]) => { const prep = eval(p), read = eval(q); const why = await prep(); if (why) return { why }; const a = read(); await tap('KeyV'); await run(0.4); const b = read(), kept = JSON.parse(localStorage.getItem('andromeda.save') ?? '{}'); await see(); await tap('KeyV'); await run(0.2); return { a, b, c: read(), third: kept.third, cockpit: kept.cockpit, bridge: kept.bridge }; }, [`(${prep})`, `(${read})`]); ok(`V: ${name}`, r && !r.why && r.a !== r.b && r.a === r.c); return r; };
    ok('the ship keeps it', (await flip('ship', async () => { await run(1); return G.mode === 'ship' ? '' : G.mode; }, () => G.ship.cockpit))?.cockpit === true);
    await aboard();
    await flip('on foot, armed', async () => { G.save.third = G.walker.third = true; await run(0.4); return ''; }, () => G.walker.third);
    ok('back in the ship as it was left', await go('kept', async () => { G.save.cockpit = true; G.board(); await run(1); const r = [G.mode, G.ship.cockpit]; G.save.cockpit = G.ship.cockpit = false; return r[0] === 'ship' && r[1]; }));
    await flip('at a helm', async () => { if (G.flight.mode === 'landed') { G.flight.takeoff(); await run(8); } G.cheats.run('deathstar bridge'); await until(() => G.mode === 'helm', 30); await run(1); return G.mode === 'helm' ? '' : G.mode; }, () => G.command.outside);
  }
  if (part('wheels')) {
    await go('ground', async () => { const r = await site('geyser', { back: 90, wait: 0.5 }); G.save.third = G.walker.third = false; await tap('KeyL'); const R = window.R = G.field.layers.find((l) => l.id === 'rover'); await until(() => R.mode === 'out', 20); await run(3); return [r, R.mode]; });
    const r = await go('rover', async () => { const on = G.getOn(R); await run(0.5); const a = [on, R.cab]; await tap('KeyV'); await run(0.2); return { a, b: R.cab, third: G.walker.third, kept: JSON.parse(localStorage.getItem('andromeda.save')).third }; });
    ok('the rover opens in the view last used on foot, and V changes both', r.a[0] && r.a[1] && !r.b && r.third && r.kept);
  }
  done();
};

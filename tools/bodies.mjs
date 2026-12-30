// How people move, fall, make way and run: strips of pictures, and numbers. Run a dev server, then:
//   SHOTS=shots node tools/shot.mjs tools/bodies.mjs [walk sprint light heavy head car rover blast roof kerb pile drag panic aim cost deck]
import { writeFileSync } from 'node:fs';
import { play } from './lib/play.mjs';
export default async (page, shot, base, args = []) => {
  const { go, ok, done } = await play(page, shot, base), want = (n) => !args.length || args.includes(n), out = process.env.SHOTS ?? 'shots';
  await page.evaluate(() => {
    const place = G.placeCamera.bind(G);
    window.CAM = null;
    /** CAM: () => [eye, target], footing axes. */
    G.placeCamera = (dt) => { place(dt); if (!CAM || !G.walker) return; const on = G.walker.on, [e, t] = CAM(), u = on.up(t, new V()), f = t.clone().sub(e).normalize(), z = f.clone().negate(), x = u.clone().cross(z).normalize(), y = z.clone().cross(x), m = G.world.camera.matrix.clone().makeBasis(x, y, z); G.camQuat.setFromRotationMatrix(m).premultiply(on.quat); G.camPos.copy(e).applyQuaternion(on.quat).add(on.pos); G.world.camera.fov = 50; };
    const A = document.createElement('canvas');
    window.reel = (cols, rows) => { A.width = cols * 480; A.height = rows * 330; A.cols = cols; A.n = 0; };
    window.snap = async (label = '') => {
      await see(); const c = G.world.renderer.domElement, x = A.getContext('2d'), i = A.n++, w = c.height * (480 / 330), X = (i % A.cols) * 480, Y = Math.floor(i / A.cols) * 330;
      G.step(1e-5); x.drawImage(c, (c.width - w) / 2, 0, w, c.height, X, Y, 478, 328); x.fillStyle = '#fff'; x.font = '16px sans-serif'; x.fillText(label, X + 8, Y + 20);
    };
    window.develop = () => A.toDataURL('image/jpeg', 0.9);
    window.onto = (u, d) => d.clone().addScaledVector(u, -d.dot(u)).normalize();
    /** An eye beside something: `a` round it, `d` off, `h` up. */
    window.beside = (at, dir, a, d, h, look = 0.8) => () => { const p = at(), on = G.walker.on, u = on.up(p, new V()), f = onto(u, dir).applyAxisAngle(u, a); return [p.clone().addScaledVector(f, d).addScaledVector(u, h), p.clone().addScaledVector(u, look)]; };
    window.town = async () => {
      const { decodeAddress } = await import('/src/universe/galaxy.ts');
      if (G.walker) G.board();
      for (const p of G.save.places) { G.arrive(decodeAddress(p.address), -1); if (G.locals.marks.some((m) => m.city)) break; }
      await run(0.5); const m = G.locals.marks.find((q) => q.city); hour(m.body, new V(m.city.x, m.city.y, m.city.z), 0.6);
      G.travel(m.key, 'appear'); await until((g) => g.flight.mode === 'landed', 40); await tap('KeyE'); await until((g) => g.mode === 'foot', 12);
      await until((g) => g.locals.people?.street?.people.length > 20, 20); await until((g) => !g.locals.city.busy && !g.world.pool.pending, 20); return [m.name, G.locals.people.folk.length, G.near.body.def.gravity];
    };
    /** People standing about in the street, with room round them. */
    window.idlers = (n = 1) => { const S = G.locals.people.street, l = []; for (const s of S.near) for (const c of s.scenes) if (c.who && c.who.length >= n && c.who.every((p) => p.scale > 0.9 && !p.sit && !p.hit && p.here > 0.9)) l.push(c.who); return l.sort((a, b) => a[0].p.distanceTo(G.walker.pos) - b[0].p.distanceTo(G.walker.pos)); };
    window.spare = (n, i = 0) => idlers(n)[i];
    window.falls = () => (G.walker.on.station ? G.deckPile : G.cars.pile).falls;
    window.where = (f) => (f.hit?.pos ?? f.p).clone();
    window.gap = () => Math.min(...G.locals.people.folk.filter((f) => f.here > 0.5 && f.hit?.stage !== 'lie' && f.hit?.stage !== 'fly').map((f) => { const d = where(f).sub(G.walker.pos), u = G.walker.on.up(G.walker.pos, new V()); return Math.abs(d.dot(u)) > 1.5 ? 9 : d.addScaledVector(u, -d.dot(u)).length(); }));
  });
  const strip = async (name) => { const d = await page.evaluate(() => develop()); writeFileSync(`${out}/${name}.jpg`, Buffer.from(d.split(',')[1], 'base64')); };
  const deck = args.includes('deck');
  if (!(deck && args.length === 1)) await go('town', () => town());

  if (want('walk')) {
    const r = await go('walk through a knot of people', async () => {
      const w = spare(3) ?? spare(2), m = w.reduce((s, p) => s.add(p.p), new V()).divideScalar(w.length), u = m.clone().normalize(), f = w[0].face.clone().negate(), from = m.clone().addScaledVector(f, -4);
      G.save.third = G.walker.third = true; stand(from, f); await run(0.4); reel(4, 2); CAM = beside(() => m, f, 1.4, 4.2, 1.9); let near = 9; const past = m.clone().addScaledVector(f, 5);
      for (let i = 0; i < 8; i++) { await snap(`${(i * 0.3).toFixed(1)} s`); G.input.fake('KeyW', true); await run(0.3, 1 / 30, () => { face(past); G.walker.pitch = 0; near = Math.min(near, gap()); }); }
      G.input.fake('KeyW', false); CAM = null; return { nearest: F(near), off: w.map((p) => F(where(p).distanceTo(p.p))), state: w.map((p) => p.hit?.stage ?? p.jostle ?? 'none') };
    }); await strip('walk');
    ok('nobody was walked through', r?.nearest > 0.3);
  }
  if (want('sprint')) {
    const r = await go('sprint into somebody', async () => {
      const [w] = spare(1), f = w.face.clone().negate(), u = w.p.clone().normalize(), side = f.clone().cross(u); stand(w.p.clone().addScaledVector(f, -7), f); await run(0.3); reel(4, 2); CAM = beside(() => where(w), side, 0.3, 4.4, 1.7);
      G.input.fake('KeyW', true); G.input.fake('ShiftLeft', true); await run(0.5, 1 / 30, () => { face(w.p); G.walker.pitch = 0; }); const st = [];
      for (let i = 0; i < 8; i++) { await snap(`${(i * 0.2).toFixed(1)} s`); if (i === 2) { G.input.fake('KeyW', false); G.input.fake('ShiftLeft', false); } await run(i > 5 ? 1.6 : 0.2); st.push(w.hit?.stage ?? 'up'); }
      CAM = null; return st;
    }); await strip('sprint'); ok('they go down', r?.includes?.('fly') || r?.includes?.('lie'));
  }
  const hit = async (name, dmg, punch, h, side = 0, times = [0, 0.12, 0.25, 0.4, 0.6, 0.9, 1.4, 2.4]) => {
    const r = await go(name, async ([dmg, punch, h, side, times]) => {
      const [w] = spare(1), P = G.cars.pile, u = w.p.clone().normalize(), f = w.face.clone(), s = f.clone().cross(u); stand(w.p.clone().addScaledVector(f, 5), f.clone().negate()); await run(0.4); reel(4, 2); CAM = beside(() => where(w), s, 0.35, 3.6, 1.4, 0.7);
      let t = 0; const rec = [];
      for (const [i, q] of times.entries()) { if (q > t) { await run(q - t); t = q; } if (i === 1 || (i === 0 && false)) {} await snap(`${q} s ${w.hit?.stage ?? ''}`); rec.push(w.hit?.stage ?? '-'); if (!i) { const at = P.patch.to(w.p.clone().addScaledVector(u, h).addScaledVector(s, side), new V()), d = P.patch.dir(f.clone().negate(), new V()).multiplyScalar(punch); falls().strike(w, dmg, at, d, 0.32); } }
      CAM = null; return rec;
    }, [dmg, punch, h, side, times]); await strip(name); return r;
  };
  if (want('light')) { await hit('light', 12, 3, 1.25, 0.18); await hit('leg', 22, 4, 0.45, 0.1, [0, 0.15, 0.35, 0.6, 1, 2, 6, 40]); }
  if (want('heavy')) await hit('heavy', 60, 9, 1.2);
  if (want('head')) await hit('head', 130, 7, 1.6);
  if (want('car')) {
    await go('car', async () => {
      const [w] = spare(1), P = G.cars.pile, u = w.p.clone().normalize(), f = w.face.clone(), s = f.clone().cross(u); stand(w.p.clone().addScaledVector(f, 9), f.clone().negate()); await run(0.4); reel(4, 2);
      const c = P.make(G.walker.on.body, w.p.clone().addScaledVector(s, -9), s.clone(), 0.3, 1, 'loose'), d = P.patch.dir(s, new V()); P.add(c); c.body.vx = d.x * 17; c.body.vz = d.z * 17; c.body.wake(); const at = w.p.clone(); CAM = beside(() => at.clone().lerp(where(w), 0.6), f, 0.5, 6.5, 2.2, 0.8);
      await run(0.2, 1 / 30); for (let i = 0; i < 8; i++) { await run(i < 6 ? 0.13 : 0.8); await snap(`${i} ${w.hit?.stage ?? ''}`); } CAM = null; P.drop(c); return [w.hit?.stage, F(where(w).distanceTo(at))];
    }); await strip('car');
  }
  if (want('blast')) {
    await go('blast', async () => {
      const w = spare(3) ?? spare(2), m = w.reduce((s, p) => s.add(p.p), new V()).divideScalar(w.length), u = m.clone().normalize(), P = G.cars.pile; stand(m.clone().addScaledVector(w[0].face, 16), w[0].face.clone().negate()); await run(0.4); await arm('breacher'); reel(4, 2); CAM = beside(() => m, w[0].face, 0.6, 7, 2.2);
      const f = G.armed.fight ?? G.armed.open(G.walker), on = G.walker.on, at = f.toLocal(m.clone().addScaledVector(w[0].face, 1.4).addScaledVector(u, 0.3).applyQuaternion(on.quat).add(on.pos), new V());
      await snap('0'); f.munitions.burst(ARMS.find((a) => a.id === 'lobber'), at, new V(0, 1, 0), 4, 60, 10, 1.2); for (let i = 1; i < 8; i++) { await run(i < 6 ? 0.16 : 1); await snap(`${i}`); } CAM = null; return w.map((p) => [p.hit?.stage, F(p.hit?.harm ?? 0)]);
    }); await strip('blast');
  }
  if (want('roof') || want('kerb')) {
    await go('off a roof, on to steps', async () => {
      const w = spare(1)[0], P = G.cars.pile, L = G.locals.city.layout, S = G.locals.people.street; stand(w.p.clone().addScaledVector(w.face, 6), w.face.clone().negate()); await run(0.4);
      // The nearest wall, and the top of it.
      let best = null; for (let a = 0; a < 6.28; a += 0.1) for (let d = 1; d < 30; d += 0.5) { const u = w.p.clone().normalize(), p = w.p.clone().addScaledVector(onto(u, w.face).applyAxisAngle(u, a), d), n = p.clone().normalize(), h = L.roof(n.x, n.y, n.z); if (h > -Infinity) { if (h - (w.p.length() - L.R) > 3 && (!best || d < best.d)) best = { p, d, h, a }; break; } } if (!best) return 'no wall';
      const u = best.p.clone().normalize(), dir = w.p.clone().sub(best.p); const out = onto(u, dir), top = best.p.clone().addScaledVector(out, -0.4).setLength(L.R + Math.min(best.h, w.p.length() - L.R + 9));
      const at = P.patch.to(w.p.clone().addScaledVector(u, 1.2), new V()); falls().strike(w, 30, at, P.patch.dir(out, new V()).multiplyScalar(3), 1); const R = w.hit.rag, from = P.patch.to(w.p, new V()), to = P.patch.to(top.clone().addScaledVector(out, 0.7), new V()), dv = to.sub(from); R.move((p) => p.add(dv));
      reel(4, 2); CAM = beside(() => where(w), out, 0.5, 6, 2, 0.6); for (let i = 0; i < 8; i++) { await snap(`${i} ${w.hit.stage} ${F(R.at(0, new V()).y - from.y, 1)} m`); await run(i < 5 ? 0.25 : 1); } CAM = null; return [w.hit?.stage, w.hit?.harm, F(best.h)];
    }); await strip('roof');
  }
  if (want('panic')) {
    await go('panic', async () => {
      const w = spare(3) ?? spare(2), m = w[0].p.clone(), f = w[0].face; stand(m.clone().addScaledVector(f, 9), f.clone().negate()); await run(0.5); reel(4, 2); const s = f.clone(); CAM = beside(() => m, s, 0.2, 13, 7, 0.5); await snap('0'); G.locals.people.scare(G.walker.pos.clone(), 60); let inside = 0, n = 0; const L = G.locals.city.layout, D = [0.4, 0.6, 0.9, 1.2, 3, 8, 26];
      for (const d of D) { await run(d, 1 / 30, () => { if (++n % 6) return; for (const p of G.locals.people.street.people) { if (p.sit) continue; const q = p.p.clone().normalize(), h = L.roof(q.x, q.y, q.z); if (h > p.p.length() - L.R + 0.4) inside++; } }); await snap(`+${d}`); } CAM = null; return { inside };
    }); await strip('panic');
  }
  if (want('cost')) {
    const r = await go('cost of 60 people and 10 falling', async () => {
      const P = G.locals.people, C = G.cars, w = P.street.people.filter((p) => p.scale > 0.9).sort((a, b) => a.p.distanceTo(G.walker.pos) - b.p.distanceTo(G.walker.pos)), u = G.walker.pos.clone().normalize(); await run(1);
      const time = async (secs) => { let a = 0, b = 0, n = 0; const pu = P.update.bind(P), cu = C.update.bind(C); P.update = (...x) => { const t = performance.now(); pu(...x); a += performance.now() - t; n++; }; C.update = (...x) => { const t = performance.now(); cu(...x); b += performance.now() - t; }; await run(secs); P.update = pu; C.update = cu; return [F(a / n, 3), F(b / n, 3)]; };
      const calm = await time(4); for (const p of w.slice(0, 10)) falls().throw(p, 3, 3, 3, 4); const fall = await time(1.6); await run(6); const lie = await time(2); return { people: P.street.people.length, calm, fall, lie, gravity: G.walker.on.gravity };
    });
  }
  if (deck) {
    await go('deck', async () => { if (!G.locals.stations.length) { const { decodeAddress } = await import('/src/universe/galaxy.ts'); for (const p of G.save.places) { G.arrive(decodeAddress(p.address), -1); if (G.locals.marks.some((m) => m.station && m.key !== 'flag')) break; } } if (G.walker) G.board(); const m = G.locals.marks.find((q) => q.station && q.key !== 'flag'); G.travel(m.key, 'appear'); await run(1); await tap('KeyE'); await until((g) => g.mode === 'foot' && g.locals.people?.folk.length > 8, 20); await run(1); return [m.name, G.locals.people.folk.length]; });
    const r = await go('walk into somebody on a deck', async () => {
      const l = G.locals.people.souls.filter((s) => s.live && !s.hit && s.scale > 0.9).sort((a, b) => a.pace - b.pace), w = l[0], f = w.face.clone(); stand(w.p.clone().addScaledVector(f, 3), f.clone().negate()); await run(0.3); reel(4, 2); CAM = beside(() => where(w), f.clone().cross(new V(0, 1, 0)), 0.3, 3.6, 1.6); let near = 9; G.input.fake('KeyW', true); for (let i = 0; i < 8; i++) { await snap(`${i}`); await run(0.2, 1 / 30, () => { if (i < 3) face(where(w)); near = Math.min(near, gap()); }); } G.input.fake('KeyW', false); CAM = null; return { near: F(near), stage: w.hit?.stage };
    }); await strip('deck'); ok('they are solid on decks', r?.near > 0.3);
  }
  done();
};

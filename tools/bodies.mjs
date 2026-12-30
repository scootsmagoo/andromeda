// How people move, fall, make way and run: strips of pictures, and numbers. Run a dev server, then:
//   SHOTS=shots node tools/shot.mjs tools/bodies.mjs [walk sprint light heavy head car rover blast roof kerb pile drag crowd panic aim help cost deck]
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
    /** The way out of a place with the most room, footing axes, and how much. */
    window.clear = (m, r = 0.6, most = 16) => { const on = G.walker.on, u = on.up(m, new V()); let far = 0, dir = null; for (let a = 0; a < 6.28; a += 0.15) { const q = onto(u, new V(0.31, 0.72, 0.62)).applyAxisAngle(u, a); let n = 0; for (let d = 0.5; d < most; d += 0.5) { const p = m.clone().addScaledVector(q, d), z = p.clone(); on.collide(z, r); if (z.distanceTo(p) > 0.02) break; n = d; } if (n > far) { far = n; dir = q; } } return dir; };
    window.spare = (n, i = 0) => idlers(n)[i];
    window.falls = () => (G.walker.on.station ? G.deckPile : G.cars.pile).falls;
    window.where = (f) => (f.hit?.pos ?? f.p).clone();
    window.gap = () => Math.min(...G.locals.people.folk.filter((f) => f.here > 0.5 && !['lie', 'fly', 'sit', 'rise'].includes(f.hit?.stage)).map((f) => { const d = where(f).sub(G.walker.pos), u = G.walker.on.up(G.walker.pos, new V()); return Math.abs(d.dot(u)) > 1.5 ? 9 : d.addScaledVector(u, -d.dot(u)).length(); }));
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
    const r = await go('car', async () => {
      const on = G.walker.on, P = G.cars.pile; let best = null;
      // Somebody with a clear run at them.
      for (const l of idlers(1)) for (const w of l) for (let a = 0; a < 6.28; a += 0.2) { const u = w.p.clone().normalize(), s = onto(u, w.face).applyAxisAngle(u, a); let free = 0; for (let d = 1; d < 6; d++) { const p = w.p.clone().addScaledVector(s, -d), q = p.clone(); on.collide(q, 1.05); if (q.distanceTo(p) > 0.02) break; free = d; } if (free > (best?.free ?? 3)) best = { w, s, free }; }
      const { w, s, free } = best, u = w.p.clone().normalize(), f = s.clone().cross(u); stand(w.p.clone().addScaledVector(s, -free - 3), s.clone()); await run(0.4); reel(4, 2);
      const c = P.make(on.body, w.p.clone().addScaledVector(s, -free), s.clone(), 0.3, 1, 'loose'), d = P.patch.dir(s, new V()); P.add(c); c.body.vx = d.x * 15; c.body.vz = d.z * 15; c.body.wake(); const at = w.p.clone(); CAM = beside(() => at.clone().lerp(where(w), 0.6), f, 0.7, 7, 2.6, 0.8);
      for (let i = 0; i < 40 && (!w.hit || w.hit.stage === 'back'); i++) await run(1 / 30, 1 / 60); const st = [];
      for (let i = 0; i < 8; i++) { st.push(w.hit?.stage ?? '-'); await snap(`${i} ${w.hit?.stage ?? ''}`); await run(i < 5 ? 0.14 : 0.9, 1 / 60); } CAM = null; P.drop(c); return { free, st, went: F(where(w).distanceTo(at)) };
    }); await strip('car'); ok('hit or jumped', r?.st?.some((x) => x === 'fly' || x === 'leap'));
  }
  if (want('rover')) {
    await go('under the rover', async () => {
      const [w] = spare(1), f = clear(w.p, 1), on = G.walker.on, u = w.p.clone().normalize(), at = w.p.clone().addScaledVector(f, -2.4), m = w.p.clone(); stand(w.p.clone().addScaledVector(f, -5), f); await run(0.3); reel(4, 2); CAM = beside(() => m, f, 0.9, 6, 2.2, 0.5); const st = [];
      for (let i = 0; i < 8; i++) { await snap(`${i} ${w.hit?.stage ?? ''}`); st.push(w.hit?.stage ?? '-'); await run(i < 5 ? 0.2 : 1, 1 / 60, () => { if (i > 4) return; at.addScaledVector(f, 7 / 60); G.others.way(at, f, f.clone().multiplyScalar(7), 1, 1.6, () => {}); }); } CAM = null; return { st, went: F(where(w).distanceTo(m)) };
    }); await strip('rover');
  }
  if (want('pile')) {
    await go('a heap of people', async () => {
      const l = G.locals.people.street.people.filter((p) => p.scale > 0.9 && !p.sit && p.here > 0.9).sort((a, b) => a.p.distanceTo(G.walker.pos) - b.p.distanceTo(G.walker.pos)).slice(0, 6), P = G.cars.pile, m = spare(1)[0].p.clone(), u = m.clone().normalize(), f = onto(u, G.walker.look); stand(m.clone().addScaledVector(f, -6), f); await run(0.3); reel(4, 2); CAM = beside(() => m, f, 2.6, 5, 2.4, 0.4);
      for (const [i, p] of l.entries()) { falls().throw(p, 0.1, 1, 0.1, 3); const R = p.hit.rag, a = R.at(0, new V()), b = P.patch.to(m, new V()), dv = b.sub(a).add(new V((i % 2) * 0.3, 1.2 + i * 0.6, (i % 3) * 0.25)); R.move((q) => q.add(dv)); }
      for (let i = 0; i < 8; i++) { await snap(`${i}`); await run(i < 5 ? 0.3 : 1); } CAM = null; return l.map((p) => [p.hit?.stage, p.hit?.rag?.asleep]);
    }); await strip('pile');
  }
  if (want('drag')) {
    const r = await go('dragging somebody', async () => {
      const [w] = spare(1); stand(w.p.clone().addScaledVector(w.face, 2), w.face.clone().negate()); await run(0.3); falls().throw(w, 0.5, 0.5, 0.5, 1); w.hit.harm = 200; w.hit.dead = true; await run(3); G.save.third = G.walker.third = true;
      const h = where(w), f = clear(h), u = h.clone().normalize(); stand(h.clone().addScaledVector(f, 0.9), f); await run(0.2); const p = []; G.touch.prompts(G.walker, p); if (p.some((q) => /^Drag/.test(q[1]))) await tap('KeyX'); else G.others.seize(G.walker); reel(4, 2); const from = h.clone(); CAM = beside(() => G.walker.pos.clone().addScaledVector(f, -0.6), f, 0.9, 3.4, 1.7, 0.45);
      for (let i = 0; i < 8; i++) { await snap(`${i}`); if (i < 6) { G.input.fake('KeyW', true); await run(0.6, 1 / 30, () => { face(G.walker.pos.clone().addScaledVector(f, 5)); G.walker.pitch = 0; }); } else { G.input.fake('KeyW', false); if (i === 6) await tap('KeyX'); await run(1); } } G.input.fake('KeyW', false); CAM = null;
      return { p, went: F(where(w).distanceTo(from)), walked: F(G.walker.pos.distanceTo(from)), held: !!G.others.haul.who, soft: F(G.walker.soft), st: w.hit?.stage };
    }); await strip('drag'); ok('they come along', r?.went > 1.5);
  }
  if (want('crowd')) {
    const r = await go('twenty seconds of a busy pavement', async () => {
      const S = G.locals.people.street, L = G.locals.city.layout, g = S.parties.filter((q) => !q.yard && !q.lane && q.p.distanceTo(G.walker.pos) < 80).sort((a, b) => a.p.distanceTo(G.walker.pos) - b.p.distanceTo(G.walker.pos))[0], m = g.p.clone().addScaledVector(g.dir, 5), f = g.dir.clone();
      stand(m, f.clone().negate()); await run(0.3); const s = f.clone(); CAM = beside(() => m, s, 2.6, 7, 3.4); reel(4, 2);
      let n = 0, over = 0, pairs = 0, near = 9, inside = 0, jump = 0, slide = 0, walked = 0; const jumps = [], last = new Map();
      for (let i = 0; i < 8; i++) { await snap(`${i * 2.5} s`); await run(2.5, 1 / 30, () => {
        n++; near = Math.min(near, gap()); const l = S.people.filter((p) => p.here > 0.9 && !p.hit && p.p.distanceTo(G.walker.pos) < 40);
        for (const p of l) { if (p.aboard) { last.delete(p); continue; } const was = last.get(p); if (was) { const v = was.p.distanceTo(p.p) * 30; if (v > 6.5) { jump++; jumps.push([F(v), p.speed && F(p.speed), !!p.leash, !!p.nerve, p.hit?.stage ?? '-', p.sit]); } if (v > 0.3) { walked++; const dir = p.p.clone().sub(was.p).normalize(); if (dir.dot(p.face) < 0.5) slide++; } } last.set(p, { p: p.p.clone() }); const q = p.p.clone().normalize(), h = L.roof(q.x, q.y, q.z); if (!p.sit && h > p.p.length() - L.R + 0.4) inside++; }
        if (n % 5 === 0) for (let a = 0; a < l.length; a++) for (let b = a + 1; b < l.length; b++) { pairs++; if (l[a].p.distanceTo(l[b].p) < 0.33 && !l[a].sit && !l[b].sit) over++; }
      }); }
      CAM = null; return { near: F(near), over, pairs, inside, jump, jumps: jumps.slice(0, 6), slide, walked };
    }); await strip('crowd'); ok('nobody is walked through, or teleports', r?.near > 0.3 && !r.jump && !r.inside);
  }
  if (want('aim')) {
    await go('a gun in the face', async () => {
      const w = spare(2), p = w[0], f = p.face.clone(), u = p.p.clone().normalize(); stand(p.p.clone().addScaledVector(f, 3.4), f.clone().negate()); await run(0.3); await arm('sidearm'); reel(4, 1); G.save.third = G.walker.third = true; CAM = beside(() => p.p.clone().lerp(G.walker.pos, 0.35), f, 1.1, 4.4, 1.9); const st = [];
      for (let i = 0; i < 4; i++) { await snap(`${i} ${p.nerve?.mood ?? ''}`); await run(i < 2 ? 0.4 : 1.5, 1 / 30, () => { if (i < 2) face(p.p); else face(G.walker.pos.clone().addScaledVector(f, 5)); G.walker.pitch = 0; }); st.push(p.nerve?.mood ?? '-'); }
      G.armed.toggle?.(false); G.armed.drawn = false; CAM = null; return st;
    }); await strip('aim');
  }
  if (want('help')) {
    await go('a friend goes down', async () => {
      const w = spare(3) ?? spare(2), p = w[0]; stand(p.p.clone().addScaledVector(p.face, 7), p.face.clone().negate()); await run(0.3); falls().throw(p, 3, 2.5, 2, 3); reel(4, 2); CAM = beside(() => where(p), p.face, 0.9, 6, 2.4); const st = [];
      for (const d of [0.6, 1, 1, 1.5, 3, 4, 6, 8]) { await run(d); await snap(`${p.hit?.stage ?? 'up'} | ${w.slice(1).map((q) => q.nerve?.mood ?? '-')}`); st.push(w.map((q) => q.nerve?.mood ?? q.hit?.stage ?? '-').join(' ')); } CAM = null; return st;
    }); await strip('help');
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
      const w = spare(3) ?? spare(2), m = w[0].p.clone(), f = w[0].face; stand(m.clone().addScaledVector(f, 9), f.clone().negate()); await run(0.5); reel(4, 2); const s = f.clone(); const on = G.walker.on, u = m.clone().normalize(); let far = 0, dir = s; for (let a = 0; a < 6.28; a += 0.15) { const q = s.clone().applyAxisAngle(u, a); let n = 0; for (let d = 1; d < 24; d++) { const p = m.clone().addScaledVector(q, d), z = p.clone(); on.collide(z, 0.8); if (z.distanceTo(p) > 0.02) break; n = d; } if (n > far) { far = n; dir = q; } } const look = m.clone().addScaledVector(dir, -5); CAM = beside(() => look, dir, 0, 18, 5.5, 0.5); await snap('0'); G.locals.people.scare(G.walker.pos.clone(), 60); let inside = 0, n = 0; const L = G.locals.city.layout, D = [0.4, 0.6, 0.9, 1.2, 3, 8, 26];
      for (const d of D) { await run(d, 1 / 30, () => { if (++n % 6) return; for (const p of G.locals.people.street.people) { if (p.sit) continue; const q = p.p.clone().normalize(), h = L.roof(q.x, q.y, q.z); if (h > p.p.length() - L.R + 0.4) inside++; } }); await snap(`+${d}`); } CAM = null; return { inside };
    }); await strip('panic');
  }
  if (want('cost')) {
    const r = await go('cost of 60 people and 10 falling', async () => {
      const P = G.locals.people, C = G.cars, w = P.street.people.filter((p) => p.scale > 0.9).sort((a, b) => a.p.distanceTo(G.walker.pos) - b.p.distanceTo(G.walker.pos)), u = G.walker.pos.clone().normalize(); await run(1);
      const time = async (secs) => { let a = 0, b = 0, n = 0; const pu = P.update.bind(P), cu = C.update.bind(C); P.update = (...x) => { const t = performance.now(); pu(...x); a += performance.now() - t; n++; }; C.update = (...x) => { const t = performance.now(); cu(...x); b += performance.now() - t; }; await run(secs); P.update = pu; C.update = cu; return [F(a / n, 3), F(b / n, 3)]; };
await time(3); const S = P.street, calm = await time(4), C1 = S.crush, step = S.nerves.step; S.crush = () => S.press.begin(G.walker.pos, G.walker.pos.clone().normalize()); S.nerves.step = () => false; const bare = await time(4); S.crush = C1; S.nerves.step = step; for (const p of w.slice(0, 10)) falls().throw(p, 3, 3, 3, 4); const fall = await time(1.6); await run(6); const lie = await time(2); return { people: P.street.people.length, calm, bare, fall, lie, gravity: G.walker.on.gravity };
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

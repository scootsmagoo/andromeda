// Meets the peoples in the real game: their own quarter by day and night, the streets round it, a chat, a shooting, a station deck.
// Run a dev server, then: SHOTS=shots node tools/shot.mjs tools/kinstreet.mjs [quarter] [night] [talk] [shoot] [deck]   env PEOPLE=korrum to insist on one
import { play } from './lib/play.mjs';
export default async (page, shot, base, args = []) => {
  const { go, look, ok, done } = await play(page, shot, base), want = (n) => !args.length || args.includes(n);
  await page.evaluate(async () => {
    const { kinOf } = await import('/src/universe/peoples.ts'), { roadHalf } = await import('/src/universe/citylayout.ts');
    /** Who is about: how many of each people, and how many of nobody in particular. */
    window.who = () => { const P = G.locals.people, n = { all: 0 }; for (const s of P.folk) { if (!s.here) continue; const k = kinOf(P.data.cast[s.slot]) ?? 'none'; n[k] = (n[k] ?? 0) + 1; n.all++; } return n; };
    window.kinAt = (s) => kinOf(G.locals.people.data.cast[s.slot]);
    /** To the middle of a street beside a block. */
    window.beside = async (face, cx, cy) => { const L = G.locals.city.layout, N = L.N; for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [-1, 0], [0, -1]]) { const o = L.block(face, cx + dx, cy + dy); if (!o) continue; const a = [], b = []; const x = -o.lu / 2 + roadHalf(o.cx) - 1.5; L.at(o, x, -o.lv * 0.4, a); L.at(o, x, o.lv * 0.4, b); const A = new V(...a), B = new V(...b); if (![A, B].every((p) => Number.isFinite(p.x) && p.length() > 0.5)) continue; stand(A.clone(), B.clone().sub(A).normalize()); await run(9); return true; } return false; };
  });
  const t = await go('to town', async () => {
    const { decodeAddress } = await import('/src/universe/galaxy.ts');
    for (const p of G.save.places) { G.arrive(decodeAddress(p.address), -1); await run(0.3); const m = G.locals.marks.find((q) => q.city); if (!m) continue; hour(m.body, m.pos.clone().sub(m.body.pos).applyQuaternion(m.body.quat.clone().invert()), 0.6); G.travel(m.key, 'appear'); await run(2); await until((g) => g.flight.mode === 'landed', 60); await tap('KeyE'); await until((g) => g.mode === 'foot', 15); await run(2); if (G.mode === 'foot' && G.locals.city) break; }
    const L = G.locals.city?.layout; return { star: G.world.sys.star.name, mode: G.mode, style: L?.style, n: G.locals.people?.folk.length, who: G.locals.people && who() };
  });
  ok('on foot in a town', t?.mode === 'foot' && t.style); await look('port');
  const e = await go('quarters', async (P) => {
    const L = G.locals.city.layout, { dirToFace } = await import('/src/universe/cubesphere.ts'), p = G.walker.pos.clone().normalize(), f = dirToFace(p.x, p.y, p.z), o = L.block(f.face, Math.floor((f.u + 1) * L.N / 2), Math.floor((f.v + 1) * L.N / 2)), S = L.scheme(o);
    window.E = S.enclaves.find((q) => q.people === P) ?? S.enclaves[0]; return { purpose: S.purpose, all: S.enclaves.map((q) => [q.people, q.name, q.cx - o.cx, q.cy - o.cy, q.r]) };
  }, process.env.PEOPLE);
  if (want('quarter')) {
    const q = await go('in the quarter', async () => { const b = G.world.nearest, L = G.locals.city.layout, d = []; L.at(L.block(E.face, E.cx, E.cy), 0, 0, d); hour(b, new V(...d), 0.6); await beside(E.face, E.cx, E.cy); return { people: E.people, ...who() }; });
    ok('it is mostly theirs', q && q[q.people] / q.all > 0.6); await look('quarter-day');
    const n = await go('well outside', async () => { await beside(E.face, E.cx + E.r + 6, E.cy); return who(); }); ok('others are about elsewhere', n && 1 - (n.none ?? 0) / n.all > 0.08); await look('elsewhere');
  }
  if (want('talk')) {
    const r = await go('talk', async () => { await beside(E.face, E.cx, E.cy); const out = []; for (const s of G.locals.people.folk.filter((s) => s.here > 0.9 && kinAt(s)).slice(0, 5)) { const p = s.p.clone().addScaledVector(s.face, 1.3); stand(p, s.face.clone().negate()); await run(0.1); face(s.p.clone().addScaledVector(s.p.clone().normalize(), 1.5)); await run(0.1); const pr = prompts(); await tap('KeyE'); await run(0.3); out.push([kinAt(s), pr, document.querySelector('.talk')?.innerText?.slice(0, 200) ?? '', toasts().slice(-1)[0] ?? '', document.querySelector('.hud-say, .hud-caption')?.textContent ?? '']); if (out.length === 1) { await see(); window.keepTalk = 1; } if (G.talk.isOpen) await tap('Escape'); } return out; });
    ok('somebody was asked', r?.length > 0); await look('talk');
  }
  if (want('shoot')) {
    const k = await go('shoot one', async () => {
      const s = G.locals.people.folk.filter((s) => s.here > 0.9 && kinAt(s) && s.scale > 0.9).sort((a, b) => a.p.distanceTo(G.walker.pos) - b.p.distanceTo(G.walker.pos))[0]; if (!s) return 'nobody';
      const up = s.p.clone().normalize(); stand(s.p.clone().addScaledVector(s.face, 4), s.face.clone().negate()); await arm('carbine'); const at = () => (s.hit?.pos ?? s.p).clone().addScaledVector(up, s.hit ? 0.15 : 1.1 * (s.tall ?? 1));
      G.input.fake('Mouse0', true); let t = 0; while (!s.hit?.dead && t < 8) { face(at()); await run(0.1); t += 0.1; } G.input.fake('Mouse0', false); await run(1.5); face(at()); return { kin: kinAt(s), dead: !!s.hit?.dead, t: F(t), blood: G.locals.people.blood?.(s) };
    });
    ok('they fall like anybody', k?.dead); await look('shot');
  }
  if (want('night')) {
    const r = await go('hours', async () => { const b = G.world.nearest, L = G.locals.city.layout, out = {}; for (const [n, sun] of [['day', 0.6], ['dusk', 0], ['night', -0.5]]) { const d = []; L.at(L.block(E.face, E.cx, E.cy), 0, 0, d); hour(b, new V(...d), sun); await beside(E.face, E.cx, E.cy); await run(25); out[n] = [F(G.locals.people.street?.busy ?? -1), who().all]; } return { people: E.people, ...out }; });
    ok('the hour was read', r?.night?.[0] >= 0); await look('quarter-night');
  }
  if (want('deck')) {
    const d = await go('deck', async () => {
      const { starsNear } = await import('/src/universe/galaxy.ts'), { generateSystem } = await import('/src/universe/system.ts'); if (G.mode === 'foot') G.board(); await run(0.3);
      if (!G.locals.stations.length) { const s = starsNear(G.world.sys.star.pos, 60).find((q) => generateSystem(q).civ.stations.length); if (!s) return 'no station near'; G.arrive(s, -1); await run(0.5); }
      G.travel(G.locals.marks.find((m) => m.station).key, 'appear'); await run(2); await tap('KeyE'); await until((g) => g.mode === 'foot' && g.locals.people?.folk.length > 8, 25); await run(3); return { mode: G.mode, ...who() };
    });
    ok('a few are aboard', d?.all && 1 - (d.none ?? 0) / d.all > 0.05); await look('deck');
  }
  done();
};

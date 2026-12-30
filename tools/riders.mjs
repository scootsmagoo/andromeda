// Rides about as a player might, and does what one should not: marked places, inspectors, parcels, roofs, and cars left on the rails.
// Run a dev server, then: SHOTS=shots node tools/shot.mjs tools/riders.mjs [part ...]   Parts: vans guide fare shift band parcel roof rails express gone   Env: NTH which capital
import { play } from './lib/play.mjs';
export default async (page, shot, base, args) => {
  const { go, look, ok, done } = await play(page, shot, base), part = (p) => !args.length || args.includes(p), nth = +(process.env.NTH ?? 0);
  page.on('console', (m) => { if (m.type() === 'error' || m.text().includes('THREE.')) console.log('CONSOLE', m.text().slice(0, 900)); });
  const land = (kind) => go(`land ${kind}`, async ([kind, nth]) => {
    const { decodeAddress } = await import('/src/universe/galaxy.ts'), g = G, f = g.flight; window.UT = await import('/src/universe/transit.ts'); window.UE = await import('/src/universe/transiterrands.ts'); window.UV = await import('/src/universe/vans.ts'); let n = 0; if (g.walker) { g.board(); await run(0.3); }
    const fits = (m) => (kind === 'city' ? m.city : !m.city && !m.station && m.body.terrain?.cityWorld);
    for (const p of g.save.places) { g.arrive(decodeAddress(p.address), -1); if (g.locals.marks.some(fits) && n++ === nth) break; }
    await run(1); const m = g.locals.marks.filter(fits).sort((a, b) => (b.city?.radius ?? 0) - (a.city?.radius ?? 0))[0]; if (!m) return 'no such place'; hour(m.body, m.city ? new V(m.city.x, m.city.y, m.city.z) : g.ashore(m.body), 0.5);
    g.travel(m.key, 'appear'); await until(() => f.mode === 'landed', 20); await tap('KeyE'); await run(1); await until(() => !g.locals.city.busy && !g.world.pool.pending, 15);
    window.TR = g.field.layers.find((l) => 'nets' in l && 'halts' in l); window.ER = TR.errands; window.LAW = []; g.law.report = (w, p, k) => { LAW.push(w); };
    window.on = (h, x, y, z) => h.pos.clone().addScaledVector(h.x, x).addScaledVector(h.y, y).addScaledVector(h.z, z);
    window.put = async (p, to) => { const W = g.walker; W.pos.copy(p); W.vel.set(0, 0, 0); W.grounded = false; if (to) face(to); await run(0.4); };
    window.settle = async () => { await until(() => !g.locals.city.busy && !TR.look.busy && !g.world.pool.pending, 20); };
    /** Onto a platform, near the doors. */ window.to = async (h, x = 2.6, z = 0) => { await put(on(h, x, 0.3, z), on(h, 0, 1.4, z)); await settle(); await put(on(h, x, 0.3, z), on(h, 0, 1.4, z)); await run(0.6); };
    /** A train that is somewhere the player can be put, with its own axes: right, up from the floor, back. */ window.inn = (k, x, y, z) => k.pos.clone().addScaledVector(k.side, x).addScaledVector(k.up, y).addScaledVector(k.fwd, -z);
    window.strip = () => document.querySelector('.hud-line')?.textContent ?? ''; window.goal = () => TR.goal(); window.sees = () => TR.sights(g.walker.pos).map((s) => [s.key, s.label, s.sub]);
    window.pick = async (re) => { for (let i = 0; i < 9; i++) { const o = [...document.querySelectorAll('.talk button')].map((e) => e.textContent); const k = o.findIndex((t) => re.test(t)); if (k >= 0) { await tap(`Digit${k + 1}`); await run(0.3); return o[k]; } await run(0.2); } return ''; };
    window.talk = () => (g.talk.isOpen ? (document.querySelector('.talk')?.textContent ?? 'open').slice(0, 260) : '');
    return [m.name, g.mode, g.locals.city.faction.style, TR.nets.length, TR.halts.length, g.locals.city.traffic.town];
  }, [kind, nth]);
  if (!args.length || args.some((a) => a !== 'express')) await land('city');

  if (part('vans')) {
    await go('vans in the street', async () => {
      const g = G, T = g.locals.city.traffic, o = {}; let all = 0, seen = 0, drawn = 0; for (let i = 0; i < 12; i++) { await run(1); T.each(g.walker.pos, 125, g.time, 2, (q) => { all++; const v = UV.vanOf(q.seed); if (v) { o[v] = (o[v] ?? 0) + 1; seen++; } }); drawn += T.yard.group.children.reduce((n, m) => n + (m.visible ? m.geometry.instanceCount : 0), 0); }
      window.VT = { o, all, seen, drawn }; return VT;
    }).then((r) => ok('about one car in six works for a living', r.seen / r.all > 0.08 && r.seen / r.all < 0.3 && r.drawn >= r.seen * 0.8));
    await go('one of each', async () => {
      const g = G, P = g.cars.pile, T = g.locals.city.traffic; let q = null; T.each(g.walker.pos, 125, g.time, 2, (s) => { if (!q || s.pos.distanceTo(g.walker.pos) < q.pos.distanceTo(g.walker.pos)) q = { pos: s.pos.clone(), fwd: s.fwd.clone(), up: s.up.clone() }; });
      const side = q.up.clone().cross(q.fwd).normalize(), b = g.walker.on.body, at = g.walker.pos.clone(), R = b.def.radius; P.begin(g.walker.on, g.locals.city, at); /* Room for a parade. */ { const gone = []; T.each(q.pos, 40, g.time, 1, (s) => gone.push({ ...s })); for (const s of gone) T.pull(s); await run(0.2); }
      window.FLEET = UV.VANS.map((v, i) => { const p = q.pos.clone().addScaledVector(q.fwd, (i - 2.5) * 8.6); p.setLength(R + b.heightAt(p.clone().normalize()) + 0.1); const c = P.make(b, p, q.fwd.clone().multiplyScalar(0.72).addScaledVector(side, 0.7).normalize(), UV.vanSeed(v, (i * 0.37 + 0.1) % 1), 1, 'left'); P.add(c); return c; });
      window.VQ = { q, side }; await put(q.pos.clone().addScaledVector(side, 15).addScaledVector(q.up, 1), q.pos); await settle(); face(q.pos.clone().addScaledVector(q.up, 1)); return FLEET.length;
    }); await look('riders-vans');
    await go('closer', async () => { const { q, side } = VQ; await put(q.pos.clone().addScaledVector(side, 8).addScaledVector(q.fwd, -11).addScaledVector(q.up, 0.6)); face(q.pos.clone().addScaledVector(q.fwd, -14).addScaledVector(q.up, 1.2)); }); await look('riders-vans-near');
    ok('they can be driven', await go('drive one', async () => { const g = G, c = FLEET[0]; for (const o of FLEET.slice(1)) g.cars.pile.drop(o); await put(c.pos.clone().addScaledVector(VQ.side, 2.2)); face(c.pos); await run(0.3); const p = prompts(); await tap('KeyE'); await run(0.3); const from = g.cars.at?.pos.clone(); g.input.fake('KeyW', true); await run(2); g.input.fake('KeyW', false); const r = [p, g.cars.at?.seed, from && F(g.cars.at.pos.distanceTo(from)), toasts().at(-1)]; window.DROVE = r; return r; }).then((r) => r[1] >= 10 && r[2] > 8)); await look('riders-vans-drive');
    await go('out', async () => { G.input.fake('KeyS', true); await run(1.5); G.input.fake('KeyS', false); await tap('KeyE'); await run(1); for (const c of FLEET) if (c !== G.cars.at) G.cars.pile.drop(c); return G.mode; });
  }
  if (part('guide')) {
    const r = await go('a marked place', async () => {
      const g = G, W = g.walker, h = TR.halts.filter((h) => h.line.mode !== 'ferry').sort((a, b) => a.pos.distanceTo(W.pos) - b.pos.distanceTo(W.pos))[0], far = h.net.stations.map((s) => TR.halts.find((q) => q.station === s)).filter(Boolean).sort((a, b) => b.pos.distanceTo(h.pos) - a.pos.distanceTo(h.pos))[0]; window.H0 = h; window.FAR = far;
      const { wayIn } = await import('/src/game/towns/transitguide.ts'); const w = wayIn(h, new V()); await put(w.clone().addScaledVector(h.x, 14).addScaledVector(h.z, 9).addScaledVector(h.y, 1), w); await settle(); await run(1); const near = sees(); g.way.send(on(far, 30, -far.H, 20), 'the far end of town'); await run(1); return { station: h.station.name, near, to: far.station.name, sees: sees(), goal: goal() };
    }); ok('the nearest stop is named in the street', r.near?.some((s) => /transit:(stop|go)/.test(s[0]))); ok('a marked place gives a platform and a line', r.sees?.some((s) => s[0] === 'transit:go') && /Take the/.test(r.goal?.step)); await look('riders-guide');
    const t = await go('following it', async () => {
      const g = G, log = []; let n = 0;
      while (n++ < 5) {
        const s = TR.guide; await run(0.6); if (!s.ride) break; const h = s.wait; await to(h, 2.6, 0); log.push([h.line.name, h.station.name, goal()?.step]);
        const t = () => TR.trains.find((t) => t.line === h.line && t.net === h.net && t.standing && t.call === h.call && t.door > 0.95); const w = await until(() => t(), 200); if (!t()) { log.push(['none came', w]); break; }
        const k = t().cars[0]; await put(inn(k, 0, 0.3, 0)); await run(0.6); if (!TR.aboard) { log.push(['not aboard']); break; } const T = TR.aboard.train; log.push([goal()?.step, strip()]);
        await until(() => /^Get off here/.test(goal()?.step ?? '') && T.standing && T.door > 0.95, 700); log.push([goal()?.step]); const q = TR.halts.find((h) => h.line === T.line && h.net === T.net && h.call === T.call); await put(on(q, 2.8, 0.3, 0)); await run(1);
      }
      return { log, end: goal()?.step ?? null, left: F(g.walker.pos.distanceTo(on(FAR, 30, -FAR.H, 20))), way: !!g.way.way };
    }); ok('doing as it says gets there', t.left < 450);
    await go('forget it', () => { G.way.send(null); return LAW.splice(0); });
  }
  /** To a train at whose next call but `k` an inspector gets on, aboard, sitting in time to meet them. */
  const catchOne = async (yes) => go(yes ? 'where one gets on' : 'where none does', async (yes) => {
    const g = G; ER.last = -1e9; let best = null; for (let far = 1; far < 40 && !best; far++) for (const t of TR.trains) if (t.line.mode !== 'ferry' && t.d < 1400 && UE.inspected(t.net, t.line.id, t.k, t.turn + far) === yes) { best = { t, turn: t.turn + far }; break; } if (!best) return 'none'; const { t, turn } = best;
    // Aboard one stop early, by the doors that open there.
    await until(() => t.turn >= turn - 1 && t.standing && t.door > 0.95, 900, () => { if (t.turn < turn - 1) g.time += 0.3; }); if (t.turn >= turn) return 'too late'; await put(inn(t.cars[0], 0, 0.3, 0.6)); await put(inn(t.cars[0], 0, 0.3, 0.6)); return [t.line.name, t.turn, turn, !!TR.aboard, strip()];
  }, yes);
  if (part('fare')) {
    await go('no ticket', () => { TR.paid = -1e9; LAW.length = 0; ER.leaveCheck(); });
    await catchOne(true); const r = await go('an inspector', async () => { const g = G; let near = 9; const t = await until(() => ER.check, 200); const said = toasts().at(-1), k = ER.check; await until(() => g.talk.isOpen, 40, () => { if (ER.check) near = Math.min(near, ER.check.p.p.distanceTo(g.walker.pos)); }); return { t, said, near: F(near), here: k?.p.here, talk: talk(), strip: strip() }; }); ok('they get on, come to the player and ask', !!r.talk); await look('riders-inspector');
    const f = await go('refuse', async () => { const p = await pick(/not paying/); await run(1); const at = ER.check; await until(() => !ER.check, 200); return { p, law: [...LAW], hung: TR.street.people.filter((p) => p.aboard && !p.rooted && !TR.folk.has?.(p)).length, was: !!at }; }); ok('refusing is reported as fare dodging', f.law?.includes('fare'));
    await go('off', async () => { const T = TR.aboard?.train; if (T) { await until(() => T.standing && T.door > 0.95, 200); const q = TR.halts.find((h) => h.line === T.line && h.net === T.net && h.call === T.call); await put(on(q, 2.8, 0.3, 0)); } LAW.length = 0; return [!!TR.aboard]; });
    await go('buy one', () => { TR.pay(TR.halts[0].line); return [TR.ticket, G.deals.p.credits]; }); await catchOne(true); const q = await go('with a ticket', async () => { await until(() => ER.check, 200); await until(() => ER.check?.done || !ER.check, 60); return { talk: talk(), done: ER.check?.done, law: LAW.length, strip: strip() }; }); ok('with a ticket nobody minds', q.done && !q.talk && !q.law);
  }
  if (part('shift')) {
    const r = await go('being one', async () => {
      const g = G, h = TR.halts.find((h) => h.station.name.endsWith('Exchange') && h.station.dirs[0] === h.dir); if (!h) return 'no exchange'; await to(h, 1.4, 4.6); await until(() => ER.post, 8); if (!ER.post) return 'nobody there'; await put(ER.post.p.p.clone().addScaledVector(ER.post.halt.z, -1.2).addScaledVector(ER.post.halt.y, 0.2), ER.post.p.p.clone().addScaledVector(ER.post.halt.y, 1.4)); const p = prompts(); await tap('KeyE'); await run(0.4); const t = talk(), o = await pick(/Take the badge/); return { p, t, o, goal: goal(), cr: g.deals.p.credits };
    }); ok('the job is given at the Exchange', !!r.goal); await look('riders-exchange');
    const s = await go('six tickets', async () => {
      const g = G, from = g.deals.p.credits; let n = 0, seen = []; while (ER.shift && n++ < 14) {
        const t = TR.trains.filter((t) => t.d < 700 && t.standing && t.left > 4).sort((a, b) => a.d - b.d)[0]; if (!t) { await run(2); continue; } const m = UT.MAKES[t.line.mode]; await put(inn(t.cars[0], 0, 0.3, 0)); await put(inn(t.cars[0], 0, 0.3, 0)); await run(1);
        const who = TR.street.people.filter((p) => p.aboard && p.sit && TR.aboard && p.p.distanceTo(g.walker.pos) < m.long); for (const p of who.slice(0, 5)) { if (!TR.aboard || !ER.shift) break; const k = TR.aboard.car; await put(p.p.clone().addScaledVector(k.side, p.p.clone().sub(k.pos).dot(k.side) > 0 ? -0.8 : 0.8).addScaledVector(k.up, 0.1), p.p.clone().addScaledVector(k.up, 0.9)); if (/ticket/.test(prompts())) { await tap('KeyE'); await run(0.4); if (g.talk.isOpen) seen.push(await pick(/fine/)); else seen.push(toasts().at(-1)?.slice(0, 40)); } }
        await run(4);
      }
      return { over: !ER.shift, seen, earned: g.deals.p.credits - from, kin: [...new Set(TR.street.people.filter((p) => p.aboard).map((p) => p.kin ?? 'ordinary'))] };
    }); ok('and done, and paid', s.over && s.earned >= 48);
  }
  if (part('band')) {
    const r = await go('music', async () => {
      const g = G; let h = null; for (let i = 0; i < 4 && !h; i++) { h = TR.halts.find((h) => h.station.dirs[0] === h.dir && h.line.mode !== 'ferry' && UE.playsAt(h.net, h.station, g.time) && UE.playsAt(h.net, h.station, g.time + 60)); if (!h) g.time += 300; } if (!h) return 'nobody anywhere'; ER.hush = 0; await to(h, 2.8, h.line.mode === 'rail' ? 11 : 5); await until(() => ER.band, 6); await run(24); if (!ER.band) return 'no band'; const w = ER.band.who; await put(w[0].p.clone().addScaledVector(h.z, -1.7).addScaledVector(h.x, 0.9).addScaledVector(h.y, 0.2), w[0].p.clone().addScaledVector(h.y, 1.2)); const p = prompts(); const c = g.deals.p.credits; await tap('KeyE'); await run(0.3); window.BH = h; return { at: h.station.name, crowd: w.length, p, paid: c - g.deals.p.credits, said: toasts().at(-1), on: w.map((p) => F(p.p.clone().sub(h.pos).dot(h.y))) };
    }); ok('somebody plays, a few stop, and can be tipped', r.crowd >= 3 && r.paid === 2); await go('stand back', async () => { const w = ER.band.who[0]; await put(w.p.clone().addScaledVector(BH.z, -6.5).addScaledVector(BH.x, 1.6).addScaledVector(BH.y, 0.2), w.p.clone().addScaledVector(BH.y, 1)); }); await look('riders-band');
    const s = await go('a scare', async () => { TR.street.scare(G.walker.pos.clone(), 40); await run(3); return { band: !!ER.band, hung: TR.street.people.filter((p) => p.plays && p.aboard).length }; }); ok('a fright clears them off', !s.band && !s.hung);
  }
  if (part('parcel')) {
    const r = await go('a parcel', async () => {
      const g = G; let h = null; for (let i = 0; i < 6 && !h; i++) { h = TR.halts.find((h) => h.station.dirs[0] === h.dir && h.W.slabs.some((s) => s.k === 'bench') && UE.parcelAt(h.net, h.station, g.time) && UE.parcelAt(h.net, h.station, g.time + 30)); if (!h) g.time += 300; } if (!h) return 'none anywhere'; ER.gone.clear(); await to(h, 3, 0); await until(() => ER.lost, 6); const l = ER.lost; if (!l) return 'not there'; const near = l.pos.clone().addScaledVector(h.x, -1).addScaledVector(h.y, -0.3); await put(near, l.pos); const p = prompts(); window.LP = l; return { at: h.station.name, p, sees: sees() };
    }); ok('there is one on a bench', /parcel/i.test(r.p ?? '')); await look('riders-parcel');
    const d = await go('to its owner', async () => { const g = G; await tap('KeyE'); await run(0.4); const t = talk(); await pick(/Take it/); const a = goal(), c = g.deals.p.credits, k = ER.carry; if (!k) return { t }; const h = TR.halts.find((h) => h.net.key === k.net.key && h.station.id === k.p.to.id && h.station.dirs[0] === h.dir); await to(h, 3, -3); await until(() => ER.carry?.who, 6); const w = ER.carry?.who; if (!w) return { t, a, none: true }; await put(w.p.clone().addScaledVector(h.x, 1.1).addScaledVector(h.y, 0.2), w.p.clone().addScaledVector(h.y, 1.4)); const p = prompts(); await tap('KeyE'); await run(0.4); return { t, a, p, paid: g.deals.p.credits - c, carry: !!ER.carry, said: toasts().at(-1) }; }); ok('it gets there and is paid for', d.paid > 0 && !d.carry);
  }
  if (part('roof')) {
    const r = await go('up on the roof', async () => {
      const g = G, W = g.walker; LAW.length = 0; const t = TR.trains.filter((t) => t.line.mode === 'rail' || t.line.mode === 'tram').sort((a, b) => a.d - b.d)[0], k = t.cars[1] ?? t.cars[0], m = UT.MAKES[t.line.mode]; window.RT = t; window.RK = k; await until(() => t.standing && t.left > 2, 120); await put(inn(k, 0, m.high + 0.3, 0.4)); await run(0.4); const on0 = !!TR.aboard; await until(() => t.v > 8, 60); let off = 0, y = []; for (let i = 0; i < 3; i++) { await tap('Space'); await run(1.6, 1 / 30, () => { if (!TR.aboard) off++; }); const p = W.pos.clone().sub(k.pos); y.push([F(p.dot(k.side)), F(p.dot(k.up)), F(p.dot(k.fwd))]); }
      return { mode: t.line.mode, on0, off, y, v: F(t.v), high: m.high, say: toasts() };
    }); ok('it stays under them, and jumping there is only jumping', r.on0 && !r.off); await go('look along', () => { G.walker.fwd.copy(level(RK.fwd, G.walker.pos)); G.walker.pitch = -0.1; }); await look('riders-roof');
    const s = await go('at a station', async () => { await until(() => RT.standing && RT.since > 1, 200); await run(0.5); return [...LAW]; }); ok('up there at a station is trespass', s.includes('trespass'));
    const j = await go('off it at speed', async () => { const g = G, W = g.walker; await until(() => RT.v > 9, 90); const h0 = g.armed.kit.hull + g.armed.kit.shield, v = RT.v, k = RK; const p = W.pos.clone().addScaledVector(k.side, 2.4); W.pos.copy(p); let slide = 0; const from = W.pos.clone(); await run(0.1); const e = W.vel.clone().dot(k.fwd); let least = 1e9; await run(5, 1 / 30, () => (least = Math.min(least, g.armed.kit.hull + g.armed.kit.shield))); const b = W.on.body; return { v: F(v), kept: F(e), went: F(W.pos.distanceTo(from)), over: F(W.pos.length() - b.def.radius - W.on.floor(W.pos)), hull: [h0, F(least)], say: toasts().slice(-2), mode: g.mode, aboard: !!TR.aboard }; }); ok('they go on as fast as it did, land, and it hurts', j.kept > 5 && j.over < 0.4 && !j.aboard && j.hull[1] < j.hull[0]);
    const x = await go('shot aboard', async () => { const g = G, t = TR.trains.filter((t) => TR.street.people.some((p) => p.aboard && p.sit && t.cars.some((k) => k.pos.distanceTo(p.p) < 6))).sort((a, b) => a.d - b.d)[0]; if (!t) return 'nobody riding'; const who = TR.street.people.filter((p) => p.aboard && p.sit && t.cars.some((k) => k.pos.distanceTo(p.p) < 6)).slice(0, 2), F0 = g.cars.pile.falls; await put(inn(t.cars[0], 0, 0.3, 0)); await run(0.3); for (const p of who) F0.throw(p, 0.4, 0.6, 0.2, 3); await run(30, 1 / 30); const b = g.walker.on; return who.map((p) => { const at = p.hit?.pos ?? p.p; return { here: F(p.here), hit: p.hit?.stage ?? null, over: F(at.length() - b.body.def.radius - b.floor(at)), aboard: p.aboard }; }); }); ok('nobody knocked down aboard is left in the air', Array.isArray(x) && x.every((p) => p.here < 0.05 || p.over < 1.6 || p.aboard));
  }
  if (part('rails')) {
    const r = await go('left on the rails', async () => {
      const g = G, P = g.cars.pile, W = g.walker, t = TR.trains.filter((t) => t.line.mode === 'tram').sort((a, b) => a.d - b.d)[0]; if (!t) return 'no trams here'; await until(() => t.v > 6, 60); const s = new V(), out = [], b = W.on.body, C = t.cars[0];
      // Things 45 metres ahead of it: a car, an omnibus, a police car, one after another.
      for (const seed of [0.3, UV.vanSeed('bus', 0.4), 1.4]) { await until(() => t.v > 8 && t.left > 7, 120); const p = C.pos.clone().addScaledVector(C.fwd, 45); p.setLength(b.def.radius + W.on.floor(p) + 0.1); await put(p.clone().addScaledVector(C.side, 13).addScaledVector(C.up, 0.5), p); if (C.pos.distanceTo(p) < 12) continue; P.begin(W.on, g.locals.city, p); const c = P.make(b, p, C.side.clone(), seed, 1, 'left'); P.add(c); let v = 99; await run(9, 1 / 30, () => (v = Math.min(v, t.v))); const d = c.pos.clone().sub(p); out.push({ seed: F(seed), moved: F(d.length()), hp: F(c.hp), is: c.is, inway: P.trains.some((q) => q.ref === 'train' && Math.hypot(q.x - c.body.x, q.z - c.body.z) < 1.5) }); P.drop(c); }
      return out;
    }); ok('a tram moves whatever is in its way', Array.isArray(r) && r.length > 1 && r.every((q) => q.moved > 1.5 && q.hp < 100));
    const k = await go('knocked by a tram', async () => { const g = G, W = g.walker, t = TR.trains.filter((t) => t.line.mode === 'tram').sort((a, b) => a.d - b.d)[0]; if (!t) return null; await until(() => t.v > 8 && t.left > 5, 120); const C = t.cars[0], p = C.pos.clone().addScaledVector(C.fwd, 26); await put(p); const h = g.armed?.kit?.hull; const from = W.pos.clone(); await run(6); return { hull: [h, g.armed?.kit?.hull], went: F(W.pos.distanceTo(from)), over: F(W.pos.length() - W.on.body.def.radius - W.on.floor(W.pos)), aboard: !!TR.aboard, mode: g.mode }; }); ok('a tram knocks the player clear', !k || (k.went > 2 && k.over < 0.4 && !k.aboard));
    const s = await go('a siren', async () => {
      const g = G, P = g.cars.pile, T = g.locals.city.traffic; let q = null; for (let i = 0; i < 40 && !q; i++) { T.each(g.walker.pos, 70, g.time, 2, (s) => { const t = s.run % 1; if (!q && t > 0.15 && t < 0.4) q = { lane: s.lane, id: s.id, pos: s.pos.clone(), fwd: s.fwd.clone() }; }); await run(0.5); } if (!q) return 'no traffic'; const siren = new V(); let slow = 99, aside = 0, n = 0; T.each(q.pos, 40, g.time, 2, (s) => { if (s.lane === q.lane && s.id === q.id) { q.pos = s.pos.clone(); q.fwd = s.fwd.clone(); } }); siren.copy(q.pos).addScaledVector(q.fwd, 32); P.sirens.push(siren); await run(5, 1 / 30, () => { if (!P.sirens.includes(siren)) P.sirens.push(siren); siren.addScaledVector(q.fwd, -4 / 30); for (const c of P.cars) if (c.is === 'live' && c.lane) { n = Math.max(n, 1); if (c.lane.lane === q.lane && c.lane.id === q.id) { slow = Math.min(slow, c.lane.v); aside = Math.max(aside, c.lane.aside ?? 0); } } }); const i = P.sirens.indexOf(siren); if (i >= 0) P.sirens.splice(i, 1); await run(30); return { slow: F(slow), aside: F(aside), left: P.cars.filter((c) => c.is === 'live' && c.lane.stuck > 5).length };
    }); ok('ordinary cars pull over for a siren and go on after', s.aside > 0.5 && !s.left);
  }
  if (part('gone')) {
    const r = await go('away and back', async () => { const g = G, W = g.walker, here = W.pos.clone(); const n = TR.street.people.length; g.board(); await run(0.3); const f = g.flight, { decodeAddress } = await import('/src/universe/galaxy.ts'), from = g.world.sys.star, other = g.save.places.map((p) => decodeAddress(p.address)).find((s) => s.seed !== from.seed); g.arrive(other, -1); await run(2); const away = [TR.nets.length, TR.folk.size, !!ER.band, !!ER.check]; g.arrive(from, -1); await run(1); const m = g.locals.marks.find((m) => m.city); g.travel(m.key, 'appear'); await until(() => f.mode === 'landed', 20); await tap('KeyE'); await run(2); await until(() => !g.locals.city?.busy, 12); window.TR = g.field.layers.find((l) => 'nets' in l && 'halts' in l); return { away, back: TR.nets.length, mode: g.mode, n }; }); ok('it is put away and comes back', r.away?.[0] === 0 && r.back > 0);
  }
  if (part('express')) {
    await land('world'); const r = await go('across districts', async () => {
      const g = G; const L = g.locals.city.layout, x = TR.nets.filter((n) => n.lines.some((l) => l.mode === 'express')); const h = TR.halts.filter((h) => h.line.mode === 'express').sort((a, b) => a.pos.distanceTo(g.walker.pos) - b.pos.distanceTo(g.walker.pos))[0]; if (!h) return { nets: TR.nets.map((n) => n.name) }; const o = TR.halts.filter((q) => q.net === h.net && q.line === h.line && q.station !== h.station)[0]; await to(h, 2.6, 0); window.XH = h; const s = strip(); g.way.send(on(o, 60, -o.H, 60), 'the next district'); await run(1); return { nets: TR.nets.length, x: x.length, from: h.station.name, to: o.station.name, km: F(o.pos.distanceTo(h.pos) / 1000), s, goal: goal(), sees: sees() };
    }); ok('an express goes to the next district', r.x > 0 && !!r.goal); await look('riders-express');
    const e = await go('ride it', async () => { const g = G, h = XH, find = () => TR.trains.find((t) => t.line === h.line && t.net === h.net && t.standing && t.call === h.call && t.door > 0.95); const w = await until(find, 900, () => { if (!TR.trains.some((t) => t.line === h.line && t.d < 900)) g.time += 0.3; }); const t = find(); if (!t) return { w }; await put(inn(t.cars[0], 0, 0.3, 0)); await run(1); const from = g.walker.pos.clone(); await until(() => t.v > 30, 60); window.XT = t; return { on: !!TR.aboard, v: F(t.v), goal: goal(), strip: strip(), going: F(g.walker.pos.distanceTo(from)) }; }); ok('aboard', e.on); await go('out of the window', () => { const k = TR.aboard.car, W = G.walker; W.fwd.copy(level(k.side.clone().addScaledVector(k.fwd, 0.4), W.pos)); W.pitch = -0.15; }); await look('riders-express-view');
    const a = await go('arrive', async () => { const c = XT.call; let lost = 0; await until(() => XT.standing, 400, () => { if (!TR.aboard) lost++; }); await run(2); return { at: XT.net.stations[XT.line.calls[XT.call].station].name, lost, goal: goal(), nets: TR.nets.length }; }); ok('and off in another one', !a.lost && a.at !== r.from);
  }
  done();
};

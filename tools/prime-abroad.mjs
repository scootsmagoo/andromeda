// Venar Prime outside the Metropole, as somebody finds it who lands anywhere. SHOTS=dir node tools/shot.mjs tools/prime-abroad.mjs part ...   SUN=0.55 day, 0.05 dusk, -0.4 night
// spot:<n,...>  a seeded random spot: land, get out, look, walk some minutes, and say what there was. fl:<flavour,...> a spot in a district of that flavour. edge: on the seam of two cube faces. pole: at the pole.
// game:<cups,race,auction,bell,song,supper,quiz,index>  the port nearest the start with that game: a picture from the pad and one in front, then played by real keys. host: the stand, the taxi.
// other:<capital 0-4>  a capital of somebody else. WALK=seconds. air: from above the roofs before coming down.
import { play } from './lib/play.mjs';
export default async (page, shot, base, args) => {
  const { go, look, ok, done } = await play(page, shot, base), sun = +(process.env.SUN ?? 0.55), tag = sun > 0.2 ? '' : sun > -0.12 ? '-dusk' : '-night', W = +(process.env.WALK ?? 40);
  await page.evaluate(() => {
    window.world = async (i) => { const { capitalStars } = await import('/src/universe/civ.ts'), { generateSystem } = await import('/src/universe/system.ts'), star = capitalStars()[i].star, d = generateSystem(star).planets.find((p) => p.type === 'city'); if (G.walker) { G.board?.(); await run(0.2); } if (G.world.sys.star.seed !== star.seed) { G.arrive(star, d.id); await run(0.5); } window.B = G.world.planets[d.id]; return B.def.name; };
    window.rand = (n) => { const f = (k) => { const x = Math.sin(n * 127.1 + k * 311.7) * 43758.5453; return x - Math.floor(x); }, z = f(1) * 2 - 1, a = f(2) * 6.28318, r = Math.sqrt(1 - z * z); return new V(Math.cos(a) * r, z, Math.sin(a) * r); };
    /** Down at the port nearest to a direction, and out. */
    window.land = async (d, sun, air) => {
      const { CityLayout } = await import('/src/universe/citylayout.ts'), C = await import('/src/universe/capital/index.ts'); d = d.clone().normalize(); hour(B, d, sun); const R0 = B.def.radius, p = d.clone().multiplyScalar(R0 + 2500).applyQuaternion(B.quat).add(B.pos);
      const e = new V(d.y, d.z, d.x).cross(d).normalize(); G.flight.place(p, d.clone().multiplyScalar(R0 + 900).addScaledVector(e, 5000).applyQuaternion(B.quat).add(B.pos), d.clone().applyQuaternion(B.quat)); G.flight.vel.set(0, 0, 0); G.flight.throttle = 0; G.chase?.quat.copy(G.flight.quat); await run(1);
      await until(() => G.locals.city?.body === B, 20); const L = G.locals.city.layout, me = () => G.flight.pos.clone().sub(B.pos).applyQuaternion(B.quat.clone().invert()).normalize(); if (air) return { flavour: null };
      const u = me(), pad = L.pad(u.x, u.y, u.z, 1600); if (!pad) return 'no pad within 1600 m';
      const at = new V(...pad.dir).multiplyScalar(R0 + pad.h); G.put({ key: 'abroad', name: pad.name, kind: '', pos: at.clone().applyQuaternion(B.quat).add(B.pos), radius: 0, body: B, city: { index: -1, wild: true, seed: 1, name: pad.name, faction: -1, radius: 120, dome: false, x: pad.dir[0], y: pad.dir[1], z: pad.dir[2], h: pad.h } }, true);
      const t = await until(() => G.flight.mode === 'landed', 90); if (G.talk.isOpen) await tap('Escape'); await tap('KeyE'); await until(() => G.mode === 'foot', 12); await run(2);
      const c = L.toCell(...G.walker.pos.clone().normalize().toArray()); return { pad: pad.name, mode: G.mode, t, face: c.face, cell: [c.cx, c.cy], N: L.N, flavour: C.partOf(L, c.face, c.cx, c.cy), people: G.locals.people?.folk.filter((f) => f.here).length };
    };
    /** Everything E or a name in the air offers within so many metres, by what it says. */
    window.about = (r = 200) => { const me = G.walker.pos, acts = new Map(), put = (m, k, d) => m.set(k, Math.min(m.get(k) ?? 1e9, Math.round(d))); for (const l of G.field.layers) for (const a of (l.acts?.(me) ?? [])) put(acts, a.label, a.pos.distanceTo(me)); const s = new Map(); for (const l of G.field.layers) for (const a of (l.sights?.(me) ?? [])) if (a.pos.distanceTo(me) < r) put(s, `${a.label}${a.sub ? ` (${a.sub})` : ''}`, a.pos.distanceTo(me)); return { acts: [...acts].map((x) => x.join(' ')), sights: [...s].map((x) => x.join(' ')) }; };
    /** Along the pavements as somebody would stroll: turning where it stops. Notes every new prompt, toast and name. */
    window.stroll = async (secs) => {
      const seen = new Map(), note = (k) => { k = k.replace(/\d+ m\b/g, '').trim(); if (k && !seen.has(k)) seen.set(k, Math.round(t)); }; let t = 0, stuck = 0, last = G.walker.pos.clone(); const from = last.clone(); G.input.fake('KeyW', true); G.input.fake('ShiftLeft', true);
      while (t < secs && G.walker) { await run(0.5); t += 0.5; note(prompts()); toasts().forEach((x) => note(`TOAST ${x}`)); for (const s of document.querySelectorAll('.hud-sight,[class*=sight]')) if (s.textContent && s.style.display !== 'none') note(`NAME ${s.textContent}`); const d = G.walker.pos.distanceTo(last); last.copy(G.walker.pos); if (d < 0.8) { stuck++; const u = G.walker.pos.clone().normalize(); G.walker.fwd.applyAxisAngle(u, stuck % 4 === 3 ? 2.4 : 0.8).normalize(); } }
      G.input.fake('KeyW', false); G.input.fake('ShiftLeft', false); return { went: Math.round(G.walker?.pos.distanceTo(from) ?? -1), stuck, seen: [...seen].map(([k, t]) => `${t}s ${k}`) };
    };
  });
  const tour = async (name, f, arg, w) => {
    const i = w ?? 5; await go('world', (i) => world(i), i);
    if (process.env.AIR) { await go(`${name} air`, async ([f, a, s]) => land(await (new Function(`return ${f}`)())(a), s, true), [f.toString(), arg, sun]); await look(`${name}-air${tag}`); }
    const r = await go(name, async ([f, a, s]) => land(await (new Function(`return ${f}`)())(a), s), [f.toString(), arg, sun]); if (r?.mode !== 'foot') { ok(`${name} landed`, false); return; }
    await look(`${name}-a${tag}`); if (W) { console.log(JSON.stringify(await page.evaluate(() => about()))); const q = await go('stroll', (w) => stroll(w), W); await look(`${name}-b${tag}`); await go('more', (w) => stroll(w), W); await look(`${name}-c${tag}`); void q; }
  };
  for (const part of args.length ? args : ['spot:1']) {
    const [what, more] = part.split(':'), list = more?.split(',') ?? [];
    if (what === 'spot') for (const n of list) await tour(`spot${n}`, (n) => window.rand(n), +n);
    if (what === 'fl') for (const f of list) await tour(f, async (f) => { const [q, n] = f.split('@'), C = await import('/src/universe/capital/skyline/shape.ts'), { gridSize } = await import('/src/universe/citylayout.ts'), { faceDir } = await import('/src/universe/cubesphere.ts'), N = gridSize(B.def.radius); let k = +(n ?? 0); for (let i = 5; i < 5000; i++) { const face = (i * 7) % 6, x = (i * 37) % (N >> 5), y = (i * 53 + 3) % (N >> 5); if (C.flavourAt(face, x * 32, y * 32, N) === q && !k--) return new V(...faceDir(face, ((x * 32 + 16) * 2) / N - 1, ((y * 32 + 16) * 2) / N - 1, [0, 0, 0])); } }, f);
    if (what === 'edge') await tour('edge', () => new V(0.7071, 0.13, 0.7071));
    if (what === 'corner') await tour('corner', () => new V(0.577, 0.577, 0.5775));
    if (what === 'pole') await tour('pole', () => new V(0.001, 1, 0.001));
    if (what === 'game') for (const g of list) {
      await go('world', (i) => world(i), 5); const r = await go(`port ${g}`, async ([g, s]) => { const { CityLayout } = await import('/src/universe/citylayout.ts'), A = await import('/src/universe/capital/abroad.ts'), L = new CityLayout(B.terrain, 'iron'); for (let i = 0; i < 4000; i++) { const f = i % 6, x = ((i * 397) % (L.N >> 3)) * 8, y = ((i * 211) % (L.N >> 3)) * 8; if (A.portPlan(L, f, x, y).game === g) return land(new V(...L.spot(f, x + 3, y + 3)), s); } }, [g, sun]);
      await go('there', async () => { window.AB = () => G.field.layers.flatMap((l) => [l, ...(Array.isArray(l.list) ? l.list : []), ...(Array.isArray(l.on) ? l.on : [])]).find((l) => l.port)?.port; await until(() => AB()?.ready, 20); const p = AB(); window.front = (x, y, z, tx, ty, tz) => { const a = p.to(x, y, z), b = p.to(tx, ty, tz); stand(p.seat.global(a.x, a.y, a.z, new V()), p.seat.dirGlobal(b.clone().sub(a).setY(0).normalize(), new V())); G.walker.pos.copy(p.seat.global(a.x, a.y, a.z, new V())); face(p.seat.global(b.x, b.y, b.z, new V())); }; await run(2); return { name: p.spot.name, plan: p.spot.plan.game, off: p.off, prompts: prompts() }; }); void r;
      await look(`g-${g}-pad${tag}`); await go('front', async () => { front(1.2, 0, 9, 0, 2.2, 0); await run(1.5); return prompts(); }); await look(`g-${g}${tag}`);
      if (process.env.PLAY) await go(`play ${g}`, async (g) => {
        const heard = []; if (!G.field.c.__e) { const c = G.field.c, s = c.shout.bind(c), y = c.say.bind(c); c.__e = 1; c.shout = (...a) => { heard.push(a.join(': ')); return s(...a); }; c.say = (...a) => { heard.push(`* ${a[0]} / ${a[1]}`); return y(...a); }; } const g0 = G.deals.p.credits, M = AB().game, log = [], E = async () => { log.push(prompts()); await tap('KeyE'); await run(0.15); };
        const beat = async (k) => { for (let i = 0; i < k * 400 && M.bar; i++) { const b = M.bar, q = (b.t * b.speed) % 2, m = q < 1 ? q : 2 - q; if (m > b.z + 0.03 && m < b.z + b.wide - 0.03) await tap('KeyE'); else await run(1 / 60, 1 / 60); } };
        if (g === 'bell') { front(0.9, 0, 2.2, 0.9, 1, 0); await run(0.3); await E(); await beat(8); await run(3); }
        if (g === 'song') { front(0, 0, 2.6, 0, 1.6, 0); await run(0.3); await E(); await beat(12); await run(3); }
        if (g === 'cups') { front(0, 0, 1.3, 0, 1, 0); await run(0.3); await E(); await until(() => M.st === 'pick', 30); front(0, 0, 1.3, [-0.7, 0, 0.7][M.at], 1, 0); await run(0.1); await E(); await run(1.6); front(0, 0, 1.4, -0.9, 1.2, 0); await run(0.1); await E(); await run(1); }
        if (g === 'race') { front(1, 0, 3.4, 1, 1, 1.9); await run(0.3); await E(); await run(6); window.MID = 1; await run(8); }
        if (g === 'auction') { front(0, 0, 2.3, 0, 1.2, 0); await run(0.3); await E(); for (let i = 0; i < 60 && M.st === 'on'; i++) { if (M.top !== 9 && M.price < 120) await E(); await run(0.5); } await run(1); }
        if (g === 'index') { front(0, 0, 2.2, 0, 1, 0.9); await run(0.3); await E(); for (let i = 0; i < 3 && M.st === 'on'; i++) { const up = M.v[M.at] < 5; front(0, 0, 2.2, up ? -1.3 : 1.3, 1, 0.9); await run(0.1); await E(); await run(1.4); } if (M.st === 'on') { front(0, 0, 2.2, 0, 1, 0.9); await run(0.1); await E(); } }
        if (g === 'supper') { front(3, 0, 0.2, 3, 1.2, -1); await run(0.3); await E(); for (let i = 0; i < 90 && M.on; i++) { const q = M.eat.find((e) => e.want >= 0); if (!q) { await run(0.4); continue; } const px = -1.7 + q.want * 1.7; await walkTo(px, -0.7); front(px, 0, -0.7, px, 1, -1.7); await run(0.1); await E(); front(q.x, 0, 0.1, q.x, 0.9, 1.5); await run(0.1); await E(); await run(1.5); } async function walkTo() {} await run(1); }
        if (g === 'quiz') { front(0, 0, 1.5, 0, 1.2, 0); await run(0.3); await E(); for (let i = 0; i < 3; i++) { const l = G.talk.view?.options ?? []; log.push(`${G.talk.view?.line} > ${l.map((o) => o.label).join(' / ')}`); await tap('Digit1'); await run(0.2); } }
        return { log, heard, paid: G.deals.p.credits - g0 };
      }, g); await look(`g-${g}-after${tag}`);
    }
    if (what === 'host') { await go('world', (i) => world(i), 5); await go('land', (s) => land(rand(4), s), sun); await go('there', async () => { window.AB = () => G.field.layers.flatMap((l) => [l, ...(Array.isArray(l.list) ? l.list : []), ...(Array.isArray(l.on) ? l.on : [])]).find((l) => l.port)?.port; await until(() => AB()?.ready, 20); const p = AB(), H = p.H, c = Math.cos(H.a); stand(p.seat.global(H.x, 0, H.z + c * 5, new V()), p.seat.dirGlobal(new V(0, 0, -c), new V())); G.walker.pos.copy(p.seat.global(H.x, 0, H.z + c * 5, new V())); face(p.seat.global(H.x, 1.8, H.z, new V())); await run(1); }); await look(`host${tag}`);
      for (const k of (process.env.KEYS ?? 'KeyE,Digit1').split(',')) { await go(k, async (k) => { await tap(k); await run(0.5); return { at: AB()?.spot.name, mode: G.mode, say: G.talk.view?.line, o: G.talk.view?.options.map((o) => `${o.label} (${o.note})`), toasts: toasts() }; }, k); } await look(`host-talk${tag}`); }
    if (what === 'other') for (const n of list) await tour(`other${n}`, () => new V(0.31, 0.22, 1), null, +n);
  }
  done();
};

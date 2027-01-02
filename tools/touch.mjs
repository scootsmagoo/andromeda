// Everything that can be done with bare hands, done with the keys a person would use, and photographed.
// From the worktree: /home/user/shot.sh 5216 tools/touch.mjs [part ...]     or SHOTS=shots node tools/shot.mjs tools/touch.mjs [part ...]
// Parts: throw moon people beasts lock finds plants room keep station cabin city geyser bones grove. A planet type after a colon, as in geyser:ice. With none: all but the wonders.
import { play } from './lib/play.mjs';
import { wild } from './lib/wild.mjs';
export default async (page, shot, base, args) => {
  const { go, look, ok, done } = await play(page, shot, base); await wild(page);
  const parts = args.length ? args : ['throw', 'moon', 'people', 'beasts', 'lock', 'finds', 'plants', 'room', 'keep', 'station', 'cabin', 'city'];
  await page.evaluate(() => {
    window.L = () => G.touch.loose;
    /** Whatever the prompts say, without the furniture. */
    window.says = () => [...document.querySelectorAll('.hud-prompts > *, .hud-prompt')].map((e) => e.textContent).join(' / ') || G.field.act?.label || G.touch.act?.label || '';
    window.last = () => { const t = toasts(); return t[t.length - 1] ?? ''; };
    /** Works the lock: E as the light crosses the gap. */
    window.crack = async () => { let n = 0; for (let i = 0; i < 3000 && G.touch.ring; i++) { const r = G.touch.ring, T = Math.PI * 2, d = Math.abs(((r.at - r.gap + T * 1.5) % T) - Math.PI); if (d < 0.14 && !(G.touch.still > 0)) { await tap('KeyE'); n++; } else await run(1 / 60, 1 / 60); } return n; };
    /** Walks up to something of a kind and picks it up with X. */
    window.fetch1 = async (k) => { const t = L().list.find((q) => q.kind === k); if (!t) return null; const e = level(G.walker.pos.clone().sub(t.b.pos), t.b.pos); if (G.walker.pos.distanceTo(t.b.pos) > 6) stand(t.b.pos.clone().addScaledVector(e, 3), e.negate()); await walk(t.b.pos, 1.2, 8); face(t.b.pos); await run(0.2); await tap('KeyX'); await run(0.4); return L().held?.kind ?? null; };
    /** Out of the ship and onto the concourse. */
    window.dock = async () => { const { decodeAddress } = await import('/src/universe/galaxy.ts'); if (G.walker) { G.board(); await run(0.3); } for (const p of G.save.places) { G.arrive(decodeAddress(p.address), -1); await run(0.3); if (G.locals.stations.length) break; } const s = G.locals.stations[0]; if (!s) return null; G.flight.berthAt(s); G.moor(); for (let i = 0; i < 400 && !s.ready; i++) await run(0.1); G.stepOut(); await run(1); return s; };
  });
  for (const p of parts) {
    const [part, type] = p.split(':');
    if (part === 'throw' || part === 'moon') {
      const moon = part === 'moon';
      await go(p, (o) => wild(o), moon ? { grav: 1.6 } : { type: type ?? 'terran', air: true });
      await go('set out', () => { const S = L(); ['crate', 'barrel', 'keg', 'rock', 'bone', 'gourd', 'ball', 'tin', 'cup', 'crate'].forEach((k, i) => S.set(k, ahead(4 + (i % 2), (i - 4.5) * 0.9), { look: i, turn: i, table: k === 'crate' ? 'crate' : undefined, seed: 7 + i })); });
      await look(`${part}-things`);
      for (const k of moon ? ['rock', 'ball', 'crate'] : ['rock', 'crate', 'ball']) {
        ok(`X picks up the ${k}`, (await go(`pick ${k}`, (k) => fetch1(k), k)) === k);
        if (k === 'crate') await look(`${part}-carry`);
        const r = await go(`throw ${k}`, async () => { const t = L().held, a = t.b.pos.clone(), g = G.walker; g.fwd.copy(level(ahead(10).sub(g.pos), g.pos)); g.pitch = 0.25; await keep('Mouse0', 0.95); const v = t.b.vel.length(); let far = 0, high = 0; const R = a.length(); await until(() => t.b.still || t.gone, 90, () => { far = Math.max(far, t.b.pos.distanceTo(a)); high = Math.max(high, t.b.pos.length() - R); }); return { v: F(v), far: F(far), high: F(high), broke: t.gone, still: t.b.still, said: last() }; });
        ok('it flew, and landed', r.far > (moon ? 8 : 5) && (r.still || r.broke || r.far > 300));
      }
      const kick = await go('kick', async () => { const t = L().list.find((q) => q.kind === 'ball'), a = t.b.pos.clone(), e = level(G.walker.pos.clone().sub(a), a); stand(a.clone().addScaledVector(e, 4), e.clone().negate()); G.input.fake('ShiftLeft', true); G.input.fake('KeyW', true); await run(0.9, 1 / 30, () => face(t.b.pos)); G.input.fake('KeyW', false); G.input.fake('ShiftLeft', false); await run(0.25); return F(t.b.pos.distanceTo(a)); });
      ok('a ball can be kicked', kick > 2); await look(`${part}-kick`);
      ok('a crate can be stood on', await go('stand on one', async () => { const c = L().set('crate', ahead(3), {}), W = G.walker, g = W.pos.length(); stand(c.b.pos.clone(), W.look); W.on.setHeight(W.pos, W.on.height(W.pos) + 1.6); let top = 0; await run(3, 1 / 30, () => { top = Math.max(top, W.pos.length() - g); }); const up = W.pos.length() - c.b.pos.length(); L().set('barrel', c.b.pos.clone(), {}); stand(ahead(4), W.look); await run(0.3); return W.grounded && up > 0.2 && up < 1 && top < 4; }));
      await go('bang', async () => { const S = L(), a = ahead(10); window.KG = [S.set('keg', a, {}), S.set('keg', ahead(11, 1.2), {})]; S.set('crate', ahead(10.5, -1.3), {}); S.set('barrel', ahead(9.2, 1.6), {}); await arm('carbine'); const up = G.walker.pos.clone().normalize(); for (let i = 0; i < 40 && !KG[0].gone; i++) await shoot(() => KG[0].b.pos.clone().addScaledVector(up, 0.1), 0.1); await run(0.1); G.walker.third = true; });
      await look(`${part}-bang`); ok('kegs go up, one after another', await go('left', async () => { await run(2.5); await tap('KeyQ'); return KG[0].gone && KG[1].gone; }));
    }
    if (part === 'lock') {
      await go(p, (o) => wild(o), { type: type ?? 'desert' });
      await go('boxes', async () => { const { Crate, Chest, Locker, Toolbox, ColdCase } = await import('/src/game/box.ts'), { Seat } = await import('/src/render/seat.ts'), W = G.walker, b = W.on.body, q = ahead(5), s = new Seat(b, q.clone().normalize(), W.on.floor(q), 0), grp = new b.group.constructor(); grp.position.copy(s.origin); grp.quaternion.copy(s.quat); b.group.add(grp); const y = (x) => s.ground(x, 0);
        window.BX = [Crate, Chest, Locker, Toolbox, ColdCase].map((K, i) => new K(G.world, b.lit, grp, { at: [(i - 2) * 1.8, y((i - 2) * 1.8), 0], seed: 40 + i, locked: i !== 3, tier: 2 })); window.SE = s; const map = (p, o) => s.global(p.x, p.y, p.z, o);
        G.field.layers.push({ update: (dt, c) => BX.forEach((x) => x.update(dt, c)), dispose() {}, acts: () => BX.flatMap((x) => x.acts(map)), quarry: { line: (a, d, m) => { let r = null; for (const x of BX) r = x.quarry.line(a, d, r?.d ?? m) ?? r; return r; }, near: (a, r, o) => BX.forEach((x) => x.quarry.near(a, r, o)) } });
        window.by = async (i) => { const x = (i - 2) * 1.8, q = s.global(x, 0, 1.5, new V()); stand(q, s.global(x, 0, 0, new V()).sub(q)); face(s.global(x, 0.5, 0, new V())); await run(0.3); return says(); }; const q0 = s.global(0, 0, 4.6, new V()); stand(q0, s.global(0, 0, 0, new V()).sub(q0)); face(s.global(0, 0.6, 0, new V())); await run(0.3); });
      await look('lock-shut');
      await go('by the crate', async () => { const a = await by(0); await tap('KeyE'); await run(0.3); return a; }); await look('lock-ring');
      ok('the lock gives, to somebody patient', await go('pick', async () => { const n = await crack(); await run(0.5); return n >= 3 && BX[0].open; })); await look('lock-pop');
      ok('a plain lid just opens', await go('open', async () => { await by(3); await tap('KeyE'); await run(1); return BX[3].open; }));
      ok('a charge opens one', await go('blow', async () => { G.pack.add('bomb', 2); await by(1); await tap('KeyE'); await run(0.2); await tap('KeyX'); G.input.fake('KeyS', true); await run(3.2); G.input.fake('KeyS', false); await run(1); return BX[1].open && G.save.purse.pack.bomb >= 1; }));
      ok('so does shooting it', await go('shoot', async () => { const s = SE, x = 1.8 * 2, q = s.global(x, 0, 6, new V()); stand(q, s.global(x, 0, 0, new V()).sub(q)); await arm('carbine'); await shoot(() => s.global(x, 0.45, 0, new V()), 2.5); await tap('KeyQ'); return BX[4].open; }));
      await go('stand back', async () => { G.walker.third = true; const q0 = SE.global(0, 0, 4.6, new V()); stand(q0, SE.global(0, 0, 0, new V()).sub(q0)); face(SE.global(0, 0.6, 0, new V())); await run(1); }); await look('lock-open');
    }
    if (part === 'finds') {
      await go(p, (o) => wild(o), { type: type ?? 'barren' });
      const s = await go('scan', async () => { await run(3); await tap('KeyF'); await run(0.3); return [[...G.field.layers[3].cells].map((f) => f.kind), toasts()]; }); ok('there are things about', s[0].length > 3); await look('finds-scan');
      const r = await go('walk over one', async () => { const F0 = G.field.layers[3], f = [...F0.cells].find((q) => q.kind.startsWith('item:')), id = f.kind.slice(5), n = G.save.purse.pack[id] ?? 0, e = level(G.walker.pos.clone().sub(f.pos), f.pos); stand(f.pos.clone().addScaledVector(e, 4), e.negate()); await walk(f.pos, 0.8, 5); await run(0.6); const got = (G.save.purse.pack[id] ?? 0) - n; F0.cells.clear(); await run(3); return [id, got, [...F0.cells].some((q) => q.id === f.id)]; });
      ok('small ones go in the pack, and stay gone', r[1] === 1 && !r[2]);
      const h = await go('strip one', async () => { const f = [...G.field.layers[3].cells].find((q) => q.kind === 'probe' || q.kind === 'satellite'); if (!f) return 'none here'; const e = level(G.walker.pos.clone().sub(f.pos), f.pos); stand(f.pos.clone().addScaledVector(e, 2.2), e.negate()); face(f.pos.clone().setLength(f.pos.length() + 1)); await run(0.3); G.input.fake('KeyE', true); await run(1); const bar = document.querySelector('.hud-force.on') !== null || !!document.querySelector('[class*=force].on'); await run(1.6); G.input.fake('KeyE', false); await run(0.4); return [f.kind, bar, f.done, last()]; }); if (Array.isArray(h)) { ok('holding E strips a probe, and the bar shows it', h[1] && h[2]); await look('finds-probe'); }
    }
    if (part === 'plants') {
      await go(p, (o) => wild(o), { type: type ?? 'terran', air: true, turn: 0.4 });
      ok('F says what is worth having', (await go('scan', async () => { await run(4); return G.field.layers[4].scan(G.walker.pos); }))?.length > 10);
      const near = `const p = [...G.field.layers[4].cells].find((q) => q.kind === K && q.full); if (!p) return null; const e = level(new V(1, 0.3, 0.2), p.pos); stand(p.pos.clone().addScaledVector(e, 1.7), e.clone().negate()); face(p.pos.clone().setLength(p.pos.length() + 0.5)); await run(0.4);`;
      const pick = (k) => page.evaluate(`(async () => { const K = '${k}'; ${near} window.PL = p; return says(); })()`);
      console.log('berries', await pick('berry')); await look('plants-berry');
      ok('berries come off, and are good to eat', await go('eat', async () => { G.walker.fuel = 0.1; await tap('KeyE'); await run(1); const n = G.save.purse.pack.berry; await tap('KeyE'); await run(0.3); return !PL.full && !PL.crop.visible && G.save.purse.pack.berry === n - 1 && G.touch.glowing > 0 && G.walker.fuel > 0.9; }));
      await go('dusk', async () => { hour(G.near.body, G.walker.pos.clone().normalize(), -0.3); G.walker.third = true; await run(0.3); }); await look('plants-glowing');
      ok('and grow back', await go('later', async () => { G.save.purse.clock += 1000; await run(3); return PL.full && PL.crop.visible; }));
      console.log('reeds', await pick('reed')); await go('cut', async () => { await tap('KeyE'); await run(0.6); return last(); });
    }
    if (part === 'people' || part === 'beasts') {
      await go(p, async (beasts) => {
        const { decodeAddress } = await import('/src/universe/galaxy.ts'); if (G.walker) { G.board(); await run(0.3); } let m = null;
        for (const q of [...G.save.places.map((q) => decodeAddress(q.address)), ...G.deals.neighbours.slice(0, 14).map((n) => n.star)]) { G.arrive(q, -1); await run(0.2); m = G.locals.marks.find((q) => q.city && !q.station && q.body?.terrain && (!beasts || q.body.def.creatures)); if (m) break; }
        if (!m) return 'nobody anywhere'; hour(m.body, new V(m.city.x, m.city.y, m.city.z), 0.5); G.travel(m.key, 'appear'); await until(() => G.flight.mode === 'landed', 25); await run(1); await tap('KeyE'); await until(() => G.mode === 'foot', 8); await run(2);
        window.who = beasts
          ? () => { const o = []; G.near.life.within(G.walker.pos, 900, (p, d, hurt, who, size) => { if (size > 0.3) o.push({ p: p.clone(), who, size }); }); return o.sort((a, b) => a.p.distanceTo(G.walker.pos) - b.p.distanceTo(G.walker.pos)); }
          : () => (G.locals.people?.folk ?? []).filter((f) => f.here >= 1 && f.scale > 0.85 && !f.hit).map((f) => ({ p: f.p, who: f, size: 1 })).sort((a, b) => a.p.distanceTo(G.walker.pos) - b.p.distanceTo(G.walker.pos));
        if (beasts) { const h = G.walker.pos.clone(), t = level(new V(0.4, 1, 0.3), h); for (let k = 0; k < 14 && who().length < 3; k++) { const q = h.clone().addScaledVector(t, 900 * (k + 1)); hour(m.body, q, 0.5); stand(q, t); await until(() => !G.world.pool.pending, 4); await run(0.6); } }
        return [m.name, who().length];
      }, part === 'beasts');
      const r = await go('throw at one', async () => {
        const out = []; for (const k of ['rock', 'gourd', 'rock', 'rock', 'rock', 'rock']) { const z = who()[0]; if (!z) return 'nobody'; const now = () => (who().find((q) => q.who === z.who) ?? z).p, d = level(z.p.clone().sub(G.walker.pos), z.p); stand(z.p.clone().addScaledVector(d, -2.5 - z.size), d); const t = L().set(k, ahead(1)); await run(0.1); await tap('KeyX'); if (!L().held) { out.push('nothing to pick up'); continue; } G.walker.third = true; G.input.fake('Mouse0', true); let n = 0; await run(0.7, 1 / 30, () => { if (++n === 16) { const p = now().clone(), e = level(G.walker.pos.clone().sub(p), p); stand(p.addScaledVector(e, 1.8 + z.size), e.negate()); } const p = now().clone(), v = p.clone().sub(z.was ?? p).multiplyScalar(30), t = p.distanceTo(G.walker.pos) / 14; z.was = p.clone(); face(p.setLength(p.length() + z.size * 0.7).addScaledVector(v, t)); }); G.input.fake('Mouse0', false); await until(() => t.struck.size, 1.2); out.push([k, t.struck.size, z.who.hit ? 'hit' : '', last()]); if (t.struck.size) { window.see1 = z; break; } } return out; });
      await look(`${part}-hit`); ok('it lands on somebody', Array.isArray(r) && r.some((q) => q[1] > 0)); await go('after', async () => { await run(3); return [toasts(), G.deals.p.credits]; }); await look(`${part}-after`);
    }
    if (part === 'room') {
      await go(p, (o) => wild(o), { type: type ?? 'barren' });
      await go('a cellar', async () => {
        const { RoomDeck } = await import('/src/render/roomdeck.ts'), { Chest } = await import('/src/game/box.ts'), T3 = await import('/node_modules/.vite/deps/three.js').catch(() => import('three')), W = 7, H = 4;
        class Cellar extends RoomDeck {
          door = { pos: new V(0, 0, 6), face: new V(0, 0, -1) }; get ready() { return true; }
          constructor(w) { super(w, { id: 'cellar', name: 'A cellar', seed: 5 }, 12); this.glow.setRGB(0.5, 0.48, 0.45); const m = new T3.Mesh(new T3.BoxGeometry(W * 2, H, W * 2), new T3.MeshStandardMaterial({ color: 0x8a8278, side: 1 })); m.position.y = H / 2; this.group.add(m); }
          floor(x, y, z) { return Math.abs(x) < W && Math.abs(z) < W ? 0 : null; } ceiling() { return H; } collide(p, r) { p.x = Math.max(-W + r, Math.min(W - r, p.x)); p.z = Math.max(-W + r, Math.min(W - r, p.z)); }
          ray(a, d, m) { let best = null; for (const [k, lo, hi] of [['x', -W, W], ['y', 0, H], ['z', -W, W]]) { const v = d[k]; if (Math.abs(v) < 1e-6) continue; const t = ((v > 0 ? hi : lo) - a[k]) / v; if (t > 0 && t < m && (!best || t < best.d)) { const n = new V(); n[k] = -Math.sign(v); best = { d: t, normal: n }; } } return best; }
        }
        const deck = new Cellar(G.world), site = { id: 'cellar', kind: 'cave', dir: G.walker.pos.clone().normalize(), h: G.walker.pos.length() - G.walker.on.body.def.radius, turn: 0, seed: 5 }; let box = null;
        G.field.c.enter({ deck, update(dt, c) { if (!box) { box = window.CB = new Chest(G.world, G.world.self, deck.group, { at: [0, 0, -4], seed: 9, tier: 2 }); ['crate', 'keg', 'ball', 'barrel', 'rock'].forEach((k, i) => c.touch.loose.set(k, new V((i - 2) * 1.5, 0, 1), { owner: deck })); } box.update(dt, c); }, acts: () => box?.acts((p, o) => o.copy(p)) ?? [], dispose() { box?.dispose(); deck.dispose(); } }, site); await run(0.6); G.walker.third = true; return L().list.length; });
      await look('room');
      ok('things can be thrown about indoors', await go('throw', async () => { const k = await fetch1('ball'), t = L().held; if (!t) return false; face(new V(3, 2, -7)); await keep('Mouse0', 0.9); let far = 0; await until(() => t.b.still, 30, () => { far = Math.max(far, Math.abs(t.b.pos.x), Math.abs(t.b.pos.z)); }); return k === 'ball' && t.b.still && far < 7.01 && t.b.pos.y < 0.5; }));
      ok('and a chest opens', await go('chest', async () => { stand(new V(0, 0, -2.3), new V(0, 0, -1)); face(new V(0, 0.4, -4)); await run(0.3); await tap('KeyE'); await crack(); await run(1); return CB.open; })); await look('room-chest');
      ok('back outside, with nothing left behind', await go('out', async () => { G.field.c.leave(); await run(1); return !L().list.some((t) => t.kind === 'keg') && G.walker.on.body !== undefined; }));
    }
    if (part === 'keep') {
      await go(p, (o) => wild(o), { type: type ?? 'desert' });
      ok('what is in the hands is put down at the ship door', await go('board, holding', async () => { L().set('rock', ahead(1.2)); await run(0.1); await tap('KeyX'); const had = !!L().held; await run(0.3); G.board(); await run(0.5); const f = !L().held && G.mode !== 'foot'; await tap('KeyE'); await until(() => G.mode === 'foot', 5); await run(0.5); return had && f && !L().held; }));
      ok('falling in a fight drops it', await go('fall', async () => { L().set('rock', ahead(1.2)); await run(0.1); await tap('KeyX'); const had = !!L().held; G.field.c.fall(); await run(4); return had && !L().held; }));
      ok('taken is written down', await go('save', async () => { G.touch.touched.take(12345); const { storeSave } = await import('/src/game/save.ts').catch(() => ({})); storeSave?.(G.save); return JSON.stringify(G.save).includes('12345') && Object.keys(localStorage).some((k) => localStorage[k].includes('12345')); }));
      const w = await go('warp', async () => { const n = G.world.renderer.info.memory.geometries; if (G.mode === 'foot') { G.board(); await run(0.3); } for (const q of G.deals.neighbours.slice(0, 2)) { G.arrive(q.star, -1); await run(0.6); } return [L().list.length, n, G.world.renderer.info.memory.geometries, G.mode]; }); ok('nothing follows through a warp', w?.[0] === 0);
    }
    if (part === 'station') {
      const s = await go(p, async () => { const s = await dock(); return s && [s.def.name, s.def.kind, G.touch.fittings?.props.length]; }); ok('there is a concourse with things on it', s?.[2] > 15);
      const near = async (label, back = 1.35) => go(label, async ([l, back]) => { const P = G.touch.fittings.props.find((q) => (typeof q.label === 'string' ? q.label : q.label()).startsWith(l)); if (!P) return null; const st = G.walker.on.station; for (let i = 0; i < 8; i++) { const a = i * 0.785, q = P.pos.clone(); q.x += Math.cos(a) * back; q.z += Math.sin(a) * back; const t = q.clone(); st.collide(t, 0.4); if (t.distanceTo(q) < 0.02 && (!P.mesh || Math.cos(a - (Math.PI / 2 - P.mesh.rotation.y)) > 0.8 || P.r === 0)) { stand(q, P.pos.clone().sub(q)); break; } } face(P.pos.clone().setY(P.pos.y + (P.r ? 1.1 : 0.4))); G.walker.third = false; await run(0.4); return says() || G.touch.act?.label; }, [label, back]);
      await go('credits', () => { G.deals.p.credits = 500; });
      await near('Buy a drink'); await look('station-vending'); ok('the machine sells drinks', await go('buy', async () => { const n = L().list.length; await tap('KeyE'); await run(0.8); return G.deals.p.credits === 497 && L().list.length > n; }));
      await near('Play'); await look('station-arcade'); await go('play', async () => { await tap('KeyE'); const c = G.deals.p.credits; for (let i = 0; i < 3; i++) { await crack(); await run(0.2); } return [c, G.deals.p.credits, last()]; });
      await near('Stroke', 0.9); await go('stroke', async () => { for (let i = 0; i < 3; i++) { await tap('KeyE'); await run(0.4); } return last(); }); await look('station-cat');
      await near('Turn the'); await go('wireless', async () => { await tap('KeyE'); return last(); }); await look('station-radio');
      await near('Drink from'); await go('tap', async () => { await tap('KeyE'); return last(); });
      await near('Sit and'); ok('there are seats', await go('sit', async () => { await tap('KeyE'); G.walker.third = true; await run(1); return !!G.touch.seat; })); await look('station-sit'); ok('and a way up', await go('up', async () => { await keep('KeyW', 0.3); return !G.touch.seat; }));
      await near('Look in the bag'); await go('bag', async () => { const c = G.deals.p.credits; await tap('KeyE'); await run(0.5); return [c, G.deals.p.credits, toasts().slice(-2)]; });
      ok('a ball can be thrown in here', await go('ball', async () => { const k = await fetch1('ball'); const t = L().held; if (!t) return k; await keep('Mouse0', 0.6); await until(() => t.b.still, 20); return !t.gone && G.walker.on.floor(t.b.pos) > -Infinity; }));
    }
    if (part === 'cabin') {
      const h = await go(p, async () => { if (G.mode === 'foot') { G.board(); await run(0.3); } await run(0.5); await tap('KeyK'); await until((g) => g.cabin.home?.ready, 60); await run(1); return [G.mode, G.cabin.inside, G.touch.fittings?.props.map((q) => q.label)]; }); ok('home has things in it to use', h?.[2]?.length > 2);
      await go('use', async () => { const out = []; for (const P of G.touch.fittings.props.slice(0, 9)) { const st = G.walker.on.station; let q = null; for (let r = 0.8; r < 2 && !q; r += 0.2) for (let i = 0; i < 12; i++) { const t = P.pos.clone(); t.x += Math.cos(i * 0.52) * r; t.z += Math.sin(i * 0.52) * r; const f = st.floor(t.x, t.y + 0.3, t.z), u = t.clone(); if (f === null || Math.abs(f - P.pos.y) > 0.3) continue; st.collide(u, 0.36); if (u.distanceTo(t) < 0.01) { q = t; break; } } if (!q) { out.push([P.label, 'cannot be reached']); continue; } stand(q, P.pos.clone().sub(q)); face(P.pos.clone().setY(P.pos.y + 0.8)); await run(0.2); if (!says().includes(P.label) || says().includes('and fly')) { out.push([P.label, 'something else is nearer', says()]); continue; } await tap('KeyE'); await run(0.3); out.push([P.label, last().slice(0, 60)]); if (G.touch.seat) await keep('KeyW', 0.2); } G.walker.third = true; await run(0.4); return out; }); await look('cabin');
    }
    if (part === 'city') {
      const c = await go(p, async () => { const { decodeAddress } = await import('/src/universe/galaxy.ts'); if (G.walker) { G.board(); await run(0.3); } let m = null; const look = () => G.locals.marks.find((q) => q.city && !q.station && q.body?.terrain); for (const n of G.save.places.map((q) => decodeAddress(q.address))) { G.arrive(n, -1); await run(0.3); m = look(); if (m) break; } if (!m) for (const n of G.deals.neighbours.slice(0, 14)) { G.arrive(n.star, -1); await run(0.3); m = look(); if (m) break; } if (!m) return 'none'; hour(m.body, new V(m.city.x, m.city.y, m.city.z), 0.5); G.travel(m.key, 'appear'); await run(3); await tap('KeyE'); await until(() => G.mode === 'foot', 12); await run(2); G.deals.p.credits = 500; return [m.name, G.mode, !!G.touch.town()]; });
      ok('in town', c[2]);
      const kinds = await go('what there is', async () => { const { things } = await import('/src/game/kerbside.ts'), Y = G.touch.town().layout, p = G.walker.pos, c = Y.toCell(...p.clone().normalize().toArray()); window.TH = {}; for (let i = -9; i <= 9; i++) for (let j = -9; j <= 9; j++) { const o = Y.block(c.face, c.cx + i, c.cy + j); if (o) for (const t of things(Y, o)) (TH[t.f.k] ??= []).push(t); } window.ST = G.field.layers[5]; return Object.fromEntries(Object.entries(TH).map(([k, l]) => [k, l.length])); });
      for (const k of ['bench', 'bin', 'kiosk', 'cart', 'hydrant', 'pool', 'bikes', 'piece', 'crates', 'swing']) {
        if (!kinds[k]) continue;
        const r = await go(k, async (k) => { const Y = G.touch.town().layout; for (const t of TH[k].slice(0, 12)) { const q = ST.place(Y, t.o, t.f.x, t.f.z); for (let i = 0; i < 8; i++) { const a = t.f.a + i * 0.785, d = Math.max(t.f.hz, Math.min(t.f.hx, 1.2)) + 0.75, s = ST.place(Y, t.o, t.f.x - Math.sin(a) * d, t.f.z + Math.cos(a) * d), u = s.clone(); G.walker.on.collide(u, 0.4); if (u.distanceTo(s) > 0.05) continue; stand(s, q.clone().sub(s)); face(q.clone().setLength(q.length() + 0.7)); G.walker.third = true; await run(0.6); if (!G.field.act?.key.startsWith('street')) continue; const l = G.field.act.label, c = G.deals.p.credits; await tap('KeyE'); await run(1); return [l, last(), G.deals.p.credits - c]; } } return null; }, k);
        if (r) await look(`city-${k}`); else ok(`${k} can be used`, false);
        await go('up', async () => { if (G.touch.seat) await keep('KeyW', 0.3); return G.mode; });
      }
      const f = await go('stealing in front of somebody', async () => { const Y = G.touch.town().layout; let tries = 0; for (const t of [...(TH.crates ?? []), ...(TH.barrels ?? [])]) { if (++tries > 60) break; const q = ST.place(Y, t.o, t.f.x, t.f.z); for (let i = 0; i < 4; i++) { const a = t.f.a + i * 1.57, d = Math.max(t.f.hz, Math.min(t.f.hx, 1.2)) + 0.75, s = ST.place(Y, t.o, t.f.x - Math.sin(a) * d, t.f.z + Math.cos(a) * d), u = s.clone(); G.walker.on.collide(u, 0.4); if (u.distanceTo(s) > 0.05) continue; stand(s, q.clone().sub(s)); face(q.clone().setLength(q.length() + 0.7)); await run(0.8); if (!G.touch.witness(9) || !G.field.act?.key.startsWith('street')) continue; const c = G.deals.p.credits; await tap('KeyE'); await run(0.6); return [tries, G.deals.p.credits - c, last(), document.querySelector('[class*=shout].on,[class*=say].on,.hud-sub')?.textContent]; } } return null; }); await look('city-caught'); ok('is noticed', f && f[1] < 0);
    }
    if (part === 'geyser' || part === 'bones' || part === 'grove') {
      const s = await go(p, ([k, t]) => site(k, { type: t, back: k === 'grove' ? 30 : 40, sun: 0.4 }), [part, type]); ok('it is there', s?.built); if (!s?.built) continue; const n = p.replace(':', '-');
      if (part === 'geyser') {
        await go('wait for it', async () => { const { spoutAt } = await import('/src/game/places/geyser.ts'); window.next = async (s) => { const q = spoutAt(S.seed, 0, G.time); await run(q.from + q.every - G.time + s); }; await next(2.4); }); await look(`${n}-day`);
        const up = await go('stand on it', async () => { await next(-0.6); stand(await at(0.4, 0, 0.4), new V(1, 0, 0)); const R = G.walker.pos.length(); let top = 0; await run(1.6, 1 / 30, () => { top = Math.max(top, G.walker.pos.length() - R); }); window.R0 = R; return F(top); }); ok('up', up > 12); await look(`${n}-up`);
        ok('and down again, on the jets', await go('land', async () => { const W = G.walker, h = G.armed.kit.hull; let t = 0; while (!W.grounded && t < 90) { G.input.fake('Space', W.vel.dot(W.pos.clone().normalize()) < -5); await run(0.1); t += 0.1; } G.input.fake('Space', false); return W.grounded && G.mode === 'foot' && h > 0; }));
        ok('something in the rim', await go('gem', async () => { await next(8); const g = P.gem.position; stand(await at(g.x + 1, 0, g.z + 0.8), S.dir); face(await at(g.x, g.y, g.z)); await run(0.4); await keep('KeyE', 1.8); return !P.gem.visible; }));
      }
      if (part === 'bones') {
        await go('side', async () => { stand(await at(6, 0, 34), S.dir); face(await at(4, 4, 0)); await run(1); }); await look(`${n}-day`);
        await go('under', async () => { stand(await at(-9, 0, 0.5), S.dir); face(await at(14, 4, 0)); await run(0.6); }); await look(`${n}-under`);
        ok('up the tail and along the back', await go('climb', async () => { stand(await at(-46, 0, 3), S.dir); for (let x = -42; x < 10; x += 4) await walk(await at(x, P.spine(x) + 1, P.side(x)), 1.4, 6); const l = P.seat.local(G.walker.pos, new V()); return l.x > 2 && l.y > 5; })); await look(`${n}-back`);
        await go('skull', async () => { stand(await at(46, 0, 7), S.dir); face(await at(34, 3.4, 0)); await run(0.6); }); await look(`${n}-skull`);
        ok('what the last visitor left', await go('inside', async () => { stand(await at(23.5, 0, 0), S.dir); await walk(await at(28.6, 0, 0), 0.7, 5); face(await at(30, 1, -0.5)); await run(0.5); await tap('KeyE'); await run(0.8); return P.box.open; })); await look(`${n}-inside`);
      }
      if (part === 'grove') {
        await page.evaluate(() => { window.wander = async () => { stand(await at(30, 0, 0), S.dir); G.walker.third = true; await walk(await at(13, 0, 0), 1.5, 12); face(await at(0, 4, 0)); await tap('Space'); await until(() => !G.walker.grounded, 1); await until(() => G.walker.grounded, 9); await run(1.2); return P.rip; }; });
        ok('it answers', (await go('walk in', () => wander())) > 5); await look(`${n}-day`);
      }
      await go('night', async () => { hour(G.near.body, S.dir, -0.35); G.walker.third = true; if (P.mouths) { stand(await at(0, 0, 30), S.dir); face(await at(0, 5, 0)); await next(2.4); } else if (window.wander && P.rip !== undefined) await wander(); else { stand(await at(47, 0, 12), S.dir); face(await at(28, 4, 0)); await run(1); } }); await look(`${n}-night`);
      if (part === 'grove') { ok('what the old one keeps', await go('harvest', async () => { await walk(await at(4.4, 0, 0), 0.5, 6); await run(0.3); await keep('KeyE', 2.1); await run(0.5); return !P.fruit.visible; })); await look(`${n}-harvest`); }
      ok('it stays taken', await go('come back', async () => { const id = S.id, a = S; P.dispose(); G.field.places.delete(id); await until(() => G.field.places.has(id), 10); const q = G.field.places.get(id); window.P = q; return q.gem ? !q.gem.visible : q.fruit ? !q.fruit.visible : q.box.open; }));
    }
  }
  done();
};

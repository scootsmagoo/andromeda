// Looks at what grows. Parts: <type>[:nth[:what]] walks out into open country on a world of that type and finds ground that is mostly `what` (wood, glade, turf, bank, high, shore...).
// night shuts and opens the flowers; cost compares a frame with and without; close:<type> puts every kind the world has in front of the camera. See the bottom for the rest.
import { play } from './lib/play.mjs';
export default async (page, shot, base, args) => {
  // The same dice every time.
  await page.addInitScript(() => { let s = 12345; Math.random = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; });
  const { go, look, ok, done } = await play(page, shot, base);
  if (process.env.SUN) await page.evaluate((s) => { window.SUN = s; }, process.env.SUN);
  if (process.env.PLAIN) await page.evaluate(async () => { const { QUALITY } = await import('/src/render/pipeline.ts'); for (const q of Object.values(QUALITY)) q.lush = 0; G.world.pipe.spec.lush = 0; });
  await page.evaluate(async () => {
    const { generateSystem } = await import('/src/universe/system.ts'), { starsNear } = await import('/src/universe/galaxy.ts'), { verdureOf, blank } = await import('/src/universe/verdure.ts'), { KIND } = await import('/src/universe/plants.ts'); window.KIND = KIND;
    /** Out of the ship on the nth world of a type, somewhere that is as much `what` as can be found. */
    window.country = async (type, nth = 0, what = 'turf', o = {}) => {
      const w = G.world; let n = nth, got = null; for (const s of starsNear([53619, -344, 38631], 60)) { const sys = generateSystem(s), i = sys.planets.findIndex((d) => d.type === type && !(n-- > 0)); if (i >= 0) { got = [s, i]; break; } } if (!got) return 'none';
      const [s, i] = got; if (G.walker) { G.board?.(); await run(0.2); } if (w.sys.star.seed !== s.seed) G.arrive(s, i); await run(0.5); const b = w.planets[i], T = b.terrain, R = b.def.radius, smp = {}, V2 = verdureOf(T), l = blank(); window.B = b; window.VD = V2; if (!T) return 'no ground';
      window.lay = (d) => { const e = 3 / R, h = T.height(d.x, d.y, d.z), q = d.clone().add(new V(e, 0, 0)).normalize(), z = d.clone().add(new V(0, 0, e)).normalize(), g = Math.hypot((T.height(q.x, q.y, q.z) - h) / 3, (T.height(z.x, z.y, z.z) - h) / 3), sl = 1 / Math.sqrt(1 + g * g); T.surface(d.x, d.y, d.z, h, sl, smp); return { ...V2.at(d.x, d.y, d.z, h, sl, smp, l), h, slope: sl }; };
      let best = null, bs = -9, seed = 7 + (o.seed ?? 0); const r = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
      for (let k = 0; k < 5000; k++) { const y = r() * 1.3 - 0.65, a = r() * 6.283, q = Math.sqrt(1 - y * y), d = new V(Math.cos(a) * q, y, Math.sin(a) * q), L = lay(d); if (b.def.ocean && L.h < 2) continue; const sc = L[what] * 2 + L.slope * 3 - (L.h > 1200 && what !== 'high' ? 1 : 0) - (T.cityAt(d.x, d.y, d.z, 2.5) ? 9 : 0) + 0.2 * r(); if (sc > bs) { bs = sc; best = d; } }
      const f = G.flight, h = b.heightAt(best), far = best.clone().multiplyScalar(R).add(new V(0, 0, 1).cross(best).normalize().multiplyScalar(70)).normalize(); hour(b, best, o.sun ?? 0.6);
      G.put({ key: `f${i}:flora`, name: 'Open country', kind: '', pos: far.clone().multiplyScalar(R).applyQuaternion(b.quat).add(b.pos), radius: 0, body: b, city: { index: -1, wild: true, seed: 1, name: 'x', faction: -1, radius: 120, dome: false, x: far.x, y: far.y, z: far.z, h: b.heightAt(far) } }, true);
      await until(() => f.mode === 'landed', 90); if (G.talk.isOpen) await tap('Escape'); await tap('KeyE'); await until(() => G.mode === 'foot', 12);
      if (!G.walker) return ['not on foot', G.mode, f.mode]; const p = best.clone().multiplyScalar(R + h); stand(p, level(new V(0.3, 0.8, 0.5), p)); hour(b, best, o.sun ?? +(window.SUN ?? 0.6)); await run(2); const L = lay(best); window.HERE = p;
      return { at: s.pos.map((v) => Math.round(v)), world: b.def.name, kinds: V2.hand.kinds.filter((k) => k.slot !== 'floor').map((k) => k.id).join(' '), ...Object.fromEntries(Object.entries(L).map(([k, v]) => [k, F(v)])) };
    };
    window.LAY = () => [...G.field.all()].flatMap((l) => l.on ?? []).find((l) => l.blow && l.notes);
    window.took = async (n = 5) => { const gl = G.world.renderer.getContext(), px = new Uint8Array(4), a = []; for (let i = 0; i < n; i++) { const t = performance.now(); G.step(1e-5); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); a.push(performance.now() - t); } const i = G.world.renderer.info.render; return { ms: F(a.sort((x, y) => x - y)[n >> 1], 0), calls: i.calls, Mtris: F(i.triangles / 1e6) }; };
    /** Thousands of triangles by kind. */
    window.tris = () => { const out = {}; for (const g of B.group.children) if (g.userData.scatter && g.visible) for (const m of g.children) { if (!m.visible) continue; const k = m.userData.kit; for (const [n, q] of [...B.growth.geo]) if (q === k) out[n] = (out[n] ?? 0) + (m.count * (m.geometry.index?.count ?? m.geometry.attributes.position.count)) / 3e3; } return Object.entries(out).sort((a, b) => b[1] - a[1]).slice(0, 14).map(([k, v]) => `${k} ${Math.round(v)}`).join(', '); };
    window.stats = () => { const out = {}; for (const g of B.group.children) if (g.userData.scatter && g.visible) for (const m of g.children) { const k = m.userData.kit; for (const [n, q] of [...B.growth.geo]) if (q === k) { const e = (out[n] ??= [0, 0]); e[0] += m.count; e[1]++; } } return Object.entries(out).map(([k, v]) => `${k} ${v[0]}/${v[1]}`).join(', '); };
  });
  if (!process.env.HUD) await page.addStyleTag({ content: '.hud, .hud-root, #hud, [class^="hud"] { visibility: hidden !important; }' });
  const list = args?.length ? args : ['terran::wood'];
  /** Parts that are not places: what is played. */
  const PLAY = {
    // Nothing in the water, in brooks, or where a stead, a road or a house has cleared the ground.
    async clear() {
      const r = await go('by a stead', async () => { let s = null; for (const [t, n] of [['ocean', 0], ['terran', 1], ['ocean', 1], ['terran', 2], ['terran', 0]]) { await country(t, n, 'turf'); await run(2); s = G.outdoors.steads().filter((q) => B.heightAt(q.dir) > 3 && /village|outland|harbour/.test(q.kind))[0]; if (s) break; } if (!s) return 'none near'; const R = B.def.radius, e = new V(0, 1, 0).cross(s.dir).normalize(), d = s.dir.clone().multiplyScalar(R).addScaledVector(e, (s.radius ?? 40) + 22).normalize(); stand(d.clone().multiplyScalar(R + B.heightAt(d)), e.negate()); await run(4); await see(); await run(3); await see();
        let live = 0, inPlot = 0, wet = 0, brook = 0; const p = new V(), worst = {}; for (const g of B.group.children) if (g.userData.scatter) for (const m of g.children) { const a = m.instanceMatrix.array, id = m.userData.kit.kind?.id ?? 'own'; for (let o = 0; o < a.length; o += 16) { if (!a[o] && !a[o + 1] && !a[o + 2]) continue; live++; p.set(a[o + 12], a[o + 13], a[o + 14]).add(g.position); for (const q of B.cleared) if (q.pos.distanceToSquared(p) < q.r * q.r * 0.98) { inPlot++; worst[id] = (worst[id] ?? 0) + 1; break; } if (B.def.ocean && p.length() < R - 0.3) wet++; if (live % 7 === 0 && id !== 'pebble' && id !== 'own') { const u = p.clone().normalize(); if (lay(u).brook > 0.7) brook++; } } }
        return { name: s.name, kind: s.kind, plots: B.cleared.length, live, inPlot, wet, brook, worst }; }); ok('nothing where it should not be', r?.live > 1000 && r.plots > 0 && !r.inPlot && !r.wet); await look('stead');
    },
    // Flowers shut and open: the same meadow by day and by night.
    async night() { for (const [n, sun] of [['day', 0.6], ['dusk', 0.03], ['dark', -0.5]]) { await go(n, async (s) => { if (!window.B) await country('terran', 0, 'turf'); const s0 = [...HERE.toArray()]; hour(B, HERE, s); stand(HERE, level(new V(0.3, 0.8, 0.5), HERE)); G.walker.pitch = -0.2; await run(3); return { day: F(B.growth.day.value), lay: LAY()?.blow.air?.what, s0: s0.length }; }, sun); await look(`meadow-${n}`); } },
    // The odd ones, each run past once, on the first world that has the pod and the bell.
    async odd() {
      for (const t of ['exotic', 'terran', 'toxic', 'desert']) { const r = await go(t, async (t) => { const r = await country(t, 0, t === 'desert' ? 'damp' : 'turf'); await see(); await run(1); window.LAYER = LAY();
        window.spots ??= (want) => { const o = []; for (const g of B.group.children) if (g.userData.scatter) for (const m of g.children) { const k = m.userData.kit?.kind; if (k && want(k)) for (let i = 0; i < m.count; i++) { const a = m.instanceMatrix.array, e = i * 16; if (m.instanceColor.array[i * 3] > 0) o.push({ k, m, i, p: new V(a[e + 12], a[e + 13], a[e + 14]).add(g.position) }); } } const at = G.walker.pos; return o.sort((x, y) => x.p.distanceTo(at) - y.p.distanceTo(at)); };
        const o = { world: r.world, balls: LAYER.blow.balls.length, grass: F(B.growth.day.value) }; for (const id of ['popper', 'bellstalk', 'shyleaf', 'footlight', 'watcher', 'loftplum']) { const s = spots((k) => k.id === id)[0]; if (!s) continue; const d = level(new V(0.3, 0.2, 0.9), s.p).normalize(); stand(s.p.clone().addScaledVector(d, -7), d); G.walker.third = G.save.third = true; await run(0.5); G.input.fake('ShiftLeft', true); await keep('KeyW', 0.9); G.input.fake('ShiftLeft', false); o[id] = { d: F(G.walker.pos.distanceTo(s.p)), seeds: LAYER.blow.seeds.length, rung: LAYER.rung.size, off: s.m.instanceColor.array[s.i * 3] < 0 }; window.SEEN = s; } return o; }, t); await look(`odd-${t}`); }
    },
    // One of every kind the world has, in rows, with nothing else in the way.
    async close() {
      for (const t of ['terran', 'toxic', 'desert', 'ice', 'exotic']) { await go(t, async (t) => { await country(t, 0, 'turf', { sun: 0.75 }); await see(); const u = HERE.clone().normalize(), e = level(new V(0.3, 0.8, 0.5), HERE).normalize(), n = u.clone().cross(e), K = VD.hand.kinds.filter((k) => k.slot !== 'tree' && k.slot !== 'giant'), q = new G.world.camera.quaternion.constructor().setFromUnitVectors(new V(0, 1, 0), u), Mx = G.world.camera.matrix.constructor;
        for (const g of B.group.children) if (g.userData.scatter) g.visible = false; const M0 = Object.values(B.growth.hand.kinds); void M0; const any = B.group.children.find((g) => g.userData.scatter && g.children.length).children[0], IM = any.constructor, IA = any.instanceMatrix.constructor; let i = 0;
        for (const k of K) { const kit = B.growth.geo.get(k.id) ?? B.growth.grow(k.id); if (!kit) continue; const big = k.slot === 'shrub' || k.slot === 'odd', c = i % 9, r = Math.floor(i / 9); i++; void big; const p = HERE.clone().addScaledVector(e, 4.5 + r * 2).addScaledVector(n, (c - 4) * 1.5), m = new IM(kit.near, kit.mat, 1); p.setLength(B.def.radius + B.heightAt(p.clone().normalize())); m.instanceColor = new IA(new Float32Array([1, 1, 1]), 3); m.setMatrixAt(0, new Mx().compose(new V(), q, new V(1, 1, 1))); m.position.copy(p); m.frustumCulled = false; B.group.add(m); }
        stand(HERE, e); G.walker.third = G.save.third = false; G.walker.pitch = -0.25; B.scatter = () => {}; await run(0.3); return K.map((k) => k.id).join(' '); }, t); await look(`close-${t}`); }
    },
    // Picks, presses, eats, floats, sets off a pod, rings a bell, treads on a shy leaf: with the keys, one after another.
    async pick() {
      await go('there', async () => { const r = await country('terran', +(window.NTH ?? 0), 'glade'); await see(); await run(1); return r; }); await go('helpers', () => {
        window.spots = (want) => { const o = []; for (const g of B.group.children) if (g.userData.scatter) for (const m of g.children) { const k = m.userData.kit?.kind; if (k && want(k)) for (let i = 0; i < m.count; i++) { const a = m.instanceMatrix.array, e = i * 16; if (m.instanceColor.array[i * 3] > 0) o.push({ k, m, i, p: new V(a[e + 12], a[e + 13], a[e + 14]).add(g.position) }); } } const at = G.walker.pos; return o.sort((x, y) => x.p.distanceTo(at) - y.p.distanceTo(at)); };
        window.upto = async (s, off = 1.2) => { const u = s.p.clone().normalize(), d = level(new V(0.3, 0.2, 0.9), s.p).normalize(); stand(s.p.clone().addScaledVector(d, -off), d); face(s.p); await run(0.8); return prompts(); };
        window.LAYER = LAY(); return LAYER?.near.length;
      });
      const got = await go('pick', async () => { const o = []; for (const id of [...new Set(spots((k) => k.pick).map((s) => s.k.id))].slice(0, 5)) { const s = spots((k) => k.id === id)[0], n = G.pack.count(s.k.pick.item), said = await upto(s, s.k.slot === 'tree' ? 1.6 : 1.2); await keep('KeyE', 0.8); o.push([id, said, G.pack.count(s.k.pick.item) - n, s.m.instanceColor.array[s.i * 3] < 0]); } return o; });
      ok('each goes in the pack and shows as picked', got?.length > 2 && got.every((q) => q[2] > 0 && q[3]));
      const press = await go('press', async () => { const o = []; for (const id of [...new Set(spots((k) => k.press && !k.pick).map((s) => s.k.id))].slice(0, 3)) { const s = spots((k) => k.id === id)[0]; const said = await upto(s, 0.9); await keep('KeyE', 0.8); o.push([id, said, G.save.life.pressed?.[id], toasts().at(-1)]); } return o; }); ok('pressed in the book', press?.length && press.every((q) => q[2])); await look('pick');
      const eaten = await go('eat', async () => { G.pack.add('loftplum', 1); G.desk.open('pack'); await run(0.1); const b = [...document.querySelectorAll('.pack-item')].find((e) => /Lofting/.test(e.textContent))?.querySelector('button'); if (!b) return 'no button'; b.click(); return { left: G.pack.count('loftplum'), loft: G.walker.loft, pages: document.querySelectorAll('.pressed article').length }; }); ok('eaten from the pack page, and the book is there', eaten?.loft > 50 && eaten.pages > 0); await shot('book');
      const up = await go('float', async () => { G.desk.close(); await run(0.2); const h = () => G.walker.pos.length() - B.def.radius - B.heightAt(G.walker.pos.clone().normalize()); await keep('Space', 6); const top = h(); await run(4); const then = h(); await run(70); return { top: F(top), then: F(then), end: F(h()), on: G.walker.grounded, hull: G.armed.kit.hull }; }); ok('up with Space, slowly down without, and down in the end', up?.top > 10 && up.then < up.top && up.on);
      await go('goes off', async () => { const o = {}; for (const id of ['popper', 'bellstalk', 'shyleaf', 'footlight', 'watcher']) { const s = spots((k) => k.id === id)[0]; if (!s) continue; await upto(s, 9); G.input.fake('ShiftLeft', true); await keep('KeyW', 1.3); G.input.fake('ShiftLeft', false); o[id] = { seeds: LAYER.blow.seeds.length, rung: LAYER.rung.size, off: s.m.instanceColor.array[s.i * 3] < 0 }; } return o; });
      await go('cost', async () => { let ms = 0, n = 0, most = 0; const up = LAYER.update.bind(LAYER); LAYER.update = (dt, c) => { const t = performance.now(); up(dt, c); const d = performance.now() - t; ms += d; n++; most = Math.max(most, d); }; await keep('KeyW', 6); LAYER.update = up; return { ms: F(ms / n, 3), most: F(most, 2) }; });
    },
  };
  for (const a of list) {
    if (PLAY[a]) { await PLAY[a](); continue; }
    const [part, nth, what, seed] = a.split(':');
    if (['terran', 'ocean', 'exotic', 'desert', 'ice', 'toxic', 'barren'].includes(part)) {
      const r = await go(a, ([t, n, w, s]) => country(t, +(n || 0), w || 'turf', { seed: +(s || 0) }), [part, nth, what, seed]); ok('on foot', r?.world); const name = `${part}${nth || 0}-${what || 'turf'}`;
      await look(name); await go('grown', () => ({ alt: F(G.walker.pos.length() - B.def.radius), kit: !!B.growth, groups: B.group.children.filter((g) => g.userData.scatter).length, n: stats(), tris: tris() })); await go('a frame', () => took());
      await go('turn', async () => { const d = G.walker.fwd.clone().applyAxisAngle(HERE.clone().normalize(), 2); stand(HERE, d); G.walker.pitch = -0.28; G.walker.third = G.save.third = false; await run(0.3); }); await look(`${name}-b`);
    }
  }
  done();
};

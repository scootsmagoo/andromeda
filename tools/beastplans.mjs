// Body plans of their own (src/render/life-plans). `tools/shot.sh` or `node tools/shot.mjs tools/beastplans.mjs <part> [...]`
//   see <id[:seed]> ...   one group of each, stood in front of you: from some way off, from close by, moving, and at night
//   world [nth] [type]    what the nth living world was dealt, and a look at every kind where it lives
//   shoot [id ...]        shoots one until it lies down      ram [id ...]   drives into one      scan [id ...]   F on one
//   ride [id ...]         makes one the player's, gets on, goes for a run, and has its picture taken
//   cost [nth]            what all of them together cost a frame
import { play } from './lib/play.mjs';
export default async (page, shot, base, args) => {
  const { go, look, ok, done } = await play(page, shot, base), [part = 'see', ...more] = args ?? [];
  await page.evaluate(async () => {
    const P = await import('/src/render/life-plans/index.ts'), { generateSystem } = await import('/src/universe/system.ts'), { starsNear, decodeAddress } = await import('/src/universe/galaxy.ts'), { tangents } = await import('/src/render/life-mesh.ts'), { Rng } = await import('/src/core/rng.ts'); window.PL = P; window.RNG = Rng;
    window.outside = async (nth = 0, type = null, sun = 0.5, wet = false) => {
      const g = G, w = g.world, from = decodeAddress('6PS-7P3-BKO-0') ?? w.sys.star;
      for (const s of [from, ...starsNear(from.pos, 60)]) { const sys = generateSystem(s); for (const [i, d] of sys.planets.entries()) {
        if (!d.atmosphere || !(type ? d.type === type : ['terran', 'ocean', 'exotic'].includes(d.type)) || nth-- > 0) continue;
        if (w.sys.star.seed !== s.seed) g.arrive(s, i); await run(0.5);
        const b = w.planets[i], R = b.def.radius, f = g.flight; let dir = null, best = 9;
        for (let k = 0; k < 900; k++) { const z = 0.8 - k * 0.0017, a = k * 2.4, r = Math.sqrt(1 - z * z), q = new V(Math.cos(a) * r, z, Math.sin(a) * r), h = b.heightAt(q); if (b.def.ocean && (h < 4 || h > 60) || h > 1500 || b.terrain.urban(q.x, q.y, q.z) > 0) continue; const e = new V(0, 1, 0).cross(q).normalize(), n = q.clone().cross(e); let c = 0; for (const [x, y] of [[60, 0], [-60, 0], [0, 60], [0, -60], [20, 20]]) c += Math.abs(b.heightAt(q.clone().multiplyScalar(R).addScaledVector(e, x).addScaledVector(n, y).normalize()) - h) / 60; if (wet) { const at = (x, y) => b.heightAt(q.clone().multiplyScalar(R).addScaledVector(e, x).addScaledVector(n, y).normalize()), lo = Math.min(at(140, 0), at(-140, 0), at(0, 140), at(0, -140)); if (lo > -1) continue; } if (c < best) { best = c; dir = q; } if (best < 0.14) break; }
        hour(b, dir, sun);
        g.put({ key: 'x', name: 'x', kind: 'x', pos: dir.clone().multiplyScalar(R).applyQuaternion(b.quat).add(b.pos), radius: 0, body: b, city: { index: -1, wild: true, seed: 1, name: 'x', faction: -1, radius: 120, dome: false, x: dir.x, y: dir.y, z: dir.z, h: b.heightAt(dir) } }, true);
        await until(() => f.mode === 'landed', 90); if (g.talk.isOpen) await tap('Escape'); await tap('KeyE'); await until(() => g.mode === 'foot', 12); await run(1);
        // Away from the ship.
        const W = g.walker; stand(W.pos.clone().addScaledVector(W.fwd, 70), W.fwd); await run(0.5); g.armed.kit.safe = true;
        return { world: d.name, type: d.type, mode: g.mode, kinds: g.near.life.everyone.map((q) => `${q.plan}${q.kin ? ':' + q.kin.id : ''} ${q.name}`) };
      } }
      return 'nowhere';
    };
    /** A group of a plan, `m` metres ahead. */
    window.bring = async (id, seed = 1, m = 14, side = 0, n = 0) => {
      const life = G.near.life, W = G.walker, sp = PL.summon(life, id, seed), u = W.pos.clone().normalize(), p = W.pos.clone().addScaledVector(W.fwd, m).addScaledVector(W.fwd.clone().cross(u), side), dir = p.clone().normalize(), [e] = tangents(dir); void e;
      const lush = life.lush, size = sp.size; sp.roam = () => {}; Object.defineProperty(sp, 'size', { value: 0.01, configurable: true }); const had = { ...sp.spec }; Object.assign(sp.spec, { often: 1, habitat: 'any', group: n ? [n, n] : sp.spec.group }); Object.defineProperty(life, 'lush', { value: false, configurable: true });
      const site = life.site; life.site = () => ({ h: 50, slope: 0, green: 1, urban: 0, lava: 0 }); sp.spawn({ key: `t${id}${seed}`, dir, seed: 1 }, new RNG(seed * 7 + 3)); life.site = site; Object.defineProperty(sp, 'size', { value: size, configurable: true }); Object.defineProperty(life, 'lush', { value: lush, configurable: true }); Object.assign(sp.spec, { habitat: had.habitat });
      window.SP = sp; window.H1 = sp.herds[0]; if (!H1) return 'nobody came'; H1.until = 30; window.W1 = H1.list[0]; await until(() => sp.close && W1.seen, 60); let t = 0; while (!sp.close && t++ < 800) { await run(0.03); await new Promise((r) => setTimeout(r, 1)); }
      return { name: sp.name, note: sp.note, n: H1.list.length, size: F(sp.spec.size), kind: sp.spec.nature?.kind, tris: sp.close && sp.close.mesh.geometry.index.count / 3, far: sp.wide && sp.wide.mesh.geometry.index.count / 3, mass: F(W1.mass, 0), hp: F(W1.hp, 0) };
    };
    /** Looks at one from `m` metres, `a` round it, at the height of its middle. */
    window.from = async (m, a = 0.6, hi = 0, w = W1) => {
      const u = w.p.clone().normalize(), b = G.near.body, sun = b.sunDir.clone().applyQuaternion(b.quat.clone().invert()), s = level(sun, w.p), x = s.dot(H1.e), z = s.dot(H1.n), q = Math.atan2(x, z) + 0.5, f = H1.e.clone().multiplyScalar(Math.sin(q)).addScaledVector(H1.n, Math.cos(q)); w.head = q - a; const mid = () => w.p.clone().addScaledVector(u, hi || (SP.height(w) ?? w.s) * 0.5);
      G.save.third = G.walker.third = false; if (G.armed.drawn) G.armed.draw(false, G.walker); stand(w.p.clone().addScaledVector(f, m), f.clone().negate()); face(mid()); G.walker.vel.set(0, 0, 0); await run(0.5, 1 / 30, () => { w.head = q - a; }); stand(w.p.clone().addScaledVector(f, m), f.clone().negate()); face(mid()); await run(0.034); face(mid()); };
    window.gone = () => { const l = G.near.life; if (!window.SP) return; SP.herds.length = 0; l.species.splice(l.species.indexOf(SP), 1); for (const k of ['close', 'wide']) if (SP[k]) SP[k].mesh.count = 0, SP[k].mesh.visible = false; };
  });
  await page.addStyleTag({ content: '.hud, [class^="hud"] { visibility: hidden !important; }' });
  if (part === 'see') {
    await go('outside', ([t]) => outside(0, t), [process.env.TYPE || null]);
    for (const q of more) {
      const [id, seed = '1'] = q.split(':'), r = await go(q, ([i, s]) => bring(i, +s, 16), [id, seed]); ok(`${id} is there`, !!r?.tris); const big = r?.size > 4;
      await go('far', async (b) => { await run(1.5); await from(b ? 26 : 12, 0.9, b ? 5 : 1); }, big); await look(`plan-${id}-far`);
      await go('near', async (b) => { await run(1); await from(b ? 12 : 3.4 + W1.s * 1.4, 0.45); return { y: SP.height(W1), s: W1.s }; }, big); await look(`plan-${id}-near`);
      if (!process.env.QUICK) { await go('walk', async (b) => { const u = W1.p.clone(); H1.calm = 0; W1.rein = { dx: 0.3, dz: 1, want: SP.pace * 1.4, down: 0, crouch: 0, look: 0, up: 0 }; await run(2.2); await from(b ? 22 : 4 + W1.s * 2, 1.5); return { went: F(W1.p.distanceTo(u)), v: F(W1.v) }; }, big); await look(`plan-${id}-walk`); await go('rest', () => { W1.rein = null; }); }
      if (process.env.NIGHT) { await go('night', async () => { const t = G.time; window.T0 = t; hour(G.near.body, W1.p, -0.25); await run(1.5); await from(4 + W1.s * 1.8, 0.5); }); await look(`plan-${id}-night`); await go('day', () => hour(G.near.body, W1.p, 0.5)); }
      await go('gone', () => gone());
    }
  }
  if (part === 'world') {
    const nth = +(more[0] ?? 0), r = await go('outside', ([n, t]) => outside(n, t), [nth, more[1] || null]), t = more[1] ? `${more[1]}-` : ''; void r;
    const kinds = await go('who lives here', async () => { const l = G.near.life, out = []; for (const s of l.everyone) if (s.kin) out.push({ id: s.kin.id, name: s.name, note: s.note, size: F(s.spec.size), often: s.spec.often, group: s.spec.group, habitat: s.spec.habitat }); return out; }); ok('several kinds', kinds.length >= 6);
    const found = new Set(); for (let k = 0; k < 9; k++) {
      const got = await go(`walk ${k}`, async (k) => { const l = G.near.life, W = G.walker, u = W.pos.clone().normalize(); if (k) stand(W.pos.clone().addScaledVector(W.fwd.clone().applyAxisAngle(u, k * 2.4), 420), W.fwd); await run(4); const c = {}; for (const s of l.everyone) if (s.herds) { const n = s.herds.reduce((a, h) => a + h.list.filter((w) => w.seen && w.d < 300).length, 0); if (n) c[s.kin?.id ?? s.name] = n; } return { within300: c, groups: l.everyone.filter((s) => s.kin).reduce((a, s) => a + s.herds.filter((h) => h.d < 300).length, 0) }; }, k);
      for (const id of Object.keys(got?.within300 ?? {})) { const mine = kinds.find((q) => q.id === id); if (!mine || found.has(id)) continue; found.add(id); await go(`to the ${id}`, async (id) => { const s = window.SP = G.near.life.everyone.find((q) => q.kin?.id === id); let b = null; for (const h of s.herds) for (const w of h.list) if (w.seen && (!b || w.d < b.w.d)) b = { h, w }; if (!b) return 'gone'; window.H1 = b.h; window.W1 = b.w; const f = b.w.p.clone().sub(G.walker.pos).normalize(); stand(b.w.p.clone().addScaledVector(f, -12 - b.w.s * 3), f); await until(() => s.close, 30); const big = W1.s > 4; await from(big ? 24 : 7 + W1.s * 3, 0.8, big ? 4 : 1); return { s: F(W1.s), mood: H1.mood, slope: F(Math.hypot(W1.ge, W1.gn)) }; }, id); await look(`world-${t}${nth}-${id}`); }
    } ok(`most of them met (${found.size} of ${kinds.length})`, found.size >= Math.min(4, kinds.length));
  }
  const ids = more.length ? more : await page.evaluate(() => [...PL.PLANS.keys()]);
  if (part === 'shoot') {
    await go('outside', () => outside()); for (const id of ids) {
      await go(id, async (id) => bring(id, 2, 13), id); const r = await go(`${id} shot`, async () => { G.armed.kit.safe = false; await arm(ARMS[0].id); G.armed.kit.safe = false; const w = W1, hp = w.hp, e = new V(), n = SP.herds[0].list.length; w.rein = { dx: 0, dz: 1, want: 0, down: 0, crouch: 0, look: 0, up: 0 }; let t = 0, hits = 0, hp1 = hp; while (!w.fall && t < 50) { const d = w.p.distanceTo(G.walker.pos); if (d > 20 || d < 5) { const f = w.p.clone().sub(G.walker.pos).normalize(); stand(w.p.clone().addScaledVector(f, -11), f); } const b = SP.hitsAt[t % 3 < 1.5 ? 0 : Math.min(1, SP.hitsAt.length - 1)]; await shoot(() => SP.spot(H1, w, b[0], b[1], e), 0.5); if (w.hp < hp1) { hits++; hp1 = w.hp; } t += 0.5; } const fell = !!w.fall; await run(2.5); const same = H1.fallen.includes(w); return { hp: F(hp, 0), hits, secs: t, fell, lies: same, others: H1.mood, left: `${H1.list.length}/${n}` }; }); ok(`${id} can be hit and falls`, r?.fell && r.hits > 0);
      if (!process.env.QUICK) { await go('see', async () => { G.armed.draw(false, G.walker); const f = W1.p.clone().sub(G.walker.pos).normalize(); stand(W1.p.clone().addScaledVector(f, -3 - W1.s * 1.6), f); face(W1.p); await run(0.1); }); await look(`shot-${id}`); } await go('gone', () => gone());
    }
  }
  if (part === 'scan') { await go('outside', () => outside()); for (const id of ids) { await go(id, async (id) => bring(id, 2, 12), id); const r = await go(`${id} scanned`, async () => { G.armed.draw?.(false, G.walker); const n0 = toasts().length; face(W1.p.clone().addScaledVector(W1.p.clone().normalize(), W1.s * 0.4)); await tap('KeyF'); await run(1.5); return { says: toasts().slice(-2), n0, name: SP.name }; }); ok(`${id} is read`, r?.says.join(' ').includes(r.name)); await go('gone', () => gone()); } }
  if (part === 'ram') {
    await go('outside', () => outside()); await go('rover', async () => { await tap('KeyL'); const R = window.RV = G.field.layers.find((l) => l.id === 'rover'); await until(() => R.mode === 'out', 20); await run(4); const on = G.getOn(R); await run(0.5); return [R.mode, on, !!R.sim]; });
    for (const id of ids) { const r = await go(id, async (id) => { const S = RV.sim; G.walker.pos.copy(S.pos); await bring(id, 2, 26); const w = W1, h0 = w.hp; w.rein = { dx: 0, dz: 1, want: 0, down: 0, crouch: 0, look: 0, up: 0 }; const f = w.p.clone().sub(S.pos); f.addScaledVector(w.p.clone().normalize(), -f.dot(w.p.clone().normalize())).normalize(); let t = 0, v0 = 0, after = 0; while (t < 6) { if (w.hp < h0 || w.fall || S.pos.distanceTo(w.p) < 1) break; if (S.pos.distanceTo(w.p) > 4) S.vel.copy(f).multiplyScalar(13); v0 = S.vel.length(); await run(0.05); t += 0.05; } await run(0.6); after = S.vel.length(); return { t: F(t), mass: F(w.mass, 0), v0: F(v0), after: F(after), hp: `${F(w.hp, 0)}/${F(h0, 0)}`, down: !!w.fall, bad: !Number.isFinite(S.pos.x) }; }, id); ok(`${id} and the rover`, r && !r.bad); await go('gone', () => gone()); }
  }
  if (part === 'ride') {
    await go('outside', () => outside()); await page.evaluate(async () => { window.B = await import('/src/universe/beasts.ts'); window.ranch = () => G.field.layers.find((l) => l.whistle) ?? null; window.WILD = await import('/src/game/wild.ts'); });
    for (const id of more.length ? more : ['strider', 'skate', 'reefwalker', 'gardener']) {
      const t = await go(`${id}: can be tamed`, async (id) => { await bring(id, 3, 10, 0, 2); let got = null; WILD.around(G.near.life, W1.p, 40, 0, (w) => { if (w.name === SP.name) got = w; }); const o = got && { name: got.name, size: F(got.size), long: F(got.long), wide: F(got.wide) }; if (o) { window.BUILD = JSON.parse(JSON.stringify(got.build)); window.SIZE = got.size; } gone(); return o; }, id); ok(`${id} can be`, !!t); if (!t) continue;
      const r = await go(`${id}: on`, async () => { const R = ranch(), W = G.walker, S = R.stable, at = W.pos.clone().addScaledVector(W.fwd, 8), b = { id: S.next++, name: 'Parsnip', species: 'thing', note: '', build: BUILD, size: SIZE, ph: 0.3, shade: 0.5, seed: 9, temper: 'brave', tastes: B.tastesOf(9), trust: 0.9, hp: 1, full: 0.7, sleek: 1, from: { world: 'x', type: R.body.def.type, tempK: R.body.def.tempK, star: '' }, at: { in: 'ship' }, follow: false, tack: { straps: true, saddle: true, bags: true, lamp: true, blanket: 2 }, far: 0, since: 0, dig: 1e9 }; S.list.push(b); R.place(b, at); const p = window.P1 = R.make(b); p.put(at, W.fwd.clone()); await until(() => p.steed.ready, 30); G.save.third = W.third = true; G.outdoors.ride(p); await run(1); return { on: G.mount === p, back: F(p.steed.back), paces: [p.paces.walk, p.paces.trot, p.paces.gallop].map((v) => F(v)) }; }); ok(`${id}: somebody is on it`, r?.on);
      await go('run', async () => { G.input.fake('KeyW', true); await run(4); G.input.fake('ShiftLeft', true); const a = P1.pos.clone(); let fast = 0; await run(5, 1 / 30, () => { fast = Math.max(fast, P1.speed); }); return { went: F(a.distanceTo(P1.pos)), fast: F(fast), falls: P1.steed.falls }; }); await look(`ride-${id}`);
      await go('aside', async () => { const p = P1, P = p.constructor.prototype, u = p.pos.clone().normalize(), s = p.face.clone().cross(u), q = G.near.body.quat, o = G.near.body.pos, h = p.steed.back; if (!P.lens) { P.lens = true; const cam = P.camera; P.camera = function (pos, quat, on, dt) { cam.call(this, pos, quat, on, dt); if (window.EYE) { const e = EYE(); pos.copy(e.eye); quat.copy(e.quat); } }; } const eye = p.pos.clone().addScaledVector(s, 3 + p.size * 1.7).addScaledVector(p.face, 2 + p.size * 0.7).addScaledVector(u, h * 0.5 + 0.8), to = p.pos.clone().addScaledVector(u, h * 0.7 + 0.5).sub(eye).normalize(); window.EYE = () => { const x = to.clone().cross(u).normalize(), y = x.clone().cross(to), M = new G.world.camera.matrix.constructor().makeBasis(x, y, to.clone().negate()); return { eye: eye.clone().applyQuaternion(q).add(o), quat: G.camQuat.clone().setFromRotationMatrix(M).premultiply(q) }; }; await run(0.034); }); await look(`ride-${id}-side`);
      const d = await go('off', async () => { window.EYE = null; G.input.fake('KeyW', false); G.input.fake('ShiftLeft', false); await run(3); await tap('KeyE'); await run(1); const on = !!G.mount, R = ranch(); if (G.mount) G.dismount(); const { beastPortrait } = await import('/src/render/beastphoto.ts'); let pic = 'none'; try { const c = await beastPortrait(G.world, P1.rec); pic = `${c.width}x${c.height}`; window.PIC = c.toDataURL('image/png'); } catch (e) { pic = String(e); } R.stable.list.splice(R.stable.list.indexOf(P1.rec), 1); R.forget(P1); return { on, mode: G.mode, pic }; }); ok(`${id}: off again, and photographed`, d && !d.on && d.pic === '480x270');
      const { writeFileSync } = await import('node:fs'); const png = await page.evaluate(() => window.PIC); if (png) writeFileSync(`${process.env.SHOTS ?? '/tmp/shots'}/portrait-${id}.png`, Buffer.from(png.split(',')[1], 'base64'));
    }
  }
  if (part === 'cost') {
    await go('outside', ([n, t]) => outside(n, t), [+(more[0] ?? 0), more[1] || null]);
    const r = await go('cost', async () => { const ids = [...PL.PLANS.keys()].slice(0, 9); const O = PL.Odd.prototype, names = ['update', 'show', 'steer'], ms = {}; void names; let all = 0, n = 0, most = 0; const up = O.update; for (const [i, id] of ids.entries()) await bring(id, i + 1, 12 + (i % 3) * 9, (i - 4) * 7); let cur = 0; O.update = function (...a) { const t = performance.now(); up.apply(this, a); const d = performance.now() - t; cur += d; ms[this.kin.id] = (ms[this.kin.id] ?? 0) + d; }; await run(2); const tick = async () => { cur = 0; G.step(1 / 60); all += cur; most = Math.max(most, cur); n++; }; for (const k in ms) ms[k] = 0; for (let i = 0; i < 400; i++) { await tick(); if (i % 40 === 0) await new Promise((q) => setTimeout(q, 1)); } O.update = up; const drawn = G.near.life.everyone.filter((s) => s.kin).reduce((a, s) => a + s.heard.length, 0); for (const k in ms) ms[k] = F(ms[k] / n, 3); return { mean: F(all / n, 3), most: F(most), inSight: drawn, each: ms }; }); ok('under 1.2 ms', r?.mean < 1.2);
  }
  done();
};

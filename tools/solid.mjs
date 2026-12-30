// Throws a walker, the rover and the camera at everything out of doors from many sides, and says what they got into. What counts is what is drawn:
// a waist, a rover or a line from head to camera that has gone through a wall one can see is a fault, whatever the collision has to say.
// Run a dev server, then: SKY=small SHOTS=shots node tools/shot.mjs tools/solid.mjs [what ...]
//   A kind of site (ruin camp wreck ...) or of lot (farm stop hamlet leap ...), kind:type:nth as in outskirts.mjs, or: ship  sky  home (a colony of the player's own).  Without any: every site.
// Pictures solid-<what>-<n>: where the first few faults were, seen from outside.
import { crossing } from './lib/crossing.mjs';
import { lots } from './lib/lots.mjs';
import { play } from './lib/play.mjs';
const SITES = ['ruin', 'shrine', 'cave', 'nest', 'camp', 'wreck', 'outpost', 'pod', 'geyser', 'bones', 'grove', 'reef', 'sunken', 'deep', 'dome'], SEA = ['reef', 'sunken', 'deep'];
export default async (page, shot, base, args) => {
  const { go, look, ok, done } = await play(page, shot, base); await lots(page); await crossing(page);
  await page.evaluate(() => {
    window.R = () => G.field.layers.find((l) => l.sim); window.tidy = () => { for (const k of ['KeyW', 'KeyS', 'KeyA', 'KeyD', 'ShiftLeft', 'Space', 'KeyC']) G.input.fake(k, false); };
    const note = (bad, how, h, p) => { const o = bad.find((b) => b.how === how && b.at.distanceTo(h.at) < 2.5); if (o) o.n++; else bad.push({ how, n: 1, at: h.at.clone(), from: p.clone(), what: h.what, size: h.size }); };
    /** On foot, from all round to the far side, walking, running and on the jetpack; the camera behind. */
    window.feet = async (seat, r, n = 8) => {
      const bad = [], up = new V(), was = new V(), now = new V(), cam = new V(), head = new V(); let still = 0, frames = 0, stuck = 0; G.save.third = G.walker.third = true;
      for (const how of ['walk', 'run', 'jet']) for (let i = 0; i < n; i++) {
        const a = (i / n) * 6.283 + (how === 'run' ? 0.35 : how === 'jet' ? 0.17 : 0), from = seat.global(Math.cos(a) * r, 0, Math.sin(a) * r, new V()), to = seat.global(-Math.cos(a) * r, 0, -Math.sin(a) * r, new V()); if (!G.walker) return { bad, lost: G.mode };
        stand(from, level(to.clone().sub(from), from)); await run(0.15); G.input.fake('KeyW', true); if (how !== 'walk') G.input.fake('ShiftLeft', true); let first = true, held = 0; const secs = (r * 2) / (how === 'walk' ? 4.5 : 9) + 2;
        for (let t = 0; t < secs; t += 1 / 30) {
          const W = G.walker; if (!W || G.mode !== 'foot' || G.field.inside || !W.on.body) break; if (how === 'jet') { W.fuel = 1; G.input.fake('Space', t % 1.7 < 1); } G.armed.kit.hull = 100; G.armed.kit.shield = 100;
          // Round things as a person would: a little to one side when held up.
          const d = level(to.clone().sub(W.pos), W.pos); up.copy(W.pos).normalize(); if (held > 0.4) d.applyAxisAngle(up, i % 2 ? 1.2 : -1.2); W.fwd.copy(d); W.pitch = 0; await run(1 / 30); if (!G.walker?.on.body || G.mode !== 'foot' || G.field.inside) break; frames++; up.copy(G.walker.pos).normalize(); now.copy(G.walker.pos).addScaledVector(up, 1); head.copy(G.walker.pos).addScaledVector(up, 1.55);
          if (!first) { const m = now.distanceTo(was); held = m < 0.02 ? held + 1 / 30 : Math.max(0, held - 1 / 60); if (m < 3) { const h = cross.hit(was, now); if (h && h.size > LEAST) note(bad, how, h, was); } } first = false; if (held > 3) { stuck++; break; } was.copy(now);
          if (G.walker.third) { G.world.nearest.toLocal(G.world.camPos, cam); const h = cross.hit(head, cam); if (h && h.size > Math.max(LEAST, 0.5) && h.t < 0.97) note(bad, 'camera', h, head); }
          if (now.distanceTo(to) < 3) break;
        }
        tidy(); if (G.talk?.isOpen) await tap('Escape'); if (G.field.inside) { G.field.leave(); await run(0.4); } if (O()?.c.riding) O().c.dismount(); still += held > 3 ? 1 : 0; await new Promise((q) => setTimeout(q, 0));
      }
      return { bad, frames, stuck };
    };
    /** The rover, driven straight at the middle from all round, fast and slow. */
    window.wheels = async (seat, r, n = 6) => {
      const bad = [], X = R(); if (!X) return { bad, none: true }; const save = G.outdoors.deals.p.rover ?? {}; X.save.hull = 1; X.mode = 'out'; const from = seat.global(r, 0, 0, new V()), was = new V(), now = new V(), up = new V(), cam = new V(); let frames = 0, deep = 0, on = 0; void save;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * 6.283 + 0.2, v = i % 2 ? 24 : 11; seat.global(Math.cos(a) * r, 0, Math.sin(a) * r, from); const u = from.clone().normalize(), f = level(seat.global(0, 0, 0, new V()).sub(from), from); from.setLength(G.world.nearest.def.radius + G.world.nearest.heightAt(u) + 1.1); if (G.field.inside) { G.field.leave(); await run(0.4); } X.mode = 'out'; X.save.hull = 1; X.sim.place(from, f); await run(0.1);
        if (!X.driven) { stand(from.clone().addScaledVector(f.clone().cross(u), 2.2), f); X.board(); await run(0.2); } if (!X.driven) continue; on++; X.sim.vel.copy(f).multiplyScalar(v); G.input.fake('KeyW', true); let first = true;
        for (let t = 0; t < (r * 2) / v + 2; t += 1 / 30) { X.save.hull = 1; G.armed.kit.hull = 100; await run(1 / 30); if (!X.driven) break; frames++; now.copy(X.sim.pos); up.copy(now).normalize(); now.addScaledVector(up, 0.15); if (!first && was.distanceTo(now) < 4) { const h = cross.hit(was, now); if (h && h.size > 0.5) note(bad, `rover ${v}`, h, was); } first = false; was.copy(now); G.world.nearest.toLocal(G.world.camPos, cam); const h = cross.hit(now, cam); if (h && h.size > 0.7 && h.t < 0.95) note(bad, 'rover camera', h, now); deep = Math.min(deep, X.sim.high); if (now.distanceTo(seat.global(0, 0, 0, new V())) > r * 1.6) break; }
        tidy(); await new Promise((q) => setTimeout(q, 0));
      }
      if (X.driven) { X.sim.vel.set(0, 0, 0); G.outdoors.dismount(); await run(0.3); } if (G.field.inside) { G.field.leave(); await run(0.4); } X.mode = 'in'; return { bad, frames, on, sunk: F(deep) };
    };
    /* A frame or two through the foot of a heap at 24 m/s, or a camera swinging past a pole, is not a fault anybody sees. */ window.counts = (b) => b.n > (b.how.includes('camera') ? 7 : b.how.startsWith('rover') ? 2 : 0);
    window.said = (r, seat) => ({ ...r, brushed: r.bad.filter((b) => !counts(b)).length, bad: r.bad.filter(counts).map((b) => `${b.how} ×${b.n} ${b.what} ${F(b.size, 1)} at ${seat.local(b.at, new V()).toArray().map((x) => F(x, 1))}`).slice(0, 14) });
    window.toFault = async (seat, b) => { const at = b.at, s = b.from.clone().sub(at), d = level(s.lengthSq() < 0.01 ? new V(1, 0, 0) : s, at); G.walker.third = false; stand(at.clone().addScaledVector(d, 5.5), d.clone().negate()); G.walker.pos.setLength(Math.max(G.walker.pos.length(), at.length() - 0.4)); face(at); };
  });
  for (const arg of args.length ? args : SITES.filter((k) => !SEA.includes(k))) {
    const [kind, type, nth] = arg.split(':'), n = arg.replace(/:/g, '-'); /* Legs go through standing corn, and ought to. */ await page.evaluate((v) => { window.LEAST = v; }, ['farm', 'vines', 'glass', 'hamlet'].includes(kind) && type !== 'barren' ? 2.6 : 0.35);
    if (kind === 'sky') { await sky({ go, look, ok, page }); continue; }
    if (kind === 'ship') { const r = await go('the parked ship', async (type) => { await site('geyser', { type: type || undefined }); const { Seat } = await import('/src/render/seat.ts'), b = G.world.nearest, d = G.outdoors.parked.clone().normalize(); window.SEAT = new Seat(b, d, b.heightAt(d), 0); window.RAD = G.outdoors.craft.radius + 5; return G.outdoors.craft.radius; }, type); if (typeof r !== 'number') continue; }
    else if (kind === 'home') { const r = await go('a colony', async () => {
      await site('geyser', { type: 'terran' }); G.cheats.run('all'); G.deals.p.credits = 90000; let i = 0; const claim = async () => { await tap('KeyC'); await tap('KeyC'); await run(0.5); return !!G.homes.here; }; while (!(await claim()) && i++ < 14) { if (G.homes.building) await tap('KeyC'); stand(G.walker.pos.clone().addScaledVector(G.walker.fwd, 260), G.walker.fwd); await run(1.5); } if (!G.homes.here) return toasts(); if (G.homes.building) await tap('KeyC'); const s = G.homes.here, out = [];
for (const [k, x, z, r = 0] of [['pad', 0, 46], ['home', -24, 6], ['home', 24, 6], ['farm', 46, 8], ['solar', -46, -12], ['mine', -8, -40], ['store', 24, 26], ['canteen', 16, -22], ['market', -12, 22, 1.57], ['garden', -30, -22], ['lamp', 6, 12], ['turret', 40, -30], ['works', 20, -46], ['reactor', -34, -48], ['lab', 48, -56], ['statue', 0, 22]]) { const why = s.preview(k, x, z, r, () => null, false); s.preview(null); if (why && !/ettlers/.test(why)) { out.push([k, why]); continue; } s.c.built.push({ k, x, z, r, done: 0 }); s.sync(G.deals.p.clock); } await run(4); const { Seat } = await import('/src/render/seat.ts'), b = G.world.nearest, h = G.outdoors.home, d = h.clone().normalize(); window.SEAT = new Seat(b, d, b.heightAt(d), 0); window.RAD = Math.min(80, 24 + Math.max(...s.c.built.map((q) => Math.hypot(q.x, q.z)))); return { out, r: RAD, built: s.c.built.length }; }); if (!r?.built) { ok('a colony', false); continue; } }
    else { const r = SITES.includes(kind) ? await go(arg, ([k, o]) => site(k, o), [kind, { ...(type ? { type } : {}), nth: +(nth ?? 0) }]) : await go(arg, ([k, o]) => lot(k, o), [kind, { ...(type ? { type } : {}), nth: +(nth ?? 0) }]); if (!r?.built && !r?.up) { ok(`${kind} is there`, false); continue; }
      await go('seat', async (isSite) => { const { Seat } = await import('/src/render/seat.ts'); window.P = isSite ? window.P : O().lots.get(L.id); if (isSite) await until(() => P.ready !== false && !P.work?.length && (P.work?.idle ?? true), 25); const s = isSite ? S : L; window.SEAT = P.seat ?? new Seat(G.world.nearest, s.dir, s.h, s.turn); window.RAD = Math.min(80, s.radius + 6); }, SITES.includes(kind)); }
    const tris = await go('drawn', () => cross.gather(RAD + 14, SEAT.global(0, 0, 0, new V()), (m) => { let o = m; while (o) { if (o === R()?.look?.root) return true; o = o.parent; } return false; })); if (typeof tris !== 'number') continue;
    if (kind === 'ship') await go('hull', () => cross.n);
    const f = await go('on foot', async () => { const r = await feet(SEAT, RAD, 8); window.BAD = r.bad; return said(r, SEAT); }); ok(`${arg}: feet and camera stay out of it`, f?.bad?.length === 0);
    for (let i = 0; i < Math.min(2, f?.bad?.length ?? 0); i++) { await page.evaluate((i) => toFault(SEAT, BAD.filter(counts)[i]), i); await look(`solid-${n}-${i}`); }
    if (SEA.includes(kind)) continue; const w = await go('by rover', async () => { const r = await wheels(SEAT, RAD + 6, 6); window.BAD = r.bad; return said(r, SEAT); }); ok(`${arg}: so does the rover`, w?.bad?.length === 0);
    for (let i = 0; i < Math.min(2, w?.bad?.length ?? 0); i++) { await page.evaluate((i) => toFault(SEAT, BAD.filter(counts)[i]), i); await look(`solid-${n}-rover-${i}`); }
  }
  done();
};

/** The ship among what flies, and what is as big as a hill. */
async function sky({ go, look, ok }) {
  const all = {}; const tried = new Set();
  for (let w = 0; w < 9 && Object.keys(all).length < 4; w++) {
    const r = await go(`world ${w}`, async (w) => {
      const { starsNear } = await import('/src/universe/galaxy.ts'), { generateSystem } = await import('/src/universe/system.ts'), f = G.flight; let n = w; if (G.mode === 'foot') { G.board(); await run(0.3); }
      for (const s of [G.world.sys.star, ...starsNear(G.world.sys.star.pos, 40)].filter((x, i, l) => l.findIndex((y) => y.seed === x.seed) === i)) { window.HOME ??= [G.world.sys.star, ...starsNear(G.world.sys.star.pos, 40)]; } for (const s of HOME) for (const [i, p] of generateSystem(s).planets.entries()) { if (!p.atmosphere || !['terran', 'jungle', 'savanna', 'ocean', 'alien', 'desert', 'gas', 'ice'].includes(p.type) || n-- > 0) continue; if (G.world.sys.star.seed !== s.seed) G.arrive(s, i); await run(0.4); const b = G.world.planets[i]; if (!b.terrain) return 'no ground'; const T = b.terrain; let d = null; for (let k = 0; k < 400 && !d; k++) { const z = 0.6 - (k % 60) * 0.02, a = k * 2.4, q = Math.sqrt(1 - z * z), u = new V(Math.cos(a) * q, z, Math.sin(a) * q); if (T.height(u.x, u.y, u.z) > 6 && !T.cityAt(u.x, u.y, u.z, 2)) d = u; } if (!d) return 'all water'; hour(b, d, 0.5); window.WB = b; window.DIR = d; f.mode = 'fly'; f.auto = false; f.berth = null; f.gear = 0; f.pos.copy(d.clone().multiplyScalar(b.def.radius + b.heightAt(d) + 260).applyQuaternion(b.quat).add(b.pos)); f.vel.set(0, 0, 0); G.mode = 'ship'; await run(5, 1 / 30, () => { f.vel.set(0, 0, 0); });
        const { SKY } = await import('/src/game/skyknock.ts'); window.SKYK = SKY; const kinds = {}; for (const s of SKY.life?.everyone ?? []) { let c = 0, r0 = 0; s.bodies((p, f, h, r) => { c++; r0 = Math.max(r0, r); }); if (c) kinds[s.constructor.name + (r0 > 2.6 ? ' big' : '')] = [c, F(r0, 1)]; } return { world: p.name, type: p.type, kinds }; }
      return null; }, w); if (!r?.kinds) continue;
    for (const kind of Object.keys(r.kinds)) { if (tried.has(kind)) continue; const got = await go(`into: ${kind}`, async (kind) => {
      const name = kind.split(' ')[0], big = kind.includes('big'), f = G.flight, b = WB, spec = SKYK.life.everyone.filter((s) => s.constructor.name === name), pick = () => { let best = null; const me = b.toLocal(f.pos, new V()); for (const s of spec) s.bodies((p, fwd, half, r, _h, who) => { if ((r > 2.6) !== big) return; if (best?.who === want) return; const d = p.distanceTo(me); if (who === want || !best || (want === null && d < best.d)) best = { p: p.clone(), fwd: fwd?.clone() ?? null, half, r, who, d }; }); return best; }; let want = null; const t0 = pick(); if (!t0) return 'gone'; want = t0.who; const C = G.combat; C.shield = G.deals.stats.shield; const out = [];
      for (const v of big ? [40, 90] : [70]) { let q = pick(); if (!q || q.who !== want) { want = null; q = pick(); want = q?.who; } if (!q) break; const u = q.p.clone().normalize(), side = u.clone().cross(q.fwd ?? new V(0, 1, 0.1)).normalize(), start = q.p.clone().addScaledVector(side, q.r + 30 + v * 0.4).addScaledVector(u, big && name === 'Ground' ? q.r * 0.3 : 0); f.mode = 'fly'; f.pos.copy(start.clone().applyQuaternion(b.quat).add(b.pos)); C.shield = G.deals.stats.shield; C.hull = Math.max(C.hull, 100); const s0 = C.shield + C.hull; SKYK.news = null; const trail = []; let most = 0, deep = -99, lo = v, met = false, through = false; document.querySelectorAll('.hud-toast').forEach((e) => e.remove());
        for (let t = 0; t < 9 && G.mode === 'ship'; t += 1 / 60) { const n = pick(); if (!n) break; if (Math.round(t * 60) % 30 === 0) trail.push([F(t, 1), F(n.r - b.toLocal(f.pos, new V()).distanceTo(n.p), 0), F(C.shield + C.hull, 0), F(f.vel.length(), 0)].join('/')); const me = b.toLocal(f.pos, new V()), to = n.p.clone().sub(me); const hit = C.shield + C.hull < s0 - 0.01; met ||= hit; most = Math.max(most, s0 - C.shield - C.hull); if (!met && t < 8) { const d = to.clone().normalize(); f.vel.copy(d.multiplyScalar(v)).applyQuaternion(b.quat); const m = new G.world.camera.matrix.constructor().lookAt(new V(), to, me.clone().normalize()); f.quat.setFromRotationMatrix(m).premultiply(b.quat); } G.world.draw = () => {}; G.step(1 / 60); const k = Math.max(-n.half, Math.min(n.half, n.fwd ? b.toLocal(f.pos, new V()).sub(n.p).dot(n.fwd) : 0)), c = n.p.clone(); if (n.fwd) c.addScaledVector(n.fwd, k); const d = b.toLocal(f.pos, new V()).distanceTo(c); deep = Math.max(deep, n.r - d); through ||= d < n.r * 0.4; if (met) lo = Math.min(lo, f.vel.length()); if (t % 0.25 < 0.017) await new Promise((r) => setTimeout(r, 1)); }
        out.push({ v, r: F(q.r, 1), lost: F(G.mode === 'ship' ? most : s0), slowest: F(lo, 1), deep: F(deep, 1), through, trail: trail.join(' '), mode: G.mode, says: toasts().slice(-1)[0] ?? null, news: SKYK.news }); await run(1); if (G.mode !== 'ship') break; }
      return out; }, kind); if (!Array.isArray(got) || !got.length) continue; tried.add(kind); all[kind] = got; const big = kind.includes('big'); ok(`${kind}: the ship notices`, got.every((x) => x.lost > 0 || (!big && (x.says || /* a thing the size of a boot */ x.r < 0.4)))); if (big) ok(`${kind}: and does not go through`, got.every((x) => !x.through)); await look(`solid-sky-${kind.replace(' ', '-')}`); if (await go('still flying', () => G.mode) !== 'ship') break; }
  }
  ok('met something of every size', Object.keys(all).length >= 3);
}

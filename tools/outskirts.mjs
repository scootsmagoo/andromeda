// Goes to what lies between the towns, pictures it by day and by night, and plays it with real keys.
// Run a dev server, then: SKY=small SHOTS=shots node tools/shot.mjs tools/outskirts.mjs [part ...]
// A part is a kind of place, `kind`, `kind:type`, `kind:type:nth` (farm, stop, hamlet, driver:barren, ...), pictured by day and night, or a thing to play:
//   road drive pump beasts lost parcel rest fling crate rig tune sand surfer crawler save cost. Without any: a short round of everything.
import { play } from './lib/play.mjs';
export default async (page, shot, base, args) => {
  const { go, look, ok, done } = await play(page, shot, base), LAND = ['farm', 'glass', 'wind', 'solar', 'quarry', 'hulks', 'yard', 'vines', 'villa', 'relay', 'wayside', 'scopes', 'stop', 'hamlet'], WILD = ['icerig', 'tubes', 'harvester', 'landing', 'driver', 'crystals', 'dunes', 'waves'];
  if (!process.env.HUD) await page.addStyleTag({ content: '.hud { display: none }' });
  await page.evaluate(async () => {
    const { starsNear, decodeAddress } = await import('/src/universe/galaxy.ts'), { generateSystem } = await import('/src/universe/system.ts'), { Sites, explorable } = await import('/src/universe/sites.ts'), { Country, WONDERS } = await import('/src/universe/outskirts.ts'), { Terrain } = await import('/src/universe/terrain.ts'), { PLACES } = await import('/src/game/places/index.ts'), { Seat } = await import('/src/render/seat.ts'), { troubleOf, takerOf } = await import('/src/game/towns/outskirts-hamlet.ts');
    const w = G.world, lands = new Map(), home = decodeAddress('64L-7PR-9PI-3'), stars = [home, ...starsNear(home.pos, 60).filter((s) => s.seed !== home.seed)].slice(0, 12).map((s) => ({ s, sys: generateSystem(s) }));
    window.O = () => G.field.layers.find((l) => l.country !== undefined || l.errands);
    const land = (d) => { let c = lands.get(d); if (!c) { const T = new Terrain(d); lands.set(d, (c = new Country(T, new Sites(T, Object.keys(PLACES))))); } return c; };
    /** Lots on a world, a handful of each road and some squares. */
    const some = function* (C) { for (const r of C.roads) for (const k of [...new Set([0, 1, 2, 3, 4, 5, 6, 9, 14, r.legs - 1, r.legs - 2, r.legs - 3])]) if (k >= 0 && k < r.legs) yield* C.along(r, k); for (let k = 0; k < 26; k++) { const a = k * 2.4, z = 0.8 - k * 0.06, q = Math.sqrt(1 - z * z); yield* C.around(new V(Math.cos(a) * q, z, Math.sin(a) * q), 9000).filter((l) => l.id[0] === 'w'); } };
    /** Onto a world and out of the ship, wherever it comes down. */
    window.visit = async (s, sys, i, dir) => {
      if (G.mount) G.dismount?.(); if (G.world.sys.star.seed === s.seed && G.walker?.on.body === w.planets[i]) return true;
      if (G.walker) { G.board?.(); await run(0.2); } if (G.world.sys.star.seed !== s.seed) G.arrive(s, i); await run(0.4); const b = w.planets[i], R = b.def.radius, f = G.flight, { landing } = await import('/src/game/field.ts');
      const spot = landing({ dir, h: b.heightAt(dir), radius: 60, seed: 1, name: 'Here' }, b), at = new V(spot.x, spot.y, spot.z); hour(b, dir, 0.5);
      G.put({ key: `x${i}`, name: 'Here', kind: '', pos: at.clone().multiplyScalar(R).applyQuaternion(b.quat).add(b.pos), radius: 0, body: b, city: spot }, true); await until(() => f.mode === 'landed', 90); if (f.mode !== 'landed') return false; if (G.talk.isOpen) await tap('Escape'); await tap('KeyE'); await until(() => G.mode === 'foot', 12); return G.mode === 'foot';
    };
    /** Always the same dozen systems, the one we are in first. */
    const worlds = () => [...stars].sort((a, b) => +(b.s.seed === w.sys.star.seed) - +(a.s.seed === w.sys.star.seed));
    /** Walks up to a lot of a kind. Leaves `L` the lot, `P` its place, `B` the world. */
    window.lot = async (kind, o = {}) => {
      const seen = {}; let n = o.nth ?? 0; for (const { s, sys } of worlds()) for (const [i, d] of sys.planets.entries()) {
        if (!explorable(d) || (o.type && d.type !== o.type) || (o.air !== undefined && !!d.atmosphere !== o.air)) continue; const C = land(d); if (!C.live) continue;
        for (const l of some(C)) { seen[l.kind] = (seen[l.kind] ?? 0) + 1; if (l.kind !== kind || (o.want && !o.want(l, C)) || n-- > 0) continue; if (!(await visit(s, sys, i, l.dir))) return 'did not land'; window.L = l; window.B = w.planets[i]; await near(l, o); return { name: l.name, world: d.name, type: d.type, air: !!d.atmosphere, people: l.people, tier: l.tier, town: l.town?.name, faced: !!P, up: P?.up }; }
      }
      return { none: seen, stars: stars.length };
    };
    window.trouble = (l, C) => troubleOf(l, !!takerOf(l, C.around(l.dir, 3400)));
    window.near = async (l, o = {}) => { const R = B.def.radius, S = (window.S2 = new Seat(B, l.dir, l.h, l.turn)); hour(B, l.dir, o.sun ?? 0.5); const z = o.back ?? l.radius * 1.05 + 8; stand(S.global(o.x ?? z * 0.35, 0, z, new V()), S.dirGlobal(new V(0, 0, -1), new V())); face(S.global(0, 3, 0, new V())); await until(() => O().lots.get(l.id)?.up, 30); window.P = O().lots.get(l.id) ?? null; await run(1); return R; };
    /** Patch metres to planet axes, on the ground plus `y`. */
    window.pt = (x, y, z) => S2.global(x, S2.ground(x, z) + y, z, new V());
    window.goTo = async (q, back = 1.1) => { const p = S2.global(q.x, q.y, q.z, new V()), d = p.clone().sub(G.walker.pos); const u = l3(d); stand(p.clone().addScaledVector(u, -back), u); G.walker.pos.setLength(Math.max(p.length(), G.walker.pos.length())); face(p); await run(0.3); }; const l3 = (d) => { const k = level(d, G.walker.pos); return Number.isFinite(k.x) && k.lengthSq() > 0.5 ? k : S2.dirGlobal(new V(0, 0, -1), new V()); };
    window.deed = (key) => P.deeds.find((d) => d.key === key); window.deedAt = async (key, secs) => { const d = deed(key); if (!d) return `no ${key}`; await goTo(d.at, 1.2); const a = G.field.act; if (!a) return `nothing to do at ${key}: ${prompts()}`; if (secs ?? d.hold) await keep('KeyE', (secs ?? d.hold) + 0.3); else await tap('KeyE'); await run(0.2); return a.label; };
    /** The picked answer in a talk, by the start of its words. */
    window.pick = async (t) => { const all = [...G.talk.root.querySelectorAll('button')], b = all.find((e) => e.textContent.includes(t)); if (!b) return all.map((e) => e.textContent); b.click(); await run(0.2); return true; };
    window.eye = async (x, y, z, X, Y2, Z) => { const v = pt(x, y, z), t = pt(X, Y2, Z); G.walker.third = false; stand(v, t.clone().sub(v)); await run(0.05); G.walker.pos.copy(v.setLength(v.length() - 1.66)); G.walker.vel.set(0, 0, 0); face(t); };
  });
  const list = args.length ? args : ['road', 'stop', 'hamlet', 'driver', 'fling'];
  for (const arg of list) {
    const [part, type, nth] = arg.split(':'), want = { ...(type ? { type } : {}), nth: +(nth ?? 0) };
    if (LAND.includes(part) || WILD.includes(part)) {
      const r = await go(arg, ([k, o]) => lot(k, o), [part, want]); ok(`${part} stands`, r?.up); if (!r?.up) continue; const n = arg.replace(/:/g, '-');
      await look(`${n}-day`); await page.evaluate(() => { const r = L.radius; return eye(-r * 0.62, r * 0.16 + 2, r * 0.78, 0, 2, 0); }); await look(`${n}-high`);
      await page.evaluate(async () => { await near(L, { sun: -0.3, x: -L.radius * 0.5, back: L.radius * 0.9 + 6 }); }); await look(`${n}-night`);
    }
    if (part === 'road') { const r = await go('a road', ([o]) => lot('stop', o), [want]); if (!r?.up) continue; await go('on it', async () => { const C = O().country, [id, k] = [L.road, +L.id.split('.')[1]], leg = C.leg(C.roads.find((q) => q.id === id), k), i = 30, p = leg.dir[i].clone().multiplyScalar(B.def.radius + leg.deck[i]); hour(B, L.dir, 0.4); stand(p, leg.on[i].clone()); await run(3); const h = G.walker.pos.length() - B.def.radius - leg.deck[i]; return [F(h), O().roads.size, O().lots.size]; }); await look(`road-day`); await page.evaluate(async () => { hour(B, L.dir, -0.3); await run(1); }); await look('road-night'); }
    if (PLAY[part]) await PLAY[part]({ go, look, ok, page, want });
  }
  done();
};

/** Each is a thing somebody would do, from walking up to being paid. */
const PLAY = {
  async drive({ go, look, ok, want }) {
    await go('a road', (o) => lot('stop', o), want);
    const r = await go('driving it', async () => {
      const C = O().country, id = L.road, k = +L.id.split('.')[1], leg = C.leg(C.roads.find((q) => q.id === id), k), R = B.def.radius, up = (i) => leg.dir[i].clone().multiplyScalar(R + leg.deck[i]); stand(up(4), leg.on[4].clone()); await run(2); await tap('KeyL'); const v = () => G.field.layers.find((l) => l.id === 'rover'); await until(() => v().mode === 'out', 14); await run(2);
      const s = v().sim; s.place(up(8), leg.on[8].clone()); await run(1); const on = new V(-2.1, -0.5, -0.5).applyQuaternion(s.quat).add(s.pos); stand(on, new V(0, 0, -1).applyQuaternion(s.quat)); face(s.pos); await run(0.3); await tap('KeyE'); await run(0.4); if (!G.mount) return 'not in'; let low = 9, tilt = 1, top = 0, far = 0, i = 8;
      for (let t = 0; t < 66 && i < leg.dir.length - 12; t += 1 / 30) { while (i < leg.dir.length - 1 && up(i).distanceTo(s.pos) < 14) i++; const l = up(i).sub(s.pos).applyQuaternion(s.quat.clone().invert()), a = Math.atan2(-l.x, -l.z); G.input.fake('KeyA', a > 0.05); G.input.fake('KeyD', a < -0.05); G.input.fake('KeyW', s.vel.length() < 21); await run(1 / 30); const u = s.pos.length() - R; low = Math.min(low, u - leg.deck[Math.max(0, i - 2)]); tilt = Math.min(tilt, s.upright); top = Math.max(top, s.vel.length()); far = i; }
      return { low: F(low), tilt: F(tilt), top: F(top), far, of: leg.dir.length };
    }); ok('it drove the length of the stretch', r?.far > r?.of - 14 && r?.tilt > 0.6 && r?.low > -1.5); await look('drive');
    await go('stop', async () => { ['KeyW', 'KeyA', 'KeyD'].forEach((q) => G.input.fake(q, false)); await keep('KeyC', 4); await tap('KeyE'); await run(1); return G.mode; });
  },
  async pump({ go, look, ok }) { await job(go, ok, look, 'pump', async () => { for (const [id, n] of P.parts()) G.save && O().c.pack.add(id, n); return deedAt('pump'); }); },
  async beasts({ go, look, ok }) { await job(go, ok, look, 'beasts', async () => { const pen = P.spot('pen') ?? { x: 0, y: 0, z: -44 }; stand(pt(pen.x + 12, 0, pen.z + 8), new V(1, 0, 0)); await arm('rifle' in ARMS ? 'rifle' : Object.keys(ARMS)[0]); const c = P.swarm; const out = []; for (let i = 0; i < 40 && !P.has('fixed'); i++) { const t = []; P.quarry.near(G.walker.pos, 60, t); const a = t.filter((q) => !q.dead && !q.meek); if (!a.length) { await run(0.5); continue; } a.sort((p, q) => p.mid.distanceTo(G.walker.pos) - q.mid.distanceTo(G.walker.pos)); out.push(a.length); await shoot(() => a[0].mid, 0.8); G.armed.kit.hull = 100; } if (G.armed.drawn) await tap('KeyQ'); return [out.join(' '), !!c]; }); },
  async lost({ go, look, ok }) { await job(go, ok, look, 'lost', async () => { const s = O().jobs.find((j) => j.what.startsWith('Missing')); if (!s) return 'nobody is missing'; const H = L, HP = P; await near(s.l, { back: 9 }); const up = !!P?.up; const r = await deedAt('stray'); const p = await pick('They are worried'); await run(1); const f = P?.c.has(H, 'fixed'); window.L = H; await near(H); return [up, r, p, f, F(s.l.dir.distanceTo(H.dir) * B.def.radius, 0)]; }); },
  async parcel({ go, look, ok }) { await job(go, ok, look, 'parcel', async () => { const s = O().jobs.find((j) => j.what.startsWith('Parcel')); if (!s) return 'nobody wants it'; const H = L; await near(s.l); const r = await deedAt('parcel'); window.L = H; await near(H); return [s.l.kind, r, F(s.l.dir.distanceTo(H.dir) * B.def.radius, 0)]; }); },
  async rest({ go, look, ok, want }) {
    await go('a way station', (o) => lot('stop', o), want); const r = await go('a night on a bunk', async () => { const c = O().c, high = () => L.dir.clone().applyQuaternion(B.quat).dot(B.sunDir), ship = c.craft.pos.clone().sub(B.pos).applyQuaternion(B.quat.clone().invert()), sun = [F(high())], me = G.walker.pos.clone(); c.armed.kit.hull = 40; const a = await deedAt('rest'); const p = await pick('Until the middle'); await run(2); sun.push(F(high())); await deedAt('rest'); await pick('Until morning'); await run(2); sun.push(F(high())); c.armed.kit.hull = 40; const b = await deedAt('charge0'); const ship2 = c.craft.pos.clone().sub(B.pos).applyQuaternion(B.quat.clone().invert()); return { a, p, b, sun, hull: c.armed.kit.hull, moved: F(me.distanceTo(G.walker.pos)), ship: F(ship.distanceTo(ship2)), toasts: toasts().slice(-2) }; });
    ok('night came, then morning', r?.sun?.[1] < -0.2 && r?.sun?.[2] > 0); ok('the ship is where it was', r?.ship < 1); ok('charged', r?.hull > 99); await look('rest');
  },
  async fling({ go, look, ok, want }) {
    await go('a mass driver', (o) => lot('driver', o), want); await go('a crate', async () => { const d = deed('crate'); await goTo(d.at, 1.2); await until(() => Math.abs(P.power - 1) < 0.004, 9, null); while (Math.abs(P.power - 1) > 0.006) await run(1 / 30); const r = G.field.act?.label; await tap('KeyE'); await run(26); return [r, toasts().slice(-2)]; });
    const r = await go('oneself', async () => { const a = await deedAt('pod'); await run(2.6); return [a, G.mode, !!G.mount, F(G.mount?.speed ?? 0)]; }); ok('strapped in', r?.[2]); await look('fling-rail'); await go('up', async () => { const m = G.mount; await until(() => m.rail < 0, 14); await run(3.5); return F(m.pos.length() - B.def.radius - B.heightAt(m.pos.clone().normalize())); }); await look('fling-air');
    const s = await go('down', async () => { const m = G.mount, t = await until(() => m.landed, 60); await run(0.6); return { t, toasts: toasts().slice(-2), away: F(m.pos.distanceTo(S2.origin), 0), hull: O().c.armed.kit.hull }; }); ok('came down whole', typeof s?.t === 'number' && s.hull > 0); await look('fling-down');
    const e = await go('out', async () => { await tap('KeyE'); await run(1.5); const u = G.walker.pos.length() - B.def.radius - B.heightAt(G.walker.pos.clone().normalize()); return [G.mode, !!G.mount, F(u)]; }); ok('on foot on the ground', e?.[0] === 'foot' && Math.abs(e[2]) < 1.5);
  },
  async rig({ go, look, ok, want }) { await go('an ice rig', (o) => lot('icerig', o), want); const r = await go('the drill', async () => { const l = P.spot('lever'); await goTo({ ...l, y: l.y + 1 }, 1.2); const lab = [prompts()]; for (let i = 0; i < 40 && !P.had('core'); i++) { await keep('KeyE', 0.1, null); G.input.fake('KeyE', true); await until(() => P.hot > 0.9, 4); G.input.fake('KeyE', false); await until(() => P.hot < 0.5, 4); } lab.push(P.had('core'), toasts().slice(-2)); return lab; }); ok('a clean core', r?.[1]); await look('rig-drill'); },
  async tune({ go, look, ok, want }) { await go('a crystal forest', (o) => lot('crystals', o), want); const r = await go('the tune', async () => { await deedAt('middle'); for (let k = 3; k <= 5; k++) { await until(() => !P.play.length, 12); await run(0.3); for (let i = 0; i < k; i++) await deedAt(`tone${P.tune[i]}`); } await run(1); return [P.has('sung'), toasts().slice(-3)]; }); ok('it rang', r?.[0]); await look('tune'); },
  async sand({ go, look, ok, want }) { await go('dunes', (o) => lot('dunes', o), want); const r = await go('running down them', async () => { const top = []; for (let x = -60; x <= 60; x += 3) for (let z = -60; z <= 60; z += 3) if (Math.hypot(x, z) < 60) top.push([P.relief.h(x, z), x, z]); top.sort((a, b) => b[0] - a[0]); let n = 0; for (const [h, x, z] of top.slice(0, 60).filter((_, i) => i % 5 === 0)) { stand(pt(x, 0, z), new V(1, 0, 0)); G.walker.pos.setLength(G.walker.pos.length() + h); const e = 2, gx = P.relief.h(x + e, z) - P.relief.h(x - e, z), gz = P.relief.h(x, z + e) - P.relief.h(x, z - e); const to = pt(x - gx * 30, 0, z - gz * 30); face(to); G.walker.pitch = 0; G.input.fake('KeyW', true); G.input.fake('ShiftLeft', true); await run(2.2); G.input.fake('KeyW', false); G.input.fake('ShiftLeft', false); n++; if (P.has('sang')) break; } return [P.has('sang'), n, F(P.loud), F(top[0][0]), toasts().slice(-2)]; }); ok('the sand sang', r?.[0]); await look('sand'); const b = await go('what came up', async () => { await run(2); const a = P.acts(G.walker.pos); const p = P.box?.at ?? null; return [a.map((q) => q.label), !!P.box]; }); ok('something came up', b?.[1]); },
  async surfer({ go, look, ok, want }) { await go('frozen waves', (o) => lot('waves', o), want); const r = await go('chipping', async () => { const out = []; for (let i = 0; i < 3; i++) out.push(await deedAt(`chip${i}`)); return [P.has('chip2'), out, toasts().slice(-2)]; }); ok('open', r?.[0]); await look('surfer'); },
  async crawler({ go, look, ok, want }) {
    await go('a harvester', (o) => lot('harvester', o), want); const r = await go('aboard', async () => { const a = await (async () => { const d = deed('up'); await goTo(d.at, 0.9); await tap('KeyE'); await run(0.6); return G.field.act?.label; })(), me = G.walker.pos.clone(), rel = () => P.own(G.walker.pos, new V()).clone(), r0 = rel(); await run(20); const r1 = rel(); return { a, went: F(me.distanceTo(G.walker.pos)), slid: F(r0.distanceTo(r1)), y: F(r1.y) }; }); ok('it carried us along', r?.went > 4 && r?.slid < 0.5 && r?.y > 3); await look('crawler-deck');
    const d = await go('the drum', async () => { const p = P.driver.pos; await goTo({ x: p.x, y: p.y + 1, z: p.z }, 1.4); await run(0.2); await tap('KeyE'); const q = await pick('Can I help'); G.talk.close(); await run(4); const n = deed('drum'); await goTo(n.at, 1); await keep('KeyE', 3.2); return [q, P.has('drum'), toasts().slice(-2)]; }); ok('the drum is clear', d?.[1]); await look('crawler-front');
  },
  /** What was done is still done after a save, a reload and a walk away; and nothing is left behind. */
  async save({ go, ok, want }) {
    await go('a hamlet', (o) => lot('hamlet', o), want); const r = await go('there and back', async () => { const c = O().c, count = () => { let n = 0; B.group.traverse(() => n++); return n; }, cl = B.cleared.length; c.done(L, 'asked'); c.done(L, 'fixed'); c.done(L, 'paid'); const l = L, there = count(), d = l.dir.clone().applyAxisAngle(new V(0, 1, 0), 9000 / B.def.radius); stand(d.multiplyScalar(B.def.radius), new V(1, 0, 0)); await run(4); const gone = [!O().lots.has(l.id), O().lots.size]; await near(l); return { gone, solved: P.solved, there, back: count(), cl, cleared: B.cleared.length }; }); ok('gone while away, remembered on return', r?.gone?.[0] && r?.solved); ok('nothing piled up', Math.abs(r?.back - r?.there) < 60 && Math.abs(r?.cl - r?.cleared) < 400);
    const s = await go('up and away', async () => { G.board?.(); await run(1); const o = O(), f = G.flight, h0 = B.group.children.length; G.arrive(G.world.sys.star, 0); await run(1); return { layers: G.field.layers.length, roads: o.roads.size, lots: o.lots.size, h0 }; }); ok('all taken down', s?.roads === 0 && s?.lots === 0);
  },
  async cost({ go, want }) {
    await go('cost', async (o) => { const r = await lot('hamlet', o), l = L, away = l.dir.clone().applyAxisAngle(new V(0, 1, 0), 7000 / B.def.radius).multiplyScalar(B.def.radius); stand(away, new V(1, 0, 0)); await run(4); const o2 = O(), was = o2.update.bind(o2), ms = []; o2.update = (dt, c) => { const t = performance.now(); was(dt, c); ms.push(performance.now() - t); }; await near(l, o); await run(4); const on = ms.splice(0).sort((a, b) => b - a); await run(4); const idle = ms.splice(0); const p = G.walker.pos.clone(); let t = performance.now(); for (let i = 0; i < 2000; i++) o2.floor(p); const fl = (performance.now() - t) / 2000; t = performance.now(); for (let i = 0; i < 2000; i++) o2.blocked(p); const bl = (performance.now() - t) / 2000; return { r: r.name, worst: on.slice(0, 12).map((x) => F(x, 1)), idle: F(idle.reduce((a, b) => a + b, 0) / idle.length, 3), floor: F(fl, 4), blocked: F(bl, 4), verts: P.k.nv }; }, want);
  },
};
/** Asks what is wrong, does it, and goes back to be thanked. */
async function job(go, ok, look, what, act) {
  const r = await go(`a hamlet with ${what}`, (t) => lot('hamlet', { want: (l, C) => trouble(l, C) === t }), what); if (!r?.up) return ok(`${what}: found`, false);
  const a = await go('asked', async () => { const t = P.elder.pos, c = O().c; await goTo({ x: t.x, y: t.y + 1, z: t.z }, 1.3); await tap('KeyE'); await run(0.2); const q = [await pick('Is everything all right')]; await run(0.1); G.talk.root.querySelector('button').click(); await run(0.3); G.talk.close(); return [q, P.stage()]; }); ok(`${what}: taken on`, a?.[1] === 'asked');
  await go(what, act); const b = await go('thanked', async () => { const t = P.elder.pos, had = O().c.deals.p.credits; await goTo({ x: t.x, y: t.y + 1, z: t.z }, 1.3); await tap('KeyE'); await run(0.3); const s = P.stage(), l = G.talk.root.textContent.slice(0, 160); G.talk.close(); return [s, O().c.deals.p.credits - had, l]; }); ok(`${what}: paid`, b?.[0] === 'over' && b[1] > 50); await look(`job-${what}`);
}

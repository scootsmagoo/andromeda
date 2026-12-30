// Goes to what lies between the towns, pictures it by day and by night, and plays it with real keys.
// Run a dev server, then: SKY=small SHOTS=shots node tools/shot.mjs tools/outskirts.mjs [part ...]
// A part is a kind of place, `kind`, `kind:type`, `kind:type:nth` (farm, stop, hamlet, driver:barren, ...), pictured by day and night, or a thing to play:
//   road drive pump beasts lost parcel rest fling crate rig tune sand surfer crawler save cost. Without any: a short round of everything.
import { play } from './lib/play.mjs';
export default async (page, shot, base, args) => {
  const { go, look, ok, done } = await play(page, shot, base), LAND = ['farm', 'glass', 'wind', 'solar', 'quarry', 'hulks', 'yard', 'vines', 'villa', 'relay', 'wayside', 'scopes', 'stop', 'hamlet'], WILD = ['icerig', 'tubes', 'harvester', 'landing', 'driver', 'crystals', 'dunes', 'waves'];
  await page.evaluate(async () => {
    const { starsNear, encodeAddress } = await import('/src/universe/galaxy.ts'), { generateSystem } = await import('/src/universe/system.ts'), { Sites, explorable } = await import('/src/universe/sites.ts'), { Country, WONDERS } = await import('/src/universe/outskirts.ts'), { Terrain } = await import('/src/universe/terrain.ts'), { PLACES } = await import('/src/game/places/index.ts'), { Seat } = await import('/src/render/seat.ts'), { troubleOf, takerOf } = await import('/src/game/towns/outskirts-hamlet.ts');
    const w = G.world, lands = new Map();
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
    const worlds = () => [w.sys.star, ...starsNear(w.sys.star.pos, 40)].map((s) => ({ s, sys: s === w.sys.star ? w.sys : generateSystem(s) }));
    /** Walks up to a lot of a kind. Leaves `L` the lot, `P` its place, `B` the world. */
    window.lot = async (kind, o = {}) => {
      let n = o.nth ?? 0; for (const { s, sys } of worlds()) for (const [i, d] of sys.planets.entries()) {
        if (!explorable(d) || (o.type && d.type !== o.type) || (o.air !== undefined && !!d.atmosphere !== o.air)) continue; const C = land(d); if (!C.live) continue;
        for (const l of some(C)) { if (l.kind !== kind || (o.want && !o.want(l, C)) || n-- > 0) continue; if (!(await visit(s, sys, i, l.dir))) return 'did not land'; window.L = l; window.B = w.planets[i]; await near(l, o); return { name: l.name, world: d.name, type: d.type, air: !!d.atmosphere, people: l.people, tier: l.tier, town: l.town?.name, faced: !!P, up: P?.up }; }
      }
      return 'none found';
    };
    window.trouble = (l, C) => troubleOf(l, !!takerOf(l, C.around(l.dir, 3400)));
    window.near = async (l, o = {}) => { const R = B.def.radius, S = (window.S2 = new Seat(B, l.dir, l.h, l.turn)); hour(B, l.dir, o.sun ?? 0.5); const z = o.back ?? l.radius * 1.05 + 8; stand(S.global(o.x ?? z * 0.35, 0, z, new V()), S.dirGlobal(new V(0, 0, -1), new V())); face(S.global(0, 3, 0, new V())); await until(() => O().lots.get(l.id)?.up, 30); window.P = O().lots.get(l.id) ?? null; await run(1); return R; };
    /** Patch metres to planet axes, on the ground plus `y`. */
    window.pt = (x, y, z) => S2.global(x, S2.ground(x, z) + y, z, new V());
    window.goTo = async (q, back = 1.1) => { const p = S2.global(q.x, q.y, q.z, new V()), d = p.clone().sub(G.walker.pos); const u = l3(d); stand(p.clone().addScaledVector(u, -back), u); G.walker.pos.setLength(Math.max(p.length(), G.walker.pos.length())); face(p); await run(0.3); }; const l3 = (d) => { const k = level(d, G.walker.pos); return Number.isFinite(k.x) && k.lengthSq() > 0.5 ? k : S2.dirGlobal(new V(0, 0, -1), new V()); };
    window.deed = (key) => P.deeds.find((d) => d.key === key); window.deedAt = async (key, secs) => { const d = deed(key); if (!d) return `no ${key}`; await goTo(d.at, 1.2); const a = G.field.act; if (!a) return `nothing to do at ${key}: ${prompts()}`; if (secs ?? d.hold) await keep('KeyE', (secs ?? d.hold) + 0.3); else await tap('KeyE'); await run(0.2); return a.label; };
    /** The picked answer in a talk, by the start of its words. */
    window.pick = async (t) => { const b = [...document.querySelectorAll('.talk button, .talk-opt, [class*=talk] button')].find((e) => e.textContent.includes(t)); if (!b) return [...document.querySelectorAll('[class*=talk] button')].map((e) => e.textContent); b.click(); await run(0.2); return true; };
    window.eye = async (x, y, z, X, Y2, Z) => { const v = pt(x, y, z), t = pt(X, Y2, Z); G.walker.third = false; stand(v, t.clone().sub(v)); await run(0.05); G.walker.pos.copy(v.setLength(v.length() - 1.66)); G.walker.vel.set(0, 0, 0); face(t); };
  });
  const list = args.length ? args : ['road', 'stop', 'hamlet', 'driver', 'fling'];
  for (const arg of list) {
    const [part, type, nth] = arg.split(':'), want = { ...(type ? { type } : {}), nth: +(nth ?? 0) };
    if (LAND.includes(part) || WILD.includes(part)) {
      const r = await go(arg, ([k, o]) => lot(k, o), [part, want]); ok(`${part} stands`, r?.up); if (!r?.up) continue; const n = arg.replace(/:/g, '-');
      await look(`${n}-day`); await page.evaluate(() => { const r = L.radius; return eye(-r * 0.8, r * 0.42 + 3, r * 1.15, 0, 1, 0); }); await look(`${n}-high`);
      await page.evaluate(async () => { await near(L, { sun: -0.3, x: -L.radius * 0.5, back: L.radius * 0.9 + 6 }); }); await look(`${n}-night`);
    }
    if (part === 'road') { const r = await go('a road', ([o]) => lot('stop', o), [want]); if (!r?.up) continue; await go('on it', async () => { const C = O().country, [id, k] = [L.road, +L.id.split('.')[1]], leg = C.leg(C.roads.find((q) => q.id === id), k), i = 30, p = leg.dir[i].clone().multiplyScalar(B.def.radius + leg.deck[i]); hour(B, L.dir, 0.4); stand(p, leg.on[i].clone()); await run(3); const h = G.walker.pos.length() - B.def.radius - leg.deck[i]; return [F(h), O().roads.size, O().lots.size]; }); await look(`road-day`); await page.evaluate(async () => { hour(B, L.dir, -0.3); await run(1); }); await look('road-night'); }
    if (globalThis.PARTS?.[part]) await globalThis.PARTS[part]({ go, look, ok, page, want });
  }
  done();
};

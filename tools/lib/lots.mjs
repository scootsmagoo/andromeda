/** Finds and visits what stands between the towns. Puts helpers on `window`: O lot near pt goTo deed deedAt pick eye trouble; and L the lot, P its place, B the world, S2 its seat. */
export async function lots(page) {
  await page.evaluate(async () => {
    const { starsNear, decodeAddress } = await import('/src/universe/galaxy.ts'), { generateSystem } = await import('/src/universe/system.ts'), { Sites, explorable } = await import('/src/universe/sites.ts'), { Country, WONDERS } = await import('/src/universe/outskirts.ts'), { Terrain } = await import('/src/universe/terrain.ts'), { PLACES } = await import('/src/game/places/index.ts'), { Seat } = await import('/src/render/seat.ts'), { troubleOf, takerOf } = await import('/src/game/towns/outskirts-hamlet.ts');
    const w = G.world, lands = new Map(), home = decodeAddress('64L-7PR-9PI-3'), stars = [home, ...starsNear(home.pos, 60).filter((s) => s.seed !== home.seed)].slice(0, 12).map((s) => ({ s, sys: generateSystem(s) }));
    window.O = () => G.field.layers.find((l) => l.constructor.name.endsWith('Outskirts'));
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
}

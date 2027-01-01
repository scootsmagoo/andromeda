// Ships and the sea lanes: node tools/shot.mjs tools/ships.mjs [parts]. See the list at the bottom.
import { play } from './lib/play.mjs';
const setup = (page) => page.evaluate(async () => {
  const g = G, w = g.world, { Seat } = await import('/src/render/seat.ts'), { Vessel } = await import('/src/game/steads/layers/seaways/fleet.ts'), { PIERS } = await import('/src/universe/steads.ts');
  window.K = (n) => g.field.layers.flatMap((l) => l.on instanceof Array ? l.on : []).find((l) => l.fleet);
  /** Goes to the nth harbour of a world that has one on a lane, and waits for the chart. Leaves the player on the middle pier. */
  window.port = async (o = {}) => {
    const r = await (async () => { const { enrol } = await import('/src/universe/steads.ts'), { Country } = await import('/src/universe/outskirts.ts'), { Terrain } = await import('/src/universe/terrain.ts'), { starsNear } = await import('/src/universe/galaxy.ts'), { generateSystem } = await import('/src/universe/system.ts'), { chartSeas } = await import('/src/universe/seaways.ts'); let n = o.nth ?? 0;
      for (const s of [w.sys.star, ...starsNear(w.sys.star.pos, 40)]) for (const [i, d] of generateSystem(s).planets.entries()) { if (!d.ocean || d.type === 'toxic' || d.type === 'city' || (o.type && d.type !== o.type)) continue; const t = new Terrain(d), e = enrol(new Country(t)); let q = e.next(); while (!q.done) q = e.next(); const H = q.value.filter((x) => x.kind === 'harbour').sort((a, b) => a.nth - b.nth); if (!H.length) continue; const c = chartSeas(d.seed, d.radius, (v) => t.height(v.x, v.y, v.z), H); let W = c.next(); while (!W.done) W = c.next(); const l = W.value.lines.find((l) => l.legs.length > 1 && (!o.trade || l.trade === o.trade)); if (!l || n-- > 0) continue; return { s, i, d, got: H[l.legs[0].from], lines: W.value.lines.map((l) => `${l.trade} ${l.legs.length} ${Math.round(l.legs[0].path.long / 1e3)}km x${l.ships}`) }; } })();
    if (!r) return 'no such port'; if (g.walker) { g.board?.(); await run(0.2); } if (g.world.sys.star.seed !== r.s.seed) g.arrive(r.s, r.i); await run(0.5); const b = w.planets[r.i], s = r.got; window.B = b; window.S = s; hour(b, s.dir, o.sun ?? 0.55);
    g.travel(`f${r.i}:${s.id}`, 'appear'); await until(() => g.near?.body === b && (g.mode === 'foot' || g.flight.mode === 'landed'), 40); if (g.talk.isOpen) await tap('Escape'); if (g.mode !== 'foot') { await tap('KeyE'); await until(() => g.mode === 'foot', 12); }
    for (let i = 0; i < 400 && !K()?.seas; i++) { await run(0.1); await new Promise((r) => setTimeout(r, 10)); } window.L = K(); window.Q = new Seat(b, s.dir, 0, s.turn); window.sp = (x, y, z) => Q.global(x, y, z, new V()); if (o.sun !== undefined) hour(b, s.dir, o.sun);
    // Plain planks, until somebody builds the real thing.
    if (!g.field.layers.some((l) => l.plank)) { const box = new Seat(b, s.dir, 0, s.turn), p = new V(); g.field.layers.push({ plank: 1, update() {}, dispose() {}, floor(f) { if (f.distanceTo(box.origin) > 400) return -Infinity; box.local(f, p); return PIERS.x.some((x) => Math.abs(p.x - x) < PIERS.half) && p.z > PIERS.from && p.z < PIERS.to && p.y > PIERS.deck - 1.2 ? PIERS.deck : -Infinity; } }); }
    put(sp(0, 2.45, 60), sp(0, 3, 120)); await run(1); return { world: r.d.name, type: r.d.type, port: s.name, lines: r.lines, mode: g.mode };
  };
  /** Feet exactly there, looking at something, whatever is underfoot. */
  window.put = (p, to) => { const W = g.walker, q = W.on.quat, o = W.on.pos, d = level(to.clone().sub(p), p); W.enter(p.clone().applyQuaternion(q).add(o), d.clone().applyQuaternion(q)); W.pos.copy(p); W.vel.set(0, 0, 0); face(to); };
  window.first = (on = true) => { g.save.third = g.walker.third = !on; };
  /** Somewhere out at sea off this port, `m` metres off the piers. */
  window.off = (m, x = 0) => sp(x, 0, 172 + m);
  /** A ship of a kind where one is wanted: metres from the piers, heading in degrees round from out to sea. */
  window.toy = (kind, x, z, deg = 0, o = {}) => { const v = L.fleet.add(new Vessel(`toy${Math.random()}`, kind, o.seed ?? 11, 'Toy', B, null, 0, o.people ?? null)), a = deg / 57.3, h = new V(Math.sin(a), 0, Math.cos(a)).applyQuaternion(Q.quat); v.toy = { dir: sp(x, 0, z).normalize(), h, v: o.v ?? 5 }; v.speed = o.v ?? 5; v.sail = o.sail ?? 1; return v; };
  const old = window.run; void old; window.toys = () => { if (window.toying) return; window.toying = true; const f = L.fleet, u = f.update.bind(f); f.update = (dt, W) => { for (const v of f.ships.values()) if (v.toy) { const d = v.toy.dir, R = B.def.radius; d.multiplyScalar(R).addScaledVector(v.toy.h, v.toy.v * dt).normalize(); v.toy.h.addScaledVector(d, -v.toy.h.dot(d)).normalize(); v.place(d, v.toy.h, dt, f.wave, f.wind, f.blow); } u(dt, W); }; };
  window.drawn = async () => { for (let i = 0; i < 400; i++) { await run(0.02); if ([...L.fleet.ships.values()].every((v) => v.work2)) return i; } return 'never'; };
});
const KINDS = ['smack', 'clipper', 'junk', 'paddle', 'barge', 'proa', 'foil', 'tramp', 'watcher', 'dory', 'cutter', 'raider'];
const parts = {
  async port({ go, look }) { await go('port', async () => port({})); await go('ships', async () => { first(); await drawn(); return [...L.fleet.ships.values()].map((v) => [v.name, v.kind, v.fix?.state, F(v.pos.distanceTo(G.walker.pos), 0)]); }); await look('port'); },
  async kinds({ go, look, want }) {
    await go('port', async (sun) => port({ sun }), +(process.env.SUN ?? 0.55)); await go('toys', async () => { first(); toys(); G.hud.show(false); return B.def.name; });
    for (const k of KINDS) { if (want.length && !want.includes(k)) continue;
      await go(k, async (k) => { for (const v of [...L.fleet.ships.values()]) L.fleet.remove(v); L.seas = null; L.update = function (dt) { this.fleet.update(dt, null); }; const big = { clipper: 1, tramp: 1, paddle: 1, junk: 1, barge: 1, watcher: 1 }[k], v = toy(k, 0, 700, 62, { v: k === 'foil' ? 16 : 6, seed: +k.length * 7 }); window.T = v; const r = big ? 34 : k === 'foil' || k === 'raider' ? 23 : k === 'dory' ? 9.5 : 15; const t = performance.now(); await run(3); const p = v.from(-r * 0.9, big ? 5.5 : 2.6, -r * 0.72), to = v.from(0, big ? 5 : k === 'dory' ? 1.6 : 2.6, 0); put(p, to); G.step(1e-4); const n = await drawn(); put(v.from(-r * 0.9, big ? 5.5 : 2.6, -r * 0.72), v.from(0, big ? 5 : k === "dory" ? 1.6 : 2.6, 0)); return { n, ms: F(performance.now() - t, 0), tris: [...v.group.children].map((m) => m.geometry.index.count / 3) }; }, k);
      await look(`kind-${k}`); if (process.env.AFT) { await go('aft', () => { const r = T.f.L * 1.05; put(T.from(r * 0.62, T.f.L * 0.16 + 1, r * 0.8), T.from(0, T.f.L * 0.12, 0)); G.step(1e-4); }); await look(`kind-${k}-aft`); } }
  },
};
export default async (page, shot, base, args) => { const H = await play(page, shot, base); await setup(page); const todo = args.length ? [args[0]] : Object.keys(parts); for (const p of todo) await parts[p]({ ...H, page, want: args.slice(1) }); H.done(); };

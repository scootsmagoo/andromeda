// Bases on airless worlds. Args: look:PURPOSE (day, night, from above), in:PURPOSE (through the lock and round the rooms), jobs:ID..., toys, line, orbit, play. Purposes are in src/universe/moonbase.ts.
import { play } from './lib/play.mjs';
export default async (page, shot, base, args) => {
  const { go, look, ok, done } = await play(page, shot, base);
  await page.evaluate(async () => { await import('/src/game/steads/moonbase/index.ts');
    const { enrol } = await import('/src/universe/steads.ts'), { Country } = await import('/src/universe/outskirts.ts'), { Terrain } = await import('/src/universe/terrain.ts'), { explorable } = await import('/src/universe/sites.ts'), { starsNear } = await import('/src/universe/galaxy.ts'), { generateSystem } = await import('/src/universe/system.ts'), { purposeOf } = await import('/src/universe/moonbase.ts');
    /** Which one of them, counting as `stead()` does, is the first of a sort. */
    window.nthOf = (purpose) => { let n = 0; const s0 = G.world.sys.star; for (const s of [s0, ...starsNear(s0.pos, 40)]) for (const d of generateSystem(s).planets) { if (!explorable(d) || d.type === 'city') continue; const q = enrol(new Country(new Terrain(d))); let r = q.next(); while (!r.done) r = q.next(); for (const x of r.value) if (x.kind === 'moonbase') { if (purposeOf(d, x) === purpose) return n; n++; } } return -1; };
    window.goBase = async (purpose, o = {}) => { const nth = nthOf(purpose); if (nth < 0) return 'none'; const r = await stead('moonbase', { nth, ...o }); const l = G.field.layers.find((q) => q.up instanceof Map && q.makers); for (let i = 0; i < 300 && !P?.up; i++) { window.P = l.up.get(S.id)?.p ?? null; await run(0.1); await new Promise((f) => setTimeout(f, 5)); } if (o.sun !== undefined) hour(G.near.body, S.dir, o.sun); await run(1); return { ...r, nth, purpose: P?.purpose, up: P?.up, crew: P?.crew.map((v) => v.name).length, out: P?.crew.filter((v) => !v.soul.gone).length }; };
    /** Patch metres, feet on whatever floor is there. */
    window.put = async (x, y, z, tx, ty, tz) => { const p = P.seat.global(x, y + 0.1, z, new V()), t = P.seat.global(tx, ty, tz, new V()), W = G.walker, on = W.on; W.pos.copy(p); W.vel.set(0, 0, 0); face(t); W.third = false; G.save.third = false; await run(0.2); face(t); void on; };
    /** Out on the ground, `up` metres over it in the air just for the picture. */
    window.cam = async (x, up, z, tx, ty, tz) => { const W = G.walker; await put(x, P.ground(x, z) + up, z, tx, ty, tz); W.vel.set(0, 0, 0); const keep = W.pos.clone(); G.hold = keep; W.fuel = 0; W.pos.copy(keep); face(P.seat.global(tx, ty, tz, new V())); G.world.draw; G.step(1e-6); W.pos.copy(keep); };
    window.info = async () => { await see(); const i = G.world.renderer.info; return { tris: Math.round(i.render.triangles / 1e3), calls: i.render.calls, toasts: toasts(), prompts: prompts(), goal: P?.goal?.() }; };
  });
  for (const q of args?.length ? args : ['look:helium']) {
    const [part, which, more] = q.split(':');
    if (part === 'look') {
      const r = await go(q, async ([p, sun]) => goBase(p, { sun }), [which, +(more ?? 0.5)]); ok(`${which} stands`, r?.up && r.purpose === which); await go('from the edge', async () => { const l = P.plan.locks[0], s = Math.sin(l.a), c = Math.cos(l.a); await cam(l.x + s * 52 + c * 26, 12, l.z + c * 52 - s * 26, 0, P.ground(0, 0) + 3, 0); return info(); }); await look(`mb-${which}-day`);
      await go('dusk', async () => { hour(G.near.body, S.dir, -0.25); await run(1); const l = P.plan.locks[0], s = Math.sin(l.a), c = Math.cos(l.a); await cam(l.x + s * 52 + c * 26, 12, l.z + c * 52 - s * 26, 0, P.ground(0, 0) + 3, 0); return info(); }); await look(`mb-${which}-night`);
    }
    if (part === 'in') {
      const r = await go(q, async (p) => goBase(p, { sun: 0.3 }), which); ok(`${which} stands`, r?.up);
      await go('by the lock', async () => { const l = P.plan.locks[0], s = Math.sin(l.a), c = Math.cos(l.a), d = 4.6 + l.run + 3; await put(l.x + s * d, P.ground(l.x + s * d, l.z + c * d), l.z + c * d, l.x, l.y + 1.5, l.z); await run(1.5); return info(); }); await look(`mb-${which}-lock`);
      const w = await go('walks in', async () => { const l = P.plan.locks[0], s = Math.sin(l.a), c = Math.cos(l.a), t = (n) => P.seat.global(l.x + s * n, l.y, l.z + c * n, new V()), a = await walk(t(2.3), 0.5, 8), was = P.locks[0].side; await run(3); const b = P.locks[0].side; const d = await walk(t(-2), 0.8, 8); return { a, was, b, d, aired: P.aired(P.me.x, P.me.z, P.me.y), indoors: P.indoors, me: P.me.toArray().map((v) => F(v, 1)) }; }); ok('in through the lock', w?.indoors);
      const n = await go('rooms', () => P.plan.rooms.map((o) => o.kind)); const seen = new Set(); for (let i = 0; i < n.length; i++) { if (seen.has(n[i]) || (more && !more.split(',').includes(n[i]))) continue; seen.add(n[i]); await go(n[i], async (i) => { const o = P.plan.rooms[i], d = o.doors[0], k = 1.1; await put(d.x - Math.sin(d.a) * k, o.y, d.z - Math.cos(d.a) * k, o.x + Math.sin(d.a + 2.6) * 1.5, o.y + 1.1, o.z + Math.cos(d.a + 2.6) * 1.5); await run(0.6); return info(); }, i); await look(`mb-${which}-${n[i]}`); }
    }
  }
  done();
};

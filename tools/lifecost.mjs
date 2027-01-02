// What the animals cost the processor, and nothing else: each kind, the layers that go with them, and the longest single steps of growing their meshes. Nothing is drawn, so it is quick.
// node tools/shot.mjs tools/lifecost.mjs [wild|town|site:<kind>]   AT=x,y,z and SETTLE=20 as in perf.mjs, SECS=6. Run it from two worktrees in turn to compare them.
import { pathToFileURL } from 'node:url';
export default async (page, shot, base, args) => {
  const { play } = await import(pathToFileURL(`${process.cwd()}/tools/lib/play.mjs`));
  await page.addInitScript(() => { let s = 12345; Math.random = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; });
  const { go, done } = await play(page, shot, base), what = args[0] ?? 'wild';
  await go('wrap', async () => {
    const { Life, SlowWork } = await import('/src/render/life.ts'), { Fauna } = await import('/src/game/fauna.ts');
    window.T = new Map(); window.depth = {}; window.steps = []; window.hs = 0;
    window.wrap = (o, k, name) => { const was = o[k]; if (was.wrapped) return; o[k] = function (...a) { const t = performance.now(); try { return was.apply(this, a); } finally { const n = typeof name === 'function' ? name(this) : name, e = T.get(n) ?? { now: 0, all: [] }; e.now += performance.now() - t; T.set(n, e); } }; o[k].wrapped = true; };
    wrap(Life.prototype, 'update', 'LIFE'); wrap(SlowWork.prototype, 'run', 'meshes'); wrap(Fauna.prototype, 'update', 'FAUNA'); wrap(Life.prototype, 'listen', 'listen');
    const H = Life.prototype.height; Life.prototype.height = function (d) { hs++; return H.call(this, d); };
    const add = SlowWork.prototype.add; SlowWork.prototype.add = function (g, r) { const self = this, w = { next() { const t = performance.now(), q = g.next(), ms = performance.now() - t; w.n = (w.n ?? 0) + 1; w.ms = (w.ms ?? 0) + ms; if (q.done) (window.grown ??= []).push(+w.ms.toFixed(0)); if (ms > 2) steps.push([+ms.toFixed(1), q.done ? 'end' : w.n]); return q; }, [Symbol.iterator]() { return w; }, return: () => g.return?.() }; add.call(self, w, r); };
  });
  await go('there', async (o) => {
    const { starsNear } = await import('/src/universe/galaxy.ts'), { generateSystem } = await import('/src/universe/system.ts');
    if (o.at) { G.arrive(starsNear(o.at, 60)[0], -1); await run(0.5); }
    if (o.what === 'town') { let m; for (const s of starsNear(G.world.sys.star.pos, 120)) if (generateSystem(s).planets.some((p) => p.cities.length)) { G.arrive(s, -1); await run(0.1); m = G.locals.marks.find((q) => q.city && /^[pc]\d/.test(q.key)); if (m) break; } G.travel(m.key, 'appear'); await until((g) => g.flight.mode === 'landed', 30); await tap('KeyE'); await until((g) => g.mode === 'foot', 10); }
    else await site(o.what.split(':')[1] ?? 'ruin', { back: 60, type: o.type });
    window.L = G.world.nearest.life ?? G.field.c.life; const F = G.field;
    for (const s of L.everyone) wrap(s, 'update', `${s.plan}${s.kin ? ':' + s.kin.id : ''} ${s.name}`);
    for (const s of L.everyone) wrap(s, 'roam', 'roam');
    return [G.world.nearest.def.type, L.everyone.length, G.mode];
  }, { what, type: process.env.TYPE, at: process.env.AT?.split(',').map(Number) });
  console.log(JSON.stringify(await page.evaluate(async ({ settle, secs }) => {
    G.world.draw = () => {}; for (const l of G.field.layers ?? []) { wrap(l, 'update', `layer ${l.constructor.name}`); for (const q of l.constructor.name === 'Everywhere' ? l.on : []) wrap(q, 'update', `  every ${q.constructor.name}`); }
    const step = async (n, rec) => { for (let i = 0; i < n; i++) { for (const e of T.values()) e.now = 0; hs = 0; const t = performance.now(); G.step(1 / 60); if (rec) { for (const e of T.values()) e.all.push(e.now); (T.get('STEP') ?? T.set('STEP', { now: 0, all: [] }).get('STEP')).all.push(performance.now() - t); (T.get('heights') ?? T.set('heights', { now: 0, all: [] }).get('heights')).all.push(hs); } if (i % 4 === 0) await new Promise((r) => setTimeout(r, 0)); } };
    const sum = () => { const o = {}; for (const [k, e] of T) { const a = e.all.sort((x, y) => x - y), n = a.length; if (!n) continue; const cut = a.slice(0, Math.ceil(n * 0.95)), m = a.reduce((x, y) => x + y, 0) / n; if (m < 0.015) continue; o[k] = `${m.toFixed(2)} trim ${(cut.reduce((x, y) => x + y, 0) / cut.length).toFixed(2)} p50 ${a[n >> 1].toFixed(2)} max ${a[n - 1].toFixed(1)}`; e.all = []; } return o; };
    for (const e of T.values()) e.all = []; const first = steps.slice(); steps.length = 0;
    await step(settle * 60, true); const arriving = sum(), during = steps.slice(), g1 = window.grown ?? []; steps.length = 0; window.grown = [];
    G.input.fake('KeyW', true); await step(secs * 60, true); G.input.fake('KeyW', false); const walking = sum();
    let seen = 0, all = 0, drawn = 0, tris = 0; for (const s of L.everyone) for (const h of s.herds ?? s.flocks ?? []) { all += h.list.length; for (const w of h.list) if (w.seen) seen++; } L.root.traverse((m) => { if (m.isMesh && m.visible && m.count !== 0) { drawn++; tris += (m.geometry.index?.count ?? 0) / 3 * (m.count ?? 1); } });
    const top = (s) => s.sort((a, b) => b[0] - a[0]).slice(0, 8).map((q) => q.join('@')).join(' ');
    return { first: top(first), arriving, longest: top(during), grown: g1.join(' '), walking, longest2: top(steps), grown2: window.grown.join(' '), all, seen, drawn, tris: tris | 0 };
  }, { settle: +(process.env.SETTLE ?? 20), secs: +(process.env.SECS ?? 6) }), null, 1));
  // PICS=5: the nearest of so many kinds, from close by, and then whatever is there the moment one turns round.
  for (let i = 0; i < +(process.env.PICS ?? 0); i++) { const n = await go(`look ${i}`, async (i) => { delete G.world.draw; G.input.fake('KeyW', false); if (G.mode !== 'foot') return G.mode; const all = L.everyone.filter((s) => s.herds?.some((h) => h.list.some((w) => w.seen))).map((s) => { let b = null; for (const h of s.herds) for (const w of h.list) if (w.seen && (!b || w.d < b.w.d)) b = { s, h, w }; return b; }).sort((a, b) => a.w.d - b.w.d), q = all[i]; if (!q) return 'nobody'; const up = q.w.p.clone().normalize(), off = q.h.e.clone().multiplyScalar(6 + 5 * q.w.s); stand(q.w.p.clone().add(off), off.clone().negate()); face(q.w.p.clone().addScaledVector(up, q.w.s * 0.5)); await run(2.5); face(q.w.p.clone().addScaledVector(up, q.w.s * 0.5)); await see(); return [q.s.name, q.s.kin?.id, +q.w.d.toFixed(1), q.s.drawn]; }, i); await shot(`near${i}`); }
  if (process.env.PICS) { await go('round', async () => { G.walker.fwd.negate(); await see(); }); await shot('round'); }
  done();
};

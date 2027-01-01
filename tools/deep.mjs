// The adventure places, played by somebody not very good at it: the pistol one starts with, a late hand, a poor eye, and no help with the health.
// Parts: delve:sort[:from[:floors]] goes down by keys and says how often one falls | leave:sort  half way, out by fast travel, back, save and load | bottom:sort | pay
import { play } from './lib/play.mjs';
import { HELP, arrive } from './delve.mjs';
export default async (page, shot, base, args) => {
  const { go, look, ok, done } = await play(page, shot, base), parts = args?.length ? args : ['delve:hold'];
  const weak = async () => { await page.evaluate(HELP); await page.evaluate(() => {
    /** What they have and how they aim: half a second late, a few degrees out, and standing still half the time. */
    window.poor = () => { const K = G.armed.kit; K.owned = ['sidearm']; K.hull = 100; K.shield = 0; if (!G.armed.drawn) G.armed.draw(true, G.walker); G.armed.hold('sidearm'); G.save.third = G.walker.third = false; };
    bot.fell = 0; bot.low = 100; bot.tick = function () { const K = G.armed.kit, now = Math.min(100, K.hull) + K.shield; if (this.was !== undefined && now < this.was) this.hurt += this.was - now; this.low = Math.min(this.low, now); this.was = now; };
    bot.fight = async function (max) { let t = 0, e = [0, 0], log = (this.log ??= []); while (t < max) { const f = this.foe(); if (!f) break; const r = G.field.inside; const d0 = f.distanceTo(G.walker.pos); if (Math.random() < 0.5) e = [(Math.random() - 0.5) * 0.13, (Math.random() - 0.5) * 0.1]; const aim = () => { const p = this.foe(); if (!p) return; const d = p.distanceTo(G.walker.pos), q = p.clone(); q.x += e[0] * d; q.z += e[0] * d * 0.5; q.y += e[1] * d; face(q); }; await run(0.28, 1 / 30, () => { aim(); this.tick(); }); G.input.fake('Mouse0', true); const side = Math.random() < 0.5 ? (Math.random() < 0.5 ? 'KeyA' : 'KeyS') : null; const wide = !(r.F.rooms[r.deck.room]?.pit > 1); if (side && wide) G.input.fake(side, true); await run(0.3, 1 / 30, () => this.tick()); if (side) G.input.fake(side, false); G.input.fake('Mouse0', false); await run(0.05); t += 0.63; if ((G.armed.arm?.mag ?? 1) === 0) await tap('KeyR'); void d0; log.push(1); if (G.field.inside !== r) { this.fell++; break; } } return t; };
  }); };
  for (const part of parts) {
    const [what, sort = 'hold', a, b] = part.split(':');
    await go('stead', arrive); await weak();
    if (what === 'delve') {
      const from = +(a || 1); await go(`down ${sort}`, async ([q, n]) => { P.mark.f = {}; P.mark.r = 0; const t = P.dive(n, q); await run(0.5); poor(); return t; }, [sort, from]);
      for (let n = from; n < from + +(b || 2); n++) { const r = await go(`floor ${sort} ${n}`, async () => { bot.fell = 0; bot.low = 100; const o = [], t0 = G.time; for (let i = 0; i < 5; i++) { const n0 = P.at, r = await bot.floor(150); o.push([r.why, r.secs, r.hurt, r.dead + '/' + r.foes]); if (r.at || P.at !== n0) break; } return { o, fell: bot.fell, low: F(bot.low), hull: F(G.armed.kit.hull), secs: F(G.time - t0, 0), cr: G.deals.p.credits, prompt: prompts(), toasts: toasts() }; }); await look(`deep-${sort}-${n}`); ok('got to the stairs', r?.prompt?.includes('Go down')); await go('on', async () => { if (/Go down/.test(prompts())) await tap('KeyE'); else P.dive(P.at + 1); await run(0.4); return [P.at, F(G.armed.kit.hull)]; }); }
    }
    if (what === 'bottom') { const r = await go(`bottom ${sort}`, async (q) => { P.mark.f = {}; P.mark.r = 0; P.mark.e = 0; P.dive(P.delve.floors, q); await run(0.3); poor(); const o = []; for (let i = 0; i < 6; i++) { bot.fell = 0; const F0 = P.now.plan, B = F0.rooms.find((r) => r.role === 'bottom'); const r0 = G.field.inside; const r = await bot.to(new V(B.x, B.y, B.z), Math.max(B.hx, B.hz) * 0.8, 200); if (G.field.inside !== r0) { o.push('fell on the way'); continue; } const s = await bot.bottom(150); o.push([r, s.state, s.secs, s.hurt, s.hp, s.log.slice(-3)]); if (G.field.inside === r0) break; } return { o, cr: G.deals.p.credits, toasts: toasts() }; }, sort); await look(`deep-bottom-${sort}`); ok('done', JSON.stringify(r).match(/over|choice/)); }
    // The game shut in the middle of the fourth floor, and opened again.
    if (what === 'reload') {
      const was = await go('four floors down, and shut', async (q) => { P.mark.f = {}; P.dive(4, q); await run(1); const k = P.mark; G.persist(); return { at: P.at, d: k.d, f: JSON.stringify(k.f).slice(0, 120), cr: G.deals.p.credits, id: S.id }; }, sort);
      await page.evaluate(() => { dispatchEvent(new Event('beforeunload')); dispatchEvent(new Event('pagehide')); }); await page.reload(); await page.waitForFunction(() => window.andromeda, null, { timeout: 120000 });
      const now = await page.evaluate(() => { const g = window.andromeda; g.start(false); for (let i = 0; i < 60; i++) g.step(1 / 30); return { mode: g.mode, fly: g.flight.mode, in: !!g.field.inside, near: g.near?.body?.def?.name, cr: g.deals.p.credits, hull: g.armed.kit.hull, steads: JSON.stringify(g.save.steads ?? g.save.field ?? {}).slice(0, 300) }; }); console.log('opened again', JSON.stringify(now), JSON.stringify(was)); ok('somewhere safe, with the money', now.mode !== 'dead' && now.cr === was.cr); await shot('deep-reload'); return done();
    }
    if (what === 'leave') {
      await go('down', async (q) => { P.mark.f = {}; P.dive(3, q); await run(0.6); poor(); return [P.at, !!G.field.inside]; }, sort);
      const w = await go('out by fast travel, from the third floor', async () => { const m = G.marks?.().find((m) => /port|city|town/i.test(m.kind ?? '') ) ?? G.markOf?.('p0'); const key = m?.key ?? `f${G.near.body ? G.world.planets.indexOf(G.near.body) : 0}:${S.id}`; G.travel(key, 'appear'); await run(2); return { key, mode: G.mode, in: !!G.field.inside, fly: G.flight.mode, toasts: toasts() }; }); void w; await look('deep-left');
      await go('and back', async () => { const i = G.world.planets.findIndex((p) => p.def.id === P.body.def.id); G.travel(`f${i}:${S.id}`, 'appear'); await until(() => G.flight.mode === 'landed' || G.mode === 'foot', 40); if (G.mode !== 'foot') { await tap('KeyE'); await until(() => G.mode === 'foot', 12); } await run(3); window.P = G.field.layers.find((l) => l.up instanceof Map && l.makers).up.get(S.id)?.p; await until(() => P?.ready, 20); const p = await at(0, P.sill, -14); stand(await at(0, 0, -6), p.clone().sub(await at(0, 0, -6)).normalize()); await run(0.5); await walk(p, 1.4, 12); return { mode: G.mode, d: P.mark.d, prompts: prompts(), acts: P.acts(G.walker.pos).map((q) => q.label) }; }); await look('deep-back');
    }
  }
  done();
};

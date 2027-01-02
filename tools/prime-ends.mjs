// The ends of both stories, badly played, and what the city is like after them; and the gardener of the Heights. SHOTS=... node tools/shot.mjs tools/prime-ends.mjs <part ...>
import { play } from './lib/play.mjs';
import { helpers } from './prime-rising.mjs';
import parts from './prime-ends-parts.mjs';
export default async (page, shot, base, args) => {
  const p = await play(page, shot, base); await helpers(page);
  await page.evaluate(async () => {
    const { reignOf } = await import('/src/game/capital/reign.ts'), { WARD_IDS, DEEDS } = await import('/src/universe/capital/index.ts');
    Object.assign(window, { WARD_IDS, DEEDS, C: () => G.field.c, Rg: () => reignOf(G.field.c),
      tape: () => { const H = G.hud, L = (window.LOG = []), t0 = G.time; for (const k of ['toast', 'announce', 'shout']) { const f = H[k]; if (f.taped) continue; H[k] = (...a) => { const n = H.toasts.childElementCount, was = H.barkT.textContent; const r = f.apply(H, a); window.LOG.push(`${Math.round(G.time - t0)} ${k}: ${a.filter((q) => typeof q === 'string').join(' | ')}${H.struck !== undefined && H.hushed ? ' (HUSHED)' : ''}`); void n; void was; return r; }; H[k].taped = true; } return true; },
      hud: () => ({ goal: document.querySelector('.hud-goal')?.textContent ?? null, prompts: prompts(), toasts: toasts(), talk: G.talk.isOpen ? line() : null }),
      there: async (id, o) => { const r = await prime(id, o); window.M = (x, y, z) => P.seat.global(x, y, z, new V()); return r; },
      put: async (x, y, z, tx, ty, tz) => { const W = G.walker, p = M(x, y, z), m = M(tx, ty, tz); W.pos.copy(p); W.vel.set(0, 0, 0); face(m); await run(0.3); return P.me.toArray().map((v) => F(v)); },
      /** So many o'clock where one stands, for a place that knows its hour. */ clock: async (h) => { G.time += (((h - P.hour) % 24 + 24) % 24) / 24 * G.world.nearest.def.day; G.world.spinPlanets(G.time); await run(1.5); return P.hour; },
      e: async (re) => { await run(0.3); const t = prompts(); if (!new RegExp(re, 'i').test(t)) return `NO ${re}: ${t}`; await tap('KeyE'); await run(0.4); return t; },
      pick: async (re) => { const i = opts().findIndex((l) => new RegExp(re, 'i').test(l)); if (i < 0) return `NO ANSWER ${re}: ${line()} / ${opts().join(' / ')}`; await tap(`Digit${i + 1}`); await run(0.35); return G.talk.isOpen ? line() : '(shut)'; },
      reload: () => { if (G.talk.isOpen) G.talk.close(); G.persist(); return localStorage.getItem('andromeda.save')?.length; },
    });
  });
  const all = parts({ page, ...p, E: process.env });
  for (const a of args) { const [k, ...r] = a.split(':'); if (!all[k]) { console.log('no part', k); continue; } await all[k](...r); }
  p.done();
};

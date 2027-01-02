// Getting him out, as one run with one save: each part begins from the file that the one before it left, so that every chapter is saved, shut, and opened again.
// SAVE=/tmp/story.json SHOTS=... node tools/shot.mjs tools/prime-story.mjs start fray chalk ...   r:<part> is a part of prime-rising.mjs, in this game as it is. (KEEP=0 does not write the file; FROM=other.json reads another one)
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { play } from './lib/play.mjs';
import rising, { helpers } from './prime-rising.mjs';
export default async (page, shot, base, args) => {
  const E = process.env, file = E.SAVE ?? '/tmp/story.json', from = E.FROM ?? file, had = args[0] !== 'start' && existsSync(from) ? readFileSync(from, 'utf8') : null;
  if (had) await page.addInitScript((t) => { try { localStorage.setItem('andromeda.save', t); Object.defineProperty(window, '__had', { value: true }); } catch { /* not a page */ } }, had);
  const { go, look, ok, done } = await play(page, shot, base); await helpers(page);
  await page.evaluate(async () => {
    if (window.__had) { const raw = localStorage.getItem('andromeda.save'); void raw; }
    const { capitalStars } = await import('/src/universe/civ.ts'), { generateSystem } = await import('/src/universe/system.ts'), { reignOf } = await import('/src/game/capital/reign.ts'); window.STAR = capitalStars()[5].star; window.DEF = generateSystem(STAR).planets.find((p) => p.prime);
    Object.assign(window, {
      C: () => G.field.c, Rg: () => reignOf(G.field.c),
      hud: () => ({ toasts: toasts(), goal: goal()?.step ?? document.querySelector('.hud-goal')?.textContent ?? null, prompts: prompts(), banner: document.querySelector('.hud-banner.on')?.textContent ?? null }),
      // Everything that has been put on the screen since, by the second it came at.
      tape: () => { const c = G.field.c, L = (window.LOG = []), t0 = G.time, w = (k) => { const f = c[k]; if (!f || f.taped) return; c[k] = (...a) => { LOG.push(`${Math.round(G.time - t0)} ${k}: ${a.filter((q) => typeof q === 'string').join(' | ')}`); return f.apply(c, a); }; c[k].taped = true; }; ['say', 'announce', 'shout'].forEach(w); return true; },
      there: async (id, o) => { const r = await prime(id, o); window.R = reignOf(G.field.c); window.Q = null; await until(() => lay(), 20); return r; },
      // Whoever talks is answered with the first thing on the list, as somebody in a hurry does.
      hurry: async (n = 12) => { const o = []; for (let i = 0; i < n && G.talk.isOpen; i++) { o.push(line().slice(0, 90)); await tap('Digit1'); await run(0.3); } return o; },
      state: () => { const R = reignOf(G.field.c), t = T(); return { side: R.side, ch: t.ch, step: R.step(), end: R.end, loose: R.loose.length, hold: Math.round(R.hold), moons: R.s.moons, did: t.did, deeds: Object.keys(R.s.deeds).length, cr: cash() }; },
    });
  });
  const parts = (await import('./prime-story-parts.mjs')).default({ page, go, look, ok, E });
  for (const a of args.length ? args : ['state']) { const [p, ...r] = a.split(':'); if (p === 'r') { await rising(page, shot, base, [r.join(':')], { go, look, ok, done }); continue; } if (!parts[p]) { console.log('no part', p); continue; } await parts[p](...r); }
  if (E.KEEP !== '0') { const t = await page.evaluate(() => { if (G.talk.isOpen) G.talk.close?.(); G.persist(); return localStorage.getItem('andromeda.save'); }); writeFileSync(file, t); console.log('kept', t.length, JSON.stringify(await page.evaluate(() => state()).catch(() => null))); }
  done();
};

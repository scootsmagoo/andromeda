// The Big Table. Parts: far, in, ball, ramp, scoop, owner, lose, gear, play, cost. With none, all of them.
import { play } from './lib/play.mjs';
export default async (page, shot, base) => {
  const { go, look, ok, done } = await play(page, shot, base), want = process.argv.slice(3).filter((a) => /^[a-z]+$/.test(a)), on = (p) => !want.length || want.includes(p);
  await page.evaluate(() => {
    window.T = () => W; window.near = async (off = 30e3, dir) => { const r = await wild('pinball', off, dir); await run(0.5); return r; };
    /** From the plunger, into the machine, by L. */
    window.enter = async () => { const p = W.view.toWorld(3075, 900, 12500, new V()), q = W.view.toWorld(3075, -60, 6900, new V()); G.flight.place(p, q); G.flight.vel.set(0, 0, 0); await run(0.2); const pr = prompts(); await tap('KeyL'); await run(3); return { mode: W.mode, phase: W.rules.phase, pr, now: prompts(), goal: document.querySelector('.hud-goal')?.textContent }; };
    window.launch = async (k = 1.2) => { await until(() => W.rules.phase === 'lane' && W.sim.waiting && !W.shot, 12); await keep('Space', k); await run(1); };
    /** Somebody who can play, at the real keys. */
    window.hands = async (secs, stop) => { const { Bot } = await import('/src/game/wilds/pinball/bot.ts'), { Rng } = await import('/src/core/rng.ts').catch(() => ({})); const S = W.sim, real = S.flip.bind(S); let L = false, D = false, t = 0; const fake = Object.create(S, { flip: { value: (s, on) => { if (s === 0 && on !== L) G.input.fake('KeyA', (L = on)); if (s === 1 && on !== D) G.input.fake('KeyD', (D = on)); } }, plunge: { value: () => {} } }); const bot = new Bot(fake, Math.random, 1, () => W.rules.shotLit); while (t < secs && !(stop?.())) { bot.update(1 / 60); G.input.fake('Space', !!S.waiting && W.rules.phase === 'lane' && W.pull < 0.97 && !W.shot); await run(1 / 60, 1 / 60); t += 1 / 60; } G.input.fake('KeyA', false); G.input.fake('KeyD', false); G.input.fake('Space', false); return t; };
  });
  if (on('far')) {
    console.log(await go('go', () => near(200e3))); await look('far200'); await go('60', () => near(60e3)); await look('far60'); await go('22', () => near(22e3)); await look('far22');
    console.log(await go('lane', async () => { const p = W.view.toWorld(3075, 2500, 15000, new V()), q = W.view.toWorld(2000, 0, 3000, new V()); G.flight.place(p, q); await run(0.5); return [prompts(), document.querySelector('.hud-goal')?.textContent, F(W.gap(G.flight.pos)), F(W.limit(G.flight.pos))]; })); await look('lane');
  }
  if (on('in')) {
    await go('go', () => near(30e3)); console.log(await go('half in', async () => { const p = W.view.toWorld(3075, 900, 12500, new V()), q = W.view.toWorld(3075, -60, 6900, new V()); G.flight.place(p, q); await run(0.2); await tap('KeyL'); await run(1); return W.mode; })); await look('board'); await go('t', () => run(2.4)); console.log(await go('state', () => [W.mode, W.rules.phase, prompts(), document.querySelector('.hud-goal')?.textContent])); await look('waiting');
    await go('launch', () => launch()); await go('play', () => hands(4)); await look('play1'); console.log(await go('play', async () => { await hands(14); return [W.rules.score, W.rules.ball, W.rules.phase]; })); await look('play2');
  }
  if (on('ball')) { await go('go', async () => { await near(30e3); await enter(); await tap('KeyV'); }); await look('ball0'); await go('l', () => launch()); await go('p', () => hands(3)); await look('ball1'); await go('p', () => hands(3)); await look('ball2'); await go('v', () => tap('KeyV')); }
  if (on('ramp')) { console.log(await go('ramp', async () => { await near(30e3); await enter(); await launch(); const b = W.rules.mine; W.shot = null; b.x = -1050; b.z = 200; b.way = -1; b.lvl = 0; return [await hands(60, () => W.shot?.kind === 'ramp' && W.shot.t > 0.7), W.shot?.kind]; })); await look('ramp'); }
  if (on('scoop')) { console.log(await go('scoop', async () => { await near(30e3); await enter(); await launch(); return [await hands(90, () => W.shot?.kind === 'scoop'), W.shot?.kind]; })); await look('scoop0'); await go('s', () => run(0.8)); await look('scoop1'); await go('s', () => run(0.9)); await look('scoop2'); console.log(await go('after', async () => { await run(2.5); return [W.rules.chapter, W.rules.phase, W.dots.busy, W.rules.goal()]; })); await look('mode'); }
  if (on('owner')) {
    console.log(await go('owner', async () => { await near(30e3); await enter(); await launch(); W.rules.done.fill?.(true); return [Object.keys(W.rules)]; })); console.log(await go('start', async () => { W.rules.startOwner?.(); await run(1.6); return [W.rules.owner, W.shot?.kind, W.view.owner.here]; })); await look('owner1'); await go('s', () => run(1.8)); await look('owner2'); await go('s', () => run(3)); await look('owner3');
  }
  if (on('lose')) { console.log(await go('lose', async () => { await near(30e3); await enter(); await launch(); await until(() => W.rules.saver <= 0, 40, () => { const b = W.rules.mine; if (b && !b.held) { b.x = 0; b.z = 0; b.vx = b.vz = 0; } }); const b = W.rules.mine; b.x = 275; b.z = 5600; b.vz = 3000; await until(() => W.shot?.kind === 'lost', 5); await run(0.9); return [W.shot?.kind, W.rules.phase, W.rules.ball]; })); await look('lost1'); await go('s', () => run(1)); await look('lost2');
    console.log(await go('over', async () => { for (let i = 0; i < 3 && W.mode === 'play'; i++) { await launch(); W.rules.saver = 0; const b = W.rules.mine; if (b) { b.lane = false; b.x = 275; b.z = 5600; b.vx = 0; b.vz = 3000; } await run(9); } return [W.mode, F(WC.far), prompts(), toasts(), document.querySelector('.hud-goal')?.textContent, WC.group.visible]; })); await look('over'); console.log(await go('again', async () => { await tap('KeyL'); await run(3); return [W.mode, W.rules.ball]; })); }
  done();
};

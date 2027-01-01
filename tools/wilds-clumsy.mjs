// Four of the wild things as somebody who has never flown sees and plays them: a slow, shaky hand on the real stick. Args: which one, which part, and a name for the pictures. Parts: first (arriving, hands off), then each thing's own.
import { play } from './lib/play.mjs';
/** Helpers in the page: `want(p)` has the hand on the stick try to point at p, half a second late and a little off. */
export const clumsy = (page) => page.evaluate(() => {
  const late = [], X = new V(), q = G.flight.quat.clone(); let wob = 0;
  window.LOG = []; window.T0 = G.time; const at = () => F(G.time - T0, 1), wrap = (o, k, f) => { const was = o[k].bind(o); o[k] = (...a) => { LOG.push(`${at()} ${f(...a)}`); return was(...a); }; };
  wrap(G.combat, 'say', (a, b) => `. ${a}${b ? ` / ${b}` : ''}`); wrap(WC, 'shout', (a, b) => `${a}: ${b}`); wrap(WC, 'pay', (a, b) => `+${a} ${b}`); wrap(WC, 'announce', (...a) => `!! ${a.join(' / ')}`); wrap(WC, 'say', (...a) => `: ${a.join(' / ')}`); wrap(WC, 'put', () => 'PUT'); wrap(WC, 'finish', () => 'FINISH');
  let goal = ''; window.watch = () => { const g = Object.values(W.goal?.() ?? {}).join(' | '); const h = g.replace(/\d+/g, '#'); if (h !== goal) { goal = h; LOG.push(`${at()} GOAL ${g}`); } };
  window.log = () => { const l = LOG; LOG = []; return l; }; window.key = (c, d) => G.input.fake(c, d);
  window.hands = { lag: 0.4, off: 0.05 };
  window.want = (p) => { watch(); const f = G.flight; late.push(p ? p.clone() : null); const n = Math.round(hands.lag * 30); while (late.length > n + 1) late.shift(); const o = late[0]; if (!o) { G.input.stick.x = G.input.stick.y = 0; return 9; }
    X.copy(o).sub(f.pos).applyQuaternion(q.copy(f.quat).invert()); const l = X.length() || 1; X.divideScalar(l); wob += 1 / 30; let yaw = Math.atan2(X.x, -X.z), pit = Math.asin(Math.max(-1, Math.min(1, X.y))); const a = Math.hypot(yaw, pit); yaw += Math.sin(wob * 1.7) * hands.off; pit += Math.cos(wob * 1.3) * hands.off; const c = (v) => Math.max(-1, Math.min(1, v * 1.8)); G.input.stick.x = c(yaw); G.input.stick.y = window.PITCH * c(pit); return a; };
  window.PITCH = -1; window.mark = (k) => (W.sights?.() ?? []).find((s) => s.key.startsWith(k) || s.label.startsWith(k));
  window.home = () => { const s = (W.sights?.() ?? []).find((s) => s.edge) ?? (W.sights?.() ?? [])[0]; return s ? s.pos : WC.at; };
  window.now = () => ({ t: at(), goal: Object.values(W.goal?.() ?? {}).join(' | '), hull: F(G.deals.fitout.hull), sh: F(G.combat.shield, 0), v: F(G.flight.speed, 0), far: F(WC.far / 1e3, 1), marks: (W.sights?.() ?? []).slice(0, 8).map((s) => `${s.label}@${F(s.pos.distanceTo(G.flight.pos) / 1e3, 1)}`), prompts: prompts() });
});
export default async (page, shot, base, args) => {
  const { go, look, ok, done } = await play(page, shot, base), [id, part = 'first', tag = ''] = args, n = (s) => `${id}-${tag}${s}`;
  const flow = async (name, fn, arg) => { const r = await go(name, fn, arg); for (const l of await page.evaluate(() => window.log?.() ?? [])) console.log('     ', l); return r; };
  await go('arrive', async (id) => { const o = G.talk.open.bind(G.talk); G.talk.open = (v) => { if (v.name !== 'Wren Ottoline') o(v); }; return wild(id); }, id); await clumsy(page);
  if (part === 'first') { await look(n('0')); await flow('hands off', async () => { await run(5, 1 / 30, watch); return now(); }); await look(n('5')); await flow('ahead', async () => { key('KeyW', true); await run(10, 1 / 30, () => want(home())); return now(); }); await look(n('15')); await flow('on', async () => { await run(15, 1 / 30, () => want(home())); return now(); }); await look(n('30')); }
  /** The same hand plays it from start to finish, by nothing but what the screen says. Ends at `over` or when time is up. SECS of it; PICS=1 takes a picture at every new goal. */
  if (part === 'play') {
    await page.evaluate(() => {
      const held = new Set(), hold = (k, on) => { if (on === held.has(k)) return; on ? held.add(k) : held.delete(k); key(k, on); }; window.hold = hold; let think = 0, pressed = 0; window.DEATHS = 0;
      /** Throttle that a person would use: full, until close. */
      const go = (p, near, stop) => { const d = p.distanceTo(G.flight.pos), a = want(p); hold('KeyW', d > near && a < 1.2); hold('KeyS', d < stop || (a > 1.3 && G.flight.throttle > 0.4)); return [d, a]; };
      const shoot = (o) => { const d = o.pos.distanceTo(G.flight.pos), p = o.pos.clone().addScaledVector(o.vel ?? new V(), d / 2400); const [, a] = go(p, 900, 450); hold('Mouse0', a < 0.14 && d < 2600); };
      const press = (k, every = 1.2) => { if (G.time - pressed < every) return; pressed = G.time; key(k, true); setTimeout(() => 0); think = k; };
      window.go_ = go; window.shoot_ = shoot; window.press_ = press;
      window.frame = (id) => { if (think) { key(think, false); think = 0; } watch(); if (G.mode === 'dead') { DEATHS++; hold('Mouse0', false); return; }
        if (G.talk.isOpen) { hold('KeyW', false); hold('Mouse0', false); press('Digit1', 2.2); return; } window.BRAIN[id](); };
      const foe = () => (W.foes?.() ?? []).filter((f) => f.hull > 0).concat(WC.foes.filter((f) => f.hostile && f.hull > 0)).sort((a, b) => a.pos.distanceTo(G.flight.pos) - b.pos.distanceTo(G.flight.pos))[0];
      window.foe = foe;
      window.BRAIN = {
        whales: () => { const m = W.sights()[0], f = foe(), act = W.act?.(); if (W.film) { hold('Mouse0', false); return; } if (W.stage === 'song' && W.herd.singer.near < 1600) { hold('Mouse0', false); want(W.herd.singer.w.pos.clone().addScaledVector(W.herd.singer.w.dir, 3000)); hold('KeyW', G.flight.throttle < 0.6); if (W.song.yours) { const k = Math.random() < 0.1 ? 'KeyL' : m && { Space: 'Space', L: 'KeyL', C: 'KeyC' }[m.label]; if (k) press(k, 0.9); } return; }
          if (act && W.stage !== 'song' && Math.random() < 0.05) press('KeyL', 3); if (f && f.pos.distanceTo(G.flight.pos) < 6000) return shoot(f); hold('Mouse0', false); if (m) return void go(m.pos, 300, 0); want(W.herd.singer.w.pos.clone().addScaledVector(W.herd.singer.w.dir, 1500)); hold('KeyW', G.flight.throttle < 0.9); },
        belt: () => { const m = W.sights()[0], act = W.act?.(), t = W.goal()?.title ?? ''; const f = foe(); if (f && f.pos.distanceTo(G.flight.pos) < 2600) return shoot(f); if (W.run.state !== 'out') { const h = W.hollow, w = W.run.where, R = w.back ? h.back : h.way, o = (v) => v.clone().add(h.at).add(WC.at); if (m && w.core) return void go(m.pos, 400, 0); const s = W.run.state === 'dash' ? w.s - 260 : w.s + 260; go(o(R.at(Math.max(0, Math.min(R.length, s)), new V())), 10, 0); hold('Mouse0', !!f); return; }
          if (act && !WC.hasHere('told')) { press('KeyL', 3); return; } hold('Mouse0', false); if (!m) { want(WC.at); hold('KeyW', true); return; } if (m.key === 'belt:lode') { const q = { pos: m.pos }; return shoot(q); } const d = m.pos.distanceTo(G.flight.pos); hold('ShiftLeft', d > 9000); go(m.pos, 200, 0); void t; },
        storm: () => { const S = W.sights(), act = W.act?.(), f = foe(); hold('Mouse0', false); if (act && Math.random() < 0.08) press('KeyL', 1.5); if (f && f.pos.distanceTo(G.flight.pos) < (W.r < 13 ? 9000 : 5000) && !(W.r < 13 && W.w.held === 0)) return shoot(f); const l = S.find((s) => s.key === 'storm-line'), rod = S.find((s) => s.key !== 'storm-line'), use = l && (W.w.held === 0 || W.rideS || !rod) ? l : rod ?? l; if (use) go(use.pos, 250, 0); else { want(G.flight.pos.clone().add(new V(0, 0, -1).applyQuaternion(G.flight.quat).multiplyScalar(1000))); hold('KeyW', G.flight.throttle < 0.7); } },
        deep: () => { const act = W.act?.(), S = W.sights(), f = foe(); hold('Mouse0', false); if (act && Math.random() < 0.08) press('KeyL', 2); if (f) return shoot(f); const m = S.find((s) => s.key === 'deep-rest') && W.tired > 0.55 ? S.find((s) => s.key === 'deep-rest') : S.find((s) => s.edge && s.key !== 'deep-town') ?? S[0]; if (W.pipe !== null && W.pipe < 800 && W.story.stage === 'cable') { const a = W.round + 0.12; const J = W.JETP(a); want(W.site.world(J, new V())); hold('KeyW', true); return; } if (m) go(m.pos, W.story.stage === 'dive' ? 1500 : 500, m.key === 'deep-town' ? 900 : 0); },
      };
    }); await page.evaluate(async () => { const { jetAt } = await import('/src/game/wilds/deep/plan.ts'); W.JETP = (a) => new V(...jetAt(a)); });
    const secs = +(process.env.SECS ?? 300), each = 15; let last = '', k = 0; if (process.env.SKIP) await go('skip', (c) => eval(c), process.env.SKIP);
    for (let t = 0; t < secs; t += each) { const r = await page.evaluate(async ([id, each]) => { await run(each, 1 / 30, () => frame(id)); return { ...now(), dead: DEATHS, over: WC.has('over'), log: log() }; }, [id, each]).catch((e) => ({ log: [`FAILED ${e.message.slice(0, 300)}`] })); for (const l of r.log) console.log('     ', l); console.log(`t${r.t} hull ${r.hull} sh ${r.sh} v ${r.v} far ${r.far} dead ${r.dead} [${r.marks}] ${r.goal}`); if (process.env.PICS && r.goal?.replace(/\d+/g, '') !== last) { last = r.goal?.replace(/\d+/g, ''); await look(n(`p${k++}`)); } if (r.over && !process.env.ON) break; }
  }
  // Places it might first be seen from: VIEWS is code for a list of [name, position, looking at], metres from its middle, or round the eye in the deep.
  if (part === 'views') for (const [i, v] of (await page.evaluate((c) => eval(c).map((q) => [q[0], [...q[1]], [...q[2]]]), process.env.VIEWS)).entries()) { void i; await go(v[0], async (v) => { const o = (q) => (W.site ? W.site.world(new V(...q), new V()) : new V(...q).add(WC.at)); G.flight.place(o(v[1]), o(v[2]), W.site?.up.clone()); G.flight.vel.set(0, 0, 0); G.flight.throttle = 0; G.chase.quat.copy(G.flight.quat); await run(0.6); return [W.alt]; }, v); await look(n(v[0])); }
  void ok; done();
};

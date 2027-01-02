// What the parts share: answers picked by their number keys, and walking up to things and pressing E, as a person would.
export const hands = (page) => page.evaluate(() => {
  window.said = () => { const t = G.talk ?? G.field.c.talk, v = t.view; return v ? { who: v.name, title: v.title, line: v.line, o: v.options.map((o) => o.label + (o.off ? ` [${o.off}]` : '')) } : null; };
  /** Presses the number of the first answer with this in it. */
  window.opt = async (w) => { const v = (G.talk ?? G.field.c.talk).view, i = v ? v.options.findIndex((o) => o.label.toLowerCase().includes(w.toLowerCase()) && !o.off) : -1; if (i < 0) return false; await tap(`Digit${i + 1}`); await run(0.15); return true; };
  /** In a room or out: stands a step off a point, looks at it and presses E. */
  window.use = async (x, y, z, fx, fz, hold) => { const W = G.walker, inn = !!G.field.inside, p = inn ? new V(fx, W.pos.y, fz) : await at(fx, 0, fz), t = inn ? new V(x, y, z) : await at(x, y, z); if (inn) { W.pos.copy(p); W.vel.set(0, 0, 0); } else stand(p, level(t.clone().sub(p), p)); face(t); await run(0.35); const pr = prompts(); if (hold) await keep('KeyE', hold); else await tap('KeyE'); await run(0.3); return pr; };
  window.bag = () => G.field.c.bag('prime-strip', () => ({})); window.cash = () => G.field.c.deals.p.credits; window.room = () => G.field.inside; window.kit = () => room()?.kit;
  window.into = async (n = 25) => { let t = false; for (let i = 0; i < 40 && !G.field.inside?.deck.ready; i++) { await new Promise((r) => setTimeout(r, 400)); t = await until((g) => g.field.inside?.deck.ready, n / 25); } await run(1); return [t, !!room()]; };
});

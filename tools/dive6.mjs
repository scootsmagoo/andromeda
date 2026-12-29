import { play } from './lib/play.mjs'; import { wet } from './lib/sea.mjs';
export default async (page, shot, base, args) => {
  const { go, look, ok, done } = await play(page, shot, base); await wet(page);
  const [type = 'terran', deep = 14, sun = 0.9, nth = 0] = args;
  await go('sea', ([type, deep, sun, nth]) => sea({ type, deep: +deep, sun: +sun, nth: +nth }), [type, deep, sun, nth]);
  await go('down', async () => { float(SPOT, Math.max(1, -B.heightAt(SPOT) - 3)); await run(14, 1 / 20); window.RF = g.field.layers.find((l) => l.looks); window.MN = g.field.layers.find((l) => l.lodes); const by = {}; for (const b of RF.cells) by[b.crop] = (by[b.crop] ?? 0) + 1; return [by, MN.up.size];
  });
  await go('fn', () => { window.stand = async (p, far, up1 = 0.4) => { const W = g.walker, u = p.clone().normalize(), away = W.pos.clone().sub(p); away.addScaledVector(u, -away.dot(u)).setLength(far); W.pos.copy(p).add(away).addScaledVector(u, up1); W.vel.set(0, 0, 0); const e = W.pos.clone().addScaledVector(u, 1.6), f = p.clone().addScaledVector(u, 0.3).sub(e).normalize(); W.pitch = Math.asin(f.dot(u)); W.fwd.copy(f.addScaledVector(u, -f.dot(u)).normalize()); await run(0.6); }; });
  for (const c of ['clam', 'sponge', 'grapes']) {
    const r = await go(c, async (c) => { const b = [...RF.cells].filter((b) => b.crop === c && b.full && b.body).sort((a, b) => a.pos.distanceTo(g.walker.pos) - b.pos.distanceTo(g.walker.pos))[0]; if (!b) return null; await stand(b.pos, 1.7); await run(0.8); return [document.querySelector('.hud').innerText.match(/(Reach|Cut the|Pick the).*/)?.[0], F(b.pos.distanceTo(g.walker.pos))]; }, c); if (!r) continue; await look(`reef-${c}`);
    const n = await go(c + ' take', async (c) => { const was = g.pack.count({ clam: 'pearl', sponge: 'sponge', grapes: 'seagrape' }[c]); await keep('KeyE', 1.6); return g.pack.count({ clam: 'pearl', sponge: 'sponge', grapes: 'seagrape' }[c]) - was; }, c); ok(`took ${c}`, n > 0); await look(`reef-${c}2`);
  }
  const lode = await go('ore', async () => { let l = null; for (let k = 0; k < 40 && !l; k++) { l = [...MN.up.values()].filter((l) => l.slot.pos.length() < B.def.radius - 3).sort((a, b) => a.slot.pos.distanceTo(g.walker.pos) - b.slot.pos.distanceTo(g.walker.pos))[0]; if (!l) { const a = k * 2.4, d = SPOT.clone().multiplyScalar(B.def.radius).addScaledVector(g.walker.fwd, Math.cos(a) * 300 * Math.sqrt(k + 1)).addScaledVector(g.walker.fwd.clone().cross(SPOT), Math.sin(a) * 300 * Math.sqrt(k + 1)).normalize(), h = B.heightAt(d); if (h > -5 || h < -60) continue; float(d, -h - 4); await run(3, 1 / 15); } } if (!l) return null; await stand(l.slot.pos, 3.4, 0.5); await run(2); return [l.spec.ore, l.spec.form, F(l.slot.pos.length() - B.def.radius), state()]; });
  if (lode) { await look('reef-ore'); const r = await go('cut', async () => { const s0 = JSON.stringify(g.pack.save?.() ?? g.pack.items ?? ''); g.input.fake('Mouse0', true); await run(3.2); window.CUT = MN.cutter; return [MN.cutter.cutting, F(MN.cutter.heat)]; }); await look('reef-cut'); await go('-', () => g.input.fake('Mouse0', false)); ok('cuts', r[0] || r[1] > 0.2); }
  done();
};

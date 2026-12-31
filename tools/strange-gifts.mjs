// Lost property, from the player's side: the crossing itself, the nine powers, and the pages. `node tools/shot.mjs tools/strange-gifts.mjs <part> [part]`
// Parts: cross crossmany crossfoot | pinch seed whistle bob watch fork yawn twin key | page won cost
import { play } from './lib/play.mjs';
import { strange } from './strange.mjs';

const parts = {
  /** Everything a person might try from inside: pages, pause, travel, a fall. */
  async cross({ kit, go, look, ok }) {
    const s = await strange(kit, 'kitchen'); ok('at the door', !!s?.enter);
    await s.enter();
    const pages = await go('pages', async () => {
      const out = {};
      for (const [k, name] of [['KeyO', 'journal'], ['KeyN', 'places'], ['KeyB', 'work'], ['Tab', 'pack']]) { await tap(k); out[name] = G.desk.isOpen; G.closeDesk(); await run(0.1); }
      await tap('KeyM'); out.map = G.map.isOpen; out.said = toasts().at(-1); await tap('Escape'); out.paused = G.paused; G.setPaused(false); await run(0.1);
      G.openConsole(); out.console = G.console.isOpen; G.closeConsole(); await run(0.2);
      return { ...out, inside: !!R(), mode: G.mode };
    });
    ok('pages open, map refused, pause works', pages.journal && pages.places && pages.work && pages.pack && !pages.map && pages.paused && pages.console && pages.inside && pages.mode === 'foot');
    const fell = await go('knocked out', async () => { G.walker.pos.x += 3; const far = G.walker.pos.distanceTo(R().door.pos); for (let i = 0; i < 8 && !toasts().some((t) => /knocked out/.test(t)); i++) { G.armed.kit.hull = 0; G.fall(); await run(0.2); } return { far, now: G.walker.pos.distanceTo(R().door.pos), hull: G.armed.kit.hull, mode: G.mode, inside: !!R(), toasts: toasts() }; });
    ok('wakes at the door', fell.inside && fell.now < 1 && fell.mode === 'foot');
    const away = await go('travel from inside', async () => { await tap('KeyN'); const m = G.locals.marks.find((m) => m.station); G.desk.hooks?.go?.(m.key, 'appear') ?? G.travel(m.key, 'appear'); await run(1); return { mode: G.mode, inside: !!R(), berth: !!G.flight.berth, sealed: !!G.world.sealed, eye: G.world.eye }; });
    ok('left, and docked', away.mode === 'ship' && !away.inside && away.berth && !away.sealed && away.eye === null);
    const again = await go('warp from inside', async () => { const { strangeKey } = await import('/src/universe/strange.ts'); G.travel(strangeKey('kitchen'), 'appear'); for (let i = 0; i < 400 && !N()?.outside?.ready; i++) { await run(0.05); await new Promise((r) => setTimeout(r, 20)); } const f = G.flight, d = N().outside.door; f.pos.copy(d.pos); await run(0.05); f.pos.copy(d.pos); await tap('KeyL'); const inn = !!R(); G.save.strange.kitchen; const saved = JSON.parse(JSON.stringify(G.save)).strange; const m = G.locals.marks.find((m) => m.key[0] === 'c' || m.station); G.travel(m.key, 'warp'); await run(9); return { inn, saved, mode: G.mode, inside: !!R() }; });
    ok('warped out', again.inn && again.mode === 'ship' && !again.inside);
  },
  /** Twenty times in and out, and twenty times away and back; and flying straight at it. */
  async crossmany({ kit, go, look, ok }) {
    const s = await strange(kit, 'kitchen'); await s.enter();
    const l = await go('in and out twenty times', async () => {
      const M = () => { const i = G.world.renderer.info; return [i.memory.geometries, i.memory.textures, i.programs.length]; }, seen = [];
      const inn = async () => { for (let i = 0; i < 200 && !N()?.outside?.ready; i++) { await run(0.05); await new Promise((r) => setTimeout(r, 10)); } G.flight.pos.copy(N().outside.door.pos); await tap('KeyL'); await until(() => R()?.ready, 20); await see(); };
      for (let k = 0; k < 20; k++) { G.crossBack(); await see(); seen.push(M()); await inn(); }
      return { all: seen.map((x) => x.slice(0, 2).join('/')).join(' '), first: seen[2], last: seen.at(-1), kids: G.world.scene.children.length, fx: G.world.fx.children.length };
    });
    ok('nothing leaked', l.last[0] - l.first[0] <= 2 && l.last[1] - l.first[1] <= 2);
    const w = await go('away and back twenty times', async () => {
      const { strangeKey } = await import('/src/universe/strange.ts'), M = () => { const i = G.world.renderer.info; return [i.memory.geometries, i.memory.textures]; }, st = G.locals.marks.find((m) => m.station).key, seen = [];
      for (let k = 0; k < 20; k++) { G.travel(st, 'appear'); await run(0.2); G.travel(strangeKey('kitchen'), 'appear'); for (let i = 0; i < 100 && !N()?.outside?.ready; i++) { await run(0.05); await new Promise((r) => setTimeout(r, 10)); } await see(); seen.push(M()); }
      return { all: seen.map((x) => x.join('/')).join(' '), first: seen[2], mid: seen[10], last: seen.at(-1), near: !!N(), far: F(G.flight.pos.distanceTo(N().mark.pos), 0) };
    });
    ok('nothing leaked by leaving', w.last[0] - w.mid[0] <= 5 && w.last[1] - w.first[1] <= 4);
  },
};
export default async (page, shot, base, args) => {
  const kit = await play(page, shot, base), { go, look, ok, done } = kit;
  for (const p of args.length ? args : ['cross']) { console.log(`-- ${p}`); await parts[p]({ kit, page, go, look, ok, shot }); }
  done();
};

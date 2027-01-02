// The rooms aboard a death star, one after another: tools/shot.mjs tools/evil.mjs [part...]
//   bridge   everybody at a post of their own, the desks, the table, the chair
//   decks    every lift stop: who is there, and a picture
import { play } from './lib/play.mjs';
export default async (page, shot, base, args) => {
  const { go, look, ok, done } = await play(page, shot, base), want = (p) => !args.length || args.includes(p);
  await go('begin', async () => { G.cheats.run('deathstar bridge'); await until((g) => g.mode === 'helm', 30); await run(1); await tap('KeyE'); await run(1); await until(() => G.command.ship.complete, 60); return 1; });
  const ride = (n) => go(n, async (n) => { const s = G.command.ship; G.ride(s.lifts.find((q) => q.name === n)); await run(1); for (let i = 0; i < 40 && !G.locals.people.crowd.figures.ready; i++) await new Promise((r) => setTimeout(r, 250)); await run(1); const S = G.locals.people.souls; return { people: S.length, strangers: S.filter((q) => q.who < 1e6).length, posts: S.filter((q) => q.path.post).length, lost: S.filter((q) => q.path.post && !q.live).length, doubled: S.length - new Set(S.filter((q) => q.path.post).map((q) => q.path)).size - S.filter((q) => !q.path.post).length }; }, n);
  const fine = (n, r) => ok(`${n}: only soldiers, one to a post, all with a floor under them`, r && r.people > 8 && !r.strangers && !r.doubled && !r.lost);
  if (want('bridge')) {
    fine('bridge', await ride('Bridge')); await look('bridge');
    const to = (n, p, d) => go(n, async ([p, d]) => { const s = G.command.ship, V = G.walker.pos.constructor; G.walker.enter(s.toWorld(new V(p[0], p[1] + 300, p[2] + 282), new V()), new V(...d).applyQuaternion(s.quat)); await run(1.2); return 0; }, [p, d]);
    await to('arm', [0.6, 3.6, -3], [0, 0, -1]); await look('bridge-chair');
    await go('eyes', async () => { await tap('KeyV'); await run(0.5); return 0; });
    await to('admiral', [1.2, 3.6, -8.2], [0.3, 0, 1]); await look('bridge-admiral');
    await to('great gun', [-16.6, 3.6, 4.4], [-0.7, 0.05, 0.7]); await look('bridge-gunnery');
    await to('table', [3.4, 3.6, 4.2], [-0.5, 0.1, 1]); await look('bridge-table');
    await to('pit', [4.2, 0, -14.2], [0.8, -0.1, 0.75]); await look('bridge-pit');
    await to('over', [3, 3.6, -5], [0.9, -0.35, -0.75]); await look('bridge-over');
    await go('back', async () => { await tap('KeyV'); return 0; });
  }
  if (want('decks')) for (const n of ['Hangar', 'Promenade', 'Main Street', 'Street end', 'Quarters', 'Garden', 'Engine room']) { fine(n, await ride(n)); await look(n.toLowerCase().replace(' ', '-')); }
  if (want('decks')) for (const [n, p, d] of [['black-mile', [0, 0, -130], [0, 0.06, -1]], ['mess', [-15, 0, -168], [-1, 0, 0.05]], ['war-college', [16, 0, -154], [1, 0, 0]]]) {
    await go(n, async ([p, d]) => { const s = G.command.ship, V = G.walker.pos.constructor; if (s.zone !== 'decks') { G.ride(s.lifts.find((q) => q.name === 'Main Street')); await run(1); } G.walker.enter(s.toWorld(new V(p[0], p[1] - 140, p[2] + 150), new V()), new V(...d).applyQuaternion(s.quat)); await run(1.2); return 0; }, [p, d]); await look(n);
  }
  done();
};

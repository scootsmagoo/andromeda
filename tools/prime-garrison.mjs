// The Garrison on Venar Prime. SHOTS=shots node tools/shot.mjs tools/prime-garrison.mjs [part ...]. SUN=0.55 day, 0 dusk, -0.4 night. VIEW=wide,in picks pictures.
// Parts: prison barracks school armoury walkers (pictures of each)
import { play } from './lib/play.mjs';
export default async (page, shot, base, args) => {
  const { go, look, ok, done } = await play(page, shot, base), part = (p) => !args.length || args.includes(p), sun = +(process.env.SUN ?? 0.55), tail = sun < -0.1 ? '-night' : sun < 0.3 ? '-dusk' : '';
  await page.evaluate(async () => {
    const { lookQuat } = await import('/src/game/flight.ts');
    /** The eye anywhere, planet axes, looking at a point; `null` gives it back to the walker. */
    window.eye = (from, to, fov = 55) => { const W = G.walker; if (!from) { delete W.camera; return; } W.camera = (p, q) => { const b = W.on.body, u = from.clone().normalize().applyQuaternion(b.quat); p.copy(from).applyQuaternion(b.quat).add(b.pos); lookQuat(to.clone().sub(from).normalize().applyQuaternion(b.quat), u, q); G.world.camera.fov = fov; G.world.camera.updateProjectionMatrix(); }; };
    window.bare = (on = true) => { document.querySelectorAll('[class^=hud],.minimap,canvas.map').forEach((e) => (e.style.visibility = on ? 'hidden' : '')); G.save.third = G.walker.third = false; };
    window.opts = () => G.talk.isOpen ? [document.querySelector('.talk-line')?.textContent, ...[...document.querySelectorAll('.talk ol button')].map((b) => (b.disabled ? '(off) ' : '') + [...b.children].map((e) => e.textContent).join(' | '))] : null;
    window.pick = async (re) => { const b = [...document.querySelectorAll('.talk ol button')].findIndex((q) => re.test(q.textContent)); if (b < 0) return 'no such option: ' + JSON.stringify(opts()); await tap(`Digit${b + 1}`); await run(0.2); return opts(); };
    window.pm = (x, y, z) => P.seat.global(x, y, z, new V());
    /** Puts the feet at patch metres, on whatever floor there is, looking at a spot. */
    window.put = async (x, z, tx, tz, y = null) => { const p = pm(x, y ?? 0, z), t = pm(tx, y ?? 0, tz); stand(p, level(t.clone().sub(p), p)); const on = G.walker.on; G.walker.pos.setLength(p.length() + (y === null ? 1.2 : 0.3)); const f = on.floor(G.walker.pos); if (Number.isFinite(f)) on.setHeight(G.walker.pos, f + 0.05); await run(0.3); };
    window.near = async (name) => { const p = P.who.find((q) => q.name === name); if (!p) return 'nobody called ' + name; const s = p.soul; await put(s.pos.x + s.face.x * 1.7, s.pos.z + s.face.z * 1.7, s.pos.x, s.pos.z, s.pos.y); face(pm(s.pos.x, s.pos.y + 1.4, s.pos.z)); await run(0.2); return prompts(); };
    window.talkTo = async (name) => { const s = await near(name); await tap('KeyE'); await run(0.2); return [s, opts()]; };
  });
  const VIEWS = {
    prison: [['far', [150, 46, 230], [0, 72, -40], 58], ['wide', [58, 5, 96], [-6, 46, -20], 76], ['gate', [20, 2.2, 78], [-3, 7, 40], 66], ['yard', [-50, 4, 40], [10, 5, 5], 70], ['queue', [30, 2.4, 60], [6, 1.5, 56], 64]],
    barracks: [['far', [-120, 50, 190], [0, 24, -40], 58], ['wide', [62, 6, 92], [-14, 20, -30], 74], ['parade', [-10, 3, 60], [-30, 10, -50], 70], ['pitch', [50, 4, 40], [20, 4, -20], 70], ['bar', [36, 2.4, 82], [48, 2, 66], 64]],
    school: [['far', [130, 40, 200], [0, 30, -40], 58], ['wide', [-66, 7, 92], [14, 26, -40], 74], ['range', [-36, 3, 52], [-36, 2, -20], 66], ['course', [70, 5, 40], [20, 6, -30], 70], ['top', [30, 62, -20], [40, 55, -50], 70]],
    armoury: [['far', [140, 60, 190], [0, 28, -50], 58], ['wide', [-60, 8, 94], [6, 26, -50], 74], ['gate', [-22, 2.6, 66], [-10, 8, 0], 68], ['gallery', [-60, 17.6, -46], [10, 20, -52], 70], ['yard', [50, 5, 30], [-20, 5, -20], 70]],
    walkers: [['far', [-150, 60, 210], [0, 50, -30], 58], ['wide', [66, 5, 96], [-8, 42, -30], 78], ['sheds', [4, 4, 14], [-4, 10, -40], 70], ['yard', [-60, 6, 52], [20, 4, 0], 70]],
  };
  for (const [id, views] of Object.entries(VIEWS)) if (part(id)) { await go(id, async ([id, sun]) => { const r = await prime(id, { sun, back: 84 }); bare(); await run(2.5); return r; }, [id, sun]); const only = process.env.VIEW?.split(','); for (const [n, f, t, fov] of views) { if (only && !only.includes(n)) continue; await go(n, async ([f, t, fov]) => { stand(await at(Math.max(-82, Math.min(82, f[0])), 0, Math.min(90, f[2])), new V(1, 0, 0)); eye(await at(...f), await at(...t), fov); await run(1.2); }, [f, t, fov]); await look(`${id}-${n}${tail}`); } }
  done();
};

// Puts somebody down anywhere at all on a world and lets them walk. `T=100 shot.sh <port> tools/wander.mjs <type>[:nth[:seed]] [...]`
// SECS= seconds to walk, SUN= how high the sun (sine), SHOT= seconds between pictures. Says what one is offered, told, and passes on the way.
import { play } from './lib/play.mjs';
export default async (page, shot, base, args) => {
  const SECS = +(process.env.SECS ?? 300), SHOT = +(process.env.SHOT ?? 100), SUN = process.env.SUN ?? '0.5'; let n = 0;
  for (const arg of args?.length ? args : ['terran']) {
    const { go, look, ok, done } = await play(page, shot, base), [type, nth = '0', seed = '1'] = arg.split(':'), tag = arg.replace(/:/g, '-') + (process.env.TAG ?? '');
    if (!process.env.HUD) await page.addStyleTag({ content: '.hud, .hud-root, #hud, [class^="hud"] { opacity: 0 !important; }' });
    const r = await go(arg, async ([type, nth, seed, sun]) => {
      const { generateSystem } = await import('/src/universe/system.ts'), { starsNear } = await import('/src/universe/galaxy.ts'), { explorable } = await import('/src/universe/sites.ts'), w = G.world, moon = type === 'moon'; let n = nth, got = null;
      for (const s of [w.sys.star, ...starsNear(w.sys.star.pos, 60)]) { const i = generateSystem(s).planets.findIndex((d) => explorable(d) && (moon ? d.parent >= 0 && !d.atmosphere : d.type === type) && !(n-- > 0)); if (i >= 0) { got = [s, i]; break; } } if (!got) return null;
      const [s, i] = got; if (w.sys.star.seed !== s.seed) G.arrive(s, i); await run(0.5); const b = w.planets[i], R = b.def.radius, T = b.terrain; window.B = b; let q = seed * 7919 + 13; const r = () => (q = (q * 16807) % 2147483647) / 2147483647; for (let k = 0; k < 9; k++) r();
      let d = null; for (let k = 0; k < 900 && !d; k++) { const y = r() * 1.5 - 0.75, a = r() * 6.283, z = Math.sqrt(1 - y * y), v = new V(Math.cos(a) * z, y, Math.sin(a) * z), h = T.height(v.x, v.y, v.z); if (((b.def.ocean || type === 'molten') && h < 4) || T.cityAt(v.x, v.y, v.z, 2)) continue; const e = T.height(v.x + 20 / R, v.y, v.z) - h, f = T.height(v.x, v.y, v.z + 20 / R) - h; if (Math.hypot(e, f) > 9) continue; d = v; } if (!d) return null;
      hour(b, d, sun); const h = b.heightAt(d); G.put({ key: `f${i}:flora`, name: 'Open country', kind: '', pos: d.clone().multiplyScalar(R).applyQuaternion(b.quat).add(b.pos), radius: 0, body: b, city: { index: -1, wild: true, seed: 1, name: 'x', faction: -1, radius: 120, dome: false, x: d.x, y: d.y, z: d.z, h } }, true);
      await until(() => G.flight.mode === 'landed', 90); if (G.talk.isOpen) await tap('Escape'); await tap('KeyE'); await until(() => G.mode === 'foot', 12); if (!G.walker) return [G.mode, G.flight.mode]; G.armed.kit.safe = true;
      stand(G.walker.pos.clone().addScaledVector(level(new V(0.7, 0.2, 0.9), G.walker.pos), 30), level(new V(0.7, 0.2, 0.9), G.walker.pos)); await run(3);
      window.LOG = { said: new Set(), offer: {}, beasts: {}, steps: 0 }; const TO = (t) => t.replace(/\s+/g, ' ').slice(0, 110);
      window.note = () => { for (const t of toasts()) LOG.said.add(TO(t)); for (const e of document.querySelectorAll('.hud-banner.on')) LOG.said.add('# ' + TO(e.textContent)); const p = prompts(); if (p) LOG.offer[TO(p)] = (LOG.offer[TO(p)] ?? 0) + 1; for (const S of b.life?.species ?? b.life?.list ?? []) { const id = S.def?.id ?? S.id ?? S.name; for (const c of S.list ?? S.all ?? []) if (c.p && c.p.distanceTo(G.walker.pos) < 70) LOG.beasts[id] = (LOG.beasts[id] ?? 0) + 1; } };
      return { world: b.def.name, h: F(h), g: F(b.def.gravity), ocean: !!b.def.ocean, steads: (G.outdoors?.steads?.() ?? []).map((q) => `${q.kind} ${Math.round(q.dir.distanceTo(d) * R)}`).slice(0, 6), life: Object.keys(b.life ?? {}).slice(0, 30) };
    }, [type, +nth, +seed, +SUN]);
    if (!r?.world) { ok('landed', false); continue; } await look(`${tag}-0`);
    for (let t = SHOT, k = 1; t <= SECS; t += SHOT, k++) {
      await go(`walked to ${t}`, async ([secs, k]) => {
        // As people do: forwards, now and then a little to one side, round what is in the way.
        const W = G.walker; if (!W) return G.mode; const from = W.pos.clone(); G.input.fake('KeyW', true); G.input.fake('ShiftLeft', true); let was = W.pos.clone();
        for (let t = 0; t < secs && G.walker; t += 2) { await run(2, 1 / 20); note(); const u = W.pos.clone().normalize(), moved = W.pos.distanceTo(was); was = W.pos.clone(); W.fwd.applyAxisAngle(u, moved < 3 ? 1.3 : Math.sin(t * 0.7 + k) * 0.18); W.pitch = 0; } G.input.fake('KeyW', false); G.input.fake('ShiftLeft', false); await run(1); if (k % 2) { G.walker.third = G.save.third = false; W.pitch = -0.02; } else G.walker.third = G.save.third = true; await run(0.3);
        const o = { far: F(W.pos.distanceTo(from), 0), h: F(W.pos.length() - B.def.radius, 0), hull: F(G.armed.kit.hull, 0), said: [...LOG.said], offer: LOG.offer, beasts: LOG.beasts }; LOG.said.clear(); LOG.offer = {}; LOG.beasts = {}; return o;
      }, [SHOT, k]); await look(`${tag}-${k}`);
    }
    if (process.env.ROUND) for (let k = 1; k < 4; k++) { await go('round', async () => { const W = G.walker; W.fwd.applyAxisAngle(W.pos.clone().normalize(), 1.57); await run(0.3); }); await look(`${tag}-r${k}`); }
    if (process.env.NIGHT) { await go('night', async () => { hour(B, G.walker.pos, -0.3); await run(3); }); await look(`${tag}-night`); }
    if (process.env.DUSK) { await go('dusk', async () => { hour(B, G.walker.pos, 0.04); await run(3); }); await look(`${tag}-dusk`); }
    done(); n++;
  }
};

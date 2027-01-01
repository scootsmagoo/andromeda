// The Low Lights of Venar Prime, played. SHOTS=shots node tools/shot.mjs tools/prime-lowlights.mjs look:velvet:-0.4:0,6,85:0,14,0 ...
import { play } from './lib/play.mjs';
export default async (page, shot, base, args) => {
  const { go, look, ok, done } = await play(page, shot, base);
  const bare = () => page.evaluate(() => { document.querySelectorAll('[class^=hud],.minimap,canvas.map').forEach((e) => (e.style.visibility = 'hidden')); G.save.third = G.walker.third = false; });
  const parts = {
    /** A picture: look:plot:sun:x,z:x,y,z[:name] from a pair of feet, or from x,y,z of the air when three numbers are given. */
    look: async (id, sun, from, to, name) => {
      const f = from.split(',').map(Number), t = to.split(',').map(Number);
      const r = await go(name ?? id, async ([id, sun, f, t]) => { if (window.S?.plot?.def.id !== id || window.lowSun !== sun || !G.walker) { const q = await prime(id, { sun }); window.lowSun = sun; window.lowQ = q; } const q = await at(...t);
        if (f.length === 2) { const p = await at(f[0], 0, f[1]); stand(p, level(q.clone().sub(p), p)); face(q); await run(1.5); }
        else { const p = await at(...f), W = G.walker, d = level(q.clone().sub(p), p); stand(p, d); W.pos.copy(p); face(q); W.vel.set(0, 0, 0); window.lowPin = p; }
        return lowQ; }, [id, +sun, f, t]); ok('on foot', r?.mode === 'foot'); await bare(); if (f.length === 3) await page.evaluate(() => { const W = G.walker, step = W.update; W.update = function (...a) { const r = step.apply(this, a); this.pos.copy(lowPin); this.vel.set(0, 0, 0); return r; }; }); await look(name ?? id); if (f.length === 3) await page.evaluate(() => { delete G.walker.update; });
    },
    /** Into a room by its own door, with the E key, and a picture `wait` seconds later: room:plot:door:wait[:x,y,z:x,y,z]. */
    room: async (id, door, wait, from, to, name) => {
      const r = await go(`${id}/${door}`, async ([id, door, wait, f, t]) => { if (!G.room && !G.field.inside) { if (window.S?.plot?.def.id !== id || !G.walker) await prime(id, { sun: -0.4 }); const D = P.spec.doors.find((d) => d.room === door), q = await at(D.x + Math.sin(D.a) * 2, 0, D.z + Math.cos(D.a) * 2), m = await at(D.x, 0, D.z); stand(q, level(m.clone().sub(q), q)); face(m); await run(0.5); window.lowPrompt = prompts(); await tap('KeyE'); await until(() => G.field.inside?.deck?.ready, 30); await run(0.5); }
        const R = G.field.inside; if (!R) return { prompt: window.lowPrompt, room: null }; await run(+wait, 1 / 20); if (f) { const W = G.walker; W.pos.set(...f); W.vel.set(0, 0, 0); const d = new V(t[0] - f[0], 0, t[2] - f[2]).normalize(); W.turnTo(d, Math.atan2(t[1] - f[1] - 1.66, Math.hypot(t[0] - f[0], t[2] - f[2]))); } return { prompt: window.lowPrompt, room: R.of.name, guests: R.guests.length, toasts: toasts() }; }, [id, door, wait, from && from.split(',').map(Number), to && to.split(',').map(Number)]); ok('inside', !!r?.room); await bare(); await look(name ?? `${door}-room`);
    },
  };
  for (const a of args) { const [k, ...q] = a.split(':'); await parts[k](...q); }
  done();
};

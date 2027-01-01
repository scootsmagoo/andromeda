// Settlements on bad worlds. Parts: look:<form>[:variant] (by day, dusk and night, from the gate, from above and in the middle), and plays further down.
import { play } from './lib/play.mjs';
const TYPE = { wells: 'desert', camp: 'desert', cliff: 'desert', glacier: 'ice', ribs: 'ice', canopy: 'toxic', silk: 'toxic', chains: 'molten', basalt: 'molten' };
export default async (page, shot, base, args) => {
  const { go, look, ok, done } = await play(page, shot, base);
  await page.evaluate(() => {
    /** Goes to one built in a given way; `more` for others like it on the same world. */
    window.form = async (id, type, more = 0, o = {}) => {
      const { FORMS, formOf } = await import('/src/universe/outland.ts'), l = FORMS[type]; let r = await stead('outland', { nth: 0, type, wait: 0.2, ...o }); const at = l.indexOf(formOf(type, G.near.body.def.seed, 0)), n = ((l.indexOf(id) - at + l.length) % l.length) + more * l.length; if (n) r = await stead('outland', { nth: n, type, wait: 0.2, ...o });
      const layer = G.field.layers.find((l) => l.up instanceof Map && l.makers); for (let i = 0; i < 200 && !window.P; i++) { await run(0.1); await new Promise((r) => setTimeout(r, 40)); window.P = layer.up.get(S.id)?.p ?? null; }
      for (let i = 0; i < 300 && !P.ready; i++) await run(0.1); await run(1.5); return { ...r, ready: P.ready, tris: Math.round((P.k.ni + P.soft.idx.length) / 3e3), boxes: P.S.boxes.length, slabs: P.S.slabs.length, folk: P.folk.all.length };
    };
    /** Stands at patch metres, looking at others. With a height, hangs there for the picture. */
    window.spot = async (x, z, tx, tz, ty = 2, up = null) => { const R = G.near.body; void R; const g = P.seat, y = up ?? P.level(x, z) + 0.1, p = g.global(x, y, z, new V()), t = g.global(tx, ty, tz, new V()); stand(p, level(t.clone().sub(p), p)); G.walker.pos.copy(p); face(t); if (up !== null) { G.walker.grounded = false; } else await run(0.3); };
    const st = document.createElement('style'); st.id = 'bare'; document.head.append(st); window.hud = (on) => { st.textContent = on ? '' : 'body * { visibility: hidden !important; } canvas.see { visibility: visible !important; }'; G.world.renderer.domElement.classList.add('see'); };
    window.free = (b) => { G.save.third = G.walker.third = b; };
  });
  for (const q of args?.length ? args : ['look:wells']) {
    const [part, a, b] = q.split(':');
    if (part === 'look') {
      const n = `${a}${b ?? ''}`, r = await go(q, async ([a, t, m]) => form(a, t, m), [a, TYPE[a], +(b ?? 0)]); ok(`${a} is up`, r?.ready); await page.evaluate(() => hud(false));
      await go('from above', async () => { free(false); const G0 = P.gate, l = Math.hypot(G0.x, G0.z) || 1; await spot((G0.x / l) * 78, (G0.z / l) * 78, 0, 0, 2, 26); const i = G.world.renderer.info; await see(); return { calls: i.render.calls, tris: Math.round(i.render.triangles / 1e3) }; }); await look(`${n}-above`);
      await go('gate', async () => { free(true); await spot(P.gate.x * 1.1, P.gate.z * 1.1, P.hearth.x, P.hearth.z); }); await look(`${n}-gate`);
      await go('middle', async () => { await spot(P.hearth.x * 1.0 - 9, P.hearth.z + 7, P.hearth.x + 3, P.hearth.z - 3, 3); return { toasts: toasts(), prompts: prompts() }; }); await look(`${n}-middle`);
      await go('night', async () => { hour(G.near.body, S.dir, -0.35); await run(3); free(false); const G0 = P.gate, l = Math.hypot(G0.x, G0.z) || 1; await spot((G0.x / l) * 70, (G0.z / l) * 70, 0, 0, 3, 20); return F(P.hour, 1); }); await look(`${n}-night`);
      await go('night middle', async () => { free(true); hour(G.near.body, S.dir, -0.15); await run(40); await spot(P.hearth.x + 9, P.hearth.z + 6, P.hearth.x - 2, P.hearth.z - 3, 2.4); return F(P.hour, 1); }); await look(`${n}-evening`);
    }
  }
  done();
};

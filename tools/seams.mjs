// Where one piece of a world meets the next: office (the harbour office sells the real sailings and boats), yards (the carriers' yard against each kind of home), crowd (what the busiest spots cost).
import { play } from './lib/play.mjs';
const HOMES = ['village', 'outland', 'harbour', 'moonbase'];
export default async (page, shot, base, args) => {
  const { go, look, ok, done } = await play(page, shot, base), parts = args?.length ? args : ['office', 'yards'], want = (q) => parts.includes(q);
  if (want('office')) {
    const r = await go('office', async () => { await stead('harbour', { nth: 1 }); const P = () => G.field.layers.find((l) => l.up instanceof Map && l.makers)?.up.get(S.id)?.p; await until(() => P()?.tales && P()?.crew?.folk, 40); await run(6); for (let i = 0; i < 60; i++) { await run(0.2); await new Promise((q) => setTimeout(q, 40)); } const p = P(); window.P = p; p.crew.board(); const opts = (G.talk?.now ?? G.field.c.talk.now ?? G.talk)?.options?.map((o) => `${o.label} | ${o.note ?? ''} | ${o.off ?? ''}`); return { opts, roofed: G.field.roofed, amid: G.field.amid, body: document.body.innerText.slice(-700) }; });
    ok('the office knows the sailings', /Passage to/.test(r.body), r.body.slice(0, 20)); ok('and the boats', /boat of my own/.test(r.body));  await look('office');
  }
  if (want('yards')) for (const k of HOMES.filter((h) => !parts.some((q) => HOMES.includes(q)) || want(h))) { const r = await go(`${k} and its yard`, async (k) => { await stead(k, { nth: 0, back: 260 }); await run(8); for (let i = 0; i < 40; i++) { await run(0.2); await new Promise((q) => setTimeout(q, 40)); } const W = G.walker; const eye = await at(0, 90, 230), mid = await at(0, 0, 0); W.pos.copy(eye); face(mid); W.vel.set(0, 0, 0); await see(); return S.name; }, k); void r; await look(`yard-${k}`); }
  done();
};

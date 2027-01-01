// Lives on a world as somebody does who has read nothing. Parts: `tour:<kind>:<from>:<count>` pictures of many, `day:<kind>:<nth>`.
import { play } from './lib/play.mjs';
export default async (page, shot, base, args) => {
  const { go, look, ok, done } = await play(page, shot, base);
  await page.evaluate(async () => {
    for (const k of ['village', 'outland', 'moonbase']) await import(`/src/game/steads/${k}/index.ts`); await import('/src/game/steads/layers/home/index.ts');
    window.home = () => G.field.layers.flatMap((l) => l.on ?? []).find((l) => l.ties && l.album);
    window.saying = () => G.talk.isOpen ? document.querySelector('.talk')?.innerText.replace(/\n+/g, ' | ') : '';
    window.pick = async (t) => { const l = [...document.querySelectorAll('.talk li')], i = typeof t === 'number' ? t : l.findIndex((e) => e.textContent.includes(t)); if (i < 0) return false; await tap(`Digit${i + 1}`); await run(0.15); return true; };
    window.hud = () => ({ p: prompts(), t: toasts(), b: document.querySelector('.hud-banner.on')?.textContent, g: document.querySelector('.hud-goal')?.textContent });
    window.clock = async (h) => { const now = P.hour; G.time += (((h - now + 24) % 24) / 24) * G.walker.on.body.def.day; await run(0.3); };
    window.ready = async () => { for (let i = 0; i < 80 && !P; i++) { await new Promise((f) => setTimeout(f, 100)); await run(0.3); const l = G.field.layers.find((l) => l.up instanceof Map && l.makers); window.P = l.up.get(S.id)?.p ?? null; } for (let i = 0; i < 400 && P && !P.ready; i++) await run(0.1); await run(1); };
    window.mid = () => S.dir.clone().setLength(G.walker.on.body.def.radius + S.h + 2);
  });
  const parts = {
    async tour(kind = 'village', from = '0', n = '3', hr = '') {
      for (let i = +from; i < +from + +n; i++) { await go(`${kind} ${i}`, async ([k, i]) => { const r = await stead(k, { nth: i, back: null }); await ready(); return { ...r, way: P?.way ?? P?.type ?? P?.plan?.way, far: F(G.walker.pos.distanceTo(mid()), 0), hud: hud() }; }, [kind, i]);
        if (hr) await go('clock', (h) => clock(h), +hr); await go('face', async () => { face(mid()); await run(0.5); G.save.third = G.walker.third = false; }); await look(`${kind}${i}-arrive`); await go('in', async () => { const d = mid().sub(G.walker.pos); const r = S.radius ?? 60, l = d.length(); stand(G.walker.pos.clone().addScaledVector(d, Math.max(0, l - r * 0.45) / l), level(d, mid())); face(mid()); await run(1); return { ...hud(), act: G.field.act?.label, tris: G.world.renderer.info.render.triangles }; }); await look(`${kind}${i}-near`); }
    },
  };
  for (const a of args.length ? args : ['tour']) { const [n, ...r] = a.split(':'); await parts[n](...r); }
  void ok; done();
};

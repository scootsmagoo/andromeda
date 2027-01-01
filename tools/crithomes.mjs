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
    window.gp = (q, up = 0) => P.seat.global(q.x, (q.y ?? P.ground(q.x, q.z)) + up, q.z, new V());
    /** Holds W towards something that may move, and when stuck does what people do: hops, then goes round. Returns seconds taken and how often it stuck. */
    window.hike = async (q, near = 1.9, max = 60, sprint = true) => { let t = 0, stuck = 0, was = G.walker.pos.clone(), side = Math.random() < 0.5 ? 'KeyA' : 'KeyD'; const I = G.input, d = () => { const p = gp(q).sub(G.walker.pos); return p.length(); }; if (sprint) I.fake('ShiftLeft', true); I.fake('KeyW', true); while (t < max && G.walker && d() > near) { const far = d(); if (far < 9) I.fake('ShiftLeft', false); face(gp(q, 1.2)); G.walker.pitch = Math.max(-0.5, Math.min(0.5, G.walker.pitch)); await run(0.15); t += 0.15; const m = G.walker?.pos.distanceTo(was) ?? 9; if (m < 0.18) { stuck++; I.fake('Space', true); await run(0.1); I.fake('Space', false); await run(0.35); t += 0.45; if (G.walker.pos.distanceTo(was) < 0.5) { const n = Math.min(2.6, 0.5 + 0.35 * stuck); if (stuck % 5 === 4) side = side === 'KeyA' ? 'KeyD' : 'KeyA'; I.fake(side, true); if (stuck > 3) I.fake('KeyW', false); await run(n); I.fake(side, false); I.fake('KeyW', true); t += n; } } was = G.walker.pos.clone(); } I.fake('KeyW', false); I.fake('ShiftLeft', false); await run(0.2); return [F(t, 0), stuck, F(d(), 1)]; };
    window.doit = async (want) => { await run(0.1); const a = G.field.act; if (!a) return null; if (want && !a.label.includes(want)) return `WANTED ${want}, GOT ${a.label}`; if (a.off) return `off: ${a.off}`; await keep('KeyE', (a.hold ?? 0) + 0.15); await run(0.15); return a.label; };
    /** One job from the asking to the pay, on foot all the way. */
    window.onfoot = async (max = 70) => { const log = [], orders = {}; let n = 0, last = ''; const J = () => P.job; if (!J()) return 'no job'; const id = J().job.id; while (J() && n++ < max) { const j = J(), s = typeof j.stage.step === 'string' ? j.stage.step : j.stage.step(); if (s !== last) log.push((last = s));
        if (G.talk.isOpen) { const l = [...document.querySelectorAll('.talk li')].map((e) => e.textContent), who = P.friend, own = j.stage.talk?.[who?.i]?.label; const m = /^.*\|\s*(.*), please/.exec(saying()); if (m) orders[who.i] = m[1].toLowerCase(); await pick(own && l.some((t) => t.includes(own)) ? own : 0); if (G.talk.isOpen && n % 9 === 8) await tap('Escape'); continue; }
        if (/Count/.test(s)) { await run(2); continue; }
        const a = (j.stage.acts ?? []).filter((a) => a.when?.() ?? true), m = a[0]?.at ?? j.stage.marks?.[0]?.at ?? P.cast.all[+Object.keys(j.stage.talk ?? { 0: 1 })[0]].soul.pos; const leading = P.beasts?.all.some((b) => b.after), h = await hike(leading ? j.stage.marks[1].at : m, leading ? 1 : 1.7, 50, !leading); if (h[1] > 3 || h[2] > 3) log.push(`(walk ${h})`); face(gp(m, 0.6)); await run(0.3); const did = await doit(); if (did) log.push(`[${did}]`); else await run(0.5); }
      if (G.talk.isOpen) { log.push(saying().slice(0, 120)); await tap('Escape'); } return { id, over: !J(), n, log: log.join(' > ').slice(0, 1500), toasts: toasts().slice(-2), cr: G.save.purse.credits }; };
    window.mid = () => S.dir.clone().setLength(G.walker.on.body.def.radius + S.h + 2);
  });
  const parts = {
    async tour(kind = 'village', from = '0', n = '3', hr = '') {
      for (let i = +from; i < +from + +n; i++) { await go(`${kind} ${i}`, async ([k, i]) => { const r = await stead(k, { nth: i, back: null }); await ready(); return { ...r, way: P?.way ?? P?.type ?? P?.plan?.way, far: F(G.walker.pos.distanceTo(mid()), 0), hud: hud() }; }, [kind, i]);
        if (hr) await go('clock', (h) => clock(h), +hr); await go('face', async () => { face(mid()); await run(0.5); G.save.third = G.walker.third = false; }); await look(`${kind}${i}-arrive`); await go('in', async () => { const d = mid().sub(G.walker.pos); const r = S.radius ?? 60, l = d.length(); stand(G.walker.pos.clone().addScaledVector(d, Math.max(0, l - r * 0.45) / l), level(d, mid())); face(mid()); await run(1); return { ...hud(), act: G.field.act?.label, tris: G.world.renderer.info.render.triangles }; }); await look(`${kind}${i}-near`); }
    },
    /** From the ship to an evening in bed, on foot, in a village (or wherever there is an inn). */
    async day(kind = 'village', nth = '0', cr = '') {
      await go('land', async ([k, n]) => { const r = await stead(k, { nth: +n, back: null }); await ready(); G.input.pointer = true; return { ...r, far: F(G.walker.pos.distanceTo(mid()), 0) }; }, [kind, nth]); await go('first look', async () => { G.save.third = G.walker.third = false; await run(0.5); return hud(); }); await look(`day-${kind}${nth}-1`);
      await go('walk in', async () => { const o = [], M = { x: 0, z: 0 }; for (let i = 0; i < 12; i++) { const h = await hike(M, Math.max(14, 0), 5); o.push([F(P.far, 0), ...h, hud().b, ...toasts(), document.querySelector('.hud-bark')?.textContent].filter(Boolean).join('~')); if (h[2] < 15) break; } return o; }); await look(`day-${kind}${nth}-2`);
      await go('first person', async () => { const p = P.cast.all.filter((p) => !p.soul.gone && p.soul.pose !== 'lie').sort((a, b) => a.soul.pos.distanceTo(P.me) - b.soul.pos.distanceTo(P.me))[0]; const h = await hike(p.soul.pos, 1.8, 40), a = await doit('Talk'), s = saying(), o = []; for (const t of ['Tell me about', 'Something else', 'How are you', 'Something else']) { if (await pick(t)) o.push(saying().slice(0, 200)); } return { h, a, s, o }; }); await look(`day-${kind}${nth}-3`);
      await go('offers', async () => { await tap('Escape'); return P.offers.map((o) => [o.job.id, o.who.name, o.who.soul.gone, P.cast.all.indexOf(o.who)]); });
      await go('take a job', async () => { for (const o of [...P.offers]) { if (o.who.soul.gone) continue; const h = await hike(o.who.soul.pos, 1.8, 60), a = await doit('Talk'), q = await pick('Do you need a hand'), s = saying().slice(0, 300), y = await pick(0); return { h, a, q, s, y, job: P.job?.job.id }; } return 'nobody to ask'; }); await look(`day-${kind}${nth}-4`);
      await go('the job', () => onfoot()); await look(`day-${kind}${nth}-5`);
      await go('inn', async () => { const k = P.cast.all.find((p) => p.kind === 'innkeeper'), b = P.slots('guestbed')[0], h = await hike(k.soul.pos, 2.2, 70), a = await doit('Talk'), s = saying().slice(0, 400), e = await pick('Something to eat'), s2 = saying().slice(0, 400), m = await pick(0); await tap('Escape'); const h2 = await hike(b, 1.6, 40), z = await doit('Sleep'); return { h, a, s, e, s2, m, h2, z, hour: F(P.hour, 1), hud: hud() }; }); await look(`day-${kind}${nth}-6`);
    },
  };
  for (const a of args.length ? args : ['tour']) { const [n, ...r] = a.split(':'); await parts[n](...r); }
  void ok; done();
};

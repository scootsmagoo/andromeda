// The peoples' wards of Venar Prime. SHOTS=dir node tools/shot.mjs tools/prime-folk.mjs part ...
// Parts: see:<plot>[:x,y,z,tx,ty,tz] a picture from a spot in patch metres (usual: from the south gate); SUN=0.55 day, 0 dusk, -0.4 night; GRIP=10 free. The rest play by real keys: see PARTS at the bottom.
import { play } from './lib/play.mjs';
export default async (page, shot, base, args) => {
  const { go, look, ok, done } = await play(page, shot, base), sun = +(process.env.SUN ?? 0.55), grip = process.env.GRIP;
  const bare = () => page.evaluate(() => { document.querySelectorAll('[class^=hud],.minimap,canvas.map').forEach((e) => (e.style.visibility = 'hidden')); G.save.third = G.walker && (G.walker.third = false); });
  const to = async (id, o = {}) => { const r = await go(id, async ([id, o, grip]) => { if (grip !== null) { const { reignOf } = await import('/src/game/capital/reign.ts'); void reignOf; } const r = await prime(id, o); if (grip !== null) { R.s.grip[r.ward] = +grip; await run(1); } return r; }, [id, { sun, ...o }, grip ?? null]); ok(`${id} on foot`, r?.mode === 'foot'); return r; };
  /** From a spot, looking at a spot, with the walker left floating there. */
  const cam = (c) => page.evaluate(async (c) => { await G.input.fake('KeyH', false); const p = await at(c[0], c[1], c[2]), q = await at(c[3], c[4], c[5]), W = G.walker; for (let i = 0; i < 24; i++) { W.pos.copy(p).addScaledVector(p.clone().normalize(), -1.66); W.vel.set(0, 0, 0); face(q); await run(1 / 30); } W.pos.copy(p).addScaledVector(p.clone().normalize(), -1.66); W.vel.set(0, 0, 0); face(q); }, c);
  let last = '';
  for (const a of args) {
    const [part, id, c] = a.split(':');
    if (part === 'see') { if (id !== last) { await to(id); last = id; } await bare(); if (c) await cam(c.split(',').map(Number)); await look(`${id}${c ? `_${c.split(',').slice(0, 3).join('_')}` : ''}`); continue; }
    last = ''; const f = PARTS[part]; if (!f) { console.log('no part', part, Object.keys(PARTS).join(' ')); continue; } await f({ page, go, look, ok, to, bare, cam, id, sun });
  }
  done();
};
const PARTS = {};

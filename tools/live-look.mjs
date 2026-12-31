// The game as a player sees it: the real clock, the real frames, the camera turning. Lays the frame that sticks out most from its neighbours between them, and says how fast it all ran.
// SHOTS=dir SCALE=2 node tools/shot.mjs tools/live-look.mjs [quality]
import { writeFileSync } from 'node:fs';
export default async (p, shot, base, [quality = 'high']) => {
  const out = process.env.SHOTS ?? 'shots', q = async (n, f, a) => { const r = await p.evaluate(f, a).catch((e) => 'FAILED ' + e.message.split('\n')[0]); console.log(n, JSON.stringify(r)); return r; };
  await p.routeWebSocket(/.*/, () => {});
  await p.goto(`${base.replace(/\/$/, '')}/?quality=${quality}`); await p.waitForFunction(() => window.andromeda, null, { timeout: 90000 }); await p.waitForTimeout(1500);
  await p.locator('button:visible').first().click(); await p.waitForTimeout(500);
  await p.evaluate(() => {
    const g = andromeda, step = g.step.bind(g), view = document.getElementById('view'), can = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h }), small = can(200, 125).getContext('2d', { willReadFrequently: true });
    let each = null; g.step = (dt) => { const t = performance.now(); step(dt); each?.(dt, performance.now() - t); };
    window.wait = (s) => new Promise((r) => setTimeout(r, s * 1000));
    window.until = async (f, s = 40) => { const e = performance.now() + s * 1000; while (!f(g) && performance.now() < e) await wait(0.1); return !!f(g); };
    window.pace = async (s) => { const a = []; let was = performance.now(); each = () => { const n = performance.now(); a.push(n - was); was = n; }; await wait(s); each = null; a.sort((x, y) => x - y); return { fps: +(a.length / s).toFixed(1), slow: +(a.at(-1) ?? 0).toFixed(0), rung: g.world.scaler.rung, buf: [view.width, view.height], waits: g.world.pipe.warm.waiting, busy: g.world.pool.pending }; };
    /** `n` frames in a row, each against the middle of the two beside it. */
    window.odd = async (n, move) => {
      const W = 760, H = Math.round((W * view.height) / view.width), full = [], bits = []; let k = 0;
      await new Promise((done) => { each = () => { move?.(g); const c = can(W, H); c.getContext('2d').drawImage(view, 0, 0, W, H); full.push(c); small.drawImage(view, 0, 0, 200, 125); bits.push(small.getImageData(0, 0, 200, 125).data); if (++k >= n) { each = null; done(); } }; });
      const off = bits.map((b, i) => { const a = bits[i - 1], c = bits[i + 1]; if (!a || !c) return 0; let s = 0; for (let j = 0; j < b.length; j++) if (j % 4 < 3) s += Math.max(0, Math.abs(b[j] - (a[j] + c[j]) / 2) - Math.abs(a[j] - c[j]) / 2); return s / (b.length * 0.75); });
      const i = Math.max(1, off.indexOf(Math.max(...off))), o = can(W, H * 3), x = o.getContext('2d'); [i - 1, i, i + 1].forEach((j, r) => x.drawImage(full[j], 0, r * H));
      let lum = bits.map((b) => { let s = 0; for (let j = 0; j < b.length; j += 4) s += b[j] + b[j + 1] + b[j + 2]; return s / (b.length * 0.75); });
      window.sheet = o.toDataURL('image/png'); return { most: +off[i].toFixed(2), usual: +[...off].sort((a, b) => a - b)[n >> 1].toFixed(2), light: [Math.min(...lum), Math.max(...lum)].map((v) => +v.toFixed(1)) };
    };
  });
  const see = async (n, turn) => { await q(n + ' pace', () => pace(4)); await q(n + ' frames', (t) => odd(50, t ? (g) => { const W = g.walker; if (W) W.fwd.applyAxisAngle(W.pos.clone().normalize(), 0.006); } : null), turn); await shot(n); const s = await p.evaluate(() => window.sheet).catch(() => null); if (s) writeFileSync(`${out}/${n}-row.png`, Buffer.from(s.split(',')[1], 'base64')); };
  await q('card', () => { const gl = andromeda.world.renderer.getContext(), d = gl.getExtension('WEBGL_debug_renderer_info'); return [gl.getParameter(d ? d.UNMASKED_RENDERER_WEBGL : gl.RENDERER), devicePixelRatio]; });
  await p.waitForTimeout(3000); await see('1-space');
  await q('landed', async () => { const g = andromeda, { capitalStars } = await import('/src/universe/civ.ts'); g.arrive(capitalStars()[0]); await wait(1); const m = g.locals.marks.find((q) => q.city && q.key[0] === 'c'); g.travel(m.key, 'appear'); return [m.name, await until((q) => q.flight.mode === 'landed', 40)]; });
  await p.waitForTimeout(6000); await see('2-landed');
  await q('foot', async () => { const g = andromeda; if (g.talk.isOpen) g.input.fake('Escape', true), await wait(0.1), g.input.fake('Escape', false); g.input.fake('KeyE', true); await wait(0.1); g.input.fake('KeyE', false); return until((q) => q.mode === 'foot', 15); });
  await p.waitForTimeout(4000); await see('3-street', true);
};

// The Deep Sky. T=100 SHOTS=/tmp/shots-deep /home/user/shot.sh 5404 tools/wilds-deep.mjs <part> [more]
import { play } from './lib/play.mjs';
export default async (page, shot, base, [part = 'look', ...more]) => {
  const { go, look, ok, done } = await play(page, shot, base);
  const at = await go('go', async () => { const r = await wild('deep'); if (!window.W) return r; const S = W.site;
    /** Puts the ship at metres round the eye, looking at others. */
    window.put = (p, to, speed = 0) => { const a = S.world(new V(...p), new V()), b = S.world(new V(...to), new V()); G.flight.place(a, b, S.up.clone()); G.flight.vel.set(0, 0, -speed).applyQuaternion(G.flight.quat); G.flight.throttle = speed ? 0.5 : 0; G.chase.quat.copy(G.flight.quat); };
    window.where = () => [W.me.x, W.me.y, W.me.z].map((v) => Math.round(v)); window.sw = (p) => S.world(p.isVector3 ? p.clone() : new V(...p), new V());
    window.bare = () => { G.hidden = true; G.hud.show(false); }; return { ...r, giant: S.body.def.type, R: S.body.def.radius, alt: W.alt, town: W.plan.town }; });
  const P = {
    async look() {
      const views = { far: [[0, 300e3, 200e3], [0, 0, 0]], near: [[0, 60e3, 60e3], [0, 0, 0]], rim: [[-9e3, 9e3, 26e3], [2e3, -4e3, 0]], top: [[-4e3, 26e3, 30e3], [0, 0, 0]], across: [[-6e3, 3e3, 9e3], [30e3, 1e3, -30e3]], eye: [[7e3, -3e3, 8e3], [-6e3, -8e3, -6e3]], town: [[1500, -7e3, 2500], [0, -7600, 0]], snow: [[1500, -18e3, 2500], [0, -20e3, 0]], belt: [[3e3, -29e3, 6e3], [0, -33e3, 0]], jet: [[0, -33e3, 100], [0.2, -33e3, 8000]], dark: [[20e3, -46e3, 9e3], [28e3, -52e3, 9e3]], bed: [[20e3, -57e3, 9e3], [30e3, -60e3, 12e3]] };
      for (const k of more.length ? more : Object.keys(views)) { await go(k, async (v) => { bare(); put(v[0], v[1]); await run(0.4); return where(); }, views[k]); await look(`d-${k}`); }
    },
    /** Things close to: town, herd, wing, cable, titan, hooks, bell, bells, free. */
    async near() {
      const all = {
        town: async () => { put([2600, -6900, 3000], [0, -7400, 0]); }, deck: async () => { put([300, -7480, 520], [0, -7560, 0]); }, below: async () => { put([700, -8300, 900], [0, -7700, 0]); },
        herd: async () => { const b = W.life.herd[7].p; put([b.x + 420, b.y + 60, b.z + 420], [b.x, b.y, b.z]); }, graze: async () => { const b = W.life.herd[8]; put([b.p.x + b.s * 3.4, b.p.y - b.s, b.p.z + b.s * 2], [b.p.x, b.p.y - b.s, b.p.z]); },
        wing: async () => { const b = W.life.wing[0]; put([b.p.x + 150, b.p.y + 70, b.p.z + 190], [b.p.x, b.p.y, b.p.z]); }, cable: async () => { put([260, -20e3, 420], [0, -21e3, 0]); }, jet: async () => { put([0.3, -33e3, 100], [260, -33e3, 2800], 3000); await run(1.5); },
        titan: async () => { put([19e3 + 9500, -53200, 13e3 + 2600], [19e3 + 9300, -55e3, 13e3]); const L = W.titan.pos; put([L.x + 1500, L.y + 1100, L.z + 2100], [L.x, L.y, L.z]); }, back: async () => { const L = W.titan.pos; put([L.x - 300, L.y + 420, L.z - 700], [L.x - 100, L.y + 150, L.z - 200]); },
        face: async () => { const T = W.titan, p = T.place(new V(700, 260, -2500), new V()), q = T.place(new V(0, 0, -1100), new V()); T.glow = 1.1; put([p.x, p.y, p.z], [q.x, q.y, q.z]); }, hook: async () => { W.story.stage = 'hooks'; await run(3); const h = W.titan.hookAt[0]; put([h.x + 260, h.y + 240, h.z + 420], [h.x, h.y, h.z]); },
        bells: async () => { const b = W.pockets[4].at; put([b.x + 900, b.y - 100, b.z + 700], [b.x, b.y - 200, b.z]); },
      };
      for (const k of more.length ? more : Object.keys(all)) { await go(k, async (f) => { bare(); await (0, eval)(f)(); await run(0.6); return [where(), W.tired.toFixed(2)]; }, all[k].toString()); await look(`n-${k}`); }
    },
    /** The whole of it with the keys and the mouse, steering by what the screen points at. */
    async story() {
      await go('pilot', () => {
        window.LOG = []; const say = new Set(); window.note = () => { for (const e of document.querySelectorAll('.hud-toast,.hud-banner,.hud-shout')) { const t = e.textContent; if (t && !say.has(t)) { say.add(t); LOG.push(t.slice(0, 110)); } } }; const cl = (v) => Math.max(-1, Math.min(1, v));
        /** Turns the stick towards a point and keeps the throttle up. `p` is metres round the eye. */
        window.steerTo = (p, boost, slow) => { const f = G.flight, i = G.input, l = sw(p).sub(f.pos), d = l.length(); l.applyQuaternion(f.quat.clone().invert()).normalize(); const y = Math.atan2(l.x, -l.z), u = Math.atan2(l.y, Math.hypot(l.x, l.z)); i.stick.x = cl(y * 2.4); i.stick.y = cl(-u * 2.4); const off = Math.hypot(y, u); i.fake('KeyW', slow ? f.throttle < slow : f.throttle < 0.98); i.fake('KeyS', !!slow && f.throttle > slow + 0.06); i.fake('ShiftLeft', !!boost && off < 0.3); return d; };
        window.hands = () => { for (const k of ['KeyW', 'KeyS', 'ShiftLeft', 'Mouse0', 'Space']) G.input.fake(k, false); G.input.stick.x = G.input.stick.y = 0; };
        /** Flies at things until `done`. */ window.pilot = async (aim, done, max, o = {}) => { let t = 0; while (!done() && t < max && G.mode === 'ship') { await run(1 / 15, 1 / 30, () => { const p = aim(); if (p) steerTo(p, o.boost?.(), o.slow?.()); }); t += 1 / 15; if (Math.round(t * 15) % 6 === 0) note(); } hands(); return { t: F(t, 1), ok: !!done(), at: where(), v: Math.round(G.flight.speed), stage: W.story.stage, tired: F(W.tired), cells: F(W.beads.cells), hull: F(G.deals.fitout.hull), shield: Math.round(G.combat.shield), mode: G.mode, goal: W.goal()?.step }; };
        window.point = (key) => { const s = W.sights().find((q) => q.key === `deep-${key}`); return s ? W.site.local(s.pos, new V()) : null; }; const seen = new Set();
        /** The next bead that is not far out of the way. */ window.bead = (to, far = 2600) => { let b = null, n = 1e9; const f = to.clone().sub(W.me).normalize(); for (const q of W.beads.all) { if (q.back > 0) continue; const p = new V(...q.p), v = p.clone().sub(W.me), d = v.length(); if (d > far || d < 40) continue; const c = v.normalize().dot(f); const k = d * (2.4 - c); if (c > 0.35 && k < n) { n = k; b = p; } } return b ?? to; };
        put([12e3, 26e3, 20e3], [0, 0, 0], 600); return run(0.2).then(() => [W.goal(), W.sights().map((s) => s.label)]);
      });
      if (!more.includes('quick')) {
        console.log(await go('dive', () => pilot(() => bead(point('town') ?? point('eye')), () => W.me.distanceTo(new V(0, -7600, 0)) < 2300 && W.act(), 150, { boost: () => W.alt > 3000, slow: () => (W.me.length() < 1e9 && W.me.distanceTo(new V(0, -7600, 0)) < 5500 ? 0.35 : 0) }))); await look('s-town');
        await go('talk', async () => { const out = [prompts()]; await tap('KeyL'); out.push(document.querySelector('.talk')?.textContent.slice(0, 700)); return out; }); await look('s-talk'); await go('take it', async () => { await tap('Digit1'); const x = document.querySelector('.talk')?.textContent.slice(0, 300); await tap('Digit1'); return [x, W.story.stage, G.talk.isOpen]; });
        await go('cable', () => pilot(() => { const p = point('cable'); return p && W.alt > -28.5e3 ? bead(p, 1600) : new V(260, -33e3, 2500); }, () => W.pipe !== null && W.pipe < 700, 120)); await look('s-cable');
        await go('jet', () => pilot(() => { const a = W.round + 0.1; return bead(new V(16e3 - Math.cos(a) * 16e3, -33e3, Math.sin(a) * 16e3), 2500); }, () => W.story.stage === 'search', 60)); await look('s-end');
      } else await go('skip', () => { WC.doneHere('job'); W.story.stage = 'search'; W.beads.held = 40; put([28e3, -36e3, 9e3], [19e3, -55e3, 13e3], 400); });
      await go('down', () => pilot(() => (W.tired > 0.55 || (W.rest === 'bell' && W.tired > 0.05) ? point('rest') ?? W.pockets.map((p) => p.at).sort((a, b) => a.distanceTo(W.me) - b.distanceTo(W.me))[0] : point('floor')), () => W.act()?.label === 'Hook the bell', 150, { slow: () => (W.me.distanceTo(W.titan.pos) < 4500 || W.rest === 'bell' ? 0.3 : 0) })); 
      await go('hook', async () => { const p = [prompts(), W.act()?.label, G.flight.mode, G.mode, G.talk.isOpen, G.hidden, where(), F(W.titan.gap(W.me)), W.titan.pos.toArray().map(Math.round), WC.flying, document.querySelector('.hud').className]; await tap('KeyL'); await run(3.6); note(); return [p, W.story.stage, W.goal()]; }); await look('s-wake');
      for (let k = 0; k < 3; k++) { await go(`hook ${k}`, async () => { const S = W.story, i = S.hook.findIndex((h) => h.hull > 0); let far = false; return pilot(() => { const p = W.titan.hookAt[i], d = W.me.distanceTo(p); if (d < 420) far = true; if (d > 1700) far = false; const l = S.hook[i].pos.clone().sub(G.flight.pos).applyQuaternion(G.flight.quat.clone().invert()).normalize(); G.input.fake('Mouse0', !far && d < 1900 && -l.z > 0.985); return far ? new V(p.x + 900, p.y + 1900, p.z + 900) : p.clone().add(new V(0, 25, 0)); }, () => S.hook[i].hull <= 0, 90, { slow: () => 0.42 }); }); if (k === 0) await look('s-hooks'); }
      await go('stand clear', () => pilot(() => W.titan.pos.clone().add(new V(1500, 1300, 0)), () => W.story.stage === 'rise', 20, { slow: () => 0.3 })); await go('grab', () => pilot(() => W.titan.pos.clone().add(new V(0, 260, 0)), () => W.act()?.label === 'Hold on to it', 40)); await look('s-grab');
      await go('hold', async () => { const p = prompts(); await tap('KeyL'); await run(6); note(); return [p, W.story.riding, W.story.u]; }); await look('s-ride');
      await go('up a', async () => { await until(() => W.alt > -30e3, 60, note); return [where(), F(W.story.u)]; }); await look('s-ride2'); await go('up b', async () => { await until(() => W.alt > -17e3, 60, note); return [where(), F(W.story.u)]; }); await look('s-ride3'); await go('up c', async () => { const t = await until(() => W.story.show > 0, 60, note); await run(3); return [t, where(), F(W.story.u)]; }); await look('s-breach');
      await go('out', async () => { const t = await until(() => W.story.stage === 'free', 40, note); await run(1); note(); return [t, where(), WC.has('over'), WC.has('gear'), G.deals.p.credits]; }); await look('s-out'); await go('after', async () => { await run(12); note(); return [where(), W.goal(), LOG]; }); await look('s-after');
    },
  };
  await P[part](); done();
};

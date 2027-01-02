// A cat on the keyboard. Goes to a place, presses anything and clicks anything, and reports whatever throws, turns to nonsense or gets stuck.
// Run a dev server, then: SKY=small node tools/shot.mjs tools/fuzz.mjs <place> [seed] [seconds of real time]
// Places: ship station town quarter[:people] civic precinct transit cityworld country moon drive rover deathstar citadel fight, or any kind of site (ruin shrine cave nest camp wreck reef ...)
import { play } from './lib/play.mjs';
export default async (page, shot, base, [place = 'ship', seed = '1', secs = '40']) => {
  const { go, done } = await play(page, shot, base);
  page.on('console', (m) => { if (/error|warning/.test(m.type()) && !/WebGL|GL Driver|GPU stall|AudioContext/.test(m.text())) console.log(`  ${m.type()}:`, m.text().slice(0, 400)); });
  page.on('dialog', (d) => d.dismiss().catch(() => {}));
  await page.evaluate(() => {
    const gl = G.world.renderer.getContext(), draw = G.world.draw.bind(G.world); G.world.renderer.debug.checkShaderErrors = false;
    for (const k of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) gl[k] = () => {};
    window.found = new Map(); const note = (what, more = '') => { const f = found.get(what); if (f) f.n++; else { found.set(what, { n: 1, at: F(G.time), mode: G.mode, last: recent.slice(-14).join(' '), more }); } };
    window.recent = []; window.note = note;
    const seen = (e) => { const s = getComputedStyle(e), r = e.getBoundingClientRect(); return r.width > 1 && r.height > 1 && s.visibility !== 'hidden' && s.display !== 'none' && +s.opacity > 0.05 && s.pointerEvents !== 'none'; };
    window.cat = async (seed, secs) => {
      let s = seed * 7919 + 13; const rnd = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }, pick = (a) => a[Math.floor(rnd() * a.length)];
      const often = ['KeyW', 'KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space', 'ShiftLeft', 'KeyE', 'Mouse0', 'Mouse0', 'Mouse2'], any = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].map((c) => 'Key' + c).concat(['Digit1', 'Digit2', 'Digit3', 'Digit5', 'Digit8', 'Tab', 'Escape', 'Enter', 'ControlLeft', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Mouse1', 'Slash']);
      const send = (type, code) => { const t = document.activeElement ?? document.body; if (code.startsWith('Mouse')) dispatchEvent(new MouseEvent(type === 'keydown' ? 'mousedown' : 'mouseup', { button: +code[5], bubbles: true })); else t.dispatchEvent(new KeyboardEvent(type, { code, key: code.replace(/^Key|^Digit/, '').toLowerCase(), bubbles: true, cancelable: true })); G.input.fake(code, type === 'keydown'); };
      /** Everything put down and shut: can the player still walk, steer, leave? */
      const sane = async () => {
        for (const k of held.keys()) send('keyup', k); held.clear(); G.world.draw = () => {}; const menu = () => G.paused || G.map.isOpen || G.desk.isOpen || G.way.big.isOpen || G.talk.isOpen || G.console.isOpen, step = (n) => { for (let i = 0; i < n; i++) { try { G.step(1 / 30); } catch (e) { note('threw: ' + e.stack.split('\n').slice(0, 5).join(' ')); G.recover(); } } };
        for (let i = 0; i < 9 && menu(); i++) { send('keydown', 'Escape'); step(3); send('keyup', 'Escape'); step(3); }
        if (menu()) { note('a menu will not shut', ['paused', 'map', 'desk', 'way', 'talk', 'console'].filter((k) => k === 'way' ? G.way.big.isOpen : k === 'paused' ? G.paused : G[k].isOpen).join()); return; }
        const st = { mode: G.mode, f: G.flight.mode, fade: F(G.fade), on: G.input.enabled, room: !!G.field.inside, cabin: !!G.cabin.inside, deck: !!G.boarding.deck, riding: !!G.riding, mount: G.mount?.constructor.name };
        if (G.mode === 'foot' && G.walker) { let far = 0; const from = G.camPos.clone(), p0 = G.walker.pos.clone(); for (let i = 0; i < 6 && far < 1; i++) { const w = G.walker; if (!w) return; const u = w.on.body ? w.pos.clone().normalize() : new V(0, 1, 0); w.fwd.applyAxisAngle(u, 1.05); G.input.fake('KeyW', true); step(24); G.input.fake('KeyW', false); if (!G.walker) return; far = Math.max(G.walker.pos.distanceTo(p0), G.camPos.distanceTo(from)); } if (far < 1 && G.mode === 'foot') note('cannot walk', JSON.stringify({ ...st, far: F(far), at: G.walker.pos.toArray().map((v) => F(v)), prompt: document.querySelector('.hud-prompt')?.textContent })); }
        else if (G.mode === 'ship' && G.flight.mode === 'fly') { const q = G.flight.quat.clone(); G.input.fake('ArrowRight', true); step(60); G.input.fake('ArrowRight', false); if (G.mode === 'ship' && q.angleTo(G.flight.quat) < 0.05) note('cannot steer', JSON.stringify({ ...st, auto: G.flight.auto, thr: G.flight.throttle })); }
        else if (G.mode === 'ship' && G.flight.mode === 'landed') { G.input.fake('KeyW', true); G.input.fake('Space', true); step(120); G.input.fake('KeyW', false); G.input.fake('Space', false); if (G.mode === 'ship' && G.flight.mode === 'landed') note('cannot take off', JSON.stringify({ ...st, prompt: document.querySelector('.hud-prompt')?.textContent, toasts: toasts() })); }
        checks++;
      };
      let checks = 0;
      const held = new Map(), end = performance.now() + secs * 1000; let i = 0, dark = 0, dead = 0, game = 0; const modes = {};
      while (performance.now() < end) {
        if (i && i % 700 === 0) await sane();
        i++; game += 1 / 30; modes[G.mode] = (modes[G.mode] ?? 0) + 1;
        for (const [k, t] of held) if (i > t) { send('keyup', k); held.delete(k); }
        if (rnd() < 0.09) { const k = rnd() < 0.62 ? pick(often) : pick(any); if (!held.has(k)) { recent.push(k.replace(/^Key/, '')); held.set(k, i + 1 + Math.floor(rnd() * rnd() * 70)); send('keydown', k); } }
        if (rnd() < 0.1) { G.input.stick.x = rnd() * 2 - 1; G.input.stick.y = rnd() * 2 - 1; }
        if (rnd() < 0.1) dispatchEvent(new WheelEvent('wheel', { deltaY: (rnd() - 0.5) * 300 }));
        if (G.walker && !G.walker.on.body === false && rnd() < 0.02) G.walker.pitch = rnd() - 0.5;
        if (G.walker && rnd() < 0.03) { const w = G.walker, u = w.on.body ? w.pos.clone().normalize() : new V(0, 1, 0); w.fwd.applyAxisAngle(u, rnd() * 3 - 1.5); }
        if (i % 12 === 0) { const B = [...document.querySelectorAll('button, [role=button], .talk-line, li[data-i], [data-tab]')].filter(seen).filter((b) => !/new game|erase|delete|start over/i.test(b.textContent)); if (B.length && rnd() < 0.8) { const b = pick(B); if (/appear|warp|travel|take me|there/i.test(b.textContent) && rnd() < 0.85) continue; recent.push(`<${b.textContent.trim().slice(0, 24)}>`); try { b.click(); } catch (e) { note('click: ' + e.stack.split('\n').slice(0, 4).join(' ')); } } }
        G.world.draw = i % 45 === 0 ? draw : () => {};
        try { G.step(1 / 30); } catch (e) { note('threw: ' + e.stack.split('\n').slice(0, 5).join(' ').replace(/http:\/\/[^/]*/g, '').replace(/\?[^:)]*/g, '')); G.recover(); }
        const f = G.flight, w = G.walker, ok = (v) => Number.isFinite(v.x + v.y + v.z + (v.w ?? 0));
        if (!ok(f.pos) || !ok(f.vel) || !ok(f.quat)) { note('ship is nowhere'); break; } if (!ok(G.camPos) || !ok(G.world.camera.quaternion)) { note('camera is nowhere'); break; } if (w && (!ok(w.pos) || !ok(w.fwd) || !ok(w.vel))) { note('walker is nowhere'); break; }
        if (w?.on.body) { const b = w.on.body, up = w.pos.clone().normalize(), h = w.pos.length() - b.def.radius - b.heightAt(up); if (h < -4 && !w.on.deck) note('under the ground', F(h)); } else if (w && w.pos.y < -400 && Math.abs(w.pos.y + 2400) > 300) note('fell out of the world', F(w.pos.y));
        if (G.mode === 'ship' && f.mode === 'fly' && f.clear < -8) note('ship under the ground', F(f.clear));
        const menu = G.paused || G.map.isOpen || G.desk.isOpen || G.way.big.isOpen || G.talk.isOpen || G.console.isOpen || document.querySelector('.menu.on, .menu.open, dialog[open]');
        dark = G.fade < 0.05 && !menu && G.mode !== 'title' ? dark + 1 : 0; if (dark === 240) note('dark for eight seconds');
        dead = !G.input.enabled && !menu && G.mode !== 'title' && G.mode !== 'warp' && G.mode !== 'dead' ? dead + 1 : 0; if (dead === 150) note('nothing listens to the keys', document.querySelector('.hud')?.className);
        if (i % 10 === 0 || G.world.pool.pending > 20) await new Promise((r) => setTimeout(r, 0));
      }
      for (const k of held.keys()) send('keyup', k); G.world.draw = draw;
      return { minutes: F(game / 60), modes, checks, found: found.size };
    };
  });
  await go(place, async (place) => {
    G.cheats.run('all'); await run(1); const C = (s) => G.cheats.run(s);
    const { starsNear } = await import('/src/universe/galaxy.ts'), { generateSystem } = await import('/src/universe/system.ts');
    const settled = (s) => { const y = generateSystem(s); return y.civ.stations.length && y.planets.some((p) => p.cities.length); }, mark = async (test) => { // Not every neighbourhood has a town in it. If this one has none, start somewhere else.
      for (let n = 0; n < 12; n++) { for (const s of [G.world.sys.star, ...starsNear(G.world.sys.star.pos, 90)]) { if (!settled(s)) continue; if (s.seed !== G.world.sys.star.seed) G.arrive(s, -1); await run(0.1); const m = G.locals.marks.find(test); if (m) return m; } G.start(true); await run(0.2); } };
    if (place === 'ship') { if (G.flight.attached) G.flight.takeoff(); await run(8); }
    else if (place === 'station') { const m = await mark((q) => q.station && q.key !== 'flag'); G.travel(m.key, 'appear'); await run(3); await tap('KeyE'); await until((g) => g.mode === 'foot', 20); }
    else if (place === 'town') { const m = await mark((q) => q.city && /^[pc]\d/.test(q.key)); G.travel(m.key, 'appear'); await until((g) => g.flight.mode === 'landed', 30); await tap('KeyE'); await until((g) => g.mode === 'foot', 10); }
    else if (place === 'rover') { await site('ruin', { back: 80 }); await tap('KeyL'); await run(3); await tap('KeyE'); await run(1); }
    else if (place === 'deathstar') { C('deathstar'); await run(3); C('deathstar bridge'); await until((g) => g.mode === 'helm', 30); }
    else if (place === 'citadel') { C('deathstar bridge'); await until((g) => g.mode === 'helm', 30); await until((g) => g.command.ship.complete && g.command.ship.lifts.length > 1, 400); await tap('KeyE'); await run(1); G.ride(G.command.ship.lifts[1 + (Math.random() * (G.command.ship.lifts.length - 1) | 0)]); }
    else if (/^(quarter|civic|precinct|transit|drive)\b/.test(place)) { // Somewhere in a town, by the list of places or by the nearest platform.
      const [kind, who] = place.split(':'), { FACTIONS } = await import('/src/universe/civ.ts'), { CityLayout } = await import('/src/universe/citylayout.ts'), { Terrain } = await import('/src/universe/terrain.ts');
      for (const Q of FACTIONS) for (const s of starsNear(Q.seat, 80).slice(0, 10)) for (const [i, p] of generateSystem(s).planets.entries()) {
        if (!p.cities.length || p.type === 'city') continue; const L = new CityLayout(new Terrain(p), Q.style);
        for (const c of L.terrain.cities) {
          const S = L.scheme({ ...L.toCell(c.x, c.y, c.z), site: c }), e = S.enclaves.find((k) => !who || k.people === who); if (kind === 'quarter' ? !e : kind === 'precinct' ? !S.civic.precinct : kind === 'civic' ? !S.civic.great : false) continue;
          if (G.world.sys.star.seed !== s.seed) G.arrive(s, i); await run(0.5); const b = G.world.planets[i]; hour(b, new V(c.x, c.y, c.z), 0.4); G.travel(`c${p.id}-${c.index}`, 'appear'); await until((g) => g.flight.mode === 'landed', 40); if (G.talk.isOpen) G.talk.close(); await tap('KeyE'); await until((g) => g.mode === 'foot', 12); await until(() => !G.locals.city.busy, 20);
          if (kind === 'transit') { const T = G.field.layers.find((l) => 'nets' in l && 'halts' in l); await until(() => T.halts.length, 15); const h = [...T.halts].sort((x, y) => x.pos.distanceTo(G.walker.pos) - y.pos.distanceTo(G.walker.pos))[0]; if (!h) continue; stand(h.pos.clone().addScaledVector(h.x, -1), h.z.clone()); G.walker.pos.copy(h.pos).addScaledVector(h.y, 0.3); await run(1); return [c.name, h.station?.name, G.mode]; }
          if (kind === 'drive') { G.cars.bring(G.walker.on, G.locals.city, G.walker.pos.clone(), G.walker.fwd.clone()); await run(0.5); G.getIn(); await run(0.2); return [c.name, !!G.cars.at]; }
          const at = G.way.venues().find((q) => (kind === 'quarter' ? q.name === e.name : kind === 'precinct' ? /precinct|watch|police|station house/i.test(q.name + q.label) : q.icon === 'civic')); if (!at) return ['not on the list', G.way.venues().map((v) => v.name + ', ' + v.label)];
          G.callOn(at.trade, true); await until(() => !G.locals.city.busy && !G.world.pool.pending, 20); await run(3); return [c.name, at.name, G.mode];
        }
      }
      return 'none anywhere';
    }
    else if (place === 'cityworld' || place === 'country' || place === 'moon') {
      const { FACTIONS } = await import('/src/universe/civ.ts');
      for (const Q of FACTIONS) for (const s of starsNear(Q.seat, 80).slice(0, 14)) for (const [i, d] of generateSystem(s).planets.entries()) {
        if (place === 'cityworld' ? d.type !== 'city' : place === 'moon' ? d.parent === undefined || d.parent === null || d.parent < 0 || d.atmosphere || d.type === 'gas' : d.type === 'city' || !d.cities.length) continue;
        if (G.world.sys.star.seed !== s.seed) G.arrive(s, i); await run(0.5); const b = G.world.planets[i], M = G.locals.marks.filter((m) => m.body === b), m = M.find((q) => q.key === `p${i}`) ?? M.find((q) => q.city) ?? M[0]; if (!m) continue;
        G.travel(m.key, 'appear'); await until((g) => g.flight.mode === 'landed', 40); if (G.flight.mode !== 'landed') return ['did not land', d.name]; await tap('KeyE'); await until((g) => g.mode === 'foot', 12);
        if (place === 'country') { const c = b.terrain.cities[0], u = new V(c.x, c.y, c.z), t = new V(0, 1, 0).cross(u).normalize(); u.addScaledVector(t, ((c.radius ?? 1500) + 700) / b.def.radius).normalize(); stand(u.multiplyScalar(b.def.radius), t); await run(4); }
        return [d.name, d.type, G.mode];
      }
      return 'none anywhere';
    }
    else if (place === 'fight') { if (G.flight.attached) G.flight.takeoff(); await run(8); const m = await mark((q) => q.station && q.key !== 'flag'); G.travel(m.key, 'appear'); await run(2); for (const c of [...G.locals.traffic.contacts].slice(0, 8)) G.locals.traffic.provoke(c.id); }
    else { const r = await site(place, { back: place === 'cave' ? 14 : 24 }); if (place === 'cave') await until((g) => g.field.inside, 6, () => { G.input.fake('KeyW', true); }); G.input.fake('KeyW', false); return r; }
    return [G.mode, G.flight.mode];
  }, place);
  await go('cat', ([seed, secs]) => cat(seed, secs), [+seed, +secs]);
  const L = await page.evaluate(() => [...found].map(([k, v]) => ({ what: k, ...v })));
  for (const f of L) console.log(`  FOUND x${f.n} at ${f.at} (${f.mode}) ${f.what} ${f.more}\n     keys: ${f.last}`);
  done();
};
